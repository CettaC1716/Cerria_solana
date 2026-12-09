import type { CityTransitStationId } from './cerriaRules';

export type DailyMissionId =
  | 'meet_hana'
  | 'work_cafe'
  | 'go_fishing'
  | 'meet_kai'
  | 'check_market_pulse'
  | 'buy_scooter'
  | 'buy_house'
  | 'claim_plot_house'
  | 'visit_claimed_house';

export type DailyMissionCategory = 'daily' | 'milestone';

export interface DailyMissionDefinition {
  id: DailyMissionId;
  category: DailyMissionCategory;
  title: string;
  description: string;
  hintText: string;
  targetCount: number;
  rewardCerbuck: number;
  rewardXp: number;
  shortcutStationId: CityTransitStationId;
  shortcutLabel: string;
}

export interface DailyMissionProgressEntry {
  progress: number;
  claimed: boolean;
  completedAtIso: string | null;
  claimedAtIso: string | null;
}

export interface DailyMissionsState {
  dateKey: string;
  missions: Record<DailyMissionId, DailyMissionProgressEntry>;
  bonusClaimed: boolean;
  bonusClaimedAtIso: string | null;
}

export interface DailyMissionsSummary {
  completedCount: number;
  totalCount: number;
  dailyCompletedCount: number;
  dailyTotalCount: number;
  dailyClaimableCount: number;
  milestoneCompletedCount: number;
  milestoneTotalCount: number;
  milestoneClaimableCount: number;
  claimableMissionCount: number;
  bonusReady: boolean;
  bonusClaimed: boolean;
  allClaimed: boolean;
  actionableCount: number;
}

export const DAILY_ALL_CLEAR_BONUS = {
  rewardCerbuck: 60,
  rewardXp: 80,
} as const;

export const DAILY_MISSIONS_CATALOG: readonly DailyMissionDefinition[] = [
  {
    id: 'meet_hana',
    category: 'daily',
    title: 'Meet Hana at West Plaza',
    description: 'Say hello to Hana on West Plaza to browse apartments, scooters, outfits, and furniture.',
    hintText: 'Walk over to Hana on West Plaza right beside spawn and start a chat with her.',
    targetCount: 1,
    rewardCerbuck: 25,
    rewardXp: 30,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Go to Hana',
  },
  {
    id: 'work_cafe',
    category: 'daily',
    title: 'Work a Shift at Glasshouse Cafe',
    description: 'Clock in as a barista at Glasshouse Cafe on West Plaza and serve a customer order.',
    hintText: 'Enter Glasshouse Cafe on West Plaza, meet Tari inside at the counter or Work Rota, start a barista shift, and serve 1 order.',
    targetCount: 1,
    rewardCerbuck: 35,
    rewardXp: 40,
    shortcutStationId: 'glasshouse_cafe',
    shortcutLabel: 'Go to Cafe',
  },
  {
    id: 'go_fishing',
    category: 'daily',
    title: 'Catch a Fish',
    description: 'Cast your fishing rod at NW Fishing Lake or Beachfront Harbor and reel in a catch.',
    hintText: 'Walk east from West Plaza to NW Fishing Lake, equip your starter fishing rod, and land 1 catch.',
    targetCount: 1,
    rewardCerbuck: 35,
    rewardXp: 40,
    shortcutStationId: 'nw_fishing_lake',
    shortcutLabel: 'Go to Lake',
  },
  {
    id: 'meet_kai',
    category: 'daily',
    title: 'Meet Kai at Beachfront Harbor',
    description: 'Say hello to coastal merchant Kai at Kai Fish Market or on the pier.',
    hintText: 'Take a City Transit Kiosk to Kai Fish Market at the east boardwalk and open a chat with Kai.',
    targetCount: 1,
    rewardCerbuck: 25,
    rewardXp: 30,
    shortcutStationId: 'kai_fish_market',
    shortcutLabel: 'Go to Kai',
  },
  {
    id: 'check_market_pulse',
    category: 'daily',
    title: "Check Today's Solana Pulse",
    description: 'Open your CERRIA OS Smartphone and check live Solana market prices or run a Token Check.',
    hintText: 'Open your Smartphone, tap the Solana Pulse card or Token Check app, and inspect any Solana token.',
    targetCount: 1,
    rewardCerbuck: 20,
    rewardXp: 25,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Open Pulse',
  },
  {
    id: 'buy_scooter',
    category: 'milestone',
    title: 'Upgrade to Electric Scooter Bike',
    description: 'Talk to Hana at West Plaza Catalog (Vehicles) to unlock the 2-seat Electric Scooter Bike.',
    hintText: 'You start with a free Push Scooter. Visit Hana on West Plaza to upgrade to the 2-seat Electric Scooter Bike (30 RESPITE) and ride together.',
    targetCount: 1,
    rewardCerbuck: 30,
    rewardXp: 35,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Go to Hana',
  },
  {
    id: 'buy_house',
    category: 'milestone',
    title: 'Buy Your First Apartment',
    description: 'Visit Hana at West Plaza Catalog (Apartments) to unlock your Glass Modern House (200 CerCoins) or Spring Courtyard Villa (RESPITE).',
    hintText: 'Glass Modern House costs 200 CerCoins in Hana’s West Plaza Catalog! Claim Hana’s Welcome Pass or exchange CerBucks -> CerCoins in Wallet/Cafe ATM.',
    targetCount: 1,
    rewardCerbuck: 35,
    rewardXp: 40,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Go to Hana',
  },
  {
    id: 'claim_plot_house',
    category: 'milestone',
    title: 'Activate Your Apartment',
    description: 'Open Smartphone → My Apartment or Backpack to unlock and step inside your apartment.',
    hintText: 'Buy an Apartment Deed from Hana first, then open Smartphone → My Apartment or Backpack to enter your private apartment.',
    targetCount: 1,
    rewardCerbuck: 40,
    rewardXp: 45,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Open Home',
  },
  {
    id: 'visit_claimed_house',
    category: 'milestone',
    title: 'Visit Your Private Apartment',
    description: 'Step inside your private apartment from Smartphone → My Apartment or Backpack.',
    hintText: 'Once you own an Apartment Deed from Hana, open Smartphone → My Apartment or Backpack and tap Enter Apartment.',
    targetCount: 1,
    rewardCerbuck: 45,
    rewardXp: 50,
    shortcutStationId: 'central_plaza',
    shortcutLabel: 'Enter Home',
  },
] as const;

