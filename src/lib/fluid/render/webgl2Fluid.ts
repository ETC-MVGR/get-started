import { LAYER_BACK, LAYER_FRONT } from '../config';
import type { PBFSimulation } from '../sim/pbf';

interface RenderTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

const QUAD_VERTS = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

const SPLAT_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aVel;
uniform vec2 uResolution;
uniform float uPointSize;
out vec2 vVel;
void main() {
  vec2 clip = (aPos / uResolution) * 2.0 - 1.0;
  clip.y = -clip.y;
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = uPointSize;
  vVel = aVel;
}`;

const SPLAT_FRAG = `#version 300 es
precision highp float;
in vec2 vVel;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 3.1);
  vec2 velNorm = clamp(vVel * 0.001, -1.0, 1.0) * 0.5 + 0.5;
  fragColor = vec4(g, velNorm.x * g, velNorm.y * g, g);
}`;

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
out vec2 vUv;
void main() {
  vUv = aQuad * 0.5 + 0.5;
  gl_Position = vec4(aQuad, 0.0, 1.0);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec4 sum = texture(uTex, vUv) * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615) * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615) * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769) * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769) * 0.070270;
  fragColor = sum;
}`;

const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uDensityTex;
uniform sampler2D uHeightTex;
uniform vec2 uTexel;
uniform vec2 uResolution;
uniform float uTime;
uniform float uIsBack;
uniform float uSettleFactor;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float caustics(vec2 uv, float t) {
  vec2 p = uv * 6.5;
  vec2 warp = vec2(noise(p + t * 0.25), noise(p * 1.3 - t * 0.2));
  float c1 = abs(noise(p + warp * 1.4) - 0.5);
  float c2 = abs(noise(p * 1.8 - warp * 1.2 + t * 0.15) - 0.5);
  return pow(1.0 - smoothstep(0.0, 0.22, min(c1, c2)), 2.2);
}

