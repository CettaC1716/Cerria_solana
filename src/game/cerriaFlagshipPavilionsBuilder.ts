import * as THREE from 'three';
import type { StaticWorldStructureObb } from './cerriaTypes';
import {
  SHOP_BUILDING_FORMS,
  type ShopBuildingFormId,
} from './cerriaCityRentalLotsRules';

/**
 * Dedicated permanent flagship pavilion lots on Block-NW front south row (`z = -70.33`),
 * directly overlooking the main South Tram Promenade, West Plaza & Central Avenue:
 * - Lot N-01 (`x = -40.0`, facing West Avenue): CoinGecko RWA Pavilion (`glass_corner_3story`)
 * - Lot N-02 (`x = -20.0`, facing Central Avenue): Solana Flagship Store (`canopy_storefront_2story`)
 */
export const FLAGSHIP_RESERVED_LOT_IDS: ReadonlySet<string> = new Set([
  'lot-n-01',
  'lot-n-02',
]);

export const FLAGSHIP_PAVILIONS_LAYOUT = {
  surfaceY: 0.09,
  coingeckoLot: {
    slotId: 'lot-n-01' as const,
    shortCode: 'N-01' as const,
    buildingFormId: 'glass_corner_3story' as ShopBuildingFormId,
    worldX: -40.0,
    worldY: 0.09,
    worldZ: -70.33,
    facingYaw: -Math.PI / 2,
    entrancePinWorldX: -50.4,
    entrancePinWorldY: 2.95,
    entrancePinWorldZ: -70.33,
  },
  solanaLot: {
    slotId: 'lot-n-02' as const,
    shortCode: 'N-02' as const,
    buildingFormId: 'canopy_storefront_2story' as ShopBuildingFormId,
    worldX: -20.0,
    worldY: 0.09,
    worldZ: -70.33,
    facingYaw: Math.PI / 2,
    entrancePinWorldX: -9.6,
    entrancePinWorldY: 2.95,
    entrancePinWorldZ: -70.33,
  },
  /** Shared South Tram Promenade gathering anchor right in front of the CoinGecko x Solana Gateway Arch */
  districtSidewalkAnchor: {
    worldX: -30.0,
    worldY: 0.09,
    worldZ: -58.2,
    yaw: Math.PI / 2,
  },
} as const;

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

