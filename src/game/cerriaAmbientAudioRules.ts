import { classifyBeachClubSurface } from './cerriaBeachClubRules';
import {
  evaluateRoadSurfaceSpeedBoost,
} from './cerriaRules';
import { CENTRAL_PARK_MASTERPLAN } from './cerriaCentralParkRules';
import {
  COASTAL_HILL_WALKABLE_HALF_WIDTH,
  evaluateCoastalHillRoadSample,
  evaluateHillVillaPlateauSdf,
} from './cerriaCoastalHillsRules';
import {
  FISHING_CLUB_LODGE_CAMPFIRE_POS,
  HIDDEN_FOREST_CAMPFIRE_SPEC,
  HIDDEN_FOREST_WATERFALL_SPEC,
  evaluateHiddenForestWaterSdf,
  isPointOnHiddenForestBridge,
  isPointOnHiddenForestPier,
} from './cerriaHiddenForestRules';
import {
  evaluateBlitzGrassMask,
  evaluateEastCoastalSandyMask,
  evaluateHaltePlatformSdf,
  evaluateInnerTramSidewalkSdf,
  evaluateNwLakeSdf,
  evaluateOuterTramSidewalkSdf,
  evaluateRoadNetworkSdf,
  evaluateSeHarborSdf,
  evaluateWestPowerPlantSdf,
  isPointOnBeachfrontStiltCabinDeck,
} from './cerriaPlanetCurvature';

export type FootstepSurfaceType = 'sand' | 'grass' | 'wood' | 'stone_road' | 'water';

export type AmbientEnvironmentMode =
  | 'outdoor'
  | 'hidden_forest'
  | 'house_interior'
  | 'cafe_interior'
  | 'casino_interior';

/** Fixed throttled polling cadence (200ms = 5Hz) for decoupled ambient proximity checks. */
export const AMBIENT_PROXIMITY_POLL_INTERVAL_MS = 200;

/**
 * Lightweight structural view over existing scene tree arrays (e.g. `DestructibleTree[]`)
 * so proximity queries read live world coordinates directly with zero memory duplication.
 */
export interface AmbientTreeCoordRef {
  readonly x: number;
  readonly z: number;
  readonly scale?: number;
  readonly alive?: boolean;
}

export interface AmbientProximityEnvSummary {
  /** Normalized 0..1 tree canopy foliage rustle strength (density * wind). */
  foliageRustleGain: number;
  /** Squared distance (m^2) to the closest living tree canopy (Infinity if none in range). */
  nearestTreeDistSq: number;
  /** Count of living trees within the foliage listening radius. */
  nearbyTreeCount: number;
  /** Normalized 0..1 Central Park Stone Fountain water cascade proximity. */
  fountainWaterGain: number;
}

export interface AmbientSoundscapeInput {
  listenerX: number;
  listenerZ: number;
  timeOfDayHours: number;
  rainIntensity01: number;
  environmentMode: AmbientEnvironmentMode;
  /** Live world wind strength (e.g. `windUniforms.uWindStrength.value`, ~0.2..1.0). */
  windStrength?: number;
  /** Direct readonly reference to existing scene trees (zero array cloning). */
  trees?: ReadonlyArray<AmbientTreeCoordRef>;
  isUiModalOpen?: boolean;
  isCityView?: boolean;
  isFullMapOverview?: boolean;
}

export interface AmbientSoundscapeMix {
  oceanSurfGain: number;
  oceanFoamCutoffHz: number;
  lakeWaterGain: number;
  fountainWaterGain: number;
  foliageRustleGain: number;
  waterfallGain: number;
  waterfallCutoffHz: number;
  forestStreamGain: number;
  forestBreezeGain: number;
  campfireGain: number;
  campfireCrackleRatePerMin: number;
  nightCricketGain: number;
  owlRatePerMin: number;
  owlGain: number;
  rainBedGain: number;
  rainLowPassHz: number;
  songbirdRatePerMin: number;
  songbirdGain: number;
  seagullRatePerMin: number;
  seagullGain: number;
  uiDuckMultiplier: number;
  bgmDuckMultiplier: number;
  nightFactor01: number;
}

