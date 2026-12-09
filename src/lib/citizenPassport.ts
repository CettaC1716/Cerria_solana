import { evaluateTokenSafety } from './tokenSafetyScore';
import type { CoinGeckoFullTokenCheck, CoinGeckoPoolSummary } from './coingecko';
import { isValidSolanaAddress } from './solanaConfig';

export const SOLANA_CITIZEN_PASSPORT_ITEM_ID = 'solana_citizen_onchain_passport';
export const CITIZEN_PASSPORT_UPDATED_EVENT = 'cerria-citizen-passport-updated';
export const CITIZEN_PASSPORT_MINT_PRICE_RESPITE = 25;
export const PULSE_STAKE_OPTIONS_RESPITE = [10, 25, 50, 75, 100] as const;

export type CitizenPassportTheme = 'solana_iridescent' | 'coingecko_meadow' | 'midnight_auroral';
export type PassportDisplayCurrency = 'usd' | 'idr' | 'myr' | 'eur';

export interface CitizenPassportRecord {
  serialId: string;
  mintedAtIso: string;
  accountKey: string;
  displayName: string;
  theme: CitizenPassportTheme;
  displayCurrency: PassportDisplayCurrency;
  showAchievementBadge: boolean;
  achievementTitle: string;
  blinkUrl: string;
  solanaPayUrl: string;
  mintTxHash?: string;
  mintExplorerUrl?: string;
  mintPriceRespite?: number;
  lastTransferTxHash?: string;
  lastTransferExplorerUrl?: string;
  assetMintAddress?: string;
}

export interface CollectionPassMarketListing {
  listingId: string;
  serialId: string;
  mintedAtIso: string;
  sellerWallet: string;
  sellerDisplayName: string;
  avatarUrl: string;
  roleLabel: string;
  theme: CitizenPassportTheme;
  displayCurrency: PassportDisplayCurrency;
  showAchievementBadge: boolean;
  achievementTitle: string;
  priceRespite: number;
  listedAtIso: string;
  txSignature?: string;
  mintTxHash?: string;
  mintExplorerUrl?: string;
  assetMintAddress?: string;
}

export interface MarketPulseStats {
  wins: number;
  rounds: number;
  streak: number;
  bestStreak: number;
  totalRespiteStaked: number;
  totalRespiteEarned: number;
}

export interface MarketPulsePredictionInput {
  direction: 'bull' | 'bear';
  stakeRespite: number;
  initialPriceUsd: number;
  settledPriceUsd: number;
  isVerifiedCitizen: boolean;
}

export interface MarketPulsePredictionOutcome {
  outcomeStatus: 'win' | 'loss' | 'push';
  isWin: boolean;
  actualDirection: 'bull' | 'bear' | 'flat';
  deltaPct: number;
  stakeRespite: number;
  payoutRespite: number;
  netRespite: number;
  multiplier: number;
  xpReward: number;
  summaryText: string;
}

const PASSPORT_STORAGE_PREFIX = 'bb_solana_citizen_passport_v1:';
const PASS_MARKET_STORAGE_KEY = 'bb_collection_pass_marketplace_v1';
const PULSE_STATS_STORAGE_KEY = 'bb_coingecko_market_pulse_stats_v2';

export const CITIZEN_PASSPORT_THEME_META: Record<
  CitizenPassportTheme,
  { label: string; subtitle: string; swatchClass: string }
> = {
  solana_iridescent: {
    label: 'Solana Holographic',
    subtitle: 'Pearl iridescent mint & violet',
    swatchClass: 'bg-gradient-to-br from-[#14F195] via-[#a7f3d0] to-[#9945FF]',
  },
  coingecko_meadow: {
    label: 'CoinGecko Meadow',
    subtitle: 'Sunlit lime & crisp botanical white',
    swatchClass: 'bg-gradient-to-br from-[#8dc63f] via-[#d9f99d] to-[#22c55e]',
  },
  midnight_auroral: {
    label: 'Aurora Velvet',
    subtitle: 'Deep twilight indigo & cyan',
    swatchClass: 'bg-gradient-to-br from-[#312e81] via-[#7c3aed] to-[#14F195]',
  },
};

export const PASSPORT_CURRENCY_CONFIG: Record<
  PassportDisplayCurrency,
  { label: string; symbol: string; decimals: number }
