import {
  computeRoutePolylineLength,
  planCityClickToWalkRoute,
  type CityNavGridHandle,
} from './cerriaClickToWalkRules';

export interface WaypointPoint2D {
  x: number;
  z: number;
}

export interface ScooterWaypointGuideState {
  waypoints: WaypointPoint2D[];
  targetX: number;
  targetZ: number;
  lastPlanAtMs: number;
  lastPlanFromX: number;
  lastPlanFromZ: number;
  wasRidingScooter: boolean;
}

export interface ScooterWaypointRouteResult {
  waypoints: WaypointPoint2D[];
  totalDistanceM: number;
  reachable: boolean;
}

export interface PolylineProgressResult {
  activePolyline: WaypointPoint2D[];
  remainingDistanceM: number;
  offRouteDistanceM: number;
  closestSegmentIndex: number;
}

export interface PolylineSamplePoint {
  x: number;
  z: number;
  yaw: number;
}

export const SCOOTER_WAYPOINT_REPLAN_INTERVAL_MS = 420;
export const SCOOTER_WAYPOINT_TARGET_MOVE_THRESHOLD_M = 1.5;
export const SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M = 6.5;

export function createScooterWaypointGuideState(): ScooterWaypointGuideState {
  return {
    waypoints: [],
    targetX: Number.NaN,
    targetZ: Number.NaN,
    lastPlanAtMs: 0,
    lastPlanFromX: Number.NaN,
    lastPlanFromZ: Number.NaN,
    wasRidingScooter: false,
  };
}

export function resetScooterWaypointGuideState(state: ScooterWaypointGuideState): void {
  state.waypoints = [];
  state.targetX = Number.NaN;
  state.targetZ = Number.NaN;
  state.lastPlanAtMs = 0;
  state.lastPlanFromX = Number.NaN;
  state.lastPlanFromZ = Number.NaN;
  state.wasRidingScooter = false;
}

/**
 * Plans the shortest legal scooter route along Cerria's road network using the
 * traffic-aware scooter A* nav grid (enforcing one-way tram ring legality,
 * left-lane driving bias on two-way roads, and static obstacle clearance).
 */
export function planTrafficCompliantScooterWaypointRoute(
  scooterNav: CityNavGridHandle,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
): ScooterWaypointRouteResult {
  const directDist = Math.hypot(goalX - startX, goalZ - startZ);
  if (directDist <= 2.5) {
    return {
      waypoints: [{ x: goalX, z: goalZ }],
      totalDistanceM: directDist,
      reachable: true,
    };
  }

  const planned = planCityClickToWalkRoute(scooterNav, startX, startZ, goalX, goalZ, {
    maxIterations: 48000,
  });

  const waypoints: WaypointPoint2D[] = [];
  for (let i = 0; i < planned.waypoints.length; i++) {
    const pt = planned.waypoints[i];
    const prev = waypoints.length > 0 ? waypoints[waypoints.length - 1] : null;
    if (!prev || Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.25) {
      waypoints.push({ x: pt.x, z: pt.z });
    }
  }

  // Ensure the final last-mile pin reaches the exact job target if the nav-grid goal snapped slightly
  if (waypoints.length === 0) {
    waypoints.push({ x: goalX, z: goalZ });
  } else {
    const tail = waypoints[waypoints.length - 1];
    if (Math.hypot(goalX - tail.x, goalZ - tail.z) > 0.75) {
      waypoints.push({ x: goalX, z: goalZ });
    }
  }

  return {
    waypoints,
    totalDistanceM: computeRoutePolylineLength(startX, startZ, waypoints, 0),
    reachable: planned.reachable,
  };
}

/**
 * Projects the player's current position onto the planned road polyline and trims
 * all road segments already passed so the GPS ribbon always leads forward.
 */
