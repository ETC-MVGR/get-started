<script lang="ts">
  import { onMount } from 'svelte';
  import type { EventRow } from '../../lib/events/eventService';
  import {
    adminUpdateStudentName,
    issueCertificateForUser,
    listCertificateTemplates,
    listEventCertCandidates,
    saveCertificateTemplate,
    uploadCertificateTemplateImage,
    type CertificateTemplateRow,
    type EventCertCandidate,
  } from '../../lib/certificates/certificateService';
  import {
    generateQrDataUrl,
    type NormalizedBox,
  } from '../../lib/certificates/certificateRenderer';

  interface Props {
    events: EventRow[];
  }

  type ActiveTool = 'name' | 'qr' | 'serial';
  type UploadState = 'idle' | 'uploading' | 'ready' | 'error';

  let { events }: Props = $props();

  let templates = $state<CertificateTemplateRow[]>([]);
  let editingId = $state<string | undefined>(undefined);
  let title = $state('');
  let eventId = $state('');
  let templateImageUrl = $state('');
  let imageWidth = $state(1600);
  let imageHeight = $state(1131);

  let activeTool = $state<ActiveTool>('name');
  let maskLocked = $state(false);
  let uploadState = $state<UploadState>('idle');
  let uploadProgress = $state(0);
  let dragOver = $state(false);
  let saving = $state(false);
  let statusMsg = $state('');
  let errorMsg = $state('');

  let nameBox = $state<NormalizedBox>({
    x: 0.2,
    y: 0.44,
    w: 0.6,
    h: 0.1,
    color: '#161513',
    align: 'center',
  });
  let qrBox = $state<NormalizedBox>({ x: 0.78, y: 0.7, w: 0.15, h: 0.2 });
  let serialBox = $state<NormalizedBox>({
    x: 0.74,
    y: 0.91,
    w: 0.22,
    h: 0.045,
    color: '#5c5850',
    align: 'center',
  });

  // Live pointer drag-mask state
  let canvasWrapEl = $state<HTMLDivElement | null>(null);
  let isDrawing = $state(false);
  let startPt = $state({ x: 0, y: 0 });
  let sampleQrUrl = $state('');

  // Issue & Attendance panel state
  let issueEventId = $state('');
  let issueTemplateId = $state('');
  let candidates = $state<EventCertCandidate[]>([]);
  let loadingCandidates = $state(false);
  let issuingUserId = $state<string | null>(null);
  let bulkIssuing = $state(false);

  // Admin locked-name override
  let editNameUserId = $state<string | null>(null);
  let editNameValue = $state('');
  let savingNameOverride = $state(false);

  function getBox(tool: ActiveTool): NormalizedBox {
    if (tool === 'name') return nameBox;
    if (tool === 'qr') return qrBox;
    return serialBox;
  }

  function setBox(tool: ActiveTool, next: NormalizedBox) {
    if (tool === 'name') nameBox = next;
    else if (tool === 'qr') qrBox = next;
    else serialBox = next;
  }

  async function processUploadedFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      uploadState = 'error';
      errorMsg = 'Upload a PNG or JPG certificate template image.';
      return;
    }

    uploadState = 'uploading';
    uploadProgress = 18;
    errorMsg = '';
    statusMsg = '';
    maskLocked = false;

    const timer = window.setInterval(() => {
      if (uploadProgress < 84) uploadProgress += 11;
    }, 90);

    try {
      const uploaded = await uploadCertificateTemplateImage(file);
      uploadProgress = 100;
      templateImageUrl = uploaded.url;
      imageWidth = uploaded.width;
      imageHeight = uploaded.height;
      if (!title.trim()) {
        title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      }
      uploadState = 'ready';
      statusMsg = 'Template ingested. Drag Name, QR Code, and Serial masks below, then press Enter to lock.';
    } catch (err) {
      uploadState = 'error';
      errorMsg = err instanceof Error ? err.message : 'Upload failed — try again.';
    } finally {
      window.clearInterval(timer);
    }
  }

  function relativeCoords(e: PointerEvent): { x: number; y: number } {
    if (!canvasWrapEl) return { x: 0, y: 0 };
    const r = canvasWrapEl.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  }

  function onMaskPointerDown(e: PointerEvent) {
    if (!templateImageUrl || !canvasWrapEl) return;
    canvasWrapEl.setPointerCapture(e.pointerId);
    isDrawing = true;
    maskLocked = false;
    startPt = relativeCoords(e);
  }

  function onMaskPointerMove(e: PointerEvent) {
    if (!isDrawing) return;
    const curr = relativeCoords(e);
    const x = Math.min(startPt.x, curr.x);
    const y = Math.min(startPt.y, curr.y);
    const w = Math.max(0.06, Math.abs(curr.x - startPt.x));
    const h = Math.max(0.04, Math.abs(curr.y - startPt.y));

    const prev = getBox(activeTool);
    setBox(activeTool, {
      ...prev,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(Math.min(1 - x, w).toFixed(4)),
      h: Number(Math.min(1 - y, h).toFixed(4)),
    });
  }

  function onMaskPointerUp() {
    isDrawing = false;
  }

  function lockMaskAndPreview() {
    maskLocked = true;
    statusMsg = 'Masks locked. Live scannable QR preview rendered inside the masked region.';
  }

  function onEditorKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && templateImageUrl) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) return;
      e.preventDefault();
      lockMaskAndPreview();
    }
  }

  function loadTemplateForEdit(t: CertificateTemplateRow) {
    editingId = t.id;
    title = t.title;
    eventId = t.event_id || '';
    templateImageUrl = t.template_image_url;
    imageWidth = t.image_width;
    imageHeight = t.image_height;
    nameBox = t.name_box as unknown as NormalizedBox;
    qrBox = t.qr_box as unknown as NormalizedBox;
    serialBox = t.serial_box as unknown as NormalizedBox;
    uploadState = 'ready';
    maskLocked = true;
    issueTemplateId = t.id;
    if (t.event_id) {
      issueEventId = t.event_id;
      void refreshCandidates();
    }
  }

  async function handleSaveTemplate() {
    if (saving || !templateImageUrl) return;
    saving = true;
    errorMsg = '';
    statusMsg = '';
    try {
      const saved = await saveCertificateTemplate({
        id: editingId,
        eventId: eventId || null,
        title: title || 'ETC Event Certificate',
        templateImageUrl,
        imageWidth,
        imageHeight,
        nameBox,
        qrBox,
        serialBox,
      });
      editingId = saved.id;
      issueTemplateId = saved.id;
      if (saved.event_id) issueEventId = saved.event_id;
      templates = await listCertificateTemplates();
      maskLocked = true;
      statusMsg = `Saved certificate template "${saved.title}".`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not save template.';
    } finally {
      saving = false;
    }
  }

  async function refreshCandidates() {
    if (!issueEventId) {
      candidates = [];
      return;
    }
    loadingCandidates = true;
    try {
      candidates = await listEventCertCandidates(issueEventId);
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not load event attendees.';
    } finally {
      loadingCandidates = false;
    }
  }

  async function issueOne(c: EventCertCandidate) {
    if (!issueTemplateId || issuingUserId) return;
    issuingUserId = c.user_id;
    errorMsg = '';
    try {
      const evTitle = events.find((e) => e.id === issueEventId)?.title;
      await issueCertificateForUser({
        templateId: issueTemplateId,
        eventId: issueEventId || null,
        eventTitle: evTitle,
        userId: c.user_id,
        recipientName: c.name,
      });
      await refreshCandidates();
      statusMsg = `Issued QR certificate & +100 EXP to ${c.name}.`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not issue certificate.';
    } finally {
      issuingUserId = null;
    }
  }

  async function issueAllConfirmed() {
    if (!issueTemplateId || bulkIssuing) return;
    const unissued = candidates.filter((c) => !c.certificate);
    if (unissued.length === 0) return;

    bulkIssuing = true;
    errorMsg = '';
    const evTitle = events.find((e) => e.id === issueEventId)?.title;
    let count = 0;
    try {
      for (const c of unissued) {
        await issueCertificateForUser({
          templateId: issueTemplateId,
          eventId: issueEventId || null,
          eventTitle: evTitle,
          userId: c.user_id,
          recipientName: c.name,
        });
        count += 1;
      }
      await refreshCandidates();
      statusMsg = `Issued ${count} QR certificates + attendance EXP.`;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Bulk issue interrupted.';
    } finally {
      bulkIssuing = false;
    }
  }

  async function saveAdminNameFix(userId: string) {
    if (savingNameOverride || !editNameValue.trim()) return;
    savingNameOverride = true;
    errorMsg = '';
    try {
      await adminUpdateStudentName({
        userId,
        name: editNameValue,
        keepLocked: true,
      });
      editNameUserId = null;
      await refreshCandidates();
      statusMsg = 'Updated student certificate name cleanly.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not update name.';
    } finally {
      savingNameOverride = false;
    }
  }

  onMount(() => {
    void (async () => {
      try {
        const [qr, list] = await Promise.all([
          generateQrDataUrl('ETC-2026-SAMPLE', 220),
          listCertificateTemplates(),
        ]);
        sampleQrUrl = qr;
        templates = list;
        if (list[0]) issueTemplateId = list[0].id;
        if (events[0]) {
          issueEventId = events[0].id;
          void refreshCandidates();
        }
      } catch {
        // Silent initial fetch
      }
    })();
  });
