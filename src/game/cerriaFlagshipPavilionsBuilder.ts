import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticWorldStructureObb } from './cerriaTypes';
import {
  FLAGSHIP_RESERVED_LOT_IDS,
  SHOP_BUILDING_FORMS,
  type ShopBuildingFormId,
} from './cerriaCityRentalLotsRules';

// Reusable module-scope animation helpers (zero per-frame GC inside update())
const _pennantAnimDummy = new THREE.Object3D();
const _flagArmAnimDummy = new THREE.Object3D();
const _batchUnitMat4 = new THREE.Matrix4();

/**
 * Dedicated permanent flagship pavilion lots on Block-NW front south row (`z = -70.33`),
 * directly overlooking the main South Tram Promenade, West Plaza & Central Avenue:
 * - Lot N-01 (`x = -40.0`, facing West Avenue): CoinGecko RWA Pavilion (`glass_corner_3story`)
 * - Lot N-02 (`x = -20.0`, facing Central Avenue): Solana Flagship Store (`canopy_storefront_2story`)
 */
export { FLAGSHIP_RESERVED_LOT_IDS };

export const FLAGSHIP_PAVILIONS_LAYOUT = {
  surfaceY: 0.09,
  /** Close-range doorway activation radius (meters) matching Cerria's native shop/cafe doors */
  entranceTriggerRadiusM: 3.0,
  /** Distant beacon visibility range (meters) before pin fades out completely */
  entranceBeaconMaxDistM: 22.0,
  coingeckoLot: {
    slotId: 'lot-n-01' as const,
    shortCode: 'N-01' as const,
    buildingFormId: 'glass_corner_3story' as ShopBuildingFormId,
    worldX: -40.0,
    worldY: 0.09,
    worldZ: -70.33,
    facingYaw: -Math.PI / 2,
    /** Centered directly on the West front welcome mat in front of the double glass entrance doors */
    entrancePinWorldX: -48.55,
    entrancePinWorldY: 2.65,
    entrancePinWorldZ: -70.33,
    /** Centered directly in front of CoinGecko's South Promenade double glass entrance doors (x = -40.0, z = -63.86) */
    southEntrancePinWorldX: -40.0,
    southEntrancePinWorldZ: -62.95,
  },
  solanaLot: {
    slotId: 'lot-n-02' as const,
    shortCode: 'N-02' as const,
    buildingFormId: 'canopy_storefront_2story' as ShopBuildingFormId,
    worldX: -20.0,
    worldY: 0.09,
    worldZ: -70.33,
    /** Rotated to 0 so the L-shaped glass canopy wraps the South Promenade (+Z) & Central Ave (+X) street corner */
    facingYaw: 0,
    /** Centered directly in front of Solana's Central Ave East double glass entrance doors (x = -13.58, z = -70.33) */
    entrancePinWorldX: -11.45,
    entrancePinWorldY: 2.65,
    entrancePinWorldZ: -70.33,
    /** Centered directly on Solana's South Promenade front welcome mat & double glass doors (x = -20.0, z = -63.91) */
    southEntrancePinWorldX: -20.0,
    southEntrancePinWorldZ: -61.78,
    /** Centered directly in front of Solana's West Courtyard service doorway (x = -26.50, z = -73.83) */
    westEntrancePinWorldX: -27.45,
    westEntrancePinWorldZ: -73.83,
  },
  /** Shared South Tram Promenade gathering anchor right in front of the CoinGecko x Solana Gateway Arch */
  districtSidewalkAnchor: {
    worldX: -30.0,
    worldY: 0.09,
    worldZ: -58.2,
    yaw: Math.PI / 2,
  },
} as const;

/**
 * Audited Gateway Arch placement recessed cleanly inside the courtyard alley mouth
 * at z = -65.65, clearing Solana's built-in SW corner planter/tree canopy (z = -63.89..-61.75),
 * Solana's West courtyard bollard (z = -64.93), and CoinGecko's East service door (z = -68.75..-67.09),
 * while leaving the entire South lot apron and outer public sidewalk 100% unobstructed.
 */
export const FLAGSHIP_GATEWAY_ARCH_SPEC = {
  worldX: -30.0,
  worldY: 0.11,
  worldZ: -65.65,
  pierOffsetX: 2.82,
  plinthHalfX: 0.39,
  plinthHalfZ: 0.4,
} as const;

/**
 * GLB-audited signage placement spec for Lot N-02 (`canopy_storefront_2story.glb`,
 * glbScale 1.46, groundOffsetY 0.105, facingYaw = 0):
 * - Frosted glass canopy spans Y = 5.383..6.091m (+Z South Promenade & +X Central Ave faces)
 * - Canopy steel frame spans Y = 5.171..6.135m
 * - Diagonal canopy tie-rod wall brackets anchor up to Y = 7.478m (+Z & +X faces)
 * - 2nd-floor belt trim sits at Y = 6.047..6.281m; window lintels end at Y = 10.340m
 * - Projecting roof cornice starts at Y = 11.216m
 * Every framed wall banner (including ±0.11m steel frame) stays strictly clear of
 * the canopy glass, tie-rod anchors, belt trim, and projecting roof cornice.
 */
export const SOLANA_FACADE_SIGNAGE_SPEC = {
  frameBorderPadM: 0.11,
  glbBoundsY: {
    canopyGlassMaxY: 6.091,
    canopySteelMaxY: 6.135,
    canopyTieRodMaxY: 7.478,
    floor2BeltTrimMaxY: 6.281,
    floor2WindowLintelMaxY: 10.34,
    corniceMinY: 11.216,
  },
  /** Local +Z -> World South Promenade fascia sign between window lintels & roof cornice */
  frontFascia: { widthM: 9.2, heightM: 0.65, centerY: 10.78, wallOffsetM: 0.08 },
  /** Local +X -> World Central Ave East Seeker banner above frosted glass canopy & tie-rod anchors */
  eastSeekerBanner: { widthM: 12.2, heightM: 3.36, centerY: 9.4, wallOffsetM: 0.07 },
  /** Local -X -> World West Courtyard Solana emblem banner above belt trim & below roof cornice */
  westSolanaBanner: { widthM: 12.2, heightM: 4.66, centerY: 8.75, wallOffsetM: 0.07 },
  /** Local -Z -> World North (facing Lot N-06) Solana Mobile banner above belt trim & below roof cornice */
  northMobileBanner: { widthM: 11.8, heightM: 4.66, centerY: 8.75, wallOffsetM: 0.07 },
} as const;

export interface FlagshipTreePlanterPlacement {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
  readonly scale: number;
  readonly halfWidthM: number;
  readonly halfDepthM: number;
}

/**
 * Door-, bollard-, kiosk-, and sidewalk-audited Solana-style architectural concrete
 * tree planter placements for CoinGecko (Lot N-01) and the shared Central Courtyard.
 * - Lot N-02 (Solana) already ships with 5 built-in architectural concrete planters
 *   (3 trees including SW corner & West courtyard, plus 2 shrub beds), so zero redundant
 *   event planters are placed along Solana's perimeter.
 * - Every CoinGecko planter sits between built-in bollards or against blank concrete
 *   walls with >= 1.3m pedestrian clearance and zero overlap with any entrance/service door.
 */
export const FLAGSHIP_TREE_PLANTER_PLACEMENTS: readonly FlagshipTreePlanterPlacement[] = [
  // CoinGecko West Front (West Avenue) — nestled cleanly between built-in bollards, flanking the West double entrance door (z = -72.19..-68.47) & welcome mat
  { id: 'cg_west_north_tree', x: -48.9, z: -75.05, rotY: 0.42, scale: 0.96, halfWidthM: 0.66, halfDepthM: 0.66 },
  { id: 'cg_west_south_tree', x: -48.9, z: -65.62, rotY: 2.35, scale: 0.96, halfWidthM: 0.66, halfDepthM: 0.66 },
  // CoinGecko South Promenade — nestled symmetrically between built-in bollards, keeping the 6.58m South double entrance opening (x = -41.86..-38.14) 100% open
  { id: 'cg_south_west_tree', x: -43.96, z: -61.55, rotY: 1.18, scale: 0.98, halfWidthM: 0.66, halfDepthM: 0.66 },
  { id: 'cg_south_east_tree', x: -36.04, z: -61.55, rotY: -1.42, scale: 0.98, halfWidthM: 0.66, halfDepthM: 0.66 },
  // CoinGecko North Blank Wall — tucked cleanly beside the solid concrete wall well clear of NW service door (-45.99..-44.54), kiosk, AC box, and North walkway
  { id: 'cg_north_tree_1', x: -40.2, z: -78.3, rotY: 0.78, scale: 0.86, halfWidthM: 0.64, halfDepthM: 0.64 },
  { id: 'cg_north_tree_2', x: -35.6, z: -78.3, rotY: 2.68, scale: 0.86, halfWidthM: 0.64, halfDepthM: 0.64 },
  // Shared Central Courtyard (CoinGecko East wall) — balances Solana's built-in West courtyard tree at (-27.77, -70.99)
  { id: 'courtyard_west_tree', x: -32.25, z: -74.2, rotY: 1.85, scale: 0.78, halfWidthM: 0.6, halfDepthM: 0.6 },
] as const;

export interface FlagshipLivePriceItem {
  symbol: string;
  priceUsd: number;
  change24h: number | null;
}

export type PermanentShopGlbMounter = (
  formId: ShopBuildingFormId,
  targetGroup: THREE.Group,
  onBillboardMatReady?: (billboardMat: THREE.MeshStandardMaterial) => void,
) => void;

export type FlagshipStylizedTreePopulator = (
  targetGroup: THREE.Group,
  isPurple: boolean,
  scale: number,
) => void;

export interface FlagshipPavilionsHandle {
  rootGroup: THREE.Group;
  coingeckoGroup: THREE.Group;
  solanaGroup: THREE.Group;
  update: (timeSec: number, nightFactor01?: number, duskDawnFactor01?: number) => void;
  updateLivePrices: (items: readonly FlagshipLivePriceItem[]) => void;
  refreshStylizedTrees: () => void;
  dispose: () => void;
}

/**
 * Computes solid wall-only OBB colliders matching the exact real GLB Shop Building
 * wall envelopes (`glass_corner_3story` on N-01 and `canopy_storefront_2story` on N-02),
 * keeping the surrounding 20m x 20m architectural paving aprons and the 6.3m central courtyard
 * passage completely walkable.
 */
