import {
  CITIZEN_JOB_CATALOG,
  buildCitizenJobIncomingCallProposal,
  getCitizenJobCatalogEntry,
  type CitizenJobCatalogEntry,
  type CitizenJobIncomingCallProposal,
  type CitizenJobKind,
  type KioskJobId,
  type ResidenceInspectorDistrictZone,
} from './cerriaCitizenJobs';
import {
  NAMED_NPC_IDS,
  isHighTierMerchantNpc,
  resolveNpcId,
  type NpcClosenessStore,
  type NpcId,
} from './npcClosenessEngine';
import type { CitizenId } from './cerriaCitizenRoles';
import type { CityTransitStationId } from './cerriaRules';

/**
 * Social-Network & Progressive Closeness Job System
 * =================================================
 * Bridges Cerria's Hidden Closeness Engine with Citizen Jobs:
 * 1. Two public open jobs (`cafe_glasshouse` & `eco_cleanup`) are open in the City Kiosk from minute 1.
 * 2. Every other NPC field job requires having met/interacted with its employer NPC first.
 *    Unmet NPCs NEVER appear in your work contacts and NEVER call you.
 * 3. As hidden closeness rises naturally (chat, gifts, completed shifts, hangouts),
 *    each NPC upgrades the contracts they offer (Tier 1 -> Tier 2 -> Tier 3 VIP),
 *    multiplying CerBuck rewards.
 * 4. Strictly obeys Cerria's Hidden Closeness Rule: NEVER exposes numeric closeness
 *    scores, hearts, bars, or internal closeness band names in any player-facing string.
 */

export const PUBLIC_KIOSK_JOB_IDS: readonly KioskJobId[] = ['cafe_glasshouse', 'eco_cleanup'];

export function isPublicKioskJob(jobId: KioskJobId): boolean {
  return PUBLIC_KIOSK_JOB_IDS.includes(jobId);
}

export type SocialJobContractTier = 'public' | 'locked' | 'starter' | 'regular' | 'vip';

export interface JobSocialAccessStatus {
  jobId: KioskJobId;
  employerNpcId: NpcId | null;
  employerCitizenId: CitizenId;
  employerName: string;
  employerDistrictHint: string;
  employerTransitStationId: CityTransitStationId;
  isPublicJob: boolean;
  isUnlocked: boolean;
  hasMetEmployer: boolean;
  contractTier: SocialJobContractTier;
  contractBadgeLabel: string;
  payoutMultiplier: number;
  scaledMinCerbuck: number;
  scaledMaxCerbuck: number;
  scaledPayRangeLabel: string;
  lockHintText: string | null;
}

export interface NpcWorkContactCard {
  npcId: NpcId;
  citizenId: CitizenId;
  name: string;
  role: string;
  districtHint: string;
  transitStationId: CityTransitStationId;
  hasMet: boolean;
  highestContractTier: Exclude<SocialJobContractTier, 'public'>;
  contractStandingLabel: string;
  unlockedJobs: readonly JobSocialAccessStatus[];
  lockedJobs: readonly JobSocialAccessStatus[];
}

export interface SocialJobNetworkSummary {
  metNpcIds: readonly NpcId[];
  unmetNpcCount: number;
  unlockedJobCount: number;
  totalNpcJobCount: number;
  organicCallCooldownMs: number;
  contacts: readonly NpcWorkContactCard[];
}

const NPC_DIRECTORY_META: Readonly<
  Record<
    NpcId,
    {
      name: string;
      citizenId: CitizenId;
      role: string;
      districtHint: string;
      transitStationId: CityTransitStationId;
    }
  >
