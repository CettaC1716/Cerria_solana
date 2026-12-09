import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BlitzWindUniforms } from './cerriaShadersAndAssets';

export type LushTreeArchetypeId =
  | 'spreading_sakura'
  | 'leaning_bough'
  | 'grand_shade'
  | 'forked_grove'
  | 'tall_canopy'
  | 'windswept_arch';

export type LushTreePaletteId =
  | 'sakura_blossom'
  | 'sakura_pearl'
  | 'emerald_shade'
  | 'golden_ginkgo'
  | 'maple_crimson'
  | 'wisteria_violet'
  | 'mint_willow';

export const ALL_LUSH_TREE_ARCHETYPES: readonly LushTreeArchetypeId[] = [
  'spreading_sakura',
  'leaning_bough',
  'grand_shade',
  'forked_grove',
  'tall_canopy',
  'windswept_arch',
];

export interface LushTreePalette {
  id: LushTreePaletteId;
  leafLight: string;
  leafMid: string;
  leafShadow: string;
  leafRim: string;
  barkBase: string;
  barkHighlight: string;
  /** Subtle RGB tint multiplier applied per-tree on globally instanced trunks */
  barkTint: [number, number, number];
  mossColor: string;
  petalLight: string;
  petalMid: string;
  petalShadow: string;
}

export const LUSH_TREE_PALETTES: Readonly<Record<LushTreePaletteId, LushTreePalette>> = {
  sakura_blossom: {
    id: 'sakura_blossom',
    leafLight: '#e49ab9',
    leafMid: '#cf6e9a',
    leafShadow: '#a65077',
    leafRim: '#ebb0c9',
    barkBase: '#56392e',
    barkHighlight: '#7c5848',
    barkTint: [0.96, 0.86, 0.84],
    mossColor: '#5c8f46',
    petalLight: '#ebb0c9',
    petalMid: '#d67aa3',
    petalShadow: '#ab557c',
  },
  sakura_pearl: {
    id: 'sakura_pearl',
    leafLight: '#f0d8e4',
    leafMid: '#dbb0c4',
    leafShadow: '#b07b96',
    leafRim: '#f7e6ef',
    barkBase: '#563d35',
    barkHighlight: '#7d6056',
    barkTint: [1.02, 0.94, 0.92],
    mossColor: '#62944c',
    petalLight: '#f5e2ec',
    petalMid: '#dfbacb',
    petalShadow: '#b5849c',
  },
  emerald_shade: {
    id: 'emerald_shade',
    leafLight: '#6ca038',
    leafMid: '#2e7c32',
    leafShadow: '#215c26',
    leafRim: '#88bc4c',
    barkBase: '#6b4d34',
    barkHighlight: '#8e6b4c',
    barkTint: [1.14, 1.06, 0.88],
    mossColor: '#599d3e',
    petalLight: '#85b94d',
    petalMid: '#448e3f',
    petalShadow: '#2a692d',
  },
  golden_ginkgo: {
    id: 'golden_ginkgo',
    leafLight: '#f7db5c',
    leafMid: '#e6b830',
    leafShadow: '#b3821c',
    leafRim: '#fce888',
    barkBase: '#624b37',
    barkHighlight: '#886d54',
    barkTint: [1.10, 1.02, 0.88],
    mossColor: '#638f3e',
    petalLight: '#fae16b',
    petalMid: '#e8bc35',
    petalShadow: '#b8861e',
  },
  maple_crimson: {
    id: 'maple_crimson',
    leafLight: '#e6785e',
    leafMid: '#c8453e',
    leafShadow: '#8c282f',
    leafRim: '#f29a82',
    barkBase: '#533a33',
    barkHighlight: '#785a50',
    barkTint: [0.94, 0.84, 0.82],
    mossColor: '#5b8a42',
    petalLight: '#ed8970',
    petalMid: '#d15047',
    petalShadow: '#962f35',
  },
  wisteria_violet: {
    id: 'wisteria_violet',
    leafLight: '#c9aaf0',
    leafMid: '#9c72d4',
    leafShadow: '#6d47a3',
    leafRim: '#dcc4f7',
    barkBase: '#4f3e4e',
    barkHighlight: '#766175',
    barkTint: [0.92, 0.88, 0.98],
    mossColor: '#5c914e',
    petalLight: '#d6baf5',
    petalMid: '#a880de',
    petalShadow: '#7751ad',
  },
  mint_willow: {
    id: 'mint_willow',
    leafLight: '#72cfb3',
    leafMid: '#3da68b',
    leafShadow: '#257064',
    leafRim: '#98e3cc',
    barkBase: '#4d514b',
    barkHighlight: '#747a71',
    barkTint: [0.96, 1.02, 0.98],
    mossColor: '#4da364',
    petalLight: '#8cdbc2',
    petalMid: '#4eb399',
    petalShadow: '#2d7a6e',
  },
};

export interface CanopyClusterAnchor {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  /** 0 = deep inner shade, 0.5 = mid canopy, 1.0 = sunlit crown rim */
  layerTier: number;
  seed: number;
}

export interface LushTreeArchetypeBlueprint {
  archetype: LushTreeArchetypeId;
  trunkGeometry: THREE.BufferGeometry;
  clusters: readonly CanopyClusterAnchor[];
  canopyBounds: THREE.Box3;
}

export interface BuildLushCanopyTreeParams {
  archetype: LushTreeArchetypeId;
  palette: LushTreePaletteId;
  leafMaskTexture: THREE.Texture;
  windUniforms: BlitzWindUniforms;
  isSoftwareGl: boolean;
  scale?: number;
  seedOffset?: number;
  enableFallingPetals?: boolean;
  fallingPetalCount?: number;
  fallingPetalScale?: number;
}

export interface LushCanopyTreeHandle {
  group: THREE.Group;
  dispose: () => void;
}

export interface CityLushTreeResolvedSpec {
  archetype: LushTreeArchetypeId;
  palette: LushTreePaletteId;
  scaleXZ: number;
  scaleY: number;
  fallingPetalCount: number;
  fallingPetalScale: number;
}

export interface LushForestTreeEntry {
  treeGroup: THREE.Group;
  propId: number;
  archetype: LushTreeArchetypeId;
  palette: LushTreePaletteId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleXZ: number;
  scaleY: number;
  seedOffset: number;
  fallingPetalCount: number;
  fallingPetalScale: number;
  visible: boolean;
}

export interface BuildGlobalInstancedLushForestParams {
  entries: readonly LushForestTreeEntry[];
  leafMaskTexture: THREE.Texture;
  windUniforms: BlitzWindUniforms;
  isSoftwareGl: boolean;
  foliageShadowsEnabled: boolean;
  groupName?: string;
}

