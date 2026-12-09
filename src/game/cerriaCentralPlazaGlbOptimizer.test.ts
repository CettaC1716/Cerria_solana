import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC,
  createPlazaBuildingGlowUniforms,
  optimizeCentralPlazaBuildingGlb,
  scaleBitesSipsPavilionOutdoorPropGeo,
} from './cerriaCentralPlazaGlbOptimizer';
import {
  BITES_SIPS_BISTRO_TABLE_SET_SCALE,
  BITES_SIPS_PAVILION_GLB_SCALE,
  CENTRAL_PLAZA_GLB_MOUNT_Y,
  VINTAGE_CAFE_GLB_ORIGIN_SHIFT_X,
  VINTAGE_CAFE_GLB_SCALE,
} from './cerriaUrbanPlazaBuildingsBuilder';
import {
  SALON_EXTERIOR_GLB_SCALE,
  SALON_GLB_SCALE,
} from './cerriaBeautySalonRules';
import { CENTRAL_PARK_BENCHES, CENTRAL_PARK_MASTERPLAN } from './cerriaCentralParkRules';

test('optimizeCentralPlazaBuildingGlb merges static meshes by material and adds glowing window glass with ZERO extra draw calls', () => {
  const root = new THREE.Group();
  const stuccoMat = new THREE.MeshStandardMaterial({ name: 'Stucco_Warm_Ivory', color: '#f3ede0' });
  const brassMat = new THREE.MeshStandardMaterial({ name: 'Metal_Brushed_Brass', color: '#d4ab62', metalness: 0.7 });
  const glassClearMat = new THREE.MeshStandardMaterial({
    name: 'Glass_Boutique_Clear',
    color: '#d8e8f2',
    transparent: true,
    opacity: 0.2,
  });
  const glassUpperMat = new THREE.MeshStandardMaterial({
    name: 'Glass_Upper_Tinted',
    color: '#34424d',
  });
  const signMat = new THREE.MeshStandardMaterial({
    name: 'Sign_Cerria_Fascia',
    color: '#ffffff',
  });
  const lightMat = new THREE.MeshStandardMaterial({
    name: 'Light_Sconce_Warm',
    color: '#fff0d0',
    emissive: '#ffcf88',
    emissiveIntensity: 1.0,
  });

  // Create 20 scattered submeshes across 6 unique materials (simulating unmerged GLB hierarchy)
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), stuccoMat);
    m.position.set(i * 2, 0.5, 0);
    root.add(m);
  }
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), brassMat);
    m.position.set(i, 1, 1);
    root.add(m);
  }
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), glassClearMat);
    m.name = `Window_Glass_${i}`;
    m.position.set(i * 2, 1.5, 2);
    root.add(m);
  }
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), glassUpperMat);
    m.name = `Arch_Glass_${i}`;
    m.position.set(i * 2, 5.0, 2);
    root.add(m);
  }
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.6), signMat);
    m.name = `Sign_Front_${i}`;
    m.position.set(0, 3.5 + i, 2.1);
    root.add(m);
  }
  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), lightMat);
  sconce.name = 'Sconce_Glow';
  root.add(sconce);

  const glowUniforms = createPlazaBuildingGlowUniforms();
  const report = optimizeCentralPlazaBuildingGlb(root, {
    buildingId: 'TestPlazaBuilding',
    glowUniforms,
    isSoftwareGl: false,
  });

  // 20 scattered draw calls collapse cleanly to 6 (1 per unique material) — 0 extra meshes for glow!
  assert.equal(report.beforeDrawCalls, 20);
  assert.equal(report.afterDrawCalls, 6);
  assert.equal(report.savedDrawCalls, 14);
  assert.equal(report.glowingGlassMaterials, 2);
  assert.equal(report.glowingFixtureMaterials, 1);
  assert.equal(report.zFightProtectedMaterials, 3); // 2 glass mats + 1 wall sign mat

  let meshCount = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) meshCount++;
  });
  assert.equal(meshCount, 6, 'Glowing glass must add ZERO extra meshes / draw calls');

  // Verify glowing glass & Z-fighting protection properties
  assert.equal(glassClearMat.userData.__plazaZeroDrawCallGlowAttached, true);
  assert.equal(glassClearMat.depthWrite, false);
  assert.equal(glassClearMat.polygonOffset, true);
  assert.ok(glassClearMat.emissiveIntensity > 0);
  assert.equal(glassUpperMat.userData.__plazaZeroDrawCallGlowAttached, true);
  assert.equal(glassUpperMat.polygonOffset, true);
  assert.equal(signMat.polygonOffset, true);
  assert.ok(signMat.polygonOffsetFactor < 0);
});

