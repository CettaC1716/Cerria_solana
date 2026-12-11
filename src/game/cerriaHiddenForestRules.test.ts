import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FISHING_CLUB_LODGE_SPEC,
  HIDDEN_FOREST_BRIDGE_SPEC,
  HIDDEN_FOREST_EXIT_GATE,
  HIDDEN_FOREST_LAKE_SPEC,
  HIDDEN_FOREST_ORIGIN_Y,
  HIDDEN_FOREST_OUTFLOW_RIVER_SPEC,
  HIDDEN_FOREST_PIER_SPEC,
  HIDDEN_FOREST_SPAWN,
  HIDDEN_FOREST_WATER_SURFACE_Y,
  clampHiddenForestPlayerPosition,
  detectHiddenForestFishingWater,
  evaluateFishingClubLodgePorchElevation,
  evaluateHiddenForestLakeSdf,
  evaluateHiddenForestOutflowRiverSdf,
  evaluateHiddenForestRiverSdf,
  evaluateHiddenForestWaterSdf,
  getFishingClubLodgeObstacles,
  getHiddenForestOutflowRiverCenterZ,
  getHiddenForestTerrainY,
  getHiddenForestWalkableY,
  isPointOnHiddenForestBridge,
  isPointOnHiddenForestPier,
} from './cerriaHiddenForestRules';
import { getTerrainElevation } from './cerriaPlanetCurvature';
import {
  COASTAL_HILL_DRIVEWAY_SPANS,
  HILL_VILLA_PLATEAUS,
  evaluateHillVillaPlateauSdf,
} from './cerriaCoastalHillsRules';
import {
  FISH_SPECIES_CATALOG,
  detectNearbyFishingWaterZone,
  evaluateShorelineWaveHeight,
  formatFishingWaterZoneLabel,
  pickShorelineFishSpecies,
  rollRandomCaughtFish,
  type FishingWaterZoneId,
} from './cerriaFishingMarket';
import * as THREE from 'three';
import { buildFishingClubLodge3D } from './cerriaFishingClubLodgeBuilder';
import { buildHiddenForestHollowScene } from './cerriaHiddenForestBuilder';
import {
  createBroadleafForestShrubPrototype,
  createProceduralTreePrototype,
  createShorelineReedClumpPrototype,
  type ProceduralTreeSpecies,
} from './cerriaProceduralTreeEngine';

