<script lang="ts">
  import { onMount } from 'svelte';
  import {
    SingularityHeroScene,
    type SingularityUiState,
  } from './SingularityHeroScene';
  import { getSupabaseClient } from '../../lib/supabase/client';
  import { getSmoothScroll } from '../../lib/motion/smoothScroll';

  let trackEl = $state<HTMLElement | null>(null);
  let canvasHost = $state<HTMLDivElement | null>(null);
  let scene: SingularityHeroScene | null = null;

  let reducedMotion = $state(false);
  let webglFailed = $state(false);
  let isAuthenticated = $state(false);
  let viewportW = $state(1280);
  let viewportH = $state(800);
  let headerTargetRect = $state<{ cx: number; cy: number; size: number } | null>(null);
  let autoPlaying = $state(false);

  let ui = $state<SingularityUiState>({
    ready: false,
    scrollProgress: 0,
    blastFlash: 0,
    logoScale: 0.25,
    logoSpinDeg: 0,
    logoTiltXDeg: 0,
    logoTiltYDeg: 0,
    logoSheenPct: -65,
    logoOpacity: 0,
    shockwave: 0,
    dockProgress: 0,
    docked: false,
  });

  interface SnapBeat {
    id: string;
    label: string;
    progress: number;
  }

  const SNAP_BEATS: readonly SnapBeat[] = [
    { id: 'approach', label: 'Approach', progress: 0.0 },
    { id: 'touch', label: 'Singularity Touch', progress: 0.43 },
    { id: 'cubes', label: 'ETC Ignition', progress: 0.605 },
    { id: 'cobalt', label: 'Plan & Grow', progress: 0.735 },
    { id: 'craft', label: 'Structure', progress: 0.88 },
    { id: 'home', label: 'Workspace', progress: 1.0 },
  ];

  let redirectTimer: number | null = null;
  let skipScrollRaf: number | null = null;
  let postTouchTimer: number | null = null;
  let autoPlayRaf: number | null = null;
  let redirectTriggered = false;
  let dockedEventDispatched = false;
  let hasTriggeredPostTouchPlay = false;
  let postTouchCancelled = false;
  let rafScrollPending = false;
  let isProgrammaticScroll = false;
  let prevScrollProgress = 0;
  let lastAutoPlayStartMs = 0;

  let cachedTrackTop = 0;
  let cachedTrackScrollable = 1;
  let cachedHeaderEl: HTMLElement | null = null;
  let lastHeaderOpacity = '';
  let lastHeaderPe = '';

  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
  const smoothstep = (t: number): number => {
    const c = clamp01(t);
    return c * c * (3 - 2 * c);
  };
  const easeInOutCubic = (t: number): number =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function syncHeaderState(dockProgress: number, docked: boolean) {
    const header = cachedHeaderEl ?? document.querySelector<HTMLElement>('[data-hero-header]');
    if (!header) return;
    cachedHeaderEl = header;

    let nextOpacity = '0';
    let nextPe = 'none';
    if (isAuthenticated) {
      if (reducedMotion || docked || dockProgress >= 0.99) {
        nextOpacity = '1';
        nextPe = 'auto';
      } else {
        const fade = smoothstep((dockProgress - 0.15) / 0.85);
        nextOpacity = fade.toFixed(3);
        nextPe = fade > 0.55 ? 'auto' : 'none';
      }
    }

    if (nextOpacity !== lastHeaderOpacity) {
      lastHeaderOpacity = nextOpacity;
      header.style.opacity = nextOpacity;
    }
    if (nextPe !== lastHeaderPe) {
      lastHeaderPe = nextPe;
      header.style.pointerEvents = nextPe;
    }
  }

  function measureTrackLayout() {
    if (!trackEl) return;
    const rect = trackEl.getBoundingClientRect();
    cachedTrackScrollable = Math.max(1, rect.height - window.innerHeight);
    cachedTrackTop = rect.top + window.scrollY;
  }

  function measureHeaderTarget() {
    const target = document.querySelector<HTMLElement>('[data-etc-logo-target]');
    if (!target) {
      headerTargetRect = null;
      return;
    }
    const r = target.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      headerTargetRect = {
        cx: r.left + r.width * 0.5,
        cy: r.top + r.height * 0.5,
        size: r.width,
      };
    }
  }

  function getTrackMetrics(): { top: number; scrollable: number; progress: number } {
    if (!trackEl) return { top: 0, scrollable: 1, progress: 0 };
    return {
      top: cachedTrackTop,
      scrollable: cachedTrackScrollable,
      progress: clamp01((window.scrollY - cachedTrackTop) / cachedTrackScrollable),
    };
  }

  function cancelAutoPlay() {
    postTouchCancelled = true;
    autoPlaying = false;
    if (postTouchTimer !== null) {
      clearTimeout(postTouchTimer);
      postTouchTimer = null;
    }
    if (autoPlayRaf !== null) {
      cancelAnimationFrame(autoPlayRaf);
      autoPlayRaf = null;
    }
  }

  function cancelSkipScroll() {
    if (skipScrollRaf !== null) {
      cancelAnimationFrame(skipScrollRaf);
      skipScrollRaf = null;
    }
    isProgrammaticScroll = false;
  }

  function animateScrollTo(targetY: number, durationMs = 460) {
    cancelSkipScroll();
    const lenis = getSmoothScroll();
    if (lenis) {
      lenis.scrollTo(targetY, { duration: Math.max(0.45, durationMs / 1000) });
      return;
    }
    const startY = window.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 2) return;

    isProgrammaticScroll = true;
    const startTime = performance.now();

    const step = (now: number) => {
      if (!isProgrammaticScroll) return;
      const elapsed = now - startTime;
      const t = clamp01(elapsed / durationMs);
      const easeOut = 1 - Math.pow(1 - t, 4);
      window.scrollTo({ top: startY + delta * easeOut, behavior: 'instant' as ScrollBehavior });

      if (t < 1) {
        skipScrollRaf = requestAnimationFrame(step);
      } else {
        skipScrollRaf = null;
        isProgrammaticScroll = false;
      }
    };

    skipScrollRaf = requestAnimationFrame(step);
  }

  function jumpToProgress(targetProgress: number) {
    if (!isAuthenticated && targetProgress >= 0.99) {
      window.location.assign('/login');
      return;
    }
    cancelAutoPlay();
    const { top, scrollable } = getTrackMetrics();
    const targetY = Math.round(top + clamp01(targetProgress) * scrollable);
    animateScrollTo(targetY, 750);
  }

  const activeBeatIndex = $derived.by(() => {
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < SNAP_BEATS.length; i++) {
      const d = Math.abs(ui.scrollProgress - SNAP_BEATS[i].progress);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    return closestIdx;
  });

  /**
   * Auto-play triggers when fingers converge into Touch (p >= 0.425).
   * A short inertial grace window prevents lingering trackpad momentum
   * from cancelling the choreographed beats before they begin.
   */
  function startPostTouchAutoPlay(fromProgress: number) {
    if (hasTriggeredPostTouchPlay || postTouchCancelled || reducedMotion) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autoplay') === '0') return;

    hasTriggeredPostTouchPlay = true;
    autoPlaying = true;
    lastAutoPlayStartMs = performance.now();
    cancelSkipScroll();

    const { top, scrollable } = getTrackMetrics();
    const touchTarget = Math.max(fromProgress, 0.43);
    const setImmediateScroll = (targetY: number) => {
      const lenis = getSmoothScroll();
      if (lenis) {
        lenis.scrollTo(targetY, { immediate: true });
      } else {
        window.scrollTo({
          top: targetY,
          behavior: 'instant' as ScrollBehavior,
        });
      }
    };
    if (fromProgress < 0.43) {
      setImmediateScroll(top + 0.43 * scrollable);
    }

    postTouchTimer = window.setTimeout(() => {
      postTouchTimer = null;
      if (postTouchCancelled) {
        autoPlaying = false;
        return;
      }

      isProgrammaticScroll = true;
      const startTime = performance.now();
      const startP = clamp01(touchTarget);
      const totalMs = 7400;

      // Keyframe timeline weights pacing through Ignition, Cobalt, and Structure beats
      const keyframes = [
        { t: 0.0, p: startP },
        { t: 0.28, p: Math.max(startP, 0.605) },
        { t: 0.56, p: Math.max(startP, 0.735) },
        { t: 0.82, p: Math.max(startP, 0.88) },
        { t: 1.0, p: 1.0 },
      ];

      const sampleKeyframes = (u: number): number => {
        for (let i = 1; i < keyframes.length; i++) {
          const prev = keyframes[i - 1];
          const curr = keyframes[i];
          if (u <= curr.t) {
            const local = clamp01((u - prev.t) / Math.max(0.0001, curr.t - prev.t));
            return lerp(prev.p, curr.p, easeInOutCubic(local));
          }
        }
        return 1.0;
      };

      const step = (now: number) => {
        if (postTouchCancelled) {
          isProgrammaticScroll = false;
          autoPlaying = false;
          return;
        }
        const elapsed = now - startTime;
        const u = clamp01(elapsed / totalMs);
        const progress = sampleKeyframes(u);

        const m = getTrackMetrics();
        setImmediateScroll(m.top + progress * m.scrollable);

        if (u < 1) {
          autoPlayRaf = requestAnimationFrame(step);
        } else {
          autoPlayRaf = null;
          autoPlaying = false;
          isProgrammaticScroll = false;
        }
      };

      autoPlayRaf = requestAnimationFrame(step);
    }, 240);
  }

  function computeScrollProgress(): number {
    return getTrackMetrics().progress;
  }

  function applyScrollNow() {
    rafScrollPending = false;
    const { progress: p } = getTrackMetrics();
    scene?.setScrollProgress(p);

    // Trigger post-touch autoplay once upon crossing into physical contact downward
    if (
      !isProgrammaticScroll &&
      !hasTriggeredPostTouchPlay &&
      !postTouchCancelled &&
      p >= 0.42 &&
      prevScrollProgress < 0.62 &&
      p < 0.76 &&
      p >= prevScrollProgress
    ) {
      startPostTouchAutoPlay(p);
    }
    prevScrollProgress = p;
  }

  function scheduleScrollUpdate() {
    if (rafScrollPending) return;
    rafScrollPending = true;
    requestAnimationFrame(applyScrollNow);
  }

  function handlePointerMove(e: PointerEvent) {
    if (reducedMotion || !scene) return;
    const nx = (e.clientX / Math.max(1, viewportW)) * 2 - 1;
    const ny = -((e.clientY / Math.max(1, viewportH)) * 2 - 1);
    scene.setPointer(nx, ny);
  }

  function handleStateUpdate(next: SingularityUiState) {
    const changed =
      ui.ready !== next.ready ||
      ui.docked !== next.docked ||
      Math.abs(ui.scrollProgress - next.scrollProgress) > 0.00025 ||
      Math.abs(ui.blastFlash - next.blastFlash) > 0.002 ||
      Math.abs(ui.logoOpacity - next.logoOpacity) > 0.002 ||
      Math.abs(ui.logoSpinDeg - next.logoSpinDeg) > 0.12 ||
      Math.abs(ui.dockProgress - next.dockProgress) > 0.001;

    if (changed) {
      ui = next;
    }
    syncHeaderState(next.dockProgress, next.docked);

    if (next.docked && !dockedEventDispatched) {
      dockedEventDispatched = true;
      window.dispatchEvent(new CustomEvent('etc:hero-docked'));
    }

    if (next.docked && !redirectTriggered && !isAuthenticated) {
      redirectTriggered = true;
      redirectTimer = window.setTimeout(() => {
        window.location.assign('/login');
      }, 240);
    }
  }

  // Emblem smoothly anchors at center during Lattice/Cobalt (0.50..0.74), rises cleanly during Structure
  // Collage (0.74..0.90), then docks diagonally into floating header slot (0.90..0.985).
  const emblemStyle = $derived.by(() => {
    const isMobile = viewportW < 640;
    const startSize = isMobile
      ? Math.min(112, Math.max(84, viewportW * 0.22))
      : Math.min(156, Math.max(100, viewportW * 0.145));
    const midAnchorY = isMobile ? 44 : Math.max(92, viewportH * 0.15);
    const midSize = isMobile ? 44 : Math.min(76, Math.max(56, viewportW * 0.065));

    const parkT = smoothstep((ui.scrollProgress - 0.785) / 0.055);
    const baseSize = lerp(startSize * ui.logoScale, midSize, parkT);
    const baseY = lerp(viewportH * 0.5, midAnchorY, parkT);

    const tx = headerTargetRect?.cx ?? 52;
    const ty = headerTargetRect?.cy ?? 32;
    const targetSize = headerTargetRect?.size ?? 40;

    const e = smoothstep(ui.dockProgress);
    const size = lerp(baseSize, targetSize, e);
    const cx = lerp(viewportW * 0.5, tx, e);
    const cy = lerp(baseY, ty, e);
    const rotZ = ui.logoSpinDeg * (1 - e);
    const rotX = ui.logoTiltXDeg * (1 - e);
    const rotY = ui.logoTiltYDeg * (1 - e);
    const radius = lerp(lerp(20, 12, parkT), 10, e);
    const opacity = ui.docked ? 0 : ui.logoOpacity;

    return [
      `left:0px`,
      `top:0px`,
      `width:${size.toFixed(2)}px`,
      `height:${size.toFixed(2)}px`,
      `border-radius:${radius.toFixed(1)}px`,
      `opacity:${opacity.toFixed(3)}`,
      `will-change:transform,opacity`,
      `transform:translate3d(${cx.toFixed(2)}px,${cy.toFixed(2)}px,0) translate(-50%,-50%) perspective(920px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg)`,
    ].join(';');
  });

  const blastStyle = $derived.by(() => {
    const o = clamp01(ui.blastFlash * 1.15);
    return `opacity:${o.toFixed(3)};`;
  });

  onMount(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = mq.matches;

    const supabase = getSupabaseClient();
    const syncAuth = (hasUser: boolean) => {
      isAuthenticated = hasUser;
      syncHeaderState(ui.dockProgress, ui.docked);
      if (!hasUser && ui.docked && !redirectTriggered) {
        redirectTriggered = true;
        window.location.assign('/login');
      }
    };
    if (supabase) {
      void supabase.auth.getSession().then(({ data }) => {
        syncAuth(Boolean(data.session?.user));
      });
    }
    const onAuthChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ session?: { user?: unknown } | null }>).detail;
      syncAuth(Boolean(detail?.session?.user));
    };
    window.addEventListener('etc:auth-changed', onAuthChanged);

    const updateViewport = () => {
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
      measureTrackLayout();
      measureHeaderTarget();
    };
    updateViewport();

    let ro: ResizeObserver | null = null;
    if (trackEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        measureTrackLayout();
        measureHeaderTarget();
      });
      ro.observe(trackEl);
    }

    if (reducedMotion) {
      syncHeaderState(1, true);
      return () => {
        const header = document.querySelector<HTMLElement>('[data-hero-header]');
        if (header) {
          header.style.opacity = '';
          header.style.pointerEvents = '';
        }
      };
    }

    syncHeaderState(0, false);

    if (canvasHost) {
      try {
        scene = new SingularityHeroScene(canvasHost, handleStateUpdate);
      } catch (err) {
        console.error('SingularityHeroScene initialization failed:', err);
        webglFailed = true;
        syncHeaderState(1, true);
      }
    }

    applyScrollNow();

    // Passive interrupt listeners: never clamp or block native/Lenis scroll
    const onWheelInterrupt = (e: WheelEvent) => {
      const inGrace = autoPlaying && performance.now() - lastAutoPlayStartMs < 350 && e.deltaY >= -12;
      if (inGrace) return;
      if (autoPlaying || isProgrammaticScroll) {
        cancelAutoPlay();
        cancelSkipScroll();
      }
    };
    const onTouchStart = () => {
      if (autoPlaying && performance.now() - lastAutoPlayStartMs >= 500) {
        cancelAutoPlay();
      }
      if (isProgrammaticScroll && !autoPlaying) cancelSkipScroll();
    };
    const onKeyInterrupt = (e: KeyboardEvent) => {
      const { top, scrollable, progress } = getTrackMetrics();
      const insideHero = window.scrollY <= top + scrollable - 8 && !ui.docked;
      if (insideHero && (e.code === 'ArrowDown' || e.code === 'PageDown')) {
        const nextIdx = Math.min(SNAP_BEATS.length - 1, activeBeatIndex + 1);
        if (SNAP_BEATS[nextIdx].progress > progress + 0.02) {
          e.preventDefault();
          jumpToProgress(SNAP_BEATS[nextIdx].progress);
          return;
        }
      }
      if (insideHero && (e.code === 'ArrowUp' || e.code === 'PageUp')) {
        const prevIdx = Math.max(0, activeBeatIndex - 1);
        if (SNAP_BEATS[prevIdx].progress < progress - 0.02) {
          e.preventDefault();
          jumpToProgress(SNAP_BEATS[prevIdx].progress);
          return;
        }
      }
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', 'Home', 'End', 'Escape'].includes(e.code)) {
        if (autoPlaying || isProgrammaticScroll) {
          cancelAutoPlay();
          cancelSkipScroll();
        }
      }
    };

    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
    window.addEventListener('resize', updateViewport, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('wheel', onWheelInterrupt, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('keydown', onKeyInterrupt);

    return () => {
      window.removeEventListener('etc:auth-changed', onAuthChanged);
      window.removeEventListener('scroll', scheduleScrollUpdate);
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('wheel', onWheelInterrupt);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('keydown', onKeyInterrupt);
      cancelAutoPlay();
      cancelSkipScroll();
      ro?.disconnect();
      if (redirectTimer !== null) {
        clearTimeout(redirectTimer);
      }
      scene?.dispose();
      scene = null;
      const header = document.querySelector<HTMLElement>('[data-hero-header]');
      if (header) {
        header.style.opacity = '';
        header.style.pointerEvents = '';
      }
    };
  });