test('Central Plaza building scales clear the 3.31m outdoor avatar & screenshot layout edits stay geometrically valid', () => {
  const outdoorAvatarHeightM = 3.31;

  // All 3 Central Plaza exterior buildings clear the 3.31m avatar at both door and awning!
  const vintageDoorM = 2.8 * VINTAGE_CAFE_GLB_SCALE;
  const vintageAwningM = 2.73 * VINTAGE_CAFE_GLB_SCALE;
  const bitesDoorM = 2.7 * BITES_SIPS_PAVILION_GLB_SCALE;
  const bitesAwningM = 2.41 * BITES_SIPS_PAVILION_GLB_SCALE;
  const salonDoorFrameM = 2.7 * SALON_EXTERIOR_GLB_SCALE;
  const salonDoorLeafM = 2.54 * SALON_EXTERIOR_GLB_SCALE;
  const salonAwningM = 2.38 * SALON_EXTERIOR_GLB_SCALE;

  assert.ok(vintageDoorM >= 3.85 && vintageAwningM > outdoorAvatarHeightM);
  assert.ok(bitesDoorM >= 3.9 && bitesAwningM > outdoorAvatarHeightM);
  assert.ok(salonDoorFrameM >= 3.7 && salonDoorLeafM > outdoorAvatarHeightM && salonAwningM > outdoorAvatarHeightM);
  assert.ok(SALON_EXTERIOR_GLB_SCALE > SALON_GLB_SCALE, 'Exterior salon scale must be larger than 0.55x-avatar interior scale');

  // Z-fighting guard: GLB exterior mounts sit cleanly above the 0.042m Central Plaza terrazzo top
  assert.ok(CENTRAL_PLAZA_GLB_MOUNT_Y > 0.042, 'GLB building mounts must clear 0.042m terrazzo top');

  // Vintage Cafe shifted West with comfortable margin from West curb (-9.50)
  const vintageOriginX = CENTRAL_PARK_MASTERPLAN.boutiqueTower.x + VINTAGE_CAFE_GLB_ORIGIN_SHIFT_X;
  const vintageWestWallX = vintageOriginX - 4.04 * VINTAGE_CAFE_GLB_SCALE;
  assert.ok(vintageOriginX < 8.0, 'Vintage Cafe must be shifted West from its old 10.52 position');
  assert.ok(
    vintageWestWallX - CENTRAL_PARK_MASTERPLAN.bounds.minX >= 9.0,
    'Vintage Cafe must keep generous margin from outer West curb (-9.50)',
  );

  // Fountain benches: 3 removed, 1 relocated north facing due South (rotY = 0)
  const benchIds = new Set(CENTRAL_PARK_BENCHES.map((b) => b.id));
  assert.equal(benchIds.has('urban_lawn_bench_n'), false);
  assert.equal(benchIds.has('urban_lawn_bench_s'), false);
  assert.equal(benchIds.has('urban_fountain_bench_se'), false);
  const nwBench = CENTRAL_PARK_BENCHES.find((b) => b.id === 'urban_fountain_bench_nw');
  assert.ok(nwBench);
  assert.equal(nwBench.rotY, 0);
  assert.ok(nwBench.z <= -10.0);
});

