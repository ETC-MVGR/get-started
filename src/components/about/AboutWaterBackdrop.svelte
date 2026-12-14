<script lang="ts">
  const bubbles = [
    { left: '8%', size: 12, delay: '0s', duration: '14s', opacity: 0.24 },
    { left: '16%', size: 7, delay: '3.2s', duration: '11s', opacity: 0.3 },
    { left: '24%', size: 16, delay: '6.5s', duration: '17s', opacity: 0.18 },
    { left: '35%', size: 9, delay: '1.8s', duration: '12.5s', opacity: 0.28 },
    { left: '48%', size: 14, delay: '4.4s', duration: '16s', opacity: 0.2 },
    { left: '57%', size: 8, delay: '7.5s', duration: '11.5s', opacity: 0.32 },
    { left: '68%', size: 18, delay: '2.1s', duration: '18s', opacity: 0.16 },
    { left: '77%', size: 10, delay: '5.3s', duration: '13s', opacity: 0.26 },
    { left: '86%', size: 13, delay: '0.9s', duration: '15s', opacity: 0.22 },
    { left: '93%', size: 7, delay: '4.9s', duration: '10.5s', opacity: 0.3 },
  ];
</script>

<!-- avoid-ai-design-ignore: C1 (user explicitly requested submerged violet water palette for /about) -->
<div
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 z-0 overflow-hidden"
  style="background: linear-gradient(180deg, #3b0764 0%, #4c1d95 48%, #2e1065 100%);"
>
  <!-- Layered 2D water surface crest at top edge -->
  <svg
    viewBox="0 0 1440 180"
    preserveAspectRatio="none"
    class="water-crest-a absolute inset-x-0 top-0 h-24 w-full opacity-35 sm:h-32"
  >
    <path
      d="M0,74 C240,124 480,26 720,76 C960,126 1200,28 1440,78 L1440,0 L0,0 Z"
      fill="#7c3aed"
    />
  </svg>
  <svg
    viewBox="0 0 1440 180"
    preserveAspectRatio="none"
    class="water-crest-b absolute inset-x-0 top-0 h-20 w-full opacity-25 sm:h-28"
  >
    <path
      d="M0,92 C280,44 520,136 800,82 C1080,28 1280,114 1440,68 L1440,0 L0,0 Z"
      fill="#a78bfa"
    />
  </svg>

  <!-- Rising underwater bubbles -->
  {#each bubbles as b, i (i)}
    <span
      class="about-bubble absolute bottom-[-30px] rounded-full border border-white/35 bg-white/10"
      style={`left:${b.left}; width:${b.size}px; height:${b.size}px; opacity:${b.opacity}; animation-delay:${b.delay}; animation-duration:${b.duration};`}
    ></span>
  {/each}
</div>

<style>
  .about-bubble {
    animation-name: aboutBubbleRise;
    animation-timing-function: linear;
    animation-iteration-count: infinite;
    will-change: transform;
  }

  .water-crest-a {
    animation: waterSwayA 11s ease-in-out infinite;
  }
  .water-crest-b {
    animation: waterSwayB 15s ease-in-out infinite;
  }

  @keyframes waterSwayA {
    0%, 100% { transform: translate3d(0, 0, 0); }
    50% { transform: translate3d(0, 6px, 0); }
  }
  @keyframes waterSwayB {
    0%, 100% { transform: translate3d(0, 4px, 0); }
    50% { transform: translate3d(0, -4px, 0); }
  }

  @keyframes aboutBubbleRise {
    0% {
      transform: translate3d(0, 0, 0) scale(0.92);
    }
    50% {
      transform: translate3d(10px, -55dvh, 0) scale(1);
    }
    100% {
      transform: translate3d(-8px, -112dvh, 0) scale(1.06);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .about-bubble,
    .water-crest-a,
    .water-crest-b {
      animation: none;
    }
    .about-bubble {
      display: none;
    }
  }
</style>
