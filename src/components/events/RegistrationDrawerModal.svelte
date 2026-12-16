<script lang="ts">
  import {
    parseEventDossier,
    parseTrackOptions,
    type RegistrationPayload,
    type TeamMemberInput,
  } from '../../lib/events/dossier';
  import { updateMyProfile, type EventRow, type ProfileRow } from '../../lib/events/eventService';
  import { formatBatchDisplay, getBatchYearOptions } from '../../lib/academicYear';

  interface Props {
    event: EventRow | null;
    profile: ProfileRow | null;
    busy: boolean;
    onClose: () => void;
    onSubmit: (event: EventRow, note: string, payload: RegistrationPayload) => Promise<void>;
  }

  let { event, profile, busy, onClose, onSubmit }: Props = $props();

  let teamName = $state('');
  let teamSize = $state(2);
  let leaderName = $state('');
  let leaderEmail = $state('');
  let leaderPhone = $state('');
  let trackPreference = $state('');
  let batchYear = $state('');
  let note = $state('');
  const batchOptions = getBatchYearOptions();
  const computedBatchLabel = $derived(batchYear ? formatBatchDisplay(batchYear) : '');
  let hardwareConfirmed = $state(false);
  let members = $state<TeamMemberInput[]>([]);
  let validationError = $state('');
  let confirmedMorph = $state(false);

  const isTeam = $derived(event?.registration_mode === 'team');
  const dossier = $derived(event ? parseEventDossier(event.dossier) : {});
  const tracks = $derived(event ? parseTrackOptions(event.track_options) : []);
  const hardwareReq = $derived(dossier.prerequisites?.hardware ?? '');
  const specialInstructions = $derived(dossier.registration_config?.special_instructions ?? '');
  const minSize = $derived(Math.max(1, event?.team_min_size ?? 2));
  const maxSize = $derived(Math.max(minSize, event?.team_max_size ?? 4));

  $effect(() => {
    if (!event) return;
    confirmedMorph = false;
    validationError = '';
    note = '';
    hardwareConfirmed = false;
    teamName = '';
    leaderName = profile?.name ?? '';
    leaderEmail = profile?.email ?? '';
    leaderPhone = '';
    batchYear = profile?.year ?? '';
    trackPreference = tracks[0] ?? '';

    const initialSize = isTeam ? Math.max(2, minSize) : 1;
    teamSize = Math.min(maxSize, initialSize);
    syncMembers(teamSize);
  });

  function syncMembers(targetSize: number) {
    const extraCount = isTeam ? Math.max(0, targetSize - 1) : 0;
    const next: TeamMemberInput[] = [];
    for (let i = 0; i < extraCount; i += 1) {
      next.push(members[i] ?? { name: '', email: '', role: '' });
    }
    members = next;
  }

  function handleSizeChange(val: number) {
    const clamped = Math.max(minSize, Math.min(maxSize, val));
    teamSize = clamped;
    syncMembers(clamped);
  }

  async function handleFormSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!event || busy) return;
    validationError = '';

    if (!batchYear.trim()) {
      validationError = 'Please select your joining batch year (e.g. 2024 → 3rd Year).';
      return;
    }

    if (profile && batchYear !== profile.year) {
      try {
        await updateMyProfile({
          name: profile.name || leaderName.trim() || 'Member',
          institution: profile.institution || 'MVGR College of Engineering',
          year: batchYear,
        });
      } catch {
        // Non-blocking profile sync
      }
    }

    if (tracks.length > 0 && !trackPreference) {
      validationError = 'Please choose a track preference.';
      return;
    }

    if (hardwareReq && !hardwareConfirmed) {
      validationError = 'Please confirm the laptop or hardware requirement.';
      return;
    }

    if (isTeam) {
      if (!teamName.trim()) {
        validationError = 'Team name is required.';
        return;
      }
      if (!leaderName.trim() || !leaderEmail.trim()) {
        validationError = 'Team leader name and email are required.';
        return;
      }
      for (let i = 0; i < members.length; i += 1) {
        if (!members[i].name.trim() || !members[i].email.trim()) {
          validationError = `Please complete name and email for Team Member ${i + 2}.`;
          return;
        }
      }
    }

    const payload: RegistrationPayload = isTeam
      ? {
          mode: 'team',
          team_name: teamName.trim(),
          team_size: teamSize,
          leader_name: leaderName.trim(),
          leader_email: leaderEmail.trim(),
          ...(leaderPhone.trim() ? { leader_phone: leaderPhone.trim() } : {}),
          members: members.map((m) => ({
            name: m.name.trim(),
            email: m.email.trim(),
            ...(m.role?.trim() ? { role: m.role.trim() } : {}),
          })),
          ...(trackPreference ? { track_preference: trackPreference } : {}),
          ...(hardwareReq ? { hardware_confirmed: hardwareConfirmed } : {}),
        }
      : {
          mode: 'individual',
          ...(trackPreference ? { track_preference: trackPreference } : {}),
          ...(hardwareReq ? { hardware_confirmed: hardwareConfirmed } : {}),
        };

    const summaryNote = isTeam
      ? `Team: ${teamName.trim()} (${teamSize})${trackPreference ? `, Track: ${trackPreference}` : ''}`
      : note.trim() || (trackPreference ? `Track: ${trackPreference}` : '');

    confirmedMorph = true;
    await new Promise((r) => window.setTimeout(r, 420));
    await onSubmit(event, summaryNote, payload);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && event && !busy) onClose();
  }}