test('Bites & Sips outdoor bistro table, chairs, bar counter, bar stools, and coffee bike cart scale proportionally to the 3.31m avatar', () => {
  // 1. Outdoor bistro table & bentwood chairs (BITES_SIPS_BISTRO_TABLE_SET_SCALE = 2.22)
  const chairSeatWorldM = 0.46 * BITES_SIPS_BISTRO_TABLE_SET_SCALE;
  const chairBackTopWorldM = 0.85 * BITES_SIPS_BISTRO_TABLE_SET_SCALE;
  const tableTopWorldM = 0.762 * BITES_SIPS_BISTRO_TABLE_SET_SCALE;
  assert.ok(chairSeatWorldM >= 0.98 && chairSeatWorldM <= 1.15, `Bistro chair seat height (${chairSeatWorldM}m) must match 3.31m avatar knee height`);
  assert.ok(chairBackTopWorldM >= 1.8 && chairBackTopWorldM <= 2.05, `Bistro chair backrest (${chairBackTopWorldM}m) must reach avatar chest height`);
  assert.ok(tableTopWorldM >= 1.62 && tableTopWorldM <= 1.82, `Bistro tabletop (${tableTopWorldM}m) must sit at avatar waist height`);

  const makeBoxGeo = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) => {
    const g = new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ).toNonIndexed();
    g.translate((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    return g;
  };

  // 2. Outdoor side bar counter (Bar_Timber_Wood_Honey_Oak: X[4.12..4.66], Y[0.96..1.03], Z[-1.65..1.65])
  const barGeo = makeBoxGeo(4.12, 4.66, 0.96, 1.03, -1.65, 1.65);
  assert.equal(scaleBitesSipsPavilionOutdoorPropGeo(barGeo, 'Bar_Timber_Wood_Honey_Oak'), true);
  barGeo.computeBoundingBox();
  const barBox = barGeo.boundingBox!;
  assert.ok(Math.abs(barBox.min.x - BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC.barCounter.wallPivotX) < 1e-5, 'Bar inner edge must stay anchored flush against +X wall (4.12)');
  const barTopWorldM = barBox.max.y * BITES_SIPS_PAVILION_GLB_SCALE;
  assert.ok(barTopWorldM >= 1.9 && barTopWorldM <= 2.1, `Enlarged bar counter top (${barTopWorldM}m) must sit at standing elbow height for 3.31m avatar`);
  assert.ok(barBox.max.y < 2.0, 'Enlarged bar counter must stay well below wall lantern (Y = 2.03)');

  // 3. Three round wooden bar stools (Stool_Seat_Wood_Honey_Oak at cz = -1.05, 0, +1.05)
  const stool1Geo = makeBoxGeo(4.695, 5.065, 0.68, 0.74, -1.24, -0.86);
  const stool2Geo = makeBoxGeo(4.695, 5.065, 0.68, 0.74, -0.19, 0.19);
  assert.equal(scaleBitesSipsPavilionOutdoorPropGeo(stool1Geo, 'Stool_Seat_Wood_Honey_Oak'), true);
  assert.equal(scaleBitesSipsPavilionOutdoorPropGeo(stool2Geo, 'Stool_Seat_Wood_Honey_Oak'), true);
  stool1Geo.computeBoundingBox();
  stool2Geo.computeBoundingBox();
  const s1Box = stool1Geo.boundingBox!;
  const s2Box = stool2Geo.boundingBox!;
  const stoolDiameterWorldM = (s2Box.max.x - s2Box.min.x) * BITES_SIPS_PAVILION_GLB_SCALE;
  const stoolHeightWorldM = s2Box.max.y * BITES_SIPS_PAVILION_GLB_SCALE;
  assert.ok(stoolDiameterWorldM >= 0.84, `Enlarged bar stool seat diameter (${stoolDiameterWorldM}m) must fit avatar hips`);
  assert.ok(stoolHeightWorldM >= 1.38 && stoolHeightWorldM < barTopWorldM - 0.4, `Enlarged bar stool height (${stoolHeightWorldM}m) must sit cleanly below bar top (${barTopWorldM}m)`);
  assert.ok(s2Box.min.x > barBox.max.x + 0.02, 'Enlarged bar stools must sit cleanly outside the deeper bar counter edge without clipping');
  assert.ok(s2Box.min.z > s1Box.max.z + 0.4, 'Adjacent enlarged bar stools must keep comfortable spacing');

  // 4. Front coffee bike cart (Bike_Tire_Tire_Rubber_Dark: X[-1.856..-0.124], Y[-0.021..0.621], Z[3.934..4.666])
  const bikeGeo = makeBoxGeo(-1.856, 0.02, 0.0, 1.38, 3.934, 4.666);
  assert.equal(scaleBitesSipsPavilionOutdoorPropGeo(bikeGeo, 'Bike_Crate_Wood_Dark_Oak'), true);
  bikeGeo.computeBoundingBox();
  const bikeBox = bikeGeo.boundingBox!;
  const bikeHeightWorldM = bikeBox.max.y * BITES_SIPS_PAVILION_GLB_SCALE;
  assert.ok(bikeHeightWorldM >= 2.7, `Enlarged coffee bike cart height (${bikeHeightWorldM}m) must match 3.31m avatar scale`);
  assert.ok(bikeBox.min.x >= -1.9, `Bike cart left edge (${bikeBox.min.x}) must stay clear of front entry door approach (X[-2.75..-1.65])`);
  assert.ok(bikeBox.min.z >= 3.95, `Bike cart rear edge (${bikeBox.min.z}) must stay clear of ground flower trough (Z <= 3.74)`);

  barGeo.dispose();
  stool1Geo.dispose();
  stool2Geo.dispose();
  bikeGeo.dispose();
});

