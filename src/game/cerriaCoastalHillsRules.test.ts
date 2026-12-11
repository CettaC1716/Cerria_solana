import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COASTAL_HILL_CUT_INNER_M,
  COASTAL_HILL_CUT_OUTER_M,
  COASTAL_HILL_EVAL_SEGMENTS,
  COASTAL_HILL_FULL_LOOP_SPLINE_POINTS,
  COASTAL_HILL_HALF_CONTROL_POINTS,
  COASTAL_HILL_RIDGE_ELEV_Y,
  COASTAL_HILL_ROAD_HALF_WIDTH,
  COASTAL_HILL_WALKABLE_HALF_WIDTH,
  HILL_VILLA_PLATEAUS,
  NW_HILL_DIRT_TRAIL_POINTS,
  SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS,
  SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS,
  SW_HILL_DIRT_TRAIL_SEGMENTS,
  SW_HILL_DIRT_TRAIL_STEM_POINTS,
  SW_HILL_DIRT_TRAIL_VISUAL_HALF_WIDTH,
  SW_HILL_DIRT_TRAIL_WALKABLE_HALF_WIDTH,
  buildCoastalHillGlslSnippet,
  evaluateCoastalHillRoadSample,
  evaluateHillVillaDrivewayApronSdf,
  evaluateHillVillaPlateauSdf,
  evaluateSwHillDirtTrailApronSdf,
  evaluateSwHillDirtTrailSample,
  isPointInCoastalHillDrivewayGap,
} from './cerriaCoastalHillsRules';
import {
  evaluateBlitzGrassMask,
  evaluateOuterEmbankmentSdf,
  evaluateRoadNetworkSdf,
  getBaseProceduralGroundElevation,
  getTerrainElevation,
} from './cerriaPlanetCurvature';

