import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAGSHIP_GATEWAY_ARCH_SPEC,
  FLAGSHIP_PAVILIONS_LAYOUT,
  FLAGSHIP_RESERVED_LOT_IDS,
  FLAGSHIP_TREE_PLANTER_PLACEMENTS,
  SOLANA_FACADE_SIGNAGE_SPEC,
  buildFlagshipPavilions3D,
  computeFlagshipPavilionsColliders,
} from './cerriaFlagshipPavilionsBuilder';
import {
  DISTRICT_CATALOG_SWOOP_TARGET_POSE,
  DISTRICT_CINEMATIC_NARRATION_STEPS,
  DISTRICT_FLYOVER_DURATION_SEC,
  evaluateDistrictFlyoverFrame,
  evaluateDistrictNarrationBeatPose,
  interpolateDistrictCameraPose,
} from './cerriaDistrictFlyover';
import { resolveLeadDestinationAnchor } from './npcTogetherness';
import { CITY_RENTAL_LOTS } from './cerriaCityRentalLotsRules';
import {
  FLAGSHIP_EVENT_VISIT_SPOTS,
  SOLANA_COINGECKO_EVENT_NPC_VISITS_ENABLED,
  createFlagshipEventNpcVisitScheduler,
  stepFlagshipEventNpcVisit,
} from './cerriaFlagshipEventNpcVisits';
import {
  CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC,
  CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC,
  GLASS_CORNER_PLINTH_TOP_Y,
  fixGlassCornerMullionPlinthZFightingGeo,
  repositionCanopyStorefrontWestPropsGeo,
  symmetrizeCanopyStorefrontPavingGeo,
} from './cerriaCityRentalLotsBuilder';

test('FLAGSHIP_PAVILIONS_LAYOUT aligns exactly with North-West front lots N-01 and N-02', () => {
  const n01 = CITY_RENTAL_LOTS.find((l) => l.slotId === 'lot-n-01');
  const n02 = CITY_RENTAL_LOTS.find((l) => l.slotId === 'lot-n-02');
  assert.ok(n01 && n02, 'lots N-01 and N-02 must exist in manifest');
  assert.equal(FLAGSHIP_RESERVED_LOT_IDS.has('lot-n-01'), true);
  assert.equal(FLAGSHIP_RESERVED_LOT_IDS.has('lot-n-02'), true);
  assert.equal(FLAGSHIP_RESERVED_LOT_IDS.has('lot-n-05'), false);

  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldX, n01.x);
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldZ, n01.z);
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldX, n02.x);
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldZ, n02.z);

  const colliders = computeFlagshipPavilionsColliders();
  assert.equal(colliders.length, 2);
  // Avenue entrance pins & South Promenade gathering anchor must remain outside building wall colliders
  const [cgCol, solCol] = colliders;
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.entrancePinWorldX < cgCol.x - cgCol.halfX - 1.5,
    'CoinGecko West Ave entrance pin must remain walkable outside solid building wall',
  );
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.entrancePinWorldX > solCol.x + solCol.halfX + 1.5,
    'Solana Central Ave entrance pin must remain walkable outside solid building wall',
  );
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.districtSidewalkAnchor.worldZ > cgCol.z + cgCol.halfZ + 3.0,
    'South Promenade gathering anchor must remain well clear of building walls',
  );
  // Entrance radial triggers must require close doorway proximity (never triggerable from across the street)
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.entranceTriggerRadiusM >= 2.2 &&
      FLAGSHIP_PAVILIONS_LAYOUT.entranceTriggerRadiusM <= 3.2,
    `Flagship entrance trigger radius must stay close-range (got ${FLAGSHIP_PAVILIONS_LAYOUT.entranceTriggerRadiusM}m)`,
  );
  // CoinGecko South entrance pin must center right at the South double doors (x = -40.0), clear of both South planters (-43.96 & -36.04)
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.southEntrancePinWorldX, -40.0);
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.southEntrancePinWorldZ <= -62.5 &&
      FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.southEntrancePinWorldZ >= -63.4,
    'CoinGecko South entrance pin must sit directly in front of the South double glass doors',
  );
  // Solana pavilion must face 0 rad so its L-shaped glass canopy wraps the South Promenade (+Z) & Central Ave (+X) corner
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.facingYaw, 0);
  assert.equal(FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.southEntrancePinWorldX, -20.0);
  assert.ok(
    FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.southEntrancePinWorldZ <= -61.2 &&
      FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.southEntrancePinWorldZ >= -62.6,
    'Solana South entrance pin must sit on the South Promenade welcome mat in front of the primary double glass doors',
  );
});

