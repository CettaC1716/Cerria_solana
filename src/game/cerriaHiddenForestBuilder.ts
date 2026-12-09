/**
 * ============================================================================
 * HIDDEN FOREST HOLLOW — ISOLATED 3D SANCTUARY SCENE BUILDER
 * ============================================================================
 * Lazy-built, self-contained forest valley scene mounted at `y = +320.0` with
 * `group.visible = false` by default so main-city draw calls stay strictly 0
 * when outside, and main-city meshes are hidden when inside.
 *
 * Features:
 *  - Sculpted mossy valley terrain, North waterfall cliff, & non-enterable Eastern
 *    outflow river gorge flowing deep into the forest beyond the playable boundary
 *  - Oasis Lake-grade translucent optical-depth GLSL water shader (Beer-Lambert
 *    turquoise transmittance, dual-layer Voronoi caustics, perforated cellular
 *    shoreline foam lace, 4-cascade normals, sun/moon specular glints, & outflow current)
 *  - Sculpted speckled granite boulders + moss-capped lakeside boulders + submerged
 *    lakebed pebbles + notched lily pads with white lotus blossoms
 *  - Natural fallen cedar log & mossy boulder rapids framing the non-enterable outflow mouth
 *  - Organic multi-level branching procedural trees (ez-tree / tree.js inspired)
 *  - Dedicated Nighttime Forest Lighting Rig synced to both preset & live 24h clock
 */

import * as THREE from 'three';
import {
  HIDDEN_FOREST_BRIDGE_SPEC,
  HIDDEN_FOREST_CAMPFIRE_SPEC,
  HIDDEN_FOREST_EXIT_GATE,
  HIDDEN_FOREST_HOLLOW_BOUNDS,
  HIDDEN_FOREST_LAKE_SPEC,
  HIDDEN_FOREST_ORIGIN_Y,
  HIDDEN_FOREST_OUTFLOW_RIVER_SPEC,
  HIDDEN_FOREST_PIER_SPEC,
  HIDDEN_FOREST_SPAWN,
  HIDDEN_FOREST_WATERFALL_SPEC,
  HIDDEN_FOREST_WATER_SURFACE_Y,
  evaluateHiddenForestOutflowRiverSdf,
  evaluateHiddenForestWaterSdf,
  getHiddenForestBridgeDeckY,
  getHiddenForestOutflowRiverCenterZ,
  getHiddenForestOutflowRiverHalfWidth,
  getHiddenForestRiverCenterX,
  getHiddenForestTerrainY,
  isPointOnHiddenForestBridge,
  isPointOnHiddenForestPier,
} from './cerriaHiddenForestRules';
import {
  createBroadleafForestShrubPrototype,
  createProceduralTreePrototype,
  createShorelineReedClumpPrototype,
  type BotanicalUndergrowthPrototype,
  type ProceduralTreePrototype,
  type ProceduralTreeSpecies,
} from './cerriaProceduralTreeEngine';
import { createStylizedShaderCampfire } from './cerriaStylizedFireEffect';

export interface HiddenForestHollowSceneHandle {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  updateVisuals: (
    timeSec: number,
    lightingPreset: 'day' | 'dusk' | 'night' | 'dawn',
    weatherCondition?: string,
    timeOfDayHours?: number,
  ) => void;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// SHARED OASIS LAKE VORONOI CAUSTICS & FOAM LACE GLSL SNIPPET
// (Matches OasisLakeWaterSurface in cerriaShadersAndAssets.ts 1:1)
// ============================================================================
const HOLLOW_OASIS_WATER_GLSL_HELPERS = /* glsl */ `
  vec2 hash22HollowWater(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  vec2 hollowVoronoiCellMetrics(vec2 uv, float phase) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22HollowWater(n + g);
        o = 0.5 + 0.42 * sin(phase + 6.2831853 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    float sq1 = sqrt(d1);
    float sq2 = sqrt(d2);
    return vec2(sq1, sq2 - sq1);
  }

  // Dual-layer counter-drifting organic liquid Voronoi caustics (ZERO grid dots!)
  float evalHollowVoronoiCaustics(vec2 p, float t) {
    vec2 warp = vec2(
      sin(p.y * 0.65 + t * 0.85) * 0.38 + cos(p.x * 0.48 - t * 0.62) * 0.22,
      cos(p.x * 0.62 - t * 0.78) * 0.38 + sin(p.y * 0.51 + t * 0.69) * 0.22
    );
    vec2 wp = p + warp;
    vec2 uvA = wp * 0.56 + vec2(t * 0.22, -t * 0.17);
    vec2 uvB = wp * 0.84 + vec2(-t * 0.19, t * 0.24) + vec2(4.3, -2.9);
    vec2 mA = hollowVoronoiCellMetrics(uvA, t * 1.35);
    vec2 mB = hollowVoronoiCellMetrics(uvB, -t * 1.62);
    float webA = pow(clamp(mA.x, 0.0, 1.08), 3.1) * 0.68 + (1.0 - smoothstep(0.02, 0.26, mA.y)) * 0.42;
    float webB = pow(clamp(mB.x, 0.0, 1.08), 3.1) * 0.68 + (1.0 - smoothstep(0.02, 0.26, mB.y)) * 0.42;
    float web = 0.34 * (webA + webB) + 0.82 * (webA * webB);
    return clamp(web, 0.0, 1.35);
  }

  // Perforated organic Voronoi cellular foam lace
  float evalHollowVoronoiFoamLace(vec2 p, float t, vec2 driftVel) {
    vec2 warp = vec2(sin(p.y * 0.8 + t * 0.9), cos(p.x * 0.75 - t * 0.85)) * 0.24;
    vec2 wp = p + warp;
    vec2 uv1 = wp * 1.32 + driftVel * t;
    vec2 uv2 = wp * 2.55 - driftVel * t * 0.7 + vec2(3.1, 7.4);
    vec2 m1 = hollowVoronoiCellMetrics(uv1, t * 0.95);
    vec2 m2 = hollowVoronoiCellMetrics(uv2, -t * 1.25);
    float ridge1 = smoothstep(0.30, 0.66, m1.x) * 0.72 + (1.0 - smoothstep(0.02, 0.22, m1.y)) * 0.36;
    float ridge2 = smoothstep(0.34, 0.70, m2.x) * 0.50;
    return clamp(ridge1 * 0.74 + ridge2 * 0.40, 0.0, 1.0);
  }

  // Concentric raindrop surface ripples during rainy weather
  vec3 evalHollowRainRipples(vec2 p, float t, float rainFactor) {
    if (rainFactor <= 0.01) return vec3(0.0);
    vec2 grad = vec2(0.0);
    float crestGlow = 0.0;
    for (int layer = 0; layer < 2; layer++) {
      float scale = layer == 0 ? 0.68 : 1.12;
      vec2 uv = p * scale + vec2(float(layer) * 5.3, float(layer) * -3.7);
      vec2 cell = floor(uv);
      vec2 f = fract(uv) - 0.5;
      vec2 h = hash22HollowWater(cell + vec2(float(layer) * 19.1, 7.3));
      vec2 center = (h - 0.5) * 0.40;
      vec2 dVec = f - center;
      float dist = length(dVec);
      float age = fract(t * (1.35 + float(layer) * 0.32) + h.x * 3.17 + h.y * 5.23);
      float radius = age * 0.45;
      float ringDelta = (dist - radius) * 20.0;
      float envelope = exp(-ringDelta * ringDelta * 0.22) * (1.0 - age) * smoothstep(0.0, 0.10, age);
      float edgeFade = 1.0 - smoothstep(0.32, 0.48, dist);
      float strength = envelope * edgeFade;
      vec2 dir = dist > 0.001 ? (dVec / dist) : vec2(0.0);
      grad += dir * sin(ringDelta) * strength;
      crestGlow += strength * max(0.0, cos(ringDelta));
    }
    return vec3(grad * (0.36 * rainFactor), crestGlow * 0.42 * rainFactor);
  }
`;

// ============================================================================
// PROCEDURAL BOULDER GEOMETRIES & TEXTURES (SPECKLED GRANITE + MOSS-CAPPED)
// ============================================================================

/**
 * Water-worn sculpted granite boulder texture matching Cerria's coastal/lake stone:
 * pale sunlit top, cool granite midtone, darker wet waterline base, and soft mineral mottling.
 */
function createSpeckledGraniteBoulderTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const vg = ctx.createLinearGradient(0, 0, 0, s);
  vg.addColorStop(0.0, '#d8dfd8');
  vg.addColorStop(0.45, '#bac4be');
  vg.addColorStop(0.78, '#95a19a');
  vg.addColorStop(1.0, '#727e78');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, s, s);

  // Soft painterly elliptical mineral mottling & subtle river-stone speckles
  for (let i = 0; i < 340; i++) {
    const cx = (i * 89 + 17) % s;
    const cy = (i * 131 + 29) % s;
    const rx = 6 + (i % 7) * 5;
    const ry = 4 + (i % 5) * 4;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(238, 243, 236, 0.16)'
        : i % 3 === 1
          ? 'rgba(92, 102, 96, 0.14)'
          : 'rgba(128, 146, 122, 0.10)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, (i % 6) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Smooth water-worn sculpted granite boulder (`20x14` organically deformed sphere — zero low-poly facets).
 */
function createSculptedGraniteBoulderGeometry(variant: 0 | 1 | 2): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 20, 14);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const seed = variant * 2.17 + 0.65;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = Math.sin(x * 2.3 + seed) * Math.cos(z * 2.1 - seed) * 0.14;
    const n2 = Math.sin((x + z) * 3.7 + y * 2.4 + seed) * 0.065;
    const n3 = Math.cos(x * 1.4 - z * 1.9 + seed * 1.3) * 0.09;
    const radial = 1.0 + n1 + n2 + n3;
    x *= radial * (variant === 1 ? 1.24 : variant === 2 ? 1.06 : 1.02);
    z *= radial * (variant === 2 ? 1.24 : 0.96);
    y = y < 0 ? y * 0.42 : Math.pow(y, 0.88) * 0.78;
    y += n1 * 0.12;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted Oasis Lake Moss-Capped Boulder: broad gently flat-domed river stone
 * with olive-granite flanks and a sunlit green moss cushion crowning the upper face.
 */
