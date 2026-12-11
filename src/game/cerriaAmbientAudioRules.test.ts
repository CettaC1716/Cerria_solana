import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENT_PROXIMITY_POLL_INTERVAL_MS,
  classifyFootstepSurface,
  computeAmbientNightFactor,
  computeAmbientSoundscapeMix,
  computeAmbientWaveCycleEnvelope,
  computeFootstepSynthSpec,
  evaluateDynamicEnvProximitySq,
  resolveFootstepHalfCycleIndex,
  squaredProximity01,
} from './cerriaAmbientAudioRules';
import { CENTRAL_PARK_MASTERPLAN } from './cerriaCentralParkRules';

test('classifyFootstepSurface resolves distinct surfaces cleanly across map habitats', () => {
  // Golden sandy East Beach (Kai South Beachfront + widened sand East of Beach Club)
  assert.equal(classifyFootstepSurface(99.5, 62.0), 'sand');
  assert.equal(classifyFootstepSurface(126.0, -78.0), 'sand');
  assert.equal(classifyFootstepSurface(112.0, -78.0), 'stone_road');

  // SE Beachfront Boardwalk (+0.82m), Stilt Cabin deck (+0.96m), and indoor wooden home
  assert.equal(classifyFootstepSurface(85.0, 72.0), 'wood');
  assert.equal(classifyFootstepSurface(131.6, 95.2), 'wood');
  assert.equal(classifyFootstepSurface(0.0, 0.0, 'house_interior'), 'wood');

  // Central Park Terrazzo vs Manicured Oasis Meadow & Fountain water
  assert.equal(classifyFootstepSurface(-48.0, 4.0), 'grass');
  assert.equal(classifyFootstepSurface(29.5, 8.2), 'stone_road');
  assert.equal(classifyFootstepSurface(22.0, 0.0), 'stone_road');
  assert.equal(classifyFootstepSurface(26.3, -2.4), 'water');
  assert.equal(classifyFootstepSurface(-1.0, -30.0), 'water');

  // Asphalt Highway, Coastal Switchbacks & Indoor Marble/Terrazzo Cafe & Salon
  assert.equal(classifyFootstepSurface(-62.2, 0.0), 'stone_road');
  assert.equal(classifyFootstepSurface(96.0, 108.0), 'stone_road');
  assert.equal(classifyFootstepSurface(0.0, 0.0, 'cafe_interior'), 'stone_road');

  // NW Oasis Lake & Open East Ocean (beyond widened 134.0m shoreline)
  assert.equal(classifyFootstepSurface(-31.0, 0.0), 'water');
  assert.equal(classifyFootstepSurface(142.0, 70.0), 'water');

  // Hilltop Villa Plateau Meadow (+8.50m)
  assert.equal(classifyFootstepSurface(-10.0, -130.0), 'grass');

  // Hidden Forest Hollow surfaces (timber bridge, fishing pier, stream water, sandy bank, lush meadow)
  assert.equal(classifyFootstepSurface(1.6, -15.5, 'hidden_forest'), 'wood');
  assert.equal(classifyFootstepSurface(7.2, 16.0, 'hidden_forest'), 'wood');
  assert.equal(classifyFootstepSurface(9.5, 5.5, 'hidden_forest'), 'water');
  assert.equal(classifyFootstepSurface(-12.0, 12.0, 'hidden_forest'), 'grass');
});

