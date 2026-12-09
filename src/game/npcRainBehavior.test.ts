import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  RAIN_SHELTER_SPOTS,
  getRainShelterBayForNpc,
  isNpcPostLockedForRain,
  isPointUnderRainShelterCover,
  resolveNpcRainShelterSpot,
  resolveRainAdjustedNpcSchedule,
  shouldNpcHoldUmbrellaNow,
} from './npcRainBehavior';
import { createRainUmbrellaGroup } from './cerriaRainUmbrellaPropBuilder';
import { ensureAllNpcPersonasRegistered } from './personas/index';
import {
  CITY_AMBIENT_NPC_PRESETS,
  findPathAStar,
} from './cerriaRules';
import { resolveNpcScheduledPatrolWaypoints } from './npcTogetherness';
import {
  DEFAULT_ARENA_MAP_LAYOUT,
  buildStaticWorldStructuresList,
} from './cerriaWorldBuilder';
import {
  AMBIENT_NPC_CAPSULE_RADIUS,
  getAuditedStaticWorldStructures,
  resolveGroundMoverAuditedCollisions2D,
} from './cerriaCharacterCollisionRules';
import { buildArenaNavGrids } from './cerriaSquadAi';
import {
  evaluateNwLakeSdf,
  evaluateOuterEmbankmentSdf,
  evaluateRoadNetworkSdf,
  evaluateSeHarborSdf,
} from './cerriaPlanetCurvature';

ensureAllNpcPersonasRegistered();

function buildSafezoneStaticWorldAndNav() {
  const layout = DEFAULT_ARENA_MAP_LAYOUT;
  const staticStructures = buildStaticWorldStructuresList({
    blueBase: {
      baseGroup: new THREE.Group(),
      hqX: layout.blueHq.x,
      hqZ: layout.blueHq.z,
    },
    redBase: {
      baseGroup: new THREE.Group(),
      hqX: layout.redHq.x,
      hqZ: layout.redHq.z,
    },
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });
  const audited = getAuditedStaticWorldStructures(staticStructures);
  const grids = buildArenaNavGrids({
    staticStructures,
    trees: [],
    activeMapProps: [],
    auditedWorld: audited,
  });
  return { audited, pedestrianGrid: grids.pedestrianGrid };
}

test('Every RAIN_SHELTER_SPOTS bay is collision-free, dry/land-safe, off roads, and A* NavGrid reachable', () => {
  const { audited, pedestrianGrid } = buildSafezoneStaticWorldAndNav();
  const centralOrigin = { x: 20.0, z: -20.0 }; // Central Plaza pedestrian hub (connects across whole city)
  const westOrigin = { x: -86.0, z: 0.0 }; // West Plaza courtyard spawn

  for (const spot of RAIN_SHELTER_SPOTS) {
    assert.equal(spot.bays.length, 2, `${spot.id} must define 2 distinct standing bays`);
    const bayGap = Math.hypot(
      spot.bays[0].x - spot.bays[1].x,
      spot.bays[0].z - spot.bays[1].z,
    );
    assert.ok(
      bayGap >= 1.5,
      `${spot.id} bays should be >= 1.5m apart to avoid NPC stacking (got ${bayGap.toFixed(2)}m)`,
    );

    spot.bays.forEach((bay, bi) => {
      assert.ok(
        isPointUnderRainShelterCover(bay.x, bay.z),
        `${spot.id} bay ${bi} must register under cover`,
      );

      const gx = Math.floor((bay.x - pedestrianGrid.minX) / pedestrianGrid.cellSize);
      const gz = Math.floor((bay.z - pedestrianGrid.minZ) / pedestrianGrid.cellSize);
      const cellBlocked = pedestrianGrid.blocked[gz * pedestrianGrid.cols + gx];
      assert.equal(
        cellBlocked,
        0,
        `${spot.id} bay ${bi} (${bay.x}, ${bay.z}) NavGrid cell must be unblocked`,
      );

      const res = resolveGroundMoverAuditedCollisions2D({
        x: bay.x,
        z: bay.z,
        vx: 0,
        vz: 0,
        radius: AMBIENT_NPC_CAPSULE_RADIUS,
        audited,
        prevX: bay.x,
        prevZ: bay.z,
        waterMarginM: 0.22,
        restitution: 0,
        iterations: 3,
        stayOffNonCrosswalkRoads: true,
      });
      const shift = Math.hypot(res.x - bay.x, res.z - bay.z);
      assert.equal(
        shift,
        0,
        `${spot.id} bay ${bi} (${bay.x}, ${bay.z}) collided / shifted by ${shift.toFixed(3)}m`,
      );

      assert.ok(
        evaluateRoadNetworkSdf(bay.x, bay.z) > 0.25,
        `${spot.id} bay ${bi} is too close to vehicle roadway`,
      );
      assert.ok(
        evaluateOuterEmbankmentSdf(bay.x, bay.z) <= -0.85,
        `${spot.id} bay ${bi} is outside city embankment`,
      );
      assert.ok(
        evaluateNwLakeSdf(bay.x, bay.z) >= 0.25 &&
          evaluateSeHarborSdf(bay.x, bay.z).waterSdf >= 0.25,
        `${spot.id} bay ${bi} is inside water SDF`,
      );

      const centralPath = findPathAStar(
        pedestrianGrid,
        centralOrigin.x,
        centralOrigin.z,
        bay.x,
        bay.z,
        { maxIterations: 8000 },
      );
      assert.ok(
        centralPath.reachedGoal,
        `${spot.id} bay ${bi} (${bay.x}, ${bay.z}) must be reachable from Central Plaza on pedestrianNavGrid`,
      );

      if (bay.x < 0) {
        const westPath = findPathAStar(
          pedestrianGrid,
          westOrigin.x,
          westOrigin.z,
          bay.x,
          bay.z,
          { maxIterations: 8000 },
        );
        assert.ok(
          westPath.reachedGoal,
          `${spot.id} bay ${bi} (${bay.x}, ${bay.z}) must be reachable from West Plaza on pedestrianNavGrid`,
        );
      }
    });
  }
});

