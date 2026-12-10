import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NAMED_NPC_IDS,
  createEmptyNpcClosenessStore,
  type NpcClosenessStore,
} from './npcClosenessEngine';
import {
  QA_CLOSENESS_PRESETS,
  QA_JOB_MINIGAME_LABELS,
  advanceQaCitizenJobOneStep,
  applyQaClosenessPreset,
  applyQaDailyMissionMutation,
  applyQaShopBillboardPreset,
  applyQaShopLotStateMutation,
  applyQaShopPlaceBuilding,
  buildQaNpcClosenessDiagnostic,
  buildQaPreviewMinigameSession,
  cloneDailyMissionsState,
  cloneLotRentalStore,
  cloneNpcClosenessStore,
  computeQaLotTeleportPose,
  createInitialQaDirectorState,
  evaluateQaShopLotDiagnostic,
  generateQaBillboardTestDataUrl,
  isQaDirectorAvailable,
  resolveQaEffectiveIds,
  resolveQaNextJobObjectiveTarget,
  simulateQaAbsenceDecay,
} from './qaDirectorMode';
import {
  CITY_RENTAL_LOTS,
  SHOP_BUILDING_FORM_IDS,
} from './cerriaCityRentalLotsRules';
import { createEmptyLotRentalStore } from './shopRentalEngine';
import {
  AMBIENT_NPC_CAPSULE_RADIUS,
  computeLocalPedestrianAvoidance2D,
} from './cerriaCharacterCollisionRules';
import {
  CITY_AMBIENT_NPC_PRESETS,
  stepCityAmbientNpcSchedule,
  type CityAmbientNpcPreset,
} from './cerriaRules';
import {
  startBoutiqueInventoryRunnerJob,
  startCityPhotojournalistJob,
  startEcoCleanupJob,
  startExpressDeliveryJob,
  startHarborSeafoodSupplyJob,
  startParkBotanistJob,
  startResidenceInspectorJob,
  startScooterRedistributionJob,
} from './cerriaCitizenJobs';
import {
  CITY_MILESTONE_MISSIONS,
  REPEATABLE_DAILY_MISSIONS,
  createInitialDailyMissionsState,
  summarizeDailyMissions,
} from './cerriaDailyMissions';

test('QA Director availability flag respects explicit override and initial state matches dev gate', () => {
  assert.equal(isQaDirectorAvailable(true), true);
  assert.equal(isQaDirectorAvailable(false), false);

  const devState = createInitialQaDirectorState(true);
  assert.equal(devState.enabled, true);
  assert.equal(devState.drawerOpen, false);
  assert.equal(devState.previewApparelAndPoses, true);
  assert.equal(devState.previewVehicles, true);
  assert.equal(devState.previewMerchantAndShops, true);
  assert.equal(devState.previewCafeGifts, true);
  assert.equal(devState.qaBonusCerbuck, 0);
  assert.equal(devState.freeBuyAndLotSim, true);
  assert.equal(devState.previewAllShopBuildings, false);
  assert.equal(devState.debugShopBounds3D, false);

  const prodState = createInitialQaDirectorState(false);
  assert.equal(prodState.enabled, false);
  assert.equal(prodState.previewApparelAndPoses, false);
  assert.equal(prodState.previewVehicles, false);
  assert.equal(prodState.previewMerchantAndShops, false);
  assert.equal(prodState.previewCafeGifts, false);
  assert.equal(prodState.freeBuyAndLotSim, false);
  assert.equal(prodState.previewAllShopBuildings, false);
  assert.equal(prodState.debugShopBounds3D, false);
});

test('resolveQaEffectiveIds is strictly non-destructive and cleanly toggles virtual unlocks', () => {
  const realOwned = ['item_a', 'item_b'];
  const allCatalog = ['item_b', 'item_c', 'item_d'];

  const whenOff = resolveQaEffectiveIds(realOwned, allCatalog, false);
  assert.deepEqual(whenOff, ['item_a', 'item_b']);
  assert.notEqual(whenOff, realOwned);

  const whenOn = resolveQaEffectiveIds(realOwned, allCatalog, true);
  assert.deepEqual(whenOn, ['item_a', 'item_b', 'item_c', 'item_d']);

  // Original real owned list must never be mutated
  assert.deepEqual(realOwned, ['item_a', 'item_b']);
});

