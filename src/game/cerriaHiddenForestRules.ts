/**
 * ============================================================================
 * HIDDEN FOREST HOLLOW — SECRET FISHING CLUB LODGE & ISOLATED SANCTUARY RULES
 * ============================================================================
 * Pure-TypeScript geometric & gameplay specification shared 1:1 between:
 *  - Main-city Fishing Club Lodge placed on the flat +8.50m `west_villa` hilltop plateau
 *    (strictly secret: accessed by riding a scooter or walking up the West Scenic Ridge Highway).
 *  - Isolated Hidden Forest Hollow 3D sanctuary lifted to `y = +320.0` in its own lazy-built
 *    scene group so main-city rendering pays 0 draw calls when outside, and Hollow rendering
 *    pays 0 main-city draw calls when inside.
 */

import type { FishingWaterDetection, FishingWaterZoneId } from './cerriaFishingMarket';
import type { StaticWorldStructureObb } from './cerriaTypes';

export const HIDDEN_FOREST_ORIGIN_Y = 320.0;
export const HIDDEN_FOREST_WATER_SURFACE_Y = -0.35;

export const HIDDEN_FOREST_HOLLOW_BOUNDS = {
  minX: -52.0,
  maxX: 68.0,
  minZ: -52.0,
  maxZ: 52.0,
  playableRadiusM: 44.5,
} as const;

/**
 * Secret Fishing Club Lodge perched on the flat +8.50m `west_villa` plateau
 * (`x in [-149.5, -130.2]`, `z in [-54.0, +54.0]`), facing East (+X) toward the
 * guardrail-free West Scenic Ridge Highway driveway (`z in [-26.0, +26.0]`).
 */
export const FISHING_CLUB_LODGE_SPEC = {
  id: 'hidden_forest_fishing_club_lodge',
  label: 'Hidden Forest Fishing Club',
  centerX: -142.4,
  centerZ: -22.0,
  baseY: 8.5,
  avatarScale: 1.55,
  halfWidthX: 6.45,
  halfDepthZ: 8.05,
  wallHeightY: 6.2,
  porchMinX: -137.5,
  porchMaxX: -133.0,
  porchDeckTopY: 8.5 + 0.68 * 1.55, // 9.554m flush with scaled timber porch floorboards
  doorX: -135.2, // Placed inward on the covered front porch right under the FOREST CLUB portico
  doorZ: -22.0,
  doorY: 8.5 + 0.68 * 1.55,
  interactRadiusM: 4.1,
  returnSpawn: {
    x: -130.6,
    z: -22.0,
    y: 8.5,
    yaw: 0.0, // Facing East (+X) toward West Scenic Ridge Highway & parked scooter
  },
} as const;

export const FISHING_CLUB_LODGE_CAMPFIRE_POS = {
  x: FISHING_CLUB_LODGE_SPEC.centerX + 4.8,
  z: FISHING_CLUB_LODGE_SPEC.centerZ + 16.2,
} as const;

/**
 * Walkable elevation over the raised +9.554m Fishing Club Lodge front porch,
 * South wrap-around clubhouse terrace, East front entry steps, and South terrace side steps.
 * Returns `-Infinity` outside the lodge deck/stairs footprint so ground terrain stays unaffected.
 */
export function evaluateFishingClubLodgePorchElevation(worldX: number, worldZ: number): number {
  const cx = FISHING_CLUB_LODGE_SPEC.centerX;
  const cz = FISHING_CLUB_LODGE_SPEC.centerZ;
  const s = FISHING_CLUB_LODGE_SPEC.avatarScale;
  const baseY = FISHING_CLUB_LODGE_SPEC.baseY;
  const deckTopY = FISHING_CLUB_LODGE_SPEC.porchDeckTopY;

  const lx = (worldX - cx) / s;
  const lz = (worldZ - cz) / s;

  // Fast bounding reject in scaled archStage local space
  if (lx < -4.32 || lx > 7.34 || lz < -5.38 || lz > 8.46) {
    return -Infinity;
  }

  // Front porch timber deck (x in [3.14, 6.10], z in [-5.36, 5.36])
  if (lx >= 3.14 && lx <= 6.10 && lz >= -5.36 && lz <= 5.36) {
    return deckTopY;
  }

  // South wrap-around clubhouse terrace deck (x in [-4.28, 6.10], z in [5.16, 7.32])
  if (lx >= -4.28 && lx <= 6.10 && lz >= 5.16 && lz <= 7.32) {
    return deckTopY;
  }

  // Wide Front Wooden Steps descending East (+X) from deck (lx = 6.10) to ground (lx = 7.28)
  if (lx > 6.10 && lx <= 7.28 && lz >= -2.02 && lz <= 2.02) {
    const t = Math.max(0, Math.min(1, (7.28 - lx) / (7.28 - 6.10)));
    return baseY + (deckTopY - baseY) * t;
  }

  // South Terrace Side Steps descending South (+Z) from terrace (lz = 7.32) to clearing ground (lz = 8.42)
  if (lx >= 2.80 && lx <= 4.90 && lz > 7.32 && lz <= 8.42) {
    const t = Math.max(0, Math.min(1, (8.42 - lz) / (8.42 - 7.32)));
    return baseY + (deckTopY - baseY) * t;
  }

  return -Infinity;
}