export interface FootstepSynthSpec {
  surface: FootstepSurfaceType;
  noiseFilterType: 'bandpass' | 'lowpass';
  noiseFreqHz: number;
  noiseQ: number;
  noiseGain: number;
  noiseDurationSec: number;
  bodyFreqStartHz: number;
  bodyFreqEndHz: number;
  bodyGain: number;
  bodyDurationSec: number;
  airAccentHz: number;
  airAccentGain: number;
  panOffset: number;
}

export interface AmbientWaveCycleSample {
  swellGain01: number;
  foamGain01: number;
  swellCutoffHz: number;
  foamCutoffHz: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes smooth 0..1 proximity purely from squared distance (`dSq = dx*dx + dz*dz`)
 * without ever calling `Math.sqrt()` or `Math.hypot()`.
 */
export function squaredProximity01(dSq: number, innerRadius: number, outerRadius: number): number {
  const innerSq = innerRadius * innerRadius;
  const outerSq = outerRadius * outerRadius;
  if (dSq <= innerSq) return 1;
  if (dSq >= outerSq) return 0;
  const t = (dSq - innerSq) / Math.max(1e-5, outerSq - innerSq);
  const inv = 1 - t;
  return inv * inv;
}

const FOLIAGE_MAX_RADIUS_M = 16.5;
const FOLIAGE_MAX_RADIUS_SQ = FOLIAGE_MAX_RADIUS_M * FOLIAGE_MAX_RADIUS_M;

/**
 * Evaluates live proximity to existing environmental objects (tree canopies & Central Park
 * Stone Fountain) strictly via squared distances (`dx*dx + dz*dz`) with AABB early-out,
 * zero `Math.sqrt()`, and zero per-call array allocations.
 */
export function evaluateDynamicEnvProximitySq(params: {
  listenerX: number;
  listenerZ: number;
  trees?: ReadonlyArray<AmbientTreeCoordRef>;
  windStrength?: number;
  rainIntensity01?: number;
  includeCityFountain?: boolean;
}): AmbientProximityEnvSummary {
  const {
    listenerX,
    listenerZ,
    trees,
    windStrength = 0.35,
    rainIntensity01 = 0,
    includeCityFountain = true,
  } = params;

  let densityAcc = 0;
  let nearestTreeDistSq = Infinity;
  let nearbyTreeCount = 0;

  if (trees && trees.length > 0) {
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      if (tr.alive === false) continue;
      const dx = tr.x - listenerX;
      if (dx > FOLIAGE_MAX_RADIUS_M || dx < -FOLIAGE_MAX_RADIUS_M) continue;
      const dz = tr.z - listenerZ;
      if (dz > FOLIAGE_MAX_RADIUS_M || dz < -FOLIAGE_MAX_RADIUS_M) continue;
      const dSq = dx * dx + dz * dz;
      if (dSq >= FOLIAGE_MAX_RADIUS_SQ) continue;
      if (dSq < nearestTreeDistSq) nearestTreeDistSq = dSq;
      nearbyTreeCount++;
      const falloff = 1 - dSq / FOLIAGE_MAX_RADIUS_SQ;
      const scale = tr.scale ?? 1.0;
      const scaleClamp = scale < 0.65 ? 0.65 : scale > 1.5 ? 1.5 : scale;
      densityAcc += falloff * falloff * scaleClamp;
    }
  }

  // Smooth saturation: 1 nearby tree = subtle rustle, grove of 4+ trees = lush enveloping leaves
  const canopyDensity01 = densityAcc > 0 ? clamp01(1 - 1 / (1 + densityAcc * 1.15)) : 0;
  const windFactor = clamp01(0.32 + clamp01(windStrength) * 0.68 + clamp01(rainIntensity01) * 0.25);
  const foliageRustleGain = clamp01(canopyDensity01 * windFactor);

  let fountainWaterGain = 0;
  if (includeCityFountain) {
    const ftn = CENTRAL_PARK_MASTERPLAN.fountainPlaza;
    const fdx = listenerX - ftn.x;
    const fdz = listenerZ - ftn.z;
    const fDistSq = fdx * fdx + fdz * fdz;
    fountainWaterGain = squaredProximity01(fDistSq, 4.5, 24.0);
  }

  return {
    foliageRustleGain,
    nearestTreeDistSq,
    nearbyTreeCount,
    fountainWaterGain,
  };
}