test('Fishing Club Lodge sits cleanly on the flat +8.50m west_villa plateau beside the open driveway', () => {
  const westVilla = HILL_VILLA_PLATEAUS.find((p) => p.id === 'west_villa');
  assert.ok(westVilla, 'west_villa plateau should exist');

  assert.equal(FISHING_CLUB_LODGE_SPEC.baseY, westVilla.elevY);
  assert.ok(
    FISHING_CLUB_LODGE_SPEC.centerX > westVilla.minX + 4.0 &&
      FISHING_CLUB_LODGE_SPEC.centerX < westVilla.maxX - 4.0,
    'Lodge center X must fit well inside west_villa plateau',
  );
  assert.ok(
    FISHING_CLUB_LODGE_SPEC.centerZ >= COASTAL_HILL_DRIVEWAY_SPANS.westZMin &&
      FISHING_CLUB_LODGE_SPEC.centerZ <= COASTAL_HILL_DRIVEWAY_SPANS.westZMax,
    'Lodge Z must align with the guardrail-free west highway driveway',
  );

  const plateauSdf = evaluateHillVillaPlateauSdf(
    FISHING_CLUB_LODGE_SPEC.centerX,
    FISHING_CLUB_LODGE_SPEC.centerZ,
  );
  assert.ok(plateauSdf < 0, 'Lodge center must sit strictly inside the flat plateau');

  // Return spawn & inward front-porch radial door pad must be clear of every Lodge OBB collider
  const obstacles = getFishingClubLodgeObstacles();
  assert.ok(obstacles.length >= 40, 'Lodge should cover building, porch/terrace, and clearing props');

  const isBlockedByAnyObb = (px: number, pz: number, radius = 0): boolean => {
    for (const obb of obstacles) {
      const dx = px - obb.x;
      const dz = pz - obb.z;
      const c = Math.cos(obb.rotY);
      const s = Math.sin(obb.rotY);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < obb.halfX + radius && Math.abs(lz) < obb.halfZ + radius) {
        return true;
      }
    }
    return false;
  };

  assert.equal(
    isBlockedByAnyObb(FISHING_CLUB_LODGE_SPEC.returnSpawn.x, FISHING_CLUB_LODGE_SPEC.returnSpawn.z, 0.45),
    false,
    'Return spawn must be completely clear of every lodge OBB collider',
  );
  assert.equal(
    isBlockedByAnyObb(FISHING_CLUB_LODGE_SPEC.doorX, FISHING_CLUB_LODGE_SPEC.doorZ, 0.45),
    false,
    'Inward front-porch radial door pad must be completely clear of every lodge OBB collider',
  );

  // Inward radial interaction pad sits directly on the covered front porch deck
  assert.ok(
    FISHING_CLUB_LODGE_SPEC.doorX > FISHING_CLUB_LODGE_SPEC.porchMinX &&
      FISHING_CLUB_LODGE_SPEC.doorX < FISHING_CLUB_LODGE_SPEC.porchMaxX,
    'Radial interaction pad must sit inward inside the covered front porch deck',
  );
  assert.ok(
    Math.abs(FISHING_CLUB_LODGE_SPEC.doorY - FISHING_CLUB_LODGE_SPEC.porchDeckTopY) < 1e-6,
    'Radial interaction pad Y must rest flush on top of the timber porch deck',
  );
  assert.ok(
    Math.abs(
      getTerrainElevation(FISHING_CLUB_LODGE_SPEC.doorX, FISHING_CLUB_LODGE_SPEC.doorZ) -
        FISHING_CLUB_LODGE_SPEC.porchDeckTopY,
    ) < 1e-4,
    'getTerrainElevation at radial door pad must lift player & pad onto the timber porch deck',
  );

  // Front steps smoothly rise from baseY (8.5m) up to porchDeckTopY (9.554m)
  const midFrontStepX = FISHING_CLUB_LODGE_SPEC.centerX + 6.69 * FISHING_CLUB_LODGE_SPEC.avatarScale;
  const midFrontStepY = evaluateFishingClubLodgePorchElevation(
    midFrontStepX,
    FISHING_CLUB_LODGE_SPEC.centerZ,
  );
  assert.ok(
    midFrontStepY > FISHING_CLUB_LODGE_SPEC.baseY + 0.3 &&
      midFrontStepY < FISHING_CLUB_LODGE_SPEC.porchDeckTopY - 0.3,
    'Front steps must smoothly ramp between hilltop plateau and porch deck',
  );
  assert.equal(
    isBlockedByAnyObb(midFrontStepX, FISHING_CLUB_LODGE_SPEC.centerZ, 0.45),
    false,
    'Central front steps corridor must be unobstructed',
  );

  // Building perimeter railings & campfire clearing props must all have solid colliders
  const cx = FISHING_CLUB_LODGE_SPEC.centerX;
  const cz = FISHING_CLUB_LODGE_SPEC.centerZ;
  const s = FISHING_CLUB_LODGE_SPEC.avatarScale;
  const mustBlockPoints: readonly [string, number, number][] = [
    ['front porch east-south railing', cx + 5.86 * s, cz + 3.6 * s],
    ['south terrace railing', cx - 0.5 * s, cz + 7.16 * s],
    ['stone fire pit', cx + 4.8, cz + 16.2],
    ['east campfire log bench', cx + 4.8 + 2.15 * 1.45, cz + 16.2 - 0.75 * 1.45],
    ['trail signpost', cx + 8.8, cz + 18.2],
    ['highlighted mossy boulder', cx + 9.5, cz + 16.4],
    ['clearing shrub beside signpost', cx + 9.6, cz + 18.8],
    ['pine trunk beside boulder', cx + 10.6, cz + 15.8],
  ];
  for (const [label, px, pz] of mustBlockPoints) {
    assert.equal(
      isBlockedByAnyObb(px, pz, 0.05),
      true,
      `Expected solid OBB collider covering ${label}`,
    );
  }
});

