/**
 * ============================================================================
 * CERRIA PROCEDURAL ORGANIC TREE & PAINTERLY MULTI-PETAL FOLIAGE ENGINE
 * ============================================================================
 * Generates lush, lightweight painterly trees & 3D forest undergrowth with:
 *  - Recursive tapered tubular bark skeleton with buttress root flares,
 *    gnarliness, phototropism/droop force, twist, continuous UVs, and warm
 *    painterly bark shading matching Cerria's surrounding city/hillside trees
 *  - Lightweight spherical clouds of camera-facing multi-petal leaf cluster
 *    cards (26–30 crisp tiny pointed petals per 2-triangle card) shaded by
 *    smooth outward spherical canopy normals + Cerria's exact painterly
 *    two-tone sunlit ramp, gentle wind flutter/gust sway, dappled cast shadows,
 *    and luminous moonlight night adaptation (>10x lighter while showing
 *    thousands of crisp individual leaf petals!)
 *  - True 3D sculpted curved V-fold botanical blades for ground undergrowth
 *    (broadleaf woodland ferns & curved shoreline reed clumps)
 *  - 100% headless-Node safe (`typeof document !== 'undefined'` guarded)
 */

import * as THREE from 'three';

export type ProceduralTreeSpecies =
  | 'alpine_pine'
  | 'tall_spruce'
  | 'forest_oak'
  | 'riverside_birch';

export type SculptedLeafSilhouette =
  | 'broadleaf'
  | 'monstera'
  | 'oak_lobed'
  | 'birch_ovate'
  | 'pine_bough'
  | 'reed_blade';

export interface ProceduralTreePrototype {
  species: ProceduralTreeSpecies;
  barkGeometry: THREE.BufferGeometry;
  leafGeometry: THREE.BufferGeometry;
  barkMaterial: THREE.MeshStandardMaterial;
  leafMaterial: THREE.ShaderMaterial;
  leafDepthMaterial: THREE.ShaderMaterial;
  windUniform: { value: number };
  nightLiftUniform: { value: number };
  stats: {
    barkTriangles: number;
    leafCards: number;
    leafTriangles: number;
    maxHeight: number;
  };
  dispose: () => void;
}

export interface BotanicalUndergrowthPrototype {
  stemGeometry: THREE.BufferGeometry | null;
  leafGeometry: THREE.BufferGeometry;
  stemMaterial: THREE.MeshStandardMaterial | null;
  leafMaterial: THREE.MeshStandardMaterial;
  windUniform: { value: number };
  nightLiftUniform: { value: number };
  leafCount: number;
  dispose: () => void;
}

export type LeafClusterMaskStyle =
  | 'pine_tufts'
  | 'spruce_boughs'
  | 'oak_foliage'
  | 'birch_leaves';

interface BranchPreset {
  maxLevel: number;
  barkStyle: 'conifer' | 'oak' | 'birch';
  leafMaskStyle: LeafClusterMaskStyle;
  /** Angular rotation spread in radians for cluster cards (tighter for drooping spruce boughs). */
  cardSpinSpread: number;
  trunkLength: number;
  trunkRadius: number;
  rootFlare: number;
  taper: readonly number[];
  sections: readonly number[];
  radialSegments: readonly number[];
  gnarliness: readonly number[];
  twist: readonly number[];
  childCount: readonly number[];
  childStart: readonly number[];
  childEnd: readonly number[];
  childLengthScale: readonly number[];
  childRadiusScale: readonly number[];
  childAngleDeg: readonly number[];
  growthForce: readonly [number, number, number][];
  whorledConifer: boolean;
  /** Diameter of each multi-petal leaf cluster card. */
  leafCardSize: number;
  /** Radius of spherical cloud puff around each twig/bough anchor. */
  clusterRadius: number;
  /** Vertical flattening factor for branch foliage clouds. */
  clusterYFlatten: number;
  /** Number of billowing multi-petal cards per anchor. */
  clusterPlanes: number;
  /** Number of foliage anchors distributed along each terminal branch. */
  leafDensity: number;
  /** Dominant rich mid-shade foliage color (anchors 70% of the crown). */
  leafShadeColor: number;
  /** Restrained natural sunlit tip accent (never washed-out glare). */
  leafSunColor: number;
  /** Deep inner-crown shadow fill multiplier. */
  leafShadowTint: readonly [number, number, number];
  /** Distinct per-species moonlit night tones so species remain distinguishable at night. */
  leafNightShadeColor: number;
  leafNightGlowColor: number;
  barkBaseColor: number;
  barkHighlightColor: number;
}

const SPECIES_PRESETS: Record<ProceduralTreeSpecies, BranchPreset> = {
  alpine_pine: {
    maxLevel: 2,
    barkStyle: 'conifer',
    leafMaskStyle: 'pine_tufts',
    cardSpinSpread: 6.2831853,
    trunkLength: 7.4,
    trunkRadius: 0.30,
    rootFlare: 1.50,
    taper: [0.84, 0.78, 0.72],
    sections: [11, 5, 3],
    radialSegments: [8, 5, 4],
    gnarliness: [0.05, 0.11, 0.14],
    twist: [0.15, 0.11, 0.08],
    childCount: [18, 2, 0],
    childStart: [0.24, 0.28, 0.0],
    childEnd: [0.96, 0.94, 0.0],
    childLengthScale: [0.35, 0.44, 0.0],
    childRadiusScale: [0.38, 0.48, 0.0],
    childAngleDeg: [74, 48, 40],
    growthForce: [
      [0, 0.14, 0],
      [0, -0.05, 0],
      [0, 0.12, 0],
    ],
    whorledConifer: true,
    leafCardSize: 1.14,
    clusterRadius: 0.62,
    clusterYFlatten: 0.48,
    clusterPlanes: 3,
    leafDensity: 2,
    // Sunlit Alpine Evergreen Pine harmonized with Cerria's vibrant city tree canopies (#2e7c32 -> #6ca038)
    leafShadeColor: 0x2c7834,
    leafSunColor: 0x62a43c,
    leafShadowTint: [0.58, 0.66, 0.56],
    leafNightShadeColor: 0x16422a,
    leafNightGlowColor: 0x2d6b44,
    barkBaseColor: 0xb88d68,
    barkHighlightColor: 0xd9b38d,
  },
  tall_spruce: {
    maxLevel: 2,
    barkStyle: 'conifer',
    leafMaskStyle: 'spruce_boughs',
    cardSpinSpread: 1.15,
    trunkLength: 8.6,
    trunkRadius: 0.28,
    rootFlare: 1.46,
    taper: [0.88, 0.80, 0.72],
    sections: [12, 5, 3],
    radialSegments: [8, 5, 4],
    gnarliness: [0.04, 0.10, 0.13],
    twist: [0.12, 0.10, 0.08],
    childCount: [20, 2, 0],
    childStart: [0.22, 0.24, 0.0],
    childEnd: [0.97, 0.94, 0.0],
    childLengthScale: [0.30, 0.42, 0.0],
    childRadiusScale: [0.35, 0.46, 0.0],
    childAngleDeg: [80, 46, 38],
    growthForce: [
      [0, 0.18, 0],
      [0, -0.09, 0],
      [0, 0.09, 0],
    ],
    whorledConifer: true,
    leafCardSize: 1.08,
    clusterRadius: 0.56,
    clusterYFlatten: 0.54,
    clusterPlanes: 3,
    leafDensity: 2,
    // Cool Deep Nordic Blue-Spruce / Mountain Fir
    leafShadeColor: 0x164945,
    leafSunColor: 0x31766a,
    leafShadowTint: [0.52, 0.62, 0.62],
    leafNightShadeColor: 0x0e3032,
    leafNightGlowColor: 0x215452,
    barkBaseColor: 0xa68064,
    barkHighlightColor: 0xc9a487,
  },
  forest_oak: {
    maxLevel: 3,
    barkStyle: 'oak',
    leafMaskStyle: 'oak_foliage',
    cardSpinSpread: 6.2831853,
    trunkLength: 4.5,
    trunkRadius: 0.38,
    rootFlare: 1.60,
    taper: [0.68, 0.72, 0.72, 0.65],
    sections: [8, 6, 4, 3],
    radialSegments: [9, 6, 5, 4],
    gnarliness: [0.10, 0.18, 0.22, 0.24],
    twist: [0.22, 0.18, 0.14, 0.10],
    childCount: [6, 4, 3, 0],
    childStart: [0.46, 0.30, 0.35, 0.0],
    childEnd: [0.98, 0.96, 0.96, 0.0],
    childLengthScale: [0.76, 0.66, 0.56, 0.0],
    childRadiusScale: [0.56, 0.58, 0.54, 0.0],
    childAngleDeg: [46, 44, 42, 38],
    growthForce: [
      [0, 0.08, 0],
      [0, 0.12, 0],
      [0, 0.16, 0],
      [0, 0.18, 0],
    ],
    whorledConifer: false,
    leafCardSize: 1.28,
    clusterRadius: 0.76,
    clusterYFlatten: 0.90,
    clusterPlanes: 3,
    leafDensity: 2,
    // Vibrant Sunlit Woodland Oak harmonized with Cerria's city broadleaf canopies
    leafShadeColor: 0x328234,
    leafSunColor: 0x72ad3e,
    leafShadowTint: [0.58, 0.66, 0.54],
    leafNightShadeColor: 0x1c4824,
    leafNightGlowColor: 0x3b7438,
    barkBaseColor: 0xb28f70,
    barkHighlightColor: 0xd4b292,
  },
  riverside_birch: {
    maxLevel: 3,
    barkStyle: 'birch',
    leafMaskStyle: 'birch_leaves',
    cardSpinSpread: 6.2831853,
    trunkLength: 5.6,
    trunkRadius: 0.22,
    rootFlare: 1.38,
    taper: [0.74, 0.72, 0.70, 0.65],
    sections: [9, 5, 4, 3],
    radialSegments: [8, 5, 4, 4],
    gnarliness: [0.09, 0.16, 0.20, 0.22],
    twist: [0.14, 0.12, 0.10, 0.08],
    childCount: [7, 4, 2, 0],
    childStart: [0.38, 0.28, 0.36, 0.0],
    childEnd: [0.97, 0.96, 0.95, 0.0],
    childLengthScale: [0.54, 0.62, 0.54, 0.0],
    childRadiusScale: [0.48, 0.52, 0.50, 0.0],
    childAngleDeg: [40, 42, 40, 36],
    growthForce: [
      [0, 0.14, 0],
      [0, 0.16, 0],
      [0, 0.06, 0],
      [0, -0.05, 0],
    ],
    whorledConifer: false,
    leafCardSize: 1.02,
    clusterRadius: 0.64,
    clusterYFlatten: 0.84,
    clusterPlanes: 3,
    leafDensity: 2,
    // Airy Golden-Sage Lakeside Silver Birch
    leafShadeColor: 0x4c822c,
    leafSunColor: 0x99ae3b,
    leafShadowTint: [0.60, 0.66, 0.46],
    leafNightShadeColor: 0x264823,
    leafNightGlowColor: 0x527334,
    barkBaseColor: 0xeeebe3,
    barkHighlightColor: 0xffffff,
  },
};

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
// PROCEDURAL CANVAS2D WARM PAINTERLY BARK TEXTURES
// ============================================================================

