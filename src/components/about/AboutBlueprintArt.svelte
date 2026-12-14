<script lang="ts">
  interface Props {
    active?: boolean;
  }
  let { active = true }: Props = $props();

  let tiltX = $state(0);
  let tiltY = $state(0);

  function handlePointerMove(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    tiltX = -ny * 4.5;
    tiltY = nx * 5.5;
  }

  function handlePointerLeave() {
    tiltX = 0;
    tiltY = 0;
  }
</script>

<!-- Cyanotype Blueprint with Layered Parallax Schematics & White-Chalk ETC Logo + Lettering -->
<div
  class="blueprint-stage relative overflow-hidden rounded-[16px] border border-sky-200/30 bg-[#051b47] shadow-[0_18px_48px_rgba(3,15,44,0.58)]"
  class:is-drawn={active}
  onpointermove={handlePointerMove}
  onpointerleave={handlePointerLeave}
>
  <svg
    viewBox="0 0 640 380"
    class="bp-svg block h-auto w-full select-none"
    style={`transform: perspective(960px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg);`}
    role="img"
    aria-label="Cyanotype architectural blueprint with drifting schematics and white chalk ETC logo and lettering"
  >
    <defs>
      <!-- Radial cyanotype blueprint illumination -->
      <radialGradient id="bp-cyanotype-bg" cx="50%" cy="48%" r="68%">
        <stop offset="0%" stop-color="#1d6de5" />
        <stop offset="46%" stop-color="#0d429e" />
        <stop offset="100%" stop-color="#041944" />
      </radialGradient>

      <!-- Subtle vignette overlay -->
      <radialGradient id="bp-vignette" cx="50%" cy="50%" r="72%">
        <stop offset="55%" stop-color="#031233" stop-opacity="0" />
        <stop offset="100%" stop-color="#020c24" stop-opacity="0.62" />
      </radialGradient>

      <!-- Minor + major architectural blueprint grid -->
      <pattern id="bp-subgrid" width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(186, 230, 253, 0.11)" stroke-width="0.6" />
      </pattern>
      <pattern id="bp-majorgrid" width="64" height="64" patternUnits="userSpaceOnUse">
        <rect width="64" height="64" fill="url(#bp-subgrid)" />
        <path d="M 64 0 L 0 0 0 64" fill="none" stroke="rgba(224, 242, 254, 0.2)" stroke-width="0.95" />
      </pattern>

      <!-- White chalk rough-edge displacement filter -->
      <filter id="etc-chalk-grain" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.45" xChannelSelector="R" yChannelSelector="G" result="chalked" />
        <feDropShadow dx="0" dy="0" stdDeviation="2.2" flood-color="#bae6fd" flood-opacity="0.52" />
      </filter>

      <!-- Chalk hatching pattern for ETC block fill accents -->
      <pattern id="bp-chalk-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="#f8fafc" stroke-opacity="0.28" stroke-width="1.2" />
      </pattern>
    </defs>

    <!-- Cyanotype base & architectural grid -->
    <rect width="640" height="380" fill="url(#bp-cyanotype-bg)" />
    <rect width="640" height="380" fill="url(#bp-majorgrid)" />

    <!-- Far Z-plane drifting architectural floorplan clusters (like reference video depth plates) -->
    <g class="bp-layer-far" opacity="0.34" stroke="#bae6fd" fill="none" stroke-width="0.95">
      <g transform="translate(26, 28)">
        <rect x="0" y="0" width="128" height="78" />
        <line x1="46" y1="0" x2="46" y2="78" />
        <line x1="0" y1="42" x2="128" y2="42" />
        <path d="M 46 22 A 18 18 0 0 1 64 40" stroke-dasharray="3 2" />
        <rect x="86" y="10" width="32" height="22" />
        <circle cx="22" cy="60" r="10" />
      </g>
      <g transform="translate(476, 36)">
        <rect x="0" y="0" width="136" height="86" />
        <line x1="68" y1="0" x2="68" y2="86" />
        <line x1="0" y1="48" x2="68" y2="48" />
        <circle cx="102" cy="44" r="24" stroke-dasharray="4 3" />
        <path d="M 68 62 A 16 16 0 0 0 84 46" />
      </g>
      <g transform="translate(44, 266)">
        <rect x="0" y="0" width="150" height="84" />
        <line x1="54" y1="0" x2="54" y2="84" />
        <line x1="104" y1="0" x2="104" y2="84" />
        <path d="M 16 20 H 42 V 64 H 16 Z" />
        <path d="M 104 28 A 22 22 0 0 1 126 50" stroke-dasharray="3 3" />
      </g>
      <g transform="translate(454, 260)">
        <rect x="0" y="0" width="156" height="88" />
        <line x1="0" y1="38" x2="156" y2="38" />
        <line x1="78" y1="0" x2="78" y2="88" />
        <circle cx="38" cy="64" r="14" />
        <rect x="94" y="50" width="46" height="26" />
      </g>
    </g>

    <!-- Mid Z-plane drifting white-chalk schematic frames & dimension guides -->
    <g class="bp-layer-mid" filter="url(#etc-chalk-grain)" fill="none" stroke="#e0f2fe" stroke-opacity="0.72">
      <!-- Outer blueprint drafting border -->
      <rect x="20" y="18" width="600" height="344" rx="6" stroke-width="1.2" class="bp-draw bp-d1" />
      <rect x="27" y="25" width="586" height="330" rx="4" stroke-width="0.65" stroke-dasharray="8 6" stroke-opacity="0.55" />

      <!-- Corner registration crosshairs -->
      <path d="M 38 36 H 54 M 46 28 V 44" stroke-width="1.2" />
      <path d="M 586 36 H 602 M 594 28 V 44" stroke-width="1.2" />
      <path d="M 38 344 H 54 M 46 336 V 352" stroke-width="1.2" />
      <path d="M 586 344 H 602 M 594 336 V 352" stroke-width="1.2" />

      <!-- Architectural dimension lines flanking the centerpiece -->
      <path d="M 96 76 H 544 M 96 70 V 82 M 544 70 V 82" stroke-width="0.9" stroke-opacity="0.65" class="bp-draw bp-d2" />
      <path d="M 96 306 H 544 M 96 300 V 312 M 544 300 V 312" stroke-width="0.9" stroke-opacity="0.65" class="bp-draw bp-d2" />
      <path d="M 74 110 V 274 M 68 110 H 80 M 68 274 H 80" stroke-width="0.9" stroke-opacity="0.6" class="bp-draw bp-d2" />
      <path d="M 566 110 V 274 M 560 110 H 572 M 560 274 H 572" stroke-width="0.9" stroke-opacity="0.6" class="bp-draw bp-d2" />
    </g>

    <!-- HERO FOCAL CENTER: White Chalk ETC Orbital Logo + Architectural Chalk "ETC" Lettering -->
    <g filter="url(#etc-chalk-grain)">
      <!-- Chalk ETC Atom / Orbital Emblem (left of lettering) -->
      <g transform="translate(184, 190)" fill="none" stroke="#ffffff" stroke-linecap="round">
        <!-- Outer drafting calibration circle -->
        <circle cx="0" cy="0" r="64" stroke="#bae6fd" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="5 5" class="bp-orbit-slow" />
        <circle cx="0" cy="0" r="52" stroke="#f8fafc" stroke-opacity="0.32" stroke-width="0.85" />

        <!-- Three interlocking chalk orbital rings -->
        <ellipse cx="0" cy="0" rx="54" ry="20" stroke="#ffffff" stroke-width="2.4" class="bp-draw bp-d1" />
        <ellipse cx="0" cy="0" rx="54" ry="20" transform="rotate(60)" stroke="#ffffff" stroke-width="2.4" class="bp-draw bp-d2" />
        <ellipse cx="0" cy="0" rx="54" ry="20" transform="rotate(-60)" stroke="#ffffff" stroke-width="2.4" class="bp-draw bp-d3" />

        <!-- Chalk core nucleus & orbital nodes -->
        <circle cx="0" cy="0" r="7.5" fill="#ffffff" fill-opacity="0.92" stroke="#ffffff" stroke-width="1.5" />
        <circle cx="54" cy="0" r="3.2" fill="#e0f2fe" />
        <circle cx="-27" cy="46.8" r="3.2" fill="#e0f2fe" />
        <circle cx="-27" cy="-46.8" r="3.2" fill="#e0f2fe" />
      </g>

      <!-- Architectural White-Chalk "E T C" Letters -->
      <g transform="translate(274, 134)" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
        <!-- Chalk hatch under-fill for structural weight -->
        <path
          d="M 0 0 H 68 V 18 H 20 V 45 H 58 V 63 H 20 V 94 H 68 V 112 H 0 Z"
          fill="url(#bp-chalk-hatch)"
          stroke-width="2.8"
          class="bp-draw bp-d1"
        />
        <!-- E construction extension lines -->
        <path d="M -8 0 H 78 M -8 112 H 78 M 0 -10 V 122" stroke="#bae6fd" stroke-opacity="0.45" stroke-width="0.85" />

        <!-- T -->
        <path
          d="M 88 0 H 164 V 18 H 136 V 112 H 116 V 18 H 88 Z"
          fill="url(#bp-chalk-hatch)"
          stroke-width="2.8"
          class="bp-draw bp-d2"
        />
        <path d="M 126 -10 V 122" stroke="#bae6fd" stroke-opacity="0.4" stroke-width="0.85" stroke-dasharray="3 3" />

        <!-- C -->
        <path
          d="M 248 20 C 238 4, 210 0, 194 14 C 178 28, 178 84, 194 98 C 210 112, 238 108, 248 92 L 232 80 C 225 90, 212 92, 204 82 C 196 72, 196 40, 204 30 C 212 20, 225 22, 232 32 Z"
          fill="url(#bp-chalk-hatch)"
          stroke-width="2.8"
          class="bp-draw bp-d3"
        />
        <circle cx="216" cy="56" r="46" fill="none" stroke="#bae6fd" stroke-opacity="0.32" stroke-width="0.8" stroke-dasharray="4 4" />
      </g>

      <!-- Chalk drafting callout labels -->
      <g fill="#e0f2fe" fill-opacity="0.88" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="9.5" letter-spacing="1.6">
        <text x="106" y="68">BLUEPRINT // REV-02</text>
        <text x="412" y="68">EMERGING TECH CLUB</text>
        <text x="106" y="324">MVGRCE · DATA ENGINEERING</text>
        <text x="456" y="324">CHALK SCHEMATIC</text>
      </g>
    </g>

    <!-- Subtle vignette -->
    <rect width="640" height="380" fill="url(#bp-vignette)" pointer-events="none" />
  </svg>
