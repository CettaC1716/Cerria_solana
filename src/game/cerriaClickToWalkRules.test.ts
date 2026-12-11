import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CITY_VIEW_DISTRICTS,
  RADAR_WORLD_HALF_EXTENT,
  createInitialPlazaTrafficSignalState,
  evaluateCityTramConsistState,
  worldCoordToRadarPercent,
} from './cerriaRules';
import { CENTRAL_PARK_MASTERPLAN, CENTRAL_PARK_SEAT_SPOTS } from './cerriaCentralParkRules';
import {
  SALON_EXTERIOR_DOOR_TRIGGER,
  SALON_INTERIOR_BOUNDS,
  SALON_INTERIOR_SEAT_SPOTS,
  clampSalonInteriorPosition,
} from './cerriaBeautySalonRules';
import { CAFE_INTERIOR_BOUNDS, CAFE_INTERIOR_SEAT_SPOTS } from './cerriaCafeRules';
import { CASINO_INTERIOR_BOUNDS, CASINO_INTERIOR_SEAT_SPOTS } from './cerriaGrandCasinoRules';
import {
  ROAD_PRIMITIVE_AVENUE_CENTER,
  ROAD_PRIMITIVE_EXCLUDED,
  ROAD_PRIMITIVE_TRAM_RING,
  classifyRoadAt,
  evaluateNwLakeSdf,
  evaluateRoadNetworkSdf,
} from './cerriaPlanetCurvature';
import {
  COASTAL_HILL_EVAL_SEGMENTS,
  evaluateCoastalHillRoadSample,
} from './cerriaCoastalHillsRules';
import {
  CITY_MINIMAP_POIS,
  CITY_NAV_MAX_COORD,
  CITY_NAV_MIN_COORD,
  CLICK_TO_WALK_MAX_DRAG_PX,
  CLICK_TO_WALK_RUN_START_DISTANCE_M,
  CLICK_TO_WALK_WALK_DECEL_DISTANCE_M,
  PLAYER_WALK_SPEED_SCALE,
  buildCityNavGrid,
  cancelClickToWalkState,
  createClickToWalkIndicator3D,
  createIdleClickToWalkState,
  evaluateScooterAutoDriveTrafficControl,
  hasManualMovementConflict,
  isCleanClickTap,
  isWorldPointStrictlyWalkable,
  pickClosestInteractiveSeatAtPoint,
  planCityClickToWalkRoute,
  planInteriorClickToWalkRoute,
  radarPercentToWorldCoord,
  resolvePlayerLocomotionGait,
  samplePolylineBreadcrumbs,
  snapWorldPointToWalkable,
  startClickToWalkState,
  stepClickToWalkSteering,
  summarizeClickToWalkForHud,
  verifyRouteClearOfStructures,
} from './cerriaClickToWalkRules';

test('minimap percentage <-> world coordinate roundtrip stays accurate across city bounds and POIs', () => {
  const centerPct = worldCoordToRadarPercent(0, 0);
  const centerWorld = radarPercentToWorldCoord(centerPct.leftPct, centerPct.topPct);
  assert.ok(Math.abs(centerWorld.x) < 1e-6);
  assert.ok(Math.abs(centerWorld.z) < 1e-6);

  const sampleCoords: ReadonlyArray<readonly [number, number]> = [
    [-125, -125],
    [125, 125],
    [-90.55, 22.35],
    [29.5, 14.0], // GLOW STUDIO
    [85.8, 60.0], // KAI
    [105.0, 2.0], // BEACH CLUB
    [-76.18, -70.6], // Grand Casino entrance
    [-100.9, -3.15], // HANA
  ];

  for (const [wx, wz] of sampleCoords) {
    const pct = worldCoordToRadarPercent(wx, wz, RADAR_WORLD_HALF_EXTENT);
    const back = radarPercentToWorldCoord(pct.leftPct, pct.topPct, RADAR_WORLD_HALF_EXTENT);
    assert.ok(
      Math.abs(back.x - wx) < 1e-6 && Math.abs(back.z - wz) < 1e-6,
      `Expected roundtrip (${wx}, ${wz}) -> (${pct.leftPct.toFixed(2)}%, ${pct.topPct.toFixed(2)}%) -> (${back.x}, ${back.z})`,
    );
  }

  // Clamp out-of-range / NaN percentages cleanly
  assert.deepEqual(radarPercentToWorldCoord(Number.NaN, Number.POSITIVE_INFINITY), {
    x: 0,
    z: 0,
  });
  const topLeft = radarPercentToWorldCoord(-10, -10);
  assert.deepEqual(topLeft, { x: -RADAR_WORLD_HALF_EXTENT, z: -RADAR_WORLD_HALF_EXTENT });

  // Verify GLOW STUDIO POI is registered at (29.5, 15.0) alongside HANA, CAFE, KAI, BEACH CLUB
  const ids = CITY_MINIMAP_POIS.map((p) => p.id);
  assert.deepEqual(ids, ['hana', 'cafe', 'glow_studio', 'kai', 'beach_club']);
  const glow = CITY_MINIMAP_POIS.find((p) => p.id === 'glow_studio')!;
  assert.equal(glow.x, 29.5);
  assert.equal(glow.z, 15.0);
  assert.equal(glow.walkTargetX, SALON_EXTERIOR_DOOR_TRIGGER.x);
  assert.equal(glow.walkTargetZ, SALON_EXTERIOR_DOOR_TRIGGER.z);
});

test('isCleanClickTap distinguishes clicks/taps (<= 6px) from camera orbit drags', () => {
  assert.equal(CLICK_TO_WALK_MAX_DRAG_PX, 6);
  assert.equal(isCleanClickTap(100, 200, 100, 200), true);
  assert.equal(isCleanClickTap(100, 200, 103, 204), true); // 5px <= 6px
  assert.equal(isCleanClickTap(100, 200, 106, 200), true); // 6px <= 6px
  assert.equal(isCleanClickTap(100, 200, 107, 200), false); // 7px > 6px
  assert.equal(isCleanClickTap(100, 200, 105, 205), false); // ~7.07px > 6px
  assert.equal(isCleanClickTap(Number.NaN, 0, 0, 0), false);
});