test('Coastal switchbacks maintain gentle <= 9.8% grades, N/S mirror symmetry, and seawall clearance', () => {
  const half = COASTAL_HILL_HALF_CONTROL_POINTS;
  assert.equal(half[0].x, 96.0);
  assert.equal(half[0].az, 108.0);
  assert.equal(half[0].y, 0.0);
  assert.equal(half[half.length - 1].x, -126.5);
  assert.equal(half[half.length - 1].az, 0.0);
  assert.equal(half[half.length - 1].y, COASTAL_HILL_RIDGE_ELEV_Y);

  const spline = COASTAL_HILL_FULL_LOOP_SPLINE_POINTS;
  assert.ok(spline.length > 80);

  // Check every high-res spline segment has gentle <= 9.8% grade (well below 10.6%) and stays inside seawall (x < 101.5)
  let maxGradePct = 0;
  let maxRoadOuterX = -Infinity;
  for (let i = 0; i < spline.length - 1; i++) {
    const a = spline[i];
    const b = spline[i + 1];
    const ds = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(ds > 0.1, `Zero-length spline segment at ${i}`);
    const gradePct = (Math.abs(b.y - a.y) / ds) * 100;
    if (gradePct > maxGradePct) maxGradePct = gradePct;
    maxRoadOuterX = Math.max(maxRoadOuterX, a.x + COASTAL_HILL_ROAD_HALF_WIDTH);
  }
  assert.ok(
    maxGradePct <= 9.8,
    `Max switchback grade ${maxGradePct.toFixed(2)}% must stay gentle (<= 9.8%)`,
  );
  assert.ok(
    maxRoadOuterX < 101.5,
    `Switchback outer asphalt edge (${maxRoadOuterX.toFixed(2)}m) must stay west of 101.5m coastal seawall`,
  );

  // Check genuinely non-adjacent switchback passes (>= 24m apart along road arc length) maintain >= 11.5m 2D separation (cut outer margin = 5.95m < half sep)
  const evalSegs = COASTAL_HILL_EVAL_SEGMENTS;
  const arcS: number[] = [0];
  for (let i = 1; i < evalSegs.length; i++) {
    arcS.push(arcS[i - 1] + Math.hypot(evalSegs[i].x - evalSegs[i - 1].x, evalSegs[i].az - evalSegs[i - 1].az));
  }
  for (let i = 0; i < evalSegs.length - 1; i++) {
    for (let j = i + 1; j < evalSegs.length - 1; j++) {
      const midArcDist = Math.abs(0.5 * (arcS[j] + arcS[j + 1]) - 0.5 * (arcS[i] + arcS[i + 1]));
      if (midArcDist < 24.0) continue;
      const mx = 0.5 * (evalSegs[i].x + evalSegs[i + 1].x);
      const mz = 0.5 * (evalSegs[i].az + evalSegs[i + 1].az);
      const nx = 0.5 * (evalSegs[j].x + evalSegs[j + 1].x);
      const nz = 0.5 * (evalSegs[j].az + evalSegs[j + 1].az);
      const dist = Math.hypot(mx - nx, mz - nz);
      assert.ok(
        dist >= 14.5,
        `Switchback passes ${i} and ${j} too close (${dist.toFixed(2)}m)`,
      );
    }
  }
  // Ensure inner curve turn radii are wide enough (>= 6.5m) so inner curbs/rails never self-pinch
  let minTurnRadius = 1e9;
  for (let i = 1; i < COASTAL_HILL_FULL_LOOP_SPLINE_POINTS.length - 1; i++) {
    const a = COASTAL_HILL_FULL_LOOP_SPLINE_POINTS[i - 1];
    const b = COASTAL_HILL_FULL_LOOP_SPLINE_POINTS[i];
    const c = COASTAL_HILL_FULL_LOOP_SPLINE_POINTS[i + 1];
    const ax = b.x - a.x;
    const az = b.z - a.z;
    const bx = c.x - b.x;
    const bz = c.z - b.z;
    const area2 = Math.abs(ax * bz - az * bx);
    if (area2 > 1e-5) {
      const r =
        (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz)) /
        (2 * area2);
      if (r < minTurnRadius) minTurnRadius = r;
    }
  }
  assert.ok(
    minTurnRadius >= 6.5,
    `Minimum curve turn radius ${minTurnRadius.toFixed(2)}m must be >= 6.5m to avoid inner curb pinch`,
  );
  assert.ok(COASTAL_HILL_CUT_INNER_M >= 5.55);
  assert.ok(COASTAL_HILL_CUT_OUTER_M >= 7.15);

  // Exact N/S symmetry of road sampler & plateau SDF
  for (const [tx, tz] of [
    [96.0, 108.0],
    [76.0, 125.6],
    [52.0, 134.8],
    [-15.0, 144.5],
    [-126.5, 45.0],
    [-15.0, 130.0],
  ]) {
    const pos = evaluateCoastalHillRoadSample(tx, tz);
    const neg = evaluateCoastalHillRoadSample(tx, -tz);
    assert.ok(Math.abs(pos.distToCenterM - neg.distToCenterM) < 1e-6);
    assert.ok(Math.abs(pos.roadElevY - neg.roadElevY) < 1e-6);
    assert.ok(Math.abs(pos.cutAlpha - neg.cutAlpha) < 1e-6);
    assert.ok(
      Math.abs(evaluateHillVillaPlateauSdf(tx, tz) - evaluateHillVillaPlateauSdf(tx, -tz)) < 1e-6,
    );
  }

  // Early-out boundary (x = -110, az = 98) must have cutAlpha = 0 seamlessly
  assert.equal(evaluateCoastalHillRoadSample(-109.9, 97.9).cutAlpha, 0.0);
  assert.equal(evaluateCoastalHillRoadSample(-110.1, 98.0).cutAlpha, 0.0);
  assert.equal(evaluateCoastalHillRoadSample(96.0, 97.9).cutAlpha, 0.0);
  assert.equal(evaluateCoastalHillRoadSample(96.0, 98.1).cutAlpha, 0.0);
});

test('Hilltop Villa Plateaus (North, South, West) align flush with Ridge Highway and open wide driveway gaps', () => {
  assert.equal(HILL_VILLA_PLATEAUS.length, 3);
  for (const p of HILL_VILLA_PLATEAUS) {
    assert.equal(p.elevY, 8.5);
    const cx = 0.5 * (p.minX + p.maxX);
    const cz = 0.5 * (p.minZ + p.maxZ);
    assert.ok(
      evaluateHillVillaPlateauSdf(cx, cz) < -5.0,
      `Plateau ${p.id} center (${cx}, ${cz}) must be deep inside plateau SDF`,
    );
  }

  // Driveway aprons bridge Ridge Highway <-> Plateau cleanly without pinching
  assert.ok(evaluateHillVillaDrivewayApronSdf(-15.0, -141.0) < -1.5);
  assert.ok(evaluateHillVillaDrivewayApronSdf(-15.0, 141.0) < -1.5);
  assert.ok(evaluateHillVillaDrivewayApronSdf(-130.1, 0.0) < -1.5);

  // Inner edge driveway openings span the full [-54..+24] plateau frontage while outer cliff edge retains curbs/guardrails
  for (const px of [-52.8, -41.1, -35.1, -15.0, 6.7, 13.9, 20.9]) {
    assert.equal(isPointInCoastalHillDrivewayGap(px, -140.85), true);
    assert.equal(isPointInCoastalHillDrivewayGap(px, 140.85), true);
    assert.equal(isPointInCoastalHillDrivewayGap(px, -148.15), false);
    assert.equal(isPointInCoastalHillDrivewayGap(px, 148.15), false);
  }
  assert.equal(isPointInCoastalHillDrivewayGap(-130.15, 0.0), true);
  // Outer cliff sides stay guarded
  assert.equal(isPointInCoastalHillDrivewayGap(-122.85, 0.0), false);
  assert.equal(isPointInCoastalHillDrivewayGap(27.0, -141.2), false);
});

