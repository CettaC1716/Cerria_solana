import * as THREE from 'three';
import type { StaticWorldStructureObb } from './cerriaTypes';

/**
 * Exact West Plaza placement for the CoinGecko × Solana "Long Tail" Hero Cubes Monument
 * surrounded by a smooth illuminated energy ring ("lingkaran halus yang menyala").
 *
 * Placed on the open West Plaza granite pavers directly in front of the South corner of
 * Fashion & Apparel Boutique (clear of the sandstone planter at (-102.90, 6.15), the brick
 * terrace lantern at (-100.85, 7.40), the boutique bench at (-102.90, 3.45), the tall
 * vintage lamppost at (-95.55, 11.60), and Hana's promenade patrol waypoints).
 */
export const WEST_PLAZA_HERO_CUBES_LAYOUT = {
  westPlantOriginX: -92.75,
  westPlantOriginZ: 0.0,
  worldX: -98.3,
  worldY: 2.5,
  worldZ: 5.15,
  localX: -5.55,
  localY: 2.5,
  localZ: 5.15,
  /** Facing East-Northeast toward West Plaza staircase & promenade approach */
  rotY: Math.PI * 0.54,
  /** Primary smooth glowing ring radius encircling the cubes on the plaza deck */
  ringRadiusM: 1.95,
  /** Individual rounded cube edge length in meters */
  cubeSizeM: 1.04,
  /** Rounded bevel corner radius in meters */
  cubeCornerRadiusM: 0.056,
  /** Center elevation of the hovering cube pair above the plaza deck */
  cubesHoverCenterY: 1.92,
  /** Close-range radial interaction radius (just around the 1.95m glowing floor ring) */
  triggerRadiusM: 3.4,
  /** Distant beacon visibility range (meters) */
  beaconMaxDistM: 20.0,
} as const;

export function computeWestPlazaHeroCubesColliders(): StaticWorldStructureObb[] {
  return [
    {
      id: 'west_plaza_coingecko_solana_hero_cubes',
      x: WEST_PLAZA_HERO_CUBES_LAYOUT.worldX,
      z: WEST_PLAZA_HERO_CUBES_LAYOUT.worldZ,
      halfX: 0.96,
      halfZ: 0.96,
      rotY: 0,
      heightY: 4.2,
      mat: 'metal',
    },
  ];
}

export interface BuildWestPlazaHeroCubesOptions {
  westPlantGroup: THREE.Group;
  isSoftwareGl?: boolean;
}

export interface WestPlazaHeroCubesMonumentHandle {
  group: THREE.Group;
  update: (timeSec: number, nightFactor01?: number, duskDawnFactor01?: number) => void;
  triggerMagneticSplit: () => void;
}