test('buildCityNavGrid covers [-125, +140] and snaps clicks inside OBBs, fountain, lake & ocean to closest walkable point', () => {
  const nav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });
  assert.equal(nav.grid.minX, CITY_NAV_MIN_COORD);
  assert.equal(nav.grid.maxX, CITY_NAV_MAX_COORD);
  assert.equal(nav.grid.minZ, CITY_NAV_MIN_COORD);
  assert.equal(nav.grid.maxZ, CITY_NAV_MAX_COORD);

  // 1. Inside Central Fountain (centered at CENTRAL_PARK_MASTERPLAN.fountainPlaza)
  const ftnX = CENTRAL_PARK_MASTERPLAN.fountainPlaza.x;
  const ftnZ = CENTRAL_PARK_MASTERPLAN.fountainPlaza.z;
  assert.equal(isWorldPointStrictlyWalkable(nav, ftnX, ftnZ), false);
  const snapFountain = snapWorldPointToWalkable(nav, ftnX, ftnZ);
  assert.equal(snapFountain.snapped, true);
  assert.ok(
    Math.hypot(snapFountain.x - ftnX, snapFountain.z - ftnZ) >= 3.7,
    `Expected fountain snap outside r=3.7m basin, got (${snapFountain.x}, ${snapFountain.z})`,
  );
  assert.equal(isWorldPointStrictlyWalkable(nav, snapFountain.x, snapFountain.z), true);

  // 2. Inside Beauty Salon / Glow Studio (29.5, 14.0)
  assert.equal(isWorldPointStrictlyWalkable(nav, 29.5, 14.0), false);
  const snapSalon = snapWorldPointToWalkable(nav, 29.5, 14.0, {
    preferApproachX: 29.5,
    preferApproachZ: 6.0,
  });
  assert.equal(snapSalon.snapped, true);
  assert.equal(isWorldPointStrictlyWalkable(nav, snapSalon.x, snapSalon.z), true);
  assert.ok(snapSalon.snapDistanceM < 10.0);

  // 3. Inside Boutique Tower (12.2, -0.4)
  assert.equal(isWorldPointStrictlyWalkable(nav, 12.2, -0.4), false);
  const snapBoutique = snapWorldPointToWalkable(nav, 12.2, -0.4);
  assert.equal(snapBoutique.snapped, true);
  assert.equal(isWorldPointStrictlyWalkable(nav, snapBoutique.x, snapBoutique.z), true);

  // 4. Inside Grand Casino (-88.8, -70.6)
  assert.equal(isWorldPointStrictlyWalkable(nav, -88.8, -70.6), false);
  const snapCasino = snapWorldPointToWalkable(nav, -88.8, -70.6);
  assert.equal(snapCasino.snapped, true);
  assert.equal(isWorldPointStrictlyWalkable(nav, snapCasino.x, snapCasino.z), true);
  assert.ok(snapCasino.snapDistanceM < 20.0);

  // 5. Inside NW Oasis Lake (-31.0, 0.0)
  assert.ok(evaluateNwLakeSdf(-31.0, 0.0) < 0);
  assert.equal(isWorldPointStrictlyWalkable(nav, -31.0, 0.0), false);
  const snapLake = snapWorldPointToWalkable(nav, -31.0, 0.0);
  assert.equal(snapLake.snapped, true);
  assert.ok(evaluateNwLakeSdf(snapLake.x, snapLake.z) >= 0.25);
  assert.equal(isWorldPointStrictlyWalkable(nav, snapLake.x, snapLake.z), true);

  // 6. Inside East Ocean (139.0, 60.0) past widened 134.0m beach
  assert.equal(isWorldPointStrictlyWalkable(nav, 139.0, 60.0), false);
  const snapOcean = snapWorldPointToWalkable(nav, 139.0, 60.0);
  assert.equal(snapOcean.snapped, true);
  assert.ok(snapOcean.x <= 135.0);
  assert.equal(isWorldPointStrictlyWalkable(nav, snapOcean.x, snapOcean.z), true);
});

test('long-distance cross-map A* routes stay collision-free across Central Fountain, Beauty Salon, Boutique, Casino & Oasis Lake', () => {
  const nav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });
  const scooterNav = buildCityNavGrid({ mode: 'scooter', worldMode: 'safezone' });

  const longRoutes: Array<{
    name: string;
    from: [number, number];
    to: [number, number];
    grid: ReturnType<typeof buildCityNavGrid>;
  }> = [
    {
      name: 'West Plaza (-95, 0) -> Glow Studio (29.5, 14.0 snapped)',
      from: [-95.0, 0.0],
      to: [CENTRAL_PARK_MASTERPLAN.beautySalon.x, CENTRAL_PARK_MASTERPLAN.beautySalon.z],
      grid: nav,
    },
    {
      name: 'Central Plaza (-90, -10) -> Kai Fish Market (87.8, 60.0)',
      from: [-90.0, -10.0],
      to: [87.8, 60.0],
      grid: nav,
    },
    {
      name: 'Grand Casino (-76.18, -70.6) -> Beach Club Promenade (88.0, -14.2)',
      from: [-76.18, -70.6],
      to: [88.0, -14.2],
      grid: nav,
    },
    {
      name: 'Central Park West Gate (-9.5, 0) -> East Gate (57.3, 0) avoiding Boutique, Fountain & Cozy Cafe',
      from: [-9.5, 0.0],
      to: [57.3, 0.0],
      grid: nav,
    },
    {
      name: 'Scooter: Glasshouse Cafe (-90.55, 22.35) -> Glow Studio Door (26.97, 9.55)',
      from: [-90.55, 22.35],
      to: [SALON_EXTERIOR_DOOR_TRIGGER.x, SALON_EXTERIOR_DOOR_TRIGGER.z],
      grid: scooterNav,
    },
    {
      name: 'Model Estate (-45.0, 62.0) -> All POIs',
      from: [-45.0, 62.0],
      to: [CITY_MINIMAP_POIS[0].walkTargetX, CITY_MINIMAP_POIS[0].walkTargetZ],
      grid: nav,
    },
  ];

  for (const r of longRoutes) {
    const t0 = performance.now();
    const plan = planCityClickToWalkRoute(r.grid, r.from[0], r.from[1], r.to[0], r.to[1]);
    const elapsedMs = performance.now() - t0;

    assert.equal(plan.reachable, true, `${r.name} should be reachable`);
    assert.ok(plan.waypoints.length >= 1, `${r.name} should yield >= 1 waypoint`);
    assert.ok(
      plan.expandedCount < 25000,
      `${r.name} expanded too many nodes (${plan.expandedCount})`,
    );
    assert.ok(elapsedMs < 5000, `${r.name} took too long (${elapsedMs.toFixed(1)}ms)`);

    // Warm path replan remains bounded even under heavy parallel worker contention
    const tWarm0 = performance.now();
    const warmPlan = planCityClickToWalkRoute(r.grid, r.from[0], r.from[1], r.to[0], r.to[1]);
    const warmElapsedMs = performance.now() - tWarm0;
    assert.equal(warmPlan.expandedCount, plan.expandedCount);
    assert.ok(warmElapsedMs < 5000, `${r.name} warm replan took too long (${warmElapsedMs.toFixed(1)}ms)`);

    const clearance = verifyRouteClearOfStructures(
      r.grid,
      plan.waypoints,
      plan.startX,
      plan.startZ,
    );
    assert.equal(
      clearance.clear,
      true,
      `${r.name} violated structure/terrain clearance: ${clearance.violationReason}`,
    );
  }

  // Verify every minimap POI is reachable from Central Plaza & from Fountain Promenade
  for (const poi of CITY_MINIMAP_POIS) {
    const fromPlaza = planCityClickToWalkRoute(nav, -90.8, -9.4, poi.walkTargetX, poi.walkTargetZ);
    assert.equal(fromPlaza.reachable, true, `POI ${poi.id} must be reachable from Central Plaza`);
    const check = verifyRouteClearOfStructures(
      nav,
      fromPlaza.waypoints,
      fromPlaza.startX,
      fromPlaza.startZ,
    );
    assert.equal(check.clear, true, `POI ${poi.id} route clear failed: ${check.violationReason}`);
  }
});