test('Hidden Forest Hollow water SDFs carve river & lake cleanly while keeping spawn dry', () => {
  const spawnSample = evaluateHiddenForestWaterSdf(HIDDEN_FOREST_SPAWN.x, HIDDEN_FOREST_SPAWN.z);
  assert.ok(spawnSample.waterSdf > 4.0, 'Trailhead spawn must sit on dry forest meadow');

  const lakeCenter = evaluateHiddenForestLakeSdf(
    HIDDEN_FOREST_LAKE_SPEC.centerX,
    HIDDEN_FOREST_LAKE_SPEC.centerZ,
  );
  assert.ok(lakeCenter < -10.0, 'Forest lake center must be deep inside lake SDF');

  const riverMid = evaluateHiddenForestRiverSdf(
    HIDDEN_FOREST_BRIDGE_SPEC.centerX,
    HIDDEN_FOREST_BRIDGE_SPEC.centerZ,
  );
  assert.ok(riverMid < -1.0, 'River under the arched bridge must be water');

  const lakeBedY = getHiddenForestTerrainY(
    HIDDEN_FOREST_LAKE_SPEC.centerX,
    HIDDEN_FOREST_LAKE_SPEC.centerZ,
  );
  assert.ok(
    lakeBedY < HIDDEN_FOREST_WATER_SURFACE_Y - 1.0,
    'Lakebed terrain must sit cleanly below water surface',
  );
});

test('Arched timber bridge & lakeside fishing pier elevate walkable surface above water', () => {
  const bx = HIDDEN_FOREST_BRIDGE_SPEC.centerX;
  const bz = HIDDEN_FOREST_BRIDGE_SPEC.centerZ;
  assert.equal(isPointOnHiddenForestBridge(bx, bz), true);
  assert.ok(
    getHiddenForestWalkableY(bx, bz) > HIDDEN_FOREST_WATER_SURFACE_Y + 1.4,
    'Bridge arch crest must rise well above river surface',
  );

  const px = HIDDEN_FOREST_PIER_SPEC.centerX;
  const pz = HIDDEN_FOREST_PIER_SPEC.tipZ + 1.0;
  assert.equal(isPointOnHiddenForestPier(px, pz), true);
  assert.ok(
    getHiddenForestWalkableY(px, pz) > HIDDEN_FOREST_WATER_SURFACE_Y + 0.5,
    'Fishing pier deck must stay dry above lake surface',
  );
});

test('Player position clamping allows bridge & pier traversal while preventing deep water wading', () => {
  // Bridge center stays unblocked
  const onBridge = clampHiddenForestPlayerPosition(
    HIDDEN_FOREST_BRIDGE_SPEC.centerX,
    HIDDEN_FOREST_BRIDGE_SPEC.centerZ,
  );
  assert.equal(onBridge.x, HIDDEN_FOREST_BRIDGE_SPEC.centerX);
  assert.equal(onBridge.z, HIDDEN_FOREST_BRIDGE_SPEC.centerZ);

  // Pier tip stays unblocked
  const onPier = clampHiddenForestPlayerPosition(
    HIDDEN_FOREST_PIER_SPEC.centerX,
    HIDDEN_FOREST_PIER_SPEC.tipZ + 0.5,
  );
  assert.equal(onPier.x, HIDDEN_FOREST_PIER_SPEC.centerX);

  // Attempting to step into lake edge pushes player back near dry bank
  const pushed = clampHiddenForestPlayerPosition(
    HIDDEN_FOREST_LAKE_SPEC.centerX - 15.0,
    HIDDEN_FOREST_LAKE_SPEC.centerZ,
  );
  const pushedSdf = evaluateHiddenForestWaterSdf(pushed.x, pushed.z).waterSdf;
  assert.ok(pushedSdf >= -0.6, 'Clamped shoreline position should not enter deep water');

  // Exit gate remains reachable
  const atExit = clampHiddenForestPlayerPosition(
    HIDDEN_FOREST_EXIT_GATE.x,
    HIDDEN_FOREST_EXIT_GATE.z,
  );
  assert.ok(
    Math.hypot(atExit.x - HIDDEN_FOREST_EXIT_GATE.x, atExit.z - HIDDEN_FOREST_EXIT_GATE.z) < 0.1,
  );
});

test('Hidden Forest Hollow detects both forest_lake (pier) and forest_river (bridge) fishing spots', () => {
  const pierSpot = detectHiddenForestFishingWater(
    HIDDEN_FOREST_PIER_SPEC.centerX,
    HIDDEN_FOREST_PIER_SPEC.tipZ + 0.5,
  );
  assert.equal(pierSpot.canFish, true);
  assert.equal(pierSpot.zoneId, 'forest_lake');
  assert.equal(pierSpot.zoneLabel, 'Hidden Forest Lake');

  const bridgeSpot = detectHiddenForestFishingWater(
    HIDDEN_FOREST_BRIDGE_SPEC.centerX,
    HIDDEN_FOREST_BRIDGE_SPEC.centerZ,
  );
  assert.equal(bridgeSpot.canFish, true);
  assert.equal(bridgeSpot.zoneId, 'forest_river');
  assert.equal(bridgeSpot.zoneLabel, 'Hidden Forest River');

  const farSpawnSpot = detectHiddenForestFishingWater(
    HIDDEN_FOREST_SPAWN.x,
    HIDDEN_FOREST_SPAWN.z,
  );
  assert.equal(farSpawnSpot.canFish, false);
  assert.equal(farSpawnSpot.zoneId, null);
});

