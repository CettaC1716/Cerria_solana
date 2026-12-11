/**
 * San Francisco–Style Coastal Switchback & Scenic Ridge Highway Rules
 *
 * Shared 1:1 pure-TypeScript geometric specification for:
 * 1. Extending the North/South perimeter rear roads (|z| = 108.0) east from x = +60 to x = +96.
 * 2. Two North/South mirrored serpentine coastal switchbacks carving smoothly ("kelok membelah bukit")
 *    from the NE & SE coastal ends (y = 0.0m) up to +8.50m atop the outer hills (gentle <= 9.5% grade).
 * 3. Seamless full-perimeter Twin Peaks Scenic Ridge Loop connecting North Switchback -> North Ridge ->
 *    West Twin-Peaks Crest (x = -126.5 behind Grand Casino & West Plaza) -> South Ridge -> South Switchback.
 * 4. Three spacious, completely flat (+8.50m) scenic grassy Hilltop Villa Plateaus accessible right off
 *    the Ridge Highway on North, South, and West crests via clean open driveway gaps.
 */

export const COASTAL_HILL_ROAD_HALF_WIDTH = 3.65;
export const COASTAL_HILL_RIDGE_ELEV_Y = 8.5;
export const COASTAL_HILL_CUT_INNER_M = 5.55;
export const COASTAL_HILL_CUT_OUTER_M = 7.15;
export const COASTAL_HILL_CUT_MARGIN_M = COASTAL_HILL_CUT_OUTER_M - COASTAL_HILL_ROAD_HALF_WIDTH;
export const COASTAL_HILL_WALKABLE_HALF_WIDTH = 4.15;

export const SW_HILL_DIRT_TRAIL_VISUAL_HALF_WIDTH = 2.05;
export const SW_HILL_DIRT_TRAIL_WALKABLE_HALF_WIDTH = 2.75;
export const SW_HILL_DIRT_TRAIL_CUT_INNER_M = 2.65;
export const SW_HILL_DIRT_TRAIL_CUT_OUTER_M = 5.85;

export interface SwDirtTrailPoint {
  x: number;
  z: number;
  y: number;
}

/**
 * Y-shaped compacted dirt footpath ("jalan setapak tanah", non-asphalt) climbing
 * the South-West outer hill embankment starting cleanly at the hillside notch mouth
 * (-72.2, 106.5) without protruding across the lower green flower meadow, climbing
 * smoothly to a plateau Y-junction branching into two inner-shoulder junctions
 * along the +8.50m SW Scenic Ridge asphalt road (leaving the asphalt 100% intact).
 */
export const SW_HILL_DIRT_TRAIL_STEM_POINTS: readonly SwDirtTrailPoint[] = [
  { x: -72.2, z: 106.5, y: 0.0 },
  { x: -74.0, z: 107.2, y: 0.65 },
  { x: -78.2, z: 108.6, y: 2.22 },
  { x: -84.5, z: 110.8, y: 4.55 },
  { x: -90.2, z: 114.8, y: 6.98 },
  { x: -94.5, z: 120.5, y: 9.45 },
];

export const SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS: readonly SwDirtTrailPoint[] = [
  { x: -94.5, z: 120.5, y: 9.45 },
  { x: -86.0, z: 125.0, y: 9.35 },
  { x: -77.0, z: 130.5, y: 8.95 },
  { x: -67.2, z: 136.8, y: 8.5 },
  { x: -61.8, z: 140.4, y: 8.5 },
];

export const SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS: readonly SwDirtTrailPoint[] = [
  { x: -94.5, z: 120.5, y: 9.45 },
  { x: -102.5, z: 116.8, y: 9.35 },
  { x: -110.0, z: 112.5, y: 8.95 },
  { x: -116.2, z: 108.0, y: 8.5 },
  { x: -120.6, z: 104.7, y: 8.5 },
];

/**
 * Gentle-grade compacted dirt footpath ("jalan setapak tanah", non-asphalt) climbing
 * the North-West cliff beside Grand Casino starting cleanly at the cliff toe (-65.2, -115.2)
 * without protruding into the lower green flower meadow, traversing diagonally east along
 * the cliff wall (<= 29% grade), then turning north onto the +8.50m North Villa Plateau
 * to meet the inner edge of North Ridge Road.
 */
export const NW_HILL_DIRT_TRAIL_POINTS: readonly SwDirtTrailPoint[] = [
  { x: -65.2, z: -115.2, y: 0.0 },
  { x: -61.0, z: -116.8, y: 1.25 },
  { x: -54.8, z: -118.0, y: 3.05 },
  { x: -48.8, z: -118.8, y: 4.8 },
  { x: -45.2, z: -120.6, y: 5.95 },
  { x: -45.0, z: -125.6, y: 7.4 },
  { x: -45.0, z: -129.6, y: 8.5 },
  { x: -45.0, z: -135.2, y: 8.5 },
  { x: -45.0, z: -140.8, y: 8.5 },
];

export interface SwDirtTrailSegment {
  a: SwDirtTrailPoint;
  b: SwDirtTrailPoint;
}