> = {
  usd: { label: 'USD', symbol: '$', decimals: 2 },
  idr: { label: 'IDR', symbol: 'Rp ', decimals: 0 },
  myr: { label: 'MYR', symbol: 'RM ', decimals: 2 },
  eur: { label: 'EUR', symbol: '€', decimals: 2 },
};

/**
 * Normalizes a passport account key while strictly PRESERVING CASE for Solana
 * Base58 public keys (Base58 is case-sensitive; lowercasing corrupts addresses).
 * Domain/email handles (e.g. `Alice.Sol`, `user@example.com`) are lowercased.
 */
export function normalizePassportAccountKey(rawAccount?: string | null): string {
  const clean = (rawAccount || '').trim();
  if (!clean) return 'guest_citizen';
  if (isValidSolanaAddress(clean)) return clean;
  if (clean.includes('.') || clean.includes('@')) {
    return clean.toLowerCase();
  }
  return clean;
}

export function buildCitizenPassportSerial(accountKey: string): string {
  const clean = normalizePassportAccountKey(accountKey);
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = ((hash >>> 0) % 900000) + 100000;
  return `CR-SOL-${num}`;
}

export function readCitizenPassportRecord(accountKey?: string | null): CitizenPassportRecord | null {
  if (typeof window === 'undefined') return null;
  const normalizedKey = normalizePassportAccountKey(accountKey);
  const exactStorageKey = `${PASSPORT_STORAGE_PREFIX}${normalizedKey}`;
  const legacyLowerKey = `${PASSPORT_STORAGE_PREFIX}${normalizedKey.toLowerCase()}`;
  try {
    const raw =
      window.localStorage.getItem(exactStorageKey) ??
      (legacyLowerKey !== exactStorageKey ? window.localStorage.getItem(legacyLowerKey) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CitizenPassportRecord>;
    if (!parsed || typeof parsed.serialId !== 'string' || !parsed.serialId) return null;
    return {
      serialId: parsed.serialId,
      mintedAtIso:
        typeof parsed.mintedAtIso === 'string' && parsed.mintedAtIso
          ? parsed.mintedAtIso
          : new Date().toISOString(),
      accountKey: normalizedKey,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : 'Citizen',
      theme:
        parsed.theme === 'coingecko_meadow' || parsed.theme === 'midnight_auroral'
          ? parsed.theme
          : 'solana_iridescent',
      displayCurrency:
        parsed.displayCurrency === 'idr' ||
        parsed.displayCurrency === 'myr' ||
        parsed.displayCurrency === 'eur'
          ? parsed.displayCurrency
          : 'usd',
      showAchievementBadge:
        typeof parsed.showAchievementBadge === 'boolean' ? parsed.showAchievementBadge : true,
      achievementTitle:
        typeof parsed.achievementTitle === 'string' && parsed.achievementTitle.trim()
          ? parsed.achievementTitle.trim()
          : 'City Pioneer',
      blinkUrl: typeof parsed.blinkUrl === 'string' ? parsed.blinkUrl : '',
      solanaPayUrl: typeof parsed.solanaPayUrl === 'string' ? parsed.solanaPayUrl : '',
      mintTxHash: typeof parsed.mintTxHash === 'string' ? parsed.mintTxHash : undefined,
      mintExplorerUrl:
        typeof parsed.mintExplorerUrl === 'string' ? parsed.mintExplorerUrl : undefined,
      mintPriceRespite:
        typeof parsed.mintPriceRespite === 'number' && parsed.mintPriceRespite > 0
          ? parsed.mintPriceRespite
          : undefined,
      lastTransferTxHash:
        typeof parsed.lastTransferTxHash === 'string' ? parsed.lastTransferTxHash : undefined,
      lastTransferExplorerUrl:
        typeof parsed.lastTransferExplorerUrl === 'string'
          ? parsed.lastTransferExplorerUrl
          : undefined,
      assetMintAddress:
        typeof parsed.assetMintAddress === 'string' ? parsed.assetMintAddress : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCitizenPassportRecord(record: CitizenPassportRecord): void {
  if (typeof window === 'undefined') return;
  const normalizedKey = normalizePassportAccountKey(record.accountKey);
  const payload: CitizenPassportRecord = {
    ...record,
    accountKey: normalizedKey,
  };
  try {
    window.localStorage.setItem(
      `${PASSPORT_STORAGE_PREFIX}${normalizedKey}`,
      JSON.stringify(payload),
    );
    window.dispatchEvent(
      new CustomEvent(CITIZEN_PASSPORT_UPDATED_EVENT, { detail: payload }),
    );
  } catch {
    // ignore storage errors
  }
}

export function clearCitizenPassportRecord(accountKey?: string | null): void {
  if (typeof window === 'undefined') return;
  const normalizedKey = normalizePassportAccountKey(accountKey);
  const legacyLowerKey = normalizedKey.toLowerCase();
  try {
    window.localStorage.removeItem(`${PASSPORT_STORAGE_PREFIX}${normalizedKey}`);
    if (legacyLowerKey !== normalizedKey) {
      window.localStorage.removeItem(`${PASSPORT_STORAGE_PREFIX}${legacyLowerKey}`);
    }
    window.dispatchEvent(
      new CustomEvent(CITIZEN_PASSPORT_UPDATED_EVENT, { detail: null }),
    );
  } catch {
    // ignore storage errors
  }
}

export function readCollectionPassMarketListings(): CollectionPassMarketListing[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PASS_MARKET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CollectionPassMarketListing =>
        Boolean(item) &&
        typeof item.listingId === 'string' &&
        typeof item.serialId === 'string' &&
        typeof item.sellerWallet === 'string' &&
        typeof item.priceRespite === 'number' &&
        item.priceRespite > 0,
    );
  } catch {
    return [];
  }
}

export function saveCollectionPassMarketListings(
  listings: readonly CollectionPassMarketListing[],
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PASS_MARKET_STORAGE_KEY,
      JSON.stringify(listings.slice(0, 80)),
    );
  } catch {
    // ignore storage errors
  }
}

