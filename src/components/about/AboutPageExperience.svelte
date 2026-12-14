<script lang="ts">
  import { onMount } from 'svelte';
  import AboutArchitectureArt from './AboutArchitectureArt.svelte';
  import AboutBlueprintArt from './AboutBlueprintArt.svelte';
  import AboutInfinityExecution, { type CoreTeamMember } from './AboutInfinityExecution.svelte';
  import AboutWaterBackdrop from './AboutWaterBackdrop.svelte';

  const coreMembers: CoreTeamMember[] = [
    {
      num: '01',
      name: 'Member 1',
      role: 'President',
      image: '/about/member-1.svg',
      bio: 'Leads overall club direction, campus collaborations, and flagship technical initiatives.',
    },
    {
      num: '02',
      name: 'Member 2',
      role: 'Vice President',
      image: '/about/member-2.svg',
      bio: 'Coordinates hands-on workshop tracks, mentor reviews, and session logistics.',
    },
    {
      num: '03',
      name: 'Member 3',
      role: 'Core Team',
      image: '/about/member-3.svg',
      bio: 'Drives technical curriculum design and starter workflows for student builders.',
    },
    {
      num: '04',
      name: 'Member 4',
      role: 'Core Team',
      image: '/about/member-4.svg',
      bio: 'Guides project sprints, engineering demos, and cross-branch participation.',
    },
    {
      num: '05',
      name: 'Member 5',
      role: 'Core Team',
      image: '/about/member-5.svg',
      bio: 'Shapes visual communication, event documentation, and community outreach.',
    },
    {
      num: '06',
      name: 'Member 6',
      role: 'Core Team',
      image: '/about/member-6.svg',
      bio: 'Maintains tooling, session archives, and participant onboarding.',
    },
  ];

  let archActive = $state(false);
  let blueprintActive = $state(false);
  let selectedMemberIdx = $state<number | null>(null);

  let archSectionEl = $state<HTMLElement | null>(null);
  let bpSectionEl = $state<HTMLElement | null>(null);

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('submerged')) {
      params.delete('submerged');
      const cleaned = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}`);
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      archActive = true;
      blueprintActive = true;
      return;
    }

    // Trigger Architecture immediately after submerged arrival
    const archTimer = window.setTimeout(() => {
      archActive = true;
    }, 180);

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === archSectionEl) archActive = true;
          if (entry.target === bpSectionEl) blueprintActive = true;
        }
      },
      { threshold: 0.25 },
    );
    if (archSectionEl) io.observe(archSectionEl);
    if (bpSectionEl) io.observe(bpSectionEl);

    return () => {
      window.clearTimeout(archTimer);
      io.disconnect();
    };
  });
</script>

<AboutWaterBackdrop />

<div class="relative z-10 mx-auto max-w-6xl space-y-20 px-5 py-14 text-[#f5f4f0] sm:px-8 sm:py-20">
  <!-- Opening Editorial Title -->
  <header class="max-w-3xl space-y-4">
    <p class="text-xs font-semibold text-violet-200">Emerging Technologies Club, MVGRCE</p>
    <h1 class="font-display text-4xl font-bold tracking-[-0.03em] text-[#f5f4f0] sm:text-5xl" style="text-wrap:balance;">
      Architecture, Blueprint, and Execution.
    </h1>
    <p class="max-w-2xl text-base leading-relaxed text-violet-100/85" style="text-wrap:pretty;">
      How one founding vision became a living student engineering community — built on open mentorship, shared craft, and six core builders carrying it forward.
    </p>
  </header>

  <!-- Phase 1: Architecture (Ex-HOD Circle + 2D Layered Paper-Cut Art) -->
  <section
    bind:this={archSectionEl}
    aria-label="Architecture: Founding Vision"
    class="grid items-center gap-8 rounded-[20px] border border-white/14 bg-white/[0.05] p-6 sm:p-10 lg:grid-cols-12"
  >
    <div class="flex flex-col items-center text-center lg:col-span-5 lg:items-start lg:text-left">
      <div class="relative">
        <div
          aria-hidden="true"
          class="absolute -inset-2 rounded-full bg-violet-300/20 blur-md"
        ></div>
        <img
          src="/about/ex-hod.svg"
          alt="Ex-HOD portrait placeholder"
          class="relative h-40 w-40 rounded-full border-2 border-violet-200/75 object-cover shadow-[0_12px_32px_rgba(14,4,36,0.45)] sm:h-48 sm:w-48"
        />
      </div>
      <p class="mt-5 text-xs font-semibold text-violet-200">Phase 1: Architecture</p>
      <h2 class="mt-1 font-display text-2xl font-bold tracking-tight text-[#f5f4f0]">
        Where the foundation began
      </h2>
      <p class="mt-2 max-w-md text-sm leading-relaxed text-violet-100/85">
        Our Ex-HOD laid the cornerstone of ETC, creating a space where curiosity turns into real-world engineering and every student has a reason to gather as a community.
      </p>
    </div>

    <div class="lg:col-span-7">
      <AboutArchitectureArt active={archActive} />
    </div>
  </section>

  <!-- Phase 2: Blueprint (HOD Circle + Self-Drawing Blueprint Motion) -->
  <section
    bind:this={bpSectionEl}
    aria-label="Blueprint: Academic Guidance"
    class="grid items-center gap-8 rounded-[20px] border border-white/14 bg-white/[0.05] p-6 sm:p-10 lg:grid-cols-12"
  >
    <div class="flex flex-col items-center text-center lg:col-span-5 lg:items-start lg:text-left">
      <div class="relative">
        <div
          aria-hidden="true"
          class="absolute -inset-2 rounded-full bg-violet-300/20 blur-md"
        ></div>
        <img
          src="/about/hod.svg"
          alt="HOD portrait placeholder"
          class="relative h-40 w-40 rounded-full border-2 border-violet-200/75 object-cover shadow-[0_12px_32px_rgba(14,4,36,0.45)] sm:h-48 sm:w-48"
        />
      </div>
      <p class="mt-5 text-xs font-semibold text-violet-200">Phase 2: Blueprint</p>
      <h2 class="mt-1 font-display text-2xl font-bold tracking-tight text-[#f5f4f0]">
        Turning vision into structure
      </h2>
      <p class="mt-2 max-w-md text-sm leading-relaxed text-violet-100/85">
        Under our HOD’s mentorship, that founding idea matured into a structured technical blueprint with hands-on workshops, mentor-reviewed workflows, and collaborative tracks.
      </p>
    </div>

    <div class="lg:col-span-7">
      <AboutBlueprintArt active={blueprintActive} />
    </div>
  </section>

  <!-- Phase 3: Execution (Scrollable & Auto-Played Infinity Orbit -> Macro Zoom -> 6 Trails) -->
  <section aria-label="Execution: Core Team Reveal">
    <AboutInfinityExecution members={coreMembers} />
  </section>

  <!-- Traditional Leadership Tribute (Ex-HOD & HOD Descriptions) -->
  <section aria-label="Leadership Tribute" class="space-y-6 border-t border-white/14 pt-12">
    <div class="max-w-2xl">
      <h2 class="font-display text-2xl font-bold tracking-tight text-[#f5f4f0] sm:text-3xl">
        Founding &amp; Guiding Leadership
      </h2>
      <p class="mt-2 text-sm text-violet-100/80">
        Honoring the mentorship that sparked the club and sustains its momentum across batches.
      </p>
    </div>

    <div class="grid gap-6 md:grid-cols-2">
      <article class="flex flex-col gap-4 rounded-[16px] border border-white/15 bg-[#230c4f]/75 p-6 transition-colors hover:border-violet-300/40">
        <div class="flex items-center gap-4">
          <img
            src="/about/ex-hod.svg"
            alt="Ex-HOD"
            class="h-16 w-16 shrink-0 rounded-full border border-violet-200/60 object-cover"
          />
          <div>
            <p class="text-xs font-medium text-violet-200">Founder &amp; Former Head of Department</p>
            <h3 class="font-display text-lg font-bold text-[#f5f4f0]">Ex-HOD (Placeholder)</h3>
          </div>
        </div>
        <p class="text-sm leading-relaxed text-violet-100/85">
          Initiated the Emerging Technologies Club to give students a dedicated environment beyond classrooms — encouraging bold experimentation, peer learning, and hands-on building.
        </p>
      </article>

      <article class="flex flex-col gap-4 rounded-[16px] border border-white/15 bg-[#230c4f]/75 p-6 transition-colors hover:border-violet-300/40">
        <div class="flex items-center gap-4">
          <img
            src="/about/hod.svg"
            alt="HOD"
            class="h-16 w-16 shrink-0 rounded-full border border-violet-200/60 object-cover"
          />
          <div>
            <p class="text-xs font-medium text-violet-200">Head of Department, Data Engineering</p>
            <h3 class="font-display text-lg font-bold text-[#f5f4f0]">HOD (Placeholder)</h3>
          </div>
        </div>
        <p class="text-sm leading-relaxed text-violet-100/85">
          Guides the club’s academic alignment, departmental lab support, and structured learning tracks — empowering students to ship industry-relevant workshops and projects.
        </p>
      </article>
    </div>
  </section>

  <!-- Final Section: The 6 Core Circles -->
  <section aria-label="Core Execution Team" class="space-y-8 border-t border-white/14 pt-12">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h2 class="font-display text-2xl font-bold tracking-tight text-[#f5f4f0] sm:text-3xl">
          The Six Executing Today
        </h2>
        <p class="mt-1.5 text-sm text-violet-100/80">
          Select any portrait to read their role in the club.
        </p>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
      {#each coreMembers as member, idx (member.num)}
        {@const selected = selectedMemberIdx === idx}
        <button
          type="button"
          onclick={() => (selectedMemberIdx = selected ? null : idx)}
          aria-expanded={selected}
          class="group flex cursor-pointer flex-col items-center text-center focus:outline-none"
        >
          <div
            class={[
              'relative rounded-full p-1 transition-transform duration-200 group-hover:scale-[1.03]',
              selected
                ? 'ring-2 ring-[#f5f4f0] shadow-[0_0_24px_rgba(221,214,254,0.45)]'
                : 'ring-1 ring-white/25 group-hover:ring-violet-200/70',
            ]}
          >
            <img
              src={member.image}
              alt={`${member.name} — ${member.role}`}
              class="h-24 w-24 rounded-full object-cover sm:h-28 sm:w-28"
            />
            <span class="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-white/30 bg-[#2e1065] text-[10px] font-bold tabular-nums text-[#f5f4f0]">
              {member.num}
            </span>
          </div>
          <span class="mt-3 font-display text-sm font-bold text-[#f5f4f0] group-hover:text-violet-200">
            {member.name}
          </span>
          <span class="mt-0.5 text-xs text-violet-200/85">
            {member.role}
          </span>
        </button>
      {/each}
    </div>

    {#if selectedMemberIdx !== null}
      {@const activeMember = coreMembers[selectedMemberIdx]}
      <div class="etc-mask-reveal mx-auto max-w-2xl rounded-[14px] border border-white/18 bg-[#230c4f]/90 p-5 text-center">
        <p class="text-xs font-semibold text-violet-200">
          {activeMember.num} — {activeMember.role}
        </p>
        <h3 class="mt-1 font-display text-lg font-bold text-[#f5f4f0]">{activeMember.name}</h3>
        <p class="mt-1.5 text-sm leading-relaxed text-violet-100/85">{activeMember.bio}</p>
      </div>
    {/if}
  </section>
</div>

<style>
  button:focus-visible {
    outline: 2px solid #ddd6fe;
    outline-offset: 4px;
    border-radius: 12px;
  }
</style>
