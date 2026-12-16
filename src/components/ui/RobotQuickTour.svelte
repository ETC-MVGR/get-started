<script lang="ts">
  import { onMount, tick } from 'svelte';

  const STORAGE_KEY = 'etc_robot_tour_v2_done';

  interface TourStep {
    selector: string;
    title: string;
    message: string;
    mood: 'wave' | 'point' | 'cheer';
  }

  let open = $state(false);
  let stepIndex = $state(0);
  let steps = $state<TourStep[]>([]);
  let spotRect = $state<{ top: number; left: number; width: number; height: number } | null>(null);
  let bubbleMotionKey = $state(0);
  let isMobile = $state(false);

  const currentStep = $derived(steps[stepIndex] ?? null);

  function buildStepsForRoute(): TourStep[] {
    const path = window.location.pathname.toLowerCase();

    if (path.startsWith('/profile')) {
      return [
        {
          selector: '[data-tour-xp], #main-content',
          title: 'Hey builder! Meet ETC Bot',
          message: 'Your animated EXP rings light up automatically whenever you attend events (+100 XP) or get project tasks approved (+50 XP).',
          mood: 'wave',
        },
        {
          selector: '[data-tour-wallet], [data-tour-name-lock], #main-content',
          title: 'Your QR Certificate Wallet',
          message: 'Flip any issued certificate to preview or download it. Note: downloading locks your full name so your QR credential stays verified.',
          mood: 'point',
        },
        {
          selector: '[data-etc-logo-target], [data-mobile-nav-toggle]',
          title: 'Jump Back Any Time',
          message: 'Explore campus workshops, catch-up labs, or verify QR badges from the top bar. Ready when you are!',
          mood: 'cheer',
        },
      ];
    }

    if (path.startsWith('/workflows')) {
      return [
        {
          selector: '#main-content h1, #main-content',
          title: 'Welcome to Catch-Up Labs!',
          message: 'Missed a live campus session? Follow ordered steps here and upload task proof to earn +50 EXP from mentors.',
          mood: 'wave',
        },
        {
          selector: '[data-mobile-nav-toggle], header nav',
          title: 'Switch Workspaces Fast',
          message: 'Check upcoming events or open your Profile anytime to track your EXP rank rings and QR certificates.',
          mood: 'point',
        },
      ];
    }

    return [
      {
        selector: '#main-content h1, #main-content',
        title: 'Hi! I am ETC Bot',
        message: 'Welcome to the Emerging Technologies Club portal. Browse live campus workshops, integrated series, and deadlines right here.',
        mood: 'wave',
      },
      {
        selector: '#main-content article, #main-content section, #main-content',
        title: 'Earn EXP & QR Certificates',
        message: 'Register cleanly for cohorts, complete tasks in Workflows for +50 EXP, and collect verifiable QR certificates for your portfolio.',
        mood: 'point',
      },
      {
        selector: '[data-mobile-nav-toggle], header nav a[href="/profile"], header nav',
        title: 'Your Profile & Rank Rings',
        message: 'Open Profile anytime to view animated EXP rings, flip and download your certificates, or replay this tour.',
        mood: 'cheer',
      },
    ];
  }

  function updateSpotlight() {
    if (!open || !currentStep) {
      spotRect = null;
      return;
    }
    const selectors = currentStep.selector.split(',').map((s) => s.trim());
    let target: HTMLElement | null = null;
    for (const sel of selectors) {
      const candidate = document.querySelector<HTMLElement>(sel);
      if (candidate) {
        const r = candidate.getBoundingClientRect();
        if (r.width > 12 && r.height > 12) {
          target = candidate;
          break;
        }
      }
    }

    if (!target) {
      spotRect = null;
      return;
    }

    const r = target.getBoundingClientRect();
    if (r.top < 20 || r.bottom > window.innerHeight - 160) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    window.setTimeout(() => {
      if (!open || !target) return;
      const box = target.getBoundingClientRect();
      const pad = 8;
      spotRect = {
        top: Math.max(8, box.top - pad),
        left: Math.max(8, box.left - pad),
        width: Math.min(window.innerWidth - 16, box.width + pad * 2),
        height: Math.min(window.innerHeight - 16, box.height + pad * 2),
      };
    }, 220);
  }

  function startTour(force = false) {
    if (!force) {
      try {
        if (localStorage.getItem(STORAGE_KEY) === '1') return;
      } catch {
        // ignore storage restrictions
      }
    }
    isMobile = window.innerWidth < 768;
    steps = buildStepsForRoute();
    stepIndex = 0;
    bubbleMotionKey += 1;
    open = true;
    void tick().then(updateSpotlight);
  }

  function finishTour() {
    open = false;
    spotRect = null;
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  function nextStep() {
    if (stepIndex >= steps.length - 1) {
      finishTour();
      return;
    }
    stepIndex += 1;
    bubbleMotionKey += 1;
    void tick().then(updateSpotlight);
  }

  function prevStep() {
    if (stepIndex <= 0) return;
    stepIndex -= 1;
    bubbleMotionKey += 1;
    void tick().then(updateSpotlight);
  }

  onMount(() => {
    const onReplay = () => startTour(true);
    window.addEventListener('etc:replay-tour', onReplay);

    let timer: number | null = null;
    try {
      const seen = localStorage.getItem(STORAGE_KEY) === '1';
      if (!seen) {
        timer = window.setTimeout(() => startTour(false), 950);
      }
    } catch {
      // ignore storage restrictions
    }

    const onResize = () => {
      isMobile = window.innerWidth < 768;
      if (open) updateSpotlight();
    };
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener('etc:replay-tour', onReplay);
      window.removeEventListener('resize', onResize);
    };
  });
