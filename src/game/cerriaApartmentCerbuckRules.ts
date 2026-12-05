/**
 * Avakin Life–Style Apartment Visit & Daily Floating CerBucks Collection System
 *
 * Pure, deterministic rules and localStorage persistence for daily floating CerBucks
 * pickups inside Private & Public Apartments (`glass_modern` and `spring_courtyard_villa`):
 * - 10 curated, 100% walkable CerBucks spawn points per apartment architecture.
 * - Distinct daily collection scopes for Own Apartment (`own_apartment`) vs Public/Model
 *   Apartments (`public_glass_modern`, `public_spring_courtyard_villa`) so players can
 *   collect in their own home and go apartment-hopping via City Transit Kiosks.
 * - Magnet pickup detection (`1.35m` horizontal radius within the same floor band) and
 *   nearest-uncollected-coin locator for one-tap auto-walk guidance.
 */

import * as THREE from 'three';
import { getHouseVisitFloorY, type HouseVisitModelId } from './cerriaCafeRules';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wireGltfDecoders } from './cerriaGltfDecoders';

export const APARTMENT_CERBUCK_DAILY_COUNT = 10;
export const APARTMENT_CERBUCK_REWARD_PER_COIN = 2;
export const APARTMENT_CERBUCK_XP_PER_COIN = 5;
export const APARTMENT_CERBUCK_ALL_CLEAR_BONUS = 10;
export const APARTMENT_CERBUCK_ALL_CLEAR_XP = 25;
export const APARTMENT_CERBUCK_TOTAL_DAILY_PER_APARTMENT =
  APARTMENT_CERBUCK_DAILY_COUNT * APARTMENT_CERBUCK_REWARD_PER_COIN +
  APARTMENT_CERBUCK_ALL_CLEAR_BONUS;

export const APARTMENT_CERBUCK_PICKUP_RADIUS_M = 1.35;
export const APARTMENT_CERBUCK_FLOOR_BAND_TOLERANCE_M = 1.15;

export type ApartmentCerbuckScopeKey =
  | 'own_apartment'
  | 'public_glass_modern'
  | 'public_spring_courtyard_villa';

export interface ApartmentCerbuckSpawnSpot {
  index: number;
  id: string;
  zoneLabel: string;
  x: number;
  z: number;
  floorY: number;
}

const GLASS_MODERN_CERBUCK_SPOTS: ReadonlyArray<ApartmentCerbuckSpawnSpot> = [
  {
    index: 0,
    id: 'gm_coin_0',
    zoneLabel: 'Stepping-Stone Path',
    x: -4.25,
    z: 5.65,
    floorY: getHouseVisitFloorY(-4.25, 5.65, 'glass_modern'),
  },
  {
    index: 1,
    id: 'gm_coin_1',
    zoneLabel: 'Front Entry Porch',
    x: -1.1,
    z: 4.05,
    floorY: getHouseVisitFloorY(-1.1, 4.05, 'glass_modern'),
  },
  {
    index: 2,
    id: 'gm_coin_2',
    zoneLabel: 'Foyer & Study Aisle',
    x: -0.65,
    z: 1.45,
    floorY: 0,
  },
  {
    index: 3,
    id: 'gm_coin_3',
    zoneLabel: 'Dining & Kitchen Bay',
    x: -1.65,
    z: 2.45,
    floorY: 0,
  },
  {
    index: 4,
    id: 'gm_coin_4',
    zoneLabel: 'Kitchen Island Corridor',
    x: -3.25,
    z: -2.25,
    floorY: 0,
  },
  {
    index: 5,
    id: 'gm_coin_5',
    zoneLabel: 'Living Room Lounge',
    x: -0.95,
    z: -0.25,
    floorY: 0,
  },
  {
    index: 6,
    id: 'gm_coin_6',
    zoneLabel: 'Master Bedroom Suite',
    x: 2.15,
    z: -0.55,
    floorY: 0,
  },
  {
    index: 7,
    id: 'gm_coin_7',
    zoneLabel: 'Private Bath Suite',
    x: 2.35,
    z: 1.85,
    floorY: 0,
  },
  {
    index: 8,
    id: 'gm_coin_8',
    zoneLabel: 'North Timber Deck',
    x: -0.85,
    z: -4.65,
    floorY: getHouseVisitFloorY(-0.85, -4.65, 'glass_modern'),
  },
  {
    index: 9,
    id: 'gm_coin_9',
    zoneLabel: 'East Zen Courtyard',
    x: 6.45,
    z: 0.45,
    floorY: getHouseVisitFloorY(6.45, 0.45, 'glass_modern'),
  },
];