test('Shoreline fishing market supports forest_river and forest_lake zones with calm ripples & catch rolls', () => {
  assert.equal(formatFishingWaterZoneLabel('forest_river'), 'Hidden Forest River');
  assert.equal(formatFishingWaterZoneLabel('forest_lake'), 'Hidden Forest Lake');

  const lakeWave = evaluateShorelineWaveHeight(5, 5, 1.25, 'forest_lake');
  const oceanWave = evaluateShorelineWaveHeight(5, 5, 1.25, 'east_beach');
  assert.ok(Math.abs(lakeWave.heightY) < Math.abs(oceanWave.heightY) + 0.05);

  const riverSpecies = pickShorelineFishSpecies({
    waterZone: 'forest_river',
    lightingPreset: 'dawn',
    castPower: 0.75,
    rng: () => 0.42,
  });
  assert.ok(riverSpecies.speciesId.length > 0);

  const caughtLake = rollRandomCaughtFish({
    waterZone: 'forest_lake',
    caughtByAccount: 'test-angler',
    lightingPreset: 'dusk',
    castPower: 0.85,
    rng: () => 0.9,
  });
  assert.equal(caughtLake.waterZone, 'forest_lake');
  assert.equal(caughtLake.waterZoneLabel, 'Hidden Forest Lake');
  assert.ok(caughtLake.weightKg > 0 && caughtLake.sellValueCercoin >= 10);
});

test('Headless Three.js smoke tests for Fishing Club Lodge and isolated Hidden Forest Hollow scene', () => {
  const lodge = buildFishingClubLodge3D({ enableShadows: false });
  assert.equal(lodge.group.position.x, FISHING_CLUB_LODGE_SPEC.centerX);
  assert.equal(lodge.group.position.y, FISHING_CLUB_LODGE_SPEC.baseY);
  assert.equal(lodge.group.position.z, FISHING_CLUB_LODGE_SPEC.centerZ);
  assert.ok(lodge.group.children.length > 10);
  assert.ok(
    lodge.bakedStaticMeshCount >= 6 && lodge.bakedStaticMeshCount <= 12,
    `Expected static Woodland Lodge geometry to bake into 6–12 material draw calls (got ${lodge.bakedStaticMeshCount})`,
  );
  assert.ok(
    FISHING_CLUB_LODGE_SPEC.avatarScale >= 1.5,
    'Lodge architecture must be calibrated >= 1.5× for Cerria 3.31m outdoor avatar',
  );
  const bakedBox = new THREE.Box3();
  for (const child of lodge.group.children) {
    if (child instanceof THREE.Mesh && child.name.startsWith('BakedWoodlandLodge_')) {
      child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox) bakedBox.union(child.geometry.boundingBox);
    }
  }
  assert.ok(
    bakedBox.max.y >= 11.5,
    `Expected avatar-scaled Woodland Lodge height >= 11.5m (got ${bakedBox.max.y.toFixed(2)}m)`,
  );
  lodge.updateVisuals(8.4, 0.85);
  lodge.dispose();

  const hollow = buildHiddenForestHollowScene({ enableShadows: false });
  assert.equal(hollow.group.visible, false, 'Isolated Hollow must start hidden (0 main-city draw calls)');
  assert.equal(hollow.group.position.y, HIDDEN_FOREST_ORIGIN_Y);
  assert.ok(hollow.terrainMesh.geometry.attributes.position.count > 1000);

  const wfMain = hollow.group.getObjectByName('HiddenForestWaterfallMain') as THREE.Mesh | undefined;
  assert.ok(wfMain, 'Expected HiddenForestWaterfallMain mesh in Hollow scene');
  const wfPos = wfMain.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wfPos.count; i++) {
    const wx = wfMain.position.x + wfPos.getX(i);
    const wy = wfMain.position.y + wfPos.getY(i);
    const wz = wfMain.position.z + wfPos.getZ(i);
    if (wy > HIDDEN_FOREST_WATER_SURFACE_Y + 0.05) {
      const ty = getHiddenForestTerrainY(wx, wz);
      assert.ok(
        wy > ty + 0.15,
        `Waterfall vertex at (${wx.toFixed(2)}, ${wy.toFixed(2)}, ${wz.toFixed(2)}) clipped behind terrain (ty=${ty.toFixed(2)})`,
      );
    }
  }

  hollow.updateVisuals(12.5, 'night', 'kabut', 2.0);
  hollow.updateVisuals(25.0, 'day', 'cerah', 12.0);
  hollow.dispose();
});

