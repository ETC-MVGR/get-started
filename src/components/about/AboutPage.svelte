<script lang="ts">
  import FinalSection from './FinalSection.svelte';
  import Phase1Architecture from './Phase1Architecture.svelte';
  import Phase2Blueprint from './Phase2Blueprint.svelte';
</script>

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
      Architecture and Blueprint.
    </h1>

    <p class="max-w-2xl text-base leading-relaxed text-[#5c5850]" style="text-wrap:pretty;">
      From our founding department vision to six core builders shipping hands-on workshops and projects together.
    </p>
  </header>

  <Phase1Architecture />
  <Phase2Blueprint />
  <FinalSection />
</div>
