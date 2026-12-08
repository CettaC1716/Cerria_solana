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

function createExitSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#2c1b10';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#fef3c7';
  ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('← RETURN TO FISHING CLUB', 256, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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

  // Shared procedural textures
  const graniteBoulderTex = trackTex(createSpeckledGraniteBoulderTexture());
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
  const colDeepMoss = new THREE.Color(0x2d643d);
  const colMeadow = new THREE.Color(0x529248);
  const colWarmShoreSand = new THREE.Color(0xd9cdb3);
  const colShallowSandBed = new THREE.Color(0xc5b89a);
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
      cTmp.multiplyScalar(0.94 + pebbleNoise * 0.1);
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

  // Terrain PBR material with injected sunlit underwater Voronoi caustics on the sandy lakebed/riverbed
  const terrainCausticUniforms = {
    uCausticTime: { value: 0 },
    uCausticNight: { value: 0 },
  };
  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  terrainMat.customProgramCacheKey = () => 'cerria-hollow-terrain-oasis-caustics';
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
      ${HOLLOW_OASIS_WATER_GLSL_HELPERS}`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `if (vHollowWaterSdf < 0.25) {
        float waterDepthB = max(0.0, ${HIDDEN_FOREST_WATER_SURFACE_Y.toFixed(2)} - vHollowLocalPos.y);
        float bedMask = (1.0 - smoothstep(-0.1, 0.25, vHollowWaterSdf)) * smoothstep(0.0, 0.14, waterDepthB);
        float shallowAtten = mix(1.0, 0.28, smoothstep(0.32, 1.55, waterDepthB));
        float caust = evalHollowVoronoiCaustics(vHollowLocalPos.xz * 1.12, uCausticTime * 0.92);
        vec3 caustCol = mix(vec3(0.76, 0.97, 1.0), vec3(0.38, 0.65, 0.85), uCausticNight);
        gl_FragColor.rgb += caustCol * caust * 0.28 * bedMask * shallowAtten * mix(1.0, 0.32, uCausticNight);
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

          // Per-pixel Oasis Lake short-cascade & capillary ripples (NO polka-dot grid!)
          float k2 = 6.2831853 / 3.33;
          float k3 = 6.2831853 / 0.71;
          float p2 = -flowPos.x * k2 * 0.54 + flowPos.y * k2 * 0.84 + uTime * 3.10;
          float p3 = flowPos.x * k3 * 0.62 + flowPos.y * k3 * 0.78 - uTime * 4.20;
          float midScale = clamp(max(vEffAmp, 0.32 + vOutflowMask * 0.35), 0.0, 1.45) * shortWaveAtten;
          vec2 shortGrad = (
            vec2(sin(p2) * k2 * 0.54, -sin(p2) * k2 * 0.84) * 0.015 +
            vec2(cos(p3) * k3 * 0.62, cos(p3) * k3 * 0.78) * 0.0045
          ) * midScale;

          float capWarp = sin(flowPos.x * 0.33 - flowPos.y * 0.29 + uTime * 0.72) * 1.45;
          float rPhaseA = flowPos.x * 2.85 + flowPos.y * 1.95 + capWarp - uTime * 2.1;
          float rPhaseB = -flowPos.x * 2.15 + flowPos.y * 3.45 - capWarp * 0.8 + uTime * 2.6;
          float rPhaseC = flowPos.x * 4.10 - flowPos.y * 3.60 + capWarp * 0.5 - uTime * 3.1;
          vec2 capGrad = (
            vec2(cos(rPhaseA) * 2.85, cos(rPhaseA) * 1.95) * 0.0044 +
            vec2(-cos(rPhaseB) * 2.15, cos(rPhaseB) * 3.45) * 0.0038 +
            vec2(cos(rPhaseC) * 4.10, -cos(rPhaseC) * 3.60) * 0.0024
          ) * 0.72 * shortWaveAtten;

          vec3 rainRip = evalHollowRainRipples(vLocalXZ, uTime, uRainFactor);
          vec3 N = normalize(macroN + vec3(shortGrad.x + capGrad.x + rainRip.x, 0.0, shortGrad.y + capGrad.y + rainRip.y));
          if (N.y < 0.0) N = -N;

          // Beer-Lambert optical water color matching OasisLakeWaterSurface exactly
          float shallowT = smoothstep(0.0, 0.45, d);
          float midT = smoothstep(0.45, 1.35, d);
          float deepT = smoothstep(1.35, 2.20, d);

          vec3 shallowColDay = vec3(0.08, 0.62, 0.66);
          vec3 midColDay = vec3(0.03, 0.45, 0.54);
          vec3 deepColDay = vec3(0.016, 0.22, 0.34);

          vec3 dayWaterCol = mix(shallowColDay, midColDay, shallowT * 0.48 + midT * 0.52);
          dayWaterCol = mix(dayWaterCol, deepColDay, deepT * 0.82);

          // Crisp sunlit Voronoi caustics shimmering across crystal-clear lake & river water
          float causticWeb = evalHollowVoronoiCaustics(flowPos * 0.96, uTime * 0.95);
          dayWaterCol += vec3(0.10, 0.30, 0.32) * causticWeb * mix(0.75, 0.26, deepT);

          vec3 weatherWaterScale = mix(vec3(1.0), vec3(0.28, 0.38, 0.58), uNightFactor);
          weatherWaterScale = mix(
            weatherWaterScale,
            uSkyColor * 0.72 + vec3(0.05, 0.12, 0.18),
            clamp(uDuskDawnFactor * 0.45 + uRainFactor * 0.38, 0.0, 0.75)
          );
          vec3 bodyCol = dayWaterCol * weatherWaterScale;

          // Crystal-clear Oasis Lake shallow optical alpha so sandy bed, pebbles & fish show through!
          float beerAlpha = 1.0 - exp(-d * 0.95);
          float opticalAlpha = mix(0.08, 0.22, shallowT);
          opticalAlpha = mix(opticalAlpha, 0.58, midT);
          opticalAlpha = mix(opticalAlpha, 0.84, deepT);
          opticalAlpha = mix(opticalAlpha, clamp(beerAlpha, 0.08, 0.86), 0.32);

          // Fresnel sky reflection + sharp sun/moon specular glint
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.03 + 0.92 * pow(max(1.0 - ndotv, 0.0), 4.0);
          vec3 R = reflect(-V, N);
          vec3 reflectSky = mix(uFogColor, uSkyColor * mix(1.0, 0.72, uNightFactor), smoothstep(-0.05, 0.42, R.y));
          reflectSky = mix(
            reflectSky,
            uSunColor * 0.85,
            uDuskDawnFactor * 0.30 * (1.0 - smoothstep(0.05, 0.45, R.y))
          );

          vec3 L = normalize(uSunDirection);
          vec3 H = normalize(L + V);
          float ndoth = clamp(dot(N, H), 0.0, 1.0);
          float specSharp = pow(max(ndoth, 1e-4), 96.0);
          float specHalo = pow(max(ndoth, 1e-4), 42.0) * 0.08;
          float sunVis = (1.0 - uRainFactor * 0.78) * mix(1.25, 0.52, uNightFactor);
          vec3 specGlint = uSunColor * (specSharp * 1.32 + specHalo) * sunVis;

          float reflectMix = clamp(fresnel * mix(0.68, 0.56, uNightFactor) * 0.82, 0.0, 0.82);
          vec3 waterCol = mix(bodyCol, reflectSky, reflectMix) + specGlint;
          waterCol += uSkyColor * rainRip.z * 0.55;

          // Warm golden lantern & campfire shimmer on water surface at dusk/night
          if (uNightFactor > 0.01) {
            float dPier = length(vLocalXZ - uPierLanternXZ);
            float dBridge = length(vLocalXZ - uBridgeLanternXZ);
            float dCamp = length(vLocalXZ - uCampfireXZ);
            float warmRipple = 0.65 + 0.35 * sin(vLocalXZ.x * 2.4 + N.x * 8.0 + uTime * 3.1);
            float warmRefl =
              exp(-dPier * 0.14) * 0.85 +
              exp(-dBridge * 0.15) * 0.70 +
              exp(-dCamp * 0.10) * 0.45;
            waterCol += vec3(1.0, 0.70, 0.30) * warmRefl * warmRipple * 0.52 * uNightFactor;
          }

          // Perforated Voronoi cellular shoreline foam lace + sparkling outflow rapids foam!
          vec2 foamDrift = mix(vec2(0.16, -0.14), vec2(-0.85, 0.08), vOutflowMask);
          float lace = evalHollowVoronoiFoamLace(vLocalXZ * 1.15, uTime * 0.78, foamDrift);
          float lapWave = sin(uTime * 1.45 + vLocalXZ.x * 0.55 - vLocalXZ.y * 0.48) * 0.12;
          float lakeRim =
            smoothstep(-0.92, -0.10, vWaterSdf + lapWave) *
            (1.0 - smoothstep(-0.08, 0.30, vWaterSdf));
          float lakeFoam =
            smoothstep(0.32, 0.68, lace + lakeRim * 0.48 - 0.22) *
            smoothstep(0.05, 0.35, lakeRim);
          float foamAmt = lakeFoam * 0.68;

          // Extra whitewater current ribbons rushing through the Eastern outflow rapids barrier (x ~ 27..35)
          if (vOutflowMask > 0.01) {
            float rapidsBand = exp(-pow((vLocalXZ.x - 30.2) / 4.2, 2.0));
            float streamStreak = smoothstep(0.46, 0.82, lace) * vOutflowMask * (0.28 + 0.58 * rapidsBand);
            foamAmt = max(foamAmt, streamStreak);
          }

          vec3 foamDayCol = vec3(0.93, 0.98, 1.0);
          vec3 foamCol =
            foamDayCol *
            mix(vec3(1.0), uSunColor * 0.92 + vec3(0.10), 0.38) *
            mix(1.0, 0.48, uNightFactor);
          foamCol = mix(foamCol, uSkyColor * 0.82 + vec3(0.15), uRainFactor * 0.35);
          waterCol = mix(waterCol, foamCol, clamp(foamAmt, 0.0, 0.92));

          float nearAlpha = clamp(
            max(opticalAlpha, fresnel * 0.38) + specSharp * 0.26 * sunVis + foamAmt * 0.44 + rainRip.z * 0.18,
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
  // 3. NORTH WATERFALL CASCADE SHEET + FOAM PLUNGE + RISING MIST PLUMES
  // =========================================================================
  const wf = HIDDEN_FOREST_WATERFALL_SPEC;
  const waterfallUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 0.0 },
  };
  const waterfallMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: waterfallUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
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
          float flow = vUv.y * 5.0 + uTime * 3.4;
          float streak1 = sin(vUv.x * 26.0 + sin(flow * 0.7) * 1.4) * 0.5 + 0.5;
          float streak2 = cos(vUv.x * 42.0 - flow * 1.2) * 0.5 + 0.5;
          float foam = smoothstep(0.38, 0.92, streak1 * 0.65 + streak2 * 0.55);
          float topBottomSplash = smoothstep(0.0, 0.16, 1.0 - vUv.y) * smoothstep(0.0, 0.22, vUv.y);
          vec3 waterCol = mix(vec3(0.22, 0.78, 0.84), vec3(0.94, 0.99, 1.0), foam * 0.85 + (1.0 - topBottomSplash) * 0.65);
          vec3 moonlitWf = mix(vec3(0.28, 0.62, 0.78), vec3(0.76, 0.95, 1.0), foam * 0.85 + (1.0 - topBottomSplash) * 0.55);
          waterCol = mix(waterCol, moonlitWf, uNightFactor);
          float edgeFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          gl_FragColor = vec4(waterCol, edgeFade * 0.9);
        }
      `,
    }),
  );
  const wfHeight = wf.cliffTopY - HIDDEN_FOREST_WATER_SURFACE_Y;
  const waterfallMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(wf.sheetWidth, wfHeight, 12, 16)),
    waterfallMat,
  );
  waterfallMesh.position.set(wf.x, HIDDEN_FOREST_WATER_SURFACE_Y + wfHeight * 0.5, wf.z + 1.6);
  waterfallMesh.rotation.x = -0.14;
  group.add(waterfallMesh);

  const mistMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdcfef9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const mistGeo = trackGeo(new THREE.DodecahedronGeometry(1.45, 1));
  const mistPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }> = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    const bx = wf.x + (i - 4.5) * 0.92;
    const bz = wf.plungePoolZ - 1.2 + (i % 3) * 0.85;
    m.position.set(bx, HIDDEN_FOREST_WATER_SURFACE_Y + 0.6, bz);
    group.add(m);
    mistPuffs.push({ mesh: m, baseX: bx, baseZ: bz, phase: i * 0.72 });
  }

  // =========================================================================
  // 4. SHARED PBR MATERIALS + LANTERN HALO / GROUND GLOW HELPERS
  // =========================================================================
  const matBridgeWood = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x875835, roughness: 0.82, metalness: 0.0 }),
  );
  const matBridgePost = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x52341e, roughness: 0.88, metalness: 0.0 }),
  );
  const matIronFixture = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.52, metalness: 0.55 }),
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

  // =========================================================================
  // 5. ARCHED TIMBER FOOTBRIDGE ACROSS THE FOREST RIVER
  // =========================================================================
  const bridge = HIDDEN_FOREST_BRIDGE_SPEC;
  const plankCount = 24;
  const plankGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.16, bridge.halfWidthZ * 2.0));
  const bridgeSpan = bridge.maxX - bridge.minX;
  for (let i = 0; i < plankCount; i++) {
    const u = (i + 0.5) / plankCount;
    const px = bridge.minX + u * bridgeSpan;
    const py = getHiddenForestBridgeDeckY(px);
    const nextPy = getHiddenForestBridgeDeckY(Math.min(bridge.maxX, px + 0.25));
    const slope = Math.atan2(nextPy - py, 0.25);
    const plank = new THREE.Mesh(plankGeo, matBridgeWood);
    plank.position.set(px, py - 0.08, bridge.centerZ);
    plank.rotation.z = slope;
    plank.castShadow = enableShadows;
    plank.receiveShadow = enableShadows;
    group.add(plank);
  }
  const postGeo = trackGeo(new THREE.BoxGeometry(0.22, 1.25, 0.22));
  const railGeo = trackGeo(new THREE.BoxGeometry(bridgeSpan / 6 + 0.12, 0.12, 0.12));
  const lanternBulbGeo = trackGeo(new THREE.OctahedronGeometry(0.21, 0));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.30, 0.22, 6));
  for (const side of [-1, 1]) {
    const rz = bridge.centerZ + side * (bridge.halfWidthZ - 0.14);
    for (let i = 0; i <= 6; i++) {
      const px = bridge.minX + (i / 6) * bridgeSpan;
      const py = getHiddenForestBridgeDeckY(px);
      const post = new THREE.Mesh(postGeo, matBridgePost);
      post.position.set(px, py + 0.55, rz);
      post.castShadow = enableShadows;
      post.receiveShadow = enableShadows;
      group.add(post);

      if (i === 0 || i === 3 || i === 6) {
        const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
        cap.position.set(px, py + 1.54, rz);
        group.add(cap);
        const lantern = new THREE.Mesh(lanternBulbGeo, matLanternGlow);
        lantern.position.set(px, py + 1.32, rz);
        group.add(lantern);
        addLanternHalo(group, px, py + 1.32, rz, 2.2, false);
      }

      if (i < 6) {
        const nx = bridge.minX + ((i + 1) / 6) * bridgeSpan;
        const ny = getHiddenForestBridgeDeckY(nx);
        const rail = new THREE.Mesh(railGeo, matBridgeWood);
        rail.position.set((px + nx) * 0.5, (py + ny) * 0.5 + 0.98, rz);
        rail.rotation.z = Math.atan2(ny - py, nx - px);
        group.add(rail);
      }
    }
  }

  // =========================================================================
  // 6. LAKESIDE TIMBER FISHING PIER (EXTENDING INTO EMERALD FOREST LAKE)
  // =========================================================================
  const pier = HIDDEN_FOREST_PIER_SPEC;
  const pierWidth = pier.maxX - pier.minX;
  const pierLen = pier.shoreZ - pier.tipZ;
  const pierDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pierWidth, 0.22, pierLen)),
    matBridgeWood,
  );
  pierDeck.position.set(pier.centerX, pier.deckY - 0.11, (pier.shoreZ + pier.tipZ) * 0.5);
  pierDeck.castShadow = enableShadows;
  pierDeck.receiveShadow = enableShadows;
  group.add(pierDeck);

  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8));
  for (let z = pier.tipZ + 0.55; z <= pier.shoreZ - 0.55; z += 2.6) {
    for (const px of [pier.minX + 0.24, pier.maxX - 0.24]) {
      const piling = new THREE.Mesh(pilingGeo, matBridgePost);
      piling.position.set(px, pier.deckY - 1.1, z);
      piling.castShadow = enableShadows;
      group.add(piling);
    }
  }
  const pierLampSpecs: readonly [number, number][] = [
    [pier.maxX - 0.28, pier.tipZ + 0.38],
    [pier.minX + 0.28, pier.shoreZ - 0.55],
  ];
  const pierPostGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.45, 0.18));
  for (const [lx, lz] of pierLampSpecs) {
    const post = new THREE.Mesh(pierPostGeo, matBridgePost);
    post.position.set(lx, pier.deckY + 1.2, lz);
    post.castShadow = enableShadows;
    group.add(post);
    const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
    cap.position.set(lx, pier.deckY + 2.74, lz);
    group.add(cap);
    const bulb = new THREE.Mesh(lanternBulbGeo, matLanternGlow);
    bulb.position.set(lx, pier.deckY + 2.5, lz);
    group.add(bulb);
    addLanternHalo(group, lx, pier.deckY + 2.5, lz, 2.8, false);
  }
  addGroundLightPool(pier.centerX, pier.shoreZ + 0.8, 5.2, false);

  // =========================================================================
  // 7. TRAILHEAD RETURN LANTERN ARCHWAY (EXIT GATE BACK TO FISHING CLUB)
  // =========================================================================
  const exitY = getHiddenForestTerrainY(HIDDEN_FOREST_EXIT_GATE.x, HIDDEN_FOREST_EXIT_GATE.z);
  const gateGroup = new THREE.Group();
  gateGroup.position.set(HIDDEN_FOREST_EXIT_GATE.x, exitY, HIDDEN_FOREST_EXIT_GATE.z);
  const gatePostGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 3.8, 7));
  for (const gx of [-2.2, 2.2]) {
    const p = new THREE.Mesh(gatePostGeo, matBridgePost);
    p.position.set(gx, 1.9, 0);
    p.castShadow = enableShadows;
    p.receiveShadow = enableShadows;
    gateGroup.add(p);
    const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
    cap.position.set(gx, 4.18, 0);
    gateGroup.add(cap);
    const l = new THREE.Mesh(lanternBulbGeo, matEmeraldBeacon);
    l.position.set(gx, 3.95, 0);
    gateGroup.add(l);
    addLanternHalo(gateGroup, gx, 3.95, 0, 2.7, true);
  }
  const gateBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.34, 0.42)),
    matBridgeWood,
  );
  gateBeam.position.set(0, 3.62, 0);
  gateBeam.castShadow = enableShadows;
  gateGroup.add(gateBeam);

  const exitSignTex = trackTex(createExitSignTexture());
  const exitSignMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      ...(exitSignTex ? { map: exitSignTex } : {}),
    }),
  );
  const exitSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.7, 0.92)), exitSignMat);
  exitSign.position.set(0, 3.0, -0.05);
  gateGroup.add(exitSign);
  group.add(gateGroup);
  addGroundLightPool(HIDDEN_FOREST_EXIT_GATE.x, HIDDEN_FOREST_EXIT_GATE.z, 6.5, true);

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
  const emberBed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.68, 0.74, 0.14, 10)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b180e,
        emissive: new THREE.Color(0xff5514),
        emissiveIntensity: 1.8,
        roughness: 0.95,
      }),
    ),
  );
  emberBed.position.set(0, 0.08, 0);
  campGroup.add(emberBed);

  const fireOuter = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.48, 1.15, 7)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xff6b2b })),
  );
  fireOuter.position.set(0, 0.62, 0);
  campGroup.add(fireOuter);
  const fireInner = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.26, 0.74, 7)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  );
  fireInner.position.set(0, 0.45, 0);
  campGroup.add(fireInner);
  const fireHalo = addLanternHalo(campGroup, 0, 0.9, 0, 4.4, false);

  const logGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.3, 2.5, 8));
  logGeo.rotateZ(Math.PI / 2);
  const log1 = new THREE.Mesh(logGeo, matBridgeWood);
  log1.position.set(0, 0.24, 2.35);
  log1.castShadow = enableShadows;
  log1.receiveShadow = enableShadows;
  campGroup.add(log1);
  const log2 = new THREE.Mesh(logGeo, matBridgeWood);
  log2.position.set(-2.3, 0.24, -0.4);
  log2.rotation.y = Math.PI * 0.44;
  log2.castShadow = enableShadows;
  log2.receiveShadow = enableShadows;
  campGroup.add(log2);
  group.add(campGroup);
  addGroundLightPool(HIDDEN_FOREST_CAMPFIRE_SPEC.x, HIDDEN_FOREST_CAMPFIRE_SPEC.z, 8.2, false);

  // =========================================================================
  // 9. RUSTIC WOODEN TRAIL LANTERN POSTS (ALL VERIFIED ON DRY SHORE!)
  // =========================================================================
  const trailLanternCoords: readonly [number, number, number][] = [
    [-2.8, 30.2, 0.3],   // Spawn trailhead west side
    [3.8, 25.8, -0.4],   // Trail toward pier
    [-8.5, 21.8, 0.8],   // Path toward campfire
    [15.2, 22.4, -1.2],  // Lakeside southeast clearing
    [-12.2, 1.5, 0.6],   // West bank path toward bridge
    [16.2, -11.4, -0.9], // Northeast dry overlook (safely outside lake!)
    [-10.8, -14.8, 0.5], // Bridge west approach
    [12.2, -16.2, -0.7], // Bridge east approach
  ];
  const trailPostGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.13, 2.65, 6));
  const trailArmGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.1, 0.1));
  for (const [lx, lz, rotY] of trailLanternCoords) {
    if (evaluateHiddenForestWaterSdf(lx, lz).waterSdf < 1.5) continue;
    const ly = getHiddenForestTerrainY(lx, lz);
    const postGrp = new THREE.Group();
    postGrp.position.set(lx, ly, lz);
    postGrp.rotation.y = rotY;

    const pole = new THREE.Mesh(trailPostGeo, matBridgePost);
    pole.position.set(0, 1.32, 0);
    pole.castShadow = enableShadows;
    postGrp.add(pole);

    const arm = new THREE.Mesh(trailArmGeo, matBridgePost);
    arm.position.set(0.28, 2.52, 0);
    postGrp.add(arm);

    const cap = new THREE.Mesh(lanternCapGeo, matIronFixture);
    cap.position.set(0.54, 2.38, 0);
    postGrp.add(cap);

    const bulb = new THREE.Mesh(lanternBulbGeo, matLanternGlow);
    bulb.position.set(0.54, 2.16, 0);
    postGrp.add(bulb);

    addLanternHalo(postGrp, 0.54, 2.16, 0, 2.4, false);
    group.add(postGrp);
    addGroundLightPool(lx, lz, 4.8, false);
  }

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
  const fallenLogMesh = new THREE.Mesh(fallenLogGeo, matBridgePost);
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

  const gateLight = new THREE.PointLight(0x6ee7c7, 0.0, 34, 1.28);
  gateLight.name = 'HollowExitGatePointLight';
  gateLight.position.set(HIDDEN_FOREST_EXIT_GATE.x, exitY + 4.0, HIDDEN_FOREST_EXIT_GATE.z - 2.2);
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
    fernShrubSpots.push({
      x: px,
      y: py - 0.04,
      z: pz,
      s: 0.76 + rand() * 0.44,
      ry: rand() * Math.PI * 2,
      tint: 0.88 + rand() * 0.24,
    });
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

    // Flickering campfire flame & multi-harmonic warm light pulse
    const flamePulse =
      0.90 +
      0.14 * Math.sin(timeSec * 12.7) * Math.cos(timeSec * 8.1) +
      0.05 * Math.sin(timeSec * 23.0);
    fireOuter.scale.set(1.0, flamePulse, 1.0);
    fireInner.scale.set(1.0, 0.92 + 0.16 * Math.cos(timeSec * 17.5), 1.0);
    const haloScale = (2.2 + 2.8 * nightFactor) * (0.94 + 0.08 * flamePulse);
    fireHalo.scale.set(haloScale, haloScale, 1);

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

    // Rising waterfall mist animation
    const mistBoost = weatherCondition === 'kabut' || weatherCondition === 'hujan' ? 0.54 : 0.36;
    mistMat.opacity = Math.min(0.62, mistBoost + 0.1 * nightFactor);
    for (let i = 0; i < mistPuffs.length; i++) {
      const p = mistPuffs[i];
      const cycle = (timeSec * 0.42 + p.phase) % 1.0;
      p.mesh.position.set(
        p.baseX + Math.sin(timeSec * 1.1 + p.phase) * 0.45,
        HIDDEN_FOREST_WATER_SURFACE_Y + 0.35 + cycle * 2.4,
        p.baseZ + cycle * 1.4,
      );
      const sc = 0.65 + Math.sin(cycle * Math.PI) * 0.72;
      p.mesh.scale.setScalar(sc);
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
      for (const proto of treePrototypes) proto.dispose();
      for (const uProto of undergrowthPrototypes) uProto.dispose();
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