test('Procedural organic tree engine builds lightweight city-matched painterly multi-petal leaf clouds & sculpted 3D undergrowth', () => {
  const speciesList: ProceduralTreeSpecies[] = [
    'alpine_pine',
    'tall_spruce',
    'forest_oak',
    'riverside_birch',
  ];

  for (const sp of speciesList) {
    const proto = createProceduralTreePrototype(sp, 12345);
    assert.ok(
      proto.stats.barkTriangles > 200,
      `${sp} must generate multi-level branching bark geometry`,
    );
    assert.ok(
      proto.stats.leafCards >= 180,
      `${sp} must generate abundant multi-petal leaf cluster cards (got ${proto.stats.leafCards})`,
    );
    assert.equal(
      proto.stats.leafTriangles,
      proto.stats.leafCards * 2,
      `${sp} must use lightweight 2-triangle multi-petal cards matching Cerria city trees`,
    );
    assert.ok(
      proto.stats.leafTriangles <= 1200,
      `${sp} canopy must stay ultra-lightweight <= 1200 triangles (got ${proto.stats.leafTriangles})`,
    );
    assert.ok(proto.stats.maxHeight > 4.0, `${sp} must reach realistic forest tree height`);
    assert.ok(proto.barkGeometry.attributes.aWindWeight, `${sp} bark must include aWindWeight`);
    assert.ok(proto.leafGeometry.attributes.aLeafCenter, `${sp} leaves must include aLeafCenter`);
    assert.ok(proto.leafGeometry.attributes.aLeafLocalPos, `${sp} leaves must include aLeafLocalPos`);
    assert.ok(proto.leafGeometry.attributes.aLeafPlaneSeed, `${sp} leaves must include aLeafPlaneSeed`);
    assert.ok(proto.leafGeometry.attributes.aClusterNormal, `${sp} leaves must include smooth spherical aClusterNormal`);
    assert.ok(proto.leafGeometry.attributes.aWindWeight, `${sp} leaves must include aWindWeight`);
    assert.ok(proto.leafMaterial instanceof THREE.ShaderMaterial, `${sp} foliage must use custom painterly ShaderMaterial`);
    assert.ok(proto.leafDepthMaterial instanceof THREE.ShaderMaterial, `${sp} foliage must provide dappled customDepthMaterial`);
    assert.ok(proto.leafMaterial.uniforms.uWindTime, `${sp} foliage shader must expose uWindTime`);
    assert.ok(proto.leafMaterial.uniforms.uNightFactor, `${sp} foliage shader must expose uNightFactor`);
    assert.equal(proto.leafMaterial.side, THREE.DoubleSide);
    proto.dispose();
  }

  const shrub = createBroadleafForestShrubPrototype(88421);
  assert.ok(shrub.leafCount >= 8);
  assert.ok((shrub.leafGeometry.index?.count ?? 0) / 3 > 300, 'Broadleaf shrub must have sculpted 3D curved blades');
  assert.ok(shrub.stemGeometry && (shrub.stemGeometry.index?.count ?? 0) / 3 > 100);
  shrub.dispose();

  const reeds = createShorelineReedClumpPrototype(55193);
  assert.ok(reeds.leafCount >= 8);
  assert.ok((reeds.leafGeometry.index?.count ?? 0) / 3 > 120);
  reeds.dispose();
});

