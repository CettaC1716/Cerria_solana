import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { classifyRoadAt, evaluateRoadNetworkSdf } from './cerriaPlanetCurvature';
import { buildCityNavGrid, isWorldPointStrictlyWalkable } from './cerriaClickToWalkRules';
import {
  BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK,
  BOUTIQUE_INVENTORY_BASE_CERBUCK,
  BOUTIQUE_INVENTORY_SPOT_POOL,
  BOUTIQUE_REPORT_POINT,
  CITIZEN_JOB_CATALOG,
  CITIZEN_JOB_CATEGORIES,
  CITY_RECYCLE_BIN_SPOTS,
  ECO_CLEANUP_REWARD_CERBUCK,
  ECO_CLEANUP_REWARD_XP,
  ECO_CLEANUP_SPAWN_POOL,
  ECO_CLEANUP_TOTAL_TRASH_COUNT,
  EXPRESS_DELIVERY_BASE_CERBUCK,
  EXPRESS_DELIVERY_BONUS_TIP_CERBUCK,
  EXPRESS_DELIVERY_CLOSENESS_BONUS,
  HARBOR_SEAFOOD_BASE_CERBUCK,
  HARBOR_SEAFOOD_DROPOFF_TARGETS,
  HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK,
  HARBOR_SEAFOOD_SPOT_POOL,
  PARK_BOTANIST_REWARD_CERBUCK,
  PARK_BOTANIST_SPOT_POOL,
  PHOTOJOURNALIST_BASE_CERBUCK,
  PHOTOJOURNALIST_LANDMARK_POOL,
  PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK,
  RESIDENCE_INSPECTOR_DISTRICT_ZONES,
  RESIDENCE_INSPECTOR_REWARD_CERBUCK,
  RESIDENCE_INSPECTOR_SPOT_POOL,
  SCOOTER_HUB_RETURN_DOCK,
  SCOOTER_REDISTRIBUTION_BASE_CERBUCK,
  SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK,
  STRAY_SCOOTER_SPOT_POOL,
  buildBimaEcoCleanupCompletionCallProposal,
  buildBotanistTaskMesh,
  buildBoutiqueInventoryMesh,
  buildCitizenJobCompletionCallProposal,
  buildCitizenJobIncomingCallProposal,
  buildEcoTrashItemMesh,
  buildHarborSupplyMesh,
  buildJobDropoffBeaconMesh,
  buildPhotoLandmarkZoneMesh,
  buildResidenceInspectMesh,
  buildStrayScooterMesh,
  collectEcoCleanupTrashSpot,
  collectHarborSupplySpot,
  completeBoutiqueInventorySpot,
  completeParkBotanistSpot,
  completeResidenceInspectorSpot,
  doesCitizenMatchActiveDelivery,
  doesCitizenMatchActiveDeliverySender,
  evaluateBoutiqueInventoryCompletion,
  evaluateEcoCleanupCompletion,
  evaluateExpressDeliveryCompletion,
  evaluateHarborSeafoodCompletion,
  evaluateScooterRedistributionCompletion,
  findNearestRecycleBinSpot,
  formatJobTrackerHudSummary,
  pickupExpressDeliveryOrderFromSender,
  recordHarborFreshFishCatch,
  recordPhotojournalistSnap,
  resolveCitizenJobWaypointTarget,
  retrieveStrayScooterSpot,
  startBoutiqueInventoryRunnerJob,
  startCityPhotojournalistJob,
  startEcoCleanupJob,
  startExpressDeliveryJob,
  startHarborSeafoodSupplyJob,
  startParkBotanistJob,
  startResidenceInspectorJob,
  startScooterRedistributionJob,
  type CitizenJobKind,
  type EcoTrashVisualKind,
} from './cerriaCitizenJobs';
import { getAuditedStaticWorldStructures } from './cerriaCharacterCollisionRules';
import { closeGlowStudioSalonEntryDoor } from './cerriaCentralPlazaGlbOptimizer';
import { buildStaticWorldStructuresList } from './cerriaWorldBuilder';