test('Post-locked keepers (Hana, Nadia 24/7, Kai on work shift) never relocate and keep hands free in rain', () => {
  for (const hour of [8, 13, 18, 23]) {
    assert.equal(isNpcPostLockedForRain('npc_hana', hour), true);
    assert.equal(isNpcPostLockedForRain('city_plaza_nadia', hour), true);

    const hanaBase = resolveNpcScheduledPatrolWaypoints('npc_hana', hour)!;
    const hanaHeavy = resolveRainAdjustedNpcSchedule({
      npcId: 'npc_hana',
      npcX: hanaBase[0].x,
      npcZ: hanaBase[0].z,
      baseWaypoints: hanaBase,
      weatherCondition: 'hujan',
      rainIntensityTier: 'deras',
      worldClockHour: hour,
    });
    assert.equal(hanaHeavy.rainMode, 'post_locked');
    assert.equal(hanaHeavy.waypoints[0].x, hanaBase[0].x);
    assert.equal(hanaHeavy.waypoints[0].z, hanaBase[0].z);

    assert.equal(
      shouldNpcHoldUmbrellaNow({
        npcId: 'npc_hana',
        x: hanaBase[0].x,
        z: hanaBase[0].z,
        isMoving: false,
        isSitting: false,
        weatherCondition: 'hujan',
        worldClockHour: hour,
      }),
      false,
    );
    assert.equal(
      shouldNpcHoldUmbrellaNow({
        npcId: 'city_plaza_nadia',
        x: -97.05,
        z: 4.9,
        isMoving: false,
        isSitting: false,
        weatherCondition: 'hujan',
        worldClockHour: hour,
      }),
      false,
    );
  }

  // Kai work hours (10:00 and 22:00) stay locked; off-duty (18:00) adapts to rain
  assert.equal(isNpcPostLockedForRain('npc_kai', 10), true);
  assert.equal(isNpcPostLockedForRain('npc_kai', 22), true);
  assert.equal(isNpcPostLockedForRain('npc_kai', 18), false);

  // Mira bartender shifts behind covered Cocktail Bar (08:40, 16:00, 22:00) stay post-locked dry; off-duty / open-air lounge adapts
  assert.equal(isNpcPostLockedForRain('citizen_mira', 8.67), true);
  assert.equal(isNpcPostLockedForRain('citizen_mira', 16), true);
  assert.equal(isNpcPostLockedForRain('citizen_mira', 22), true);
  assert.equal(isNpcPostLockedForRain('citizen_mira', 14), false);
  assert.equal(isNpcPostLockedForRain('citizen_mira', 19), false);

  const kaiOffDutyBase = resolveNpcScheduledPatrolWaypoints('npc_kai', 18)!;
  const kaiLightRain = resolveRainAdjustedNpcSchedule({
    npcId: 'npc_kai',
    npcX: -46.6,
    npcZ: 2.0,
    baseWaypoints: kaiOffDutyBase,
    weatherCondition: 'hujan',
    rainIntensityTier: 'ringan',
    worldClockHour: 18,
  });
  assert.equal(kaiLightRain.rainMode, 'light_rain_roam');
  assert.notEqual(
    kaiLightRain.waypoints[0].activity,
    'sit_relax',
    'Kai off-duty must not sit on uncovered oasis bench in light rain',
  );
  assert.ok(kaiLightRain.waypoints[0].speedMps! <= 2.2);

  assert.equal(
    shouldNpcHoldUmbrellaNow({
      npcId: 'npc_kai',
      x: -46.6,
      z: 2.0,
      isMoving: true,
      isSitting: false,
      weatherCondition: 'hujan',
      worldClockHour: 18,
    }),
    true,
  );
});