test('interior click-to-walk routes stay strictly inside walls and traverse 2-story Beauty Salon staircase', () => {
  // 1. Beauty Salon 1F -> 2F Spa Bed
  const spaSeat = SALON_INTERIOR_SEAT_SPOTS.find((s) => s.id === 'salon_2f_spa_facial_bed')!;
  const upRoute = planInteriorClickToWalkRoute({
    room: 'salon_interior',
    startX: SALON_INTERIOR_BOUNDS.spawnX,
    startZ: SALON_INTERIOR_BOUNDS.spawnZ,
    startFloorY: 0,
    goalX: spaSeat.standUpX,
    goalZ: spaSeat.standUpZ,
    goalFloorY: SALON_INTERIOR_BOUNDS.secondFloorY,
  });
  assert.equal(upRoute.reachable, true);
  assert.equal(upRoute.targetFloorY, SALON_INTERIOR_BOUNDS.secondFloorY);
  assert.ok(
    upRoute.waypoints.some((w) => w.floorY === SALON_INTERIOR_BOUNDS.midLandingY),
    'Expected 1F->2F Salon route to ascend through the L-stair mid-landing',
  );

  // Verify every point on 1F->2F path stays inside salon envelope without falling off mezzanine
  let curFloorY = 0;
  for (const wp of upRoute.waypoints) {
    const clamped = clampSalonInteriorPosition(wp.x, wp.z, curFloorY);
    assert.ok(
      Math.hypot(clamped.x - wp.x, clamped.z - wp.z) < 0.45,
      `Salon waypoint (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)}) at floorY=${curFloorY} strayed outside bounds -> (${clamped.x.toFixed(2)}, ${clamped.z.toFixed(2)})`,
    );
    curFloorY = clamped.floorY;
  }
  assert.equal(curFloorY, SALON_INTERIOR_BOUNDS.secondFloorY);

  // 2. Beauty Salon 2F -> 1F Exit Door
  const downRoute = planInteriorClickToWalkRoute({
    room: 'salon_interior',
    startX: spaSeat.standUpX,
    startZ: spaSeat.standUpZ,
    startFloorY: SALON_INTERIOR_BOUNDS.secondFloorY,
    goalX: SALON_INTERIOR_BOUNDS.exitDoorX,
    goalZ: SALON_INTERIOR_BOUNDS.exitDoorZ,
    goalFloorY: 0,
  });
  assert.equal(downRoute.reachable, true);
  assert.equal(downRoute.targetFloorY, 0);
  assert.ok(downRoute.waypoints.some((w) => w.floorY === SALON_INTERIOR_BOUNDS.midLandingY));

  // 3. CozyBites Cafe interior route around barista counter & tables
  const cafeRoute = planInteriorClickToWalkRoute({
    room: 'cafe_interior',
    startX: CAFE_INTERIOR_BOUNDS.spawnX,
    startZ: CAFE_INTERIOR_BOUNDS.spawnZ,
    goalX: 3.7,
    goalZ: -0.85,
  });
  assert.equal(cafeRoute.reachable, true);
  assert.ok(cafeRoute.waypoints.length >= 1);

  // 4. Grand Casino interior route
  const casinoRoute = planInteriorClickToWalkRoute({
    room: 'casino_interior',
    startX: CASINO_INTERIOR_BOUNDS.spawnX,
    startZ: CASINO_INTERIOR_BOUNDS.spawnZ,
    goalX: 3.5,
    goalZ: 2.8,
  });
  assert.equal(casinoRoute.reachable, true);
  assert.ok(casinoRoute.waypoints.length >= 1);
});

test('WASD / Arrow / Virtual Joystick input immediately cancels click-to-walk priority & arrival triggers pending seat sit', () => {
  assert.equal(hasManualMovementConflict({}), false);
  assert.equal(hasManualMovementConflict({ keys: { ShiftLeft: true } }), false); // Sprint doesn't cancel
  assert.equal(hasManualMovementConflict({ keys: { KeyW: true } }), true);
  assert.equal(hasManualMovementConflict({ keys: { ArrowDown: true } }), true);
  assert.equal(hasManualMovementConflict({ joystickMag: 0.4 }), true);

  let state = startClickToWalkState({
    source: 'world',
    startX: 0,
    startZ: 0,
    rawTargetX: 10,
    rawTargetZ: 0,
    targetX: 10,
    targetZ: 0,
    waypoints: [
      { x: 5, z: 0 },
      { x: 10, z: 0 },
    ],
    targetLabel: 'Bench',
    pendingInteraction: {
      kind: 'sit',
      seatId: 'urban_wave_bench_west_n',
      seatX: 0.5,
      seatZ: -8.8,
    },
  });

  // 1. Normal step moves toward first waypoint
  const step1 = stepClickToWalkSteering({
    state,
    x: 0,
    z: 0,
    dt: 0.016,
    manualInputActive: false,
  });
  assert.equal(step1.cancelledByManualInput, false);
  assert.equal(step1.arrived, false);
  assert.ok(step1.dirX > 0.99);
  state = step1.nextState;

  // 2. Pressing WASD cancels auto-walk cleanly
  const cancelStep = stepClickToWalkSteering({
    state,
    x: 1,
    z: 0,
    dt: 0.016,
    manualInputActive: hasManualMovementConflict({ keys: { KeyA: true } }),
  });
  assert.equal(cancelStep.cancelledByManualInput, true);
  assert.equal(cancelStep.nextState.active, false);
  assert.equal(cancelStep.dirX, 0);
  assert.equal(cancelStep.dirZ, 0);

  // 3. Arrival triggers pending sit interaction
  const nearTarget = startClickToWalkState({
    source: 'world',
    startX: 9.8,
    startZ: 0,
    rawTargetX: 10,
    rawTargetZ: 0,
    targetX: 10,
    targetZ: 0,
    waypoints: [{ x: 10, z: 0 }],
    pendingInteraction: {
      kind: 'sit',
      seatId: 'urban_wave_bench_west_n',
      seatX: 0.5,
      seatZ: -8.8,
    },
  });
  const arriveStep = stepClickToWalkSteering({
    state: nearTarget,
    x: 9.7,
    z: 0,
    dt: 0.016,
    manualInputActive: false,
  });
  assert.equal(arriveStep.arrived, true);
  assert.equal(arriveStep.nextState.active, false);
  assert.equal(arriveStep.pendingInteractionToTrigger?.kind, 'sit');

  // 4. Seat picker & HUD summary
  const pickedParkSeat = pickClosestInteractiveSeatAtPoint({
    hitX: CENTRAL_PARK_SEAT_SPOTS[0].x + 0.25,
    hitZ: CENTRAL_PARK_SEAT_SPOTS[0].z - 0.15,
    seats: CENTRAL_PARK_SEAT_SPOTS,
  });
  assert.equal(pickedParkSeat?.id, CENTRAL_PARK_SEAT_SPOTS[0].id);

  const pickedCafeSeat = pickClosestInteractiveSeatAtPoint({
    hitX: CAFE_INTERIOR_SEAT_SPOTS[0].x,
    hitZ: CAFE_INTERIOR_SEAT_SPOTS[0].z,
    seats: CAFE_INTERIOR_SEAT_SPOTS,
  });
  assert.equal(pickedCafeSeat?.id, CAFE_INTERIOR_SEAT_SPOTS[0].id);

  const pickedCasinoSeat = pickClosestInteractiveSeatAtPoint({
    hitX: CASINO_INTERIOR_SEAT_SPOTS[0].x,
    hitZ: CASINO_INTERIOR_SEAT_SPOTS[0].z,
    seats: CASINO_INTERIOR_SEAT_SPOTS,
  });
  assert.equal(pickedCasinoSeat?.id, CASINO_INTERIOR_SEAT_SPOTS[0].id);

  const hud = summarizeClickToWalkForHud(state, 2, 0, false);
  assert.equal(hud.active, true);
  assert.equal(hud.remainingDistanceM, 8);
  assert.equal(hud.targetLabel, 'Bench');

  const cancelled = cancelClickToWalkState(state);
  assert.equal(cancelled.active, false);
  assert.deepEqual(cancelled, createIdleClickToWalkState());
});

