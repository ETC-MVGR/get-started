<script lang="ts">
  import {
    getDifficultyLabel,
    getEventTypeLabel,
    getParticipationLabel,
    hasStructuredWhatsCovered,
    parseEventDossier,
    parseTrackOptions,
  } from '../../lib/events/dossier';
  import type {
    EventRow,
    EventSeatCount,
    LinkedWorkflowSummary,
    RegistrationRow,
  } from '../../lib/events/eventService';
  import { renderSafeMarkdown } from '../../lib/markdown/renderSafe';
  import UpcomingEventTimer from './UpcomingEventTimer.svelte';

  interface Props {
    event: EventRow;
    mode: 'upcoming' | 'past';
    count: EventSeatCount;
    registration?: RegistrationRow;
    linkedWorkflow?: LinkedWorkflowSummary;
    previousEvent?: EventRow | null;
    nextEvent?: EventRow | null;
    signedIn: boolean;
    busy: boolean;
    pulsed: boolean;
    expanded: boolean;
    onToggleExpand: () => void;
    onFocusEvent: (slug: string) => void;
    onOpenLightbox: (url: string, title: string, subtitle?: string) => void;
    onRegisterClick: (event: EventRow) => void;
    onCancelClick: (event: EventRow) => void;
  }

  let {
    event: ev,
    mode,
    count,
    registration: myReg,
    linkedWorkflow: linkedWf,
    previousEvent: prevEv = null,
    nextEvent: nextEv = null,
    signedIn,
    busy,
    pulsed,
    expanded,
    onToggleExpand,
    onFocusEvent,
    onOpenLightbox,
    onRegisterClick,
    onCancelClick,
  }: Props = $props();

  const dossier = $derived(parseEventDossier(ev.dossier));
  const trackChoices = $derived(parseTrackOptions(ev.track_options));
  const hasCovered = $derived(hasStructuredWhatsCovered(dossier));
  const hasBodyMd = $derived(Boolean(ev.body_md.trim()));
  const hasArchiveDetails = $derived(
    Boolean(
      dossier.archive?.attendance_highlight ||
        (dossier.archive?.outcomes_achievements?.length ?? 0) > 0 ||
        (dossier.archive?.media_gallery?.length ?? 0) > 0,
    ),
  );
  const hasAnyDossierContent = $derived(hasCovered || hasBodyMd || hasArchiveDetails);

  const isConfirmed = $derived(myReg?.status === 'confirmed');
  const isWaitlisted = $derived(myReg?.status === 'waitlisted');
  const isFull = $derived(count.confirmed_count >= ev.capacity);
  const waitlistEnabled = $derived(ev.waitlist_enabled ?? true);
  const deadlinePassed = $derived(
    Boolean(ev.registration_deadline && Date.now() > new Date(ev.registration_deadline).getTime()),
  );
  const isClosed = $derived(ev.registration_mode === 'closed' || deadlinePassed);
  const isExternal = $derived(ev.registration_mode === 'external' && Boolean(ev.external_registration_url));
  const isCapacityBlocked = $derived(isFull && !waitlistEnabled);
  const fillPct = $derived(Math.min(100, Math.round((count.confirmed_count / Math.max(1, ev.capacity)) * 100)));

  const hasMandatoryPrereq = $derived(
    Boolean(
      dossier.prerequisites?.knowledge?.some((k) => k.level === 'mandatory') ||
        dossier.prerequisites?.software_accounts?.some((s) => s.level === 'mandatory') ||
        dossier.prerequisites?.hardware,
    ),
  );

  function formatDateRange(startsAt: string, endsAt: string | null): string {
    const start = new Date(startsAt);
    const dateStr = start.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const timeStr = start.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    if (!endsAt) return `${dateStr}, ${timeStr}`;
    const end = new Date(endsAt);
    const endTime = end.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${dateStr}, ${timeStr} – ${endTime}`;
  }
</script>

<article
  id={`event-${ev.slug}`}
  data-obstacle
  class={[
    'overflow-hidden rounded-[16px] border bg-[var(--color-surface)] transition-[opacity,border-color,box-shadow] duration-200',
    expanded
      ? 'border-[var(--color-border-strong)] shadow-[0_0_0_1px_rgba(22,21,19,0.05),0_2px_4px_rgba(22,21,19,0.05),0_14px_28px_-6px_rgba(22,21,19,0.12)]'
      : mode === 'upcoming'
        ? 'border-[var(--color-border)] shadow-[0_0_0_1px_rgba(22,21,19,0.03),0_2px_4px_rgba(22,21,19,0.03),0_8px_20px_-6px_rgba(22,21,19,0.07)]'
        : 'border-[var(--color-border)]',
    pulsed && 'etc-pulse-confirm',
  ]}
>
  <div class={mode === 'upcoming' ? 'grid min-w-0 gap-0 lg:grid-cols-12' : 'grid min-w-0 gap-0 md:grid-cols-12'}>
    <!-- Uncropped Editorial Portrait Poster Column -->
    {#if ev.cover_image_url}
      <div
        class={[
          'flex items-center justify-center border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/65 p-4 sm:p-6',
          mode === 'upcoming'
            ? 'lg:col-span-5 lg:border-b-0 lg:border-r'
            : 'md:col-span-4 md:border-b-0 md:border-r',
        ]}
      >
        <button
          type="button"
          onclick={() =>
            onOpenLightbox(
              ev.cover_image_url!,
              ev.title,
              `${ev.category_track} — ${getEventTypeLabel(ev.event_type)}`,
            )}
          aria-label={`Inspect full poster for ${ev.title}`}
          class={[
            'group block w-full cursor-zoom-in rounded-[12px] ring-1 ring-[var(--color-text)]/10 transition-all duration-200 hover:ring-[var(--color-text)]/35 active:scale-[0.985]',
            mode === 'upcoming' ? 'max-w-[360px]' : 'max-w-[260px]',
          ]}
        >
          <img
            src={ev.cover_image_url}
            alt={`${ev.title} poster`}
            loading={mode === 'upcoming' ? 'eager' : 'lazy'}
            class="h-auto w-full rounded-[10px] object-contain"
          />
        </button>
      </div>
    {/if}

    <!-- Editorial Dossier Right Column -->
    <div
      class={[
        'flex min-w-0 flex-col justify-between space-y-5 p-5 sm:p-7',
        ev.cover_image_url
          ? mode === 'upcoming'
            ? 'lg:col-span-7'
            : 'md:col-span-8'
          : mode === 'upcoming'
            ? 'lg:col-span-12'
            : 'md:col-span-12',
      ]}
    >
      <div class="space-y-4">
        <!-- Schedule & Category Metadata Header -->
        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
            <span class="font-semibold text-[var(--color-accent)]">
              {formatDateRange(ev.starts_at, ev.ends_at)}
            </span>
            {#if ev.venue}
              <span class="text-[var(--color-text-muted)]">{ev.venue}</span>
            {/if}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            {#if mode === 'past'}
              <span class="text-[11px] font-semibold text-[var(--color-text-muted)]">Past edition</span>
            {:else if isConfirmed}
              <span class="rounded-full bg-[var(--color-success)]/12 px-2.5 py-0.5 text-xs font-medium text-[var(--color-success)]">
                Confirmed
              </span>
            {:else if isWaitlisted}
              <span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Waitlisted #{myReg?.waitlist_position ?? '?'}
              </span>
            {:else if isClosed}
              <span class="rounded-full bg-[var(--color-surface-elevated)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-text-muted)]">
                Closed
              </span>
            {:else if isExternal}
              <span class="rounded-full bg-[var(--color-surface-elevated)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-text-muted)]">
                External portal
              </span>
            {/if}
          </div>
        </div>

        <!-- Category, Type, Difficulty & Participation strip -->
        <div class="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--color-text-muted)]">
          <span class="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-[var(--color-text)]">
            {ev.category_track}
          </span>
          <span class="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5">
            {getEventTypeLabel(ev.event_type)}
          </span>
          <span class="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5">
            {getDifficultyLabel(ev.difficulty_level)}
          </span>
          <span class="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5">
            {ev.registration_mode === 'team'
              ? `Team (${ev.team_min_size}–${ev.team_max_size})`
              : getParticipationLabel(ev.participation_mode)}
          </span>
          {#if dossier.duration}
            <span class="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5">
              {dossier.duration}
            </span>
          {/if}
        </div>

        <!-- Title, Lineage, Overview -->
        <div>
          <h3
            class={mode === 'upcoming'
              ? 'font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl'
              : 'font-display text-2xl font-bold tracking-[-0.025em] text-[var(--color-text)] sm:text-3xl'}
            style="text-wrap:balance;"
          >
            {ev.title}
          </h3>

          {#if prevEv}
            <p class="mt-1.5 text-xs text-[var(--color-text-muted)]">
              Previous edition:
              <button
                type="button"
                onclick={() => onFocusEvent(prevEv.slug)}
                class="ml-1 cursor-pointer border-b border-[var(--color-border-strong)] font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
              >
                {prevEv.title}
              </button>
            </p>
          {/if}

          {#if ev.summary}
            <p class="mt-3 text-[15px] leading-relaxed text-[var(--color-text-muted)] sm:text-base" style="text-wrap:pretty;">
              {ev.summary}
            </p>
          {/if}
        </div>

        {#if mode === 'upcoming'}
          <UpcomingEventTimer
            startsAt={ev.starts_at}
            publishedAt={ev.published_at}
            venue={ev.venue}
          />

          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between text-xs">
              <span class="font-medium text-[var(--color-text)]">Seat capacity</span>
              <span class="tabular-nums text-[var(--color-text-muted)]">
                {count.confirmed_count} / {ev.capacity} confirmed{count.waitlisted_count > 0 ? `, ${count.waitlisted_count} waiting` : ''}
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-elevated)]">
              <div
                class="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-300"
                style={`width:${fillPct}%`}
              ></div>
            </div>
            {#if isExternal}
              <p class="text-[11px] text-[var(--color-text-muted)]">
                Registration is managed externally{ev.external_platform_name ? ` on ${ev.external_platform_name}` : ''}.
              </p>
            {:else if dossier.registration_config?.special_instructions}
              <p class="text-[11px] text-[var(--color-text-muted)]">
                {dossier.registration_config.special_instructions}
              </p>
            {/if}
          </div>
        {:else}
          <!-- Past edition attendance & outcomes summary -->
          <div class="space-y-2 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-text-muted)]">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="tabular-nums font-medium text-[var(--color-text)]">
                {dossier.archive?.attendance_highlight || `${count.confirmed_count}/${ev.capacity} participants attended`}
              </span>
              {#if linkedWf}
                <span class="font-medium text-[var(--color-success)]">
                  Catch-up workflow ready ({linkedWf.stepsCount} steps, {linkedWf.tasksCount} tasks)
                </span>
              {/if}
            </div>

            {#if dossier.outcomes?.technologies && dossier.outcomes.technologies.length > 0}
              <div class="flex flex-wrap gap-1.5 pt-0.5">
                {#each dossier.outcomes.technologies as tech (tech)}
                  <span class="rounded-[6px] bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text)]">
                    {tech}
                  </span>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </div>

      <!-- Primary Action Bar + Inline Disclosure -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[var(--color-border)] pt-4">
          {#if mode === 'upcoming'}
            {#if isExternal && ev.external_registration_url}
              <a
                href={ev.external_registration_url}
                target="_blank"
                rel="noopener noreferrer"
                class="etc-spring-press inline-flex h-10 items-center justify-center rounded-[10px] bg-[var(--color-accent)] px-5 font-display text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)]"
              >
                Register on {ev.external_platform_name || 'external portal'}
              </a>
            {:else if !signedIn && !isClosed}
              <a
                href="/login?next=/events"
                class="etc-spring-press inline-flex h-10 items-center justify-center rounded-[10px] bg-[var(--color-text)] px-5 font-display text-sm font-medium text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)]"
              >
                Sign in to register
              </a>
            {:else if isConfirmed}
              <button
                type="button"
                disabled={busy}
                onclick={() => onCancelClick(ev)}
                class="etc-spring-press inline-flex h-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] disabled:opacity-60"
              >
                {busy ? 'Updating…' : 'Cancel seat'}
              </button>
            {:else if isWaitlisted}
              <button
                type="button"
                disabled={busy}
                onclick={() => onCancelClick(ev)}
                class="etc-spring-press inline-flex h-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] disabled:opacity-60"
              >
                {busy ? 'Updating…' : 'Leave waitlist'}
              </button>
            {:else if isClosed}
              <span class="inline-flex h-10 items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 text-xs font-medium text-[var(--color-text-muted)]">
                Registration closed
              </span>
            {:else if isCapacityBlocked}
              <span class="inline-flex h-10 items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 text-xs font-medium text-[var(--color-text-muted)]">
                Capacity reached
              </span>
            {:else}
              <button
                type="button"
                disabled={busy}
                onclick={() => onRegisterClick(ev)}
                class="etc-spring-press inline-flex h-10 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
              >
                {busy
                  ? 'Submitting…'
                  : isFull
                    ? 'Join waitlist'
                    : ev.registration_mode === 'team'
                      ? 'Register team'
                      : 'Register seat'}
              </button>
            {/if}

            {#if linkedWf}
              <a
                href={`/workflows?guide=${encodeURIComponent(linkedWf.slug)}`}
                class="inline-flex h-10 items-center justify-center rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-4 font-display text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
              >
                Prep workflow ({linkedWf.stepsCount} steps)
              </a>
            {/if}
          {:else}
            <!-- Past Edition CTAs: only show Catch-up Workflow CTA if an actual workflow exists -->
            {#if linkedWf}
              <a
                href={`/workflows?guide=${encodeURIComponent(linkedWf.slug)}`}
                class="etc-spring-press inline-flex h-10 items-center justify-center rounded-[10px] bg-[var(--color-text)] px-5 font-display text-xs font-semibold text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)]"
              >
                Open catch-up workflow
              </a>
            {/if}

            {#if nextEv}
              <button
                type="button"
                onclick={() => onFocusEvent(nextEv.slug)}
                class="inline-flex h-10 cursor-pointer items-center px-1 text-xs font-semibold text-[var(--color-accent)] transition-colors hover:text-[var(--color-accent-strong)]"
              >
                <span class="border-b border-[var(--color-accent)]/40 pb-0.5">Next edition: {nextEv.title}</span>
              </button>
            {/if}
          {/if}

          {#if hasAnyDossierContent}
            <button
              type="button"
              aria-expanded={expanded}
              onclick={onToggleExpand}
              class="ml-auto inline-flex h-10 cursor-pointer items-center gap-2 px-1 text-xs font-semibold text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)]"
            >
              <span class="relative inline-flex h-3.5 w-3.5 items-center justify-center">
                <svg
                  aria-hidden={expanded}
                  viewBox="0 0 16 16"
                  fill="none"
                  class="etc-icon-swap absolute h-3.5 w-3.5"
                  data-active={!expanded ? 'true' : 'false'}
                >
                  <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
                <svg
                  aria-hidden={!expanded}
                  viewBox="0 0 16 16"
                  fill="none"
                  class="etc-icon-swap absolute h-3.5 w-3.5"
                  data-active={expanded ? 'true' : 'false'}
                >
                  <path d="M3.5 8h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </span>
              <span class="border-b border-current/35 pb-0.5">
                {expanded ? 'Hide details' : hasCovered ? "What's covered" : mode === 'past' ? 'Session notes' : 'View agenda'}
              </span>
            </button>
          {/if}
        </div>

        <!-- Expanded Structured Editorial Dossier + Legacy body_md Fallback -->
        {#if expanded && hasAnyDossierContent}
          <div class="etc-mask-reveal space-y-6 border-t border-[var(--color-border)] pt-5 text-sm">
            {#if hasCovered}
              <!-- 1. Core Topics / Modules -->
              {#if dossier.topics && dossier.topics.length > 0}
                <section class="space-y-3" aria-label="Core topics and modules">
                  <h4 class="font-display text-sm font-bold text-[var(--color-text)]">What's covered</h4>
                  <ol class="grid gap-3 sm:grid-cols-2">
                    {#each dossier.topics as topic, idx (idx)}
                      <li class="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                        <div class="flex items-baseline gap-2">
                          <span class="text-xs font-bold tabular-nums text-[var(--color-accent)]">
                            {idx + 1}.
                          </span>
                          <p class="text-xs font-semibold text-[var(--color-text)]">{topic.title}</p>
                        </div>
                        {#if topic.description}
                          <p class="mt-1.5 text-xs leading-relaxed text-[var(--color-text-muted)]">
                            {topic.description}
                          </p>
                        {/if}
                        {#if topic.tools && topic.tools.length > 0}
                          <div class="mt-2 flex flex-wrap gap-1.5">
                            {#each topic.tools as tool (tool)}
                              <span class="rounded-[5px] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--color-text-muted)]">
                                {tool}
                              </span>
                            {/each}
                          </div>
                        {/if}
                      </li>
                    {/each}
                  </ol>
                </section>
              {/if}

              <!-- 2. Prerequisites & Learning Outcomes Split -->
              {#if dossier.prerequisites || dossier.outcomes}
                <div class="grid gap-4 sm:grid-cols-2">
                  {#if dossier.prerequisites}
                    <section class="space-y-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4" aria-label="Prerequisites and setup">
                      <h4 class="font-display text-xs font-bold text-[var(--color-text)]">Prerequisites and setup</h4>
                      {#if hasMandatoryPrereq}
                        <p class="text-[11px] text-[var(--color-text-muted)]">Required items are clearly flagged before arrival.</p>
                      {/if}
                      {#if dossier.prerequisites.knowledge && dossier.prerequisites.knowledge.length > 0}
                        <ul class="space-y-1.5 text-xs">
                          {#each dossier.prerequisites.knowledge as req, idx (idx)}
                            <li class="flex items-baseline justify-between gap-2 text-[var(--color-text)]">
                              <span>{req.label}</span>
                              <span
                                class={[
                                  'shrink-0 text-[10px] font-semibold',
                                  req.level === 'mandatory'
                                    ? 'text-[var(--color-accent)]'
                                    : 'text-[var(--color-text-muted)]',
                                ]}
                              >
                                {req.level === 'mandatory' ? 'Required' : 'Recommended'}
                              </span>
                            </li>
                          {/each}
                        </ul>
                      {/if}
                      {#if dossier.prerequisites.software_accounts && dossier.prerequisites.software_accounts.length > 0}
                        <ul class="space-y-1.5 border-t border-[var(--color-border)] pt-2 text-xs">
                          {#each dossier.prerequisites.software_accounts as sw, idx (idx)}
                            <li class="flex items-baseline justify-between gap-2 text-[var(--color-text)]">
                              <span>{sw.label}</span>
                              <span
                                class={[
                                  'shrink-0 text-[10px] font-semibold',
                                  sw.level === 'mandatory'
                                    ? 'text-[var(--color-accent)]'
                                    : 'text-[var(--color-text-muted)]',
                                ]}
                              >
                                {sw.level === 'mandatory' ? 'Required' : 'Optional'}
                              </span>
                            </li>
                          {/each}
                        </ul>
                      {/if}
                      {#if dossier.prerequisites.hardware}
                        <p class="border-t border-[var(--color-border)] pt-2 text-xs text-[var(--color-text-muted)]">
                          <strong class="font-semibold text-[var(--color-text)]">Hardware:</strong>
                          {dossier.prerequisites.hardware}
                        </p>
                      {/if}
                    </section>
                  {/if}

                  {#if dossier.outcomes}
                    <section class="space-y-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4" aria-label="Learning outcomes">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="font-display text-xs font-bold text-[var(--color-text)]">Learning outcomes</h4>
                        {#if dossier.outcomes.hands_on_implementation}
                          <span class="rounded-[6px] bg-[var(--color-success)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--color-success)]">
                            Hands-on build
                          </span>
                        {/if}
                      </div>
                      {#if dossier.outcomes.hands_on_note}
                        <p class="text-xs text-[var(--color-text-muted)]">{dossier.outcomes.hands_on_note}</p>
                      {/if}
                      {#if dossier.outcomes.skills && dossier.outcomes.skills.length > 0}
                        <ul class="list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--color-text)]">
                          {#each dossier.outcomes.skills as skill (skill)}
                            <li>{skill}</li>
                          {/each}
                        </ul>
                      {/if}
                      {#if dossier.outcomes.technologies && dossier.outcomes.technologies.length > 0 && mode === 'upcoming'}
                        <div class="flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-2">
                          {#each dossier.outcomes.technologies as tech (tech)}
                            <span class="rounded-[5px] bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text)]">
                              {tech}
                            </span>
                          {/each}
                        </div>
                      {/if}
                    </section>
                  {/if}
                </div>
              {/if}

              <!-- 3. Speakers / Lead Mentors -->
              {#if dossier.speakers && dossier.speakers.length > 0}
                <section class="space-y-2.5" aria-label="Speakers and mentors">
                  <h4 class="font-display text-xs font-bold text-[var(--color-text)]">Speakers and mentors</h4>
                  <div class="grid gap-3 sm:grid-cols-2">
                    {#each dossier.speakers as speaker (speaker.name)}
                      <div class="flex items-center gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                        {#if speaker.avatar_url}
                          <img
                            src={speaker.avatar_url}
                            alt={speaker.name}
                            class="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[var(--color-border-strong)]"
                          />
                        {:else}
                          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-elevated)] font-display text-xs font-bold text-[var(--color-text)]">
                            {speaker.name.slice(0, 2).toUpperCase()}
                          </div>
                        {/if}
                        <div class="min-w-0">
                          <p class="truncate text-xs font-semibold text-[var(--color-text)]">{speaker.name}</p>
                          <p class="truncate text-[11px] text-[var(--color-text-muted)]">
                            {speaker.role}{speaker.organization ? `, ${speaker.organization}` : ''}
                          </p>
                        </div>
                      </div>
                    {/each}
                  </div>
                </section>
              {/if}

              <!-- 4. Additional Highlights & Track Options -->
              {#if dossier.highlights || trackChoices.length > 0}
                <div class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 text-xs text-[var(--color-text-muted)]">
                  {#if dossier.highlights?.certificate_eligible}
                    <span class="font-medium text-[var(--color-text)]">Certificate eligible</span>
                  {/if}
                  {#if dossier.highlights?.resources_included}
                    <span>Starter materials included</span>
                  {/if}
                  {#if linkedWf}
                    <span class="text-[var(--color-success)]">Catch-up workflow linked</span>
                  {/if}
                  {#if trackChoices.length > 0}
                    <span>Tracks: {trackChoices.join(', ')}</span>
                  {/if}
                </div>
                {#if dossier.highlights?.post_event_resources && dossier.highlights.post_event_resources.length > 0}
                  <div class="space-y-1 text-xs">
                    <p class="font-semibold text-[var(--color-text)]">Post-event resources</p>
                    <ul class="list-disc space-y-0.5 pl-4 text-[var(--color-text-muted)]">
                      {#each dossier.highlights.post_event_resources as resItem (resItem)}
                        <li>{resItem}</li>
                      {/each}
                    </ul>
                  </div>
                {/if}
              {/if}
            {/if}

            <!-- 5. Archive Outcomes & Media Gallery -->
            {#if hasArchiveDetails}
              <section class="space-y-3" aria-label="Archive outcomes and media">
                {#if dossier.archive?.outcomes_achievements && dossier.archive.outcomes_achievements.length > 0}
                  <div class="space-y-1.5">
                    <h4 class="font-display text-xs font-bold text-[var(--color-text)]">Edition outcomes</h4>
                    <ul class="list-disc space-y-1 pl-4 text-xs text-[var(--color-text-muted)]">
                      {#each dossier.archive.outcomes_achievements as ach (ach)}
                        <li>{ach}</li>
                      {/each}
                    </ul>
                  </div>
                {/if}

                {#if dossier.archive?.media_gallery && dossier.archive.media_gallery.length > 0}
                  <div class="space-y-2">
                    <h4 class="font-display text-xs font-bold text-[var(--color-text)]">Session gallery</h4>
                    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {#each dossier.archive.media_gallery as photo, idx (idx)}
                        <button
                          type="button"
                          onclick={() => onOpenLightbox(photo.url, ev.title, photo.caption || 'Event gallery')}
                          class="group overflow-hidden rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] text-left cursor-zoom-in"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || `${ev.title} photograph`}
                            loading="lazy"
                            class="aspect-[4/3] w-full object-contain bg-[var(--color-surface-elevated)]/60"
                          />
                          {#if photo.caption}
                            <p class="truncate px-2 py-1 text-[11px] text-[var(--color-text-muted)]">
                              {photo.caption}
                            </p>
                          {/if}
                        </button>
                      {/each}
                    </div>
                  </div>
                {/if}
              </section>
            {/if}

            <!-- 6. Backward-compatible Markdown Body -->
            {#if hasBodyMd}
              <div class={hasCovered || hasArchiveDetails ? 'space-y-3 border-t border-[var(--color-border)] pt-4 text-sm' : 'space-y-3 text-sm'}>
                {@html renderSafeMarkdown(ev.body_md)}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  </div>
</article>

<style>
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
