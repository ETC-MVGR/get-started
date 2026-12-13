/**
 * Development-only runtime telemetry for ETC animation, WebGL, and Clay buffer performance.
 * Entire module no-ops under production builds via `import.meta.env.DEV`.
 */

export interface WebGLTelemetry {
  renderer: string;
  tier: 'high' | 'low';
  dpr: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  textureMemMB: number;
  demandPaused: boolean;
}

export interface ClayTelemetry {
  transport: string;
  variant: 'desktop' | 'mobile';
  bitmapsLoaded: number;
  bitmapCapacity: number;
  bitmapMemMB: number;
  cachedBlobs: number;
  idbHits: number;
  networkFetches: number;
  avgDecodeMs: number;
}

export interface PerfSnapshot {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  droppedFrames: number;
  totalFrames: number;
  longTasksCount: number;
  longTasksMaxMs: number;
  jsHeapUsedMB: number | null;
  jsHeapTotalMB: number | null;
  webgl: WebGLTelemetry | null;
  clay: ClayTelemetry | null;
  timingsMs: Record<string, number>;
}

const FRAME_WINDOW = 120;

class DevPerfMonitor {
  private started = false;
  private rafId: number | null = null;
  private lastRafMs = 0;
  private frameDeltas: number[] = [];
  private droppedFrames = 0;
  private totalFrames = 0;
  private longTasksCount = 0;
  private longTasksMaxMs = 0;
  private longTaskObserver: PerformanceObserver | null = null;
  private webgl: WebGLTelemetry | null = null;
  private clay: ClayTelemetry | null = null;
  private timingsMs: Record<string, number> = {};
  private hudEl: HTMLDivElement | null = null;
  private hudTimer: number | null = null;