test('3D destination target ring & polyline breadcrumb chevrons update and dispose cleanly', () => {
  const crumbs = samplePolylineBreadcrumbs(
    0,
    0,
    [
      { x: 10, z: 0 },
      { x: 10, z: 10 },
    ],
    0,
    10,
    2.5,
    0.2,
  );
  assert.ok(crumbs.length >= 4);
  for (const c of crumbs) {
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.yaw));
  }

  const scene = new THREE.Scene();
  const indicator = createClickToWalkIndicator3D(scene);
  assert.equal(indicator.root.visible, false);

  const walkState = startClickToWalkState({
    source: 'minimap',
    startX: 0,
    startZ: 0,
    rawTargetX: 20,
    rawTargetZ: 0,
    targetX: 20,
    targetZ: 0,
    waypoints: [
      { x: 10, z: 0 },
      { x: 20, z: 0 },
    ],
  });

  indicator.update({
    state: walkState,
    playerX: 0,
    playerZ: 0,
    timeSec: 1.25,
    sampleGroundY: () => 0.04,
  });
  assert.equal(indicator.root.visible, true);

  indicator.update({
    state: createIdleClickToWalkState(),
    playerX: 0,
    playerZ: 0,
    timeSec: 1.5,
    sampleGroundY: () => 0.04,
  });
  assert.equal(indicator.root.visible, false);

  indicator.dispose();
  assert.equal(scene.children.includes(indicator.root), false);
});

test('3D aerial City View clicks across Kota and every CITY_VIEW_DISTRICTS focus resolve collision-free walkable routes', () => {
  const nav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });
  const startX = -90.8;
  const startZ = -9.4;

  // Drag >= 6px must be treated as aerial orbit/pan drag, never triggering click-to-walk
  assert.equal(isCleanClickTap(320, 240, 327, 240), false);
  assert.equal(isCleanClickTap(320, 240, 323, 244), true);

  for (const dist of CITY_VIEW_DISTRICTS) {
    const plan = planCityClickToWalkRoute(
      nav,
      startX,
      startZ,
      dist.lookAtPos.x,
      dist.lookAtPos.z,
    );
    assert.equal(plan.reachable, true, `City View district ${dist.id} should be reachable`);
    assert.ok(plan.waypoints.length >= 1, `City View district ${dist.id} needs >= 1 waypoint`);
    assert.equal(
      isWorldPointStrictlyWalkable(nav, plan.targetX, plan.targetZ, 0.36),
      true,
      `City View snapped target for ${dist.id} must be walkable`,
    );
    const clearance = verifyRouteClearOfStructures(
      nav,
      plan.waypoints,
      plan.startX,
      plan.startZ,
    );
    assert.equal(
      clearance.clear,
      true,
      `City View route to ${dist.id} violated clearance: ${clearance.violationReason}`,
    );
  }
});

test('resolvePlayerLocomotionGait walks on short click & WASD without Shift, runs on far click & WASD+Shift', () => {
  // 1. WASD without Shift -> ALWAYS walk
  const wasdNoShift = resolvePlayerLocomotionGait({
    isClickToWalk: false,
    isShiftHeld: false,
    isIndoor: false,
    clickTotalDistanceM: 0,
    clickRemainingDistanceM: 0,
  });
  assert.equal(wasdNoShift.gait, 'walk');
  assert.equal(wasdNoShift.speedMultiplier, PLAYER_WALK_SPEED_SCALE);

  // 2. WASD with Shift -> RUN
  const wasdShift = resolvePlayerLocomotionGait({
    isClickToWalk: false,
    isShiftHeld: true,
    isIndoor: false,
    clickTotalDistanceM: 0,
    clickRemainingDistanceM: 0,
  });
  assert.equal(wasdShift.gait, 'run');
  assert.equal(wasdShift.speedMultiplier, 1.0);

  // 3. Click-to-Walk a few meters away (< 9m) -> WALK
  const shortClick = resolvePlayerLocomotionGait({
    isClickToWalk: true,
    isShiftHeld: false,
    isIndoor: false,
    clickTotalDistanceM: 5.0,
    clickRemainingDistanceM: 4.2,
  });
  assert.equal(shortClick.gait, 'walk');
  assert.equal(shortClick.speedMultiplier, PLAYER_WALK_SPEED_SCALE);

  // 4. Click-to-Walk far away (>= 9m) -> RUN until final deceleration band
  const farClickMid = resolvePlayerLocomotionGait({
    isClickToWalk: true,
    isShiftHeld: false,
    isIndoor: false,
    clickTotalDistanceM: CLICK_TO_WALK_RUN_START_DISTANCE_M + 8,
    clickRemainingDistanceM: 12.0,
  });
  assert.equal(farClickMid.gait, 'run');
  assert.equal(farClickMid.speedMultiplier, 1.0);

  // 5. Far Click-to-Walk eases back into WALK on final approach
  const farClickArriving = resolvePlayerLocomotionGait({
    isClickToWalk: true,
    isShiftHeld: false,
    isIndoor: false,
    clickTotalDistanceM: CLICK_TO_WALK_RUN_START_DISTANCE_M + 8,
    clickRemainingDistanceM: CLICK_TO_WALK_WALK_DECEL_DISTANCE_M - 0.5,
  });
  assert.equal(farClickArriving.gait, 'walk');
  assert.equal(farClickArriving.speedMultiplier, PLAYER_WALK_SPEED_SCALE);
});

