<script lang="ts">
  import type {
    EventDossier,
    EventMediaItem,
    EventModuleTopic,
    EventPrerequisiteItem,
    EventSpeaker,
  } from '../../lib/events/dossier';
  import { uploadEventBanner } from '../../lib/events/eventService';

  interface Props {
    section: 'covered' | 'archive';
    eventTitle: string;
    duration?: string;
    topics?: EventModuleTopic[];
    knowledgePrereqs?: EventPrerequisiteItem[];
    softwarePrereqs?: EventPrerequisiteItem[];
    hardwareReq?: string;
    speakers?: EventSpeaker[];
    skillsText?: string;
    technologiesText?: string;
    handsOn?: boolean;
    handsOnNote?: string;
    certificateEligible?: boolean;
    resourcesIncluded?: boolean;
    postResourcesText?: string;
    attendanceHighlight?: string;
    achievementsText?: string;
    mediaGallery?: EventMediaItem[];
  }

  let {
    section,
    eventTitle,
    duration = $bindable(''),
    topics = $bindable<EventModuleTopic[]>([]),
    knowledgePrereqs = $bindable<EventPrerequisiteItem[]>([]),
    softwarePrereqs = $bindable<EventPrerequisiteItem[]>([]),
    hardwareReq = $bindable(''),
    speakers = $bindable<EventSpeaker[]>([]),
    skillsText = $bindable(''),
    technologiesText = $bindable(''),
    handsOn = $bindable(true),
    handsOnNote = $bindable(''),
    certificateEligible = $bindable(false),
    resourcesIncluded = $bindable(true),
    postResourcesText = $bindable(''),
    attendanceHighlight = $bindable(''),
    achievementsText = $bindable(''),
    mediaGallery = $bindable<EventMediaItem[]>([]),
  }: Props = $props();

  let uploadBusyKey = $state<string | null>(null);
  let uploadError = $state('');

  function addTopic() {
    topics = [...topics, { title: '', description: '', tools: [] }];
  }

  function removeTopic(idx: number) {
    topics = topics.filter((_, i) => i !== idx);
  }

  function updateTopicTools(idx: number, raw: string) {
    const tools = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    topics = topics.map((t, i) => (i === idx ? { ...t, tools } : t));
  }

  function addPrereq(kind: 'knowledge' | 'software') {
    const item: EventPrerequisiteItem = { label: '', level: 'mandatory', detail: '' };
    if (kind === 'knowledge') knowledgePrereqs = [...knowledgePrereqs, item];
    else softwarePrereqs = [...softwarePrereqs, item];
  }

  function removePrereq(kind: 'knowledge' | 'software', idx: number) {
    if (kind === 'knowledge') knowledgePrereqs = knowledgePrereqs.filter((_, i) => i !== idx);
    else softwarePrereqs = softwarePrereqs.filter((_, i) => i !== idx);
  }

  function addSpeaker() {
    speakers = [...speakers, { name: '', role: '', organization: '', avatar_url: '' }];
  }

  function removeSpeaker(idx: number) {
    speakers = speakers.filter((_, i) => i !== idx);
  }

  function addGalleryItem() {
    mediaGallery = [...mediaGallery, { url: '', caption: '' }];
  }

  function removeGalleryItem(idx: number) {
    mediaGallery = mediaGallery.filter((_, i) => i !== idx);
  }

  async function uploadAsset(
    e: Event,
    target: { type: 'speaker'; idx: number } | { type: 'gallery'; idx: number },
  ) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const key = `${target.type}-${target.idx}`;
    uploadBusyKey = key;
    uploadError = '';
    try {
      const folder = target.type === 'speaker' ? 'events/speakers' : 'events/gallery';
      const label =
        target.type === 'speaker'
          ? speakers[target.idx]?.name || 'Speaker portrait'
          : mediaGallery[target.idx]?.caption || `${eventTitle || 'Event'} photograph`;
      const url = await uploadEventBanner(file, label, folder);
      if (target.type === 'speaker') {
        speakers = speakers.map((s, i) => (i === target.idx ? { ...s, avatar_url: url } : s));
      } else {
        mediaGallery = mediaGallery.map((m, i) => (i === target.idx ? { ...m, url } : m));
      }
    } catch (err) {
      uploadError = err instanceof Error ? err.message : 'Image upload failed.';
    } finally {
      uploadBusyKey = null;
      input.value = '';
    }
  }
</script>

