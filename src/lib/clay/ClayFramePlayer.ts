export type ClayClipName = 'idle' | 'filing-a' | 'filing-b' | 'error' | 'lookup';
export type PlaybackTransport = 'frames' | 'webm' | 'still';

export interface ClayClipMeta {
  frames: number;
  fps: number;
  durationSec: number;
  width: number;
  height: number;
  mobileWidth: number;
  mobileHeight: number;
  desktopPath: string;
  mobilePath: string;
  desktopPattern: string;
  mobilePattern: string;
  webm: string;
}

export interface PaperPoseBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface StampPoseBox extends PaperPoseBox {
  cx: number;
  cy: number;
}

export interface ClayManifest {
  idle: ClayClipMeta;
  'filing-a': ClayClipMeta;
  'filing-b': ClayClipMeta;
  error: ClayClipMeta;
  lookup: ClayClipMeta;
  crop: {
    x: number;
    y: number;
    width: number;
    height: number;
    mobileWidth: number;
    mobileHeight: number;
    mobileScale: number;
  };
  backgroundHex: string;
  paperPoseStart: {
    pixels: PaperPoseBox;
    normalized: PaperPoseBox;
  };
  paperPoseError: {
    pixels: PaperPoseBox;
    normalized: PaperPoseBox;
  };
  paperPoseLookup?: {
    pixels: PaperPoseBox;
    normalized: PaperPoseBox;
  };
  lookupStampPose?: {
    pixels: StampPoseBox;
    normalized: StampPoseBox;
    hex: string;
    textHex: string;
  };
}

