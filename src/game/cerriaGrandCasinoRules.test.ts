import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASINO_BLACKJACK_TABLES,
  CASINO_CASHIER_BOOTH,
  CASINO_DEALER_WORK_CLIP_NAME,
  CASINO_INTERIOR_BOUNDS,
  CASINO_INTERIOR_COLLIDERS,
  CASINO_INTERIOR_SEAT_SPOTS,
  CASINO_LUXURY_BAR,
  CASINO_ORIGIN_Y,
  CASINO_ROULETTE_TABLE,
  CASINO_SLOT_PLACEMENTS,
  CASINO_STAFF_NPC_PLACEMENTS,
  CASINO_STAFF_TALK_CLIP_NAME,
  CASINO_STATION_TARGETS,
  CASINO_TRANSIT_KIOSK,
  GRAND_CASINO_DOOR_TRIGGER,
  clampCasinoInteriorPosition,
  computeCasinoSeatStandUpPosition,
  computeCasinoSeatedBoardCameraTarget,
  detectNearestCasinoStation,
  evaluateCasinoInteriorTransitKioskDistanceM,
  evaluateGrandCasinoDoorProximity,
  evaluateGrandCasinoSidewalkElevation,
  getCasinoGameKindForSeat,
  getGrandCasinoObstacles,
  isWithinCasinoInteriorTransitKioskRange,
  resolveCasinoStaffWorkAnimation,
  resolveNearestCasinoPromptOrSeat,
} from './cerriaGrandCasinoRules';
import { resolveStaircaseAndElevationGuard2D } from './cerriaCharacterCollisionRules';

test('activates the outdoor entrance interaction triangle only outside warzone & indoor modes', () => {
  const nearLobby = evaluateGrandCasinoDoorProximity(
    GRAND_CASINO_DOOR_TRIGGER.x,
    GRAND_CASINO_DOOR_TRIGGER.z,
    'lobby',
    'none',
  );
  assert.equal(nearLobby.isNear, true);
  assert.equal(nearLobby.distanceM, 0);

  const nearWarzone = evaluateGrandCasinoDoorProximity(
    GRAND_CASINO_DOOR_TRIGGER.x,
    GRAND_CASINO_DOOR_TRIGGER.z,
    'warzone',
    'none',
  );
  assert.equal(nearWarzone.isNear, false);

  const alreadyInside = evaluateGrandCasinoDoorProximity(
    GRAND_CASINO_DOOR_TRIGGER.x,
    GRAND_CASINO_DOOR_TRIGGER.z,
    'lobby',
    'casino_interior',
  );
  assert.equal(alreadyInside.isNear, false);
});

test('elevates characters smoothly across the 4 red-carpeted Grand Casino entrance steps and blocks lateral cheek & topiary clipping', () => {
  const cz = GRAND_CASINO_DOOR_TRIGGER.z; // -70.60
  // Cobblestone valet apron at door trigger (-76.18) sits at +0.022m, sidewalk curb (-76.20) at +0.09m
  assert.equal(evaluateGrandCasinoSidewalkElevation(-76.18, cz), 0.022);
  assert.equal(evaluateGrandCasinoSidewalkElevation(-76.20, cz), 0.09);
  // 4 red-carpeted treads rise sequentially from +0.273m to +0.693m
  const step0Y = evaluateGrandCasinoSidewalkElevation(-76.5, cz);
  const step1Y = evaluateGrandCasinoSidewalkElevation(-77.0, cz);
  const step2Y = evaluateGrandCasinoSidewalkElevation(-77.45, cz);
  const step3Y = evaluateGrandCasinoSidewalkElevation(-78.0, cz);
  assert.ok(Math.abs(step0Y - 0.273) < 0.005);
  assert.ok(Math.abs(step1Y - 0.413) < 0.005);
  assert.ok(Math.abs(step2Y - 0.553) < 0.005);
  assert.ok(Math.abs(step3Y - 0.693) < 0.005);

  // Flanking potted ball topiaries are present in getGrandCasinoObstacles()
  const obstacles = getGrandCasinoObstacles();
  assert.ok(obstacles.some((o) => o.id === 'grand_casino_entrance_topiary_n'));
  assert.ok(obstacles.some((o) => o.id === 'grand_casino_entrance_topiary_s'));

  // Walking straight up the front of the stairs is unobstructed
  const frontStep = resolveStaircaseAndElevationGuard2D({
    prevX: -76.15,
    prevZ: cz,
    nextX: -76.45,
    nextZ: cz,
    vx: -1.5,
    vz: 0,
    radius: 0.38,
  });
  assert.equal(frontStep.clamped, false);
  assert.equal(frontStep.x, -76.45);

  // Walking sideways from the +0.09m sidewalk into the raised side cheek of the stairs is blocked
  const sideCheekAttempt = resolveStaircaseAndElevationGuard2D({
    prevX: -77.6,
    prevZ: -67.85,
    nextX: -77.6,
    nextZ: -68.45,
    vx: 0,
    vz: -1.5,
    radius: 0.38,
  });
  assert.equal(sideCheekAttempt.clamped, true);
  assert.equal(sideCheekAttempt.z, -67.85);
});

