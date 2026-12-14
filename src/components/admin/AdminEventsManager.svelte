<script lang="ts">
  import { onMount } from 'svelte';
  import {
    CATEGORY_TRACKS,
    DIFFICULTY_LEVELS,
    EVENT_TYPES,
    PARTICIPATION_MODES,
    REGISTRATION_MODES,
    getEventTypeLabel,
    parseEventDossier,
    parseTrackOptions,
    type DifficultyLevel,
    type EventMediaItem,
    type EventModuleTopic,
    type EventPrerequisiteItem,
    type EventSpeaker,
    type ParticipationMode,
    type RegistrationMode,
  } from '../../lib/events/dossier';
  import {
    deleteAdminEvent,
    getMyProfile,
    listAdminEvents,
    saveAdminEvent,
    slugifyTitle,
    uploadEventBanner,
    type AuditLogRow,
    type EventRow,
    type EventSeatCount,
    type ProfileRow,
  } from '../../lib/events/eventService';
  import { renderSafeMarkdown } from '../../lib/markdown/renderSafe';
  import type { Database } from '../../lib/supabase/database.types';
  import AdminDossierEditor from './AdminDossierEditor.svelte';

  type EventStatus = Database['public']['Enums']['event_status'];
  type EditorTab = 'basics' | 'registration' | 'covered' | 'archive' | 'preview';

  let loading = $state(true);
  let profile = $state<ProfileRow | null>(null);
  let events = $state<EventRow[]>([]);
  let counts = $state<Record<string, EventSeatCount>>({});
  let auditLogs = $state<AuditLogRow[]>([]);

  let editingId = $state<string | undefined>(undefined);
  let title = $state('');
  let slug = $state('');
  let slugTouched = $state(false);
  let summary = $state('');
  let bodyMd = $state('');
  let coverImageUrl = $state('');
  let venue = $state('');
  let startsAtLocal = $state('');
  let endsAtLocal = $state('');
  let deadlineLocal = $state('');
  let capacity = $state(50);
  let status = $state<EventStatus>('draft');
  let previousEventId = $state('');

  // Structured taxonomy & registration fields
  let eventType = $state<string>('hands_on_workshop');
  let categoryTrack = $state<string>('General Technology');
  let registrationMode = $state<RegistrationMode>('individual');
  let externalRegistrationUrl = $state('');
  let externalPlatformName = $state('');
  let waitlistEnabled = $state(true);
  let participationMode = $state<ParticipationMode>('solo');
  let difficultyLevel = $state<DifficultyLevel>('intermediate');
  let teamMinSize = $state(1);
  let teamMaxSize = $state(4);
  let trackOptionsText = $state('');
  let specialInstructions = $state('');

  // Structured What's Covered + Archive dossier fields
  let duration = $state('');
  let topics = $state<EventModuleTopic[]>([]);
  let knowledgePrereqs = $state<EventPrerequisiteItem[]>([]);
  let softwarePrereqs = $state<EventPrerequisiteItem[]>([]);
  let hardwareReq = $state('');
  let speakers = $state<EventSpeaker[]>([]);
  let skillsText = $state('');
  let technologiesText = $state('');
  let handsOn = $state(true);
  let handsOnNote = $state('');
  let certificateEligible = $state(false);
  let resourcesIncluded = $state(true);
  let postResourcesText = $state('');
  let attendanceHighlight = $state('');
  let achievementsText = $state('');
  let mediaGallery = $state<EventMediaItem[]>([]);

  let editorTab = $state<EditorTab>('basics');
  let showEventsList = $state(false);
  let showAuditLog = $state(false);
  let saving = $state(false);
  let uploading = $state(false);
  let errorMsg = $state('');
  let statusBanner = $state('');

  function toLocalInput(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function fromLocalInput(local: string): string | null {
    if (!local.trim()) return null;
    const d = new Date(local);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function splitLines(raw: string): string[] {
    return raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function splitCsv(raw: string): string[] {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function resetForm() {
    editingId = undefined;
    title = '';
    slug = '';
    slugTouched = false;
    summary = '';
    bodyMd = '';
    coverImageUrl = '';
    venue = 'Data Engineering Lab, MVGRCE';
    const nextWeek = new Date(Date.now() + 7 * 86_400_000);
    nextWeek.setHours(10, 0, 0, 0);
    startsAtLocal = toLocalInput(nextWeek.toISOString());
    endsAtLocal = '';
    deadlineLocal = '';
    capacity = 50;
    status = 'draft';
    previousEventId = '';

    eventType = 'hands_on_workshop';
    categoryTrack = 'General Technology';
    registrationMode = 'individual';
    externalRegistrationUrl = '';
    externalPlatformName = '';
    waitlistEnabled = true;
    participationMode = 'solo';
    difficultyLevel = 'intermediate';
    teamMinSize = 1;
    teamMaxSize = 4;
    trackOptionsText = '';
    specialInstructions = '';

    duration = '';
    topics = [];
    knowledgePrereqs = [];
    softwarePrereqs = [];
    hardwareReq = '';
    speakers = [];
    skillsText = '';
    technologiesText = '';
    handsOn = true;
    handsOnNote = '';
    certificateEligible = false;
    resourcesIncluded = true;
    postResourcesText = '';
    attendanceHighlight = '';
    achievementsText = '';
    mediaGallery = [];

    editorTab = 'basics';
    errorMsg = '';
    statusBanner = '';
  }

  function loadIntoEditor(ev: EventRow) {
    editingId = ev.id;
    title = ev.title;
    slug = ev.slug;
    slugTouched = true;
    summary = ev.summary;
    bodyMd = ev.body_md;
    coverImageUrl = ev.cover_image_url ?? '';
    venue = ev.venue;
    startsAtLocal = toLocalInput(ev.starts_at);
    endsAtLocal = toLocalInput(ev.ends_at);
    deadlineLocal = toLocalInput(ev.registration_deadline);
    capacity = ev.capacity;
    status = ev.status;
    previousEventId = ev.previous_event_id ?? '';

    eventType = ev.event_type || 'hands_on_workshop';
    categoryTrack = ev.category_track || 'General Technology';
    registrationMode = (ev.registration_mode as RegistrationMode) || 'individual';
    externalRegistrationUrl = ev.external_registration_url ?? '';
    externalPlatformName = ev.external_platform_name ?? '';
    waitlistEnabled = ev.waitlist_enabled ?? true;
    participationMode = (ev.participation_mode as ParticipationMode) || 'solo';
    difficultyLevel = (ev.difficulty_level as DifficultyLevel) || 'intermediate';
    teamMinSize = ev.team_min_size ?? 1;
    teamMaxSize = ev.team_max_size ?? 4;
    trackOptionsText = parseTrackOptions(ev.track_options).join(', ');

    const parsed = parseEventDossier(ev.dossier);
    duration = parsed.duration ?? '';
    topics = (parsed.topics ?? []).map((t) => ({ ...t, tools: [...(t.tools ?? [])] }));
    knowledgePrereqs = (parsed.prerequisites?.knowledge ?? []).map((p) => ({ ...p }));
    softwarePrereqs = (parsed.prerequisites?.software_accounts ?? []).map((p) => ({ ...p }));
    hardwareReq = parsed.prerequisites?.hardware ?? '';
    speakers = (parsed.speakers ?? []).map((s) => ({ ...s }));
    skillsText = (parsed.outcomes?.skills ?? []).join('\n');
    technologiesText = (parsed.outcomes?.technologies ?? []).join(', ');
    handsOn = parsed.outcomes?.hands_on_implementation ?? true;
    handsOnNote = parsed.outcomes?.hands_on_note ?? '';
    certificateEligible = parsed.highlights?.certificate_eligible ?? false;
    resourcesIncluded = parsed.highlights?.resources_included ?? true;
    postResourcesText = (parsed.highlights?.post_event_resources ?? []).join('\n');
    specialInstructions = parsed.registration_config?.special_instructions ?? '';
    attendanceHighlight = parsed.archive?.attendance_highlight ?? '';
    achievementsText = (parsed.archive?.outcomes_achievements ?? []).join('\n');
    mediaGallery = (parsed.archive?.media_gallery ?? []).map((m) => ({ ...m }));

    errorMsg = '';
    statusBanner = '';
  }

  function handleTitleInput() {
    if (!slugTouched && !editingId) {
      slug = slugifyTitle(title);
    }
  }

  function buildDossierPayload() {
    const cleanTopics = topics.filter((t) => t.title.trim());
    const cleanKnowledge = knowledgePrereqs.filter((k) => k.label.trim());
    const cleanSoftware = softwarePrereqs.filter((s) => s.label.trim());
    const cleanSpeakers = speakers.filter((s) => s.name.trim());
    const cleanSkills = splitLines(skillsText);
    const cleanTech = splitCsv(technologiesText);
    const cleanPostRes = splitLines(postResourcesText);
    const cleanAchievements = splitLines(achievementsText);
    const cleanGallery = mediaGallery.filter((m) => m.url.trim());

    const hasOutcomes =
      cleanSkills.length > 0 || cleanTech.length > 0 || handsOnNote.trim().length > 0;
    const hasHighlights =
      certificateEligible || cleanPostRes.length > 0 || !resourcesIncluded;

    return parseEventDossier({
      ...(duration.trim() ? { duration: duration.trim() } : {}),
      ...(cleanTopics.length > 0 ? { topics: cleanTopics } : {}),
      ...(cleanKnowledge.length > 0 || cleanSoftware.length > 0 || hardwareReq.trim()
        ? {
            prerequisites: {
              knowledge: cleanKnowledge,
              software_accounts: cleanSoftware,
              hardware: hardwareReq.trim(),
            },
          }
        : {}),
      ...(cleanSpeakers.length > 0 ? { speakers: cleanSpeakers } : {}),
      ...(hasOutcomes
        ? {
            outcomes: {
              skills: cleanSkills,
              technologies: cleanTech,
              hands_on_implementation: handsOn,
              hands_on_note: handsOnNote.trim(),
            },
          }
        : {}),
      ...(hasHighlights
        ? {
            highlights: {
              certificate_eligible: certificateEligible,
              resources_included: resourcesIncluded,
              post_event_resources: cleanPostRes,
            },
          }
        : {}),
      ...(specialInstructions.trim()
        ? { registration_config: { special_instructions: specialInstructions.trim() } }
        : {}),
      ...(attendanceHighlight.trim() ||
      cleanAchievements.length > 0 ||
      cleanGallery.length > 0
        ? {
            archive: {
              attendance_highlight: attendanceHighlight.trim(),
              outcomes_achievements: cleanAchievements,
              media_gallery: cleanGallery,
            },
          }
        : {}),
    });
  }

  async function refreshAdmin() {
    loading = true;
    errorMsg = '';
    try {
      profile = await getMyProfile();
      if (profile?.role === 'admin') {
        const res = await listAdminEvents();
        events = res.events;
        counts = res.counts;
        auditLogs = res.auditLogs;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to load admin console.';
    } finally {
      loading = false;
    }
  }

  async function handleFileSelect(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    uploading = true;
    errorMsg = '';
    try {
      coverImageUrl = await uploadEventBanner(file, title || 'Event poster', 'events');
      statusBanner = 'Portrait poster compressed cleanly to WebP (uncropped aspect ratio preserved).';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Poster upload failed.';
    } finally {
      uploading = false;
      input.value = '';
    }
  }

  async function handleSave(e: SubmitEvent, overrideStatus?: EventStatus) {
    e.preventDefault();
    if (saving) return;

    const targetStatus = overrideStatus ?? status;
    const startsIso = fromLocalInput(startsAtLocal);
    if (!title.trim() || !slug.trim() || !startsIso) {
      errorMsg = 'Title, URL slug, and start time are required.';
      editorTab = 'basics';
      return;
    }

    if (registrationMode === 'external' && !externalRegistrationUrl.trim()) {
      errorMsg = 'External registration URL is required when registration mode is set to External.';
      editorTab = 'registration';
      return;
    }

    const minSize = Math.max(1, Math.min(20, Number(teamMinSize) || 1));
    const maxSize = Math.max(minSize, Math.min(20, Number(teamMaxSize) || minSize));

    saving = true;
    errorMsg = '';
    statusBanner = '';
    try {
      const saved = await saveAdminEvent({
        id: editingId,
        slug: slugifyTitle(slug) || slug,
        title,
        summary,
        body_md: bodyMd,
        cover_image_url: coverImageUrl.trim() || null,
        venue,
        starts_at: startsIso,
        ends_at: fromLocalInput(endsAtLocal),
        registration_deadline: fromLocalInput(deadlineLocal),
        capacity: Math.max(1, Number(capacity) || 50),
        status: targetStatus,
        previous_event_id: previousEventId || null,
        event_type: eventType,
        category_track: categoryTrack,
        registration_mode: registrationMode,
        external_registration_url:
          registrationMode === 'external' ? externalRegistrationUrl.trim() || null : null,
        external_platform_name:
          registrationMode === 'external' ? externalPlatformName.trim() : '',
        waitlist_enabled: waitlistEnabled,
        participation_mode: participationMode,
        difficulty_level: difficultyLevel,
        team_min_size: minSize,
        team_max_size: maxSize,
        track_options: splitCsv(trackOptionsText),
        dossier: buildDossierPayload(),
      });
      await refreshAdmin();
      loadIntoEditor(saved);
      statusBanner = `Saved "${saved.title}" (${saved.status}).`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not save event.';
    } finally {
      saving = false;
    }
  }

  async function handleDelete() {
    if (!editingId || saving) return;
    saving = true;
    errorMsg = '';
    try {
      await deleteAdminEvent(editingId);
      resetForm();
      await refreshAdmin();
      statusBanner = 'Event deleted.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not delete event.';
    } finally {
      saving = false;
    }
  }

  onMount(() => {
    resetForm();
    void refreshAdmin();
  });
</script>

{#if loading}
  <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-text-muted)]">
    Checking permissions…
  </div>
{:else if !profile || profile.role !== 'admin'}
  <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
    <h2 class="text-xl font-semibold tracking-tight text-[var(--color-text)]">
      Admin role required
    </h2>
    <p class="mt-2 max-w-lg text-sm text-[var(--color-text-muted)]">
      Event creation, publishing, and media uploads are protected by Postgres Row-Level Security for users with the <strong class="font-semibold text-[var(--color-text)]">admin</strong> role.
    </p>
    <div class="mt-5 flex gap-3">
      <a
        href="/events"
        class="inline-flex h-10 items-center rounded-[10px] bg-[var(--color-text)] px-4 font-display text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
      >
        Browse public events
      </a>
      {#if !profile}
        <a
          href="/login?next=/admin/events"
          class="inline-flex h-10 items-center rounded-[10px] border border-[var(--color-border-strong)] px-4 font-display text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          Login
        </a>
      {/if}
    </div>
  </div>
{:else}
  {#if errorMsg}
    <div role="alert" class="mb-6 rounded-[12px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
      {errorMsg}
    </div>
  {/if}
  {#if statusBanner}
    <div role="status" class="mb-6 rounded-[12px] border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-sm text-[var(--color-success)]">
      {statusBanner}
    </div>
  {/if}

  <div class="grid min-w-0 gap-6 xl:grid-cols-12">
    <!-- Sidebar: Compact collapsible Event list + Audit log -->
    <div class="min-w-0 space-y-4 xl:col-span-4">
      <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showEventsList}
            onclick={() => (showEventsList = !showEventsList)}
            class="flex min-w-0 cursor-pointer items-center gap-2 text-left text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-accent)]"
          >
            <span>Events ({events.length})</span>
            <span class="text-xs font-medium text-[var(--color-text-muted)]">
              {showEventsList ? 'Hide' : 'Expand'}
            </span>
          </button>
          <button
            type="button"
            onclick={resetForm}
            class="cursor-pointer rounded-[8px] bg-[var(--color-text)] px-3 py-1.5 text-xs font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            New event
          </button>
        </div>

        {#if !showEventsList}
          <p class="mt-2 truncate text-xs text-[var(--color-text-muted)]">
            {editingId ? `Editing: ${title}` : `${events.length} saved — click Expand to switch events`}
          </p>
        {:else}
          <ul class="mt-3 space-y-2">
            {#each events as ev (ev.id)}
              {@const c = counts[ev.id] ?? { confirmed_count: 0, waitlisted_count: 0 }}
              <li>
                <button
                  type="button"
                  onclick={() => loadIntoEditor(ev)}
                  class={[
                    'w-full cursor-pointer rounded-[10px] border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]',
                    editingId === ev.id
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/6'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]',
                  ]}
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-xs font-semibold text-[var(--color-text)]">{ev.title}</span>
                    <span class="rounded-full bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[10px] font-medium capitalize text-[var(--color-text-muted)]">
                      {ev.status}
                    </span>
                  </div>
                  <p class="mt-0.5 text-[11px] tabular-nums text-[var(--color-text-muted)]">
                    {c.confirmed_count}/{ev.capacity} seats, {new Date(ev.starts_at).toLocaleDateString()}
                  </p>
                </button>
              </li>
            {:else}
              <li class="py-3 text-center text-xs text-[var(--color-text-muted)]">
                No events created yet.
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <button
          type="button"
          aria-expanded={showAuditLog}
          onclick={() => (showAuditLog = !showAuditLog)}
          class="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-accent)]"
        >
          <span>Audit log ({auditLogs.length})</span>
          <span class="text-xs font-medium text-[var(--color-text-muted)]">
            {showAuditLog ? 'Hide' : 'Expand'}
          </span>
        </button>

        {#if showAuditLog}
          <ul class="mt-3 space-y-2.5 border-t border-[var(--color-border)] pt-3 text-xs">
            {#each auditLogs as log (log.id)}
              <li class="border-b border-[var(--color-border)] pb-2 last:border-b-0 last:pb-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-[var(--color-text)]">{log.action}</span>
                  <span class="text-[11px] tabular-nums text-[var(--color-text-muted)]">
                    {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p class="truncate text-[11px] text-[var(--color-text-muted)]">
                  {(log.metadata as Record<string, string>)?.title ?? log.entity_id}
                </p>
              </li>
            {:else}
              <li class="text-xs text-[var(--color-text-muted)]">No admin mutations recorded yet.</li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>

    <!-- Main editor -->
    <form
      onsubmit={(e) => handleSave(e)}
      class="min-w-0 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-7 xl:col-span-8"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <h2 class="text-xl font-bold tracking-tight text-[var(--color-text)]">
          {editingId ? 'Edit event' : 'Create event'}
        </h2>
        <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Event editor sections">
          {#each [
            { id: 'basics', label: 'Basics' },
            { id: 'registration', label: 'Registration' },
            { id: 'covered', label: "What's covered" },
            { id: 'archive', label: 'Archive & notes' },
            { id: 'preview', label: 'Preview' },
          ] as tab (tab.id)}
            <button
              type="button"
              role="tab"
              aria-selected={editorTab === tab.id}
              onclick={() => (editorTab = tab.id as EditorTab)}
              class={[
                'cursor-pointer rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors',
                editorTab === tab.id
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
              ]}
            >
              {tab.label}
            </button>
          {/each}
        </div>
      </div>

      {#if editorTab === 'preview'}
        <div class="mt-6 grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
          {#if coverImageUrl}
            <div class="flex items-start justify-center rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/70 p-3">
              <img
                src={coverImageUrl}
                alt={title}
                class="max-h-72 w-auto rounded-[8px] object-contain"
              />
            </div>
          {/if}
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
              <span class="font-semibold text-[var(--color-accent)]">{categoryTrack}</span>
              <span>{getEventTypeLabel(eventType)}</span>
              <span>{registrationMode}</span>
            </div>
            <h3 class="text-2xl font-bold text-[var(--color-text)]">{title || 'Untitled event'}</h3>
            {#if summary}
              <p class="text-sm text-[var(--color-text-muted)]">{summary}</p>
            {/if}
            {#if topics.length > 0}
              <div class="space-y-1.5 border-t border-[var(--color-border)] pt-3">
                <p class="text-xs font-semibold text-[var(--color-text)]">Structured modules ({topics.length})</p>
                <ul class="space-y-1 text-xs text-[var(--color-text-muted)]">
                  {#each topics.filter((t) => t.title.trim()) as topic, idx}
                    <li>{idx + 1}. {topic.title}</li>
                  {/each}
                </ul>
              </div>
            {/if}
            <div class="space-y-3 border-t border-[var(--color-border)] pt-4 text-sm">
              {@html renderSafeMarkdown(bodyMd || '_No Markdown details added._')}
            </div>
          </div>
        </div>
      {:else if editorTab === 'basics'}
        <div class="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <div class="min-w-0 sm:col-span-2">
            <label for="ev-title" class="block text-xs font-semibold text-[var(--color-text)]">Title</label>
            <input
              id="ev-title"
              type="text"
              required
              bind:value={title}
              oninput={handleTitleInput}
              placeholder="e.g. Zero-to-Inference RAG Workshop"
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-slug" class="block text-xs font-semibold text-[var(--color-text)]">URL slug</label>
            <input
              id="ev-slug"
              type="text"
              required
              bind:value={slug}
              oninput={() => (slugTouched = true)}
              placeholder="rag-workshop-2026"
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-venue" class="block text-xs font-semibold text-[var(--color-text)]">Venue</label>
            <input
              id="ev-venue"
              type="text"
              bind:value={venue}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-type" class="block text-xs font-semibold text-[var(--color-text)]">Event type</label>
            <select
              id="ev-type"
              bind:value={eventType}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              {#each EVENT_TYPES as opt (opt.value)}
                <option value={opt.value}>{opt.label}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="ev-track" class="block text-xs font-semibold text-[var(--color-text)]">Category / technology track</label>
            <select
              id="ev-track"
              bind:value={categoryTrack}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              {#each CATEGORY_TRACKS as track (track)}
                <option value={track}>{track}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="ev-starts" class="block text-xs font-semibold text-[var(--color-text)]">Starts at</label>
            <input
              id="ev-starts"
              type="datetime-local"
              required
              bind:value={startsAtLocal}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-ends" class="block text-xs font-semibold text-[var(--color-text)]">Ends at (optional)</label>
            <input
              id="ev-ends"
              type="datetime-local"
              bind:value={endsAtLocal}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-difficulty" class="block text-xs font-semibold text-[var(--color-text)]">Difficulty</label>
            <select
              id="ev-difficulty"
              bind:value={difficultyLevel}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              {#each DIFFICULTY_LEVELS as diff (diff.value)}
                <option value={diff.value}>{diff.label}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="ev-status" class="block text-xs font-semibold text-[var(--color-text)]">Publication status</label>
            <select
              id="ev-status"
              bind:value={status}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div class="sm:col-span-2">
            <label for="ev-parent" class="block text-xs font-semibold text-[var(--color-text)]">
              Integrated series link (follows previous edition)
            </label>
            <select
              id="ev-parent"
              bind:value={previousEventId}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              <option value="">Standalone event (no prerequisite edition)</option>
              {#each events.filter((candidate) => candidate.id !== editingId) as candidate (candidate.id)}
                <option value={candidate.id}>{candidate.title} ({new Date(candidate.starts_at).toLocaleDateString()})</option>
              {/each}
            </select>
          </div>

          <div class="sm:col-span-2">
            <label for="ev-summary" class="block text-xs font-semibold text-[var(--color-text)]">Short overview</label>
            <input
              id="ev-summary"
              type="text"
              bind:value={summary}
              placeholder="Concise overview displayed inside the event dossier"
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div class="sm:col-span-2">
            <label for="ev-cover" class="block text-xs font-semibold text-[var(--color-text)]">
              Portrait poster (uncropped aspect ratio preserved)
            </label>
            <div class="mt-1.5 flex flex-wrap items-center gap-3">
              <input
                id="ev-cover"
                type="url"
                bind:value={coverImageUrl}
                placeholder="https://... or upload portrait poster"
                class="min-w-0 flex-1 rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
              />
              <label class="inline-flex h-9 cursor-pointer items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]">
                {uploading ? 'Compressing…' : 'Upload poster'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  class="sr-only"
                  disabled={uploading}
                  onchange={handleFileSelect}
                />
              </label>
            </div>
            {#if coverImageUrl}
              <div class="mt-3 inline-block rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/70 p-2">
                <img
                  src={coverImageUrl}
                  alt={title || 'Event poster preview'}
                  class="max-h-48 w-auto rounded-[6px] object-contain"
                />
              </div>
            {/if}
          </div>
        </div>
      {:else if editorTab === 'registration'}
        <div class="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label for="ev-reg-mode" class="block text-xs font-semibold text-[var(--color-text)]">Registration mode</label>
            <select
              id="ev-reg-mode"
              bind:value={registrationMode}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              {#each REGISTRATION_MODES as mode (mode.value)}
                <option value={mode.value}>{mode.label}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="ev-participation" class="block text-xs font-semibold text-[var(--color-text)]">Participation format</label>
            <select
              id="ev-participation"
              bind:value={participationMode}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            >
              {#each PARTICIPATION_MODES as pMode (pMode.value)}
                <option value={pMode.value}>{pMode.label}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="ev-cap" class="block text-xs font-semibold text-[var(--color-text)]">Maximum capacity</label>
            <input
              id="ev-cap"
              type="number"
              min="1"
              max="5000"
              required
              bind:value={capacity}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div>
            <label for="ev-deadline" class="block text-xs font-semibold text-[var(--color-text)]">Registration deadline</label>
            <input
              id="ev-deadline"
              type="datetime-local"
              bind:value={deadlineLocal}
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          {#if registrationMode === 'external'}
            <div>
              <label for="ev-ext-platform" class="block text-xs font-semibold text-[var(--color-text)]">External platform name</label>
              <input
                id="ev-ext-platform"
                type="text"
                bind:value={externalPlatformName}
                placeholder="e.g. Unstop, Lu.ma, Google Forms"
                class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
            <div>
              <label for="ev-ext-url" class="block text-xs font-semibold text-[var(--color-text)]">External registration URL</label>
              <input
                id="ev-ext-url"
                type="url"
                bind:value={externalRegistrationUrl}
                placeholder="https://..."
                class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
          {/if}

          {#if registrationMode === 'team' || participationMode !== 'solo'}
            <div>
              <label for="ev-team-min" class="block text-xs font-semibold text-[var(--color-text)]">Minimum team size</label>
              <input
                id="ev-team-min"
                type="number"
                min="1"
                max="20"
                bind:value={teamMinSize}
                class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
            <div>
              <label for="ev-team-max" class="block text-xs font-semibold text-[var(--color-text)]">Maximum team size</label>
              <input
                id="ev-team-max"
                type="number"
                min="1"
                max="20"
                bind:value={teamMaxSize}
                class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
          {/if}

          <div class="sm:col-span-2">
            <label for="ev-track-opts" class="block text-xs font-semibold text-[var(--color-text)]">
              Track choices for registrants (comma-separated, optional)
            </label>
            <input
              id="ev-track-opts"
              type="text"
              bind:value={trackOptionsText}
              placeholder="e.g. Agentic Workflows, Computer Vision, Full-Stack AI"
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div class="sm:col-span-2">
            <label for="ev-reg-notes" class="block text-xs font-semibold text-[var(--color-text)]">
              Special registration instructions (optional)
            </label>
            <input
              id="ev-reg-notes"
              type="text"
              bind:value={specialInstructions}
              placeholder="e.g. Bring valid college ID card and laptop with pre-installed dependencies"
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)]"
            />
          </div>

          <div class="sm:col-span-2 pt-1">
            <label class="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--color-text)]">
              <input type="checkbox" bind:checked={waitlistEnabled} class="rounded border-[var(--color-border-strong)]" />
              Enable automatic waitlist once capacity is reached
            </label>
          </div>
        </div>
      {:else if editorTab === 'covered'}
        <div class="mt-5">
          <AdminDossierEditor
            section="covered"
            eventTitle={title}
            bind:duration
            bind:topics
            bind:knowledgePrereqs
            bind:softwarePrereqs
            bind:hardwareReq
            bind:speakers
            bind:skillsText
            bind:technologiesText
            bind:handsOn
            bind:handsOnNote
            bind:certificateEligible
            bind:resourcesIncluded
            bind:postResourcesText
          />
        </div>
      {:else}
        <div class="mt-5 space-y-5">
          <AdminDossierEditor
            section="archive"
            eventTitle={title}
            bind:attendanceHighlight
            bind:achievementsText
            bind:mediaGallery
          />

          <div>
            <label for="ev-body" class="block text-xs font-semibold text-[var(--color-text)]">
              Additional Markdown dossier notes (optional, XSS-sanitized)
            </label>
            <p class="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
              Preserved alongside structured What's Covered fields for full backward compatibility.
            </p>
            <textarea
              id="ev-body"
              rows="8"
              bind:value={bodyMd}
              placeholder="## Overview&#10;Session outline, timing notes, or archive takeaways."
              class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] p-3.5 text-xs leading-relaxed text-[var(--color-text)]"
            ></textarea>
          </div>
        </div>
      {/if}

      <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-5">
        <div class="flex flex-wrap gap-2.5">
          <button
            type="submit"
            disabled={saving}
            class="inline-flex h-10 cursor-pointer items-center rounded-[10px] bg-[var(--color-text)] px-5 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            {saving ? 'Saving…' : 'Save event'}
          </button>
          {#if status !== 'published'}
            <button
              type="button"
              disabled={saving}
              onclick={(e) => handleSave(e as unknown as SubmitEvent, 'published')}
              class="inline-flex h-10 cursor-pointer items-center rounded-[10px] border border-[var(--color-success)]/35 bg-[var(--color-success)]/10 px-4 text-sm font-medium text-[var(--color-success)] hover:bg-[var(--color-success)] hover:text-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Publish live
            </button>
          {:else}
            <button
              type="button"
              disabled={saving}
              onclick={(e) => handleSave(e as unknown as SubmitEvent, 'draft')}
              class="inline-flex h-10 cursor-pointer items-center rounded-[10px] border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Unpublish to draft
            </button>
          {/if}
        </div>

        {#if editingId}
          <button
            type="button"
            disabled={saving}
            onclick={handleDelete}
            class="cursor-pointer rounded-[8px] px-3 py-2 text-xs font-semibold text-[var(--color-danger)] hover:bg-red-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            Delete event
          </button>
        {/if}
      </div>
    </form>
  </div>
{/if}
