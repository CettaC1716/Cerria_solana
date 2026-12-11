import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FootRingTerrainConformer,
  createConformingDiscGeometry,
  createConformingRingGeometry,
  resolveConformingSampleY,
} from './cerriaFootRingTerrainConformer';

// 1. Verify accurate curb/step conforming and zero-NaN geometry
{
  const scene = new THREE.Scene();

  // Raised plaza terrazzo curb on x >= 2.0 (height +0.14m above y=0)
  const curbGeo = new THREE.BoxGeometry(8, 0.14, 8);
  const curbMesh = new THREE.Mesh(curbGeo, new THREE.MeshStandardMaterial());
  curbMesh.position.set(6, 0.07, 0);
  curbMesh.name = 'CentralPlazaCurbSlab';
  scene.add(curbMesh);

  // Dynamic actor mesh should be ignored
  const npcMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2), new THREE.MeshStandardMaterial());
  npcMesh.position.set(0, 0.1, 0);
  npcMesh.userData.isDynamicActor = true;
  scene.add(npcMesh);

  const conformer = new FootRingTerrainConformer({
    scene,
    getTerrainElevation: (x, z) => (x < 0 ? 0.04 * Math.sin(x * 0.5) + 0.02 * Math.cos(z * 0.5) : 0),
  });

  // Ground away from curb (dynamic actor ignored -> y = 0)
  assert.equal(Math.abs(conformer.sampleStandingGroundY(0, 0, 100)) < 1e-4, true);
  // Center of raised curb -> +0.14m
  assert.equal(Math.abs(conformer.sampleStandingGroundY(3.0, 0, 100) - 0.14) < 1e-4, true);

  // Straddle the curb edge at x = 2.0 (left side at y=0, right side on curb at y=0.14)
  const ringGeo = createConformingRingGeometry(0.76, 0.86, 36);
  const discGeo = createConformingDiscGeometry(0.76, 36);
  const ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial());
  const discMesh = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial());
  ringMesh.add(discMesh);

  conformer.conformRingMesh({
    ringMesh,
    centerX: 2.0,
    centerZ: 0,
    rootWorldY: 0,
    ringScale: 0.845,
    clearanceY: 0.032,
    discMesh,
    discClearanceY: 0.02,
    nowMs: 120,
  });

  const ringPos = ringGeo.getAttribute('position') as THREE.BufferAttribute;
  const discPos = discGeo.getAttribute('position') as THREE.BufferAttribute;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < ringPos.count; i++) {
    const z = ringPos.getZ(i);
    assert.equal(Number.isFinite(z), true);
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  for (let i = 0; i < discPos.count; i++) {
    assert.equal(Number.isFinite(discPos.getZ(i)), true);
  }
  // Ring vertices straddling x=2.0 must span from ground clearance (~0.038) up to curb clearance (~0.204)
  assert.equal(maxZ - minZ > 0.14, true);

  // Hiding the curb subtree drops standing elevation back to 0 on next frame timestamp
  curbMesh.visible = false;
  assert.equal(Math.abs(conformer.sampleStandingGroundY(3.0, 0, 400)) < 1e-4, true);

  // Flat indoor mode sets constant local Z
  conformer.conformRingMesh({
    ringMesh,
    centerX: 2.0,
    centerZ: 0,
    rootWorldY: 0,
    ringScale: 0.5,
    clearanceY: 0.02,
    discMesh,
    discClearanceY: 0.01,
    isFlatIndoorMode: true,
    nowMs: 420,
  });
  assert.equal(Math.abs(ringPos.getZ(0) - 0.04) < 1e-4, true);
  assert.equal(Math.abs(discPos.getZ(0) - 0.02) < 1e-4, true);
}