test('matches the 1:1 luxury single-story hall counts (20 slots, 3 blackjack tables, 32 seats)', () => {
  assert.equal(CASINO_ORIGIN_Y, 285.0);
  assert.equal(CASINO_SLOT_PLACEMENTS.length, 20);
  assert.equal(CASINO_BLACKJACK_TABLES.length, 3);
  assert.equal(CASINO_INTERIOR_SEAT_SPOTS.length, 32);
  assert.ok(CASINO_INTERIOR_COLLIDERS.length >= 38);
});

test('clamps interior walking coordinates inside the hall perimeter walls', () => {
  const clampedMin = clampCasinoInteriorPosition(-50, -50);
  assert.ok(clampedMin.x > CASINO_INTERIOR_BOUNDS.minX);
  assert.ok(clampedMin.z > CASINO_INTERIOR_BOUNDS.minZ);

  const clampedMax = clampCasinoInteriorPosition(50, 50);
  assert.ok(clampedMax.x < CASINO_INTERIOR_BOUNDS.maxX);
  assert.ok(clampedMax.z < CASINO_INTERIOR_BOUNDS.maxZ);
});

test('computes safe aisle stand-up positions away from slots and tables', () => {
  const slotSeat = CASINO_INTERIOR_SEAT_SPOTS[0];
  const standPos = computeCasinoSeatStandUpPosition(slotSeat);
  assert.ok(standPos.x > slotSeat.x);
  assert.ok(Math.abs(Math.hypot(standPos.x - slotSeat.x, standPos.z - slotSeat.z) - 0.66) < 0.01);
});