export const SW_HILL_DIRT_TRAIL_SEGMENTS: readonly SwDirtTrailSegment[] = (() => {
  const segs: SwDirtTrailSegment[] = [];
  for (const chain of [
    SW_HILL_DIRT_TRAIL_STEM_POINTS,
    SW_HILL_DIRT_TRAIL_LEFT_BRANCH_POINTS,
    SW_HILL_DIRT_TRAIL_RIGHT_BRANCH_POINTS,
    NW_HILL_DIRT_TRAIL_POINTS,
  ]) {
    for (let i = 0; i < chain.length - 1; i++) {
      segs.push({ a: chain[i], b: chain[i + 1] });
    }
  }
  return segs;
})();

export interface CoastalHillWaypoint {
  x: number;
  az: number;
  y: number;
}

/**
 * Half-loop spline control waypoints in (x, |z|, y) starting at the East Coastal entrance
 * off |z| = 108.0 (x = +96.0) and reaching the West Twin-Peaks symmetry axis at z = 0.
 * Mirrored seamlessly across North (z <= 0) and South (z >= 0).
 */
export const COASTAL_HILL_HALF_CONTROL_POINTS: readonly CoastalHillWaypoint[] = [
  { x: 96.0, az: 108.0, y: 0.0 },
  { x: 96.8, az: 111.2, y: 0.45 },
  { x: 94.8, az: 115.9, y: 0.90 },
  { x: 90.04, az: 117.92, y: 1.35 },
  { x: 50.0, az: 117.92, y: 3.30 },
  { x: 42.55, az: 125.37, y: 4.50 },
  { x: 50.0, az: 132.82, y: 5.70 },
  { x: 82.0, az: 132.82, y: 6.95 },
  { x: 89.45, az: 140.27, y: 7.75 },
  { x: 82.0, az: 147.72, y: 8.25 },
  { x: 42.0, az: 147.72, y: 8.5 },
  { x: 24.0, az: 144.5, y: 8.5 },
  { x: -4.0, az: 144.5, y: 8.5 },
  { x: -32.0, az: 144.5, y: 8.5 },
  { x: -56.0, az: 144.5, y: 8.5 },
  { x: -85.0, az: 140.2, y: 8.5 },
  { x: -115.0, az: 127.8, y: 8.5 },
  { x: -126.5, az: 90.0, y: 8.5 },
  { x: -126.5, az: 54.0, y: 8.5 },
  { x: -126.5, az: 0.0, y: 8.5 },
];

const SUMMIT_CTRL_IDX = 10; // { x: 42.0, az: 147.72, y: 8.5 }

export interface HillVillaPlateauSpec {
  id: 'north_villa' | 'south_villa' | 'west_villa';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  elevY: number;
  cornerRadius: number;
}

/**
 * Broad, completely flat (+8.50m) scenic grassy hilltop plateaus directly flush with
 * the Ridge Highway so future lakeside/ocean-view hillside Villas sit level without clipping.
 */
export const HILL_VILLA_PLATEAUS: readonly HillVillaPlateauSpec[] = [
  {
    id: 'north_villa',
    minX: -54.0,
    maxX: 24.0,
    minZ: -140.8,
    maxZ: -119.5,
    elevY: COASTAL_HILL_RIDGE_ELEV_Y,
    cornerRadius: 2.8,
  },
  {
    id: 'south_villa',
    minX: -54.0,
    maxX: 24.0,
    minZ: 119.5,
    maxZ: 140.8,
    elevY: COASTAL_HILL_RIDGE_ELEV_Y,
    cornerRadius: 2.8,
  },
  {
    id: 'west_villa',
    minX: -149.5,
    maxX: -130.2,
    minZ: -54.0,
    maxZ: 54.0,
    elevY: COASTAL_HILL_RIDGE_ELEV_Y,
    cornerRadius: 3.0,
  },
];

