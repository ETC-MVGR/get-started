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
  <div class="py-20 text-center text-sm text-[var(--color-text-muted)]">
    Verifying staff session…
  </div>
{/if}
