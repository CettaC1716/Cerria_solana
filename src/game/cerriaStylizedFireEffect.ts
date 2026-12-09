import * as THREE from 'three';

export interface StylizedShaderCampfireOptions {
  /** Base radius of the flame body in world units (meters). */
  radius: number;
  /** Peak height of the flame body in world units (meters). */
  height: number;
  /** Number of GPU-animated rising ember sparks (default 32). */
  sparkCount?: number;
  /** Include heated-cracks glowing ember bed disc at the base (default true). */
  withEmberBed?: boolean;
  /** Base radius override for the glowing coal bed (defaults to radius * 1.4). */
  emberBedRadius?: number;
  /** Ambient wind curl strength (default 1.0). */
  windStrength?: number;
  /** Seed for deterministic spark distribution (default 1337). */
  seed?: number;
}

export interface StylizedShaderCampfireHandle {
  group: THREE.Group;
  emberBedMesh: THREE.Mesh | null;
  outerFlameMesh: THREE.Mesh;
  innerFlameMesh: THREE.Mesh;
  glowAuraMesh: THREE.Mesh;
  sparksPoints: THREE.Points;
  /** Updates GPU shader uniforms and returns a smooth multi-harmonic flicker scalar (~0.84..1.14) for driving nearby PointLight intensity. */
  update: (timeSec: number, nightFactor?: number) => number;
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
 * Builds an open-ended, smoothly curved teardrop LatheGeometry profile
 * with normalized UVs (`vUv.y` = 0 at base, 1 at tip) for procedural shader fire.
 */
function createTeardropFlameGeometry(
  radius: number,
  height: number,
  radialSegments = 22,
  heightSegments = 16,
): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= heightSegments; i++) {
    const t = i / heightSegments;
    // Bulges gently near t = 0.22, tapers cleanly to an organic point at t = 1.0
    const profile =
      t < 0.24
        ? 0.72 + 0.34 * Math.sin((t / 0.24) * (Math.PI * 0.5))
        : Math.pow(Math.max(0.0, 1.0 - (t - 0.24) / 0.76), 0.78) * 1.06;
    const r = Math.max(0.008 * radius, radius * profile);
    const y = t * height;
    points.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(points, radialSegments);
  // Ensure clean [0..1] vUv.y along vertical flame profile and wrap u smoothly
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const angleU = (Math.atan2(z, x) + Math.PI) / (Math.PI * 2);
    const heightV = Math.min(1, Math.max(0, y / Math.max(0.0001, height)));
    uvAttr.setXY(i, angleU, heightV);
  }
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

const FLAME_GLSL_NOISE = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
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

  // Seamless horizontally tiled noise across cylinder angle [0..periodX]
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
    float amp = 0.52;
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

