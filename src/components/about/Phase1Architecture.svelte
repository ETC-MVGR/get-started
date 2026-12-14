<script lang="ts">
  import { onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';
  import { createHybridPhaseController } from '../../lib/about/hybridEngine';
  import { ABOUT_TIMELINE_CONFIG } from '../../lib/about/timeline.config';
  import AboutArchitectureArt from './AboutArchitectureArt.svelte';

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
          class="relative h-full w-full rounded-full border border-[var(--color-border)] bg-white object-cover object-top"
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

      <AboutArchitectureArt active={progress > 0.05} />
    </div>
  </div>
</section>