test('buildFlagshipPavilions3D mounts real Shop Building GLBs (glass_corner_3story & canopy_storefront_2story), binds live rooftop billboards, excludes low-poly visitors, and disposes cleanly', async () => {
  const THREE = await import('three');
  const mountedForms: string[] = [];
  const boundBillboardMats: InstanceType<typeof THREE.MeshStandardMaterial>[] = [];

  const handle = buildFlagshipPavilions3D({
    isSoftwareGl: false,
    mountPermanentShopGlbOnGroup: (formId, targetGroup, onBillboardMatReady) => {
      mountedForms.push(formId);
      const mockMat = new THREE.MeshStandardMaterial();
      const mockGlb = new THREE.Group();
      mockGlb.name = `mock_glb_${formId}`;
      targetGroup.add(mockGlb);
      onBillboardMatReady?.(mockMat);
      boundBillboardMats.push(mockMat);
    },
  });
  assert.equal(handle.rootGroup.name, 'cerria_coingecko_solana_flagship_pavilions');
  assert.equal(handle.coingeckoGroup.name, 'flagship_coingecko_rwa_pavilion');
  assert.equal(handle.solanaGroup.name, 'flagship_solana_store_pavilion');
  assert.deepEqual(mountedForms, ['glass_corner_3story', 'canopy_storefront_2story']);
  assert.equal(boundBillboardMats.length, 2);
  assert.ok(boundBillboardMats[0].map !== null && boundBillboardMats[0].emissiveMap !== null);
  assert.ok(boundBillboardMats[1].map !== null && boundBillboardMats[1].emissiveMap !== null);

  // Ensure all low-poly procedural NPC visitors were removed
  let foundLowPolyVisitor = false;
  handle.rootGroup.traverse((obj) => {
    if (obj.name.startsWith('flagship_expo_visitor_')) {
      foundLowPolyVisitor = true;
    }
  });
  assert.equal(foundLowPolyVisitor, false, 'Low-poly procedural expo visitors must not be spawned');

  handle.updateLivePrices([
    { symbol: 'SOL', priceUsd: 185.42, change24h: 4.15 },
    { symbol: 'PAXG', priceUsd: 2680.1, change24h: 0.42 },
  ]);
  handle.update(0, 0, 0);
  handle.update(4.5, 0.85, 0.2);

  // Baked static promenade + signage geometry must stay well below 45 draw calls (down from 377+)
  let totalMeshes = 0;
  let promenadeMeshes = 0;
  const promenadeGroup = handle.rootGroup.getObjectByName('coingecko_solana_lively_promenade');
  assert.ok(promenadeGroup, 'coingecko_solana_lively_promenade group must exist');
  handle.rootGroup.traverse((obj) => {
    if ((obj as { isMesh?: boolean }).isMesh) totalMeshes++;
  });
  promenadeGroup.traverse((obj) => {
    if ((obj as { isMesh?: boolean }).isMesh) promenadeMeshes++;
  });
  assert.ok(
    totalMeshes <= 45,
    `Expected <= 45 baked meshes across flagship deco, got ${totalMeshes}`,
  );
  assert.ok(
    promenadeMeshes <= 30,
    `Expected <= 30 baked meshes in coingecko_solana_lively_promenade, got ${promenadeMeshes}`,
  );

  // Gateway arch must be recessed inside the courtyard alley mouth, well off the outer South sidewalk (z = -60.33)
  const archGroup = handle.rootGroup.getObjectByName('coingecko_solana_gateway_arch');
  assert.ok(archGroup, 'coingecko_solana_gateway_arch must exist');
  assert.equal(archGroup.position.z, FLAGSHIP_GATEWAY_ARCH_SPEC.worldZ);
  assert.ok(
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldZ + FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfZ <= -62.8,
    'Gateway arch plinth front must stay recessed >= 2.4m behind the outer South sidewalk (-60.33)',
  );
  // Both arch piers must fit cleanly inside the 6.48m alley between CoinGecko (x = -33.23) and Solana (x = -26.75)
  const leftOuterX =
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldX -
    FLAGSHIP_GATEWAY_ARCH_SPEC.pierOffsetX -
    FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfX;
  const rightOuterX =
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldX +
    FLAGSHIP_GATEWAY_ARCH_SPEC.pierOffsetX +
    FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfX;
  assert.ok(leftOuterX >= -33.23, `Left arch pier (${leftOuterX}) clips into CoinGecko East wall (-33.23)`);
  assert.ok(rightOuterX <= -26.75, `Right arch pier (${rightOuterX}) clips into Solana West wall (-26.75)`);
  assert.ok(
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldZ + FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfZ <= -64.5,
    'Gateway arch right pier must clear Solana built-in SW corner planter & tree canopy (z = -63.89..-61.75)',
  );

  handle.dispose();
  boundBillboardMats.forEach((m) => m.dispose());
});

