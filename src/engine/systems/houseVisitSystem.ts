/**
 * Dedicated Private House Walk-In Exploration System (`house_visit`).
 *
 * Extracts Private House playable-area clamping, courtyard + interior collider
 * classification, smooth floor elevation grounding, wooden garden gate exit
 * proximity, and damped anti-wall-clipping camera resolution out of the
 * monolithic arena file into a pure, testable, zero-allocation engine system.
 */

import {
  INDOOR_ORBIT_CAMERA_CONFIG,
  computeIndoorRoomOrbitCameraPose,
  getHouseVisitBounds,
  getHouseVisitFloorY,
  type HouseCameraObstructionBox,
  type HouseVisitModelId,
  type IndoorRoomOrbitCameraPose,
} from '../../game/cerriaCafeRules';
import type { HouseSceneColliderAabb } from '../../game/cerriaHouseSceneBuilder';

export const HOUSE_VISIT_PLAYER_RADIUS = 0.28;

const HOUSE_VISIT_SOLID_COLLIDER_PREFIXES = [
  'Col_Wall_',
  'Col_Part_',
  'Col_Kitchen_',
  'Col_Courtyard_',
  'Col_Lantern_',
  'Col_Maple_',
  'Col_ZenRocks_',
  'Col_Bamboo_',
  'Col_MainSlide_',
  'Col_BedSlide_',
  // Spring Courtyard Villa (`spring_courtyard_villa.glb`) solid architecture & props
  'Col_Int_',
  'Col_Perim_',
  'Col_Balc_',
  'Col_Rail_',
  'Col_Front_Planter_',
  'Col_Portico_Col_',
  'Col_Gazebo_',
  'Col_Lounger_',
  'Col_Tree_',
  'Col_RoofPergola_',
  'Col_RoofPlanter_',
] as const;

const HOUSE_VISIT_SOLID_COLLIDER_NAMES = new Set([
  'Col_Wardrobe',
  'Col_BathTub',
  'Col_Lotus_Pond',
  // Spring Courtyard Villa named solids
  'Col_Fireplace',
  'Col_Pool_Basin',
  'Col_Front_Fountain',
  'Col_Stair_SideRail',
]);

