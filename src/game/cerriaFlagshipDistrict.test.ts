import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAGSHIP_GATEWAY_ARCH_SPEC,
  FLAGSHIP_PAVILIONS_LAYOUT,
  FLAGSHIP_RESERVED_LOT_IDS,
  FLAGSHIP_TREE_PLANTER_PLACEMENTS,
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

  handle.dispose();
  boundBillboardMats.forEach((m) => m.dispose());
});

test('All flagship Solana-style planters stay clear of building doors, bollards, kiosks, Solana perimeter, and outer sidewalks', () => {
  assert.ok(FLAGSHIP_TREE_PLANTER_PLACEMENTS.length >= 6);

  // Exact door exclusion zones (with >= 1.1m pedestrian approach buffer) from GLB geometry audit
  const doorClearanceZones = [
    { name: 'CoinGecko West Front Double Door + Mat', minX: -50.2, maxX: -46.2, minZ: -73.4, maxZ: -67.2 },
    { name: 'CoinGecko South Promenade Double Door', minX: -42.5, maxX: -37.5, minZ: -64.0, maxZ: -60.3 },
    { name: 'CoinGecko East Courtyard Service Door', minX: -33.4, maxX: -30.6, minZ: -69.8, maxZ: -66.0 },
    { name: 'CoinGecko North-West Service Door + Kiosk', minX: -49.0, maxX: -43.2, minZ: -80.2, maxZ: -77.0 },
    { name: 'Solana North Double Entrance + Benches + Built-In Planters', minX: -27.5, maxX: -11.5, minZ: -80.5, maxZ: -76.8 },
    { name: 'Solana South Service Door', minX: -24.8, maxX: -22.2, minZ: -64.2, maxZ: -60.5 },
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