test('computeAmbientSoundscapeMix balances coastal surf, lake stillness, birdsong, and UI ducking', () => {
  // Sunny afternoon on widened East Beach near surf: strong ocean surf, seagulls active, zero lake ripple
  const beachDay = computeAmbientSoundscapeMix({
    listenerX: 124.0,
    listenerZ: 68.0,
    timeOfDayHours: 14.0,
    rainIntensity01: 0.0,
    environmentMode: 'outdoor',
  });
  assert.ok(beachDay.oceanSurfGain >= 0.75, `Expected strong beach surf (got ${beachDay.oceanSurfGain})`);
  assert.equal(beachDay.lakeWaterGain, 0);
  assert.equal(beachDay.waterfallGain, 0);
  assert.ok(beachDay.seagullRatePerMin > 1.5, 'Expected coastal gulls active near beach');
  assert.equal(beachDay.oceanFoamCutoffHz, 2350);
  assert.equal(beachDay.bgmDuckMultiplier, 1.0);

  // Sunny morning at NW Oasis Lake: calm trickle, high forest songbirds, zero surf
  const lakeDay = computeAmbientSoundscapeMix({
    listenerX: -31.0,
    listenerZ: -12.0,
    timeOfDayHours: 9.0,
    rainIntensity01: 0.0,
    environmentMode: 'outdoor',
  });
  assert.ok(lakeDay.lakeWaterGain >= 0.65, `Expected calm lake ambient near (-31,-12) (got ${lakeDay.lakeWaterGain})`);
  assert.equal(lakeDay.oceanSurfGain, 0);
  assert.ok(lakeDay.songbirdRatePerMin >= 5.0, 'Expected melodic birdsong near oasis lake');
  assert.equal(lakeDay.seagullRatePerMin, 0);

  // Hidden Forest Hollow near North Waterfall Plunge Pool (-11.5, -31.0) during day:
  // strong waterfall cascade + stream trickle + canopy breeze + lush woodland birdsong, zero coastal surf
  const forestWaterfallDay = computeAmbientSoundscapeMix({
    listenerX: -11.5,
    listenerZ: -31.0,
    timeOfDayHours: 10.5,
    rainIntensity01: 0.0,
    environmentMode: 'hidden_forest',
  });
  assert.equal(forestWaterfallDay.oceanSurfGain, 0);
  assert.equal(forestWaterfallDay.seagullRatePerMin, 0);
  assert.ok(forestWaterfallDay.waterfallGain >= 0.85, `Expected strong waterfall rush near plunge pool (got ${forestWaterfallDay.waterfallGain})`);
  assert.ok(forestWaterfallDay.forestStreamGain >= 0.75);
  assert.ok(forestWaterfallDay.forestBreezeGain >= 0.35);
  assert.ok(forestWaterfallDay.songbirdRatePerMin >= 12.0);
  assert.equal(forestWaterfallDay.nightCricketGain, 0);
  assert.ok(forestWaterfallDay.bgmDuckMultiplier < 0.25);

  // Hidden Forest Hollow near Lakeside Campfire (-13.5, 24.5) at Night (22:30):
  // warm campfire crackle + nocturnal cricket chorus + distant owl hoots + softer distant waterfall
  const forestCampfireNight = computeAmbientSoundscapeMix({
    listenerX: -12.8,
    listenerZ: 23.8,
    timeOfDayHours: 22.5,
    rainIntensity01: 0.0,
    environmentMode: 'hidden_forest',
  });
  assert.ok(forestCampfireNight.campfireGain >= 0.8, `Expected warm campfire bed near campfire (got ${forestCampfireNight.campfireGain})`);
  assert.ok(forestCampfireNight.campfireCrackleRatePerMin >= 45.0);
  assert.ok(forestCampfireNight.nightCricketGain >= 0.75, 'Expected nocturnal cricket chorus at night in Hidden Forest');
  assert.ok(forestCampfireNight.owlRatePerMin >= 3.0, 'Expected distant woodland owl hoots at night in Hidden Forest');
  assert.ok(forestCampfireNight.waterfallGain < forestWaterfallDay.waterfallGain);

  // Night & Heavy Rain suppress daytime birds and engage rain bed
  assert.equal(computeAmbientNightFactor(23.0), 1);
  assert.equal(computeAmbientNightFactor(12.0), 0);
  const beachStormNight = computeAmbientSoundscapeMix({
    listenerX: 124.0,
    listenerZ: 68.0,
    timeOfDayHours: 23.0,
    rainIntensity01: 1.0,
    environmentMode: 'outdoor',
  });
  assert.equal(beachStormNight.songbirdRatePerMin, 0);
  assert.equal(beachStormNight.seagullRatePerMin, 0);
  assert.ok(beachStormNight.rainBedGain >= 0.65);

  // UI Modal / City View gently ducks master ambient & rolls off bright foam
  const modalBeach = computeAmbientSoundscapeMix({
    listenerX: 124.0,
    listenerZ: 68.0,
    timeOfDayHours: 14.0,
    rainIntensity01: 0.0,
    environmentMode: 'outdoor',
    isUiModalOpen: true,
  });
  assert.ok(modalBeach.uiDuckMultiplier < 0.7);
  assert.ok(modalBeach.oceanFoamCutoffHz < 1100);
});

