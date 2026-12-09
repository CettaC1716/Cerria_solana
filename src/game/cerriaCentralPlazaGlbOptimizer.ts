import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  upgradeMeshToBlitzWorldMaterial,
  type BlitzWindUniforms,
} from './cerriaShadersAndAssets';
import {
  computeDeterministicWindowSeed,
  tagCityWindowMesh,
} from './cerriaNightLightingRules';

export interface PlazaBuildingGlowUniforms {
  uNightFactor: { value: number };
  uTime: { value: number };
}

export function createPlazaBuildingGlowUniforms(): PlazaBuildingGlowUniforms {
  return {
    uNightFactor: { value: 0 },
    uTime: { value: 0 },
  };
}

export interface OptimizeCentralPlazaGlbOptions {
  buildingId: string;
  glowUniforms: PlazaBuildingGlowUniforms;
  /** When provided (outdoor exterior GLBs), upgrades opaque walls/roofs to Blitz sky/moonlight world shader. */
  windUniforms?: BlitzWindUniforms;
  isSoftwareGl?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  glassWarmTintHex?: string;
  /** Optional exact GLTF node names (or regex matchers) to drop completely during optimization. */
  excludedNodeNames?: readonly (string | RegExp)[];
  /** Optional per-triangle filter evaluated on triangle centroids in gltfScene-local coordinates. */
  excludeTriangleCentroid?: (nodeName: string, localCentroid: THREE.Vector3) => boolean;
}

export interface CentralPlazaGlbOptimizationReport {
  buildingId: string;
  beforeDrawCalls: number;
  afterDrawCalls: number;
  savedDrawCalls: number;
  glowingGlassMaterials: number;
  glowingFixtureMaterials: number;
  zFightProtectedMaterials: number;
}

type GlbMaterialRole =
  | 'translucent_window_glass'
  | 'opaque_window_glass'
  | 'illuminated_window_display'
  | 'practical_light_fixture'
  | 'wall_decal_sign'
  | 'standard';

const TRANSLUCENT_GLASS_RE = /(?:^|_)(?:glass|window|pane|vitrine)(?:_|$)/i;
const OPAQUE_TINTED_GLASS_RE = /glass_upper_tinted|upper.*glass|tinted.*glass/i;
const WINDOW_DISPLAY_RE = /window_bakery_display|cafe_warm_interior|bakery.*display|interior.*glow/i;
const PRACTICAL_LIGHT_RE = /(?:^|_)(?:light|lantern|sconce|bulb|lamp_glow|hollywood)(?:_|$)/i;
const WALL_DECAL_SIGN_RE = /(?:^|_)(?:sign|chalkboard|menu|poster|aframe|mirror_vanity|door_open_sign)(?:_|$)/i;
/** Subset of wall decals that are true illuminated signage (fascia/parapet/A-frame/open signs) — chalkboards, menus, posters & vanity mirrors stay unlit. */
const SIGNAGE_MATERIAL_RE = /(?:^|_)sign(?:_|$)/i;

const NON_GLASS_TRIM_MAT_RE =
  /(?:^|_)(?:frame|frames|mullion|mullions|trim|molding|sill|jamb|lintel|casing|shutter|grille|grate)(?:_|$)/i;

function classifyGlbMaterialRole(
  mat: THREE.Material,
  sampleNodeName: string,
): GlbMaterialRole {
  const matName = (mat.name || '').trim();
  const combined = `${matName} ${sampleNodeName}`;
  const isTransparent = Boolean(mat.transparent) || mat.opacity < 0.99;

  if (PRACTICAL_LIGHT_RE.test(matName)) {
    return 'practical_light_fixture';
  }
  if (WINDOW_DISPLAY_RE.test(matName)) {
    return 'illuminated_window_display';
  }
  if (!isTransparent && NON_GLASS_TRIM_MAT_RE.test(matName)) {
    return WALL_DECAL_SIGN_RE.test(matName) ? 'wall_decal_sign' : 'standard';
  }
  if (OPAQUE_TINTED_GLASS_RE.test(matName)) {
    return 'opaque_window_glass';
  }
  if (TRANSLUCENT_GLASS_RE.test(matName) || (isTransparent && /glass|window/i.test(combined))) {
    return isTransparent ? 'translucent_window_glass' : 'opaque_window_glass';
  }
  if (WALL_DECAL_SIGN_RE.test(matName)) {
    return 'wall_decal_sign';
  }
  return 'standard';
}

