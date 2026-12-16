<script lang="ts">
  import { onMount } from 'svelte';
  import { getMyProfile } from '../../lib/events/eventService';
  import AdminStudioConsole from './AdminStudioConsole.svelte';

  let authorized = $state(false);

  onMount(async () => {
    try {
      const profile = await getMyProfile();
      if (!profile) {
        window.location.replace('/login?next=/admin');
        return;
      }
      if (profile.role !== 'admin' && profile.role !== 'mentor') {
        window.location.replace('/events');
        return;
      }
      authorized = true;
    } catch {
      window.location.replace('/login?next=/admin');
    }
  });
</script>

{#if authorized}
  <AdminStudioConsole />
{:else}
  <div aria-busy="true" aria-label="Loading admin studio" class="space-y-6 py-4">
    <div class="etc-skeleton h-28 w-full rounded-[16px]"></div>
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="etc-skeleton h-24 rounded-[14px]"></div>
      <div class="etc-skeleton h-24 rounded-[14px]"></div>
      <div class="etc-skeleton h-24 rounded-[14px]"></div>
      <div class="etc-skeleton h-24 rounded-[14px]"></div>
    </div>
  </div>
{/if}