test('All flagship Solana-style planters stay clear of building doors, bollards, kiosks, Solana perimeter, and outer sidewalks', () => {
  assert.ok(FLAGSHIP_TREE_PLANTER_PLACEMENTS.length >= 6);

  // Exact door & built-in planter exclusion zones (with >= 1.1m pedestrian approach buffer) from GLB geometry audit
  const doorClearanceZones = [
    { name: 'CoinGecko West Front Double Door + Mat', minX: -50.2, maxX: -46.2, minZ: -73.4, maxZ: -67.2 },
    { name: 'CoinGecko South Promenade Double Door', minX: -42.5, maxX: -37.5, minZ: -64.0, maxZ: -60.3 },
    { name: 'CoinGecko East Courtyard Service Door', minX: -33.4, maxX: -30.6, minZ: -69.8, maxZ: -66.0 },
    { name: 'CoinGecko North-West Service Door + Kiosk', minX: -49.0, maxX: -43.2, minZ: -80.2, maxZ: -77.0 },
    { name: 'Solana South Double Entrance + Welcome Mat + Built-In Planters', minX: -28.6, maxX: -11.5, minZ: -64.0, maxZ: -60.3 },
    { name: 'Solana East Central Ave Double Entrance + Built-In Planters', minX: -13.6, maxX: -10.0, minZ: -78.2, maxZ: -62.0 },
    { name: 'Solana West Courtyard Service Door + Built-In Planter', minX: -28.8, maxX: -26.2, minZ: -75.5, maxZ: -69.8 },
  ];

  // Built-in CoinGecko bollards (0.27m square posts) that planters must never clip into
  const cgBollards: ReadonlyArray<[number, number]> = [
    [-48.78, -76.02],
    [-48.78, -74.07],
    [-48.78, -66.59],
    [-48.78, -64.64],
    [-48.78, -62.77],
    [-47.49, -61.55],
    [-44.97, -61.55],
    [-42.95, -61.55],
    [-37.05, -61.55],
    [-35.03, -61.55],
    [-33.02, -61.55],
  ];

  for (const p of FLAGSHIP_TREE_PLANTER_PLACEMENTS) {
    const pMinX = p.x - p.halfWidthM;
    const pMaxX = p.x + p.halfWidthM;
    const pMinZ = p.z - p.halfDepthM;
    const pMaxZ = p.z + p.halfDepthM;

    // Must stay strictly inside Block-NW front lot boundaries (never encroach onto outer sidewalks!)
    assert.ok(pMinX >= -49.9, `Planter ${p.id} encroaches onto outer West sidewalk (${pMinX})`);
    assert.ok(pMaxZ <= -60.45, `Planter ${p.id} encroaches onto outer South sidewalk (${pMaxZ})`);
    assert.ok(pMinZ >= -80.2, `Planter ${p.id} encroaches past North lot boundary (${pMinZ})`);

    // Must never overlap any door clearance zone
    for (const z of doorClearanceZones) {
      const overlaps =
        pMinX < z.maxX && pMaxX > z.minX && pMinZ < z.maxZ && pMaxZ > z.minZ;
      assert.equal(
        overlaps,
        false,
        `Planter ${p.id} (${p.x}, ${p.z}) blocks ${z.name}`,
      );
    }

    // Must never clip into any built-in CoinGecko bollard
    for (const [bx, bz] of cgBollards) {
      const overlapsBollard =
        pMinX < bx + 0.14 && pMaxX > bx - 0.14 && pMinZ < bz + 0.14 && pMaxZ > bz - 0.14;
      assert.equal(
        overlapsBollard,
        false,
        `Planter ${p.id} (${p.x}, ${p.z}) clips built-in bollard at (${bx}, ${bz})`,
      );
    }

    // Must stay clear of all NPC event visit spots
    for (const spot of FLAGSHIP_EVENT_VISIT_SPOTS) {
      const dist = Math.hypot(p.x - spot.x, p.z - spot.z);
      assert.ok(
        dist >= 1.5,
        `Planter ${p.id} is too close (${dist.toFixed(2)}m) to NPC event visit spot ${spot.id}`,
      );
    }
  }

  // Must not invoke Blitz pink/yellow tree populator — Solana-style sculpted trees are baked directly
  let blitzTreeCalls = 0;
  const h = buildFlagshipPavilions3D({
    populateStylizedTree: () => {
      blitzTreeCalls++;
    },
  });
  h.refreshStylizedTrees();
  assert.equal(blitzTreeCalls, 0, 'Flagship planters must use unified Solana-style trees instead of Blitz trees');
  h.dispose();
});

test('evaluateDistrictFlyoverFrame smoothly transitions through all 3 phases and returns to start camera', () => {
  const startCam = { x: -89.5, y: 9.2, z: 14.5 };
  const startLook = { x: -98.3, y: 3.6, z: 5.15 };

  const fStart = evaluateDistrictFlyoverFrame(0, startCam, startLook, 54);
  assert.equal(fStart.phase, 'lift_and_glide');
  assert.equal(fStart.done, false);
  assert.ok(Math.abs(fStart.camX - startCam.x) < 1e-3);
  assert.ok(Math.abs(fStart.camZ - startCam.z) < 1e-3);

  const fOrbit = evaluateDistrictFlyoverFrame(DISTRICT_FLYOVER_DURATION_SEC * 0.5, startCam, startLook, 54);
  assert.equal(fOrbit.phase, 'orbit_pavilions');
  assert.ok(fOrbit.camZ > -65 && fOrbit.camZ < -30, 'Orbit camera should sweep smoothly along the South Promenade facing N-01 & N-02');
  assert.ok(Number.isFinite(fOrbit.camX) && Number.isFinite(fOrbit.lookZ));

  const fEnd = evaluateDistrictFlyoverFrame(DISTRICT_FLYOVER_DURATION_SEC, startCam, startLook, 54);
  assert.equal(fEnd.phase, 'return_to_player');
  assert.equal(fEnd.done, true);
  assert.ok(Math.abs(fEnd.camX - startCam.x) < 1e-3);
  assert.ok(Math.abs(fEnd.camY - startCam.y) < 1e-3);
  assert.ok(Math.abs(fEnd.camZ - startCam.z) < 1e-3);
});

test('resolveLeadDestinationAnchor resolves coingecko_solana_district to South Promenade Gateway Arch', () => {
  const anchor = resolveLeadDestinationAnchor('coingecko_solana_district');
  assert.equal(anchor.id, 'coingecko_solana_district');
  assert.equal(anchor.x, FLAGSHIP_PAVILIONS_LAYOUT.districtSidewalkAnchor.worldX);
  assert.equal(anchor.z, FLAGSHIP_PAVILIONS_LAYOUT.districtSidewalkAnchor.worldZ);
});

test('Solana x CoinGecko event visit spots sit cleanly outside pavilion wall colliders', () => {
  assert.equal(SOLANA_COINGECKO_EVENT_NPC_VISITS_ENABLED, true);
  const colliders = computeFlagshipPavilionsColliders();
  for (const spot of FLAGSHIP_EVENT_VISIT_SPOTS) {
    for (const col of colliders) {
      const insideX = Math.abs(spot.x - col.x) < col.halfX + 0.8;
      const insideZ = Math.abs(spot.z - col.z) < col.halfZ + 0.8;
      assert.equal(
        insideX && insideZ,
        false,
        `Event visit spot ${spot.id} (${spot.x}, ${spot.z}) overlaps collider ${col.id}`,
      );
    }
  }
});