test('Eco Cleanup job selects 5 distinct trash spots, tracks collection, and computes full & partial recycle rewards', () => {
  const startMs = 1_700_000_000_000;
  let state = startEcoCleanupJob(startMs, 42);
  assert.equal(state.kind, 'eco_cleanup');
  assert.equal(state.spots.length, ECO_CLEANUP_TOTAL_TRASH_COUNT);
  assert.equal(new Set(state.spots.map((s) => s.id)).size, ECO_CLEANUP_TOTAL_TRASH_COUNT);
  assert.equal(state.stage, 'collecting');

  // Cannot complete before picking up at least 1 trash item
  assert.equal(evaluateEcoCleanupCompletion(state).canComplete, false);

  // Pick up first 2 trash spots
  const firstStep = collectEcoCleanupTrashSpot(state, state.spots[0].id);
  assert.equal(firstStep.justCollected, true);
  assert.equal(firstStep.collectedCount, 1);
  assert.equal(firstStep.allCollected, false);
  state = firstStep.nextState as typeof state;

  // Duplicate pickup of same spot is ignored
  const dupStep = collectEcoCleanupTrashSpot(state, state.spots[0].id);
  assert.equal(dupStep.justCollected, false);
  assert.equal(dupStep.collectedCount, 1);

  // Collect remaining spots
  for (let i = 1; i < state.spots.length; i++) {
    const res = collectEcoCleanupTrashSpot(state, state.spots[i].id);
    state = res.nextState as typeof state;
  }
  assert.equal(state.stage, 'ready_to_recycle');
  const fullEval = evaluateEcoCleanupCompletion(state);
  assert.equal(fullEval.canComplete, true);
  assert.equal(fullEval.cerbuckReward, ECO_CLEANUP_REWARD_CERBUCK);
  assert.equal(fullEval.xpReward, ECO_CLEANUP_REWARD_XP);

  const hud = formatJobTrackerHudSummary(state, startMs + 5000);
  assert.equal(hud.active, true);
  assert.equal(hud.kind, 'eco_cleanup');
  assert.equal(hud.callerBadgeName, 'RAKA');
  assert.match(hud.guideText, /Follow the blue path to the nearest green Recycle Bin/i);
  assert.match(hud.headline, /Drop at Recycle Bin/i);

  const nearestBin = findNearestRecycleBinSpot(-6.5, -34.0);
  assert.equal(nearestBin.bin.id, CITY_RECYCLE_BIN_SPOTS[0].id);
  assert.ok(nearestBin.distanceM < 1.0);
});