/** Returns true when a GLB `Col_*` footprint should block walk-in movement. */
export function isHouseVisitSolidCollider(collider: Pick<HouseSceneColliderAabb, 'name'>): boolean {
  if (collider.name.startsWith('Col_Floor_')) return false;
  if (HOUSE_VISIT_SOLID_COLLIDER_NAMES.has(collider.name)) return true;
  for (let i = 0; i < HOUSE_VISIT_SOLID_COLLIDER_PREFIXES.length; i++) {
    if (collider.name.startsWith(HOUSE_VISIT_SOLID_COLLIDER_PREFIXES[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true when a collider's vertical span `[minY, maxY]` overlaps the
 * player's body height band at `playerFloorY` (`[floorY + 0.18, floorY + 1.48]`).
 * Prevents 2nd-floor walls (like `Col_Wall_South_F2_Mid` / `Col_Wall_North_F2_2`)
 * from creating invisible walls across 1st-floor doorways and prevents 1st-floor
 * partitions/furniture from blocking 2nd-floor suites.
 */
export function doesHouseColliderBlockPlayerAtY(
  collider: Pick<HouseSceneColliderAabb, 'minY' | 'maxY'>,
  playerFloorY: number,
): boolean {
  if (collider.minY === undefined || collider.maxY === undefined) return true;
  const bodyBottom = playerFloorY + 0.18;
  const bodyTop = playerFloorY + 1.48;
  return collider.maxY > bodyBottom && collider.minY < bodyTop;
}

export interface HouseVisitDampedCameraPose {
  fovDeg: number;
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  obstructionRatio: number;
}

export interface HouseVisitExitProximity {
  near: boolean;
  distance: number;
}

export interface HouseVisitSystemHandle {
  /** Updates the active apartment building model (`glass_modern` vs `spring_courtyard_villa`). */
  setActiveModelId: (modelId: HouseVisitModelId) => void;
  /** Returns the active apartment building model id. */
  getActiveModelId: () => HouseVisitModelId;
  /** Resets floor elevation and camera damping when entering `house_visit`. */
  resetOnEnter: (spawnX?: number, spawnZ?: number) => void;
  /** Returns current smoothly damped room-local floor Y. */
  getCurrentFloorY: () => number;
  /** Advances smooth floor elevation toward the exact surface at `(x, z)`. */
  stepFloorY: (x: number, z: number, dtSec: number, isVisitMode: boolean) => number;
  /** Clamps `(x, z)` strictly inside the active model's playable courtyard bounds. */
  clampPlayableXZ: (pos: { x: number; z: number }, margin?: number) => void;
  /** Returns true when a click-to-walk target lies inside the playable courtyard. */
  isClickPointInsidePlayableBounds: (x: number, z: number, margin?: number) => boolean;
  /** Evaluates distance & proximity to the active exit portal. */
  evaluateExitProximity: (x: number, z: number) => HouseVisitExitProximity;
  /**
   * Computes the playable-area anti-wall-clipping orbit camera pose with
   * instant pull-in on wall obstruction and exponential ease-out recovery.
   * Reuses an internal output object to avoid per-frame allocations.
   */
  resolveDampedCameraPose: (params: {
    originY: number;
    anchorX: number;
    anchorZ: number;
    yaw: number;
    pitch: number;
    dist: number;
    dtSec: number;
    obstructionBoxes?: readonly HouseCameraObstructionBox[];
  }) => Readonly<HouseVisitDampedCameraPose>;
}

function clampValue(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createHouseVisitSystem(): HouseVisitSystemHandle {
  let activeModelId: HouseVisitModelId = 'glass_modern';
  const initialBounds = getHouseVisitBounds(activeModelId);
  let currentFloorY = getHouseVisitFloorY(
    initialBounds.spawnX,
    initialBounds.spawnZ,
    activeModelId,
  );
  let camObstructionRatio = 1.0;

  // Reusable output object (zero per-frame heap allocation in 60FPS loop)
  const scratchCameraPose: HouseVisitDampedCameraPose = {
    fovDeg: INDOOR_ORBIT_CAMERA_CONFIG.house_visit.fovDeg,
    camX: 0,
    camY: 0,
    camZ: 0,
    lookX: 0,
    lookY: 0,
    lookZ: 0,
    obstructionRatio: 1,
  };

  const setActiveModelId = (modelId: HouseVisitModelId) => {
    activeModelId = modelId;
  };

  const resetOnEnter = (spawnX?: number, spawnZ?: number) => {
    const bounds = getHouseVisitBounds(activeModelId);
    const sx = spawnX ?? bounds.spawnX;
    const sz = spawnZ ?? bounds.spawnZ;
    currentFloorY = getHouseVisitFloorY(sx, sz, activeModelId, 0.02);
    camObstructionRatio = 1.0;
  };

  const stepFloorY = (x: number, z: number, dtSec: number, isVisitMode: boolean): number => {
    const targetY = isVisitMode
      ? getHouseVisitFloorY(x, z, activeModelId, currentFloorY)
      : activeModelId === 'spring_courtyard_villa'
        ? 0.2
        : 0;
    const safeDt = clampValue(dtSec, 0, 0.05);
    const alpha = 1 - Math.exp(-safeDt * 16.0);
    currentFloorY += (targetY - currentFloorY) * alpha;
    return currentFloorY;
  };

  const clampPlayableXZ = (
    pos: { x: number; z: number },
    margin: number = HOUSE_VISIT_PLAYER_RADIUS,
  ) => {
    const bounds = getHouseVisitBounds(activeModelId);
    pos.x = clampValue(pos.x, bounds.minX + margin, bounds.maxX - margin);
    pos.z = clampValue(pos.z, bounds.minZ + margin, bounds.maxZ - margin);
  };

  const isClickPointInsidePlayableBounds = (x: number, z: number, margin = 0.34): boolean => {
    const bounds = getHouseVisitBounds(activeModelId);
    return (
      x >= bounds.minX + margin &&
      x <= bounds.maxX - margin &&
      z >= bounds.minZ + margin &&
      z <= bounds.maxZ - margin
    );
  };

  const evaluateExitProximity = (x: number, z: number): HouseVisitExitProximity => {
    const bounds = getHouseVisitBounds(activeModelId);
    const distance = Math.hypot(x - bounds.exitX, z - bounds.exitZ);
    return {
      near: distance <= bounds.exitTriggerRadius,
      distance,
    };
  };

  const resolveDampedCameraPose: HouseVisitSystemHandle['resolveDampedCameraPose'] = ({
    originY,
    anchorX,
    anchorZ,
    yaw,
    pitch,
    dist,
    dtSec,
    obstructionBoxes,
  }) => {
    const rawPose: IndoorRoomOrbitCameraPose = computeIndoorRoomOrbitCameraPose({
      roomKind: 'house_visit',
      originY,
      anchorX,
      anchorZ,
      yaw,
      pitch,
      dist,
      obstructionBoxes,
      houseModelId: activeModelId,
      anchorFloorY: currentFloorY,
    });

    const targetRatio = rawPose.obstructionRatio ?? 1.0;
    if (targetRatio <= camObstructionRatio) {
      // Snap inward immediately on obstruction so camera never clips a wall for even 1 frame
      camObstructionRatio = targetRatio;
    } else {
      const easeAlpha = 1 - Math.exp(-clampValue(dtSec, 0, 0.05) * 10.0);
      camObstructionRatio += (targetRatio - camObstructionRatio) * easeAlpha;
    }

    const scaleAlongRay =
      targetRatio > 1e-4 ? Math.min(1.0, camObstructionRatio / targetRatio) : 1.0;

    scratchCameraPose.fovDeg = rawPose.fovDeg;
    scratchCameraPose.lookX = rawPose.lookX;
    scratchCameraPose.lookY = rawPose.lookY;
    scratchCameraPose.lookZ = rawPose.lookZ;
    scratchCameraPose.camX = rawPose.lookX + (rawPose.camX - rawPose.lookX) * scaleAlongRay;
    scratchCameraPose.camY = rawPose.lookY + (rawPose.camY - rawPose.lookY) * scaleAlongRay;
    scratchCameraPose.camZ = rawPose.lookZ + (rawPose.camZ - rawPose.lookZ) * scaleAlongRay;
    scratchCameraPose.obstructionRatio = camObstructionRatio;
    return scratchCameraPose;
  };

  return {
    setActiveModelId,
    getActiveModelId: () => activeModelId,
    resetOnEnter,
    getCurrentFloorY: () => currentFloorY,
    stepFloorY,
    clampPlayableXZ,
    isClickPointInsidePlayableBounds,
    evaluateExitProximity,
    resolveDampedCameraPose,
  };
}
