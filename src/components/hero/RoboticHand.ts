import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

interface BoneJoint {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
}

interface FingerRig {
  mcp: BoneJoint;
  pip: BoneJoint;
  dip: BoneJoint;
  tipExtra?: BoneJoint;
  restCurl: [number, number, number];
  strikeCurl: [number, number, number];
}

/**
 * Lazy-palm, finger-driven robotic hand backed by /models/robotic_prosthetic_arm.glb (20 bones).
 * Wrists remain lazily grounded at their respective desk anchors (Left stays x < -0.5,
 * Right stays x > +0.5 — never overlapping or sliding across the board) while individual
 * finger joints (MCP -> PIP -> DIP) flex and splay to strike exact target keys.
 */
export class RoboticHand {
  public readonly root = new THREE.Group();
  private pivot = new THREE.Group();
  private armScene: THREE.Object3D | null = null;
  private wristBone: BoneJoint | null = null;
  private fingers: Partial<Record<FingerName, FingerRig>> = {};

  private readonly homeAnchor: THREE.Vector3;
  private targetPos: THREE.Vector3;
  private currentPos: THREE.Vector3;
  private targetPitchX = 0.05;
  private currentPitchX = 0.05;
  private targetRollZ: number;
  private currentRollZ: number;

  private activeFinger: FingerName | null = null;
  private holdShiftPinky = false;
  private pressProgress = 0;
  private activeSplayZ = 0;
  private activeReachCurl = 0;
  public loaded = false;

  private readonly eulerScratch = new THREE.Euler();
  private readonly quatScratch = new THREE.Quaternion();
  private readonly vecScratch = new THREE.Vector3();

  constructor(private readonly mirrored = false) {
    // Lazy anchored home-row wrist positions (wide separation so hands never collide)
    this.homeAnchor = new THREE.Vector3(mirrored ? 1.15 : -1.08, -2.06, 0.56);
    this.targetPos = this.homeAnchor.clone();
    this.currentPos = this.homeAnchor.clone();
    this.targetRollZ = mirrored ? 0.08 : -0.06;
    this.currentRollZ = this.targetRollZ;
    this.root.add(this.pivot);
    this.loadModel();
  }

  private loadModel(): void {
    const loader = new GLTFLoader();
    loader.load('/models/robotic_prosthetic_arm.glb', (gltf) => {
      const scene = gltf.scene;
      scene.scale.multiplyScalar(0.086);
      if (this.mirrored) {
        scene.scale.x *= -1;
      }
      scene.updateMatrixWorld(true);

      const boneByName = new Map<string, THREE.Bone>();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const updated = mats.map((m) => {
            if (!(m instanceof THREE.MeshStandardMaterial)) return m;
            const c = m.clone();
            const mName = (c.name || '').toLowerCase();
            // Brushed warm titanium + carbon weave that catches RoomEnvironment HDRI reflections
            if (mName.includes('finger') || mName.includes('hand')) {
              c.color.set('#556070');
              c.roughness = 0.34;
              c.metalness = 0.76;
            } else {
              c.color.set('#333b48');
              c.roughness = 0.44;
              c.metalness = 0.65;
            }
            c.envMapIntensity = 1.45;
            if (this.mirrored) c.side = THREE.DoubleSide;
            return c;
          });
          mesh.material = Array.isArray(mesh.material) ? updated : updated[0];
        }
        if ((obj as THREE.Bone).isBone) {
          boneByName.set(obj.name.replace(/\./g, ''), obj as THREE.Bone);
        }
      });

      const bind = (cleanName: string): BoneJoint | null => {
        const b = boneByName.get(cleanName);
        return b ? { bone: b, restQuat: b.quaternion.clone() } : null;
      };

      this.wristBone = bind('Bone002_02');

      const mapFinger = (
        name: FingerName,
        mcpName: string,
        pipName: string,
        dipName: string,
        restCurl: [number, number, number],
        strikeCurl: [number, number, number],
        extraName?: string
      ) => {
        const mcp = bind(mcpName);
        const pip = bind(pipName);
        const dip = bind(dipName);
        if (mcp && pip && dip) {
          this.fingers[name] = {
            mcp,
            pip,
            dip,
            tipExtra: extraName ? bind(extraName) ?? undefined : undefined,
            restCurl,
            strikeCurl,
          };
        }
      };

