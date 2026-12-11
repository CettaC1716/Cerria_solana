import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBlitzStrokeMesh } from './cerriaShadersAndAssets';
import { getGlobalMaxTextureAnisotropy, upgradeTextureFiltering } from './textureFiltering';
import {
  type CafeAssetStyler,
  makeRoundedBoxGeo,
} from './cerriaLShapedCafeAssets';
import {
  CASINO_BLACKJACK_TABLES,
  CASINO_CASHIER_BOOTH,
  CASINO_INTERIOR_BOUNDS,
  CASINO_LUXURY_BAR,
  CASINO_ROULETTE_TABLE,
  CASINO_SLOT_PLACEMENTS,
  CASINO_SLOT_CABINET_THEMES,
  type CasinoSlotCabinetTheme,
  getCasinoSlotCabinetTheme,
  getCasinoSlotGameVariantForPlacementId,
} from './cerriaGrandCasinoRules';
import { resolveAdaptiveProceduralTextureScale } from './cerriaPerfOptimizations';

// =============================================================================
// 1:1 PROCEDURAL CANVAS TEXTURES (SRGBColorSpace, Blueprint Palette & Detail)
// =============================================================================

export interface CasinoTexturePack {
  persianCarpet: THREE.CanvasTexture;
  carraraMarble: THREE.CanvasTexture;
  creamPanelWall: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  archedMirrorGlass: THREE.CanvasTexture;
  masonryCutaway: THREE.CanvasTexture;
  cofferedCeiling: THREE.CanvasTexture;
  blackjackFelt: THREE.CanvasTexture;
  rouletteFelt: THREE.CanvasTexture;
  rouletteWheelDisc: THREE.CanvasTexture;
  slotMarquee: THREE.CanvasTexture;
  slotUpperBonus: THREE.CanvasTexture;
  slotLowerReels: THREE.CanvasTexture;
  doorSunburstTympanum: THREE.CanvasTexture;
  mahoganyWood: THREE.CanvasTexture;
  slateMansard: THREE.CanvasTexture;
  giltFiligree: THREE.CanvasTexture;
  leatherTufted: THREE.CanvasTexture;
  allTextures: THREE.CanvasTexture[];
}

export interface CasinoWallSconceSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  nx: number;
  nz: number;
}

export const CASINO_WALL_SCONCE_SPECS: ReadonlyArray<CasinoWallSconceSpec> = [
  // North Wall right bay beside Luxury Bar
  { x: 9.0, y: 2.78, z: -6.83, rotY: 0, nx: 0, nz: 1 },
  // South Wall 4 Boiserie Sconce Bays
  { x: -8.27, y: 2.78, z: 6.83, rotY: Math.PI, nx: 0, nz: -1 },
  { x: -2.755, y: 2.78, z: 6.83, rotY: Math.PI, nx: 0, nz: -1 },
  { x: 2.755, y: 2.78, z: 6.83, rotY: Math.PI, nx: 0, nz: -1 },
  { x: 8.27, y: 2.78, z: 6.83, rotY: Math.PI, nx: 0, nz: -1 },
  // West & East Side Walls (6 sconces each flanking the 3 arched mirror bays)
  ...([-4.55, -0.55, 3.45] as const).flatMap((mz) =>
    ([-1.18, 1.18] as const).flatMap((sOff) => [
      { x: -9.83, y: 2.78, z: mz + sOff, rotY: Math.PI * 0.5, nx: 1, nz: 0 },
      { x: 9.83, y: 2.78, z: mz + sOff, rotY: -Math.PI * 0.5, nx: -1, nz: 0 },
    ]),
  ),
];

export const CASINO_CHANDELIER_SPECS: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  scale: number;
}> = [
  // Mounted dead-center on primary 8x6 ceiling beam intersections (dx = 2.5m, dz = 14/6 = 2.3333m)
  { x: 0.0, y: 5.10, z: 0.0, scale: 1.12 },
  { x: -5.0, y: 5.10, z: 0.0, scale: 0.84 },
  { x: 5.0, y: 5.10, z: 0.0, scale: 0.84 },
  { x: 0.0, y: 5.10, z: -14.0 / 3.0, scale: 0.74 },
];

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const texScale = resolveAdaptiveProceduralTextureScale({
    isSoftwareGl: false,
    deviceMemoryGb: nav?.deviceMemory,
    hardwareConcurrency: nav?.hardwareConcurrency,
  });
  const scaledW = Math.max(128, Math.round(w * texScale));
  const scaledH = Math.max(128, Math.round(h * texScale));
  const canvas = document.createElement('canvas');
  canvas.width = scaledW;
  canvas.height = scaledH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (texScale !== 1) {
      ctx.scale(scaledW / w, scaledH / h);
    }
    draw(ctx, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = repeatY === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  upgradeTextureFiltering(tex, getGlobalMaxTextureAnisotropy());
  return tex;
}

export function createCasinoTexturePack(): CasinoTexturePack {
  // 1. Seamless Plush Cut-Pile Ruby-Crimson Velvet Carpet w/ Woven Yarn Tufts, Gold Grid & 8-Petal Rosettes
  const persianCarpet = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#850d19';
    ctx.fillRect(0, 0, w, h);

    // Rich crushed velvet pile nap variation (visible plush depth under overhead point lights)
    for (let i = 0; i < 160; i++) {
      const px = (i * 83) % w;
      const py = (i * 149) % h;
      const rx = 20 + (i % 6) * 9;
      const g = ctx.createRadialGradient(px, py, 2, px, py, rx);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(182, 24, 34, 0.34)' : 'rgba(68, 5, 12, 0.34)');
      g.addColorStop(1, 'rgba(133, 13, 25, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - rx, py - rx, rx * 2, rx * 2);
    }

    // Fine directional woven warp/weft backing ribs so the plush pile reads unmistakably as fabric
    ctx.fillStyle = 'rgba(54, 4, 10, 0.16)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = 'rgba(196, 36, 46, 0.08)';
    for (let x = 0; x < w; x += 6) {
      ctx.fillRect(x, 0, 1, h);
    }

    // Dense cut-pile wool/velvet yarn tuft stippling (light tips + shadowed tuft roots)
    for (let i = 0; i < 9500; i++) {
      const tx = (i * 73 + (i % 17) * 3) % w;
      const ty = (i * 139 + (i % 13) * 5) % h;
      const mod = i % 5;
      ctx.fillStyle =
        mod === 0
          ? 'rgba(222, 48, 56, 0.24)'
          : mod === 1 || mod === 2
            ? 'rgba(46, 3, 9, 0.28)'
            : mod === 3
              ? 'rgba(156, 18, 28, 0.22)'
              : 'rgba(240, 192, 82, 0.11)';
      ctx.fillRect(tx, ty, 2.2, 1.8);
    }

    // Clean square tile framing matching reference luxury casino carpet (2x2 squares per 512px tile)
    const step = 256;
    ctx.strokeStyle = 'rgba(236, 188, 82, 0.56)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i <= w; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    for (let j = 0; j <= h; j += step) {
      ctx.beginPath();
      ctx.moveTo(0, j);
      ctx.lineTo(w, j);
      ctx.stroke();
    }

    // Subtle inner miter hairline inside each velvet carpet square
    ctx.strokeStyle = 'rgba(236, 188, 82, 0.26)';
    ctx.lineWidth = 1.4;
    for (let gy = 0; gy < h; gy += step) {
      for (let gx = 0; gx < w; gx += step) {
        ctx.strokeRect(gx + 14, gy + 14, step - 28, step - 28);
      }
    }

    // Warm antique-gold corner star pips at grid intersections
    for (let gy = 0; gy <= h; gy += step) {
      for (let gx = 0; gx <= w; gx += step) {
        ctx.fillStyle = 'rgba(244, 200, 96, 0.58)';
        ctx.beginPath();
        ctx.arc(gx, gy, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Center 8-petal floral gold rosette medallion inside each crimson velvet square
    const drawRosette = (cx: number, cy: number, radius: number) => {
      ctx.save();
      ctx.translate(cx, cy);

      // Soft deeper-crimson ring shadow behind medallion
      ctx.beginPath();
      ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(84, 8, 16, 0.38)';
      ctx.fill();

      // Warm outer gold circular medallion rim
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(240, 192, 84, 0.58)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 8 luminous gold petal outlines
      ctx.strokeStyle = 'rgba(246, 202, 98, 0.54)';
      ctx.fillStyle = 'rgba(176, 24, 36, 0.42)';
      ctx.lineWidth = 1.5;
      for (let p = 0; p < 8; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI) / 4);
        ctx.beginPath();
        ctx.ellipse(0, radius * 0.56, radius * 0.17, radius * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Inner medallion ring & center dot
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = '#a61422';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 202, 98, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.08, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(252, 218, 122, 0.72)';
      ctx.fill();

      ctx.restore();
    };

    for (let gy = 0; gy < h; gy += step) {
      for (let gx = 0; gx < w; gx += step) {
        drawRosette(gx + step * 0.5, gy + step * 0.5, 48);
      }
    }
  }, 11, 7);

  // 2. Soft Warm Veined Marble (used crisp on Bar/Cashier tops, and tinted dark slate on perimeter floor & dado)
  const carraraMarble = makeCanvasTex(512, 512, (ctx, w, h) => {
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#ddd5c7');
    base.addColorStop(0.5, '#d4cbbd');
    base.addColorStop(1, '#dad1c3');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Soft cloudy mineral patches
    for (let i = 0; i < 18; i++) {
      const cx = (i * 97) % w;
      const cy = (i * 151) % h;
      const r = 45 + (i % 5) * 18;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, 'rgba(128, 120, 110, 0.18)');
      g.addColorStop(1, 'rgba(128, 120, 110, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Primary diagonal warm-grey marble veins + fine secondary taupe wisps
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      let x = (i * 53) % w;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 12; s++) {
        x += Math.sin(i * 1.7 + s * 0.75) * 32 + 12;
        y = (s / 12) * h;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(98, 92, 86, 0.38)' : 'rgba(122, 115, 106, 0.28)';
      ctx.lineWidth = i % 4 === 0 ? 3.0 : 1.5;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(156, 134, 98, 0.24)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 38);
      ctx.bezierCurveTo(w * 0.35, i * 38 + 26, w * 0.68, i * 38 - 18, w, i * 38 + 10);
      ctx.stroke();
    }
  }, 3, 2);

  // 3. Rich Toasted Champagne-Gold & Warm Honey-Walnut Boiserie Wall Paneling w/ Gilded Filigree Molding
  const creamPanelWall = makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#a68258');
    grad.addColorStop(0.5, '#926f47');
    grad.addColorStop(1, '#765634');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm woven silk damask sheen variation
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(62, 38, 18, 0.12)' : 'rgba(242, 212, 160, 0.12)';
      ctx.fillRect((i * 89) % w, (i * 149) % h, 20, 12);
    }

    // Recessed walnut frame shadow & rich gilded brass molding lines
    ctx.strokeStyle = 'rgba(54, 30, 12, 0.52)';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = '#c89e42';
    ctx.lineWidth = 7;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.strokeStyle = '#75531a';
    ctx.lineWidth = 3;
    ctx.strokeRect(38, 38, w - 76, h - 76);
    ctx.strokeStyle = '#dab254';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(54, 54, w - 108, h - 108);

    // Gilded corner rosettes
    for (const [cx, cy] of [[68, 68], [w - 68, 68], [68, h - 68], [w - 68, h - 68]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#c89e42';
      ctx.fill();
      ctx.strokeStyle = '#6b4b15';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f0d07a';
      ctx.fill();
    }
  });

  // 3b. Warm Toasted Champagne Stucco Wall Texture (sculpted by localized wall sconces & golden cove glow)
  const wallPlaster = makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#b59268');
    grad.addColorStop(0.55, '#9e7a52');
    grad.addColorStop(1, '#825f3c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 240; i++) {
      const px = (i * 97) % w;
      const py = (i * 173) % h;
      const r = 18 + (i % 5) * 10;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(84, 52, 24, 0.12)' : 'rgba(246, 222, 178, 0.12)');
      g.addColorStop(1, 'rgba(158, 122, 82, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }, 6, 2);

  // 3c. Deep Evening Twilight Harbor French Glass Windows w/ Dark Mullions & Soft Interior Reflection
  const archedMirrorGlass = makeCanvasTex(256, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#101829');
    bg.addColorStop(0.48, '#1a273d');
    bg.addColorStop(0.70, '#222b3d');
    bg.addColorStop(1, '#111622');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Distant twilight harbor mist band along horizon
    const horizonGlow = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.78);
    horizonGlow.addColorStop(0, 'rgba(72, 108, 152, 0)');
    horizonGlow.addColorStop(0.5, 'rgba(84, 126, 176, 0.24)');
    horizonGlow.addColorStop(1, 'rgba(20, 28, 44, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, h * 0.56, w, h * 0.22);

    // Faint warm chandelier candle glint reflected in dark evening pane
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.28, 8, w * 0.5, h * 0.30, w * 0.65);
    glow.addColorStop(0, 'rgba(255, 212, 134, 0.28)');
    glow.addColorStop(0.5, 'rgba(218, 164, 86, 0.10)');
    glow.addColorStop(1, 'rgba(22, 32, 52, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle glass specular streak
    ctx.fillStyle = 'rgba(186, 214, 248, 0.10)';
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.72);
    ctx.lineTo(w * 0.78, h * 0.14);
    ctx.lineTo(w * 0.88, h * 0.19);
    ctx.lineTo(w * 0.22, h * 0.77);
    ctx.closePath();
    ctx.fill();

    // French window dark iron muntin bars (adds architectural depth)
    ctx.fillStyle = '#181c26';
    ctx.fillRect(w * 0.485, 0, w * 0.03, h);
    ctx.fillRect(0, h * 0.34, w, 6);
    ctx.fillRect(0, h * 0.64, w, 6);

    // Outer chamfered dark bronze-iron frame border
    ctx.strokeStyle = 'rgba(128, 114, 92, 0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  });

  // 3d. Architectural Cutaway Brick & Cut Stone Masonry Cross-Section (screen_07df789a.png)
  const masonryCutaway = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c8d79';
    ctx.fillRect(0, 0, w, h);
    const brickH = 24;
    const brickW = 64;
    for (let r = 0; r < h / brickH + 1; r++) {
      const off = (r % 2) * (brickW * 0.5);
      for (let c = -1; c <= w / brickW + 1; c++) {
        const bx = c * brickW + off;
        const by = r * brickH;
        ctx.fillStyle = (r + c) % 3 === 0 ? '#a85d47' : (r + c) % 2 === 0 ? '#96503c' : '#8a4836';
        ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      }
    }
  }, 1, 8);

  // 4. Warm Illuminated Champagne-Cream & Gilded Walnut Coffered Ceiling Tile (512x512 single-coffer, 8x6 grid locked 1:1 to 3D ceiling beams)
  const cofferedCeiling = makeCanvasTex(512, 512, (ctx, w, h) => {
    // Dark mahogany perimeter reveal matching 3D ceiling beams (covers beam seating edge cleanly)
    ctx.fillStyle = '#3a1914';
    ctx.fillRect(0, 0, w, h);

    const pad = 28;
    const sz = w - pad * 2;
    const cx = pad;
    const cy = pad;
    const mx = w * 0.5;
    const my = h * 0.5;

    // Softly recessed warm cream coffer bay with subtle edge shading under beams
    const bayGrad = ctx.createRadialGradient(mx, my, sz * 0.12, mx, my, sz * 0.72);
    bayGrad.addColorStop(0, '#f3e5c6');
    bayGrad.addColorStop(0.72, '#ead6ae');
    bayGrad.addColorStop(1, '#d8be8e');
    ctx.fillStyle = bayGrad;
    ctx.fillRect(cx, cy, sz, sz);

    // Crisp concentric gilded Beaux-Arts coffer moldings
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 10;
    ctx.strokeRect(cx + 14, cy + 14, sz - 28, sz - 28);

    ctx.strokeStyle = '#7d5620';
    ctx.lineWidth = 5;
    ctx.strokeRect(cx + 34, cy + 34, sz - 68, sz - 68);

    ctx.strokeStyle = '#dfb556';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx + 52, cy + 52, sz - 104, sz - 104);

    // Centered circular gilded ceiling medallion
    ctx.beginPath();
    ctx.arc(mx, my, 74, 0, Math.PI * 2);
    ctx.fillStyle = '#f6e8cc';
    ctx.fill();
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx, my, 38, 0, Math.PI * 2);
    ctx.strokeStyle = '#9c7428';
    ctx.lineWidth = 4;
    ctx.stroke();
  }, 8, 6);

  // 5. D-Shaped Green Baize Felt w/ BLACKJACK & BACCARAT + INSURANCE + 7 Boxes (1024x512, screen_68a3f939.png)
  const blackjackFelt = makeCanvasTex(1024, 512, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.16, 40, w * 0.5, h * 0.48, w * 0.58);
    grad.addColorStop(0, '#218250');
    grad.addColorStop(0.6, '#17663d');
    grad.addColorStop(1, '#0e4528');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle baize cloth texture speckles
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
    }

    // Dealer-top straight margin rule & left shoe / right discard mat markings
    ctx.strokeStyle = '#ecd67e';
    ctx.lineWidth = 4;
    ctx.strokeRect(56, 26, 98, 72);
    ctx.strokeRect(w - 154, 26, 98, 72);

    // Double arched gilded ribbons across the D-arc
    const arcY = 26;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w * 0.5, arcY, 278, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, arcY, 344, 0.06 * Math.PI, 0.94 * Math.PI);
    ctx.stroke();

    // Crisp Gold & Ivory Arched Table Rules Text
    ctx.fillStyle = '#fae58c';
    ctx.font = '900 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLACKJACK & BACCARAT · PAYS 3 TO 2', w * 0.5, 224);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px Georgia, serif';
    ctx.fillText('INSURANCE PAYS 2 TO 1', w * 0.5, 316);

    // 7 Player Betting Position Boxes arrayed evenly along outer crescent arc
    for (let i = 0; i < 7; i++) {
      const t = (i - 3) / 3.35;
      const ang = Math.PI * 0.5 + t * 1.02;
      const bx = w * 0.5 - Math.cos(ang) * 408;
      const by = arcY + Math.sin(ang) * 408;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang - Math.PI * 0.5);
      ctx.strokeStyle = '#f4e08a';
      ctx.lineWidth = 4;
      ctx.strokeRect(-28, -34, 56, 66);
      ctx.fillStyle = 'rgba(255, 248, 220, 0.14)';
      ctx.fillRect(-26, -32, 52, 62);
      ctx.fillStyle = '#fae58c';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(`P${i + 1}`, 0, 5);
      ctx.restore();
    }
  });

  // 6. European/American Roulette Felt Layout (1024x512, screen_3cc6b11f.png)
  const rouletteFelt = makeCanvasTex(1024, 512, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 50, w * 0.5, h * 0.5, w * 0.6);
    grad.addColorStop(0, '#1a7547');
    grad.addColorStop(1, '#104e2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Outer gilt table border
    ctx.strokeStyle = '#f0db86';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Top racetrack / chip rack & outside/inside header boxes (screen_3cc6b11f.png top view)
    ctx.strokeStyle = '#e7cf74';
    ctx.lineWidth = 3;
    ctx.strokeRect(112, 38, 680, 48);
    ctx.fillStyle = 'rgba(10, 45, 26, 0.45)';
    ctx.fillRect(114, 40, 676, 44);
    ctx.fillStyle = '#fae58c';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VOISINS DU ZERO  ·  TIERS DU CYLINDRE  ·  ORPHELINS', 452, 62);

    // Semi-rounded 0 & 00 green zero pockets on left
    const gridX = 148;
    const gridY = 104;
    const cellW = 62;
    const cellH = 84;
    const zeroW = 84;
    ctx.fillStyle = '#15803d';
    ctx.fillRect(gridX - zeroW, gridY, zeroW, cellH * 1.5);
    ctx.fillRect(gridX - zeroW, gridY + cellH * 1.5, zeroW, cellH * 1.5);
    ctx.strokeStyle = '#f0db86';
    ctx.lineWidth = 4;
    ctx.strokeRect(gridX - zeroW, gridY, zeroW, cellH * 1.5);
    ctx.strokeRect(gridX - zeroW, gridY + cellH * 1.5, zeroW, cellH * 1.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('0', gridX - zeroW * 0.5, gridY + cellH * 0.75);
    ctx.fillText('00', gridX - zeroW * 0.5, gridY + cellH * 2.25);

    // 12x3 Number Inside Bet Grid (1..36)
    const redNums = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    for (let col = 0; col < 12; col++) {
      for (let row = 0; row < 3; row++) {
        const num = col * 3 + (3 - row);
        const cx = gridX + col * cellW;
        const cy = gridY + row * cellH;
        ctx.fillStyle = redNums.has(num) ? '#a61b1b' : '#18181b';
        ctx.fillRect(cx + 3, cy + 3, cellW - 6, cellH - 6);
        ctx.strokeStyle = '#f0db86';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(cx, cy, cellW, cellH);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 26px sans-serif';
        ctx.fillText(String(num), cx + cellW * 0.5, cy + cellH * 0.52);
      }
    }

    // 2 TO 1 right column boxes
    const rightX = gridX + 12 * cellW;
    for (let row = 0; row < 3; row++) {
      const cy = gridY + row * cellH;
      ctx.fillStyle = 'rgba(15, 75, 44, 0.75)';
      ctx.fillRect(rightX + 2, cy + 2, 74, cellH - 4);
      ctx.strokeStyle = '#f0db86';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(rightX, cy, 78, cellH);
      ctx.fillStyle = '#fae58c';
      ctx.font = '900 18px sans-serif';
      ctx.fillText('2:1', rightX + 39, cy + cellH * 0.52);
    }

    // Outside Bet Dozens (1st 12, 2nd 12, 3rd 12) & Even-Money row
    const outY = gridY + 3 * cellH;
    const dozenW = (12 * cellW) / 3;
    const dozenLabels = ['1st 12', '2nd 12', '3rd 12'];
    for (let i = 0; i < 3; i++) {
      const bx = gridX + i * dozenW;
      ctx.fillStyle = 'rgba(14, 70, 42, 0.75)';
      ctx.fillRect(bx + 2, outY + 2, dozenW - 4, 52);
      ctx.strokeStyle = '#f0db86';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(bx, outY, dozenW, 56);
      ctx.fillStyle = '#fae58c';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(dozenLabels[i], bx + dozenW * 0.5, outY + 29);
    }

    const subY = outY + 56;
    const subW = (12 * cellW) / 6;
    const subLabels = ['1-18', 'EVEN', 'RED', 'BLACK', 'ODD', '19-36'];
    for (let i = 0; i < 6; i++) {
      const bx = gridX + i * subW;
      ctx.fillStyle = i === 2 ? '#991b1b' : i === 3 ? '#18181b' : 'rgba(14, 70, 42, 0.8)';
      ctx.fillRect(bx + 2, subY + 2, subW - 4, 54);
      ctx.strokeStyle = '#f0db86';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(bx, subY, subW, 58);
      if (i === 2 || i === 3) {
        // Classic Red & Black Casino Diamonds
        ctx.fillStyle = i === 2 ? '#dc2626' : '#09090b';
        ctx.strokeStyle = '#fae58c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(bx + subW * 0.5, subY + 10);
        ctx.lineTo(bx + subW * 0.5 + 24, subY + 29);
        ctx.lineTo(bx + subW * 0.5, subY + 48);
        ctx.lineTo(bx + subW * 0.5 - 24, subY + 29);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 20px sans-serif';
        ctx.fillText(subLabels[i], bx + subW * 0.5, subY + 30);
      }
    }
  });

  // 7. Precision 37-Pocket Roulette Wheel Rotor Disc (512x512, screen_3cc6b11f.png)
  const rouletteWheelDisc = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#4d2312';
    ctx.fillRect(0, 0, w, h);

    const wheelSeq = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
      5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
    ];
    const redSet = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const pockets = wheelSeq.length;

    for (let i = 0; i < pockets; i++) {
      const a0 = (i / pockets) * Math.PI * 2;
      const a1 = ((i + 1) / pockets) * Math.PI * 2;
      const num = wheelSeq[i];
      // Outer colored number track ring
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 244, a0, a1);
      ctx.closePath();
      ctx.fillStyle = num === 0 ? '#15803d' : redSet.has(num) ? '#b91c1c' : '#111827';
      ctx.fill();
      ctx.strokeStyle = '#e7c667';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Radial pocket numeral
      const midA = (a0 + a1) * 0.5;
      ctx.save();
      ctx.translate(cx + Math.cos(midA) * 212, cy + Math.sin(midA) * 212);
      ctx.rotate(midA + Math.PI * 0.5);
      ctx.fillStyle = '#fefce8';
      ctx.font = '900 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), 0, 0);
      ctx.restore();
    }

    // Inner brass pocket separator bezel
    ctx.beginPath();
    ctx.arc(cx, cy, 186, 0, Math.PI * 2);
    ctx.strokeStyle = '#f3d778';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Inner pocket divider ring + polished burled mahogany center cone
    const coneGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 148);
    coneGrad.addColorStop(0, '#854220');
    coneGrad.addColorStop(0.65, '#662f15');
    coneGrad.addColorStop(1, '#441d0b');
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.fillStyle = coneGrad;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#e7c667';
    ctx.stroke();

    // Brass spindle collar plate
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#d4af37';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();
  });

  // 8. Slot Machine Rounded JACKPOT Marquee (screen.png)
  const slotMarquee = makeCanvasTex(512, 224, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 18, w * 0.5, h * 0.5, w * 0.65);
    grad.addColorStop(0, '#9333ea');
    grad.addColorStop(0.55, '#581c87');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-18, -w * 0.6);
      ctx.lineTo(18, -w * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#4c1d95';
    ctx.font = '900 84px sans-serif';
    ctx.strokeText('JACKPOT', w * 0.5, h * 0.53);
    const textGrad = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.8);
    textGrad.addColorStop(0, '#fef9c3');
    textGrad.addColorStop(0.5, '#fde047');
    textGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = textGrad;
    ctx.fillText('JACKPOT', w * 0.5, h * 0.53);
  });

  // 9. Slot Upper Multi-Tier LED Bonus Screen (screen.png)
  const slotUpperBonus = makeCanvasTex(384, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3b0764');
    grad.addColorStop(0.55, '#4c1d95');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#581c87';
    ctx.fillRect(18, 18, w - 36, 46);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, 46);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MULTI-TIER 777 BONUS', w * 0.5, 42);

    const tiers = [
      { label: 'GRAND  50,000', col: '#fca5a5', border: '#ef4444', y: 80 },
      { label: 'MAJOR  10,000', col: '#fde047', border: '#f59e0b', y: 132 },
      { label: 'MINOR   2,500', col: '#7dd3fc', border: '#38bdf8', y: 184 },
    ];
    for (const t of tiers) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(24, t.y, w - 48, 42);
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 3;
      ctx.strokeRect(24, t.y, w - 48, 42);
      ctx.fillStyle = t.col;
      ctx.font = '900 22px sans-serif';
      ctx.fillText(t.label, w * 0.5, t.y + 22);
    }
  });

  // 10. Slot Lower 3-Reel Illuminated Curved Drum Display (screen.png)
  const slotLowerReels = makeCanvasTex(384, 192, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e1b4b');
    bg.addColorStop(0.5, '#312e81');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const reels = [
      { x: 22, topSym: '★', midSym: '7', botSym: '♦', midCol: '#ef4444' },
      { x: 140, topSym: '♦', midSym: '7', botSym: '★', midCol: '#ef4444' },
      { x: 258, topSym: '★', midSym: '7', botSym: '♦', midCol: '#ef4444' },
    ];
    for (const r of reels) {
      const reelGrad = ctx.createLinearGradient(0, 14, 0, h - 14);
      reelGrad.addColorStop(0, '#cbd5e1');
      reelGrad.addColorStop(0.22, '#fffbeb');
      reelGrad.addColorStop(0.5, '#ffffff');
      reelGrad.addColorStop(0.78, '#fef3c7');
      reelGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = reelGrad;
      ctx.fillRect(r.x, 14, 104, h - 28);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 5;
      ctx.strokeRect(r.x, 14, 104, h - 28);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#7c3aed';
      ctx.font = '900 28px serif';
      ctx.fillText(r.topSym, r.x + 52, 36);
      ctx.fillStyle = r.midCol;
      ctx.font = '900 76px serif';
      ctx.fillText(r.midSym, r.x + 52, h * 0.52);
      ctx.fillStyle = '#0284c7';
      ctx.font = '900 28px serif';
      ctx.fillText(r.botSym, r.x + 52, h - 34);
    }

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, h * 0.5);
    ctx.lineTo(w - 12, h * 0.5);
    ctx.stroke();
  });

  // 11. Arched Exit Door Golden Sunburst Tympanum (512x256, screen_61ebacc8.png)
  const doorSunburstTympanum = makeCanvasTex(512, 256, (ctx, w, h) => {
    const bg = ctx.createRadialGradient(w * 0.5, h, 20, w * 0.5, h, w * 0.52);
    bg.addColorStop(0, '#784617');
    bg.addColorStop(1, '#3b1c0c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h;
    for (let i = 0; i < 15; i++) {
      const a0 = Math.PI + (i / 15) * Math.PI;
      const a1 = a0 + 0.125;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, w * 0.47, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#ecd178' : '#c99c36';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 88, Math.PI, 0);
    ctx.fillStyle = '#b48628';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.48, Math.PI, 0);
    ctx.strokeStyle = '#f5dc82';
    ctx.lineWidth = 10;
    ctx.stroke();
  });

  // 12. Rich Polished Mahogany Wood Grain & Panel Depth (512x512)
  const mahoganyWood = makeCanvasTex(512, 512, (ctx, w, h) => {
    const base = ctx.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#522412');
    base.addColorStop(0.5, '#632c17');
    base.addColorStop(1, '#4a2010');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 7) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        w * 0.32,
        y + Math.sin(y * 0.15) * 6,
        w * 0.68,
        y - Math.cos(y * 0.12) * 6,
        w,
        y,
      );
      ctx.strokeStyle = y % 21 === 0 ? 'rgba(28, 10, 4, 0.44)' : 'rgba(130, 66, 34, 0.24)';
      ctx.lineWidth = y % 14 === 0 ? 3 : 1.5;
      ctx.stroke();
    }
  }, 2, 2);

  // 13. Second-Empire Charcoal Slate Mansard Tiles (512x512, screen_07df789a.png)
  const slateMansard = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#333b48';
    ctx.fillRect(0, 0, w, h);
    const rowH = 44;
    const colW = 48;
    for (let r = 0; r < h / rowH + 1; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= w / colW + 1; c++) {
        const tx = c * colW + offset;
        const ty = r * rowH;
        ctx.fillStyle = (r + c) % 3 === 0 ? '#3a4352' : '#2f3744';
        ctx.fillRect(tx + 2, ty + 2, colW - 4, rowH - 4);
        ctx.strokeStyle = '#1b202a';
        ctx.lineWidth = 3;
        ctx.strokeRect(tx, ty, colW, rowH);
      }
    }
  }, 6, 2);

  // 14. Gilded Baroque Scrollwork Filigree & Spandrel Ornament (512x128, screen_ba437caf.png)
  const giltFiligree = makeCanvasTex(512, 128, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#462210');
    bg.addColorStop(0.5, '#6a3a18');
    bg.addColorStop(1, '#3d1c0c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Upper & lower gilt molding rails
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(0, 4, w, 10);
    ctx.fillRect(0, h - 14, w, 10);

    // Repeating Baroque acanthus C-scrolls & rosette medallions
    for (let x = 32; x < w; x += 64) {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, h * 0.5, 24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x - 22, h * 0.45, 16, 0.2 * Math.PI, 1.5 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 22, h * 0.45, 16, -0.5 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, h * 0.5, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 4, 1);

  // 15. Supple Quilted Crimson-Ruby Casino Leather Upholstery (rich jewel-red contrast on emerald & walnut)
  const leatherTufted = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7c1120';
    ctx.fillRect(0, 0, w, h);

    const step = 64;
    // Soft padded cushion highlights inside each diamond quilt cell
    for (let y = 0; y <= h; y += step) {
      for (let x = 0; x <= w; x += step) {
        const g = ctx.createRadialGradient(x, y, 2, x, y, step * 0.45);
        g.addColorStop(0, 'rgba(176, 32, 52, 0.45)');
        g.addColorStop(1, 'rgba(66, 8, 16, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - step * 0.5, y - step * 0.5, step, step);
      }
    }

    // Subtle stitched diamond channel creases
    ctx.strokeStyle = 'rgba(42, 4, 10, 0.56)';
    ctx.lineWidth = 2.5;
    for (let i = -w; i <= w * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h, h);
      ctx.stroke();
    }

    // Subtle recessed oxblood & antique-bronze tuft buttons
    for (let y = 32; y < h; y += step) {
      for (let x = 32; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(32, 4, 8, 0.78)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 1.7, 0, Math.PI * 2);
        ctx.fillStyle = '#a37b3c';
        ctx.fill();
      }
    }
  }, 2, 2);

  return {
    persianCarpet,
    carraraMarble,
    creamPanelWall,
    wallPlaster,
    archedMirrorGlass,
    masonryCutaway,
    cofferedCeiling,
    blackjackFelt,
    rouletteFelt,
    rouletteWheelDisc,
    slotMarquee,
    slotUpperBonus,
    slotLowerReels,
    doorSunburstTympanum,
    mahoganyWood,
    slateMansard,
    giltFiligree,
    leatherTufted,
    allTextures: [
      persianCarpet,
      carraraMarble,
      creamPanelWall,
      wallPlaster,
      archedMirrorGlass,
      masonryCutaway,
      cofferedCeiling,
      blackjackFelt,
      rouletteFelt,
      rouletteWheelDisc,
      slotMarquee,
      slotUpperBonus,
      slotLowerReels,
      doorSunburstTympanum,
      mahoganyWood,
      slateMansard,
      giltFiligree,
      leatherTufted,
    ],
  };
}