void main() {
  // Sample blurred particle density
  vec4 cSample = texture(uDensityTex, vUv);
  float d = cSample.r;
  float dL = texture(uDensityTex, vUv - vec2(uTexel.x, 0.0)).r;
  float dR = texture(uDensityTex, vUv + vec2(uTexel.x, 0.0)).r;
  float dD = texture(uDensityTex, vUv - vec2(0.0, uTexel.y)).r;
  float dU = texture(uDensityTex, vUv + vec2(0.0, uTexel.y)).r;

  float particleAlpha = smoothstep(0.24, 0.44, d);
  float particleThickness = clamp((d - 0.24) * 1.15, 0.0, 1.0);

  // Sample 1D shallow heightfield for BACK layer
  float hfAlpha = 0.0;
  float hfFoam = 0.0;
  float hfDepth = 0.0;
  float hfSlope = 0.0;

  if (uIsBack > 0.5) {
    vec4 hf = texture(uHeightTex, vec2(vUv.x, 0.5));
    float hNorm = hf.r; // height / viewportHeight
    float hfL = texture(uHeightTex, vec2(clamp(vUv.x - 0.008, 0.0, 1.0), 0.5)).r;
    float hfR = texture(uHeightTex, vec2(clamp(vUv.x + 0.008, 0.0, 1.0), 0.5)).r;
    hfSlope = (hfR - hfL) * 40.0;

    // Gentle settle wave near the end
    float settleWave = uSettleFactor * 0.012 * sin(vUv.x * 14.0 + uTime * 1.6);
    float waterLineY = hNorm + settleWave;
    float distBelow = waterLineY - vUv.y;

    if (waterLineY > 0.002) {
      hfAlpha = smoothstep(-0.004, 0.008, distBelow);
      hfDepth = clamp(distBelow * 2.2, 0.0, 1.0);
      float topBand = 1.0 - smoothstep(0.0, 0.018, abs(distBelow));
      hfFoam = clamp(hf.g * topBand * 1.3 + topBand * 0.22, 0.0, 1.0);
    }
  }

  float alpha = max(particleAlpha, hfAlpha);
  if (alpha < 0.01) discard;

  vec2 grad = vec2(dL - dR, dD - dU);
  vec3 normal = normalize(vec3(grad.x * 3.5 + hfSlope * 0.4, grad.y * 3.5, 0.42));

  // Violet depth-absorption: #B388FF (thin) -> #4A148C (mid) -> #1A0B3D (deep)
  vec3 colThin = vec3(0.702, 0.533, 1.0);
  vec3 colMid  = vec3(0.290, 0.078, 0.549);
  vec3 colDeep = vec3(0.102, 0.043, 0.239);

  float depthT = clamp(max(particleThickness, hfDepth), 0.0, 1.0);
  vec3 baseCol = depthT < 0.45
    ? mix(colThin, colMid, depthT / 0.45)
    : mix(colMid, colDeep, (depthT - 0.45) / 0.55);

  if (uIsBack > 0.5) {
    baseCol *= 0.88; // subtle depth darkening for BACK layer
  }

  // Fake refraction sample offset along normal
  vec2 refractUv = vUv + normal.xy * 0.035;
  float caus = caustics(refractUv, uTime);
  baseCol += vec3(0.38, 0.22, 0.65) * caus * (0.28 + 0.16 * uSettleFactor);

  // Fresnel rim & directional specular
  float fresnel = pow(1.0 - clamp(normal.z, 0.0, 1.0), 2.4);
  vec3 lightDir = normalize(vec3(-0.35, 0.65, 0.68));
  float spec = pow(max(0.0, dot(normal, lightDir)), 28.0);

  // Curvature/velocity foam
  float curvature = length(vec2(dL + dR - 2.0 * d, dD + dU - 2.0 * d));
  float edgeFoam = smoothstep(0.14, 0.36, curvature) * particleAlpha;
  float foam = clamp(max(edgeFoam, hfFoam), 0.0, 1.0);

  vec3 col = baseCol + colThin * fresnel * 0.45 + vec3(0.95, 0.91, 1.0) * spec * 0.55;
  col = mix(col, vec3(0.953, 0.910, 1.0), foam * 0.72);

  float finalAlpha = clamp(alpha * (uIsBack > 0.5 ? 0.93 : 0.86), 0.0, 0.96);
  fragColor = vec4(col, finalAlpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('Unable to create shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'Shader compile error';
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Unable to create program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'Program link error';
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

class SingleCanvasWebGL2 {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  readonly isBack: boolean;

  private splatProg: WebGLProgram;
  private blurProg: WebGLProgram;
  private compProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;
  private particleVao: WebGLVertexArrayObject;
  private posBuf: WebGLBuffer;
  private velBuf: WebGLBuffer;

  private rtA: RenderTarget | null = null;
  private rtB: RenderTarget | null = null;
  private heightTex: WebGLTexture;
  private heightBytes: Uint8Array;

  private posScratch: Float32Array;
  private velScratch: Float32Array;
  private useHalfFloat = false;

  constructor(canvas: HTMLCanvasElement, isBack: boolean, maxParticles: number, hfCols: number) {
    this.canvas = canvas;
    this.isBack = isBack;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    this.useHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));

    this.splatProg = createProgram(gl, SPLAT_VERT, SPLAT_FRAG);
    this.blurProg = createProgram(gl, FULLSCREEN_VERT, BLUR_FRAG);
    this.compProg = createProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);

    this.quadVao = gl.createVertexArray()!;
    this.quadBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD_VERTS, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.particleVao = gl.createVertexArray()!;
    this.posBuf = gl.createBuffer()!;
    this.velBuf = gl.createBuffer()!;
    this.posScratch = new Float32Array(maxParticles * 2);
    this.velScratch = new Float32Array(maxParticles * 2);

    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.posScratch.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.velBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.velScratch.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.heightBytes = new Uint8Array(hfCols * 4);
    this.heightTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hfCols, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.heightBytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private createRT(w: number, h: number): RenderTarget {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const internalFmt = this.useHalfFloat ? gl.RGBA16F : gl.RGBA8;
    const type = this.useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, width: w, height: h };
  }

  private ensureTargets(cssW: number, cssH: number, dpr: number): void {
    const targetW = Math.max(2, Math.round(cssW * dpr));
    const targetH = Math.max(2, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const halfW = Math.max(2, Math.round(targetW * 0.5));
    const halfH = Math.max(2, Math.round(targetH * 0.5));
    if (!this.rtA || this.rtA.width !== halfW || this.rtA.height !== halfH) {
      if (this.rtA) {
        this.gl.deleteFramebuffer(this.rtA.fbo);
        this.gl.deleteTexture(this.rtA.tex);
      }
      if (this.rtB) {
        this.gl.deleteFramebuffer(this.rtB.fbo);
        this.gl.deleteTexture(this.rtB.tex);
      }
      this.rtA = this.createRT(halfW, halfH);
      this.rtB = this.createRT(halfW, halfH);
    }
  }

  render(sim: PBFSimulation, cssW: number, cssH: number, dpr: number, timeSec: number, settleFactor: number): void {
    const gl = this.gl;
    this.ensureTargets(cssW, cssH, dpr);
    const rtA = this.rtA!;
    const rtB = this.rtB!;

    const targetLayer = this.isBack ? LAYER_BACK : LAYER_FRONT;
    let layerCount = 0;
    for (let i = 0; i < sim.count; i += 1) {
      if (sim.layer[i] === targetLayer) {
        const idx = layerCount * 2;
        this.posScratch[idx] = sim.x[i];
        this.posScratch[idx + 1] = sim.y[i];
        this.velScratch[idx] = sim.vx[i];
        this.velScratch[idx + 1] = sim.vy[i];
        layerCount += 1;
      }
    }

    // 1. Splat additive particles into half-res rtA
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtA.fbo);
    gl.viewport(0, 0, rtA.width, rtA.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (layerCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.splatProg);
      gl.uniform2f(gl.getUniformLocation(this.splatProg, 'uResolution'), cssW, cssH);
      gl.uniform1f(
        gl.getUniformLocation(this.splatProg, 'uPointSize'),
        (this.isBack ? 21 : 24) * dpr * 0.5,
      );

      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.posScratch.subarray(0, layerCount * 2));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.velBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.velScratch.subarray(0, layerCount * 2));

      gl.drawArrays(gl.POINTS, 0, layerCount);
      gl.disable(gl.BLEND);
    }

    // 2. Separable blur pass 1 (H: rtA -> rtB) & pass 2 (V: rtB -> rtA)
    gl.useProgram(this.blurProg);
    gl.bindVertexArray(this.quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(gl.getUniformLocation(this.blurProg, 'uTex'), 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, rtB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtA.tex);
    gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uDir'), 1.0 / rtA.width, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, rtA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtB.tex);
    gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uDir'), 0, 1.0 / rtA.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 3. Upload heightfield texture for BACK canvas
    if (this.isBack) {
      const cols = sim.heightfield.columns;
      for (let i = 0; i < cols; i += 1) {
        const hNorm = Math.max(0, Math.min(1, sim.heightfield.height[i] / Math.max(1, cssH)));
        const fNorm = Math.max(0, Math.min(1, sim.heightfield.foam[i]));
        const b = i * 4;
        this.heightBytes[b] = Math.round(hNorm * 255);
        this.heightBytes[b + 1] = Math.round(fNorm * 255);
        this.heightBytes[b + 2] = 0;
        this.heightBytes[b + 3] = 255;
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.heightBytes);
    }

    // 4. Composite final shaded liquid to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, rtA.tex);
    gl.uniform1i(gl.getUniformLocation(this.compProg, 'uDensityTex'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.uniform1i(gl.getUniformLocation(this.compProg, 'uHeightTex'), 1);

    gl.uniform2f(gl.getUniformLocation(this.compProg, 'uTexel'), 1.0 / rtA.width, 1.0 / rtA.height);
    gl.uniform2f(gl.getUniformLocation(this.compProg, 'uResolution'), cssW, cssH);
    gl.uniform1f(gl.getUniformLocation(this.compProg, 'uTime'), timeSec);
    gl.uniform1f(gl.getUniformLocation(this.compProg, 'uIsBack'), this.isBack ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.compProg, 'uSettleFactor'), settleFactor);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  clear(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.splatProg);
    gl.deleteProgram(this.blurProg);
    gl.deleteProgram(this.compProg);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteVertexArray(this.particleVao);
    gl.deleteBuffer(this.quadBuf);
    gl.deleteBuffer(this.posBuf);
    gl.deleteBuffer(this.velBuf);
    gl.deleteTexture(this.heightTex);
    if (this.rtA) {
      gl.deleteFramebuffer(this.rtA.fbo);
      gl.deleteTexture(this.rtA.tex);
    }
    if (this.rtB) {
      gl.deleteFramebuffer(this.rtB.fbo);
      gl.deleteTexture(this.rtB.tex);
    }
  }
}

