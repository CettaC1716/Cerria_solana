/**
 * Pure gameplay rules, XP/Level progression, Barista Work Shift state machine,
 * Food & Drink Order Catalog, ATM Salary Exchange, and Glasshouse Cafe geometry constants.
 */

export interface CafeMenuItemSpec {
  id:
    | 'latte'
    | 'croissant'
    | 'sandwich'
    | 'espresso'
    | 'cinnamon_roll'
    | 'donut'
    | 'muffin'
    | 'iced_latte'
    | 'hot_mocha';
  name: string;
  category: 'drink' | 'pastry';
  priceCerbuck: number;
  /**
   * Explicit RESPITE shelf price when this item is sold as a giftable
   * treat in the Central Plaza Bites & Sips storefront (price reset,
   * respite-price-list.md §6). RESPITE prices are explicit values —
   * never derived by formula from priceCerbuck.
   */
  priceRespite: number;
  xpReward: number;
  shiftBucksReward: number;
  prepHint: string;
  accentHex: string;
}

export const CAFE_MENU_ITEMS: ReadonlyArray<CafeMenuItemSpec> = [
  {
    id: 'latte',
    name: 'Caramel Latte',
    category: 'drink',
    priceCerbuck: 10,
    priceRespite: 60,
    xpReward: 35,
    shiftBucksReward: 24,
    prepHint: 'Warm steamed milk latte art',
    accentHex: '#f59e0b',
  },
  {
    id: 'croissant',
    name: 'Butter Croissant',
    category: 'pastry',
    priceCerbuck: 3,
    priceRespite: 50,
    xpReward: 12,
    shiftBucksReward: 12,
    prepHint: 'Flaky golden butter pastry',
    accentHex: '#fbbf24',
  },
  {
    id: 'sandwich',
    name: 'Club Sandwich',
    category: 'pastry',
    priceCerbuck: 10,
    priceRespite: 60,
    xpReward: 35,
    shiftBucksReward: 24,
    prepHint: 'Fresh botanical club sandwich',
    accentHex: '#4ade80',
  },
  {
    id: 'espresso',
    name: 'Double Espresso',
    category: 'drink',
    priceCerbuck: 3,
    priceRespite: 50,
    xpReward: 12,
    shiftBucksReward: 12,
    prepHint: 'Rich classic double espresso',
    accentHex: '#92400e',
  },
  {
    id: 'cinnamon_roll',
    name: 'Cinnamon Roll',
    category: 'pastry',
    priceCerbuck: 6,
    priceRespite: 50,
    xpReward: 22,
    shiftBucksReward: 16,
    prepHint: 'Warm spiced cinnamon roll',
    accentHex: '#d97706',
  },
  {
    id: 'donut',
    name: 'Glazed Donut',
    category: 'pastry',
    priceCerbuck: 2,
    priceRespite: 50,
    xpReward: 8,
    shiftBucksReward: 10,
    prepHint: 'Sweet classic glazed donut',
    accentHex: '#f472b6',
  },
  {
    id: 'muffin',
    name: 'Blueberry Muffin',
    category: 'pastry',
    priceCerbuck: 4,
    priceRespite: 50,
    xpReward: 16,
    shiftBucksReward: 14,
    prepHint: 'Soft baked blueberry muffin',
    accentHex: '#60a5fa',
  },
  {
    id: 'iced_latte',
    name: 'Botanical Iced Latte',
    category: 'drink',
    priceCerbuck: 3,
    priceRespite: 50,
    xpReward: 14,
    shiftBucksReward: 12,
    prepHint: 'Chilled botanical iced coffee',
    accentHex: '#38bdf8',
  },
  {
    id: 'hot_mocha',
    name: 'Hot Choco Mocha',
    category: 'drink',
    priceCerbuck: 6,
    priceRespite: 50,
    xpReward: 24,
    shiftBucksReward: 18,
    prepHint: 'Rich warm chocolate mocha',
    accentHex: '#f87171',
  },
];

export const CAFE_EXTERIOR_DOOR_TRIGGER = {
  x: -90.55,
  z: 22.35,
  deckY: 2.5,
  triggerRadius: 2.85,
  exitSpawnX: -90.55,
  exitSpawnZ: 20.55,
  exitSpawnYaw: Math.PI,
} as const;

export const CAFE_ORIGIN_Y = 215.0;

export const CAFE_INTERIOR_BOUNDS = {
  // True 1:1 exterior-to-interior scale relative to 1.822m indoor avatar (0.55x of 3.312m plaza avatar):
  // Main Hall 12.10m x 8.60m (z in [-5.25 .. +3.35]), Projecting Left (+X) Wing 4.60m x 4.40m (z in [+3.35 .. +7.75])
  minX: -6.05,
  maxX: 6.05,
  minZ: -5.25,
  maxZ: 7.75,
  wingMinX: 1.45,
  courtyardMinZ: 3.35,
  spawnX: 0.0,
  spawnZ: 0.55,
  spawnYaw: Math.PI / 2,
  exitDoorX: 0.0,
  exitDoorZ: 2.70,
  baristaCounterFrontX: -0.2,
  baristaCounterFrontZ: -1.10,
  baristaCounterStandX: -0.2,
  baristaCounterStandZ: -3.35,
  workShiftExitPadX: 1.95,
  workShiftExitPadZ: -3.38,
  workShiftMinX: -1.62,
  workShiftMaxX: 1.95,
  workShiftMinZ: -3.78,
  workShiftMaxZ: -2.96,
  rotaBoardX: 3.04,
  rotaBoardZ: -3.62,
  atmMachineX: -4.25,
  atmMachineZ: -4.15,
} as const;

export const CAFE_APPLIANCE_TARGETS = {
  exitDoor: { x: 0.0, markerY: 0.65, promptY: 1.45, z: 2.70 },
  atmMachine: { x: -4.25, markerY: 1.98, promptY: 2.18, z: -4.82 },
  workShiftBoard: { x: 3.04, markerY: 2.24, promptY: 2.44, z: -4.42 },
  orderPosRegister: { x: -2.23, markerY: 1.56, promptY: 1.76, z: -1.99 },
  drinkEspressoMachine: {
    x: -0.91,
    markerY: 1.72,
    promptY: 1.92,
    z: -2.07,
    standX: -0.88,
    standZ: -2.95,
  },
  pastryDisplayCase: {
    x: 1.01,
    markerY: 1.96,
    promptY: 2.16,
    z: -2.07,
    standX: 0.96,
    standZ: -2.95,
  },
  arcadeSlotMachine: {
    x: 5.57,
    markerY: 2.04,
    promptY: 2.24,
    z: 2.85,
    standX: 4.75,
    standZ: 2.85,
  },
} as const;

/**
 * Clamps an indoor player position strictly inside the 1:1 L-shaped glasshouse footprint
 * (exact 180-degree rotation of the South Plaza exterior L-shape):
 *   Main Hall: x in [-6.8, +6.8], z in [-5.25, +5.25]
 *   Projecting Left/East Wing: x in [+1.65, +6.8], z in [+5.25, +9.65]
 */
export function clampCafeInteriorPosition(
  rawX: number,
  rawZ: number,
  wallMargin = 0.42,
): { x: number; z: number } {
  let x = Math.max(
    CAFE_INTERIOR_BOUNDS.minX + wallMargin,
    Math.min(CAFE_INTERIOR_BOUNDS.maxX - wallMargin, rawX),
  );
  let z = Math.max(
    CAFE_INTERIOR_BOUNDS.minZ + wallMargin,
    Math.min(CAFE_INTERIOR_BOUNDS.maxZ - wallMargin, rawZ),
  );
  const cornerX = CAFE_INTERIOR_BOUNDS.wingMinX + wallMargin;
  const cornerZ = CAFE_INTERIOR_BOUNDS.courtyardMinZ - wallMargin;
  if (x < cornerX && z > cornerZ) {
    const pushEast = cornerX - x;
    const pushNorth = z - cornerZ;
    if (pushEast < pushNorth) {
      x = cornerX;
    } else {
      z = cornerZ;
    }
  }
  return { x, z };
}

/**
 * While the player is actively working a Barista Work Shift (`isWorking === true`),
 * contains their position strictly inside the behind-counter wooden workspace corridor
 * (`x in [-1.62 .. +1.95]`, `z in [-3.78 .. -2.96]`) so they cannot exit past the
 * work-shift exit ring+triangle boundary at `x = 1.95` until they end their shift.
 */
export function clampCafeBaristaWorkShiftPosition(
  rawX: number,
  rawZ: number,
): { x: number; z: number } {
  return {
    x: Math.max(
      CAFE_INTERIOR_BOUNDS.workShiftMinX,
      Math.min(CAFE_INTERIOR_BOUNDS.workShiftMaxX, rawX),
    ),
    z: Math.max(
      CAFE_INTERIOR_BOUNDS.workShiftMinZ,
      Math.min(CAFE_INTERIOR_BOUNDS.workShiftMaxZ, rawZ),
    ),
  };
}

export const CAFE_GLOBAL_SCALE_SPEC = {
  // True rendered GLB avatar heights: 3.38m rig * 0.98 bodyGroup = 3.312m on Plaza; * 0.55 indoor scale = 1.822m inside Cafe & Hana's House
  plazaPlayerHeightM: 3.312,
  interiorPlayerHeightM: 1.822,
  exteriorTableScale: 1.74,
  exteriorChairScale: 1.74,
  exteriorBanquetteScale: 1.76,
  exteriorEspressoBarScale: 1.72,
  exteriorAtmScale: 1.74,
  exteriorPlantScale: 1.86,
  exteriorEavesY: 4.55,
  exteriorRidgeY: 6.95,
  exteriorDoorHalfW: 1.52,
  interiorTableScale: 0.96,
  interiorChairScale: 0.96,
  interiorBanquetteScale: 0.98,
  interiorEspressoBarScale: 0.96,
  interiorAtmScale: 1.0,
  interiorPlantScale: 1.04,
  interiorSeatIndicatorBlueRadiusM: 0.085,
  interiorSeatIndicatorGreenRadiusM: 0.098,
} as const;

export interface CafeInteriorSeatSpot {
  id: string;
  x: number;
  z: number;
  yaw: number;
  seatLiftY: number;
  indicatorHeightY: number;
}

// Character facing follows fwd = (cos yaw, -sin yaw) while Bentwood Rattan Chairs open
// along local +Z, so a chair rotated by chairYaw opens at yaw = chairYaw - Math.PI / 2:
// east/left-wing chairs (x=4.36, chairYaw=+PI/2 -> table at x=5.28) face +X (yaw=0);
// west chairs (x=-4.52, chairYaw=-PI/2 -> table at x=-5.45) face -X (yaw=Math.PI).
// Seat top is 0.475m -> indoor 0.55x scale calibrated seatLiftY = 0.475/0.55 - 0.78 ≈ 0.085.
export const CAFE_INTERIOR_SEAT_SPOTS: ReadonlyArray<CafeInteriorSeatSpot> = [
  { id: 'cafe_east_bistro_1', x: 3.61, z: -1.05, yaw: 0, seatLiftY: 0.085, indicatorHeightY: 0.73 },
  { id: 'cafe_east_bistro_2', x: 3.61, z: 1.15, yaw: 0, seatLiftY: 0.085, indicatorHeightY: 0.73 },
  { id: 'cafe_west_bistro_1', x: -3.72, z: -0.65, yaw: Math.PI, seatLiftY: 0.085, indicatorHeightY: 0.73 },
  { id: 'cafe_west_bistro_2', x: -3.72, z: 1.45, yaw: Math.PI, seatLiftY: 0.085, indicatorHeightY: 0.73 },
  { id: 'cafe_left_wing_1', x: 3.61, z: 5.55, yaw: 0, seatLiftY: 0.085, indicatorHeightY: 0.73 },
];

export const CAFE_CHAIR_STAND_UP_STEP_M = 0.74;

/**
 * Computes a pinch-free stand-up coordinate outside both the solid chair collider
 * and adjacent bistro table collider. When WASD points into or parallel to the table,
 * the exit vector is biased aisleward while preserving lateral movement direction.
 */
export function computeCafeSeatStandUpPosition(
  spot: CafeInteriorSeatSpot,
  moveDirX = 0,
  moveDirZ = 0,
): { x: number; z: number } {
  const tableDirX = Math.cos(spot.yaw);
  const tableDirZ = -Math.sin(spot.yaw);
  const aisleDirX = -tableDirX;
  const aisleDirZ = -tableDirZ;

  const inputLen = Math.hypot(moveDirX, moveDirZ);
  let dirX = aisleDirX;
  let dirZ = aisleDirZ;

  if (inputLen > 0.01) {
    const nx = moveDirX / inputLen;
    const nz = moveDirZ / inputLen;
    const aisleDot = nx * aisleDirX + nz * aisleDirZ;
    if (aisleDot >= 0.45) {
      dirX = nx;
      dirZ = nz;
    } else {
      const latAxisX = -tableDirZ;
      const latAxisZ = tableDirX;
      const latProj = nx * latAxisX + nz * latAxisZ;
      if (Math.abs(latProj) > 0.2) {
        const latSign = latProj >= 0 ? 1 : -1;
        const rawX = aisleDirX * 0.55 + latAxisX * latSign * 0.835;
        const rawZ = aisleDirZ * 0.55 + latAxisZ * latSign * 0.835;
        const rawLen = Math.hypot(rawX, rawZ) || 1;
        dirX = rawX / rawLen;
        dirZ = rawZ / rawLen;
      }
    }
  }

  return clampCafeInteriorPosition(
    spot.x + dirX * CAFE_CHAIR_STAND_UP_STEP_M,
    spot.z + dirZ * CAFE_CHAIR_STAND_UP_STEP_M,
  );
}

export const CAFE_SHIFT_MAX_ORDERS = 3;
export const CAFE_SHIFT_COMPLETION_BONUS_XP = 30;
export const CAFE_SHIFT_COMPLETION_BONUS_BUCKS = 25;
export const CAFE_BUCKS_TO_CERBUCK_RATE = 1; // 1 Shift Buck = 1 CERBUCK

export interface PlayerLevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  xpForNextLevel: number;
  progress01: number;
}

export function xpRequiredForLevelStep(level: number): number {
  const safeLv = Math.max(1, Math.floor(level));
  return Math.round(80 + (safeLv - 1) * 45 + Math.pow(safeLv - 1, 1.35) * 18);
}

export function computeLevelProgress(totalXpInput: number): PlayerLevelProgress {
  let remaining = Math.max(0, Math.floor(totalXpInput));
  let level = 1;
  while (level < 999) {
    const step = xpRequiredForLevelStep(level);
    if (remaining < step) {
      return {
        level,
        totalXp: Math.max(0, Math.floor(totalXpInput)),
        currentLevelXp: remaining,
        xpForNextLevel: step,
        progress01: Math.max(0, Math.min(1, remaining / step)),
      };
    }
    remaining -= step;
    level += 1;
  }
  const capStep = xpRequiredForLevelStep(level);
  return {
    level,
    totalXp: Math.max(0, Math.floor(totalXpInput)),
    currentLevelXp: capStep,
    xpForNextLevel: capStep,
    progress01: 1,
  };
}