test('buildCoastalHillGlslSnippet synchronizes constants and spline array with TypeScript', () => {
  const glsl = buildCoastalHillGlslSnippet();
  assert.ok(glsl.includes(`COASTAL_HILL_PT_COUNT = ${COASTAL_HILL_EVAL_SEGMENTS.length}`));
  assert.ok(glsl.includes(`SW_DIRT_TRAIL_SEG_COUNT = ${SW_HILL_DIRT_TRAIL_SEGMENTS.length}`));
  assert.ok(glsl.includes('float evaluateHillVillaPlateauSdf(vec2 p)'));
  assert.ok(glsl.includes('float evaluateHillVillaDrivewayApronSdf(vec2 p)'));
  assert.ok(glsl.includes('float evaluateSwHillDirtTrailApronSdf(vec2 p)'));
  assert.ok(glsl.includes('vec3 evalSwHillDirtTrail(vec2 p)'));
  assert.ok(glsl.includes('vec3 evalCoastalHillRoad(vec2 p)'));
  assert.ok(glsl.includes(COASTAL_HILL_CUT_INNER_M.toFixed(2)));
  assert.ok(glsl.includes(COASTAL_HILL_CUT_OUTER_M.toFixed(2)));
  assert.ok(COASTAL_HILL_WALKABLE_HALF_WIDTH > COASTAL_HILL_ROAD_HALF_WIDTH);
  assert.ok(SW_HILL_DIRT_TRAIL_WALKABLE_HALF_WIDTH > SW_HILL_DIRT_TRAIL_VISUAL_HALF_WIDTH);
});