</script>

<section
  bind:this={trackEl}
  aria-label="Emerging Technologies Club Hero"
  class="relative w-full bg-[#f5f4f0] text-[#161513] select-none {reducedMotion ? 'min-h-[82vh]' : 'h-[680svh]'}"
>
  <div class="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#f5f4f0]">
    {#if webglFailed || reducedMotion}
      <div
        class="pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_50%_50%,rgba(11,76,255,0.08)_0%,rgba(245,244,240,0.96)_48%,#f5f4f0_100%)]"
      >
        <img
          src="/hero/arm_robotic.webp"
          alt="Robotic arm"
          class="absolute -left-2 -top-2 w-[62vw] max-w-[780px] object-contain opacity-95"
        />
        <img
          src="/hero/arm_human.webp"
          alt="Human arm"
          class="absolute -bottom-2 -right-2 w-[66vw] max-w-[840px] object-contain opacity-95"
        />
      </div>
    {/if}

    {#if !reducedMotion && !webglFailed}
      <div
        bind:this={canvasHost}
        class="absolute inset-0 h-full w-full transition-opacity duration-200 {ui.ready ? 'opacity-100' : 'opacity-0'}"
      ></div>
    {/if}

    <!-- Concentric Kinetic Spinning Loader while 3D Hero initializes (no progress bar) -->
    {#if !ui.ready && !webglFailed && !reducedMotion}
      <div
        role="status"
        aria-live="polite"
        aria-label="Initializing 3D scene"
        class="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3"
      >
        <div class="relative flex h-20 w-20 items-center justify-center">
          <svg viewBox="0 0 80 80" class="etc-orbit-ccw absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
            <circle cx="40" cy="40" r="35" stroke="#161513" stroke-opacity="0.2" stroke-width="1.25" stroke-dasharray="8 7" />
            <circle cx="40" cy="5" r="2.2" fill="#9e2f2c" />
          </svg>
          <svg viewBox="0 0 80 80" class="etc-orbit-cw absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
            <circle cx="40" cy="40" r="25" stroke="#0b4cff" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="46 112" />
            <circle cx="40" cy="40" r="25" stroke="#0b4cff" stroke-opacity="0.16" stroke-width="1.2" />
          </svg>
          <svg viewBox="0 0 80 80" class="etc-orbit-fast absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
            <circle cx="40" cy="40" r="14" stroke="#161513" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="22 66" />
          </svg>
          <span class="etc-core-pulse h-2.5 w-2.5 rounded-full bg-[#0b4cff]"></span>
        </div>
      </div>
    {/if}

    <!-- Act I Asymmetric Editorial Framing (Marcelo Design X light studio opening; renders at SSR for sub-1s LCP) -->
    {#if !reducedMotion && ui.scrollProgress < 0.42}
      {@const act1Op = clamp01(1 - (ui.scrollProgress - 0.25) / 0.14)}
      <div
        aria-hidden="true"
        style={`opacity:${act1Op.toFixed(3)}`}
        class="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-5 pt-7 sm:p-10"
      >
        <div class="flex items-center justify-between gap-3 text-xs font-medium text-[#5c5850]">
          <div class="flex items-center gap-2">
            <img
              src="/brand/etc.jpg"
              alt="ETC"
              class="h-7 w-7 rounded-[7px] border border-[#161513]/12 object-cover shadow-xs"
            />
            <span class="font-semibold tracking-[-0.01em] text-[#161513]">Emerging Technologies Club</span>
          </div>
          <div class="flex items-center gap-2">
            <img
              src="/brand/mansas.jpg"
              alt="MVGR College of Engineering"
              class="h-7 w-7 rounded-[7px] border border-[#161513]/12 bg-white object-contain p-0.5 shadow-xs"
            />
            <span class="hidden sm:inline">MVGR College of Engineering (A)</span>
            <span class="sm:hidden">MVGR (A)</span>
          </div>
        </div>

        <div class="max-w-[78vw] pb-20 sm:max-w-md sm:pb-0">
          <p class="font-display text-xl font-bold leading-[1.06] tracking-[-0.03em] text-[#161513] sm:text-4xl">
            Where student builders learn and build together.
          </p>
        </div>
      </div>
    {/if}

    <!-- Full-screen fingertip-contact light blast overlay -->
    {#if ui.blastFlash > 0.005}
      <div
        aria-hidden="true"
        style={blastStyle}
        class="pointer-events-none absolute inset-0 z-20 bg-[radial-gradient(circle_at_50%_50%,#ffffff_0%,rgba(255,255,255,0.97)_36%,rgba(235,241,255,0.92)_70%,#ffffff_100%)]"
      ></div>
    {/if}

    <!-- Post-Fusion Expanding Shockwave Pulse Rings -->
    {#if !reducedMotion && ui.shockwave > 0.01 && ui.shockwave < 0.99}
      {@const waveScale = 0.2 + ui.shockwave * 4.8}
      {@const waveOp = Math.max(0, (1 - ui.shockwave) * 0.7)}
      <div
        aria-hidden="true"
        style={`opacity:${waveOp.toFixed(3)};transform:translate(-50%,-50%) scale(${waveScale.toFixed(3)});`}
        class="pointer-events-none absolute left-1/2 top-1/2 z-[18] h-48 w-48 rounded-full border-2 border-[#0b4cff]/75"
      ></div>
      <div
        aria-hidden="true"
        style={`opacity:${(waveOp * 0.55).toFixed(3)};transform:translate(-50%,-50%) scale(${(waveScale * 0.72).toFixed(3)});`}
        class="pointer-events-none absolute left-1/2 top-1/2 z-[18] h-48 w-48 rounded-full border border-[#9e2f2c]/65"
      ></div>
    {/if}

    <!-- Crimson Horizontal Ignition Scan Line (@kaloyan.editor laser pass across 3D Lattice 0.47..0.63) -->
    {#if !reducedMotion && ui.scrollProgress >= 0.47 && ui.scrollProgress <= 0.63}
      {@const scanT = clamp01((ui.scrollProgress - 0.47) / 0.16)}
      {@const scanOp = Math.sin(scanT * Math.PI)}
      {@const scanX = lerp(-40, 40, scanT)}
      <div
        aria-hidden="true"
        style={`opacity:${(scanOp * 0.9).toFixed(3)};transform:translate3d(${scanX.toFixed(1)}%,0,0);`}
        class="pointer-events-none absolute left-0 right-0 top-1/2 z-[17] h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-[#9e2f2c] to-transparent shadow-[0_0_24px_3px_rgba(158,47,44,0.65)]"
      ></div>
    {/if}

    <!-- Beat B (0.65 -> 0.82): @motionloved Royal Cobalt Flood + Chromatic Viewfinder Brackets -->
    {#if !reducedMotion && ui.scrollProgress >= 0.65 && ui.scrollProgress <= 0.825}
      {@const stageIn = smoothstep((ui.scrollProgress - 0.65) / 0.04)}
      {@const stageOut = 1 - smoothstep((ui.scrollProgress - 0.78) / 0.045)}
      {@const hudAlpha = stageIn * stageOut}
      {@const cobaltFlood = smoothstep((ui.scrollProgress - 0.675) / 0.04) * stageOut}
      {@const kineticShift = (ui.scrollProgress - 0.735) * 240}
      {@const frameSpread = 1 + (0.735 - ui.scrollProgress) * 1.1}

      <div
        aria-hidden="true"
        style={`opacity:${cobaltFlood.toFixed(3)};`}
        class="pointer-events-none absolute inset-0 z-[15] bg-[radial-gradient(circle_at_50%_45%,#1d5eff_0%,#0b4cff_58%,#0635b8_100%)]"
      ></div>

      <div
        aria-hidden="true"
        style={`opacity:${hudAlpha.toFixed(3)};`}
        class="pointer-events-none absolute inset-0 z-[16] flex flex-col justify-between overflow-hidden p-5 sm:p-10"
      >
        <div
          style={`transform:translate3d(${(-kineticShift * 0.45).toFixed(1)}px,0,0);`}
          class="text-xs font-medium sm:whitespace-nowrap {cobaltFlood > 0.45 ? 'text-white/80' : 'text-[#52555d]'}"
        >
          Workshops, hackathons, catch-up workflows, mentor reviews, and verifiable certificates
        </div>

        <div
          style={`transform:scale(${Math.max(0.92, Math.min(1.18, frameSpread)).toFixed(3)});`}
          class="relative mx-auto flex h-[340px] w-[min(92vw,860px)] items-center justify-center sm:h-[360px]"
        >
          <span
            style="box-shadow:-2px 0 rgba(185,28,28,0.45),2px 0 rgba(56,189,248,0.45);"
            class="absolute left-0 top-0 h-7 w-7 border-l-2 border-t-2 sm:h-8 sm:w-8 {cobaltFlood > 0.45 ? 'border-white' : 'border-[#111214]'}"
          ></span>
          <span
            style="box-shadow:-2px 0 rgba(185,28,28,0.45),2px 0 rgba(56,189,248,0.45);"
            class="absolute right-0 top-0 h-7 w-7 border-r-2 border-t-2 sm:h-8 sm:w-8 {cobaltFlood > 0.45 ? 'border-white' : 'border-[#111214]'}"
          ></span>
          <span
            style="box-shadow:-2px 0 rgba(185,28,28,0.45),2px 0 rgba(56,189,248,0.45);"
            class="absolute bottom-0 left-0 h-7 w-7 border-b-2 border-l-2 sm:h-8 sm:w-8 {cobaltFlood > 0.45 ? 'border-white' : 'border-[#111214]'}"
          ></span>
          <span
            style="box-shadow:-2px 0 rgba(185,28,28,0.45),2px 0 rgba(56,189,248,0.45);"
            class="absolute bottom-0 right-0 h-7 w-7 border-b-2 border-r-2 sm:h-8 sm:w-8 {cobaltFlood > 0.45 ? 'border-white' : 'border-[#111214]'}"
          ></span>

          <div class="grid w-full grid-cols-1 items-center gap-36 px-4 text-center sm:grid-cols-12 sm:gap-4 sm:px-10 sm:text-left">
            <div
              style={`transform:translate3d(${(-kineticShift * 0.45).toFixed(1)}px,0,0);`}
              class="sm:col-span-5 sm:text-left"
            >
              <span class="block font-display text-[clamp(1.6rem,4.2vw,3.4rem)] font-bold leading-[0.95] tracking-[-0.035em] {cobaltFlood > 0.45 ? 'text-white' : 'text-[#111214]'}">
                Plan<br class="hidden sm:inline" />{' '}Events
              </span>
              <span class="mt-1.5 hidden text-xs sm:block {cobaltFlood > 0.45 ? 'text-white/80' : 'text-[#52555d]'}">
                Live seat capacity and check-in
              </span>
            </div>

            <div class="hidden sm:col-span-2 sm:block"></div>

            <div
              style={`transform:translate3d(${(kineticShift * 0.45).toFixed(1)}px,0,0);`}
              class="sm:col-span-5 sm:text-right"
            >
              <span class="block font-display text-[clamp(1.6rem,4.2vw,3.4rem)] font-bold leading-[0.95] tracking-[-0.035em] {cobaltFlood > 0.45 ? 'text-white' : 'text-[#111214]'}">
                Grow<br class="hidden sm:inline" />{' '}Together
              </span>
              <span class="mt-1.5 hidden text-xs sm:block {cobaltFlood > 0.45 ? 'text-white/80' : 'text-[#52555d]'}">
                Guided tasks, mentor review, proof
              </span>
            </div>
          </div>
        </div>

        <div
          style={`transform:translate3d(${(kineticShift * 0.5).toFixed(1)}px,0,0);`}
          class="self-start pr-14 text-left font-serif italic text-[clamp(1rem,3.4vw,2.2rem)] leading-tight sm:self-end sm:pr-0 sm:text-right sm:whitespace-nowrap {cobaltFlood > 0.45 ? 'text-white/90' : 'text-[#111214]/55'}"
        >
          Attend live sessions or catch up step by step with peers
        </div>
      </div>
    {/if}

    <!-- Beat D (0.81 -> 0.935): @kaloyan.editor (DekGW1-tCoi) Tactile Notepad + Hand-Drawn Ink Loop & @obsidiandiffusion (Dghw8jDp18B) Progressive Lamp Reveal -->
    {#if !reducedMotion && ui.scrollProgress >= 0.81 && ui.scrollProgress <= 0.935}
      {@const inD = smoothstep((ui.scrollProgress - 0.81) / 0.032)}
      {@const outD = 1 - smoothstep((ui.scrollProgress - 0.895) / 0.04)}
      {@const opD = inD * outD}
      {@const slideD = (1 - inD) * 26}
      {@const lampT = smoothstep((ui.scrollProgress - 0.815) / 0.05)}
      {@const loopT = clamp01((ui.scrollProgress - 0.822) / 0.055)}
      {@const penShift = (1 - smoothstep((ui.scrollProgress - 0.812) / 0.045)) * 42}

      <div
        aria-hidden="true"
        style={`opacity:${opD.toFixed(3)};`}
        class="pointer-events-none absolute inset-0 z-[16] flex items-start justify-center overflow-y-auto overflow-x-hidden bg-[#ebe8e0] px-5 pt-24 pb-16 sm:items-center sm:px-10 sm:pt-20 sm:pb-0"
      >
        <!-- Progressive tungsten lamp pool switching on (@obsidiandiffusion Dghw8jDp18B) -->
        <div
          style={`opacity:${lampT.toFixed(3)};`}
          class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(255,250,236,0.96)_0%,rgba(241,237,227,0.88)_48%,rgba(225,220,208,0.92)_100%)]"
        ></div>

        <!-- Subtle sliding metallic stylus accents framing the desk (@kaloyan.editor DekGW1-tCoi) -->
        <div
          style={`transform:translate3d(${(-penShift).toFixed(1)}px,0,0);opacity:${(inD * 0.85).toFixed(3)};`}
          class="pointer-events-none absolute left-0 top-[22%] hidden h-3 w-28 items-center rounded-r-full bg-gradient-to-r from-[#2c2a26] via-[#8a857b] to-[#d6d2c7] shadow-[0_6px_14px_rgba(22,21,19,0.18)] sm:flex"
        >
          <span class="ml-auto h-1.5 w-3 rounded-r-full bg-[#161513]"></span>
        </div>
        <div
          style={`transform:translate3d(${penShift.toFixed(1)}px,0,0);opacity:${(inD * 0.85).toFixed(3)};`}
          class="pointer-events-none absolute bottom-[16%] right-0 hidden h-3 w-28 items-center rounded-l-full bg-gradient-to-l from-[#2c2a26] via-[#8a857b] to-[#d6d2c7] shadow-[0_6px_14px_rgba(22,21,19,0.18)] sm:flex"
        >
          <span class="mr-auto h-1.5 w-3 rounded-l-full bg-[#161513]"></span>
        </div>

        <div
          style={`transform:translateY(${slideD.toFixed(1)}px);`}
          class="relative grid w-full max-w-4xl items-center gap-6 bg-[#fbfaf7]/95 p-5 shadow-[0_2px_4px_rgba(22,21,19,0.04),0_12px_28px_rgba(22,21,19,0.08),0_28px_56px_rgba(22,21,19,0.08)] ring-1 ring-[#161513]/10 sm:grid-cols-12 sm:gap-8 sm:p-11"
        >
          <!-- Raised RGB Chromatic L-Brackets -->
          <span style="box-shadow:-2px 0 rgba(158,47,44,0.42),2px 0 rgba(11,76,255,0.42);" class="absolute -left-2 -top-2 h-5 w-5 border-l-2 border-t-2 border-[#161513] sm:h-6 sm:w-6"></span>
          <span style="box-shadow:-2px 0 rgba(158,47,44,0.42),2px 0 rgba(11,76,255,0.42);" class="absolute -right-2 -top-2 h-5 w-5 border-r-2 border-t-2 border-[#161513] sm:h-6 sm:w-6"></span>
          <span style="box-shadow:-2px 0 rgba(158,47,44,0.42),2px 0 rgba(11,76,255,0.42);" class="absolute -bottom-2 -left-2 h-5 w-5 border-b-2 border-l-2 border-[#161513] sm:h-6 sm:w-6"></span>
          <span style="box-shadow:-2px 0 rgba(158,47,44,0.42),2px 0 rgba(11,76,255,0.42);" class="absolute -bottom-2 -right-2 h-5 w-5 border-b-2 border-r-2 border-[#161513] sm:h-6 sm:w-6"></span>

          <!-- Left: Ruled Spiral Notepad with Live-Drawn Crimson Ink Marker Loop -->
          <div class="sm:col-span-7">
            <div
              class="relative mx-auto max-w-sm rounded-[8px] border border-[#161513]/15 bg-[#fbfaf7] px-6 pb-6 pt-8 shadow-[0_14px_30px_rgba(22,21,19,0.12)] sm:mx-0"
              style="background-image:repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(22,21,19,0.07) 27px, rgba(22,21,19,0.07) 28px);"
            >
              <!-- Spiral punched notches -->
              <div class="absolute inset-x-4 top-2 flex justify-between" aria-hidden="true">
                {#each Array(8) as _}
                  <span class="h-2.5 w-2.5 rounded-full bg-[#e4e0d6] ring-1 ring-[#161513]/20"></span>
                {/each}
              </div>

              <!-- Red pushpin -->
              <span
                aria-hidden="true"
                class="absolute right-4 top-4 h-3 w-3 rounded-full bg-[#9e2f2c] shadow-[0_3px_6px_rgba(158,47,44,0.45)] ring-2 ring-white/80"
              ></span>

              <p class="text-center font-serif text-lg italic text-[#161513] sm:text-xl">
                when your craft has
              </p>

              <!-- Word circled dynamically by hand-drawn crimson SVG marker oval -->
              <div class="relative mx-auto my-2.5 flex w-fit items-center justify-center px-8 py-3.5">
                <span class="relative z-10 font-display text-2xl font-bold tracking-[-0.03em] text-[#161513] sm:text-3xl">
                  Structure
                </span>
                <svg
                  viewBox="0 0 220 84"
                  class="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                  aria-hidden="true"
                >
                  <path
                    d="M 14 44 C 12 8, 208 6, 206 42 C 204 76, 16 78, 14 42 C 13 24, 162 10, 198 30"
                    fill="none"
                    stroke="#9e2f2c"
                    stroke-width="3.2"
                    stroke-linecap="round"
                    stroke-dasharray="520"
                    stroke-dashoffset={(520 * (1 - loopT)).toFixed(1)}
                  />
                </svg>
              </div>

              <p class="mt-1 text-center font-display text-2xl font-bold uppercase tracking-[-0.03em] text-[#9e2f2c] sm:text-3xl">
                WORKFLOW
              </p>
            </div>

            <p class="mt-4 max-w-sm text-xs leading-relaxed text-[#5c5850]">
              Every workshop stays documented after the live talk ends, pairing clear steps with mentor review and anonymous session feedback so nothing gets lost.
            </p>
          </div>

          <!-- Right: Tactile Paperclipped Guide Sheet -->
          <div class="relative flex justify-center sm:col-span-5">
            <div
              style={`transform:rotate(${lerp(-4.5, -1.5, lampT).toFixed(2)}deg) translateY(${((1 - lampT) * 10).toFixed(1)}px);`}
              class="relative w-44 rounded-[8px] border border-[#161513]/20 bg-[#fbfaf7] p-4 shadow-[0_18px_38px_rgba(22,21,19,0.14)] sm:w-52 sm:p-5"
            >
              <div class="absolute -top-3 left-5 h-7 w-2.5 rounded-full border-2 border-[#5c5850]"></div>
              <p class="text-[11px] font-medium text-[#5c5850]">MVGRCE Handbook</p>
              <p class="mt-2.5 font-display text-xl font-bold leading-none tracking-[-0.03em] text-[#9e2f2c] sm:mt-3 sm:text-2xl">
                STRUCTURE
              </p>
              <p class="font-serif text-base italic text-[#161513] sm:text-lg">brings clarity</p>
              <div class="mt-3 border-t border-[#161513]/15 pt-2.5 text-[11px] text-[#5c5850] sm:mt-4 sm:pt-3">
                Attend, submit, review, verify.
              </div>
            </div>
          </div>
        </div>
      </div>
    {/if}

    <!-- Orbital rings synced to ETC emblem early entrance -->
    {#if !reducedMotion && ui.logoOpacity > 0.05 && ui.scrollProgress < 0.80}
      {@const ringOut = 1 - smoothstep((ui.scrollProgress - 0.75) / 0.05)}
      {@const ringOpacity = (ui.logoOpacity * ringOut * 0.85).toFixed(3)}
      <div
        aria-hidden="true"
        style={`opacity:${ringOpacity};transform:translate(-50%,-50%) scale(${ui.logoScale.toFixed(3)}) rotate(${(-ui.logoSpinDeg * 0.6).toFixed(1)}deg);`}
        class="pointer-events-none absolute left-1/2 top-1/2 z-40 h-40 w-40 rounded-full border border-dashed border-white/55 sm:h-52 sm:w-52"
      ></div>
      <div
        aria-hidden="true"
        style={`opacity:${ringOpacity};transform:translate(-50%,-50%) scale(${(ui.logoScale * 1.24).toFixed(3)}) rotate(${(ui.logoSpinDeg * 0.4).toFixed(1)}deg);`}
        class="pointer-events-none absolute left-1/2 top-1/2 z-40 h-52 w-52 rounded-full border border-white/25 sm:h-68 sm:w-68"
      ></div>
    {/if}

    <!-- 3D-Tumbling + Specular-Glint ETC Emblem (rises during Beats C/D, docks into header at Beat E) -->
    {#if !reducedMotion && ui.logoOpacity > 0.01 && !ui.docked}
      <div
        aria-hidden="true"
        style={emblemStyle}
        class="pointer-events-none fixed z-50 overflow-hidden border border-white/30 bg-[#111214] shadow-[0_24px_60px_rgba(17,18,20,0.34)]"
      >
        <img
          src="/brand/etc.jpg"
          alt="ETC Logo"
          class="h-full w-full object-cover"
        />
        <div
          style={`transform:translateX(${ui.logoSheenPct.toFixed(1)}%) rotate(22deg);opacity:${(1 - ui.dockProgress).toFixed(2)};`}
          class="pointer-events-none absolute -inset-y-6 left-0 w-10 bg-gradient-to-r from-transparent via-white/45 to-transparent"
        ></div>
      </div>
    {/if}

    <!-- Beat E (0.91 -> 1.00): Calm Resolution & Asymmetric Landing (Authenticated only) -->
    {#if !reducedMotion && ui.dockProgress > 0.25 && isAuthenticated}
      {@const reveal = smoothstep((ui.dockProgress - 0.25) / 0.75)}
      <div
        class="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col justify-center overflow-y-auto px-5 pt-20 pb-8 sm:px-10 sm:pt-16"
      >
        <div
          style={`opacity:${reveal.toFixed(3)};transform:translateY(${((1 - reveal) * 20).toFixed(1)}px);`}
          class="max-w-4xl border-b border-[#161513]/15 pb-6 sm:pb-8"
        >
          <p class="text-xs font-medium text-[#0b4cff] sm:text-sm">
            Department of Data Engineering, MVGR College of Engineering
          </p>

          <h1
            class="mt-3 font-display text-[clamp(2.1rem,6.4vw,5.4rem)] font-bold leading-[0.98] tracking-[-0.04em] text-[#161513] sm:mt-4"
            style="text-wrap:balance;"
          >
            We plan, build, and grow together
          </h1>
        </div>

        <div
          style={`opacity:${reveal.toFixed(3)};transform:translateY(${((1 - reveal) * 14).toFixed(1)}px);`}
          class="mt-6 grid items-end gap-6 sm:mt-8 sm:gap-8 md:grid-cols-12"
        >
          <p class="text-sm leading-relaxed text-[#5c5850] sm:text-base md:col-span-6" style="text-wrap:pretty;">
            Register for upcoming workshops and hackathons, catch up through structured session workflows, receive mentor reviews on your work, and verify certificates publicly.
          </p>
          <div class="flex flex-wrap items-center gap-5 sm:gap-6 md:col-span-6 md:justify-end">
            <a
              href="/events"
              class="etc-spring-press inline-flex items-center rounded-[10px] bg-[#161513] px-5 py-3 font-display text-sm font-semibold text-[#f5f4f0] transition-colors duration-200 hover:bg-[#0b4cff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff] sm:px-6"
            >
              Explore Events
            </a>
            <a
              href="/workflows"
              class="border-b border-[#161513]/40 pb-1 font-display text-sm font-medium text-[#161513] transition-colors hover:border-[#0b4cff] hover:text-[#0b4cff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff]"
            >
              Browse workflows
            </a>
          </div>
        </div>
      </div>
    {/if}

    <!-- Snap-beat navigation rail (jump directly to any curated keyframe beat) -->
    {#if ui.ready && !reducedMotion && !ui.docked}
      {@const onCobaltRail = ui.scrollProgress >= 0.675 && ui.scrollProgress <= 0.795}
      <nav
        aria-label="Intro scene snap points"
        class="fixed right-2 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full px-1 py-1 opacity-25 transition-opacity duration-300 hover:opacity-75 focus-within:opacity-85 sm:right-5 sm:gap-1.5"
      >
        {#each SNAP_BEATS as beat, idx (beat.id)}
          {@const active = activeBeatIndex === idx}
          <button
            type="button"
            aria-label={`Jump to ${beat.label}`}
            aria-current={active ? 'step' : undefined}
            title={beat.label}
            onclick={() => jumpToProgress(beat.progress)}
            class="group relative flex w-3 cursor-pointer items-center justify-center rounded-full py-0.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b4cff] sm:w-4"
          >
            <span
              class="block w-[3px] rounded-full transition-all duration-200 sm:w-1 {active
                ? onCobaltRail
                  ? 'h-3 bg-white/65 sm:h-4'
                  : 'h-3 bg-[#0b4cff]/55 sm:h-4'
                : onCobaltRail
                  ? 'h-1 bg-white/30 group-hover:bg-white/60'
                  : 'h-1 bg-[#161513]/20 group-hover:bg-[#161513]/45'}"
            ></span>
          </button>
        {/each}
      </nav>
    {/if}

    <!-- Skip-forward arrow button (arrow-to-bar, never a download icon) -->
    {#if ui.ready && !reducedMotion && !ui.docked}
      {@const onCobalt = ui.scrollProgress >= 0.675 && ui.scrollProgress <= 0.795}
      <button
        type="button"
        aria-label="Skip intro"
        title="Skip intro"
        onclick={() => jumpToProgress(1.0)}
        class={`etc-spring-press group fixed bottom-5 right-5 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#0b4cff] sm:bottom-6 sm:right-6 ${
          onCobalt
            ? 'border-white/40 bg-[#0b4cff]/85 text-white hover:bg-white hover:text-[#0b4cff]'
            : 'border-[#161513]/15 bg-[#fbfaf7]/95 text-[#161513] shadow-[0_2px_4px_rgba(22,21,19,0.06),0_8px_20px_rgba(22,21,19,0.08)] hover:border-[#0b4cff] hover:bg-[#161513] hover:text-[#f5f4f0]'
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          class="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
        >
          <path
            d="M4 10h8.5m0 0L9 6.5M12.5 10 9 13.5M15.5 5.5v9"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    {/if}

    <!-- Initial scroll prompt before touch -->
    {#if ui.ready && !reducedMotion && !autoPlaying && ui.scrollProgress < 0.08}
      <div
        class="pointer-events-none absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2.5 text-center transition-opacity duration-300"
        style={`opacity:${Math.max(0, 1 - ui.scrollProgress / 0.08).toFixed(2)}`}
      >
        <span class="text-xs font-medium text-[#5c5850]">
          Scroll to connect
        </span>
        <span class="h-7 w-px bg-gradient-to-b from-[#0b4cff] to-transparent"></span>
      </div>
    {/if}

    <!-- Reduced-motion view -->
    {#if reducedMotion}
      <div class="relative z-10 mx-auto flex h-full max-w-4xl flex-col justify-center px-5 pt-24 pb-10 sm:px-6 sm:pt-16">
        <img
          src="/brand/etc.jpg"
          alt="ETC Logo"
          class="h-14 w-14 rounded-[10px] border border-[#111214]/15 object-cover sm:h-16 sm:w-16"
        />
        <h1 class="mt-6 font-display text-3xl font-bold tracking-tight text-[#111214] sm:text-5xl">
          Emerging Technologies Club
        </h1>
        <p class="mt-3 max-w-xl text-sm text-[#52555d] sm:text-base">
          Plan events, follow step-by-step workflows, receive mentor reviews, and verify certificates.
        </p>
        <div class="mt-6 flex gap-4">
          <a
            href="/login"
            class="rounded-[10px] bg-[#111214] px-6 py-3 font-display text-sm font-semibold text-[#f5f4f0] hover:bg-[#0b4cff] focus-visible:outline-2 focus-visible:outline-[#0b4cff]"
          >
            Sign in
          </a>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  @keyframes etcOrbitCw {
    to { transform: rotate(360deg); }
  }
  @keyframes etcOrbitCcw {
    to { transform: rotate(-360deg); }
  }
  @keyframes etcCorePulse {
    0%, 100% { transform: scale(0.82); opacity: 0.7; }
    50% { transform: scale(1.22); opacity: 1; }
  }

  .etc-orbit-cw {
    animation: etcOrbitCw 1.35s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
    will-change: transform;
  }
  .etc-orbit-ccw {
    animation: etcOrbitCcw 2.4s linear infinite;
    will-change: transform;
  }
  .etc-orbit-fast {
    animation: etcOrbitCcw 0.95s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    will-change: transform;
  }
  .etc-core-pulse {
    animation: etcCorePulse 1.4s ease-in-out infinite;
    will-change: transform, opacity;
  }

  @media (prefers-reduced-motion: reduce) {
    .etc-orbit-cw,
    .etc-orbit-ccw,
    .etc-orbit-fast,
    .etc-core-pulse {
      animation: none !important;
    }
  }
</style>
