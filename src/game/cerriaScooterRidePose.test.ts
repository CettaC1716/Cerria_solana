import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SCOOTER_SPEED_CONFIG,
  advancePushKickCyclePhase,
  computeKickScooterRidePose,
  computePushKickScooterAccelRate,
  computeScooterRideMaxSpeedMps,
  computeScooterRiderRigPose,
  kickScooterStrideLengthM,
  resolvePushKickScooterCruiseState,
  stepScooterDynamicPitch,
  stepScooterDynamicTurnKinematics,
} from './cerriaScooterRidePose';
import {
  SCOOTER_HANDLEBAR_SPECS,
  SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M,
  SCOOTER_RIDER_LIFT_BY_KIND_M,
  SCOOTER_RIDE_MODEL_SCALE_BY_KIND,
} from './cerriaUrbanScooterRules';

function closeTo(actual: number, expected: number, epsilon = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

test('stands in a staggered deck stance at rest', () => {
  const pose = computeKickScooterRidePose(0, 0, 1);
  assert.equal(pose.blend, 1);
  closeTo(pose.pushHipX, -0.3, 1e-9);
  closeTo(pose.supportHipX, 0.14, 1e-9);
  assert.equal(pose.dipY, 0);
});

test('respects the mount blend', () => {
  assert.equal(computeKickScooterRidePose(3, 4, 0).blend, 0);
  closeTo(computeKickScooterRidePose(3, 4, 0.5).blend, 0.5, 1e-9);
  assert.equal(computeKickScooterRidePose(3, 4, 2).blend, 1);
});

test('is continuous across the phase wrap', () => {
  const speed = 4;
  const stride = kickScooterStrideLengthM(speed);
  for (const d of [0.3, 1.7, 5.25, 11.9]) {
    const a = computeKickScooterRidePose(d, speed, 1);
    const b = computeKickScooterRidePose(d + stride, speed, 1);
    closeTo(b.pushHipX, a.pushHipX);
    closeTo(b.pushKneeX, a.pushKneeX);
    closeTo(b.dipY, a.dipY);
  }
});

test('sweeps the push leg from ahead of the hip to behind it during contact', () => {
  const speed = 4;
  const stride = kickScooterStrideLengthM(speed);
  const plant = computeKickScooterRidePose(0, speed, 1);
  const toeOff = computeKickScooterRidePose(stride * 0.41, speed, 1);
  assert.ok(plant.pushHipX > 0.2, `plant hip ${plant.pushHipX}`);
  assert.ok(toeOff.pushHipX < -0.9, `toe-off hip ${toeOff.pushHipX}`);
  assert.ok(Math.abs(plant.pushKneeX) > Math.abs(toeOff.pushKneeX));
});

test('dips the body mid-push and folds the leg during recovery', () => {
  const speed = 4;
  const stride = kickScooterStrideLengthM(speed);
  const midPush = computeKickScooterRidePose(stride * 0.21, speed, 1);
  assert.ok(midPush.dipY > 0.09, `mid-push dip ${midPush.dipY}`);
  const midRecovery = computeKickScooterRidePose(stride * 0.71, speed, 1);
  assert.ok(
    Math.abs(midRecovery.pushKneeX) > 0.8,
    `mid-recovery knee ${midRecovery.pushKneeX}`,
  );
});

test('lengthens the stride with speed within bounds', () => {
  closeTo(kickScooterStrideLengthM(0), 2.4, 1e-9);
  closeTo(kickScooterStrideLengthM(4), 3.22, 1e-9);
  closeTo(kickScooterStrideLengthM(20), 7.6, 1e-9);
});

test('electric_scooter_bike rig pose matches 2x saddle, floorboard, and steered handlebar grips', () => {
  const straight = computeScooterRiderRigPose({
    kind: 'electric_scooter_bike',
    distanceM: 0,
    speedMps: 0,
    mountBlend: 1,
    steerAngleRad: 0,
  });
  closeTo(straight.seatLiftY, SCOOTER_RIDER_LIFT_BY_KIND_M.electric_scooter_bike, 1e-6);
  closeTo(straight.seatBackOffsetZ, SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M.electric_scooter_bike, 1e-6);
  assert.ok(straight.torsoPitchRad >= 0 && straight.torsoPitchRad <= 0.28, 'e-bike rider leans forward naturally');

  // Convert bodyGroup-local back into scooter-world coordinates at 1.86x proportional bike scale
  const eScale = SCOOTER_RIDE_MODEL_SCALE_BY_KIND.electric_scooter_bike;
  const worldLeftGripY = straight.leftGripBodyLocal.y + straight.seatLiftY;
  const worldLeftGripZ = straight.leftGripBodyLocal.z + straight.seatBackOffsetZ;
  closeTo(straight.leftGripBodyLocal.x, 0.262 * eScale, 1e-3);
  closeTo(worldLeftGripY, 1.092 * eScale, 1e-3);
  closeTo(worldLeftGripZ, 0.24 * eScale, 1e-3);

  const worldLeftFootY = straight.leftFootSoleBodyLocal.y + straight.seatLiftY;
  const worldLeftFootZ = straight.leftFootSoleBodyLocal.z + straight.seatBackOffsetZ;
  closeTo(worldLeftFootY, 0.246 * eScale, 1e-3);
  assert.ok(worldLeftFootZ > -0.2 && worldLeftFootZ < 0.45, 'feet stay squarely on bike floorboard');

  // Turning left (+steer > 0) pulls left grip back, pushes right grip forward, leans left (<0 roll)
  const leftTurn = computeScooterRiderRigPose({
    kind: 'electric_scooter_bike',
    distanceM: 12,
    speedMps: 7,
    mountBlend: 1,
    steerAngleRad: 0.25,
    spec: {
      modelScale: eScale,
      seatLiftY: SCOOTER_RIDER_LIFT_BY_KIND_M.electric_scooter_bike,
      seatBackOffsetZ: SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M.electric_scooter_bike,
      handlebar: SCOOTER_HANDLEBAR_SPECS.electric_scooter_bike,
    },
  });
  assert.ok(leftTurn.leftGripBodyLocal.z < straight.leftGripBodyLocal.z);
  assert.ok(leftTurn.rightGripBodyLocal.z > straight.rightGripBodyLocal.z);
  assert.ok(leftTurn.leanRollZ < 0 && Math.abs(leftTurn.leanRollZ) <= 0.14);
  assert.ok(leftTurn.headLookYawRad > 0);
});

test('push_kick_scooter rig pose locks left foot on deck and grounds push stroke cleanly', () => {
  const speed = 3.6;
  const stride = kickScooterStrideLengthM(speed);

  const midPush = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: stride * 0.22,
    speedMps: speed,
    mountBlend: 1,
    steerAngleRad: 0,
    isThrottleActive: true,
    pushActivity: 1,
  });
  assert.equal(midPush.isPushing, true);
  assert.ok(midPush.torsoPitchRad >= 0 && midPush.torsoPitchRad <= 0.18, 'kick scooter pushing stays upright');
  assert.ok(midPush.dipY >= 0.22, 'hips dip deeply enough on deck leg so pushing shoe reaches ground');
  closeTo(midPush.leftFootSoleBodyLocal.y + midPush.seatLiftY, 0.228, 1e-3);
  closeTo(midPush.rightFootSoleBodyLocal.y + midPush.seatLiftY, 0, 1e-3);

  // World T-bar grip Y matches slanted kick stem 2x height (~1.968m)
  closeTo(midPush.leftGripBodyLocal.y + midPush.seatLiftY, 1.968374, 1e-3);

  const midRecovery = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: stride * 0.72,
    speedMps: speed,
    mountBlend: 1,
    steerAngleRad: 0,
    isThrottleActive: true,
    pushActivity: 1,
  });
  assert.equal(midRecovery.isPushing, false);
  const recoveryFootWorldY = midRecovery.rightFootSoleBodyLocal.y + midRecovery.seatLiftY;
  assert.ok(recoveryFootWorldY > 0.18, 'recovery swing lifts pushing foot clear above asphalt');

  const coast = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 10,
    speedMps: 3.0,
    mountBlend: 1,
    isThrottleActive: false,
    pushActivity: 0,
  });
  closeTo(coast.rightFootSoleBodyLocal.y + coast.seatLiftY, 0.228, 1e-3);

  const brake = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 10,
    speedMps: 3.0,
    mountBlend: 1,
    isBraking: true,
    pushActivity: 0,
  });
  assert.ok(brake.rightFootSoleBodyLocal.z < -0.3 && brake.rightFootPitchRad < -0.1);

  const highSpeedCruise = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: stride * 0.22,
    speedMps: SCOOTER_SPEED_CONFIG.push_kick_scooter.cruiseMaxMps,
    mountBlend: 1,
    isThrottleActive: true,
  });
  assert.equal(highSpeedCruise.isPushing, false);
  closeTo(highSpeedCruise.rightFootSoleBodyLocal.y + highSpeedCruise.seatLiftY, 0.228, 1e-3);
  assert.ok(highSpeedCruise.rightFootSoleBodyLocal.z < -0.2);

  // Medium speed (4.8 m/s, still accelerating toward 7.2 m/s) keeps actively pushing
  const mediumSpeedPush = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: stride * 0.22,
    speedMps: 4.8,
    mountBlend: 1,
    isThrottleActive: true,
  });
  assert.equal(mediumSpeedPush.isPushing, true);
});