test('SW compacted dirt footpath is continuous, scooter-drivable, non-asphalt, and preserves 100% intact upper asphalt road', () => {
  const chains = [
    { name: 'stem', pts: SW_HILL_DIRT_TRAIL_STEM_POINTS },
    { name: 'leftBranch', pts: SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS },
    { name: 'rightBranch', pts: SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS },
  ];

  for (const chain of chains) {
    let prevElev: number | null = null;
    for (let i = 0; i < chain.pts.length - 1; i++) {
      const a = chain.pts[i];
      const b = chain.pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const grade = Math.abs(b.y - a.y) / Math.max(1e-3, segLen);
      assert.ok(
        grade <= 0.38,
        `${chain.name}[${i}] grade ${(grade * 100).toFixed(1)}% must stay gentle for scooters`,
      );
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const emb = evaluateOuterEmbankmentSdf(x, z);
        assert.ok(
          emb < -1.2,
          `${chain.name} point (${x.toFixed(2)}, ${z.toFixed(2)}) must stay walkable for scooters (emb=${emb.toFixed(2)})`,
        );
        const elev = getTerrainElevation(x, z);
        if (prevElev !== null) {
          assert.ok(
            Math.abs(elev - prevElev) < 0.45,
            `${chain.name} elevation step too steep near (${x.toFixed(2)}, ${z.toFixed(2)}): ${prevElev.toFixed(2)} -> ${elev.toFixed(2)}`,
          );
        }
        prevElev = elev;
        // Outside the upper asphalt road ribbon, the dirt trail must NOT register as asphalt road and must suppress grass
        const roadSample = evaluateCoastalHillRoadSample(x, z);
        if (roadSample.distToCenterM > COASTAL_HILL_ROAD_HALF_WIDTH + 0.5) {
          assert.ok(
            evaluateRoadNetworkSdf(x, z) > 0.0,
            `Dirt footpath at (${x.toFixed(2)}, ${z.toFixed(2)}) must be dirt, NOT asphalt road`,
          );
          assert.equal(
            evaluateBlitzGrassMask(x, z),
            0.0,
            `Dirt footpath center at (${x.toFixed(2)}, ${z.toFixed(2)}) must suppress grass`,
          );
        }
      }
    }
  }

  // Starts flat at the SW hillside notch mouth (y=0.0m) without protruding across the lower grass lawn,
  // and arrives flush at y=8.50m at both upper road entries
  const start = SW_HILL_DIRT_TRAIL_STEM_POINTS[0];
  assert.equal(getTerrainElevation(start.x, start.z), 0.0);
  const leftEnd = SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS[SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS.length - 1];
  const rightEnd = SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS[SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS.length - 1];
  assert.equal(getTerrainElevation(leftEnd.x, leftEnd.z), COASTAL_HILL_RIDGE_ELEV_Y);
  assert.equal(getTerrainElevation(rightEnd.x, rightEnd.z), COASTAL_HILL_RIDGE_ELEV_Y);
  assert.ok(evaluateSwHillDirtTrailApronSdf(leftEnd.x, leftEnd.z) < 0.0);
  assert.ok(evaluateSwHillDirtTrailApronSdf(rightEnd.x, rightEnd.z) < 0.0);

  // Former protruding SW J-hook over the lower flower lawn must now preserve lush green grass
  for (const [gx, gz] of [
    [-68.2, 101.2],
    [-68.1, 103.0],
    [-68.8, 104.6],
  ] as const) {
    assert.ok(
      evaluateSwHillDirtTrailSample(gx, gz).distToCenterM > SW_HILL_DIRT_TRAIL_VISUAL_HALF_WIDTH + 0.8,
      `Lower SW flower lawn (${gx}, ${gz}) must stay clear of the trimmed dirt footpath`,
    );
    assert.ok(
      evaluateBlitzGrassMask(gx, gz) > 0.85,
      `Lower SW flower lawn (${gx}, ${gz}) must preserve lush green grass`,
    );
  }

  // Upper SW Scenic Ridge asphalt road centerline & shoulders must remain 100% undamaged at exact +8.50m
  for (const w of COASTAL_HILL_FULL_LOOP_SPLINE_POINTS) {
    if (w.x <= -50 && w.z >= 80) {
      const groundY = getBaseProceduralGroundElevation(w.x, w.z);
      assert.ok(
        Math.abs(groundY - COASTAL_HILL_RIDGE_ELEV_Y) < 1e-4,
        `Upper SW asphalt road at (${w.x.toFixed(2)}, ${w.z.toFixed(2)}) must stay intact at 8.50m, got ${groundY.toFixed(4)}`,
      );
    }
  }

  // Lower SW asphalt road bend near (-60, 108) must remain completely flat at 0.0m
  for (const [lx, lz] of [
    [-60.0, 108.0],
    [-64.5, 106.5],
    [-60.0, 100.0],
  ] as const) {
    assert.equal(getTerrainElevation(lx, lz), 0.0, `Lower SW road (${lx}, ${lz}) must remain flat 0.0m`);
  }

  // Inner city-facing curbs/guardrails open cleanly at both dirt trail junctions, while outer cliff guardrails stay intact
  assert.equal(isPointInCoastalHillDrivewayGap(-61.8, 140.4), true);
  assert.equal(isPointInCoastalHillDrivewayGap(-61.8, 147.6), false);
  assert.equal(isPointInCoastalHillDrivewayGap(-120.6, 104.7), true);
  assert.equal(isPointInCoastalHillDrivewayGap(-127.9, 104.7), false);

  // Early-out outside SW/NW regions returns far distance with zero cutAlpha
  const far = evaluateSwHillDirtTrailSample(0.0, 0.0);
  assert.equal(far.cutAlpha, 0.0);
  assert.ok(far.distToCenterM > 100.0);
});