test('applyQaClosenessPreset & cloneNpcClosenessStore preserve real save snapshots and unlock tiers', () => {
  const realStore: NpcClosenessStore = createEmptyNpcClosenessStore();
  realStore.records.mira.score = 12;
  realStore.records.mira.peakScore = 12;
  realStore.records.mira.lastGiftDateKey = '2026-04-01';
  realStore.records.mira.lastActivityDateByKind.walk_together = '2026-04-01';

  const snapshot = cloneNpcClosenessStore(realStore);
  const jumped = applyQaClosenessPreset(realStore, 'mira', 92, {
    nowMs: 1_700_000_000_000,
    clearDailyLocks: true,
  });

  // Real store & snapshot untouched
  assert.equal(realStore.records.mira.score, 12);
  assert.equal(snapshot.records.mira.score, 12);
  assert.equal(snapshot.records.mira.lastGiftDateKey, '2026-04-01');

  // Jumped store reflects trusted tier & cleared daily locks
  const diag = buildQaNpcClosenessDiagnostic(jumped, 'mira', 1_700_000_000_000);
  assert.equal(diag.score, 92);
  assert.equal(diag.band, 'trusted');
  assert.equal(diag.lastGiftDateKey, null);
  assert.deepEqual(diag.unlocks, [
    'long_conversation',
    'pair_pose',
    'walk_together',
    'ride_together',
  ]);

  // All presets map to their declared closeness band
  for (const preset of QA_CLOSENESS_PRESETS) {
    const presetStore = applyQaClosenessPreset(realStore, 'hana', preset.score, {
      nowMs: 1_700_000_000_000,
    });
    const presetDiag = buildQaNpcClosenessDiagnostic(presetStore, 'hana', 1_700_000_000_000);
    assert.equal(presetDiag.band, preset.id);
  }

  // Batch jump ('all') applies to all 7 named NPCs
  const allFriendly = applyQaClosenessPreset(realStore, 'all', 48, {
    nowMs: 1_700_000_000_000,
  });
  for (const npcId of NAMED_NPC_IDS) {
    assert.equal(buildQaNpcClosenessDiagnostic(allFriendly, npcId, 1_700_000_000_000).band, 'friendly');
  }
});

test('simulateQaAbsenceDecay verifies 3-day grace window, -1pt/day decay, and safe floor of 10', () => {
  const nowMs = 1_700_000_000_000;
  const base = applyQaClosenessPreset(createEmptyNpcClosenessStore(), 'kai', 50, { nowMs });

  const after3d = simulateQaAbsenceDecay(base, 'kai', 3, nowMs);
  assert.equal(buildQaNpcClosenessDiagnostic(after3d, 'kai', nowMs).score, 50);

  const after4d = simulateQaAbsenceDecay(base, 'kai', 4, nowMs);
  assert.equal(buildQaNpcClosenessDiagnostic(after4d, 'kai', nowMs).score, 49);

  const after10d = simulateQaAbsenceDecay(base, 'kai', 10, nowMs);
  assert.equal(buildQaNpcClosenessDiagnostic(after10d, 'kai', nowMs).score, 43);

  const after90d = simulateQaAbsenceDecay(base, 'kai', 90, nowMs);
  assert.equal(buildQaNpcClosenessDiagnostic(after90d, 'kai', nowMs).score, 10);
});

test('reciprocal keep-right pedestrian avoidance steers oncoming NPCs cleanly past each other', () => {
  const emptyAudited = { obbs: [], circles: [], benchAndSeatObbs: [] };
  const resA = computeLocalPedestrianAvoidance2D({
    selfId: 'npc_a',
    x: -85,
    z: 0,
    dirX: 1,
    dirZ: 0,
    radius: AMBIENT_NPC_CAPSULE_RADIUS,
    distToSteerTarget: 10,
    distToFinal: 10,
    isFinalGoal: false,
    dt: 0.05,
    audited: emptyAudited,
    stayOffNonCrosswalkRoads: false,
    characterCapsules: [
      {
        id: 'npc_b',
        x: -83.6,
        z: 0.02,
        vx: -1.4,
        vz: 0,
        radius: AMBIENT_NPC_CAPSULE_RADIUS,
        groundY: 2.5,
      },
    ],
    selfGroundY: 2.5,
  });

  const resB = computeLocalPedestrianAvoidance2D({
    selfId: 'npc_b',
    x: -83.6,
    z: 0.02,
    dirX: -1,
    dirZ: 0,
    radius: AMBIENT_NPC_CAPSULE_RADIUS,
    distToSteerTarget: 10,
    distToFinal: 10,
    isFinalGoal: false,
    dt: 0.05,
    audited: emptyAudited,
    stayOffNonCrosswalkRoads: false,
    characterCapsules: [
      {
        id: 'npc_a',
        x: -85,
        z: 0,
        vx: 1.4,
        vz: 0,
        radius: AMBIENT_NPC_CAPSULE_RADIUS,
        groundY: 2.5,
      },
    ],
    selfGroundY: 2.5,
  });

  assert.equal(resA.blocked, true);
  assert.equal(resB.blocked, true);
  // Keep-right rule: A heading +X steers +Z (dirZ > 0); B heading -X steers -Z (dirZ < 0)
  assert.ok(resA.dirZ > 0.05, `Expected A to steer right (+Z), got dirZ=${resA.dirZ}`);
  assert.ok(resB.dirZ < -0.05, `Expected B to steer right (-Z), got dirZ=${resB.dirZ}`);
});