/**
 * Static world colliders for the Fishing Club Lodge on the `west_villa` hilltop.
 * Covers the full building area (main cabin, stone chimney, firewood shelter, porch & wrap-around
 * terrace railings, stair stringer cheeks, porch/terrace furniture, foundation boulders/shrubs)
 * plus every prop in the South-East campfire clearing (fire pit, 3 hewn log benches, woodpile,
 * trail signpost, mossy boulders, woodland shrubs, and framing pine/oak tree trunks), while
 * keeping the central East front entry stairs, inward porch radial pad, South terrace side steps,
 * and return spawn (`x = -130.6`) cleanly walkable.
 */
export function getFishingClubLodgeObstacles(): StaticWorldStructureObb[] {
  const cx = FISHING_CLUB_LODGE_SPEC.centerX;
  const cz = FISHING_CLUB_LODGE_SPEC.centerZ;
  const s = FISHING_CLUB_LODGE_SPEC.avatarScale;
  const cs = 1.45; // Clearing prop scale matching cerriaFishingClubLodgeBuilder.ts
  const fireX = 4.8;
  const fireZ = 16.2;

  const obstacles: StaticWorldStructureObb[] = [
    // =========================================================================
    // 1. BUILDING CORE, CHIMNEY & NORTH FIREWOOD SHELTER (archStage @ 1.55×)
    // =========================================================================
    {
      id: 'fishing_club_lodge_core',
      x: cx - 0.5 * s,
      z: cz,
      halfX: 3.72 * s,
      halfZ: 5.22 * s,
      rotY: 0,
      heightY: 7.8 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_chimney',
      x: cx - 0.5 * s,
      z: cz - 5.72 * s,
      halfX: 1.32 * s,
      halfZ: 0.85 * s,
      rotY: 0,
      heightY: 9.2 * s,
      mat: 'concrete',
    },
    {
      id: 'fishing_club_lodge_firewood_storage',
      x: cx - 2.8 * s,
      z: cz - 5.68 * s,
      halfX: 0.95 * s,
      halfZ: 0.55 * s,
      rotY: 0,
      heightY: 1.7 * s,
      mat: 'wood',
    },

    // =========================================================================
    // 2. FRONT PORCH RAILINGS, CORNER POSTS & ENTRY STAIR CHEEKS (archStage @ 1.55×)
    // =========================================================================
    {
      id: 'fishing_club_lodge_post_n',
      x: cx + 5.82 * s,
      z: cz - 5.12 * s,
      halfX: 0.34 * s,
      halfZ: 0.34 * s,
      rotY: 0,
      heightY: 3.6 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_post_s',
      x: cx + 5.82 * s,
      z: cz + 5.12 * s,
      halfX: 0.34 * s,
      halfZ: 0.34 * s,
      rotY: 0,
      heightY: 3.6 * s,
      mat: 'wood',
    },
    // East front porch railings flanking the wide central entry stairs
    {
      id: 'fishing_club_lodge_porch_rail_en',
      x: cx + 5.86 * s,
      z: cz - 3.61 * s,
      halfX: 0.24 * s,
      halfZ: 1.62 * s,
      rotY: 0,
      heightY: 3.6 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_porch_rail_es',
      x: cx + 5.86 * s,
      z: cz + 3.61 * s,
      halfX: 0.24 * s,
      halfZ: 1.62 * s,
      rotY: 0,
      heightY: 3.6 * s,
      mat: 'wood',
    },
    // North porch flank railing connecting outer column back to cabin wall
    {
      id: 'fishing_club_lodge_porch_rail_n',
      x: cx + 4.58 * s,
      z: cz - 5.18 * s,
      halfX: 1.40 * s,
      halfZ: 0.24 * s,
      rotY: 0,
      heightY: 2.0 * s,
      mat: 'wood',
    },
    // Front wooden stair stringer cheeks & bottom newel posts (central corridor z in [-1.88, +1.88] open)
    {
      id: 'fishing_club_lodge_front_stair_cheek_n',
      x: cx + 6.72 * s,
      z: cz - 2.04 * s,
      halfX: 0.64 * s,
      halfZ: 0.16 * s,
      rotY: 0,
      heightY: 1.4 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_front_stair_cheek_s',
      x: cx + 6.72 * s,
      z: cz + 2.04 * s,
      halfX: 0.64 * s,
      halfZ: 0.16 * s,
      rotY: 0,
      heightY: 1.4 * s,
      mat: 'wood',
    },

    // =========================================================================
    // 3. SOUTH WRAP-AROUND TERRACE RAILINGS & SIDE STAIR CHEEKS (archStage @ 1.55×)
    // =========================================================================
    {
      id: 'fishing_club_lodge_terrace_rail_e',
      x: cx + 5.86 * s,
      z: cz + 6.18 * s,
      halfX: 0.24 * s,
      halfZ: 1.08 * s,
      rotY: 0,
      heightY: 2.0 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_terrace_rail_se',
      x: cx + 5.42 * s,
      z: cz + 7.16 * s,
      halfX: 0.56 * s,
      halfZ: 0.22 * s,
      rotY: 0,
      heightY: 2.0 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_terrace_rail_s',
      x: cx - 0.69 * s,
      z: cz + 7.16 * s,
      halfX: 3.56 * s,
      halfZ: 0.22 * s,
      rotY: 0,
      heightY: 2.0 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_terrace_rail_w',
      x: cx - 4.16 * s,
      z: cz + 6.18 * s,
      halfX: 0.22 * s,
      halfZ: 1.08 * s,
      rotY: 0,
      heightY: 2.0 * s,
      mat: 'wood',
    },
    // South terrace side stair stringer cheeks (open corridor lx in [2.95, 4.75] leads to clearing)
    {
      id: 'fishing_club_lodge_side_stair_cheek_w',
      x: cx + 2.80 * s,
      z: cz + 7.84 * s,
      halfX: 0.15 * s,
      halfZ: 0.62 * s,
      rotY: 0,
      heightY: 1.4 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_side_stair_cheek_e',
      x: cx + 4.90 * s,
      z: cz + 7.84 * s,
      halfX: 0.15 * s,
      halfZ: 0.62 * s,
      rotY: 0,
      heightY: 1.4 * s,
      mat: 'wood',
    },

    // =========================================================================
    // 4. PORCH & TERRACE FURNITURE (archStage @ 1.55×)
    // =========================================================================
    {
      id: 'fishing_club_lodge_porch_firewood',
      x: cx + 3.62 * s,
      z: cz + 1.98 * s,
      halfX: 0.36 * s,
      halfZ: 0.50 * s,
      rotY: 0,
      heightY: 1.4 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_porch_bench',
      x: cx + 4.78 * s,
      z: cz + 3.65 * s,
      halfX: 0.28 * s,
      halfZ: 1.06 * s,
      rotY: 0,
      heightY: 1.3 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_porch_chair_n',
      x: cx + 4.55 * s,
      z: cz - 3.72 * s,
      halfX: 0.44 * s,
      halfZ: 0.44 * s,
      rotY: Math.PI * 0.42,
      heightY: 1.5 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_terrace_chair_e',
      x: cx + 1.45 * s,
      z: cz + 6.22 * s,
      halfX: 0.42 * s,
      halfZ: 0.42 * s,
      rotY: 0.18,
      heightY: 1.5 * s,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_terrace_chair_w',
      x: cx - 0.35 * s,
      z: cz + 6.22 * s,
      halfX: 0.42 * s,
      halfZ: 0.42 * s,
      rotY: -0.15,
      heightY: 1.5 * s,
      mat: 'wood',
    },

    // =========================================================================
    // 5. FOREST CLEARING CAMPFIRE, BENCHES, WOODPILE & TRAIL SIGNPOST (staticStage)
    // =========================================================================
    {
      id: 'fishing_club_lodge_fire_pit',
      x: cx + fireX,
      z: cz + fireZ,
      halfX: 1.62,
      halfZ: 1.62,
      rotY: 0,
      heightY: 1.15,
      mat: 'concrete',
    },
    // Three rustic hewn log benches encircling the stone fire pit
    {
      id: 'fishing_club_lodge_log_bench_0',
      x: cx + fireX - 2.15 * cs,
      z: cz + fireZ - 0.85 * cs,
      halfX: 0.40,
      halfZ: 1.66,
      rotY: 0.35,
      heightY: 0.95,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_log_bench_1',
      x: cx + fireX + 0.15 * cs,
      z: cz + fireZ + 2.30 * cs,
      halfX: 0.40,
      halfZ: 1.66,
      rotY: 1.58,
      heightY: 0.95,
      mat: 'wood',
    },
    {
      id: 'fishing_club_lodge_log_bench_2',
      x: cx + fireX + 2.15 * cs,
      z: cz + fireZ - 0.75 * cs,
      halfX: 0.40,
      halfZ: 1.66,
      rotY: -0.42,
      heightY: 0.95,
      mat: 'wood',
    },
    // Clearing stacked split firewood pile
    {
      id: 'fishing_club_lodge_clearing_woodpile',
      x: cx + 0.2,
      z: cz + 18.8,
      halfX: 0.70,
      halfZ: 1.00,
      rotY: 0,
      heightY: 1.25,
      mat: 'wood',
    },
    // Rustic wooden hiking trail signpost beside the campfire clearing
    {
      id: 'fishing_club_lodge_trail_signpost',
      x: cx + 8.8,
      z: cz + 18.2,
      halfX: 0.32,
      halfZ: 0.32,
      rotY: 0,
      heightY: 3.4,
      mat: 'wood',
    },
  ];

  // =========================================================================
  // 6. FOUNDATION & CLEARING MOSSY BOULDERS
  // =========================================================================
  const foundationBoulders: readonly [number, number, number, number][] = [
    [5.85, -5.85, 0.60, 0.4],
    [-4.85, 7.25, 0.82, 1.2],
    [-2.40, 8.35, 0.62, 2.1],
    [-4.65, -6.45, 0.74, 0.5],
  ];
  foundationBoulders.forEach(([bx, bz, br, ry], idx) => {
    obstacles.push({
      id: `fishing_club_lodge_foundation_boulder_${idx}`,
      x: cx + bx * s,
      z: cz + bz * s,
      halfX: br * 1.12 * s,
      halfZ: br * 0.90 * s,
      rotY: ry,
      heightY: Math.max(0.85, br * 0.9 * s),
      mat: 'concrete',
    });
  });

  const clearingBoulders: readonly [number, number, number, number][] = [
    [-1.4, 20.2, 0.98, 0.8],
    [9.5, 16.4, 0.86, 1.7],
    [7.8, 20.4, 0.74, 2.8],
  ];
  clearingBoulders.forEach(([bx, bz, br, ry], idx) => {
    obstacles.push({
      id: `fishing_club_lodge_clearing_boulder_${idx}`,
      x: cx + bx,
      z: cz + bz,
      halfX: br * 1.14,
      halfZ: br * 0.92,
      rotY: ry,
      heightY: Math.max(0.85, br * 1.05),
      mat: 'concrete',
    });
  });

  // =========================================================================
  // 7. WOODLAND SHRUBS (FOUNDATION PERIMETER + CAMPFIRE CLEARING)
  // =========================================================================
  const foundationShrubs: readonly [number, number, number][] = [
    [6.02, -4.45, 0.50],
    [6.02, -2.85, 0.46],
    [6.02, 2.85, 0.46],
    [6.02, 4.55, 0.50],
    [5.45, 7.65, 0.54],
    [1.45, 7.65, 0.62],
    [-1.45, 7.65, 0.68],
    [-3.85, 7.65, 0.60],
  ];
  foundationShrubs.forEach(([sx, sz, sr], idx) => {
    const r = sr * 0.82 * s;
    obstacles.push({
      id: `fishing_club_lodge_foundation_shrub_${idx}`,
      x: cx + sx * s,
      z: cz + sz * s,
      halfX: r,
      halfZ: r,
      rotY: 0,
      heightY: Math.max(0.95, sr * 1.3 * s),
      mat: 'wood',
    });
  });

  const clearingShrubs: readonly [number, number, number][] = [
    [-1.2, 17.8, 0.96],
    [9.6, 18.8, 0.90],
    [3.2, 21.4, 0.94],
  ];
  clearingShrubs.forEach(([sx, sz, sr], idx) => {
    const r = sr * 0.92;
    obstacles.push({
      id: `fishing_club_lodge_clearing_shrub_${idx}`,
      x: cx + sx,
      z: cz + sz,
      halfX: r,
      halfZ: r,
      rotY: 0,
      heightY: Math.max(1.1, sr * 1.35),
      mat: 'wood',
    });
  });

  // =========================================================================
  // 8. FRAMING ALPINE PINE & BROADLEAF FOREST OAK TRUNKS AROUND LODGE & CLEARING
  // =========================================================================
  const pineTrunks: readonly [number, number, number][] = [
    [-7.4, -12.6, 1.24],
    [-7.4, 13.8, 1.26],
    [7.2, -12.6, 1.12],
    [-8.4, -4.4, 1.38],
    [-8.4, 3.8, 1.34],
    [-3.2, -13.8, 1.28],
    [1.8, -13.4, 1.18],
    [10.5, -13.8, 1.06],
    [-7.8, -16.8, 1.32],
    [-4.8, 17.6, 1.18],
    [-0.4, 22.4, 1.16],
    [6.2, 23.2, 1.14],
    [10.6, 15.8, 1.04],
  ];
  pineTrunks.forEach(([tx, tz, sc], idx) => {
    const r = 0.46 * sc;
    obstacles.push({
      id: `fishing_club_lodge_pine_${idx}`,
      x: cx + tx,
      z: cz + tz,
      halfX: r,
      halfZ: r,
      rotY: 0,
      heightY: 6.5 * sc,
      mat: 'wood',
    });
  });

  const oakTrunks: readonly [number, number, number][] = [
    [-3.2, 14.2, 0.96],
    [-6.8, -11.2, 0.94],
    [10.2, -10.8, 0.88],
  ];
  oakTrunks.forEach(([tx, tz, sc], idx) => {
    const r = 0.52 * sc;
    obstacles.push({
      id: `fishing_club_lodge_oak_${idx}`,
      x: cx + tx,
      z: cz + tz,
      halfX: r,
      halfZ: r,
      rotY: 0,
      heightY: 6.0 * sc,
      mat: 'wood',
    });
  });

  return obstacles;
}