test('Flagship event NPC visit scheduler guides real citizens to the event, holds them on-site, then returns them to their original post', () => {
  const scheduler = createFlagshipEventNpcVisitScheduler({ enabled: true, maxConcurrentVisitors: 2 });
  const kenjiHome = [
    { x: 7.6, z: -59.0, durationSec: 14, activity: 'sightseeing' as const },
    { x: 37.0, z: -4.5, durationSec: 10, activity: 'cafe_hangout' as const },
  ];

  // 1) Countdown expires -> transitions from at_post to walking_to_event
  let step = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_kenji',
    npcX: 7.6,
    npcZ: -59.0,
    npcYaw: 0,
    currentWaypointIdx: 0,
    homeWaypoints: kenjiHome,
    dt: 0.2,
    timeSec: 0.2,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: false,
  });
  for (let i = 0; i < 15 && step.phase === 'at_post'; i++) {
    step = stepFlagshipEventNpcVisit({
      scheduler,
      npcId: 'citizen_kenji',
      npcX: 7.6,
      npcZ: -59.0,
      npcYaw: 0,
      currentWaypointIdx: 0,
      homeWaypoints: kenjiHome,
      dt: 0.2,
      timeSec: 0.4 + i * 0.2,
      isPausedByDialogue: false,
      isBlockedByHigherPriority: false,
    });
  }
  assert.equal(step.phase, 'walking_to_event');
  assert.ok(step.overrideWaypoints && step.overrideWaypoints.length === 2);
  const eventTarget = step.overrideWaypoints[1];

  // 2) Arrives at event spot -> enters visiting_event hold
  const arrived = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_kenji',
    npcX: eventTarget.x,
    npcZ: eventTarget.z,
    npcYaw: 0,
    currentWaypointIdx: 1,
    homeWaypoints: kenjiHome,
    dt: 0.1,
    timeSec: 15,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: false,
  });
  assert.equal(arrived.phase, 'visiting_event');
  assert.ok(arrived.visitingHold !== null);

  // 3) Dialogue pauses visit countdown so citizen does not walk off mid-chat
  const recBeforeChat = scheduler.records.get('citizen_kenji')!.visitRemainingSec;
  stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_kenji',
    npcX: eventTarget.x,
    npcZ: eventTarget.z,
    npcYaw: arrived.visitingHold.yaw,
    currentWaypointIdx: 1,
    homeWaypoints: kenjiHome,
    dt: 0.25,
    timeSec: 16,
    isPausedByDialogue: true,
    isBlockedByHigherPriority: false,
  });
  assert.equal(scheduler.records.get('citizen_kenji')!.visitRemainingSec, recBeforeChat);

  // 4) After visit finishes -> enters returning_to_post back to saved post (7.6, -59.0)
  let returnStep = arrived;
  for (let i = 0; i < 160 && returnStep.phase === 'visiting_event'; i++) {
    returnStep = stepFlagshipEventNpcVisit({
      scheduler,
      npcId: 'citizen_kenji',
      npcX: eventTarget.x,
      npcZ: eventTarget.z,
      npcYaw: 1.5,
      currentWaypointIdx: 1,
      homeWaypoints: kenjiHome,
      dt: 0.2,
      timeSec: 20 + i * 0.2,
      isPausedByDialogue: false,
      isBlockedByHigherPriority: false,
    });
  }
  assert.equal(returnStep.phase, 'returning_to_post');
  assert.ok(returnStep.overrideWaypoints && returnStep.overrideWaypoints.length === 2);
  assert.equal(returnStep.overrideWaypoints[1].x, kenjiHome[0].x);
  assert.equal(returnStep.overrideWaypoints[1].z, kenjiHome[0].z);

  // 5) Reaches saved post -> returns cleanly to at_post with restored waypoint index
  const backAtPost = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_kenji',
    npcX: kenjiHome[0].x,
    npcZ: kenjiHome[0].z,
    npcYaw: 0,
    currentWaypointIdx: 1,
    homeWaypoints: kenjiHome,
    dt: 0.1,
    timeSec: 80,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: false,
  });
  assert.equal(backAtPost.phase, 'at_post');
  assert.equal(backAtPost.restoredPostWaypointIdx, 0);
  assert.equal(backAtPost.overrideWaypoints, null);

  // 6) Higher-priority player activity immediately yields event visit
  const bimaHome = [{ x: -54.5, z: -59.0, durationSec: 14, activity: 'sightseeing' as const }];
  let bimaStep = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_bima',
    npcX: -54.5,
    npcZ: -59.0,
    npcYaw: 0,
    currentWaypointIdx: 0,
    homeWaypoints: bimaHome,
    dt: 0.2,
    timeSec: 81,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: false,
  });
  for (let i = 0; i < 25 && bimaStep.phase === 'at_post'; i++) {
    bimaStep = stepFlagshipEventNpcVisit({
      scheduler,
      npcId: 'citizen_bima',
      npcX: -54.5,
      npcZ: -59.0,
      npcYaw: 0,
      currentWaypointIdx: 0,
      homeWaypoints: bimaHome,
      dt: 0.2,
      timeSec: 82 + i * 0.2,
      isPausedByDialogue: false,
      isBlockedByHigherPriority: false,
    });
  }
  assert.equal(bimaStep.phase, 'walking_to_event');
  const yielded = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'citizen_bima',
    npcX: -50,
    npcZ: -59,
    npcYaw: 0,
    currentWaypointIdx: 1,
    homeWaypoints: bimaHome,
    dt: 0.1,
    timeSec: 90,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: true,
  });
  assert.equal(yielded.phase, 'at_post');
  assert.equal(yielded.overrideWaypoints, null);

  // 7) Post-locked district managers (Nadia & Hana) are never dispatched away from their posts for event visits
  assert.equal(scheduler.records.has('city_plaza_nadia'), false);
  assert.equal(scheduler.records.has('npc_hana'), false);
  const nadiaStep = stepFlagshipEventNpcVisit({
    scheduler,
    npcId: 'city_plaza_nadia',
    npcX: 20.8,
    npcZ: 0.0,
    npcYaw: Math.PI / 2,
    currentWaypointIdx: 0,
    homeWaypoints: [{ x: 20.8, z: 0.0, durationSec: 42, activity: 'sightseeing' }],
    dt: 30,
    timeSec: 120,
    isPausedByDialogue: false,
    isBlockedByHigherPriority: false,
  });
  assert.equal(nadiaStep.phase, 'at_post');
  assert.equal(nadiaStep.overrideWaypoints, null);
});