/>

{#if event}
  <div
    role="dialog"
    aria-modal="true"
    aria-label={`Registration for ${event.title}`}
    class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
  >
    <button
      type="button"
      aria-label="Dismiss registration form"
      onclick={() => !busy && onClose()}
      class="fixed inset-0 bg-[#161513]/65"
    ></button>

    <form
      onsubmit={handleFormSubmit}
      class="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[0_18px_48px_rgba(22,21,19,0.22)] sm:p-6"
    >
      <div class="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <div>
          <p class="text-xs font-medium text-[var(--color-accent)]">
            {isTeam ? 'Team registration' : 'Seat registration'}
          </p>
          <h3 class="mt-0.5 font-display text-xl font-bold tracking-tight text-[var(--color-text)]">
            {event.title}
          </h3>
        </div>
        <button
          type="button"
          disabled={busy}
          onclick={onClose}
          aria-label="Close registration form"
          class="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-text)] hover:text-[var(--color-text)]"
        >
          <svg viewBox="0 0 16 16" fill="none" class="h-3.5 w-3.5" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </button>
      </div>

      <div class="mt-4 space-y-4">
        {#if specialInstructions}
          <div class="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-muted)]">
            <span class="font-semibold text-[var(--color-text)]">Instructions:</span>
            {specialInstructions}
          </div>
        {/if}

        {#if validationError}
          <div role="alert" class="rounded-[10px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {validationError}
          </div>
        {/if}

        {#if isTeam}
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label for="reg-team-name" class="block text-xs font-semibold text-[var(--color-text)]">Team name</label>
              <input
                id="reg-team-name"
                type="text"
                required
                bind:value={teamName}
                placeholder="e.g. Neural Builders"
                class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
              />
            </div>

            <div>
              <label for="reg-team-size" class="block text-xs font-semibold text-[var(--color-text)]">
                Team size ({minSize}–{maxSize})
              </label>
              <select
                id="reg-team-size"
                value={teamSize}
                onchange={(e) => handleSizeChange(Number((e.currentTarget as HTMLSelectElement).value))}
                class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
              >
                {#each Array.from({ length: maxSize - minSize + 1 }, (_, i) => minSize + i) as sizeOpt (sizeOpt)}
                  <option value={sizeOpt}>{sizeOpt} {sizeOpt === 1 ? 'member' : 'members'}</option>
                {/each}
              </select>
            </div>
          </div>

          <fieldset class="space-y-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-3.5">
            <legend class="text-xs font-semibold text-[var(--color-text)]">Team leader details</legend>
            <div class="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                bind:value={leaderName}
                placeholder="Leader full name"
                class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
              />
              <input
                type="email"
                required
                bind:value={leaderEmail}
                placeholder="Leader email"
                class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
              />
            </div>
            <input
              type="tel"
              bind:value={leaderPhone}
              placeholder="Contact phone (optional)"
              class="w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
          </fieldset>

          {#if members.length > 0}
            <fieldset class="space-y-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-3.5">
              <legend class="text-xs font-semibold text-[var(--color-text)]">Team members</legend>
              {#each members as member, idx (idx)}
                <div class="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    bind:value={member.name}
                    placeholder={`Member ${idx + 2} name`}
                    class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                  />
                  <input
                    type="email"
                    required
                    bind:value={member.email}
                    placeholder={`Member ${idx + 2} email`}
                    class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                  />
                  <input
                    type="text"
                    bind:value={member.role}
                    placeholder="Role (optional)"
                    class="rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                  />
                </div>
              {/each}
            </fieldset>
          {/if}
        {/if}

        {#if tracks.length > 0}
          <div>
            <label for="reg-track" class="block text-xs font-semibold text-[var(--color-text)]">Track preference</label>
            <select
              id="reg-track"
              bind:value={trackPreference}
              class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
            >
              {#each tracks as trackOpt (trackOpt)}
                <option value={trackOpt}>{trackOpt}</option>
              {/each}
            </select>
          </div>
        {/if}

        {#if hardwareReq}
          <label class="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-xs text-[var(--color-text)]">
            <input
              type="checkbox"
              bind:checked={hardwareConfirmed}
              class="mt-0.5 rounded border-[var(--color-border-strong)]"
            />
            <span>
              <strong class="font-semibold">Hardware confirmed:</strong> {hardwareReq}
            </span>
          </label>
        {/if}

        <div>
          <label for="reg-batch" class="block text-xs font-semibold text-[var(--color-text)]">
            Joining batch / year
          </label>
          <select
            id="reg-batch"
            required
            bind:value={batchYear}
            class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
          >
            <option value="">Select batch year</option>
            {#each batchOptions as opt (opt.value)}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>
          {#if computedBatchLabel}
            <p class="mt-1 text-[11px] font-medium text-[var(--color-accent)]">
              Current academic standing: {computedBatchLabel}
            </p>
          {/if}
        </div>

        <div>
          <label for="reg-note" class="block text-xs font-semibold text-[var(--color-text)]">
            Participant note (optional)
          </label>
          <input
            id="reg-note"
            type="text"
            bind:value={note}
            placeholder="Questions, project focus, or accessibility notes"
            class="mt-1 w-full rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
          />
        </div>
      </div>

      <div class="mt-6 flex items-center justify-end gap-3 border-t border-[var(--color-border)] pt-4">
        <button
          type="button"
          disabled={busy}
          onclick={onClose}
          class="cursor-pointer rounded-[9px] px-3.5 py-2 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || confirmedMorph}
          class={[
            'etc-spring-press inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-5 text-sm font-semibold text-white transition-all duration-300 disabled:opacity-90',
            confirmedMorph
              ? 'scale-[1.03] bg-[#0f766e] shadow-[0_6px_18px_rgba(15,118,110,0.3)]'
              : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-strong)]',
          ]}
        >
          {#if confirmedMorph}
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M4.5 10.5 L8.5 14.5 L15.5 6.5"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-dasharray="22"
                stroke-dashoffset="22"
                class="reg-check-draw"
              />
            </svg>
            <span>Seat Locking…</span>
          {:else}
            <span>{busy ? 'Submitting…' : 'Confirm registration'}</span>
          {/if}
        </button>
      </div>
    </form>
  </div>
{/if}

<style>
  @keyframes regCheckDraw {
    to {
      stroke-dashoffset: 0;
    }
  }

  .reg-check-draw {
    animation: regCheckDraw 320ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  @media (prefers-reduced-motion: reduce) {
    .reg-check-draw {
      animation: none;
      stroke-dashoffset: 0;
    }
  }

  button:focus-visible,
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
