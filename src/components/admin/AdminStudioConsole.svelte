<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    getMyProfile,
    listAdminEvents,
    slugifyTitle,
    type AuditLogRow,
    type EventRow,
    type EventSeatCount,
    type ProfileRow,
  } from '../../lib/events/eventService';
  import { renderSafeMarkdown } from '../../lib/markdown/renderSafe';
  import {
    createSignedSubmissionDownload,
    listStaffReviewQueue,
    listStaffWorkflows,
    saveWorkflowAndItems,
    submitMentorReview,
    type ReviewQueueItem,
    type TaskType,
    type WorkflowBundle,
  } from '../../lib/workflows/teachingService';
  import type { Database } from '../../lib/supabase/database.types';
  import { getBatchYearOptions } from '../../lib/academicYear';
  import {
    deleteBroadcastNotification,
    listRecentNotifications,
    sendBroadcastNotification,
    type NotificationRow,
  } from '../../lib/platform/notificationService';
  import AdminHeroMotion from './AdminHeroMotion.svelte';
  import AdminEventsManager from './AdminEventsManager.svelte';
  import AdminCertificatesStudio from './AdminCertificatesStudio.svelte';
  import { awardSubmissionXp } from '../../lib/xp/xpService';

  type StatusChoice = Database['public']['Enums']['event_status'];
  type AdminSection = 'overview' | 'events' | 'workflows' | 'reviews' | 'certificates' | 'notifications' | 'audit';

  let loading = $state(true);
  let profile = $state<ProfileRow | null>(null);
  let activeSection = $state<AdminSection>('overview');
  let mobileRailEl = $state<HTMLElement | null>(null);
  let mobilePillLeft = $state(0);
  let mobilePillWidth = $state(0);
  let mobileTabRefs = $state<Record<string, HTMLButtonElement | null>>({});

  function updateMobilePill() {
    const btn = mobileTabRefs[activeSection];
    if (!btn || !mobileRailEl) return;
    mobilePillLeft = btn.offsetLeft;
    mobilePillWidth = btn.offsetWidth;
    btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  function selectAdminSection(section: AdminSection) {
    activeSection = section;
    void tick().then(() => updateMobilePill());
  }

  $effect(() => {
    void activeSection;
    void loading;
    void tick().then(() => updateMobilePill());
  });
  let errorMsg = $state('');
  let statusBanner = $state('');
  let showMatrix = $state(false);
  let showAuditOverview = $state(false);
  let showWorkflowList = $state(false);
  let showReviewQueue = $state(false);

  // Admin telemetry state
  let adminEvents = $state<EventRow[]>([]);
  let eventCounts = $state<Record<string, EventSeatCount>>({});
  let auditLogs = $state<AuditLogRow[]>([]);
  let sentNotifications = $state<NotificationRow[]>([]);
  let notifTitle = $state('');
  let notifBody = $state('');
  let notifLink = $state('/events');
  let notifAudience = $state('all');
  let notifStyle = $state<'compact' | 'image' | 'reminder'>('compact');
  let notifImageUrl = $state('/events/unlock-ai-2.webp');
  let notifRepeatMinutes = $state(5);
  let sendingNotif = $state(false);
  const batchChoices = getBatchYearOptions();

  // Mentor review queue state
  let queue = $state<ReviewQueueItem[]>([]);
  let selectedSubId = $state<string | null>(null);
  let decision = $state<'in_review' | 'approved' | 'changes_requested'>('approved');
  let scoreInput = $state<string>('90');
  let feedbackMd = $state('');
  let savingReview = $state(false);

  // Workflow authoring state
  let wfBundles = $state<WorkflowBundle[]>([]);
  let editingWfId = $state<string | undefined>(undefined);
  let wfTitle = $state('');
  let wfSlug = $state('');
  let wfSlugTouched = $state(false);
  let wfSummary = $state('');
  let wfEventId = $state<string>('');
  let wfStatus = $state<StatusChoice>('draft');
  let wfSteps = $state<Array<{ title: string; body_md: string }>>([
    { title: 'Environment setup', body_md: 'Clone the starter repository and install dependencies.' },
  ]);
  let wfTasks = $state<
    Array<{ title: string; task_type: TaskType; description_md: string; rubric_md: string }>
  >([
    {
      title: 'Submit project link',
      task_type: 'code',
      description_md: 'Share your repository link with tests and README notes.',
      rubric_md: '- Working entrypoint\n- Clean commit history',
    },
  ]);
  let savingWf = $state(false);

  const selectedItem = $derived(
    queue.find((item) => item.submission.id === selectedSubId) ?? queue[0] ?? null,
  );

  const upcomingEventsCount = $derived(
    adminEvents.filter((ev) => new Date(ev.starts_at).getTime() > Date.now() && ev.status === 'published').length,
  );

  const confirmedSeatsTotal = $derived(
    Object.values(eventCounts).reduce((acc, c) => acc + c.confirmed_count, 0),
  );

  const pendingReviewsCount = $derived(
    queue.filter((item) => item.submission.status === 'submitted' || item.submission.status === 'in_review').length,
  );

  const isAdmin = $derived(profile?.role === 'admin');

  function isEventCompleted(ev: EventRow): boolean {
    const end = ev.ends_at ? new Date(ev.ends_at).getTime() : new Date(ev.starts_at).getTime();
    return end < Date.now();
  }

  function selectSubmission(item: ReviewQueueItem) {
    selectedSubId = item.submission.id;
    decision =
      item.review?.decision === 'approved' || item.review?.decision === 'changes_requested'
        ? item.review.decision
        : 'approved';
    scoreInput =
      item.review?.score !== null && item.review?.score !== undefined ? String(item.review.score) : '90';
    feedbackMd = item.review?.feedback_md ?? '';
    errorMsg = '';
    statusBanner = '';
  }

  function resetWorkflowForm() {
    editingWfId = undefined;
    wfTitle = '';
    wfSlug = '';
    wfSlugTouched = false;
    wfSummary = '';
    wfEventId = '';
    wfStatus = 'draft';
    wfSteps = [{ title: 'Setup starter repo', body_md: '' }];
    wfTasks = [
      {
        title: 'Submit implementation',
        task_type: 'code',
        description_md: '',
        rubric_md: '',
      },
    ];
    errorMsg = '';
    statusBanner = '';
  }

  function loadWorkflow(bundle: WorkflowBundle) {
    editingWfId = bundle.workflow.id;
    wfTitle = bundle.workflow.title;
    wfSlug = bundle.workflow.slug;
    wfSlugTouched = true;
    wfSummary = bundle.workflow.summary;
    wfEventId = bundle.workflow.event_id ?? '';
    wfStatus = bundle.workflow.status;
    wfSteps =
      bundle.steps.length > 0
        ? bundle.steps.map((s) => ({ title: s.title, body_md: s.body_md }))
        : [{ title: '', body_md: '' }];
    wfTasks =
      bundle.tasks.length > 0
        ? bundle.tasks.map((t) => ({
            title: t.title,
            task_type: t.task_type,
            description_md: t.description_md,
            rubric_md: t.rubric_md,
          }))
        : [];
    errorMsg = '';
    statusBanner = '';
  }

  async function refreshAll() {
    loading = true;
    errorMsg = '';
    try {
      profile = await getMyProfile();
      if (profile && (profile.role === 'admin' || profile.role === 'mentor')) {
        const [q, wfs, evRes, notifs] = await Promise.all([
          listStaffReviewQueue(),
          listStaffWorkflows(),
          profile.role === 'admin'
            ? listAdminEvents()
            : Promise.resolve({ events: [], counts: {}, auditLogs: [] }),
          listRecentNotifications(20).catch(() => []),
        ]);
        queue = q;
        wfBundles = wfs;
        adminEvents = evRes.events;
        eventCounts = evRes.counts;
        auditLogs = evRes.auditLogs;
        sentNotifications = notifs;
        if (q.length > 0 && !selectedSubId) {
          selectSubmission(q[0]);
        }
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to load admin console.';
    } finally {
      loading = false;
    }
  }

  async function handleReviewSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!selectedItem || savingReview) return;
    savingReview = true;
    errorMsg = '';
    statusBanner = '';
    try {
      const parsedScore = scoreInput.trim() === '' ? null : Math.max(0, Math.min(100, Number(scoreInput)));
      await submitMentorReview({
        submissionId: selectedItem.submission.id,
        decision,
        score: Number.isNaN(parsedScore) ? null : parsedScore,
        feedbackMd,
      });
      if (decision === 'approved') {
        void awardSubmissionXp(
          selectedItem.submission.user_id,
          selectedItem.submission.id,
          selectedItem.task?.title ?? 'Workflow Task',
          50,
        );
      }
      await refreshAll();
      statusBanner =
        decision === 'approved'
          ? 'Approved submission (+50 EXP awarded) and logged in audit history.'
          : `Saved review (${decision}) and logged in audit history.`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not save review.';
    } finally {
      savingReview = false;
    }
  }

  async function handleSaveWorkflow(e: SubmitEvent) {
    e.preventDefault();
    if (savingWf) return;
    if (!wfTitle.trim() || !wfSlug.trim()) {
      errorMsg = 'Workflow title and slug are required.';
      return;
    }
    savingWf = true;
    errorMsg = '';
    statusBanner = '';
    try {
      const saved = await saveWorkflowAndItems({
        id: editingWfId,
        slug: slugifyTitle(wfSlug) || wfSlug,
        title: wfTitle,
        summary: wfSummary,
        eventId: wfEventId || null,
        status: wfStatus,
        steps: wfSteps,
        tasks: wfTasks,
      });
      await refreshAll();
      const updatedBundle = wfBundles.find((b) => b.workflow.id === saved.id);
      if (updatedBundle) loadWorkflow(updatedBundle);
      statusBanner = `Saved workflow "${saved.title}" (${saved.status}).`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not save workflow.';
    } finally {
      savingWf = false;
    }
  }

  async function handleSendNotification(e: SubmitEvent) {
    e.preventDefault();
    if (sendingNotif) return;
    sendingNotif = true;
    errorMsg = '';
    statusBanner = '';
    try {
      const created = await sendBroadcastNotification({
        title: notifTitle,
        body: notifBody,
        linkUrl: notifLink,
        audience: notifAudience,
        style: notifStyle,
        imageUrl: notifStyle === 'image' ? notifImageUrl : null,
        repeatMinutes: notifStyle === 'reminder' ? notifRepeatMinutes : 0,
      });
      sentNotifications = [created, ...sentNotifications];
      notifTitle = '';
      notifBody = '';
      statusBanner = `Broadcast notification sent (${created.title}).`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not send notification.';
    } finally {
      sendingNotif = false;
    }
  }

  async function handleDeleteNotification(id: string) {
    errorMsg = '';
    try {
      await deleteBroadcastNotification(id);
      sentNotifications = sentNotifications.filter((n) => n.id !== id);
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not delete notification.';
    }
  }

  async function openSubmissionFile(path: string) {
    try {
      const url = await createSignedSubmissionDownload(path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not open file.';
    }
  }

  onMount(() => {
    void refreshAll();
  });
</script>

<div id="mentor-workbench">
  {#if loading}
    <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-text-muted)]">
      Loading admin workspace…
    </div>
  {:else if !profile || (profile.role !== 'admin' && profile.role !== 'mentor')}
    <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
      <h2 class="text-xl font-bold tracking-tight text-[var(--color-text)]">
        Mentor or Admin access required
      </h2>
      <p class="mt-2 max-w-xl text-sm text-[var(--color-text-muted)]">
        Admin operations and submission reviews are enforced in Postgres Row-Level Security for staff roles.
      </p>
      <div class="mt-5 flex flex-wrap gap-3">
        <a
          href="/events"
          class="inline-flex h-10 items-center rounded-[10px] bg-[var(--color-text)] px-4 font-display text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)]"
        >
          Go to Events
        </a>
      </div>
    </div>
  {:else}
    <div class="grid min-w-0 gap-6 lg:grid-cols-12">
      <!-- Dedicated Admin Panel Sidebar (sliding black controller pill on mobile, stacked sidebar on desktop) -->
      <aside class="min-w-0 lg:col-span-3">
        <!-- Mobile & Tablet single-row segmented rail with fast-slow-fast sliding black controller -->
        <div class="lg:hidden">
          <nav
            bind:this={mobileRailEl}
            aria-label="Admin panel sections"
            class="relative flex items-center gap-1 overflow-x-auto rounded-[13px] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[0_2px_8px_rgba(22,21,19,0.03)]"
            style="scrollbar-width: none;"
          >
            <span
              aria-hidden="true"
              class="pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-[9px] bg-[var(--color-text)]"
              style={`width: ${mobilePillWidth}px; transform: translate3d(${mobilePillLeft}px, 0, 0); transition: transform 340ms cubic-bezier(0.76, 0, 0.24, 1), width 340ms cubic-bezier(0.76, 0, 0.24, 1);`}
            ></span>

            <button
              bind:this={mobileTabRefs['overview']}
              type="button"
              onclick={() => selectAdminSection('overview')}
              class={[
                'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                activeSection === 'overview' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
              ]}
            >
              <span>Overview</span>
            </button>

            {#if isAdmin}
              <button
                bind:this={mobileTabRefs['events']}
                type="button"
                onclick={() => selectAdminSection('events')}
                class={[
                  'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                  activeSection === 'events' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
                ]}
              >
                <span>Events CMS</span>
                <span class="text-[11px] tabular-nums opacity-75">{adminEvents.length}</span>
              </button>
            {/if}

            <button
              bind:this={mobileTabRefs['workflows']}
              type="button"
              onclick={() => selectAdminSection('workflows')}
              class={[
                'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                activeSection === 'workflows' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
              ]}
            >
              <span>Workflows</span>
              <span class="text-[11px] tabular-nums opacity-75">{wfBundles.length}</span>
            </button>

            <button
              bind:this={mobileTabRefs['reviews']}
              type="button"
              onclick={() => selectAdminSection('reviews')}
              class={[
                'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                activeSection === 'reviews' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
              ]}
            >
              <span>Reviews</span>
              <span class="text-[11px] tabular-nums opacity-75">{queue.length}</span>
            </button>

            <button
              bind:this={mobileTabRefs['notifications']}
              type="button"
              onclick={() => selectAdminSection('notifications')}
              class={[
                'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                activeSection === 'notifications' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
              ]}
            >
              <span>Notify</span>
              <span class="text-[11px] tabular-nums opacity-75">{sentNotifications.length}</span>
            </button>

            {#if isAdmin}
              <button
                bind:this={mobileTabRefs['certificates']}
                type="button"
                onclick={() => selectAdminSection('certificates')}
                class={[
                  'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                  activeSection === 'certificates' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
                ]}
              >
                <span>Certificates</span>
              </button>
            {/if}

            {#if isAdmin}
              <button
                bind:this={mobileTabRefs['audit']}
                type="button"
                onclick={() => selectAdminSection('audit')}
                class={[
                  'relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200',
                  activeSection === 'audit' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-muted)]',
                ]}
              >
                <span>Audit Log</span>
                <span class="text-[11px] tabular-nums opacity-75">{auditLogs.length}</span>
              </button>
            {/if}
          </nav>
        </div>

        <!-- Desktop vertical sticky sidebar -->
        <div class="sticky top-20 hidden space-y-4 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-[0_2px_8px_rgba(22,21,19,0.03)] lg:block">
          <nav aria-label="Admin panel sections" class="flex flex-col gap-1.5">
            <button
              type="button"
              onclick={() => selectAdminSection('overview')}
              class={[
                'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                activeSection === 'overview'
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
              ]}
            >
              <span>Overview</span>
            </button>

            {#if isAdmin}
              <button
                type="button"
                onclick={() => selectAdminSection('events')}
                class={[
                  'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                  activeSection === 'events'
                    ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
                ]}
              >
                <span>Events CMS</span>
                <span class="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums">
                  {adminEvents.length}
                </span>
              </button>
            {/if}

            <button
              type="button"
              onclick={() => selectAdminSection('workflows')}
              class={[
                'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                activeSection === 'workflows'
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
              ]}
            >
              <span>Workflows &amp; Tasks</span>
              <span class="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums">
                {wfBundles.length}
              </span>
            </button>

            <button
              type="button"
              onclick={() => selectAdminSection('reviews')}
              class={[
                'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                activeSection === 'reviews'
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
              ]}
            >
              <span>Review Queue</span>
              <span class="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums">
                {queue.length}
              </span>
            </button>

            <button
              type="button"
              onclick={() => selectAdminSection('notifications')}
              class={[
                'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                activeSection === 'notifications'
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
              ]}
            >
              <span>Notifications</span>
              <span class="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums">
                {sentNotifications.length}
              </span>
            </button>

            {#if isAdmin}
              <button
                type="button"
                onclick={() => selectAdminSection('certificates')}
                class={[
                  'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                  activeSection === 'certificates'
                    ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
                ]}
              >
                <span>Certificates &amp; QR</span>
              </button>
            {/if}

            {#if isAdmin}
              <button
                type="button"
                onclick={() => selectAdminSection('audit')}
                class={[
                  'flex cursor-pointer items-center justify-between rounded-[9px] px-3 py-2 text-left text-xs font-semibold transition-colors',
                  activeSection === 'audit'
                    ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)]',
                ]}
              >
                <span>Audit Log</span>
                <span class="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums">
                  {auditLogs.length}
                </span>
              </button>
            {/if}
          </nav>
        </div>
      </aside>

      <!-- Main Admin Content Panel -->
      <div class="min-w-0 space-y-6 lg:col-span-9">
        {#if errorMsg}
          <div role="alert" class="rounded-[12px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMsg}
          </div>
        {/if}
        {#if statusBanner}
          <div role="status" class="rounded-[12px] border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-sm text-[var(--color-success)]">
            {statusBanner}
          </div>
        {/if}

        {#if activeSection === 'overview'}
          <AdminHeroMotion
            eventsCount={adminEvents.length}
            upcomingCount={upcomingEventsCount}
            workflowsCount={wfBundles.length}
            pendingReviewsCount={pendingReviewsCount}
            confirmedSeatsCount={confirmedSeatsTotal}
            onOpenEvents={isAdmin ? () => (activeSection = 'events') : undefined}
            onOpenWorkflows={() => (activeSection = 'workflows')}
            onOpenReviews={() => (activeSection = 'reviews')}
          />

          <!-- Collapsible Event & Workflow Matrix (short by default) -->
          <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={showMatrix}
                onclick={() => (showMatrix = !showMatrix)}
                class="flex cursor-pointer items-center gap-2 text-left font-display text-sm font-bold text-[var(--color-text)] hover:text-[var(--color-accent)]"
              >
                <span>Event &amp; workflow matrix ({adminEvents.length})</span>
                <span class="text-xs font-medium text-[var(--color-text-muted)]">
                  {showMatrix ? 'Hide' : 'Expand'}
                </span>
              </button>
              <button
                type="button"
                onclick={() => (activeSection = 'workflows')}
                class="cursor-pointer text-xs font-semibold text-[var(--color-accent)] hover:underline"
              >
                Author linked guide
              </button>
            </div>

            {#if showMatrix}
              <div class="mt-4 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)] pt-2">
              {#each adminEvents as ev (ev.id)}
                {@const linkedWfs = wfBundles.filter((b) => b.workflow.event_id === ev.id)}
                {@const completed = isEventCompleted(ev)}
                {@const parent = ev.previous_event_id ? adminEvents.find((p) => p.id === ev.previous_event_id) : null}
                {@const c = eventCounts[ev.id] ?? { confirmed_count: 0, waitlisted_count: 0 }}
                <div class="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-semibold text-[var(--color-text)]">{ev.title}</span>
                      <span
                        class={[
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          completed
                            ? 'bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]'
                            : 'bg-[#0b4cff]/12 text-[#0b4cff]',
                        ]}
                      >
                        {completed ? 'Completed' : 'Upcoming'}
                      </span>
                      {#if parent}
                        <span class="rounded-full border border-[var(--color-accent)]/25 bg-[var(--color-accent)]/6 px-2 py-0.5 text-[11px] font-medium text-[var(--color-accent)]">
                          Follows {parent.title}
                        </span>
                      {/if}
                    </div>
                    <p class="text-xs text-[var(--color-text-muted)]">
                      {new Date(ev.starts_at).toLocaleDateString()} — {c.confirmed_count}/{ev.capacity} seats
                    </p>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    {#if linkedWfs.length > 0}
                      {#each linkedWfs as wf (wf.workflow.id)}
                        <button
                          type="button"
                          onclick={() => {
                            loadWorkflow(wf);
                            activeSection = 'workflows';
                          }}
                          class="cursor-pointer rounded-[8px] border border-[var(--color-success)]/35 bg-[var(--color-success)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--color-success)] hover:bg-[var(--color-success)]/20"
                        >
                          {wf.steps.length} steps linked ({wf.workflow.status})
                        </button>
                      {/each}
                    {:else}
                      <span class="rounded-[8px] border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                        {completed ? 'Needs catch-up workflow' : 'No prep guide linked'}
                      </span>
                    {/if}
                  </div>
                </div>
              {:else}
                <p class="py-4 text-xs text-[var(--color-text-muted)]">No events found yet.</p>
              {/each}
              </div>
            {/if}
          </div>

          {#if isAdmin}
            <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5">
              <button
                type="button"
                aria-expanded={showAuditOverview}
                onclick={() => (showAuditOverview = !showAuditOverview)}
                class="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-display text-sm font-bold text-[var(--color-text)] hover:text-[var(--color-accent)]"
              >
                <span>Audit log ({auditLogs.length})</span>
                <span class="text-xs font-medium text-[var(--color-text-muted)]">
                  {showAuditOverview ? 'Hide' : 'Expand'}
                </span>
              </button>

              {#if showAuditOverview}
                <div class="mt-3 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)] pt-2 text-xs">
                  {#each auditLogs as log (log.id)}
                    <div class="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span class="font-semibold text-[var(--color-text)]">{log.action}</span>
                      <span class="truncate text-[var(--color-text-muted)]">
                        {(log.metadata as Record<string, string>)?.title ?? log.entity_id}
                      </span>
                      <span class="tabular-nums text-[11px] text-[var(--color-text-muted)]">
                        {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  {:else}
                    <p class="py-3 text-[var(--color-text-muted)]">No admin mutations recorded yet.</p>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}
        {:else if activeSection === 'events' && isAdmin}
          <AdminEventsManager />
        {:else if activeSection === 'reviews'}
          <div class="grid min-w-0 gap-6 xl:grid-cols-12">
            <div class="min-w-0 space-y-2.5 xl:col-span-4">
              <button
                type="button"
                aria-expanded={showReviewQueue}
                onclick={() => (showReviewQueue = !showReviewQueue)}
                class="flex w-full cursor-pointer items-center justify-between rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-left text-xs font-semibold text-[var(--color-text)] xl:hidden"
              >
                <span>Review queue ({queue.length})</span>
                <span class="text-[var(--color-text-muted)]">{showReviewQueue ? 'Hide' : 'Expand'}</span>
              </button>
              <div class={showReviewQueue ? 'space-y-2.5' : 'hidden space-y-2.5 xl:block'}>
              {#each queue as item (item.submission.id)}
                <button
                  type="button"
                  onclick={() => selectSubmission(item)}
                  class={[
                    'w-full cursor-pointer rounded-[12px] border p-4 text-left transition-colors',
                    selectedItem?.submission.id === item.submission.id
                      ? 'border-[var(--color-accent)] bg-[var(--color-surface)] shadow-xs'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]/80 hover:border-[var(--color-border-strong)]',
                  ]}
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-sm font-semibold text-[var(--color-text)]">
                      {item.candidate?.name || item.candidate?.email || 'Candidate'}
                    </span>
                    <span class="rounded-full bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--color-text-muted)]">
                      {item.submission.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p class="mt-1 truncate text-xs text-[var(--color-text-muted)]">
                    {item.task?.title ?? 'Task submission'}
                  </p>
                </button>
              {:else}
                <div class="rounded-[12px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 text-center text-xs text-[var(--color-text-muted)]">
                  No student submissions queued yet.
                </div>
              {/each}
              </div>
            </div>

            <div class="min-w-0 xl:col-span-8">
              {#if selectedItem}
                <form
                  onsubmit={handleReviewSubmit}
                  class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8"
                >
                  <div class="border-b border-[var(--color-border)] pb-4">
                    <h3 class="text-xl font-bold text-[var(--color-text)]">
                      {selectedItem.task?.title ?? 'Submission'}
                    </h3>
                    <p class="mt-1 text-xs text-[var(--color-text-muted)]">
                      Submitted by {selectedItem.candidate?.name || selectedItem.candidate?.email}{selectedItem.candidate?.year ? `, ${selectedItem.candidate.year}` : ''}
                    </p>
                  </div>

                  <div class="mt-5 space-y-4">
                    {#if selectedItem.submission.content_url}
                      <div>
                        <p class="text-xs font-semibold text-[var(--color-text)]">Submitted Link</p>
                        <a
                          href={selectedItem.submission.content_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="mt-1 inline-block break-all text-sm font-medium text-[var(--color-accent)] hover:underline"
                        >
                          {selectedItem.submission.content_url}
                        </a>
                      </div>
                    {/if}

                    {#if selectedItem.submission.content_text}
                      <div>
                        <p class="text-xs font-semibold text-[var(--color-text)]">Candidate Notes</p>
                        <p class="mt-1 whitespace-pre-wrap rounded-[10px] bg-[var(--color-bg)] p-3.5 text-sm text-[var(--color-text)]">
                          {selectedItem.submission.content_text}
                        </p>
                      </div>
                    {/if}

                    {#if selectedItem.submission.storage_path}
                      <div>
                        <button
                          type="button"
                          onclick={() => openSubmissionFile(selectedItem.submission.storage_path!)}
                          class="inline-flex h-9 cursor-pointer items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 text-xs font-semibold text-[var(--color-accent)] hover:border-[var(--color-accent)]"
                        >
                          Open private attachment ({Math.round((selectedItem.submission.bytes ?? 0) / 1024)} KB)
                        </button>
                      </div>
                    {/if}

                    {#if selectedItem.task?.rubric_md}
                      <div class="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 text-xs">
                        <p class="mb-1 font-semibold text-[var(--color-text)]">Task Rubric</p>
                        {@html renderSafeMarkdown(selectedItem.task.rubric_md)}
                      </div>
                    {/if}
                  </div>

                  <div class="mt-6 grid gap-4 border-t border-[var(--color-border)] pt-5 sm:grid-cols-2">
                    <div>
                      <label for="rev-decision" class="block text-xs font-semibold text-[var(--color-text)]">Decision</label>
                      <select
                        id="rev-decision"
                        bind:value={decision}
                        class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
                      >
                        <option value="approved">Approved</option>
                        <option value="changes_requested">Changes requested</option>
                        <option value="in_review">In review</option>
                      </select>
                    </div>

                    <div>
                      <label for="rev-score" class="block text-xs font-semibold text-[var(--color-text)]">Score (0–100)</label>
                      <input
                        id="rev-score"
                        type="number"
                        min="0"
                        max="100"
                        bind:value={scoreInput}
                        class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
                      />
                    </div>

                    <div class="sm:col-span-2">
                      <label for="rev-feedback" class="block text-xs font-semibold text-[var(--color-text)]">
                        Mentor feedback (Markdown)
                      </label>
                      <textarea
                        id="rev-feedback"
                        rows="4"
                        bind:value={feedbackMd}
                        placeholder="Highlight what worked cleanly and any follow-up improvements..."
                        class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] p-3 text-sm text-[var(--color-text)]"
                      ></textarea>
                    </div>
                  </div>

                  <div class="mt-5 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingReview}
                      class="inline-flex h-10 cursor-pointer items-center rounded-[10px] bg-[var(--color-text)] px-5 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)] disabled:opacity-60"
                    >
                      {savingReview ? 'Saving review…' : 'Submit review'}
                    </button>
                  </div>
                </form>
              {/if}
            </div>
          </div>
        {:else if activeSection === 'workflows'}
          <div class="grid min-w-0 gap-6 xl:grid-cols-12">
            <div class="min-w-0 space-y-3 xl:col-span-4">
              <div class="flex items-center justify-between">
                <button
                  type="button"
                  aria-expanded={showWorkflowList}
                  onclick={() => (showWorkflowList = !showWorkflowList)}
                  class="flex cursor-pointer items-center gap-2 text-sm font-bold text-[var(--color-text)] hover:text-[var(--color-accent)]"
                >
                  <span>Workflows ({wfBundles.length})</span>
                  <span class="text-xs font-medium text-[var(--color-text-muted)]">
                    {showWorkflowList ? 'Hide' : 'Expand'}
                  </span>
                </button>
                <button
                  type="button"
                  onclick={resetWorkflowForm}
                  class="cursor-pointer rounded-[8px] bg-[var(--color-text)] px-3 py-1.5 text-xs font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)]"
                >
                  New guide
                </button>
              </div>
              {#if showWorkflowList}
              {#each wfBundles as b (b.workflow.id)}
                <button
                  type="button"
                  onclick={() => loadWorkflow(b)}
                  class={[
                    'w-full cursor-pointer rounded-[12px] border p-3.5 text-left transition-colors',
                    editingWfId === b.workflow.id
                      ? 'border-[var(--color-accent)] bg-[var(--color-surface)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]/80',
                  ]}
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-sm font-semibold text-[var(--color-text)]">{b.workflow.title}</span>
                    <span class="rounded-full bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[10px] font-medium uppercase text-[var(--color-text-muted)]">
                      {b.workflow.status}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-[var(--color-text-muted)]">
                    {b.steps.length} steps, {b.tasks.length} tasks{b.event ? ` — ${b.event.title}` : ''}
                  </p>
                </button>
              {/each}
              {/if}
            </div>

            <form
              onsubmit={handleSaveWorkflow}
              class="min-w-0 space-y-5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 xl:col-span-8"
            >
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label for="wf-title" class="block text-xs font-semibold text-[var(--color-text)]">Workflow Title</label>
                  <input
                    id="wf-title"
                    type="text"
                    required
                    bind:value={wfTitle}
                    oninput={() => {
                      if (!wfSlugTouched && !editingWfId) wfSlug = slugifyTitle(wfTitle);
                    }}
                    class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label for="wf-slug" class="block text-xs font-semibold text-[var(--color-text)]">Slug</label>
                  <input
                    id="wf-slug"
                    type="text"
                    required
                    bind:value={wfSlug}
                    oninput={() => (wfSlugTouched = true)}
                    class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label for="wf-event" class="block text-xs font-semibold text-[var(--color-text)]">Linked Event</label>
                  <select
                    id="wf-event"
                    bind:value={wfEventId}
                    class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                  >
                    <option value="">Standalone workflow (no linked event)</option>
                    {#each adminEvents as ev (ev.id)}
                      <option value={ev.id}>{ev.title}</option>
                    {/each}
                  </select>
                </div>

                <div>
                  <label for="wf-status" class="block text-xs font-semibold text-[var(--color-text)]">Status</label>
                  <select
                    id="wf-status"
                    bind:value={wfStatus}
                    class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div class="sm:col-span-2">
                  <label for="wf-summary" class="block text-xs font-semibold text-[var(--color-text)]">Summary</label>
                  <input
                    id="wf-summary"
                    type="text"
                    bind:value={wfSummary}
                    class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div class="space-y-3 border-t border-[var(--color-border)] pt-4">
                <div class="flex items-center justify-between">
                  <p class="text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">Ordered Steps</p>
                  <button
                    type="button"
                    onclick={() => (wfSteps = [...wfSteps, { title: '', body_md: '' }])}
                    class="cursor-pointer text-xs font-semibold text-[var(--color-accent)] hover:underline"
                  >
                    Add step
                  </button>
                </div>

                {#each wfSteps as st, idx (idx)}
                  <div class="space-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-semibold text-[var(--color-text-muted)]">Step {idx + 1}</span>
                      <button
                        type="button"
                        onclick={() => (wfSteps = wfSteps.filter((_, i) => i !== idx))}
                        class="cursor-pointer text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Step title"
                      bind:value={st.title}
                      class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-sm"
                    />
                    <textarea
                      rows="2"
                      placeholder="Step instructions (Markdown)"
                      bind:value={st.body_md}
                      class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs"
                    ></textarea>
                  </div>
                {/each}
              </div>

              <div class="space-y-3 border-t border-[var(--color-border)] pt-4">
                <div class="flex items-center justify-between">
                  <p class="text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">Tasks</p>
                  <button
                    type="button"
                    onclick={() =>
                      (wfTasks = [
                        ...wfTasks,
                        { title: '', task_type: 'links', description_md: '', rubric_md: '' },
                      ])}
                    class="cursor-pointer text-xs font-semibold text-[var(--color-accent)] hover:underline"
                  >
                    Add task
                  </button>
                </div>

                {#each wfTasks as tk, idx (idx)}
                  <div class="space-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Task title"
                        bind:value={tk.title}
                        class="min-w-0 flex-1 rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-sm"
                      />
                      <select
                        bind:value={tk.task_type}
                        class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs"
                      >
                        <option value="code">Code</option>
                        <option value="docs">Docs</option>
                        <option value="screenshots">Screenshots</option>
                        <option value="links">Links</option>
                      </select>
                      <button
                        type="button"
                        onclick={() => (wfTasks = wfTasks.filter((_, i) => i !== idx))}
                        class="cursor-pointer text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows="2"
                      placeholder="Task instructions (Markdown)"
                      bind:value={tk.description_md}
                      class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs"
                    ></textarea>
                    <textarea
                      rows="2"
                      placeholder="Rubric criteria (Markdown)"
                      bind:value={tk.rubric_md}
                      class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs"
                    ></textarea>
                  </div>
                {/each}
              </div>

              <div class="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingWf}
                  class="inline-flex h-10 cursor-pointer items-center rounded-[10px] bg-[var(--color-text)] px-5 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent)] disabled:opacity-60"
                >
                  {savingWf ? 'Saving…' : 'Save workflow & tasks'}
                </button>
              </div>
            </form>
          </div>
        {:else if activeSection === 'notifications'}
          <div class="grid gap-6 lg:grid-cols-12">
            <form
              onsubmit={handleSendNotification}
              class="space-y-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 lg:col-span-5"
            >
              <div>
                <h2 class="font-display text-base font-bold text-[var(--color-text)]">Send Notification</h2>
                <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Deliver a live alert to Android APK notification trays and Web sessions.
                </p>
              </div>

              <div>
                <label for="notif-title" class="block text-xs font-semibold text-[var(--color-text)]">Title</label>
                <input
                  id="notif-title"
                  type="text"
                  required
                  bind:value={notifTitle}
                  placeholder="e.g. Unlock AI 2.0 seats open"
                  class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label for="notif-body" class="block text-xs font-semibold text-[var(--color-text)]">Message</label>
                <textarea
                  id="notif-body"
                  rows="3"
                  required
                  bind:value={notifBody}
                  placeholder="Write a concise update for members…"
                  class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm"
                ></textarea>
              </div>

              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label for="notif-audience" class="block text-xs font-semibold text-[var(--color-text)]">Audience</label>
                  <select
                    id="notif-audience"
                    bind:value={notifAudience}
                    class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
                  >
                    <option value="all">All members</option>
                    <option value="admins">Staff only (Admins & Mentors)</option>
                    {#each batchChoices.slice(0, 4) as b (b.value)}
                      <option value={`batch:${b.value}`}>{b.shortLabel}</option>
                    {/each}
                  </select>
                </div>

                <div>
                  <label for="notif-link" class="block text-xs font-semibold text-[var(--color-text)]">Open route</label>
                  <select
                    id="notif-link"
                    bind:value={notifLink}
                    class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
                  >
                    <option value="/events">Events (/events)</option>
                    <option value="/workflows">Workflows (/workflows)</option>
                    <option value="/blog">Blog (/blog)</option>
                    <option value="/about">About (/about)</option>
                    <option value="/verify">Verify (/verify)</option>
                  </select>
                </div>
              </div>

              <div>
                <span class="block text-xs font-semibold text-[var(--color-text)]">Notification style</span>
                <div class="mt-1 grid grid-cols-3 gap-1.5">
                  {#each [
                    { id: 'compact', label: 'Small text' },
                    { id: 'image', label: 'With image' },
                    { id: 'reminder', label: 'Reminder' },
                  ] as st (st.id)}
                    <button
                      type="button"
                      onclick={() => (notifStyle = st.id as 'compact' | 'image' | 'reminder')}
                      class={[
                        'cursor-pointer rounded-[8px] border px-2 py-2 text-xs font-semibold transition-colors',
                        notifStyle === st.id
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                          : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]',
                      ].join(' ')}
                    >
                      {st.label}
                    </button>
                  {/each}
                </div>
              </div>

              {#if notifStyle === 'image'}
                <div>
                  <label for="notif-image" class="block text-xs font-semibold text-[var(--color-text)]">Poster / Image URL</label>
                  <input
                    id="notif-image"
                    type="text"
                    bind:value={notifImageUrl}
                    placeholder="/events/unlock-ai-2.webp"
                    class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
                  />
                </div>
              {:else if notifStyle === 'reminder'}
                <div>
                  <label for="notif-repeat" class="block text-xs font-semibold text-[var(--color-text)]">Reminder cadence</label>
                  <select
                    id="notif-repeat"
                    bind:value={notifRepeatMinutes}
                    class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
                  >
                    <option value={0}>Pinned until dismissed</option>
                    <option value={5}>Repeat every 5 minutes</option>
                    <option value={15}>Repeat every 15 minutes</option>
                    <option value={60}>Repeat every 60 minutes</option>
                  </select>
                </div>
              {/if}

              <button
                type="submit"
                disabled={sendingNotif}
                class="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[10px] bg-[var(--color-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
              >
                {sendingNotif ? 'Sending…' : 'Send notification now'}
              </button>
            </form>

            <div class="space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 lg:col-span-7">
              <div class="flex items-center justify-between">
                <h2 class="font-display text-base font-bold text-[var(--color-text)]">Recent Broadcasts</h2>
                <span class="text-xs text-[var(--color-text-muted)]">{sentNotifications.length} sent</span>
              </div>

              <div class="divide-y divide-[var(--color-border)]">
                {#each sentNotifications as item (item.id)}
                  <div class="flex items-start justify-between gap-3 py-3">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-[var(--color-text)]">{item.title}</p>
                      <p class="mt-0.5 text-xs leading-relaxed text-[var(--color-text-muted)]">{item.body}</p>
                      <p class="mt-1 text-[11px] text-[var(--color-text-muted)]">
                        {item.audience} · {item.link_url} · {new Date(item.created_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onclick={() => void handleDeleteNotification(item.id)}
                      class="shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                {:else}
                  <p class="py-8 text-center text-xs text-[var(--color-text-muted)]">
                    No notifications sent yet. Use the form to broadcast an update.
                  </p>
                {/each}
              </div>
            </div>
          </div>

        {:else if activeSection === 'certificates' && isAdmin}
          <AdminCertificatesStudio events={adminEvents} />

        {:else if activeSection === 'audit' && isAdmin}
          <div class="min-w-0 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
            <h2 class="font-display text-base font-bold text-[var(--color-text)]">Admin Audit Log</h2>
            <p class="mt-1 text-xs text-[var(--color-text-muted)]">
              Immutable ledger of admin event publications, workflow edits, and review decisions.
            </p>

            <!-- Mobile card list -->
            <div class="mt-4 space-y-2.5 sm:hidden">
              {#each auditLogs as log (log.id)}
                <div class="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-[var(--color-text)]">{log.action}</span>
                    <span class="rounded-full bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
                      {log.entity_type}
                    </span>
                  </div>
                  <p class="mt-1 break-words text-[var(--color-text-muted)]">
                    {(log.metadata as Record<string, string>)?.title ?? log.entity_id}
                  </p>
                  <p class="mt-1 text-[11px] tabular-nums text-[var(--color-text-muted)]">
                    {new Date(log.created_at).toLocaleString()}
                  </p>
                </div>
              {:else}
                <p class="py-4 text-center text-xs text-[var(--color-text-muted)]">
                  No audit mutations logged yet.
                </p>
              {/each}
            </div>

            <!-- Desktop table -->
            <div class="mt-4 hidden overflow-x-auto sm:block">
              <table class="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                    <th class="py-2 pr-4 font-semibold">Action</th>
                    <th class="py-2 pr-4 font-semibold">Entity</th>
                    <th class="py-2 pr-4 font-semibold">Summary</th>
                    <th class="py-2 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--color-border)]">
                  {#each auditLogs as log (log.id)}
                    <tr>
                      <td class="py-2.5 pr-4 font-semibold text-[var(--color-text)]">{log.action}</td>
                      <td class="py-2.5 pr-4 text-[var(--color-text-muted)]">{log.entity_type}</td>
                      <td class="py-2.5 pr-4 break-words text-[var(--color-text-muted)]">
                        {(log.metadata as Record<string, string>)?.title ?? log.entity_id}
                      </td>
                      <td class="py-2.5 whitespace-nowrap tabular-nums text-[var(--color-text-muted)]">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  {:else}
                    <tr>
                      <td colspan="4" class="py-6 text-center text-[var(--color-text-muted)]">
                        No audit mutations logged yet.
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  :global(#mentor-workbench button:focus-visible),
  :global(#mentor-workbench a:focus-visible),
  :global(#mentor-workbench input:focus-visible),
  :global(#mentor-workbench select:focus-visible),
  :global(#mentor-workbench textarea:focus-visible) {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