test('electric_scooter_bike uses straight zero-sweep grip axes matching push_kick_scooter hand alignment', () => {
  const bikeStraight = computeScooterRiderRigPose({
    kind: 'electric_scooter_bike',
    distanceM: 0,
    speedMps: 0,
    mountBlend: 1,
    steerAngleRad: 0,
  });
  const kickStraight = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 0,
    speedMps: 0,
    mountBlend: 1,
    steerAngleRad: 0,
  });
  closeTo(bikeStraight.leftGripBarAxisLocal.x, kickStraight.leftGripBarAxisLocal.x, 1e-6);
  closeTo(bikeStraight.leftGripBarAxisLocal.z, kickStraight.leftGripBarAxisLocal.z, 1e-6);
  closeTo(bikeStraight.rightGripBarAxisLocal.x, kickStraight.rightGripBarAxisLocal.x, 1e-6);
  closeTo(bikeStraight.rightGripBarAxisLocal.z, kickStraight.rightGripBarAxisLocal.z, 1e-6);
});

test('scooter speed hierarchy clearly outpaces on-foot sprinting off-road and on asphalt roads', () => {
  const footSprintOffRoad = 4.6 * 1.18; // 5.428 m/s
  const footSprintRoad = footSprintOffRoad * 1.2; // 6.5136 m/s
  const pushOffRoad = computeScooterRideMaxSpeedMps({
    kind: 'push_kick_scooter',
    isBoosting: false,
    onRoadOrZebra: false,
  });
  const pushRoad = computeScooterRideMaxSpeedMps({
    kind: 'push_kick_scooter',
    isBoosting: false,
    onRoadOrZebra: true,
  });
  const pushBoostRoad = computeScooterRideMaxSpeedMps({
    kind: 'push_kick_scooter',
    isBoosting: true,
    onRoadOrZebra: true,
  });
  const bikeOffRoad = computeScooterRideMaxSpeedMps({
    kind: 'electric_scooter_bike',
    isBoosting: false,
    onRoadOrZebra: false,
  });
  const bikeBoostRoad = computeScooterRideMaxSpeedMps({
    kind: 'electric_scooter_bike',
    isBoosting: true,
    onRoadOrZebra: true,
  });

  assert.ok(pushOffRoad > footSprintOffRoad * 1.25, `push cruise (${pushOffRoad}) must beat off-road sprint (${footSprintOffRoad})`);
  assert.ok(pushRoad > footSprintRoad * 1.18, `push road cruise (${pushRoad}) must beat road sprint (${footSprintRoad})`);
  assert.ok(pushBoostRoad > pushRoad, 'boost push speed exceeds normal road cruise');
  assert.ok(bikeOffRoad > pushOffRoad * 1.25, 'electric scooter exceeds push kick scooter');
  assert.ok(bikeBoostRoad > pushBoostRoad, 'electric scooter boost exceeds push scooter boost');
});

