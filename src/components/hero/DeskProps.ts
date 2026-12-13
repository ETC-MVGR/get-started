import * as THREE from 'three';

function createWovenMatTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const weave = ((x + y) % 4 === 0 ? 18 : -14) + (Math.random() * 14 - 7);
      const v = Math.min(255, Math.max(0, 128 + weave));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 12);
  return tex;
}

/**
 * Moody, editorial Flow-style desk setup:
 * - Matte charcoal woven desk mat over dark wood/slate desk
 * - Sleek brushed-dark monitor riser along the back edge
 * - Centered matte black USB-C cable running cleanly from keyboard port to riser
 */
export function createFlowDeskSetup(): THREE.Group {
  const group = new THREE.Group();
  const weaveBump = createWovenMatTexture();

  // 1. Deep charcoal architectural desk
  const desk = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 26),
    new THREE.MeshStandardMaterial({
      color: '#0b0d12',
      roughness: 0.92,
      metalness: 0.06,
    })
  );
  desk.position.set(0, 0, -0.025);
  desk.receiveShadow = true;
  group.add(desk);

  // 2. Matte charcoal woven desk mat under keyboard
  const matShape = createRoundedRectShape(6.6, 3.3, 0.14);
  const deskMatGeo = new THREE.ExtrudeGeometry(matShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  const deskMat = new THREE.Mesh(
    deskMatGeo,
    new THREE.MeshStandardMaterial({
      color: '#171a21',
      roughness: 0.94,
      metalness: 0.02,
      bumpMap: weaveBump,
      bumpScale: 0.0035,
    })
  );
  deskMat.position.set(0, -0.08, -0.022);
  deskMat.receiveShadow = true;
  group.add(deskMat);

  // 3. Minimalist dark aluminum monitor riser shelf along back edge (+Y)
  const riser = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.95, 0.36),
    new THREE.MeshStandardMaterial({
      color: '#181b22',
      roughness: 0.52,
      metalness: 0.35,
    })
  );
  riser.position.set(0, 2.05, 0.16);
  riser.castShadow = true;
  riser.receiveShadow = true;
  group.add(riser);

  // 4. Centered braided black USB-C cable from keyboard rear into riser
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#1f242e',
    roughness: 0.72,
    metalness: 0.1,
  });
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 0.86, 0.16),
    new THREE.Vector3(-0.02, 1.22, 0.04),
    new THREE.Vector3(0.0, 1.58, 0.025),
    new THREE.Vector3(0.0, 1.95, 0.025),
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 28, 0.024, 10, false), cableMat);
  cable.castShadow = true;
  group.add(cable);

  // Brushed metallic USB-C plug housing
  const plug = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.14, 0.055),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.85 })
  );
  plug.position.set(-0.02, 0.92, 0.15);
  plug.castShadow = true;
  group.add(plug);

  return group;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