function createBarkCanvasTexture(
  style: 'conifer' | 'oak' | 'birch',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(style === 'birch' ? 91121 : style === 'oak' ? 54123 : 33217);

  if (style === 'birch') {
    ctx.fillStyle = '#ece9e0';
    ctx.fillRect(0, 0, w, h);

    for (let x = 0; x < w; x += 6) {
      const shade = 224 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 7})`;
      ctx.fillRect(x, 0, 6, h);
    }

    for (let i = 0; i < 165; i++) {
      const lx = rand() * w;
      const ly = rand() * h;
      const lw = 14 + rand() * 48;
      const lh = 2 + rand() * 4.2;
      ctx.fillStyle = rand() < 0.7 ? 'rgba(72, 64, 58, 0.56)' : 'rgba(116, 94, 74, 0.45)';
      ctx.fillRect(lx, ly, lw, lh);
      if (lx + lw > w) ctx.fillRect(lx - w, ly, lw, lh);
    }

    for (let i = 0; i < 12; i++) {
      const kx = rand() * w;
      const ky = rand() * h;
      const kw = 14 + rand() * 22;
      const kh = 9 + rand() * 16;
      ctx.fillStyle = 'rgba(66, 58, 52, 0.52)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, kw * 0.5, kh * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = style === 'oak' ? '#8f6c4f' : '#946b4b';
    ctx.fillRect(0, 0, w, h);

    const plateCount = style === 'oak' ? 220 : 250;
    for (let i = 0; i < plateCount; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pw = style === 'oak' ? 8 + rand() * 18 : 6 + rand() * 14;
      const ph = 40 + rand() * 105;
      const tone = rand();
      if (tone < 0.30) {
        ctx.fillStyle = style === 'oak' ? 'rgba(92, 66, 46, 0.54)' : 'rgba(102, 68, 44, 0.52)';
      } else if (tone < 0.74) {
        ctx.fillStyle = style === 'oak' ? 'rgba(156, 122, 92, 0.46)' : 'rgba(166, 122, 86, 0.46)';
      } else {
        ctx.fillStyle = style === 'oak' ? 'rgba(186, 150, 118, 0.36)' : 'rgba(196, 148, 108, 0.36)';
      }
      ctx.fillRect(px, py, pw, ph);
      if (py + ph > h) ctx.fillRect(px, py - h, pw, ph);
    }

    ctx.strokeStyle = 'rgba(70, 48, 32, 0.44)';
    for (let i = 0; i < 34; i++) {
      let fx = rand() * w;
      ctx.lineWidth = 1.4 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(fx, 0);
      for (let y = 0; y <= h; y += 32) {
        fx += (rand() - 0.5) * 8;
        ctx.lineTo(fx, y);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = 'rgba(104, 148, 84, 0.16)';
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 6 + rand() * 12, 10 + rand() * 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 4 BOTANICALLY DISTINCT MULTI-LEAF CLUSTER MASK TEXTURES
// (Alpine Pine tufts, Drooping Spruce boughs, Broad Scalloped Oak, Airy Birch!)
// ============================================================================

const cachedLeafSprayMasks = new Map<LeafClusterMaskStyle, THREE.CanvasTexture>();

function getSharedPainterlyLeafSprayMaskTexture(
  style: LeafClusterMaskStyle,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = cachedLeafSprayMasks.get(style);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const seedMap: Record<LeafClusterMaskStyle, number> = {
    pine_tufts: 741901,
    spruce_boughs: 619283,
    oak_foliage: 482917,
    birch_leaves: 357913,
  };
  const rand = mulberry32(seedMap[style]);

  const drawOvateLeaf = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    ang: number,
    brightness = 1.0,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const v = Math.round(255 * brightness);
    const grad = ctx.createRadialGradient(0, -ry * 0.1, Math.min(rx, ry) * 0.15, 0, 0, Math.max(rx, ry) * 1.04);
    grad.addColorStop(0.0, `rgba(${v},${v},${v},1.0)`);
    grad.addColorStop(0.80, `rgba(${Math.round(v * 0.94)},${Math.round(v * 0.94)},${Math.round(v * 0.94)},0.96)`);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 1.15, -ry * 0.55, rx * 1.05, ry * 0.55, 0, ry);
    ctx.bezierCurveTo(-rx * 1.05, ry * 0.55, -rx * 1.15, -ry * 0.55, 0, -ry);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawLobedOakLeaf = (cx: number, cy: number, scale: number, ang: number, brightness = 1.0) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const v = Math.round(255 * brightness);
    ctx.fillStyle = `rgba(${v},${v},${v},0.98)`;
    // Broad rounded multi-lobed oak leaf silhouette (5 soft overlapping lobes)
    const lobes: readonly [number, number, number, number][] = [
      [0, -24 * scale, 15 * scale, 17 * scale],
      [-15 * scale, -8 * scale, 15 * scale, 13 * scale],
      [15 * scale, -8 * scale, 15 * scale, 13 * scale],
      [-12 * scale, 11 * scale, 13 * scale, 12 * scale],
      [12 * scale, 11 * scale, 13 * scale, 12 * scale],
      [0, 3 * scale, 14 * scale, 22 * scale],
    ];
    for (const [lx, ly, rx, ry] of lobes) {
      ctx.beginPath();
      ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  if (style === 'pine_tufts') {
    // 7 organic asymmetric pine needle pom-pom sub-tufts arranged along a bough pad
    const tuftCenters: readonly [number, number, number][] = [
      [128, 122, 1.05],
      [78, 116, 0.92],
      [178, 118, 0.94],
      [100, 82, 0.86],
      [158, 84, 0.88],
      [96, 158, 0.85],
      [162, 156, 0.86],
    ];
    for (const [tx, ty, sc] of tuftCenters) {
      // Soft evergreen core inside each tuft
      ctx.fillStyle = 'rgba(245,245,245,0.92)';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 17 * sc, 13 * sc, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // 14 crisp fine pine needle fans radiating in dense short bursts around each sub-tuft
      const needleCount = 14;
      for (let n = 0; n < needleCount; n++) {
        const na = (n / needleCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
        const len = (24 + rand() * 14) * sc;
        const nx = tx + Math.cos(na) * (len * 0.58);
        const ny = ty + Math.sin(na) * (len * 0.58);
        drawOvateLeaf(nx, ny, 4.4 * sc, len * 0.56, na + Math.PI * 0.5, 0.95);
      }
    }
  } else if (style === 'spruce_boughs') {
    // 5 cascading feathered conifer bough sprigs curving outward & drooping softly downward
    const drawConiferSprig = (
      sx: number,
      sy: number,
      len: number,
      baseAng: number,
      droop: number,
    ) => {
      const steps = 10;
      for (let s = 0; s < steps; s++) {
        const t = s / (steps - 1);
        const curAng = baseAng + droop * t * t;
        const px = sx + Math.cos(curAng) * (len * t);
        const py = sy + Math.sin(curAng) * (len * t);
        const needleLen = (24 - t * 13) * (0.85 + rand() * 0.28);
        const needleW = 5.4 - t * 1.8;
        // Herringbone paired spruce needles sweeping forward along each bough
        for (const side of [-1, 1]) {
          const nAng = curAng + side * (0.72 + (rand() - 0.5) * 0.14);
          const nx = px + Math.cos(nAng) * (needleLen * 0.52);
          const ny = py + Math.sin(nAng) * (needleLen * 0.52);
          drawOvateLeaf(nx, ny, needleW, needleLen * 0.56, nAng + Math.PI * 0.5, 0.97);
        }
      }
    };

    // Tiered drooping spruce silhouette (wider sweeping base, delicate feathered crown)
    drawConiferSprig(128, 108, 92, -Math.PI * 0.88, -0.32); // left bough drooping down-left
    drawConiferSprig(128, 108, 92, -Math.PI * 0.12, 0.32);  // right bough drooping down-right
    drawConiferSprig(128, 118, 86, Math.PI * 0.78, -0.22);  // lower-left bough
    drawConiferSprig(128, 118, 86, Math.PI * 0.22, 0.22);   // lower-right bough
    drawConiferSprig(128, 122, 74, -Math.PI * 0.50, (rand() - 0.5) * 0.14); // upper tuft
    drawConiferSprig(128, 128, 66, Math.PI * 0.50, (rand() - 0.5) * 0.14);  // lower center skirt
  } else if (style === 'oak_foliage') {
    // Broad billowing woodland oak clump: 13 soft overlapping multi-lobed broad oak leaves
    const oakLeaves: readonly [number, number, number][] = [
      [128, 128, 1.38],
      [82, 104, 1.18],
      [174, 104, 1.18],
      [88, 158, 1.15],
      [168, 158, 1.15],
      [128, 74, 1.14],
      [128, 180, 1.10],
      [62, 134, 1.02],
      [194, 134, 1.02],
      [102, 74, 0.96],
      [154, 74, 0.96],
      [104, 182, 0.94],
      [152, 182, 0.94],
    ];
    for (const [ox, oy, sc] of oakLeaves) {
      drawLobedOakLeaf(
        ox + (rand() - 0.5) * 12,
        oy + (rand() - 0.5) * 12,
        sc * (0.90 + rand() * 0.18),
        rand() * Math.PI * 2,
        0.95 + rand() * 0.05,
      );
    }
  } else {
    // Airy lakeside silver birch: 38 dainty small ovate/teardrop birch leaves with breathable gaps
    const leafCount = 38;
    for (let i = 0; i < leafCount; i++) {
      const r = Math.sqrt(rand()) * 88;
      const a = rand() * Math.PI * 2;
      const lx = 128 + Math.cos(a) * r;
      const ly = 128 + Math.sin(a) * r;
      // Keep leaves delicate and small (distinct airy birch flutter!)
      const rx = 8.5 + rand() * 4.5;
      const ry = 13.5 + rand() * 6.5;
      drawOvateLeaf(lx, ly, rx, ry, rand() * Math.PI * 2, 0.94 + rand() * 0.06);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedLeafSprayMasks.set(style, tex);
  return tex;
}

// ============================================================================
// PAINTERLY CAMERA-FACING MULTI-PETAL TREE FOLIAGE SHADER + DEPTH SHADOW SHADER
// Balanced natural woodland shading: lush base foliage dominates, gentle
// restrained sunlight only kisses upper rims (zero dominant glare/washout!)
// ============================================================================

function createPainterlyTreeFoliageMaterials(
  preset: BranchPreset,
  leafMaskTex: THREE.CanvasTexture | null,
  windUniform: { value: number },
  nightLiftUniform: { value: number },
  lighting?: {
    lightDirection?: { value: THREE.Vector3 };
    lightColor?: { value: THREE.Color };
  },
): {
  leafMaterial: THREE.ShaderMaterial;
  leafDepthMaterial: THREE.ShaderMaterial;
} {
  const colorA = new THREE.Color(preset.leafShadeColor);
  const colorB = new THREE.Color(preset.leafSunColor);
  const nightA = new THREE.Color(preset.leafNightShadeColor);
  const nightB = new THREE.Color(preset.leafNightGlowColor);
  const shadowTint = new THREE.Vector3(
    preset.leafShadowTint[0],
    preset.leafShadowTint[1],
    preset.leafShadowTint[2],
  );
  // Match live Cerria sun direction & light color when provided (fallback matches daytime world sun)
  const lightDirUniform = lighting?.lightDirection ?? {
    value: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
  };
  const lightColUniform = lighting?.lightColor ?? { value: new THREE.Color('#ffffff') };
  const alphaThreshold = preset.leafMaskStyle === 'birch_leaves' ? 0.38 : 0.36;
  const windAmp = preset.whorledConifer ? 0.72 : 0.92;

  const leafMaterial = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uLeafTex: { value: leafMaskTex },
      uColorA: { value: colorA },
      uColorB: { value: colorB },
      uNightColorA: { value: nightA },
      uNightColorB: { value: nightB },
      uShadowTint: { value: shadowTint },
      uAlphaThreshold: { value: alphaThreshold },
      uLightDirection: lightDirUniform,
      uLightColor: lightColUniform,
      uWindTime: windUniform,
      uNightFactor: nightLiftUniform,
      uWindAmp: { value: windAmp },
      uSpinSpread: { value: preset.cardSpinSpread },
    },
    fog: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aLeafCenter;
      attribute vec3 aLeafLocalPos;
      attribute float aLeafPlaneSeed;
      attribute vec3 aClusterNormal;
      attribute float aWindWeight;

      uniform float uWindTime;
      uniform float uWindAmp;
      uniform float uSpinSpread;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying vec3 vInstTint;
      varying float vPetalTint;
      #include <fog_pars_vertex>

      void main() {
        vUv = uv;

        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
          vec3 treeWorldOrigin = worldMat[3].xyz;
        #else
          mat4 worldMat = modelMatrix;
          vec3 treeWorldOrigin = modelMatrix[3].xyz;
        #endif

        #ifdef USE_INSTANCING_COLOR
          vInstTint = instanceColor;
        #else
          vInstTint = vec3(1.0);
        #endif

        // Subtle organic per-cluster leaf depth variation without blowing out brightness
        vPetalTint = 0.86 + 0.12 * fract(aLeafPlaneSeed * 13.37);

        float spatialPhase =
          dot(treeWorldOrigin.xz, vec2(0.15, 0.12)) + dot(aLeafCenter.xz, vec2(0.32, 0.26));
        float swayFactor = (0.34 + 0.66 * aWindWeight);

        float baseAngle = (aLeafPlaneSeed - 0.5) * uSpinSpread;
        float angle =
          baseAngle +
          sin(uWindTime * 1.12 + aLeafPlaneSeed * 19.3 + spatialPhase) * 0.20 * uWindAmp * swayFactor;
        float s = sin(angle);
        float c = cos(angle);
        float rotX = aLeafLocalPos.x * c - aLeafLocalPos.y * s;
        float rotY = aLeafLocalPos.x * s + aLeafLocalPos.y * c;

        mat4 mv = viewMatrix * worldMat;
        vec3 camRight = normalize(vec3(mv[0][0], mv[1][0], mv[2][0]));
        vec3 camUp = normalize(vec3(mv[0][1], mv[1][1], mv[2][1]));
        vec3 camFwd = normalize(vec3(mv[0][2], mv[1][2], mv[2][2]));

        float macroWave =
          sin(uWindTime * 0.72 - spatialPhase) * 0.65 +
          sin(uWindTime * 0.41 + spatialPhase * 0.55) * 0.35;
        float gust = sin(uWindTime * 0.54 + treeWorldOrigin.x * 0.08 + treeWorldOrigin.z * 0.07) * 0.35 + 0.65;
        float crownSway = macroWave * 0.18 * gust * uWindAmp * swayFactor;
        float leafFlutter =
          sin(uWindTime * 1.75 + aLeafPlaneSeed * 6.2831853 + aLeafCenter.x * 0.9) *
          0.062 *
          uWindAmp *
          swayFactor;
        float sway = crownSway + leafFlutter;
        float vertBob =
          (cos(uWindTime * 0.88 - spatialPhase) * 0.042 +
            sin(uWindTime * 1.75 + aLeafPlaneSeed * 6.2831853) * 0.026) *
          uWindAmp *
          swayFactor;
        vec3 windDisp = vec3(
          sway * 0.86 - leafFlutter * 0.35,
          vertBob,
          sway * 0.52 + leafFlutter * 0.45
        );

        vec3 localPos =
          aLeafCenter +
          camRight * rotX +
          camUp * rotY +
          camFwd * ((aLeafPlaneSeed - 0.5) * 0.04) +
          windDisp;

        vSphereNormal = normalize(mat3(worldMat) * aClusterNormal);

        vec4 mvPosition = viewMatrix * worldMat * vec4(localPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLeafTex;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uNightColorA;
      uniform vec3 uNightColorB;
      uniform vec3 uShadowTint;
      uniform float uAlphaThreshold;
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;
      uniform float uNightFactor;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying vec3 vInstTint;
      varying float vPetalTint;
      #include <fog_pars_fragment>

      void main() {
        float mask = texture2D(uLeafTex, vUv).r;
        if (mask < uAlphaThreshold) discard;

        float night = clamp(uNightFactor, 0.0, 1.0);
        // Gentle upward dome normal bias matching RealGlbTreeLeaves so sunlit sides match city trees
        vec3 N = normalize(normalize(vSphereNormal) + vec3(0.0, 0.22, 0.0));
        vec3 L = normalize(uLightDirection);
        float rawDot = dot(N, L);

        // Matched to Cerria's RealGlbTreeLeaves two-tone canopy shading ramp + live world light tint
        float shadowMask = smoothstep(-0.54, 0.28, rawDot);
        float sunKiss = smoothstep(0.32, 0.96, rawDot) * mix(0.34, 0.26, night);

        vec3 curA = mix(uColorA, uNightColorA, night);
        vec3 curB = mix(uColorB, uNightColorB, night);

        vec3 shadowCol = curA * mix(uShadowTint, vec3(0.60, 0.70, 0.74), night);
        vec3 midCol = mix(shadowCol, curA, shadowMask);
        vec3 baseCol = mix(midCol, curB, sunKiss);
        vec3 dayLightMod = mix(vec3(0.94), uLightColor, 0.16);
        vec3 finalCol = baseCol * vInstTint * vPetalTint * mix(dayLightMod, vec3(1.0), night);

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const leafDepthMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uLeafTex: { value: leafMaskTex },
      uAlphaThreshold: { value: 0.42 },
      uWindTime: windUniform,
      uWindAmp: { value: windAmp },
      uSpinSpread: { value: preset.cardSpinSpread },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aLeafCenter;
      attribute vec3 aLeafLocalPos;
      attribute float aLeafPlaneSeed;
      attribute float aWindWeight;

      uniform float uWindTime;
      uniform float uWindAmp;
      uniform float uSpinSpread;

      varying vec2 vUv;
      varying float vSeed;

      void main() {
        vUv = uv;
        vSeed = aLeafPlaneSeed;

        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
          vec3 treeWorldOrigin = worldMat[3].xyz;
        #else
          mat4 worldMat = modelMatrix;
          vec3 treeWorldOrigin = modelMatrix[3].xyz;
        #endif

        float spatialPhase =
          dot(treeWorldOrigin.xz, vec2(0.15, 0.12)) + dot(aLeafCenter.xz, vec2(0.32, 0.26));
        float swayFactor = (0.34 + 0.66 * aWindWeight);

        float baseAngle = (aLeafPlaneSeed - 0.5) * uSpinSpread;
        float angle =
          baseAngle +
          sin(uWindTime * 1.12 + aLeafPlaneSeed * 19.3 + spatialPhase) * 0.20 * uWindAmp * swayFactor;
        float s = sin(angle);
        float c = cos(angle);
        vec3 scaledLocal = aLeafLocalPos * 0.84;
        float rotX = scaledLocal.x * c - scaledLocal.y * s;
        float rotY = scaledLocal.x * s + scaledLocal.y * c;

        mat4 mv = viewMatrix * worldMat;
        vec3 camRight = normalize(vec3(mv[0][0], mv[1][0], mv[2][0]));
        vec3 camUp = normalize(vec3(mv[0][1], mv[1][1], mv[2][1]));

        float macroWave =
          sin(uWindTime * 0.72 - spatialPhase) * 0.65 +
          sin(uWindTime * 0.41 + spatialPhase * 0.55) * 0.35;
        float gust = sin(uWindTime * 0.54 + treeWorldOrigin.x * 0.08 + treeWorldOrigin.z * 0.07) * 0.35 + 0.65;
        float crownSway = macroWave * 0.18 * gust * uWindAmp * swayFactor;
        float leafFlutter =
          sin(uWindTime * 1.75 + aLeafPlaneSeed * 6.2831853 + aLeafCenter.x * 0.9) *
          0.062 *
          uWindAmp *
          swayFactor;
        float sway = crownSway + leafFlutter;
        float vertBob =
          (cos(uWindTime * 0.88 - spatialPhase) * 0.042 +
            sin(uWindTime * 1.75 + aLeafPlaneSeed * 6.2831853) * 0.026) *
          uWindAmp *
          swayFactor;
        vec3 windDisp = vec3(
          sway * 0.86 - leafFlutter * 0.35,
          vertBob,
          sway * 0.52 + leafFlutter * 0.45
        );

        vec3 localPos = aLeafCenter + camRight * rotX + camUp * rotY + windDisp;
        gl_Position = projectionMatrix * viewMatrix * worldMat * vec4(localPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D uLeafTex;
      uniform float uAlphaThreshold;
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        if (fract(vSeed * 19.0) > 0.72) discard;
        if (texture2D(uLeafTex, vUv).r < uAlphaThreshold) discard;
        gl_FragColor = packDepthToRGBA(gl_FragCoord.z);
      }
    `,
  });

  return { leafMaterial, leafDepthMaterial };
}

