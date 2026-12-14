import { writable } from 'svelte/store';
import { ABOUT_TIMELINE_CONFIG } from './timeline.config';

export interface HybridControlState {
  mode: 'auto' | 'manual';
  paused: boolean;
  userInteracting: boolean;
}

export const hybridControl = writable<HybridControlState>({
  mode: 'auto',
  paused: false,
  userInteracting: false,
});

let idleTimer: ReturnType<typeof setTimeout> | null = null;

export function notifyHybridUserScroll(): void {
  hybridControl.update((s) => ({ ...s, userInteracting: true }));
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    hybridControl.update((s) => ({ ...s, userInteracting: false }));
  }, ABOUT_TIMELINE_CONFIG.idleResumeDelayMs);
}

export function toggleHybridMode(): void {
  hybridControl.update((s) => ({
    ...s,
    mode: s.mode === 'auto' ? 'manual' : 'auto',
  }));
}

export function toggleHybridPause(): void {
  hybridControl.update((s) => ({
    ...s,
    paused: !s.paused,
  }));
}

export interface HybridPhaseControllerOptions {
  element: HTMLElement;
  durationMs: number;
  onProgress: (progress: number) => void;
}

export function createHybridPhaseController(opts: HybridPhaseControllerOptions): () => void {
  if (typeof window === 'undefined') return () => {};
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    opts.onProgress(1);
    return () => {};
  }

  let progress = 0;
  let inView = false;
  let rafId = 0;
  let lastNow = performance.now();
  let state: HybridControlState = { mode: 'auto', paused: false, userInteracting: false };

  const unsub = hybridControl.subscribe((s) => {
    state = s;
  });

  const computeScrollProgress = (): number => {
    const rect = opts.element.getBoundingClientRect();
    const vh = Math.max(1, window.innerHeight);
    const total = vh + rect.height * 0.72;
    const raw = (vh * 0.85 - rect.top) / Math.max(1, total);
    return Math.min(1, Math.max(0, raw));
  };

  const onUserScroll = () => {
    notifyHybridUserScroll();
    progress = computeScrollProgress();
    opts.onProgress(progress);
  };

  const io = new IntersectionObserver(
    (entries) => {
      inView = entries.some((e) => e.isIntersecting);
    },
    { threshold: 0.08 },
  );
  io.observe(opts.element);

  window.addEventListener('scroll', onUserScroll, { passive: true });
  window.addEventListener('wheel', notifyHybridUserScroll, { passive: true });
  window.addEventListener('touchmove', notifyHybridUserScroll, { passive: true });

  const tick = (now: number) => {
    const dt = Math.min(64, Math.max(0, now - lastNow));
    lastNow = now;

    if (inView && state.mode === 'auto' && !state.paused && !state.userInteracting && !document.hidden) {
      const safeDuration = Number.isFinite(opts.durationMs) ? Math.max(1200, opts.durationMs) : 6500;
      progress += dt / safeDuration;
      if (!Number.isFinite(progress) || progress > 1) progress = 0;
      opts.onProgress(progress);
    }

    rafId = requestAnimationFrame(tick);
  };

  opts.onProgress(computeScrollProgress());
  rafId = requestAnimationFrame(tick);

  return () => {
    unsub();
    io.disconnect();
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('scroll', onUserScroll);
    window.removeEventListener('wheel', notifyHybridUserScroll);
    window.removeEventListener('touchmove', notifyHybridUserScroll);
  };
}
