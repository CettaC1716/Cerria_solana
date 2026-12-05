import { resolveNpcId } from './npcClosenessEngine';

/** Single tunable duration (seconds) an NPC lingers after a conversation closes. */
export const NPC_POST_INTERACTION_LINGER_DURATION_SEC = 25;

/** Pre-interaction attention window (seconds) when the player triggers an NPC pin/button. */
export const NPC_ATTENTION_PAUSE_DURATION_SEC = 5.5;

/** Player distance (meters) beyond which post-interaction linger ends early. */
export const NPC_POST_INTERACTION_LINGER_MAX_DIST_M = 15;

/** Player distance (meters) beyond which pre-interaction attention pause ends early. */
export const NPC_ATTENTION_PAUSE_MAX_DIST_M = 8;

/** Smooth yaw tracking turn rate (rad/s) while facing the player during linger. */
export const NPC_POST_INTERACTION_LINGER_TURN_RATE_RAD_S = 6.5;

export interface NpcPostInteractionLingerState {
  active: boolean;
  remainingSec: number;
  mode?: 'post_chat' | 'attention';
}

export interface NpcWaypointCoord {
  x: number;
  z: number;
}

export interface StepNpcPostInteractionLingerParams {
  state: NpcPostInteractionLingerState;
  npcId: string;
  wasTalking: boolean;
  isTalking: boolean;
  npcX: number;
  npcZ: number;
  npcYaw: number;
  playerX: number;
  playerZ: number;
  waypoints: readonly NpcWaypointCoord[];
  dt: number;
  /** True if another exclusive activity (walk-together, ride-together, pair pose) took over. */
  suppressedByActivity?: boolean;
  lingerDurationSec?: number;
  maxDistanceM?: number;
}

export interface StepNpcPostInteractionLingerResult {
  state: NpcPostInteractionLingerState;
  isLingering: boolean;
  endedThisFrame: boolean;
  endReason: 'none' | 'expired' | 'player_far' | 'suppressed';
  yaw: number;
  resumeWaypointIdx: number | null;
}

export function createIdleNpcLingerState(): NpcPostInteractionLingerState {
  return { active: false, remainingSec: 0 };
}

export function isNamedNpcEligibleForLinger(rawNpcId: string | null | undefined): boolean {
  return resolveNpcId(rawNpcId) !== null;
}

export function startNpcLingerState(
  durationSec = NPC_POST_INTERACTION_LINGER_DURATION_SEC,
): NpcPostInteractionLingerState {
  return {
    active: true,
    remainingSec: Math.max(0.1, durationSec),
    mode: 'post_chat',
  };
}

export function startNpcAttentionState(
  durationSec = NPC_ATTENTION_PAUSE_DURATION_SEC,
): NpcPostInteractionLingerState {
  return {
    active: true,
    remainingSec: Math.max(0.1, durationSec),
    mode: 'attention',
  };
}

/**
 * Starts or refreshes a brief attention pause when the player triggers an NPC
 * (radial pin hold/click, dock interact, [E] key, or direct click), preserving
 * any longer active post-chat linger window.
 */
export function triggerNpcAttentionPauseState(
  state: NpcPostInteractionLingerState,
  durationSec = NPC_ATTENTION_PAUSE_DURATION_SEC,
): NpcPostInteractionLingerState {
  if (
    state.active &&
    (state.mode ?? 'post_chat') === 'post_chat' &&
    state.remainingSec > durationSec
  ) {
    return state;
  }
  return startNpcAttentionState(durationSec);
}

/**
 * Resets the linger countdown back to the full duration when a new interaction
 * occurs (dialogue opened/re-interacted, gift given, or emotion reaction triggered).
 */
export function resetNpcLingerTimer(
  state: NpcPostInteractionLingerState,
  rawNpcId: string | null | undefined,
  durationSec = NPC_POST_INTERACTION_LINGER_DURATION_SEC,
): NpcPostInteractionLingerState {
  if (!isNamedNpcEligibleForLinger(rawNpcId)) return state;
  return startNpcLingerState(durationSec);
}

/**
 * Finds the index of the waypoint in `waypoints` nearest to `(npcX, npcZ)` so
 * the NPC resumes patrol smoothly without teleporting or backtracking across
 * the whole loop.
 */