export interface GlobalInstancedLushForestHandle {
  group: THREE.Group;
  treeCount: number;
  trunkDrawCalls: number;
  canopyDrawCalls: number;
  petalDrawCalls: number;
  setFoliageShadowsEnabled: (enabled: boolean) => void;
  setVisible: (visible: boolean) => void;
  updateLeafMaskTexture: (tex: THREE.Texture) => void;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashInt01(n: number, salt: number): number {
  let h = (Math.imul(n | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

/**
 * Deterministically assigns varied trunk/branch archetypes, multi-species leaf palettes,
 * and natural tree sizes across Cerria's 40+ city trees while preserving the approved
 * showcase tree (#506 at NW Oasis Lake corner).
 */
export function resolveCityLushTreeSpec(params: {
  propId: number;
  isPurple: boolean;
  propScale: number;
  x: number;
  z: number;
}): CityLushTreeResolvedSpec {
  const { propId, isPurple, propScale, x, z } = params;

  // Keep our approved NW Oasis Lake hero tree (#506) 100% locked to its tuned showcase spec
  if (propId === 506) {
    return {
      archetype: 'spreading_sakura',
      palette: 'sakura_blossom',
      scaleXZ: propScale,
      scaleY: propScale,
      fallingPetalCount: 68,
      fallingPetalScale: 0.48,
    };
  }

  const spatialSeed = propId * 17 + Math.round(x * 3) * 31 + Math.round(z * 3) * 53;
  const rArch = hashInt01(spatialSeed, 11);
  const rPal = hashInt01(spatialSeed, 29);
  const rSize = hashInt01(spatialSeed, 47);
  const rAspect = hashInt01(spatialSeed, 71);

  const purpleArchetypes: readonly LushTreeArchetypeId[] = [
    'spreading_sakura',
    'leaning_bough',
    'forked_grove',
    'windswept_arch',
    'grand_shade',
    'tall_canopy',
  ];
  const greenArchetypes: readonly LushTreeArchetypeId[] = [
    'grand_shade',
    'tall_canopy',
    'forked_grove',
    'spreading_sakura',
    'leaning_bough',
    'windswept_arch',
  ];
  const archPool = isPurple ? purpleArchetypes : greenArchetypes;
  const archetype = archPool[Math.floor(rArch * archPool.length) % archPool.length];

  let palette: LushTreePaletteId;
  if (isPurple) {
    // Rich blossom mix anchored by Cerria's signature sakura pink
    if (rPal < 0.50) {
      palette = 'sakura_blossom';
    } else if (rPal < 0.72) {
      palette = 'sakura_pearl';
    } else if (rPal < 0.88) {
      palette = 'wisteria_violet';
    } else {
      palette = 'maple_crimson';
    }
  } else {
    // Rich leafy park & boulevard mix anchored by Cerria's lush emerald green
    if (rPal < 0.46) {
      palette = 'emerald_shade';
    } else if (rPal < 0.70) {
      palette = 'golden_ginkgo';
    } else if (rPal < 0.87) {
      palette = 'mint_willow';
    } else {
      palette = 'maple_crimson';
    }
  }

  // Natural tree size diversity (0.86x..1.20x) + subtle organic height/spread ratio
  const baseSizeMul = 0.86 + rSize * 0.34;
  const heightBias = archetype === 'tall_canopy' ? 1.07 : archetype === 'leaning_bough' ? 0.96 : 1.0;
  const spreadBias = archetype === 'grand_shade' ? 1.05 : archetype === 'tall_canopy' ? 0.92 : 1.0;
  const aspectDelta = (rAspect - 0.5) * 0.14;

  const scaleXZ = propScale * baseSizeMul * spreadBias * (1.0 - aspectDelta * 0.5);
  const scaleY = propScale * baseSizeMul * heightBias * (1.0 + aspectDelta);

  // Blossom/autumn trees drift generous petals; lush green trees shed subtle occasional leaves
  const isBlossomOrAutumn =
    palette === 'sakura_blossom' ||
    palette === 'sakura_pearl' ||
    palette === 'wisteria_violet' ||
    palette === 'maple_crimson' ||
    palette === 'golden_ginkgo';
  const fallingPetalCount = isBlossomOrAutumn ? 38 : 16;
  const fallingPetalScale = isBlossomOrAutumn ? 0.46 : 0.42;

  return {
    archetype,
    palette,
    scaleXZ,
    scaleY,
    fallingPetalCount,
    fallingPetalScale,
  };
}

/**
 * Builds a smooth tapered organic limb tube along a 3D spline with:
 * - Fluted root buttresses at base (when `isMainTrunk` is true)
 * - Packed custom vertex attribute `aBranchMeta` (vec4):
 *   x = normalized height sway weight (0..1), y = moss factor at base (0..1), z = bark grain, w = tip taper
 */
function buildOrganicTaperedBranchGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  isMainTrunk: boolean,
  capEnd: boolean,
  seed: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const ringCount = tubularSegs + 1;
  const vertsPerRing = radialSegs + 1;
  const totalVerts = ringCount * vertsPerRing + (capEnd ? 1 : 0);

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const branchMeta = new Float32Array(totalVerts * 4);
  const indices: number[] = [];

  const nVec = new THREE.Vector3();
  const vPos = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    let radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82));
    if (isMainTrunk && t < 0.28) {
      const flare = 1.0 - t / 0.28;
      radius += flare * flare * rStart * 0.44;
    }

    const heightSway = THREE.MathUtils.clamp((p.y - 0.55) / 5.4, 0, 1);
    const swayWeight = heightSway * heightSway;
    const rootMoss = isMainTrunk
      ? THREE.MathUtils.clamp(1.0 - (p.y + 0.08) / 1.35, 0, 1)
      : THREE.MathUtils.clamp(0.22 - t * 0.28, 0, 0.22);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      nVec.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();

      let flute = 1.0;
      if (isMainTrunk && t < 0.34) {
        const rootBlend = Math.pow(1.0 - t / 0.34, 1.3);
        flute += 0.16 * Math.sin(theta * 5.0 + seed * 3.1 + t * 2.4) * rootBlend;
      } else {
        flute += 0.035 * Math.sin(theta * 3.0 + t * 7.5 + seed * 4.7);
      }

      const rFinal = radius * flute;
      vPos.copy(p).addScaledVector(nVec, rFinal);

      const idx = i * vertsPerRing + j;
      positions[idx * 3] = vPos.x;
      positions[idx * 3 + 1] = vPos.y;
      positions[idx * 3 + 2] = vPos.z;
      normals[idx * 3] = nVec.x;
      normals[idx * 3 + 1] = nVec.y;
      normals[idx * 3 + 2] = nVec.z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t * (isMainTrunk ? 3.5 : 2.2);

      const mossNoise = 0.5 + 0.5 * Math.sin(theta * 3.0 + seed * 5.2 + p.y * 2.1);
      branchMeta[idx * 4] = swayWeight;
      branchMeta[idx * 4 + 1] = rootMoss * (0.55 + 0.45 * mossNoise);
      branchMeta[idx * 4 + 2] = 0.5 + 0.5 * Math.sin(theta * 4.0 + t * 9.0 + seed);
      branchMeta[idx * 4 + 3] = t;
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  if (capEnd) {
    const capIdx = ringCount * vertsPerRing;
    const tip = curve.getPointAt(1);
    const tangent = curve.getTangentAt(1);
    const heightSway = THREE.MathUtils.clamp((tip.y - 0.55) / 5.4, 0, 1);
    positions[capIdx * 3] = tip.x;
    positions[capIdx * 3 + 1] = tip.y;
    positions[capIdx * 3 + 2] = tip.z;
    normals[capIdx * 3] = tangent.x;
    normals[capIdx * 3 + 1] = tangent.y;
    normals[capIdx * 3 + 2] = tangent.z;
    uvs[capIdx * 2] = 0.5;
    uvs[capIdx * 2 + 1] = 1.0;
    branchMeta[capIdx * 4] = heightSway * heightSway;
    branchMeta[capIdx * 4 + 1] = 0;
    branchMeta[capIdx * 4 + 2] = 0.5;
    branchMeta[capIdx * 4 + 3] = 1.0;

    const lastRing = tubularSegs * vertsPerRing;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(lastRing + j, lastRing + j + 1, capIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aBranchMeta', new THREE.BufferAttribute(branchMeta, 4));
  geo.setIndex(indices);
  return geo;
}

const archetypeCache = new Map<LushTreeArchetypeId, LushTreeArchetypeBlueprint>();

/**
 * Generates and caches a sculptural multi-branching trunk + canopy anchor blueprint.
 * All 6 archetypes feature distinct trunk curves, fork heights, bough silhouettes, and
 * lush fuller top crowns while keeping lower sculptural branches visible & shady underneath.
 */
export function getLushTreeArchetypeBlueprint(
  archetype: LushTreeArchetypeId,
): LushTreeArchetypeBlueprint {
  const cached = archetypeCache.get(archetype);
  if (cached) return cached;

  const seedMap: Record<LushTreeArchetypeId, number> = {
    spreading_sakura: 20261208,
    leaning_bough: 20261219,
    grand_shade: 20261231,
    forked_grove: 20261247,
    tall_canopy: 20261263,
    windswept_arch: 20261289,
  };
  const rand = mulberry32(seedMap[archetype]);
  const branchGeos: THREE.BufferGeometry[] = [];
  const clusters: CanopyClusterAnchor[] = [];

  // 1. Main sculptural trunk curve + visible surface root buttresses
  const leanX =
    archetype === 'leaning_bough'
      ? 0.64
      : archetype === 'windswept_arch'
        ? 0.72
        : archetype === 'spreading_sakura'
          ? 0.24
          : archetype === 'forked_grove'
            ? -0.20
            : archetype === 'tall_canopy'
              ? 0.06
              : 0.08;
  const leanZ =
    archetype === 'leaning_bough'
      ? -0.28
      : archetype === 'windswept_arch'
        ? 0.34
        : archetype === 'spreading_sakura'
          ? 0.16
          : archetype === 'forked_grove'
            ? 0.18
            : -0.06;

  const forkY =
    archetype === 'forked_grove'
      ? 1.95
      : archetype === 'leaning_bough'
        ? 2.50
        : archetype === 'windswept_arch'
          ? 2.40
          : archetype === 'grand_shade'
            ? 3.05
            : archetype === 'tall_canopy'
              ? 3.35
              : 2.75;

  const topSpan = archetype === 'tall_canopy' ? 3.05 : archetype === 'grand_shade' ? 2.85 : 2.65;

  const trunkPts =
    archetype === 'windswept_arch'
      ? [
          new THREE.Vector3(0, -0.22, 0),
          new THREE.Vector3(-leanX * 0.18, 0.80, -leanZ * 0.15),
          new THREE.Vector3(leanX * 0.42, forkY * 0.64, leanZ * 0.40),
          new THREE.Vector3(leanX * 0.96, forkY, leanZ * 0.88),
          new THREE.Vector3(leanX * 1.12, forkY + 1.40, leanZ * 1.05),
          new THREE.Vector3(leanX * 0.85, forkY + topSpan, leanZ * 0.78),
        ]
      : [
          new THREE.Vector3(0, -0.22, 0),
          new THREE.Vector3(leanX * 0.15, 0.72, leanZ * 0.15),
          new THREE.Vector3(leanX * 0.55, forkY * 0.62, leanZ * 0.52),
          new THREE.Vector3(leanX, forkY, leanZ),
          new THREE.Vector3(leanX * 0.85 - 0.12, forkY + topSpan * 0.55, leanZ * 0.82 + 0.08),
          new THREE.Vector3(leanX * 0.58 - 0.06, forkY + topSpan, leanZ * 0.55 - 0.05),
        ];

  const trunkBaseR =
    archetype === 'grand_shade'
      ? 0.46
      : archetype === 'tall_canopy'
        ? 0.34
        : archetype === 'forked_grove'
          ? 0.42
          : 0.39;
  branchGeos.push(
    buildOrganicTaperedBranchGeometry(trunkPts, trunkBaseR, 0.11, 10, 7, true, true, 1.0),
  );

  // Twin-leader secondary main stem for `forked_grove` so it forms an unmistakable V-crotch silhouette!
  if (archetype === 'forked_grove') {
    const forkOrigin = new THREE.Vector3(leanX * 0.88, forkY - 0.15, leanZ * 0.85);
    const twinPts = [
      forkOrigin,
      new THREE.Vector3(forkOrigin.x + 0.62, forkY + 0.95, forkOrigin.z - 0.46),
      new THREE.Vector3(forkOrigin.x + 1.28, forkY + 2.05, forkOrigin.z - 0.92),
      new THREE.Vector3(forkOrigin.x + 1.58, forkY + 2.95, forkOrigin.z - 1.12),
    ];
    branchGeos.push(buildOrganicTaperedBranchGeometry(twinPts, 0.25, 0.075, 6, 5, false, true, 7.3));
    const twinTip = twinPts[twinPts.length - 1];
    clusters.push({
      x: twinTip.x,
      y: twinTip.y + 0.24,
      z: twinTip.z,
      scaleX: 1.18,
      scaleY: 0.88,
      scaleZ: 1.18,
      layerTier: 0.78,
      seed: rand(),
    });
  }

  // 5 grounding flared surface roots hugging the turf
  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const rAng = (rIdx / 5) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const rootLen = (archetype === 'grand_shade' ? 0.92 : 0.78) + rand() * 0.32;
    const rootPts = [
      new THREE.Vector3(Math.cos(rAng) * 0.12, 0.55 + rand() * 0.14, Math.sin(rAng) * 0.12),
      new THREE.Vector3(Math.cos(rAng) * (rootLen * 0.55), 0.16, Math.sin(rAng) * (rootLen * 0.55)),
      new THREE.Vector3(Math.cos(rAng) * rootLen, -0.20, Math.sin(rAng) * rootLen),
    ];
    branchGeos.push(
      buildOrganicTaperedBranchGeometry(rootPts, 0.16, 0.045, 4, 4, true, true, 10 + rIdx),
    );
  }

  // 2. Wide sweeping primary boughs + forked secondary limbs + airy blossom tips
  interface BoughSpec {
    angle: number;
    startY: number;
    reach: number;
    endY: number;
    archLift: number;
    radius: number;
  }

  const boughCount = archetype === 'grand_shade' ? 6 : archetype === 'windswept_arch' ? 4 : 5;
  const boughs: BoughSpec[] = [];
  for (let i = 0; i < boughCount; i++) {
    const baseAngle =
      archetype === 'windswept_arch'
        ? -0.75 + (i / (boughCount - 1)) * 2.85 + 0.35
        : (i / boughCount) * Math.PI * 2 + (archetype === 'leaning_bough' ? 0.25 : 0.48);
    const angle = baseAngle + (rand() - 0.5) * 0.32;
    const isHeroLowBough =
      i === 0 && (archetype === 'spreading_sakura' || archetype === 'leaning_bough');
    const startY = forkY + (i % 2 === 0 ? -0.15 : 0.38) + rand() * 0.35;
    const reach = isHeroLowBough
      ? 3.35 + rand() * 0.40
      : archetype === 'grand_shade'
        ? 3.10 + rand() * 0.45
        : archetype === 'tall_canopy'
          ? 2.25 + rand() * 0.42
          : archetype === 'windswept_arch'
            ? 3.05 + rand() * 0.52
            : 2.65 + rand() * 0.55;
    const endY = isHeroLowBough
      ? 3.95 + rand() * 0.30
      : archetype === 'tall_canopy'
        ? 5.35 + (i % 3) * 0.35 + rand() * 0.42
        : archetype === 'grand_shade'
          ? 4.75 + (i % 3) * 0.40 + rand() * 0.42
          : 4.45 + (i % 3) * 0.38 + rand() * 0.42;
    const archLift = archetype === 'tall_canopy' ? 0.68 + rand() * 0.35 : 0.52 + rand() * 0.40;
    const radius = isHeroLowBough ? 0.20 : 0.165 + rand() * 0.032;
    boughs.push({ angle, startY, reach, endY, archLift, radius });
  }

  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const findTrunkAnchorAtY = (targetY: number): THREE.Vector3 => {
    const t = THREE.MathUtils.clamp((targetY + 0.22) / (forkY + topSpan + 0.22), 0.35, 0.88);
    return trunkCurve.getPointAt(t);
  };

  for (let bi = 0; bi < boughs.length; bi++) {
    const b = boughs[bi];
    const origin = findTrunkAnchorAtY(b.startY);
    const dirX = Math.cos(b.angle);
    const dirZ = Math.sin(b.angle);
    const sideX = -dirZ;
    const sideZ = dirX;
    const curveTwist = (bi % 2 === 0 ? 1 : -1) * (0.28 + rand() * 0.24);

    const mid1 = new THREE.Vector3(
      origin.x + dirX * (b.reach * 0.38) + sideX * curveTwist * 0.5,
      THREE.MathUtils.lerp(origin.y, b.endY, 0.42) + b.archLift * 0.42,
      origin.z + dirZ * (b.reach * 0.38) + sideZ * curveTwist * 0.5,
    );
    const mid2 = new THREE.Vector3(
      origin.x + dirX * (b.reach * 0.74) + sideX * curveTwist,
      THREE.MathUtils.lerp(origin.y, b.endY, 0.80) + b.archLift * 0.35,
      origin.z + dirZ * (b.reach * 0.74) + sideZ * curveTwist,
    );
    const tip = new THREE.Vector3(
      origin.x + dirX * b.reach + sideX * curveTwist * 0.65,
      b.endY,
      origin.z + dirZ * b.reach + sideZ * curveTwist * 0.65,
    );

    const boughPts = [origin, mid1, mid2, tip];
    branchGeos.push(
      buildOrganicTaperedBranchGeometry(boughPts, b.radius, 0.055, 6, 5, false, true, 30 + bi),
    );

    // Distinct airy umbrella cloud at primary bough tip (leaving inner branch forks visible!)
    clusters.push({
      x: tip.x + dirX * 0.16,
      y: tip.y + 0.14,
      z: tip.z + dirZ * 0.16,
      scaleX: 1.04 + rand() * 0.20,
      scaleY: 0.72 + rand() * 0.14,
      scaleZ: 1.04 + rand() * 0.20,
      layerTier: 0.46 + rand() * 0.24,
      seed: rand(),
    });

    // Subtle shadowed under-pad tucked slightly beneath outer bough for shady depth
    if (bi % 2 === 0) {
      clusters.push({
        x: THREE.MathUtils.lerp(mid1.x, tip.x, 0.62),
        y: THREE.MathUtils.lerp(mid1.y, tip.y, 0.62) - 0.10,
        z: THREE.MathUtils.lerp(mid1.z, tip.z, 0.62),
        scaleX: 0.86 + rand() * 0.16,
        scaleY: 0.60 + rand() * 0.12,
        scaleZ: 0.86 + rand() * 0.16,
        layerTier: 0.08 + rand() * 0.14,
        seed: rand(),
      });
    }

    // Two forked secondary limbs fanning left & right from each primary bough
    for (const forkSide of [-1, 1] as const) {
      const forkAng = b.angle + forkSide * (0.52 + rand() * 0.26);
      const fDirX = Math.cos(forkAng);
      const fDirZ = Math.sin(forkAng);
      const fStart = forkSide < 0 ? mid1.clone().lerp(mid2, 0.35) : mid1.clone().lerp(mid2, 0.72);
      const fLen = (archetype === 'tall_canopy' ? 1.08 : 1.32) + rand() * 0.50;
      const fMid = new THREE.Vector3(
        fStart.x + fDirX * (fLen * 0.52),
        fStart.y + 0.38 + rand() * 0.28,
        fStart.z + fDirZ * (fLen * 0.52),
      );
      const fTip = new THREE.Vector3(
        fStart.x + fDirX * fLen,
        fStart.y + (archetype === 'tall_canopy' ? 0.84 : 0.62) + rand() * 0.42,
        fStart.z + fDirZ * fLen,
      );
      branchGeos.push(
        buildOrganicTaperedBranchGeometry(
          [fStart, fMid, fTip],
          b.radius * 0.56,
          0.032,
          4,
          4,
          false,
          true,
          80 + bi * 3 + (forkSide > 0 ? 1 : 0),
        ),
      );

      // Crisp airy blossom cloud crowning each secondary branch tip
      clusters.push({
        x: fTip.x + fDirX * 0.12,
        y: fTip.y + 0.12,
        z: fTip.z + fDirZ * 0.12,
        scaleX: 0.90 + rand() * 0.20,
        scaleY: 0.64 + rand() * 0.14,
        scaleZ: 0.90 + rand() * 0.20,
        layerTier: forkSide > 0 ? 0.68 + rand() * 0.24 : 0.32 + rand() * 0.26,
        seed: rand(),
      });
    }
  }

  // 3. Upper central crown branches & lush tiered dome (fuller top silhouette while lower forks breathe)
  const crownApex = trunkPts[trunkPts.length - 1];
  for (let ui = 0; ui < 4; ui++) {
    const uAng = (ui / 4) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.28;
    const uStart = trunkCurve.getPointAt(0.76 + ui * 0.045);
    const uReach = (archetype === 'tall_canopy' ? 1.12 : 1.28) + rand() * 0.44;
    const uTip = new THREE.Vector3(
      uStart.x + Math.cos(uAng) * uReach,
      crownApex.y + 0.44 + rand() * 0.36,
      uStart.z + Math.sin(uAng) * uReach,
    );
    const uMid = uStart.clone().lerp(uTip, 0.5);
    uMid.y += 0.26;
    branchGeos.push(
      buildOrganicTaperedBranchGeometry([uStart, uMid, uTip], 0.11, 0.032, 4, 4, false, true, 160 + ui),
    );
    clusters.push({
      x: uTip.x,
      y: uTip.y + 0.18,
      z: uTip.z,
      scaleX: 1.14 + rand() * 0.18,
      scaleY: 0.84 + rand() * 0.14,
      scaleZ: 1.14 + rand() * 0.18,
      layerTier: 0.66 + rand() * 0.24,
      seed: rand(),
    });
  }

  // Two soft upper-shoulder clouds filling top crown gaps without blocking the lower branch forks
  for (let si = 0; si < 2; si++) {
    const sAng = si * Math.PI + 0.78 + rand() * 0.45;
    const sRad = 0.88 + rand() * 0.34;
    clusters.push({
      x: crownApex.x + Math.cos(sAng) * sRad,
      y: crownApex.y + 0.46 + si * 0.18,
      z: crownApex.z + Math.sin(sAng) * sRad,
      scaleX: 1.08 + rand() * 0.14,
      scaleY: 0.82 + rand() * 0.12,
      scaleZ: 1.08 + rand() * 0.14,
      layerTier: 0.72 + rand() * 0.18,
      seed: rand(),
    });
  }

  // Full billowy crowning apex dome
  clusters.push({
    x: crownApex.x,
    y: crownApex.y + 0.74,
    z: crownApex.z,
    scaleX: 1.24,
    scaleY: 0.92,
    scaleZ: 1.24,
    layerTier: 0.88,
    seed: rand(),
  });

  const mergedTrunk = mergeGeometries(branchGeos, false);
  for (let i = 0; i < branchGeos.length; i++) branchGeos[i].dispose();
  mergedTrunk.computeBoundingBox();
  mergedTrunk.computeBoundingSphere();

  const canopyBounds = new THREE.Box3();
  for (const cl of clusters) {
    canopyBounds.expandByPoint(new THREE.Vector3(cl.x - cl.scaleX, cl.y - cl.scaleY, cl.z - cl.scaleZ));
    canopyBounds.expandByPoint(new THREE.Vector3(cl.x + cl.scaleX, cl.y + cl.scaleY, cl.z + cl.scaleZ));
  }

  const blueprint: LushTreeArchetypeBlueprint = {
    archetype,
    trunkGeometry: mergedTrunk,
    clusters,
    canopyBounds,
  };
  archetypeCache.set(archetype, blueprint);
  return blueprint;
}

// ============================================================================
// SHARED CLUSTER GEOMETRY (preserves Cerria's exact crisp botanical leaf shape!)
// ============================================================================
const sharedLushClusterGeoCache = new Map<number, THREE.BufferGeometry>();

function getSharedLushClusterGeometry(planesPerCluster: number): THREE.BufferGeometry {
  const existing = sharedLushClusterGeoCache.get(planesPerCluster);
  if (existing) return existing;

  const planeSize = 0.64;
  const rand = mulberry32(1431691);
  const planes: THREE.BufferGeometry[] = [];
  const leafCenters = new Float32Array(planesPerCluster * 4 * 3);
  const leafLocalPos = new Float32Array(planesPerCluster * 4 * 3);
  const leafPlaneSeed = new Float32Array(planesPerCluster * 4);

  for (let a = 0; a < planesPerCluster; a++) {
    const plane = new THREE.PlaneGeometry(planeSize, planeSize);
    const seed = rand();
    const radius = 1 - Math.pow(rand(), 2.8);
    const phi = Math.PI * 2 * rand();
    const theta = Math.PI * rand();
    const sph = new THREE.Spherical(radius, theta, phi);
    const center = new THREE.Vector3().setFromSpherical(sph);
    const radialNormal = center.clone().normalize();

    const posAttr = plane.attributes.position;
    const normAttr = plane.attributes.normal;
    for (let v = 0; v < 4; v++) {
      const vertIdx = a * 4 + v;
      const s3 = v * 3;
      const f3 = vertIdx * 3;
      const p = new THREE.Vector3(posAttr.array[s3], posAttr.array[s3 + 1], posAttr.array[s3 + 2]);
      leafCenters[f3] = center.x;
      leafCenters[f3 + 1] = center.y;
      leafCenters[f3 + 2] = center.z;
      leafLocalPos[f3] = p.x;
      leafLocalPos[f3 + 1] = p.y;
      leafLocalPos[f3 + 2] = p.z;
      leafPlaneSeed[vertIdx] = seed;

      const blended = p.clone().lerp(radialNormal, 0.82).normalize();
      normAttr.array[s3] = blended.x;
      normAttr.array[s3 + 1] = blended.y;
      normAttr.array[s3 + 2] = blended.z;
    }
    planes.push(plane);
  }

  const merged = mergeGeometries(planes, false);
  for (let i = 0; i < planes.length; i++) planes[i].dispose();
  merged.setAttribute('aLeafCenter', new THREE.BufferAttribute(leafCenters, 3));
  merged.setAttribute('aLeafLocalPos', new THREE.BufferAttribute(leafLocalPos, 3));
  merged.setAttribute('aLeafPlaneSeed', new THREE.BufferAttribute(leafPlaneSeed, 1));
  merged.boundingBox = new THREE.Box3(new THREE.Vector3(-8, -2, -8), new THREE.Vector3(8, 12, 8));
  merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.8, 0), 10.5);
  sharedLushClusterGeoCache.set(planesPerCluster, merged);
  return merged;
}