test('Express Delivery job requires picking up from sender NPC first before delivering to recipient NPC', () => {
  const startMs = 1_700_000_000_000;
  const delivery = startExpressDeliveryJob(startMs, 'citizen_mira');
  assert.equal(delivery.kind, 'express_delivery');
  assert.equal(delivery.stage, 'pickup_from_sender');
  assert.equal(delivery.senderCitizenId, 'citizen_tari');
  assert.equal(delivery.senderNpcId, 'tari');
  assert.equal(delivery.senderName, 'Tari');
  assert.equal(delivery.recipientCitizenId, 'citizen_mira');
  assert.equal(delivery.recipientNpcId, 'mira');
  assert.equal(delivery.recipientName, 'Mira');

  // During pickup_from_sender stage, only sender matches; recipient cannot complete yet
  assert.equal(doesCitizenMatchActiveDeliverySender(delivery, 'citizen_tari'), true);
  assert.equal(doesCitizenMatchActiveDeliverySender(delivery, 'tari'), true);
  assert.equal(doesCitizenMatchActiveDelivery(delivery, 'citizen_mira'), false);
  assert.equal(evaluateExpressDeliveryCompletion(delivery, startMs + 10_000).canComplete, false);

  // Pick up package from sender NPC (Tari)
  const pickupRes = pickupExpressDeliveryOrderFromSender(delivery, startMs + 15_000);
  assert.equal(pickupRes.pickedUp, true);
  assert.equal(pickupRes.senderName, 'Tari');
  assert.match(pickupRes.senderPickupReply, /Mira's order/i);

  const inTransit = pickupRes.nextState;
  assert.equal(inTransit.kind, 'express_delivery');
  if (inTransit.kind === 'express_delivery') {
    assert.equal(inTransit.stage, 'deliver_to_recipient');
  }
  assert.equal(doesCitizenMatchActiveDeliverySender(inTransit, 'citizen_tari'), false);
  assert.equal(doesCitizenMatchActiveDelivery(inTransit, 'citizen_mira'), true);
  assert.equal(doesCitizenMatchActiveDelivery(inTransit, 'mira'), true);
  assert.equal(doesCitizenMatchActiveDelivery(inTransit, 'citizen_bima'), false);

  // On-time delivery awards base + speed tip + closeness
  const fastEval = evaluateExpressDeliveryCompletion(inTransit, startMs + 45_000);
  assert.equal(fastEval.canComplete, true);
  assert.equal(fastEval.isWithinBonusWindow, true);
  assert.equal(
    fastEval.totalCerbuck,
    EXPRESS_DELIVERY_BASE_CERBUCK + EXPRESS_DELIVERY_BONUS_TIP_CERBUCK,
  );
  assert.equal(fastEval.closenessBonus, EXPRESS_DELIVERY_CLOSENESS_BONUS);

  // Late delivery still awards base Cerbuck + closeness
  const lateEval = evaluateExpressDeliveryCompletion(inTransit, startMs + 180_000);
  assert.equal(lateEval.isWithinBonusWindow, false);
  assert.equal(lateEval.totalCerbuck, EXPRESS_DELIVERY_BASE_CERBUCK);
});

test('NPC Job Offer Incoming Call proposals & blue path waypoint resolver target nearest litter, recycle bin, sender NPC, then recipient NPC', () => {
  const startMs = 1_700_000_000_000;
  const ecoProposal = buildCitizenJobIncomingCallProposal('eco_cleanup', startMs, 7);
  assert.equal(ecoProposal.mode, 'offer');
  assert.equal(ecoProposal.callerName, 'Raka');
  assert.equal(ecoProposal.callerCitizenId, 'city_plaza_raka');
  assert.ok(ecoProposal.pendingJobState && ecoProposal.pendingJobState.kind === 'eco_cleanup');
  assert.match(ecoProposal.callMessage, /120 CerBucks/i);
  assert.doesNotMatch(ecoProposal.callMessage, /XP/i);
  assert.match(ecoProposal.acceptedReplyMessage, /thank you so much/i);

  const firstSpot = ecoProposal.pendingJobState.spots[0];
  const waypointWhileCollecting = resolveCitizenJobWaypointTarget(
    ecoProposal.pendingJobState,
    firstSpot.x + 0.2,
    firstSpot.z - 0.1,
  );
  assert.deepEqual(waypointWhileCollecting, { x: firstSpot.x, z: firstSpot.z });

  const bimaCompletionCall = buildBimaEcoCleanupCompletionCallProposal(120);
  assert.equal(bimaCompletionCall.mode, 'completion');
  assert.equal(bimaCompletionCall.callerName, 'Raka');
  assert.equal(bimaCompletionCall.pendingJobState, null);
  assert.match(bimaCompletionCall.callMessage, /spotless again/i);
  assert.match(bimaCompletionCall.callMessage, /120 CerBucks/i);

  const deliveryProposal = buildCitizenJobIncomingCallProposal(
    'express_delivery',
    startMs,
    'citizen_tari',
  );
  assert.equal(deliveryProposal.mode, 'offer');
  assert.equal(deliveryProposal.callerName, 'Tari');
  assert.equal(deliveryProposal.callerCitizenId, 'citizen_tari');
  assert.ok(
    deliveryProposal.pendingJobState &&
      deliveryProposal.pendingJobState.kind === 'express_delivery',
  );
  // Stage 1: guides to Kai (sender) first
  const pickupHud = formatJobTrackerHudSummary(deliveryProposal.pendingJobState, startMs + 1000);
  assert.equal(pickupHud.callerBadgeName, 'TARI');
  assert.match(pickupHud.guideText, /Follow the blue path to Kai/i);

  const senderWaypoint = resolveCitizenJobWaypointTarget(
    deliveryProposal.pendingJobState,
    0,
    0,
    (cid) =>
      cid === 'npc_kai'
        ? { x: 85.8, z: 60.0 }
        : cid === 'citizen_tari'
          ? { x: 18.4, z: 6.2 }
          : null,
  );
  assert.deepEqual(senderWaypoint, { x: 85.8, z: 60.0 });

  // Stage 2: after picking up from Kai, guides to Tari (recipient)
  const afterPickup = pickupExpressDeliveryOrderFromSender(
    deliveryProposal.pendingJobState,
    startMs + 5000,
  ).nextState;
  const deliverHud = formatJobTrackerHudSummary(afterPickup, startMs + 6000);
  assert.match(deliverHud.guideText, /Follow the blue path to Tari/i);

  const recipientWaypoint = resolveCitizenJobWaypointTarget(
    afterPickup,
    0,
    0,
    (cid) =>
      cid === 'npc_kai'
        ? { x: 85.8, z: 60.0 }
        : cid === 'citizen_tari'
          ? { x: 18.4, z: 6.2 }
          : null,
  );
  assert.deepEqual(recipientWaypoint, { x: 18.4, z: 6.2 });
});

test('buildEcoTrashItemMesh constructs multi-part recognizable 3D litter clusters for all 4 trash kinds', () => {
  const kinds: EcoTrashVisualKind[] = ['coffee_cup', 'soda_can', 'cardboard_box', 'trash_bag'];
  for (const kind of kinds) {
    const group = buildEcoTrashItemMesh(kind);
    assert.equal(group.name, `EcoCleanupTrash_${kind}`);
    const beacon = group.getObjectByName('EcoCleanupBeacon');
    assert.ok(beacon, `Expected EcoCleanupBeacon in ${kind}`);
    let meshCount = 0;
    group.traverse((obj) => {
      if ((obj as { isMesh?: boolean }).isMesh) {
        meshCount += 1;
      }
    });
    assert.ok(
      meshCount >= 12,
      `Expected ${kind} litter cluster to have at least 12 distinct 3D mesh parts, got ${meshCount}`,
    );
  }
});

test('all ECO_CLEANUP_SPAWN_POOL spots are outside static building footprints and prop colliders', () => {
  const baseStructures = buildStaticWorldStructuresList({
    blueBase: { hqX: -85, hqZ: 0, baseGroup: { userData: {} } } as unknown as Parameters<
      typeof buildStaticWorldStructuresList
    >[0]['blueBase'],
    redBase: { hqX: 85, hqZ: 0, baseGroup: { userData: {} } } as unknown as Parameters<
      typeof buildStaticWorldStructuresList
    >[0]['redBase'],
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });
  const audited = getAuditedStaticWorldStructures(baseStructures);
  const clearanceM = 0.8;

  for (const spot of ECO_CLEANUP_SPAWN_POOL) {
    for (const box of audited.obbs) {
      const dx = spot.x - box.x;
      const dz = spot.z - box.z;
      const cos = Math.cos(-(box.rotY || 0));
      const sin = Math.sin(-(box.rotY || 0));
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const inside =
        Math.abs(lx) <= box.halfX + clearanceM && Math.abs(lz) <= box.halfZ + clearanceM;
      assert.equal(
        inside,
        false,
        `Eco Cleanup spot ${spot.id} (${spot.x}, ${spot.z}) overlaps collider ${box.id}`,
      );
    }
    for (const cir of audited.circles) {
      const d = Math.hypot(spot.x - cir.x, spot.z - cir.z);
      assert.ok(
        d > cir.radius + clearanceM,
        `Eco Cleanup spot ${spot.id} (${spot.x}, ${spot.z}) overlaps circle collider ${cir.id}`,
      );
    }
  }
});

test('closeGlowStudioSalonEntryDoor rotates open Glow Studio entry door leaf & glass flush into closed frame', () => {
  const root = new THREE.Group();
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        3.185, 0.2, 2.9168,
        3.2421, 0.2, 2.8983,
        3.6115, 2.74, 4.2293,
        3.6685, 2.74, 4.2107,
      ],
      3,
    ),
  );
  const leafMesh = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial());
  leafMesh.name = 'Entry_Door_Leaf_Wood_Boutique_Oak';
  root.add(leafMesh);

  const closedCount = closeGlowStudioSalonEntryDoor(root);
  assert.equal(closedCount, 1);
  assert.ok(leafMesh.geometry.boundingBox);
  const bb = leafMesh.geometry.boundingBox!;
  assert.ok(bb.min.x >= 2.24 && bb.max.x <= 3.66, `Unexpected closed door X bounds: ${bb.min.x}..${bb.max.x}`);
  assert.ok(bb.min.z >= 4.21 && bb.max.z <= 4.31, `Unexpected closed door Z bounds: ${bb.min.z}..${bb.max.z}`);
});