export function canModifyCollectionPass(hasExistingMintedPass: boolean): boolean {
  return !hasExistingMintedPass;
}

export function walletHasOwnedOrListedCollectionPass(params: {
  accountKey?: string | null;
  passportRecord?: CitizenPassportRecord | null;
  ownedItemIds?: readonly string[];
  activeListings?: readonly CollectionPassMarketListing[];
}): { holdsPass: boolean; hasActiveListing: boolean; hasAnyPass: boolean } {
  const cleanKey = normalizePassportAccountKey(params.accountKey);
  const holdsPass =
    Boolean(params.passportRecord) ||
    Boolean(params.ownedItemIds?.includes(SOLANA_CITIZEN_PASSPORT_ITEM_ID));
  const hasActiveListing = Boolean(
    params.activeListings?.some(
      (l) => normalizePassportAccountKey(l.sellerWallet) === cleanKey,
    ),
  );
  return {
    holdsPass,
    hasActiveListing,
    hasAnyPass: holdsPass || hasActiveListing,
  };
}

export function canMintNewCollectionPass(params: {
  accountKey?: string | null;
  passportRecord?: CitizenPassportRecord | null;
  ownedItemIds?: readonly string[];
  activeListings?: readonly CollectionPassMarketListing[];
}): { allowed: boolean; reason?: string } {
  const ownership = walletHasOwnedOrListedCollectionPass(params);
  if (ownership.hasAnyPass) {
    return {
      allowed: false,
      reason: ownership.hasActiveListing
        ? '1 Pass per Wallet: your wallet already has an active Collection Pass listing on Cerria Marketplace.'
        : '1 Pass per Wallet: this wallet already holds an immutable Collection Pass.',
    };
  }
  return { allowed: true };
}

export function canBuyCollectionPassListing(params: {
  listing: Pick<CollectionPassMarketListing, 'sellerWallet' | 'priceRespite'>;
  buyerWallet?: string | null;
  buyerHoldsOrListsPass: boolean;
  buyerRespiteBalance: number;
}): { allowed: boolean; isOwnListing: boolean; reason?: string } {
  const buyerNorm = normalizePassportAccountKey(params.buyerWallet);
  const sellerNorm = normalizePassportAccountKey(params.listing.sellerWallet);
  const isOwnListing = Boolean(params.buyerWallet?.trim()) && buyerNorm === sellerNorm;
  if (isOwnListing) {
    return { allowed: true, isOwnListing: true };
  }
  if (!params.buyerWallet?.trim()) {
    return {
      allowed: false,
      isOwnListing: false,
      reason: 'Connect a Solana wallet to buy a Collection Pass.',
    };
  }
  if (params.buyerHoldsOrListsPass) {
    return {
      allowed: false,
      isOwnListing: false,
      reason: '1 Pass per Wallet: your wallet already owns or lists a Collection Pass.',
    };
  }
  if (params.buyerRespiteBalance < params.listing.priceRespite) {
    return {
      allowed: false,
      isOwnListing: false,
      reason: `Insufficient RESPITE (${params.buyerRespiteBalance.toLocaleString()} / ${params.listing.priceRespite.toLocaleString()} RESPITE).`,
    };
  }
  return { allowed: true, isOwnListing: false };
}