export function advancePolylineFromActor(
  actorX: number,
  actorZ: number,
  waypoints: ReadonlyArray<WaypointPoint2D>,
): PolylineProgressResult {
  if (waypoints.length === 0) {
    return {
      activePolyline: [{ x: actorX, z: actorZ }],
      remainingDistanceM: 0,
      offRouteDistanceM: Infinity,
      closestSegmentIndex: 0,
    };
  }

  if (waypoints.length === 1) {
    const d = Math.hypot(waypoints[0].x - actorX, waypoints[0].z - actorZ);
    return {
      activePolyline: [
        { x: actorX, z: actorZ },
        { x: waypoints[0].x, z: waypoints[0].z },
      ],
      remainingDistanceM: d,
      offRouteDistanceM: 0,
      closestSegmentIndex: 0,
    };
  }

  // Find closest projection point on any segment of `waypoints`
  let bestDistSq = Infinity;
  let bestSegIdx = 0;
  let bestProjX = waypoints[0].x;
  let bestProjZ = waypoints[0].z;

  for (let i = 0; i + 1 < waypoints.length; i++) {
    const ax = waypoints[i].x;
    const az = waypoints[i].z;
    const bx = waypoints[i + 1].x;
    const bz = waypoints[i + 1].z;
    const abx = bx - ax;
    const abz = bz - az;
    const abLenSq = abx * abx + abz * abz;
    const t =
      abLenSq > 1e-6
        ? Math.max(0, Math.min(1, ((actorX - ax) * abx + (actorZ - az) * abz) / abLenSq))
        : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = actorX - px;
    const dz = actorZ - pz;
    const distSq = dx * dx + dz * dz;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestSegIdx = i;
      bestProjX = px;
      bestProjZ = pz;
    }
  }

  // Also check distance to the first vertex itself when actor is still approaching the start of the path
  const startDx = actorX - waypoints[0].x;
  const startDz = actorZ - waypoints[0].z;
  const startDistSq = startDx * startDx + startDz * startDz;
  const offRouteDistanceM = Math.sqrt(Math.min(bestDistSq, startDistSq));

  const activePolyline: WaypointPoint2D[] = [{ x: actorX, z: actorZ }];

  // If actor is slightly off the road centerline, gently rejoin the projected point if ahead enough
  const projDistFromActor = Math.hypot(bestProjX - actorX, bestProjZ - actorZ);
  const nextVertex = waypoints[bestSegIdx + 1];
  const nextDistFromProj = Math.hypot(nextVertex.x - bestProjX, nextVertex.z - bestProjZ);
  if (projDistFromActor > 1.2 && nextDistFromProj > 1.0) {
    activePolyline.push({ x: bestProjX, z: bestProjZ });
  }

  for (let i = bestSegIdx + 1; i < waypoints.length; i++) {
    const pt = waypoints[i];
    const prev = activePolyline[activePolyline.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.35) {
      activePolyline.push({ x: pt.x, z: pt.z });
    }
  }

  // Guarantee final destination vertex is present
  const finalGoal = waypoints[waypoints.length - 1];
  const lastActive = activePolyline[activePolyline.length - 1];
  if (Math.hypot(finalGoal.x - lastActive.x, finalGoal.z - lastActive.z) > 0.15) {
    activePolyline.push({ x: finalGoal.x, z: finalGoal.z });
  }

  let remainingDistanceM = 0;
  for (let i = 0; i + 1 < activePolyline.length; i++) {
    remainingDistanceM += Math.hypot(
      activePolyline[i + 1].x - activePolyline[i].x,
      activePolyline[i + 1].z - activePolyline[i].z,
    );
  }

  return {
    activePolyline,
    remainingDistanceM,
    offRouteDistanceM,
    closestSegmentIndex: bestSegIdx,
  };
}

/**
 * Decides whether the cached traffic-compliant scooter route should be replanned.
 */
export function shouldReplanScooterWaypointRoute(params: {
  state: ScooterWaypointGuideState;
  nowMs: number;
  actorX: number;
  actorZ: number;
  targetX: number;
  targetZ: number;
  offRouteDistanceM: number;
}): boolean {
  const { state, nowMs, targetX, targetZ, offRouteDistanceM } = params;
  if (!state.wasRidingScooter || state.waypoints.length === 0) {
    return true;
  }
  const targetShift = Math.hypot(targetX - state.targetX, targetZ - state.targetZ);
  if (!Number.isFinite(targetShift) || targetShift > SCOOTER_WAYPOINT_TARGET_MOVE_THRESHOLD_M) {
    return true;
  }
  if (nowMs - state.lastPlanAtMs < SCOOTER_WAYPOINT_REPLAN_INTERVAL_MS) {
    return false;
  }
  if (offRouteDistanceM > SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M) {
    return true;
  }
  return false;
}

/**
 * Samples an exact `(x, z, yaw)` point at arc-length `distanceAlongM` along a polyline
 * so 3D waypoint chevrons curve smoothly around road intersections and lanes.
 */
export function samplePolylineAtDistance(
  polyline: ReadonlyArray<WaypointPoint2D>,
  distanceAlongM: number,
): PolylineSamplePoint | null {
  if (polyline.length < 2) return null;

  let accumulated = 0;
  let lastValidYaw = 0;

  for (let i = 0; i + 1 < polyline.length; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-4) continue;
    lastValidYaw = Math.atan2(dx, dz);

    if (distanceAlongM <= accumulated + segLen || i === polyline.length - 2) {
      const localT = Math.max(0, Math.min(1, (distanceAlongM - accumulated) / segLen));
      return {
        x: a.x + dx * localT,
        z: a.z + dz * localT,
        yaw: lastValidYaw,
      };
    }
    accumulated += segLen;
  }

  const tail = polyline[polyline.length - 1];
  return { x: tail.x, z: tail.z, yaw: lastValidYaw };
}
