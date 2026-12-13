<script lang="ts">
  import { onMount } from 'svelte';

  const STORAGE_KEY = 'etc_mobile_tour_v1_done';

  interface TourStep {
    title: string;
    detail: string;
    href: string;
    cta: string;
  }

  const STEPS: TourStep[] = [
    {
      title: 'Events & Live Seats',
      detail: 'Browse upcoming workshops, inspect full-screen posters, and reserve or join waitlists in one tap.',
      href: '/events',
      cta: 'Explore Events',
    },
    {
      title: 'Step-by-Step Workflows',
      detail: 'Follow catch-up guides published after every session and submit your work for mentor feedback.',
      href: '/workflows',
      cta: 'Open Workflows',
    },
    {
      title: 'Verifiable Certificates',
      detail: 'Complete attendance and assigned tasks to unlock signed PDF certificates with QR verification.',
      href: '/verify',
      cta: 'Verify Credentials',
    },
  ];

  let open = $state(false);
  let showLauncher = $state(false);
  let stepIndex = $state(0);

  function dismiss() {
    open = false;
    showLauncher = true;
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  function nextStep() {
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
    } else {
      dismiss();
    }
  }

  function reopen() {
    stepIndex = 0;
    open = true;
  }

  onMount(() => {
    const isMobile = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
    let seen = false;
    try {
      seen = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
    showLauncher = isMobile;
    if (isMobile && !seen) {
      const t = window.setTimeout(() => {
        open = true;
      }, 650);
      return () => window.clearTimeout(t);
    }
  });
</script>

{#if showLauncher && !open}
  <button
    type="button"
    onclick={reopen}
    aria-label="Open quick mobile tour"
    class="etc-spring-press fixed right-4 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] shadow-[0_8px_22px_rgba(22,21,19,0.14)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
    style="bottom: calc(1rem + env(safe-area-inset-bottom, 0px));"
  >
    <span class="h-2 w-2 rounded-full bg-[var(--color-accent)]" aria-hidden="true"></span>
    Quick tour
  </button>
{/if}

{#if open}
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Quick club tour"
    class="fixed inset-x-0 bottom-0 z-50 px-3 pt-2"
    style="padding-bottom: calc(0.9rem + env(safe-area-inset-bottom, 0px));"
  >
    <div
      class="etc-mask-reveal mx-auto w-full max-w-md rounded-[18px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-5 shadow-[0_18px_46px_rgba(22,21,19,0.22)]"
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

      <div class="mt-4">
        <h3 class="font-display text-xl font-bold tracking-[-0.02em] text-[var(--color-text)]">
          {STEPS[stepIndex].title}
        </h3>
        <p class="mt-1.5 text-sm leading-relaxed text-[var(--color-text-muted)]">
          {STEPS[stepIndex].detail}
        </p>
      </div>

      <div class="mt-5 flex items-center justify-between gap-2.5">
        <a
          href={STEPS[stepIndex].href}
          onclick={dismiss}
          class="inline-flex h-9 items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          {STEPS[stepIndex].cta}
        </a>

        <button
          type="button"
          onclick={nextStep}
          class="etc-spring-press inline-flex h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          {stepIndex < STEPS.length - 1 ? 'Next' : 'Done'}
        </button>
      </div>
    </div>
  </div>
{/if}
