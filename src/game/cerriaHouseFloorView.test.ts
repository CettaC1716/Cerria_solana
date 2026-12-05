import assert from 'node:assert/strict';
import {
  SPRING_VILLA_FLOOR1_SURFACE_Y,
  SPRING_VILLA_FLOOR2_SURFACE_Y,
  SPRING_VILLA_STUDIO_1F_CUTAWAY_HEIGHT,
  SPRING_VILLA_STUDIO_2F_CUTAWAY_HEIGHT,
  resolveHouseFloorSurfaceY,
  resolveHouseStudioCameraTargetY,
  resolveStudioFloorCutawayHeight,
  sanitizeHouseStudioFloorView,
} from './cerriaHouseSceneBuilder.ts';
import {
  createPlacedHouseFurnitureItem,
  isFurniturePlacementValid,
  solveFurnitureFreePlacement,
  type FurniturePlacementOptions,
} from './cerriaMerchantPricing.ts';

function runFloorViewHelperTests(): void {
  // 1. Floor view sanitization per house model
  assert.equal(sanitizeHouseStudioFloorView('1f', 'spring_courtyard_villa'), '1f');
  assert.equal(sanitizeHouseStudioFloorView('2f', 'spring_courtyard_villa'), '2f');
  assert.equal(sanitizeHouseStudioFloorView('full', 'spring_courtyard_villa'), 'full');
  assert.equal(sanitizeHouseStudioFloorView('2f', 'glass_modern'), '1f');
  assert.equal(sanitizeHouseStudioFloorView('full', 'glass_modern'), 'full');

  // 2. Cutaway height resolution for 2-story villa vs 1-story glass modern
  assert.equal(
    resolveStudioFloorCutawayHeight('spring_courtyard_villa', '1f'),
    SPRING_VILLA_STUDIO_1F_CUTAWAY_HEIGHT,
  );
  assert.equal(
    resolveStudioFloorCutawayHeight('spring_courtyard_villa', '2f'),
    SPRING_VILLA_STUDIO_2F_CUTAWAY_HEIGHT,
  );
  assert.equal(resolveStudioFloorCutawayHeight('spring_courtyard_villa', 'full'), null);
  assert.equal(resolveStudioFloorCutawayHeight('glass_modern', '1f'), null);
  assert.equal(resolveStudioFloorCutawayHeight('glass_modern', 'full'), null);

  // 3. Floor surface heights for furniture placement
  assert.equal(
    resolveHouseFloorSurfaceY('spring_courtyard_villa', 1),
    SPRING_VILLA_FLOOR1_SURFACE_Y,
  );
  assert.equal(
    resolveHouseFloorSurfaceY('spring_courtyard_villa', 2),
    SPRING_VILLA_FLOOR2_SURFACE_Y,
  );
  assert.equal(resolveHouseFloorSurfaceY('glass_modern', 1), 0);
  assert.equal(resolveHouseFloorSurfaceY('glass_modern', 2), 0);

  // 4. Studio camera target elevation lifts cleanly when switching from 1F to 2F
  const cam1f = resolveHouseStudioCameraTargetY('spring_courtyard_villa', '1f');
  const cam2f = resolveHouseStudioCameraTargetY('spring_courtyard_villa', '2f');
  const camFull = resolveHouseStudioCameraTargetY('spring_courtyard_villa', 'full');
  assert.ok(cam2f > cam1f + 2.5, `Expected 2F camera target (${cam2f}) to rise above 1F (${cam1f})`);
  assert.ok(camFull > cam1f && camFull < cam2f, `Expected Full target (${camFull}) between 1F and 2F`);
}

function runMultiFloorPlacementTests(): void {
  const villaBounds = {
    minX: -12.4,
    maxX: 12.4,
    minZ: -9.4,
    maxZ: 9.4,
  };
  const floor1Sofa = createPlacedHouseFurnitureItem(
    'sofa-floor1-a',
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    true,
    1,
  );
  assert.equal(floor1Sofa.floorLevel, 1);

  // Placing directly above the 1F sofa on 2F must be valid (no cross-floor collision)
  const optsFloor2: FurniturePlacementOptions = {
    bounds: villaBounds,
    floorLevel: 2,
  };
  const validOnFloor2 = isFurniturePlacementValid(
    null,
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    [floor1Sofa],
    optsFloor2,
  );
  assert.equal(validOnFloor2, true);

  // Placing on the exact same spot on 1F must be rejected due to collision
  const optsFloor1: FurniturePlacementOptions = {
    bounds: villaBounds,
    floorLevel: 1,
  };
  const validOnFloor1 = isFurniturePlacementValid(
    null,
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    [floor1Sofa],
    optsFloor1,
  );
  assert.equal(validOnFloor1, false);

  // Solver on 2F can place at (2.0, -1.5) even with 1F item below, and avoids another 2F item
  const solvedFreeOn2f = solveFurnitureFreePlacement(
    null,
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    [floor1Sofa],
    optsFloor2,
  );
  assert.equal(solvedFreeOn2f.valid, true);
  assert.equal(solvedFreeOn2f.x, 2.0);
  assert.equal(solvedFreeOn2f.z, -1.5);

  const floor2Sofa = createPlacedHouseFurnitureItem(
    'sofa-floor2-a',
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    true,
    2,
  );
  const exactOverlapOn2f = isFurniturePlacementValid(
    null,
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    [floor1Sofa, floor2Sofa],
    optsFloor2,
  );
  assert.equal(exactOverlapOn2f, false);

  const solvedAroundFloor2 = solveFurnitureFreePlacement(
    null,
    'sofa_minimal',
    2.0,
    -1.5,
    0,
    [floor1Sofa, floor2Sofa],
    optsFloor2,
  );
  assert.ok(
    solvedAroundFloor2.valid === false ||
      Math.hypot(solvedAroundFloor2.x - 2.0, solvedAroundFloor2.z - -1.5) > 0.2,
    'Expected 2F placement solver to either reject or slide clear of existing 2F furniture',
  );
}

runFloorViewHelperTests();
runMultiFloorPlacementTests();
console.log('cerriaHouseFloorView.test.ts: all assertions passed');