test('Click-to-Walk routes cleanly into, across, and out of Beach Club terraces, stairs, bridges & Kai Boardwalk without snagging or cliff drops', () => {
  const nav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });

  // Upper VIP Mezzanine next to retaining wall (heightY=0.56 < elevY=0.64) remains strictly walkable
  assert.equal(
    isWorldPointStrictlyWalkable(nav, 96.0, 22.0, 0.42),
    true,
    'Upper VIP Mezzanine next to retaining wall must stay walkable in height-aware nav grid',
  );

  // Pool basins remain non-walkable (snapped cleanly to dry deck)
  assert.equal(isWorldPointStrictlyWalkable(nav, 102.5, -35.0, 0.42), false);
  assert.equal(isWorldPointStrictlyWalkable(nav, 114.4, 25.4, 0.42), false);

  const beachClubRoutes: ReadonlyArray<{
    name: string;
    from: readonly [number, number];
    to: readonly [number, number];
    maxDistM?: number;
  }> = [
    { name: 'Coastal Road -> Beach Club Promenade', from: [76.0, -14.2], to: [85.0, -14.2] },
    { name: 'Promenade -> Kai Boardwalk via stair_prom_kai_boardwalk', from: [85.0, 40.0], to: [88.0, 50.0], maxDistM: 18.0 },
    { name: 'Promenade -> VIP Mezzanine Center', from: [85.0, -14.2], to: [95.0, -14.2] },
    { name: 'Promenade -> VIP Mezzanine North', from: [85.0, -14.2], to: [95.5, -47.5] },
    { name: 'Promenade -> North Courtyard', from: [85.0, -14.2], to: [95.0, -92.0] },
    { name: 'Promenade -> North Pergola', from: [85.0, -93.0], to: [105.0, -95.0] },
    { name: 'Promenade -> Skylight Dance Floor', from: [85.0, -14.2], to: [104.0, -5.0] },
    { name: 'Cocktail Bar -> Skylight Dance Floor Center (Mira Dance Post)', from: [99.3, 38.2], to: [115.6, -3.2] },
    { name: 'Promenade -> Timber Sunbed Peninsula', from: [85.0, -14.2], to: [107.0, -30.0] },
    { name: 'Promenade -> South Inner Lounge', from: [85.0, -14.2], to: [102.0, 20.0] },
    { name: 'Promenade -> Cocktail Bar Terrace', from: [85.0, -14.2], to: [92.5, 38.0] },
    { name: 'Promenade -> Behind Cocktail Bar Counter (Mira Station)', from: [84.5, 22.0], to: [99.3, 38.2] },
    { name: 'Promenade -> Oceanfront Terrace', from: [85.0, -14.2], to: [115.0, -14.2] },
    { name: 'Promenade -> Golden Sunset Beach Sand', from: [85.0, -14.2], to: [126.0, -14.2] },
    { name: 'VIP South -> South Inner Lounge', from: [93.5, 20.0], to: [102.0, 20.0] },
    { name: 'Beach Sand -> Sunbed Peninsula', from: [126.0, -40.0], to: [108.0, -40.0] },
  ];

  for (const r of beachClubRoutes) {
    const plan = planCityClickToWalkRoute(nav, r.from[0], r.from[1], r.to[0], r.to[1]);
    assert.equal(plan.reachable, true, `${r.name} must be reachable`);
    assert.ok(plan.waypoints.length >= 1, `${r.name} must return >= 1 waypoint`);
    if (r.maxDistM !== undefined) {
      assert.ok(
        plan.totalDistanceM <= r.maxDistM,
        `${r.name} should connect directly (dist=${plan.totalDistanceM.toFixed(1)}m > ${r.maxDistM}m)`,
      );
    }
    const clr = verifyRouteClearOfStructures(nav, plan.waypoints, plan.startX, plan.startZ);
    assert.equal(
      clr.clear,
      true,
      `${r.name} violated Beach Club clearance/elevation: ${clr.violationReason}`,
    );
  }
});

test('scooter mode routes along the shortest asphalt road network to the road point closest to destination', () => {
  const scooterNav = buildCityNavGrid({ mode: 'scooter', worldMode: 'safezone' });

  // Measure fraction of route distance spent on asphalt roads (`evaluateRoadNetworkSdf <= 0.6`)
  const measureAsphaltFraction = (
    startX: number,
    startZ: number,
    waypoints: ReadonlyArray<{ x: number; z: number }>,
  ): number => {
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
  };

  // 1. Cross-city ride on asphalt road from West ring road (-70, 0) to East ring road (70, 0)
  const crossRoadPlan = planCityClickToWalkRoute(scooterNav, -70, 0, 70, 0);
  assert.equal(crossRoadPlan.reachable, true);
  const crossAsphaltFrac = measureAsphaltFraction(
    crossRoadPlan.startX,
    crossRoadPlan.startZ,
    crossRoadPlan.waypoints,
  );
  assert.ok(
    crossAsphaltFrac >= 0.90,
    `Expected scooter cross-city route to stay >= 90% on asphalt roads, got ${(crossAsphaltFrac * 100).toFixed(1)}%`,
  );
  const crossClr = verifyRouteClearOfStructures(
    scooterNav,
    crossRoadPlan.waypoints,
    crossRoadPlan.startX,
    crossRoadPlan.startZ,
  );
  assert.equal(crossClr.clear, true, crossClr.violationReason ?? undefined);

  // 2. Central Plaza (-90, 0) -> South Residence yard (-15, 92): joins asphalt road and exits nearest destination
  const plazaToSouthPlan = planCityClickToWalkRoute(scooterNav, -90, 0, -15, 92);
  assert.equal(plazaToSouthPlan.reachable, true);
  const plazaToSouthFrac = measureAsphaltFraction(
    plazaToSouthPlan.startX,
    plazaToSouthPlan.startZ,
    plazaToSouthPlan.waypoints,
  );
  assert.ok(
    plazaToSouthFrac >= 0.65,
    `Expected Plaza -> South Residence scooter route to ride asphalt roads (>= 65%), got ${(plazaToSouthFrac * 100).toFixed(1)}%`,
  );
  // Traffic-rule era (one-way tram ring + left-lane shaping): the NORTHERN
  // collector is now the shortest LEGAL corridor for this OD pair — the old
  // southern line entered via a short wrong-way stretch of the West ring
  // edge, and the forced-southern legal route measures ~240m vs ~245m for
  // the northern one (a ~2% raw-length gap, inside the bounded x1.00-x1.35
  // lane-shaping factor, which the northern route wins on lane compliance).
  // What must hold: the route contains ZERO wrong-way travel on tram cells.
  {
    const pts = [
      { x: plazaToSouthPlan.startX, z: plazaToSouthPlan.startZ },
      ...plazaToSouthPlan.waypoints,
    ];
    let wrongWayM = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dz = pts[i + 1].z - pts[i].z;
      const segLen = Math.hypot(dx, dz);
      if (segLen <= 0) continue;
      const hx = dx / segLen;
      const hz = dz / segLen;
      const steps = Math.max(1, Math.ceil(segLen / 0.5));
      const stepLen = segLen / steps;
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const cls = classifyRoadAt(pts[i].x + dx * t, pts[i].z + dz * t);
        if (
          cls.tramCenterlineDistM <= cls.tramHalfWidthM + 0.5 &&
          hx * cls.tramTangentX + hz * cls.tramTangentZ < -0.05
        ) {
          wrongWayM += stepLen;
        }
      }
    }
    assert.equal(
      wrongWayM,
      0,
      `Plaza -> South Residence route must not travel against the tram, got ${wrongWayM.toFixed(1)}m wrong-way`,
    );
    assert.ok(
      plazaToSouthPlan.totalDistanceM < 280,
      `Expected a collector corridor route (< 280m), got ${plazaToSouthPlan.totalDistanceM.toFixed(1)}m`,
    );
  }
  const southClr = verifyRouteClearOfStructures(
    scooterNav,
    plazaToSouthPlan.waypoints,
    plazaToSouthPlan.startX,
    plazaToSouthPlan.startZ,
  );
  assert.equal(southClr.clear, true, southClr.violationReason ?? undefined);

  // 3. West-North road (-70, -40) -> East-North road (70, -40): chooses shorter North collector vs South loop
  const northRoadPlan = planCityClickToWalkRoute(scooterNav, -70, -40, 70, -40);
  assert.equal(northRoadPlan.reachable, true);
  assert.ok(
    northRoadPlan.waypoints.every((w) => w.z <= 0),
    'Expected shortest North asphalt corridor (z <= 0) between (-70,-40) and (70,-40)',
  );
  assert.ok(
    measureAsphaltFraction(northRoadPlan.startX, northRoadPlan.startZ, northRoadPlan.waypoints) >= 0.90,
  );
});

