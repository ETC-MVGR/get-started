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

<!-- Layered cyanotype craft-paper composition extending outside the video edges -->
<div bind:this={containerEl} data-active={active} class="group relative mx-auto w-full px-3 py-4 sm:px-6 sm:py-6">
  <!-- Outer drafting blueprint calibration marks in card margin -->
  <svg
    aria-hidden="true"
    viewBox="0 0 680 410"
    class="pointer-events-none absolute inset-0 h-full w-full"
    fill="none"
  >
    <path d="M 16 382 H 40 M 28 370 V 394" stroke="#0b4cff" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round" />
    <path d="M 640 28 H 664 M 652 16 V 40" stroke="#0b4cff" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round" />
    <rect x="634" y="366" width="20" height="20" rx="3" transform="rotate(12 644 376)" stroke="#0b4cff" stroke-opacity="0.22" stroke-width="1.2" />
  </svg>

  <!-- Outer Paper Layer 1 (deep cobalt blueprint paper tilted slightly clockwise) -->
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-3 rotate-[2deg] rounded-[6px] bg-[#0b3d91] shadow-[0_12px_28px_rgba(4,25,68,0.22)] sm:inset-5"
    style="clip-path: polygon(0% 1.8%, 16% 0%, 34% 1.4%, 56% 0%, 76% 1.5%, 92% 0%, 100% 2%, 98.9% 28%, 100% 56%, 99% 82%, 100% 98%, 80% 100%, 58% 98.6%, 35% 100%, 14% 98.8%, 0% 100%, 1% 72%, 0% 42%, 0.9% 18%);"
  ></div>

  <!-- Outer Paper Layer 2 (sky-blue craft mat tilted counter-clockwise) -->
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-3.5 -rotate-[1.35deg] rounded-[6px] bg-[#60a5fa]/45 shadow-[0_8px_20px_rgba(4,25,68,0.16)] sm:inset-5"
    style="clip-path: polygon(0.8% 0%, 24% 1.3%, 48% 0%, 72% 1.3%, 93% 0%, 99.4% 1.8%, 100% 34%, 98.8% 64%, 100% 90%, 98.8% 100%, 72% 98.8%, 46% 100%, 20% 98.9%, 0% 100%, 0.9% 64%, 0% 30%);"
  ></div>

  <!-- Seamless Torn-Edge Blueprint Sheet (no rectangular video box) -->
  <div class="relative z-10 shadow-[0_16px_38px_rgba(4,25,68,0.26)]">
    <video
      bind:this={videoEl}
      src="/about/videos/phase2-blueprint.mp4"
      poster="/about/videos/phase2-poster.webp"
      muted
      playsinline
      preload="metadata"
      onended={() => (ended = true)}
      aria-label="Cyanotype blue wash transforming the ETC sketch into a glowing blueprint"
      class="block aspect-video h-auto w-full object-cover"
      style="clip-path: polygon(0.5% 0.9%, 13% 0%, 27% 0.8%, 44% 0.1%, 61% 0.9%, 77% 0%, 90% 0.8%, 99.5% 0.4%, 100% 21%, 99.2% 43%, 100% 65%, 99.3% 84%, 99.6% 99.3%, 84% 100%, 66% 99.1%, 48% 100%, 30% 99.2%, 13% 100%, 0.4% 99.1%, 0% 79%, 0.8% 57%, 0% 35%, 0.7% 16%);"
    ></video>

    <!-- Overlapping foreground blueprint tape strips bridging the torn sheet to outer layers -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute -top-2.5 right-6 h-5 w-14 rotate-6 rounded-[2px] bg-[#93c5fd]/85 shadow-[0_2px_6px_rgba(4,25,68,0.22)]"
    ></span>
    <span
      aria-hidden="true"
      class="pointer-events-none absolute -bottom-2.5 left-6 h-5 w-14 rotate-3 rounded-[2px] bg-[#60a5fa]/85 shadow-[0_2px_6px_rgba(4,25,68,0.22)]"
    ></span>

    {#if ended}
      <button
        type="button"
        onclick={replay}
        aria-label="Replay blueprint sequence"
        title="Replay"
        class="etc-spring-press absolute right-3 top-3 z-20 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#041944]/85 text-[#f5f4f0] opacity-85 shadow-sm transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
      >
        <svg viewBox="0 0 20 20" fill="none" class="h-3.5 w-3.5" aria-hidden="true">
          <path d="M4.5 10a5.5 5.5 0 1 0 1.4-3.65M4.5 4.5v3h3" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    {/if}
  </div>
</div>