test('Hana cinematic narration beats frame Commercial Showcase Lots, Lot Rental System, and downward kiosk swoop cleanly', () => {
  assert.equal(DISTRICT_CINEMATIC_NARRATION_STEPS.length, 2);
  assert.deepEqual(
    DISTRICT_CINEMATIC_NARRATION_STEPS.map((s) => s.id),
    ['showcase_lots', 'rent_and_buy_system'],
  );

  for (const step of DISTRICT_CINEMATIC_NARRATION_STEPS) {
    assert.ok(step.title.length > 10);
    assert.ok(step.body.length > 40);
  }

  const overviewPose = evaluateDistrictNarrationBeatPose(0, 0);
  const rentSystemPose = evaluateDistrictNarrationBeatPose(1, 0);

  // Beat 0 matches the elevated 36-deg North-West diorama angle on CoinGecko Lot N-01 (fov 42)
  assert.ok(overviewPose.camX < -55 && overviewPose.camY > 20 && overviewPose.camZ < -75);
  assert.equal(overviewPose.fov, 42);

  // Beat 1 matches the mirrored elevated 36-deg South-East diorama angle on Solana Lot N-02 & open Lot N-06 (fov 42)
  assert.ok(rentSystemPose.camX > 0 && rentSystemPose.camY > 20);
  assert.equal(rentSystemPose.fov, 42);

  // Downward catalog swoop drops camera to street-level kiosk height
  assert.ok(DISTRICT_CATALOG_SWOOP_TARGET_POSE.camY < 5.0);
  assert.ok(DISTRICT_CATALOG_SWOOP_TARGET_POSE.lookY < 2.5);

  // Live drift moves smoothly around the elevated diorama vantage
  const driftedPose = evaluateDistrictNarrationBeatPose(0, 3.0);
  assert.notEqual(driftedPose.camX, overviewPose.camX);
  assert.ok(driftedPose.camY > 20 && driftedPose.camZ < -75);

  // Smooth camera pose interpolation starts exact, lifts at midpoint, and lands exact
  const interpStart = interpolateDistrictCameraPose(overviewPose, rentSystemPose, 0, 2.0);
  const interpMid = interpolateDistrictCameraPose(overviewPose, rentSystemPose, 0.5, 2.0);
  const interpEnd = interpolateDistrictCameraPose(overviewPose, rentSystemPose, 1, 2.0);
  assert.ok(Math.abs(interpStart.camX - overviewPose.camX) < 1e-6);
  assert.ok(interpMid.camY > (overviewPose.camY + rentSystemPose.camY) * 0.5 + 1.5);
  assert.ok(Math.abs(interpEnd.camX - rentSystemPose.camX) < 1e-6);
});

test('Solana Flagship facade banners clear frosted glass canopy, tie-rod brackets, belt trim, and roof cornice', () => {
  const { frameBorderPadM, glbBoundsY, frontFascia, eastSeekerBanner, westSolanaBanner, northMobileBanner } =
    SOLANA_FACADE_SIGNAGE_SPEC;

  const frameBounds = (spec: { heightM: number; centerY: number }) => ({
    bottom: spec.centerY - spec.heightM * 0.5 - frameBorderPadM,
    top: spec.centerY + spec.heightM * 0.5 + frameBorderPadM,
  });

  // Central Ave East Seeker banner sits above frosted glass canopy, steel frame, AND diagonal tie-rod anchors
  const east = frameBounds(eastSeekerBanner);
  assert.ok(
    east.bottom > glbBoundsY.canopyGlassMaxY,
    `East Seeker banner bottom (${east.bottom}) must stay above glass canopy (${glbBoundsY.canopyGlassMaxY})`,
  );
  assert.ok(
    east.bottom > glbBoundsY.canopySteelMaxY,
    `East Seeker banner bottom (${east.bottom}) must stay above canopy steel (${glbBoundsY.canopySteelMaxY})`,
  );
  assert.ok(
    east.bottom > glbBoundsY.canopyTieRodMaxY,
    `East Seeker banner bottom (${east.bottom}) must stay above canopy tie-rod brackets (${glbBoundsY.canopyTieRodMaxY})`,
  );
  assert.ok(
    east.top < glbBoundsY.corniceMinY,
    `East Seeker banner top (${east.top}) must stay below projecting roof cornice (${glbBoundsY.corniceMinY})`,
  );

  // West courtyard & North banners sit cleanly above the 2nd-floor belt trim & below the roof cornice
  for (const [label, spec] of [
    ['West Solana banner', westSolanaBanner],
    ['North Mobile banner', northMobileBanner],
  ] as const) {
    const b = frameBounds(spec);
    assert.ok(
      b.bottom > glbBoundsY.floor2BeltTrimMaxY && b.bottom > glbBoundsY.canopySteelMaxY,
      `${label} bottom (${b.bottom}) must sit above belt trim (${glbBoundsY.floor2BeltTrimMaxY}) & canopy (${glbBoundsY.canopySteelMaxY})`,
    );
    assert.ok(
      b.top < glbBoundsY.corniceMinY,
      `${label} top (${b.top}) must stay below projecting roof cornice (${glbBoundsY.corniceMinY})`,
    );
  }

  // South Promenade front fascia fits cleanly in spandrel between window lintels & roof cornice
  const fascia = frameBounds(frontFascia);
  assert.ok(
    fascia.bottom > glbBoundsY.floor2WindowLintelMaxY,
    `Front fascia bottom (${fascia.bottom}) must stay above window lintel (${glbBoundsY.floor2WindowLintelMaxY})`,
  );
  assert.ok(
    fascia.top < glbBoundsY.corniceMinY,
    `Front fascia top (${fascia.top}) must stay below projecting roof cornice (${glbBoundsY.corniceMinY})`,
  );
});