test('CITIZEN_JOB_CATALOG exposes all 9 citizen jobs across Culinary, Courier, City Care, and Creative categories', () => {
  assert.equal(CITIZEN_JOB_CATALOG.length, 9);
  assert.equal(new Set(CITIZEN_JOB_CATALOG.map((j) => j.id)).size, 9);
  const categoryIds = new Set(CITIZEN_JOB_CATALOG.map((j) => j.category));
  assert.deepEqual([...categoryIds].sort(), ['city_care', 'courier', 'creative', 'culinary']);
  assert.equal(CITIZEN_JOB_CATEGORIES.length, 5);
});

test('Harbor Seafood Supply supports pier crate pickup and flexible fishing catch bonus', () => {
  const now = 1_700_000_100_000;
  let state = startHarborSeafoodSupplyJob(now, 11);
  assert.equal(state.kind, 'harbor_seafood_supply');
  assert.equal(state.spots.length, 3);
  assert.equal(state.stage, 'gathering');

  // Collect 1 pier crate + catch 2 fresh fish
  const r1 = collectHarborSupplySpot(state, state.spots[0].id);
  assert.equal(r1.justCollected, true);
  assert.equal(r1.allCollected, false);
  state = r1.nextState as typeof state;

  const f1 = recordHarborFreshFishCatch(state);
  assert.equal(f1.counted, true);
  assert.equal(f1.allCollected, false);
  state = f1.nextState as typeof state;

  const f2 = recordHarborFreshFishCatch(state);
  assert.equal(f2.counted, true);
  assert.equal(f2.allCollected, true);
  state = f2.nextState as typeof state;
  assert.equal(state.stage, 'delivering');
  assert.equal(state.freshCatchCount, 2);

  const evalRes = evaluateHarborSeafoodCompletion(state);
  assert.equal(evalRes.canComplete, true);
  assert.equal(evalRes.freshCatchBonusCerbuck, 2 * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK);
  assert.equal(
    evalRes.totalCerbuck,
    HARBOR_SEAFOOD_BASE_CERBUCK + 2 * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK,
  );

  const wp = resolveCitizenJobWaypointTarget(state, 0, 0);
  assert.deepEqual(wp, { x: state.dropoffTarget.x, z: state.dropoffTarget.z });
});