function hexToSrgbVec3(hex: string): THREE.Vector3 {
  const clean = hex.replace('#', '').trim();
  const num = parseInt(clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return new THREE.Vector3(r, g, b);
}

/**
 * Exact V4 key visual palettes from CoinGecko × Solana Long Tail Hero Cubes.
 * Stored as raw sRGB vec3 values to match the original custom GLSL shader's
 * direct sRGB blending without ACES desaturation.
 */
const HERO_CUBE_PALETTES = {
  green: {
    light: '#b4ec10',
    dark: '#278a00',
    core: '#0b4500',
    rimA: '#e4ff45',
    rimB: '#7cf51e',
  },
  purple: {
    light: '#8b3dff',
    dark: '#4a14c8',
    core: '#22086e',
    rimA: '#43f0ff',
    rimB: '#ff3cf2',
  },
} as const;

const HERO_CUBE_VERT = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HERO_CUBE_FRAG = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uDark;
  uniform vec3 uCore;
  uniform vec3 uRimA;
  uniform vec3 uRimB;
  uniform vec3 uLightDir;
  uniform float uHalf;
  uniform float uPulse;
  varying vec3 vPos;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  void main() {
    vec3 p = vPos / uHalf;
    vec3 a = abs(p);
    vec2 uv = a.x > a.y && a.x > a.z ? p.yz : (a.y > a.z ? p.xz : p.xy);
    float edge = max(abs(uv.x), abs(uv.y));
    float rim = smoothstep(0.62, 0.98, edge);
    float core = 1.0 - smoothstep(0.0, 0.85, length(uv));

    vec3 n = normalize(vNormalW);
    vec3 l = normalize(uLightDir);
    vec3 v = normalize(vViewDir);
    float shade = clamp(dot(n, l) * 0.5 + 0.55, 0.0, 1.0);
    vec3 face = mix(uDark, uLight, shade);
    face = mix(face, uCore, core * (1.0 - shade) * 0.75);
    face *= mix(0.78, 1.06, clamp(p.y * 0.5 + 0.5, 0.0, 1.0));

    float dir = clamp((p.x + p.y) * 0.5 + 0.5, 0.0, 1.0);
    vec3 rimCol = mix(uRimB, uRimA, smoothstep(0.25, 0.85, dir));
    vec3 col = mix(face, rimCol, rim * 0.85);

    float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.4);
    col += rimCol * fres * 0.55;

    vec3 h = normalize(l + v);
    col += vec3(1.0) * pow(max(dot(n, h), 0.0), 48.0) * 0.25;
    col += rimCol * uPulse * 0.35;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const GLOW_FLOOR_RING_VERT = /* glsl */ `
  varying vec2 vLocalPos;
  void main() {
    vLocalPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GLOW_FLOOR_RING_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uRingRadius;
  uniform float uNightBoost;
  varying vec2 vLocalPos;

  vec3 sampleBrandSpectrum(float phase) {
    vec3 cLime = vec3(0.706, 0.925, 0.063);    // CoinGecko #b4ec10
    vec3 cCyan = vec3(0.263, 0.941, 1.000);    // Solana Neon Cyan #43f0ff
    vec3 cViolet = vec3(0.545, 0.239, 1.000);  // Solana Violet #8b3dff
    vec3 cMagenta = vec3(1.000, 0.235, 0.949); // Solana Neon Magenta #ff3cf2
    float t = fract(phase);
    if (t < 0.25) return mix(cLime, cCyan, smoothstep(0.0, 0.25, t));
    if (t < 0.50) return mix(cCyan, cViolet, smoothstep(0.25, 0.50, t));
    if (t < 0.75) return mix(cViolet, cMagenta, smoothstep(0.50, 0.75, t));
    return mix(cMagenta, cLime, smoothstep(0.75, 1.0, t));
  }

  void main() {
    float r = length(vLocalPos);
    float angle = atan(vLocalPos.y, vLocalPos.x);
    float angle01 = (angle / 6.28318530718) + 0.5;

    // Smooth revolving dual-brand spectrum around the ring
    vec3 ringCol = sampleBrandSpectrum(angle01 - uTime * 0.085);
    vec3 accentCol = sampleBrandSpectrum(angle01 + 0.28 + uTime * 0.055);
    vec3 gradCol = mix(ringCol, accentCol, 0.25);

    // Primary ultra-smooth Gaussian ring band at uRingRadius
    float distMain = abs(r - uRingRadius);
    float coreLine = exp(-pow(distMain / 0.065, 2.0));
    float innerSoftGlow = exp(-pow(distMain / 0.26, 2.0));
    float wideHalo = exp(-pow(distMain / 0.62, 2.0));

    // Delicate inner accent hairline ring
    float distInner = abs(r - (uRingRadius - 0.26));
    float innerHairline = exp(-pow(distInner / 0.028, 2.0)) * 0.52;

    // Soft periodic outward ripple synced with time & magnetic pulse
    float ripplePhase = fract(uTime * 0.22);
    float rippleR = mix(0.55, uRingRadius + 0.65, ripplePhase);
    float rippleMask = exp(-pow(abs(r - rippleR) / 0.11, 2.0)) * (1.0 - ripplePhase) * 0.42;

    // Breathing brightness modulation
    float breathe = 0.88 + 0.12 * sin(uTime * 2.1 + angle * 2.0);
    float pulseBoost = 1.0 + uPulse * 0.55;

    // Smooth radial fade at outer boundary so disk edges are 100% invisible
    float outerFade = 1.0 - smoothstep(uRingRadius + 0.35, uRingRadius + 0.88, r);
    float innerFade = smoothstep(0.35, 0.72, r);

    vec3 col = gradCol * (innerSoftGlow * 0.95 + wideHalo * 0.52 + innerHairline + rippleMask);
    col += mix(gradCol, vec3(1.0), 0.72) * coreLine * 1.15;
    col *= breathe * pulseBoost;

    float alpha = (
      coreLine * 0.95 +
      innerSoftGlow * 0.55 +
      wideHalo * (0.28 + uNightBoost * 0.22) +
      innerHairline * 0.65 +
      rippleMask * 0.65
    ) * outerFade * innerFade * (0.86 + uNightBoost * 0.14);

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 0.96));
  }
`;

const LUMINOUS_TORUS_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LUMINOUS_TORUS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uOpacity;
  uniform float uSpeed;
  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  vec3 sampleBrandSpectrum(float phase) {
    vec3 cLime = vec3(0.76, 0.97, 0.14);
    vec3 cCyan = vec3(0.28, 0.95, 1.00);
    vec3 cViolet = vec3(0.58, 0.30, 1.00);
    vec3 cMagenta = vec3(1.00, 0.28, 0.95);
    float t = fract(phase);
    if (t < 0.25) return mix(cLime, cCyan, smoothstep(0.0, 0.25, t));
    if (t < 0.50) return mix(cCyan, cViolet, smoothstep(0.25, 0.50, t));
    if (t < 0.75) return mix(cViolet, cMagenta, smoothstep(0.50, 0.75, t));
    return mix(cMagenta, cLime, smoothstep(0.75, 1.0, t));
  }

  void main() {
    float angle = atan(vLocalPos.y, vLocalPos.x);
    float phase = (angle / 6.28318530718) + 0.5 - uTime * uSpeed;
    vec3 baseCol = sampleBrandSpectrum(phase);

    float ndv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
    float coreHot = pow(ndv, 1.35);
    float shimmer = 0.90 + 0.10 * sin(angle * 3.0 - uTime * 2.8);
    vec3 col = mix(baseCol, vec3(1.0), coreHot * 0.58) * shimmer;
    col += baseCol * uPulse * 0.45;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), uOpacity);
  }