export interface CasinoAtlasEntry {
  u0: number;
  v0: number;
  uW: number;
  vH: number;
  repeatX: number;
  repeatY: number;
  wrapRepeatX: boolean;
  wrapRepeatY: boolean;
}

export interface CasinoTextureAtlas {
  atlasTexture: THREE.CanvasTexture;
  entries: Map<THREE.Texture, CasinoAtlasEntry>;
}

export function createCasinoTextureAtlas(
  tex: CasinoTexturePack,
  maxAnisotropy = getGlobalMaxTextureAnisotropy(),
): CasinoTextureAtlas {
  const atlasSize = 2048;
  // 16px wrapped/clamped gutters per edge prevent inter-tile mipmap bleeding at steep camera angles
  const pad = 16;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = atlasSize;
  atlasCanvas.height = atlasSize;
  const ctx = atlasCanvas.getContext('2d');
  const entries = new Map<THREE.Texture, CasinoAtlasEntry>();

  const slots: Array<{
    texture: THREE.CanvasTexture;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    // Row 1 (y = 16, h = 352, 32px separation between tiles)
    { texture: tex.persianCarpet, x: 16, y: 16, w: 352, h: 352 },
    { texture: tex.carraraMarble, x: 400, y: 16, w: 352, h: 352 },
    { texture: tex.creamPanelWall, x: 784, y: 16, w: 352, h: 352 },
    { texture: tex.wallPlaster, x: 1168, y: 16, w: 352, h: 352 },
    { texture: tex.cofferedCeiling, x: 1552, y: 16, w: 352, h: 352 },

    // Row 2 (y = 400, h = 352)
    { texture: tex.mahoganyWood, x: 16, y: 400, w: 352, h: 352 },
    { texture: tex.slateMansard, x: 400, y: 400, w: 352, h: 352 },
    { texture: tex.rouletteWheelDisc, x: 784, y: 400, w: 352, h: 352 },
    { texture: tex.archedMirrorGlass, x: 1168, y: 400, w: 176, h: 352 },
    { texture: tex.masonryCutaway, x: 1376, y: 400, w: 256, h: 256 },
    { texture: tex.leatherTufted, x: 1664, y: 400, w: 256, h: 256 },

    // Row 3 (y = 784, h = 480)
    { texture: tex.blackjackFelt, x: 16, y: 784, w: 960, h: 480 },
    { texture: tex.rouletteFelt, x: 1008, y: 784, w: 960, h: 480 },

    // Row 4 (y = 1296, h = 256)
    { texture: tex.doorSunburstTympanum, x: 16, y: 1296, w: 512, h: 256 },
    { texture: tex.slotMarquee, x: 560, y: 1296, w: 512, h: 224 },
    { texture: tex.slotUpperBonus, x: 1104, y: 1296, w: 384, h: 256 },
    { texture: tex.slotLowerReels, x: 1520, y: 1296, w: 384, h: 192 },

    // Row 5 (y = 1584, h = 128)
    { texture: tex.giltFiligree, x: 16, y: 1584, w: 512, h: 128 },
  ];

  if (ctx) {
    ctx.clearRect(0, 0, atlasSize, atlasSize);
    for (const s of slots) {
      const src = s.texture.image as HTMLCanvasElement | undefined;
      if (!src) continue;
      const wrapSRepeat = s.texture.wrapS === THREE.RepeatWrapping;
      const wrapTRepeat = s.texture.wrapT === THREE.RepeatWrapping;

      ctx.save();
      ctx.beginPath();
      ctx.rect(s.x - pad, s.y - pad, s.w + pad * 2, s.h + pad * 2);
      ctx.clip();

      if (wrapSRepeat || wrapTRepeat) {
        const dxRange = wrapSRepeat ? [-1, 0, 1] : [0];
        const dyRange = wrapTRepeat ? [-1, 0, 1] : [0];
        for (const dy of dyRange) {
          for (const dx of dxRange) {
            ctx.drawImage(src, s.x + dx * s.w, s.y + dy * s.h, s.w, s.h);
          }
        }
      } else {
        const sw = src.width;
        const sh = src.height;
        ctx.drawImage(src, s.x, s.y, s.w, s.h);
        // Clamp-to-edge gutters (top, bottom, left, right, 4 corners)
        ctx.drawImage(src, 0, 0, sw, 1, s.x, s.y - pad, s.w, pad);
        ctx.drawImage(src, 0, sh - 1, sw, 1, s.x, s.y + s.h, s.w, pad);
        ctx.drawImage(src, 0, 0, 1, sh, s.x - pad, s.y, pad, s.h);
        ctx.drawImage(src, sw - 1, 0, 1, sh, s.x + s.w, s.y, pad, s.h);
        ctx.drawImage(src, 0, 0, 1, 1, s.x - pad, s.y - pad, pad, pad);
        ctx.drawImage(src, sw - 1, 0, 1, 1, s.x + s.w, s.y - pad, pad, pad);
        ctx.drawImage(src, 0, sh - 1, 1, 1, s.x - pad, s.y + s.h, pad, pad);
        ctx.drawImage(src, sw - 1, sh - 1, 1, 1, s.x + s.w, s.y + s.h, pad, pad);
      }
      ctx.restore();

      entries.set(s.texture, {
        u0: s.x / atlasSize,
        v0: 1.0 - (s.y + s.h) / atlasSize,
        uW: s.w / atlasSize,
        vH: s.h / atlasSize,
        repeatX: s.texture.repeat.x,
        repeatY: s.texture.repeat.y,
        wrapRepeatX: wrapSRepeat,
        wrapRepeatY: wrapTRepeat,
      });
    }
  }

  const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  atlasTexture.generateMipmaps = true;
  atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
  atlasTexture.magFilter = THREE.LinearFilter;
  atlasTexture.anisotropy = Math.max(1, Math.floor(maxAnisotropy));
  atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
  atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
  atlasTexture.needsUpdate = true;

  return { atlasTexture, entries };
}


// =============================================================================
// SHARED GEOMETRY / ASSET BUILDERS
// =============================================================================