{#if uploadError}
  <div role="alert" class="mb-4 rounded-[10px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
    {uploadError}
  </div>
{/if}

{#if section === 'covered'}
  <div class="space-y-6">
    <!-- 1. Core Topics / Modules -->
    <fieldset class="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <legend class="text-xs font-semibold text-[var(--color-text)]">Core topics and modules</legend>
          <p class="text-[11px] text-[var(--color-text-muted)]">
            Optional structured modules shown inside What's Covered. Leave empty to rely solely on Markdown.
          </p>
        </div>
        <button
          type="button"
          onclick={addTopic}
          class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          Add module
        </button>
      </div>

      {#if topics.length > 0}
        <div class="space-y-3">
          {#each topics as topic, idx (idx)}
            <div class="space-y-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-[var(--color-text-muted)]">Module {idx + 1}</span>
                <button
                  type="button"
                  onclick={() => removeTopic(idx)}
                  class="cursor-pointer text-[11px] font-medium text-[var(--color-danger)] hover:underline"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                bind:value={topic.title}
                placeholder="Module title (e.g. Prompt contracts & tool schemas)"
                class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
              />
              <textarea
                rows="2"
                bind:value={topic.description}
                placeholder="What participants build or practice in this module"
                class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
              ></textarea>
              <input
                type="text"
                value={(topic.tools ?? []).join(', ')}
                oninput={(e) => updateTopicTools(idx, (e.currentTarget as HTMLInputElement).value)}
                placeholder="Tools & concepts (comma-separated, e.g. MCP, JSON Schema, TypeScript)"
                class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
              />
            </div>
          {/each}
        </div>
      {/if}
    </fieldset>

    <!-- 2. Prerequisites & Setup -->
    <fieldset class="space-y-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
      <legend class="text-xs font-semibold text-[var(--color-text)]">Prerequisites and setup</legend>

      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--color-text)]">Technical knowledge</span>
          <button
            type="button"
            onclick={() => addPrereq('knowledge')}
            class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]"
          >
            Add requirement
          </button>
        </div>
        {#each knowledgePrereqs as item, idx (idx)}
          <div class="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_auto]">
            <input
              type="text"
              bind:value={item.label}
              placeholder="e.g. Basic Python or JavaScript syntax"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
            <select
              bind:value={item.level}
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
            >
              <option value="mandatory">Mandatory</option>
              <option value="recommended">Optional / helpful</option>
            </select>
            <button
              type="button"
              onclick={() => removePrereq('knowledge', idx)}
              class="cursor-pointer px-2 text-xs text-[var(--color-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
        {/each}
      </div>

      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--color-text)]">Software, tools and accounts</span>
          <button
            type="button"
            onclick={() => addPrereq('software')}
            class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]"
          >
            Add dependency
          </button>
        </div>
        {#each softwarePrereqs as item, idx (idx)}
          <div class="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_auto]">
            <input
              type="text"
              bind:value={item.label}
              placeholder="e.g. Node.js 22+, Git, GitHub account"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
            <select
              bind:value={item.level}
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
            >
              <option value="mandatory">Mandatory</option>
              <option value="recommended">Optional / helpful</option>
            </select>
            <button
              type="button"
              onclick={() => removePrereq('software', idx)}
              class="cursor-pointer px-2 text-xs text-[var(--color-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
        {/each}
      </div>

      <div>
        <label for="dossier-hardware" class="block text-xs font-medium text-[var(--color-text)]">
          Laptop or hardware requirement
        </label>
        <input
          id="dossier-hardware"
          type="text"
          bind:value={hardwareReq}
          placeholder="e.g. Laptop with 8 GB+ RAM and charger"
          class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
        />
      </div>
    </fieldset>

    <!-- 3. Speakers / Lead Mentors -->
    <fieldset class="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <legend class="text-xs font-semibold text-[var(--color-text)]">Speakers and lead mentors</legend>
        <button
          type="button"
          onclick={addSpeaker}
          class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          Add speaker
        </button>
      </div>

      {#each speakers as sp, idx (idx)}
        <div class="space-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold text-[var(--color-text-muted)]">Speaker {idx + 1}</span>
            <button
              type="button"
              onclick={() => removeSpeaker(idx)}
              class="cursor-pointer text-[11px] font-medium text-[var(--color-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
          <div class="grid gap-2 sm:grid-cols-3">
            <input
              type="text"
              bind:value={sp.name}
              placeholder="Full name"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
            <input
              type="text"
              bind:value={sp.role}
              placeholder="Role / designation"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
            <input
              type="text"
              bind:value={sp.organization}
              placeholder="Organization / club (optional)"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              type="url"
              bind:value={sp.avatar_url}
              placeholder="Photo URL (optional)"
              class="min-w-0 flex-1 rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
            <label class="inline-flex h-8 cursor-pointer items-center rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 text-[11px] font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]">
              {uploadBusyKey === `speaker-${idx}` ? 'Uploading…' : 'Upload photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                class="sr-only"
                disabled={uploadBusyKey !== null}
                onchange={(e) => uploadAsset(e, { type: 'speaker', idx })}
              />
            </label>
          </div>
        </div>
      {/each}
    </fieldset>

    <!-- 4. Learning Outcomes & Additional Highlights -->
    <fieldset class="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
      <legend class="text-xs font-semibold text-[var(--color-text)]">Learning outcomes and highlights</legend>

      <div>
        <label for="dossier-skills" class="block text-xs font-medium text-[var(--color-text)]">
          Practical skills participants gain (one per line)
        </label>
        <textarea
          id="dossier-skills"
          rows="3"
          bind:value={skillsText}
          placeholder="Build structured LLM tool handlers&#10;Deploy an agentic MCP workflow locally"
          class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs text-[var(--color-text)]"
        ></textarea>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="dossier-tech" class="block text-xs font-medium text-[var(--color-text)]">
            Technologies covered (comma-separated)
          </label>
          <input
            id="dossier-tech"
            type="text"
            bind:value={technologiesText}
            placeholder="Python, Gemini API, MCP, Postgres"
            class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
          />
        </div>
        <div>
          <label for="dossier-duration" class="block text-xs font-medium text-[var(--color-text)]">
            Session duration label
          </label>
          <input
            id="dossier-duration"
            type="text"
            bind:value={duration}
            placeholder="e.g. 6 hours (full-day lab)"
            class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
          />
        </div>
      </div>

      <div class="flex flex-wrap gap-5 pt-1">
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text)]">
          <input type="checkbox" bind:checked={handsOn} class="rounded border-[var(--color-border-strong)]" />
          Includes hands-on implementation
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text)]">
          <input type="checkbox" bind:checked={certificateEligible} class="rounded border-[var(--color-border-strong)]" />
          Certificate eligible
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text)]">
          <input type="checkbox" bind:checked={resourcesIncluded} class="rounded border-[var(--color-border-strong)]" />
          Starter resources included
        </label>
      </div>

      {#if handsOn}
        <div>
          <label for="dossier-handson-note" class="block text-xs font-medium text-[var(--color-text)]">
            Hands-on deliverable summary (optional)
          </label>
          <input
            id="dossier-handson-note"
            type="text"
            bind:value={handsOnNote}
            placeholder="e.g. Build and demo a working RAG agent by end of day"
            class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
          />
        </div>
      {/if}

      <div>
        <label for="dossier-post-res" class="block text-xs font-medium text-[var(--color-text)]">
          Post-event resources (one per line, optional)
        </label>
        <textarea
          id="dossier-post-res"
          rows="2"
          bind:value={postResourcesText}
          placeholder="Slide deck PDF & starter repo&#10;Verified reference implementation"
          class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs text-[var(--color-text)]"
        ></textarea>
      </div>
    </fieldset>
  </div>
{:else}
  <div class="space-y-5">
    <fieldset class="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
      <legend class="text-xs font-semibold text-[var(--color-text)]">Past edition archive highlights</legend>

      <div>
        <label for="arch-att" class="block text-xs font-medium text-[var(--color-text)]">
          Attendance highlight (optional)
        </label>
        <input
          id="arch-att"
          type="text"
          bind:value={attendanceHighlight}
          placeholder="e.g. 60 participants across CSE & Data Engineering shipped live demos"
          class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
        />
      </div>

      <div>
        <label for="arch-ach" class="block text-xs font-medium text-[var(--color-text)]">
          Outcomes and achievements (one per line)
        </label>
        <textarea
          id="arch-ach"
          rows="3"
          bind:value={achievementsText}
          placeholder="14 student projects completed evaluation&#10;Launched follow-up edition Unlock AI 2.0"
          class="mt-1 w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2.5 text-xs text-[var(--color-text)]"
        ></textarea>
      </div>

      <div class="space-y-2.5 pt-1">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--color-text)]">Event photographs / media gallery</span>
          <button
            type="button"
            onclick={addGalleryItem}
            class="cursor-pointer rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]"
          >
            Add photograph
          </button>
        </div>

        {#each mediaGallery as item, idx (idx)}
          <div class="grid gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <div class="flex items-center gap-2">
              <input
                type="url"
                bind:value={item.url}
                placeholder="Image URL or upload"
                class="min-w-0 flex-1 rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
              />
              <label class="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-[11px] font-medium text-[var(--color-text)] hover:border-[var(--color-accent)]">
                {uploadBusyKey === `gallery-${idx}` ? 'Uploading…' : 'Upload'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  class="sr-only"
                  disabled={uploadBusyKey !== null}
                  onchange={(e) => uploadAsset(e, { type: 'gallery', idx })}
                />
              </label>
            </div>
            <input
              type="text"
              bind:value={item.caption}
              placeholder="Caption (optional)"
              class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
            />
            <button
              type="button"
              onclick={() => removeGalleryItem(idx)}
              class="cursor-pointer px-2 text-xs text-[var(--color-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
        {/each}
      </div>
    </fieldset>
  </div>
{/if}

<style>
  button:focus-visible,
  input:focus-visible,
  select:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
