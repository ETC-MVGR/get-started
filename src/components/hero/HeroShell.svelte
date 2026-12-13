<script lang="ts">
  import { onMount } from 'svelte';

  export let headline = 'Learn by building. Verify what you ship.';
  export let subheadline =
    'Workshops, hackathons, step-by-step catch-up workflows, mentor-reviewed tasks, and verifiable certificates.';

  type HeroTier = 0 | 1;

  let containerEl: HTMLElement | null = null;
  let activeTier: HeroTier = 0;
  let isVisible = true;
  let pointerX = 0;
  let pointerY = 0;
  let scrollProgress = 0;

  function detectTier(): HeroTier {
    if (typeof window === 'undefined') return 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return 0;

    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    if (nav.connection?.saveData) return 0;
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 2) return 0;

    return 1;
  }

  onMount(() => {
    activeTier = detectTier();

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    if (containerEl) observer.observe(containerEl);

    const onScroll = () => {
      if (!isVisible || activeTier === 0 || !containerEl) return;
      const rect = containerEl.getBoundingClientRect();
      const total = Math.max(rect.height, 1);
      scrollProgress = Math.min(Math.max(-rect.top / total, 0), 1);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  });

  function handlePointerMove(event: PointerEvent) {
    if (activeTier === 0 || !isVisible || !containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  }

  function handlePointerLeave() {
    pointerX = 0;
    pointerY = 0;
  }
</script>

<section
  bind:this={containerEl}
  onpointermove={handlePointerMove}
  onpointerleave={handlePointerLeave}
  aria-label="Hero"
  class="relative isolate flex min-h-[82svh] items-center overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-bg)]"
>
  <div class="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
    <div
      class="absolute inset-0 opacity-35"
      style="background-image: radial-gradient(circle at 70% 35%, rgba(11, 76, 255, 0.12), transparent 55%); transform: translate3d({pointerX * 10}px, {pointerY * 10 - scrollProgress * 24}px, 0);"
    ></div>
  </div>

  <div class="mx-auto grid w-full max-w-6xl gap-12 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:items-center">
    <div class="lg:col-span-7">
      <p class="mb-4 text-xs font-medium text-[var(--color-accent)]">
        Department of Data Engineering, MVGR College of Engineering
      </p>

      <h1 class="font-display text-4xl font-semibold tracking-tight text-[var(--color-text)] sm:text-5xl lg:text-6xl">
        {headline}
      </h1>

      <p class="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
        {subheadline}
      </p>

      <div class="mt-8 flex flex-wrap items-center gap-4">
        <a
          href="/events"
          class="rounded-[10px] bg-[var(--color-text)] px-5 py-2.5 text-sm font-semibold text-[var(--color-bg)] transition-colors hover:bg-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          Explore Events
        </a>
        <a
          href="/workflows"
          class="rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-5 py-2.5 text-sm font-medium text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          Browse Workflows
        </a>
      </div>
    </div>

    <div class="lg:col-span-5">
      <div
        class="relative aspect-[4/3] overflow-hidden rounded-[14px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 shadow-xl"
        style="transform: translate3d({pointerX * -8}px, {pointerY * -8}px, 0); transition: transform 120ms ease-out;"
      >
        <div class="flex h-full flex-col items-center justify-center text-center">
          <img
            src="/brand/etc.jpg"
            alt="ETC Emblem"
            width="140"
            height="140"
            class="h-32 w-32 rounded-[10px] border border-[var(--color-border)] object-cover"
          />
          <p class="mt-4 text-xs font-medium text-[var(--color-text-muted)]">
            Hero stage (Tier {activeTier} active)
          </p>
        </div>
      </div>
    </div>
  </div>
</section>