export interface PlayOptions {
  fps?: number;
  loop?: boolean;
  pingPong?: boolean;
  crossfadeMs?: number;
  onFrame?: (frameIndex1Based: number, totalFrames: number) => void;
  onComplete?: () => void;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

import { devPerf } from '../perf/devPerfMonitor';

type FrameAsset = ImageBitmap | HTMLImageElement;

interface CachedBitmapEntry {
  key: string;
  asset: FrameAsset;
  clip: ClayClipName;
  variant: 'desktop' | 'mobile';
  index: number;
  byteEstimate: number;
}

const IDB_NAME = 'etc-clay-frames-v2';
const IDB_STORE = 'blobs';
const CACHE_REV = 'deboss-v2';

class FrameBlobStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private open(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return Promise.resolve(null);
    }
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return this.dbPromise;
  }

  public async getBlob(key: string): Promise<Blob | null> {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async putBlob(key: string, blob: Blob): Promise<void> {
    const db = await this.open();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

const sharedBlobStore = new FrameBlobStore();

function isDrawableReady(asset: FrameAsset | null | undefined): asset is FrameAsset {
  if (!asset) return false;
  if (typeof ImageBitmap !== 'undefined' && asset instanceof ImageBitmap) {
    return asset.width > 0 && asset.height > 0;
  }
  const img = asset as HTMLImageElement;
  return img.complete && img.naturalWidth > 0;
}

export function detectPlaybackTransport(): PlaybackTransport {
  if (typeof window === 'undefined') return 'frames';

  const params = new URLSearchParams(window.location.search);
  const netOverride = params.get('net');
  if (netOverride === 'still' || netOverride === 'saveData') return 'still';
  if (netOverride === 'webm' || netOverride === 'slow') return 'webm';
  if (netOverride === 'frames') return 'frames';

  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const conn = nav.connection;
  if (conn?.saveData) return 'still';
  if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return 'still';
  if (conn?.effectiveType === '3g') return 'webm';

  return 'frames';
}

export function detectReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('reducedMotion') === '1') return true;
  if (params.get('reducedMotion') === '0') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Canvas WebP frame-sequence player optimized for low-end mobile and desktop:
 * - Persistent IndexedDB binary blob cache (skip repeat network transfers)
 * - Off-thread `createImageBitmap` GPU texture decoding (zero main-thread decode stutter)
 * - Crossfade junction blending & ping-pong idle continuity
 * - `saveData` / slow-connection degradation to VP9 WebM or single still keyframes
 */
export class ClayFramePlayer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private snapshotCanvas: HTMLCanvasElement;
  private snapshotCtx: CanvasRenderingContext2D;
  private manifest: ClayManifest;
  private variant: 'desktop' | 'mobile';
  private transport: PlaybackTransport;
  private blobCache = new Map<string, Blob>();
  private blobPromises = new Map<string, Promise<Blob | null>>();
  private bitmapLru = new Map<string, CachedBitmapEntry>();
  private bitmapInflights = new Map<string, Promise<FrameAsset | null>>();
  private readonly maxBitmaps: number;
  private stillImages = new Map<string, FrameAsset>();
  private clipPromises = new Map<string, Promise<void>>();
  private webmVideos = new Map<ClayClipName, HTMLVideoElement>();
  private useWebmFallback = new Set<ClayClipName>();

  private idbHits = 0;
  private networkFetches = 0;
  private bitmapDecodes = 0;
  private decodeMsTotal = 0;
  private bitmapMemBytes = 0;
  private intersectionObserver: IntersectionObserver | null = null;
  private isCanvasVisible = true;

  private rafId: number | null = null;
  private activeClip: ClayClipName | null = null;
  private activeOpts: PlayOptions = {};
  private startTime = 0;
  private pausedElapsedMs = 0;
  private lastDrawnIndex = -1;
  private hasDrawnAnyFrame = false;
  private crossfadeActiveUntil = 0;
  private crossfadeDurationMs = 0;
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement, manifest: ClayManifest) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) {
      throw new Error('2D canvas context is unavailable');
    }
    this.ctx = ctx;
    this.manifest = manifest;
    this.variant = this.detectVariant();
    this.transport = detectPlaybackTransport();
    // Bounded decoded ImageBitmap pool prevents Android WebView GPU/bitmap OOM while holding active clip + lookahead
    const devMem = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
      : 4;
    this.maxBitmaps = this.variant === 'mobile' || devMem <= 4 ? 72 : 96;

    this.snapshotCanvas = document.createElement('canvas');
    const sCtx = this.snapshotCanvas.getContext('2d', { alpha: false });
    if (!sCtx) {
      throw new Error('Snapshot 2D context is unavailable');
    }
    this.snapshotCtx = sCtx;

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          this.isCanvasVisible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.01 },
      );
      this.intersectionObserver.observe(canvas);
    }

    this.syncCanvasResolution();
    this.reportPerf();
  }

  private detectVariant(): 'desktop' | 'mobile' {
    if (typeof window === 'undefined') return 'desktop';
    return window.innerWidth < 768 ? 'mobile' : 'desktop';
  }

  public getVariant(): 'desktop' | 'mobile' {
    return this.variant;
  }

  public getTransport(): PlaybackTransport {
    return this.transport;
  }

  public getCacheStats() {
    return {
      idbHits: this.idbHits,
      networkFetches: this.networkFetches,
      bitmapDecodes: this.bitmapDecodes,
      bitmapsLoaded: this.bitmapLru.size,
      bitmapCapacity: this.maxBitmaps,
      cachedBlobs: this.blobCache.size,
      bitmapMemMB: +(this.bitmapMemBytes / 1048576).toFixed(2),
    };
  }

  private reportPerf(): void {
    if (!import.meta.env.DEV) return;
    devPerf.setClay({
      transport: this.transport,
      variant: this.variant,
      bitmapsLoaded: this.bitmapLru.size,
      bitmapCapacity: this.maxBitmaps,
      bitmapMemMB: +(this.bitmapMemBytes / 1048576).toFixed(2),
      cachedBlobs: this.blobCache.size,
      idbHits: this.idbHits,
      networkFetches: this.networkFetches,
      avgDecodeMs: this.bitmapDecodes > 0 ? +(this.decodeMsTotal / this.bitmapDecodes).toFixed(2) : 0,
    });
  }

  public refreshViewportVariant(): void {
    const next = this.detectVariant();
    if (next !== this.variant) {
      this.variant = next;
      this.syncCanvasResolution();
      if (this.transport === 'frames') {
        void this.preloadClip(this.activeClip ?? 'idle');
      }
      if (this.activeClip && this.lastDrawnIndex >= 0) {
        this.drawFrameIndex(this.activeClip, this.lastDrawnIndex);
      }
    }
  }

  private syncCanvasResolution(): void {
    const meta = this.manifest.idle;
    const targetW = this.variant === 'mobile' ? meta.mobileWidth : meta.width;
    const targetH = this.variant === 'mobile' ? meta.mobileHeight : meta.height;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.snapshotCanvas.width = targetW;
      this.snapshotCanvas.height = targetH;
      this.fillBackground();
    }
  }

  private fillBackground(): void {
    this.ctx.fillStyle = this.manifest.backgroundHex;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private makeFrameKey(clip: ClayClipName, variant: 'desktop' | 'mobile', zeroBasedIndex: number): string {
    return `${variant}:${clip}:${zeroBasedIndex}`;
  }

  private buildFrameUrl(clip: ClayClipName, oneBasedIndex: number, variant: 'desktop' | 'mobile'): string {
    const meta = this.manifest[clip];
    const pattern = variant === 'mobile' ? meta.mobilePattern : meta.desktopPattern;
    const padded = String(oneBasedIndex).padStart(4, '0');
    return pattern.replace('{index}', padded);
  }

  private getBlobCached(url: string): Promise<Blob | null> {
    const inRam = this.blobCache.get(url);
    if (inRam) return Promise.resolve(inRam);

    const existingPromise = this.blobPromises.get(url);
    if (existingPromise) return existingPromise;

    const p = (async () => {
      const cacheKey = `${CACHE_REV}:${url}`;
      try {
        let blob = await sharedBlobStore.getBlob(cacheKey);
        if (blob) {
          this.idbHits += 1;
        } else {
          const res = await fetch(url, { cache: 'force-cache' });
          if (!res.ok) return null;
          blob = await res.blob();
          this.networkFetches += 1;
          void sharedBlobStore.putBlob(cacheKey, blob);
        }
        if (!this.destroyed) {
          this.blobCache.set(url, blob);
        }
        return blob;
      } catch {
        return null;
      } finally {
        this.blobPromises.delete(url);
      }
    })();

    this.blobPromises.set(url, p);
    return p;
  }

  private evictIfNeeded(protectClip: ClayClipName | null): void {
    while (this.bitmapLru.size >= this.maxBitmaps) {
      let victimKey: string | null = null;
      for (const [k, entry] of this.bitmapLru) {
        if (entry.clip !== protectClip) {
          victimKey = k;
          break;
        }
      }
      if (!victimKey) {
        victimKey = this.bitmapLru.keys().next().value ?? null;
      }
      if (!victimKey) break;
      const entry = this.bitmapLru.get(victimKey);
      this.bitmapLru.delete(victimKey);
      if (entry) {
        this.bitmapMemBytes = Math.max(0, this.bitmapMemBytes - entry.byteEstimate);
        if (typeof ImageBitmap !== 'undefined' && entry.asset instanceof ImageBitmap) {
          entry.asset.close();
        }
      }
    }
  }

  private touchLru(key: string): FrameAsset | null {
    const entry = this.bitmapLru.get(key);
    if (!entry) return null;
    // Refresh insertion order for LRU eviction
    this.bitmapLru.delete(key);
    this.bitmapLru.set(key, entry);
    return entry.asset;
  }

  private async decodeBlobToAsset(blob: Blob, url: string): Promise<FrameAsset | null> {
    if (typeof createImageBitmap === 'function') {
      const t0 = performance.now();
      try {
        const bmp = await createImageBitmap(blob);
        this.decodeMsTotal += performance.now() - t0;
        if (this.destroyed) {
          bmp.close();
          return null;
        }
        this.bitmapDecodes += 1;
        return bmp;
      } catch {
        // Fallback below
      }
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode();
          }
        } catch {
          // ignore
        }
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  private async loadAndDecodeFrame(
    clip: ClayClipName,
    variant: 'desktop' | 'mobile',
    zeroBasedIndex: number,
  ): Promise<FrameAsset | null> {
    const key = this.makeFrameKey(clip, variant, zeroBasedIndex);
    const hit = this.touchLru(key);
    if (hit) return hit;

    const inflight = this.bitmapInflights.get(key);
    if (inflight) return inflight;

    const url = this.buildFrameUrl(clip, zeroBasedIndex + 1, variant);
    const p = (async () => {
      const blob = await this.getBlobCached(url);
      if (!blob || this.destroyed) return null;
      const asset = await this.decodeBlobToAsset(blob, url);
      if (!asset || this.destroyed) {
        if (typeof ImageBitmap !== 'undefined' && asset instanceof ImageBitmap) {
          asset.close();
        }
        return null;
      }
      const w = asset instanceof ImageBitmap ? asset.width : (asset as HTMLImageElement).naturalWidth || 640;
      const h = asset instanceof ImageBitmap ? asset.height : (asset as HTMLImageElement).naturalHeight || 612;
      const byteEstimate = w * h * 4;
      this.evictIfNeeded(this.activeClip);
      this.bitmapLru.set(key, {
        key,
        asset,
        clip,
        variant,
        index: zeroBasedIndex,
        byteEstimate,
      });
      this.bitmapMemBytes += byteEstimate;
      this.reportPerf();
      return asset;
    })();

    this.bitmapInflights.set(key, p);
    try {
      return await p;
    } finally {
      this.bitmapInflights.delete(key);
    }
  }

  private async loadFrameAsset(url: string): Promise<FrameAsset | null> {
    const blob = await this.getBlobCached(url);
    if (!blob) return null;
    return this.decodeBlobToAsset(blob, url);
  }

  public async preloadClip(
    clip: ClayClipName,
    variant: 'desktop' | 'mobile' = this.variant,
    decodeMode: 'full' | 'head-only' = 'full',
  ): Promise<void> {
    const key = `${this.transport}:${variant}:${clip}:${decodeMode}`;
    const existing = this.clipPromises.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const meta = this.manifest[clip];
      const t0 = performance.now();

      if (this.transport === 'still') {
        const firstUrl = this.buildFrameUrl(clip, 1, variant);
        const lastUrl = this.buildFrameUrl(clip, meta.frames, variant);
        const [firstImg, lastImg] = await Promise.all([
          this.loadFrameAsset(firstUrl),
          meta.frames > 1 ? this.loadFrameAsset(lastUrl) : Promise.resolve(null),
        ]);
        if (firstImg) this.stillImages.set(`${variant}:${clip}:start`, firstImg);
        if (lastImg) this.stillImages.set(`${variant}:${clip}:end`, lastImg);
        return;
      }

      if (this.transport === 'webm') {
        this.useWebmFallback.add(clip);
        this.ensureWebmElement(clip);
        return;
      }

      let failedCount = 0;
      // Bounded concurrency keeps mobile CPU & WebView decode queue responsive
      const concurrency = decodeMode === 'full' ? 6 : 4;
      const headDecodeLimit = decodeMode === 'full' ? meta.frames : Math.min(meta.frames, 10);
      let cursor = 0;
      const worker = async () => {
        while (cursor < meta.frames && !this.destroyed) {
          const i = cursor++;
          if (i < headDecodeLimit) {
            const asset = await this.loadAndDecodeFrame(clip, variant, i);
            if (!asset) failedCount += 1;
          } else {
            // Warm compressed Blob into RAM + IndexedDB without consuming GPU bitmap memory
            const blob = await this.getBlobCached(this.buildFrameUrl(clip, i + 1, variant));
            if (!blob) failedCount += 1;
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, meta.frames) }, () => worker()));

      if (failedCount > meta.frames * 0.25) {
        this.useWebmFallback.add(clip);
        this.ensureWebmElement(clip);
      }
      if (import.meta.env.DEV) {
        devPerf.recordTiming(`clay:${clip}:${decodeMode}`, performance.now() - t0);
        this.reportPerf();
      }
    })();

    this.clipPromises.set(key, promise);
    return promise;
  }

  public preloadSequence(clips: ClayClipName[]): void {
    if (this.transport !== 'frames') {
      if (this.transport === 'webm') {
        clips.forEach((c) => this.ensureWebmElement(c));
      }
      return;
    }

    const schedule = () => {
      void (async () => {
        for (const clip of clips) {
          if (this.destroyed) return;
          // Warm compressed blobs + head frames only so off-screen clips never spike GPU bitmap RAM
          await this.preloadClip(clip, this.variant, 'head-only');
        }
      })();
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number })
        .requestIdleCallback(schedule, { timeout: 600 });
    } else {
      setTimeout(schedule, 80);
    }
  }

  private ensureWebmElement(clip: ClayClipName): HTMLVideoElement {
    const existing = this.webmVideos.get(clip);
    if (existing) return existing;
    const video = document.createElement('video');
    video.src = this.manifest[clip].webm;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    this.webmVideos.set(clip, video);
    return video;
  }

  private captureSnapshotForCrossfade(crossfadeMs: number): void {
    if (crossfadeMs > 0 && this.hasDrawnAnyFrame) {
      this.snapshotCtx.drawImage(this.canvas, 0, 0);
      this.crossfadeDurationMs = crossfadeMs;
      this.crossfadeActiveUntil = performance.now() + crossfadeMs;
    } else {
      this.crossfadeDurationMs = 0;
      this.crossfadeActiveUntil = 0;
    }
  }

  private paintWithCrossfade(source: CanvasImageSource): void {
    const now = performance.now();
    if (this.crossfadeDurationMs > 0 && now < this.crossfadeActiveUntil) {
      const remaining = this.crossfadeActiveUntil - now;
      const alpha = Math.max(0, Math.min(1, 1 - remaining / this.crossfadeDurationMs));
      this.ctx.globalAlpha = 1;
      this.ctx.drawImage(this.snapshotCanvas, 0, 0, this.canvas.width, this.canvas.height);
      this.ctx.globalAlpha = alpha;
      this.ctx.drawImage(source, 0, 0, this.canvas.width, this.canvas.height);
      this.ctx.globalAlpha = 1;
    } else {
      this.crossfadeDurationMs = 0;
      this.crossfadeActiveUntil = 0;
      this.ctx.globalAlpha = 1;
      this.ctx.drawImage(source, 0, 0, this.canvas.width, this.canvas.height);
    }
    this.hasDrawnAnyFrame = true;
  }

  private drawFrameIndex(clip: ClayClipName, zeroBasedIndex: number): boolean {
    const meta = this.manifest[clip];
    const clamped = Math.max(0, Math.min(meta.frames - 1, zeroBasedIndex));

    if (this.transport === 'still') {
      const endMode = clamped >= Math.floor(meta.frames / 2) ? 'end' : 'start';
      const asset =
        this.stillImages.get(`${this.variant}:${clip}:${endMode}`) ??
        this.stillImages.get(`${this.variant}:${clip}:start`) ??
        null;
      if (isDrawableReady(asset)) {
        this.paintWithCrossfade(asset);
        this.lastDrawnIndex = clamped;
        return true;
      }
      return false;
    }

    if (this.useWebmFallback.has(clip) || this.transport === 'webm') {
      const vid = this.ensureWebmElement(clip);
      if (vid.readyState >= 2) {
        this.paintWithCrossfade(vid);
        this.lastDrawnIndex = clamped;
        return true;
      }
      return false;
    }

    const primaryKey = this.makeFrameKey(clip, this.variant, clamped);
    const altVariant = this.variant === 'mobile' ? 'desktop' : 'mobile';
    const altKey = this.makeFrameKey(clip, altVariant, clamped);
    const asset = this.touchLru(primaryKey) ?? this.touchLru(altKey) ?? null;

    if (isDrawableReady(asset)) {
      this.paintWithCrossfade(asset);
      this.lastDrawnIndex = clamped;
      return true;
    }
    // Kick off off-thread decode on cache miss without blocking current frame
    void this.loadAndDecodeFrame(clip, this.variant, clamped);
    return false;
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public play(clip: ClayClipName, opts: PlayOptions = {}): void {
    if (this.destroyed) return;
    this.stopLoop();

    const meta = this.manifest[clip];
    const fps = opts.fps ?? meta.fps;
    const loop = opts.loop ?? false;
    const pingPong = opts.pingPong ?? false;
    const crossfadeMs = opts.crossfadeMs ?? 0;

    this.captureSnapshotForCrossfade(crossfadeMs);
    this.activeClip = clip;
    this.activeOpts = { ...opts, fps, loop, pingPong, crossfadeMs };
    this.startTime = performance.now();
    this.pausedElapsedMs = 0;
    this.lastDrawnIndex = -1;

    // Decode full active clip asynchronously into bounded LRU pool
    void this.preloadClip(clip, this.variant, 'full');

    if (this.transport === 'still') {
      void this.preloadClip(clip, this.variant).then(() => {
        if (this.destroyed || this.activeClip !== clip) return;
        this.drawFrameIndex(clip, 0);
        this.activeOpts.onFrame?.(1, meta.frames);
        if (!loop) {
          setTimeout(() => {
            if (this.destroyed || this.activeClip !== clip) return;
            this.drawFrameIndex(clip, meta.frames - 1);
            this.activeOpts.onFrame?.(meta.frames, meta.frames);
            this.activeOpts.onComplete?.();
          }, Math.min(350, meta.durationSec * 250));
        }
      });
      return;
    }

    if (this.useWebmFallback.has(clip) || this.transport === 'webm') {
      const vid = this.ensureWebmElement(clip);
      vid.loop = loop;
      vid.currentTime = 0;
      void vid.play().catch(() => {});
    }

    if (this.drawFrameIndex(clip, 0)) {
      this.activeOpts.onFrame?.(1, meta.frames);
    }

    const step = (now: number) => {
      if (this.destroyed || this.activeClip !== clip) return;

      // Pause frame advancement cleanly when tab is backgrounded or canvas scrolled offscreen
      if ((typeof document !== 'undefined' && document.hidden) || !this.isCanvasVisible) {
        this.startTime = now - this.pausedElapsedMs;
        this.rafId = requestAnimationFrame(step);
        return;
      }

      const elapsedSec = Math.max(0, (now - this.startTime) / 1000);
      this.pausedElapsedMs = elapsedSec * 1000;
      const rawIndex = Math.floor(elapsedSec * fps);

      if (!loop && rawIndex >= meta.frames) {
        if (this.lastDrawnIndex !== meta.frames - 1) {
          this.drawFrameIndex(clip, meta.frames - 1);
          this.activeOpts.onFrame?.(meta.frames, meta.frames);
        }
        this.rafId = null;
        this.activeOpts.onComplete?.();
        return;
      }

      let idx: number;
      if (loop && pingPong && meta.frames > 1) {
        const span = meta.frames - 1;
        const cycle = rawIndex % (span * 2);
        idx = cycle <= span ? cycle : span * 2 - cycle;
      } else {
        idx = loop ? rawIndex % meta.frames : Math.min(meta.frames - 1, rawIndex);
      }

      const inCrossfade = this.crossfadeDurationMs > 0 && now < this.crossfadeActiveUntil;
      if (idx !== this.lastDrawnIndex || inCrossfade || this.useWebmFallback.has(clip) || this.transport === 'webm') {
        if (this.drawFrameIndex(clip, idx)) {
          this.activeOpts.onFrame?.(idx + 1, meta.frames);
        }
      }

      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  public seek(clip: ClayClipName, t: number): void {
    if (this.destroyed) return;
    this.stopLoop();
    this.crossfadeDurationMs = 0;
    this.activeClip = clip;
    const meta = this.manifest[clip];
    const norm = t > 1 ? Math.min(1, t / meta.durationSec) : Math.max(0, Math.min(1, t));
    const idx = Math.round(norm * (meta.frames - 1));

    if (this.useWebmFallback.has(clip) || this.transport === 'webm') {
      const vid = this.ensureWebmElement(clip);
      vid.pause();
      vid.currentTime = norm * meta.durationSec;
    }

    if (!this.drawFrameIndex(clip, idx)) {
      void this.preloadClip(clip, this.variant).then(() => {
        if (!this.destroyed && this.activeClip === clip) {
          this.drawFrameIndex(clip, idx);
        }
      });
    }
  }

  public freeze(clip: ClayClipName, frame = 1): void {
    if (this.destroyed) return;
    this.stopLoop();
    this.crossfadeDurationMs = 0;
    this.activeClip = clip;
    const meta = this.manifest[clip];
    const idx = Math.max(0, Math.min(meta.frames - 1, Math.round(frame) - 1));

    if (!this.drawFrameIndex(clip, idx)) {
      void this.preloadClip(clip, this.variant).then(() => {
        if (!this.destroyed && this.activeClip === clip) {
          this.drawFrameIndex(clip, idx);
        }
      });
    }
  }

  public getCurrentClip(): ClayClipName | null {
    return this.activeClip;
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopLoop();
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
    for (const vid of this.webmVideos.values()) {
      vid.pause();
      vid.removeAttribute('src');
    }
    this.webmVideos.clear();

    for (const entry of this.bitmapLru.values()) {
      if (typeof ImageBitmap !== 'undefined' && entry.asset instanceof ImageBitmap) {
        entry.asset.close();
      }
    }
    this.bitmapLru.clear();
    this.bitmapMemBytes = 0;
    this.blobCache.clear();
    this.blobPromises.clear();
    this.bitmapInflights.clear();

    for (const item of this.stillImages.values()) {
      if (typeof ImageBitmap !== 'undefined' && item instanceof ImageBitmap) {
        item.close();
      }
    }
    this.stillImages.clear();
    this.reportPerf();
  }
}
