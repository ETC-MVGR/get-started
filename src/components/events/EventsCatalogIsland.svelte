<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    CATEGORY_TRACKS,
    EVENT_TYPES,
    parseEventDossier,
    parseTrackOptions,
    type RegistrationPayload,
  } from '../../lib/events/dossier';
  import {
    cancelEventRegistration,
    getMyProfile,
    listPublicEvents,
    readCachedPublicEvents,
    registerForEvent,
    type EventRow,
    type EventSeatCount,
    type LinkedWorkflowSummary,
    type ProfileRow,
    type RegistrationRow,
  } from '../../lib/events/eventService';
  import EditorialEventDossier from './EditorialEventDossier.svelte';
  import PosterLightbox from './PosterLightbox.svelte';
  import RegistrationDrawerModal from './RegistrationDrawerModal.svelte';

  interface Props {
    initialEvents?: EventRow[];
    initialCounts?: Record<string, EventSeatCount>;
    initialWorkflowsByEvent?: Record<string, LinkedWorkflowSummary>;
  }

  let {
    initialEvents = [],
    initialCounts = {},
    initialWorkflowsByEvent = {},
  }: Props = $props();

  type EditionScope = 'all' | 'upcoming' | 'past';

  let loading = $state(false);
  let events = $state<EventRow[]>(untrack(() => initialEvents));
  let counts = $state<Record<string, EventSeatCount>>(untrack(() => initialCounts));
  let workflowsByEvent = $state<Record<string, LinkedWorkflowSummary>>(
    untrack(() => initialWorkflowsByEvent),
  );
  let myRegistrations = $state<Record<string, RegistrationRow>>({});
  let profile = $state<ProfileRow | null>(null);
  let signedIn = $state(false);
  let selectedSlug = $state<string | null>(null);
  let busyEventId = $state<string | null>(null);
  let pulsedEventId = $state<string | null>(null);
  let lightboxPoster = $state<{ url: string; title: string; subtitle?: string } | null>(null);
  let registrationTarget = $state<EventRow | null>(null);
  let errorMsg = $state('');
  let statusBanner = $state('');
  let pulseTimer: ReturnType<typeof setTimeout> | null = null;

  // Multi-filter state
  let scopeFilter = $state<EditionScope>('all');
  let registrationOpenOnly = $state(false);
  let selectedTracks = $state<string[]>([]);
  let selectedEventType = $state<string>('all');
  let archiveExpanded = $state(false);
  let archiveCarouselEl = $state<HTMLDivElement | null>(null);
  let lastArchiveScrollLeft = 0;

  function collapsePastSessionNotes() {
    if (!selectedSlug) return;
    const activeEv = events.find((ev) => ev.slug === selectedSlug);
    if (activeEv && isCompletedEvent(activeEv)) {
      selectedSlug = null;
    }
  }

  function handleArchiveCarouselScroll() {
    if (!archiveCarouselEl) return;
    const currentLeft = archiveCarouselEl.scrollLeft;
    if (Math.abs(currentLeft - lastArchiveScrollLeft) >= 28) {
      lastArchiveScrollLeft = currentLeft;
      collapsePastSessionNotes();
    }
  }

  function scrollArchiveCarousel(direction: -1 | 1) {
    if (!archiveCarouselEl) return;
    collapsePastSessionNotes();
    const step = Math.max(320, Math.round(archiveCarouselEl.clientWidth * 0.78));
    archiveCarouselEl.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  function openLightbox(url: string, title: string, subtitle?: string) {
    lightboxPoster = { url, title, subtitle };
  }

  function closeLightbox() {
    lightboxPoster = null;
  }

  function triggerPulse(eventId: string) {
    if (pulseTimer) clearTimeout(pulseTimer);
    pulsedEventId = eventId;
    pulseTimer = setTimeout(() => {
      pulsedEventId = null;
    }, 420);
  }

  function isCompletedEvent(ev: EventRow): boolean {
    const end = ev.ends_at ? new Date(ev.ends_at).getTime() : new Date(ev.starts_at).getTime();
    return end < Date.now();
  }

  function isDeadlinePassed(ev: EventRow): boolean {
    if (!ev.registration_deadline) return false;
    return Date.now() > new Date(ev.registration_deadline).getTime();
  }

  function isRegistrationOpen(ev: EventRow): boolean {
    if (isCompletedEvent(ev)) return false;
    if (ev.registration_mode === 'closed') return false;
    if (isDeadlinePassed(ev)) return false;
    const count = counts[ev.id] ?? { confirmed_count: 0, waitlisted_count: 0 };
    if (count.confirmed_count >= ev.capacity && !(ev.waitlist_enabled ?? true)) return false;
    return true;
  }

  function matchesFilters(ev: EventRow): boolean {
    const completed = isCompletedEvent(ev);
    if (scopeFilter === 'upcoming' && completed) return false;
    if (scopeFilter === 'past' && !completed) return false;
    if (registrationOpenOnly && !isRegistrationOpen(ev)) return false;
    if (selectedEventType !== 'all' && ev.event_type !== selectedEventType) return false;
    if (selectedTracks.length > 0 && !selectedTracks.includes(ev.category_track)) return false;
    return true;
  }

  function toggleTrack(track: string) {
    if (selectedTracks.includes(track)) {
      selectedTracks = selectedTracks.filter((t) => t !== track);
    } else {
      selectedTracks = [...selectedTracks, track];
    }
  }

  function resetFilters() {
    collapsePastSessionNotes();
    scopeFilter = 'all';
    registrationOpenOnly = false;
    selectedTracks = [];
    selectedEventType = 'all';
  }

  const hasActiveFilters = $derived(
    scopeFilter !== 'all' ||
      registrationOpenOnly ||
      selectedTracks.length > 0 ||
      selectedEventType !== 'all',
  );

  const availableTracks = $derived.by(() => {
    const present = new Set(events.map((ev) => ev.category_track).filter(Boolean));
    return CATEGORY_TRACKS.filter((t) => present.size === 0 || present.has(t));
  });

  const filteredEvents = $derived(events.filter((ev) => matchesFilters(ev)));

  const upcomingEvents = $derived(
    filteredEvents
      .filter((ev) => !isCompletedEvent(ev))
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()),
  );

  const completedEvents = $derived(
    filteredEvents
      .filter((ev) => isCompletedEvent(ev))
      .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()),
  );

  const integratedChains = $derived.by(() => {
    const childrenOf = new Map<string, EventRow>();
    const hasParent = new Set<string>();
    for (const ev of events) {
      if (ev.previous_event_id) {
        hasParent.add(ev.id);
        childrenOf.set(ev.previous_event_id, ev);
      }
    }
    const chains: EventRow[][] = [];
    for (const ev of events) {
      if (!hasParent.has(ev.id) && childrenOf.has(ev.id)) {
        const seq: EventRow[] = [ev];
        let curr: EventRow | undefined = ev;
        const seen = new Set<string>([ev.id]);
        while (curr && childrenOf.has(curr.id)) {
          const nxt = childrenOf.get(curr.id)!;
          if (seen.has(nxt.id)) break;
          seen.add(nxt.id);
          seq.push(nxt);
          curr = nxt;
        }
        chains.push(seq);
      }
    }
    return chains;
  });

  function getPreviousEvent(ev: EventRow): EventRow | null {
    if (!ev.previous_event_id) return null;
    return events.find((item) => item.id === ev.previous_event_id) ?? null;
  }

  function getNextEvent(ev: EventRow): EventRow | null {
    return events.find((item) => item.previous_event_id === ev.id) ?? null;
  }

  function focusEventCard(slug: string) {
    if (!filteredEvents.some((ev) => ev.slug === slug)) {
      resetFilters();
    }
    selectedSlug = slug;
    requestAnimationFrame(() => {
      const target = document.getElementById(`event-${slug}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  async function refresh() {
    errorMsg = '';
    const cached = events.length === 0 ? readCachedPublicEvents() : null;
    if (cached && cached.events.length > 0) {
      events = cached.events;
      counts = cached.counts;
      workflowsByEvent = cached.workflowsByEvent;
    }

    try {
      const [res, myProf] = await Promise.all([listPublicEvents(), getMyProfile()]);
      events = res.events;
      counts = res.counts;
      workflowsByEvent = res.workflowsByEvent;
      myRegistrations = res.myRegistrations;
      signedIn = res.signedIn;
      profile = myProf;

      const params = new URLSearchParams(window.location.search);
      const slugParam = params.get('event');
      if (slugParam && events.some((ev) => ev.slug === slugParam)) {
        selectedSlug = slugParam;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to load events right now.';
    } finally {
      loading = false;
    }
  }

  function selectEvent(slug: string) {
    selectedSlug = selectedSlug === slug ? null : slug;
  }

  function needsRegistrationSheet(ev: EventRow): boolean {
    if (ev.registration_mode === 'team') return true;
    if (parseTrackOptions(ev.track_options).length > 0) return true;
    const dossier = parseEventDossier(ev.dossier);
    if (dossier.prerequisites?.hardware || dossier.registration_config?.special_instructions) {
      return true;
    }
    return false;
  }

  function handleRegisterClick(ev: EventRow) {
    if (busyEventId) return;
    if (needsRegistrationSheet(ev)) {
      registrationTarget = ev;
      return;
    }
    void submitRegistration(ev, '', { mode: 'individual' });
  }

  async function submitRegistration(
    ev: EventRow,
    note: string,
    payload: RegistrationPayload,
  ) {
    if (busyEventId) return;
    busyEventId = ev.id;
    errorMsg = '';
    statusBanner = '';

    const prevReg = myRegistrations[ev.id];
    const prevCount = counts[ev.id] ?? { event_id: ev.id, confirmed_count: 0, waitlisted_count: 0 };
    const optimisticStatus = prevCount.confirmed_count >= ev.capacity ? 'waitlisted' : 'confirmed';

    triggerPulse(ev.id);
    counts = {
      ...counts,
      [ev.id]: {
        event_id: ev.id,
        confirmed_count: prevCount.confirmed_count + (optimisticStatus === 'confirmed' ? 1 : 0),
        waitlisted_count: prevCount.waitlisted_count + (optimisticStatus === 'waitlisted' ? 1 : 0),
      },
    };
    myRegistrations = {
      ...myRegistrations,
      [ev.id]: {
        id: prevReg?.id ?? `optimistic-${ev.id}`,
        event_id: ev.id,
        user_id: prevReg?.user_id ?? '',
        status: optimisticStatus,
        waitlist_position:
          optimisticStatus === 'waitlisted' ? prevCount.waitlisted_count + 1 : null,
        note,
        registration_payload: payload as unknown as RegistrationRow['registration_payload'],
        registered_at: new Date().toISOString(),
        cancelled_at: null,
        updated_at: new Date().toISOString(),
      },
    };

    try {
      const reg = await registerForEvent(ev.id, note, payload);
      registrationTarget = null;
      myRegistrations = { ...myRegistrations, [ev.id]: reg };
      statusBanner =
        reg.status === 'confirmed'
          ? `${payload.mode === 'team' ? 'Team registered' : 'Seat confirmed'} for ${ev.title}.`
          : `Added to waitlist (#${reg.waitlist_position ?? 1}) for ${ev.title}.`;
      const res = await listPublicEvents();
      counts = res.counts;
      workflowsByEvent = res.workflowsByEvent;
      myRegistrations = res.myRegistrations;
    } catch (err) {
      counts = { ...counts, [ev.id]: prevCount };
      if (prevReg) {
        myRegistrations = { ...myRegistrations, [ev.id]: prevReg };
      } else {
        const nextRegs = { ...myRegistrations };
        delete nextRegs[ev.id];
        myRegistrations = nextRegs;
      }
      errorMsg = err instanceof Error ? err.message : 'Registration failed.';
    } finally {
      busyEventId = null;
    }
  }

  async function handleCancel(ev: EventRow) {
    if (busyEventId) return;
    busyEventId = ev.id;
    errorMsg = '';
    statusBanner = '';

    const prevReg = myRegistrations[ev.id];
    const prevCount = counts[ev.id] ?? { event_id: ev.id, confirmed_count: 0, waitlisted_count: 0 };
    triggerPulse(ev.id);
    counts = {
      ...counts,
      [ev.id]: {
        event_id: ev.id,
        confirmed_count: Math.max(0, prevCount.confirmed_count - (prevReg?.status === 'confirmed' ? 1 : 0)),
        waitlisted_count: Math.max(0, prevCount.waitlisted_count - (prevReg?.status === 'waitlisted' ? 1 : 0)),
      },
    };

    try {
      const reg = await cancelEventRegistration(ev.id);
      myRegistrations = { ...myRegistrations, [ev.id]: reg };
      statusBanner = `Cancelled your registration for ${ev.title}.`;
      const res = await listPublicEvents();
      counts = res.counts;
      workflowsByEvent = res.workflowsByEvent;
      myRegistrations = res.myRegistrations;
    } catch (err) {
      counts = { ...counts, [ev.id]: prevCount };
      if (prevReg) {
        myRegistrations = { ...myRegistrations, [ev.id]: prevReg };
      }
      errorMsg = err instanceof Error ? err.message : 'Could not cancel registration.';
    } finally {
      busyEventId = null;
    }
  }

  onMount(() => {
    archiveExpanded = window.innerWidth >= 768;
    void refresh();
    const onAuth = () => {
      void refresh();
    };
    window.addEventListener('etc:auth-changed', onAuth);
    return () => {
      window.removeEventListener('etc:auth-changed', onAuth);
    };
  });
</script>

{#if errorMsg}
  <div role="alert" class="mb-6 rounded-[12px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
    {errorMsg}
  </div>
{/if}

{#if statusBanner}
  <div role="status" aria-live="polite" class="mb-6 rounded-[12px] border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-sm text-[var(--color-success)]">
    {statusBanner}
  </div>
{/if}

{#if loading && events.length === 0}
  <div aria-busy="true" aria-label="Loading events" class="space-y-6">
    {#each [0, 1] as sk (sk)}
      <div class="grid gap-5 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-7 lg:grid-cols-12">
        <div class="etc-skeleton h-52 rounded-[12px] lg:col-span-5"></div>
        <div class="space-y-4 lg:col-span-7">
          <div class="etc-skeleton h-4 w-36 rounded-md"></div>
          <div class="etc-skeleton h-8 w-3/4 rounded-lg"></div>
          <div class="etc-skeleton h-4 w-full rounded-md"></div>
          <div class="etc-skeleton h-4 w-5/6 rounded-md"></div>
          <div class="flex gap-3 pt-2">
            <div class="etc-skeleton h-10 w-32 rounded-[10px]"></div>
            <div class="etc-skeleton h-10 w-28 rounded-[10px]"></div>
          </div>
        </div>
      </div>
    {/each}
  </div>
{:else if events.length === 0}
  <div class="rounded-[14px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-10 text-center">
    <p class="text-base font-semibold text-[var(--color-text)]">No events scheduled right now.</p>
    <p class="mt-1.5 text-sm text-[var(--color-text-muted)]">
      New workshops and hackathons are posted here ahead of each campus session. Check back soon.
    </p>
  </div>
{:else}
  <div class="space-y-10">
    <!-- Multi-Filter Editorial Control Bar -->
    <section
      data-tour="events-filters"
      aria-label="Filter events"
      class="etc-looseleaf-note space-y-3 rounded-[16px] border border-[var(--color-border-strong)]/80 p-4 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <!-- Scope + Registration Open Status Toggle -->
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-0.5">
            {#each [
              { id: 'all', label: 'All editions' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'Past editions' },
            ] as scope (scope.id)}
              <button
                type="button"
                onclick={() => {
                  collapsePastSessionNotes();
                  scopeFilter = scope.id as EditionScope;
                }}
                class={[
                  'cursor-pointer rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors',
                  scopeFilter === scope.id
                    ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                ]}
              >
                {scope.label}
              </button>
            {/each}
          </div>

          <button
            type="button"
            aria-pressed={registrationOpenOnly}
            onclick={() => (registrationOpenOnly = !registrationOpenOnly)}
            class={[
              'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-xs font-medium transition-colors',
              registrationOpenOnly
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
            ]}
          >
            <span
              aria-hidden="true"
              class={[
                'h-2 w-2 rounded-full',
                registrationOpenOnly ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-border-strong)]',
              ]}
            ></span>
            Registration open
          </button>
        </div>

        <!-- Event Type Selector + Reset -->
        <div class="flex flex-wrap items-center gap-2.5">
          <label for="events-type-filter" class="sr-only">Filter by event type</label>
          <select
            id="events-type-filter"
            bind:value={selectedEventType}
            class="h-9 rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 text-xs font-medium text-[var(--color-text)]"
          >
            <option value="all">All event types</option>
            {#each EVENT_TYPES as opt (opt.value)}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>

          {#if hasActiveFilters}
            <button
              type="button"
              onclick={resetFilters}
              class="cursor-pointer border-b border-[var(--color-border-strong)] pb-0.5 text-xs font-medium text-[var(--color-text-muted)] hover:border-[var(--color-text)] hover:text-[var(--color-text)]"
            >
              Reset filters
            </button>
          {/if}
        </div>
      </div>

      <!-- Category / Technology Track Multi-Select Chips -->
      {#if availableTracks.length > 0}
        <div class="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-3">
          <span class="mr-1 text-[11px] font-medium text-[var(--color-text-muted)]">Tracks:</span>
          {#each availableTracks as track (track)}
            {@const active = selectedTracks.includes(track)}
            <button
              type="button"
              aria-pressed={active}
              onclick={() => toggleTrack(track)}
              class={[
                'cursor-pointer rounded-[8px] border px-2.5 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-[var(--color-text)] bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]',
              ]}
            >
              {track}
            </button>
          {/each}
        </div>
      {/if}
    </section>

    <!-- Integrated Event & Workflow Progression -->
    {#if integratedChains.length > 0 && !hasActiveFilters}
      <section aria-label="Integrated event progression" class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
        <div class="flex flex-wrap items-baseline justify-between gap-2 pb-4">
          <h2 class="font-display text-base font-bold tracking-[-0.02em] text-[var(--color-text)]">
            Integrated learning track
          </h2>
          <span class="text-xs text-[var(--color-text-muted)]">
            Connected editions share prerequisites and catch-up guides
          </span>
        </div>

        <div class="space-y-4">
          {#each integratedChains as chain, chainIdx (chainIdx)}
            <div class="flex min-w-0 flex-col items-stretch gap-3 md:flex-row">
              {#each chain as node, idx (node.id)}
                {@const completed = isCompletedEvent(node)}
                {@const linkedWf = workflowsByEvent[node.id]}

                <div
                  class={[
                    'flex min-w-0 flex-1 flex-col justify-between rounded-[12px] border p-4 transition-colors',
                    completed
                      ? 'border-[var(--color-border)] bg-[var(--color-bg)]'
                      : 'border-[var(--color-accent)]/35 bg-[var(--color-surface)]',
                  ]}
                >
                  <div>
                    <div class="flex items-baseline justify-between gap-2">
                      <span
                        class={[
                          'text-[11px] font-semibold',
                          completed ? 'text-[var(--color-text-muted)]' : 'text-[var(--color-accent)]',
                        ]}
                      >
                        {completed ? 'Past edition' : 'Upcoming edition'}
                      </span>
                      <span class="text-[11px] font-medium tabular-nums text-[var(--color-text-muted)]">
                        {new Date(node.starts_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>

                    <button
                      type="button"
                      onclick={() => focusEventCard(node.slug)}
                      class="mt-2 block cursor-pointer text-left font-display text-lg font-bold tracking-tight text-[var(--color-text)] transition-colors hover:text-[var(--color-accent)]"
                    >
                      {node.title}
                    </button>
                  </div>

                  {#if linkedWf}
                    <div class="mt-3 pt-2">
                      <a
                        href={`/workflows?guide=${encodeURIComponent(linkedWf.slug)}`}
                        class="inline-flex items-center border-b border-[var(--color-success)]/45 pb-0.5 text-xs font-medium text-[var(--color-success)] transition-colors hover:border-[var(--color-success)]"
                      >
                        {completed ? 'Catch-up workflow' : 'Prep workflow'} ({linkedWf.stepsCount} steps)
                      </a>
                    </div>
                  {/if}
                </div>

                {#if idx < chain.length - 1}
                  <div class="flex items-center justify-center py-1 md:py-0" aria-hidden="true">
                    <svg viewBox="0 0 48 24" class="hidden h-6 w-12 md:block" fill="none">
                      <path
                        d="M 2 12 H 40 M 33 5 L 42 12 L 33 19"
                        stroke="#0b4cff"
                        stroke-width="1.75"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                    <svg viewBox="0 0 24 32" class="h-7 w-6 md:hidden" fill="none">
                      <path
                        d="M 12 2 V 26 M 6 20 L 12 27 L 18 20"
                        stroke="#0b4cff"
                        stroke-width="1.75"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </div>
                {/if}
              {/each}
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if filteredEvents.length === 0}
      <div class="rounded-[14px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-10 text-center">
        <p class="text-base font-semibold text-[var(--color-text)]">No events match those filters.</p>
        <p class="mt-1.5 text-sm text-[var(--color-text-muted)]">
          Try clearing one of the active tracks or switching back to all editions.
        </p>
        <button
          type="button"
          onclick={resetFilters}
          class="mt-4 inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-text)] px-4 text-xs font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)]"
        >
          Reset filters
        </button>
      </div>
    {:else}
      <!-- Upcoming Editions -->
      {#if upcomingEvents.length > 0}
        <section data-tour="events-upcoming" aria-label="Upcoming editions" class="space-y-5">
          <div class="flex items-baseline justify-between gap-2">
            <h2 class="font-display text-xl font-bold tracking-[-0.025em] text-[var(--color-text)]">
              Upcoming sessions
            </h2>
            <span class="text-xs font-medium text-[var(--color-accent)]">
              Editorial dossier &amp; seat reservations
            </span>
          </div>

          <div class="space-y-6">
            {#each upcomingEvents as ev (ev.id)}
              <EditorialEventDossier
                event={ev}
                mode="upcoming"
                count={counts[ev.id] ?? { event_id: ev.id, confirmed_count: 0, waitlisted_count: 0 }}
                registration={myRegistrations[ev.id]}
                linkedWorkflow={workflowsByEvent[ev.id]}
                previousEvent={getPreviousEvent(ev)}
                nextEvent={getNextEvent(ev)}
                {signedIn}
                busy={busyEventId === ev.id}
                pulsed={pulsedEventId === ev.id}
                expanded={selectedSlug === ev.slug}
                onToggleExpand={() => selectEvent(ev.slug)}
                onFocusEvent={focusEventCard}
                onOpenLightbox={openLightbox}
                onRegisterClick={handleRegisterClick}
                onCancelClick={handleCancel}
              />
            {/each}
          </div>
        </section>
      {/if}

      <!-- Past Editions / Event Archive (collapsible on mobile to keep scrolling light) -->
      {#if completedEvents.length > 0}
        {@const showArchive = archiveExpanded || scopeFilter === 'past' || upcomingEvents.length === 0}
        <section data-tour="events-archive" aria-label="Past editions and event archive" class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-8">
            <div>
              <h2 class="font-display text-xl font-bold tracking-[-0.025em] text-[var(--color-text)]">
                Past editions and archive ({completedEvents.length})
              </h2>
              <span class="text-xs text-[var(--color-text-muted)]">
                Completed sessions, outcomes, and catch-up workflows
              </span>
            </div>
            <div class="flex items-center gap-2">
              {#if showArchive && completedEvents.length > 1}
                <div class="hidden items-center gap-1.5 sm:flex">
                  <button
                    type="button"
                    aria-label="Scroll previous archived edition"
                    onclick={() => scrollArchiveCarousel(-1)}
                    class="etc-spring-press inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                  >
                    <svg viewBox="0 0 20 20" fill="none" class="h-4 w-4" aria-hidden="true">
                      <path d="M12.5 4.5L7 10l5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll next archived edition"
                    onclick={() => scrollArchiveCarousel(1)}
                    class="etc-spring-press inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                  >
                    <svg viewBox="0 0 20 20" fill="none" class="h-4 w-4" aria-hidden="true">
                      <path d="M7.5 4.5L13 10l-5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                </div>
              {/if}
              {#if upcomingEvents.length > 0 && scopeFilter !== 'past'}
                <button
                  type="button"
                  aria-expanded={showArchive}
                  onclick={() => {
                    collapsePastSessionNotes();
                    archiveExpanded = !archiveExpanded;
                  }}
                  class="etc-spring-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                >
                  <span>{showArchive ? 'Hide archive' : 'Show archive'}</span>
                </button>
              {/if}
            </div>
          </div>

          {#if showArchive}
            <div
              bind:this={archiveCarouselEl}
              onscroll={handleArchiveCarouselScroll}
              role="region"
              aria-label="Past editions horizontal carousel"
              class="etc-mask-reveal etc-archive-carousel flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-3"
            >
              {#each completedEvents as ev (ev.id)}
                <div class="w-[min(88vw,420px)] shrink-0 snap-start sm:w-[540px] lg:w-[600px]">
                  <EditorialEventDossier
                    event={ev}
                    mode="past"
                    count={counts[ev.id] ?? { event_id: ev.id, confirmed_count: 0, waitlisted_count: 0 }}
                    registration={myRegistrations[ev.id]}
                    linkedWorkflow={workflowsByEvent[ev.id]}
                    previousEvent={getPreviousEvent(ev)}
                    nextEvent={getNextEvent(ev)}
                    {signedIn}
                    busy={busyEventId === ev.id}
                    pulsed={pulsedEventId === ev.id}
                    expanded={selectedSlug === ev.slug}
                    onToggleExpand={() => selectEvent(ev.slug)}
                    onFocusEvent={focusEventCard}
                    onOpenLightbox={openLightbox}
                    onRegisterClick={handleRegisterClick}
                    onCancelClick={handleCancel}
                  />
                </div>
              {/each}
            </div>
          {/if}
        </section>
      {/if}
    {/if}
  </div>
{/if}

<PosterLightbox poster={lightboxPoster} onClose={closeLightbox} />

<RegistrationDrawerModal
  event={registrationTarget}
  {profile}
  busy={Boolean(busyEventId)}
  onClose={() => (registrationTarget = null)}
  onSubmit={submitRegistration}
/>

<style>
  .etc-archive-carousel {
    scrollbar-width: thin;
    scrollbar-color: rgba(22, 21, 19, 0.22) transparent;
  }

  .etc-archive-carousel::-webkit-scrollbar {
    height: 6px;
  }

  .etc-archive-carousel::-webkit-scrollbar-track {
    background: transparent;
  }

  .etc-archive-carousel::-webkit-scrollbar-thumb {
    background-color: rgba(22, 21, 19, 0.2);
    border-radius: 9999px;
  }

  button:focus-visible,
  a:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
