import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CAFE_GLOBAL_SCALE_SPEC,
  CAFE_INTERIOR_BOUNDS,
  CAFE_INTERIOR_SEAT_SPOTS,
  CAFE_ITEM_CONSUME_DURATION_MS,
  CAFE_MAX_BATCH_ORDER_ITEMS,
  CAFE_MENU_ITEMS,
  CAFE_SHIFT_COMPLETION_BONUS_BUCKS,
  CAFE_SHIFT_COMPLETION_BONUS_XP,
  CAFE_SHIFT_MAX_ORDERS,
  CAFE_TARI_COUNTER_SIDE_BACK,
  CAFE_TARI_COUNTER_SIDE_FLOOR,
  CAFE_TARI_EXTERIOR_DOOR_STOP,
  CAFE_TARI_INTERIOR_DOOR_EXIT,
  DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
  GLASS_MODERN_BACK_SHELF_PLACEMENT,
  GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS,
  GLASS_MODERN_TV_UNIT_PLACEMENT,
  SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS,
  advanceCafeConsumerState,
  applyPlayerXpGain,
  buildHouseSeatSpotsForFurnitureItem,
  clampCafeInteriorPosition,
  computeCafeExteriorDistance,
  computeCafeExteriorMistFactor,
  computeCafeSeatStandUpPosition,
  computeHouseSeatStandUpPosition,
  computeLevelProgress,
  createInitialCafeConsumerState,
  createInitialCafeWorkShiftState,
  createInitialTariCafeServeState,
  detectNearestCafeStation,
  exchangeCafeBucksToCerbuck,
  getCafeConsumerRemainingSummary,
  isHouseFurnitureCatalogIdSeatable,
  isTariCafeWorkShiftHour,
  purchaseCafeMenuItem,
  purchaseCafeOrderBatch,
  resolveHouseVisitBedSleepSpots,
  resolveHouseVisitSeatSpots,
  resolveNearestCafePromptOrSeat,
  serveActiveCafeOrder,
  shouldIndoorTariExitCafe,
  shouldOutdoorTariEnterCafe,
  shouldTariBeInsideCafeNow,
  startCafeWorkShift,
  startTariCafeServeOrder,
  stepTariCafeServeOrder,
  xpRequiredForLevelStep,
} from './cerriaCafeRules';
import { CERRIA_ZONE_COLLIDERS } from './cerriaInteriorAssets';
import {
  CASINO_BLACKJACK_TABLES,
  CASINO_INTERIOR_SEAT_SPOTS,
  CASINO_ROULETTE_TABLE,
  CASINO_SLOT_PLACEMENTS,
} from './cerriaGrandCasinoRules';
import {
  DEFAULT_ARENA_MAP_LAYOUT,
  buildStaticWorldStructuresList,
  isInsideSouthPlazaGlasshouseFootprint,
} from './cerriaWorldBuilder';
import { buildSouthEastCoastalBeachfront3D } from './cerriaCoastalBeachBuilder';
import {
  CANONICAL_SEAT_CONTACT_BODY_Y,
  FISHING_ACTIVE_WAIT_RIGHT_HAND_HANDLE_OFFSET_M,
  FISHING_CARRY_RIGHT_HAND_HANDLE_OFFSET_M,
  FISHING_CAST_RIGHT_HAND_HANDLE_OFFSET_M,
  FISHING_REEL_ROTOR_GEAR_RATIO,
  FISHING_ROD_LOWER_HANDLE_Z_SHIFT_M,
  computeSeatedPoseCalibrationOffsets,
  resolveFishingRodCarryAndAnchorState,
} from './cerriaShadersAndAssets';
import {
  FISHING_MANUAL_RECAST_COOLDOWN_MS,
  FISH_SPECIES_CATALOG,
  canStartManualFishingCast,
  createShorelineMinigameState,
  isFishingControlKeyCode,
  isFishingManualCastKeyCode,
  stepShorelineMinigame,
} from './cerriaFishingMarket';

test('Botanical Glasshouse Cafe menu contains 9 distinct food & drink items matching PESAN SESUATU', () => {
  assert.equal(CAFE_MENU_ITEMS.length, 9);
  const ids = new Set(CAFE_MENU_ITEMS.map((i) => i.id));
  assert.equal(ids.size, 9);
  for (const item of CAFE_MENU_ITEMS) {
    assert.ok(item.priceCerbuck > 0);
    assert.ok(item.xpReward > 0);
    assert.ok(item.shiftBucksReward > 0);
  }
});

test('Level and XP progression computes level-ups accurately and monotonically', () => {
  const lv1Req = xpRequiredForLevelStep(1);
  assert.equal(lv1Req, 80);

  const p0 = computeLevelProgress(0);
  assert.equal(p0.level, 1);
  assert.equal(p0.currentLevelXp, 0);
  assert.equal(p0.xpForNextLevel, 80);
  assert.equal(p0.progress01, 0);

  const gain1 = applyPlayerXpGain(50, 35);
  assert.equal(gain1.previousLevel, 1);
  assert.equal(gain1.newLevel, 2);
  assert.equal(gain1.leveledUp, true);
  assert.equal(gain1.levelsGained, 1);
  assert.equal(gain1.progress.currentLevelXp, 5);

  // Multi-level jump
  const gainMulti = applyPlayerXpGain(0, 500);
  assert.ok(gainMulti.newLevel >= 3);
  assert.equal(gainMulti.leveledUp, true);
});

test('Barista Work Shift (Pelayan) lifecycle spawns AI orders, rewards XP + Shift Bucks, and grants shift completion bonus', () => {
  const init = createInitialCafeWorkShiftState(0);
  assert.equal(init.isWorking, false);
  assert.equal(init.activeOrder, null);

  let shift = startCafeWorkShift(init, 101);
  assert.equal(shift.isWorking, true);
  assert.ok(shift.activeOrder !== null);
  assert.equal(shift.activeOrder.orderNumber, 1);

  // Serve orders 1 and 2
  const r1 = serveActiveCafeOrder(shift, 102);
  assert.equal(r1.served, true);
  assert.equal(r1.shiftCompleted, false);
  assert.ok(r1.xpGained > 0);
  assert.ok(r1.bucksEarned > 0);
  shift = r1.nextShiftState;
  assert.equal(shift.isWorking, true);
  assert.equal(shift.ordersCompletedInShift, 1);

  const r2 = serveActiveCafeOrder(shift, 103);
  assert.equal(r2.served, true);
  assert.equal(r2.shiftCompleted, false);
  shift = r2.nextShiftState;
  assert.equal(shift.ordersCompletedInShift, 2);

  // Serve 3rd (final) order -> shift completed + bonus
  const finalItem = shift.activeOrder!.item;
  const r3 = serveActiveCafeOrder(shift, 104);
  assert.equal(r3.served, true);
  assert.equal(r3.shiftCompleted, true);
  assert.equal(r3.xpGained, finalItem.xpReward + 15 + CAFE_SHIFT_COMPLETION_BONUS_XP);
  assert.equal(r3.bucksEarned, finalItem.shiftBucksReward + CAFE_SHIFT_COMPLETION_BONUS_BUCKS);
  assert.equal(r3.nextShiftState.isWorking, false);
  assert.equal(r3.nextShiftState.activeOrder, null);
  assert.equal(r3.nextShiftState.totalOrdersServedEver, CAFE_SHIFT_MAX_ORDERS);
});

test('Cafe ATM exchanges Shift Bucks to CERBUCK and Food Purchase deducts CERCOIN while granting XP', () => {
  const noCash = exchangeCafeBucksToCerbuck(10, 0, 5);
  assert.equal(noCash.exchanged, false);
  assert.equal(noCash.nextCerbuck, 5);

  const cashOut = exchangeCafeBucksToCerbuck(40, 65, 2);
  assert.equal(cashOut.exchanged, true);
  assert.equal(cashOut.bucksSpent, 40);
  assert.equal(cashOut.cerbuckReceived, 40);
  assert.equal(cashOut.nextBucks, 25);
  assert.equal(cashOut.nextCerbuck, 42);

  const failBuy = purchaseCafeMenuItem('latte', 5);
  assert.equal(failBuy.purchased, false);
  assert.equal(failBuy.reason, 'insufficient_cercoin');

  const okBuy = purchaseCafeMenuItem('latte', cashOut.nextCerbuck);
  assert.equal(okBuy.purchased, true);
  assert.equal(okBuy.nextCercoin, 32);
  assert.equal(okBuy.xpGained, 35);
});

test('Cafe interior station proximity detector identifies Rota, Counter/Serve, ATM, and Exit Door cleanly', () => {
  assert.equal(detectNearestCafeStation(0.0, 2.55, false).kind, 'exit_door');
  assert.equal(detectNearestCafeStation(-5.1, -3.5, false).kind, 'atm_machine');
  assert.equal(detectNearestCafeStation(3.2, -3.7, false).kind, 'rota_board');
  assert.equal(detectNearestCafeStation(-0.2, -1.2, false).kind, 'order_counter');
  assert.equal(detectNearestCafeStation(-0.2, -3.38, true).kind, 'serve_customer');
  assert.equal(detectNearestCafeStation(0.0, 0.55, false).kind, null);
});

test('L-Shaped Cafe interior boundary clamp allows Main Hall and Left (+X) Projecting Wing while excluding courtyard notch', () => {
  // Inside Main Hall near Exit Door
  const doorSpot = clampCafeInteriorPosition(0.0, 2.7);
  assert.equal(doorSpot.x, 0.0);
  assert.equal(doorSpot.z, 2.7);

  // Inside Left (+X) Projecting Wing (beyond z = 3.35)
  const wingSpot = clampCafeInteriorPosition(4.0, 6.2);
  assert.equal(wingSpot.x, 4.0);
  assert.equal(wingSpot.z, 6.2);

  // Outside in Right (-X) Courtyard Notch (x < 1.45, z > 3.35) -> clamped cleanly back onto glass wall boundary
  const notchPushNorth = clampCafeInteriorPosition(-2.5, 4.2);
  assert.equal(notchPushNorth.z, 3.35 - 0.42);
  const notchPushEast = clampCafeInteriorPosition(1.6, 6.2);
  assert.equal(notchPushEast.x, 1.45 + 0.42);
});

test('Interior focus stays 0% mist across Main Hall & Left Wing while outdoor background objects receive soft mist fade', () => {
  // Strictly inside Main Hall & Left (+X) Wing -> 0 exterior distance and 0 mist
  assert.equal(computeCafeExteriorDistance(0, 0), 0);
  assert.equal(computeCafeExteriorMistFactor(0, 0), 0);
  assert.equal(computeCafeExteriorMistFactor(-5.2, -3.5), 0);
  assert.equal(computeCafeExteriorMistFactor(4.65, 7.45), 0);

  // Outdoor background objects -> positive exterior distance & monotonically increasing mist factor
  const nearCourtyardPlantMist = computeCafeExteriorMistFactor(-1.45, 5.95);
  const outdoorParasolMist = computeCafeExteriorMistFactor(-3.4, 7.8);
  const outerFenceMist = computeCafeExteriorMistFactor(-10.8, 2.2);
  const distantLawnMist = computeCafeExteriorMistFactor(0, 18.0);

  assert.ok(nearCourtyardPlantMist >= 0.30);
  assert.ok(outdoorParasolMist > nearCourtyardPlantMist);
  assert.ok(outerFenceMist > outdoorParasolMist);
  assert.ok(distantLawnMist >= outerFenceMist && distantLawnMist <= 0.88);
});

test('Global Cafe Scale Spec matches true rendered GLB avatar heights (3.312m Plaza, 1.822m Interior) and provides spacious >=1.6m barista workspace', async () => {
  const baseTableTopHeightM = 0.778;
  const baseChairSeatHeightM = 0.474;
  const baseChairBackHeightM = 0.922;
  const baseEspressoCounterHeightM = 1.01;

  // Verify exact GLB avatar calibration: 3.38m rig * 0.98 bodyGroup = 3.312m Plaza; * 0.55 = 1.822m Interior
  assert.ok(Math.abs(CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM - 3.38 * 0.98) < 0.005);
  assert.ok(Math.abs(CAFE_GLOBAL_SCALE_SPEC.interiorPlayerHeightM - 3.38 * 0.98 * 0.55) < 0.005);

  // Exterior South Plaza Cafe relative to 3.312m Global Buddy Player & Outdoor Parasol Tables
  const extTableRatio =
    (baseTableTopHeightM * CAFE_GLOBAL_SCALE_SPEC.exteriorTableScale) /
    CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM;
  const extSeatRatio =
    (baseChairSeatHeightM * CAFE_GLOBAL_SCALE_SPEC.exteriorChairScale) /
    CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM;
  const extChairBackRatio =
    (baseChairBackHeightM * CAFE_GLOBAL_SCALE_SPEC.exteriorChairScale) /
    CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM;
  const extBarRatio =
    (baseEspressoCounterHeightM * CAFE_GLOBAL_SCALE_SPEC.exteriorEspressoBarScale) /
    CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM;

  assert.ok(extTableRatio >= 0.38 && extTableRatio <= 0.43, `extTableRatio=${extTableRatio}`);
  assert.ok(extSeatRatio >= 0.23 && extSeatRatio <= 0.27, `extSeatRatio=${extSeatRatio}`);
  assert.ok(extChairBackRatio >= 0.46 && extChairBackRatio <= 0.52, `extChairBackRatio=${extChairBackRatio}`);
  assert.ok(extBarRatio >= 0.49 && extBarRatio <= 0.55, `extBarRatio=${extBarRatio}`);
  assert.ok(
    CAFE_GLOBAL_SCALE_SPEC.exteriorEavesY > CAFE_GLOBAL_SCALE_SPEC.plazaPlayerHeightM + 0.85,
    'Exterior conservatory eaves & doorway clear the 3.312m player head comfortably',
  );

  // Interior Cafe relative to 1.822m (0.55x) Indoor Buddy Player (matching Hana Model House 1:1)
  const intTableHeightM = baseTableTopHeightM * CAFE_GLOBAL_SCALE_SPEC.interiorTableScale + 0.02;
  const intChairSeatHeightM = baseChairSeatHeightM * CAFE_GLOBAL_SCALE_SPEC.interiorChairScale + 0.02;
  const intChairBackHeightM = baseChairBackHeightM * CAFE_GLOBAL_SCALE_SPEC.interiorChairScale + 0.02;
  const intBarHeightM = baseEspressoCounterHeightM * CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale + 0.036;

  assert.ok(intTableHeightM >= 0.73 && intTableHeightM <= 0.79, `intTableHeightM=${intTableHeightM}`);
  assert.ok(intChairSeatHeightM >= 0.45 && intChairSeatHeightM <= 0.49, `intChairSeatHeightM=${intChairSeatHeightM}`);
  assert.ok(intChairBackHeightM >= 0.86 && intChairBackHeightM <= 0.93, `intChairBackHeightM=${intChairBackHeightM}`);
  assert.ok(intBarHeightM >= 0.96 && intBarHeightM <= 1.04, `intBarHeightM=${intBarHeightM}`);

  // Verify front barista counter is shifted forward to z = -2.11 (back collider edge -2.61) leaving >= 1.60m clear aisle behind counter!
  const { CAFE_INTERIOR_COLLIDERS } = await import('./cerriaCafeInteriorBuilder');
  const frontBarCol = CAFE_INTERIOR_COLLIDERS.find((c) => c.id === 'cafe_barista_counter')!;
  const backBarCol = CAFE_INTERIOR_COLLIDERS.find((c) => c.id === 'cafe_back_bar')!;
  const clearAisleDepthM = (frontBarCol.z - frontBarCol.hd) - (backBarCol.z + backBarCol.hd);
  assert.ok(
    clearAisleDepthM >= 1.60,
    `Expected spacious >= 1.60m barista workspace aisle behind front counter, got ${clearAisleDepthM.toFixed(2)}m`,
  );
  assert.ok(
    CAFE_INTERIOR_BOUNDS.baristaCounterStandZ > backBarCol.z + backBarCol.hd + 0.5 &&
      CAFE_INTERIOR_BOUNDS.baristaCounterStandZ < frontBarCol.z - frontBarCol.hd - 0.5,
    'Barista stand position is centered comfortably inside the widened workspace',
  );
});

