import * as THREE from 'three';
import type { CafeMenuItemId } from './cerriaCafeRules';
import type { CentralPlazaGiftPreviewKind } from './shopStorefrontCatalogEngine';

export interface GiftShowcase3DBuildResult {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

interface BuilderTracker {
  geo: <T extends THREE.BufferGeometry>(g: T) => T;
  mat: <T extends THREE.Material>(m: T) => T;
  tex: <T extends THREE.Texture>(t: T) => T;
  disposables: Array<{ dispose: () => void }>;
}

function createTracker(): BuilderTracker {
  const disposables: Array<{ dispose: () => void }> = [];
  return {
    disposables,
    geo<T extends THREE.BufferGeometry>(g: T): T {
      disposables.push(g);
      return g;
    },
    mat<T extends THREE.Material>(m: T): T {
      disposables.push(m);
      return m;
    },
    tex<T extends THREE.Texture>(t: T): T {
      disposables.push(t);
      return t;
    },
  };
}

function makeStandard(
  t: BuilderTracker,
  params: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  return t.mat(new THREE.MeshStandardMaterial(params));
}

function makePhysical(
  t: BuilderTracker,
  params: THREE.MeshPhysicalMaterialParameters,
): THREE.MeshPhysicalMaterial {
  return t.mat(new THREE.MeshPhysicalMaterial(params));
}

function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.9, hd * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
}

function createLeafGeometry(
  t: BuilderTracker,
  length: number,
  width: number,
  thickness = 0.012,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.72, length * 0.28, width * 0.65, length * 0.72, 0, length);
  s.bezierCurveTo(-width * 0.65, length * 0.72, -width * 0.72, length * 0.28, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: width * 0.06,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  // Shift pivot to base of leaf
  geo.translate(0, length * 0.44, 0);
  // Subtle natural arch along leaf length
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ratio = THREE.MathUtils.clamp(y / Math.max(0.001, length), 0, 1);
    const z = pos.getZ(i) - Math.sin(ratio * Math.PI) * length * 0.14;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return t.geo(geo);
}

function createCurvedPetalGeometry(
  t: BuilderTracker,
  width: number,
  height: number,
  cupDepth: number,
): THREE.BufferGeometry {
  const segU = 12;
  const segV = 12;
  const geo = new THREE.PlaneGeometry(width, height, segU, segV);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = THREE.MathUtils.clamp(x / (width * 0.5), -1, 1); // -1..1
    const v = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1); // 0 (base) .. 1 (tip)
    // Taper base and round the petal tip smoothly
    const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.88 + 0.14);
    const nx = x * (0.28 + 0.85 * widthProfile);
    // Cup inward across U and curl gently outward at the upper tip
    const cup = (1 - u * u) * Math.sin(v * Math.PI * 0.85) * cupDepth;
    const tipCurl = Math.pow(Math.max(0, v - 0.55) / 0.45, 2) * cupDepth * 0.75;
    pos.setXYZ(i, nx, v * height, cup - tipCurl);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return t.geo(geo);
}

function addSatinRibbonBow(
  parent: THREE.Group,
  t: BuilderTracker,
  mat: THREE.Material,
  pos: [number, number, number],
  scale = 1,
  rotY = 0,
) {
  const bow = new THREE.Group();
  bow.position.set(pos[0], pos[1], pos[2]);
  bow.rotation.y = rotY;
  bow.scale.setScalar(scale);

  // Center knot cushion
  const knot = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.052, 20, 16)), mat);
  knot.scale.set(1.15, 0.88, 0.92);
  bow.add(knot);

  // Left & right sculpted bow loops via CatmullRomCurve3
  for (const side of [-1, 1] as const) {
    const loopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.11, 0.09, 0.03),
        new THREE.Vector3(side * 0.21, 0.06, 0.01),
        new THREE.Vector3(side * 0.19, -0.04, -0.02),
        new THREE.Vector3(side * 0.08, -0.03, -0.01),
        new THREE.Vector3(0, 0, 0),
      ],
      true,
    );
    const loopGeo = t.geo(new THREE.TubeGeometry(loopCurve, 36, 0.028, 12, true));
    const loopMesh = new THREE.Mesh(loopGeo, mat);
    loopMesh.scale.set(1, 1, 0.55);
    bow.add(loopMesh);

    // Flowing curved ribbon tail
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.02, -0.01, 0.01),
      new THREE.Vector3(side * 0.09, -0.11, 0.05),
      new THREE.Vector3(side * 0.15, -0.22, 0.02),
      new THREE.Vector3(side * 0.19, -0.31, 0.04),
    ]);
    const tailGeo = t.geo(new THREE.TubeGeometry(tailCurve, 24, 0.018, 10, false));
    const tailMesh = new THREE.Mesh(tailGeo, mat);
    tailMesh.scale.set(1.25, 1, 0.4);
    bow.add(tailMesh);
  }

  parent.add(bow);
}

function addPorcelainPlateMesh(
  parent: THREE.Group,
  t: BuilderTracker,
  plateColor = '#FAF7F2',
  goldTrim = true,
  radius = 0.66,
) {
  // Smooth LatheGeometry saucer/plate with raised rim and recessed well
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radius * 0.52, 0.0),
    new THREE.Vector2(radius * 0.58, 0.026),
    new THREE.Vector2(radius * 0.78, 0.048),
    new THREE.Vector2(radius * 0.96, 0.092),
    new THREE.Vector2(radius, 0.104),
    new THREE.Vector2(radius * 0.97, 0.114),
    new THREE.Vector2(radius * 0.76, 0.072),
    new THREE.Vector2(radius * 0.52, 0.046),
    new THREE.Vector2(0.0, 0.044),
  ];
  const plateGeo = t.geo(new THREE.LatheGeometry(pts, 48));
  const plateMat = makePhysical(t, {
    color: plateColor,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  parent.add(plate);

  if (goldTrim) {
    const trimMat = makeStandard(t, {
      color: '#D8B268',
      roughness: 0.24,
      metalness: 0.82,
    });
    const trim = new THREE.Mesh(
      t.geo(new THREE.TorusGeometry(radius * 0.985, 0.0085, 12, 48)),
      trimMat,
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.108;
    parent.add(trim);
  }
}

function addBouquetPaperWrap(
  parent: THREE.Group,
  t: BuilderTracker,
  outerHex: string,
  innerHex: string,
  ribbonHex: string,
) {
  const outerMat = makePhysical(t, {
    color: outerHex,
    roughness: 0.76,
    metalness: 0.02,
    sheen: 0.25,
    sheenRoughness: 0.75,
    side: THREE.DoubleSide,
  });
  const innerMat = makePhysical(t, {
    color: innerHex,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.35,
    side: THREE.DoubleSide,
  });
  const stemMat = makeStandard(t, {
    color: '#3B663E',
    roughness: 0.62,
    metalness: 0.04,
  });

  // Sculpted flared bouquet paper cone with pinched waist & pleated flared top
  const conePts = [
    new THREE.Vector2(0.11, -0.78),
    new THREE.Vector2(0.14, -0.58),
    new THREE.Vector2(0.125, -0.44),
    new THREE.Vector2(0.21, -0.22),
    new THREE.Vector2(0.36, 0.06),
    new THREE.Vector2(0.51, 0.28),
    new THREE.Vector2(0.56, 0.34),
  ];
  const outerGeo = t.geo(new THREE.LatheGeometry(conePts, 48));
  // Subtle organic paper pleat wave around the upper rim
  const pos = outerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hRatio = THREE.MathUtils.clamp((y + 0.44) / 0.78, 0, 1);
    const angle = Math.atan2(z, x);
    const wave = 1 + Math.sin(angle * 7) * 0.045 * hRatio + Math.cos(angle * 3) * 0.03 * hRatio;
    const heightWave = Math.sin(angle * 5 + 0.7) * 0.04 * hRatio * hRatio;
    pos.setXYZ(i, x * wave, y + heightWave, z * wave);
  }
  pos.needsUpdate = true;
  outerGeo.computeVertexNormals();
  parent.add(new THREE.Mesh(outerGeo, outerMat));

  // Inner ruffled cream tissue paper collar
  const tissuePts = [
    new THREE.Vector2(0.13, -0.4),
    new THREE.Vector2(0.24, -0.1),
    new THREE.Vector2(0.41, 0.18),
    new THREE.Vector2(0.49, 0.39),
  ];
  const tissueGeo = t.geo(new THREE.LatheGeometry(tissuePts, 48));
  const tPos = tissueGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const hRatio = THREE.MathUtils.clamp((y + 0.4) / 0.79, 0, 1);
    const angle = Math.atan2(z, x);
    const ruffle = 1 + Math.sin(angle * 11 + 1.1) * 0.055 * hRatio;
    const yRuffle = Math.cos(angle * 9) * 0.035 * hRatio * hRatio;
    tPos.setXYZ(i, x * ruffle, y + yRuffle, z * ruffle);
  }
  tPos.needsUpdate = true;
  tissueGeo.computeVertexNormals();
  parent.add(new THREE.Mesh(tissueGeo, innerMat));

  // Bundled trimmed stems peeking out at bottom
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.042;
    const stem = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.017, 0.015, 0.36, 12)), stemMat);
    stem.position.set(Math.cos(a) * r, -0.78, Math.sin(a) * r);
    stem.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
    parent.add(stem);
  }

  // Satin waist band + 3D sculpted bow
  const ribbonMat = makePhysical(t, {
    color: ribbonHex,
    roughness: 0.28,
    metalness: 0.08,
    sheen: 0.85,
    sheenRoughness: 0.35,
  });
  const collar = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.145, 0.032, 16, 40)), ribbonMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.44;
  parent.add(collar);

  addSatinRibbonBow(parent, t, ribbonMat, [0, -0.44, 0.165], 0.92, 0);
}