export interface XpGainResult {
  xpAdded: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  levelsGained: number;
  progress: PlayerLevelProgress;
}

export function applyPlayerXpGain(currentTotalXp: number, gainXp: number): XpGainResult {
  const prev = computeLevelProgress(currentTotalXp);
  const safeGain = Math.max(0, Math.round(gainXp));
  const next = computeLevelProgress(prev.totalXp + safeGain);
  return {
    xpAdded: safeGain,
    previousLevel: prev.level,
    newLevel: next.level,
    leveledUp: next.level > prev.level,
    levelsGained: Math.max(0, next.level - prev.level),
    progress: next,
  };
}

export interface CafeActiveCustomerOrder {
  orderId: string;
  customerName: string;
  item: CafeMenuItemSpec;
  orderNumber: number;
  maxOrdersInShift: number;
}

export interface CafeShiftQueueEntry {
  id: string;
  name: string;
  isSelf: boolean;
}

export interface CafeActiveOtherWorker {
  id: string;
  name: string;
  ordersServed: number;
  maxOrders: number;
}

export interface CafeWorkShiftState {
  isWorking: boolean;
  ordersCompletedInShift: number;
  maxOrdersInShift: number;
  activeOrder: CafeActiveCustomerOrder | null;
  totalOrdersServedEver: number;
  otherActiveWorker?: CafeActiveOtherWorker | null;
  shiftQueue?: ReadonlyArray<CafeShiftQueueEntry>;
}

const AI_CAFE_CUSTOMER_NAMES = [
  'Sora',
  'Mika',
  'Kenji',
  'Lina',
  'Rafi',
  'Nadia',
  'Taro',
  'Ayu',
] as const;

const AI_CAFE_SHIFT_WORKER_NAMES = [
  'Riko (Citizen)',
  'Mika (Citizen)',
  'Kenji (Citizen)',
] as const;

export function createInitialCafeWorkShiftState(totalOrdersServedEver = 0): CafeWorkShiftState {
  return {
    isWorking: false,
    ordersCompletedInShift: 0,
    maxOrdersInShift: CAFE_SHIFT_MAX_ORDERS,
    activeOrder: null,
    totalOrdersServedEver,
    otherActiveWorker: null,
    shiftQueue: [],
  };
}

export function pickNextAiCafeOrder(
  orderNumber: number,
  seed = Date.now(),
  maxOrdersInShift = CAFE_SHIFT_MAX_ORDERS,
): CafeActiveCustomerOrder {
  const safeSeed = Math.abs(Math.floor(seed));
  const item = CAFE_MENU_ITEMS[(safeSeed + orderNumber * 3) % CAFE_MENU_ITEMS.length];
  const customerName = AI_CAFE_CUSTOMER_NAMES[(safeSeed + orderNumber) % AI_CAFE_CUSTOMER_NAMES.length];
  return {
    orderId: `order-${orderNumber}-${safeSeed}`,
    customerName,
    item,
    orderNumber,
    maxOrdersInShift,
  };
}

export function startCafeWorkShift(
  prev: CafeWorkShiftState,
  seed = Date.now(),
): CafeWorkShiftState {
  const remainingQueue = (prev.shiftQueue ?? []).filter((entry) => !entry.isSelf);
  const safeSeed = Math.abs(Math.floor(seed));
  const nextNpcName =
    AI_CAFE_SHIFT_WORKER_NAMES[safeSeed % AI_CAFE_SHIFT_WORKER_NAMES.length];
  const queueWithWaitingPeer: ReadonlyArray<CafeShiftQueueEntry> =
    remainingQueue.length > 0
      ? remainingQueue
      : [{ id: `npc-worker-${safeSeed}`, name: nextNpcName, isSelf: false }];

  return {
    isWorking: true,
    ordersCompletedInShift: 0,
    maxOrdersInShift: CAFE_SHIFT_MAX_ORDERS,
    activeOrder: pickNextAiCafeOrder(1, seed, CAFE_SHIFT_MAX_ORDERS),
    totalOrdersServedEver: prev.totalOrdersServedEver,
    otherActiveWorker: null,
    shiftQueue: queueWithWaitingPeer,
  };
}

export interface ServeCafeOrderResult {
  served: boolean;
  servedItem: CafeMenuItemSpec | null;
  customerName: string | null;
  xpGained: number;
  bucksEarned: number;
  shiftCompleted: boolean;
  nextShiftState: CafeWorkShiftState;
}

export function serveActiveCafeOrder(
  prev: CafeWorkShiftState,
  seed = Date.now(),
): ServeCafeOrderResult {
  if (!prev.isWorking || !prev.activeOrder) {
    return {
      served: false,
      servedItem: null,
      customerName: null,
      xpGained: 0,
      bucksEarned: 0,
      shiftCompleted: false,
      nextShiftState: prev,
    };
  }
  const servedOrder = prev.activeOrder;
  const completedCount = prev.ordersCompletedInShift + 1;
  const shiftCompleted = completedCount >= prev.maxOrdersInShift;
  const baseXp = servedOrder.item.xpReward + 15;
  const baseBucks = servedOrder.item.shiftBucksReward;
  const xpGained = baseXp + (shiftCompleted ? CAFE_SHIFT_COMPLETION_BONUS_XP : 0);
  const bucksEarned = baseBucks + (shiftCompleted ? CAFE_SHIFT_COMPLETION_BONUS_BUCKS : 0);

  // When 1 round (3 serves) completes, player exits shift and must register again;
  // any waiting worker in queue advances into the active barista slot.
  const currentQueue = (prev.shiftQueue ?? []).filter((entry) => !entry.isSelf);
  const nextQueueWorker = shiftCompleted && currentQueue.length > 0 ? currentQueue[0] : null;
  const remainingQueueAfterPromote =
    shiftCompleted && currentQueue.length > 0 ? currentQueue.slice(1) : currentQueue;

  const nextShiftState: CafeWorkShiftState = shiftCompleted
    ? {
        isWorking: false,
        ordersCompletedInShift: completedCount,
        maxOrdersInShift: prev.maxOrdersInShift,
        activeOrder: null,
        totalOrdersServedEver: prev.totalOrdersServedEver + 1,
        otherActiveWorker: nextQueueWorker
          ? {
              id: nextQueueWorker.id,
              name: nextQueueWorker.name,
              ordersServed: 0,
              maxOrders: CAFE_SHIFT_MAX_ORDERS,
            }
          : null,
        shiftQueue: remainingQueueAfterPromote,
      }
    : {
        isWorking: true,
        ordersCompletedInShift: completedCount,
        maxOrdersInShift: prev.maxOrdersInShift,
        activeOrder: pickNextAiCafeOrder(completedCount + 1, seed + 17, prev.maxOrdersInShift),
        totalOrdersServedEver: prev.totalOrdersServedEver + 1,
        otherActiveWorker: null,
        shiftQueue: prev.shiftQueue ?? [],
      };

  return {
    served: true,
    servedItem: servedOrder.item,
    customerName: servedOrder.customerName,
    xpGained,
    bucksEarned,
    shiftCompleted,
    nextShiftState,
  };
}

export function joinCafeWorkShiftQueue(
  prev: CafeWorkShiftState,
  playerName = 'YOU',
  seed = Date.now(),
): { nextState: CafeWorkShiftState; startedImmediately: boolean; queuePosition: number } {
  if (prev.isWorking) {
    return { nextState: prev, startedImmediately: false, queuePosition: 0 };
  }
  if (!prev.otherActiveWorker) {
    const started = startCafeWorkShift(prev, seed);
    return { nextState: started, startedImmediately: true, queuePosition: 0 };
  }
  const existingQueue = prev.shiftQueue ?? [];
  const existingIdx = existingQueue.findIndex((entry) => entry.isSelf);
  if (existingIdx >= 0) {
    return {
      nextState: prev,
      startedImmediately: false,
      queuePosition: existingIdx + 1,
    };
  }
  const cleanName = playerName.trim() ? `${playerName.trim()} (YOU)` : 'YOU';
  const updatedQueue: ReadonlyArray<CafeShiftQueueEntry> = [
    ...existingQueue,
    { id: 'self-player', name: cleanName, isSelf: true },
  ];
  return {
    nextState: {
      ...prev,
      shiftQueue: updatedQueue,
    },
    startedImmediately: false,
    queuePosition: updatedQueue.length,
  };
}

export function leaveCafeWorkShiftQueue(prev: CafeWorkShiftState): CafeWorkShiftState {
  const existingQueue = prev.shiftQueue ?? [];
  if (!existingQueue.some((entry) => entry.isSelf)) return prev;
  return {
    ...prev,
    shiftQueue: existingQueue.filter((entry) => !entry.isSelf),
  };
}

export function stepOtherActiveCafeWorkerServe(
  prev: CafeWorkShiftState,
  seed = Date.now(),
): {
  nextState: CafeWorkShiftState;
  promotedSelfToWorking: boolean;
  completedWorkerName: string | null;
} {
  if (prev.isWorking || !prev.otherActiveWorker) {
    return {
      nextState: prev,
      promotedSelfToWorking: false,
      completedWorkerName: null,
    };
  }
  const active = prev.otherActiveWorker;
  const nextServed = active.ordersServed + 1;
  if (nextServed < active.maxOrders) {
    return {
      nextState: {
        ...prev,
        otherActiveWorker: {
          ...active,
          ordersServed: nextServed,
        },
      },
      promotedSelfToWorking: false,
      completedWorkerName: null,
    };
  }

  // Active other worker finished all 3 serves in their round!
  const completedName = active.name;
  const currentQueue = prev.shiftQueue ?? [];
  if (currentQueue.length === 0) {
    return {
      nextState: {
        ...prev,
        otherActiveWorker: null,
        shiftQueue: [],
      },
      promotedSelfToWorking: false,
      completedWorkerName: completedName,
    };
  }

  const nextUp = currentQueue[0];
  const restQueue = currentQueue.slice(1);
  if (nextUp.isSelf) {
    const startedSelf = startCafeWorkShift(
      {
        ...prev,
        otherActiveWorker: null,
        shiftQueue: restQueue,
      },
      seed,
    );
    return {
      nextState: startedSelf,
      promotedSelfToWorking: true,
      completedWorkerName: completedName,
    };
  }

  return {
    nextState: {
      ...prev,
      otherActiveWorker: {
        id: nextUp.id,
        name: nextUp.name,
        ordersServed: 0,
        maxOrders: CAFE_SHIFT_MAX_ORDERS,
      },
      shiftQueue: restQueue,
    },
    promotedSelfToWorking: false,
    completedWorkerName: completedName,
  };
}

export function toggleSimulatedOtherCafeWorker(
  prev: CafeWorkShiftState,
  seed = Date.now(),
): CafeWorkShiftState {
  if (prev.isWorking) return prev;
  if (prev.otherActiveWorker) {
    return {
      ...prev,
      otherActiveWorker: null,
      shiftQueue: [],
    };
  }
  const safeSeed = Math.abs(Math.floor(seed));
  const npcName = AI_CAFE_SHIFT_WORKER_NAMES[safeSeed % AI_CAFE_SHIFT_WORKER_NAMES.length];
  return {
    ...prev,
    otherActiveWorker: {
      id: `sim-worker-${safeSeed}`,
      name: npcName,
      ordersServed: 0,
      maxOrders: CAFE_SHIFT_MAX_ORDERS,
    },
  };
}

export type CafeMenuItemId = CafeMenuItemSpec['id'];

export const CAFE_ITEM_CONSUME_DURATION_MS = 8000;
export const CAFE_MAX_BATCH_ORDER_ITEMS = 6;

export interface CafeBatchOrderEntry {
  itemId: CafeMenuItemId;
  quantity: number;
}

export interface CafeConsumerQueueState {
  activeItem: CafeMenuItemSpec | null;
  queuedItems: ReadonlyArray<CafeMenuItemSpec>;
  startedAtMs: number;
  itemEndsAtMs: number;
  totalBatchSize: number;
  consumedCount: number;
}

export interface CafeConsumerRemainingSummary {
  activeItem: CafeMenuItemSpec | null;
  queuedCount: number;
  totalRemainingCount: number;
  remainingActiveMs: number;
  totalRemainingMs: number;
  isConsuming: boolean;
}

export function createInitialCafeConsumerState(): CafeConsumerQueueState {
  return {
    activeItem: null,
    queuedItems: [],
    startedAtMs: 0,
    itemEndsAtMs: 0,
    totalBatchSize: 0,
    consumedCount: 0,
  };
}

export function advanceCafeConsumerState(
  state: CafeConsumerQueueState,
  nowMs = Date.now(),
): {
  nextState: CafeConsumerQueueState;
  finishedItems: CafeMenuItemSpec[];
  batchCompleted: boolean;
} {
  if (!state.activeItem) {
    return {
      nextState: state,
      finishedItems: [],
      batchCompleted: false,
    };
  }
  const finishedItems: CafeMenuItemSpec[] = [];
  let activeItem: CafeMenuItemSpec | null = state.activeItem;
  let queued = state.queuedItems.slice();
  let startedAtMs = state.startedAtMs;
  let itemEndsAtMs = state.itemEndsAtMs;
  let consumedCount = state.consumedCount;

  while (activeItem && nowMs >= itemEndsAtMs) {
    finishedItems.push(activeItem);
    consumedCount += 1;
    if (queued.length > 0) {
      activeItem = queued.shift()!;
      startedAtMs = itemEndsAtMs;
      itemEndsAtMs = startedAtMs + CAFE_ITEM_CONSUME_DURATION_MS;
    } else {
      activeItem = null;
      startedAtMs = 0;
      itemEndsAtMs = 0;
    }
  }

  if (finishedItems.length === 0) {
    return {
      nextState: state,
      finishedItems,
      batchCompleted: false,
    };
  }

  if (!activeItem) {
    return {
      nextState: createInitialCafeConsumerState(),
      finishedItems,
      batchCompleted: true,
    };
  }

  return {
    nextState: {
      activeItem,
      queuedItems: queued,
      startedAtMs,
      itemEndsAtMs,
      totalBatchSize: state.totalBatchSize,
      consumedCount,
    },
    finishedItems,
    batchCompleted: false,
  };
}