function addPart(
  parent: THREE.Object3D,
  styler: CafeAssetStyler,
  geo: THREE.BufferGeometry,
  colorHex: string,
  x: number,
  y: number,
  z: number,
  strokeW = 0.004,
  opts?: Parameters<CafeAssetStyler['styleOpaque']>[4],
): THREE.Mesh {
  const m = new THREE.Mesh(geo);
  styler.styleOpaque(m, geo, colorHex, strokeW, opts);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/**
 * Shared Casino Service/Staff NPC Figure (Dealer, Bartender, Cashier Teller):
 * White dress shirt, tailored dark waistcoat/vest, crisp bowtie, subtle idle smile.
 */
export function buildCasinoStaffNpc(
  styler: CafeAssetStyler,
  role: 'dealer' | 'bartender' | 'cashier',
): THREE.Group {
  const g = new THREE.Group();
  const skinHex = role === 'bartender' ? '#f3c6a5' : role === 'cashier' ? '#eab696' : '#f1c2a0';
  const hairHex = role === 'bartender' ? '#2c1e16' : role === 'cashier' ? '#1c1917' : '#3a2518';
  const vestHex = role === 'dealer' ? '#1e2028' : role === 'bartender' ? '#2c1d18' : '#232736';

  // Trousers / Legs
  const legGeo = makeRoundedBoxGeo(0.11, 0.72, 0.12, 0.03, 1);
  addPart(g, styler, legGeo, '#18181f', -0.09, 0.36, 0, 0.004, { roughness: 0.75 });
  addPart(g, styler, legGeo, '#18181f', 0.09, 0.36, 0, 0.004, { roughness: 0.75 });

  // Torso (White Dress Shirt + Tailored Waistcoat + Bowtie)
  addPart(
    g,
    styler,
    makeRoundedBoxGeo(0.36, 0.48, 0.21, 0.05, 2),
    vestHex,
    0,
    0.96,
    0,
    0.005,
    { roughness: 0.62 },
  );
  // Crisp White Shirt Bib
  addPart(
    g,
    styler,
    new THREE.BoxGeometry(0.14, 0.36, 0.22),
    '#f8fafc',
    0,
    0.99,
    0.008,
    0,
    { roughness: 0.5 },
  );
  // Bowtie
  addPart(
    g,
    styler,
    new THREE.BoxGeometry(0.10, 0.04, 0.23),
    '#991b1b',
    0,
    1.16,
    0.012,
    0,
    { roughness: 0.4 },
  );

  // Arms in white rolled sleeves
  const armGeo = makeRoundedBoxGeo(0.09, 0.42, 0.10, 0.025, 1);
  const leftArm = addPart(g, styler, armGeo, '#f8fafc', -0.24, 0.96, 0.08, 0.004);
  leftArm.rotation.x = -0.45;
  const rightArm = addPart(g, styler, armGeo, '#f8fafc', 0.24, 0.96, 0.08, 0.004);
  rightArm.rotation.x = -0.45;

  // Head + Hair
  addPart(
    g,
    styler,
    new THREE.SphereGeometry(0.165, 14, 12),
    skinHex,
    0,
    1.39,
    0,
    0.005,
    { roughness: 0.55 },
  );
  addPart(
    g,
    styler,
    new THREE.SphereGeometry(0.174, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairHex,
    0,
    1.41,
    -0.015,
    0.004,
    { roughness: 0.7 },
  );
  // Eyes
  const eyeGeo = new THREE.SphereGeometry(0.018, 6, 6);
  addPart(g, styler, eyeGeo, '#111827', -0.055, 1.40, 0.148, 0);
  addPart(g, styler, eyeGeo, '#111827', 0.055, 1.40, 0.148, 0);

  return g;
}

// =============================================================================
// SHARED SMOOTH EXTRUDE / ARCH / LATHE HELPERS
// =============================================================================

function makeExtrudeTopMappedGeo(
  drawPlanXZ: (shape: THREE.Shape) => void,
  heightY: number,
  bevel = 0.015,
  bevelSegments = 4,
  curveSegments = 20,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  drawPlanXZ(shape);
  const innerDepth = Math.max(0.004, heightY - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: innerDepth,
    curveSegments,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const spanX = Math.max(1e-4, bb.max.x - bb.min.x);
  const spanZ = Math.max(1e-4, bb.max.z - bb.min.z);
  const pos = geo.getAttribute('position');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) - bb.min.x) / spanX;
    uvs[i * 2 + 1] = 1 - (pos.getZ(i) - bb.min.z) / spanZ;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function makeHalfArchGeo(width: number, radiusY: number, rectH = 0, curveSegments = 22): THREE.BufferGeometry {
  const hw = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(-hw, rectH);
  s.absarc(0, rectH, hw, Math.PI, 0, true);
  s.lineTo(hw, 0);
  s.closePath();
  // Scale vertically above rectH if radiusY !== hw
  const geo = new THREE.ShapeGeometry(s, curveSegments);
  const pos = geo.getAttribute('position');
  const totalH = Math.max(1e-4, rectH + radiusY);
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    let py = pos.getY(i);
    if (py > rectH && hw > 1e-4) {
      py = rectH + ((py - rectH) / hw) * radiusY;
      pos.setY(i, py);
    }
    uvs[i * 2] = px / width + 0.5;
    uvs[i * 2 + 1] = py / totalH;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeArchedRibbonExtrudeGeo(
  outerW: number,
  outerR: number,
  straightH: number,
  borderW: number,
  depthZ: number,
  bevel = 0.008,
): THREE.BufferGeometry {
  const ohw = outerW * 0.5;
  const ihw = Math.max(0.05, ohw - borderW);
  const s = new THREE.Shape();
  s.moveTo(-ohw, 0);
  s.lineTo(-ohw, straightH);
  s.absarc(0, straightH, ohw, Math.PI, 0, true);
  s.lineTo(ohw, 0);
  s.lineTo(ihw, 0);
  s.lineTo(ihw, straightH);
  s.absarc(0, straightH, ihw, 0, Math.PI, false);
  s.lineTo(-ihw, 0);
  s.closePath();

  const innerD = Math.max(0.004, depthZ - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth: innerD,
    curveSegments: 22,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -innerD * 0.5);
  if (Math.abs(outerR - ohw) > 0.002 && ohw > 1e-4) {
    const pos = geo.getAttribute('position');
    const ratio = outerR / ohw;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      if (py > straightH) {
        pos.setY(i, straightH + (py - straightH) * ratio);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

function makeFlutedColumnGeo(
  radiusBottom: number,
  radiusTop: number,
  height: number,
  fluteCount = 14,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, fluteCount * 6, 18, false);
  const pos = geo.getAttribute('position');
  const halfH = height * 0.5;
  const bandMargin = Math.min(0.11, height * 0.08);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const r = Math.hypot(px, pz);
    // Keep top/bottom caps & shaft ends un-fluted for authentic classical fillets
    if (r < 1e-4) continue;
    const distFromEnd = halfH - Math.abs(py);
    if (distFromEnd <= bandMargin) continue;
    const endFade = Math.min(1, (distFromEnd - bandMargin) / 0.08);
    const ang = Math.atan2(pz, px);
    const phase = ((ang / (Math.PI * 2)) * fluteCount) % 1;
    const u = phase < 0 ? phase + 1 : phase;
    // Semicircular concave flutes separated by crisp narrow fillets
    let groove = 0;
    if (u > 0.14 && u < 0.86) {
      const t = ((u - 0.14) / 0.72) * 2 - 1;
      groove = Math.sqrt(Math.max(0, 1 - t * t));
    }
    const depth = radiusBottom * 0.095 * groove * endFade;
    const scale = Math.max(0.2, (r - depth) / r);
    pos.setX(i, px * scale);
    pos.setZ(i, pz * scale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function makeWallMoldingProfileGeo(
  pointsZY: ReadonlyArray<[number, number]>,
  lengthX: number,
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) {
    s.lineTo(pointsZY[i][0], pointsZY[i][1]);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth: lengthX,
    bevelEnabled: false,
    curveSegments: 8,
  });
  // Extrude runs along +Z; rotate so profile depth projects into +Z, height is +Y, and length spans [-lengthX/2..+lengthX/2] along X
  geo.rotateY(-Math.PI * 0.5);
  geo.translate(lengthX * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

// =============================================================================
// BLUEPRINT #1 & #4: SINGLE-STORY LUXURY HALL + WALLS + PILASTERS + MANSARD CUTAWAY
// =============================================================================

export function buildCasinoSingleStoryCutawayHall(
  parent: THREE.Object3D,
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): void {
  const hall = new THREE.Group();
  hall.name = 'GrandCasinoSingleStoryShell';

  const W = 20.0; // [-10.0 .. +10.0]
  const D = 14.0; // [-7.0 .. +7.0]
  const wallH = 4.86;
  const ceilY = 5.18;

  // 1. Subfloor Plinth, Wider Polished Calacatta Marble Promenade & Mitered Inlaid Carpet Frame
  const carpetW = W - 2.1; // 17.9m -> leaves crisp ~1.05m marble promenade around all walls
  const carpetD = D - 1.9; // 12.1m -> leaves crisp ~0.95m marble promenade north/south
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(W + 1.45, 0.36, D + 1.45, 3, 0.04),
    '#2a2224',
    0,
    -0.20,
    0,
    0.004,
    { roughness: 0.84 },
  );
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(W + 0.14, 0.04, D + 0.14, 2, 0.015),
    '#cfc2ad',
    0,
    -0.015,
    0,
    0,
    { tex: tex.carraraMarble, tintTex: true, roughness: 0.22, clearcoat: 0.52 },
  );
  // Crisp Espresso-Walnut Outer Inlay & Polished Gold Inner Frame around Carpet
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(carpetW + 0.36, 0.020, carpetD + 0.36, 2, 0.006),
    '#4a2b1c',
    0,
    -0.002,
    0,
    0,
    { roughness: 0.26, clearcoat: 0.45 },
  );
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(carpetW + 0.14, 0.023, carpetD + 0.14, 2, 0.006),
    '#dfb656',
    0,
    0.0,
    0,
    0,
    { metalness: 0.84, roughness: 0.22 },
  );
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(carpetW, 0.026, carpetD, 2, 0.01),
    '#b81826',
    0,
    0.002,
    0,
    0,
    { tex: tex.persianCarpet, roughness: 1.0, metalness: 0, clearcoat: 0 },
  );
  // Grand Entry Runner linking North Mahogany Double Doors onto the Main Carpet
  const doorEntryX = CASINO_INTERIOR_BOUNDS.exitDoorX;
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(2.04, 0.022, 1.04, 2, 0.008),
    '#b8923e',
    doorEntryX,
    -0.001,
    -6.36,
    0,
    { metalness: 0.80, roughness: 0.26 },
  );
  addPart(
    hall,
    styler,
    new RoundedBoxGeometry(1.92, 0.025, 0.96, 2, 0.008),
    '#731018',
    doorEntryX,
    0.002,
    -6.36,
    0,
    { tex: tex.persianCarpet, roughness: 1.0, metalness: 0, clearcoat: 0 },
  );

  // 2. Sculpted Fluted Corinthian Pilasters, Paneled Dado, Arched Mirrors & 3-Arm Sconces (screen_61ebacc8.png)
  const pilasterRespondGeo = new RoundedBoxGeometry(0.42, 4.30, 0.10, 2, 0.016);
  const pedestalBaseGeo = new RoundedBoxGeometry(0.56, 0.14, 0.36, 3, 0.025);
  const pedestalBodyGeo = new RoundedBoxGeometry(0.48, 0.84, 0.30, 3, 0.022);
  const pedestalInsetGeo = new RoundedBoxGeometry(0.32, 0.56, 0.03, 2, 0.01);
  const pedestalCapGeo = new RoundedBoxGeometry(0.56, 0.10, 0.36, 3, 0.028);
  const pilasterBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.225, 0),
      new THREE.Vector2(0.225, 0.042),
      new THREE.Vector2(0.185, 0.072),
      new THREE.Vector2(0.202, 0.105),
      new THREE.Vector2(0.165, 0.145),
      new THREE.Vector2(0, 0.145),
    ],
    20,
  );
  const pilasterShaftGeo = makeFlutedColumnGeo(0.158, 0.142, 2.74, 14);
  const pilasterCollarGeo = new THREE.TorusGeometry(0.148, 0.019, 8, 20);
  const capitalBellGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.142, 0),
      new THREE.Vector2(0.158, 0.08),
      new THREE.Vector2(0.192, 0.20),
      new THREE.Vector2(0.235, 0.28),
      new THREE.Vector2(0, 0.29),
    ],
    18,
  );
  const acanthusLeafGeo = makeExtrudeTopMappedGeo((s) => {
    s.moveTo(-0.042, 0);
    s.quadraticCurveTo(-0.055, 0.08, -0.028, 0.15);
    s.quadraticCurveTo(0, 0.18, 0.028, 0.15);
    s.quadraticCurveTo(0.055, 0.08, 0.042, 0);
    s.closePath();
  }, 0.022, 0.006, 2, 10);
  acanthusLeafGeo.rotateX(Math.PI * 0.5);
  const voluteCurlGeo = new THREE.TorusGeometry(0.042, 0.018, 8, 14);
  const abacusSlabGeo = new RoundedBoxGeometry(0.52, 0.075, 0.44, 3, 0.022);
  const abacusBossGeo = new THREE.SphereGeometry(0.036, 10, 8);

  const buildPilaster = (px: number, pz: number, rotY: number) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    pg.rotation.y = rotY;
    // Dark Walnut-Burgundy Wall Pilaster Respond Backing Strip
    addPart(pg, styler, pilasterRespondGeo, '#2e1116', 0, 2.22, -0.01, 0.002, {
      tex: tex.wallPlaster,
      tintTex: true,
      roughness: 0.60,
    });
    // Stepped Nero-Marquina & Walnut Marble Pedestal w/ Framed Front Inset & Molded Cap
    addPart(pg, styler, pedestalBaseGeo, '#1b161a', 0, 0.07, 0.06, 0.002, {
      roughness: 0.28,
      clearcoat: 0.35,
    });
    addPart(pg, styler, pedestalBodyGeo, '#3f221d', 0, 0.54, 0.06, 0.002, {
      tex: tex.carraraMarble,
      tintTex: true,
      roughness: 0.28,
      clearcoat: 0.35,
    });
    addPart(pg, styler, pedestalInsetGeo, '#4e2920', 0, 0.54, 0.205, 0, {
      tex: tex.carraraMarble,
      tintTex: true,
      roughness: 0.24,
    });
    addPart(pg, styler, pedestalCapGeo, '#4f2a1d', 0, 1.01, 0.06, 0.002, { roughness: 0.38 });
    // Attic Base & Fluted Rich Walnut-Mahogany Shaft (warm architectural contrast against burgundy velvet)
    addPart(pg, styler, pilasterBaseGeo, '#592d1c', 0, 1.06, 0.09, 0.002, { roughness: 0.42 });
    addPart(pg, styler, pilasterShaftGeo, '#64331f', 0, 2.575, 0.09, 0.002, {
      tex: tex.mahoganyWood,
      tintTex: true,
      roughness: 0.40,
    });
    // Burnished Antique-Gold Collar & Carved Corinthian Capital
    const collar = addPart(pg, styler, pilasterCollarGeo, '#b38b34', 0, 3.95, 0.09, 0, {
      metalness: 0.86,
      roughness: 0.24,
    });
    collar.rotation.x = Math.PI * 0.5;
    addPart(pg, styler, capitalBellGeo, '#a47e2d', 0, 3.96, 0.09, 0, {
      roughness: 0.26,
      metalness: 0.80,
    });
    for (let li = 0; li < 6; li++) {
      const a = -Math.PI * 0.42 + (li / 5) * Math.PI * 0.84;
      const leaf = addPart(
        pg,
        styler,
        acanthusLeafGeo,
        '#c2993e',
        Math.sin(a) * 0.165,
        4.04,
        0.09 + Math.cos(a) * 0.165,
        0,
        { metalness: 0.84, roughness: 0.24 },
      );
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = a;
      leaf.rotation.x = 0.24;
    }
    for (const [vx, vz, ry] of [
      [-0.19, 0.24, 0.45],
      [0.19, 0.24, -0.45],
      [-0.19, -0.05, -0.45],
      [0.19, -0.05, 0.45],
    ] as [number, number, number][]) {
      const vc = addPart(pg, styler, voluteCurlGeo, '#cca54b', vx, 4.22, vz, 0, {
        metalness: 0.88,
        roughness: 0.22,
      });
      vc.rotation.y = ry;
    }
    addPart(pg, styler, abacusSlabGeo, '#4e271a', 0, 4.29, 0.09, 0.002, { roughness: 0.36 });
    addPart(pg, styler, abacusBossGeo, '#c2993e', 0, 4.29, 0.31, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
    hall.add(pg);
  };

  // Shared 3-Arm Curved Brass Sconce
  const sconceBackGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.055, 0.015),
      new THREE.Vector2(0.072, 0.055),
      new THREE.Vector2(0.050, 0.13),
      new THREE.Vector2(0, 0.17),
    ],
    14,
  );
  const sconceSideCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.03),
    new THREE.Vector3(0.06, -0.04, 0.08),
    new THREE.Vector3(0.11, 0.01, 0.11),
    new THREE.Vector3(0.12, 0.06, 0.11),
  ]);
  const sconceArmGeo = new THREE.TubeGeometry(sconceSideCurve, 12, 0.011, 8, false);
  const sconceMidCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.03),
    new THREE.Vector3(0, -0.03, 0.10),
    new THREE.Vector3(0, 0.05, 0.13),
  ]);
  const sconceMidArmGeo = new THREE.TubeGeometry(sconceMidCurve, 10, 0.011, 8, false);
  const sconceCandleGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.11, 10);
  const sconceFlameGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.022, 0.018),
      new THREE.Vector2(0.016, 0.045),
      new THREE.Vector2(0, 0.072),
    ],
    12,
  );

  const buildWallSconce = (sx: number, sy: number, sz: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = rotY;
    const back = addPart(sg, styler, sconceBackGeo, '#c2993b', 0, -0.06, 0.01, 0, {
      metalness: 0.82,
      roughness: 0.24,
    });
    back.rotation.x = Math.PI * 0.5;

    addPart(sg, styler, sconceArmGeo, '#c9a144', 0, 0, 0, 0, {
      metalness: 0.85,
      roughness: 0.22,
    });
    const leftArm = addPart(sg, styler, sconceArmGeo, '#c9a144', 0, 0, 0, 0, {
      metalness: 0.85,
      roughness: 0.22,
    });
    leftArm.scale.x = -1;
    addPart(sg, styler, sconceMidArmGeo, '#c9a144', 0, 0, 0, 0, {
      metalness: 0.85,
      roughness: 0.22,
    });

    for (const [bx, by, bz] of [[-0.12, 0.11, 0.11], [0, 0.10, 0.13], [0.12, 0.11, 0.11]] as [number, number, number][]) {
      addPart(sg, styler, sconceCandleGeo, '#f7efd8', bx, by, bz, 0);
      addPart(sg, styler, sconceFlameGeo, '#ffe9a3', bx, by + 0.055, bz, 0, {
        emissiveHex: '#ffc64d',
        emissiveIntensity: 1.48,
        roughness: 0.16,
      });
    }
    hall.add(sg);
  };

  // Sculpted Beaux-Arts Upper Velvet-Burgundy Boiserie Panel Bay & Dark Smoked Marble Dado Panel
  const buildWallBayPanel = (
    bx: number,
    bz: number,
    rotY: number,
    panelW: number,
    withDadoPanel = true,
  ) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    bg.rotation.y = rotY;
    // Upper Burgundy Velvet Boiserie Panel w/ Antique Bronze Molding Trim (y = 1.24 .. 4.18)
    addPart(
      bg,
      styler,
      new RoundedBoxGeometry(panelW, 2.86, 0.036, 2, 0.01),
      '#ffffff',
      0,
      2.68,
      0.016,
      0.002,
      { tex: tex.creamPanelWall, roughness: 0.62 },
    );
    if (withDadoPanel && panelW >= 0.55) {
      // Dark Smoked-Burgundy Marble Dado Panel Frame (y = 0.22 .. 0.90)
      addPart(
        bg,
        styler,
        new RoundedBoxGeometry(panelW * 0.88, 0.66, 0.042, 2, 0.012),
        '#472524',
        0,
        0.56,
        0.048,
        0.002,
        { tex: tex.carraraMarble, tintTex: true, roughness: 0.28, clearcoat: 0.36 },
      );
    }
    hall.add(bg);
  };

  // True Arched Window/Mirror Bays w/ Walnut Flanking Colonnettes, Archivolte & Scroll Crest (Twilight Harbor Glass)
  const mirrorOuterArchGeo = makeArchedRibbonExtrudeGeo(1.76, 0.88, 2.02, 0.11, 0.09, 0.016);
  const mirrorInnerGiltGeo = makeArchedRibbonExtrudeGeo(1.48, 0.74, 1.98, 0.08, 0.075, 0.012);
  const mirrorPaneGeo = makeHalfArchGeo(1.32, 0.66, 1.98, 24);
  const mirrorSillGeo = new RoundedBoxGeometry(1.88, 0.11, 0.17, 3, 0.028);
  const mirrorJambShaftGeo = makeFlutedColumnGeo(0.056, 0.050, 1.92, 10);
  const mirrorJambCapGeo = new RoundedBoxGeometry(0.16, 0.09, 0.14, 2, 0.02);
  const mirrorCrestShellGeo = makeHalfArchGeo(0.46, 0.20, 0.02, 14);
  const mirrorCrestScrollGeo = new THREE.TorusGeometry(0.095, 0.024, 8, 16, Math.PI * 1.45);
  const mirrorKeystoneGeo = new RoundedBoxGeometry(0.14, 0.20, 0.11, 3, 0.024);

  const buildArchedMirrorBay = (bx: number, bz: number, rotY: number) => {
    const mg = new THREE.Group();
    mg.position.set(bx, 0, bz);
    mg.rotation.y = rotY;
    // Surrounding Burgundy Velvet Boiserie Wall Bay Backing + Dark Walnut Dado Panel
    addPart(mg, styler, new RoundedBoxGeometry(2.08, 3.04, 0.032, 2, 0.01), '#ffffff', 0, 2.72, 0.014, 0.002, {
      tex: tex.creamPanelWall,
      roughness: 0.62,
    });
    addPart(mg, styler, new RoundedBoxGeometry(1.82, 0.68, 0.045, 2, 0.012), '#472524', 0, 0.56, 0.048, 0.002, {
      tex: tex.carraraMarble,
      tintTex: true,
      roughness: 0.28,
      clearcoat: 0.36,
    });
    // Molded Walnut Sill + Flanking Fluted Colonnettes
    addPart(mg, styler, mirrorSillGeo, '#4c2618', 0, 1.22, 0.055, 0.002, { roughness: 0.38 });
    for (const jx of [-0.82, 0.82]) {
      addPart(mg, styler, mirrorJambShaftGeo, '#5c2d1b', jx, 2.24, 0.065, 0.002, { roughness: 0.42 });
      addPart(mg, styler, mirrorJambCapGeo, '#a88130', jx, 3.24, 0.065, 0, {
        metalness: 0.82,
        roughness: 0.24,
      });
    }
    // Outer Walnut-Bronze Molded Archivolte + Inner Antique-Gilt Glazing Frame + Deep Twilight Glass
    addPart(mg, styler, mirrorOuterArchGeo, '#562a1a', 0, 1.27, 0.045, 0.002, { roughness: 0.40 });
    addPart(mg, styler, mirrorInnerGiltGeo, '#9e792c', 0, 1.27, 0.055, 0, {
      metalness: 0.82,
      roughness: 0.24,
    });
    addPart(mg, styler, mirrorPaneGeo, '#ffffff', 0, 1.27, 0.062, 0, {
      tex: tex.archedMirrorGlass,
      roughness: 0.08,
      metalness: 0.48,
      clearcoat: 0.90,
      emissiveHex: '#1f3252',
      emissiveIntensity: 0.22,
    });
    // Carved Gilded Baroque Arch Crown: Shell Crest + Keystone + Paired Scroll Volutes
    addPart(mg, styler, mirrorCrestShellGeo, '#b38c38', 0, 4.08, 0.068, 0, {
      metalness: 0.86,
      roughness: 0.24,
    });
    addPart(mg, styler, mirrorKeystoneGeo, '#a37d2f', 0, 4.09, 0.064, 0, {
      metalness: 0.84,
      roughness: 0.24,
    });
    for (const sx of [-0.22, 0.22]) {
      const sc = addPart(mg, styler, mirrorCrestScrollGeo, '#b38c38', sx, 4.10, 0.068, 0, {
        metalness: 0.86,
        roughness: 0.24,
      });
      sc.rotation.z = sx < 0 ? 0.5 : -2.6;
    }
    hall.add(mg);
  };

  // Profiled Extruded Classical Moldings (Dado Chair Rail + Overhanging Cyma Cornice)
  const dadoRailProfile: Array<[number, number]> = [
    [0.00, 0.00],
    [0.10, 0.00],
    [0.14, 0.03],
    [0.145, 0.065],
    [0.12, 0.09],
    [0.155, 0.115],
    [0.155, 0.135],
    [0.00, 0.135],
  ];
  const corniceProfile: Array<[number, number]> = [
    [0.00, 0.00],
    [0.16, 0.00],
    [0.20, 0.05],
    [0.24, 0.09],
    [0.32, 0.13],
    [0.37, 0.18],
    [0.38, 0.22],
    [0.00, 0.22],
  ];

  const doorMinX = CASINO_INTERIOR_BOUNDS.exitDoorX - 1.06;
  const doorMaxX = CASINO_INTERIOR_BOUNDS.exitDoorX + 1.06;
  const northLeftWallW = doorMinX - -(W * 0.5 + 0.2);
  const northRightWallW = W * 0.5 + 0.2 - doorMaxX;

  // Perimeter Walls + Profiled Marble Dado + Repeating Frieze + Dentil Course + Cyma Cornice
  const perimeterWalls: Array<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    isCutaway?: boolean;
    isNorthWall?: boolean;
  }> = [
    { x: 0, y: wallH * 0.5, z: -7.05, w: W + 0.4, h: wallH, d: 0.34, isNorthWall: true },
    { x: -10.05, y: wallH * 0.5, z: 0, w: 0.34, h: wallH, d: D + 0.4 },
    { x: 10.05, y: wallH * 0.5, z: 0, w: 0.34, h: wallH, d: D + 0.4 },
    { x: 0, y: wallH * 0.5, z: 7.05, w: W + 0.4, h: wallH, d: 0.34 },
  ];

  const dentilGeo = new RoundedBoxGeometry(0.11, 0.085, 0.12, 2, 0.015);
  const friezeCenterTex = tex.giltFiligree;

  for (const wSpec of perimeterWalls) {
    if (wSpec.isNorthWall) {
      // Cut physical North doorway opening [doorMinX..doorMaxX, y=0..2.66] + recessed upper header behind arch
      if (northLeftWallW > 0.1) {
        addPart(
          hall,
          styler,
          new RoundedBoxGeometry(northLeftWallW, wallH, wSpec.d, 2, 0.025),
          '#f4ecdb',
          (-(W * 0.5 + 0.2) + doorMinX) * 0.5,
          wallH * 0.5,
          wSpec.z,
          0.006,
          { tex: tex.wallPlaster, roughness: 0.62 },
        );
      }
      if (northRightWallW > 0.1) {
        addPart(
          hall,
          styler,
          new RoundedBoxGeometry(northRightWallW, wallH, wSpec.d, 2, 0.025),
          '#f4ecdb',
          (doorMaxX + (W * 0.5 + 0.2)) * 0.5,
          wallH * 0.5,
          wSpec.z,
          0.006,
          { tex: tex.wallPlaster, roughness: 0.62 },
        );
      }
      const headerY0 = 2.64;
      const headerH = wallH - headerY0;
      addPart(
        hall,
        styler,
        new RoundedBoxGeometry(doorMaxX - doorMinX + 0.04, headerH, 0.26, 2, 0.02),
        '#f4ecdb',
        (doorMinX + doorMaxX) * 0.5,
        headerY0 + headerH * 0.5,
        -7.09,
        0.004,
        { tex: tex.wallPlaster, roughness: 0.62 },
      );
    } else {
      addPart(
        hall,
        styler,
        new RoundedBoxGeometry(wSpec.w, wSpec.h, wSpec.d, 2, 0.025),
        wSpec.isCutaway ? '#d6c8ad' : '#f4ecdb',
        wSpec.x,
        wSpec.y,
        wSpec.z,
        0.006,
        {
          tex: wSpec.isCutaway ? tex.carraraMarble : tex.wallPlaster,
          roughness: wSpec.isCutaway ? 0.34 : 0.62,
        },
      );
    }
    if (!wSpec.isCutaway) {
      const isZWall = wSpec.w > wSpec.d;
      const wallSpan = isZWall ? wSpec.w - 0.2 : wSpec.d - 0.2;
      const innerFaceX = wSpec.x === 0 ? 0 : wSpec.x < 0 ? -9.88 : 9.88;
      const innerFaceZ = wSpec.z === 0 ? 0 : wSpec.z < 0 ? -6.88 : 6.88;
      const wallRotY =
        wSpec.x === 0
          ? wSpec.z > 0
            ? Math.PI
            : 0
          : wSpec.x < 0
            ? Math.PI * 0.5
            : -Math.PI * 0.5;

      // Split lower wall moldings cleanly around the North Wall Grand Exit Doorway
      const lowerSegments: Array<{ alongCoord: number; len: number }> = [];
      if (isZWall && wSpec.z < 0) {
        const wallLeft = -wallSpan * 0.5;
        const wallRight = wallSpan * 0.5;
        if (doorMinX > wallLeft + 0.1) {
          lowerSegments.push({
            alongCoord: (wallLeft + doorMinX) * 0.5,
            len: doorMinX - wallLeft,
          });
        }
        if (wallRight > doorMaxX + 0.1) {
          lowerSegments.push({
            alongCoord: (doorMaxX + wallRight) * 0.5,
            len: wallRight - doorMaxX,
          });
        }
      } else {
        lowerSegments.push({ alongCoord: 0, len: wallSpan });
      }

      for (const seg of lowerSegments) {
        const segX = isZWall ? seg.alongCoord : innerFaceX;
        const segZ = isZWall ? innerFaceZ : seg.alongCoord;

        // Stepped Dark Nero-Marquina Baseboard Skirting (0..0.14m) + Dark Smoked Dado Backing (0.14..0.98m)
        addPart(
          hall,
          styler,
          new RoundedBoxGeometry(
            isZWall ? seg.len : 0.11,
            0.14,
            isZWall ? 0.11 : seg.len,
            2,
            0.02,
          ),
          '#1b171b',
          segX,
          0.07,
          segZ,
          0,
          { roughness: 0.26, clearcoat: 0.42 },
        );
        addPart(
          hall,
          styler,
          new RoundedBoxGeometry(
            isZWall ? seg.len : 0.07,
            0.86,
            isZWall ? 0.07 : seg.len,
            2,
            0.016,
          ),
          '#3e201d',
          segX,
          0.57,
          segZ,
          0.002,
          { tex: tex.carraraMarble, tintTex: true, roughness: 0.28, clearcoat: 0.36 },
        );

        // Extruded Profiled Dark Walnut Dado Chair-Rail (0.98..1.115m)
        const rail = addPart(
          hall,
          styler,
          makeWallMoldingProfileGeo(dadoRailProfile, seg.len),
          '#4c2618',
          segX,
          0.98,
          segZ,
          0.002,
          { roughness: 0.36 },
        );
        rail.rotation.y = wallRotY;
      }

      // Stepped Dark Walnut Architrave Band (4.33..4.42m)
      addPart(
        hall,
        styler,
        new RoundedBoxGeometry(
          isZWall ? wallSpan : 0.18,
          0.09,
          isZWall ? 0.18 : wallSpan,
          2,
          0.018,
        ),
        '#4c2719',
        innerFaceX,
        4.375,
        innerFaceZ,
        0.002,
        { roughness: 0.42 },
      );

      // Gilded Baroque Acanthus Frieze segmented cleanly in ~4m bays
      const friezeSegs = isZWall ? 5 : 4;
      const segLen = wallSpan / friezeSegs;
      for (let si = 0; si < friezeSegs; si++) {
        const offset = -wallSpan * 0.5 + (si + 0.5) * segLen;
        addPart(
          hall,
          styler,
          new RoundedBoxGeometry(
            isZWall ? segLen - 0.02 : 0.21,
            0.25,
            isZWall ? 0.21 : segLen - 0.02,
            2,
            0.02,
          ),
          '#9c782d',
          isZWall ? offset : innerFaceX,
          4.545,
          isZWall ? innerFaceZ : offset,
          0,
          { tex: friezeCenterTex, roughness: 0.30, metalness: 0.72 },
        );
      }

      // Classical Dentil Molding Course underneath Overhanging Walnut Cornice (4.69m)
      const dentilCount = Math.floor(wallSpan / 0.26);
      for (let di = 0; di < dentilCount; di++) {
        const dOff = -wallSpan * 0.5 + (di + 0.5) * (wallSpan / dentilCount);
        const dent = addPart(
          hall,
          styler,
          dentilGeo,
          '#5b2e1c',
          isZWall ? dOff : wSpec.x < 0 ? -9.80 : 9.80,
          4.69,
          isZWall ? (wSpec.z < 0 ? -6.80 : 6.80) : dOff,
          0,
          { roughness: 0.42 },
        );
        dent.rotation.y = wallRotY;
      }

      // Extruded Overhanging Cyma-Recta Walnut Cornice Profile (4.72..4.94m)
      const cornice = addPart(
        hall,
        styler,
        makeWallMoldingProfileGeo(corniceProfile, wallSpan + 0.16),
        '#6a3a22',
        innerFaceX,
        4.72,
        innerFaceZ,
        0.002,
        { roughness: 0.36 },
      );
      cornice.rotation.y = wallRotY;

      // Recessed Warm Champagne-Gold LED Cove Light Strip tucked along cornice perimeter (+0 draw calls, baked)
      addPart(
        hall,
        styler,
        new RoundedBoxGeometry(
          isZWall ? wallSpan - 0.12 : 0.06,
          0.055,
          isZWall ? 0.06 : wallSpan - 0.12,
          1,
          0.01,
        ),
        '#fff2c4',
        isZWall ? 0 : wSpec.x < 0 ? -9.76 : 9.76,
        4.675,
        isZWall ? (wSpec.z < 0 ? -6.76 : 6.76) : 0,
        0,
        {
          emissiveHex: '#ffd778',
          emissiveIntensity: 1.45,
          roughness: 0.2,
        },
      );
    }
  }

  // North Wall Architectural Rhythm (Pilasters, Arched Twilight Window/Mirror Bays, Framed Bar Wing Panel, Exit Door)
  for (const px of [-9.65, -6.95, -4.25, -1.45, 1.35, 3.95, 8.35, 9.65]) {
    buildPilaster(px, -6.86, 0);
  }
  for (const mx of [-8.30, -5.60, -0.05, 2.65, 6.15]) {
    buildArchedMirrorBay(mx, -6.88, 0);
  }
  buildWallBayPanel(9.00, -6.88, 0, 0.80, true);
  buildWallSconce(9.00, 2.78, -6.83, 0);

  // Subtle North Wall Neon Accents (`7 7 7` above West Slot Bank + `JACKPOT` above East Slot Bank, baked at +0 draw calls)
  const addWallNeonSign = (
    cx: number,
    cy: number,
    cz: number,
    glyphs: ReadonlyArray<'7' | 'J' | 'A' | 'C' | 'K' | 'P' | 'O' | 'T'>,
    neonHex: string,
    emissiveHex: string,
    stepX: number,
  ) => {
    const signG = new THREE.Group();
    signG.position.set(cx, cy, cz);
    const barMat = { emissiveHex, emissiveIntensity: 0.96, roughness: 0.16 };
    const startX = -((glyphs.length - 1) * stepX) * 0.5;
    glyphs.forEach((ch, idx) => {
      const gx = startX + idx * stepX;
      const stroke = (x: number, y: number, w: number, h: number, rotZ = 0) => {
        const m = addPart(
          signG,
          styler,
          new RoundedBoxGeometry(w, h, 0.035, 2, 0.012),
          neonHex,
          gx + x,
          y,
          0,
          0,
          barMat,
        );
        if (rotZ !== 0) m.rotation.z = rotZ;
      };
      if (ch === '7') {
        stroke(0, 0.14, 0.22, 0.042);
        stroke(0.02, 0, 0.042, 0.30, -0.34);
      } else if (ch === 'J') {
        stroke(0.05, 0.02, 0.036, 0.26);
        stroke(0, -0.10, 0.14, 0.036);
        stroke(-0.06, -0.06, 0.036, 0.09);
      } else if (ch === 'A') {
        stroke(-0.05, 0, 0.036, 0.28, -0.20);
        stroke(0.05, 0, 0.036, 0.28, 0.20);
        stroke(0, -0.02, 0.12, 0.034);
      } else if (ch === 'C') {
        stroke(-0.06, 0, 0.036, 0.26);
        stroke(0, 0.12, 0.15, 0.036);
        stroke(0, -0.12, 0.15, 0.036);
      } else if (ch === 'K') {
        stroke(-0.06, 0, 0.036, 0.28);
        stroke(0.01, 0.05, 0.036, 0.16, -0.68);
        stroke(0.01, -0.05, 0.036, 0.16, 0.68);
      } else if (ch === 'P') {
        stroke(-0.06, 0, 0.036, 0.28);
        stroke(0, 0.12, 0.14, 0.036);
        stroke(0, 0.01, 0.14, 0.036);
        stroke(0.06, 0.065, 0.036, 0.13);
      } else if (ch === 'O') {
        stroke(-0.06, 0, 0.036, 0.26);
        stroke(0.06, 0, 0.036, 0.26);
        stroke(0, 0.12, 0.14, 0.036);
        stroke(0, -0.12, 0.14, 0.036);
      } else if (ch === 'T') {
        stroke(0, 0.12, 0.18, 0.038);
        stroke(0, -0.01, 0.036, 0.26);
      }
    });
    hall.add(signG);
  };
  addWallNeonSign(-6.95, 4.18, -6.78, ['7', '7', '7'], '#fecdd3', '#f43f5e', 0.42);
  addWallNeonSign(2.65, 4.18, -6.78, ['J', 'A', 'C', 'K', 'P', 'O', 'T'], '#fbcfe8', '#e879f9', 0.28);

  // South Wall Architectural Rhythm (Symmetrical 7-Bay Beaux-Arts Grand Salon: 8 Corinthian Pilasters, 3 Arched Twilight Bays, 4 Boiserie Sconce Bays)
  for (const px of [-9.65, -6.89, -4.13, -1.38, 1.38, 4.13, 6.89, 9.65]) {
    buildPilaster(px, 6.86, Math.PI);
  }
  for (const mx of [-5.51, 0.0, 5.51]) {
    buildArchedMirrorBay(mx, 6.88, Math.PI);
  }
  for (const bx of [-8.27, -2.755, 2.755, 8.27]) {
    buildWallBayPanel(bx, 6.88, Math.PI, 1.96, true);
    buildWallSconce(bx, 2.78, 6.83, Math.PI);
  }

  // Grand Mahogany Double Exit Door w/ True Arched Golden Sunburst Tympanum
  const doorG = new THREE.Group();
  doorG.position.set(CASINO_INTERIOR_BOUNDS.exitDoorX, 0, -6.83);
  // Recessed dark bronze-walnut shadow backing separated cleanly behind door leaves
  addPart(doorG, styler, new RoundedBoxGeometry(2.08, 2.66, 0.04, 2, 0.014), '#3d1c14', 0, 1.33, -0.06, 0.002);
  // Flanking dark walnut jambs (y = 0.03..2.59), transom lintel (y = 2.59..2.66) & threshold sill (y = 0..0.03)
  for (const jx of [-0.98, 0.98]) {
    addPart(doorG, styler, new RoundedBoxGeometry(0.18, 2.56, 0.20, 3, 0.025), '#522618', jx, 1.31, 0.02, 0.002);
  }
  addPart(doorG, styler, new RoundedBoxGeometry(2.20, 0.07, 0.22, 2, 0.016), '#522618', 0, 2.625, 0.03, 0.002);
  addPart(doorG, styler, new RoundedBoxGeometry(2.16, 0.03, 0.22, 2, 0.01), '#383034', 0, 0.015, 0.03, 0.002);
  addPart(
    doorG,
    styler,
    makeArchedRibbonExtrudeGeo(2.20, 0.94, 0.04, 0.24, 0.20, 0.02),
    '#522618',
    0,
    2.66,
    0.02,
    0.002,
  );
  const doorLeafGeo = new RoundedBoxGeometry(0.84, 2.54, 0.10, 3, 0.018);
  const doorPanelInsetGeo = new RoundedBoxGeometry(0.60, 0.96, 0.04, 3, 0.012);
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0.02),
    new THREE.Vector3(0, -0.10, 0.075),
    new THREE.Vector3(0, 0.10, 0.075),
    new THREE.Vector3(0, 0.14, 0.02),
  ]);
  const doorHandleGeo = new THREE.TubeGeometry(handleCurve, 14, 0.016, 8, false);

  // Center Mahogany Astragal Meeting Strip
  addPart(doorG, styler, new RoundedBoxGeometry(0.06, 2.54, 0.06, 2, 0.012), '#461e0f', 0, 1.30, 0.045, 0.002, {
    tex: tex.mahoganyWood,
    roughness: 0.40,
  });

  for (const side of [-0.45, 0.45]) {
    addPart(doorG, styler, doorLeafGeo, '#542614', side, 1.30, 0.055, 0.004, {
      tex: tex.mahoganyWood,
      roughness: 0.38,
      clearcoat: 0.34,
    });
    addPart(doorG, styler, doorPanelInsetGeo, '#6a321a', side, 1.90, 0.10, 0.002, {
      tex: tex.mahoganyWood,
      roughness: 0.35,
    });
    addPart(doorG, styler, doorPanelInsetGeo, '#6a321a', side, 0.76, 0.10, 0.002, {
      tex: tex.mahoganyWood,
      roughness: 0.35,
    });
    addPart(
      doorG,
      styler,
      doorHandleGeo,
      '#e7c667',
      side > 0 ? 0.12 : -0.12,
      1.14,
      0.105,
      0,
      { metalness: 0.88, roughness: 0.20 },
    );
  }
  const tympanumGeo = makeHalfArchGeo(1.74, 0.74, 0.02, 24);
  addPart(doorG, styler, tympanumGeo, '#ffffff', 0, 2.70, 0.06, 0.002, {
    tex: tex.doorSunburstTympanum,
    roughness: 0.30,
    metalness: 0.45,
  });
  addPart(
    doorG,
    styler,
    new THREE.TorusGeometry(0.87, 0.04, 10, 26, Math.PI),
    '#d4af37',
    0,
    2.71,
    0.07,
    0.002,
    { metalness: 0.84, roughness: 0.22 },
  );
  hall.add(doorG);

  // West & East Side Walls: 4 Corinthian Pilasters + 3 Arched Mirror Bays + Flanking Framed Panels & Sconces
  for (const pz of [-6.55, -2.55, 1.45, 5.45]) {
    buildPilaster(-9.86, pz, Math.PI * 0.5);
    buildPilaster(9.86, pz, -Math.PI * 0.5);
  }
  for (const mz of [-4.55, -0.55, 3.45]) {
    buildArchedMirrorBay(-9.88, mz, Math.PI * 0.5);
    buildArchedMirrorBay(9.88, mz, -Math.PI * 0.5);
    // Flanking Framed Cream & Gilt Panels + Centered 3-Arm Brass Sconces (exact screen_61ebacc8.png bay rhythm)
    for (const sOff of [-1.18, 1.18]) {
      buildWallBayPanel(-9.88, mz + sOff, Math.PI * 0.5, 0.72, true);
      buildWallBayPanel(9.88, mz + sOff, -Math.PI * 0.5, 0.72, true);
      buildWallSconce(-9.83, 2.78, mz + sOff, Math.PI * 0.5);
      buildWallSconce(9.83, 2.78, mz + sOff, -Math.PI * 0.5);
    }
  }
  // Cutaway front-end wall bays (+5.45 .. +6.90)
  buildWallBayPanel(-9.88, 6.18, Math.PI * 0.5, 0.96, true);
  buildWallBayPanel(9.88, 6.18, -Math.PI * 0.5, 0.96, true);

  // 3. Exact 8x6 Coffered Ceiling (`y = 5.18m`) + 1:1 Grid-Locked Mahogany Beams + Slate Mansard Rim
  // Use exact BoxGeometry(W, 0.22, D) so bottom-face UVs map 100% linearly across [-W/2..+W/2] x [-D/2..+D/2]
  addPart(
    hall,
    styler,
    new THREE.BoxGeometry(W, 0.22, D),
    '#ffffff',
    0,
    ceilY,
    0,
    0,
    { tex: tex.cofferedCeiling, roughness: 0.56 },
  );
  // 3D mahogany beams placed on EVERY interior seam of the exact 8x6 coffer grid (dx = W/8 = 2.5m, dz = D/6 = 2.3333m)
  // Cross-beams sit 8mm higher than longitudinal beams to eliminate coplanar z-fighting at intersections
  const cofferCols = 8;
  const cofferRows = 6;
  const cofferDx = W / cofferCols;
  const cofferDz = D / cofferRows;
  for (let ix = 1; ix < cofferCols; ix++) {
    const bx = -W * 0.5 + ix * cofferDx;
    addPart(
      hall,
      styler,
      new RoundedBoxGeometry(0.22, 0.145, D - 0.16, 1, 0.02),
      '#351613',
      bx,
      ceilY - 0.132,
      0,
      0,
    );
  }
  for (let iz = 1; iz < cofferRows; iz++) {
    const bz = -D * 0.5 + iz * cofferDz;
    addPart(
      hall,
      styler,
      new RoundedBoxGeometry(W - 0.16, 0.13, 0.22, 1, 0.02),
      '#351613',
      0,
      ceilY - 0.125,
      bz,
      0,
    );
  }

  const mansardSpecs: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; rx?: number; rz?: number }> = [
    { x: 0, y: 5.58, z: -7.55, w: W + 1.8, h: 1.55, d: 1.15, rx: 0.35 },
    { x: 0, y: 5.58, z: 7.55, w: W + 1.8, h: 1.55, d: 1.15, rx: -0.35 },
    { x: -10.55, y: 5.58, z: 0, w: 1.15, h: 1.55, d: D + 1.8, rz: -0.35 },
    { x: 10.55, y: 5.58, z: 0, w: 1.15, h: 1.55, d: D + 1.8, rz: 0.35 },
  ];
  for (const ms of mansardSpecs) {
    const slab = addPart(
      hall,
      styler,
      new RoundedBoxGeometry(ms.w, ms.h, ms.d, 2, 0.04),
      '#343c49',
      ms.x,
      ms.y,
      ms.z,
      0.006,
      { tex: tex.slateMansard, roughness: 0.72 },
    );
    if (ms.rx) slab.rotation.x = ms.rx;
    if (ms.rz) slab.rotation.z = ms.rz;
  }

  parent.add(hall);
}