test('City Photojournalist captures landmarks anytime and awards Golden Shot Bonus for matching lighting', () => {
  const now = 1_700_000_200_000;
  let state = startCityPhotojournalistJob(now, 3); // requestedTimeWindow = 'sunset' or deterministic
  assert.equal(state.landmarks.length, 3);

  const matchPreset =
    state.requestedTimeWindow === 'sunset'
      ? 'dusk'
      : state.requestedTimeWindow === 'night'
        ? 'night'
        : 'day';
  const nonMatchPreset = state.requestedTimeWindow === 'night' ? 'day' : 'night';

  // Out of range snap does nothing
  const miss = recordPhotojournalistSnap(state, 999, 999, matchPreset);
  assert.equal(miss.capturedLandmark, null);

  // Snap 1 in matching lighting (+20 CB)
  const l0 = state.landmarks[0];
  const s0 = recordPhotojournalistSnap(state, l0.x + 1, l0.z - 1, matchPreset);
  assert.equal(s0.capturedLandmark?.id, l0.id);
  assert.equal(s0.earnedTimeBonus, true);
  assert.equal(s0.allCaptured, false);
  state = s0.nextState as typeof state;

  // Snap 2 in non-matching lighting (still counts, 0 bonus)
  const l1 = state.landmarks[1];
  const s1 = recordPhotojournalistSnap(state, l1.x, l1.z, nonMatchPreset);
  assert.equal(s1.capturedLandmark?.id, l1.id);
  assert.equal(s1.earnedTimeBonus, false);
  state = s1.nextState as typeof state;

  // Snap 3 in matching lighting -> completes job with +40 CB bonus
  const l2 = state.landmarks[2];
  const s2 = recordPhotojournalistSnap(state, l2.x, l2.z, matchPreset);
  assert.equal(s2.allCaptured, true);
  assert.equal(s2.timeBonusCerbuck, 2 * PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK);
  assert.equal(
    s2.totalCerbuck,
    PHOTOJOURNALIST_BASE_CERBUCK + 2 * PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK,
  );
});

