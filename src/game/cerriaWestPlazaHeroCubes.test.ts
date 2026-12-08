import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  WEST_PLAZA_HERO_CUBES_LAYOUT,
  buildWestPlazaHeroCubesMonument,
  computeWestPlazaHeroCubesColliders,
  createRoundedHeroCubeGeometry,
} from './cerriaWestPlazaHeroCubesBuilder';
import { HANA_SHOP_FRONT_PATROL_WAYPOINTS } from './cerriaRealEstateKioskRules';

test('WEST_PLAZA_HERO_CUBES_LAYOUT aligns world and westPlantGroup local coordinates and clears nearby landmarks', () => {
  const { westPlantOriginX, westPlantOriginZ, localX, localY, localZ, worldX, worldY, worldZ, ringRadiusM } =
    WEST_PLAZA_HERO_CUBES_LAYOUT;

  assert.ok(Math.abs(westPlantOriginX + localX - worldX) < 1e-6);
  assert.ok(Math.abs(westPlantOriginZ + localZ - worldZ) < 1e-6);
  assert.equal(localY, 2.5);
  assert.equal(worldY, 2.5);

  const nearbyObstacles: ReadonlyArray<{ name: string; x: number; z: number; minClearanceM: number }> = [
    { name: 'lamp_t2_fashion_terrace', x: -100.85, z: 7.4, minClearanceM: ringRadiusM + 1.0 },
    { name: 'fashion_south_planter', x: -102.9, z: 6.15, minClearanceM: ringRadiusM + 2.0 },
    { name: 'fashion_bench', x: -102.9, z: 3.45, minClearanceM: ringRadiusM + 2.0 },
    { name: 'lamp_t4_cafe_corner', x: -95.55, z: 11.6, minClearanceM: ringRadiusM + 4.0 },
  ];
  for (const obs of nearbyObstacles) {
    const dist = Math.hypot(worldX - obs.x, worldZ - obs.z);
    assert.ok(
      dist >= obs.minClearanceM,
      `Expected monument to clear ${obs.name} by >= ${obs.minClearanceM}m, got ${dist.toFixed(2)}m`,
    );
  }

  for (const wp of HANA_SHOP_FRONT_PATROL_WAYPOINTS) {
    const dist = Math.hypot(worldX - wp.x, worldZ - wp.z);
    assert.ok(
      dist >= 2.2,
      `Expected monument to stay clear of Hana patrol waypoint "${wp.label}" (dist=${dist.toFixed(2)}m)`,
    );
  }

  assert.ok(
    WEST_PLAZA_HERO_CUBES_LAYOUT.triggerRadiusM > ringRadiusM &&
      WEST_PLAZA_HERO_CUBES_LAYOUT.triggerRadiusM <= 3.8,
    `Hero Cubes radial trigger must stay tightly around the glowing ring (got ${WEST_PLAZA_HERO_CUBES_LAYOUT.triggerRadiusM}m)`,
  );
});

test('createRoundedHeroCubeGeometry produces finite positions and normalized bevel normals', () => {
  const geo = createRoundedHeroCubeGeometry(1.04, 0.056, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  assert.ok(pos.count > 200);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    const nLen = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
    assert.ok(Math.abs(nLen - 1) < 1e-3, `Expected unit normal at vertex ${i}, got ${nLen}`);
  }
  geo.dispose();
});

test('buildWestPlazaHeroCubesMonument mounts cubes + smooth glowing ring and animates cleanly', () => {
  const westPlantGroup = new THREE.Group();
  const monument = buildWestPlazaHeroCubesMonument({ westPlantGroup, isSoftwareGl: false });

  assert.equal(monument.group.name, 'WestPlazaHeroCubesMonument3D');
  assert.equal(westPlantGroup.children.includes(monument.group), true);

  const greenCube = monument.group.getObjectByName('CoinGeckoHeroCube') as THREE.Mesh | undefined;
  const purpleCube = monument.group.getObjectByName('SolanaHeroCube') as THREE.Mesh | undefined;
  const floorRing = monument.group.getObjectByName('HeroCubesSmoothGlowingFloorRing') as
    | THREE.Mesh
    | undefined;
  const torusRing = monument.group.getObjectByName('HeroCubesPrimaryGlowingRing') as
    | THREE.Mesh
    | undefined;

  assert.ok(greenCube && greenCube.isMesh);
  assert.ok(purpleCube && purpleCube.isMesh);
  assert.ok(floorRing && floorRing.isMesh);
  assert.ok(torusRing && torusRing.isMesh);

  monument.update(0.5, 0.0, 0.0);
  const restSep = greenCube.position.distanceTo(purpleCube.position);
  monument.update(9.35, 0.4, 0.6);
  const splitSep = greenCube.position.distanceTo(purpleCube.position);
  assert.ok(splitSep > restSep + 0.15, `Expected periodic magnetic split (${splitSep} > ${restSep})`);

  monument.update(10.25, 1.0, 0.0);
  const greenMat = greenCube.material as THREE.ShaderMaterial;
  assert.ok(greenMat.uniforms.uPulse.value > 0.1, 'Expected magnetic reconnect rim pulse');

  monument.triggerMagneticSplit();
  monument.update(10.5, 0.2, 0.0);
  assert.ok(Number.isFinite(greenCube.position.x) && Number.isFinite(purpleCube.position.y));

  const colliders = computeWestPlazaHeroCubesColliders();
  assert.equal(colliders.length, 1);
  assert.equal(colliders[0].id, 'west_plaza_coingecko_solana_hero_cubes');
  assert.equal(colliders[0].x, WEST_PLAZA_HERO_CUBES_LAYOUT.worldX);
  assert.equal(colliders[0].z, WEST_PLAZA_HERO_CUBES_LAYOUT.worldZ);
});