/**
 * Resolves the discrete half-stride step index from accumulated `walkCycle` radians.
 * One full stride cycle = `2 * PI`; alternating Left / Right heel plants occur at integer
 * multiples of `PI` (`step = Math.floor(walkCycle / Math.PI)`).
 */
export function resolveFootstepHalfCycleIndex(walkCycleRad: number): number {
  if (!Number.isFinite(walkCycleRad) || walkCycleRad < 0) return -1;
  return Math.floor(walkCycleRad / Math.PI);
}

/**
 * Classifies ground surface material under `(worldX, worldZ)` cleanly using the
 * canonical shared SDFs for timber decks/boardwalks, coastal sand beaches, Oasis Lake,
 * asphalt/terrazzo/sidewalk paving, Coastal Switchback highway, and green grass meadows.
 */
export function classifyFootstepSurface(
  worldX: number,
  worldZ: number,
  environmentMode: AmbientEnvironmentMode = 'outdoor',
): FootstepSurfaceType {
  if (environmentMode === 'house_interior') return 'wood';
  if (environmentMode === 'cafe_interior' || environmentMode === 'casino_interior') {
    return 'stone_road';
  }
  if (environmentMode === 'hidden_forest') {
    if (
      isPointOnHiddenForestBridge(worldX, worldZ, 0.25) ||
      isPointOnHiddenForestPier(worldX, worldZ, 0.2)
    ) {
      return 'wood';
    }
    const { waterSdf } = evaluateHiddenForestWaterSdf(worldX, worldZ);
    if (waterSdf < -0.15) {
      return 'water';
    }
    if (waterSdf <= 1.65) {
      return 'sand';
    }
    return 'grass';
  }

  // 1. Finns-Style Tropical Beach Club (pools, timber DJ stage/bridge, marble/terrazzo decks, sand)
  const beachClubSurface = classifyBeachClubSurface(worldX, worldZ);
  if (beachClubSurface !== 'none') {
    if (beachClubSurface === 'sand') {
      const { waterSdf } = evaluateSeHarborSdf(worldX, worldZ);
      if (waterSdf < -0.15) {
        return 'water';
      }
    }
    return beachClubSurface;
  }

  // 1B. Kai's Beachfront Timber Boardwalk & Stilt Cabin Deck
  if (
    isPointOnBeachfrontStiltCabinDeck(worldX, worldZ) ||
    (worldX >= 77.6 && worldX <= 96.6 && worldZ >= 45.2 && worldZ <= 103.2)
  ) {
    return 'wood';
  }

  // 2. Central Park Water Features, Relocated Wisteria Pond & Terrazzo Promenade
  const cpBounds = CENTRAL_PARK_MASTERPLAN.bounds;
  const ftn = CENTRAL_PARK_MASTERPLAN.fountainPlaza;
  const pond = CENTRAL_PARK_MASTERPLAN.pergolaPond;
  if (Math.hypot(worldX - pond.centerX, worldZ - pond.centerZ) <= pond.pondRadius - 0.1) {
    return 'water';
  }
  if (
    worldX >= cpBounds.minX &&
    worldX <= cpBounds.maxX &&
    worldZ >= cpBounds.minZ &&
    worldZ <= cpBounds.maxZ
  ) {
    if (Math.hypot(worldX - ftn.x, worldZ - ftn.z) <= ftn.copingRadius - 0.15) {
      return 'water';
    }
    // Check flanking perimeter vs inside chamfer polygon
    const insideCentralChamfer =
      Math.abs(worldZ) <= 10.3 ||
      (worldX >= 9.95 && worldX <= 52.45 && Math.abs(worldZ) <= 21.7);
    if (insideCentralChamfer) {
      return 'stone_road';
    }
  }

  // 3. Shallow Lake or Coastal Surf Water
  const lakeSdf = evaluateNwLakeSdf(worldX, worldZ);
  const { concreteSdf, waterSdf } = evaluateSeHarborSdf(worldX, worldZ);
  if (lakeSdf < -0.15 || waterSdf < -0.15) {
    return 'water';
  }

  // 4. Paved Asphalt Roads, Hilltop Switchback Highway, Concrete Quay, Sidewalks & Plazas
  if (
    evaluateRoadSurfaceSpeedBoost(worldX, worldZ).onRoadOrZebra ||
    evaluateRoadNetworkSdf(worldX, worldZ) <= 0.15 ||
    evaluateCoastalHillRoadSample(worldX, worldZ).distToCenterM <= COASTAL_HILL_WALKABLE_HALF_WIDTH ||
    evaluateHaltePlatformSdf(worldX, worldZ) <= 0.1 ||
    evaluateWestPowerPlantSdf(worldX, worldZ) <= 0.1 ||
    concreteSdf <= 0.15 ||
    evaluateOuterTramSidewalkSdf(worldX, worldZ) <= 0.05 ||
    evaluateInnerTramSidewalkSdf(worldX, worldZ) <= 0.05
  ) {
    return 'stone_road';
  }

  // 5. Widened Golden Sandy Beaches (Beach Club coastline & Kai's SE Beachfront east of promenade)
  if (waterSdf >= -0.15 && worldX >= 80.5 && evaluateEastCoastalSandyMask(worldZ) > 0.35) {
    return 'sand';
  }

  // 6. Hilltop Villa Plateaus & Lush Grass Meadows
  if (
    evaluateHillVillaPlateauSdf(worldX, worldZ) <= 0.8 ||
    evaluateBlitzGrassMask(worldX, worldZ) >= 0.35
  ) {
    return 'grass';
  }

  // Remaining compacted dirt / stone courtyards
  return 'stone_road';
}

