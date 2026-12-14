<script lang="ts">
  import { onMount } from 'svelte';
  import { FLUID_CONFIG, LAYER_BACK, LAYER_FRONT } from '../../lib/fluid/config';
  import { DualCanvasFluidRenderer } from '../../lib/fluid/render/webgl2Fluid';
  import { buildCollidersFromDOM, type ColliderWorld } from '../../lib/fluid/sim/colliders';
  import { PBFSimulation } from '../../lib/fluid/sim/pbf';
  import {
    floodStore,
    registerFloodBridge,
    type FloodState,
    type StartFloodOptions,
  } from '../../lib/fluid/useFlood';

  let backCanvasEl = $state<HTMLCanvasElement | null>(null);
  let frontCanvasEl = $state<HTMLCanvasElement | null>(null);
  let debugCanvasEl = $state<HTMLCanvasElement | null>(null);

  let debugEnabled = $state(false);
  let currentState = $state<FloodState>('idle');
  let reducedFadeActive = $state(false);
  let portholeVisible = $state(false);

  let sim: PBFSimulation | null = null;
  let renderer: DualCanvasFluidRenderer | null = null;
  let world: ColliderWorld = { width: 1280, height: 800, basins: [], obstacles: [] };
  let rafId = 0;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let activeOpts: StartFloodOptions = {};
  let floodStartTime = 0;
  let floodDurationMs = FLUID_CONFIG.defaultDurationMs;
  let navigated = false;
  let isDraining = false;
  let tapX = 640;
  let tapY = 24;
  let frameWindow: number[] = [];
  let qualityScale = 1;

  function isMobileViewport(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  function getDpr(): number {
    const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return isMobileViewport() ? Math.min(1.5, raw) : Math.min(2, raw);
  }

  function updateStore(state: FloodState, progress: number, fps = 60) {
    currentState = state;
    floodStore.set({
      state,
      progress,
      particleCount: sim?.count ?? 0,
      fps: Math.round(fps),
      debug: debugEnabled,
    });
  }

  function rebuildColliders() {
    if (typeof window === 'undefined') return;
    world = buildCollidersFromDOM(window.innerWidth, window.innerHeight);
    // Keep tap aligned to About button or first navbar basin
    if (activeOpts.sourceEl) {
      const r = activeOpts.sourceEl.getBoundingClientRect();
      tapX = r.left + r.width * 0.5;
      tapY = r.top + r.height * 0.5;
    } else {
      const navBasin = world.basins.find((b) => b.isNavbar);
      if (navBasin) {
        tapX = navBasin.left + navBasin.width * 0.72;
        tapY = navBasin.top + 8;
      }
    }
  }

  function lockScroll(locked: boolean) {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('etc-flood-scroll-lock', locked);
  }

  function drawDebugOverlay() {
    const dc = debugCanvasEl;
    if (!dc || !debugEnabled || !sim) return;
    const ctx = dc.getContext('2d');
    if (!ctx) return;
    const dpr = getDpr();
    const w = world.width;
    const h = world.height;
    if (dc.width !== Math.round(w * dpr) || dc.height !== Math.round(h * dpr)) {
      dc.width = Math.round(w * dpr);
      dc.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Spatial hash grid lines
    const cell = 1 / sim.grid.invCellSize;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += cell) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += cell) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Basin U-trough colliders
    for (const b of world.basins) {
      ctx.strokeStyle = b.isNavbar ? '#22d3ee' : '#a78bfa';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.left, b.top, b.width, b.height);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.fillRect(b.floorBox.left, b.floorBox.top, b.floorBox.right - b.floorBox.left, 6);
    }

    // Solid obstacle colliders
    ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
    ctx.strokeStyle = '#fb923c';
    for (const o of world.obstacles) {
      ctx.fillRect(o.left, o.top, o.right - o.left, o.bottom - o.top);
      ctx.strokeRect(o.left, o.top, o.right - o.left, o.bottom - o.top);
    }

    // Ground heightfield line
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const cols = sim.heightfield.columns;
    for (let c = 0; c < cols; c += 1) {
      const gx = (c / (cols - 1)) * w;
      const gy = h - sim.heightfield.height[c];
      if (c === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    // Particles: FRONT = cyan, BACK = magenta
    for (let i = 0; i < sim.count; i += 1) {
      ctx.fillStyle = sim.layer[i] === LAYER_FRONT ? '#06b6d4' : '#ec4899';
      ctx.fillRect(sim.x[i] - 1.5, sim.y[i] - 1.5, 3, 3);
    }
  }

  function triggerNavigation(route: string) {
    if (navigated) return;
    navigated = true;
    if (activeOpts.onNavigate) {
      activeOpts.onNavigate(route);
      return;
    }
    // Dynamic import avoids pulling astro:transitions unless needed
    import('astro:transitions/client')
      .then(({ navigate }) => navigate(route))
      .catch(() => {
        window.location.assign(route);
      });
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function runLoop() {
    stopLoop();
    let lastPerf = performance.now();

    const tick = (now: number) => {
      if (document.hidden) {
        lastPerf = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const frameMs = Math.max(1, now - lastPerf);
      lastPerf = now;

      // Adaptive quality: if avg frame > 20ms for 30 frames, reduce substeps/spawn rate
      frameWindow.push(frameMs);
      if (frameWindow.length > FLUID_CONFIG.adaptiveWindow) frameWindow.shift();
      if (frameWindow.length === FLUID_CONFIG.adaptiveWindow && sim) {
        const avg = frameWindow.reduce((a, b) => a + b, 0) / frameWindow.length;
        if (avg > FLUID_CONFIG.adaptiveFrameMs) {
          sim.substeps = Math.max(2, sim.substeps - 1);
          qualityScale = Math.max(0.55, qualityScale * 0.8);
          frameWindow = [];
        }
      }

      if (!sim || !renderer) return;

      if (isDraining) {
        sim.heightfield.raiseUniform(-Math.max(14, world.height * 0.045));
        sim.viscosityScale = 1;
        sim.step(world, FLUID_CONFIG.dt);
        renderer.render(sim, world.width, world.height, getDpr(), now * 0.001, 0);
        drawDebugOverlay();
        if (sim.heightfield.meanHeight <= 1 && sim.count < 12) {
          sim.reset();
          renderer.clear();
          if (debugCanvasEl) {
            const ctx = debugCanvasEl.getContext('2d');
            ctx?.clearRect(0, 0, debugCanvasEl.width, debugCanvasEl.height);
          }
          isDraining = false;
          portholeVisible = false;
          document.documentElement.classList.remove('etc-flood-submerged-text');
          lockScroll(false);
          updateStore('idle', 0, 1000 / frameMs);
          stopLoop();
          return;
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - floodStartTime;
      const progress = Math.min(1, elapsed / floodDurationMs);
      const navBasin = world.basins.find((b) => b.isNavbar);

      let nextState: FloodState = currentState;
      if (progress < 0.08) {
        nextState = 'pouring';
        // 0.0-0.5s valve crack: thin stream into navbar
        if (navBasin) {
          for (let s = 0; s < Math.round(4 * qualityScale); s += 1) {
            sim.spawnParticle(
              tapX + (Math.random() - 0.5) * 6,
              navBasin.top + 3,
              (Math.random() - 0.5) * 35,
              140 + Math.random() * 60,
              LAYER_FRONT,
              navBasin.id,
            );
          }
        }
      } else if (progress < 0.37) {
        nextState = 'pouring';
        // 0.5-2.2s pour vigorously into navbar basin so it fills & sloshes
        if (navBasin) {
          const batch = Math.round((isMobileViewport() ? 10 : 22) * qualityScale);
          for (let s = 0; s < batch; s += 1) {
            sim.spawnParticle(
              tapX + (Math.random() - 0.5) * 18,
              navBasin.top + 2,
              (Math.random() - 0.5) * 140,
              180 + Math.random() * 110,
              LAYER_FRONT,
              navBasin.id,
            );
          }
        }
      } else if (progress < 0.58) {
        nextState = 'overflowing';
        // 2.2-3.5s overflow over navbar rim -> cascade in BACK depth
        if (navBasin) {
          const batch = Math.round((isMobileViewport() ? 10 : 24) * qualityScale);
          for (let s = 0; s < batch; s += 1) {
            sim.spawnParticle(
              tapX + (Math.random() - 0.5) * 28,
              navBasin.top + 2,
              (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 160),
              120 + Math.random() * 80,
              LAYER_FRONT,
              navBasin.id,
            );
          }
        }
      } else if (progress < 1) {
        nextState = 'flooding';
        // 3.5-6.0s ground heightfield rises behind cards; cards fill in order of height
        const targetMean = (progress - 0.5) * 2.08 * world.height;
        if (sim.heightfield.meanHeight < targetMean) {
          sim.heightfield.raiseUniform((targetMean - sim.heightfield.meanHeight) * 0.22);
        }

        const groundSurfaceY = world.height - sim.heightfield.meanHeight;
        for (const basin of world.basins) {
          if (basin.isNavbar) continue;
          if (groundSurfaceY <= basin.bottom) {
            const subDepth = Math.max(0, basin.bottom - groundSurfaceY);
            basin.fillLevel = Math.min(1, subDepth / Math.max(1, basin.height));
            if (basin.fillLevel < 0.92 && Math.random() < 0.72) {
              const fromLeft = Math.random() < 0.5;
              const entryX = fromLeft ? basin.left + 8 : basin.right - 8;
              const entryY = Math.max(basin.top + 6, Math.min(basin.bottom - 10, groundSurfaceY));
              sim.spawnParticle(
                entryX,
                entryY,
                fromLeft ? 95 + Math.random() * 70 : -(95 + Math.random() * 70),
                -45 - Math.random() * 40,
                LAYER_FRONT,
                basin.id,
              );
            }
          }
        }
      } else {
        // 6.0s+ SETTLE
        nextState = 'settled';
        portholeVisible = true;
        sim.viscosityScale = Math.min(5.5, sim.viscosityScale + 0.06);
        sim.heightfield.raiseUniform(Math.max(0, world.height * 0.94 - sim.heightfield.meanHeight) * 0.08);
      }

      if (progress >= 0.65) {
        document.documentElement.classList.add('etc-flood-submerged-text');
      }

      if (progress >= FLUID_CONFIG.navigateAtProgress && activeOpts.targetRoute && !navigated) {
        nextState = 'submerged';
        lockScroll(false);
        triggerNavigation(activeOpts.targetRoute);
      }

      sim.step(world, FLUID_CONFIG.dt);
      const settleFactor = nextState === 'settled' ? 1 : Math.max(0, (progress - 0.85) / 0.15);
      renderer.render(sim, world.width, world.height, getDpr(), now * 0.001, settleFactor);
      drawDebugOverlay();
      updateStore(nextState, progress, 1000 / frameMs);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  }

  function startFlood(opts: StartFloodOptions = {}) {
    if (currentState !== 'idle' && currentState !== 'settled') return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    activeOpts = opts;
    navigated = false;
    isDraining = false;

    if (typeof opts.debug === 'boolean') {
      debugEnabled = opts.debug;
    }

    if (prefersReduced) {
      reducedFadeActive = true;
      updateStore('submerged', 1, 60);
      window.setTimeout(() => {
        if (opts.targetRoute) triggerNavigation(opts.targetRoute);
        window.setTimeout(() => {
          reducedFadeActive = false;
          updateStore('settled', 1, 60);
        }, 250);
      }, 400);
      return;
    }

    rebuildColliders();
    if (!sim && backCanvasEl && frontCanvasEl) {
      const maxP = isMobileViewport() ? FLUID_CONFIG.mobileParticles : FLUID_CONFIG.desktopParticles;
      sim = new PBFSimulation(maxP, world.width, world.height);
      renderer = new DualCanvasFluidRenderer(
        backCanvasEl,
        frontCanvasEl,
        maxP,
        FLUID_CONFIG.heightfieldColumns,
      );
    }

    sim?.reset();
    floodDurationMs = Math.max(1800, opts.duration ?? FLUID_CONFIG.defaultDurationMs);
    floodStartTime = performance.now();
    frameWindow = [];
    qualityScale = 1;
    portholeVisible = false;

    if (opts.targetRoute) {
      lockScroll(true);
    }
    if (opts.sourceEl) {
      opts.sourceEl.classList.add('etc-valve-crack');
      window.setTimeout(() => opts.sourceEl?.classList.remove('etc-valve-crack'), 520);
    }

    updateStore('pouring', 0, 60);
    runLoop();
  }

  function reset() {
    if (!sim) {
      updateStore('idle', 0, 60);
      return;
    }
    isDraining = true;
    lockScroll(false);
    if (!rafId) runLoop();
  }

  function settleImmediate() {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      portholeVisible = true;
      updateStore('settled', 1, 60);
      return;
    }
    rebuildColliders();
    if (!sim && backCanvasEl && frontCanvasEl) {
      const maxP = isMobileViewport() ? FLUID_CONFIG.mobileParticles : FLUID_CONFIG.desktopParticles;
      sim = new PBFSimulation(maxP, world.width, world.height);
      renderer = new DualCanvasFluidRenderer(
        backCanvasEl,
        frontCanvasEl,
        maxP,
        FLUID_CONFIG.heightfieldColumns,
      );
    }
    if (sim) {
      sim.reset();
      sim.heightfield.raiseUniform(world.height * 0.94);
      sim.viscosityScale = 4.5;
    }
    navigated = true;
    isDraining = false;
    portholeVisible = true;
    floodDurationMs = 1000;
    floodStartTime = performance.now() - 1200;
    document.documentElement.classList.add('etc-flood-submerged-text');
    updateStore('settled', 1, 60);
    runLoop();
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === 'fluid') {
      debugEnabled = true;
    }

    registerFloodBridge({
      startFlood,
      reset,
      setDebug: (enabled) => {
        debugEnabled = enabled;
        drawDebugOverlay();
      },
      settleImmediate,
    });

    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        rebuildColliders();
      }, 120);
    };
    window.addEventListener('resize', onResize, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(document.body);
    }

    return () => {
      stopLoop();
      lockScroll(false);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      renderer?.dispose();
      renderer = null;
      sim = null;
      registerFloodBridge(null);
    };
  });
</script>

<!-- Exact ROOT Z-Stack Canvases: BACK = z-[1], Card BGs = z-[2], FRONT = z-[3], Card Content = z-[4] -->
<canvas
  bind:this={backCanvasEl}
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 z-[1] h-full w-full"
></canvas>

<canvas
  bind:this={frontCanvasEl}
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 z-[3] h-full w-full"
></canvas>

{#if debugEnabled}
  <canvas
    bind:this={debugCanvasEl}
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 z-[50] h-full w-full"
  ></canvas>
{/if}

{#if portholeVisible}
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 z-[4] transition-opacity duration-700"
    style="box-shadow: inset 0 0 110px rgba(15, 5, 36, 0.58);"
  ></div>
{/if}

{#if reducedFadeActive}
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 z-[60] bg-[#4A148C]/90 transition-opacity duration-400"
  ></div>
{/if}