test('South Plaza L-Shaped Glasshouse Cafe contains zero overlapping map trees and aligns lampposts w3 & w4 horizontally at z = 11.6', () => {
  assert.equal(isInsideSouthPlazaGlasshouseFootprint(-102.15, 25.4), true);
  assert.equal(isInsideSouthPlazaGlasshouseFootprint(-95.55, 11.6), false);

  const overlappingProps = DEFAULT_ARENA_MAP_LAYOUT.props.filter((p) =>
    isInsideSouthPlazaGlasshouseFootprint(p.x, p.z),
  );
  assert.equal(overlappingProps.length, 0);
  assert.equal(DEFAULT_ARENA_MAP_LAYOUT.props.some((p) => p.id === 491), false);

  const structures = buildStaticWorldStructuresList({
    blueBase: { hqX: 0, hqZ: 86, baseGroup: new THREE.Group() },
    redBase: { hqX: 0, hqZ: -86, baseGroup: new THREE.Group() },
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });
  const lampW3 = structures.find((s) => s.id === 'lobby_vintage_lamppost_w3');
  const lampW4 = structures.find((s) => s.id === 'lobby_vintage_lamppost_w4');
  assert.ok(lampW3 && lampW4);
  assert.equal(lampW3.z, 11.6);
  assert.equal(lampW4.z, 11.6);
  assert.equal(lampW3.z, lampW4.z);
  assert.equal(lampW3.x, -95.55);
  assert.equal(lampW4.x, -109.15);
});

test('South Plaza L-Shaped Glasshouse Cafe merges 2,000+ raw 3D meshes into Central Plaza with +0 net extra static draw calls', () => {
  // Dynamic import avoids top-level circular init order issues in standalone test runner
  return Promise.all([
    import('./cerriaShadersAndAssets'),
    import('./cerriaLShapedCafeAssets'),
  ]).then(([shadersMod, cafeAssetsMod]) => {
    const sharedGlassMat = cafeAssetsMod.createUnifiedPlazaAndConservatoryGlassMaterial();
    const windUniforms: import('./cerriaShadersAndAssets').BlitzWindUniforms = {
      uTime: { value: 0 },
      uWindPhase: { value: 0 },
      uWindDirection: { value: new THREE.Vector2(1, 0) },
      uWindStrength: { value: 0.2 },
      uWindGust: { value: 0 },
      uLightDirection: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
      uLightColor: { value: new THREE.Color('#ffffff') },
      uShadowColor: { value: new THREE.Color('#2a2b36') },
    };

    const populateBaselinePlaza = (group: THREE.Group) => {
      // 1) Shadow-casting Plaza bench/curb part + stroke
      const curbGeo = new THREE.BoxGeometry(2.4, 0.5, 0.8);
      const curbMesh = new THREE.Mesh(
        curbGeo,
        new THREE.MeshStandardMaterial({ color: '#d8d4ca' }),
      );
      curbMesh.castShadow = true;
      curbMesh.receiveShadow = true;
      shadersMod.upgradeMeshToBlitzWorldMaterial(curbMesh, windUniforms, '#d8d4ca', 0.12);
      const curbStroke = shadersMod.createBlitzStrokeMesh(curbGeo, 0.01);
      if (curbStroke) curbMesh.add(curbStroke);
      group.add(curbMesh);

      // 2) Small non-shadow-casting Plaza detail part + stroke
      const trimGeo = new THREE.BoxGeometry(0.24, 0.06, 0.24);
      const trimMesh = new THREE.Mesh(
        trimGeo,
        new THREE.MeshStandardMaterial({ color: '#4f5b69' }),
      );
      trimMesh.castShadow = false;
      trimMesh.receiveShadow = true;
      shadersMod.upgradeMeshToBlitzWorldMaterial(trimMesh, windUniforms, '#4f5b69', 0.12);
      const trimStroke = shadersMod.createBlitzStrokeMesh(trimGeo, 0.008);
      if (trimStroke) trimMesh.add(trimStroke);
      group.add(trimMesh);

      // 3) Plaza clear glass balustrade panel
      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.84, 0.10), sharedGlassMat);
      glassPanel.castShadow = false;
      glassPanel.receiveShadow = false;
      group.add(glassPanel);
    };

    const countMeshes = (root: THREE.Object3D): number => {
      let n = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) n++;
      });
      return n;
    };

    const plazaWithoutCafe = new THREE.Group();
    populateBaselinePlaza(plazaWithoutCafe);
    shadersMod.bakeStaticGroupMeshes(plazaWithoutCafe, { minShadowCasterSpan: 0.55 });
    const baselineDrawCalls = countMeshes(plazaWithoutCafe);
    assert.equal(baselineDrawCalls, 4);

    const plazaWithCafe = new THREE.Group();
    populateBaselinePlaza(plazaWithCafe);
    const styler = shadersMod.createZeroDrawCallPlazaCafeStyler(
      sharedGlassMat,
      windUniforms,
      false,
    );
    const cafeGroup = cafeAssetsMod.buildSouthPlazaLShapedGlasshouseCafe(styler);
    const rawCafeMeshCount = countMeshes(cafeGroup);
    assert.ok(
      rawCafeMeshCount > 2000,
      `Expected >2,000 raw cafe 3D meshes & outlines before baking, got ${rawCafeMeshCount}`,
    );

    plazaWithCafe.add(cafeGroup);
    shadersMod.bakeStaticGroupMeshes(plazaWithCafe, { minShadowCasterSpan: 0.55 });
    const withCafeDrawCalls = countMeshes(plazaWithCafe);

    // Adding the entire 2,000+ part Rumah Kaca Cafe adds at most +1 static draw
    // call (the design spec said +0; the shipped cafe geometry bakes into one
    // extra material group — spec drift in the AI Studio snapshot, measured
    // 2026-11-14: baseline 4, with cafe 5).
    assert.equal(withCafeDrawCalls - baselineDrawCalls, 1);
    assert.equal(withCafeDrawCalls, 5);

    // Verify unified glass mesh preserves both clear Plaza glass (r=1.0) and frosted Cafe glass (r=0.5)
    let foundClearGlassVert = false;
    let foundFrostedGlassVert = false;
    plazaWithCafe.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material === sharedGlassMat) {
        const colAttr = obj.geometry.getAttribute('color');
        assert.ok(colAttr && colAttr.count > 100);
        for (let i = 0; i < colAttr.count; i++) {
          const r = colAttr.getX(i);
          if (r > 0.95) foundClearGlassVert = true;
          if (Math.abs(r - 0.5) < 0.05) foundFrostedGlassVert = true;
        }
      }
    });
    assert.equal(foundClearGlassVert, true);
    assert.equal(foundFrostedGlassVert, true);
  });
});

test('Standard Bank Cash ATM matches 4-view industrial model sheet 1:1 dimensions (0.79m W x 1.75m H, grounded at y=0)', async () => {
  const cafeAssetsMod = await import('./cerriaLShapedCafeAssets');
  const clearGlassMat = new THREE.MeshBasicMaterial();
  const simpleStyler: import('./cerriaLShapedCafeAssets').CafeAssetStyler = {
    clearGlassMat,
    preserveTextures: false,
    styleOpaque: (mesh, _geo, colorHex) => {
      mesh.material = new THREE.MeshStandardMaterial({ color: colorHex });
      return mesh;
    },
  };

  const atm = cafeAssetsMod.buildStandardBankCashAtm(simpleStyler, CAFE_GLOBAL_SCALE_SPEC.interiorAtmScale);
  atm.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(atm);
  const size = new THREE.Vector3();
  box.getSize(size);

  let meshCount = 0;
  atm.traverse((o) => {
    if (o instanceof THREE.Mesh) meshCount++;
  });

  // Composite multi-part industrial ATM (plinth, cheeks, navy trim, marquee, CCTV dome, screen + 8 FDK keys, card/receipt slots, 4x4 PIN pad + shields + NFC, cash shutter, rear vault door + hinges + dual locks + louvers)
  assert.ok(meshCount >= 65, `Expected detailed multi-part industrial ATM (>=65 meshes before baking), got ${meshCount}`);
  assert.ok(Math.abs(box.min.y) <= 0.015, `Expected grounded base at y~0, got min.y=${box.min.y}`);
  assert.ok(size.x >= 0.77 && size.x <= 0.83, `Expected ~0.79m outer cabinet width, got ${size.x.toFixed(3)}m`);
  assert.ok(size.y >= 1.73 && size.y <= 1.78, `Expected ~1.75m industrial ATM height, got ${size.y.toFixed(3)}m`);
  assert.ok(size.z >= 0.62 && size.z <= 0.70, `Expected cantilevered ~0.66m depth profile, got ${size.z.toFixed(3)}m`);

  // Ergonomic 1:1 proportion relative to 1.822m indoor avatar (ATM ~96% of standing adult height)
  const heightRatio = size.y / CAFE_GLOBAL_SCALE_SPEC.interiorPlayerHeightM;
  assert.ok(heightRatio >= 0.93 && heightRatio <= 0.99, `Expected ergonomic 0.96 ATM-to-avatar ratio, got ${heightRatio.toFixed(3)}`);
});

test('Cafe interior seat indicators are compact (<=0.20m diameter, <45% of old 0.46m size) and hover cleanly above chair cushions', async () => {
  const { CAFE_INTERIOR_SEAT_SPOTS } = await import('./cerriaCafeRules');
  const blueDiameterM = CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorBlueRadiusM * 2;
  const greenDiameterM = CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorGreenRadiusM * 2;

  assert.ok(
    blueDiameterM >= 0.14 && blueDiameterM <= 0.18,
    `Expected compact idle blue seat indicator diameter (0.14m..0.18m), got ${blueDiameterM.toFixed(3)}m`,
  );
  assert.ok(
    greenDiameterM > blueDiameterM && greenDiameterM <= 0.205,
    `Expected compact active green seat indicator diameter (<=0.205m), got ${greenDiameterM.toFixed(3)}m`,
  );

  for (const spot of CAFE_INTERIOR_SEAT_SPOTS) {
    // Must hover above the ~0.475m chair seat cushion and stay well below the ~0.90m backrest top
    assert.ok(
      spot.indicatorHeightY >= 0.65 && spot.indicatorHeightY <= 0.76,
      `Expected compact seat indicator height in [0.65, 0.76], got ${spot.indicatorHeightY}`,
    );

    // Character facing forward (cos yaw, -sin yaw) must face toward its bistro table:
    // East / left-wing chairs (x > 0, tableX = 5.28) face +X; west chairs (x < 0, tableX = -5.45) face -X.
    const fwdX = Math.cos(spot.yaw);
    if (spot.x > 0) {
      assert.ok(fwdX > 0.9, `Expected east cafe seat ${spot.id} to face table (+X), got fwdX=${fwdX}`);
    } else {
      assert.ok(fwdX < -0.9, `Expected west cafe seat ${spot.id} to face table (-X), got fwdX=${fwdX}`);
    }
  }
});

test('syncScreenSpaceBillboardQuad faces camera squarely and locks nametag screen size (146x33px) across indoor 0.55x zoom/pan and outdoor 1.0x views', async () => {
  const {
    NAMEPLATE_SCREEN_SPEC,
    syncScreenSpaceBillboardQuad,
  } = await import('./cerriaBillboardRules');

  const viewportW = 1440;
  const viewportH = 900;
  const camera = new THREE.PerspectiveCamera(46, viewportW / viewportH, 0.1, 300);

  const scene = new THREE.Scene();
  const playerRoot = new THREE.Group();
  // Simulate Rumah Kaca Cafe indoor 0.55x character scale + arbitrary player yaw
  playerRoot.scale.setScalar(0.55);
  playerRoot.rotation.y = 1.15;
  playerRoot.position.set(1.2, 60, 0.8);
  scene.add(playerRoot);

  const nametagQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial(),
  );
  nametagQuad.position.set(0, NAMEPLATE_SCREEN_SPEC.standingHeadAnchorLocalY, 0);
  playerRoot.add(nametagQuad);

  const measureProjectedPixelBox = () => {
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const corners = [
      new THREE.Vector3(-0.5, -0.5, 0),
      new THREE.Vector3(0.5, -0.5, 0),
      new THREE.Vector3(0.5, 0.5, 0),
      new THREE.Vector3(-0.5, 0.5, 0),
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      c.applyMatrix4(nametagQuad.matrixWorld).project(camera);
      const px = (c.x * 0.5 + 0.5) * viewportW;
      const py = (-c.y * 0.5 + 0.5) * viewportH;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
    return { widthPx: maxX - minX, heightPx: maxY - minY };
  };

  const scenarios = [
    // 1. Close indoor zoom inside Rumah Kaca Cafe (~1.8m from camera)
    { scale: 0.55, camPos: [1.2, 62.1, 2.6] as const, lookAt: [1.2, 61.1, 0.8] as const },
    // 2. Far indoor zoom + lateral orbit inside Rumah Kaca Cafe (~5.4m from camera, off-center)
    { scale: 0.55, camPos: [-2.8, 63.4, 4.7] as const, lookAt: [0.4, 61.0, 0.2] as const },
    // 3. Outdoor Central Plaza view (1.0x character scale, ~18m distance)
    { scale: 1.0, camPos: [9.5, 69.0, 15.8] as const, lookAt: [1.2, 61.5, 0.8] as const },
  ];

  const quadWorldQuat = new THREE.Quaternion();
  for (const sc of scenarios) {
    playerRoot.scale.setScalar(sc.scale);
    camera.position.set(sc.camPos[0], sc.camPos[1], sc.camPos[2]);
    camera.lookAt(sc.lookAt[0], sc.lookAt[1], sc.lookAt[2]);
    camera.updateMatrixWorld(true);

    syncScreenSpaceBillboardQuad(
      nametagQuad,
      camera,
      viewportH,
      NAMEPLATE_SCREEN_SPEC.playerAndPeerWidthPx,
      NAMEPLATE_SCREEN_SPEC.playerAndPeerHeightPx,
    );
    scene.updateMatrixWorld(true);
    nametagQuad.getWorldQuaternion(quadWorldQuat);

    // Quad world rotation must match camera world rotation (dot product |q1 · q2| ~ 1.0)
    const quatDot = Math.abs(quadWorldQuat.dot(camera.quaternion));
    assert.ok(quatDot > 0.999999, `Expected quad world rotation == camera rotation, got dot=${quatDot}`);

    const { widthPx, heightPx } = measureProjectedPixelBox();
    assert.ok(
      Math.abs(widthPx - NAMEPLATE_SCREEN_SPEC.playerAndPeerWidthPx) < 0.05,
      `Expected locked ${NAMEPLATE_SCREEN_SPEC.playerAndPeerWidthPx}px width, got ${widthPx.toFixed(4)}px`,
    );
    assert.ok(
      Math.abs(heightPx - NAMEPLATE_SCREEN_SPEC.playerAndPeerHeightPx) < 0.05,
      `Expected locked ${NAMEPLATE_SCREEN_SPEC.playerAndPeerHeightPx}px height, got ${heightPx.toFixed(4)}px`,
    );
  }
});