/**
 * Isolated Hidden Forest Hollow landmarks (local coordinates; world Y = HIDDEN_FOREST_ORIGIN_Y + localY).
 * Note Cerria's player yaw convention: `fwdX = Math.cos(yaw)`, `fwdZ = -Math.sin(yaw)`.
 * So `yaw = Math.PI / 2` looks straight North (`-Z`) into the valley toward the lake, bridge, and waterfall.
 */
export const HIDDEN_FOREST_SPAWN = {
  x: -4.0,
  z: 36.5,
  yaw: Math.PI / 2,
} as const;

export const HIDDEN_FOREST_EXIT_GATE = {
  x: -0.2,
  z: 33.8,
  interactRadiusM: 4.5,
} as const;

export const HIDDEN_FOREST_WATERFALL_SPEC = {
  x: -11.5,
  z: -37.5,
  cliffTopY: 13.8,
  plungePoolX: -11.5,
  plungePoolZ: -33.2,
  plungePoolRadius: 6.8,
  sheetWidth: 7.4,
} as const;

export const HIDDEN_FOREST_LAKE_SPEC = {
  centerX: 9.5,
  centerZ: 5.5,
  radiusX: 17.5,
  radiusZ: 14.5,
} as const;

/**
 * Arched timber footbridge crossing the winding forest river at `z = -15.5`.
 */
