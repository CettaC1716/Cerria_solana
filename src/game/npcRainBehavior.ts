import type {
  CityAmbientNpcWaypoint,
  RainIntensityTier,
  WeatherConditionKey,
} from './cerriaRules';
import { isHighTierMerchantNpc, resolveNpcId } from './npcClosenessEngine';
import { resolveNpcScheduledWaypoint } from './npcTogetherness';

/**
 * NPC Rain Shelter & Umbrella Behavior Rules (Deterministic)
 * =========================================================
 * Coordinates rainy-weather citizen routines across Cerria without LLM calls:
 * - Light Rain (`weatherCondition === 'hujan' && rainIntensityTier === 'ringan'`):
 *   Roaming citizens keep moving briskly (`<= 2.2 m/s`, `moveMode: 'walk'`),
 *   hold a 3D umbrella overhead, and skip uncovered `sit_relax` bench stops.
 * - Heavy Rain (`weatherCondition === 'hujan' && rainIntensityTier === 'deras'`):
 *   Outdoor event sightseeing pauses; roaming citizens A*-route with umbrella
 *   to the nearest conflict-free covered shelter bay (`RAIN_SHELTER_SPOTS`),
 *   then fold/hide the umbrella once standing under roof cover (`!isMoving`).
 * - Post-Locked Keepers (`hana`, `nadia`, and `kai` while `shiftKind === 'work'`):
 *   Stay anchored at their duty posts in all weather with hands free.
 */

