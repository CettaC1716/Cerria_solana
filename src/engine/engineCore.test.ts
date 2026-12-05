import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TypedEventBus,
  SceneRegistry,
  LazyModuleRegistry,
  createHouseVisitSystem,
  doesHouseColliderBlockPlayerAtY,
  isHouseVisitSolidCollider,
  HOUSE_VISIT_PLAYER_RADIUS,
  type GameEventMap,
} from './index';
import {
  DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
  DEFAULT_SPRING_VILLA_CAMERA_OBSTRUCTION_BOXES,
  HOUSE_VISIT_INDOOR_BOUNDS,
  INDOOR_ORBIT_CAMERA_CONFIG,
  SPRING_COURTYARD_VILLA_BOUNDS,
  getHouseVisitFloorY,
  isPointInsideHouseFootprint,
} from '../game/cerriaCafeRules';
import { SPRING_VILLA_ZONE_COLLIDERS } from '../game/cerriaInteriorAssets';

test('TypedEventBus delivers typed payloads, supports once/unsubscribe, and leaves zero dangling listeners', () => {
  const bus = new TypedEventBus<GameEventMap>();
  const received: string[] = [];

  const unsub = bus.on('scene:mode-changed', (p) => {
    received.push(`${p.previousMode}->${p.nextMode}`);
  });
  bus.once('ui:modal-opened', (p) => {
    received.push(`open:${p.modalId}`);
  });

  bus.emit('scene:mode-changed', { previousMode: 'none', nextMode: 'house_visit' });
  bus.emit('ui:modal-opened', { modalId: 'wardrobe' });
  bus.emit('ui:modal-opened', { modalId: 'casino' }); // should not fire once-handler again

  assert.deepEqual(received, ['none->house_visit', 'open:wardrobe']);
  assert.equal(bus.listenerCount('ui:modal-opened'), 0);

  unsub();
  assert.equal(bus.listenerCount('scene:mode-changed'), 0);
  bus.emit('scene:mode-changed', { previousMode: 'house_visit', nextMode: 'none' });
  assert.equal(received.length, 2);
});

test('SceneRegistry runs clean exit -> enter -> update -> dispose lifecycles', () => {
  const registry = new SceneRegistry();
  const log: string[] = [];

  registry.register({
    id: 'outdoor_city',
    onEnter: (ctx) => log.push(`enter:city(from=${ctx.previousSceneId})`),
    onUpdate: (dt) => log.push(`update:city(${dt})`),
    onExit: (next) => log.push(`exit:city(to=${next})`),
    dispose: () => log.push('dispose:city'),
  });
  registry.register({
    id: 'house_visit',
    onEnter: (ctx) => log.push(`enter:house(from=${ctx.previousSceneId})`),
    onUpdate: (dt) => log.push(`update:house(${dt})`),
    onExit: (next) => log.push(`exit:house(to=${next})`),
    dispose: () => log.push('dispose:house'),
  });

  registry.activate('outdoor_city');
  registry.updateActive(0.016, 1.0);
  registry.activate('house_visit');
  registry.updateActive(0.016, 1.016);
  registry.disposeAll();

  assert.deepEqual(log, [
    'enter:city(from=null)',
    'update:city(0.016)',
    'exit:city(to=house_visit)',
    'enter:house(from=outdoor_city)',
    'update:house(0.016)',
    'exit:house(to=null)',
    'dispose:city',
    'dispose:house',
  ]);
  assert.equal(registry.getActiveId(), null);
});

test('LazyModuleRegistry deduplicates concurrent loads, caches resolved modules, and recovers after transient errors', async () => {
  const registry = new LazyModuleRegistry();
  let calls = 0;

  registry.register('mod:casino', async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 5));
    return { ready: true, id: 'casino' };
  });

  const [a, b] = await Promise.all([
    registry.load<{ ready: boolean; id: string }>('mod:casino'),
    registry.load<{ ready: boolean; id: string }>('mod:casino'),
  ]);
  assert.equal(calls, 1);
  assert.strictEqual(a, b);
  assert.equal(registry.hasLoaded('mod:casino'), true);

  // Error recovery: failed attempt should not stick in inflight cache
  let flakyCalls = 0;
  registry.register('mod:flaky', async () => {
    flakyCalls += 1;
    if (flakyCalls === 1) throw new Error('transient network failure');
    return { ok: true };
  });
  await assert.rejects(() => registry.load('mod:flaky'), /transient network failure/);
  const recovered = await registry.load<{ ok: boolean }>('mod:flaky');
  assert.deepEqual(recovered, { ok: true });
  assert.equal(flakyCalls, 2);
});