test('detects all 6 interactive casino station zones and arbitrates seats cleanly', () => {
  assert.equal(
    detectNearestCasinoStation(
      CASINO_STATION_TARGETS.exitDoor.x,
      CASINO_STATION_TARGETS.exitDoor.z,
    ).kind,
    'exit_door',
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_CASHIER_BOOTH.x,
      CASINO_STATION_TARGETS.cashierCage.interactZ,
    ).kind,
    'cashier_cage',
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_LUXURY_BAR.x,
      CASINO_STATION_TARGETS.luxuryBar.interactZ,
    ).kind,
    'luxury_bar',
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_TRANSIT_KIOSK.interactX,
      CASINO_TRANSIT_KIOSK.interactZ,
    ).kind,
    'transit_kiosk',
  );
  const transitWinner = resolveNearestCasinoPromptOrSeat(
    CASINO_TRANSIT_KIOSK.interactX,
    CASINO_TRANSIT_KIOSK.interactZ,
  );
  assert.equal(transitWinner.target, 'station');
  assert.equal(transitWinner.stationKind, 'transit_kiosk');

  const kioskCollider = CASINO_INTERIOR_COLLIDERS.find((c) => c.id === CASINO_TRANSIT_KIOSK.id);
  if (!kioskCollider) {
    throw new Error('Expected CASINO_INTERIOR_COLLIDERS to include casino_transit_kiosk');
  }
  for (const other of CASINO_INTERIOR_COLLIDERS) {
    if (other.id === CASINO_TRANSIT_KIOSK.id) continue;
    const overlapX: boolean = Math.abs(kioskCollider.x - other.x) < kioskCollider.hw + other.hw;
    const overlapZ: boolean = Math.abs(kioskCollider.z - other.z) < kioskCollider.hd + other.hd;
    assert.equal(
      overlapX && overlapZ,
      false,
      `casino_transit_kiosk must not overlap collider ${other.id}`,
    );
  }

  // Standing players only reach service stations; game stations are detected
  // in seated mode (includeGames = true), matching the sit-to-play design.
  assert.equal(
    detectNearestCasinoStation(
      CASINO_ROULETTE_TABLE.x,
      CASINO_ROULETTE_TABLE.z + 1.0,
    ).kind,
    null,
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_ROULETTE_TABLE.x,
      CASINO_ROULETTE_TABLE.z + 1.0,
      true,
    ).kind,
    'roulette_table',
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_BLACKJACK_TABLES[0].x,
      CASINO_BLACKJACK_TABLES[0].z - 0.9,
      true,
    ).kind,
    'blackjack_table',
  );

  assert.equal(
    detectNearestCasinoStation(
      CASINO_STATION_TARGETS.slotNorthBank.interactX,
      CASINO_STATION_TARGETS.slotNorthBank.interactZ,
      true,
    ).kind,
    'slot_machine',
  );

  const seatWinner = resolveNearestCasinoPromptOrSeat(
    CASINO_INTERIOR_SEAT_SPOTS[20].x,
    CASINO_INTERIOR_SEAT_SPOTS[20].z,
  );
  assert.equal(seatWinner.target, 'seat');
  assert.equal(seatWinner.seatSpot?.id, CASINO_INTERIOR_SEAT_SPOTS[20].id);

  // The roulette stool is the activation path for roulette: sitting there
  // resolves to the roulette game.
  const rouletteSeat = CASINO_INTERIOR_SEAT_SPOTS[29];
  assert.equal(rouletteSeat.chairKind, 'roulette_stool');
  const rouletteWinner = resolveNearestCasinoPromptOrSeat(rouletteSeat.x, rouletteSeat.z);
  assert.equal(rouletteWinner.target, 'seat');
  assert.equal(rouletteWinner.seatSpot?.id, rouletteSeat.id);
  assert.equal(getCasinoGameKindForSeat(rouletteSeat.chairKind), 'roulette_table');
});

