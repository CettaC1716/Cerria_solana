import * as THREE from 'three';

export type HarborSupplyVisualKind = 'seafood_crate' | 'coconut_basket' | 'ice_cooler';
export type BotanistTaskKind = 'water_hydrangea' | 'clear_dry_leaves' | 'check_park_lamp';
export type BoutiqueTaskKind = 'collect_stock' | 'inspect_display';
export type ResidenceTaskKind = 'check_mailbox' | 'read_utility_meter' | 'tidy_front_garden';

function createGroundRingAndShadow(
  ringColorHex: number,
  innerColorHex: number,
  radius = 0.78,
): THREE.Group {
  const g = new THREE.Group();

  const shadowGeo = new THREE.CircleGeometry(radius * 0.82, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  g.add(shadowMesh);

  const outerRingGeo = new THREE.RingGeometry(radius * 0.8, radius, 32);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: ringColorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRingMesh.position.y = 0.04;
  g.add(outerRingMesh);

  const innerRingGeo = new THREE.RingGeometry(radius * 0.56, radius * 0.64, 28);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: innerColorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const innerRingMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRingMesh.position.y = 0.043;
  g.add(innerRingMesh);

  return g;
}

function createFloatingBeacon(
  diamondColorHex: number,
  haloColorHex: number,
  heightY = 1.32,
): THREE.Group {
  const beaconGroup = new THREE.Group();
  beaconGroup.position.y = heightY;
  beaconGroup.name = 'CitizenJobBeacon';

  const beaconDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: diamondColorHex }),
  );
  beaconDiamond.scale.set(1.0, 1.35, 1.0);
  const beaconHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.022, 8, 20),
    new THREE.MeshBasicMaterial({ color: haloColorHex }),
  );
  beaconHalo.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconDiamond, beaconHalo);
  return beaconGroup;
}

/**
 * Harbor Seafood Supply (Kai): multi-part wooden seafood crate, tropical coconut basket,
 * or chilled coastal ice cooler resting flush on the harbor pier/shore.
 */
export function buildHarborSupplyMesh(kind: HarborSupplyVisualKind): THREE.Group {
  const root = new THREE.Group();
  root.name = `HarborSupply_${kind}`;
  root.add(createGroundRingAndShadow(0x06b6d4, 0xa5f3fc, 0.84));

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb47b45, roughness: 0.84, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x784922, roughness: 0.9, metalness: 0.03 });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.22, metalness: 0.12 });
  const fishSilverMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.65 });
  const fishCoralMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.25 });
  const coolerBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.12 });
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08 });
  const coconutGreenMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.65, metalness: 0.04 });
  const coconutBrownMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.86, metalness: 0.03 });

  const propGroup = new THREE.Group();
  propGroup.position.y = 0.03;

  if (kind === 'seafood_crate') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.54), woodMat);
    base.position.y = 0.18;
    const slat1 = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.06, 0.57), darkWoodMat);
    slat1.position.y = 0.06;
    const slat2 = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.06, 0.57), darkWoodMat);
    slat2.position.y = 0.32;
    const iceBed = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.44), iceMat);
    iceBed.position.y = 0.36;

    const fish1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), fishSilverMat);
    fish1.scale.set(1.7, 0.65, 0.72);
    fish1.position.set(-0.14, 0.43, -0.06);
    fish1.rotation.y = 0.25;
    const fish2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), fishCoralMat);
    fish2.scale.set(1.65, 0.62, 0.7);
    fish2.position.set(0.14, 0.43, 0.08);
    fish2.rotation.y = -0.35;
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.015), whiteTrimMat);
    tag.position.set(0, 0.2, 0.28);

    propGroup.add(base, slat1, slat2, iceBed, fish1, fish2, tag);
  } else if (kind === 'coconut_basket') {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.38, 16), woodMat);
    basket.position.y = 0.19;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 20), darkWoodMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.38;
    const coco1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), coconutGreenMat);
    coco1.position.set(-0.13, 0.42, -0.05);
    const coco2 = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), coconutGreenMat);
    coco2.position.set(0.13, 0.41, 0.06);
    const coco3 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), coconutBrownMat);
    coco3.position.set(0.01, 0.48, -0.08);
    const coco4 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), coconutGreenMat);
    coco4.position.set(-0.04, 0.43, 0.14);

    propGroup.add(basket, rim, coco1, coco2, coco3, coco4);
  } else {
    // ice_cooler
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.46), coolerBlueMat);
    body.position.y = 0.21;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.09, 0.5), whiteTrimMat);
    lid.position.y = 0.465;
    const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 14, Math.PI), whiteTrimMat);
    handleL.rotation.z = Math.PI / 2;
    handleL.position.set(-0.38, 0.32, 0);
    const handleR = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 14, Math.PI), whiteTrimMat);
    handleR.rotation.z = -Math.PI / 2;
    handleR.position.set(0.38, 0.32, 0);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.03), fishCoralMat);
    latch.position.set(0, 0.41, 0.25);

    propGroup.add(body, lid, handleL, handleR, latch);
  }

  root.add(propGroup);
  root.add(createFloatingBeacon(0x06b6d4, 0xa5f3fc, 1.28));
  return root;
}

