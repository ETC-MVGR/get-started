<script lang="ts">
  interface Props {
    poster: { url: string; title: string; subtitle?: string } | null;
    onClose: () => void;
  }

  let { poster, onClose }: Props = $props();

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let dragging = $state(false);
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  $effect(() => {
    if (poster) {
      zoom = 1;
      panX = 0;
      panY = 0;
    }
  });

  function setZoom(next: number) {
    const clamped = Math.max(1, Math.min(3.5, Math.round(next * 100) / 100));
    zoom = clamped;
    if (clamped <= 1.02) {
      panX = 0;
      panY = 0;
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!poster) return;
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === '+' || e.key === '=') {
      setZoom(zoom + 0.35);
    } else if (e.key === '-') {
      setZoom(zoom - 0.35);
    } else if (e.key === '0') {
      setZoom(1);
    }
  }

  function handlePointerDown(e: PointerEvent) {
    if (zoom <= 1 || e.pointerType === 'touch') return;
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragOriginX = panX;
    dragOriginY = panY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragging) return;
    panX = dragOriginX + (e.clientX - dragStartX);
    panY = dragOriginY + (e.clientY - dragStartY);
  }

  function handlePointerUp() {
    dragging = false;
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom(zoom + delta);
  }

  function touchDistance(touches: TouchList): number {
    const a = touches[0];
    const b = touches[1];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }

  function handleTouchStart(e: TouchEvent) {
    if (e.touches.length === 2) {
      pinchStartDist = touchDistance(e.touches);
      pinchStartZoom = zoom;
    } else if (e.touches.length === 1 && zoom > 1) {
      dragging = true;
      dragStartX = e.touches[0].clientX;
      dragStartY = e.touches[0].clientY;
      dragOriginX = panX;
      dragOriginY = panY;
    }
  }

  function handleTouchMove(e: TouchEvent) {
    if (e.touches.length === 2 && pinchStartDist > 0) {
      e.preventDefault();
      const ratio = touchDistance(e.touches) / pinchStartDist;
      setZoom(pinchStartZoom * ratio);
    } else if (e.touches.length === 1 && dragging && zoom > 1) {
      e.preventDefault();
      panX = dragOriginX + (e.touches[0].clientX - dragStartX);
      panY = dragOriginY + (e.touches[0].clientY - dragStartY);
    }
  }

  function handleTouchEnd() {
    dragging = false;
    pinchStartDist = 0;
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

{#if poster}
  <div
    role="dialog"
    aria-modal="true"
    aria-label={`Full-resolution poster preview: ${poster.title}`}
    class="fixed inset-0 z-50 flex flex-col bg-[#12110f]/92 text-white"
  >
    <button
      type="button"
      aria-label="Close poster preview backdrop"
      onclick={onClose}
      class="fixed inset-0 z-0 cursor-default"
    ></button>

    <!-- HUD Top Controls -->
    <div class="relative z-10 flex items-center justify-between gap-3 border-b border-white/12 bg-[#161513]/90 px-4 py-3 sm:px-6">
      <div class="min-w-0">
        <p class="truncate font-display text-sm font-semibold text-white">{poster.title}</p>
        {#if poster.subtitle}
          <p class="truncate text-xs text-white/65">{poster.subtitle}</p>
        {/if}
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onclick={() => setZoom(zoom - 0.35)}
          disabled={zoom <= 1}
          aria-label="Zoom out"
          class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-white/20 bg-white/8 text-sm font-semibold text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-40"
        >
          -
        </button>
        <button
          type="button"
          onclick={() => setZoom(1)}
          aria-label="Reset zoom to fit"
          class="inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-white/20 bg-white/8 px-2.5 text-xs font-medium tabular-nums text-white transition-colors hover:bg-white/16"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onclick={() => setZoom(zoom + 0.35)}
          disabled={zoom >= 3.5}
          aria-label="Zoom in"
          class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-white/20 bg-white/8 text-sm font-semibold text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>

        <button
          type="button"
          onclick={onClose}
          aria-label="Close poster preview"
          class="ml-2 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-white/25 bg-white/12 text-white transition-colors hover:bg-white/24"
        >
          <svg viewBox="0 0 16 16" fill="none" class="h-4 w-4" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Uncropped contain-fit poster canvas -->
    <div
      class="relative z-10 flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-8"
      onwheel={handleWheel}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerUp}
      ontouchstart={handleTouchStart}
      ontouchmove={handleTouchMove}
      ontouchend={handleTouchEnd}
      style={`touch-action: ${zoom > 1 ? 'none' : 'pinch-zoom'};`}
    >
      <img
        src={poster.url}
        alt={poster.title}
        draggable="false"
        class={[
          'max-h-[82dvh] max-w-[94vw] select-none rounded-[6px] object-contain shadow-[0_24px_64px_rgba(0,0,0,0.65)] transition-transform duration-150 ease-out',
          zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in',
        ]}
        style={`transform: translate3d(${panX}px, ${panY}px, 0) scale(${zoom});`}
      />
    </div>
  </div>
{/if}

<style>
  button:focus-visible {
    outline: 2px solid #60a5fa;
    outline-offset: 2px;
  }
</style>