test('buildGrandCasino3D constructs Beaux-Arts textured limestone, mansard slate, verdigris dome, and instanced foliage cleanly', async () => {
  const THREE = await import('three');
  const { buildGrandCasino3D } = await import('./cerriaGrandCasinoBuilder');
  const { updateCityWindowNightLighting } = await import('./cerriaNightLightingRules');
  const { bakeStaticGroupMeshes, createBlitzStrokeMesh, upgradeMeshToBlitzWorldMaterial } = await import('./cerriaShadersAndAssets');

  const origDocument = (globalThis as { document?: unknown }).document;
  const noop = () => {};
  const stubCtx = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: () => ({ width: 100 }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
        return noop;
      },
      set() {
        return true;
      },
    },
  );
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => stubCtx }),
  };

  try {
    const windUniforms = {
      uTime: { value: 0 },
      uWindPhase: { value: 0 },
      uWindDirection: { value: new THREE.Vector2(0.7071, 0.7071) },
      uWindStrength: { value: 0.3 },
      uWindGust: { value: 0.15 },
      uLightDirection: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
      uLightColor: { value: new THREE.Color('#fff4c8') },
      uShadowColor: { value: new THREE.Color('#3b6e52') },
    };
    const glassMat = new THREE.MeshBasicMaterial({ color: '#cceef5', transparent: true, opacity: 0.45 });
    const casino = buildGrandCasino3D({
      windUniforms,
      isSoftwareGl: false,
      sharedGlassMat: glassMat,
      tagFrostedGlassGeometry: (geo) => geo,
      upgradeMeshToBlitzWorldMaterial,
      createBlitzStrokeMesh,
      bakeStaticGroupMeshes,
      createLeafPetalShrubInstanced: (matrices, meshName) => {
        const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), matrices.length);
        inst.name = meshName;
        return inst;
      },
      createFlowerPetalClusterInstanced: (specs, meshName) => {
        const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), specs.length);
        inst.name = meshName;
        return inst;
      },
    });
    assert.equal(casino.group.name, 'NorthGrandCasinoDistrict3D');
    let bakedMeshes = 0;
    let shrubsCount = 0;
    casino.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh && o.name === 'GrandCasinoLeafPetalShrubsInstanced') {
        shrubsCount = o.count;
      } else if (o instanceof THREE.Mesh) {
        bakedMeshes++;
      }
    });
    assert.ok(bakedMeshes >= 5 && bakedMeshes <= 24, `Expected batched static Casino meshes, got ${bakedMeshes}`);
    assert.ok(shrubsCount >= 18, `Expected >= 18 topiary/garden shrub instances, got ${shrubsCount}`);

    // Verify Casino 3D windows stay cool sky-tinted in daytime (0 emissive) and stagger lit vs off at night
    const upperInst = casino.group.getObjectByName('GrandCasinoUpperWindowsInstanced') as InstanceType<typeof THREE.InstancedMesh> | undefined;
    assert.ok(upperInst, 'Expected GrandCasinoUpperWindowsInstanced batch');
    const emissiveAttr = upperInst.geometry.getAttribute('instanceEmissive') as InstanceType<typeof THREE.InstancedBufferAttribute> | undefined;
    assert.ok(emissiveAttr, 'Expected per-instance instanceEmissive attribute on Casino InstancedMesh');
    updateCityWindowNightLighting(casino.group, 0.02, 0);
    const upperMat = upperInst.material as InstanceType<typeof THREE.MeshStandardMaterial>;
    assert.equal(upperMat.emissiveIntensity, 0, 'Casino upper windows must have 0 emissive during daytime');
    const dayWinCol = new THREE.Color();
    upperInst.getColorAt(0, dayWinCol);
    assert.ok(dayWinCol.b > dayWinCol.r, 'Daytime Casino window tint should be cool blue-sky rather than warm yellow');
    for (let i = 0; i < upperInst.count; i++) {
      assert.equal(emissiveAttr.getX(i), 0, 'Daytime per-instance emissive R must be 0');
      assert.equal(emissiveAttr.getY(i), 0, 'Daytime per-instance emissive G must be 0');
    }

    updateCityWindowNightLighting(casino.group, 1.0, 2.0);
    const nightLitCols = new Set<string>();
    const tmpCol = new THREE.Color();
    let litEmissiveCount = 0;
    let offEmissiveCount = 0;
    for (let i = 0; i < upperInst.count; i++) {
      upperInst.getColorAt(i, tmpCol);
      nightLitCols.add(tmpCol.getHexString());
      if (emissiveAttr.getX(i) > 0.2) litEmissiveCount++;
      else if (emissiveAttr.getX(i) === 0 && emissiveAttr.getY(i) === 0 && emissiveAttr.getZ(i) === 0) {
        offEmissiveCount++;
      }
    }
    assert.ok(nightLitCols.size >= 2, 'Night Casino upper windows must display staggered lit vs dark rooms');
    assert.ok(litEmissiveCount >= 3, `Expected multiple self-illuminated Casino upper windows at night, got ${litEmissiveCount}`);
    assert.ok(offEmissiveCount >= 1, `Expected dark unlit Casino upper windows with 0 emissive, got ${offEmissiveCount}`);

    casino.dispose();
    glassMat.dispose();
  } finally {
    (globalThis as { document?: unknown }).document = origDocument;
  }
});