test('stepCityAmbientNpcSchedule escalates past blocked waypoint after repeated stuck replans', () => {
  const preset: CityAmbientNpcPreset = {
    ...CITY_AMBIENT_NPC_PRESETS[0],
    id: 'test_npc_escalation',
    speedMps: 1.4,
    waypoints: [
      { x: -85, z: 0, durationSec: 0, activity: 'walk_patrol', label: 'Walking' },
      { x: -75, z: 0, durationSec: 0, activity: 'walk_patrol', label: 'Walking' },
      { x: -75, z: 10, durationSec: 0, activity: 'walk_patrol', label: 'Walking' },
    ],
  };

  // Already stuck with 2 consecutive stuck replans -> third stuck event escalates to next waypoint (index 2)
  const stepped = stepCityAmbientNpcSchedule({
    preset,
    x: -84.8,
    z: 0.1,
    yaw: 0,
    waypointIdx: 1,
    pauseTimer: 0,
    stuckTimer: 1.15,
    lastProgressX: -84.8,
    lastProgressZ: 0.1,
    consecutiveStuckReplans: 2,
    dt: 0.1,
    elapsedSec: 12.0,
    navGrid: {
      cols: 16,
      rows: 16,
      cellSize: 2,
      minX: -100,
      maxX: -68,
      minZ: -16,
      maxZ: 16,
      blocked: new Uint8Array(16 * 16),
    },
    navPath: [
      { x: -84.8, z: 0.1 },
      { x: -75, z: 0 },
    ],
    navWaypointIndex: 1,
    navPathGoalKey: '1:-75.0,0.0',
  });

  assert.equal(stepped.waypointIdx, 2);
  assert.equal(stepped.consecutiveStuckReplans, 0);
  assert.ok(stepped.pauseTimer >= 0.5);
});

test('stepCityAmbientNpcSchedule steps forward off bench on stand-up and avoids snapping through backrest from behind', () => {
  const seatPreset: CityAmbientNpcPreset = {
    ...CITY_AMBIENT_NPC_PRESETS[0],
    id: 'test_npc_bench_clearance',
    speedMps: 1.4,
    waypoints: [
      { x: -46.6, z: -2.0, yaw: 0.0, durationSec: 10, activity: 'sit_relax', label: 'Park Bench' },
      { x: -55.0, z: -2.0, durationSec: 5, activity: 'walk_patrol', label: 'Behind Bench Walk' },
    ],
  };

  // 1. Standing up when pauseTimer expires: steps +1.18m forward along yaw=0 (+X)
  //    so on the next walking frame the NPC is already clear of the bench collider.
  const stoodUp = stepCityAmbientNpcSchedule({
    preset: seatPreset,
    x: -46.6,
    z: -2.0,
    yaw: 0.0,
    waypointIdx: 1,
    pauseTimer: 0.05,
    dt: 0.1,
    elapsedSec: 20.0,
  });
  assert.equal(stoodUp.pauseTimer, 0);
  assert.ok(stoodUp.x > -45.5, `Expected stand-up x > -45.5 (in front of bench), got ${stoodUp.x}`);
  assert.ok(Math.abs(stoodUp.z - -2.0) < 0.01);

  const walkOff = stepCityAmbientNpcSchedule({
    preset: seatPreset,
    x: stoodUp.x,
    z: stoodUp.z,
    yaw: stoodUp.yaw,
    waypointIdx: stoodUp.waypointIdx,
    pauseTimer: stoodUp.pauseTimer,
    dt: 0.1,
    elapsedSec: 20.1,
  });
  assert.equal(walkOff.isSitting, false);
  assert.equal(walkOff.isMoving, true);

  // 2. Approaching the bench from 1.6m BEHIND the backrest (-X side while seat faces +X):
  //    must NOT snap into sitting through the backrest.
  const behindApproach = stepCityAmbientNpcSchedule({
    preset: seatPreset,
    x: -48.2,
    z: -2.0,
    yaw: 0.0,
    waypointIdx: 0,
    pauseTimer: 0,
    dt: 0.1,
    elapsedSec: 25.0,
  });
  assert.equal(behindApproach.isSitting, false);
});