> = {
  tari: {
    name: 'Tari',
    citizenId: 'citizen_tari',
    role: 'Glasshouse Cafe Barista',
    districtHint: 'West Plaza · Glasshouse Cafe',
    transitStationId: 'glasshouse_cafe',
  },
  bima: {
    name: 'Bima',
    citizenId: 'citizen_bima',
    role: 'Scooter Mechanic · West Plaza Hub',
    districtHint: 'West Plaza Scooter Hub & Citywide',
    transitStationId: 'glasshouse_cafe',
  },
  kai: {
    name: 'Kai',
    citizenId: 'npc_kai',
    role: 'Harbor Fisherman · Kai Fish Market',
    districtHint: 'Beachfront Harbor & Oasis Lake',
    transitStationId: 'kai_fish_market',
  },
  raka: {
    name: 'Raka',
    citizenId: 'city_plaza_raka',
    role: 'Beach Club & Promenade Security',
    districtHint: 'Beach Club & Coastal Promenade',
    transitStationId: 'beach_club',
  },
  mira: {
    name: 'Mira',
    citizenId: 'citizen_mira',
    role: 'Beach Club Bartender & Dancer',
    districtHint: 'Beach Club Cocktail Bar & Waterfront',
    transitStationId: 'beach_club',
  },
  nadia: {
    name: 'Nadia',
    citizenId: 'city_plaza_nadia',
    role: 'Wardrobe Stylist · Central Boutique',
    districtHint: 'Central Plaza Boutique & Salon',
    transitStationId: 'central_plaza',
  },
  hana: {
    name: 'Hana',
    citizenId: 'npc_hana',
    role: 'Estate & Commercial Manager · West Plaza',
    districtHint: 'West Plaza & Interior Studio',
    transitStationId: 'glasshouse_cafe',
  },
  kenji: {
    name: 'Kenji',
    citizenId: 'citizen_kenji',
    role: 'Park Steward · Central Park & Oasis',
    districtHint: 'Central Park, Oasis Lake & Boulevards',
    transitStationId: 'central_park',
  },
};

/**
 * Secondary specialized jobs that unlock after building initial rapport beyond a single greeting.
 * Currently every one of the 8 named NPCs has their own signature field job unlocked upon meeting,
 * while closeness progressively unlocks higher-paying Regular (1.3x–1.4x) and VIP (1.75x–2.0x) contracts.
 */
const SECONDARY_RAPPORT_MIN_SCORE: Readonly<Partial<Record<CitizenJobKind, number>>> = {};

/**
 * Returns true if the player has met / interacted with this NPC at least once.
 */
export function hasMetNpcForWork(store: NpcClosenessStore, npcId: NpcId): boolean {
  const rec = store.records[npcId];
  if (!rec) return false;
  return (
    rec.lastInteractionAtMs !== null ||
    rec.totalConversations > 0 ||
    rec.totalGifts > 0 ||
    rec.totalActivities > 0 ||
    rec.score > 0 ||
    rec.peakScore > 0
  );
}

/**
 * Computes the progressive contract tier & payout multiplier for a known NPC
 * based strictly on internal hidden closeness.
 */
export function resolveNpcContractTier(
  store: NpcClosenessStore,
  npcId: NpcId,
): { tier: 'locked' | 'starter' | 'regular' | 'vip'; multiplier: number; standingLabel: string } {
  if (!hasMetNpcForWork(store, npcId)) {
    return { tier: 'locked', multiplier: 1, standingLabel: 'Not Met' };
  }
  const score = store.records[npcId]?.score ?? 0;
  const isHighTier = isHighTierMerchantNpc(npcId);

  if (score >= 55) {
    return {
      tier: 'vip',
      multiplier: isHighTier ? 2.0 : 1.75,
      standingLabel: 'VIP Contract',
    };
  }
  if (score >= 22) {
    return {
      tier: 'regular',
      multiplier: isHighTier ? 1.4 : 1.3,
      standingLabel: 'Regular Contract',
    };
  }
  return {
    tier: 'starter',
    multiplier: 1.0,
    standingLabel: 'Starter Contract',
  };
}

/**
 * Evaluates whether a given Kiosk/Citizen job is unlocked, its progressive contract tier,
 * scaled CerBuck range, and natural guidance hint if still locked.
 */
