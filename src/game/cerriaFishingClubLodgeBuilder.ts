/**
 * ============================================================================
 * HIDDEN FOREST FISHING CLUB LODGE — 3D BUILDER (WEST HILLTOP PLATEAU)
 * ============================================================================
 * Rustic timber & stone alpine angler lodge placed on the flat +8.50m
 * `west_villa` hilltop plateau (`x = -141.2, z = -22.0`), facing East (+X)
 * toward the West Scenic Ridge Highway driveway.
 * Framed by realistic organic branching alpine pines & warm porch lighting.
 */

import * as THREE from 'three';
import { FISHING_CLUB_LODGE_SPEC } from './cerriaHiddenForestRules';
import { createProceduralTreePrototype } from './cerriaProceduralTreeEngine';

export interface FishingClubLodgeHandle {
  group: THREE.Group;
  lanternLights: THREE.Mesh[];
  updateVisuals: (timeSec: number, nightFactor?: number) => void;
  dispose: () => void;
}

function createLodgeSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#3b2416';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#c89b52';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = 'rgba(255, 224, 178, 0.06)';
  for (let y = 16; y < 144; y += 16) {
    ctx.fillRect(14, y, 484, 5);
  }

  ctx.fillStyle = '#fde68a';
  ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FISHING CLUB LODGE', 256, 62);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('• HIDDEN FOREST HOLLOW •', 256, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLanternHaloTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(185, 255, 232, 0.95)');
  grad.addColorStop(0.4, 'rgba(52, 211, 153, 0.36)');
  grad.addColorStop(1.0, 'rgba(16, 185, 129, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildFishingClubLodge3D(options?: {
  enableShadows?: boolean;
}): FishingClubLodgeHandle {
  const enableShadows = options?.enableShadows ?? true;
  const group = new THREE.Group();
  group.name = 'HiddenForestFishingClubLodge';
  group.position.set(
    FISHING_CLUB_LODGE_SPEC.centerX,
    FISHING_CLUB_LODGE_SPEC.baseY,
    FISHING_CLUB_LODGE_SPEC.centerZ,
  );

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const lanternLights: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  // Warm PBR alpine materials so porch lanterns & moonlight illuminate the lodge warmly at night
  const matStone = trackMat(new THREE.MeshStandardMaterial({ color: 0x747a7d, roughness: 0.92 }));
  const matDarkTimber = trackMat(new THREE.MeshStandardMaterial({ color: 0x4f321f, roughness: 0.86 }));
  const matCedarLog = trackMat(new THREE.MeshStandardMaterial({ color: 0x82522f, roughness: 0.82 }));
  const matPorchDeck = trackMat(new THREE.MeshStandardMaterial({ color: 0x99663f, roughness: 0.8 }));
  const matRoofPine = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e5242, roughness: 0.78 }));
  const matRoofTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0x362216, roughness: 0.85 }));
  const matDoor = trackMat(new THREE.MeshStandardMaterial({ color: 0x331e12, roughness: 0.82 }));
  const matBrass = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.7 }),
  );
  const matWarmWindow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
  );
  const matEmeraldGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      emissive: new THREE.Color(0x34d399),
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );
  const matBoatHull = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c6e58, roughness: 0.72 }));
  const matSteppingStone = trackMat(new THREE.MeshStandardMaterial({ color: 0x8a908d, roughness: 0.92 }));

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, rotZ);
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = enableShadows;
    group.add(mesh);
    return mesh;
  };

  // 1. River-stone foundation & wooden porch deck facing East (+X toward Ridge Highway)
  addBox(8.8, 0.55, 10.6, -0.35, 0.275, 0, matStone);
  addBox(3.1, 0.42, 9.6, 5.45, 0.21, 0, matPorchDeck);
  addBox(0.95, 0.2, 3.6, 7.35, 0.1, 0, matStone);

  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 0.1, 7)),
      matSteppingStone,
    );
    stone.position.set(8.6 + i * 1.45, 0.04, i % 2 === 0 ? -0.32 : 0.34);
    stone.receiveShadow = enableShadows;
    group.add(stone);
  }

  // 2. Main cedar cabin walls + horizontal corner timber framing
  addBox(8.1, 3.7, 9.9, -0.35, 2.4, 0, matCedarLog);
  const cornerPosts: readonly [number, number][] = [
    [-4.35, -4.9],
    [-4.35, 4.9],
    [3.65, -4.9],
    [3.65, 4.9],
  ];
  for (const [px, pz] of cornerPosts) {
    addBox(0.42, 3.9, 0.42, px, 2.45, pz, matDarkTimber);
  }

  // 3. Steep alpine A-frame pitched roof with generous eaves + porch canopy
  const roofSlopeLen = 7.4;
  const roofPitch = 0.54;
  addBox(11.6, 0.32, roofSlopeLen, 0.9, 5.65, -3.15, matRoofPine, -roofPitch, 0, 0);
  addBox(11.6, 0.32, roofSlopeLen, 0.9, 5.65, 3.15, matRoofPine, roofPitch, 0, 0);
  addBox(11.9, 0.42, 0.42, 0.9, 7.45, 0, matRoofTrim);

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.95, 0);
  gableShape.lineTo(4.95, 0);
  gableShape.lineTo(0, 3.1);
  gableShape.closePath();
  const gableGeo = trackGeo(
    new THREE.ExtrudeGeometry(gableShape, { depth: 8.0, bevelEnabled: false }),
  );
  gableGeo.rotateY(Math.PI / 2);
  const gableMesh = new THREE.Mesh(gableGeo, matCedarLog);
  gableMesh.position.set(-4.35, 4.25, 0);
  gableMesh.castShadow = enableShadows;
  gableMesh.receiveShadow = enableShadows;
  group.add(gableMesh);

  // 4. River-stone chimney rising along the West rear wall
  addBox(1.55, 7.5, 1.85, -4.75, 3.75, -1.4, matStone);
  addBox(1.85, 0.28, 2.15, -4.75, 7.55, -1.4, matDarkTimber);

  // 5. Front porch timber columns & side railings
  addBox(0.32, 3.85, 0.32, 6.55, 2.35, -4.35, matDarkTimber);
  addBox(0.32, 3.85, 0.32, 6.55, 2.35, 4.35, matDarkTimber);
  addBox(0.32, 3.85, 0.32, 6.55, 2.35, -1.85, matDarkTimber);
  addBox(0.32, 3.85, 0.32, 6.55, 2.35, 1.85, matDarkTimber);
  addBox(0.18, 0.14, 2.5, 6.55, 1.25, -3.1, matDarkTimber);
  addBox(0.18, 0.14, 2.5, 6.55, 1.25, 3.1, matDarkTimber);
  addBox(2.9, 0.14, 0.18, 5.1, 1.25, -4.35, matDarkTimber);
  addBox(2.9, 0.14, 0.18, 5.1, 1.25, 4.35, matDarkTimber);

  // 6. Welcoming Front Door & Glowing Windows
  addBox(0.28, 2.75, 1.85, 3.72, 1.82, 0, matDarkTimber);
  addBox(0.34, 2.52, 1.56, 3.75, 1.72, 0, matDoor);
  addBox(0.12, 0.14, 0.26, 3.95, 1.65, 0.45, matBrass);
  addBox(0.08, 0.42, 0.42, 3.94, 2.25, 0, matEmeraldGlow);

  const windowSpecs: readonly [number, number, number, number, number, number][] = [
    [3.76, 2.35, -3.0, 0.18, 1.25, 1.55],
    [3.76, 2.35, 3.0, 0.18, 1.25, 1.55],
    [-0.35, 2.35, -5.0, 2.2, 1.25, 0.18],
    [-0.35, 2.35, 5.0, 2.2, 1.25, 0.18],
  ];
  for (const [wx, wy, wz, ww, wh, wd] of windowSpecs) {
    addBox(ww + 0.08, wh + 0.16, wd + 0.16, wx, wy, wz, matDarkTimber);
    addBox(ww + 0.12, wh - 0.12, wd - 0.12, wx, wy, wz, matWarmWindow);
  }

  // 7. Hanging Porch Lanterns + Soft Warm Porch PointLight for Night Visibility
  const haloTex = createLanternHaloTexture();
  if (haloTex) disposableTextures.push(haloTex);
  const haloMat = trackMat(
    new THREE.SpriteMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      ...(haloTex ? { map: haloTex } : {}),
    }),
  );
  for (const lz of [-1.85, 1.85]) {
    addBox(0.08, 0.48, 0.08, 6.72, 3.45, lz, matDarkTimber);
    const bulb = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
      matEmeraldGlow,
    );
    bulb.position.set(6.72, 3.12, lz);
    group.add(bulb);
    lanternLights.push(bulb);

    const halo = new THREE.Sprite(haloMat);
    halo.position.set(6.72, 3.12, lz);
    halo.scale.set(2.1, 2.1, 1);
    group.add(halo);
  }

  const porchLight = new THREE.PointLight(0xffd27a, 18.0, 22, 1.35);
  porchLight.position.set(6.6, 3.2, 0);
  group.add(porchLight);

  // 8. Carved Timber Club Signboard over the front porch gable
  const signTex = createLodgeSignTexture();
  if (signTex) disposableTextures.push(signTex);
  const signMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      ...(signTex ? { map: signTex } : {}),
    }),
  );
  addBox(0.26, 1.22, 4.1, 6.62, 4.35, 0, matDarkTimber);
  const signFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.88, 1.04)),
    signMat,
  );
  signFace.position.set(6.77, 4.35, 0);
  signFace.rotation.y = Math.PI / 2;
  group.add(signFace);

  // 9. Angler Club Props: Wooden Fishing Rod Rack + Resting Wooden Skiff
  addBox(0.18, 1.75, 0.18, 0.0, 0.88, -6.2, matDarkTimber);
  addBox(0.18, 1.75, 0.18, 2.4, 0.88, -6.2, matDarkTimber);
  addBox(2.7, 0.14, 0.22, 1.2, 1.45, -6.2, matDarkTimber);
  for (let i = 0; i < 4; i++) {
    const rod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.025, 0.04, 2.8, 6)),
      matBrass,
    );
    rod.position.set(0.45 + i * 0.5, 1.35, -6.0);
    rod.rotation.x = -0.22;
    group.add(rod);
  }
  addBox(3.6, 0.55, 1.25, -2.5, 0.35, 6.45, matBoatHull, 0, 0.14, 0);

  // 10. Three Realistic Organic Branching Alpine Pines Framing the Lodge Flanks
  const pineProto = createProceduralTreePrototype('alpine_pine', 84217);
  const pineSpecs: readonly [number, number, number, number][] = [
    [-6.0, -7.4, 1.02, 0.4],
    [-6.4, 7.8, 1.12, 2.2],
    [4.4, -8.0, 0.92, 4.5],
  ];
  const lodgeBarkInst = new THREE.InstancedMesh(
    pineProto.barkGeometry,
    pineProto.barkMaterial,
    pineSpecs.length,
  );
  const lodgeLeafInst = new THREE.InstancedMesh(
    pineProto.leafGeometry,
    pineProto.leafMaterial,
    pineSpecs.length,
  );
  lodgeBarkInst.castShadow = enableShadows;
  lodgeBarkInst.receiveShadow = enableShadows;
  lodgeLeafInst.castShadow = enableShadows;
  lodgeLeafInst.receiveShadow = enableShadows;
  lodgeLeafInst.customDepthMaterial = pineProto.leafDepthMaterial;

  const dummy = new THREE.Object3D();
  pineSpecs.forEach(([tx, tz, sc, ry], idx) => {
    dummy.position.set(tx, -0.08, tz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    lodgeBarkInst.setMatrixAt(idx, dummy.matrix);
    lodgeLeafInst.setMatrixAt(idx, dummy.matrix);
  });
  lodgeBarkInst.instanceMatrix.needsUpdate = true;
  lodgeLeafInst.instanceMatrix.needsUpdate = true;
  lodgeBarkInst.computeBoundingSphere();
  lodgeLeafInst.computeBoundingSphere();
  group.add(lodgeBarkInst, lodgeLeafInst);

  return {
    group,
    lanternLights,
    updateVisuals: (timeSec: number, nightFactor = 0) => {
      pineProto.windUniform.value = timeSec;
      pineProto.nightLiftUniform.value = nightFactor;
      pineProto.barkMaterial.emissiveIntensity = 0.14 * nightFactor;
    },
    dispose: () => {
      pineProto.dispose();
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
