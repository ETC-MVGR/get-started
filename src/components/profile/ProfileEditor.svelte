<script lang="ts">
  import { onMount } from 'svelte';
  import {
    getMyProfile,
    listMyRegistrations,
    updateMyProfile,
    type EventRow,
    type ProfileRow,
    type RegistrationRow,
  } from '../../lib/events/eventService';
  import { formatBatchDisplay, getBatchYearOptions } from '../../lib/academicYear';

  let loading = $state(true);
  let saving = $state(false);
  let profile = $state<ProfileRow | null>(null);
  let registrations = $state<Array<RegistrationRow & { event: EventRow | null }>>([]);

  let name = $state('');
  let institution = $state('');
  let year = $state('');
  let errorMsg = $state('');
  let statusMsg = $state('');

  const batchOptions = getBatchYearOptions();
  const computedBatchLabel = $derived(year ? formatBatchDisplay(year) : '');

  async function loadAll() {
    loading = true;
    errorMsg = '';
    try {
      const [prof, regs] = await Promise.all([getMyProfile(), listMyRegistrations()]);
      if (!prof) {
        window.location.replace('/login?next=/profile');
        return;
      }
      profile = prof;
      registrations = regs;
      if (prof) {
        name = prof.name;
        institution = prof.institution;
        year = prof.year;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to load your profile.';
    } finally {
      loading = false;
    }
  }

  async function handleSave(e: SubmitEvent) {
    e.preventDefault();
    if (saving || !profile) return;
    if (!name.trim()) {
      errorMsg = 'Please enter your full name.';
      return;
    }
    saving = true;
    errorMsg = '';
    statusMsg = '';
    try {
      profile = await updateMyProfile({ name, institution, year });
      statusMsg = 'Profile saved cleanly.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not update profile.';
    } finally {
      saving = false;
    }
  }

  onMount(() => {
    void loadAll();
    const onAuth = () => {
      void loadAll();
    };
    window.addEventListener('etc:auth-changed', onAuth);
    return () => window.removeEventListener('etc:auth-changed', onAuth);
  });
</script>

{#if loading}
  <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-text-muted)]">
    Loading your profile…
  </div>
{:else if !profile}
  <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
    <h2 class="text-xl font-bold tracking-tight text-[var(--color-text)]">
      Sign in to complete your profile
    </h2>
    <p class="mt-2 max-w-md text-sm text-[var(--color-text-muted)]">
      Your institution and year help mentors organize event headcount and teams.
    </p>
    <div class="mt-5 flex flex-wrap gap-3">
      <a
        href="/login?next=/profile"
        class="inline-flex h-10 items-center rounded-[10px] bg-[var(--color-text)] px-4 font-display text-sm font-medium text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)]"
      >
        Login
      </a>
      <a
        href="/register?next=/profile"
        class="inline-flex h-10 items-center rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 font-display text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)]"
      >
        Register
      </a>
    </div>
  </div>
{:else}
  <div class="grid gap-8 lg:grid-cols-12">
    <form
      onsubmit={handleSave}
      class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 lg:col-span-7"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <div>
          <h2 class="text-lg font-bold tracking-tight text-[var(--color-text)]">Account details</h2>
          <p class="text-xs text-[var(--color-text-muted)]">{profile.email}</p>
        </div>
        <span class="rounded-full border border-[var(--color-accent)]/30 bg-[var(--color-accent)]/8 px-3 py-1 text-[11px] font-semibold capitalize text-[var(--color-accent)]">
          {profile.role}
        </span>
      </div>

      <div class="mt-5 space-y-4">
        <div>
          <label for="prof-name" class="block text-xs font-semibold text-[var(--color-text)]">
            Full name
          </label>
          <input
            id="prof-name"
            type="text"
            required
            bind:value={name}
            placeholder="Enter your full name"
            class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
          />
        </div>

        <div>
          <label for="prof-inst" class="block text-xs font-semibold text-[var(--color-text)]">
            Institution
          </label>
          <input
            id="prof-inst"
            type="text"
            bind:value={institution}
            placeholder="e.g. MVGR College of Engineering"
            class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
          />
        </div>

        <div>
          <label for="prof-year" class="block text-xs font-semibold text-[var(--color-text)]">
            Joining Batch / Year
          </label>
          <select
            id="prof-year"
            bind:value={year}
            class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
          >
            <option value="">Select your batch year</option>
            {#each batchOptions as opt (opt.value)}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>
          {#if computedBatchLabel}
            <p class="mt-1.5 text-xs font-medium text-[var(--color-accent)]">
              Academic timetable: {computedBatchLabel}
            </p>
          {/if}
        </div>
      </div>

      {#if errorMsg}
        <p role="alert" class="mt-4 text-xs font-medium text-[var(--color-danger)]">{errorMsg}</p>
      {/if}
      {#if statusMsg}
        <p role="status" class="mt-4 text-xs font-medium text-[var(--color-success)]">{statusMsg}</p>
      {/if}

      <div class="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          class="inline-flex h-10 cursor-pointer items-center rounded-[10px] bg-[var(--color-text)] px-5 text-sm font-medium text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)] disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>

        {#if profile.role === 'admin'}
          <a
            href="/admin/events"
            class="inline-flex h-10 items-center rounded-[10px] border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/8 px-4 font-display text-sm font-medium text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            Open Admin CMS
          </a>
        {/if}
      </div>
    </form>

    <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 lg:col-span-5">
      <h2 class="text-lg font-bold tracking-tight text-[var(--color-text)]">My Registrations</h2>
      <p class="mt-1 text-xs text-[var(--color-text-muted)]">
        Confirmed seats and active waitlist positions.
      </p>

      {#if registrations.length === 0}
        <div class="mt-5 rounded-[10px] border border-dashed border-[var(--color-border-strong)] p-5 text-center text-xs text-[var(--color-text-muted)]">
          No active event registrations yet.
          <a href="/events" class="ml-1 font-semibold text-[var(--color-accent)] hover:underline">
            Browse events
          </a>
        </div>
      {:else}
        <ul class="mt-4 space-y-3">
          {#each registrations as reg (reg.id)}
            <li class="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
              <div class="flex items-start justify-between gap-2">
                <a
                  href={reg.event ? `/events?event=${reg.event.slug}` : '/events'}
                  class="text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-accent)]"
                >
                  {reg.event?.title ?? 'Event'}
                </a>
                <span
                  class={[
                    'rounded-full px-2.5 py-0.5 text-xs font-medium uppercase',
                    reg.status === 'confirmed'
                      ? 'bg-[var(--color-success)]/12 text-[var(--color-success)]'
                      : 'bg-amber-500/15 text-amber-800',
                  ]}
                >
                  {reg.status === 'waitlisted'
                    ? `Waitlist #${reg.waitlist_position ?? '?'}`
                    : 'Confirmed'}
                </span>
              </div>
              {#if reg.event}
                <p class="mt-1 text-xs text-[var(--color-text-muted)]">
                  {new Date(reg.event.starts_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}{reg.event.venue ? ` — ${reg.event.venue}` : ''}
                </p>
              {/if}
              {#if reg.registration_payload && typeof reg.registration_payload === 'object' && !Array.isArray(reg.registration_payload)}
                {@const rPayload = reg.registration_payload as Record<string, unknown>}
                {#if rPayload.team_name || rPayload.track_preference}
                  <p class="mt-1 text-[11px] font-medium text-[var(--color-text)]">
                    {#if rPayload.team_name}Team: {String(rPayload.team_name)}{/if}
                    {#if rPayload.team_name && rPayload.track_preference}, {/if}
                    {#if rPayload.track_preference}Track: {String(rPayload.track_preference)}{/if}
                  </p>
                {/if}
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
{/if}