export class DualCanvasFluidRenderer {
  readonly isWebGL2: boolean;
  private backGL: SingleCanvasWebGL2 | null = null;
  private frontGL: SingleCanvasWebGL2 | null = null;
  private back2D: CanvasRenderingContext2D | null = null;
  private front2D: CanvasRenderingContext2D | null = null;
  private backCanvas: HTMLCanvasElement;
  private frontCanvas: HTMLCanvasElement;

  constructor(
    backCanvas: HTMLCanvasElement,
    frontCanvas: HTMLCanvasElement,
    maxParticles: number,
    hfCols: number,
  ) {
    this.backCanvas = backCanvas;
    this.frontCanvas = frontCanvas;
    try {
      this.backGL = new SingleCanvasWebGL2(backCanvas, true, maxParticles, hfCols);
      this.frontGL = new SingleCanvasWebGL2(frontCanvas, false, maxParticles, hfCols);
      this.isWebGL2 = true;
    } catch {
      this.isWebGL2 = false;
      this.backGL?.dispose();
      this.frontGL?.dispose();
      this.backGL = null;
      this.frontGL = null;
      this.back2D = backCanvas.getContext('2d');
      this.front2D = frontCanvas.getContext('2d');
    }
  }

  render(sim: PBFSimulation, cssW: number, cssH: number, dpr: number, timeSec: number, settleFactor: number): void {
    if (this.isWebGL2 && this.backGL && this.frontGL) {
      this.backGL.render(sim, cssW, cssH, dpr, timeSec, settleFactor);
      this.frontGL.render(sim, cssW, cssH, dpr, timeSec, settleFactor);
      return;
    }

    // 2D Canvas Fallback
    const draw2D = (ctx: CanvasRenderingContext2D | null, canvas: HTMLCanvasElement, isBack: boolean) => {
      if (!ctx) return;
      const w = Math.max(2, Math.round(cssW * dpr));
      const h = Math.max(2, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      if (isBack && sim.heightfield.meanHeight > 1) {
        ctx.fillStyle = 'rgba(74, 20, 140, 0.9)';
        ctx.beginPath();
        ctx.moveTo(0, cssH);
        const cols = sim.heightfield.columns;
        for (let c = 0; c < cols; c += 1) {
          const x = (c / (cols - 1)) * cssW;
          const y = cssH - sim.heightfield.height[c];
          ctx.lineTo(x, y);
        }
        ctx.lineTo(cssW, cssH);
        ctx.closePath();
        ctx.fill();
      }

      const targetLayer = isBack ? LAYER_BACK : LAYER_FRONT;
      ctx.fillStyle = isBack ? 'rgba(74, 20, 140, 0.72)' : 'rgba(179, 136, 255, 0.78)';
      for (let i = 0; i < sim.count; i += 1) {
        if (sim.layer[i] !== targetLayer) continue;
        ctx.beginPath();
        ctx.arc(sim.x[i], sim.y[i], isBack ? 5.2 : 6, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    draw2D(this.back2D, this.backCanvas, true);
    draw2D(this.front2D, this.frontCanvas, false);
  }

  clear(): void {
    if (this.isWebGL2 && this.backGL && this.frontGL) {
      this.backGL.clear();
      this.frontGL.clear();
      return;
    }
    this.back2D?.clearRect(0, 0, this.backCanvas.width, this.backCanvas.height);
    this.front2D?.clearRect(0, 0, this.frontCanvas.width, this.frontCanvas.height);
  }

  dispose(): void {
    this.backGL?.dispose();
    this.frontGL?.dispose();
    this.backGL = null;
    this.frontGL = null;
  }
}