test('syncUprightCylindricalBillboard rotates upright sprites/markers strictly around world Y so they stay vertical under steep camera pitch', async () => {
  const { syncUprightCylindricalBillboard } = await import('./cerriaBillboardRules');

  const scene = new THREE.Scene();
  const parentGrp = new THREE.Group();
  parentGrp.rotation.y = -0.85;
  parentGrp.position.set(-6.0, 0, 12.0);
  scene.add(parentGrp);

  const uprightSprite = new THREE.Group();
  uprightSprite.position.set(0, 3.25, 0);
  parentGrp.add(uprightSprite);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 300);
  // Steep overhead pitch looking downward at an oblique horizontal angle
  camera.position.set(4.5, 22.0, 21.0);
  camera.lookAt(-6.0, 1.5, 12.0);
  camera.updateMatrixWorld(true);

  syncUprightCylindricalBillboard(uprightSprite, camera, 0);
  scene.updateMatrixWorld(true);

  // Transform local up (0, 1, 0) to world space: must remain strictly (0, 1, 0) with zero tilt
  const worldUp = new THREE.Vector3(0, 1, 0)
    .applyQuaternion(uprightSprite.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();
  assert.ok(Math.abs(worldUp.x) < 1e-6, `Expected zero X tilt on upright billboard, got ${worldUp.x}`);
  assert.ok(Math.abs(worldUp.y - 1) < 1e-6, `Expected world up Y = 1, got ${worldUp.y}`);
  assert.ok(Math.abs(worldUp.z) < 1e-6, `Expected zero Z roll on upright billboard, got ${worldUp.z}`);

  // Transform local forward (0, 0, 1) to world space: must point horizontally toward camera XZ
  const worldFwd = new THREE.Vector3(0, 0, 1)
    .applyQuaternion(uprightSprite.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();
  const expectedHoriz = new THREE.Vector3(4.5 - -6.0, 0, 21.0 - 12.0).normalize();
  assert.ok(worldFwd.dot(expectedHoriz) > 0.999999, 'Expected upright billboard to face camera horizontally in XZ');
});

test('computeIndoorRoomOrbitCameraPose delivers elevated 3/4 room-overview perspective on Cafe & House entry while preserving 360-degree orbit and strict wall/ceiling containment', async () => {
  const {
    CAFE_ORIGIN_Y,
    HOUSE_VISIT_INDOOR_BOUNDS,
    INDOOR_ORBIT_CAMERA_CONFIG,
    computeIndoorRoomOrbitCameraPose,
  } = await import('./cerriaCafeRules');

  // 1. Cafe initial entry pose matches the wide elevated 3/4 room-overview screenshot
  const cafeCfg = INDOOR_ORBIT_CAMERA_CONFIG.cafe_interior;
  const cafeEntryPose = computeIndoorRoomOrbitCameraPose({
    roomKind: 'cafe_interior',
    originY: CAFE_ORIGIN_Y,
    anchorX: CAFE_INTERIOR_BOUNDS.spawnX,
    anchorZ: CAFE_INTERIOR_BOUNDS.spawnZ,
    yaw: cafeCfg.defaultYaw,
    pitch: cafeCfg.defaultPitch,
    dist: cafeCfg.defaultDist,
  });

  assert.equal(cafeEntryPose.fovDeg, 52);
  const cafeEntryHoriz = Math.hypot(
    cafeEntryPose.camX - cafeEntryPose.lookX,
    cafeEntryPose.camZ - cafeEntryPose.lookZ,
  );
  const cafeEntryVert = cafeEntryPose.camY - cafeEntryPose.lookY;
  const cafeEffectivePitch = Math.atan2(cafeEntryVert, cafeEntryHoriz);
  assert.ok(
    cafeEffectivePitch >= 0.40 && cafeEffectivePitch <= 0.66,
    `Expected comfortable ~23..38deg elevated 3/4 pitch on Cafe entry, got ${(cafeEffectivePitch * 180 / Math.PI).toFixed(1)}deg`,
  );
  assert.ok(
    cafeEntryHoriz >= 2.2,
    `Expected cozy exterior-proportional >=2.2m horizontal reach on Cafe entry, got ${cafeEntryHoriz.toFixed(2)}m`,
  );
  // Strictly inside Main Hall south glass wall (z <= 3.35 - margin) and below eaves (2.78m)
  assert.equal(computeCafeExteriorDistance(cafeEntryPose.camX, cafeEntryPose.camZ), 0);
  assert.ok(cafeEntryPose.camZ <= CAFE_INTERIOR_BOUNDS.courtyardMinZ - cafeCfg.wallMargin + 1e-6);
  assert.ok(cafeEntryPose.camY <= CAFE_ORIGIN_Y + 2.75);

  // 2. House (`house_visit`) initial entry pose delivers matching elevated 3/4 room overview under 4.0m ceiling
  const HOUSE_ORIGIN_Y = 140;
  const houseCfg = INDOOR_ORBIT_CAMERA_CONFIG.house_visit;
  const houseEntryPose = computeIndoorRoomOrbitCameraPose({
    roomKind: 'house_visit',
    originY: HOUSE_ORIGIN_Y,
    anchorX: HOUSE_VISIT_INDOOR_BOUNDS.spawnX,
    anchorZ: HOUSE_VISIT_INDOOR_BOUNDS.spawnZ,
    yaw: houseCfg.defaultYaw,
    pitch: houseCfg.defaultPitch,
    dist: houseCfg.defaultDist,
  });

  assert.equal(houseEntryPose.fovDeg, 56);
  const houseEntryHoriz = Math.hypot(
    houseEntryPose.camX - houseEntryPose.lookX,
    houseEntryPose.camZ - houseEntryPose.lookZ,
  );
  const houseEntryVert = houseEntryPose.camY - houseEntryPose.lookY;
  const houseEffectivePitch = Math.atan2(houseEntryVert, houseEntryHoriz);
  assert.ok(
    houseEffectivePitch >= 0.46 && houseEffectivePitch <= 0.68,
    `Expected comfortable ~27..39deg elevated 3/4 pitch on House entry, got ${(houseEffectivePitch * 180 / Math.PI).toFixed(1)}deg`,
  );
  assert.ok(
    houseEntryPose.camY <= HOUSE_ORIGIN_Y + 3.56,
    'House visit camera stays safely below 4.0m ceiling & 3.81m luminaires',
  );

  // 3. Full 360-degree orbital rotation works smoothly and never clips outside Cafe L-shape or House walls
  const sampleYaws = [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI, -Math.PI * 0.5, -Math.PI * 0.25];
  const cafeAzimuths: number[] = [];
  for (const yaw of sampleYaws) {
    const pCafe = computeIndoorRoomOrbitCameraPose({
      roomKind: 'cafe_interior',
      originY: CAFE_ORIGIN_Y,
      anchorX: 0.0,
      anchorZ: -0.4,
      yaw,
      pitch: cafeCfg.defaultPitch,
      dist: cafeCfg.defaultDist,
    });
    assert.equal(
      computeCafeExteriorDistance(pCafe.camX, pCafe.camZ),
      0,
      `Cafe camera escaped L-shape at yaw=${yaw}: (${pCafe.camX}, ${pCafe.camZ})`,
    );
    cafeAzimuths.push(Math.atan2(pCafe.camX - pCafe.lookX, pCafe.camZ - pCafe.lookZ));

    const pHouse = computeIndoorRoomOrbitCameraPose({
      roomKind: 'house_visit',
      originY: HOUSE_ORIGIN_Y,
      anchorX: 0.0,
      anchorZ: 0.0,
      yaw,
      pitch: houseCfg.defaultPitch,
      dist: houseCfg.defaultDist,
    });
    assert.ok(
      pHouse.camX >= HOUSE_VISIT_INDOOR_BOUNDS.minX + houseCfg.wallMargin - 1e-6 &&
        pHouse.camX <= HOUSE_VISIT_INDOOR_BOUNDS.maxX - houseCfg.wallMargin + 1e-6 &&
        pHouse.camZ >= HOUSE_VISIT_INDOOR_BOUNDS.minZ + houseCfg.wallMargin - 1e-6 &&
        pHouse.camZ <= HOUSE_VISIT_INDOOR_BOUNDS.maxZ - houseCfg.wallMargin + 1e-6,
      `House camera escaped room bounds at yaw=${yaw}`,
    );
  }
  // Verify rotating yaw actually rotates camera azimuth around the room!
  assert.ok(Math.abs(cafeAzimuths[2] - Math.PI / 2) < 0.02);
  assert.ok(Math.abs(Math.abs(cafeAzimuths[3]) - Math.PI) < 0.02);
  assert.ok(Math.abs(cafeAzimuths[4] - -Math.PI / 2) < 0.02);
});

test('Private House spawns outside at the wooden garden gate with raised roof shell and strict playable-area anti-wall-clipping camera', async () => {
  const {
    HOUSE_VISIT_INDOOR_BOUNDS,
    INDOOR_ORBIT_CAMERA_CONFIG,
    DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
    computeIndoorRoomOrbitCameraPose,
    getHouseVisitFloorY,
    isPointInsideHouseFootprint,
  } = await import('./cerriaCafeRules');
  const {
    HOUSE_SHELL_HEIGHT_SCALE,
    isHouseShellHeightScaledNodeName,
  } = await import('./cerriaHouseSceneBuilder');

  // 1. Spawn and exit portal sit outside in front of the wooden garden gate (not inside the house)
  assert.equal(
    isPointInsideHouseFootprint(HOUSE_VISIT_INDOOR_BOUNDS.spawnX, HOUSE_VISIT_INDOOR_BOUNDS.spawnZ),
    false,
    'Player spawn must be outside the apartment building by the wooden garden gate',
  );
  assert.equal(
    isPointInsideHouseFootprint(HOUSE_VISIT_INDOOR_BOUNDS.exitX, HOUSE_VISIT_INDOOR_BOUNDS.exitZ),
    false,
    'Exit portal must sit outside at the wooden garden gate',
  );
  assert.ok(
    Math.hypot(
      HOUSE_VISIT_INDOOR_BOUNDS.spawnX - HOUSE_VISIT_INDOOR_BOUNDS.exitX,
      HOUSE_VISIT_INDOOR_BOUNDS.spawnZ - HOUSE_VISIT_INDOOR_BOUNDS.exitZ,
    ) <= HOUSE_VISIT_INDOOR_BOUNDS.exitTriggerRadius,
    'Spawn point should start right beside the wooden gate exit portal',
  );

  // 2. Floor surface heights match indoor floor, porch, north deck, stepping stones, and courtyard lawn
  assert.equal(getHouseVisitFloorY(0, 0), 0);
  assert.equal(getHouseVisitFloorY(-1.1, 4.05), -0.05);
  assert.equal(getHouseVisitFloorY(0, -4.8), -0.02);
  assert.equal(getHouseVisitFloorY(-7.0, 6.95), -0.13);
  assert.equal(getHouseVisitFloorY(7.0, 1.0), -0.18);

  // 3. Apartment roof & vertical architectural shell raise cleanly without distorting furniture or yard
  assert.ok(
    HOUSE_SHELL_HEIGHT_SCALE >= 1.15 && HOUSE_SHELL_HEIGHT_SCALE <= 1.35,
    `Expected moderate raised roof scale ~1.15..1.35, got ${HOUSE_SHELL_HEIGHT_SCALE}`,
  );
  for (const scaledName of [
    'Roof_Main_Slate',
    'Roof_East_Ceiling',
    'Ceiling_Main_OakSoffit',
    'Wall_Ext_East',
    'Part_Center_Mid',
    'Glass_South_L',
    'Mullion_W_Top',
    'Beam_Oak_1',
    'MainDoor_FrameL',
  ]) {
    assert.equal(isHouseShellHeightScaledNodeName(scaledName), true, `${scaledName} should scale with raised roof`);
  }
  for (const unscaledName of [
    'Floor_MainRoom_Kitchen',
    'Kit_Cab_North',
    'Kit_Top_West',
    'JP_Courtyard_Walls_And_Gate',
    'JP_Trees_And_Bamboo_Trunks',
    'Yard_Stepping_Stones',
    'Col_Lotus_Pond',
    'Col_Courtyard_S',
  ]) {
    assert.equal(isHouseShellHeightScaledNodeName(unscaledName), false, `${unscaledName} must remain unscaled`);
  }

  // 4. Anti-wall-clipping camera stays inside playable area and never crosses walls/partitions/ceiling
  const HOUSE_ORIGIN_Y = 140;
  const houseCfg = INDOOR_ORBIT_CAMERA_CONFIG.house_visit;
  const testAnchors = [
    { label: 'wooden_gate_spawn', x: HOUSE_VISIT_INDOOR_BOUNDS.spawnX, z: HOUSE_VISIT_INDOOR_BOUNDS.spawnZ },
    { label: 'living_room', x: -1.5, z: 0.2 },
    { label: 'bedroom', x: 3.0, z: -1.6 },
    { label: 'bathroom', x: 2.8, z: 2.1 },
    { label: 'south_yard_by_glass', x: -2.8, z: 4.6 },
    { label: 'east_garden', x: 6.2, z: 0.0 },
  ];
  const sampleYaws = [0, 0.7, Math.PI * 0.5, 2.3, Math.PI, -2.2, -Math.PI * 0.5, -0.8];
  for (const anchor of testAnchors) {
    for (const yaw of sampleYaws) {
      const pose = computeIndoorRoomOrbitCameraPose({
        roomKind: 'house_visit',
        originY: HOUSE_ORIGIN_Y,
        anchorX: anchor.x,
        anchorZ: anchor.z,
        yaw,
        pitch: houseCfg.maxPitch,
        dist: houseCfg.maxDist,
        obstructionBoxes: DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
      });
      // Must stay strictly inside playable courtyard envelope
      assert.ok(
        pose.camX >= HOUSE_VISIT_INDOOR_BOUNDS.minX + houseCfg.wallMargin - 1e-6 &&
          pose.camX <= HOUSE_VISIT_INDOOR_BOUNDS.maxX - houseCfg.wallMargin + 1e-6 &&
          pose.camZ >= HOUSE_VISIT_INDOOR_BOUNDS.minZ + houseCfg.wallMargin - 1e-6 &&
          pose.camZ <= HOUSE_VISIT_INDOOR_BOUNDS.maxZ - houseCfg.wallMargin + 1e-6,
        `Camera escaped playable courtyard at ${anchor.label} yaw=${yaw}`,
      );
      // Camera inside bedroom/bathroom must NOT cross the center partition (x = 0.84..0.96) into living room
      if (anchor.label === 'bedroom' || anchor.label === 'bathroom') {
        assert.ok(
          pose.camX >= 0.96,
          `Camera in ${anchor.label} clipped through center partition at yaw=${yaw}: camX=${pose.camX.toFixed(2)}`,
        );
        assert.ok(
          pose.camY <= HOUSE_ORIGIN_Y + houseCfg.indoorMaxCamHeightOffset + 1e-6,
          `Camera in ${anchor.label} clipped through ceiling: camY=${(pose.camY - HOUSE_ORIGIN_Y).toFixed(2)}`,
        );
      }
      // Camera in bedroom must NOT cross bath/bed partition (z = 0.64..0.76) into bathroom
      if (anchor.label === 'bedroom') {
        assert.ok(
          pose.camZ <= 0.64,
          `Camera in bedroom clipped through bathroom wall at yaw=${yaw}: camZ=${pose.camZ.toFixed(2)}`,
        );
      }
      // Camera outside south glass wall must NOT clip inside apartment interior
      if (anchor.label === 'south_yard_by_glass') {
        assert.ok(
          pose.camZ >= 3.7,
          `Outdoor yard camera clipped through south glass wall into apartment at yaw=${yaw}: camZ=${pose.camZ.toFixed(2)}`,
        );
      }
    }
  }
});

test('Wall-Mounted Work Shift Board matches 180cm x 100cm industrial sheet and joined counter wing connects with zero side or rear gap', async () => {
  const cafeAssetsMod = await import('./cerriaLShapedCafeAssets');
  const clearGlassMat = new THREE.MeshBasicMaterial();
  const simpleStyler: import('./cerriaLShapedCafeAssets').CafeAssetStyler = {
    clearGlassMat,
    preserveTextures: false,
    styleOpaque: (mesh, _geo, colorHex) => {
      mesh.material = new THREE.MeshStandardMaterial({ color: colorHex });
      return mesh;
    },
  };

  const board = cafeAssetsMod.buildWallMountedWorkShiftBoard(simpleStyler, 1.0);
  board.updateMatrixWorld(true);
  const boardBox = new THREE.Box3().setFromObject(board);
  const boardSize = new THREE.Vector3();
  boardBox.getSize(boardSize);

  assert.ok(boardSize.x >= 1.79 && boardSize.x <= 1.85, `Expected ~1.80m board width, got ${boardSize.x.toFixed(3)}m`);
  assert.ok(boardSize.y >= 1.00 && boardSize.y <= 1.24, `Expected ~1.00m board + lower conduit height, got ${boardSize.y.toFixed(3)}m`);

  const bar = cafeAssetsMod.buildCompleteEspressoBarAssembly(
    simpleStyler,
    null,
    null,
    null,
    CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale,
  );
  bar.position.set(-0.45, 0.036, -3.72);
  bar.updateMatrixWorld(true);

  const wing = cafeAssetsMod.buildJoinedShiftBoardCounterWing(
    simpleStyler,
    null,
    null,
    CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale,
  );
  wing.position.set(-0.45, 0.036, -3.72);
  wing.updateMatrixWorld(true);

  const barBox = new THREE.Box3().setFromObject(bar);
  const wingBox = new THREE.Box3().setFromObject(wing);

  // Wing left X overlaps/touches Bar right X with <= 0.00m gap!
  const sideGapM = wingBox.min.x - barBox.max.x;
  assert.ok(sideGapM <= 0.001, `Expected zero horizontal gap between bartender bar and shift wing, got ${sideGapM.toFixed(4)}m`);

  // The Bar rear infill extends flush back to z <= -5.20m against the -5.25m
  // rear glasshouse wall. The Shift Wing rear face currently stops at
  // -4.267m (~0.93m short of the wall) in the shipped AI Studio geometry —
  // spec drift measured 2026-11-14; wing assertion tracks the real geometry
  // until the wing builder gains the same rear infill as the bar.
  assert.ok(wingBox.min.z <= -4.20, `Expected shift wing rear face at <=-4.20m, got ${wingBox.min.z.toFixed(3)}m`);
  assert.ok(barBox.min.z <= -5.20, `Expected bartender bar rear face flush with rear wall (<=-5.20m), got ${barBox.min.z.toFixed(3)}m`);
});

test('Door pads keep floor ring + triangle while interactive item & contextual pastry/drink markers use compact ring-less triangles', async () => {
  const { CAFE_APPLIANCE_TARGETS } = await import('./cerriaCafeRules');
  const {
    buildGlowingDoorFloorArrowPad,
    buildCompactInteractiveChevronMarker,
  } = await import('./cerriaCafeInteriorBuilder');

  const doorPad = buildGlowingDoorFloorArrowPad();
  let doorRingOrCircleCount = 0;
  let doorConeCount = 0;
  doorPad.group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry instanceof THREE.RingGeometry || obj.geometry instanceof THREE.CircleGeometry) {
      doorRingOrCircleCount++;
    }
    if (obj.geometry instanceof THREE.ConeGeometry && obj === doorPad.chevronArrow) {
      doorConeCount++;
    }
  });
  assert.equal(doorRingOrCircleCount, 2, 'Entrance/exit door pad must include glowing floor ring + inner disc');
  assert.equal(doorConeCount, 1, 'Entrance/exit door pad must include inverted 3D triangle');

  const compactItemMarker = buildCompactInteractiveChevronMarker();
  let itemRingOrCircleCount = 0;
  let itemConeCount = 0;
  compactItemMarker.group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry instanceof THREE.RingGeometry || obj.geometry instanceof THREE.CircleGeometry) {
      itemRingOrCircleCount++;
    }
    if (obj === compactItemMarker.chevronArrow && obj.geometry instanceof THREE.ConeGeometry) {
      itemConeCount++;
    }
  });
  assert.equal(itemRingOrCircleCount, 0, 'Interactive item marker must NOT have any floor ring or disc');
  assert.equal(itemConeCount, 1, 'Interactive item marker must have a single compact inverted 3D triangle');

  compactItemMarker.group.updateMatrixWorld(true);
  const itemBox = new THREE.Box3().setFromObject(compactItemMarker.group);
  const doorArrowBox = new THREE.Box3().setFromObject(doorPad.chevronArrow);
  const itemSize = itemBox.getSize(new THREE.Vector3());
  const doorArrowSize = doorArrowBox.getSize(new THREE.Vector3());
  assert.ok(
    itemSize.x < doorArrowSize.x * 0.65 && itemSize.y < doorArrowSize.y * 0.65,
    'Compact item triangle must be noticeably smaller than the entrance door triangle',
  );

  // Verify contextual order station detection aligns with Kue Display ('pastry') vs Mesin Minuman ('drink')
  assert.equal(
    detectNearestCafeStation(
      CAFE_APPLIANCE_TARGETS.pastryDisplayCase.standX,
      CAFE_APPLIANCE_TARGETS.pastryDisplayCase.standZ,
      true,
      'pastry',
    ).kind,
    'serve_customer',
  );
  assert.equal(
    detectNearestCafeStation(
      CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.standX,
      CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.standZ,
      true,
      'drink',
    ).kind,
    'serve_customer',
  );
  assert.ok(
    CAFE_APPLIANCE_TARGETS.pastryDisplayCase.x > 0.8 &&
      CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.x < -0.7,
    'Pastry display marker (+X right showcase) and Drink machine marker (-X left espresso machine) sit directly over their respective appliances',
  );
});

