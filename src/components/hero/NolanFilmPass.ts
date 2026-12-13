import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Christopher Nolan / Hoyte van Hoytema inspired filmic finishing pass:
 * - Subtle silver-halide 65mm film grain
 * - Deep optical lens vignette
 * - Bleach-bypass style contrast curve (crushed deep blacks, restrained highlights)
 * - Subtle edge chromatic dispersion
 */
export const NolanFilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrainIntensity: { value: 0.042 },
    uVignetteStrength: { value: 0.58 },
    uContrast: { value: 1.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrainIntensity;
    uniform float uVignetteStrength;
    uniform float uContrast;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float distSq = dot(centered, centered);

      // Micro optical chromatic dispersion at outer frame
      vec2 caOffset = centered * distSq * 0.0045;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // Subtle bleach-bypass S-curve & cool shadow / warm highlight split
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 desaturated = mix(col, vec3(luma), 0.16);
      col = mix(col, desaturated, 0.55);
      col = (col - 0.5) * uContrast + 0.5;
      col = clamp(col, 0.0, 1.0);

      // Deep cool-charcoal shadow floor & subtle warm highlight rolloff
      col += mix(vec3(-0.012, -0.008, 0.004), vec3(0.015, 0.008, -0.008), smoothstep(0.25, 0.85, luma));

      // Optical lens vignette
      float vignette = smoothstep(0.88, 0.18, length(centered));
      col *= mix(1.0 - uVignetteStrength, 1.0, vignette);

      // Fine 65mm film grain
      float grain = (hash12(vUv * 1400.0 + fract(uTime * 17.3)) - 0.5) * uGrainIntensity;
      col += grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export function createNolanFilmPass(): ShaderPass {
  return new ShaderPass(NolanFilmShader);
}