</script>

<svelte:window onkeydown={onEditorKeyDown} />

<div class="space-y-6">
  {#if errorMsg}
    <div role="alert" class="rounded-[12px] border border-[#9e2f2c]/30 bg-[#9e2f2c]/8 px-4 py-3 text-xs font-medium text-[#9e2f2c]">
      {errorMsg}
    </div>
  {/if}
  {#if statusMsg}
    <div role="status" class="rounded-[12px] border border-[#0f766e]/30 bg-[#0f766e]/8 px-4 py-3 text-xs font-medium text-[#0f766e]">
      {statusMsg}
    </div>
  {/if}

  <!-- 1. Drag-Mask Certificate Template Designer -->
  <div class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="font-display text-lg font-bold tracking-[-0.02em] text-[var(--color-text)]">
          Certificate Template &amp; QR Mask Studio
        </h2>
        <p class="mt-1 text-xs text-[var(--color-text-muted)]">
          Drop your team’s custom certificate artwork, drag boxes for Name, QR Code, and Serial, then press Enter to preview.
        </p>
      </div>

      {#if templates.length > 0}
        <select
          aria-label="Load saved template"
          onchange={(e) => {
            const id = (e.currentTarget as HTMLSelectElement).value;
            const found = templates.find((t) => t.id === id);
            if (found) loadTemplateForEdit(found);
          }}
          class="rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs font-medium text-[var(--color-text)]"
        >
          <option value="">Load saved template ({templates.length})</option>
          {#each templates as t (t.id)}
            <option value={t.id}>{t.title}</option>
          {/each}
        </select>
      {/if}
    </div>

    <!-- Starloom Glossy Dropzone Ingestion -->
    <div
      ondragover={(e) => {
        e.preventDefault();
        dragOver = true;
      }}
      ondragleave={() => (dragOver = false)}
      ondrop={(e) => {
        e.preventDefault();
        dragOver = false;
        void processUploadedFile(e.dataTransfer?.files?.[0]);
      }}
      class={[
        'relative mt-5 overflow-hidden rounded-[14px] border-2 border-dashed p-5 text-center transition-all duration-300',
        dragOver
          ? 'scale-[1.01] border-[#0b4cff] bg-[#0b4cff]/6'
          : uploadState === 'ready'
            ? 'border-[#0f766e]/50 bg-[#0f766e]/5'
            : uploadState === 'error'
              ? 'border-[#9e2f2c]/50 bg-[#9e2f2c]/5'
              : 'border-[var(--color-border-strong)] bg-[var(--color-bg)]',
      ]}
    >
      {#if uploadState === 'uploading'}
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 left-0 bg-[#0b4cff]/14 transition-all duration-150"
          style={`width:${uploadProgress}%`}
        ></div>
      {/if}

      <div class="relative z-10 flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
        <div class="flex items-center gap-3 text-left">
          <div
            class={[
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border text-sm font-bold',
              uploadState === 'ready'
                ? 'border-[#0f766e] bg-[#0f766e] text-white'
                : uploadState === 'error'
                  ? 'border-[#9e2f2c] bg-[#9e2f2c] text-white'
                  : 'border-[#0b4cff]/30 bg-white text-[#0b4cff]',
            ]}
          >
            {uploadState === 'ready' ? '✓' : uploadState === 'error' ? '!' : '↑'}
          </div>
          <div>
            <p class="font-display text-sm font-bold text-[var(--color-text)]">
              {uploadState === 'uploading'
                ? `Ingesting design… ${uploadProgress}%`
                : uploadState === 'ready'
                  ? 'Template artwork loaded'
                  : uploadState === 'error'
                    ? 'Upload rejected — retry'
                    : 'Drop PNG or JPG certificate design here'}
            </p>
            <p class="text-[11px] text-[var(--color-text-muted)]">
              Auto-compressed cleanly to WebP for fast student PNG downloads.
            </p>
          </div>
        </div>

        <label class="etc-spring-press inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-text)] px-4 text-xs font-semibold text-[var(--color-bg)] hover:bg-[var(--color-accent)]">
          <span>{templateImageUrl ? 'Replace artwork' : 'Choose file'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="sr-only"
            onchange={(e) => void processUploadedFile((e.currentTarget as HTMLInputElement).files?.[0])}
          />
        </label>
      </div>
    </div>

    <!-- Template Metadata + Tool Selector -->
    <div class="mt-5 grid gap-3 sm:grid-cols-3">
      <div>
        <label for="cert-tmpl-title" class="block text-xs font-semibold text-[var(--color-text)]">Template title</label>
        <input
          id="cert-tmpl-title"
          type="text"
          bind:value={title}
          placeholder="e.g. Unlock AI 2.0 Participation"
          class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
        />
      </div>

      <div>
        <label for="cert-tmpl-event" class="block text-xs font-semibold text-[var(--color-text)]">Linked event</label>
        <select
          id="cert-tmpl-event"
          bind:value={eventId}
          class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
        >
          <option value="">General club template</option>
          {#each events as ev (ev.id)}
            <option value={ev.id}>{ev.title}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="cert-name-color" class="block text-xs font-semibold text-[var(--color-text)]">Name ink color</label>
        <div class="mt-1 flex items-center gap-2">
          <input
            id="cert-name-color"
            type="color"
            bind:value={nameBox.color}
            class="h-9 w-11 cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-transparent p-0.5"
          />
          <select
            aria-label="Name alignment"
            bind:value={nameBox.align}
            class="flex-1 rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 py-2 text-xs"
          >
            <option value="center">Align center</option>
            <option value="left">Align left</option>
            <option value="right">Align right</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Interactive Mask Canvas -->
    {#if templateImageUrl}
      <div class="mt-5 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          {#each [
            { id: 'name', label: '1. Drag Name Mask', color: '#0b4cff' },
            { id: 'qr', label: '2. Drag QR Mask', color: '#0f766e' },
            { id: 'serial', label: '3. Drag Serial Mask', color: '#9e2f2c' },
          ] as tool (tool.id)}
            <button
              type="button"
              onclick={() => (activeTool = tool.id as ActiveTool)}
              class={[
                'cursor-pointer rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTool === tool.id
                  ? 'border-[var(--color-text)] bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text)]',
              ]}
            >
              {tool.label}
            </button>
          {/each}
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            onclick={lockMaskAndPreview}
            class="etc-spring-press cursor-pointer rounded-[9px] border border-[#0f766e] bg-[#0f766e]/10 px-3 py-1.5 text-xs font-semibold text-[#0f766e] hover:bg-[#0f766e] hover:text-white"
          >
            {maskLocked ? 'QR Preview Active (Enter)' : 'Lock Mask & Preview QR (Enter)'}
          </button>
          <button
            type="button"
            disabled={saving}
            onclick={handleSaveTemplate}
            class="etc-spring-press cursor-pointer rounded-[9px] bg-[#0b4cff] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0639cc] disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save Template'}
          </button>
        </div>
      </div>

      <div
        bind:this={canvasWrapEl}
        onpointerdown={onMaskPointerDown}
        onpointermove={onMaskPointerMove}
        onpointerup={onMaskPointerUp}
        role="application"
        aria-label="Drag over the certificate image to place Name, QR Code, and Serial masks"
        class="relative mt-3 cursor-crosshair touch-none overflow-hidden rounded-[12px] border border-[var(--color-border-strong)] bg-white select-none"
      >
        <img
          src={templateImageUrl}
          alt="Certificate template canvas"
          draggable="false"
          class="block h-auto w-full pointer-events-none"
        />

        <!-- Name Box Overlay -->
        <div
          class="pointer-events-none absolute flex items-center justify-center rounded-[4px] border-2 border-dashed border-[#0b4cff] bg-[#0b4cff]/10"
          style={`left:${nameBox.x * 100}%;top:${nameBox.y * 100}%;width:${nameBox.w * 100}%;height:${nameBox.h * 100}%;`}
        >
          {#if maskLocked}
            <span
              class="truncate px-2 font-display text-sm font-bold sm:text-xl"
              style={`color:${nameBox.color || '#161513'};`}
            >
              Ada Lovelace
            </span>
          {:else}
            <span class="rounded bg-[#0b4cff] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
              Name Area
            </span>
          {/if}
        </div>

        <!-- QR Code Box Overlay -->
        <div
          class="pointer-events-none absolute flex items-center justify-center rounded-[4px] border-2 border-dashed border-[#0f766e] bg-[#0f766e]/12 p-1"
          style={`left:${qrBox.x * 100}%;top:${qrBox.y * 100}%;width:${qrBox.w * 100}%;height:${qrBox.h * 100}%;`}
        >
          {#if maskLocked && sampleQrUrl}
            <img
              src={sampleQrUrl}
              alt="Live QR code preview"
              class="h-full w-full rounded-[3px] bg-white object-contain p-0.5 shadow-sm"
            />
          {:else}
            <span class="rounded bg-[#0f766e] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
              QR Box
            </span>
          {/if}
        </div>

        <!-- Serial Box Overlay -->
        <div
          class="pointer-events-none absolute flex items-center justify-center rounded-[4px] border-2 border-dashed border-[#9e2f2c] bg-[#9e2f2c]/10"
          style={`left:${serialBox.x * 100}%;top:${serialBox.y * 100}%;width:${serialBox.w * 100}%;height:${serialBox.h * 100}%;`}
        >
          <span class="truncate font-mono text-[10px] font-semibold text-[#161513]">
            {maskLocked ? 'ETC-2026-A7K9P2' : 'Serial Area'}
          </span>
        </div>
      </div>
    {/if}
  </div>

  <!-- 2. Issue QR Certificates + Award Attendance EXP -->
  <div class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h3 class="font-display text-base font-bold text-[var(--color-text)]">
          Issue QR Certificates &amp; Attendance EXP
        </h3>
        <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
          Every issued certificate unlocks student download (+100 EXP attendance) and locks their name once downloaded.
        </p>
      </div>

      <button
        type="button"
        disabled={!issueTemplateId || bulkIssuing || candidates.every((c) => c.certificate)}
        onclick={issueAllConfirmed}
        class="etc-spring-press inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[#0b4cff] px-4 text-xs font-semibold text-white hover:bg-[#0639cc] disabled:opacity-50"
      >
        {bulkIssuing ? 'Issuing batch…' : 'Issue to All Confirmed'}
      </button>
    </div>

    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <div>
        <label for="issue-event" class="block text-xs font-semibold text-[var(--color-text)]">Event Cohort</label>
        <select
          id="issue-event"
          bind:value={issueEventId}
          onchange={() => void refreshCandidates()}
          class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
        >
          <option value="">Choose an event</option>
          {#each events as ev (ev.id)}
            <option value={ev.id}>{ev.title}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="issue-tmpl" class="block text-xs font-semibold text-[var(--color-text)]">Certificate Template</label>
        <select
          id="issue-tmpl"
          bind:value={issueTemplateId}
          class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-xs"
        >
          <option value="">Choose a template</option>
          {#each templates as t (t.id)}
            <option value={t.id}>{t.title}</option>
          {/each}
        </select>
      </div>
    </div>

    <div class="mt-5 space-y-2.5">
      {#if loadingCandidates}
        <p class="py-4 text-xs text-[var(--color-text-muted)]">Loading confirmed registrants…</p>
      {:else if candidates.length === 0}
        <p class="rounded-[10px] border border-dashed border-[var(--color-border-strong)] py-5 text-center text-xs text-[var(--color-text-muted)]">
          No confirmed registrants for this event yet.
        </p>
      {:else}
        {#each candidates as c (c.user_id)}
          <div class="flex flex-col justify-between gap-3 rounded-[11px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 sm:flex-row sm:items-center">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p class="font-display text-sm font-bold text-[var(--color-text)]">{c.name}</p>
                {#if c.name_locked}
                  <span class="rounded-full bg-[#161513]/8 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#161513]">
                    Name Locked
                  </span>
                {/if}
              </div>
              <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {c.email}{c.year ? ` · Batch ${c.year}` : ''}
              </p>

              {#if editNameUserId === c.user_id}
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    bind:value={editNameValue}
                    class="rounded-[8px] border border-[var(--color-border-strong)] bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingNameOverride}
                    onclick={() => void saveAdminNameFix(c.user_id)}
                    class="cursor-pointer rounded-[8px] bg-[#0f766e] px-3 py-1 text-xs font-semibold text-white"
                  >
                    Save Fix
                  </button>
                  <button
                    type="button"
                    onclick={() => (editNameUserId = null)}
                    class="cursor-pointer text-xs text-[var(--color-text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              {/if}
            </div>

            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onclick={() => {
                  editNameUserId = c.user_id;
                  editNameValue = c.name;
                }}
                class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]"
              >
                Edit Name
              </button>

              {#if c.certificate}
                <span class="rounded-[8px] bg-[#0f766e]/12 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0f766e]">
                  {c.certificate.serial}
                </span>
              {:else}
                <button
                  type="button"
                  disabled={!issueTemplateId || issuingUserId === c.user_id}
                  onclick={() => void issueOne(c)}
                  class="etc-spring-press cursor-pointer rounded-[8px] bg-[var(--color-text)] px-3 py-1.5 text-xs font-semibold text-[var(--color-bg)] hover:bg-[#0b4cff] disabled:opacity-50"
                >
                  {issuingUserId === c.user_id ? 'Issuing…' : 'Issue Cert + 100 XP'}
                </button>
              {/if}
            </div>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</div>

<style>
  button:focus-visible,
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