</div>

<style>
  .bp-svg {
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
  }

  .bp-draw {
    stroke-dasharray: 900;
    stroke-dashoffset: 900;
    transition: stroke-dashoffset 1350ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .bp-d1 {
    transition-delay: 80ms;
  }
  .bp-d2 {
    transition-delay: 260ms;
  }
  .bp-d3 {
    transition-delay: 440ms;
  }
  .blueprint-stage.is-drawn .bp-draw {
    stroke-dashoffset: 0;
  }

  .bp-layer-far {
    animation: bpPanFar 26s ease-in-out infinite alternate;
    will-change: transform;
  }
  .bp-layer-mid {
    animation: bpPanMid 18s ease-in-out infinite alternate;
    will-change: transform;
  }
  .bp-orbit-slow {
    transform-origin: 0 0;
    animation: bpSpinSlow 32s linear infinite;
  }

  @keyframes bpPanFar {
    0% {
      transform: translate3d(-10px, -6px, 0) scale(1.01);
    }
    100% {
      transform: translate3d(12px, 8px, 0) scale(1.03);
    }
  }

  @keyframes bpPanMid {
    0% {
      transform: translate3d(4px, 3px, 0);
    }
    100% {
      transform: translate3d(-5px, -4px, 0);
    }
  }

  @keyframes bpSpinSlow {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bp-svg,
    .bp-draw {
      transition: none;
    }
    .bp-draw {
      stroke-dashoffset: 0;
    }
    .bp-layer-far,
    .bp-layer-mid,
    .bp-orbit-slow {
      animation: none;
    }
  }
</style>