export const COASTAL_HILL_DRIVEWAY_SPANS = {
  northSouthXMin: -54.0,
  northSouthXMax: 24.0,
  westZMin: -48.0,
  westZMax: 48.0,
} as const;

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function centripetalCatmullRom2D(
  p0: { x: number; az: number },
  p1: { x: number; az: number },
  p2: { x: number; az: number },
  p3: { x: number; az: number },
  t: number,
): { x: number; az: number } {
  const alpha = 0.5;
  const distPow = (a: { x: number; az: number }, b: { x: number; az: number }) =>
    Math.max(1e-4, Math.pow(Math.hypot(b.x - a.x, b.az - a.az), alpha));
  const t0 = 0.0;
  const t1 = t0 + distPow(p0, p1);
  const t2 = t1 + distPow(p1, p2);
  const t3 = t2 + distPow(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const lerpPt = (
    a: { x: number; az: number },
    b: { x: number; az: number },
    ta: number,
    tb: number,
  ) => {
    const w = (u - ta) / Math.max(1e-5, tb - ta);
    return { x: a.x + (b.x - a.x) * w, az: a.az + (b.az - a.az) * w };
  };
  const a1 = lerpPt(p0, p1, t0, t1);
  const a2 = lerpPt(p1, p2, t1, t2);
  const a3 = lerpPt(p2, p3, t2, t3);
  const b1 = lerpPt(a1, a2, t0, t2);
  const b2 = lerpPt(a2, a3, t1, t3);
  return lerpPt(b1, b2, t1, t2);
}

/**
 * Generates exact circular-arc + straight switchback legs (`R >= 6.75m`, pass separation `14.90m`)
 * smoothly transitioning into centripetal Catmull-Rom along the West Twin-Peaks Ridge Loop,
 * with arc-length-parameterized C1 elevation (<= 5.5% grade).
 */
function buildSampledHalfSwitchbackPolyline(
  curvedSubdiv: number,
  flatSubdiv: number,
  entryArcSteps = 11,
  hairpinArcSteps = 16,
  lineSubdiv = 6,
): Array<CoastalHillWaypoint & { segIdx: number }> {
  const raw: Array<{ x: number; az: number; segIdx: number }> = [];

  const pushArc = (
    cx: number,
    cz: number,
    r: number,
    a0Deg: number,
    a1Deg: number,
    nSteps: number,
    segIdx: number,
    skipFirst = false,
  ) => {
    const startIdx = skipFirst ? 1 : 0;
    for (let i = startIdx; i <= nSteps; i++) {
      const a = ((a0Deg + (a1Deg - a0Deg) * (i / nSteps)) * Math.PI) / 180.0;
      raw.push({ x: cx + Math.cos(a) * r, az: cz + Math.sin(a) * r, segIdx });
    }
  };
  const pushLine = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    nSteps: number,
    segIdx: number,
  ) => {
    for (let i = 1; i <= nSteps; i++) {
      const t = i / nSteps;
      raw.push({ x: x0 + (x1 - x0) * t, az: z0 + (z1 - z0) * t, segIdx });
    }
  };

  // 1) Entrance curve from (96.0, 108.0) -> (90.04, 117.92) around R = 6.75m
  pushArc(90.04, 111.169, 6.75, -28.0, 90.0, entryArcSteps, 0, false);
  raw[0].x = 96.0;
  raw[0].az = 108.0;

  // 2) Pass 1 West: (90.04, 117.92) -> (50.0, 117.92)
  pushLine(90.04, 117.919, 50.0, 117.919, Math.max(4, lineSubdiv + 1), 1);

  // 3) Hairpin 1 West U-bend (constant R = 7.45m, 14.90m pass separation): (50.0, 117.92) -> (50.0, 132.82)
  pushArc(50.0, 125.369, 7.45, -90.0, -270.0, hairpinArcSteps, 2, true);

  // 4) Pass 2 East: (50.0, 132.82) -> (82.0, 132.82)
  pushLine(50.0, 132.819, 82.0, 132.819, lineSubdiv, 3);

  // 5) Hairpin 2 East U-bend (constant R = 7.45m, 14.90m pass separation): (82.0, 132.82) -> (82.0, 147.72)
  pushArc(82.0, 140.269, 7.45, -90.0, 90.0, hairpinArcSteps, 4, true);

  // 6) Pass 3 West Summit Approach: (82.0, 147.72) -> (42.0, 147.72)
  pushLine(82.0, 147.719, 42.0, 147.719, lineSubdiv, 5);

  // 7) Flat Ridge Loop from (42.0, 147.72) -> North/South Villa Ridge -> West Crest (-126.5, 0.0)
  const ridgePts = COASTAL_HILL_HALF_CONTROL_POINTS;
  for (let i = SUMMIT_CTRL_IDX; i < ridgePts.length - 1; i++) {
    const p0 = i === SUMMIT_CTRL_IDX ? { x: 52.0, az: 147.72 } : ridgePts[i - 1];
    const p1 = ridgePts[i];
    const p2 = ridgePts[i + 1];
    const p3 =
      i + 2 < ridgePts.length
        ? ridgePts[i + 2]
        : { x: ridgePts[ridgePts.length - 2].x, az: -ridgePts[ridgePts.length - 2].az };
    // Only indices 12 (-4.. -32 along az=144.5) and 18 (54..0 along x=-126.5) have collinear p0..p3
    const isStraightFlatSpan = i === 12 || i === 18;
    const steps = isStraightFlatSpan ? flatSubdiv : curvedSubdiv;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const pt = centripetalCatmullRom2D(p0, p1, p2, p3, t);
      raw.push({ x: pt.x, az: pt.az, segIdx: i });
    }
  }
  const last = ridgePts[ridgePts.length - 1];
  raw[raw.length - 1] = { x: last.x, az: 0.0, segIdx: ridgePts.length - 1 };

  let sTotal = 0;
  const cumS: number[] = [0];
  let summitS = 0;
  for (let i = 1; i < raw.length; i++) {
    sTotal += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].az - raw[i - 1].az);
    cumS.push(sTotal);
    if (raw[i].segIdx >= SUMMIT_CTRL_IDX && summitS === 0) {
      summitS = sTotal;
    }
  }

  // Smooth C1 ramp-in/ramp-out over arc length [0..summitS] so max slope never spikes at bends
  const easeLen = 7.0;
  const coreSlope = COASTAL_HILL_RIDGE_ELEV_Y / Math.max(1e-3, summitS - easeLen);
  const evalElevByArc = (s: number): number => {
    if (s <= 0) return 0.0;
    if (s >= summitS) return COASTAL_HILL_RIDGE_ELEV_Y;
    if (s < easeLen) return (0.5 * coreSlope * s * s) / easeLen;
    if (s > summitS - easeLen) {
      const u = summitS - s;
      return COASTAL_HILL_RIDGE_ELEV_Y - (0.5 * coreSlope * u * u) / easeLen;
    }
    return coreSlope * (s - 0.5 * easeLen);
  };

  return raw.map((p, idx) => ({
    x: p.x,
    az: p.az,
    y: Math.max(0.0, Math.min(COASTAL_HILL_RIDGE_ELEV_Y, evalElevByArc(cumS[idx]))),
    segIdx: p.segIdx,
  }));
}

