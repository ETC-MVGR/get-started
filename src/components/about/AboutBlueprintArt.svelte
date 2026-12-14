<script lang="ts">
  interface Props {
    active?: boolean;
  }
  let { active = true }: Props = $props();

  let videoEl = $state<HTMLVideoElement | null>(null);
  let hasPlayed = $state(false);
  let ended = $state(false);

  $effect(() => {
    if (!active || !videoEl || hasPlayed) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    hasPlayed = true;
    void videoEl.play().catch(() => {
      // Autoplay fallback handled by user interaction / replay
    });
  });

  function replay() {
    if (!videoEl) return;
    ended = false;
    videoEl.currentTime = 0;
    void videoEl.play();
  }
</script>

<div class="relative overflow-hidden rounded-[16px] border border-sky-200/30 bg-[#051b47] shadow-[0_18px_48px_rgba(3,15,44,0.58)]">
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
  ></video>

  {#if ended}
    <button
      type="button"
      onclick={replay}
      class="etc-spring-press absolute right-3 bottom-3 inline-flex h-8 cursor-pointer items-center rounded-[8px] border border-white/25 bg-[#041944]/85 px-3 text-xs font-semibold text-[#f5f4f0] transition-colors hover:border-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
    >
      Replay
    </button>
  {/if}
</div>