test('HouseVisitSystem enforces courtyard playable clamping, solid collider classification, grounded floor damping, and instant anti-wall-clipping pull-in', () => {
  const sys = createHouseVisitSystem();
  sys.resetOnEnter(HOUSE_VISIT_INDOOR_BOUNDS.spawnX, HOUSE_VISIT_INDOOR_BOUNDS.spawnZ);

  // 1. Collider classification blocks walls, partitions, courtyard walls, and yard props while ignoring floors
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Wall_South_L' }), true);
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Courtyard_S' }), true);
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Lotus_Pond' }), true);
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Lantern_Gate' }), true);
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Floor_House' }), false);
  assert.equal(isHouseVisitSolidCollider({ name: 'Col_Floor_Yard' }), false);

  // 2. Playable bounds clamping keeps player inside courtyard walls
  const pos = { x: -20, z: 20 };
  sys.clampPlayableXZ(pos);
  assert.equal(pos.x, HOUSE_VISIT_INDOOR_BOUNDS.minX + HOUSE_VISIT_PLAYER_RADIUS);
  assert.equal(pos.z, HOUSE_VISIT_INDOOR_BOUNDS.maxZ - HOUSE_VISIT_PLAYER_RADIUS);

  // 3. Exit proximity matches wooden garden gate threshold
  const atSpawn = sys.evaluateExitProximity(
    HOUSE_VISIT_INDOOR_BOUNDS.spawnX,
    HOUSE_VISIT_INDOOR_BOUNDS.spawnZ,
  );
  assert.equal(atSpawn.near, true);
  const insideLiving = sys.evaluateExitProximity(0, 0);
  assert.equal(insideLiving.near, false);

  // 4. Smooth floor transition from courtyard (-0.13..-0.18) up to indoor floor (0.00)
  const initialY = sys.getCurrentFloorY();
  assert.ok(initialY < -0.05);
  for (let i = 0; i < 40; i++) {
    sys.stepFloorY(0, 0, 0.016, true);
  }
  assert.ok(Math.abs(sys.getCurrentFloorY() - 0) < 0.005);

  // 5. Camera instant pull-in on wall obstruction + smooth ease-out when clear (zero heap realloc)
  const cfg = INDOOR_ORBIT_CAMERA_CONFIG.house_visit;
  const blockedPose = sys.resolveDampedCameraPose({
    originY: 145,
    anchorX: 3.0,
    anchorZ: -1.6,
    yaw: -Math.PI * 0.5, // looking East -> camera pulls West against center partition x=0.96
    pitch: cfg.defaultPitch,
    dist: cfg.maxDist,
    dtSec: 0.016,
    obstructionBoxes: DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
  });
  assert.ok(blockedPose.camX >= 0.96, `Expected camera to stay East of center wall, got ${blockedPose.camX}`);
  const blockedRatio = blockedPose.obstructionRatio;
  assert.ok(blockedRatio < 0.95);

  // Next frame in open courtyard: obstructionRatio eases smoothly outward rather than snapping to 1.0
  const easingPose = sys.resolveDampedCameraPose({
    originY: 145,
    anchorX: 0,
    anchorZ: 5.8,
    yaw: 0,
    pitch: 0.4,
    dist: 2.2,
    dtSec: 0.016,
    obstructionBoxes: DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES,
  });
  assert.strictEqual(blockedPose, easingPose, 'Expected reusable scratch camera pose object');
  assert.ok(easingPose.obstructionRatio > blockedRatio && easingPose.obstructionRatio < 1.0);
});