export const HIDDEN_FOREST_BRIDGE_SPEC = {
  centerX: 1.6,
  centerZ: -15.5,
  minX: -7.4,
  maxX: 10.6,
  halfWidthZ: 2.15,
  baseDeckY: 0.42,
  archRiseY: 1.15,
} as const;

/**
 * Lakeside timber fishing pier extending North from the South shore into the Emerald Forest Lake.
 */
export const HIDDEN_FOREST_PIER_SPEC = {
  centerX: 7.2,
  minX: 5.3,
  maxX: 9.1,
  shoreZ: 22.8,
  tipZ: 12.6,
  deckY: 0.28,
} as const;

export const HIDDEN_FOREST_CAMPFIRE_SPEC = {
  x: -13.5,
  z: 24.5,
} as const;

/**
 * Scenic Eastern outflow river branching from the far East shore of the Forest Lake
 * (`x ≈ 23, z ≈ 6.2`) and winding deeper into the untamed forest (`x -> +66`).
 * Strictly non-enterable by players (visual depth + natural boulder/log rapids barrier).
 */
export const HIDDEN_FOREST_OUTFLOW_RIVER_SPEC = {
  startX: 21.5,
  endX: 66.0,
  mouthCenterZ: 6.2,
  baseHalfWidth: 4.15,
  playerBlockMaxX: 28.2,
  barrierMinZ: -6.0,
  barrierMaxZ: 18.5,
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Analytical winding river centerline `x(z)` flowing from the North waterfall plunge pool
 * (`z = -33`, `x ≈ -11.5`) down into the Emerald Forest Lake (`z = -6`, `x ≈ 3.5`).
 */
export function getHiddenForestRiverCenterX(z: number): number {
  const t = Math.max(0, Math.min(1, (z - -34.0) / 34.0));
  const baseLine = -11.5 + t * 17.5;
  const meander = Math.sin(t * Math.PI * 1.45 - 0.35) * 4.2;
  return baseLine + meander;
}

/**
 * Half-width of the forest river at coordinate `z`.
 */
export function getHiddenForestRiverHalfWidth(z: number): number {
  const t = Math.max(0, Math.min(1, (z - -34.0) / 34.0));
  return 4.1 + 1.4 * smoothstep(0.55, 1.0, t) + Math.sin(z * 0.22) * 0.35;
}

/**
 * Signed distance to the winding forest river (including the waterfall plunge pool).
 * Negative = inside river water, 0 = river shoreline, Positive = dry bank.
 */
export function evaluateHiddenForestRiverSdf(x: number, z: number): number {
  // Waterfall plunge pool at the North cliff base
  const poolDist =
    Math.hypot(
      x - HIDDEN_FOREST_WATERFALL_SPEC.plungePoolX,
      z - HIDDEN_FOREST_WATERFALL_SPEC.plungePoolZ,
    ) - HIDDEN_FOREST_WATERFALL_SPEC.plungePoolRadius;

  // River corridor from z = -34.5 to z = +2.0 (where it merges cleanly into the forest lake)
  const clampedZ = Math.max(-34.5, Math.min(2.0, z));
  const riverCx = getHiddenForestRiverCenterX(clampedZ);
  const riverHw = getHiddenForestRiverHalfWidth(clampedZ);
  const dx = x - riverCx;
  const dz = z - clampedZ;
  const channelDist = Math.hypot(dx, dz) - riverHw;

  return Math.min(poolDist, channelDist);
}

/**
 * Signed distance to the organic Emerald Forest Lake.
 * Negative = inside lake water, 0 = lakeshore, Positive = dry land.
 */
export function evaluateHiddenForestLakeSdf(x: number, z: number): number {
  const dx = x - HIDDEN_FOREST_LAKE_SPEC.centerX;
  const dz = z - HIDDEN_FOREST_LAKE_SPEC.centerZ;
  const angle = Math.atan2(dz, dx);
  // Subtle organic coves along the lake perimeter
  const organicWobble =
    1.0 +
    0.08 * Math.sin(angle * 3.0 + 0.6) +
    0.05 * Math.cos(angle * 5.0 - 0.4);
  const rx = HIDDEN_FOREST_LAKE_SPEC.radiusX * organicWobble;
  const rz = HIDDEN_FOREST_LAKE_SPEC.radiusZ * organicWobble;
  const normR = Math.hypot(dx / rx, dz / rz);
  const approxScale = Math.min(rx, rz);
  return (normR - 1.0) * approxScale;
}

/**
 * Analytical winding centerline `z(x)` for the non-enterable Eastern outflow river
 * draining from the Forest Lake (`x ≈ 21.5, z ≈ 6.2`) deep into the Eastern forest (`x = 66`).
 */
export function getHiddenForestOutflowRiverCenterZ(x: number): number {
  const spec = HIDDEN_FOREST_OUTFLOW_RIVER_SPEC;
  const span = Math.max(1e-4, spec.endX - spec.startX);
  const t = Math.max(0, Math.min(1, (x - spec.startX) / span));
  // Gentle organic meander curving slightly North-East then meandering deeper into the woods
  return spec.mouthCenterZ - t * 6.5 + Math.sin(t * Math.PI * 1.65) * 3.8;
}

/**
 * Half-width of the Eastern outflow river at coordinate `x`.
 * Widens slightly at the lake mouth and narrows organically into forested rapids.
 */
export function getHiddenForestOutflowRiverHalfWidth(x: number): number {
  const spec = HIDDEN_FOREST_OUTFLOW_RIVER_SPEC;
  const span = Math.max(1e-4, spec.endX - spec.startX);
  const t = Math.max(0, Math.min(1, (x - spec.startX) / span));
  const mouthFlare = (1.0 - smoothstep(0.0, 0.22, t)) * 1.65;
  return spec.baseHalfWidth + mouthFlare - t * 0.75 + Math.sin(x * 0.24) * 0.28;
}

/**
 * Signed distance to the non-enterable Eastern outflow river.
 * Negative = inside river water, 0 = river shoreline, Positive = dry forest bank.
 */
export function evaluateHiddenForestOutflowRiverSdf(x: number, z: number): number {
  const spec = HIDDEN_FOREST_OUTFLOW_RIVER_SPEC;
  const clampedX = Math.max(spec.startX, Math.min(spec.endX, x));
  const centerZ = getHiddenForestOutflowRiverCenterZ(clampedX);
  const halfW = getHiddenForestOutflowRiverHalfWidth(clampedX);
  return Math.hypot(x - clampedX, z - centerZ) - halfW;
}

export interface HiddenForestWaterSdfSample {
  waterSdf: number;
  riverSdf: number;
  lakeSdf: number;
  outflowRiverSdf: number;
  dominantZone: 'forest_river' | 'forest_lake';
}

export function evaluateHiddenForestWaterSdf(
  x: number,
  z: number,
): HiddenForestWaterSdfSample {
  const riverSdf = evaluateHiddenForestRiverSdf(x, z);
  const lakeSdf = evaluateHiddenForestLakeSdf(x, z);
  const outflowRiverSdf = evaluateHiddenForestOutflowRiverSdf(x, z);
  const waterSdf = Math.min(riverSdf, lakeSdf, outflowRiverSdf);
  const dominantZone: 'forest_river' | 'forest_lake' =
    lakeSdf <= Math.min(riverSdf, outflowRiverSdf) + 0.8 ? 'forest_lake' : 'forest_river';
  return { waterSdf, riverSdf, lakeSdf, outflowRiverSdf, dominantZone };
}

export function isPointOnHiddenForestBridge(x: number, z: number, pad = 0.0): boolean {
  const b = HIDDEN_FOREST_BRIDGE_SPEC;
  return (
    x >= b.minX - pad &&
    x <= b.maxX + pad &&
    Math.abs(z - b.centerZ) <= b.halfWidthZ + pad
  );
}

export function getHiddenForestBridgeDeckY(x: number): number {
  const b = HIDDEN_FOREST_BRIDGE_SPEC;
  const span = Math.max(1e-4, b.maxX - b.minX);
  const u = Math.max(0, Math.min(1, (x - b.minX) / span));
  return b.baseDeckY + Math.sin(u * Math.PI) * b.archRiseY;
}

export function isPointOnHiddenForestPier(x: number, z: number, pad = 0.0): boolean {
  const p = HIDDEN_FOREST_PIER_SPEC;
  return (
    x >= p.minX - pad &&
    x <= p.maxX + pad &&
    z >= p.tipZ - pad &&
    z <= p.shoreZ + pad
  );
}

/**
 * Analytical terrain heightfield for the isolated Hidden Forest Hollow (local Y).
 */
export function getHiddenForestTerrainY(x: number, z: number): number {
  const { waterSdf, outflowRiverSdf } = evaluateHiddenForestWaterSdf(x, z);

  // Gentle organic mossy meadow rolling height
  const microRoll =
    Math.sin(x * 0.095 + 0.4) * Math.cos(z * 0.088 - 0.3) * 0.42 +
    Math.sin((x + z) * 0.055) * 0.24;

  // Keep spawn trailhead and expanded lakeside camping ground glade gently leveled
  const distToTrailhead = Math.hypot(x - HIDDEN_FOREST_SPAWN.x, z - HIDDEN_FOREST_SPAWN.z);
  const trailheadFlat = 1.0 - smoothstep(4.5, 11.5, distToTrailhead);
  const distToCamp = Math.hypot(x - HIDDEN_FOREST_CAMPFIRE_SPEC.x, z - HIDDEN_FOREST_CAMPFIRE_SPEC.z);
  const campFlat = 1.0 - smoothstep(5.5, 11.5, distToCamp);
  const campMeadowDist = Math.hypot((x - -7.2) / 9.8, (z - 23.6) / 6.5);
  const campMeadowFlat = 1.0 - smoothstep(0.65, 1.25, campMeadowDist);
  const flatMask = Math.max(trailheadFlat, campFlat, campMeadowFlat);

  let groundY = 0.42 + microRoll * (1.0 - flatMask * 0.85);

  // Carve smooth riverbed & lakebed below water surface (-0.35m)
  if (waterSdf < 2.8) {
    const bankT = smoothstep(-3.6, 2.8, waterSdf);
    const bedDepth = -2.35;
    groundY = bedDepth + (groundY - bedDepth) * bankT;
  }

  // Valley perimeter mossy cliff amphitheater (carved open along the Eastern outflow river gorge!)
  const radialDist = Math.hypot(x, z);
  const rimT = smoothstep(38.0, 52.0, radialDist);
  let rimHeight = rimT * rimT * 10.5;

  // Carve a realistic forested river gorge through the East rim so the outflow stream flows cleanly away
  if (x > HIDDEN_FOREST_OUTFLOW_RIVER_SPEC.startX - 2.0) {
    const outCenterZ = getHiddenForestOutflowRiverCenterZ(x);
    const outHalfW = getHiddenForestOutflowRiverHalfWidth(x);
    const distFromOutflowCenter = Math.abs(z - outCenterZ);
    // Keep the riverbed and immediate sloped banks low, rising into wooded gorge walls on both flanks
    const gorgeCutMask = 1.0 - smoothstep(outHalfW + 1.4, outHalfW + 10.5, distFromOutflowCenter);
    rimHeight *= 1.0 - gorgeCutMask * 0.96;
  }

  // Dramatic North Waterfall Cliff Wall behind the plunge pool:
  // Recess the cliff toe northward inside the waterfall plunge cove (x ≈ -11.5) so the falling
  // water cascade drops all the way into the deep plunge pool without clipping the terrain slope.
  const wfDx = x - HIDDEN_FOREST_WATERFALL_SPEC.x;
  const wfCoveMask = Math.exp(-Math.pow(wfDx / 4.4, 2));
  if (z < -30.0) {
    rimHeight *= 1.0 - wfCoveMask * (1.0 - smoothstep(37.5, 42.0, -z)) * 0.96;
  }
  const cliffStartNegZ = 32.5 + wfCoveMask * 4.8;
  const northCliffT = smoothstep(cliffStartNegZ, 42.5, -z);
  const waterfallShoulder = 1.0 - 0.32 * Math.exp(-Math.pow(wfDx / 5.2, 2));
  const northCliffHeight = northCliffT * 13.8 * waterfallShoulder;

  // Ensure underwater outflow river channel stays strictly below water surface even past the East rim
  const combinedY = groundY + Math.max(rimHeight, northCliffHeight);
  if (outflowRiverSdf < 2.2) {
    const canyonBlend = smoothstep(-2.4, 2.2, outflowRiverSdf);
    return -1.85 + (combinedY - -1.85) * canyonBlend;
  }
  return combinedY;
}

/**
 * Walkable surface Y (local coordinates) including the arched timber bridge and lakeside fishing pier.
 */
export function getHiddenForestWalkableY(x: number, z: number): number {
  const terrainY = getHiddenForestTerrainY(x, z);
  if (isPointOnHiddenForestBridge(x, z, 0.25)) {
    return Math.max(terrainY, getHiddenForestBridgeDeckY(x));
  }
  if (isPointOnHiddenForestPier(x, z, 0.2)) {
    return Math.max(terrainY, HIDDEN_FOREST_PIER_SPEC.deckY);
  }
  return terrainY;
}

/**
 * Clamps a player inside the playable Hidden Forest Hollow amphitheater,
 * allowing free traversal across the arched river bridge and lakeside fishing pier
 * while preventing wading into deep river/lake water.
 */
export function clampHiddenForestPlayerPosition(
  x: number,
  z: number,
  prevX?: number,
  prevZ?: number,
): { x: number; z: number } {
  let nx = Math.max(
    HIDDEN_FOREST_HOLLOW_BOUNDS.minX + 4.0,
    Math.min(HIDDEN_FOREST_HOLLOW_BOUNDS.maxX - 4.0, x),
  );
  let nz = Math.max(
    HIDDEN_FOREST_HOLLOW_BOUNDS.minZ + 6.0,
    Math.min(HIDDEN_FOREST_HOLLOW_BOUNDS.maxZ - 5.5, z),
  );

  // Keep player inside the walkable valley bowl in front of the south tree line
  const r = Math.hypot(nx, nz);
  if (r > HIDDEN_FOREST_HOLLOW_BOUNDS.playableRadiusM) {
    const scale = HIDDEN_FOREST_HOLLOW_BOUNDS.playableRadiusM / r;
    nx *= scale;
    nz *= scale;
  }

  // Strictly block player from entering the scenic Eastern outflow river & distant wooded canyon
  const outSpec = HIDDEN_FOREST_OUTFLOW_RIVER_SPEC;
  if (
    nx > outSpec.playerBlockMaxX &&
    nz >= outSpec.barrierMinZ &&
    nz <= outSpec.barrierMaxZ
  ) {
    nx = outSpec.playerBlockMaxX;
  }
  // Never allow walking past the main valley east boundary into the distant outflow gorge
  if (nx > 42.0) {
    nx = 42.0;
  }

  // Keep away from steep waterfall cliff face in the far north
  if (nz < -34.2) {
    nz = -34.2;
  }

  // Allow free walking on the arched river bridge and lakeside fishing pier
  if (isPointOnHiddenForestBridge(nx, nz, 0.0) || isPointOnHiddenForestPier(nx, nz, 0.0)) {
    return { x: nx, z: nz };
  }

  // Prevent walking into deep water (`waterSdf < -0.45`)
  const sample = evaluateHiddenForestWaterSdf(nx, nz);
  if (sample.waterSdf < -0.45) {
    // Push smoothly along numerical gradient of waterSdf back onto the shoreline
    const eps = 0.25;
    const gx =
      evaluateHiddenForestWaterSdf(nx + eps, nz).waterSdf -
      evaluateHiddenForestWaterSdf(nx - eps, nz).waterSdf;
    const gz =
      evaluateHiddenForestWaterSdf(nx, nz + eps).waterSdf -
      evaluateHiddenForestWaterSdf(nx, nz - eps).waterSdf;
    const gLen = Math.hypot(gx, gz);
    if (gLen > 1e-4) {
      const pushDist = -0.35 - sample.waterSdf;
      nx += (gx / gLen) * pushDist;
      nz += (gz / gLen) * pushDist;
    } else if (typeof prevX === 'number' && typeof prevZ === 'number') {
      return { x: prevX, z: prevZ };
    }
  }

  // Re-enforce non-enterable Eastern outflow river boundary after shoreline push-out
  if (
    nx > outSpec.playerBlockMaxX &&
    nz >= outSpec.barrierMinZ &&
    nz <= outSpec.barrierMaxZ
  ) {
    nx = outSpec.playerBlockMaxX;
  }

  // Campfire stone ring soft avoidance
  const campDx = nx - HIDDEN_FOREST_CAMPFIRE_SPEC.x;
  const campDz = nz - HIDDEN_FOREST_CAMPFIRE_SPEC.z;
  const campDist = Math.hypot(campDx, campDz);
  if (campDist < 1.35 && campDist > 1e-4) {
    nx = HIDDEN_FOREST_CAMPFIRE_SPEC.x + (campDx / campDist) * 1.35;
    nz = HIDDEN_FOREST_CAMPFIRE_SPEC.z + (campDz / campDist) * 1.35;
  }

  return { x: nx, z: nz };
}

export interface HiddenForestFishingWaterDetection extends FishingWaterDetection {
  waterTargetX: number;
  waterTargetZ: number;
  aimYaw: number;
}

/**
 * Detects whether the player inside Hidden Forest Hollow is within casting range
 * of either the winding Forest River (including from the arched bridge) or the
 * Emerald Forest Lake (including from the lakeside timber fishing pier).
 */
export function detectHiddenForestFishingWater(
  localX: number,
  localZ: number,
): HiddenForestFishingWaterDetection {
  const onPier = isPointOnHiddenForestPier(localX, localZ, 0.45);
  const onBridge = isPointOnHiddenForestBridge(localX, localZ, 0.45);
  const sample = evaluateHiddenForestWaterSdf(localX, localZ);

  // Compute exact direction into deeper water via negative waterSdf gradient
  const eps = 0.35;
  const gx =
    evaluateHiddenForestWaterSdf(localX + eps, localZ).waterSdf -
    evaluateHiddenForestWaterSdf(localX - eps, localZ).waterSdf;
  const gz =
    evaluateHiddenForestWaterSdf(localX, localZ + eps).waterSdf -
    evaluateHiddenForestWaterSdf(localX, localZ - eps).waterSdf;
  const gLen = Math.hypot(gx, gz);

  let dirX = 0;
  let dirZ = -1;
  if (onPier) {
    // From the pier, aim North-East straight toward the deep center of the Emerald Forest Lake
    const dx = HIDDEN_FOREST_LAKE_SPEC.centerX - localX;
    const dz = HIDDEN_FOREST_LAKE_SPEC.centerZ - localZ;
    const d = Math.hypot(dx, dz) || 1;
    dirX = dx / d;
    dirZ = dz / d;
  } else if (onBridge) {
    // From the arched bridge, aim slightly upstream/downstream along the river channel
    dirX = 0.12;
    dirZ = -0.99;
  } else if (gLen > 1e-4) {
    dirX = -gx / gLen;
    dirZ = -gz / gLen;
  }

  const waterTargetX = localX + dirX * 14.0;
  const waterTargetZ = localZ + dirZ * 14.0;
  // Cerria yaw convention: fwdX = cos(yaw), fwdZ = -sin(yaw) -> yaw = atan2(-dz, dx)
  const aimYaw = Math.atan2(-dirZ, dirX);

  const zoneId: FishingWaterZoneId = onPier
    ? 'forest_lake'
    : onBridge
      ? 'forest_river'
      : sample.dominantZone;

  const maxCastShoreDist = zoneId === 'forest_lake' ? 7.8 : 6.8;
  const canFish = onPier || onBridge || sample.waterSdf <= maxCastShoreDist;

  return {
    canFish,
    zoneId: canFish ? zoneId : null,
    zoneLabel: canFish
      ? zoneId === 'forest_lake'
        ? 'Hidden Forest Lake'
        : 'Hidden Forest River'
      : null,
    distanceToWaterM: Number(Math.max(0, onPier || onBridge ? 0 : sample.waterSdf).toFixed(1)),
    waterTargetX,
    waterTargetZ,
    aimYaw,
  };
}