// =============================================================================
// BLUEPRINT #3: GRAND ORNATE CRYSTAL CHANDELIER (160cm D x 180cm H, 1:1 Sculpted)
// =============================================================================

export interface ChandelierGeoPack {
  rosetteGeo: THREE.BufferGeometry;
  chainLinkGeo: THREE.BufferGeometry;
  crownRingGeo: THREE.BufferGeometry;
  balusterStemGeo: THREE.BufferGeometry;
  mainRingGeo: THREE.BufferGeometry;
  crystalBasinGeo: THREE.BufferGeometry;
  armGeo: THREE.BufferGeometry;
  bobecheGeo: THREE.BufferGeometry;
  candleGeo: THREE.BufferGeometry;
  flameGeo: THREE.BufferGeometry;
  swagArcGeo: THREE.BufferGeometry;
  pendeloqueGeo: THREE.BufferGeometry;
  finialBallGeo: THREE.BufferGeometry;
}

export function createChandelierGeoPack(): ChandelierGeoPack {
  const rosetteGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.92, 0),
      new THREE.Vector2(0.90, 0.03),
      new THREE.Vector2(0.76, 0.055),
      new THREE.Vector2(0.55, 0.068),
      new THREE.Vector2(0.28, 0.09),
      new THREE.Vector2(0.11, 0.12),
      new THREE.Vector2(0, 0.13),
    ],
    28,
  );
  rosetteGeo.rotateX(Math.PI);

  const chainLinkGeo = new THREE.TorusGeometry(0.034, 0.011, 8, 14);
  const crownRingGeo = new THREE.TorusGeometry(0.24, 0.028, 10, 24);
  const balusterStemGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.74),
      new THREE.Vector2(0.160, -0.70),
      new THREE.Vector2(0.072, -0.58),
      new THREE.Vector2(0.135, -0.46),
      new THREE.Vector2(0.145, -0.34),
      new THREE.Vector2(0.062, -0.19),
      new THREE.Vector2(0.115, -0.09),
      new THREE.Vector2(0.055, -0.02),
      new THREE.Vector2(0, 0),
    ],
    20,
  );
  const mainRingGeo = new THREE.TorusGeometry(0.68, 0.034, 10, 32);
  // Closed solid bottom-to-top Lathe profile so outer crystal basin & inner rim both have strictly outward normals
  const crystalBasinGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.28),
      new THREE.Vector2(0.09, -0.27),
      new THREE.Vector2(0.20, -0.24),
      new THREE.Vector2(0.40, -0.17),
      new THREE.Vector2(0.56, -0.08),
      new THREE.Vector2(0.64, 0),
      new THREE.Vector2(0.58, 0.015),
      new THREE.Vector2(0.38, -0.12),
      new THREE.Vector2(0, -0.21),
    ],
    24,
  );

  // Gracefully S-curved Gilt Brass Arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.24, 0.24),
    new THREE.Vector3(0, -1.32, 0.44),
    new THREE.Vector3(0, -1.25, 0.65),
    new THREE.Vector3(0, -1.12, 0.74),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 18, 0.016, 8, false);
  const bobecheGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.026, 0.005),
      new THREE.Vector2(0.058, 0.024),
      new THREE.Vector2(0.062, 0.034),
      new THREE.Vector2(0, 0.034),
    ],
    14,
  );
  const candleGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.13, 10);
  const flameGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.024, 0.020),
      new THREE.Vector2(0.018, 0.050),
      new THREE.Vector2(0, 0.078),
    ],
    12,
  );

  // Curved Crystal Strand Swag connecting Crown -> Outer Brass Ring
  const swagCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.44, 0.24),
    new THREE.Vector3(0, -0.78, 0.36),
    new THREE.Vector3(0, -1.10, 0.56),
    new THREE.Vector3(0, -1.18, 0.68),
  ]);
  const swagArcGeo = new THREE.TubeGeometry(swagCurve, 16, 0.011, 6, false);

  // Faceted Crystal Pendeloque Teardrop (bottom-to-top for outward normals)
  const pendeloqueGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.125),
      new THREE.Vector2(0.028, -0.10),
      new THREE.Vector2(0.036, -0.06),
      new THREE.Vector2(0.014, -0.02),
      new THREE.Vector2(0, 0),
    ],
    8,
  );
  const finialBallGeo = new THREE.SphereGeometry(0.095, 16, 12);

  return {
    rosetteGeo,
    chainLinkGeo,
    crownRingGeo,
    balusterStemGeo,
    mainRingGeo,
    crystalBasinGeo,
    armGeo,
    bobecheGeo,
    candleGeo,
    flameGeo,
    swagArcGeo,
    pendeloqueGeo,
    finialBallGeo,
  };
}