const SPRING_COURTYARD_VILLA_CERBUCK_SPOTS: ReadonlyArray<ApartmentCerbuckSpawnSpot> = [
  {
    index: 0,
    id: 'sv_coin_0',
    zoneLabel: 'Front Portico Steps',
    x: 0.0,
    z: 11.2,
    floorY: getHouseVisitFloorY(0.0, 11.2, 'spring_courtyard_villa', 0.16),
  },
  {
    index: 1,
    id: 'sv_coin_1',
    zoneLabel: 'Grand Foyer Hall',
    x: 0.0,
    z: 5.4,
    floorY: 0.2,
  },
  {
    index: 2,
    id: 'sv_coin_2',
    zoneLabel: 'East Grand Living Salon',
    x: 5.6,
    z: 4.8,
    floorY: 0.2,
  },
  {
    index: 3,
    id: 'sv_coin_3',
    zoneLabel: 'West Kitchen Gallery',
    x: -7.5,
    z: 4.8,
    floorY: 0.2,
  },
  {
    index: 4,
    id: 'sv_coin_4',
    zoneLabel: 'Sunroom Dining Wing',
    x: -6.2,
    z: -5.2,
    floorY: 0.2,
  },
  {
    index: 5,
    id: 'sv_coin_5',
    zoneLabel: 'Travertine Pool Deck',
    x: 2.2,
    z: -4.2,
    floorY: getHouseVisitFloorY(2.2, -4.2, 'spring_courtyard_villa', 0.1),
  },
  {
    index: 6,
    id: 'sv_coin_6',
    zoneLabel: 'North Poolside Promenade',
    x: 10.5,
    z: -7.5,
    floorY: getHouseVisitFloorY(10.5, -7.5, 'spring_courtyard_villa', 0.1),
  },
  {
    index: 7,
    id: 'sv_coin_7',
    zoneLabel: 'Garden Courtyard Lawn',
    x: -6.5,
    z: 14.5,
    floorY: getHouseVisitFloorY(-6.5, 14.5, 'spring_courtyard_villa', 0.02),
  },
  {
    index: 8,
    id: 'sv_coin_8',
    zoneLabel: '2F Gallery Overlook',
    x: 0.0,
    z: 1.4,
    floorY: 4.0,
  },
  {
    index: 9,
    id: 'sv_coin_9',
    zoneLabel: '2F East Study Lounge',
    x: 6.4,
    z: 4.8,
    floorY: 4.0,
  },
];

export function getApartmentCerbuckSpawnSpots(
  modelId: HouseVisitModelId = 'glass_modern',
): ReadonlyArray<ApartmentCerbuckSpawnSpot> {
  return modelId === 'spring_courtyard_villa'
    ? SPRING_COURTYARD_VILLA_CERBUCK_SPOTS
    : GLASS_MODERN_CERBUCK_SPOTS;
}

export function resolveApartmentCerbuckScopeKey(params: {
  modelId: HouseVisitModelId;
  isSampleHouse: boolean;
}): ApartmentCerbuckScopeKey {
  if (!params.isSampleHouse) {
    return 'own_apartment';
  }
  return params.modelId === 'spring_courtyard_villa'
    ? 'public_spring_courtyard_villa'
    : 'public_glass_modern';
}

export interface ApartmentCerbuckScopeProgress {
  collectedIndices: number[];
  allClearBonusGranted: boolean;
}