test('chandelier Lathe geometries preserve outward-facing normals so bowls and crystals never render black', async () => {
  const THREE = await import('three');
  const { createChandelierGeoPack } = await import('./cerriaGrandCasinoInteriorAssets');

  const pack = createChandelierGeoPack();
  const checkOutwardRadialNormals = (
    geo: InstanceType<typeof THREE.BufferGeometry>,
    label: string,
    minY = -Infinity,
    maxY = Infinity,
  ) => {
    const pos = geo.getAttribute('position');
    assert.ok(pos instanceof THREE.BufferAttribute, `${label} must use BufferAttribute positions`);
    const idx = geo.getIndex();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const n = new THREE.Vector3();
    const centroid = new THREE.Vector3();
    let outwardCount = 0;
    let inwardCount = 0;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      n.crossVectors(ab, ac);
      if (n.lengthSq() < 1e-10) continue;
      centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      if (centroid.y < minY || centroid.y > maxY) continue;
      const radialDot = centroid.x * n.x + centroid.z * n.z;
      if (radialDot > 1e-6) outwardCount++;
      else if (radialDot < -1e-6) inwardCount++;
    }
    assert.ok(
      outwardCount > 0 && outwardCount >= inwardCount,
      `${label} must have outward-facing triangle winding (outward=${outwardCount}, inward=${inwardCount})`,
    );
  };

  // Bottom outer shell of crystalBasinGeo, balusterStemGeo, pendeloqueGeo, and flameGeo must face outward
  checkOutwardRadialNormals(pack.crystalBasinGeo, 'crystalBasinGeo outer bowl', -0.28, -0.13);
  checkOutwardRadialNormals(pack.balusterStemGeo, 'balusterStemGeo');
  checkOutwardRadialNormals(pack.pendeloqueGeo, 'pendeloqueGeo');
  checkOutwardRadialNormals(pack.flameGeo, 'flameGeo');

  Object.values(pack).forEach((g) => g.dispose());
});

test('buildGrandCasinoInterior constructs single-atlas baked hall, evening skyDome, and 32 seat indicators cleanly', async () => {
  const THREE = await import('three');
  const { buildGrandCasinoInterior } = await import('./cerriaGrandCasinoInteriorBuilder');

  const origDocument = (globalThis as { document?: unknown }).document;
  const noop = () => {};
  const stubCtx = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: () => ({ width: 100 }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
        return noop;
      },
      set() {
        return true;
      },
    },
  );
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => stubCtx }),
  };

  try {
    const interior = buildGrandCasinoInterior({ isSoftwareGl: false });
    assert.equal(interior.root.name, 'GrandCasinoLuxuryInterior3D');
    assert.equal(interior.floorSpotIndicators.length, 32);

    const bakedOpaque = interior.root.getObjectByName('GrandCasinoStaticBakedGroup_BakedOpaque') as
      | InstanceType<typeof THREE.Mesh>
      | undefined;
    assert.ok(bakedOpaque, 'Expected baked static casino mesh GrandCasinoStaticBakedGroup_BakedOpaque');

    let meshCount = 0;
    let foundEveningSkyDome = false;
    interior.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshCount++;
        const mat = o.material;
        if (
          mat instanceof THREE.MeshBasicMaterial &&
          mat.side === THREE.BackSide &&
          mat.color.getHexString() === '181b26'
        ) {
          foundEveningSkyDome = true;
        }
      }
    });
    assert.ok(foundEveningSkyDome, 'Expected deep twilight slate skyDome (#181b26) behind cutaway walls');
    assert.ok(meshCount <= 28, `Expected batched casino interior draw calls, got ${meshCount} meshes`);

    interior.updateVisuals(1.25, 'cashier_cage', -6.5, -3.5);
    interior.dispose();
  } finally {
    (globalThis as { document?: unknown }).document = origDocument;
  }
});