/**
 * Evaluates natural nighttime suppression factor `[0..1]` from 24h game clock:
 * Daytime/Dawn/Golden Hour `[05:30 .. 19:30]` stay active for birdsong;
 * deep night `[21:00 .. 04:30]` quiets birds organically.
 */
export function computeAmbientNightFactor(timeOfDayHours: number): number {
  const h = ((timeOfDayHours % 24) + 24) % 24;
  if (h >= 7.0 && h <= 18.0) return 0;
  if (h >= 20.5 || h <= 4.5) return 1;
  if (h > 18.0 && h < 20.5) return smoothstep01(18.0, 20.5, h);
  return 1 - smoothstep01(4.5, 7.0, h);
}

/**
 * Computes spatial ambient mix weights tailored to listener position, weather, time-of-day,
 * and UI focus:
 * - Hidden Forest Hollow -> spatial waterfall cascade, babbling stream/lake, canopy wind rustle,
 *   lakeside campfire crackle, lush daytime woodland songbirds, and nighttime cricket chorus + owl hoots
 * - Beach / Harbor / Coastal Hills -> rhythmic ocean surf (`oceanSurfGain`) + sparse seagulls
 * - NW Oasis Lake / Central Park / Hilltop Plateaus -> serene water trickle + stereo songbirds
 * - Indoors / UI Modals / City Overview -> gentle low-pass warmth & UI volume ducking
 */