const EVAL_SOUTH_HALF_POLYLINE = buildSampledHalfSwitchbackPolyline(12, 4, 16, 24, 6);
const HIGH_RES_SOUTH_HALF_POLYLINE = buildSampledHalfSwitchbackPolyline(32, 10, 32, 48, 12);

/**
 * Compact piecewise path representing the half-loop cleanly in both TypeScript
 * physics and the GLSL terrain shader (decimated directly from the sampled polyline
 * so elevation matches 1:1 across every curve and ramp).
 */
export const COASTAL_HILL_EVAL_SEGMENTS: readonly CoastalHillWaypoint[] = (() => {
  const out: CoastalHillWaypoint[] = [];
  for (let i = 0; i < EVAL_SOUTH_HALF_POLYLINE.length; i++) {
    const p = EVAL_SOUTH_HALF_POLYLINE[i];
    const isLast = i === EVAL_SOUTH_HALF_POLYLINE.length - 1;
    // Keep full spline resolution (stride 1) around the sweeping NW/SW ridge turns (segIdx 13..17)
    // and stride 2 on switchbacks & straight ridge spans so evalCoastalHillRoad tracks the 3D road ribbon tightly
    const stride = p.segIdx >= 13 && p.segIdx <= 17 ? 1 : 2;
    if (
      isLast ||
      i === 0 ||
      i % stride === 0 ||
      (p.segIdx === SUMMIT_CTRL_IDX && EVAL_SOUTH_HALF_POLYLINE[i - 1]?.segIdx < SUMMIT_CTRL_IDX)
    ) {
      out.push({ x: p.x, az: p.az, y: p.y });
    }
  }
  return out;
})();

export interface CoastalHillSplineVertex {
  x: number;
  y: number;
  z: number;
  isSlopeOrCliff: boolean;
}

/**
 * High-resolution 3D mesh curve points spanning the complete unbroken South -> West Crest -> North
 * scenic mountain highway loop for razor-sharp visual road geometry, curbs, & guardrails.
 */
export const COASTAL_HILL_FULL_LOOP_SPLINE_POINTS: readonly CoastalHillSplineVertex[] = (() => {
  const southHalf = HIGH_RES_SOUTH_HALF_POLYLINE;
  const full: CoastalHillSplineVertex[] = [];
  // South coastal entrance (96, +108) -> South switchback -> South crest -> West center (-126.5, 0)
  for (let i = 0; i < southHalf.length; i++) {
    const p = southHalf[i];
    full.push({
      x: p.x,
      y: p.y,
      z: p.az,
      isSlopeOrCliff: p.y > 0.35 || p.az > 113.0 || p.x < -115.0,
    });
  }
  // West center -> North crest -> North switchback -> North coastal entrance (96, -108)
  for (let i = southHalf.length - 2; i >= 0; i--) {
    const p = southHalf[i];
    full.push({
      x: p.x,
      y: p.y,
      z: -p.az,
      isSlopeOrCliff: p.y > 0.35 || p.az > 113.0 || p.x < -115.0,
    });
  }
  return full;
})();

function sdRoundedBox2(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  r: number,
): number {
  const dx = Math.abs(px - cx) - hx + r;
  const dz = Math.abs(pz - cz) - hz + r;
  return (
    Math.hypot(Math.max(dx, 0.0), Math.max(dz, 0.0)) +
    Math.min(Math.max(dx, dz), 0.0) -
    r
  );
}

/**
 * Signed distance (< 0 inside) to any of the 3 flat (+8.50m) scenic Hilltop Villa Plateaus.
 * Uses N/S symmetry via `|worldZ|` internally for North/South Villa Plateaus.
 */
export function evaluateHillVillaPlateauSdf(worldX: number, worldZ: number): number {
  const az = Math.abs(worldZ);
  // Mirrored North/South Overlook Villa Plateau: x in [-54..+24], |z| in [119.5..140.8]
  const nsPlateau = sdRoundedBox2(worldX, az, -15.0, 130.15, 39.0, 10.65, 2.8);
  // West Twin-Peaks Overlook Villa Plateau behind West Plaza: x in [-149.5..-130.2], z in [-54..+54]
  const westPlateau = sdRoundedBox2(worldX, az, -139.85, 0.0, 9.65, 54.0, 3.0);
  return Math.min(nsPlateau, westPlateau);
}

/**
 * Signed distance (< 0 inside) to the 3 wide driveway aprons bridging the Ridge Highway
 * to the North, South, and West Hilltop Villa Plateaus so walkability never pinches at curbs.
 */
export function evaluateHillVillaDrivewayApronSdf(worldX: number, worldZ: number): number {
  const az = Math.abs(worldZ);
  // N/S driveway bridge across |z| in [138.5..145.5], x in [-54.0..+24.0] (full plateau frontage)
  const nsDriveway = sdRoundedBox2(worldX, az, -15.0, 142.0, 39.0, 3.5, 1.5);
  // West driveway bridge across x in [-132.5..-125.5], z in [-48.0..+48.0] (full lodge & scooter entry opening)
  const westDriveway = sdRoundedBox2(worldX, az, -129.0, 0.0, 3.5, 48.0, 1.5);
  return Math.min(nsDriveway, westDriveway);
}