// ============================================================================
// 1. VELVET ROSE BOUQUET
// ============================================================================
function buildRoseBouquet3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addBouquetPaperWrap(root, t, '#EAD8C0', '#FFF7EE', '#BE123C');

  const petalGeo = createCurvedPetalGeometry(t, 0.115, 0.125, 0.034);
  const rosePalettes = [
    ['#881337', '#BE123C', '#E11D48'],
    ['#9F1239', '#E11D48', '#FB7185'],
    ['#7F1D1D', '#B91C1C', '#E11D48'],
  ];
  const roseMats = rosePalettes.map((shades) =>
    shades.map((hex) =>
      makePhysical(t, {
        color: hex,
        roughness: 0.56,
        metalness: 0.02,
        sheen: 0.9,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#FDA4AF'),
        side: THREE.DoubleSide,
      }),
    ),
  );

  const buildRoseHead = (scale: number, paletteIdx: number): THREE.Group => {
    const rose = new THREE.Group();
    const [deepMat, midMat, outerMat] = roseMats[paletteIdx % roseMats.length];

    // Tight inner velvet bud
    const bud = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.044, 18, 14)), deepMat);
    bud.scale.set(0.92, 1.15, 0.92);
    bud.position.y = 0.055;
    rose.add(bud);

    // 3 concentric phyllotaxis rings of cupped curved petals
    const rings: Array<{ count: number; radius: number; tilt: number; pScale: number; mat: THREE.Material; offset: number }> = [
      { count: 5, radius: 0.036, tilt: 0.34, pScale: 0.72, mat: deepMat, offset: 0.2 },
      { count: 7, radius: 0.068, tilt: 0.66, pScale: 0.94, mat: midMat, offset: 0.7 },
      { count: 9, radius: 0.102, tilt: 1.02, pScale: 1.12, mat: outerMat, offset: 1.3 },
    ];

    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + ring.offset;
        const holder = new THREE.Group();
        holder.rotation.y = angle;
        const p = new THREE.Mesh(petalGeo, ring.mat);
        p.position.set(0, 0.01, ring.radius);
        p.rotation.x = ring.tilt;
        p.scale.setScalar(ring.pScale);
        holder.add(p);
        rose.add(holder);
      }
    }

    rose.scale.setScalar(scale);
    return rose;
  };

  const rosePlacements: Array<[number, number, number, number, number, number, number]> = [
    [0, 0.44, 0.02, 0.08, 0, 1.08, 0],
    [-0.22, 0.36, 0.15, 0.45, 0.48, 0.95, 1],
    [0.23, 0.37, 0.13, 0.42, -0.45, 0.95, 2],
    [-0.21, 0.39, -0.17, -0.36, 0.42, 0.92, 2],
    [0.2, 0.38, -0.16, -0.35, -0.44, 0.92, 1],
    [0.01, 0.31, 0.27, 0.64, 0, 0.88, 0],
    [-0.02, 0.41, -0.25, -0.52, 0.05, 0.88, 0],
  ];

  for (const [rx, ry, rz, rotX, rotZ, sc, pal] of rosePlacements) {
    const r = buildRoseHead(sc, pal);
    r.position.set(rx, ry, rz);
    r.rotation.set(rotX, rx * 2.1, rotZ);
    root.add(r);
  }

  // Deep botanical leaves fanning around the collar
  const leafGeo = createLeafGeometry(t, 0.28, 0.12, 0.01);
  const leafMat = makePhysical(t, {
    color: '#235334',
    roughness: 0.44,
    metalness: 0.04,
    clearcoat: 0.28,
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.18;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(Math.cos(a) * 0.32, 0.25 + (i % 2) * 0.04, Math.sin(a) * 0.32);
    leaf.rotation.set(0.75, -a + Math.PI / 2, 0.18);
    root.add(leaf);
  }

  // Delicate ivory baby's-breath pearl accents
  const pearlMat = makeStandard(t, { color: '#FFFDF7', roughness: 0.35, metalness: 0.05 });
  const pearlGeo = t.geo(new THREE.SphereGeometry(0.022, 12, 10));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.35;
    const rad = 0.28 + (i % 3) * 0.05;
    const p = new THREE.Mesh(pearlGeo, pearlMat);
    p.position.set(Math.cos(a) * rad, 0.44 + (i % 2) * 0.07, Math.sin(a) * rad);
    root.add(p);
  }

  return root;
}

// ============================================================================
// 2. SUNLIT SUNFLOWER BUNDLE
// ============================================================================
function buildSunflowerBouquet3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addBouquetPaperWrap(root, t, '#C79663', '#FBF1DF', '#A16207');

  const petalGeo = createCurvedPetalGeometry(t, 0.068, 0.155, 0.018);
  const petalOuterMat = makePhysical(t, {
    color: '#FACC15',
    roughness: 0.46,
    metalness: 0.02,
    sheen: 0.5,
    sheenColor: new THREE.Color('#FEF08A'),
    side: THREE.DoubleSide,
  });
  const petalInnerMat = makePhysical(t, {
    color: '#F59E0B',
    roughness: 0.48,
    metalness: 0.02,
    sheen: 0.45,
    side: THREE.DoubleSide,
  });
  const discMat = makeStandard(t, { color: '#3E2210', roughness: 0.88, metalness: 0.02 });
  const seedMat = makeStandard(t, { color: '#653A1B', roughness: 0.82, metalness: 0.04 });
  const seedGeo = t.geo(new THREE.SphereGeometry(0.012, 8, 8));

  const buildSunflower = (scale: number): THREE.Group => {
    const sf = new THREE.Group();
    // Domed dark chocolate seed disc
    const disc = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.12, 28, 18)), discMat);
    disc.scale.set(1, 0.38, 1);
    sf.add(disc);

    // Fibonacci spiral raised seeds on disc
    for (let i = 0; i < 24; i++) {
      const r = 0.095 * Math.sqrt((i + 0.5) / 24);
      const theta = i * 2.39996;
      const seed = new THREE.Mesh(seedGeo, seedMat);
      seed.position.set(Math.cos(theta) * r, 0.042 - r * 0.14, Math.sin(theta) * r);
      sf.add(seed);
    }

    // 2 staggered rings of 16 radiant golden petals
    for (let ring = 0; ring < 2; ring++) {
      const count = 16;
      const mat = ring === 0 ? petalInnerMat : petalOuterMat;
      const offset = ring * (Math.PI / count);
      const tilt = ring === 0 ? 1.18 : 1.42;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + offset;
        const holder = new THREE.Group();
        holder.rotation.y = a;
        const p = new THREE.Mesh(petalGeo, mat);
        p.position.set(0, ring === 0 ? 0.01 : -0.004, 0.098);
        p.rotation.x = tilt;
        holder.add(p);
        sf.add(holder);
      }
    }

    sf.scale.setScalar(scale);
    return sf;
  };

  const placements: Array<[number, number, number, number, number, number]> = [
    [0, 0.5, -0.02, 0.28, 0, 1.05],
    [-0.25, 0.37, 0.16, 0.65, 0.45, 0.9],
    [0.26, 0.38, 0.14, 0.62, -0.48, 0.9],
    [-0.18, 0.43, -0.22, -0.45, 0.34, 0.85],
    [0.2, 0.42, -0.21, -0.42, -0.36, 0.85],
  ];

  for (const [sx, sy, sz, rotX, rotZ, sc] of placements) {
    const sf = buildSunflower(sc);
    sf.position.set(sx, sy, sz);
    sf.rotation.set(rotX, sx * 1.4, rotZ);
    root.add(sf);
  }

  const leafGeo = createLeafGeometry(t, 0.32, 0.18, 0.012);
  const leafMat = makePhysical(t, { color: '#3F6A34', roughness: 0.5, clearcoat: 0.2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(Math.cos(a) * 0.33, 0.24, Math.sin(a) * 0.33);
    leaf.rotation.set(0.82, -a + Math.PI / 2, 0.1);
    root.add(leaf);
  }

  return root;
}

