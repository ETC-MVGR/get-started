<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    active?: boolean;
  }
  let { active = true }: Props = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let videoEl = $state<HTMLVideoElement | null>(null);
  let ended = $state(false);

  onMount(() => {
    if (!containerEl || !videoEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || !videoEl) return;
        if (entry.isIntersecting) {
          ended = false;
          if (videoEl.ended || videoEl.paused) {
            if (videoEl.ended || videoEl.currentTime > 0.2) {
              videoEl.currentTime = 0;
            }
            void videoEl.play().catch(() => {});
          }
        } else {
          videoEl.pause();
          videoEl.currentTime = 0;
          ended = false;
        }
      },
      { threshold: 0.35 },
    );

    io.observe(containerEl);
    return () => io.disconnect();
  });

  function replay() {
    if (!videoEl) return;
    ended = false;
    videoEl.currentTime = 0;
    void videoEl.play();
  }
</script>

<!-- Layered outer craft-paper composition so the sketching sequence blends organically into the card -->
<div bind:this={containerEl} data-active={active} class="group relative mx-auto w-full px-3 py-4 sm:px-6 sm:py-6">
  <!-- Outer decorative drafting crosshairs extending into card negative space -->
  <svg
    aria-hidden="true"
    viewBox="0 0 680 410"
    class="pointer-events-none absolute inset-0 h-full w-full"
    fill="none"
  >
    <path d="M 18 28 H 38 M 28 18 V 38" stroke="#0b4cff" stroke-opacity="0.28" stroke-width="1.3" stroke-linecap="round" />
    <path d="M 642 382 H 662 M 652 372 V 392" stroke="#0b4cff" stroke-opacity="0.28" stroke-width="1.3" stroke-linecap="round" />
    <circle cx="648" cy="42" r="14" stroke="#161513" stroke-opacity="0.12" stroke-dasharray="3 4" />
  </svg>

  <!-- Outer Paper Layer 1 (pale sky craft sheet tilted slightly counter-clockwise) -->
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-3 -rotate-[2.1deg] rounded-[6px] bg-[#dbeafe] shadow-[0_8px_24px_rgba(22,21,19,0.08)] sm:inset-5"
    style="clip-path: polygon(0% 2%, 14% 0%, 31% 1.5%, 52% 0%, 71% 1.4%, 89% 0%, 100% 2%, 98.8% 24%, 100% 51%, 99% 78%, 100% 98%, 82% 100%, 60% 98.5%, 38% 100%, 16% 98.7%, 0% 100%, 1.1% 74%, 0% 48%, 1% 22%);"
  ></div>

  <!-- Outer Paper Layer 2 (warm cream craft backing tilted slightly clockwise) -->
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-3.5 rotate-[1.4deg] rounded-[6px] bg-[#f5f4f0] shadow-[0_6px_18px_rgba(22,21,19,0.09)] sm:inset-5"
    style="clip-path: polygon(1% 0%, 22% 1.3%, 44% 0%, 68% 1.4%, 91% 0%, 99.5% 1.5%, 100% 30%, 98.7% 58%, 100% 86%, 99% 100%, 76% 98.8%, 50% 100%, 25% 98.7%, 0% 100%, 0.8% 66%, 0% 34%);"
  ></div>

  <!-- Seamless Torn-Edge Video Sheet (no rectangular border) -->
  <div class="relative z-10 shadow-[0_14px_34px_rgba(22,21,19,0.14)]">
    <video
      bind:this={videoEl}
      src="/about/videos/phase1-sketch.mp4"
      poster="/about/videos/phase1-poster.webp"
      muted
      playsinline
      preload="metadata"
      onended={() => (ended = true)}
      aria-label="Light-toned architectural sketch plan drawing the ETC logo"
      class="block aspect-video h-auto w-full object-cover"
      style="clip-path: polygon(0.6% 0.8%, 12% 0%, 25% 0.9%, 41% 0.1%, 58% 0.8%, 74% 0%, 88% 0.9%, 99.4% 0.3%, 100% 18%, 99.2% 38%, 100% 59%, 99.3% 80%, 99.8% 99.2%, 86% 100%, 69% 99.1%, 51% 100%, 33% 99.2%, 15% 100%, 0.4% 99.3%, 0% 82%, 0.8% 60%, 0% 39%, 0.7% 19%);"
    ></video>

    <!-- Overlapping foreground craft-paper tape & pin elements bridging seam to outer layers -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute -top-2.5 left-5 h-5 w-14 -rotate-6 rounded-[2px] bg-[#bfdbfe]/90 shadow-[0_2px_6px_rgba(22,21,19,0.14)]"
    ></span>
    <span
      aria-hidden="true"
      class="pointer-events-none absolute -bottom-2.5 right-7 h-5 w-14 -rotate-3 rounded-[2px] bg-[#dbeafe]/90 shadow-[0_2px_6px_rgba(22,21,19,0.14)]"
    ></span>

    {#if ended}
      <button
        type="button"
        onclick={replay}
        aria-label="Replay sketch sequence"
        title="Replay"
        class="etc-spring-press absolute right-3 top-3 z-20 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#161513]/15 bg-[#fbfaf7]/90 text-[#161513] opacity-80 shadow-sm transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff]"
      >
        <svg viewBox="0 0 20 20" fill="none" class="h-3.5 w-3.5" aria-hidden="true">
          <path d="M4.5 10a5.5 5.5 0 1 0 1.4-3.65M4.5 4.5v3h3" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    {/if}
  </div>
</div>
