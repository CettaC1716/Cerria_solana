import * as THREE from 'three';
import { CAFE_GLOBAL_SCALE_SPEC } from './cerriaCafeRules';
import { createBlitzStrokeMesh } from './cerriaShadersAndAssets';

export interface CafeInteriorObbCollider {
  id: string;
  x: number;
  z: number;
  hw: number;
  hd: number;
  ry: number;
}

export const CAFE_INTERIOR_COLLIDERS: ReadonlyArray<CafeInteriorObbCollider> = [
  // Main Fluted Oak & Carrara Marble Barista Counter
  { id: 'cafe_barista_counter', x: -0.45, z: -2.05, hw: 2.54, hd: 0.49, ry: 0 },
  // Left L-Return Wing of Espresso Bar
  { id: 'cafe_barista_wing', x: -2.50, z: -3.25, hw: 0.48, hd: 1.18, ry: 0 },
  // Back Espresso Credenza Wall
  { id: 'cafe_back_bar', x: -0.45, z: -4.72, hw: 2.54, hd: 0.50, ry: 0 },
  // Seamless Joined Wooden Base Cabinet + Work Shift Board
  { id: 'cafe_rota_board', x: 3.04, z: -4.72, hw: 1.02, hd: 0.50, ry: 0 },
  // Standard Bank Cash ATM Terminal
  { id: 'cafe_atm_terminal', x: -4.25, z: -4.95, hw: 0.42, hd: 0.36, ry: 0 },
  // Standalone Arcade Cabinet Machine
  { id: 'cafe_arcade_cabinet', x: 6.32, z: 4.33, hw: 0.38, hd: 0.42, ry: 0 },
  // Bistro Tables & Solid Chair Colliders (skipped automatically while player is sitting)
  { id: 'cafe_table_e1', x: 5.28, z: -0.85, hw: 0.53, hd: 0.53, ry: 0 },
  { id: 'cafe_chair_e1', x: 4.46, z: -0.85, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_table_e2', x: 5.28, z: 1.55, hw: 0.53, hd: 0.53, ry: 0 },
  { id: 'cafe_chair_e2', x: 4.46, z: 1.55, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_table_w1', x: -5.45, z: -0.65, hw: 0.53, hd: 0.53, ry: 0 },
  { id: 'cafe_chair_w1', x: -4.62, z: -0.65, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_chair_w1_window', x: -6.26, z: -0.65, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_table_w2', x: -5.45, z: 1.85, hw: 0.53, hd: 0.53, ry: 0 },
  { id: 'cafe_chair_w2', x: -4.62, z: 1.85, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_chair_w2_window', x: -6.26, z: 1.85, hw: 0.27, hd: 0.27, ry: 0 },
  // East Tufted Leather Banquette Alcove
  { id: 'cafe_banquette_e', x: 6.22, z: 0.35, hw: 0.34, hd: 1.18, ry: 0 },
  // Projecting Left (+X) L-Wing Lounge
  { id: 'cafe_wing_banquette', x: 6.22, z: 7.45, hw: 0.34, hd: 1.10, ry: 0 },
  { id: 'cafe_wing_table', x: 5.28, z: 7.45, hw: 0.53, hd: 0.53, ry: 0 },
  { id: 'cafe_wing_chair', x: 4.46, z: 7.45, hw: 0.27, hd: 0.27, ry: 0 },
  { id: 'cafe_planter_wing_se', x: 6.02, z: 9.02, hw: 0.38, hd: 0.38, ry: 0 },
  { id: 'cafe_planter_wing_sw', x: 2.35, z: 9.02, hw: 0.38, hd: 0.38, ry: 0 },
  // Main Hall Corner Decorative Monstera Stands
  { id: 'cafe_planter_nw', x: -6.02, z: -4.60, hw: 0.38, hd: 0.38, ry: 0 },
  { id: 'cafe_planter_ne', x: 6.02, z: -4.60, hw: 0.38, hd: 0.38, ry: 0 },
  { id: 'cafe_planter_sw', x: -6.02, z: 4.52, hw: 0.38, hd: 0.38, ry: 0 },
];

export interface CompactInteractiveChevronMarker {
  group: THREE.Group;
  chevronArrow: THREE.Mesh;
  chevronMat: THREE.MeshBasicMaterial;
}

export interface CompactSeatIndicatorPair {
  coinRoot: THREE.Group;
  blueCoin: THREE.Group;
  greenCoin: THREE.Group;
}

export type CompactSeatCoinResourceCache = Map<
  string,
  {
    outerGeo: THREE.CylinderGeometry;
    outerMat: THREE.MeshBasicMaterial;
    innerGeo: THREE.CylinderGeometry;
    innerMat: THREE.MeshBasicMaterial;
  }
>;

export function buildGlowingDoorFloorArrowPad(): {
  group: THREE.Group;
  pulseMat: THREE.MeshBasicMaterial;
  innerDiscMat: THREE.MeshBasicMaterial;
  arrowMat: THREE.MeshBasicMaterial;
  chevronArrow: THREE.Mesh;
} {
  const group = new THREE.Group();
  const pulseMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28), pulseMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.02;
  outerRing.raycast = () => {};
  group.add(outerRing);

  const innerDiscMat = new THREE.MeshBasicMaterial({
    color: '#0ea5e9',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const innerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), innerDiscMat);
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = 0.016;
  innerDisc.raycast = () => {};
  group.add(innerDisc);

  const arrowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const chevronArrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), arrowMat);
  chevronArrow.name = 'DoorPadChevronArrow';
  chevronArrow.rotation.x = Math.PI;
  chevronArrow.position.y = 0.65;
  chevronArrow.raycast = () => {};
  const stroke = createBlitzStrokeMesh(chevronArrow.geometry, 0.015, '#ffffff');
  if (stroke) {
    stroke.raycast = () => {};
    chevronArrow.add(stroke);
  }
  group.add(chevronArrow);

  return { group, pulseMat, innerDiscMat, arrowMat, chevronArrow };
}

