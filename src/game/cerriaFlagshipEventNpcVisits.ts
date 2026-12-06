import type { CityAmbientNpcWaypoint } from './cerriaRules';

/**
 * Special event flag scoped specifically to the CoinGecko x Solana Hackathon District
 * on Block-NW lots N-01 & N-02. Set to `false` after the event concludes to disable
 * periodic citizen visits cleanly without touching base NPC schedules.
 */
export const SOLANA_COINGECKO_EVENT_NPC_VISITS_ENABLED = true;

export type FlagshipEventNpcVisitPhase =
  | 'at_post'
  | 'walking_to_event'
  | 'visiting_event'
  | 'returning_to_post';

export interface FlagshipEventVisitSpot {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Facing angle using Cerria convention: fwdX = cos(yaw), fwdZ = -sin(yaw) (Math.PI/2 faces North). */
  readonly yaw: number;
  readonly pavilion: 'coingecko' | 'solana' | 'courtyard';
  readonly label: string;
}

/**
 * Collision-audited walkable sidewalk & courtyard viewing spots around Lot N-01 (CoinGecko)
 * and Lot N-02 (Solana). Every spot sits cleanly on the South Tram Sidewalk, Avenue Sidewalk,
 * or Courtyard Passage outside building OBB colliders and off asphalt roadways.
 */
export const FLAGSHIP_EVENT_VISIT_SPOTS: readonly FlagshipEventVisitSpot[] = [
  {
    id: 'cg_south_promenade',
    x: -41.5,
    z: -59.1,
    yaw: Math.PI / 2,
    pavilion: 'coingecko',
    label: 'COINGECKO RWA EVENT',
  },
  {
    id: 'sol_south_promenade',
    x: -18.5,
    z: -59.1,
    yaw: Math.PI / 2,
    pavilion: 'solana',
    label: 'SOLANA FLAGSHIP EVENT',
  },
  {
    id: 'gateway_arch_promenade',
    x: -30.0,
    z: -59.0,
    yaw: Math.PI / 2,
    pavilion: 'courtyard',
    label: 'COINGECKO × SOLANA EXPO',
  },
  {
    id: 'cg_west_sidewalk',
    x: -52.2,
    z: -70.3,
    yaw: 0,
    pavilion: 'coingecko',
    label: 'COINGECKO RWA PAVILION',
  },
  {
    id: 'sol_central_sidewalk',
    x: -7.8,
    z: -70.3,
    yaw: Math.PI,
    pavilion: 'solana',
    label: 'SOLANA FLAGSHIP STORE',
  },
  {
    id: 'courtyard_walk',
    x: -30.0,
    z: -67.5,
    yaw: Math.PI * 0.78,
    pavilion: 'courtyard',
    label: 'SOLANA × COINGECKO COURTYARD',
  },
] as const;

interface NpcEventProfile {
  readonly initialCooldownSec: number;
  readonly repeatCooldownMinSec: number;
  readonly repeatCooldownMaxSec: number;
  readonly visitDurationSec: number;
  readonly preferredSpotIds: readonly string[];
}