export const REPEATABLE_DAILY_MISSIONS = DAILY_MISSIONS_CATALOG.filter(
  (def) => def.category === 'daily',
);

export const CITY_MILESTONE_MISSIONS = DAILY_MISSIONS_CATALOG.filter(
  (def) => def.category === 'milestone',
);

const MISSION_MAP: Record<DailyMissionId, DailyMissionDefinition> = {
  meet_hana: DAILY_MISSIONS_CATALOG[0],
  work_cafe: DAILY_MISSIONS_CATALOG[1],
  go_fishing: DAILY_MISSIONS_CATALOG[2],
  meet_kai: DAILY_MISSIONS_CATALOG[3],
  check_market_pulse: DAILY_MISSIONS_CATALOG[4],
  buy_scooter: DAILY_MISSIONS_CATALOG[5],
  buy_house: DAILY_MISSIONS_CATALOG[6],
  claim_plot_house: DAILY_MISSIONS_CATALOG[7],
  visit_claimed_house: DAILY_MISSIONS_CATALOG[8],
};

function createEmptyEntry(): DailyMissionProgressEntry {
  return {
    progress: 0,
    claimed: false,
    completedAtIso: null,
    claimedAtIso: null,
  };
}

export function getLocalDailyDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDailyResetCountdown(now: Date = new Date()): string {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes}m`;
  }
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

export function getDailyMissionsStorageKey(accountKey?: string | null): string {
  const clean = (accountKey || '').trim();
  return `bb_daily_missions_v1:${clean || 'guest'}`;
}

export function createInitialDailyMissionsState(
  dateKey: string = getLocalDailyDateKey(),
): DailyMissionsState {
  return {
    dateKey,
    missions: {
      meet_hana: createEmptyEntry(),
      work_cafe: createEmptyEntry(),
      go_fishing: createEmptyEntry(),
      meet_kai: createEmptyEntry(),
      check_market_pulse: createEmptyEntry(),
      buy_scooter: createEmptyEntry(),
      buy_house: createEmptyEntry(),
      claim_plot_house: createEmptyEntry(),
      visit_claimed_house: createEmptyEntry(),
    },
    bonusClaimed: false,
    bonusClaimedAtIso: null,
  };
}

/**
 * Resets only repeatable `daily` missions and the Daily All-Clear Bonus on a new calendar day.
 * One-time `milestone` goals (`buy_house`, `claim_plot_house`, `buy_scooter`) persist permanently.
 */
export function ensureDailyMissionsCurrentDay(
  state: DailyMissionsState,
  currentDateKey: string = getLocalDailyDateKey(),
): DailyMissionsState {
  if (state.dateKey === currentDateKey) {
    return state;
  }
  const next = createInitialDailyMissionsState(currentDateKey);
  for (const def of CITY_MILESTONE_MISSIONS) {
    const prevEntry = state.missions[def.id];
    if (prevEntry) {
      next.missions[def.id] = { ...prevEntry };
    }
  }
  return next;
}

function sanitizeEntryForDef(
  entryRaw: unknown,
  def: DailyMissionDefinition,
): DailyMissionProgressEntry {
  if (!entryRaw || typeof entryRaw !== 'object') {
    return createEmptyEntry();
  }
  const entryObj = entryRaw as Record<string, unknown>;
  const rawProgress =
    typeof entryObj.progress === 'number' && Number.isFinite(entryObj.progress)
      ? Math.floor(entryObj.progress)
      : 0;
  const progress = Math.max(0, Math.min(def.targetCount, rawProgress));
  const claimed = Boolean(entryObj.claimed) && progress >= def.targetCount;
  return {
    progress,
    claimed,
    completedAtIso:
      progress >= def.targetCount && typeof entryObj.completedAtIso === 'string'
        ? entryObj.completedAtIso
        : null,
    claimedAtIso:
      claimed && typeof entryObj.claimedAtIso === 'string'
        ? entryObj.claimedAtIso
        : null,
  };
}

export function sanitizeDailyMissionsState(
  raw: unknown,
  currentDateKey: string = getLocalDailyDateKey(),
): DailyMissionsState {
  if (!raw || typeof raw !== 'object') {
    return createInitialDailyMissionsState(currentDateKey);
  }
  const obj = raw as Record<string, unknown>;
  const rawMissions =
    obj.missions && typeof obj.missions === 'object'
      ? (obj.missions as Record<string, unknown>)
      : {};
  const isSameDay = typeof obj.dateKey === 'string' && obj.dateKey === currentDateKey;
  const next = createInitialDailyMissionsState(currentDateKey);

  for (const def of DAILY_MISSIONS_CATALOG) {
    // Always preserve permanent one-time milestones even across day rollovers.
    if (def.category === 'milestone' || isSameDay) {
      next.missions[def.id] = sanitizeEntryForDef(rawMissions[def.id], def);
    }
  }

  if (isSameDay) {
    const allDailyComplete = REPEATABLE_DAILY_MISSIONS.every(
      (def) => next.missions[def.id].progress >= def.targetCount,
    );
    next.bonusClaimed = Boolean(obj.bonusClaimed) && allDailyComplete;
    next.bonusClaimedAtIso =
      next.bonusClaimed && typeof obj.bonusClaimedAtIso === 'string'
        ? obj.bonusClaimedAtIso
        : null;
  }
  return next;
}

export interface RecordMissionProgressResult {
  nextState: DailyMissionsState;
  changed: boolean;
  newlyCompleted: boolean;
  definition: DailyMissionDefinition;
}

export function recordDailyMissionProgress(
  prevState: DailyMissionsState,
  missionId: DailyMissionId,
  delta = 1,
  currentDateKey: string = getLocalDailyDateKey(),
  nowIso: string = new Date().toISOString(),
): RecordMissionProgressResult {
  const dayState = ensureDailyMissionsCurrentDay(prevState, currentDateKey);
  const definition = MISSION_MAP[missionId];
  const current = dayState.missions[missionId];
  const safeDelta = Number.isFinite(delta) ? Math.max(0, Math.floor(delta)) : 0;
  if (safeDelta <= 0 || current.progress >= definition.targetCount) {
    return {
      nextState: dayState,
      changed: dayState !== prevState,
      newlyCompleted: false,
      definition,
    };
  }
  const nextProgress = Math.min(definition.targetCount, current.progress + safeDelta);
  const completedNow =
    current.progress < definition.targetCount && nextProgress >= definition.targetCount;
  return {
    nextState: {
      ...dayState,
      missions: {
        ...dayState.missions,
        [missionId]: {
          ...current,
          progress: nextProgress,
          completedAtIso: completedNow ? nowIso : current.completedAtIso,
        },
      },
    },
    changed: true,
    newlyCompleted: completedNow,
    definition,
  };
}

export interface ClaimMissionRewardResult {
  claimed: boolean;
  rewardCerbuck: number;
  rewardXp: number;
  definition: DailyMissionDefinition;
  nextState: DailyMissionsState;
}

export function claimDailyMissionReward(
  prevState: DailyMissionsState,
  missionId: DailyMissionId,
  currentDateKey: string = getLocalDailyDateKey(),
  nowIso: string = new Date().toISOString(),
): ClaimMissionRewardResult {
  const dayState = ensureDailyMissionsCurrentDay(prevState, currentDateKey);
  const definition = MISSION_MAP[missionId];
  const current = dayState.missions[missionId];
  if (current.progress < definition.targetCount || current.claimed) {
    return {
      claimed: false,
      rewardCerbuck: 0,
      rewardXp: 0,
      definition,
      nextState: dayState,
    };
  }
  return {
    claimed: true,
    rewardCerbuck: definition.rewardCerbuck,
    rewardXp: definition.rewardXp,
    definition,
    nextState: {
      ...dayState,
      missions: {
        ...dayState.missions,
        [missionId]: {
          ...current,
          claimed: true,
          claimedAtIso: nowIso,
        },
      },
    },
  };
}

export interface ClaimDailyBonusResult {
  claimed: boolean;
  rewardCerbuck: number;
  rewardXp: number;
  nextState: DailyMissionsState;
}

export function claimDailyAllClearBonus(
  prevState: DailyMissionsState,
  currentDateKey: string = getLocalDailyDateKey(),
  nowIso: string = new Date().toISOString(),
): ClaimDailyBonusResult {
  const dayState = ensureDailyMissionsCurrentDay(prevState, currentDateKey);
  const summary = summarizeDailyMissions(dayState);
  if (!summary.bonusReady || dayState.bonusClaimed) {
    return {
      claimed: false,
      rewardCerbuck: 0,
      rewardXp: 0,
      nextState: dayState,
    };
  }
  return {
    claimed: true,
    rewardCerbuck: DAILY_ALL_CLEAR_BONUS.rewardCerbuck,
    rewardXp: DAILY_ALL_CLEAR_BONUS.rewardXp,
    nextState: {
      ...dayState,
      bonusClaimed: true,
      bonusClaimedAtIso: nowIso,
    },
  };
}

export interface ClaimAllReadyMissionsResult {
  claimedCount: number;
  totalRewardCerbuck: number;
  totalRewardXp: number;
  bonusClaimedNow: boolean;
  nextState: DailyMissionsState;
}

export function claimAllReadyMissions(
  prevState: DailyMissionsState,
  scope: 'all' | DailyMissionCategory = 'all',
  currentDateKey: string = getLocalDailyDateKey(),
  nowIso: string = new Date().toISOString(),
): ClaimAllReadyMissionsResult {
  let state = ensureDailyMissionsCurrentDay(prevState, currentDateKey);
  let claimedCount = 0;
  let totalRewardCerbuck = 0;
  let totalRewardXp = 0;
  let bonusClaimedNow = false;

  const targets =
    scope === 'all'
      ? DAILY_MISSIONS_CATALOG
      : DAILY_MISSIONS_CATALOG.filter((def) => def.category === scope);

  for (const def of targets) {
    const res = claimDailyMissionReward(state, def.id, currentDateKey, nowIso);
    if (res.claimed) {
      state = res.nextState;
      claimedCount += 1;
      totalRewardCerbuck += res.rewardCerbuck;
      totalRewardXp += res.rewardXp;
    }
  }

  if (scope === 'all' || scope === 'daily') {
    const bonusRes = claimDailyAllClearBonus(state, currentDateKey, nowIso);
    if (bonusRes.claimed) {
      state = bonusRes.nextState;
      claimedCount += 1;
      totalRewardCerbuck += bonusRes.rewardCerbuck;
      totalRewardXp += bonusRes.rewardXp;
      bonusClaimedNow = true;
    }
  }

  return {
    claimedCount,
    totalRewardCerbuck,
    totalRewardXp,
    bonusClaimedNow,
    nextState: state,
  };
}

export function summarizeDailyMissions(state: DailyMissionsState): DailyMissionsSummary {
  let dailyCompletedCount = 0;
  let dailyClaimableCount = 0;
  for (const def of REPEATABLE_DAILY_MISSIONS) {
    const entry = state.missions[def.id];
    if (entry.progress >= def.targetCount) {
      dailyCompletedCount += 1;
      if (!entry.claimed) {
        dailyClaimableCount += 1;
      }
    }
  }

  let milestoneCompletedCount = 0;
  let milestoneClaimableCount = 0;
  for (const def of CITY_MILESTONE_MISSIONS) {
    const entry = state.missions[def.id];
    if (entry.progress >= def.targetCount) {
      milestoneCompletedCount += 1;
      if (!entry.claimed) {
        milestoneClaimableCount += 1;
      }
    }
  }

  const dailyTotalCount = REPEATABLE_DAILY_MISSIONS.length;
  const milestoneTotalCount = CITY_MILESTONE_MISSIONS.length;
  const claimableMissionCount = dailyClaimableCount + milestoneClaimableCount;
  const bonusReady = dailyCompletedCount >= dailyTotalCount && !state.bonusClaimed;
  const allClaimed =
    dailyCompletedCount >= dailyTotalCount &&
    dailyClaimableCount === 0 &&
    state.bonusClaimed;

  return {
    completedCount: dailyCompletedCount,
    totalCount: dailyTotalCount,
    dailyCompletedCount,
    dailyTotalCount,
    dailyClaimableCount,
    milestoneCompletedCount,
    milestoneTotalCount,
    milestoneClaimableCount,
    claimableMissionCount,
    bonusReady,
    bonusClaimed: state.bonusClaimed,
    allClaimed,
    actionableCount: claimableMissionCount + (bonusReady ? 1 : 0),
  };
}