export function buildGrandOrnateChandelier(
  styler: CafeAssetStyler,
  scale = 1.0,
  sharedPack?: ChandelierGeoPack,
): THREE.Group {
  const ch = new THREE.Group();
  ch.name = 'GrandOrnateCrystalChandelier';
  const geo = sharedPack ?? createChandelierGeoPack();

  addPart(ch, styler, geo.rosetteGeo, '#d4af52', 0, 0.02, 0, 0, {
    roughness: 0.30,
    metalness: 0.72,
  });
  // Interlocking Brass Chain Links from Rosette -> Crown Tier
  for (let li = 0; li < 6; li++) {
    const link = addPart(ch, styler, geo.chainLinkGeo, '#bf963c', 0, -0.11 - li * 0.055, 0, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
    if (li % 2 === 1) link.rotation.y = Math.PI * 0.5;
  }

  addPart(ch, styler, geo.crownRingGeo, '#c9a144', 0, -0.44, 0, 0, {
    metalness: 0.86,
    roughness: 0.22,
  }).rotation.x = Math.PI * 0.5;
  addPart(ch, styler, geo.balusterStemGeo, '#fff6dc', 0, -0.44, 0, 0, {
    roughness: 0.12,
    clearcoat: 0.92,
    emissiveHex: '#ffe39e',
    emissiveIntensity: 0.42,
  });

  addPart(ch, styler, geo.mainRingGeo, '#c9a144', 0, -1.18, 0, 0, {
    metalness: 0.88,
    roughness: 0.20,
  }).rotation.x = Math.PI * 0.5;
  addPart(ch, styler, geo.crystalBasinGeo, '#fff4d6', 0, -1.18, 0, 0, {
    roughness: 0.14,
    clearcoat: 0.92,
    emissiveHex: '#ffd984',
    emissiveIntensity: 0.48,
  });

  const armCount = 12;
  for (let i = 0; i < armCount; i++) {
    const a = (i / armCount) * Math.PI * 2;
    const armGrp = new THREE.Group();
    armGrp.rotation.y = a;

    addPart(armGrp, styler, geo.armGeo, '#c9a144', 0, 0, 0, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
    addPart(armGrp, styler, geo.bobecheGeo, '#d7b256', 0, -1.12, 0.74, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
    addPart(armGrp, styler, geo.candleGeo, '#faf2dc', 0, -1.03, 0.74, 0);
    addPart(armGrp, styler, geo.flameGeo, '#ffe18c', 0, -0.96, 0.74, 0, {
      emissiveHex: '#ffc54d',
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });
    addPart(armGrp, styler, geo.swagArcGeo, '#fff7e2', 0, 0, 0, 0, {
      emissiveHex: '#ffe7a6',
      emissiveIntensity: 0.42,
      roughness: 0.12,
    });
    addPart(armGrp, styler, geo.pendeloqueGeo, '#fff8e8', 0, -1.14, 0.74, 0, {
      emissiveHex: '#ffe29c',
      emissiveIntensity: 0.48,
      roughness: 0.1,
    });
    ch.add(armGrp);
  }

  addPart(ch, styler, geo.finialBallGeo, '#fff5dc', 0, -1.53, 0, 0, {
    emissiveHex: '#ffd984',
    emissiveIntensity: 0.48,
    roughness: 0.1,
  });

  ch.scale.setScalar(scale);
  return ch;
}

// =============================================================================
// BLUEPRINT #2: CASHIER CAGE & CHIP EXCHANGE BOOTH (350cm W x 280cm H, 1:1 Sculpted)
// =============================================================================

export function buildCashierCageBooth(
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CashierCageChipExchangeBooth';

  const W = 3.55;
  const H = 2.82;
  const D = 2.25;
  const frontZ = D * 0.5 - 0.18;

  // 1. Interior Floor & Stepped Lower Mahogany Enclosure Sides/Back (0..1.05m solid base + open upper side security grilles)
  const boothFloorZMin = -D * 0.5 + 0.07;
  const boothFloorZMax = frontZ - 0.24;
  addPart(g, styler, new RoundedBoxGeometry(W - 0.16, 0.04, boothFloorZMax - boothFloorZMin, 2, 0.015), '#3a2216', 0, 0.02, (boothFloorZMin + boothFloorZMax) * 0.5, 0.003);
  addPart(g, styler, new RoundedBoxGeometry(W + 0.16, H, 0.14, 2, 0.02), '#4d2312', 0, H * 0.5, -D * 0.5, 0.005, {
    tex: tex.mahoganyWood,
    roughness: 0.42,
  });
  const sideWainscotZMin = -D * 0.5 + 0.07;
  const sideWainscotZMax = frontZ - 0.24;
  const sideWainscotLen = sideWainscotZMax - sideWainscotZMin;
  const sideWainscotMidZ = (sideWainscotZMin + sideWainscotZMax) * 0.5;
  const sideSillZMax = D * 0.5 - 0.47;
  const sideSillZMin = -D * 0.5 + 0.07;
  // Left & Right Side Lower Mahogany Wainscots + Secure Side Door Pilasters
  for (const side of [-1, 1]) {
    const sx = side * (W * 0.5);
    addPart(g, styler, new RoundedBoxGeometry(0.16, 1.04, sideWainscotLen, 3, 0.02), '#4d2312', sx, 0.52, sideWainscotMidZ, 0.004, {
      tex: tex.mahoganyWood,
      roughness: 0.42,
    });
    // Side Carrara Marble Sill Ledge abutting front marble ledge cleanly
    addPart(g, styler, new RoundedBoxGeometry(0.28, 0.08, sideSillZMax - sideSillZMin, 3, 0.02), '#f4f0e8', sx, 1.08, (sideSillZMin + sideSillZMax) * 0.5, 0.003, {
      tex: tex.carraraMarble,
      roughness: 0.22,
      clearcoat: 0.48,
    });
    // Side Upper Corner Posts & Gilded Filigree Transom + Brass Security Bars
    addPart(g, styler, new RoundedBoxGeometry(0.18, 1.48, 0.18, 3, 0.02), '#522512', sx, 1.85, -D * 0.5 + 0.16, 0.003, {
      tex: tex.mahoganyWood,
    });
    addPart(g, styler, new RoundedBoxGeometry(0.16, 0.24, D - 0.16, 2, 0.015), '#b5892e', sx, 2.38, 0, 0.002, {
      tex: tex.giltFiligree,
      metalness: 0.65,
      roughness: 0.28,
    });
    addPart(g, styler, new RoundedBoxGeometry(0.28, 0.34, D + 0.24, 3, 0.03), '#4a2111', sx, 2.68, 0, 0.004, {
      tex: tex.mahoganyWood,
    });
  }

  // Side Brass Security Bars (matching 3/4 Isometric View in screen_ba437caf.png)
  const sideBarGeo = new THREE.CylinderGeometry(0.013, 0.013, 1.18, 8);
  for (const side of [-1, 1]) {
    const sx = side * (W * 0.5);
    for (let si = -7; si <= 7; si++) {
      addPart(g, styler, sideBarGeo, '#d4af37', sx, 1.70, si * 0.12, 0, {
        metalness: 0.85,
        roughness: 0.22,
      });
    }
  }

  // 2. Heavy Front Mahogany Lower Paneled Counter w/ Stepped Base Plinth & Raised Beveled Panels
  addPart(g, styler, new RoundedBoxGeometry(W + 0.14, 0.14, 0.56, 3, 0.02), '#3e1a0d', 0, 0.07, frontZ, 0.004);
  addPart(g, styler, new RoundedBoxGeometry(W + 0.08, 0.91, 0.48, 3, 0.022), '#4d2312', 0, 0.595, frontZ, 0.005, {
    tex: tex.mahoganyWood,
    roughness: 0.42,
  });
  // 3 Raised Beveled Front Panels w/ Inner Carved Molding + Gold Trim Border
  const panelFrameGeo = new RoundedBoxGeometry(0.92, 0.68, 0.04, 3, 0.012);
  const panelCoreGeo = new RoundedBoxGeometry(0.76, 0.52, 0.05, 3, 0.014);
  for (const px of [-1.06, 0, 1.06]) {
    addPart(g, styler, panelFrameGeo, '#3b180b', px, 0.54, frontZ + 0.24, 0.002);
    addPart(g, styler, panelCoreGeo, '#693019', px, 0.54, frontZ + 0.255, 0.003, {
      tex: tex.mahoganyWood,
      roughness: 0.36,
    });
  }

  // Polished White/Grey Carrara Marble Bullnose Customer Ledge (overhanging front w/ molded brackets)
  addPart(
    g,
    styler,
    new RoundedBoxGeometry(W + 0.28, 0.095, 0.68, 4, 0.028),
    '#f4f0e8',
    0,
    1.08,
    D * 0.5 - 0.13,
    0.004,
    { tex: tex.carraraMarble, roughness: 0.22, clearcoat: 0.48 },
  );

  // 3. Twin Arched Teller Pass-Through Windows + Recessed Steel Cash/Chip Bowls + Teller Service Terminals
  const bowlGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.14, 0.002),
      new THREE.Vector2(0.19, 0.018),
      new THREE.Vector2(0.22, 0.028),
      new THREE.Vector2(0.22, 0.036),
      new THREE.Vector2(0, 0.036),
    ],
    20,
  );
  const archMoldingGeo = makeArchedRibbonExtrudeGeo(0.74, 0.36, 0.72, 0.055, 0.06, 0.012);
  const windowCenterArchGeo = new THREE.TorusGeometry(0.32, 0.022, 8, 20, Math.PI);

  for (const wx of [-0.96, 0.96]) {
    // Semi-circular dipped steel transaction tray inset into marble ledge
    addPart(g, styler, bowlGeo, '#cbd5e1', wx, 1.115, D * 0.5 - 0.02, 0.002, {
      metalness: 0.86,
      roughness: 0.20,
    });
    // Arched Teller Window Frame & Brass Transom Arch
    addPart(g, styler, archMoldingGeo, '#5c2a14', wx, 1.13, D * 0.5 - 0.14, 0.003, {
      tex: tex.mahoganyWood,
    });
    addPart(g, styler, windowCenterArchGeo, '#d4af37', wx, 1.84, D * 0.5 - 0.12, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
    // Teller Monitor & Chip/Cash Sorter Terminal inside counter
    addPart(g, styler, new RoundedBoxGeometry(0.28, 0.22, 0.04, 3, 0.012), '#1e293b', wx + 0.30, 1.24, D * 0.5 - 0.34, 0.003);
    addPart(g, styler, new RoundedBoxGeometry(0.24, 0.16, 0.02, 2, 0.006), '#38bdf8', wx + 0.30, 1.25, D * 0.5 - 0.362, 0, {
      emissiveHex: '#0284c7',
      emissiveIntensity: 0.45,
    });
  }

  // 4. Four Fluted Mahogany-and-Brass Corinthian Cage Columns + Upper Gilded Filigree Transom + Brass Security Bars
  const cageShaftGeo = new THREE.CylinderGeometry(0.085, 0.095, 1.24, 16);
  const cageCapGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.085, 0),
      new THREE.Vector2(0.115, 0.07),
      new THREE.Vector2(0.135, 0.13),
      new THREE.Vector2(0, 0.14),
    ],
    14,
  );
  for (const px of [-1.72, -0.45, 0.45, 1.72]) {
    addPart(g, styler, new RoundedBoxGeometry(0.20, 0.12, 0.20, 3, 0.02), '#462010', px, 1.19, D * 0.5 - 0.14, 0.003);
    addPart(g, styler, cageShaftGeo, '#5c2813', px, 1.84, D * 0.5 - 0.14, 0.003, {
      tex: tex.mahoganyWood,
    });
    addPart(g, styler, cageCapGeo, '#d4af37', px, 2.42, D * 0.5 - 0.14, 0.002, {
      metalness: 0.84,
      roughness: 0.22,
    });
  }

  // Continuous Ornate Gilded Filigree Spandrel Frieze across Top of Cage Windows
  addPart(g, styler, new RoundedBoxGeometry(W - 0.12, 0.28, 0.10, 2, 0.015), '#b5892e', 0, 2.36, D * 0.5 - 0.14, 0.003, {
    tex: tex.giltFiligree,
    metalness: 0.65,
    roughness: 0.28,
  });

  // Vertical Brass Security Bars across front bays (leaving clean pass-through slot under window arches)
  const frontBarGeo = new THREE.CylinderGeometry(0.013, 0.013, 1.28, 8);
  const shortBarGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.96, 8);
  for (let bi = -15; bi <= 15; bi++) {
    const bx = bi * 0.108;
    const nearPilaster = Math.abs(Math.abs(bx) - 1.72) < 0.09 || Math.abs(Math.abs(bx) - 0.45) < 0.09;
    if (nearPilaster) continue;
    const isWindowPass = Math.abs(Math.abs(bx) - 0.96) < 0.25;
    addPart(
      g,
      styler,
      isWindowPass ? shortBarGeo : frontBarGeo,
      '#d4af37',
      bx,
      isWindowPass ? 1.88 : 1.76,
      D * 0.5 - 0.14,
      0,
      { metalness: 0.86, roughness: 0.22 },
    );
  }

  // Stepped Classical Mahogany Crown Entablature & Overhang (`2.52..2.85m H`)
  addPart(g, styler, new RoundedBoxGeometry(W + 0.24, 0.22, 0.44, 3, 0.025), '#4a2111', 0, 2.63, D * 0.5 - 0.16, 0.005, {
    tex: tex.mahoganyWood,
  });
  addPart(g, styler, new RoundedBoxGeometry(W + 0.36, 0.12, 0.56, 3, 0.03), '#3d1a0d', 0, 2.79, D * 0.5 - 0.14, 0.004);
  addPart(g, styler, new RoundedBoxGeometry(W + 0.36, 0.12, D + 0.36, 3, 0.028), '#3d1a0d', 0, 2.79, 0, 0.003);

  // 5. Rear Mahogany Cabinetry, Illuminated Chip/Ledger Shelves & Twin Swivel Teller Stools
  addPart(g, styler, new RoundedBoxGeometry(W - 0.42, 2.25, 0.54, 3, 0.02), '#4d2312', 0, 1.125, -D * 0.5 + 0.34, 0.004, {
    tex: tex.mahoganyWood,
  });
  addPart(g, styler, new RoundedBoxGeometry(W - 0.78, 0.94, 0.10, 2, 0.015), '#fff3d1', 0, 1.66, -D * 0.5 + 0.58, 0, {
    emissiveHex: '#facc15',
    emissiveIntensity: 0.46,
  });
  // Stacked Chip & Voucher Tubes inside Rear Shelving
  const chipStackColors = ['#dc2626', '#2563eb', '#16a34a', '#eab308', '#a855f7'];
  for (let si = 0; si < 5; si++) {
    addPart(
      g,
      styler,
      new THREE.CylinderGeometry(0.042, 0.042, 0.18, 12),
      chipStackColors[si],
      -0.9 + si * 0.45,
      1.32,
      -D * 0.5 + 0.54,
      0.001,
    );
  }

  // Twin Teller Stools inside booth (Side Profile & Top Plan View in screen_ba437caf.png)
  const tellerStoolBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.16, 0.03),
      new THREE.Vector2(0.035, 0.06),
      new THREE.Vector2(0.032, 0.44),
      new THREE.Vector2(0, 0.45),
    ],
    18,
  );
  const tellerStoolSeatGeo = new THREE.CylinderGeometry(0.18, 0.17, 0.08, 18);
  const tellerStoolBackGeo = makeCurvedStoolBackrestGeo(0.32, 0.24, 0.05, 0.038);
  const tellerSpineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, 0.0),
    new THREE.Vector3(0, 0.425, -0.14),
    new THREE.Vector3(0, 0.50, -0.172),
    new THREE.Vector3(0, 0.68, -0.172),
  ]);
  const tellerStoolSpineGeo = new THREE.TubeGeometry(tellerSpineCurve, 14, 0.014, 8, false);
  for (const tx of [-0.96, 0.96]) {
    const stoolG = new THREE.Group();
    stoolG.position.set(tx, 0.04, 0.12);
    addPart(stoolG, styler, tellerStoolBaseGeo, '#cbd5e1', 0, 0, 0, 0.002, { metalness: 0.8 });
    addPart(stoolG, styler, tellerStoolSpineGeo, '#cbd5e1', 0, 0, 0, 0.002, { metalness: 0.8 });
    addPart(stoolG, styler, tellerStoolSeatGeo, '#29262f', 0, 0.47, 0, 0.003, {
      tex: tex.leatherTufted,
      roughness: 0.55,
    });
    const tBack = addPart(stoolG, styler, tellerStoolBackGeo, '#29262f', 0, 0.54, -0.14, 0.003, {
      tex: tex.leatherTufted,
      roughness: 0.55,
    });
    tBack.rotation.y = Math.PI;
    g.add(stoolG);
  }

  // Cashier Teller is spawned dynamically as a 3D animated Plaza female NPC inside CerriaArena

  // 6. Front Turned Brass Stanchions & Draped Crimson Velvet Queue Ropes (`screen_ba437caf.png`)
  const ropeZ = D * 0.5 + 0.78;
  const stanchionXs = [-1.52, -0.52, 0.52, 1.52];
  const stanchionBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.16, 0),
      new THREE.Vector2(0.15, 0.025),
      new THREE.Vector2(0.06, 0.055),
      new THREE.Vector2(0.026, 0.085),
      new THREE.Vector2(0.024, 0.90),
      new THREE.Vector2(0.044, 0.92),
      new THREE.Vector2(0.055, 0.965),
      new THREE.Vector2(0.036, 1.005),
      new THREE.Vector2(0, 1.02),
    ],
    18,
  );
  for (const sx of stanchionXs) {
    addPart(g, styler, stanchionBaseGeo, '#d4af37', sx, 0, ropeZ, 0.002, {
      metalness: 0.88,
      roughness: 0.18,
    });
  }
  for (let i = 0; i < stanchionXs.length - 1; i++) {
    const x0 = stanchionXs[i];
    const x1 = stanchionXs[i + 1];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, 0.88, ropeZ),
      new THREE.Vector3((x0 + x1) * 0.5, 0.62, ropeZ),
      new THREE.Vector3(x1, 0.88, ropeZ),
    ]);
    addPart(
      g,
      styler,
      new THREE.TubeGeometry(curve, 16, 0.026, 10, false),
      '#8f141d',
      0,
      0,
      0,
      0.002,
      { roughness: 0.72, sheen: 0.45 },
    );
  }

  return g;
}

// =============================================================================
// BLUEPRINT #5: LUXURY CURVED BAR COUNTER & 3-BAY BACK-BAR (400cm W x 320cm H, 1:1 Sculpted)
// =============================================================================

export function buildLuxuryBarCounterAssembly(
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'LuxuryBarCounterAndBackBar';

  const W = 4.0;
  // 1. 3-Bay Arched Illuminated Back-Bar Wall Display (`z = -1.05`, height 3.20m)
  addPart(g, styler, new RoundedBoxGeometry(W, 0.82, 0.66, 3, 0.025), '#4d2312', 0, 0.41, -1.05, 0.005, {
    tex: tex.mahoganyWood,
  });
  addPart(g, styler, new RoundedBoxGeometry(W + 0.10, 0.07, 0.74, 3, 0.022), '#f4f0e8', 0, 0.84, -1.05, 0.003, {
    tex: tex.carraraMarble,
    roughness: 0.22,
    clearcoat: 0.45,
  });
  // Back-Bar Upper Cabinet Core
  addPart(g, styler, new RoundedBoxGeometry(W, 2.18, 0.42, 3, 0.02), '#4d2312', 0, 1.97, -1.20, 0.005, {
    tex: tex.mahoganyWood,
  });

  // Sculpted Liquor Bottle Lathe Geometry & Cocktail Glass Lathe Geometry
  const bottleGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.042, 0),
      new THREE.Vector2(0.044, 0.14),
      new THREE.Vector2(0.020, 0.18),
      new THREE.Vector2(0.016, 0.25),
      new THREE.Vector2(0, 0.255),
    ],
    12,
  );
  const martiniGlassGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.036, 0),
      new THREE.Vector2(0.006, 0.012),
      new THREE.Vector2(0.006, 0.068),
      new THREE.Vector2(0.052, 0.118),
      new THREE.Vector2(0, 0.118),
    ],
    14,
  );

  // 3 Arched Alcove Bays (Center Wide Arch + Twin Side Arches, matching screen_453c839d.png)
  const centerBayArchFrame = makeArchedRibbonExtrudeGeo(1.74, 0.62, 1.24, 0.14, 0.16, 0.014);
  const sideBayArchFrame = makeArchedRibbonExtrudeGeo(0.98, 0.42, 1.38, 0.11, 0.16, 0.014);
  const centerGlowArch = makeHalfArchGeo(1.52, 0.54, 1.22, 20);
  const sideGlowArch = makeHalfArchGeo(0.80, 0.36, 1.34, 16);

  for (const [bx, bw, isCenter] of [
    [-1.34, 0.80, false],
    [0, 1.54, true],
    [1.34, 0.80, false],
  ] as [number, number, boolean][]) {
    addPart(
      g,
      styler,
      isCenter ? centerGlowArch : sideGlowArch,
      '#ffe8b3',
      bx,
      isCenter ? 0.92 : 0.926,
      -0.98,
      0,
      { emissiveHex: '#fbbf24', emissiveIntensity: 0.65, roughness: 0.28 },
    );
    addPart(
      g,
      styler,
      isCenter ? centerBayArchFrame : sideBayArchFrame,
      '#5c2a14',
      bx,
      isCenter ? 0.92 : 0.926,
      -0.96,
      0.003,
      { tex: tex.mahoganyWood },
    );

    // 3 Back-Bar Shelves stocked with turned bottles
    for (const sy of [1.22, 1.58, 1.94]) {
      addPart(g, styler, new RoundedBoxGeometry(bw - 0.04, 0.04, 0.24, 2, 0.01), '#69341b', bx, sy, -0.90, 0.002);
      const count = isCenter ? 7 : 4;
      for (let bi = 0; bi < count; bi++) {
        const lx = bx - bw * 0.38 + (bi / Math.max(1, count - 1)) * (bw * 0.76);
        const bottleHex = bi % 3 === 0 ? '#15803d' : bi % 3 === 1 ? '#b45309' : '#f59e0b';
        addPart(g, styler, bottleGeo, bottleHex, lx, sy + 0.02, -0.90, 0.001, {
          roughness: 0.16,
          clearcoat: 0.82,
        });
      }
    }
  }

  // 4 Turned Fluted Back-Bar Columns w/ Gilded Corinthian Capitals + Molded Crown Cornice
  const barColGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.88, 16);
  const barCapGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.085, 0),
      new THREE.Vector2(0.115, 0.08),
      new THREE.Vector2(0.14, 0.15),
      new THREE.Vector2(0, 0.16),
    ],
    14,
  );
  for (const cx of [-1.92, -0.92, 0.92, 1.92]) {
    addPart(g, styler, barColGeo, '#5e2c16', cx, 1.84, -0.92, 0.003, { tex: tex.mahoganyWood });
    addPart(g, styler, barCapGeo, '#d4af37', cx, 2.74, -0.92, 0.002, {
      metalness: 0.85,
      roughness: 0.22,
    });
  }
  addPart(g, styler, new RoundedBoxGeometry(W + 0.22, 0.22, 0.56, 3, 0.025), '#4a2111', 0, 3.00, -1.08, 0.004, {
    tex: tex.mahoganyWood,
  });
  addPart(g, styler, new RoundedBoxGeometry(W + 0.34, 0.10, 0.68, 3, 0.03), '#3d1a0d', 0, 3.14, -1.06, 0.004);

  // 2. Continuous U-Shaped Curved Mahogany Front Bar Counter (`1.05m H`) + Continuous Carrara Marble Top
  const drawUBarShape = (s: THREE.Shape, expand = 0) => {
    const outX = 2.04 + expand;
    const inX = 1.44 - expand;
    const backZ = -0.38 - expand;
    const frontZ = 1.22 + expand;
    const inFrontZ = 0.68 - expand;
    const crOut = 0.62 + expand;
    const crIn = Math.max(0.12, 0.24 - expand * 0.4);

    // Note: y_shape = -z_world so rotateX(-PI/2) produces exact world XZ coordinates
    s.moveTo(-outX, -backZ);
    s.lineTo(-outX, -(frontZ - crOut));
    s.quadraticCurveTo(-outX, -frontZ, -(outX - crOut), -frontZ);
    s.lineTo(outX - crOut, -frontZ);
    s.quadraticCurveTo(outX, -frontZ, outX, -(frontZ - crOut));
    s.lineTo(outX, -backZ);
    s.lineTo(inX, -backZ);
    s.lineTo(inX, -(inFrontZ - crIn));
    s.quadraticCurveTo(inX, -inFrontZ, inX - crIn, -inFrontZ);
    s.lineTo(-(inX - crIn), -inFrontZ);
    s.quadraticCurveTo(-inX, -inFrontZ, -inX, -(inFrontZ - crIn));
    s.lineTo(-inX, -backZ);
    s.closePath();
  };

  const uBarBodyGeo = makeExtrudeTopMappedGeo((s) => drawUBarShape(s, 0), 1.01, 0.015, 3, 22);
  const uBarMarbleTopGeo = makeExtrudeTopMappedGeo((s) => drawUBarShape(s, 0.075), 0.08, 0.024, 4, 24);
  addPart(g, styler, uBarBodyGeo, '#4d2312', 0, 0.01, 0, 0.005, {
    tex: tex.mahoganyWood,
    roughness: 0.40,
  });
  addPart(g, styler, uBarMarbleTopGeo, '#f4f0e8', 0, 1.01, 0, 0.004, {
    tex: tex.carraraMarble,
    roughness: 0.20,
    clearcoat: 0.52,
  });

  // Front Raised Mahogany Apron Panels along Bar Face
  for (const px of [-0.95, 0, 0.95]) {
    addPart(g, styler, new RoundedBoxGeometry(0.80, 0.66, 0.05, 3, 0.014), '#693019', px, 0.52, 1.22, 0.003, {
      tex: tex.mahoganyWood,
      roughness: 0.36,
    });
  }

  // Continuous Curved Brushed Brass Footrest Rail sweeping around U-bar customer perimeter
  const footrestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.14, 0.15, -0.20),
    new THREE.Vector3(-2.14, 0.15, 0.65),
    new THREE.Vector3(-1.98, 0.15, 1.18),
    new THREE.Vector3(-1.35, 0.15, 1.34),
    new THREE.Vector3(0, 0.15, 1.34),
    new THREE.Vector3(1.35, 0.15, 1.34),
    new THREE.Vector3(1.98, 0.15, 1.18),
    new THREE.Vector3(2.14, 0.15, 0.65),
    new THREE.Vector3(2.14, 0.15, -0.20),
  ]);
  addPart(g, styler, new THREE.TubeGeometry(footrestCurve, 44, 0.022, 10, false), '#d4af37', 0, 0, 0, 0.002, {
    metalness: 0.88,
    roughness: 0.20,
  });
  for (const [fx, fz] of [
    [-2.14, 0.18],
    [-1.42, 1.34],
    [-0.48, 1.34],
    [0.48, 1.34],
    [1.42, 1.34],
    [2.14, 0.18],
  ] as [number, number][]) {
    addPart(g, styler, new THREE.CylinderGeometry(0.018, 0.022, 0.15, 8), '#d4af37', fx, 0.075, fz, 0, {
      metalness: 0.86,
    });
  }

  // Crystal Martini Glasses on Marble Top + Stainless Bartender Ice Well / Sink + Standing Bartender NPC
  addPart(g, styler, new RoundedBoxGeometry(0.64, 0.03, 0.34, 2, 0.008), '#cbd5e1', 0.72, 0.90, 0.72, 0.002, {
    metalness: 0.84,
    roughness: 0.24,
  });
  for (const gx of [-0.94, -0.76, 0.78, 0.96]) {
    addPart(g, styler, martiniGlassGeo, '#e0f2fe', gx, 1.09, 0.96, 0, {
      roughness: 0.1,
      clearcoat: 0.92,
    });
  }
  // Bartender is spawned dynamically as a 3D animated Plaza female NPC inside CerriaArena

  return g;
}