test('push_kick_scooter speed ramps via kick impulses, tucks at constant cruise, and re-pushes on speed step-up', () => {
  let speed = 0;
  let distance = 0;
  let isCruisingCoast = false;
  let pushActivity = 0;
  let prevCycle = -1;
  let kickStrokes = 0;
  let elapsedSec = 0;
  const dt = 1 / 60;
  const cruiseMax = computeScooterRideMaxSpeedMps({
    kind: 'push_kick_scooter',
    isBoosting: false,
    onRoadOrZebra: false,
  });

  // Verify ground-contact surge delivers stronger accel than leg-recovery swing
  const contactStride = kickScooterStrideLengthM(4.0);
  const contactAccel = computePushKickScooterAccelRate({
    speedMps: 4.0,
    rideTargetMps: cruiseMax,
    rideMaxSpeedMps: cruiseMax,
    pushDistanceM: contactStride * 0.22,
    isCruisingCoast: false,
    isBoosting: false,
    hasDirectionalInput: true,
  });
  const recoveryAccel = computePushKickScooterAccelRate({
    speedMps: 4.0,
    rideTargetMps: cruiseMax,
    rideMaxSpeedMps: cruiseMax,
    pushDistanceM: contactStride * 0.72,
    isCruisingCoast: false,
    isBoosting: false,
    hasDirectionalInput: true,
  });
  assert.ok(contactAccel > recoveryAccel * 2.5, 'kick contact must surge much harder than leg recovery');

  // Phase 1: Accelerate from 0 -> constant cruise speed (10.2 m/s)
  while (elapsedSec < 6.0 && !isCruisingCoast) {
    const cruiseState = resolvePushKickScooterCruiseState({
      speedMps: speed,
      rideTargetMps: cruiseMax,
      pushDistanceM: distance,
      pushActivity,
      wasCruisingCoast: isCruisingCoast,
      isThrottleActive: true,
      isBraking: false,
    });
    isCruisingCoast = cruiseState.isCruisingCoast;
    const actStep = cruiseState.targetPushActivity > pushActivity ? dt / 0.14 : dt / 0.26;
    pushActivity =
      cruiseState.targetPushActivity > pushActivity
        ? Math.min(1, pushActivity + actStep)
        : Math.max(0, pushActivity - actStep);

    const accel = computePushKickScooterAccelRate({
      speedMps: speed,
      rideTargetMps: cruiseMax,
      rideMaxSpeedMps: cruiseMax,
      pushDistanceM: distance,
      isCruisingCoast,
      isBoosting: false,
      hasDirectionalInput: true,
    });
    speed = Math.min(cruiseMax, speed + accel * dt);
    distance += speed * dt;
    elapsedSec += dt;

    const stride = kickScooterStrideLengthM(Math.max(1.0, speed));
    const cycleIdx = Math.floor(distance / stride);
    const phase = (((distance % stride) + stride) % stride) / stride;
    if (!isCruisingCoast && cycleIdx !== prevCycle && phase >= 0.04 && phase <= 0.38 && speed > 0.35) {
      prevCycle = cycleIdx;
      kickStrokes++;
    }
  }

  assert.equal(isCruisingCoast, true, 'rider reaches constant cruise speed and tucks both feet onto deck');
  assert.ok(elapsedSec >= 2.0 && elapsedSec <= 4.5, `expected multi-second kick ramp, got ${elapsedSec.toFixed(2)}s`);
  assert.ok(kickStrokes >= 3, `expected 3+ visible kick strokes during ramp, got ${kickStrokes}`);

  // Settle at constant cruise speed with foot tucked (pushActivity -> 0)
  for (let i = 0; i < 45; i++) {
    speed = Math.min(cruiseMax, speed + 2.4 * dt);
    pushActivity = Math.max(0, pushActivity - dt / 0.26);
    distance += speed * dt;
  }
  assert.equal(pushActivity, 0, 'foot stays fully tucked on deck during constant cruise');

  // Phase 2: Press Shift boost (10.2 -> 12.8 m/s) -> must immediately re-engage kick push, then tuck again!
  const boostMax = computeScooterRideMaxSpeedMps({
    kind: 'push_kick_scooter',
    isBoosting: true,
    onRoadOrZebra: false,
  });
  const stepUpState = resolvePushKickScooterCruiseState({
    speedMps: speed,
    rideTargetMps: boostMax,
    pushDistanceM: distance,
    pushActivity,
    wasCruisingCoast: true,
    isThrottleActive: true,
    isBraking: false,
  });
  assert.equal(stepUpState.isCruisingCoast, false, 'speed step-up must exit deck tuck to kick-push again');
  assert.equal(stepUpState.targetPushActivity, 1, 'speed step-up activates push leg');
  assert.equal(stepUpState.shouldAlignFreshKickPhase, true, 'fresh kick aligns to start of ground contact');

  isCruisingCoast = stepUpState.isCruisingCoast;
  let boostElapsed = 0;
  while (boostElapsed < 3.0 && !isCruisingCoast) {
    const accel = computePushKickScooterAccelRate({
      speedMps: speed,
      rideTargetMps: boostMax,
      rideMaxSpeedMps: boostMax,
      pushDistanceM: distance,
      isCruisingCoast,
      isBoosting: true,
      hasDirectionalInput: true,
    });
    speed = Math.min(boostMax, speed + accel * dt);
    distance += speed * dt;
    boostElapsed += dt;
    pushActivity = Math.min(1, pushActivity + dt / 0.14);
    const nextState = resolvePushKickScooterCruiseState({
      speedMps: speed,
      rideTargetMps: boostMax,
      pushDistanceM: distance,
      pushActivity,
      wasCruisingCoast: isCruisingCoast,
      isThrottleActive: true,
      isBraking: false,
    });
    isCruisingCoast = nextState.isCruisingCoast;
  }
  assert.equal(isCruisingCoast, true, 'rider tucks both feet back onto deck once boost speed stabilizes');
  assert.ok(speed >= boostMax * 0.94, `expected stabilized boost speed, got ${speed.toFixed(2)}`);
});