// ============================================================================
// SCULPTED 3D V-FOLD CURVED BOTANICAL LEAF BLADE BUILDER
// (Used for ground undergrowth: Glasshouse Cafe-style woodland ferns & reeds!)
// ============================================================================

interface SculptedLeafBladeOptions {
  length: number;
  width: number;
  silhouette: SculptedLeafSilhouette;
  fold?: number;
  arch?: number;
  rise?: number;
  roll?: number;
  windBaseV?: number;
  seed?: number;
  cols?: number;
  rows?: number;
}

interface LeafBufferTarget {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  wind: number[];
  idx: number[];
}

function appendSculptedLeafBlade(
  target: LeafBufferTarget,
  origin: THREE.Vector3,
  orientation: THREE.Quaternion,
  color: THREE.Color,
  branchWindWeight: number,
  canopyOutwardNormal: THREE.Vector3 | null,
  opts: SculptedLeafBladeOptions,
): number {
  const cols = opts.cols ?? 4;
  const rows = opts.rows ?? 4;
  const fold = opts.fold ?? 0.34;
  const arch = opts.arch ?? 0.26;
  const rise = opts.rise ?? 0.12;
  const roll = opts.roll ?? 0.0;
  const windBaseV = Math.max(0, Math.min(0.85, opts.windBaseV ?? 0.0));
  const seed = opts.seed ?? 0.0;
  const length = opts.length;
  const width = opts.width;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);

  const cols1 = cols + 1;
  const rows1 = rows + 1;
  const localPos: THREE.Vector3[] = new Array(cols1 * rows1);
  const localUv: [number, number][] = new Array(cols1 * rows1);

  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let c = 0; c <= cols; c++) {
      const uFrac = c / cols;
      const uLat = uFrac * 2.0 - 1.0;
      const absU = Math.abs(uLat);

      let widthEnv = Math.sin(Math.pow(t, 0.66) * Math.PI);
      if (opts.silhouette === 'monstera' && absU > 0.38) {
        const marginMask = Math.min(1, (absU - 0.38) / 0.52);
        const lobePhase = t * Math.PI * 5.2 - 0.35;
        const cleft = Math.max(0, -Math.sin(lobePhase));
        const smoothCleft = cleft * cleft * (3 - 2 * cleft);
        widthEnv *= 1 - 0.44 * smoothCleft * marginMask * Math.sin(t * Math.PI);
      } else if (opts.silhouette === 'oak_lobed') {
        widthEnv = Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.82 + 0.26 * Math.sin(t * Math.PI * 3.5));
      } else if (opts.silhouette === 'birch_ovate') {
        widthEnv = Math.sin(Math.pow(t, 0.58) * Math.PI) * (1.05 - 0.22 * t);
      } else if (opts.silhouette === 'pine_bough') {
        widthEnv = Math.sin(Math.pow(t, 0.52) * Math.PI) * (0.92 + 0.16 * Math.sin(t * Math.PI * 4.5));
      } else if (opts.silhouette === 'reed_blade') {
        widthEnv = (1.0 - Math.pow(t, 1.45)) * (0.65 + 0.35 * Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5));
      }

      const basePinch = 0.04 * (1 - Math.min(1, t * 5.2));
      const localX = uLat * width * 0.5 * Math.max(basePinch, widthEnv);
      const rawY = t * length;

      const vFoldBell = Math.sin(Math.pow(t, 0.48) * Math.PI * 0.94);
      const vFoldZ = -Math.pow(absU, 0.86) * fold * width * 0.52 * vFoldBell;
      const archCurveZ =
        -Math.sin(t * Math.PI * 0.58) * rise * length + Math.pow(t, 2.12) * arch * length;
      const marginWaveZ =
        Math.sin(t * Math.PI * 2.4 + seed * 1.7 + uLat * 0.8) *
        absU *
        width *
        0.045 *
        Math.sin(t * Math.PI);
      const rawZ = vFoldZ + archCurveZ + marginWaveZ;

      const rolledX = localX * cosR - vFoldZ * sinR * 0.45;
      const rolledZ = localX * sinR * 0.55 + rawZ;
      const curvedY = rawY * (1 - 0.14 * t * t);

      const idx = r * cols1 + c;
      localPos[idx] = new THREE.Vector3(rolledX, curvedY, rolledZ);
      localUv[idx] = [uFrac, windBaseV + t * (1 - windBaseV)];
    }
  }

  const localNorm: THREE.Vector3[] = new Array(cols1 * rows1);
  const dU = new THREE.Vector3();
  const dV = new THREE.Vector3();
  const nScratch = new THREE.Vector3();

  for (let r = 0; r <= rows; r++) {
    const rPrev = Math.max(0, r - 1);
    const rNext = Math.min(rows, r + 1);
    for (let c = 0; c <= cols; c++) {
      const cPrev = Math.max(0, c - 1);
      const cNext = Math.min(cols, c + 1);
      const idx = r * cols1 + c;

      dU.subVectors(localPos[r * cols1 + cNext], localPos[r * cols1 + cPrev]);
      dV.subVectors(localPos[rNext * cols1 + c], localPos[rPrev * cols1 + c]);
      nScratch.crossVectors(dU, dV);
      if (nScratch.lengthSq() < 1e-8) {
        nScratch.set(0, 0, 1);
      } else {
        nScratch.normalize();
      }
      const u = localUv[idx][0];
      const sideSign = u < 0.48 ? -1 : u > 0.52 ? 1 : 0;
      nScratch.x += sideSign * 0.30;
      nScratch.y += 0.10;
      nScratch.normalize();

      localNorm[idx] = nScratch.clone();
    }
  }

  const baseVertIdx = target.pos.length / 3;
  let bladeMaxY = -Infinity;
  const worldPos = new THREE.Vector3();
  const worldNorm = new THREE.Vector3();

  for (let i = 0; i < localPos.length; i++) {
    worldPos.copy(localPos[i]).applyQuaternion(orientation).add(origin);
    worldNorm.copy(localNorm[i]).applyQuaternion(orientation).normalize();

    if (canopyOutwardNormal) {
      worldNorm.multiplyScalar(0.68).addScaledVector(canopyOutwardNormal, 0.32).normalize();
    }

    if (worldPos.y > bladeMaxY) bladeMaxY = worldPos.y;

    const [u, v] = localUv[i];
    const tipLift = 0.90 + v * 0.16;
    target.pos.push(worldPos.x, worldPos.y, worldPos.z);
    target.norm.push(worldNorm.x, worldNorm.y, worldNorm.z);
    target.uv.push(u, v);
    target.col.push(
      Math.min(1, color.r * tipLift),
      Math.min(1, color.g * tipLift),
      Math.min(1, color.b * tipLift),
    );
    target.wind.push(branchWindWeight);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = baseVertIdx + r * cols1 + c;
      const b = a + 1;
      const d = a + cols1;
      const e = d + 1;
      target.idx.push(a, b, d);
      target.idx.push(b, e, d);
    }
  }

  return bladeMaxY;
}

