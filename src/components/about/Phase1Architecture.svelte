<script lang="ts">
  import { onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';
  import { createHybridPhaseController } from '../../lib/about/hybridEngine';
  import { ABOUT_TIMELINE_CONFIG } from '../../lib/about/timeline.config';

  let sectionEl = $state<HTMLElement | null>(null);
  let progress = $state(0);
  let pointerX = $state(0);
  let pointerY = $state(0);

  onMount(() => {
    if (!sectionEl) return;
    return createHybridPhaseController({
      element: sectionEl,
      durationMs: ABOUT_TIMELINE_CONFIG.phase1DurationMs,
      onProgress: (p) => {
        progress = p;
      },
    });
  });

  function handlePointerMove(ev: PointerEvent) {
    if (!sectionEl) return;
    const r = sectionEl.getBoundingClientRect();
    pointerX = ((ev.clientX - r.left) / Math.max(1, r.width) - 0.5) * 14;
    pointerY = ((ev.clientY - r.top) / Math.max(1, r.height) - 0.5) * 10;
  }

  function layerShift(index: number, dirX: number, dirY: number): string {
    const enter = Math.max(0, 1 - Math.min(1, progress * 1.45 - index * 0.08));
    const tx = dirX * enter * 32 + pointerX * (index + 1) * 0.16;
    const ty = dirY * enter * 24 + pointerY * (index + 1) * 0.14;
    return `transform: translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0); opacity: ${(1 - enter * 0.85).toFixed(2)};`;
  }
</script>

<section
  bind:this={sectionEl}
  onpointermove={handlePointerMove}
  aria-label={ABOUT_CONFIG.phases.architecture.chip}
  class="relative overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-white p-6 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:p-10"
>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <span class="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[#f5f4f0] px-3.5 py-1 text-xs font-semibold text-[#161513]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#0b4cff]" aria-hidden="true"></span>
      {ABOUT_CONFIG.phases.architecture.chip}
    </span>
    <span class="font-mono text-xs text-[#5c5850]">
      {Math.round(progress * 100)}%
    </span>
  </div>

  <div class="grid items-center gap-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
    <!-- Left: Ex-HOD Circular Portrait with Rotating Architectural Calibration Ring -->
    <div class="flex flex-col items-center text-center">
      <div
        class="relative flex h-52 w-52 items-center justify-center rounded-full border border-[var(--color-border)] bg-[#f5f4f0] p-3 shadow-[0_12px_36px_rgba(22,21,19,0.08)] transition-transform duration-300 sm:h-60 sm:w-60"
        style={`transform: scale(${(0.92 + Math.min(1, progress * 1.4) * 0.08).toFixed(3)})`}
      >
        <svg
          viewBox="0 0 240 240"
          aria-hidden="true"
          class="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
          style={`transform: rotate(${(progress * 90).toFixed(1)}deg)`}
        >
          <circle
            cx="120"
            cy="120"
            r="114"
            fill="none"
            stroke="#0b4cff"
            stroke-opacity="0.35"
            stroke-width="1.25"
            stroke-dasharray="10 14"
          />
          <circle cx="120" cy="6" r="3" fill="#0b4cff" />
          <circle cx="234" cy="120" r="2.5" fill="#9e2f2c" />
        </svg>

        <img
          src={ABOUT_CONFIG.exHod.photo}
          alt={ABOUT_CONFIG.exHod.name}
          width="220"
          height="220"
          loading="lazy"
          decoding="async"
          class="relative h-full w-full rounded-full border border-[var(--color-border)] object-cover"
        />
      </div>

      <h3 class="mt-5 font-display text-xl font-bold tracking-[-0.02em] text-[#161513]">
        {ABOUT_CONFIG.exHod.name}
      </h3>
      <p class="mt-1 text-xs font-medium text-[#5c5850]">
        {ABOUT_CONFIG.exHod.title}
      </p>
    </div>

    <!-- Right: Light-Mode Layered Architectural Colonnade Motion Graphic -->
    <div class="space-y-4">
      <h2 class="font-display text-2xl font-bold tracking-[-0.025em] text-[#161513] sm:text-3xl" style="text-wrap:balance;">
        {ABOUT_CONFIG.phases.architecture.title}
      </h2>
      <p class="text-sm leading-relaxed text-[#5c5850]" style="text-wrap:pretty;">
        {ABOUT_CONFIG.phases.architecture.subtitle}
      </p>

      <div class="relative overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[#fbfaf7] p-3">
        <svg
          viewBox="0 0 640 360"
          class="h-auto w-full"
          role="img"
          aria-label="Layered architectural colonnade with community silhouettes gathering inside"
        >
          <defs>
            <filter id="paperDepthLight" x="-10%" y="-10%" width="120%" height="125%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#161513" flood-opacity="0.08" />
            </filter>
          </defs>

          <!-- Layer 1: Crisp architectural sky & geometric sun/compass disk -->
          <g style={layerShift(0, 0, -1)}>
            <rect width="640" height="360" fill="#ffffff" />
            <line x1="0" y1="90" x2="640" y2="90" stroke="#161513" stroke-opacity="0.06" stroke-width="1" />
            <line x1="0" y1="180" x2="640" y2="180" stroke="#161513" stroke-opacity="0.06" stroke-width="1" />
            <circle cx="525" cy="76" r="34" fill="#f5f4f0" stroke="#0b4cff" stroke-opacity="0.28" stroke-width="1.5" />
            <circle cx="525" cy="76" r="18" fill="none" stroke="#161513" stroke-opacity="0.16" stroke-dasharray="4 4" />
          </g>

          <!-- Layer 2: Distant stone horizon -->
          <g style={layerShift(1, -1, 0)} filter="url(#paperDepthLight)">
            <path d="M0 245 L90 222 L175 238 L270 212 L370 232 L465 216 L565 234 L640 218 L640 360 L0 360 Z" fill="#f5f4f0" stroke="#161513" stroke-opacity="0.08" />
          </g>

          <!-- Layer 3: Outer colonnade piers -->
          <g style={layerShift(2, 1, 0)} filter="url(#paperDepthLight)">
            <rect x="64" y="128" width="54" height="190" rx="4" fill="#ebe8e0" stroke="#161513" stroke-opacity="0.14" />
            <rect x="522" y="128" width="54" height="190" rx="4" fill="#ebe8e0" stroke="#161513" stroke-opacity="0.14" />
            <rect x="148" y="106" width="60" height="212" rx="4" fill="#f5f4f0" stroke="#161513" stroke-opacity="0.18" />
            <rect x="432" y="106" width="60" height="212" rx="4" fill="#f5f4f0" stroke="#161513" stroke-opacity="0.18" />
          </g>

          <!-- Layer 4: Grand Central Cobalt-Framed Arch -->
          <g style={layerShift(3, 0, 1)} filter="url(#paperDepthLight)">
            <path
              d="M224 316 V152 A96 96 0 0 1 416 152 V316 H368 V178 A48 48 0 0 0 272 178 V316 Z"
              fill="#ffffff"
              stroke="#0b4cff"
              stroke-width="2"
            />
            <path
              d="M244 316 V162 A76 76 0 0 1 396 162 V316"
              fill="none"
              stroke="#161513"
              stroke-opacity="0.18"
              stroke-dasharray="6 6"
            />
          </g>

          <!-- Layer 5: Architectural lanterns & plumb lines -->
          <g style={layerShift(4, -0.5, -1)}>
            <line x1="178" y1="106" x2="178" y2="152" stroke="#161513" stroke-opacity="0.4" stroke-width="1.4" />
            <circle cx="178" cy="156" r="5.5" fill="#9e2f2c" />
            <line x1="462" y1="106" x2="462" y2="152" stroke="#161513" stroke-opacity="0.4" stroke-width="1.4" />
            <circle cx="462" cy="156" r="5.5" fill="#9e2f2c" />
            <line x1="320" y1="56" x2="320" y2="122" stroke="#0b4cff" stroke-width="1.6" />
            <circle cx="320" cy="128" r="7" fill="#0b4cff" />
          </g>

          <!-- Layer 6: Stepped courtyard -->
          <g style={layerShift(5, 0, 1)} filter="url(#paperDepthLight)">
            <rect x="34" y="294" width="572" height="22" rx="4" fill="#ebe8e0" stroke="#161513" stroke-opacity="0.14" />
            <rect x="0" y="316" width="640" height="44" fill="#161513" />
          </g>

          <!-- Layer 7: Community member silhouettes gathering inside & around the arch -->
          <g style={layerShift(6, 0.5, 0)} fill="#161513">
            <circle cx="292" cy="264" r="6" />
            <path d="M284 294 C284 277 300 277 300 294 Z" />
            <circle cx="320" cy="256" r="6.5" fill="#0b4cff" />
            <path d="M311 294 C311 273 329 273 329 294 Z" fill="#0b4cff" />
            <circle cx="348" cy="265" r="6" />
            <path d="M340 294 C340 277 356 277 356 294 Z" />
            <circle cx="184" cy="276" r="5" />
            <path d="M177 294 C177 281 191 281 191 294 Z" />
            <circle cx="456" cy="276" r="5" />
            <path d="M449 294 C449 281 463 281 463 294 Z" />
          </g>
        </svg>
      </div>
    </div>
  </div>
</section>