const OUTER_FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uHeight;
  uniform float uRadius;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vDisplacement;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float hMask = smoothstep(0.06, 0.95, uv.y);
    float angle = uv.x * 6.2831853;

    // Dual-frequency upward-traveling helical fire lick curl
    float curlA = sin(uv.y * 5.6 - uTime * 5.9 + angle * 2.0);
    float curlB = cos(uv.y * 9.2 - uTime * 8.1 - angle * 3.0);
    float sway = (curlA * 0.65 + curlB * 0.35);

    // Organic lateral sway & subtle wind lean near tip
    float swayAmp = uRadius * 0.34 * hMask * uWindStrength;
    pos.x += (sway * 0.72 + sin(uTime * 2.3 + uv.y * 2.1) * 0.28) * swayAmp;
    pos.z += (curlB * 0.65 + cos(uTime * 1.9 + uv.y * 2.4) * 0.25) * swayAmp;

    // Radial breathing pulse
    float radialPulse = 1.0 + 0.14 * sin(uv.y * 6.0 - uTime * 7.2 + angle) * hMask;
    pos.xz *= radialPulse;

    // Subtle vertical tip lick stretch
    pos.y += sway * uHeight * 0.06 * hMask;

    vDisplacement = sway;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const OUTER_FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying float vDisplacement;

  ${FLAME_GLSL_NOISE}

  void main() {
    // Seamless upward-scrolling FBM flame tongues
    vec2 flowUv = vec2(vUv.x * 5.0, vUv.y * 2.4 - uTime * 2.05);
    float n1 = tileFbm(flowUv, 5.0);

    vec2 detailUv = vec2(vUv.x * 8.0 + sin(vUv.y * 4.0 - uTime * 3.1) * 0.22, vUv.y * 3.6 - uTime * 3.15);
    float n2 = tileFbm(detailUv, 8.0);

    float turb = n1 * 0.62 + n2 * 0.38;

    // Flame shape erosion: dense hot body near bottom, licking tongues toward tip
    float tipFade = 1.0 - smoothstep(0.28, 0.98, vUv.y);
    float baseSoft = smoothstep(0.0, 0.10, vUv.y);
    float threshold = mix(0.18, 0.76, pow(vUv.y, 1.15));
    float body = smoothstep(threshold - 0.14, threshold + 0.12, turb + tipFade * 0.42);

    // Soft view-normal edge falloff so silhouette feels volumetric, not sharp polygon
    float facing = abs(normalize(vNormalView).z);
    float rimSoft = smoothstep(0.05, 0.45, facing);

    float alpha = body * baseSoft * (0.45 + 0.55 * rimSoft) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
    if (alpha < 0.02) discard;

    // Painterly Blazing Fireball color ramp (#d9340e -> #ff823e -> #ffd86e -> #fff6c9)
    float heat = clamp(
      (1.0 - vUv.y * 0.85) * 0.58 + turb * 0.48 + facing * 0.16 + vDisplacement * 0.06,
      0.0,
      1.0
    );

    // Slight painterly band quantization blended smoothly for crisp stylized look
    float bandedHeat = mix(heat, floor(heat * 5.5) / 5.5, 0.28);

    vec3 cCrimson = vec3(0.85, 0.20, 0.06);
    vec3 cBlaze   = vec3(1.00, 0.51, 0.24); // #FF823E painterly fireball orange
    vec3 cGold    = vec3(1.00, 0.84, 0.36);
    vec3 cCore    = vec3(1.00, 0.96, 0.80);

    vec3 col = mix(cCrimson, cBlaze, smoothstep(0.14, 0.46, bandedHeat));
    col = mix(col, cGold, smoothstep(0.46, 0.74, bandedHeat));
    col = mix(col, cCore, smoothstep(0.74, 0.95, bandedHeat));

    // Incandescent lift at night without needing screen-wide bloom
    col *= (1.08 + 0.34 * uNightFactor);

    gl_FragColor = vec4(col, clamp(alpha * 0.95, 0.0, 1.0));
  }
`;

const INNER_CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRadius;

  varying vec2 vUv;
  varying vec3 vNormalView;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float hMask = smoothstep(0.08, 0.95, uv.y);
    float angle = uv.x * 6.2831853;
    float wobble = sin(uv.y * 6.8 - uTime * 8.4 + angle * 2.0);
    pos.x += wobble * uRadius * 0.22 * hMask;
    pos.z += cos(uv.y * 6.2 - uTime * 7.5 - angle * 2.0) * uRadius * 0.22 * hMask;
    pos.xz *= (1.0 + 0.11 * sin(uTime * 9.5 + uv.y * 4.5));

    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const INNER_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vNormalView;

  ${FLAME_GLSL_NOISE}

  void main() {
    float n = tileFbm(vec2(vUv.x * 4.0, vUv.y * 2.2 - uTime * 2.9), 4.0);
    float facing = abs(normalize(vNormalView).z);
    float coreMask = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.45, 0.96, vUv.y));
    float intensity = coreMask * (0.45 + 0.55 * n) * (0.35 + 0.65 * pow(facing, 0.8));

    vec3 cOrange = vec3(1.00, 0.51, 0.24);
    vec3 cWhiteGold = vec3(1.00, 0.95, 0.72);
    vec3 col = mix(cOrange, cWhiteGold, smoothstep(0.25, 0.78, intensity));
    float boost = 0.72 + 0.45 * uNightFactor;

    gl_FragColor = vec4(col * intensity * boost, clamp(intensity, 0.0, 1.0));
  }
`;