// ============================================================================
// GLASSHOUSE CAFE / KAI'S BEACH 3-TONE SWAYING BOTANICAL LEAF SHADER
// (Used for sculpted 3D ground ferns & shoreline reeds!)
// ============================================================================

export function injectBotanicalLeafShader(
  material: THREE.MeshStandardMaterial,
  windUniform: { value: number },
  nightLiftUniform: { value: number },
  opts: {
    veinStyle: 'broadleaf' | 'conifer' | 'reed';
    windAmp: number;
    flutterAmp: number;
    cacheKey: string;
  },
): void {
  const isConifer = opts.veinStyle === 'conifer';
  const isReed = opts.veinStyle === 'reed';
  material.customProgramCacheKey = () => opts.cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafWindTime = windUniform;
    shader.uniforms.uLeafNightFactor = nightLiftUniform;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      attribute float aWindWeight;
      attribute vec2 aLeafUv;
      uniform float uLeafWindTime;
      varying vec2 vBotanicalUv;
      varying float vBotanicalHeight;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
      vBotanicalUv = aLeafUv;
      #ifdef USE_INSTANCING
        vec3 leafWorldBase = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vec3 leafWorldBase = (modelMatrix * vec4(position, 1.0)).xyz;
      #endif
      vBotanicalHeight = position.y;
      float leafArc = smoothstep(0.03, 1.0, aLeafUv.y);
      float leafEdge = abs(aLeafUv.x - 0.5) * 2.0 * smoothstep(0.24, 0.96, aLeafUv.y);
      float leafSeedPhase = leafWorldBase.x * 0.42 + leafWorldBase.z * 0.36 + aLeafUv.y * 2.15;
      float leafPhase = uLeafWindTime * 1.48 + leafSeedPhase;
      float leafGust = sin(uLeafWindTime * 0.62 + leafWorldBase.x * 0.11 + leafWorldBase.z * 0.09) * 0.38 + 0.62;
      float leafSway = (sin(leafPhase) * 0.72 + cos(leafPhase * 1.65) * 0.28) * ${opts.windAmp.toFixed(4)} * leafGust * (0.32 + 0.68 * aWindWeight) * (0.28 + 0.72 * leafArc);
      float leafCross = cos(leafPhase * 0.78 + leafSeedPhase * 0.45) * ${(opts.windAmp * 0.42).toFixed(4)} * leafGust * (0.32 + 0.68 * aWindWeight) * leafArc;
      float leafFlutter = sin(leafPhase * 2.55 + aLeafUv.x * 6.4) * ${opts.flutterAmp.toFixed(4)} * leafGust * leafEdge;

      objectNormal = normalize(
        objectNormal +
        vec3(
          leafSway * 1.25 + (aLeafUv.x - 0.5) * leafFlutter * 4.8,
          -abs(leafSway) * 0.48,
          leafCross * 1.25 + (aLeafUv.x - 0.5) * leafFlutter * 4.8
        )
      );`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.x += leafSway * 0.85 - leafCross * 0.35;
      transformed.z += leafSway * 0.52 + leafCross * 0.78;
      transformed.y += (sin(leafPhase * 0.92) * ${(opts.windAmp * 0.32).toFixed(4)} * leafArc + leafFlutter) * leafGust;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uLeafNightFactor;
      varying vec2 vBotanicalUv;
      varying float vBotanicalHeight;`,
    );

    const veinCode = isReed
      ? `
        float distCenter = abs(vBotanicalUv.x - 0.5);
        float ribMask = (1.0 - smoothstep(0.0, 0.045, distCenter)) * 0.55;
        float fineStripes = (1.0 - smoothstep(0.0, 0.14, abs(fract(distCenter * 8.0) - 0.5))) * 0.18;
        float veinMix = clamp(ribMask + fineStripes, 0.0, 0.58);
      `
      : isConifer
        ? `
        float distCenter = abs(vBotanicalUv.x - 0.5);
        float tipTaper = 1.0 - smoothstep(0.50, 0.99, vBotanicalUv.y) * 0.55;
        float midribMask = 1.0 - smoothstep(0.0, 0.032 * tipTaper + 0.008, distCenter);
        float needleCoord = (vBotanicalUv.y - distCenter * 0.58) * 14.0;
        float lateralVein = (1.0 - smoothstep(0.0, 0.14, abs(fract(needleCoord) - 0.5))) *
          smoothstep(0.02, 0.10, distCenter) *
          (1.0 - smoothstep(0.40, 0.50, distCenter));
        float veinMix = clamp(midribMask * 0.44 + lateralVein * 0.34, 0.0, 0.62);
      `
        : `
        float distCenter = abs(vBotanicalUv.x - 0.5);
        float tipTaper = 1.0 - smoothstep(0.55, 0.99, vBotanicalUv.y) * 0.58;
        float midribMask = 1.0 - smoothstep(0.0, 0.028 * tipTaper + 0.006, distCenter);
        float veinCoord = (vBotanicalUv.y - distCenter * 0.36) * 7.5;
        float lateralVein = (1.0 - smoothstep(0.0, 0.085, abs(fract(veinCoord) - 0.5))) *
          smoothstep(0.02, 0.12, distCenter) *
          (1.0 - smoothstep(0.36, 0.50, distCenter));
        float veinMix = clamp(midribMask * 0.56 + lateralVein * 0.28, 0.0, 0.68);
      `;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec3 baseAlbedo = diffuseColor.rgb;
        vec3 deepEmerald = baseAlbedo * vec3(0.48, 0.66, 0.50);
        vec3 sunlitLime = mix(baseAlbedo * vec3(1.24, 1.32, 0.88), vec3(0.46, 0.84, 0.25), 0.34);
        vec3 midribLime = mix(sunlitLime, vec3(0.76, 0.95, 0.44), 0.54);

        float tipSun = smoothstep(0.14, 0.94, vBotanicalUv.y);
        float marginCup = smoothstep(0.0, 0.45, abs(vBotanicalUv.x - 0.5));
        float dayWarmth = 1.0 - clamp(uLeafNightFactor, 0.0, 1.0) * 0.45;
        ${veinCode}

        vec3 leafCol = mix(deepEmerald, baseAlbedo, 0.38 + 0.62 * tipSun);
        leafCol = mix(leafCol, sunlitLime, (tipSun * 0.52 + marginCup * 0.18) * dayWarmth);
        vec3 veinedLeafCol = mix(leafCol, midribLime, veinMix);
        float isCattailSpike = step(baseAlbedo.g * 1.08, baseAlbedo.r);
        vec3 spikeCol = mix(baseAlbedo * 0.74, baseAlbedo * 1.18, tipSun);
        diffuseColor.rgb = mix(veinedLeafCol, spikeCol, isCattailSpike);
      }`,
    );
  };
}

function injectBarkWindShader(
  material: THREE.MeshStandardMaterial,
  windUniform: { value: number },
  cacheKey: string,
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeWindTime = windUniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      attribute float aWindWeight;
      uniform float uTreeWindTime;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float treePhase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
      #else
        float treePhase = 0.0;
      #endif
      float windBase = sin(uTreeWindTime * 1.15 + treePhase + position.y * 0.22);
      float windGust = cos(uTreeWindTime * 1.85 + treePhase * 1.4 + position.x * 0.55);
      float swayAmp = 0.065 * aWindWeight;
      transformed.x += (windBase * 0.72 + windGust * 0.28) * swayAmp;
      transformed.z += cos(uTreeWindTime * 0.92 + treePhase + position.z * 0.3) * swayAmp * 0.65;`,
    );
  };
}