// ============================================================================
// 3. LAVENDER BLOSSOM WRAP
// ============================================================================
function buildLavenderBouquet3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addBouquetPaperWrap(root, t, '#EDE4D6', '#F8F4EE', '#7C3AED');

  const stemMat = makeStandard(t, { color: '#4B7257', roughness: 0.65 });
  const floretDeep = makePhysical(t, {
    color: '#6D28D9',
    roughness: 0.52,
    sheen: 0.7,
    sheenColor: new THREE.Color('#DDD6FE'),
  });
  const floretSoft = makePhysical(t, {
    color: '#A78BFA',
    roughness: 0.48,
    sheen: 0.75,
    sheenColor: new THREE.Color('#EDE9FE'),
  });
  const floretGeo = t.geo(new THREE.SphereGeometry(0.026, 14, 12));

  // 13 gracefully arched lavender flower spikes
  const spikeCount = 13;
  for (let i = 0; i < spikeCount; i++) {
    const ring = i === 0 ? 0 : i < 6 ? 1 : 2;
    const ringIdx = ring === 1 ? i - 1 : i - 6;
    const ringTotal = ring === 1 ? 5 : 7;
    const angle = ring === 0 ? 0 : (ringIdx / ringTotal) * Math.PI * 2 + ring * 0.45;
    const spread = ring === 0 ? 0.02 : ring === 1 ? 0.17 : 0.31;
    const topY = ring === 0 ? 0.82 : ring === 1 ? 0.72 + (i % 2) * 0.05 : 0.62 + (i % 2) * 0.04;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(angle) * spread * 0.18, -0.1, Math.sin(angle) * spread * 0.18),
      new THREE.Vector3(Math.cos(angle) * spread * 0.55, 0.28, Math.sin(angle) * spread * 0.55),
      new THREE.Vector3(Math.cos(angle) * spread, topY, Math.sin(angle) * spread),
    ]);
    root.add(new THREE.Mesh(t.geo(new THREE.TubeGeometry(curve, 18, 0.011, 8, false)), stemMat));

    // Clustered lavender buds spiraling along the upper 45% of each stem
    for (let b = 0; b < 9; b++) {
      const u = 0.48 + (b / 8) * 0.52;
      const pt = curve.getPoint(u);
      const budsAtTier = b === 8 ? 1 : 3;
      for (let k = 0; k < budsAtTier; k++) {
        const ba = angle + b * 1.1 + (k / budsAtTier) * Math.PI * 2;
        const off = budsAtTier === 1 ? 0 : 0.022 * (1.15 - (b / 8) * 0.45);
        const bud = new THREE.Mesh(floretGeo, (b + k) % 2 === 0 ? floretDeep : floretSoft);
        bud.position.set(pt.x + Math.cos(ba) * off, pt.y, pt.z + Math.sin(ba) * off);
        bud.scale.set(0.75, 1.32, 0.75);
        root.add(bud);
      }
    }
  }

  // Silvery-sage eucalyptus leaves around rim
  const eucGeo = t.geo(new THREE.SphereGeometry(0.068, 16, 12));
  const eucMat = makePhysical(t, {
    color: '#6B9B82',
    roughness: 0.55,
    sheen: 0.4,
    sheenColor: new THREE.Color('#D1FAE5'),
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const leaf = new THREE.Mesh(eucGeo, eucMat);
    leaf.scale.set(0.9, 1.1, 0.22);
    leaf.position.set(Math.cos(a) * 0.34, 0.26 + (i % 2) * 0.06, Math.sin(a) * 0.34);
    leaf.rotation.set(0.55, -a + Math.PI / 2, 0.2);
    root.add(leaf);
  }

  return root;
}

