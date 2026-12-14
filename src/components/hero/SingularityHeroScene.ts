import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { devPerf } from '../../lib/perf/devPerfMonitor';
import {
  ARM_LAYER_FRAGMENT,
  ARM_LAYER_VERTEX,
  BLACK_HOLE_FRAGMENT,
  BLACK_HOLE_VERTEX,
} from './SingularityShaders';

export interface SingularityUiState {
  ready: boolean;
  /** Scroll progress 0..1 */
  scrollProgress: number;
  /** Screen blast intensity 0..1 */
  blastFlash: number;
  /** Motion-design logo phase 0..1 */
  logoScale: number;
  logoSpinDeg: number;
  logoTiltXDeg: number;
  logoTiltYDeg: number;
  logoSheenPct: number;
  logoOpacity: number;
  shockwave: number;
  dockProgress: number;
  docked: boolean;
}

interface DustParticle {
  angle: number;
  radius: number;
  z: number;
  speed: number;
  radialVel: number;
  explodeVx: number;
  explodeVy: number;
}

interface CubeMotionSpec {
  gx: number;
  gy: number;
  radialDist: number;
  baseAngle: number;
  phase: number;
  scale: number;
}

/**
 * WebGL2 engine for the Creation-of-Adam Scroll Singularity Hero:
 * - Hasselblad-grade robotic + human arm cutouts with Depth Mapping, Distance Mapping & Color Displacement
 * - Real-time GLSL gravitational-lensing Black Hole + Accretion Disk
 * - 420 dust particles pulled into the singularity then blasted outward on touch
 * - 36 instanced beveled 3D motion-design cubes swinging around the singularity origin
 */
export class SingularityHeroScene {
  private container: HTMLElement;
  private onUiState: (s: SingularityUiState) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envTex: THREE.Texture | null = null;
  private envRequested = false;

  private bhQuad!: THREE.Mesh;
  private blackHoleMat!: THREE.ShaderMaterial;
  private roboArmMesh!: THREE.Mesh;
  private roboArmMat!: THREE.ShaderMaterial;
  private humanArmMesh!: THREE.Mesh;
  private humanArmMat!: THREE.ShaderMaterial;
  private loadedTextures: THREE.Texture[] = [];

  private dustPoints!: THREE.Points;
  private dustSpecs: DustParticle[] = [];

  private cubesMesh!: THREE.InstancedMesh;
  private cubeWireMesh!: THREE.InstancedMesh;
  private cubeSpecs: CubeMotionSpec[] = [];
  private dummy = new THREE.Object3D();
  private readonly tmpCubeQuat = new THREE.Quaternion();
  private readonly tmpCubeEuler = new THREE.Euler();
  private readonly tmpCubePos = new THREE.Vector3();

  private loadedAssets = 0;
  private ready = false;
  private hasPaintedFirstFrame = false;
  private disposed = false;
  private contextLost = false;
  private isVisible = true;
  private demandPaused = false;
  private lowTier = false;
  private maxDpr = 1.5;
  private currentDpr = 1;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private onVisibilityChange: (() => void) | null = null;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;
  private initStartMs = 0;
  private texStartMs = 0;
  private perfFrameCounter = 0;
  private rendererLabel = 'WebGL';

  private targetScroll = 0;
  private smoothScroll = 0;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private lastMs = 0;

  private cameraZ = 4.2;
  private isPortrait = false;

  // Measured fingertip UVs from 2x upscaled silhouettes (2304x1728 & 2688x1512)
  private readonly roboTipUv = { x: 0.8034, y: 0.3715 };
  private readonly humanTipUv = { x: 0.2972, y: 0.6534 };

  constructor(container: HTMLElement, onUiState: (s: SingularityUiState) => void) {
    this.container = container;
    this.onUiState = onUiState;
    this.initScene();
    this.loadArmAssets();
  }

  private initScene(): void {
    this.initStartMs = performance.now();
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    const navInfo = navigator as Navigator & { deviceMemory?: number };
    const mem = navInfo.deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency ?? 8;
    const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    this.lowTier = mem <= 4 || cores <= 4 || width < 640 || Boolean(coarsePointer);
    this.maxDpr = this.lowTier ? 1.0 : 1.5;
    this.currentDpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.lowTier,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    if (import.meta.env.DEV) {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.rendererLabel = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'WebGL2')
        : String(gl.getParameter(gl.RENDERER) || 'WebGL2');
    }