// ============================================================================
// RECURSIVE BRANCH SKELETON + SPHERICAL MULTI-PETAL PAINTERLY LEAF CLOUDS
// ============================================================================

interface BranchSegmentRecord {
  origin: THREE.Vector3;
  orientation: THREE.Quaternion;
  radius: number;
  t: number;
}

interface LeafAnchor {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  sizeScale: number;
  crownFrac: number;
}

function buildTreeGeometries(
  preset: BranchPreset,
  seed: number,
): {
  barkGeometry: THREE.BufferGeometry;
  leafGeometry: THREE.BufferGeometry;
  barkTriangles: number;
  leafCards: number;
  leafTriangles: number;
  maxHeight: number;
} {
  const rand = mulberry32(seed);

  const bPos: number[] = [];
  const bNorm: number[] = [];
  const bUv: number[] = [];
  const bCol: number[] = [];
  const bWind: number[] = [];
  const bIdx: number[] = [];

  const leafAnchors: LeafAnchor[] = [];
  const barkBaseCol = new THREE.Color(preset.barkBaseColor);
  const barkHiCol = new THREE.Color(preset.barkHighlightColor);
  const cTmp = new THREE.Color();

  const upVec = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0);

  let maxHeight = 0;

  const generateBranch = (
    origin: THREE.Vector3,
    orientation: THREE.Quaternion,
    length: number,
    baseRadius: number,
    level: number,
    parentCrownHeight: number,
  ) => {
    const sections = preset.sections[level] ?? 4;
    const radSegs = preset.radialSegments[level] ?? 5;
    const taper = preset.taper[level] ?? 0.72;
    const gnarl = preset.gnarliness[level] ?? 0.14;
    const twist = preset.twist[level] ?? 0.1;
    const [fx, fy, fz] = preset.growthForce[level] ?? [0, 0.1, 0];
    const forceVec = new THREE.Vector3(fx, fy, fz);

    const curPos = origin.clone();
    const curQuat = orientation.clone();
    const segLen = length / sections;
    const records: BranchSegmentRecord[] = [];
    const ringStartIndices: number[] = [];

    const ringNormal = new THREE.Vector3();
    const ringVertex = new THREE.Vector3();
    const stepDir = new THREE.Vector3();
    const qDelta = new THREE.Quaternion();
    const eTmp = new THREE.Euler();

    for (let s = 0; s <= sections; s++) {
      const t = s / sections;
      let r = baseRadius * Math.pow(Math.max(0.06, 1 - t * taper), 0.92);
      if (level === 0 && t < 0.22) {
        const flareT = 1 - t / 0.22;
        r *= 1 + (preset.rootFlare - 1) * flareT * flareT;
      }
      if (s === sections) {
        r = Math.max(0.015, r * 0.55);
      }

      records.push({
        origin: curPos.clone(),
        orientation: curQuat.clone(),
        radius: r,
        t,
      });

      if (curPos.y > maxHeight) maxHeight = curPos.y;

      const baseVertIdx = bPos.length / 3;
      ringStartIndices.push(baseVertIdx);

      const windW = Math.min(
        1.0,
        Math.max(0.0, (curPos.y / (preset.trunkLength * 1.15)) * (0.45 + level * 0.25)),
      );

      for (let j = 0; j <= radSegs; j++) {
        const frac = j / radSegs;
        const angle = frac * Math.PI * 2;
        const buttress =
          level === 0 && t < 0.2
            ? 1 + 0.14 * (1 - t / 0.2) * Math.sin(angle * 5.0 + 0.6)
            : 1.0;

        ringNormal.set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(curQuat).normalize();
        ringVertex.copy(curPos).addScaledVector(ringNormal, r * buttress);

        bPos.push(ringVertex.x, ringVertex.y, ringVertex.z);
        bNorm.push(ringNormal.x, ringNormal.y, ringNormal.z);
        bUv.push(frac * (level === 0 ? 2.0 : 1.0), t * (length / Math.max(0.35, baseRadius * 4.5)));
        bWind.push(windW);

        // Soft Cerria-style trunk canopy AO: warm sunlit lower/mid bark, soft gentle shade inside crown
        const heightFrac = THREE.MathUtils.clamp(curPos.y / Math.max(1, parentCrownHeight), 0, 1);
        const rootAo = level === 0 && t < 0.12 ? 0.86 + (t / 0.12) * 0.14 : 1.0;
        const canopySoftAo = 1.0 - THREE.MathUtils.smoothstep(heightFrac, 0.52, 0.96) * 0.26;
        const ao = rootAo * canopySoftAo;
        cTmp.copy(barkBaseCol).lerp(barkHiCol, 0.35 + 0.45 * Math.max(0, ringNormal.y));
        bCol.push(cTmp.r * ao, cTmp.g * ao, cTmp.b * ao);
      }

      if (s < sections) {
        stepDir.copy(upVec).applyQuaternion(curQuat);
        curPos.addScaledVector(stepDir, segLen);

        const gnarlScale = gnarl / Math.max(0.18, Math.sqrt(Math.max(0.04, r)));
        eTmp.set(
          (rand() - 0.5) * gnarlScale,
          twist * (rand() * 0.6 + 0.7),
          (rand() - 0.5) * gnarlScale,
        );
        qDelta.setFromEuler(eTmp);
        curQuat.multiply(qDelta);

        const curUp = upVec.clone().applyQuaternion(curQuat);
        const targetDir = curUp.clone().addScaledVector(forceVec, 0.32).normalize();
        const qForce = new THREE.Quaternion().setFromUnitVectors(curUp, targetDir);
        curQuat.premultiply(qForce).normalize();
      }
    }

    for (let s = 0; s < sections; s++) {
      const r0 = ringStartIndices[s];
      const r1 = ringStartIndices[s + 1];
      for (let j = 0; j < radSegs; j++) {
        const a = r0 + j;
        const b = r0 + j + 1;
        const c = r1 + j;
        const d = r1 + j + 1;
        bIdx.push(a, c, b);
        bIdx.push(b, c, d);
      }
    }

    if (level < preset.maxLevel) {
      const count = preset.childCount[level] ?? 0;
      const cStart = preset.childStart[level] ?? 0.35;
      const cEnd = preset.childEnd[level] ?? 0.95;
      const lenScale = preset.childLengthScale[level] ?? 0.6;
      const radScale = preset.childRadiusScale[level] ?? 0.5;
      const baseAngleRad = THREE.MathUtils.degToRad(preset.childAngleDeg[level] ?? 48);

      const goldenAngle = 2.399963229728653;
      let azimuth = rand() * Math.PI * 2;

      for (let c = 0; c < count; c++) {
        const frac = count <= 1 ? 0.85 : c / (count - 1);
        const parentT = THREE.MathUtils.clamp(
          cStart + frac * (cEnd - cStart) + (rand() - 0.5) * 0.035,
          0.08,
          0.98,
        );

        const fIdx = parentT * sections;
        const i0 = Math.min(sections - 1, Math.floor(fIdx));
        const i1 = Math.min(sections, i0 + 1);
        const alpha = fIdx - i0;
        const rec0 = records[i0];
        const rec1 = records[i1];

        const childOrigin = rec0.origin.clone().lerp(rec1.origin, alpha);
        const parentQuat = rec0.orientation.clone().slerp(rec1.orientation, alpha);
        const parentRad = THREE.MathUtils.lerp(rec0.radius, rec1.radius, alpha);

        const profileScale =
          preset.whorledConifer && level === 0
            ? Math.max(0.24, 1.06 - frac * 0.82) * (0.88 + rand() * 0.24)
            : (0.78 + rand() * 0.36) * (1.0 - frac * 0.18);

        const childLen = length * lenScale * profileScale;
        const childRad = Math.max(0.022, parentRad * radScale * (0.85 + rand() * 0.25));

        azimuth += goldenAngle + (rand() - 0.5) * 0.32;
        const pitchAngle =
          preset.whorledConifer && level === 0
            ? baseAngleRad * (1.04 - frac * 0.36) + (rand() - 0.5) * 0.14
            : baseAngleRad + (rand() - 0.5) * 0.24;

        const qYaw = new THREE.Quaternion().setFromAxisAngle(upVec, azimuth);
        const qPitch = new THREE.Quaternion().setFromAxisAngle(xAxis, pitchAngle);
        const childQuat = parentQuat.clone().multiply(qYaw).multiply(qPitch).normalize();

        generateBranch(childOrigin, childQuat, childLen, childRad, level + 1, parentCrownHeight);
      }

      if (preset.whorledConifer && level === 0) {
        const apexRec = records[sections];
        leafAnchors.push({
          pos: apexRec.origin.clone().add(new THREE.Vector3(0, 0.18, 0)),
          dir: upVec.clone(),
          sizeScale: 0.78,
          crownFrac: 1.0,
        });
      }
    }

    const shouldSpawnLeaves =
      level === preset.maxLevel || (preset.whorledConifer && level === preset.maxLevel - 1);

    if (shouldSpawnLeaves) {
      const numStops = preset.leafDensity;
      const startT = level === preset.maxLevel ? 0.42 : 0.58;
      for (let k = 0; k < numStops; k++) {
        const lt = numStops <= 1 ? 0.94 : startT + (k / (numStops - 1)) * (1.0 - startT);
        const fIdx = lt * sections;
        const i0 = Math.min(sections - 1, Math.floor(fIdx));
        const i1 = Math.min(sections, i0 + 1);
        const a = fIdx - i0;
        const p = records[i0].origin.clone().lerp(records[i1].origin, a);
        const q = records[i0].orientation.clone().slerp(records[i1].orientation, a);
        const dir = upVec.clone().applyQuaternion(q).normalize();

        const crownFrac = THREE.MathUtils.clamp(p.y / Math.max(1, parentCrownHeight), 0, 1);
        const coniferTipShrink = preset.whorledConifer ? 1.04 - crownFrac * 0.34 : 1.0;

        leafAnchors.push({
          pos: p,
          dir,
          sizeScale: (0.86 + rand() * 0.34) * coniferTipShrink,
          crownFrac,
        });
      }
    }
  };

  const rootQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05),
  );
  generateBranch(
    new THREE.Vector3(0, 0, 0),
    rootQuat,
    preset.trunkLength,
    preset.trunkRadius,
    0,
    preset.trunkLength * 1.12,
  );

  const canopyCenter = new THREE.Vector3();
  if (leafAnchors.length > 0) {
    for (const a of leafAnchors) canopyCenter.add(a.pos);
    canopyCenter.divideScalar(leafAnchors.length);
  } else {
    canopyCenter.set(0, preset.trunkLength * 0.65, 0);
  }

  // Build lightweight billowing spherical multi-petal leaf cluster clouds around every branch anchor
  const totalCards = leafAnchors.length * preset.clusterPlanes;
  const lPos = new Float32Array(totalCards * 4 * 3);
  const lCenter = new Float32Array(totalCards * 4 * 3);
  const lLocal = new Float32Array(totalCards * 4 * 3);
  const lUv = new Float32Array(totalCards * 4 * 2);
  const lSeed = new Float32Array(totalCards * 4);
  const lNormal = new Float32Array(totalCards * 4 * 3);
  const lWind = new Float32Array(totalCards * 4);
  const lIdx: number[] = [];

  const localOffset = new THREE.Vector3();
  const cardCenter = new THREE.Vector3();
  const canopyRadial = new THREE.Vector3();
  const localRadial = new THREE.Vector3();
  const clusterNorm = new THREE.Vector3();

  const corners: readonly [number, number, number, number][] = [
    [-0.5, -0.5, 0, 0],
    [0.5, -0.5, 1, 0],
    [-0.5, 0.5, 0, 1],
    [0.5, 0.5, 1, 1],
  ];

  let cardCursor = 0;
  for (let aIdx = 0; aIdx < leafAnchors.length; aIdx++) {
    const anchor = leafAnchors[aIdx];
    const puffR = preset.clusterRadius * anchor.sizeScale;
    const baseCardSize = preset.leafCardSize * anchor.sizeScale;

    for (let p = 0; p < preset.clusterPlanes; p++) {
      const planeSeed = rand();
      // Bias slightly toward outer shell of each branch cloud, identical to getSharedTreeClusterGeometry
      const shellR = puffR * (1.0 - Math.pow(rand(), 2.6));
      const phi = rand() * Math.PI * 2;
      const theta = Math.acos(2.0 * rand() - 1.0);
      const yFlatten = preset.clusterYFlatten;
      localOffset.set(
        shellR * Math.sin(theta) * Math.cos(phi),
        shellR * Math.cos(theta) * yFlatten,
        shellR * Math.sin(theta) * Math.sin(phi),
      );

      cardCenter.copy(anchor.pos).add(localOffset);
      const cardSize = baseCardSize * (0.84 + rand() * 0.34);

      if (cardCenter.y + cardSize * 0.5 > maxHeight) {
        maxHeight = cardCenter.y + cardSize * 0.5;
      }

      // Natural spherical canopy normal with gentle sky bias so sunlight stays soft and balanced
      canopyRadial.copy(cardCenter).sub(canopyCenter);
      if (canopyRadial.lengthSq() > 1e-5) {
        canopyRadial.normalize();
      } else {
        canopyRadial.set(0, 1, 0);
      }

      if (localOffset.lengthSq() > 1e-5) {
        localRadial.copy(localOffset).normalize();
      } else {
        localRadial.copy(canopyRadial);
      }

      clusterNorm
        .copy(canopyRadial)
        .multiplyScalar(0.58)
        .addScaledVector(localRadial, 0.42)
        .addScaledVector(upVec, 0.12)
        .normalize();

      const windWeight = THREE.MathUtils.clamp(0.32 + anchor.crownFrac * 0.68, 0.25, 1.0);
      const baseVert = cardCursor * 4;

      for (let c = 0; c < 4; c++) {
        const [cx, cy, u, v] = corners[c];
        const vi = baseVert + c;
        const v3 = vi * 3;
        const v2 = vi * 2;

        // Position approximates quad extent for accurate bounding box / frustum culling
        lPos[v3] = cardCenter.x + cx * cardSize;
        lPos[v3 + 1] = cardCenter.y + cy * cardSize;
        lPos[v3 + 2] = cardCenter.z;

        lCenter[v3] = cardCenter.x;
        lCenter[v3 + 1] = cardCenter.y;
        lCenter[v3 + 2] = cardCenter.z;

        lLocal[v3] = cx * cardSize;
        lLocal[v3 + 1] = cy * cardSize;
        lLocal[v3 + 2] = 0;

        lUv[v2] = u;
        lUv[v2 + 1] = v;

        lSeed[vi] = planeSeed;

        lNormal[v3] = clusterNorm.x;
        lNormal[v3 + 1] = clusterNorm.y;
        lNormal[v3 + 2] = clusterNorm.z;

        lWind[vi] = windWeight;
      }

      lIdx.push(baseVert, baseVert + 1, baseVert + 2);
      lIdx.push(baseVert + 1, baseVert + 3, baseVert + 2);
      cardCursor++;
    }
  }

  const barkGeometry = new THREE.BufferGeometry();
  barkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  barkGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(bNorm, 3));
  barkGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
  barkGeometry.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
  barkGeometry.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(bWind, 1));
  barkGeometry.setIndex(bIdx);
  barkGeometry.computeBoundingSphere();

  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  leafGeometry.setAttribute('normal', new THREE.BufferAttribute(lNormal, 3));
  leafGeometry.setAttribute('uv', new THREE.BufferAttribute(lUv, 2));
  leafGeometry.setAttribute('aLeafCenter', new THREE.BufferAttribute(lCenter, 3));
  leafGeometry.setAttribute('aLeafLocalPos', new THREE.BufferAttribute(lLocal, 3));
  leafGeometry.setAttribute('aLeafPlaneSeed', new THREE.BufferAttribute(lSeed, 1));
  leafGeometry.setAttribute('aClusterNormal', new THREE.BufferAttribute(lNormal, 3));
  leafGeometry.setAttribute('aWindWeight', new THREE.BufferAttribute(lWind, 1));
  leafGeometry.setIndex(lIdx);
  leafGeometry.computeBoundingSphere();

  return {
    barkGeometry,
    leafGeometry,
    barkTriangles: bIdx.length / 3,
    leafCards: cardCursor,
    leafTriangles: lIdx.length / 3,
    maxHeight,
  };
}