/**
 * Injects zero-extra-draw-call luminous window glow directly into an existing GLB
 * MeshStandardMaterial via `onBeforeCompile`, driven by the shared Central Plaza
 * `uNightFactor` & `uTime` uniforms.
 *
 * - Adds 0 meshes, 0 lights, and 0 draw calls.
 * - Daytime (`uNightFactor = 0`): warm luminous interior gleam + subtle glass Fresnel sheen.
 * - Dusk/Night (`uNightFactor -> 1`): rich boutique golden-amber interior radiance.
 */
function attachZeroDrawCallWindowGlow(
  mat: THREE.MeshStandardMaterial,
  role: 'translucent_window_glass' | 'opaque_window_glass' | 'illuminated_window_display' | 'practical_light_fixture',
  glowUniforms: PlazaBuildingGlowUniforms,
  warmTintHex: string,
): void {
  if (mat.userData.__plazaZeroDrawCallGlowAttached) return;
  mat.userData.__plazaZeroDrawCallGlowAttached = true;
  mat.userData.__plazaGlowRole = role;

  const warmTint = new THREE.Color(warmTintHex);
  const deepAmber = new THREE.Color('#ffaa4c');

  if (role === 'translucent_window_glass') {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.opacity = Math.max(mat.opacity, 0.36);
    mat.roughness = Math.min(mat.roughness, 0.16);
    mat.metalness = Math.min(mat.metalness, 0.10);
    mat.emissive.copy(warmTint);
    mat.emissiveIntensity = 0.45;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
  } else if (role === 'opaque_window_glass') {
    mat.roughness = Math.min(mat.roughness, 0.18);
    mat.metalness = Math.min(mat.metalness, 0.15);
    mat.emissive.copy(warmTint);
    mat.emissiveIntensity = 0.58;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -0.5;
    mat.polygonOffsetUnits = -1;
  } else if (role === 'illuminated_window_display') {
    mat.emissive.copy(new THREE.Color('#fff2d6'));
    mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0.5, 0.65);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -0.5;
    mat.polygonOffsetUnits = -1;
  } else if (role === 'practical_light_fixture') {
    mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 1.0, 1.15);
  }

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);

  mat.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey() : '';
    return `${baseKey}_plaza_glow_${role}`;
  };

  const roleCode =
    role === 'translucent_window_glass'
      ? 0
      : role === 'opaque_window_glass'
        ? 1
        : role === 'illuminated_window_display'
          ? 2
          : 3;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uPlazaNightFactor = glowUniforms.uNightFactor;
    shader.uniforms.uPlazaGlowTime = glowUniforms.uTime;
    shader.uniforms.uPlazaWarmTint = { value: warmTint };
    shader.uniforms.uPlazaDeepAmber = { value: deepAmber };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPlazaWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 plazaWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  plazaWp = instanceMatrix * plazaWp;