test('classifyRoadAt recovers centerlines, tram direction and lane-rule exclusions', () => {
  // Tram ring North edge: tangent is the tram direction of travel (eastbound)
  const ringNorth = classifyRoadAt(0, -47.0);
  assert.equal(ringNorth.primitiveId, ROAD_PRIMITIVE_TRAM_RING);
  assert.equal(ringNorth.isTramRoad, true);
  assert.ok(
    Math.abs(ringNorth.tangentX - 1) < 0.05 && Math.abs(ringNorth.tangentZ) < 0.05,
    `Expected eastbound tram tangent on North edge, got (${ringNorth.tangentX}, ${ringNorth.tangentZ})`,
  );
  // Tram ring East edge centerline: southbound; left of travel = outward (+x)
  const ringEast = classifyRoadAt(68.05, 0);
  assert.equal(ringEast.isTramRoad, true);
  assert.ok(
    Math.abs(ringEast.tangentZ - 1) < 0.05 && Math.abs(ringEast.tangentX) < 0.05,
    `Expected southbound tram tangent on East edge, got (${ringEast.tangentX}, ${ringEast.tangentZ})`,
  );
  const ringEastOuter = classifyRoadAt(71.0, 0);
  assert.ok(ringEastOuter.lateralOffsetM > 0, 'Outer half of the ring is left of tram travel');

  // Two-way avenue: classified, not tram, half width 5.2m
  const avenue = classifyRoadAt(2.0, 80.0);
  assert.equal(avenue.primitiveId, ROAD_PRIMITIVE_AVENUE_CENTER);
  assert.equal(avenue.isTramRoad, false);
  assert.ok(Math.abs(avenue.halfWidthM - 5.2) < 1e-6);

  // Avenue x ring crossing cell: the avenue dominates dominance, but the
  // tram-ring data must still be visible for the one-way veto
  const crossing = classifyRoadAt(0, -53.125);
  assert.equal(crossing.primitiveId, ROAD_PRIMITIVE_AVENUE_CENTER);
  assert.ok(
    crossing.tramCenterlineDistM <= crossing.tramHalfWidthM,
    'Crossing cell must still register as tram ring for the veto',
  );

  // Excluded single-lane geometry: Grand Casino valet loop west arc
  const valet = classifyRoadAt(-73.5, -70.6);
  assert.equal(valet.primitiveId, ROAD_PRIMITIVE_EXCLUDED);
  assert.equal(valet.isTramRoad, false);

  // Excluded: a coastal hill road midpoint away from the rear-road entrance
  // (the first spline midpoints still overlap the rear road's band and are
  // legitimately classified as that road)
  let coastalFound = false;
  for (let i = 0; i + 1 < COASTAL_HILL_EVAL_SEGMENTS.length; i++) {
    const a = COASTAL_HILL_EVAL_SEGMENTS[i];
    const b = COASTAL_HILL_EVAL_SEGMENTS[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.az + b.az) * 0.5;
    if (evaluateCoastalHillRoadSample(mx, mz).roadSdfM > -1) continue;
    if (classifyRoadAt(mx, mz).primitiveId === ROAD_PRIMITIVE_EXCLUDED) {
      coastalFound = true;
      break;
    }
  }
  assert.equal(coastalFound, true, 'Expected a coastal hill road point to classify as EXCLUDED');

  // Off-road point (open ground south of the S-curve west bend) is NONE
  assert.ok(evaluateRoadNetworkSdf(-31.0, -38.0) > 0.5);
  const lawn = classifyRoadAt(-31.0, -38.0);
  assert.equal(lawn.onRoad, false);
});