export function createProceduralTreePrototype(
  species: ProceduralTreeSpecies,
  seed = 1337,
  lighting?: {
    lightDirection?: { value: THREE.Vector3 };
    lightColor?: { value: THREE.Color };
  },
): ProceduralTreePrototype {
  const preset = SPECIES_PRESETS[species];
  const { barkGeometry, leafGeometry, barkTriangles, leafCards, leafTriangles, maxHeight } =
    buildTreeGeometries(preset, seed);

  const barkTex = createBarkCanvasTexture(preset.barkStyle);
  const leafMaskTex = getSharedPainterlyLeafSprayMaskTexture(preset.leafMaskStyle);

  const windUniform = { value: 0 };
  const nightLiftUniform = { value: 0 };

  const barkMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: preset.barkStyle === 'birch' ? 0.76 : 0.88,
    metalness: 0.0,
    emissive: new THREE.Color(0x181f1a),
    emissiveIntensity: 0.0,
    ...(barkTex ? { map: barkTex } : {}),
  });
  injectBarkWindShader(barkMaterial, windUniform, `cerria-tree-bark-v3-${species}`);

  const { leafMaterial, leafDepthMaterial } = createPainterlyTreeFoliageMaterials(
    preset,
    leafMaskTex,
    windUniform,
    nightLiftUniform,
    lighting,
  );

  return {
    species,
    barkGeometry,
    leafGeometry,
    barkMaterial,
    leafMaterial,
    leafDepthMaterial,
    windUniform,
    nightLiftUniform,
    stats: {
      barkTriangles,
      leafCards,
      leafTriangles,
      maxHeight,
    },
    dispose: () => {
      barkGeometry.dispose();
      leafGeometry.dispose();
      barkMaterial.dispose();
      leafMaterial.dispose();
      leafDepthMaterial.dispose();
      barkTex?.dispose();
    },
  };
}