/**
 * City Photojournalist (Mira): glowing ground photo vantage ring with camera tripod pedestal
 * and rose-gold floating viewfinder beacon.
 */
export function buildPhotoLandmarkZoneMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'PhotojournalistLandmarkZone';
  root.add(createGroundRingAndShadow(0xf43f5e, 0xfda4af, 1.15));

  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.45 });
  const roseAccent = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.32, metalness: 0.2 });
  const lensGlass = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.14, metalness: 0.72 });

  const tripod = new THREE.Group();
  tripod.position.y = 0.03;

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.96, 8), matteBlack);
    leg.position.set(Math.cos(angle) * 0.22, 0.44, Math.sin(angle) * 0.22);
    leg.rotation.z = Math.cos(angle) * 0.28;
    leg.rotation.x = -Math.sin(angle) * 0.28;
    tripod.add(leg);
  }

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 12), matteBlack);
  head.position.y = 0.9;
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.16), matteBlack);
  camBody.position.y = 1.03;
  const camTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.12), roseAccent);
  camTop.position.set(0, 1.14, 0);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.12, 16), lensGlass);
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, 1.03, 0.13);

  tripod.add(head, camBody, camTop, camLens);
  root.add(tripod);
  root.add(createFloatingBeacon(0xf43f5e, 0xfecdd3, 1.78));
  return root;
}

/**
 * Park Botanist / Garden Care (Bima): hydrangea planter to water, dry autumn leaf mound to sweep,
 * or park lantern service box to inspect.
 */
export function buildBotanistTaskMesh(kind: BotanistTaskKind): THREE.Group {
  const root = new THREE.Group();
  root.name = `ParkBotanist_${kind}`;
  root.add(createGroundRingAndShadow(0x22c55e, 0xbbf7d0, 0.82));

  const terraMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, metalness: 0.03 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95, metalness: 0.02 });
  const leafGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72, metalness: 0.04 });
  const flowerBlueMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.55, metalness: 0.05 });
  const flowerLilacMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.55, metalness: 0.05 });
  const dryLeafMat1 = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.86, metalness: 0.02 });
  const dryLeafMat2 = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9, metalness: 0.02 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.75 });
  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.1,
  });

  const propGroup = new THREE.Group();
  propGroup.position.y = 0.03;

  if (kind === 'water_hydrangea') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.36, 16), terraMat);
    pot.position.y = 0.18;
    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.33, 0.06, 16), terraMat);
    potRim.position.y = 0.36;
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), soilMat);
    soil.position.y = 0.38;
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), leafGreenMat);
    foliage.scale.set(1.25, 0.78, 1.25);
    foliage.position.y = 0.52;
    const bloom1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), flowerBlueMat);
    bloom1.position.set(-0.15, 0.68, 0.06);
    const bloom2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), flowerLilacMat);
    bloom2.position.set(0.14, 0.66, -0.08);
    const bloom3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), flowerBlueMat);
    bloom3.position.set(0.02, 0.74, 0.1);
    propGroup.add(pot, potRim, soil, foliage, bloom1, bloom2, bloom3);
  } else if (kind === 'clear_dry_leaves') {
    const mound1 = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.26, 12), dryLeafMat1);
    mound1.position.set(-0.04, 0.13, 0.02);
    const mound2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.2, 10), dryLeafMat2);
    mound2.position.set(0.22, 0.1, -0.14);
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.65, 8), soilMat);
    twig.position.set(0.06, 0.18, 0.12);
    twig.rotation.set(0.2, 0.5, 1.25);
    const leafChip1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), dryLeafMat1);
    leafChip1.scale.set(1.2, 0.35, 0.9);
    leafChip1.position.set(-0.34, 0.05, 0.22);
    const leafChip2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), dryLeafMat2);
    leafChip2.scale.set(1.2, 0.35, 0.9);
    leafChip2.position.set(0.36, 0.05, 0.2);
    propGroup.add(mound1, mound2, twig, leafChip1, leafChip2);
  } else {
    // check_park_lamp: compact garden bollard lantern needing bulb check
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 12), bronzeMat);
    base.position.y = 0.06;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.74, 12), bronzeMat);
    pole.position.y = 0.49;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12), warmBulbMat);
    glass.position.y = 0.96;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.14, 12), bronzeMat);
    cap.position.y = 1.15;
    propGroup.add(base, pole, glass, cap);
  }

  root.add(propGroup);
  root.add(createFloatingBeacon(0x22c55e, 0xbbf7d0, 1.48));
  return root;
}

