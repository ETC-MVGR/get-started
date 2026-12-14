export interface ScrollPhaseControllerOptions {
  element: HTMLElement;
  durationMs?: number;
  onProgress: (progress: number) => void;
}

export function createHybridPhaseController(opts: ScrollPhaseControllerOptions): () => void {
  if (typeof window === 'undefined') return () => {};
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    opts.onProgress(1);
    return () => {};
  }

  let rafPending = false;

  const computeScrollProgress = (): number => {
    const rect = opts.element.getBoundingClientRect();
    const vh = Math.max(1, window.innerHeight);
    const total = vh + rect.height * 0.72;
    const raw = (vh * 0.85 - rect.top) / Math.max(1, total);
    return Math.min(1, Math.max(0, raw));
  };

  const update = () => {
    rafPending = false;
    opts.onProgress(computeScrollProgress());
  };

  const onScroll = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
  };
}
