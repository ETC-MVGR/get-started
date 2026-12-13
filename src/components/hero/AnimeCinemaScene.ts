import * as THREE from 'three';
import {
  ANIME_SHOTS,
  KEY_BEATS,
  TOTAL_DURATION_SEC,
  type ShotIndex,
} from './animeTimeline';
import { SoundEngine } from './SoundEngine';
import { SurrealMagicFX } from './SurrealMagicFX';

export interface AnimeCinemaUiState {
  ready: boolean;
  progress: number;
  typedText: string;
  isFinale: boolean;
  finished: boolean;
  soundActive: boolean;
  muted: boolean;
}

const ANIME_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ANIME_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uResolution;
  uniform vec2 uTexResolution;
  uniform float uDepthProfile;
  uniform vec2 uParallax;
  uniform float uZoom;
  uniform float uRoll;
  uniform vec2 uPulseUv;
  uniform float uPulseAge;
  uniform vec3 uPulseColor;
  uniform float uImpactFlash;
  uniform float uTime;
  varying vec2 vUv;

  float sampleDepth(vec2 uv) {
    if (uDepthProfile < 0.5) {
      // Shot 0 (overhead): foreground hands at bottom + raised keyboard center
      float hands = smoothstep(0.6, 0.0, uv.y) * 0.65;
      float board = exp(-dot(uv - vec2(0.5, 0.52), uv - vec2(0.5, 0.52)) * 5.0) * 0.45;
      return clamp(hands + board, 0.0, 1.0);
    } else if (uDepthProfile < 1.5) {
      // Shot 1 & 2 (side macro): left foreground hand/keycaps closer than upper-right background
      float fg = smoothstep(0.95, 0.15, uv.x) * 0.55 + smoothstep(0.85, 0.05, uv.y) * 0.45;
      return clamp(fg, 0.0, 1.0);
    } else {
      // Shot 3 (Enter climax): right hand & foreground switches closest
      float fg = smoothstep(0.15, 0.95, uv.x) * 0.45 + smoothstep(0.85, 0.1, uv.y) * 0.55;
      return clamp(fg, 0.0, 1.0);
    }
  }

  vec2 coverUv(vec2 uv) {
    float screenAsp = uResolution.x / max(uResolution.y, 1.0);
    float texAsp = uTexResolution.x / max(uTexResolution.y, 1.0);
    vec2 scaled = uv - 0.5;
    if (screenAsp > texAsp) {
      scaled.y *= texAsp / screenAsp;
    } else {
      scaled.x *= screenAsp / texAsp;
    }
    return scaled + 0.5;
  }

  void main() {
    vec2 uv = coverUv(vUv);

    // Apply FPV roll + zoom around frame center
    vec2 c = uv - 0.5;
    float cs = cos(uRoll);
    float sn = sin(uRoll);
    c = mat2(cs, -sn, sn, cs) * c;
    c /= max(uZoom, 0.5);
    vec2 baseUv = c + 0.5;

    // 2.5D depth-displacement parallax
    float d = sampleDepth(clamp(baseUv, 0.0, 1.0));
    vec2 displacedUv = baseUv + uParallax * (d - 0.35) * 0.055;

    // Subtle chromatic dispersion on keystrike / impact
    float ca = uImpactFlash * 0.009 + max(0.0, 1.0 - uPulseAge * 3.0) * 0.0025;
    vec2 dir = normalize(c + vec2(0.0001));
    float r = texture2D(uTex, clamp(displacedUv + dir * ca, 0.001, 0.999)).r;
    float g = texture2D(uTex, clamp(displacedUv, 0.001, 0.999)).g;
    float b = texture2D(uTex, clamp(displacedUv - dir * ca, 0.001, 0.999)).b;
    vec3 col = vec3(r, g, b);

    // Keystrike localized cyan/violet switch spark + shockwave ring
    if (uPulseAge >= 0.0 && uPulseAge < 0.75) {
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 delta = (baseUv - uPulseUv) * vec2(aspect, 1.0);
      float dist = length(delta);

      float coreGlow = exp(-dist * dist * 160.0) * exp(-uPulseAge * 5.5);
      float ringRadius = 0.015 + uPulseAge * 0.36;
      float ring = exp(-pow((dist - ringRadius) * 42.0, 2.0)) * max(0.0, 1.0 - uPulseAge * 1.45);

      col += uPulseColor * (coreGlow * 0.85 + ring * 0.65);
    }

    // Brief anime impact flash on Enter slam
    col = mix(col, vec3(0.95, 0.98, 1.0), uImpactFlash * 0.48);

    // Subtle Makoto Shinkai warm-sun / cool-shadow edge vignette
    float vig = smoothstep(0.92, 0.25, length(vUv - 0.5));
    col *= mix(0.76, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class AnimeCinemaScene {
  private container: HTMLElement;
  private onUiState: (s: AnimeCinemaUiState) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private quadMaterial!: THREE.ShaderMaterial;
  private dustPoints!: THREE.Points;
  private dustVel: Float32Array;
  private speedLinesGroup = new THREE.Group();
  private magicFX = new SurrealMagicFX();
  public readonly sound = new SoundEngine();

  private textures: THREE.Texture[] = [];
  private loadedCount = 0;
  private ready = false;
  private disposed = false;
  private isVisible = true;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  private elapsedSec = 0;
  private lastMs = 0;
  private finished = false;
  private firedBeats = new Set<number>();
  private bangCount = 0;
  private typedText = '';

  private activeShot: ShotIndex = 0;
  private pulseUv = new THREE.Vector2(0.5, 0.5);
  private pulseAge = 99;
  private pulseColor = new THREE.Color('#38bdf8');
  private impactFlash = 0;
  private recoilAmt = 0;

  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);

  constructor(container: HTMLElement, onUiState: (s: AnimeCinemaUiState) => void) {
    this.container = container;
    this.onUiState = onUiState;
    this.dustVel = new Float32Array(140 * 3);
    this.initScene();
    this.loadTextures();
  }

  private initScene(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 20);
    this.camera.position.set(0, 0, 3.2);

    // Full-viewport 2.5D shader plane in background
    const planeGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: null },
        uResolution: { value: new THREE.Vector2(width, height) },
        uTexResolution: { value: new THREE.Vector2(1440, 810) },
        uDepthProfile: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
        uZoom: { value: 1.0 },
        uRoll: { value: 0.0 },
        uPulseUv: { value: this.pulseUv },
        uPulseAge: { value: 99.0 },
        uPulseColor: { value: this.pulseColor },
        uImpactFlash: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: ANIME_VERTEX_SHADER,
      fragmentShader: ANIME_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });

    // Render quad in clip space using a separate ortho mesh or camera-aligned plane:
    // Simpler: use camera-aligned shader with ortho-style NDC vertex shader!
    this.quadMaterial.vertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `;
    const bgQuad = new THREE.Mesh(planeGeo, this.quadMaterial);
    bgQuad.frustumCulled = false;
    bgQuad.renderOrder = -10;
    this.scene.add(bgQuad);

    // Foreground sunlit dust motes (Makoto Shinkai atmosphere)
    this.initDustMotes();

    // Radial anime speed lines around frame perimeter for impact beats
    this.initSpeedLines();

    // Surreal Enter liquid-paint ribbons & bokeh particles
    this.magicFX.root.position.set(0.35, -0.35, -0.2);
    this.scene.add(this.magicFX.root);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    this.intersectionObserver.observe(this.container);

    this.lastMs = performance.now();
    this.animate(this.lastMs);
  }

  private initDustMotes(): void {
    const count = 140;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const warm = new THREE.Color('#fde68a');
    const cyan = new THREE.Color('#7dd3fc');

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 5.2;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 3.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1.4;

      this.dustVel[i * 3] = 0.05 + Math.random() * 0.09;
      this.dustVel[i * 3 + 1] = -0.02 + Math.random() * 0.05;
      this.dustVel[i * 3 + 2] = (Math.random() - 0.5) * 0.03;

      const c = i % 3 === 0 ? cyan : warm;
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.055,
      map: new THREE.CanvasTexture(canvas),
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private initSpeedLines(): void {
    const lineMat = new THREE.LineBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const rIn = 1.15 + Math.random() * 0.45;
      const rOut = 2.9;
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a) * rIn, Math.sin(a) * rIn * 0.65, 0.2),
        new THREE.Vector3(Math.cos(a) * rOut, Math.sin(a) * rOut * 0.65, 0.2),
      ]);
      this.speedLinesGroup.add(new THREE.Line(geo, lineMat));
    }
    this.scene.add(this.speedLinesGroup);
  }

  private loadTextures(): void {
    const loader = new THREE.TextureLoader();
    ANIME_SHOTS.forEach((shot, idx) => {
      loader.load(shot.src, (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        this.textures[idx] = tex;
        this.loadedCount++;

        if (idx === 0) {
          this.quadMaterial.uniforms.uTex.value = tex;
        }
        if (this.loadedCount === ANIME_SHOTS.length) {
          this.ready = true;
          this.emitUiState();
        }
      });
    });
  }

  public setPointer(normX: number, normY: number): void {
    this.pointerTarget.set(normX, normY);
  }

  public replay(): void {
    this.elapsedSec = 0;
    this.finished = false;
    this.firedBeats.clear();
    this.bangCount = 0;
    this.typedText = '';
    this.pulseAge = 99;
    this.impactFlash = 0;
    this.magicFX.resetFinale();
    this.emitUiState();
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dtSec = Math.min((nowMs - this.lastMs) * 0.001, 0.08);
    this.lastMs = nowMs;
    if (!this.isVisible) return;

    this.pointerSmooth.lerp(this.pointerTarget, 1 - Math.exp(-dtSec * 6));
    this.magicFX.update(dtSec);

    // Drift sunlit dust motes continuously
    const dPos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 140; i++) {
      let x = dPos.getX(i) + this.dustVel[i * 3] * dtSec;
      let y = dPos.getY(i) + this.dustVel[i * 3 + 1] * dtSec;
      if (x > 2.6) x = -2.6;
      if (y > 1.5) y = -1.5;
      if (y < -1.5) y = 1.5;
      dPos.setXY(i, x, y);
    }
    dPos.needsUpdate = true;

    if (this.ready) {
      if (!this.finished) {
        this.elapsedSec += dtSec;
        if (this.elapsedSec >= TOTAL_DURATION_SEC) {
          this.elapsedSec = TOTAL_DURATION_SEC;
          this.finished = true;
        }
      }

      // Trigger key beats & WebAudio SFX
      KEY_BEATS.forEach((beat, idx) => {
        if (!this.firedBeats.has(idx) && this.elapsedSec >= beat.timeSec) {
          this.firedBeats.add(idx);
          this.typedText = beat.typedText;
          this.pulseUv.set(beat.uv[0], beat.uv[1]);
          this.pulseAge = 0;
          this.pulseColor.set(beat.colorHex);
          this.recoilAmt = beat.isEnterClimax ? 0.025 : 0.008;

          if (beat.soundKind === 'bang') this.bangCount++;
          this.sound.playKeyStroke(beat.soundKind, this.bangCount);

          if (beat.isEnterClimax) {
            this.impactFlash = 1.0;
            // Omit faceted 3D tube loops so Shot 4's hand-painted liquid-paint ribbon shines cleanly
            this.magicFX.triggerSurrealFinale(new THREE.Vector3(0.45, -0.35, 0.25), false);
          }
        }
      });

      // Resolve active shot
      const shot =
        ANIME_SHOTS.find(
          (s) => this.elapsedSec >= s.startSec && this.elapsedSec < s.endSec
        ) ?? ANIME_SHOTS[ANIME_SHOTS.length - 1];

      if (shot.index !== this.activeShot && this.textures[shot.index]) {
        this.activeShot = shot.index;
        this.quadMaterial.uniforms.uTex.value = this.textures[shot.index];
        this.quadMaterial.uniforms.uDepthProfile.value = shot.depthProfile;
      }

      const shotT = Math.min(
        Math.max((this.elapsedSec - shot.startSec) / Math.max(shot.endSec - shot.startSec, 0.01), 0),
        1
      );
      const ease = shotT < 0.5 ? 2 * shotT * shotT : 1 - Math.pow(-2 * shotT + 2, 2) / 2;

      const panX = THREE.MathUtils.lerp(shot.panStart[0], shot.panEnd[0], ease);
      const panY = THREE.MathUtils.lerp(shot.panStart[1], shot.panEnd[1], ease);
      const zoom = THREE.MathUtils.lerp(shot.zoomStart, shot.zoomEnd, ease) + this.recoilAmt;
      const roll = THREE.MathUtils.lerp(shot.rollStart, shot.rollEnd, ease);

      this.pulseAge += dtSec;
      this.impactFlash *= Math.exp(-dtSec * 8.5);
      this.recoilAmt *= Math.exp(-dtSec * 14);

      // Update speed lines opacity on impact/bangs
      const firstLine = this.speedLinesGroup.children[0] as THREE.Line | undefined;
      if (firstLine) {
        const lMat = firstLine.material as THREE.LineBasicMaterial;
        lMat.opacity = Math.min(this.impactFlash * 0.55 + Math.max(0, 0.22 - this.pulseAge) * 0.9, 0.65);
      }

      // Combine animated 2.5D FPV camera pan with interactive pointer parallax
      this.quadMaterial.uniforms.uParallax.value.set(
        panX + this.pointerSmooth.x * 0.35,
        panY + this.pointerSmooth.y * 0.28
      );
      this.quadMaterial.uniforms.uZoom.value = zoom;
      this.quadMaterial.uniforms.uRoll.value = roll;
      this.quadMaterial.uniforms.uPulseAge.value = this.pulseAge;
      this.quadMaterial.uniforms.uImpactFlash.value = this.impactFlash;
      this.quadMaterial.uniforms.uTime.value = nowMs * 0.001;

      this.emitUiState();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private emitUiState(): void {
    const progress = (this.elapsedSec / TOTAL_DURATION_SEC) * 100;
    this.onUiState({
      ready: this.ready,
      progress,
      typedText: this.typedText,
      isFinale: this.activeShot === 3,
      finished: this.finished,
      soundActive: this.sound.isActive(),
      muted: this.sound.isMuted(),
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.quadMaterial.uniforms.uResolution.value.set(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.textures.forEach((t) => t?.dispose());
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.magicFX.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