test('Hidden Forest Hollow night lighting rig activates cleanly at 02:00 live clock and turns off at noon', () => {
  const hollow = buildHiddenForestHollowScene({ enableShadows: false });

  const lightsByName = new Map<string, THREE.Light>();
  hollow.group.traverse((obj) => {
    if ((obj as THREE.Light).isLight && obj.name) {
      lightsByName.set(obj.name, obj as THREE.Light);
    }
  });

  const requiredLights = [
    'HollowMoonHemisphereLight',
    'HollowMoonbeamLight',
    'HollowCampfirePointLight',
    'HollowPierLanternPointLight',
    'HollowBridgeLanternPointLight',
    'HollowExitGatePointLight',
    'HollowWaterfallMistPointLight',
    'HollowTrailWarmPointLight',
  ];
  for (const name of requiredLights) {
    assert.ok(lightsByName.has(name), `Missing night lighting rig light: ${name}`);
  }

  // Live 02:00 clock should activate full night lighting even if manual preset prop is 'day'
  hollow.updateVisuals(14.2, 'day', 'cerah', 2.0);
  assert.ok((lightsByName.get('HollowMoonHemisphereLight')?.intensity ?? 0) >= 1.0);
  assert.ok((lightsByName.get('HollowMoonbeamLight')?.intensity ?? 0) >= 0.8);
  assert.ok((lightsByName.get('HollowCampfirePointLight')?.intensity ?? 0) >= 30.0);
  assert.ok((lightsByName.get('HollowPierLanternPointLight')?.intensity ?? 0) >= 30.0);
  assert.ok((lightsByName.get('HollowBridgeLanternPointLight')?.intensity ?? 0) >= 25.0);

  // Midday 12:00 should turn night-only fill & lantern lights back off
  hollow.updateVisuals(22.0, 'day', 'cerah', 12.0);
  assert.equal(lightsByName.get('HollowMoonHemisphereLight')?.intensity, 0);
  assert.equal(lightsByName.get('HollowPierLanternPointLight')?.intensity, 0);
  assert.equal(lightsByName.get('HollowBridgeLanternPointLight')?.intensity, 0);

  // Verify Oasis Lake water surface, sculpted speckled/moss-capped boulders, pebbles & notched lilies
  const meshNames = new Set<string>();
  hollow.group.traverse((obj) => {
    if (obj.name) meshNames.add(obj.name);
  });
  assert.ok(meshNames.has('HiddenForestOasisWaterSurface'), 'Missing Oasis optical water surface');
  assert.ok(meshNames.has('HiddenForestExitGroundCircle'), 'Missing trailhead exit ground circle marker');
  assert.ok(meshNames.has('HollowSpeckledGraniteBoulders'), 'Missing speckled granite boulders');
  assert.ok(meshNames.has('HollowMossCappedLakeBoulders'), 'Missing moss-capped lake boulders');
  assert.ok(meshNames.has('HollowSubmergedLakePebbles'), 'Missing submerged lakebed pebbles');
  assert.ok(meshNames.has('HollowNotchedLilyPads'), 'Missing notched lotus lily pads');
  assert.ok(meshNames.has('HollowSwayingBroadleafFerns'), 'Missing 3D swaying broadleaf ferns');
  assert.ok(meshNames.has('HollowSwayingShoreReeds'), 'Missing 3D swaying shoreline reeds');

  hollow.dispose();
});

test('Eastern outflow river drains smoothly from Forest Lake into deep forest while remaining strictly non-enterable', () => {
  // Mouth connects seamlessly to East shore of Forest Lake
  const mouthZ = getHiddenForestOutflowRiverCenterZ(25.0);
  assert.ok(
    evaluateHiddenForestOutflowRiverSdf(25.0, mouthZ) < -2.0,
    'Outflow river mouth should be deep water at x = 25',
  );

  // Deep outflow river at x = 52 cuts cleanly below water surface through the East valley rim
  const farCenterZ = getHiddenForestOutflowRiverCenterZ(52.0);
  assert.ok(
    evaluateHiddenForestOutflowRiverSdf(52.0, farCenterZ) < -2.0,
    'Outflow river should continue flowing deep into the East forest',
  );
  const farBedY = getHiddenForestTerrainY(52.0, farCenterZ);
  assert.ok(
    farBedY < HIDDEN_FOREST_WATER_SURFACE_Y - 0.8,
    `Outflow riverbed at x=52 must be carved below water surface (got ${farBedY})`,
  );

  // Player attempting to walk into the Eastern outflow river corridor is strictly blocked
  const blocked = clampHiddenForestPlayerPosition(38.0, mouthZ);
  assert.ok(
    blocked.x <= HIDDEN_FOREST_OUTFLOW_RIVER_SPEC.playerBlockMaxX + 0.01,
    `Player must not enter outflow river canyon (got x=${blocked.x})`,
  );
  const farBlocked = clampHiddenForestPlayerPosition(58.0, 22.0);
  assert.ok(farBlocked.x <= 42.01, 'Player must stay inside main valley east boundary');
});