test('canopy_storefront_2story left (-X) granite, yellow tactile strip, and courtyard props mirror right (+X) paving cleanly', async () => {
  const THREE = await import('three');
  const { graniteHalfExtentX, tactileOuterExtentX } = CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC;

  const makeNonIndexedQuadGeo = (
    rects: ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number; y: number }>,
  ) => {
    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    for (const r of rects) {
      const verts: ReadonlyArray<[number, number]> = [
        [r.x0, r.z0],
        [r.x0, r.z1],
        [r.x1, r.z1],
        [r.x0, r.z0],
        [r.x1, r.z1],
        [r.x1, r.z0],
      ];
      for (const [vx, vz] of verts) {
        pos.push(vx, r.y, vz);
        norm.push(0, 1, 0);
        uv.push(vx / 1.46, vz / 1.46);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  };

  // 1. Sidewalk_Granite overhang (-9.694..+8.234 in both X and Z) trims strictly to -8.234..+8.234 with exact planar UV interpolation
  const graniteGeo = symmetrizeCanopyStorefrontPavingGeo(
    makeNonIndexedQuadGeo([
      { x0: -9.694, x1: 8.234, z0: 6.716, z1: 8.234, y: 0.121 },
      { x0: -9.694, x1: -6.716, z0: -9.694, z1: 6.716, y: 0.121 },
      { x0: -6.716, x1: 6.716, z0: -9.694, z1: -6.716, y: 0.121 },
      { x0: 6.716, x1: 8.234, z0: -9.694, z1: 6.716, y: 0.121 },
    ]),
    'granite',
  );
  const gPos = graniteGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  const gUv = graniteGeo.getAttribute('uv') as InstanceType<typeof THREE.BufferAttribute>;
  let gMinX = Infinity;
  let gMaxX = -Infinity;
  let gMinZ = Infinity;
  let gMaxZ = -Infinity;
  for (let i = 0; i < gPos.count; i++) {
    const vx = gPos.getX(i);
    const vz = gPos.getZ(i);
    gMinX = Math.min(gMinX, vx);
    gMaxX = Math.max(gMaxX, vx);
    gMinZ = Math.min(gMinZ, vz);
    gMaxZ = Math.max(gMaxZ, vz);
    assert.ok(Math.abs(gUv.getX(i) - vx / 1.46) < 1e-4, 'Trimmed granite UV u must match world X / 1.46');
    assert.ok(Math.abs(gUv.getY(i) - vz / 1.46) < 1e-4, 'Trimmed granite UV v must match world Z / 1.46');
  }
  assert.ok(Math.abs(gMinX + graniteHalfExtentX) < 1e-5);
  assert.ok(Math.abs(gMaxX - graniteHalfExtentX) < 1e-5);
  assert.ok(Math.abs(gMinZ + graniteHalfExtentX) < 1e-5);
  assert.ok(Math.abs(gMaxZ - graniteHalfExtentX) < 1e-5);
  graniteGeo.dispose();

  // 2. Tactile_Paving trims overhangs and mirrors onto both -X (-8.672..-8.234) and -Z (-8.672..-8.234) with +Y normals
  let tactileGeo = symmetrizeCanopyStorefrontPavingGeo(
    makeNonIndexedQuadGeo([
      { x0: -9.694, x1: 8.672, z0: 8.234, z1: 8.672, y: 0.128 }, // Front +Z yellow strip
      { x0: 8.234, x1: 8.672, z0: -9.694, z1: 8.234, y: 0.128 }, // Right +X yellow strip
    ]),
    'tactile',
  );
  // Second call must be idempotent (no duplicate triangles added and no re-clamping of -Z strip)
  const triCountBeforeIdempotent = tactileGeo.getAttribute('position').count;
  tactileGeo = symmetrizeCanopyStorefrontPavingGeo(tactileGeo, 'tactile');
  assert.equal(tactileGeo.getAttribute('position').count, triCountBeforeIdempotent);

  const tPos = tactileGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  let tMinX = Infinity;
  let tMaxX = -Infinity;
  let tMinZ = Infinity;
  let tMaxZ = -Infinity;
  let foundMirroredLeftStrip = false;
  let foundMirroredNorthStrip = false;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceNorm = new THREE.Vector3();

  for (let i = 0; i < tPos.count; i += 3) {
    a.fromBufferAttribute(tPos, i);
    b.fromBufferAttribute(tPos, i + 1);
    c.fromBufferAttribute(tPos, i + 2);
    tMinX = Math.min(tMinX, a.x, b.x, c.x);
    tMaxX = Math.max(tMaxX, a.x, b.x, c.x);
    tMinZ = Math.min(tMinZ, a.z, b.z, c.z);
    tMaxZ = Math.max(tMaxZ, a.z, b.z, c.z);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceNorm.crossVectors(ab, ac).normalize();
    assert.ok(faceNorm.y > 0.9, 'All 4 yellow tactile strips must keep upward (+Y) winding');

    const triMaxX = Math.max(a.x, b.x, c.x);
    const triMinX = Math.min(a.x, b.x, c.x);
    const triMaxZ = Math.max(a.z, b.z, c.z);
    const triMinZ = Math.min(a.z, b.z, c.z);
    if (triMinX >= -8.68 && triMaxX <= -8.23 && triMaxZ <= 8.24 && triMinZ >= -8.24) {
      foundMirroredLeftStrip = true;
    }
    if (triMinZ >= -8.68 && triMaxZ <= -8.23 && triMinX < -8.0 && triMaxX > 8.0) {
      foundMirroredNorthStrip = true;
    }
  }
  assert.ok(Math.abs(tMinX + tactileOuterExtentX) < 1e-5);
  assert.ok(Math.abs(tMaxX - tactileOuterExtentX) < 1e-5);
  assert.ok(Math.abs(tMinZ + tactileOuterExtentX) < 1e-5);
  assert.ok(Math.abs(tMaxZ - tactileOuterExtentX) < 1e-5);
  assert.equal(foundMirroredLeftStrip, true, 'Mirrored -X yellow tactile strip must run from -8.672 to -8.234');
  assert.equal(foundMirroredNorthStrip, true, 'Mirrored -Z yellow tactile strip must run from -8.672 to -8.234 across the full North facade');
  tactileGeo.dispose();

  // 3. West courtyard planters and all 4 West bollards reposition strictly inside -8.234 granite edge
  const propBoxGeo = makeNonIndexedQuadGeo([
    { x0: -8.39, x1: -7.09, z0: 6.82, z1: 8.13, y: 0.4 }, // SW corner planter
    { x0: -8.5, x1: -7.04, z0: -1.39, z1: 0.07, y: 0.4 }, // West courtyard planter
  ]);
  repositionCanopyStorefrontWestPropsGeo(propBoxGeo, 'planter_or_foliage');
  const pAttr = propBoxGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  for (let i = 0; i < pAttr.count; i++) {
    assert.ok(
      pAttr.getX(i) >= -graniteHalfExtentX + 0.04,
      `Shifted West planter X (${pAttr.getX(i)}) must stay inside -8.234 tactile line`,
    );
  }
  propBoxGeo.dispose();

  const bollardGeo = makeNonIndexedQuadGeo([
    { x0: -9.29, x1: -9.04, z0: 7.94, z1: 8.18, y: 0.6 }, // SW corner bollard
    { x0: -9.21, x1: -8.96, z0: 5.28, z1: 5.53, y: 0.6 }, // South-mid bollard
    { x0: -9.21, x1: -8.96, z0: -0.49, z1: -0.24, y: 0.6 }, // Mid-north bollard
    { x0: -9.21, x1: -8.96, z0: -6.62, z1: -6.37, y: 0.6 }, // NW corner bollard
  ]);
  repositionCanopyStorefrontWestPropsGeo(bollardGeo, 'bollard');
  const bAttr = bollardGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  for (let i = 0; i < bAttr.count; i++) {
    assert.ok(
      bAttr.getX(i) >= -graniteHalfExtentX + 0.08 && bAttr.getX(i) <= -7.8,
      `Shifted West bollard X (${bAttr.getX(i)}) must sit cleanly on granite sidewalk`,
    );
  }
  bollardGeo.dispose();

  // 4. Avatar-proportioned South Promenade front bench (2.90m wide at cx = +3.95) clears double doors (X <= +1.533)
  //    and shifted SE planter (+5.84..+7.24), which in turn stays inside the +8.234 granite edge
  const { benchWidthM, southFrontBench, sePlanterShiftDxM } = CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC;
  const frontBenchMinX = southFrontBench.cx - benchWidthM * 0.5;
  const frontBenchMaxX = southFrontBench.cx + benchWidthM * 0.5;
  assert.ok(
    frontBenchMinX >= 1.533 + 0.9,
    `South front bench left edge (${frontBenchMinX}) must stay >= 0.9m clear of double entrance door frame (+1.533)`,
  );
  const sePlanterGeo = makeNonIndexedQuadGeo([
    { x0: 4.441, x1: 5.838, z0: 6.777, z1: 8.174, y: 0.4 },
  ]);
  repositionCanopyStorefrontWestPropsGeo(sePlanterGeo, 'planter_or_foliage');
  const sePAttr = sePlanterGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  let seMinX = Infinity;
  let seMaxX = -Infinity;
  for (let i = 0; i < sePAttr.count; i++) {
    seMinX = Math.min(seMinX, sePAttr.getX(i));
    seMaxX = Math.max(seMaxX, sePAttr.getX(i));
  }
  assert.ok(Math.abs(seMinX - (4.441 + sePlanterShiftDxM)) < 1e-4);
  assert.ok(
    seMinX >= frontBenchMaxX + 0.4,
    `Shifted SE planter left edge (${seMinX}) must clear South front bench right edge (${frontBenchMaxX})`,
  );
  assert.ok(
    seMaxX <= graniteHalfExtentX - 0.9,
    `Shifted SE planter right edge (${seMaxX}) must stay well inside +8.234 yellow tactile line`,
  );
  sePlanterGeo.dispose();

  // 5. East (+X) doorway bollard (originally X[+7.935..+8.183], Z[-0.562..-0.314] blocking the East double doors)
  //    and NE corner bollard (originally X[+7.935..+8.183], Z[-9.205..-8.957]) both sit cleanly on the
  //    North-East granite sidewalk inside the -8.234 North yellow tactile line (Z ∈ [-8.18, -7.92])
  const neBollardsGeo = makeNonIndexedQuadGeo([
    { x0: 7.935, x1: 8.183, z0: -0.562, z1: -0.314, y: 0.6 }, // Relocated East doorway bollard
    { x0: 7.935, x1: 8.183, z0: -9.205, z1: -8.957, y: 0.6 }, // Shifted NE corner bollard
  ]);
  repositionCanopyStorefrontWestPropsGeo(neBollardsGeo, 'bollard');
  const ebAttr = neBollardsGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  for (let i = 0; i < ebAttr.count; i++) {
    const bx = ebAttr.getX(i);
    const bz = ebAttr.getZ(i);
    assert.ok(
      bz >= -graniteHalfExtentX + 0.05 && bz <= -7.9 && bx >= 6.7 && bx <= 8.2,
      `Both NE bollards must sit inside -8.234 North yellow tactile line (got X=${bx}, Z=${bz})`,
    );
  }
  neBollardsGeo.dispose();

  // 6. South bike-rack bollard (originally X[-5.745..-5.497], Z[+7.935..+8.183] blocking the South 3-loop bike rack)
  //    relocates cleanly onto the open West courtyard granite sidewalk inside -8.234, clear of the bike rack,
  //    Gateway Arch pier (Z=+4.68), and West courtyard planter (Z<=+0.07)
  const bikeRackBollardGeo = makeNonIndexedQuadGeo([
    { x0: -5.745, x1: -5.497, z0: 7.935, z1: 8.183, y: 0.6 },
  ]);
  repositionCanopyStorefrontWestPropsGeo(bikeRackBollardGeo, 'bollard');
  const brAttr = bikeRackBollardGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  for (let i = 0; i < brAttr.count; i++) {
    const bx = brAttr.getX(i);
    const bz = brAttr.getZ(i);
    assert.ok(
      bx >= -graniteHalfExtentX + 0.08 && bx <= -7.8 && bz >= 2.7 && bz <= 3.3,
      `Relocated South bike-rack bollard must sit cleanly on West courtyard sidewalk (got X=${bx}, Z=${bz})`,
    );
  }
  bikeRackBollardGeo.dispose();
});

test('glass_corner_3story corner Bronze_Mullion column lifts cleanly to plinth top (Y = 0.3846) to eliminate coplanar Z-fighting while sparing door jambs', async () => {
  const THREE = await import('three');

  // Corner column face at Z = 6.7392 spanning X[6.4512..6.7392], Y[0.1254..4.5318] + doorway jamb at X[-1.8144..-1.6992]
  const pos = new Float32Array([
    // Corner column outer vertical face (2 triangles)
    6.7392, 4.5318, 6.7392,
    6.4512, 4.5318, 6.7392,
    6.7392, 0.1254, 6.7392,
    6.7392, 0.1254, 6.7392,
    6.4512, 4.5318, 6.7392,
    6.4512, 0.1254, 6.7392,
    // Doorway jamb vertical face (must remain grounded at Y = 0.1254)
    -1.6992, 4.5318, 6.5088,
    -1.8144, 4.5318, 6.5088,
    -1.6992, 0.1254, 6.5088,
  ]);
  const uv = new Float32Array([
    4.68, -2.22,
    4.48, -2.22,
    4.68, 0.84,
    4.68, 0.84,
    4.48, -2.22,
    4.48, 0.84,
    -1.18, -2.22,
    -1.26, -2.22,
    -1.18, 0.84,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  fixGlassCornerMullionPlinthZFightingGeo(geo);

  const pAttr = geo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
  const uvAttr = geo.getAttribute('uv') as InstanceType<typeof THREE.BufferAttribute>;

  // Corner column bottom vertices (indices 2, 3, 5) must be raised exactly to GLASS_CORNER_PLINTH_TOP_Y (0.3846)
  for (const idx of [2, 3, 5]) {
    assert.ok(
      Math.abs(pAttr.getY(idx) - GLASS_CORNER_PLINTH_TOP_Y) < 1e-5,
      `Corner column bottom vertex ${idx} must sit at plinth top ${GLASS_CORNER_PLINTH_TOP_Y}, got ${pAttr.getY(idx)}`,
    );
    // Planar UV v at Y = 0.3846 must match 0.66
    assert.ok(
      Math.abs(uvAttr.getY(idx) - 0.66) < 1e-3,
      `Corner column bottom UV v must interpolate cleanly to 0.66, got ${uvAttr.getY(idx)}`,
    );
  }
  // Corner column top vertices (indices 0, 1, 4) stay at 4.5318
  for (const idx of [0, 1, 4]) {
    assert.ok(Math.abs(pAttr.getY(idx) - 4.5318) < 1e-5);
  }
  // Doorway jamb bottom vertex (index 8) stays untouched at 0.1254
  assert.ok(Math.abs(pAttr.getY(8) - 0.1254) < 1e-5);
  geo.dispose();
});



