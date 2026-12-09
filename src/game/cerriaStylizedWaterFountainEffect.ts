import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface FountainStreamArcSpec {
  rStart: number;
  yStart: number;
  rEnd: number;
  yEnd: number;
  apexBoost: number;
  angleRad: number;
  baseRadius: number;
  segments?: number;
}

export interface FountainSplashRingSpec {
  innerR: number;
  outerR: number;
  y: number;
  spokeCount: number;
  spokePhase?: number;
}

export interface StylizedWaterFountainOptions {
  /** Center position of the fountain in local/world space (default [0, 0, 0]). */
  position?: readonly [number, number, number];
  /** Parabolic water stream arcs (upper crown jets + tier cascade spouts). */
  streams: readonly FountainStreamArcSpec[];
  /** Base Y and height of the central vertical crown jet plume. */
  plume: {
    yBase: number;
    height: number;
    baseRadius: number;
  };
  /** Impact splash & ripple ring surfaces slightly above each basin pool. */
  splashRings: readonly FountainSplashRingSpec[];
  /** Number of GPU-animated ballistic water spray & splash droplets (default 96). */
  dropletCount?: number;
  /** Deterministic RNG seed (default 4096). */
  seed?: number;
}

export interface StylizedWaterFountainHandle {
  group: THREE.Group;
  streamsMesh: THREE.Mesh;
  plumeOuterMesh: THREE.Mesh;
  plumeInnerMesh: THREE.Mesh;
  splashRingsMesh: THREE.Mesh;
  dropletsPoints: THREE.Points;
  update: (timeSec: number, nightFactor?: number) => void;
  dispose: () => void;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds an open, gravity-flared parabolic water stream tube along a Catmull-Rom arc
 * with normalized UVs (`uv.x` around circumference, `uv.y` = 0 at spout -> 1 at splash)
 * and a `aStreamSeed` attribute for independent stream turbulence.
 */
function createGravityWaterStreamGeometry(
  spec: FountainStreamArcSpec,
  streamSeed: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  const segs = Math.max(8, spec.segments ?? 14);
  const cosA = Math.cos(spec.angleRad);
  const sinA = Math.sin(spec.angleRad);

  const curvePts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = spec.rStart + (spec.rEnd - spec.rStart) * t;
    const linearY = spec.yStart + (spec.yEnd - spec.yStart) * t;
    // Gravity parabola feels more physical than pure sine: faster acceleration downward
    const arcY = linearY + Math.sin(t * Math.PI) * spec.apexBoost;
    curvePts.push(new THREE.Vector3(cosA * r, arcY, sinA * r));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const seeds: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const center = curve.getPointAt(t);
    curve.getTangentAt(t, tangent).normalize();

    const refAxis = Math.abs(tangent.dot(up)) > 0.94 ? altUp : up;
    side.crossVectors(tangent, refAxis).normalize();
    binormal.crossVectors(side, tangent).normalize();

    // Stream starts tight at the brass/stone spout and naturally flares/aerates as it falls
    const radiusScale = 0.66 + 0.72 * Math.pow(t, 0.85);
    const rTube = spec.baseRadius * radiusScale;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      const nx = side.x * c + binormal.x * s;
      const ny = side.y * c + binormal.y * s;
      const nz = side.z * c + binormal.z * s;

      positions.push(center.x + nx * rTube, center.y + ny * rTube, center.z + nz * rTube);
      normals.push(nx, ny, nz);
      uvs.push(u, t);
      seeds.push(streamSeed);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aStreamSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an open-ended feathered spray column LatheGeometry where the top flares
 * softly into misty dispersion instead of pinching to a hard solid cone spike.
 */
function createWaterPlumeGeometry(
  baseRadius: number,
  height: number,
  flareFactor: number,
  radialSegments = 20,
  heightSegments = 18,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= heightSegments; i++) {
    const t = i / heightSegments;
    // Narrow jet exiting nozzle, swelling smoothly mid-air, fanning into mist toward apex
    const coreSwell = 0.44 + 0.72 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.75);
    const upperMistFan = 1.0 + flareFactor * Math.pow(Math.max(0, t - 0.35) / 0.65, 1.35);
    const r = Math.max(0.02, baseRadius * coreSwell * upperMistFan);
    pts.push(new THREE.Vector2(r, t * height));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const u = (Math.atan2(z, x) + Math.PI) / (Math.PI * 2);
    const v = Math.min(1, Math.max(0, y / Math.max(0.001, height)));
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an annular splash-boil ring geometry carrying polar & spoke attributes
 * so impact foam clusters accurately beneath each falling water arc.
 */
function createSplashRingGeometry(
  spec: FountainSplashRingSpec,
  angularSegments = 48,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const ringMeta: number[] = []; // [radialNorm, angleRad, spokeCount, spokePhase]
  const indices: number[] = [];

  const rings = 3; // inner, mid, outer radial subdivisions for smooth fade
  const spokePhase = spec.spokePhase ?? 0;

  for (let rIdx = 0; rIdx <= rings; rIdx++) {
    const rt = rIdx / rings;
    const radius = spec.innerR + (spec.outerR - spec.innerR) * rt;
    for (let aIdx = 0; aIdx <= angularSegments; aIdx++) {
      const at = aIdx / angularSegments;
      const angle = at * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, spec.y, Math.sin(angle) * radius);
      normals.push(0, 1, 0);
      uvs.push(at, rt);
      ringMeta.push(rt, angle, spec.spokeCount, spokePhase);
    }
  }

  const stride = angularSegments + 1;
  for (let rIdx = 0; rIdx < rings; rIdx++) {
    for (let aIdx = 0; aIdx < angularSegments; aIdx++) {
      const a = rIdx * stride + aIdx;
      const b = (rIdx + 1) * stride + aIdx;
      const c = (rIdx + 1) * stride + (aIdx + 1);
      const d = rIdx * stride + (aIdx + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aRingMeta', new THREE.Float32BufferAttribute(ringMeta, 4));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

const WATER_GLSL_NOISE = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float tileNoise(vec2 p, float periodX) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float ix0 = mod(i.x, periodX);
    float ix1 = mod(i.x + 1.0, periodX);
    float a = hash21(vec2(ix0, i.y));
    float b = hash21(vec2(ix1, i.y));
    float c = hash21(vec2(ix0, i.y + 1.0));
    float d = hash21(vec2(ix1, i.y + 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float tileFbm(vec2 p, float periodX) {
    float sum = 0.0;
    float amp = 0.54;
    sum += amp * tileNoise(p, periodX);
    p *= 2.0;
    periodX *= 2.0;
    amp *= 0.5;
    sum += amp * tileNoise(p, periodX);
    p *= 2.0;
    periodX *= 2.0;
    amp *= 0.5;
    sum += amp * tileNoise(p, periodX);
    return sum;
  }
`;

const CASCADE_STREAM_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  attribute float aStreamSeed;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vSeed;

  void main() {
    vUv = uv;
    vSeed = aStreamSeed;

    vec3 pos = position;
    // Aerodynamic wave flutter increases naturally along fall (0 at spout -> soft ripple at landing)
    float flutterMask = smoothstep(0.06, 0.92, uv.y);
    float waveA = sin(uv.y * 14.0 - uTime * 11.5 + aStreamSeed * 6.28318);
    float waveB = cos(uv.y * 23.0 - uTime * 16.0 + uv.x * 6.28318);
    pos += normal * ((waveA * 0.011 + waveB * 0.006) * flutterMask);

    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CASCADE_STREAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vSeed;

  ${WATER_GLSL_NOISE}

  void main() {
    // High-speed downward-rushing water filaments & aerated foam ribbons
    vec2 flowUv1 = vec2(vUv.x * 4.0 + vSeed * 2.0, vUv.y * 3.6 - uTime * 3.45 + vSeed * 5.0);
    float ribbon1 = tileFbm(flowUv1, 4.0);

    vec2 flowUv2 = vec2(vUv.x * 8.0, vUv.y * 6.8 - uTime * 5.20 - vSeed * 3.0);
    float bubbles = tileFbm(flowUv2, 8.0);

    float streamDensity = ribbon1 * 0.62 + bubbles * 0.38;

    // Aerated breakup increases toward bottom impact so streams look feathery instead of solid tubes
    float breakupThresh = mix(0.16, 0.44, pow(vUv.y, 1.15));
    float filamentMask = smoothstep(breakupThresh - 0.16, breakupThresh + 0.18, streamDensity);

    // Soften silhouette edges via view-normal facing
    float facing = abs(normalize(vNormalView).z);
    float edgeSoft = smoothstep(0.04, 0.48, facing);
    float rimGlint = pow(1.0 - facing, 2.2);

    float endFade = smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
    float alpha = (0.28 + 0.64 * filamentMask) * (0.38 + 0.62 * edgeSoft) * endFade;
    if (alpha < 0.02) discard;

    // Clear turquoise-aqua water core laced with aerated white spray foam & crisp highlights
    vec3 cDeepAqua = vec3(0.42, 0.84, 0.94);
    vec3 cSkyAqua  = vec3(0.76, 0.96, 1.00);
    vec3 cWhiteFoam = vec3(0.98, 1.00, 1.00);

    float foamAmount = smoothstep(0.42, 0.78, streamDensity + vUv.y * 0.16);
    vec3 col = mix(cDeepAqua, cSkyAqua, 0.45 + 0.55 * facing);
    col = mix(col, cWhiteFoam, clamp(foamAmount * 0.82 + rimGlint * 0.45, 0.0, 1.0));

    // Subtle warm/moonlit plaza ambience at night
    vec3 nightTint = vec3(0.84, 0.92, 1.05);
    col = mix(col, col * nightTint, 0.55 * uNightFactor);

    gl_FragColor = vec4(col, clamp(alpha * 0.88, 0.0, 0.92));
  }
`;

const PLUME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  uniform float uBaseRadius;
  uniform float uFlutterScale;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vPulse;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float hMask = smoothstep(0.05, 0.95, uv.y);
    float angle = uv.x * 6.2831853;

    // Surging upward water pressure pulses & feathery top sway
    float surge = sin(uv.y * 7.5 - uTime * 9.8 + angle * 2.0);
    float mistFlutter = cos(uv.y * 12.0 - uTime * 13.5 - angle * 3.0);

    float swayAmp = uBaseRadius * 0.28 * hMask * uFlutterScale;
    pos.x += (surge * 0.55 + sin(uTime * 3.1 + uv.y * 2.5) * 0.35) * swayAmp;
    pos.z += (mistFlutter * 0.55 + cos(uTime * 2.7 + uv.y * 2.2) * 0.35) * swayAmp;

    float radialBreath = 1.0 + (0.14 * surge + 0.08 * mistFlutter) * hMask;
    pos.xz *= radialBreath;
    pos.y += surge * uHeight * 0.045 * hMask;

    vPulse = surge;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PLUME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;
  uniform float uIsInnerCore;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vPulse;

  ${WATER_GLSL_NOISE}

  void main() {
    // Rapid upward-shooting aerated jet striations
    float speed = mix(3.8, 5.2, uIsInnerCore);
    vec2 jetUv1 = vec2(vUv.x * 6.0, vUv.y * 3.0 - uTime * speed);
    float n1 = tileFbm(jetUv1, 6.0);

    vec2 jetUv2 = vec2(vUv.x * 10.0 + sin(vUv.y * 5.0 - uTime * 4.5) * 0.18, vUv.y * 5.2 - uTime * (speed * 1.45));
    float n2 = tileFbm(jetUv2, 10.0);

    float spray = n1 * 0.58 + n2 * 0.42;

    // Concentrated pressurized jet at base (vUv.y=0) -> breaks into feathery droplets & mist near apex (vUv.y->1)
    float baseSolid = smoothstep(0.0, 0.06, vUv.y);
    float tipDissolve = 1.0 - smoothstep(0.32, 0.98, vUv.y);
    float threshold = mix(0.14, 0.72, pow(vUv.y, 1.08));
    float mistErode = smoothstep(threshold - 0.16, threshold + 0.14, spray + tipDissolve * 0.38);

    float facing = abs(normalize(vNormalView).z);
    float rimSoft = smoothstep(0.06, 0.52, facing);
    float rimGlint = pow(1.0 - facing, 2.0);

    float alpha = mistErode * baseSolid * (0.42 + 0.58 * rimSoft) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
    if (alpha < 0.02) discard;

    vec3 cJetAqua  = vec3(0.46, 0.87, 0.96);
    vec3 cMistCyan = vec3(0.80, 0.97, 1.00);
    vec3 cFoamTop  = vec3(1.00, 1.00, 1.00);

    float foamMix = clamp(vUv.y * 0.55 + spray * 0.55 + uIsInnerCore * 0.35 + vPulse * 0.08, 0.0, 1.0);
    vec3 col = mix(cJetAqua, cMistCyan, smoothstep(0.15, 0.55, foamMix));
    col = mix(col, cFoamTop, smoothstep(0.48, 0.88, foamMix + rimGlint * 0.3));
    col *= (1.0 + 0.12 * (1.0 - uNightFactor));

    float outAlpha = clamp(alpha * mix(0.86, 0.72, uIsInnerCore), 0.0, 0.94);
    gl_FragColor = vec4(col, outAlpha);
  }
`;

const SPLASH_RING_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aRingMeta; // x=radialNorm, y=angleRad, z=spokeCount, w=spokePhase

  varying vec4 vRingMeta;
  varying vec2 vUv;

  void main() {
    vRingMeta = aRingMeta;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPLASH_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  varying vec4 vRingMeta;
  varying vec2 vUv;

  ${WATER_GLSL_NOISE}

  void main() {
    float rNorm = vRingMeta.x;
    float angle = vRingMeta.y;
    float spokeCount = vRingMeta.z;
    float spokePhase = vRingMeta.w;

    // Soft radial fade at inner & outer limits so there are zero hard ring lines
    float radialEnv = smoothstep(0.0, 0.28, rNorm) * (1.0 - smoothstep(0.55, 1.0, rNorm));

    // Expanding concentric impact ripples
    float rippleWave = 0.5 + 0.5 * sin(rNorm * 18.0 - uTime * 7.2 + spokePhase);
    float rippleSharp = pow(rippleWave, 2.2);

    // Localized frothy splash boils at each falling stream azimuth
    float spokeMatch = 0.5 + 0.5 * cos(angle * spokeCount - spokePhase * spokeCount);
    float splashZone = pow(spokeMatch, 3.0);

    float boilNoise = vnoise(vec2(cos(angle) * 4.5, sin(angle) * 4.5) * (1.2 + rNorm) + vec2(uTime * 1.8, -uTime * 1.4));
    float froth = clamp(radialEnv * (0.28 * rippleSharp + 0.85 * splashZone * (0.45 + 0.55 * boilNoise)), 0.0, 1.0);
    if (froth < 0.02) discard;

    vec3 cRipple = vec3(0.74, 0.95, 1.00);
    vec3 cFoam   = vec3(0.99, 1.00, 1.00);
    vec3 col = mix(cRipple, cFoam, smoothstep(0.28, 0.72, froth));
    col *= (1.0 - 0.14 * uNightFactor);

    gl_FragColor = vec4(col, clamp(froth * 0.78, 0.0, 0.85));
  }
`;

const DROPLETS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  attribute vec3 aOrigin;
  attribute vec3 aVelocity;
  attribute float aSeed;
  attribute float aSpeed;
  attribute float aSize;

  varying float vLife;
  varying float vSeed;
  varying float vNightFactor;

  void main() {
    float life = fract(uTime * aSpeed + aSeed);
    vLife = life;
    vSeed = aSeed;
    vNightFactor = uNightFactor;

    // Real ballistic gravity integration in vertex shader (zero CPU cost)
    float tSec = life / max(0.25, aSpeed);
    float g = 7.4;
    vec3 pos = aOrigin + aVelocity * tSec + vec3(0.0, -0.5 * g * tSec * tSec, 0.0);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float lifeFade = smoothstep(0.0, 0.10, life) * (1.0 - smoothstep(0.75, 1.0, life));
    float perspectiveScale = 230.0 / max(1.5, -mvPosition.z);
    gl_PointSize = clamp(aSize * (0.55 + 0.45 * lifeFade) * perspectiveScale, 1.5, 20.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DROPLETS_FRAGMENT_SHADER = /* glsl */ `
  varying float vLife;
  varying float vSeed;
  varying float vNightFactor;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    // Crisp glassy water bead with off-center specular glint
    float body = smoothstep(0.5, 0.12, d);
    float glint = smoothstep(0.24, 0.02, length(p - vec2(-0.11, -0.11)));
    float lifeAlpha = smoothstep(0.0, 0.08, vLife) * (1.0 - smoothstep(0.72, 1.0, vLife));
    float shimmer = 0.78 + 0.22 * sin(vLife * 18.0 + vSeed * 30.0);

    vec3 cAqua = vec3(0.68, 0.94, 1.00);
    vec3 cSparkle = vec3(1.00, 1.00, 1.00);
    vec3 col = mix(cAqua, cSparkle, clamp(glint * 0.9 + body * 0.35, 0.0, 1.0));
    col *= (1.0 - 0.15 * vNightFactor);

    float alpha = body * lifeAlpha * shimmer * 0.88;
    gl_FragColor = vec4(col, alpha);
  }
`;

const noopRaycast = () => {};

/**
 * Builds a lightweight multi-layer GPU-animated GLSL water fountain cascade & plume system
 * (flared turbulent falling streams, aerated crown plume, impact splash boils, and
 * ballistic spray droplets) requiring zero extra PointLights and zero post-processing bloom.
 */
export function createStylizedWaterFountainEffect(
  options: StylizedWaterFountainOptions,
): StylizedWaterFountainHandle {
  const {
    position = [0, 0, 0],
    streams,
    plume,
    splashRings,
    dropletCount = 96,
    seed = 4096,
  } = options;

  const group = new THREE.Group();
  group.name = 'StylizedWaterFountainEffect';
  group.position.set(position[0], position[1], position[2]);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const uTime = { value: 0 };
  const uNightFactor = { value: 0 };

  // 1. Flared Parabolic Falling Water Streams (1 merged draw call)
  const rng = createMulberry32(seed);
  const streamGeos = streams.map((s) => createGravityWaterStreamGeometry(s, rng(), 8));
  const mergedStreamsGeo = trackGeo(mergeGeometries(streamGeos, false));
  streamGeos.forEach((g) => g.dispose());

  const streamsMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: { uTime, uNightFactor },
      vertexShader: CASCADE_STREAM_VERTEX_SHADER,
      fragmentShader: CASCADE_STREAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  const streamsMesh = new THREE.Mesh(mergedStreamsGeo, streamsMat);
  streamsMesh.name = 'StylizedFountainCascadeStreams';
  streamsMesh.renderOrder = 3;
  streamsMesh.raycast = noopRaycast;
  group.add(streamsMesh);

  // 2. Central Crown Water Plume (Outer frothy mist veil + Inner pressurized core)
  const plumeOuterGeo = trackGeo(
    createWaterPlumeGeometry(plume.baseRadius, plume.height, 1.45, 20, 18),
  );
  const plumeOuterMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uNightFactor,
        uHeight: { value: plume.height },
        uBaseRadius: { value: plume.baseRadius },
        uFlutterScale: { value: 1.0 },
        uIsInnerCore: { value: 0.0 },
      },
      vertexShader: PLUME_VERTEX_SHADER,
      fragmentShader: PLUME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  const plumeOuterMesh = new THREE.Mesh(plumeOuterGeo, plumeOuterMat);
  plumeOuterMesh.name = 'StylizedFountainCrownPlumeOuter';
  plumeOuterMesh.position.set(0, plume.yBase, 0);
  plumeOuterMesh.renderOrder = 3;
  plumeOuterMesh.raycast = noopRaycast;
  group.add(plumeOuterMesh);

  const plumeInnerGeo = trackGeo(
    createWaterPlumeGeometry(plume.baseRadius * 0.56, plume.height * 0.88, 0.72, 16, 14),
  );
  const plumeInnerMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uNightFactor,
        uHeight: { value: plume.height * 0.88 },
        uBaseRadius: { value: plume.baseRadius * 0.56 },
        uFlutterScale: { value: 0.65 },
        uIsInnerCore: { value: 1.0 },
      },
      vertexShader: PLUME_VERTEX_SHADER,
      fragmentShader: PLUME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const plumeInnerMesh = new THREE.Mesh(plumeInnerGeo, plumeInnerMat);
  plumeInnerMesh.name = 'StylizedFountainCrownPlumeInner';
  plumeInnerMesh.position.set(0, plume.yBase, 0);
  plumeInnerMesh.renderOrder = 4;
  plumeInnerMesh.raycast = noopRaycast;
  group.add(plumeInnerMesh);

  // 3. Azimuth-Matched Splash Boil & Expanding Ripple Rings (1 merged draw call)
  const ringGeos = splashRings.map((ring) => createSplashRingGeometry(ring, 48));
  const mergedRingsGeo = trackGeo(mergeGeometries(ringGeos, false));
  ringGeos.forEach((g) => g.dispose());

  const splashRingMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: { uTime, uNightFactor },
      vertexShader: SPLASH_RING_VERTEX_SHADER,
      fragmentShader: SPLASH_RING_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const splashRingsMesh = new THREE.Mesh(mergedRingsGeo, splashRingMat);
  splashRingsMesh.name = 'StylizedFountainSplashRings';
  splashRingsMesh.renderOrder = 4;
  splashRingsMesh.raycast = noopRaycast;
  group.add(splashRingsMesh);

  // 4. GPU-Driven Ballistic Crown Spray & Basin Impact Droplets (1 THREE.Points draw call)
  const positions = new Float32Array(dropletCount * 3);
  const origins = new Float32Array(dropletCount * 3);
  const velocities = new Float32Array(dropletCount * 3);
  const aSeed = new Float32Array(dropletCount);
  const aSpeed = new Float32Array(dropletCount);
  const aSize = new Float32Array(dropletCount);

  const crownSprayCount = Math.floor(dropletCount * 0.45);
  for (let i = 0; i < dropletCount; i++) {
    aSeed[i] = i / dropletCount + rng() * (0.6 / dropletCount);

    if (i < crownSprayCount) {
      // Crown nozzle spray erupting into misty parabolic arcs
      const ang = rng() * Math.PI * 2;
      const radialSpeed = 0.22 + rng() * 0.62;
      const ox = Math.cos(ang) * 0.04;
      const oy = plume.yBase + 0.06;
      const oz = Math.sin(ang) * 0.04;
      origins[i * 3] = ox;
      origins[i * 3 + 1] = oy;
      origins[i * 3 + 2] = oz;
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;

      velocities[i * 3] = Math.cos(ang) * radialSpeed;
      velocities[i * 3 + 1] = 3.25 + rng() * 1.45;
      velocities[i * 3 + 2] = Math.sin(ang) * radialSpeed;
      aSpeed[i] = 0.85 + rng() * 0.35;
      aSize[i] = 0.24 + rng() * 0.24;
    } else {
      // Impact splash droplets hopping around stream landing spots
      const targetStream = streams[(i - crownSprayCount) % Math.max(1, streams.length)];
      const jitterAng = targetStream.angleRad + (rng() - 0.5) * 0.24;
      const rad = targetStream.rEnd + (rng() - 0.5) * 0.16;
      const ox = Math.cos(jitterAng) * rad;
      const oy = targetStream.yEnd + 0.03;
      const oz = Math.sin(jitterAng) * rad;
      origins[i * 3] = ox;
      origins[i * 3 + 1] = oy;
      origins[i * 3 + 2] = oz;
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;

      const hopAng = jitterAng + (rng() - 0.5) * 1.6;
      const hopHoriz = 0.18 + rng() * 0.38;
      velocities[i * 3] = Math.cos(hopAng) * hopHoriz;
      velocities[i * 3 + 1] = 1.15 + rng() * 0.85;
      velocities[i * 3 + 2] = Math.sin(hopAng) * hopHoriz;
      aSpeed[i] = 1.25 + rng() * 0.65;
      aSize[i] = 0.20 + rng() * 0.20;
    }
  }

  const dropletsGeo = trackGeo(new THREE.BufferGeometry());
  dropletsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dropletsGeo.setAttribute('aOrigin', new THREE.BufferAttribute(origins, 3));
  dropletsGeo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
  dropletsGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  dropletsGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
  dropletsGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  dropletsGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.0, 0), 5.0);

  const dropletsMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: { uTime, uNightFactor },
      vertexShader: DROPLETS_VERTEX_SHADER,
      fragmentShader: DROPLETS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  const dropletsPoints = new THREE.Points(dropletsGeo, dropletsMat);
  dropletsPoints.name = 'StylizedFountainSprayDroplets';
  dropletsPoints.renderOrder = 5;
  dropletsPoints.raycast = noopRaycast;
  group.add(dropletsPoints);

  return {
    group,
    streamsMesh,
    plumeOuterMesh,
    plumeInnerMesh,
    splashRingsMesh,
    dropletsPoints,
    update: (timeSec: number, nightFactor = 0) => {
      uTime.value = timeSec;
      uNightFactor.value = Math.max(0, Math.min(1, nightFactor));
    },
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