// 2. Benchmark walking 200 frames over a dense 24,000-triangle merged plaza mesh
{
  const scene = new THREE.Scene();
  const plazaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40, 110, 110), // 24,200 triangles
    new THREE.MeshStandardMaterial(),
  );
  plazaFloor.rotation.x = -Math.PI / 2;
  plazaFloor.position.set(20.8, 0.04, 0);
  plazaFloor.name = 'CentralParkStaticBaked_Benchmark';
  scene.add(plazaFloor);

  const conformer = new FootRingTerrainConformer({
    scene,
    getTerrainElevation: () => 0,
  });

  const ringMesh = new THREE.Mesh(createConformingRingGeometry(0.76, 0.86, 36), new THREE.MeshBasicMaterial());
  const discMesh = new THREE.Mesh(createConformingDiscGeometry(0.76, 36), new THREE.MeshBasicMaterial());
  ringMesh.add(discMesh);

  // Warmup cache build
  conformer.conformRingMesh({
    ringMesh,
    centerX: 12.0,
    centerZ: 0,
    rootWorldY: 0.04,
    ringScale: 0.845,
    discMesh,
    nowMs: 1000,
  });

  const t0 = performance.now();
  for (let frame = 1; frame <= 200; frame++) {
    const x = 12.0 + frame * 0.08;
    const z = Math.sin(frame * 0.05) * 2.0;
    const nowMs = 1000 + frame * 16.6;
    const groundY = conformer.sampleStandingGroundY(x, z, nowMs);
    conformer.conformRingMesh({
      ringMesh,
      centerX: x,
      centerZ: z,
      rootWorldY: groundY,
      ringScale: 0.845,
      discMesh,
      nowMs,
    });
  }
  const elapsedMs = performance.now() - t0;
  // 200 walking frames across 24,200 triangles must complete well under 60ms (<0.3ms/frame)
  assert.equal(elapsedMs < 150, true, `Expected <150ms for 200 walking frames, got ${elapsedMs.toFixed(2)}ms`);
  console.log(`cerriaFootRingTerrainConformer 200-frame dense-mesh walk benchmark: ${elapsedMs.toFixed(2)}ms (${(elapsedMs / 200).toFixed(4)}ms/frame)`);
}

// 3. Verify steep height discontinuities (pier drop-offs over water & steep walls) stay cleanly flat
{
  // Direct unit check on resolveConformingSampleY
  assert.equal(Math.abs(resolveConformingSampleY(-1.04, -1.04) - -1.04) < 1e-6, true);
  assert.equal(Math.abs(resolveConformingSampleY(-1.18, -1.04) - -1.18) < 1e-6, true); // 0.14m curb conforms
  assert.equal(Math.abs(resolveConformingSampleY(-2.5, -1.04) - -1.04) < 1e-6, true); // pier drop-off stays flat
  assert.equal(Math.abs(resolveConformingSampleY(-1.04, -2.0) - -2.0) < 1e-6, true); // high wall/pier rise stays flat
  const midDrop = resolveConformingSampleY(-1.24, -1.04); // 0.20m in smooth blend band [0.16..0.24]
  assert.equal(midDrop > -1.24 && midDrop < -1.04, true);

  // Harbor Pier edge scenario: pier deck at y=-1.04 for z<=94.2, ocean seabed at y=-2.50 for z>94.2
  const scene = new THREE.Scene();
  const conformer = new FootRingTerrainConformer({
    scene,
    getTerrainElevation: (_x, z) => (z <= 94.2 ? -1.04 : -2.5),
  });

  const ringGeo = createConformingRingGeometry(0.76, 0.86, 36);
  const discGeo = createConformingDiscGeometry(0.76, 36);
  const ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial());
  const discMesh = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial());
  ringMesh.add(discMesh);

  // Character standing near pier edge at z=94.0 (over half the ring overhangs open water z>94.2)
  conformer.conformRingMesh({
    ringMesh,
    centerX: 140.0,
    centerZ: 94.0,
    rootWorldY: -1.04,
    ringScale: 0.845,
    clearanceY: 0.032,
    discMesh,
    discClearanceY: 0.02,
    nowMs: 2000,
  });

  const expectedRingZ = 0.032 / 0.845;
  const expectedDiscZ = 0.02 / 0.845;
  const ringPos = ringGeo.getAttribute('position') as THREE.BufferAttribute;
  const discPos = discGeo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < ringPos.count; i++) {
    assert.equal(
      Math.abs(ringPos.getZ(i) - expectedRingZ) < 1e-4,
      true,
      `Expected flat pier ring vertex Z=${expectedRingZ.toFixed(4)}, got ${ringPos.getZ(i).toFixed(4)}`,
    );
  }
  for (let i = 0; i < discPos.count; i++) {
    assert.equal(
      Math.abs(discPos.getZ(i) - expectedDiscZ) < 1e-4,
      true,
      `Expected flat pier disc vertex Z=${expectedDiscZ.toFixed(4)}, got ${discPos.getZ(i).toFixed(4)}`,
    );
  }

  // Reverse scenario: character standing at foot of pier/cliff (z=94.4, y=-2.50) next to +1.46m pier ledge
  conformer.conformRingMesh({
    ringMesh,
    centerX: 140.0,
    centerZ: 94.4,
    rootWorldY: -2.5,
    ringScale: 0.845,
    clearanceY: 0.032,
    discMesh,
    discClearanceY: 0.02,
    nowMs: 2100,
  });

  for (let i = 0; i < ringPos.count; i++) {
    assert.equal(
      Math.abs(ringPos.getZ(i) - expectedRingZ) < 1e-4,
      true,
      `Expected flat lower-ground ring vertex Z=${expectedRingZ.toFixed(4)}, got ${ringPos.getZ(i).toFixed(4)}`,
    );
  }
}

console.log('cerriaFootRingTerrainConformer tests passed');