test('Shop Building QA diagnostics verify all 16 lots x 3 building forms fit strictly within standards', () => {
  const emptyStore = createEmptyLotRentalStore();
  assert.equal(CITY_RENTAL_LOTS.length, 16);

  for (const lot of CITY_RENTAL_LOTS) {
    const pose = computeQaLotTeleportPose(lot.slotId);
    assert.ok(pose, `Expected valid teleport pose for ${lot.slotId}`);
    // Player stands strictly outside the 20x20m lot on the center of the 4.8m front city sidewalk facing the lot center
    const dx = lot.x - pose.x;
    const dz = lot.z - pose.z;
    const dist = Math.hypot(dx, dz);
    assert.ok(dist > 11.0 && dist < 14.0, `Expected sidewalk stand distance ~12.4m, got ${dist}`);
    // Forward vector (+cos(yaw), -sin(yaw)) must align with vector toward lot center
    const dot = Math.cos(pose.yaw) * (dx / dist) + -Math.sin(pose.yaw) * (dz / dist);
    assert.ok(dot > 0.99, `Expected teleport yaw to face lot center, dot=${dot}`);

    for (const formId of SHOP_BUILDING_FORM_IDS) {
      const diag = evaluateQaShopLotDiagnostic(emptyStore, lot.slotId, formId);
      assert.ok(diag);
      assert.equal(diag.allChecksPass, true, `Expected PASS for ${lot.slotId} + ${formId}`);
      assert.equal(diag.bounds.fitsStrictlyInsideLot, true);
    }
  }
});

test('Shop Building QA placement, lease lifecycle simulation, and billboard UV presets are non-destructive', () => {
  const nowMs = 1_750_000_000_000;
  const realStore = createEmptyLotRentalStore();
  const snapshot = cloneLotRentalStore(realStore);

  // Instant placement auto-rents in QA memory without touching realStore
  const placed = applyQaShopPlaceBuilding({
    store: realStore,
    lotId: 'lot-n-01',
    accountId: '4NUaCQCzAERHmzkJacanV7wE7Fr9zRuaCBpvaXZ1gpuH',
    formId: 'brick_rooftop_deck',
    nowMs,
  });
  assert.equal(Object.keys(realStore.rentalsByLotId).length, 0);
  assert.equal(Object.keys(snapshot.rentalsByLotId).length, 0);
  assert.equal(placed.rentalsByLotId['lot-n-01']?.placedBuildingFormId, 'brick_rooftop_deck');

  // Lease lifecycle presets map to exact lifecycle states
  const graceStore = applyQaShopLotStateMutation({
    store: placed,
    lotId: 'lot-n-01',
    accountId: '4NUaCQCzAERHmzkJacanV7wE7Fr9zRuaCBpvaXZ1gpuH',
    preset: 'grace_3d',
    nowMs,
  });
  assert.equal(
    evaluateQaShopLotDiagnostic(graceStore, 'lot-n-01', null, nowMs)?.lifecycleStatus,
    'grace',
  );

  const expiredStore = applyQaShopLotStateMutation({
    store: placed,
    lotId: 'lot-n-01',
    accountId: '4NUaCQCzAERHmzkJacanV7wE7Fr9zRuaCBpvaXZ1gpuH',
    preset: 'expired_freeing',
    nowMs,
  });
  assert.equal(
    evaluateQaShopLotDiagnostic(expiredStore, 'lot-n-01', null, nowMs)?.lifecycleStatus,
    'freeing',
  );

  // Billboard presets generate valid SVG data URLs and auto-mount a building on empty lots
  assert.equal(generateQaBillboardTestDataUrl('blank', 'N-01'), null);
  const uvUrl = generateQaBillboardTestDataUrl('uv_grid', 'N-01');
  assert.ok(uvUrl?.startsWith('data:image/svg+xml;charset=utf-8,'));

  const withBillboard = applyQaShopBillboardPreset({
    store: realStore,
    lotId: 'lot-s-04',
    accountId: '4NUaCQCzAERHmzkJacanV7wE7Fr9zRuaCBpvaXZ1gpuH',
    preset: 'neon_night',
    nowMs,
  });
  assert.ok(withBillboard.rentalsByLotId['lot-s-04']?.placedBuildingFormId);
  assert.ok(
    withBillboard.rentalsByLotId['lot-s-04']?.billboardLogoUrl?.startsWith(
      'data:image/svg+xml;charset=utf-8,',
    ),
  );
});

