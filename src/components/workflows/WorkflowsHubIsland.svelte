<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    createSignedSubmissionDownload,
    listPublishedWorkflows,
    readCachedWorkflows,
    saveTaskSubmission,
    toggleStepCompleted,
    uploadPrivateSubmissionFile,
    type SubmissionWithReview,
    type WorkflowBundle,
  } from '../../lib/workflows/teachingService';
  import { renderSafeMarkdown } from '../../lib/markdown/renderSafe';

  interface Props {
    initialBundles?: WorkflowBundle[];
  }

  interface TaskDraft {
    url: string;
    text: string;
    storagePath: string | null;
    mimeType: string | null;
    bytes: number | null;
  }

  let { initialBundles = [] }: Props = $props();

  let loading = $state(false);
  let signedIn = $state(false);
  let bundles = $state<WorkflowBundle[]>(untrack(() => initialBundles));
  let selectedSlug = $state<string | null>(untrack(() => initialBundles[0]?.workflow.slug ?? null));
  let completedStepIds = $state<Set<string>>(new Set());
  let mySubmissions = $state<Record<string, SubmissionWithReview>>({});
  let drafts = $state<Record<string, TaskDraft>>({});

  let busyStepId = $state<string | null>(null);
  let pulsedStepId = $state<string | null>(null);
  let busyTaskId = $state<string | null>(null);
  let uploadingTaskId = $state<string | null>(null);
  let errorMsg = $state('');
  let statusBanner = $state('');
  let stepPulseTimer: ReturnType<typeof setTimeout> | null = null;

  function triggerStepPulse(stepId: string) {
    if (stepPulseTimer) clearTimeout(stepPulseTimer);
    pulsedStepId = stepId;
    stepPulseTimer = setTimeout(() => {
      pulsedStepId = null;
    }, 420);
  }

  const selectedBundle = $derived(
    bundles.find((b) => b.workflow.slug === selectedSlug) ?? bundles[0] ?? null,
  );

  function isEventPast(ev: WorkflowBundle['event']): boolean {
    if (!ev) return false;
    const end = ev.ends_at ? new Date(ev.ends_at).getTime() : new Date(ev.starts_at).getTime();
    return end < Date.now();
  }

  function findNextEditionFor(eventId: string | null | undefined): WorkflowBundle | null {
    if (!eventId) return null;
    return bundles.find((b) => b.event?.previous_event_id === eventId) ?? null;
  }

  function seedDrafts(bundlesList: WorkflowBundle[], subs: Record<string, SubmissionWithReview>) {
    const next: Record<string, TaskDraft> = {};
    for (const bundle of bundlesList) {
      for (const task of bundle.tasks) {
        const existing = subs[task.id];
        next[task.id] = {
          url: existing?.content_url ?? '',
          text: existing?.content_text ?? '',
          storagePath: existing?.storage_path ?? null,
          mimeType: existing?.mime_type ?? null,
          bytes: existing?.bytes ?? null,
        };
      }
    }
    drafts = next;
  }

  async function refresh() {
    errorMsg = '';
    const cached = bundles.length === 0 ? readCachedWorkflows() : null;
    if (cached && cached.length > 0) {
      bundles = cached;
      if (!selectedSlug) selectedSlug = cached[0]?.workflow.slug ?? null;
    }

    try {
      const res = await listPublishedWorkflows();
      bundles = res.bundles;
      completedStepIds = res.completedStepIds;
      mySubmissions = res.mySubmissions;
      signedIn = res.signedIn;
      seedDrafts(res.bundles, res.mySubmissions);

      const paramSlug = new URLSearchParams(window.location.search).get('guide');
      if (paramSlug && res.bundles.some((b) => b.workflow.slug === paramSlug)) {
        selectedSlug = paramSlug;
      } else if (!selectedSlug && res.bundles.length > 0) {
        selectedSlug = res.bundles[0].workflow.slug;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to load catch-up workflows.';
    } finally {
      loading = false;
    }
  }

  function selectWorkflow(slug: string) {
    selectedSlug = slug;
    const url = new URL(window.location.href);
    url.searchParams.set('guide', slug);
    window.history.replaceState(null, '', url.toString());
  }

  async function handleStepToggle(stepId: string) {
    if (!signedIn || busyStepId) return;
    const nextComplete = !completedStepIds.has(stepId);
    busyStepId = stepId;
    errorMsg = '';

    // Optimistic update (<400ms Doherty threshold + tactile confirmation pulse)
    if (nextComplete) triggerStepPulse(stepId);
    const updated = new Set(completedStepIds);
    if (nextComplete) updated.add(stepId);
    else updated.delete(stepId);
    completedStepIds = updated;

    try {
      await toggleStepCompleted(stepId, nextComplete);
    } catch (err) {
      // Roll back on failure
      const rollback = new Set(completedStepIds);
      if (nextComplete) rollback.delete(stepId);
      else rollback.add(stepId);
      completedStepIds = rollback;
      errorMsg = err instanceof Error ? err.message : 'Could not save progress.';
    } finally {
      busyStepId = null;
    }
  }

  async function handleFileAttach(taskId: string, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    uploadingTaskId = taskId;
    errorMsg = '';
    statusBanner = '';
    try {
      const uploaded = await uploadPrivateSubmissionFile(taskId, file);
      const current = drafts[taskId] ?? { url: '', text: '', storagePath: null, mimeType: null, bytes: null };
      drafts = {
        ...drafts,
        [taskId]: {
          ...current,
          storagePath: uploaded.path,
          mimeType: uploaded.mimeType,
          bytes: uploaded.bytes,
        },
      };
      statusBanner = 'File attached privately cleanly. Click Submit work to save.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Attachment upload failed.';
    } finally {
      uploadingTaskId = null;
      input.value = '';
    }
  }

  async function handleSubmitTask(taskId: string, e: SubmitEvent) {
    e.preventDefault();
    if (!signedIn || busyTaskId) return;
    const draft = drafts[taskId];
    if (!draft) return;

    busyTaskId = taskId;
    errorMsg = '';
    statusBanner = '';
    try {
      const existing = mySubmissions[taskId];
      const saved = await saveTaskSubmission({
        taskId,
        contentUrl: draft.url,
        contentText: draft.text,
        storagePath: draft.storagePath,
        mimeType: draft.mimeType,
        bytes: draft.bytes,
        existingId: existing?.id,
      });
      mySubmissions = {
        ...mySubmissions,
        [taskId]: { ...saved, review: existing?.review ?? null },
      };
      statusBanner = 'Submission saved and queued for mentor review.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not save submission.';
    } finally {
      busyTaskId = null;
    }
  }

  async function openPrivateAttachment(path: string) {
    try {
      const signed = await createSignedSubmissionDownload(path);
      window.open(signed, '_blank', 'noopener,noreferrer');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not open attachment.';
    }
  }

  function stepCompletionCount(bundle: WorkflowBundle): number {
    return bundle.steps.filter((s) => completedStepIds.has(s.id)).length;
  }

  function formatStatusLabel(status: string): string {
    if (status === 'approved') return 'Approved';
    if (status === 'changes_requested') return 'Changes requested';
    if (status === 'in_review') return 'In review';
    return 'Submitted';
  }

  onMount(() => {
    void refresh();
    const onAuth = () => void refresh();
    window.addEventListener('etc:auth-changed', onAuth);
    return () => window.removeEventListener('etc:auth-changed', onAuth);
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

{#if loading && bundles.length === 0}
  <div aria-busy="true" aria-label="Loading workflows" class="grid gap-6 lg:grid-cols-12">
    <div class="space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 lg:col-span-4">
      <div class="etc-skeleton h-5 w-32 rounded-md"></div>
      <div class="etc-skeleton h-14 w-full rounded-[10px]"></div>
      <div class="etc-skeleton h-14 w-full rounded-[10px]"></div>
    </div>
    <div class="space-y-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 lg:col-span-8">
      <div class="etc-skeleton h-8 w-2/3 rounded-lg"></div>
      <div class="etc-skeleton h-4 w-full rounded-md"></div>
      <div class="etc-skeleton h-4 w-4/5 rounded-md"></div>
      <div class="etc-skeleton h-28 w-full rounded-[12px]"></div>
    </div>
  </div>
{:else if bundles.length === 0}
  <div class="rounded-[14px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-10 text-center">
    <p class="text-base font-semibold text-[var(--color-text)]">No published catch-up guides yet.</p>
    <p class="mt-1.5 text-sm text-[var(--color-text-muted)]">
      Session guides, setup notes, and starter tasks will appear here once a workshop opens.
    </p>
  </div>
{:else if selectedBundle}
  <div data-tour="workflows-hub" class="grid min-w-0 gap-8 lg:grid-cols-12">
    <!-- Guide selector rail -->
    <aside class="min-w-0 space-y-3 lg:col-span-4">
      {#each bundles as bundle (bundle.workflow.id)}
        {@const done = stepCompletionCount(bundle)}
        {@const total = bundle.steps.length}
        {@const active = bundle.workflow.id === selectedBundle.workflow.id}
        {@const past = isEventPast(bundle.event)}
        <button
          type="button"
          onclick={() => selectWorkflow(bundle.workflow.slug)}
          class={[
            'w-full cursor-pointer rounded-[14px] border p-4 text-left transition-colors',
            active
              ? 'border-[var(--color-accent)] bg-[var(--color-surface)] shadow-xs'
              : 'border-[var(--color-border)] bg-[var(--color-surface)]/70 hover:border-[var(--color-border-strong)]',
          ]}
        >
          {#if bundle.event}
            <div class="mb-2 flex items-center justify-between gap-2">
              <span
                class={[
                  'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                  past
                    ? 'bg-[var(--color-success)]/12 text-[var(--color-success)]'
                    : 'bg-[#0b4cff]/12 text-[#0b4cff]',
                ]}
              >
                {past ? 'Completed Session Guide' : 'Upcoming Prep'}
              </span>
              <span class="truncate text-[11px] font-medium text-[var(--color-text-muted)]">
                {bundle.event.title}
              </span>
            </div>
          {/if}
          <p class="text-sm font-semibold text-[var(--color-text)]">{bundle.workflow.title}</p>
          {#if bundle.workflow.summary}
            <p class="mt-1 line-clamp-2 text-xs text-[var(--color-text-muted)]">
              {bundle.workflow.summary}
            </p>
          {/if}
          <div class="mt-3 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span class="tabular-nums">
              {total > 0 ? `${done}/${total} steps` : 'Overview'}
            </span>
            <span class="tabular-nums">{bundle.tasks.length} task{bundle.tasks.length === 1 ? '' : 's'}</span>
          </div>
        </button>
      {/each}
    </aside>

    <!-- Active catch-up workflow + tasks -->
    {#key selectedBundle.workflow.id}
    <div class="etc-mask-reveal min-w-0 space-y-8 lg:col-span-8">
      <div class="min-w-0 overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-8">
        {#if selectedBundle.event}
          {@const nextEdition = findNextEditionFor(selectedBundle.event.id)}
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-[var(--color-text)]">
                {isEventPast(selectedBundle.event) ? 'Completed Session:' : 'Linked Upcoming Event:'}
              </span>
              <a
                href={`/events?event=${encodeURIComponent(selectedBundle.event.slug)}`}
                class="font-semibold text-[var(--color-accent)] hover:underline"
              >
                {selectedBundle.event.title}
              </a>
            </div>
            {#if nextEdition?.event}
              <a
                href={`/events?event=${encodeURIComponent(nextEdition.event.slug)}`}
                class="rounded-full bg-[#0b4cff]/10 px-2.5 py-0.5 font-semibold text-[#0b4cff] hover:bg-[#0b4cff]/20"
              >
                Continues in {nextEdition.event.title}
              </a>
            {/if}
          </div>
        {/if}

        <h2 class="text-2xl font-bold tracking-[-0.025em] text-[var(--color-text)]">
          {selectedBundle.workflow.title}
        </h2>
        {#if selectedBundle.workflow.summary}
          <p class="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">
            {selectedBundle.workflow.summary}
          </p>
        {/if}

        {#if selectedBundle.steps.length > 0}
          <ol class="mt-7 space-y-5 border-t border-[var(--color-border)] pt-6">
            {#each selectedBundle.steps as step (step.id)}
              {@const checked = completedStepIds.has(step.id)}
              <li class="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex items-baseline gap-3">
                    <span class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-elevated)] text-xs font-semibold tabular-nums text-[var(--color-text)]">
                      {step.position}
                    </span>
                    <h3 class="text-base font-semibold text-[var(--color-text)]">{step.title}</h3>
                  </div>

                  {#if signedIn}
                    <button
                      type="button"
                      disabled={busyStepId === step.id}
                      aria-pressed={checked}
                      onclick={() => handleStepToggle(step.id)}
                      class={[
                        'etc-spring-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-[9px] px-3.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]',
                        checked
                          ? 'bg-[var(--color-success)]/15 text-[var(--color-success)] hover:bg-[var(--color-success)]/25'
                          : 'border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-accent)]',
                        pulsedStepId === step.id && 'etc-pulse-confirm',
                      ]}
                    >
                      <span class="relative inline-flex h-3.5 w-3.5 items-center justify-center">
                        <svg
                          aria-hidden={!checked}
                          viewBox="0 0 16 16"
                          fill="none"
                          class="etc-icon-swap absolute h-3.5 w-3.5"
                          data-active={checked ? 'true' : 'false'}
                        >
                          <path d="M3.2 8.4l3 3 6.6-6.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                        <svg
                          aria-hidden={checked}
                          viewBox="0 0 16 16"
                          fill="none"
                          class="etc-icon-swap absolute h-3.5 w-3.5"
                          data-active={!checked ? 'true' : 'false'}
                        >
                          <circle cx="8" cy="8" r="5.2" stroke="currentColor" stroke-width="1.4" />
                        </svg>
                      </span>
                      <span>{checked ? 'Completed' : 'Mark complete'}</span>
                    </button>
                  {/if}
                </div>

                {#if step.image_url}
                  <img
                    src={step.image_url}
                    alt={step.title}
                    loading="lazy"
                    class="mt-4 max-h-72 w-full rounded-[10px] object-cover"
                  />
                {/if}

                {#if step.body_md.trim()}
                  <div class="etc-markdown mt-3 min-w-0 space-y-2.5 overflow-x-auto text-sm">
                    {@html renderSafeMarkdown(step.body_md)}
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
        {/if}
      </div>

      <!-- Tasks and candidate submissions -->
      {#if selectedBundle.tasks.length > 0}
        <div class="space-y-5">
          <h3 class="text-xl font-bold tracking-[-0.02em] text-[var(--color-text)]">
            Tasks and Submissions
          </h3>

          {#each selectedBundle.tasks as task (task.id)}
            {@const sub = mySubmissions[task.id]}
            {@const draft = drafts[task.id]}
            {@const isApproved = sub?.status === 'approved'}
            <section class="min-w-0 overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2.5">
                  <h4 class="text-lg font-semibold text-[var(--color-text)]">{task.title}</h4>
                  <span class="rounded-full bg-[var(--color-surface-elevated)] px-2.5 py-0.5 text-xs font-medium capitalize text-[var(--color-text-muted)]">
                    {task.task_type}
                  </span>
                </div>

                {#if sub}
                  <span
                    class={[
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      sub.status === 'approved'
                        ? 'bg-[var(--color-success)]/15 text-[var(--color-success)]'
                        : sub.status === 'changes_requested'
                          ? 'bg-amber-500/15 text-amber-800'
                          : 'bg-[var(--color-accent)]/12 text-[var(--color-accent)]',
                    ]}
                  >
                    {formatStatusLabel(sub.status)}
                  </span>
                {/if}
              </div>

              {#if task.description_md.trim()}
                <div class="mt-3 space-y-2 text-sm">
                  {@html renderSafeMarkdown(task.description_md)}
                </div>
              {/if}

              {#if task.rubric_md.trim()}
                <div class="mt-4 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 text-xs">
                  <p class="mb-1 font-semibold text-[var(--color-text)]">Review Rubric</p>
                  <div class="space-y-1">
                    {@html renderSafeMarkdown(task.rubric_md)}
                  </div>
                </div>
              {/if}

              {#if sub?.review}
                <div class="mt-4 rounded-[10px] border border-[var(--color-success)]/25 bg-[var(--color-success)]/6 p-4 text-sm">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="font-semibold text-[var(--color-text)]">Mentor Feedback</p>
                    {#if sub.review.score !== null}
                      <span class="text-xs font-semibold tabular-nums text-[var(--color-text)]">
                        Score: {sub.review.score}/100
                      </span>
                    {/if}
                  </div>
                  {#if sub.review.feedback_md.trim()}
                    <div class="mt-2 space-y-1.5 text-sm">
                      {@html renderSafeMarkdown(sub.review.feedback_md)}
                    </div>
                  {/if}
                </div>
              {/if}

              {#if !signedIn}
                <div class="mt-5">
                  <a
                    href="/login?next=/workflows"
                    class="etc-spring-press inline-flex h-10 items-center rounded-[10px] bg-[var(--color-text)] px-4 font-display text-sm font-medium text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)]"
                  >
                    Login to submit work
                  </a>
                </div>
              {:else if draft}
                <form onsubmit={(e) => handleSubmitTask(task.id, e)} class="mt-5 space-y-3 border-t border-[var(--color-border)] pt-4">
                  <div>
                    <label for={`url-${task.id}`} class="block text-xs font-semibold text-[var(--color-text)]">
                      Repository, doc, or live URL
                    </label>
                    <input
                      id={`url-${task.id}`}
                      type="url"
                      disabled={isApproved}
                      bind:value={draft.url}
                      placeholder="https://github.com/..."
                      class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)] disabled:opacity-70"
                    />
                  </div>

                  <div>
                    <label for={`notes-${task.id}`} class="block text-xs font-semibold text-[var(--color-text)]">
                      Notes or reflection
                    </label>
                    <textarea
                      id={`notes-${task.id}`}
                      rows="3"
                      disabled={isApproved}
                      bind:value={draft.text}
                      placeholder="Summarize what you built, tested, or learned..."
                      class="mt-1 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] p-3 text-sm text-[var(--color-text)] disabled:opacity-70"
                    ></textarea>
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div class="flex flex-wrap items-center gap-2.5">
                      {#if !isApproved}
                        <label class="inline-flex h-9 cursor-pointer items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]">
                          {uploadingTaskId === task.id
                            ? 'Uploading…'
                            : draft.storagePath
                              ? 'Replace file'
                              : 'Attach screenshot or PDF'}
                          <input
                            type="file"
                            accept="image/webp,image/png,image/jpeg,application/pdf,.md,.txt,.zip"
                            class="sr-only"
                            disabled={uploadingTaskId === task.id}
                            onchange={(ev) => handleFileAttach(task.id, ev)}
                          />
                        </label>
                      {/if}
                      {#if draft.storagePath}
                        <button
                          type="button"
                          onclick={() => openPrivateAttachment(draft.storagePath!)}
                          class="cursor-pointer text-xs font-medium text-[var(--color-accent)] hover:underline"
                        >
                          View uploaded file ({Math.round((draft.bytes ?? 0) / 1024)} KB)
                        </button>
                      {/if}
                    </div>

                    {#if !isApproved}
                      <button
                        type="submit"
                        disabled={busyTaskId === task.id}
                        class="inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-text)] px-4 text-xs font-semibold text-[var(--color-bg)] hover:bg-[var(--color-accent)] disabled:opacity-60"
                      >
                        {busyTaskId === task.id
                          ? 'Saving…'
                          : sub
                            ? 'Update submission'
                            : 'Submit work'}
                      </button>
                    {/if}
                  </div>
                </form>
              {/if}
            </section>
          {/each}
        </div>
      {/if}
    </div>
    {/key}
  </div>
{/if}

<style>
  button:focus-visible,
  a:focus-visible,
  input:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