export function buildPassportRecordFromMarketListing(params: {
  listing: CollectionPassMarketListing;
  newOwnerWallet: string;
  newOwnerDisplayName?: string;
  txHash?: string;
  explorerUrl?: string;
}): CitizenPassportRecord {
  const cleanOwner = normalizePassportAccountKey(params.newOwnerWallet);
  return {
    serialId: params.listing.serialId,
    mintedAtIso: params.listing.mintedAtIso,
    accountKey: cleanOwner,
    displayName:
      params.newOwnerDisplayName?.trim() || params.listing.sellerDisplayName || 'Collector',
    theme: params.listing.theme,
    displayCurrency: params.listing.displayCurrency,
    showAchievementBadge: params.listing.showAchievementBadge,
    achievementTitle: params.listing.achievementTitle,
    blinkUrl: '',
    solanaPayUrl: '',
    // Preserve original mint provenance; track secondary sale separately.
    mintTxHash: params.listing.mintTxHash ?? params.txHash,
    mintExplorerUrl: params.listing.mintExplorerUrl ?? params.explorerUrl,
    mintPriceRespite: params.listing.priceRespite,
    lastTransferTxHash: params.txHash,
    lastTransferExplorerUrl: params.explorerUrl,
    assetMintAddress: params.listing.assetMintAddress,
  };
}

/**
 * Concurrency-safe orderbook merge for Collection Pass Marketplace listings.
 * Applies explicit delta operations (`upsertListing` / `removedListingId`) on top of
 * authoritative `remoteListings` so concurrent buyers/sellers never overwrite each other.
 */
