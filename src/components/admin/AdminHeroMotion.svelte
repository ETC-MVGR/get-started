<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    eventsCount?: number;
    upcomingCount?: number;
    workflowsCount?: number;
    pendingReviewsCount?: number;
    confirmedSeatsCount?: number;
    onOpenEvents?: () => void;
    onOpenWorkflows?: () => void;
    onOpenReviews?: () => void;
  }

  let {
    eventsCount = 0,
    upcomingCount = 0,
    workflowsCount = 0,
    pendingReviewsCount = 0,
    confirmedSeatsCount = 0,
    onOpenEvents,
    onOpenWorkflows,
    onOpenReviews,
  }: Props = $props();

  type AutoBeat = 'lamp' | 'tactile' | 'rack';

  let autoBeat = $state<AutoBeat>('lamp');
  let activeRackIdx = $state(0);
  let reducedMotion = $state(false);

  const lampActive = $derived(autoBeat === 'lamp' || autoBeat === 'tactile');
  const markerDrawn = $derived(reducedMotion || autoBeat === 'tactile');

  onMount(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = mq.matches;

    const autoSequence: AutoBeat[] = ['lamp', 'tactile', 'rack'];
    let seqIdx = 0;
    let beatTimer: number | null = null;
    let rackTimer: number | null = null;

    const startAutoPlay = () => {
      if (reducedMotion) return;
      beatTimer = window.setInterval(() => {
        if (document.hidden || reducedMotion) return;
        seqIdx = (seqIdx + 1) % autoSequence.length;
        autoBeat = autoSequence[seqIdx];
        if (autoBeat === 'rack') {
          activeRackIdx = (activeRackIdx + 1) % 4;
        }
      }, 2800);

      rackTimer = window.setInterval(() => {
        if (document.hidden || reducedMotion || autoBeat !== 'rack') return;
        activeRackIdx = (activeRackIdx + 1) % 4;
      }, 950);
    };

    const initialBeat = window.setTimeout(() => {
      if (!reducedMotion) {
        seqIdx = 1;
        autoBeat = 'tactile';
      }
    }, 950);

    startAutoPlay();

    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
      if (reducedMotion) {
        autoBeat = 'tactile';
      }
    };
    mq.addEventListener('change', onMotionChange);

    return () => {
      window.clearTimeout(initialBeat);
      if (beatTimer !== null) window.clearInterval(beatTimer);
      if (rackTimer !== null) window.clearInterval(rackTimer);
      mq.removeEventListener('change', onMotionChange);
    };
  });
</script>

<section
  aria-label="Admin Operations Summary"
  class="studio-hero relative overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[0_2px_10px_rgba(22,21,19,0.04)] sm:p-8"