export interface ApartmentCerbuckDailyLedger {
  dateKey: string;
  scopes: Record<ApartmentCerbuckScopeKey, ApartmentCerbuckScopeProgress>;
}

const STORAGE_KEY = 'cerria_apartment_cerbuck_daily_v1';

export function getApartmentCerbuckDailyDateKey(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function createEmptyApartmentCerbuckLedger(
  dateKey: string = getApartmentCerbuckDailyDateKey(),
): ApartmentCerbuckDailyLedger {
  return {
    dateKey,
    scopes: {
      own_apartment: { collectedIndices: [], allClearBonusGranted: false },
      public_glass_modern: { collectedIndices: [], allClearBonusGranted: false },
      public_spring_courtyard_villa: { collectedIndices: [], allClearBonusGranted: false },
    },
  };
}

export function loadApartmentCerbuckDailyLedger(
  dateKey: string = getApartmentCerbuckDailyDateKey(),
): ApartmentCerbuckDailyLedger {
  const fallback = createEmptyApartmentCerbuckLedger(dateKey);
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ApartmentCerbuckDailyLedger> | null;
    if (!parsed || parsed.dateKey !== dateKey || !parsed.scopes) {
      return fallback;
    }
    const sanitizeScope = (key: ApartmentCerbuckScopeKey): ApartmentCerbuckScopeProgress => {
      const entry = parsed.scopes?.[key];
      const rawArr = Array.isArray(entry?.collectedIndices) ? entry.collectedIndices : [];
      const uniqueValid = Array.from(
        new Set(
          rawArr.filter(
            (n): n is number =>
              typeof n === 'number' &&
              Number.isInteger(n) &&
              n >= 0 &&
              n < APARTMENT_CERBUCK_DAILY_COUNT,
          ),
        ),
      ).sort((a, b) => a - b);
      return {
        collectedIndices: uniqueValid,
        allClearBonusGranted:
          Boolean(entry?.allClearBonusGranted) ||
          uniqueValid.length >= APARTMENT_CERBUCK_DAILY_COUNT,
      };
    };
    return {
      dateKey,
      scopes: {
        own_apartment: sanitizeScope('own_apartment'),
        public_glass_modern: sanitizeScope('public_glass_modern'),
        public_spring_courtyard_villa: sanitizeScope('public_spring_courtyard_villa'),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveApartmentCerbuckDailyLedger(ledger: ApartmentCerbuckDailyLedger): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ApartmentCerbuckCollectionResult {
  newlyCollected: boolean;
  coinIndex: number;
  collectedCount: number;
  totalCount: number;
  cerbuckGranted: number;
  xpGranted: number;
  justCompletedAllClear: boolean;
  nextLedger: ApartmentCerbuckDailyLedger;
}

export function recordApartmentCerbuckCollected(
  ledger: ApartmentCerbuckDailyLedger,
  scopeKey: ApartmentCerbuckScopeKey,
  coinIndex: number,
  dateKey: string = getApartmentCerbuckDailyDateKey(),
): ApartmentCerbuckCollectionResult {
  const baseLedger =
    ledger.dateKey === dateKey ? ledger : createEmptyApartmentCerbuckLedger(dateKey);
  const currentScope = baseLedger.scopes[scopeKey] ?? {
    collectedIndices: [],
    allClearBonusGranted: false,
  };
  if (
    coinIndex < 0 ||
    coinIndex >= APARTMENT_CERBUCK_DAILY_COUNT ||
    currentScope.collectedIndices.includes(coinIndex)
  ) {
    return {
      newlyCollected: false,
      coinIndex,
      collectedCount: currentScope.collectedIndices.length,
      totalCount: APARTMENT_CERBUCK_DAILY_COUNT,
      cerbuckGranted: 0,
      xpGranted: 0,
      justCompletedAllClear: false,
      nextLedger: baseLedger,
    };
  }

  const nextIndices = [...currentScope.collectedIndices, coinIndex].sort((a, b) => a - b);
  const reachedAllClear = nextIndices.length >= APARTMENT_CERBUCK_DAILY_COUNT;
  const justCompletedAllClear = reachedAllClear && !currentScope.allClearBonusGranted;
  const cerbuckGranted =
    APARTMENT_CERBUCK_REWARD_PER_COIN +
    (justCompletedAllClear ? APARTMENT_CERBUCK_ALL_CLEAR_BONUS : 0);
  const xpGranted =
    APARTMENT_CERBUCK_XP_PER_COIN +
    (justCompletedAllClear ? APARTMENT_CERBUCK_ALL_CLEAR_XP : 0);

  const nextLedger: ApartmentCerbuckDailyLedger = {
    dateKey,
    scopes: {
      ...baseLedger.scopes,
      [scopeKey]: {
        collectedIndices: nextIndices,
        allClearBonusGranted: currentScope.allClearBonusGranted || reachedAllClear,
      },
    },
  };

  return {
    newlyCollected: true,
    coinIndex,
    collectedCount: nextIndices.length,
    totalCount: APARTMENT_CERBUCK_DAILY_COUNT,
    cerbuckGranted,
    xpGranted,
    justCompletedAllClear,
    nextLedger,
  };
}

export function findNearestUncollectedApartmentCerbuck(params: {
  modelId: HouseVisitModelId;
  collectedIndices: ReadonlyArray<number>;
  playerX: number;
  playerZ: number;
  playerFloorY: number;
}): ApartmentCerbuckSpawnSpot | null {
  const spots = getApartmentCerbuckSpawnSpots(params.modelId);
  const collectedSet = new Set(params.collectedIndices);
  let bestSpot: ApartmentCerbuckSpawnSpot | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i];
    if (collectedSet.has(sp.index)) continue;
    const planarDist = Math.hypot(params.playerX - sp.x, params.playerZ - sp.z);
    const floorPenalty = Math.abs(params.playerFloorY - sp.floorY) > 1.2 ? 12.0 : 0.0;
    const score = planarDist + floorPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestSpot = sp;
    }
  }
  return bestSpot;
}

export interface ApartmentCerbuckCollectedEventDetail {
  scopeKey: ApartmentCerbuckScopeKey;
  modelId: HouseVisitModelId;
  spot: ApartmentCerbuckSpawnSpot;
  result: ApartmentCerbuckCollectionResult;
}

export const APARTMENT_CERBUCK_COLLECTED_EVENT = 'cerria-apartment-cerbuck-collected';

/**
 * Global Daily Earn Cap (Avakin Life–style Daily XP & CerBucks Limit)
 * - Resets automatically at local midnight (00:00) using getApartmentCerbuckDateKey().
 * - Prevents infinite macro farming while giving generous daily room for all 3 apartments
 *   (90 CerBuckss / 225 XP), all Daily Missions + All-Clear Bonus (200 CerBuckss / 240 XP),
 *   and repeatable Glasshouse Cafe shifts, dining, fishing, and social activities.
 */
export const MAX_DAILY_XP_EARN_CAP = 1200;
export const MAX_DAILY_CERBUCK_EARN_CAP = 500;
const DAILY_EARN_CAP_STORAGE_KEY = 'cerria_daily_earn_cap_v1';

export interface DailyEarnCapLedger {
  dateKey: string;
  xpEarnedToday: number;
  cerbucksEarnedToday: number;
}

export function createEmptyDailyEarnCapLedger(dateKey: string): DailyEarnCapLedger {
  return {
    dateKey,
    xpEarnedToday: 0,
    cerbucksEarnedToday: 0,
  };
}

export function loadDailyEarnCapLedger(now: Date = new Date()): DailyEarnCapLedger {
  const todayKey = getApartmentCerbuckDailyDateKey(now);
  if (typeof window === 'undefined') {
    return createEmptyDailyEarnCapLedger(todayKey);
  }
  try {
    const raw = window.localStorage.getItem(DAILY_EARN_CAP_STORAGE_KEY);
    if (!raw) return createEmptyDailyEarnCapLedger(todayKey);
    const parsed = JSON.parse(raw) as Partial<DailyEarnCapLedger> | null;
    if (!parsed || parsed.dateKey !== todayKey) {
      return createEmptyDailyEarnCapLedger(todayKey);
    }
    const xpEarnedToday =
      typeof parsed.xpEarnedToday === 'number' && Number.isFinite(parsed.xpEarnedToday)
        ? Math.max(0, Math.min(MAX_DAILY_XP_EARN_CAP, Math.floor(parsed.xpEarnedToday)))
        : 0;
    const cerbucksEarnedToday =
      typeof parsed.cerbucksEarnedToday === 'number' && Number.isFinite(parsed.cerbucksEarnedToday)
        ? Math.max(0, Math.min(MAX_DAILY_CERBUCK_EARN_CAP, Math.floor(parsed.cerbucksEarnedToday)))
        : 0;
    return {
      dateKey: todayKey,
      xpEarnedToday,
      cerbucksEarnedToday,
    };
  } catch {
    return createEmptyDailyEarnCapLedger(todayKey);
  }
}

export function saveDailyEarnCapLedger(ledger: DailyEarnCapLedger): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DAILY_EARN_CAP_STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // ignore storage quota errors
  }
}

