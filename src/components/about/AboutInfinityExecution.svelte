<script lang="ts">
  import { onMount } from 'svelte';

  export interface CoreTeamMember {
    num: string;
    name: string;
    role: string;
    image: string;
    bio: string;
  }

  interface Props {
    members: CoreTeamMember[];
  }

  let { members }: Props = $props();

  let stageEl = $state<HTMLElement | null>(null);
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let scrollProgress = $state(0);
  let autoProgress = $state(0);
  let inView = $state(false);
  let reducedMotion = $state(false);
  let userScrubbing = $state(false);

  // Combined progress: auto-plays smoothly when visible, and responds to scroll depth
  const combinedProgress = $derived(
    reducedMotion
      ? 1
      : userScrubbing
        ? Math.max(autoProgress, scrollProgress)
        : Math.min(1, Math.max(autoProgress, scrollProgress)),
  );

  const isMacroZoom = $derived(combinedProgress >= 0.48);
  const macroFactor = $derived(
    combinedProgress <= 0.48
      ? 0
      : Math.min(1, (combinedProgress - 0.48) / 0.42),
  );

  function replaySequence() {
    autoProgress = 0;
    userScrubbing = false;
  }

  onMount(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = mq.matches;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            inView = true;
          }
        }
      },
      { threshold: 0.25 },
    );
    if (stageEl) io.observe(stageEl);

    const onScroll = () => {
      if (!stageEl || reducedMotion) return;
      const rect = stageEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const total = Math.max(1, rect.height + vh * 0.4);
      const passed = vh * 0.75 - rect.top;
      const next = Math.max(0, Math.min(1, passed / total));
      if (next > 0.05) {
        userScrubbing = true;
        scrollProgress = next;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    let rafId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!reducedMotion && inView && autoProgress < 1) {
        autoProgress = Math.min(1, autoProgress + dt / 6.2);
      }

      const canvas = canvasEl;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0 && (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr))) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }

        if (ctx && w > 0 && h > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          // Time-dilation slow motion during macro zoom
          const speed = reducedMotion ? 0 : 2.5 - macroFactor * 2.15;
          phase += dt * speed;

          const cx = w / 2;
          const cy = h / 2;
          const zoomScale = 1 + macroFactor * 1.45;
          const a = Math.min(w * 0.31, 215) * zoomScale;

          // Draw subtle luminous infinity path
          ctx.save();
          ctx.beginPath();
          const steps = 120;
          for (let i = 0; i <= steps; i += 1) {
            const t = (i / steps) * Math.PI * 2;
            const denom = 1 + Math.sin(t) * Math.sin(t);
            const px = cx + (a * Math.cos(t)) / denom;
            const py = cy + (a * Math.sin(t) * Math.cos(t)) / denom;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(221, 214, 254, ${0.22 + macroFactor * 0.22})`;
          ctx.lineWidth = 1.5 + macroFactor * 1.2;
          ctx.stroke();
          ctx.restore();

          // Draw 6 core particles with comet trails along the infinity curve
          const count = 6;
          for (let i = 0; i < count; i += 1) {
            const baseT = phase + (i / count) * Math.PI * 2;
            const trailLen = 14;
            for (let s = trailLen; s >= 0; s -= 1) {
              const t = baseT - s * (0.045 - macroFactor * 0.02);
              const denom = 1 + Math.sin(t) * Math.sin(t);
              const px = cx + (a * Math.cos(t)) / denom;
              const py = cy + (a * Math.sin(t) * Math.cos(t)) / denom;
              const alpha = ((trailLen - s) / trailLen) * (0.55 + macroFactor * 0.35);
              const radius = (s === 0 ? 5.5 : 2.2 + ((trailLen - s) / trailLen) * 2.5) * (1 + macroFactor * 0.65);

              ctx.beginPath();
              ctx.arc(px, py, radius, 0, Math.PI * 2);
              ctx.fillStyle =
                s === 0
                  ? `rgba(245, 244, 240, ${Math.min(1, alpha + 0.25)})`
                  : `rgba(196, 181, 253, ${alpha * 0.55})`;
              ctx.fill();
            }

            // Numbered label when macro-zoomed
            if (macroFactor > 0.35) {
              const denom = 1 + Math.sin(baseT) * Math.sin(baseT);
              const px = cx + (a * Math.cos(baseT)) / denom;
              const py = cy + (a * Math.sin(baseT) * Math.cos(baseT)) / denom;
              const labelAlpha = Math.min(1, (macroFactor - 0.35) / 0.4);
              ctx.save();
              ctx.font = '700 11px "Instrument Sans", system-ui, sans-serif';
              ctx.fillStyle = `rgba(245, 244, 240, ${labelAlpha})`;
              ctx.textAlign = 'center';
              ctx.fillText(members[i]?.num ?? `0${i + 1}`, px, py - 14);
              ctx.restore();
            }
          }
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  });
</script>

<div
  bind:this={stageEl}
  class="relative overflow-hidden rounded-[20px] border border-white/16 bg-[#240b52]/75 p-5 shadow-[0_18px_52px_rgba(14,4,36,0.5)] sm:p-8"
>
  <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
    <div>
      <p class="text-xs font-semibold text-violet-200/85">Phase 03 — Execution</p>
      <h3 class="mt-0.5 font-display text-xl font-bold tracking-tight text-[#f5f4f0] sm:text-2xl">
        {isMacroZoom ? 'Macro focus: six core trails in motion' : 'Vision orbiting into infinity'}
      </h3>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        onclick={replaySequence}
        class="inline-flex h-9 cursor-pointer items-center rounded-[9px] border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-[#f5f4f0] transition-colors hover:bg-white/20"
      >
        Replay sequence
      </button>
    </div>
  </div>

  <!-- Infinity Orbit & Macro Zoom Canvas Stage -->
  <div class="relative flex h-[280px] w-full items-center justify-center overflow-hidden rounded-[14px] border border-white/12 bg-[#1a073d]/70 sm:h-[340px]">
    <!-- Twin Ex-HOD & HOD circles inside the two loops of Infinity (recede softly on macro zoom) -->
    <div
      class="pointer-events-none relative z-[1] flex w-full max-w-[440px] items-center justify-between px-8 transition-all duration-700 sm:px-14"
      style={`transform: scale(${1 + macroFactor * 0.45}); opacity: ${Math.max(0.18, 1 - macroFactor * 0.82)};`}
    >
      <div class="flex flex-col items-center gap-1.5">
        <img
          src="/about/ex-hod.svg"
          alt="Ex-HOD portrait"
          class="h-20 w-20 rounded-full border-2 border-violet-200/70 object-cover shadow-[0_0_24px_rgba(167,139,250,0.4)] sm:h-24 sm:w-24"
        />
        <span class="text-[11px] font-semibold text-violet-100/90">Ex-HOD</span>
      </div>
      <div class="flex flex-col items-center gap-1.5">
        <img
          src="/about/hod.svg"
          alt="HOD portrait"
          class="h-20 w-20 rounded-full border-2 border-violet-200/70 object-cover shadow-[0_0_24px_rgba(167,139,250,0.4)] sm:h-24 sm:w-24"
        />
        <span class="text-[11px] font-semibold text-violet-100/90">HOD</span>
      </div>
    </div>

    <canvas
      bind:this={canvasEl}
      aria-label="Animated infinity loop zooming into six slow-motion trailing team nodes"
      class="pointer-events-none absolute inset-0 z-[2] h-full w-full"
    ></canvas>
  </div>

  <p class="mt-4 text-xs leading-relaxed text-violet-200/80">
    Scroll or let the sequence play: six orbits converge into an infinity loop around our founding leadership, then slow into a macro close-up revealing the six core builders executing today.
  </p>
</div>

<style>
  button:focus-visible {
    outline: 2px solid #ddd6fe;
    outline-offset: 2px;
  }
</style>
