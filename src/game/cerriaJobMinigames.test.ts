import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_JOB_MINIGAME_ATTEMPTS,
  buildBoutiqueStyleMatchMinigameSession,
  buildEcoWasteSortingMinigameSession,
  buildParkBotanistMinigameSession,
  buildResidenceCalibrationMinigameSession,
  buildScooterTuneupMinigameSession,
  computeMinigameOutcome,
  createAttemptTracker,
  evaluateBoutiqueItemSelection,
  evaluateFuseConnection,
  evaluateGaugeRelease,
  evaluateWasteBinDrop,
  markMinigamePassed,
  recordMinigameMistake,
} from './cerriaJobMinigames';
import { ECO_CLEANUP_SPAWN_POOL } from './cerriaCitizenJobs';

test('3-attempt failure rule allows 2 mistakes and strictly fails on the 3rd mistake', () => {
  let state = createAttemptTracker();
  assert.equal(state.maxAttempts, MAX_JOB_MINIGAME_ATTEMPTS);
  assert.equal(state.maxAttempts, 3);
  assert.equal(state.status, 'playing');

  // Mistake 1 -> still playing (2 left)
  state = recordMinigameMistake(state);
  assert.equal(state.mistakes, 1);
  assert.equal(state.status, 'playing');

  // Mistake 2 -> still playing (1 left)
  state = recordMinigameMistake(state);
  assert.equal(state.mistakes, 2);
  assert.equal(state.status, 'playing');

  // Mistake 3 -> immediately failed (0 left)
  state = recordMinigameMistake(state);
  assert.equal(state.mistakes, 3);
  assert.equal(state.status, 'failed');

  // Further pass attempts after failing must remain failed
  const afterPassAttempt = markMinigamePassed(state);
  assert.equal(afterPassAttempt.status, 'failed');

  const outcome = computeMinigameOutcome(afterPassAttempt, false);
  assert.equal(outcome.passed, false);
  assert.equal(outcome.attemptsRemaining, 0);
  assert.equal(outcome.skillBonusCerbuck, 0);
});

test('Skill Bonus tiers reward Perfect (0 mistakes), 1 mistake, and base pass (2 mistakes)', () => {
  // Shift completion (non-spot): +20 / +10 / +0
  const perfectShift = computeMinigameOutcome(markMinigamePassed(createAttemptTracker()), false);
  assert.equal(perfectShift.passed, true);
  assert.equal(perfectShift.isPerfect, true);
  assert.equal(perfectShift.skillBonusCerbuck, 20);

  const oneMissShift = computeMinigameOutcome(
    markMinigamePassed(recordMinigameMistake(createAttemptTracker())),
    false,
  );
  assert.equal(oneMissShift.passed, true);
  assert.equal(oneMissShift.isPerfect, false);
  assert.equal(oneMissShift.skillBonusCerbuck, 10);

  const twoMissShift = computeMinigameOutcome(
    markMinigamePassed(recordMinigameMistake(recordMinigameMistake(createAttemptTracker()))),
    false,
  );
  assert.equal(twoMissShift.passed, true);
  assert.equal(twoMissShift.skillBonusCerbuck, 0);

  // Per-spot task: +10 / +5 / +0
  const perfectSpot = computeMinigameOutcome(markMinigamePassed(createAttemptTracker()), true);
  assert.equal(perfectSpot.skillBonusCerbuck, 10);
});

test('Park Botanist builds Watering Gauge for planters/leaves and Lamp Fuse Wiring for park lamps', () => {
  const waterSession = buildParkBotanistMinigameSession({
    spotId: 'spot_hydrangea_1',
    spotLabel: 'Hydrangea Planter',
    districtLabel: 'Central Park',
    taskKind: 'water_hydrangea',
    nowMs: 123456,
  });
  assert.equal(waterSession.kind, 'botanist_watering');
  assert.equal(waterSession.maxAttempts, 3);
  assert.equal(
    evaluateGaugeRelease(waterSession.targetMin - 1, waterSession.targetMin, waterSession.targetMax)
      .direction,
    'low',
  );
  assert.equal(
    evaluateGaugeRelease(waterSession.targetMin + 5, waterSession.targetMin, waterSession.targetMax)
      .hit,
    true,
  );
  assert.equal(
    evaluateGaugeRelease(waterSession.targetMax + 1, waterSession.targetMin, waterSession.targetMax)
      .direction,
    'high',
  );

  const fuseSession = buildParkBotanistMinigameSession({
    spotId: 'spot_lamp_1',
    spotLabel: 'Park Lantern',
    districtLabel: 'Central Park',
    taskKind: 'check_park_lamp',
    nowMs: 123456,
  });
  assert.equal(fuseSession.kind, 'botanist_lamp_fuse');
  assert.equal(fuseSession.leftChannels.length, 3);
  assert.equal(fuseSession.rightSockets.length, 3);
  assert.equal(evaluateFuseConnection('A', 'A'), true);
  assert.equal(evaluateFuseConnection('A', 'C'), false);
});

test('Scooter Tune-Up, Residence Calibration, Eco Waste Sorting, and Boutique Style Match build valid 3-attempt sessions', () => {
  const scooter = buildScooterTuneupMinigameSession({ scooterCount: 3, nowMs: 5000 });
  assert.equal(scooter.kind, 'scooter_tuneup');
  assert.equal(scooter.maxAttempts, 3);
  assert.ok(scooter.psiTargetMax > scooter.psiTargetMin);
  assert.ok(scooter.chargeTargetMax > scooter.chargeTargetMin);

  const residence = buildResidenceCalibrationMinigameSession({
    spotId: 'res_1',
    spotLabel: 'North Plot #1',
    districtLabel: 'North Residence',
    taskKind: 'read_utility_meter',
    nowMs: 5000,
  });
  assert.equal(residence.kind, 'residence_calibration');
  assert.equal(residence.channels.length, 3);

  const eco = buildEcoWasteSortingMinigameSession({
    collectedSpots: ECO_CLEANUP_SPAWN_POOL.slice(0, 5),
    nowMs: 5000,
  });
  assert.equal(eco.kind, 'eco_waste_sorting');
  assert.equal(eco.items.length, 5);
  assert.equal(evaluateWasteBinDrop(eco.items[0], eco.items[0].correctBin), true);
  const wrongBin = eco.items[0].correctBin === 'plastic' ? 'organic' : 'plastic';
  assert.equal(evaluateWasteBinDrop(eco.items[0], wrongBin), false);

  const boutique = buildBoutiqueStyleMatchMinigameSession({ nowMs: 5000 });
  assert.equal(boutique.kind, 'boutique_style_match');
  assert.equal(boutique.subtitle, 'Central Plaza Boutique');
  assert.equal(boutique.items.length, 6);
  const matchingCount = boutique.items.filter((i) => evaluateBoutiqueItemSelection(i)).length;
  assert.equal(matchingCount, boutique.requiredMatches);

  // Verify multiple seeds across all boutique display presets preserve 3 matching + 3 non-matching items
  for (const seedMs of [1000, 2000, 3000, 4000, 6000, 7000]) {
    const sample = buildBoutiqueStyleMatchMinigameSession({ nowMs: seedMs });
    assert.equal(sample.items.length, 6);
    assert.equal(sample.items.filter((i) => evaluateBoutiqueItemSelection(i)).length, 3);
    for (const item of sample.items) {
      if (!item.matchesBrief) {
        assert.ok(item.mismatchReason.length > 0);
      }
    }
  }
});
