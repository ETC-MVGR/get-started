<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AnimatedEtcBot from './AnimatedEtcBot.svelte';
  import { getSmoothScroll } from '../../lib/motion/smoothScroll';

  const STORAGE_KEY = 'etc_robot_tour_v2_done';

  interface CandidateStep {
    selectors: string[];
    title: string;
    message: string;
    mood: 'wave' | 'point' | 'cheer';
  }

  interface ResolvedStep extends CandidateStep {
    targetEl: HTMLElement;
  }

  let open = $state(false);
  let stepIndex = $state(0);
  let resolvedSteps = $state<ResolvedStep[]>([]);
  let spotRect = $state<{ top: number; left: number; width: number; height: number } | null>(null);
  let bubbleMotionKey = $state(0);
  let isSpeaking = $state(false);
  let dockAtTop = $state(false);
  let botLook = $state({ x: 0, y: 0 });
  let speakTimer: number | null = null;
  let trackRaf: number | null = null;

  const currentStep = $derived(resolvedSteps[stepIndex] ?? null);

  function findVisibleTarget(selectors: string[]): HTMLElement | null {
    for (const sel of selectors) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 16 && rect.height > 16) {
        return el;
      }
    }
    return null;
  }

  function buildCandidateSteps(): CandidateStep[] {
    const path = window.location.pathname.toLowerCase();

    if (path.startsWith('/profile')) {
      return [
        {
          selectors: ['[data-tour="xp-rings"]'],
          title: 'Animated EXP Rings',
          message: 'Attend workshops (+100 EXP) and pass workflow reviews (+50 EXP) to level up your rank ring.',
          mood: 'wave',
        },
        {
          selectors: ['[data-tour="cert-wallet"]'],
          title: 'QR Certificate Wallet',
          message: 'Tap any issued certificate card to flip its QR pass, or download the full high-res PNG.',
          mood: 'point',
        },
        {
          selectors: ['[data-tour="name-lock"]'],
          title: 'Verified Name Lock',
          message: 'Your full name locks automatically after your first certificate download so QR checks stay tamper-proof.',
          mood: 'cheer',
        },
      ];
    }

    if (path.startsWith('/workflows')) {
      return [
        {
          selectors: ['[data-tour="workflows-hub"]'],
          title: 'Catch-Up Guides & Tasks',
          message: 'Check off steps as you build, upload project links or screenshots, and earn +50 EXP per mentor approval.',
          mood: 'wave',
        },
        {
          selectors: ['[data-tour="nav-profile"]', '[data-mobile-nav-toggle]', '[data-tour="nav-bar"]'],
          title: 'Check Your EXP & Wallet',
          message: 'Open Profile anytime to inspect your EXP rank rings and download verified QR certificates.',
          mood: 'cheer',
        },
      ];
    }

    if (path.startsWith('/events')) {
      return [
        {
          selectors: ['[data-tour="events-filters"]'],
          title: 'Filter Tracks & Editions',
          message: 'Switch between Upcoming sessions and Past editions, or filter by technical track in one tap.',
          mood: 'wave',
        },
        {
          selectors: ['[data-tour="events-upcoming"]', '[data-tour="events-archive"]'],
          title: 'Dossiers & Session Notes',
          message: 'Reserve seats on open sessions cleanly, or expand Past editions and tap Session notes when you need notes.',
          mood: 'point',
        },
        {
          selectors: ['[data-tour="nav-profile"]', '[data-mobile-nav-toggle]', '[data-tour="nav-bar"]'],
          title: 'EXP & Certificate Wallet',
          message: 'Visit Profile to view animated EXP rings, flip and download QR certificates, or replay this guide.',
          mood: 'cheer',
        },
      ];
    }

    return [
      {
        selectors: ['#main-content'],
        title: 'Explore ETC Workspace',
        message: 'Check campus events, complete workflow challenges for EXP, and download QR-verified certificates from Profile.',
        mood: 'wave',
      },
      {
        selectors: ['[data-tour="nav-profile"]', '[data-mobile-nav-toggle]', '[data-tour="nav-bar"]'],
        title: 'Quick Navigation',
        message: 'Switch pages or open your Profile anytime to view EXP rings and replay this guide.',
        mood: 'cheer',
      },
    ];
  }

  function triggerSpeakBurst() {
    if (speakTimer !== null) clearTimeout(speakTimer);
    isSpeaking = true;
    speakTimer = window.setTimeout(() => {
      isSpeaking = false;
    }, 1800);
  }

  function syncSpotlightFrame() {
    if (!open || !currentStep) return;
    const el = findVisibleTarget(currentStep.selectors);
    if (!el) {
      spotRect = null;
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(8, r.top - pad);
    const left = Math.max(8, r.left - pad);
    const width = Math.max(24, Math.min(window.innerWidth - 16, r.width + pad * 2));
    const height = Math.max(24, Math.min(window.innerHeight - 16, r.height + pad * 2));

    if (
      !spotRect ||
      Math.abs(spotRect.top - top) > 0.5 ||
      Math.abs(spotRect.left - left) > 0.5 ||
      Math.abs(spotRect.width - width) > 0.5 ||
      Math.abs(spotRect.height - height) > 0.5
    ) {
      spotRect = { top, left, width, height };
      const spotMidY = top + height * 0.5;
      dockAtTop = spotMidY > window.innerHeight * 0.54;
      const botOriginX = 76;
      const botOriginY = dockAtTop ? 80 : window.innerHeight - 80;
      const targetMidX = left + width * 0.5;
      botLook = {
        x: Math.max(-1, Math.min(1, (targetMidX - botOriginX) / 260)),
        y: Math.max(-1, Math.min(1, (spotMidY - botOriginY) / 260)),
      };
    }

    trackRaf = requestAnimationFrame(syncSpotlightFrame);
  }

  function stopTracking() {
    if (trackRaf !== null) {
      cancelAnimationFrame(trackRaf);
      trackRaf = null;
    }
  }

  async function focusCurrentStep() {
    stopTracking();
    await tick();
    const step = currentStep;
    if (!open || !step) return;

    const el = findVisibleTarget(step.selectors);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 72 || r.bottom > window.innerHeight - 170) {
        const lenis = getSmoothScroll();
        if (lenis) {
          lenis.scrollTo(el, { offset: -110, duration: 0.65 });
        } else {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
    syncSpotlightFrame();
  }

  function startTour(force = false) {
    if (!force) {
      try {
        if (localStorage.getItem(STORAGE_KEY) === '1') return;
      } catch {
        // ignore storage restrictions
      }
    }

    const candidates = buildCandidateSteps();
    const available: ResolvedStep[] = [];
    for (const c of candidates) {
      const targetEl = findVisibleTarget(c.selectors);
      if (targetEl) available.push({ ...c, targetEl });
    }
    if (available.length === 0) return;

    resolvedSteps = available;
    stepIndex = 0;
    bubbleMotionKey += 1;
    open = true;
    triggerSpeakBurst();
    void focusCurrentStep();
  }

  function finishTour() {
    open = false;
    stopTracking();
    spotRect = null;
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  function nextStep() {
    if (stepIndex >= resolvedSteps.length - 1) {
      finishTour();
      return;
    }
    stepIndex += 1;
    bubbleMotionKey += 1;
    triggerSpeakBurst();
    void focusCurrentStep();
  }

  function prevStep() {
    if (stepIndex <= 0) return;
    stepIndex -= 1;
    bubbleMotionKey += 1;
    triggerSpeakBurst();
    void focusCurrentStep();
  }

  onMount(() => {
    const onReplay = () => startTour(true);
    window.addEventListener('etc:replay-tour', onReplay);

    let timer: number | null = null;
    try {
      if (localStorage.getItem(STORAGE_KEY) !== '1') {
        timer = window.setTimeout(() => startTour(false), 1150);
      }
    } catch {
      // ignore
    }

    return () => {
      stopTracking();
      if (timer !== null) clearTimeout(timer);
      if (speakTimer !== null) clearTimeout(speakTimer);
      window.removeEventListener('etc:replay-tour', onReplay);
    };
  });
</script>

{#if open && currentStep}
  <div
    class="pointer-events-none fixed inset-0 z-[70] select-none"
    role="dialog"
    aria-modal="true"
    aria-label="ETC Bot interactive guide"
  >
    {#if spotRect}
      <div
        aria-hidden="true"
        class="pointer-events-none fixed rounded-[14px] border-2 border-[#0b4cff] transition-[top,left,width,height] duration-300 ease-out"
        style={`top:${spotRect.top}px;left:${spotRect.left}px;width:${spotRect.width}px;height:${spotRect.height}px;box-shadow:0 0 0 9999px rgba(22,21,19,0.52), 0 0 0 5px rgba(11,76,255,0.22);`}
      ></div>
    {:else}
      <div
        aria-hidden="true"
        class="pointer-events-auto fixed inset-0 bg-[#161513]/48"
        onclick={finishTour}
      ></div>
    {/if}

    <div
      class={[
        'pointer-events-auto fixed right-3 left-3 z-10 mx-auto flex max-w-lg items-end gap-2 sm:right-6 sm:left-auto sm:gap-3',
        dockAtTop ? 'top-3 sm:top-5' : 'bottom-3 sm:bottom-5',
      ]}
    >
      <div class="h-32 w-28 shrink-0 sm:h-40 sm:w-36">
        <AnimatedEtcBot
          mood={currentStep.mood}
          speaking={isSpeaking}
          lookX={botLook.x}
          lookY={botLook.y}
          stepKey={bubbleMotionKey}
        />
      </div>

      {#key bubbleMotionKey}
        <div
          class="bot-bubble relative flex-1 rounded-[16px] border-2 border-[#161513] bg-[#fbfaf7] p-4 text-[#161513] shadow-[4px_5px_0_#161513]"
        >
          <span
            aria-hidden="true"
            class="absolute bottom-6 -left-2.5 h-4 w-4 rotate-45 border-b-2 border-l-2 border-[#161513] bg-[#fbfaf7]"
          ></span>

          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-semibold text-[#0b4cff]">
              Guide {stepIndex + 1} / {resolvedSteps.length}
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
              {#each resolvedSteps as _, idx}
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
                {stepIndex === resolvedSteps.length - 1 ? 'Let’s Go' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      {/key}
    </div>
  </div>
{/if}

<style>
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

  .bot-bubble {
    animation: bubblePop 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @media (prefers-reduced-motion: reduce) {
    .bot-bubble {
      animation: none !important;
    }
  }

  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
