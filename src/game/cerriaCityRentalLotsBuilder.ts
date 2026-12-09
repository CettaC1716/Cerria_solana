import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wireGltfDecoders } from './cerriaGltfDecoders';
import type { IndividualCommanderBaseState } from './cerriaRules';
import {
  upgradeMeshToBlitzWorldMaterial,
  type BlitzWindUniforms,
} from './cerriaShadersAndAssets';
import {
  CITY_RENTAL_LOTS,
  CITY_RENTAL_LOT_SIZE_M,
  SHOP_BILLBOARD_MESH_SPEC,
  SHOP_BILLBOARD_RAW_QUAD_BY_FORM,
  SHOP_BUILDING_FORMS,
  STANDARD_SHOP_FOOTPRINT_SPEC,
  resolveCityRentalLotsState,
  type CityRentalLotSpec,
  type CityRentalLotStatus,
  type ShopBuildingFormId,
  type ShopBuildingFormSpec,
} from './cerriaCityRentalLotsRules';
import type { QaShopLiveTelemetrySummary, QaShopRenderMode } from './qaDirectorMode';
import { FLAGSHIP_RESERVED_LOT_IDS } from './cerriaFlagshipPavilionsBuilder';

const LOT_SURFACE_Y = 0.09; // Matches URBAN_SIDEWALK_TOP_Y on the 4-sided commercial block plateau
const BUILDING_PAVING_TOP_Y = 0.104;
/** Local +Z placement for each lot's claim kiosk on the front sidewalk apron outside the 20x20m lot. */
export const LOT_CLAIM_KIOSK_LOCAL_Z = CITY_RENTAL_LOT_SIZE_M.halfDepth + 1.05;

export interface ShopKioskHologramRig {
  holoRoot: THREE.Group;
  holoTurntable: THREE.Group;
  holoSolidMat: THREE.MeshBasicMaterial;
  holoWireMat: THREE.LineBasicMaterial;
  holoRingMat: THREE.MeshBasicMaterial;
  holoBeamMat: THREE.MeshBasicMaterial;
  shopModels: Record<'default' | ShopBuildingFormId, THREE.Group>;
  loadingOverlayGroup: THREE.Group;
  outerHaloRing: THREE.Mesh;
  innerHaloRing: THREE.Mesh;
  scanBandMesh: THREE.Mesh;
  loadingBannerSprite: THREE.Sprite;
  loadingBannerCanvas: HTMLCanvasElement | null;
  loadingBannerTex: THREE.CanvasTexture | null;
  lastBannerKey: string;
  activeDisplayKey: 'default' | ShopBuildingFormId;
  formSwitchScale: number;
}

export interface CityRentalLotNodeController {
  spec: CityRentalLotSpec;
  lotRoot: THREE.Group;
  emptyMarkerGroup: THREE.Group;
  emptyTurfMesh: THREE.Mesh;
  claimKioskMesh: THREE.Group;
  kioskWorldX: number;
  kioskWorldZ: number;
  lotPavingMesh: THREE.Mesh;
  shopBuildingGroup: THREE.Group;
  glbBuildingMount: THREE.Group;
  loadedGlbFormId: ShopBuildingFormId | null;
  glbLoadStatus: 'idle' | 'loading' | 'loaded' | 'fallback';
  buildAnimStartSec: number;
  pendingGlbTemplate: THREE.Group | null;
  pendingLogoUrl: string | null;
  hologramRig: ShopKioskHologramRig | null;
  appliedBillboardLogoUrl: string | null;
  activeBillboardMats: THREE.MeshStandardMaterial[];
  highlightGroup: THREE.Group;
  qaBoundsGroup: THREE.Group;
  hitProxyMesh: THREE.Mesh;
  statusSignMat: THREE.MeshBasicMaterial;
  highlightRingMat: THREE.MeshBasicMaterial;
}

export interface CityRentalLotsVisualController {
  rootGroup: THREE.Group;
  lotNodes: ReadonlyArray<CityRentalLotNodeController>;
  hitProxyMeshes: ReadonlyArray<THREE.Mesh>;
  sync: (params: {
    isSafezoneMode: boolean;
    showOutdoor: boolean;
    blueCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
    redCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
    rentedSlotIds?: ReadonlySet<string> | ReadonlyArray<string>;
    lotStatusBySlotId?: Readonly<Record<string, CityRentalLotStatus>>;
    placedBuildingBySlotId?: Readonly<Record<string, ShopBuildingFormId | null | undefined>>;
    previewFormBySlotId?: Readonly<Record<string, ShopBuildingFormId | null | undefined>>;
    billboardLogoUrlBySlotId?: Readonly<Record<string, string | null | undefined>>;
    selectedSlotId?: string | null;
    hoveredSlotId?: string | null;
    previewAllBuildingsFit?: boolean;
    debugShopBounds3D?: boolean;
    timeSec?: number;
  }) => void;
  updateNightLighting: (nightFactor01: number, timeSec?: number) => void;
  /**
   * Mounts a real optimized Shop Building GLB + distinct architectural lot paving
   * permanently into an external lot group (e.g. CoinGecko & Solana Flagship Pavilions),
   * sharing the exact cached GLB templates, cel-shaded BlitzWorldMaterial, and night lighting.
   */
  mountPermanentShopGlbOnGroup: (
    formId: ShopBuildingFormId,
    targetGroup: THREE.Group,
    onBillboardMatReady?: (billboardMat: THREE.MeshStandardMaterial) => void,
  ) => void;
  getQaTelemetrySummary: () => QaShopLiveTelemetrySummary;
  dispose: () => void;
}

function createNeutralBillboardTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([229, 231, 235, 255]), 1, 1);
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex as unknown as THREE.CanvasTexture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SHOP_BILLBOARD_MESH_SPEC.textureWidthPx;
  canvas.height = SHOP_BILLBOARD_MESH_SPEC.textureHeightPx;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = SHOP_BILLBOARD_MESH_SPEC.defaultColorHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Generates a soft 4-cone overhead spotlight wash texture for rooftop billboards at night.
 * Rendered with AdditiveBlending & zero real Three.js lights for 60 FPS performance.
 */
function createBillboardSpotlightWashTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 236, 185, 200]), 1, 1);
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex as unknown as THREE.CanvasTexture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 192);
    const lampXs = [78, 194, 318, 434];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      const grad = ctx.createRadialGradient(lx, 6, 4, lx, 62, 128);
      grad.addColorStop(0.0, 'rgba(255, 246, 212, 0.92)');
      grad.addColorStop(0.32, 'rgba(255, 224, 150, 0.52)');
      grad.addColorStop(0.72, 'rgba(255, 200, 110, 0.16)');
      grad.addColorStop(1.0, 'rgba(255, 190, 95, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 192);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Generates a smooth radial warm amber glow texture (`128x128`) shared by
 * billboard gooseneck halos and storefront paving apron light-spill pools.
 * Zero dynamic Three.js lights; gated off cleanly during daytime.
 */
function createSoftWarmGlowTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 224, 152, 220]), 1, 1);
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex as unknown as THREE.CanvasTexture;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 246, 214, 0.95)');
    grad.addColorStop(0.28, 'rgba(255, 220, 142, 0.62)');
    grad.addColorStop(0.65, 'rgba(255, 192, 96, 0.18)');
    grad.addColorStop(1.0, 'rgba(255, 178, 82, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createLotGroundPlaqueTexture(
  shortCode: string,
  status: CityRentalLotStatus,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([20, 24, 32, 255]), 1, 1);
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex as unknown as THREE.CanvasTexture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const isRented = status === 'rented';
    ctx.fillStyle = isRented ? '#1e293b' : '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isRented ? '#38bdf8' : '#b8ff3c';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

    ctx.fillStyle = isRented ? '#38bdf8' : '#b8ff3c';
    ctx.font = '900 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isRented ? 'RENTED LOT' : 'RENTAL LOT · AVAILABLE',
      canvas.width * 0.5,
      44,
    );

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `LOT ${shortCode} · ${CITY_RENTAL_LOT_SIZE_M.width}×${CITY_RENTAL_LOT_SIZE_M.depth}M`,
      canvas.width * 0.5,
      88,
    );
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createRectOutlineGeometry(width: number, depth: number, y: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const positions = new Float32Array([
    -hw, y, -hd, hw, y, -hd,
    hw, y, -hd, hw, y, hd,
    hw, y, hd, -hw, y, hd,
    -hw, y, hd, -hw, y, -hd,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}


/**
 * Normalizes a cloned BufferGeometry into non-indexed form with guaranteed consistent attributes
 * so `mergeGeometries` can aggressively collapse dozens of meshes into 1 draw call safely.
 */
function normalizeGeometryForMerge(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  options: { includeUv: boolean; vertexColor?: THREE.Color },
): THREE.BufferGeometry | null {
  const raw = source.index ? source.toNonIndexed() : source.clone();
  const posAttr = raw.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    raw.dispose();
    return null;
  }

  raw.applyMatrix4(matrix);
  if (!raw.getAttribute('normal')) {
    raw.computeVertexNormals();
  }

  const copyAttrAsFloat32 = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, itemSize: number) => {
    const isInterleaved = Boolean(
      (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute,
    );
    if (
      !isInterleaved &&
      attr.array instanceof Float32Array &&
      !attr.normalized &&
      attr.itemSize === itemSize
    ) {
      return (attr as THREE.BufferAttribute).clone();
    }
    const f32 = new Float32Array(attr.count * itemSize);
    const srcSize = attr.itemSize;
    for (let i = 0; i < attr.count; i++) {
      const base = i * itemSize;
      f32[base] = attr.getX(i);
      if (itemSize >= 2 && srcSize >= 2) f32[base + 1] = attr.getY(i);
      if (itemSize >= 3 && srcSize >= 3) f32[base + 2] = attr.getZ(i);
    }
    return new THREE.BufferAttribute(f32, itemSize);
  };

  const out = new THREE.BufferGeometry();
  const bakedPos = raw.getAttribute('position');
  const bakedNorm = raw.getAttribute('normal');
  out.setAttribute('position', copyAttrAsFloat32(bakedPos, 3));
  out.setAttribute('normal', copyAttrAsFloat32(bakedNorm, 3));

  const vCount = bakedPos.count;
  if (options.includeUv) {
    const srcUv = raw.getAttribute('uv');
    if (srcUv && srcUv.count === vCount) {
      out.setAttribute('uv', copyAttrAsFloat32(srcUv, 2));
    } else {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
    }
  }

  if (options.vertexColor) {
    const colArr = new Float32Array(vCount * 3);
    const r = options.vertexColor.r;
    const g = options.vertexColor.g;
    const b = options.vertexColor.b;
    for (let i = 0; i < vCount; i++) {
      const o = i * 3;
      colArr[o] = r;
      colArr[o + 1] = g;
      colArr[o + 2] = b;
    }
    out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }

  raw.dispose();
  return out;
}

function mergeBucketOrNull(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  if (geos.length === 1) {
    const g = geos[0];
    g.computeBoundingBox();
    g.computeBoundingSphere();
    disposables.push(g);
    return g;
  }
  const merged = mergeGeometries(geos, false);
  for (let i = 0; i < geos.length; i++) {
    geos[i].dispose();
  }
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  disposables.push(merged);
  return merged;
}

/**
 * Adds a compact 4-lamp overhead gooseneck spotlight bar + glowing bulbs + downward light-wash
 * directly above a rooftop billboard face so ALL 3 shop forms illuminate their rooftop signage at night.
 */
function buildBillboardOverheadSpotlightRig(
  bbCenterX: number,
  bbTopY: number,
  bbCenterY: number,
  bbFrontZ: number,
  bbWidth: number,
  bbHeight: number,
  includeArms: boolean,
  sharedMats: {
    lampHousingMat: THREE.Material;
    lampBulbMat: THREE.Material;
    billboardWashMat: THREE.Material;
    billboardHaloMat: THREE.Material;
  },
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const rig = new THREE.Group();
  rig.name = 'BillboardOverheadSpotlightRig';

  const armGeos: THREE.BufferGeometry[] = [];
  const bulbGeos: THREE.BufferGeometry[] = [];
  const haloGeos: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();

  const lampCount = 4;
  const span = Math.max(2.0, bbWidth * 0.78);
  const armLen = 0.72;
  const armBackEmbed = 0.14;
  const lampY = bbTopY + 0.14;
  const lampZ = bbFrontZ + armLen;

  for (let i = 0; i < lampCount; i++) {
    const t = i / (lampCount - 1);
    const lx = bbCenterX + (t - 0.5) * span;

    if (includeArms) {
      // Horizontal gooseneck arm anchored solidly into the billboard frame and extending forward
      const totalArmLen = armLen + armBackEmbed;
      const armBox = new THREE.BoxGeometry(0.08, 0.08, totalArmLen);
      p.set(lx, lampY, bbFrontZ + (armLen - armBackEmbed) * 0.5);
      q.identity();
      mat4.compose(p, q, s);
      const normArm = normalizeGeometryForMerge(armBox, mat4, { includeUv: false });
      armBox.dispose();
      if (normArm) armGeos.push(normArm);

      // Angled spotlight hood aimed down at the billboard face
      const hoodBox = new THREE.BoxGeometry(0.32, 0.14, 0.26);
      p.set(lx, lampY - 0.04, lampZ);
      q.setFromEuler(new THREE.Euler(0.42, 0, 0));
      mat4.compose(p, q, s);
      const normHood = normalizeGeometryForMerge(hoodBox, mat4, { includeUv: false });
      hoodBox.dispose();
      if (normHood) armGeos.push(normHood);

      // Glowing overhead spotlight lens/bulb
      const bulbGeo = new THREE.BoxGeometry(0.24, 0.08, 0.18);
      p.set(lx, lampY - 0.11, lampZ - 0.03);
      q.setFromEuler(new THREE.Euler(0.42, 0, 0));
      mat4.compose(p, q, s);
      const normBulb = normalizeGeometryForMerge(bulbGeo, mat4, { includeUv: false });
      bulbGeo.dispose();
      if (normBulb) bulbGeos.push(normBulb);

      // Soft additive lamp-head glow halo (merged into 1 draw call, hidden during daytime)
      const haloQuad = new THREE.PlaneGeometry(0.62, 0.62);
      p.set(lx, lampY - 0.14, lampZ - 0.01);
      q.setFromEuler(new THREE.Euler(0.22, 0, 0));
      mat4.compose(p, q, s);
      const normHalo = normalizeGeometryForMerge(haloQuad, mat4, { includeUv: true });
      haloQuad.dispose();
      if (normHalo) haloGeos.push(normHalo);
    }
  }

  const mergedArms = mergeBucketOrNull(armGeos, disposables);
  if (mergedArms) {
    const armsMesh = new THREE.Mesh(mergedArms, sharedMats.lampHousingMat);
    armsMesh.name = 'BillboardSpotlightArms';
    armsMesh.userData.excludeFromNightWindowLighting = true;
    rig.add(armsMesh);
  }

  const mergedBulbs = mergeBucketOrNull(bulbGeos, disposables);
  if (mergedBulbs) {
    const bulbsMesh = new THREE.Mesh(mergedBulbs, sharedMats.lampBulbMat);
    bulbsMesh.name = 'BillboardSpotlightBulbs';
    bulbsMesh.userData.excludeFromNightWindowLighting = true;
    rig.add(bulbsMesh);
  }

  const mergedHalos = mergeBucketOrNull(haloGeos, disposables);
  if (mergedHalos) {
    const halosMesh = new THREE.Mesh(mergedHalos, sharedMats.billboardHaloMat);
    halosMesh.name = 'BillboardSpotlightHalos';
    halosMesh.renderOrder = 4;
    halosMesh.userData.excludeFromNightWindowLighting = true;
    rig.add(halosMesh);
  }

  // Soft downward warm spotlight light-wash plane hovering 0.045m in front of the billboard face
  const washGeo = new THREE.PlaneGeometry(bbWidth * 1.02, bbHeight * 1.02);
  disposables.push(washGeo);
  const washMesh = new THREE.Mesh(washGeo, sharedMats.billboardWashMat);
  washMesh.name = 'BillboardSpotlightWash';
  washMesh.position.set(bbCenterX, bbCenterY, bbFrontZ + 0.045);
  washMesh.renderOrder = 3;
  washMesh.userData.excludeFromNightWindowLighting = true;
  rig.add(washMesh);

  return rig;
}

/**
 * Builds the grounded warm storefront paving apron light-spill quad for a shop form.
 * Built once per GLB template (1 draw call, 0 extra PointLights, 0 shadow casters, 0 daytime overdraw).
 * Note: Generic procedural wall bars/sconces are intentionally omitted because each shop GLB
 * already supplies its own flush built-in architectural lighting and glass facades sit recessed
 * inside `wallColliderLocal`.
 */
function buildShopPerimeterAccentRig(
  spec: ShopBuildingFormSpec,
  sharedMats: SharedShopLightingMaterials,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const rig = new THREE.Group();
  rig.name = `ShopPerimeterAccentRig_${spec.id}`;

  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();

  const { centerX: cx, centerZ: cz, halfX: hx, halfZ: hz } = spec.wallColliderLocal;

  // Merged Warm Ground & Sidewalk Bounce Light Pools (front under-canopy/benches + flanks/trees + rear walkway)
  // Built as 1 single merged draw call with safe Y offsets (+0.024..+0.026m, below highlightRing at +0.032m, zero Z-fighting).
  const groundPoolGeos: THREE.BufferGeometry[] = [];
  const pushGlowQuad = (
    bucket: THREE.BufferGeometry[],
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz = 0,
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    p.set(x, y, z);
    q.setFromEuler(new THREE.Euler(rx, ry, rz));
    mat4.compose(p, q, s);
    const norm = normalizeGeometryForMerge(geo, mat4, { includeUv: true });
    geo.dispose();
    if (norm) bucket.push(norm);
  };

  // Front storefront apron, under-canopy benches & adjacent sidewalk spill
  const frontApronW = Math.min(22.0, hx * 2 + 6.4);
  const frontApronD = 8.4;
  pushGlowQuad(
    groundPoolGeos,
    frontApronW,
    frontApronD,
    cx,
    BUILDING_PAVING_TOP_Y + 0.024,
    Math.min(9.2, cz + hz + 2.15),
    -Math.PI * 0.5,
    0,
  );

  // Left & right flank pools illuminating nearby trees, planters, side benches & flanking sidewalks
  const flankPoolW = 6.6;
  const flankPoolD = Math.min(20.0, hz * 2 + 5.6);
  for (const sideSign of [-1, 1] as const) {
    pushGlowQuad(
      groundPoolGeos,
      flankPoolW,
      flankPoolD,
      cx + sideSign * (hx + 2.15),
      BUILDING_PAVING_TOP_Y + 0.026,
      cz + 0.6,
      -Math.PI * 0.5,
      0,
    );
  }

  // Rear facade sconce walkway spill
  pushGlowQuad(
    groundPoolGeos,
    Math.min(16.0, hx * 1.8),
    4.8,
    cx,
    BUILDING_PAVING_TOP_Y + 0.025,
    cz - hz - 1.55,
    -Math.PI * 0.5,
    0,
  );

  const mergedGroundPools = mergeBucketOrNull(groundPoolGeos, disposables);
  if (mergedGroundPools) {
    const apronMesh = new THREE.Mesh(mergedGroundPools, sharedMats.perimeterWashMat);
    apronMesh.name = `ShopStorefrontApronGlow_${spec.id}`;
    apronMesh.renderOrder = 1;
    apronMesh.userData.excludeFromNightWindowLighting = true;
    rig.add(apronMesh);
  }

  return rig;
}

interface SharedShopLightingMaterials {
  showcaseGlassMat: THREE.MeshStandardMaterial;
  upperWindowMat: THREE.MeshStandardMaterial;
  canopyGlassMat: THREE.MeshLambertMaterial;
  fixtureLampMat: THREE.MeshStandardMaterial;
  lampHousingMat: THREE.MeshLambertMaterial;
  billboardWashMat: THREE.MeshBasicMaterial;
  billboardHaloMat: THREE.MeshBasicMaterial;
  perimeterWashMat: THREE.MeshBasicMaterial;
  lowerBounceMat: THREE.MeshBasicMaterial;
  stonePlinthMat: THREE.MeshLambertMaterial;
  darkFrameMat: THREE.MeshLambertMaterial;
  woodDeckMat: THREE.MeshLambertMaterial;
  showroomNightUniform: { value: number };
}

const SHOP_SHOWROOM_INTERIOR_REGEX =
  /interior_floor|interior_ceiling|interior_plaster|interior_oak_wood|display_table_top|wood_slat_accent|showroom_ceiling|showroom_interior_wall|showroom_floor|showroom_niche|showroom_shelves|shelf_niche_accent|display_pedestal|display_interior/i;

/**
 * Classifies GLB showroom interior surfaces (floors, ceilings, plaster walls, oak slats,
 * display tables, shelves & pedestals) so they can be warmly self-illuminated behind clear
 * storefront glass at dusk/night with 0 PointLights.
 */
export function isShopShowroomInteriorName(combinedName: string): boolean {
  return SHOP_SHOWROOM_INTERIOR_REGEX.test(combinedName);
}

/**
 * Equips the shared commercial storefront glass material with a lightweight Halte-style
 * architectural glass shader (0 extra PointLights, 0 extra draw calls, UV-independent):
 * - Stays crystal-clear (alpha ~0.22..0.42) both day & night so real 3D showroom interiors
 *   remain crisply visible behind the glass like the tram shelter glass.
 * - Adds subtle architectural diagonal skylight reflection streaks + Fresnel rim.
 * - Adds a delicate per-floor warm top-soffit sheen at night without turning opaque.
 */
export function attachHalteStorefrontGlassShader(
  mat: THREE.MeshStandardMaterial,
  nightUniform: { value: number },
): THREE.MeshStandardMaterial {
  if (!mat.userData) {
    mat.userData = {};
  }
  mat.userData.cityGlassNightUniform = nightUniform;
  mat.userData.preserveSharedMaterial = true;
  if (mat.userData.halteStorefrontGlassHooked) {
    return mat;
  }
  mat.userData.halteStorefrontGlassHooked = true;

  const prevCompile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'cerria-halte-storefront-glass-v1';
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }
    shader.uniforms.uNightFactor01 = nightUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vShopGlassLocalPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vShopGlassLocalPos = transformed;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNightFactor01;
varying vec3 vShopGlassLocalPos;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 sgViewDir = normalize( vViewPosition );
vec3 sgNorm = normalize( normal );
float sgNdotV = abs( dot( sgNorm, sgViewDir ) );
float sgFresnel = pow( clamp( 1.0 - sgNdotV, 0.0, 1.0 ), 1.75 );
float sgDiagCoord = ( vShopGlassLocalPos.x + vShopGlassLocalPos.z ) * 0.42 + vShopGlassLocalPos.y * 0.68;
float sgStripeA = smoothstep( 0.72, 0.96, sin( sgDiagCoord * 1.45 ) * 0.5 + 0.5 );
float sgStripeB = smoothstep( 0.84, 0.99, sin( sgDiagCoord * 3.10 + 1.2 ) * 0.5 + 0.5 );
float sgReflectBand = sgStripeA * 0.14 + sgStripeB * 0.10;
float sgFloorY = fract( max( 0.0, vShopGlassLocalPos.y - 0.25 ) / 3.65 );
float sgTopCurtain = smoothstep( 0.66, 1.0, sgFloorY );
float sgBottomEdge = ( 1.0 - smoothstep( 0.0, 0.10, sgFloorY ) ) * 0.35;
float sgNightFade = smoothstep( 0.05, 0.58, clamp( uNightFactor01, 0.0, 1.0 ) );
vec3 sgDayTint = vec3( 0.84, 0.94, 1.0 );
outgoingLight += sgDayTint * ( ( sgReflectBand + sgFresnel * 0.28 ) * ( 1.0 - sgNightFade * 0.55 ) * 0.55 );
if ( sgNightFade > 0.001 ) {
  vec3 sgNightWarm = mix( vec3( 1.0, 0.86, 0.60 ), vec3( 1.0, 0.95, 0.82 ), sgTopCurtain * 0.65 + sgFresnel * 0.35 );
  float sgNightSheen = clamp( sgTopCurtain * 0.34 + sgFresnel * 0.30 + sgBottomEdge * 0.12 + sgReflectBand * 0.42, 0.0, 0.58 );
  outgoingLight += sgNightWarm * ( sgNightSheen * sgNightFade * 0.58 );
}
diffuseColor.a = clamp( diffuseColor.a + sgReflectBand * 0.12 + sgFresnel * 0.16 + sgTopCurtain * sgNightFade * 0.09, 0.18, 0.42 );
#include <opaque_fragment>`,
      );
  };

  return mat;
}