export interface DailyXpEarnEvaluation {
  requestedXp: number;
  grantedXp: number;
  cappedOut: boolean;
  wasPartiallyCapped: boolean;
  remainingXpToday: number;
  nextLedger: DailyEarnCapLedger;
}

export function recordDailyXpEarned(
  requestedXp: number,
  now: Date = new Date(),
): DailyXpEarnEvaluation {
  const current = loadDailyEarnCapLedger(now);
  const safeReq = Math.max(0, Math.round(requestedXp));
  const remainingBefore = Math.max(0, MAX_DAILY_XP_EARN_CAP - current.xpEarnedToday);
  const grantedXp = Math.min(safeReq, remainingBefore);
  const nextXp = current.xpEarnedToday + grantedXp;
  const nextLedger: DailyEarnCapLedger = {
    ...current,
    xpEarnedToday: nextXp,
  };
  saveDailyEarnCapLedger(nextLedger);
  return {
    requestedXp: safeReq,
    grantedXp,
    cappedOut: safeReq > 0 && grantedXp === 0,
    wasPartiallyCapped: grantedXp > 0 && grantedXp < safeReq,
    remainingXpToday: Math.max(0, MAX_DAILY_XP_EARN_CAP - nextXp),
    nextLedger,
  };
}

export interface DailyCerbuckEarnEvaluation {
  requestedCerbucks: number;
  grantedCerbucks: number;
  cappedOut: boolean;
  wasPartiallyCapped: boolean;
  remainingCerbucksToday: number;
  nextLedger: DailyEarnCapLedger;
}