const NPC_EVENT_PROFILES: Readonly<Record<string, NpcEventProfile>> = {
  // Kenji patrols North Shopping Blvd right next to Lot N-02 — arrives first!
  citizen_kenji: {
    initialCooldownSec: 2.0,
    repeatCooldownMinSec: 52.0,
    repeatCooldownMaxSec: 68.0,
    visitDurationSec: 26.0,
    preferredSpotIds: ['sol_south_promenade', 'sol_central_sidewalk', 'gateway_arch_promenade'],
  },
  // Bima walks along West/North Shopping Ave right past Lot N-01 — arrives early!
  citizen_bima: {
    initialCooldownSec: 3.5,
    repeatCooldownMinSec: 56.0,
    repeatCooldownMaxSec: 74.0,
    visitDurationSec: 28.0,
    preferredSpotIds: ['cg_south_promenade', 'gateway_arch_promenade', 'courtyard_walk'],
  },
  // Post-bound district managers (Hana & Nadia) stay stationed at their respective West Plaza & Central Plaza posts.
  // Tari visits during her outdoor breaks (yields automatically if inside Glasshouse Cafe)
  citizen_tari: {
    initialCooldownSec: 36.0,
    repeatCooldownMinSec: 78.0,
    repeatCooldownMaxSec: 98.0,
    visitDurationSec: 24.0,
    preferredSpotIds: ['gateway_arch_promenade', 'cg_south_promenade', 'sol_south_promenade'],
  },
  // Beach Club citizens rotate in later in the cycle and return to their East posts
  city_plaza_raka: {
    initialCooldownSec: 58.0,
    repeatCooldownMinSec: 90.0,
    repeatCooldownMaxSec: 115.0,
    visitDurationSec: 24.0,
    preferredSpotIds: ['sol_central_sidewalk', 'sol_south_promenade', 'courtyard_walk'],
  },
  citizen_mira: {
    initialCooldownSec: 82.0,
    repeatCooldownMinSec: 95.0,
    repeatCooldownMaxSec: 120.0,
    visitDurationSec: 26.0,
    preferredSpotIds: ['courtyard_walk', 'sol_south_promenade', 'gateway_arch_promenade'],
  },
};

export interface FlagshipEventNpcVisitRecord {
  npcId: string;
  phase: FlagshipEventNpcVisitPhase;
  cooldownSec: number;
  visitRemainingSec: number;
  walkElapsedSec: number;
  spotId: string | null;
  startX: number;
  startZ: number;
  returnX: number;
  returnZ: number;
  returnWaypointIdx: number;
  visitCount: number;
}

export interface FlagshipEventNpcVisitSchedulerState {
  enabled: boolean;
  maxConcurrentVisitors: number;
  records: Map<string, FlagshipEventNpcVisitRecord>;
}

export interface StepFlagshipEventNpcVisitInput {
  scheduler: FlagshipEventNpcVisitSchedulerState;
  npcId: string;
  npcX: number;
  npcZ: number;
  npcYaw: number;
  currentWaypointIdx: number;
  homeWaypoints: readonly CityAmbientNpcWaypoint[];
  dt: number;
  timeSec: number;
  /** True when the NPC is currently in dialogue or post-dialogue linger (pauses visit countdown without aborting). */
  isPausedByDialogue: boolean;
  /** True when the NPC is unavailable for autonomous event visits (lead-to, walk/ride/sit/paired, inside cafe, warzone). */
  isBlockedByHigherPriority: boolean;
}

export interface StepFlagshipEventNpcVisitResult {
  phase: FlagshipEventNpcVisitPhase;
  /** Non-null when walking to the event or returning to post; feed into `stepCityAmbientNpcSchedule`. */
  overrideWaypoints: readonly CityAmbientNpcWaypoint[] | null;
  /** Non-null when actively admiring the event on-site (`visiting_event`). */
  visitingHold: {
    yaw: number;
    statusLabel: string;
  } | null;
  /** True on the exact frame a walking leg begins so caller clears stale `navPath` & `pauseTimer`. */
  resetNavThisFrame: boolean;
  /** Non-null on the exact frame the NPC finishes returning to their post so caller restores normal patrol index. */
  restoredPostWaypointIdx: number | null;
}

const ARRIVAL_TO_EVENT_RADIUS_M = 1.9;
const ARRIVAL_TO_POST_RADIUS_M = 2.6;
const MAX_WALK_LEG_SEC = 115.0;

export function createFlagshipEventNpcVisitScheduler(options?: {
  enabled?: boolean;
  maxConcurrentVisitors?: number;
}): FlagshipEventNpcVisitSchedulerState {
  const records = new Map<string, FlagshipEventNpcVisitRecord>();
  for (const [npcId, profile] of Object.entries(NPC_EVENT_PROFILES)) {
    records.set(npcId, {
      npcId,
      phase: 'at_post',
      cooldownSec: profile.initialCooldownSec,
      visitRemainingSec: 0,
      walkElapsedSec: 0,
      spotId: null,
      startX: 0,
      startZ: 0,
      returnX: 0,
      returnZ: 0,
      returnWaypointIdx: 0,
      visitCount: 0,
    });
  }
  return {
    enabled: options?.enabled ?? SOLANA_COINGECKO_EVENT_NPC_VISITS_ENABLED,
    maxConcurrentVisitors: options?.maxConcurrentVisitors ?? 3,
    records,
  };
}