/**
 * Scooter Fleet Redistribution (Raka): composite stray rental scooter waiting for pickup.
 */
export function buildStrayScooterMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'StrayRentalScooter';
  root.add(createGroundRingAndShadow(0x0ea5e9, 0xbae6fd, 0.96));

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.32, metalness: 0.45 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.05 });
  const accentLime = new THREE.MeshStandardMaterial({ color: 0xb8ff3c, roughness: 0.35, metalness: 0.12 });

  const scooter = new THREE.Group();
  scooter.position.y = 0.03;
  scooter.rotation.z = 0.14; // parked casually on kickstand

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.92), darkMetal);
  deck.position.set(0, 0.18, 0);
  const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.78), accentLime);
  deckStripe.position.set(0, 0.22, 0);

  const frontWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.042, 10, 20), rubberMat);
  frontWheel.rotation.y = Math.PI / 2;
  frontWheel.position.set(0, 0.19, 0.48);
  const rearWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.042, 10, 20), rubberMat);
  rearWheel.rotation.y = Math.PI / 2;
  rearWheel.position.set(0, 0.19, -0.46);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.08, 12), frameMat);
  stem.position.set(0, 0.72, 0.38);
  stem.rotation.x = -0.22;

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 12), darkMetal);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.24, 0.26);

  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.07, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  headlight.position.set(0, 1.16, 0.34);

  scooter.add(deck, deckStripe, frontWheel, rearWheel, stem, handlebar, headlight);
  root.add(scooter);
  root.add(createFloatingBeacon(0x38bdf8, 0xe0f2fe, 1.75));
  return root;
}

/**
 * Boutique & Cafe Inventory Runner (Nadia): ribbon-tied boutique stock parcels or display audit stand.
 */
export function buildBoutiqueInventoryMesh(kind: BoutiqueTaskKind): THREE.Group {
  const root = new THREE.Group();
  root.name = `BoutiqueInventory_${kind}`;
  root.add(createGroundRingAndShadow(0xa855f7, 0xe9d5ff, 0.82));

  const blushBoxMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.52, metalness: 0.06 });
  const creamBoxMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.58, metalness: 0.05 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.35, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.75 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5, metalness: 0.12 });

  const propGroup = new THREE.Group();
  propGroup.position.y = 0.03;

  if (kind === 'collect_stock') {
    const bigBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.44), creamBoxMat);
    bigBox.position.set(-0.06, 0.17, 0);
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.35, 0.06), ribbonMat);
    ribbonA.position.set(-0.06, 0.17, 0);
    const smallBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.34), blushBoxMat);
    smallBox.position.set(0.08, 0.46, 0.04);
    smallBox.rotation.y = 0.32;
    const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.36), ribbonMat);
    ribbonB.position.set(0.08, 0.46, 0.04);
    ribbonB.rotation.y = 0.32;
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.14), ribbonMat);
    bag.position.set(0.32, 0.16, -0.14);
    bag.rotation.y = -0.4;
    propGroup.add(bigBox, ribbonA, smallBox, ribbonB, bag);
  } else {
    // inspect_display: chic boutique easel & golden mannequin hanger frame
    const frameL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.06, 8), goldMat);
    frameL.position.set(-0.26, 0.52, 0);
    frameL.rotation.z = -0.06;
    const frameR = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.06, 8), goldMat);
    frameR.position.set(0.26, 0.52, 0);
    frameR.rotation.z = 0.06;
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), goldMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 1.02, 0);
    const placard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.04), boardMat);
    placard.position.set(0, 0.64, 0.02);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.05), blushBoxMat);
    trim.position.set(0, 0.64, 0.025);
    propGroup.add(frameL, frameR, topBar, placard, trim);
  }

  root.add(propGroup);
  root.add(createFloatingBeacon(0xc084fc, 0xf3e8ff, 1.48));
  return root;
}