test('Park Botanist, Scooter Redistribution, Boutique Inventory Runner, and Residence Inspector complete cleanly with bonuses', () => {
  const now = 1_700_000_300_000;

  // 1. Park Botanist
  let bot = startParkBotanistJob(now, 5);
  assert.equal(bot.spots.length, 4);
  let botFinalReward = 0;
  for (const spot of bot.spots) {
    const res = completeParkBotanistSpot(bot, spot.id);
    assert.equal(res.justCompleted, true);
    bot = res.nextState as typeof bot;
    if (res.allCompleted) botFinalReward = res.cerbuckReward;
  }
  assert.equal(botFinalReward, PARK_BOTANIST_REWARD_CERBUCK);

  // 2. Scooter Fleet Redistribution
  let scooter = startScooterRedistributionJob(now, 9);
  assert.equal(scooter.spots.length, 3);
  for (const spot of scooter.spots) {
    const res = retrieveStrayScooterSpot(scooter, spot.id);
    assert.equal(res.justRetrieved, true);
    scooter = res.nextState as typeof scooter;
  }
  assert.equal(scooter.stage, 'returning_to_hub');
  assert.deepEqual(resolveCitizenJobWaypointTarget(scooter, 0, 0), {
    x: SCOOTER_HUB_RETURN_DOCK.x,
    z: SCOOTER_HUB_RETURN_DOCK.z,
  });
  const swiftScooter = evaluateScooterRedistributionCompletion(scooter, now + 30_000);
  assert.equal(swiftScooter.canComplete, true);
  assert.equal(
    swiftScooter.totalCerbuck,
    SCOOTER_REDISTRIBUTION_BASE_CERBUCK + SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK,
  );
  const lateScooter = evaluateScooterRedistributionCompletion(scooter, now + 500_000);
  assert.equal(lateScooter.totalCerbuck, SCOOTER_REDISTRIBUTION_BASE_CERBUCK);

  // 3. Boutique & Cafe Inventory Runner
  let bout = startBoutiqueInventoryRunnerJob(now, 13);
  assert.equal(bout.spots.length, 4);
  assert.equal(bout.spots.filter((s) => s.taskKind === 'collect_stock').length, 2);
  assert.equal(bout.spots.filter((s) => s.taskKind === 'inspect_display').length, 2);
  for (const spot of bout.spots) {
    const res = completeBoutiqueInventorySpot(bout, spot.id);
    assert.equal(res.justCompleted, true);
    bout = res.nextState as typeof bout;
  }
  assert.equal(bout.stage, 'report_to_boutique');
  assert.deepEqual(resolveCitizenJobWaypointTarget(bout, 0, 0), {
    x: BOUTIQUE_REPORT_POINT.x,
    z: BOUTIQUE_REPORT_POINT.z,
  });
  const fastBout = evaluateBoutiqueInventoryCompletion(bout, now + 20_000);
  assert.equal(
    fastBout.totalCerbuck,
    BOUTIQUE_INVENTORY_BASE_CERBUCK + BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK,
  );

  // 4. City Inspector (localized single-district shift on permanent building meters or plot kiosks)
  for (const zoneMeta of RESIDENCE_INSPECTOR_DISTRICT_ZONES) {
    const zJob = startResidenceInspectorJob(now, zoneMeta.zoneId);
    assert.equal(zJob.spots.length, 4);
    assert.equal(zJob.districtZone, zoneMeta.zoneId);
    assert.equal(zJob.districtLabel, zoneMeta.districtLabel);
    assert.equal(zJob.employerName, zoneMeta.employerName);
    assert.equal(
      new Set(zJob.spots.map((s) => s.districtZone)).size,
      1,
      `All 4 City Inspector spots for ${zoneMeta.zoneId} must stay within that single district`,
    );
  }
  let resJob = startResidenceInspectorJob(now, 'central_plaza');
  assert.equal(resJob.spots.length, 4);
  assert.equal(resJob.employerName, 'Nadia');
  assert.equal(resJob.spots.filter((s) => s.districtLabel === 'Central Plaza').length, 4);
  let resFinalReward = 0;
  for (const spot of resJob.spots) {
    const res = completeResidenceInspectorSpot(resJob, spot.id);
    assert.equal(res.justCompleted, true);
    resJob = res.nextState as typeof resJob;
    if (res.allCompleted) resFinalReward = res.cerbuckReward;
  }
  assert.equal(resFinalReward, RESIDENCE_INSPECTOR_REWARD_CERBUCK);
});