export function computeAmbientSoundscapeMix(input: AmbientSoundscapeInput): AmbientSoundscapeMix {
  const isHiddenForest = input.environmentMode === 'hidden_forest';
  const isIndoor = !isHiddenForest && input.environmentMode !== 'outdoor';
  const rain = clamp01(input.rainIntensity01);
  const nightFactor01 = computeAmbientNightFactor(input.timeOfDayHours);
  const isDuckedView = Boolean(input.isUiModalOpen || input.isCityView || input.isFullMapOverview);

  const uiDuckMultiplier = isIndoor ? 0.38 : isDuckedView ? 0.56 : 1.0;

  if (isHiddenForest) {
    // 1. Spatial Waterfall Cascade & Plunge Pool at North cliff (-11.5, -33.2 .. -37.5) — distance squared
    const wfDx = input.listenerX - HIDDEN_FOREST_WATERFALL_SPEC.plungePoolX;
    const wfDz = input.listenerZ - HIDDEN_FOREST_WATERFALL_SPEC.plungePoolZ;
    const wfDistSq = wfDx * wfDx + wfDz * wfDz;
    const waterfallProximity = squaredProximity01(wfDistSq, 4.5, 58.0);
    const waterfallCloseBoost = squaredProximity01(wfDistSq, 3.0, 22.0);
    const waterfallGain = clamp01(0.14 + waterfallProximity * 0.56 + waterfallCloseBoost * 0.3);
    const waterfallCutoffHz = isDuckedView
      ? 1150
      : Math.round(1250 + waterfallProximity * 850 + waterfallCloseBoost * 650);

    // 2. Winding Forest River, Emerald Lake & East Outflow Rapids Trickle
    const { waterSdf, riverSdf, outflowRiverSdf } = evaluateHiddenForestWaterSdf(
      input.listenerX,
      input.listenerZ,
    );
    const distToWater = Math.max(0, waterSdf);
    const distToMovingStream = Math.max(0, Math.min(riverSdf, outflowRiverSdf));
    const waterProximity = 1.0 - smoothstep01(1.0, 24.0, distToWater);
    const streamProximity = 1.0 - smoothstep01(1.0, 18.0, distToMovingStream);
    const forestStreamGain = clamp01(0.18 + waterProximity * 0.48 + streamProximity * 0.34);
    const lakeWaterGain = clamp01(forestStreamGain * 0.92);

    // 3. Soft Woodland Canopy Breeze (rustling pine, oak, and birch leaves across the valley)
    const forestBreezeGain = clamp01(0.38 + rain * 0.22);

    // 4. Spatial Lakeside Campfire Crackling & Warm Ember Bed (-13.5, 24.5) — distance squared
    const cfDx = input.listenerX - HIDDEN_FOREST_CAMPFIRE_SPEC.x;
    const cfDz = input.listenerZ - HIDDEN_FOREST_CAMPFIRE_SPEC.z;
    const campfireProximity = squaredProximity01(cfDx * cfDx + cfDz * cfDz, 1.8, 22.0);
    const campfireWeatherScale = clamp01(1.0 - rain * 0.65);
    const campfireGain = clamp01(campfireProximity * campfireWeatherScale * 0.92);
    const campfireCrackleRatePerMin = campfireProximity > 0.05
      ? (18.0 + campfireProximity * 42.0) * campfireWeatherScale
      : 0.0;

    // 5. Lush Daytime Woodland Songbirds vs Nocturnal Cricket Chorus & Distant Owl Hoots
    const activeForest = input.isFullMapOverview ? 0.0 : 1.0;
    const birdWeatherScale = clamp01(1.0 - rain * 1.35) * (1.0 - nightFactor01 * 0.92);
    const songbirdRatePerMin = 15.5 * birdWeatherScale * activeForest;
    const songbirdGain = 0.92 * birdWeatherScale * activeForest;

    const nightWeatherScale = clamp01(1.0 - rain * 0.85);
    const nightCricketGain = clamp01(nightFactor01 * nightWeatherScale * activeForest * 0.85);
    const owlRatePerMin =
      nightFactor01 > 0.25 ? nightFactor01 * nightWeatherScale * activeForest * 4.2 : 0.0;
    const owlGain =
      nightFactor01 > 0.25 ? clamp01(nightFactor01 * nightWeatherScale * activeForest * 0.82) : 0.0;

    const rainBedGain = clamp01(rain * 0.76);
    const rainLowPassHz = isDuckedView ? 1280 : 2250;

    return {
      oceanSurfGain: 0,
      oceanFoamCutoffHz: 950,
      lakeWaterGain,
      fountainWaterGain: 0,
      foliageRustleGain: forestBreezeGain,
      waterfallGain,
      waterfallCutoffHz,
      forestStreamGain,
      forestBreezeGain,
      campfireGain,
      campfireCrackleRatePerMin,
      nightCricketGain,
      owlRatePerMin,
      owlGain,
      rainBedGain,
      rainLowPassHz,
      songbirdRatePerMin,
      songbirdGain,
      seagullRatePerMin: 0,
      seagullGain: 0,
      uiDuckMultiplier,
      bgmDuckMultiplier: 0.16,
      nightFactor01,
    };
  }

  // Distance to East Ocean coastline (waterSdf <= 0 at shoreline, positive heading inland west)
  const { waterSdf } = evaluateSeHarborSdf(input.listenerX, input.listenerZ);
  const distToOcean = Math.max(0, waterSdf);
  const directCoastalOcean = 1.0 - smoothstep01(4.0, 56.0, distToOcean);
  // Coastal Ridge Switchbacks / North & South Villa Plateaus still overlook the coast softly
  const hillOverlookOcean =
    Math.abs(input.listenerZ) >= 112.0 && input.listenerX >= -40.0
      ? (1.0 - smoothstep01(112.0, 148.0, Math.abs(input.listenerZ))) * 0.22 +
        smoothstep01(-40.0, 60.0, input.listenerX) * 0.16
      : 0.0;
  const oceanSurfGain = clamp01(Math.max(directCoastalOcean, hillOverlookOcean) * (isIndoor ? 0.42 : 1.0));

  // UI/City Overview/Indoor softly rolls off upper foam frequencies (like New Character UI in Beach ref video)
  const oceanFoamCutoffHz = isIndoor ? 680 : isDuckedView ? 950 : 2350;

  // NW Oasis Lake proximity (peak near shore x ~ -31, z ~ 0; peaceful shimmer, ~21 dB calmer than open surf)
  const distToLake = Math.max(0, evaluateNwLakeSdf(input.listenerX, input.listenerZ));
  const lakeProximity = 1.0 - smoothstep01(1.5, 34.0, distToLake);
  // Relocated Wisteria Pergola Pond subtle water proximity — distance squared (zero Math.hypot)
  const ppDx = input.listenerX - CENTRAL_PARK_MASTERPLAN.pergolaPond.centerX;
  const ppDz = input.listenerZ - CENTRAL_PARK_MASTERPLAN.pergolaPond.centerZ;
  const pergolaWaterProximity = squaredProximity01(ppDx * ppDx + ppDz * ppDz, 2.0, 18.0) * 0.65;
  const lakeWaterGain = clamp01(
    Math.max(lakeProximity, pergolaWaterProximity) * (isIndoor ? 0.15 : 0.85),
  );

  // Dynamic Environmental Object Proximity (zero-copy existing `trees` + Central Park Fountain via d^2)
  const dynEnv = evaluateDynamicEnvProximitySq({
    listenerX: input.listenerX,
    listenerZ: input.listenerZ,
    trees: input.trees,
    windStrength: input.windStrength ?? 0.35,
    rainIntensity01: rain,
    includeCityFountain: true,
  });
  const foliageRustleGain = clamp01(dynEnv.foliageRustleGain * (isIndoor ? 0.18 : 1.0));
  const fountainWaterGain = clamp01(dynEnv.fountainWaterGain * (isIndoor ? 0.15 : 1.0));

  // Upper Coastal Hills & Ridge Woodland (West/North/South plateaus, Fishing Club Lodge pines & coastal bluffs)
  const hillPlateauDist = evaluateHillVillaPlateauSdf(input.listenerX, input.listenerZ);
  const hillPlateauFactor = 1.0 - smoothstep01(4.0, 22.0, hillPlateauDist);
  const westRidgeFactor = smoothstep01(-104.0, -124.0, -input.listenerX);
  const nsRidgeFactor =
    input.listenerX <= 74.0
      ? smoothstep01(106.0, 124.0, Math.abs(input.listenerZ))
      : 0.0;
  const hillWoodlandFactor = clamp01(
    Math.max(hillPlateauFactor, westRidgeFactor, nsRidgeFactor),
  );
  const windNorm = clamp01(input.windStrength ?? 0.35);
  const forestBreezeGain = clamp01(
    hillWoodlandFactor * (0.34 + windNorm * 0.52 + rain * 0.20) * (isIndoor ? 0.12 : 1.0),
  );

  // Outdoor Fishing Club Lodge Campfire crackle & warm ember bed on West Villa plateau
  const lcfDx = input.listenerX - FISHING_CLUB_LODGE_CAMPFIRE_POS.x;
  const lcfDz = input.listenerZ - FISHING_CLUB_LODGE_CAMPFIRE_POS.z;
  const lodgeCampfireProximity = squaredProximity01(lcfDx * lcfDx + lcfDz * lcfDz, 2.0, 22.0);
  const campfireWeatherScale = clamp01(1.0 - rain * 0.65);
  const activeOutdoor = isIndoor || input.isFullMapOverview ? 0.0 : 1.0;
  const campfireGain = clamp01(
    lodgeCampfireProximity * campfireWeatherScale * (isIndoor ? 0.15 : 0.85),
  );
  const campfireCrackleRatePerMin =
    lodgeCampfireProximity > 0.05 && activeOutdoor > 0.5
      ? (16.0 + lodgeCampfireProximity * 38.0) * campfireWeatherScale
      : 0.0;

  // Leafy habitats for forest songbirds: NW Lake, Central Park, Outer Greenbelt & Upper Hilltop Woodlands
  const parkGreenScore =
    input.listenerX >= -18.0 && input.listenerX <= 62.0 && Math.abs(input.listenerZ) <= 28.0
      ? 0.85
      : 0.0;
  const grassHabitat = evaluateBlitzGrassMask(input.listenerX, input.listenerZ);
  const hillHabitat = hillPlateauDist < 6.0 ? 0.92 : 0.0;
  const leafyFactor = clamp01(
    Math.max(
      lakeProximity * 0.95,
      parkGreenScore,
      grassHabitat * 0.78,
      hillHabitat,
      hillWoodlandFactor * 0.96,
      foliageRustleGain * 0.75,
    ),
  );

  // Weather & night suppression (quiet daytime birds at night and during rain)
  const birdWeatherScale = clamp01(1.0 - rain * 1.4) * (1.0 - nightFactor01 * 0.88);

  const songbirdRatePerMin = leafyFactor * birdWeatherScale * activeOutdoor * 10.5;
  const songbirdGain = leafyFactor * birdWeatherScale * activeOutdoor * 0.85;

  // Nocturnal outdoor forest crickets & distant owls in upper hillside woodlands & leafy parks
  const nightWeatherScale = clamp01(1.0 - rain * 0.85);
  const woodlandNightHabitat = clamp01(
    Math.max(hillWoodlandFactor, lakeProximity * 0.75, parkGreenScore * 0.55),
  );
  const nightCricketGain = clamp01(
    nightFactor01 * nightWeatherScale * activeOutdoor * woodlandNightHabitat * 0.72,
  );
  const owlRatePerMin =
    nightFactor01 > 0.25 && hillWoodlandFactor > 0.2
      ? nightFactor01 * nightWeatherScale * activeOutdoor * hillWoodlandFactor * 2.8
      : 0.0;
  const owlGain =
    nightFactor01 > 0.25 && hillWoodlandFactor > 0.2
      ? clamp01(nightFactor01 * nightWeatherScale * activeOutdoor * hillWoodlandFactor * 0.72)
      : 0.0;

  // Coastal gulls near sandy/harbor shoreline & coastal bluffs
  const gullCoastFactor = (1.0 - smoothstep01(8.0, 62.0, distToOcean)) * activeOutdoor;
  const gullWeatherScale = clamp01(1.0 - rain * 1.25) * (1.0 - nightFactor01 * 0.92);
  const seagullRatePerMin = gullCoastFactor * gullWeatherScale * 3.2;
  const seagullGain = gullCoastFactor * gullWeatherScale * 0.9;

  // Soft serene ambient rain shimmer (never loud white noise)
  const rainBedGain = clamp01(rain * (isIndoor ? 0.24 : 0.72));
  const rainLowPassHz = isIndoor ? 760 : isDuckedView ? 1280 : 2200;

  return {
    oceanSurfGain,
    oceanFoamCutoffHz,
    lakeWaterGain,
    fountainWaterGain,
    foliageRustleGain,
    waterfallGain: 0,
    waterfallCutoffHz: 1200,
    forestStreamGain: 0,
    forestBreezeGain,
    campfireGain,
    campfireCrackleRatePerMin,
    nightCricketGain,
    owlRatePerMin,
    owlGain,
    rainBedGain,
    rainLowPassHz,
    songbirdRatePerMin,
    songbirdGain,
    seagullRatePerMin,
    seagullGain,
    uiDuckMultiplier,
    bgmDuckMultiplier: 1.0,
    nightFactor01,
  };
}