// ============================================================================
// SHARED PROCEDURAL DELICATE SAKURA PETAL TEXTURE (128x128 POT) + SHADOW PROXY
// ============================================================================
let sharedPetalTex: THREE.CanvasTexture | null = null;
let sharedCanopyShadowProxyGeo: THREE.BufferGeometry | null = null;
let sharedCanopyShadowProxyMat: THREE.MeshBasicMaterial | null = null;

function getSharedCanopyShadowProxy(): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
} {
  if (!sharedCanopyShadowProxyGeo) {
    // 8-triangle opaque octahedron proxy per cluster for ultra-fast Early-Z shadow depth speed
    sharedCanopyShadowProxyGeo = new THREE.OctahedronGeometry(0.92, 0);
  }
  if (!sharedCanopyShadowProxyMat) {
    sharedCanopyShadowProxyMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
    });
  }
  return {
    geometry: sharedCanopyShadowProxyGeo,
    material: sharedCanopyShadowProxyMat,
  };
}

function getSharedDelicatePetalTexture(): THREE.CanvasTexture {
  if (sharedPetalTex) return sharedPetalTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Crisp botanical cherry-blossom / leaf petal silhouette with soft central notch
    ctx.save();
    ctx.translate(64, 64);
    const grad = ctx.createRadialGradient(-8, -6, 6, 0, 0, 56);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.75, 'rgba(246,246,246,0.98)');
    grad.addColorStop(1, 'rgba(225,225,225,0.85)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.bezierCurveTo(-36, -34, 16, -40, 48, -10);
    ctx.lineTo(38, 0);
    ctx.lineTo(48, 10);
    ctx.bezierCurveTo(16, 40, -36, 34, -48, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedPetalTex = tex;
  return tex;
}

// ============================================================================
// SHARED GPU MATERIALS PER PALETTE & WIND RIG (100% GLOBAL-INSTANCING READY!)
// ============================================================================
interface CachedPaletteMaterials {
  trunkMat: THREE.ShaderMaterial;
  foliageMat: THREE.ShaderMaterial;
  foliageDepthMat: THREE.ShaderMaterial;
  petalMat: THREE.ShaderMaterial;
}

const paletteMaterialCache = new WeakMap<
  BlitzWindUniforms,
  Partial<Record<LushTreePaletteId, CachedPaletteMaterials>>
>();

const sharedInstancedTrunkMatCache = new WeakMap<BlitzWindUniforms, THREE.ShaderMaterial>();

function createLushBarkShaderMaterial(
  barkBaseHex: string,
  barkHighlightHex: string,
  mossHex: string,
  windUniforms: BlitzWindUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uBarkBase: { value: new THREE.Color(barkBaseHex) },
      uBarkHighlight: { value: new THREE.Color(barkHighlightHex) },
      uMossColor: { value: new THREE.Color(mossHex) },
      uLightDirection: windUniforms.uLightDirection,
      uLightColor: windUniforms.uLightColor,
      uWindPhase: windUniforms.uWindPhase,
      uWindDirection: windUniforms.uWindDirection,
      uWindStrength: windUniforms.uWindStrength,
      uWindGust: windUniforms.uWindGust,
    },
    fog: true,
    vertexShader: /* glsl */ `
      attribute vec4 aBranchMeta;

      uniform float uWindPhase;
      uniform vec2 uWindDirection;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vBranchMeta;
      varying vec3 vWorldPos;
      varying vec3 vBarkTint;
      #include <fog_pars_vertex>

      void main() {
        vUv = uv;
        vBranchMeta = aBranchMeta;
        vec3 pos = position;

        #ifdef USE_INSTANCING
          mat4 instModel = modelMatrix * instanceMatrix;
        #else
          mat4 instModel = modelMatrix;
        #endif

        #ifdef USE_INSTANCING_COLOR
          vBarkTint = instanceColor;
        #else
          vBarkTint = vec3(1.0);
        #endif

        vec3 treeOrigin = instModel[3].xyz;
        float spatial = dot(treeOrigin.xz, vec2(0.14, 0.11));
        float windAmp = max(0.55, uWindStrength);
        float bendWave =
          sin(uWindPhase * 0.42 - spatial) * 0.68 +
          sin(uWindPhase * 0.23 + spatial * 0.5) * 0.32;
        float bend = (bendWave * 0.16 + uWindGust * 0.14) * windAmp * aBranchMeta.x;

        vec4 worldPosition = instModel * vec4(pos, 1.0);
        // Apply breeze sway in world space so all instanced trees lean together with the wind
        worldPosition.x += uWindDirection.x * bend;
        worldPosition.z += uWindDirection.y * bend;
        worldPosition.y -= abs(bend) * 0.10;

        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(instModel) * normal);

        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBarkBase;
      uniform vec3 uBarkHighlight;
      uniform vec3 uMossColor;
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;

      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vBranchMeta;
      varying vec3 vWorldPos;
      varying vec3 vBarkTint;
      #include <fog_pars_fragment>

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDirection);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float litBand = smoothstep(-0.35, 0.45, ndl);
        float sunRim = smoothstep(0.55, 0.96, ndl) * 0.35;

        // Subtle longitudinal bark striations + painterly paper grain
        float striation = sin(vUv.x * 42.0 + sin(vUv.y * 8.0) * 1.4) * 0.5 + 0.5;
        float grain = hash21(floor(vUv * vec2(32.0, 56.0)));
        float barkTone = mix(0.84, 1.12, striation * 0.65 + grain * 0.35);

        vec3 tintedBase = uBarkBase * vBarkTint;
        vec3 tintedHi = uBarkHighlight * vBarkTint;
        vec3 shadeBark = tintedBase * vec3(0.68, 0.65, 0.72);
        vec3 barkCol = mix(shadeBark, tintedBase, litBand) * barkTone;
        barkCol = mix(barkCol, tintedHi, sunRim + vBranchMeta.z * 0.14 * litBand);

        // Soft spring moss clinging around the fluted root collar & lower trunk
        float mossMask = smoothstep(0.28, 0.78, vBranchMeta.y + max(0.0, N.y) * 0.25);
        vec3 mossCol = uMossColor * (0.68 + 0.38 * litBand);
        barkCol = mix(barkCol, mossCol, mossMask * 0.68);

        // Soft watercolor ink-edge fresnel so trunk silhouette stays crisp against lush foliage
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.6);
        barkCol *= (1.0 - fresnel * 0.18);
        barkCol *= mix(vec3(0.78), uLightColor, 0.24);

        gl_FragColor = vec4(barkCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

function getOrCreateSharedInstancedTrunkMaterial(
  windUniforms: BlitzWindUniforms,
): THREE.ShaderMaterial {
  const existing = sharedInstancedTrunkMatCache.get(windUniforms);
  if (existing) return existing;
  // Neutral warm cherry-oak base modulated per tree instance by `instanceColor` (`barkTint`)
  const mat = createLushBarkShaderMaterial('#5c4134', '#856250', '#5c9146', windUniforms);
  sharedInstancedTrunkMatCache.set(windUniforms, mat);
  return mat;
}

function getOrCreatePaletteMaterials(
  paletteId: LushTreePaletteId,
  leafMaskTexture: THREE.Texture,
  windUniforms: BlitzWindUniforms,
): CachedPaletteMaterials {
  let byPalette = paletteMaterialCache.get(windUniforms);
  if (!byPalette) {
    byPalette = {};
    paletteMaterialCache.set(windUniforms, byPalette);
  }
  const existing = byPalette[paletteId];
  if (existing) {
    existing.foliageMat.uniforms.uLeafTex.value = leafMaskTexture;
    existing.foliageDepthMat.uniforms.uLeafTex.value = leafMaskTexture;
    return existing;
  }

  const pal = LUSH_TREE_PALETTES[paletteId];

  // 1. Painterly Watercolor-Bark Trunk & Branch Shader
  const trunkMat = createLushBarkShaderMaterial(
    pal.barkBase,
    pal.barkHighlight,
    pal.mossColor,
    windUniforms,
  );

  // 2. Layered Watercolor-Canopy Shader preserving Cerria's EXACT botanical leaf silhouette (`uLeafTex`)
  //    Uses `instanceColor.r` as `layerTier` (0 = deep inner shade, 0.5 = mid canopy, 1.0 = sunlit rim),
  //    `instanceColor.g` as per-cluster warm/cool pigment variation, and `instanceColor.b` as sway phase!
  const foliageMat = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uLeafTex: { value: leafMaskTexture },
      uLeafLight: { value: new THREE.Color(pal.leafLight) },
      uLeafMid: { value: new THREE.Color(pal.leafMid) },
      uLeafShadow: { value: new THREE.Color(pal.leafShadow) },
      uLeafRim: { value: new THREE.Color(pal.leafRim) },
      uLeafScale: { value: 1.12 },
      uAlphaThreshold: { value: 0.29 },
      uLightDirection: windUniforms.uLightDirection,
      uLightColor: windUniforms.uLightColor,
      uWindPhase: windUniforms.uWindPhase,
      uWindDirection: windUniforms.uWindDirection,
      uWindStrength: windUniforms.uWindStrength,
      uWindGust: windUniforms.uWindGust,
    },
    fog: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aLeafCenter;
      attribute vec3 aLeafLocalPos;
      attribute float aLeafPlaneSeed;

      uniform float uLeafScale;
      uniform float uWindPhase;
      uniform vec2 uWindDirection;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying float vLayerTier;
      varying float vPigmentVar;
      varying float vPlaneSeed;
      varying vec3 vWorldPos;
      #include <fog_pars_vertex>

      void main() {
        vUv = uv;
        vPlaneSeed = aLeafPlaneSeed;

        #ifdef USE_INSTANCING_COLOR
          vLayerTier = instanceColor.r;
          vPigmentVar = instanceColor.g;
          float clusterPhase = instanceColor.b * 6.2831853;
        #else
          vLayerTier = 0.55;
          vPigmentVar = 0.5;
          float clusterPhase = 0.0;
        #endif

        mat4 instWorld = modelMatrix * instanceMatrix;
        vec3 clusterOrigin = instWorld[3].xyz;
        float windAmp = max(0.65, uWindStrength);
        float spatialPhase =
          dot(clusterOrigin.xz, vec2(0.16, 0.13)) + dot(aLeafCenter.xz, vec2(0.28, 0.22)) + clusterPhase * 0.35;
        float swayFactor = smoothstep(-0.75, 1.0, aLeafCenter.y) * (0.65 + 0.55 * vLayerTier);

        float angle =
          aLeafPlaneSeed * 6.2831853 +
          sin(uWindPhase * 1.02 + aLeafPlaneSeed * 19.3 + spatialPhase) * 0.25 * windAmp * swayFactor;
        float s = sin(angle);
        float c = cos(angle);
        vec3 scaledLocal = aLeafLocalPos * uLeafScale;
        float rotX = scaledLocal.x * c - scaledLocal.y * s;
        float rotY = scaledLocal.x * s + scaledLocal.y * c;

        mat4 mv = viewMatrix * instWorld;
        vec3 camRight = normalize(vec3(mv[0][0], mv[1][0], mv[2][0]));
        vec3 camUp = normalize(vec3(mv[0][1], mv[1][1], mv[2][1]));
        vec3 camFwd = normalize(vec3(mv[0][2], mv[1][2], mv[2][2]));

        // Organic trunk+branch sway lag + gust ripple across the broad umbrella
        float macroWave =
          sin(uWindPhase * 0.42 - spatialPhase) * 0.66 +
          sin(uWindPhase * 0.23 + spatialPhase * 0.55) * 0.34;
        float crownSway = (macroWave * 0.36 + uWindGust * 0.26) * windAmp * swayFactor;
        float leafFlutter =
          sin(uWindPhase * 1.35 + aLeafPlaneSeed * 6.2831853 + aLeafCenter.x * 0.95) *
          0.14 * windAmp * swayFactor;
        float sway = crownSway + leafFlutter;
        float vertBob =
          (cos(uWindPhase * 0.54 - spatialPhase) * 0.08 +
            sin(uWindPhase * 1.25 + aLeafPlaneSeed * 6.2831853) * 0.05) *
          windAmp * swayFactor;

        vec3 windDisp = vec3(
          uWindDirection.x * sway - uWindDirection.y * leafFlutter * 0.45,
          vertBob,
          uWindDirection.y * sway + uWindDirection.x * leafFlutter * 0.45
        );

        vec3 localPos =
          aLeafCenter +
          camRight * rotX +
          camUp * rotY +
          camFwd * ((aLeafPlaneSeed - 0.5) * 0.025);

        vSphereNormal = normalize(mat3(instWorld) * normalize(aLeafCenter + vec3(0.0, 0.24, 0.0)));
        vec4 worldPos = instWorld * vec4(localPos, 1.0);
        // Apply world-space wind displacement scaled smoothly so zero-scaled hidden trees stay at origin
        float instScaleLen = clamp(length(instWorld[0].xyz), 0.0, 2.0);
        worldPos.xyz += windDisp * instScaleLen;
        vWorldPos = worldPos.xyz;

        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLeafTex;
      uniform vec3 uLeafLight;
      uniform vec3 uLeafMid;
      uniform vec3 uLeafShadow;
      uniform vec3 uLeafRim;
      uniform float uAlphaThreshold;
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying float vLayerTier;
      varying float vPigmentVar;
      varying float vPlaneSeed;
      varying vec3 vWorldPos;
      #include <fog_pars_fragment>

      void main() {
        float mask = texture2D(uLeafTex, vUv).r;
        if (mask < uAlphaThreshold) discard;

        vec3 N = normalize(vSphereNormal);
        vec3 L = normalize(uLightDirection);
        float rawDot = dot(N, L);

        // Match Cerria's native tree cel/watercolor lighting so sakura pink & other palettes blend seamlessly day & night
        float shadowMask = smoothstep(-0.54, 0.32, rawDot);
        float tierBias = (vLayerTier - 0.5) * 0.16;
        float midMask = clamp(shadowMask + tierBias, 0.0, 1.0);
        float sunKiss = smoothstep(0.38, 0.98, rawDot) * (0.28 + 0.10 * vLayerTier);
        vec3 baseCol = mix(uLeafShadow, uLeafMid, midMask);
        baseCol = mix(baseCol, uLeafLight, sunKiss);

        // Gentle upper blossom rim (matches native Cerria warmth without blowing out to white)
        float sunRim = smoothstep(0.72, 0.99, rawDot) * (0.04 + 0.06 * vLayerTier);
        baseCol = mix(baseCol, uLeafRim, sunRim);

        float pigmentWash = 0.85 + 0.12 * fract(vPlaneSeed * 13.37 + vPigmentVar * 3.1);
        vec3 finalCol = baseCol * pigmentWash * mix(vec3(0.90), uLightColor, 0.18);

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  // 3. Real Directional Cast-Shadow Depth Material (used on standalone single-tree mode)
  const foliageDepthMat = new THREE.ShaderMaterial({
    uniforms: {
      uLeafTex: { value: leafMaskTexture },
      uLeafScale: { value: 0.76 },
      uAlphaThreshold: { value: 0.40 },
      uWindPhase: windUniforms.uWindPhase,
      uWindDirection: windUniforms.uWindDirection,
      uWindStrength: windUniforms.uWindStrength,
      uWindGust: windUniforms.uWindGust,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aLeafCenter;
      attribute vec3 aLeafLocalPos;
      attribute float aLeafPlaneSeed;

      uniform float uLeafScale;
      uniform float uWindPhase;
      uniform vec2 uWindDirection;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec2 vUv;
      varying float vHighPrecisionZW[2];

      void main() {
        vUv = uv;
        mat4 instWorld = modelMatrix * instanceMatrix;
        vec3 clusterOrigin = instWorld[3].xyz;
        float windAmp = max(0.65, uWindStrength);
        float spatialPhase = dot(clusterOrigin.xz, vec2(0.16, 0.13)) + dot(aLeafCenter.xz, vec2(0.28, 0.22));
        float swayFactor = smoothstep(-0.75, 1.0, aLeafCenter.y);

        float angle = aLeafPlaneSeed * 6.2831853 + sin(uWindPhase * 1.02 + aLeafPlaneSeed * 19.3 + spatialPhase) * 0.22 * windAmp * swayFactor;
        float s = sin(angle);
        float c = cos(angle);
        vec3 scaledLocal = aLeafLocalPos * uLeafScale;
        float rotX = scaledLocal.x * c - scaledLocal.y * s;
        float rotY = scaledLocal.x * s + scaledLocal.y * c;

        mat4 mv = viewMatrix * instWorld;
        vec3 camRight = normalize(vec3(mv[0][0], mv[1][0], mv[2][0]));
        vec3 camUp = normalize(vec3(mv[0][1], mv[1][1], mv[2][1]));

        float sway = (sin(uWindPhase * 0.42 - spatialPhase) * 0.26 + uWindGust * 0.22) * windAmp * swayFactor;
        vec3 localPos = aLeafCenter + camRight * rotX + camUp * rotY + vec3(uWindDirection.x * sway, 0.0, uWindDirection.y * sway);
        gl_Position = projectionMatrix * mv * vec4(localPos, 1.0);
        vHighPrecisionZW[0] = gl_Position.z;
        vHighPrecisionZW[1] = gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D uLeafTex;
      uniform float uAlphaThreshold;
      varying vec2 vUv;
      varying float vHighPrecisionZW[2];
      void main() {
        if (texture2D(uLeafTex, vUv).r < uAlphaThreshold) discard;
        float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
        gl_FragColor = packDepthToRGBA(fragCoordZ);
      }
    `,
    side: THREE.DoubleSide,
  });

  // 4. Delicate GPU Falling Petals Material (supports global instancing across all trees of a palette!)
  const petalMat = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uPetalTex: { value: getSharedDelicatePetalTexture() },
      uPetalLight: { value: new THREE.Color(pal.petalLight) },
      uPetalMid: { value: new THREE.Color(pal.petalMid) },
      uPetalShadow: { value: new THREE.Color(pal.petalShadow) },
      uLightColor: windUniforms.uLightColor,
      uWindPhase: windUniforms.uWindPhase,
      uWindDirection: windUniforms.uWindDirection,
      uWindStrength: windUniforms.uWindStrength,
      uWindGust: windUniforms.uWindGust,
    },
    fog: true,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aOrigin;
      attribute vec4 aParam;

      uniform float uWindPhase;
      uniform vec2 uWindDirection;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying float vFacing;
      #include <fog_pars_vertex>

      mat3 rotXYZ(vec3 r) {
        float cx = cos(r.x), sx = sin(r.x);
        float cy = cos(r.y), sy = sin(r.y);
        float cz = cos(r.z), sz = sin(r.z);
        return mat3(
          cy * cz, -cy * sz, sy,
          sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
          -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy
        );
      }

      void main() {
        vUv = uv;
        vSeed = aParam.z;

        #ifdef USE_INSTANCING
          mat4 instWorld = modelMatrix * instanceMatrix;
        #else
          mat4 instWorld = modelMatrix;
        #endif

        float treeScale = length(instWorld[0].xyz);
        if (treeScale < 0.001) {
          vAlpha = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float cycle = 10.0;
        float t = uWindPhase * 0.55;
        float localT = mod(t - aParam.x + cycle * 4.0, cycle);
        float age = localT / aParam.y;
        if (age < 0.0 || age > 1.0) {
          vAlpha = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Transform tree-local spawn anchor into world space, then apply global wind & gravity
        vec3 treeRootWorld = instWorld[3].xyz;
        vec3 spawnWorld = (instWorld * vec4(aOrigin.xyz, 1.0)).xyz;
        float scaleFactor = clamp(treeScale, 0.55, 1.65);

        float windAmp = max(0.55, uWindStrength) + uWindGust * 0.75;
        float driftDist = (1.15 + aParam.z * 1.45) * windAmp * pow(age, 0.88) * scaleFactor;
        float glideFreq = 3.2 + aParam.z * 2.4;
        float swayPerp = sin(age * glideFreq + aParam.z * 12.0) * 0.52 * age * scaleFactor;
        float dropY = (-(0.65 * age + 3.45 * age * age) * (0.85 + 0.30 * aParam.z)
          + sin(age * glideFreq * 1.4 + aParam.z * 6.0) * 0.14) * scaleFactor;

        vec2 wDir = length(uWindDirection) > 0.001 ? normalize(uWindDirection) : vec2(0.85, 0.52);
        vec2 wPerp = vec2(-wDir.y, wDir.x);

        vec3 petalCenterWorld = spawnWorld + vec3(
          wDir.x * driftDist + wPerp.x * swayPerp,
          dropY,
          wDir.y * driftDist + wPerp.y * swayPerp
        );

        float heightAboveBase = petalCenterWorld.y - treeRootWorld.y;
        float groundFade = smoothstep(0.10, 0.65, heightAboveBase);
        vAlpha = smoothstep(0.0, 0.10, age) * (1.0 - smoothstep(0.76, 1.0, age)) * groundFade;

        vec3 rotAngles = vec3(
          age * (3.6 + aParam.z * 2.8) + aParam.z * 6.28,
          age * (2.6 + aParam.z * 2.2) + sin(age * glideFreq) * 0.9,
          sin(age * glideFreq + aParam.z * 4.5) * 1.25
        );
        mat3 R = rotXYZ(rotAngles);
        vec3 localPos = R * (position * (aParam.w * scaleFactor));
        vec3 nrm = normalize(R * normal);
        vFacing = abs(nrm.y) * 0.65 + (nrm.x * 0.5 + 0.5) * 0.35;

        vec4 mvPosition = viewMatrix * vec4(petalCenterWorld + localPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPetalTex;
      uniform vec3 uPetalLight;
      uniform vec3 uPetalMid;
      uniform vec3 uPetalShadow;
      uniform vec3 uLightColor;

      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying float vFacing;
      #include <fog_pars_fragment>

      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 tex = texture2D(uPetalTex, vUv);
        if (tex.a < 0.22) discard;

        vec3 col = mix(uPetalMid, uPetalLight, smoothstep(0.18, 0.82, vSeed * 0.45 + vFacing * 0.55));
        col = mix(uPetalShadow, col, 0.48 + 0.52 * vFacing);
        col *= mix(vec3(0.88), uLightColor, 0.20);

        gl_FragColor = vec4(col, tex.a * vAlpha * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const bundle: CachedPaletteMaterials = {
    trunkMat,
    foliageMat,
    foliageDepthMat,
    petalMat,
  };
  byPalette[paletteId] = bundle;
  return bundle;
}

function createCurvedPetalBaseGeometry(): THREE.PlaneGeometry {
  const petalGeo = new THREE.PlaneGeometry(0.38, 0.24, 2, 1);
  const pPos = petalGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    pPos.setZ(i, -0.025 * (px * px * 5.0 + py * py * 4.0));
  }
  petalGeo.computeVertexNormals();
  return petalGeo;
}

/**
 * Builds a single standalone Lush Spreading Canopy Tree (3 draw calls total).
 * Great for isolated hero/preview placement; for city-wide forests prefer
 * `buildGlobalInstancedLushForest`.
 */
export function buildLushCanopyTree(params: BuildLushCanopyTreeParams): LushCanopyTreeHandle {
  const {
    archetype,
    palette,
    leafMaskTexture,
    windUniforms,
    isSoftwareGl,
    scale = 1.0,
    seedOffset = 0,
    enableFallingPetals = true,
    fallingPetalCount = 96,
    fallingPetalScale = 0.48,
  } = params;

  const blueprint = getLushTreeArchetypeBlueprint(archetype);
  const mats = getOrCreatePaletteMaterials(palette, leafMaskTexture, windUniforms);

  const root = new THREE.Group();
  root.name = `LushCanopyTree_${archetype}_${palette}`;
  root.scale.setScalar(scale);

  // 1. Sculptural spreading trunk & branches (1 draw call)
  const trunkMesh = new THREE.Mesh(blueprint.trunkGeometry, mats.trunkMat);
  trunkMesh.name = 'LushTreeTrunkAndBoughs';
  trunkMesh.castShadow = !isSoftwareGl;
  trunkMesh.receiveShadow = !isSoftwareGl;
  trunkMesh.frustumCulled = true;
  root.add(trunkMesh);

  // 2. Multi-layer shady canopy using Cerria's exact botanical leaf silhouette (1 draw call)
  const planesPerCluster = isSoftwareGl ? 20 : 28;
  const clusterGeo = getSharedLushClusterGeometry(planesPerCluster);
  const canopyInst = new THREE.InstancedMesh(
    clusterGeo,
    mats.foliageMat,
    blueprint.clusters.length,
  );
  canopyInst.name = 'LushTreeLayeredCanopy';
  canopyInst.castShadow = !isSoftwareGl;
  canopyInst.receiveShadow = !isSoftwareGl;
  canopyInst.customDepthMaterial = mats.foliageDepthMat;
  canopyInst.frustumCulled = true;

  const dummy = new THREE.Object3D();
  const instMetaColor = new THREE.Color();
  const rand = mulberry32(88421 + seedOffset * 131);

  for (let i = 0; i < blueprint.clusters.length; i++) {
    const cl = blueprint.clusters[i];
    dummy.position.set(cl.x, cl.y, cl.z);
    dummy.rotation.set(0, cl.seed * Math.PI * 2, 0);
    dummy.scale.set(cl.scaleX, cl.scaleY, cl.scaleZ);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);

    instMetaColor.setRGB(cl.layerTier, rand(), cl.seed);
    canopyInst.setColorAt(i, instMetaColor);
  }
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  canopyInst.computeBoundingSphere();
  root.add(canopyInst);

  // 3. Delicate falling petals detaching directly from canopy clusters (1 draw call, 100% GPU)
  let petalGeo: THREE.BufferGeometry | null = null;
  let petalInst: THREE.InstancedMesh | null = null;
  if (enableFallingPetals && fallingPetalCount > 0) {
    petalGeo = createCurvedPetalBaseGeometry();

    const origins = new Float32Array(fallingPetalCount * 4);
    const paramsArr = new Float32Array(fallingPetalCount * 4);
    const petalRand = mulberry32(44109 + seedOffset * 97);

    for (let i = 0; i < fallingPetalCount; i++) {
      const cl = blueprint.clusters[Math.floor(petalRand() * blueprint.clusters.length)];
      const ang = petalRand() * Math.PI * 2;
      const rad = 0.25 + petalRand() * 0.78;
      origins[i * 4] = cl.x + Math.cos(ang) * cl.scaleX * rad;
      origins[i * 4 + 1] = cl.y + (petalRand() - 0.55) * cl.scaleY * 0.9;
      origins[i * 4 + 2] = cl.z + Math.sin(ang) * cl.scaleZ * rad;
      origins[i * 4 + 3] = 0;

      paramsArr[i * 4] = petalRand() * 10.0;
      paramsArr[i * 4 + 1] = 3.2 + petalRand() * 2.4;
      paramsArr[i * 4 + 2] = petalRand();
      paramsArr[i * 4 + 3] = (0.58 + petalRand() * 0.62) * fallingPetalScale;
    }

    petalGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 4));
    petalGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(paramsArr, 4));
    petalGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.8, 0), 11.0);

    petalInst = new THREE.InstancedMesh(petalGeo, mats.petalMat, fallingPetalCount);
    petalInst.name = 'LushTreeFallingPetals';
    petalInst.frustumCulled = true;
    root.add(petalInst);
  }

  const dispose = (): void => {
    canopyInst.dispose();
    if (petalInst) petalInst.dispose();
    if (petalGeo) petalGeo.dispose();
    root.removeFromParent();
    root.clear();
  };

  return {
    group: root,
    dispose,
  };
}

