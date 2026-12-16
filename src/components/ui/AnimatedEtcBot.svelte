<script lang="ts">
  /**
   * Articulated Open Peeps–inspired hand-inked SVG companion robot ("ETC Bot").
   * Features independent animated antenna/atom rings, blinking eye tracking,
   * talking LED waveform when a tour step updates, waving arm, and chest hop.
   */
  interface Props {
    mood?: 'wave' | 'point' | 'cheer';
    speaking?: boolean;
    lookX?: number;
    lookY?: number;
    stepKey?: number;
  }

  let {
    mood = 'wave',
    speaking = false,
    lookX = 0,
    lookY = 0,
    stepKey = 0,
  }: Props = $props();

  const eyeTx = $derived(Math.max(-4, Math.min(4, lookX * 4)));
  const eyeTy = $derived(Math.max(-3, Math.min(3, lookY * 3)));
</script>

{#key stepKey}
  <div class="etc-bot-root relative h-full w-full select-none" data-mood={mood}>
    <svg
      viewBox="0 0 220 240"
      class="etc-bot-svg h-full w-full overflow-visible"
      role="img"
      aria-label="Animated ETC Bot character"
    >
      <!-- Ambient tungsten + cobalt aura -->
      <defs>
        <radialGradient id="etcBotGlow" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stop-color="#0b4cff" stop-opacity="0.2" />
          <stop offset="58%" stop-color="#ffd166" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#ffd166" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="110" cy="128" r="84" fill="url(#etcBotGlow)" />

      <!-- Ground shadow (scales softly as bot bobs) -->
      <ellipse cx="106" cy="224" rx="44" ry="8" fill="#161513" fill-opacity="0.14" class="bot-shadow" />

      <g class="bot-rig">
        <!-- Legs & Mustard Boots -->
        <g>
          <rect x="82" y="168" width="14" height="32" rx="6" fill="#fbfaf7" stroke="#161513" stroke-width="2.6" />
          <rect x="114" y="168" width="14" height="32" rx="6" fill="#fbfaf7" stroke="#161513" stroke-width="2.6" />
          <!-- Left boot -->
          <path
            d="M72 204 C72 197, 98 197, 99 205 L100 215 C100 219, 70 219, 70 215 Z"
            fill="#ffd166"
            stroke="#161513"
            stroke-width="2.6"
            stroke-linejoin="round"
          />
          <!-- Right boot -->
          <path
            d="M111 205 C111 197, 138 197, 139 204 L141 215 C141 219, 110 219, 110 215 Z"
            fill="#ffd166"
            stroke="#161513"
            stroke-width="2.6"
            stroke-linejoin="round"
          />
        </g>

        <!-- Mustard Shorts -->
        <path
          d="M74 146 H136 L140 175 C140 177, 115 178, 110 174 L106 164 L102 174 C97 178, 70 177, 70 175 Z"
          fill="#ffd166"
          stroke="#161513"
          stroke-width="2.6"
          stroke-linejoin="round"
        />
        <line x1="105" y1="147" x2="105" y2="165" stroke="#161513" stroke-width="2.2" stroke-linecap="round" />

        <!-- Left Arm (gesturing / pointing when mood === 'point') -->
        <g class="bot-arm-left" style="transform-origin: 73px 115px;">
          <path
            d="M73 114 C56 122, 48 134, 48 148"
            fill="none"
            stroke="#161513"
            stroke-width="14"
            stroke-linecap="round"
          />
          <path
            d="M73 114 C56 122, 48 134, 48 148"
            fill="none"
            stroke="#a6dff2"
            stroke-width="9"
            stroke-linecap="round"
          />
          <circle cx="48" cy="151" r="7.5" fill="#fbfaf7" stroke="#161513" stroke-width="2.5" />
        </g>

        <!-- Cream Chassis & Open Sky-Blue Jacket -->
        <g>
          <rect
            x="76"
            y="102"
            width="58"
            height="48"
            rx="16"
            fill="#fbfaf7"
            stroke="#161513"
            stroke-width="2.6"
          />
          <!-- Left jacket panel -->
          <path
            d="M76 105 C76 100, 88 99, 94 103 L96 149 L74 149 C71 149, 71 122, 76 105 Z"
            fill="#a6dff2"
            stroke="#161513"
            stroke-width="2.6"
            stroke-linejoin="round"
          />
          <!-- Right jacket panel -->
          <path
            d="M134 105 C134 100, 122 99, 116 103 L114 149 L136 149 C139 149, 139 122, 134 105 Z"
            fill="#a6dff2"
            stroke="#161513"
            stroke-width="2.6"
            stroke-linejoin="round"
          />
          <!-- Tiny ETC chest badge -->
          <rect x="99" y="118" width="12" height="9" rx="2.5" fill="#0b4cff" stroke="#161513" stroke-width="1.8" />
        </g>

        <!-- Neck Joint -->
        <rect x="97" y="92" width="16" height="12" rx="4" fill="#ebe8e0" stroke="#161513" stroke-width="2.4" />

        <!-- Articulated Right Arm (waving / cheering) -->
        <g class="bot-arm-right" style="transform-origin: 137px 115px;">
          <path
            d="M137 114 C153 114, 166 98, 171 80"
            fill="none"
            stroke="#161513"
            stroke-width="14"
            stroke-linecap="round"
          />
          <path
            d="M137 114 C153 114, 166 98, 171 80"
            fill="none"
            stroke="#a6dff2"
            stroke-width="9"
            stroke-linecap="round"
          />
          <circle cx="172" cy="76" r="8" fill="#fbfaf7" stroke="#161513" stroke-width="2.5" />
          <path d="M169 72 L166 64 M173 70 L174 62 M177 73 L182 67" stroke="#161513" stroke-width="2.2" stroke-linecap="round" />
        </g>

        <!-- Head Group (tilts & tracks look target) -->
        <g class="bot-head" style="transform-origin: 105px 72px;">
          <!-- Atom-Bulb Antenna -->
          <g class="bot-antenna">
            <line x1="105" y1="36" x2="105" y2="26" stroke="#161513" stroke-width="2.8" stroke-linecap="round" />
            <g class="bot-atom" style="transform-origin: 105px 19px;">
              <ellipse cx="105" cy="19" rx="14" ry="5.5" fill="none" stroke="#0b4cff" stroke-width="1.6" transform="rotate(-24 105 19)" />
              <ellipse cx="105" cy="19" rx="14" ry="5.5" fill="none" stroke="#0b4cff" stroke-width="1.6" transform="rotate(36 105 19)" />
            </g>
            <circle cx="105" cy="19" r="7.5" fill="#ffd166" stroke="#161513" stroke-width="2.2" class="bot-bulb" />
          </g>

          <!-- Ear pods -->
          <rect x="58" y="54" width="10" height="22" rx="5" fill="#ffd166" stroke="#161513" stroke-width="2.4" />
          <rect x="142" y="54" width="10" height="22" rx="5" fill="#ffd166" stroke="#161513" stroke-width="2.4" />

          <!-- Outer Head Shell -->
          <rect x="65" y="36" width="80" height="58" rx="22" fill="#fbfaf7" stroke="#161513" stroke-width="2.8" />

          <!-- LED Visor -->
          <rect x="74" y="45" width="62" height="40" rx="13" fill="#141926" stroke="#161513" stroke-width="2" />

          <!-- Eye & Mouth LED Expression (translates smoothly with gaze) -->
          <g style={`transform: translate(${eyeTx}px, ${eyeTy}px); transition: transform 280ms ease-out;`}>
            <g class="bot-eyes" style="transform-origin: 105px 60px;">
              {#if mood === 'cheer'}
                <path d="M84 62 Q90 54 96 62" fill="none" stroke="#4f86ff" stroke-width="3.6" stroke-linecap="round" />
                <path d="M114 62 Q120 54 126 62" fill="none" stroke="#4f86ff" stroke-width="3.6" stroke-linecap="round" />
              {:else if mood === 'point'}
                <circle cx="90" cy="60" r="4.5" fill="#4f86ff" />
                <circle cx="120" cy="60" r="4.5" fill="#4f86ff" />
                <circle cx="91.5" cy="58.5" r="1.5" fill="#ffffff" />
                <circle cx="121.5" cy="58.5" r="1.5" fill="#ffffff" />
              {:else}
                <path d="M84 61 C86 55, 94 55, 96 61" fill="none" stroke="#4f86ff" stroke-width="3.6" stroke-linecap="round" />
                <path d="M114 61 C116 55, 124 55, 126 61" fill="none" stroke="#4f86ff" stroke-width="3.6" stroke-linecap="round" />
              {/if}
            </g>

            <!-- Mouth: talking LED equalizer bars or friendly smile -->
            {#if speaking}
              <g class="bot-talk-bars">
                <rect x="95" y="70" width="4" height="7" rx="2" fill="#ffd166" class="bar-1" />
                <rect x="103" y="68" width="4" height="10" rx="2" fill="#4f86ff" class="bar-2" />
                <rect x="111" y="70" width="4" height="7" rx="2" fill="#ffd166" class="bar-3" />
              </g>
            {:else}
              <path
                d="M97 71 Q105 78 113 71"
                fill="none"
                stroke="#4f86ff"
                stroke-width="3.2"
                stroke-linecap="round"
              />
            {/if}
          </g>
        </g>
      </g>
    </svg>
  </div>
{/key}

<style>
  @keyframes botBob {
    0%, 100% { transform: translate3d(0, 0, 0); }
    50% { transform: translate3d(0, -6px, 0); }
  }

  @keyframes botHop {
    0% { transform: scale(0.92, 1.08) translateY(8px); }
    45% { transform: scale(1.05, 0.96) translateY(-6px); }
    100% { transform: scale(1, 1) translateY(0); }
  }

  @keyframes shadowBreath {
    0%, 100% { transform: scaleX(1); opacity: 0.14; }
    50% { transform: scaleX(0.86); opacity: 0.09; }
  }

  @keyframes armWave {
    0%, 100% { transform: rotate(0deg); }
    25% { transform: rotate(-16deg); }
    60% { transform: rotate(10deg); }
  }

  @keyframes armPoint {
    0%, 100% { transform: rotate(38deg); }
    50% { transform: rotate(48deg); }
  }

  @keyframes headTilt {
    0%, 100% { transform: rotate(-2deg); }
    50% { transform: rotate(2.5deg); }
  }

  @keyframes atomSpin {
    to { transform: rotate(360deg); }
  }

  @keyframes botBlink {
    0%, 92%, 100% { transform: scaleY(1); }
    96% { transform: scaleY(0.12); }
  }

  @keyframes talkEqualizer {
    0%, 100% { transform: scaleY(0.55); }
    50% { transform: scaleY(1.25); }
  }

  .bot-rig {
    animation:
      botHop 460ms cubic-bezier(0.22, 1, 0.36, 1) 1,
      botBob 2.8s ease-in-out 460ms infinite;
    transform-origin: 106px 214px;
  }

  .bot-shadow {
    animation: shadowBreath 2.8s ease-in-out infinite;
    transform-origin: 106px 224px;
  }

  .bot-arm-right {
    animation: armWave 1.35s ease-in-out infinite;
  }

  .etc-bot-root[data-mood='point'] .bot-arm-left {
    animation: armPoint 1.5s ease-in-out infinite;
  }

  .bot-head {
    animation: headTilt 3.4s ease-in-out infinite;
  }

  .bot-atom {
    animation: atomSpin 6s linear infinite;
  }

  .bot-eyes {
    animation: botBlink 4.2s ease-in-out infinite;
  }

  .bot-talk-bars rect {
    transform-origin: center 73px;
    animation: talkEqualizer 320ms ease-in-out infinite;
  }

  .bot-talk-bars .bar-2 {
    animation-delay: 110ms;
  }

  .bot-talk-bars .bar-3 {
    animation-delay: 220ms;
  }

  @media (prefers-reduced-motion: reduce) {
    .bot-rig,
    .bot-shadow,
    .bot-arm-right,
    .bot-arm-left,
    .bot-head,
    .bot-atom,
    .bot-eyes,
    .bot-talk-bars rect {
      animation: none !important;
    }
  }
</style>
