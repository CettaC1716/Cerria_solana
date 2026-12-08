import type { CityFeedPost } from './cityFeedService';
import type { CerriaLetter } from './supabaseClient';
import { CERRIA_CITY_NAME } from './cerriaBrand';
import { DEFAULT_RESPITE_USD_ANCHOR } from './solanaConfig';
import { isFollowingPlayer, type PlayerSocialGraph } from '../game/cerriaSocialGraph';

/**
 * Pure helpers for the Phone Home dynamic banner and canonical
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

export type PhoneHomeBannerAlertKind = 'letter' | 'mission' | 'following_news';

export interface PhoneHomeBannerAlert {
  kind: PhoneHomeBannerAlertKind;
  badgeLabel: string;
  headline: string;
  subtitle: string;
  targetApp: 'letters' | 'missions' | 'city_feed';
}

/**
 * Picks the most recent City Feed post strictly from accounts the player follows,
 * excluding the player's own posts and posts already seen when opening City Feed.
 */
export function pickLatestFollowedCityFeedPost(params: {
  posts: ReadonlyArray<CityFeedPost>;
  socialGraph: PlayerSocialGraph;
  selfAccountId?: string | null;
  selfDisplayName?: string | null;
  lastSeenAtMs?: number;
}): CityFeedPost | null {
  if (!params.posts.length || params.socialGraph.following.length === 0) {
    return null;
  }
  const selfAccount = (params.selfAccountId ?? '').trim().toLowerCase();
  const selfName = (params.selfDisplayName ?? '').trim().toLowerCase();
  const seenCutoff = params.lastSeenAtMs ?? 0;

  let latest: CityFeedPost | null = null;
  for (const post of params.posts) {
    if (!post || !post.text?.trim()) continue;
    if (seenCutoff > 0 && post.createdAtMs <= seenCutoff) continue;

    const authorId = (post.authorId ?? '').trim().toLowerCase();
    const authorAccount = (post.authorNearAccount ?? '').trim().toLowerCase();
    const authorName = (post.authorName ?? '').trim().toLowerCase();

    const isSelf =
      (selfAccount && (authorAccount === selfAccount || authorId === selfAccount)) ||
      (selfName && authorName === selfName && authorId.startsWith('local-'));
    if (isSelf) continue;

    if (!isFollowingPlayer(params.socialGraph, post.authorNearAccount || post.authorId, post.authorName)) {
      continue;
    }

    if (!latest || post.createdAtMs > latest.createdAtMs) {
      latest = post;
    }
  }
  return latest;
}

/**
 * Resolves the highest-priority dynamic alert for the compact smartphone home banner:
 * 1) Unread official Letter -> opens Inbox (Letters tab)
 * 2) Active / claimable Mission -> opens Missions
 * 3) Unseen post from a followed user -> opens City Feed
 * Returns null when nothing urgent is pending (banner shows compact Live Price ticker).
 */
export function buildPhoneHomeBannerAlert(params: {
  latestUnreadLetter?: Pick<CerriaLetter, 'title' | 'createdAt' | 'isRead'> | null;
  unreadLettersCount?: number;
  activeMissionTitle?: string | null;
  actionableMissionsCount?: number;
  completedMissionsCount?: number;
  totalMissionsCount?: number;
  latestFollowedPost?: Pick<CityFeedPost, 'text' | 'authorName' | 'location' | 'createdAtMs'> | null;
}): PhoneHomeBannerAlert | null {
  const unreadLetters = Math.max(0, Math.floor(params.unreadLettersCount ?? 0));
  const unreadLetter =
    params.latestUnreadLetter && !params.latestUnreadLetter.isRead
      ? params.latestUnreadLetter
      : null;

  if (unreadLetter || unreadLetters > 0) {
    return {
      kind: 'letter',
      badgeLabel: unreadLetters > 1 ? `${unreadLetters} Letters` : 'Letter',
      headline: unreadLetter?.title?.trim() || 'New official city letter',
      subtitle: unreadLetters > 1 ? `${unreadLetters} unread in Inbox · Tap to read` : 'Unread in Inbox · Tap to read',
      targetApp: 'letters',
    };
  }

  const actionableMissions = Math.max(0, Math.floor(params.actionableMissionsCount ?? 0));
  const missionTitle = params.activeMissionTitle?.trim() || '';
  if (missionTitle || actionableMissions > 0) {
    const completed = Math.max(0, Math.floor(params.completedMissionsCount ?? 0));
    const total = Math.max(0, Math.floor(params.totalMissionsCount ?? 0));
    return {
      kind: 'mission',
      badgeLabel: actionableMissions > 0 ? 'Claim' : 'Mission',
      headline:
        missionTitle ||
        (actionableMissions === 1
          ? '1 mission reward ready'
          : `${actionableMissions} mission rewards ready`),
      subtitle:
        actionableMissions > 0
          ? 'Tap to claim reward in Missions'
          : total > 0
            ? `Active mission · ${completed}/${total} done`
            : 'Active mission · Tap to view',
      targetApp: 'missions',
    };
  }

  const followedPost = params.latestFollowedPost ?? null;
  if (followedPost && followedPost.text.trim().length > 0) {
    const author = followedPost.authorName?.trim();
    const loc = followedPost.location?.trim();
    const meta = [author, loc].filter(Boolean).join(' · ');
    return {
      kind: 'following_news',
      badgeLabel: 'Following',
      headline: followedPost.text.trim(),
      subtitle: meta ? `${meta} · City Feed` : 'New from Following · City Feed',
      targetApp: 'city_feed',
    };
  }

  return null;
}
