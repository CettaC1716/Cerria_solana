import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCityNavGrid,
} from './cerriaClickToWalkRules';
import {
  classifyRoadAt,
  evaluateRoadNetworkSdf,
} from './cerriaPlanetCurvature';
import {
  SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M,
  SCOOTER_WAYPOINT_REPLAN_INTERVAL_MS,
  advancePolylineFromActor,
  createScooterWaypointGuideState,
  planTrafficCompliantScooterWaypointRoute,
  resetScooterWaypointGuideState,
  samplePolylineAtDistance,
  shouldReplanScooterWaypointRoute,
  type WaypointPoint2D,
} from './cerriaScooterWaypointGuide';

function measureAsphaltFraction(
  startX: number,
  startZ: number,
  waypoints: ReadonlyArray<WaypointPoint2D>,
): number {
  const pts = [{ x: startX, z: startZ }, ...waypoints];
  let totalLen = 0;
  let asphaltLen = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const segLen = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(segLen / 1.0));
    const stepLen = segLen / steps;
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const sx = pts[i].x + dx * t;
      const sz = pts[i].z + dz * t;
      totalLen += stepLen;
      if (evaluateRoadNetworkSdf(sx, sz) <= 0.6) {
        asphaltLen += stepLen;
      }
    }
  }
  return totalLen > 0 ? asphaltLen / totalLen : 0;
}

function measureWrongWayTramMeters(
  startX: number,
  startZ: number,
  waypoints: ReadonlyArray<WaypointPoint2D>,
): number {
  const pts = [{ x: startX, z: startZ }, ...waypoints];
  let wrongWayM = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.05) continue;
    const headX = dx / segLen;
    const headZ = dz / segLen;
    const steps = Math.max(1, Math.ceil(segLen / 0.5));
    const stepLen = segLen / steps;
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const sx = pts[i].x + dx * t;
      const sz = pts[i].z + dz * t;
      const cls = classifyRoadAt(sx, sz);
      if (
        cls.tramCenterlineDistM <= cls.tramHalfWidthM + 0.5 &&
        headX * cls.tramTangentX + headZ * cls.tramTangentZ < -0.05
      ) {
        wrongWayM += stepLen;
      }
    }
  }
  return wrongWayM;
}

test('planTrafficCompliantScooterWaypointRoute follows asphalt roads & obeys one-way tram ring for cross-city jobs', () => {
  const scooterNav = buildCityNavGrid({ mode: 'scooter', worldMode: 'safezone' });

  // Job route 1: West Plaza Scooter Hub -> Kai Harbor Seafood Pier
  const hubToHarbor = planTrafficCompliantScooterWaypointRoute(
    scooterNav,
    -91.2,
    -10.8,
    87.5,
    58.2,
  );
  assert.equal(hubToHarbor.reachable, true);
  assert.ok(hubToHarbor.waypoints.length >= 3, 'Expected multi-segment road path across city');
  const finalHarbor = hubToHarbor.waypoints[hubToHarbor.waypoints.length - 1];
  assert.ok(
    Math.hypot(finalHarbor.x - 87.5, finalHarbor.z - 58.2) <= 1.0,
    'Route tail must preserve exact job destination pin',
  );
  const harborAsphaltFrac = measureAsphaltFraction(-91.2, -10.8, hubToHarbor.waypoints);
  assert.ok(
    harborAsphaltFrac >= 0.6,
    `Expected >= 60% asphalt travel on Hub -> Harbor job route, got ${(harborAsphaltFrac * 100).toFixed(1)}%`,
  );
  const harborWrongWayM = measureWrongWayTramMeters(
    -91.2,
    -10.8,
    hubToHarbor.waypoints,
  );
  assert.ok(
    harborWrongWayM <= 1.0,
    `Expected zero counter-tram travel on Hub -> Harbor job route, got ${harborWrongWayM.toFixed(2)}m`,
  );

  // Job route 2: North Residence outer sidewalk -> South Residence outer sidewalk
  const northToSouth = planTrafficCompliantScooterWaypointRoute(
    scooterNav,
    -14.0,
    -60.5,
    -36.0,
    60.5,
  );
  assert.equal(northToSouth.reachable, true);
  assert.ok(northToSouth.waypoints.length >= 2);
  const northToSouthWrongWayM = measureWrongWayTramMeters(
    -14.0,
    -60.5,
    northToSouth.waypoints,
  );
  assert.ok(
    northToSouthWrongWayM <= 1.0,
    `Expected zero counter-tram travel on North -> South route, got ${northToSouthWrongWayM.toFixed(2)}m`,
  );
});