test('applyQaDailyMissionMutation handles single-mission and batch QA overrides non-destructively', () => {
  const realState = createInitialDailyMissionsState('2026-12-07');
  const snapshot = cloneDailyMissionsState(realState);

  const oneReady = applyQaDailyMissionMutation(
    realState,
    { type: 'complete_one', missionId: 'go_fishing' },
    '2026-12-07',
    '2026-12-07T12:00:00.000Z',
  );
  // Real state must stay untouched
  assert.equal(realState.missions.go_fishing.progress, 0);
  assert.equal(snapshot.missions.go_fishing.progress, 0);
  assert.equal(oneReady.missions.go_fishing.progress, 1);
  assert.equal(oneReady.missions.go_fishing.claimed, false);

  const allDaily = applyQaDailyMissionMutation(oneReady, { type: 'complete_all_daily' }, '2026-12-07');
  const dailySummary = summarizeDailyMissions(allDaily);
  assert.equal(dailySummary.dailyCompletedCount, REPEATABLE_DAILY_MISSIONS.length);
  assert.equal(dailySummary.dailyClaimableCount, REPEATABLE_DAILY_MISSIONS.length);
  assert.equal(dailySummary.bonusReady, true);

  const milestoneAlso = applyQaDailyMissionMutation(
    allDaily,
    { type: 'complete_one', missionId: 'buy_house' },
    '2026-12-07',
  );
  assert.equal(milestoneAlso.missions.buy_house.progress, 1);

  // Reset only daily missions preserves milestone
  const resetDaily = applyQaDailyMissionMutation(milestoneAlso, { type: 'reset_all_daily' }, '2026-12-07');
  assert.equal(summarizeDailyMissions(resetDaily).dailyCompletedCount, 0);
  assert.equal(resetDaily.missions.buy_house.progress, 1);

  // Reset one daily mission works individually
  const resetOne = applyQaDailyMissionMutation(
    allDaily,
    { type: 'reset_one', missionId: 'meet_hana' },
    '2026-12-07',
  );
  assert.equal(resetOne.missions.meet_hana.progress, 0);
  assert.equal(resetOne.missions.meet_kai.progress, 1);

  // Reset all clears both daily and milestones
  const resetAll = applyQaDailyMissionMutation(milestoneAlso, { type: 'reset_all' }, '2026-12-07');
  for (const m of [...REPEATABLE_DAILY_MISSIONS, ...CITY_MILESTONE_MISSIONS]) {
    assert.equal(resetAll.missions[m.id].progress, 0);
  }
});