// ============================================================================
// TRUE GLOBAL INSTANCING FOREST BATCH BUILDER
// Batches ALL 40+ city trees (6 trunk archetypes × 7 leaf palettes × falling petals)
// into ~14-18 total GPU draw calls with curved-planet + hit-jiggle sync bindings!
// ============================================================================
const ZERO_HIDE_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

function composeLushTreeWorldMatrix(
  out: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scaleXZ: number,
  scaleY: number,
  tiltX: number,
  tiltZ: number,
): THREE.Matrix4 {
  const euler = composeLushTreeWorldMatrix._euler;
  const quat = composeLushTreeWorldMatrix._quat;
  const pos = composeLushTreeWorldMatrix._pos;
  const scl = composeLushTreeWorldMatrix._scl;
  euler.set(tiltX, rotY, tiltZ, 'YXZ');
  quat.setFromEuler(euler);
  pos.set(x, y, z);
  scl.set(scaleXZ, scaleY, scaleXZ);
  return out.compose(pos, quat, scl);
}
composeLushTreeWorldMatrix._euler = new THREE.Euler();
composeLushTreeWorldMatrix._quat = new THREE.Quaternion();
composeLushTreeWorldMatrix._pos = new THREE.Vector3();
composeLushTreeWorldMatrix._scl = new THREE.Vector3();