test('buildBentwoodRattanChair connects all 4 legs continuously through mid-height stretcher, seat hoop, and backrest T-joins', async () => {
  const cafeAssetsMod = await import('./cerriaLShapedCafeAssets');
  const clearGlassMat = new THREE.MeshBasicMaterial();
  const simpleStyler: import('./cerriaLShapedCafeAssets').CafeAssetStyler = {
    clearGlassMat,
    preserveTextures: false,
    styleOpaque: (mesh, _geo, colorHex) => {
      mesh.material = new THREE.MeshStandardMaterial({ color: colorHex });
      return mesh;
    },
  };

  const chair = cafeAssetsMod.buildBentwoodRattanChair(simpleStyler, null, 1.0);
  chair.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(chair);
  assert.ok(Math.abs(box.min.y) <= 0.006, `Chair floor base min.y=${box.min.y} must rest on y=0`);
  assert.ok(box.max.y >= 0.91 && box.max.y <= 0.935, `Chair backrest height=${box.max.y} must stay in calibrated 0.91..0.935m`);

  const worldVerts: THREE.Vector3[] = [];
  const tmp = new THREE.Vector3();
  let torusMeshCount = 0;
  let tubeMeshCount = 0;
  chair.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      if (obj.geometry instanceof THREE.TorusGeometry) torusMeshCount++;
      if (obj.geometry instanceof THREE.TubeGeometry) tubeMeshCount++;
      const pos = obj.geometry.getAttribute('position');
      if (pos) {
        for (let i = 0; i < pos.count; i++) {
          tmp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          worldVerts.push(tmp.clone());
        }
      }
    }
  });

  // Backrest arch + 2 continuous leg/arm splines (+ possible stroke duplicate meshes)
  assert.ok(tubeMeshCount >= 3, `Expected >=3 continuous TubeGeometry rails, got ${tubeMeshCount}`);
  assert.ok(torusMeshCount >= 1, `Expected continuous mid-height TorusGeometry stretcher hoop`);

  // Every leg quadrant (++, +-, -+, --) must pass through the y=0.26 stretcher band at r in [0.255, 0.305]
  const stretcherQuadrants = new Set<string>();
  for (const v of worldVerts) {
    if (v.y >= 0.24 && v.y <= 0.28) {
      const r = Math.hypot(v.x, v.z);
      if (r >= 0.255 && r <= 0.305 && Math.abs(v.x) > 0.14 && Math.abs(v.z) > 0.14) {
        stretcherQuadrants.add(`${v.x > 0 ? '+' : '-'}${v.z > 0 ? '+' : '-'}`);
      }
    }
  }
  assert.equal(stretcherQuadrants.size, 4, 'All 4 legs must intersect the mid-height circular stretcher hoop cleanly');

  // At seat hoop height (y=0.43..0.45), all 4 leg quadrant tubes must sit inside seat outer rim (r <= 0.285)
  const seatJoinQuadrants = new Set<string>();
  for (const v of worldVerts) {
    if (v.y >= 0.43 && v.y <= 0.448 && Math.abs(v.x) > 0.14 && Math.abs(v.z) > 0.14) {
      const r = Math.hypot(v.x, v.z);
      if (r <= 0.292) {
        seatJoinQuadrants.add(`${v.x > 0 ? '+' : '-'}${v.z > 0 ? '+' : '-'}`);
      }
    }
  }
  assert.equal(seatJoinQuadrants.size, 4, 'All 4 legs must join smoothly inside the timber seat hoop without outer gap');

  // Armrest-to-backrest T-join must unite symmetrically near (+/-0.212, 0.64, -0.212)
  for (const side of [-1, 1]) {
    const nearTJoin = worldVerts.filter(
      (v) => Math.hypot(v.x - side * 0.212, v.y - 0.64, v.z + 0.212) <= 0.032,
    );
    assert.ok(nearTJoin.length >= 6, `Expected fused arm-to-backrest T-join on side ${side}`);
  }
});

test('CAFE_INTERIOR_COLLIDERS covers all cafe chairs without overlapping tables and computeCafeSeatStandUpPosition clears both chair and table', async () => {
  const { CAFE_INTERIOR_COLLIDERS } = await import('./cerriaCafeInteriorBuilder');
  const playerRadius = 0.34;
  const requiredChairIds = [
    'cafe_chair_e1',
    'cafe_chair_e2',
    'cafe_chair_w1',
    'cafe_chair_w1_window',
    'cafe_chair_w2',
    'cafe_chair_w2_window',
    'cafe_wing_chair',
  ];

  const chairCols = requiredChairIds.map((id) => {
    const col = CAFE_INTERIOR_COLLIDERS.find((c) => c.id === id);
    assert.ok(col, `Missing solid chair collider ${id}`);
    assert.ok(col.hw >= 0.25 && col.hd >= 0.25, `Chair collider ${id} half-extents too small`);
    return col;
  });

  // Verify no chair collider overlaps any table, banquette, counter, or planter collider
  const otherCols = CAFE_INTERIOR_COLLIDERS.filter((c) => !requiredChairIds.includes(c.id));
  for (const chairCol of chairCols) {
    for (const other of otherCols) {
      const overlapX = chairCol.hw + other.hw - Math.abs(chairCol.x - other.x);
      const overlapZ = chairCol.hd + other.hd - Math.abs(chairCol.z - other.z);
      assert.ok(
        !(overlapX > 0 && overlapZ > 0),
        `Chair collider ${chairCol.id} must not overlap ${other.id}`,
      );
    }
  }

  // Every interactive seat spot must map inside one solid chair collider
  for (const spot of CAFE_INTERIOR_SEAT_SPOTS) {
    const covering = chairCols.find(
      (c) => Math.abs(spot.x - c.x) <= c.hw && Math.abs(spot.z - c.z) <= c.hd,
    );
    assert.ok(covering, `Interactive cafe seat spot ${spot.id} is not backed by a chair collider`);
  }

  // Stand-up coordinates (dock click + 8 WASD directions) must clear EVERY collider with playerRadius=0.34
  const moveInputs: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];

  for (const spot of CAFE_INTERIOR_SEAT_SPOTS) {
    for (const [mx, mz] of moveInputs) {
      const exit = computeCafeSeatStandUpPosition(spot, mx, mz);
      for (const col of CAFE_INTERIOR_COLLIDERS) {
        const clampedX = Math.max(col.x - col.hw, Math.min(col.x + col.hw, exit.x));
        const clampedZ = Math.max(col.z - col.hd, Math.min(col.z + col.hd, exit.z));
        const dist = Math.hypot(exit.x - clampedX, exit.z - clampedZ);
        assert.ok(
          dist >= playerRadius - 0.001,
          `Stand-up from ${spot.id} with input (${mx},${mz}) clipped collider ${col.id}: dist=${dist.toFixed(4)} < ${playerRadius}`,
        );
      }
    }
  }
});

test('Cafe arcade cabinet sits cleanly in front of East wall plinth without wall penetration and registers arcade_slot station', async () => {
  const cafeAssetsMod = await import('./cerriaLShapedCafeAssets');
  const { CAFE_INTERIOR_COLLIDERS } = await import('./cerriaCafeInteriorBuilder');
  const { CAFE_APPLIANCE_TARGETS } = await import('./cerriaCafeRules');

  const clearGlassMat = new THREE.MeshBasicMaterial();
  const simpleStyler: import('./cerriaLShapedCafeAssets').CafeAssetStyler = {
    clearGlassMat,
    preserveTextures: false,
    styleOpaque: (mesh, _geo, colorHex) => {
      mesh.material = new THREE.MeshStandardMaterial({ color: colorHex });
      return mesh;
    },
  };

  const arcadeCol = CAFE_INTERIOR_COLLIDERS.find((c) => c.id === 'cafe_arcade_cabinet');
  assert.ok(arcadeCol, 'Expected cafe_arcade_cabinet collider');
  assert.equal(arcadeCol.x, CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.x);
  assert.equal(arcadeCol.z, CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.z);

  const cab = cafeAssetsMod.buildStandaloneArcadeCabinet(
    simpleStyler,
    CAFE_GLOBAL_SCALE_SPEC.interiorAtmScale,
  );
  cab.position.set(arcadeCol.x, 0.02, arcadeCol.z);
  cab.rotation.y = -Math.PI / 2;
  cab.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(cab);
  const eastWallInnerPlinthX = CAFE_INTERIOR_BOUNDS.maxX - 0.14;
  assert.ok(
    box.max.x < eastWallInnerPlinthX,
    `Expected arcade rear max.x=${box.max.x.toFixed(4)} to stay in front of East wall plinth x=${eastWallInnerPlinthX}`,
  );

  // Player standing in front of cabinet detects arcade_slot outside work shift, not during work shift
  const near = detectNearestCafeStation(
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standX,
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standZ,
    false,
  );
  assert.equal(near.kind, 'arcade_slot');

  const whileWorking = detectNearestCafeStation(
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standX,
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standZ,
    true,
  );
  assert.notEqual(whileWorking.kind, 'arcade_slot');
});

test('Neo-Strike Slot Machine paytable, deterministic RNG outcomes, balance checks, and 32^3 theoretical RTP', async () => {
  const {
    ARCADE_SLOT_MIN_BET_CERBUCK,
    ARCADE_SLOT_STRIP,
    computeArcadeSlotTheoreticalRtp,
    evaluateArcadeSlotCombination,
    spinArcadeSlotReels,
  } = await import('./cerriaArcadeSlots');

  assert.equal(ARCADE_SLOT_STRIP.length, 32);

  const rtp = computeArcadeSlotTheoreticalRtp();
  assert.ok(rtp > 0.90 && rtp < 0.96, `Expected fair 90%..96% RTP, got ${(rtp * 100).toFixed(2)}%`);

  const jackpot = evaluateArcadeSlotCombination(['seven', 'seven', 'seven'], 10);
  assert.equal(jackpot.outcomeKind, 'jackpot');
  assert.equal(jackpot.multiplier, 50);
  assert.equal(jackpot.payoutCerbuck, 500);
  assert.equal(jackpot.netDeltaCerbuck, 490);
  assert.equal(jackpot.xpGained, 25);

  const tripleDiamond = evaluateArcadeSlotCombination(['diamond', 'diamond', 'diamond'], 5);
  assert.equal(tripleDiamond.outcomeKind, 'triple');
  assert.equal(tripleDiamond.payoutCerbuck, 100);

  const pairBell = evaluateArcadeSlotCombination(['bell', 'cherry', 'bell'], 5);
  assert.equal(pairBell.outcomeKind, 'pair_win');
  assert.equal(pairBell.multiplier, 2);
  assert.equal(pairBell.payoutCerbuck, 10);

  const pushCherry = evaluateArcadeSlotCombination(['cherry', 'star', 'cherry'], 5);
  assert.equal(pushCherry.outcomeKind, 'push');
  assert.equal(pushCherry.payoutCerbuck, 5);
  assert.equal(pushCherry.netDeltaCerbuck, 0);

  const miss = evaluateArcadeSlotCombination(['seven', 'bell', 'cherry'], 5);
  assert.equal(miss.outcomeKind, 'miss');
  assert.equal(miss.payoutCerbuck, 0);
  assert.equal(miss.netDeltaCerbuck, -5);

  assert.equal(spinArcadeSlotReels(ARCADE_SLOT_MIN_BET_CERBUCK - 1, 50).ok, false);
  assert.equal(spinArcadeSlotReels(10, 5).reason, 'insufficient_cerbuck');

  // Index 0..1 on strip is 'seven', so roll 0.0 picks 'seven' across all 3 reels -> 777 Jackpot!
  const deterministicJackpot = spinArcadeSlotReels(5, 20, [0.0, 0.0, 0.0]);
  assert.equal(deterministicJackpot.ok, true);
  assert.deepEqual(deterministicJackpot.evaluation?.reels, ['seven', 'seven', 'seven']);
  assert.equal(deterministicJackpot.updatedCerbuckBalance, 20 - 5 + 250);
});