/**
 * Compact ring-less floating 3D triangle indicator placed cleanly above interactive trigger items.
 */
export function buildCompactInteractiveChevronMarker(
  radius = 0.095,
  height = 0.19,
  colorHex = '#38bdf8',
): CompactInteractiveChevronMarker {
  const group = new THREE.Group();
  const chevronMat = new THREE.MeshBasicMaterial({ color: colorHex, fog: false });
  const chevronArrow = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 4), chevronMat);
  chevronArrow.rotation.x = Math.PI;
  chevronArrow.raycast = () => {};
  const stroke = createBlitzStrokeMesh(chevronArrow.geometry, 0.010, '#ffffff');
  if (stroke) {
    stroke.raycast = () => {};
    chevronArrow.add(stroke);
  }
  group.add(chevronArrow);
  return { group, chevronArrow, chevronMat };
}

/**
 * Builds the compact translucent dual-disc seat trigger indicator
 * (blue when idle, bright lime-green when nearest/winning sit target).
 */
export function buildCompactSeatIndicatorPair(
  scaleMultiplier = 1.0,
  resourceCache?: CompactSeatCoinResourceCache,
): CompactSeatIndicatorPair {
  const makeDisc = (
    radius: number,
    thickness: number,
    outerHex: string,
    innerHex: string,
    opacity: number,
  ): THREE.Group => {
    const cacheKey = `${radius}_${thickness}_${outerHex}_${innerHex}_${opacity}`;
    let res = resourceCache?.get(cacheKey);
    if (!res) {
      res = {
        outerGeo: new THREE.CylinderGeometry(radius, radius, thickness, 24),
        outerMat: new THREE.MeshBasicMaterial({
          color: outerHex,
          transparent: true,
          opacity,
          depthWrite: false,
          fog: false,
        }),
        innerGeo: new THREE.CylinderGeometry(
          radius * 0.68,
          radius * 0.68,
          thickness + 0.003 * scaleMultiplier,
          20,
        ),
        innerMat: new THREE.MeshBasicMaterial({
          color: innerHex,
          transparent: true,
          opacity: Math.min(0.95, opacity + 0.12),
          depthWrite: false,
          fog: false,
        }),
      };
      resourceCache?.set(cacheKey, res);
    }
    const g = new THREE.Group();
    const outerMesh = new THREE.Mesh(res.outerGeo, res.outerMat);
    outerMesh.rotation.x = Math.PI / 2;
    outerMesh.raycast = () => {};
    outerMesh.castShadow = false;
    outerMesh.receiveShadow = false;
    g.add(outerMesh);

    const innerMesh = new THREE.Mesh(res.innerGeo, res.innerMat);
    innerMesh.rotation.x = Math.PI / 2;
    innerMesh.raycast = () => {};
    innerMesh.castShadow = false;
    innerMesh.receiveShadow = false;
    g.add(innerMesh);

    return g;
  };

  const coinRoot = new THREE.Group();
  const blueCoin = makeDisc(
    CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorBlueRadiusM * scaleMultiplier,
    0.018 * scaleMultiplier,
    '#38bdf8',
    '#7dd3fc',
    0.68,
  );
  const greenCoin = makeDisc(
    CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorGreenRadiusM * scaleMultiplier,
    0.020 * scaleMultiplier,
    '#b8ff3c',
    '#d9f99d',
    0.82,
  );
  greenCoin.visible = false;
  coinRoot.add(blueCoin, greenCoin);
  return { coinRoot, blueCoin, greenCoin };
}