test('scooter lane rules: left-lane travel, one-way tram ring veto, shortest-among-legal detour', () => {
  const scooterNav = buildCityNavGrid({ mode: 'scooter', worldMode: 'safezone' });
  const footNav = buildCityNavGrid({ mode: 'foot', worldMode: 'safezone' });
  assert.ok(scooterNav.lane != null, 'Scooter grid must carry the lane raster');
  assert.equal(footNav.lane ?? null, null, 'Foot grid must not carry the lane raster');

  interface LaneStats {
    totalM: number;
    onRoadM: number;
    leftLaneM: number;
    tramM: number;
    tramLeftLaneM: number;
    tramWrongWayM: number;
    avenueM: number;
    avenueLeftLaneM: number;
  }

  // Samples a planned route at 0.5m and scores it against classifyRoadAt:
  // effective offset is the lateral offset mirrored by the travel heading,
  // so "left lane" always means left of the direction actually travelled.
  const sampleRoute = (
    startX: number,
    startZ: number,
    waypoints: ReadonlyArray<{ x: number; z: number }>,
  ): LaneStats => {
    const stats: LaneStats = {
      totalM: 0,
      onRoadM: 0,
      leftLaneM: 0,
      tramM: 0,
      tramLeftLaneM: 0,
      tramWrongWayM: 0,
      avenueM: 0,
      avenueLeftLaneM: 0,
    };
    const pts = [{ x: startX, z: startZ }, ...waypoints];
    for (let i = 0; i + 1 < pts.length; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dz = pts[i + 1].z - pts[i].z;
      const segLen = Math.hypot(dx, dz);
      if (segLen <= 0) continue;
      const hx = dx / segLen;
      const hz = dz / segLen;
      const steps = Math.max(1, Math.ceil(segLen / 0.5));
      const stepLen = segLen / steps;
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const sx = pts[i].x + dx * t;
        const sz = pts[i].z + dz * t;
        stats.totalM += stepLen;
        const cls = classifyRoadAt(sx, sz);
        if (cls.primitiveId > 0 && cls.onRoad) {
          const align = hx * cls.tangentX + hz * cls.tangentZ;
          if (Math.abs(align) >= 0.35) {
            const effOff = align >= 0 ? cls.lateralOffsetM : -cls.lateralOffsetM;
            stats.onRoadM += stepLen;
            if (effOff > 0) stats.leftLaneM += stepLen;
            if (cls.primitiveId === ROAD_PRIMITIVE_AVENUE_CENTER && Math.abs(sz) >= 58 && Math.abs(sz) <= 102) {
              stats.avenueM += stepLen;
              if (effOff > 0) stats.avenueLeftLaneM += stepLen;
            }
          }
        }
        if (cls.tramCenterlineDistM <= cls.tramHalfWidthM + 0.5) {
          stats.tramM += stepLen;
          const tramDot = hx * cls.tramTangentX + hz * cls.tramTangentZ;
          if (tramDot < -0.05) stats.tramWrongWayM += stepLen;
          if (cls.primitiveId === ROAD_PRIMITIVE_TRAM_RING) {
            const align = hx * cls.tangentX + hz * cls.tangentZ;
            if (Math.abs(align) >= 0.35) {
              const effOff = align >= 0 ? cls.lateralOffsetM : -cls.lateralOffsetM;
              if (effOff > 0) stats.tramLeftLaneM += stepLen;
            }
          }
        }
      }
    }
    return stats;
  };

  // 1. With-tram ride along the North ring edge: legal direction, and the
  //    scooter must ride the LEFT (outer) half of the band, not the tram track
  const withTram = planCityClickToWalkRoute(scooterNav, -60, -50, 60, -50);
  assert.equal(withTram.reachable, true);
  const withTramStats = sampleRoute(withTram.startX, withTram.startZ, withTram.waypoints);
  assert.equal(
    withTramStats.tramWrongWayM,
    0,
    `With-tram ride must never oppose the tram, got ${withTramStats.tramWrongWayM.toFixed(1)}m wrong-way`,
  );
  assert.ok(withTramStats.tramM > 100, 'With-tram ride should stay on the ring band');
  assert.ok(
    withTramStats.tramLeftLaneM / withTramStats.tramM >= 0.8,
    `Expected >= 80% of the ring ride in the left lane, got ${((withTramStats.tramLeftLaneM / withTramStats.tramM) * 100).toFixed(1)}%`,
  );

  // 2. Counter-tram click along the North edge: the direct line is illegal
  //    (tram runs eastbound there). The route must stay reachable via a
  //    legal detour, contain ZERO wrong-way travel on the ring, and be
  //    longer than the 120m illegal straight line but far shorter than a
  //    full one-way loop (~430m) — i.e. the shortest legal alternative.
  const counter = planCityClickToWalkRoute(scooterNav, 60, -50, -60, -50);
  assert.equal(counter.reachable, true);
  const counterStats = sampleRoute(counter.startX, counter.startZ, counter.waypoints);
  assert.equal(
    counterStats.tramWrongWayM,
    0,
    `Counter-tram click must produce zero wrong-way ring travel, got ${counterStats.tramWrongWayM.toFixed(1)}m`,
  );
  assert.ok(
    counter.totalDistanceM > 140,
    `Legal detour must exceed the 120m illegal straight line, got ${counter.totalDistanceM.toFixed(1)}m`,
  );
  assert.ok(
    counter.totalDistanceM < 300,
    `Legal detour should use two-way shortcuts, not the full loop, got ${counter.totalDistanceM.toFixed(1)}m`,
  );

  // 3. Two-way avenue ride (South Residence -> North Residence along x=0):
  //    the bulk of the avenue distance must be ridden in the left lane
  const avenueRide = planCityClickToWalkRoute(scooterNav, 0, 100, 0, -100);
  assert.equal(avenueRide.reachable, true);
  const avenueStats = sampleRoute(avenueRide.startX, avenueRide.startZ, avenueRide.waypoints);
  assert.ok(avenueStats.avenueM > 60, 'Avenue ride should spend most distance on the avenue');
  assert.ok(
    avenueStats.avenueLeftLaneM / avenueStats.avenueM >= 0.65,
    `Expected >= 65% of avenue distance in the left lane, got ${((avenueStats.avenueLeftLaneM / avenueStats.avenueM) * 100).toFixed(1)}%`,
  );

  // 4. Foot mode is untouched by traffic rules: a pedestrian may still walk
  //    straight west along the North edge (no veto, no lane raster)
  const footPlan = planCityClickToWalkRoute(footNav, 60, -50, -60, -50);
  assert.equal(footPlan.reachable, true);
  assert.ok(
    footPlan.totalDistanceM < 150,
    `Foot route along the North edge should stay direct, got ${footPlan.totalDistanceM.toFixed(1)}m`,
  );
});

test('scooter lane-center refinement centers straight legs in the middle of the left lane and fillets 90-degree corners', () => {
  const scooterNav = buildCityNavGrid({ mode: 'scooter' });

  // Two-way South Residence -> Central Avenue turn (mirrors user screenshot corner)
  const plan = planCityClickToWalkRoute(scooterNav, 0, 102, 0, -96);
  assert.equal(plan.reachable, true);
  assert.ok(plan.waypoints.length >= 4, 'Refined scooter route should contain lane-centered vertices');

  const pts = [{ x: plan.startX, z: plan.startZ }, ...plan.waypoints];
  let centerErrSum = 0;
  let centerSampleCount = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.2) continue;
    const hx = (b.x - a.x) / len;
    const hz = (b.z - a.z) / len;
    const steps = Math.max(1, Math.ceil(len / 0.8));
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const sx = a.x + (b.x - a.x) * t;
      const sz = a.z + (b.z - a.z) * t;
      const cls = classifyRoadAt(sx, sz);
      if (cls.primitiveId === ROAD_PRIMITIVE_AVENUE_CENTER && Math.abs(sz) >= 62 && Math.abs(sz) <= 95) {
        const align = hx * cls.tangentX + hz * cls.tangentZ;
        if (Math.abs(align) >= 0.85) {
          const effOff = align >= 0 ? cls.lateralOffsetM : -cls.lateralOffsetM;
          const idealLaneCenter = Math.max(1.35, (cls.halfWidthM - 0.35) * 0.5);
          centerErrSum += Math.abs(effOff - idealLaneCenter);
          centerSampleCount++;
        }
      }
    }
  }
  assert.ok(centerSampleCount >= 20, `Expected >= 20 avenue samples, got ${centerSampleCount}`);
  const meanCenterErr = centerErrSum / centerSampleCount;
  assert.ok(
    meanCenterErr <= 0.55,
    `Scooter route should stay tightly centered in the left lane (mean err <= 0.55m, got ${meanCenterErr.toFixed(2)}m)`,
  );

  // Corner ride: South Residence avenue turning east onto South Ring road stays clear of static obstacles
  const cornerPlan = planCityClickToWalkRoute(scooterNav, -2.5, 96, 48, 50);
  assert.equal(cornerPlan.reachable, true);
  const cornerClr = verifyRouteClearOfStructures(
    scooterNav,
    cornerPlan.waypoints,
    cornerPlan.startX,
    cornerPlan.startZ,
  );
  assert.equal(
    cornerClr.clear,
    true,
    cornerClr.violationReason ?? 'Filleted scooter corner route must stay completely clear of static obstacles',
  );
});