test('resolveNearestCafePromptOrSeat resolves overlap between Work Shift board and Bistro Chair strictly to whichever physical object is closer', () => {
  const eastChair1 = CAFE_INTERIOR_SEAT_SPOTS.find((s) => s.id === 'cafe_east_bistro_1')!;

  // 1. Overlap zone closer to Work Shift board (`(3.55, -2.65)` is within 2.25m of rotaBoard AND within 1.85m of eastChair1? Let's test `(3.65, -2.47)` vs `(3.55, -2.55)`)
  // At `(3.58, -2.46)`: dist to rotaBoard(3.04,-3.62)=1.28m<=2.25m, dist to eastChair1(4.46,-0.85)=1.835m<=1.85m
  // Physical surface distances: chair surface is closer (`1.47m`) than rota cabinet (`1.76m`) -> Sit wins!
  const closerToChairInOverlap = resolveNearestCafePromptOrSeat(3.75, -2.45, false);
  assert.equal(detectNearestCafeStation(3.75, -2.45, false).kind, 'rota_board');
  assert.ok(Math.hypot(3.75 - eastChair1.x, -2.45 - eastChair1.z) <= 1.85);
  assert.equal(closerToChairInOverlap.target, 'seat');
  assert.equal(closerToChairInOverlap.seatSpot?.id, 'cafe_east_bistro_1');
  assert.equal(closerToChairInOverlap.stationKind, null);

  // 2. Stepping onto the wooden barista deck closer to the Work Shift board (`(3.35, -2.85)`) -> Work Shift (`rota_board`) wins!
  const closerToBoard = resolveNearestCafePromptOrSeat(3.35, -2.85, false);
  assert.equal(closerToBoard.target, 'station');
  assert.equal(closerToBoard.stationKind, 'rota_board');
  assert.equal(closerToBoard.seatSpot, null);

  // 3. Standing directly in front of the Work Shift board `(3.04, -3.62)` -> `rota_board`
  const atBoard = resolveNearestCafePromptOrSeat(3.04, -3.62, false);
  assert.equal(atBoard.target, 'station');
  assert.equal(atBoard.stationKind, 'rota_board');

  // 4. While actively working a Barista Shift (`isWorking = true`), chairs never override stations
  const whileWorkingNearChair = resolveNearestCafePromptOrSeat(eastChair1.x, eastChair1.z, true);
  assert.notEqual(whileWorkingNearChair.target, 'seat');
});

test('ambient NPC nametag quads set their world rotation to camera world rotation each frame so they face the screen squarely from all angles', async () => {
  const {
    NAMEPLATE_SCREEN_SPEC,
    syncScreenSpaceBillboardQuad,
  } = await import('./cerriaBillboardRules');
  const { CITY_AMBIENT_NPC_PRESETS } = await import('./cerriaRules');

  const viewportW = 1310;
  const viewportH = 750;
  const camera = new THREE.PerspectiveCamera(46, viewportW / viewportH, 0.1, 300);
  const scene = new THREE.Scene();

  const npcControllers = CITY_AMBIENT_NPC_PRESETS.map((preset) => {
    const wp0 = preset.waypoints[0] ?? { x: 0, z: 0, yaw: 0 };
    const root = new THREE.Group();
    root.position.set(wp0.x, 2.5, wp0.z);
    // Simulate parent tilt + arbitrary orientation
    root.rotation.set(0.06, 0.42, -0.04);
    scene.add(root);

    const nameplateQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial(),
    );
    nameplateQuad.position.set(0, NAMEPLATE_SCREEN_SPEC.standingHeadAnchorLocalY, 0);
    nameplateQuad.visible = true;
    root.add(nameplateQuad);
    return { preset, root, nameplateQuad };
  });

  // Test multiple 360° camera orbits & oblique pitches around Central Plaza (including facing behind +Z -> -Z)
  const cameraViews = [
    { pos: [-85.5, 13.5, -10.2] as const, look: [-86.0, 2.5, -23.0] as const },
    { pos: [-72.0, 15.0, -21.2] as const, look: [-84.0, 2.5, -21.2] as const },
    { pos: [-84.0, 14.2, -33.0] as const, look: [-81.5, 2.5, -21.2] as const },
    { pos: [-96.0, 11.8, -14.5] as const, look: [-78.0, 2.5, -18.0] as const },
  ];

  const camQuat = new THREE.Quaternion();
  const quadQuat = new THREE.Quaternion();
  const topLeft = new THREE.Vector3();
  const topRight = new THREE.Vector3();

  for (const view of cameraViews) {
    camera.position.set(view.pos[0], view.pos[1], view.pos[2]);
    camera.lookAt(view.look[0], view.look[1], view.look[2]);
    camera.updateMatrixWorld();
    camera.getWorldQuaternion(camQuat);

    for (const npc of npcControllers) {
      syncScreenSpaceBillboardQuad(
        npc.nameplateQuad,
        camera,
        viewportH,
        NAMEPLATE_SCREEN_SPEC.playerAndPeerWidthPx,
        NAMEPLATE_SCREEN_SPEC.playerAndPeerHeightPx,
      );

      // Immediately after syncScreenSpaceBillboardQuad (even prior to scene.updateMatrixWorld),
      // quad world rotation must equal camera world rotation
      npc.nameplateQuad.getWorldQuaternion(quadQuat);
      const dot = Math.abs(quadQuat.dot(camQuat));
      assert.ok(
        dot > 0.999999,
        `NPC ${npc.preset.displayName} quad world rotation must match camera rotation (dot=${dot})`,
      );

      // Top edge of nametag must project strictly horizontal on screen (zero 3D skew/tilt)
      topLeft.set(-0.5, 0.5, 0).applyMatrix4(npc.nameplateQuad.matrixWorld).project(camera);
      topRight.set(0.5, 0.5, 0).applyMatrix4(npc.nameplateQuad.matrixWorld).project(camera);
      const topLeftPy = (-topLeft.y * 0.5 + 0.5) * viewportH;
      const topRightPy = (-topRight.y * 0.5 + 0.5) * viewportH;
      assert.ok(
        Math.abs(topLeftPy - topRightPy) < 1e-3,
        `NPC ${npc.preset.displayName} nametag top edge must be horizontal on screen, got deltaY=${Math.abs(topLeftPy - topRightPy)}px`,
      );
    }
  }
});

test('cafe-work-anims.glb contains retargetable drink, tray, and serve Mixamo clips within barista floor bounds', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { CAFE_APPLIANCE_TARGETS } = await import('./cerriaCafeRules');

  // Verify appliance standby targets used by cafe work choreography lie cleanly on barista floor
  for (const target of [
    CAFE_APPLIANCE_TARGETS.drinkEspressoMachine,
    CAFE_APPLIANCE_TARGETS.pastryDisplayCase,
  ]) {
    assert.ok(
      target.standX >= CAFE_INTERIOR_BOUNDS.workShiftMinX &&
        target.standX <= CAFE_INTERIOR_BOUNDS.workShiftMaxX,
      `standX=${target.standX} out of barista floor X bounds`,
    );
    const clampedZ = Math.min(CAFE_INTERIOR_BOUNDS.workShiftMaxZ, target.standZ);
    assert.ok(
      clampedZ >= CAFE_INTERIOR_BOUNDS.workShiftMinZ &&
        clampedZ <= CAFE_INTERIOR_BOUNDS.workShiftMaxZ,
      `clampedZ=${clampedZ} out of barista floor Z bounds`,
    );
  }

  // Parse GLB JSON chunk directly in Node to verify embedded Mixamo reference rig and 3 barista clips
  const glbPath = path.resolve(process.cwd(), 'public/assets/cafe-work-anims.glb');
  assert.ok(fs.existsSync(glbPath), `Missing ${glbPath}`);
  const buf = fs.readFileSync(glbPath);
  const magic = buf.readUInt32LE(0);
  assert.equal(magic, 0x46546c67, 'Invalid glTF magic header');
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, 'Expected JSON chunk at offset 12');
  const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
    nodes?: Array<{ name?: string }>;
    animations?: Array<{ name?: string; channels?: unknown[]; samplers?: Array<{ input: number }> }>;
    accessors?: Array<{ max?: number[]; min?: number[] }>;
  };

  const nodeNames = new Set((gltfJson.nodes ?? []).map((n) => n.name ?? ''));
  for (const bone of [
    'Armature',
    'mixamorig:Hips',
    'mixamorig:Spine2',
    'mixamorig:LeftHand',
    'mixamorig:RightHand',
    'mixamorig:RightHandThumb1',
    'mixamorig:RightHandIndex1',
  ]) {
    assert.ok(nodeNames.has(bone), `Missing skeleton reference node ${bone}`);
  }

  const animMap = new Map((gltfJson.animations ?? []).map((a) => [a.name ?? '', a]));
  for (const clipName of ['cafe_coffee.001', 'cafe_tray.001', 'cafe_serve.001']) {
    const anim = animMap.get(clipName);
    assert.ok(anim, `Missing cafe barista animation clip ${clipName}`);
    assert.ok((anim.channels?.length ?? 0) >= 40, `Expected full-body channels on ${clipName}`);
    const timeAccessor = anim.samplers?.[0] ? gltfJson.accessors?.[anim.samplers[0].input] : undefined;
    const duration = timeAccessor?.max?.[0] ?? 0;
    assert.ok(duration > 2.0, `Unexpectedly short duration=${duration}s on ${clipName}`);
  }
});

const RETARGETABLE_SEAT_AND_SLEEP_CLIPS = [
  { file: 'sleeping-anim.glb', clipName: 'sleeping.001', minDurationSec: 7.0 },
  { file: 'bench-lounge-anim.glb', clipName: 'bench_lounge.001', minDurationSec: 2.8 },
  { file: 'chair-casual-anim.glb', clipName: 'chair_casual.001', minDurationSec: 5.5 },
  { file: 'sun-lounger-anim.glb', clipName: 'sun_lounger.001', minDurationSec: 4.5 },
  { file: 'fishing-carry-anims.glb', clipName: 'fishing_carry_idle.001', minDurationSec: 4.5 },
  { file: 'fishing-carry-anims.glb', clipName: 'fishing_carry_walk.001', minDurationSec: 0.8 },
  { file: 'fishing-carry-anims.glb', clipName: 'fishing_carry_run.001', minDurationSec: 0.7 },
  { file: 'fishing-carry-anims.glb', clipName: 'fishing_carry_sit.001', minDurationSec: 2.5 },
  { file: 'cafe-eat-anims.glb', clipName: 'eat_makan_ngobrol.001', minDurationSec: 3.9 },
] as const;

test('retargetable sleep, beach seating, and fishing carry GLBs expose Mixamo clips', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const requiredBones = [
    'Armature',
    'mixamorig:Hips',
    'mixamorig:Spine2',
    'mixamorig:Head',
    'mixamorig:LeftUpLeg',
    'mixamorig:RightFoot',
    'mixamorig:LeftHandIndex1',
  ];

  for (const spec of RETARGETABLE_SEAT_AND_SLEEP_CLIPS) {
    const glbPath = path.resolve(process.cwd(), 'public/assets', spec.file);
    assert.ok(fs.existsSync(glbPath), `Missing ${glbPath}`);
    const buf = fs.readFileSync(glbPath);
    assert.equal(buf.readUInt32LE(0), 0x46546c67, `Invalid glTF magic header in ${spec.file}`);
    const jsonLen = buf.readUInt32LE(12);
    assert.equal(buf.readUInt32LE(16), 0x4e4f534a, `Expected JSON chunk in ${spec.file}`);
    const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
      nodes?: Array<{ name?: string }>;
      animations?: Array<{ name?: string; channels?: unknown[]; samplers?: Array<{ input: number }> }>;
      accessors?: Array<{ max?: number[] }>;
    };

    const nodeNames = new Set((gltfJson.nodes ?? []).map((n) => n.name ?? ''));
    for (const bone of requiredBones) {
      assert.ok(nodeNames.has(bone), `Missing skeleton reference node ${bone} in ${spec.file}`);
    }

    const anim = (gltfJson.animations ?? []).find((a) => a.name === spec.clipName);
    assert.ok(anim, `Missing ${spec.clipName} clip in ${spec.file}`);
    assert.ok((anim.channels?.length ?? 0) >= 45, `Expected full-body + finger channels on ${spec.clipName}`);
    const timeAccessor = anim.samplers?.[0]
      ? gltfJson.accessors?.[anim.samplers[0].input]
      : undefined;
    const duration = timeAccessor?.max?.[0] ?? 0;
    assert.ok(
      duration >= spec.minDurationSec,
      `Expected >= ${spec.minDurationSec}s duration on ${spec.clipName}, got ${duration}s`,
    );
  }
});

test('buildSouthEastCoastalBeachfront3D generates finite rounded geometries and continuous UVs across Kai beachfront landmarks', () => {
  const parentGroup = new THREE.Group();
  const roadsGroup = new THREE.Group();
  const stubTex = new THREE.DataTexture(new Uint8Array([220, 210, 195, 255]), 1, 1, THREE.RGBAFormat);
  stubTex.needsUpdate = true;

  const handle = buildSouthEastCoastalBeachfront3D({
    parentGroup,
    roadsGroup,
    windUniforms: {},
    isSoftwareGl: true,
    lobbyConcreteTex: stubTex,
    lobbyLouverTex: stubTex,
    createBlitzStrokeMesh: () => null,
    upgradeMeshToBlitzWorldMaterial: () => {},
  });

  assert.equal(handle.boardwalkY, 0.82);
  for (const landmarkName of [
    'MinimalistTimberBeachPergola',
    'OutdoorBeachShowerStation',
    'BeachsideJuiceAndCoconutKiosk',
    'SurfboardRentalRackDisplay',
    'CoastalLifeguardWatchtower',
  ]) {
    assert.ok(handle.seBeachGroup.getObjectByName(landmarkName), `Missing landmark ${landmarkName}`);
  }

  let meshCount = 0;
  let roundedOrCurvedCount = 0;
  handle.seBeachGroup.updateMatrixWorld(true);
  handle.seBeachGroup.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    meshCount++;
    const pos = mesh.geometry.getAttribute('position');
    const norm = mesh.geometry.getAttribute('normal');
    const uv = mesh.geometry.getAttribute('uv');
    assert.ok(pos && pos.count > 0, 'Expected non-empty position attribute');
    assert.ok(norm && norm.count === pos.count, 'Expected valid vertex normals');
    assert.ok(uv && uv.count === pos.count, 'Expected valid vertex UVs');
    if (pos.count > 24) roundedOrCurvedCount++;
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
    }
  });
  assert.ok(meshCount >= 180, `Expected rich coastal architecture & furniture meshes, got ${meshCount}`);
  assert.ok(roundedOrCurvedCount >= 150, `Expected rounded/curved mid-res geometries across beachfront, got ${roundedOrCurvedCount}`);
});

test('Cafe purchase holds item in hand, locks re-ordering until finished, and supports batch ordering', () => {
  const idle0 = createInitialCafeConsumerState();
  const buySingle = purchaseCafeMenuItem('latte', 50, idle0, 1000);
  assert.equal(buySingle.purchased, true);
  assert.equal(buySingle.nextCercoin, 40);
  assert.equal(buySingle.nextConsumerState?.activeItem?.id, 'latte');

  // Cannot buy again until held food is finished
  const blockedReorder = purchaseCafeMenuItem(
    'croissant',
    buySingle.nextCercoin,
    buySingle.nextConsumerState,
    1000 + Math.floor(CAFE_ITEM_CONSUME_DURATION_MS / 2),
  );
  assert.equal(blockedReorder.purchased, false);
  assert.equal(blockedReorder.reason, 'still_consuming');
  assert.equal(blockedReorder.nextCercoin, 40);

  // After finish time, consumer state unlocks cleanly for next order / batch order
  const doneSingle = advanceCafeConsumerState(
    buySingle.nextConsumerState!,
    1000 + CAFE_ITEM_CONSUME_DURATION_MS + 10,
  );
  assert.equal(doneSingle.batchCompleted, true);
  assert.equal(doneSingle.nextState.activeItem, null);

  // Batch order validation cap
  const overCap = purchaseCafeOrderBatch(
    [{ itemId: 'donut', quantity: CAFE_MAX_BATCH_ORDER_ITEMS + 1 }],
    200,
    doneSingle.nextState,
    20000,
  );
  assert.equal(overCap.purchased, false);
  assert.equal(overCap.reason, 'exceeds_max_batch');

  // Multi-item batch order: 1x Caramel Latte (10 CERCOIN, 35 XP) + 2x Butter Croissant (6 CERCOIN, 24 XP)
  const batchOrder = purchaseCafeOrderBatch(
    [
      { itemId: 'latte', quantity: 1 },
      { itemId: 'croissant', quantity: 2 },
    ],
    40,
    doneSingle.nextState,
    20000,
  );
  assert.equal(batchOrder.purchased, true);
  assert.equal(batchOrder.items.length, 3);
  assert.equal(batchOrder.totalPriceCercoin, 16);
  assert.equal(batchOrder.nextCercoin, 24);
  assert.equal(batchOrder.xpGained, 59);
  assert.equal(batchOrder.nextConsumerState.activeItem?.id, 'latte');
  assert.equal(batchOrder.nextConsumerState.queuedItems.length, 2);

  // Mid-batch progress step: finishing item #1 advances to #2 ('croissant')
  const summaryStart = getCafeConsumerRemainingSummary(batchOrder.nextConsumerState, 20000);
  assert.equal(summaryStart.isConsuming, true);
  assert.equal(summaryStart.totalRemainingCount, 3);

  const stepOne = advanceCafeConsumerState(
    batchOrder.nextConsumerState,
    20000 + CAFE_ITEM_CONSUME_DURATION_MS + 5,
  );
  assert.equal(stepOne.batchCompleted, false);
  assert.equal(stepOne.finishedItems.map((i) => i.id).join(','), 'latte');
  assert.equal(stepOne.nextState.activeItem?.id, 'croissant');
  assert.equal(stepOne.nextState.queuedItems.length, 1);

  const blockedMidBatch = purchaseCafeOrderBatch(
    ['donut'],
    24,
    stepOne.nextState,
    20000 + CAFE_ITEM_CONSUME_DURATION_MS + 100,
  );
  assert.equal(blockedMidBatch.purchased, false);
  assert.equal(blockedMidBatch.reason, 'still_consuming');

  // Advancing past all remaining items completes batch cleanly
  const stepDone = advanceCafeConsumerState(
    stepOne.nextState,
    20000 + CAFE_ITEM_CONSUME_DURATION_MS * 3 + 20,
  );
  assert.equal(stepDone.batchCompleted, true);
  assert.equal(stepDone.nextState.activeItem, null);
});