export function evaluateJobSocialAccess(
  store: NpcClosenessStore,
  jobOrId: KioskJobId | CitizenJobCatalogEntry,
): JobSocialAccessStatus {
  const entry = typeof jobOrId === 'string' ? getCitizenJobCatalogEntry(jobOrId) : jobOrId;
  const employerNpcId = resolveNpcId(entry.employerCitizenId);
  const meta = employerNpcId ? NPC_DIRECTORY_META[employerNpcId] : null;
  const districtHint = meta?.districtHint ?? entry.districtLabel;
  const transitStationId: CityTransitStationId = meta?.transitStationId ?? 'central_plaza';

  // Cafe Glasshouse & Eco Cleanup are the city's 2 public entry-level jobs, open from minute 1.
  if (entry.id === 'cafe_glasshouse' || entry.id === 'eco_cleanup') {
    const hasMet = employerNpcId ? hasMetNpcForWork(store, employerNpcId) : true;
    const tierInfo =
      entry.id === 'eco_cleanup' && employerNpcId && hasMet
        ? resolveNpcContractTier(store, employerNpcId)
        : null;
    const hasScaledTier = Boolean(tierInfo && tierInfo.multiplier > 1);
    const multiplier = hasScaledTier && tierInfo ? tierInfo.multiplier : 1.0;
    const scaledMin = Math.round(entry.minCerbuck * multiplier);
    const scaledMax = Math.round(entry.maxCerbuck * multiplier);
    const multSuffix =
      multiplier > 1
        ? ` · ${multiplier.toFixed(multiplier % 1 === 0 ? 0 : 2).replace(/0$/, '')}x`
        : '';

    return {
      jobId: entry.id,
      employerNpcId,
      employerCitizenId: entry.employerCitizenId,
      employerName: entry.employerName,
      employerDistrictHint: districtHint,
      employerTransitStationId: transitStationId,
      isPublicJob: true,
      isUnlocked: true,
      hasMetEmployer: hasMet,
      contractTier: hasScaledTier && tierInfo ? tierInfo.tier : 'public',
      contractBadgeLabel:
        hasScaledTier && tierInfo
          ? `Public Job · ${tierInfo.standingLabel}${multSuffix}`
          : 'Public Job',
      payoutMultiplier: multiplier,
      scaledMinCerbuck: scaledMin,
      scaledMaxCerbuck: scaledMax,
      scaledPayRangeLabel:
        entry.id === 'cafe_glasshouse'
          ? entry.payRangeLabel
          : `${scaledMin}–${scaledMax} CB`,
      lockHintText: null,
    };
  }

  const hasMet = employerNpcId ? hasMetNpcForWork(store, employerNpcId) : false;
  if (!employerNpcId || !hasMet) {
    return {
      jobId: entry.id,
      employerNpcId,
      employerCitizenId: entry.employerCitizenId,
      employerName: entry.employerName,
      employerDistrictHint: districtHint,
      employerTransitStationId: transitStationId,
      isPublicJob: false,
      isUnlocked: false,
      hasMetEmployer: false,
      contractTier: 'locked',
      contractBadgeLabel: 'Not Met',
      payoutMultiplier: 1.0,
      scaledMinCerbuck: entry.minCerbuck,
      scaledMaxCerbuck: entry.maxCerbuck,
      scaledPayRangeLabel: `${entry.minCerbuck}–${entry.maxCerbuck} CB`,
      lockHintText: `Meet & greet ${entry.employerName} at ${districtHint} so their number is saved to your phone and they start offering you work.`,
    };
  }

  // Secondary rapport check (e.g., Bima opens Park Botanist after initial Eco Cleanup / rapport)
  const secondaryMinScore = SECONDARY_RAPPORT_MIN_SCORE[entry.id] ?? 0;
  const currentScore = store.records[employerNpcId]?.score ?? 0;
  if (secondaryMinScore > 0 && currentScore < secondaryMinScore) {
    return {
      jobId: entry.id,
      employerNpcId,
      employerCitizenId: entry.employerCitizenId,
      employerName: entry.employerName,
      employerDistrictHint: districtHint,
      employerTransitStationId: transitStationId,
      isPublicJob: false,
      isUnlocked: false,
      hasMetEmployer: true,
      contractTier: 'locked',
      contractBadgeLabel: 'Trust Needed',
      payoutMultiplier: 1.0,
      scaledMinCerbuck: entry.minCerbuck,
      scaledMaxCerbuck: entry.maxCerbuck,
      scaledPayRangeLabel: `${entry.minCerbuck}–${entry.maxCerbuck} CB`,
      lockHintText: `Complete starter tasks for ${entry.employerName} or chat more often to earn trust for this advanced contract.`,
    };
  }

  const tierInfo = resolveNpcContractTier(store, employerNpcId);
  const scaledMin = Math.round(entry.minCerbuck * tierInfo.multiplier);
  const scaledMax = Math.round(entry.maxCerbuck * tierInfo.multiplier);
  const multSuffix =
    tierInfo.multiplier > 1 ? ` · ${tierInfo.multiplier.toFixed(tierInfo.multiplier % 1 === 0 ? 0 : 2).replace(/0$/, '')}x` : '';

  return {
    jobId: entry.id,
    employerNpcId,
    employerCitizenId: entry.employerCitizenId,
    employerName: entry.employerName,
    employerDistrictHint: districtHint,
    employerTransitStationId: transitStationId,
    isPublicJob: false,
    isUnlocked: true,
    hasMetEmployer: true,
    contractTier: tierInfo.tier,
    contractBadgeLabel: `${tierInfo.standingLabel}${multSuffix}`,
    payoutMultiplier: tierInfo.multiplier,
    scaledMinCerbuck: scaledMin,
    scaledMaxCerbuck: scaledMax,
    scaledPayRangeLabel: `${scaledMin}–${scaledMax} CB`,
    lockHintText: null,
  };
}