      mapFinger('thumb', 'Bone003_03', 'Bone015_04', 'Bone004_05', [0.16, 0.2, 0.18], [0.46, 0.58, 0.48], 'Bone005_06');
      mapFinger('index', 'Bone016_016', 'Bone017_017', 'Bone018_018', [0.22, 0.28, 0.20], [0.62, 0.74, 0.48]);
      mapFinger('middle', 'Bone006_07', 'Bone007_08', 'Bone008_09', [0.24, 0.30, 0.22], [0.62, 0.76, 0.48]);
      mapFinger('ring', 'Bone009_010', 'Bone010_011', 'Bone011_012', [0.26, 0.34, 0.24], [0.60, 0.72, 0.45]);
      mapFinger('pinky', 'Bone012_013', 'Bone013_014', 'Bone014_015', [0.28, 0.36, 0.24], [0.66, 0.76, 0.48]);

      this.armScene = scene;
      this.pivot.add(scene);
      this.applyFingerPoses(0);
      this.loaded = true;
    });
  }

  private getFingerTipLocalOffset(finger: FingerName): THREE.Vector3 {
    const rig = this.fingers[finger];
    if (!rig || !this.armScene) return new THREE.Vector3(0, 1.8, 0);

    const savedRot = this.pivot.rotation.clone();
    const savedPos = this.pivot.position.clone();
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);
    this.pivot.updateMatrixWorld(true);

    const tipJoint = rig.tipExtra ?? rig.dip;
    const tipWorld = new THREE.Vector3();
    tipJoint.bone.getWorldPosition(tipWorld);

    const q = new THREE.Quaternion();
    tipJoint.bone.getWorldQuaternion(q);
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();
    const tipExtend = finger === 'thumb' ? 0.08 : 0.14;
    tipWorld.addScaledVector(dir, tipExtend);

    this.pivot.position.copy(savedPos);
    this.pivot.rotation.copy(savedRot);
    this.pivot.updateMatrixWorld(true);
    return tipWorld;
  }

  /**
   * Keeps the hand lazily poised over home row (or slightly pulled back during Finale).
   */
  public setLazyHome(pullBack = false): void {
    this.activeFinger = null;
    this.holdShiftPinky = false;
    this.pressProgress = 0;
    this.activeSplayZ = 0;
    this.activeReachCurl = 0;

    if (pullBack) {
      this.targetPos.set(this.mirrored ? 1.85 : -1.85, -2.55, 0.78);
      this.targetPitchX = 0.06;
      this.targetRollZ = this.mirrored ? 0.12 : -0.12;
    } else {
      this.targetPos.copy(this.homeAnchor);
      this.targetPitchX = 0.05;
      this.targetRollZ = this.mirrored ? 0.08 : -0.06;
    }
  }

  /**
   * Strikes targetWorld using finger joint flexion + splay while clamping wrist movement
   * near homeAnchor so the palm looks naturally lazy and hands never enter each other's space.
   */
  public strikeKey(
    finger: FingerName,
    targetWorld: THREE.Vector3,
    pressAmount: number,
    holdShift = false
  ): void {
    this.activeFinger = finger;
    this.holdShiftPinky = holdShift;
    this.pressProgress = pressAmount;

    if (!this.loaded) return;

    // Solve gentle splay/curl contribution before measuring tip offset
    this.activeSplayZ = holdShift ? (this.mirrored ? -0.14 : 0.14) : 0;
    this.activeReachCurl = (targetWorld.y < -0.2 ? 0.24 : 0) * (finger === 'thumb' ? 0 : 1);

    this.applyFingerPoses(0);
    const tipLocal = this.getFingerTipLocalOffset(finger);

    const roll = holdShift ? 0.62 : this.mirrored ? -0.08 : -0.04;
    const pitch = THREE.MathUtils.lerp(0.06, 0.01, pressAmount);
    this.eulerScratch.set(pitch, 0, roll);
    this.quatScratch.setFromEuler(this.eulerScratch);
    this.vecScratch.copy(tipLocal).applyQuaternion(this.quatScratch);

    // Exact pivot needed for fingertip contact, clamped lazily around homeAnchor
    const desiredX = targetWorld.x - this.vecScratch.x;
    const desiredY = targetWorld.y - this.vecScratch.y;
    const desiredZ = targetWorld.z - this.vecScratch.z + (1 - pressAmount) * 0.04;

    // Only subtle natural wrist float (<= 0.42 X, <= 0.48 Y); finger joints do the real work
    const maxDx = holdShift ? 0.58 : 0.36;
    const maxDy = 0.46;
    const clampedX = THREE.MathUtils.clamp(
      desiredX,
      this.homeAnchor.x - maxDx,
      this.homeAnchor.x + maxDx
    );
    // Keep Left hand strictly on left half and Right hand strictly on right half
    const safeX = this.mirrored ? Math.max(clampedX, 0.35) : Math.min(clampedX, -0.45);
    const clampedY = THREE.MathUtils.clamp(
      desiredY,
      this.homeAnchor.y - maxDy,
      this.homeAnchor.y + maxDy
    );

    this.targetPos.set(safeX, clampedY, desiredZ);
    this.targetPitchX = pitch;
    this.targetRollZ = roll;

    // Compensate any clamped wrist delta with additional finger splay/reach so fingertip hits target
    const residualX = desiredX - safeX;
    this.activeSplayZ += THREE.MathUtils.clamp(-residualX * 0.45, -0.28, 0.28);
  }

  private applyFingerPoses(totalSec: number): void {
    const breath = Math.sin(totalSec * 2.0) * 0.012;

    if (this.wristBone) {
      const wristPitch = -0.04 - this.pressProgress * 0.03;
      this.quatScratch.setFromEuler(this.eulerScratch.set(wristPitch, 0, 0));
      this.wristBone.bone.quaternion.copy(this.wristBone.restQuat).multiply(this.quatScratch);
    }

    (['thumb', 'index', 'middle', 'ring', 'pinky'] as FingerName[]).forEach((name, idx) => {
      const rig = this.fingers[name];
      if (!rig) return;

      const isActive = this.activeFinger === name;
      const isShiftHold = this.holdShiftPinky && name === 'pinky';

      let c0: number;
      let c1: number;
      let c2: number;
      let zSplay = 0;

      if (isActive) {
        // Only the active finger extends/curls decisively down onto the keycap
        const t = this.pressProgress;
        c0 = THREE.MathUtils.lerp(rig.restCurl[0] * 0.65, rig.strikeCurl[0] + this.activeReachCurl, t);
        c1 = THREE.MathUtils.lerp(rig.restCurl[1] * 0.7, rig.strikeCurl[1] + this.activeReachCurl * 0.6, t);
        c2 = THREE.MathUtils.lerp(rig.restCurl[2] * 0.7, rig.strikeCurl[2], t);
        zSplay = this.activeSplayZ;
      } else if (isShiftHold) {
        c0 = 0.52;
        c1 = 0.66;
        c2 = 0.40;
        zSplay = this.mirrored ? -0.06 : 0.06;
      } else {
        // Lazy relaxed home-row finger posture
        const wave = breath * (idx % 2 === 0 ? 1 : -1);
        c0 = rig.restCurl[0] + wave;
        c1 = rig.restCurl[1];
        c2 = rig.restCurl[2];
      }

      const applyJoint = (j: BoneJoint, angle: number, zTwist = 0) => {
        this.quatScratch.setFromEuler(this.eulerScratch.set(-angle, 0, zTwist));
        j.bone.quaternion.copy(j.restQuat).multiply(this.quatScratch);
      };

      if (name === 'thumb') {
        const thumbSign = this.mirrored ? -1 : 1;
        this.quatScratch.setFromEuler(
          this.eulerScratch.set(-c0 * 0.55, 0, thumbSign * c0 * 0.75 + zSplay)
        );
        rig.mcp.bone.quaternion.copy(rig.mcp.restQuat).multiply(this.quatScratch);
        applyJoint(rig.pip, c1 * 0.85, thumbSign * c1 * 0.25);
        applyJoint(rig.dip, c2 * 0.75);
      } else {
        applyJoint(rig.mcp, c0, zSplay);
        applyJoint(rig.pip, c1);
        applyJoint(rig.dip, c2);
      }
    });
  }

  public update(dtSec: number, totalSec: number, snappy = false): void {
    // Wrist moves slowly/lazily; finger joints respond snappily
    const wristAlpha = 1 - Math.exp(-dtSec * 6.5);
    this.currentPos.lerp(this.targetPos, wristAlpha);
    this.currentPitchX = THREE.MathUtils.lerp(this.currentPitchX, this.targetPitchX, wristAlpha);
    this.currentRollZ = THREE.MathUtils.lerp(this.currentRollZ, this.targetRollZ, wristAlpha);

    this.pivot.position.copy(this.currentPos);
    this.pivot.rotation.set(this.currentPitchX, 0, this.currentRollZ);

    const fingerSpeed = snappy ? 1.0 : 1.0;
    void fingerSpeed;
    this.applyFingerPoses(totalSec);
  }
}