export interface RainShelterBay {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface RainShelterSpot {
  readonly id: string;
  readonly label: string;
  readonly district: string;
  readonly coverCenter: { readonly x: number; readonly z: number };
  readonly coverRadiusM: number;
  readonly bays: readonly [RainShelterBay, RainShelterBay];
}

/**
 * Collision-audited & A* pedestrian NavGrid reachable covered shelter bays
 * beneath Cerria's tram shelters, cafe awnings, boutique arcades, casino foyer,
 * and beachfront pergola.
 */
export const RAIN_SHELTER_SPOTS: readonly RainShelterSpot[] = [
  {
    id: 'halte_west_plaza',
    label: 'Halte Trem West Plaza',
    district: 'west_plaza',
    coverCenter: { x: -58.2, z: 8.5 },
    coverRadiusM: 2.3,
    bays: [
      { x: -58.2, z: 7.6, yaw: Math.PI },
      { x: -58.2, z: 9.4, yaw: Math.PI },
    ],
  },
  {
    id: 'glasshouse_cafe_cover',
    label: 'Glasshouse Cafe Awning',
    district: 'glasshouse_cafe',
    coverCenter: { x: -91.5, z: 21.6 },
    coverRadiusM: 2.3,
    bays: [
      { x: -90.55, z: 22.15, yaw: -Math.PI / 2 },
      { x: -92.5, z: 21.0, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'grand_casino_foyer',
    label: 'Grand Casino Porte-Cochere',
    district: 'grand_casino',
    coverCenter: { x: -77.2, z: -69.5 },
    coverRadiusM: 2.5,
    bays: [
      { x: -77.2, z: -70.6, yaw: 0 },
      { x: -77.2, z: -68.4, yaw: 0 },
    ],
  },
  {
    id: 'halte_north_residence',
    label: 'Halte Trem North Residence',
    district: 'north_residence',
    coverCenter: { x: -0.7, z: -40.3 },
    coverRadiusM: 2.3,
    bays: [
      { x: 0.2, z: -40.3, yaw: -Math.PI / 2 },
      { x: -1.6, z: -40.3, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'halte_south_residence',
    label: 'Halte Trem South Residence',
    district: 'south_residence',
    coverCenter: { x: -36.4, z: 40.3 },
    coverRadiusM: 2.3,
    bays: [
      { x: -33.2, z: 40.3, yaw: Math.PI / 2 },
      { x: -39.6, z: 40.3, yaw: Math.PI / 2 },
    ],
  },
  {
    id: 'halte_beachfront_harbor',
    label: 'Halte Trem Harbor',
    district: 'east_harbor',
    coverCenter: { x: 58.2, z: 25.3 },
    coverRadiusM: 2.3,
    bays: [
      { x: 58.2, z: 24.4, yaw: 0 },
      { x: 58.2, z: 26.2, yaw: 0 },
    ],
  },
  {
    id: 'central_plaza_boutique_cover',
    label: 'Central Plaza Vintage Cafe Awning',
    district: 'central_plaza',
    coverCenter: { x: 13.4, z: -0.7 },
    coverRadiusM: 2.0,
    bays: [
      { x: 13.4, z: 0.2, yaw: 0 },
      { x: 13.4, z: -1.6, yaw: 0 },
    ],
  },
  {
    id: 'central_plaza_salon_cover',
    label: 'Glow Studio Arcade',
    district: 'central_plaza',
    coverCenter: { x: 28.6, z: 7.6 },
    coverRadiusM: 2.0,
    bays: [
      { x: 29.5, z: 7.6, yaw: -Math.PI / 2 },
      { x: 27.7, z: 7.6, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'beach_pergola_pavilion',
    label: 'Beachfront Pergola Pavilion',
    district: 'east_beach',
    coverCenter: { x: 87.5, z: 88.0 },
    coverRadiusM: 2.8,
    bays: [
      { x: 87.5, z: 86.0, yaw: 0 },
      { x: 87.5, z: 90.0, yaw: 0 },
    ],
  },
  {
    id: 'beach_club_cocktail_bar_cover',
    label: 'Beach Club Cocktail Bar Canopy',
    district: 'east_beach',
    coverCenter: { x: 98.8, z: 38.2 },
    coverRadiusM: 2.5,
    bays: [
      { x: 99.3, z: 38.2, yaw: 0.0 },
      { x: 98.4, z: 40.0, yaw: 0.0 },
    ],
  },
] as const;

const BAY_INDEX_BY_NPC: Readonly<Record<string, 0 | 1>> = {
  kenji: 0,
  citizen_kenji: 0,
  bima: 1,
  citizen_bima: 1,
  mira: 0,
  citizen_mira: 0,
  raka: 1,
  city_plaza_raka: 1,
  tari: 0,
  citizen_tari: 0,
  kai: 1,
  npc_kai: 1,
};

function hashNpcBayIndex(npcId: string): 0 | 1 {
  const normalized = npcId.trim().toLowerCase();
  if (normalized in BAY_INDEX_BY_NPC) {
    return BAY_INDEX_BY_NPC[normalized];
  }
  let acc = 0;
  for (let i = 0; i < normalized.length; i++) {
    acc = (acc * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return (acc % 2) as 0 | 1;
}

export function getRainShelterById(spotId: string | null | undefined): RainShelterSpot | null {
  if (!spotId) return null;
  for (let i = 0; i < RAIN_SHELTER_SPOTS.length; i++) {
    if (RAIN_SHELTER_SPOTS[i].id === spotId) {
      return RAIN_SHELTER_SPOTS[i];
    }
  }
  return null;
}

export function getRainShelterBayForNpc(spot: RainShelterSpot, npcId: string): RainShelterBay {
  return spot.bays[hashNpcBayIndex(npcId)];
}

/**
 * Returns true if world coordinate `(x, z)` is dry underneath one of Cerria's
 * verified covered roofs, tram halts, awnings, or pavilions.
 */
export function isPointUnderRainShelterCover(x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  for (let i = 0; i < RAIN_SHELTER_SPOTS.length; i++) {
    const spot = RAIN_SHELTER_SPOTS[i];
    if (Math.hypot(x - spot.coverCenter.x, z - spot.coverCenter.z) <= spot.coverRadiusM) {
      return true;
    }
    for (let b = 0; b < spot.bays.length; b++) {
      const bay = spot.bays[b];
      if (Math.hypot(x - bay.x, z - bay.z) <= 1.25) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Station keepers who hold their sheltered storefront / pier work post during rain:
 * - Hana & Nadia: 24/7 work post locked (`isHighTierMerchantNpc`)
 * - Kai: post-locked during his `'work'` shifts (`06:00-15:00` and `21:00-06:00`),
 *   free to use umbrella & shelter during his `'off_duty'` break (`15:00-21:00`).
 */
export function isNpcPostLockedForRain(rawNpcId: string, worldClockHour: number): boolean {
  const canonical = resolveNpcId(rawNpcId);
  if (!canonical) return false;
  if (isHighTierMerchantNpc(canonical)) return true;
  if (canonical === 'kai') {
    const scheduled = resolveNpcScheduledWaypoint('kai', worldClockHour);
    return (scheduled?.slot.shiftKind ?? 'work') === 'work';
  }
  if (canonical === 'mira') {
    const scheduled = resolveNpcScheduledWaypoint('mira', worldClockHour);
    return (
      scheduled?.anchor.id === 'beach_club_cocktail_bar' &&
      (scheduled.slot.shiftKind ?? 'work') === 'work'
    );
  }
  return false;
}

/**
 * Resolves a sticky, conflict-free covered shelter spot for a roaming citizen in heavy rain.
 */
export function resolveNpcRainShelterSpot(params: {
  npcId: string;
  npcX: number;
  npcZ: number;
  stickyShelterId?: string | null;
}): RainShelterSpot {
  const sticky = getRainShelterById(params.stickyShelterId);
  if (sticky) return sticky;

  const canonical = resolveNpcId(params.npcId);
  if (canonical === 'tari' && params.npcX < 10) {
    const cafeCover = getRainShelterById('glasshouse_cafe_cover');
    if (cafeCover) return cafeCover;
  }

  let best = RAIN_SHELTER_SPOTS[0];
  let bestDistSq = Infinity;
  for (let i = 0; i < RAIN_SHELTER_SPOTS.length; i++) {
    const spot = RAIN_SHELTER_SPOTS[i];
    const dx = spot.coverCenter.x - params.npcX;
    const dz = spot.coverCenter.z - params.npcZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = spot;
    }
  }
  return best;
}

export type NpcRainScheduleMode = 'clear' | 'post_locked' | 'light_rain_roam' | 'heavy_rain_shelter';

export interface RainAdjustedScheduleResult {
  readonly waypoints: CityAmbientNpcWaypoint[];
  readonly activeShelterId: string | null;
  readonly rainMode: NpcRainScheduleMode;
}

function toLightRainWalkingWaypoint(wp: CityAmbientNpcWaypoint): CityAmbientNpcWaypoint {
  const briskSpeed = Math.min(2.2, Math.max(1.85, (wp.speedMps ?? 1.55) * 1.25));
  const covered = isPointUnderRainShelterCover(wp.x, wp.z);
  const wasOpenBench = wp.activity === 'sit_relax' && !covered;
  return {
    ...wp,
    moveMode: 'walk',
    speedMps: briskSpeed,
    activity: wasOpenBench ? 'sightseeing' : wp.activity,
    seatLiftY: wasOpenBench ? undefined : wp.seatLiftY,
    durationSec: Math.min(wp.durationSec ?? 22, 16),
    label: wasOpenBench
      ? `${wp.label ?? 'City Stroll'} · Passing Through Rain`
      : wp.label,
  };
}

/**
 * Adjusts an NPC's active waypoint schedule based on weather condition & rain intensity:
 * - Non-rain (`weatherCondition !== 'hujan'`): preserves `baseWaypoints` untouched.
 * - Post-locked (`hana`, `nadia`, on-duty `kai`): preserves `baseWaypoints` untouched.
 * - Light rain (`ringan`): skips uncovered `sit_relax` bench stops when alternate stops exist
 *   (or converts solo bench stops to standing rain-umbrella stops), keeps `moveMode: 'walk'` <= 2.2 m/s.
 * - Heavy rain (`deras`): directs roaming NPCs to their assigned covered bay in `RAIN_SHELTER_SPOTS`.
 */
export function resolveRainAdjustedNpcSchedule(params: {
  npcId: string;
  npcX: number;
  npcZ: number;
  baseWaypoints: readonly CityAmbientNpcWaypoint[];
  weatherCondition: WeatherConditionKey;
  rainIntensityTier: RainIntensityTier;
  worldClockHour: number;
  stickyShelterId?: string | null;
}): RainAdjustedScheduleResult {
  const {
    npcId,
    npcX,
    npcZ,
    baseWaypoints,
    weatherCondition,
    rainIntensityTier,
    worldClockHour,
    stickyShelterId,
  } = params;

  if (weatherCondition !== 'hujan') {
    return {
      waypoints: [...baseWaypoints],
      activeShelterId: null,
      rainMode: 'clear',
    };
  }

  if (isNpcPostLockedForRain(npcId, worldClockHour)) {
    return {
      waypoints: [...baseWaypoints],
      activeShelterId: null,
      rainMode: 'post_locked',
    };
  }

  if (rainIntensityTier === 'ringan') {
    const dryOrActive = baseWaypoints.filter(
      (wp) => wp.activity !== 'sit_relax' || isPointUnderRainShelterCover(wp.x, wp.z),
    );
    const source = dryOrActive.length >= 2 ? dryOrActive : baseWaypoints;
    return {
      waypoints: source.map(toLightRainWalkingWaypoint),
      activeShelterId: null,
      rainMode: 'light_rain_roam',
    };
  }

  // Heavy rain ('deras'): A*-navigate to nearest conflict-free covered shelter bay
  const spot = resolveNpcRainShelterSpot({
    npcId,
    npcX,
    npcZ,
    stickyShelterId,
  });
  const bay = getRainShelterBayForNpc(spot, npcId);
  const shelterWp: CityAmbientNpcWaypoint = {
    x: bay.x,
    z: bay.z,
    yaw: bay.yaw,
    activity: 'sightseeing',
    moveMode: 'walk',
    speedMps: 2.05,
    durationSec: 36.0,
    label: `Sheltering from Rain · ${spot.label}`,
  };
  return {
    waypoints: [shelterWp, { ...shelterWp }],
    activeShelterId: spot.id,
    rainMode: 'heavy_rain_shelter',
  };
}

/**
 * Single source of truth for whether an NPC should visually hold the 3D umbrella
 * in their Right Hand on the current frame.
 */
export function shouldNpcHoldUmbrellaNow(params: {
  npcId: string;
  x: number;
  z: number;
  isMoving: boolean;
  isSitting: boolean;
  isRidingPassenger?: boolean;
  isPairedPose?: boolean;
  isCurrentlyFishing?: boolean;
  activeHoldingCafeItemId?: string | null;
  isWarzoneMode?: boolean;
  weatherCondition: WeatherConditionKey;
  worldClockHour: number;
}): boolean {
  if (params.weatherCondition !== 'hujan') return false;
  if (params.isWarzoneMode) return false;
  if (params.isSitting || params.isRidingPassenger || params.isPairedPose) return false;
  if (params.isCurrentlyFishing || Boolean(params.activeHoldingCafeItemId)) return false;
  if (isNpcPostLockedForRain(params.npcId, params.worldClockHour)) return false;

  // Fold umbrella away once standing stationary dry beneath a roof/awning
  if (!params.isMoving && isPointUnderRainShelterCover(params.x, params.z)) {
    return false;
  }
  return true;
}