test('wave LFO breathing, step phase cadence, and footstep synth presets remain smooth and bounded', () => {
  // Twin-cycle ocean swell oscillates smoothly without negative or NaN values
  const vals = [0, 1.5, 3.1, 4.8, 7.4].map((t) => computeAmbientWaveCycleEnvelope(t));
  for (const s of vals) {
    assert.ok(s.swellGain01 >= 0.3 && s.swellGain01 <= 1.0);
    assert.ok(s.foamGain01 >= 0.1 && s.foamGain01 <= 1.0);
    assert.ok(s.swellCutoffHz >= 180 && s.swellCutoffHz <= 500);
  }

  // Deterministic alternating step detection across PI boundaries
  assert.equal(resolveFootstepHalfCycleIndex(0.2), 0);
  assert.equal(resolveFootstepHalfCycleIndex(3.15), 1);
  assert.equal(resolveFootstepHalfCycleIndex(6.3), 2);
  assert.equal(resolveFootstepHalfCycleIndex(-1), -1);

  // Grass steps have brighter crisp centroid than soft sand steps; wood steps carry warm body
  const sandL = computeFootstepSynthSpec('sand', 0.7, 0);
  const sandR = computeFootstepSynthSpec('sand', 0.7, 1);
  const grass = computeFootstepSynthSpec('grass', 0.7, 0);
  const wood = computeFootstepSynthSpec('wood', 0.7, 0);
  assert.ok(grass.noiseFreqHz > sandL.noiseFreqHz);
  assert.ok(wood.bodyGain > sandL.bodyGain);
  assert.equal(sandL.panOffset, -sandR.panOffset);
});