test('keeps active Grand Casino transit kiosk modal open when measured in casino-interior coordinates', () => {
  const interactDist = evaluateCasinoInteriorTransitKioskDistanceM(
    CASINO_TRANSIT_KIOSK.interactX,
    CASINO_TRANSIT_KIOSK.interactZ,
  );
  assert.ok(interactDist <= 1.2);
  assert.equal(
    isWithinCasinoInteriorTransitKioskRange(
      CASINO_TRANSIT_KIOSK.interactX,
      CASINO_TRANSIT_KIOSK.interactZ,
    ),
    true,
  );
  assert.equal(isWithinCasinoInteriorTransitKioskRange(-9.5, 4.5), false);
});

test('computeCasinoSeatedBoardCameraTarget aims and zooms camera toward the 3D table or slot cabinet when seated and playing', () => {
  const bjSeat = CASINO_INTERIOR_SEAT_SPOTS.find((s) => s.chairKind === 'table_armchair');
  const rlSeat = CASINO_INTERIOR_SEAT_SPOTS.find((s) => s.chairKind === 'roulette_stool');
  const slSeat = CASINO_INTERIOR_SEAT_SPOTS.find((s) => s.chairKind === 'slot_stool');
  assert.ok(bjSeat && rlSeat && slSeat);

  const bjSeated = computeCasinoSeatedBoardCameraTarget(bjSeat, false);
  const bjPlaying = computeCasinoSeatedBoardCameraTarget(bjSeat, true);
  assert.ok(bjPlaying.camDist < bjSeated.camDist, 'Camera zooms closer to Blackjack table when modal opens');
  assert.ok(bjPlaying.camPitch > bjSeated.camPitch, 'Camera pitches down toward Blackjack board when playing');

  const rlSeated = computeCasinoSeatedBoardCameraTarget(rlSeat, false);
  const rlPlaying = computeCasinoSeatedBoardCameraTarget(rlSeat, true);
  assert.ok(rlPlaying.camDist < rlSeated.camDist, 'Camera zooms closer to Roulette wheel/board when modal opens');

  const slSeated = computeCasinoSeatedBoardCameraTarget(slSeat, false);
  const slPlaying = computeCasinoSeatedBoardCameraTarget(slSeat, true);
  assert.ok(slPlaying.camDist < slSeated.camDist, 'Camera zooms closer to Slot cabinet when modal opens');
});

test('resolveCasinoStaffWorkAnimation assigns non-idle working animations to every Grand Casino staff role', () => {
  assert.equal(CASINO_STAFF_NPC_PLACEMENTS.length, 6);
  for (const placement of CASINO_STAFF_NPC_PLACEMENTS) {
    const seenFallbacks = new Set<string>();
    const seenSocial = new Set<string>();
    for (let t = 0; t < 13; t += 0.5) {
      const plan = resolveCasinoStaffWorkAnimation(placement.role, t, 0);
      assert.notEqual(
        plan.fallbackCafeWorkAction,
        'idle',
        `${placement.id} (${placement.role}) must always have a non-idle working fallback at t=${t}`,
      );
      seenFallbacks.add(plan.fallbackCafeWorkAction);
      if (plan.socialClipName) seenSocial.add(plan.socialClipName);
    }
    if (placement.role === 'bartender') {
      assert.ok(seenFallbacks.has('coffee') && seenFallbacks.has('serve') && seenFallbacks.has('tray'));
    } else if (placement.role === 'cashier') {
      assert.ok(seenSocial.has(CASINO_STAFF_TALK_CLIP_NAME));
      assert.ok(seenFallbacks.has('serve') && seenFallbacks.has('coffee'));
    } else {
      assert.ok(seenSocial.has(CASINO_DEALER_WORK_CLIP_NAME));
      assert.ok(seenSocial.has(CASINO_STAFF_TALK_CLIP_NAME));
      assert.ok(seenFallbacks.has('serve'));
    }
  }
});