test('Biologically accurate 5-habitat fish mapping separates City Oasis Lake, Hidden Forest River/Lake, East Beach Reef, and East Harbor Pier', () => {
  const allZones: FishingWaterZoneId[] = [
    'central_oasis',
    'forest_river',
    'forest_lake',
    'east_beach',
    'east_harbor',
  ];

  // Every zone has a rich species pool spanning Common, Uncommon, Rare, and Mythic
  for (const zone of allZones) {
    const pool = FISH_SPECIES_CATALOG.filter((s) => s.waterZone === zone);
    assert.ok(pool.length >= 7, `${zone} must have at least 7 distinct species (got ${pool.length})`);
    for (const tier of ['Common', 'Uncommon', 'Rare', 'Mythic'] as const) {
      assert.ok(
        pool.some((s) => s.rarity === tier),
        `${zone} must include at least one ${tier} species`,
      );
    }
  }

  // City Oasis Lake (central_oasis): ONLY ornamental koi, goldfish, carp, medaka, loaches, bitterlings — ZERO bass/trout/snakehead/gar/saltwater!
  const oasisIds = new Set(
    FISH_SPECIES_CATALOG.filter((s) => s.waterZone === 'central_oasis').map((s) => s.speciesId),
  );
  assert.ok(oasisIds.has('koi_ogon') && oasisIds.has('nishikigoi') && oasisIds.has('ginbuna') && oasisIds.has('medaka'));
  for (const forbidden of ['blackbass', 'bluegill', 'kamuruchi', 'gar', 'amago', 'yamame', 'iwana', 'seabass', 'kuromaguro', 'aori']) {
    assert.equal(oasisIds.has(forbidden), false, `Central Oasis Lake must NEVER contain ${forbidden}`);
  }

  // Hidden Forest Lake (forest_lake): wild lake predators & game fish (Bass, Bluegill, Snakehead, Alligator Gar, Wild Carp, Smelt)
  const forestLakeIds = new Set(
    FISH_SPECIES_CATALOG.filter((s) => s.waterZone === 'forest_lake').map((s) => s.speciesId),
  );
  for (const expected of ['blackbass', 'bluegill', 'kamuruchi', 'gar', 'wakasagi', 'magoi']) {
    assert.ok(forestLakeIds.has(expected), `Hidden Forest Lake must contain ${expected}`);
  }

  // Hidden Forest River (forest_river): cold mountain stream trout, char, sweetfish, chubs, eel
  const forestRiverIds = new Set(
    FISH_SPECIES_CATALOG.filter((s) => s.waterZone === 'forest_river').map((s) => s.speciesId),
  );
  for (const expected of ['amago', 'yamame', 'iwana', 'ayu', 'oikawa_male', 'unagi']) {
    assert.ok(forestRiverIds.has(expected), `Hidden Forest River must contain ${expected}`);
  }

  // East Beach Reef (east_beach): shallow coral reef & sandy beach species + Bigfin Reef Squid (NO Harbor Seabass or Bluefin Tuna!)
  const reefIds = new Set(
    FISH_SPECIES_CATALOG.filter((s) => s.waterZone === 'east_beach').map((s) => s.speciesId),
  );
  for (const expected of ['budai', 'tatsunootoshigo', 'kijihata', 'suzumedai', 'shirogisu', 'hirame', 'aori', 'kue']) {
    assert.ok(reefIds.has(expected), `East Beach Reef must contain ${expected}`);
  }
  for (const forbidden of ['seabass', 'kuromaguro', 'kihada', 'tachiuo', 'blackbass']) {
    assert.equal(reefIds.has(forbidden), false, `East Beach Reef must NOT contain ${forbidden}`);
  }

  // East Harbor Pier (east_harbor): harbor pier & deepwater pelagic species + Golden Cuttlefish
  const harborIds = new Set(
    FISH_SPECIES_CATALOG.filter((s) => s.waterZone === 'east_harbor').map((s) => s.speciesId),
  );
  for (const expected of ['seabass', 'aji', 'saba', 'kurodai', 'kuromaguro', 'kihada', 'tachiuo', 'kouika']) {
    assert.ok(harborIds.has(expected), `East Harbor Pier must contain ${expected}`);
  }

  // Deterministic roll check across 100 samples per zone verifies strict habitat isolation
  let seed = 1337;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (const zone of allZones) {
    for (let i = 0; i < 60; i++) {
      const picked = pickShorelineFishSpecies({
        waterZone: zone,
        lightingPreset: i % 2 === 0 ? 'day' : 'night',
        castPower: (i % 10) / 10,
        rng,
      });
      assert.equal(picked.waterZone, zone, `Picked ${picked.speciesId} (${picked.waterZone}) when fishing in ${zone}`);
    }
  }

  // Geographic shoreline detection distinguishes Central Oasis Lake, East Beach Reef (Beach Club), and East Harbor Pier (Kai Harbor & seawalls)
  const oasisSpot = detectNearbyFishingWaterZone(-31.0, 14.5);
  assert.equal(oasisSpot.canFish, true);
  assert.equal(oasisSpot.zoneId, 'central_oasis');
  assert.equal(oasisSpot.zoneLabel, 'Central Oasis Lake');

  const beachReefSpot = detectNearbyFishingWaterZone(132.0, -12.0);
  assert.equal(beachReefSpot.canFish, true);
  assert.equal(beachReefSpot.zoneId, 'east_beach');
  assert.equal(beachReefSpot.zoneLabel, 'East Beach Reef');

  const harborPierSpot = detectNearbyFishingWaterZone(132.0, 68.0);
  assert.equal(harborPierSpot.canFish, true);
  assert.equal(harborPierSpot.zoneId, 'east_harbor');
  assert.equal(harborPierSpot.zoneLabel, 'East Harbor Pier');

  const northSeawallSpot = detectNearbyFishingWaterZone(112.0, -120.0);
  assert.equal(northSeawallSpot.canFish, true);
  assert.equal(northSeawallSpot.zoneId, 'east_harbor');
});