/**
 * House & Apartment Inspector (Hana): residential mailbox with raised red flag,
 * utility meter pedestal, or front-garden shrub border needing tidy-up.
 */
export function buildResidenceInspectMesh(kind: ResidenceTaskKind): THREE.Group {
  const root = new THREE.Group();
  root.name = `ResidenceInspect_${kind}`;
  root.add(createGroundRingAndShadow(0xf59e0b, 0xfde68a, 0.84));

  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });
  const boxWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.15 });
  const flagRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38, metalness: 0.1 });
  const meterGreyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.55 });
  const dialCyanMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.2 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78, metalness: 0.04 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.05 });

  const propGroup = new THREE.Group();
  propGroup.position.y = 0.03;

  if (kind === 'check_mailbox') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.1), postMat);
    post.position.y = 0.46;
    const mailBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.44), boxWhiteMat);
    mailBody.position.set(0, 0.96, 0);
    const mailRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 14, 1, false, 0, Math.PI), postMat);
    mailRoof.rotation.z = Math.PI / 2;
    mailRoof.rotation.y = Math.PI / 2;
    mailRoof.position.set(0, 1.08, 0);
    const flagArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.04), flagRedMat);
    flagArm.position.set(0.18, 1.08, 0.06);
    const flagTip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.12), flagRedMat);
    flagTip.position.set(0.18, 1.18, 0.11);
    propGroup.add(post, mailBody, mailRoof, flagArm, flagTip);
  } else if (kind === 'read_utility_meter') {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.88, 0.26), meterGreyMat);
    pedestal.position.y = 0.44;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.03), dialCyanMat);
    screen.position.set(0, 0.68, 0.135);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), boxWhiteMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.46, 0.14);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.32), postMat);
    cap.position.y = 0.9;
    propGroup.add(pedestal, screen, dial, cap);
  } else {
    // tidy_front_garden
    const stone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.06, 12), stoneMat);
    stone1.position.set(-0.22, 0.03, 0.18);
    const stone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.06, 12), stoneMat);
    stone2.position.set(0.22, 0.03, -0.14);
    const bush1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), hedgeMat);
    bush1.position.set(-0.1, 0.26, -0.14);
    const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), hedgeMat);
    bush2.position.set(0.22, 0.21, 0.14);
    const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), flagRedMat);
    blossom.position.set(-0.06, 0.5, -0.12);
    propGroup.add(stone1, stone2, bush1, bush2, blossom);
  }

  root.add(propGroup);
  root.add(createFloatingBeacon(0xf59e0b, 0xfef3c7, 1.56));
  return root;
}

/**
 * Reusable high-visibility drop-off / dock beacon mesh for job finish locations
 * (Bites & Sips, Glasshouse Cafe, Scooter Hub Dock, Nadia's Boutique).
 */
export function buildJobDropoffBeaconMesh(colorHex = 0x38bdf8): THREE.Group {
  const group = new THREE.Group();
  group.name = 'CitizenJobDropoffBeacon';

  const outerRingGeo = new THREE.RingGeometry(0.85, 1.08, 32);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 0.05;
  group.add(outerRing);

  const diamondGeo = new THREE.OctahedronGeometry(0.22, 0);
  const diamondMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const diamond = new THREE.Mesh(diamondGeo, diamondMat);
  diamond.position.y = 2.05;
  diamond.name = 'DropoffDiamond';
  group.add(diamond);

  return group;
}