/**
 * Returns the progressive payout multiplier for an active field job based on its employer NPC.
 */
export function computeSocialJobPayoutMultiplier(
  store: NpcClosenessStore,
  kind: CitizenJobKind,
): number {
  const status = evaluateJobSocialAccess(store, kind);
  return status.payoutMultiplier;
}

/**
 * Scales a base/total CerBuck reward using the player's social contract tier with the employer NPC.
 */
export function applySocialJobPayoutScaling(
  store: NpcClosenessStore,
  kind: CitizenJobKind,
  rawCerbucks: number,
): { totalCerbucks: number; multiplier: number; tierBonusCerbucks: number; contractBadgeLabel: string } {
  const status = evaluateJobSocialAccess(store, kind);
  const totalCerbucks = Math.max(0, Math.round(rawCerbucks * status.payoutMultiplier));
  return {
    totalCerbucks,
    multiplier: status.payoutMultiplier,
    tierBonusCerbucks: Math.max(0, totalCerbucks - rawCerbucks),
    contractBadgeLabel: status.contractBadgeLabel,
  };
}

/**
 * Summarizes the player's entire Cerria NPC Work Network for the Smartphone Contacts app,
 * Kiosk badge counters, and organic incoming call cadence.
 */
export function buildSocialJobNetworkSummary(store: NpcClosenessStore): SocialJobNetworkSummary {
  const npcJobs = CITIZEN_JOB_CATALOG.filter(
    (entry): entry is CitizenJobCatalogEntry & { id: CitizenJobKind } =>
      entry.id !== 'cafe_glasshouse',
  );

  // All 8 named Cerria NPCs offer their own signature field job once met
  const employerNpcIds: NpcId[] = ['tari', 'bima', 'kai', 'raka', 'mira', 'nadia', 'hana', 'kenji'];
  const contacts: NpcWorkContactCard[] = [];
  const metNpcIds: NpcId[] = [];
  let unlockedJobCount = 0;

  for (const npcId of employerNpcIds) {
    const meta = NPC_DIRECTORY_META[npcId];
    const hasMet = hasMetNpcForWork(store, npcId);
    if (hasMet) metNpcIds.push(npcId);

    const npcEntries = npcJobs.filter((j) => resolveNpcId(j.employerCitizenId) === npcId);
    const statuses = npcEntries.map((j) => evaluateJobSocialAccess(store, j));
    // Public jobs (e.g. Raka's Eco Cleanup) do not count as personal NPC phone contracts until you actually meet the NPC.
    const unlockedJobs = hasMet ? statuses.filter((s) => s.isUnlocked) : [];
    const lockedJobs = hasMet ? statuses.filter((s) => !s.isUnlocked) : statuses;
    unlockedJobCount += unlockedJobs.length;

    const tierInfo = resolveNpcContractTier(store, npcId);
    contacts.push({
      npcId,
      citizenId: meta.citizenId,
      name: meta.name,
      role: meta.role,
      districtHint: meta.districtHint,
      transitStationId: meta.transitStationId,
      hasMet,
      highestContractTier: tierInfo.tier,
      contractStandingLabel: tierInfo.standingLabel,
      unlockedJobs,
      lockedJobs,
    });
  }

  // More NPC contacts => faster organic work calls (from 115s with 1 contact down to 45s with 6+ contacts)
  const metEmployerCount = contacts.filter((c) => c.hasMet && c.unlockedJobs.length > 0).length;
  const organicCallCooldownMs =
    metEmployerCount <= 0
      ? 180_000
      : Math.max(45_000, 125_000 - (metEmployerCount - 1) * 16_000);

  return {
    metNpcIds,
    unmetNpcCount: Math.max(0, NAMED_NPC_IDS.length - metNpcIds.length),
    unlockedJobCount,
    totalNpcJobCount: npcJobs.length,
    organicCallCooldownMs,
    contacts,
  };
}

