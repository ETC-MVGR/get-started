<script lang="ts">
  import { onMount, tick } from 'svelte';

  const STORAGE_KEY = 'etc_mobile_tour_v1_done';

  interface TourStep {
    selector: string;
    fallbackSelector: string;
    title: string;
    detail: string;
  }

  const STEPS: TourStep[] = [
    {
      selector: '[data-mobile-nav-toggle]',
      fallbackSelector: '[data-hero-header]',
      title: 'Navigation Menu',
      detail: 'Tap here anytime to switch between Events, Workflows, Blog, Verify, and your Profile.',
    },
    {
      selector: '#main-content article, #main-content section, #main-content',
      fallbackSelector: '#main-content',
      title: 'Interactive Workspace',
      detail: 'Tap any card to expand details, inspect full posters, register for seats, or track steps.',
    },
    {
      selector: 'footer',
      fallbackSelector: '[data-hero-header]',
      title: 'Quick Links & Info',
      detail: 'Jump to public resources, certificate verification, or the About page from the footer.',
    },
  ];

  let open = $state(false);
  let stepIndex = $state(0);
  let spotRect = $state<{ top: number; left: number; width: number; height: number } | null>(null);
  let tooltipTop = $state(120);

  function measureTarget() {
    const step = STEPS[stepIndex];
    if (!step) return;
    const el =
      document.querySelector<HTMLElement>(step.selector) ||
      document.querySelector<HTMLElement>(step.fallbackSelector);
    if (!el) {
      spotRect = null;
      tooltipTop = Math.round(window.innerHeight * 0.35);
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = 8;
    const clampedTop = Math.max(8, Math.min(window.innerHeight - 80, r.top - pad));
    const clampedH = Math.max(38, Math.min(window.innerHeight * 0.44, r.height + pad * 2));
    const clampedLeft = Math.max(8, r.left - pad);
    const clampedW = Math.min(window.innerWidth - 16, r.width + pad * 2);

    spotRect = {
      top: clampedTop,
      left: clampedLeft,
      width: clampedW,
      height: clampedH,
    };

    const spaceBelow = window.innerHeight - (clampedTop + clampedH);
    tooltipTop =
      spaceBelow >= 210
        ? clampedTop + clampedH + 16
        : Math.max(16, clampedTop - 196);
  }

  function dismiss() {
    open = false;
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  async function nextStep() {
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      await tick();
      measureTarget();
    } else {
      dismiss();
    }
  }

  onMount(() => {
    const isMobile = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
    let seen = false;
    try {
      seen = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
    if (!isMobile || seen) return;

    const timer = window.setTimeout(() => {
      open = true;
      void tick().then(() => measureTarget());
    }, 750);

    const onResize = () => {
      if (open) measureTarget();
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  });
</script>

{#if open}
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Quick guided tour"
    class="fixed inset-0 z-50"
  >
    <!-- Dimmed & blurred backdrop with spotlight hole -->
    <div
      class="tour-blur-backdrop pointer-events-auto fixed inset-0 transition-opacity duration-300"
      onclick={dismiss}
      aria-hidden="true"
    ></div>

    {#if spotRect}
      <div
        aria-hidden="true"
        class="pointer-events-none fixed rounded-[14px] ring-2 ring-[#0b4cff] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={`top:${spotRect.top}px;left:${spotRect.left}px;width:${spotRect.width}px;height:${spotRect.height}px;box-shadow:0 0 0 9999px rgba(22,21,19,0.45), 0 0 24px rgba(11,76,255,0.45);background:transparent;`}
      ></div>
    {/if}

    <!-- Spotlight instruction card -->
    <div
      class="etc-mask-reveal fixed inset-x-4 mx-auto max-w-sm rounded-[16px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-5 shadow-[0_20px_48px_rgba(22,21,19,0.28)] transition-[top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={`top:${tooltipTop}px;`}
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex flex-1 items-center gap-1.5" aria-hidden="true">
          {#each STEPS as _, idx (idx)}
            <span
              class={[
                'h-1.5 flex-1 rounded-full transition-all duration-300',
                idx <= stepIndex ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-surface-elevated)]',
              ]}
            ></span>
          {/each}
        </div>
        <button
          type="button"
          onclick={dismiss}
          class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          Skip
        </button>
      </div>

      <h3 class="mt-3.5 font-display text-lg font-bold tracking-[-0.02em] text-[var(--color-text)]">
        {STEPS[stepIndex].title}
      </h3>
      <p class="mt-1 text-sm leading-relaxed text-[var(--color-text-muted)]">
        {STEPS[stepIndex].detail}
      </p>

      <div class="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onclick={nextStep}
          class="etc-spring-press inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          {stepIndex < STEPS.length - 1 ? 'Next' : 'Got it'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .tour-blur-backdrop {
    backdrop-filter: blur(4px); /* avoid-ai-design-ignore: K3 */
    -webkit-backdrop-filter: blur(4px);
    background: rgba(22, 21, 19, 0.52);
  }
</style>