/**
 * Equips merged GLB showroom interior materials with a zero-PointLight architectural
 * warm night-illumination shader that preserves ceiling/wall/table/wood shading contrast.
 */
export function attachShowroomInteriorNightGlowShader(
  mat: THREE.MeshLambertMaterial,
  nightUniform: { value: number },
): THREE.MeshLambertMaterial {
  if (!mat.userData) {
    mat.userData = {};
  }
  mat.userData.showroomNightUniform = nightUniform;
  mat.userData.preserveSharedMaterial = true;
  if (mat.userData.showroomInteriorGlowHooked) {
    return mat;
  }
  mat.userData.showroomInteriorGlowHooked = true;

  const prevCompile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'cerria-showroom-interior-night-v1';
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }
    shader.uniforms.uShowroomNight01 = nightUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vShowroomLocalPos;
varying vec3 vShowroomLocalNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vShowroomLocalPos = transformed;
vShowroomLocalNormal = normalize( objectNormal );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uShowroomNight01;
varying vec3 vShowroomLocalPos;
varying vec3 vShowroomLocalNormal;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float srNight = smoothstep( 0.05, 0.65, clamp( uShowroomNight01, 0.0, 1.0 ) );
if ( srNight > 0.001 ) {
  float srFloorY = fract( max( 0.0, vShowroomLocalPos.y - 0.15 ) / 3.65 );
  float srUpFace = smoothstep( 0.35, 0.85, vShowroomLocalNormal.y );
  float srDownFace = smoothstep( 0.35, 0.85, -vShowroomLocalNormal.y );
  float srWallWash = mix( 0.64, 1.08, smoothstep( 0.0, 0.92, srFloorY ) );
  float srShade = mix( srWallWash, 1.04, srUpFace );
  srShade = mix( srShade, 1.24, srDownFace );
  vec3 srWarmLight = mix( vec3( 1.0, 0.84, 0.62 ), vec3( 1.0, 0.93, 0.78 ), srDownFace * 0.7 + srFloorY * 0.3 );
  totalEmissiveRadiance += clamp( diffuseColor.rgb, 0.06, 1.0 ) * srWarmLight * ( srShade * srNight * 0.86 );
}`,
      );
  };

  return mat;
}

interface AxisAlignedTrimBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Exact scaled bounding boxes of the two built-in thin black angular sidewalk streetlamp
 * poles inside `shop_glass_corner_3story.glb` (shaft/base + upper arm/luminaire head/lens),
 * cleanly sparing the adjacent sidewalk kiosk (z <= 7.54) and all perimeter bollards.
 */
const GLASS_CORNER_EXCLUDED_LAMP_BOXES: readonly AxisAlignedTrimBox[] = [
  // Front-left corner pole shaft & full ground base pedestal (down to Y=0.05 so zero stray base ring remains)
  { minX: -8.84, maxX: -8.3, minY: 0.05, maxY: 5.7, minZ: 8.3, maxZ: 8.84 },
  // Front-left corner pole angled arm, luminaire head & LED lens
  { minX: -8.84, maxX: -6.8, minY: 5.15, maxY: 5.7, minZ: 7.62, maxZ: 8.84 },
  // Right-side corner pole shaft & full ground base pedestal (down to Y=0.05 so zero stray base ring remains)
  { minX: 8.3, maxX: 8.84, minY: 0.05, maxY: 5.7, minZ: 6.0, maxZ: 6.54 },
  // Right-side corner pole angled arm, luminaire head & LED lens
  { minX: 7.62, maxX: 8.84, minY: 5.15, maxY: 5.7, minZ: 4.52, maxZ: 6.54 },
];

/**
 * Wide scaled bounding boxes of both undersized built-in GLB benches inside
 * `shop_canopy_storefront_2story.glb`:
 * - East (+X) bench (`X[7.04..7.87], Z[-2.80..-0.55]`) that overlaps the East double entrance doors.
 * - South (+Z) front bench (`X[1.76..4.02], Z[7.04..7.87]`, only 2.25m wide x 1.25m tall) so it
 *   can be replaced with a full avatar-proportioned 2.90m wide x 1.60m tall architectural bench
 *   positioned cleanly clear of the South double doors (`X[-1.53..+1.53]`).
 * Starts well below Y=0.121 (Sidewalk_Granite top) so zero steel leg/foot triangles remain.
 */
const CANOPY_STOREFRONT_EXCLUDED_NORTH_BENCH_BOXES: readonly AxisAlignedTrimBox[] = [
  { minX: 5.5, maxX: 9.0, minY: -1.0, maxY: 3.0, minZ: -4.0, maxZ: 2.0 },
  { minX: 1.5, maxX: 4.5, minY: -1.0, maxY: 3.0, minZ: 6.5, maxZ: 8.5 },
];

/**
 * Exact local coordinates of the two avatar-proportioned (2.90m wide x 0.90m deep, seat +0.76m,
 * backrest +1.60m above granite sidewalk) architectural hardwood-slat & anthracite-steel benches
 * baked into `canopy_storefront_2story`:
 * - North rear bench (`cx = +3.95, cz = -7.36`, facing local `-Z` / North): clear of blank rear wall.
 * - South front bench (`cx = +3.95, cz = +7.36`, facing local `+Z` / South Promenade): sits at
 *   `X[+2.50..+5.40]`, keeping `0.97m` clear of the South double glass entrance doors (`X <= +1.533`),
 *   `0.30m` clear of the front welcome mat (`X <= +2.20`), and `0.44m` clear of the shifted SE
 *   tree planter (`X[+5.84..+7.24]`).
 */
export const CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC = {
  benchWidthM: 2.9,
  baseY: 0.121,
  northBench: { cx: 3.95, cz: -7.36, facingSignZ: -1 as const },
  southFrontBench: { cx: 3.95, cz: 7.36, facingSignZ: 1 as const },
  sePlanterShiftDxM: 1.4,
} as const;

function appendEnlargedCanopyArchitecturalBench(
  untexturedOpaqueGeos: THREE.BufferGeometry[],
  cx: number,
  cz: number,
  facingSignZ: 1 | -1,
): void {
  const baseY = CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC.baseY;
  const benchWidth = CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC.benchWidthM;

  const steelColor = new THREE.Color('#252a34');
  const steelDarkColor = new THREE.Color('#1c2028');
  const teakSlatColor = new THREE.Color('#bd783e');
  const teakTrimColor = new THREE.Color('#a4612c');

  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3(1, 1, 1);
  const posVec = new THREE.Vector3();

  // `lz` is defined in the bench's canonical frame where front = -lz and backrest/wall = +lz.
  // Multiplying `lz` and `rotX` by `-facingSignZ` orients the bench cleanly toward `facingSignZ * +Z`.
  const dirZ = -facingSignZ;

  const pushPart = (
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    color: THREE.Color,
    rotX = 0,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    posVec.set(cx + lx, baseY + ly, cz + dirZ * lz);
    quat.setFromEuler(new THREE.Euler(dirZ * rotX, 0, 0));
    mat4.compose(posVec, quat, scaleVec);
    const norm = normalizeGeometryForMerge(geo, mat4, {
      includeUv: false,
      vertexColor: color,
    });
    geo.dispose();
    if (norm) untexturedOpaqueGeos.push(norm);
  };

  const backTilt = 0.2;
  const cosT = Math.cos(backTilt);
  const sinT = Math.sin(backTilt);
  const spineOriginY = 0.7;
  const spineOriginZ = 0.26;
  const spineY = (u: number, n: number) => spineOriginY + u * cosT - n * sinT;
  const spineZ = (u: number, n: number) => spineOriginZ + u * sinT + n * cosT;

  // 1. Three sturdy anthracite steel support frames (left, center, right) + flush anchor feet
  for (const fx of [-1.32, 0.0, 1.32]) {
    pushPart(0.14, 0.036, 0.18, fx, 0.018, -0.32, steelDarkColor);
    pushPart(0.14, 0.036, 0.18, fx, 0.018, 0.26, steelDarkColor);
    pushPart(0.08, 0.68, 0.08, fx, 0.36, -0.32, steelColor);
    pushPart(0.08, 0.68, 0.08, fx, 0.36, 0.26, steelColor);
    pushPart(0.08, 0.08, 0.68, fx, 0.68, -0.03, steelColor);
    const uprightLen = 0.92;
    pushPart(
      0.075,
      uprightLen,
      0.06,
      fx,
      spineY(uprightLen * 0.5, 0.03),
      spineZ(uprightLen * 0.5, 0.03),
      steelColor,
      backTilt,
    );

    if (fx !== 0.0) {
      const armY = 1.04;
      const armU = (armY - spineOriginY) / cosT;
      const armRearZ = spineZ(armU, 0.03);
      const armFrontZ = -0.35;
      const armDepth = armRearZ - armFrontZ;
      pushPart(0.085, 0.06, armDepth, fx, armY, (armFrontZ + armRearZ) * 0.5, steelDarkColor);
      pushPart(0.07, 0.34, 0.07, fx, 0.87, -0.32, steelColor);
    }
  }

  pushPart(benchWidth - 0.18, 0.075, 0.085, 0, 0.52, -0.03, steelDarkColor);

  // 2. Five thick contoured hardwood teak seat slats resting strictly ON TOP of steel cradles (ly >= 0.72)
  const seatSlats: ReadonlyArray<{ z: number; y: number; d: number; tilt: number; trim?: boolean }> = [
    { z: -0.365, y: 0.752, d: 0.125, tilt: -0.06, trim: true },
    { z: -0.22, y: 0.756, d: 0.118, tilt: 0.0 },
    { z: -0.078, y: 0.754, d: 0.118, tilt: 0.02 },
    { z: 0.064, y: 0.75, d: 0.118, tilt: 0.03 },
    { z: 0.205, y: 0.748, d: 0.115, tilt: 0.04 },
  ];
  for (const s of seatSlats) {
    pushPart(benchWidth, 0.052, s.d, 0, s.y, s.z, s.trim ? teakTrimColor : teakSlatColor, s.tilt);
  }

  // 3. Four tall reclined hardwood teak backrest slats mounted strictly IN FRONT of steel uprights (n = -0.026)
  const backSlats: ReadonlyArray<{ u: number; h: number; trim?: boolean }> = [
    { u: 0.24, h: 0.138 },
    { u: 0.43, h: 0.138 },
    { u: 0.62, h: 0.138 },
    { u: 0.82, h: 0.152, trim: true },
  ];
  for (const b of backSlats) {
    pushPart(
      benchWidth,
      b.h,
      0.05,
      0,
      spineY(b.u, -0.026),
      spineZ(b.u, -0.026),
      b.trim ? teakTrimColor : teakSlatColor,
      backTilt,
    );
  }
}

function appendEnlargedCanopyCourtyardBench(untexturedOpaqueGeos: THREE.BufferGeometry[]): void {
  const { northBench, southFrontBench } = CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC;
  appendEnlargedCanopyArchitecturalBench(
    untexturedOpaqueGeos,
    northBench.cx,
    northBench.cz,
    northBench.facingSignZ,
  );
  appendEnlargedCanopyArchitecturalBench(
    untexturedOpaqueGeos,
    southFrontBench.cx,
    southFrontBench.cz,
    southFrontBench.facingSignZ,
  );
}

function stripTrianglesInBoxes(
  geo: THREE.BufferGeometry,
  boxes: readonly AxisAlignedTrimBox[],
): THREE.BufferGeometry | null {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return geo;

  const vertCount = posAttr.count;
  const keepVert = new Uint8Array(vertCount);
  let keptVertCount = 0;

  const isInsideAnyBox = (x: number, y: number, z: number): boolean => {
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (
        x >= box.minX &&
        x <= box.maxX &&
        y >= box.minY &&
        y <= box.maxY &&
        z >= box.minZ &&
        z <= box.maxZ
      ) {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i + 2 < vertCount; i += 3) {
    const inside0 = isInsideAnyBox(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    const inside1 = isInsideAnyBox(posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1));
    const inside2 = isInsideAnyBox(posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2));
    if (inside0 && inside1 && inside2) continue;
    keepVert[i] = 1;
    keepVert[i + 1] = 1;
    keepVert[i + 2] = 1;
    keptVertCount += 3;
  }

  if (keptVertCount === vertCount) return geo;
  if (keptVertCount === 0) {
    geo.dispose();
    return null;
  }

  const filtered = new THREE.BufferGeometry();
  const attrNames = Object.keys(geo.attributes);
  for (let a = 0; a < attrNames.length; a++) {
    const name = attrNames[a];
    const attr = geo.getAttribute(name) as THREE.BufferAttribute;
    const itemSize = attr.itemSize;
    const src = attr.array as Float32Array;
    const dst = new Float32Array(keptVertCount * itemSize);
    let writeIdx = 0;
    for (let i = 0; i < vertCount; i++) {
      if (!keepVert[i]) continue;
      const srcBase = i * itemSize;
      for (let k = 0; k < itemSize; k++) {
        dst[writeIdx++] = src[srcBase + k];
      }
    }
    filtered.setAttribute(name, new THREE.BufferAttribute(dst, itemSize));
  }
  geo.dispose();
  return filtered;
}

/**
 * Exact scaled local paving bounds of `shop_canopy_storefront_2story.glb` (`glbScale = 1.46`,
 * `glbGroundOffsetY = 0.105`) matching the right (`+X`) & front (`+Z`) architectural symmetry.
 */
export const CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC = {
  graniteHalfExtentX: 8.234,
  tactileOuterExtentX: 8.672,
  rightTactileBandMinX: 8.2,
  rightTactileBandMaxZ: 8.26,
} as const;

function computeTrianglePlanarUvAtClampedX(
  targetX: number,
  vy: number,
  vz: number,
  x0: number,
  y0: number,
  z0: number,
  u0: number,
  v0: number,
  x1: number,
  y1: number,
  z1: number,
  u1: number,
  v1: number,
  x2: number,
  y2: number,
  z2: number,
  u2: number,
  v2: number,
): [number, number] | null {
  const detXZ = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
  if (Math.abs(detXZ) > 1e-6) {
    const w0 = ((z1 - z2) * (targetX - x2) + (x2 - x1) * (vz - z2)) / detXZ;
    const w1 = ((z2 - z0) * (targetX - x2) + (x0 - x2) * (vz - z2)) / detXZ;
    const w2 = 1 - w0 - w1;
    return [w0 * u0 + w1 * u1 + w2 * u2, w0 * v0 + w1 * v1 + w2 * v2];
  }
  const detXY = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(detXY) > 1e-6) {
    const w0 = ((y1 - y2) * (targetX - x2) + (x2 - x1) * (vy - y2)) / detXY;
    const w1 = ((y2 - y0) * (targetX - x2) + (x0 - x2) * (vy - y2)) / detXY;
    const w2 = 1 - w0 - w1;
    return [w0 * u0 + w1 * u1 + w2 * u2, w0 * v0 + w1 * v1 + w2 * v2];
  }
  return null;
}

function computeTrianglePlanarUvAtClampedZ(
  targetZ: number,
  vx: number,
  vy: number,
  x0: number,
  y0: number,
  z0: number,
  u0: number,
  v0: number,
  x1: number,
  y1: number,
  z1: number,
  u1: number,
  v1: number,
  x2: number,
  y2: number,
  z2: number,
  u2: number,
  v2: number,
): [number, number] | null {
  const detXZ = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
  if (Math.abs(detXZ) > 1e-6) {
    const w0 = ((z1 - z2) * (vx - x2) + (x2 - x1) * (targetZ - z2)) / detXZ;
    const w1 = ((z2 - z0) * (vx - x2) + (x0 - x2) * (targetZ - z2)) / detXZ;
    const w2 = 1 - w0 - w1;
    return [w0 * u0 + w1 * u1 + w2 * u2, w0 * v0 + w1 * v1 + w2 * v2];
  }
  const detZY = (y1 - y2) * (z0 - z2) + (z2 - z1) * (y0 - y2);
  if (Math.abs(detZY) > 1e-6) {
    const w0 = ((y1 - y2) * (targetZ - z2) + (z2 - z1) * (vy - y2)) / detZY;
    const w1 = ((y2 - y0) * (targetZ - z2) + (z0 - z2) * (vy - y2)) / detZY;
    const w2 = 1 - w0 - w1;
    return [w0 * u0 + w1 * u1 + w2 * u2, w0 * v0 + w1 * v1 + w2 * v2];
  }
  return null;
}

function clampGeometryVerticesMinX(geo: THREE.BufferGeometry, minX: number): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;

  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const x0 = posAttr.getX(i);
    const x1 = posAttr.getX(i + 1);
    const x2 = posAttr.getX(i + 2);
    if (x0 >= minX && x1 >= minX && x2 >= minX) continue;

    if (x0 < minX && x1 < minX && x2 < minX) {
      posAttr.setX(i, minX);
      posAttr.setX(i + 1, minX);
      posAttr.setX(i + 2, minX);
      continue;
    }

    const y0 = posAttr.getY(i);
    const z0 = posAttr.getZ(i);
    const y1 = posAttr.getY(i + 1);
    const z1 = posAttr.getZ(i + 1);
    const y2 = posAttr.getY(i + 2);
    const z2 = posAttr.getZ(i + 2);

    const u0 = uvAttr ? uvAttr.getX(i) : 0;
    const v0 = uvAttr ? uvAttr.getY(i) : 0;
    const u1 = uvAttr ? uvAttr.getX(i + 1) : 0;
    const v1 = uvAttr ? uvAttr.getY(i + 1) : 0;
    const u2 = uvAttr ? uvAttr.getX(i + 2) : 0;
    const v2 = uvAttr ? uvAttr.getY(i + 2) : 0;

    const verts: ReadonlyArray<[number, number, number, number]> = [
      [i, x0, y0, z0],
      [i + 1, x1, y1, z1],
      [i + 2, x2, y2, z2],
    ];
    for (const [idx, vx, vy, vz] of verts) {
      if (vx >= minX) continue;
      if (uvAttr) {
        const mapped = computeTrianglePlanarUvAtClampedX(
          minX,
          vy,
          vz,
          x0,
          y0,
          z0,
          u0,
          v0,
          x1,
          y1,
          z1,
          u1,
          v1,
          x2,
          y2,
          z2,
          u2,
          v2,
        );
        if (mapped) {
          uvAttr.setXY(idx, mapped[0], mapped[1]);
        }
      }
      posAttr.setX(idx, minX);
    }
  }

  posAttr.needsUpdate = true;
  if (uvAttr) uvAttr.needsUpdate = true;
}

function clampGeometryVerticesMinZ(geo: THREE.BufferGeometry, minZ: number): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;

  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const z0 = posAttr.getZ(i);
    const z1 = posAttr.getZ(i + 1);
    const z2 = posAttr.getZ(i + 2);
    if (z0 >= minZ && z1 >= minZ && z2 >= minZ) continue;

    if (z0 < minZ && z1 < minZ && z2 < minZ) {
      posAttr.setZ(i, minZ);
      posAttr.setZ(i + 1, minZ);
      posAttr.setZ(i + 2, minZ);
      continue;
    }

    const x0 = posAttr.getX(i);
    const y0 = posAttr.getY(i);
    const x1 = posAttr.getX(i + 1);
    const y1 = posAttr.getY(i + 1);
    const x2 = posAttr.getX(i + 2);
    const y2 = posAttr.getY(i + 2);

    const u0 = uvAttr ? uvAttr.getX(i) : 0;
    const v0 = uvAttr ? uvAttr.getY(i) : 0;
    const u1 = uvAttr ? uvAttr.getX(i + 1) : 0;
    const v1 = uvAttr ? uvAttr.getY(i + 1) : 0;
    const u2 = uvAttr ? uvAttr.getX(i + 2) : 0;
    const v2 = uvAttr ? uvAttr.getY(i + 2) : 0;

    const verts: ReadonlyArray<[number, number, number, number]> = [
      [i, x0, y0, z0],
      [i + 1, x1, y1, z1],
      [i + 2, x2, y2, z2],
    ];
    for (const [idx, vx, vy, vz] of verts) {
      if (vz >= minZ) continue;
      if (uvAttr) {
        const mapped = computeTrianglePlanarUvAtClampedZ(
          minZ,
          vx,
          vy,
          x0,
          y0,
          z0,
          u0,
          v0,
          x1,
          y1,
          z1,
          u1,
          v1,
          x2,
          y2,
          z2,
          u2,
          v2,
        );
        if (mapped) {
          uvAttr.setXY(idx, mapped[0], mapped[1]);
        }
      }
      posAttr.setZ(idx, minZ);
    }
  }

  posAttr.needsUpdate = true;
  if (uvAttr) uvAttr.needsUpdate = true;
}

/**
 * Symmetrizes all 4 sides (`-X` West, `+X` East, `+Z` South, and `-Z` North) of `canopy_storefront_2story` paving:
 * - Trims `Sidewalk_Granite` overhangs on both `-X` and `-Z` from `-9.694` to `-8.234` (uncovering the lot apron & border line cleanly).
 * - Trims front (`+Z`) `Tactile_Paving` overhang on `-X` to `-8.672` and right (`+X`) `Tactile_Paving` overhang on `-Z` to `-8.234`,
 *   then mirrors the `+X` yellow strip across `X = 0` onto `-X` (`-8.672..-8.234`) and mirrors the `+Z` yellow strip across `Z = 0`
 *   onto `-Z` (`-8.672..-8.234`) with preserved upward/outward triangle winding.
 */
export function symmetrizeCanopyStorefrontPavingGeo(
  geo: THREE.BufferGeometry,
  kind: 'granite' | 'tactile',
): THREE.BufferGeometry {
  if (kind === 'granite') {
    clampGeometryVerticesMinX(geo, -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.graniteHalfExtentX);
    clampGeometryVerticesMinZ(geo, -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.graniteHalfExtentX);
    return geo;
  }

  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return geo;

  // Idempotency check before clamping/mirroring
  let hasExistingLeftStrip = false;
  let hasExistingNorthStrip = false;
  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const x0 = posAttr.getX(i);
    const z0 = posAttr.getZ(i);
    const x1 = posAttr.getX(i + 1);
    const z1 = posAttr.getZ(i + 1);
    const x2 = posAttr.getX(i + 2);
    const z2 = posAttr.getZ(i + 2);
    const minX = Math.min(x0, x1, x2);
    const maxX = Math.max(x0, x1, x2);
    const maxZ = Math.max(z0, z1, z2);
    if (
      maxX <= -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMinX &&
      maxZ <= CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMaxZ
    ) {
      hasExistingLeftStrip = true;
    }
    if (
      maxZ <= -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMinX &&
      minX < 0 &&
      maxX > 0
    ) {
      hasExistingNorthStrip = true;
    }
  }

  if (hasExistingLeftStrip && hasExistingNorthStrip) {
    return geo;
  }

  clampGeometryVerticesMinX(geo, -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.tactileOuterExtentX);
  if (!hasExistingNorthStrip) {
    clampGeometryVerticesMinZ(geo, -CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.graniteHalfExtentX);
  }

  const mirrorXTriIndices: number[] = [];
  const mirrorZTriIndices: number[] = [];
  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const x0 = posAttr.getX(i);
    const z0 = posAttr.getZ(i);
    const x1 = posAttr.getX(i + 1);
    const z1 = posAttr.getZ(i + 1);
    const x2 = posAttr.getX(i + 2);
    const z2 = posAttr.getZ(i + 2);
    const minX = Math.min(x0, x1, x2);
    const minZ = Math.min(z0, z1, z2);
    const maxZ = Math.max(z0, z1, z2);
    if (
      !hasExistingLeftStrip &&
      minX >= CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMinX &&
      maxZ <= CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMaxZ
    ) {
      mirrorXTriIndices.push(i);
    }
    if (
      !hasExistingNorthStrip &&
      minZ >= CANOPY_STOREFRONT_SYMMETRIC_SIDEWALK_SPEC.rightTactileBandMinX
    ) {
      mirrorZTriIndices.push(i);
    }
  }

  if (mirrorXTriIndices.length === 0 && mirrorZTriIndices.length === 0) {
    return geo;
  }

  const origVertCount = posAttr.count;
  const mirrorVertCount = (mirrorXTriIndices.length + mirrorZTriIndices.length) * 3;
  const totalVertCount = origVertCount + mirrorVertCount;

  const combined = new THREE.BufferGeometry();
  const attrNames = Object.keys(geo.attributes);
  for (const name of attrNames) {
    const attr = geo.getAttribute(name) as THREE.BufferAttribute;
    const itemSize = attr.itemSize;
    const src = attr.array as Float32Array;
    const dst = new Float32Array(totalVertCount * itemSize);
    dst.set(src.subarray(0, origVertCount * itemSize), 0);

    let writeIdx = origVertCount * itemSize;
    for (const triStart of mirrorXTriIndices) {
      // Swap (1, 2) on reflection across X = 0 to keep positive outward/upward winding.
      for (const srcVert of [triStart, triStart + 2, triStart + 1]) {
        const base = srcVert * itemSize;
        for (let k = 0; k < itemSize; k++) {
          let val = src[base + k];
          if (k === 0 && (name === 'position' || name === 'normal' || name === 'uv')) {
            val = -val;
          }
          dst[writeIdx++] = val;
        }
      }
    }
    for (const triStart of mirrorZTriIndices) {
      // Swap (1, 2) on reflection across Z = 0 to keep positive outward/upward winding.
      for (const srcVert of [triStart, triStart + 2, triStart + 1]) {
        const base = srcVert * itemSize;
        for (let k = 0; k < itemSize; k++) {
          let val = src[base + k];
          if (k === 2 && (name === 'position' || name === 'normal')) {
            val = -val;
          } else if (k === 1 && name === 'uv') {
            val = -val;
          }
          dst[writeIdx++] = val;
        }
      }
    }
    combined.setAttribute(name, new THREE.BufferAttribute(dst, itemSize));
  }

  geo.dispose();
  return combined;
}

/**
 * Repositions the `-X` (West courtyard) and `-Z` (North walkway) planters/foliage and bollards
 * inside `canopy_storefront_2story` strictly inward of the symmetric `±8.234` yellow tactile line
 * so they sit cleanly on the granite paving.
 */
export function repositionCanopyStorefrontWestPropsGeo(
  geo: THREE.BufferGeometry,
  category: 'planter_or_foliage' | 'bollard',
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return;

  let mutated = false;
  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const cx = (posAttr.getX(i) + posAttr.getX(i + 1) + posAttr.getX(i + 2)) / 3;
    const cz = (posAttr.getZ(i) + posAttr.getZ(i + 1) + posAttr.getZ(i + 2)) / 3;

    let dx = 0;
    let dz = 0;
    if (category === 'planter_or_foliage') {
      if (cx < -5.5 && cz > 5.0) {
        // SW corner planter + shrub + tree: concrete box [-8.39..-7.09, +6.82..+8.13] -> [-8.09..-6.79, +6.37..+7.68]
        dx = 0.3;
        dz = -0.45;
      } else if (cx < -5.5 && cz > -3.0 && cz < 2.5) {
        // West courtyard planter + shrub + tree: concrete box [-8.50..-7.04, -1.39..+0.07] -> [-8.18..-6.72, -1.39..+0.07]
        dx = 0.32;
      } else if (cx > 3.0 && cx < 6.6 && cz > 6.2) {
        // SE front planter + shrub + tree: concrete box [+4.44..+5.84, +6.78..+8.17] -> [+5.84..+7.24, +6.78..+8.17]
        // (makes room for the enlarged 2.90m South front bench at X[+2.50..+5.40] while staying inside +8.234 granite edge)
        dx = CANOPY_STOREFRONT_AVATAR_BENCHES_SPEC.sePlanterShiftDxM;
      }
    } else if (cx > -6.0 && cx < -5.2 && cz > 7.6) {
      // South bike-rack bollard obstructing the 3-loop bike rack (X[-6.53..-4.33], Z[7.04..8.08]):
      // relocate to the open West courtyard granite sidewalk inside the -8.234 yellow tactile line,
      // clearing the Gateway Arch pier (Z=+4.68) and West courtyard planter (Z<=+0.07)
      dx = -2.36;
      dz = -5.06;
    } else if (cx > 6.5 && cx < 7.2 && cz > 7.6) {
      // SE corner inner front bollard [+6.77..+7.02, +7.94..+8.18] -> [+7.42..+7.67, +7.94..+8.18] (clears shifted SE planter)
      dx = 0.65;
    } else if (cx > 7.5 && cz > -2.0 && cz < 2.0) {
      // East (+X) mid bollard directly in front of the East double glass doors [+7.94..+8.18, -0.56..-0.31]
      // -> relocated to the North-East side walkway [+6.77..+7.02, -8.17..-7.92] inside the -8.234 North yellow tactile line
      dx = -1.17;
      dz = -7.61;
    } else if (cx > 7.5 && cz < -8.5) {
      // NE corner bollard [+7.94..+8.18, -9.21..-8.96] -> [+7.94..+8.18, -8.18..-7.93] inside the -8.234 North yellow tactile line
      dz = 1.03;
    } else if (cx < -8.5) {
      if (cz > 7.0) {
        // SW corner bollard: [-9.29..-9.04, +7.94..+8.18] -> [-8.14..-7.89, +7.94..+8.18]
        dx = 1.15;
      } else if (cz > 3.0) {
        // West south-mid bollard: [-9.21..-8.96, +5.28..+5.53] -> [-8.11..-7.86, +5.28..+5.53]
        dx = 1.1;
      } else if (cz > -2.0) {
        // West mid-north bollard (clears West planter Z=+0.07): [-9.21..-8.96, -0.49..-0.24] -> [-8.11..-7.86, +0.26..+0.51]
        dx = 1.1;
        dz = 0.75;
      } else {
        // West NW bollard (clears BikeRacks Z=-5.83): [-9.21..-8.96, -6.62..-6.37] -> [-8.11..-7.86, -5.47..-5.22]
        dx = 1.1;
        dz = 1.15;
      }
    }

    if (dx !== 0 || dz !== 0) {
      for (let v = i; v < i + 3; v++) {
        posAttr.setX(v, posAttr.getX(v) + dx);
        posAttr.setZ(v, posAttr.getZ(v) + dz);
      }
      mutated = true;
    }
  }

  if (mutated) {
    posAttr.needsUpdate = true;
  }
}

/**
 * Exact scaled top Y (`0.3846m`) of the ground-floor `Concrete_Trim` knee-wall plinth in
 * `shop_glass_corner_3story.glb` (`glbScale = 1.44`, `glbGroundOffsetY = -0.105`).
 * The corner `Bronze_Mullion` column (`X[6.4512..6.7392], Z[6.4512..6.7392]`) extends down
 * to `Y = 0.1254` with outer faces (`X = 6.7392` and `Z = 6.7392`) coplanar with the plinth,
 * causing Z-fighting across `Y = 0.1254..0.3846`. Lifting those corner column bottom vertices
 * to `0.3846` (with exact planar UV interpolation) seats the column cleanly on top of the plinth.
 */
export const GLASS_CORNER_PLINTH_TOP_Y = 0.3846;

export function fixGlassCornerMullionPlinthZFightingGeo(geo: THREE.BufferGeometry): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;

  const targetMinY = GLASS_CORNER_PLINTH_TOP_Y;
  let mutated = false;

  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const x0 = posAttr.getX(i);
    const x1 = posAttr.getX(i + 1);
    const x2 = posAttr.getX(i + 2);
    const z0 = posAttr.getZ(i);
    const z1 = posAttr.getZ(i + 1);
    const z2 = posAttr.getZ(i + 2);

    // Isolate the corner column (`X >= 6.44, Z >= 6.44`), leaving door jambs at ±1.8144 untouched.
    if (Math.min(x0, x1, x2) < 6.4 || Math.min(z0, z1, z2) < 6.4) continue;

    const y0 = posAttr.getY(i);
    const y1 = posAttr.getY(i + 1);
    const y2 = posAttr.getY(i + 2);
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    if (minY >= targetMinY - 1e-4) continue;

    if (maxY <= targetMinY + 1e-4) {
      // Bottom cap at Y = 0.1254 moves up flush to Y = 0.3846
      posAttr.setY(i, targetMinY);
      posAttr.setY(i + 1, targetMinY);
      posAttr.setY(i + 2, targetMinY);
      mutated = true;
      continue;
    }

    const spanY = maxY - minY;
    const v0 = uvAttr ? uvAttr.getY(i) : 0;
    const v1 = uvAttr ? uvAttr.getY(i + 1) : 0;
    const v2 = uvAttr ? uvAttr.getY(i + 2) : 0;

    // Reference top vertex (at maxY) and bottom vertex (at minY) along the same vertical edge
    const verts: ReadonlyArray<[number, number, number, number, number]> = [
      [i, x0, y0, z0, v0],
      [i + 1, x1, y1, z1, v1],
      [i + 2, x2, y2, z2, v2],
    ];
    let vAtMinY = v0;
    let vAtMaxY = v1;
    for (const [, , vy, , uvV] of verts) {
      if (Math.abs(vy - minY) < 1e-4) vAtMinY = uvV;
      if (Math.abs(vy - maxY) < 1e-4) vAtMaxY = uvV;
    }
    const tY = (targetMinY - minY) / spanY;
    const clampedUvV = vAtMinY + tY * (vAtMaxY - vAtMinY);

    for (const [idx, , vy] of verts) {
      if (vy >= targetMinY - 1e-4) continue;
      posAttr.setY(idx, targetMinY);
      if (uvAttr) {
        uvAttr.setY(idx, clampedUvV);
      }
    }
    mutated = true;
  }

  if (mutated) {
    posAttr.needsUpdate = true;
    if (uvAttr) uvAttr.needsUpdate = true;
  }
}

/**
 * Optimizes a loaded GLB shop building ONCE per form into a low-draw-call shared template:
 * - Scales by `spec.glbScale` and grounds flush at `spec.glbGroundOffsetY` so the shop fills its 20m x 20m lot.
 * - Merges all untextured opaque meshes into 1 single vertex-colored MeshLambertMaterial draw call.
 * - Merges textured opaque meshes grouped by shared baseColor texture (1 draw call per texture).
 * - Merges storefront & upper display windows into 1–2 night-glowing window draw calls.
 * - Merges built-in spotlight/soffit/lantern fixtures into 1 night-glowing lamp draw call.
 * - Preserves `rooftop_billboard_face` (`rooftop_billboard_mat`) standalone + adds overhead billboard spotlights!
 */
function optimizeShopGlbTemplate(
  rawScene: THREE.Group,
  formId: ShopBuildingFormId,
  sharedMats: SharedShopLightingMaterials,
  neutralBillboardTex: THREE.Texture,
  disposables: Array<{ dispose: () => void }>,
  windUniforms?: BlitzWindUniforms,
): THREE.Group {
  const spec = SHOP_BUILDING_FORMS[formId];
  rawScene.updateMatrixWorld(true);

  const scaleAndGround = new THREE.Matrix4().compose(
    new THREE.Vector3(0, spec.glbGroundOffsetY, 0),
    new THREE.Quaternion(),
    new THREE.Vector3(spec.glbScale, spec.glbScale, spec.glbScale),
  );

  const untexturedOpaqueGeos: THREE.BufferGeometry[] = [];
  const texturedOpaqueBuckets = new Map<
    THREE.Texture,
    { geos: THREE.BufferGeometry[]; color: THREE.Color }
  >();
  const interiorUntexturedGeos: THREE.BufferGeometry[] = [];
  const interiorTexturedBuckets = new Map<
    THREE.Texture,
    { geos: THREE.BufferGeometry[]; color: THREE.Color }
  >();
  const showcaseGlassGeos: THREE.BufferGeometry[] = [];
  const upperWindowGeos: THREE.BufferGeometry[] = [];
  const canopyGlassGeos: THREE.BufferGeometry[] = [];
  const fixtureLampGeos: THREE.BufferGeometry[] = [];
  const billboardGeos: THREE.BufferGeometry[] = [];
  let hasBuiltInBillboardSpotlights = false;

  const bakedMatrix = new THREE.Matrix4();
  const fallbackColor = new THREE.Color('#d8d4cc');

  rawScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!rawMat) return;

    const meshName = mesh.name || '';
    const matName = rawMat.name || '';
    const combinedName = `${meshName} ${matName}`;

    bakedMatrix.multiplyMatrices(scaleAndGround, mesh.matrixWorld);

    // 1. Standalone Rooftop Billboard Face (replaceable per-lot logo + night illumination)
    if (
      meshName === SHOP_BILLBOARD_MESH_SPEC.meshName ||
      matName === SHOP_BILLBOARD_MESH_SPEC.materialName
    ) {
      const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: true });
      if (norm) billboardGeos.push(norm);
      return;
    }

    // 2. Overhead Billboard Spotlights, Soffit LEDs & Facade Lanterns
    if (/spot_warm_bulb|billboard_spotlight|lamp_amber|light_lens|soffit_warm_light/i.test(combinedName)) {
      if (
        /billboard_spotlight|spot_warm_bulb/i.test(combinedName) ||
        (formId === 'glass_corner_3story' && /light_lens/i.test(combinedName))
      ) {
        hasBuiltInBillboardSpotlights = true;
      }
      let norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: false });
      if (norm && formId === 'glass_corner_3story' && /light_lens/i.test(combinedName)) {
        norm = stripTrianglesInBoxes(norm, GLASS_CORNER_EXCLUDED_LAMP_BOXES);
      }
      if (norm) fixtureLampGeos.push(norm);
      return;
    }

    // 3. Frosted Overhead Canopy Glass (stays translucent, does not glow like showcase windows)
    if (/canopy_frosted|glass_canopy/i.test(combinedName)) {
      const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: false });
      if (norm) canopyGlassGeos.push(norm);
      return;
    }

    // 4. Storefront & Upper Showcase Windows (Halte-style clear storefront glass + warm upper windows)
    if (/upper_window_interior|glass_upper_window|glass_window_upper/i.test(combinedName)) {
      const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: false });
      if (norm) upperWindowGeos.push(norm);
      return;
    }
    if (/glass_storefront_clear|clear_glass|glass_clear/i.test(combinedName)) {
      const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: false });
      if (norm) showcaseGlassGeos.push(norm);
      return;
    }

    // 5. Real 3D Showroom Interior Surfaces (warmly illuminated at dusk/night behind clear glass, 0 PointLights)
    const stdMat = rawMat as THREE.MeshStandardMaterial;
    const mapTex = stdMat.map ?? null;
    const baseColor = stdMat.color ? stdMat.color.clone() : fallbackColor.clone();

    if (isShopShowroomInteriorName(combinedName)) {
      if (mapTex) {
        let bucket = interiorTexturedBuckets.get(mapTex);
        if (!bucket) {
          bucket = { geos: [], color: baseColor };
          interiorTexturedBuckets.set(mapTex, bucket);
        }
        const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: true });
        if (norm) bucket.geos.push(norm);
      } else {
        const norm = normalizeGeometryForMerge(mesh.geometry, bakedMatrix, {
          includeUv: false,
          vertexColor: baseColor,
        });
        if (norm) interiorUntexturedGeos.push(norm);
      }
      return;
    }

    // 6. Opaque Structural / Architectural Meshes (merged by texture or single vertex-color batch)
    const shouldStripCornerLamps =
      formId === 'glass_corner_3story' && /dark_steel/i.test(combinedName);
    const shouldFixGlassCornerMullionPlinth =
      formId === 'glass_corner_3story' && /bronze_mullion/i.test(combinedName);
    const shouldStripCanopyNorthBench =
      formId === 'canopy_storefront_2story' && /benches_/i.test(combinedName);
    const canopyPavingKind: 'granite' | 'tactile' | null =
      formId === 'canopy_storefront_2story'
        ? /sidewalk_granite/i.test(combinedName)
          ? 'granite'
          : /tactile_paving|tactile_yellow/i.test(combinedName)
            ? 'tactile'
            : null
        : null;
    const canopyWestPropKind: 'planter_or_foliage' | 'bollard' | null =
      formId === 'canopy_storefront_2story'
        ? /planters_|shrubs_|trees_|soil|mulch/i.test(combinedName)
          ? 'planter_or_foliage'
          : /bollards_/i.test(combinedName)
            ? 'bollard'
            : null
        : null;

    const applyCanopyStructuralAdjustments = (
      geo: THREE.BufferGeometry | null,
    ): THREE.BufferGeometry | null => {
      let current = geo;
      if (current && shouldStripCornerLamps) {
        current = stripTrianglesInBoxes(current, GLASS_CORNER_EXCLUDED_LAMP_BOXES);
      }
      if (current && shouldFixGlassCornerMullionPlinth) {
        fixGlassCornerMullionPlinthZFightingGeo(current);
      }
      if (current && shouldStripCanopyNorthBench) {
        current = stripTrianglesInBoxes(current, CANOPY_STOREFRONT_EXCLUDED_NORTH_BENCH_BOXES);
      }
      if (current && canopyPavingKind) {
        current = symmetrizeCanopyStorefrontPavingGeo(current, canopyPavingKind);
      }
      if (current && canopyWestPropKind) {
        repositionCanopyStorefrontWestPropsGeo(current, canopyWestPropKind);
      }
      return current;
    };

    if (mapTex) {
      let bucket = texturedOpaqueBuckets.get(mapTex);
      if (!bucket) {
        bucket = { geos: [], color: baseColor };
        texturedOpaqueBuckets.set(mapTex, bucket);
      }
      const norm = applyCanopyStructuralAdjustments(
        normalizeGeometryForMerge(mesh.geometry, bakedMatrix, { includeUv: true }),
      );
      if (norm) bucket.geos.push(norm);
    } else {
      const norm = applyCanopyStructuralAdjustments(
        normalizeGeometryForMerge(mesh.geometry, bakedMatrix, {
          includeUv: false,
          vertexColor: baseColor,
        }),
      );
      if (norm) untexturedOpaqueGeos.push(norm);
    }
  });

  if (formId === 'canopy_storefront_2story') {
    appendEnlargedCanopyCourtyardBench(untexturedOpaqueGeos);
  }

  const optimized = new THREE.Group();
  optimized.name = `OptimizedShopGlb_${formId}`;

  // 1) Single merged vertex-colored opaque structure mesh (1 draw call for all untextured parts!)
  const mergedUntextured = mergeBucketOrNull(untexturedOpaqueGeos, disposables);
  if (mergedUntextured) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(mergedUntextured, mat);
    mesh.name = `ShopOpaqueSolid_${formId}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.excludeFromNightWindowLighting = true;
    if (windUniforms) {
      upgradeMeshToBlitzWorldMaterial(mesh, windUniforms, '#ffffff', 0.14);
      mat.dispose();
    } else {
      disposables.push(mat);
    }
    optimized.add(mesh);
  }

  // 2) Merged textured opaque buckets (1 draw call per unique texture)
  let texIdx = 0;
  for (const [tex, bucket] of texturedOpaqueBuckets.entries()) {
    const mergedTexGeo = mergeBucketOrNull(bucket.geos, disposables);
    if (!mergedTexGeo) continue;
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      color: bucket.color,
    });
    const mesh = new THREE.Mesh(mergedTexGeo, mat);
    mesh.name = `ShopOpaqueTex_${formId}_${texIdx++}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.excludeFromNightWindowLighting = true;
    if (windUniforms) {
      upgradeMeshToBlitzWorldMaterial(mesh, windUniforms, undefined, 0.14);
      mat.dispose();
    } else {
      disposables.push(mat);
    }
    optimized.add(mesh);
  }

  // 2B) Warm Night-Lit 3D Showroom Interior (visible right through clear Halte-style storefront glass, 0 PointLights)
  const mergedInteriorSolid = mergeBucketOrNull(interiorUntexturedGeos, disposables);
  if (mergedInteriorSolid) {
    const interiorSolidMat = attachShowroomInteriorNightGlowShader(
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      sharedMats.showroomNightUniform,
    );
    disposables.push(interiorSolidMat);
    const mesh = new THREE.Mesh(mergedInteriorSolid, interiorSolidMat);
    mesh.name = `ShopShowroomInteriorSolid_${formId}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  let interiorTexIdx = 0;
  for (const [tex, bucket] of interiorTexturedBuckets.entries()) {
    const mergedInteriorTexGeo = mergeBucketOrNull(bucket.geos, disposables);
    if (!mergedInteriorTexGeo) continue;
    tex.colorSpace = THREE.SRGBColorSpace;
    const interiorTexMat = attachShowroomInteriorNightGlowShader(
      new THREE.MeshLambertMaterial({
        map: tex,
        color: bucket.color,
      }),
      sharedMats.showroomNightUniform,
    );
    disposables.push(interiorTexMat);
    const mesh = new THREE.Mesh(mergedInteriorTexGeo, interiorTexMat);
    mesh.name = `ShopShowroomInteriorTex_${formId}_${interiorTexIdx++}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  // 3) Frosted canopy glass (1 draw call if present)
  const mergedCanopyGlass = mergeBucketOrNull(canopyGlassGeos, disposables);
  if (mergedCanopyGlass) {
    const mesh = new THREE.Mesh(mergedCanopyGlass, sharedMats.canopyGlassMat);
    mesh.name = `ShopCanopyGlass_${formId}`;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  // 4) Storefront showcase windows (1 draw call, crisp Halte-style clear architectural glass)
  const mergedShowcaseGlass = mergeBucketOrNull(showcaseGlassGeos, disposables);
  if (mergedShowcaseGlass) {
    const mesh = new THREE.Mesh(mergedShowcaseGlass, sharedMats.showcaseGlassMat);
    mesh.name = `ShopShowcaseGlass_${formId}`;
    mesh.renderOrder = 2;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  // 5) Upper display windows (1 draw call, glows warm at dusk/night)
  const mergedUpperWindows = mergeBucketOrNull(upperWindowGeos, disposables);
  if (mergedUpperWindows) {
    const mesh = new THREE.Mesh(mergedUpperWindows, sharedMats.upperWindowMat);
    mesh.name = `ShopUpperWindows_${formId}`;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  // 6) Built-in spotlight bulbs, facade lanterns & soffit LEDs (1 draw call, glows bright at night)
  const mergedLamps = mergeBucketOrNull(fixtureLampGeos, disposables);
  if (mergedLamps) {
    const mesh = new THREE.Mesh(mergedLamps, sharedMats.fixtureLampMat);
    mesh.name = `ShopFixtureLamps_${formId}`;
    mesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(mesh);
  }

  // 7) Standalone Rooftop Billboard Face + Overhead Billboard Spotlight Rig
  // Rebuild rooftop billboard quad cleanly against exact GLB blank screen aperture so
  // custom images fill 100% of the frame edge-to-edge with crisp [0..1] UVs.
  for (let bi = 0; bi < billboardGeos.length; bi++) {
    billboardGeos[bi].dispose();
  }
  const rawQuad = SHOP_BILLBOARD_RAW_QUAD_BY_FORM[formId];
  const rawPlane = new THREE.PlaneGeometry(rawQuad.width, rawQuad.height);
  const rawBillboardMatrix = new THREE.Matrix4().multiplyMatrices(
    scaleAndGround,
    new THREE.Matrix4().makeTranslation(rawQuad.centerX, rawQuad.centerY, rawQuad.frontZ),
  );
  const fittedBillboard = normalizeGeometryForMerge(rawPlane, rawBillboardMatrix, {
    includeUv: true,
  });
  rawPlane.dispose();

  let bbCenterX = 0;
  let bbCenterY = spec.billboard.centerYM;
  let bbTopY = spec.billboard.centerYM + spec.billboard.heightM * 0.5;
  let bbFrontZ = spec.billboard.offsetFrontZM;
  let bbWidth = spec.billboard.widthM;
  let bbHeight = spec.billboard.heightM;

  if (fittedBillboard) {
    fittedBillboard.computeBoundingBox();
    fittedBillboard.computeBoundingSphere();
    disposables.push(fittedBillboard);

    const bbMat = new THREE.MeshStandardMaterial({
      map: neutralBillboardTex,
      emissiveMap: neutralBillboardTex,
      color: '#ffffff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.78,
      roughness: 0.42,
      metalness: 0.0,
    });
    bbMat.name = SHOP_BILLBOARD_MESH_SPEC.materialName;
    disposables.push(bbMat);

    const bbMesh = new THREE.Mesh(fittedBillboard, bbMat);
    bbMesh.name = SHOP_BILLBOARD_MESH_SPEC.meshName;
    bbMesh.userData.excludeFromNightWindowLighting = true;
    optimized.add(bbMesh);

    if (fittedBillboard.boundingBox) {
      const b = fittedBillboard.boundingBox;
      bbCenterX = (b.min.x + b.max.x) * 0.5;
      bbCenterY = (b.min.y + b.max.y) * 0.5;
      bbTopY = b.max.y;
      bbFrontZ = b.max.z;
      bbWidth = Math.max(2.0, b.max.x - b.min.x);
      bbHeight = Math.max(0.8, b.max.y - b.min.y);
    }
  }

  // Mount overhead billboard spotlight rig (adds gooseneck arms if GLB doesn't already have them, plus bulbs, halos & warm light-wash)
  const spotlightRig = buildBillboardOverheadSpotlightRig(
    bbCenterX,
    bbTopY,
    bbCenterY,
    bbFrontZ,
    bbWidth,
    bbHeight,
    !hasBuiltInBillboardSpotlights,
    {
      lampHousingMat: sharedMats.lampHousingMat,
      lampBulbMat: sharedMats.fixtureLampMat,
      billboardWashMat: sharedMats.billboardWashMat,
      billboardHaloMat: sharedMats.billboardHaloMat,
    },
    disposables,
  );
  optimized.add(spotlightRig);

  // Mount merged perimeter architectural lighting (soffit LEDs, cornice trim, wall sconces & warm storefront apron spill)
  const perimeterRig = buildShopPerimeterAccentRig(spec, sharedMats, disposables);
  optimized.add(perimeterRig);

  // Dispose raw unmerged geometries & materials to free memory immediately
  rawScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      mats[i]?.dispose();
    }
  });

  return optimized;
}

const MIN_HOLOGRAM_BUILD_DURATION_SEC = 1.65;

const HOLO_FORM_SHORT_NAMES: Record<ShopBuildingFormId, string> = {
  glass_corner_3story: 'GLASS CORNER 3F',
  canopy_storefront_2story: 'CANOPY SHOP 2F',
  brick_rooftop_deck: 'BRICK DECK 2F',
};

interface SharedShopHologramGeometries {
  models: Record<'default' | ShopBuildingFormId, { solid: THREE.BufferGeometry; edges: THREE.EdgesGeometry }>;
  outerHaloGeo: THREE.TorusGeometry;
  innerHaloGeo: THREE.TorusGeometry;
  scanBandGeo: THREE.CylinderGeometry;
}

/**
 * Builds shared merged miniature architectural hologram geometries for the kiosk projector:
 * - default: crisp retail pavilion silhouette when idle
 * - glass_corner_3story: 3-story stepped corner tower with rooftop solar panels, dish & billboard
 * - canopy_storefront_2story: 2-story storefront with cantilevered wrap-around canopy & banner billboard
 * - brick_rooftop_deck: 2-story brick block with facade pilasters, rooftop terrace parapet & billboard
 */
function createSharedShopHologramGeometries(
  disposables: Array<{ dispose: () => void }>,
): SharedShopHologramGeometries {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  const buildHoloModel = (
    builder: (
      push: (
        geo: THREE.BufferGeometry,
        x: number,
        y: number,
        z: number,
        rotX?: number,
        rotY?: number,
        rotZ?: number,
      ) => void,
    ) => void,
  ): { solid: THREE.BufferGeometry; edges: THREE.EdgesGeometry } => {
    const geos: THREE.BufferGeometry[] = [];
    const push = (
      geo: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
    ) => {
      pos.set(x, y, z);
      q.setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
      m4.compose(pos, q, one);
      const norm = normalizeGeometryForMerge(geo, m4, { includeUv: false });
      geo.dispose();
      if (norm) geos.push(norm);
    };
    builder(push);
    const merged = mergeBucketOrNull(geos, disposables) ?? new THREE.BoxGeometry(0.4, 0.4, 0.4);
    merged.computeBoundingBox();
    if (merged.boundingBox) {
      const cx = (merged.boundingBox.min.x + merged.boundingBox.max.x) * 0.5;
      const cz = (merged.boundingBox.min.z + merged.boundingBox.max.z) * 0.5;
      const minY = merged.boundingBox.min.y;
      merged.translate(-cx, -minY, -cz);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
    }
    const edges = new THREE.EdgesGeometry(merged, 20);
    disposables.push(edges);
    return { solid: merged, edges };
  };

  // Default idle shop pavilion icon silhouette
  const defaultModel = buildHoloModel((push) => {
    push(new THREE.BoxGeometry(0.56, 0.05, 0.56), 0, 0.025, 0);
    push(new THREE.BoxGeometry(0.44, 0.34, 0.38), 0, 0.22, -0.02);
    push(new THREE.BoxGeometry(0.48, 0.05, 0.14), 0, 0.31, 0.22, 0.22);
    push(new THREE.BoxGeometry(0.32, 0.12, 0.04), 0, 0.46, 0.14);
  });

  // 1) Glass Corner 3-Story Tower
  const glassCornerModel = buildHoloModel((push) => {
    // Architectural terrace plinth
    push(new THREE.BoxGeometry(0.66, 0.04, 0.66), 0, 0.02, 0);
    // Core 3-story stepped volume + prominent horizontal floor slab bands
    push(new THREE.BoxGeometry(0.46, 0.72, 0.46), 0, 0.40, 0);
    for (const slabY of [0.28, 0.52, 0.76]) {
      push(new THREE.BoxGeometry(0.52, 0.032, 0.52), 0, slabY, 0);
    }
    // Corner vertical bronze/glass mullions
    for (const mx of [-0.24, 0.0, 0.24]) {
      push(new THREE.BoxGeometry(0.028, 0.72, 0.028), mx, 0.40, 0.24);
    }
    // Rooftop solar panel array + satellite dish + rooftop billboard
    push(new THREE.BoxGeometry(0.28, 0.02, 0.16), -0.08, 0.84, -0.08, 0.34);
    push(new THREE.CylinderGeometry(0.06, 0.015, 0.05, 8), 0.14, 0.85, -0.10, 0.45);
    push(new THREE.BoxGeometry(0.42, 0.14, 0.03), 0, 0.88, 0.21);
  });

  // 2) Canopy Storefront 2-Story
  const canopyModel = buildHoloModel((push) => {
    // Terrace base
    push(new THREE.BoxGeometry(0.68, 0.04, 0.68), 0, 0.02, 0);
    // Ground floor recessed storefront + wide cantilevered wrap-around steel canopy
    push(new THREE.BoxGeometry(0.46, 0.24, 0.44), 0, 0.16, -0.02);
    push(new THREE.BoxGeometry(0.62, 0.045, 0.56), 0, 0.29, 0.04);
    // Upper limestone volume + roof cornice
    push(new THREE.BoxGeometry(0.50, 0.28, 0.46), 0, 0.45, -0.01);
    push(new THREE.BoxGeometry(0.54, 0.04, 0.50), 0, 0.60, -0.01);
    // Elevated horizontal rooftop banner billboard + support posts
    push(new THREE.BoxGeometry(0.025, 0.09, 0.025), -0.16, 0.66, 0.16);
    push(new THREE.BoxGeometry(0.025, 0.09, 0.025), 0.16, 0.66, 0.16);
    push(new THREE.BoxGeometry(0.46, 0.12, 0.03), 0, 0.74, 0.18);
  });

  // 3) Brick Block with Rooftop Deck
  const brickDeckModel = buildHoloModel((push) => {
    // Terrace base
    push(new THREE.BoxGeometry(0.66, 0.04, 0.66), 0, 0.02, 0);
    // 2-story solid brick mass + corner pilasters
    push(new THREE.BoxGeometry(0.48, 0.52, 0.46), 0, 0.30, 0);
    for (const px of [-0.24, 0.24]) {
      for (const pz of [-0.23, 0.23]) {
        push(new THREE.BoxGeometry(0.055, 0.54, 0.055), px, 0.31, pz);
      }
    }
    // Rooftop timber deck perimeter parapet railings
    push(new THREE.BoxGeometry(0.48, 0.08, 0.025), 0, 0.60, 0.22);
    push(new THREE.BoxGeometry(0.48, 0.08, 0.025), 0, 0.60, -0.22);
    push(new THREE.BoxGeometry(0.025, 0.08, 0.44), -0.23, 0.60, 0);
    push(new THREE.BoxGeometry(0.025, 0.08, 0.44), 0.23, 0.60, 0);
    // Rooftop planter accent + panoramic billboard
    push(new THREE.BoxGeometry(0.11, 0.06, 0.11), -0.14, 0.60, -0.12);
    push(new THREE.BoxGeometry(0.48, 0.13, 0.03), 0, 0.72, 0.19);
  });

  const outerHaloGeo = new THREE.TorusGeometry(0.48, 0.016, 8, 36);
  const innerHaloGeo = new THREE.TorusGeometry(0.38, 0.012, 8, 32);
  const scanBandGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.055, 24, 1, true);
  disposables.push(outerHaloGeo, innerHaloGeo, scanBandGeo);

  return {
    models: {
      default: defaultModel,
      glass_corner_3story: glassCornerModel,
      canopy_storefront_2story: canopyModel,
      brick_rooftop_deck: brickDeckModel,
    },
    outerHaloGeo,
    innerHaloGeo,
    scanBandGeo,
  };
}

function drawHoloLoadingBanner(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  title: string,
  progress01: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const pct = Math.max(0, Math.min(100, Math.round(progress01 * 100)));

  ctx.clearRect(0, 0, w, h);

  // Sleek translucent frosted dark glass rounded card matching Cerria OS aesthetic
  const r = 18;
  ctx.beginPath();
  ctx.moveTo(r + 4, 4);
  ctx.lineTo(w - r - 4, 4);
  ctx.quadraticCurveTo(w - 4, 4, w - 4, r + 4);
  ctx.lineTo(w - 4, h - r - 4);
  ctx.quadraticCurveTo(w - 4, h - 4, w - r - 4, h - 4);
  ctx.lineTo(r + 4, h - 4);
  ctx.quadraticCurveTo(4, h - 4, 4, h - r - 4);
  ctx.lineTo(4, r + 4);
  ctx.quadraticCurveTo(4, 4, r + 4, 4);
  ctx.closePath();

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.90)');
  bgGrad.addColorStop(1, 'rgba(12, 18, 32, 0.94)');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Top label row: "BUILDING" + live percentage
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#67e8f9';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BUILDING SHOP', 20, 28);

  ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#34d399';
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, w - 20, 28);

  // Building form subtitle
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.fillText(title, 20, 56);

  // Progress bar track
  const barX = 20;
  const barY = 78;
  const barW = w - 40;
  const barH = 12;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 6);
  ctx.fill();

  // Animated cyan -> emerald fill
  const fillW = Math.max(12, Math.round(barW * Math.max(0.04, progress01)));
  const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  fillGrad.addColorStop(0, '#38bdf8');
  fillGrad.addColorStop(1, '#34d399');
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.roundRect(barX, barY, fillW, barH, 6);
  ctx.fill();

  tex.needsUpdate = true;
}

function attachShopHologramRigToKiosk(
  claimKioskMesh: THREE.Group,
  sharedHoloGeos: SharedShopHologramGeometries,
  disposables: Array<{ dispose: () => void }>,
): ShopKioskHologramRig | null {
  const sideHolo = claimKioskMesh.userData?.sideHologram as
    | {
        holoRoot: THREE.Group;
        holoTurntable: THREE.Group;
        holoModels: Record<string, THREE.Group>;
        holoSolidMat: THREE.MeshBasicMaterial;
        holoWireMat: THREE.LineBasicMaterial;
        holoRingMat: THREE.MeshBasicMaterial;
        holoBeamMat: THREE.MeshBasicMaterial;
      }
    | undefined;
  if (!sideHolo) return null;

  // Hide all warzone weapon/buddy hologram meshes on commercial shop lot kiosks
  for (const grp of Object.values(sideHolo.holoModels)) {
    grp.visible = false;
  }

  sideHolo.holoRoot.visible = true;
  sideHolo.holoTurntable.position.set(0, 0.42, 0);

  const shopModels = {} as Record<'default' | ShopBuildingFormId, THREE.Group>;
  const keys: Array<'default' | ShopBuildingFormId> = [
    'default',
    'glass_corner_3story',
    'canopy_storefront_2story',
    'brick_rooftop_deck',
  ];
  for (const key of keys) {
    const geomPair = sharedHoloGeos.models[key];
    const grp = new THREE.Group();
    grp.name = `ShopHoloModel_${key}`;
    const solidMesh = new THREE.Mesh(geomPair.solid, sideHolo.holoSolidMat);
    const wireMesh = new THREE.LineSegments(geomPair.edges, sideHolo.holoWireMat);
    wireMesh.scale.setScalar(1.012);
    grp.add(solidMesh, wireMesh);
    grp.scale.setScalar(1.25);
    grp.visible = key === 'default';
    sideHolo.holoTurntable.add(grp);
    shopModels[key] = grp;
  }

  // Aesthetic loading state rig positioned around & above the hologram
  const loadingOverlayGroup = new THREE.Group();
  loadingOverlayGroup.name = 'ShopHoloLoadingOverlay';
  loadingOverlayGroup.visible = false;
  sideHolo.holoRoot.add(loadingOverlayGroup);

  const outerHaloMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const innerHaloMat = new THREE.MeshBasicMaterial({
    color: '#34d399',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const scanBandMat = new THREE.MeshBasicMaterial({
    color: '#5eead4',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(outerHaloMat, innerHaloMat, scanBandMat);

  const outerHaloRing = new THREE.Mesh(sharedHoloGeos.outerHaloGeo, outerHaloMat);
  outerHaloRing.position.set(0, 0.92, 0);
  outerHaloRing.rotation.x = Math.PI * 0.38;
  loadingOverlayGroup.add(outerHaloRing);

  const innerHaloRing = new THREE.Mesh(sharedHoloGeos.innerHaloGeo, innerHaloMat);
  innerHaloRing.position.set(0, 0.92, 0);
  innerHaloRing.rotation.x = -Math.PI * 0.34;
  loadingOverlayGroup.add(innerHaloRing);

  const scanBandMesh = new THREE.Mesh(sharedHoloGeos.scanBandGeo, scanBandMat);
  scanBandMesh.position.set(0, 0.65, 0);
  loadingOverlayGroup.add(scanBandMesh);

  let loadingBannerCanvas: HTMLCanvasElement | null = null;
  let loadingBannerTex: THREE.CanvasTexture | null = null;
  const bannerMat = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
  });
  if (typeof document !== 'undefined') {
    loadingBannerCanvas = document.createElement('canvas');
    loadingBannerCanvas.width = 320;
    loadingBannerCanvas.height = 108;
    loadingBannerTex = new THREE.CanvasTexture(loadingBannerCanvas);
    loadingBannerTex.colorSpace = THREE.SRGBColorSpace;
    bannerMat.map = loadingBannerTex;
    disposables.push(loadingBannerTex);
  }
  disposables.push(bannerMat);

  const loadingBannerSprite = new THREE.Sprite(bannerMat);
  loadingBannerSprite.name = 'ShopHoloLoadingBanner';
  loadingBannerSprite.position.set(0, 2.04, 0);
  loadingBannerSprite.scale.set(2.1, 0.71, 1);
  loadingBannerSprite.renderOrder = 10;
  loadingOverlayGroup.add(loadingBannerSprite);

  return {
    holoRoot: sideHolo.holoRoot,
    holoTurntable: sideHolo.holoTurntable,
    holoSolidMat: sideHolo.holoSolidMat,
    holoWireMat: sideHolo.holoWireMat,
    holoRingMat: sideHolo.holoRingMat,
    holoBeamMat: sideHolo.holoBeamMat,
    shopModels,
    loadingOverlayGroup,
    outerHaloRing,
    innerHaloRing,
    scanBandMesh,
    loadingBannerSprite,
    loadingBannerCanvas,
    loadingBannerTex,
    lastBannerKey: '',
    activeDisplayKey: 'default',
    formSwitchScale: 1,
  };
}

/**
 * Builds the 3D scene representation for all 16 city rental lots (20m x 20m filling 100% of each block interior):
 * - Visually distinct full-lot Building Paving ("Trotoar Bangunan") flush with the 4-sided curbed City Sidewalk ("Trotoar Kota").
 * - Aggressively merged low-draw-call GLB & procedural shop buildings (~5–9 draw calls per building).
 * - Nighttime glowing storefront/showcase windows & overhead rooftop billboard spotlights (0 extra Three.js lights).
 * - Interactive hover/selection rings & optional 3D QA bounds overlay.
 */
export function buildCityRentalLotsVisuals(options?: {
  createKioskMesh?: () => THREE.Group;
  windUniforms?: BlitzWindUniforms;
}): CityRentalLotsVisualController {
  const windUniforms = options?.windUniforms;
  const rootGroup = new THREE.Group();
  rootGroup.name = 'CityRentalLotsSystemRoot';

  const disposables: Array<{ dispose: () => void }> = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const lotW = CITY_RENTAL_LOT_SIZE_M.width;
  const lotD = CITY_RENTAL_LOT_SIZE_M.depth;
  const halfLotW = CITY_RENTAL_LOT_SIZE_M.halfWidth;
  const halfLotD = CITY_RENTAL_LOT_SIZE_M.halfDepth;

  // Full-lot Building Paving ("Trotoar Bangunan") & Empty Lot Turf ("Kavling Kosong"):
  // 19.994m x 19.994m slabs sunk down to -0.030m (matching Trotoar Blok) so underside faces
  // sit safely below CurvedPlanetGround and never Z-fight at oblique/high preview altitudes.
  const lotPavingGeo = regGeo(new THREE.BoxGeometry(lotW - 0.006, 0.134, lotD - 0.006));
  const emptyTurfGeo = regGeo(new THREE.BoxGeometry(lotW - 0.006, 0.12, lotD - 0.006));

  const groundPlaqueFaceGeo = regGeo(new THREE.PlaneGeometry(3.1, 0.96));
  groundPlaqueFaceGeo.rotateX(-Math.PI * 0.5);

  // Highlight ring along the 20.0m x 20.0m lot perimeter
  const highlightNSGeo = regGeo(new THREE.PlaneGeometry(lotW, 0.34));
  highlightNSGeo.rotateX(-Math.PI * 0.5);
  const highlightEWGeo = regGeo(new THREE.PlaneGeometry(0.34, lotD - 0.68));
  highlightEWGeo.rotateX(-Math.PI * 0.5);

  // Shared 3D QA Bounds Overlay Geometries & Materials (20m lot, 19.6m package cap)
  const qaLotOutlineGeo = regGeo(createRectOutlineGeometry(lotW, lotD, BUILDING_PAVING_TOP_Y + 0.04));
  const qaCapOutlineGeo = regGeo(
    createRectOutlineGeometry(
      STANDARD_SHOP_FOOTPRINT_SPEC.width,
      STANDARD_SHOP_FOOTPRINT_SPEC.depth,
      BUILDING_PAVING_TOP_Y + 0.05,
    ),
  );
  const qaLotOutlineMat = regMat(new THREE.LineBasicMaterial({ color: '#22d3ee' }));
  const qaCapOutlineMat = regMat(new THREE.LineBasicMaterial({ color: '#fbbf24' }));

  // Shared flat white lot boundary markings (visible cleanly on unbuilt lots)
  const whiteLineMat = regMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const whiteLineNSGeo = regGeo(new THREE.PlaneGeometry(lotW, 0.2));
  whiteLineNSGeo.rotateX(-Math.PI * 0.5);
  const whiteLineEWGeo = regGeo(new THREE.PlaneGeometry(0.2, lotD - 0.44));
  whiteLineEWGeo.rotateX(-Math.PI * 0.5);
  const frontWhiteSegmentGeo = regGeo(new THREE.PlaneGeometry(6.0, 0.2));
  frontWhiteSegmentGeo.rotateX(-Math.PI * 0.5);

  // Invisible hit proxy for raycasting clicks/hovers across the 20.0m x 20.0m lot
  const hitProxyGeo = regGeo(new THREE.PlaneGeometry(lotW, lotD));
  hitProxyGeo.rotateX(-Math.PI * 0.5);
  const hitProxyMat = regMat(
    new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    }),
  );

  // Shared Night-Reactive Showcase Glass, Lamps, Billboard Spotlight Wash & Perimeter Glow Materials
  const billboardWashTex = createBillboardSpotlightWashTexture(disposables);
  const softWarmGlowTex = createSoftWarmGlowTexture(disposables);
  const showroomNightUniform = { value: 0.0 };
  const sharedShopMats: SharedShopLightingMaterials = {
    showcaseGlassMat: regMat(
      attachHalteStorefrontGlassShader(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#cde4f0'),
          emissive: new THREE.Color('#ffdca0'),
          emissiveIntensity: 0.0,
          roughness: 0.14,
          metalness: 0.10,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        showroomNightUniform,
      ),
    ),
    upperWindowMat: regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#3b4c63'),
        emissive: new THREE.Color('#d97706'),
        emissiveIntensity: 0.0,
        roughness: 0.22,
        metalness: 0.1,
      }),
    ),
    canopyGlassMat: regMat(
      new THREE.MeshLambertMaterial({
        color: '#d8ecf8',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
    fixtureLampMat: regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e2e8f0'),
        emissive: new THREE.Color('#ffcf70'),
        emissiveIntensity: 0.0,
        roughness: 0.25,
        metalness: 0.0,
      }),
    ),
    lampHousingMat: regMat(new THREE.MeshLambertMaterial({ color: '#1e2430' })),
    billboardWashMat: regMat(
      new THREE.MeshBasicMaterial({
        map: billboardWashTex,
        color: new THREE.Color('#f7c66a'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    ),
    billboardHaloMat: regMat(
      new THREE.MeshBasicMaterial({
        map: softWarmGlowTex,
        color: new THREE.Color('#f5b952'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
    perimeterWashMat: regMat(
      new THREE.MeshBasicMaterial({
        map: softWarmGlowTex,
        color: new THREE.Color('#e59a34'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    ),
    lowerBounceMat: regMat(
      new THREE.MeshBasicMaterial({
        map: softWarmGlowTex,
        color: new THREE.Color('#e59a34'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
    stonePlinthMat: regMat(new THREE.MeshLambertMaterial({ color: '#94a3b8' })),
    darkFrameMat: regMat(new THREE.MeshLambertMaterial({ color: '#1e293b' })),
    woodDeckMat: regMat(new THREE.MeshLambertMaterial({ color: '#8b5a2b' })),
    showroomNightUniform,
  };
  sharedShopMats.billboardWashMat.visible = false;
  sharedShopMats.billboardHaloMat.visible = false;
  sharedShopMats.perimeterWashMat.visible = false;
  sharedShopMats.lowerBounceMat.visible = false;

  const sharedHoloGeos = createSharedShopHologramGeometries(disposables);

  /**
   * Visually distinct Building Paving ("Trotoar Bangunan") textures:
   * Warm architectural travertine/sandstone/terracotta terrace stone framed by a dark coping border,
   * unmistakably distinct from the cool-grey flagstone City Block Sidewalk ("Trotoar Kota").
   */
  const createBuildingFormPavingMat = (
    baseHex: string,
    groutHex: string,
    accentHex: string,
    borderHex: string,
    tileCount: number,
  ): THREE.Material => {
    const makeWorldMat = (fallback: THREE.MeshLambertMaterial, tintHex?: string): THREE.Material => {
      fallback.side = THREE.FrontSide;
      fallback.polygonOffset = true;
      fallback.polygonOffsetFactor = -1;
      fallback.polygonOffsetUnits = -1;
      if (!windUniforms) return regMat(fallback);
      const tmpGeo = new THREE.BufferGeometry();
      const tmpMesh = new THREE.Mesh(tmpGeo, fallback);
      upgradeMeshToBlitzWorldMaterial(
        tmpMesh,
        windUniforms,
        tintHex,
        0.08,
        0.0,
        THREE.FrontSide,
      );
      fallback.dispose();
      tmpGeo.dispose();
      return tmpMesh.material as THREE.Material;
    };
    if (typeof document === 'undefined') {
      return makeWorldMat(new THREE.MeshLambertMaterial({ color: baseHex }), baseHex);
    }
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 512, 512);

      // Architectural staggered paver tiles
      const step = 512 / tileCount;
      ctx.fillStyle = accentHex;
      for (let gy = 0; gy < tileCount; gy++) {
        for (let gx = 0; gx < tileCount; gx++) {
          ctx.globalAlpha = (gx + gy) % 2 === 0 ? 0.22 : 0.08;
          ctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
        }
      }
      ctx.globalAlpha = 1.0;

      // Crisp mortar joints
      ctx.strokeStyle = groutHex;
      ctx.lineWidth = 3;
      for (let gx = 0; gx <= tileCount; gx++) {
        ctx.beginPath();
        ctx.moveTo(gx * step, 0);
        ctx.lineTo(gx * step, 512);
        ctx.stroke();
      }
      for (let gy = 0; gy <= tileCount; gy++) {
        ctx.beginPath();
        ctx.moveTo(0, gy * step);
        ctx.lineTo(512, gy * step);
        ctx.stroke();
      }

      // Perimeter architectural trim border clearly framing each building's private terrace paving
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, 494, 494);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 22, 468, 468);
      ctx.globalAlpha = 1.0;
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return makeWorldMat(new THREE.MeshLambertMaterial({ map: tex }), '#ffffff');
  };

  const lotPavingMatByForm: Record<ShopBuildingFormId, THREE.Material> = {
    glass_corner_3story: createBuildingFormPavingMat(
      '#ddd6c8',
      '#b5ab9b',
      '#ede7dc',
      '#647082',
      10,
    ),
    canopy_storefront_2story: createBuildingFormPavingMat(
      '#e5d5bc',
      '#bfa98b',
      '#f3e7d4',
      '#7d6b57',
      10,
    ),
    brick_rooftop_deck: createBuildingFormPavingMat(
      '#d2bba4',
      '#9c816a',
      '#e3cfba',
      '#6b5344',
      12,
    ),
  };

  // Clean manicured lot turf pad for empty lots flush at +0.09m block elevation (FrontSide + -1 bias stops ground depth fighting)
  const emptyLotTurfMat = regMat(
    new THREE.MeshLambertMaterial({
      color: '#6ec44a',
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const gltfLoader = wireGltfDecoders(new GLTFLoader());
  const textureLoader = new THREE.TextureLoader();
  textureLoader.setCrossOrigin('anonymous');
  const glbTemplateCache = new Map<ShopBuildingFormId, Promise<THREE.Group | null>>();
  const resolvedGlbTemplates = new Map<ShopBuildingFormId, THREE.Group>();
  const neutralBillboardTex = createNeutralBillboardTexture(disposables);
  let disposed = false;
  let lastPreviewAllBuildings = false;
  let lastDebugShopBounds3D = false;
  let lastNightFactor01 = 0;
  const permanentBillboardMats: THREE.MeshStandardMaterial[] = [];

  // Scratch colors for zero-allocation night lighting updates
  const tmpShowcaseColor = new THREE.Color();
  const tmpUpperColor = new THREE.Color();
  const tmpLampColor = new THREE.Color();
  const DAY_SHOWCASE_COLOR = new THREE.Color('#cde4f0');
  const NIGHT_SHOWCASE_COLOR = new THREE.Color('#dce9f2');
  const DAY_UPPER_COLOR = new THREE.Color('#3b4c63');
  const NIGHT_UPPER_COLOR = new THREE.Color('#f59e0b');
  const DAY_LAMP_COLOR = new THREE.Color('#d8e0ea');
  const NIGHT_LAMP_COLOR = new THREE.Color('#ffdf96');

  const lotNodes: CityRentalLotNodeController[] = [];
  const hitProxyMeshes: THREE.Mesh[] = [];

  for (let i = 0; i < CITY_RENTAL_LOTS.length; i++) {
    const spec = CITY_RENTAL_LOTS[i];
    const lotRoot = new THREE.Group();
    lotRoot.name = `CityRentalLot_${spec.slotId}`;
    lotRoot.position.set(spec.x, 0, spec.z);
    lotRoot.rotation.y = spec.facingYaw;
    rootGroup.add(lotRoot);

    // 1. Flat White Ground Boundary Lines flush with lot pad (visible when empty)
    const boundaryGroup = new THREE.Group();
    boundaryGroup.name = `LotBoundary_${spec.slotId}`;
    lotRoot.add(boundaryGroup);

    const lineY = LOT_SURFACE_Y + 0.022;
    const rearLine = new THREE.Mesh(whiteLineNSGeo, whiteLineMat);
    rearLine.position.set(0, lineY, -(halfLotD - 0.12));
    boundaryGroup.add(rearLine);

    for (const xSign of [-1, 1]) {
      const sideLine = new THREE.Mesh(whiteLineEWGeo, whiteLineMat);
      sideLine.position.set(xSign * (halfLotW - 0.12), lineY, 0);
      boundaryGroup.add(sideLine);

      // Front white corner returns leaving an 8.0m open entrance in the middle
      const frontSeg = new THREE.Mesh(frontWhiteSegmentGeo, whiteLineMat);
      frontSeg.position.set(xSign * (halfLotW - 3.0), lineY, halfLotD - 0.12);
      boundaryGroup.add(frontSeg);
    }

    // 2. Resting Empty Land Presentation: Clean manicured turf pad + Claim Kiosk at +0.09m
    const emptyMarkerGroup = new THREE.Group();
    emptyMarkerGroup.name = `LotEmptyMarker_${spec.slotId}`;
    lotRoot.add(emptyMarkerGroup);

    const emptyTurfMesh = new THREE.Mesh(emptyTurfGeo, emptyLotTurfMat);
    emptyTurfMesh.name = `LotEmptyTurf_${spec.slotId}`;
    emptyTurfMesh.position.set(0, LOT_SURFACE_Y - 0.06, 0);
    emptyTurfMesh.receiveShadow = true;
    if (windUniforms) {
      upgradeMeshToBlitzWorldMaterial(
        emptyTurfMesh,
        windUniforms,
        '#6ec44a',
        0.12,
        0.0,
        THREE.FrontSide,
      );
    }
    emptyMarkerGroup.add(emptyTurfMesh);
    emptyMarkerGroup.add(boundaryGroup);

    const claimKioskMesh = options?.createKioskMesh
      ? options.createKioskMesh()
      : new THREE.Group();
    claimKioskMesh.name = `LotClaimKiosk_${spec.slotId}`;
    claimKioskMesh.position.set(0, LOT_SURFACE_Y, LOT_CLAIM_KIOSK_LOCAL_Z);
    emptyMarkerGroup.add(claimKioskMesh);
    const hologramRig = attachShopHologramRigToKiosk(claimKioskMesh, sharedHoloGeos, disposables);
    const kioskWorldX = spec.x + spec.frontDirX * LOT_CLAIM_KIOSK_LOCAL_Z;
    const kioskWorldZ = spec.z + spec.frontDirZ * LOT_CLAIM_KIOSK_LOCAL_Z;

    const availTex = createLotGroundPlaqueTexture(spec.shortCode, 'available', disposables);
    const statusSignMat = regMat(
      new THREE.MeshBasicMaterial({
        map: availTex,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    if (!options?.createKioskMesh) {
      const plaqueFace = new THREE.Mesh(groundPlaqueFaceGeo, statusSignMat);
      plaqueFace.position.set(0, LOT_SURFACE_Y + 0.028, 1.8);
      emptyMarkerGroup.add(plaqueFace);
    }

    // 3. Kept empty & hidden (procedural poly shop fallback retired — GLB only)
    const shopBuildingGroup = new THREE.Group();
    shopBuildingGroup.name = `ProceduralShopMount_${spec.slotId}`;
    shopBuildingGroup.visible = false;
    lotRoot.add(shopBuildingGroup);

    // 3B. Optimized Low-Draw-Call GLB Building Mount
    const glbBuildingMount = new THREE.Group();
    glbBuildingMount.name = `ShopGlbMount_${spec.slotId}`;
    glbBuildingMount.position.set(0, 0, STANDARD_SHOP_FOOTPRINT_SPEC.localDepthOffsetTowardRearM);
    glbBuildingMount.visible = false;
    lotRoot.add(glbBuildingMount);

    // 3C. Distinct Full-Lot Building Paving ("Trotoar Bangunan") covering 100% of the 20m x 20m lot
    const lotPavingMesh = new THREE.Mesh(lotPavingGeo, lotPavingMatByForm.glass_corner_3story);
    lotPavingMesh.name = `LotBuildingPaving_${spec.slotId}`;
    lotPavingMesh.position.set(0, BUILDING_PAVING_TOP_Y - 0.067, 0);
    lotPavingMesh.receiveShadow = true;
    lotPavingMesh.visible = false;
    lotPavingMesh.userData.excludeFromNightWindowLighting = true;
    lotRoot.add(lotPavingMesh);

    // 4. Interactive 3D Selection / Hover Highlight Border Ring
    const highlightGroup = new THREE.Group();
    highlightGroup.name = `LotHighlight_${spec.slotId}`;
    highlightGroup.visible = false;
    lotRoot.add(highlightGroup);

    const highlightRingMat = regMat(
      new THREE.MeshBasicMaterial({
        color: '#b8ff3c',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );

    const highlightY = BUILDING_PAVING_TOP_Y + 0.032;
    for (const zSign of [-1, 1]) {
      const hBar = new THREE.Mesh(highlightNSGeo, highlightRingMat);
      hBar.position.set(0, highlightY, zSign * (halfLotD - 0.17));
      highlightGroup.add(hBar);
    }
    for (const xSign of [-1, 1]) {
      const vBar = new THREE.Mesh(highlightEWGeo, highlightRingMat);
      vBar.position.set(xSign * (halfLotW - 0.17), highlightY, 0);
      highlightGroup.add(vBar);
    }

    // 4B. 3D Shop QA Bounds & Margin Overlay (20m outer cyan, 19.6m cap amber)
    const qaBoundsGroup = new THREE.Group();
    qaBoundsGroup.name = `LotQaBounds_${spec.slotId}`;
    qaBoundsGroup.visible = false;
    qaBoundsGroup.add(new THREE.LineSegments(qaLotOutlineGeo, qaLotOutlineMat));
    qaBoundsGroup.add(new THREE.LineSegments(qaCapOutlineGeo, qaCapOutlineMat));
    lotRoot.add(qaBoundsGroup);

    // 5. Raycast Hit Proxy Mesh tagged with userData.cityRentalLotId
    const hitProxyMesh = new THREE.Mesh(hitProxyGeo, hitProxyMat);
    hitProxyMesh.position.set(0, BUILDING_PAVING_TOP_Y + 0.02, 0);
    hitProxyMesh.userData.cityRentalLotId = spec.slotId;
    lotRoot.add(hitProxyMesh);
    hitProxyMeshes.push(hitProxyMesh);

    lotNodes.push({
      spec,
      lotRoot,
      emptyMarkerGroup,
      emptyTurfMesh,
      claimKioskMesh,
      kioskWorldX,
      kioskWorldZ,
      lotPavingMesh,
      shopBuildingGroup,
      glbBuildingMount,
      loadedGlbFormId: null,
      glbLoadStatus: 'idle',
      buildAnimStartSec: 0,
      pendingGlbTemplate: null,
      pendingLogoUrl: null,
      hologramRig,
      appliedBillboardLogoUrl: null,
      activeBillboardMats: [],
      highlightGroup,
      qaBoundsGroup,
      hitProxyMesh,
      statusSignMat,
      highlightRingMat,
    });
  }

  // Commercial sidewalk benches & hoop bike racks removed across all blocks/maps.

  const registerActiveBillboardMats = (node: CityRentalLotNodeController, root: THREE.Object3D) => {
    node.activeBillboardMats.length = 0;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (
        mat &&
        (mesh.name === SHOP_BILLBOARD_MESH_SPEC.meshName ||
          mat.name === SHOP_BILLBOARD_MESH_SPEC.materialName)
      ) {
        if ('emissiveIntensity' in mat) {
          mat.emissiveIntensity = 0.78 + lastNightFactor01 * 0.52;
          node.activeBillboardMats.push(mat);
        }
      }
    });
  };

  const loadShopGlbTemplate = (formId: ShopBuildingFormId): Promise<THREE.Group | null> => {
    const ready = resolvedGlbTemplates.get(formId);
    if (ready) return Promise.resolve(ready);
    const cached = glbTemplateCache.get(formId);
    if (cached) return cached;
    const spec = SHOP_BUILDING_FORMS[formId];
    const p = new Promise<THREE.Group | null>((resolve) => {
      if (typeof window === 'undefined') {
        resolve(null);
        return;
      }
      gltfLoader.load(
        spec.glbPath,
        (gltf) => {
          if (disposed) {
            resolve(null);
            return;
          }
          const optimized = optimizeShopGlbTemplate(
            gltf.scene,
            formId,
            sharedShopMats,
            neutralBillboardTex,
            disposables,
            windUniforms,
          );
          resolvedGlbTemplates.set(formId, optimized);
          resolve(optimized);
        },
        undefined,
        () => {
          glbTemplateCache.delete(formId);
          resolve(null);
        },
      );
    });
    glbTemplateCache.set(formId, p);
    return p;
  };

  const mountResolvedGlbOnNode = (
    node: CityRentalLotNodeController,
    formId: ShopBuildingFormId,
    template: THREE.Group,
    logoUrl: string | null,
  ) => {
    // Shallow clone shares all merged BufferGeometries & shared materials across all 16 lots!
    const clone = template.clone(true);
    // Clone ONLY the per-lot rooftop billboard material so logo textures NEVER bleed across lots
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (
        mesh.isMesh &&
        (mesh.name === SHOP_BILLBOARD_MESH_SPEC.meshName ||
          (mesh.material as THREE.Material | undefined)?.name ===
            SHOP_BILLBOARD_MESH_SPEC.materialName)
      ) {
        const clonedMat = (mesh.material as THREE.Material).clone();
        disposables.push(clonedMat);
        mesh.material = clonedMat;
      }
    });
    node.lotPavingMesh.material = lotPavingMatByForm[formId];
    node.lotPavingMesh.visible = true;
    node.glbBuildingMount.clear();
    node.glbBuildingMount.add(clone);
    node.glbBuildingMount.visible = true;
    node.shopBuildingGroup.visible = false;
    node.emptyMarkerGroup.visible = false;
    node.glbLoadStatus = 'loaded';
    node.pendingGlbTemplate = null;
    node.appliedBillboardLogoUrl = logoUrl;
    applyBillboardLogoToObject(clone, logoUrl);
    registerActiveBillboardMats(node, clone);
  };

  const applyBillboardLogoToObject = (root: THREE.Object3D, logoUrl: string | null) => {
    const applyTex = (tex: THREE.Texture) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
        if (
          mesh.name === SHOP_BILLBOARD_MESH_SPEC.meshName ||
          mat?.name === SHOP_BILLBOARD_MESH_SPEC.materialName
        ) {
          if (mat && 'map' in mat) {
            mat.map = tex;
            if ('emissiveMap' in mat) {
              mat.emissiveMap = tex;
            }
            mat.needsUpdate = true;
          }
        }
      });
    };

    if (!logoUrl) {
      applyTex(neutralBillboardTex);
      return;
    }

    textureLoader.load(
      logoUrl,
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 4;
        loadedTex.needsUpdate = true;
        disposables.push(loadedTex);
        applyTex(loadedTex);
      },
      undefined,
      () => applyTex(neutralBillboardTex),
    );
  };

  const updateNightLighting: CityRentalLotsVisualController['updateNightLighting'] = (
    nightFactor01: number,
  ) => {
    const rawN = Math.max(0, Math.min(1, Number.isFinite(nightFactor01) ? nightFactor01 : 0));
    const n = rawN > 0.05 ? rawN : 0;
    lastNightFactor01 = n;

    // 1. Halte-Style Clear Storefront Glass + Warm Night-Lit 3D Showroom Interior (0 PointLights)
    sharedShopMats.showroomNightUniform.value = n;
    tmpShowcaseColor.copy(DAY_SHOWCASE_COLOR).lerp(NIGHT_SHOWCASE_COLOR, n);
    sharedShopMats.showcaseGlassMat.color.copy(tmpShowcaseColor);
    sharedShopMats.showcaseGlassMat.emissiveIntensity = n * 0.08;
    sharedShopMats.showcaseGlassMat.opacity = 0.22 + n * 0.04;

    // 2. Upper Floor Showcase Windows
    tmpUpperColor.copy(DAY_UPPER_COLOR).lerp(NIGHT_UPPER_COLOR, n);
    sharedShopMats.upperWindowMat.color.copy(tmpUpperColor);
    sharedShopMats.upperWindowMat.emissiveIntensity = n * 1.08;

    // 3. Overhead Billboard Spotlight Bulbs, Perimeter Soffit LEDs, Cornice Trim & Wall Sconces
    tmpLampColor.copy(DAY_LAMP_COLOR).lerp(NIGHT_LAMP_COLOR, n);
    sharedShopMats.fixtureLampMat.color.copy(tmpLampColor);
    sharedShopMats.fixtureLampMat.emissiveIntensity = n * 1.35;

    // 4. Subtle Overhead Billboard Spotlight Wash, Lamp Halos & Ground Spill
    const fxVisible = n > 0.02;
    sharedShopMats.billboardWashMat.opacity = n * 0.34;
    sharedShopMats.billboardWashMat.visible = fxVisible;
    sharedShopMats.billboardHaloMat.opacity = n * 0.38;
    sharedShopMats.billboardHaloMat.visible = fxVisible;
    sharedShopMats.perimeterWashMat.opacity = n * 0.14;
    sharedShopMats.perimeterWashMat.visible = fxVisible;
    sharedShopMats.lowerBounceMat.opacity = 0;
    sharedShopMats.lowerBounceMat.visible = false;

    // 5. Active Rooftop Billboard Faces
    const bbEmissive = 0.78 + n * 0.52;
    for (let i = 0; i < lotNodes.length; i++) {
      const mats = lotNodes[i].activeBillboardMats;
      for (let m = 0; m < mats.length; m++) {
        mats[m].emissiveIntensity = bbEmissive;
      }
    }
    for (let m = 0; m < permanentBillboardMats.length; m++) {
      permanentBillboardMats[m].emissiveIntensity = bbEmissive;
    }
  };

  const mountPermanentShopGlbOnGroup: CityRentalLotsVisualController['mountPermanentShopGlbOnGroup'] = (
    formId,
    targetGroup,
    onBillboardMatReady,
  ) => {
    const pavingMesh = new THREE.Mesh(lotPavingGeo, lotPavingMatByForm[formId]);
    pavingMesh.name = `PermanentFlagshipPaving_${formId}`;
    pavingMesh.position.set(0, BUILDING_PAVING_TOP_Y - 0.067, 0);
    pavingMesh.receiveShadow = true;
    pavingMesh.userData.excludeFromNightWindowLighting = true;
    targetGroup.add(pavingMesh);

    const attachClone = (template: THREE.Group) => {
      if (disposed) return;
      const clone = template.clone(true);
      clone.position.set(0, 0, STANDARD_SHOP_FOOTPRINT_SPEC.localDepthOffsetTowardRearM);
      let clonedBillboardMat: THREE.MeshStandardMaterial | null = null;
      clone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (
          mesh.isMesh &&
          (mesh.name === SHOP_BILLBOARD_MESH_SPEC.meshName ||
            (mesh.material as THREE.Material | undefined)?.name ===
              SHOP_BILLBOARD_MESH_SPEC.materialName)
        ) {
          const clonedMat = (mesh.material as THREE.MeshStandardMaterial).clone();
          clonedMat.emissiveIntensity = 0.78 + lastNightFactor01 * 0.52;
          disposables.push(clonedMat);
          permanentBillboardMats.push(clonedMat);
          mesh.material = clonedMat;
          clonedBillboardMat = clonedMat;
        }
      });
      targetGroup.add(clone);
      if (clonedBillboardMat && onBillboardMatReady) {
        onBillboardMatReady(clonedBillboardMat);
      }
    };

    const cachedTemplate = resolvedGlbTemplates.get(formId);
    if (cachedTemplate) {
      attachClone(cachedTemplate);
    } else {
      void loadShopGlbTemplate(formId).then((template) => {
        if (template && !disposed) {
          attachClone(template);
        }
      });
    }
  };

  const sync: CityRentalLotsVisualController['sync'] = (params) => {
    const visibleMode = params.isSafezoneMode && params.showOutdoor;
    rootGroup.visible = visibleMode;
    lastPreviewAllBuildings = Boolean(params.previewAllBuildingsFit);
    lastDebugShopBounds3D = Boolean(params.debugShopBounds3D);
    if (!visibleMode) return;

    const resolvedStates = resolveCityRentalLotsState({
      blueCommanderBases: params.blueCommanderBases,
      redCommanderBases: params.redCommanderBases,
      rentedSlotIds: params.rentedSlotIds,
      lotStatusBySlotId: params.lotStatusBySlotId,
      placedBuildingBySlotId: params.placedBuildingBySlotId,
      previewAllBuildingsFit: params.previewAllBuildingsFit,
    });

    const nowSec = typeof params.timeSec === 'number' ? params.timeSec : performance.now() * 0.001;
    const pulse = 0.78 + 0.22 * Math.sin(nowSec * 5.2);

    for (let i = 0; i < lotNodes.length; i++) {
      const node = lotNodes[i];
      const st = resolvedStates[i];
      if (FLAGSHIP_RESERVED_LOT_IDS.has(node.spec.slotId) && !lastPreviewAllBuildings) {
        node.lotRoot.visible = false;
        node.emptyMarkerGroup.visible = false;
        continue;
      }
      node.lotRoot.visible = st.isVisibleInWorld;
      if (!st.isVisibleInWorld) continue;

      node.qaBoundsGroup.visible = lastDebugShopBounds3D;

      const targetForm = st.showShopBuilding ? st.placedBuildingFormId : null;
      const previewForm = params.previewFormBySlotId?.[node.spec.slotId] ?? null;
      const targetLogoUrl = params.billboardLogoUrlBySlotId?.[node.spec.slotId] ?? null;

      // Never show the retired procedural poly box building
      node.shopBuildingGroup.visible = false;

      if (targetForm) {
        if (node.loadedGlbFormId !== targetForm) {
          node.loadedGlbFormId = targetForm;
          node.pendingLogoUrl = targetLogoUrl;
          node.appliedBillboardLogoUrl = targetLogoUrl;
          node.glbBuildingMount.clear();
          node.glbBuildingMount.visible = false;
          node.lotPavingMesh.visible = false;

          const syncReadyTemplate = resolvedGlbTemplates.get(targetForm) ?? null;

          // QA bulk fit-preview mounts immediately; real player builds animate the kiosk hologram loading state
          if (lastPreviewAllBuildings && syncReadyTemplate) {
            mountResolvedGlbOnNode(node, targetForm, syncReadyTemplate, targetLogoUrl);
          } else {
            node.glbLoadStatus = 'loading';
            node.buildAnimStartSec = nowSec;
            node.pendingGlbTemplate = syncReadyTemplate;
            node.emptyMarkerGroup.visible = true;

            if (!syncReadyTemplate) {
              void loadShopGlbTemplate(targetForm).then((template) => {
                if (disposed || node.loadedGlbFormId !== targetForm) return;
                if (!template) {
                  node.glbLoadStatus = 'fallback';
                  return;
                }
                node.pendingGlbTemplate = template;
              });
            }
          }
        } else if (node.glbLoadStatus === 'loading') {
          node.pendingLogoUrl = targetLogoUrl;
          const elapsed = Math.max(0, nowSec - node.buildAnimStartSec);
          const animDone = lastPreviewAllBuildings || elapsed >= MIN_HOLOGRAM_BUILD_DURATION_SEC;
          if (node.pendingGlbTemplate && animDone) {
            mountResolvedGlbOnNode(
              node,
              targetForm,
              node.pendingGlbTemplate,
              node.pendingLogoUrl,
            );
          }
        } else if (node.glbLoadStatus === 'loaded' && node.appliedBillboardLogoUrl !== targetLogoUrl) {
          node.appliedBillboardLogoUrl = targetLogoUrl;
          applyBillboardLogoToObject(node.glbBuildingMount, targetLogoUrl);
        }
      } else {
        node.lotPavingMesh.visible = false;
        node.glbBuildingMount.visible = false;
        node.glbLoadStatus = 'idle';
        node.pendingGlbTemplate = null;
        node.pendingLogoUrl = null;
        node.activeBillboardMats.length = 0;
        if (node.loadedGlbFormId !== null) {
          node.loadedGlbFormId = null;
          node.appliedBillboardLogoUrl = null;
          node.glbBuildingMount.clear();
        }
      }

      const isGlbBuiltAndVisible =
        Boolean(targetForm) && node.glbLoadStatus === 'loaded' && node.glbBuildingMount.visible;
      node.emptyMarkerGroup.visible = !isGlbBuiltAndVisible;

      // Update Kiosk 3D Hologram reflection & aesthetic loading state while kiosk is visible
      const rig = node.hologramRig;
      if (rig && node.emptyMarkerGroup.visible) {
        const isBuildingNow = Boolean(targetForm) && node.glbLoadStatus === 'loading';
        const displayKey: 'default' | ShopBuildingFormId = isBuildingNow
          ? targetForm!
          : previewForm ?? 'default';

        if (rig.activeDisplayKey !== displayKey) {
          rig.activeDisplayKey = displayKey;
          rig.formSwitchScale = 0.72;
          for (const [k, grp] of Object.entries(rig.shopModels)) {
            grp.visible = k === displayKey;
          }
        }
        if (rig.formSwitchScale < 1) {
          rig.formSwitchScale = Math.min(1, rig.formSwitchScale + 0.08);
        }

        const spinSpeed = isBuildingNow ? 2.15 : previewForm ? 1.35 : 0.78;
        rig.holoTurntable.rotation.y = nowSec * spinSpeed + i * 0.45;
        rig.holoTurntable.position.y = 0.36 + Math.sin(nowSec * 2.8 + i) * 0.045;
        rig.holoTurntable.scale.setScalar(rig.formSwitchScale);

        if (isBuildingNow && targetForm) {
          const elapsed = Math.max(0, nowSec - node.buildAnimStartSec);
          const timeProgress = Math.min(1, elapsed / MIN_HOLOGRAM_BUILD_DURATION_SEC);
          // Cap smoothly at 92% while network GLB download is still in flight; surge to 100% once GLB ready
          const displayProgress = node.pendingGlbTemplate
            ? timeProgress
            : Math.min(0.92, timeProgress * 0.92);

          rig.loadingOverlayGroup.visible = true;
          rig.outerHaloRing.rotation.z = nowSec * 2.4;
          rig.outerHaloRing.rotation.y = nowSec * 1.1;
          rig.innerHaloRing.rotation.z = -nowSec * 3.1;
          rig.innerHaloRing.rotation.y = -nowSec * 1.4;

          const scanWave = 0.5 + 0.5 * Math.sin(nowSec * 4.4);
          rig.scanBandMesh.position.y = 0.38 + scanWave * 1.02;

          // Vibrant cyan -> mint-emerald holographic construction pulse
          const huePulse = 0.5 + 0.5 * Math.sin(nowSec * 6.0);
          const activeHex = huePulse > 0.5 ? 0x34d399 : 0x38bdf8;
          rig.holoSolidMat.color.setHex(activeHex);
          rig.holoSolidMat.opacity = 0.34 + 0.16 * huePulse;
          rig.holoWireMat.color.setHex(0x99f6e4);
          rig.holoRingMat.color.setHex(0x34d399);
          rig.holoBeamMat.color.setHex(0x2dd4bf);
          rig.holoBeamMat.opacity = 0.24 + 0.08 * huePulse;

          if (rig.loadingBannerCanvas && rig.loadingBannerTex) {
            const pctBucket = Math.round(displayProgress * 50); // Update texture smoothly at 2% steps
            const bannerKey = `${targetForm}:${pctBucket}`;
            if (rig.lastBannerKey !== bannerKey) {
              rig.lastBannerKey = bannerKey;
              drawHoloLoadingBanner(
                rig.loadingBannerCanvas,
                rig.loadingBannerTex,
                HOLO_FORM_SHORT_NAMES[targetForm],
                displayProgress,
              );
            }
          }
        } else {
          rig.loadingOverlayGroup.visible = false;
          const isPreviewing = Boolean(previewForm);
          rig.holoSolidMat.color.setHex(isPreviewing ? 0x38bdf8 : 0x00d2ff);
          rig.holoSolidMat.opacity = isPreviewing ? 0.44 : 0.32;
          rig.holoWireMat.color.setHex(isPreviewing ? 0xa5f3fc : 0x67e8f9);
          rig.holoRingMat.color.setHex(isPreviewing ? 0x38bdf8 : 0x00d2ff);
          rig.holoBeamMat.color.setHex(0x00d2ff);
          rig.holoBeamMat.opacity = isPreviewing ? 0.20 : 0.13;
        }
      }

      const isSelected = params.selectedSlotId === node.spec.slotId;
      const isHovered = params.hoveredSlotId === node.spec.slotId;
      node.highlightGroup.visible = isSelected || isHovered;
      if (isSelected) {
        node.highlightRingMat.color.set('#b8ff3c');
        node.highlightRingMat.opacity = pulse;
      } else if (isHovered) {
        node.highlightRingMat.color.set('#38bdf8');
        node.highlightRingMat.opacity = 0.72;
      }
    }
  };

  const getQaTelemetrySummary = (): QaShopLiveTelemetrySummary => {
    const renderModeBySlotId: Record<string, QaShopRenderMode> = {};
    const activeFormBySlotId: Record<string, ShopBuildingFormId | null> = {};
    let visibleBuildingsCount = 0;
    let glbLoadedCount = 0;
    let proceduralFallbackCount = 0;

    for (let i = 0; i < lotNodes.length; i++) {
      const node = lotNodes[i];
      const slotId = node.spec.slotId;
      if (node.glbBuildingMount.visible && node.loadedGlbFormId) {
        renderModeBySlotId[slotId] = 'glb';
        activeFormBySlotId[slotId] = node.loadedGlbFormId;
        visibleBuildingsCount++;
        glbLoadedCount++;
      } else if (node.shopBuildingGroup.visible && node.loadedGlbFormId) {
        renderModeBySlotId[slotId] = 'procedural';
        activeFormBySlotId[slotId] = node.loadedGlbFormId;
        visibleBuildingsCount++;
        proceduralFallbackCount++;
      } else {
        renderModeBySlotId[slotId] = 'none';
        activeFormBySlotId[slotId] = null;
      }
    }

    return {
      previewAllBuildings: lastPreviewAllBuildings,
      debugBounds3D: lastDebugShopBounds3D,
      visibleBuildingsCount,
      glbLoadedCount,
      proceduralFallbackCount,
      renderModeBySlotId,
      activeFormBySlotId,
    };
  };

  const dispose = () => {
    disposed = true;
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
    disposables.length = 0;
  };

  return {
    rootGroup,
    lotNodes,
    hitProxyMeshes,
    sync,
    updateNightLighting,
    mountPermanentShopGlbOnGroup,
    getQaTelemetrySummary,
    dispose,
  };
}