export function recordDailyCerbuckEarned(
  requestedCerbucks: number,
  now: Date = new Date(),
): DailyCerbuckEarnEvaluation {
  const current = loadDailyEarnCapLedger(now);
  const safeReq = Math.max(0, Math.round(requestedCerbucks));
  const remainingBefore = Math.max(0, MAX_DAILY_CERBUCK_EARN_CAP - current.cerbucksEarnedToday);
  const grantedCerbucks = Math.min(safeReq, remainingBefore);
  const nextCerbucks = current.cerbucksEarnedToday + grantedCerbucks;
  const nextLedger: DailyEarnCapLedger = {
    ...current,
    cerbucksEarnedToday: nextCerbucks,
  };
  saveDailyEarnCapLedger(nextLedger);
  return {
    requestedCerbucks: safeReq,
    grantedCerbucks,
    cappedOut: safeReq > 0 && grantedCerbucks === 0,
    wasPartiallyCapped: grantedCerbucks > 0 && grantedCerbucks < safeReq,
    remainingCerbucksToday: Math.max(0, MAX_DAILY_CERBUCK_EARN_CAP - nextCerbucks),
    nextLedger,
  };
}

/** Official CerBucks bill model (paper banknote stack) — the only visual a
 * CerBucks pickup may take in the 3D world; CerCoins (gold coin) and RESPITE
 * (sakura gem) are never world pickups. */