export function mergeCollectionPassMarketListings(params: {
  remoteListings: readonly CollectionPassMarketListing[];
  localListings?: readonly CollectionPassMarketListing[];
  upsertListing?: CollectionPassMarketListing | null;
  removedListingId?: string | null;
  maxItems?: number;
}): CollectionPassMarketListing[] {
  const maxItems = Math.max(1, params.maxItems ?? 60);
  const byId = new Map<string, CollectionPassMarketListing>();

  const isValidListing = (item: CollectionPassMarketListing | null | undefined): item is CollectionPassMarketListing =>
    Boolean(item) &&
    typeof item!.listingId === 'string' &&
    item!.listingId.trim().length > 0 &&
    typeof item!.serialId === 'string' &&
    item!.serialId.trim().length > 0 &&
    typeof item!.sellerWallet === 'string' &&
    item!.sellerWallet.trim().length > 0 &&
    typeof item!.priceRespite === 'number' &&
    Number.isFinite(item!.priceRespite) &&
    item!.priceRespite > 0;

  for (const item of params.remoteListings) {
    if (isValidListing(item)) {
      byId.set(item.listingId, {
        ...item,
        sellerWallet: normalizePassportAccountKey(item.sellerWallet),
      });
    }
  }

  const hasExplicitDelta = Boolean(params.upsertListing) || Boolean(params.removedListingId);
  if (hasExplicitDelta) {
    if (params.removedListingId) {
      byId.delete(params.removedListingId);
    }
    if (params.upsertListing && isValidListing(params.upsertListing)) {
      const normalizedSeller = normalizePassportAccountKey(params.upsertListing.sellerWallet);
      // Enforce 1 active listing per seller wallet and per serialId
      for (const [existingId, existing] of byId.entries()) {
        if (
          normalizePassportAccountKey(existing.sellerWallet) === normalizedSeller ||
          existing.serialId === params.upsertListing.serialId
        ) {
          byId.delete(existingId);
        }
      }
      byId.set(params.upsertListing.listingId, {
        ...params.upsertListing,
        sellerWallet: normalizedSeller,
      });
    }
  } else if (params.localListings) {
    // Legacy full-array fallback: merge additions from localListings without dropping remote entries
    // unless remote was empty.
    if (byId.size === 0) {
      for (const item of params.localListings) {
        if (isValidListing(item)) {
          byId.set(item.listingId, {
            ...item,
            sellerWallet: normalizePassportAccountKey(item.sellerWallet),
          });
        }
      }
    } else {
      for (const item of params.localListings) {
        if (isValidListing(item) && !byId.has(item.listingId)) {
          const normalizedSeller = normalizePassportAccountKey(item.sellerWallet);
          const duplicateSeller = Array.from(byId.values()).some(
            (existing) =>
              normalizePassportAccountKey(existing.sellerWallet) === normalizedSeller ||
              existing.serialId === item.serialId,
          );
          if (!duplicateSeller) {
            byId.set(item.listingId, {
              ...item,
              sellerWallet: normalizedSeller,
            });
          }
        }
      }
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => {
      const ta = Date.parse(a.listedAtIso || '');
      const tb = Date.parse(b.listedAtIso || '');
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    })
    .slice(0, maxItems);
}

export function computeCitizenPortfolioNetWorthUsd(params: {
  solBalance: number;
  solUsdPrice: number;
  usdcBalance: number;
  respiteBalance: number;
  cercoinBalance: number;
  cerbuckBalance: number;
}): number {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const solUsd = safe(params.solBalance) * (params.solUsdPrice > 0 ? params.solUsdPrice : 140);
  const usdcUsd = safe(params.usdcBalance);
  const respiteUsd = safe(params.respiteBalance) * 0.01;
  // In-game economy reference: 10 CerCoins ≈ $0.10, 100 CerBucks ≈ $0.10
  const cercoinUsd = safe(params.cercoinBalance) * 0.01;
  const cerbuckUsd = safe(params.cerbuckBalance) * 0.001;
  return Number((solUsd + usdcUsd + respiteUsd + cercoinUsd + cerbuckUsd).toFixed(2));
}

export function formatPassportCurrency(
  usdAmount: number,
  fxRate: number,
  currency: PassportDisplayCurrency,
): string {
  const safeUsd = Number.isFinite(usdAmount) ? usdAmount : 0;
  const safeFx = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 1;
  const converted = safeUsd * safeFx;
  const cfg = PASSPORT_CURRENCY_CONFIG[currency];
  return `${cfg.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

export function readMarketPulseStats(): MarketPulseStats {
  const empty: MarketPulseStats = {
    wins: 0,
    rounds: 0,
    streak: 0,
    bestStreak: 0,
    totalRespiteStaked: 0,
    totalRespiteEarned: 0,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(PULSE_STATS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MarketPulseStats>;
    return {
      wins: typeof parsed.wins === 'number' && parsed.wins >= 0 ? parsed.wins : 0,
      rounds: typeof parsed.rounds === 'number' && parsed.rounds >= 0 ? parsed.rounds : 0,
      streak: typeof parsed.streak === 'number' && parsed.streak >= 0 ? parsed.streak : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0 ? parsed.bestStreak : 0,
      totalRespiteStaked:
        typeof parsed.totalRespiteStaked === 'number' && parsed.totalRespiteStaked >= 0
          ? parsed.totalRespiteStaked
          : 0,
      totalRespiteEarned:
        typeof parsed.totalRespiteEarned === 'number' && parsed.totalRespiteEarned >= 0
          ? parsed.totalRespiteEarned
          : 0,
    };
  } catch {
    return empty;
  }
}

export function recordMarketPulseResult(
  prev: MarketPulseStats,
  outcome: Pick<MarketPulsePredictionOutcome, 'outcomeStatus' | 'isWin' | 'stakeRespite' | 'payoutRespite'>,
): MarketPulseStats {
  const nextStreak =
    outcome.outcomeStatus === 'win'
      ? prev.streak + 1
      : outcome.outcomeStatus === 'push'
        ? prev.streak
        : 0;
  const next: MarketPulseStats = {
    wins: prev.wins + (outcome.isWin ? 1 : 0),
    rounds: prev.rounds + (outcome.outcomeStatus === 'push' ? 0 : 1),
    streak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    totalRespiteStaked: prev.totalRespiteStaked + Math.max(0, outcome.stakeRespite),
    totalRespiteEarned: prev.totalRespiteEarned + Math.max(0, outcome.payoutRespite),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PULSE_STATS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

/**
 * Evaluates a real staked Bull vs Bear round strictly against live CoinGecko spot prices.
 * - WIN: Price moved strictly in the called direction -> pays multiplier (1.85x or 1.95x Verified Citizen).
 * - PUSH: Live price did not change during the round window -> 100% RESPITE stake refunded.
 * - LOSS: Price moved against the called direction -> stake forfeited.
 */
export function evaluateMarketPulsePrediction(
  input: MarketPulsePredictionInput,
): MarketPulsePredictionOutcome {
  const stake = Math.max(1, Math.round(Number(input.stakeRespite) || 10));
  const multiplier = input.isVerifiedCitizen ? 1.95 : 1.85;
  const base = input.initialPriceUsd > 0 ? input.initialPriceUsd : 0;
  const settled = input.settledPriceUsd > 0 ? input.settledPriceUsd : 0;

  if (base <= 0 || settled <= 0) {
    return {
      outcomeStatus: 'push',
      isWin: false,
      actualDirection: 'flat',
      deltaPct: 0,
      stakeRespite: stake,
      payoutRespite: stake,
      netRespite: 0,
      multiplier,
      xpReward: 5,
      summaryText: `Price feed unchanged · ${stake} RESPITE stake refunded cleanly`,
    };
  }

  const rawDeltaPct = ((settled - base) / base) * 100;
  if (Math.abs(rawDeltaPct) < 0.0001) {
    return {
      outcomeStatus: 'push',
      isWin: false,
      actualDirection: 'flat',
      deltaPct: 0,
      stakeRespite: stake,
      payoutRespite: stake,
      netRespite: 0,
      multiplier,
      xpReward: 5,
      summaryText: `Flat 15s close (0.00%) · ${stake} RESPITE wager refunded`,
    };
  }

  const actualDirection: 'bull' | 'bear' = rawDeltaPct > 0 ? 'bull' : 'bear';
  const isWin = input.direction === actualDirection;
  const payoutRespite = isWin ? Math.round(stake * multiplier) : 0;
  const netRespite = payoutRespite - stake;
  const xpReward = isWin ? 25 : 8;
  const signedDelta = `${rawDeltaPct >= 0 ? '+' : ''}${rawDeltaPct.toFixed(4)}%`;

  const summaryText = isWin
    ? `Winning call (${signedDelta}) · Paid ${payoutRespite.toLocaleString()} RESPITE`
    : `Settled ${actualDirection === 'bull' ? 'Bullish (UP)' : 'Bearish (DOWN)'} (${signedDelta}) · -${stake.toLocaleString()} RESPITE`;

  return {
    outcomeStatus: isWin ? 'win' : 'loss',
    isWin,
    actualDirection,
    deltaPct: Number(rawDeltaPct.toFixed(4)),
    stakeRespite: stake,
    payoutRespite,
    netRespite,
    multiplier,
    xpReward,
    summaryText,
  };
}

export function computePoolSafetyHeadlineScore(
  pool?: CoinGeckoPoolSummary | null,
  check?: CoinGeckoFullTokenCheck | null,
): { score: number; label: string; detail: string } {
  const evaluation = evaluateTokenSafety({
    reserveUsd: check?.reserveUsd ?? pool?.reserveUsd ?? null,
    volume24hUsd: check?.volume24hUsd ?? pool?.volume24hUsd ?? null,
    fdvUsd: check?.fdvUsd ?? pool?.fdvUsd ?? null,
    priceChange24h: check?.priceChange24h ?? pool?.priceChange24h ?? null,
    mintAuthority: check?.security?.mintAuthority ?? null,
    freezeAuthority: check?.security?.freezeAuthority ?? null,
    isHoneypot: check?.security?.isHoneypot ?? null,
    top10HoldersPct: check?.security?.top10HoldersPct ?? null,
    poolAgeDays: check?.poolAgeDays ?? pool?.poolAgeDays ?? null,
    gtScore: check?.security?.gtScore ?? null,
  });

  return {
    score: evaluation.score,
    label: evaluation.verdict,
    detail: evaluation.summary,
  };
}