test('NW Casino compacted dirt footpath climbs gently without damaging lower or upper asphalt roads', () => {
  let prevElev: number | null = null;
  for (let i = 0; i < NW_HILL_DIRT_TRAIL_POINTS.length - 1; i++) {
    const a = NW_HILL_DIRT_TRAIL_POINTS[i];
    const b = NW_HILL_DIRT_TRAIL_POINTS[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const grade = Math.abs(b.y - a.y) / Math.max(1e-3, segLen);
    assert.ok(
      grade <= 0.31,
      `NW trail segment ${i} grade ${(grade * 100).toFixed(1)}% must remain gentle (<= 31%) for scooters`,
    );
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const emb = evaluateOuterEmbankmentSdf(x, z);
      assert.ok(
        emb < -1.2,
        `NW trail point (${x.toFixed(2)}, ${z.toFixed(2)}) must stay walkable for scooters (emb=${emb.toFixed(2)})`,
      );
      const elev = getTerrainElevation(x, z);
      if (prevElev !== null) {
        assert.ok(
          Math.abs(elev - prevElev) < 0.45,
          `NW trail elevation step too steep near (${x.toFixed(2)}, ${z.toFixed(2)}): ${prevElev.toFixed(2)} -> ${elev.toFixed(2)}`,
        );
      }
      prevElev = elev;
      const roadSample = evaluateCoastalHillRoadSample(x, z);
      if (roadSample.distToCenterM > COASTAL_HILL_ROAD_HALF_WIDTH + 0.5) {
        assert.ok(
          evaluateRoadNetworkSdf(x, z) > 0.0,
          `NW dirt footpath at (${x.toFixed(2)}, ${z.toFixed(2)}) must be dirt, NOT asphalt road`,
        );
        assert.equal(
          evaluateBlitzGrassMask(x, z),
          0.0,
          `NW dirt footpath center at (${x.toFixed(2)}, ${z.toFixed(2)}) must suppress grass`,
        );
      }
    }
  }

  // Starts flat at the NW cliff toe (y=0.0m) without protruding into the lower green grass meadow,
  // and arrives flush at y=8.50m at upper North Ridge road
  const start = NW_HILL_DIRT_TRAIL_POINTS[0];
  const end = NW_HILL_DIRT_TRAIL_POINTS[NW_HILL_DIRT_TRAIL_POINTS.length - 1];
  assert.equal(getTerrainElevation(start.x, start.z), 0.0);
  assert.equal(getTerrainElevation(end.x, end.z), COASTAL_HILL_RIDGE_ELEV_Y);
  assert.ok(evaluateSwHillDirtTrailApronSdf(end.x, end.z) < 0.0);

  // Former protruding dirt tongue over the lower NW flower lawn must now preserve lush green grass
  for (const [gx, gz] of [
    [-68.5, -108.5],
    [-67.5, -111.0],
    [-66.5, -112.0],
  ] as const) {
    assert.ok(
      evaluateSwHillDirtTrailSample(gx, gz).distToCenterM > SW_HILL_DIRT_TRAIL_VISUAL_HALF_WIDTH + 0.8,
      `Lower NW flower lawn (${gx}, ${gz}) must stay clear of the trimmed dirt footpath`,
    );
    assert.ok(
      evaluateBlitzGrassMask(gx, gz) > 0.85,
      `Lower NW flower lawn (${gx}, ${gz}) must preserve lush green grass`,
    );
  }

  // Lower NW asphalt road along z = -108 (edge z = -111.9) and bend (-60, -108) must stay 100% flat at 0.0m
  for (const [lx, lz] of [
    [-64.5, -108.0],
    [-60.0, -108.0],
    [-60.0, -111.9],
    [-54.0, -111.9],
    [-48.0, -111.9],
    [-45.0, -111.9],
    [-40.0, -108.0],
  ] as const) {
    assert.equal(
      getTerrainElevation(lx, lz),
      0.0,
      `Lower NW asphalt road (${lx}, ${lz}) must remain 100% flat 0.0m`,
    );
  }

  // Upper North Ridge asphalt road must stay 100% undamaged at exact +8.50m
  for (const w of COASTAL_HILL_FULL_LOOP_SPLINE_POINTS) {
    if (w.x <= -25 && w.x >= -85 && w.z <= -135) {
      const groundY = getBaseProceduralGroundElevation(w.x, w.z);
      assert.ok(
        Math.abs(groundY - COASTAL_HILL_RIDGE_ELEV_Y) < 1e-4,
        `Upper North Ridge asphalt road at (${w.x.toFixed(2)}, ${w.z.toFixed(2)}) must stay intact at 8.50m, got ${groundY.toFixed(4)}`,
      );
    }
  }

  // Inner city-facing curb/guardrail opens cleanly at (-45.0, -140.8), while outer cliff guardrail stays intact
  assert.equal(isPointInCoastalHillDrivewayGap(-45.0, -140.8), true);
  assert.equal(isPointInCoastalHillDrivewayGap(-45.0, -148.15), false);
});