export function computeFlagshipPavilionsColliders(): StaticWorldStructureObb[] {
  const cgWall = SHOP_BUILDING_FORMS[FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.buildingFormId].wallColliderLocal;
  const solWall = SHOP_BUILDING_FORMS[FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.buildingFormId].wallColliderLocal;
  return [
    {
      id: 'flagship_coingecko_rwa_pavilion_n01',
      x: FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldX,
      z: FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldZ,
      halfX: cgWall.halfZ,
      halfZ: cgWall.halfX,
      rotY: 0,
      heightY: cgWall.heightY,
      mat: 'concrete',
    },
    {
      id: 'flagship_solana_store_pavilion_n02',
      x: FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldX,
      z: FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldZ,
      halfX: solWall.halfZ,
      halfZ: solWall.halfX,
      rotY: 0,
      heightY: solWall.heightY,
      mat: 'concrete',
    },
  ];
}

// Official CoinGecko mascot Path2D geometry (viewBox 0 0 112 112)
const CG_GECKO_BODY_PATH =
  'M83.14,47.43c-1.7-5.64-13.97-11.09-21.02-13.98-17.91-7.35-23.51-4.89-30.39,1.03-3.51,3.02-8.44,8.98-8.1,16.17.64,13.48,14.8,24.72,18.23,37.84,1.3,4.98,1.76,12.16,2.04,19.16,3.82.89,7.8,1.36,11.9,1.36,5.88,0,11.53-.97,16.81-2.75-1.14-4.79-1.79-11.45-.54-17.24,1.94-8.98,7.96-17.95,7.96-26.25,0-5.4,4.51-10.71,3.11-15.34Z';
const CG_GECKO_CHIN_PATH =
  'M67.74,60.35c-5.2,0-10.23-2.99-13.5-8.44,4.85,2.78,10.03,5.28,15.5,3.5,6.89-2.25,6.52-7.82,11.05-10.97,1.43,1.25,2.39,2.14,2.52,3.47.42,4.35-6.95,12.44-15.57,12.44Z';