/**
 * Returns true if a curb/guardrail edge point `(edgeX, edgeZ)` lies inside one of the open
 * driveway/footpath gaps connecting the Ridge Highway directly onto the flat Villa Plateaus.
 */
export function isPointInCoastalHillDrivewayGap(edgeX: number, edgeZ: number): boolean {
  const az = Math.abs(edgeZ);
  // North/South Villa Driveway: full city-facing plateau edge (|z| ~ 140.85, x in [-54, +24]) vs outer rim (148.15)
  if (
    az >= 139.0 &&
    az <= 143.0 &&
    edgeX >= COASTAL_HILL_DRIVEWAY_SPANS.northSouthXMin &&
    edgeX <= COASTAL_HILL_DRIVEWAY_SPANS.northSouthXMax
  ) {
    return true;
  }
  // West Villa Driveway: on West-facing edge (x ~ -130.15, z in [-48, +48]) vs East overlook rim (-122.85)
  if (
    edgeX <= -128.5 &&
    edgeX >= -132.0 &&
    edgeZ >= COASTAL_HILL_DRIVEWAY_SPANS.westZMin &&
    edgeZ <= COASTAL_HILL_DRIVEWAY_SPANS.westZMax
  ) {
    return true;
  }
  // SW Compacted Dirt Footpath Left Branch inner (city-facing) entry around (-61.8, 140.4)
  if (edgeZ >= 138.0 && edgeZ <= 142.2 && edgeX >= -65.8 && edgeX <= -58.2) {
    return true;
  }
  // SW Compacted Dirt Footpath Right Branch inner (city-facing) entry around (-120.6, 104.7)
  if (edgeX >= -122.6 && edgeX <= -118.2 && edgeZ >= 100.8 && edgeZ <= 108.4) {
    return true;
  }
  // NW Casino Compacted Dirt Footpath inner (city-facing) entry around (-45.0, -140.8)
  if (edgeZ >= -142.2 && edgeZ <= -138.0 && edgeX >= -48.8 && edgeX <= -41.2) {
    return true;
  }
  return false;
}

/**
 * Trims the razor-sharp knife-edge terrain fins between parallel East Coastal Switchback lanes
 * (Upper/Middle median around |z|=140.27 and Middle/Lower median around |z|=125.37) down to
 * clean, gently graded, flat-topped grassy terraces bridging the adjacent switchback lanes.
 * Mirrored seamlessly across North (z < 0) and South (z > 0), matching GLSL 1:1.
 */
export function applyCoastalSwitchbackMedianTrim(
  worldX: number,
  worldZ: number,
  rawElevY: number,
): number {
  const az = Math.abs(worldZ);
  if (worldX < 22.0 || worldX > 104.0 || az < 110.0 || az > 153.5) {
    return rawElevY;
  }

  // 1) Cap the inner switchback basin smoothly from 11.6m down to Ridge Highway height (8.50m)
  const shelfX =
    smoothstep01((worldX - 24.0) / 10.0) * (1.0 - smoothstep01((worldX - 96.0) / 8.0));
  const shelfZ =
    smoothstep01((az - 110.5) / 5.0) * (1.0 - smoothstep01((az - 147.2) / 5.5));
  const shelfMask = shelfX * shelfZ;
  let elev = rawElevY + (Math.min(rawElevY, COASTAL_HILL_RIDGE_ELEV_Y) - rawElevY) * shelfMask;

  // Exact arc-length-parameterized switchback lane elevations along X
  const txLow = Math.max(0.0, Math.min(1.0, (worldX - 50.0) / 38.0));
  const yLow = 2.52 + (0.62 - 2.52) * txLow;
  const txMid = Math.max(0.0, Math.min(1.0, (worldX - 50.0) / 32.0));
  const yMid = 3.70 + (5.30 - 3.70) * txMid;
  const txUp = Math.max(0.0, Math.min(1.0, (worldX - 42.0) / 40.0));
  const yUp = 8.40 + (6.47 - 8.40) * txUp;

  // 2) Trim Upper-to-Middle median fin (|z| in [132.82 .. 147.72]) flatly between yMid and yUp
  const tMU = smoothstep01((az - 133.2) / (147.2 - 133.2));
  const capMU = yMid + (yUp - yMid) * tMU;
  const maskMU =
    smoothstep01((worldX - 34.0) / 10.0) *
    (1.0 - smoothstep01((worldX - 83.0) / 8.5)) *
    smoothstep01((az - 129.5) / 4.5) *
    (1.0 - smoothstep01((az - 146.5) / 4.5));
  elev = elev + (Math.min(elev, capMU) - elev) * maskMU;

  // 3) Trim Middle-to-Lower median fin (|z| in [117.92 .. 132.82]) flatly between yLow and yMid
  const tLM = smoothstep01((az - 118.4) / (132.4 - 118.4));
  const capLM = yLow + (yMid - yLow) * tLM;
  const maskLM =
    smoothstep01((worldX - 38.0) / 10.0) *
    (1.0 - smoothstep01((worldX - 91.5) / 8.0)) *
    smoothstep01((az - 112.5) / 5.0) *
    (1.0 - smoothstep01((az - 132.0) / 4.5));
  elev = elev + (Math.min(elev, capLM) - elev) * maskLM;

  return elev;
}

