import Lenis from 'lenis';

declare global {
  interface Window {
    __etcLenis?: Lenis | null;
  }
}

let lenisInstance: Lenis | null = null;

/**
 * Initializes singleton Lenis inertial smooth scrolling without hijacking
 * native scroll bounds or clamping wheel/touch input.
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
    lerp: 0.11,
    smoothWheel: true,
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

export function destroySmoothScroll(): void {
  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }
  if (typeof window !== 'undefined') {
    window.__etcLenis = null;
  }
}