  public init(): void {
    if (!import.meta.env.DEV || typeof window === 'undefined' || this.started) return;
    this.started = true;

    (window as Window & { __etcPerf?: DevPerfMonitor }).__etcPerf = this;

    if ('PerformanceObserver' in window) {
      try {
        this.longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.longTasksCount += 1;
            if (entry.duration > this.longTasksMaxMs) {
              this.longTasksMaxMs = +entry.duration.toFixed(1);
            }
          }
        });
        this.longTaskObserver.observe({ type: 'longtask', buffered: true });
      } catch {
        // Browser may not support longtask entries
      }
    }

    const params = new URLSearchParams(window.location.search);
    const wantsHud = params.get('perf') === '1' || window.localStorage?.getItem('etc_perf') === '1';
    if (wantsHud) {
      this.mountHud();
      this.startSampler();
    }
  }

  public startSampler(): void {
    if (!import.meta.env.DEV || typeof window === 'undefined' || this.rafId !== null) return;
    this.lastRafMs = performance.now();
    const tick = (now: number) => {
      const dt = now - this.lastRafMs;
      this.lastRafMs = now;
      if (dt > 0 && dt < 500) {
        this.recordFrameDelta(dt);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public recordFrameDelta(dtMs: number): void {
    if (!import.meta.env.DEV) return;
    this.totalFrames += 1;
    if (dtMs > 22) {
      this.droppedFrames += 1;
    }
    this.frameDeltas.push(dtMs);
    if (this.frameDeltas.length > FRAME_WINDOW) {
      this.frameDeltas.shift();
    }
  }

  public setWebGL(data: WebGLTelemetry): void {
    if (!import.meta.env.DEV) return;
    this.webgl = data;
  }

  public setClay(data: ClayTelemetry): void {
    if (!import.meta.env.DEV) return;
    this.clay = data;
  }

  public recordTiming(label: string, ms: number): void {
    if (!import.meta.env.DEV) return;
    this.timingsMs[label] = +ms.toFixed(2);
  }

  public resetCounters(): void {
    this.frameDeltas = [];
    this.droppedFrames = 0;
    this.totalFrames = 0;
    this.longTasksCount = 0;
    this.longTasksMaxMs = 0;
  }

  public getSnapshot(): PerfSnapshot {
    const samples = this.frameDeltas;
    let avgFrameMs = 0;
    let p95FrameMs = 0;
    let maxFrameMs = 0;

    if (samples.length > 0) {
      const sum = samples.reduce((acc, v) => acc + v, 0);
      avgFrameMs = sum / samples.length;
      const sorted = [...samples].sort((a, b) => a - b);
      p95FrameMs = sorted[Math.floor(sorted.length * 0.95)] ?? sorted[sorted.length - 1];
      maxFrameMs = sorted[sorted.length - 1];
    }

    const perfMem = (performance as Performance & {
      memory?: { usedJSHeapSize: number; totalJSHeapSize: number };
    }).memory;

    return {
      fps: avgFrameMs > 0 ? +(1000 / avgFrameMs).toFixed(1) : 0,
      avgFrameMs: +avgFrameMs.toFixed(2),
      p95FrameMs: +p95FrameMs.toFixed(2),
      maxFrameMs: +maxFrameMs.toFixed(2),
      droppedFrames: this.droppedFrames,
      totalFrames: this.totalFrames,
      longTasksCount: this.longTasksCount,
      longTasksMaxMs: this.longTasksMaxMs,
      jsHeapUsedMB: perfMem ? +(perfMem.usedJSHeapSize / 1048576).toFixed(2) : null,
      jsHeapTotalMB: perfMem ? +(perfMem.totalJSHeapSize / 1048576).toFixed(2) : null,
      webgl: this.webgl,
      clay: this.clay,
      timingsMs: { ...this.timingsMs },
    };
  }

  private mountHud(): void {
    if (this.hudEl || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.setAttribute('data-dev-perf-hud', 'true');
    el.style.cssText = [
      'position:fixed',
      'left:12px',
      'bottom:12px',
      'z-index:99999',
      'pointer-events:none',
      'padding:8px 10px',
      'border-radius:8px',
      'background:rgba(22,21,19,0.88)',
      'color:#f5f4f0',
      'font:500 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace',
      'box-shadow:0 6px 20px rgba(0,0,0,0.22)',
      'min-width:210px',
      'white-space:pre',
    ].join(';');
    document.body.appendChild(el);
    this.hudEl = el;

    const refresh = () => {
      if (!this.hudEl) return;
      const snap = this.getSnapshot();
      const lines = [
        `FPS ${snap.fps || '--'} | p95 ${snap.p95FrameMs}ms | drop ${snap.droppedFrames}`,
        `LongTasks ${snap.longTasksCount} (max ${snap.longTasksMaxMs}ms)`,
      ];
      if (snap.jsHeapUsedMB !== null) {
        lines.push(`Heap ${snap.jsHeapUsedMB}/${snap.jsHeapTotalMB} MB`);
      }
      if (snap.webgl) {
        lines.push(
          `GL ${snap.webgl.tier} dpr=${snap.webgl.dpr} calls=${snap.webgl.calls} tris=${snap.webgl.triangles}`,
          `Tex ${snap.webgl.textures} (${snap.webgl.textureMemMB}MB) ${snap.webgl.demandPaused ? '[IDLE]' : '[LIVE]'}`,
        );
      }
      if (snap.clay) {
        lines.push(
          `Clay ${snap.clay.variant}/${snap.clay.transport} bmp=${snap.clay.bitmapsLoaded}/${snap.clay.bitmapCapacity} (${snap.clay.bitmapMemMB}MB)`,
          `Decode avg=${snap.clay.avgDecodeMs}ms blobs=${snap.clay.cachedBlobs} idb=${snap.clay.idbHits}`,
        );
      }
      this.hudEl.textContent = lines.join('\n');
    };

    refresh();
    this.hudTimer = window.setInterval(refresh, 350);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.hudTimer !== null) {
      clearInterval(this.hudTimer);
      this.hudTimer = null;
    }
    this.longTaskObserver?.disconnect();
    this.longTaskObserver = null;
    this.hudEl?.remove();
    this.hudEl = null;
    this.started = false;
  }
}

export const devPerf = new DevPerfMonitor();
