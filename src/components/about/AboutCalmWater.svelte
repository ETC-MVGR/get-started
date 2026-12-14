<script lang="ts">
  const bubbles = [
    { left: '7%', size: 10, delay: '0s', duration: '15s', opacity: 0.24 },
    { left: '15%', size: 6, delay: '2.6s', duration: '12s', opacity: 0.28 },
    { left: '24%', size: 14, delay: '5.8s', duration: '18s', opacity: 0.18 },
    { left: '34%', size: 8, delay: '1.4s', duration: '13s', opacity: 0.26 },
    { left: '46%', size: 12, delay: '4.1s', duration: '16s', opacity: 0.2 },
    { left: '56%', size: 7, delay: '7.2s', duration: '11.5s', opacity: 0.3 },
    { left: '67%', size: 16, delay: '2.0s', duration: '19s', opacity: 0.16 },
    { left: '76%', size: 9, delay: '4.9s', duration: '13.5s', opacity: 0.25 },
    { left: '85%', size: 11, delay: '0.8s', duration: '15.5s', opacity: 0.22 },
    { left: '92%', size: 6, delay: '3.7s', duration: '11s', opacity: 0.28 },
  ];
</script>

<div aria-hidden="true" class="about-calm-bg pointer-events-none fixed inset-0 z-0 overflow-hidden">
  {#each bubbles as b, i (i)}
    <span
      class="about-calm-bubble absolute bottom-[-24px] rounded-full border border-white/30 bg-white/10"
      style={`left:${b.left}; width:${b.size}px; height:${b.size}px; opacity:${b.opacity}; animation-delay:${b.delay}; animation-duration:${b.duration};`}
    ></span>
  {/each}
</div>

<style>
  .about-calm-bg {
    /* avoid-ai-design-ignore: C1 */
    background: linear-gradient(180deg, #4c1d95 0%, #3b0764 58%, #2e1065 100%);
  }

  .about-calm-bubble {
    animation-name: calmBubbleRise;
    animation-timing-function: linear;
    animation-iteration-count: infinite;
    will-change: transform;
  }

  @keyframes calmBubbleRise {
    0% {
      transform: translate3d(0, 0, 0) scale(0.9);
    }
    50% {
      transform: translate3d(8px, -54dvh, 0) scale(1);
    }
    100% {
      transform: translate3d(-6px, -110dvh, 0) scale(1.05);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .about-calm-bubble {
      display: none;
      animation: none;
    }
  }
</style>