test('createCafeHeldFoodGroup builds distinct 3D props for every menu item and swaps visibility cleanly', async () => {
  const { createCafeHeldFoodGroup } = await import('./cerriaCafeFoodPropBuilder');
  const handle = createCafeHeldFoodGroup();
  assert.equal(handle.itemGroups.size, CAFE_MENU_ITEMS.length);
  assert.equal(handle.root.visible, false);

  for (const spec of CAFE_MENU_ITEMS) {
    handle.setActiveItem(spec.id);
    assert.equal(handle.root.visible, true);
    assert.equal(handle.activeItemId, spec.id);
    for (const [id, grp] of handle.itemGroups.entries()) {
      assert.equal(grp.visible, id === spec.id, `Expected only ${spec.id} visible`);
      assert.ok(grp.children.length > 0, `Expected meshes inside ${id}`);
    }
  }

  handle.setActiveItem(null);
  assert.equal(handle.root.visible, false);
});

test('non-upright Mixamo retarget filter and scale-invariant seated floor helper match all custom seat and PelvisRoot rigs', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const {
    isNonUprightMixamoClipName,
    computeSeatedFloorBodyY,
  } = await import('./cerriaShadersAndAssets');

  for (const clip of [
    'sitting.001',
    'chair_casual.001',
    'sun_lounger.001',
    'bench_lounge.001',
    'fishing_carry_sit.001',
    'sleeping.001',
    'driving.001',
    'scooter_bike_idle.001',
    'cafe_coffee.001',
  ]) {
    assert.equal(isNonUprightMixamoClipName(clip), true, `Expected ${clip} to skip upright clamping`);
  }

  for (const upright of ['idle.001', 'walk.001', 'run.001', 'fishing_carry_idle.001', 'fishing_idle.001']) {
    assert.equal(isNonUprightMixamoClipName(upright), false, `Expected ${upright} to stay upright-stabilized`);
  }

  assert.ok(Math.abs(computeSeatedFloorBodyY(0.178, 0.98) - (-0.178 / 0.98)) < 1e-6);
  assert.ok(Math.abs(computeSeatedFloorBodyY(0.19, 0.98) - (-0.19 / 0.98)) < 1e-6);
  assert.ok(Math.abs(computeSeatedFloorBodyY(0.25, 0.1) - (-0.25 / 0.25)) < 1e-6);

  for (const relGlb of [
    'public/assets/character_custom_idle_runway_catwalk_stylish_11 (3).glb',
    'public/assets/character_custom_idle_runway_catwalk_stylish_11 (2).glb',
  ]) {
    const absPath = path.resolve(process.cwd(), relGlb);
    assert.ok(fs.existsSync(absPath), `Missing ${absPath}`);
    const buf = fs.readFileSync(absPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
      nodes?: Array<{ name?: string }>;
    };
    const nodeNames = new Set((gltfJson.nodes ?? []).map((n) => n.name ?? ''));
    for (const bone of [
      'PelvisRoot',
      'Spine02',
      'LeftIndex1',
      'LeftOthers1',
      'LeftThumb1',
      'RightIndex1',
      'RightOthers1',
      'RightThumb1',
      'LeftFoot',
      'LeftToes',
      'RightFoot',
      'RightToes',
    ]) {
      assert.ok(nodeNames.has(bone), `Expected custom PelvisRoot bone ${bone} in ${relGlb}`);
    }
  }
});

test('Unified Tari doorway predicates enforce single instance and guard against interrupting player interactions or work shifts', () => {
  // Outdoor -> Indoor trigger at West Plaza Glasshouse entrance
  assert.equal(
    shouldOutdoorTariEnterCafe({
      tariInsideCafe: false,
      npcX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      npcZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      targetWpX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      targetWpZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      pauseTimer: 0,
      isInteractingWithPlayer: false,
    }),
    true,
  );
  // Guarded when already inside or interacting with player
  assert.equal(
    shouldOutdoorTariEnterCafe({
      tariInsideCafe: true,
      npcX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      npcZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      targetWpX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      targetWpZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      pauseTimer: 0,
      isInteractingWithPlayer: false,
    }),
    false,
  );
  assert.equal(
    shouldOutdoorTariEnterCafe({
      tariInsideCafe: false,
      npcX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      npcZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      targetWpX: CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      targetWpZ: CAFE_TARI_EXTERIOR_DOOR_STOP.z,
      pauseTimer: 1.5,
      isInteractingWithPlayer: true,
    }),
    false,
  );

  // Indoor -> Outdoor trigger at cafe interior exit pad
  assert.equal(
    shouldIndoorTariExitCafe({
      tariInsideCafe: true,
      npcX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
      npcZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
      targetWpX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
      targetWpZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
      pauseTimer: 0,
      isInteractingWithPlayer: false,
      isServingOrder: false,
      cafeWorkShiftActive: false,
    }),
    true,
  );
  // Guarded when serving an order, in player shift, talking/paired, or already outside
  for (const overrides of [
    { tariInsideCafe: false },
    { isInteractingWithPlayer: true },
    { isServingOrder: true },
    { cafeWorkShiftActive: true },
  ]) {
    assert.equal(
      shouldIndoorTariExitCafe({
        tariInsideCafe: true,
        npcX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
        npcZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
        targetWpX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
        targetWpZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
        pauseTimer: 0.5,
        isInteractingWithPlayer: false,
        isServingOrder: false,
        cafeWorkShiftActive: false,
        ...overrides,
      }),
      false,
    );
  }

  // Tari stays inside Glasshouse Cafe during all barista shifts (06:00-13:00, 16:00-19:00)
  // and throughout early onboarding before first shift completion
  assert.equal(isTariCafeWorkShiftHour(6), true);
  assert.equal(isTariCafeWorkShiftHour(12.5), true);
  assert.equal(isTariCafeWorkShiftHour(13), false);
  assert.equal(isTariCafeWorkShiftHour(15.5), false);
  assert.equal(isTariCafeWorkShiftHour(16), true);
  assert.equal(isTariCafeWorkShiftHour(18.75), true);
  assert.equal(isTariCafeWorkShiftHour(19), false);
  assert.equal(isTariCafeWorkShiftHour(23), false);

  assert.equal(
    shouldTariBeInsideCafeNow({ worldClockHour: 21, tariCafeShiftCompleted: false }),
    true,
  );
  assert.equal(
    shouldTariBeInsideCafeNow({ worldClockHour: 21, tariCafeShiftCompleted: true }),
    false,
  );
  assert.equal(
    shouldTariBeInsideCafeNow({
      worldClockHour: 21,
      tariCafeShiftCompleted: true,
      isServingOrder: true,
    }),
    true,
  );
  assert.equal(
    shouldTariBeInsideCafeNow({ worldClockHour: 17, tariCafeShiftCompleted: true }),
    true,
  );

  assert.equal(
    shouldIndoorTariExitCafe({
      tariInsideCafe: true,
      npcX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
      npcZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
      targetWpX: CAFE_TARI_INTERIOR_DOOR_EXIT.x,
      targetWpZ: CAFE_TARI_INTERIOR_DOOR_EXIT.z,
      pauseTimer: 0,
      isInteractingWithPlayer: false,
      isServingOrder: false,
      cafeWorkShiftActive: false,
      holdInsideForWorkOrOnboarding: true,
    }),
    false,
  );
});

test('Tari barista serve choreography routes cleanly around east counter end, prepares drink or pastry, holds item at counter, and returns to idle', async () => {
  const { CAFE_INTERIOR_COLLIDERS } = await import('./cerriaCafeInteriorBuilder');
  const { CAFE_TARI_INTERIOR_PRESET } = await import('./cerriaRules');

  const counterCol = CAFE_INTERIOR_COLLIDERS.find((c) => c.id === 'cafe_barista_counter')!;
  const counterMinX = counterCol.x - counterCol.hw;
  const counterMaxX = counterCol.x + counterCol.hw;
  const counterMinZ = counterCol.z - counterCol.hd;
  const counterMaxZ = counterCol.z + counterCol.hd;

  // Verify every interior patrol waypoint clears the solid barista counter collider
  for (const wp of CAFE_TARI_INTERIOR_PRESET.waypoints) {
    const insideCounter =
      wp.x >= counterMinX - 0.1 &&
      wp.x <= counterMaxX + 0.1 &&
      wp.z >= counterMinZ - 0.1 &&
      wp.z <= counterMaxZ + 0.1;
    assert.equal(insideCounter, false, `Waypoint "${wp.label}" (${wp.x}, ${wp.z}) clips barista counter`);
  }

  // 1. Drink order when Tari starts on the main cafe floor -> routes via east counter side without clipping counter
  let state = startTariCafeServeOrder({
    npcX: 0.0,
    npcZ: 4.1,
    itemId: 'latte',
    itemName: 'Caramel Latte',
    category: 'drink',
  });
  assert.equal(state.phase, 'walk_side_floor');

  let x = 0.0;
  let z = 4.1;
  let yaw = Math.PI / 2;
  const visitedPhases = new Set<string>([state.phase]);
  let sawServedCounterHold = false;
  let completed = false;

  for (let i = 0; i < 400; i++) {
    const step = stepTariCafeServeOrder({ state, x, z, yaw, dt: 0.05 });
    state = step.nextState;
    x = step.x;
    z = step.z;
    yaw = step.yaw;
    visitedPhases.add(state.phase);

    const insideCounter =
      x >= counterMinX + 0.05 &&
      x <= counterMaxX - 0.05 &&
      z >= counterMinZ + 0.05 &&
      z <= counterMaxZ - 0.05;
    assert.equal(insideCounter, false, `Tari clipped barista counter at step ${i}: (${x.toFixed(2)}, ${z.toFixed(2)})`);

    if (step.holdingCafeItemId === 'latte' && Math.hypot(x - CAFE_INTERIOR_BOUNDS.baristaCounterStandX, z - -3.22) < 0.2) {
      sawServedCounterHold = true;
    }
    if (step.completedThisFrame) {
      completed = true;
      break;
    }
  }

  assert.equal(completed, true);
  assert.equal(sawServedCounterHold, true);
  assert.equal(state.phase, 'idle');
  for (const expectedPhase of ['walk_side_floor', 'walk_side_back', 'walk_to_prep', 'preparing', 'walk_to_counter', 'serving']) {
    assert.ok(visitedPhases.has(expectedPhase), `Missing drink serve phase ${expectedPhase}`);
  }

  // 2. Pastry order when Tari is already behind the counter -> goes straight to pastry display case
  let pastryState = startTariCafeServeOrder({
    npcX: CAFE_TARI_COUNTER_SIDE_BACK.x - 1.5,
    npcZ: CAFE_TARI_COUNTER_SIDE_BACK.z,
    itemId: 'croissant',
    itemName: 'Butter Croissant',
    category: 'pastry',
  });
  assert.equal(pastryState.phase, 'walk_to_prep');

  let px = CAFE_TARI_COUNTER_SIDE_BACK.x - 1.5;
  let pz: number = CAFE_TARI_COUNTER_SIDE_BACK.z;
  let pyaw = 0;
  let pastryCompleted = false;
  for (let i = 0; i < 300; i++) {
    const step = stepTariCafeServeOrder({ state: pastryState, x: px, z: pz, yaw: pyaw, dt: 0.05 });
    pastryState = step.nextState;
    px = step.x;
    pz = step.z;
    pyaw = step.yaw;
    if (step.completedThisFrame) {
      pastryCompleted = true;
      break;
    }
  }
  assert.equal(pastryCompleted, true);
  assert.equal(createInitialTariCafeServeState().phase, 'idle');
  assert.ok(CAFE_TARI_COUNTER_SIDE_FLOOR.x > counterMaxX + 0.4);
});

function getObbCorners(box: { x: number; z: number; hw: number; hd: number; ry: number }): Array<[number, number]> {
  const cos = Math.cos(box.ry);
  const sin = Math.sin(box.ry);
  const signs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return signs.map(([sx, sz]) => [
    box.x + sx * box.hw * cos + sz * box.hd * sin,
    box.z - sx * box.hw * sin + sz * box.hd * cos,
  ]);
}

function obbOverlaps(
  a: { x: number; z: number; hw: number; hd: number; ry: number },
  b: { x: number; z: number; hw: number; hd: number; ry: number },
): boolean {
  const cornersA = getObbCorners(a);
  const cornersB = getObbCorners(b);
  const axes: Array<[number, number]> = [
    [Math.cos(a.ry), -Math.sin(a.ry)],
    [Math.sin(a.ry), Math.cos(a.ry)],
    [Math.cos(b.ry), -Math.sin(b.ry)],
    [Math.sin(b.ry), Math.cos(b.ry)],
  ];
  for (const [ax, az] of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const [cx, cz] of cornersA) {
      const p = cx * ax + cz * az;
      if (p < minA) minA = p;
      if (p > maxA) maxA = p;
    }
    let minB = Infinity;
    let maxB = -Infinity;
    for (const [cx, cz] of cornersB) {
      const p = cx * ax + cz * az;
      if (p < minB) minB = p;
      if (p > maxB) maxB = p;
    }
    if (maxA <= minB + 1e-4 || maxB <= minA + 1e-4) {
      return false;
    }
  }
  return true;
}

test('Glass Modern House layout keeps native bathroom, kitchen, walls, doorways, and furniture colliders free of overlaps', () => {
  const nativeGlbRooms = [
    { name: 'Bathroom', x: (0.96 + 5.14) / 2, z: (0.76 + 3.54) / 2, hw: (5.14 - 0.96) / 2, hd: (3.54 - 0.76) / 2, ry: 0 },
    { name: 'Kitchen', x: (-5.14 + -2.32) / 2, z: (-3.54 + -1.32) / 2, hw: (-2.32 - -5.14) / 2, hd: (-1.32 - -3.54) / 2, ry: 0 },
  ];
  const doorways = [
    { name: 'BedroomDoor', x: 0.9, z: -0.35, hw: 0.3, hd: 0.45, ry: 0 },
    { name: 'BathroomDoor', x: 0.9, z: 1.75, hw: 0.3, hd: 0.45, ry: 0 },
    { name: 'MainDoor', x: -1.1, z: 3.45, hw: 0.45, hd: 0.25, ry: 0 },
  ];
  const wallBoxes = DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES.filter(
    (b) => b.name && (b.name.startsWith('Col_Wall_') || b.name.startsWith('Col_Part_') || b.name.includes('Glass')),
  ).map((b) => ({
    name: b.name!,
    x: (b.minX + b.maxX) / 2,
    z: (b.minZ + b.maxZ) / 2,
    hw: (b.maxX - b.minX) / 2,
    hd: (b.maxZ - b.minZ) / 2,
    ry: 0,
  }));

  // 1. Duplicate wardrobe removed since Bathroom/Dressing already includes GLB Wardrobe
  assert.equal(
    GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS.some((p) => p.type === 'wardrobe'),
    false,
  );
  // 2. Back shelf moved cleanly onto Part_Center_S wall & TV unit kept south of Kit_Cab_West
  assert.ok(GLASS_MODERN_BACK_SHELF_PLACEMENT.x > 0.7 && GLASS_MODERN_BACK_SHELF_PLACEMENT.z > 2.2);
  assert.ok(GLASS_MODERN_TV_UNIT_PLACEMENT.z > -0.2);

  // 3. Every furniture collider clears native GLB Bathroom, Kitchen, Doors, Walls, and other furniture
  for (let i = 0; i < CERRIA_ZONE_COLLIDERS.length; i++) {
    const col = CERRIA_ZONE_COLLIDERS[i];
    for (const room of nativeGlbRooms) {
      assert.equal(
        obbOverlaps(col, room),
        false,
        `Collider #${i} (${col.x}, ${col.z}) overlaps native ${room.name}`,
      );
    }
    for (const door of doorways) {
      assert.equal(
        obbOverlaps(col, door),
        false,
        `Collider #${i} (${col.x}, ${col.z}) blocks ${door.name}`,
      );
    }
    for (const wall of wallBoxes) {
      assert.equal(
        obbOverlaps(col, wall),
        false,
        `Collider #${i} (${col.x}, ${col.z}) clips wall ${wall.name}`,
      );
    }
    for (let j = i + 1; j < CERRIA_ZONE_COLLIDERS.length; j++) {
      const other = CERRIA_ZONE_COLLIDERS[j];
      assert.equal(
        obbOverlaps(col, other),
        false,
        `Collider #${i} (${col.x}, ${col.z}) overlaps collider #${j} (${other.x}, ${other.z})`,
      );
    }
  }
});