#endif
plazaWp = modelMatrix * plazaWp;
vPlazaWorldPos = plazaWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uPlazaNightFactor;
uniform float uPlazaGlowTime;
uniform vec3 uPlazaWarmTint;
uniform vec3 uPlazaDeepAmber;
varying vec3 vPlazaWorldPos;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float nightT = clamp(uPlazaNightFactor, 0.0, 1.0);
  vec3 viewDirW = normalize(cameraPosition - vPlazaWorldPos);
  vec3 worldN = normalize(vec3(
    dot(normal, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])),
    dot(normal, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])),
    dot(normal, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))
  ));
  float ndotv = abs(dot(worldN, viewDirW));
  float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.15);
  float verticalCurtain = 0.68 + 0.32 * smoothstep(0.5, 4.8, mod(vPlazaWorldPos.y, 5.2));
  float subtleBreath = 0.97 + 0.03 * sin(uPlazaGlowTime * 1.15 + vPlazaWorldPos.x * 0.25 + vPlazaWorldPos.z * 0.25);
  vec3 glowCol = mix(uPlazaWarmTint, uPlazaDeepAmber, 0.22 + 0.35 * nightT);
  ${
    roleCode === 0
      ? `
  // Translucent storefront & arched boutique glass: luminous warm veil + crisp rim glow
  float glowStrength = mix(0.42, 1.25, nightT) * verticalCurtain * subtleBreath;
  totalEmissiveRadiance = glowCol * (glowStrength + fresnel * mix(0.28, 0.55, nightT));
  diffuseColor.a = clamp(diffuseColor.a + mix(0.06, 0.24, nightT) + fresnel * 0.16, 0.34, 0.84);
  `
      : roleCode === 1
        ? `
  // Opaque upper-floor architectural glass: rich warm illuminated room glow with vertical gradient
  float roomCell = 0.86 + 0.14 * sin(floor(vPlazaWorldPos.x * 0.45) * 2.1 + floor(vPlazaWorldPos.z * 0.45) * 1.7);
  float glowStrength = mix(0.52, 1.48, nightT) * verticalCurtain * roomCell * subtleBreath;
  totalEmissiveRadiance = glowCol * (glowStrength + fresnel * 0.24);
  `
        : roleCode === 2
          ? `
  // Illuminated bakery/cafe interior window display: preserves painted interior art while warming smoothly
  float displayBoost = mix(0.32, 0.98, nightT) * subtleBreath;
  totalEmissiveRadiance += diffuseColor.rgb * glowCol * displayBoost;
  `
          : `
  // Practical sconces, lanterns & vanity bulbs: soft day warmth, radiant dusk/night glow
  totalEmissiveRadiance *= mix(1.0, 1.85, nightT) * subtleBreath;
  `
  }
}`,
      );
  };

  mat.needsUpdate = true;
}

function flipNonIndexedWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) return;
  const attrs = Object.values(geo.attributes);
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (const attr of attrs) {
      const itemSize = attr.itemSize;
      for (let k = 0; k < itemSize; k++) {
        const idx1 = (i + 1) * itemSize + k;
        const idx2 = (i + 2) * itemSize + k;
        const arr = attr.array as Float32Array;
        const tmp = arr[idx1];
        arr[idx1] = arr[idx2];
        arr[idx2] = tmp;
      }
    }
  }
}

function filterTrianglesByCentroid(
  geo: THREE.BufferGeometry,
  nodeName: string,
  shouldExclude: (nodeName: string, localCentroid: THREE.Vector3) => boolean,
): THREE.BufferGeometry | null {
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) return geo;
  const keepTriIndices: number[] = [];
  const centroid = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    centroid.set(
      (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
      (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
      (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
    );
    if (!shouldExclude(nodeName, centroid)) {
      keepTriIndices.push(i);
    }
  }
  const totalTris = Math.floor(pos.count / 3);
  if (keepTriIndices.length === totalTris) {
    return geo;
  }
  if (keepTriIndices.length === 0) {
    geo.dispose();
    return null;
  }
  const filtered = new THREE.BufferGeometry();
  const keptVerts = keepTriIndices.length * 3;
  for (const [attrName, attr] of Object.entries(geo.attributes)) {
    const itemSize = attr.itemSize;
    const src = attr.array as ArrayLike<number>;
    const dst = new Float32Array(keptVerts * itemSize);
    let writeOffset = 0;
    for (const triStart of keepTriIndices) {
      const startEl = triStart * itemSize;
      const countEl = 3 * itemSize;
      for (let k = 0; k < countEl; k++) {
        dst[writeOffset++] = src[startEl + k];
      }
    }
    filtered.setAttribute(attrName, new THREE.BufferAttribute(dst, itemSize));
  }
  geo.dispose();
  return filtered;
}

function buildMaterialSignature(
  mat: THREE.Material,
  role: GlbMaterialRole,
  castShadow: boolean,
  receiveShadow: boolean,
  renderOrder: number,
): string {
  const std = mat as THREE.MeshStandardMaterial;
  const hasAnyTexture = Boolean(
    std.map ||
      std.normalMap ||
      std.roughnessMap ||
      std.metalnessMap ||
      std.emissiveMap ||
      std.aoMap ||
      std.alphaMap,
  );
  // Textured materials keep strict reference identity (textures/UV transforms stay 1:1);
  // untextured PBR materials with identical visual parameters can safely share one draw call!
  if (hasAnyTexture || !(mat instanceof THREE.MeshStandardMaterial)) {
    return `ref:${mat.uuid}:${castShadow ? 1 : 0}:${receiveShadow ? 1 : 0}:${renderOrder}`;
  }
  const c = std.color.getHexString();
  const em = std.emissive.getHexString();
  return [
    'pbr',
    role,
    c,
    em,
    std.emissiveIntensity.toFixed(2),
    std.roughness.toFixed(2),
    std.metalness.toFixed(2),
    std.opacity.toFixed(2),
    std.transparent ? 1 : 0,
    std.depthWrite ? 1 : 0,
    std.side,
    std.vertexColors ? 1 : 0,
    std.polygonOffset ? `${std.polygonOffsetFactor}_${std.polygonOffsetUnits}` : '0',
    castShadow ? 1 : 0,
    receiveShadow ? 1 : 0,
    renderOrder,
  ].join('|');
}

const GLOW_STUDIO_OPEN_DOOR_NODE_NAMES = new Set<string>([
  'Entry_Door_Leaf_Wood_Boutique_Oak',
  'Entry_Door_Glass_Glass_Boutique_Clear',
]);

/**
 * The shipped `glow_studio_salon.glb` model has its front entry door leaf and glass
 * (`Entry_Door_Leaf_Wood_Boutique_Oak`, `Entry_Door_Glass_Glass_Boutique_Clear`) baked
 * swung open 72° inward around the right hinge `(x = 3.64, z = 4.22)`.
 * Since Glow Studio is not an enterable interior room, we rotate both door meshes +72°
 * (`0.4 * Math.PI`) back around the right hinge into the closed frame (`x in [2.26..3.64]`,
 * `z in [4.23..4.29]` inside `Entry_Door_Frame_Wood_Boutique_Oak` `[2.25..3.65] x [4.14..4.38]`).
 */
export function closeGlowStudioSalonEntryDoor(gltfScene: THREE.Object3D): number {
  const closeDoorMatrix = new THREE.Matrix4()
    .makeTranslation(3.64, 0, 4.26)
    .multiply(new THREE.Matrix4().makeRotationY(0.4 * Math.PI))
    .multiply(new THREE.Matrix4().makeTranslation(-3.64, 0, -4.22));
  let closedCount = 0;
  gltfScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    if (!GLOW_STUDIO_OPEN_DOOR_NODE_NAMES.has(obj.name || '')) return;
    if (obj.userData.__glowStudioDoorClosed) return;
    obj.geometry = obj.geometry.clone();
    obj.geometry.applyMatrix4(closeDoorMatrix);
    obj.geometry.computeBoundingBox();
    obj.geometry.computeBoundingSphere();
    obj.userData.__glowStudioDoorClosed = true;
    closedCount++;
  });
  return closedCount;
}

/**
 * Avatar-proportioned scaling rules for the baked outdoor furniture & props inside
 * `bites_sips_pavilion.glb` (`BITES_SIPS_PAVILION_GLB_SCALE = 1.48`, avatar height = `3.31m`):
 * 1. Outdoor side bar counter (`Bar_Support_*`, `Bar_Timber_*`, `Curved_Bar_*`):
 *    Anchored flush against the `+X` wall (`xPivot = 4.120, y = 0`), scaled `1.48x` deeper in `+X`,
 *    `1.28x` taller in `+Y` (`1.95m` world bar top height), and `1.15x` longer in `Z`.
 * 2. Three outdoor round wooden bar stools (`Stool_Legs_*`, `Stool_Seat_*`):
 *    Each stool (`cz ∈ {-1.05, 0, +1.05}`) is scaled `1.60x` in `XZ` (`0.88m` world seat diameter)
 *    and `1.30x` in `+Y` (`1.42m` world seat height) and shifted outward to `cx = 5.26, cz ∈ {-1.25, 0, +1.25}`
 *    alongside the deeper bar counter.
 * 3. Front coffee bike cart (`Bike_*`):
 *    Uniformly scaled `1.36x` (preserving circular spoked wheels) around `(-1.80, 0, 3.94)` with `dz = +0.06`
 *    so it clears the front entry door (`X <= -1.65`) and terracotta flower trough (`Z <= 3.74`).
 */
export const BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC = {
  barCounter: {
    wallPivotX: 4.12,
    scaleX: 1.48,
    scaleY: 1.28,
    scaleZ: 1.15,
  },
  barStools: {
    origCenterX: 4.88,
    targetCenterX: 5.26,
    origSideAbsZ: 1.05,
    targetSideAbsZ: 1.25,
    scaleXZ: 1.6,
    scaleY: 1.3,
  },
  bikeCart: {
    pivotX: -1.8,
    pivotZ: 3.94,
    offsetZ: 0.06,
    uniformScale: 1.36,
  },
} as const;

const BITES_SIPS_BAR_COUNTER_NODE_RE = /^(?:Bar_Support_|Bar_Timber_|Curved_Bar_)/;
const BITES_SIPS_BAR_STOOL_NODE_RE = /^Stool_(?:Legs|Seat)_/;
const BITES_SIPS_BIKE_CART_NODE_RE = /^Bike_/;

export function scaleBitesSipsPavilionOutdoorPropGeo(
  geo: THREE.BufferGeometry,
  nodeName: string,
): boolean {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return false;
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;

  if (BITES_SIPS_BAR_COUNTER_NODE_RE.test(nodeName)) {
    const { wallPivotX, scaleX, scaleY, scaleZ } =
      BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC.barCounter;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      posAttr.setXYZ(
        i,
        wallPivotX + (vx - wallPivotX) * scaleX,
        vy * scaleY,
        vz * scaleZ,
      );
      if (normAttr) {
        const nx = normAttr.getX(i) / scaleX;
        const ny = normAttr.getY(i) / scaleY;
        const nz = normAttr.getZ(i) / scaleZ;
        const len = Math.hypot(nx, ny, nz) || 1;
        normAttr.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    posAttr.needsUpdate = true;
    if (normAttr) normAttr.needsUpdate = true;
    return true;
  }

  if (BITES_SIPS_BAR_STOOL_NODE_RE.test(nodeName)) {
    const { origCenterX, targetCenterX, origSideAbsZ, targetSideAbsZ, scaleXZ, scaleY } =
      BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC.barStools;
    for (let i = 0; i + 2 < posAttr.count; i += 3) {
      const cz = (posAttr.getZ(i) + posAttr.getZ(i + 1) + posAttr.getZ(i + 2)) / 3;
      const stoolSign = cz < -0.4 ? -1 : cz > 0.4 ? 1 : 0;
      const origCz = stoolSign * origSideAbsZ;
      const targetCz = stoolSign * targetSideAbsZ;
      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        const vx = posAttr.getX(idx);
        const vy = posAttr.getY(idx);
        const vz = posAttr.getZ(idx);
        posAttr.setXYZ(
          idx,
          targetCenterX + (vx - origCenterX) * scaleXZ,
          vy * scaleY,
          targetCz + (vz - origCz) * scaleXZ,
        );
        if (normAttr) {
          const nx = normAttr.getX(idx) / scaleXZ;
          const ny = normAttr.getY(idx) / scaleY;
          const nz = normAttr.getZ(idx) / scaleXZ;
          const len = Math.hypot(nx, ny, nz) || 1;
          normAttr.setXYZ(idx, nx / len, ny / len, nz / len);
        }
      }
    }
    posAttr.needsUpdate = true;
    if (normAttr) normAttr.needsUpdate = true;
    return true;
  }

  if (BITES_SIPS_BIKE_CART_NODE_RE.test(nodeName)) {
    const { pivotX, pivotZ, offsetZ, uniformScale } =
      BITES_SIPS_OUTDOOR_PROPS_AVATAR_SCALE_SPEC.bikeCart;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      posAttr.setXYZ(
        i,
        pivotX + (vx - pivotX) * uniformScale,
        vy * uniformScale,
        pivotZ + (vz - pivotZ) * uniformScale + offsetZ,
      );
    }
    posAttr.needsUpdate = true;
    return true;
  }

  return false;
}

/**
 * Optimizes an async-loaded Central Plaza GLB building in-place:
 * 1. Injects zero-extra-draw-call luminous glass & practical fixture shaders onto existing materials.
 * 2. Applies polygonOffset Z-fighting guards on flush wall signs, decals, mirrors & window panes.
 * 3. Merges all static submeshes sharing the same material (or identical untextured PBR signature)
 *    into single `THREE.Mesh` draw calls via `mergeGeometries`, slashing draw calls by ~60–75%.
 */
export function optimizeCentralPlazaBuildingGlb(
  gltfScene: THREE.Object3D,
  options: OptimizeCentralPlazaGlbOptions,
): CentralPlazaGlbOptimizationReport {
  closeGlowStudioSalonEntryDoor(gltfScene);
  const isSoftwareGl = Boolean(options.isSoftwareGl);
  const allowCastShadow = !isSoftwareGl && (options.castShadow ?? true);
  const allowReceiveShadow = !isSoftwareGl && (options.receiveShadow ?? true);
  const warmTintHex = options.glassWarmTintHex ?? '#ffdf9e';
  const excludedMatchers = options.excludedNodeNames ?? [];
  const isNodeExcluded = (name: string): boolean => {
    if (!name || excludedMatchers.length === 0) return false;
    return excludedMatchers.some((m) => (typeof m === 'string' ? m === name : m.test(name)));
  };

  gltfScene.updateMatrixWorld(true);
  const rootInv = gltfScene.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  let beforeDrawCalls = 0;
  let glowingGlassMaterials = 0;
  let glowingFixtureMaterials = 0;
  let zFightProtectedMaterials = 0;

  const processedMaterials = new Map<THREE.Material, GlbMaterialRole>();
  const meshesToRemove: THREE.Mesh[] = [];
  const buckets = new Map<
    string,
    {
      material: THREE.Material;
      role: GlbMaterialRole;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      geos: THREE.BufferGeometry[];
    }
  >();

  gltfScene.traverse((obj) => {
    if (!obj.visible) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.InstancedMesh) return;
    if (!obj.geometry || Array.isArray(obj.material)) return;

    const nodeName = obj.name || '';
    if (isNodeExcluded(nodeName)) {
      beforeDrawCalls++;
      meshesToRemove.push(obj);
      return;
    }

    const posAttr = obj.geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    beforeDrawCalls++;
    const mat = obj.material as THREE.Material;

    let role = processedMaterials.get(mat);
    if (!role) {
      role = classifyGlbMaterialRole(mat, nodeName);
      processedMaterials.set(mat, role);

      if (mat instanceof THREE.MeshStandardMaterial) {
        if (
          role === 'translucent_window_glass' ||
          role === 'opaque_window_glass' ||
          role === 'illuminated_window_display'
        ) {
          attachZeroDrawCallWindowGlow(mat, role, options.glowUniforms, warmTintHex);
          glowingGlassMaterials++;
          zFightProtectedMaterials++;
        } else if (role === 'practical_light_fixture') {
          attachZeroDrawCallWindowGlow(mat, role, options.glowUniforms, warmTintHex);
          glowingFixtureMaterials++;
        } else if (role === 'wall_decal_sign') {
          mat.polygonOffset = true;
          mat.polygonOffsetFactor = -1;
          mat.polygonOffsetUnits = -2;
          mat.needsUpdate = true;
          zFightProtectedMaterials++;
        }
      }
    }

    const isGlassTransparent = role === 'translucent_window_glass' || Boolean(mat.transparent);
    const castShadow = allowCastShadow && !isGlassTransparent && role !== 'wall_decal_sign';
    const receiveShadow = allowReceiveShadow && !isGlassTransparent;
    const renderOrder = isGlassTransparent ? 2 : role === 'wall_decal_sign' ? 1 : 0;

    // Normalize geometry into non-indexed world-relative space with uniform attribute schema
    let g: THREE.BufferGeometry | null = obj.geometry.index
      ? obj.geometry.toNonIndexed()
      : obj.geometry.clone();
    if (!g) return;
    const gPos = g.getAttribute('position');
    if (!gPos || gPos.count === 0) {
      g.dispose();
      return;
    }
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gPos.count * 2), 2));
    }

    const keepVertexColor = Boolean((mat as THREE.Material & { vertexColors?: boolean }).vertexColors);
    if (keepVertexColor && !g.getAttribute('color')) {
      const ones = new Float32Array(gPos.count * 3);
      ones.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(ones, 3));
    }
    for (const attrName of Object.keys(g.attributes)) {
      if (
        attrName !== 'position' &&
        attrName !== 'normal' &&
        attrName !== 'uv' &&
        (!keepVertexColor || attrName !== 'color')
      ) {
        g.deleteAttribute(attrName);
      }
    }

    const coerceFloat32 = (attrKey: string, targetSize: number) => {
      const attr = g!.getAttribute(attrKey);
      if (!attr) return;
      const isInterleaved = Boolean(
        (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute,
      );
      if (
        !isInterleaved &&
        attr.array instanceof Float32Array &&
        !attr.normalized &&
        attr.itemSize === targetSize
      ) {
        return;
      }
      const f32 = new Float32Array(attr.count * targetSize);
      const srcSize = attr.itemSize;
      for (let i = 0; i < attr.count; i++) {
        const base = i * targetSize;
        f32[base] = attr.getX(i);
        if (targetSize >= 2 && srcSize >= 2) f32[base + 1] = attr.getY(i);
        if (targetSize >= 3 && srcSize >= 3) f32[base + 2] = attr.getZ(i);
      }
      g!.setAttribute(attrKey, new THREE.BufferAttribute(f32, targetSize));
    };
    coerceFloat32('position', 3);
    coerceFloat32('normal', 3);
    coerceFloat32('uv', 2);
    if (keepVertexColor) {
      coerceFloat32('color', 3);
    }

    relMatrix.multiplyMatrices(rootInv, obj.matrixWorld);
    if (relMatrix.determinant() < 0) {
      flipNonIndexedWinding(g);
    }
    g.applyMatrix4(relMatrix);

    if (options.excludeTriangleCentroid) {
      g = filterTrianglesByCentroid(g, nodeName, options.excludeTriangleCentroid);
      if (!g) {
        meshesToRemove.push(obj);
        return;
      }
    }

    scaleBitesSipsPavilionOutdoorPropGeo(g, nodeName);

    const sig = buildMaterialSignature(mat, role, castShadow, receiveShadow, renderOrder);
    let bucket = buckets.get(sig);
    if (!bucket) {
      bucket = {
        material: mat,
        role,
        castShadow,
        receiveShadow,
        renderOrder,
        geos: [],
      };
      buckets.set(sig, bucket);
    }
    bucket.geos.push(g);
    meshesToRemove.push(obj);
  });

  // Remove old unmerged static meshes and dispose their individual geometries
  for (const oldMesh of meshesToRemove) {
    oldMesh.parent?.remove(oldMesh);
    oldMesh.geometry.dispose();
  }

  // Prune now-empty intermediate GLTF transform groups to keep the scene graph lean
  const pruneEmptyGroups = (node: THREE.Object3D): void => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      pruneEmptyGroups(child);
      if (
        child.children.length === 0 &&
        !(child instanceof THREE.Mesh) &&
        !(child instanceof THREE.Light)
      ) {
        node.remove(child);
      }
    }
  };
  pruneEmptyGroups(gltfScene);

  let afterDrawCalls = 0;
  for (const bucket of buckets.values()) {
    const mergedGeo =
      bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (bucket.geos.length > 1) {
      for (const g of bucket.geos) g.dispose();
    }
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();

    const safeMatName = (bucket.material.name || bucket.role || 'Mat').replace(/[^a-zA-Z0-9_]/g, '_');
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.name = `${options.buildingId}_Merged_${safeMatName}`;
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    mergedMesh.frustumCulled = true;
    mergedMesh.userData.plazaGlbOptimized = true;
    mergedMesh.userData.plazaGlowRole = bucket.role;
    // True signage (Sign_Cerria_* fascia/parapet faces, open signs) gets a night emissive
    // path through the city window registry's always-on 'signage' kind; all other merged
    // GLB meshes (opaque walls/trim/frames like Storefront_Vintage_Red & Window_Frame_Charcoal,
    // chalkboards, and glass/fixtures already driven by attachZeroDrawCallWindowGlow) must
    // opt out of regex-based city window night lighting so dusk/night never turns them white.
    if (bucket.role === 'wall_decal_sign' && SIGNAGE_MATERIAL_RE.test(bucket.material.name || '')) {
      const signSpecId = `${options.buildingId}-sign-${safeMatName}`;
      tagCityWindowMesh(mergedMesh, {
        id: signSpecId,
        kind: 'signage',
        seed: computeDeterministicWindowSeed(signSpecId),
      });
    } else {
      mergedMesh.userData.excludeFromNightWindowLighting = true;
    }
    // Upgrade outdoor opaque building architecture to Blitz sky/moonlight shader (matching Grand Casino & Municipal Hall)
    if (
      options.windUniforms &&
      (bucket.role === 'standard' || bucket.role === 'wall_decal_sign') &&
      !bucket.material.transparent
    ) {
      upgradeMeshToBlitzWorldMaterial(mergedMesh, options.windUniforms, undefined, 0.14);
    }
    gltfScene.add(mergedMesh);
    afterDrawCalls++;
  }

  const report: CentralPlazaGlbOptimizationReport = {
    buildingId: options.buildingId,
    beforeDrawCalls,
    afterDrawCalls,
    savedDrawCalls: Math.max(0, beforeDrawCalls - afterDrawCalls),
    glowingGlassMaterials,
    glowingFixtureMaterials,
    zFightProtectedMaterials,
  };
  gltfScene.userData.plazaOptimizationReport = report;
  return report;
}
