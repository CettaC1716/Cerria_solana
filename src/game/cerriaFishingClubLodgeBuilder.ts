/**
 * ============================================================================
 * FOREST CLUB // WOODLAND LODGE — 1:1 ARCHITECTURAL 3D BUILDER (BAKED)
 * ============================================================================
 * Perched on the flat +8.50m `west_villa` hilltop plateau (`x = -141.2, z = -22.0`),
 * facing East (+X) toward the West Scenic Ridge Highway driveway.
 *
 * Matches the 4-panel "FOREST CLUB // WOODLAND LODGE" architectural concept sheet 1:1:
 *  - Steep weathered cedar-shingle gable roof + broken-pitch front porch roof
 *  - Projecting central timber-truss cross-gable portico with curved arch knee braces
 *    and hand-carved "FOREST CLUB" wooden signboard
 *  - Twin symmetrical front gable dormers with multi-pane glowing windows
 *  - Vertical board-and-batten honey-cedar timber siding & river-stone masonry plinth
 *  - Massive tapered irregular fieldstone chimney stack + covered firewood storage on North flank
 *  - Timber wrap-around porch & South clubhouse terrace with vertical-spindle railings,
 *    Adirondack chairs, stacked porch firewood, hanging wrought-iron lanterns, & timber steps
 *  - Forest clearing (South-East) with stone fire pit, animated flames, 3 rustic log benches,
 *    stacked woodpile, stepping stone path, mossy boulders, foundation shrubs, & trail signpost
 *  - Existing procedural alpine pines preserved & expanded + framing woodland oaks (InstancedMesh)
 *  - Aggressive static geometry baking by material (`mergeGeometries`) for ultra-low draw calls
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FISHING_CLUB_LODGE_SPEC } from './cerriaHiddenForestRules';
import { createProceduralTreePrototype } from './cerriaProceduralTreeEngine';
import { createStylizedShaderCampfire } from './cerriaStylizedFireEffect';

export interface FishingClubLodgeHandle {
  group: THREE.Group;
  lanternLights: THREE.Mesh[];
  bakedStaticMeshCount: number;
  updateVisuals: (timeSec: number, nightFactor?: number) => void;
  dispose: () => void;
}

const LODGE_PINE_SPECS: readonly [number, number, number, number, number][] = [
  // Original 3 preserved (shifted cleanly outside scaled chimney/terrace footprint)
  [-7.4, -12.6, -0.10, 1.24, 0.4],
  [-7.4, 13.8, -0.10, 1.26, 2.2],
  [7.2, -12.6, -0.08, 1.12, 4.5],
  // Rear pine skyline behind roof ridge (embedded slightly on west rim slope)
  [-8.4, -4.4, -0.42, 1.38, 1.1],
  [-8.4, 3.8, -0.42, 1.34, 3.4],
  // North pine enclosure flanking stone chimney (Panels 1 & 2)
  [-3.2, -13.8, -0.08, 1.28, 5.1],
  [1.8, -13.4, -0.08, 1.18, 2.6],
  [10.5, -13.8, -0.08, 1.06, 1.5],
  [-7.8, -16.8, -0.12, 1.32, 3.9],
  // South & clearing framing pines (Panel 3)
  [-4.8, 17.6, -0.08, 1.18, 0.9],
  [-0.4, 22.4, -0.08, 1.16, 4.1],
  [6.2, 23.2, -0.08, 1.14, 1.9],
  [10.6, 15.8, -0.08, 1.04, 5.6],
];

const LODGE_OAK_SPECS: readonly [number, number, number, number][] = [
  [-3.2, 14.2, 0.96, 0.8],
  [-6.8, -11.2, 0.94, 2.9],
  [10.2, -10.8, 0.88, 4.2],
];

/** Read-only world coordinates of all 16 procedural pines & oaks framing the Fishing Club Lodge. */
export const FISHING_CLUB_LODGE_TREE_COORDS: ReadonlyArray<{ x: number; z: number; scale: number }> = [
  ...LODGE_PINE_SPECS.map(([tx, tz, , sc]) => ({
    x: FISHING_CLUB_LODGE_SPEC.centerX + tx,
    z: FISHING_CLUB_LODGE_SPEC.centerZ + tz,
    scale: sc,
  })),
  ...LODGE_OAK_SPECS.map(([tx, tz, sc]) => ({
    x: FISHING_CLUB_LODGE_SPEC.centerX + tx,
    z: FISHING_CLUB_LODGE_SPEC.centerZ + tz,
    scale: sc,
  })),
];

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
// 1. PROCEDURAL ARCHITECTURAL TEXTURES (HAND-PAINTED WOODLAND STYLE, ZERO 404s)
// ============================================================================

function configureRepeatingTexture(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Weathered staggered cedar roof shingles (Panels 1, 2, 3, 4) */
function createCedarShingleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(104729);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  const palette = ['#9c6e49', '#8d5f3c', '#a87a53', '#7f5333', '#966844', '#b0825b'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 7 + (r % 2);
    let x = (r % 2) * -(size / cols) * 0.5;
    while (x < size) {
      const w = (size / cols) * (0.82 + rand() * 0.36);
      const baseCol = palette[Math.floor(rand() * palette.length)];

      // Slight vertical shade gradient on each shake (brighter upper edge, shadow near butt)
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0.0, baseCol);
      grad.addColorStop(0.78, baseCol);
      grad.addColorStop(1.0, '#6a4328');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w + 1, rowH);

      // Subtle vertical woodgrain strokes
      ctx.fillStyle = 'rgba(48, 28, 14, 0.14)';
      for (let g = 0; g < 3; g++) {
        const gx = x + 4 + rand() * Math.max(4, w - 8);
        ctx.fillRect(gx, y + 2, 1.5, rowH - 5);
      }

      // Subtle sunlit upper bevel highlight
      ctx.fillStyle = 'rgba(255, 224, 182, 0.14)';
      ctx.fillRect(x + 2, y + 1, Math.max(2, w - 4), 2.5);

      // Vertical shingle split seam
      ctx.fillStyle = 'rgba(38, 22, 12, 0.72)';
      ctx.fillRect(x, y, 2.2, rowH);

      x += w;
    }

    // Crisp horizontal course drop-shadow & ink line
    ctx.fillStyle = 'rgba(34, 19, 10, 0.85)';
    ctx.fillRect(0, y + rowH - 3.5, size, 3.5);
    ctx.fillStyle = 'rgba(34, 19, 10, 0.25)';
    ctx.fillRect(0, y + rowH, size, 4);
  }

  return configureRepeatingTexture(new THREE.CanvasTexture(canvas));
}

/** Warm honey-cedar vertical board-and-batten timber siding (Panels 1, 2, 4) */
function createVerticalCedarSidingTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(22911);
  const planks = 8;
  const plankW = size / planks;
  const tones = ['#c8a074', '#be9466', '#cfa97c', '#b4895b', '#c49b6e'];

  for (let i = 0; i < planks; i++) {
    const x = i * plankW;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(x, 0, plankW, size);

    // Warm longitudinal woodgrain streaks
    for (let s = 0; s < 14; s++) {
      const sx = x + 4 + rand() * (plankW - 10);
      ctx.fillStyle =
        s % 2 === 0 ? 'rgba(98, 62, 34, 0.12)' : 'rgba(255, 232, 198, 0.13)';
      ctx.fillRect(sx, 0, 1.5 + rand() * 2.2, size);
    }

    // Raised batten strip edge highlight + crisp ink groove
    ctx.fillStyle = 'rgba(255, 235, 206, 0.22)';
    ctx.fillRect(x + 3, 0, 3, size);
    ctx.fillStyle = 'rgba(54, 33, 18, 0.72)';
    ctx.fillRect(x, 0, 3.2, size);
    ctx.fillStyle = 'rgba(68, 42, 23, 0.24)';
    ctx.fillRect(x + plankW - 6, 0, 6, size);
  }

  return configureRepeatingTexture(new THREE.CanvasTexture(canvas));
}

/** Structural cedar/oak beams, columns, trusses, and railings */
function createStructuralTimberTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(44107);
  ctx.fillStyle = '#996a41';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 65; i++) {
    const gy = rand() * h;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(54, 31, 15, 0.18)' : 'rgba(235, 194, 144, 0.12)';
    ctx.fillRect(0, gy, w, 1.5 + rand() * 3.0);
  }
  // Subtle wood knots
  for (let k = 0; k < 4; k++) {
    const kx = 40 + rand() * (w - 80);
    const ky = 28 + rand() * (h - 56);
    ctx.strokeStyle = 'rgba(58, 34, 16, 0.32)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 18, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Edge framing bevel darkening
  ctx.fillStyle = 'rgba(42, 24, 12, 0.35)';
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);

  return configureRepeatingTexture(new THREE.CanvasTexture(canvas));
}

/** Weathered warm wooden porch deck planks */
function createPorchDeckTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(77319);
  const boards = 8;
  const bh = size / boards;
  const palette = ['#b68557', '#a8784b', '#be8f61', '#9e6f44'];

  for (let b = 0; b < boards; b++) {
    const y = b * bh;
    ctx.fillStyle = palette[b % palette.length];
    ctx.fillRect(0, y, size, bh);

    for (let s = 0; s < 10; s++) {
      ctx.fillStyle =
        s % 2 === 0 ? 'rgba(65, 39, 20, 0.13)' : 'rgba(255, 228, 192, 0.12)';
      ctx.fillRect(0, y + 4 + rand() * (bh - 8), size, 1.6 + rand() * 2.0);
    }

    // Staggered butt joint
    const jointX = ((b * 173 + 90) % (size - 80)) + 40;
    ctx.fillStyle = 'rgba(42, 25, 13, 0.65)';
    ctx.fillRect(jointX, y, 2.5, bh);

    // Plank seam
    ctx.fillStyle = 'rgba(40, 24, 12, 0.78)';
    ctx.fillRect(0, y, size, 3.0);
  }

  return configureRepeatingTexture(new THREE.CanvasTexture(canvas));
}