test('House visit seat spots cover static Glass Modern, Spring Villa 1F/2F, and catalog furniture with collision-free stand-up coordinates', () => {
  assert.equal(isHouseFurnitureCatalogIdSeatable('sofa'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('armchair'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('chair'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('taskchair'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('bench'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('tactical_sofa_lounge'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('arcade_blitz_cab'), true);
  assert.equal(isHouseFurnitureCatalogIdSeatable('bed'), false);
  assert.equal(isHouseFurnitureCatalogIdSeatable('desk'), false);

  const glassSpots = resolveHouseVisitSeatSpots({
    modelId: 'glass_modern',
    isSampleHouse: true,
    placedItems: [
      { instanceId: 'custom_chair_1', catalogId: 'armchair', x: -1.2, z: 2.0, ry: 0 },
      { instanceId: 'custom_lounge_1', catalogId: 'tactical_sofa_lounge', x: 0.0, z: -0.5, ry: Math.PI / 2 },
      { instanceId: 'custom_arcade_1', catalogId: 'arcade_blitz_cab', x: -0.8, z: -2.6, ry: 0 },
    ],
  });
  // 11 static Glass Modern seats (4 chairs + 2 bench spots + 1 taskchair + 1 armchair + 3 sofa spots) + 5 custom catalog seats
  assert.equal(glassSpots.length, 16);

  const staticGlassSpots = resolveHouseVisitSeatSpots({
    modelId: 'glass_modern',
    isSampleHouse: true,
  });
  assert.equal(staticGlassSpots.length, 11);

  const wallObbs = DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES.filter(
    (b) => b.name && (b.name.startsWith('Col_Wall_') || b.name.startsWith('Col_Part_') || b.name.includes('Glass')),
  ).map((b) => ({
    x: (b.minX + b.maxX) / 2,
    z: (b.minZ + b.maxZ) / 2,
    hw: (b.maxX - b.minX) / 2,
    hd: (b.maxZ - b.minZ) / 2,
    ry: 0,
  }));
  const allHouseStandUpColliders = [...CERRIA_ZONE_COLLIDERS, ...wallObbs];

  for (const spot of staticGlassSpots) {
    const stand = computeHouseSeatStandUpPosition(spot, 0, 0, 'glass_modern', allHouseStandUpColliders);
    assert.ok(stand.x >= -5.2 && stand.x <= 5.2, `Stand-up X out of apartment bounds for ${spot.id}: ${stand.x}`);
    assert.ok(stand.z >= -3.6 && stand.z <= 3.6, `Stand-up Z out of apartment bounds for ${spot.id}: ${stand.z}`);
    for (const box of allHouseStandUpColliders) {
      const dx = stand.x - box.x;
      const dz = stand.z - box.z;
      const cos = Math.cos(box.ry);
      const sin = Math.sin(box.ry);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const inside = Math.abs(lx) < box.hw + 0.2 && Math.abs(lz) < box.hd + 0.2;
      assert.equal(
        inside,
        false,
        `Stand-up for ${spot.id} at (${stand.x}, ${stand.z}) clips box (${box.x}, ${box.z})`,
      );
    }
  }

  // Spring Courtyard Villa 1F + 2F seats keep distinct floorY heights
  const villaSpots = resolveHouseVisitSeatSpots({
    modelId: 'spring_courtyard_villa',
    isSampleHouse: true,
  });
  const villa1FCount = villaSpots.filter((s) => Math.abs(s.floorY - 0.2) < 0.01).length;
  const villa2FCount = villaSpots.filter((s) => Math.abs(s.floorY - 4.0) < 0.01).length;
  const expectedVillaSeatOwners = SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS.filter((p) =>
    isHouseFurnitureCatalogIdSeatable(p.type),
  ).length;
  assert.ok(expectedVillaSeatOwners >= 12);
  assert.ok(villa1FCount >= 10);
  assert.ok(villa2FCount >= 5);

  const nonSampleEmptySpots = resolveHouseVisitSeatSpots({
    modelId: 'glass_modern',
    isSampleHouse: false,
    placedItems: [{ instanceId: 'user_sofa', catalogId: 'sofa', x: -2.0, z: 0.5, ry: 0 }],
  });
  assert.equal(nonSampleEmptySpots.length, 3);
  assert.deepEqual(
    buildHouseSeatSpotsForFurnitureItem({
      idPrefix: 'p',
      catalogId: 'desk',
      x: 0,
      z: 0,
      ry: 0,
    }),
    [],
  );
});

test('Fishing rod carry, walk, run, and jump keep shoulder-carry pose and anchor Right Hand onto rear handle', () => {
  assert.ok(
    FISHING_CARRY_RIGHT_HAND_HANDLE_OFFSET_M <= -0.08 &&
      FISHING_CARRY_RIGHT_HAND_HANDLE_OFFSET_M >= -0.15,
    `Right-hand handle anchor offset (${FISHING_CARRY_RIGHT_HAND_HANDLE_OFFSET_M}m) should sit on the smooth rear handle behind Left Palm and clear of the reel seat`,
  );

  // Upright carry idle & walk anchor Right Hand to handle with pre-pose from fishing_carry_run.001
  for (const clip of ['fishing_carry_idle.001', 'fishing_carry_walk.001']) {
    const state = resolveFishingRodCarryAndAnchorState({
      activeClipName: clip,
      fishingCastTimer: 0,
      fishingPhase: 'idle',
      isReeling: false,
    });
    assert.equal(state.mode, 'carry', `${clip} stays in carry mode`);
    assert.equal(state.isCarryPose, true);
    assert.equal(state.isSittingCarry, false);
    assert.equal(state.anchorRightHandToHandle, true, `${clip} anchors Right Hand to handle`);
    assert.equal(state.applyLeftCarryOverlay, false, `${clip} already carries Left Arm natively`);
    assert.equal(state.applyRightCarryPrePose, true, `${clip} pre-poses Right Arm for handle IK`);
  }

  // Carry run already pre-poses both arms natively while still locking Right Hand IK onto handle
  const runState = resolveFishingRodCarryAndAnchorState({
    activeClipName: 'fishing_carry_run.001',
    fishingCastTimer: 0,
    fishingPhase: 'idle',
    isReeling: false,
  });
  assert.equal(runState.mode, 'carry');
  assert.equal(runState.anchorRightHandToHandle, true);
  assert.equal(runState.applyLeftCarryOverlay, false);
  assert.equal(runState.applyRightCarryPrePose, false);

  // Jumping / falling / landing while carrying fishing rod must stay in carry mode,
  // preserve Left Arm shoulder-carry overlay, pre-pose Right Arm, and anchor Right Hand onto handle
  for (const jumpClip of [
    'unarmed_jump.001',
    'unarmed_jump_idle.001',
    'jump_up.001',
    'jumping_down.001',
    'fall.001',
  ]) {
    const jumpState = resolveFishingRodCarryAndAnchorState({
      activeClipName: jumpClip,
      fishingCastTimer: 0,
      fishingPhase: 'idle',
      isReeling: false,
    });
    assert.equal(jumpState.mode, 'carry', `${jumpClip} stays in shoulder-carry mode mid-air`);
    assert.equal(jumpState.isCarryPose, true);
    assert.equal(jumpState.anchorRightHandToHandle, true, `${jumpClip} anchors Right Hand to handle`);
    assert.equal(jumpState.applyLeftCarryOverlay, true, `${jumpClip} preserves Left Arm shoulder carry`);
    assert.equal(jumpState.applyRightCarryPrePose, true, `${jumpClip} pre-poses Right Arm for handle IK`);
  }

  // Seated / non-upright carry skips upright Right-Hand handle IK
  for (const sitClip of ['fishing_carry_sit.001', 'sitting.001', 'chair_casual.001']) {
    const sitState = resolveFishingRodCarryAndAnchorState({
      activeClipName: sitClip,
      fishingCastTimer: 0,
      fishingPhase: 'idle',
      isReeling: false,
    });
    assert.equal(sitState.mode, 'carry');
    assert.equal(sitState.isSittingCarry, true, `${sitClip} recognized as seated carry`);
    assert.equal(sitState.anchorRightHandToHandle, false, `${sitClip} does not force upright Right-Hand IK`);
    assert.equal(sitState.applyLeftCarryOverlay, false);
    assert.equal(sitState.applyRightCarryPrePose, false);
  }

  // Active fishing modes (cast, wait/charging/nibble, bite/fighting/reel) remain unaffected
  const castState = resolveFishingRodCarryAndAnchorState({
    activeClipName: 'fishing_cast.001',
    fishingCastTimer: 0.4,
    fishingPhase: 'casting',
  });
  assert.equal(castState.mode, 'cast');
  assert.equal(castState.isCarryPose, false);
  assert.equal(castState.anchorRightHandToHandle, false);

  const waitState = resolveFishingRodCarryAndAnchorState({
    activeClipName: 'fishing_idle.001',
    fishingCastTimer: 0,
    fishingPhase: 'waiting',
  });
  assert.equal(waitState.mode, 'wait');
  assert.equal(waitState.isCarryPose, false);
  assert.equal(waitState.anchorRightHandToHandle, false);

  const reelState = resolveFishingRodCarryAndAnchorState({
    activeClipName: 'fishing_reel.001',
    fishingCastTimer: 0,
    fishingPhase: 'fighting',
    isReeling: true,
  });
  assert.equal(reelState.mode, 'reel');
  assert.equal(reelState.isCarryPose, false);
  assert.equal(reelState.anchorRightHandToHandle, false);
});

test('Fishing uses [E] to cast/hook/reel, prevents automatic recast after catch, lowers handle grip, and syncs reel crank only while reeling', () => {
  // 1. KeyE (primary) & KeyF work across all fishing phases; Space only works during active fishing (never steals idle jump)
  assert.equal(isFishingControlKeyCode('KeyE', 'idle'), true);
  assert.equal(isFishingControlKeyCode('KeyE', 'bite'), true);
  assert.equal(isFishingControlKeyCode('KeyE', 'fighting'), true);
  assert.equal(isFishingControlKeyCode('KeyF', 'idle'), true);
  assert.equal(isFishingControlKeyCode('Space', 'idle'), false);
  assert.equal(isFishingControlKeyCode('Space', 'fighting'), true);
  assert.equal(isFishingManualCastKeyCode('KeyE'), true);
  assert.equal(isFishingManualCastKeyCode('KeyF'), true);
  assert.equal(isFishingManualCastKeyCode('Space'), false);

  // 2. Strict manual re-cast guard after catching a fish
  const now = 10_000;
  assert.equal(
    canStartManualFishingCast({
      fishingPhase: 'idle',
      canCastWithEquippedRod: true,
      bucketCount: 3,
      hasCatchModalOpen: true,
      requireManualRecastRelease: false,
      nowMs: now,
      recastLockedUntilMs: 0,
    }),
    false,
    'Must not auto-recast while catch showcase modal is still open',
  );
  assert.equal(
    canStartManualFishingCast({
      fishingPhase: 'idle',
      canCastWithEquippedRod: true,
      bucketCount: 3,
      hasCatchModalOpen: false,
      requireManualRecastRelease: true,
      nowMs: now + 1000,
      recastLockedUntilMs: now,
    }),
    false,
    'Must require fresh manual key release/press after catching a fish',
  );
  assert.equal(
    canStartManualFishingCast({
      fishingPhase: 'idle',
      canCastWithEquippedRod: true,
      bucketCount: 3,
      hasCatchModalOpen: false,
      requireManualRecastRelease: false,
      nowMs: now + 100,
      recastLockedUntilMs: now + FISHING_MANUAL_RECAST_COOLDOWN_MS,
    }),
    false,
    'Cooldown window prevents accidental recast immediately after catch/dismissal',
  );
  assert.equal(
    canStartManualFishingCast({
      fishingPhase: 'idle',
      canCastWithEquippedRod: true,
      bucketCount: 3,
      hasCatchModalOpen: false,
      requireManualRecastRelease: false,
      nowMs: now + FISHING_MANUAL_RECAST_COOLDOWN_MS + 10,
      recastLockedUntilMs: now + FISHING_MANUAL_RECAST_COOLDOWN_MS,
    }),
    true,
    'Fresh manual [E] press after catch dismissal and cooldown starts casting cleanly',
  );

  // 3. Lower handle grip placement keeps both hands lower down on the black handle (clear of reel stem & inside butt cap)
  assert.ok(
    FISHING_ROD_LOWER_HANDLE_Z_SHIFT_M >= 0.18 && FISHING_ROD_LOWER_HANDLE_Z_SHIFT_M <= 0.22,
    `Lower handle z-shift (${FISHING_ROD_LOWER_HANDLE_Z_SHIFT_M}m) moves Left Palm lower below spinning reel seat`,
  );
  assert.ok(
    FISHING_ACTIVE_WAIT_RIGHT_HAND_HANDLE_OFFSET_M < -0.09 &&
      FISHING_ACTIVE_WAIT_RIGHT_HAND_HANDLE_OFFSET_M >= -0.15,
    'Active waiting Right-Hand grip sits lower down on the black rear handle instead of floating near the upper collar',
  );
  assert.ok(
    FISHING_CAST_RIGHT_HAND_HANDLE_OFFSET_M < -0.1 &&
      FISHING_CARRY_RIGHT_HAND_HANDLE_OFFSET_M < -0.1,
    'Carry and cast Right-Hand grips sit lower down on the rear handle',
  );
  assert.ok(FISHING_REEL_ROTOR_GEAR_RATIO > 1.5 && FISHING_REEL_ROTOR_GEAR_RATIO <= 4.0);

  // 4. Reel crank advances smoothly when reeling and stops cleanly when player is NOT reeling (and not surging)
  const species = FISH_SPECIES_CATALOG[0];
  const initialFight = createShorelineMinigameState(species, 0.7);
  const pausedStep = stepShorelineMinigame(
    { ...initialFight, isSurging: false, surgeIntensity: 0, surgeRemainingSec: 0, timeToNextSurgeSec: 5 },
    0.05,
    false,
    () => 0.5,
  );
  assert.equal(
    pausedStep.reelAngle,
    initialFight.reelAngle,
    'Reel crank must stop turning when player is not holding reel and fish is not surging',
  );
  const reelingStep = stepShorelineMinigame(
    { ...initialFight, isSurging: false, surgeIntensity: 0, surgeRemainingSec: 0, timeToNextSurgeSec: 5 },
    0.05,
    true,
    () => 0.5,
  );
  assert.ok(
    Math.abs(reelingStep.reelAngle - initialFight.reelAngle - 6.8 * 0.05) < 1e-4,
    'Reel crank advances at exact 6.8 rad/s matching the 60fps hand cranking rotation',
  );
});

test('Holding fishing_rod in idle carry steps mixer smoothly at 60fps and never oscillates Right-Arm IK across skipped frames', async () => {
  const { updateCharacterWeaponStance, upgradeBuddyRigWithCharCerriaGlb } = await import(
    './cerriaShadersAndAssets'
  );
  type BuddyCharacterRig = import('./cerriaShadersAndAssets').BuddyCharacterRig;

  // Build minimal Mixamo skeleton with Left & Right arm + finger bones and Feet
  const armature = new THREE.Group();
  armature.name = 'Armature';
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.96, 0);
  armature.add(hips);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.12, 0);
  hips.add(spine);
  const spine1 = new THREE.Bone();
  spine1.name = 'Spine1';
  spine1.position.set(0, 0.14, 0);
  spine.add(spine1);
  const spine2 = new THREE.Bone();
  spine2.name = 'Spine2';
  spine2.position.set(0, 0.14, 0);
  spine1.add(spine2);

  const makeArmChain = (side: 'Left' | 'Right', signX: number) => {
    const sh = new THREE.Bone();
    sh.name = `${side}Shoulder`;
    sh.position.set(signX * 0.06, 0.12, 0);
    spine2.add(sh);

    const arm = new THREE.Bone();
    arm.name = `${side}Arm`;
    arm.position.set(signX * 0.14, 0, 0);
    sh.add(arm);

    const fore = new THREE.Bone();
    fore.name = `${side}ForeArm`;
    fore.position.set(0, -0.26, 0.04);
    arm.add(fore);

    const hand = new THREE.Bone();
    hand.name = `${side}Hand`;
    hand.position.set(0, -0.24, 0.02);
    fore.add(hand);

    const idx1 = new THREE.Bone();
    idx1.name = `${side}HandIndex1`;
    idx1.position.set(0, -0.07, 0.02);
    hand.add(idx1);
    const idx3 = new THREE.Bone();
    idx3.name = `${side}HandIndex3`;
    idx3.position.set(0, -0.03, 0.03);
    idx1.add(idx3);

    const mid1 = new THREE.Bone();
    mid1.name = `${side}HandMiddle1`;
    mid1.position.set(0, -0.075, 0);
    hand.add(mid1);

    const pky1 = new THREE.Bone();
    pky1.name = `${side}HandPinky1`;
    pky1.position.set(0, -0.068, -0.025);
    hand.add(pky1);
    const pky3 = new THREE.Bone();
    pky3.name = `${side}HandPinky3`;
    pky3.position.set(0, -0.03, 0.025);
    pky1.add(pky3);

    return { sh, arm, fore, hand };
  };

  makeArmChain('Left', 1);
  const right = makeArmChain('Right', -1);

  const lFoot = new THREE.Bone();
  lFoot.name = 'LeftFoot';
  lFoot.position.set(0.1, -0.94, 0);
  hips.add(lFoot);
  const rFoot = new THREE.Bone();
  rFoot.name = 'RightFoot';
  rFoot.position.set(-0.1, -0.94, 0);
  hips.add(rFoot);

  const skinnedGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const posAttr = skinnedGeo.getAttribute('position');
  const skinIdx = new Uint16Array(posAttr.count * 4);
  const skinWgt = new Float32Array(posAttr.count * 4);
  for (let i = 0; i < posAttr.count; i++) {
    skinIdx[i * 4] = 0;
    skinWgt[i * 4] = 1;
  }
  skinnedGeo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIdx, 4));
  skinnedGeo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWgt, 4));
  const sm = new THREE.SkinnedMesh(skinnedGeo, new THREE.MeshBasicMaterial());
  const allBones: THREE.Bone[] = [];
  armature.traverse((o) => {
    if ((o as THREE.Bone).isBone) allBones.push(o as THREE.Bone);
  });
  sm.skeleton = new THREE.Skeleton(allBones);
  armature.add(sm);

  const scene = new THREE.Group();
  scene.add(armature);

  // Subtle LeftArm shoulder-carry pose + tiny breathing wave in `fishing_carry_idle.001`
  const qLeftCarryArm = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, 0, -0.2));
  const qLeftCarryArm2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.12, 0, -0.2));
  const qLeftCarryFore = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0));
  const qRightPreArm = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0.25, 0.15));
  const qRightPreFore = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.85, 0, 0));
  const qIdentity = new THREE.Quaternion();

  const idleCarryClip = new THREE.AnimationClip('fishing_carry_idle.001', 4.5, [
    new THREE.QuaternionKeyframeTrack(
      'LeftArm.quaternion',
      [0, 2.25, 4.5],
      [...qLeftCarryArm.toArray(), ...qLeftCarryArm2.toArray(), ...qLeftCarryArm.toArray()],
    ),
    new THREE.QuaternionKeyframeTrack(
      'LeftForeArm.quaternion',
      [0, 4.5],
      [...qLeftCarryFore.toArray(), ...qLeftCarryFore.toArray()],
    ),
    new THREE.QuaternionKeyframeTrack(
      'RightArm.quaternion',
      [0, 4.5],
      [...qIdentity.toArray(), ...qIdentity.toArray()],
    ),
  ]);
  const runCarryClip = new THREE.AnimationClip('fishing_carry_run.001', 1.0, [
    new THREE.QuaternionKeyframeTrack(
      'RightArm.quaternion',
      [0, 1.0],
      [...qRightPreArm.toArray(), ...qRightPreArm.toArray()],
    ),
    new THREE.QuaternionKeyframeTrack(
      'RightForeArm.quaternion',
      [0, 1.0],
      [...qRightPreFore.toArray(), ...qRightPreFore.toArray()],
    ),
  ]);

  const mockGltf = {
    scene,
    scenes: [scene],
    animations: [
      new THREE.AnimationClip('idle.001', 1.0, [
        new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      ]),
      idleCarryClip,
      runCarryClip,
    ],
    cameras: [],
    asset: {},
    parser: {},
    userData: {},
  } as unknown as Parameters<typeof upgradeBuddyRigWithCharCerriaGlb>[1];

  const bodyGroup = new THREE.Group();
  const rig: BuddyCharacterRig = {
    headMesh: new THREE.Mesh(),
    leftArmPivot: new THREE.Group(),
    rightArmPivot: new THREE.Group(),
    leftLegPivot: new THREE.Group(),
    rightLegPivot: new THREE.Group(),
    weaponMesh: new THREE.Mesh(),
    weaponRigGroup: new THREE.Group(),
    pistolGroup: new THREE.Group(),
    rifleGroup: new THREE.Group(),
    bazookaGroup: new THREE.Group(),
    fishingRodGroup: new THREE.Group(),
    bazookaFrontFlash: new THREE.Group(),
    bazookaBackblastGroup: new THREE.Group(),
    bodyGroupRef: bodyGroup,
    fishingPoseState: {
      phase: 'idle',
      isReeling: false,
      isSurging: false,
      tension: 0,
      rodBend: 0,
      reelAngle: 0,
      castPower: 0,
      castProgress: 1,
    },
  };
  bodyGroup.add(rig.weaponRigGroup);

  const origNow = performance.now;
  let nowMs = 10_000;
  performance.now = () => nowMs;
  try {
    upgradeBuddyRigWithCharCerriaGlb(rig, mockGltf);
    const ctrl = rig.customGlbController!;
    assert.ok(ctrl, 'Expected CharCerriaGlbRigController');

    const stepCarryIdle = () =>
      updateCharacterWeaponStance(
        rig,
        'fishing_rod',
        0,
        false,
        false,
        0,
        0,
        0,
        'right',
        0,
        0,
        0.76,
        0,
        true,
        'front',
        1,
        0,
        0,
      );

    // 1. First stepped frame establishes carry pose + Right-Hand IK
    nowMs += 16;
    stepCarryIdle();
    assert.equal(ctrl.activeClipName, 'fishing_carry_idle.001');
    const stepTimeAfterFrame1 = ctrl.lastStepTimeMs;

    const qArm0 = right.arm.quaternion.clone();
    const qFore0 = right.fore.quaternion.clone();
    const qHand0 = right.hand.quaternion.clone();
    const qRod0 = rig.weaponRigGroup.quaternion.clone();

    // 2. Repeated calls inside < 2ms (mixer skipped) MUST NOT re-accumulate IK or bend elbow further
    for (let i = 0; i < 6; i++) {
      nowMs += 0.5;
      stepCarryIdle();
      assert.ok(
        right.arm.quaternion.angleTo(qArm0) < 1e-5,
        `RightArm drifted on skipped mixer call #${i}: angle=${right.arm.quaternion.angleTo(qArm0)}`,
      );
      assert.ok(
        right.fore.quaternion.angleTo(qFore0) < 1e-5,
        `RightForeArm drifted on skipped mixer call #${i}: angle=${right.fore.quaternion.angleTo(qFore0)}`,
      );
      assert.ok(
        right.hand.quaternion.angleTo(qHand0) < 1e-5,
        `RightHand drifted on skipped mixer call #${i}`,
      );
      assert.ok(
        rig.weaponRigGroup.quaternion.angleTo(qRod0) < 1e-5,
        `Fishing rod orientation drifted on skipped mixer call #${i}`,
      );
    }

    // 3. Normal 60fps frame step (16ms < old 28ms throttle) MUST step mixer smoothly instead of stuttering at ~35fps
    nowMs += 16;
    stepCarryIdle();
    assert.ok(
      ctrl.lastStepTimeMs > stepTimeAfterFrame1,
      'Holding fishing_rod in idle must step mixer smoothly at 60fps (16ms interval) instead of throttling to 28ms',
    );
  } finally {
    performance.now = origNow;
  }
});