test('Stylized GLSL campfire shader powers both Woodland Lodge and Hidden Forest Hollow campfires cleanly', () => {
  const lodge = buildFishingClubLodge3D({ enableShadows: false });
  const hollow = buildHiddenForestHollowScene({ enableShadows: false });

  const collectShaderFireNames = (root: THREE.Object3D) => {
    const found = new Map<string, THREE.Object3D>();
    root.traverse((obj) => {
      if (obj.name.startsWith('StylizedCampfire')) {
        found.set(obj.name, obj);
      }
    });
    return found;
  };

  for (const [label, sceneRoot] of [
    ['WoodlandLodge', lodge.group],
    ['HiddenForestHollow', hollow.group],
  ] as const) {
    const parts = collectShaderFireNames(sceneRoot);
    for (const reqName of [
      'StylizedCampfireEmberBed',
      'StylizedCampfireOuterFlame',
      'StylizedCampfireInnerCore',
      'StylizedCampfireGlowAura',
      'StylizedCampfireSparks',
    ]) {
      assert.ok(parts.has(reqName), `${label} must include ${reqName}`);
    }

    const outer = parts.get('StylizedCampfireOuterFlame') as THREE.Mesh;
    const outerMat = outer.material as THREE.ShaderMaterial;
    assert.ok(outerMat instanceof THREE.ShaderMaterial, `${label} outer flame must use ShaderMaterial`);
    assert.ok(outerMat.uniforms.uTime, `${label} outer flame must expose uTime`);
    assert.ok(outerMat.uniforms.uNightFactor, `${label} outer flame must expose uNightFactor`);

    const sparks = parts.get('StylizedCampfireSparks') as THREE.Points;
    assert.ok(sparks.isPoints, `${label} sparks must use THREE.Points`);
    assert.ok(sparks.geometry.attributes.aSeed, `${label} sparks must define GPU aSeed attribute`);
    assert.ok(sparks.geometry.attributes.aSpeed, `${label} sparks must define GPU aSpeed attribute`);
  }

  lodge.updateVisuals(18.5, 0.9);
  hollow.updateVisuals(18.5, 'night', 'cerah', 23.0);

  const lodgeOuterMat = (
    lodge.group.getObjectByName('StylizedCampfireOuterFlame') as THREE.Mesh
  ).material as THREE.ShaderMaterial;
  assert.equal(lodgeOuterMat.uniforms.uTime.value, 18.5);
  assert.equal(lodgeOuterMat.uniforms.uNightFactor.value, 0.9);

  const hollowOuterMat = (
    hollow.group.getObjectByName('StylizedCampfireOuterFlame') as THREE.Mesh
  ).material as THREE.ShaderMaterial;
  assert.equal(hollowOuterMat.uniforms.uTime.value, 18.5);
  assert.ok(hollowOuterMat.uniforms.uNightFactor.value >= 0.95);

  lodge.dispose();
  hollow.dispose();
});