function makeFallbackTexture(
  r: number,
  g: number,
  b: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function drawCoinGeckoEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  ctx.translate(cx - radius, cy - radius);
  const scale = (radius * 2) / 112;
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(56, 56, 53.3, 0, Math.PI * 2);
  ctx.fillStyle = '#fae072';
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  if (typeof Path2D !== 'undefined') {
    ctx.fillStyle = '#4bcc00';
    ctx.fill(new Path2D(CG_GECKO_BODY_PATH));
    ctx.fillStyle = '#7de61e';
    ctx.fill(new Path2D(CG_GECKO_CHIN_PATH));
  }

  ctx.beginPath();
  ctx.arc(44.2, 41.9, 9.8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(46.0, 41.2, 6.1, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1a0b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(43.8, 39.2, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

function drawSolanaEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  gradientColors: [string, string, string] = ['#14f195', '#43f0ff', '#9945ff'],
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const w = size * 0.86;
  const h = size * 0.16;
  const skew = size * 0.14;
  const gap = size * 0.25;

  const grad = ctx.createLinearGradient(-w * 0.5, -size * 0.45, w * 0.5, size * 0.45);
  grad.addColorStop(0, gradientColors[0]);
  grad.addColorStop(0.48, gradientColors[1]);
  grad.addColorStop(1, gradientColors[2]);
  ctx.fillStyle = grad;

  const bars: Array<{ y: number; dir: 1 | -1 }> = [
    { y: -gap, dir: 1 },
    { y: 0, dir: -1 },
    { y: gap, dir: 1 },
  ];

  for (const bar of bars) {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const s = skew * bar.dir;
    ctx.beginPath();
    ctx.moveTo(-hw + (s > 0 ? s : 0), bar.y - hh);
    ctx.lineTo(hw + (s < 0 ? s : 0), bar.y - hh);
    ctx.lineTo(hw - (s > 0 ? s : 0), bar.y + hh);
    ctx.lineTo(-hw - (s < 0 ? s : 0), bar.y + hh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function createBannerImageTexture(
  options: {
    imagePath: string;
    width: number;
    height: number;
    fallbackColor: string;
    borderColor: string | [string, string, string];
    trimWhiteLetterbox?: boolean;
    drawFallback: (ctx: CanvasRenderingContext2D, W: number, H: number) => void;
  },
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(24, 34, 48, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(24, 34, 48, disposables);

  const W = canvas.width;
  const H = canvas.height;
  const drawBorder = () => {
    if (Array.isArray(options.borderColor)) {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, options.borderColor[0]);
      grad.addColorStop(0.5, options.borderColor[1]);
      grad.addColorStop(1, options.borderColor[2]);
      ctx.strokeStyle = grad;
    } else {
      ctx.strokeStyle = options.borderColor;
    }
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  };

  ctx.fillStyle = options.fallbackColor;
  ctx.fillRect(0, 0, W, H);
  options.drawFallback(ctx, W, H);
  drawBorder();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) return;

        // Inspect source image via scratch canvas to optionally strip white letterbox bars & match edge fill
        const scratch = document.createElement('canvas');
        scratch.width = iw;
        scratch.height = ih;
        const sCtx = scratch.getContext('2d');
        if (!sCtx) return;
        sCtx.drawImage(img, 0, 0, iw, ih);

        let srcY = 0;
        let srcH = ih;
        if (options.trimWhiteLetterbox) {
          const midCol = sCtx.getImageData(Math.floor(iw * 0.5), 0, 1, ih).data;
          const quarterCol = sCtx.getImageData(Math.floor(iw * 0.25), 0, 1, ih).data;
          const isWhiteRow = (row: number) => {
            const idx = row * 4;
            return (
              midCol[idx] > 238 &&
              midCol[idx + 1] > 238 &&
              midCol[idx + 2] > 238 &&
              quarterCol[idx] > 238 &&
              quarterCol[idx + 1] > 238 &&
              quarterCol[idx + 2] > 238
            );
          };
          while (srcY < ih - 8 && isWhiteRow(srcY)) srcY++;
          let endY = ih - 1;
          while (endY > srcY + 8 && isWhiteRow(endY)) endY--;
          // Nudge 2px inward to avoid 1px anti-aliased white border line
          srcY = Math.min(ih - 2, srcY + 2);
          endY = Math.max(srcY + 4, endY - 2);
          srcH = Math.max(4, endY - srcY + 1);
        }

        // Sample edge background color from trimmed region for seamless horizontal extension
        let bgCss = options.fallbackColor;
        try {
          const tl = sCtx.getImageData(2, Math.min(ih - 1, srcY + 4), 1, 1).data;
          const br = sCtx.getImageData(iw - 3, Math.min(ih - 1, srcY + srcH - 4), 1, 1).data;
          const bgGrad = ctx.createLinearGradient(0, 0, W, 0);
          bgGrad.addColorStop(0, `rgb(${tl[0]}, ${tl[1]}, ${tl[2]})`);
          bgGrad.addColorStop(1, `rgb(${br[0]}, ${br[1]}, ${br[2]})`);
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, W, H);
          bgCss = `rgb(${tl[0]}, ${tl[1]}, ${tl[2]})`;
        } catch {
          ctx.fillStyle = bgCss;
          ctx.fillRect(0, 0, W, H);
        }

        const scale = Math.min(W / iw, H / srcH);
        const dw = iw * scale;
        const dh = srcH * scale;
        const dx = (W - dw) * 0.5;
        const dy = (H - dh) * 0.5;
        ctx.drawImage(scratch, 0, srcY, iw, srcH, dx, dy, dw, dh);

        // Soft horizontal edge blend when banner image is narrower than the architectural panel
        if (dx > 6) {
          const tlData = sCtx.getImageData(2, Math.min(ih - 1, srcY + 4), 1, 1).data;
          const trData = sCtx.getImageData(iw - 3, Math.min(ih - 1, srcY + 4), 1, 1).data;
          const fadeW = Math.min(32, dw * 0.08);
          const leftFade = ctx.createLinearGradient(dx, 0, dx + fadeW, 0);
          leftFade.addColorStop(0, `rgba(${tlData[0]}, ${tlData[1]}, ${tlData[2]}, 1)`);
          leftFade.addColorStop(1, `rgba(${tlData[0]}, ${tlData[1]}, ${tlData[2]}, 0)`);
          ctx.fillStyle = leftFade;
          ctx.fillRect(dx, dy, fadeW, dh);

          const rightFade = ctx.createLinearGradient(dx + dw - fadeW, 0, dx + dw, 0);
          rightFade.addColorStop(0, `rgba(${trData[0]}, ${trData[1]}, ${trData[2]}, 0)`);
          rightFade.addColorStop(1, `rgba(${trData[0]}, ${trData[1]}, ${trData[2]}, 1)`);
          ctx.fillStyle = rightFade;
          ctx.fillRect(dx + dw - fadeW, dy, fadeW, dh);
        }

        drawBorder();
        tex.needsUpdate = true;
      } catch {
        // Keep clean fallback canvas if image decode fails
      }
    };
    img.src = options.imagePath;
  }

  return tex;
}

function createCoinGeckoFullArtMuralTexture(
  variant: 'partner' | 'track_cash',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (variant === 'track_cash') {
    return createBannerImageTexture(
      {
        imagePath: '/assets/aistudio/coin_social_image_crypto_symbol_6967920251001-7-92nj5_92441a5e.webp',
        width: 1536,
        height: 480,
        fallbackColor: '#0d131a',
        borderColor: '#b4ec10',
        drawFallback: (ctx, W, H) => {
          drawCoinGeckoEmblem(ctx, W * 0.2, H * 0.5, 130);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 72px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('Track CASH on CoinGecko', W * 0.34, H * 0.56);
        },
      },
      disposables,
    );
  }
  return createBannerImageTexture(
    {
      imagePath: '/assets/aistudio/opengraph-image.7f2f591e_257e298c.webp',
      width: 1536,
      height: 480,
      fallbackColor: '#063b22',
      borderColor: '#b4ec10',
      drawFallback: (ctx, W, H) => {
        drawCoinGeckoEmblem(ctx, W * 0.2, H * 0.5, 132);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 84px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('coingecko', W * 0.33, H * 0.48);
        ctx.fillStyle = '#c8f979';
        ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('Partner Platform · List · Manage · Grow', W * 0.33, H * 0.7);
      },
    },
    disposables,
  );
}

function createSolanaFullArtMuralTexture(
  variant: 'solana' | 'seeker' | 'solana_mobile',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (variant === 'seeker') {
    return createBannerImageTexture(
      {
        imagePath: '/assets/aistudio/images_90878a4e.jpeg',
        width: 1536,
        height: 424,
        fallbackColor: '#090910',
        borderColor: ['#14f195', '#43f0ff', '#ff3cf2'],
        drawFallback: (ctx, W, H) => {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 104px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('Seeker', W * 0.08, H * 0.46);
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('The Definitive Web3 Mobile Device', W * 0.08, H * 0.72);
        },
      },
      disposables,
    );
  }
  if (variant === 'solana_mobile') {
    return createBannerImageTexture(
      {
        imagePath: '/assets/aistudio/images_95063dd0.png',
        width: 1536,
        height: 606,
        fallbackColor: '#000000',
        borderColor: ['#14f195', '#43f0ff', '#ff3cf2'],
        trimWhiteLetterbox: true,
        drawFallback: (ctx, W, H) => {
          drawSolanaEmblem(ctx, W * 0.22, H * 0.5, 175);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 88px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('Solana Mobile', W * 0.36, H * 0.55);
        },
      },
      disposables,
    );
  }
  return createBannerImageTexture(
    {
      imagePath: '/assets/aistudio/solana-is-changing-what-does-that-mean-f-7457247b_24439f46.png',
      width: 1536,
      height: 586,
      fallbackColor: '#1a1b1f',
      borderColor: ['#14f195', '#43f0ff', '#ff3cf2'],
      drawFallback: (ctx, W, H) => {
        drawSolanaEmblem(ctx, W * 0.25, H * 0.5, 195);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 102px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('SOLANA', W * 0.4, H * 0.56);
      },
    },
    disposables,
  );
}

function createFasciaSignTexture(
  kind: 'coingecko' | 'solana' | 'arch',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(kind === 'coingecko' ? 30 : 40, 40, kind === 'coingecko' ? 20 : 90, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(20, 30, 20, disposables);

  if (kind === 'coingecko') {
    const bg = ctx.createLinearGradient(0, 0, 1024, 0);
    bg.addColorStop(0, '#071b10');
    bg.addColorStop(0.5, '#0f361b');
    bg.addColorStop(1, '#071b10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 128);

    drawCoinGeckoEmblem(ctx, 68, 64, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('COINGECKO LIVE DATA HUB', 132, 62);
    ctx.fillStyle = '#c8ff4d';
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('PARTNER PLATFORM · RWA, GOLD, XSTOCKS & SOLANA MARKETS', 132, 100);
    ctx.strokeStyle = '#b4ec10';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 1018, 122);
  } else if (kind === 'solana') {
    const bg = ctx.createLinearGradient(0, 0, 1024, 0);
    bg.addColorStop(0, '#100629');
    bg.addColorStop(0.5, '#2b0f6e');
    bg.addColorStop(1, '#100629');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 128);

    drawSolanaEmblem(ctx, 72, 64, 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SOLANA FLAGSHIP STORE', 134, 62);
    ctx.fillStyle = '#43f0ff';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SOLANA MOBILE · SEEKER · SOLANA PAY INSTANT CHECKOUT', 134, 100);
    const borderGrad = ctx.createLinearGradient(0, 0, 1024, 0);
    borderGrad.addColorStop(0, '#14f195');
    borderGrad.addColorStop(0.5, '#43f0ff');
    borderGrad.addColorStop(1, '#ff3cf2');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 1018, 122);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 1024, 0);
    bg.addColorStop(0, '#092414');
    bg.addColorStop(0.45, '#11223a');
    bg.addColorStop(1, '#260b62');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 128);

    drawCoinGeckoEmblem(ctx, 74, 64, 40);
    drawSolanaEmblem(ctx, 950, 64, 66);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('COINGECKO × SOLANA PAVILION', 512, 62);
    ctx.fillStyle = '#c8ff4d';
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('← COINGECKO LIVE DATA HUB   ·   WEST AVENUE   ·   SOLANA FLAGSHIP STORE →', 512, 100);

    const borderGrad = ctx.createLinearGradient(0, 0, 1024, 0);
    borderGrad.addColorStop(0, '#b4ec10');
    borderGrad.addColorStop(0.5, '#43f0ff');
    borderGrad.addColorStop(1, '#ff3cf2');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 1018, 122);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createVerticalBladeSignTexture(
  kind: 'coingecko' | 'solana',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(kind === 'coingecko' ? 80 : 120, 180, kind === 'coingecko' ? 40 : 255, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(40, 120, 60, disposables);

  if (kind === 'coingecko') {
    const bg = ctx.createLinearGradient(0, 0, 0, 768);
    bg.addColorStop(0, '#072212');
    bg.addColorStop(0.5, '#124622');
    bg.addColorStop(1, '#082714');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 768);

    drawCoinGeckoEmblem(ctx, 128, 118, 74);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d9ff4d';
    ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
    const lines = ['COIN', 'GECKO', 'LIVE', 'DATA', 'HUB'];
    lines.forEach((txt, i) => {
      ctx.fillStyle = i < 2 ? '#ffffff' : '#c8ff4d';
      ctx.fillText(txt, 128, 268 + i * 94);
    });
    ctx.strokeStyle = '#b4ec10';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 758);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, 768);
    bg.addColorStop(0, '#12052e');
    bg.addColorStop(0.5, '#2f107a');
    bg.addColorStop(1, '#10244d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 768);

    drawSolanaEmblem(ctx, 128, 118, 126);
    ctx.textAlign = 'center';
    ctx.font = '900 32px "Plus Jakarta Sans", system-ui, sans-serif';
    const lines = ['SOLANA', 'MOBILE', 'FLAG', 'SHIP', 'STORE'];
    lines.forEach((txt, i) => {
      ctx.fillStyle = i < 2 ? '#ffffff' : i === 2 ? '#14f195' : '#43f0ff';
      ctx.fillText(txt, 128, 268 + i * 94);
    });
    const g = ctx.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, '#14f195');
    g.addColorStop(0.5, '#43f0ff');
    g.addColorStop(1, '#ff3cf2');
    ctx.strokeStyle = g;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 758);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createFeatherFlagTexture(
  title: string,
  subtitle: string,
  theme: 'coingecko' | 'solana',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(theme === 'coingecko' ? 90 : 120, 200, theme === 'coingecko' ? 40 : 255, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(60, 180, 90, disposables);

  const bg = ctx.createLinearGradient(0, 0, 0, 640);
  if (theme === 'coingecko') {
    bg.addColorStop(0, '#62c417');
    bg.addColorStop(0.55, '#19692b');
    bg.addColorStop(1, '#092615');
  } else {
    bg.addColorStop(0, '#14f195');
    bg.addColorStop(0.45, '#5b22d4');
    bg.addColorStop(1, '#12062e');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 640);

  if (theme === 'coingecko') {
    drawCoinGeckoEmblem(ctx, 128, 122, 62);
  } else {
    drawSolanaEmblem(ctx, 128, 122, 108);
  }

  ctx.save();
  ctx.translate(128, 396);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, 0, -4);
  ctx.fillStyle = theme === 'coingecko' ? '#e4ff45' : '#43f0ff';
  ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 0, 34);
  ctx.restore();

  ctx.strokeStyle = theme === 'coingecko' ? '#d9ff4d' : '#43f0ff';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 632);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createWelcomeMatTexture(
  kind: 'coingecko' | 'solana',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(40, 180, 120, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(40, 180, 120, disposables);

  ctx.clearRect(0, 0, 512, 192);
  const accent = kind === 'coingecko' ? '#b4ec10' : '#43f0ff';
  const fill = kind === 'coingecko' ? 'rgba(9, 36, 18, 0.86)' : 'rgba(20, 9, 52, 0.86)';

  ctx.fillStyle = fill;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 172, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(kind === 'coingecko' ? 'COINGECKO PARTNER' : 'SOLANA MOBILE', 256, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(kind === 'coingecko' ? 'LIVE DATA HUB' : 'FLAGSHIP STORE', 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function formatCompactUsd(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '$--';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  return `$${price.toFixed(6)}`;
}

function paintCoinGeckoBillboardCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  items: readonly FlagshipLivePriceItem[],
): void {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#071b10');
  bg.addColorStop(0.55, '#0c2f19');
  bg.addColorStop(1, '#12441c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#b4ec10';
  ctx.fillRect(0, 0, W, 10);

  drawCoinGeckoEmblem(ctx, 84, H * 0.52, 54);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e4ff45';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('LIVE MARKET FEED · COINGECKO PARTNER PLATFORM', 156, 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CoinGecko Live Market Hub', 156, 98);

  const displayItems = items.slice(0, 4);
  const stripY = 128;
  const colW = 204;
  if (displayItems.length > 0) {
    displayItems.forEach((it, idx) => {
      const cx = 156 + idx * (colW + 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.strokeStyle = 'rgba(180, 236, 16, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, stripY, colW, 96, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#b4ec10';
      ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(it.symbol.toUpperCase(), cx + 14, stripY + 30);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px "JetBrains Mono", monospace';
      ctx.fillText(formatCompactUsd(it.priceUsd), cx + 14, stripY + 62);

      const chg = it.change24h;
      ctx.fillStyle = chg === null ? '#cbd5e1' : chg >= 0 ? '#6ee7b7' : '#fda4af';
      ctx.font = '700 17px "JetBrains Mono", monospace';
      ctx.fillText(
        chg === null ? 'Live' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% 24h`,
        cx + 14,
        stripY + 86,
      );
    });
  } else {
    ctx.fillStyle = 'rgba(228, 255, 69, 0.85)';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Real-Time Crypto Prices · RWA Gold, Treasuries & Solana xStocks', 156, 184);
  }

  ctx.strokeStyle = '#b4ec10';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);
}

function paintSolanaBillboardCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  solItem: FlagshipLivePriceItem | null,
): void {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f0728');
  bg.addColorStop(0.5, '#250e62');
  bg.addColorStop(1, '#3d1285');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const topGrad = ctx.createLinearGradient(0, 0, W, 0);
  topGrad.addColorStop(0, '#14f195');
  topGrad.addColorStop(0.5, '#43f0ff');
  topGrad.addColorStop(1, '#ff3cf2');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 10);

  drawSolanaEmblem(ctx, 88, H * 0.52, 92);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#43f0ff';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('SOLANA MOBILE · SEEKER · SOLANA PAY', 162, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Solana Flagship Store', 162, 110);

  ctx.fillStyle = 'rgba(236, 232, 255, 0.92)';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Seeker Web3 Mobile  ·  Digital Collectibles  ·  Instant Checkout', 162, 158);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.strokeStyle = 'rgba(67, 240, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(162, 178, 822, 52, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#14f195';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  const solText = solItem
    ? `SOL/USD ${formatCompactUsd(solItem.priceUsd)} (${
        solItem.change24h !== null
          ? `${solItem.change24h >= 0 ? '+' : ''}${solItem.change24h.toFixed(2)}%`
          : 'Live'
      })   ·   USDC   ·   JUP   ·   BONK   ·   WIF`
    : 'SOL   ·   USDC   ·   JUP   ·   BONK   ·   WIF   ·   SOLANA MOBILE & PAY';
  ctx.fillText(solText, 182, 212);

  ctx.strokeStyle = '#43f0ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);
}

/**
 * Mounts both dedicated permanent CoinGecko & Solana Flagship Pavilions on
 * Block-NW front lots N-01 and N-02 using Cerria's REAL optimized Shop Building GLBs
 * (`glass_corner_3story` + `canopy_storefront_2story`), plus a clean Shibuya/Breakpoint
 * festival promenade: courtyard gateway arch, bistro festoon string lights, animated expo flags,
 * Tokyo neon blade signs, and spinning holo-cube entrance pedestals.
 */
export function buildFlagshipPavilions3D(options?: {
  isSoftwareGl?: boolean;
  mountPermanentShopGlbOnGroup?: PermanentShopGlbMounter;
  populateStylizedTree?: FlagshipStylizedTreePopulator;
}): FlagshipPavilionsHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const rootGroup = new THREE.Group();
  rootGroup.name = 'cerria_coingecko_solana_flagship_pavilions';

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // High-res official banner murals & storefront signage textures (aspect-matched to each facade bay)
  const cgPartnerMuralTex = createCoinGeckoFullArtMuralTexture('partner', disposables);
  const cgTrackCashMuralTex = createCoinGeckoFullArtMuralTexture('track_cash', disposables);
  const solMainMuralTex = createSolanaFullArtMuralTexture('solana', disposables);
  const solSeekerMuralTex = createSolanaFullArtMuralTexture('seeker', disposables);
  const solMobileMuralTex = createSolanaFullArtMuralTexture('solana_mobile', disposables);
  const cgFasciaTex = createFasciaSignTexture('coingecko', disposables);
  const solFasciaTex = createFasciaSignTexture('solana', disposables);
  const archSignTex = createFasciaSignTexture('arch', disposables);
  const cgBladeTex = createVerticalBladeSignTexture('coingecko', disposables);
  const solBladeTex = createVerticalBladeSignTexture('solana', disposables);
  const cgMatTex = createWelcomeMatTexture('coingecko', disposables);
  const solMatTex = createWelcomeMatTexture('solana', disposables);

  // Live-updating 4:1 (1024x256) rooftop billboard textures matching SHOP_BILLBOARD_MESH_SPEC
  let cgBillboardCanvas: HTMLCanvasElement | null = null;
  let cgBillboardCtx: CanvasRenderingContext2D | null = null;
  let cgBillboardTex: THREE.Texture;
  let solBillboardCanvas: HTMLCanvasElement | null = null;
  let solBillboardCtx: CanvasRenderingContext2D | null = null;
  let solBillboardTex: THREE.Texture;

  if (typeof document !== 'undefined') {
    cgBillboardCanvas = document.createElement('canvas');
    cgBillboardCanvas.width = 1024;
    cgBillboardCanvas.height = 256;
    cgBillboardCtx = cgBillboardCanvas.getContext('2d');
    if (cgBillboardCtx) {
      paintCoinGeckoBillboardCanvas(cgBillboardCtx, 1024, 256, [
        { symbol: 'SOL', priceUsd: 168.4, change24h: 3.42 },
        { symbol: 'USDC', priceUsd: 1.0, change24h: 0.01 },
        { symbol: 'JUP', priceUsd: 0.88, change24h: 2.15 },
        { symbol: 'BONK', priceUsd: 0.000024, change24h: 4.18 },
      ]);
    }
    cgBillboardTex = track(new THREE.CanvasTexture(cgBillboardCanvas));
    cgBillboardTex.colorSpace = THREE.SRGBColorSpace;
    cgBillboardTex.anisotropy = 4;

    solBillboardCanvas = document.createElement('canvas');
    solBillboardCanvas.width = 1024;
    solBillboardCanvas.height = 256;
    solBillboardCtx = solBillboardCanvas.getContext('2d');
    if (solBillboardCtx) {
      paintSolanaBillboardCanvas(solBillboardCtx, 1024, 256, {
        symbol: 'SOL',
        priceUsd: 168.4,
        change24h: 3.42,
      });
    }
    solBillboardTex = track(new THREE.CanvasTexture(solBillboardCanvas));
    solBillboardTex.colorSpace = THREE.SRGBColorSpace;
    solBillboardTex.anisotropy = 4;
  } else {
    cgBillboardTex = makeFallbackTexture(12, 47, 25, disposables);
    solBillboardTex = makeFallbackTexture(37, 14, 98, disposables);
  }

  // Shared architectural materials
  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1b2230',
      roughness: 0.36,
      metalness: 0.62,
    }),
  );
  const brushedSilverMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d4dbe6',
      roughness: 0.24,
      metalness: 0.84,
    }),
  );
  const limestoneMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e8e2d6',
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const cgAccentNeonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#b4ec10',
      emissive: new THREE.Color('#9be818'),
      emissiveIntensity: 1.25,
      roughness: 0.25,
    }),
  );
  const solAccentNeonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#43f0ff',
      emissive: new THREE.Color('#43f0ff'),
      emissiveIntensity: 1.3,
      roughness: 0.25,
    }),
  );
  const solVioletNeonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#a855f7',
      emissive: new THREE.Color('#9945ff'),
      emissiveIntensity: 1.25,
      roughness: 0.28,
    }),
  );
  const warmBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fff4c8',
      emissive: new THREE.Color('#ffd470'),
      emissiveIntensity: 1.45,
      roughness: 0.2,
    }),
  );

  const cgFasciaMat = track(
    new THREE.MeshStandardMaterial({
      map: cgFasciaTex,
      emissiveMap: cgFasciaTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.05,
    }),
  );
  const solFasciaMat = track(
    new THREE.MeshStandardMaterial({
      map: solFasciaTex,
      emissiveMap: solFasciaTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.94,
      roughness: 0.28,
      metalness: 0.06,
    }),
  );
  const archSignMat = track(
    new THREE.MeshStandardMaterial({
      map: archSignTex,
      emissiveMap: archSignTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.0,
      roughness: 0.26,
      metalness: 0.05,
    }),
  );
  const cgBladeMat = track(
    new THREE.MeshStandardMaterial({
      map: cgBladeTex,
      emissiveMap: cgBladeTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.95,
      roughness: 0.28,
    }),
  );
  const solBladeMat = track(
    new THREE.MeshStandardMaterial({
      map: solBladeTex,
      emissiveMap: solBladeTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.0,
      roughness: 0.28,
    }),
  );
  const makeMuralMat = (tex: THREE.Texture, emissiveIntensity: number) =>
    track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity,
        roughness: 0.46,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
  const cgPartnerMuralMat = makeMuralMat(cgPartnerMuralTex, 0.28);
  const cgTrackCashMuralMat = makeMuralMat(cgTrackCashMuralTex, 0.28);
  const solMainMuralMat = makeMuralMat(solMainMuralTex, 0.32);
  const solSeekerMuralMat = makeMuralMat(solSeekerMuralTex, 0.32);
  const solMobileMuralMat = makeMuralMat(solMobileMuralTex, 0.32);
  const cgMatOverlayMat = track(
    new THREE.MeshBasicMaterial({
      map: cgMatTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const solMatOverlayMat = track(
    new THREE.MeshBasicMaterial({
      map: solMatTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  // Static geometry batcher: merges static meshes by shared material into 1 draw call per material
  interface StaticBatchBucket {
    mat: THREE.Material;
    geos: THREE.BufferGeometry[];
  }
  const createStaticBatcher = () => {
    const buckets = new Map<THREE.Material, StaticBatchBucket>();
    const tmpGeosToDispose: THREE.BufferGeometry[] = [];

    const add = (
      sourceGeo: THREE.BufferGeometry,
      mat: THREE.Material,
      matrix?: THREE.Matrix4,
    ) => {
      const g = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
      // Normalize attributes so indexed & extruded geometries merge cleanly
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          g.deleteAttribute(attrName);
        }
      }
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }
      if (!g.attributes.uv) {
        const count = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      if (matrix) {
        g.applyMatrix4(matrix);
      }
      let bucket = buckets.get(mat);
      if (!bucket) {
        bucket = { mat, geos: [] };
        buckets.set(mat, bucket);
      }
      bucket.geos.push(g);
    };

    const trackTempGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      tmpGeosToDispose.push(g);
      return g;
    };

    const flush = (targetParent: THREE.Group, namePrefix: string) => {
      let idx = 0;
      for (const { mat, geos } of buckets.values()) {
        if (geos.length === 0) continue;
        const merged = mergeGeometries(geos, false);
        for (let i = 0; i < geos.length; i++) {
          geos[i].dispose();
        }
        if (merged) {
          merged.computeBoundingBox();
          merged.computeBoundingSphere();
          track(merged);
          const mesh = new THREE.Mesh(merged, mat);
          mesh.name = `${namePrefix}_${idx++}`;
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          mesh.frustumCulled = true;
          targetParent.add(mesh);
        }
      }
      buckets.clear();
      for (let i = 0; i < tmpGeosToDispose.length; i++) {
        tmpGeosToDispose[i].dispose();
      }
      tmpGeosToDispose.length = 0;
    };

    return { add, trackTempGeo, flush };
  };

  const composeMatrix = (
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ): THREE.Matrix4 => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    return m;
  };

  const addFramedWallPanelToBatch = (
    batch: ReturnType<typeof createStaticBatcher>,
    width: number,
    height: number,
    faceMat: THREE.Material,
    pos: [number, number, number],
    rotY: number,
  ) => {
    const holderM = composeMatrix(pos[0], pos[1], pos[2], 0, rotY, 0);
    const frameGeo = batch.trackTempGeo(new THREE.BoxGeometry(width + 0.22, height + 0.22, 0.09));
    batch.add(frameGeo, darkSteelMat, holderM.clone().multiply(composeMatrix(0, 0, -0.02)));

    const faceGeo = batch.trackTempGeo(new THREE.PlaneGeometry(width, height));
    batch.add(faceGeo, faceMat, holderM.clone().multiply(composeMatrix(0, 0, 0.032)));
  };

  const addVerticalBladeSignToBatch = (
    batch: ReturnType<typeof createStaticBatcher>,
    mat: THREE.Material,
    pos: [number, number, number],
    rotY: number,
  ) => {
    const holderM = composeMatrix(pos[0], pos[1], pos[2], 0, rotY, 0);
    const boxGeo = batch.trackTempGeo(new THREE.BoxGeometry(1.18, 3.45, 0.22));
    batch.add(boxGeo, darkSteelMat, holderM);

    const faceGeo = batch.trackTempGeo(new THREE.PlaneGeometry(1.06, 3.3));
    batch.add(faceGeo, mat, holderM.clone().multiply(composeMatrix(0, 0, 0.118)));
    batch.add(faceGeo, mat, holderM.clone().multiply(composeMatrix(0, 0, -0.118, 0, Math.PI, 0)));

    const armGeo = batch.trackTempGeo(new THREE.BoxGeometry(0.45, 0.1, 0.1));
    for (const sy of [-1.25, 1.25]) {
      batch.add(armGeo, darkSteelMat, holderM.clone().multiply(composeMatrix(-0.75, sy, 0)));
    }
  };

  // =========================================================================
  // LOT N-01: COINGECKO RWA PAVILION — REAL `glass_corner_3story` GLB
  // =========================================================================
  const coingeckoGroup = new THREE.Group();
  coingeckoGroup.name = 'flagship_coingecko_rwa_pavilion';
  coingeckoGroup.position.set(
    FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldX,
    0,
    FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.worldZ,
  );
  coingeckoGroup.rotation.y = FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.facingYaw;
  rootGroup.add(coingeckoGroup);

  const cgWall = SHOP_BUILDING_FORMS[FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.buildingFormId].wallColliderLocal;

  if (options?.mountPermanentShopGlbOnGroup) {
    options.mountPermanentShopGlbOnGroup(
      FLAGSHIP_PAVILIONS_LAYOUT.coingeckoLot.buildingFormId,
      coingeckoGroup,
      (bbMat) => {
        bbMat.map = cgBillboardTex;
        bbMat.emissiveMap = cgBillboardTex;
        bbMat.color.set('#ffffff');
        bbMat.emissive.set('#ffffff');
        bbMat.needsUpdate = true;
      },
    );
  }

  const cgDecoBatch = createStaticBatcher();
  // Front concrete spandrel brand sign mounted cleanly ABOVE the built-in dark entrance box (y = 4.36..5.19)
  addFramedWallPanelToBatch(cgDecoBatch, 9.0, 0.8, cgFasciaMat, [0, 5.64, 7.06], 0);
  // North-facing TOP-FLOOR Track CASH CoinGecko banner (y = 11.38..14.92m)
  addFramedWallPanelToBatch(cgDecoBatch, 12.6, 3.55, cgTrackCashMuralMat, [-7.12, 13.15, -0.05], -Math.PI * 0.5);
  // South-facing TOP-FLOOR CoinGecko Partner Platform banner (y = 11.38..14.92m)
  addFramedWallPanelToBatch(cgDecoBatch, 13.2, 3.55, cgPartnerMuralMat, [cgWall.halfX + 0.07, 13.15, 0], Math.PI * 0.5);
  // East courtyard TOP-FLOOR Track CASH CoinGecko banner (shifted +1.0m to clear fire escape)
  addFramedWallPanelToBatch(cgDecoBatch, 11.6, 3.55, cgTrackCashMuralMat, [1.0, 13.15, -(cgWall.halfZ + 0.07)], Math.PI);
  // Tokyo-style projecting vertical neon blade sign on South-West corner
  addVerticalBladeSignToBatch(cgDecoBatch, cgBladeMat, [cgWall.halfX + 0.72, 8.15, cgWall.halfZ - 0.55], 0);
  cgDecoBatch.flush(coingeckoGroup, 'cg_signage_baked');

  // Front paving welcome mat
  const cgWelcomeMat = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 2.0)), cgMatOverlayMat);
  cgWelcomeMat.name = 'cg_welcome_mat';
  cgWelcomeMat.rotation.x = -Math.PI * 0.5;
  cgWelcomeMat.position.set(0, 0.135, 8.55);
  cgWelcomeMat.matrixAutoUpdate = false;
  cgWelcomeMat.updateMatrix();
  coingeckoGroup.add(cgWelcomeMat);

  // =========================================================================
  // LOT N-02: SOLANA FLAGSHIP STORE — REAL `canopy_storefront_2story` GLB
  // =========================================================================
  const solanaGroup = new THREE.Group();
  solanaGroup.name = 'flagship_solana_store_pavilion';
  solanaGroup.position.set(
    FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldX,
    0,
    FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.worldZ,
  );
  solanaGroup.rotation.y = FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.facingYaw;
  rootGroup.add(solanaGroup);

  const solWall = SHOP_BUILDING_FORMS[FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.buildingFormId].wallColliderLocal;

  if (options?.mountPermanentShopGlbOnGroup) {
    options.mountPermanentShopGlbOnGroup(
      FLAGSHIP_PAVILIONS_LAYOUT.solanaLot.buildingFormId,
      solanaGroup,
      (bbMat) => {
        bbMat.map = solBillboardTex;
        bbMat.emissiveMap = solBillboardTex;
        bbMat.color.set('#ffffff');
        bbMat.emissive.set('#ffffff');
        bbMat.needsUpdate = true;
      },
    );
  }

  const solDecoBatch = createStaticBatcher();
  // Front upper parapet fascia sign (local +Z faces South Tram Promenade), seated strictly between window lintels & roof cornice
  addFramedWallPanelToBatch(
    solDecoBatch,
    SOLANA_FACADE_SIGNAGE_SPEC.frontFascia.widthM,
    SOLANA_FACADE_SIGNAGE_SPEC.frontFascia.heightM,
    solFasciaMat,
    [0, SOLANA_FACADE_SIGNAGE_SPEC.frontFascia.centerY, solWall.halfZ + SOLANA_FACADE_SIGNAGE_SPEC.frontFascia.wallOffsetM],
    0,
  );
  // West courtyard upper facade Solana geometric banner (local -X, above 2nd-floor belt trim & below roof cornice)
  addFramedWallPanelToBatch(
    solDecoBatch,
    SOLANA_FACADE_SIGNAGE_SPEC.westSolanaBanner.widthM,
    SOLANA_FACADE_SIGNAGE_SPEC.westSolanaBanner.heightM,
    solMainMuralMat,
    [-(solWall.halfX + SOLANA_FACADE_SIGNAGE_SPEC.westSolanaBanner.wallOffsetM), SOLANA_FACADE_SIGNAGE_SPEC.westSolanaBanner.centerY, 0],
    -Math.PI * 0.5,
  );
  // North-facing upper facade Solana Mobile banner (local -Z facing Lot N-06, above 2nd-floor belt trim & below roof cornice)
  addFramedWallPanelToBatch(
    solDecoBatch,
    SOLANA_FACADE_SIGNAGE_SPEC.northMobileBanner.widthM,
    SOLANA_FACADE_SIGNAGE_SPEC.northMobileBanner.heightM,
    solMobileMuralMat,
    [0, SOLANA_FACADE_SIGNAGE_SPEC.northMobileBanner.centerY, -(solWall.halfZ + SOLANA_FACADE_SIGNAGE_SPEC.northMobileBanner.wallOffsetM)],
    Math.PI,
  );
  // Central Avenue East upper facade Seeker Web3 Mobile banner (local +X, strictly above frosted glass canopy & tie-rod anchors)
  addFramedWallPanelToBatch(
    solDecoBatch,
    SOLANA_FACADE_SIGNAGE_SPEC.eastSeekerBanner.widthM,
    SOLANA_FACADE_SIGNAGE_SPEC.eastSeekerBanner.heightM,
    solSeekerMuralMat,
    [solWall.halfX + SOLANA_FACADE_SIGNAGE_SPEC.eastSeekerBanner.wallOffsetM, SOLANA_FACADE_SIGNAGE_SPEC.eastSeekerBanner.centerY, 0],
    Math.PI * 0.5,
  );
  // Tokyo-style projecting vertical neon blade sign on South-West corner facing South Promenade (clear of arch & mural)
  addVerticalBladeSignToBatch(solDecoBatch, solBladeMat, [-(solWall.halfX + 0.72), 8.7, solWall.halfZ - 0.4], Math.PI);
  solDecoBatch.flush(solanaGroup, 'sol_signage_baked');

  // Front paving welcome mat (centered in front of the double glass entrance doors X[-1.53..+1.53], clearing the front bench at X>=+2.50 and yellow tactile strip at Z>=+8.234)
  const solWelcomeMat = new THREE.Mesh(track(new THREE.PlaneGeometry(4.4, 1.56)), solMatOverlayMat);
  solWelcomeMat.name = 'sol_welcome_mat';
  solWelcomeMat.rotation.x = -Math.PI * 0.5;
  solWelcomeMat.position.set(0, 0.135, 7.42);
  solWelcomeMat.matrixAutoUpdate = false;
  solWelcomeMat.updateMatrix();
  solanaGroup.add(solWelcomeMat);

  // =========================================================================
  // LIVELY DISTRICT FESTIVAL PROMENADE, RECESSED COURTYARD ARCH & BAKED PROPS
  // =========================================================================
  const districtAtmosphereGroup = new THREE.Group();
  districtAtmosphereGroup.name = 'coingecko_solana_lively_promenade';
  rootGroup.add(districtAtmosphereGroup);

  // 1) Contemporary Architectural Courtyard Pavilion Portal recessed flush with the
  //    CoinGecko & Solana South facades (z = -63.55), keeping the entire outer South
  //    public sidewalk & lot apron 100% open and walkable!
  const archGroup = new THREE.Group();
  archGroup.name = 'coingecko_solana_gateway_arch';
  archGroup.position.set(
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldX,
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldY,
    FLAGSHIP_GATEWAY_ARCH_SPEC.worldZ,
  );
  districtAtmosphereGroup.add(archGroup);

  const archBatch = createStaticBatcher();
  const pierX = FLAGSHIP_GATEWAY_ARCH_SPEC.pierOffsetX;
  const pierLowerBaseGeo = archBatch.trackTempGeo(
    new THREE.BoxGeometry(
      FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfX * 2,
      0.24,
      FLAGSHIP_GATEWAY_ARCH_SPEC.plinthHalfZ * 2,
    ),
  );
  const pierUpperBaseGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.66, 0.44, 0.68));
  const pierCollarGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.7, 0.06, 0.72));
  const pierSubColGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.14, 4.65, 0.14));
  const pierRungGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.12, 0.06, 0.48));
  const pierLightBladeGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.055, 4.25, 0.075));
  const pierCapGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(0.44, 0.14, 0.62));

  for (const sx of [-pierX, pierX]) {
    archBatch.add(pierLowerBaseGeo, limestoneMat, composeMatrix(sx, 0.12, 0));
    archBatch.add(pierUpperBaseGeo, limestoneMat, composeMatrix(sx, 0.46, 0));
    archBatch.add(pierCollarGeo, brushedSilverMat, composeMatrix(sx, 0.7, 0));

    for (const sz of [-0.2, 0.2]) {
      archBatch.add(pierSubColGeo, darkSteelMat, composeMatrix(sx, 3.02, sz));
    }
    for (const ry of [1.4, 2.2, 3.0, 3.8, 4.6]) {
      archBatch.add(pierRungGeo, brushedSilverMat, composeMatrix(sx, ry, 0));
    }
    archBatch.add(
      pierLightBladeGeo,
      sx < 0 ? cgAccentNeonMat : solAccentNeonMat,
      composeMatrix(sx, 2.95, 0),
    );
    archBatch.add(pierCapGeo, darkSteelMat, composeMatrix(sx, 5.36, 0));
  }

  // Twin sweeping elliptical tubular steel arch ribs + brushed-silver purlin cross-braces
  const archRibPts: THREE.Vector3[] = [];
  const ribSteps = 24;
  for (let i = 0; i <= ribSteps; i++) {
    const t = i / ribSteps;
    const angle = Math.PI * (1 - t);
    const rx = Math.cos(angle) * pierX;
    const ry = 5.35 + Math.sin(angle) * 1.32;
    archRibPts.push(new THREE.Vector3(rx, ry, 0));
  }
  const archCurve = new THREE.CatmullRomCurve3(archRibPts);
  const archRibGeo = archBatch.trackTempGeo(new THREE.TubeGeometry(archCurve, 28, 0.08, 10, false));
  for (const sz of [-0.2, 0.2]) {
    archBatch.add(archRibGeo, darkSteelMat, composeMatrix(0, 0, sz));
  }
  const archPurlinGeo = archBatch.trackTempGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8));
  archPurlinGeo.rotateX(Math.PI * 0.5);
  for (const frac of [0.14, 0.28, 0.42, 0.5, 0.58, 0.72, 0.86]) {
    const pt = archCurve.getPoint(frac);
    archBatch.add(archPurlinGeo, brushedSilverMat, composeMatrix(pt.x, pt.y, 0));
  }

  // Beveled rounded-corner floating architectural fascia lightbox suspended cleanly beneath the curved ribs
  const makeRoundedRectShape = (w: number, h: number, r: number): THREE.Shape => {
    const s = new THREE.Shape();
    const hw = w * 0.5;
    const hh = h * 0.5;
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return s;
  };
  const lightboxGeo = archBatch.trackTempGeo(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(6.02, 0.94, 0.22), {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 10,
    }),
  );
  lightboxGeo.translate(0, 0, -0.12);
  archBatch.add(lightboxGeo, darkSteelMat, composeMatrix(0, 5.18, 0));

  const trimRailGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(5.68, 0.042, 0.34));
  archBatch.add(trimRailGeo, brushedSilverMat, composeMatrix(0, 5.68, 0));
  archBatch.add(trimRailGeo, brushedSilverMat, composeMatrix(0, 4.68, 0));

  const soffitStripGeo = archBatch.trackTempGeo(new THREE.BoxGeometry(5.0, 0.032, 0.12));
  archBatch.add(soffitStripGeo, warmBulbMat, composeMatrix(0, 4.65, 0));

  for (const hx of [-2.05, -0.75, 0.75, 2.05]) {
    const frac = (hx + pierX) / (pierX * 2);
    const ribTopY = archCurve.getPoint(frac).y;
    const hangerH = Math.max(0.2, ribTopY - 5.65);
    const hangerGeo = archBatch.trackTempGeo(new THREE.CylinderGeometry(0.024, 0.024, hangerH, 8));
    archBatch.add(hangerGeo, brushedSilverMat, composeMatrix(hx, 5.65 + hangerH * 0.5, 0));
  }

  const archFaceGeo = archBatch.trackTempGeo(new THREE.PlaneGeometry(5.68, 0.76));
  archBatch.add(archFaceGeo, archSignMat, composeMatrix(0, 5.18, 0.168));
  archBatch.add(archFaceGeo, archSignMat, composeMatrix(0, 5.18, -0.168, 0, Math.PI, 0));

  archBatch.flush(archGroup, 'gateway_arch_baked');

  // 2) Overhead Warm-Gold Bistro Festoon String Lights (baked cables + baked bulbs + 1 InstancedMesh for pennants!)
  const promenadeStaticBatch = createStaticBatcher();
  const bulbGeo = promenadeStaticBatch.trackTempGeo(new THREE.SphereGeometry(0.085, 8, 6));
  const pennantPaletteHex = ['#b4ec10', '#43f0ff', '#a855f7', '#ffd470'];
  const animatedPennantSpecs: Array<{ x: number; y: number; z: number; phase: number; colorHex: string }> = [];

  const addFestoonStrand = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    sag: number,
    bulbsCount: number,
    withPennants: boolean,
  ) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cableGeo = promenadeStaticBatch.trackTempGeo(new THREE.TubeGeometry(curve, 14, 0.022, 5, false));
    promenadeStaticBatch.add(cableGeo, darkSteelMat, _batchUnitMat4);

    for (let b = 1; b < bulbsCount; b++) {
      const t = b / bulbsCount;
      const pos = curve.getPoint(t);
      promenadeStaticBatch.add(bulbGeo, warmBulbMat, composeMatrix(pos.x, pos.y - 0.09, pos.z));

      if (withPennants && b % 2 === 1) {
        animatedPennantSpecs.push({
          x: pos.x,
          y: pos.y - 0.24,
          z: pos.z,
          phase: b * 0.9 + z1 * 0.3,
          colorHex: pennantPaletteHex[b % pennantPaletteHex.length],
        });
      }
    }
  };

  // 4 criss-crossing courtyard festoon strands strictly behind the recessed Gateway Arch (z <= -66.5)
  addFestoonStrand(-33.1, 5.2, -66.6, -26.8, 5.2, -68.6, 0.48, 8, true);
  addFestoonStrand(-33.1, 5.2, -69.6, -26.8, 5.2, -67.8, 0.48, 8, true);
  addFestoonStrand(-33.1, 5.2, -71.4, -26.8, 5.2, -73.4, 0.48, 8, true);
  addFestoonStrand(-33.1, 5.2, -75.4, -26.8, 5.2, -73.6, 0.48, 8, true);

  // Front south promenade string lights: CoinGecko South facade + Solana South canopy outer soffit (zero wall/tree clipping)
  addFestoonStrand(-46.5, 4.35, -63.48, -33.3, 4.55, -63.48, 0.5, 10, true);
  addFestoonStrand(-26.1, 5.12, -61.3, -12.1, 5.12, -61.3, 0.36, 10, true);

  // Single InstancedMesh for all overhead festival pennants (1 draw call instead of 24!)
  let pennantInstancedMesh: THREE.InstancedMesh | null = null;
  let pennantInstancedMat: THREE.MeshStandardMaterial | null = null;
  if (animatedPennantSpecs.length > 0) {
    const pennantGeo = track(new THREE.ConeGeometry(0.16, 0.34, 3));
    pennantInstancedMat = track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.55,
        roughness: 0.3,
      }),
    );
    pennantInstancedMesh = new THREE.InstancedMesh(
      pennantGeo,
      pennantInstancedMat,
      animatedPennantSpecs.length,
    );
    pennantInstancedMesh.name = 'flagship_festoon_pennants_instanced';
    const tmpCol = new THREE.Color();
    for (let i = 0; i < animatedPennantSpecs.length; i++) {
      const p = animatedPennantSpecs[i];
      _pennantAnimDummy.position.set(p.x, p.y, p.z);
      _pennantAnimDummy.rotation.set(Math.PI, 0, 0);
      _pennantAnimDummy.scale.set(1, 1, 1);
      _pennantAnimDummy.updateMatrix();
      pennantInstancedMesh.setMatrixAt(i, _pennantAnimDummy.matrix);
      tmpCol.set(p.colorHex);
      pennantInstancedMesh.setColorAt(i, tmpCol);
    }
    pennantInstancedMesh.instanceMatrix.needsUpdate = true;
    if (pennantInstancedMesh.instanceColor) pennantInstancedMesh.instanceColor.needsUpdate = true;
    pennantInstancedMesh.computeBoundingSphere();
    districtAtmosphereGroup.add(pennantInstancedMesh);
  }

  // 3) 8 Tall Architectural Boulevard Flags (static bases/poles/finials/rings baked into promenade batch;
  //    top crossbars instanced into 1 draw call; fluttering banners stay crisp & readable!)
  const poleGeo = promenadeStaticBatch.trackTempGeo(new THREE.CylinderGeometry(0.032, 0.056, 5.4, 12));
  const poleFinialGeo = promenadeStaticBatch.trackTempGeo(new THREE.SphereGeometry(0.072, 12, 10));
  const poleRingGeo = promenadeStaticBatch.trackTempGeo(new THREE.TorusGeometry(0.052, 0.013, 8, 16));
  const flagBaseLowerGeo = promenadeStaticBatch.trackTempGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 16));
  const flagBaseUpperGeo = promenadeStaticBatch.trackTempGeo(new THREE.CylinderGeometry(0.2, 0.28, 0.14, 16));

  const poleTopArmGeo = track(new THREE.BoxGeometry(1.12, 0.044, 0.044));
  poleTopArmGeo.translate(0.56, 1.54, 0);
  // Hoist-edge-anchored flag banner (local x = 0 hugs the flagpole so it never detaches while fluttering!)
  const flagBannerGeo = track(new THREE.PlaneGeometry(1.06, 3.05, 6, 1));
  flagBannerGeo.translate(0.568, 0, 0);

  const flagConfigs: Array<{
    x: number;
    z: number;
    rotY: number;
    title: string;
    subtitle: string;
    theme: 'coingecko' | 'solana';
  }> = [
    // CoinGecko — 4 audited corners clearing built-in NW kiosk, bollards & doors
    { x: -49.2, z: -77.3, rotY: Math.PI * 0.5, title: 'COINGECKO', subtitle: 'DATA HUB', theme: 'coingecko' },
    { x: -48.65, z: -61.35, rotY: Math.PI * 0.5, title: 'LIVE RATES', subtitle: 'RWA & SOL', theme: 'coingecko' },
    { x: -34.02, z: -61.55, rotY: 0, title: 'PARTNER', subtitle: 'PLATFORM', theme: 'coingecko' },
    { x: -31.35, z: -78.65, rotY: Math.PI, title: 'XSTOCKS', subtitle: 'GOLD · USDY', theme: 'coingecko' },
    // Solana — 4 audited corners cleanly off the South/East glass canopy (-10.83, -61.16) & yellow tactile paving lines
    { x: -10.66, z: -79.62, rotY: -Math.PI * 0.5, title: 'SOLANA', subtitle: 'MOBILE', theme: 'solana' },
    { x: -10.45, z: -60.82, rotY: -Math.PI * 0.5, title: 'SEEKER', subtitle: 'WEB3 PHONE', theme: 'solana' },
    { x: -25.5, z: -60.72, rotY: 0, title: 'SOLANA PAY', subtitle: 'CHECKOUT', theme: 'solana' },
    { x: -28.45, z: -79.62, rotY: Math.PI, title: 'FLAGSHIP', subtitle: 'STORE', theme: 'solana' },
  ];

  const animatedFlags: Array<{
    banner: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    baseRotY: number;
    phase: number;
  }> = [];

  const flagTopArmsInstanced = new THREE.InstancedMesh(
    poleTopArmGeo,
    brushedSilverMat,
    flagConfigs.length,
  );
  flagTopArmsInstanced.name = 'flagship_flag_top_arms_instanced';

  flagConfigs.forEach((fc, idx) => {
    const baseY = 0.11;
    const holderM = composeMatrix(fc.x, baseY, fc.z, 0, fc.rotY, 0);

    // Bake all static flagpole hardware into the shared promenade metal meshes
    promenadeStaticBatch.add(flagBaseLowerGeo, darkSteelMat, holderM.clone().multiply(composeMatrix(0, 0.06, 0)));
    promenadeStaticBatch.add(flagBaseUpperGeo, brushedSilverMat, holderM.clone().multiply(composeMatrix(0, 0.18, 0)));
    promenadeStaticBatch.add(poleGeo, darkSteelMat, holderM.clone().multiply(composeMatrix(0, 2.74, 0)));
    promenadeStaticBatch.add(poleFinialGeo, brushedSilverMat, holderM.clone().multiply(composeMatrix(0, 5.48, 0)));
    for (const ry of [2.32, 3.74, 5.14]) {
      promenadeStaticBatch.add(
        poleRingGeo,
        brushedSilverMat,
        holderM.clone().multiply(composeMatrix(0, ry, 0, Math.PI * 0.5, 0, 0)),
      );
    }

    const tex = createFeatherFlagTexture(fc.title, fc.subtitle, fc.theme, disposables);
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.48,
        roughness: 0.52,
        side: THREE.DoubleSide,
      }),
    );

    const pivotY = baseY + 3.74;
    const banner = new THREE.Mesh(flagBannerGeo, mat);
    banner.name = `flagship_street_flag_banner_${idx}`;
    banner.position.set(fc.x, pivotY, fc.z);
    banner.rotation.y = fc.rotY;
    districtAtmosphereGroup.add(banner);

    _flagArmAnimDummy.position.set(fc.x, pivotY, fc.z);
    _flagArmAnimDummy.rotation.set(0, fc.rotY, 0);
    _flagArmAnimDummy.scale.set(1, 1, 1);
    _flagArmAnimDummy.updateMatrix();
    flagTopArmsInstanced.setMatrixAt(idx, _flagArmAnimDummy.matrix);

    animatedFlags.push({
      banner,
      x: fc.x,
      y: pivotY,
      z: fc.z,
      baseRotY: fc.rotY,
      phase: idx * 0.85,
    });
  });

  flagTopArmsInstanced.instanceMatrix.needsUpdate = true;
  flagTopArmsInstanced.computeBoundingSphere();
  districtAtmosphereGroup.add(flagTopArmsInstanced);

  // Flush baked festoon cables, bulbs, and all 8 static flagpole assemblies (only 3 draw calls total!)
  promenadeStaticBatch.flush(districtAtmosphereGroup, 'promenade_hardware_baked');

  // 4) Solana-Matched Architectural Concrete Tree Planters & Sculpted Lush Green Trees
  //    All 8 audited planters + trunks + branches + multi-tone sculpted green foliage +
  //    natural grass/shrub understory baked into 7 draw calls total!
  const landscapingGroup = new THREE.Group();
  landscapingGroup.name = 'flagship_botanical_landscaping';
  districtAtmosphereGroup.add(landscapingGroup);

  const concreteRevealMat = track(
    new THREE.MeshStandardMaterial({
      color: '#7c766d',
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const urbanConcreteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbc2b3',
      roughness: 0.84,
      metalness: 0.03,
    }),
  );
  const urbanConcreteRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d8d0c2',
      roughness: 0.78,
      metalness: 0.03,
    }),
  );
  const planterSoilMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5c4b3b',
      roughness: 0.95,
      metalness: 0.02,
    }),
  );
  const treeBarkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#553a26',
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const foliageDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2f5d20',
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const foliageMidMat = track(
    new THREE.MeshStandardMaterial({
      color: '#488128',
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const foliageBrightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#639b33',
      roughness: 0.74,
      metalness: 0.02,
    }),
  );

  const landscapingBatch = createStaticBatcher();

  // Helper to organically sculpt a faceted foliage puff (natural irregular leaf silhouette like Solana's GLB trees)
  const makeSculptedFoliageGeo = (radius: number, seed: number): THREE.BufferGeometry => {
    const g = new THREE.IcosahedronGeometry(radius, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n =
        Math.sin(vx * 4.7 + seed * 1.9) * 0.09 +
        Math.cos(vy * 5.3 - seed * 2.3) * 0.08 +
        Math.sin(vz * 4.1 + seed * 3.1) * 0.08;
      const radialScale = 1 + n;
      // Slightly fuller horizontally like sculpted street-tree crowns
      pos.setXYZ(i, vx * radialScale * 1.08, vy * radialScale * 0.88, vz * radialScale * 1.06);
    }
    g.computeVertexNormals();
    return landscapingBatch.trackTempGeo(g);
  };

  // Pre-build reusable organic foliage puffs & tufted grass blades
  const canopyCoreGeo = makeSculptedFoliageGeo(0.76, 1.1);
  const canopyLobeA = makeSculptedFoliageGeo(0.62, 2.7);
  const canopyLobeB = makeSculptedFoliageGeo(0.54, 4.3);
  const canopyTopGeo = makeSculptedFoliageGeo(0.46, 6.2);
  const understoryBushGeo = makeSculptedFoliageGeo(0.28, 8.4);

  // Tapered upright grass/agave leaf blade matching Solana's Shrubs_Grass3D understory
  const grassBladeGeo = landscapingBatch.trackTempGeo(new THREE.ConeGeometry(0.058, 0.56, 4));
  grassBladeGeo.translate(0, 0.28, 0);

  // Helper to add a cylinder segment between two 3D points (organic branching limbs!)
  const addBranchSegment = (
    rootM: THREE.Matrix4,
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    rBottom: number,
    rTop: number,
    radialSegments = 7,
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    if (len < 1e-4) return;
    const cyl = landscapingBatch.trackTempGeo(
      new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments),
    );
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    const segM = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    landscapingBatch.add(cyl, treeBarkMat, rootM.clone().multiply(segM));
  };

  FLAGSHIP_TREE_PLANTER_PLACEMENTS.forEach((spec, idx) => {
    const baseY = FLAGSHIP_PAVILIONS_LAYOUT.surfaceY;
    const w = spec.halfWidthM * 2;
    const d = spec.halfDepthM * 2;
    const planterH = 0.88;
    const wallT = 0.11;
    const planterM = composeMatrix(spec.x, baseY, spec.z);

    // 1) Tall Solana-style architectural warm-concrete planter box with recessed shadow toe-kick,
    //    beveled coping rim, and recessed interior soil bed (h = 0.88m, top at y = 0.97m)
    const toeGeo = landscapingBatch.trackTempGeo(new THREE.BoxGeometry(w - 0.1, 0.08, d - 0.1));
    landscapingBatch.add(toeGeo, concreteRevealMat, planterM.clone().multiply(composeMatrix(0, 0.04, 0)));

    const bodyGeo = landscapingBatch.trackTempGeo(new THREE.BoxGeometry(w - 0.04, 0.72, d - 0.04));
    landscapingBatch.add(bodyGeo, urbanConcreteMat, planterM.clone().multiply(composeMatrix(0, 0.44, 0)));

    // 4-sided raised architectural coping rim framing the recessed soil cleanly (no z-fighting!)
    const rimFrontBackGeo = landscapingBatch.trackTempGeo(new THREE.BoxGeometry(w + 0.02, 0.1, wallT));
    const rimLeftRightGeo = landscapingBatch.trackTempGeo(
      new THREE.BoxGeometry(wallT, 0.1, Math.max(0.2, d - wallT * 2 + 0.02)),
    );
    const rimY = planterH - 0.05;
    landscapingBatch.add(
      rimFrontBackGeo,
      urbanConcreteRimMat,
      planterM.clone().multiply(composeMatrix(0, rimY, d * 0.5 - wallT * 0.5 + 0.01)),
    );
    landscapingBatch.add(
      rimFrontBackGeo,
      urbanConcreteRimMat,
      planterM.clone().multiply(composeMatrix(0, rimY, -(d * 0.5 - wallT * 0.5 + 0.01))),
    );
    landscapingBatch.add(
      rimLeftRightGeo,
      urbanConcreteRimMat,
      planterM.clone().multiply(composeMatrix(w * 0.5 - wallT * 0.5 + 0.01, rimY, 0)),
    );
    landscapingBatch.add(
      rimLeftRightGeo,
      urbanConcreteRimMat,
      planterM.clone().multiply(composeMatrix(-(w * 0.5 - wallT * 0.5 + 0.01), rimY, 0)),
    );

    const soilGeo = landscapingBatch.trackTempGeo(
      new THREE.BoxGeometry(w - wallT * 2, 0.06, d - wallT * 2),
    );
    landscapingBatch.add(soilGeo, planterSoilMat, planterM.clone().multiply(composeMatrix(0, planterH - 0.09, 0)));

    // 2) Sculpted organic green tree + natural understory tuft matching Solana's built-in planters
    const soilTopY = planterH - 0.06;
    const treeRootM = composeMatrix(
      spec.x,
      baseY + soilTopY,
      spec.z,
      0,
      spec.rotY,
      0,
      spec.scale,
      spec.scale,
      spec.scale,
    );

    // Subtle organic bend in main trunk + 4 natural diverging upper branches
    const leanX = ((idx % 3) - 1) * 0.06;
    const leanZ = (((idx + 1) % 3) - 1) * 0.05;
    const pBase = new THREE.Vector3(0, -0.04, 0);
    const pMid = new THREE.Vector3(leanX * 0.5, 0.85, leanZ * 0.5);
    const pFork = new THREE.Vector3(leanX, 1.65, leanZ);
    addBranchSegment(treeRootM, pBase, pMid, 0.165, 0.125, 8);
    addBranchSegment(treeRootM, pMid, pFork, 0.125, 0.098, 7);

    const branchTips: Array<{ tip: THREE.Vector3; lobeMat: THREE.Material; lobeGeo: THREE.BufferGeometry; lobeScale: number }> = [
      { tip: new THREE.Vector3(-0.46, 2.48, 0.34), lobeMat: foliageMidMat, lobeGeo: canopyLobeA, lobeScale: 1.02 },
      { tip: new THREE.Vector3(0.5, 2.54, 0.22), lobeMat: foliageMidMat, lobeGeo: canopyLobeB, lobeScale: 1.06 },
      { tip: new THREE.Vector3(0.14, 2.44, -0.48), lobeMat: foliageDarkMat, lobeGeo: canopyLobeA, lobeScale: 0.98 },
      { tip: new THREE.Vector3(-0.26, 2.86, -0.18), lobeMat: foliageBrightMat, lobeGeo: canopyTopGeo, lobeScale: 1.1 },
    ];

    for (let bIdx = 0; bIdx < branchTips.length; bIdx++) {
      const bt = branchTips[bIdx];
      addBranchSegment(treeRootM, pFork, bt.tip, 0.068, 0.032, 6);
      // Leaf lobe crowning each branch tip
      const lobeM = composeMatrix(
        bt.tip.x * 1.12,
        bt.tip.y + 0.18,
        bt.tip.z * 1.12,
        0.14 * (bIdx % 2 === 0 ? 1 : -1),
        bIdx * 1.35 + idx * 0.7,
        0.1 * (bIdx % 3 - 1),
        bt.lobeScale,
        bt.lobeScale,
        bt.lobeScale,
      );
      landscapingBatch.add(bt.lobeGeo, bt.lobeMat, treeRootM.clone().multiply(lobeM));
    }

    // Deep shaded inner core + lush sunlit upper crown puffs
    landscapingBatch.add(
      canopyCoreGeo,
      foliageDarkMat,
      treeRootM.clone().multiply(composeMatrix(leanX * 0.4, 2.52, leanZ * 0.4, 0, idx * 1.1, 0, 1.06, 0.96, 1.06)),
    );
    landscapingBatch.add(
      canopyLobeA,
      foliageBrightMat,
      treeRootM.clone().multiply(composeMatrix(0.18, 3.12, 0.12, 0.1, idx * 0.8 + 0.6, -0.08, 1.02, 0.92, 1.02)),
    );
    landscapingBatch.add(
      canopyTopGeo,
      foliageBrightMat,
      treeRootM.clone().multiply(composeMatrix(-0.28, 3.05, 0.28, -0.08, idx * 1.4, 0.1, 0.92, 0.88, 0.92)),
    );
    landscapingBatch.add(
      canopyLobeB,
      foliageMidMat,
      treeRootM.clone().multiply(composeMatrix(-0.34, 2.38, -0.34, 0.08, idx * 1.7, -0.1, 0.95, 0.86, 0.95)),
    );

    // 3) Natural lush understory shrub cushions & spiky grass tufts springing from soil around trunk
    const bushOffsets: readonly [number, number, number, THREE.Material][] = [
      [-0.24, 0.16, 0.22, foliageDarkMat],
      [0.26, 0.18, -0.18, foliageMidMat],
      [-0.18, 0.15, -0.26, foliageMidMat],
      [0.22, 0.14, 0.25, foliageDarkMat],
    ];
    bushOffsets.forEach(([bx, by, bz, bMat], bIdx) => {
      const bs = 0.85 + ((idx * 5 + bIdx * 3) % 4) * 0.08;
      landscapingBatch.add(
        understoryBushGeo,
        bMat,
        planterM.clone().multiply(
          composeMatrix(bx, soilTopY + by, bz, 0.1, idx * 1.1 + bIdx * 1.5, 0, bs * 1.1, bs * 0.85, bs),
        ),
      );
    });

    // 10 radiating upright ornamental grass blades matching Solana's planter base foliage
    const bladeCount = 10;
    for (let k = 0; k < bladeCount; k++) {
      const ang = (k / bladeCount) * Math.PI * 2 + idx * 0.45;
      const dist = 0.16 + (k % 3) * 0.11;
      const tilt = 0.22 + (k % 4) * 0.12;
      const hScale = 0.78 + ((idx * 7 + k * 5) % 5) * 0.11;
      const bladeMat = k % 3 === 0 ? foliageBrightMat : k % 2 === 0 ? foliageMidMat : foliageDarkMat;
      const bladeM = new THREE.Matrix4()
        .makeTranslation(Math.cos(ang) * dist, soilTopY - 0.02, Math.sin(ang) * dist)
        .multiply(new THREE.Matrix4().makeRotationY(-ang + Math.PI * 0.5))
        .multiply(new THREE.Matrix4().makeRotationX(tilt))
        .multiply(new THREE.Matrix4().makeScale(1, hScale, 1));
      landscapingBatch.add(grassBladeGeo, bladeMat, planterM.clone().multiply(bladeM));
    }
  });

  // Flush all 8 Solana-style architectural planters, soils, trunks, branches, canopies & understory into 8 merged meshes!
  landscapingBatch.flush(landscapingGroup, 'flagship_solana_landscaping_baked');

  const update = (timeSec: number, nightFactor01 = 0, duskDawnFactor01 = 0) => {
    const glowBoost = Math.max(nightFactor01, duskDawnFactor01 * 0.65);
    const pulse = 0.88 + 0.12 * Math.sin(timeSec * 2.4);

    cgFasciaMat.emissiveIntensity = (0.8 + glowBoost * 0.55) * pulse;
    solFasciaMat.emissiveIntensity = (0.84 + glowBoost * 0.58) * pulse;
    archSignMat.emissiveIntensity = (0.88 + glowBoost * 0.62) * pulse;
    cgBladeMat.emissiveIntensity = (0.82 + glowBoost * 0.68) * pulse;
    solBladeMat.emissiveIntensity = (0.86 + glowBoost * 0.72) * pulse;
    const muralNightGlow = 0.24 + glowBoost * 0.46;
    cgPartnerMuralMat.emissiveIntensity = muralNightGlow;
    cgTrackCashMuralMat.emissiveIntensity = muralNightGlow;
    solMainMuralMat.emissiveIntensity = muralNightGlow + 0.04;
    solSeekerMuralMat.emissiveIntensity = muralNightGlow + 0.04;
    solMobileMuralMat.emissiveIntensity = muralNightGlow + 0.04;
    cgMatOverlayMat.opacity = 0.82 + 0.14 * Math.sin(timeSec * 2.8);
    solMatOverlayMat.opacity = 0.82 + 0.14 * Math.sin(timeSec * 2.8 + 1.2);
    warmBulbMat.emissiveIntensity = 1.05 + glowBoost * 1.25;
    cgAccentNeonMat.emissiveIntensity = 1.05 + glowBoost * 0.85;
    solAccentNeonMat.emissiveIntensity = 1.1 + glowBoost * 0.9;
    solVioletNeonMat.emissiveIntensity = 1.05 + glowBoost * 0.85;
    if (pennantInstancedMat) {
      pennantInstancedMat.emissiveIntensity = 0.48 + glowBoost * 0.62;
    }

    // Gentle fluttering street flags + synced instanced top crossbars (zero GC)
    for (let i = 0; i < animatedFlags.length; i++) {
      const f = animatedFlags[i];
      const yaw = f.baseRotY + Math.sin(timeSec * 3.1 + f.phase) * 0.16;
      f.banner.rotation.y = yaw;
      _flagArmAnimDummy.position.set(f.x, f.y, f.z);
      _flagArmAnimDummy.rotation.set(0, yaw, 0);
      _flagArmAnimDummy.scale.set(1, 1, 1);
      _flagArmAnimDummy.updateMatrix();
      flagTopArmsInstanced.setMatrixAt(i, _flagArmAnimDummy.matrix);
    }
    flagTopArmsInstanced.instanceMatrix.needsUpdate = true;

    // Gentle breeze sway on instanced overhead festival pennants (zero GC)
    if (pennantInstancedMesh) {
      for (let i = 0; i < animatedPennantSpecs.length; i++) {
        const p = animatedPennantSpecs[i];
        _pennantAnimDummy.position.set(p.x, p.y, p.z);
        _pennantAnimDummy.rotation.set(Math.PI, 0, Math.sin(timeSec * 3.4 + p.phase) * 0.18);
        _pennantAnimDummy.scale.set(1, 1, 1);
        _pennantAnimDummy.updateMatrix();
        pennantInstancedMesh.setMatrixAt(i, _pennantAnimDummy.matrix);
      }
      pennantInstancedMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const updateLivePrices = (items: readonly FlagshipLivePriceItem[]) => {
    if (cgBillboardCtx && cgBillboardCanvas) {
      paintCoinGeckoBillboardCanvas(cgBillboardCtx, cgBillboardCanvas.width, cgBillboardCanvas.height, items);
      cgBillboardTex.needsUpdate = true;
    }
    if (solBillboardCtx && solBillboardCanvas) {
      const solItem =
        items.find((it) => it.symbol.toUpperCase() === 'SOL') ?? items[0] ?? null;
      paintSolanaBillboardCanvas(solBillboardCtx, solBillboardCanvas.width, solBillboardCanvas.height, solItem);
      solBillboardTex.needsUpdate = true;
    }
  };

  const dispose = () => {
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
    disposables.length = 0;
  };

  return {
    rootGroup,
    coingeckoGroup,
    solanaGroup,
    update,
    updateLivePrices,
    // Sculpted Solana-style architectural trees are pre-baked directly into the promenade geometry
    refreshStylizedTrees: () => {},
    dispose,
  };
}
