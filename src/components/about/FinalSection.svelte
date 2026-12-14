<script lang="ts">
  import { onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';

  let sectionEl = $state<HTMLElement | null>(null);
  let revealed = $state(false);

  onMount(() => {
    if (!sectionEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealed = true;
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          revealed = true;
          io.disconnect();
        }
      },
      { threshold: 0.14 },
    );
    io.observe(sectionEl);
    return () => io.disconnect();
  });
</script>

<section
  bind:this={sectionEl}
  aria-label="Founding Tribute and Core Team"
  class="space-y-14 pb-8"
>
  <!-- Self-Drawing Ornamental Line Divider -->
  <div class="flex items-center justify-center">
    <svg viewBox="0 0 420 36" class="h-9 w-full max-w-md" fill="none" aria-hidden="true">
      <path
        d="M12 18 H158 C176 18 184 6 210 6 C236 6 244 18 262 18 H408"
        stroke="#161513"
        stroke-opacity="0.32"
        stroke-width="1.3"
        class={revealed ? 'flourish-draw' : ''}
      />
      <circle cx="210" cy="18" r="5" fill="#0b4cff" />
      <circle cx="192" cy="18" r="2.5" fill="#9e2f2c" />
      <circle cx="228" cy="18" r="2.5" fill="#9e2f2c" />
    </svg>
  </div>

  <!-- Traditional Serif Editorial Tribute Cards for Faculty Founder & HOD -->
  <div class="grid gap-6 md:grid-cols-2">
    {#each [ABOUT_CONFIG.exHod, ABOUT_CONFIG.hod] as leader, idx (leader.name)}
      <article
        class={[
          'relative overflow-hidden rounded-[18px] border border-[var(--color-border)] bg-white p-7 text-[#161513] shadow-[0_6px_22px_rgba(22,21,19,0.05)] transition-all duration-700 sm:p-8',
          revealed ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
        ].join(' ')}
        style={`transition-delay: ${idx * 140}ms;`}
      >
        <div class="flex items-center gap-4 border-b border-[var(--color-border)] pb-5">
          <img
            src={leader.photo}
            alt={leader.name}
            width="64"
            height="64"
            loading="lazy"
            decoding="async"
            class="h-16 w-16 shrink-0 rounded-full border-2 border-[#0b4cff] bg-white object-cover object-top"
          />
          <div class="min-w-0">
            <p class="text-xs font-semibold text-[#0b4cff]">
              {leader.title}
            </p>
            <h3 class="mt-0.5 font-serif text-2xl font-semibold tracking-[-0.015em] text-[#161513]">
              {leader.name}
            </h3>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5c5850]">
              {#if leader.credentials}
                <span class="font-medium text-[#161513]">{leader.credentials}</span>
              {/if}
              {#if leader.email}
                <a
                  href={`mailto:${leader.email}`}
                  class="rounded-sm underline decoration-[var(--color-border-strong)] underline-offset-2 transition-colors hover:text-[#0b4cff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff]"
                >
                  {leader.email}
                </a>
              {/if}
            </div>
          </div>
        </div>

        <p class="mt-5 font-serif text-[15.5px] leading-relaxed text-[#2f2c27]">
          <span class="float-left mr-2.5 mt-0.5 font-serif text-4xl font-bold leading-none text-[#0b4cff]">
            {leader.bio.charAt(0)}
          </span>
          {leader.bio.slice(1)}
        </p>

        {#if leader.highlights && leader.highlights.length > 0}
          <ul class="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-4">
            {#each leader.highlights as item (item)}
              <li class="rounded-full border border-[var(--color-border)] bg-[#fbfaf7] px-2.5 py-1 text-[11px] font-medium text-[#5c5850]">
                {item}
              </li>
            {/each}
          </ul>
        {/if}
      </article>
    {/each}
  </div>

  <!-- The 6 Core Builders Circles -->
  <div class="space-y-8 rounded-[20px] border border-[var(--color-border)] bg-white p-6 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:p-10">
    <div class="text-center">
      <h2 class="font-display text-3xl font-bold tracking-[-0.025em] text-[#161513]">
        The Six Core Builders
      </h2>
    </div>

    <div class="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
      {#each ABOUT_CONFIG.members as member, idx (member.id)}
        <article
          class={[
            'group flex flex-col items-center text-center transition-all duration-700',
            revealed ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
          ].join(' ')}
          style={`transition-delay: ${idx * 85}ms;`}
        >
          <div class="relative h-28 w-28 rounded-full border border-[var(--color-border)] bg-[#f5f4f0] p-1.5 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-[#0b4cff] group-hover:shadow-[0_12px_28px_rgba(11,76,255,0.16)] sm:h-32 sm:w-32">
            <img
              src={member.photo}
              alt={`${member.name} — ${member.role}`}
              width="120"
              height="120"
              loading="lazy"
              decoding="async"
              class="h-full w-full rounded-full object-cover"
            />
            <span class="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-white bg-[#161513] font-mono text-[11px] font-bold text-white transition-colors duration-200 group-hover:bg-[#0b4cff]">
              {member.id}
            </span>
          </div>
          <h3 class="mt-3.5 font-display text-sm font-bold text-[#161513]">
            {member.name}
          </h3>
          <p class="mt-0.5 text-xs font-medium text-[#5c5850] transition-colors duration-200 group-hover:text-[#0b4cff]">
            {member.role}
          </p>
        </article>
      {/each}
    </div>
  </div>
</section>

<style>
  .flourish-draw {
    stroke-dasharray: 420;
    stroke-dashoffset: 420;
    animation: flourishLine 1.1s ease-out forwards;
  }

  @keyframes flourishLine {
    to {
      stroke-dashoffset: 0;
    }
  }
</style>