function getSpotById(spotId: string | null): FlagshipEventVisitSpot | null {
  if (!spotId) return null;
  return FLAGSHIP_EVENT_VISIT_SPOTS.find((s) => s.id === spotId) ?? null;
}

function countActiveEventVisitors(scheduler: FlagshipEventNpcVisitSchedulerState): number {
  let count = 0;
  for (const rec of scheduler.records.values()) {
    if (rec.phase === 'walking_to_event' || rec.phase === 'visiting_event') {
      count++;
    }
  }
  return count;
}

function pickAvailableEventSpot(
  scheduler: FlagshipEventNpcVisitSchedulerState,
  npcId: string,
  visitCount: number,
): FlagshipEventVisitSpot | null {
  const occupied = new Set<string>();
  for (const rec of scheduler.records.values()) {
    if (
      rec.npcId !== npcId &&
      rec.spotId &&
      (rec.phase === 'walking_to_event' || rec.phase === 'visiting_event')
    ) {
      occupied.add(rec.spotId);
    }
  }

  const profile = NPC_EVENT_PROFILES[npcId];
  if (profile && profile.preferredSpotIds.length > 0) {
    // Rotate preferred spot each visit so citizens explore both pavilions & courtyard over time
    const prefLen = profile.preferredSpotIds.length;
    for (let offset = 0; offset < prefLen; offset++) {
      const candidateId = profile.preferredSpotIds[(visitCount + offset) % prefLen];
      if (!occupied.has(candidateId)) {
        const spot = getSpotById(candidateId);
        if (spot) return spot;
      }
    }
  }

  for (let i = 0; i < FLAGSHIP_EVENT_VISIT_SPOTS.length; i++) {
    const spot = FLAGSHIP_EVENT_VISIT_SPOTS[(visitCount + i) % FLAGSHIP_EVENT_VISIT_SPOTS.length];
    if (!occupied.has(spot.id)) return spot;
  }
  return null;
}

function computeNextCooldownSec(profile: NpcEventProfile, visitCount: number): number {
  const span = Math.max(0, profile.repeatCooldownMaxSec - profile.repeatCooldownMinSec);
  const frac = ((visitCount * 37) % 100) / 100;
  return profile.repeatCooldownMinSec + span * frac;
}

function smoothTurnYaw(currentYaw: number, targetYaw: number, maxStepRad: number): number {
  let d = targetYaw - currentYaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return currentYaw + Math.max(-maxStepRad, Math.min(maxStepRad, d));
}

/**
 * Advances one real Cerria citizen's Solana x CoinGecko event visit state machine:
 * `at_post` -> `walking_to_event` -> `visiting_event` -> `returning_to_post` -> `at_post`.
 */
