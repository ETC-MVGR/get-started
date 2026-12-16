<script lang="ts">
  import { onMount } from 'svelte';
  import {
    getMyProfile,
    isProfileComplete,
    listMyRegistrations,
    updateMyProfile,
    type EventRow,
    type ProfileRow,
    type RegistrationRow,
  } from '../../lib/events/eventService';
  import { formatBatchDisplay, getBatchYearOptions } from '../../lib/academicYear';
  import {
    getNotificationPermissionState,
    isNotificationsEnabledPreference,
    requestNotificationPermission,
    setNotificationsEnabledPreference,
    type NotificationPermissionState,
  } from '../../lib/platform/notificationService';
  import XpActivityCard from '../xp/XpActivityCard.svelte';
  import StudentCertificateWallet from '../certificates/StudentCertificateWallet.svelte';

  let loading = $state(true);
  let saving = $state(false);
  let profile = $state<ProfileRow | null>(null);
  let registrations = $state<Array<RegistrationRow & { event: EventRow | null }>>([]);

  let name = $state('');
  let institution = $state('');
  let year = $state('');
  let errorMsg = $state('');
  let statusMsg = $state('');
  let notifPermission = $state<NotificationPermissionState>('prompt');
  let notifEnabled = $state(true);
  let togglingNotif = $state(false);
  let notifHint = $state('');

  const notifActive = $derived(notifPermission === 'granted' && notifEnabled);

  const batchOptions = getBatchYearOptions();
  const computedBatchLabel = $derived(year ? formatBatchDisplay(year) : '');
  const needsCompletion = $derived(Boolean(profile && !isProfileComplete(profile)));
  const nameLocked = $derived(Boolean(profile?.name_locked && profile?.role !== 'admin'));

  async function loadAll() {
    loading = true;
    errorMsg = '';
    try {
      const [prof, regs, perm] = await Promise.all([
        getMyProfile(),
        listMyRegistrations(),
        getNotificationPermissionState(),
      ]);
      notifPermission = perm;
      notifEnabled = isNotificationsEnabledPreference();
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
    if (!nameLocked && !name.trim()) {
      errorMsg = 'Please enter your full name.';
      return;
    }
    if (!institution.trim()) {
      errorMsg = 'Please enter your institution.';
      return;
    }
    if (!year.trim()) {
      errorMsg = 'Please select your joining batch / year.';
      return;
    }
    saving = true;
    errorMsg = '';
    statusMsg = '';
    try {
      profile = await updateMyProfile({
        ...(nameLocked ? {} : { name }),
        institution,
        year,
      });
      statusMsg = 'Profile saved cleanly.';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Could not update profile.';
    } finally {
      saving = false;
    }
  }

  async function handleToggleNotifications() {
    if (togglingNotif || notifPermission === 'unsupported') return;
    togglingNotif = true;
    notifHint = '';
    try {
      if (notifActive) {
        setNotificationsEnabledPreference(false);
        notifEnabled = false;
        notifHint = 'Notifications muted on this device.';
        return;
      }

      const nextPerm = await requestNotificationPermission();
      notifPermission = nextPerm;
      if (nextPerm === 'granted') {
        setNotificationsEnabledPreference(true);
        notifEnabled = true;
        notifHint = 'System notifications allowed.';
      } else if (nextPerm === 'denied') {
        setNotificationsEnabledPreference(false);
        notifEnabled = false;
        notifHint = 'Blocked by system settings. Allow notifications in your device or browser settings.';
      } else {
        notifHint = 'Permission prompt dismissed. Tap again whenever you are ready.';
      }
    } finally {
      togglingNotif = false;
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
  <div aria-busy="true" aria-label="Loading profile" class="grid gap-6 lg:grid-cols-12">
    <div class="space-y-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 lg:col-span-7">
      <div class="etc-skeleton h-6 w-40 rounded-md"></div>
      <div class="etc-skeleton h-10 w-full rounded-[10px]"></div>
      <div class="etc-skeleton h-10 w-full rounded-[10px]"></div>
      <div class="etc-skeleton h-10 w-full rounded-[10px]"></div>
      <div class="etc-skeleton h-10 w-36 rounded-[10px]"></div>
    </div>
    <div class="space-y-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 lg:col-span-5">
      <div class="etc-skeleton h-6 w-44 rounded-md"></div>
      <div class="etc-skeleton h-20 w-full rounded-[12px]"></div>
      <div class="etc-skeleton h-20 w-full rounded-[12px]"></div>
    </div>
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
  {#if needsCompletion}
    <div
      role="alert"
      class="mb-6 rounded-[14px] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-900"
    >
      Please complete all profile details (full name, institution, and joining batch / year) before continuing.
    </div>
  {/if}
  <div class="space-y-8">
    <div class="grid gap-8 lg:grid-cols-12">
      <div class="lg:col-span-6">
        <XpActivityCard />
      </div>
      <div class="lg:col-span-6">
        <StudentCertificateWallet
          holderName={profile.name}
          onNameLocked={() => {
            if (profile) profile = { ...profile, name_locked: true };
          }}
        />
      </div>
    </div>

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
        <div data-tour-name-lock data-tour="name-lock">
          <div class="flex items-center justify-between gap-2">
            <label for="prof-name" class="block text-xs font-semibold text-[var(--color-text)]">
              Full name
            </label>
            {#if nameLocked}
              <span class="rounded-full bg-[#161513]/8 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#161513]">
                Locked after certificate download
              </span>
            {/if}
          </div>
          <input
            id="prof-name"
            type="text"
            required
            disabled={nameLocked}
            bind:value={name}
            placeholder="Enter your full name"
            class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
          />
          {#if nameLocked}
            <p class="mt-1.5 text-[11px] text-[var(--color-text-muted)]">
              Verified certificate names stay locked so QR checks match. Contact an ETC admin to request an edit.
            </p>
          {/if}
        </div>

        <div>
          <label for="prof-inst" class="block text-xs font-semibold text-[var(--color-text)]">
            Institution
          </label>
          <input
            id="prof-inst"
            type="text"
            required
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
            required
            bind:value={year}
            class="mt-1.5 w-full rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
          >
            <option value="" disabled>Select your batch year</option>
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

        <div class="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
          <div class="flex items-center justify-between gap-4">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-[var(--color-text)]">System notifications</p>
              <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {#if notifPermission === 'unsupported'}
                  System notifications are not supported in this browser.
                {:else if notifPermission === 'denied'}
                  Blocked in system or browser settings.
                {:else if notifActive}
                  Allowed for event alerts and club reminders.
                {:else}
                  Allow permission to receive live event alerts.
                {/if}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifActive}
              aria-label="Toggle system notifications"
              disabled={togglingNotif || notifPermission === 'unsupported'}
              onclick={handleToggleNotifications}
              class={[
                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50',
                notifActive
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface)]',
              ]}
            >
              <span
                class={[
                  'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                  notifActive ? 'translate-x-6' : 'translate-x-1',
                ]}
              ></span>
            </button>
          </div>
          {#if notifHint}
            <p role="status" class="mt-2 text-xs font-medium text-[var(--color-text-muted)]">
              {notifHint}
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

        <button
          type="button"
          onclick={() => window.dispatchEvent(new CustomEvent('etc:replay-tour'))}
          class="etc-spring-press inline-flex h-10 cursor-pointer items-center rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-4 font-display text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          Replay Bot Tour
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
  </div>
{/if}