test('planTrafficCompliantScooterWaypointRoute refuses wrong-way travel along one-way tram ring', () => {
  const scooterNav = buildCityNavGrid({ mode: 'scooter', worldMode: 'safezone' });

  // Along the East edge of the Tram Ring (x ≈ 70), clockwise traffic flows SOUTH (+z).
  // Requesting (70, 20) -> (70, -20) directly opposes the one-way tram direction, so
  // the pathfinder must detour legally rather than guiding chevrons head-on into trams.
  const counterEast = planTrafficCompliantScooterWaypointRoute(scooterNav, 70, 20, 70, -20);
  assert.equal(counterEast.reachable, true);
  // Every planned road leg (excluding the final last-mile snap pin) must have strictly 0m counter-tram travel
  const plannedRoadLegs = counterEast.waypoints.slice(0, -1);
  const wrongWayEastM = measureWrongWayTramMeters(70, 20, plannedRoadLegs);
  assert.equal(
    wrongWayEastM,
    0,
    `Expected strictly 0m counter-tram travel on planned road legs for (70,20)->(70,-20), got ${wrongWayEastM.toFixed(2)}m`,
  );
  assert.ok(
    counterEast.totalDistanceM > 45,
    `Expected legal detour longer than straight 40m wrong-way cut, got ${counterEast.totalDistanceM.toFixed(1)}m`,
  );
});

test('advancePolylineFromActor trims passed corners and detects off-route drift', () => {
  const route: WaypointPoint2D[] = [
    { x: 0, z: 0 },
    { x: 20, z: 0 },
    { x: 20, z: 20 },
  ];

  // Actor is halfway along the second segment (past the 90-degree corner at (20, 0))
  const midSecond = advancePolylineFromActor(20, 10, route);
  assert.equal(midSecond.closestSegmentIndex, 1);
  assert.ok(midSecond.offRouteDistanceM < 0.01);
  assert.ok(Math.abs(midSecond.remainingDistanceM - 10) < 0.1);
  assert.equal(midSecond.activePolyline.length, 2);

  // Actor drifts 9m off-route -> exceeds replan threshold
  const offRoute = advancePolylineFromActor(11, 10, route);
  assert.ok(offRoute.offRouteDistanceM > SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M);
});

test('shouldReplanScooterWaypointRoute triggers on mount, target move, and throttled off-route drift', () => {
  const state = createScooterWaypointGuideState();

  // Initial mount triggers immediate replan
  assert.equal(
    shouldReplanScooterWaypointRoute({
      state,
      nowMs: 1000,
      actorX: 0,
      actorZ: 0,
      targetX: 50,
      targetZ: 50,
      offRouteDistanceM: 0,
    }),
    true,
  );

  // Populate cached state
  state.wasRidingScooter = true;
  state.waypoints = [
    { x: 0, z: 0 },
    { x: 50, z: 50 },
  ];
  state.targetX = 50;
  state.targetZ = 50;
  state.lastPlanAtMs = 1000;

  // On-route and same target -> no replan
  assert.equal(
    shouldReplanScooterWaypointRoute({
      state,
      nowMs: 1100,
      actorX: 5,
      actorZ: 5,
      targetX: 50,
      targetZ: 50,
      offRouteDistanceM: 1.2,
    }),
    false,
  );

  // Target shifted (e.g. next job stage) -> immediate replan regardless of throttle
  assert.equal(
    shouldReplanScooterWaypointRoute({
      state,
      nowMs: 1050,
      actorX: 5,
      actorZ: 5,
      targetX: 80,
      targetZ: 20,
      offRouteDistanceM: 0,
    }),
    true,
  );

  // Off-route drift within throttle interval -> waits
  assert.equal(
    shouldReplanScooterWaypointRoute({
      state,
      nowMs: 1000 + SCOOTER_WAYPOINT_REPLAN_INTERVAL_MS - 50,
      actorX: 0,
      actorZ: 15,
      targetX: 50,
      targetZ: 50,
      offRouteDistanceM: SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M + 2,
    }),
    false,
  );

  // Off-route drift after throttle interval -> replans
  assert.equal(
    shouldReplanScooterWaypointRoute({
      state,
      nowMs: 1000 + SCOOTER_WAYPOINT_REPLAN_INTERVAL_MS + 10,
      actorX: 0,
      actorZ: 15,
      targetX: 50,
      targetZ: 50,
      offRouteDistanceM: SCOOTER_WAYPOINT_OFF_ROUTE_THRESHOLD_M + 2,
    }),
    true,
  );

  // Reset clears state so next mount triggers fresh plan
  resetScooterWaypointGuideState(state);
  assert.equal(state.wasRidingScooter, false);
  assert.equal(state.waypoints.length, 0);
});

test('samplePolylineAtDistance bends chevrons cleanly around a 90-degree intersection', () => {
  const lTurn: WaypointPoint2D[] = [
    { x: 0, z: 0 },
    { x: 10, z: 0 }, // heading +X (yaw = +PI/2)
    { x: 10, z: 10 }, // heading +Z (yaw = 0)
  ];

  const onFirstLeg = samplePolylineAtDistance(lTurn, 5);
  assert.ok(onFirstLeg);
  assert.ok(Math.abs(onFirstLeg.x - 5) < 1e-4);
  assert.ok(Math.abs(onFirstLeg.z - 0) < 1e-4);
  assert.ok(Math.abs(onFirstLeg.yaw - Math.PI / 2) < 1e-4);

  const onSecondLeg = samplePolylineAtDistance(lTurn, 15);
  assert.ok(onSecondLeg);
  assert.ok(Math.abs(onSecondLeg.x - 10) < 1e-4);
  assert.ok(Math.abs(onSecondLeg.z - 5) < 1e-4);
  assert.ok(Math.abs(onSecondLeg.yaw - 0) < 1e-4);
});