test('push_kick_scooter advances monotonically front-to-back without reversal/jitter and widens stride with speed', () => {
  // Even after riding 120m+, accelerating from 1 -> 7.2 m/s must NEVER reverse push phase
  let phase = 42.0;
  let speed = 1.0;
  const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    const prevPhase = phase;
    speed = Math.min(7.2, speed + 3.5 * dt);
    phase = advancePushKickCyclePhase({
      currentPhase: phase,
      speedMps: speed,
      dtSec: dt,
      isActivelyPushing: true,
    });
    assert.ok(phase > prevPhase, `phase must advance strictly forward (${prevPhase} -> ${phase})`);
  }

  // Ground contact (0 -> 0.44) must sweep strictly from FRONT (+Z) to BACK (-Z) on asphalt y=0
  const slowStart = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 0,
    pushPhase: 0.02,
    speedMps: 1.5,
    mountBlend: 1,
    isThrottleActive: true,
    pushActivity: 1,
  });
  const slowEnd = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 0,
    pushPhase: 0.42,
    speedMps: 1.5,
    mountBlend: 1,
    isThrottleActive: true,
    pushActivity: 1,
  });
  assert.ok(slowStart.rightFootSoleBodyLocal.z > 0.25, 'push starts planted clearly in FRONT (+Z)');
  assert.ok(slowEnd.rightFootSoleBodyLocal.z < -0.5, 'push sweeps cleanly to BACK (-Z)');
  closeTo(slowStart.rightFootSoleBodyLocal.y + slowStart.seatLiftY, 0, 1e-3);
  closeTo(slowEnd.rightFootSoleBodyLocal.y + slowEnd.seatLiftY, 0, 1e-3);

  // Higher speed produces a significantly wider push sweep than slow speed
  const fastStart = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 0,
    pushPhase: 0.02,
    speedMps: 8.0,
    mountBlend: 1,
    isThrottleActive: true,
    pushActivity: 1,
  });
  const fastEnd = computeScooterRiderRigPose({
    kind: 'push_kick_scooter',
    distanceM: 0,
    pushPhase: 0.42,
    speedMps: 8.0,
    mountBlend: 1,
    isThrottleActive: true,
    pushActivity: 1,
  });
  const slowSpan = slowStart.rightFootSoleBodyLocal.z - slowEnd.rightFootSoleBodyLocal.z;
  const fastSpan = fastStart.rightFootSoleBodyLocal.z - fastEnd.rightFootSoleBodyLocal.z;
  assert.ok(fastSpan > slowSpan * 1.25, `expected wider sweep at fast speed (${fastSpan.toFixed(2)} vs ${slowSpan.toFixed(2)})`);

  // Zero step discontinuity (no vertical or torso jolt) across phase=0.0 and phase=0.44
  for (const boundary of [0.0, 0.44]) {
    const before = computeScooterRiderRigPose({
      kind: 'push_kick_scooter',
      distanceM: 0,
      pushPhase: (boundary - 0.001 + 1) % 1,
      speedMps: 5.0,
      mountBlend: 1,
      isThrottleActive: true,
      pushActivity: 1,
    });
    const after = computeScooterRiderRigPose({
      kind: 'push_kick_scooter',
      distanceM: 0,
      pushPhase: boundary + 0.001,
      speedMps: 5.0,
      mountBlend: 1,
      isThrottleActive: true,
      pushActivity: 1,
    });
    assert.ok(Math.abs(after.dipY - before.dipY) < 0.005, `smooth dipY across boundary ${boundary}`);
    assert.ok(
      Math.abs(after.torsoPitchRad - before.torsoPitchRad) < 0.005,
      `smooth torsoPitchRad across boundary ${boundary}`,
    );
  }
});