/** Irregular fieldstone / river-stone masonry texture for foundation plinth & chimney stack (Panels 1 & 2) */
function createRiverStoneMasonryTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(99053);
  // Warm dark mortar bed
  ctx.fillStyle = '#4e4941';
  ctx.fillRect(0, 0, size, size);

  const stoneColors = [
    '#aca597',
    '#9a9488',
    '#b8ae9c',
    '#8b867b',
    '#a39d8f',
    '#847e74',
    '#c0b6a2',
    '#939081',
  ];

  // Organic packed courses of irregular rounded river-stones (tileable horizontally via wrap draws)
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const yMid = (r + 0.5) * rowH;
    const stonesInRow = 5 + (r % 2);
    const stepX = size / stonesInRow;
    const rowOffset = (r % 2) * stepX * 0.48;

    for (let c = 0; c < stonesInRow; c++) {
      const cx = (c * stepX + rowOffset + (rand() - 0.5) * 14 + size) % size;
      const cy = yMid + (rand() - 0.5) * 7;
      const rx = stepX * (0.43 + rand() * 0.11);
      const ry = rowH * (0.40 + rand() * 0.11);
      const rot = (rand() - 0.5) * 0.24;
      const baseCol = stoneColors[Math.floor(rand() * stoneColors.length)];

      // Draw wrapped across horizontal seam so tiling is seamless
      for (const wrapDx of [-size, 0, size]) {
        const dx = cx + wrapDx;
        if (dx + rx < -10 || dx - rx > size + 10) continue;

        ctx.save();
        ctx.translate(dx, cy);
        ctx.rotate(rot);

        // Build organic polygonal river-stone contour
        ctx.beginPath();
        const verts = 9;
        for (let v = 0; v < verts; v++) {
          const ang = (v / verts) * Math.PI * 2;
          const wobble = 0.88 + Math.sin(ang * 3 + c * 1.9 + r * 2.7) * 0.11;
          const px = Math.cos(ang) * rx * wobble;
          const py = Math.sin(ang) * ry * wobble;
          if (v === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        // Fill with top-lit stone gradient
        const grad = ctx.createLinearGradient(0, -ry, 0, ry);
        grad.addColorStop(0.0, '#d0c8b8');
        grad.addColorStop(0.28, baseCol);
        grad.addColorStop(1.0, '#6e6960');
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp stylized hand-inked mortar outline matching concept sheet
        ctx.strokeStyle = '#3b3730';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Subtle stone grain speckles
        ctx.fillStyle = 'rgba(255, 250, 240, 0.15)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.15, -ry * 0.22, rx * 0.38, ry * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }
  }

  return configureRepeatingTexture(new THREE.CanvasTexture(canvas));
}

/** Hand-carved "FOREST CLUB" cedar signboard texture (Panels 1 & 4 1:1) */
function createForestClubSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(61903);

  // Outer carved cedar bevel frame
  ctx.fillStyle = '#754b2c';
  ctx.fillRect(0, 0, w, h);

  // Recessed inner carved plank field
  const pad = 22;
  const innerGrad = ctx.createLinearGradient(0, pad, 0, h - pad);
  innerGrad.addColorStop(0.0, '#623d23');
  innerGrad.addColorStop(0.5, '#734a2b');
  innerGrad.addColorStop(1.0, '#5a361d');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // Horizontal woodgrain lines across the carved plank
  for (let i = 0; i < 48; i++) {
    const gy = pad + rand() * (h - pad * 2);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(38, 21, 10, 0.16)' : 'rgba(235, 195, 148, 0.08)';
    ctx.fillRect(pad, gy, w - pad * 2, 2 + rand() * 3);
  }

  // Hand-inked outer & inner recessed border grooves
  ctx.strokeStyle = '#331d0e';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.strokeStyle = '#c49663';
  ctx.lineWidth = 5;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  ctx.strokeStyle = '#3a2212';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad + 6, pad + 6, w - (pad + 6) * 2, h - (pad + 6) * 2);

  // Corner brass/iron bolt studs
  for (const bx of [pad + 26, w - pad - 26]) {
    for (const by of [pad + 26, h - pad - 26]) {
      ctx.fillStyle = '#3b2618';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a16d';
      ctx.beginPath();
      ctx.arc(bx - 1.5, by - 1.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hand-carved "FOREST CLUB" lettering (matching Panel 1 & Panel 4 typography)
  ctx.font = '800 102px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Carved dark wood recess shadow
  ctx.fillStyle = '#2d180a';
  ctx.fillText('FOREST CLUB', w / 2 + 4, h / 2 + 8);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#2d180a';
  ctx.strokeText('FOREST CLUB', w / 2, h / 2 + 3);

  // Warm cream-parchment carved letter face
  const textGrad = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.78);
  textGrad.addColorStop(0.0, '#fff7e4');
  textGrad.addColorStop(0.65, '#f2dfb8');
  textGrad.addColorStop(1.0, '#d8be8f');
  ctx.fillStyle = textGrad;
  ctx.fillText('FOREST CLUB', w / 2, h / 2 + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Cozy golden-amber window glow texture with subtle interior depth */
function createWarmWindowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.48,
    12,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  grad.addColorStop(0.0, '#fff4cf');
  grad.addColorStop(0.45, '#f6d28b');
  grad.addColorStop(0.85, '#c99752');
  grad.addColorStop(1.0, '#8f6736');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal glass reflection sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.lineTo(size * 0.42, 0);
  ctx.lineTo(size * 0.62, 0);
  ctx.lineTo(0, size * 0.58);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Soft warm radial glow sprite texture for lanterns & fire pit */
function createWarmGlowHaloTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 245, 200, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 190, 82, 0.45)');
  grad.addColorStop(1.0, 'rgba(255, 138, 32, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 2. GEOMETRY UV & MATERIAL-BUCKET STATIC BAKING HELPERS
// ============================================================================

/**
 * Rescales BoxGeometry UVs proportionally to face dimensions in meters so
 * shingles, vertical cedar siding, floorboards, and river stones never stretch.
 */
function createWorldUvBoxGeometry(
  w: number,
  h: number,
  d: number,
  tileU: number,
  tileV: number,
  rotateTop90 = false,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry face order: +X (d×h), -X (d×h), +Y (w×d), -Y (w×d), +Z (w×h), -Z (w×h)
  const faceDims: readonly [number, number][] = [
    [d, h],
    [d, h],
    rotateTop90 ? [d, w] : [w, d],
    rotateTop90 ? [d, w] : [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = faceDims[f];
    const su = fw / Math.max(0.05, tileU);
    const sv = fh / Math.max(0.05, tileV);
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      const u = uv.getX(idx);
      const v = uv.getY(idx);
      if ((f === 2 || f === 3) && rotateTop90) {
        uv.setXY(idx, v * su, u * sv);
      } else {
        uv.setXY(idx, u * su, v * sv);
      }
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Ensures non-indexed geometry has clean Float32 position, normal, and uv attributes for safe mergeGeometries */
function normalizeGeometryForBake(
  src: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  keepVertexColor: boolean,
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.applyMatrix4(matrix);
  const pos = g.getAttribute('position');
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (keepVertexColor && !g.getAttribute('color')) {
    const cols = new Float32Array(pos.count * 3);
    cols.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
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
  return g;
}

/**
 * Collapses all static meshes inside `stagingGroup` into ONE merged `THREE.Mesh`
 * per shared `THREE.Material` (drastically reducing draw calls from ~300+ down to ~10!).
 */
function bakeStagingGroupIntoTarget(
  stagingGroup: THREE.Group,
  targetGroup: THREE.Group,
  enableShadows: boolean,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): number {
  stagingGroup.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    {
      name: string;
      material: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      geos: THREE.BufferGeometry[];
    }
  >();

  stagingGroup.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh) return;
    if (Array.isArray(node.material) || !node.geometry) return;
    const mat = node.material;
    const key = mat.uuid;
    const keepColor = Boolean(
      (mat as THREE.Material & { vertexColors?: boolean }).vertexColors,
    );
    const bakedGeo = normalizeGeometryForBake(node.geometry, node.matrixWorld, keepColor);
    const existing = buckets.get(key);
    if (existing) {
      existing.geos.push(bakedGeo);
      existing.castShadow = existing.castShadow || node.castShadow;
      existing.receiveShadow = existing.receiveShadow || node.receiveShadow;
    } else {
      buckets.set(key, {
        name: `BakedWoodlandLodge_${mat.name || buckets.size}`,
        material: mat,
        castShadow: node.castShadow,
        receiveShadow: node.receiveShadow,
        geos: [bakedGeo],
      });
    }
  });

  let bakedCount = 0;
  for (const bucket of buckets.values()) {
    const merged =
      bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (bucket.geos.length > 1) {
      for (const g of bucket.geos) g.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    trackGeo(merged);

    const bakedMesh = new THREE.Mesh(merged, bucket.material);
    bakedMesh.name = bucket.name;
    bakedMesh.castShadow = enableShadows && bucket.castShadow;
    bakedMesh.receiveShadow = enableShadows && bucket.receiveShadow;
    bakedMesh.matrixAutoUpdate = false;
    bakedMesh.updateMatrix();
    targetGroup.add(bakedMesh);
    bakedCount++;
  }

  // Dispose temporary unbaked staging geometries
  const tempDisposed = new Set<THREE.BufferGeometry>();
  stagingGroup.traverse((node) => {
    if (node instanceof THREE.Mesh && node.geometry && !tempDisposed.has(node.geometry)) {
      tempDisposed.add(node.geometry);
      node.geometry.dispose();
    }
  });
  stagingGroup.clear();

  return bakedCount;
}

// ============================================================================
// 3. MAIN 1:1 WOODLAND LODGE BUILDER
// ============================================================================

export function buildFishingClubLodge3D(options?: {
  enableShadows?: boolean;
  lightDirectionUniform?: { value: THREE.Vector3 };
  lightColorUniform?: { value: THREE.Color };
}): FishingClubLodgeHandle {
  const enableShadows = options?.enableShadows ?? true;
  const group = new THREE.Group();
  group.name = 'HiddenForestFishingClubLodge';
  group.position.set(
    FISHING_CLUB_LODGE_SPEC.centerX,
    FISHING_CLUB_LODGE_SPEC.baseY,
    FISHING_CLUB_LODGE_SPEC.centerZ,
  );

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const lanternLights: THREE.Mesh[] = [];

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

  // --- Shared Procedural Textures ---
  const shingleTex = trackTex(createCedarShingleTexture());
  const sidingTex = trackTex(createVerticalCedarSidingTexture());
  const timberTex = trackTex(createStructuralTimberTexture());
  const deckTex = trackTex(createPorchDeckTexture());
  const stoneTex = trackTex(createRiverStoneMasonryTexture());
  const signTex = trackTex(createForestClubSignTexture());
  const warmWindowTex = trackTex(createWarmWindowTexture());
  const warmHaloTex = trackTex(createWarmGlowHaloTexture());

  // --- Shared PBR Materials (Distinct roughness/metalness contrast across stone/wood/iron/glass) ---
  const matShingle = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'CedarShingles',
      color: shingleTex ? 0xffffff : 0x956642,
      roughness: 0.88,
      metalness: 0.0,
      ...(shingleTex ? { map: shingleTex } : {}),
    }),
  );

  const matSiding = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'CedarSiding',
      color: sidingTex ? 0xffffff : 0xc49a6c,
      roughness: 0.82,
      metalness: 0.0,
      ...(sidingTex ? { map: sidingTex } : {}),
    }),
  );

  const matTimber = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'StructuralTimber',
      color: timberTex ? 0xffffff : 0x8f623b,
      roughness: 0.78,
      metalness: 0.0,
      ...(timberTex ? { map: timberTex } : {}),
    }),
  );

  const matDarkTimber = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'DarkWoodTrim',
      color: timberTex ? 0x7b5638 : 0x5c3a21,
      roughness: 0.84,
      metalness: 0.0,
      ...(timberTex ? { map: timberTex } : {}),
    }),
  );

  const matPorchDeck = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'PorchDeck',
      color: deckTex ? 0xffffff : 0xb38354,
      roughness: 0.76,
      metalness: 0.0,
      ...(deckTex ? { map: deckTex } : {}),
    }),
  );

  const matStone = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'RiverStoneMasonry',
      color: stoneTex ? 0xffffff : 0x9d9689,
      roughness: 0.94,
      metalness: 0.0,
      ...(stoneTex ? { map: stoneTex } : {}),
    }),
  );

  const matIron = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'WroughtIron',
      color: 0x3b3f44,
      roughness: 0.42,
      metalness: 0.68,
    }),
  );

  const matWarmWindow = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'WarmWindowGlass',
      color: warmWindowTex ? 0xffffff : 0xffe4a0,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.05,
      ...(warmWindowTex ? { map: warmWindowTex } : {}),
    }),
  );

  const matFoliageShrub = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'WoodlandShrubs',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const matSignFace = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'ForestClubSignFace',
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      ...(signTex ? { map: signTex } : {}),
    }),
  );

  // Staging containers baked into ~10 shared-material draw calls:
  // `archStage` is uniformly scaled by `LODGE_AVATAR_SCALE` (1.55×) so doors (~3.9m),
  // porch beams (~3.95m), railings (~1.33m), and roof (~12.1m) match Cerria's 3.31m outdoor avatar!
  const LODGE_AVATAR_SCALE = FISHING_CLUB_LODGE_SPEC.avatarScale;
  const staticStage = new THREE.Group();
  const archStage = new THREE.Group();
  archStage.scale.setScalar(LODGE_AVATAR_SCALE);
  staticStage.add(archStage);

  const addStagedMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    castShadow = true,
    receiveShadow = true,
    targetParent: THREE.Object3D = archStage,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, rotZ);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    targetParent.add(m);
    return m;
  };

  const addUvBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    tileU = 2.0,
    tileV = 2.0,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    rotateTop90 = false,
    castShadow = true,
  ): THREE.Mesh => {
    const geo = createWorldUvBoxGeometry(w, h, d, tileU, tileV, rotateTop90);
    return addStagedMesh(geo, mat, x, y, z, rotX, rotY, rotZ, castShadow, true);
  };

  // =========================================================================
  // A. RIVER-STONE FOUNDATION PLINTH & WRAP-AROUND TIMBER PORCH / TERRACE
  // =========================================================================
  // Main cabin stone plinth (x in [-4.22, +3.22], z in [-5.22, +5.22])
  addUvBox(7.44, 0.66, 10.44, -0.5, 0.33, 0, matStone, 2.1, 1.85);
  // Front porch stone apron (x in [+3.22, +5.94], z in [-5.28, +5.28])
  addUvBox(2.74, 0.54, 10.56, 4.58, 0.27, 0, matStone, 2.1, 1.85);
  // South wrap-around terrace stone apron (x in [-4.22, +5.94], z in [+5.22, +7.18])
  addUvBox(10.16, 0.54, 1.98, 0.86, 0.27, 6.21, matStone, 2.1, 1.85);

  // Timber sill & porch deck floorboards (top flush at y = 0.68m)
  addUvBox(2.96, 0.14, 10.76, 4.62, 0.61, 0, matPorchDeck, 1.8, 1.8, 0, 0, 0, true);
  addUvBox(10.36, 0.14, 2.12, 0.88, 0.61, 6.26, matPorchDeck, 1.8, 1.8, 0, 0, 0, false);
  // Crisp rim joist trim framing the deck perimeter
  addUvBox(0.14, 0.20, 10.82, 6.08, 0.56, 0, matDarkTimber, 2.0, 0.8);
  addUvBox(10.42, 0.20, 0.14, 0.88, 0.56, 7.30, matDarkTimber, 2.0, 0.8);
  addUvBox(2.98, 0.20, 0.14, 4.62, 0.56, -5.36, matDarkTimber, 2.0, 0.8);
  addUvBox(0.14, 0.20, 2.18, -4.28, 0.56, 6.26, matDarkTimber, 2.0, 0.8);

  // Wide Front Wooden Steps descending East (+X) from y = 0.68 to ground y = 0 (z in [-2.0, +2.0])
  for (let s = 0; s < 4; s++) {
    const stepTopY = 0.62 - s * 0.16;
    const stepX = 6.22 + s * 0.28;
    // Riser & support block
    addUvBox(0.28, stepTopY - 0.04, 3.86, stepX, (stepTopY - 0.04) * 0.5, 0, matDarkTimber, 1.8, 1.0);
    // Overhanging bullnose plank tread
    addUvBox(0.32, 0.06, 3.96, stepX + 0.02, stepTopY - 0.01, 0, matPorchDeck, 1.6, 1.6, 0, 0, 0, true);
  }
  // Stair stringer cheeks & low squared newel posts flanking front steps
  for (const sz of [-2.02, 2.02]) {
    addUvBox(1.18, 0.58, 0.16, 6.66, 0.29, sz, matTimber, 1.5, 1.0);
    addUvBox(0.22, 0.96, 0.22, 7.22, 0.48, sz, matTimber, 1.2, 1.2);
    addUvBox(0.28, 0.08, 0.28, 7.22, 0.98, sz, matDarkTimber, 1.0, 1.0);
    // Angled stair handrail descending from inner porch post to bottom newel
    addUvBox(1.48, 0.10, 0.12, 6.52, 1.24, sz, matTimber, 1.5, 0.5, 0, 0, -0.34);
  }

  // South Terrace Side Steps descending South (+Z) into the Forest Clearing (x in [+2.85, +4.85])
  for (let s = 0; s < 4; s++) {
    const stepTopY = 0.62 - s * 0.16;
    const stepZ = 7.42 + s * 0.27;
    addUvBox(1.96, stepTopY - 0.04, 0.27, 3.85, (stepTopY - 0.04) * 0.5, stepZ, matDarkTimber, 1.5, 1.0);
    addUvBox(2.04, 0.06, 0.31, 3.85, stepTopY - 0.01, stepZ + 0.02, matPorchDeck, 1.5, 1.5);
  }
  for (const sx of [2.80, 4.90]) {
    addUvBox(0.16, 0.54, 1.12, sx, 0.27, 7.82, matTimber, 1.4, 1.0);
    addUvBox(0.20, 0.90, 0.20, sx, 0.45, 8.34, matTimber, 1.2, 1.2);
    addUvBox(0.26, 0.07, 0.26, sx, 0.92, 8.34, matDarkTimber, 1.0, 1.0);
    addUvBox(0.11, 0.10, 1.22, sx, 1.20, 7.78, matTimber, 1.2, 0.5, 0.34, 0, 0);
  }

  // =========================================================================
  // B. MAIN CABIN WALLS (VERTICAL BOARD-AND-BATTEN) & TRIANGULAR SIDE GABLES
  // =========================================================================
  // Main box core: x in [-4.15, +3.15] (w = 7.30, cx = -0.50), z in [-5.15, +5.15] (d = 10.30), y = 0.68..3.98
  addUvBox(7.30, 3.30, 10.30, -0.50, 2.33, 0, matSiding, 1.65, 2.65);

  // Horizontal timber base skirt & eave frieze belt bands around the cabin walls
  addUvBox(7.42, 0.14, 10.42, -0.50, 0.72, 0, matDarkTimber, 2.2, 0.5);
  addUvBox(7.42, 0.18, 10.42, -0.50, 3.96, 0, matTimber, 2.2, 0.5);

  // Heavy structural corner timber posts at the 4 main cabin corners
  for (const cx of [-4.12, 3.12]) {
    for (const cz of [-5.12, 5.12]) {
      addUvBox(0.28, 3.36, 0.28, cx, 2.34, cz, matTimber, 1.2, 2.4);
    }
  }

  // Main Roof Side Gable Prism (Extruded along Z from -5.15 to +5.15, x from -4.15 to +3.15, peak at y = 7.65)
  {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-3.65, 0);
    gableShape.lineTo(3.65, 0);
    gableShape.lineTo(0, 3.67);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 10.30, bevelEnabled: false });
    // Rescale ExtrudeGeometry UVs into clean world-meter vertical siding coordinates
    const uvAttr = gableGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) / 1.65, uvAttr.getY(i) / 2.65);
    }
    uvAttr.needsUpdate = true;
    addStagedMesh(gableGeo, matSiding, -0.50, 3.98, -5.15);
  }

  // Decorative Timber Truss Framing on the South (+Z) Side Gable overlooking the Terrace (Panel 3!)
  addUvBox(7.36, 0.20, 0.16, -0.50, 4.04, 5.18, matTimber, 2.0, 0.5);
  addUvBox(0.20, 3.45, 0.16, -0.50, 5.78, 5.18, matTimber, 0.8, 2.0);
  addUvBox(0.18, 2.35, 0.14, 0.42, 4.88, 5.18, matTimber, 0.8, 1.6, 0, 0, -0.68);
  addUvBox(0.18, 2.35, 0.14, -1.42, 4.88, 5.18, matTimber, 0.8, 1.6, 0, 0, 0.68);
  addUvBox(3.45, 0.16, 0.14, -0.50, 5.72, 5.18, matTimber, 1.6, 0.5);

  // North (-Z) Side Gable belt & king-post accent flanking the chimney (Panel 2)
  addUvBox(7.36, 0.18, 0.14, -0.50, 4.02, -5.18, matTimber, 2.0, 0.5);

  // =========================================================================
  // C. STEEP CEDAR-SHINGLE MAIN ROOF, BROKEN-PITCH PORCH ROOF & EAVES
  // =========================================================================
  // Ridge along Z at (x = -0.50, y = 7.72), extending z in [-5.92, +5.92] (len = 11.84m)
  const mainRoofLenZ = 11.84;
  const mainPitchRad = Math.atan2(3.67, 3.65); // ~45.16°

  // East (+X) Main Roof Slope: from ridge (-0.50, 7.78) down to eave (+3.62, 3.64)
  {
    const slopeLen = Math.hypot(4.12, 4.14);
    const midX = (-0.50 + 3.62) * 0.5;
    const midY = (7.78 + 3.64) * 0.5;
    addUvBox(
      slopeLen,
      0.24,
      mainRoofLenZ,
      midX,
      midY,
      0,
      matShingle,
      2.1,
      2.1,
      0,
      0,
      -mainPitchRad,
      true,
    );
    // Underside dark timber soffit liner
    addUvBox(
      slopeLen - 0.12,
      0.08,
      mainRoofLenZ - 0.1,
      midX - 0.08,
      midY - 0.13,
      0,
      matDarkTimber,
      2.0,
      2.0,
      0,
      0,
      -mainPitchRad,
      false,
      false,
    );
  }

  // West (-X) Rear Main Roof Slope: from ridge (-0.50, 7.78) down to rear eave (-4.96, 3.30)
  {
    const slopeLen = Math.hypot(4.46, 4.48);
    const midX = (-0.50 - 4.96) * 0.5;
    const midY = (7.78 + 3.30) * 0.5;
    addUvBox(
      slopeLen,
      0.24,
      mainRoofLenZ,
      midX,
      midY,
      0,
      matShingle,
      2.1,
      2.1,
      0,
      0,
      mainPitchRad,
      true,
    );
    addUvBox(
      slopeLen - 0.12,
      0.08,
      mainRoofLenZ - 0.1,
      midX + 0.08,
      midY - 0.13,
      0,
      matDarkTimber,
      2.0,
      2.0,
      0,
      0,
      mainPitchRad,
      false,
      false,
    );
  }

  // Main Ridge Cap Beam & North/South Verge Bargeboards
  addUvBox(0.38, 0.28, mainRoofLenZ + 0.16, -0.50, 7.82, 0, matDarkTimber, 1.2, 2.0);
  for (const gz of [-5.88, 5.88]) {
    const bargeLenE = Math.hypot(4.18, 4.20);
    addUvBox(bargeLenE, 0.28, 0.14, 1.56, 5.72, gz, matDarkTimber, 2.0, 0.6, 0, 0, -mainPitchRad);
    const bargeLenW = Math.hypot(4.52, 4.54);
    addUvBox(bargeLenW, 0.28, 0.14, -2.73, 5.54, gz, matDarkTimber, 2.0, 0.6, 0, 0, mainPitchRad);
  }

  // Lower Front Porch Roof (Broken-pitch shed roof matching Panel 2 & Panel 1)
  // Descends from (x = +3.02, y = 4.38) out to front porch eave (x = +6.48, y = 3.38)
  // Raised slightly for generous ~3.95m headroom above the porch deck at 1.55× avatar scale!
  {
    const pDx = 6.48 - 3.02;
    const pDy = 4.38 - 3.38;
    const pLen = Math.hypot(pDx, pDy);
    const pAngle = Math.atan2(pDy, pDx);
    const pMidX = (3.02 + 6.48) * 0.5;
    const pMidY = (4.38 + 3.38) * 0.5;
    const porchRoofSpanZ = 11.78;
    addUvBox(
      pLen,
      0.20,
      porchRoofSpanZ,
      pMidX,
      pMidY,
      0,
      matShingle,
      2.1,
      2.1,
      0,
      0,
      -pAngle,
      true,
    );
    // Porch roof dark fascia & eaves galvanized gutter (visible in Panel 4!)
    addUvBox(0.12, 0.20, porchRoofSpanZ + 0.04, 6.46, 3.36, 0, matDarkTimber, 1.5, 2.0);
    addUvBox(0.11, 0.10, porchRoofSpanZ + 0.08, 6.56, 3.30, 0, matIron, 1.0, 1.0, 0, 0, 0, false, false);
    // Exposed timber rafter tails under the front porch eave
    for (let rz = -5.4; rz <= 5.41; rz += 0.9) {
      if (Math.abs(rz) < 2.2) continue;
      addUvBox(0.45, 0.12, 0.10, 6.18, 3.34, rz, matTimber, 1.0, 0.5, 0, 0, -pAngle, false, false);
    }
    // Rear eave galvanized gutter
    addUvBox(0.11, 0.10, mainRoofLenZ + 0.04, -5.04, 3.24, 0, matIron, 1.0, 1.0, 0, 0, 0, false, false);
  }

  // =========================================================================
  // D. CENTRAL PROJECTING CROSS-GABLE PORTICO, TIMBER TRUSS & "FOREST CLUB" SIGN
  // =========================================================================
  // Ridge runs along X from x = +0.76 to x = +6.54 at (z = 0, y = 6.40)
  // Descends on +-Z down to (z = +-2.82, y = 3.44) (slope ~46.4 deg)
  {
    const cgRun = 2.82;
    const cgRise = 6.40 - 3.44;
    const cgSlopeLen = Math.hypot(cgRun, cgRise);
    const cgAngle = Math.atan2(cgRise, cgRun);
    const cgDepthX = 5.80; // x in [+0.76, +6.56]
    const cgCenterX = (0.76 + 6.56) * 0.5;
    const cgMidY = (6.40 + 3.44) * 0.5;

    // Left (+Z) & Right (-Z) Cross-Gable Cedar-Shingle Roof Planes
    addUvBox(
      cgDepthX,
      0.22,
      cgSlopeLen,
      cgCenterX,
      cgMidY,
      cgRun * 0.5,
      matShingle,
      2.1,
      2.1,
      cgAngle,
      0,
      0,
    );
    addUvBox(
      cgDepthX,
      0.22,
      cgSlopeLen,
      cgCenterX,
      cgMidY,
      -cgRun * 0.5,
      matShingle,
      2.1,
      2.1,
      -cgAngle,
      0,
      0,
    );
    // Cross-Gable Ridge Cap Beam
    addUvBox(cgDepthX + 0.16, 0.26, 0.34, cgCenterX + 0.04, 6.44, 0, matDarkTimber, 1.8, 0.8);

    // Front Verge Fascia Bargeboards framing the dramatic entry triangle (x = +6.50)
    addUvBox(0.18, 0.28, cgSlopeLen + 0.12, 6.50, cgMidY - 0.02, cgRun * 0.5, matDarkTimber, 0.8, 2.0, cgAngle, 0, 0);
    addUvBox(0.18, 0.28, cgSlopeLen + 0.12, 6.50, cgMidY - 0.02, -cgRun * 0.5, matDarkTimber, 0.8, 2.0, -cgAngle, 0, 0);

    // Enclosed Cross-Gable Triangular Vertical-Board Tympanum (x = +5.92 to +6.10, z in [-2.36, +2.36])
    const tympShape = new THREE.Shape();
    tympShape.moveTo(-2.36, 0);
    tympShape.lineTo(2.36, 0);
    tympShape.lineTo(0, 2.48);
    tympShape.closePath();
    const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 0.18, bevelEnabled: false });
    tympGeo.rotateY(Math.PI / 2);
    const tUv = tympGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < tUv.count; i++) {
      tUv.setXY(i, tUv.getX(i) / 1.45, tUv.getY(i) / 2.2);
    }
    tUv.needsUpdate = true;
    addStagedMesh(tympGeo, matSiding, 5.92, 3.84, 0);

    // Underside horizontal ceiling soffit panel inside the cross-gable portico
    addUvBox(2.90, 0.12, 4.68, 4.62, 3.78, 0, matDarkTimber, 1.8, 1.8, 0, 0, 0, false, false);

    // Iconic Heavy Timber Truss Framing on Front Cross-Gable Face (Panels 1 & 4 1:1!)
    // Horizontal bottom tie beam
    addUvBox(0.24, 0.24, 4.86, 6.12, 3.86, 0, matTimber, 1.2, 2.4);
    // Central vertical king-post
    addUvBox(0.22, 2.38, 0.24, 6.14, 5.06, 0, matTimber, 0.8, 2.0);
    // Two bold diagonal queen-struts flaring outward from base center to rafters
    addUvBox(0.20, 1.72, 0.20, 6.14, 4.64, 0.72, matTimber, 0.8, 1.6, 0.62, 0, 0);
    addUvBox(0.20, 1.72, 0.20, 6.14, 4.64, -0.72, matTimber, 0.8, 1.6, -0.62, 0, 0);
    // Secondary upper angled struts (giving rich timber-frame detail matching Panel 4)
    addUvBox(0.18, 0.96, 0.18, 6.14, 4.42, 1.56, matTimber, 0.8, 1.2, -0.58, 0, 0);
    addUvBox(0.18, 0.96, 0.18, 6.14, 4.42, -1.56, matTimber, 0.8, 1.2, 0.58, 0, 0);
    // Inner gable verge collar rafters
    addUvBox(0.20, 0.20, 3.45, 6.14, 5.10, 1.20, matTimber, 0.8, 2.0, cgAngle, 0, 0);
    addUvBox(0.20, 0.20, 3.45, 6.14, 5.10, -1.20, matTimber, 0.8, 2.0, -cgAngle, 0, 0);
    // Projecting ridge purlin corbel block
    addUvBox(0.42, 0.24, 0.24, 6.26, 6.14, 0, matDarkTimber, 0.8, 0.8);

    // Hand-Carved "FOREST CLUB" Wooden Signboard mounted across front portico header (Panels 1 & 4!)
    // Thick carved cedar backing plank + molded top/bottom cap rails
    addUvBox(0.16, 0.76, 3.36, 6.24, 3.66, 0, matDarkTimber, 1.2, 1.8);
    addUvBox(0.22, 0.10, 3.48, 6.26, 4.06, 0, matTimber, 1.0, 2.0);
    addUvBox(0.22, 0.10, 3.48, 6.26, 3.26, 0, matTimber, 1.0, 2.0);
    // Signboard crisp textured face facing East (+X)
    const signPlane = new THREE.PlaneGeometry(3.26, 0.68);
    addStagedMesh(signPlane, matSignFace, 6.335, 3.66, 0, 0, Math.PI / 2, 0, false, true);
  }

  // =========================================================================
  // E. TWIN SYMMETRICAL FRONT GABLE DORMERS (PANELS 1 & 3 — 1:1!)
  // =========================================================================
  for (const dz of [-3.62, 3.62]) {
    // Dormer core box embedded seamlessly back into the main East roof slope
    addUvBox(2.05, 1.38, 1.46, 1.88, 4.86, dz, matSiding, 1.4, 2.2);
    // Dormer triangular front gable wall
    const dGable = new THREE.Shape();
    dGable.moveTo(-0.73, 0);
    dGable.lineTo(0.73, 0);
    dGable.lineTo(0, 0.78);
    dGable.closePath();
    const dGableGeo = new THREE.ExtrudeGeometry(dGable, { depth: 2.05, bevelEnabled: false });
    dGableGeo.rotateY(Math.PI / 2);
    const dUv = dGableGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < dUv.count; i++) {
      dUv.setXY(i, dUv.getX(i) / 1.4, dUv.getY(i) / 2.2);
    }
    dUv.needsUpdate = true;
    addStagedMesh(dGableGeo, matSiding, 0.86, 5.55, dz);

    // Dormer steep cedar-shingle mini gable roof
    const dSlopeAngle = Math.atan2(0.88, 0.96);
    const dSlopeLen = Math.hypot(0.96, 0.88) + 0.12;
    addUvBox(2.42, 0.14, dSlopeLen, 2.02, 5.92, dz + 0.48, matShingle, 1.6, 1.6, dSlopeAngle, 0, 0);
    addUvBox(2.42, 0.14, dSlopeLen, 2.02, 5.92, dz - 0.48, matShingle, 1.6, 1.6, -dSlopeAngle, 0, 0);
    addUvBox(2.48, 0.16, 0.20, 2.04, 6.38, dz, matDarkTimber, 1.4, 0.6);
    // Dormer verge fascia trim
    addUvBox(0.10, 0.16, dSlopeLen + 0.04, 3.22, 5.90, dz + 0.48, matDarkTimber, 0.6, 1.4, dSlopeAngle, 0, 0);
    addUvBox(0.10, 0.16, dSlopeLen + 0.04, 3.22, 5.90, dz - 0.48, matDarkTimber, 0.6, 1.4, -dSlopeAngle, 0, 0);

    // Dormer 4-pane timber-framed glowing window (facing +X)
    addUvBox(0.12, 0.94, 0.90, 2.92, 5.02, dz, matDarkTimber, 1.0, 1.0);
    addUvBox(0.18, 0.10, 1.02, 2.95, 4.54, dz, matTimber, 1.0, 0.6); // protruding sill
    addUvBox(0.08, 0.78, 0.74, 2.96, 5.02, dz, matWarmWindow, 1.0, 1.0, 0, 0, 0, false, false);
    // Cross mullions
    addUvBox(0.10, 0.80, 0.06, 2.99, 5.02, dz, matDarkTimber, 0.5, 1.0, 0, 0, 0, false, false);
    addUvBox(0.10, 0.06, 0.76, 2.99, 5.02, dz, matDarkTimber, 0.5, 1.0, 0, 0, 0, false, false);
  }

  // =========================================================================
  // F. PORCH COLUMNS, CURVED ARCH KNEE BRACES & VERTICAL BALUSTER RAILINGS
  // =========================================================================
  // Continuous front porch header beam resting atop the 4 heavy timber columns (raised to y = 3.36 for 3.95m scaled headroom!)
  addUvBox(0.26, 0.28, 10.64, 5.82, 3.36, 0, matTimber, 1.2, 2.4);
  // Side return beams connecting outer front posts back to the cabin wall
  addUvBox(2.74, 0.26, 0.24, 4.46, 3.36, -5.12, matTimber, 2.0, 0.6);
  addUvBox(2.74, 0.26, 0.24, 4.46, 3.36, 5.12, matTimber, 2.0, 0.6);

  // 4 Heavy Square Chamfered Front Porch Columns with plinth collars
  const frontPostZs = [-5.12, -2.08, 2.08, 5.12];
  for (const pz of frontPostZs) {
    addUvBox(0.26, 2.68, 0.26, 5.82, 2.02, pz, matTimber, 1.0, 2.2);
    addUvBox(0.34, 0.16, 0.34, 5.82, 0.76, pz, matDarkTimber, 1.0, 0.6);
    addUvBox(0.32, 0.12, 0.32, 5.82, 3.20, pz, matDarkTimber, 1.0, 0.5);
  }

  // Hand-Crafted Curved Arch Timber Knee Braces under Front Porch Header (Panel 4 signature detail!)
  const createCurvedKneeBraceGeo = (span: number, drop: number, thick: number): THREE.BufferGeometry => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(span, 0);
    sh.quadraticCurveTo(span * 0.22, -drop * 0.22, 0, -drop);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -thick * 0.5);
    return g;
  };
  // Pair curved braces along Z flanking all 4 front porch posts
  const braceSpecs: readonly [number, number][] = [
    [-5.00, 1],
    [-2.20, -1],
    [-1.96, 1],
    [1.96, -1],
    [2.20, 1],
    [5.00, -1],
  ];
  for (const [bz, dirZ] of braceSpecs) {
    const braceGeo = createCurvedKneeBraceGeo(0.76, 0.74, 0.16);
    braceGeo.rotateY(dirZ > 0 ? -Math.PI / 2 : Math.PI / 2);
    addStagedMesh(braceGeo, matTimber, 5.82, 3.24, bz);
  }
  // Return curved braces extending back along -X from outer columns
  for (const bz of [-5.12, 5.12]) {
    const braceGeo = createCurvedKneeBraceGeo(0.70, 0.68, 0.16);
    braceGeo.rotateY(Math.PI);
    addStagedMesh(braceGeo, matTimber, 5.70, 3.24, bz);
  }

  // Helper to build a crisp vertical-spindle wooden railing segment between two (x, z) points
  const addSpindleRailing = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) return;
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const yaw = -Math.atan2(dz, dx);

    // Top handrail (y = 1.54) & bottom shoe rail (y = 0.84)
    addUvBox(len, 0.10, 0.13, midX, 1.54, midZ, matTimber, 1.8, 0.5, 0, yaw, 0);
    addUvBox(len, 0.08, 0.10, midX, 0.84, midZ, matDarkTimber, 1.8, 0.4, 0, yaw, 0);

    // Vertical evenly spaced wooden balusters
    const count = Math.max(2, Math.floor(len / 0.24));
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const bx = x1 + dx * t;
      const bz = z1 + dz * t;
      addUvBox(0.055, 0.68, 0.055, bx, 1.19, bz, matTimber, 0.5, 1.0, 0, yaw, 0, false, false);
    }
  };

  // Front Porch Railings (left & right bays, keeping central entry stairs wide open)
  addSpindleRailing(5.82, -5.02, 5.82, -2.18);
  addSpindleRailing(5.82, 2.18, 5.82, 5.02);
  // North Porch Flank Railing
  addSpindleRailing(3.22, -5.12, 5.72, -5.12);

  // South Wrap-Around Clubhouse Terrace Corner Posts & Railings (Panel 3!)
  const terracePosts: readonly [number, number][] = [
    [5.82, 7.12],
    [4.90, 7.12],
    [2.80, 7.12],
    [0.20, 7.12],
    [-2.10, 7.12],
    [-4.12, 7.12],
  ];
  for (const [tx, tz] of terracePosts) {
    addUvBox(0.18, 1.04, 0.18, tx, 1.18, tz, matTimber, 0.8, 1.2);
    addUvBox(0.24, 0.07, 0.24, tx, 1.72, tz, matDarkTimber, 0.8, 0.8);
  }
  addSpindleRailing(5.82, 5.20, 5.82, 7.06); // East edge of South terrace
  addSpindleRailing(5.76, 7.12, 4.96, 7.12); // South railing east of terrace steps
  addSpindleRailing(2.74, 7.12, 0.26, 7.12); // South terrace mid railing
  addSpindleRailing(0.14, 7.12, -2.04, 7.12); // South terrace west-mid railing
  addSpindleRailing(-2.16, 7.12, -4.06, 7.12); // South terrace far-west railing
  addSpindleRailing(-4.12, 7.06, -4.12, 5.20); // West return edge of South terrace

  // =========================================================================
  // G. WELCOMING FRONT ENTRY DOOR WITH SIDELIGHTS & MULTI-PANE CASEMENT WINDOWS
  // =========================================================================
  // Front Entry Door Assembly (x = +3.18, z = 0 — 2.52m leaf × 1.55 = 3.91m clear door height for 3.31m avatar!)
  // Heavy outer timber door casing & lintel
  addUvBox(0.18, 2.70, 2.66, 3.18, 2.03, 0, matDarkTimber, 1.2, 2.0);
  addUvBox(0.24, 0.14, 2.84, 3.21, 3.40, 0, matTimber, 1.4, 0.6);
  // Central paneled oak/cedar door leaf
  addUvBox(0.14, 2.52, 1.24, 3.21, 1.95, 0, matTimber, 1.2, 2.2);
  // Lower recessed door panels
  addUvBox(0.06, 0.88, 0.44, 3.28, 1.28, -0.28, matDarkTimber, 0.8, 1.0, 0, 0, 0, false, false);
  addUvBox(0.06, 0.88, 0.44, 3.28, 1.28, 0.28, matDarkTimber, 0.8, 1.0, 0, 0, 0, false, false);
  // Upper glowing door glass window with central wooden muntin
  addUvBox(0.06, 0.84, 0.86, 3.28, 2.48, 0, matWarmWindow, 1.0, 1.0, 0, 0, 0, false, false);
  addUvBox(0.08, 0.86, 0.06, 3.30, 2.48, 0, matDarkTimber, 0.4, 0.8, 0, 0, 0, false, false);
  addUvBox(0.08, 0.06, 0.88, 3.30, 2.48, 0, matDarkTimber, 0.4, 0.8, 0, 0, 0, false, false);
  // Wrought-iron door handle & escutcheon plate
  addUvBox(0.07, 0.28, 0.08, 3.31, 1.82, 0.44, matIron, 0.5, 0.5, 0, 0, 0, false, false);
  // Multi-pane sidelights flanking both sides of the entry door
  for (const slz of [-0.94, 0.94]) {
    addUvBox(0.08, 2.34, 0.46, 3.24, 1.96, slz, matWarmWindow, 1.0, 1.4, 0, 0, 0, false, false);
    for (const my of [1.22, 1.72, 2.22, 2.72]) {
      addUvBox(0.10, 0.05, 0.48, 3.26, my, slz, matDarkTimber, 0.4, 0.4, 0, 0, 0, false, false);
    }
  }
  // Woven welcome doormat resting cleanly on the porch deck in front of door (Panel 4!)
  addUvBox(0.76, 0.03, 1.32, 3.74, 0.695, 0, matDarkTimber, 0.8, 0.8, 0, 0, 0, false, false);

  // Helper to place a crisp 6-pane wooden casement window with sill, lintel & glowing glass
  const addCasementWindow = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    facing: '+x' | '-x' | '+z' | '-z',
  ) => {
    const rotY =
      facing === '+x'
        ? 0
        : facing === '-x'
          ? Math.PI
          : facing === '+z'
            ? -Math.PI / 2
            : Math.PI / 2;
    const winGrp = new THREE.Group();
    winGrp.position.set(x, y, z);
    winGrp.rotation.y = rotY;
    archStage.add(winGrp);

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      px: number,
      py: number,
      pz: number,
      cast = false,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = cast;
      m.receiveShadow = true;
      winGrp.add(m);
    };

    // Outer frame, top lintel & protruding window sill
    addPart(createWorldUvBoxGeometry(0.14, height + 0.18, width + 0.18, 1.2, 1.2), matDarkTimber, 0.02, 0, 0, true);
    addPart(createWorldUvBoxGeometry(0.22, 0.11, width + 0.30, 1.2, 0.6), matTimber, 0.06, -height * 0.5 - 0.10, 0, true);
    addPart(createWorldUvBoxGeometry(0.18, 0.10, width + 0.24, 1.2, 0.6), matTimber, 0.04, height * 0.5 + 0.10, 0, false);
    // Warm glowing interior glass pane
    addPart(createWorldUvBoxGeometry(0.06, height - 0.04, width - 0.04, 1.0, 1.0), matWarmWindow, 0.07, 0, 0, false);
    // 6-pane wooden cross-mullions (1 vertical center + 2 horizontal bars)
    addPart(createWorldUvBoxGeometry(0.08, height, 0.06, 0.5, 1.0), matDarkTimber, 0.095, 0, 0, false);
    addPart(createWorldUvBoxGeometry(0.08, 0.055, width, 0.5, 1.0), matDarkTimber, 0.095, height * 0.18, 0, false);
    addPart(createWorldUvBoxGeometry(0.08, 0.055, width, 0.5, 1.0), matDarkTimber, 0.095, -height * 0.18, 0, false);
  };

  // Front Wall Casement Windows flanking the entry door (Panel 1)
  addCasementWindow(3.16, 2.24, -3.58, 1.28, 1.38, '+x');
  addCasementWindow(3.16, 2.24, 3.58, 1.28, 1.38, '+x');
  // North Chimney Wall Windows flanking the stone chimney stack (Panel 2 1:1!)
  addCasementWindow(1.62, 2.22, -5.16, 1.16, 1.32, '-z');
  addCasementWindow(-2.78, 2.22, -5.16, 1.04, 1.18, '-z');
  // South Terrace Wall Windows overlooking the wrap-around deck (Panel 3!)
  addCasementWindow(1.25, 2.24, 5.16, 1.32, 1.42, '+z');
  addCasementWindow(-1.85, 2.24, 5.16, 1.32, 1.42, '+z');
  // Rear West Wall Windows (finished 360-degree view for Free Camera)
  addCasementWindow(-4.16, 2.24, -2.55, 1.26, 1.34, '-x');
  addCasementWindow(-4.16, 2.24, 2.55, 1.26, 1.34, '-x');

  // =========================================================================
  // H. MASSIVE TAPERED FIELDSTONE CHIMNEY STACK & COVERED FIREWOOD STORAGE (-Z)
  //    (Panels 1 & 2 1:1!)
  // =========================================================================
  // Wide Hearth Base (x = -0.50, z = -5.65, y = 0..3.50)
  addUvBox(2.42, 3.50, 1.48, -0.50, 1.75, -5.68, matStone, 2.1, 2.0);
  // Subtle protruding hearth plinth ledge at base
  addUvBox(2.60, 0.55, 1.62, -0.50, 0.275, -5.72, matStone, 2.1, 1.8);

  // Tapered Angled Stone Shoulders narrowing smoothly from 2.42m to 1.46m (y = 3.50..4.75)
  {
    const taperShape = new THREE.Shape();
    taperShape.moveTo(-1.21, 0);
    taperShape.lineTo(1.21, 0);
    taperShape.lineTo(0.73, 1.25);
    taperShape.lineTo(-0.73, 1.25);
    taperShape.closePath();
    const taperGeo = new THREE.ExtrudeGeometry(taperShape, { depth: 1.34, bevelEnabled: false });
    const uvT = taperGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvT.count; i++) {
      uvT.setXY(i, uvT.getX(i) / 2.1, uvT.getY(i) / 2.0);
    }
    uvT.needsUpdate = true;
    addStagedMesh(taperGeo, matStone, -0.50, 3.50, -6.34);
  }
  // Stone shoulder coping ledges
  addUvBox(2.50, 0.14, 1.54, -0.50, 3.52, -5.68, matStone, 1.8, 0.6);

  // Tall Fieldstone Chimney Flue rising proudly above the main roof ridge (y = 4.75..8.58)
  addUvBox(1.46, 3.84, 1.24, -0.50, 6.67, -5.62, matStone, 2.0, 2.0);
  // Overhanging stepped stone chimney crown cap + twin clay/stone chimney pots (Panels 1 & 2!)
  addUvBox(1.74, 0.22, 1.48, -0.50, 8.66, -5.62, matStone, 1.6, 0.6);
  addUvBox(1.56, 0.12, 1.32, -0.50, 8.82, -5.62, matDarkTimber, 1.4, 0.5);
  for (const potDx of [-0.30, 0.30]) {
    addStagedMesh(
      new THREE.CylinderGeometry(0.18, 0.21, 0.38, 8),
      matStone,
      -0.50 + potDx,
      9.02,
      -5.62,
    );
    addStagedMesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.08, 8),
      matDarkTimber,
      -0.50 + potDx,
      9.22,
      -5.62,
    );
  }

  // Covered Firewood Storage Shelter right beside chimney on North Wall (Panel 2 1:1!)
  {
    const fwX = -2.80;
    const fwZ = -5.68;
    // Timber frame rack posts & cross-lattice bars
    for (const dx of [-0.82, 0.82]) {
      addUvBox(0.12, 1.42, 0.12, fwX + dx, 0.71, fwZ - 0.38, matDarkTimber, 0.8, 1.2);
      addUvBox(0.12, 1.58, 0.12, fwX + dx, 0.79, fwZ + 0.36, matDarkTimber, 0.8, 1.2);
      // Crossed side lattice X-braces
      addUvBox(0.06, 1.12, 0.08, fwX + dx, 0.68, fwZ, matTimber, 0.5, 1.0, 0.65, 0, 0, false, false);
      addUvBox(0.06, 1.12, 0.08, fwX + dx, 0.68, fwZ, matTimber, 0.5, 1.0, -0.65, 0, 0, false, false);
    }
    // Slanted little shingle shed roof over firewood rack
    addUvBox(1.88, 0.10, 1.06, fwX, 1.54, fwZ - 0.02, matShingle, 1.4, 1.2, -0.22, 0, 0);
    // Stacked split cedar firewood logs inside shelter (3 rows × 6 logs)
    const logGeoBase = new THREE.CylinderGeometry(0.105, 0.115, 0.76, 7);
    logGeoBase.rotateX(Math.PI / 2);
    for (let row = 0; row < 4; row++) {
      const count = 6 - (row % 2);
      for (let c = 0; c < count; c++) {
        const lx = fwX - 0.62 + (c + (row % 2) * 0.5) * 0.245;
        const ly = 0.22 + row * 0.21;
        const logMesh = new THREE.Mesh(
          logGeoBase.clone(),
          (row + c) % 2 === 0 ? matTimber : matDarkTimber,
        );
        logMesh.position.set(lx, ly, fwZ);
        logMesh.rotation.z = (c % 3 - 1) * 0.08;
        logMesh.castShadow = false;
        logMesh.receiveShadow = true;
        archStage.add(logMesh);
      }
    }
    logGeoBase.dispose();
  }

  // =========================================================================
  // I. PORCH & TERRACE FURNITURE: STACKED PORCH FIREWOOD, ADIRONDACK CHAIRS,
  //    LOG BENCH & WROUGHT-IRON HANGING LANTERN CAGES (PANELS 3 & 4!)
  // =========================================================================
  // Stacked Firewood Pile on the Front Porch right next to door (Panel 4 Close-Up!)
  {
    const pfX = 3.62;
    const pfZ = 1.98;
    const pLogGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.68, 7);
    pLogGeo.rotateZ(Math.PI / 2);
    for (let row = 0; row < 4; row++) {
      const cols = 5 - row;
      for (let c = 0; c < cols; c++) {
        const lz = pfZ - ((cols - 1) * 0.20) * 0.5 + c * 0.20;
        const ly = 0.77 + row * 0.175;
        const m = new THREE.Mesh(pLogGeo.clone(), (row + c) % 2 === 0 ? matTimber : matDarkTimber);
        m.position.set(pfX, ly, lz);
        m.castShadow = false;
        m.receiveShadow = true;
        archStage.add(m);
      }
    }
    pLogGeo.dispose();
  }

  // Helper to build a charming rustic cedar Adirondack chair (Panel 3 & Panel 4!)
  const addAdirondackChair = (cx: number, cy: number, cz: number, yaw: number) => {
    const ch = new THREE.Group();
    ch.position.set(cx, cy, cz);
    ch.rotation.y = yaw;
    archStage.add(ch);
    const p = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0, mat = matTimber) => {
      const m = new THREE.Mesh(createWorldUvBoxGeometry(w, h, d, 1.0, 1.0), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      ch.add(m);
    };
    // Slanted seat slats & front/rear legs
    p(0.64, 0.06, 0.56, 0, 0.38, 0.02, -0.14, 0);
    p(0.07, 0.44, 0.07, -0.28, 0.22, 0.24, 0, 0, matDarkTimber);
    p(0.07, 0.44, 0.07, 0.28, 0.22, 0.24, 0, 0, matDarkTimber);
    p(0.07, 0.34, 0.07, -0.28, 0.17, -0.24, 0, 0, matDarkTimber);
    p(0.07, 0.34, 0.07, 0.28, 0.17, -0.24, 0, 0, matDarkTimber);
    // Wide paddle armrests
    p(0.13, 0.05, 0.66, -0.32, 0.56, 0.02, 0, 0);
    p(0.13, 0.05, 0.66, 0.32, 0.56, 0.02, 0, 0);
    // Fan-slatted reclined backrest
    for (const bx of [-0.18, -0.06, 0.06, 0.18]) {
      p(0.10, 0.72, 0.05, bx, 0.72, -0.26, -0.26, 0);
    }
  };
  // Two Adirondack chairs on the South Clubhouse Terrace overlooking the clearing (Panel 3!)
  addAdirondackChair(1.45, 0.68, 6.22, 0.18);
  addAdirondackChair(-0.35, 0.68, 6.22, -0.15);
  // One cozy porch chair tucked on the front-right bay (Panel 4!)
  addAdirondackChair(4.55, 0.68, -3.72, Math.PI * 0.42);

  // Rustic Log Bench resting on Front-Left Porch Bay (Panel 4!)
  addStagedMesh(new THREE.CylinderGeometry(0.19, 0.20, 2.05, 9), matTimber, 4.78, 1.06, 3.65, Math.PI / 2, 0, 0);
  addUvBox(0.32, 0.26, 0.22, 4.78, 0.81, 2.95, matDarkTimber, 0.8, 0.8);
  addUvBox(0.32, 0.26, 0.22, 4.78, 0.81, 4.35, matDarkTimber, 0.8, 0.8);

  // Wrought-Iron Hanging Carriage Lantern Frames + Animated Warm Candle Cores
  const lanternHaloMat = trackMat(
    new THREE.SpriteMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      ...(warmHaloTex ? { map: warmHaloTex } : {}),
    }),
  );
  const matLanternCore = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'LanternCandleCore',
      color: 0xfff3c4,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    }),
  );

  const hangingLanternSpecs: readonly [number, number, number, boolean][] = [
    [5.35, 2.74, -2.08, true], // Front portico right hanging lantern (Panel 1 & 4)
    [5.35, 2.74, 2.08, true], // Front portico left hanging lantern (Panel 1 & 4)
    [3.42, 2.48, -1.56, false], // Wall sconce beside front door (Panel 4)
    [3.42, 2.48, 1.56, false], // Wall sconce beside front door (Panel 4)
    [4.45, 2.78, 5.18, true], // Side terrace hanging lantern (Panel 2)
  ];

  const lanternCoreGeo = trackGeo(
    new THREE.CylinderGeometry(
      0.10 * LODGE_AVATAR_SCALE,
      0.08 * LODGE_AVATAR_SCALE,
      0.24 * LODGE_AVATAR_SCALE,
      6,
    ),
  );
  for (const [lx, ly, lz, isHanging] of hangingLanternSpecs) {
    if (isHanging) {
      // Iron suspension chain reaching cleanly up to raised porch header
      addStagedMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), matIron, lx, ly + 0.38, lz, 0, 0, 0, false, false);
    } else {
      // Wrought-iron wall bracket arm
      addUvBox(0.26, 0.06, 0.06, lx - 0.13, ly + 0.12, lz, matIron, 0.5, 0.5, 0, 0, 0, false, false);
    }
    // Lantern roof hood & bottom finial cap (baked into static iron mesh inside archStage!)
    addStagedMesh(new THREE.ConeGeometry(0.20, 0.14, 6), matIron, lx, ly + 0.18, lz, 0, 0, 0, false, false);
    addStagedMesh(new THREE.CylinderGeometry(0.14, 0.06, 0.08, 6), matIron, lx, ly - 0.16, lz, 0, 0, 0, false, false);
    // 4 slim iron cage corner ribs
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
      addStagedMesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.28, 4),
        matIron,
        lx + Math.cos(ang) * 0.125,
        ly,
        lz + Math.sin(ang) * 0.125,
        0,
        0,
        0,
        false,
        false,
      );
    }

    // Dynamic glowing candle core + soft golden additive halo sprite (positioned in scaled world-offset space)
    const core = new THREE.Mesh(lanternCoreGeo, matLanternCore);
    core.position.set(lx * LODGE_AVATAR_SCALE, ly * LODGE_AVATAR_SCALE, lz * LODGE_AVATAR_SCALE);
    group.add(core);
    lanternLights.push(core);

    const halo = new THREE.Sprite(lanternHaloMat);
    halo.position.set(lx * LODGE_AVATAR_SCALE, ly * LODGE_AVATAR_SCALE, lz * LODGE_AVATAR_SCALE);
    const haloSize = (isHanging ? 1.85 : 1.35) * LODGE_AVATAR_SCALE;
    halo.scale.set(haloSize, haloSize, 1);
    group.add(halo);
  }

  const porchLight = new THREE.PointLight(0xffcb74, 22.0, 32, 1.35);
  porchLight.position.set(5.4 * LODGE_AVATAR_SCALE, 3.1 * LODGE_AVATAR_SCALE, 0);
  group.add(porchLight);

  // =========================================================================
  // J. FOREST CLEARING (WORLD-OFFSET METERS ON FLAT WEST_VILLA PLATEAU):
  //    STONE FIRE PIT, 3 LOG BENCHES, STACKED FIREWOOD, STEPPING STONES,
  //    MOSSY BOULDERS, SMOOTH WOODLAND SHRUBS & HIKING TRAIL SIGNPOST (PANEL 3)
  // =========================================================================
  const fireX = 4.8;
  const fireZ = 16.2;
  const cs = 1.45; // Avatar-matched scale for clearing props

  // 1. Stone Fire Pit Ring (14 irregular sculpted fieldstones + charred bed + crossed logs)
  const randClear = mulberry32(314159);
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const rad = (0.94 + (randClear() - 0.5) * 0.08) * cs;
    const stGeo = new THREE.DodecahedronGeometry((0.24 + randClear() * 0.07) * cs, 1);
    stGeo.scale(1.15, 0.68, 0.95);
    addStagedMesh(
      stGeo,
      matStone,
      fireX + Math.cos(ang) * rad,
      0.14 * cs,
      fireZ + Math.sin(ang) * rad,
      randClear() * 0.3,
      ang,
      randClear() * 0.3,
      true,
      true,
      staticStage,
    );
  }
  // Dark ash pit bed & crossed burning logs
  addStagedMesh(
    new THREE.CylinderGeometry(0.86 * cs, 0.92 * cs, 0.08 * cs, 12),
    matIron,
    fireX,
    0.04 * cs,
    fireZ,
    0,
    0,
    0,
    false,
    true,
    staticStage,
  );
  for (let l = 0; l < 4; l++) {
    const la = (l / 4) * Math.PI + 0.25;
    addStagedMesh(
      new THREE.CylinderGeometry(0.08 * cs, 0.095 * cs, 1.15 * cs, 7),
      matDarkTimber,
      fireX + Math.cos(la) * 0.08 * cs,
      (0.18 + (l % 2) * 0.05) * cs,
      fireZ + Math.sin(la) * 0.08 * cs,
      Math.PI / 2 - 0.22,
      la,
      0,
      true,
      true,
      staticStage,
    );
  }

  // Animated painterly GLSL shader campfire (turbulent flame shell, incandescent core,
  // glowing cracked ember bed, soft volumetric aura, and rising sparks)
  const fireFlameGroup = new THREE.Group();
  fireFlameGroup.name = 'WoodlandLodgeFirePitFlames';
  fireFlameGroup.position.set(fireX, 0.08 * cs, fireZ);
  const lodgeCampfireFx = createStylizedShaderCampfire({
    radius: 0.44 * cs,
    height: 1.18 * cs,
    sparkCount: 30,
    withEmberBed: true,
    emberBedRadius: 0.74 * cs,
    windStrength: 1.0,
    seed: 314159,
  });
  fireFlameGroup.add(lodgeCampfireFx.group);
  group.add(fireFlameGroup);

  const fireLight = new THREE.PointLight(0xff8c32, 16.0, 20, 1.5);
  fireLight.position.set(fireX, 1.05 * cs, fireZ);
  group.add(fireLight);

  // 2. Three Rustic Hewn Log Benches Encircling the Fire Pit (Panel 3 1:1!)
  const logBenchSpecs: readonly [number, number, number][] = [
    [fireX - 2.15 * cs, fireZ - 0.85 * cs, 0.35],
    [fireX + 0.15 * cs, fireZ + 2.30 * cs, 1.58],
    [fireX + 2.15 * cs, fireZ - 0.75 * cs, -0.42],
  ];
  for (const [bx, bz, yaw] of logBenchSpecs) {
    const bGrp = new THREE.Group();
    bGrp.position.set(bx, 0, bz);
    bGrp.rotation.y = yaw;
    staticStage.add(bGrp);
    const mainLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23 * cs, 0.25 * cs, 2.25 * cs, 9),
      matTimber,
    );
    mainLog.position.set(0, 0.36 * cs, 0);
    mainLog.rotation.x = Math.PI / 2;
    mainLog.castShadow = true;
    mainLog.receiveShadow = true;
    bGrp.add(mainLog);
    for (const cz of [-0.74 * cs, 0.74 * cs]) {
      const chock = new THREE.Mesh(
        createWorldUvBoxGeometry(0.42 * cs, 0.22 * cs, 0.24 * cs, 1.0, 1.0),
        matDarkTimber,
      );
      chock.position.set(0, 0.11 * cs, cz);
      chock.castShadow = true;
      chock.receiveShadow = true;
      bGrp.add(chock);
    }
  }

  // 3. Clearing Stacked Split Firewood Pile (Panel 3 right flank!)
  {
    const wpX = 0.2;
    const wpZ = 18.8;
    const wpGeo = new THREE.CylinderGeometry(0.11 * cs, 0.12 * cs, 0.92 * cs, 7);
    wpGeo.rotateZ(Math.PI / 2);
    for (let row = 0; row < 4; row++) {
      const cols = 6 - row;
      for (let c = 0; c < cols; c++) {
        const m = new THREE.Mesh(wpGeo.clone(), (row + c) % 2 === 0 ? matTimber : matDarkTimber);
        m.position.set(
          wpX,
          (0.12 + row * 0.19) * cs,
          wpZ - ((cols - 1) * 0.22 * cs) * 0.5 + c * 0.22 * cs,
        );
        m.castShadow = true;
        m.receiveShadow = true;
        staticStage.add(m);
      }
    }
    wpGeo.dispose();
  }

  // 4. Rustic Wooden Hiking Trail Signpost (Panel 3!)
  {
    const spX = 8.8;
    const spZ = 18.2;
    addStagedMesh(
      new THREE.CylinderGeometry(0.09 * cs, 0.11 * cs, 2.35 * cs, 8),
      matDarkTimber,
      spX,
      1.175 * cs,
      spZ,
      0,
      0,
      0,
      true,
      true,
      staticStage,
    );
    // Upper arrow sign pointing toward Lodge
    addStagedMesh(
      createWorldUvBoxGeometry(1.12 * cs, 0.24 * cs, 0.08 * cs, 1.4, 0.6),
      matTimber,
      spX - 0.18 * cs,
      1.98 * cs,
      spZ,
      0,
      0.45,
      0,
      true,
      true,
      staticStage,
    );
    // Lower arrow sign pointing toward Hidden Forest Trail
    addStagedMesh(
      createWorldUvBoxGeometry(1.06 * cs, 0.22 * cs, 0.08 * cs, 1.4, 0.6),
      matTimber,
      spX + 0.16 * cs,
      1.62 * cs,
      spZ,
      0,
      -0.52,
      0,
      true,
      true,
      staticStage,
    );
  }

  // 5. Flat River-Stone Stepping Stones (Strictly inside grassy clearing between South Terrace & Fire Pit —
  //    zero stones crossing onto asphalt road and zero stones overlapping shrubs or stairs!)
  const steppingStones: readonly [number, number, number][] = [
    // Clean curved stepping stone path from South terrace steps (+5.9, +13.1) into Fire Pit clearing
    [5.85, 13.75, 0.56],
    [5.30, 14.60, 0.54],
    [6.95, 13.65, 0.50],
    [8.05, 12.85, 0.48],
    [8.65, 11.45, 0.46],
  ];
  for (let i = 0; i < steppingStones.length; i++) {
    const [sx, sz, sr] = steppingStones[i];
    const st = new THREE.CylinderGeometry(sr * 0.92, sr, 0.085, 7);
    st.scale(1.14, 1.0, 0.88);
    addStagedMesh(st, matStone, sx, 0.036, sz, 0, i * 0.9, 0, false, true, staticStage);
  }

  // 6. Mossy Woodland Boulders (foundation boulders in archStage + clearing boulders in staticStage)
  const foundationBoulders: readonly [number, number, number, number][] = [
    [5.85, -5.85, 0.60, 0.4],
    [-4.85, 7.25, 0.82, 1.2],
    [-2.40, 8.35, 0.62, 2.1],
    [-4.65, -6.45, 0.74, 0.5],
  ];
  for (const [bx, bz, br, ry] of foundationBoulders) {
    const bGeo = new THREE.DodecahedronGeometry(br, 1);
    bGeo.scale(1.22, 0.66, 0.96);
    addStagedMesh(bGeo, matStone, bx, br * 0.36, bz, 0.08, ry, -0.06, true, true, archStage);
  }
  const clearingBoulders: readonly [number, number, number, number][] = [
    [-1.4, 20.2, 0.98, 0.8],
    [9.5, 16.4, 0.86, 1.7],
    [7.8, 20.4, 0.74, 2.8],
  ];
  for (const [bx, bz, br, ry] of clearingBoulders) {
    const bGeo = new THREE.DodecahedronGeometry(br, 1);
    bGeo.scale(1.22, 0.66, 0.96);
    addStagedMesh(bGeo, matStone, bx, br * 0.36, bz, 0.08, ry, -0.06, true, true, staticStage);
  }

  // Smooth Sculpted Vertex-Colored Woodland Shrubs (detail 2, baked into 1 draw call!)
  const shrubColLow = new THREE.Color(0x376930);
  const shrubColMid = new THREE.Color(0x528b3b);
  const shrubColTop = new THREE.Color(0x7ab04c);
  const cTmp = new THREE.Color();

  const addWoodlandShrub = (
    sx: number,
    sz: number,
    sr: number,
    seedIdx: number,
    parent: THREE.Object3D,
  ) => {
    for (let puff = 0; puff < 4; puff++) {
      const ang = puff * 1.95 + seedIdx * 0.7;
      const pr = sr * (puff === 0 ? 0.84 : puff === 1 ? 0.66 : 0.54);
      const px = sx + (puff === 0 ? 0 : Math.cos(ang) * sr * 0.54);
      const pz = sz + (puff === 0 ? 0 : Math.sin(ang) * sr * 0.54);
      const py = pr * 0.58;

      const bushGeo = new THREE.IcosahedronGeometry(pr, 2);
      const pos = bushGeo.attributes.position as THREE.BufferAttribute;
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const n = 1.0 + Math.sin(vx * 5.2 + seedIdx) * Math.cos(vz * 4.8 - puff) * 0.12;
        vx *= n * 1.1;
        vz *= n * 1.1;
        vy *= vy < 0 ? 0.52 : 0.84 * n;
        pos.setXYZ(i, vx, vy, vz);
        const hT = THREE.MathUtils.clamp((vy / pr + 0.5) / 1.32, 0, 1);
        cTmp.copy(shrubColLow).lerp(hT > 0.55 ? shrubColTop : shrubColMid, hT);
        cols[i * 3] = cTmp.r;
        cols[i * 3 + 1] = cTmp.g;
        cols[i * 3 + 2] = cTmp.b;
      }
      bushGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      bushGeo.computeVertexNormals();
      addStagedMesh(bushGeo, matFoliageShrub, px, py, pz, 0, ang, 0, true, true, parent);
    }
  };

  const foundationShrubs: readonly [number, number, number][] = [
    [6.02, -4.45, 0.50],
    [6.02, -2.85, 0.46],
    [6.02, 2.85, 0.46],
    [6.02, 4.55, 0.50],
    [5.45, 7.65, 0.54],
    [1.45, 7.65, 0.62],
    [-1.45, 7.65, 0.68],
    [-3.85, 7.65, 0.60],
    [2.45, -5.65, 0.60],
    [-4.35, -5.85, 0.66],
    [-4.75, 1.85, 0.70],
    [-4.75, -2.15, 0.68],
  ];
  foundationShrubs.forEach(([sx, sz, sr], idx) => addWoodlandShrub(sx, sz, sr, idx, archStage));

  const clearingShrubs: readonly [number, number, number][] = [
    [-1.2, 17.8, 0.96],
    [9.6, 18.8, 0.90],
    [3.2, 21.4, 0.94],
  ];
  clearingShrubs.forEach(([sx, sz, sr], idx) =>
    addWoodlandShrub(sx, sz, sr, idx + 20, staticStage),
  );

  // =========================================================================
  // K. BAKE ALL ~320+ STATIC MESHES INTO ~10 MATERIAL-GROUPED DRAW CALLS!
  // =========================================================================
  const bakedStaticMeshCount = bakeStagingGroupIntoTarget(
    staticStage,
    group,
    enableShadows,
    trackGeo,
  );

  // =========================================================================
  // L. PRESERVED & EXPANDED PROCEDURAL ALPINE PINES + FRAMING WOODLAND OAKS
  //    (All InstancedMesh: ONLY 4 draw calls total for 16 full organic trees!)
  // =========================================================================
  const treeLighting =
    options?.lightDirectionUniform || options?.lightColorUniform
      ? {
          lightDirection: options.lightDirectionUniform,
          lightColor: options.lightColorUniform,
        }
      : undefined;
  const pineProto = createProceduralTreePrototype('alpine_pine', 84217, treeLighting);
  const oakProto = createProceduralTreePrototype('forest_oak', 91307, treeLighting);

  // Positioned cleanly outside the 1.55× avatar-scaled lodge, chimney, terrace, & fire pit clearing
  // while keeping all plateau trees grounded and highway-clear!
  const pineSpecs = LODGE_PINE_SPECS;

  const lodgePineBarkInst = new THREE.InstancedMesh(
    pineProto.barkGeometry,
    pineProto.barkMaterial,
    pineSpecs.length,
  );
  const lodgePineLeafInst = new THREE.InstancedMesh(
    pineProto.leafGeometry,
    pineProto.leafMaterial,
    pineSpecs.length,
  );
  lodgePineBarkInst.name = 'WoodlandLodgeAlpinePinesBark';
  lodgePineLeafInst.name = 'WoodlandLodgeAlpinePinesLeaf';
  lodgePineBarkInst.castShadow = enableShadows;
  lodgePineBarkInst.receiveShadow = enableShadows;
  lodgePineLeafInst.castShadow = enableShadows;
  lodgePineLeafInst.receiveShadow = enableShadows;
  lodgePineLeafInst.customDepthMaterial = pineProto.leafDepthMaterial;

  const dummy = new THREE.Object3D();
  pineSpecs.forEach(([tx, tz, ty, sc, ry], idx) => {
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    lodgePineBarkInst.setMatrixAt(idx, dummy.matrix);
    lodgePineLeafInst.setMatrixAt(idx, dummy.matrix);
  });
  lodgePineBarkInst.instanceMatrix.needsUpdate = true;
  lodgePineLeafInst.instanceMatrix.needsUpdate = true;
  lodgePineBarkInst.computeBoundingSphere();
  lodgePineLeafInst.computeBoundingSphere();
  group.add(lodgePineBarkInst, lodgePineLeafInst);

  // 3 Framing Broadleaf Forest Oaks (matching the leafy deciduous trees on the left of Panel 1 & behind chimney in Panel 2)
  const oakSpecs = LODGE_OAK_SPECS;
  const lodgeOakBarkInst = new THREE.InstancedMesh(
    oakProto.barkGeometry,
    oakProto.barkMaterial,
    oakSpecs.length,
  );
  const lodgeOakLeafInst = new THREE.InstancedMesh(
    oakProto.leafGeometry,
    oakProto.leafMaterial,
    oakSpecs.length,
  );
  lodgeOakBarkInst.name = 'WoodlandLodgeOaksBark';
  lodgeOakLeafInst.name = 'WoodlandLodgeOaksLeaf';
  lodgeOakBarkInst.castShadow = enableShadows;
  lodgeOakBarkInst.receiveShadow = enableShadows;
  lodgeOakLeafInst.castShadow = enableShadows;
  lodgeOakLeafInst.receiveShadow = enableShadows;
  lodgeOakLeafInst.customDepthMaterial = oakProto.leafDepthMaterial;

  oakSpecs.forEach(([tx, tz, sc, ry], idx) => {
    dummy.position.set(tx, -0.08, tz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    lodgeOakBarkInst.setMatrixAt(idx, dummy.matrix);
    lodgeOakLeafInst.setMatrixAt(idx, dummy.matrix);
  });
  lodgeOakBarkInst.instanceMatrix.needsUpdate = true;
  lodgeOakLeafInst.instanceMatrix.needsUpdate = true;
  lodgeOakBarkInst.computeBoundingSphere();
  lodgeOakLeafInst.computeBoundingSphere();
  group.add(lodgeOakBarkInst, lodgeOakLeafInst);

  return {
    group,
    lanternLights,
    bakedStaticMeshCount,
    updateVisuals: (timeSec: number, nightFactor = 0) => {
      pineProto.windUniform.value = timeSec;
      pineProto.nightLiftUniform.value = nightFactor;
      pineProto.barkMaterial.emissiveIntensity = 0.14 * nightFactor;

      oakProto.windUniform.value = timeSec;
      oakProto.nightLiftUniform.value = nightFactor;
      oakProto.barkMaterial.emissiveIntensity = 0.14 * nightFactor;

      // Cozy window & lantern glow scaling smoothly between daytime warmth & nighttime sanctuary radiance
      const flicker = 0.92 + Math.sin(timeSec * 8.4) * 0.05 + Math.cos(timeSec * 13.7) * 0.03;
      matWarmWindow.emissiveIntensity = 0.45 + nightFactor * 1.25;
      matLanternCore.emissiveIntensity = (1.15 + nightFactor * 1.45) * flicker;
      lanternHaloMat.opacity = (0.28 + nightFactor * 0.56) * flicker;
      porchLight.intensity = (6.0 + nightFactor * 18.0) * flicker;

      // Animated painterly GLSL shader fire pit flames & rising sparks
      const firePulse = lodgeCampfireFx.update(timeSec, nightFactor);
      fireLight.intensity = (8.5 + nightFactor * 16.0) * firePulse;
    },
    dispose: () => {
      pineProto.dispose();
      oakProto.dispose();
      lodgeCampfireFx.dispose();
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
