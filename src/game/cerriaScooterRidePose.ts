/**
 * Procedural push-cycle pose for kick scooter riders.
 *
 * The Mixamo clip library has no scooter animation, so the riding pose is
 * computed per frame: the left leg stays on the deck as the support leg
 * while the right leg runs a push cycle against the ground — plant ahead,
 * push through to a toe-off behind, then swing back forward. The cycle
 * phase is driven by travelled distance (not wall time), so the planted
 * foot tracks the ground without skating, and the stride lengthens with
 * speed the way a real rider's does.
 *
 * Angles are Euler X deltas in the GLB bone convention used by the rig
 * overrides in cerriaShadersAndAssets (+X swings a leg forward,
 * negative X on the shin/foot is flexion). The Arena's pivot rig uses the
 * opposite sign and negates when applying.
 */
import {
  SCOOTER_HANDLEBAR_SPECS,
  SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M,
  SCOOTER_RIDER_LIFT_BY_KIND_M,
  SCOOTER_RIDE_MODEL_SCALE_BY_KIND,
} from './cerriaUrbanScooterRules';

export interface KickScooterRidePose {
  /** Overall override strength 0..1 (mount fade). */
  blend: number;
  supportHipX: number;
  supportKneeX: number;
  pushHipX: number;
  pushKneeX: number;
  pushFootX: number;
  /** Body dip in world units (>= 0 while pushing, slightly negative in recovery); subtracted from the rider lift. */
  dipY: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function smoothstep(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Calibrated urban mobility speed hierarchy (world units/sec) anchored to on-foot locomotion
 * (Walk ~3.04 m/s, Sprint ~5.43 m/s off-road / ~6.51 m/s on asphalt road):
 * - Push Kick Scooter: 7.2 m/s cruise / 8.8 m/s boost (+10% on smooth asphalt -> 7.92 / 9.68 m/s)
 * - Electric Scooter Bike: 9.6 m/s cruise / 12.0 m/s boost (+10% on smooth asphalt -> 10.56 / 13.20 m/s)
 */
export const SCOOTER_SPEED_CONFIG = {
  push_kick_scooter: {
    cruiseMaxMps: 7.2,
    boostMaxMps: 8.8,
    roadBonusMultiplier: 1.10,
    coastDecelMps2: 2.8,
    turnDecelMps2: 14.0,
    cruiseLockRatio: 0.94,
    repushDeficitMps: 0.90,
    repushDropRatio: 0.84,
    minCruiseLockMps: 4.5,
  },
  electric_scooter_bike: {
    cruiseMaxMps: 9.6,
    boostMaxMps: 12.0,
    roadBonusMultiplier: 1.10,
    accelMps2: 8.8,
    decelMps2: 16.5,
  },
} as const;

export function computeScooterRideMaxSpeedMps(params: {
  kind: 'electric_scooter_bike' | 'push_kick_scooter';
  isBoosting: boolean;
  onRoadOrZebra?: boolean;
}): number {
  const cfg = SCOOTER_SPEED_CONFIG[params.kind];
  const base = params.isBoosting ? cfg.boostMaxMps : cfg.cruiseMaxMps;
  return params.onRoadOrZebra ? base * cfg.roadBonusMultiplier : base;
}

export interface ScooterDynamicTurnInput {
  kind: 'electric_scooter_bike' | 'push_kick_scooter';
  currentYaw: number;
  currentYawRate: number;
  currentSteerRad: number;
  currentLeanRollZ: number;
  currentLeanRollVel: number;
  speedMps: number;
  rideMaxSpeedMps: number;
  hasDirectionalInput: boolean;
  /** Input magnitude 0..1 */
  inputMagnitude: number;
  /** Desired world heading when `hasDirectionalInput` is true */
  desiredYaw: number;
  isClickToWalk: boolean;
  dtSec: number;
}

export interface ScooterDynamicTurnResult {
  yaw: number;
  yawRate: number;
  /** Signed front-fork steering angle in radians (+left, -right) */
  steerAngleRad: number;
  /** Signed chassis & rider banking roll in radians (-left bank, +right bank) */
  leanRollZ: number;
  /** Angular velocity of banking roll (rad/s) for 2nd-order spring weight transfer */
  leanRollVel: number;
  /** Target forward speed with smooth corner-carving retention (never tank-stops on >90° turns) */
  rideTargetMps: number;
  /** Shortest signed angular error to desired heading (0 when no input) */
  dYaw: number;
}

/**
 * Dynamic, frame-rate-independent two-wheeler cornering kinematics:
 * 1. Smooth angular acceleration & coasting decay (`yawRate`) instead of hard constant-step snaps.
 * 2. Speed-sensitive turn agility (nimble at low speed, sweeping planted carve at cruising/boost speed).
 * 3. Smooth cornering speed retention so sharp turns and 180° U-turns carve fluid arcs instead of
 *    dead-stopping at 90°.
 * 4. Speed-coupled damped handlebar lock (wider at low speed, subtle at high speed as leaning takes over).
 * 5. Critically-damped 2nd-order spring banking roll (`leanRollZ`, `leanRollVel`) driven by centripetal
 *    effort (`speed * yawRate`) for lifelike side-to-side S-curve weight transfer.
 */
export function stepScooterDynamicTurnKinematics(
  input: ScooterDynamicTurnInput,
): ScooterDynamicTurnResult {
  const dt = Math.max(0.0001, Math.min(0.05, input.dtSec));
  const isBike = input.kind === 'electric_scooter_bike';
  const absSpeed = Math.abs(input.speedMps);
  const cruiseRef = SCOOTER_SPEED_CONFIG[input.kind].cruiseMaxMps;
  const speedNorm = clamp01(absSpeed / Math.max(1, cruiseRef));

  let dYaw = 0;
  if (input.hasDirectionalInput) {
    dYaw = input.desiredYaw - input.currentYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    // Prevent 180-degree U-turn sign flicker by honoring existing spin direction near +/-PI
    if (Math.abs(dYaw) > Math.PI - 0.08 && Math.abs(input.currentYawRate) > 0.15) {
      dYaw = Math.sign(input.currentYawRate) * Math.abs(dYaw);
    }
  }

  // Speed-sensitive max turn rate: agile at low/medium speed, smooth wide carve at top speed
  const lowSpeedTurnRate = isBike ? 3.55 : 4.75;
  const highSpeedTurnRate = isBike ? 2.65 : 3.75;
  const baseMaxTurnRate = lerp(lowSpeedTurnRate, highSpeedTurnRate, speedNorm * 0.85);
  const maxTurnRate = input.isClickToWalk ? baseMaxTurnRate * 1.24 : baseMaxTurnRate;

  // Proportional heading pursuit -> gentle curve for small corrections, deep carve for wide turns
  const headingGain = isBike ? 4.8 : 6.0;
  let targetYawRate = input.hasDirectionalInput
    ? Math.max(-maxTurnRate, Math.min(maxTurnRate, dYaw * headingGain))
    : 0;

  // Avoid micro-overshoot when nearly aligned with desired heading
  if (input.hasDirectionalInput && Math.abs(dYaw) < 0.09) {
    const settleCap = Math.abs(dYaw) / dt;
    targetYawRate = Math.max(-settleCap, Math.min(settleCap, targetYawRate));
  }

  // Exponential angular velocity smoothing (eliminates robotic 1-frame yaw snap and hard dead-stop)
  const yawResp = input.hasDirectionalInput
    ? isBike
      ? 10.5
      : 13.0
    : isBike
      ? 8.0
      : 10.0;
  const yawAlpha = 1 - Math.exp(-dt * yawResp);
  let nextYawRate = input.currentYawRate + (targetYawRate - input.currentYawRate) * yawAlpha;
  if (!input.hasDirectionalInput && Math.abs(nextYawRate) < 0.008) {
    nextYawRate = 0;
  }

  let nextYaw = input.currentYaw + nextYawRate * dt;
  // Cleanly lock onto exact target only on tiny final alignment so straight cruising never wobbles
  if (
    input.hasDirectionalInput &&
    Math.abs(dYaw) < 0.025 &&
    Math.abs(nextYawRate * dt) >= Math.abs(dYaw) &&
    Math.sign(nextYawRate) === Math.sign(dYaw)
  ) {
    nextYaw = input.desiredYaw;
    nextYawRate *= 0.35;
  }

  // Smooth cornering speed retention: tapers gently on tighter arcs, never slams to 0 m/s on U-turns
  let rideTargetMps = 0;
  if (input.hasDirectionalInput) {
    const absDYaw = Math.abs(dYaw);
    const minCarveRatio = input.isClickToWalk ? 0.40 : isBike ? 0.44 : 0.50;
    const cornerBlend = smoothstep(0.42, Math.PI, absDYaw);
    const cornerSpeedFactor = lerp(1.0, minCarveRatio, cornerBlend);
    rideTargetMps =
      input.rideMaxSpeedMps * Math.min(1, Math.max(0, input.inputMagnitude)) * cornerSpeedFactor;
  }

  // Speed-coupled spring-damped handlebar steer angle (+left, -right)
  const steerFromRate = Math.max(-1, Math.min(1, nextYawRate / Math.max(1.2, maxTurnRate)));
  const steerLead = input.hasDirectionalInput
    ? Math.max(-1, Math.min(1, dYaw / 1.15))
    : 0;
  const steerEffort = steerFromRate * 0.72 + steerLead * 0.28;
  const maxSteerRad = lerp(isBike ? 0.42 : 0.44, isBike ? 0.23 : 0.28, speedNorm);
  const targetSteerRad = Math.max(-0.44, Math.min(0.44, steerEffort * maxSteerRad));
  const steerResp = input.hasDirectionalInput ? (isBike ? 11.5 : 13.5) : 9.0;
  const steerAlpha = 1 - Math.exp(-dt * steerResp);
  let nextSteerRad = input.currentSteerRad + (targetSteerRad - input.currentSteerRad) * steerAlpha;
  if (!input.hasDirectionalInput && Math.abs(nextSteerRad) < 0.002) {
    nextSteerRad = 0;
  }

  // Centripetal banking roll via 2nd-order damped spring (natural weight shift & S-curve flick)
  // Left turn (+yawRate) -> negative Z roll (banks left); Right turn (-yawRate) -> positive Z roll.
  const maxLeanRad = isBike ? 0.32 : 0.18;
  // Speed weighting: upright when stopped, builds smoothly from ~1 m/s up to full banking at cruise
  const speedLeanWeight = smoothstep(0.25, 0.85, speedNorm) * 0.78 + smoothstep(0.08, 0.35, speedNorm) * 0.22;
  const turnEffort = Math.max(-1, Math.min(1, nextYawRate / Math.max(1.2, highSpeedTurnRate)));
  const targetLeanRollZ = Math.max(
    -maxLeanRad,
    Math.min(maxLeanRad, -turnEffort * speedLeanWeight * maxLeanRad),
  );

  // 2-substep semi-implicit Euler spring (omega=9.2 rad/s, zeta=0.88 -> supple, zero jitter)
  const omega = isBike ? 9.2 : 10.8;
  const zeta = 0.88;
  const subSteps = dt > 0.02 ? 2 : 1;
  const subDt = dt / subSteps;
  let leanRollZ = input.currentLeanRollZ;
  let leanRollVel = input.currentLeanRollVel;
  for (let s = 0; s < subSteps; s++) {
    const accel = omega * omega * (targetLeanRollZ - leanRollZ) - 2 * zeta * omega * leanRollVel;
    leanRollVel += accel * subDt;
    leanRollZ += leanRollVel * subDt;
  }
  leanRollZ = Math.max(-maxLeanRad * 1.08, Math.min(maxLeanRad * 1.08, leanRollZ));
  if (Math.abs(targetLeanRollZ) < 1e-4 && Math.abs(leanRollZ) < 0.001 && Math.abs(leanRollVel) < 0.005) {
    leanRollZ = 0;
    leanRollVel = 0;
  }

  return {
    yaw: nextYaw,
    yawRate: nextYawRate,
    steerAngleRad: nextSteerRad,
    leanRollZ,
    leanRollVel,
    rideTargetMps,
    dYaw,
  };
}

/**
 * Smooth suspension pitch offset (radians around local +X):
 * - Acceleration / throttle launch -> subtle rear squat / nose-lift (negative X pitch)
 * - Braking / hard decel -> gentle front-fork nose-dive (positive X pitch)
 */
export function stepScooterDynamicPitch(params: {
  kind: 'electric_scooter_bike' | 'push_kick_scooter';
  currentPitchX: number;
  prevSpeedMps: number;
  nextSpeedMps: number;
  isBraking: boolean;
  dtSec: number;
}): number {
  const dt = Math.max(0.0001, Math.min(0.05, params.dtSec));
  const isBike = params.kind === 'electric_scooter_bike';
  const accelMps2 = (params.nextSpeedMps - params.prevSpeedMps) / dt;

  let targetPitchX = 0;
  if (params.isBraking && params.nextSpeedMps > 0.25) {
    // Nose dives down softly (+X pitch) under braking
    const brakeIntensity = clamp01(Math.abs(Math.min(0, accelMps2)) / 14.0);
    targetPitchX = (isBike ? 0.058 : 0.032) * (0.35 + 0.65 * brakeIntensity);
  } else if (accelMps2 > 0.6) {
    // Rear squats / nose lifts slightly (-X pitch) under throttle launch
    const accelIntensity = clamp01((accelMps2 - 0.6) / 8.5);
    targetPitchX = -(isBike ? 0.042 : 0.022) * accelIntensity;
  } else if (accelMps2 < -1.2 && params.nextSpeedMps > 0.25) {
    // Subtle engine-brake forward weight shift
    const decelIntensity = clamp01((-accelMps2 - 1.2) / 14.0);
    targetPitchX = (isBike ? 0.040 : 0.020) * decelIntensity;
  }

  const alpha = 1 - Math.exp(-dt * 8.5);
  const nextPitch = params.currentPitchX + (targetPitchX - params.currentPitchX) * alpha;
  return Math.abs(targetPitchX) < 1e-4 && Math.abs(nextPitch) < 0.0008 ? 0 : nextPitch;
}

/** World units travelled per full push cycle; scales smoothly with speed so high-speed kick cadence stays realistic. */
export function kickScooterStrideLengthM(speedMps: number): number {
  return Math.max(2.4, Math.min(7.6, 1.7 + speedMps * 0.38));
}

/**
 * Monotonically integrates the push-kick cycle phase (`cycles`, fractional part in `[0, 1)`).
 * Integrating `dPhase = dDistance / stride(speed)` guarantees phase ALWAYS moves strictly forward
 * (`0 -> 0.44` front-to-back ground push, `0.44 -> 1.0` aerial recovery) even while accelerating
 * over large accumulated distances (avoiding the `(totalDistance / stride(speed)) % 1` phase reversal bug).
 */
export function advancePushKickCyclePhase(params: {
  currentPhase: number;
  speedMps: number;
  dtSec: number;
  isActivelyPushing: boolean;
}): number {
  const safeDt = Math.max(0, params.dtSec);
  const absSpeed = Math.max(0, Math.abs(params.speedMps));
  const stride = kickScooterStrideLengthM(Math.max(1.0, absSpeed));
  const effectiveTravelM = params.isActivelyPushing
    ? Math.max(absSpeed * safeDt, safeDt * 1.15)
    : absSpeed * safeDt;
  return params.currentPhase + effectiveTravelM / stride;
}

export interface PushKickScooterCruiseStateResult {
  isCruisingCoast: boolean;
  targetPushActivity: number;
  shouldAlignFreshKickPhase: boolean;
}

/**
 * Industry-standard kick-scooter locomotion state machine:
 * - Accelerating from rest or stepping up to a higher target speed (Shift boost, asphalt road bonus,
 *   or recovering speed after a corner) engages rhythmic ground kick-pushes.
 * - Reaching constant cruising speed (>= 94% of target speed) after completing the current ground push
 *   stroke tucks the pushing foot smoothly onto the rear deck for high-speed gliding.
 * - Releasing throttle keeps both feet tucked on the deck during low-friction coasting until near-stop.
 */
export function resolvePushKickScooterCruiseState(params: {
  speedMps: number;
  rideTargetMps: number;
  pushDistanceM: number;
  pushPhase?: number;
  pushActivity: number;
  wasCruisingCoast: boolean;
  isThrottleActive: boolean;
  isBraking: boolean;
}): PushKickScooterCruiseStateResult {
  const cfg = SCOOTER_SPEED_CONFIG.push_kick_scooter;
  if (params.isBraking || !params.isThrottleActive) {
    return {
      isCruisingCoast: params.speedMps > 0.65,
      targetPushActivity: 0,
      shouldAlignFreshKickPhase: false,
    };
  }

  const stride = kickScooterStrideLengthM(Math.max(1.0, Math.abs(params.speedMps)));
  const pushPhase =
    params.pushPhase !== undefined
      ? ((params.pushPhase % 1) + 1) % 1
      : (((params.pushDistanceM % stride) + stride) % stride) / stride;
  const cruiseEnterSpeed = Math.max(
    cfg.minCruiseLockMps,
    params.rideTargetMps * cfg.cruiseLockRatio,
  );
  const speedDeficit = params.rideTargetMps - params.speedMps;

  let isCruisingCoast = params.wasCruisingCoast;
  let shouldAlignFreshKickPhase = false;

  if (
    !isCruisingCoast &&
    params.speedMps >= cruiseEnterSpeed &&
    (params.pushActivity < 0.1 || pushPhase >= 0.42)
  ) {
    isCruisingCoast = true;
  } else if (
    isCruisingCoast &&
    params.rideTargetMps >= 2.0 &&
    (speedDeficit >= cfg.repushDeficitMps ||
      params.speedMps < params.rideTargetMps * cfg.repushDropRatio)
  ) {
    isCruisingCoast = false;
    shouldAlignFreshKickPhase = params.pushActivity < 0.18;
  } else if (!isCruisingCoast && params.speedMps < 0.12 && params.pushActivity < 0.1) {
    shouldAlignFreshKickPhase = true;
  }

  return {
    isCruisingCoast,
    targetPushActivity:
      !isCruisingCoast && (params.speedMps > 0.08 || params.rideTargetMps > 0.5) ? 1 : 0,
    shouldAlignFreshKickPhase,
  };
}

/**
 * Progressive kick-impulse acceleration rate (world units / s^2) for the push kick scooter.
 * Delivers distinct forward propulsion during the foot-ground contact stroke (phase < 0.44)
 * and smooth momentum carry during leg recovery, ramping across ~2.5-3.4s (3-5 visible kicks)
 * before tucking both feet onto the deck at constant high-speed cruise.
 */
export function computePushKickScooterAccelRate(params: {
  speedMps: number;
  rideTargetMps: number;
  rideMaxSpeedMps: number;
  pushDistanceM: number;
  pushPhase?: number;
  isCruisingCoast: boolean;
  isBoosting: boolean;
  hasDirectionalInput: boolean;
}): number {
  const cfg = SCOOTER_SPEED_CONFIG.push_kick_scooter;
  if (params.rideTargetMps <= params.speedMps) {
    return params.hasDirectionalInput && params.rideTargetMps < 0.5
      ? cfg.turnDecelMps2
      : cfg.coastDecelMps2;
  }
  if (params.isCruisingCoast) {
    return 1.9;
  }
  const stride = kickScooterStrideLengthM(Math.max(1.0, Math.abs(params.speedMps)));
  const kickPhase =
    params.pushPhase !== undefined
      ? ((params.pushPhase % 1) + 1) % 1
      : (((params.pushDistanceM % stride) + stride) % stride) / stride;
  const kickContactSurge =
    kickPhase < 0.44 ? 0.95 + 0.70 * Math.sin((kickPhase / 0.44) * Math.PI) : 0.28;
  const speedRatio = clamp01(params.speedMps / Math.max(0.5, params.rideMaxSpeedMps));
  const basePushAccel = (params.isBoosting ? 4.0 : 3.2) - speedRatio * 0.8;
  const launchFloor = params.speedMps < 1.0 ? 2.4 : 0.7;
  return Math.max(launchFloor, basePushAccel * kickContactSurge);
}

const CONTACT_FRACTION = 0.42;

export function computeKickScooterRidePose(
  distanceM: number,
  speedMps: number,
  mountBlend: number,
): KickScooterRidePose {
  const activity = smoothstep(0.6, 2.2, speedMps);
  const stride = kickScooterStrideLengthM(speedMps);
  const phase = (((distanceM / stride) % 1) + 1) % 1;

  let cycleHip: number;
  let cycleKnee: number;
  let cycleFoot: number;
  let cycleDip: number;
  if (phase < CONTACT_FRACTION) {
    // Foot planted: leg sweeps from slightly ahead of the hip to a
    // straightened toe-off behind it while the body presses down.
    const u = phase / CONTACT_FRACTION;
    cycleHip = lerp(0.3, -1.02, easeInOut(u));
    cycleKnee = lerp(-0.38, -0.06, u);
    cycleFoot = lerp(0.05, -0.5, u);
    cycleDip = Math.sin(u * Math.PI) * 0.1;
  } else {
    // Recovery: leg folds, lifts, and swings back ahead of the hip.
    const v = (phase - CONTACT_FRACTION) / (1 - CONTACT_FRACTION);
    cycleHip = lerp(-1.02, 0.3, easeInOut(v));
    cycleKnee = -(0.06 + Math.sin(v * Math.PI) * 0.85);
    cycleFoot = lerp(-0.5, 0.05, v);
    cycleDip = -Math.sin(v * Math.PI) * 0.03;
  }

  // Standing stance (no push): staggered feet on the deck, pusher behind.
  const pushHipX = lerp(-0.3, cycleHip, activity);
  const pushKneeX = lerp(-0.2, cycleKnee, activity);
  const pushFootX = lerp(0, cycleFoot, activity);
  const dipY = cycleDip * activity;

  return {
    blend: clamp01(mountBlend),
    supportHipX: 0.14,
    supportKneeX: -(0.16 + Math.max(0, dipY) * 1.1),
    pushHipX,
    pushKneeX,
    pushFootX,
    dipY,
  };
}

export interface ScooterPoseVec3 {
  x: number;
  y: number;
  z: number;
}

export interface ScooterHandlebarSpecInput {
  steeringPivot: ScooterPoseVec3;
  neckOffset: ScooterPoseVec3;
  neckTiltX: number;
  leftGripInNeck: ScooterPoseVec3;
  rightGripInNeck: ScooterPoseVec3;
}

export interface ScooterRiderSpecInput {
  modelScale: number;
  seatLiftY: number;
  seatBackOffsetZ: number;
  handlebar: ScooterHandlebarSpecInput;
}

export interface ComputeScooterRiderPoseParams {
  kind: 'electric_scooter_bike' | 'push_kick_scooter';
  distanceM: number;
  /** Monotonic push cycle count (fractional part 0..1 drives front-to-back ground push without phase reversal). */
  pushPhase?: number;
  speedMps: number;
  mountBlend: number;
  steerAngleRad?: number;
  /** Optional spring-damped centripetal banking angle (rad) from `stepScooterDynamicTurnKinematics`. */
  dynamicLeanRollRad?: number;
  /** Optional live angular velocity (rad/s, +left/-right) to drive natural look-into-corner head & shoulder turn. */
  yawRateRadPerSec?: number;
  /** Optional dynamic suspension pitch (rad, -nose up / +nose dive) for rider torso counter-brace. */
  dynamicPitchRad?: number;
  isThrottleActive?: boolean;
  isBraking?: boolean;
  pushActivity?: number;
  cruiseSpeedThresholdMps?: number;
  spec?: ScooterRiderSpecInput;
}

export interface ScooterRiderRigPose {
  kind: 'electric_scooter_bike' | 'push_kick_scooter';
  blend: number;
  seatLiftY: number;
  seatBackOffsetZ: number;
  leanRollZ: number;
  steerAngleRad: number;
  torsoPitchRad: number;
  torsoYawRad: number;
  headLookYawRad: number;
  leftGripBodyLocal: ScooterPoseVec3;
  rightGripBodyLocal: ScooterPoseVec3;
  leftGripBarAxisLocal: ScooterPoseVec3;
  rightGripBarAxisLocal: ScooterPoseVec3;
  leftFootSoleBodyLocal: ScooterPoseVec3;
  rightFootSoleBodyLocal: ScooterPoseVec3;
  leftFootPitchRad: number;
  rightFootPitchRad: number;
  leftFootYawRad: number;
  rightFootYawRad: number;
  fingerGripCurl: number;
  pushPhase: number;
  dipY: number;
  supportHipX: number;
  supportKneeX: number;
  pushHipX: number;
  pushKneeX: number;
  pushFootX: number;
  leftArmPitchX: number;
  rightArmPitchX: number;
  isPushing: boolean;
}

const DEFAULT_SCOOTER_SPECS: Record<
  'electric_scooter_bike' | 'push_kick_scooter',
  ScooterRiderSpecInput
> = {
  electric_scooter_bike: {
    modelScale: SCOOTER_RIDE_MODEL_SCALE_BY_KIND.electric_scooter_bike,
    seatLiftY: SCOOTER_RIDER_LIFT_BY_KIND_M.electric_scooter_bike,
    seatBackOffsetZ: SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M.electric_scooter_bike,
    handlebar: SCOOTER_HANDLEBAR_SPECS.electric_scooter_bike,
  },
  push_kick_scooter: {
    modelScale: SCOOTER_RIDE_MODEL_SCALE_BY_KIND.push_kick_scooter,
    seatLiftY: SCOOTER_RIDER_LIFT_BY_KIND_M.push_kick_scooter,
    seatBackOffsetZ: SCOOTER_RIDER_BACK_OFFSET_BY_KIND_M.push_kick_scooter,
    handlebar: SCOOTER_HANDLEBAR_SPECS.push_kick_scooter,
  },
};

function clampNumber(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: ScooterPoseVec3, b: ScooterPoseVec3, t: number): ScooterPoseVec3 {
  return {
    x: lerpNumber(a.x, b.x, t),
    y: lerpNumber(a.y, b.y, t),
    z: lerpNumber(a.z, b.z, t),
  };
}

function computeSteeredGripInScooterRoot(
  spec: ScooterRiderSpecInput,
  gripInNeck: ScooterPoseVec3,
  steerAngleRad: number,
): ScooterPoseVec3 {
  const hb = spec.handlebar;
  // 1) Tilt neck around +X by neckTiltX
  const cosTilt = Math.cos(hb.neckTiltX);
  const sinTilt = Math.sin(hb.neckTiltX);
  const nx = gripInNeck.x + hb.neckOffset.x;
  const ny = gripInNeck.y * cosTilt - gripInNeck.z * sinTilt + hb.neckOffset.y;
  const nz = gripInNeck.y * sinTilt + gripInNeck.z * cosTilt + hb.neckOffset.z;
  // 2) Yaw steering column around +Y by steerAngleRad
  const cosSteer = Math.cos(steerAngleRad);
  const sinSteer = Math.sin(steerAngleRad);
  const rx = nx * cosSteer + nz * sinSteer + hb.steeringPivot.x;
  const ry = ny + hb.steeringPivot.y;
  const rz = -nx * sinSteer + nz * cosSteer + hb.steeringPivot.z;
  return {
    x: rx * spec.modelScale,
    y: ry * spec.modelScale,
    z: rz * spec.modelScale,
  };
}

/**
 * Unifies skeletal IK + lean + steering pose for both `electric_scooter_bike`
 * and `push_kick_scooter` across Female/Male Mixamo rigs and pivot fallbacks.
 */
export function computeScooterRiderRigPose(
  params: ComputeScooterRiderPoseParams,
): ScooterRiderRigPose {
  const { kind, distanceM, speedMps, mountBlend } = params;
  const blend = clampNumber(mountBlend, 0, 1);
  const absSpeed = Math.abs(speedMps);
  const steerAngleRad = clampNumber(params.steerAngleRad ?? 0, -0.45, 0.45);
  const spec = params.spec ?? DEFAULT_SCOOTER_SPECS[kind];

  const gripSweepRad = 0;
  const leftGripAngle = steerAngleRad + gripSweepRad;
  const rightGripAngle = steerAngleRad - gripSweepRad;
  // +steer turns front wheel LEFT (+X), so left grip (+X bar outward) sweeps back (-Z)
  const leftGripBarAxisLocal: ScooterPoseVec3 = {
    x: Math.cos(leftGripAngle),
    y: 0,
    z: -Math.sin(leftGripAngle),
  };
  const rightGripBarAxisLocal: ScooterPoseVec3 = {
    x: -Math.cos(rightGripAngle),
    y: 0,
    z: Math.sin(rightGripAngle),
  };

  const leftGripScooter = computeSteeredGripInScooterRoot(
    spec,
    spec.handlebar.leftGripInNeck,
    steerAngleRad,
  );
  const rightGripScooter = computeSteeredGripInScooterRoot(
    spec,
    spec.handlebar.rightGripInNeck,
    steerAngleRad,
  );

  if (kind === 'electric_scooter_bike') {
    const seatLiftY = spec.seatLiftY;
    const seatBackOffsetZ = spec.seatBackOffsetZ;
    const speedNorm = clampNumber(
      absSpeed / SCOOTER_SPEED_CONFIG.electric_scooter_bike.cruiseMaxMps,
      0,
      1,
    );
    const leanFactor = 0.22 + 0.16 * speedNorm;
    const leanRollZ =
      params.dynamicLeanRollRad !== undefined
        ? clampNumber(params.dynamicLeanRollRad, -0.35, 0.35) * blend
        : clampNumber(-steerAngleRad * leanFactor, -0.14, 0.14) * blend;
    // Dynamic corner-gaze & shoulder lead: combines fork angle with live yawRate so rider looks
    // smoothly into the apex even during high-speed banking turns where fork lock is subtle.
    const yawRateNorm =
      params.yawRateRadPerSec !== undefined
        ? clampNumber(params.yawRateRadPerSec / 3.0, -1, 1)
        : 0;
    const torsoYawRad =
      params.yawRateRadPerSec !== undefined
        ? clampNumber(steerAngleRad * 0.35 + yawRateNorm * 0.14, -0.26, 0.26)
        : steerAngleRad * 0.45;
    const headLookYawRad =
      params.yawRateRadPerSec !== undefined
        ? clampNumber(steerAngleRad * 0.50 + yawRateNorm * 0.28, -0.44, 0.44)
        : steerAngleRad * 0.65;
    // Subtle rider forward tuck on speed/acceleration and bracing counterbalance under braking
    const pitchBrace = params.dynamicPitchRad !== undefined ? -params.dynamicPitchRad * 0.55 : 0;
    const torsoPitchRad = clampNumber(0.20 + 0.06 * speedNorm + pitchBrace, 0.12, 0.30);
    const floorboardY = 0.246 * spec.modelScale;
    const floorboardStanceX = 0.095 * spec.modelScale;
    const floorboardForwardZ = 0.015 * spec.modelScale;

    return {
      kind,
      blend,
      seatLiftY,
      seatBackOffsetZ,
      leanRollZ,
      steerAngleRad,
      torsoPitchRad,
      torsoYawRad,
      headLookYawRad,
      leftGripBodyLocal: {
        x: leftGripScooter.x,
        y: leftGripScooter.y - seatLiftY,
        z: leftGripScooter.z - seatBackOffsetZ,
      },
      rightGripBodyLocal: {
        x: rightGripScooter.x,
        y: rightGripScooter.y - seatLiftY,
        z: rightGripScooter.z - seatBackOffsetZ,
      },
      leftGripBarAxisLocal,
      rightGripBarAxisLocal,
      leftFootSoleBodyLocal: {
        x: floorboardStanceX,
        y: floorboardY - seatLiftY,
        z: floorboardForwardZ - seatBackOffsetZ,
      },
      rightFootSoleBodyLocal: {
        x: -floorboardStanceX,
        y: floorboardY - seatLiftY,
        z: floorboardForwardZ - seatBackOffsetZ,
      },
      leftFootPitchRad: 0,
      rightFootPitchRad: 0,
      leftFootYawRad: 0.06,
      rightFootYawRad: -0.06,
      fingerGripCurl: 0.94,
      pushPhase: 0,
      dipY: 0,
      supportHipX: -1.18,
      supportKneeX: 1.24,
      pushHipX: -1.18,
      pushKneeX: 1.24,
      pushFootX: 0,
      leftArmPitchX: -0.96 - steerAngleRad * 0.25,
      rightArmPitchX: -0.96 + steerAngleRad * 0.25,
      isPushing: false,
    };
  }

  // Push kick scooter: seamless blend between stopped-ready / coast-tuck / brake / active push cycle
  const stride = kickScooterStrideLengthM(Math.max(1.0, absSpeed));
  const pushPhase =
    params.pushPhase !== undefined
      ? ((params.pushPhase % 1) + 1) % 1
      : (((distanceM % stride) + stride) % stride) / stride;

  const isBraking = Boolean(params.isBraking && absSpeed > 0.35);
  const cruiseThreshold =
    params.cruiseSpeedThresholdMps ??
    SCOOTER_SPEED_CONFIG.push_kick_scooter.cruiseMaxMps *
      SCOOTER_SPEED_CONFIG.push_kick_scooter.cruiseLockRatio;
  const defaultPushActivity =
    isBraking || absSpeed < 0.22 || absSpeed >= cruiseThreshold
      ? 0
      : params.isThrottleActive === false && absSpeed > 0.35
        ? 0
        : clampNumber((absSpeed - 0.18) / 0.65, 0, 1);
  const pushActivity =
    params.pushActivity !== undefined ? clampNumber(params.pushActivity, 0, 1) : defaultPushActivity;

  const deckTopY = 0.228;
  const seatBackOffsetZ = spec.seatBackOffsetZ;

  // Base non-push pose (standing ready with right foot on ground if slow, tucked on rear deck if coasting, or rear-fender brake)
  const coastBlend = isBraking ? 0 : clampNumber((absSpeed - 0.25) / 0.55, 0, 1);
  let idleDipY = lerpNumber(0.22, 0.10, coastBlend);
  let idleRightSole: ScooterPoseVec3 = lerpVec3(
    { x: -0.27, y: 0.0, z: -0.04 },
    { x: -0.042, y: deckTopY, z: -0.28 },
    coastBlend,
  );
  const idleRightYaw = isBraking ? -0.04 : lerpNumber(-0.08, -0.22, coastBlend);
  let idleRightPitch = 0;
  if (isBraking) {
    idleDipY = 0.14;
    idleRightSole = { x: -0.008, y: 0.255, z: -0.35 };
    idleRightPitch = -0.24;
  }

  // Active biomechanical push cycle:
  // Sweep widens proportionally with speed (+Z = front plant -> -Z = strong rearward toe-off),
  // and all curves (dipY, torsoPitch, foot Z/Y/pitch, grounding weight) are C1-continuous at
  // both phase=0.0 and phase=0.44 to eliminate any vertical jolt or leg jitter.
  const pushSpeedNorm = clampNumber(
    absSpeed / SCOOTER_SPEED_CONFIG.push_kick_scooter.boostMaxMps,
    0,
    1,
  );
  const frontPlantZ = lerpNumber(0.30, 0.46, pushSpeedNorm);
  const backToeOffZ = lerpNumber(-0.56, -0.84, pushSpeedNorm);
  const recoveryLiftY = lerpNumber(0.24, 0.36, pushSpeedNorm);
  const contactPulse = pushPhase < 0.44 ? Math.sin((pushPhase / 0.44) * Math.PI) : 0;

  let pushDipY = 0.16;
  let pushRightZ = 0;
  let pushRightY = 0;
  let pushRightPitch = 0;
  let legHipX = 0;
  let legKneeX = 0.22;
  const isPushing = pushActivity > 0.05 && pushPhase < 0.44;
  let rightGroundedWeight = 0;

  if (pushPhase < 0.44) {
    const t = pushPhase / 0.44;
    // Smooth sine dip peaking at mid-push (0.16 at t=0 and t=1 -> zero boundary jolt)
    pushDipY = 0.16 + 0.13 * contactPulse;
    // Plant ahead (+Z) and sweep cleanly rearward (-Z) flat across asphalt y=0
    pushRightZ = lerpNumber(frontPlantZ, backToeOffZ, t);
    pushRightY = 0.0;
    // Heel-strike (+0.14) -> flat mid-stance (0) -> athletic ball/toe push-off (-0.46)
    if (t < 0.22) {
      pushRightPitch = lerpNumber(0.14, 0, t / 0.22);
    } else if (t < 0.62) {
      pushRightPitch = 0;
    } else {
      pushRightPitch = lerpNumber(0, -0.46, (t - 0.62) / 0.38);
    }
    legHipX = lerpNumber(-0.38, 0.48, t);
    legKneeX = lerpNumber(0.26, 0.12, t);
    rightGroundedWeight =
      pushActivity * smoothstep(0.0, 0.08, t) * (1 - smoothstep(0.92, 1.0, t));
  } else {
    const r = (pushPhase - 0.44) / 0.56;
    const arc = Math.sin(Math.PI * r);
    const swing = 0.5 - 0.5 * Math.cos(Math.PI * r);
    pushDipY = 0.16 - 0.05 * arc;
    // Lift off from rear toe-off (-Z) and swing forward in the air to front plant (+Z)
    pushRightZ = lerpNumber(backToeOffZ, frontPlantZ, swing);
    pushRightY = recoveryLiftY * arc;
    if (r < 0.5) {
      pushRightPitch = lerpNumber(-0.46, -0.06, r / 0.5);
    } else {
      pushRightPitch = lerpNumber(-0.06, 0.14, (r - 0.5) / 0.5);
    }
    legHipX = lerpNumber(0.48, -0.38, swing);
    legKneeX = 0.22 + 0.70 * arc;
    rightGroundedWeight = 0;
  }

  const dipY = lerpNumber(idleDipY, pushDipY, pushActivity);
  const seatLiftY = spec.seatLiftY - dipY;
  const pushGroundEase = 1 - 0.35 * contactPulse * pushActivity;
  const leanFactor =
    (0.18 + 0.12 * clampNumber(absSpeed / SCOOTER_SPEED_CONFIG.push_kick_scooter.cruiseMaxMps, 0, 1)) *
    pushGroundEase;
  const leanRollZ =
    params.dynamicLeanRollRad !== undefined
      ? clampNumber(params.dynamicLeanRollRad * pushGroundEase, -0.20, 0.20) * blend
      : clampNumber(-steerAngleRad * leanFactor, -0.10, 0.10) * blend;
  const yawRateNorm =
    params.yawRateRadPerSec !== undefined
      ? clampNumber(params.yawRateRadPerSec / 4.0, -1, 1)
      : 0;
  const torsoYawRad =
    params.yawRateRadPerSec !== undefined
      ? clampNumber(steerAngleRad * 0.35 + yawRateNorm * 0.12, -0.24, 0.24)
      : steerAngleRad * 0.45;
  const headLookYawRad =
    params.yawRateRadPerSec !== undefined
      ? clampNumber(steerAngleRad * 0.45 + yawRateNorm * 0.22, -0.38, 0.38)
      : steerAngleRad * 0.60;
  const torsoPitchRad = lerpNumber(0.06, 0.12, pushActivity) + 0.035 * contactPulse * pushActivity;

  const leftSoleScooter: ScooterPoseVec3 = { x: 0.032, y: deckTopY, z: 0.09 };
  const rightSoleScooter: ScooterPoseVec3 = lerpVec3(
    idleRightSole,
    { x: -0.27, y: pushRightY, z: pushRightZ },
    pushActivity,
  );
  const rightFootPitchRad = lerpNumber(idleRightPitch, pushRightPitch, pushActivity);

  // Convert ground-anchored foot coordinate when pushing near asphalt into rolled bodyGroup space
  const cosR = Math.cos(leanRollZ);
  const sinR = Math.sin(leanRollZ);
  let rightSoleX = rightSoleScooter.x;
  let rightSoleY = rightSoleScooter.y;
  if (rightGroundedWeight > 0.01) {
    // Undo lean roll around scooter ground y=0 so the pushing sneaker sole stays flat on road y=0
    const unleanedX = rightSoleScooter.x * cosR + rightSoleScooter.y * sinR;
    const unleanedY = -rightSoleScooter.x * sinR + rightSoleScooter.y * cosR;
    rightSoleX = lerpNumber(rightSoleScooter.x, unleanedX, rightGroundedWeight);
    rightSoleY = lerpNumber(rightSoleScooter.y, unleanedY, rightGroundedWeight);
  }

  return {
    kind,
    blend,
    seatLiftY,
    seatBackOffsetZ,
    leanRollZ,
    steerAngleRad,
    torsoPitchRad,
    torsoYawRad,
    headLookYawRad,
    leftGripBodyLocal: {
      x: leftGripScooter.x,
      y: leftGripScooter.y - seatLiftY,
      z: leftGripScooter.z - seatBackOffsetZ,
    },
    rightGripBodyLocal: {
      x: rightGripScooter.x,
      y: rightGripScooter.y - seatLiftY,
      z: rightGripScooter.z - seatBackOffsetZ,
    },
    leftGripBarAxisLocal,
    rightGripBarAxisLocal,
    leftFootSoleBodyLocal: {
      x: leftSoleScooter.x,
      y: leftSoleScooter.y - seatLiftY,
      z: leftSoleScooter.z - seatBackOffsetZ,
    },
    rightFootSoleBodyLocal: {
      x: rightSoleX,
      y: rightSoleY - seatLiftY,
      z: rightSoleScooter.z - seatBackOffsetZ,
    },
    leftFootPitchRad: 0,
    rightFootPitchRad,
    leftFootYawRad: 0.14,
    rightFootYawRad: lerpNumber(idleRightYaw, -0.04, pushActivity),
    fingerGripCurl: 0.90,
    pushPhase,
    dipY,
    supportHipX: lerpNumber(-0.24, -0.34, pushActivity),
    supportKneeX: lerpNumber(0.32, 0.56, pushActivity),
    pushHipX: lerpNumber(0.08, legHipX, pushActivity),
    pushKneeX: lerpNumber(0.24, legKneeX, pushActivity),
    pushFootX: rightFootPitchRad,
    leftArmPitchX: -0.92 - steerAngleRad * 0.25,
    rightArmPitchX: -0.92 + steerAngleRad * 0.25,
    isPushing,
  };
}
