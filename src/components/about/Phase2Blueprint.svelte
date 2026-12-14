<script lang="ts">
  import { onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';
  import { createHybridPhaseController } from '../../lib/about/hybridEngine';
  import { ABOUT_TIMELINE_CONFIG } from '../../lib/about/timeline.config';

  let sectionEl = $state<HTMLElement | null>(null);
  let mainPathEl = $state<SVGPathElement | null>(null);
  let detailPathEl = $state<SVGPathElement | null>(null);
  let progress = $state(0);

  let mainLen = $state(920);
  let detailLen = $state(620);
  let pencilX = $state(80);
  let pencilY = $state(240);

  onMount(() => {
    if (mainPathEl) mainLen = Math.max(1, mainPathEl.getTotalLength());
    if (detailPathEl) detailLen = Math.max(1, detailPathEl.getTotalLength());

    if (!sectionEl) return;
    return createHybridPhaseController({
      element: sectionEl,
      durationMs: ABOUT_TIMELINE_CONFIG.phase2DurationMs,
      onProgress: (p) => {
        progress = p;
        if (mainPathEl) {
          const drawP = Math.min(1, Math.max(0, (p - 0.1) / 0.65));
          const pt = mainPathEl.getPointAtLength(drawP * mainLen);
          pencilX = pt.x;
          pencilY = pt.y;
        }
      },
    });
  });

  const gridOpacity = $derived(Math.min(1, progress * 3.5));
  const outlineProgress = $derived(Math.min(1, Math.max(0, (progress - 0.1) / 0.45)));
  const detailProgress = $derived(Math.min(1, Math.max(0, (progress - 0.35) / 0.45)));
  const labelOpacity = $derived(Math.min(1, Math.max(0, (progress - 0.68) / 0.22)));
</script>

<section
  bind:this={sectionEl}
  aria-label={ABOUT_CONFIG.phases.blueprint.chip}
  class="relative overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-white p-6 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:p-10"
>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <span class="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[#f5f4f0] px-3.5 py-1 text-xs font-semibold text-[#161513]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#0b4cff]" aria-hidden="true"></span>
      {ABOUT_CONFIG.phases.blueprint.chip}
    </span>
    <span class="font-mono text-xs text-[#5c5850]">
      {Math.round(progress * 100)}%
    </span>
  </div>

  <div class="grid items-center gap-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
    <!-- Left: HOD Circular Portrait with Precision Crosshair Calibration -->
    <div class="flex flex-col items-center text-center">
      <div class="relative flex h-52 w-52 items-center justify-center rounded-full border border-[var(--color-border)] bg-[#f5f4f0] p-3 shadow-[0_12px_36px_rgba(22,21,19,0.08)] sm:h-60 sm:w-60">
        <svg
          viewBox="0 0 240 240"
          aria-hidden="true"
          class="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
        >
          <circle
            cx="120"
            cy="120"
            r="114"
            fill="none"
            stroke="#161513"
            stroke-opacity="0.22"
            stroke-width="1"
          />
          <path d="M120 0 V14 M120 226 V240 M0 120 H14 M226 120 H240" stroke="#0b4cff" stroke-width="1.6" />
        </svg>

        <img
          src={ABOUT_CONFIG.hod.photo}
          alt={ABOUT_CONFIG.hod.name}
          width="220"
          height="220"
          loading="lazy"
          decoding="async"
          class="relative h-full w-full rounded-full border border-[var(--color-border)] object-cover"
        />
      </div>

      <h3 class="mt-5 font-display text-xl font-bold tracking-[-0.02em] text-[#161513]">
        {ABOUT_CONFIG.hod.name}
      </h3>
      <p class="mt-1 text-xs font-medium text-[#5c5850]">
        {ABOUT_CONFIG.hod.title}
      </p>
    </div>

    <!-- Right: Self-Drawing White Drafting Blueprint & Moving Stylus -->
    <div class="space-y-4">
      <h2 class="font-display text-2xl font-bold tracking-[-0.025em] text-[#161513] sm:text-3xl" style="text-wrap:balance;">
        {ABOUT_CONFIG.phases.blueprint.title}
      </h2>
      <p class="text-sm leading-relaxed text-[#5c5850]" style="text-wrap:pretty;">
        {ABOUT_CONFIG.phases.blueprint.subtitle}
      </p>

      <div class="relative overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[#fbfaf7] p-3">
        <svg
          viewBox="0 0 640 360"
          class="h-auto w-full"
          role="img"
          aria-label="Self-drawing technical blueprint schematic with animated drafting pencil"
        >
          <!-- Drafting Sheet Surface -->
          <rect x="20" y="20" width="600" height="320" rx="10" fill="#ffffff" stroke="#161513" stroke-opacity="0.12" />
          <g style={`opacity:${gridOpacity.toFixed(2)}`}>
            <line x1="20" y1="90" x2="620" y2="90" stroke="#0b4cff" stroke-opacity="0.09" />
            <line x1="20" y1="180" x2="620" y2="180" stroke="#0b4cff" stroke-opacity="0.09" />
            <line x1="20" y1="270" x2="620" y2="270" stroke="#0b4cff" stroke-opacity="0.09" />
            <line x1="160" y1="20" x2="160" y2="340" stroke="#0b4cff" stroke-opacity="0.09" />
            <line x1="320" y1="20" x2="320" y2="340" stroke="#0b4cff" stroke-opacity="0.09" />
            <line x1="480" y1="20" x2="480" y2="340" stroke="#0b4cff" stroke-opacity="0.09" />
          </g>

          <!-- Self-drawing Main Blueprint Structural Outline -->
          <path
            bind:this={mainPathEl}
            d="M84 252 L84 128 L230 82 L414 82 L552 128 L552 252 Z M162 252 L162 152 L478 152 L478 252"
            fill="none"
            stroke="#0b4cff"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-dasharray={mainLen}
            stroke-dashoffset={mainLen * (1 - outlineProgress)}
          />

          <!-- Compass Arcs, Section Marks, & Dimension Arrows -->
          <path
            bind:this={detailPathEl}
            d="M230 82 A92 92 0 0 1 414 82 M100 282 H536 M100 274 V290 M536 274 V290 M250 186 H390 M250 214 H352"
            fill="none"
            stroke="#161513"
            stroke-opacity="0.72"
            stroke-width="1.6"
            stroke-dasharray={detailLen}
            stroke-dashoffset={detailLen * (1 - detailProgress)}
          />

          <!-- Blueprint Labels -->
          <g style={`opacity:${labelOpacity.toFixed(2)}`} fill="#161513" font-size="11" font-family="monospace">
            <text x="108" y="298">SPAN 452mm · SEC A-A</text>
            <text x="278" y="68" fill="#0b4cff">COMPASS ARC</text>
            <text x="260" y="206">WORKFLOWS + MENTORSHIP</text>
          </g>

          <!-- Animated Drafting Pencil / Stylus -->
          <g transform={`translate(${pencilX.toFixed(1)}, ${pencilY.toFixed(1)}) rotate(-32)`}>
            <polygon points="0,0 10,-5 10,5" fill="#9e2f2c" />
            <rect x="10" y="-5" width="44" height="10" rx="2" fill="#161513" />
            <rect x="54" y="-5" width="8" height="10" rx="1" fill="#0b4cff" />
          </g>
        </svg>
      </div>
    </div>
  </div>
</section>
