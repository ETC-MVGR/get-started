/**
 * Light-Theme Awwwards GLSL Shaders:
 * 1. Gravitational-lensing Black Hole Singularity tearing open a warm #F5F4F0 gallery canvas
 * 2. Rigid Hasselblad-grade Arm Cutout Shader with true 3D Vertex Z-Relief (thumb closest)
 *    & studio light normal shading — zero UV warping / zero finger distortion on mouse move.
 */

export const BLACK_HOLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`;

export const BLACK_HOLE_FRAGMENT = /* glsl */ `
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uSingularity; // 0..1 as fingers converge
  uniform float uBlast;       // 0..1..0 full-screen touch light blast
  uniform vec2 uPointer;      // normalized -1..1
  uniform float uVisibility;  // dissolves cleanly after blast -> editorial light canvas
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float portraitZoom = aspect < 0.85 ? 0.85 / max(aspect, 0.45) : 1.0;
    float mobileDamp = aspect < 0.85 ? 0.62 : 1.0;
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * portraitZoom;
    p += uPointer * 0.015;

    float dist = length(p);
    vec2 dir = p / max(dist, 0.0001);

    // Warm Swiss architectural gallery paper (#F5F4F0)
    vec3 paperBg = vec3(0.961, 0.957, 0.941);
    float vis = clamp(uVisibility, 0.0, 1.0);

    // Demand fast-path: skip grid/lensing/4-octave fbm entirely once canvas settles into pure paper (s >= 0.55)
    if (vis < 0.004 && uBlast < 0.004) {
      gl_FragColor = vec4(paperBg, 1.0);
      return;
    }

    // Gravitational lensing warp bending fine architectural coordinate grid near center
    float horizonR = mix(0.04, 0.165, uSingularity);
    float lensStrength = (0.014 + uSingularity * 0.045) * vis;
    vec2 warpedP = p - dir * (lensStrength / (dist + 0.07));

    // Architectural dot-matrix coordinates (subtle editorial grid bent by singularity lens)
    vec2 gridUv = warpedP * 14.0;
    vec2 gridCell = abs(fract(gridUv) - 0.5);
    float dotMask = smoothstep(0.065, 0.025, length(gridCell));
    float gridFade = smoothstep(1.15, 0.08, dist) * vis * 0.24;
    vec3 col = paperBg - vec3(0.24) * dotMask * gridFade;

    vec3 cobalt = vec3(0.043, 0.298, 1.0);
    if (vis > 0.004) {
      // Swirling dark obsidian + cobalt accretion disk embedded in light paper;
      // bound costly atan + 4-octave fbm strictly to the disk's active optical radius
      vec2 diskP = vec2(p.x * 0.88 - p.y * 0.24, (p.y * 0.88 + p.x * 0.24) * 2.35);
      float diskDist = length(diskP);
      if (diskDist < horizonR * 3.85) {
        float angle = atan(diskP.y, diskP.x);
        float spin = uTime * (0.85 + uSingularity * 2.4) + 2.1 / (diskDist + 0.12);

        float swirl = fbm(vec2(diskDist * 8.5 - uTime * 1.1, angle * 2.0 + spin));
        float ringBand = exp(-pow((diskDist - horizonR * 1.75) * 6.5, 2.0));
        float outerBand = exp(-pow((diskDist - horizonR * 2.4) * 3.8, 2.0));

        vec3 darkVoid = vec3(0.018, 0.020, 0.028);
        float accretionAlpha = clamp((ringBand * 0.88 + outerBand * 0.42) * (0.45 + 0.55 * swirl), 0.0, 0.94);
        vec3 accretionTone = mix(darkVoid, cobalt, (0.4 + 0.5 * swirl) * mix(0.72, 1.0, mobileDamp));
        col = mix(col, accretionTone, accretionAlpha * (0.42 + uSingularity * 0.58) * vis);
      }

      // Pure pitch-black event horizon void tearing open center of the light canvas from 0%
      if (dist < horizonR * 1.65) {
        float horizonMask = mix(1.0, smoothstep(horizonR * 0.82, horizonR * 1.04, dist), vis);
        col = mix(vec3(0.012, 0.014, 0.020), col, horizonMask);

        // Sharp luminous cobalt-white Einstein photon ring around the black void
        float photonRing = exp(-pow((dist - horizonR * 1.08) * 38.0, 2.0));
        col += mix(cobalt, vec3(0.92, 0.96, 1.0), 0.55) * photonRing * (0.85 + uSingularity * 0.8) * vis * mobileDamp;
      }
    }

    // Soft blast flash into pure white gallery radiance
    float blastWave = exp(-pow((dist - uBlast * 1.6) * 4.5, 2.0)) * uBlast;
    float fullFlash = smoothstep(0.05, 0.95, uBlast);
    col = mix(col, vec3(1.0), clamp(blastWave * 0.75 + fullFlash, 0.0, 1.0));

    // Gentle paper edge warmth
    float vig = smoothstep(1.25, 0.35, dist);
    col *= mix(0.955, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ARM_LAYER_VERTEX = /* glsl */ `
  uniform sampler2D uDepthMap;
  uniform float uDepthScale;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDepth;

  void main() {
    vUv = uv;
    float d = texture2D(uDepthMap, uv).r;
    vDepth = d;
    // True 3D Z vertex displacement on subdivided mesh (thumb=1.0 protrudes closest toward viewer;
    // keeps UV mapping 100% rigid so fingers never rubber-warp when mouse moves!)
    vec3 displaced = position + vec3(0.0, 0.0, d * uDepthScale);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ARM_LAYER_FRAGMENT = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uParallax;
  uniform float uSingularity;
  uniform float uOpacity;
  uniform float uBlast;
  uniform vec3 uRimTint;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDepth;

  void main() {
    // 100% rigid UV sampling — ZERO per-pixel UV rubber-sheeting when moving mouse!
    vec4 base = texture2D(uColorMap, vUv);
    float alpha = smoothstep(0.06, 0.94, base.a) * uOpacity;
    if (alpha < 0.01) discard;

    // Chromatic singularity pull strictly driven by radial proximity & scroll;
    // skip extra texture taps on peripheral / resting pixels where dispersion is imperceptible.
    float dist = length(vWorldPos.xy);
    float coreWeight = smoothstep(0.08, 0.4, vDepth) * smoothstep(0.75, 0.98, base.a);
    float ca = (0.0005 + uSingularity * 0.0065) * exp(-dist * 1.4) * coreWeight;
    vec3 col = base.rgb;
    if (ca > 0.0008) {
      vec2 toCore = normalize(-vWorldPos.xy + vec2(0.0001));
      vec4 sR = texture2D(uColorMap, clamp(vUv + toCore * ca, 0.001, 0.999));
      vec4 sB = texture2D(uColorMap, clamp(vUv - toCore * ca, 0.001, 0.999));
      col.r = mix(base.r, sR.r, smoothstep(0.75, 0.98, sR.a));
      col.b = mix(base.b, sB.b, smoothstep(0.75, 0.98, sB.a));
    }

    // Subtle 3D directional lighting from anatomical depth normal — skipped where smoothstep(0.65, 0.98, vDepth) == 0
    if (vDepth > 0.63) {
      float eps = 0.004;
      float dx = texture2D(uDepthMap, clamp(vUv + vec2(eps, 0.0), 0.0, 1.0)).r - vDepth;
      float dy = texture2D(uDepthMap, clamp(vUv + vec2(0.0, eps), 0.0, 1.0)).r - vDepth;
      vec3 normal = normalize(vec3(-dx * 6.0, -dy * 6.0, 1.0));
      vec3 lightDir = normalize(vec3(uParallax.x * 0.55 - 0.15, uParallax.y * 0.45 + 0.35, 0.85));
      float spec = pow(max(dot(normal, lightDir), 0.0), 8.0) * smoothstep(0.65, 0.98, vDepth);
      col += vec3(0.08, 0.12, 0.18) * spec * 0.35;
    }

    // Subtle cobalt/silver rim light facing the central black hole
    float edgeBand = smoothstep(0.58, 0.16, vDepth) * smoothstep(0.04, 0.25, vDepth);
    float prox = exp(-dist * 1.65) * (0.14 + uSingularity * 0.65);
    col += uRimTint * edgeBand * prox;

    // Full light blast wash
    col = mix(col, vec3(1.0), clamp(uBlast * 1.1, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;
