<script lang="ts">
  interface Props {
    active?: boolean;
  }
  let { active = true }: Props = $props();
</script>

<!-- 2D Layered Paper-Cut Art: Community Pillars, Gathering Amphitheater & Converging Arches -->
<div
  class="papercut-stage relative overflow-hidden rounded-[16px] border border-white/18 bg-[#381373]/75 p-4 shadow-[0_14px_40px_rgba(17,5,44,0.4)] sm:p-6"
  class:is-active={active}
>
  <svg
    viewBox="0 0 520 320"
    class="h-auto w-full"
    role="img"
    aria-label="Layered 2D paper-cut illustration of community foundation arches and gathering tiers"
  >
    <defs>
      <filter id="pc-shadow-1" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#170736" flood-opacity="0.42" />
      </filter>
      <filter id="pc-shadow-2" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#13052e" flood-opacity="0.48" />
      </filter>
      <linearGradient id="pc-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#4c1d95" />
        <stop offset="100%" stop-color="#2e1065" />
      </linearGradient>
    </defs>

    <!-- Back layer: deep twilight violet paper -->
    <rect width="520" height="320" rx="14" fill="url(#pc-sky)" />

    <!-- Paper Layer 1: Distant community dome & rising sun disc -->
    <g class="pc-layer pc-l1" filter="url(#pc-shadow-1)">
      <circle cx="388" cy="88" r="34" fill="#ddd6fe" opacity="0.88" />
      <path d="M0 190 Q130 120 260 170 T520 150 L520 320 L0 320 Z" fill="#5b21b6" />
    </g>

    <!-- Paper Layer 2: Twin Architectural Pillars & Open Bridge -->
    <g class="pc-layer pc-l2" filter="url(#pc-shadow-1)">
      <path
        d="M52 320 L52 130 Q52 108 74 108 L138 108 Q160 108 160 130 L160 320 Z"
        fill="#6d28d9"
      />
      <path
        d="M196 320 L196 92 Q196 70 218 70 L302 70 Q324 70 324 92 L324 320 Z"
        fill="#7c3aed"
      />
      <!-- Open center archway (reason everyone gathers) -->
      <path d="M226 320 L226 168 A34 34 0 0 1 294 168 L294 320 Z" fill="#3b0764" />
      <path
        d="M360 320 L360 140 Q360 118 382 118 L446 118 Q468 118 468 140 L468 320 Z"
        fill="#6d28d9"
      />
    </g>

    <!-- Paper Layer 3: Warm paper-cut terraced steps -->
    <g class="pc-layer pc-l3" filter="url(#pc-shadow-2)">
      <path d="M0 244 C115 212 205 256 315 224 C405 198 465 222 520 210 L520 320 L0 320 Z" fill="#a78bfa" />
    </g>

    <!-- Paper Layer 4: Foreground cream paper community silhouettes & nodes -->
    <g class="pc-layer pc-l4" filter="url(#pc-shadow-2)">
      <path d="M0 278 C140 248 250 288 380 264 C445 252 488 260 520 254 L520 320 L0 320 Z" fill="#f5f4f0" />
      <!-- Connected community beacons -->
      <circle cx="106" cy="256" r="6" fill="#5b21b6" />
      <circle cx="260" cy="242" r="7.5" fill="#4c1d95" />
      <circle cx="414" cy="248" r="6" fill="#5b21b6" />
      <path
        d="M106 256 Q183 222 260 242 T414 248"
        stroke="#7c3aed"
        stroke-width="2"
        stroke-dasharray="5 5"
        fill="none"
      />
    </g>
  </svg>
</div>

<style>
  .pc-layer {
    transition: transform 750ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .papercut-stage:not(.is-active) .pc-l1 {
    transform: translate3d(0, 18px, 0);
  }
  .papercut-stage:not(.is-active) .pc-l2 {
    transform: translate3d(0, 28px, 0);
  }
  .papercut-stage:not(.is-active) .pc-l3 {
    transform: translate3d(0, 38px, 0);
  }
  .papercut-stage:not(.is-active) .pc-l4 {
    transform: translate3d(0, 48px, 0);
  }
  .papercut-stage.is-active .pc-layer {
    transform: translate3d(0, 0, 0);
  }

  @media (prefers-reduced-motion: reduce) {
    .pc-layer {
      transition: none;
      transform: none !important;
    }
  }
</style>