test('Light rain keeps citizens walking briskly with umbrellas and skips uncovered benches', () => {
  const bimaPreset = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_bima')!;
  const res = resolveRainAdjustedNpcSchedule({
    npcId: bimaPreset.id,
    npcX: -54.5,
    npcZ: -59.0,
    baseWaypoints: bimaPreset.waypoints,
    weatherCondition: 'hujan',
    rainIntensityTier: 'ringan',
    worldClockHour: 14,
  });
  assert.equal(res.rainMode, 'light_rain_roam');
  assert.equal(res.activeShelterId, null);
  assert.ok(res.waypoints.length >= 2);
  for (const wp of res.waypoints) {
    assert.notEqual(wp.activity, 'sit_relax');
    assert.equal(wp.moveMode, 'walk');
    assert.ok((wp.speedMps ?? 0) <= 2.2);
  }
});

test('Heavy rain routes roaming NPCs to nearest conflict-free shelter bay and folds umbrella once dry under cover', () => {
  const tariSpot = resolveNpcRainShelterSpot({
    npcId: 'citizen_tari',
    npcX: -85.0,
    npcZ: 12.0,
  });
  assert.equal(tariSpot.id, 'glasshouse_cafe_cover');
  const tariBay = getRainShelterBayForNpc(tariSpot, 'citizen_tari');
  assert.equal(tariBay.x, -90.55);
  assert.equal(tariBay.z, 22.15);

  // Sticky shelter lock avoids oscillation between shelters while in heavy rain
  const stickySpot = resolveNpcRainShelterSpot({
    npcId: 'citizen_bima',
    npcX: 80.0,
    npcZ: 85.0,
    stickyShelterId: 'halte_west_plaza',
  });
  assert.equal(stickySpot.id, 'halte_west_plaza');

  // Bay assignment separates frequent companions (kenji vs bima, mira vs raka)
  const bayKenji = getRainShelterBayForNpc(stickySpot, 'citizen_kenji');
  const bayBima = getRainShelterBayForNpc(stickySpot, 'citizen_bima');
  assert.notDeepEqual(bayKenji, bayBima);

  const bayMira = getRainShelterBayForNpc(stickySpot, 'citizen_mira');
  const bayRaka = getRainShelterBayForNpc(stickySpot, 'city_plaza_raka');
  assert.notDeepEqual(bayMira, bayRaka);

  // Walking through heavy rain to shelter keeps umbrella raised
  assert.equal(
    shouldNpcHoldUmbrellaNow({
      npcId: 'citizen_bima',
      x: bayBima.x,
      z: bayBima.z,
      isMoving: true,
      isSitting: false,
      weatherCondition: 'hujan',
      worldClockHour: 14,
    }),
    true,
  );

  // Stopping underneath the shelter cover automatically folds/hides the umbrella
  assert.equal(
    shouldNpcHoldUmbrellaNow({
      npcId: 'citizen_bima',
      x: bayBima.x,
      z: bayBima.z,
      isMoving: false,
      isSitting: false,
      weatherCondition: 'hujan',
      worldClockHour: 14,
    }),
    false,
  );

  // Non-rain weather or conflicting states always suppress umbrella
  assert.equal(
    shouldNpcHoldUmbrellaNow({
      npcId: 'citizen_bima',
      x: -50.0,
      z: -50.0,
      isMoving: true,
      isSitting: false,
      weatherCondition: 'cerah',
      worldClockHour: 14,
    }),
    false,
  );
  for (const overrideFlag of [
    { isSitting: true },
    { isRidingPassenger: true },
    { isPairedPose: true },
    { isCurrentlyFishing: true },
    { activeHoldingCafeItemId: 'latte' },
    { isWarzoneMode: true },
  ]) {
    assert.equal(
      shouldNpcHoldUmbrellaNow({
        npcId: 'citizen_bima',
        x: -50.0,
        z: -50.0,
        isMoving: true,
        isSitting: false,
        weatherCondition: 'hujan',
        worldClockHour: 14,
        ...overrideFlag,
      }),
      false,
    );
  }
});

test('createRainUmbrellaGroup builds valid Three.js geometry tree with toggleable visibility & dynamic shaft span', () => {
  const handle = createRainUmbrellaGroup(undefined, '#ea580c');
  assert.equal(handle.root.visible, false);
  assert.ok(handle.shaftGroup.children.length >= 4);
  assert.ok(handle.canopyGroup.children.length >= 10);

  handle.setVisible(true);
  assert.equal(handle.root.visible, true);

  handle.setShaftSpanM(0.82);
  assert.ok(Math.abs(handle.canopyGroup.position.y - 0.82) < 1e-6);

  handle.setShaftSpanM(2.5);
  assert.ok(handle.canopyGroup.position.y <= 0.94 + 1e-6);

  handle.setVisible(false);
  assert.equal(handle.root.visible, false);
});