export function stepFlagshipEventNpcVisit(
  input: StepFlagshipEventNpcVisitInput,
): StepFlagshipEventNpcVisitResult {
  const { scheduler, npcId, npcX, npcZ, npcYaw, currentWaypointIdx, homeWaypoints, timeSec } = input;
  const dt = Math.max(0, Math.min(0.25, Number.isFinite(input.dt) ? input.dt : 0));

  const rec = scheduler.records.get(npcId);
  const profile = NPC_EVENT_PROFILES[npcId];

  if (!scheduler.enabled || !rec || !profile) {
    return {
      phase: 'at_post',
      overrideWaypoints: null,
      visitingHold: null,
      resetNavThisFrame: false,
      restoredPostWaypointIdx: null,
    };
  }

  // Higher-priority player interactions or interior shifts immediately release event visits
  if (input.isBlockedByHigherPriority) {
    if (rec.phase !== 'at_post') {
      rec.phase = 'at_post';
      rec.spotId = null;
      rec.visitRemainingSec = 0;
      rec.walkElapsedSec = 0;
      rec.cooldownSec = computeNextCooldownSec(profile, rec.visitCount + 1);
    }
    return {
      phase: 'at_post',
      overrideWaypoints: null,
      visitingHold: null,
      resetNavThisFrame: false,
      restoredPostWaypointIdx: null,
    };
  }

  // 1) Normal duty at post: tick down cooldown until ready to visit the event
  if (rec.phase === 'at_post') {
    if (!input.isPausedByDialogue) {
      rec.cooldownSec = Math.max(0, rec.cooldownSec - dt);
    }
    if (
      rec.cooldownSec <= 0 &&
      !input.isPausedByDialogue &&
      homeWaypoints.length > 0 &&
      countActiveEventVisitors(scheduler) < scheduler.maxConcurrentVisitors
    ) {
      const chosenSpot = pickAvailableEventSpot(scheduler, npcId, rec.visitCount);
      if (chosenSpot) {
        const safePostIdx =
          ((currentWaypointIdx % homeWaypoints.length) + homeWaypoints.length) %
          homeWaypoints.length;
        const postWp = homeWaypoints[safePostIdx];
        rec.phase = 'walking_to_event';
        rec.spotId = chosenSpot.id;
        rec.startX = npcX;
        rec.startZ = npcZ;
        rec.returnX = postWp.x;
        rec.returnZ = postWp.z;
        rec.returnWaypointIdx = safePostIdx;
        rec.walkElapsedSec = 0;
        rec.visitRemainingSec = profile.visitDurationSec;

        return {
          phase: 'walking_to_event',
          overrideWaypoints: [
            {
              x: rec.startX,
              z: rec.startZ,
              durationSec: 0,
              activity: 'walk_patrol',
              label: `HEADING TO ${chosenSpot.label}`,
            },
            {
              x: chosenSpot.x,
              z: chosenSpot.z,
              yaw: chosenSpot.yaw,
              durationSec: profile.visitDurationSec,
              activity: 'sightseeing',
              label: chosenSpot.label,
            },
          ],
          visitingHold: null,
          resetNavThisFrame: true,
          restoredPostWaypointIdx: null,
        };
      }
    }

    return {
      phase: 'at_post',
      overrideWaypoints: null,
      visitingHold: null,
      resetNavThisFrame: false,
      restoredPostWaypointIdx: null,
    };
  }

  // 2) Walking via Cerria's A* pedestrian NavGrid to the event spot
  if (rec.phase === 'walking_to_event') {
    const spot = getSpotById(rec.spotId);
    if (!spot) {
      rec.phase = 'at_post';
      rec.cooldownSec = computeNextCooldownSec(profile, rec.visitCount + 1);
      return {
        phase: 'at_post',
        overrideWaypoints: null,
        visitingHold: null,
        resetNavThisFrame: true,
        restoredPostWaypointIdx: rec.returnWaypointIdx,
      };
    }

    if (!input.isPausedByDialogue) {
      rec.walkElapsedSec += dt;
    }

    const distToSpot = Math.hypot(spot.x - npcX, spot.z - npcZ);
    if (distToSpot <= ARRIVAL_TO_EVENT_RADIUS_M) {
      rec.phase = 'visiting_event';
      rec.walkElapsedSec = 0;
      rec.visitRemainingSec = profile.visitDurationSec;
      return {
        phase: 'visiting_event',
        overrideWaypoints: null,
        visitingHold: {
          yaw: smoothTurnYaw(npcYaw, spot.yaw, 5.5 * Math.max(dt, 0.016)),
          statusLabel: spot.label,
        },
        resetNavThisFrame: false,
        restoredPostWaypointIdx: null,
      };
    }

    if (rec.walkElapsedSec > MAX_WALK_LEG_SEC) {
      // Gracefully head back to post if blocked too long
      rec.phase = 'returning_to_post';
      rec.startX = npcX;
      rec.startZ = npcZ;
      rec.walkElapsedSec = 0;
      return {
        phase: 'returning_to_post',
        overrideWaypoints: [
          {
            x: rec.startX,
            z: rec.startZ,
            durationSec: 0,
            activity: 'walk_patrol',
            label: 'RETURNING TO POST',
          },
          {
            x: rec.returnX,
            z: rec.returnZ,
            durationSec: 4.0,
            activity: 'walk_patrol',
            label: 'RETURNING TO POST',
          },
        ],
        visitingHold: null,
        resetNavThisFrame: true,
        restoredPostWaypointIdx: null,
      };
    }

    return {
      phase: 'walking_to_event',
      overrideWaypoints: [
        {
          x: rec.startX,
          z: rec.startZ,
          durationSec: 0,
          activity: 'walk_patrol',
          label: `HEADING TO ${spot.label}`,
        },
        {
          x: spot.x,
          z: spot.z,
          yaw: spot.yaw,
          durationSec: profile.visitDurationSec,
          activity: 'sightseeing',
          label: spot.label,
        },
      ],
      visitingHold: null,
      resetNavThisFrame: false,
      restoredPostWaypointIdx: null,
    };
  }

  // 3) Visiting the event on-site: admire murals, pavilions & courtyard, then return to post
  if (rec.phase === 'visiting_event') {
    const spot = getSpotById(rec.spotId);
    if (!input.isPausedByDialogue) {
      rec.visitRemainingSec = Math.max(0, rec.visitRemainingSec - dt);
    }

    if (rec.visitRemainingSec <= 0 || !spot) {
      rec.phase = 'returning_to_post';
      rec.spotId = null;
      rec.startX = npcX;
      rec.startZ = npcZ;
      rec.walkElapsedSec = 0;
      rec.visitCount += 1;
      return {
        phase: 'returning_to_post',
        overrideWaypoints: [
          {
            x: rec.startX,
            z: rec.startZ,
            durationSec: 0,
            activity: 'walk_patrol',
            label: 'RETURNING TO POST',
          },
          {
            x: rec.returnX,
            z: rec.returnZ,
            durationSec: 4.0,
            activity: 'walk_patrol',
            label: 'RETURNING TO POST',
          },
        ],
        visitingHold: null,
        resetNavThisFrame: true,
        restoredPostWaypointIdx: null,
      };
    }

    // Gentle sightseeing head/body look sweep toward the pavilion & courtyard
    const gazeSway = Math.sin(timeSec * 0.7 + rec.visitCount * 1.7) * 0.24;
    const nextYaw = smoothTurnYaw(npcYaw, spot.yaw + gazeSway, 4.2 * Math.max(dt, 0.016));

    return {
      phase: 'visiting_event',
      overrideWaypoints: null,
      visitingHold: {
        yaw: nextYaw,
        statusLabel: spot.label,
      },
      resetNavThisFrame: false,
      restoredPostWaypointIdx: null,
    };
  }

  // 4) Returning via A* pedestrian NavGrid back to the citizen's own post
  if (!input.isPausedByDialogue) {
    rec.walkElapsedSec += dt;
  }
  const distToPost = Math.hypot(rec.returnX - npcX, rec.returnZ - npcZ);
  if (distToPost <= ARRIVAL_TO_POST_RADIUS_M || rec.walkElapsedSec > MAX_WALK_LEG_SEC) {
    const restoredIdx = rec.returnWaypointIdx;
    rec.phase = 'at_post';
    rec.spotId = null;
    rec.walkElapsedSec = 0;
    rec.visitRemainingSec = 0;
    rec.cooldownSec = computeNextCooldownSec(profile, rec.visitCount);
    return {
      phase: 'at_post',
      overrideWaypoints: null,
      visitingHold: null,
      resetNavThisFrame: true,
      restoredPostWaypointIdx: restoredIdx,
    };
  }

  return {
    phase: 'returning_to_post',
    overrideWaypoints: [
      {
        x: rec.startX,
        z: rec.startZ,
        durationSec: 0,
        activity: 'walk_patrol',
        label: 'RETURNING TO POST',
      },
      {
        x: rec.returnX,
        z: rec.returnZ,
        durationSec: 4.0,
        activity: 'walk_patrol',
        label: 'RETURNING TO POST',
      },
    ],
    visitingHold: null,
    resetNavThisFrame: false,
    restoredPostWaypointIdx: null,
  };
}