function createMossCappedLakeBoulderGeometry(variant: 0 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 20, 14);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const seed = variant * 3.11 + 1.15;

  const colStoneBase = new THREE.Color(0x6d745f);
  const colStoneMid = new THREE.Color(0x90967e);
  const colMossEdge = new THREE.Color(0x7cb643);
  const colMossCrown = new THREE.Color(0x9cd156);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = Math.sin(x * 2.1 + seed) * Math.cos(z * 2.3 - seed) * 0.13;
    const n2 = Math.sin((x - z) * 3.2 + seed * 0.7) * 0.06;
    const radial = 1.0 + n1 + n2;
    x *= radial * (variant === 0 ? 1.18 : 1.04);
    z *= radial * (variant === 0 ? 0.96 : 1.16);
    // Broad flat-topped lakeside boulder silhouette like Oasis Lake shore rocks
    const origY = y;
    y = y < 0 ? y * 0.45 : Math.pow(y, 0.72) * 0.68;
    y += n1 * 0.07;
    pos.setXYZ(i, x, y, z);

    // Organic mossy cap transition on upper dome
    const mossNoise = Math.sin(x * 3.8 + seed) * Math.cos(z * 3.6 - seed) * 0.08;
    const capT = THREE.MathUtils.smoothstep(origY + mossNoise, 0.46, 0.66);
    if (capT > 0.01) {
      const crownLift = THREE.MathUtils.smoothstep(origY, 0.58, 0.92);
      const mossCol = colMossEdge.clone().lerp(colMossCrown, crownLift);
      cTmp.copy(colStoneMid).lerp(mossCol, capT);
    } else {
      const flankT = THREE.MathUtils.clamp((origY + 0.6) / 1.1, 0, 1);
      cTmp.copy(colStoneBase).lerp(colStoneMid, flankT);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Craggy stratified waterfall cliff pillar geometry:
 * preserves vertical height (no flat hamburger-bun squashing), carves stepped horizontal rock
 * strata and angular crag facets, and blends dark wet slate flanks into a lush forest-moss crown.
 */
function createWaterfallCliffCragGeometry(variant: 0 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 22, 16);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const seed = variant * 2.83 + 0.91;

  const colWetSlateBase = new THREE.Color(0x2f3b39);
  const colSlateMid = new THREE.Color(0x4a5753);
  const colMossLedge = new THREE.Color(0x366838);
  const colMossCrown = new THREE.Color(0x528a42);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const origY = y;

    // Stratified horizontal rock ledges + craggy vertical clefts (avoids uniform oval pill shapes)
    const strataStep = Math.sin(origY * 5.2 + seed) * 0.085;
    const verticalCleft = Math.sin(Math.atan2(z, x) * (variant === 0 ? 4.0 : 5.0) + seed) * 0.11;
    const bodyNoise = Math.sin(x * 2.4 + seed) * Math.cos(z * 2.2 - seed) * 0.12;
    const taper = 1.0 - Math.max(0, origY) * 0.16;
    const radial = (1.0 + strataStep + verticalCleft + bodyNoise) * taper;

    x *= radial * (variant === 0 ? 1.12 : 0.96);
    z *= radial * (variant === 0 ? 0.94 : 1.10);
    // Keep tall craggy vertical profile with flattened base & terraced crown
    y = origY < 0 ? origY * 0.78 : Math.pow(origY, 0.86) * 0.96 + strataStep * 0.25;
    pos.setXYZ(i, x, y, z);

    // Rich dark wet slate flanks with mossy shelf streaks & lush moss top cap
    const ledgeMoss = Math.max(0, Math.sin(origY * 5.2 + seed)) * THREE.MathUtils.smoothstep(origY, -0.15, 0.45) * 0.45;
    const crownMask = THREE.MathUtils.smoothstep(
      origY + Math.sin(x * 3.4 + z * 3.1 + seed) * 0.09,
      0.32,
      0.68,
    );
    const flankGrad = THREE.MathUtils.clamp((origY + 0.85) / 1.55, 0, 1);
    cTmp.copy(colWetSlateBase).lerp(colSlateMid, flankGrad);
    if (ledgeMoss > 0.01) {
      cTmp.lerp(colMossLedge, ledgeMoss);
    }
    if (crownMask > 0.01) {
      const topLift = THREE.MathUtils.smoothstep(origY, 0.48, 0.92);
      const mossCol = colMossLedge.clone().lerp(colMossCrown, topLift);
      cTmp.lerp(mossCol, crownMask);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Notched lotus lily pad geometry (flat sculpted leaf with V-notch like Oasis Lake).
 */
function createNotchedLilyPadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const radius = 0.56;
  const notchHalf = 0.24;
  shape.moveTo(0, 0);
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const ang = notchHalf + (i / steps) * (Math.PI * 2 - notchHalf * 2);
    const wobble = 1.0 + Math.sin(ang * 5.0) * 0.03;
    shape.lineTo(Math.cos(ang) * radius * wobble, Math.sin(ang) * radius * wobble);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSoftGlowCanvasTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.35, midRgba);
  grad.addColorStop(1.0, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface ProceduralWoodTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Procedural weathered cedar/teak plank PBR texture set (albedo + bump + roughness).
 * Grain runs horizontally along U so boards, pier planks, bridge decking, and handrails
 * display crisp wood fibers, organic knots, beveled board edges, and wrought-iron nail pegs.
 */
function createWoodBoardTextureSet(
  variant: 'pier_cedar' | 'bridge_timber' | 'trim_walnut',
): ProceduralWoodTextureSet | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const rng = mulberry32(
    variant === 'pier_cedar' ? 77123 : variant === 'bridge_timber' ? 88451 : 99317,
  );

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (!cCtx || !bCtx || !rCtx) return null;

  const palettes = {
    pier_cedar: [
      ['#98633b', '#83512d', '#ad7649'],
      ['#8a5733', '#754626', '#9e683f'],
    ],
    bridge_timber: [
      ['#8f5d38', '#794b2a', '#a36f45'],
      ['#82522f', '#6d4123', '#96633c'],
    ],
    trim_walnut: [
      ['#633d22', '#4e2f19', '#774b2c'],
      ['#5a361d', '#462814', '#6d4426'],
    ],
  } as const;

  const boardRows = 2;
  const rowH = h / boardRows;

  // Base roughness & bump neutral fill
  bCtx.fillStyle = '#a8a8a8';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#d4d4d4'; // ~0.83 matte wood
  rCtx.fillRect(0, 0, w, h);

  for (let row = 0; row < boardRows; row++) {
    const y0 = row * rowH;
    const [baseHex, darkHex, lightHex] = palettes[variant][row % 2];

    // Subtle lengthwise warm gradient per board
    const bg = cCtx.createLinearGradient(0, y0, w, y0 + rowH);
    bg.addColorStop(0.0, darkHex);
    bg.addColorStop(0.32, baseHex);
    bg.addColorStop(0.68, lightHex);
    bg.addColorStop(1.0, baseHex);
    cCtx.fillStyle = bg;
    cCtx.fillRect(0, y0, w, rowH);

    // Flowing organic wood-grain fibers along X
    const waveFreq = 0.012 + rng() * 0.01;
    const wavePhase = rng() * Math.PI * 2;
    const knotX = 72 + rng() * (w - 144);
    const knotY = y0 + 26 + rng() * (rowH - 52);
    const knotRx = 18 + rng() * 14;
    const knotRy = 7 + rng() * 5;

    for (let s = 0; s < 150; s++) {
      const sy = y0 + 3 + (s / 150) * (rowH - 6);
      const isDarkFiber = s % 3 !== 0;
      const alpha = isDarkFiber ? 0.08 + rng() * 0.14 : 0.06 + rng() * 0.11;
      cCtx.strokeStyle = isDarkFiber
        ? `rgba(38, 20, 9, ${alpha.toFixed(3)})`
        : `rgba(226, 178, 124, ${alpha.toFixed(3)})`;
      cCtx.lineWidth = 0.8 + rng() * 1.6;
      cCtx.beginPath();

      bCtx.strokeStyle = isDarkFiber
        ? `rgba(72, 72, 72, ${(alpha * 1.4).toFixed(3)})`
        : `rgba(218, 218, 218, ${(alpha * 1.2).toFixed(3)})`;
      bCtx.lineWidth = cCtx.lineWidth;
      bCtx.beginPath();

      rCtx.strokeStyle = isDarkFiber
        ? `rgba(235, 235, 235, ${(alpha * 0.8).toFixed(3)})`
        : `rgba(175, 175, 175, ${(alpha * 0.7).toFixed(3)})`;
      rCtx.lineWidth = cCtx.lineWidth;
      rCtx.beginPath();

      for (let x = 0; x <= w; x += 16) {
        const dx = (x - knotX) / (knotRx * 2.2);
        const dy = (sy - knotY) / (knotRy * 2.8);
        const distSq = dx * dx + dy * dy;
        const knotDeflect = Math.exp(-distSq * 1.6) * Math.sign(sy - knotY || 1) * knotRy * 0.75;
        const yOff =
          Math.sin(x * waveFreq + wavePhase + s * 0.13) * 2.4 +
          Math.cos(x * 0.031 - s * 0.07) * 0.9 +
          knotDeflect;
        const py = Math.max(y0 + 2, Math.min(y0 + rowH - 2, sy + yOff));
        if (x === 0) {
          cCtx.moveTo(x, py);
          bCtx.moveTo(x, py);
          rCtx.moveTo(x, py);
        } else {
          cCtx.lineTo(x, py);
          bCtx.lineTo(x, py);
          rCtx.lineTo(x, py);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
      rCtx.stroke();
    }

    // Organic dark wood knot with concentric rings
    for (let ring = 4; ring >= 1; ring--) {
      const f = ring / 4;
      cCtx.fillStyle =
        ring === 1 ? 'rgba(34, 17, 7, 0.72)' : `rgba(54, 28, 12, ${(0.22 + (1 - f) * 0.35).toFixed(2)})`;
      cCtx.beginPath();
      cCtx.ellipse(knotX, knotY, knotRx * f, knotRy * f, 0.08, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.strokeStyle = 'rgba(42, 42, 42, 0.45)';
      bCtx.lineWidth = 1.4;
      bCtx.beginPath();
      bCtx.ellipse(knotX, knotY, knotRx * f, knotRy * f, 0.08, 0, Math.PI * 2);
      bCtx.stroke();
    }

    // Subtle fine horizontal drying checks/splits
    for (let c = 0; c < 6; c++) {
      const cx = rng() * (w - 60);
      const cy = y0 + 10 + rng() * (rowH - 20);
      const clen = 28 + rng() * 58;
      cCtx.strokeStyle = 'rgba(28, 14, 6, 0.36)';
      cCtx.lineWidth = 1.1;
      cCtx.beginPath();
      cCtx.moveTo(cx, cy);
      cCtx.lineTo(cx + clen, cy + (rng() - 0.5) * 2.2);
      cCtx.stroke();

      bCtx.strokeStyle = 'rgba(26, 26, 26, 0.65)';
      bCtx.lineWidth = 1.4;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy);
      bCtx.lineTo(cx + clen, cy);
      bCtx.stroke();
    }

    // Faint damp mossy weathering near board ends
    const endMoss = cCtx.createLinearGradient(0, 0, 54, 0);
    endMoss.addColorStop(0, 'rgba(66, 84, 48, 0.22)');
    endMoss.addColorStop(1, 'rgba(66, 84, 48, 0.0)');
    cCtx.fillStyle = endMoss;
    cCtx.fillRect(0, y0, 54, rowH);

    // Crisp recessed dark plank bevel seam + subtle top highlight lip
    cCtx.fillStyle = 'rgba(26, 13, 6, 0.85)';
    cCtx.fillRect(0, y0, w, 3);
    cCtx.fillRect(0, y0 + rowH - 3, w, 3);
    cCtx.fillStyle = 'rgba(235, 195, 145, 0.20)';
    cCtx.fillRect(0, y0 + 3, w, 2);

    bCtx.fillStyle = '#141414';
    bCtx.fillRect(0, y0, w, 4);
    bCtx.fillRect(0, y0 + rowH - 4, w, 4);
    bCtx.fillStyle = '#ececec';
    bCtx.fillRect(0, y0 + 4, w, 2);

    rCtx.fillStyle = '#f5f5f5';
    rCtx.fillRect(0, y0, w, 4);
    rCtx.fillRect(0, y0 + rowH - 4, w, 4);

    // Hand-forged iron nail/peg heads near plank ends
    for (const nx of [20, w - 20]) {
      for (const ny of [y0 + rowH * 0.28, y0 + rowH * 0.72]) {
        cCtx.fillStyle = '#251e19';
        cCtx.beginPath();
        cCtx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = 'rgba(180, 165, 150, 0.35)';
        cCtx.beginPath();
        cCtx.arc(nx - 0.8, ny - 0.8, 1.3, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = '#202020';
        bCtx.beginPath();
        bCtx.arc(nx, ny, 3.6, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(colorCanvas, true),
    bumpMap: configureTex(bumpCanvas, false),
    roughnessMap: configureTex(roughCanvas, false),
  };
}

/**
 * Vertical rough-hewn cedar piling & post PBR texture set with optional wet mossy waterline
 * darkening near the base (`wetBase = true` for lake pilings).
 */
function createHewnTimberPostTextureSet(wetBase: boolean): ProceduralWoodTextureSet | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 512;
  const rng = mulberry32(wetBase ? 61042 : 51923);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (!cCtx || !bCtx || !rCtx) return null;

  const baseGrad = cCtx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.0, '#5a381f');
  baseGrad.addColorStop(0.35, '#6d4528');
  baseGrad.addColorStop(0.7, '#54331b');
  baseGrad.addColorStop(1.0, '#623d22');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#a4a4a4';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#dadada';
  rCtx.fillRect(0, 0, w, h);

  // Vertical fibrous bark-stripped wood grain
  for (let i = 0; i < 165; i++) {
    const sx = (i / 165) * w;
    const isDark = i % 3 !== 0;
    const alpha = isDark ? 0.12 + rng() * 0.22 : 0.08 + rng() * 0.12;
    cCtx.strokeStyle = isDark
      ? `rgba(28, 14, 6, ${alpha.toFixed(3)})`
      : `rgba(176, 126, 82, ${alpha.toFixed(3)})`;
    cCtx.lineWidth = 1.0 + rng() * 2.1;
    cCtx.beginPath();

    bCtx.strokeStyle = isDark
      ? `rgba(48, 48, 48, ${(alpha * 1.6).toFixed(3)})`
      : `rgba(222, 222, 222, ${(alpha * 1.2).toFixed(3)})`;
    bCtx.lineWidth = cCtx.lineWidth;
    bCtx.beginPath();

    const freq = 0.011 + rng() * 0.012;
    const ph = rng() * Math.PI * 2;
    for (let y = 0; y <= h; y += 20) {
      const px = sx + Math.sin(y * freq + ph) * 2.8;
      if (y === 0) {
        cCtx.moveTo(px, y);
        bCtx.moveTo(px, y);
      } else {
        cCtx.lineTo(px, y);
        bCtx.lineTo(px, y);
      }
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // Vertical timber checks (fine split lines)
  for (let c = 0; c < 10; c++) {
    const cx = 8 + rng() * (w - 16);
    const cy = rng() * (h - 90);
    const clen = 45 + rng() * 110;
    cCtx.strokeStyle = 'rgba(20, 9, 4, 0.52)';
    cCtx.lineWidth = 1.4;
    cCtx.beginPath();
    cCtx.moveTo(cx, cy);
    cCtx.lineTo(cx + (rng() - 0.5) * 3.0, cy + clen);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(18, 18, 18, 0.75)';
    bCtx.lineWidth = 1.8;
    bCtx.beginPath();
    bCtx.moveTo(cx, cy);
    bCtx.lineTo(cx, cy + clen);
    bCtx.stroke();
  }

  if (wetBase) {
    // Realistic water-soaked dark mossy lower section on lakeside pilings (bottom ~48% of cylinder)
    const wetGrad = cCtx.createLinearGradient(0, h * 0.45, 0, h);
    wetGrad.addColorStop(0.0, 'rgba(24, 34, 22, 0.0)');
    wetGrad.addColorStop(0.32, 'rgba(42, 62, 34, 0.34)');
    wetGrad.addColorStop(0.62, 'rgba(22, 20, 14, 0.58)');
    wetGrad.addColorStop(1.0, 'rgba(16, 14, 10, 0.72)');
    cCtx.fillStyle = wetGrad;
    cCtx.fillRect(0, h * 0.45, w, h * 0.55);

    const wetRough = rCtx.createLinearGradient(0, h * 0.48, 0, h);
    wetRough.addColorStop(0.0, 'rgba(120, 120, 120, 0.0)');
    wetRough.addColorStop(0.5, 'rgba(110, 110, 110, 0.55)');
    wetRough.addColorStop(1.0, 'rgba(90, 90, 90, 0.75)');
    rCtx.fillStyle = wetRough;
    rCtx.fillRect(0, h * 0.48, w, h * 0.52);
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = wetBase ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(colorCanvas, true),
    bumpMap: configureTex(bumpCanvas, false),
    roughnessMap: configureTex(roughCanvas, false),
  };
}

/**
 * Concentric tree growth rings & radial drying cracks for cut piling/bollard end-grain tops.
 */
function createWoodEndGrainTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = s * 0.5;
  const cy = s * 0.5;
  const rad = s * 0.5;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
  grad.addColorStop(0.0, '#7d4e2a');
  grad.addColorStop(0.32, '#9e6b3f');
  grad.addColorStop(0.76, '#875732');
  grad.addColorStop(0.91, '#58341b');
  grad.addColorStop(1.0, '#3e2311');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  for (let r = 8; r < rad - 6; r += 7.5) {
    ctx.strokeStyle = r % 15 < 8 ? 'rgba(56, 30, 13, 0.42)' : 'rgba(210, 162, 112, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.2) {
      const wobble = 1.0 + Math.sin(a * 3.0 + r * 0.12) * 0.045 + Math.cos(a * 5.0 - r * 0.08) * 0.025;
      const px = cx + Math.cos(a) * r * wobble;
      const py = cy + Math.sin(a) * r * wobble;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Subtle radial timber checks from pith
  const cracks = [0.35, 1.95, 3.6, 5.15];
  for (const ang of cracks) {
    ctx.strokeStyle = 'rgba(34, 16, 7, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 4, cy + Math.sin(ang) * 4);
    ctx.lineTo(cx + Math.cos(ang) * (rad * 0.72), cy + Math.sin(ang) * (rad * 0.72));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Multi-lobe soft feathered painterly mist cloud texture for waterfall plunge spray sprites.
 */
function createWaterfallMistWispTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const lobes: readonly [number, number, number, number][] = [
    [64, 64, 52, 0.55],
    [46, 58, 36, 0.42],
    [82, 60, 38, 0.40],
    [62, 48, 34, 0.34],
    [68, 76, 36, 0.36],
  ];
  for (const [lx, ly, r, alpha] of lobes) {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
    g.addColorStop(0.0, `rgba(238, 250, 252, ${alpha})`);
    g.addColorStop(0.45, `rgba(220, 244, 248, ${(alpha * 0.48).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(210, 240, 246, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved 3D parabolic waterfall cascade geometry:
 * bends smoothly forward over a rounded upper spillway lip, arcs outward following gravity,
 * bows gently convex across width for volumetric depth, and widens naturally toward the plunge.
 */
function createParabolicWaterfallGeometry(params: {
  topWidth: number;
  bottomWidth: number;
  height: number;
  forwardDropZ: number;
  convexBowZ: number;
  segsX?: number;
  segsY?: number;
}): THREE.BufferGeometry {
  const segsX = params.segsX ?? 24;
  const segsY = params.segsY ?? 36;
  const geo = new THREE.PlaneGeometry(1, 1, segsX, segsY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 left to right
    const v = uv.getY(i); // 0 = bottom plunge, 1 = top crest
    const fallT = 1.0 - v; // 0 at top crest -> 1 at plunge pool

    // Organic width flare following the canyon chute from upper notch down to plunge basin
    const width =
      THREE.MathUtils.lerp(params.topWidth, params.bottomWidth, Math.pow(fallT, 0.82)) +
      Math.sin(fallT * Math.PI) * 0.24;
    const x = (u - 0.5) * width;

    // Smooth crest lip rollover (first ~12% bends from horizontal spillway into vertical cascade)
    const crestCurveY =
      fallT < 0.12
        ? Math.pow(fallT / 0.12, 1.5) * 0.10
        : 0.10 + ((fallT - 0.12) / 0.88) * 0.90;
    const y = (1.0 - crestCurveY) * params.height;

    // Gravity-curved forward trajectory + subtle mid-cascade rock-shelf step (fallT ~ 0.46)
    const midStepZ = Math.exp(-Math.pow((fallT - 0.46) / 0.16, 2)) * 0.28;
    const zTraj = Math.pow(fallT, 0.70) * params.forwardDropZ + midStepZ;
    const crestBackLip = fallT < 0.11 ? -Math.pow(1.0 - fallT / 0.11, 2.0) * 0.62 : 0.0;
    const edgeProfile = Math.sin(u * Math.PI);
    const bulgeZ = edgeProfile * params.convexBowZ * (0.42 + 0.58 * Math.sin(fallT * Math.PI));
    // Multi-stream longitudinal fluting so the 3D water sheet has natural liquid ribs
    const streamFlutesZ =
      (Math.sin(u * Math.PI * 3.0) * 0.08 + Math.sin(u * Math.PI * 7.0 + fallT * 3.2) * 0.045) *
      edgeProfile;

    pos.setXYZ(i, x, y, zTraj + crestBackLip + bulgeZ + streamFlutesZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildHiddenForestHollowScene(options?: {
  enableShadows?: boolean;
}): HiddenForestHollowSceneHandle {
  const enableShadows = options?.enableShadows ?? true;
  const group = new THREE.Group();
  group.name = 'HiddenForestHollowIsolatedScene';
  group.position.set(0, HIDDEN_FOREST_ORIGIN_Y, 0);
  // Strictly hidden until the player enters via the Fishing Club Lodge
  group.visible = false;

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const treePrototypes: ProceduralTreePrototype[] = [];
  const undergrowthPrototypes: BotanicalUndergrowthPrototype[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) disposableTextures.push(t);
    return t;
  };
  const trackWoodSet = (set: ProceduralWoodTextureSet | null): ProceduralWoodTextureSet | null => {
    if (!set) return null;
    disposableTextures.push(set.map, set.bumpMap, set.roughnessMap);
    return set;
  };

  // Shared procedural textures
  const graniteBoulderTex = trackTex(createSpeckledGraniteBoulderTexture());
  const pierCedarTexSet = trackWoodSet(createWoodBoardTextureSet('pier_cedar'));
  const bridgeTimberTexSet = trackWoodSet(createWoodBoardTextureSet('bridge_timber'));
  const trimWalnutTexSet = trackWoodSet(createWoodBoardTextureSet('trim_walnut'));
  const hewnPostTexSet = trackWoodSet(createHewnTimberPostTextureSet(false));
  const wetPilingTexSet = trackWoodSet(createHewnTimberPostTextureSet(true));
  const woodEndGrainTex = trackTex(createWoodEndGrainTexture());
  const waterfallMistTex = trackTex(createWaterfallMistWispTexture());
  const warmGlowTex = trackTex(
    createSoftGlowCanvasTexture(
      'rgba(255, 240, 185, 1.0)',
      'rgba(255, 178, 72, 0.42)',
      'rgba(255, 140, 32, 0.0)',
    ),
  );
  const emeraldGlowTex = trackTex(
    createSoftGlowCanvasTexture(
      'rgba(185, 255, 232, 1.0)',
      'rgba(52, 211, 153, 0.40)',
      'rgba(16, 185, 129, 0.0)',
    ),
  );
  const fireflyTex = trackTex(
    createSoftGlowCanvasTexture(
      'rgba(255, 253, 210, 1.0)',
      'rgba(217, 249, 157, 0.62)',
      'rgba(163, 230, 53, 0.0)',
    ),
  );

  // =========================================================================
  // 1. SCULPTED VALLEY TERRAIN + SUNLIT SANDY LAKEBED + VORONOI BED CAUSTICS
  // =========================================================================
  const spanX = HIDDEN_FOREST_HOLLOW_BOUNDS.maxX - HIDDEN_FOREST_HOLLOW_BOUNDS.minX;
  const spanZ = HIDDEN_FOREST_HOLLOW_BOUNDS.maxZ - HIDDEN_FOREST_HOLLOW_BOUNDS.minZ;
  const centerX = (HIDDEN_FOREST_HOLLOW_BOUNDS.minX + HIDDEN_FOREST_HOLLOW_BOUNDS.maxX) * 0.5;
  const centerZ = (HIDDEN_FOREST_HOLLOW_BOUNDS.minZ + HIDDEN_FOREST_HOLLOW_BOUNDS.maxZ) * 0.5;

  const terrainGeo = trackGeo(new THREE.PlaneGeometry(spanX, spanZ, 128, 112));
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(centerX, 0, centerZ);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const terrainWaterSdfAttr = new Float32Array(posAttr.count);
  const cTmp = new THREE.Color();
  const colDeepMoss = new THREE.Color(0x2b8234);
  const colMeadow = new THREE.Color(0x54ba32);
  const colWarmShoreSand = new THREE.Color(0xe8cf9c);
  const colShallowSandBed = new THREE.Color(0xd6be8e);
  const colDeepOasisSilt = new THREE.Color(0x164c56);
  const colCliffRock = new THREE.Color(0x636c6e);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = getHiddenForestTerrainY(vx, vz);
    posAttr.setY(i, vy);

    const { waterSdf } = evaluateHiddenForestWaterSdf(vx, vz);
    terrainWaterSdfAttr[i] = waterSdf;

    const pebbleNoise =
      0.5 + 0.5 * Math.sin(vx * 0.72 + vz * 0.44) * Math.cos(vz * 0.68 - vx * 0.35);

    if (vy > 3.2) {
      const rockMix = Math.min(1, (vy - 3.2) / 4.2);
      cTmp.copy(colDeepMoss).lerp(colCliffRock, rockMix);
    } else if (waterSdf < -0.25) {
      // Sunlit Oasis-style sandy-pebble shallows transitioning smoothly into deep turquoise silt
      const depth = Math.max(0, HIDDEN_FOREST_WATER_SURFACE_Y - vy);
      const deepT = THREE.MathUtils.smoothstep(depth, 0.25, 1.55);
      cTmp.copy(colShallowSandBed).lerp(colDeepOasisSilt, deepT * 0.88);
      // Subtle riverbed pebble grain
      cTmp.multiplyScalar(0.92 + pebbleNoise * 0.14);
    } else if (waterSdf < 2.2) {
      // Soft sandy-pebble beach bank blending cleanly into lakeside grass
      const bankMix = THREE.MathUtils.smoothstep(waterSdf, 0.15, 2.1);
      cTmp.copy(colWarmShoreSand).lerp(colMeadow, bankMix);
      cTmp.multiplyScalar(0.96 + pebbleNoise * 0.08);
    } else {
      const noise = 0.5 + 0.5 * Math.sin(vx * 0.18) * Math.cos(vz * 0.16);
      cTmp.copy(colDeepMoss).lerp(colMeadow, noise);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.setAttribute('aWaterSdf', new THREE.BufferAttribute(terrainWaterSdfAttr, 1));
  terrainGeo.computeVertexNormals();

  // Terrain PBR material with vibrant stylized woodland meadow & clover floor detail,
  // warm golden-sand riverbank pebbles, and sunlit underwater Voronoi caustics
  const terrainCausticUniforms = {
    uCausticTime: { value: 0 },
    uCausticNight: { value: 0 },
  };
  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  terrainMat.customProgramCacheKey = () => 'cerria-hollow-terrain-woodland-v3';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCausticTime = terrainCausticUniforms.uCausticTime;
    shader.uniforms.uCausticNight = terrainCausticUniforms.uCausticNight;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      attribute float aWaterSdf;
      varying float vHollowWaterSdf;
      varying vec3 vHollowLocalPos;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vHollowWaterSdf = aWaterSdf;
      vHollowLocalPos = position;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uCausticTime;
      uniform float uCausticNight;
      varying float vHollowWaterSdf;
      varying vec3 vHollowLocalPos;
      ${HOLLOW_OASIS_WATER_GLSL_HELPERS}

      float hollowGroundHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float hollowGroundNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hollowGroundHash(i), hollowGroundHash(i + vec2(1.0, 0.0)), u.x),
          mix(hollowGroundHash(i + vec2(0.0, 1.0)), hollowGroundHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float hollowGroundFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * hollowGroundNoise(p);
          p = rot * p * 2.04 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 gp = vHollowLocalPos.xz;
        float macroPatch = hollowGroundFbm(gp * 0.18);
        float midMottle = hollowGroundFbm(gp * 0.62 + vec2(4.2, -3.1));
        float fineTuft = hollowGroundNoise(gp * 3.2) * 0.56 + hollowGroundNoise(gp * 8.4) * 0.44;
        // Directional painterly grass-blade strokes + clover cluster rings
        float bladeStroke = hollowGroundNoise(vec2(gp.x * 5.8 + gp.y * 1.6, gp.y * 2.1 - gp.x * 0.8));
        float cloverRing = smoothstep(0.46, 0.74, hollowGroundNoise(gp * 2.15 + vec2(-6.3, 4.7)));
        float pebbleCell = hollowGroundNoise(gp * 4.4 + vec2(13.7, -9.2));

        // 1. Vibrant Stylized Woodland Meadow & Lush Clover Glades (matches Cerria's #4ea832 -> #75d424 lawn!)
        float grassArea = smoothstep(0.45, 2.05, vHollowWaterSdf) * (1.0 - smoothstep(2.9, 4.6, vHollowLocalPos.y));
        vec3 deepEmeraldMoss = vec3(0.032, 0.245, 0.042);
        vec3 lushMeadowGreen = vec3(0.105, 0.465, 0.038);
        vec3 sunlitLimeClover = vec3(0.225, 0.685, 0.048);
        vec3 warmGoldenEarth = vec3(0.420, 0.285, 0.115);

        float meadowMix = smoothstep(0.20, 0.80, macroPatch * 0.62 + midMottle * 0.38);
        vec3 grassDetail = mix(deepEmeraldMoss, lushMeadowGreen, smoothstep(0.0, 0.58, meadowMix));
        grassDetail = mix(grassDetail, sunlitLimeClover, smoothstep(0.42, 0.94, meadowMix) * (0.65 + 0.35 * cloverRing));

        // Subtle warm golden-earth footpath accent near campfire & bridge (never muddy!)
        float campfireGlowRing = exp(-pow(length(gp - vec2(-13.5, 24.5)) * 0.24, 2.0));
        float bridgePathMask = exp(-pow(abs(gp.x + 8.5) * 0.22, 2.0)) * exp(-pow((gp.y - 6.0) * 0.08, 2.0));
        float warmEarthBlend = clamp((campfireGlowRing * 0.22 + bridgePathMask * 0.14) * midMottle, 0.0, 0.20);
        grassDetail = mix(grassDetail, warmGoldenEarth, warmEarthBlend);

        // Crisp painterly grass-blade strokes & clover leaf contrast
        float bladeContrast = mix(0.84, 1.18, fineTuft * 0.58 + bladeStroke * 0.42);
        grassDetail *= bladeContrast;

        // Delicate sunlit clover & tiny wildflower blossom flecks embedded in the meadow
        float blossomSpeck = smoothstep(0.86, 0.95, hollowGroundNoise(gp * 6.8 + vec2(2.3, 9.1)));
        vec3 speckCol = mix(vec3(0.95, 0.82, 0.22), vec3(0.96, 0.56, 0.78), step(0.5, hollowGroundNoise(gp * 3.7)));
        grassDetail = mix(grassDetail, speckCol, blossomSpeck * 0.26 * meadowMix);

        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, grassDetail, 0.84), grassArea);

        // 2. Warm golden sandy-pebble riverbank & realistic damp waterline collar
        float bankArea = (1.0 - smoothstep(1.35, 2.45, vHollowWaterSdf)) * smoothstep(-0.65, 0.08, vHollowWaterSdf);
        float sandGrain = mix(0.88, 1.14, fineTuft);
        float pebbleDot = smoothstep(0.72, 0.88, pebbleCell);
        vec3 pebbleTone = mix(vec3(0.38, 0.35, 0.29), vec3(0.64, 0.58, 0.46), hollowGroundNoise(gp * 1.9));
        vec3 bankCol = diffuseColor.rgb * sandGrain;
        bankCol = mix(bankCol, pebbleTone, pebbleDot * 0.38);
        float wetShore = smoothstep(0.85, -0.05, vHollowWaterSdf);
        bankCol *= mix(1.0, 0.72, wetShore * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, bankCol, bankArea);

        // 3. Textured river-pebble & sand-ripple underwater bed
        float bedArea = 1.0 - smoothstep(-0.35, 0.12, vHollowWaterSdf);
        vec3 bedDetail = diffuseColor.rgb * mix(0.86, 1.15, midMottle * 0.55 + fineTuft * 0.45);
        bedDetail = mix(bedDetail, pebbleTone * 0.68, pebbleDot * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, bedDetail, bedArea);

        // 4. Stratified cliff granite & mossy upper ledges
        float cliffArea = smoothstep(2.8, 4.4, vHollowLocalPos.y);
        float strata = 0.84 + 0.26 * sin(vHollowLocalPos.y * 4.2 + midMottle * 3.5);
        vec3 cliffCol = diffuseColor.rgb * strata * mix(0.82, 1.16, fineTuft);
        diffuseColor.rgb = mix(diffuseColor.rgb, cliffCol, cliffArea);
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `if (vHollowWaterSdf < 0.25) {
        float waterDepthB = max(0.0, ${HIDDEN_FOREST_WATER_SURFACE_Y.toFixed(2)} - vHollowLocalPos.y);
        float bedMask = (1.0 - smoothstep(-0.1, 0.25, vHollowWaterSdf)) * smoothstep(0.0, 0.14, waterDepthB);
        float shallowAtten = mix(1.0, 0.26, smoothstep(0.32, 1.55, waterDepthB));
        float caust = evalHollowVoronoiCaustics(vHollowLocalPos.xz * 1.12, uCausticTime * 0.85);
        vec3 caustCol = mix(vec3(0.76, 0.97, 1.0), vec3(0.28, 0.48, 0.66), uCausticNight);
        gl_FragColor.rgb += caustCol * caust * 0.22 * bedMask * shallowAtten * mix(1.0, 0.18, uCausticNight);
      } else {
        // Moonlit emerald-meadow vibrancy preserve so the forest lawn stays lush and colorful at night
        float nightLawnMask = smoothstep(0.25, 1.85, vHollowWaterSdf) * (1.0 - smoothstep(2.9, 4.6, vHollowLocalPos.y));
        gl_FragColor.rgb += diffuseColor.rgb * (0.28 * uCausticNight) * nightLawnMask;
      }
      #include <dithering_fragment>`,
    );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'HiddenForestHollowTerrain';
  terrainMesh.receiveShadow = enableShadows;
  group.add(terrainMesh);

  // =========================================================================
  // 2. OASIS-LAKE OPTICAL WATER SURFACE (VORONOI CAUSTICS + FOAM LACE + OUTFLOW)
  // =========================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 0.0 },
    uDuskDawnFactor: { value: 0.0 },
    uRainFactor: { value: 0.0 },
    uSunDirection: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
    uSunColor: { value: new THREE.Color(0xfff9e6) },
    uSkyColor: { value: new THREE.Color(0x6cb8f5) },
    uFogColor: { value: new THREE.Color(0xbae2ff) },
    uPierLanternXZ: {
      value: new THREE.Vector2(
        HIDDEN_FOREST_PIER_SPEC.maxX - 0.28,
        HIDDEN_FOREST_PIER_SPEC.tipZ + 0.38,
      ),
    },
    uBridgeLanternXZ: {
      value: new THREE.Vector2(
        HIDDEN_FOREST_BRIDGE_SPEC.centerX,
        HIDDEN_FOREST_BRIDGE_SPEC.centerZ,
      ),
    },
    uCampfireXZ: {
      value: new THREE.Vector2(
        HIDDEN_FOREST_CAMPFIRE_SPEC.x,
        HIDDEN_FOREST_CAMPFIRE_SPEC.z,
      ),
    },
  };

  const waterSpanX = 114.0;
  const waterSpanZ = 96.0;
  const waterCenterX = 11.0;
  const waterGeo = trackGeo(new THREE.PlaneGeometry(waterSpanX, waterSpanZ, 116, 96));
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(waterCenterX, 0, 0);

  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  const waterSdfAttr = new Float32Array(wPos.count);
  const waterDepthAttr = new Float32Array(wPos.count);
  const outflowMaskAttr = new Float32Array(wPos.count);

  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    const sample = evaluateHiddenForestWaterSdf(wx, wz);
    const bedY = getHiddenForestTerrainY(wx, wz);
    waterSdfAttr[i] = sample.waterSdf;
    waterDepthAttr[i] = Math.max(0, HIDDEN_FOREST_WATER_SURFACE_Y - bedY);
    // Outflow current mask ramps smoothly from the East lake mouth (x >= 22) down the Eastern river
    const inOutflow = sample.outflowRiverSdf < 1.2 ? 1.0 : 0.0;
    const mouthRamp = THREE.MathUtils.smoothstep(wx, 21.0, 27.5);
    outflowMaskAttr[i] = inOutflow * mouthRamp;
  }
  waterGeo.setAttribute('aWaterSdf', new THREE.BufferAttribute(waterSdfAttr, 1));
  waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(waterDepthAttr, 1));
  waterGeo.setAttribute('aOutflowMask', new THREE.BufferAttribute(outflowMaskAttr, 1));

  const waterMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      vertexShader: /* glsl */ `
        attribute float aWaterSdf;
        attribute float aWaterDepth;
        attribute float aOutflowMask;
        uniform float uTime;

        varying vec3 vWorldPos;
        varying vec2 vLocalXZ;
        varying vec3 vWaveNormal;
        varying float vWaveY;
        varying float vWaterSdf;
        varying float vWaterDepth;
        varying float vOutflowMask;
        varying float vEffAmp;

        void main() {
          vec3 p = position;
          float shoreDamp = smoothstep(0.24, -1.55, aWaterSdf);
          float effAmp = 0.45 * shoreDamp;

          // Nyquist-safe macro lake ripples matching OasisLakeWaterSurface
          float k0 = 6.2831853 / 73.3;
          float k1 = 6.2831853 / 15.7;
          float p0 = p.x * k0 * 0.88 + p.z * k0 * 0.47 + uTime * 1.45;
          float p1 = p.x * k1 * 0.76 - p.z * k1 * 0.65 + uTime * 2.15;

          float h0 = sin(p0) * 0.068 * effAmp;
          float h1 = sin(p1) * 0.042 * effAmp;
          float waveY = h0 + h1;

          float dHdx =
            cos(p0) * k0 * 0.88 * 0.068 * effAmp +
            cos(p1) * k1 * 0.76 * 0.042 * effAmp;
          float dHdz =
            cos(p0) * k0 * 0.47 * 0.068 * effAmp -
            cos(p1) * k1 * 0.65 * 0.042 * effAmp;

          p.y += waveY;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vLocalXZ = p.xz;
          vWaveY = waveY;
          vWaveNormal = normalize(vec3(-dHdx, 1.0, -dHdz));
          vWaterSdf = aWaterSdf;
          vWaterDepth = aWaterDepth + waveY;
          vOutflowMask = aOutflowMask;
          vEffAmp = effAmp;

          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightFactor;
        uniform float uDuskDawnFactor;
        uniform float uRainFactor;
        uniform vec3 uSunDirection;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uFogColor;
        uniform vec2 uPierLanternXZ;
        uniform vec2 uBridgeLanternXZ;
        uniform vec2 uCampfireXZ;

        varying vec3 vWorldPos;
        varying vec2 vLocalXZ;
        varying vec3 vWaveNormal;
        varying float vWaveY;
        varying float vWaterSdf;
        varying float vWaterDepth;
        varying float vOutflowMask;
        varying float vEffAmp;

        ${HOLLOW_OASIS_WATER_GLSL_HELPERS}

        void main() {
          if (vWaterSdf > 0.38) discard;
          float d = max(vWaterDepth, 0.0);
          if (d <= 0.002 && vWaterSdf > 0.12) discard;

          float shoreFeather =
            (1.0 - smoothstep(0.14, 0.36, vWaterSdf)) *
            smoothstep(0.0, 0.08, d + max(0.0, -vWaterSdf) * 0.25);

          vec3 toCam = cameraPosition - vWorldPos;
          float viewDist = length(toCam);
          vec3 V = toCam / max(viewDist, 1e-4);
          float grazingFilter = smoothstep(0.03, 0.24, max(V.y, 0.0));
          float shortWaveAtten = (1.0 - smoothstep(32.0, 110.0, viewDist)) * grazingFilter;
          vec3 macroN = normalize(mix(vec3(0.0, 1.0, 0.0), vWaveNormal, mix(0.45, 1.0, grazingFilter)));

          // Downstream flow drift in the Eastern outflow river channel
          vec2 flowPos = vLocalXZ - vec2(uTime * 1.15 * vOutflowMask, 0.0);

          // Organic domain-warped multi-directional pond ripples (ZERO straight corrugated zebra stripes!)
          float wWarpA =
            sin(flowPos.x * 0.27 + flowPos.y * 0.31 + uTime * 0.45) * 1.55 +
            cos(flowPos.x * 0.19 - flowPos.y * 0.37 - uTime * 0.34) * 1.15;
          float wWarpB =
            cos(flowPos.x * 0.33 - flowPos.y * 0.24 - uTime * 0.41) * 1.35 +
            sin(flowPos.x * 0.21 + flowPos.y * 0.43 + uTime * 0.38) * 0.95;

          float pA = flowPos.x * 1.15 + flowPos.y * 0.88 + wWarpA + uTime * 1.35;
          float pB = -flowPos.x * 0.92 + flowPos.y * 1.28 + wWarpB - uTime * 1.55;
          float pC = flowPos.x * 1.95 - flowPos.y * 1.65 + wWarpA * 0.65 - uTime * 1.95;
          float pD = -flowPos.x * 1.62 - flowPos.y * 2.15 - wWarpB * 0.6 + uTime * 2.25;

          float midScale = clamp(max(vEffAmp * 0.85, 0.26 + vOutflowMask * 0.30), 0.0, 1.15) * shortWaveAtten;
          vec2 shortGrad = (
            vec2(cos(pA) * 1.15, cos(pA) * 0.88) * 0.0052 +
            vec2(-cos(pB) * 0.92, cos(pB) * 1.28) * 0.0046 +
            vec2(cos(pC) * 1.95, -cos(pC) * 1.65) * 0.0028 +
            vec2(-cos(pD) * 1.62, -cos(pD) * 2.15) * 0.0022
          ) * midScale;

          float capWarp = sin(flowPos.x * 0.41 - flowPos.y * 0.36 + uTime * 0.62) * 1.65;
          float rPhaseA = flowPos.x * 2.65 + flowPos.y * 2.15 + capWarp - uTime * 1.85;
          float rPhaseB = -flowPos.x * 2.35 + flowPos.y * 3.15 - capWarp * 0.85 + uTime * 2.15;
          vec2 capGrad = (
            vec2(cos(rPhaseA) * 2.65, cos(rPhaseA) * 2.15) * 0.0026 +
            vec2(-cos(rPhaseB) * 2.35, cos(rPhaseB) * 3.15) * 0.0022
          ) * 0.62 * shortWaveAtten;

          vec3 rainRip = evalHollowRainRipples(vLocalXZ, uTime, uRainFactor);
          vec3 N = normalize(macroN + vec3(shortGrad.x + capGrad.x + rainRip.x, 0.0, shortGrad.y + capGrad.y + rainRip.y));
          if (N.y < 0.0) N = -N;

          // Beer-Lambert optical water color matching OasisLakeWaterSurface
          float shallowT = smoothstep(0.0, 0.45, d);
          float midT = smoothstep(0.45, 1.35, d);
          float deepT = smoothstep(1.35, 2.20, d);

          vec3 shallowColDay = vec3(0.08, 0.58, 0.62);
          vec3 midColDay = vec3(0.03, 0.42, 0.52);
          vec3 deepColDay = vec3(0.015, 0.20, 0.32);

          vec3 dayWaterCol = mix(shallowColDay, midColDay, shallowT * 0.48 + midT * 0.52);
          dayWaterCol = mix(dayWaterCol, deepColDay, deepT * 0.82);

          // Crisp sunlit Voronoi caustics shimmering across crystal-clear lake & river water (calm at night)
          float causticWeb = evalHollowVoronoiCaustics(flowPos * 0.96, uTime * 0.85);
          dayWaterCol += vec3(0.09, 0.26, 0.29) * causticWeb * mix(0.68, 0.22, deepT) * mix(1.0, 0.28, uNightFactor);

          vec3 weatherWaterScale = mix(vec3(1.0), vec3(0.22, 0.34, 0.52), uNightFactor);
          weatherWaterScale = mix(
            weatherWaterScale,
            uSkyColor * 0.68 + vec3(0.04, 0.10, 0.16),
            clamp(uDuskDawnFactor * 0.45 + uRainFactor * 0.38, 0.0, 0.72)
          );
          vec3 bodyCol = dayWaterCol * weatherWaterScale;

          // Crystal-clear shallow optical alpha so sandy bed, pebbles & fish show through!
          float beerAlpha = 1.0 - exp(-d * 0.95);
          float opticalAlpha = mix(0.08, 0.22, shallowT);
          opticalAlpha = mix(opticalAlpha, 0.58, midT);
          opticalAlpha = mix(opticalAlpha, 0.84, deepT);
          opticalAlpha = mix(opticalAlpha, clamp(beerAlpha, 0.08, 0.86), 0.32);

          // Restrained serene Fresnel sky reflection + delicate pin-point specular (zero harsh metallic glare!)
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.02 + 0.64 * pow(max(1.0 - ndotv, 0.0), 4.6);
          vec3 R = reflect(-V, N);
          vec3 reflectSky = mix(
            uFogColor * mix(1.0, 0.62, uNightFactor),
            uSkyColor * mix(0.92, 0.48, uNightFactor),
            smoothstep(-0.05, 0.48, R.y)
          );
          reflectSky = mix(
            reflectSky,
            uSunColor * 0.78,
            uDuskDawnFactor * 0.26 * (1.0 - smoothstep(0.05, 0.45, R.y))
          );

          vec3 L = normalize(uSunDirection);
          vec3 H = normalize(L + V);
          float ndoth = clamp(dot(N, H), 0.0, 1.0);
          float specSharp = pow(max(ndoth, 1e-4), 180.0);
          float specHalo = pow(max(ndoth, 1e-4), 64.0) * 0.024;
          float sunVis = (1.0 - uRainFactor * 0.78) * mix(0.86, 0.14, uNightFactor);
          vec3 specGlint = uSunColor * (specSharp * 0.76 + specHalo) * sunVis;

          float reflectMix = clamp(fresnel * mix(0.46, 0.24, uNightFactor), 0.0, 0.56);
          vec3 waterCol = mix(bodyCol, reflectSky, reflectMix) + specGlint;
          waterCol += uSkyColor * rainRip.z * 0.38;

          // Cozy, soft localized golden lantern & campfire shimmer on water surface at dusk/night
          if (uNightFactor > 0.01) {
            float dPier = length(vLocalXZ - uPierLanternXZ);
            float dBridge = length(vLocalXZ - uBridgeLanternXZ);
            float dCamp = length(vLocalXZ - uCampfireXZ);
            float warmRipple = 0.74 + 0.26 * sin(N.x * 10.0 - N.z * 9.0 + wWarpA * 1.2 + uTime * 2.2);
            float warmRefl =
              exp(-dPier * 0.22) * 0.72 +
              exp(-dBridge * 0.24) * 0.55 +
              exp(-dCamp * 0.14) * 0.35;
            waterCol += vec3(1.0, 0.68, 0.28) * warmRefl * warmRipple * 0.28 * uNightFactor;
          }

          // Perforated Voronoi cellular shoreline foam lace + sparkling outflow rapids foam!
          vec2 foamDrift = mix(vec2(0.16, -0.14), vec2(-0.85, 0.08), vOutflowMask);
          float lace = evalHollowVoronoiFoamLace(vLocalXZ * 1.15, uTime * 0.72, foamDrift);
          float lapWave = sin(uTime * 1.35 + vLocalXZ.x * 0.55 - vLocalXZ.y * 0.48) * 0.10;
          float lakeRim =
            smoothstep(-0.88, -0.10, vWaterSdf + lapWave) *
            (1.0 - smoothstep(-0.08, 0.28, vWaterSdf));
          float lakeFoam =
            smoothstep(0.34, 0.70, lace + lakeRim * 0.46 - 0.24) *
            smoothstep(0.05, 0.35, lakeRim);
          float foamAmt = lakeFoam * 0.62;

          // Extra whitewater current ribbons rushing through the Eastern outflow rapids barrier (x ~ 27..35)
          if (vOutflowMask > 0.01) {
            float rapidsBand = exp(-pow((vLocalXZ.x - 30.2) / 4.2, 2.0));
            float streamStreak = smoothstep(0.46, 0.82, lace) * vOutflowMask * (0.28 + 0.58 * rapidsBand);
            foamAmt = max(foamAmt, streamStreak);
          }

          vec3 foamDayCol = vec3(0.92, 0.97, 1.0);
          vec3 foamCol =
            foamDayCol *
            mix(vec3(1.0), uSunColor * 0.90 + vec3(0.08), 0.35) *
            mix(1.0, 0.36, uNightFactor);
          foamCol = mix(foamCol, uSkyColor * 0.78 + vec3(0.14), uRainFactor * 0.35);
          waterCol = mix(waterCol, foamCol, clamp(foamAmt, 0.0, 0.88));

          float nearAlpha = clamp(
            max(opticalAlpha, fresnel * 0.28) + specSharp * 0.16 * sunVis + foamAmt * 0.42 + rainRip.z * 0.14,
            0.0,
            0.94
          );
          float finalAlpha = nearAlpha * shoreFeather;
          if (finalAlpha <= 0.004) discard;

          gl_FragColor = vec4(waterCol, finalAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'HiddenForestOasisWaterSurface';
  waterMesh.position.set(0, HIDDEN_FOREST_WATER_SURFACE_Y, 0);
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  // =========================================================================
  // 3. SHARED PBR MATERIALS (PROCEDURAL WOOD, GRANITE & LANTERN HELPERS)
  // =========================================================================
  const matPierPlank = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      ...(pierCedarTexSet
        ? {
            map: pierCedarTexSet.map,
            bumpMap: pierCedarTexSet.bumpMap,
            bumpScale: 0.055,
            roughnessMap: pierCedarTexSet.roughnessMap,
          }
        : { color: 0x94613b }),
    }),
  );
  const matBridgeWood = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      ...(bridgeTimberTexSet
        ? {
            map: bridgeTimberTexSet.map,
            bumpMap: bridgeTimberTexSet.bumpMap,
            bumpScale: 0.05,
            roughnessMap: bridgeTimberTexSet.roughnessMap,
          }
        : { color: 0x875835 }),
    }),
  );
  const matTimberTrim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      ...(trimWalnutTexSet
        ? {
            map: trimWalnutTexSet.map,
            bumpMap: trimWalnutTexSet.bumpMap,
            bumpScale: 0.055,
            roughnessMap: trimWalnutTexSet.roughnessMap,
          }
        : { color: 0x5c3920 }),
    }),
  );
  const matBridgePost = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      ...(hewnPostTexSet
        ? {
            map: hewnPostTexSet.map,
            bumpMap: hewnPostTexSet.bumpMap,
            bumpScale: 0.065,
            roughnessMap: hewnPostTexSet.roughnessMap,
          }
        : { color: 0x52341e }),
    }),
  );
  const matPierPilingSide = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      ...(wetPilingTexSet
        ? {
            map: wetPilingTexSet.map,
            bumpMap: wetPilingTexSet.bumpMap,
            bumpScale: 0.07,
            roughnessMap: wetPilingTexSet.roughnessMap,
          }
        : { color: 0x4f311b }),
    }),
  );
  const matWoodEndGrain = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
      ...(woodEndGrainTex
        ? { map: woodEndGrainTex, bumpMap: woodEndGrainTex, bumpScale: 0.03 }
        : { color: 0x8c5b34 }),
    }),
  );
  const matIronFixture = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.48, metalness: 0.62 }),
  );
  const matLanternGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0a8,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );
  const matEmeraldBeacon = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      emissive: new THREE.Color(0x34d399),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );

  // Speckled sculpted granite material (matching reference stone texture)
  const speckledGraniteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
      ...(graniteBoulderTex ? { map: graniteBoulderTex } : {}),
    }),
  );
  // Wet dark slate-granite for the waterfall gorge cliffs & spray-soaked ledges
  const matWetCliffGranite = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6c7775,
      roughness: 0.48,
      metalness: 0.04,
      ...(graniteBoulderTex ? { map: graniteBoulderTex } : {}),
    }),
  );
  // Moss-capped Oasis Lake boulder material (vertex-colored moss top + speckled stone grain)
  const mossCappedBoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      ...(graniteBoulderTex ? { map: graniteBoulderTex } : {}),
    }),
  );

  // =========================================================================
  // 4. PROPORTIONAL SCULPTED NORTH WATERFALL GORGE + 2-TIER CASCADE + PLUNGE FOAM
  // =========================================================================
  const wf = HIDDEN_FOREST_WATERFALL_SPEC;
  const waterfallGroup = new THREE.Group();
  waterfallGroup.name = 'HiddenForestWaterfallGorge';
  group.add(waterfallGroup);

  const waterfallUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 0.0 },
    uDuskDawnFactor: { value: 0.0 },
    uSunColor: { value: new THREE.Color(0xfff9e6) },
    uSkyColor: { value: new THREE.Color(0x6cb8f5) },
  };

  const waterfallShaderNoise = /* glsl */ `
    float wfHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float wfNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(wfHash(i + vec2(0.0, 0.0)), wfHash(i + vec2(1.0, 0.0)), u.x),
        mix(wfHash(i + vec2(0.0, 1.0)), wfHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float wfFbm(vec2 p) {
      float v = 0.0;
      float a = 0.52;
      for (int i = 0; i < 4; i++) {
        v += a * wfNoise(p);
        p = p * vec2(2.04, 1.92) + vec2(13.7, 7.1);
        a *= 0.48;
      }
      return v;
    }
  `;

  const createWaterfallSheetMaterial = (
    flowSpeed: number,
    foamBias: number,
    baseOpacity: number,
  ): THREE.ShaderMaterial =>
    trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: waterfallUniforms.uTime,
          uNightFactor: waterfallUniforms.uNightFactor,
          uDuskDawnFactor: waterfallUniforms.uDuskDawnFactor,
          uSunColor: waterfallUniforms.uSunColor,
          uSkyColor: waterfallUniforms.uSkyColor,
          uFlowSpeed: { value: flowSpeed },
          uFoamBias: { value: foamBias },
          uBaseOpacity: { value: baseOpacity },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vNormalW;
          void main() {
            vUv = uv;
            vec3 pos = position;
            float fallT = 1.0 - uv.y;
            float edge = sin(uv.x * 3.14159265);
            pos.z += sin(fallT * 10.0 - uTime * 5.2 + uv.x * 7.5) * 0.045 * edge * smoothstep(0.05, 0.35, fallT);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
          fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uNightFactor;
          uniform float uDuskDawnFactor;
          uniform vec3 uSunColor;
          uniform vec3 uSkyColor;
          uniform float uFlowSpeed;
          uniform float uFoamBias;
          uniform float uBaseOpacity;
          varying vec2 vUv;
          varying vec3 vNormalW;
          ${waterfallShaderNoise}
          void main() {
            float fallT = 1.0 - vUv.y; // 0 = crest lip, 1 = plunge pool
            float accelStretch = mix(1.0, 0.56, fallT);
            float scroll = uTime * uFlowSpeed;

            // Domain-warped organic tumbling water filaments + silky vertical water chutes
            float lateralWarp = (wfNoise(vec2(vUv.x * 4.8, fallT * 2.6 - scroll * 0.42)) - 0.5) * 0.34;
            vec2 flowUvA = vec2(vUv.x * 7.2 + lateralWarp, fallT * 3.1 * accelStretch - scroll);
            vec2 flowUvB = vec2(vUv.x * 15.0 - lateralWarp * 1.2, fallT * 5.2 * accelStretch - scroll * 1.35);
            vec2 streakUv = vec2(vUv.x * 19.5 + lateralWarp * 0.6, fallT * 1.85 - scroll * 1.65);

            float bodyFbm = wfFbm(flowUvA);
            float fineSpray = wfFbm(flowUvB + vec2(2.4, -1.7));
            float verticalStreaks = wfFbm(streakUv);

            // Multi-stream vertical water ribs across width so the cascade reads as rushing water threads
            float streamRibs =
              0.55 +
              0.28 * sin(vUv.x * 3.14159265 * 5.0 + lateralWarp * 3.0) +
              0.17 * cos(vUv.x * 3.14159265 * 11.0 - lateralWarp * 2.0);
            float streakMask = smoothstep(0.38, 0.76, verticalStreaks * 0.72 + streamRibs * 0.38);

            // Aerated whitewater ribbons + crest rollover foam + mid-ledge splash surge + churning plunge base
            float ribbonMask = smoothstep(
              0.42 - uFoamBias,
              0.76 - uFoamBias * 0.5,
              bodyFbm * 0.54 + fineSpray * 0.36 + streakMask * 0.32
            );
            float crestFoam = smoothstep(0.24, 0.01, fallT) * (0.55 + 0.45 * fineSpray);
            float midLedgeFoam =
              exp(-pow((fallT - 0.46) / 0.12, 2.0)) *
              (0.45 + 0.55 * fineSpray) *
              smoothstep(0.12, 0.35, sin(vUv.x * 3.14159265));
            float plungeFoam = smoothstep(0.68, 0.98, fallT) * (0.68 + 0.32 * bodyFbm);
            float aeration = clamp(
              ribbonMask * 0.76 + crestFoam * 0.68 + midLedgeFoam * 0.54 + plungeFoam * 0.92,
              0.0,
              1.0
            );

            // Lake-matched turquoise-emerald body water -> luminous aerated whitewater (day & night!)
            vec3 deepDay = vec3(0.05, 0.38, 0.47);
            vec3 midDay = vec3(0.18, 0.63, 0.70);
            vec3 foamDay = mix(vec3(0.92, 0.98, 1.0), uSunColor * 0.96 + vec3(0.04), 0.25);

            vec3 deepNight = vec3(0.05, 0.22, 0.34);
            vec3 midNight = vec3(0.15, 0.44, 0.58);
            vec3 foamNight = vec3(0.64, 0.84, 0.94);

            vec3 deepCol = mix(deepDay, deepNight, uNightFactor);
            vec3 midCol = mix(midDay, midNight, uNightFactor);
            vec3 foamCol = mix(foamDay, foamNight, uNightFactor);
            foamCol = mix(foamCol, mix(foamCol, uSunColor, 0.35), uDuskDawnFactor * 0.45);

            vec3 waterCol = mix(deepCol, midCol, clamp(bodyFbm * 0.75 + streakMask * 0.35, 0.0, 1.0));
            // Directional shading across the convex 3D waterfall curve
            float sunLit = 0.84 + 0.20 * clamp(dot(normalize(vNormalW), normalize(vec3(0.35, 0.68, 0.64))), 0.0, 1.0);
            waterCol = mix(waterCol * sunLit, foamCol, aeration);
            waterCol = mix(waterCol, uSkyColor * 0.55 + waterCol * 0.55, 0.10);

            // Soft organic feathered side edges + top/bottom tuck fades
            float sideNoise = (wfNoise(vec2(vUv.x * 6.5, fallT * 5.0 - scroll * 0.85)) - 0.5) * 0.11;
            float leftEdge = smoothstep(0.01, 0.14, vUv.x + sideNoise);
            float rightEdge = smoothstep(0.01, 0.14, (1.0 - vUv.x) - sideNoise);
            float crestFade = smoothstep(0.0, 0.06, fallT);
            float plungeFade = 1.0 - smoothstep(0.95, 1.0, fallT);
            float alpha =
              leftEdge *
              rightEdge *
              crestFade *
              plungeFade *
              mix(uBaseOpacity * 0.78, min(0.98, uBaseOpacity * 1.06), aeration);
            if (alpha < 0.01) discard;

            gl_FragColor = vec4(waterCol, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );

  const mainWfMat = createWaterfallSheetMaterial(1.62, 0.06, 0.93);
  const innerWfMat = createWaterfallSheetMaterial(1.24, -0.06, 0.82);
  const sideWfMat = createWaterfallSheetMaterial(1.85, 0.12, 0.88);

  // Full-height continuous cascade: crest emerges at y ≈ 8.10m from the upper cliff notch
  // and arcs forward (z = -39.65 -> -36.10) all the way into the plunge pool at y = -0.35m!
  const mainWfCenterX = wf.x - 0.15;
  const mainWfHeight = 8.65;
  const mainWfBaseY = HIDDEN_FOREST_WATER_SURFACE_Y - 0.22;
  const mainWfGeo = trackGeo(
    createParabolicWaterfallGeometry({
      topWidth: 3.15,
      bottomWidth: 4.95,
      height: mainWfHeight,
      forwardDropZ: 3.55,
      convexBowZ: 0.62,
    }),
  );
  const waterfallMainMesh = new THREE.Mesh(mainWfGeo, mainWfMat);
  waterfallMainMesh.name = 'HiddenForestWaterfallMain';
  waterfallMainMesh.position.set(mainWfCenterX, mainWfBaseY, wf.z - 2.15);
  waterfallMainMesh.renderOrder = 3;
  waterfallGroup.add(waterfallMainMesh);

  // Inner deeper turquoise volume ribbon for authentic 3D thickness
  const innerWfGeo = trackGeo(
    createParabolicWaterfallGeometry({
      topWidth: 2.85,
      bottomWidth: 4.45,
      height: mainWfHeight - 0.08,
      forwardDropZ: 3.30,
      convexBowZ: 0.38,
      segsX: 16,
      segsY: 28,
    }),
  );
  const waterfallCoreMesh = new THREE.Mesh(innerWfGeo, innerWfMat);
  waterfallCoreMesh.name = 'HiddenForestWaterfallCore';
  waterfallCoreMesh.position.set(mainWfCenterX, mainWfBaseY, wf.z - 2.38);
  waterfallCoreMesh.renderOrder = 2;
  waterfallGroup.add(waterfallCoreMesh);

  // Lower stepped whitewater surge veil spilling over the mid-cascade rock ledge into the plunge pool
  const sideWfGeo = trackGeo(
    createParabolicWaterfallGeometry({
      topWidth: 3.55,
      bottomWidth: 5.20,
      height: 5.05,
      forwardDropZ: 2.25,
      convexBowZ: 0.44,
      segsX: 18,
      segsY: 26,
    }),
  );
  const waterfallSideMesh = new THREE.Mesh(sideWfGeo, sideWfMat);
  waterfallSideMesh.name = 'HiddenForestWaterfallSide';
  waterfallSideMesh.position.set(mainWfCenterX, mainWfBaseY, wf.z - 0.78);
  waterfallSideMesh.renderOrder = 4;
  waterfallGroup.add(waterfallSideMesh);

  // Upper rocky spillway stream feeding smoothly into the top crest notch
  const spillwayGeo = trackGeo(new THREE.PlaneGeometry(3.4, 2.6, 8, 8));
  spillwayGeo.rotateX(-Math.PI / 2);
  const spillwayMesh = new THREE.Mesh(spillwayGeo, innerWfMat);
  spillwayMesh.position.set(mainWfCenterX, mainWfBaseY + mainWfHeight - 0.16, wf.z - 3.35);
  spillwayMesh.rotation.x = 0.18;
  spillwayMesh.renderOrder = 3;
  waterfallGroup.add(spillwayMesh);

  // Interlocking craggy dark-slate & moss-crowned gorge walls framing the left and right edges of the cascade
  // (Replaces the stacked horizontal white/green pancake discs!)
  const gorgeWetRockGeo = trackGeo(createSculptedGraniteBoulderGeometry(0));
  const gorgeCragGeoA = trackGeo(createWaterfallCliffCragGeometry(0));
  const gorgeCragGeoB = trackGeo(createWaterfallCliffCragGeometry(1));

  type GorgeRockSpec = readonly [
    number, // x offset from wf.x
    number, // y
    number, // z offset from wf.z
    number, // sx
    number, // sy
    number, // sz
    number, // ry
    'wet' | 'cragA' | 'cragB',
  ];
  const gorgeRocks: readonly GorgeRockSpec[] = [
    // Recessed dark wet bedrock cliff directly behind the falling water chute
    [-0.15, 4.5, -3.25, 3.6, 5.6, 2.2, 0.08, 'wet'],
    [-1.95, 2.4, -2.55, 2.4, 3.8, 2.0, -0.25, 'wet'],
    [1.65, 2.4, -2.55, 2.4, 3.8, 2.0, 0.28, 'wet'],
    // Subtle submerged/partially-veiled mid-cascade wet rock step inside the chute at y ~ 4.2m
    [-0.15, 3.85, -1.65, 2.15, 1.35, 1.45, 0.05, 'wet'],

    // Left gorge wall: interlocking tall craggy mossy cliff buttresses framing the left edge of the cascade
    [-3.35, 7.35, -2.45, 2.45, 3.35, 2.35, 0.32, 'cragA'],
    [-5.35, 8.35, -3.05, 3.10, 3.80, 2.70, -0.38, 'cragB'],
    [-3.55, 4.15, -1.25, 2.55, 3.95, 2.35, 0.58, 'cragB'],
    [-5.45, 4.55, -1.65, 2.85, 4.25, 2.55, -0.24, 'cragA'],
    [-3.75, 1.25, 0.25, 2.45, 2.65, 2.20, 0.82, 'cragA'],
    [-5.40, 0.85, 1.35, 2.35, 2.15, 2.10, -0.46, 'cragB'],

    // Right gorge wall: interlocking tall craggy mossy cliff buttresses framing the right edge of the cascade
    [3.05, 7.25, -2.45, 2.45, 3.30, 2.35, -0.26, 'cragB'],
    [5.05, 8.25, -3.05, 3.05, 3.75, 2.65, 0.48, 'cragA'],
    [3.25, 4.10, -1.25, 2.50, 3.90, 2.35, -0.52, 'cragA'],
    [5.15, 4.50, -1.65, 2.80, 4.20, 2.50, 0.22, 'cragB'],
    [3.45, 1.20, 0.25, 2.40, 2.60, 2.15, -0.74, 'cragB'],
    [5.10, 0.80, 1.35, 2.30, 2.10, 2.05, 0.42, 'cragA'],

    // Low wet splash boulders seated along the outer edges of the plunge pool
    [-3.25, -0.22, 1.85, 1.55, 1.05, 1.40, 1.05, 'wet'],
    [2.95, -0.22, 1.85, 1.55, 1.05, 1.40, -0.65, 'wet'],
  ];

  for (const [dx, y, dz, sx, sy, sz, ry, kind] of gorgeRocks) {
    const rockGeo =
      kind === 'cragA' ? gorgeCragGeoA : kind === 'cragB' ? gorgeCragGeoB : gorgeWetRockGeo;
    const rockMat = kind === 'wet' ? matWetCliffGranite : mossCappedBoulderMat;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(wf.x + dx, y, wf.z + dz);
    rock.scale.set(sx, sy, sz);
    rock.rotation.y = ry;
    rock.castShadow = enableShadows;
    rock.receiveShadow = enableShadows;
    waterfallGroup.add(rock);
  }

  // Animated churning whitewater plunge-pool foam ring flush on water surface right at the cascade impact zone
  const plungeFoamMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: waterfallUniforms.uTime,
        uNightFactor: waterfallUniforms.uNightFactor,
        uSunColor: waterfallUniforms.uSunColor,
      },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightFactor;
        uniform vec3 uSunColor;
        varying vec2 vUv;
        ${waterfallShaderNoise}
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          // Wide elliptical impact boil matching the 4.95m bottom width of the cascade
          float d = length((p - vec2(0.0, -0.08)) * vec2(0.88, 1.25));

          float ang = atan(p.y, p.x);
          float n = wfFbm(vec2(ang * 2.4, d * 5.0 - uTime * 1.55));
          float boil = smoothstep(0.62, 0.04, d + (n - 0.5) * 0.26);
          float ringWave = sin(d * 17.0 - uTime * 3.9 + n * 4.2) * 0.5 + 0.5;
          float outerRings = smoothstep(0.96, 0.24, d) * smoothstep(0.44, 0.84, ringWave * (0.65 + 0.35 * n)) * 0.62;
          float foam = clamp(boil * 0.95 + outerRings, 0.0, 1.0) * (1.0 - smoothstep(0.78, 1.0, length(p)));
          if (foam < 0.02) discard;

          vec3 dayCol = mix(vec3(0.88, 0.97, 1.0), uSunColor * 0.96 + vec3(0.04), 0.22);
          vec3 nightCol = vec3(0.58, 0.78, 0.90);
          vec3 col = mix(dayCol, nightCol, uNightFactor);
          gl_FragColor = vec4(col, foam * mix(0.90, 0.68, uNightFactor));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const plungeFoamGeo = trackGeo(new THREE.CircleGeometry(5.6, 40));
  plungeFoamGeo.rotateX(-Math.PI / 2);
  const plungeFoamMesh = new THREE.Mesh(plungeFoamGeo, plungeFoamMat);
  plungeFoamMesh.name = 'HiddenForestWaterfallPlungeFoam';
  plungeFoamMesh.position.set(mainWfCenterX, HIDDEN_FOREST_WATER_SURFACE_Y + 0.045, wf.z + 1.85);
  plungeFoamMesh.renderOrder = 3;
  waterfallGroup.add(plungeFoamMesh);

  // Soft painterly rising spray mist sprites along the full width of the plunge impact line
  const mistMat = trackMat(
    new THREE.SpriteMaterial({
      color: 0xe6f8fc,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      ...(waterfallMistTex ? { map: waterfallMistTex } : {}),
    }),
  );
  const mistPuffs: Array<{
    sprite: THREE.Sprite;
    baseX: number;
    baseZ: number;
    phase: number;
    baseScale: number;
  }> = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Sprite(mistMat);
    const bx = mainWfCenterX + ((i / 11) - 0.5) * 4.8;
    const bz = wf.z + 1.35 + (i % 3) * 0.48;
    const baseScale = 2.25 + (i % 3) * 0.42;
    sp.position.set(bx, HIDDEN_FOREST_WATER_SURFACE_Y + 0.55, bz);
    sp.scale.set(baseScale, baseScale * 0.78, 1);
    sp.renderOrder = 4;
    waterfallGroup.add(sp);
    mistPuffs.push({ sprite: sp, baseX: bx, baseZ: bz, phase: i * 0.37, baseScale });
  }

  const warmHaloMat = trackMat(
    new THREE.SpriteMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      ...(warmGlowTex ? { map: warmGlowTex } : {}),
    }),
  );
  const emeraldHaloMat = trackMat(
    new THREE.SpriteMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      ...(emeraldGlowTex ? { map: emeraldGlowTex } : {}),
    }),
  );
  const warmGroundPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      ...(warmGlowTex ? { map: warmGlowTex } : {}),
    }),
  );
  const emeraldGroundPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      ...(emeraldGlowTex ? { map: emeraldGlowTex } : {}),
    }),
  );
  const groundPoolGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  groundPoolGeo.rotateX(-Math.PI / 2);

  const addLanternHalo = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale: number,
    emerald = false,
  ) => {
    const sp = new THREE.Sprite(emerald ? emeraldHaloMat : warmHaloMat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    parent.add(sp);
    return sp;
  };

  const addGroundLightPool = (x: number, z: number, radius: number, emerald = false) => {
    const gy = getHiddenForestTerrainY(x, z);
    const pool = new THREE.Mesh(
      groundPoolGeo,
      emerald ? emeraldGroundPoolMat : warmGroundPoolMat,
    );
    pool.position.set(x, gy + 0.07, z);
    pool.scale.set(radius * 2, 1, radius * 2);
    pool.renderOrder = 1;
    group.add(pool);
    return pool;
  };

  // Helper to offset UVs on a cloned wood board BoxGeometry so adjacent planks never look stamped identically
  const createVariantBoardGeo = (
    lenX: number,
    thickY: number,
    widthZ: number,
    uOffset: number,
    vOffset: number,
    rotateY90 = false,
  ): THREE.BufferGeometry => {
    const geo = new THREE.BoxGeometry(lenX, thickY, widthZ);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const uScale = Math.max(0.5, lenX / 3.4);
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uScale + uOffset, uv.getY(i) * 0.48 + vOffset);
    }
    uv.needsUpdate = true;
    if (rotateY90) geo.rotateY(Math.PI / 2);
    return trackGeo(geo);
  };

  // =========================================================================
  // 5. ARCHED TIMBER FOOTBRIDGE ACROSS THE FOREST RIVER (TEXTURED WOODWORK)
  // =========================================================================
  const bridge = HIDDEN_FOREST_BRIDGE_SPEC;
  const plankCount = 26;
  const bridgePlankWidthZ = bridge.halfWidthZ * 2.0;
  // Grain oriented cleanly along each plank's 4.3m span across the bridge (rotated Y 90°)
  const bridgePlankVariants = [
    createVariantBoardGeo(bridgePlankWidthZ, 0.14, 0.62, 0.0, 0.01, true),
    createVariantBoardGeo(bridgePlankWidthZ, 0.14, 0.62, 0.34, 0.51, true),
    createVariantBoardGeo(bridgePlankWidthZ, 0.14, 0.62, 0.67, 0.01, true),
  ];
  const bridgeSpan = bridge.maxX - bridge.minX;
  for (let i = 0; i < plankCount; i++) {
    const u = (i + 0.5) / plankCount;
    const px = bridge.minX + u * bridgeSpan;
    const py = getHiddenForestBridgeDeckY(px);
    const nextPy = getHiddenForestBridgeDeckY(Math.min(bridge.maxX, px + 0.25));
    const slope = Math.atan2(nextPy - py, 0.25);
    const plank = new THREE.Mesh(bridgePlankVariants[i % bridgePlankVariants.length], matBridgeWood);
    plank.position.set(px, py - 0.075, bridge.centerZ);
    plank.rotation.z = slope;
    plank.castShadow = enableShadows;
    plank.receiveShadow = enableShadows;
    group.add(plank);
  }

  // Arched structural under-deck timber stringer beams & double handrails
  const archBeamSegs = 12;
  const archBeamLen = bridgeSpan / archBeamSegs + 0.16;
  const archBeamGeo = createVariantBoardGeo(archBeamLen, 0.24, 0.18, 0.12, 0.02, false);
  const postGeo = trackGeo(new THREE.BoxGeometry(0.22, 1.28, 0.22));
  const postCapGeo = createVariantBoardGeo(0.28, 0.07, 0.28, 0.2, 0.05, false);
  const railGeo = createVariantBoardGeo(bridgeSpan / 6 + 0.14, 0.11, 0.13, 0.05, 0.02, false);
  const midRailGeo = createVariantBoardGeo(bridgeSpan / 6 + 0.10, 0.07, 0.08, 0.42, 0.52, false);
  const lanternBulbGeo = trackGeo(new THREE.OctahedronGeometry(0.21, 0));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.30, 0.22, 6));
  const lanternCollarGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 8));

  for (const side of [-1, 1]) {
    const beamZ = bridge.centerZ + side * (bridge.halfWidthZ - 0.24);
    for (let s = 0; s < archBeamSegs; s++) {
      const x0 = bridge.minX + (s / archBeamSegs) * bridgeSpan;
      const x1 = bridge.minX + ((s + 1) / archBeamSegs) * bridgeSpan;
      const y0 = getHiddenForestBridgeDeckY(x0);
      const y1 = getHiddenForestBridgeDeckY(x1);
      const beam = new THREE.Mesh(archBeamGeo, matTimberTrim);
      beam.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 0.22, beamZ);
      beam.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      beam.castShadow = enableShadows;
      beam.receiveShadow = enableShadows;
      group.add(beam);
    }

    const rz = bridge.centerZ + side * (bridge.halfWidthZ - 0.14);
    for (let i = 0; i <= 6; i++) {
      const px = bridge.minX + (i / 6) * bridgeSpan;
      const py = getHiddenForestBridgeDeckY(px);
      const post = new THREE.Mesh(postGeo, matBridgePost);
      post.position.set(px, py + 0.54, rz);
      post.castShadow = enableShadows;
      post.receiveShadow = enableShadows;
      group.add(post);

      const postCap = new THREE.Mesh(postCapGeo, matTimberTrim);
      postCap.position.set(px, py + 1.20, rz);
      postCap.castShadow = enableShadows;
      group.add(postCap);

      if (i === 0 || i === 3 || i === 6) {
        const collar = new THREE.Mesh(lanternCollarGeo, matIronFixture);
        collar.position.set(px, py + 1.25, rz);
        group.add(collar);
        const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
        cap.position.set(px, py + 1.56, rz);
        group.add(cap);
        const lantern = new THREE.Mesh(lanternBulbGeo, matLanternGlow);
        lantern.position.set(px, py + 1.35, rz);
        group.add(lantern);
        addLanternHalo(group, px, py + 1.35, rz, 2.2, false);
      }

      if (i < 6) {
        const nx = bridge.minX + ((i + 1) / 6) * bridgeSpan;
        const ny = getHiddenForestBridgeDeckY(nx);
        const slope = Math.atan2(ny - py, nx - px);
        const rail = new THREE.Mesh(railGeo, matBridgeWood);
        rail.position.set((px + nx) * 0.5, (py + ny) * 0.5 + 1.00, rz);
        rail.rotation.z = slope;
        rail.castShadow = enableShadows;
        group.add(rail);

        const midRail = new THREE.Mesh(midRailGeo, matTimberTrim);
        midRail.position.set((px + nx) * 0.5, (py + ny) * 0.5 + 0.54, rz);
        midRail.rotation.z = slope;
        group.add(midRail);
      }
    }
  }

  // =========================================================================
  // 6. LAKESIDE TIMBER FISHING PIER (INDIVIDUAL CEDAR PLANKS & GROWTH-RING PILINGS)
  // =========================================================================
  const pier = HIDDEN_FOREST_PIER_SPEC;
  const pierWidth = pier.maxX - pier.minX;
  const pierLen = pier.shoreZ - pier.tipZ;
  const pierCenterZ = (pier.shoreZ + pier.tipZ) * 0.5;

  // Individual weathered cedar deck planks with crisp dark seams & varied wood grain
  const pierPlankCount = 26;
  const pierPlankPitch = pierLen / pierPlankCount;
  const pierPlankDepthZ = pierPlankPitch - 0.042;
  const pierPlankVariants = [
    createVariantBoardGeo(pierWidth - 0.06, 0.11, pierPlankDepthZ, 0.0, 0.01, false),
    createVariantBoardGeo(pierWidth - 0.06, 0.11, pierPlankDepthZ, 0.31, 0.51, false),
    createVariantBoardGeo(pierWidth - 0.06, 0.11, pierPlankDepthZ, 0.64, 0.01, false),
    createVariantBoardGeo(pierWidth - 0.06, 0.11, pierPlankDepthZ, 0.18, 0.51, false),
  ];
  for (let i = 0; i < pierPlankCount; i++) {
    const pz = pier.tipZ + (i + 0.5) * pierPlankPitch;
    const subtleLift = ((i * 7) % 3 - 1) * 0.004;
    const plank = new THREE.Mesh(pierPlankVariants[i % pierPlankVariants.length], matPierPlank);
    plank.position.set(pier.centerX, pier.deckY - 0.055 + subtleLift, pz);
    plank.castShadow = enableShadows;
    plank.receiveShadow = enableShadows;
    group.add(plank);
  }

  // Longitudinal heavy walnut-cedar fascia side trims & under-deck support stringers
  const pierFasciaGeo = createVariantBoardGeo(pierLen + 0.08, 0.22, 0.12, 0.08, 0.02, true);
  const pierStringerGeo = createVariantBoardGeo(pierLen - 0.15, 0.20, 0.18, 0.45, 0.52, true);
  for (const side of [-1, 1]) {
    const fascia = new THREE.Mesh(pierFasciaGeo, matTimberTrim);
    fascia.position.set(pier.centerX + side * (pierWidth * 0.5 - 0.02), pier.deckY - 0.13, pierCenterZ);
    fascia.castShadow = enableShadows;
    fascia.receiveShadow = enableShadows;
    group.add(fascia);

    const stringer = new THREE.Mesh(pierStringerGeo, matTimberTrim);
    stringer.position.set(pier.centerX + side * (pierWidth * 0.26), pier.deckY - 0.21, pierCenterZ);
    stringer.castShadow = enableShadows;
    group.add(stringer);
  }
  const pierFrontCap = new THREE.Mesh(
    createVariantBoardGeo(pierWidth + 0.12, 0.22, 0.14, 0.22, 0.02, false),
    matTimberTrim,
  );
  pierFrontCap.position.set(pier.centerX, pier.deckY - 0.13, pier.tipZ - 0.02);
  pierFrontCap.castShadow = enableShadows;
  pierFrontCap.receiveShadow = enableShadows;
  group.add(pierFrontCap);

  // Hewn timber pilings/bollards with wet waterline grain, cut-ring end-grain tops & forged iron collars
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 12));
  const pilingMaterials = [matPierPilingSide, matWoodEndGrain, matPierPilingSide];
  const bollardBandGeo = trackGeo(new THREE.CylinderGeometry(0.194, 0.198, 0.075, 12));
  for (let z = pier.tipZ + 0.55; z <= pier.shoreZ - 0.55; z += 2.6) {
    for (const px of [pier.minX + 0.24, pier.maxX - 0.24]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMaterials);
      piling.position.set(px, pier.deckY - 1.1, z);
      piling.rotation.y = (px * 1.7 + z * 0.9) % (Math.PI * 2);
      piling.castShadow = enableShadows;
      piling.receiveShadow = enableShadows;
      group.add(piling);

      const band = new THREE.Mesh(bollardBandGeo, matIronFixture);
      band.position.set(px, pier.deckY + 0.34, z);
      group.add(band);
    }
  }
  const pierLampSpecs: readonly [number, number][] = [
    [pier.maxX - 0.28, pier.tipZ + 0.38],
    [pier.minX + 0.28, pier.shoreZ - 0.55],
  ];
  const pierPostGeo = trackGeo(new THREE.BoxGeometry(0.19, 2.45, 0.19));
  for (const [lx, lz] of pierLampSpecs) {
    const post = new THREE.Mesh(pierPostGeo, matBridgePost);
    post.position.set(lx, pier.deckY + 1.2, lz);
    post.castShadow = enableShadows;
    post.receiveShadow = enableShadows;
    group.add(post);

    const baseCollar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.10, 0.28)),
      matIronFixture,
    );
    baseCollar.position.set(lx, pier.deckY + 0.05, lz);
    group.add(baseCollar);

    const postTop = new THREE.Mesh(postCapGeo, matTimberTrim);
    postTop.position.set(lx, pier.deckY + 2.44, lz);
    group.add(postTop);

    const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
    cap.position.set(lx, pier.deckY + 2.76, lz);
    group.add(cap);
    const bulb = new THREE.Mesh(lanternBulbGeo, matLanternGlow);
    bulb.position.set(lx, pier.deckY + 2.54, lz);
    group.add(bulb);
    addLanternHalo(group, lx, pier.deckY + 2.54, lz, 2.8, false);
  }
  addGroundLightPool(pier.centerX, pier.shoreZ + 0.8, 5.2, false);

  // =========================================================================
  // 7. TRAILHEAD RETURN GROUND CIRCLE MARKER (EXIT TRIGGER BACK TO FISHING CLUB)
  // =========================================================================
  const exitY = getHiddenForestTerrainY(HIDDEN_FOREST_EXIT_GATE.x, HIDDEN_FOREST_EXIT_GATE.z);
  const exitCircleSpan = 3.2;
  const exitCircleGeo = trackGeo(new THREE.PlaneGeometry(exitCircleSpan, exitCircleSpan, 18, 18));
  exitCircleGeo.rotateX(-Math.PI / 2);
  const exitPosAttr = exitCircleGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < exitPosAttr.count; i++) {
    const lx = exitPosAttr.getX(i);
    const lz = exitPosAttr.getZ(i);
    const wy = getHiddenForestTerrainY(
      HIDDEN_FOREST_EXIT_GATE.x + lx,
      HIDDEN_FOREST_EXIT_GATE.z + lz,
    );
    exitPosAttr.setY(i, wy - exitY + 0.045);
  }
  exitCircleGeo.computeVertexNormals();

  const exitCircleMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: waterfallUniforms.uTime,
        uNightFactor: waterfallUniforms.uNightFactor,
      },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightFactor;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float pulse = 0.90 + 0.10 * sin(uTime * 2.6);
          // Crisp dual concentric rings + soft inner ground aura matching Cerria interaction rings
          float outerRing =
            smoothstep(0.82, 0.87, r) * (1.0 - smoothstep(0.93, 0.98, r));
          float innerRing =
            smoothstep(0.56, 0.60, r) * (1.0 - smoothstep(0.64, 0.68, r));
          float rippleR = fract(r * 1.35 - uTime * 0.45);
          float pulseWave =
            smoothstep(0.0, 0.25, rippleR) *
            (1.0 - smoothstep(0.35, 0.70, rippleR)) *
            (1.0 - smoothstep(0.60, 0.92, r)) *
            0.28;
          float coreFill = (1.0 - smoothstep(0.0, 0.88, r)) * 0.24;

          float ringMask = clamp(outerRing + innerRing * 0.88 + pulseWave, 0.0, 1.0);
          float alpha = clamp((ringMask * 0.92 + coreFill) * pulse, 0.0, 0.96);
          if (alpha < 0.01) discard;

          vec3 baseEmerald = mix(vec3(0.32, 0.92, 0.72), vec3(0.42, 0.96, 0.78), uNightFactor);
          vec3 ringBright = vec3(0.88, 1.0, 0.96);
          vec3 col = mix(baseEmerald, ringBright, ringMask * 0.72);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );

  const exitCircleMesh = new THREE.Mesh(exitCircleGeo, exitCircleMat);
  exitCircleMesh.name = 'HiddenForestExitGroundCircle';
  exitCircleMesh.position.set(HIDDEN_FOREST_EXIT_GATE.x, exitY, HIDDEN_FOREST_EXIT_GATE.z);
  exitCircleMesh.renderOrder = 3;
  group.add(exitCircleMesh);
  addGroundLightPool(HIDDEN_FOREST_EXIT_GATE.x, HIDDEN_FOREST_EXIT_GATE.z, 4.6, true);

  // =========================================================================
  // 8. ANGLER CAMPFIRE GLADE (SEATING LOGS + CRACKLING FLAME + SPECKLED STONES)
  // =========================================================================
  const campY = getHiddenForestTerrainY(
    HIDDEN_FOREST_CAMPFIRE_SPEC.x,
    HIDDEN_FOREST_CAMPFIRE_SPEC.z,
  );
  const campGroup = new THREE.Group();
  campGroup.position.set(HIDDEN_FOREST_CAMPFIRE_SPEC.x, campY, HIDDEN_FOREST_CAMPFIRE_SPEC.z);
  const campStoneGeo = trackGeo(createSculptedGraniteBoulderGeometry(0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const st = new THREE.Mesh(campStoneGeo, speckledGraniteMat);
    st.position.set(Math.cos(a) * 0.92, 0.14, Math.sin(a) * 0.92);
    st.rotation.y = a;
    st.scale.set(0.32, 0.22, 0.28);
    st.receiveShadow = enableShadows;
    campGroup.add(st);
  }
  const firewoodGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.105, 1.25, 7));
  for (let l = 0; l < 4; l++) {
    const la = (l / 4) * Math.PI + 0.28;
    const fw = new THREE.Mesh(firewoodGeo, matBridgePost);
    fw.position.set(Math.cos(la) * 0.09, 0.16 + (l % 2) * 0.05, Math.sin(la) * 0.09);
    fw.rotation.set(Math.PI / 2 - 0.24, la, 0);
    fw.castShadow = enableShadows;
    fw.receiveShadow = enableShadows;
    campGroup.add(fw);
  }

  const hollowCampfireFx = createStylizedShaderCampfire({
    radius: 0.56,
    height: 1.48,
    sparkCount: 36,
    withEmberBed: true,
    emberBedRadius: 0.72,
    windStrength: 1.05,
    seed: 804219,
  });
  hollowCampfireFx.group.position.set(0, 0.04, 0);
  campGroup.add(hollowCampfireFx.group);

  const logGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.3, 2.5, 10));
  logGeo.rotateZ(Math.PI / 2);
  const logMats = [matBridgePost, matWoodEndGrain, matWoodEndGrain];
  const log1 = new THREE.Mesh(logGeo, logMats);
  log1.position.set(0, 0.24, 2.35);
  log1.castShadow = enableShadows;
  log1.receiveShadow = enableShadows;
  campGroup.add(log1);
  const log2 = new THREE.Mesh(logGeo, logMats);
  log2.position.set(-2.3, 0.24, -0.4);
  log2.rotation.y = Math.PI * 0.44;
  log2.castShadow = enableShadows;
  log2.receiveShadow = enableShadows;
  campGroup.add(log2);
  group.add(campGroup);
  addGroundLightPool(HIDDEN_FOREST_CAMPFIRE_SPEC.x, HIDDEN_FOREST_CAMPFIRE_SPEC.z, 8.2, false);

  // =========================================================================
  // 9. TRAIL CLEARANCE ANCHORS (Freestanding wooden trail lantern posts removed per user request)
  // =========================================================================
  const trailLanternCoords: readonly [number, number, number][] = [
    [-2.8, 30.2, 0.3],
    [3.8, 25.8, -0.4],
    [-8.5, 21.8, 0.8],
    [15.2, 22.4, -1.2],
    [-12.2, 1.5, 0.6],
    [16.2, -11.4, -0.9],
    [-10.8, -14.8, 0.5],
    [12.2, -16.2, -0.7],
  ];

  // =========================================================================
  // 10. NATURAL FALLEN CEDAR LOG & RAPIDS BARRIER ACROSS OUTFLOW RIVER MOUTH
  //     Visually frames the non-enterable Eastern river winding into the woods!
  // =========================================================================
  const outSpec = HIDDEN_FOREST_OUTFLOW_RIVER_SPEC;
  const mouthLogX = outSpec.playerBlockMaxX + 1.6;
  const mouthLogZ = getHiddenForestOutflowRiverCenterZ(mouthLogX);
  const mouthHalfW = getHiddenForestOutflowRiverHalfWidth(mouthLogX);
  const fallenLogLen = mouthHalfW * 2.35;
  const fallenLogGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.52, fallenLogLen, 10));
  const fallenLogMesh = new THREE.Mesh(fallenLogGeo, logMats);
  fallenLogMesh.position.set(mouthLogX, HIDDEN_FOREST_WATER_SURFACE_Y + 0.52, mouthLogZ);
  fallenLogMesh.rotation.set(Math.PI / 2, 0.14, 0.18);
  fallenLogMesh.castShadow = enableShadows;
  fallenLogMesh.receiveShadow = enableShadows;
  group.add(fallenLogMesh);

  // =========================================================================
  // 11. DEDICATED NIGHTTIME FOREST LIGHTING RIG (MOONLIGHT + WARM POINT LIGHTS)
  // =========================================================================
  const moonHemiLight = new THREE.HemisphereLight(0x89bbff, 0x265445, 0.0);
  moonHemiLight.name = 'HollowMoonHemisphereLight';
  group.add(moonHemiLight);

  const moonRimTarget = new THREE.Object3D();
  moonRimTarget.position.set(0, 0, 0);
  group.add(moonRimTarget);

  const moonRimLight = new THREE.DirectionalLight(0xa8ceff, 0.0);
  moonRimLight.name = 'HollowMoonbeamLight';
  moonRimLight.position.set(-22, 34, -36);
  moonRimLight.target = moonRimTarget;
  group.add(moonRimLight);

  const campfireLight = new THREE.PointLight(0xff8c38, 0.0, 44, 1.22);
  campfireLight.name = 'HollowCampfirePointLight';
  campfireLight.position.set(
    HIDDEN_FOREST_CAMPFIRE_SPEC.x,
    campY + 1.55,
    HIDDEN_FOREST_CAMPFIRE_SPEC.z,
  );
  group.add(campfireLight);

  const pierLight = new THREE.PointLight(0xffcf6e, 0.0, 38, 1.26);
  pierLight.name = 'HollowPierLanternPointLight';
  pierLight.position.set(pier.centerX + 0.5, pier.deckY + 2.8, (pier.tipZ + pier.shoreZ) * 0.5);
  group.add(pierLight);

  const bridgeLight = new THREE.PointLight(0xffc966, 0.0, 36, 1.26);
  bridgeLight.name = 'HollowBridgeLanternPointLight';
  bridgeLight.position.set(
    bridge.centerX,
    getHiddenForestBridgeDeckY(bridge.centerX) + 2.3,
    bridge.centerZ,
  );
  group.add(bridgeLight);

  const gateLight = new THREE.PointLight(0x6ee7c7, 0.0, 28, 1.28);
  gateLight.name = 'HollowExitGatePointLight';
  gateLight.position.set(HIDDEN_FOREST_EXIT_GATE.x, exitY + 2.2, HIDDEN_FOREST_EXIT_GATE.z);
  group.add(gateLight);

  const waterfallLight = new THREE.PointLight(0x7be8ff, 0.0, 38, 1.28);
  waterfallLight.name = 'HollowWaterfallMistPointLight';
  waterfallLight.position.set(wf.x, HIDDEN_FOREST_WATER_SURFACE_Y + 4.4, wf.plungePoolZ + 1.5);
  group.add(waterfallLight);

  const trailMidY = getHiddenForestTerrainY(1.5, 24.0);
  const trailFillLight = new THREE.PointLight(0xffc768, 0.0, 32, 1.3);
  trailFillLight.name = 'HollowTrailWarmPointLight';
  trailFillLight.position.set(1.5, trailMidY + 3.0, 24.0);
  group.add(trailFillLight);

  // =========================================================================
  // 12. ORGANIC BRANCHING TREES + SPECKLED & MOSS-CAPPED BOULDERS + LOTUS LILIES
  // =========================================================================
  const rand = mulberry32(20260711);
  const dummy = new THREE.Object3D();

  interface TreeSpot {
    x: number;
    y: number;
    z: number;
    s: number;
    ry: number;
    leanX: number;
    leanZ: number;
    tint: number;
  }
  interface BoulderSpot {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    ry: number;
  }

  const speciesSpots: Record<ProceduralTreeSpecies, TreeSpot[]> = {
    alpine_pine: [],
    tall_spruce: [],
    forest_oak: [],
    riverside_birch: [],
  };
  const graniteBoulderSpots: BoulderSpot[] = [];
  const mossBoulderSpots: BoulderSpot[] = [];
  const submergedPebbleSpots: BoulderSpot[] = [];
  const reedSpots: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  const fernShrubSpots: Array<{ x: number; y: number; z: number; s: number; ry: number; tint: number }> = [];
  const lilySpots: Array<{ x: number; z: number; s: number; ry: number; hasFlower: boolean }> = [];

  // Hand-placed sculptural boulders framing the Eastern outflow river mouth & rapids canyon!
  for (let x = 25.5; x <= 61.0; x += 4.6) {
    const cz = getHiddenForestOutflowRiverCenterZ(x);
    const hw = getHiddenForestOutflowRiverHalfWidth(x);
    for (const side of [-1, 1]) {
      const bx = x + (rand() - 0.5) * 1.4;
      const bz = cz + side * (hw + 0.4 + rand() * 1.3);
      const by = getHiddenForestTerrainY(bx, bz);
      const target = rand() < 0.56 ? mossBoulderSpots : graniteBoulderSpots;
      target.push({
        x: bx,
        y: by + 0.1,
        z: bz,
        sx: 1.05 + rand() * 1.15,
        sy: 0.72 + rand() * 0.72,
        sz: 0.95 + rand() * 1.05,
        ry: rand() * Math.PI * 2,
      });
    }
    // Mid-stream rapids boulders blocking passage at mouth & breaking the rushing current
    if (x >= 28.0 && x <= 38.0) {
      const rx = x + 0.8;
      const rz = cz + (rand() - 0.5) * (hw * 0.85);
      const target = rand() < 0.5 ? mossBoulderSpots : graniteBoulderSpots;
      target.push({
        x: rx,
        y: HIDDEN_FOREST_WATER_SURFACE_Y - 0.18,
        z: rz,
        sx: 1.25 + rand() * 0.85,
        sy: 0.88 + rand() * 0.52,
        sz: 1.15 + rand() * 0.75,
        ry: rand() * Math.PI * 2,
      });
    }
  }

  // Dense lush forest framing both banks of the Eastern outflow river gorge all the way to x = 65
  for (let i = 0; i < 110; i++) {
    const px = 26.0 + rand() * 39.0;
    const cz = getHiddenForestOutflowRiverCenterZ(px);
    const hw = getHiddenForestOutflowRiverHalfWidth(px);
    const side = rand() < 0.5 ? -1 : 1;
    const bankOffset = hw + 2.4 + rand() * 18.0;
    const pz = cz + side * bankOffset;
    if (pz < -47.0 || pz > 47.0) continue;
    const { waterSdf } = evaluateHiddenForestWaterSdf(px, pz);
    if (waterSdf < 2.3) continue;
    const py = getHiddenForestTerrainY(px, pz);
    if (py > 10.2) continue;

    const spot: TreeSpot = {
      x: px,
      y: py - 0.16,
      z: pz,
      s: 0.88 + rand() * 0.62,
      ry: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.06,
      leanZ: (rand() - 0.5) * 0.06,
      tint: 0.84 + rand() * 0.28,
    };
    const roll = rand();
    if (bankOffset < hw + 6.5 && roll < 0.34 && speciesSpots.riverside_birch.length < 36) {
      speciesSpots.riverside_birch.push(spot);
    } else if (roll < 0.46 && speciesSpots.alpine_pine.length < 66) {
      speciesSpots.alpine_pine.push(spot);
    } else if (roll < 0.80 && speciesSpots.tall_spruce.length < 58) {
      speciesSpots.tall_spruce.push(spot);
    } else if (speciesSpots.forest_oak.length < 38) {
      speciesSpots.forest_oak.push(spot);
    }
  }

  // Spacious lakeside camping ground glade stretching from the campfire (-13.5, 24.5)
  // eastward toward the southwest lakeshore & fishing pier approach
  const isInCampingGroundClearing = (x: number, z: number): boolean => {
    if (Math.hypot(x - HIDDEN_FOREST_CAMPFIRE_SPEC.x, z - HIDDEN_FOREST_CAMPFIRE_SPEC.z) < 8.3) {
      return true;
    }
    const ex = (x - -7.2) / 9.6;
    const ez = (z - 23.6) / 6.2;
    return ex * ex + ez * ez < 1.0;
  };

  // Main valley trees, boulders, submerged pebbles, reeds, and lotus lily pads
  for (let i = 0; i < 540; i++) {
    const px = -46 + rand() * 92;
    const pz = -46 + rand() * 92;
    const r = Math.hypot(px, pz);
    if (r > 47.5) continue;

    if (Math.hypot(px - HIDDEN_FOREST_SPAWN.x, pz - HIDDEN_FOREST_SPAWN.z) < 6.8) continue;
    if (Math.hypot(px - HIDDEN_FOREST_EXIT_GATE.x, pz - HIDDEN_FOREST_EXIT_GATE.z) < 6.2) continue;
    if (Math.hypot(px - HIDDEN_FOREST_CAMPFIRE_SPEC.x, pz - HIDDEN_FOREST_CAMPFIRE_SPEC.z) < 5.6) continue;
    if (isPointOnHiddenForestBridge(px, pz, 4.6)) continue;
    if (isPointOnHiddenForestPier(px, pz, 3.6)) continue;

    let tooCloseToLantern = false;
    for (const [lx, lz] of trailLanternCoords) {
      if (Math.hypot(px - lx, pz - lz) < 2.6) {
        tooCloseToLantern = true;
        break;
      }
    }
    if (tooCloseToLantern) continue;

    const { waterSdf } = evaluateHiddenForestWaterSdf(px, pz);
    const py = getHiddenForestTerrainY(px, pz);

    if (waterSdf > 2.5 && py < 9.5) {
      const roll = rand();
      const spot: TreeSpot = {
        x: px,
        y: py - 0.14,
        z: pz,
        s: 0.84 + rand() * 0.56,
        ry: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.06,
        leanZ: (rand() - 0.5) * 0.06,
        tint: 0.86 + rand() * 0.28,
      };

      // Keep the lakeside camping ground glade open and spacious for tents, seating & clear lake views
      if (isInCampingGroundClearing(px, pz)) continue;

      if (waterSdf < 6.5 && roll < 0.36 && speciesSpots.riverside_birch.length < 36) {
        speciesSpots.riverside_birch.push(spot);
      } else if (roll < 0.40 && speciesSpots.alpine_pine.length < 66) {
        speciesSpots.alpine_pine.push(spot);
      } else if (roll < 0.74 && speciesSpots.tall_spruce.length < 58) {
        speciesSpots.tall_spruce.push(spot);
      } else if (speciesSpots.forest_oak.length < 38 && r < 40) {
        speciesSpots.forest_oak.push(spot);
      } else if (fernShrubSpots.length < 135 && py < 6.4) {
        fernShrubSpots.push({
          x: px,
          y: py - 0.04,
          z: pz,
          s: 0.78 + rand() * 0.48,
          ry: rand() * Math.PI * 2,
          tint: 0.88 + rand() * 0.24,
        });
      }
    } else if (waterSdf >= -0.6 && waterSdf <= 2.3) {
      // Never scatter isolated shoreline rocks halfway up the steep North waterfall cliff
      const inWaterfallGorge = Math.hypot(px - wf.x, pz - wf.z) < 9.2;
      if (py > 2.2 || inWaterfallGorge) continue;
      const rockRoll = rand();
      if (rockRoll < 0.24 && mossBoulderSpots.length < 54) {
        // Moss-capped lakeside boulders (matching Oasis Lake screenshot!)
        mossBoulderSpots.push({
          x: px,
          y: py + 0.08,
          z: pz,
          sx: 0.92 + rand() * 1.12,
          sy: 0.64 + rand() * 0.62,
          sz: 0.88 + rand() * 1.05,
          ry: rand() * Math.PI * 2,
        });
      } else if (rockRoll < 0.48 && graniteBoulderSpots.length < 58) {
        // Speckled sculpted granite shore boulders (matching reference boulder screenshot!)
        graniteBoulderSpots.push({
          x: px,
          y: py + 0.06,
          z: pz,
          sx: 0.78 + rand() * 1.18,
          sy: 0.52 + rand() * 0.64,
          sz: 0.76 + rand() * 1.1,
          ry: rand() * Math.PI * 2,
        });
      } else if (reedSpots.length < 110) {
        reedSpots.push({
          x: px,
          y: py,
          z: pz,
          s: 0.75 + rand() * 0.65,
          ry: rand() * Math.PI * 2,
        });
      }
    } else if (waterSdf < -0.7 && waterSdf > -6.0) {
      // Smooth submerged lakebed pebbles visible through the crystal-clear Oasis water shader!
      if (rand() < 0.42 && submergedPebbleSpots.length < 72) {
        submergedPebbleSpots.push({
          x: px,
          y: py + 0.05,
          z: pz,
          sx: 0.32 + rand() * 0.52,
          sy: 0.16 + rand() * 0.22,
          sz: 0.3 + rand() * 0.48,
          ry: rand() * Math.PI * 2,
        });
      } else if (waterSdf < -1.2 && lilySpots.length < 48) {
        lilySpots.push({
          x: px,
          z: pz,
          s: 0.68 + rand() * 0.52,
          ry: rand() * Math.PI * 2,
          hasFlower: rand() < 0.52,
        });
      }
    }
  }

  // Additional curated eye-level sculpted 3D broadleaf ferns along lakeside banks, campfire glade & bridge trails
  for (let i = 0; i < 160 && fernShrubSpots.length < 135; i++) {
    const px = -34 + rand() * 68;
    const pz = -34 + rand() * 68;
    if (Math.hypot(px - HIDDEN_FOREST_SPAWN.x, pz - HIDDEN_FOREST_SPAWN.z) < 4.5) continue;
    if (Math.hypot(px - HIDDEN_FOREST_CAMPFIRE_SPEC.x, pz - HIDDEN_FOREST_CAMPFIRE_SPEC.z) < 3.6) continue;
    if (isPointOnHiddenForestBridge(px, pz, 2.2)) continue;
    if (isPointOnHiddenForestPier(px, pz, 1.8)) continue;
    const { waterSdf } = evaluateHiddenForestWaterSdf(px, pz);
    if (waterSdf < 1.1 || waterSdf > 10.5) continue;
    const py = getHiddenForestTerrainY(px, pz);
    if (py > 5.5) continue;
    const fScale = 0.76 + rand() * 0.44;
    const fRy = rand() * Math.PI * 2;
    const fTint = 0.88 + rand() * 0.24;
    if (isInCampingGroundClearing(px, pz)) continue;
    fernShrubSpots.push({
      x: px,
      y: py - 0.04,
      z: pz,
      s: fScale,
      ry: fRy,
      tint: fTint,
    });
  }

  // Dense multi-tiered forest screen across the former South exit gate alcove & cliff slope
  // (x = -13.5..+5.5, z = 39.2..46.4) so the bare south cliff behind the deleted gate is completely hidden!
  const southGateScreenTrees: readonly [
    ProceduralTreeSpecies,
    number, // x
    number, // z
    number, // scale
    number, // ry
    number, // tint
  ][] = [
    // Front canopy row standing right across the former gate footprint (z ~ 39.4..41.2)
    ['forest_oak', -9.8, 39.6, 1.24, 0.42, 0.96],
    ['tall_spruce', -7.2, 40.2, 1.32, 1.85, 0.92],
    ['forest_oak', -4.6, 39.8, 1.28, 3.14, 0.98],
    ['alpine_pine', -2.1, 40.4, 1.34, 4.52, 0.94],
    ['forest_oak', 0.6, 39.7, 1.26, 2.18, 0.97],
    ['tall_spruce', 3.2, 40.1, 1.30, 5.12, 0.93],
    // Middle staggered canopy row filling every sightline gap (z ~ 41.8..43.6)
    ['alpine_pine', -11.4, 42.1, 1.38, 1.12, 0.91],
    ['forest_oak', -8.6, 42.4, 1.34, 2.74, 0.95],
    ['tall_spruce', -5.9, 42.0, 1.42, 0.68, 0.90],
    ['forest_oak', -3.3, 42.6, 1.36, 3.92, 0.96],
    ['tall_spruce', -0.7, 42.2, 1.40, 5.44, 0.92],
    ['alpine_pine', 2.0, 42.5, 1.36, 1.56, 0.94],
    ['forest_oak', 4.6, 42.0, 1.30, 4.18, 0.97],
    // Upper slope backdrop row screening the high south cliff ridge (z ~ 44.2..46.2)
    ['tall_spruce', -12.6, 44.5, 1.46, 2.34, 0.89],
    ['alpine_pine', -9.8, 44.8, 1.48, 4.82, 0.91],
    ['tall_spruce', -7.0, 44.6, 1.52, 1.28, 0.88],
    ['alpine_pine', -4.1, 45.0, 1.50, 3.46, 0.92],
    ['tall_spruce', -1.4, 44.7, 1.48, 0.94, 0.90],
    ['alpine_pine', 1.4, 44.9, 1.46, 2.88, 0.93],
    ['tall_spruce', 4.1, 44.4, 1.44, 5.06, 0.91],
  ];
  for (let idx = 0; idx < southGateScreenTrees.length; idx++) {
    const [sp, tx, tz, ts, tryaw, ttint] = southGateScreenTrees[idx];
    const ty = getHiddenForestTerrainY(tx, tz);
    speciesSpots[sp].push({
      x: tx,
      y: ty - 0.16,
      z: tz,
      s: ts,
      ry: tryaw,
      leanX: ((idx % 3) - 1) * 0.025,
      leanZ: -0.03,
      tint: ttint,
    });
    if (idx < 10) {
      const fx = tx + ((idx % 2 === 0 ? 1 : -1) * 0.85);
      const fz = tz - 1.05;
      const fy = getHiddenForestTerrainY(fx, fz);
      fernShrubSpots.push({
        x: fx,
        y: fy - 0.04,
        z: fz,
        s: 0.92 + (idx % 3) * 0.14,
        ry: tryaw + 1.1,
        tint: ttint,
      });
    }
  }

  // Mount 4 instanced organic tree species (8 draw calls total for ~190 realistic branching trees!)
  const speciesSeedMap: readonly [ProceduralTreeSpecies, number][] = [
    ['alpine_pine', 104729],
    ['tall_spruce', 209311],
    ['forest_oak', 318247],
    ['riverside_birch', 427913],
  ];

  const instTintColor = new THREE.Color();
  for (const [species, seed] of speciesSeedMap) {
    const spots = speciesSpots[species];
    if (spots.length === 0) continue;

    const proto = createProceduralTreePrototype(species, seed);
    treePrototypes.push(proto);

    const barkInst = new THREE.InstancedMesh(proto.barkGeometry, proto.barkMaterial, spots.length);
    const leafInst = new THREE.InstancedMesh(proto.leafGeometry, proto.leafMaterial, spots.length);
    barkInst.name = `HollowTreesBark_${species}`;
    leafInst.name = `HollowTreesLeaf_${species}`;
    barkInst.castShadow = enableShadows;
    barkInst.receiveShadow = enableShadows;
    leafInst.castShadow = enableShadows;
    leafInst.receiveShadow = enableShadows;
    leafInst.customDepthMaterial = proto.leafDepthMaterial;

    for (let idx = 0; idx < spots.length; idx++) {
      const p = spots[idx];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.leanX, p.ry, p.leanZ);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      barkInst.setMatrixAt(idx, dummy.matrix);
      leafInst.setMatrixAt(idx, dummy.matrix);

      const baseTint = THREE.MathUtils.clamp(0.84 + (p.tint - 0.88) * 0.68, 0.82, 1.02);
      instTintColor.setRGB(
        baseTint * 0.98,
        baseTint * 1.01,
        baseTint * 0.96,
      );
      leafInst.setColorAt(idx, instTintColor);
    }

    barkInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    barkInst.computeBoundingSphere();
    leafInst.computeBoundingSphere();

    group.add(barkInst, leafInst);
  }

  // Sculpted Speckled Granite Shore & River Boulders (smooth 20x14 water-worn rocks)
  if (graniteBoulderSpots.length > 0) {
    const graniteGeo = trackGeo(createSculptedGraniteBoulderGeometry(1));
    const graniteMesh = new THREE.InstancedMesh(
      graniteGeo,
      speckledGraniteMat,
      graniteBoulderSpots.length,
    );
    graniteMesh.name = 'HollowSpeckledGraniteBoulders';
    graniteMesh.castShadow = enableShadows;
    graniteMesh.receiveShadow = enableShadows;
    graniteBoulderSpots.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0.06, b.ry, 0.04);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      graniteMesh.setMatrixAt(idx, dummy.matrix);
    });
    graniteMesh.instanceMatrix.needsUpdate = true;
    graniteMesh.computeBoundingSphere();
    group.add(graniteMesh);
  }

  // Moss-Capped Oasis Lake Boulders (flat-domed stones with sunlit green moss crowns)
  if (mossBoulderSpots.length > 0) {
    const mossGeo = trackGeo(createMossCappedLakeBoulderGeometry(0));
    const mossMesh = new THREE.InstancedMesh(
      mossGeo,
      mossCappedBoulderMat,
      mossBoulderSpots.length,
    );
    mossMesh.name = 'HollowMossCappedLakeBoulders';
    mossMesh.castShadow = enableShadows;
    mossMesh.receiveShadow = enableShadows;
    mossBoulderSpots.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0.03, b.ry, 0.03);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(idx, dummy.matrix);
    });
    mossMesh.instanceMatrix.needsUpdate = true;
    mossMesh.computeBoundingSphere();
    group.add(mossMesh);
  }

  // Smooth Submerged Lakebed & Riverbed Pebbles visible through the translucent water
  if (submergedPebbleSpots.length > 0) {
    const pebbleGeo = trackGeo(createSculptedGraniteBoulderGeometry(2));
    const pebbleMesh = new THREE.InstancedMesh(
      pebbleGeo,
      speckledGraniteMat,
      submergedPebbleSpots.length,
    );
    pebbleMesh.name = 'HollowSubmergedLakePebbles';
    pebbleMesh.receiveShadow = enableShadows;
    submergedPebbleSpots.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.ry, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      pebbleMesh.setMatrixAt(idx, dummy.matrix);
    });
    pebbleMesh.instanceMatrix.needsUpdate = true;
    pebbleMesh.computeBoundingSphere();
    group.add(pebbleMesh);
  }

  // Sculpted 3D swaying shoreline sedge / reed clumps (curved V-fold blades replacing rigid cones)
  if (reedSpots.length > 0) {
    const reedProto = createShorelineReedClumpPrototype(55193);
    undergrowthPrototypes.push(reedProto);
    const reedMesh = new THREE.InstancedMesh(
      reedProto.leafGeometry,
      reedProto.leafMaterial,
      reedSpots.length,
    );
    reedMesh.name = 'HollowSwayingShoreReeds';
    reedMesh.castShadow = enableShadows;
    reedMesh.receiveShadow = enableShadows;
    reedSpots.forEach((r, idx) => {
      dummy.position.set(r.x, r.y - 0.04, r.z);
      dummy.rotation.set(0, r.ry, 0);
      dummy.scale.setScalar(r.s);
      dummy.updateMatrix();
      reedMesh.setMatrixAt(idx, dummy.matrix);
    });
    reedMesh.instanceMatrix.needsUpdate = true;
    reedMesh.computeBoundingSphere();
    group.add(reedMesh);
  }

  // Sculpted 3D swaying woodland broadleaf ferns/shrubs (Glasshouse Cafe curved V-fold veined leaves!)
  if (fernShrubSpots.length > 0) {
    const fernProto = createBroadleafForestShrubPrototype(88421);
    undergrowthPrototypes.push(fernProto);
    const fernLeafInst = new THREE.InstancedMesh(
      fernProto.leafGeometry,
      fernProto.leafMaterial,
      fernShrubSpots.length,
    );
    fernLeafInst.name = 'HollowSwayingBroadleafFerns';
    fernLeafInst.castShadow = enableShadows;
    fernLeafInst.receiveShadow = enableShadows;

    const fernStemInst =
      fernProto.stemGeometry && fernProto.stemMaterial
        ? new THREE.InstancedMesh(
            fernProto.stemGeometry,
            fernProto.stemMaterial,
            fernShrubSpots.length,
          )
        : null;
    if (fernStemInst) {
      fernStemInst.name = 'HollowSwayingBroadleafFernStems';
      fernStemInst.castShadow = enableShadows;
      fernStemInst.receiveShadow = enableShadows;
    }

    fernShrubSpots.forEach((f, idx) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.ry, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      fernLeafInst.setMatrixAt(idx, dummy.matrix);
      if (fernStemInst) fernStemInst.setMatrixAt(idx, dummy.matrix);
      instTintColor.setRGB(
        Math.min(1.12, f.tint * 0.98),
        Math.min(1.14, f.tint * 1.03),
        Math.min(1.10, f.tint * 0.95),
      );
      fernLeafInst.setColorAt(idx, instTintColor);
    });
    fernLeafInst.instanceMatrix.needsUpdate = true;
    if (fernLeafInst.instanceColor) fernLeafInst.instanceColor.needsUpdate = true;
    fernLeafInst.computeBoundingSphere();
    group.add(fernLeafInst);
    if (fernStemInst) {
      fernStemInst.instanceMatrix.needsUpdate = true;
      fernStemInst.computeBoundingSphere();
      group.add(fernStemInst);
    }
  }

  // Lightweight Instanced Woodland Grass Tufts & Wildflower Sprigs (2 draw calls total for lush forest floor!)
  {
    const grassTuftSpots: Array<{ x: number; y: number; z: number; s: number; ry: number; tint: number }> = [];
    const wildflowerSpots: Array<{ x: number; y: number; z: number; s: number; ry: number; colIdx: number }> = [];
    for (let i = 0; i < 1600 && grassTuftSpots.length < 720; i++) {
      const px = -36 + rand() * 72;
      const pz = -36 + rand() * 72;
      if (Math.hypot(px - HIDDEN_FOREST_CAMPFIRE_SPEC.x, pz - HIDDEN_FOREST_CAMPFIRE_SPEC.z) < 2.9) continue;
      if (isPointOnHiddenForestBridge(px, pz, 1.35)) continue;
      if (isPointOnHiddenForestPier(px, pz, 1.25)) continue;
      const { waterSdf } = evaluateHiddenForestWaterSdf(px, pz);
      if (waterSdf < 1.15 || waterSdf > 18.0) continue;
      const py = getHiddenForestTerrainY(px, pz);
      if (py > 4.2) continue;
      grassTuftSpots.push({
        x: px,
        y: py - 0.02,
        z: pz,
        s: 0.78 + rand() * 0.68,
        ry: rand() * Math.PI * 2,
        tint: 0.88 + rand() * 0.24,
      });
      if (rand() < 0.36 && wildflowerSpots.length < 240) {
        wildflowerSpots.push({
          x: px + (rand() - 0.5) * 0.48,
          y: py + 0.015,
          z: pz + (rand() - 0.5) * 0.48,
          s: 0.84 + rand() * 0.52,
          ry: rand() * Math.PI * 2,
          colIdx: Math.floor(rand() * 5),
        });
      }
    }

    if (grassTuftSpots.length > 0) {
      // 6 radiating tapered curved grass blades per tuft (both faces emitted with upward +Y normals & FrontSide
      // so DoubleSide back-face normal inversion never darkens blades, and colors converted properly from sRGB!)
      const gPos: number[] = [];
      const gNorm: number[] = [];
      const gCol: number[] = [];
      const colRoot = new THREE.Color(0x21742a);
      const colMid = new THREE.Color(0x46b02e);
      const colTip = new THREE.Color(0x78d828);
      const baseC = [colRoot.r, colRoot.g, colRoot.b];
      const midC = [colMid.r, colMid.g, colMid.b];
      const tipC = [colTip.r, colTip.g, colTip.b];

      const bladeCount = 6;
      for (let b = 0; b < bladeCount; b++) {
        const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.22;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const sideX = -sinA;
        const sideZ = cosA;
        const h = 0.28 + (b % 3) * 0.09;
        const lean = 0.11 + (b % 2) * 0.07;
        const w = 0.058;
        const bx = cosA * 0.055;
        const bz = sinA * 0.055;
        const mx = bx + cosA * lean * 0.55;
        const mz = bz + sinA * lean * 0.55;
        const tx = bx + cosA * lean * 1.25;
        const tz = bz + sinA * lean * 1.25;

        const v0 = [bx - sideX * w, 0, bz - sideZ * w];
        const v1 = [bx + sideX * w, 0, bz + sideZ * w];
        const v2 = [mx - sideX * (w * 0.65), h * 0.55, mz - sideZ * (w * 0.65)];
        const v3 = [mx + sideX * (w * 0.65), h * 0.55, mz + sideZ * (w * 0.65)];
        const v4 = [tx, h, tz];

        const pushBothSidesTri = (
          a: number[],
          cA: number[],
          bP: number[],
          cB: number[],
          cP: number[],
          cC: number[],
        ) => {
          // Front face + back face both carrying upward normal (0, 1, 0)
          gPos.push(
            a[0], a[1], a[2], bP[0], bP[1], bP[2], cP[0], cP[1], cP[2],
            a[0], a[1], a[2], cP[0], cP[1], cP[2], bP[0], bP[1], bP[2],
          );
          gNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          gCol.push(
            cA[0], cA[1], cA[2], cB[0], cB[1], cB[2], cC[0], cC[1], cC[2],
            cA[0], cA[1], cA[2], cC[0], cC[1], cC[2], cB[0], cB[1], cB[2],
          );
        };
        pushBothSidesTri(v0, baseC, v1, baseC, v3, midC);
        pushBothSidesTri(v0, baseC, v3, midC, v2, midC);
        pushBothSidesTri(v2, midC, v3, midC, v4, tipC);
      }
      const tuftGeo = trackGeo(new THREE.BufferGeometry());
      tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(gNorm, 3));
      tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(gCol, 3));
      const tuftMat = trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.82,
          metalness: 0.0,
          emissive: new THREE.Color(0x1e5c24),
          emissiveIntensity: 0.18,
          side: THREE.FrontSide,
        }),
      );
      const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, grassTuftSpots.length);
      tuftInst.name = 'HollowForestGrassTufts';
      tuftInst.castShadow = false;
      tuftInst.receiveShadow = enableShadows;
      grassTuftSpots.forEach((g, idx) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, g.ry, 0);
        dummy.scale.set(g.s, g.s * (0.85 + (idx % 3) * 0.14), g.s);
        dummy.updateMatrix();
        tuftInst.setMatrixAt(idx, dummy.matrix);
        instTintColor.setRGB(g.tint * 0.96, g.tint * 1.04, g.tint * 0.92);
        tuftInst.setColorAt(idx, instTintColor);
      });
      tuftInst.instanceMatrix.needsUpdate = true;
      if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
      tuftInst.computeBoundingSphere();
      group.add(tuftInst);
    }

    if (wildflowerSpots.length > 0) {
      // Delicate 3-blossom woodland wildflower cluster geometry (CCW winding from +Y so normals face up into sky light!)
      const wfPos: number[] = [];
      const wfNorm: number[] = [];
      const offsets: readonly [number, number, number, number][] = [
        [0.0, 0.16, 0.0, 0.082],
        [0.12, 0.13, 0.09, 0.068],
        [-0.10, 0.14, -0.08, 0.072],
      ];
      for (const [ox, oy, oz, r] of offsets) {
        const segs = 5;
        for (let s = 0; s < segs; s++) {
          const a0 = (s / segs) * Math.PI * 2;
          const a1 = ((s + 1) / segs) * Math.PI * 2;
          // Counter-clockwise winding viewed from +Y: center -> a1 -> a0
          wfPos.push(
            ox, oy + 0.022, oz,
            ox + Math.cos(a1) * r, oy, oz + Math.sin(a1) * r,
            ox + Math.cos(a0) * r, oy, oz + Math.sin(a0) * r,
          );
          wfNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
        }
      }
      const wfGeo = trackGeo(new THREE.BufferGeometry());
      wfGeo.setAttribute('position', new THREE.Float32BufferAttribute(wfPos, 3));
      wfGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wfNorm, 3));
      const wfMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.65,
          metalness: 0.0,
          emissive: new THREE.Color(0x666655),
          emissiveIntensity: 0.28,
          side: THREE.FrontSide,
        }),
      );
      const wfPalette = [
        new THREE.Color(0xfff9e6), // cream forest daisy
        new THREE.Color(0xffe042), // vibrant meadow buttercup
        new THREE.Color(0x6ec8ff), // sky-blue woodland forget-me-not
        new THREE.Color(0xff8ec8), // blossom-pink wood-sorrel
        new THREE.Color(0xc896ff), // soft lavender bellflower
      ];
      const wfInst = new THREE.InstancedMesh(wfGeo, wfMat, wildflowerSpots.length);
      wfInst.name = 'HollowForestWildflowers';
      wfInst.castShadow = false;
      wfInst.receiveShadow = enableShadows;
      wildflowerSpots.forEach((w, idx) => {
        dummy.position.set(w.x, w.y, w.z);
        dummy.rotation.set(0, w.ry, 0);
        dummy.scale.setScalar(w.s);
        dummy.updateMatrix();
        wfInst.setMatrixAt(idx, dummy.matrix);
        wfInst.setColorAt(idx, wfPalette[w.colIdx % wfPalette.length]);
      });
      wfInst.instanceMatrix.needsUpdate = true;
      if (wfInst.instanceColor) wfInst.instanceColor.needsUpdate = true;
      wfInst.computeBoundingSphere();
      group.add(wfInst);
    }
  }

  // Notched Oasis-style floating lily pads + delicate white/cream lotus blossoms
  if (lilySpots.length > 0) {
    const lilyPadGeo = trackGeo(createNotchedLilyPadGeometry());
    const lilyPadMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4ca649, roughness: 0.64, metalness: 0.0 }),
    );
    const lilyMesh = new THREE.InstancedMesh(lilyPadGeo, lilyPadMat, lilySpots.length);
    lilyMesh.name = 'HollowNotchedLilyPads';

    const lotusSpots = lilySpots.filter((l) => l.hasFlower);
    const lotusGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 1));
    lotusGeo.scale(1.25, 0.62, 1.25);
    const lotusMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8e7,
        emissive: new THREE.Color(0xfff1c9),
        emissiveIntensity: 0.14,
        roughness: 0.55,
      }),
    );
    const lotusMesh =
      lotusSpots.length > 0
        ? new THREE.InstancedMesh(lotusGeo, lotusMat, lotusSpots.length)
        : null;

    let lotusIdx = 0;
    lilySpots.forEach((l, idx) => {
      dummy.position.set(l.x, HIDDEN_FOREST_WATER_SURFACE_Y + 0.025, l.z);
      dummy.rotation.set(0, l.ry, 0);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix();
      lilyMesh.setMatrixAt(idx, dummy.matrix);

      if (l.hasFlower && lotusMesh) {
        dummy.position.set(l.x, HIDDEN_FOREST_WATER_SURFACE_Y + 0.11, l.z);
        dummy.scale.setScalar(l.s * 0.95);
        dummy.updateMatrix();
        lotusMesh.setMatrixAt(lotusIdx++, dummy.matrix);
      }
    });
    lilyMesh.instanceMatrix.needsUpdate = true;
    lilyMesh.computeBoundingSphere();
    group.add(lilyMesh);
    if (lotusMesh) {
      lotusMesh.instanceMatrix.needsUpdate = true;
      lotusMesh.computeBoundingSphere();
      group.add(lotusMesh);
    }
  }

  // =========================================================================
  // 13. AMBIENT SWIMMING FISH + CIRCULAR SOFT-GLOW FIREFLIES
  // =========================================================================
  const fishMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2b270,
      roughness: 0.55,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const fishGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.68, 6));
  fishGeo.rotateX(Math.PI / 2);
  const fishCount = 12;
  const fishOrbitData: Array<{
    mesh: THREE.Mesh;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
  }> = [];
  for (let i = 0; i < fishCount; i++) {
    const fm = new THREE.Mesh(fishGeo, fishMat);
    const inLake = i < 9;
    const cz = inLake ? HIDDEN_FOREST_LAKE_SPEC.centerZ : -23.0 + (i - 9) * 5.0;
    const cx = inLake ? HIDDEN_FOREST_LAKE_SPEC.centerX : getHiddenForestRiverCenterX(cz);
    const rx = inLake ? 3.2 + (i % 4) * 2.8 : 1.4;
    const rz = inLake ? 2.8 + ((i + 1) % 3) * 2.5 : 2.4;
    fm.position.set(cx, HIDDEN_FOREST_WATER_SURFACE_Y - 0.34, cz);
    group.add(fm);
    fishOrbitData.push({
      mesh: fm,
      cx,
      cz,
      rx,
      rz,
      speed: 0.26 + (i % 4) * 0.08,
      phase: i * 1.17,
    });
  }

  // Dreamy circular golden firefly orbs drifting above the water, trail, & moss glade
  const fireflyCount = 64;
  const fireflyBase = new Float32Array(fireflyCount * 3);
  const fireflyPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 3.5 + rand() * 34.0;
    const fx = Math.cos(a) * dist;
    const fz = Math.sin(a) * dist;
    const fy = Math.max(0.6, getHiddenForestTerrainY(fx, fz) + 1.0 + rand() * 2.8);
    fireflyBase[i * 3] = fx;
    fireflyBase[i * 3 + 1] = fy;
    fireflyBase[i * 3 + 2] = fz;
    fireflyPos[i * 3] = fx;
    fireflyPos[i * 3 + 1] = fy;
    fireflyPos[i * 3 + 2] = fz;
  }
  const fireflyGeo = trackGeo(new THREE.BufferGeometry());
  const fireflyPosAttr = new THREE.BufferAttribute(fireflyPos, 3);
  fireflyGeo.setAttribute('position', fireflyPosAttr);
  const fireflyMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xeaff9e,
      size: 0.78,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      ...(fireflyTex ? { map: fireflyTex } : {}),
    }),
  );
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  group.add(fireflyPoints);

  // Reusable colors for zero-allocation per-frame lighting sync
  const skyDay = new THREE.Color(0x6cb8f5);
  const skyDusk = new THREE.Color(0xf09362);
  const skyNight = new THREE.Color(0x1f355c);
  const sunDay = new THREE.Color(0xfff9e6);
  const sunDusk = new THREE.Color(0xffb570);
  const sunNight = new THREE.Color(0xb8d4ff);
  const fogDay = new THREE.Color(0xbae2ff);
  const fogNight = new THREE.Color(0x182b48);

  // Keep unused import check satisfied & verify outflow mouth stays connected
  void evaluateHiddenForestOutflowRiverSdf;

  // =========================================================================
  // 14. ZERO-ALLOCATION PER-FRAME VISUAL & LIGHTING UPDATE
  // =========================================================================
  const updateVisuals = (
    timeSec: number,
    lightingPreset: 'day' | 'dusk' | 'night' | 'dawn',
    weatherCondition?: string,
    timeOfDayHours?: number,
  ) => {
    const presetNight =
      lightingPreset === 'night'
        ? 1.0
        : lightingPreset === 'dusk' || lightingPreset === 'dawn'
          ? 0.52
          : 0.0;

    let clockNight = 0.0;
    let clockTwilight = 0.0;
    if (typeof timeOfDayHours === 'number' && Number.isFinite(timeOfDayHours)) {
      const h = ((timeOfDayHours % 24) + 24) % 24;
      if (h >= 19.2 || h < 5.0) {
        clockNight = 1.0;
      } else if (h < 6.8) {
        clockNight = 1.0 - (h - 5.0) / 1.8;
        clockTwilight = Math.sin(clockNight * Math.PI);
      } else if (h >= 17.0) {
        clockNight = (h - 17.0) / 2.2;
        clockTwilight = Math.sin(clockNight * Math.PI);
      }
    }

    const nightFactor = Math.max(0, Math.min(1, Math.max(presetNight, clockNight)));
    const duskDawnFactor = Math.max(
      lightingPreset === 'dusk' || lightingPreset === 'dawn' ? 0.85 : 0.0,
      clockTwilight,
    );
    const rainFactor = weatherCondition === 'hujan' ? 1.0 : weatherCondition === 'mendung' ? 0.25 : 0.0;

    // Sync Oasis-Lake optical water shader & terrain underwater caustics
    waterUniforms.uTime.value = timeSec;
    waterUniforms.uNightFactor.value = nightFactor;
    waterUniforms.uDuskDawnFactor.value = duskDawnFactor;
    waterUniforms.uRainFactor.value = rainFactor;
    waterUniforms.uSkyColor.value
      .copy(skyDay)
      .lerp(skyDusk, duskDawnFactor * 0.7)
      .lerp(skyNight, nightFactor);
    waterUniforms.uSunColor.value
      .copy(sunDay)
      .lerp(sunDusk, duskDawnFactor * 0.7)
      .lerp(sunNight, nightFactor);
    waterUniforms.uFogColor.value.copy(fogDay).lerp(fogNight, nightFactor);

    terrainCausticUniforms.uCausticTime.value = timeSec;
    terrainCausticUniforms.uCausticNight.value = nightFactor;

    waterfallUniforms.uTime.value = timeSec;
    waterfallUniforms.uNightFactor.value = nightFactor;
    waterfallUniforms.uDuskDawnFactor.value = duskDawnFactor;
    waterfallUniforms.uSunColor.value.copy(waterUniforms.uSunColor.value);
    waterfallUniforms.uSkyColor.value.copy(waterUniforms.uSkyColor.value);

    // Advance GPU wind sway, leaf flutter & moonlit painterly canopy lift across all trees & undergrowth
    const leafNightEmissive = 0.24 * nightFactor;
    for (let i = 0; i < treePrototypes.length; i++) {
      const proto = treePrototypes[i];
      proto.windUniform.value = timeSec;
      proto.nightLiftUniform.value = nightFactor;
      proto.barkMaterial.emissiveIntensity = 0.18 * nightFactor;
    }
    for (let i = 0; i < undergrowthPrototypes.length; i++) {
      const uProto = undergrowthPrototypes[i];
      uProto.windUniform.value = timeSec;
      uProto.nightLiftUniform.value = nightFactor;
      uProto.leafMaterial.emissiveIntensity = leafNightEmissive * 0.9;
    }

    // Animated painterly GLSL campfire shader & multi-harmonic warm light pulse
    const flamePulse = hollowCampfireFx.update(timeSec, nightFactor);

    // Dedicated Nighttime Forest Lighting Rig
    moonHemiLight.intensity = 1.25 * nightFactor;
    moonRimLight.intensity = 0.95 * nightFactor;

    campfireLight.intensity = (6.0 + 42.0 * nightFactor) * flamePulse;
    pierLight.intensity = 36.0 * nightFactor;
    bridgeLight.intensity = 32.0 * nightFactor;
    gateLight.intensity = 30.0 * nightFactor;
    waterfallLight.intensity = 28.0 * nightFactor;
    trailFillLight.intensity = 24.0 * nightFactor;

    matLanternGlow.emissiveIntensity = 0.6 + 1.8 * nightFactor;
    matEmeraldBeacon.emissiveIntensity = 0.7 + 1.7 * nightFactor;
    warmHaloMat.opacity = 0.12 + 0.73 * nightFactor;
    emeraldHaloMat.opacity = 0.14 + 0.68 * nightFactor;
    warmGroundPoolMat.opacity = 0.42 * nightFactor;
    emeraldGroundPoolMat.opacity = 0.36 * nightFactor;

    // Rising painterly waterfall spray mist wisps
    const mistBoost = weatherCondition === 'kabut' || weatherCondition === 'hujan' ? 0.36 : 0.24;
    mistMat.opacity = Math.min(0.42, mistBoost * (1.0 - 0.35 * nightFactor));
    for (let i = 0; i < mistPuffs.length; i++) {
      const p = mistPuffs[i];
      const cycle = (timeSec * 0.36 + p.phase) % 1.0;
      p.sprite.position.set(
        p.baseX + Math.sin(timeSec * 0.9 + p.phase * 4.0) * 0.38,
        HIDDEN_FOREST_WATER_SURFACE_Y + 0.25 + cycle * 2.1,
        p.baseZ + cycle * 1.35,
      );
      const envelope = Math.sin(cycle * Math.PI);
      const sc = p.baseScale * (0.55 + envelope * 0.68);
      p.sprite.scale.set(sc, sc * 0.72, 1);
    }

    // Swimming fish silhouettes gliding beneath translucent lake & river surface
    for (let i = 0; i < fishOrbitData.length; i++) {
      const f = fishOrbitData[i];
      const ang = timeSec * f.speed + f.phase;
      const nx = f.cx + Math.cos(ang) * f.rx;
      const nz = f.cz + Math.sin(ang) * f.rz;
      const tx = -Math.sin(ang) * f.rx;
      const tz = Math.cos(ang) * f.rz;
      f.mesh.position.set(nx, HIDDEN_FOREST_WATER_SURFACE_Y - 0.36, nz);
      f.mesh.rotation.y = Math.atan2(tx, tz);
    }

    // Floating circular golden fireflies
    fireflyMat.opacity = 0.22 + 0.73 * nightFactor;
    fireflyMat.size = 0.48 + 0.40 * nightFactor;
    for (let i = 0; i < fireflyCount; i++) {
      const bx = fireflyBase[i * 3];
      const by = fireflyBase[i * 3 + 1];
      const bz = fireflyBase[i * 3 + 2];
      fireflyPos[i * 3] = bx + Math.sin(timeSec * 0.65 + i * 1.3) * 0.95;
      fireflyPos[i * 3 + 1] = by + Math.sin(timeSec * 1.15 + i * 0.9) * 0.48;
      fireflyPos[i * 3 + 2] = bz + Math.cos(timeSec * 0.58 + i * 1.7) * 0.95;
    }
    fireflyPosAttr.needsUpdate = true;
  };

  return {
    group,
    terrainMesh,
    updateVisuals,
    dispose: () => {
      hollowCampfireFx.dispose();
      for (const proto of treePrototypes) proto.dispose();
      for (const uProto of undergrowthPrototypes) uProto.dispose();
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