/**
 * Builds an incoming NPC job offer call tailored to your progressive contract tier
 * (Starter / Regular / VIP Exclusive), with scaled CerBuck rewards and warmer tone.
 */
export function buildProgressiveCitizenJobIncomingCallProposal(
  store: NpcClosenessStore,
  kind: CitizenJobKind,
  nowMs: number,
  options?: {
    isOrganicCall?: boolean;
    seedOrRecipient?: number | CitizenId | ResidenceInspectorDistrictZone;
  },
): CitizenJobIncomingCallProposal {
  const base = buildCitizenJobIncomingCallProposal(kind, nowMs, options?.seedOrRecipient);
  const access = evaluateJobSocialAccess(store, kind);

  if (access.contractTier === 'vip') {
    const organicLead = options?.isOrganicCall
      ? `Hey! I immediately thought of you when this VIP contract came in. `
      : `Glad you reached out—I actually have a VIP contract reserved for someone I trust! `;
    return {
      ...base,
      districtBadge: `${access.contractBadgeLabel} · ${base.callerName}`,
      callMessage: `${organicLead}${base.callMessage} Since you've become my go-to partner, I boosted the payout to ${access.scaledPayRangeLabel}!`,
    };
  }

  if (access.contractTier === 'regular') {
    const organicLead = options?.isOrganicCall
      ? `Hey! Got a minute? I need someone reliable like you today. `
      : `Right on time! I actually have a regular contract with an extra bonus for you. `;
    return {
      ...base,
      districtBadge: `${access.contractBadgeLabel} · ${base.callerName}`,
      callMessage: `${organicLead}${base.callMessage} Your contract payout is now ${access.scaledPayRangeLabel}.`,
    };
  }

  const organicIntro = options?.isOrganicCall
    ? `Hi! It's ${base.callerName}—we chatted the other day. `
    : '';
  return {
    ...base,
    districtBadge: `${access.contractBadgeLabel} · ${base.callerName}`,
    callMessage: `${organicIntro}${base.callMessage}`,
  };
}

/**
 * Selects an organic incoming NPC job call ONLY from NPCs the player has actually met
 * and has unlocked jobs with. Returns null if the player hasn't met any job-giving NPC yet.
 */
export function pickOrganicNpcJobOfferCall(
  store: NpcClosenessStore,
  nowMs: number,
  recentNpcIds: readonly NpcId[] = [],
  seed?: number,
): { proposal: CitizenJobIncomingCallProposal; callerNpcId: NpcId; jobKind: CitizenJobKind } | null {
  const summary = buildSocialJobNetworkSummary(store);
  const eligibleContacts = summary.contacts.filter((c) => c.hasMet && c.unlockedJobs.length > 0);
  if (eligibleContacts.length === 0) return null;

  // Prefer NPCs who haven't called recently so the city feels lively and diverse
  const recentSet = new Set(recentNpcIds.slice(-2));
  const freshPool = eligibleContacts.filter((c) => !recentSet.has(c.npcId));
  const pool = freshPool.length > 0 ? freshPool : eligibleContacts;

  // Weight VIP and Regular contacts slightly higher so building relationships visibly pays off
  const weighted: Array<{ npcId: NpcId; jobId: CitizenJobKind }> = [];
  for (const contact of pool) {
    const weight =
      contact.highestContractTier === 'vip'
        ? 3
        : contact.highestContractTier === 'regular'
          ? 2
          : 1;
    for (const job of contact.unlockedJobs) {
      if (job.jobId === 'cafe_glasshouse') continue;
      for (let i = 0; i < weight; i++) {
        weighted.push({ npcId: contact.npcId, jobId: job.jobId });
      }
    }
  }
  if (weighted.length === 0) return null;

  const idx = Math.abs(Math.floor(seed ?? nowMs)) % weighted.length;
  const chosen = weighted[idx];
  const proposal = buildProgressiveCitizenJobIncomingCallProposal(store, chosen.jobId, nowMs, {
    isOrganicCall: true,
    seedOrRecipient: seed ?? nowMs,
  });

  return {
    proposal,
    callerNpcId: chosen.npcId,
    jobKind: chosen.jobId,
  };
}