export function findNearestWaypointIndex(
  waypoints: readonly NpcWaypointCoord[],
  npcX: number,
  npcZ: number,
): number {
  if (waypoints.length === 0) return 0;
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < waypoints.length; i++) {
    const dx = waypoints[i].x - npcX;
    const dz = waypoints[i].z - npcZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function stepYawTowardPlayer(
  currentYaw: number,
  npcX: number,
  npcZ: number,
  playerX: number,
  playerZ: number,
  dt: number,
): number {
  const dx = playerX - npcX;
  const dz = playerZ - npcZ;
  if (dx * dx + dz * dz < 1e-4) return currentYaw;
  const targetYaw = Math.atan2(-dz, dx);
  let diff = targetYaw - currentYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxStep = NPC_POST_INTERACTION_LINGER_TURN_RATE_RAD_S * Math.max(0, dt);
  return currentYaw + Math.max(-maxStep, Math.min(maxStep, diff));
}

/**
 * Advances per-client attention-pause & post-interaction linger state for an NPC.
 * - `attention` mode: pauses any triggered NPC facing the player (~5.5s) until an action begins or timer/distance expires.
 * - `post_chat` mode: holds a 25s linger when a dialogue with a named NPC closes.
 * - Resets/pauses cleanly while a dialogue is open.
 * - Ends early if the player moves away or an exclusive activity starts.
 * - Returns `resumeWaypointIdx` (nearest waypoint) on the exact frame pause/linger ends.
 */
export function stepNpcPostInteractionLinger(
  params: StepNpcPostInteractionLingerParams,
): StepNpcPostInteractionLingerResult {
  const {
    npcId,
    wasTalking,
    isTalking,
    npcX,
    npcZ,
    npcYaw,
    playerX,
    playerZ,
    waypoints,
    suppressedByActivity = false,
  } = params;
  const dt = Math.max(0, Math.min(0.25, params.dt));
  const durationSec = params.lingerDurationSec ?? NPC_POST_INTERACTION_LINGER_DURATION_SEC;
  const isAttentionMode = Boolean(params.state.active && params.state.mode === 'attention');
  const isNamedEligible = isNamedNpcEligibleForLinger(npcId);

  if (!isNamedEligible && !isAttentionMode) {
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: false,
      endReason: 'none',
      yaw: npcYaw,
      resumeWaypointIdx: null,
    };
  }

  if (suppressedByActivity) {
    const wasActive = params.state.active;
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: wasActive,
      endReason: wasActive ? 'suppressed' : 'none',
      yaw: npcYaw,
      resumeWaypointIdx: wasActive ? findNearestWaypointIndex(waypoints, npcX, npcZ) : null,
    };
  }

  // While a dialogue is open, the dialogue handler itself keeps the NPC facing the player;
  // keep the linger timer refreshed so closing the dialogue starts a full window.
  if (isTalking) {
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: false,
      endReason: 'none',
      yaw: npcYaw,
      resumeWaypointIdx: null,
    };
  }

  let current = params.state;

  // Dialogue just closed -> start fresh post-interaction linger window (named NPCs only)
  if (wasTalking && !isTalking) {
    current = isNamedEligible
      ? startNpcLingerState(durationSec)
      : createIdleNpcLingerState();
  }

  if (!current.active) {
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: false,
      endReason: 'none',
      yaw: npcYaw,
      resumeWaypointIdx: null,
    };
  }

  const maxDistM =
    params.maxDistanceM ??
    (current.mode === 'attention'
      ? NPC_ATTENTION_PAUSE_MAX_DIST_M
      : NPC_POST_INTERACTION_LINGER_MAX_DIST_M);
  const distToPlayer = Math.hypot(playerX - npcX, playerZ - npcZ);
  if (distToPlayer > maxDistM) {
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: true,
      endReason: 'player_far',
      yaw: npcYaw,
      resumeWaypointIdx: findNearestWaypointIndex(waypoints, npcX, npcZ),
    };
  }

  const nextRemaining = current.remainingSec - dt;
  if (nextRemaining <= 0) {
    return {
      state: createIdleNpcLingerState(),
      isLingering: false,
      endedThisFrame: true,
      endReason: 'expired',
      yaw: npcYaw,
      resumeWaypointIdx: findNearestWaypointIndex(waypoints, npcX, npcZ),
    };
  }

  const nextYaw = stepYawTowardPlayer(npcYaw, npcX, npcZ, playerX, playerZ, dt);
  return {
    state: {
      active: true,
      remainingSec: nextRemaining,
      mode: current.mode ?? 'post_chat',
    },
    isLingering: true,
    endedThisFrame: false,
    endReason: 'none',
    yaw: nextYaw,
    resumeWaypointIdx: null,
  };
}
