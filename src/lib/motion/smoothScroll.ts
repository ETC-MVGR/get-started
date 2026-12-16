import Lenis from 'lenis';

declare global {
  interface Window {
    __etcLenis?: Lenis | null;
  }
}

let lenisInstance: Lenis | null = null;

/**
 * Initializes singleton Lenis inertial smooth scrolling without hijacking
 * native scroll bounds, clamping wheel/touch deltas, or pulling scroll back.
 */
export function initSmoothScroll(): Lenis | null {
  if (typeof window === 'undefined') return null;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return null;
  }
  if (lenisInstance) return lenisInstance;
  if (window.__etcLenis) {
    lenisInstance = window.__etcLenis;
    return lenisInstance;
  }

  lenisInstance = new Lenis({
    lerp: 0.085,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    touchMultiplier: 1.0,
    syncTouch: false,
    autoRaf: true,
    anchors: true,
  });

  window.__etcLenis = lenisInstance;
  return lenisInstance;
}

export function getSmoothScroll(): Lenis | null {
  if (typeof window === 'undefined') return null;
  return lenisInstance ?? window.__etcLenis ?? null;
}

export function subscribeSmoothScroll(callback: () => void): () => void {
  const lenis = getSmoothScroll() ?? initSmoothScroll();
  if (!lenis) return () => {};
  return lenis.on('scroll', callback);
}

export function destroySmoothScroll(): void {
  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }
  if (typeof window !== 'undefined') {
    window.__etcLenis = null;
  }
}
