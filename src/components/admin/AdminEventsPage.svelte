<script lang="ts">
  import { onMount } from 'svelte';
  import { getMyProfile } from '../../lib/events/eventService';
  import AdminEventsManager from './AdminEventsManager.svelte';

  let authorized = $state(false);

  onMount(async () => {
    try {
      const profile = await getMyProfile();
      if (!profile) {
        window.location.replace('/login?next=/admin/events');
        return;
      }
      if (profile.role !== 'admin') {
        window.location.replace(profile.role === 'mentor' ? '/admin' : '/events');
        return;
      }
      authorized = true;
    } catch {
      window.location.replace('/login?next=/admin/events');
    }
  });
</script>

{#if authorized}
  <section class="space-y-6">
    <div class="flex flex-col justify-between gap-4 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-end">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--color-text)] sm:text-3xl">
          Events &amp; Capacity CMS
        </h1>
        <p class="mt-1.5 max-w-2xl text-sm text-[var(--color-text-muted)]">
          Author Markdown event pages, upload compressed WebP banners, link integrated editions, and inspect audit logs.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <a
          href="/admin"
          class="inline-flex h-9 shrink-0 items-center rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-border-strong)]"
        >
          Back to Control Plane
        </a>
        <a
          href="/events"
          class="inline-flex h-9 shrink-0 items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          Preview Live Catalog
        </a>
      </div>
    </div>

    <AdminEventsManager />
  </section>
{:else}
  <div aria-busy="true" aria-label="Loading events CMS" class="space-y-6 py-4">
    <div class="etc-skeleton h-20 w-full rounded-[16px]"></div>
    <div class="etc-skeleton h-64 w-full rounded-[16px]"></div>
  </div>
{/if}

<style>
  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>