// ============================================================================
// 4. PASTEL MACARON BOX (6 Sculpted French Macarons in Keepsake Box)
// ============================================================================
function buildMacaronBox3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();

  const boxOuterMat = makePhysical(t, {
    color: '#F5D0D8',
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.28,
  });
  const boxInnerMat = makeStandard(t, { color: '#FFF8F0', roughness: 0.72 });
  const goldTrimMat = makeStandard(t, { color: '#D4AF5A', roughness: 0.24, metalness: 0.85 });
  const ribbonMat = makePhysical(t, {
    color: '#E11D48',
    roughness: 0.3,
    sheen: 0.85,
  });

  // Base keepsake tray with rounded beveled corners
  const trayShape = createRoundedRectShape(1.18, 0.84, 0.1);
  const trayGeo = t.geo(
    new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 4,
    }),
  );
  trayGeo.rotateX(Math.PI / 2);
  const tray = new THREE.Mesh(trayGeo, boxOuterMat);
  tray.position.y = 0.02;
  root.add(tray);

  // Cream satin paper bed inside tray
  const bedShape = createRoundedRectShape(1.06, 0.72, 0.07);
  const bedGeo = t.geo(new THREE.ExtrudeGeometry(bedShape, { depth: 0.03, bevelEnabled: false }));
  bedGeo.rotateX(Math.PI / 2);
  const bed = new THREE.Mesh(bedGeo, boxInnerMat);
  bed.position.y = 0.052;
  root.add(bed);

  // Gold filigree rim lip
  const rimPts = [
    new THREE.Vector3(-0.56, 0.055, -0.39),
    new THREE.Vector3(0.56, 0.055, -0.39),
    new THREE.Vector3(0.56, 0.055, 0.39),
    new THREE.Vector3(-0.56, 0.055, 0.39),
  ];
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.15);
  root.add(new THREE.Mesh(t.geo(new THREE.TubeGeometry(rimCurve, 64, 0.012, 10, true)), goldTrimMat));

  // Open box lid angled gracefully behind the tray so all 6 macarons are showcased
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.03, -0.43);
  lidGroup.rotation.x = -1.08;
  const lidShape = createRoundedRectShape(1.22, 0.88, 0.11);
  const lidGeo = t.geo(
    new THREE.ExtrudeGeometry(lidShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 4,
    }),
  );
  lidGeo.rotateX(Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeo, boxOuterMat);
  lidMesh.position.set(0, 0.04, 0.44);
  lidGroup.add(lidMesh);

  // Satin ribbon stripe & bow across the front of the open lid
  const lidRibbon = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.13, 0.095, 0.9)), ribbonMat);
  lidRibbon.position.set(0, 0.01, 0.44);
  lidGroup.add(lidRibbon);
  root.add(lidGroup);

  // Front satin bow on the tray face
  addSatinRibbonBow(root, t, ribbonMat, [0, -0.09, 0.455], 0.72, 0);

  // Sculpted French Macaron shared LatheGeometry shell
  const shellPts = [
    new THREE.Vector2(0.0, 0.068),
    new THREE.Vector2(0.065, 0.065),
    new THREE.Vector2(0.115, 0.052),
    new THREE.Vector2(0.145, 0.026),
    new THREE.Vector2(0.152, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  const shellGeo = t.geo(new THREE.LatheGeometry(shellPts, 36));
  const piedGeo = t.geo(new THREE.TorusGeometry(0.142, 0.018, 12, 36));
  const fillingGeo = t.geo(new THREE.CylinderGeometry(0.138, 0.138, 0.038, 36));

  const macaronSpecs: Array<{ shell: string; cream: string; x: number; z: number }> = [
    { shell: '#F48FB1', cream: '#FFF1F2', x: -0.34, z: -0.17 }, // Rose
    { shell: '#9BD6A2', cream: '#FEF9C3', x: 0.0, z: -0.17 }, // Pistachio
    { shell: '#FDE08D', cream: '#FFFBEB', x: 0.34, z: -0.17 }, // Vanilla Gold
    { shell: '#C4B5FD', cream: '#F5F3FF', x: -0.34, z: 0.17 }, // Lavender
    { shell: '#FDBA74', cream: '#FFF7ED', x: 0.0, z: 0.17 }, // Peach
    { shell: '#99F6E4', cream: '#F0FDFA', x: 0.34, z: 0.17 }, // Mint
  ];

  for (const spec of macaronSpecs) {
    const mac = new THREE.Group();
    const sMat = makePhysical(t, {
      color: spec.shell,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.35,
    });
    const piedMat = makeStandard(t, { color: spec.shell, roughness: 0.85 });
    const fMat = makePhysical(t, {
      color: spec.cream,
      roughness: 0.25,
      clearcoat: 0.55,
    });

    const bottomShell = new THREE.Mesh(shellGeo, sMat);
    bottomShell.rotation.x = Math.PI;
    bottomShell.position.y = 0.072;
    mac.add(bottomShell);

    const lowerPied = new THREE.Mesh(piedGeo, piedMat);
    lowerPied.rotation.x = Math.PI / 2;
    lowerPied.position.y = 0.076;
    mac.add(lowerPied);

    const filling = new THREE.Mesh(fillingGeo, fMat);
    filling.position.y = 0.098;
    mac.add(filling);

    const upperPied = new THREE.Mesh(piedGeo, piedMat);
    upperPied.rotation.x = Math.PI / 2;
    upperPied.position.y = 0.122;
    mac.add(upperPied);

    const topShell = new THREE.Mesh(shellGeo, sMat);
    topShell.position.y = 0.125;
    mac.add(topShell);

    mac.position.set(spec.x, 0.055, spec.z);
    // Slight editorial tilt so the layered cream filling catches the camera
    mac.rotation.x = 0.14;
    root.add(mac);
  }

  return root;
}

// ============================================================================
// 5. MATCHA TRUFFLE TIN (Brushed Brass Patisserie Tin + Matcha Ganache)
// ============================================================================
function buildTruffleTin3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();

  const brassMat = makePhysical(t, {
    color: '#D4AA4D',
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.3,
  });
  const darkBrassMat = makeStandard(t, { color: '#8C6A25', roughness: 0.34, metalness: 0.82 });
  const velvetInsertMat = makePhysical(t, {
    color: '#2A1811',
    roughness: 0.88,
    sheen: 0.65,
    sheenColor: new THREE.Color('#5C3A28'),
  });

  // Sculpted brushed brass cylindrical tin base via LatheGeometry
  const tinPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.54, 0.0),
    new THREE.Vector2(0.57, 0.03),
    new THREE.Vector2(0.57, 0.28),
    new THREE.Vector2(0.59, 0.31),
    new THREE.Vector2(0.56, 0.33),
    new THREE.Vector2(0.53, 0.31),
    new THREE.Vector2(0.53, 0.24),
    new THREE.Vector2(0.0, 0.24),
  ];
  const tin = new THREE.Mesh(t.geo(new THREE.LatheGeometry(tinPts, 52)), brassMat);
  tin.position.y = -0.22;
  root.add(tin);

  // Decorative embossed gold band around tin waist
  const waistBand = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.574, 0.012, 12, 52)), darkBrassMat);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.y = -0.06;
  root.add(waistBand);

  // Dark cocoa velvet bed inside tin
  const bed = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.525, 0.525, 0.04, 44)), velvetInsertMat);
  bed.position.y = 0.025;
  root.add(bed);

  // Tilted brushed brass lid resting behind the tin
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.31, -0.58);
  lidGroup.rotation.x = 0.52;
  const lidPts = [
    new THREE.Vector2(0.0, 0.065),
    new THREE.Vector2(0.53, 0.065),
    new THREE.Vector2(0.585, 0.045),
    new THREE.Vector2(0.595, 0.0),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.55, 0.038),
    new THREE.Vector2(0.0, 0.038),
  ];
  lidGroup.add(new THREE.Mesh(t.geo(new THREE.LatheGeometry(lidPts, 52)), brassMat));
  // Subtle green ceremonial emblem medallion on lid center
  const sealMat = makePhysical(t, { color: '#4D7C0F', roughness: 0.45, clearcoat: 0.4 });
  const seal = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 32)), sealMat);
  seal.position.y = 0.068;
  lidGroup.add(seal);
  root.add(lidGroup);

  // 7 hand-rolled ceremonial Kyoto matcha-dusted truffles in fluted paper liners
  const linerMat = makeStandard(t, { color: '#3E2517', roughness: 0.78, side: THREE.DoubleSide });
  const matchaMat = makePhysical(t, {
    color: '#5C8A28',
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#BEF264'),
  });
  const chocoDrizzleMat = makePhysical(t, {
    color: '#2B160E',
    roughness: 0.16,
    clearcoat: 0.92,
  });
  const goldLeafMat = makeStandard(t, { color: '#FACC15', roughness: 0.18, metalness: 0.95 });

  // Fluted paper cup geometry
  const linerGeo = t.geo(new THREE.CylinderGeometry(0.145, 0.115, 0.095, 24, 1, true));
  const lPos = linerGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const x = lPos.getX(i);
    const y = lPos.getY(i);
    const z = lPos.getZ(i);
    const a = Math.atan2(z, x);
    const flute = 1 + Math.sin(a * 12) * 0.055 * ((y + 0.0475) / 0.095);
    lPos.setXYZ(i, x * flute, y, z * flute);
  }
  lPos.needsUpdate = true;
  linerGeo.computeVertexNormals();

  const truffleGeo = t.geo(new THREE.SphereGeometry(0.118, 28, 22));
  const flakeGeo = t.geo(new THREE.OctahedronGeometry(0.018, 0));

  const trufflePositions: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    trufflePositions.push([Math.cos(a) * 0.31, Math.sin(a) * 0.31]);
  }

  for (let idx = 0; idx < trufflePositions.length; idx++) {
    const [tx, tz] = trufflePositions[idx];
    const unit = new THREE.Group();
    unit.position.set(tx, 0.045, tz);

    const liner = new THREE.Mesh(linerGeo, linerMat);
    liner.position.y = 0.048;
    unit.add(liner);

    const ball = new THREE.Mesh(truffleGeo, matchaMat);
    ball.scale.set(1.02, 0.92, 1.02);
    ball.position.y = 0.115;
    unit.add(ball);

    // Glossy dark chocolate drizzle ribbons arcing over truffle crown
    for (let d = -1; d <= 1; d++) {
      const zOff = d * 0.036;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.088, 0.155, zOff - 0.01),
        new THREE.Vector3(-0.025, 0.215, zOff + 0.012),
        new THREE.Vector3(0.035, 0.212, zOff - 0.01),
        new THREE.Vector3(0.088, 0.155, zOff + 0.01),
      ]);
      unit.add(
        new THREE.Mesh(t.geo(new THREE.TubeGeometry(curve, 18, 0.0075, 8, false)), chocoDrizzleMat),
      );
    }

    // Gold leaf flake garnish on center & alternating truffles
    if (idx === 0 || idx % 2 === 1) {
      const flake = new THREE.Mesh(flakeGeo, goldLeafMat);
      flake.position.set(0.015, 0.228, -0.01);
      flake.scale.set(1.2, 0.35, 0.9);
      flake.rotation.set(0.2, idx, 0.4);
      unit.add(flake);
    }

    root.add(unit);
  }

  return root;
}