// ============================================================================
// SCULPTED 3D SWAYING WOODLAND BROADLEAF SHRUB & SHORELINE REED PROTOTYPES
// (Directly modeled on Glasshouse Cafe Monstera/Fiddle botanical geometry!)
// ============================================================================

function appendTaperedStemTube(
  target: LeafBufferTarget,
  curve: THREE.CatmullRomCurve3,
  baseRadius: number,
  tipRadius: number,
  windTipV: number,
  color: THREE.Color,
  tubularSegments = 8,
  radialSegments = 5,
): void {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const v = new THREE.Vector3();
  const ringStarts: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const s = i / tubularSegments;
    curve.getPointAt(s, p);
    const r = THREE.MathUtils.lerp(baseRadius, tipRadius, s);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    ringStarts.push(target.pos.length / 3);
    for (let j = 0; j <= radialSegments; j++) {
      const frac = j / radialSegments;
      const theta = frac * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = -Math.cos(theta);
      n.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();
      v.copy(p).addScaledVector(n, r);
      target.pos.push(v.x, v.y, v.z);
      target.norm.push(n.x, n.y, n.z);
      target.uv.push(frac, s * windTipV);
      target.col.push(color.r, color.g, color.b);
      target.wind.push(0.55 + s * 0.45);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    const r0 = ringStarts[i];
    const r1 = ringStarts[i + 1];
    for (let j = 0; j < radialSegments; j++) {
      const a = r0 + j;
      const b = r0 + j + 1;
      const c = r1 + j;
      const d = r1 + j + 1;
      target.idx.push(a, c, b);
      target.idx.push(b, c, d);
    }
  }
}

/**
 * Builds a lush 3D woodland broadleaf fern/shrub prototype using the exact
 * Glasshouse Cafe potted botanical plant geometry (curved tapered petioles +
 * 9 tiered sculpted 3D V-fold veined leaves that sway smoothly in the wind).
 */