export interface SwHillDirtTrailSample {
  distToCenterM: number;
  trailElevY: number;
  cutAlpha: number;
  walkableSdf: number;
}

/**
 * Signed distance (< 0 inside) to the inner-side shoulder aprons where the SW & NW dirt footpaths
 * meet the +8.50m Scenic Ridge asphalt road. Keeps the terrain transition flush right up to
 * the inner asphalt edge without ever crossing beneath the outer cliff guardrail or raising the asphalt.
 */
export function evaluateSwHillDirtTrailApronSdf(worldX: number, worldZ: number): number {
  const inSwBox = worldX <= -55.0 && worldX >= -128.0 && worldZ >= 97.0 && worldZ <= 147.0;
  const inNwBox = worldX <= -36.0 && worldX >= -76.0 && worldZ <= -100.0 && worldZ >= -147.0;
  if (!inSwBox && !inNwBox) {
    return 999.0;
  }
  if (inNwBox) {
    return Math.hypot(worldX - -45.0, worldZ - -139.6) - 3.4;
  }
  const leftApron = Math.hypot(worldX - -62.4, worldZ - 139.2) - 3.4;
  const rightApron = Math.hypot(worldX - -119.4, worldZ - 105.6) - 3.4;
  return Math.min(leftApron, rightApron);
}

/**
 * Evaluates closest distance, smoothly interpolated elevation, cut-and-fill blend alpha,
 * and scooter-walkable SDF along both the SW Y-shaped and NW Casino compacted dirt footpaths.
 * Matches GLSL `evalSwHillDirtTrail(vec2 p)` 1:1.
 */
export function evaluateSwHillDirtTrailSample(
  worldX: number,
  worldZ: number,
): SwHillDirtTrailSample {
  const inSwBox = worldX <= -55.0 && worldX >= -128.0 && worldZ >= 97.0 && worldZ <= 147.0;
  const inNwBox = worldX <= -36.0 && worldX >= -76.0 && worldZ <= -100.0 && worldZ >= -147.0;
  if (!inSwBox && !inNwBox) {
    return {
      distToCenterM: 999.0,
      trailElevY: 0.0,
      cutAlpha: 0.0,
      walkableSdf: 999.0 - SW_HILL_DIRT_TRAIL_WALKABLE_HALF_WIDTH,
    };
  }
  let minDistSq = 1e9;
  let bestY = 0.0;
  for (let i = 0; i < SW_HILL_DIRT_TRAIL_SEGMENTS.length; i++) {
    const { a, b } = SW_HILL_DIRT_TRAIL_SEGMENTS[i];
    const pax = worldX - a.x;
    const paz = worldZ - a.z;
    const bax = b.x - a.x;
    const baz = b.z - a.z;
    const denom = bax * bax + baz * baz + 1e-6;
    const h = Math.max(0.0, Math.min(1.0, (pax * bax + paz * baz) / denom));
    const dx = pax - bax * h;
    const dz = paz - baz * h;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) {
      minDistSq = dSq;
      bestY = a.y + (b.y - a.y) * h;
    }
  }
  const dist = Math.sqrt(minDistSq);
  // Protect the flat lower NW asphalt road (z = -108 ± 3.9, x >= -65.2) from any cut-and-fill lift
  const nwLowerRoadGuard =
    worldZ < 0.0
      ? 1.0 -
        smoothstep01((worldX - -67.2) / 2.0) * smoothstep01((worldZ - -114.6) / 2.2)
      : 1.0;
  const cutAlpha =
    (1.0 -
      smoothstep01(
        (dist - SW_HILL_DIRT_TRAIL_CUT_INNER_M) /
          (SW_HILL_DIRT_TRAIL_CUT_OUTER_M - SW_HILL_DIRT_TRAIL_CUT_INNER_M),
      )) *
    nwLowerRoadGuard;
  return {
    distToCenterM: dist,
    trailElevY: bestY,
    cutAlpha,
    walkableSdf: dist - SW_HILL_DIRT_TRAIL_WALKABLE_HALF_WIDTH,
  };
}

export interface CoastalHillRoadSample {
  distToCenterM: number;
  roadSdfM: number;
  roadElevY: number;
  cutAlpha: number;
}

/**
 * Evaluates closest distance & smoothly interpolated elevation along the mirrored
 * San Francisco coastal switchback & ridge highway.
 * Matches GLSL `evalCoastalHillRoad(vec2 p)` 1:1.
 */
