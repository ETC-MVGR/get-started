<script lang="ts">
  import { onMount } from 'svelte';
  import type { AnimeCinemaScene, AnimeCinemaUiState } from './AnimeCinemaScene';

  let stageEl: HTMLElement | null = null;
  let sceneCtrl: AnimeCinemaScene | null = null;
  let reducedMotion = false;

  let ui: AnimeCinemaUiState = {
    ready: false,
    progress: 0,
    typedText: '',
    isFinale: false,
    finished: false,
    soundActive: false,
    muted: false,
  };

  onMount(() => {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      ui = { ...ui, ready: true, progress: 100, typedText: 'ETC !!!', isFinale: true, finished: true };
      return;
    }

    let disposed = false;
    const unlockAudio = (ev: Event) => {
      if (ev.target instanceof Element && ev.target.closest('[data-sound-toggle]')) return;
      sceneCtrl?.sound.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    (async () => {
      if (!stageEl) return;
      const { AnimeCinemaScene } = await import('./AnimeCinemaScene');
      if (disposed) return;
      sceneCtrl = new AnimeCinemaScene(stageEl, (state) => {
        ui = state;
      });
    })();

    return () => {
      disposed = true;
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      sceneCtrl?.dispose();
      sceneCtrl = null;
    };
  });

  function handlePointerMove(e: PointerEvent) {
    if (!sceneCtrl) return;
    const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
    const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    sceneCtrl.setPointer(nx, ny);
  }

  let soundButtonClickedOnce = false;

  function toggleSound() {
    if (!sceneCtrl) return;
    const wasRunning = sceneCtrl.sound.isActive();
    sceneCtrl.sound.unlock();
    if (!soundButtonClickedOnce && !wasRunning) {
      // First click unlocks Web Audio without immediately muting it
      soundButtonClickedOnce = true;
      sceneCtrl.sound.setMuted(false);
    } else {
      soundButtonClickedOnce = true;
      sceneCtrl.sound.setMuted(!ui.muted);
    }
    ui = {
      ...ui,
      muted: sceneCtrl.sound.isMuted(),
      soundActive: sceneCtrl.sound.isActive(),
    };
  }

  function handleReplay() {
    sceneCtrl?.sound.unlock();
    sceneCtrl?.replay();
  }
</script>

<div
  onpointermove={handlePointerMove}
  class="relative h-dvh w-screen overflow-hidden bg-[#141311] text-[#f4f4ef]"
>
  <!-- Tier 0 Instant First Paint Poster (<180 KB, visible before WebGL2 hydrates or under reduced-motion) -->
  <img
    src="/scenes/shot1_overhead.jpg"
    alt="ETC Custom Mechanical Keyboard"
    class="pointer-events-none absolute inset-0 h-full w-full object-cover"
  />

  {#if !reducedMotion}
    <div bind:this={stageEl} class="absolute inset-0 h-full w-full"></div>
  {/if}

  <!-- Minimalist motion-graphics sequence readout (top-left) -->
  <div class="pointer-events-none fixed top-7 left-7 z-20 flex flex-col gap-1.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
    <span class="text-xs font-medium text-sky-300">
      Keyboard Sequence
    </span>

    <div class="flex items-baseline gap-1 font-display text-3xl font-semibold tracking-tight text-[#f4f4ef] sm:text-4xl">
      <span>{ui.typedText}</span>
      <span class="inline-block h-7 w-[2.5px] bg-sky-400"></span>
    </div>
  </div>

  <!-- Surreal Enter Climax Reveal -->
  {#if ui.isFinale}
    <div class="pointer-events-none fixed inset-x-0 top-[14%] z-20 flex flex-col items-center justify-center text-center animate-[finaleRise_0.85s_cubic-bezier(0.16,1,0.3,1)_forwards]">
      <p class="text-xs font-medium tracking-[0.18em] text-sky-300 uppercase">
        Emerging Technologies Club
      </p>
      <h1 class="mt-2 font-display text-6xl font-bold tracking-tighter text-white drop-shadow-[0_12px_36px_rgba(11,76,255,0.55)] sm:text-7xl">
        ETC!
      </h1>
    </div>
  {/if}

  <!-- Top-right Discreet Controls -->
  <div class="pointer-events-auto fixed top-6 right-6 z-20 flex items-center gap-2">
    {#if ui.finished}
      <button
        type="button"
        onclick={handleReplay}
        class="rounded-[10px] border border-white/20 bg-[#141311]/90 px-3.5 py-1.5 text-xs font-medium text-[#f4f4ef] transition-colors hover:border-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        Replay
      </button>
    {/if}
    <button
      type="button"
      data-sound-toggle
      onclick={toggleSound}
      class="flex items-center gap-2 rounded-[10px] border border-white/20 bg-[#141311]/90 px-3.5 py-1.5 text-xs font-medium text-[#f4f4ef] transition-colors hover:border-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
    >
      <span
        class:list={[
          'h-1.5 w-1.5 rounded-full',
          ui.soundActive ? 'bg-emerald-400' : 'bg-amber-400',
        ]}
      ></span>
      {ui.muted ? 'Sound Off' : ui.soundActive ? 'Sound On' : 'Click for Sound'}
    </button>
  </div>

  <!-- Hairline Progress Bar -->
  <div
    aria-label="Loading progress"
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(ui.progress)}
    class="pointer-events-none fixed inset-x-0 bottom-7 z-20 mx-auto flex w-[min(440px,70vw)] items-center gap-3"
  >
    <div class="h-[2px] flex-1 overflow-hidden rounded-full bg-white/20">
      <div
        class="h-full bg-[#38bdf8] shadow-[0_0_10px_rgba(56,189,248,0.8)] transition-[width] duration-75"
        style="width: {ui.progress.toFixed(1)}%;"
      ></div>
    </div>
    <span class="w-9 text-right text-[11px] font-medium tabular-nums text-white/80 drop-shadow">
      {Math.round(ui.progress).toString().padStart(2, '0')}%
    </span>
  </div>
</div>

<style>
  @keyframes finaleRise {
    0% {
      opacity: 0;
      transform: translateY(16px) scale(0.95);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>
