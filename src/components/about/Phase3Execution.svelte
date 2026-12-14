<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';
  import { createHybridPhaseController, hybridControl } from '../../lib/about/hybridEngine';
  import { ABOUT_TIMELINE_CONFIG } from '../../lib/about/timeline.config';

  let sectionEl = $state<HTMLElement | null>(null);
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let progress = $state(0);
  let hoveredMemberId = $state<number | null>(null);
  let activeAutoMemberId = $state<number | null>(null);

  let rafId = 0;
  let simTime = 0;
  let lastNow = 0;

  function easeInOutExpo(x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
  }

  function lemniscatePoint(t: number, a: number): { x: number; y: number } {
    const s = Math.sin(t);
    const c = Math.cos(t);
    const denom = 1 + s * s;
    return {
      x: (a * c) / denom,
      y: (a * s * c) / denom,
    };
  }

  const particleCount =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? ABOUT_TIMELINE_CONFIG.particleCountMobile
      : ABOUT_TIMELINE_CONFIG.particleCountDesktop;

  const pTheta = new Float32Array(particleCount);
  const pSpeed = new Float32Array(particleCount);
  const pJitter = new Float32Array(particleCount);
  const pColorIdx = new Uint8Array(particleCount);

  for (let i = 0; i < particleCount; i += 1) {
    pTheta[i] = (i / particleCount) * Math.PI * 2;
    pSpeed[i] = 0.8 + (i % 7) * 0.14;
    pJitter[i] = ((i % 19) - 9) * 2.4;
    pColorIdx[i] = i % 3;
  }

  const palette = ['#0b4cff', '#161513', '#9e2f2c'];

  const macroZoomFactor = $derived.by(() => {
    const start = ABOUT_TIMELINE_CONFIG.macroZoomStart;
    const end = ABOUT_TIMELINE_CONFIG.macroZoomEnd;
    if (progress <= start) return 1;
    if (progress >= end) return ABOUT_TIMELINE_CONFIG.macroZoomTarget;
    const t = easeInOutExpo((progress - start) / (end - start));
    return 1 + (ABOUT_TIMELINE_CONFIG.macroZoomTarget - 1) * t;
  });

  const timeScale = $derived(
    progress >= ABOUT_TIMELINE_CONFIG.macroZoomStart
      ? ABOUT_TIMELINE_CONFIG.macroSlowTimeScale
      : 1,
  );

  const memberStageVisible = $derived(progress >= ABOUT_TIMELINE_CONFIG.macroZoomStart + 0.08);

  onMount(() => {
    if (!sectionEl) return;
    const stopHybrid = createHybridPhaseController({
      element: sectionEl,
      durationMs: ABOUT_TIMELINE_CONFIG.phase3DurationMs,
      onProgress: (p) => {
        progress = p;
        if (p >= ABOUT_TIMELINE_CONFIG.macroZoomStart + 0.1) {
          const idx = Math.floor(((p - 0.56) / 0.44) * 6);
          activeAutoMemberId = Math.min(6, Math.max(1, idx + 1));
        } else {
          activeAutoMemberId = null;
        }
      },
    });

    const drawFrame = (now: number) => {
      if (!lastNow) lastNow = now;
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;

      if (!document.hidden && !$hybridControl.paused) {
        simTime += dt * timeScale;
      }

      if (canvasEl) {
        const ctx = canvasEl.getContext('2d');
        if (ctx) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const rect = canvasEl.getBoundingClientRect();
          const w = Math.max(300, Math.round(rect.width));
          const h = Math.max(280, Math.round(rect.height));
          if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
            canvasEl.width = Math.round(w * dpr);
            canvasEl.height = Math.round(h * dpr);
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);

          // Subtle architectural reference crosshair
          ctx.strokeStyle = 'rgba(22, 21, 19, 0.06)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h * 0.5);
          ctx.lineTo(w, h * 0.5);
          ctx.moveTo(w * 0.5, 0);
          ctx.lineTo(w * 0.5, h);
          ctx.stroke();

          const a = Math.min(w * 0.36, 265);
          const zoom = 1 + (macroZoomFactor - 1) * 0.16;
          const focusPt = lemniscatePoint(0.55, a);
          const zoomBlend = Math.min(1, (macroZoomFactor - 1) / (ABOUT_TIMELINE_CONFIG.macroZoomTarget - 1));
          const cx = w * 0.5 - focusPt.x * zoomBlend * 0.48;
          const cy = h * 0.5 - focusPt.y * zoomBlend * 0.48;

          const mergeFactor = Math.min(1, Math.max(0, (progress - 0.25) / 0.22));
          const jitterAmp = 1 - mergeFactor * 0.94;

          // Subtle infinity guide track
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(zoom, zoom);
          ctx.beginPath();
          for (let s = 0; s <= 120; s += 1) {
            const pt = lemniscatePoint((s / 120) * Math.PI * 2, a);
            if (s === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(11, 76, 255, ${(0.08 + mergeFactor * 0.14).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Particles orbiting along lemniscate
          for (let i = 0; i < particleCount; i += 1) {
            const t = pTheta[i] + simTime * pSpeed[i] * 1.15;
            const pt = lemniscatePoint(t, a);
            const jx = Math.cos(t * 2.1 + i) * pJitter[i] * jitterAmp;
            const jy = Math.sin(t * 1.7 + i) * pJitter[i] * jitterAmp;
            ctx.fillStyle = palette[pColorIdx[i]];
            ctx.globalAlpha = 0.65 + (i % 5) * 0.06;
            ctx.beginPath();
            ctx.arc(pt.x + jx, pt.y + jy, mergeFactor > 0.7 ? 1.55 : 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // 6 Core Member Comet Trail Nodes during macro slow-mo
          if (memberStageVisible) {
            for (let m = 0; m < 6; m += 1) {
              const baseT = simTime * 0.55 + (m / 6) * Math.PI * 2;
              for (let k = 8; k >= 1; k -= 1) {
                const trailPt = lemniscatePoint(baseT - k * 0.045, a);
                ctx.fillStyle = `rgba(11, 76, 255, ${(0.05 * (9 - k)).toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(trailPt.x, trailPt.y, 4.4 - k * 0.35, 0, Math.PI * 2);
                ctx.fill();
              }
              const head = lemniscatePoint(baseT, a);
              ctx.fillStyle = '#0b4cff';
              ctx.beginPath();
              ctx.arc(head.x, head.y, 13, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.8;
              ctx.stroke();

              ctx.fillStyle = '#ffffff';
              ctx.font = '700 10px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(m + 1), head.x, head.y + 0.5);
            }
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      stopHybrid();
      if (rafId) cancelAnimationFrame(rafId);
    };
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
  });
</script>

<section
  bind:this={sectionEl}
  aria-label={ABOUT_CONFIG.phases.execution.chip}
  class="relative overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-white p-6 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:p-10"
>
  <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
    <span class="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[#f5f4f0] px-3.5 py-1 text-xs font-semibold text-[#161513]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#0b4cff]" aria-hidden="true"></span>
      {ABOUT_CONFIG.phases.execution.chip}
    </span>
    <span class="font-mono text-xs text-[#5c5850]">
      {Math.round(progress * 100)}% · {timeScale === 1 ? '1.0x orbit' : '0.15x macro'}
    </span>
  </div>

  <h2 class="font-display text-2xl font-bold tracking-[-0.025em] text-[#161513] sm:text-3xl">
    {ABOUT_CONFIG.phases.execution.title}
  </h2>

  <!-- Execution Motion Stage -->
  <div class="relative mt-6 overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-white">
    <canvas
      bind:this={canvasEl}
      class="block h-[340px] w-full sm:h-[420px]"
      aria-label="Particle infinity orbit transitioning into macro slow motion for the six core members"
    ></canvas>

    <!-- Anchored Ex-HOD & HOD Circle Overlay -->
    <div
      class="pointer-events-none absolute inset-0 flex items-center justify-center gap-10 transition-opacity duration-500 sm:gap-20"
      style={`opacity: ${memberStageVisible ? '0.2' : '1'}`}
    >
      <div class="flex flex-col items-center">
        <img
          src={ABOUT_CONFIG.exHod.photo}
          alt={ABOUT_CONFIG.exHod.name}
          width="88"
          height="88"
          loading="lazy"
          decoding="async"
          class="h-20 w-20 rounded-full border-2 border-[#0b4cff] bg-white object-cover shadow-[0_8px_24px_rgba(22,21,19,0.12)] sm:h-24 sm:w-24"
        />
        <span class="mt-2 text-xs font-semibold text-[#161513]">Ex-HOD</span>
      </div>
      <div class="flex flex-col items-center">
        <img
          src={ABOUT_CONFIG.hod.photo}
          alt={ABOUT_CONFIG.hod.name}
          width="88"
          height="88"
          loading="lazy"
          decoding="async"
          class="h-20 w-20 rounded-full border-2 border-[#161513] bg-white object-cover shadow-[0_8px_24px_rgba(22,21,19,0.12)] sm:h-24 sm:w-24"
        />
        <span class="mt-2 text-xs font-semibold text-[#161513]">HOD</span>
      </div>
    </div>

    <!-- 6 Core Member Numbered Interactive Badges -->
    {#if memberStageVisible}
      <div class="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        {#each ABOUT_CONFIG.members as member (member.id)}
          {@const highlighted = hoveredMemberId === member.id || activeAutoMemberId === member.id}
          <button
            type="button"
            onmouseenter={() => (hoveredMemberId = member.id)}
            onmouseleave={() => (hoveredMemberId = null)}
            onfocus={() => (hoveredMemberId = member.id)}
            onblur={() => (hoveredMemberId = null)}
            class={[
              'flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff]',
              highlighted
                ? 'border-[#0b4cff] bg-[#0b4cff] text-white shadow-[0_6px_18px_rgba(11,76,255,0.22)]'
                : 'border-[var(--color-border-strong)] bg-white/95 text-[#161513] hover:border-[#0b4cff]',
            ].join(' ')}
          >
            <img
              src={member.photo}
              alt={member.name}
              width="22"
              height="22"
              class="h-5 w-5 rounded-full object-cover"
            />
            <span class="font-mono font-bold">{member.id}</span>
            <span class="font-medium">{member.name}</span>
            <span class="opacity-80">· {member.role}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <p class="mt-4 text-sm leading-relaxed text-[#5c5850]">
    {ABOUT_CONFIG.phases.execution.subtitle}
  </p>
</section>