// =============================================================================
// BLUEPRINT #6: ELECTRONIC SLOT MACHINE & SWIVEL CHAIR (60cm W x 190cm H, 1:1 Rounded)
// =============================================================================

function makeSmoothRoundedSideExtrude(
  drawShape: (shape: THREE.Shape) => void,
  thicknessX: number,
  bevel = 0.01,
  bevelSegments = 4,
  curveSegments = 16,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  drawShape(shape);
  const innerDepth = Math.max(0.004, thicknessX - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: innerDepth,
    curveSegments,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  // 2D (shape.x -> +Z, shape.y -> +Y, depth -> centered around X=0)
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeNormalizedShapeGeo(shape: THREE.Shape, w: number, h: number, curveSegments = 18): THREE.BufferGeometry {
  const geo = new THREE.ShapeGeometry(shape, curveSegments);
  const pos = geo.getAttribute('position');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = Math.max(0, Math.min(1, pos.getX(i) / w + 0.5));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, pos.getY(i) / h + 0.5));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Parametric concave C-curve for the modern ergonomic slot cabinet front face.
 * Covers y in [0.83 .. 1.62]m so side cheeks, LED edge lighting, upper curved screen,
 * lower curved reel screen, and brass dividers share identical 1:1 curvature.
 */
function evalModernSlotFrontZ(y: number): number {
  const t = (y - 1.225) / 0.395;
  return 0.074 + 0.082 * t * t - 0.018 * t;
}

function evalModernSlotFrontDZDY(y: number): number {
  const t = (y - 1.225) / 0.395;
  return (2 * 0.082 * t - 0.018) / 0.395;
}

function makeArchedDomeTopperShape(w: number, h: number, rBottom = 0.028): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const archStartY = -hh + h * 0.36;
  const s = new THREE.Shape();
  s.moveTo(-hw + rBottom, -hh);
  s.lineTo(hw - rBottom, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rBottom);
  s.lineTo(hw, archStartY);
  // Smooth continuous domed elliptical arch across the top (matches blueprint front/rear views 1:1)
  s.bezierCurveTo(hw, hh * 0.88, hw * 0.52, hh, 0, hh);
  s.bezierCurveTo(-hw * 0.52, hh, -hw, hh * 0.88, -hw, archStartY);
  s.lineTo(-hw, -hh + rBottom);
  s.quadraticCurveTo(-hw, -hh, -hw + rBottom, -hh);
  s.closePath();
  return s;
}

function makeConcaveCurvedScreenGeo(
  width: number,
  yMin: number,
  yMax: number,
  zOffset = 0,
  cols = 10,
  rows = 16,
  cornerRoundness = 0.012,
): THREE.BufferGeometry {
  const verts: number[] = [];
  const norms: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const h = yMax - yMin;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = yMin + v * h;
    const zBase = evalModernSlotFrontZ(y) + zOffset;
    const dzdy = evalModernSlotFrontDZDY(y);
    const invLen = 1 / Math.hypot(dzdy, 1);
    const ny = -dzdy * invLen;
    const nz = invLen;
    // Slight inward corner pinch for sleek rounded-screen visual silhouette
    const edgeV = Math.abs(v - 0.5) * 2;
    const widthShrink = edgeV > 0.88 ? Math.pow((edgeV - 0.88) / 0.12, 2) * cornerRoundness : 0;
    const rowW = Math.max(0.05, width - widthShrink * 2);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = (u - 0.5) * rowW;
      verts.push(x, y, zBase);
      norms.push(0, ny, nz);
      uvs.push(u, v);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i00 = r * stride + c;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      indices.push(i00, i10, i11, i00, i11, i01);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function makeCurvedBezelRimGeo(
  width: number,
  yMin: number,
  yMax: number,
  zOffset: number,
  tubeRadius = 0.011,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const pts: THREE.Vector3[] = [];
  const vSteps = 8;
  // Left side (bottom -> top)
  for (let i = 0; i <= vSteps; i++) {
    const y = yMin + (i / vSteps) * (yMax - yMin);
    pts.push(new THREE.Vector3(-hw, y, evalModernSlotFrontZ(y) + zOffset));
  }
  // Top edge (left -> right)
  const zTop = evalModernSlotFrontZ(yMax) + zOffset;
  pts.push(new THREE.Vector3(-hw * 0.5, yMax, zTop));
  pts.push(new THREE.Vector3(0, yMax, zTop));
  pts.push(new THREE.Vector3(hw * 0.5, yMax, zTop));
  // Right side (top -> bottom)
  for (let i = vSteps; i >= 0; i--) {
    const y = yMin + (i / vSteps) * (yMax - yMin);
    pts.push(new THREE.Vector3(hw, y, evalModernSlotFrontZ(y) + zOffset));
  }
  // Bottom edge (right -> left)
  const zBot = evalModernSlotFrontZ(yMin) + zOffset;
  pts.push(new THREE.Vector3(hw * 0.5, yMin, zBot));
  pts.push(new THREE.Vector3(0, yMin, zBot));
  pts.push(new THREE.Vector3(-hw * 0.5, yMin, zBot));

  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.25);
  return new THREE.TubeGeometry(curve, 52, tubeRadius, 10, true);
}

function makeExtrudeRoundedPlanGeo(
  drawPlan: (shape: THREE.Shape) => void,
  heightY: number,
  bevel = 0.014,
  bevelSegments = 5,
  curveSegments = 20,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  drawPlan(shape);
  const innerH = Math.max(0.004, heightY - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: innerH,
    curveSegments,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
  });
  // Extrusion depth along +Z -> rotateX(-PI/2) maps shape.y -> -Z, depth -> +Y
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  return geo;
}

function makeErgonomicSeatCushionGeo(
  width: number,
  depth: number,
  height: number,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const geo = makeExtrudeRoundedPlanGeo(
    (s) => {
      // Rounded ergonomic saddle/bucket cushion (front at -shape.y -> +Z, back at +shape.y -> -Z)
      const rF = 0.088;
      const rB = 0.095;
      s.moveTo(-hw + rF, -hd);
      s.quadraticCurveTo(0, -hd - 0.022, hw - rF, -hd);
      s.quadraticCurveTo(hw + 0.008, -hd, hw, -hd + rF);
      s.lineTo(hw * 0.94, hd - rB);
      s.quadraticCurveTo(hw * 0.92, hd, hw * 0.92 - rB, hd);
      s.quadraticCurveTo(0, hd + 0.015, -hw * 0.92 + rB, hd);
      s.quadraticCurveTo(-hw * 0.92, hd, -hw * 0.94, hd - rB);
      s.lineTo(-hw, -hd + rF);
      s.quadraticCurveTo(-hw - 0.008, -hd, -hw + rF, -hd);
      s.closePath();
    },
    height,
    0.024,
    5,
    22,
  );
  // Subtle ergonomic crowned center & side thigh bolsters
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > height * 0.55) {
      const xNorm = Math.min(1, Math.abs(pos.getX(i)) / hw);
      const zNorm = pos.getZ(i) / hd;
      const bolsterLift = 0.014 * Math.pow(xNorm, 2) - 0.006 * Math.max(0, -zNorm);
      pos.setY(i, y + bolsterLift);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeCurvedStoolBackrestGeo(
  width: number,
  height: number,
  thickness: number,
  curveDepth: number,
): THREE.BufferGeometry {
  // Smooth ergonomic lumbar-hugging shield crescent extruded along Y with generous rounded bevels
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(0, -curveDepth, hw, 0);
  shape.quadraticCurveTo(hw + 0.018, thickness * 0.5, hw, thickness);
  shape.quadraticCurveTo(0, thickness - curveDepth * 0.86, -hw, thickness);
  shape.quadraticCurveTo(-hw - 0.018, thickness * 0.5, -hw, 0);
  shape.closePath();

  const bevel = 0.024;
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 8,
    depth: Math.max(0.06, height - bevel * 2),
    curveSegments: 22,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
  });
  // Extrusion depth was +Z; rotate so extrusion is along +Y (vertical backrest height)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);

  // Taper into the blueprint's iconic modern gaming chair backrest (wide rounded lumbar -> rounded upper crest)
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const yNorm = Math.max(0, Math.min(1, pos.getY(i) / height));
    const widthScale =
      yNorm < 0.38
        ? 0.88 + 0.14 * Math.sin((yNorm / 0.38) * Math.PI * 0.5)
        : 1.02 - 0.34 * Math.pow((yNorm - 0.38) / 0.62, 1.45);
    // Gentle ergonomic backward recline as backrest rises
    const reclineZ = yNorm * 0.042;
    pos.setX(i, pos.getX(i) * widthScale);
    pos.setZ(i, pos.getZ(i) + reclineZ);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

export interface SlotMachineGeoPack {
  // Cabinet primary sculpted 1:1 rounded components
  weightedBaseGeo: THREE.BufferGeometry;
  waistCollarGeo: THREE.BufferGeometry;
  baseFrontRecessGeo: THREE.BufferGeometry;
  baseTrimStripGeo: THREE.BufferGeometry;
  sideCheekGeo: THREE.BufferGeometry;
  coreCabinetGeo: THREE.BufferGeometry;
  cheekNeonTrimGeo: THREE.BufferGeometry;
  cheekGoldTrimGeo: THREE.BufferGeometry;
  // Curved Dual-Tier Front Displays & Cantilevered Digital Button Deck
  upperScreenBezelGeo: THREE.BufferGeometry;
  upperScreenFaceGeo: THREE.BufferGeometry;
  screenMullionBarGeo: THREE.BufferGeometry;
  reelScreenBezelGeo: THREE.BufferGeometry;
  reelDrumScreenGeo: THREE.BufferGeometry;
  reelDividerGeo: THREE.BufferGeometry;
  subStatusBarGeo: THREE.BufferGeometry;
  buttonDeckBolsterGeo: THREE.BufferGeometry;
  buttonDeckTrimTubeGeo: THREE.BufferGeometry;
  buttonDeckPlateGeo: THREE.BufferGeometry;
  buttonDeckFiligreeGeo: THREE.BufferGeometry;
  buttonCollarGeo: THREE.BufferGeometry;
  buttonCapGeo: THREE.BufferGeometry;
  buttonSquareCapGeo: THREE.BufferGeometry;
  buttonLedStripGeo: THREE.BufferGeometry;
  underDeckGlowGeo: THREE.BufferGeometry;
  lowerSkirtAccentGeo: THREE.BufferGeometry;
  payoutHoodGeo: THREE.BufferGeometry;
  payoutBowlGeo: THREE.BufferGeometry;
  payoutLipGeo: THREE.BufferGeometry;
  // Arched Dome JACKPOT Topper (reaches exact 1.90m H, no finial spike)
  marqueeNeckGeo: THREE.BufferGeometry;
  marqueeShellGeo: THREE.BufferGeometry;
  marqueeInnerRimGeo: THREE.BufferGeometry;
  marqueeFaceGeo: THREE.BufferGeometry;
  // Rear Service Door, Vent Louvers, Power Switch & Cable Inlet (NO Side Pull Lever)
  rearDoorGeo: THREE.BufferGeometry;
  rearDoorHandleGeo: THREE.BufferGeometry;
  rearKeyEscutcheonGeo: THREE.BufferGeometry;
  rearKeySlotGeo: THREE.BufferGeometry;
  rearVentLouverGeo: THREE.BufferGeometry;
  rearSwitchPlateGeo: THREE.BufferGeometry;
  rearSwitchRockerGeo: THREE.BufferGeometry;
  cablePortGeo: THREE.BufferGeometry;
  cableCordGeo: THREE.BufferGeometry;
  // Integrated Ergonomic Gaming Stool (curved saddle seat, tapered shield backrest, brass footrest ring)
  stoolPedestalGeo: THREE.BufferGeometry;
  stoolFootrestRingGeo: THREE.BufferGeometry;
  stoolFootrestSpokeGeo: THREE.BufferGeometry;
  stoolAdjustLeverGeo: THREE.BufferGeometry;
  stoolAdjustKnobGeo: THREE.BufferGeometry;
  stoolCushionSkirtGeo: THREE.BufferGeometry;
  stoolCushionTopGeo: THREE.BufferGeometry;
  stoolPipingRingGeo: THREE.BufferGeometry;
  stoolBackSpineGeo: THREE.BufferGeometry;
  stoolBackrestGeo: THREE.BufferGeometry;
  stoolBackrestWeltGeo: THREE.BufferGeometry;
}

export function createSlotMachineGeoPack(): SlotMachineGeoPack {
  // 1. Curved Pedestal Base (exact blueprint 0..0.45m H, 60cm W x 45cm D, concave toe-kick & flared rounded foot)
  const weightedBaseGeo = makeSmoothRoundedSideExtrude(
    (s) => {
      s.moveTo(-0.222, 0.008);
      s.lineTo(-0.222, 0.438);
      s.quadraticCurveTo(-0.222, 0.450, -0.205, 0.450);
      s.lineTo(0.168, 0.450);
      s.quadraticCurveTo(0.188, 0.450, 0.184, 0.428);
      // Smooth concave curved pedestal sweep inward for knee/foot clearance, then flaring smoothly forward
      s.bezierCurveTo(0.118, 0.345, 0.068, 0.235, 0.082, 0.155);
      s.bezierCurveTo(0.095, 0.088, 0.172, 0.056, 0.226, 0.044);
      s.quadraticCurveTo(0.242, 0.036, 0.240, 0.018);
      s.quadraticCurveTo(0.238, 0.008, 0.222, 0.008);
      s.closePath();
    },
    0.60,
    0.014,
    5,
    22,
  );
  const waistCollarGeo = new RoundedBoxGeometry(0.606, 0.034, 0.425, 5, 0.015);
  const baseFrontRecessGeo = new RoundedBoxGeometry(0.48, 0.16, 0.022, 4, 0.008);
  const baseTrimStripGeo = new RoundedBoxGeometry(0.54, 0.016, 0.024, 4, 0.006);

  // 2. Ergonomic Modern Curved C-Profile Upper Cabinet & Sculpted Rounded Side Cheeks (0.45 .. 1.65m H)
  const drawModernCurvedCabinetProfile = (s: THREE.Shape, insetFront = 0) => {
    const rBack = -0.222;
    s.moveTo(rBack, 0.445);
    // Straight vertical lockable rear wall up to sweeping curved crown
    s.lineTo(rBack, 1.435);
    // Sweeping ergonomic domed rear-to-top crown arch (matches Side Elevation 1:1)
    s.bezierCurveTo(rBack, 1.585, -0.145, 1.652, -0.015, 1.652);
    s.lineTo(0.082 - insetFront * 0.4, 1.648);
    s.quadraticCurveTo(
      0.132 - insetFront,
      1.644,
      evalModernSlotFrontZ(1.612) - insetFront,
      1.612,
    );

    // Smooth continuous concave C-curve down the front face (upper curved display -> lower curved reel display)
    const curveSamples = 18;
    for (let i = 1; i <= curveSamples; i++) {
      const y = 1.612 - (i / curveSamples) * (1.612 - 0.840);
      const z = evalModernSlotFrontZ(y) - insetFront;
      s.lineTo(z, y);
    }

    // Seamless transition forward into cantilevered rounded ergonomic button deck nose
    if (insetFront <= 0.001) {
      s.quadraticCurveTo(0.245, 0.798, 0.348, 0.782);
      s.quadraticCurveTo(0.376, 0.762, 0.366, 0.732);
      s.quadraticCurveTo(0.354, 0.712, 0.312, 0.710);
      s.lineTo(0.215, 0.706);
    } else {
      s.lineTo(0.205, 0.775);
      s.lineTo(0.188, 0.706);
    }

    // Smooth slanted curved lower front skirt tapering down to pedestal waist
    s.bezierCurveTo(0.185, 0.615, 0.162, 0.525, 0.155, 0.448);
    s.closePath();
  };

  // Thick rounded side cheeks & recessed central cabinet core (high curveSegments & 5-segment bevels for buttery curves)
  const sideCheekGeo = makeSmoothRoundedSideExtrude(
    (s) => drawModernCurvedCabinetProfile(s, 0),
    0.056,
    0.014,
    5,
    24,
  );
  const coreCabinetGeo = makeSmoothRoundedSideExtrude(
    (s) => drawModernCurvedCabinetProfile(s, 0.022),
    0.504,
    0.010,
    4,
    20,
  );

  // Continuous sweeping LED Edge Lighting tube hugging the exact concave C-curve of each side cheek
  const cheekLedPts: THREE.Vector3[] = [
    new THREE.Vector3(0, 0.468, 0.150),
    new THREE.Vector3(0, 0.585, 0.175),
    new THREE.Vector3(0, 0.706, 0.206),
  ];
  for (let i = 0; i <= 14; i++) {
    const y = 0.840 + (i / 14) * (1.608 - 0.840);
    cheekLedPts.push(new THREE.Vector3(0, y, evalModernSlotFrontZ(y) + 0.008));
  }
  cheekLedPts.push(new THREE.Vector3(0, 1.638, 0.095));
  const cheekNeonCurve = new THREE.CatmullRomCurve3(cheekLedPts);
  const cheekNeonTrimGeo = new THREE.TubeGeometry(cheekNeonCurve, 44, 0.0105, 12, false);

  // Sweeping curved gold filigree side molding rail hugging the inner flank curve
  const cheekGoldCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.50, 0.06),
    new THREE.Vector3(0, 0.72, 0.09),
    new THREE.Vector3(0, 1.00, 0.01),
    new THREE.Vector3(0, 1.28, -0.02),
    new THREE.Vector3(0, 1.54, 0.02),
  ]);
  const cheekGoldTrimGeo = new THREE.TubeGeometry(cheekGoldCurve, 28, 0.0075, 10, false);

  // 3. Curved Dual-Tier Displays (Upper Curved Bonus LED Screen + Lower Curved 3-Reel Screen)
  // Upper screen: y = 1.225 .. 1.568 (concave C-curved)
  const upperScreenFaceGeo = makeConcaveCurvedScreenGeo(0.456, 1.228, 1.562, 0.002, 12, 16, 0.014);
  const upperScreenBezelGeo = makeCurvedBezelRimGeo(0.468, 1.222, 1.568, 0.004, 0.013);

  // Sleek rounded horizontal divider bar between upper and lower curved displays
  const screenMullionBarGeo = new RoundedBoxGeometry(0.488, 0.026, 0.036, 4, 0.011);

  // Lower curved 3-reel display: y = 0.885 .. 1.192 (follows lower sweeping ergonomic curve)
  const reelDrumScreenGeo = makeConcaveCurvedScreenGeo(0.456, 0.888, 1.188, 0.003, 12, 16, 0.014);
  const reelScreenBezelGeo = makeCurvedBezelRimGeo(0.468, 0.882, 1.194, 0.005, 0.013);

  // Curved brass reel divider bars hugging the exact curved reel display surface
  const reelDivPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const y = 0.892 + (i / 10) * (1.184 - 0.892);
    reelDivPts.push(new THREE.Vector3(0, y, evalModernSlotFrontZ(y) + 0.007));
  }
  const reelDividerGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(reelDivPts), 16, 0.0055, 8, false);

  // Compact slanted mini sub-display / LED status strip right above the button deck (matches 3/4 view)
  const subStatusBarGeo = new RoundedBoxGeometry(0.42, 0.044, 0.024, 4, 0.010);

  // 4. Cantilevered Rounded Pill-Trapezoid Digital Button Deck + Sweeping LED Rim + Illuminated Buttons
  const buttonDeckBolsterGeo = makeExtrudeRoundedPlanGeo(
    (s) => {
      // Plan view: front at -y -> +Z (+0.115), back at +y -> -Z (-0.115), width 0.56m
      const hw = 0.278;
      const hd = 0.112;
      const rF = 0.048;
      const rB = 0.024;
      s.moveTo(-hw + rF, -hd);
      s.quadraticCurveTo(0, -hd - 0.012, hw - rF, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + rF);
      s.lineTo(hw, hd - rB);
      s.quadraticCurveTo(hw, hd, hw - rB, hd);
      s.lineTo(-hw + rB, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - rB);
      s.lineTo(-hw, -hd + rF);
      s.quadraticCurveTo(-hw, -hd, -hw + rF, -hd);
      s.closePath();
    },
    0.068,
    0.022,
    5,
    22,
  );
  // Continuous glowing wrap-around LED edge tube along the rounded bullnose front of the button deck
  const deckRimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.278, 0.036, -0.078),
    new THREE.Vector3(-0.278, 0.036, 0.066),
    new THREE.Vector3(-0.236, 0.036, 0.114),
    new THREE.Vector3(0, 0.036, 0.124),
    new THREE.Vector3(0.236, 0.036, 0.114),
    new THREE.Vector3(0.278, 0.036, 0.066),
    new THREE.Vector3(0.278, 0.036, -0.078),
  ]);
  const buttonDeckTrimTubeGeo = new THREE.TubeGeometry(deckRimCurve, 36, 0.0085, 10, false);

  const buttonDeckPlateGeo = makeExtrudeRoundedPlanGeo(
    (s) => {
      const hw = 0.238;
      const hd = 0.088;
      const r = 0.032;
      s.moveTo(-hw + r, -hd);
      s.lineTo(hw - r, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r);
      s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r);
      s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      s.closePath();
    },
    0.022,
    0.008,
    4,
    18,
  );
  const buttonDeckFiligreeGeo = new RoundedBoxGeometry(0.036, 0.020, 0.135, 3, 0.008);
  const buttonCollarGeo = new THREE.CylinderGeometry(0.023, 0.026, 0.010, 18);
  const buttonCapGeo = new THREE.CylinderGeometry(0.018, 0.020, 0.014, 18);
  const buttonSquareCapGeo = new RoundedBoxGeometry(0.032, 0.014, 0.024, 3, 0.005);
  const buttonLedStripGeo = new RoundedBoxGeometry(0.24, 0.014, 0.022, 3, 0.005);

  // 5. Recessed Under-Deck Glow, Vertical Lower Skirt Accents & Rounded Payout Tray
  const underDeckGlowGeo = new RoundedBoxGeometry(0.46, 0.032, 0.032, 4, 0.012);
  const lowerSkirtAccentGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.21, 10);
  const payoutHoodGeo = new RoundedBoxGeometry(0.44, 0.095, 0.055, 4, 0.020);
  const payoutBowlGeo = new RoundedBoxGeometry(0.39, 0.044, 0.082, 4, 0.016);
  const payoutLipGeo = new RoundedBoxGeometry(0.42, 0.026, 0.032, 4, 0.012);

  // 6. Sleek Arched Dome JACKPOT Topper (exact blueprint 1.65 .. 1.90m H, smooth rounded D-arch, no beacon spike)
  const marqueeNeckGeo = new RoundedBoxGeometry(0.28, 0.048, 0.12, 4, 0.018);

  const marqueeShape = makeArchedDomeTopperShape(0.485, 0.220, 0.032);
  const marqueeShellGeo = new THREE.ExtrudeGeometry(marqueeShape, {
    steps: 1,
    depth: 0.084,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 5,
  });
  marqueeShellGeo.translate(0, 0, -0.042);

  const marqueeInnerShape = makeArchedDomeTopperShape(0.448, 0.190, 0.026);
  const marqueeInnerRimGeo = new THREE.ExtrudeGeometry(marqueeInnerShape, {
    steps: 1,
    depth: 0.108,
    curveSegments: 22,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 4,
  });
  marqueeInnerRimGeo.translate(0, 0, -0.054);

  const marqueeFaceGeo = makeNormalizedShapeGeo(
    makeArchedDomeTopperShape(0.422, 0.168, 0.022),
    0.422,
    0.168,
    22,
  );

  // 7. Rear Elevation Details (Lockable Service Door, Upper/Mid Vent Louver Slots, Power Switch, Cable Inlet — NO Side Pull Lever!)
  const rearDoorGeo = new RoundedBoxGeometry(0.46, 0.96, 0.024, 4, 0.010);
  const rearDoorHandleGeo = new RoundedBoxGeometry(0.022, 0.13, 0.022, 3, 0.006);
  const rearKeyEscutcheonGeo = new THREE.CylinderGeometry(0.020, 0.022, 0.016, 16);
  const rearKeySlotGeo = new RoundedBoxGeometry(0.008, 0.024, 0.018, 1, 0.002);
  const rearVentLouverGeo = new RoundedBoxGeometry(0.115, 0.011, 0.014, 2, 0.004);
  const rearSwitchPlateGeo = new RoundedBoxGeometry(0.088, 0.058, 0.016, 3, 0.006);
  const rearSwitchRockerGeo = new RoundedBoxGeometry(0.030, 0.024, 0.018, 2, 0.004);
  const cablePortGeo = new THREE.CylinderGeometry(0.020, 0.024, 0.022, 14);
  const cableCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.08, -0.022),
    new THREE.Vector3(0.035, -0.17, -0.014),
  ]);
  const cableCordGeo = new THREE.TubeGeometry(cableCordCurve, 12, 0.0085, 8, false);

  // 8. 1:1 Integrated Ergonomic Gaming Stool (Smooth Trumpet Base, Brass Footrest Ring, Contoured Bucket Seat & Tapered Shield Backrest)
  const stoolPedestalGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.214, 0),
      new THREE.Vector2(0.214, 0.014),
      new THREE.Vector2(0.198, 0.028),
      new THREE.Vector2(0.112, 0.048),
      new THREE.Vector2(0.054, 0.074),
      new THREE.Vector2(0.038, 0.098),
      new THREE.Vector2(0.034, 0.245),
      new THREE.Vector2(0.044, 0.256),
      new THREE.Vector2(0.032, 0.268),
      new THREE.Vector2(0.032, 0.415),
      new THREE.Vector2(0.076, 0.440),
      new THREE.Vector2(0, 0.446),
    ],
    28,
  );
  const stoolFootrestRingGeo = new THREE.TorusGeometry(0.168, 0.013, 12, 32);
  const stoolFootrestSpokeGeo = new THREE.CylinderGeometry(0.0085, 0.0095, 0.148, 10);
  const stoolAdjustLeverGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.12, 8);
  const stoolAdjustKnobGeo = new RoundedBoxGeometry(0.042, 0.018, 0.024, 3, 0.006);

  // Contoured rounded ergonomic bucket seat cushion (preserving crimson skirt + plush top)
  const stoolCushionSkirtGeo = makeErgonomicSeatCushionGeo(0.41, 0.39, 0.058);
  const stoolCushionTopGeo = makeErgonomicSeatCushionGeo(0.425, 0.405, 0.062);

  // Rounded stadium piping ring tracing cushion perimeter
  const seatPipePts: THREE.Vector3[] = [];
  const pipeSegs = 28;
  for (let i = 0; i < pipeSegs; i++) {
    const a = (i / pipeSegs) * Math.PI * 2;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    // Superellipse (n=2.6) matches the rounded ergonomic bucket cushion outline cleanly
    const sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.78) * 0.212;
    const sz = Math.sign(cz) * Math.pow(Math.abs(cz), 0.78) * 0.204;
    seatPipePts.push(new THREE.Vector3(sx, 0, sz));
  }
  const stoolPipingRingGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(seatPipePts, true),
    36,
    0.0065,
    8,
    true,
  );

  // Curved S-bent spine bracket rising cleanly into the tall tapered ergonomic backrest
  const stoolSpineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.43, 0.02),
    new THREE.Vector3(0, 0.448, 0.148),
    new THREE.Vector3(0, 0.525, 0.222),
    new THREE.Vector3(0, 0.725, 0.245),
  ]);
  const stoolBackSpineGeo = new THREE.TubeGeometry(stoolSpineCurve, 20, 0.016, 12, false);
  const stoolBackrestGeo = makeCurvedStoolBackrestGeo(0.37, 0.36, 0.056, 0.052);

  const backrestWeltCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.155, 0.024, 0.004),
      new THREE.Vector3(0, 0.014, 0.052),
      new THREE.Vector3(0.155, 0.024, 0.004),
      new THREE.Vector3(0.184, 0.145, 0.018),
      new THREE.Vector3(0.142, 0.315, 0.036),
      new THREE.Vector3(0, 0.352, 0.088),
      new THREE.Vector3(-0.142, 0.315, 0.036),
      new THREE.Vector3(-0.184, 0.145, 0.018),
    ],
    true,
  );
  const stoolBackrestWeltGeo = new THREE.TubeGeometry(backrestWeltCurve, 36, 0.006, 8, true);

  return {
    weightedBaseGeo,
    waistCollarGeo,
    baseFrontRecessGeo,
    baseTrimStripGeo,
    sideCheekGeo,
    coreCabinetGeo,
    cheekNeonTrimGeo,
    cheekGoldTrimGeo,
    upperScreenBezelGeo,
    upperScreenFaceGeo,
    screenMullionBarGeo,
    reelScreenBezelGeo,
    reelDrumScreenGeo,
    reelDividerGeo,
    subStatusBarGeo,
    buttonDeckBolsterGeo,
    buttonDeckTrimTubeGeo,
    buttonDeckPlateGeo,
    buttonDeckFiligreeGeo,
    buttonCollarGeo,
    buttonCapGeo,
    buttonSquareCapGeo,
    buttonLedStripGeo,
    underDeckGlowGeo,
    lowerSkirtAccentGeo,
    payoutHoodGeo,
    payoutBowlGeo,
    payoutLipGeo,
    marqueeNeckGeo,
    marqueeShellGeo,
    marqueeInnerRimGeo,
    marqueeFaceGeo,
    rearDoorGeo,
    rearDoorHandleGeo,
    rearKeyEscutcheonGeo,
    rearKeySlotGeo,
    rearVentLouverGeo,
    rearSwitchPlateGeo,
    rearSwitchRockerGeo,
    cablePortGeo,
    cableCordGeo,
    stoolPedestalGeo,
    stoolFootrestRingGeo,
    stoolFootrestSpokeGeo,
    stoolAdjustLeverGeo,
    stoolAdjustKnobGeo,
    stoolCushionSkirtGeo,
    stoolCushionTopGeo,
    stoolPipingRingGeo,
    stoolBackSpineGeo,
    stoolBackrestGeo,
    stoolBackrestWeltGeo,
  };
}