test('evaluateDynamicEnvProximitySq computes foliage density and fountain cascade purely via distance squared', () => {
  assert.ok(
    AMBIENT_PROXIMITY_POLL_INTERVAL_MS >= 150 && AMBIENT_PROXIMITY_POLL_INTERVAL_MS <= 250,
    'Throttled ambient interval must stay within 150-250ms',
  );
  assert.equal(squaredProximity01(0, 4, 20), 1);
  assert.equal(squaredProximity01(400, 4, 20), 0);
  assert.ok(squaredProximity01(100, 4, 20) > 0.4 && squaredProximity01(100, 4, 20) < 0.8);

  const sampleTrees = [
    { x: 10, z: 10, scale: 1.0, alive: true },
    { x: 13, z: 12, scale: 1.2, alive: true },
    { x: 8, z: 14, scale: 1.1, alive: true },
    { x: 11, z: 9, scale: 1.0, alive: false }, // dead tree must be ignored
    { x: 95, z: 95, scale: 1.3, alive: true }, // out of radius
  ];

  // Spy on Math.sqrt to guarantee zero sqrt calls inside evaluateDynamicEnvProximitySq
  const origSqrt = Math.sqrt;
  let sqrtCalls = 0;
  Math.sqrt = (v: number) => {
    sqrtCalls++;
    return origSqrt(v);
  };
  try {
    const inGroveCalm = evaluateDynamicEnvProximitySq({
      listenerX: 11,
      listenerZ: 11,
      trees: sampleTrees,
      windStrength: 0.25,
      rainIntensity01: 0,
    });
    const inGroveWindy = evaluateDynamicEnvProximitySq({
      listenerX: 11,
      listenerZ: 11,
      trees: sampleTrees,
      windStrength: 0.9,
      rainIntensity01: 0,
    });
    const farFromTrees = evaluateDynamicEnvProximitySq({
      listenerX: -80,
      listenerZ: -80,
      trees: sampleTrees,
      windStrength: 0.9,
    });

    assert.equal(sqrtCalls, 0, 'evaluateDynamicEnvProximitySq must never call Math.sqrt');
    assert.equal(inGroveCalm.nearbyTreeCount, 3);
    assert.equal(inGroveCalm.nearestTreeDistSq, 2);
    assert.ok(inGroveWindy.foliageRustleGain > inGroveCalm.foliageRustleGain);
    assert.equal(farFromTrees.nearbyTreeCount, 0);
    assert.equal(farFromTrees.foliageRustleGain, 0);

    // Fountain proximity near Central Park Stone Fountain
    const ftn = CENTRAL_PARK_MASTERPLAN.fountainPlaza;
    const atFountain = computeAmbientSoundscapeMix({
      listenerX: ftn.x + 2,
      listenerZ: ftn.z + 2,
      timeOfDayHours: 14,
      rainIntensity01: 0,
      windStrength: 0.6,
      trees: sampleTrees,
      environmentMode: 'outdoor',
    });
    const atFountainIndoor = computeAmbientSoundscapeMix({
      listenerX: ftn.x + 2,
      listenerZ: ftn.z + 2,
      timeOfDayHours: 14,
      rainIntensity01: 0,
      windStrength: 0.6,
      trees: sampleTrees,
      environmentMode: 'cafe_interior',
    });
    assert.ok(atFountain.fountainWaterGain >= 0.95);
    assert.ok(atFountainIndoor.fountainWaterGain < 0.2);
  } finally {
    Math.sqrt = origSqrt;
  }
});

test('upper hilltop forest & Fishing Club Lodge emit woodland breeze, lodge campfire crackle, daytime birds, and night forest chorus', () => {
  // Riding/standing along West Scenic Ridge Highway beside the Fishing Club Lodge & pine grove
  const lodgeDay = computeAmbientSoundscapeMix({
    listenerX: -135.5,
    listenerZ: -6.2,
    timeOfDayHours: 12.0,
    rainIntensity01: 0.0,
    windStrength: 0.65,
    environmentMode: 'outdoor',
  });
  assert.ok(lodgeDay.forestBreezeGain >= 0.55, `Expected upper woodland breeze (got ${lodgeDay.forestBreezeGain})`);
  assert.ok(lodgeDay.campfireGain >= 0.65, `Expected outdoor lodge campfire crackle (got ${lodgeDay.campfireGain})`);
  assert.ok(lodgeDay.campfireCrackleRatePerMin >= 20.0);
  assert.ok(lodgeDay.songbirdRatePerMin >= 8.0, 'Expected woodland songbirds active on upper hilltop');
  assert.equal(lodgeDay.nightCricketGain, 0);

  // Real nighttime (03:07) on the upper forest hills still retains woodland breeze + crickets + owls
  const lodgeNight = computeAmbientSoundscapeMix({
    listenerX: -124.0,
    listenerZ: -20.0,
    timeOfDayHours: 3.12,
    rainIntensity01: 0.0,
    windStrength: 0.65,
    environmentMode: 'outdoor',
  });
  assert.ok(lodgeNight.forestBreezeGain >= 0.5, 'Expected upper forest breeze at night');
  assert.ok(lodgeNight.nightCricketGain >= 0.5, 'Expected nocturnal crickets in upper forest at 03:07');
  assert.ok(lodgeNight.owlRatePerMin >= 1.5, 'Expected distant owls in upper forest at 03:07');
});


