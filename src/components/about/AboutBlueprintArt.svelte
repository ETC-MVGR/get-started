<script lang="ts">
  interface Props {
    active?: boolean;
  }
  let { active = true }: Props = $props();
</script>

<!-- Self-drawing technical blueprint motion edit -->
<div
  class="blueprint-stage relative overflow-hidden rounded-[16px] border border-violet-300/25 bg-[#1e0b45]/85 p-4 shadow-[0_14px_40px_rgba(17,5,44,0.45)] sm:p-6"
  class:is-drawn={active}
>
  <svg
    viewBox="0 0 520 320"
    class="h-auto w-full"
    role="img"
    aria-label="Self-drawing technical blueprint with drafting arcs and collaborative builder nodes"
  >
    <defs>
      <pattern id="bp-grid" width="26" height="26" patternUnits="userSpaceOnUse">
        <path d="M 26 0 L 0 0 0 26" fill="none" stroke="rgba(221, 214, 254, 0.1)" stroke-width="1" />
      </pattern>
    </defs>

    <rect width="520" height="320" rx="14" fill="#230c4f" />
    <rect width="520" height="320" rx="14" fill="url(#bp-grid)" />

    <!-- Self-drawing architectural blueprint frame & compass arcs -->
    <rect
      x="34"
      y="30"
      width="452"
      height="260"
      rx="10"
      fill="none"
      stroke="#c4b5fd"
      stroke-opacity="0.45"
      stroke-width="1.4"
      class="bp-stroke bp-delay-1"
    />

    <!-- Structural blueprint arches & circuit routes -->
    <path
      d="M 80 245 L 80 125 A 60 60 0 0 1 200 125 L 200 245"
      fill="none"
      stroke="#ede9fe"
      stroke-width="2"
      stroke-linecap="round"
      class="bp-stroke bp-delay-2"
    />
    <path
      d="M 225 245 L 225 95 L 335 95 L 335 245"
      fill="none"
      stroke="#a78bfa"
      stroke-width="1.8"
      stroke-linecap="round"
      class="bp-stroke bp-delay-3"
    />
    <circle
      cx="395"
      cy="155"
      r="48"
      fill="none"
      stroke="#ddd6fe"
      stroke-width="1.6"
      stroke-dasharray="6 5"
      class="bp-spin"
    />
    <circle
      cx="395"
      cy="155"
      r="24"
      fill="none"
      stroke="#f5f4f0"
      stroke-width="1.8"
      class="bp-stroke bp-delay-2"
    />

    <!-- Cross-connecting execution paths -->
    <path
      d="M 60 245 H 460 M 140 65 V 265 M 140 125 L 280 95 L 395 155"
      fill="none"
      stroke="#8b5cf6"
      stroke-width="1.5"
      stroke-linecap="round"
      class="bp-stroke bp-delay-3"
    />

    <!-- Collaborative drafting cursors moving across the blueprint -->
    <g class="bp-cursor-a">
      <circle cx="140" cy="125" r="5" fill="#f5f4f0" />
      <circle cx="140" cy="125" r="10" fill="none" stroke="#c4b5fd" stroke-width="1.3" opacity="0.65" />
    </g>
    <g class="bp-cursor-b">
      <circle cx="280" cy="95" r="5" fill="#ddd6fe" />
      <circle cx="280" cy="95" r="10" fill="none" stroke="#f5f4f0" stroke-width="1.3" opacity="0.55" />
    </g>
    <circle cx="395" cy="155" r="5" fill="#f5f4f0" />
  </svg>
</div>

<style>
  .bp-stroke {
    stroke-dasharray: 1200;
    stroke-dashoffset: 1200;
    transition: stroke-dashoffset 1200ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .bp-delay-2 {
    transition-delay: 180ms;
  }
  .bp-delay-3 {
    transition-delay: 360ms;
  }
  .blueprint-stage.is-drawn .bp-stroke {
    stroke-dashoffset: 0;
  }

  .bp-spin {
    transform-origin: 395px 155px;
    animation: bpOrbit 22s linear infinite;
  }
  .bp-cursor-a {
    animation: bpPulseA 4.6s ease-in-out infinite;
  }
  .bp-cursor-b {
    animation: bpPulseB 5.2s ease-in-out infinite;
  }

  @keyframes bpOrbit {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes bpPulseA {
    0%, 100% { transform: translate(0, 0); }
    50% { transform: translate(56px, -16px); }
  }
  @keyframes bpPulseB {
    0%, 100% { transform: translate(0, 0); }
    50% { transform: translate(-34px, 24px); }
  }

  @media (prefers-reduced-motion: reduce) {
    .bp-stroke {
      stroke-dashoffset: 0;
      transition: none;
    }
    .bp-spin,
    .bp-cursor-a,
    .bp-cursor-b {
      animation: none;
    }
  }
</style>