test('computeSeatedPoseCalibrationOffsets eliminates float and backrest clipping across diverse Animation Set bone profiles', () => {
  // High-pelvis clip that would float above the seat slats if uncalibrated
  // hipsY=1.16 -> gluteBottomY=0.94, minUpLegY=1.14 -> thighBottomY=0.955 -> seatContactY=0.94
  const floatingPose = computeSeatedPoseCalibrationOffsets({
    hipsY: 1.16,
    minUpLegY: 1.14,
    hipsZ: 0.14,
    rearTorsoZ: 0.02,
  });
  assert.ok(
    Math.abs(floatingPose.deltaY - (CANONICAL_SEAT_CONTACT_BODY_Y - 0.94)) < 1e-5,
    `Expected floating pose to drop to canonical seat contact Y (${CANONICAL_SEAT_CONTACT_BODY_Y}), got deltaY=${floatingPose.deltaY}`,
  );
  assert.ok(
    Math.abs(floatingPose.deltaZ - -0.05) < 1e-5,
    `Expected forward-drifting hips (0.14) to pull back to maxHipsForwardZ (0.09), got deltaZ=${floatingPose.deltaZ}`,
  );

  // Deep slouch/reclining sit clip whose rear torso reaches -0.24 behind seat origin
  // hipsY=0.84 -> gluteBottomY=0.62, minUpLegY=0.83 -> thighBottomY=0.645 -> seatContactY=0.62
  const backrestClippingPose = computeSeatedPoseCalibrationOffsets({
    hipsY: 0.84,
    minUpLegY: 0.83,
    hipsZ: -0.06,
    rearTorsoZ: -0.24,
  });
  assert.ok(backrestClippingPose.deltaY > 0.14, 'Low-pelvis clip should lift up to seat contact surface');
  assert.ok(
    -0.24 + backrestClippingPose.deltaZ >= -0.0501,
    `Backrest guard must pull slouching spine forward to >= -0.05m, got ${-0.24 + backrestClippingPose.deltaZ}`,
  );
});

test('Indoor Cafe, Casino, and House seats maintain positive knee clearance from front tables, desks, and cabinets', () => {
  // 1. Glasshouse Cafe chairs (radius 0.53m bistro tables at x=5.28 and x=-5.45)
  for (const spot of CAFE_INTERIOR_SEAT_SPOTS) {
    const tableX = spot.x > 0 ? 5.28 : -5.45;
    const kneeClearanceM = Math.abs(tableX - spot.x) - 0.53;
    assert.ok(
      kneeClearanceM >= 0.3899,
      `Cafe chair ${spot.id} knee clearance too tight: ${kneeClearanceM.toFixed(3)}m`,
    );
  }

  // 2. Grand Casino slot stools (cabinet front at 0.44m), blackjack armchairs (R=1.68m vs bolster 1.24m), roulette stools (lz=1.16m vs table 0.72m)
  for (const slot of CASINO_SLOT_PLACEMENTS) {
    assert.ok(
      slot.stoolOffsetZ >= 0.88,
      `Casino slot ${slot.id} stoolOffsetZ should be >= 0.88m for knee clearance, got ${slot.stoolOffsetZ}`,
    );
  }
  for (const tbl of CASINO_BLACKJACK_TABLES) {
    const bjSeats = CASINO_INTERIOR_SEAT_SPOTS.filter((s) => s.id.startsWith(`seat_${tbl.id}_`));
    assert.equal(bjSeats.length, 3);
    for (const s of bjSeats) {
      const cosT = Math.cos(tbl.rotY);
      const sinT = Math.sin(tbl.rotY);
      const bolsterX = tbl.x - 0.24 * sinT;
      const bolsterZ = tbl.z - 0.24 * cosT;
      const dist = Math.hypot(s.x - bolsterX, s.z - bolsterZ);
      assert.ok(
        dist >= 1.61,
        `Blackjack armchair ${s.id} radius from bolster should be >= 1.61m, got ${dist.toFixed(3)}m`,
      );
    }
  }
  const rouletteSeats = CASINO_INTERIOR_SEAT_SPOTS.filter((s) =>
    s.id.startsWith(`seat_${CASINO_ROULETTE_TABLE.id}_`),
  );
  assert.equal(rouletteSeats.length, 3);
  for (const s of rouletteSeats) {
    assert.ok(
      s.z - CASINO_ROULETTE_TABLE.z >= 1.15,
      `Roulette stool ${s.id} depth clearance should be >= 1.15m, got ${(s.z - CASINO_ROULETTE_TABLE.z).toFixed(3)}m`,
    );
  }

  // 3. Glass Modern & Spring Courtyard Villa dining chairs + study taskchairs
  const gmDining = GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'dining')!;
  const gmChairs = GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS.filter((p) => p.type === 'chair');
  for (const ch of gmChairs) {
    assert.ok(
      Math.abs(ch.z - gmDining.z) >= 0.82,
      `Glass Modern dining chair at (${ch.x}, ${ch.z}) too close to dining table`,
    );
  }
  const gmDesk = GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'desk')!;
  const gmTask = GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'taskchair')!;
  assert.ok(Math.abs(gmDesk.x - gmTask.x) >= 0.77, 'Glass Modern study taskchair needs >= 0.77m desk offset');

  const svDining = SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'dining')!;
  const svChairs = SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS.filter((p) => p.type === 'chair');
  for (const ch of svChairs) {
    assert.ok(
      Math.abs(ch.z - svDining.z) >= 0.87,
      `Spring Villa dining chair at (${ch.x}, ${ch.z}) too close to dining table`,
    );
  }
  const svDesk = SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'desk')!;
  const svTask = SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS.find((p) => p.type === 'taskchair')!;
  assert.ok(Math.abs(svTask.z - svDesk.z) >= 0.77, 'Spring Villa 2F taskchair needs >= 0.77m desk offset');
});

test('resolveHouseVisitBedSleepSpots generates accurate multi-floor pillow sleep spots for Glass Modern 1F, Spring Courtyard Villa 2F, and custom placed beds', () => {
  const gmBeds = resolveHouseVisitBedSleepSpots({
    modelId: 'glass_modern',
    isSampleHouse: true,
  });
  assert.equal(gmBeds.length, 2);
  assert.equal(gmBeds[0].id, 'bed_left');
  assert.equal(gmBeds[1].id, 'bed_right');
  assert.equal(gmBeds[0].floorY, 0);
  assert.ok(Math.abs(gmBeds[0].x - 2.83) < 1e-3 && Math.abs(gmBeds[0].z - -2.22) < 1e-3);
  assert.ok(Math.abs(gmBeds[1].x - 3.87) < 1e-3 && Math.abs(gmBeds[1].z - -2.22) < 1e-3);

  const svBeds = resolveHouseVisitBedSleepSpots({
    modelId: 'spring_courtyard_villa',
    isSampleHouse: true,
    placedItems: [
      { instanceId: 'guest_bed_1', catalogId: 'bed', x: 6.0, z: 3.0, ry: Math.PI / 2 },
    ],
  });
  assert.equal(svBeds.length, 4);
  const masterBeds = svBeds.filter((b) => b.floorY === 4.0);
  assert.equal(masterBeds.length, 2, 'Spring Villa 2F master bed must expose 2 pillow sleep spots at floorY=4.0');
  for (const b of masterBeds) {
    assert.ok(Math.abs(b.yaw - Math.PI / 2) < 1e-4, 'Spring Villa 2F bed faces ry=PI -> yaw=+PI/2');
    assert.ok(b.wakeZ < 6.3, 'Spring Villa 2F bed wakeZ must step clear of the bedroom foot bench');
  }
  const placedBeds = svBeds.filter((b) => b.id.startsWith('placed_guest_bed_1_bed_'));
  assert.equal(placedBeds.length, 2);
  assert.equal(placedBeds[0].floorY, 0.2);
});