test('resolveQaNextJobObjectiveTarget and advanceQaCitizenJobOneStep progress cleanly across all 8 field jobs', () => {
  const now = 1_760_000_000_000;
  assert.equal(resolveQaNextJobObjectiveTarget({ kind: 'none' }, 0, 0), null);

  // 1. Eco Cleanup: 5 spots -> Recycle Bin -> open eco_waste_sorting
  let eco = startEcoCleanupJob(now, 1);
  for (let i = 0; i < 5; i++) {
    const tgt = resolveQaNextJobObjectiveTarget(eco, 0, 0);
    assert.equal(tgt?.kind, 'coord');
    const step = advanceQaCitizenJobOneStep(eco, now);
    eco = step.nextState as typeof eco;
  }
  assert.equal(eco.stage, 'ready_to_recycle');
  const binTgt = resolveQaNextJobObjectiveTarget(eco, -90, 20);
  assert.equal(binTgt?.kind, 'coord');
  const ecoMinigameStep = advanceQaCitizenJobOneStep(eco, now);
  assert.equal(ecoMinigameStep.openMinigameKind, 'eco_waste_sorting');

  // 2. Express Delivery: pickup_from_sender -> deliver_to_recipient -> complete
  const delivery = startExpressDeliveryJob(now, 'citizen_mira');
  const pickupTgt = resolveQaNextJobObjectiveTarget(delivery, 0, 0);
  assert.deepEqual(
    pickupTgt?.kind === 'npc' ? pickupTgt.npcId : null,
    delivery.senderNpcId,
  );
  const deliverStep = advanceQaCitizenJobOneStep(delivery, now);
  const deliverTgt = resolveQaNextJobObjectiveTarget(deliverStep.nextState, 0, 0);
  assert.deepEqual(
    deliverTgt?.kind === 'npc' ? deliverTgt.npcId : null,
    delivery.recipientNpcId,
  );
  const finishDelivery = advanceQaCitizenJobOneStep(deliverStep.nextState, now);
  assert.equal(finishDelivery.completedJobKind, 'express_delivery');

  // 3. Harbor Seafood Supply: 3 gathers -> delivering -> completed
  let harbor = startHarborSeafoodSupplyJob(now, 2);
  for (let i = 0; i < 3; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(harbor, 0, 0)?.kind, 'coord');
    harbor = advanceQaCitizenJobOneStep(harbor, now).nextState as typeof harbor;
  }
  assert.equal(harbor.stage, 'delivering');
  assert.equal(advanceQaCitizenJobOneStep(harbor, now).completedJobKind, 'harbor_seafood_supply');

  // 4. City Photojournalist: 3 landmarks -> completed
  let photo = startCityPhotojournalistJob(now, 3);
  for (let i = 0; i < 2; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(photo, 0, 0)?.kind, 'coord');
    const s = advanceQaCitizenJobOneStep(photo, now);
    assert.equal(s.completedJobKind, undefined);
    photo = s.nextState as typeof photo;
  }
  assert.equal(advanceQaCitizenJobOneStep(photo, now).completedJobKind, 'city_photojournalist');

  // 5. Park Botanist: 4 spots -> completed
  let botanist = startParkBotanistJob(now, 4);
  for (let i = 0; i < 3; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(botanist, 0, 0)?.kind, 'coord');
    botanist = advanceQaCitizenJobOneStep(botanist, now).nextState as typeof botanist;
  }
  assert.equal(advanceQaCitizenJobOneStep(botanist, now).completedJobKind, 'park_botanist');

  // 6. Scooter Redistribution: 3 retrievals -> returning_to_hub -> open scooter_tuneup
  let scooter = startScooterRedistributionJob(now, 5);
  for (let i = 0; i < 3; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(scooter, 0, 0)?.kind, 'coord');
    scooter = advanceQaCitizenJobOneStep(scooter, now).nextState as typeof scooter;
  }
  assert.equal(scooter.stage, 'returning_to_hub');
  assert.equal(advanceQaCitizenJobOneStep(scooter, now).openMinigameKind, 'scooter_tuneup');

  // 7. Boutique Inventory Runner: 4 stops -> report_to_boutique -> open boutique_style_match
  let boutique = startBoutiqueInventoryRunnerJob(now, 6);
  for (let i = 0; i < 4; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(boutique, 0, 0)?.kind, 'coord');
    boutique = advanceQaCitizenJobOneStep(boutique, now).nextState as typeof boutique;
  }
  assert.equal(boutique.stage, 'report_to_boutique');
  assert.equal(advanceQaCitizenJobOneStep(boutique, now).openMinigameKind, 'boutique_style_match');

  // 8. Residence Inspector: 4 plots -> completed
  let residence = startResidenceInspectorJob(now, 7);
  for (let i = 0; i < 3; i++) {
    assert.equal(resolveQaNextJobObjectiveTarget(residence, 0, 0)?.kind, 'coord');
    residence = advanceQaCitizenJobOneStep(residence, now).nextState as typeof residence;
  }
  assert.equal(advanceQaCitizenJobOneStep(residence, now).completedJobKind, 'residence_inspector');
});

test('buildQaPreviewMinigameSession generates isolated qa_preview sessions for all 6 minigames', () => {
  assert.equal(QA_JOB_MINIGAME_LABELS.length, 6);
  for (const item of QA_JOB_MINIGAME_LABELS) {
    const session = buildQaPreviewMinigameSession(item.kind, 1_760_000_000_000);
    assert.equal(session.kind, item.kind);
    assert.ok(session.sessionId.startsWith('qa_preview_'));
    assert.ok(session.title.includes('[QA Preview]'));
  }
});

