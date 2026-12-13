import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  CHOREOGRAPHY_STEPS,
  easeInOutCubic,
  type ChoreographyStep,
  type StepId,
} from './keyboardChoreography';
import { RoboticHand } from './RoboticHand';
import { createFlowDeskSetup } from './DeskProps';
import { SoundEngine } from './SoundEngine';
import { SurrealMagicFX } from './SurrealMagicFX';
import { createNolanFilmPass } from './NolanFilmPass';

interface KeycapEntry {
  node: THREE.Object3D;
  center: THREE.Vector3;
  topZ: number;
  size: THREE.Vector3;
  restPos: THREE.Vector3;
  upLocalDir: THREE.Vector3;
  code: string | null;
  colorGroup: 'white' | 'blue' | 'dark';
}

export interface SceneUiState {
  ready: boolean;
  progress: number;
  typedText: string;
  isFinale: boolean;
  soundActive: boolean;
  muted: boolean;
}

interface LegendSpec {
  main: string;
  sub?: string;
}

const HIGH_DPI_LEGENDS: Record<string, LegendSpec> = {
  KeyE: { main: 'E' },
  KeyT: { main: 'T' },
  KeyC: { main: 'C' },
  Digit1: { main: '1', sub: '!' },
  Enter: { main: 'ENTER' },
};

function createPbtGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 118 + Math.floor(Math.random() * 22);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export class KeyboardScene {
  private container: HTMLElement;
  private onUiState: (s: SceneUiState) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer!: EffectComposer;
  private bokehPass!: BokehPass;
  private filmPass!: ShaderPass;
  private envTex: THREE.Texture | null = null;

  private keyboardRoot = new THREE.Group();
  private leftHand = new RoboticHand(false);
  private rightHand = new RoboticHand(true);
  private magicFX = new SurrealMagicFX();
  public readonly sound = new SoundEngine();

  private activeSwitchGlow!: THREE.PointLight;
  private allKeycaps: KeycapEntry[] = [];
  private keyMap = new Map<string, KeycapEntry>();
  private pbtBumpTex = createPbtGrainTexture();

  private boardMaterialRefs: {
    chassis: THREE.MeshStandardMaterial[];
    darkAccent: THREE.MeshStandardMaterial[];
    midAccent: THREE.MeshStandardMaterial[];
    alphaWhite: THREE.MeshStandardMaterial[];
    roller: THREE.MeshStandardMaterial[];
  } = { chassis: [], darkAccent: [], midAccent: [], alphaWhite: [], roller: [] };

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private isVisible = true;
  private contextLost = false;
  private disposed = false;

  // Independent 3D FPV camera + lookAt + DoF state
  private camStart = new THREE.Vector3(0, -0.42, 4.95);
  private camCurrent = new THREE.Vector3(0, -0.42, 4.95);
  private camTarget = new THREE.Vector3(0, -0.42, 4.95);

  private lookStart = new THREE.Vector3(0, 0.05, 0.25);
  private lookCurrent = new THREE.Vector3(0, 0.05, 0.25);
  private lookTarget = new THREE.Vector3(0, 0.05, 0.25);

  private rollStart = 0;
  private rollCurrent = 0;
  private rollTarget = 0;

  private apertureStart = 0.0004;
  private apertureCurrent = 0.0004;
  private apertureTarget = 0.0004;
  private recoilZ = 0;

  private currentStep: ChoreographyStep = CHOREOGRAPHY_STEPS[0];
  private stepElapsedMs = 0;
  private lastTimeMs = 0;
  private ready = false;
  private strikeTriggered = false;
  private bangCount = 0;
  private typedText = '';
  private progress = 0;

  constructor(container: HTMLElement, onUiState: (s: SceneUiState) => void) {
    this.container = container;
    this.onUiState = onUiState;
    this.initRendererAndScene();
    this.loadKeyboard();
  }

  private initRendererAndScene(): void {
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
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c0e13');
    this.scene.fog = new THREE.Fog('#0c0e13', 7.5, 19);

    // Physical studio HDRI reflections for aluminum, titanium joints, knob, and satin PBT
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Wider 40° lens for Tiny-Whoop FPV perspective & dramatic depth
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 26);
    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.camCurrent);
    this.camera.lookAt(this.lookCurrent);

    // Moody Flow-style dark woven desk mat + monitor riser + centered cable
    this.scene.add(createFlowDeskSetup());

    // Flow-video Dual-Tone Split Lighting:
    // 1. Low moody ambient base
    const ambient = new THREE.AmbientLight('#94a3b8', 0.16);
    this.scene.add(ambient);

    // 2. Warm golden-amber key spotlight raking from LEFT (-X)
    const warmKey = new THREE.SpotLight('#ffbe76', 22, 16, Math.PI * 0.34, 0.65, 1.4);
    warmKey.position.set(-3.8, 1.4, 3.6);
    warmKey.target.position.set(0, 0, 0.25);
    warmKey.castShadow = true;
    warmKey.shadow.mapSize.set(1024, 1024);
    warmKey.shadow.camera.near = 1.0;
    warmKey.shadow.camera.far = 14;
    warmKey.shadow.bias = -0.0004;
    this.scene.add(warmKey, warmKey.target);

    // 3. Cool icy-cyan rim light from RIGHT (+X)
    const coolRim = new THREE.DirectionalLight('#38bdf8', 1.25);
    coolRim.position.set(3.8, -1.4, 2.4);
    this.scene.add(coolRim);

    // 4. Subtle overhead soft fill so shadows retain detail
    const softFill = new THREE.DirectionalLight('#e2e8f0', 0.32);
    softFill.position.set(0, -1.2, 4.5);
    this.scene.add(softFill);

    // 5. Restrained icy-cyan per-key switch backlighting bed + active key LED flash
    const switchBed = new THREE.Mesh(
      new THREE.PlaneGeometry(3.48, 1.32),
      new THREE.MeshBasicMaterial({
        color: '#0e7490',
        transparent: true,
        opacity: 0.24,
      })
    );
    switchBed.position.set(0, 0.02, 0.23);
    this.scene.add(switchBed);

    const glowL = new THREE.PointLight('#22d3ee', 0.48, 2.4, 1.8);
    glowL.position.set(-1.05, 0.05, 0.33);
    const glowC = new THREE.PointLight('#38bdf8', 0.42, 2.4, 1.8);
    glowC.position.set(0.0, 0.0, 0.33);
    const glowR = new THREE.PointLight('#22d3ee', 0.48, 2.4, 1.8);
    glowR.position.set(1.05, 0.05, 0.33);
    this.scene.add(glowL, glowC, glowR);

    this.activeSwitchGlow = new THREE.PointLight('#67e8f9', 0, 1.4, 1.6);
    this.scene.add(this.activeSwitchGlow);

    this.scene.add(this.keyboardRoot);
    this.scene.add(this.leftHand.root);
    this.scene.add(this.rightHand.root);
    this.scene.add(this.magicFX.root);

    // Post-processing: Render -> Bokeh DoF -> UnrealBloom (cyan LED + magic bleed) -> Subtle Film -> Output
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bokehPass = new BokehPass(this.scene, this.camera, {
      focus: this.camCurrent.distanceTo(this.lookCurrent),
      aperture: this.apertureCurrent,
      maxblur: 0.0085,
    });
    this.composer.addPass(this.bokehPass);

    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.42, 1.65);
    this.composer.addPass(bloom);

    this.filmPass = createNolanFilmPass();
    this.filmPass.uniforms.uGrainIntensity.value = 0.026;
    this.filmPass.uniforms.uVignetteStrength.value = 0.36;
    this.filmPass.uniforms.uContrast.value = 1.06;
    this.composer.addPass(this.filmPass);

    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    this.intersectionObserver.observe(this.container);

    this.lastTimeMs = performance.now();
    this.animate(this.lastTimeMs);
  }

  private loadKeyboard(): void {
    const loader = new GLTFLoader();
    loader.load('/models/mechanical_keyboard.glb', (gltf) => {
      if (this.disposed) return;
      this.prepareKeyboardModel(gltf.scene);
      this.ready = true;
      this.goToStep('overview', true);
      this.emitUiState();
    });
  }

  private isKeycapMesh(mesh: THREE.Mesh): 'white' | 'blue' | 'dark' | null {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const n = (m?.name || '').toLowerCase();
      if (n === 'dark_blue' || n === 'dark blue') return 'dark';
      if (n === 'blue') return 'blue';
      if (n === 'white') return 'white';
    }
    return null;
  }

  private prepareKeyboardModel(model: THREE.Object3D): void {
    const worldZ = new THREE.Vector3(0, 0, 1);
    const worldX = new THREE.Vector3(1, 0, 0);

    model.rotateOnWorldAxis(worldX, Math.PI / 2);
    model.updateMatrixWorld(true);

    const keycapMeshes: Array<{ mesh: THREE.Mesh; group: 'white' | 'blue' | 'dark' }> = [];
    let pcbObj: THREE.Object3D | null = null;

    model.traverse((obj) => {
      if (obj.name === 'PCB') pcbObj = obj;
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.catalogMaterial(mesh);
        const g = this.isKeycapMesh(mesh);
        if (g) keycapMeshes.push({ mesh, group: g });
      }
    });

    if (pcbObj && keycapMeshes.length > 0) {
      const pcbCenter = new THREE.Box3().setFromObject(pcbObj).getCenter(new THREE.Vector3());
      const avgCapCenter = new THREE.Vector3();
      for (const { mesh } of keycapMeshes) {
        avgCapCenter.add(new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()));
      }
      avgCapCenter.divideScalar(keycapMeshes.length);

      const normal = avgCapCenter.sub(pcbCenter).normalize();
      if (normal.lengthSq() > 0.1) {
        const flattenQ = new THREE.Quaternion().setFromUnitVectors(normal, worldZ);
        model.quaternion.premultiply(flattenQ);
        model.updateMatrixWorld(true);
      }
    }

    const preBox = new THREE.Box3().setFromObject(model);
    const preSize = preBox.getSize(new THREE.Vector3());
    if (preSize.y > preSize.x) {
      model.rotateOnWorldAxis(worldZ, -Math.PI / 2);
      model.updateMatrixWorld(true);
    }

    const capBounds = keycapMeshes.map(({ mesh }) => {
      const b = new THREE.Box3().setFromObject(mesh);
      return { size: b.getSize(new THREE.Vector3()), center: b.getCenter(new THREE.Vector3()) };
    });
    const widest = [...capBounds].sort((a, b) => b.size.x - a.size.x)[0];
    const avgAllY =
      capBounds.reduce((acc, c) => acc + c.center.y, 0) / Math.max(capBounds.length, 1);
    if (widest && widest.center.y > avgAllY) {
      model.rotateOnWorldAxis(worldZ, Math.PI);
      model.updateMatrixWorld(true);
    }

    const leveledBounds = keycapMeshes.map(({ mesh }) => {
      const b = new THREE.Box3().setFromObject(mesh);
      return { center: b.getCenter(new THREE.Vector3()) };
    });
    const maxCapY = Math.max(...leveledBounds.map((c) => c.center.y));
    const minCapY = Math.min(...leveledBounds.map((c) => c.center.y));
    const rowBand = (maxCapY - minCapY) * 0.14;
    const topRowCaps = leveledBounds
      .filter((c) => maxCapY - c.center.y <= rowBand)
      .sort((a, b) => a.center.x - b.center.x);
    if (topRowCaps.length >= 2) {
      const leftMost = topRowCaps[0].center;
      const rightMost = topRowCaps[topRowCaps.length - 1].center;
      const yawErr = Math.atan2(rightMost.y - leftMost.y, rightMost.x - leftMost.x);
      if (Math.abs(yawErr) < 0.25) {
        model.rotateOnWorldAxis(worldZ, -yawErr);
        model.updateMatrixWorld(true);
      }
    }

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = 4.0 / Math.max(size.x, 0.001);
    model.scale.multiplyScalar(scale);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(scaledCenter.x, scaledCenter.y, scaledBox.min.z));
    model.updateMatrixWorld(true);

    this.keyboardRoot.add(model);
    this.indexKeycaps(keycapMeshes);
    this.applyFlowKeyboardPalette();
  }

  private catalogMaterial(mesh: THREE.Mesh): void {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      const c = m.clone();
      const name = (m.name || '').toLowerCase();
      if (name === 'material.001' || mesh.name.startsWith('Board')) {
        this.boardMaterialRefs.chassis.push(c);
      } else if (mesh.name.startsWith('Roller')) {
        this.boardMaterialRefs.roller.push(c);
      } else if (name.includes('dark_blue') || name.includes('dark blue')) {
        this.boardMaterialRefs.darkAccent.push(c);
      } else if (name === 'blue') {
        this.boardMaterialRefs.midAccent.push(c);
      } else if (name === 'white') {
        this.boardMaterialRefs.alphaWhite.push(c);
      }
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  }

  /**
   * Matches the Flow reference video: brushed silver aluminum chassis + knurled knob,
   * warm off-white alphas, and muted deep plum/eggplant modifiers.
   */
  private applyFlowKeyboardPalette(): void {
    this.boardMaterialRefs.chassis.forEach((m) => {
      m.color.set('#b8c0cc');
      m.roughness = 0.36;
      m.metalness = 0.72;
      m.envMapIntensity = 1.1;
      m.bumpMap = this.pbtBumpTex;
      m.bumpScale = 0.0009;
    });
    this.boardMaterialRefs.roller.forEach((m) => {
      m.color.set('#cbd5e1');
      m.roughness = 0.28;
      m.metalness = 0.85;
      m.envMapIntensity = 1.25;
    });
    this.boardMaterialRefs.darkAccent.forEach((m) => {
      m.color.set('#352142');
      m.roughness = 0.58;
      m.metalness = 0.04;
      m.bumpMap = this.pbtBumpTex;
      m.bumpScale = 0.002;
    });
    this.boardMaterialRefs.midAccent.forEach((m) => {
      m.color.set('#472c59');
      m.roughness = 0.56;
      m.metalness = 0.04;
      m.bumpMap = this.pbtBumpTex;
      m.bumpScale = 0.002;
    });
    this.boardMaterialRefs.alphaWhite.forEach((m) => {
      m.color.set('#d9d4cb');
      m.roughness = 0.62;
      m.metalness = 0.02;
      m.bumpMap = this.pbtBumpTex;
      m.bumpScale = 0.002;
    });
  }

  private indexKeycaps(
    keycapMeshes: Array<{ mesh: THREE.Mesh; group: 'white' | 'blue' | 'dark' }>
  ): void {
    const rawCaps: KeycapEntry[] = [];
    for (const { mesh, group } of keycapMeshes) {
      const targetNode = mesh.parent ?? mesh;
      const b = new THREE.Box3().setFromObject(targetNode);
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);

      const parentInvQ = new THREE.Quaternion();
      if (targetNode.parent) {
        targetNode.parent.getWorldQuaternion(parentInvQ);
        parentInvQ.invert();
      }
      const parentScale = new THREE.Vector3(1, 1, 1);
      targetNode.parent?.getWorldScale(parentScale);
      const upLocal = new THREE.Vector3(0, 0, 1)
        .applyQuaternion(parentInvQ)
        .divide(parentScale);

      if (s.x > 0.05 && s.y > 0.05) {
        rawCaps.push({
          node: targetNode,
          center: c,
          topZ: b.max.z,
          size: s,
          restPos: targetNode.position.clone(),
          upLocalDir: upLocal,
          code: null,
          colorGroup: group,
        });
      }
    }

    this.allKeycaps = rawCaps;
    const byName = new Map<string, KeycapEntry>();
    for (const c of rawCaps) {
      byName.set(c.node.name.replace(/[^a-zA-Z0-9]/g, ''), c);
    }

    const assign = (code: string, cap?: KeycapEntry) => {
      if (!cap || this.keyMap.has(code)) return;
      cap.code = code;
      this.keyMap.set(code, cap);
      if (HIGH_DPI_LEGENDS[code]) {
        this.attachHighDpiLegend(cap, HIGH_DPI_LEGENDS[code]);
      }
    };

    assign('Digit1', byName.get('Keycap016'));
    assign('KeyE', byName.get('Keycap039'));
    assign('KeyT', byName.get('Keycap041'));
    assign('ShiftLeft', byName.get('Keycap050'));
    assign('KeyC', byName.get('Keycap066'));
    assign('Enter', byName.get('Keycap062'));
    assign('Space', byName.get('Plane') ?? [...rawCaps].sort((a, b) => b.size.x - a.size.x)[0]);
  }

  private attachHighDpiLegend(entry: KeycapEntry, spec: LegendSpec): void {
    const dishW = Math.max(entry.size.x - 0.115, 0.082);
    const dishH = Math.max(entry.size.y - 0.095, 0.082);
    const aspect = dishW / dishH;

    const h = 512;
    const w = Math.round(h * aspect);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const bgHex =
      entry.colorGroup === 'dark'
        ? '#261733'
        : entry.colorGroup === 'blue'
          ? '#3b244b'
          : '#d4cfc6';
    const fgHex = entry.colorGroup === 'white' ? '#1c1824' : '#d8d2e2';

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = fgHex;
    ctx.textBaseline = 'middle';

    if (spec.sub) {
      ctx.textAlign = 'center';
      ctx.font = '700 128px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(spec.sub, w * 0.34, h * 0.32);
      ctx.font = '700 120px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(spec.main, w * 0.34, h * 0.70);
    } else if (spec.main.length > 1) {
      ctx.textAlign = 'left';
      ctx.font = '700 84px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(spec.main, w * 0.14, h * 0.52);
    } else {
      ctx.textAlign = 'center';
      ctx.font = '700 164px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(spec.main, w * 0.30, h * 0.34);
    }

    ctx.globalCompositeOperation = 'destination-in';
    const maskGrad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.36,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.62
    );
    maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.82, 'rgba(255,255,255,0.98)');
    maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = maskGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.58,
      metalness: 0.03,
      bumpMap: this.pbtBumpTex,
      bumpScale: 0.002,
      depthWrite: false,
    });

    const inlay = new THREE.Mesh(new THREE.PlaneGeometry(dishW, dishH), mat);
    inlay.receiveShadow = true;

    const worldScale = new THREE.Vector3(1, 1, 1);
    entry.node.getWorldScale(worldScale);
    inlay.scale.set(
      1 / Math.max(worldScale.x, 0.001),
      1 / Math.max(worldScale.y, 0.001),
      1 / Math.max(worldScale.z, 0.001)
    );

    const box = new THREE.Box3().setFromObject(entry.node);
    const worldTop = new THREE.Vector3(entry.center.x, entry.center.y, box.max.z + 0.0012);
    entry.node.worldToLocal(worldTop);
    inlay.position.copy(worldTop);

    const invQ = new THREE.Quaternion();
    entry.node.getWorldQuaternion(invQ);
    inlay.quaternion.copy(invQ.invert());
    entry.node.add(inlay);
  }

  private goToStep(stepId: StepId, immediate = false): void {
    const found = CHOREOGRAPHY_STEPS.find((s) => s.id === stepId) ?? CHOREOGRAPHY_STEPS[0];
    this.currentStep = found;
    this.stepElapsedMs = 0;
    this.strikeTriggered = false;

    if (stepId === 'overview') {
      this.magicFX.resetFinale();
      this.typedText = '';
      this.bangCount = 0;
    }

    let anchorX = 0;
    let anchorY = 0;
    let anchorZ = 0.45;

    if (found.focusKey) {
      const cap = this.keyMap.get(found.focusKey);
      if (cap) {
        anchorX = cap.center.x;
        anchorY = cap.center.y;
        anchorZ = cap.topZ;
      }
    }

    this.camStart.copy(this.camCurrent);
    this.lookStart.copy(this.lookCurrent);
    this.rollStart = this.rollCurrent;

    this.camTarget.set(
      anchorX + found.camOffset[0],
      anchorY + found.camOffset[1],
      anchorZ + found.camOffset[2]
    );
    this.lookTarget.set(
      anchorX + found.lookAtOffset[0],
      anchorY + found.lookAtOffset[1],
      anchorZ + found.lookAtOffset[2]
    );
    this.rollTarget = found.fpvRoll;

    this.apertureStart = this.apertureCurrent;
    this.apertureTarget = found.aperture;

    if (immediate || found.hardCut) {
      this.camCurrent.copy(this.camTarget);
      this.lookCurrent.copy(this.lookTarget);
      this.rollCurrent = this.rollTarget;
      this.apertureCurrent = this.apertureTarget;
      this.syncCameraAndBokeh();
    }
  }

  private syncCameraAndBokeh(): void {
    const isOverhead = this.currentStep.id === 'overview';
    const baseUp = isOverhead ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);

    const pos = new THREE.Vector3(
      this.camCurrent.x,
      this.camCurrent.y,
      this.camCurrent.z - this.recoilZ
    );
    const forward = new THREE.Vector3().subVectors(this.lookCurrent, pos).normalize();
    if (!isOverhead && Math.abs(this.rollCurrent) > 0.0005) {
      baseUp.applyAxisAngle(forward, this.rollCurrent);
    }

    this.camera.up.copy(baseUp);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.lookCurrent);

    const focalDist = Math.max(pos.distanceTo(this.lookCurrent), 0.25);
    const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
    if (uniforms.focus) uniforms.focus.value = focalDist;
    if (uniforms.aperture) uniforms.aperture.value = this.apertureCurrent;
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dtMs = Math.min(nowMs - this.lastTimeMs, 100);
    const dtSec = dtMs * 0.001;
    const tSec = nowMs * 0.001;
    this.lastTimeMs = nowMs;
    if (!this.isVisible || this.contextLost) return;

    this.filmPass.uniforms.uTime.value = tSec;
    this.magicFX.update(dtSec);
    this.activeSwitchGlow.intensity *= Math.exp(-dtSec * 9);

    if (this.ready) {
      this.stepElapsedMs += dtMs;
      const stepT = Math.min(this.stepElapsedMs / this.currentStep.durationMs, 1);
      this.progress = THREE.MathUtils.lerp(
        this.currentStep.progressStart,
        this.currentStep.progressEnd,
        stepT
      );

      const isRapidBang = this.currentStep.id === 'BANG_2' || this.currentStep.id === 'BANG_3';
      const moveDuration = isRapidBang
        ? 180
        : Math.min(this.currentStep.durationMs * 0.56, 780);
      const moveT = easeInOutCubic(this.stepElapsedMs / moveDuration);

      if (!this.currentStep.hardCut) {
        this.camCurrent.lerpVectors(this.camStart, this.camTarget, moveT);
        this.lookCurrent.lerpVectors(this.lookStart, this.lookTarget, moveT);
        this.rollCurrent = THREE.MathUtils.lerp(this.rollStart, this.rollTarget, moveT);
        this.apertureCurrent = THREE.MathUtils.lerp(this.apertureStart, this.apertureTarget, moveT);
      }

      // Subtle FPV micro-drift in Finale
      if (this.currentStep.id === 'FINALE') {
        const finaleSec = this.stepElapsedMs * 0.001;
        this.camCurrent.x += Math.sin(finaleSec * 1.1) * 0.004;
      }

      const pressStart = isRapidBang ? 120 : moveDuration * 0.7;
      const pressEnd = isRapidBang ? 480 : this.currentStep.durationMs * 0.9;
      let pressDepth = 0;

      if (
        this.currentStep.pressKeys.length > 0 &&
        this.stepElapsedMs >= pressStart &&
        this.stepElapsedMs <= pressEnd
      ) {
        const p = (this.stepElapsedMs - pressStart) / Math.max(pressEnd - pressStart, 1);
        pressDepth = Math.sin(p * Math.PI);

        if (!this.strikeTriggered && p > 0.35) {
          this.strikeTriggered = true;
          this.typedText = this.currentStep.typedAfterStrike;
          this.recoilZ = this.currentStep.id === 'ENTER' ? 0.024 : 0.01;

          if (this.currentStep.soundKind) {
            if (this.currentStep.soundKind === 'bang') this.bangCount++;
            this.sound.playKeyStroke(this.currentStep.soundKind, this.bangCount);
          }

          const focusCap = this.currentStep.focusKey
            ? this.keyMap.get(this.currentStep.focusKey)
            : null;
          if (focusCap) {
            const origin = new THREE.Vector3(
              focusCap.center.x,
              focusCap.center.y,
              focusCap.topZ
            );
            this.activeSwitchGlow.position.set(origin.x, origin.y, origin.z + 0.06);
            this.activeSwitchGlow.intensity = 2.6;

            if (this.currentStep.id === 'ENTER') {
              this.magicFX.triggerSurrealFinale(origin);
            } else {
              this.magicFX.spawnKeyRipple(
                origin,
                this.currentStep.soundKind === 'bang' ? '#a78bfa' : '#22d3ee',
                0.42
              );
            }
          }
        }
      }

      this.recoilZ *= Math.exp(-dtSec * 13);
      this.syncCameraAndBokeh();

      const enterCap = this.keyMap.get('Enter');
      const isFinale = this.currentStep.id === 'FINALE';
      const finaleSec = isFinale ? this.stepElapsedMs * 0.001 : 0;
      const finaleEnv = isFinale ? Math.sin(Math.min(finaleSec / 2.6, 1) * Math.PI) : 0;

      for (const entry of this.allKeycaps) {
        entry.node.position.copy(entry.restPos);
        if (isFinale && enterCap) {
          const dx = entry.center.x - enterCap.center.x;
          const dy = entry.center.y - enterCap.center.y;
          const dist = Math.hypot(dx, dy);
          const wave = Math.sin(dist * 3.6 - finaleSec * 7.2) * 0.5 + 0.5;
          entry.node.position.addScaledVector(entry.upLocalDir, finaleEnv * (0.04 + wave * 0.16));
        } else if (entry.code) {
          const isHeldShift =
            this.currentStep.holdShift &&
            entry.code === 'ShiftLeft' &&
            (isRapidBang || this.stepElapsedMs >= pressStart * 0.4);
          const isPrimary =
            this.currentStep.pressKeys.includes(entry.code) &&
            !(this.currentStep.holdShift && entry.code === 'ShiftLeft');
          const depth = isHeldShift ? 1.0 : isPrimary ? pressDepth : 0;
          if (depth > 0) {
            entry.node.position.addScaledVector(entry.upLocalDir, -depth * 0.036);
          }
        }
      }

      // Lazy anchored hands — palms stay calm on home row, only fingers reach & tap
      const focusCap = this.currentStep.focusKey
        ? this.keyMap.get(this.currentStep.focusKey)
        : null;

      if (this.currentStep.hand === 'left' && focusCap && this.currentStep.finger) {
        const target = new THREE.Vector3(
          focusCap.center.x,
          focusCap.center.y,
          focusCap.topZ - pressDepth * 0.032
        );
        this.leftHand.strikeKey(
          this.currentStep.finger,
          target,
          pressDepth,
          this.currentStep.holdShift
        );
        this.rightHand.setLazyHome(false);
      } else if (this.currentStep.hand === 'right' && focusCap && this.currentStep.finger) {
        const target = new THREE.Vector3(
          focusCap.center.x,
          focusCap.center.y,
          focusCap.topZ - pressDepth * 0.032
        );
        this.rightHand.strikeKey(this.currentStep.finger, target, pressDepth, false);
        this.leftHand.setLazyHome(false);
      } else {
        this.leftHand.setLazyHome(isFinale);
        this.rightHand.setLazyHome(isFinale);
      }

      this.leftHand.update(dtSec, tSec, isRapidBang);
      this.rightHand.update(dtSec, tSec, false);

      this.emitUiState();

      if (this.stepElapsedMs >= this.currentStep.durationMs) {
        this.goToStep(this.currentStep.nextStep, false);
      }
    }

    this.composer.render();
  };

  private emitUiState(): void {
    this.onUiState({
      ready: this.ready,
      progress: this.progress,
      typedText: this.typedText,
      isFinale: this.currentStep.id === 'FINALE',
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
    this.composer.setSize(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.envTex?.dispose();
    this.pbtBumpTex.dispose();
    this.magicFX.dispose();
    this.sound.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