test('All 8 field citizen jobs produce valid offer calls, completion calls, HUD summaries, and multi-part 3D props', () => {
  const now = 1_700_000_400_000;
  const allKinds: CitizenJobKind[] = [
    'eco_cleanup',
    'express_delivery',
    'harbor_seafood_supply',
    'city_photojournalist',
    'park_botanist',
    'scooter_redistribution',
    'boutique_inventory_runner',
    'residence_inspector',
  ];
  for (const kind of allKinds) {
    const offer = buildCitizenJobIncomingCallProposal(kind, now, 7);
    assert.equal(offer.mode, 'offer');
    assert.ok(offer.jobShortLabel.length > 0);
    assert.ok(offer.playerAcceptReply.length > 0);
    assert.ok(offer.pendingJobState && offer.pendingJobState.kind === kind);

    const hud = formatJobTrackerHudSummary(offer.pendingJobState, now + 1000);
    assert.equal(hud.active, true);
    assert.equal(hud.kind, kind);
    assert.ok(hud.guideText.length > 10);

    const completion = buildCitizenJobCompletionCallProposal(kind, 150, 'with bonus');
    assert.equal(completion.mode, 'completion');
    assert.match(completion.callMessage, /150 CerBucks/i);
  }

  // Verify composite 3D prop builders
  const propGroups = [
    buildHarborSupplyMesh('seafood_crate'),
    buildHarborSupplyMesh('coconut_basket'),
    buildHarborSupplyMesh('ice_cooler'),
    buildPhotoLandmarkZoneMesh(),
    buildBotanistTaskMesh('water_hydrangea'),
    buildBotanistTaskMesh('clear_dry_leaves'),
    buildBotanistTaskMesh('check_park_lamp'),
    buildStrayScooterMesh(),
    buildBoutiqueInventoryMesh('collect_stock'),
    buildBoutiqueInventoryMesh('inspect_display'),
    buildResidenceInspectMesh('check_mailbox'),
    buildResidenceInspectMesh('read_utility_meter'),
    buildResidenceInspectMesh('tidy_front_garden'),
  ];
  for (const grp of propGroups) {
    assert.ok(grp.getObjectByName('CitizenJobBeacon'), `Missing CitizenJobBeacon in ${grp.name}`);
    let meshes = 0;
    grp.traverse((o) => {
      if ((o as { isMesh?: boolean }).isMesh) meshes += 1;
    });
    assert.ok(meshes >= 6, `Expected >= 6 meshes in ${grp.name}, got ${meshes}`);
  }
  const strayScooterGrp = buildStrayScooterMesh();
  const pushScooterRoot = strayScooterGrp.getObjectByName('ModernUrbanPushKickScooter3D');
  assert.ok(pushScooterRoot, 'Expected ModernUrbanPushKickScooter3D inside buildStrayScooterMesh');
  assert.equal(pushScooterRoot.scale.x, 2.0);
  assert.equal(SCOOTER_HUB_RETURN_DOCK.x, -100.4);
  assert.equal(SCOOTER_HUB_RETURN_DOCK.z, -12.8);

  const dropBeacon = buildJobDropoffBeaconMesh(0x06b6d4);
  assert.ok(dropBeacon.getObjectByName('DropoffDiamond'));
});

test('all 6 new citizen job spawn pools and drop-off points are outside static world colliders', () => {
  const baseStructures = buildStaticWorldStructuresList({
    blueBase: { hqX: -85, hqZ: 0, baseGroup: { userData: {} } } as unknown as Parameters<
      typeof buildStaticWorldStructuresList
    >[0]['blueBase'],
    redBase: { hqX: 85, hqZ: 0, baseGroup: { userData: {} } } as unknown as Parameters<
      typeof buildStaticWorldStructuresList
    >[0]['redBase'],
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });
  const audited = getAuditedStaticWorldStructures(baseStructures);
  const clearanceM = 0.75;

  const allPoints: Array<{ id: string; x: number; z: number }> = [
    ...HARBOR_SEAFOOD_SPOT_POOL,
    ...HARBOR_SEAFOOD_DROPOFF_TARGETS,
    ...PHOTOJOURNALIST_LANDMARK_POOL,
    ...PARK_BOTANIST_SPOT_POOL,
    ...STRAY_SCOOTER_SPOT_POOL,
    { id: 'scooter_hub_dock', x: SCOOTER_HUB_RETURN_DOCK.x, z: SCOOTER_HUB_RETURN_DOCK.z },
    ...BOUTIQUE_INVENTORY_SPOT_POOL,
    { id: 'boutique_report_point', x: BOUTIQUE_REPORT_POINT.x, z: BOUTIQUE_REPORT_POINT.z },
    ...RESIDENCE_INSPECTOR_SPOT_POOL,
  ];

  for (const spot of allPoints) {
    for (const box of audited.obbs) {
      const dx = spot.x - box.x;
      const dz = spot.z - box.z;
      const cos = Math.cos(-(box.rotY || 0));
      const sin = Math.sin(-(box.rotY || 0));
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const inside =
        Math.abs(lx) <= box.halfX + clearanceM && Math.abs(lz) <= box.halfZ + clearanceM;
      assert.equal(
        inside,
        false,
        `Job spot ${spot.id} (${spot.x}, ${spot.z}) overlaps OBB collider ${box.id}`,
      );
    }
    for (const cir of audited.circles) {
      const d = Math.hypot(spot.x - cir.x, spot.z - cir.z);
      assert.ok(
        d > cir.radius + clearanceM,
        `Job spot ${spot.id} (${spot.x}, ${spot.z}) overlaps circle collider ${cir.id} (dist=${d.toFixed(2)}, r=${cir.radius})`,
      );
    }
  }
});