const EMBER_BED_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMBER_BED_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;
  uniform float uRadius;

  varying vec2 vUv;
  varying vec3 vLocalPos;

  ${FLAME_GLSL_NOISE}

  void main() {
    vec2 p = vLocalPos.xz / max(0.001, uRadius);
    float radial = length(p);
    float centerHeat = 1.0 - smoothstep(0.12, 0.98, radial);

    // Cellular heated ember crack ridges (2-layer warped noise)
    vec2 q = p * 5.2;
    float w1 = vnoise(q + vec2(uTime * 0.18, -uTime * 0.14));
    float w2 = vnoise(q * 2.1 + vec2(-uTime * 0.22, uTime * 0.16));
    float ridge1 = 1.0 - abs(w1 * 2.0 - 1.0);
    float ridge2 = 1.0 - abs(w2 * 2.0 - 1.0);
    float cracks = pow(clamp(ridge1 * 0.65 + ridge2 * 0.45, 0.0, 1.0), 3.4);

    float breathe = 0.80 + 0.20 * sin(uTime * 3.8 + w1 * 6.28);
    float emberStrength = clamp((cracks * 1.15 + centerHeat * 0.36) * breathe * (0.25 + 0.75 * centerHeat), 0.0, 1.0);

    vec3 charredCoal = vec3(0.11, 0.05, 0.04);
    vec3 darkEmber   = vec3(0.88, 0.24, 0.06);
    vec3 brightEmber = vec3(1.00, 0.58, 0.20);
    vec3 whiteHot    = vec3(1.00, 0.89, 0.48);

    vec3 col = mix(charredCoal, darkEmber, smoothstep(0.12, 0.42, emberStrength));
    col = mix(col, brightEmber, smoothstep(0.42, 0.74, emberStrength));
    col = mix(col, whiteHot, smoothstep(0.74, 0.96, emberStrength));
    col *= (1.0 + 0.55 * uNightFactor * emberStrength);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GLOW_AURA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GLOW_AURA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;

  varying vec3 vNormalView;
  varying vec2 vUv;

  void main() {
    float facing = max(0.0, abs(normalize(vNormalView).z));
    float halo = pow(facing, 2.5);
    float pulse = 0.92 + 0.08 * sin(uTime * 9.3) * cos(uTime * 5.7);
    float alpha = halo * (0.20 + 0.36 * uNightFactor) * pulse;
    vec3 col = mix(vec3(1.0, 0.42, 0.14), vec3(1.0, 0.74, 0.36), halo);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const SPARKS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  uniform float uRadius;
  uniform float uWindStrength;
  uniform float uNightFactor;

  attribute float aSeed;
  attribute float aRadial;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aSwirl;

  varying float vLife;
  varying float vSeed;
  varying float vNightFactor;

  void main() {
    float life = fract(uTime * aSpeed + aSeed);
    vLife = life;
    vSeed = aSeed;
    vNightFactor = uNightFactor;

    float maxRise = uHeight * (1.30 + 0.65 * aSeed);
    float y = uHeight * 0.08 + life * maxRise;

    float angle = aSwirl + life * (4.2 + 2.4 * aSeed) + uTime * 0.85;
    float radius = uRadius * aRadial * (0.45 + 0.95 * pow(life, 0.75));
    float curlX = sin(uTime * 2.6 + aSeed * 18.0 + life * 5.0) * uRadius * 0.32 * life * uWindStrength;
    float curlZ = cos(uTime * 2.2 + aSeed * 13.0 + life * 4.5) * uRadius * 0.32 * life * uWindStrength;

    vec3 pos = vec3(
      cos(angle) * radius + curlX,
      y,
      sin(angle) * radius + curlZ
    );

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float sizeTaper = (1.0 - 0.62 * life) * smoothstep(0.0, 0.10, life);
    float perspectiveScale = 220.0 / max(1.5, -mvPosition.z);
    gl_PointSize = clamp(aSize * sizeTaper * perspectiveScale, 1.5, 24.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SPARKS_FRAGMENT_SHADER = /* glsl */ `
  varying float vLife;
  varying float vSeed;
  varying float vNightFactor;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float softDot = smoothstep(0.5, 0.04, dist);
    float lifeFade = smoothstep(0.0, 0.10, vLife) * (1.0 - smoothstep(0.68, 1.0, vLife));
    float flicker = 0.72 + 0.28 * sin(vLife * 24.0 + vSeed * 40.0);

    vec3 cHot = vec3(1.00, 0.93, 0.58);
    vec3 cBlaze = vec3(1.00, 0.51, 0.24);
    vec3 cEmber = vec3(0.88, 0.22, 0.06);

    vec3 col = mix(cHot, cBlaze, smoothstep(0.08, 0.45, vLife));
    col = mix(col, cEmber, smoothstep(0.45, 0.92, vLife));

    float alpha = softDot * lifeFade * flicker * (0.85 + 0.25 * vNightFactor);
    gl_FragColor = vec4(col * alpha * 1.25, alpha);
  }
`;

const noopRaycast = () => {};

/**
 * Builds a lightweight multi-layer painterly GLSL campfire inspired by stylized
 * volumetric fireball shaders (turbulent flame shell, incandescent inner core,
 * glowing cracked coal bed, soft volumetric aura, and GPU-driven rising sparks).
 */
export function createStylizedShaderCampfire(
  options: StylizedShaderCampfireOptions,
): StylizedShaderCampfireHandle {
  const {
    radius,
    height,
    sparkCount = 32,
    withEmberBed = true,
    emberBedRadius = radius * 1.38,
    windStrength = 1.0,
    seed = 1337,
  } = options;

  const group = new THREE.Group();
  group.name = 'StylizedShaderCampfire';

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

  // Shared uniform objects updated in O(1) each frame
  const uTime = { value: 0 };
  const uNightFactor = { value: 0 };

  // 1. Heated Embers & Glowing Cracks Bed (at base around logs)
  let emberBedMesh: THREE.Mesh | null = null;
  if (withEmberBed) {
    const bedGeo = trackGeo(
      new THREE.CylinderGeometry(emberBedRadius * 0.96, emberBedRadius * 1.04, height * 0.085, 16, 1),
    );
    const bedMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime,
          uNightFactor,
          uRadius: { value: emberBedRadius },
        },
        vertexShader: EMBER_BED_VERTEX_SHADER,
        fragmentShader: EMBER_BED_FRAGMENT_SHADER,
      }),
    );
    emberBedMesh = new THREE.Mesh(bedGeo, bedMat);
    emberBedMesh.name = 'StylizedCampfireEmberBed';
    emberBedMesh.position.set(0, height * 0.035, 0);
    emberBedMesh.raycast = noopRaycast;
    group.add(emberBedMesh);
  }

  // 2. Outer Painterly Volumetric Flame Shell (NormalBlending so it pops in daylight & night)
  const outerGeo = trackGeo(createTeardropFlameGeometry(radius, height, 22, 16));
  const outerMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uNightFactor,
        uWindStrength: { value: windStrength },
        uHeight: { value: height },
        uRadius: { value: radius },
      },
      vertexShader: OUTER_FLAME_VERTEX_SHADER,
      fragmentShader: OUTER_FLAME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  const outerFlameMesh = new THREE.Mesh(outerGeo, outerMat);
  outerFlameMesh.name = 'StylizedCampfireOuterFlame';
  outerFlameMesh.position.set(0, height * 0.05, 0);
  outerFlameMesh.renderOrder = 2;
  outerFlameMesh.raycast = noopRaycast;
  group.add(outerFlameMesh);

  // 3. Inner Incandescent Core (AdditiveBlending for luminous heart)
  const innerRadius = radius * 0.58;
  const innerHeight = height * 0.66;
  const innerGeo = trackGeo(createTeardropFlameGeometry(innerRadius, innerHeight, 16, 12));
  const innerMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uNightFactor,
        uRadius: { value: innerRadius },
      },
      vertexShader: INNER_CORE_VERTEX_SHADER,
      fragmentShader: INNER_CORE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const innerFlameMesh = new THREE.Mesh(innerGeo, innerMat);
  innerFlameMesh.name = 'StylizedCampfireInnerCore';
  innerFlameMesh.position.set(0, height * 0.06, 0);
  innerFlameMesh.renderOrder = 3;
  innerFlameMesh.raycast = noopRaycast;
  group.add(innerFlameMesh);

  // 4. Soft Volumetric Glow Aura Shell (3D camera-angle invariant additive halo, zero bloom needed)
  const auraGeo = trackGeo(new THREE.SphereGeometry(1.0, 16, 12));
  const auraMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uNightFactor,
      },
      vertexShader: GLOW_AURA_VERTEX_SHADER,
      fragmentShader: GLOW_AURA_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const glowAuraMesh = new THREE.Mesh(auraGeo, auraMat);
  glowAuraMesh.name = 'StylizedCampfireGlowAura';
  glowAuraMesh.position.set(0, height * 0.46, 0);
  glowAuraMesh.scale.set(radius * 2.15, height * 0.85, radius * 2.15);
  glowAuraMesh.renderOrder = 4;
  glowAuraMesh.raycast = noopRaycast;
  group.add(glowAuraMesh);

  // 5. GPU-Driven Rising Embers & Sparks (THREE.Points)
  const rng = createMulberry32(seed);
  const positions = new Float32Array(sparkCount * 3);
  const aSeed = new Float32Array(sparkCount);
  const aRadial = new Float32Array(sparkCount);
  const aSpeed = new Float32Array(sparkCount);
  const aSize = new Float32Array(sparkCount);
  const aSwirl = new Float32Array(sparkCount);

  for (let i = 0; i < sparkCount; i++) {
    positions[i * 3] = 0;
    positions[i * 3 + 1] = height * 0.2;
    positions[i * 3 + 2] = 0;
    aSeed[i] = i / sparkCount + rng() * (0.65 / sparkCount);
    aRadial[i] = 0.25 + rng() * 0.95;
    aSpeed[i] = 0.34 + rng() * 0.36;
    aSize[i] = 0.34 + rng() * 0.32;
    aSwirl[i] = rng() * Math.PI * 2;
  }

  const sparksGeo = trackGeo(new THREE.BufferGeometry());
  sparksGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sparksGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  sparksGeo.setAttribute('aRadial', new THREE.BufferAttribute(aRadial, 1));
  sparksGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
  sparksGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  sparksGeo.setAttribute('aSwirl', new THREE.BufferAttribute(aSwirl, 1));
  // Expand bounding sphere so GPU-displaced sparks stay reliably visible without frustum pop
  sparksGeo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, height * 0.9, 0),
    Math.max(radius * 3.0, height * 2.2),
  );

  const sparksMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uHeight: { value: height },
        uRadius: { value: radius },
        uWindStrength: { value: windStrength },
        uNightFactor,
      },
      vertexShader: SPARKS_VERTEX_SHADER,
      fragmentShader: SPARKS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  const sparksPoints = new THREE.Points(sparksGeo, sparksMat);
  sparksPoints.name = 'StylizedCampfireSparks';
  sparksPoints.renderOrder = 5;
  sparksPoints.raycast = noopRaycast;
  group.add(sparksPoints);

  return {
    group,
    emberBedMesh,
    outerFlameMesh,
    innerFlameMesh,
    glowAuraMesh,
    sparksPoints,
    update: (timeSec: number, nightFactor = 0) => {
      const clampedNight = Math.max(0, Math.min(1, nightFactor));
      uTime.value = timeSec;
      uNightFactor.value = clampedNight;

      const flamePulse =
        0.92 +
        0.11 * Math.sin(timeSec * 11.4) * Math.cos(timeSec * 7.6) +
        0.05 * Math.sin(timeSec * 19.2);

      // Subtle glow aura breathing synced to night intensity
      const auraPulse = (0.94 + 0.14 * clampedNight) * (0.95 + 0.07 * flamePulse);
      glowAuraMesh.scale.set(
        radius * 2.15 * auraPulse,
        height * 0.85 * auraPulse,
        radius * 2.15 * auraPulse,
      );

      return flamePulse;
    },
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