</script>

{#if open && currentStep}
  <div
    class="fixed inset-0 z-[70] select-none"
    role="dialog"
    aria-modal="true"
    aria-label="ETC Bot interactive guide"
  >
    <!-- Soft dimmed backdrop when spotlight target is unavailable -->
    {#if !spotRect}
      <div
        class="fixed inset-0 bg-[#161513]/48 transition-opacity duration-300"
        onclick={finishTour}
        aria-hidden="true"
      ></div>
    {:else}
      <!-- Animated spotlight cutout ring -->
      <div
        aria-hidden="true"
        class="pointer-events-none fixed rounded-[14px] border-2 border-[#0b4cff] transition-all duration-300 ease-out"
        style={`top:${spotRect.top}px;left:${spotRect.left}px;width:${spotRect.width}px;height:${spotRect.height}px;box-shadow:0 0 0 9999px rgba(22,21,19,0.54), 0 0 0 5px rgba(11,76,255,0.22);`}
      ></div>
    {/if}

    <!-- Animated Character & Editorial Speech Bubble -->
    <div
      class="pointer-events-auto fixed right-3 bottom-3 left-3 z-10 mx-auto flex max-w-lg items-end gap-2.5 sm:right-6 sm:bottom-6 sm:left-auto sm:gap-3"
    >
      <!-- Animated Cute Robot Sprite -->
      <div
        class="bot-stage relative h-28 w-28 shrink-0 sm:h-36 sm:w-36"
        data-mood={currentStep.mood}
      >
        <div
          aria-hidden="true"
          class="bot-aura absolute inset-2 rounded-full bg-[radial-gradient(circle,rgba(11,76,255,0.22)_0%,rgba(255,209,102,0.18)_52%,transparent_75%)]"
        ></div>
        <img
          src="/brand/etc-bot.png"
          alt="ETC Bot mascot"
          class="bot-sprite relative z-10 h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(22,21,19,0.26)]"
        />
      </div>

      <!-- Hand-inked Swiss Editorial Speech Card -->
      {#key bubbleMotionKey}
        <div
          class="bot-bubble relative flex-1 rounded-[16px] border-2 border-[#161513] bg-[#fbfaf7] p-4 text-[#161513] shadow-[4px_5px_0_#161513]"
        >
          <!-- Speech tail pointing left toward robot -->
          <span
            aria-hidden="true"
            class="absolute bottom-5 -left-2.5 h-4 w-4 rotate-45 border-b-2 border-l-2 border-[#161513] bg-[#fbfaf7]"
          ></span>

          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-semibold text-[#0b4cff]">
              Guide {stepIndex + 1} / {steps.length}
            </span>
            <button
              type="button"
              onclick={finishTour}
              class="cursor-pointer text-[11px] font-semibold text-[#5c5850] transition-colors hover:text-[#161513]"
            >
              Skip
            </button>
          </div>

          <h3 class="mt-1 font-display text-base font-bold tracking-[-0.02em] text-[#161513] sm:text-lg">
            {currentStep.title}
          </h3>
          <p class="mt-1 text-xs leading-relaxed text-[#5c5850] sm:text-[13px]">
            {currentStep.message}
          </p>

          <div class="mt-3.5 flex items-center justify-between gap-2">
            <div class="flex items-center gap-1">
              {#each steps as _, idx}
                <span
                  class={[
                    'h-1.5 rounded-full transition-all duration-300',
                    idx === stepIndex ? 'w-5 bg-[#0b4cff]' : 'w-1.5 bg-[#161513]/20',
                  ]}
                ></span>
              {/each}
            </div>

            <div class="flex items-center gap-1.5">
              {#if stepIndex > 0}
                <button
                  type="button"
                  onclick={prevStep}
                  class="etc-spring-press h-8 cursor-pointer rounded-[8px] border border-[#161513]/20 bg-[#f5f4f0] px-2.5 text-xs font-semibold text-[#161513] hover:border-[#161513]"
                >
                  Back
                </button>
              {/if}
              <button
                type="button"
                onclick={nextStep}
                class="etc-spring-press h-8 cursor-pointer rounded-[8px] bg-[#0b4cff] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0639cc]"
              >
                {stepIndex === steps.length - 1 ? 'Let’s Go' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      {/key}
    </div>
  </div>
{/if}

<style>
  @keyframes botFloat {
    0%,
    100% {
      transform: translate3d(0, 0, 0) rotate(-1.5deg);
    }
    50% {
      transform: translate3d(0, -8px, 0) rotate(2deg);
    }
  }

  @keyframes botCheer {
    0% {
      transform: scale(0.92) translateY(10px) rotate(-6deg);
    }
    55% {
      transform: scale(1.06) translateY(-6px) rotate(4deg);
    }
    100% {
      transform: scale(1) translateY(0) rotate(0deg);
    }
  }

  @keyframes bubblePop {
    0% {
      opacity: 0;
      transform: translate3d(10px, 12px, 0) scale(0.94);
    }
    100% {
      opacity: 1;
      transform: translate3d(0, 0, 0) scale(1);
    }
  }

  .bot-sprite {
    animation: botFloat 3.1s ease-in-out infinite;
    will-change: transform;
  }

  .bot-stage[data-mood='cheer'] .bot-sprite {
    animation:
      botCheer 520ms cubic-bezier(0.22, 1, 0.36, 1) 1,
      botFloat 2.8s ease-in-out 520ms infinite;
  }

  .bot-bubble {
    animation: bubblePop 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @media (prefers-reduced-motion: reduce) {
    .bot-sprite,
    .bot-bubble {
      animation: none !important;
    }
  }

  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