export function evaluateCoastalHillRoadSample(
  worldX: number,
  worldZ: number,
): CoastalHillRoadSample {
  const az = Math.abs(worldZ);
  if (worldX > -110.0 && az < 98.0) {
    return {
      distToCenterM: 999.0,
      roadSdfM: 999.0 - COASTAL_HILL_ROAD_HALF_WIDTH,
      roadElevY: 0.0,
      cutAlpha: 0.0,
    };
  }
  const segs = COASTAL_HILL_EVAL_SEGMENTS;
  let minDistSq = 1e9;
  let bestY = 0.0;

  for (let i = 0; i < segs.length - 1; i++) {
    const a = segs[i];
    const b = segs[i + 1];
    const pax = worldX - a.x;
    const paz = az - a.az;
    const bax = b.x - a.x;
    const baz = b.az - a.az;
    const denom = bax * bax + baz * baz + 1e-6;
    const h = Math.max(0.0, Math.min(1.0, (pax * bax + paz * baz) / denom));
    const dx = pax - bax * h;
    const dz = paz - baz * h;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) {
      minDistSq = dSq;
      bestY = a.y + (b.y - a.y) * h;
    }
  }

  const dist = Math.sqrt(minDistSq);
  const roadSdf = dist - COASTAL_HILL_ROAD_HALF_WIDTH;
  const seawallFade = 1.0 - smoothstep01((worldX - 99.6) / 2.2);
  // Keep Pass 1 West (az = 117.92, x in [40..91.5]) cut-and-fill shoulder from lifting the flat Rear Collector Road
  // (|z| = 108 ± 3.9, x in [35..91.5]), without affecting the West Twin-Peaks Ridge at x = -126.5
  const rearFlatRoadGuard =
    1.0 -
    smoothstep01((worldX - 35.0) / 5.0) *
      (1.0 - smoothstep01((worldX - 91.5) / 2.5)) *
      (1.0 - smoothstep01((az - 113.3) / 1.0));
  const cutAlpha =
    (1.0 -
      smoothstep01(
        (dist - COASTAL_HILL_CUT_INNER_M) /
          (COASTAL_HILL_CUT_OUTER_M - COASTAL_HILL_CUT_INNER_M),
      )) *
    seawallFade *
    rearFlatRoadGuard;
  return {
    distToCenterM: dist,
    roadSdfM: roadSdf,
    roadElevY: bestY,
    cutAlpha,
  };
}

/**
 * Emits exact GLSL arrays and helper functions matching `evaluateCoastalHillRoadSample`,
 * `evaluateHillVillaPlateauSdf`, and `evaluateHillVillaDrivewayApronSdf` 1:1 for the GPU shaders.
 */