    this.onContextLost = (ev: Event) => {
      ev.preventDefault();
      this.contextLost = true;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.reportTelemetry(true);
    };
    this.onContextRestored = () => {
      this.contextLost = false;
      this.lastMs = performance.now();
      this.requestRender();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#f5f4f0');

    // Low-tier / mobile GPUs use lightweight HemisphereLight instead of PMREM cubemap shaders
    if (this.lowTier) {
      const hemi = new THREE.HemisphereLight('#e0f2fe', '#0f172a', 1.45);
      this.scene.add(hemi);
    }

    const aspect = width / height;
    this.isPortrait = aspect < 0.85;
    this.cameraZ = aspect < 1.0 ? THREE.MathUtils.clamp(4.2 / Math.max(aspect, 0.54), 4.2, 6.8) : 4.2;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 30);
    this.camera.position.set(0, 0, this.cameraZ);

    // 1. Black Hole & Gravitational Lensing Backdrop
    this.blackHoleMat = new THREE.ShaderMaterial({
      uniforms: {
        uResolution: { value: new THREE.Vector2(width, height) },
        uTime: { value: 0 },
        uSingularity: { value: 0 },
        uBlast: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uVisibility: { value: 1.0 },
      },
      vertexShader: BLACK_HOLE_VERTEX,
      fragmentShader: BLACK_HOLE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.bhQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blackHoleMat);
    this.bhQuad.frustumCulled = false;
    this.bhQuad.renderOrder = -20;
    this.scene.add(this.bhQuad);

    // 2. Hasselblad-grade Robotic & Human Arm Layers (true 3D vertex Z relief — thumb closest, ZERO finger warping)
    this.roboArmMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorMap: { value: null },
        uDepthMap: { value: null },
        uDepthScale: { value: 0.24 },
        uParallax: { value: new THREE.Vector2(0, 0) },
        uSingularity: { value: 0 },
        uOpacity: { value: 1 },
        uBlast: { value: 0 },
        uRimTint: { value: new THREE.Color('#0b4cff') },
      },
      vertexShader: ARM_LAYER_VERTEX,
      fragmentShader: ARM_LAYER_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });

    // Adaptive subdivided mesh keeps vertex relief smooth on desktop & light on mobile GPUs
    const segX = this.lowTier ? 56 : 96;
    const segY = this.lowTier ? 38 : 64;
    const roboW = 4.25;
    const roboH = 4.25 * (864 / 1152);
    const roboGeo = new THREE.PlaneGeometry(roboW, roboH, segX, segY);
    roboGeo.translate(-(this.roboTipUv.x - 0.5) * roboW, -(this.roboTipUv.y - 0.5) * roboH, 0);
    this.roboArmMesh = new THREE.Mesh(roboGeo, this.roboArmMat);
    this.roboArmMesh.renderOrder = 2;
    this.scene.add(this.roboArmMesh);

    this.humanArmMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorMap: { value: null },
        uDepthMap: { value: null },
        uDepthScale: { value: 0.24 },
        uParallax: { value: new THREE.Vector2(0, 0) },
        uSingularity: { value: 0 },
        uOpacity: { value: 1 },
        uBlast: { value: 0 },
        uRimTint: { value: new THREE.Color('#1d4ed8') },
      },
      vertexShader: ARM_LAYER_VERTEX,
      fragmentShader: ARM_LAYER_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });

    const humW = 5.15;
    const humH = 5.15 * (756 / 1344);
    const humGeo = new THREE.PlaneGeometry(humW, humH, segX, Math.round(segY * 0.88));
    humGeo.translate(-(this.humanTipUv.x - 0.5) * humW, -(this.humanTipUv.y - 0.5) * humH, 0);
    this.humanArmMesh = new THREE.Mesh(humGeo, this.humanArmMat);
    this.humanArmMesh.renderOrder = 3;
    this.scene.add(this.humanArmMesh);

    const initAspectScale = Math.max(1.0, width / height / 1.78);
    this.roboArmMesh.scale.setScalar(initAspectScale);
    this.humanArmMesh.scale.setScalar(initAspectScale);

    // 3. Dust Particles pulled into Singularity then blasted outward
    this.initDustParticles();

    // 4. Motion-Design Swinging 3D Cubes (Instanced)
    this.initMotionCubes();

    // 5. Studio Lighting + Post-processing (high-tier uses single-sample HalfFloat + half-res bloom;
    // low-tier renders straight to default framebuffer without FBO blit stalls).
    const keyLight = new THREE.DirectionalLight('#e0f2fe', 2.4);
    keyLight.position.set(-2.5, 3.0, 4.0);
    const rimLight = new THREE.DirectionalLight('#a78bfa', 2.0);
    rimLight.position.set(3.0, -2.5, 3.0);
    this.scene.add(keyLight, rimLight);

    if (!this.lowTier) {
      const rt = new THREE.WebGLRenderTarget(
        Math.round(width * this.currentDpr),
        Math.round(height * this.currentDpr),
        {
          type: THREE.HalfFloatType,
          samples: 0,
        },
      );
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(160, Math.round(width * 0.5)), Math.max(120, Math.round(height * 0.5))),
        0.14,
        0.35,
        0.94,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const nextVis = entries[0]?.isIntersecting ?? true;
        this.isVisible = nextVis;
        if (nextVis) {
          this.lastMs = performance.now();
          this.requestRender();
        }
      },
      { threshold: 0.05 },
    );
    this.intersectionObserver.observe(this.container);

    this.onVisibilityChange = () => {
      if (!document.hidden) {
        this.lastMs = performance.now();
        this.requestRender();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (import.meta.env.DEV) {
      devPerf.recordTiming('webgl:initMs', performance.now() - this.initStartMs);
    }

    this.lastMs = performance.now();
    this.animate(this.lastMs);
  }

  private ensureEnvironment(): void {
    if (this.lowTier || this.envRequested || this.disposed) return;
    this.envRequested = true;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.85;
    room.dispose();
    pmrem.dispose();
  }

  private requestRender(): void {
    if (this.disposed || this.contextLost) return;
    if (this.demandPaused) {
      this.demandPaused = false;
      this.lastMs = performance.now();
    }
    if (this.rafId === null && this.isVisible && (typeof document === 'undefined' || !document.hidden)) {
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  private initDustParticles(): void {
    const count = 420;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#111214'),
      new THREE.Color('#0b4cff'),
      new THREE.Color('#475569'),
      new THREE.Color('#b91c1c'),
    ];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.25 + Math.random() * 2.9;
      this.dustSpecs.push({
        angle,
        radius,
        // Strictly behind both robotic (+0.12) & human (+0.34) limbs so specks never overlap skin
        z: -0.45 - Math.random() * 0.95,
        speed: (0.28 + Math.random() * 0.55) * (i % 2 === 0 ? 1 : 0.8),
        radialVel: 0.14 + Math.random() * 0.25,
        explodeVx: Math.cos(angle) * (1.2 + Math.random() * 2.4),
        explodeVy: Math.sin(angle) * (1.2 + Math.random() * 2.4),
      });

      const c = palette[i % palette.length];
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
    grad.addColorStop(0.45, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.042,
      map: new THREE.CanvasTexture(canvas),
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    // Render strictly BEFORE roboArmMesh (2) & humanArmMesh (3) so particles stay behind hands
    this.dustPoints.renderOrder = 1;
    this.scene.add(this.dustPoints);
  }

  private initMotionCubes(): void {
    // 6x6 architectural 3D matrix plane (inspired by @motionloved luminous tilted cube lattice)
    const gridN = 6;
    const count = gridN * gridN;
    const boxGeo = new THREE.BoxGeometry(1, 1, 0.42);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.24,
      metalness: 0.72,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0.95,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });

    this.cubesMesh = new THREE.InstancedMesh(boxGeo, bodyMat, count);
    this.cubeWireMesh = new THREE.InstancedMesh(boxGeo, wireMat, count);
    this.cubesMesh.visible = false;
    this.cubeWireMesh.visible = false;

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const gx = (c - (gridN - 1) * 0.5) * 0.34;
        const gy = (r - (gridN - 1) * 0.5) * 0.34;
        const radialDist = Math.hypot(gx, gy);
        this.cubeSpecs.push({
          gx,
          gy,
          radialDist,
          baseAngle: Math.atan2(gy, gx),
          phase: (r * 0.45 + c * 0.35),
          scale: 0.24,
        });
      }
    }

    this.scene.add(this.cubesMesh, this.cubeWireMesh);
  }

  private loadArmAssets(): void {
    this.texStartMs = performance.now();
    const loader = new THREE.TextureLoader();
    const loadTex = (url: string, srgb: boolean, cb: (t: THREE.Texture) => void) => {
      loader.load(url, (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        if (srgb) {
          tex.generateMipmaps = !this.lowTier;
          tex.minFilter = this.lowTier ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = this.lowTier ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy() || 1);
        } else {
          // Depth maps never benefit from mipmaps; LinearFilter avoids blurry seams & saves 33% texture RAM
          tex.generateMipmaps = false;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
        }
        this.loadedTextures.push(tex);
        cb(tex);
        this.loadedAssets++;
        if (this.loadedAssets === 4) {
          this.ready = true;
          if (import.meta.env.DEV) {
            devPerf.recordTiming('webgl:texturesMs', performance.now() - this.texStartMs);
          }
          this.requestRender();
        }
      });
    };

    loadTex('/hero/arm_robotic.webp', true, (t) => {
      this.roboArmMat.uniforms.uColorMap.value = t;
    });
    loadTex('/hero/arm_robotic_depth.png', false, (t) => {
      this.roboArmMat.uniforms.uDepthMap.value = t;
    });
    loadTex('/hero/arm_human.webp', true, (t) => {
      this.humanArmMat.uniforms.uColorMap.value = t;
    });
    loadTex('/hero/arm_human_depth.png', false, (t) => {
      this.humanArmMat.uniforms.uDepthMap.value = t;
    });
  }

  public setScrollProgress(p: number): void {
    const clamped = Math.min(Math.max(p, 0), 1);
    if (Math.abs(clamped - this.targetScroll) > 0.0001) {
      this.targetScroll = clamped;
      this.requestRender();
    }
  }

  public setPointer(nx: number, ny: number): void {
    if (Math.abs(nx - this.pointerTarget.x) > 0.001 || Math.abs(ny - this.pointerTarget.y) > 0.001) {
      this.pointerTarget.set(nx, ny);
      this.requestRender();
    }
  }

  private reportTelemetry(force = false): void {
    if (!import.meta.env.DEV || !this.renderer) return;
    if (!force && ++this.perfFrameCounter % 12 !== 0) return;
    const info = this.renderer.info;
    // Rough texture byte estimate across loaded rgba8 textures + composer target
    const texBytes = this.loadedTextures.reduce((acc, tex) => {
      const img = tex.image as { width?: number; height?: number } | undefined;
      return acc + (img?.width ?? 1024) * (img?.height ?? 768) * 4;
    }, 0);
    devPerf.setWebGL({
      renderer: this.rendererLabel,
      tier: this.lowTier ? 'low' : 'high',
      dpr: this.currentDpr,
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      textureMemMB: +(texBytes / 1048576).toFixed(2),
      demandPaused: this.demandPaused,
    });
  }

  private animate = (nowMs: number): void => {
    if (this.disposed || this.contextLost) {
      this.rafId = null;
      return;
    }

    const dtSec = Math.min((nowMs - this.lastMs) * 0.001, 0.08);
    const tSec = nowMs * 0.001;
    this.lastMs = nowMs;

    if (!this.isVisible && this.targetScroll >= 0.985 && this.smoothScroll < 0.99) {
      this.smoothScroll = 1.0;
      this.onUiState({
        ready: this.ready && this.hasPaintedFirstFrame,
        scrollProgress: 1.0,
        blastFlash: 0,
        logoScale: 1.0,
        logoSpinDeg: 0,
        logoTiltXDeg: 0,
        logoTiltYDeg: 0,
        logoSheenPct: 165,
        logoOpacity: 1,
        shockwave: 1,
        dockProgress: 1.0,
        docked: true,
      });
      this.rafId = null;
      this.demandPaused = true;
      this.reportTelemetry(true);
      return;
    }
    if (!this.isVisible || document.hidden) {
      this.rafId = null;
      this.demandPaused = true;
      this.reportTelemetry(true);
      return;
    }

    const expStep = (this.targetScroll - this.smoothScroll) * (1 - Math.exp(-dtSec * 10));
    const maxScrollStep = 0.36 * dtSec;
    this.smoothScroll += THREE.MathUtils.clamp(expStep, -maxScrollStep, maxScrollStep);
    this.pointerSmooth.lerp(this.pointerTarget, 1 - Math.exp(-dtSec * 7));

    const s = this.smoothScroll;

    // Multi-act post-touch timings (generous scrollbar room for ETC logo 3D spin):
    // 0.00 -> 0.34: Manual fluid approach toward singularity
    // 0.34 -> 0.43: Magnetic snap-in to physical fingertip touch -> triggers post-touch autoplay
    // 0.44 -> 0.49: Touch ignition & full-screen light blast
    // 0.465 -> 0.685: Expanded 3D ETC Logo Spin + Perspective Cube Lattice + Scan-line
    // 0.66 -> 0.82: Cobalt showcase ("Plan Events" / "Grow Together")
    // 0.81 -> 0.925: Crimson Structure collage & playbook
    // 0.92 -> 1.00: Header dock & calm resolution
    const freeApproach = THREE.MathUtils.clamp(s / 0.34, 0, 1);
    const snapInRaw = THREE.MathUtils.clamp((s - 0.34) / 0.09, 0, 1);
    const snapInEase = 1 - Math.pow(1 - snapInRaw, 3.6);

    const easeApproach = THREE.MathUtils.clamp(
      freeApproach * 0.72 + snapInEase * 0.28,
      0,
      1
    );

    const blastCenter = 0.46;
    const blastDist = Math.abs(s - blastCenter) / 0.04;
    const blastFlash = Math.exp(-blastDist * blastDist * 2.4);

    const armsOpacity = 1.0 - THREE.MathUtils.smoothstep(s, 0.445, 0.495);
    const singularityVis = 1.0 - THREE.MathUtils.smoothstep(s, 0.455, 0.55);

    // Position robotic arm (top-left) & human arm (bottom-right) fingertips converging to exact touch (0, 0)
    const startGapX = this.isPortrait ? 0.56 : 0.84;
    const halfGapX = THREE.MathUtils.lerp(startGapX, 0.0, easeApproach);
    const halfGapY = THREE.MathUtils.lerp(0.11, 0.0, easeApproach);

    // Rigid 3D camera parallax & micro-tilt (protruding thumb in +Z shifts naturally without finger warping)
    const pointerDamp = 1.0 - snapInEase;
    this.camera.position.set(
      this.pointerSmooth.x * 0.14 * pointerDamp,
      this.pointerSmooth.y * 0.09 * pointerDamp,
      this.cameraZ
    );
    this.camera.lookAt(0, 0, 0);

    this.roboArmMesh.position.set(-halfGapX, halfGapY, 0.12);
    this.roboArmMesh.rotation.set(
      this.pointerSmooth.y * 0.025 * pointerDamp,
      -this.pointerSmooth.x * 0.03 * pointerDamp,
      0
    );
    this.roboArmMesh.visible = armsOpacity > 0.01;
    this.roboArmMat.uniforms.uSingularity.value = easeApproach;
    this.roboArmMat.uniforms.uOpacity.value = armsOpacity;
    this.roboArmMat.uniforms.uBlast.value = blastFlash;
    this.roboArmMat.uniforms.uParallax.value.copy(this.pointerSmooth);

    this.humanArmMesh.position.set(halfGapX, -halfGapY, 0.34);
    this.humanArmMesh.rotation.set(
      this.pointerSmooth.y * 0.03 * pointerDamp,
      -this.pointerSmooth.x * 0.035 * pointerDamp,
      0
    );
    this.humanArmMesh.visible = armsOpacity > 0.01;
    this.humanArmMat.uniforms.uSingularity.value = easeApproach;
    this.humanArmMat.uniforms.uOpacity.value = armsOpacity;
    this.humanArmMat.uniforms.uBlast.value = blastFlash;
    this.humanArmMat.uniforms.uParallax.value.copy(this.pointerSmooth);

    // Update Black Hole shader
    this.blackHoleMat.uniforms.uTime.value = tSec;
    this.blackHoleMat.uniforms.uSingularity.value = easeApproach;
    this.blackHoleMat.uniforms.uBlast.value = blastFlash;
    this.blackHoleMat.uniforms.uVisibility.value = singularityVis;
    this.blackHoleMat.uniforms.uPointer.value.copy(this.pointerSmooth);

    // Update Dust Particles — strictly behind hands, fade out & stop completely past blast (s >= 0.64)
    const dustFadeOut = 1.0 - THREE.MathUtils.smoothstep(s, 0.53, 0.64);
    const dustMat = this.dustPoints.material as THREE.PointsMaterial;
    if (dustFadeOut > 0.01) {
      this.dustPoints.visible = true;
      dustMat.opacity = 0.68 * dustFadeOut;
      const dPos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      const postBlast = THREE.MathUtils.smoothstep(s, 0.45, 0.64);
      for (let i = 0; i < this.dustSpecs.length; i++) {
        const d = this.dustSpecs[i];
        d.angle += d.speed * (1.0 + easeApproach * 3.5) * dtSec;
        if (s < 0.45) {
          d.radius -= d.radialVel * (0.4 + easeApproach * 1.8) * dtSec;
          if (d.radius < 0.14) d.radius = 2.6 + Math.random() * 0.6;
        }
        const r = d.radius * (1.0 - easeApproach * 0.35) + postBlast * 1.4;
        const x = Math.cos(d.angle) * r + postBlast * d.explodeVx * 0.45;
        const y = Math.sin(d.angle) * r * 0.72 + postBlast * d.explodeVy * 0.45;
        dPos.setXYZ(i, x, y, d.z);
      }
      dPos.needsUpdate = true;
    } else {
      dustMat.opacity = 0;
      this.dustPoints.visible = false;
    }

    // Beat A: Expanded Tilted 3D Perspective Cube Lattice & Logo Spin Zone (0.47 -> 0.685)
    const cubesIn = THREE.MathUtils.smoothstep(s, 0.47, 0.535);
    const cubesOut = 1.0 - THREE.MathUtils.smoothstep(s, 0.645, 0.685);
    const cubesActive = cubesIn * cubesOut;

    if (cubesActive > 0.01) {
      this.ensureEnvironment();
      this.cubesMesh.visible = true;
      this.cubeWireMesh.visible = true;
      const expand = THREE.MathUtils.smoothstep(s, 0.475, 0.645);
      const tiltPitch = THREE.MathUtils.lerp(-0.42, 0.18, s) + this.pointerSmooth.y * 0.08;
      const tiltYaw = THREE.MathUtils.lerp(-0.35, 0.28, expand) + this.pointerSmooth.x * 0.10;
      this.tmpCubeEuler.set(tiltPitch, tiltYaw, (s - 0.56) * 0.65);
      this.tmpCubeQuat.setFromEuler(this.tmpCubeEuler);

      for (let i = 0; i < this.cubeSpecs.length; i++) {
        const c = this.cubeSpecs[i];
        const waveZ = Math.sin(c.radialDist * 5.2 - tSec * 2.8 - s * 14.0) * 0.18;
        const spread = 0.75 + expand * 0.45;
        this.tmpCubePos.set(c.gx * spread, c.gy * spread, waveZ).applyQuaternion(this.tmpCubeQuat);

        this.dummy.position.copy(this.tmpCubePos);
        this.dummy.quaternion.copy(this.tmpCubeQuat);
        const tileTilt = Math.sin(tSec * 2.0 + c.phase + s * 10.0) * 0.22;
        this.dummy.rotateX(tileTilt);
        this.dummy.rotateY(tileTilt * 0.7);

        const sc = c.scale * cubesActive * (0.85 + 0.15 * Math.cos(c.radialDist * 4.0 - tSec * 2.5));
        this.dummy.scale.setScalar(Math.max(sc, 0.001));
        this.dummy.updateMatrix();
        this.cubesMesh.setMatrixAt(i, this.dummy.matrix);
        this.cubeWireMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.cubesMesh.instanceMatrix.needsUpdate = true;
      this.cubeWireMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.cubesMesh.visible = false;
      this.cubeWireMesh.visible = false;
    }

    // 3D Spring-Emergence & Extended Spin ETC Logo Choreography (0.47 -> 0.68):
    const logoAppear = THREE.MathUtils.smoothstep(s, 0.465, 0.52);
    const emergeRaw = THREE.MathUtils.clamp((s - 0.465) / 0.19, 0, 1);
    const c4 = (2 * Math.PI) / 3;
    const elasticOut =
      emergeRaw === 0 || emergeRaw === 1
        ? emergeRaw
        : Math.pow(2, -9 * emergeRaw) * Math.sin((emergeRaw * 10 - 0.75) * c4) + 1;

    const logoScale = THREE.MathUtils.lerp(0.24, 1.0, elasticOut);
    const tumbleLeft = Math.pow(1.0 - emergeRaw, 1.85);
    const logoSpinDeg = -tumbleLeft * 360;
    const logoTiltXDeg = tumbleLeft * 40;
    const logoTiltYDeg = -tumbleLeft * 48;

    const sheenRaw = THREE.MathUtils.clamp((s - 0.62) / 0.15, 0, 1);
    const logoSheenPct = THREE.MathUtils.lerp(-65, 165, sheenRaw);
    const shockwave = THREE.MathUtils.clamp((s - 0.46) / 0.16, 0, 1);
    const dockProgress = THREE.MathUtils.smoothstep(s, 0.92, 0.985);

    if (this.composer && !this.lowTier) {
      if (this.bloomPass) {
        this.bloomPass.enabled = singularityVis > 0.01 || blastFlash > 0.01;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.ready) {
      this.hasPaintedFirstFrame = true;
    }

    this.onUiState({
      ready: this.ready && this.hasPaintedFirstFrame,
      scrollProgress: s,
      blastFlash,
      logoScale,
      logoSpinDeg,
      logoTiltXDeg,
      logoTiltYDeg,
      logoSheenPct,
      logoOpacity: logoAppear,
      shockwave,
      dockProgress,
      docked: s >= 0.975 && this.targetScroll >= 0.98,
    });

    const scrollConverged = Math.abs(this.smoothScroll - this.targetScroll) < 0.00035;
    const pointerConverged = this.pointerSmooth.distanceToSquared(this.pointerTarget) < 0.000015;
    const webglVisualIdle = s >= 0.685 && blastFlash < 0.004 && singularityVis < 0.004;
    if (this.ready && webglVisualIdle && scrollConverged && pointerConverged) {
      this.demandPaused = true;
      this.rafId = null;
      this.reportTelemetry(true);
      return;
    }

    this.reportTelemetry(false);
    this.rafId = requestAnimationFrame(this.animate);
  };

  private handleResize(): void {
    if (this.disposed || this.contextLost) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    const aspect = width / height;
    this.isPortrait = aspect < 0.85;
    this.cameraZ = aspect < 1.0 ? THREE.MathUtils.clamp(4.2 / Math.max(aspect, 0.54), 4.2, 6.8) : 4.2;
    const aspectScale = Math.max(1.0, aspect / 1.78);
    this.roboArmMesh.scale.setScalar(aspectScale);
    this.humanArmMesh.scale.setScalar(aspectScale);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.currentDpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(this.currentDpr);
      this.composer.setSize(width, height);
    }
    this.blackHoleMat.uniforms.uResolution.value.set(width, height);
    this.requestRender();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.onVisibilityChange) {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.onContextLost) {
      this.renderer?.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    }
    if (this.onContextRestored) {
      this.renderer?.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.envTex?.dispose();
    for (const tex of this.loadedTextures) {
      tex.dispose();
    }
    this.loadedTextures = [];
    this.bhQuad?.geometry.dispose();
    this.blackHoleMat?.dispose();
    this.roboArmMesh?.geometry.dispose();
    this.roboArmMat?.dispose();
    this.humanArmMesh?.geometry.dispose();
    this.humanArmMat?.dispose();
    this.dustPoints?.geometry.dispose();
    const dustMat = this.dustPoints?.material as THREE.PointsMaterial | undefined;
    dustMat?.map?.dispose();
    dustMat?.dispose();
    this.cubesMesh?.geometry.dispose();
    (this.cubesMesh?.material as THREE.Material | undefined)?.dispose();
    (this.cubeWireMesh?.material as THREE.Material | undefined)?.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.scene?.clear();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
