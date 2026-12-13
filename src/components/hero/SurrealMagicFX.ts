import * as THREE from 'three';

interface ActiveRipple {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  orbitSpeed: number;
}

/**
 * Handles keystroke shockwave rings and the surreal post-Enter magical climax:
 * - Luminous expanding keystroke ripples
 * - Rising bioluminescent particle stream & floating luminous geometric ribbons
 * - Keycap levitation wave helper
 */
export class SurrealMagicFX {
  public readonly root = new THREE.Group();
  private ripples: ActiveRipple[] = [];

  private particlePoints: THREE.Points;
  private particleData: FloatingParticle[] = [];
  private particleActive = false;
  private finaleAge = 0;

  private ribbons: Array<{ mesh: THREE.Mesh; baseAngle: number; speed: number }> = [];

  constructor() {
    // 1. Particle fountain (260 soft luminous bokeh motes)
    const count = 260;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#38bdf8'),
      new THREE.Color('#a78bfa'),
      new THREE.Color('#f472b6'),
      new THREE.Color('#fde68a'),
    ];

    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
      this.particleData.push({
        x: 0,
        y: 0,
        z: -5,
        vx: (Math.random() - 0.5) * 0.55,
        vy: (Math.random() - 0.5) * 0.45,
        vz: 0.45 + Math.random() * 1.1,
        orbitSpeed: (Math.random() - 0.5) * 1.8,
      });
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const bokehCanvas = document.createElement('canvas');
    bokehCanvas.width = 64;
    bokehCanvas.height = 64;
    const bCtx = bokehCanvas.getContext('2d')!;
    const bGrad = bCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    bGrad.addColorStop(0, 'rgba(255,255,255,1)');
    bGrad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
    bGrad.addColorStop(1, 'rgba(255,255,255,0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, 0, 64, 64);
    const bokehMap = new THREE.CanvasTexture(bokehCanvas);

    const pMat = new THREE.PointsMaterial({
      size: 0.13,
      map: bokehMap,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.root.add(this.particlePoints);

    // 2. Surreal glowing floating ribbons rising over keyboard on Enter
    for (let r = 0; r < 5; r++) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const a = t * Math.PI * 2.5 + r * 1.25;
        const rad = 0.35 + t * 1.35;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad * 0.55, 0.4 + t * 1.9));
      }
      const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.012, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? '#60a5fa' : '#c084fc',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      mesh.visible = false;
      this.ribbons.push({ mesh, baseAngle: r * 1.25, speed: 0.45 + r * 0.12 });
      this.root.add(mesh);
    }
  }

  public spawnKeyRipple(pos: THREE.Vector3, colorHex = '#38bdf8', maxScale = 0.55): void {
    const geo = new THREE.RingGeometry(0.11, 0.145, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y, pos.z + 0.015);
    this.root.add(mesh);
    this.ripples.push({ mesh, age: 0, maxAge: 0.55, maxScale });
  }

  public triggerSurrealFinale(origin: THREE.Vector3, showRibbons = true): void {
    this.particleActive = true;
    this.finaleAge = 0;

    // Triple expanding shockwave on Enter
    this.spawnKeyRipple(origin, '#38bdf8', 2.4);
    this.spawnKeyRipple(origin, '#a78bfa', 1.7);
    this.spawnKeyRipple(origin, '#f472b6', 1.1);

    const posAttr = this.particlePoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.particleData.length; i++) {
      const p = this.particleData[i];
      p.x = (Math.random() - 0.5) * 3.8;
      p.y = (Math.random() - 0.5) * 1.4;
      p.z = 0.42 + Math.random() * 0.25;
      posAttr.setXYZ(i, p.x, p.y, p.z);
    }
    posAttr.needsUpdate = true;

    for (const r of this.ribbons) {
      r.mesh.visible = showRibbons;
      r.mesh.position.set(0, 0, 0);
    }
  }

  public resetFinale(): void {
    this.particleActive = false;
    this.finaleAge = 0;
    (this.particlePoints.material as THREE.PointsMaterial).opacity = 0;
    for (const r of this.ribbons) {
      r.mesh.visible = false;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  }

  public update(dtSec: number): void {
    // Update expanding ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.age += dtSec;
      const t = rp.age / rp.maxAge;
      if (t >= 1) {
        this.root.remove(rp.mesh);
        rp.mesh.geometry.dispose();
        (rp.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - t, 3);
        const s = 1 + ease * rp.maxScale * 4.5;
        rp.mesh.scale.set(s, s, 1);
        (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    }

    if (!this.particleActive) return;
    this.finaleAge += dtSec;

    const fade =
      this.finaleAge < 0.35
        ? this.finaleAge / 0.35
        : Math.max(0, 1 - (this.finaleAge - 1.6) / 1.2);
    (this.particlePoints.material as THREE.PointsMaterial).opacity = fade * 0.92;

    const posAttr = this.particlePoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.particleData.length; i++) {
      const p = this.particleData[i];
      const cos = Math.cos(p.orbitSpeed * dtSec);
      const sin = Math.sin(p.orbitSpeed * dtSec);
      const nx = p.x * cos - p.y * sin + p.vx * dtSec;
      const ny = p.x * sin + p.y * cos + p.vy * dtSec;
      p.x = nx;
      p.y = ny;
      p.z += p.vz * dtSec;
      posAttr.setXYZ(i, p.x, p.y, p.z);
    }
    posAttr.needsUpdate = true;

    for (const r of this.ribbons) {
      r.mesh.rotation.z = r.baseAngle + this.finaleAge * r.speed;
      r.mesh.position.z = Math.sin(this.finaleAge * 1.5) * 0.12;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.55;
    }
  }

  public dispose(): void {
    this.particlePoints.geometry.dispose();
    (this.particlePoints.material as THREE.Material).dispose();
    for (const r of this.ribbons) {
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
  }
}
