<script lang="ts">
  import { onMount } from 'svelte';
  import { ABOUT_CONFIG } from '../../lib/about/about.config';
  import { createHybridPhaseController } from '../../lib/about/hybridEngine';

  let sectionEl = $state<HTMLElement | null>(null);
  let progress = $state(0);
  let selectedId = $state<number>(1);

  const memberMeta: Record<number, { track: string; summary: string }> = {
    1: {
      track: 'Club Direction & Partnerships',
      summary: 'Sets the semester roadmap, coordinates faculty reviews, and opens every flagship workshop.',
    },
    2: {
      track: 'Operations & Track Delivery',
      summary: 'Keeps technical tracks on schedule, pairs mentors with student teams, and runs live logistics.',
    },
    3: {
      track: 'AI & Agentic Systems',
      summary: 'Builds hands-on LLM labs, prompt-to-production templates, and evaluation sandboxes.',
    },
    4: {
      track: 'Full-Stack Web & Cloud',
      summary: 'Maintains club web tooling, deployment pipelines, and interactive participant starter kits.',
    },
    5: {
      track: 'Data & Engineering Workflows',
      summary: 'Authors step-by-step catch-up guides and structured lab checkpoints for every edition.',
    },
    6: {
      track: 'Design & Motion Craft',
      summary: 'Shapes visual identity, stage graphics, and clear documentation across all club releases.',
    },
  };

  // Coordinates around the central hub (280, 196) in SVG space (560 x 392)
  const nodePositions = [
    { id: 1, x: 280, y: 56 },
    { id: 2, x: 432, y: 126 },
    { id: 3, x: 432, y: 266 },
    { id: 4, x: 280, y: 336 },
    { id: 5, x: 128, y: 266 },
    { id: 6, x: 128, y: 126 },
  ];

  onMount(() => {
    if (!sectionEl) return;
    return createHybridPhaseController({
      element: sectionEl,
      onProgress: (p) => {
        progress = p;
      },
    });
  });

  const drawRatio = $derived(Math.min(1, Math.max(0.08, progress * 1.35)));
  const activeMember = $derived(
    ABOUT_CONFIG.members.find((m) => m.id === selectedId) ?? ABOUT_CONFIG.members[0],
  );
  const activeMeta = $derived(memberMeta[selectedId] ?? memberMeta[1]);
</script>

<section
  bind:this={sectionEl}
  aria-label={ABOUT_CONFIG.phases.execution.chip}
  class="relative overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-white p-6 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:p-10"
