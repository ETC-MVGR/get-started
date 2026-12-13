<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    startsAt: string;
    publishedAt?: string | null;
    venue?: string;
  }

  let { startsAt, publishedAt = null, venue = '' }: Props = $props();

  let nowMs = $state(Date.now());
  let markerDrawn = $state(false);
  let reducedMotion = $state(false);

  const targetMs = $derived(new Date(startsAt).getTime());
  const remainingMs = $derived(Math.max(0, targetMs - nowMs));

  const days = $derived(Math.floor(remainingMs / 86_400_000));
  const hours = $derived(Math.floor((remainingMs % 86_400_000) / 3_600_000));
  const minutes = $derived(Math.floor((remainingMs % 3_600_000) / 60_000));
  const seconds = $derived(Math.floor((remainingMs % 60_000) / 1000));

  const pad2 = (n: number) => String(n).padStart(2, '0');

  const dStr = $derived(pad2(days));
  const hStr = $derived(pad2(hours));
  const mStr = $derived(pad2(minutes));
  const sStr = $derived(pad2(seconds));

  const prepProgress = $derived.by(() => {
    const startOrigin = publishedAt ? new Date(publishedAt).getTime() : targetMs - 21 * 86_400_000;
    const span = Math.max(1, targetMs - startOrigin);
    return Math.max(0.08, Math.min(1, (nowMs - startOrigin) / span));
  });

  onMount(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = mq.matches;
    nowMs = Date.now();

    const markerTimer = window.setTimeout(() => {
      markerDrawn = true;
    }, 180);

    const interval = window.setInterval(() => {
      if (document.hidden) return;
      nowMs = Date.now();
    }, 1000);

    const onVis = () => {
      if (!document.hidden) nowMs = Date.now();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearTimeout(markerTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  });
</script>

<div class="kinetic-timer relative overflow-hidden rounded-[12px] border border-[#0b4cff]/25 bg-[#101424] p-4 text-white shadow-[0_12px_30px_rgba(11,76,255,0.16)] sm:p-5">
  <!-- Ambient @obsidiandiffusion progressive lamp glow + @motionloved subtle cobalt horizon -->
  <div aria-hidden="true" class="timer-lamp"></div>
  <span aria-hidden="true" class="bracket b-tl"></span>
  <span aria-hidden="true" class="bracket b-tr"></span>
  <span aria-hidden="true" class="bracket b-bl"></span>
  <span aria-hidden="true" class="bracket b-br"></span>

  <div class="relative z-10 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-3">
    <div class="flex min-w-0 items-center gap-2">
      <span class="relative inline-block font-display text-xs font-bold tracking-wide text-white/95">
        Live Kickoff Countdown
        <svg
          aria-hidden="true"
          viewBox="0 0 140 12"
          class="marker-line pointer-events-none absolute -bottom-1.5 left-0 h-2.5 w-full"
          class:is-drawn={markerDrawn}
          fill="none"
        >
          <path
            d="M 2 7 C 38 2, 92 10, 138 5"
            stroke="#9e2f2c"
            stroke-width="2.4"
            stroke-linecap="round"
          />
        </svg>
      </span>
    </div>

    {#if venue}
      <span class="min-w-0 truncate text-[11px] font-medium text-white/75">{venue}</span>
    {/if}
  </div>

  {#if remainingMs <= 0}
    <p class="relative z-10 font-display text-lg font-bold tracking-tight text-white">
      Session In Progress
    </p>
  {:else}
    <div class="relative z-10 grid min-w-0 grid-cols-4 gap-1.5 sm:gap-3" aria-live="off">
      {#each [
        { val: dStr, label: 'Days' },
        { val: hStr, label: 'Hours' },
        { val: mStr, label: 'Mins' },
        { val: sStr, label: 'Secs' },
      ] as unit, idx (unit.label)}
        <div class="digit-cell relative min-w-0 overflow-hidden rounded-[10px] border border-white/15 bg-white/[0.07] px-1 py-2 text-center sm:px-2 sm:py-2.5">
          <div class="relative flex h-7 items-center justify-center overflow-hidden sm:h-9">
            {#key reducedMotion ? 'static' : unit.val}
              <span
                class={[
                  'block font-display text-xl font-extrabold leading-none tracking-[-0.04em] tabular-nums sm:text-3xl',
                  idx === 3 ? 'text-[#60a5fa]' : 'text-white',
                  !reducedMotion && 'digit-tick',
                ]}
              >
                {unit.val}
              </span>
            {/key}
          </div>
          <span class="mt-1 block truncate text-[9px] font-semibold uppercase tracking-[0.05em] text-white/70 sm:text-[10px] sm:tracking-[0.14em]">
            {unit.label}
          </span>
        </div>
      {/each}
    </div>
  {/if}

  <!-- Subtle kinetic horizon track showing progress toward session start -->
  <div class="relative z-10 mt-3.5 h-1 w-full overflow-hidden rounded-full bg-white/12">
    <div
      class="h-full rounded-full bg-gradient-to-r from-[#0b4cff] via-[#60a5fa] to-[#9e2f2c] transition-[width] duration-700"
      style={`width:${Math.round(prepProgress * 100)}%`}
    ></div>
  </div>
</div>

<style>
  .timer-lamp {
    position: absolute;
    inset: -35%;
    pointer-events: none;
    background: radial-gradient(
      circle at 72% 28%,
      rgba(11, 76, 255, 0.36) 0%,
      rgba(158, 47, 44, 0.14) 38%,
      transparent 70%
    );
    animation: lampPulse 5.4s ease-in-out infinite;
  }

  .bracket {
    position: absolute;
    width: 9px;
    height: 9px;
    pointer-events: none;
    border-color: rgba(255, 255, 255, 0.42);
  }
  .b-tl {
    top: 7px;
    left: 7px;
    border-top: 1.5px solid;
    border-left: 1.5px solid;
  }
  .b-tr {
    top: 7px;
    right: 7px;
    border-top: 1.5px solid;
    border-right: 1.5px solid;
  }
  .b-bl {
    bottom: 7px;
    left: 7px;
    border-bottom: 1.5px solid;
    border-left: 1.5px solid;
  }
  .b-br {
    right: 7px;
    bottom: 7px;
    border-bottom: 1.5px solid;
    border-right: 1.5px solid;
  }

  .marker-line path {
    stroke-dasharray: 160;
    stroke-dashoffset: 160;
    transition: stroke-dashoffset 680ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .marker-line.is-drawn path {
    stroke-dashoffset: 0;
  }

  .digit-tick {
    animation: digitBlurEnter 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @keyframes digitBlurEnter {
    0% {
      opacity: 0;
      filter: blur(3px);
      transform: translate3d(0, 7px, 0);
    }
    100% {
      opacity: 1;
      filter: blur(0px);
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes lampPulse {
    0%, 100% {
      opacity: 0.72;
      transform: scale(1);
    }
    50% {
      opacity: 1;
      transform: scale(1.06);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .timer-lamp,
    .digit-tick {
      animation: none;
    }
    .marker-line path {
      transition: none;
      stroke-dashoffset: 0;
    }
  }
</style>