export function buildCoastalHillGlslSnippet(): string {
  const segs = COASTAL_HILL_EVAL_SEGMENTS;
  const vec3Entries = segs
    .map((p) => `vec3(${p.x.toFixed(4)}, ${p.az.toFixed(4)}, ${p.y.toFixed(4)})`)
    .join(',\n      ');

  const trailSegs = SW_HILL_DIRT_TRAIL_SEGMENTS;
  const trailAEntries = trailSegs
    .map((s) => `vec3(${s.a.x.toFixed(4)}, ${s.a.z.toFixed(4)}, ${s.a.y.toFixed(4)})`)
    .join(',\n      ');
  const trailBEntries = trailSegs
    .map((s) => `vec3(${s.b.x.toFixed(4)}, ${s.b.z.toFixed(4)}, ${s.b.y.toFixed(4)})`)
    .join(',\n      ');

  return /* glsl */ `
  const int COASTAL_HILL_PT_COUNT = ${segs.length};
  const vec3 COASTAL_HILL_PTS[${segs.length}] = vec3[${segs.length}](
      ${vec3Entries}
  );

  const int SW_DIRT_TRAIL_SEG_COUNT = ${trailSegs.length};
  const vec3 SW_DIRT_TRAIL_A[${trailSegs.length}] = vec3[${trailSegs.length}](
      ${trailAEntries}
  );
  const vec3 SW_DIRT_TRAIL_B[${trailSegs.length}] = vec3[${trailSegs.length}](
      ${trailBEntries}
  );

  float evaluateHillVillaPlateauSdf(vec2 p) {
    vec2 q = vec2(p.x, abs(p.y));
    float nsPlateau = sdRoundedBox2D(q, vec2(-15.0, 130.15), vec2(39.0, 10.65), 2.8);
    float westPlateau = sdRoundedBox2D(q, vec2(-139.85, 0.0), vec2(9.65, 54.0), 3.0);
    return min(nsPlateau, westPlateau);
  }

  float evaluateHillVillaDrivewayApronSdf(vec2 p) {
    vec2 q = vec2(p.x, abs(p.y));
    float nsDriveway = sdRoundedBox2D(q, vec2(-15.0, 142.0), vec2(39.0, 3.5), 1.5);
    float westDriveway = sdRoundedBox2D(q, vec2(-129.0, 0.0), vec2(3.5, 48.0), 1.5);
    return min(nsDriveway, westDriveway);
  }

  float evaluateSwHillDirtTrailApronSdf(vec2 p) {
    bool inSwBox = p.x <= -55.0 && p.x >= -128.0 && p.y >= 97.0 && p.y <= 147.0;
    bool inNwBox = p.x <= -36.0 && p.x >= -76.0 && p.y <= -100.0 && p.y >= -147.0;
    if (!inSwBox && !inNwBox) {
      return 999.0;
    }
    if (inNwBox) {
      return length(p - vec2(-45.0, -139.6)) - 3.4;
    }
    float leftApron = length(p - vec2(-62.4, 139.2)) - 3.4;
    float rightApron = length(p - vec2(-119.4, 105.6)) - 3.4;
    return min(leftApron, rightApron);
  }

  // Returns vec3(distToCenterM, trailElevY, cutAlpha) matching TS evaluateSwHillDirtTrailSample 1:1
  vec3 evalSwHillDirtTrail(vec2 p) {
    bool inSwBox = p.x <= -55.0 && p.x >= -128.0 && p.y >= 97.0 && p.y <= 147.0;
    bool inNwBox = p.x <= -36.0 && p.x >= -76.0 && p.y <= -100.0 && p.y >= -147.0;
    if (!inSwBox && !inNwBox) {
      return vec3(999.0, 0.0, 0.0);
    }
    float minDistSq = 1e9;
    float bestY = 0.0;
    for (int i = 0; i < SW_DIRT_TRAIL_SEG_COUNT; i++) {
      vec3 a = SW_DIRT_TRAIL_A[i];
      vec3 b = SW_DIRT_TRAIL_B[i];
      vec2 pa = p - a.xy;
      vec2 ba = b.xy - a.xy;
      float h = clamp(dot(pa, ba) / (dot(ba, ba) + 1e-6), 0.0, 1.0);
      vec2 d = pa - ba * h;
      float dSq = dot(d, d);
      if (dSq < minDistSq) {
        minDistSq = dSq;
        bestY = mix(a.z, b.z, h);
      }
    }
    float dist = sqrt(minDistSq);
    float nwLowerRoadGuard = p.y < 0.0
      ? (1.0 - smoothstep(-67.2, -65.2, p.x) * smoothstep(-114.6, -112.4, p.y))
      : 1.0;
    float cutAlpha = (1.0 - smoothstep(${SW_HILL_DIRT_TRAIL_CUT_INNER_M.toFixed(2)}, ${SW_HILL_DIRT_TRAIL_CUT_OUTER_M.toFixed(2)}, dist)) * nwLowerRoadGuard;
    return vec3(dist, bestY, cutAlpha);
  }

  // Returns vec3(distToCenterM, roadElevY, cutAlpha) matching TS evaluateCoastalHillRoadSample 1:1
  vec3 evalCoastalHillRoad(vec2 p) {
    float az = abs(p.y);
    if (p.x > -110.0 && az < 98.0) {
      return vec3(999.0, 0.0, 0.0);
    }
    float minDistSq = 1e9;
    float bestY = 0.0;
    for (int i = 0; i < COASTAL_HILL_PT_COUNT - 1; i++) {
      vec3 a = COASTAL_HILL_PTS[i];
      vec3 b = COASTAL_HILL_PTS[i + 1];
      vec2 pa = vec2(p.x, az) - a.xy;
      vec2 ba = b.xy - a.xy;
      float h = clamp(dot(pa, ba) / (dot(ba, ba) + 1e-6), 0.0, 1.0);
      vec2 d = pa - ba * h;
      float dSq = dot(d, d);
      if (dSq < minDistSq) {
        minDistSq = dSq;
        bestY = mix(a.z, b.z, h);
      }
    }
    float dist = sqrt(minDistSq);
    float seawallFade = 1.0 - smoothstep(99.6, 101.8, p.x);
    float rearFlatRoadGuard = 1.0 - smoothstep(35.0, 40.0, p.x) * (1.0 - smoothstep(91.5, 94.0, p.x)) * (1.0 - smoothstep(113.3, 114.3, az));
    float cutAlpha = (1.0 - smoothstep(${COASTAL_HILL_CUT_INNER_M.toFixed(2)}, ${COASTAL_HILL_CUT_OUTER_M.toFixed(2)}, dist)) * seawallFade * rearFlatRoadGuard;
    return vec3(dist, bestY, cutAlpha);
  }

  // Matches TS applyCoastalSwitchbackMedianTrim 1:1 — trims sharp knife-edge fins between switchback lanes
  float applyCoastalSwitchbackMedianTrim(vec2 p, float rawElevY) {
    float az = abs(p.y);
    if (p.x < 22.0 || p.x > 104.0 || az < 110.0 || az > 153.5) {
      return rawElevY;
    }
    float shelfX = smoothstep(24.0, 34.0, p.x) * (1.0 - smoothstep(96.0, 104.0, p.x));
    float shelfZ = smoothstep(110.5, 115.5, az) * (1.0 - smoothstep(147.2, 152.7, az));
    float shelfMask = shelfX * shelfZ;
    float elev = mix(rawElevY, min(rawElevY, ${COASTAL_HILL_RIDGE_ELEV_Y.toFixed(2)}), shelfMask);

    float txLow = clamp((p.x - 50.0) / 38.0, 0.0, 1.0);
    float yLow = mix(2.52, 0.62, txLow);
    float txMid = clamp((p.x - 50.0) / 32.0, 0.0, 1.0);
    float yMid = mix(3.70, 5.30, txMid);
    float txUp = clamp((p.x - 42.0) / 40.0, 0.0, 1.0);
    float yUp = mix(8.40, 6.47, txUp);

    float tMU = smoothstep(133.2, 147.2, az);
    float capMU = mix(yMid, yUp, tMU);
    float maskMU =
      smoothstep(34.0, 44.0, p.x) *
      (1.0 - smoothstep(83.0, 91.5, p.x)) *
      smoothstep(129.5, 134.0, az) *
      (1.0 - smoothstep(146.5, 151.0, az));
    elev = mix(elev, min(elev, capMU), maskMU);

    float tLM = smoothstep(118.4, 132.4, az);
    float capLM = mix(yLow, yMid, tLM);
    float maskLM =
      smoothstep(38.0, 48.0, p.x) *
      (1.0 - smoothstep(91.5, 99.5, p.x)) *
      smoothstep(112.5, 117.5, az) *
      (1.0 - smoothstep(132.0, 136.5, az));
    elev = mix(elev, min(elev, capLM), maskLM);

    return elev;
  }
`;
}