export function buildElectronicSlotMachineAndStool(
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
  stoolOffsetZ: number,
  sharedGeoPack?: SlotMachineGeoPack,
  cabinetTheme: CasinoSlotCabinetTheme = CASINO_SLOT_CABINET_THEMES.lucky_draw,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ElectronicSlotMachineAndStool';
  const geo = sharedGeoPack ?? createSlotMachineGeoPack();

  // 1. Curved Pedestal Base (0 .. 0.45m H, concave toe-kick & flared rounded foot — preserves charcoal & gold palette)
  addPart(g, styler, geo.weightedBaseGeo, '#2a2b34', 0, 0, 0, 0.004, {
    roughness: 0.56,
    metalness: 0.28,
  });
  addPart(g, styler, geo.waistCollarGeo, '#202129', 0, 0.452, -0.022, 0.003, {
    roughness: 0.46,
    metalness: 0.34,
  });
  addPart(g, styler, geo.baseFrontRecessGeo, '#1b1d25', 0, 0.24, 0.095, 0.002, {
    roughness: 0.62,
    metalness: 0.2,
  });
  addPart(g, styler, geo.baseTrimStripGeo, '#c29b42', 0, 0.422, 0.168, 0, {
    metalness: 0.85,
    roughness: 0.22,
  });

  // 2. Sculpted Modern Curved C-Profile Cabinet Body & Rounded Side Cheeks (0.45 .. 1.65m H)
  addPart(g, styler, geo.coreCabinetGeo, cabinetTheme.coreBodyHex, 0, 0, 0, 0.003, {
    roughness: 0.44,
    metalness: 0.26,
    clearcoat: 0.28,
  });
  for (const side of [-1, 1]) {
    addPart(g, styler, geo.sideCheekGeo, cabinetTheme.sideCheekHex, side * 0.274, 0, 0, 0.003, {
      roughness: 0.40,
      metalness: 0.28,
      clearcoat: 0.34,
    });
    // Sweeping Curved LED Edge Lighting Hugging the C-Curve Profile (preserves existing bank theme color)
    addPart(g, styler, geo.cheekNeonTrimGeo, cabinetTheme.neonTrimHex, side * 0.258, 0, 0, 0, {
      emissiveHex: cabinetTheme.neonEmissiveHex,
      emissiveIntensity: 0.54,
      roughness: 0.2,
    });
    // Curved Gold Filigree Side Trim Rail
    addPart(g, styler, geo.cheekGoldTrimGeo, '#c29b42', side * 0.302, 0, 0, 0, {
      metalness: 0.86,
      roughness: 0.22,
    });
  }

  // 3. Upper Concave Curved Multi-Tier LED Display (y = 1.22 .. 1.57m)
  addPart(g, styler, geo.upperScreenBezelGeo, cabinetTheme.frameHex, 0, 0, 0, 0, {
    roughness: 0.32,
    metalness: 0.32,
    emissiveHex: cabinetTheme.frameEmissiveHex,
    emissiveIntensity: 0.22,
  });
  addPart(g, styler, geo.upperScreenFaceGeo, '#ffffff', 0, 0, 0, 0, {
    tex: tex.slotUpperBonus,
    emissiveHex: cabinetTheme.frameEmissiveHex,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    clearcoat: 0.76,
  });

  // Rounded Horizontal Divider Mullion Bar Between Upper & Lower Curved Displays
  addPart(g, styler, geo.screenMullionBarGeo, '#202129', 0, 1.208, evalModernSlotFrontZ(1.208) - 0.006, 0.002, {
    metalness: 0.42,
    roughness: 0.30,
  });

  // 4. Lower Concave Curved 3-Reel LED Display + Curved Gilt Reel Dividers (y = 0.88 .. 1.19m)
  addPart(g, styler, geo.reelScreenBezelGeo, cabinetTheme.frameHex, 0, 0, 0, 0, {
    roughness: 0.32,
    metalness: 0.32,
    emissiveHex: cabinetTheme.frameEmissiveHex,
    emissiveIntensity: 0.20,
  });
  addPart(g, styler, geo.reelDrumScreenGeo, '#ffffff', 0, 0, 0, 0, {
    tex: tex.slotLowerReels,
    emissiveHex: '#fde047',
    emissiveIntensity: 0.24,
    roughness: 0.14,
    clearcoat: 0.85,
  });
  for (const dx of [-0.076, 0.076]) {
    addPart(g, styler, geo.reelDividerGeo, '#c29b42', dx, 0, 0, 0, {
      metalness: 0.88,
      roughness: 0.2,
    });
  }

  // Sleek Slanted Mini Sub-Screen Bar Above the Button Deck
  const subBar = addPart(g, styler, geo.subStatusBarGeo, '#181424', 0, 0.835, 0.184, 0, {
    roughness: 0.26,
    metalness: 0.35,
  });
  subBar.rotation.x = -0.52;

  // 5. Cantilevered Rounded Pill-Trapezoid Digital Button Deck + Perimeter LED Trim + Illuminated Buttons
  const deckGrp = new THREE.Group();
  deckGrp.position.set(0, 0.716, 0.258);
  deckGrp.rotation.x = 0.14;
  g.add(deckGrp);
  addPart(deckGrp, styler, geo.buttonDeckBolsterGeo, cabinetTheme.deckBolsterHex, 0, 0, 0, 0.002, {
    roughness: 0.36,
    metalness: 0.20,
    clearcoat: 0.48,
    emissiveHex: cabinetTheme.deckEmissiveHex,
    emissiveIntensity: 0.14,
  });
  addPart(deckGrp, styler, geo.buttonDeckTrimTubeGeo, cabinetTheme.neonTrimHex, 0, 0, 0, 0, {
    emissiveHex: cabinetTheme.neonEmissiveHex,
    emissiveIntensity: 0.56,
    roughness: 0.2,
  });
  addPart(deckGrp, styler, geo.buttonDeckPlateGeo, '#231934', 0, 0.056, -0.006, 0, {
    roughness: 0.28,
    metalness: 0.26,
  });
  for (const side of [-1, 1]) {
    addPart(deckGrp, styler, geo.buttonDeckFiligreeGeo, '#c29b42', side * 0.236, 0.064, 0.006, 0, {
      metalness: 0.88,
      roughness: 0.22,
    });
  }
  addPart(deckGrp, styler, geo.buttonLedStripGeo, '#fbbf24', 0, 0.076, -0.058, 0, {
    emissiveHex: '#f59e0b',
    emissiveIntensity: 0.58,
  });
  // Left circular control button + right prominent circular spin button (matches blueprint 3/4 view)
  for (const [bx, bz, colHex] of [
    [-0.172, 0.018, '#38bdf8'],
    [0.168, 0.022, '#f8fafc'],
  ] as Array<[number, number, string]>) {
    addPart(deckGrp, styler, geo.buttonCollarGeo, '#18181b', bx, 0.078, bz, 0);
    addPart(deckGrp, styler, geo.buttonCapGeo, colHex, bx, 0.084, bz, 0, {
      emissiveHex: colHex,
      emissiveIntensity: 0.64,
      roughness: 0.2,
    });
  }
  // Center 2-row rounded square illuminated push-buttons (bet/lines/auto)
  const squareBtnSpec: Array<[number, number, string]> = [
    [-0.095, -0.008, '#38bdf8'],
    [-0.032, -0.008, cabinetTheme.neonTrimHex],
    [0.032, -0.008, '#facc15'],
    [0.095, -0.008, '#facc15'],
    [-0.095, 0.036, '#38bdf8'],
    [-0.032, 0.036, cabinetTheme.neonTrimHex],
    [0.032, 0.036, '#facc15'],
    [0.095, 0.036, '#38bdf8'],
  ];
  for (const [bx, bz, colHex] of squareBtnSpec) {
    addPart(deckGrp, styler, geo.buttonSquareCapGeo, colHex, bx, 0.082, bz, 0, {
      emissiveHex: colHex,
      emissiveIntensity: 0.62,
      roughness: 0.22,
    });
  }

  // 6. Lower Recessed Knee Cove Glow, Vertical Skirt Accents & Rounded Chrome Payout Tray (y = 0.46 .. 0.70m)
  addPart(g, styler, geo.underDeckGlowGeo, cabinetTheme.underGlowHex, 0, 0.684, 0.192, 0, {
    emissiveHex: cabinetTheme.underGlowHex,
    emissiveIntensity: 0.54,
    roughness: 0.2,
  });
  for (const side of [-1, 1]) {
    const accent = addPart(
      g,
      styler,
      geo.lowerSkirtAccentGeo,
      cabinetTheme.neonTrimHex,
      side * 0.244,
      0.578,
      0.168,
      0,
      {
        emissiveHex: cabinetTheme.neonEmissiveHex,
        emissiveIntensity: 0.52,
        roughness: 0.2,
      },
    );
    accent.rotation.x = 0.14;
  }
  addPart(g, styler, geo.payoutHoodGeo, '#262733', 0, 0.572, 0.160, 0.002, {
    roughness: 0.48,
    metalness: 0.35,
  });
  addPart(g, styler, geo.payoutBowlGeo, '#cbd5e1', 0, 0.494, 0.184, 0, {
    metalness: 0.86,
    roughness: 0.22,
  });
  addPart(g, styler, geo.payoutLipGeo, '#e2e8f0', 0, 0.506, 0.218, 0, {
    metalness: 0.90,
    roughness: 0.18,
  });

  // 7. Sleek Arched Dome JACKPOT Crown Topper (flush low neck, smooth domed arch reaching exact 1.90m H, no finial spike)
  const topperGrp = new THREE.Group();
  topperGrp.position.set(0, 1.650, -0.020);
  topperGrp.rotation.x = -0.06;
  g.add(topperGrp);

  addPart(topperGrp, styler, geo.marqueeNeckGeo, '#c29b42', 0, 0.015, 0, 0, {
    metalness: 0.86,
    roughness: 0.22,
  });
  addPart(topperGrp, styler, geo.marqueeShellGeo, cabinetTheme.frameHex, 0, 0.138, 0, 0.002, {
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 0.42,
  });
  addPart(topperGrp, styler, geo.marqueeInnerRimGeo, '#c29b42', 0, 0.138, 0, 0, {
    metalness: 0.88,
    roughness: 0.20,
  });
  addPart(topperGrp, styler, geo.marqueeFaceGeo, '#ffffff', 0, 0.138, 0.063, 0, {
    tex: tex.slotMarquee,
    emissiveHex: '#facc15',
    emissiveIntensity: 0.34,
    roughness: 0.18,
    clearcoat: 0.75,
  });
  const backMarquee = addPart(topperGrp, styler, geo.marqueeFaceGeo, '#ffffff', 0, 0.138, -0.063, 0, {
    tex: tex.slotMarquee,
    emissiveHex: '#facc15',
    emissiveIntensity: 0.30,
    roughness: 0.18,
    clearcoat: 0.75,
  });
  backMarquee.rotation.y = Math.PI;

  // (Side Pull Lever intentionally omitted per 1:1 modern curved slot request without pull handle)

  // 8. Rear Elevation Details (Lockable Service Door, Upper/Mid Vent Louver Slots, Center Red Power Switch, Cable Inlet)
  addPart(g, styler, geo.rearDoorGeo, '#2a2b34', 0, 0.96, -0.224, 0.003, {
    roughness: 0.52,
    metalness: 0.28,
  });
  addPart(g, styler, geo.rearDoorHandleGeo, '#94a3b8', 0.175, 1.12, -0.240, 0.002, {
    metalness: 0.8,
    roughness: 0.25,
  });
  addPart(g, styler, geo.rearKeyEscutcheonGeo, '#cbd5e1', 0, 1.24, -0.236, 0.001, {
    metalness: 0.85,
  }).rotation.x = Math.PI * 0.5;
  addPart(g, styler, geo.rearKeySlotGeo, '#0f172a', 0, 1.24, -0.240, 0);

  for (const lx of [-0.125, 0.125]) {
    for (let vi = 0; vi < 4; vi++) {
      addPart(g, styler, geo.rearVentLouverGeo, '#14151c', lx, 1.32 + vi * 0.026, -0.236, 0);
    }
    for (let vi = 0; vi < 4; vi++) {
      addPart(g, styler, geo.rearVentLouverGeo, '#14151c', lx, 0.84 + vi * 0.024, -0.236, 0);
    }
  }
  addPart(g, styler, geo.rearSwitchPlateGeo, '#14151c', 0, 0.88, -0.236, 0.001);
  addPart(g, styler, geo.rearSwitchRockerGeo, '#ef4444', 0, 0.88, -0.240, 0, {
    emissiveHex: '#dc2626',
    emissiveIntensity: 0.65,
  });
  // Cable Inlet port & cord on lower side flank
  addPart(g, styler, geo.cablePortGeo, '#18181f', -0.296, 0.68, -0.10, 0.001).rotation.z = Math.PI * 0.5;
  addPart(g, styler, geo.cableCordGeo, '#18181f', -0.305, 0.68, -0.10, 0);

  // 9. Integrated Ergonomic Gaming Stool (Preserves Crimson Leather, Brushed Chrome & Gold Piping + Brass Footrest Ring)
  const stool = new THREE.Group();
  stool.position.set(0, 0, stoolOffsetZ);

  addPart(stool, styler, geo.stoolPedestalGeo, '#cbd5e1', 0, 0, 0, 0, {
    metalness: 0.88,
    roughness: 0.20,
  });
  addPart(stool, styler, geo.stoolFootrestRingGeo, '#c29b42', 0, 0.205, 0, 0, {
    metalness: 0.88,
    roughness: 0.20,
  }).rotation.x = Math.PI * 0.5;
  for (let si = 0; si < 4; si++) {
    const a = (si / 4) * Math.PI * 2 + Math.PI * 0.25;
    const spoke = addPart(
      stool,
      styler,
      geo.stoolFootrestSpokeGeo,
      '#94a3b8',
      Math.cos(a) * 0.098,
      0.190,
      Math.sin(a) * 0.098,
      0,
      { metalness: 0.86, roughness: 0.22 },
    );
    spoke.rotation.order = 'YXZ';
    spoke.rotation.y = -a;
    spoke.rotation.z = Math.PI * 0.5 - 0.18;
  }

  // Hydraulic Seat Height Adjust Lever
  const lever = addPart(stool, styler, geo.stoolAdjustLeverGeo, '#cbd5e1', 0.095, 0.415, 0.03, 0, {
    metalness: 0.85,
  });
  lever.rotation.z = Math.PI * 0.5 - 0.12;
  addPart(stool, styler, geo.stoolAdjustKnobGeo, '#18181b', 0.155, 0.405, 0.03, 0);

  // Contoured Rounded Bucket Seat Cushion + Gold & Chrome Piping Welts
  addPart(stool, styler, geo.stoolCushionSkirtGeo, '#700f1c', 0, 0.442, 0, 0.002, {
    roughness: 0.52,
    sheen: 0.35,
  });
  addPart(stool, styler, geo.stoolCushionTopGeo, '#941628', 0, 0.486, 0, 0.002, {
    roughness: 0.44,
    sheen: 0.42,
  });
  addPart(stool, styler, geo.stoolPipingRingGeo, '#cbd5e1', 0, 0.460, 0, 0, {
    metalness: 0.84,
    roughness: 0.22,
  });
  addPart(stool, styler, geo.stoolPipingRingGeo, '#b38b38', 0, 0.506, 0, 0, {
    metalness: 0.82,
    roughness: 0.25,
  });

  // Curved Chrome Spine Bar + Tall Contoured Tapered Shield Gaming Backrest
  addPart(stool, styler, geo.stoolBackSpineGeo, '#cbd5e1', 0, 0, 0, 0, {
    metalness: 0.88,
    roughness: 0.20,
  });
  addPart(stool, styler, geo.stoolBackrestGeo, '#941628', 0, 0.575, 0.155, 0.002, {
    roughness: 0.44,
    sheen: 0.38,
  });
  addPart(stool, styler, geo.stoolBackrestWeltGeo, '#b38b38', 0, 0.575, 0.155, 0, {
    metalness: 0.72,
    roughness: 0.30,
  });

  g.add(stool);

  return g;
}

// =============================================================================
// BLUEPRINT #7: BLACKJACK & BACCARAT TABLE + ARMCHAIRS (240cm W x 76cm H, 1:1 Sculpted)
// =============================================================================