// ============================================================================
// 6. ARTISAN HONEY TEA SET (Glazed Teapot + 2 Tasting Cups + Honey Jar + Tray)
// ============================================================================
function buildTeaSet3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();

  const walnutMat = makePhysical(t, {
    color: '#6E4427',
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.35,
  });
  const ceramicGoldMat = makePhysical(t, {
    color: '#D99B38',
    roughness: 0.18,
    metalness: 0.06,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });
  const stonewareCreamMat = makePhysical(t, {
    color: '#F5EFE6',
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.78,
  });
  const teaLiquidMat = makePhysical(t, {
    color: '#F59E0B',
    roughness: 0.1,
    clearcoat: 1.0,
    emissive: new THREE.Color('#B45309'),
    emissiveIntensity: 0.18,
  });

  // Sculpted walnut wooden serving tray
  const trayShape = createRoundedRectShape(1.42, 0.96, 0.16);
  const trayGeo = t.geo(
    new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 4,
    }),
  );
  trayGeo.rotateX(Math.PI / 2);
  const tray = new THREE.Mesh(trayGeo, walnutMat);
  tray.position.y = -0.26;
  root.add(tray);

  // Centerpiece glazed honey-amber stoneware teapot (LatheGeometry, 48 seg)
  const potGroup = new THREE.Group();
  potGroup.position.set(-0.18, -0.24, -0.04);

  const potPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.25, 0.03),
    new THREE.Vector2(0.36, 0.14),
    new THREE.Vector2(0.39, 0.28),
    new THREE.Vector2(0.35, 0.42),
    new THREE.Vector2(0.24, 0.51),
    new THREE.Vector2(0.2, 0.54),
    new THREE.Vector2(0.18, 0.54),
    new THREE.Vector2(0.18, 0.49),
  ];
  potGroup.add(new THREE.Mesh(t.geo(new THREE.LatheGeometry(potPts, 48)), ceramicGoldMat));

  // Cream stoneware domed lid + turned gold knob
  const lidPts = [
    new THREE.Vector2(0.0, 0.61),
    new THREE.Vector2(0.12, 0.595),
    new THREE.Vector2(0.195, 0.555),
    new THREE.Vector2(0.205, 0.535),
    new THREE.Vector2(0.0, 0.535),
  ];
  potGroup.add(new THREE.Mesh(t.geo(new THREE.LatheGeometry(lidPts, 40)), stonewareCreamMat));
  const knob = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.048, 20, 16)), ceramicGoldMat);
  knob.position.y = 0.64;
  potGroup.add(knob);

  // S-curved pouring spout
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.22, 0),
    new THREE.Vector3(-0.46, 0.28, 0),
    new THREE.Vector3(-0.52, 0.42, 0),
    new THREE.Vector3(-0.57, 0.49, 0),
  ]);
  potGroup.add(
    new THREE.Mesh(t.geo(new THREE.TubeGeometry(spoutCurve, 28, 0.042, 14, false)), ceramicGoldMat),
  );

  // Arched stoneware handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.31, 0.44, 0),
    new THREE.Vector3(0.51, 0.43, 0),
    new THREE.Vector3(0.53, 0.26, 0),
    new THREE.Vector3(0.35, 0.16, 0),
  ]);
  potGroup.add(
    new THREE.Mesh(t.geo(new THREE.TubeGeometry(handleCurve, 28, 0.032, 14, false)), ceramicGoldMat),
  );

  // Chamomile blossom accent on front of teapot
  const petalMat = makeStandard(t, { color: '#FFFFFF', roughness: 0.35 });
  const centerMat = makeStandard(t, { color: '#F59E0B', roughness: 0.3 });
  const blossom = new THREE.Group();
  blossom.position.set(0, 0.28, 0.39);
  blossom.add(new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.024, 14, 12)), centerMat));
  const cPetalGeo = t.geo(new THREE.SphereGeometry(0.018, 10, 8));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cp = new THREE.Mesh(cPetalGeo, petalMat);
    cp.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, -0.004);
    cp.scale.set(1.1, 0.8, 0.4);
    blossom.add(cp);
  }
  potGroup.add(blossom);
  root.add(potGroup);

  // Two stoneware tasting cups filled with golden chamomile honey tea
  const cupPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.135, 0.07),
    new THREE.Vector2(0.145, 0.17),
    new THREE.Vector2(0.132, 0.175),
    new THREE.Vector2(0.118, 0.07),
    new THREE.Vector2(0.0, 0.035),
  ];
  const cupGeo = t.geo(new THREE.LatheGeometry(cupPts, 36));
  const teaDiscGeo = t.geo(new THREE.CircleGeometry(0.128, 32));

  const cupSpots: Array<[number, number]> = [
    [0.44, 0.16],
    [0.46, -0.18],
  ];
  for (const [cx, cz] of cupSpots) {
    const cup = new THREE.Group();
    cup.position.set(cx, -0.24, cz);
    cup.add(new THREE.Mesh(cupGeo, stonewareCreamMat));
    const tea = new THREE.Mesh(teaDiscGeo, teaLiquidMat);
    tea.rotation.x = -Math.PI / 2;
    tea.position.y = 0.145;
    cup.add(tea);
    root.add(cup);
  }

  // Miniature wildflower honey jar with wooden dipper
  const jarGroup = new THREE.Group();
  jarGroup.position.set(0.18, -0.24, 0.25);
  const glassMat = makePhysical(t, {
    color: '#FFFBEB',
    roughness: 0.08,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const honeyInner = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.088, 0.092, 0.15, 28)), teaLiquidMat);
  honeyInner.position.y = 0.088;
  jarGroup.add(honeyInner);
  const jarShell = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.098, 0.102, 0.19, 32)), glassMat);
  jarShell.position.y = 0.102;
  jarShell.renderOrder = 2;
  jarGroup.add(jarShell);
  const dipperStick = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.011, 0.011, 0.28, 12)), walnutMat);
  dipperStick.position.set(0.025, 0.21, 0);
  dipperStick.rotation.z = -0.28;
  jarGroup.add(dipperStick);
  root.add(jarGroup);

  return root;
}

// ============================================================================
// PROCEDURAL CANVAS TEXTURES FOR CAFE BEVERAGES (SRGBColorSpace)
// ============================================================================
function createLatteArtTexture(t: BuilderTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
    grad.addColorStop(0, '#D98E46');
    grad.addColorStop(0.55, '#B86A28');
    grad.addColorStop(1, '#7C3F14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Creamy rosetta heart foam
    ctx.save();
    ctx.translate(128, 134);
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.bezierCurveTo(-76, 12, -84, -64, -32, -68);
    ctx.bezierCurveTo(-8, -70, 0, -44, 0, -34);
    ctx.bezierCurveTo(0, -44, 8, -70, 32, -68);
    ctx.bezierCurveTo(84, -64, 76, 12, 0, 56);
    ctx.closePath();
    ctx.fill();

    // Inner heart swirl
    ctx.fillStyle = '#DF9A52';
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.bezierCurveTo(-38, 4, -40, -34, -14, -36);
    ctx.bezierCurveTo(-3, -36, 0, -24, 0, -18);
    ctx.bezierCurveTo(0, -24, 3, -36, 14, -36);
    ctx.bezierCurveTo(40, -34, 38, 4, 0, 28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Caramel drizzle crosshatch
    ctx.strokeStyle = 'rgba(154, 72, 16, 0.72)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(36, 128 + i * 28);
      ctx.quadraticCurveTo(128, 114 + i * 28, 220, 128 + i * 28);
      ctx.stroke();
    }
  }
  const tex = t.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEspressoCremaTexture(t: BuilderTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    grad.addColorStop(0, '#D98A3C');
    grad.addColorStop(0.55, '#9A4E16');
    grad.addColorStop(1, '#451A03');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Tiger striping flecks
    ctx.strokeStyle = 'rgba(72, 28, 6, 0.55)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 9; i++) {
      const r = 24 + i * 10;
      ctx.beginPath();
      ctx.arc(128, 128, r, i * 0.7, i * 0.7 + 1.8);
      ctx.stroke();
    }
  }
  const tex = t.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIcedLatteSwirlTexture(t: BuilderTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#5C2C10');
    grad.addColorStop(0.32, '#9A5220');
    grad.addColorStop(0.62, '#E2B482');
    grad.addColorStop(0.84, '#F8E7D2');
    grad.addColorStop(1, '#FFF9F0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Marbled cold milk ribbons swirling through espresso
    ctx.strokeStyle = 'rgba(255, 248, 238, 0.55)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(0, 82 + k * 24);
      ctx.bezierCurveTo(64, 54 + k * 24, 192, 118 + k * 24, 256, 82 + k * 24);
      ctx.stroke();
    }
  }
  const tex = t.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// ============================================================================
// 7–15. STUDIO-GRADE CAFE FOOD & DRINK 3D MODELS
// ============================================================================
function buildStudioCupMesh(
  t: BuilderTracker,
  cupMat: THREE.Material,
  height: number,
  topRadius: number,
  bottomRadius: number,
): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(bottomRadius * 0.92, 0.0),
    new THREE.Vector2(bottomRadius, height * 0.08),
    new THREE.Vector2(bottomRadius + (topRadius - bottomRadius) * 0.52, height * 0.42),
    new THREE.Vector2(topRadius * 0.98, height * 0.85),
    new THREE.Vector2(topRadius, height),
    new THREE.Vector2(topRadius - 0.026, height + 0.008),
    new THREE.Vector2(topRadius - 0.042, height * 0.82),
    new THREE.Vector2(bottomRadius * 0.8, height * 0.14),
    new THREE.Vector2(0.0, height * 0.12),
  ];
  g.add(new THREE.Mesh(t.geo(new THREE.LatheGeometry(pts, 48)), cupMat));

  // Ergonomic curved ceramic ear handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(topRadius * 0.94, height * 0.8, 0),
    new THREE.Vector3(topRadius + height * 0.34, height * 0.78, 0),
    new THREE.Vector3(topRadius + height * 0.32, height * 0.38, 0),
    new THREE.Vector3(bottomRadius + (topRadius - bottomRadius) * 0.4, height * 0.25, 0),
  ]);
  const handle = new THREE.Mesh(
    t.geo(new THREE.TubeGeometry(handleCurve, 28, Math.max(0.024, height * 0.062), 14, false)),
    cupMat,
  );
  handle.scale.set(1, 1, 0.72);
  g.add(handle);
  return g;
}

function buildLatteShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FBF6EE', true, 0.62);

  const cupMat = makePhysical(t, {
    color: '#FBF3E6',
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const cup = buildStudioCupMesh(t, cupMat, 0.54, 0.37, 0.23);
  cup.position.y = 0.048;
  root.add(cup);

  // Domed latte art foam surface with CanvasTexture
  const foamTex = createLatteArtTexture(t);
  const foamMat = makePhysical(t, {
    map: foamTex,
    roughness: 0.34,
    clearcoat: 0.35,
  });
  const foam = new THREE.Mesh(
    t.geo(new THREE.SphereGeometry(0.342, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.38)),
    foamMat,
  );
  foam.scale.set(1, 0.26, 1);
  foam.position.y = 0.515;
  root.add(foam);

  // Polished stainless teaspoon resting on saucer
  const steelMat = makeStandard(t, { color: '#DCE3EC', roughness: 0.18, metalness: 0.92 });
  const spoonHandle = new THREE.Mesh(t.geo(new THREE.CapsuleGeometry(0.012, 0.36, 8, 14)), steelMat);
  spoonHandle.position.set(0.18, 0.088, 0.38);
  spoonHandle.rotation.set(0, 0.42, Math.PI / 2);
  root.add(spoonHandle);
  const spoonBowl = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.052, 18, 12)), steelMat);
  spoonBowl.scale.set(1.35, 0.32, 0.85);
  spoonBowl.position.set(0.38, 0.092, 0.29);
  spoonBowl.rotation.y = 0.42;
  root.add(spoonBowl);

  return root;
}

function buildEspressoShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#252D3A', true, 0.54);

  const demiMat = makePhysical(t, {
    color: '#1F2633',
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  const cup = buildStudioCupMesh(t, demiMat, 0.42, 0.28, 0.18);
  cup.position.y = 0.048;
  root.add(cup);

  // Gold demitasse lip accent
  const goldMat = makeStandard(t, { color: '#E2B659', roughness: 0.2, metalness: 0.88 });
  const rim = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.274, 0.01, 12, 44)), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.472;
  root.add(rim);

  const cremaTex = createEspressoCremaTexture(t);
  const cremaMat = makePhysical(t, { map: cremaTex, roughness: 0.26, clearcoat: 0.5 });
  const crema = new THREE.Mesh(t.geo(new THREE.CircleGeometry(0.252, 40)), cremaMat);
  crema.rotation.x = -Math.PI / 2;
  crema.position.y = 0.435;
  root.add(crema);

  return root;
}

function buildIcedLatteShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();

  // Smooth turned walnut coaster
  const coasterMat = makePhysical(t, { color: '#8A562E', roughness: 0.45, clearcoat: 0.3 });
  const coasterPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.45, 0.025),
    new THREE.Vector2(0.44, 0.06),
    new THREE.Vector2(0.39, 0.065),
    new THREE.Vector2(0.37, 0.048),
    new THREE.Vector2(0.0, 0.048),
  ];
  root.add(new THREE.Mesh(t.geo(new THREE.LatheGeometry(coasterPts, 48)), coasterMat));

  // Layered marbled espresso-milk inner drink core
  const swirlTex = createIcedLatteSwirlTexture(t);
  const liquidMat = makePhysical(t, {
    map: swirlTex,
    roughness: 0.22,
    clearcoat: 0.4,
  });
  const liquid = new THREE.Mesh(
    t.geo(new THREE.CylinderGeometry(0.305, 0.215, 0.72, 44)),
    liquidMat,
  );
  liquid.position.y = 0.43;
  root.add(liquid);

  // Translucent glossy clear iced cup shell
  const glassMat = makePhysical(t, {
    color: '#EAF6FF',
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false,
  });
  const cupPts = [
    new THREE.Vector2(0.228, 0.055),
    new THREE.Vector2(0.33, 0.84),
    new THREE.Vector2(0.355, 0.86),
    new THREE.Vector2(0.33, 0.875),
  ];
  const glassShell = new THREE.Mesh(t.geo(new THREE.LatheGeometry(cupPts, 48)), glassMat);
  glassShell.renderOrder = 3;
  root.add(glassShell);

  // 4 beveled crystal ice cubes nestled at top of drink
  const iceShape = createRoundedRectShape(0.125, 0.125, 0.028);
  const iceGeo = t.geo(
    new THREE.ExtrudeGeometry(iceShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 3,
    }),
  );
  iceGeo.center();
  const iceMat = makePhysical(t, {
    color: '#E0F2FE',
    roughness: 0.08,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const iceSpots: Array<[number, number, number, number, number]> = [
    [-0.1, 0.77, 0.08, 0.25, 0.4],
    [0.11, 0.79, 0.04, -0.32, 0.2],
    [-0.04, 0.81, -0.11, 0.18, -0.35],
    [0.08, 0.75, -0.09, -0.2, 0.5],
  ];
  for (const [ix, iy, iz, rx, rz] of iceSpots) {
    const cube = new THREE.Mesh(iceGeo, iceMat);
    cube.position.set(ix, iy, iz);
    cube.rotation.set(rx, ix * 3, rz);
    cube.renderOrder = 2;
    root.add(cube);
  }

  // Clear domed café sip lid
  const dome = new THREE.Mesh(
    t.geo(new THREE.SphereGeometry(0.338, 44, 24, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    glassMat,
  );
  dome.scale.set(1, 0.72, 1);
  dome.position.y = 0.85;
  dome.renderOrder = 4;
  root.add(dome);

  const lidRim = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.34, 0.02, 14, 48)), glassMat);
  lidRim.rotation.x = Math.PI / 2;
  lidRim.position.y = 0.86;
  lidRim.renderOrder = 4;
  root.add(lidRim);

  // Botanical mint leaf garnish under dome
  const mintGeo = createLeafGeometry(t, 0.17, 0.09, 0.008);
  const mintMat = makePhysical(t, { color: '#10B981', roughness: 0.42, clearcoat: 0.3 });
  for (const side of [-1, 1] as const) {
    const leaf = new THREE.Mesh(mintGeo, mintMat);
    leaf.position.set(side * 0.04, 0.85, 0.08);
    leaf.rotation.set(0.65, side * 0.6, side * 0.35);
    root.add(leaf);
  }

  // Glossy reusable botanical straw
  const strawMat = makePhysical(t, { color: '#0EA5E9', roughness: 0.18, clearcoat: 0.85 });
  const straw = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.025, 0.025, 1.18, 20)), strawMat);
  straw.position.set(0.08, 0.74, -0.02);
  straw.rotation.z = -0.14;
  root.add(straw);

  return root;
}

function buildHotMochaShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#F8F0E5', false, 0.58);

  const mugMat = makePhysical(t, {
    color: '#A53835',
    roughness: 0.2,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const mug = buildStudioCupMesh(t, mugMat, 0.58, 0.35, 0.31);
  mug.position.y = 0.048;
  root.add(mug);

  // Velvety dark cocoa surface
  const cocoaMat = makePhysical(t, { color: '#3E1D11', roughness: 0.24, clearcoat: 0.7 });
  const cocoa = new THREE.Mesh(t.geo(new THREE.CircleGeometry(0.315, 36)), cocoaMat);
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.575;
  root.add(cocoa);

  // Spiraling piped whipped cream swirl (helical CatmullRomCurve3 TubeGeometry)
  const creamMat = makePhysical(t, {
    color: '#FFFDF8',
    roughness: 0.28,
    clearcoat: 0.45,
  });
  const swirlPts: THREE.Vector3[] = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const angle = u * Math.PI * 5.2;
    const rad = (1 - Math.pow(u, 0.88)) * 0.245;
    const y = 0.58 + u * 0.29;
    swirlPts.push(new THREE.Vector3(Math.cos(angle) * rad, y, Math.sin(angle) * rad));
  }
  const swirlCurve = new THREE.CatmullRomCurve3(swirlPts);
  const swirlGeo = t.geo(new THREE.TubeGeometry(swirlCurve, 72, 0.062, 16, false));
  // Taper tip smoothly
  const sPos = swirlGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const y = sPos.getY(i);
    const ratio = THREE.MathUtils.clamp((y - 0.56) / 0.34, 0, 1);
    const shrink = 1 - ratio * 0.45;
    sPos.setX(i, sPos.getX(i) * shrink);
    sPos.setZ(i, sPos.getZ(i) * shrink);
  }
  sPos.needsUpdate = true;
  swirlGeo.computeVertexNormals();
  root.add(new THREE.Mesh(swirlGeo, creamMat));

  // Glossy dark chocolate drizzle arcing over the whipped cream
  const drizzleMat = makePhysical(t, { color: '#3B1B0F', roughness: 0.14, clearcoat: 0.95 });
  for (let d = 0; d < 3; d++) {
    const a0 = (d / 3) * Math.PI * 2;
    const dCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a0) * 0.26, 0.6, Math.sin(a0) * 0.26),
      new THREE.Vector3(Math.cos(a0 + 0.5) * 0.19, 0.72, Math.sin(a0 + 0.5) * 0.19),
      new THREE.Vector3(Math.cos(a0 + 1.1) * 0.1, 0.82, Math.sin(a0 + 1.1) * 0.1),
      new THREE.Vector3(Math.cos(a0 + 1.7) * 0.03, 0.88, Math.sin(a0 + 1.7) * 0.03),
    ]);
    root.add(new THREE.Mesh(t.geo(new THREE.TubeGeometry(dCurve, 24, 0.011, 8, false)), drizzleMat));
  }

  return root;
}

function buildCroissantShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FAF6EF', true, 0.68);

  // Smooth laminated French croissant built from 9 sculpted overlapping crescent segments
  const pastryColors = [
    '#B8621B',
    '#D07B27',
    '#E09234',
    '#EDA642',
    '#F2B44E',
    '#EDA642',
    '#E09234',
    '#D07B27',
    '#B8621B',
  ];
  const baseGeo = t.geo(new THREE.SphereGeometry(1, 28, 22));
  const segCount = pastryColors.length;

  for (let i = 0; i < segCount; i++) {
    const u = (i / (segCount - 1)) * 2 - 1; // -1 .. 1
    const absU = Math.abs(u);
    const arcAngle = u * 1.18;
    const arcRadius = 0.44;
    const cx = Math.sin(arcAngle) * arcRadius;
    const cz = (1 - Math.cos(arcAngle)) * arcRadius - 0.12;
    const radiusY = (1 - absU * absU * 0.62) * 0.21;
    const radiusX = (1 - absU * absU * 0.46) * 0.165;
    const radiusZ = (1 - absU * absU * 0.55) * 0.22;

    const segMat = makePhysical(t, {
      color: pastryColors[i],
      roughness: 0.36 + absU * 0.12,
      metalness: 0.02,
      clearcoat: 0.48 - absU * 0.18,
      clearcoatRoughness: 0.26,
    });

    const seg = new THREE.Mesh(baseGeo, segMat);
    seg.position.set(cx, 0.055 + radiusY * 0.85, cz);
    seg.rotation.y = -arcAngle * 0.92;
    seg.rotation.z = u * 0.16;
    seg.scale.set(radiusX, radiusY, radiusZ);
    root.add(seg);
  }

  return root;
}

function buildClubSandwichShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FAF6EF', true, 0.72);

  // Rounded triangular sandwich bread shape (NOT a raw 3-sided cylinder!)
  const makeTriShape = (size: number, cornerR: number): THREE.Shape => {
    const s = new THREE.Shape();
    const p1 = new THREE.Vector2(-size * 0.52, -size * 0.42);
    const p2 = new THREE.Vector2(size * 0.52, -size * 0.42);
    const p3 = new THREE.Vector2(0, size * 0.55);
    const lerp = (a: THREE.Vector2, b: THREE.Vector2, f: number) =>
      new THREE.Vector2(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
    const f = cornerR;
    const a1 = lerp(p1, p2, f);
    const a2 = lerp(p2, p1, f);
    const b1 = lerp(p2, p3, f);
    const b2 = lerp(p3, p2, f);
    const c1 = lerp(p3, p1, f);
    const c2 = lerp(p1, p3, f);
    s.moveTo(a1.x, a1.y);
    s.lineTo(a2.x, a2.y);
    s.quadraticCurveTo(p2.x, p2.y, b1.x, b1.y);
    s.lineTo(b2.x, b2.y);
    s.quadraticCurveTo(p3.x, p3.y, c1.x, c1.y);
    s.lineTo(c2.x, c2.y);
    s.quadraticCurveTo(p1.x, p1.y, a1.x, a1.y);
    return s;
  };

  const breadGeo = t.geo(
    new THREE.ExtrudeGeometry(makeTriShape(0.84, 0.12), {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.016,
      bevelSegments: 3,
    }),
  );
  breadGeo.rotateX(Math.PI / 2);

  const crustMat = makeStandard(t, { color: '#C88438', roughness: 0.68 });
  const crumbMat = makeStandard(t, { color: '#F7DFAC', roughness: 0.76 });
  const tomatoMat = makePhysical(t, { color: '#DC2626', roughness: 0.22, clearcoat: 0.65 });
  const cheeseMat = makePhysical(t, { color: '#FACC15', roughness: 0.34, clearcoat: 0.3 });
  const turkeyMat = makeStandard(t, { color: '#E8B89A', roughness: 0.58 });
  const lettuceMat = makePhysical(t, { color: '#22C55E', roughness: 0.44, clearcoat: 0.25 });

  const buildHalf = (yBase: number, xOff: number, zOff: number, rotY: number) => {
    const half = new THREE.Group();
    half.position.set(xOff, yBase, zOff);
    half.rotation.y = rotY;

    // Bottom toasted slice
    const b1 = new THREE.Mesh(breadGeo, crustMat);
    b1.position.y = 0.075;
    half.add(b1);

    // Ruffled wavy lettuce edge
    const lPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rad = 0.31 + Math.sin(a * 9) * 0.045;
      lPts.push(new THREE.Vector3(Math.cos(a) * rad, 0.115 + Math.cos(a * 7) * 0.016, Math.sin(a) * rad));
    }
    const lettuceCurve = new THREE.CatmullRomCurve3(lPts, true);
    half.add(new THREE.Mesh(t.geo(new THREE.TubeGeometry(lettuceCurve, 48, 0.028, 10, true)), lettuceMat));

    // Sliced tomatoes (2 overlapping rounds)
    const tomGeo = t.geo(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 28));
    for (const [tx, tz] of [[-0.12, 0.05], [0.13, 0.06], [0, -0.12]] as const) {
      const tom = new THREE.Mesh(tomGeo, tomatoMat);
      tom.position.set(tx, 0.145, tz);
      half.add(tom);
    }

    // Melted cheddar cheese layer slightly rotated so corners peek out
    const cheeseGeo = t.geo(
      new THREE.ExtrudeGeometry(makeTriShape(0.76, 0.08), { depth: 0.022, bevelEnabled: false }),
    );
    cheeseGeo.rotateX(Math.PI / 2);
    const cheese = new THREE.Mesh(cheeseGeo, cheeseMat);
    cheese.position.y = 0.185;
    cheese.rotation.y = 0.22;
    half.add(cheese);

    // Savory roasted filling layer
    const meat = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.28, 0.3, 0.042, 24)), turkeyMat);
    meat.position.y = 0.21;
    half.add(meat);

    // Top toasted bread slice
    const b2 = new THREE.Mesh(breadGeo, crumbMat);
    b2.position.y = 0.295;
    half.add(b2);
    const topCrust = new THREE.Mesh(breadGeo, crustMat);
    topCrust.scale.set(1.015, 0.55, 1.015);
    topCrust.position.y = 0.305;
    half.add(topCrust);

    // Bamboo cocktail pick + pimento-stuffed green olive
    const pickMat = makeStandard(t, { color: '#E8CFA2', roughness: 0.58 });
    const pick = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.011, 0.008, 0.34, 12)), pickMat);
    pick.position.set(0, 0.42, 0.02);
    half.add(pick);

    const oliveMat = makePhysical(t, { color: '#65A30D', roughness: 0.25, clearcoat: 0.65 });
    const olive = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.058, 22, 16)), oliveMat);
    olive.scale.set(1.15, 0.92, 0.92);
    olive.position.set(0, 0.49, 0.02);
    half.add(olive);

    const pimento = new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.024, 14, 12)), tomatoMat);
    pimento.position.set(0.052, 0.49, 0.02);
    half.add(pimento);

    root.add(half);
  };

  buildHalf(0.048, -0.05, 0.06, 0.24);
  buildHalf(0.11, 0.18, -0.14, -2.55);

  return root;
}

function buildCinnamonRollShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FAF6EF', true, 0.64);

  const doughMat = makePhysical(t, {
    color: '#D5873B',
    roughness: 0.52,
    clearcoat: 0.22,
  });
  const cinnamonMat = makeStandard(t, { color: '#5C2A0C', roughness: 0.72 });
  const icingMat = makePhysical(t, {
    color: '#FFFDF7',
    roughness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });

  // True 3D Archimedean spiral wound pastry roll via TubeGeometry
  const spiralPts: THREE.Vector3[] = [];
  const cinPts: THREE.Vector3[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const angle = u * Math.PI * 5.2;
    const r = 0.03 + u * 0.34;
    const h = 0.22 - u * 0.025;
    spiralPts.push(new THREE.Vector3(Math.cos(angle) * r, h, Math.sin(angle) * r));
    cinPts.push(new THREE.Vector3(Math.cos(angle) * (r + 0.036), h + 0.095, Math.sin(angle) * (r + 0.036)));
  }
  const doughCurve = new THREE.CatmullRomCurve3(spiralPts);
  const doughMesh = new THREE.Mesh(
    t.geo(new THREE.TubeGeometry(doughCurve, 96, 0.082, 18, false)),
    doughMat,
  );
  doughMesh.scale.set(1, 1.55, 1);
  doughMesh.position.y = -0.12;
  root.add(doughMesh);

  // Rich dark caramelized cinnamon swirl seam nestled along top of spiral
  const cinCurve = new THREE.CatmullRomCurve3(cinPts);
  root.add(
    new THREE.Mesh(t.geo(new THREE.TubeGeometry(cinCurve, 80, 0.022, 10, false)), cinnamonMat),
  );

  // Organic glossy cascading cream-cheese glaze cap with smooth drips
  const icingGeo = t.geo(new THREE.SphereGeometry(0.39, 44, 24, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const iPos = icingGeo.attributes.position;
  for (let i = 0; i < iPos.count; i++) {
    const x = iPos.getX(i);
    const y = iPos.getY(i);
    const z = iPos.getZ(i);
    const angle = Math.atan2(z, x);
    const edgeFactor = Math.max(0, 1 - y / 0.39);
    const drip = Math.sin(angle * 6 + 0.4) * 0.065 * edgeFactor + Math.cos(angle * 4) * 0.035 * edgeFactor;
    iPos.setXYZ(i, x * (1 + drip * 0.25), y * 0.36 - Math.max(0, drip) * 1.4, z * (1 + drip * 0.25));
  }
  iPos.needsUpdate = true;
  icingGeo.computeVertexNormals();
  const icing = new THREE.Mesh(icingGeo, icingMat);
  icing.position.y = 0.285;
  root.add(icing);

  return root;
}

function buildDonutShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FAF6EF', true, 0.64);

  const doughMat = makePhysical(t, {
    color: '#E09B4B',
    roughness: 0.62,
    clearcoat: 0.14,
  });
  const glazeMat = makePhysical(t, {
    color: '#EC4899',
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
  });

  // Plump high-segment cake donut ring
  const dough = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.32, 0.155, 32, 64)), doughMat);
  dough.rotation.x = Math.PI / 2;
  dough.position.y = 0.205;
  root.add(dough);

  // Sculpted wavy glossy strawberry glaze cap covering upper donut hemisphere
  const glazeGeo = t.geo(new THREE.TorusGeometry(0.32, 0.162, 28, 64));
  glazeGeo.rotateX(Math.PI / 2);
  const gPos = glazeGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const y = gPos.getY(i);
    const z = gPos.getZ(i);
    const a = Math.atan2(z, x);
    const dripLimit = -0.015 + Math.sin(a * 7) * 0.032 + Math.cos(a * 5) * 0.018;
    if (y < dripLimit) {
      gPos.setY(i, dripLimit);
    }
  }
  gPos.needsUpdate = true;
  glazeGeo.computeVertexNormals();
  const glaze = new THREE.Mesh(glazeGeo, glazeMat);
  glaze.position.y = 0.215;
  root.add(glaze);

  // 18 colorful glossy sugar sprinkles scattered evenly around the glaze crown
  const sprinkleGeo = t.geo(new THREE.CapsuleGeometry(0.015, 0.042, 6, 10));
  const sprinkleHexes = ['#FEF08A', '#6EE7B7', '#FFFFFF', '#7DD3FC', '#FDBA74'];
  const sprinkleMats = sprinkleHexes.map((hex) =>
    makePhysical(t, { color: hex, roughness: 0.18, clearcoat: 0.85 }),
  );
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.15;
    const rad = 0.26 + (i % 3) * 0.055;
    const yOff = 0.365 - Math.abs(rad - 0.32) * 0.42;
    const sp = new THREE.Mesh(sprinkleGeo, sprinkleMats[i % sprinkleMats.length]);
    sp.position.set(Math.cos(a) * rad, yOff, Math.sin(a) * rad);
    sp.rotation.set(Math.PI / 2 + ((i % 3) - 1) * 0.18, 0, a + i * 0.7);
    root.add(sp);
  }

  return root;
}

function buildMuffinShowcase3D(t: BuilderTracker): THREE.Group {
  const root = new THREE.Group();
  addPorcelainPlateMesh(root, t, '#FAF6EF', true, 0.62);

  // Fluted pleated bakery paper liner cup (24 radial pleats)
  const linerGeo = t.geo(new THREE.CylinderGeometry(0.32, 0.23, 0.32, 72, 6, false));
  const lPos = linerGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const x = lPos.getX(i);
    const y = lPos.getY(i);
    const z = lPos.getZ(i);
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const topRatio = (y + 0.16) / 0.32;
      const pleat = 1 + Math.sin(a * 24) * 0.036 * (0.45 + 0.55 * topRatio);
      lPos.setX(i, x * pleat);
      lPos.setZ(i, z * pleat);
    }
  }
  lPos.needsUpdate = true;
  linerGeo.computeVertexNormals();
  const linerMat = makeStandard(t, { color: '#E2E8F0', roughness: 0.78 });
  const liner = new THREE.Mesh(linerGeo, linerMat);
  liner.position.y = 0.21;
  root.add(liner);

  // Sculpted mushroom-domed golden bakery muffin crown with organic baked rise
  const domeGeo = t.geo(new THREE.SphereGeometry(0.37, 44, 28));
  const dPos = domeGeo.attributes.position;
  for (let i = 0; i < dPos.count; i++) {
    const x = dPos.getX(i);
    const y = dPos.getY(i);
    const z = dPos.getZ(i);
    const a = Math.atan2(z, x);
    const bump = 1 + Math.sin(a * 5 + y * 6) * 0.038 + Math.cos(a * 3 - y * 4) * 0.025;
    const ny = y < 0 ? y * 0.38 : y * 0.84;
    dPos.setXYZ(i, x * bump, ny * bump, z * bump);
  }
  dPos.needsUpdate = true;
  domeGeo.computeVertexNormals();
  const muffinMat = makePhysical(t, {
    color: '#E19D4F',
    roughness: 0.64,
    clearcoat: 0.16,
  });
  const dome = new THREE.Mesh(domeGeo, muffinMat);
  dome.position.y = 0.38;
  root.add(dome);

  // 10 plump glossy indigo blueberries nestled into the golden batter
  const berryGeo = t.geo(new THREE.SphereGeometry(0.058, 18, 14));
  const berryMat = makePhysical(t, {
    color: '#2E2B7A',
    roughness: 0.26,
    clearcoat: 0.65,
    sheen: 0.45,
    sheenColor: new THREE.Color('#93C5FD'),
  });
  const berryCoords: Array<[number, number, number]> = [
    [0.14, 0.59, 0.12],
    [-0.18, 0.56, 0.11],
    [0.03, 0.65, -0.14],
    [-0.13, 0.59, -0.17],
    [0.24, 0.49, -0.08],
    [-0.26, 0.46, -0.02],
    [0.08, 0.49, 0.27],
    [-0.04, 0.67, 0.05],
    [0.19, 0.54, -0.21],
    [-0.15, 0.48, 0.25],
  ];
  for (const [bx, by, bz] of berryCoords) {
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.position.set(bx, by, bz);
    berry.scale.set(1.05, 0.88, 1.05);
    root.add(berry);
  }

  return root;
}

// ============================================================================
// PUBLIC BUILDER ENTRY POINTS
// ============================================================================
export function buildSpecialGiftShowcase3D(
  giftKind: CentralPlazaGiftPreviewKind,
): GiftShowcase3DBuildResult {
  const t = createTracker();
  let group: THREE.Group;
  switch (giftKind) {
    case 'rose_bouquet':
      group = buildRoseBouquet3D(t);
      break;
    case 'sunflower_bouquet':
      group = buildSunflowerBouquet3D(t);
      break;
    case 'lavender_bouquet':
      group = buildLavenderBouquet3D(t);
      break;
    case 'macaron_box':
      group = buildMacaronBox3D(t);
      break;
    case 'truffle_box':
      group = buildTruffleTin3D(t);
      break;
    case 'tea_set':
      group = buildTeaSet3D(t);
      break;
    default:
      group = buildMacaronBox3D(t);
      break;
  }
  group.name = `GiftShowcase3D_${giftKind}`;
  return { group, disposables: t.disposables };
}

export function buildCafeFoodShowcase3D(cafeFoodId: CafeMenuItemId): GiftShowcase3DBuildResult {
  const t = createTracker();
  let group: THREE.Group;
  switch (cafeFoodId) {
    case 'latte':
      group = buildLatteShowcase3D(t);
      break;
    case 'espresso':
      group = buildEspressoShowcase3D(t);
      break;
    case 'iced_latte':
      group = buildIcedLatteShowcase3D(t);
      break;
    case 'hot_mocha':
      group = buildHotMochaShowcase3D(t);
      break;
    case 'croissant':
      group = buildCroissantShowcase3D(t);
      break;
    case 'sandwich':
      group = buildClubSandwichShowcase3D(t);
      break;
    case 'cinnamon_roll':
      group = buildCinnamonRollShowcase3D(t);
      break;
    case 'donut':
      group = buildDonutShowcase3D(t);
      break;
    case 'muffin':
      group = buildMuffinShowcase3D(t);
      break;
    default:
      group = buildLatteShowcase3D(t);
      break;
  }
  group.name = `CafeShowcase3D_${cafeFoodId}`;
  return { group, disposables: t.disposables };
}