test('stepScooterDynamicTurnKinematics eliminates 1-frame snap, banks dynamically, and carves U-turns smoothly', () => {
  const dt = 1 / 60;
  const maxSpeed = computeScooterRideMaxSpeedMps({
    kind: 'electric_scooter_bike',
    isBoosting: false,
    onRoadOrZebra: true,
  });

  // Frame 1 of a sudden 90-degree left turn at cruising speed: must ramp smoothly, NEVER teleport to max steer/lean
  const firstFrame = stepScooterDynamicTurnKinematics({
    kind: 'electric_scooter_bike',
    currentYaw: 0,
    currentYawRate: 0,
    currentSteerRad: 0,
    currentLeanRollZ: 0,
    currentLeanRollVel: 0,
    speedMps: 9.2,
    rideMaxSpeedMps: maxSpeed,
    hasDirectionalInput: true,
    inputMagnitude: 1,
    desiredYaw: Math.PI / 2,
    isClickToWalk: false,
    dtSec: dt,
  });
  assert.ok(firstFrame.yawRate > 0 && firstFrame.yawRate < 0.8, `smooth initial yawRate ramp (${firstFrame.yawRate})`);
  assert.ok(firstFrame.steerAngleRad > 0 && firstFrame.steerAngleRad < 0.08, `no 1-frame steer snap (${firstFrame.steerAngleRad})`);
  assert.ok(Math.abs(firstFrame.leanRollZ) < 0.03, `no 1-frame lean snap (${firstFrame.leanRollZ})`);
  assert.ok(
    firstFrame.rideTargetMps >= maxSpeed * 0.65,
    `90-deg turn retains carving momentum (${firstFrame.rideTargetMps.toFixed(2)} vs max ${maxSpeed.toFixed(2)})`,
  );

  // 180-degree U-turn retains smooth carving speed (>= 40% max speed) instead of tank-stopping to 0 m/s
  const uTurnFrame = stepScooterDynamicTurnKinematics({
    kind: 'electric_scooter_bike',
    currentYaw: 0,
    currentYawRate: 0,
    currentSteerRad: 0,
    currentLeanRollZ: 0,
    currentLeanRollVel: 0,
    speedMps: 9.2,
    rideMaxSpeedMps: maxSpeed,
    hasDirectionalInput: true,
    inputMagnitude: 1,
    desiredYaw: Math.PI,
    isClickToWalk: false,
    dtSec: dt,
  });
  assert.ok(
    uTurnFrame.rideTargetMps >= maxSpeed * 0.42,
    `180-deg U-turn carves smoothly instead of stopping (${uTurnFrame.rideTargetMps.toFixed(2)})`,
  );

  // Sustained left carve builds deep, lifelike banking lean (~13-19 deg = 0.22..0.34 rad)
  let state = firstFrame;
  let peakLeftLean = 0;
  for (let i = 0; i < 40; i++) {
    state = stepScooterDynamicTurnKinematics({
      kind: 'electric_scooter_bike',
      currentYaw: state.yaw,
      currentYawRate: state.yawRate,
      currentSteerRad: state.steerAngleRad,
      currentLeanRollZ: state.leanRollZ,
      currentLeanRollVel: state.leanRollVel,
      speedMps: 9.2,
      rideMaxSpeedMps: maxSpeed,
      hasDirectionalInput: true,
      inputMagnitude: 1,
      desiredYaw: state.yaw + 1.2,
      isClickToWalk: false,
      dtSec: dt,
    });
    peakLeftLean = Math.min(peakLeftLean, state.leanRollZ);
  }
  assert.ok(
    peakLeftLean <= -0.24 && peakLeftLean >= -0.35,
    `expected dynamic bike left bank in [-0.35, -0.24], got ${peakLeftLean.toFixed(3)}`,
  );

  // Pose honors dynamicLeanRollRad & yawRateRadPerSec for deep banking & apex look-ahead
  const dynamicPose = computeScooterRiderRigPose({
    kind: 'electric_scooter_bike',
    distanceM: 25,
    speedMps: 9.2,
    mountBlend: 1,
    steerAngleRad: state.steerAngleRad,
    dynamicLeanRollRad: state.leanRollZ,
    yawRateRadPerSec: state.yawRate,
  });
  assert.ok(dynamicPose.leanRollZ <= -0.22, `pose reflects dynamic banking (${dynamicPose.leanRollZ})`);
  assert.ok(dynamicPose.headLookYawRad > 0.2, `rider looks dynamically into left apex (${dynamicPose.headLookYawRad})`);

  // Releasing input smoothly coasts yawRate, steer, and leanRollZ back to upright 0
  for (let i = 0; i < 90; i++) {
    state = stepScooterDynamicTurnKinematics({
      kind: 'electric_scooter_bike',
      currentYaw: state.yaw,
      currentYawRate: state.yawRate,
      currentSteerRad: state.steerAngleRad,
      currentLeanRollZ: state.leanRollZ,
      currentLeanRollVel: state.leanRollVel,
      speedMps: 6.0,
      rideMaxSpeedMps: maxSpeed,
      hasDirectionalInput: false,
      inputMagnitude: 0,
      desiredYaw: state.yaw,
      isClickToWalk: false,
      dtSec: dt,
    });
  }
  assert.ok(Math.abs(state.yawRate) < 0.02, `yawRate settles cleanly (${state.yawRate})`);
  assert.ok(Math.abs(state.steerAngleRad) < 0.01, `steer centers cleanly (${state.steerAngleRad})`);
  assert.ok(Math.abs(state.leanRollZ) < 0.01, `lean recovers upright cleanly (${state.leanRollZ})`);
});

test('stepScooterDynamicPitch squats rear on acceleration and dives front fork on braking', () => {
  const dt = 1 / 60;
  let accelPitch = 0;
  for (let i = 0; i < 20; i++) {
    accelPitch = stepScooterDynamicPitch({
      kind: 'electric_scooter_bike',
      currentPitchX: accelPitch,
      prevSpeedMps: 2.0 + i * 0.14,
      nextSpeedMps: 2.0 + (i + 1) * 0.14,
      isBraking: false,
      dtSec: dt,
    });
  }
  assert.ok(accelPitch < -0.02, `acceleration lifts nose slightly (<0), got ${accelPitch.toFixed(4)}`);

  let brakePitch = accelPitch;
  for (let i = 0; i < 25; i++) {
    brakePitch = stepScooterDynamicPitch({
      kind: 'electric_scooter_bike',
      currentPitchX: brakePitch,
      prevSpeedMps: 8.0 - i * 0.22,
      nextSpeedMps: 8.0 - (i + 1) * 0.22,
      isBraking: true,
      dtSec: dt,
    });
  }
  assert.ok(brakePitch > 0.03, `braking dives front fork (>0), got ${brakePitch.toFixed(4)}`);
});