export const APARTMENT_CERBUCK_MODEL_PATH = '/assets/currency/cerbuck.glb';

let cerbuckBillTemplatePromise: Promise<THREE.Group | null> | null = null;
function loadCerbuckBillTemplate(): Promise<THREE.Group | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!cerbuckBillTemplatePromise) {
    cerbuckBillTemplatePromise = new Promise((resolve) => {
      wireGltfDecoders(new GLTFLoader()).load(
        APARTMENT_CERBUCK_MODEL_PATH,
        (gltf) => {
          const scene = gltf.scene;
          const box = new THREE.Box3().setFromObject(scene);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const longest = Math.max(size.x, size.y, size.z) || 1;
          const s = 0.55 / longest;
          scene.scale.setScalar(s);
          scene.position.set(-center.x * s, -center.y * s, -center.z * s);
          const holder = new THREE.Group();
          holder.add(scene);
          resolve(holder);
        },
        undefined,
        () => resolve(null),
      );
    });
  }
  return cerbuckBillTemplatePromise;
}

interface CoinNode3D {
  index: number;
  container: THREE.Group;
  gemGroup: THREE.Group;
  billGroup: THREE.Group;
  floorRingMesh: THREE.Mesh;
  floorDiscMesh: THREE.Mesh;
  burstRingMesh: THREE.Mesh;
  burstRingMat: THREE.MeshBasicMaterial;
  collected: boolean;
  magnetProgress: number; // 0 = idle, (0..1) = flying into player
  burstProgress: number; // 0 = inactive, (0..1) = expanding burst ring
  spot: ApartmentCerbuckSpawnSpot;
}

export interface ApartmentCerbuckPickupSceneController {
  root: THREE.Group;
  syncForApartment: (params: {
    modelId: HouseVisitModelId;
    isSampleHouse: boolean;
  }) => void;
  updateFrame: (params: {
    dtSec?: number;
    timeSec: number;
    playerX: number;
    playerZ: number;
    playerFloorY: number;
    onCoinMagnetStart?: (spot: ApartmentCerbuckSpawnSpot) => void;
    onCoinCollected?: (detail: ApartmentCerbuckCollectedEventDetail) => void;
  }) => void;
  findNextUncollectedSpot: (
    playerX: number,
    playerZ: number,
    playerFloorY: number,
  ) => ApartmentCerbuckSpawnSpot | null;
}