export function getCafeConsumerRemainingSummary(
  state: CafeConsumerQueueState,
  nowMs = Date.now(),
): CafeConsumerRemainingSummary {
  const advanced = advanceCafeConsumerState(state, nowMs).nextState;
  if (!advanced.activeItem) {
    return {
      activeItem: null,
      queuedCount: 0,
      totalRemainingCount: 0,
      remainingActiveMs: 0,
      totalRemainingMs: 0,
      isConsuming: false,
    };
  }
  const remainingActiveMs = Math.max(0, advanced.itemEndsAtMs - nowMs);
  const queuedCount = advanced.queuedItems.length;
  return {
    activeItem: advanced.activeItem,
    queuedCount,
    totalRemainingCount: 1 + queuedCount,
    remainingActiveMs,
    totalRemainingMs: remainingActiveMs + queuedCount * CAFE_ITEM_CONSUME_DURATION_MS,
    isConsuming: true,
  };
}

export interface PurchaseCafeOrderBatchResult {
  purchased: boolean;
  reason?:
    | 'still_consuming'
    | 'empty_batch'
    | 'exceeds_max_batch'
    | 'invalid_item'
    | 'insufficient_cercoin';
  items: CafeMenuItemSpec[];
  totalPriceCercoin: number;
  nextCercoin: number;
  xpGained: number;
  nextConsumerState: CafeConsumerQueueState;
}

export function purchaseCafeOrderBatch(
  entries: ReadonlyArray<CafeBatchOrderEntry | CafeMenuItemId>,
  currentCercoin: number,
  consumerState: CafeConsumerQueueState,
  nowMs = Date.now(),
): PurchaseCafeOrderBatchResult {
  const advancedState = advanceCafeConsumerState(consumerState, nowMs).nextState;
  if (advancedState.activeItem) {
    return {
      purchased: false,
      reason: 'still_consuming',
      items: [],
      totalPriceCercoin: 0,
      nextCercoin: currentCercoin,
      xpGained: 0,
      nextConsumerState: advancedState,
    };
  }

  const expanded: CafeMenuItemSpec[] = [];
  for (const entry of entries) {
    const itemId = typeof entry === 'string' ? entry : entry.itemId;
    const rawQty = typeof entry === 'string' ? 1 : Math.floor(entry.quantity);
    if (rawQty <= 0) continue;
    const spec = CAFE_MENU_ITEMS.find((m) => m.id === itemId);
    if (!spec) {
      return {
        purchased: false,
        reason: 'invalid_item',
        items: [],
        totalPriceCercoin: 0,
        nextCercoin: currentCercoin,
        xpGained: 0,
        nextConsumerState: advancedState,
      };
    }
    for (let q = 0; q < rawQty; q++) {
      expanded.push(spec);
      if (expanded.length > CAFE_MAX_BATCH_ORDER_ITEMS) {
        return {
          purchased: false,
          reason: 'exceeds_max_batch',
          items: [],
          totalPriceCercoin: 0,
          nextCercoin: currentCercoin,
          xpGained: 0,
          nextConsumerState: advancedState,
        };
      }
    }
  }

  if (expanded.length === 0) {
    return {
      purchased: false,
      reason: 'empty_batch',
      items: [],
      totalPriceCercoin: 0,
      nextCercoin: currentCercoin,
      xpGained: 0,
      nextConsumerState: advancedState,
    };
  }

  let totalPriceCercoin = 0;
  let xpGained = 0;
  for (const it of expanded) {
    totalPriceCercoin += it.priceCerbuck;
    xpGained += it.xpReward;
  }

  if (currentCercoin < totalPriceCercoin) {
    return {
      purchased: false,
      reason: 'insufficient_cercoin',
      items: expanded,
      totalPriceCercoin,
      nextCercoin: currentCercoin,
      xpGained: 0,
      nextConsumerState: advancedState,
    };
  }

  return {
    purchased: true,
    items: expanded,
    totalPriceCercoin,
    nextCercoin: currentCercoin - totalPriceCercoin,
    xpGained,
    nextConsumerState: {
      activeItem: expanded[0],
      queuedItems: expanded.slice(1),
      startedAtMs: nowMs,
      itemEndsAtMs: nowMs + CAFE_ITEM_CONSUME_DURATION_MS,
      totalBatchSize: expanded.length,
      consumedCount: 0,
    },
  };
}

export interface PurchaseCafeFoodResult {
  purchased: boolean;
  reason?: 'insufficient_cercoin' | 'item_not_found' | 'still_consuming';
  item: CafeMenuItemSpec | null;
  nextCercoin: number;
  xpGained: number;
  nextConsumerState?: CafeConsumerQueueState;
}

export function purchaseCafeMenuItem(
  itemId: CafeMenuItemSpec['id'],
  currentCercoin: number,
  consumerState?: CafeConsumerQueueState,
  nowMs = Date.now(),
): PurchaseCafeFoodResult {
  const item = CAFE_MENU_ITEMS.find((m) => m.id === itemId) ?? null;
  if (!item) {
    return {
      purchased: false,
      reason: 'item_not_found',
      item: null,
      nextCercoin: currentCercoin,
      xpGained: 0,
      nextConsumerState: consumerState,
    };
  }
  const activeState = consumerState ?? createInitialCafeConsumerState();
  const batchRes = purchaseCafeOrderBatch([itemId], currentCercoin, activeState, nowMs);
  if (!batchRes.purchased) {
    return {
      purchased: false,
      reason:
        batchRes.reason === 'still_consuming'
          ? 'still_consuming'
          : batchRes.reason === 'insufficient_cercoin'
            ? 'insufficient_cercoin'
            : 'item_not_found',
      item,
      nextCercoin: currentCercoin,
      xpGained: 0,
      nextConsumerState: batchRes.nextConsumerState,
    };
  }
  return {
    purchased: true,
    item,
    nextCercoin: batchRes.nextCercoin,
    xpGained: batchRes.xpGained,
    nextConsumerState: batchRes.nextConsumerState,
  };
}

export interface ExchangeCafeBucksResult {
  exchanged: boolean;
  bucksSpent: number;
  cerbuckReceived: number;
  nextBucks: number;
  nextCerbuck: number;
}

export function exchangeCafeBucksToCerbuck(
  requestedBucks: number,
  currentBucks: number,
  currentCerbuck: number,
): ExchangeCafeBucksResult {
  const cleanBucks = Math.min(
    Math.max(0, Math.floor(requestedBucks)),
    Math.max(0, Math.floor(currentBucks)),
  );
  if (cleanBucks <= 0) {
    return {
      exchanged: false,
      bucksSpent: 0,
      cerbuckReceived: 0,
      nextBucks: currentBucks,
      nextCerbuck: currentCerbuck,
    };
  }
  const cerbuckReceived = cleanBucks * CAFE_BUCKS_TO_CERBUCK_RATE;
  return {
    exchanged: true,
    bucksSpent: cleanBucks,
    cerbuckReceived,
    nextBucks: currentBucks - cleanBucks,
    nextCerbuck: currentCerbuck + cerbuckReceived,
  };
}

export type CafeStationInteractionKind =
  | 'exit_door'
  | 'serve_customer'
  | 'order_counter'
  | 'rota_board'
  | 'atm_machine'
  | 'arcade_slot';

export const CAFE_SEAT_PROXIMITY_RADIUS = 1.85;
export const CAFE_CHAIR_HALF_EXTENT_M = 0.27;

function distanceToAabb2d(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  hw: number,
  hd: number,
): number {
  const dx = Math.max(0, Math.abs(px - cx) - hw);
  const dz = Math.max(0, Math.abs(pz - cz) - hd);
  return Math.hypot(dx, dz);
}

/**
 * Exact 2D surface distance from `(px, pz)` to a cafe chair's physical 3D collider footprint.
 */
export function computeCafeSeatObjectDistance(
  px: number,
  pz: number,
  spot: Pick<CafeInteriorSeatSpot, 'x' | 'z'>,
): number {
  return distanceToAabb2d(
    px,
    pz,
    spot.x,
    spot.z,
    CAFE_CHAIR_HALF_EXTENT_M,
    CAFE_CHAIR_HALF_EXTENT_M,
  );
}

/**
 * Exact 2D surface distance from `(px, pz)` to the physical 3D object footprint of a cafe station.
 */
export function computeCafeStationObjectDistance(
  px: number,
  pz: number,
  kind: CafeStationInteractionKind,
  isWorking: boolean,
  activeOrderCategory: 'drink' | 'pastry' | null = null,
): number {
  switch (kind) {
    case 'rota_board':
      if (isWorking) {
        return Math.hypot(
          px - CAFE_INTERIOR_BOUNDS.workShiftExitPadX,
          pz - CAFE_INTERIOR_BOUNDS.workShiftExitPadZ,
        );
      }
      // Joined Wooden Base Cabinet + Wall-Mounted Work Shift Board collider (`cafe_rota_board`)
      return distanceToAabb2d(px, pz, 3.04, -4.72, 1.02, 0.50);
    case 'atm_machine':
      return distanceToAabb2d(px, pz, -4.25, -4.95, 0.42, 0.36);
    case 'arcade_slot':
      return distanceToAabb2d(px, pz, 6.32, 4.33, 0.38, 0.42);
    case 'order_counter':
      return distanceToAabb2d(px, pz, -0.45, -2.05, 2.54, 0.49);
    case 'exit_door':
      return distanceToAabb2d(
        px,
        pz,
        CAFE_INTERIOR_BOUNDS.exitDoorX,
        CAFE_INTERIOR_BOUNDS.exitDoorZ,
        0.55,
        0.35,
      );
    case 'serve_customer': {
      if (activeOrderCategory === 'pastry') {
        return Math.hypot(
          px - CAFE_APPLIANCE_TARGETS.pastryDisplayCase.x,
          pz - CAFE_APPLIANCE_TARGETS.pastryDisplayCase.z,
        );
      }
      if (activeOrderCategory === 'drink') {
        return Math.hypot(
          px - CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.x,
          pz - CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.z,
        );
      }
      return distanceToAabb2d(px, pz, -0.45, -2.05, 2.54, 0.49);
    }
  }
}

export interface CafeNearestPromptOrSeatResult {
  target: 'none' | 'station' | 'seat';
  stationKind: CafeStationInteractionKind | null;
  seatIndex: number;
  seatSpot: CafeInteriorSeatSpot | null;
  objectDistance: number;
}

/**
 * Unified proximity arbiter inside the Botanical Glasshouse Cafe:
 * When both a Cafe station (such as the Work Shift rota board) and a Cafe chair (`SIT`)
 * are simultaneously within interaction range, resolves strictly to whichever physical
 * 3D object (`bendanya`) is closer to the player.
 */
export function resolveNearestCafePromptOrSeat(
  px: number,
  pz: number,
  isWorking: boolean,
  activeOrderCategory: 'drink' | 'pastry' | null = null,
  isSeatOccupied?: (spot: CafeInteriorSeatSpot) => boolean,
): CafeNearestPromptOrSeatResult {
  const station = detectNearestCafeStation(px, pz, isWorking, activeOrderCategory);
  const stationObjectDist =
    station.kind !== null
      ? computeCafeStationObjectDistance(px, pz, station.kind, isWorking, activeOrderCategory)
      : Infinity;

  let bestSeatIdx = -1;
  let bestSeatObjectDist = Infinity;
  if (!isWorking) {
    for (let i = 0; i < CAFE_INTERIOR_SEAT_SPOTS.length; i++) {
      const spot = CAFE_INTERIOR_SEAT_SPOTS[i];
      if (isSeatOccupied?.(spot)) continue;
      const centerDist = Math.hypot(px - spot.x, pz - spot.z);
      if (centerDist <= CAFE_SEAT_PROXIMITY_RADIUS) {
        const objDist = computeCafeSeatObjectDistance(px, pz, spot);
        if (objDist < bestSeatObjectDist) {
          bestSeatObjectDist = objDist;
          bestSeatIdx = i;
        }
      }
    }
  }

  const hasStation = station.kind !== null;
  const hasSeat = bestSeatIdx !== -1;

  if (hasStation && hasSeat) {
    if (bestSeatObjectDist < stationObjectDist) {
      return {
        target: 'seat',
        stationKind: null,
        seatIndex: bestSeatIdx,
        seatSpot: CAFE_INTERIOR_SEAT_SPOTS[bestSeatIdx],
        objectDistance: bestSeatObjectDist,
      };
    }
    return {
      target: 'station',
      stationKind: station.kind,
      seatIndex: -1,
      seatSpot: null,
      objectDistance: stationObjectDist,
    };
  }

  if (hasStation) {
    return {
      target: 'station',
      stationKind: station.kind,
      seatIndex: -1,
      seatSpot: null,
      objectDistance: stationObjectDist,
    };
  }

  if (hasSeat) {
    return {
      target: 'seat',
      stationKind: null,
      seatIndex: bestSeatIdx,
      seatSpot: CAFE_INTERIOR_SEAT_SPOTS[bestSeatIdx],
      objectDistance: bestSeatObjectDist,
    };
  }

  return {
    target: 'none',
    stationKind: null,
    seatIndex: -1,
    seatSpot: null,
    objectDistance: Infinity,
  };
}

export function detectNearestCafeStation(
  px: number,
  pz: number,
  isWorking: boolean,
  activeOrderCategory: 'drink' | 'pastry' | null = null,
): { kind: CafeStationInteractionKind | null; dist: number } {
  if (isWorking) {
    const dWorkExitPad = Math.hypot(
      px - CAFE_INTERIOR_BOUNDS.workShiftExitPadX,
      pz - CAFE_INTERIOR_BOUNDS.workShiftExitPadZ,
    );
    if (dWorkExitPad <= 0.68) {
      return { kind: 'rota_board', dist: dWorkExitPad };
    }
  }

  const activeAppliance =
    activeOrderCategory === 'pastry'
      ? CAFE_APPLIANCE_TARGETS.pastryDisplayCase
      : activeOrderCategory === 'drink'
        ? CAFE_APPLIANCE_TARGETS.drinkEspressoMachine
        : null;

  const candidates: Array<{ kind: CafeStationInteractionKind; x: number; z: number; radius: number }> = [
    {
      kind: 'exit_door',
      x: CAFE_INTERIOR_BOUNDS.exitDoorX,
      z: CAFE_INTERIOR_BOUNDS.exitDoorZ,
      radius: 1.25,
    },
    {
      kind: 'atm_machine',
      x: CAFE_INTERIOR_BOUNDS.atmMachineX,
      z: CAFE_INTERIOR_BOUNDS.atmMachineZ,
      radius: 2.1,
    },
    {
      kind: 'rota_board',
      x: CAFE_INTERIOR_BOUNDS.rotaBoardX,
      z: CAFE_INTERIOR_BOUNDS.rotaBoardZ,
      radius: 2.25,
    },
    ...(isWorking
      ? [
          ...(activeAppliance
            ? [
                {
                  kind: 'serve_customer' as const,
                  x: activeAppliance.standX,
                  z: activeAppliance.standZ,
                  radius: 2.65,
                },
              ]
            : []),
          {
            kind: 'serve_customer' as const,
            x: CAFE_INTERIOR_BOUNDS.baristaCounterStandX,
            z: CAFE_INTERIOR_BOUNDS.baristaCounterStandZ,
            radius: 2.65,
          },
        ]
      : [
          {
            kind: 'order_counter' as const,
            x: CAFE_APPLIANCE_TARGETS.orderPosRegister.x,
            z: CAFE_INTERIOR_BOUNDS.baristaCounterFrontZ,
            radius: 1.65,
          },
          {
            kind: 'order_counter' as const,
            x: CAFE_INTERIOR_BOUNDS.baristaCounterFrontX,
            z: CAFE_INTERIOR_BOUNDS.baristaCounterFrontZ,
            radius: 1.55,
          },
          {
            kind: 'arcade_slot' as const,
            x: CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standX,
            z: CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.standZ,
            radius: 1.95,
          },
        ]),
  ];

  let bestKind: CafeStationInteractionKind | null = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(px - c.x, pz - c.z);
    if (d <= c.radius && d < bestDist) {
      bestKind = c.kind;
      bestDist = d;
    }
  }
  return { kind: bestKind, dist: bestDist };
}