export function createBroadleafForestShrubPrototype(seed = 88421): BotanicalUndergrowthPrototype {
  const rand = mulberry32(seed);
  const stemBuf: LeafBufferTarget = { pos: [], norm: [], uv: [], col: [], wind: [], idx: [] };
  const leafBuf: LeafBufferTarget = { pos: [], norm: [], uv: [], col: [], wind: [], idx: [] };

  const stemColor = new THREE.Color('#3b7335');
  const leafPalette = [
    new THREE.Color('#4a9e4e'),
    new THREE.Color('#5cb55f'),
    new THREE.Color('#3f8d44'),
    new THREE.Color('#64b85c'),
  ];
  const stemWindTipV = 0.24;
  const leafCount = 9;
  const euler = new THREE.Euler();
  const qLeaf = new THREE.Quaternion();
  const tipPos = new THREE.Vector3();

  for (let i = 0; i < leafCount; i++) {
    const tier = i % 2; // 0 = lower outer spreading blades, 1 = upper inner crown blades
    const angJitter = Math.sin(i * 2.39996) * 0.16;
    const ang = (i / leafCount) * Math.PI * 2 + tier * 0.30 + angJitter;
    const stemH = 0.48 + tier * 0.28 + Math.cos(i * 1.7) * 0.04;
    const reachR = 0.26 + (1 - tier) * 0.22 + Math.sin(i * 1.9) * 0.03;
    const lx = Math.cos(ang) * reachR;
    const lz = Math.sin(ang) * reachR;
    const tipY = stemH * 0.88;

    const petioleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx * 0.08, 0.0, lz * 0.08),
      new THREE.Vector3(lx * 0.38, stemH * 0.48, lz * 0.38),
      new THREE.Vector3(lx * 0.74, stemH * 0.76, lz * 0.74),
      new THREE.Vector3(lx, tipY, lz),
    ]);
    appendTaperedStemTube(stemBuf, petioleCurve, 0.022, 0.012, stemWindTipV, stemColor, 7, 5);

    const scaleVar = 0.90 + rand() * 0.24;
    const outwardPitch = (tier === 0 ? 0.88 : 0.56) + ((i % 3) - 1) * 0.06;
    euler.set(outwardPitch, -ang + Math.PI / 2, 0, 'YXZ');
    qLeaf.setFromEuler(euler);
    tipPos.set(lx, tipY, lz);

    appendSculptedLeafBlade(
      leafBuf,
      tipPos,
      qLeaf,
      leafPalette[i % leafPalette.length],
      0.85 + tier * 0.15,
      null,
      {
        length: 0.46 * scaleVar,
        width: 0.35 * scaleVar,
        silhouette: i % 3 === 0 ? 'monstera' : 'broadleaf',
        fold: 0.34,
        arch: 0.30,
        rise: 0.13,
        roll: (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 3) * 0.04),
        windBaseV: stemWindTipV,
        seed: i * 1.3 + 0.5,
        cols: 6,
        rows: 7,
      },
    );
  }

  const stemGeometry = new THREE.BufferGeometry();
  stemGeometry.setAttribute('position', new THREE.Float32BufferAttribute(stemBuf.pos, 3));
  stemGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(stemBuf.norm, 3));
  stemGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(stemBuf.uv, 2));
  stemGeometry.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(stemBuf.uv, 2));
  stemGeometry.setAttribute('color', new THREE.Float32BufferAttribute(stemBuf.col, 3));
  stemGeometry.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(stemBuf.wind, 1));
  stemGeometry.setIndex(stemBuf.idx);
  stemGeometry.computeBoundingSphere();

  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute(leafBuf.pos, 3));
  leafGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(leafBuf.norm, 3));
  leafGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(leafBuf.uv, 2));
  leafGeometry.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(leafBuf.uv, 2));
  leafGeometry.setAttribute('color', new THREE.Float32BufferAttribute(leafBuf.col, 3));
  leafGeometry.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(leafBuf.wind, 1));
  leafGeometry.setIndex(leafBuf.idx);
  leafGeometry.computeBoundingSphere();

  const windUniform = { value: 0 };
  const nightLiftUniform = { value: 0 };

  const stemMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.0,
  });
  injectBotanicalLeafShader(stemMaterial, windUniform, nightLiftUniform, {
    veinStyle: 'reed',
    windAmp: 0.11,
    flutterAmp: 0.008,
    cacheKey: 'cerria-forest-shrub-stem-v1',
  });

  const leafMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x0f2d21),
    emissiveIntensity: 0.0,
  });
  injectBotanicalLeafShader(leafMaterial, windUniform, nightLiftUniform, {
    veinStyle: 'broadleaf',
    windAmp: 0.13,
    flutterAmp: 0.036,
    cacheKey: 'cerria-forest-shrub-leaf-v1',
  });

  return {
    stemGeometry,
    leafGeometry,
    stemMaterial,
    leafMaterial,
    windUniform,
    nightLiftUniform,
    leafCount,
    dispose: () => {
      stemGeometry.dispose();
      leafGeometry.dispose();
      stemMaterial.dispose();
      leafMaterial.dispose();
    },
  };
}

/**
 * Builds a gracefully arched 3D shoreline sedge / reed clump prototype (9 curved
 * V-fold blades fanning outward and swaying continuously along the water's edge).
 */
export function createShorelineReedClumpPrototype(seed = 55193): BotanicalUndergrowthPrototype {
  const rand = mulberry32(seed);
  const leafBuf: LeafBufferTarget = { pos: [], norm: [], uv: [], col: [], wind: [], idx: [] };

  const reedPalette = [
    new THREE.Color('#3f9648'),
    new THREE.Color('#4fa850'),
    new THREE.Color('#358241'),
  ];
  const bladeCount = 9;
  const euler = new THREE.Euler();
  const qBlade = new THREE.Quaternion();
  const basePos = new THREE.Vector3();

  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const rad = 0.04 + rand() * 0.14;
    const tilt = 0.16 + (i % 3) * 0.12 + rand() * 0.10;
    euler.set(tilt, -ang + Math.PI / 2, (rand() - 0.5) * 0.12, 'YXZ');
    qBlade.setFromEuler(euler);
    basePos.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);

    appendSculptedLeafBlade(
      leafBuf,
      basePos,
      qBlade,
      reedPalette[i % reedPalette.length],
      0.95,
      null,
      {
        length: 1.05 + rand() * 0.55,
        width: 0.14 + rand() * 0.06,
        silhouette: 'reed_blade',
        fold: 0.42,
        arch: 0.34,
        rise: 0.08,
        roll: (i % 2 === 0 ? 1 : -1) * 0.12,
        windBaseV: 0.0,
        seed: i * 1.9,
        cols: 2,
        rows: 5,
      },
    );
  }

  // 3 tall cattail stalks + velvety brown cattail flower spikes matching Central Park pond reeds
  const stalkColor = new THREE.Color('#588c42');
  const spikeColor = new THREE.Color('#6d4329');
  for (let s = 0; s < 3; s++) {
    const ang = (s / 3) * Math.PI * 2 + 0.5;
    const h = 0.86 + s * 0.14;
    const ox = Math.cos(ang) * 0.055;
    const oz = Math.sin(ang) * 0.055;
    const leanX = Math.cos(ang) * 0.07;
    const leanZ = Math.sin(ang) * 0.07;
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0.0, oz),
      new THREE.Vector3(ox + leanX * 0.45, h * 0.5, oz + leanZ * 0.45),
      new THREE.Vector3(ox + leanX, h, oz + leanZ),
    ]);
    appendTaperedStemTube(leafBuf, stalkCurve, 0.016, 0.011, 0.85, stalkColor, 6, 6);

    const spikeBottomY = h - 0.24;
    const spikeTopY = h - 0.05;
    const spikeBotPos = stalkCurve.getPointAt(spikeBottomY / h);
    const spikeMidPos = stalkCurve.getPointAt(((spikeBottomY + spikeTopY) * 0.5) / h);
    const spikeTopPos = stalkCurve.getPointAt(spikeTopY / h);
    const spikeCurve = new THREE.CatmullRomCurve3([spikeBotPos, spikeMidPos, spikeTopPos]);
    appendTaperedStemTube(leafBuf, spikeCurve, 0.032, 0.030, 0.92, spikeColor, 5, 7);
  }

  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute(leafBuf.pos, 3));
  leafGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(leafBuf.norm, 3));
  leafGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(leafBuf.uv, 2));
  leafGeometry.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(leafBuf.uv, 2));
  leafGeometry.setAttribute('color', new THREE.Float32BufferAttribute(leafBuf.col, 3));
  leafGeometry.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(leafBuf.wind, 1));
  leafGeometry.setIndex(leafBuf.idx);
  leafGeometry.computeBoundingSphere();

  const windUniform = { value: 0 };
  const nightLiftUniform = { value: 0 };

  const leafMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x0d281e),
    emissiveIntensity: 0.0,
  });
  injectBotanicalLeafShader(leafMaterial, windUniform, nightLiftUniform, {
    veinStyle: 'reed',
    windAmp: 0.16,
    flutterAmp: 0.025,
    cacheKey: 'cerria-forest-shore-reed-v1',
  });

  return {
    stemGeometry: null,
    leafGeometry,
    stemMaterial: null,
    leafMaterial,
    windUniform,
    nightLiftUniform,
    leafCount: bladeCount,
    dispose: () => {
      leafGeometry.dispose();
      leafMaterial.dispose();
    },
  };
}