>
  <!-- Ambient tungsten key-lamp glow -->
  <div aria-hidden="true" class="studio-lamp" class:is-lit={lampActive}></div>

  <!-- Tactile corner brackets -->
  <span aria-hidden="true" class="hero-bracket hb-tl"></span>
  <span aria-hidden="true" class="hero-bracket hb-tr"></span>
  <span aria-hidden="true" class="hero-bracket hb-bl"></span>
  <span aria-hidden="true" class="hero-bracket hb-br"></span>

  <!-- Abstract motion drafting geometry -->
  <svg
    aria-hidden="true"
    viewBox="0 0 360 180"
    class="pointer-events-none absolute right-2 top-2 z-[3] h-36 w-72 opacity-80 sm:right-6 sm:top-4 sm:h-44 sm:w-88"
    fill="none"
  >
    <path
      d="M 18 142 C 92 42, 210 156, 336 28"
      stroke="#0b4cff"
      stroke-opacity="0.26"
      stroke-width="1.5"
      stroke-dasharray="8 8"
      class="hero-flow"
    />
    <path
      d="M 60 20 C 154 114, 240 24, 344 128"
      stroke="#9e2f2c"
      stroke-opacity="0.22"
      stroke-width="1.2"
    />
    <circle
      cx="278"
      cy="62"
      r="36"
      stroke="#161513"
      stroke-opacity="0.14"
      stroke-width="1.2"
      stroke-dasharray="10 6"
      class="hero-spin"
    />
    <rect
      x="204"
      y="30"
      width="24"
      height="24"
      rx="5"
      transform="rotate(18 216 42)"
      stroke="#0b4cff"
      stroke-opacity="0.3"
      stroke-width="1.3"
    />
    <circle cx="144" cy="86" r="3" fill="#9e2f2c" fill-opacity="0.65" />
    <circle cx="278" cy="62" r="3.5" fill="#0b4cff" fill-opacity="0.7" />
  </svg>

  <div class="relative z-10 flex min-w-0 flex-col gap-6">
    <div class="min-w-0 max-w-2xl space-y-3">
      <h1 class="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--color-text)] sm:text-3xl">
        Club
        <span class="relative -mx-0.5 inline-block px-2">
          operations
          <svg
            aria-hidden="true"
            viewBox="0 0 220 84"
            preserveAspectRatio="none"
            class="marker-oval pointer-events-none absolute -inset-x-2 -inset-y-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
            class:draw-loop={markerDrawn}
            fill="none"
          >
            <path
              d="M 22 44 C 20 12, 202 10, 202 42 C 202 72, 18 74, 20 40 C 22 22, 92 14, 162 16"
              stroke="#9e2f2c"
              stroke-width="2.4"
              stroke-linecap="round"
            />
          </svg>
        </span>
        and session delivery
      </h1>

      <p class="text-sm leading-relaxed text-[var(--color-text-muted)]">
        Publish integrated event editions, link completed catch-up workflows, grade candidate submissions, and inspect live registration capacity.
      </p>

      <div class="flex flex-wrap gap-2.5 pt-1">
        {#if onOpenEvents}
          <button
            type="button"
            onclick={onOpenEvents}
            class="inline-flex min-h-9 cursor-pointer items-center rounded-[9px] bg-[var(--color-text)] px-4 py-1.5 text-xs font-semibold text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)]"
          >
            Open Events CMS
          </button>
        {/if}
        {#if onOpenWorkflows}
          <button
            type="button"
            onclick={onOpenWorkflows}
            class="inline-flex min-h-9 cursor-pointer items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)]"
          >
            Author Workflows
          </button>
        {/if}
        {#if onOpenReviews}
          <button
            type="button"
            onclick={onOpenReviews}
            class="inline-flex min-h-9 cursor-pointer items-center rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)]"
          >
            Review Queue
          </button>
        {/if}
      </div>
    </div>

    <!-- Rack-Focus progression across operational KPI cards -->
    <div class="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
      {#each [
        { label: 'Events', value: eventsCount, sub: `${upcomingCount} upcoming` },
        { label: 'Seats Filled', value: confirmedSeatsCount, sub: 'confirmed' },
        { label: 'Workflows', value: workflowsCount, sub: 'guides' },
        { label: 'Pending', value: pendingReviewsCount, sub: 'reviews' },
      ] as metric, idx (metric.label)}
        {@const rackFocused = autoBeat === 'rack' && activeRackIdx === idx}
        {@const rackReceded = autoBeat === 'rack' && activeRackIdx !== idx}
        <div
          class={[
            'min-w-0 rounded-[12px] border p-3.5 transition-[transform,opacity,border-color,background-color,color,box-shadow] duration-300',
            rackFocused
              ? 'scale-[1.02] border-[#0b4cff]/45 bg-[var(--color-surface)] text-[var(--color-text)] shadow-[0_8px_20px_rgba(11,76,255,0.1)]'
              : rackReceded
                ? 'scale-[0.985] border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] opacity-70'
                : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]',
          ]}
        >
          <p class="truncate text-[11px] font-medium opacity-75">{metric.label}</p>
          <p class="mt-1 font-display text-2xl font-bold tabular-nums">{metric.value}</p>
          <p class="truncate text-[11px] opacity-70">{metric.sub}</p>
        </div>
      {/each}
    </div>
  </div>
</section>

<style>
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }

  .studio-lamp {
    position: absolute;
    inset: -30%;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(
      circle at 68% 36%,
      rgba(255, 212, 130, 0.36) 0%,
      rgba(245, 244, 240, 0.08) 44%,
      transparent 70%
    );
    transition: opacity 520ms ease;
    will-change: opacity;
  }

  .studio-lamp.is-lit {
    opacity: 0.95;
  }

  .hero-bracket {
    position: absolute;
    z-index: 5;
    width: 10px;
    height: 10px;
    pointer-events: none;
    border-color: rgba(158, 47, 44, 0.55);
  }
  .hb-tl {
    top: 10px;
    left: 10px;
    border-top: 1.5px solid;
    border-left: 1.5px solid;
  }
  .hb-tr {
    top: 10px;
    right: 10px;
    border-top: 1.5px solid;
    border-right: 1.5px solid;
  }
  .hb-bl {
    bottom: 10px;
    left: 10px;
    border-bottom: 1.5px solid;
    border-left: 1.5px solid;
  }
  .hb-br {
    right: 10px;
    bottom: 10px;
    border-bottom: 1.5px solid;
    border-right: 1.5px solid;
  }

  .marker-oval path {
    stroke-dasharray: 620;
    stroke-dashoffset: 620;
    transition: stroke-dashoffset 680ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .marker-oval.draw-loop path {
    stroke-dashoffset: 0;
  }

  .hero-flow {
    animation: heroDashFlow 18s linear infinite;
  }

  .hero-spin {
    transform-origin: 278px 62px;
    animation: heroOrbit 26s linear infinite;
  }

  @keyframes heroDashFlow {
    to {
      stroke-dashoffset: -160;
    }
  }

  @keyframes heroOrbit {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .studio-lamp,
    .marker-oval path,
    .hero-flow,
    .hero-spin {
      transition: none;
      transform: none;
      animation: none;
    }

    .marker-oval path {
      stroke-dashoffset: 0;
    }
  }
</style>