test('evaluateScooterAutoDriveTrafficControl obeys traffic signals, City Tram, AI vehicles, and pedestrians', () => {
  const greenSig = createInitialPlazaTrafficSignalState();
  const redSig = { ...greenSig, phase: 'tram_red' as const };
  const yellowSig = { ...greenSig, phase: 'tram_amber' as const };

  // 1. Central Plaza West Northbound stop bar (z = -5.40, x in [-73.6, -67.5], dirSign = -1)
  const atRed = evaluateScooterAutoDriveTrafficControl({
    x: -69.5,
    z: -3.8,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 6.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: redSig,
    eastSignalState: greenSig,
  });
  assert.equal(atRed.reason, 'signal');
  assert.equal(atRed.maxSpeedMps, 0);
  assert.equal(atRed.mustBrake, true);
  assert.equal(atRed.isYielding, true);

  // Approaching yellow light 8m back slows down smoothly
  const approachingYellow = evaluateScooterAutoDriveTrafficControl({
    x: -69.5,
    z: 3.5,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 10.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: yellowSig,
    eastSignalState: greenSig,
  });
  assert.equal(approachingYellow.reason, 'signal');
  assert.ok(approachingYellow.maxSpeedMps < 10.0);
  assert.equal(approachingYellow.isYielding, true);

  // On green signal, proceed freely
  const atGreen = evaluateScooterAutoDriveTrafficControl({
    x: -69.5,
    z: -3.8,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 6.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: greenSig,
    eastSignalState: greenSig,
  });
  assert.equal(atGreen.reason, 'none');
  assert.equal(atGreen.mustBrake, false);
  assert.equal(atGreen.isYielding, false);

  // 2. City Tram crossing yield
  const tramState = evaluateCityTramConsistState(0);
  const c1 = tramState.car1;
  // Place scooter approaching perpendicular to the tram nose from 3.5m away
  const rightX = -c1.forwardZ;
  const rightZ = c1.forwardX;
  const tramApproach = evaluateScooterAutoDriveTrafficControl({
    x: c1.x + c1.forwardX * 5.0 + rightX * 3.5,
    z: c1.z + c1.forwardZ * 5.0 + rightZ * 3.5,
    forwardX: -rightX,
    forwardZ: -rightZ,
    speedMps: 7.0,
    desiredSpeedMps: 12.0,
    tramState,
    plazaSignalState: greenSig,
    eastSignalState: greenSig,
  });
  assert.equal(tramApproach.reason, 'tram');
  assert.equal(tramApproach.maxSpeedMps, 0);
  assert.equal(tramApproach.mustBrake, true);
  assert.equal(tramApproach.isYielding, true);

  // 3. Same-lane AI traffic car headway & cross-traffic junction yield
  const carAheadStop = evaluateScooterAutoDriveTrafficControl({
    x: -2.5,
    z: 80,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 8.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: greenSig,
    eastSignalState: greenSig,
    trafficVehicles: [
      {
        id: 'car_1',
        x: -2.5,
        z: 74.8,
        forwardX: 0,
        forwardZ: -1,
        speedMps: 0,
        halfLength: 2.1,
        halfWidth: 0.95,
      } as never,
    ],
  });
  assert.equal(carAheadStop.reason, 'headway');
  assert.equal(carAheadStop.maxSpeedMps, 0);
  assert.equal(carAheadStop.mustBrake, true);

  const crossCarYield = evaluateScooterAutoDriveTrafficControl({
    x: -2.5,
    z: 56.0,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 7.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: greenSig,
    eastSignalState: greenSig,
    trafficVehicles: [
      {
        id: 'car_cross',
        x: -1.8,
        z: 51.0,
        forwardX: 1,
        forwardZ: 0,
        speedMps: 6.5,
        halfLength: 2.1,
        halfWidth: 0.95,
      } as never,
    ],
  });
  assert.equal(crossCarYield.reason, 'junction');
  assert.equal(crossCarYield.maxSpeedMps, 0);
  assert.equal(crossCarYield.mustBrake, true);

  // 4. Pedestrian crossing ahead
  const pedYield = evaluateScooterAutoDriveTrafficControl({
    x: -2.5,
    z: 80,
    forwardX: 0,
    forwardZ: -1,
    speedMps: 6.0,
    desiredSpeedMps: 12.0,
    tramState: null,
    plazaSignalState: greenSig,
    eastSignalState: greenSig,
    pedestrians: [{ x: -2.3, z: 76.2 }],
  });
  assert.equal(pedYield.reason, 'pedestrian');
  assert.equal(pedYield.maxSpeedMps, 0);
  assert.equal(pedYield.mustBrake, true);
  assert.equal(pedYield.isYielding, true);
});

test('stepClickToWalkSteering pauses stuck cancellation while yielding to traffic and uses pure-pursuit lane tracking on scooters', () => {
  let state = startClickToWalkState({
    source: 'minimap',
    startX: -2.5,
    startZ: 90,
    rawTargetX: -2.5,
    rawTargetZ: 50,
    targetX: -2.5,
    targetZ: 50,
    waypoints: [
      { x: -2.5, z: 70 },
      { x: -2.5, z: 50 },
    ],
    targetLabel: 'Plaza',
  });

  // Hold stationary at a red light for 6 full seconds (> maxStuckSec 3.4s)
  for (let i = 0; i < 60; i++) {
    const res = stepClickToWalkSteering({
      state,
      x: -2.5,
      z: 90,
      dt: 0.1,
      manualInputActive: false,
      isOnScooter: true,
      isYieldingToTraffic: true,
      maxStuckSec: 3.4,
    });
    assert.equal(res.cancelledByStuck, false, 'Yielding at red light must never cancel route');
    assert.equal(res.nextState.active, true);
    assert.equal(res.nextState.stuckTimer, 0);
    state = res.nextState;
  }

  // Pure-pursuit check: scooter displaced 1.2m right of the x=-2.5 lane centerline steers back left toward centerline
  const steerBack = stepClickToWalkSteering({
    state,
    x: -1.3,
    z: 82,
    dt: 0.05,
    manualInputActive: false,
    isOnScooter: true,
    isYieldingToTraffic: false,
  });
  assert.ok(
    steerBack.dirX < -0.25 && steerBack.dirZ < -0.7,
    `Pure-pursuit should smoothly guide displaced scooter back toward left-lane center (got dirX=${steerBack.dirX.toFixed(2)}, dirZ=${steerBack.dirZ.toFixed(2)})`,
  );
});