function createCoinGeckoFullArtMuralTexture(
  aspect: 'wide' | 'medium' | 'panoramic',
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(141, 198, 63, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = aspect === 'medium' ? 1280 : 1536;
  canvas.height = aspect === 'panoramic' ? 480 : aspect === 'wide' ? 768 : 864;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(141, 198, 63, disposables);

  const W = canvas.width;
  const H = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#071d11');
  bg.addColorStop(0.45, '#114422');
  bg.addColorStop(0.78, '#286c1e');
  bg.addColorStop(1, '#58a81d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#d9ff4d';
  for (let i = -2; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 180, 0);
    ctx.lineTo(i * 180 + 72, 0);
    ctx.lineTo(i * 180 - 150, H);
    ctx.lineTo(i * 180 - 222, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Rising cel-shaded sparkline + candlestick backdrop
  ctx.save();
  ctx.strokeStyle = 'rgba(218, 255, 84, 0.42)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  const pts = [
    [54, H * 0.82],
    [W * 0.16, H * 0.72],
    [W * 0.30, H * 0.76],
    [W * 0.46, H * 0.62],
    [W * 0.62, H * 0.65],
    [W * 0.76, H * 0.46],
    [W * 0.88, H * 0.34],
    [W - 54, H * 0.24],
  ];
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = 'rgba(180, 236, 16, 0.2)';
  const barCount = aspect === 'wide' ? 16 : 13;
  for (let i = 0; i < barCount; i++) {
    const bx = 64 + i * ((W - 128) / barCount);
    const bh = 55 + ((i * 53) % 150);
    ctx.fillRect(bx, H - bh - 30, 38, bh);
  }
  ctx.restore();

  if (aspect === 'panoramic') {
    // Crisp 3.2:1 full-width panoramic top-floor composition (emblem left, bold editorial lockup right, zero stretching!)
    const cx = W * 0.17;
    const cy = H * 0.5;
    const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 210);
    halo.addColorStop(0, 'rgba(228, 255, 82, 0.5)');
    halo.addColorStop(1, 'rgba(228, 255, 82, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    drawCoinGeckoEmblem(ctx, cx, cy, 152);

    const tx = W * 0.31;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8ff5c';
    ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('DATA PROVIDED BY COINGECKO · LOT N-01', tx, H * 0.27);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('COINGECKO', tx, H * 0.54);

    ctx.fillStyle = '#c8f979';
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('LIVE CRYPTO MARKET DATA', tx, H * 0.72);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('REAL-TIME SOL RATES · 3s TOKEN CHECK · ON-CHAIN CHARTS', tx, H * 0.87);
  } else if (aspect === 'wide') {
    // Editorial horizontal widescreen composition (emblem left, bold typography right)
    const cx = W * 0.23;
    const cy = H * 0.5;
    const halo = ctx.createRadialGradient(cx, cy, 30, cx, cy, 240);
    halo.addColorStop(0, 'rgba(228, 255, 82, 0.48)');
    halo.addColorStop(1, 'rgba(228, 255, 82, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    drawCoinGeckoEmblem(ctx, cx, cy, 182);

    const tx = W * 0.42;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8ff5c';
    ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('DATA PROVIDED BY COINGECKO · LOT N-01', tx, H * 0.30);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 94px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('COINGECKO', tx, H * 0.50);

    ctx.fillStyle = '#c8f979';
    ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('LIVE CRYPTO MARKET DATA', tx, H * 0.66);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('REAL-TIME SOL RATES · 3s TOKEN CHECK · ON-CHAIN CHARTS', tx, H * 0.80);
  } else {
    // Clean centered 3:2 composition for South & Courtyard walls
    const halo = ctx.createRadialGradient(W * 0.5, H * 0.35, 30, W * 0.5, H * 0.35, 240);
    halo.addColorStop(0, 'rgba(228, 255, 82, 0.45)');
    halo.addColorStop(1, 'rgba(228, 255, 82, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    drawCoinGeckoEmblem(ctx, W * 0.5, H * 0.34, 168);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8ff5c';
    ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('DATA PROVIDED BY COINGECKO · LOT N-01', W * 0.5, H * 0.62);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('COINGECKO', W * 0.5, H * 0.74);

    ctx.fillStyle = '#c8f979';
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('LIVE CRYPTO MARKET DATA', W * 0.5, H * 0.84);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('LIVE SOL RATES · 3s TOKEN CHECK · ON-CHAIN CHARTS', W * 0.5, H * 0.92);
  }

  ctx.strokeStyle = '#b4ec10';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, W - 14, H - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createSolanaFullArtMuralTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(132, 60, 255, disposables);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture(132, 60, 255, disposables);

  const W = canvas.width;
  const H = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0c0524');
  bg.addColorStop(0.42, '#240b63');
  bg.addColorStop(0.78, '#4e1294');
  bg.addColorStop(1, '#123e6b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.2;
  for (let i = 0; i < 7; i++) {
    const g = ctx.createLinearGradient(0, i * 115, W, i * 115 + 50);
    g.addColorStop(0, '#14f195');
    g.addColorStop(0.5, '#43f0ff');
    g.addColorStop(1, '#ff3cf2');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, i * 115 + 32);
    ctx.lineTo(W, i * 115 - 38);
    ctx.lineTo(W, i * 115 - 16);
    ctx.lineTo(0, i * 115 + 54);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp widescreen composition (emblem left, bold flagship typography right — zero stretching on 12.2m x 5.4m upper bay!)
  const cx = W * 0.22;
  const cy = H * 0.5;
  const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
  halo.addColorStop(0, 'rgba(67, 240, 255, 0.45)');
  halo.addColorStop(0.5, 'rgba(153, 69, 255, 0.28)');
  halo.addColorStop(1, 'rgba(153, 69, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  drawSolanaEmblem(ctx, cx, cy, 270);

  const tx = W * 0.40;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#43f0ff';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('BUILT ON SOLANA · LOT N-02 SHOWCASE', tx, H * 0.29);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 92px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('SOLANA', tx, H * 0.50);

  ctx.fillStyle = '#14f195';
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ON-CHAIN 3D COMMERCE', tx, H * 0.67);

  ctx.fillStyle = 'rgba(241, 245, 255, 0.92)';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('RENT 20×20m LOTS · CUSTOM 3D SHOPS · SOLANA PAY & BLINKS', tx, H * 0.81);

  const borderGrad = ctx.createLinearGradient(0, 0, W, H);
  borderGrad.addColorStop(0, '#14f195');
  borderGrad.addColorStop(0.5, '#43f0ff');
  borderGrad.addColorStop(1, '#ff3cf2');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, W - 14, H - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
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
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('REAL-TIME SOL RATES · 3s TOKEN CHECK · ON-CHAIN LIQUIDITY', 132, 100);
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
    ctx.fillText('SOLANA SHOWCASE · LOT N-02', 134, 62);
    ctx.fillStyle = '#43f0ff';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('3D COMMERCIAL SHOPS · SOLANA WALLETS · SOLANA PAY & BLINKS', 134, 100);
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
    ctx.fillText('COINGECKO × SOLANA SHOWCASE', 512, 62);
    ctx.fillStyle = '#c8ff4d';
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('← LOT N-01 LIVE MARKET DATA   ·   COMMERCIAL DISTRICT   ·   ON-CHAIN COMMERCE LOT N-02 →', 512, 100);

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
    ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
    const lines = ['SOLANA', '3D', 'SHOP', 'ON', 'CHAIN'];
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
  ctx.fillText(kind === 'coingecko' ? 'LOT N-01 · SHOWCASE' : 'LOT N-02 · SHOWCASE', 256, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(kind === 'coingecko' ? 'COINGECKO DATA HUB' : 'SOLANA SHOWCASE', 256, 124);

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
  ctx.fillText('LIVE MARKET FEED · DATA PROVIDED BY COINGECKO', 156, 52);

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
    ctx.fillText('Real-Time SOL/USD Rates · 3s Token Safety Check · On-Chain Charts', 156, 184);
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
  ctx.fillText('BUILT ON SOLANA · CERRIA COMMERCIAL SHOWCASE', 162, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Fast On-Chain 3D Commerce', 162, 110);

  ctx.fillStyle = 'rgba(236, 232, 255, 0.92)';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rent 20×20m Lots  ·  Custom 3D Shops  ·  Solana Pay & Blinks', 162, 158);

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
    : 'SOL   ·   USDC   ·   JUP   ·   BONK   ·   WIF   ·   POWERED BY SOLANA';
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

  // High-res full-art mural & storefront signage textures (aspect-matched to each facade bay)
  const cgMuralPanoramicTex = createCoinGeckoFullArtMuralTexture('panoramic', disposables);
  const solMuralTex = createSolanaFullArtMuralTexture(disposables);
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
  const solMuralMat = track(
    new THREE.MeshStandardMaterial({
      map: solMuralTex,
      emissiveMap: solMuralTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.32,
      roughness: 0.46,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const cgMuralPanoramicMat = track(
    new THREE.MeshStandardMaterial({
      map: cgMuralPanoramicTex,
      emissiveMap: cgMuralPanoramicTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.26,
      roughness: 0.48,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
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

  // Reusable small geometries
  const bulbGeo = track(new THREE.SphereGeometry(0.085, 8, 6));
  const pennantGeo = track(new THREE.ConeGeometry(0.16, 0.34, 3));
  const poleGeo = track(new THREE.CylinderGeometry(0.032, 0.056, 5.4, 12));
  const poleFinialGeo = track(new THREE.SphereGeometry(0.072, 12, 10));
  const poleTopArmGeo = track(new THREE.BoxGeometry(1.12, 0.044, 0.044));
  const poleRingGeo = track(new THREE.TorusGeometry(0.052, 0.013, 8, 16));
  const flagBaseLowerGeo = track(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 16));
  const flagBaseUpperGeo = track(new THREE.CylinderGeometry(0.20, 0.28, 0.14, 16));
  // Hoist-edge-anchored flag banner (local x = 0 hugs the flagpole so it never detaches while fluttering!)
  const flagBannerGeo = track(new THREE.PlaneGeometry(1.06, 3.05, 6, 1));
  flagBannerGeo.translate(0.53, 0, 0);

  const addFramedWallPanel = (
    parent: THREE.Group,
    name: string,
    width: number,
    height: number,
    faceMat: THREE.Material,
    pos: [number, number, number],
    rotY: number,
  ) => {
    const holder = new THREE.Group();
    holder.name = name;
    holder.position.set(pos[0], pos[1], pos[2]);
    holder.rotation.y = rotY;

    const frame = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + 0.22, height + 0.22, 0.09)),
      darkSteelMat,
    );
    frame.position.set(0, 0, -0.02);
    holder.add(frame);

    const face = new THREE.Mesh(track(new THREE.PlaneGeometry(width, height)), faceMat);
    face.position.set(0, 0, 0.032);
    holder.add(face);

    parent.add(holder);
  };

  const addVerticalBladeSign = (
    parent: THREE.Group,
    name: string,
    mat: THREE.Material,
    pos: [number, number, number],
    rotY: number,
  ) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(pos[0], pos[1], pos[2]);
    g.rotation.y = rotY;

    const box = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 3.45, 0.22)), darkSteelMat);
    g.add(box);
    const front = new THREE.Mesh(track(new THREE.PlaneGeometry(1.06, 3.3)), mat);
    front.position.set(0, 0, 0.118);
    g.add(front);
    const back = new THREE.Mesh(track(new THREE.PlaneGeometry(1.06, 3.3)), mat);
    back.position.set(0, 0, -0.118);
    back.rotation.y = Math.PI;
    g.add(back);

    // Wall bracket arms
    for (const sy of [-1.25, 1.25]) {
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.1, 0.1)), darkSteelMat);
      arm.position.set(-0.75, sy, 0);
      g.add(arm);
    }

    parent.add(g);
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

  // Front concrete spandrel brand sign mounted cleanly ABOVE the built-in dark entrance box (y = 4.36..5.19)
  addFramedWallPanel(
    coingeckoGroup,
    'cg_front_fascia_sign',
    9.0,
    0.8,
    cgFasciaMat,
    [0, 5.64, 7.06],
    0,
  );

  // North-facing TOP-FLOOR panoramic CoinGecko mural (y = 11.38..14.92m: fits cleanly into the built-in upper billboard bay below the 15.22m spotlights!)
  addFramedWallPanel(
    coingeckoGroup,
    'cg_north_fullart_mural',
    12.6,
    3.55,
    cgMuralPanoramicMat,
    [-7.12, 13.15, -0.05],
    -Math.PI * 0.5,
  );

  // South-facing TOP-FLOOR panoramic CoinGecko mural (y = 11.38..14.92m: level with North & Courtyard banners, cleanly above the 11.00m cornice ledge!)
  addFramedWallPanel(
    coingeckoGroup,
    'cg_south_fullart_mural',
    13.2,
    3.55,
    cgMuralPanoramicMat,
    [cgWall.halfX + 0.07, 13.15, 0],
    Math.PI * 0.5,
  );

  // East courtyard TOP-FLOOR panoramic CoinGecko mural (y = 11.38..14.92m: aligned level with North & South murals, shifted +1.0m to clear the fire escape at x <= -5.25!)
  addFramedWallPanel(
    coingeckoGroup,
    'cg_courtyard_fullart_mural',
    11.6,
    3.55,
    cgMuralPanoramicMat,
    [1.0, 13.15, -(cgWall.halfZ + 0.07)],
    Math.PI,
  );

  // Tokyo-style projecting vertical neon blade sign on South-West corner (2nd-floor level, cleanly below the 3rd-floor banner!)
  addVerticalBladeSign(
    coingeckoGroup,
    'cg_vertical_blade_sign',
    cgBladeMat,
    [cgWall.halfX + 0.72, 8.15, cgWall.halfZ - 0.55],
    0,
  );

  // Front paving welcome mat
  const cgWelcomeMat = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 2.0)), cgMatOverlayMat);
  cgWelcomeMat.name = 'cg_welcome_mat';
  cgWelcomeMat.rotation.x = -Math.PI * 0.5;
  cgWelcomeMat.position.set(0, 0.135, 8.55);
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

  // Front upper parapet fascia sign (+Z faces Central Avenue, tucked cleanly below the 11.42m roof cornice!)
  addFramedWallPanel(
    solanaGroup,
    'sol_front_fascia_sign',
    11.8,
    0.86,
    solFasciaMat,
    [0, 10.92, solWall.halfZ + 0.08],
    0,
  );

  // South-facing full-width upper facade Solana mural (y = 5.75..11.15m: 100% above wrap-around canopy & tie-rods, cleanly covering upper windows up to cornice!)
  addFramedWallPanel(
    solanaGroup,
    'sol_south_fullart_mural',
    12.2,
    5.4,
    solMuralMat,
    [-(solWall.halfX + 0.07), 8.45, 0],
    -Math.PI * 0.5,
  );

  // West courtyard full-width upper facade Solana mural (y = 5.75..11.15m: 100% above courtyard string lights & rear door, below cornice!)
  addFramedWallPanel(
    solanaGroup,
    'sol_courtyard_fullart_mural',
    11.8,
    5.4,
    solMuralMat,
    [0, 8.45, -(solWall.halfZ + 0.07)],
    Math.PI,
  );

  // North-facing full-width upper facade Solana mural (y = 5.75..11.15m: 100% above canopy & diagonal rods, filling upper wall cleanly!)
  addFramedWallPanel(
    solanaGroup,
    'sol_north_fullart_mural',
    12.2,
    5.4,
    solMuralMat,
    [solWall.halfX + 0.07, 8.45, 0],
    Math.PI * 0.5,
  );

  // Tokyo-style projecting vertical neon blade sign on South-East corner (mounted high above the wrap-around canopy!)
  addVerticalBladeSign(
    solanaGroup,
    'sol_vertical_blade_sign',
    solBladeMat,
    [-(solWall.halfX + 0.72), 8.45, solWall.halfZ - 0.55],
    Math.PI,
  );

  // Front paving welcome mat
  const solWelcomeMat = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 2.0)), solMatOverlayMat);
  solWelcomeMat.name = 'sol_welcome_mat';
  solWelcomeMat.rotation.x = -Math.PI * 0.5;
  solWelcomeMat.position.set(0, 0.135, 8.55);
  solanaGroup.add(solWelcomeMat);

  // =========================================================================
  // LIVELY DISTRICT FESTIVAL PROMENADE, COURTYARD ARCH, FLAGS, LOUNGE & CROWD
  // =========================================================================
  const districtAtmosphereGroup = new THREE.Group();
  districtAtmosphereGroup.name = 'coingecko_solana_lively_promenade';
  rootGroup.add(districtAtmosphereGroup);

  // 1) Contemporary Architectural Courtyard Pavilion Portal spanning the 6.3m alley between N-01 & N-02
  const archGroup = new THREE.Group();
  archGroup.name = 'coingecko_solana_gateway_arch';
  archGroup.position.set(-30.0, 0.11, -60.75);
  districtAtmosphereGroup.add(archGroup);

  const pierLowerBaseGeo = track(new THREE.BoxGeometry(0.92, 0.24, 0.92));
  const pierUpperBaseGeo = track(new THREE.BoxGeometry(0.74, 0.44, 0.74));
  const pierCollarGeo = track(new THREE.BoxGeometry(0.78, 0.06, 0.78));
  const pierSubColGeo = track(new THREE.BoxGeometry(0.15, 4.65, 0.15));
  const pierRungGeo = track(new THREE.BoxGeometry(0.12, 0.06, 0.52));
  const pierLightBladeGeo = track(new THREE.BoxGeometry(0.055, 4.25, 0.075));
  const pierCapGeo = track(new THREE.BoxGeometry(0.46, 0.14, 0.66));

  for (const sx of [-3.18, 3.18]) {
    // Stepped warm travertine/limestone architectural plinth matching the GLB lot paving
    const lowerBase = new THREE.Mesh(pierLowerBaseGeo, limestoneMat);
    lowerBase.position.set(sx, 0.12, 0);
    archGroup.add(lowerBase);

    const upperBase = new THREE.Mesh(pierUpperBaseGeo, limestoneMat);
    upperBase.position.set(sx, 0.46, 0);
    archGroup.add(upperBase);

    const collar = new THREE.Mesh(pierCollarGeo, brushedSilverMat);
    collar.position.set(sx, 0.70, 0);
    archGroup.add(collar);

    // Sculpted twin-column dark architectural steel pier with brushed-silver louver rungs
    for (const sz of [-0.21, 0.21]) {
      const subCol = new THREE.Mesh(pierSubColGeo, darkSteelMat);
      subCol.position.set(sx, 3.02, sz);
      archGroup.add(subCol);
    }
    for (const ry of [1.4, 2.2, 3.0, 3.8, 4.6]) {
      const rung = new THREE.Mesh(pierRungGeo, brushedSilverMat);
      rung.position.set(sx, ry, 0);
      archGroup.add(rung);
    }

    // Refined recessed glowing architectural light blade tucked inside the twin-column channel
    const lightBlade = new THREE.Mesh(
      pierLightBladeGeo,
      sx < 0 ? cgAccentNeonMat : solAccentNeonMat,
    );
    lightBlade.position.set(sx, 2.95, 0);
    archGroup.add(lightBlade);

    // Brushed steel capital plate receiving the curved arch ribs
    const cap = new THREE.Mesh(pierCapGeo, darkSteelMat);
    cap.position.set(sx, 5.36, 0);
    archGroup.add(cap);
  }

  // Twin graceful sweeping elliptical tubular steel arch ribs + brushed-silver purlin cross-braces
  const archRibPts: THREE.Vector3[] = [];
  const ribSteps = 24;
  for (let i = 0; i <= ribSteps; i++) {
    const t = i / ribSteps;
    const angle = Math.PI * (1 - t); // PI -> 0
    const rx = Math.cos(angle) * 3.18;
    const ry = 5.35 + Math.sin(angle) * 1.38;
    archRibPts.push(new THREE.Vector3(rx, ry, 0));
  }
  const archCurve = new THREE.CatmullRomCurve3(archRibPts);
  const archRibGeo = track(new THREE.TubeGeometry(archCurve, 28, 0.082, 10, false));
  for (const sz of [-0.21, 0.21]) {
    const rib = new THREE.Mesh(archRibGeo, darkSteelMat);
    rib.position.set(0, 0, sz);
    archGroup.add(rib);
  }
  const archPurlinGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 8));
  archPurlinGeo.rotateX(Math.PI * 0.5);
  for (const frac of [0.14, 0.28, 0.42, 0.5, 0.58, 0.72, 0.86]) {
    const pt = archCurve.getPoint(frac);
    const purlin = new THREE.Mesh(archPurlinGeo, brushedSilverMat);
    purlin.position.set(pt.x, pt.y, 0);
    archGroup.add(purlin);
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
  const lightboxGeo = track(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(6.72, 0.96, 0.22), {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 10,
    }),
  );
  lightboxGeo.translate(0, 0, -0.12);
  const archLightbox = new THREE.Mesh(lightboxGeo, darkSteelMat);
  archLightbox.position.set(0, 5.18, 0);
  archGroup.add(archLightbox);

  // Sleek brushed-silver architectural crown & soffit trim rails on the lightbox
  const trimRailGeo = track(new THREE.BoxGeometry(6.32, 0.042, 0.34));
  const topTrim = new THREE.Mesh(trimRailGeo, brushedSilverMat);
  topTrim.position.set(0, 5.69, 0);
  archGroup.add(topTrim);
  const botTrim = new THREE.Mesh(trimRailGeo, brushedSilverMat);
  botTrim.position.set(0, 4.67, 0);
  archGroup.add(botTrim);

  // Subtle warm soffit downlight blade along underside of the portal lightbox
  const soffitStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(5.6, 0.032, 0.12)),
    warmBulbMat,
  );
  soffitStrip.position.set(0, 4.64, 0);
  archGroup.add(soffitStrip);

  // 4 slender brushed-silver tension hangers linking the curved vault ribs down to the floating lightbox
  for (const hx of [-2.3, -0.85, 0.85, 2.3]) {
    const frac = (hx + 3.18) / 6.36;
    const ribTopY = archCurve.getPoint(frac).y;
    const hangerH = Math.max(0.2, ribTopY - 5.66);
    const hanger = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.024, hangerH, 8)),
      brushedSilverMat,
    );
    hanger.position.set(hx, 5.66 + hangerH * 0.5, 0);
    archGroup.add(hanger);
  }

  const archFrontFace = new THREE.Mesh(track(new THREE.PlaneGeometry(6.34, 0.78)), archSignMat);
  archFrontFace.position.set(0, 5.18, 0.168);
  archGroup.add(archFrontFace);
  const archBackFace = new THREE.Mesh(track(new THREE.PlaneGeometry(6.34, 0.78)), archSignMat);
  archBackFace.position.set(0, 5.18, -0.168);
  archBackFace.rotation.y = Math.PI;
  archGroup.add(archBackFace);

  // 2) Overhead Warm-Gold Bistro Festoon String Lights + Festival Pennants across the Courtyard & South Promenade
  const animatedPennants: Array<{ mesh: THREE.Mesh; phase: number }> = [];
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
    const cableGeo = track(new THREE.TubeGeometry(curve, 14, 0.022, 5, false));
    districtAtmosphereGroup.add(new THREE.Mesh(cableGeo, darkSteelMat));

    const pennantMats = [cgAccentNeonMat, solAccentNeonMat, solVioletNeonMat, warmBulbMat];
    for (let b = 1; b < bulbsCount; b++) {
      const t = b / bulbsCount;
      const pos = curve.getPoint(t);
      const bulb = new THREE.Mesh(bulbGeo, warmBulbMat);
      bulb.position.set(pos.x, pos.y - 0.09, pos.z);
      districtAtmosphereGroup.add(bulb);

      if (withPennants && b % 2 === 1) {
        const pen = new THREE.Mesh(pennantGeo, pennantMats[b % pennantMats.length]);
        pen.rotation.x = Math.PI;
        pen.position.set(pos.x, pos.y - 0.24, pos.z);
        districtAtmosphereGroup.add(pen);
        animatedPennants.push({ mesh: pen, phase: b * 0.9 + z1 * 0.3 });
      }
    }
  };

  // 4 criss-crossing courtyard festoon strands between CoinGecko (x = -33.1) and Solana (x = -26.8)
  addFestoonStrand(-33.1, 5.2, -62.4, -26.8, 5.2, -64.4, 0.52, 8, true);
  addFestoonStrand(-33.1, 5.2, -66.8, -26.8, 5.2, -64.8, 0.52, 8, true);
  addFestoonStrand(-33.1, 5.2, -69.5, -26.8, 5.2, -72.0, 0.52, 8, true);
  addFestoonStrand(-33.1, 5.2, -74.6, -26.8, 5.2, -72.4, 0.52, 8, true);

  // Festive front south promenade string lights linking N-01 & N-02 to the Gateway Arch
  addFestoonStrand(-46.5, 4.3, -63.4, -33.15, 4.9, -60.75, 0.58, 10, true);
  addFestoonStrand(-26.85, 4.9, -60.75, -13.5, 4.3, -63.4, 0.58, 10, true);

  // 3) 8 Tall Architectural Boulevard Flags placed cleanly at the 4 sidewalk corners of each building
  const animatedFlags: Array<{ banner: THREE.Object3D; baseRotY: number; phase: number }> = [];
  const flagConfigs: Array<{
    x: number;
    z: number;
    rotY: number;
    title: string;
    subtitle: string;
    theme: 'coingecko' | 'solana';
  }> = [
    // Lot N-01 (CoinGecko) — 4 sidewalk corners
    { x: -48.65, z: -78.65, rotY: Math.PI * 0.5, title: 'COINGECKO', subtitle: 'LIVE DATA', theme: 'coingecko' },
    { x: -48.65, z: -61.35, rotY: Math.PI * 0.5, title: 'LIVE RATES', subtitle: 'SOL · USD', theme: 'coingecko' },
    { x: -34.65, z: -61.35, rotY: 0, title: '3s CHECK', subtitle: 'LIQUIDITY', theme: 'coingecko' },
    { x: -31.35, z: -78.65, rotY: Math.PI, title: 'LOT N-01', subtitle: 'COINGECKO', theme: 'coingecko' },
    // Lot N-02 (Solana) — 4 sidewalk corners
    { x: -11.35, z: -78.65, rotY: -Math.PI * 0.5, title: 'SOLANA', subtitle: 'ON-CHAIN', theme: 'solana' },
    { x: -11.35, z: -61.35, rotY: -Math.PI * 0.5, title: '3D SHOPS', subtitle: 'RENT A LOT', theme: 'solana' },
    { x: -25.35, z: -61.35, rotY: 0, title: 'LOT N-02', subtitle: 'SOLANA', theme: 'solana' },
    { x: -28.65, z: -78.65, rotY: Math.PI, title: 'BLINKS', subtitle: '1-TAP SHARE', theme: 'solana' },
  ];

  flagConfigs.forEach((fc, idx) => {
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
    const holder = new THREE.Group();
    holder.position.set(fc.x, 0.11, fc.z);
    holder.rotation.y = fc.rotY;

    // Weighted two-tier cast-steel base pedestal
    const baseLower = new THREE.Mesh(flagBaseLowerGeo, darkSteelMat);
    baseLower.position.set(0, 0.06, 0);
    holder.add(baseLower);
    const baseUpper = new THREE.Mesh(flagBaseUpperGeo, brushedSilverMat);
    baseUpper.position.set(0, 0.18, 0);
    holder.add(baseUpper);

    // Tall 5.4m tapered flagpole + brushed-silver sphere finial
    const pole = new THREE.Mesh(poleGeo, darkSteelMat);
    pole.position.set(0, 2.74, 0);
    holder.add(pole);

    const finial = new THREE.Mesh(poleFinialGeo, brushedSilverMat);
    finial.position.set(0, 5.48, 0);
    holder.add(finial);

    // 3 brushed-silver mounting rings clasping the banner hoist edge directly onto the pole
    for (const ry of [2.32, 3.74, 5.14]) {
      const ring = new THREE.Mesh(poleRingGeo, brushedSilverMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(0, ry, 0);
      holder.add(ring);
    }

    // Swivel pivot anchored right on the flagpole axis so top crossbar + banner hoist edge stay 100% attached
    const bannerPivot = new THREE.Group();
    bannerPivot.position.set(0, 3.74, 0);

    const topArm = new THREE.Mesh(poleTopArmGeo, brushedSilverMat);
    topArm.position.set(0.56, 1.54, 0);
    bannerPivot.add(topArm);

    const banner = new THREE.Mesh(flagBannerGeo, mat);
    banner.position.set(0.038, 0, 0);
    bannerPivot.add(banner);

    holder.add(bannerPivot);

    districtAtmosphereGroup.add(holder);
    animatedFlags.push({ banner: bannerPivot, baseRotY: 0, phase: idx * 0.85 });
  });

  // 4) Landscaped Architectural Tree Planters & Lush Shrub Troughs around Lots N-01 (CoinGecko) & N-02 (Solana)
  const landscapingGroup = new THREE.Group();
  landscapingGroup.name = 'flagship_botanical_landscaping';
  districtAtmosphereGroup.add(landscapingGroup);

  const limestoneRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f3ede2',
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  const planterSoilMat = track(
    new THREE.MeshStandardMaterial({
      color: '#3f2e21',
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const fallbackTrunkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#7a563b',
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const fallbackGreenCanopyMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5eb83c',
      roughness: 0.74,
      metalness: 0.02,
    }),
  );
  const fallbackPinkCanopyMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f29bc6',
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const shrubLeafMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.76,
      metalness: 0.02,
    }),
  );
  const flowerBloomMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.64,
      metalness: 0.02,
    }),
  );

  // Composite architectural tree planter geometries (bottom-grounded)
  const treePlinthGeo = track(new THREE.BoxGeometry(1.42, 0.08, 1.42));
  const treePlanterBodyGeo = track(new THREE.BoxGeometry(1.32, 0.38, 1.32));
  const treePlanterRimGeo = track(new THREE.BoxGeometry(1.44, 0.07, 1.44));
  const treePlanterSoilGeo = track(new THREE.BoxGeometry(1.16, 0.05, 1.16));

  // Fallback composite stylized tree parts (used only in headless tests when populateStylizedTree is omitted)
  const fallbackTrunkGeo = track(new THREE.CylinderGeometry(0.16, 0.28, 2.35, 8));
  const fallbackCrownMainGeo = track(new THREE.IcosahedronGeometry(1.15, 1));
  const fallbackCrownSideGeo = track(new THREE.IcosahedronGeometry(0.76, 1));

  const populateFallbackStylizedTree = (targetGroup: THREE.Group, isPurple: boolean, scale: number) => {
    targetGroup.clear();
    const g = new THREE.Group();
    g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(fallbackTrunkGeo, fallbackTrunkMat);
    trunk.position.set(0, 1.15, 0);
    g.add(trunk);
    const leafMat = isPurple ? fallbackPinkCanopyMat : fallbackGreenCanopyMat;
    const mainCrown = new THREE.Mesh(fallbackCrownMainGeo, leafMat);
    mainCrown.position.set(0, 2.75, 0);
    g.add(mainCrown);
    for (const [ox, oy, oz] of [
      [-0.65, 2.35, 0.45],
      [0.68, 2.42, -0.35],
      [0.12, 2.28, -0.68],
      [-0.25, 3.25, -0.15],
    ] as const) {
      const puff = new THREE.Mesh(fallbackCrownSideGeo, leafMat);
      puff.position.set(ox, oy, oz);
      g.add(puff);
    }
    targetGroup.add(g);
  };

  interface TreePlanterPlacement {
    id: string;
    x: number;
    z: number;
    rotY: number;
    isPurple: boolean;
    scale: number;
  }

  const treePlanterSpecs: readonly TreePlanterPlacement[] = [
    // Lot N-01 (CoinGecko) — North sidewalk (clears kiosk at -47.6, service door at -45.2, flags at -48.65 & -31.35)
    { id: 'cg_north_tree_1', x: -42.4, z: -79.25, rotY: 0.35, isPurple: false, scale: 0.66 },
    { id: 'cg_north_tree_2', x: -38.2, z: -79.25, rotY: 1.42, isPurple: true, scale: 0.64 },
    { id: 'cg_north_tree_3', x: -34.2, z: -79.25, rotY: 2.55, isPurple: false, scale: 0.62 },
    // Lot N-01 (CoinGecko) — South Tram Promenade edge (clears corner flags & gateway arch pier)
    { id: 'cg_south_tree_1', x: -43.8, z: -61.35, rotY: 0.85, isPurple: true, scale: 0.62 },
    { id: 'cg_south_tree_2', x: -38.6, z: -61.35, rotY: -1.15, isPurple: false, scale: 0.64 },
    // Lot N-01 (CoinGecko) — West front entrance flanks (clears front doors, welcome mat & corner flags)
    { id: 'cg_west_tree_1', x: -48.95, z: -74.8, rotY: 0.52, isPurple: false, scale: 0.56 },
    { id: 'cg_west_tree_2', x: -48.95, z: -65.8, rotY: -0.74, isPurple: true, scale: 0.56 },
    // Shared Central Courtyard — staggered greenery keeping a wide walkable lane
    { id: 'courtyard_tree_1', x: -31.8, z: -74.0, rotY: 1.9, isPurple: false, scale: 0.54 },
    { id: 'courtyard_tree_2', x: -28.2, z: -66.8, rotY: -0.45, isPurple: true, scale: 0.54 },
    // Lot N-02 (Solana) — North sidewalk strip (west corner outside awning + compact trees with >1.2m clearance beneath 5.37m glass canopy)
    { id: 'sol_north_tree_1', x: -27.2, z: -79.25, rotY: 0.62, isPurple: true, scale: 0.56 },
    { id: 'sol_north_tree_2', x: -23.6, z: -79.45, rotY: 2.1, isPurple: false, scale: 0.44 },
    { id: 'sol_north_tree_3', x: -19.8, z: -79.45, rotY: -1.3, isPurple: true, scale: 0.44 },
    { id: 'sol_north_tree_4', x: -15.6, z: -79.45, rotY: 0.95, isPurple: false, scale: 0.44 },
  ];

  const treeMountHandles: Array<{ group: THREE.Group; isPurple: boolean; scale: number }> = [];
  const shrubTransforms: Array<{ matrix: THREE.Matrix4; colorHex: string }> = [];
  const bloomTransforms: Array<{ matrix: THREE.Matrix4; colorHex: string }> = [];
  const foliageDummy = new THREE.Object3D();
  const shrubGreenPalette = ['#3f9a44', '#52b247', '#2f823b', '#69c24f', '#46a34f'];
  const bloomPalette = ['#f9a8d4', '#fde047', '#c4b5fd', '#fff1f2', '#fbcfe8'];

  const populateAllTrees = () => {
    for (let i = 0; i < treeMountHandles.length; i++) {
      const h = treeMountHandles[i];
      if (options?.populateStylizedTree) {
        options.populateStylizedTree(h.group, h.isPurple, h.scale);
      } else {
        populateFallbackStylizedTree(h.group, h.isPurple, h.scale);
      }
    }
  };

  treePlanterSpecs.forEach((spec, idx) => {
    const planterGroup = new THREE.Group();
    planterGroup.name = `flagship_tree_planter_${spec.id}`;
    planterGroup.position.set(spec.x, FLAGSHIP_PAVILIONS_LAYOUT.surfaceY, spec.z);

    const plinth = new THREE.Mesh(treePlinthGeo, darkSteelMat);
    plinth.position.set(0, 0.04, 0);
    planterGroup.add(plinth);

    const body = new THREE.Mesh(treePlanterBodyGeo, limestoneMat);
    body.position.set(0, 0.27, 0);
    planterGroup.add(body);

    const rim = new THREE.Mesh(treePlanterRimGeo, limestoneRimMat);
    rim.position.set(0, 0.48, 0);
    planterGroup.add(rim);

    const soil = new THREE.Mesh(treePlanterSoilGeo, planterSoilMat);
    soil.position.set(0, 0.47, 0);
    planterGroup.add(soil);

    const treeMount = new THREE.Group();
    treeMount.name = `flagship_stylized_tree_${spec.id}`;
    treeMount.position.set(0, 0.46, 0);
    treeMount.rotation.y = spec.rotY;
    planterGroup.add(treeMount);
    treeMountHandles.push({ group: treeMount, isPurple: spec.isPurple, scale: spec.scale });

    // Understory ornamental foliage puffs & tiny blooms tucked into the 4 corners of each tree planter
    const corners: readonly [number, number][] = [
      [-0.42, -0.42],
      [0.42, -0.42],
      [-0.42, 0.42],
      [0.42, 0.42],
    ];
    corners.forEach(([cx, cz], cIdx) => {
      const s = 0.85 + (((idx * 7 + cIdx * 13) % 5) * 0.06);
      foliageDummy.position.set(
        spec.x + cx,
        FLAGSHIP_PAVILIONS_LAYOUT.surfaceY + 0.62,
        spec.z + cz,
      );
      foliageDummy.rotation.set(0, idx * 0.9 + cIdx * 1.3, 0);
      foliageDummy.scale.set(0.24 * s, 0.2 * s, 0.24 * s);
      foliageDummy.updateMatrix();
      shrubTransforms.push({
        matrix: foliageDummy.matrix.clone(),
        colorHex: shrubGreenPalette[(idx + cIdx) % shrubGreenPalette.length],
      });
    });

    landscapingGroup.add(planterGroup);
  });

  // Sculpted limestone hedge & blossom planter troughs linking the sidewalk trees cleanly
  const troughPlinthGeo = track(new THREE.BoxGeometry(1.92, 0.07, 0.72));
  const troughBodyGeo = track(new THREE.BoxGeometry(1.82, 0.34, 0.62));
  const troughRimGeo = track(new THREE.BoxGeometry(1.92, 0.06, 0.72));
  const troughSoilGeo = track(new THREE.BoxGeometry(1.66, 0.04, 0.48));

  const shrubTroughSpecs: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
    // CoinGecko North sidewalk troughs
    { x: -40.3, z: -79.3, rotY: 0 },
    { x: -36.2, z: -79.3, rotY: 0 },
    // CoinGecko South promenade trough
    { x: -41.2, z: -61.35, rotY: 0 },
    // Solana North sidewalk troughs
    { x: -25.4, z: -79.45, rotY: 0 },
    { x: -21.7, z: -79.45, rotY: 0 },
    { x: -17.7, z: -79.45, rotY: 0 },
  ];

  shrubTroughSpecs.forEach((tr, tIdx) => {
    const g = new THREE.Group();
    g.name = `flagship_shrub_trough_${tIdx}`;
    g.position.set(tr.x, FLAGSHIP_PAVILIONS_LAYOUT.surfaceY, tr.z);
    g.rotation.y = tr.rotY;

    const plinth = new THREE.Mesh(troughPlinthGeo, darkSteelMat);
    plinth.position.set(0, 0.035, 0);
    g.add(plinth);
    const body = new THREE.Mesh(troughBodyGeo, limestoneMat);
    body.position.set(0, 0.24, 0);
    g.add(body);
    const rim = new THREE.Mesh(troughRimGeo, limestoneRimMat);
    rim.position.set(0, 0.42, 0);
    g.add(rim);
    const soil = new THREE.Mesh(troughSoilGeo, planterSoilMat);
    soil.position.set(0, 0.42, 0);
    g.add(soil);
    landscapingGroup.add(g);

    for (let k = 0; k < 5; k++) {
      const ox = -0.68 + k * 0.34;
      const oz = (k % 2 === 0 ? 1 : -1) * 0.06;
      const sc = 0.88 + (((tIdx * 11 + k * 7) % 5) * 0.06);
      foliageDummy.position.set(
        tr.x + ox,
        FLAGSHIP_PAVILIONS_LAYOUT.surfaceY + 0.64,
        tr.z + oz,
      );
      foliageDummy.rotation.set(0.1 * (k % 3), tIdx * 0.7 + k * 1.1, 0);
      foliageDummy.scale.set(0.32 * sc, 0.28 * sc, 0.28 * sc);
      foliageDummy.updateMatrix();
      shrubTransforms.push({
        matrix: foliageDummy.matrix.clone(),
        colorHex: shrubGreenPalette[(tIdx + k) % shrubGreenPalette.length],
      });

      if (k % 2 === 0) {
        foliageDummy.position.set(
          tr.x + ox + (k === 2 ? 0 : 0.04),
          FLAGSHIP_PAVILIONS_LAYOUT.surfaceY + 0.86,
          tr.z - oz * 0.5,
        );
        foliageDummy.rotation.set(0, k * 1.4 + tIdx, 0);
        foliageDummy.scale.set(0.12, 0.1, 0.12);
        foliageDummy.updateMatrix();
        bloomTransforms.push({
          matrix: foliageDummy.matrix.clone(),
          colorHex: bloomPalette[(tIdx + k) % bloomPalette.length],
        });
      }
    }
  });

  if (shrubTransforms.length > 0) {
    const shrubGeo = track(new THREE.IcosahedronGeometry(1.0, 1));
    const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubLeafMat, shrubTransforms.length);
    shrubInst.name = 'flagship_planter_shrubs_instanced';
    const tmpColor = new THREE.Color();
    for (let i = 0; i < shrubTransforms.length; i++) {
      shrubInst.setMatrixAt(i, shrubTransforms[i].matrix);
      tmpColor.set(shrubTransforms[i].colorHex);
      shrubInst.setColorAt(i, tmpColor);
    }
    shrubInst.instanceMatrix.needsUpdate = true;
    if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
    shrubInst.computeBoundingSphere();
    landscapingGroup.add(shrubInst);
  }

  if (bloomTransforms.length > 0) {
    const bloomGeo = track(new THREE.DodecahedronGeometry(1.0, 0));
    const bloomInst = new THREE.InstancedMesh(bloomGeo, flowerBloomMat, bloomTransforms.length);
    bloomInst.name = 'flagship_planter_blooms_instanced';
    const tmpColor = new THREE.Color();
    for (let i = 0; i < bloomTransforms.length; i++) {
      bloomInst.setMatrixAt(i, bloomTransforms[i].matrix);
      tmpColor.set(bloomTransforms[i].colorHex);
      bloomInst.setColorAt(i, tmpColor);
    }
    bloomInst.instanceMatrix.needsUpdate = true;
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
    bloomInst.computeBoundingSphere();
    landscapingGroup.add(bloomInst);
  }

  populateAllTrees();

  const update = (timeSec: number, nightFactor01 = 0, duskDawnFactor01 = 0) => {
    const glowBoost = Math.max(nightFactor01, duskDawnFactor01 * 0.65);
    const pulse = 0.88 + 0.12 * Math.sin(timeSec * 2.4);

    cgFasciaMat.emissiveIntensity = (0.8 + glowBoost * 0.55) * pulse;
    solFasciaMat.emissiveIntensity = (0.84 + glowBoost * 0.58) * pulse;
    archSignMat.emissiveIntensity = (0.88 + glowBoost * 0.62) * pulse;
    cgBladeMat.emissiveIntensity = (0.82 + glowBoost * 0.68) * pulse;
    solBladeMat.emissiveIntensity = (0.86 + glowBoost * 0.72) * pulse;
    cgMuralPanoramicMat.emissiveIntensity = 0.22 + glowBoost * 0.46;
    solMuralMat.emissiveIntensity = 0.26 + glowBoost * 0.5;
    cgMatOverlayMat.opacity = 0.82 + 0.14 * Math.sin(timeSec * 2.8);
    solMatOverlayMat.opacity = 0.82 + 0.14 * Math.sin(timeSec * 2.8 + 1.2);
    warmBulbMat.emissiveIntensity = 1.05 + glowBoost * 1.25;
    cgAccentNeonMat.emissiveIntensity = 1.05 + glowBoost * 0.85;
    solAccentNeonMat.emissiveIntensity = 1.1 + glowBoost * 0.9;
    solVioletNeonMat.emissiveIntensity = 1.05 + glowBoost * 0.85;

    // Gentle fluttering street flags
    for (let i = 0; i < animatedFlags.length; i++) {
      const f = animatedFlags[i];
      f.banner.rotation.y = f.baseRotY + Math.sin(timeSec * 3.1 + f.phase) * 0.16;
    }

    // Gentle breeze sway on overhead festival pennants
    for (let i = 0; i < animatedPennants.length; i++) {
      const p = animatedPennants[i];
      p.mesh.rotation.z = Math.sin(timeSec * 3.4 + p.phase) * 0.18;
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
    refreshStylizedTrees: populateAllTrees,
    dispose,
  };
}