/**
 * Evaluates the twin-cycle organic ocean swell LFO at elapsed `timeSec`:
 * - Gentle wave wash every ~3.1s (`2.02 rad/s`)
 * - Deeper full breaking crest every ~7.4s (`0.85 rad/s`)
 * Mirrors the breathing trough (-40dB) -> crest (-27dB) dynamic observed in the Beach reference.
 */
export function computeAmbientWaveCycleEnvelope(
  timeSec: number,
  maxFoamCutoffHz = 2350,
): AmbientWaveCycleSample {
  const fastWash = 0.5 + 0.5 * Math.sin(timeSec * ((Math.PI * 2) / 3.1));
  const slowSwell = 0.5 + 0.5 * Math.sin(timeSec * ((Math.PI * 2) / 7.4) + 0.7);
  const combined = clamp01(fastWash * 0.52 + slowSwell * 0.48);
  const swellGain01 = 0.36 + combined * 0.64;
  // Shoreline foam fizz peaks slightly after swell crests (`Math.pow(..., 1.7)`)
  const crestShape = Math.pow(combined, 1.7);
  const foamGain01 = 0.14 + crestShape * 0.86;
  const swellCutoffHz = 185 + combined * 285;
  const foamCutoffHz = Math.min(maxFoamCutoffHz, 680 + crestShape * (maxFoamCutoffHz - 680));

  return {
    swellGain01,
    foamGain01,
    swellCutoffHz,
    foamCutoffHz,
  };
}