>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <span class="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[#f5f4f0] px-3.5 py-1 text-xs font-semibold text-[#161513]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#0b4cff]" aria-hidden="true"></span>
      {ABOUT_CONFIG.phases.execution.chip}
    </span>
    <span class="font-mono text-xs text-[#5c5850]">
      {Math.round(progress * 100)}%
    </span>
  </div>

  <div class="max-w-2xl space-y-2">
    <h2 class="font-display text-2xl font-bold tracking-[-0.025em] text-[#161513] sm:text-3xl" style="text-wrap:balance;">
      {ABOUT_CONFIG.phases.execution.title}
    </h2>
    <p class="text-sm leading-relaxed text-[#5c5850]" style="text-wrap:pretty;">
      {ABOUT_CONFIG.phases.execution.subtitle}
    </p>
  </div>

  <!-- Kinetic Execution Relay Stage -->
  <div class="mt-8 grid items-center gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
    <!-- Left: Interactive Hexagonal Orbital Switchboard -->
    <div class="relative overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[#fbfaf7] p-3 sm:p-4">
      <svg
        viewBox="0 0 560 392"
        class="h-auto w-full select-none"
        role="img"
        aria-label="Execution switchboard linking Ex-HOD and HOD vision to six core builders"
      >
        <!-- Precision orbital calibration rings rotating with scroll -->
        <g transform="translate(280, 196)">
          <circle
            r="146"
            fill="none"
            stroke="#161513"
            stroke-opacity="0.09"
            stroke-width="1"
            stroke-dasharray="6 10"
            transform={`rotate(${(progress * 60).toFixed(1)})`}
          />
          <circle
            r="98"
            fill="none"
            stroke="#0b4cff"
            stroke-opacity="0.18"
            stroke-width="1.2"
            stroke-dasharray="14 10"
            transform={`rotate(${(-progress * 90).toFixed(1)})`}
          />
          <circle r="44" fill="#ffffff" stroke="#161513" stroke-opacity="0.14" stroke-width="1.4" />
          <text
            x="0"
            y="-4"
            text-anchor="middle"
            fill="#0b4cff"
            font-size="9"
            font-weight="700"
            font-family="monospace"
            letter-spacing="1.5"
          >
            RELAY
          </text>
          <text
            x="0"
            y="11"
            text-anchor="middle"
            fill="#161513"
            font-size="11"
            font-weight="700"
            font-family="sans-serif"
          >
            6 CORE
          </text>
        </g>

        <!-- Conduit paths from Center Hub to each of the 6 Core Builder nodes -->
        {#each nodePositions as pos (pos.id)}
          {@const isActive = selectedId === pos.id}
          {@const pathD = `M 280 196 L ${pos.x} ${pos.y}`}
          {@const dashLen = 170}
          <path
            d={pathD}
            fill="none"
            stroke={isActive ? '#0b4cff' : '#161513'}
            stroke-opacity={isActive ? '0.88' : '0.16'}
            stroke-width={isActive ? '2.4' : '1.3'}
            stroke-dasharray={dashLen}
            stroke-dashoffset={dashLen * (1 - drawRatio)}
          />
          {#if isActive}
            <circle r="4" fill="#9e2f2c">
              <animateMotion dur="1.8s" repeatCount="indefinite" path={pathD} />
            </circle>
          {/if}
        {/each}

        <!-- Outer Hexagon Perimeter -->
        <polygon
          points="280,56 432,126 432,266 280,336 128,266 128,126"
          fill="none"
          stroke="#161513"
          stroke-opacity="0.1"
          stroke-width="1"
          stroke-dasharray="4 6"
        />

        <!-- Interactive 6 Core Builder Nodes -->
        {#each nodePositions as pos (pos.id)}
          {@const member = ABOUT_CONFIG.members.find((m) => m.id === pos.id)}
          {@const isActive = selectedId === pos.id}
          <g
            transform={`translate(${pos.x}, ${pos.y})`}
            class="cursor-pointer"
            role="button"
            tabindex="0"
            aria-label={`Inspect ${member?.name ?? `Member ${pos.id}`}`}
            aria-pressed={isActive}
            onclick={() => (selectedId = pos.id)}
            onkeydown={(ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                selectedId = pos.id;
              }
            }}
          >
            <circle
              r={isActive ? 28 : 23}
              fill={isActive ? '#0b4cff' : '#ffffff'}
              stroke={isActive ? '#0b4cff' : '#161513'}
              stroke-opacity={isActive ? '1' : '0.24'}
              stroke-width="1.8"
            />
            <text
              x="0"
              y="-2"
              text-anchor="middle"
              dominant-baseline="central"
              fill={isActive ? '#ffffff' : '#161513'}
              font-size="13"
              font-weight="700"
              font-family="monospace"
            >
              0{pos.id}
            </text>
            <text
              x="0"
              y={pos.y < 196 ? -36 : 38}
              text-anchor="middle"
              fill={isActive ? '#0b4cff' : '#5c5850'}
              font-size="10.5"
              font-weight={isActive ? '700' : '600'}
              font-family="sans-serif"
            >
              {member?.role ?? 'Core Member'}
            </text>
          </g>
        {/each}
      </svg>
    </div>

    <!-- Right: Leadership Source Bridge + Active Builder Spotlight -->
    <div class="space-y-5">
      <!-- Ex-HOD + HOD Source Bridge -->
      <div class="rounded-[16px] border border-[var(--color-border)] bg-[#fbfaf7] p-5">
        <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5c5850]">
          Founding Relay
        </p>
        <div class="mt-4 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <img
              src={ABOUT_CONFIG.exHod.photo}
              alt={ABOUT_CONFIG.exHod.name}
              width="48"
              height="48"
              loading="lazy"
              decoding="async"
              class="h-12 w-12 rounded-full border-2 border-[#0b4cff] object-cover"
            />
            <div>
              <p class="font-display text-sm font-bold text-[#161513]">Ex-HOD</p>
              <p class="text-[11px] text-[#5c5850]">Architecture</p>
            </div>
          </div>

          <div class="flex-1 px-2" aria-hidden="true">
            <div class="relative h-[2px] w-full bg-[var(--color-border-strong)]">
              <div
                class="absolute left-0 top-0 h-full bg-[#0b4cff] transition-all duration-150"
                style={`width:${Math.round(drawRatio * 100)}%`}
              ></div>
            </div>
          </div>

          <div class="flex items-center gap-3 text-right">
            <div>
              <p class="font-display text-sm font-bold text-[#161513]">HOD</p>
              <p class="text-[11px] text-[#5c5850]">Blueprint</p>
            </div>
            <img
              src={ABOUT_CONFIG.hod.photo}
              alt={ABOUT_CONFIG.hod.name}
              width="48"
              height="48"
              loading="lazy"
              decoding="async"
              class="h-12 w-12 rounded-full border-2 border-[#161513] object-cover"
            />
          </div>
        </div>
      </div>

      <!-- Active Core Builder Spotlight Card -->
      <div class="rounded-[16px] border border-[var(--color-border)] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,19,0.04)]">
        <div class="flex items-center gap-4">
          <img
            src={activeMember.photo}
            alt={activeMember.name}
            width="64"
            height="64"
            class="h-16 w-16 rounded-full border-2 border-[#0b4cff] object-cover"
          />
          <div>
            <span class="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0b4cff]">
              Builder 0{activeMember.id} · {activeMember.role}
            </span>
            <h3 class="mt-0.5 font-display text-xl font-bold tracking-[-0.02em] text-[#161513]">
              {activeMember.name}
            </h3>
            <p class="text-xs font-medium text-[#5c5850]">{activeMeta.track}</p>
          </div>
        </div>

        <p class="mt-4 text-sm leading-relaxed text-[#5c5850]">
          {activeMeta.summary}
        </p>

        <!-- Quick 1..6 Selector Strip -->
        <div class="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-4">
          {#each ABOUT_CONFIG.members as member (member.id)}
            <button
              type="button"
              onclick={() => (selectedId = member.id)}
              class={[
                'cursor-pointer rounded-[8px] border px-2.5 py-1 font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b4cff]',
                selectedId === member.id
                  ? 'border-[#0b4cff] bg-[#0b4cff] text-white'
                  : 'border-[var(--color-border)] bg-[#fbfaf7] text-[#161513] hover:border-[#0b4cff]',
              ].join(' ')}
            >
              0{member.id} · {member.name}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </div>
</section>