`;

/**
 * Rounded bevel cube geometry matching hero-cubes.js: pushes each vertex outward
 * from an inner core box by `radius` and computes smooth analytical normals.
 */
export function createRoundedHeroCubeGeometry(
  size: number,
  radius: number,
  segments = 8,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(size, size, size, segments, segments, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const inner = Math.max(0.001, size * 0.5 - radius);
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(
      Math.max(-inner, Math.min(inner, v.x)),
      Math.max(-inner, Math.min(inner, v.y)),
      Math.max(-inner, Math.min(inner, v.z)),
    );
    n.copy(v).sub(c);
    if (n.lengthSq() > 1e-9) {
      n.normalize();
      v.copy(c).addScaledVector(n, radius);
      pos.setXYZ(i, v.x, v.y, v.z);
      nor.setXYZ(i, n.x, n.y, n.z);
    }
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createFallbackRgbaTexture(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders the exact official CoinGecko symbol (`CG-Symbol.svg` vector paths) onto a
 * crisp 512x512 procedural CanvasTexture (100% offline/zero-404 safe).
 */
function createCoinGeckoSymbolTexture(sizePx = 512): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackRgbaTexture(75, 204, 0, 255);
  }
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackRgbaTexture(75, 204, 0, 255);
  }

  ctx.clearRect(0, 0, sizePx, sizePx);
  const scale = sizePx / 1011;
  ctx.save();
  ctx.translate((sizePx - 1000 * scale) * 0.5, 0);
  ctx.scale(scale, scale);

  if (typeof Path2D !== 'undefined') {
    ctx.fillStyle = '#FFE866';
    ctx.fill(
      new Path2D(
        'M999.995 501.717C1001.24 779.849 778.389 1006.32 502.273 1007.58C226.118 1008.84 1.25532 784.39 0.00523352 506.257C-1.24485 228.125 221.611 1.65138 497.765 0.392348C773.882 -0.828534 998.745 223.585 999.995 501.717Z',
      ),
    );
    ctx.save();
    ctx.beginPath();
    ctx.arc(500, 504, 498, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#4BCC00';
    ctx.fill(
      new Path2D(
        'M753.577 323.781C717.287 313.213 679.709 298.181 641.6 283.034C639.403 273.42 630.955 261.44 613.833 246.751C588.945 225.004 542.2 225.576 501.818 235.191C457.232 224.623 413.176 220.845 370.901 231.07C25.1964 327.024 221.194 561.014 94.2539 796.301C112.323 834.873 311.615 1020.19 588.68 999.616C588.68 999.616 492.348 766.466 709.749 654.526C886.086 563.761 1013.48 395.203 753.539 323.743L753.577 323.781Z',
      ),
    );
    ctx.fillStyle = '#35AF00';
    ctx.fill(
      new Path2D(
        'M494.507 233.779C525.458 246.149 636.279 285.529 685.181 300.307C629.864 220.766 556.806 223.642 494.507 233.779Z',
      ),
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(
      new Path2D(
        'M525.759 379.88C525.759 433.675 482.461 477.246 429.086 477.246C375.711 477.246 332.413 433.675 332.413 379.88C332.413 326.085 375.711 282.553 429.086 282.553C482.461 282.553 525.759 326.123 525.759 379.88Z',
      ),
    );
    ctx.fillStyle = '#4BCC00';
    ctx.fill(
      new Path2D(
        'M874.561 520.005C796.261 575.593 707.126 617.752 580.792 617.752C521.66 617.752 509.651 554.457 470.558 585.475C450.367 601.499 379.226 637.324 322.745 634.615C265.772 631.868 174.819 598.523 149.249 477.16C139.135 598.523 133.983 687.953 88.7148 790.431C199.838 953.745 393.589 1035 588.672 999.659C567.723 852.276 695.61 707.945 767.66 634.081C794.935 606.115 847.211 560.447 874.561 520.005Z',
      ),
    );
    ctx.fillStyle = '#0D1217';
    ctx.beginPath();
    ctx.ellipse(469.83, 379.214, 56.7287, 79.4202, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(new Path2D('M469.833 379.205L401.759 333.822V424.588L469.833 379.205Z'));
    ctx.restore();
  } else {
    ctx.fillStyle = '#FFE866';
    ctx.beginPath();
    ctx.arc(500, 504, 496, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders the crisp white 3-bar Solana emblem matching hero-cubes.js 1:1.
 */
function createSolanaSymbolTexture(sizePx = 512): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackRgbaTexture(255, 255, 255, 255);
  }
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackRgbaTexture(255, 255, 255, 255);
  }

  ctx.clearRect(0, 0, sizePx, sizePx);
  ctx.fillStyle = '#ffffff';
  const drawBar = (y: number, flip: boolean) => {
    const h = sizePx * 0.14;
    const w = sizePx * 0.64;
    const skew = sizePx * 0.12;
    const x = (sizePx - w) * 0.5;
    ctx.beginPath();
    if (!flip) {
      ctx.moveTo(x + skew, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - skew, y + h);
      ctx.lineTo(x, y + h);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - skew, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + skew, y + h);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawBar(sizePx * 0.22, false);
  drawBar(sizePx * 0.43, true);
  drawBar(sizePx * 0.64, false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSoftHaloTexture(rgbaInner: string): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackRgbaTexture(150, 255, 80, 128);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackRgbaTexture(150, 255, 80, 128);
  }
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, rgbaInner);
  g.addColorStop(0.45, rgbaInner.replace(/[\d.]+\)$/, '0.18)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDualBrandGroundShadowTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackRgbaTexture(120, 90, 180, 160);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackRgbaTexture(120, 90, 180, 160);
  }

  ctx.clearRect(0, 0, 512, 256);
  const leftGlow = ctx.createRadialGradient(178, 128, 8, 178, 128, 130);
  leftGlow.addColorStop(0, 'rgba(130, 240, 32, 0.72)');
  leftGlow.addColorStop(0.55, 'rgba(42, 118, 18, 0.34)');
  leftGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, 512, 256);

  const rightGlow = ctx.createRadialGradient(334, 128, 8, 334, 128, 134);
  rightGlow.addColorStop(0, 'rgba(164, 72, 255, 0.74)');
  rightGlow.addColorStop(0.55, 'rgba(65, 28, 148, 0.36)');
  rightGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackRgbaTexture(255, 255, 255, 255);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackRgbaTexture(255, 255, 255, 255);
  }
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHeroCubeShaderMaterial(
  palette: (typeof HERO_CUBE_PALETTES)[keyof typeof HERO_CUBE_PALETTES],
  cubeSize: number,
  lightDir: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HERO_CUBE_VERT,
    fragmentShader: HERO_CUBE_FRAG,
    toneMapped: false,
    uniforms: {
      uLight: { value: hexToSrgbVec3(palette.light) },
      uDark: { value: hexToSrgbVec3(palette.dark) },
      uCore: { value: hexToSrgbVec3(palette.core) },
      uRimA: { value: hexToSrgbVec3(palette.rimA) },
      uRimB: { value: hexToSrgbVec3(palette.rimB) },
      uLightDir: { value: lightDir.clone().normalize() },
      uHalf: { value: cubeSize * 0.5 },
      uPulse: { value: 0.0 },
    },
  });
}

function attachLogoDecalsToCube(
  cubeMesh: THREE.Mesh,
  tex: THREE.Texture,
  decalSize: number,
  halfCube: number,
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    opacity: 1,
  });
  const planeGeo = new THREE.PlaneGeometry(decalSize, decalSize);

  const frontDecal = new THREE.Mesh(planeGeo, mat);
  frontDecal.position.z = halfCube + 0.004;
  cubeMesh.add(frontDecal);

  const backDecal = new THREE.Mesh(planeGeo, mat);
  backDecal.position.z = -(halfCube + 0.004);
  backDecal.rotation.y = Math.PI;
  cubeMesh.add(backDecal);

  return mat;
}

/**
 * Builds the CoinGecko × Solana West Plaza Hero Cubes Monument (`WestPlazaHeroCubesMonument3D`)
 * with exact bevelled neon-rim cubes, procedural CoinGecko + Solana emblems, and a smooth
 * illuminated glowing ring encircling them on the plaza deck.
 */
export function buildWestPlazaHeroCubesMonument(
  opts: BuildWestPlazaHeroCubesOptions,
): WestPlazaHeroCubesMonumentHandle {
  const {
    localX,
    localY,
    localZ,
    rotY,
    ringRadiusM,
    cubeSizeM,
    cubeCornerRadiusM,
    cubesHoverCenterY,
  } = WEST_PLAZA_HERO_CUBES_LAYOUT;

  const root = new THREE.Group();
  root.name = 'WestPlazaHeroCubesMonument3D';
  root.position.set(localX, localY, localZ);
  root.rotation.y = rotY;
  opts.westPlantGroup.add(root);

  // 1. Sleek dark metallic ring inlay anchoring the glowing circle on bright cream plaza pavers
  const baseCollarMat = new THREE.MeshStandardMaterial({
    color: 0x161926,
    roughness: 0.34,
    metalness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const baseRingInlay = new THREE.Mesh(
    new THREE.RingGeometry(ringRadiusM - 0.16, ringRadiusM + 0.16, 96),
    baseCollarMat,
  );
  baseRingInlay.rotation.x = -Math.PI / 2;
  baseRingInlay.position.y = 0.015;
  baseRingInlay.receiveShadow = true;
  baseRingInlay.name = 'HeroCubesRingBaseInlay';
  root.add(baseRingInlay);

  const outerBezelMat = new THREE.MeshStandardMaterial({
    color: 0x262c42,
    roughness: 0.24,
    metalness: 0.86,
  });
  const outerBezelTorus = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadiusM + 0.145, 0.024, 14, 96),
    outerBezelMat,
  );
  outerBezelTorus.rotation.x = Math.PI / 2;
  outerBezelTorus.scale.set(1, 1, 0.45);
  outerBezelTorus.position.y = 0.022;
  outerBezelTorus.name = 'HeroCubesOuterBezelRim';
  root.add(outerBezelTorus);

  // 2. Smooth glowing floor halo disk + primary luminous torus ring
  const glowFloorMat = new THREE.ShaderMaterial({
    vertexShader: GLOW_FLOOR_RING_VERT,
    fragmentShader: GLOW_FLOOR_RING_FRAG,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uRingRadius: { value: ringRadiusM },
      uNightBoost: { value: 0 },
    },
  });
  const glowFloorDisk = new THREE.Mesh(
    new THREE.RingGeometry(0.32, ringRadiusM + 0.9, 128),
    glowFloorMat,
  );
  glowFloorDisk.rotation.x = -Math.PI / 2;
  glowFloorDisk.position.y = 0.028;
  glowFloorDisk.renderOrder = 3;
  glowFloorDisk.name = 'HeroCubesSmoothGlowingFloorRing';
  root.add(glowFloorDisk);

  const groundTorusMat = new THREE.ShaderMaterial({
    vertexShader: LUMINOUS_TORUS_VERT,
    fragmentShader: LUMINOUS_TORUS_FRAG,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uOpacity: { value: 0.96 },
      uSpeed: { value: 0.09 },
    },
  });
  const groundLuminousTorus = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadiusM, 0.034, 24, 128),
    groundTorusMat,
  );
  groundLuminousTorus.rotation.x = Math.PI / 2;
  groundLuminousTorus.position.y = 0.062;
  groundLuminousTorus.renderOrder = 4;
  groundLuminousTorus.name = 'HeroCubesPrimaryGlowingRing';
  root.add(groundLuminousTorus);

  // Delicate elevated orbital energy ring framing the hovering cubes in 3D space
  const orbitTorusMat = new THREE.ShaderMaterial({
    vertexShader: LUMINOUS_TORUS_VERT,
    fragmentShader: LUMINOUS_TORUS_FRAG,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uOpacity: { value: 0.56 },
      uSpeed: { value: -0.14 },
    },
  });
  const orbitRingPivot = new THREE.Group();
  orbitRingPivot.position.y = cubesHoverCenterY - 0.05;
  orbitRingPivot.name = 'HeroCubesOrbitalGlowRingPivot';
  root.add(orbitRingPivot);

  const orbitLuminousTorus = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadiusM * 0.92, 0.015, 16, 128),
    orbitTorusMat,
  );
  orbitLuminousTorus.rotation.x = Math.PI / 2 + 0.18;
  orbitLuminousTorus.renderOrder = 5;
  orbitRingPivot.add(orbitLuminousTorus);

  // 3. Dual-toned floor reflection / shadow beneath the floating cubes
  const shadowTex = createDualBrandGroundShadowTexture();
  const groundShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundShadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.85), groundShadowMat);
  groundShadowMesh.rotation.x = -Math.PI / 2;
  groundShadowMesh.position.y = 0.035;
  groundShadowMesh.renderOrder = 3;
  groundShadowMesh.name = 'HeroCubesDualBrandGroundGlow';
  root.add(groundShadowMesh);

  // 4. Two Hero Cubes (CoinGecko Lime + Solana Violet/Cyan/Magenta)
  const cubesPivot = new THREE.Group();
  cubesPivot.position.y = cubesHoverCenterY;
  cubesPivot.name = 'HeroCubesPairPivot';
  root.add(cubesPivot);

  const cubeGeo = createRoundedHeroCubeGeometry(cubeSizeM, cubeCornerRadiusM, 8);
  const keyLightDir = new THREE.Vector3(-0.35, 0.85, 0.55).normalize();

  const greenMat = makeHeroCubeShaderMaterial(HERO_CUBE_PALETTES.green, cubeSizeM, keyLightDir);
  const purpleMat = makeHeroCubeShaderMaterial(HERO_CUBE_PALETTES.purple, cubeSizeM, keyLightDir);

  const greenCube = new THREE.Mesh(cubeGeo, greenMat);
  greenCube.name = 'CoinGeckoHeroCube';
  greenCube.castShadow = !opts.isSoftwareGl;
  cubesPivot.add(greenCube);

  const purpleCube = new THREE.Mesh(cubeGeo, purpleMat);
  purpleCube.name = 'SolanaHeroCube';
  purpleCube.castShadow = !opts.isSoftwareGl;
  cubesPivot.add(purpleCube);

  const geckoTex = createCoinGeckoSymbolTexture(512);
  const solanaTex = createSolanaSymbolTexture(512);
  const greenLogoMat = attachLogoDecalsToCube(greenCube, geckoTex, cubeSizeM * 0.64, cubeSizeM * 0.5);
  const purpleLogoMat = attachLogoDecalsToCube(purpleCube, solanaTex, cubeSizeM * 0.6, cubeSizeM * 0.5);

  const haloGMat = new THREE.SpriteMaterial({
    map: createSoftHaloTexture('rgba(150,255,40,0.44)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    opacity: 0.34,
  });
  const haloG = new THREE.Sprite(haloGMat);
  haloG.scale.set(2.85, 2.85, 1);
  haloG.renderOrder = 4;
  cubesPivot.add(haloG);

  const haloPMat = new THREE.SpriteMaterial({
    map: createSoftHaloTexture('rgba(170,70,255,0.46)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    opacity: 0.34,
  });
  const haloP = new THREE.Sprite(haloPMat);
  haloP.scale.set(2.85, 2.85, 1);
  haloP.renderOrder = 4;
  cubesPivot.add(haloP);

  // 5. Rising luminous stardust motes around the glowing ring
  const MOTE_COUNT = 28;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteColors = new Float32Array(MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(MOTE_COUNT * 3);
  const paletteRgb: readonly [number, number, number][] = [
    [0.72, 0.95, 0.14],
    [0.27, 0.95, 1.0],
    [0.64, 0.36, 1.0],
    [1.0, 0.32, 0.94],
  ];
  for (let i = 0; i < MOTE_COUNT; i++) {
    const a0 = (i / MOTE_COUNT) * Math.PI * 2 + (i % 3) * 0.19;
    const speed = 0.22 + (i % 5) * 0.055;
    const phase = (i * 0.37) % 1;
    moteSeeds[i * 3] = a0;
    moteSeeds[i * 3 + 1] = speed;
    moteSeeds[i * 3 + 2] = phase;

    const r = ringRadiusM * (0.86 + (i % 4) * 0.05);
    motePositions[i * 3] = Math.cos(a0) * r;
    motePositions[i * 3 + 1] = 0.12 + phase * 2.8;
    motePositions[i * 3 + 2] = Math.sin(a0) * r;

    const col = paletteRgb[i % paletteRgb.length];
    moteColors[i * 3] = col[0];
    moteColors[i * 3 + 1] = col[1];
    moteColors[i * 3 + 2] = col[2];
  }
  const moteGeo = new THREE.BufferGeometry();
  const motePosAttr = new THREE.BufferAttribute(motePositions, 3);
  moteGeo.setAttribute('position', motePosAttr);
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.13,
    map: createSoftParticleTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    sizeAttenuation: true,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 5;
  motePoints.name = 'HeroCubesLuminousMotes';
  root.add(motePoints);

  // 6. Exact rest pose & magnetic floating animation state (zero GC per frame)
  const scaleFactor = cubeSizeM / 1.6;
  const REST_G_POS = { x: -0.8 * scaleFactor, y: 0.14 * scaleFactor, z: 0 };
  const REST_G_ROT = { x: 0.48, y: -0.74, z: 0.14 };
  const REST_P_POS = { x: 0.82 * scaleFactor, y: -0.12 * scaleFactor, z: 0.3 * scaleFactor };
  const REST_P_ROT = { x: 0.42, y: 0.7, z: -0.12 };

  let manualSplitTimer = 0;
  let lastTimeSec = -1;

  greenCube.position.set(REST_G_POS.x, REST_G_POS.y, REST_G_POS.z);
  greenCube.rotation.set(REST_G_ROT.x, REST_G_ROT.y, REST_G_ROT.z);
  purpleCube.position.set(REST_P_POS.x, REST_P_POS.y, REST_P_POS.z);
  purpleCube.rotation.set(REST_P_ROT.x, REST_P_ROT.y, REST_P_ROT.z);
  haloG.position.set(REST_G_POS.x - 0.1, REST_G_POS.y, -0.55);
  haloP.position.set(REST_P_POS.x + 0.1, REST_P_POS.y, -0.55);

  const triggerMagneticSplit = () => {
    manualSplitTimer = 2.4;
  };

  const update = (timeSec: number, nightFactor01 = 0, duskDawnFactor01 = 0) => {
    const dt = lastTimeSec >= 0 ? Math.min(0.05, Math.max(0, timeSec - lastTimeSec)) : 0.016;
    lastTimeSec = timeSec;
    if (manualSplitTimer > 0) {
      manualSplitTimer = Math.max(0, manualSplitTimer - dt);
    }

    const cycleT = timeSec % 11.0;
    let apart01 = 0;
    let pulse01 = 0;
    if (manualSplitTimer > 0) {
      const mNorm = 1 - manualSplitTimer / 2.4;
      apart01 = mNorm < 0.72 ? Math.sin((mNorm / 0.72) * Math.PI) * 0.95 : 0;
      pulse01 = mNorm >= 0.72 ? Math.exp(-((mNorm - 0.72) * 14.0)) : 0;
    } else if (cycleT > 8.6 && cycleT < 10.1) {
      const u = (cycleT - 8.6) / 1.5;
      apart01 = Math.sin(u * Math.PI) * 0.42;
    } else if (cycleT >= 10.1 && cycleT < 10.95) {
      const u = (cycleT - 10.1) / 0.85;
      pulse01 = Math.exp(-u * 4.5) * 0.85;
    }

    const splitOffset = apart01 * 0.46;
    const splitSpin = apart01 * 0.34;

    const bobG = Math.sin(timeSec * 1.15) * 0.055;
    const swayG = Math.sin(timeSec * 0.5) * 0.05;
    greenCube.position.set(
      REST_G_POS.x - splitOffset,
      REST_G_POS.y + bobG + apart01 * 0.08,
      REST_G_POS.z,
    );
    greenCube.rotation.set(
      REST_G_ROT.x + splitSpin * 0.4,
      REST_G_ROT.y + swayG - splitSpin,
      REST_G_ROT.z + splitSpin * 0.25,
    );

    const bobP = Math.sin(timeSec * 1.15 + 1.9) * 0.055;
    const swayP = Math.sin(timeSec * 0.5 + 1.9) * 0.05;
    purpleCube.position.set(
      REST_P_POS.x + splitOffset,
      REST_P_POS.y + bobP - apart01 * 0.06,
      REST_P_POS.z,
    );
    purpleCube.rotation.set(
      REST_P_ROT.x - splitSpin * 0.35,
      REST_P_ROT.y + swayP + splitSpin,
      REST_P_ROT.z - splitSpin * 0.2,
    );

    cubesPivot.rotation.y = Math.sin(timeSec * 0.28) * 0.08;

    const logoOpacity = Math.max(0.45, 1.0 - apart01 * 0.55);
    greenLogoMat.opacity = logoOpacity;
    purpleLogoMat.opacity = logoOpacity;

    const nightBoost = Math.min(1, Math.max(nightFactor01, duskDawnFactor01 * 0.72));

    greenMat.uniforms.uPulse.value = pulse01;
    purpleMat.uniforms.uPulse.value = pulse01;

    haloG.position.set(greenCube.position.x - 0.1, greenCube.position.y, -0.55);
    haloP.position.set(purpleCube.position.x + 0.1, purpleCube.position.y, -0.55);
    const haloOpacity = 0.28 + nightBoost * 0.22 + pulse01 * 0.26;
    haloGMat.opacity = haloOpacity;
    haloPMat.opacity = haloOpacity;

    groundShadowMat.opacity = (0.54 + nightBoost * 0.24) * (1 - apart01 * 0.35);
    groundShadowMesh.scale.set(1 + apart01 * 0.32, 1, 1);

    glowFloorMat.uniforms.uTime.value = timeSec;
    glowFloorMat.uniforms.uPulse.value = pulse01;
    glowFloorMat.uniforms.uNightBoost.value = nightBoost;

    groundTorusMat.uniforms.uTime.value = timeSec;
    groundTorusMat.uniforms.uPulse.value = pulse01;
    groundTorusMat.uniforms.uOpacity.value = 0.9 + nightBoost * 0.08;

    orbitTorusMat.uniforms.uTime.value = timeSec;
    orbitTorusMat.uniforms.uPulse.value = pulse01;
    orbitTorusMat.uniforms.uOpacity.value = 0.42 + nightBoost * 0.3 + pulse01 * 0.2;
    orbitRingPivot.rotation.y = timeSec * 0.32;
    orbitRingPivot.position.y = cubesHoverCenterY - 0.05 + Math.sin(timeSec * 0.9) * 0.06;

    const arr = motePosAttr.array as Float32Array;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const a0 = moteSeeds[i * 3];
      const speed = moteSeeds[i * 3 + 1];
      const phase = moteSeeds[i * 3 + 2];
      const life = (phase + timeSec * speed) % 1.0;
      const angle = a0 + timeSec * 0.24;
      const r = ringRadiusM * (0.9 + Math.sin(timeSec * 0.8 + i) * 0.07);
      arr[i * 3] = Math.cos(angle) * r;
      arr[i * 3 + 1] = 0.08 + life * 2.95;
      arr[i * 3 + 2] = Math.sin(angle) * r;
    }
    motePosAttr.needsUpdate = true;
    moteMat.opacity = 0.62 + nightBoost * 0.28 + pulse01 * 0.1;
  };

  return {
    group: root,
    update,
    triggerMagneticSplit,
  };
}