test('all citizen job spawn spots and drop-off points are strictly off active roads, clear of tram tracks, and walkable', () => {
  const footNav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });

  const allJobPoints: Array<{ pool: string; id: string; x: number; z: number }> = [
    ...ECO_CLEANUP_SPAWN_POOL.map((s) => ({ pool: 'ECO_CLEANUP', id: s.id, x: s.x, z: s.z })),
    ...HARBOR_SEAFOOD_SPOT_POOL.map((s) => ({ pool: 'HARBOR_SEAFOOD', id: s.id, x: s.x, z: s.z })),
    ...HARBOR_SEAFOOD_DROPOFF_TARGETS.map((s) => ({
      pool: 'HARBOR_DROPOFF',
      id: s.id,
      x: s.x,
      z: s.z,
    })),
    ...PHOTOJOURNALIST_LANDMARK_POOL.map((s) => ({
      pool: 'PHOTO_LANDMARK',
      id: s.id,
      x: s.x,
      z: s.z,
    })),
    ...PARK_BOTANIST_SPOT_POOL.map((s) => ({ pool: 'PARK_BOTANIST', id: s.id, x: s.x, z: s.z })),
    ...STRAY_SCOOTER_SPOT_POOL.map((s) => ({ pool: 'STRAY_SCOOTER', id: s.id, x: s.x, z: s.z })),
    {
      pool: 'SCOOTER_HUB_DOCK',
      id: 'scooter_hub_dock',
      x: SCOOTER_HUB_RETURN_DOCK.x,
      z: SCOOTER_HUB_RETURN_DOCK.z,
    },
    ...BOUTIQUE_INVENTORY_SPOT_POOL.map((s) => ({
      pool: 'BOUTIQUE_INV',
      id: s.id,
      x: s.x,
      z: s.z,
    })),
    {
      pool: 'BOUTIQUE_REPORT',
      id: 'boutique_report_point',
      x: BOUTIQUE_REPORT_POINT.x,
      z: BOUTIQUE_REPORT_POINT.z,
    },
    ...RESIDENCE_INSPECTOR_SPOT_POOL.map((s) => ({
      pool: 'RESIDENCE_INSPECT',
      id: s.id,
      x: s.x,
      z: s.z,
    })),
  ];

  for (const pt of allJobPoints) {
    const roadSdf = evaluateRoadNetworkSdf(pt.x, pt.z);
    assert.ok(
      roadSdf >= 1.5,
      `${pt.pool}:${pt.id} (${pt.x}, ${pt.z}) is on or too close to active road asphalt (roadSdf=${roadSdf.toFixed(2)}m < 1.5m)`,
    );

    const roadCls = classifyRoadAt(pt.x, pt.z);
    assert.ok(
      roadCls.tramCenterlineDistM >= roadCls.tramHalfWidthM + 2.5,
      `${pt.pool}:${pt.id} (${pt.x}, ${pt.z}) is inside or too close to the active Tram Track (tramDist=${roadCls.tramCenterlineDistM.toFixed(2)}m, halfWidth=${roadCls.tramHalfWidthM.toFixed(2)}m)`,
    );

    assert.equal(
      isWorldPointStrictlyWalkable(footNav, pt.x, pt.z),
      true,
      `${pt.pool}:${pt.id} (${pt.x}, ${pt.z}) is not strictly walkable on the city foot nav grid`,
    );
  }

  // City Inspector spots: permanent building districts mount flush on building walls (wallOffsetM >= 0.8),
  // while North/South Residence plot kiosk checks sit on the outer residential sidewalks (|z| >= 58).
  for (const resSpot of RESIDENCE_INSPECTOR_SPOT_POOL) {
    assert.ok(
      resSpot.wallOffsetM >= 0.65,
      `City Inspector spot ${resSpot.id} must have wallOffsetM >= 0.65 to mount flush against its building wall or plot kiosk`,
    );
    if (resSpot.districtZone === 'north_residence') {
      assert.ok(
        resSpot.z <= -58,
        `North Residence spot ${resSpot.id} must be on North Residence outer sidewalk (z <= -58), got z=${resSpot.z}`,
      );
    } else if (resSpot.districtZone === 'south_residence') {
      assert.ok(
        resSpot.z >= 58,
        `South Residence spot ${resSpot.id} must be on South Residence outer sidewalk (z >= 58), got z=${resSpot.z}`,
      );
    } else {
      assert.ok(
        resSpot.wallOffsetM >= 0.8,
        `Permanent building spot ${resSpot.id} must mount against building facade (wallOffsetM >= 0.8)`,
      );
    }
  }
});



