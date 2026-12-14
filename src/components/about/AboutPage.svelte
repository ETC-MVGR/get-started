<script lang="ts">
  import { onMount } from 'svelte';
  import {
    hybridControl,
    toggleHybridMode,
    toggleHybridPause,
  } from '../../lib/about/hybridEngine';
  import FinalSection from './FinalSection.svelte';
  import Phase1Architecture from './Phase1Architecture.svelte';
  import Phase2Blueprint from './Phase2Blueprint.svelte';
  import Phase3Execution from './Phase3Execution.svelte';

  let pageScrollRatio = $state(0);

  onMount(() => {
    const updateScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      pageScrollRatio = Math.min(1, Math.max(0, window.scrollY / max));
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  });
</script>

<!-- Top scroll-linked drafting progress hairline -->
<div
  aria-hidden="true"
  class="pointer-events-none fixed left-0 top-0 z-50 h-[2.5px] w-full bg-transparent"
>
  <div
    class="h-full bg-[#0b4cff] transition-[width] duration-75"
    style={`width:${Math.round(pageScrollRatio * 100)}%`}
  ></div>
</div>

<!-- Corner Hybrid Autoplay / Manual Control -->
<div
  class="fixed bottom-4 right-4 z-30 flex items-center gap-1 rounded-full border border-[var(--color-border-strong)] bg-white/95 p-1 shadow-[0_8px_24px_rgba(22,21,19,0.1)]"
  aria-label="Story playback controls"
>
  <button
    type="button"
    onclick={toggleHybridMode}
    class="cursor-pointer rounded-full px-3 py-1 text-xs font-semibold text-[#161513] transition-colors hover:bg-[#f5f4f0]"
  >
    {$hybridControl.mode === 'auto' ? 'Auto' : 'Manual'}
  </button>
  <button
    type="button"
    onclick={toggleHybridPause}
    aria-pressed={$hybridControl.paused}
    class="cursor-pointer rounded-full bg-[#161513] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#0b4cff]"
  >
    {$hybridControl.paused ? 'Resume' : 'Pause'}
  </button>
</div>

<div class="relative mx-auto max-w-6xl space-y-20 px-5 py-12 text-[#161513] sm:px-8 sm:py-16">
  <header class="max-w-3xl space-y-4">
    <div class="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-3 py-1 text-xs font-medium text-[#5c5850]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#0b4cff]" aria-hidden="true"></span>
      <span>Emerging Technologies Club, MVGRCE</span>
    </div>

    <h1
      class="font-display text-4xl font-bold tracking-[-0.03em] text-[#161513] sm:text-5xl"
      style="text-wrap:balance;"
    >
      Architecture, Blueprint, and Execution.
    </h1>

    <p class="max-w-2xl text-base leading-relaxed text-[#5c5850]" style="text-wrap:pretty;">
      From our founding department vision to six core builders shipping hands-on workshops and projects together.
    </p>

    <div class="flex items-center gap-3 pt-1" aria-hidden="true">
      <span class="h-[2px] w-14 rounded-full bg-[#0b4cff]"></span>
      <span class="h-[1px] flex-1 bg-[var(--color-border)]"></span>
      <span class="font-mono text-[11px] text-[#5c5850]">
        {Math.round(pageScrollRatio * 100)}%
      </span>
    </div>
  </header>

  <Phase1Architecture />
  <Phase2Blueprint />
  <Phase3Execution />
  <FinalSection />
</div>

<style>
  button:focus-visible {
    outline: 2px solid #0b4cff;
    outline-offset: 2px;
  }
</style>