/**
 * Computes subtle surface-matched footstep synth profile calibrated to the reference videos:
 * - Soft, airy, fatigue-free (`<= 95ms`, minimal sub-boom)
 * - Alternating L/R stereo micro-pan (`stepParity`: 0 = Left, 1 = Right)
 */
export function computeFootstepSynthSpec(
  surface: FootstepSurfaceType,
  speedNorm = 0.65,
  stepParity = 0,
): FootstepSynthSpec {
  const spd = clamp01(speedNorm);
  const dynGain = 0.68 + spd * 0.48;
  const panOffset = (stepParity % 2 === 0 ? -1 : 1) * 0.14;

  switch (surface) {
    case 'sand':
      return {
        surface,
        noiseFilterType: 'bandpass',
        noiseFreqHz: 1120 + spd * 240,
        noiseQ: 1.35,
        noiseGain: 0.088 * dynGain,
        noiseDurationSec: 0.078,
        bodyFreqStartHz: 115,
        bodyFreqEndHz: 58,
        bodyGain: 0.024 * dynGain,
        bodyDurationSec: 0.038,
        airAccentHz: 2450,
        airAccentGain: 0.025 * dynGain,
        panOffset,
      };
    case 'grass':
      return {
        surface,
        noiseFilterType: 'bandpass',
        noiseFreqHz: 2550 + spd * 420,
        noiseQ: 1.55,
        noiseGain: 0.076 * dynGain,
        noiseDurationSec: 0.072,
        bodyFreqStartHz: 145,
        bodyFreqEndHz: 72,
        bodyGain: 0.022 * dynGain,
        bodyDurationSec: 0.032,
        airAccentHz: 3900,
        airAccentGain: 0.024 * dynGain,
        panOffset,
      };
    case 'wood':
      return {
        surface,
        noiseFilterType: 'bandpass',
        noiseFreqHz: 780 + spd * 140,
        noiseQ: 1.8,
        noiseGain: 0.052 * dynGain,
        noiseDurationSec: 0.052,
        bodyFreqStartHz: 185,
        bodyFreqEndHz: 94,
        bodyGain: 0.095 * dynGain,
        bodyDurationSec: 0.052,
        airAccentHz: 1450,
        airAccentGain: 0.02 * dynGain,
        panOffset,
      };
    case 'water':
      return {
        surface,
        noiseFilterType: 'bandpass',
        noiseFreqHz: 1380 + spd * 320,
        noiseQ: 1.1,
        noiseGain: 0.12 * dynGain,
        noiseDurationSec: 0.13,
        bodyFreqStartHz: 460,
        bodyFreqEndHz: 880,
        bodyGain: 0.048 * dynGain,
        bodyDurationSec: 0.09,
        airAccentHz: 3100,
        airAccentGain: 0.038 * dynGain,
        panOffset,
      };
    case 'stone_road':
    default:
      return {
        surface: 'stone_road',
        noiseFilterType: 'bandpass',
        noiseFreqHz: 1080 + spd * 220,
        noiseQ: 1.65,
        noiseGain: 0.065 * dynGain,
        noiseDurationSec: 0.044,
        bodyFreqStartHz: 158,
        bodyFreqEndHz: 74,
        bodyGain: 0.072 * dynGain,
        bodyDurationSec: 0.036,
        airAccentHz: 2150,
        airAccentGain: 0.016 * dynGain,
        panOffset,
      };
  }
}
