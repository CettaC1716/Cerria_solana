import type { CityFeedPost } from './cityFeedService';
import type { CerriaLetter } from './supabaseClient';
import { CERRIA_CITY_NAME } from './cerriaBrand';
import { DEFAULT_RESPITE_USD_ANCHOR } from './solanaConfig';

/**
 * Pure helpers for the Phone Home "City News" widget and canonical
 * balance ordering (RESPITE -> SOL -> CERBUCK -> CERCOIN).
 */

export type WalletCurrencyId = 'RESPITE' | 'SOL' | 'CERBUCK' | 'CERCOIN';

export const CANONICAL_BALANCE_ORDER: readonly WalletCurrencyId[] = [
  'RESPITE',
  'SOL',
  'CERBUCK',
  'CERCOIN',
] as const;

export const MASKED_BALANCE_TEXT = '••••';
export const BALANCE_PEEK_DURATION_MS = 10_000;

export interface WalletBalanceRowData {
  id: WalletCurrencyId;
  /** Player-facing currency name (ids stay CERBUCK/CERCOIN internally). */
  label: string;
  formattedAmount: string;
  /** Live CoinGecko USD equivalent shown when balances are unmasked. */
  usdEstimateText?: string;
  /** Secondary balance caption (e.g. USDC balance on the Solana card). */
  subBalanceText?: string;
}

function formatUsdApprox(usd: number): string | undefined {
  if (!Number.isFinite(usd) || usd <= 0) return undefined;
  if (usd < 0.01) return '≈ <$0.01';
  return `≈ $${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildOrderedWalletBalances(params: {
  respiteBalance: number;
  solBalance?: number;
  /** Legacy alias kept optional during test migration. */
  nearBalance?: number;
  usdcBalance?: number;
  solUsdPrice?: number;
  cerbuckBalance: number;
  cercoinBalance?: number;
  includeCercoin?: boolean;
}): WalletBalanceRowData[] {
  const safeRespite = Number.isFinite(params.respiteBalance) ? params.respiteBalance : 0;
  const rawSol = params.solBalance ?? params.nearBalance ?? 0;
  const safeSol = Number.isFinite(rawSol) ? rawSol : 0;
  const safeUsdc = Number.isFinite(params.usdcBalance ?? 0) ? (params.usdcBalance ?? 0) : 0;
  const safeCerbuck = Number.isFinite(params.cerbuckBalance) ? params.cerbuckBalance : 0;
  const safeCercoin = Number.isFinite(params.cercoinBalance ?? 0) ? (params.cercoinBalance ?? 0) : 0;
  const solSpot =
    typeof params.solUsdPrice === 'number' && Number.isFinite(params.solUsdPrice) && params.solUsdPrice > 0
      ? params.solUsdPrice
      : 0;

  const solFormatted =
    safeSol >= 1 ? safeSol.toFixed(2) : Number(safeSol.toFixed(4)).toString();

  const solUsdTotal = (solSpot > 0 ? safeSol * solSpot : 0) + safeUsdc;

  const rows: WalletBalanceRowData[] = [
    {
      id: 'RESPITE',
      label: 'RESPITE',
      formattedAmount: Math.floor(safeRespite).toLocaleString(),
      usdEstimateText: formatUsdApprox(safeRespite * DEFAULT_RESPITE_USD_ANCHOR),
    },
    {
      id: 'SOL',
      label: 'SOL',
      formattedAmount: solFormatted,
      usdEstimateText: formatUsdApprox(solUsdTotal),
      subBalanceText:
        safeUsdc > 0
          ? `+ ${safeUsdc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`
          : undefined,
    },
    {
      id: 'CERBUCK',
      label: 'CerBucks',
      formattedAmount: Math.floor(safeCerbuck).toLocaleString(),
    },
  ];

  if (params.includeCercoin) {
    rows.push({
      id: 'CERCOIN',
      label: 'CerCoins',
      formattedAmount: Math.floor(safeCercoin).toLocaleString(),
    });
  }

  return rows;
}

export interface CityNewsCardSummary {
  headline: string;
  subtitle: string;
  badgeLabel: string;
  targetApp: 'city_feed' | 'letters';
}

export function buildCityNewsCardSummary(params: {
  latestPost?: Pick<CityFeedPost, 'text' | 'authorName' | 'location' | 'createdAtMs'> | null;
  latestUnreadLetter?: Pick<CerriaLetter, 'title' | 'createdAt' | 'isRead'> | null;
  onlinePeersCount?: number;
}): CityNewsCardSummary {
  const post = params.latestPost ?? null;
  const letter =
    params.latestUnreadLetter && !params.latestUnreadLetter.isRead
      ? params.latestUnreadLetter
      : null;

  const letterMs = letter ? Date.parse(letter.createdAt) || 0 : 0;
  const postMs = post ? post.createdAtMs || 0 : 0;

  if (letter && (!post || letterMs >= postMs)) {
    return {
      headline: letter.title.trim() || 'New city letter arrived',
      subtitle: 'Unread letter · Tap to read',
      badgeLabel: 'Letter',
      targetApp: 'letters',
    };
  }

  if (post && post.text.trim().length > 0) {
    const metaParts = [post.authorName?.trim(), post.location?.trim()].filter(Boolean);
    return {
      headline: post.text.trim(),
      subtitle: metaParts.length > 0 ? metaParts.join(' · ') : 'Latest on City Feed',
      badgeLabel: 'Feed',
      targetApp: 'city_feed',
    };
  }

  const peers = Math.max(0, Math.floor(params.onlinePeersCount ?? 0));
  return {
    headline: peers > 0 ? `${peers} neighbors out in ${CERRIA_CITY_NAME}` : `${CERRIA_CITY_NAME} City Pulse`,
    subtitle: 'Tap to open City Feed',
    badgeLabel: 'Live',
    targetApp: 'city_feed',
  };
}