/**
 * Exact 2D distance (in meters) outside the L-shaped glasshouse interior footprint:
 * - Returns `0` for any point inside the Main Hall (`[-6.8..6.8] x [-5.25..5.25]`)
 *   or inside the Projecting Left (+X) Wing (`[1.65..6.8] x [5.25..9.65]`).
 * - Returns `> 0` for any outdoor background object (courtyard patio, parasol table, balustrade, garden).
 */
export function computeCafeExteriorDistance(localX: number, localZ: number): number {
  const dxMain = Math.max(
    Math.max(CAFE_INTERIOR_BOUNDS.minX - localX, localX - CAFE_INTERIOR_BOUNDS.maxX),
    0,
  );
  const dzMain = Math.max(
    Math.max(CAFE_INTERIOR_BOUNDS.minZ - localZ, localZ - CAFE_INTERIOR_BOUNDS.courtyardMinZ),
    0,
  );
  const dMain = Math.hypot(dxMain, dzMain);

  const dxWing = Math.max(
    Math.max(CAFE_INTERIOR_BOUNDS.wingMinX - localX, localX - CAFE_INTERIOR_BOUNDS.maxX),
    0,
  );
  const dzWing = Math.max(
    Math.max(CAFE_INTERIOR_BOUNDS.courtyardMinZ - localZ, localZ - CAFE_INTERIOR_BOUNDS.maxZ),
    0,
  );
  const dWing = Math.hypot(dxWing, dzWing);

  return Math.min(dMain, dWing);
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the soft exterior mist & defocus blend factor (`0` strictly inside the room so indoor
 * visuals stay 100% sharp; `0.30..0.88` outside the glasshouse ramping smoothly with distance).
 */
export function computeCafeExteriorMistFactor(localX: number, localZ: number): number {
  const distOutside = computeCafeExteriorDistance(localX, localZ);
  if (distOutside <= 0.001) return 0;
  return Math.min(0.88, 0.30 + smoothstep01(0.15, 9.0, distOutside) * 0.58);
}

export type IndoorOrbitRoomKind = 'cafe_interior' | 'house_visit' | 'casino_interior';

export interface HouseCameraObstructionBox {
  name?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Playable envelope for Private House walk-in exploration (`house_visit`).
 * Spans the full walled courtyard garden (`Col_Courtyard_W/E/N/S`) surrounding
 * the glass apartment (`houseMinX..houseMaxX, houseMinZ..houseMaxZ`).
 * The player spawns outside on the stepping stones right in front of the wooden
 * garden gate (`pintu kayu`) facing inward toward the yard & apartment, and the
 * glowing exit portal sits at that wooden gate threshold.
 */
export type HouseVisitModelId = 'glass_modern' | 'spring_courtyard_villa';

export const HOUSE_VISIT_INDOOR_BOUNDS = {
  minX: -8.67,
  maxX: 8.67,
  minZ: -6.87,
  maxZ: 7.47,
  houseMinX: -5.3,
  houseMaxX: 5.3,
  houseMinZ: -3.7,
  houseMaxZ: 3.7,
  spawnX: -6.2,
  spawnZ: 6.15,
  spawnYaw: 2.08,
  exitX: -6.95,
  exitZ: 6.92,
  exitY: -0.125,
  exitTriggerRadius: 1.75,
} as const;

/**
 * Playable estate envelope for the 2-story Spring Courtyard Villa
 * (`spring_courtyard_villa.glb`). Covers the walled cobblestone/garden estate
 * (`Col_Perim_West/East/North/South`), main 2-story villa, L-wing sunroom,
 * pool deck, gazebo, front portico, and 2nd-floor balcony/roof terrace.
 */
export const SPRING_COURTYARD_VILLA_BOUNDS = {
  minX: -17.45,
  maxX: 17.45,
  minZ: -29.45,
  maxZ: 27.45,
  houseMinX: -12.8,
  houseMaxX: 12.8,
  houseMinZ: -9.8,
  houseMaxZ: 9.8,
  spawnX: 0.0,
  spawnZ: 13.8,
  spawnYaw: Math.PI,
  exitX: 0.0,
  exitZ: 15.65,
  exitY: 0.03,
  exitTriggerRadius: 1.9,
  defaultCamYaw: 0.65,
  defaultCamPitch: 0.36,
  defaultCamDist: 4.0,
} as const;

export function getHouseVisitBounds(modelId: HouseVisitModelId = 'glass_modern') {
  return modelId === 'spring_courtyard_villa'
    ? SPRING_COURTYARD_VILLA_BOUNDS
    : HOUSE_VISIT_INDOOR_BOUNDS;
}

/**
 * Vertical scale factor applied to the apartment's walls/ceilings/roof in
 * `cerriaHouseSceneBuilder.ts` (kept in sync here for fallback camera AABBs).
 */
const HOUSE_CAMERA_SHELL_HEIGHT_SCALE = 1.24;

/**
 * Default room-local 3D AABBs of the Glass Modern apartment's solid walls,
 * interior partitions, glass facades, courtyard perimeter walls, and raised
 * roof/ceiling slabs. Used from frame 1 (before async GLB load completes) and
 * in deterministic unit tests so the camera never penetrates any wall or roof.
 */
export const DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES: readonly HouseCameraObstructionBox[] = [
  // Courtyard perimeter walls
  { name: 'Col_Courtyard_W', minX: -9.13, maxX: -8.67, minY: -0.3, maxY: 3.0, minZ: -7.4, maxZ: 8.0 },
  { name: 'Col_Courtyard_E', minX: 8.67, maxX: 9.13, minY: -0.3, maxY: 3.0, minZ: -7.4, maxZ: 8.0 },
  { name: 'Col_Courtyard_N', minX: -9.2, maxX: 9.2, minY: -0.3, maxY: 3.0, minZ: -7.33, maxZ: -6.87 },
  { name: 'Col_Courtyard_S', minX: -9.2, maxX: 9.2, minY: -0.3, maxY: 3.0, minZ: 7.47, maxZ: 7.93 },
  // Exterior apartment walls (leaving the south front doorway x in [-1.55, -0.65] open!)
  { name: 'Col_Wall_West', minX: -5.3, maxX: -5.14, minY: 0, maxY: 3.2 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.7, maxZ: 3.7 },
  { name: 'Col_Wall_East', minX: 5.14, maxX: 5.3, minY: 0, maxY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.7, maxZ: 3.7 },
  { name: 'Col_Wall_South_L', minX: -5.3, maxX: -1.55, minY: 0, maxY: 3.2 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: 3.54, maxZ: 3.7 },
  { name: 'Col_Wall_South_R', minX: -0.65, maxX: 5.3, minY: 0, maxY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: 3.54, maxZ: 3.7 },
  { name: 'Col_Wall_North_Kitchen', minX: -5.3, maxX: -2.2, minY: 0, maxY: 3.2 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.7, maxZ: -3.54 },
  { name: 'Col_Wall_North_Mid', minX: 0.5, maxX: 2.2, minY: 0, maxY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.7, maxZ: -3.54 },
  { name: 'Col_Wall_North_East', minX: 4.0, maxX: 5.3, minY: 0, maxY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.7, maxZ: -3.54 },
  { name: 'Col_MainSlide_Glass', minX: -2.25, maxX: 0.55, minY: 0, maxY: 3.0 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.72, maxZ: -3.52 },
  { name: 'Col_BedSlide_Glass', minX: 2.15, maxX: 4.05, minY: 0, maxY: 2.84 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.72, maxZ: -3.52 },
  // Interior partitions (leaving bedroom door z in [-0.8, 0.1] and bath door z in [1.3, 2.2] open!)
  { name: 'Col_Part_Center_N', minX: 0.84, maxX: 0.96, minY: 0, maxY: 3.0 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.54, maxZ: -0.8 },
  { name: 'Col_Part_Center_M', minX: 0.84, maxX: 0.96, minY: 0, maxY: 3.0 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: 0.1, maxZ: 1.3 },
  { name: 'Col_Part_Center_S', minX: 0.84, maxX: 0.96, minY: 0, maxY: 3.0 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: 2.2, maxZ: 3.54 },
  { name: 'Col_Part_BathBed', minX: 0.96, maxX: 5.14, minY: 0, maxY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: 0.64, maxZ: 0.76 },
  // Raised ceiling & roof slabs
  { name: 'Ceiling_Main_OakSoffit', minX: -5.66, maxX: 1.06, minY: 2.82 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, maxY: 3.53 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -4.06, maxZ: 4.06 },
  { name: 'Roof_East_Ceiling', minX: 0.9, maxX: 5.54, minY: 2.85 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, maxY: 3.25 * HOUSE_CAMERA_SHELL_HEIGHT_SCALE, minZ: -3.92, maxZ: 3.92 },
];

/**
 * Fallback 3D camera obstruction AABBs for the 2-story Spring Courtyard Villa
 * (`spring_courtyard_villa.glb`), used from frame 1 before async GLB load
 * completes and in deterministic unit tests.
 */
export const DEFAULT_SPRING_VILLA_CAMERA_OBSTRUCTION_BOXES: readonly HouseCameraObstructionBox[] = [
  // Estate perimeter walls
  { name: 'Col_Perim_West', minX: -18.55, maxX: -17.45, minY: 0.0, maxY: 2.6, minZ: -30.4, maxZ: 28.4 },
  { name: 'Col_Perim_East', minX: 17.45, maxX: 18.55, minY: 0.0, maxY: 2.6, minZ: -30.4, maxZ: 28.4 },
  { name: 'Col_Perim_North', minX: -18.4, maxX: 18.4, minY: 0.0, maxY: 2.6, minZ: -30.55, maxZ: -29.45 },
  { name: 'Col_Perim_South', minX: -18.4, maxX: 18.4, minY: 0.0, maxY: 2.6, minZ: 27.45, maxZ: 28.55 },
  // Exterior villa walls (ground & 2nd floor)
  { name: 'Col_Wall_South_W', minX: -13.0, maxX: -1.45, minY: 0.2, maxY: 7.5, minZ: 9.6, maxZ: 10.05 },
  { name: 'Col_Wall_South_E', minX: 1.45, maxX: 13.0, minY: 0.2, maxY: 7.5, minZ: 9.6, maxZ: 10.05 },
  { name: 'Col_Wall_South_F2_Mid', minX: -1.45, maxX: 1.45, minY: 4.0, maxY: 7.5, minZ: 9.6, maxZ: 10.05 },
  { name: 'Col_Wall_East', minX: 12.6, maxX: 13.05, minY: 0.2, maxY: 7.5, minZ: 0.0, maxZ: 10.0 },
  { name: 'Col_Wall_West_Main', minX: -13.05, maxX: -12.6, minY: 0.2, maxY: 7.5, minZ: 0.0, maxZ: 10.0 },
  { name: 'Col_Wall_West_LWing', minX: -13.05, maxX: -12.6, minY: 0.2, maxY: 4.0, minZ: -10.0, maxZ: 0.0 },
  { name: 'Col_Wall_LWing_North', minX: -13.0, maxX: -4.0, minY: 0.2, maxY: 4.0, minZ: -10.05, maxZ: -9.6 },
  { name: 'Col_Wall_LWing_East_N', minX: -4.4, maxX: -3.95, minY: 0.2, maxY: 4.0, minZ: -10.0, maxZ: -6.45 },
  { name: 'Col_Wall_LWing_East_S', minX: -4.4, maxX: -3.95, minY: 0.2, maxY: 4.0, minZ: -3.55, maxZ: 0.0 },
  { name: 'Col_Wall_North_G_W1', minX: -12.7, maxX: -10.0, minY: 0.2, maxY: 4.0, minZ: -0.05, maxZ: 0.4 },
  { name: 'Col_Wall_North_G_W2', minX: -6.6, maxX: -1.45, minY: 0.2, maxY: 4.0, minZ: -0.05, maxZ: 0.4 },
  { name: 'Col_Wall_North_G_E', minX: 1.45, maxX: 13.0, minY: 0.2, maxY: 4.0, minZ: -0.05, maxZ: 0.4 },
  { name: 'Col_Wall_North_F2_1', minX: -13.0, maxX: -9.4, minY: 4.0, maxY: 7.5, minZ: -0.05, maxZ: 0.4 },
  { name: 'Col_Wall_North_F2_2', minX: -6.6, maxX: 6.8, minY: 4.0, maxY: 7.5, minZ: -0.05, maxZ: 0.4 },
  { name: 'Col_Wall_North_F2_3', minX: 9.6, maxX: 13.0, minY: 4.0, maxY: 7.5, minZ: -0.05, maxZ: 0.4 },
  // Interior partitions (1F & 2F)
  { name: 'Col_Int_G_E1', minX: 3.54, maxX: 3.86, minY: 0.2, maxY: 3.68, minZ: 6.0, maxZ: 9.64 },
  { name: 'Col_Int_G_E2', minX: 3.54, maxX: 3.86, minY: 0.2, maxY: 3.68, minZ: 0.36, maxZ: 3.6 },
  { name: 'Col_Int_G_W_NorthPier', minX: -3.86, maxX: -3.54, minY: 0.2, maxY: 3.68, minZ: 0.36, maxZ: 0.55 },
  { name: 'Col_Int_G_W_StairWall', minX: -3.86, maxX: -3.54, minY: 0.2, maxY: 3.68, minZ: 2.45, maxZ: 9.64 },
  { name: 'Col_Int_F2_E1', minX: 3.54, maxX: 3.86, minY: 4.0, maxY: 7.4, minZ: 2.35, maxZ: 9.64 },
  { name: 'Col_Int_F2_E2', minX: 3.54, maxX: 3.86, minY: 4.0, maxY: 7.4, minZ: 0.36, maxZ: 0.55 },
  { name: 'Col_Int_F2_W1', minX: -3.86, maxX: -3.54, minY: 4.0, maxY: 7.4, minZ: 2.35, maxZ: 9.64 },
  { name: 'Col_Int_F2_W2', minX: -3.86, maxX: -3.54, minY: 4.0, maxY: 7.4, minZ: 0.36, maxZ: 0.55 },
  // 2F floor slabs (acting as 1F ceilings) + main roof
  { name: 'Col_Floor_F2_West', minX: -12.8, maxX: -3.55, minY: 3.8, maxY: 4.0, minZ: -0.05, maxZ: 9.8 },
  { name: 'Col_Floor_F2_Gallery', minX: -3.6, maxX: 3.6, minY: 3.8, maxY: 4.0, minZ: -0.05, maxZ: 2.54 },
  { name: 'Col_Floor_F2_East', minX: 3.55, maxX: 12.8, minY: 3.8, maxY: 4.0, minZ: -0.05, maxZ: 9.8 },
  { name: 'Villa_Roof', minX: -13.72, maxX: 13.72, minY: 7.26, maxY: 11.54, minZ: -0.72, maxZ: 10.72 },
];

/** Returns true when `(x, z)` lies inside the covered apartment building footprint. */
export function isPointInsideHouseFootprint(
  x: number,
  z: number,
  pad = 0,
  modelId: HouseVisitModelId = 'glass_modern',
  floorY?: number,
): boolean {
  if (modelId === 'spring_courtyard_villa') {
    const inMainBlock =
      x >= -12.8 - pad && x <= 12.8 + pad && z >= -0.05 - pad && z <= 9.8 + pad;
    if (inMainBlock) return true;
    // The North L-Wing is covered on 1F (`floorY < 2.1`); its roof at `y = 4.0` is an open terrace.
    if ((floorY ?? 0.2) < 2.1) {
      return x >= -12.8 - pad && x <= -3.95 + pad && z >= -9.8 - pad && z <= 0.05 + pad;
    }
    return false;
  }
  return (
    x >= HOUSE_VISIT_INDOOR_BOUNDS.houseMinX - pad &&
    x <= HOUSE_VISIT_INDOOR_BOUNDS.houseMaxX + pad &&
    z >= HOUSE_VISIT_INDOOR_BOUNDS.houseMinZ - pad &&
    z <= HOUSE_VISIT_INDOOR_BOUNDS.houseMaxZ + pad
  );
}

/**
 * Room-local ground surface Y in `house_visit` so the character's feet sit
 * flush on every architectural slab:
 * - `glass_modern`: interior (`0.00`), front porch (`-0.05`), north deck
 *   (`-0.02`), stepping stones (`-0.13`), and courtyard lawn (`-0.18`).
 * - `spring_courtyard_villa`: estate ground (`0.02`), portico steps (`0.08` /
 *   `0.16`), pool deck (`0.10`), gazebo (`0.14`), 1F main + L-wing interior
 *   (`0.20`), 19-step foyer staircase (`0.20 -> 4.00`), and 2F suites +
 *   balcony + roof terrace (`4.00`).
 */
export function getHouseVisitFloorY(
  x: number,
  z: number,
  modelId: HouseVisitModelId = 'glass_modern',
  currentFloorY?: number,
): number {
  if (modelId === 'spring_courtyard_villa') {
    // Foyer staircase (`Col_Floor_Stair_01..19`, x in [-3.55..-1.82], z 8.62 -> 2.50, y 0.20 -> 4.00)
    if (x >= -3.65 && x <= -1.72 && z >= 2.38 && z <= 8.75) {
      const stairT = clampNum((8.62 - z) / (8.62 - 2.5), 0, 1);
      return Number((0.2 + stairT * 3.8).toFixed(4));
    }
    // 2nd floor suites, gallery, east balcony, and west roof terrace (when on 2F)
    if ((currentFloorY ?? 0.02) >= 2.1) {
      const onF2West = x >= -12.85 && x <= -3.52 && z >= -0.08 && z <= 9.85;
      const onF2East = x >= 3.52 && x <= 12.85 && z >= -0.08 && z <= 9.85;
      const onF2Gallery = x >= -3.62 && x <= 3.62 && z >= -0.08 && z <= 2.58;
      const onEastBalcony = x >= 4.5 && x <= 12.5 && z >= -2.8 && z <= 0.08;
      const onWestRoofTerrace = x >= -13.0 && x <= -4.0 && z >= -10.0 && z <= 0.08;
      if (onF2West || onF2East || onF2Gallery || onEastBalcony || onWestRoofTerrace) {
        return 4.0;
      }
    }
    // 1st floor interior (Main G0 + North L-Wing G0)
    if (
      (x >= -12.85 && x <= 12.85 && z >= -0.08 && z <= 9.85) ||
      (x >= -12.85 && x <= -3.92 && z >= -9.85 && z <= 0.08)
    ) {
      return 0.2;
    }
    // Front portico landing & lower step
    if (x >= -3.52 && x <= 3.52 && z >= 9.85 && z <= 12.62) {
      return 0.16;
    }
    if (x >= -2.62 && x <= 2.62 && z >= 12.62 && z <= 13.22) {
      return 0.08;
    }
    // Back garden gazebo slab
    if (x >= 6.48 && x <= 13.52 && z >= -25.52 && z <= -19.48) {
      return 0.14;
    }
    // North travertine pool deck surrounding the pool basin
    if (x >= -4.02 && x <= 13.82 && z >= -14.82 && z <= 0.02) {
      return 0.1;
    }
    // Estate cobblestone drive & spring courtyard lawn (`Col_Floor_Estate_Ground` top = 0.02)
    return 0.02;
  }

  if (isPointInsideHouseFootprint(x, z)) {
    return 0;
  }
  // Entry porch directly outside the south glass door
  if (x >= -2.18 && x <= -0.02 && z >= 3.7 && z <= 4.42) {
    return -0.05;
  }
  // North wooden deck behind the apartment
  if (x >= -5.32 && x <= 5.32 && z >= -6.06 && z <= -3.7) {
    return -0.02;
  }
  // Stepping-stone corridor from the wooden garden gate to the entry porch
  if (x >= -7.7 && x <= -1.3 && z >= 4.2 && z <= 7.4) {
    // Line from (-7.03, 6.97) to (-1.51, 4.46)
    const lx = -1.51 - -7.03;
    const lz = 4.46 - 6.97;
    const lenSq = lx * lx + lz * lz;
    const t = clampNum(((x - -7.03) * lx + (z - 6.97) * lz) / lenSq, 0, 1);
    const px = -7.03 + t * lx;
    const pz = 6.97 + t * lz;
    if (Math.hypot(x - px, z - pz) <= 0.62) {
      return -0.13;
    }
  }
  return -0.18;
}

export const CASINO_INDOOR_CAMERA_BOUNDS = {
  minX: -9.85,
  maxX: 9.85,
  minZ: -6.85,
  maxZ: 6.85,
  interiorMaxZ: 6.85,
} as const;

export const INDOOR_ORBIT_CAMERA_CONFIG = {
  cafe_interior: {
    fovDeg: 52,
    defaultYaw: 0.03,
    defaultPitch: 0.44,
    defaultDist: 3.95,
    baristaShiftYaw: -0.52,
    baristaShiftPitch: 0.45,
    baristaShiftDist: 3.90,
    minPitch: 0.14,
    maxPitch: 0.84,
    minDist: 2.0,
    maxDist: 5.0,
    lookHeightOffset: 0.98,
    minCamHeightOffset: 0.50,
    maxCamHeightOffset: 2.66,
    wallMargin: 0.34,
    wallLookShiftFactor: 0.35,
    maxWallLookShift: 0.56,
  },
  house_visit: {
    fovDeg: 56,
    defaultYaw: -1.16,
    defaultPitch: 0.46,
    defaultDist: 3.75,
    minPitch: 0.14,
    maxPitch: 0.82,
    minDist: 1.85,
    maxDist: 5.4,
    lookHeightOffset: 0.96,
    minCamHeightOffset: 0.44,
    maxCamHeightOffset: 3.50,
    indoorMaxCamHeightOffset: 3.22,
    wallMargin: 0.42,
    cameraCollisionPadding: 0.24,
    wallLookShiftFactor: 0.32,
    maxWallLookShift: 0.55,
  },
  casino_interior: {
    fovDeg: 54,
    defaultYaw: 0.06,
    defaultPitch: 0.48,
    defaultDist: 6.45,
    minPitch: 0.14,
    maxPitch: 0.92,
    minDist: 2.5,
    maxDist: 9.2,
    lookHeightOffset: 0.98,
    minCamHeightOffset: 0.58,
    maxCamHeightOffset: 4.68,
    wallMargin: 0.40,
    wallLookShiftFactor: 0.30,
    maxWallLookShift: 0.72,
  },
} as const;

export interface IndoorRoomOrbitCameraPoseInput {
  roomKind: IndoorOrbitRoomKind;
  originY: number;
  anchorX: number;
  anchorZ: number;
  yaw: number;
  pitch: number;
  dist: number;
  /** Optional live 3D wall/partition/roof AABBs (room-local) for `house_visit`. */
  obstructionBoxes?: readonly HouseCameraObstructionBox[];
  /** Active apartment model for `house_visit` bounds & multi-story camera containment. */
  houseModelId?: HouseVisitModelId;
  /** Optional current smooth floor elevation (room-local Y) for multi-story continuity. */
  anchorFloorY?: number;
}

export interface IndoorRoomOrbitCameraPose {
  fovDeg: number;
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  /** Ratio `[0..1]` of unobstructed ray length remaining after wall pull-in. */
  obstructionRatio?: number;
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Exact slab intersection of segment `P(t) = A + t * (B - A)` (`t ∈ [0, 1]`)
 * against an axis-aligned box padded by `pad`. Returns the entry `t` if the
 * segment enters the padded box, or `1` if unobstructed. If `A` already lies
 * strictly inside the box, skips that box so the camera never collapses to 0.
 */
function intersectSegmentPaddedAabb(
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
  box: HouseCameraObstructionBox,
  pad: number,
): number {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minY = box.minY - pad;
  const maxY = box.maxY + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;

  // If the ray origin itself is inside the padded box, ignore it to avoid
  // locking the camera to zero distance when brushing beside a wall.
  if (
    ax > minX &&
    ax < maxX &&
    ay > minY &&
    ay < maxY &&
    az > minZ &&
    az < maxZ
  ) {
    return 1;
  }

  let tmin = 0;
  let tmax = 1;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return 1;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (ay < minY || ay > maxY) return 1;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - ay) * inv;
    let t2 = (maxY - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return 1;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }

  return tmin >= 0 && tmin <= 1 ? tmin : 1;
}

/**
 * Resolves 3D wall/partition/courtyard/roof obstructions along the segment from
 * `look` to `desiredCam` in room-local coordinates so the `house_visit` camera
 * stays strictly inside the playable space and never clips through any wall.
 */
export function resolveHouseVisitCameraObstruction(
  anchorX: number,
  anchorZ: number,
  lookX: number,
  lookLocalY: number,
  lookZ: number,
  desiredCamX: number,
  desiredCamLocalY: number,
  desiredCamZ: number,
  obstructionBoxes: readonly HouseCameraObstructionBox[],
  padding = INDOOR_ORBIT_CAMERA_CONFIG.house_visit.cameraCollisionPadding,
  houseModelId: HouseVisitModelId = 'glass_modern',
  anchorFloorY?: number,
): {
  lookX: number;
  lookLocalY: number;
  lookZ: number;
  camX: number;
  camLocalY: number;
  camZ: number;
  obstructionRatio: number;
} {
  const bounds = getHouseVisitBounds(houseModelId);
  // 1. Ensure the look target itself never shifts behind a wall from the avatar.
  let safeLookX = lookX;
  let safeLookZ = lookZ;
  const shiftDx = lookX - anchorX;
  const shiftDz = lookZ - anchorZ;
  if (shiftDx * shiftDx + shiftDz * shiftDz > 1e-6) {
    let minShiftT = 1;
    for (let i = 0; i < obstructionBoxes.length; i++) {
      const t = intersectSegmentPaddedAabb(
        anchorX,
        lookLocalY,
        anchorZ,
        shiftDx,
        0,
        shiftDz,
        obstructionBoxes[i],
        padding * 0.75,
      );
      if (t < minShiftT) minShiftT = t;
    }
    if (minShiftT < 1) {
      const safeT = Math.max(0, minShiftT - 0.02);
      safeLookX = anchorX + shiftDx * safeT;
      safeLookZ = anchorZ + shiftDz * safeT;
    }
  }

  // 2. Raycast from `safeLook` to `desiredCam` against every solid wall/partition/roof box.
  const rayDx = desiredCamX - safeLookX;
  const rayDy = desiredCamLocalY - lookLocalY;
  const rayDz = desiredCamZ - safeLookZ;
  const rayLen = Math.hypot(rayDx, rayDy, rayDz);

  let hitT = 1;
  if (rayLen > 1e-5) {
    for (let i = 0; i < obstructionBoxes.length; i++) {
      const t = intersectSegmentPaddedAabb(
        safeLookX,
        lookLocalY,
        safeLookZ,
        rayDx,
        rayDy,
        rayDz,
        obstructionBoxes[i],
        padding,
      );
      if (t < hitT) hitT = t;
    }
  }

  // Keep a small minimum pullback distance so the camera doesn't clip inside the avatar head.
  const minDistFromLook = 0.55;
  const minT = rayLen > minDistFromLook ? minDistFromLook / rayLen : 1;
  const clampedT = hitT < 1 ? Math.max(minT, hitT) : 1;

  const wallMargin = INDOOR_ORBIT_CAMERA_CONFIG.house_visit.wallMargin;
  const camX = clampNum(
    safeLookX + rayDx * clampedT,
    bounds.minX + wallMargin,
    bounds.maxX - wallMargin,
  );
  const camZ = clampNum(
    safeLookZ + rayDz * clampedT,
    bounds.minZ + wallMargin,
    bounds.maxZ - wallMargin,
  );
  const refFloorY =
    anchorFloorY ?? getHouseVisitFloorY(anchorX, anchorZ, houseModelId);
  const camFloorY = getHouseVisitFloorY(camX, camZ, houseModelId, refFloorY);
  const isIndoors =
    isPointInsideHouseFootprint(anchorX, anchorZ, 0, houseModelId, refFloorY) ||
    isPointInsideHouseFootprint(camX, camZ, 0.25, houseModelId, refFloorY);
  const camMaxY =
    houseModelId === 'spring_courtyard_villa'
      ? isIndoors
        ? refFloorY >= 2.1
          ? Math.min(7.05, refFloorY + 3.05)
          : Math.min(3.55, refFloorY + 3.25)
        : refFloorY + 4.8
      : isIndoors
        ? INDOOR_ORBIT_CAMERA_CONFIG.house_visit.indoorMaxCamHeightOffset
        : INDOOR_ORBIT_CAMERA_CONFIG.house_visit.maxCamHeightOffset;
  const camLocalY = clampNum(
    lookLocalY + rayDy * clampedT,
    camFloorY + INDOOR_ORBIT_CAMERA_CONFIG.house_visit.minCamHeightOffset,
    camMaxY,
  );

  return {
    lookX: safeLookX,
    lookLocalY,
    lookZ: safeLookZ,
    camX,
    camLocalY,
    camZ,
    obstructionRatio: clampedT,
  };
}

function clampCafeCameraLineOfSightXZ(
  anchorX: number,
  anchorZ: number,
  rawCamX: number,
  rawCamZ: number,
  margin: number,
): { x: number; z: number } {
  const minX = CAFE_INTERIOR_BOUNDS.minX + margin;
  const maxX = CAFE_INTERIOR_BOUNDS.maxX - margin;
  const minZ = CAFE_INTERIOR_BOUNDS.minZ + margin;
  const hallMaxZ = CAFE_INTERIOR_BOUNDS.courtyardMinZ - margin;
  const wingMinX = CAFE_INTERIOR_BOUNDS.wingMinX + margin;
  const wingMaxZ = CAFE_INTERIOR_BOUNDS.maxZ - margin;

  // Smoothly unlock the East (+X) Wing Z-extension as the anchor crosses into x >= wingMinX,
  // and restrict X >= wingMinX when the anchor is deep inside the East Wing (z > hallMaxZ),
  // guaranteeing 100% unobstructed straight-line sight without crossing the outdoor courtyard notch.
  const wingBlendX = smoothstep01(wingMinX - 0.25, wingMinX + 0.25, anchorX);
  const wingBlendZ = smoothstep01(hallMaxZ - 0.25, hallMaxZ + 0.25, anchorZ);

  const effectiveMaxZ = hallMaxZ + (wingMaxZ - hallMaxZ) * wingBlendX;
  const effectiveMinX = minX + (wingMinX - minX) * wingBlendZ;

  let x = clampNum(rawCamX, effectiveMinX, maxX);
  let z = clampNum(rawCamZ, minZ, effectiveMaxZ);

  if (x < wingMinX && z > hallMaxZ) {
    const pushEast = wingMinX - x;
    const pushNorth = z - hallMaxZ;
    if (pushEast < pushNorth && wingBlendX >= 0.5) {
      x = wingMinX;
    } else {
      z = hallMaxZ;
    }
  }
  return { x, z };
}

/**
 * Computes the elevated 3/4 room-overview orbital camera pose for `cafe_interior`,
 * `casino_interior`, and `house_visit`. Preserves full 360-degree user yaw/pitch
 * rotation & wheel zoom while strictly containing the camera inside playable
 * bounds/walls/ceilings and smoothly sliding the look target inward when backing
 * against a wall.
 */
export function computeIndoorRoomOrbitCameraPose(
  input: IndoorRoomOrbitCameraPoseInput,
): IndoorRoomOrbitCameraPose {
  const cfg = INDOOR_ORBIT_CAMERA_CONFIG[input.roomKind];
  const safePitch = clampNum(input.pitch, cfg.minPitch, cfg.maxPitch);
  const safeDist = clampNum(input.dist, cfg.minDist, cfg.maxDist);

  const cosPitch = Math.cos(safePitch);
  const sinPitch = Math.sin(safePitch);
  const desiredHoriz = Math.max(0.001, cosPitch * safeDist);
  const desiredVert = sinPitch * safeDist;

  const rawCamX = input.anchorX + Math.sin(input.yaw) * desiredHoriz;
  const rawCamZ = input.anchorZ + Math.cos(input.yaw) * desiredHoriz;

  const houseModelId: HouseVisitModelId = input.houseModelId ?? 'glass_modern';
  const houseBounds = getHouseVisitBounds(houseModelId);

  const clampedCamXZ =
    input.roomKind === 'cafe_interior'
      ? clampCafeCameraLineOfSightXZ(
          input.anchorX,
          input.anchorZ,
          rawCamX,
          rawCamZ,
          cfg.wallMargin,
        )
      : input.roomKind === 'casino_interior'
        ? {
            x: clampNum(
              rawCamX,
              CASINO_INDOOR_CAMERA_BOUNDS.minX + cfg.wallMargin,
              CASINO_INDOOR_CAMERA_BOUNDS.maxX - cfg.wallMargin,
            ),
            z: clampNum(
              rawCamZ,
              CASINO_INDOOR_CAMERA_BOUNDS.minZ + cfg.wallMargin,
              CASINO_INDOOR_CAMERA_BOUNDS.maxZ - cfg.wallMargin,
            ),
          }
        : {
            x: clampNum(
              rawCamX,
              houseBounds.minX + cfg.wallMargin,
              houseBounds.maxX - cfg.wallMargin,
            ),
            z: clampNum(
              rawCamZ,
              houseBounds.minZ + cfg.wallMargin,
              houseBounds.maxZ - cfg.wallMargin,
            ),
          };

  const pushX = clampedCamXZ.x - rawCamX;
  const pushZ = clampedCamXZ.z - rawCamZ;

  let shiftX = pushX * cfg.wallLookShiftFactor;
  let shiftZ = pushZ * cfg.wallLookShiftFactor;
  const shiftMag = Math.hypot(shiftX, shiftZ);
  if (shiftMag > cfg.maxWallLookShift && shiftMag > 1e-6) {
    const scale = cfg.maxWallLookShift / shiftMag;
    shiftX *= scale;
    shiftZ *= scale;
  }

  const rawLookX = input.anchorX + shiftX;
  const rawLookZ = input.anchorZ + shiftZ;
  const clampedLookXZ =
    input.roomKind === 'cafe_interior'
      ? clampCafeInteriorPosition(rawLookX, rawLookZ, cfg.wallMargin)
      : input.roomKind === 'casino_interior'
        ? {
            x: clampNum(
              rawLookX,
              CASINO_INDOOR_CAMERA_BOUNDS.minX + cfg.wallMargin,
              CASINO_INDOOR_CAMERA_BOUNDS.maxX - cfg.wallMargin,
            ),
            z: clampNum(
              rawLookZ,
              CASINO_INDOOR_CAMERA_BOUNDS.minZ + cfg.wallMargin,
              CASINO_INDOOR_CAMERA_BOUNDS.interiorMaxZ - cfg.wallMargin,
            ),
          }
        : {
            x: clampNum(
              rawLookX,
              houseBounds.minX + cfg.wallMargin,
              houseBounds.maxX - cfg.wallMargin,
            ),
            z: clampNum(
              rawLookZ,
              houseBounds.minZ + cfg.wallMargin,
              houseBounds.maxZ - cfg.wallMargin,
            ),
          };

  const actualHoriz = Math.hypot(
    clampedCamXZ.x - clampedLookXZ.x,
    clampedCamXZ.z - clampedLookXZ.z,
  );
  const horizRatio = clampNum(actualHoriz / desiredHoriz, 0.4, 1.0);
  const adjustedVert = desiredVert * (0.80 + 0.20 * horizRatio);

  if (input.roomKind === 'house_visit') {
    const anchorFloorY =
      input.anchorFloorY ?? getHouseVisitFloorY(input.anchorX, input.anchorZ, houseModelId);
    const lookLocalY = anchorFloorY + cfg.lookHeightOffset;
    const isIndoors = isPointInsideHouseFootprint(
      input.anchorX,
      input.anchorZ,
      0,
      houseModelId,
      anchorFloorY,
    );
    const camMaxLocalY =
      houseModelId === 'spring_courtyard_villa'
        ? isIndoors
          ? anchorFloorY >= 2.1
            ? Math.min(7.05, anchorFloorY + 3.05)
            : Math.min(3.55, anchorFloorY + 3.25)
          : anchorFloorY + 4.8
        : isIndoors
          ? INDOOR_ORBIT_CAMERA_CONFIG.house_visit.indoorMaxCamHeightOffset
          : cfg.maxCamHeightOffset;
    const desiredCamLocalY = clampNum(
      lookLocalY + adjustedVert,
      anchorFloorY + cfg.minCamHeightOffset,
      camMaxLocalY,
    );
    const defaultBoxes =
      houseModelId === 'spring_courtyard_villa'
        ? DEFAULT_SPRING_VILLA_CAMERA_OBSTRUCTION_BOXES
        : DEFAULT_HOUSE_VISIT_CAMERA_OBSTRUCTION_BOXES;
    const boxes =
      input.obstructionBoxes && input.obstructionBoxes.length > 0
        ? input.obstructionBoxes
        : defaultBoxes;
    const resolved = resolveHouseVisitCameraObstruction(
      input.anchorX,
      input.anchorZ,
      clampedLookXZ.x,
      lookLocalY,
      clampedLookXZ.z,
      clampedCamXZ.x,
      desiredCamLocalY,
      clampedCamXZ.z,
      boxes,
      INDOOR_ORBIT_CAMERA_CONFIG.house_visit.cameraCollisionPadding,
      houseModelId,
      anchorFloorY,
    );
    return {
      fovDeg: cfg.fovDeg,
      camX: resolved.camX,
      camY: input.originY + resolved.camLocalY,
      camZ: resolved.camZ,
      lookX: resolved.lookX,
      lookY: input.originY + resolved.lookLocalY,
      lookZ: resolved.lookZ,
      obstructionRatio: resolved.obstructionRatio,
    };
  }

  const lookY = input.originY + cfg.lookHeightOffset;
  const camY = clampNum(
    lookY + adjustedVert,
    input.originY + cfg.minCamHeightOffset,
    input.originY + cfg.maxCamHeightOffset,
  );

  return {
    fovDeg: cfg.fovDeg,
    camX: clampedCamXZ.x,
    camY,
    camZ: clampedCamXZ.z,
    lookX: clampedLookXZ.x,
    lookY,
    lookZ: clampedLookXZ.z,
  };
}

// ============================================================================
// UNIFIED TARI DOORWAY TRANSITION & BARISTA SERVICE CHOREOGRAPHY
// ============================================================================

export const CAFE_TARI_EXTERIOR_DOOR_STOP = {
  x: -90.55,
  z: 22.15,
  yaw: -Math.PI / 2,
  arrivalRadiusM: 0.85,
} as const;

export const CAFE_TARI_INTERIOR_DOOR_ENTRY = {
  x: 0.0,
  z: 2.35,
  yaw: Math.PI / 2,
} as const;

export const CAFE_TARI_INTERIOR_DOOR_EXIT = {
  x: 0.0,
  z: 2.62,
  yaw: -Math.PI / 2,
  triggerRadiusM: 0.65,
} as const;

export const CAFE_TARI_COUNTER_SIDE_FLOOR = {
  x: 2.65,
  z: -0.95,
} as const;

export const CAFE_TARI_COUNTER_SIDE_BACK = {
  x: 2.65,
  z: -3.22,
} as const;

export function isTariCafeWorkShiftHour(worldClockHour: number): boolean {
  if (!Number.isFinite(worldClockHour)) return true;
  const normalized = ((worldClockHour % 24) + 24) % 24;
  return (normalized >= 6 && normalized < 13) || (normalized >= 16 && normalized < 19);
}

export function shouldTariBeInsideCafeNow(params: {
  worldClockHour: number;
  tariCafeShiftCompleted: boolean;
  isServingOrder?: boolean;
}): boolean {
  if (!params.tariCafeShiftCompleted || params.isServingOrder) {
    return true;
  }
  return isTariCafeWorkShiftHour(params.worldClockHour);
}

export function shouldOutdoorTariEnterCafe(params: {
  tariInsideCafe: boolean;
  npcX: number;
  npcZ: number;
  targetWpX: number;
  targetWpZ: number;
  pauseTimer: number;
  isInteractingWithPlayer: boolean;
}): boolean {
  if (params.tariInsideCafe || params.isInteractingWithPlayer) return false;
  const targetIsDoor =
    Math.hypot(
      params.targetWpX - CAFE_TARI_EXTERIOR_DOOR_STOP.x,
      params.targetWpZ - CAFE_TARI_EXTERIOR_DOOR_STOP.z,
    ) <= 0.65;
  const distToDoor = Math.hypot(
    params.npcX - CAFE_TARI_EXTERIOR_DOOR_STOP.x,
    params.npcZ - CAFE_TARI_EXTERIOR_DOOR_STOP.z,
  );
  if (targetIsDoor && distToDoor <= CAFE_TARI_EXTERIOR_DOOR_STOP.arrivalRadiusM) {
    return true;
  }
  return params.pauseTimer > 0 && distToDoor <= CAFE_TARI_EXTERIOR_DOOR_STOP.arrivalRadiusM;
}

export function shouldIndoorTariExitCafe(params: {
  tariInsideCafe: boolean;
  npcX: number;
  npcZ: number;
  targetWpX: number;
  targetWpZ: number;
  pauseTimer: number;
  isInteractingWithPlayer: boolean;
  isServingOrder: boolean;
  cafeWorkShiftActive: boolean;
  holdInsideForWorkOrOnboarding?: boolean;
}): boolean {
  if (
    !params.tariInsideCafe ||
    params.cafeWorkShiftActive ||
    params.holdInsideForWorkOrOnboarding ||
    params.isInteractingWithPlayer ||
    params.isServingOrder
  ) {
    return false;
  }
  const targetIsDoor =
    Math.hypot(
      params.targetWpX - CAFE_TARI_INTERIOR_DOOR_EXIT.x,
      params.targetWpZ - CAFE_TARI_INTERIOR_DOOR_EXIT.z,
    ) <= 0.6;
  const distToDoor = Math.hypot(
    params.npcX - CAFE_TARI_INTERIOR_DOOR_EXIT.x,
    params.npcZ - CAFE_TARI_INTERIOR_DOOR_EXIT.z,
  );
  if (targetIsDoor && distToDoor <= CAFE_TARI_INTERIOR_DOOR_EXIT.triggerRadiusM) {
    return true;
  }
  return params.pauseTimer > 0 && distToDoor <= CAFE_TARI_INTERIOR_DOOR_EXIT.triggerRadiusM;
}

export type TariCafeServePhase =
  | 'idle'
  | 'walk_side_floor'
  | 'walk_side_back'
  | 'walk_to_prep'
  | 'preparing'
  | 'walk_to_counter'
  | 'serving';

export interface TariCafeServeState {
  phase: TariCafeServePhase;
  itemId: CafeMenuItemId | null;
  itemName: string;
  category: 'drink' | 'pastry';
  phaseTimerSec: number;
}

export function createInitialTariCafeServeState(): TariCafeServeState {
  return {
    phase: 'idle',
    itemId: null,
    itemName: '',
    category: 'drink',
    phaseTimerSec: 0,
  };
}

function isTariBehindCafeCounter(x: number, z: number): boolean {
  return x >= -2.0 && x <= 2.25 && z <= -2.55 && z >= -4.22;
}

export function startTariCafeServeOrder(params: {
  npcX: number;
  npcZ: number;
  itemId: CafeMenuItemId;
  itemName: string;
  category: 'drink' | 'pastry';
}): TariCafeServeState {
  let initialPhase: TariCafeServePhase;
  if (isTariBehindCafeCounter(params.npcX, params.npcZ)) {
    initialPhase = 'walk_to_prep';
  } else if (params.npcX >= 2.15 && params.npcZ <= -2.6) {
    initialPhase = 'walk_side_back';
  } else {
    initialPhase = 'walk_side_floor';
  }
  return {
    phase: initialPhase,
    itemId: params.itemId,
    itemName: params.itemName,
    category: params.category,
    phaseTimerSec: 0,
  };
}

export interface TariCafeServeStepResult {
  nextState: TariCafeServeState;
  x: number;
  z: number;
  yaw: number;
  isMoving: boolean;
  speedMps: number;
  holdingCafeItemId: CafeMenuItemId | null;
  statusLabel: string;
  completedThisFrame: boolean;
}

function stepTariTowardTarget(
  x: number,
  z: number,
  yaw: number,
  targetX: number,
  targetZ: number,
  speedMps: number,
  dt: number,
): { x: number; z: number; yaw: number; arrived: boolean } {
  const dx = targetX - x;
  const dz = targetZ - z;
  const dist = Math.hypot(dx, dz);
  const stepDist = speedMps * dt;
  if (dist <= Math.max(0.14, stepDist)) {
    return { x: targetX, z: targetZ, yaw, arrived: true };
  }
  const nx = dx / dist;
  const nz = dz / dist;
  const desiredYaw = Math.atan2(-nz, nx);
  let dYaw = desiredYaw - yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const nextYaw = yaw + dYaw * Math.min(1, dt * 10.0);
  return {
    x: x + nx * stepDist,
    z: z + nz * stepDist,
    yaw: nextYaw,
    arrived: false,
  };
}

export function stepTariCafeServeOrder(params: {
  state: TariCafeServeState;
  x: number;
  z: number;
  yaw: number;
  dt: number;
}): TariCafeServeStepResult {
  const { state, dt } = params;
  if (state.phase === 'idle' || !state.itemId) {
    return {
      nextState: state,
      x: params.x,
      z: params.z,
      yaw: params.yaw,
      isMoving: false,
      speedMps: 0,
      holdingCafeItemId: null,
      statusLabel: 'GLASSHOUSE CAFE STAFF',
      completedThisFrame: false,
    };
  }

  const walkSpeed = 1.65;
  const appliance =
    state.category === 'pastry'
      ? CAFE_APPLIANCE_TARGETS.pastryDisplayCase
      : CAFE_APPLIANCE_TARGETS.drinkEspressoMachine;
  const prepX = appliance.standX;
  const prepZ = -3.15;
  const counterX = CAFE_INTERIOR_BOUNDS.baristaCounterStandX;
  const counterZ = -3.22;
  const cleanItemName = state.itemName.trim().toUpperCase() || state.itemId.toUpperCase();

  if (state.phase === 'walk_side_floor') {
    const move = stepTariTowardTarget(
      params.x,
      params.z,
      params.yaw,
      CAFE_TARI_COUNTER_SIDE_FLOOR.x,
      CAFE_TARI_COUNTER_SIDE_FLOOR.z,
      walkSpeed,
      dt,
    );
    return {
      nextState: move.arrived ? { ...state, phase: 'walk_side_back', phaseTimerSec: 0 } : state,
      x: move.x,
      z: move.z,
      yaw: move.yaw,
      isMoving: !move.arrived,
      speedMps: move.arrived ? 0 : walkSpeed,
      holdingCafeItemId: null,
      statusLabel: `TAKING YOUR ${cleanItemName} ORDER`,
      completedThisFrame: false,
    };
  }

  if (state.phase === 'walk_side_back') {
    const move = stepTariTowardTarget(
      params.x,
      params.z,
      params.yaw,
      CAFE_TARI_COUNTER_SIDE_BACK.x,
      CAFE_TARI_COUNTER_SIDE_BACK.z,
      walkSpeed,
      dt,
    );
    return {
      nextState: move.arrived ? { ...state, phase: 'walk_to_prep', phaseTimerSec: 0 } : state,
      x: move.x,
      z: move.z,
      yaw: move.yaw,
      isMoving: !move.arrived,
      speedMps: move.arrived ? 0 : walkSpeed,
      holdingCafeItemId: null,
      statusLabel: `HEADING BEHIND COUNTER`,
      completedThisFrame: false,
    };
  }

  if (state.phase === 'walk_to_prep') {
    const move = stepTariTowardTarget(params.x, params.z, params.yaw, prepX, prepZ, walkSpeed, dt);
    return {
      nextState: move.arrived
        ? { ...state, phase: 'preparing', phaseTimerSec: 1.1 }
        : state,
      x: move.x,
      z: move.z,
      yaw: move.arrived ? -Math.PI / 2 : move.yaw,
      isMoving: !move.arrived,
      speedMps: move.arrived ? 0 : walkSpeed,
      holdingCafeItemId: null,
      statusLabel:
        state.category === 'pastry'
          ? `PACKING ${cleanItemName}`
          : `BREWING ${cleanItemName}`,
      completedThisFrame: false,
    };
  }

  if (state.phase === 'preparing') {
    const nextTimer = Math.max(0, state.phaseTimerSec - dt);
    const donePrep = nextTimer <= 0;
    return {
      nextState: donePrep
        ? { ...state, phase: 'walk_to_counter', phaseTimerSec: 0 }
        : { ...state, phaseTimerSec: nextTimer },
      x: prepX,
      z: prepZ,
      yaw: -Math.PI / 2,
      isMoving: false,
      speedMps: 0,
      holdingCafeItemId: donePrep ? state.itemId : null,
      statusLabel:
        state.category === 'pastry'
          ? `PREPARING ${cleanItemName}`
          : `BREWING ${cleanItemName}`,
      completedThisFrame: false,
    };
  }

  if (state.phase === 'walk_to_counter') {
    const move = stepTariTowardTarget(
      params.x,
      params.z,
      params.yaw,
      counterX,
      counterZ,
      walkSpeed * 0.9,
      dt,
    );
    return {
      nextState: move.arrived
        ? { ...state, phase: 'serving', phaseTimerSec: 2.4 }
        : state,
      x: move.x,
      z: move.z,
      yaw: move.arrived ? -Math.PI / 2 : move.yaw,
      isMoving: !move.arrived,
      speedMps: move.arrived ? 0 : walkSpeed * 0.9,
      holdingCafeItemId: state.itemId,
      statusLabel: `BRINGING YOUR ${cleanItemName}`,
      completedThisFrame: false,
    };
  }

  // phase === 'serving'
  const nextTimer = Math.max(0, state.phaseTimerSec - dt);
  const completed = nextTimer <= 0;
  return {
    nextState: completed ? createInitialTariCafeServeState() : { ...state, phaseTimerSec: nextTimer },
    x: counterX,
    z: counterZ,
    yaw: -Math.PI / 2,
    isMoving: false,
    speedMps: 0,
    holdingCafeItemId: state.itemId,
    statusLabel: `SERVING ${cleanItemName}`,
    completedThisFrame: completed,
  };
}

export interface HouseStaticFurniturePlacement {
  type: string;
  x: number;
  z: number;
  y: number;
  ry: number;
}

/**
 * Validated non-overlapping interior furniture layout for Glass Modern House
 * (`glass_modern_house.glb`):
 * - Keeps the native GLB Bathroom (SE `x [0.96..5.14], z [0.76..3.54]`) and
 *   native GLB Kitchen (`x [-5.14..-2.32], z [-3.54..-1.32]`) 100% clear.
 * - Places Dining (`dining` + 4 `chair` + `snake`), Living (`sofa`, `coffee`,
 *   `rug`, `side`, `lamp`, `pouf`), Study Nook (`desk`, `taskchair`, `bookcase`
 *   along `Part_Center_N`), SE Reading (`armchair`), and Bedroom (`bed`,
 *   flanking `nightstand`s, `bench`, `rug`, `plant2`) inside their dedicated rooms.
 */
export const GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS: ReadonlyArray<HouseStaticFurniturePlacement> = [
  // Dining Zone (SW open bay, clear of Kit_Cab_West, Sofa Chaise, Pouf, Col_Wall_South_L, and MainDoor; chairs pulled back for knee clearance)
  { type: 'dining', x: -3.15, z: 2.465, y: 0, ry: 0 },
  { type: 'chair', x: -3.6, z: 1.64, y: 0, ry: 0 },
  { type: 'chair', x: -2.7, z: 1.64, y: 0, ry: 0 },
  { type: 'chair', x: -3.6, z: 3.29, y: 0, ry: Math.PI },
  { type: 'chair', x: -2.7, z: 3.29, y: 0, ry: Math.PI },
  { type: 'snake', x: -4.88, z: 3.25, y: 0, ry: 0 },
  // Bedroom Zone (NE room `x [0.96..5.14], z [-3.54..0.64]`, uses GLB Wardrobe)
  { type: 'bed', x: 3.35, z: -2.38, y: 0, ry: 0 },
  { type: 'nightstand', x: 1.78, z: -3.26, y: 0, ry: 0 },
  { type: 'nightstand', x: 4.84, z: -3.26, y: 0, ry: 0 },
  { type: 'bench', x: 3.35, z: -0.84, y: 0, ry: 0 },
  { type: 'rug', x: 3.35, z: -1.62, y: 0, ry: 0 },
  { type: 'plant2', x: 4.8, z: 0.3, y: 0, ry: 0 },
  // Study Nook (along Part_Center_N `x = 0.84`, North of Bedroom Door `z = -0.80`)
  { type: 'desk', x: 0.44, z: -1.78, y: 0, ry: -Math.PI / 2 },
  { type: 'taskchair', x: -0.34, z: -1.78, y: 0, ry: Math.PI / 2 },
  { type: 'bookcase', x: 0.64, z: -3.02, y: 0, ry: -Math.PI / 2 },
  // SE Foyer Reading Corner (clear of MainDoor & Bathroom Door)
  { type: 'armchair', x: 0.2, z: 2.92, y: 0, ry: (-3 * Math.PI) / 4 },
  // Living Room Set (facing TV Unit at `(-4.79, 0.22)` on West Wall)
  { type: 'sofa', x: -2.22, z: 0.04, y: 0, ry: -Math.PI / 2 },
  { type: 'coffee', x: -3.42, z: -0.16, y: 0, ry: 0 },
  { type: 'rug', x: -3.2, z: 0.28, y: 0, ry: Math.PI / 2 },
  { type: 'lamp', x: -1.45, z: -1.05, y: 0, ry: -Math.PI / 3 },
  { type: 'side', x: -1.98, z: -1.72, y: 0, ry: 0 },
  { type: 'pouf', x: -4.08, z: -0.92, y: 0, ry: 0 },
];

export const GLASS_MODERN_BACK_SHELF_PLACEMENT = {
  x: 0.84,
  y: 1.58,
  z: 2.88,
  ry: -Math.PI / 2,
} as const;

export const GLASS_MODERN_TV_UNIT_PLACEMENT = {
  x: -4.79,
  y: 0,
  z: 0.22,
  ry: Math.PI / 2,
} as const;

/**
 * Validated 1F + 2F interior furniture placements for Spring Courtyard Villa
 * (`spring_courtyard_villa.glb`). Shared between mesh builder and seat resolution.
 */
export const SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS: ReadonlyArray<HouseStaticFurniturePlacement> = [
  // 1F East Grand Living Salon (Y = 0.20)
  { type: 'rug', x: 8.6, z: 5.0, y: 0.2, ry: Math.PI / 2 },
  { type: 'sofa', x: 7.5, z: 5.0, y: 0.2, ry: Math.PI / 2 },
  { type: 'coffee', x: 9.15, z: 5.25, y: 0.2, ry: 0 },
  { type: 'armchair', x: 9.75, z: 2.75, y: 0.2, ry: -Math.PI / 6 },
  { type: 'armchair', x: 9.75, z: 7.35, y: 0.2, ry: (-5 * Math.PI) / 6 },
  { type: 'side', x: 7.5, z: 2.95, y: 0.2, ry: 0 },
  { type: 'lamp', x: 7.45, z: 7.05, y: 0.2, ry: Math.PI / 4 },
  { type: 'pouf', x: 10.65, z: 6.45, y: 0.2, ry: 0 },
  { type: 'bookcase', x: 6.2, z: 9.28, y: 0.2, ry: Math.PI },
  { type: 'plant2', x: 11.75, z: 1.35, y: 0.2, ry: 0 },
  { type: 'snake', x: 11.75, z: 8.75, y: 0.2, ry: 0 },
  // 1F North-West L-Wing Garden Dining & Sunroom (Y = 0.20; chairs pulled back for knee clearance)
  { type: 'rug', x: -8.4, z: -5.2, y: 0.2, ry: 0 },
  { type: 'dining', x: -8.4, z: -5.2, y: 0.2, ry: 0 },
  { type: 'chair', x: -8.85, z: -6.08, y: 0.2, ry: 0 },
  { type: 'chair', x: -7.95, z: -6.08, y: 0.2, ry: 0 },
  { type: 'chair', x: -8.85, z: -4.32, y: 0.2, ry: Math.PI },
  { type: 'chair', x: -7.95, z: -4.32, y: 0.2, ry: Math.PI },
  { type: 'bookcase', x: -12.28, z: -5.2, y: 0.2, ry: Math.PI / 2 },
  { type: 'armchair', x: -11.0, z: -8.25, y: 0.2, ry: Math.PI / 4 },
  { type: 'side', x: -10.05, z: -8.75, y: 0.2, ry: 0 },
  { type: 'lamp', x: -11.8, z: -8.85, y: 0.2, ry: Math.PI / 4 },
  { type: 'plant2', x: -5.2, z: -8.75, y: 0.2, ry: 0 },
  { type: 'snake', x: -11.8, z: -1.15, y: 0.2, ry: 0 },
  // 1F West Kitchen Corner Accent (Y = 0.20)
  { type: 'bench', x: -5.7, z: 8.95, y: 0.2, ry: Math.PI },
  { type: 'snake', x: -4.45, z: 9.0, y: 0.2, ry: 0 },
  // 2F West Master Bedroom Suite (Y = 4.00)
  { type: 'rug', x: -8.2, z: 7.35, y: 4.0, ry: 0 },
  { type: 'bed', x: -8.2, z: 8.15, y: 4.0, ry: Math.PI },
  { type: 'nightstand', x: -9.85, z: 9.1, y: 4.0, ry: Math.PI },
  { type: 'nightstand', x: -6.55, z: 9.1, y: 4.0, ry: Math.PI },
  { type: 'bench', x: -8.2, z: 6.55, y: 4.0, ry: Math.PI },
  { type: 'wardrobe', x: -12.15, z: 5.0, y: 4.0, ry: Math.PI / 2 },
  { type: 'armchair', x: -5.1, z: 7.75, y: 4.0, ry: (-3 * Math.PI) / 4 },
  { type: 'lamp', x: -4.45, z: 8.75, y: 4.0, ry: 0 },
  { type: 'plant2', x: -11.8, z: 1.35, y: 4.0, ry: 0 },
  // 2F East Study & Private Lounge (Y = 4.00)
  { type: 'rug', x: 8.2, z: 6.5, y: 4.0, ry: 0 },
  { type: 'desk', x: 8.2, z: 6.8, y: 4.0, ry: 0 },
  { type: 'taskchair', x: 8.2, z: 7.58, y: 4.0, ry: Math.PI },
  { type: 'bookcase', x: 12.25, z: 5.2, y: 4.0, ry: -Math.PI / 2 },
  { type: 'armchair', x: 5.35, z: 7.9, y: 4.0, ry: Math.PI / 4 },
  { type: 'side', x: 4.5, z: 8.55, y: 4.0, ry: 0 },
  { type: 'lamp', x: 11.8, z: 8.75, y: 4.0, ry: 0 },
  { type: 'snake', x: 11.8, z: 1.35, y: 4.0, ry: 0 },
];

export type HouseInteriorSeatKind =
  | 'sofa'
  | 'armchair'
  | 'chair'
  | 'taskchair'
  | 'bench';

export interface HouseInteriorSeatSpot {
  id: string;
  furnitureType: HouseInteriorSeatKind;
  x: number;
  z: number;
  floorY: number;
  yaw: number;
  seatLiftY: number;
  indicatorHeightY: number;
  standUpDist: number;
}

interface HouseSeatLocalSpec {
  suffix: string;
  kind: HouseInteriorSeatKind;
  lx: number;
  lz: number;
  extraRy?: number;
  seatLiftY: number;
  indicatorHeightY: number;
  standUpDist: number;
}

const HOUSE_SEAT_LOCAL_SPECS: Record<string, ReadonlyArray<HouseSeatLocalSpec>> = {
  sofa: [
    { suffix: 'left', kind: 'sofa', lx: -0.76, lz: 0.16, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.85 },
    { suffix: 'mid', kind: 'sofa', lx: 0.01, lz: 0.16, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.85 },
    { suffix: 'chaise', kind: 'sofa', lx: 0.875, lz: 0.50, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.88 },
  ],
  tactical_sofa_lounge: [
    { suffix: 'left', kind: 'sofa', lx: -0.76, lz: 0.16, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.85 },
    { suffix: 'mid', kind: 'sofa', lx: 0.01, lz: 0.16, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.85 },
    { suffix: 'chaise', kind: 'sofa', lx: 0.875, lz: 0.50, seatLiftY: 0.01, indicatorHeightY: 0.92, standUpDist: 0.88 },
  ],
  armchair: [
    { suffix: 'seat', kind: 'armchair', lx: 0, lz: 0.10, seatLiftY: 0.01, indicatorHeightY: 0.88, standUpDist: 0.8 },
  ],
  chair: [
    { suffix: 'seat', kind: 'chair', lx: 0, lz: 0.04, seatLiftY: 0.115, indicatorHeightY: 0.92, standUpDist: 0.68 },
  ],
  bench: [
    { suffix: 'left', kind: 'bench', lx: -0.38, lz: 0.02, seatLiftY: 0.055, indicatorHeightY: 0.78, standUpDist: 0.68 },
    { suffix: 'right', kind: 'bench', lx: 0.38, lz: 0.02, seatLiftY: 0.055, indicatorHeightY: 0.78, standUpDist: 0.68 },
  ],
  taskchair: [
    { suffix: 'seat', kind: 'taskchair', lx: 0, lz: 0.06, seatLiftY: 0.145, indicatorHeightY: 0.95, standUpDist: 0.72 },
  ],
  arcade_blitz_cab: [
    { suffix: 'chair', kind: 'taskchair', lx: 0, lz: 0.64, extraRy: Math.PI, seatLiftY: 0.145, indicatorHeightY: 0.95, standUpDist: 0.72 },
  ],
};

export function isHouseFurnitureCatalogIdSeatable(catalogId: string): boolean {
  return Boolean(HOUSE_SEAT_LOCAL_SPECS[catalogId]);
}

export function buildHouseSeatSpotsForFurnitureItem(params: {
  idPrefix: string;
  catalogId: string;
  x: number;
  z: number;
  y?: number;
  ry: number;
}): HouseInteriorSeatSpot[] {
  const specs = HOUSE_SEAT_LOCAL_SPECS[params.catalogId];
  if (!specs) return [];
  const cos = Math.cos(params.ry);
  const sin = Math.sin(params.ry);
  const floorY = params.y ?? 0;
  return specs.map((sp) => {
    const worldX = params.x + sp.lx * cos + sp.lz * sin;
    const worldZ = params.z - sp.lx * sin + sp.lz * cos;
    const worldRy = params.ry + (sp.extraRy ?? 0);
    return {
      id: `${params.idPrefix}_${sp.suffix}`,
      furnitureType: sp.kind,
      x: Number(worldX.toFixed(4)),
      z: Number(worldZ.toFixed(4)),
      floorY,
      // Character forward is (cos yaw, -sin yaw); furniture opens toward local +Z (yaw = ry - PI/2)
      yaw: worldRy - Math.PI / 2,
      seatLiftY: sp.seatLiftY,
      indicatorHeightY: sp.indicatorHeightY,
      standUpDist: sp.standUpDist,
    };
  });
}

export function resolveHouseVisitSeatSpots(params: {
  modelId: HouseVisitModelId;
  isSampleHouse: boolean;
  placedItems?: ReadonlyArray<{
    instanceId: string;
    catalogId: string;
    sx?: number;
    sz?: number;
    sry?: number;
    x: number;
    z: number;
    ry: number;
  }>;
}): HouseInteriorSeatSpot[] {
  const spots: HouseInteriorSeatSpot[] = [];
  if (params.isSampleHouse) {
    const statics =
      params.modelId === 'spring_courtyard_villa'
        ? SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS
        : GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS;
    statics.forEach((item, idx) => {
      if (!HOUSE_SEAT_LOCAL_SPECS[item.type]) return;
      spots.push(
        ...buildHouseSeatSpotsForFurnitureItem({
          idPrefix: `static_${params.modelId}_${idx}_${item.type}`,
          catalogId: item.type,
          x: item.x,
          z: item.z,
          y: item.y,
          ry: item.ry,
        }),
      );
    });
  }
  const baseFloorY = params.modelId === 'spring_courtyard_villa' ? 0.2 : 0;
  for (const item of params.placedItems ?? []) {
    if (!HOUSE_SEAT_LOCAL_SPECS[item.catalogId]) continue;
    spots.push(
      ...buildHouseSeatSpotsForFurnitureItem({
        idPrefix: `placed_${item.instanceId}`,
        catalogId: item.catalogId,
        x: item.sx ?? item.x,
        z: item.sz ?? item.z,
        y: baseFloorY,
        ry: item.sry ?? item.ry,
      }),
    );
  }
  return spots;
}

export interface HouseBedSleepSpot {
  id: string;
  x: number;
  z: number;
  floorY: number;
  yaw: number;
  sleepLiftY: number;
  indicatorX: number;
  indicatorZ: number;
  indicatorHeightY: number;
  wakeX: number;
  wakeZ: number;
}

/**
 * Generates left & right pillow sleep spots in apartment local coordinates for
 * any bed placement (Glass Modern 1F, Spring Courtyard Villa 2F, or placed `bed`).
 * Bed headboard sits along local `-Z` and foot along local `+Z`, so a laying avatar
 * facing `yaw = ry - Math.PI / 2` rests head toward the pillows and feet toward the footboard.
 */
export function buildHouseBedSleepSpotsForBedItem(params: {
  idPrefix: string;
  x: number;
  z: number;
  y?: number;
  ry: number;
}): HouseBedSleepSpot[] {
  const cos = Math.cos(params.ry);
  const sin = Math.sin(params.ry);
  const floorY = params.y ?? 0;
  const yaw = params.ry - Math.PI / 2;
  const sides: ReadonlyArray<{ suffix: 'left' | 'right'; lx: number }> = [
    { suffix: 'left', lx: -0.52 },
    { suffix: 'right', lx: 0.52 },
  ];
  const lz = 0.16;
  const indicatorLz = 0.14;
  const wakeLz = 2.18;
  return sides.map(({ suffix, lx }) => {
    const wx = params.x + lx * cos + lz * sin;
    const wz = params.z - lx * sin + lz * cos;
    const ix = params.x + lx * cos + indicatorLz * sin;
    const iz = params.z - lx * sin + indicatorLz * cos;
    const wakeX = params.x + lx * cos + wakeLz * sin;
    const wakeZ = params.z - lx * sin + wakeLz * cos;
    return {
      id: `${params.idPrefix}_${suffix}`,
      x: Number(wx.toFixed(4)),
      z: Number(wz.toFixed(4)),
      floorY,
      yaw,
      sleepLiftY: 1.0,
      indicatorX: Number(ix.toFixed(4)),
      indicatorZ: Number(iz.toFixed(4)),
      indicatorHeightY: 1.06,
      wakeX: Number(wakeX.toFixed(4)),
      wakeZ: Number(wakeZ.toFixed(4)),
    };
  });
}

export function resolveHouseVisitBedSleepSpots(params: {
  modelId: HouseVisitModelId;
  isSampleHouse: boolean;
  placedItems?: ReadonlyArray<{
    instanceId: string;
    catalogId: string;
    sx?: number;
    sz?: number;
    sry?: number;
    x: number;
    z: number;
    ry: number;
  }>;
}): HouseBedSleepSpot[] {
  const spots: HouseBedSleepSpot[] = [];
  if (params.isSampleHouse) {
    const statics =
      params.modelId === 'spring_courtyard_villa'
        ? SPRING_VILLA_STATIC_FURNITURE_PLACEMENTS
        : GLASS_MODERN_STATIC_FURNITURE_PLACEMENTS;
    statics.forEach((item, idx) => {
      if (item.type !== 'bed') return;
      const idPrefix =
        params.modelId === 'glass_modern' && idx === 6
          ? 'bed'
          : `static_${params.modelId}_${idx}_bed`;
      spots.push(
        ...buildHouseBedSleepSpotsForBedItem({
          idPrefix,
          x: item.x,
          z: item.z,
          y: item.y,
          ry: item.ry,
        }),
      );
    });
  }
  const baseFloorY = params.modelId === 'spring_courtyard_villa' ? 0.2 : 0;
  for (const item of params.placedItems ?? []) {
    if (item.catalogId !== 'bed') continue;
    spots.push(
      ...buildHouseBedSleepSpotsForBedItem({
        idPrefix: `placed_${item.instanceId}_bed`,
        x: item.sx ?? item.x,
        z: item.sz ?? item.z,
        y: baseFloorY,
        ry: item.sry ?? item.ry,
      }),
    );
  }
  return spots;
}

export interface HouseSeatColliderBox {
  x: number;
  z: number;
  hw: number;
  hd: number;
  ry: number;
}

function isPointClearOfHouseObb(
  px: number,
  pz: number,
  box: HouseSeatColliderBox,
  radius: number,
): boolean {
  const dx = px - box.x;
  const dz = pz - box.z;
  const cos = Math.cos(box.ry);
  const sin = Math.sin(box.ry);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) > box.hw + radius || Math.abs(lz) > box.hd + radius;
}

/**
 * Computes a collision-free stand-up destination next to a seated house spot
 * (avoiding dining tables, desks, coffee tables, sofas, and walls).
 */
export function computeHouseSeatStandUpPosition(
  spot: HouseInteriorSeatSpot,
  moveDirX = 0,
  moveDirZ = 0,
  modelId: HouseVisitModelId = 'glass_modern',
  colliders: ReadonlyArray<HouseSeatColliderBox> = [],
): { x: number; z: number } {
  const fwdX = Math.cos(spot.yaw);
  const fwdZ = -Math.sin(spot.yaw);
  const rightX = -fwdZ;
  const rightZ = fwdX;

  const candidateDirs: Array<[number, number]> = [];
  const inputLen = Math.hypot(moveDirX, moveDirZ);
  if (inputLen > 0.01) {
    candidateDirs.push([moveDirX / inputLen, moveDirZ / inputLen]);
  }
  if (spot.furnitureType === 'chair' || spot.furnitureType === 'taskchair') {
    // Desk/dining table sits ahead (+fwd); back and sides open cleanly into aisles
    candidateDirs.push(
      [-fwdX, -fwdZ],
      [rightX, rightZ],
      [-rightX, -rightZ],
      [(-fwdX + rightX) * 0.7071, (-fwdZ + rightZ) * 0.7071],
      [(-fwdX - rightX) * 0.7071, (-fwdZ - rightZ) * 0.7071],
      [fwdX, fwdZ],
    );
  } else {
    candidateDirs.push(
      [fwdX, fwdZ],
      [(fwdX + rightX) * 0.7071, (fwdZ + rightZ) * 0.7071],
      [(fwdX - rightX) * 0.7071, (fwdZ - rightZ) * 0.7071],
      [rightX, rightZ],
      [-rightX, -rightZ],
      [-fwdX, -fwdZ],
    );
  }

  const bounds = getHouseVisitBounds(modelId);
  const startedIndoors = isPointInsideHouseFootprint(spot.x, spot.z, 0, modelId, spot.floorY);
  const playerClearRadius = 0.28;
  const stepDists = [spot.standUpDist, spot.standUpDist + 0.25];

  for (const dist of stepDists) {
    for (const [dx, dz] of candidateDirs) {
      const cx = clampNum(spot.x + dx * dist, bounds.minX + 0.3, bounds.maxX - 0.3);
      const cz = clampNum(spot.z + dz * dist, bounds.minZ + 0.3, bounds.maxZ - 0.3);
      if (startedIndoors && !isPointInsideHouseFootprint(cx, cz, -0.2, modelId, spot.floorY)) {
        continue;
      }
      let blocked = false;
      for (let i = 0; i < colliders.length; i++) {
        if (!isPointClearOfHouseObb(cx, cz, colliders[i], playerClearRadius)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return { x: Number(cx.toFixed(4)), z: Number(cz.toFixed(4)) };
      }
    }
  }

  for (const [dx, dz] of candidateDirs) {
    const cx = clampNum(spot.x + dx * spot.standUpDist, bounds.minX + 0.3, bounds.maxX - 0.3);
    const cz = clampNum(spot.z + dz * spot.standUpDist, bounds.minZ + 0.3, bounds.maxZ - 0.3);
    if (!startedIndoors || isPointInsideHouseFootprint(cx, cz, -0.2, modelId, spot.floorY)) {
      return { x: Number(cx.toFixed(4)), z: Number(cz.toFixed(4)) };
    }
  }
  return { x: Number(spot.x.toFixed(4)), z: Number(spot.z.toFixed(4)) };
}