test('Vintage Cafe Storefront_Vintage_Red walls & Window_Frame_Charcoal trim stay true color at Dusk and Night', async () => {
  const { updateCityWindowNightLighting, invalidateCityWindowNightLightingCache } = await import(
    './cerriaNightLightingRules'
  );

  const root = new THREE.Group();
  const wallTex = new THREE.DataTexture(new Uint8Array([168, 42, 38, 255]), 1, 1);
  wallTex.needsUpdate = true;

  const storefrontWallMat = new THREE.MeshStandardMaterial({
    name: 'Storefront_Vintage_Red',
    map: wallTex,
    color: '#ffffff',
  });
  const frameMat = new THREE.MeshStandardMaterial({
    name: 'Window_Frame_Charcoal',
    color: '#3a3836',
  });
  const signMat = new THREE.MeshStandardMaterial({
    name: 'Sign_Cerria_Fascia',
    color: '#ffffff',
  });
  const glassMat = new THREE.MeshStandardMaterial({
    name: 'Glass_Storefront_Clear',
    color: '#e5e0d1',
    transparent: true,
    opacity: 0.22,
  });

  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 3.5, 0.3), storefrontWallMat);
  wallMesh.name = 'GF_Red_Wall_Storefront_Vintage_Red';
  const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.5, 0.15), frameMat);
  frameMesh.name = 'Arch_Mullion_Window_Frame_Charcoal';
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.6), signMat);
  signMesh.name = 'Sign_Front_Top';
  const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.4), glassMat);
  glassMesh.name = 'Cafe_Glass_Glass_Storefront_Clear';

  root.add(wallMesh, frameMesh, signMesh, glassMesh);

  const glowUniforms = createPlazaBuildingGlowUniforms();
  const windUniforms: import('./cerriaShadersAndAssets').BlitzWindUniforms = {
    uTime: { value: 0 },
    uWindPhase: { value: 0 },
    uWindDirection: { value: new THREE.Vector2(1, 0) },
    uWindStrength: { value: 0.2 },
    uWindGust: { value: 0 },
    uLightDirection: { value: new THREE.Vector3(0.4, 0.9, 0.3).normalize() },
    uLightColor: { value: new THREE.Color('#ffffff') },
    uShadowColor: { value: new THREE.Color('#5a4f48') },
  };

  optimizeCentralPlazaBuildingGlb(root, {
    buildingId: 'VintageCafe',
    glowUniforms,
    windUniforms,
    isSoftwareGl: false,
  });

  const mergedWall = root.getObjectByName('VintageCafe_Merged_Storefront_Vintage_Red') as THREE.Mesh;
  const mergedFrame = root.getObjectByName('VintageCafe_Merged_Window_Frame_Charcoal') as THREE.Mesh;
  const mergedSign = root.getObjectByName('VintageCafe_Merged_Sign_Cerria_Fascia') as THREE.Mesh;
  const mergedGlass = root.getObjectByName('VintageCafe_Merged_Glass_Storefront_Clear') as THREE.Mesh;

  assert.ok(mergedWall && mergedFrame && mergedSign && mergedGlass);
  assert.equal(mergedWall.userData.excludeFromNightWindowLighting, true);
  assert.equal(mergedFrame.userData.excludeFromNightWindowLighting, true);
  assert.equal(mergedGlass.userData.excludeFromNightWindowLighting, true);
  assert.equal(mergedSign.userData.cityWindowSpec?.kind, 'signage');

  const wallShader = mergedWall.material as THREE.ShaderMaterial;
  const frameShader = mergedFrame.material as THREE.ShaderMaterial;
  const signShader = mergedSign.material as THREE.ShaderMaterial;

  // Dusk (0.45) & Full Night (1.0): walls & charcoal mullions must NEVER receive glowing emissive or white tint override!
  for (const nightFactor of [0.02, 0.45, 1.0]) {
    updateCityWindowNightLighting(root, nightFactor, 5.0 + nightFactor);
    assert.equal(wallShader.uniforms.uEmissive.value.r, 0, `Red wall emissive.r must remain 0 at night=${nightFactor}`);
    assert.equal(wallShader.uniforms.uEmissive.value.g, 0, `Red wall emissive.g must remain 0 at night=${nightFactor}`);
    assert.equal(wallShader.uniforms.uEmissive.value.b, 0, `Red wall emissive.b must remain 0 at night=${nightFactor}`);
    assert.equal(wallShader.uniforms.uBaseColor.value.getHexString(), 'ffffff');

    assert.equal(frameShader.uniforms.uEmissive.value.r, 0, `Window frame emissive must remain 0 at night=${nightFactor}`);
    assert.equal(frameShader.uniforms.uBaseColor.value.getHexString(), '3a3836');
  }

  // Signage at Dusk vs Full Night should scale smoothly instead of snapping to 1.0 white at dusk
  updateCityWindowNightLighting(root, 0.16, 10.0);
  const duskSignR = signShader.uniforms.uEmissive.value.r;
  updateCityWindowNightLighting(root, 1.0, 12.0);
  const nightSignR = signShader.uniforms.uEmissive.value.r;
  assert.ok(duskSignR > 0 && nightSignR > duskSignR, 'Signage should ramp gradually from dusk to full night');

  invalidateCityWindowNightLightingCache(root);
  wallTex.dispose();
});