test('Spring Courtyard Villa supports full estate bounds, height-aware colliders, multi-story floor & stair elevation, 2F camera containment, and interior-only furniture zones', () => {
  const sys = createHouseVisitSystem();
  sys.setActiveModelId('spring_courtyard_villa');
  sys.resetOnEnter();

  // 1. Solid collider classification covers all Spring Villa architecture & yard solids, ignoring floors
  for (const solid of [
    'Col_Int_G_E1',
    'Col_Int_F2_W1',
    'Col_Perim_North',
    'Col_Balc_East_N',
    'Col_Rail_F2_Gallery_N',
    'Col_Stair_SideRail',
    'Col_Fireplace',
    'Col_Pool_Basin',
    'Col_Front_Fountain',
    'Col_Front_Planter_E',
    'Col_Portico_Col_W',
    'Col_Gazebo_Bench',
    'Col_Lounger_3',
    'Col_Tree_Sakura_FrontE',
    'Col_RoofPergola_-5_4',
    'Col_RoofPlanter_-49_22',
  ]) {
    assert.equal(isHouseVisitSolidCollider({ name: solid }), true, `${solid} must be solid`);
  }
  for (const floor of [
    'Col_Floor_Main_G0',
    'Col_Floor_LWing_G0',
    'Col_Floor_PoolDeck_S',
    'Col_Floor_Stair_10',
    'Col_Floor_F2_East',
    'Col_Floor_Balcony_Roof',
    'Col_Floor_Estate_Ground',
  ]) {
    assert.equal(isHouseVisitSolidCollider({ name: floor }), false, `${floor} must be walkable`);
  }

  // 2. Vertical height band prevents 2F walls from blocking 1F doors & 1F walls from blocking 2F rooms
  const f2NorthDoorOverhang = { minY: 4.0, maxY: 7.5 };
  const f1Partition = { minY: 0.2, maxY: 3.68 };
  const f2Railing = { minY: 4.0, maxY: 5.15 };
  assert.equal(doesHouseColliderBlockPlayerAtY(f2NorthDoorOverhang, 0.2), false);
  assert.equal(doesHouseColliderBlockPlayerAtY(f2NorthDoorOverhang, 4.0), true);
  assert.equal(doesHouseColliderBlockPlayerAtY(f1Partition, 0.2), true);
  assert.equal(doesHouseColliderBlockPlayerAtY(f1Partition, 4.0), false);
  assert.equal(doesHouseColliderBlockPlayerAtY(f2Railing, 0.2), false);
  assert.equal(doesHouseColliderBlockPlayerAtY(f2Railing, 4.0), true);

  // 3. Exact slab & staircase floor elevation (no foot sinking on pool deck or 1F, smooth climb to 2F)
  assert.equal(getHouseVisitFloorY(0, 14.0, 'spring_courtyard_villa'), 0.02);
  assert.equal(getHouseVisitFloorY(0, 12.9, 'spring_courtyard_villa'), 0.08);
  assert.equal(getHouseVisitFloorY(0, 11.2, 'spring_courtyard_villa'), 0.16);
  assert.equal(getHouseVisitFloorY(0, -1.5, 'spring_courtyard_villa'), 0.1);
  assert.equal(getHouseVisitFloorY(10, -22, 'spring_courtyard_villa'), 0.14);
  assert.equal(getHouseVisitFloorY(8.0, 5.0, 'spring_courtyard_villa', 0.2), 0.2);
  const midStairY = getHouseVisitFloorY(-2.7, 5.56, 'spring_courtyard_villa', 1.8);
  assert.ok(midStairY > 1.8 && midStairY < 2.4, `Expected mid-stair elevation ~2.1m, got ${midStairY}`);
  assert.equal(getHouseVisitFloorY(-8.0, 5.0, 'spring_courtyard_villa', 4.0), 4.0);
  assert.equal(getHouseVisitFloorY(-8.0, -5.0, 'spring_courtyard_villa', 4.0), 4.0);

  // 4. Estate playable bounds cover the full courtyard & interior (not Glass Modern's 8.67m box)
  const pos = { x: 16.0, z: -25.0 };
  sys.clampPlayableXZ(pos);
  assert.equal(pos.x, 16.0);
  assert.equal(pos.z, -25.0);
  const farOut = { x: 40, z: -40 };
  sys.clampPlayableXZ(farOut);
  assert.equal(farOut.x, SPRING_COURTYARD_VILLA_BOUNDS.maxX - HOUSE_VISIT_PLAYER_RADIUS);
  assert.equal(farOut.z, SPRING_COURTYARD_VILLA_BOUNDS.minZ + HOUSE_VISIT_PLAYER_RADIUS);

  // 5. Camera containment on 2F stays above 2F floor and below roof (never clamps down to 1F!)
  for (let i = 0; i < 60; i++) {
    sys.stepFloorY(-2.7, 2.5, 0.05, true); // reach top of stairs (4.0)
  }
  for (let i = 0; i < 40; i++) {
    sys.stepFloorY(-8.0, 5.0, 0.05, true); // walk into 2F master bedroom
  }
  assert.ok(Math.abs(sys.getCurrentFloorY() - 4.0) < 0.05);
  const pose2F = sys.resolveDampedCameraPose({
    originY: 145,
    anchorX: -8.0,
    anchorZ: 5.0,
    yaw: 0.4,
    pitch: 0.42,
    dist: 4.0,
    dtSec: 0.016,
    obstructionBoxes: DEFAULT_SPRING_VILLA_CAMERA_OBSTRUCTION_BOXES,
  });
  assert.ok(
    pose2F.camY > 145 + 4.4 && pose2F.camY <= 145 + 7.1,
    `Expected 2F camera height inside 2F suite (149.4..152.1), got ${pose2F.camY}`,
  );

  // 6. Every Spring Villa interior furniture collider sits strictly inside covered villa rooms (never on the pool deck!)
  for (const fc of SPRING_VILLA_ZONE_COLLIDERS) {
    assert.equal(
      isPointInsideHouseFootprint(fc.x, fc.z, 0, 'spring_courtyard_villa', fc.minY),
      true,
      `Spring Villa furniture at (${fc.x}, ${fc.z}, y=${fc.minY}) must sit inside interior rooms`,
    );
  }
});
