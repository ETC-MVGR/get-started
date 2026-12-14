<script lang="ts">
  import { onMount } from 'svelte';

  let pullDistance = $state(0);
  let refreshing = $state(false);

  const TRIGGER_PX = 64;
  const MAX_PULL_PX = 108;

  onMount(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let lockedPull = false;

    const getScrollTop = (): number =>
      Math.max(
        window.scrollY || 0,
        document.documentElement?.scrollTop || 0,
        document.body?.scrollTop || 0,
      );

    const canStartPull = (): boolean => {
      if (refreshing) return false;
      if (window.innerWidth >= 1024) return false;
      if (getScrollTop() > 2) return false;
      const hasVisibleModal = Array.from(
        document.querySelectorAll<HTMLElement>('[aria-modal="true"], [role="dialog"]'),
      ).some((el) => !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none');
      if (hasVisibleModal) return false;
      return true;
    };

    const onTouchStart = (ev: TouchEvent) => {
      if (ev.touches.length !== 1 || !canStartPull()) {
        tracking = false;
        lockedPull = false;
        return;
      }
      startX = ev.touches[0].clientX;
      startY = ev.touches[0].clientY;
      tracking = true;
      lockedPull = false;
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (!tracking || ev.touches.length !== 1) return;
      const dx = ev.touches[0].clientX - startX;
      const dy = ev.touches[0].clientY - startY;

      if (!lockedPull) {
        if (dy <= 6) return;
        if (Math.abs(dx) > Math.abs(dy) || getScrollTop() > 2) {
          tracking = false;
          pullDistance = 0;
          return;
        }
        lockedPull = true;
      }

      if (dy <= 0) {
        pullDistance = 0;
        return;
      }

      // Prevent native overscroll / touchcancel from stealing the pull-down gesture
      if (ev.cancelable) {
        ev.preventDefault();
      }

      pullDistance = Math.min(MAX_PULL_PX, dy * 0.56);
    };

    const triggerHardReload = async () => {
      try {
        await fetch(window.location.href, { cache: 'reload', credentials: 'same-origin' });
      } catch {
        // Ignore offline/network errors before reload
      }
      window.location.reload();
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      const shouldRefresh = lockedPull && pullDistance >= TRIGGER_PX;
      tracking = false;
      lockedPull = false;

      if (shouldRefresh) {
        refreshing = true;
        pullDistance = TRIGGER_PX;
        window.setTimeout(() => {
          void triggerHardReload();
        }, reduced ? 80 : 280);
      } else {
        pullDistance = 0;
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
    };
  });

  const progress = $derived(Math.min(1, pullDistance / TRIGGER_PX));
  const visible = $derived(pullDistance > 6 || refreshing);
</script>

{#if visible}
  <div
    aria-live="polite"
    class="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center lg:hidden"
    style={`transform: translate3d(0, ${Math.min(58, pullDistance * 0.58).toFixed(1)}px, 0); opacity: ${Math.min(1, progress * 1.4).toFixed(2)};`}
  >
    <div class="inline-flex items-center gap-2.5 rounded-full border border-[var(--color-border-strong)] bg-white/95 px-4 py-2 shadow-[0_10px_28px_rgba(22,21,19,0.14)]">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        class={['h-4 w-4 text-[#0b4cff]', refreshing ? 'animate-spin' : ''].join(' ')}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="#161513" stroke-opacity="0.14" stroke-width="2.2" />
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-dasharray="56.5"
          stroke-dashoffset={refreshing ? '18' : (56.5 * (1 - progress)).toFixed(1)}
          transform="rotate(-90 12 12)"
        />
      </svg>
      <span class="font-display text-xs font-semibold text-[#161513]">
        {#if refreshing}
          Refreshing…
        {:else if progress >= 1}
          Release to refresh
        {:else}
          Pull to refresh
        {/if}
      </span>
    </div>
  </div>
{/if}