/**
 * Builds a single globally-instanced city forest batch covering all supplied trees:
 * - 1 `InstancedMesh` per active trunk archetype (≤ 6 draw calls, varied bark tints via `instanceColor`)
 * - 1 `InstancedMesh` per active leaf palette (≤ 7 draw calls, Cerria botanical leaf cutouts)
 * - 1 lightweight opaque 20-tri shadow proxy `InstancedMesh` per active palette (shares `instanceMatrix`!)
 * - 1 GPU `InstancedMesh` per active palette for drifting petals/leaves (0 CPU per-frame loop!)
 * - Automatically attaches `treeGroup.userData.__instancedTreeBinding` so Cerria's curved-planet
 *   alignment, visibility culling, indoor hiding, and hit-jiggle work identically to native trees.
 */
export function buildGlobalInstancedLushForest(
  params: BuildGlobalInstancedLushForestParams,
): GlobalInstancedLushForestHandle {
  const {
    entries,
    leafMaskTexture,
    windUniforms,
    isSoftwareGl,
    foliageShadowsEnabled,
    groupName = 'GlobalInstancedLushCityForest',
  } = params;

  const group = new THREE.Group();
  group.name = groupName;

  if (entries.length === 0) {
    return {
      group,
      treeCount: 0,
      trunkDrawCalls: 0,
      canopyDrawCalls: 0,
      petalDrawCalls: 0,
      setFoliageShadowsEnabled: () => {},
      setVisible: (v) => {
        group.visible = v;
      },
      updateLeafMaskTexture: () => {},
      dispose: () => {
        group.removeFromParent();
        group.clear();
      },
    };
  }

  const sharedTrunkMat = getOrCreateSharedInstancedTrunkMaterial(windUniforms);
  const planesPerCluster = isSoftwareGl ? 20 : 28;
  const clusterGeo = getSharedLushClusterGeometry(planesPerCluster);
  const shadowProxyShared = getSharedCanopyShadowProxy();

  // 1. Group indices by trunk archetype and by leaf palette
  const trunkBuckets = new Map<LushTreeArchetypeId, number[]>();
  const paletteBuckets = new Map<LushTreePaletteId, number[]>();

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    let tList = trunkBuckets.get(e.archetype);
    if (!tList) {
      tList = [];
      trunkBuckets.set(e.archetype, tList);
    }
    tList.push(i);

    let pList = paletteBuckets.get(e.palette);
    if (!pList) {
      pList = [];
      paletteBuckets.set(e.palette, pList);
    }
    pList.push(i);
  }

  const createdInstancedMeshes: THREE.InstancedMesh[] = [];
  const createdPetalGeos: THREE.BufferGeometry[] = [];
  const shadowProxyMeshes: THREE.InstancedMesh[] = [];
  const activePaletteIds: LushTreePaletteId[] = [];

  // Per-entry binding targets populated as each bucket is created
  interface TreeSlotRef {
    trunkInst: THREE.InstancedMesh;
    trunkSlot: number;
    canopyInst: THREE.InstancedMesh;
    canopySlotStart: number;
    clusterLocalMatrices: THREE.Matrix4[];
    petalInst: THREE.InstancedMesh | null;
    petalSlotStart: number;
    petalSlotCount: number;
  }
  const slotRefs: Partial<TreeSlotRef>[] = entries.map(() => ({}));

  // 2. Build 1 InstancedMesh per trunk archetype (≤ 6 draw calls total!)
  const tmpColor = new THREE.Color();
  let trunkDrawCalls = 0;
  for (const [archetype, entryIndices] of trunkBuckets.entries()) {
    const bp = getLushTreeArchetypeBlueprint(archetype);
    const trunkInst = new THREE.InstancedMesh(bp.trunkGeometry, sharedTrunkMat, entryIndices.length);
    trunkInst.name = `LushForestTrunks_${archetype}`;
    trunkInst.castShadow = !isSoftwareGl;
    trunkInst.receiveShadow = !isSoftwareGl;
    trunkInst.frustumCulled = false;

    for (let slot = 0; slot < entryIndices.length; slot++) {
      const eIdx = entryIndices[slot];
      const entry = entries[eIdx];
      const pal = LUSH_TREE_PALETTES[entry.palette];
      const toneVar = 0.94 + hashInt01(entry.propId, 103) * 0.12;
      tmpColor.setRGB(
        pal.barkTint[0] * toneVar,
        pal.barkTint[1] * toneVar,
        pal.barkTint[2] * toneVar,
      );
      trunkInst.setColorAt(slot, tmpColor);
      slotRefs[eIdx].trunkInst = trunkInst;
      slotRefs[eIdx].trunkSlot = slot;
    }
    if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;

    group.add(trunkInst);
    createdInstancedMeshes.push(trunkInst);
    trunkDrawCalls++;
  }

  // 3. Build 1 Canopy InstancedMesh + 1 Shadow Proxy + 1 Falling Petals InstancedMesh per active palette
  const dummy = new THREE.Object3D();
  let canopyDrawCalls = 0;
  let petalDrawCalls = 0;

  for (const [paletteId, entryIndices] of paletteBuckets.entries()) {
    activePaletteIds.push(paletteId);
    const mats = getOrCreatePaletteMaterials(paletteId, leafMaskTexture, windUniforms);

    let totalClusters = 0;
    let totalPetals = 0;
    for (let i = 0; i < entryIndices.length; i++) {
      const e = entries[entryIndices[i]];
      totalClusters += getLushTreeArchetypeBlueprint(e.archetype).clusters.length;
      if (!isSoftwareGl && e.fallingPetalCount > 0) {
        totalPetals += e.fallingPetalCount;
      } else if (isSoftwareGl && e.fallingPetalCount > 0) {
        totalPetals += Math.max(8, Math.floor(e.fallingPetalCount * 0.5));
      }
    }

    const canopyInst = new THREE.InstancedMesh(
      clusterGeo,
      mats.foliageMat,
      Math.max(1, totalClusters),
    );
    canopyInst.count = totalClusters;
    canopyInst.name = `LushForestCanopy_${paletteId}`;
    canopyInst.castShadow = false; // Opaque shadow proxy handles Early-Z shadows cleanly!
    canopyInst.receiveShadow = !isSoftwareGl;
    canopyInst.frustumCulled = false;

    const shadowProxy = new THREE.InstancedMesh(
      shadowProxyShared.geometry,
      shadowProxyShared.material,
      Math.max(1, totalClusters),
    );
    shadowProxy.count = totalClusters;
    shadowProxy.name = `LushForestShadowProxy_${paletteId}`;
    shadowProxy.instanceMatrix = canopyInst.instanceMatrix;
    shadowProxy.castShadow = !isSoftwareGl && foliageShadowsEnabled;
    shadowProxy.visible = !isSoftwareGl && foliageShadowsEnabled;
    shadowProxy.receiveShadow = false;
    shadowProxy.frustumCulled = false;

    // Optional GPU falling petals batch for this palette
    let petalInst: THREE.InstancedMesh | null = null;
    let petalOrigins: Float32Array | null = null;
    let petalParams: Float32Array | null = null;
    if (totalPetals > 0) {
      const petalGeo = createCurvedPetalBaseGeometry();
      petalOrigins = new Float32Array(totalPetals * 4);
      petalParams = new Float32Array(totalPetals * 4);
      petalGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(petalOrigins, 4));
      petalGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(petalParams, 4));
      createdPetalGeos.push(petalGeo);

      petalInst = new THREE.InstancedMesh(petalGeo, mats.petalMat, totalPetals);
      petalInst.name = `LushForestPetals_${paletteId}`;
      petalInst.frustumCulled = false;
      petalInst.castShadow = false;
      petalInst.receiveShadow = false;
    }

    let clusterCursor = 0;
    let petalCursor = 0;

    for (let i = 0; i < entryIndices.length; i++) {
      const eIdx = entryIndices[i];
      const entry = entries[eIdx];
      const bp = getLushTreeArchetypeBlueprint(entry.archetype);
      const rand = mulberry32(88421 + entry.seedOffset * 131);
      const clusterLocalMatrices: THREE.Matrix4[] = [];
      const slotStart = clusterCursor;

      for (let ci = 0; ci < bp.clusters.length; ci++) {
        const cl = bp.clusters[ci];
        dummy.position.set(cl.x, cl.y, cl.z);
        dummy.rotation.set(0, cl.seed * Math.PI * 2, 0);
        dummy.scale.set(cl.scaleX, cl.scaleY, cl.scaleZ);
        dummy.updateMatrix();
        clusterLocalMatrices.push(dummy.matrix.clone());

        tmpColor.setRGB(cl.layerTier, rand(), cl.seed);
        canopyInst.setColorAt(clusterCursor, tmpColor);
        clusterCursor++;
      }

      const pCount =
        entry.fallingPetalCount <= 0
          ? 0
          : isSoftwareGl
            ? Math.max(8, Math.floor(entry.fallingPetalCount * 0.5))
            : entry.fallingPetalCount;
      const pStart = petalCursor;
      if (petalInst && petalOrigins && petalParams && pCount > 0) {
        const petalRand = mulberry32(44109 + entry.seedOffset * 97);
        for (let pi = 0; pi < pCount; pi++) {
          const cl = bp.clusters[Math.floor(petalRand() * bp.clusters.length)];
          const ang = petalRand() * Math.PI * 2;
          const rad = 0.25 + petalRand() * 0.78;
          const idx4 = petalCursor * 4;
          petalOrigins[idx4] = cl.x + Math.cos(ang) * cl.scaleX * rad;
          petalOrigins[idx4 + 1] = cl.y + (petalRand() - 0.55) * cl.scaleY * 0.9;
          petalOrigins[idx4 + 2] = cl.z + Math.sin(ang) * cl.scaleZ * rad;
          petalOrigins[idx4 + 3] = 0;

          petalParams[idx4] = petalRand() * 10.0;
          petalParams[idx4 + 1] = 3.2 + petalRand() * 2.4;
          petalParams[idx4 + 2] = petalRand();
          petalParams[idx4 + 3] = (0.58 + petalRand() * 0.62) * entry.fallingPetalScale;
          petalCursor++;
        }
      }

      slotRefs[eIdx].canopyInst = canopyInst;
      slotRefs[eIdx].canopySlotStart = slotStart;
      slotRefs[eIdx].clusterLocalMatrices = clusterLocalMatrices;
      slotRefs[eIdx].petalInst = petalInst;
      slotRefs[eIdx].petalSlotStart = pStart;
      slotRefs[eIdx].petalSlotCount = pCount;
    }

    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;

    group.add(canopyInst);
    group.add(shadowProxy);
    createdInstancedMeshes.push(canopyInst, shadowProxy);
    shadowProxyMeshes.push(shadowProxy);
    canopyDrawCalls++;

    if (petalInst) {
      group.add(petalInst);
      createdInstancedMeshes.push(petalInst);
      petalDrawCalls++;
    }
  }

  // 4. Attach per-tree `syncTransform` bindings compatible with Cerria's curved-planet & jiggle loop!
  const tmpWorld = new THREE.Matrix4();
  const tmpClusterWorld = new THREE.Matrix4();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const ref = slotRefs[i] as TreeSlotRef;
    let lastState: {
      x: number;
      y: number;
      z: number;
      rotY: number;
      tiltX: number;
      tiltZ: number;
      visible: boolean;
    } | null = null;

    const syncTransform = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      visible: boolean,
      tiltX = 0,
      tiltZ = 0,
    ) => {
      if (
        lastState &&
        lastState.x === x &&
        lastState.y === y &&
        lastState.z === z &&
        lastState.rotY === rotY &&
        lastState.tiltX === tiltX &&
        lastState.tiltZ === tiltZ &&
        lastState.visible === visible
      ) {
        return;
      }
      lastState = { x, y, z, rotY, tiltX, tiltZ, visible };

      if (!visible) {
        ref.trunkInst.setMatrixAt(ref.trunkSlot, ZERO_HIDE_MATRIX);
        ref.trunkInst.instanceMatrix.needsUpdate = true;
        for (let ci = 0; ci < ref.clusterLocalMatrices.length; ci++) {
          ref.canopyInst.setMatrixAt(ref.canopySlotStart + ci, ZERO_HIDE_MATRIX);
        }
        ref.canopyInst.instanceMatrix.needsUpdate = true;
        if (ref.petalInst && ref.petalSlotCount > 0) {
          for (let pi = 0; pi < ref.petalSlotCount; pi++) {
            ref.petalInst.setMatrixAt(ref.petalSlotStart + pi, ZERO_HIDE_MATRIX);
          }
          ref.petalInst.instanceMatrix.needsUpdate = true;
        }
        return;
      }

      composeLushTreeWorldMatrix(
        tmpWorld,
        x,
        y,
        z,
        rotY,
        entry.scaleXZ,
        entry.scaleY,
        tiltX,
        tiltZ,
      );

      ref.trunkInst.setMatrixAt(ref.trunkSlot, tmpWorld);
      ref.trunkInst.instanceMatrix.needsUpdate = true;

      for (let ci = 0; ci < ref.clusterLocalMatrices.length; ci++) {
        tmpClusterWorld.multiplyMatrices(tmpWorld, ref.clusterLocalMatrices[ci]);
        ref.canopyInst.setMatrixAt(ref.canopySlotStart + ci, tmpClusterWorld);
      }
      ref.canopyInst.instanceMatrix.needsUpdate = true;

      if (ref.petalInst && ref.petalSlotCount > 0) {
        for (let pi = 0; pi < ref.petalSlotCount; pi++) {
          ref.petalInst.setMatrixAt(ref.petalSlotStart + pi, tmpWorld);
        }
        ref.petalInst.instanceMatrix.needsUpdate = true;
      }
    };

    // Initial placement
    syncTransform(entry.x, entry.y, entry.z, entry.rotY, entry.visible, 0, 0);

    entry.treeGroup.userData.__instancedTreeBinding = {
      variantKey: entry.palette,
      treeSlotIdx: ref.trunkSlot,
      trunkInst: ref.trunkInst,
      trunkStrokeInst: null,
      trunkBaseMatrix: new THREE.Matrix4(),
      leavesInst: ref.canopyInst,
      leafSlotStart: ref.canopySlotStart,
      leafMarkerMatrices: ref.clusterLocalMatrices,
      needsBoundsRefresh: false,
      syncTransform,
    };
  }

  const setFoliageShadowsEnabled = (enabled: boolean): void => {
    const active = !isSoftwareGl && enabled;
    for (let i = 0; i < shadowProxyMeshes.length; i++) {
      shadowProxyMeshes[i].castShadow = active;
      shadowProxyMeshes[i].visible = active;
    }
  };

  const setVisible = (visible: boolean): void => {
    group.visible = visible;
  };

  const updateLeafMaskTexture = (tex: THREE.Texture): void => {
    for (let i = 0; i < activePaletteIds.length; i++) {
      const mats = getOrCreatePaletteMaterials(activePaletteIds[i], tex, windUniforms);
      mats.foliageMat.uniforms.uLeafTex.value = tex;
      mats.foliageDepthMat.uniforms.uLeafTex.value = tex;
    }
  };

  const dispose = (): void => {
    for (let i = 0; i < entries.length; i++) {
      delete entries[i].treeGroup.userData.__instancedTreeBinding;
    }
    for (let i = 0; i < createdInstancedMeshes.length; i++) {
      createdInstancedMeshes[i].dispose();
    }
    for (let i = 0; i < createdPetalGeos.length; i++) {
      createdPetalGeos[i].dispose();
    }
    group.removeFromParent();
    group.clear();
  };

  return {
    group,
    treeCount: entries.length,
    trunkDrawCalls,
    canopyDrawCalls,
    petalDrawCalls,
    setFoliageShadowsEnabled,
    setVisible,
    updateLeafMaskTexture,
    dispose,
  };
}