export function createApartmentCerbuckPickupSceneController(): ApartmentCerbuckPickupSceneController {
  const root = new THREE.Group();
  root.name = 'ApartmentCerbuckPickups3D';

  const floorRingGeo = new THREE.RingGeometry(0.22, 0.34, 28);
  floorRingGeo.rotateX(-Math.PI / 2);
  const floorDiscGeo = new THREE.CircleGeometry(0.21, 24);
  floorDiscGeo.rotateX(-Math.PI / 2);
  const burstRingGeo = new THREE.RingGeometry(0.18, 0.3, 28);
  burstRingGeo.rotateX(-Math.PI / 2);

  // Placeholder shown until the CerBucks bill GLB arrives (and kept if the
  // load ever fails): a plain emerald bill-stack slab.
  const fallbackBillGeo = new THREE.BoxGeometry(0.5, 0.085, 0.27);
  const fallbackBillMat = new THREE.MeshStandardMaterial({
    color: '#34d399',
    emissive: '#065f46',
    emissiveIntensity: 0.35,
    roughness: 0.5,
    metalness: 0.1,
  });
  const floorRingMat = new THREE.MeshBasicMaterial({
    color: '#34d399',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const floorDiscMat = new THREE.MeshBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  let activeModelId: HouseVisitModelId = 'glass_modern';
  let activeScopeKey: ApartmentCerbuckScopeKey = 'own_apartment';
  let lastFrameTimeSec: number | null = null;

  const defaultSpots = getApartmentCerbuckSpawnSpots('glass_modern');
  const coinNodes: CoinNode3D[] = [];

  for (let i = 0; i < APARTMENT_CERBUCK_DAILY_COUNT; i++) {
    const sp = defaultSpots[i];
    const container = new THREE.Group();
    container.name = `ApartmentCerbuckNode_${i}`;

    const gemGroup = new THREE.Group();
    const billGroup = new THREE.Group();
    const fallbackBill = new THREE.Mesh(fallbackBillGeo, fallbackBillMat);
    fallbackBill.name = 'CerbuckBillFallback';
    billGroup.add(fallbackBill);
    gemGroup.add(billGroup);

    const floorRingMesh = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRingMesh.position.y = 0.024;
    const floorDiscMesh = new THREE.Mesh(floorDiscGeo, floorDiscMat);
    floorDiscMesh.position.y = 0.022;

    const burstRingMat = new THREE.MeshBasicMaterial({
      color: '#6ee7b7',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const burstRingMesh = new THREE.Mesh(burstRingGeo, burstRingMat);
    burstRingMesh.position.y = 0.04;
    burstRingMesh.visible = false;

    container.add(gemGroup, floorRingMesh, floorDiscMesh, burstRingMesh);
    root.add(container);

    coinNodes.push({
      index: i,
      container,
      gemGroup,
      billGroup,
      floorRingMesh,
      floorDiscMesh,
      burstRingMesh,
      burstRingMat,
      collected: false,
      magnetProgress: 0,
      burstProgress: 0,
      spot: sp,
    });
  }

  void loadCerbuckBillTemplate().then((template) => {
    if (!template) return;
    for (const node of coinNodes) {
      node.billGroup.clear();
      node.billGroup.add(template.clone(true));
    }
  });

  const syncForApartment: ApartmentCerbuckPickupSceneController['syncForApartment'] = ({
    modelId,
    isSampleHouse,
  }) => {
    activeModelId = modelId;
    activeScopeKey = resolveApartmentCerbuckScopeKey({ modelId, isSampleHouse });
    const ledger = loadApartmentCerbuckDailyLedger();
    const collectedSet = new Set(ledger.scopes[activeScopeKey]?.collectedIndices ?? []);
    const spots = getApartmentCerbuckSpawnSpots(modelId);

    for (let i = 0; i < coinNodes.length; i++) {
      const node = coinNodes[i];
      const sp = spots[i] ?? defaultSpots[i];
      node.spot = sp;
      node.collected = collectedSet.has(i);
      node.magnetProgress = 0;
      node.burstProgress = 0;
      node.container.position.set(sp.x, sp.floorY, sp.z);
      node.gemGroup.position.set(0, 0.56, 0);
      node.gemGroup.scale.setScalar(1.0);
      node.gemGroup.visible = !node.collected;
      node.floorRingMesh.visible = !node.collected;
      node.floorDiscMesh.visible = !node.collected;
      node.burstRingMesh.visible = false;
      node.container.visible = !node.collected;
    }
  };

  syncForApartment({ modelId: 'glass_modern', isSampleHouse: false });

  const updateFrame: ApartmentCerbuckPickupSceneController['updateFrame'] = ({
    dtSec,
    timeSec,
    playerX,
    playerZ,
    playerFloorY,
    onCoinMagnetStart,
    onCoinCollected,
  }) => {
    const computedDt =
      typeof dtSec === 'number'
        ? dtSec
        : lastFrameTimeSec !== null
          ? timeSec - lastFrameTimeSec
          : 0.016;
    lastFrameTimeSec = timeSec;
    const safeDt = Math.max(0.001, Math.min(0.08, computedDt));
    const pulse = 0.86 + 0.14 * Math.sin(timeSec * 3.8);
    floorRingMat.opacity = 0.42 + 0.18 * Math.sin(timeSec * 3.8);
    floorDiscMat.opacity = 0.14 + 0.08 * Math.sin(timeSec * 3.8 + 1.2);

    for (let i = 0; i < coinNodes.length; i++) {
      const node = coinNodes[i];
      if (!node.container.visible) continue;
      const sp = node.spot;

      // Update burst ring if playing
      if (node.burstProgress > 0) {
        node.burstProgress += safeDt / 0.34;
        if (node.burstProgress >= 1.0) {
          node.burstProgress = 0;
          node.burstRingMesh.visible = false;
          if (node.collected) {
            node.container.visible = false;
            continue;
          }
        } else {
          const bt = node.burstProgress;
          node.burstRingMesh.visible = true;
          node.burstRingMesh.scale.setScalar(1.0 + bt * 2.1);
          node.burstRingMat.opacity = (1.0 - bt) * 0.85;
        }
      }

      if (node.collected) continue;

      if (node.magnetProgress <= 0) {
        // Idle floating & bobbing animation
        const bobY = 0.56 + Math.sin(timeSec * 2.9 + i * 0.85) * 0.085;
        node.gemGroup.position.set(0, bobY, 0);
        node.billGroup.rotation.y = timeSec * 1.85 + i * 0.6;
        node.floorRingMesh.scale.setScalar(pulse);

        // Check magnet pickup trigger radius
        if (Math.abs(playerFloorY - sp.floorY) <= APARTMENT_CERBUCK_FLOOR_BAND_TOLERANCE_M) {
          const dist = Math.hypot(playerX - sp.x, playerZ - sp.z);
          if (dist <= APARTMENT_CERBUCK_PICKUP_RADIUS_M) {
            node.magnetProgress = 0.001;
            node.burstProgress = 0.001;
            node.floorRingMesh.visible = false;
            node.floorDiscMesh.visible = false;
            onCoinMagnetStart?.(sp);
          }
        }
      } else {
        // Magnet pull animation flying into player chest
        node.magnetProgress += safeDt / 0.25;
        const t = Math.min(1.0, node.magnetProgress);
        const ease = t * t * (3.0 - 2.0 * t);
        const targetLocalX = playerX - sp.x;
        const targetLocalY = playerFloorY + 0.72 - sp.floorY;
        const targetLocalZ = playerZ - sp.z;
        const arcLift = Math.sin(t * Math.PI) * 0.28;

        node.gemGroup.position.set(
          targetLocalX * ease,
          0.56 + (targetLocalY - 0.56) * ease + arcLift,
          targetLocalZ * ease,
        );
        node.gemGroup.scale.setScalar(1.0 - 0.68 * t * t);
        node.billGroup.rotation.y += safeDt * 12.0;

        if (t >= 1.0) {
          node.collected = true;
          node.gemGroup.visible = false;
          const currentLedger = loadApartmentCerbuckDailyLedger();
          const res = recordApartmentCerbuckCollected(currentLedger, activeScopeKey, i);
          if (res.newlyCollected) {
            saveApartmentCerbuckDailyLedger(res.nextLedger);
          }
          const detail: ApartmentCerbuckCollectedEventDetail = {
            scopeKey: activeScopeKey,
            modelId: activeModelId,
            spot: sp,
            result: res,
          };
          onCoinCollected?.(detail);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent<ApartmentCerbuckCollectedEventDetail>(
                APARTMENT_CERBUCK_COLLECTED_EVENT,
                { detail },
              ),
            );
          }
        }
      }
    }
  };

  const findNextUncollectedSpot: ApartmentCerbuckPickupSceneController['findNextUncollectedSpot'] = (
    playerX,
    playerZ,
    playerFloorY,
  ) => {
    const collectedIndices: number[] = [];
    for (let i = 0; i < coinNodes.length; i++) {
      if (coinNodes[i].collected || coinNodes[i].magnetProgress > 0) {
        collectedIndices.push(i);
      }
    }
    return findNearestUncollectedApartmentCerbuck({
      modelId: activeModelId,
      collectedIndices,
      playerX,
      playerZ,
      playerFloorY,
    });
  };

  return {
    root,
    syncForApartment,
    updateFrame,
    findNextUncollectedSpot,
  };
}