export function buildBlackjackBaccaratTable(
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'BlackjackBaccaratTable';

  // 1. Turned Fluted Mahogany Twin Pedestal Columns, Sledge Feet, H-Stretcher & Rear Footwell w/ Brass Drop Box Lock
  const pedestalColGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.165, 0),
      new THREE.Vector2(0.165, 0.04),
      new THREE.Vector2(0.135, 0.08),
      new THREE.Vector2(0.115, 0.20),
      new THREE.Vector2(0.132, 0.36),
      new THREE.Vector2(0.105, 0.52),
      new THREE.Vector2(0.145, 0.62),
      new THREE.Vector2(0, 0.64),
    ],
    18,
  );
  const footGeo = new RoundedBoxGeometry(0.36, 0.065, 0.62, 3, 0.022);
  for (const px of [-0.62, 0.62]) {
    addPart(g, styler, footGeo, '#451d0e', px, 0.032, 0, 0.004, { tex: tex.mahoganyWood });
    addPart(g, styler, pedestalColGeo, '#522512', px, 0.06, 0, 0.004, {
      tex: tex.mahoganyWood,
      roughness: 0.40,
    });
  }
  addPart(g, styler, new RoundedBoxGeometry(1.24, 0.07, 0.11, 3, 0.02), '#522512', 0, 0.18, 0, 0.003, {
    tex: tex.mahoganyWood,
  });
  // Rear Dealer Modesty Panel (Footwell) + Under-Table Cash Drawer + Brass Drop Box Lock
  addPart(g, styler, new RoundedBoxGeometry(1.24, 0.52, 0.06, 2, 0.014), '#481f10', 0, 0.44, -0.26, 0.003, {
    tex: tex.mahoganyWood,
  });
  addPart(g, styler, new RoundedBoxGeometry(0.56, 0.12, 0.06, 2, 0.012), '#5e2a14', -0.22, 0.63, -0.32, 0.002);
  addPart(g, styler, new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12), '#d4af37', -0.22, 0.63, -0.355, 0, {
    metalness: 0.88,
  }).rotation.x = Math.PI * 0.5;
  addPart(g, styler, new RoundedBoxGeometry(0.16, 0.09, 0.05, 2, 0.012), '#d4af37', 0.36, 0.62, -0.312, 0.001, {
    metalness: 0.86,
    roughness: 0.22,
  });

  // 2. True D-Shaped Mahogany Under-Apron + Crisp Planar-Mapped Green Baize Felt Bed (`0.76m H`)
  const drawDTable = (s: THREE.Shape, R: number, backOffset = 0) => {
    const yStraight = 0.24 + backOffset;
    s.moveTo(-R, yStraight);
    s.absarc(0, 0.24, R, Math.PI, Math.PI * 2, false);
    s.lineTo(R, yStraight);
    s.closePath();
  };
  const bjApronGeo = makeExtrudeTopMappedGeo((s) => drawDTable(s, 1.18, 0.14), 0.075, 0.018, 3, 28);
  const bjFeltGeo = makeExtrudeTopMappedGeo((s) => drawDTable(s, 1.14, 0.04), 0.036, 0.006, 2, 28);
  addPart(g, styler, bjApronGeo, '#4d2312', 0, 0.69, 0, 0.004, { tex: tex.mahoganyWood });
  addPart(g, styler, bjFeltGeo, '#ffffff', 0, 0.742, 0, 0, {
    tex: tex.blackjackFelt,
    roughness: 0.86,
  });

  // Padded Dark Leather D-Arc Armrest Bolster + Twin Brass Hand-Rest Bars + Rear Straight Bolster
  addPart(
    g,
    styler,
    new THREE.TorusGeometry(1.18, 0.068, 12, 32, Math.PI),
    '#27201c',
    0,
    0.765,
    -0.24,
    0.004,
    { roughness: 0.42, sheen: 0.32 },
  ).rotation.set(Math.PI * 0.5, 0, 0);
  addPart(g, styler, new RoundedBoxGeometry(2.44, 0.10, 0.20, 4, 0.042), '#27201c', 0, 0.765, -0.34, 0.004, {
    roughness: 0.42,
    sheen: 0.3,
  });
  // Curved Brass Cup/Rail Inlay Strips on Front Player Edge
  for (const sideAng of [-0.62, 0.62]) {
    const bx = Math.sin(sideAng) * 1.18;
    const bz = -0.24 + Math.cos(sideAng) * 1.18;
    const rail = addPart(g, styler, new THREE.CylinderGeometry(0.012, 0.012, 0.24, 10), '#d4af37', bx, 0.814, bz, 0, {
      metalness: 0.88,
      roughness: 0.2,
    });
    rail.rotation.order = 'YXZ';
    rail.rotation.y = sideAng;
    rail.rotation.z = Math.PI * 0.5;
  }

  // 3. Recessed Mahogany Dealer Chip Rack Tray, Angled Dealing Card Shoe, Discard Rack & Chip Stacks
  addPart(g, styler, new RoundedBoxGeometry(0.72, 0.036, 0.20, 3, 0.012), '#3f2012', 0, 0.785, -0.18, 0.002);
  const chipCols = ['#dc2626', '#2563eb', '#16a34a', '#18181b', '#eab308', '#a855f7'];
  const chipStackGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.042, 12);
  for (let c = 0; c < chipCols.length; c++) {
    addPart(g, styler, chipStackGeo, chipCols[c], -0.25 + c * 0.10, 0.802, -0.18, 0);
  }
  // Angled Card Shoe on Left/Right & Transparent Discard Rack
  const shoe = addPart(g, styler, new RoundedBoxGeometry(0.13, 0.095, 0.23, 3, 0.016), '#1f2937', 0.74, 0.815, -0.14, 0.002, {
    roughness: 0.28,
    clearcoat: 0.6,
  });
  shoe.rotation.y = -0.32;
  addPart(g, styler, new RoundedBoxGeometry(0.11, 0.11, 0.08, 2, 0.01), '#cbd5e1', -0.78, 0.82, -0.15, 0.001, {
    roughness: 0.14,
    clearcoat: 0.85,
  }).rotation.y = 0.25;

  // 4. Three Curved Tufted Dark Leather Casino Armchairs at Exact Seat Spots (`CASINO_INTERIOR_SEAT_SPOTS`)
  const chairBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.22, 0),
      new THREE.Vector2(0.21, 0.024),
      new THREE.Vector2(0.06, 0.055),
      new THREE.Vector2(0.042, 0.085),
      new THREE.Vector2(0.040, 0.43),
      new THREE.Vector2(0.09, 0.45),
      new THREE.Vector2(0, 0.455),
    ],
    22,
  );
  const chairSeatGeo = new RoundedBoxGeometry(0.46, 0.105, 0.44, 4, 0.042);
  const chairBackGeo = makeCurvedStoolBackrestGeo(0.44, 0.34, 0.065, 0.055);
  const chairArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.21, 0.66, -0.16),
    new THREE.Vector3(0.23, 0.62, 0.02),
    new THREE.Vector3(0.22, 0.53, 0.15),
    new THREE.Vector3(0.20, 0.48, 0.10),
  ]);
  const chairArmGeo = new THREE.TubeGeometry(chairArmCurve, 14, 0.026, 8, false);

  for (const ang of [-0.68, 0.0, 0.68]) {
    const cx = Math.sin(ang) * 1.62;
    const cz = -0.24 + Math.cos(ang) * 1.62;
    const chair = new THREE.Group();
    chair.position.set(cx, 0, cz);
    chair.rotation.y = ang + Math.PI;
    addPart(chair, styler, chairBaseGeo, '#cbd5e1', 0, 0, 0, 0, {
      metalness: 0.88,
      roughness: 0.20,
    });
    addPart(chair, styler, chairSeatGeo, '#a41629', 0, 0.48, 0, 0.002, {
      tex: tex.leatherTufted,
      roughness: 0.46,
      sheen: 0.38,
    });
    const back = addPart(chair, styler, chairBackGeo, '#a41629', 0, 0.51, -0.19, 0.002, {
      tex: tex.leatherTufted,
      roughness: 0.46,
      sheen: 0.38,
    });
    back.rotation.y = Math.PI;
    addPart(chair, styler, chairArmGeo, '#78101e', 0, 0, 0, 0, { roughness: 0.44 });
    const leftArm = addPart(chair, styler, chairArmGeo, '#78101e', 0, 0, 0, 0, { roughness: 0.44 });
    leftArm.scale.x = -1;
    g.add(chair);
  }

  // Standing Blackjack Dealer is spawned dynamically as a 3D animated Plaza female NPC inside CerriaArena

  return g;
}

// =============================================================================
// BLUEPRINT #8: LUXURY ROULETTE TABLE & SPINNING WHEEL (270cm L x 85cm H, 1:1 Sculpted)
// =============================================================================

export interface RouletteTableHandle {
  group: THREE.Group;
  wheelRotor: THREE.Group;
}

export function buildLuxuryRouletteTable(
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): RouletteTableHandle {
  const g = new THREE.Group();
  g.name = 'LuxuryRouletteTableAndWheel';

  // 1. Sculpted Carved Lyre/Hourglass Mahogany Pedestal Legs + Beveled Sledge Feet + Cross Stretcher (screen_3cc6b11f.png)
  const lyrePedestalGeo = makeSmoothRoundedSideExtrude(
    (s) => {
      s.moveTo(-0.28, 0.06);
      s.lineTo(-0.24, 0.14);
      s.quadraticCurveTo(-0.14, 0.38, -0.22, 0.62);
      s.lineTo(-0.28, 0.72);
      s.lineTo(0.28, 0.72);
      s.lineTo(0.22, 0.62);
      s.quadraticCurveTo(0.14, 0.38, 0.24, 0.14);
      s.lineTo(0.28, 0.06);
      s.closePath();
    },
    0.20,
    0.016,
    4,
    16,
  );
  const sledgeFootGeo = new RoundedBoxGeometry(0.32, 0.075, 0.78, 3, 0.025);
  for (const px of [-0.88, 0.88]) {
    addPart(g, styler, sledgeFootGeo, '#3e1a0d', px, 0.037, 0, 0.004, { tex: tex.mahoganyWood });
    addPart(g, styler, lyrePedestalGeo, '#4d2312', px, 0, 0, 0.004, {
      tex: tex.mahoganyWood,
      roughness: 0.40,
    });
  }
  addPart(g, styler, new RoundedBoxGeometry(1.76, 0.085, 0.12, 3, 0.02), '#4d2312', 0, 0.21, 0, 0.003, {
    tex: tex.mahoganyWood,
  });

  // 2. Contoured Roulette Table Bed w/ Curved Wheel-End Bulge + Continuous Padded Leather Rail (`Top Plan Layout`)
  const drawRoulettePlan = (s: THREE.Shape, expand = 0) => {
    const leftX = -1.32 - expand;
    const rightX = 1.36 + expand;
    const topFrontZ = 0.62 + expand; // player side (+Z) -> y_shape = -topFrontZ
    const backGridZ = -0.60 - expand; // dealer side (-Z) -> y_shape = -backGridZ
    const backWheelZ = -0.74 - expand; // wider bulge behind wheel
    const r = 0.22 + expand * 0.5;
    const rWheel = 0.52 + expand * 0.5;

    s.moveTo(leftX + r, -topFrontZ);
    s.lineTo(rightX - rWheel, -topFrontZ);
    s.quadraticCurveTo(rightX, -topFrontZ, rightX, -(topFrontZ - rWheel));
    s.lineTo(rightX, -(backWheelZ + rWheel));
    s.quadraticCurveTo(rightX, -backWheelZ, rightX - rWheel, -backWheelZ);
    s.lineTo(0.46, -backWheelZ);
    s.quadraticCurveTo(0.30, -backWheelZ, 0.22, -backGridZ);
    s.lineTo(leftX + r, -backGridZ);
    s.quadraticCurveTo(leftX, -backGridZ, leftX, -(backGridZ + r));
    s.lineTo(leftX, -(topFrontZ - r));
    s.quadraticCurveTo(leftX, -topFrontZ, leftX + r, -topFrontZ);
    s.closePath();
  };

  const rouletteBedGeo = makeExtrudeTopMappedGeo((s) => drawRoulettePlan(s, 0), 0.115, 0.024, 4, 20);
  addPart(g, styler, rouletteBedGeo, '#4d2312', 0, 0.72, 0, 0.005, {
    tex: tex.mahoganyWood,
    roughness: 0.40,
  });

  // Continuous Padded Dark Leather Armrest Bolster hugging the contoured table outline
  const railCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-1.12, 0.845, 0.64),
      new THREE.Vector3(0.0, 0.845, 0.64),
      new THREE.Vector3(0.92, 0.845, 0.64),
      new THREE.Vector3(1.32, 0.845, 0.46),
      new THREE.Vector3(1.38, 0.845, 0.0),
      new THREE.Vector3(1.30, 0.845, -0.56),
      new THREE.Vector3(0.92, 0.845, -0.76),
      new THREE.Vector3(0.40, 0.845, -0.76),
      new THREE.Vector3(0.22, 0.845, -0.62),
      new THREE.Vector3(-1.12, 0.845, -0.62),
      new THREE.Vector3(-1.34, 0.845, -0.44),
      new THREE.Vector3(-1.34, 0.845, 0.46),
    ],
    true,
  );
  addPart(g, styler, new THREE.TubeGeometry(railCurve, 64, 0.058, 12, true), '#26201c', 0, 0, 0, 0.004, {
    roughness: 0.44,
    sheen: 0.3,
  });

  // Inner Green Emerald Felt Bed covering entire tabletop interior
  const feltBaseGeo = makeExtrudeTopMappedGeo((s) => drawRoulettePlan(s, -0.095), 0.04, 0.006, 2, 18);
  addPart(g, styler, feltBaseGeo, '#145a36', 0, 0.815, 0, 0, { roughness: 0.88 });

  // Crisp European Roulette Bet Grid Panel cleanly inset on left section
  addPart(g, styler, new RoundedBoxGeometry(1.66, 0.025, 1.04, 2, 0.008), '#ffffff', -0.40, 0.848, 0.01, 0, {
    tex: tex.rouletteFelt,
    roughness: 0.86,
  });

  // Colorful Stacked Casino Chips & Dealer Rake Marker beside Wheel
  const chipCols = ['#dc2626', '#2563eb', '#facc15', '#16a34a', '#a855f7'];
  for (let i = 0; i < chipCols.length; i++) {
    addPart(
      g,
      styler,
      new THREE.CylinderGeometry(0.032, 0.032, 0.075 + (i % 2) * 0.035, 12),
      chipCols[i],
      0.46 + (i % 2) * 0.08,
      0.895,
      -0.38 + i * 0.15,
      0,
    );
  }
  addPart(g, styler, new RoundedBoxGeometry(0.28, 0.022, 0.045, 2, 0.008), '#d4af37', 0.86, 0.87, 0.48, 0.001, {
    metalness: 0.82,
  });

  // 3. Sculpted Turned Mahogany Wheel Bowl Housing (`80cm` diameter at `x = +0.86`) w/ Brass Deflectors
  const wheelBowlGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.49, 0),
      new THREE.Vector2(0.49, 0.06),
      new THREE.Vector2(0.47, 0.13),
      new THREE.Vector2(0.455, 0.165),
      new THREE.Vector2(0.415, 0.175),
      new THREE.Vector2(0.395, 0.135),
      new THREE.Vector2(0.385, 0.085),
      new THREE.Vector2(0, 0.085),
    ],
    32,
  );
  addPart(g, styler, wheelBowlGeo, '#4d2312', 0.86, 0.842, 0, 0.004, {
    tex: tex.mahoganyWood,
    roughness: 0.34,
    clearcoat: 0.45,
  });
  // Diamond Brass Canoe Ball Deflectors inside Ball Track
  const deflectorGeo = new RoundedBoxGeometry(0.024, 0.012, 0.045, 2, 0.004);
  for (let di = 0; di < 8; di++) {
    const a = (di / 8) * Math.PI * 2;
    const def = addPart(
      g,
      styler,
      deflectorGeo,
      '#e7c667',
      0.86 + Math.cos(a) * 0.41,
      0.982,
      Math.sin(a) * 0.41,
      0,
      { metalness: 0.9, roughness: 0.18 },
    );
    def.rotation.y = -a;
  }

  // 4. Spinning Rotor (37-Pocket Wheel Disc + Turned Brass Turret Spindle + Cross Handles + Ivory Ball)
  const wheelRotor = new THREE.Group();
  wheelRotor.position.set(0.86, 0.957, 0);
  addPart(wheelRotor, styler, new THREE.CylinderGeometry(0.385, 0.385, 0.028, 32), '#ffffff', 0, 0, 0, 0, {
    tex: tex.rouletteWheelDisc,
    roughness: 0.22,
    clearcoat: 0.60,
  });
  const spindleGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.082, 0),
      new THREE.Vector2(0.072, 0.035),
      new THREE.Vector2(0.044, 0.095),
      new THREE.Vector2(0.056, 0.145),
      new THREE.Vector2(0.036, 0.195),
      new THREE.Vector2(0.052, 0.232),
      new THREE.Vector2(0.026, 0.258),
      new THREE.Vector2(0, 0.265),
    ],
    22,
  );
  addPart(wheelRotor, styler, spindleGeo, '#d4af37', 0, 0.014, 0, 0.002, {
    metalness: 0.90,
    roughness: 0.16,
  });
  // Cross Turret Spoke Handles w/ Turned Ball Grips + Ivory Ball
  const turretHandleGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.22, 10);
  const turretKnobGeo = new THREE.SphereGeometry(0.020, 10, 8);
  addPart(wheelRotor, styler, turretHandleGeo, '#e7c667', 0, 0.155, 0, 0, { metalness: 0.88 }).rotation.z =
    Math.PI * 0.5;
  addPart(wheelRotor, styler, turretHandleGeo, '#e7c667', 0, 0.162, 0, 0, { metalness: 0.88 }).rotation.x =
    Math.PI * 0.5;
  for (const [kx, ky, kz] of [[-0.115, 0.155, 0], [0.115, 0.155, 0], [0, 0.162, -0.115], [0, 0.162, 0.115]] as [number, number, number][]) {
    addPart(wheelRotor, styler, turretKnobGeo, '#f5dc82', kx, ky, kz, 0, { metalness: 0.9 });
  }
  addPart(wheelRotor, styler, new THREE.SphereGeometry(0.021, 12, 10), '#fffbeb', 0.285, 0.028, 0, 0, {
    roughness: 0.12,
    clearcoat: 0.92,
  });
  g.add(wheelRotor);

  // 5. Three Tufted Dark Leather Casino Stools along Player Betting Side (+Z)
  const rStoolBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.195, 0),
      new THREE.Vector2(0.185, 0.024),
      new THREE.Vector2(0.055, 0.055),
      new THREE.Vector2(0.038, 0.085),
      new THREE.Vector2(0.036, 0.44),
      new THREE.Vector2(0.085, 0.46),
      new THREE.Vector2(0, 0.465),
    ],
    20,
  );
  const rStoolRingGeo = new THREE.TorusGeometry(0.175, 0.011, 8, 22);
  const rStoolSeatGeo = new RoundedBoxGeometry(0.44, 0.105, 0.42, 4, 0.042);
  const rStoolBackGeo = makeCurvedStoolBackrestGeo(0.40, 0.30, 0.06, 0.048);
  const rStoolSpineGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.44, 0),
      new THREE.Vector3(0, 0.445, -0.16),
      new THREE.Vector3(0, 0.52, -0.21),
      new THREE.Vector3(0, 0.70, -0.21),
    ]),
    14,
    0.015,
    8,
    false,
  );

  for (const rx of [-0.92, -0.4, 0.12]) {
    const stool = new THREE.Group();
    stool.position.set(rx, 0, 1.16);
    stool.rotation.y = Math.PI;
    addPart(stool, styler, rStoolBaseGeo, '#cbd5e1', 0, 0, 0, 0, {
      metalness: 0.88,
      roughness: 0.20,
    });
    addPart(stool, styler, rStoolSpineGeo, '#cbd5e1', 0, 0, 0, 0, {
      metalness: 0.88,
      roughness: 0.20,
    });
    const footRing = addPart(stool, styler, rStoolRingGeo, '#cbd5e1', 0, 0.20, 0, 0, {
      metalness: 0.88,
      roughness: 0.20,
    });
    footRing.rotation.x = Math.PI * 0.5;
    addPart(stool, styler, rStoolSeatGeo, '#a41629', 0, 0.49, 0, 0.002, {
      tex: tex.leatherTufted,
      roughness: 0.46,
      sheen: 0.38,
    });
    const sBack = addPart(stool, styler, rStoolBackGeo, '#a41629', 0, 0.52, -0.18, 0.002, {
      tex: tex.leatherTufted,
      roughness: 0.46,
      sheen: 0.38,
    });
    sBack.rotation.y = Math.PI;
    g.add(stool);
  }

  // Standing Roulette Croupier is spawned dynamically as a 3D animated Plaza female NPC inside CerriaArena

  return { group: g, wheelRotor };
}

/**
 * Convenience composition helper placing all furniture & static blueprint assemblies cleanly inside a parent Group.
 */
export function populateCasinoInteriorProps(
  staticParent: THREE.Object3D,
  dynamicParent: THREE.Object3D,
  styler: CafeAssetStyler,
  tex: CasinoTexturePack,
): { rouletteRotor: THREE.Group; slotCabinets: THREE.Group[] } {
  // 1. Grand Hall Architectural Shell (Floor, Walls, Pilasters, Mirrors, Doors, Coffered Ceiling, Mansard Cutaway)
  buildCasinoSingleStoryCutawayHall(staticParent, styler, tex);

  // 2. Ceiling Chandeliers (rebalanced centerpiece + 3 wing chandeliers so Cashier & Doorway stay visually clear)
  const sharedChandelierPack = createChandelierGeoPack();
  for (const chSpec of CASINO_CHANDELIER_SPECS) {
    const ch = buildGrandOrnateChandelier(styler, chSpec.scale, sharedChandelierPack);
    ch.position.set(chSpec.x, chSpec.y, chSpec.z);
    staticParent.add(ch);
  }

  // 3. Cashier Cage & Chip Exchange Booth (`screen_ba437caf.png`)
  const cashier = buildCashierCageBooth(styler, tex);
  cashier.position.set(CASINO_CASHIER_BOOTH.x, 0, CASINO_CASHIER_BOOTH.z);
  cashier.rotation.y = CASINO_CASHIER_BOOTH.rotY;
  staticParent.add(cashier);

  // 4. Luxury Bar Counter & 3-Bay Back-Bar (`screen_453c839d.png`)
  const bar = buildLuxuryBarCounterAssembly(styler, tex);
  bar.position.set(CASINO_LUXURY_BAR.x, 0, CASINO_LUXURY_BAR.z);
  bar.rotation.y = CASINO_LUXURY_BAR.rotY;
  staticParent.add(bar);

  // 5. All 20 Electronic Slot Machines & Swivel Stools (4 distinct color-coded game banks, +0 draw calls)
  const slotCabinets: THREE.Group[] = [];
  const sharedSlotGeoPack = createSlotMachineGeoPack();
  for (const sp of CASINO_SLOT_PLACEMENTS) {
    const slotTheme = getCasinoSlotCabinetTheme(getCasinoSlotGameVariantForPlacementId(sp.id));
    const slotGrp = buildElectronicSlotMachineAndStool(
      styler,
      tex,
      sp.stoolOffsetZ,
      sharedSlotGeoPack,
      slotTheme,
    );
    slotGrp.position.set(sp.x, 0, sp.z);
    slotGrp.rotation.y = sp.rotY;
    staticParent.add(slotGrp);
    slotCabinets.push(slotGrp);
  }

  // 6. All 3 Blackjack & Baccarat Tables + Curved Armchairs + Dealers (`screen_68a3f939.png`)
  for (const bt of CASINO_BLACKJACK_TABLES) {
    const bjGrp = buildBlackjackBaccaratTable(styler, tex);
    bjGrp.position.set(bt.x, 0, bt.z);
    bjGrp.rotation.y = bt.rotY;
    staticParent.add(bjGrp);
  }

  // 7. Grand Luxury Roulette Table + Dynamic Spinning Wheel Rotor (`screen_3cc6b11f.png`)
  const roulette = buildLuxuryRouletteTable(styler, tex);
  roulette.group.position.set(CASINO_ROULETTE_TABLE.x, 0, CASINO_ROULETTE_TABLE.z);
  roulette.group.rotation.y = CASINO_ROULETTE_TABLE.rotY;
  roulette.group.remove(roulette.wheelRotor);
  roulette.wheelRotor.position.set(
    CASINO_ROULETTE_TABLE.x + Math.cos(CASINO_ROULETTE_TABLE.rotY) * 0.86,
    0.95,
    CASINO_ROULETTE_TABLE.z - Math.sin(CASINO_ROULETTE_TABLE.rotY) * 0.86,
  );
  dynamicParent.add(roulette.wheelRotor);
  staticParent.add(roulette.group);

  void createBlitzStrokeMesh;

  return { rouletteRotor: roulette.wheelRotor, slotCabinets };
}
