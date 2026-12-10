export const SOLANA_BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaMintAddress(value: string | null | undefined): value is string {
  return typeof value === 'string' && SOLANA_BASE58_REGEX.test(value.trim());
}

export interface CoinGeckoPopularSolanaToken {
  id: string;
  symbol: string;
  name: string;
  mint: string;
}

export const SOLANA_POPULAR_TOKENS: readonly CoinGeckoPopularSolanaToken[] = [
  {
    id: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    mint: 'So11111111111111111111111111111111111111112',
  },
  {
    id: 'usd-coin',
    symbol: 'USDC',
    name: 'USD Coin',
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  },
  {
    id: 'jupiter-exchange-solana',
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  },
  {
    id: 'bonk',
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  {
    id: 'dogwifcoin',
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  },
  {
    id: 'jito-governance-token',
    symbol: 'JTO',
    name: 'Jito',
    mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  },
] as const;

export interface CoinGeckoMarketToken {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price: number;
  market_cap?: number;
  total_volume?: number;
  price_change_percentage_24h: number | null;
  sparkline_in_7d?: {
    price: number[];
  };
}

export interface CoinGeckoSolanaTokenCheck {
  address: string;
  name: string;
  symbol: string;
  priceUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  priceChange24h: number | null;
  imageUrl?: string | null;
  topPoolAddress?: string | null;
  poolAgeDays?: number | null;
}

export type CoinGeckoSimplePriceMap = Record<
  string,
  {
    usd?: number;
    usd_24h_change?: number;
    [key: string]: number | undefined;
  }
>;

export interface CoinGeckoTokenPriceEntry {
  address: string;
  priceUsd: number | null;
  priceChange24h: number | null;
}

export interface CoinGeckoPoolSummary {
  address: string;
  name: string;
  dexId: string | null;
  baseTokenAddress: string | null;
  baseTokenSymbol: string | null;
  baseTokenName: string | null;
  baseTokenImageUrl: string | null;
  quoteTokenAddress: string | null;
  quoteTokenSymbol: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  priceChange5m: number | null;
  priceChange1h: number | null;
  priceChange6h: number | null;
  priceChange24h: number | null;
  buys24h: number | null;
  sells24h: number | null;
  poolCreatedAt: string | null;
  poolAgeDays: number | null;
}

export interface CoinGeckoHolderDistribution {
  top10: number | null;
  next11To20: number | null;
  next21To40: number | null;
  rest: number | null;
}

export interface CoinGeckoTokenSecurityInfo {
  address: string;
  gtScore: number | null;
  gtScoreDetails: Record<string, number> | null;
  mintAuthority: string | boolean | null;
  freezeAuthority: string | boolean | null;
  isHoneypot: boolean | null;
  developerHoldingPct: number | null;
  top10HoldersPct: number | null;
  holdersCount: number | null;
  holderDistribution: CoinGeckoHolderDistribution | null;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  websites: string[];
  description: string | null;
}

export interface CoinGeckoTopHolderEntry {
  rank: number;
  address: string;
  label: string | null;
  amount: number | null;
  percentage: number | null;
  valueUsd: number | null;
}

export interface CoinGeckoTopHoldersResponse {
  address: string;
  available: boolean;
  degraded: boolean;
  tier?: string;
  reason?: string;
  message?: string;
  holders: CoinGeckoTopHolderEntry[];
  stale: boolean;
}

export interface CoinGeckoTokenDetail extends CoinGeckoSolanaTokenCheck {
  marketCapUsd: number | null;
  decimals: number | null;
  coingeckoCoinId: string | null;
  topPools: CoinGeckoPoolSummary[];
  stale: boolean;
}

export interface CoinGeckoFullTokenCheck extends CoinGeckoTokenDetail {
  security: CoinGeckoTokenSecurityInfo | null;
  topHolders: CoinGeckoTopHolderEntry[];
  topHoldersAvailable: boolean;
  topHoldersReason?: string;
  tier?: string;
}

export type CoinGeckoOhlcvTimeframe = 'minute' | 'hour' | 'day';

export interface CoinGeckoOhlcvCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CoinGeckoOhlcvResponse {
  candles: CoinGeckoOhlcvCandle[];
  poolAddress: string | null;
  resolutionMode: 'pool_direct' | 'pool_from_top_pools' | 'token_pro_direct' | 'unknown';
  timeframe: CoinGeckoOhlcvTimeframe;
  aggregate: number;
  stale: boolean;
  tier?: string;
}

export interface CoinGeckoPoolTrade {
  id: string;
  txHash: string;
  blockTimestamp: string;
  kind: 'buy' | 'sell';
  volumeUsd: number | null;
  priceUsd: number | null;
  fromTokenAmount: number | null;
  toTokenAmount: number | null;
  txFromAddress: string | null;
}

export interface CoinGeckoPoolTradesResponse {
  poolAddress: string | null;
  trades: CoinGeckoPoolTrade[];
  buyCount: number;
  sellCount: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  buyPressurePct: number;
  stale: boolean;
}

export interface SolanaMarketMood {
  label: 'Moving Up' | 'Calm' | 'Busy Day' | 'Cooling Down';
  avgChange24h: number;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}

interface ClientCacheEntry<T> {
  ts: number;
  ttlMs: number;
  data: T;
}

const clientCache = new Map<string, ClientCacheEntry<unknown>>();
const clientInFlight = new Map<string, Promise<unknown>>();

export function clearCoinGeckoClientCache(): void {
  clientCache.clear();
  clientInFlight.clear();
}

function getCachedValue<T>(key: string): T | null {
  const entry = clientCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts < entry.ttlMs) {
    return entry.data as T;
  }
  clientCache.delete(key);
  return null;
}

async function cachedRequest<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = getCachedValue<T>(key);
  if (hit !== null) {
    return hit;
  }
  const existing = clientInFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = loader()
    .then((data) => {
      clientCache.set(key, { ts: Date.now(), ttlMs, data });
      return data;
    })
    .finally(() => {
      clientInFlight.delete(key);
    });

  clientInFlight.set(key, promise);
  return promise;
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toOptionalBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    if (clean === 'yes' || clean === 'true') return true;
    if (clean === 'no' || clean === 'false') return false;
  }
  return null;
}

function stripSolanaPrefix(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const clean = id.replace(/^solana_/, '').trim();
  return SOLANA_BASE58_REGEX.test(clean) ? clean : null;
}

function computePoolAgeDays(createdAtIso: string | null | undefined): number | null {
  if (!createdAtIso) return null;
  const ts = Date.parse(createdAtIso);
  if (!Number.isFinite(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  return Math.round((diffMs / 86_400_000) * 10) / 10;
}

function parsePoolItem(
  item: Record<string, unknown>,
  includedTokensById: Map<string, Record<string, unknown>>,
): CoinGeckoPoolSummary | null {
  const attrs = (item.attributes ?? {}) as Record<string, unknown>;
  const rels = (item.relationships ?? {}) as Record<string, { data?: { id?: string } }>;
  const poolAddress =
    (typeof attrs.address === 'string' && SOLANA_BASE58_REGEX.test(attrs.address.trim())
      ? attrs.address.trim()
      : stripSolanaPrefix(item.id)) ?? null;
  if (!poolAddress) return null;

  const baseTokenId = rels.base_token?.data?.id;
  const quoteTokenId = rels.quote_token?.data?.id;
  const baseTokenObj = baseTokenId ? includedTokensById.get(baseTokenId) : undefined;
  const quoteTokenObj = quoteTokenId ? includedTokensById.get(quoteTokenId) : undefined;
  const baseAttrs = (baseTokenObj?.attributes ?? {}) as Record<string, unknown>;
  const quoteAttrs = (quoteTokenObj?.attributes ?? {}) as Record<string, unknown>;

  const priceChanges = (attrs.price_change_percentage ?? {}) as Record<string, unknown>;
  const volumes = (attrs.volume_usd ?? {}) as Record<string, unknown>;
  const txns24h = ((attrs.transactions as Record<string, unknown> | undefined)?.h24 ?? {}) as Record<
    string,
    unknown
  >;

  const name = typeof attrs.name === 'string' && attrs.name.trim() ? attrs.name.trim() : 'Solana Pool';
  const nameParts = name.split('/').map((s) => s.trim());
  const poolCreatedAt = typeof attrs.pool_created_at === 'string' ? attrs.pool_created_at : null;

  return {
    address: poolAddress,
    name,
    dexId: rels.dex?.data?.id ?? null,
    baseTokenAddress:
      (typeof baseAttrs.address === 'string' ? baseAttrs.address.trim() : null) ??
      stripSolanaPrefix(baseTokenId),
    baseTokenSymbol:
      (typeof baseAttrs.symbol === 'string' && baseAttrs.symbol.trim()
        ? baseAttrs.symbol.trim().toUpperCase()
        : nameParts[0] || null),
    baseTokenName:
      typeof baseAttrs.name === 'string' && baseAttrs.name.trim() ? baseAttrs.name.trim() : null,
    baseTokenImageUrl:
      typeof baseAttrs.image_url === 'string' && baseAttrs.image_url.trim()
        ? baseAttrs.image_url.trim()
        : null,
    quoteTokenAddress:
      (typeof quoteAttrs.address === 'string' ? quoteAttrs.address.trim() : null) ??
      stripSolanaPrefix(quoteTokenId),
    quoteTokenSymbol:
      (typeof quoteAttrs.symbol === 'string' && quoteAttrs.symbol.trim()
        ? quoteAttrs.symbol.trim().toUpperCase()
        : nameParts[1] || null),
    priceUsd: toFiniteNumber(attrs.base_token_price_usd),
    fdvUsd: toFiniteNumber(attrs.fdv_usd),
    reserveUsd: toFiniteNumber(attrs.reserve_in_usd),
    volume24hUsd: toFiniteNumber(volumes.h24),
    priceChange5m: toFiniteNumber(priceChanges.m5),
    priceChange1h: toFiniteNumber(priceChanges.h1),
    priceChange6h: toFiniteNumber(priceChanges.h6),
    priceChange24h: toFiniteNumber(priceChanges.h24),
    buys24h: toFiniteNumber(txns24h.buys),
    sells24h: toFiniteNumber(txns24h.sells),
    poolCreatedAt,
    poolAgeDays: computePoolAgeDays(poolCreatedAt),
  };
}

function parsePoolsListPayload(payload: unknown): CoinGeckoPoolSummary[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as {
    data?: Array<Record<string, unknown>>;
    included?: Array<Record<string, unknown>>;
  };
  const includedTokens = new Map<string, Record<string, unknown>>();
  if (Array.isArray(root.included)) {
    for (const inc of root.included) {
      if (inc && inc.type === 'token' && typeof inc.id === 'string') {
        includedTokens.set(inc.id, inc);
      }
    }
  }
  const items = Array.isArray(root.data) ? root.data : [];
  const pools: CoinGeckoPoolSummary[] = [];
  for (const item of items) {
    const parsed = parsePoolItem(item, includedTokens);
    if (parsed) pools.push(parsed);
  }
  return pools;
}

export function parseTokenDetailPayload(
  address: string,
  payload: unknown,
  stale = false,
): CoinGeckoTokenDetail {
  const root = (payload ?? {}) as {
    data?: {
      id?: string;
      attributes?: Record<string, unknown>;
      relationships?: { top_pools?: { data?: Array<{ id?: string }> } };
    };
    included?: Array<Record<string, unknown>>;
  };
  const attrs = root.data?.attributes ?? {};
  const includedTokens = new Map<string, Record<string, unknown>>();
  const topPools: CoinGeckoPoolSummary[] = [];

  if (Array.isArray(root.included)) {
    for (const inc of root.included) {
      if (inc?.type === 'token' && typeof inc.id === 'string') {
        includedTokens.set(inc.id, inc);
      }
    }
    for (const inc of root.included) {
      if (inc?.type === 'pool') {
        const parsedPool = parsePoolItem(inc, includedTokens);
        if (parsedPool) topPools.push(parsedPool);
      }
    }
  }

  const isWsolMint = address === 'So11111111111111111111111111111111111111112';
  const relTopPoolId = root.data?.relationships?.top_pools?.data?.[0]?.id;
  const baseMatchedPool = topPools.find((p) => p.baseTokenAddress === address);
  const usdcBaseMatchedPool = topPools.find(
    (p) =>
      p.baseTokenAddress === address &&
      p.quoteTokenAddress === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  );
  const primaryPool =
    usdcBaseMatchedPool ?? baseMatchedPool ?? (isWsolMint ? undefined : topPools[0]);
  const topPoolAddress =
    primaryPool?.address ??
    (isWsolMint && topPools.length > 0
      ? 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'
      : stripSolanaPrefix(relTopPoolId)) ??
    null;

  const volumeObj = (attrs.volume_usd ?? {}) as Record<string, unknown>;
  const changeObj = (attrs.price_change_percentage ?? {}) as Record<string, unknown>;

  return {
    address,
    name: typeof attrs.name === 'string' && attrs.name.trim() ? attrs.name.trim() : 'Unknown Token',
    symbol:
      typeof attrs.symbol === 'string' && attrs.symbol.trim()
        ? attrs.symbol.trim().toUpperCase()
        : 'TOKEN',
    priceUsd: toFiniteNumber(attrs.price_usd) ?? primaryPool?.priceUsd ?? null,
    fdvUsd: toFiniteNumber(attrs.fdv_usd) ?? primaryPool?.fdvUsd ?? null,
    marketCapUsd: toFiniteNumber(attrs.market_cap_usd),
    volume24hUsd: toFiniteNumber(volumeObj.h24) ?? primaryPool?.volume24hUsd ?? null,
    reserveUsd: primaryPool?.reserveUsd ?? toFiniteNumber(attrs.total_reserve_in_usd) ?? null,
    priceChange24h: toFiniteNumber(changeObj.h24) ?? primaryPool?.priceChange24h ?? null,
    imageUrl:
      typeof attrs.image_url === 'string' && attrs.image_url.trim() ? attrs.image_url.trim() : null,
    decimals: toFiniteNumber(attrs.decimals),
    coingeckoCoinId:
      typeof attrs.coingecko_coin_id === 'string' && attrs.coingecko_coin_id.trim()
        ? attrs.coingecko_coin_id.trim()
        : null,
    topPoolAddress,
    topPools,
    poolAgeDays: primaryPool?.poolAgeDays ?? null,
    stale,
  };
}

export function parseTokenSecurityInfoPayload(
  address: string,
  payload: unknown,
): CoinGeckoTokenSecurityInfo | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as { data?: { attributes?: Record<string, unknown> } };
  const attrs = root.data?.attributes;
  if (!attrs || typeof attrs !== 'object') return null;

  const holdersObj = (attrs.holders ?? {}) as {
    count?: unknown;
    distribution_percentage?: Record<string, unknown>;
  };
  const dist = holdersObj.distribution_percentage ?? {};
  const top10 = toFiniteNumber(dist.top_10);
  const next11To20 = toFiniteNumber(dist['11_20'] ?? dist['11_30']);
  const next21To40 = toFiniteNumber(dist['21_40'] ?? dist['31_50']);
  const rest = toFiniteNumber(dist.rest);

  const hasDist = top10 !== null || next11To20 !== null || next21To40 !== null || rest !== null;

  const gtScoreDetailsRaw = attrs.gt_score_details as Record<string, unknown> | undefined;
  let gtScoreDetails: Record<string, number> | null = null;
  if (gtScoreDetailsRaw && typeof gtScoreDetailsRaw === 'object') {
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(gtScoreDetailsRaw)) {
      const n = toFiniteNumber(v);
      if (n !== null) cleaned[k] = n;
    }
    if (Object.keys(cleaned).length > 0) gtScoreDetails = cleaned;
  }

  const normalizeAuthority = (raw: unknown): string | boolean | null => {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      return trimmed;
    }
    return null;
  };

  return {
    address,
    gtScore: toFiniteNumber(attrs.gt_score),
    gtScoreDetails,
    mintAuthority: normalizeAuthority(attrs.mint_authority),
    freezeAuthority: normalizeAuthority(attrs.freeze_authority),
    isHoneypot: toOptionalBoolean(attrs.is_honeypot),
    developerHoldingPct: toFiniteNumber(
      attrs.developer_holding_percentage ?? attrs.dev_holding_percentage,
    ),
    top10HoldersPct: top10,
    holdersCount: toFiniteNumber(holdersObj.count),
    holderDistribution: hasDist
      ? { top10, next11To20, next21To40, rest }
      : null,
    imageUrl:
      typeof attrs.image_url === 'string' && attrs.image_url.trim() ? attrs.image_url.trim() : null,
    coingeckoCoinId:
      typeof attrs.coingecko_coin_id === 'string' && attrs.coingecko_coin_id.trim()
        ? attrs.coingecko_coin_id.trim()
        : null,
    websites: Array.isArray(attrs.websites)
      ? attrs.websites.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
      : [],
    description:
      typeof attrs.description === 'string' && attrs.description.trim()
        ? attrs.description.trim()
        : null,
  };
}

function parseTopHoldersList(payload: unknown): CoinGeckoTopHolderEntry[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as {
    data?: {
      attributes?: {
        holders?: Array<Record<string, unknown>>;
      };
    };
  };
  const list = root.data?.attributes?.holders;
  if (!Array.isArray(list)) return [];
  return list
    .map((entry, idx) => ({
      rank: toFiniteNumber(entry.rank) ?? idx + 1,
      address: typeof entry.address === 'string' ? entry.address.trim() : '',
      label: typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim() : null,
      amount: toFiniteNumber(entry.amount),
      percentage: toFiniteNumber(entry.percentage),
      valueUsd: toFiniteNumber(entry.value),
    }))
    .filter((entry) => entry.address.length > 0);
}

const GECKOTERMINAL_PUBLIC_BASE = 'https://api.geckoterminal.com/api/v2';

function shouldFallbackToGeckoTerminal(status: number, json: Record<string, unknown> | null): boolean {
  if (status === 0 || status >= 500) return true;
  const errStr = typeof json?.error === 'string' ? json.error : '';
  return /fetch failed|ECONN|ETIMEDOUT|certificate|unable to get local issuer/i.test(errStr);
}

async function fetchDirectGeckoTerminal(path: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${GECKOTERMINAL_PUBLIC_BASE}${path}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchProxyJson(path: string): Promise<{
  ok: boolean;
  status: number;
  json: Record<string, unknown> | null;
}> {
  try {
    const res = await fetch(path, { headers: { Accept: 'application/json' } });
    let json: Record<string, unknown> | null = null;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      json: { error: err instanceof Error ? err.message : 'Network error' },
    };
  }
}

/**
 * Fetches live Solana ecosystem markets (SOL, USDC, JUP, BONK, WIF, JTO)
 * with 7d sparklines and 24h percentage change.
 * Backward-compatible with existing SmartphoneOsModal & DexMarketplaceModal callers.
 */
export async function fetchSolanaEcosystemMarkets(
  ids?: string[],
): Promise<CoinGeckoMarketToken[]> {
  const cleanIds = ids?.map((id) => id.trim().toLowerCase()).filter(Boolean) ?? [];
  const idsQuery = cleanIds.length > 0 ? `&ids=${encodeURIComponent(cleanIds.join(','))}` : '';
  const cacheKey = `markets:${cleanIds.join(',') || 'default'}`;

  return cachedRequest(cacheKey, 45_000, async () => {
    try {
      const { ok, status, json } = await fetchProxyJson(`/api/coingecko?action=markets${idsQuery}`);
      if (ok && Array.isArray(json?.data) && json.data.length > 0) {
        return json.data as CoinGeckoMarketToken[];
      }
      if (!shouldFallbackToGeckoTerminal(status, json)) {
        throw new Error(
          typeof json?.error === 'string' && json.error
            ? json.error
            : `CoinGecko markets error (${status})`,
        );
      }
    } catch (err) {
      if (err instanceof Error && /CoinGecko|rate limit|429|400/i.test(err.message)) {
        throw err;
      }
      // Fallback to direct public CoinGecko endpoint when running without /api middleware
    }

    const fallbackIds =
      cleanIds.length > 0
        ? cleanIds.join(',')
        : 'solana,usd-coin,jupiter-exchange-solana,bonk,dogwifcoin,jito-governance-token';
    const fallbackUrl =
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd` +
      `&ids=${encodeURIComponent(fallbackIds)}` +
      `&order=market_cap_desc&per_page=10&page=1&sparkline=true&price_change_percentage=24h`;

    const direct = await fetch(fallbackUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!direct.ok) {
      throw new Error(`CoinGecko API error (${direct.status})`);
    }
    return (await direct.json()) as CoinGeckoMarketToken[];
  });
}

/**
 * Fetches lightweight spot USD prices + 24h changes (default: solana, usd-coin).
 */
export async function fetchSolanaSimplePrices(
  ids: string[] = ['solana', 'usd-coin'],
  vsCurrencies: string[] = ['usd'],
): Promise<CoinGeckoSimplePriceMap> {
  const cleanIds = ids.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const cleanVs = vsCurrencies.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const cacheKey = `simple_price:${cleanIds.join(',')}:${cleanVs.join(',')}`;

  return cachedRequest(cacheKey, 20_000, async () => {
    const query =
      `/api/coingecko?action=simple_price` +
      `&ids=${encodeURIComponent(cleanIds.join(','))}` +
      `&vs_currencies=${encodeURIComponent(cleanVs.join(','))}`;

    try {
      const { ok, status, json } = await fetchProxyJson(query);
      if (ok && json?.data && typeof json.data === 'object') {
        return json.data as CoinGeckoSimplePriceMap;
      }
      if (!shouldFallbackToGeckoTerminal(status, json)) {
        throw new Error(
          typeof json?.error === 'string' && json.error
            ? json.error
            : `CoinGecko simple_price error (${status})`,
        );
      }
    } catch (err) {
      if (err instanceof Error && /CoinGecko|rate limit|429|400/i.test(err.message)) {
        throw err;
      }
      // Fallback for static preview without /api
    }

    const fallbackUrl =
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(cleanIds.join(','))}` +
      `&vs_currencies=${encodeURIComponent(cleanVs.join(','))}&include_24hr_change=true`;
    const direct = await fetch(fallbackUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!direct.ok) {
      throw new Error(`CoinGecko simple_price error (${direct.status})`);
    }
    return (await direct.json()) as CoinGeckoSimplePriceMap;
  });
}

/**
 * Fetches on-chain USD prices for up to 100 Solana SPL token mint addresses.
 */
export async function fetchSolanaTokenPrices(
  addresses: string[],
): Promise<Record<string, CoinGeckoTokenPriceEntry>> {
  const cleanAddresses = Array.from(new Set(addresses.map((a) => a.trim()).filter(Boolean)));
  if (cleanAddresses.length === 0 || cleanAddresses.length > 100) {
    throw new Error('Provide between 1 and 100 valid Solana token mint addresses');
  }
  for (const addr of cleanAddresses) {
    if (!SOLANA_BASE58_REGEX.test(addr)) {
      throw new Error(`Invalid Solana token mint address: ${addr}`);
    }
  }

  const joined = cleanAddresses.join(',');
  return cachedRequest(`token_prices:${joined}`, 20_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=token_prices&addresses=${encodeURIComponent(joined)}`,
    );
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `CoinGecko token_prices error (${status})`,
      );
    }

    const attrs = (
      (json.data as { data?: { attributes?: Record<string, unknown> } }).data?.attributes ?? {}
    ) as {
      token_prices?: Record<string, string | number | null>;
      h24_price_change_percentage?: Record<string, string | number | null>;
    };

    const priceMap = attrs.token_prices ?? {};
    const changeMap = attrs.h24_price_change_percentage ?? {};
    const out: Record<string, CoinGeckoTokenPriceEntry> = {};

    for (const addr of cleanAddresses) {
      out[addr] = {
        address: addr,
        priceUsd: toFiniteNumber(priceMap[addr]),
        priceChange24h: toFiniteNumber(changeMap[addr]),
      };
    }
    return out;
  });
}

/**
 * Fetches Solana token detail with top liquidity pools (`?include=top_pools`).
 */
export async function fetchSolanaTokenDetail(address: string): Promise<CoinGeckoTokenDetail> {
  const clean = address.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana token mint address');
  }

  return cachedRequest(`token:${clean}`, 30_000, async () => {
    let payload: unknown = null;
    let stale = false;
    try {
      const { ok, status, json } = await fetchProxyJson(
        `/api/coingecko?action=token&address=${encodeURIComponent(clean)}`,
      );
      if (ok && json?.data) {
        payload = json.data;
        stale = Boolean(json.stale);
      } else if (!shouldFallbackToGeckoTerminal(status, json)) {
        throw new Error(
          typeof json?.error === 'string' && json.error
            ? json.error
            : `Token lookup error (${status})`,
        );
      }
    } catch (err) {
      if (err instanceof Error && /Token lookup|CoinGecko|rate limit|429|400/i.test(err.message)) {
        throw err;
      }
      // Fallback below
    }

    if (!payload) {
      const direct = await fetch(
        `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${encodeURIComponent(clean)}?include=top_pools`,
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) },
      );
      if (!direct.ok) {
        throw new Error(`Token not found on CoinGecko (${direct.status})`);
      }
      payload = await direct.json();
    }

    return parseTokenDetailPayload(clean, payload, stale);
  });
}

/**
 * Backward-compatible quick Solana token check by mint address.
 */
export async function checkSolanaTokenByAddress(
  address: string,
): Promise<CoinGeckoSolanaTokenCheck> {
  const detail = await fetchSolanaTokenDetail(address);
  return {
    address: detail.address,
    name: detail.name,
    symbol: detail.symbol,
    priceUsd: detail.priceUsd,
    fdvUsd: detail.fdvUsd,
    volume24hUsd: detail.volume24hUsd,
    reserveUsd: detail.reserveUsd,
    priceChange24h: detail.priceChange24h,
    imageUrl: detail.imageUrl,
    topPoolAddress: detail.topPoolAddress,
    poolAgeDays: detail.poolAgeDays,
  };
}

/**
 * Fetches Solana token on-chain security & metadata (`gt_score`, authorities, holder spread).
 */
export async function fetchSolanaTokenInfo(
  address: string,
): Promise<CoinGeckoTokenSecurityInfo | null> {
  const clean = address.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana token mint address');
  }

  return cachedRequest(`token_info:${clean}`, 120_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=token_info&address=${encodeURIComponent(clean)}`,
    );
    if (!ok) {
      if (status === 404) return null;
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko token_info error (${status})`,
      );
    }
    return parseTokenSecurityInfoPayload(clean, json?.data);
  });
}

/**
 * Combined server-side Pre-Swap Token Check in 1 HTTP round-trip:
 * token stats + top pools + security metadata + optional Pro top holders.
 */
export async function fetchSolanaTokenCheck(address: string): Promise<CoinGeckoFullTokenCheck> {
  const clean = address.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana token mint address');
  }

  return cachedRequest(`token_check:${clean}`, 30_000, async () => {
    let { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=token_check&address=${encodeURIComponent(clean)}`,
    );
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      const [tokenGt, infoGt] = await Promise.all([
        fetchDirectGeckoTerminal(
          `/networks/solana/tokens/${encodeURIComponent(clean)}?include=top_pools`,
        ),
        fetchDirectGeckoTerminal(`/networks/solana/tokens/${encodeURIComponent(clean)}/info`),
      ]);
      if (tokenGt) {
        const includedPools = Array.isArray(tokenGt.included)
          ? (tokenGt.included as Array<{
              id?: string;
              type?: string;
              attributes?: { address?: string };
              relationships?: { base_token?: { data?: { id?: string } } };
            }>)
          : [];
        const firstPool =
          includedPools.find(
            (p) => p?.type === 'pool' && p.relationships?.base_token?.data?.id === `solana_${clean}`,
          ) ?? includedPools.find((p) => p?.type === 'pool');
        const topPoolAddr =
          firstPool?.attributes?.address ||
          (typeof firstPool?.id === 'string' ? firstPool.id.replace(/^solana_/, '') : null) ||
          null;
        ok = true;
        status = 200;
        json = {
          data: {
            topPoolAddress: topPoolAddr,
            token: tokenGt,
            info: infoGt,
            topHolders: null,
            topHoldersMeta: { available: false, reason: 'pro_only' },
          },
          tier: 'geckoterminal_public',
        };
      }
    }
    if (!ok || !json?.data || typeof json.data !== 'object') {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `CoinGecko token_check error (${status})`,
      );
    }

    const bundle = json.data as {
      topPoolAddress?: string | null;
      token?: unknown;
      info?: unknown;
      topHolders?: unknown;
      topHoldersMeta?: { available?: boolean; reason?: string };
    };

    const detail = parseTokenDetailPayload(clean, bundle.token, Boolean(json.stale));
    const security = parseTokenSecurityInfoPayload(clean, bundle.info);
    const topHolders = parseTopHoldersList(bundle.topHolders);

    return {
      ...detail,
      imageUrl: detail.imageUrl ?? security?.imageUrl ?? null,
      coingeckoCoinId: detail.coingeckoCoinId ?? security?.coingeckoCoinId ?? null,
      topPoolAddress: bundle.topPoolAddress ?? detail.topPoolAddress ?? null,
      security,
      topHolders,
      topHoldersAvailable: Boolean(bundle.topHoldersMeta?.available),
      topHoldersReason: bundle.topHoldersMeta?.reason,
      tier: typeof json.tier === 'string' ? json.tier : undefined,
    };
  });
}

/**
 * Fetches OHLCV candlestick data via `/api/coingecko?action=ohlcv`.
 * On Demo tier, the proxy automatically resolves `top_pools[0]` and fetches pool-level OHLCV.
 */
export async function fetchSolanaOhlcv(params: {
  pool?: string;
  address?: string;
  timeframe?: CoinGeckoOhlcvTimeframe;
  aggregate?: number;
  limit?: number;
  currency?: 'usd' | 'token';
  token?: 'base' | 'quote';
}): Promise<CoinGeckoOhlcvResponse> {
  const pool = params.pool?.trim() || '';
  const address = params.address?.trim() || '';

  if (!pool && !address) {
    throw new Error('Provide a valid Solana pool or token address for OHLCV');
  }
  if (pool && !SOLANA_BASE58_REGEX.test(pool)) {
    throw new Error('Invalid Solana pool address');
  }
  if (address && !SOLANA_BASE58_REGEX.test(address)) {
    throw new Error('Invalid Solana token mint address');
  }

  const timeframe: CoinGeckoOhlcvTimeframe = params.timeframe ?? 'hour';
  const aggregate = params.aggregate ?? (timeframe === 'minute' ? 15 : 1);
  const limit = Math.max(1, Math.min(1000, Math.round(params.limit ?? 100)));
  const currency = params.currency === 'token' ? 'token' : 'usd';
  const tokenSide = params.token === 'quote' ? 'quote' : 'base';

  const qs = new URLSearchParams({
    action: 'ohlcv',
    timeframe,
    aggregate: String(aggregate),
    limit: String(limit),
    currency,
    token: tokenSide,
  });
  if (pool) qs.set('pool', pool);
  if (address) qs.set('address', address);

  const cacheKey = `ohlcv:${qs.toString()}`;
  return cachedRequest(cacheKey, 30_000, async () => {
    let { ok, status, json } = await fetchProxyJson(`/api/coingecko?${qs.toString()}`);
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      let resolvedPool = pool;
      let resolutionMode = pool ? 'pool_direct' : 'unknown';
      if (!resolvedPool && address) {
        const tokenGt = await fetchDirectGeckoTerminal(
          `/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`,
        );
        const includedPools = Array.isArray(tokenGt?.included)
          ? (tokenGt.included as Array<{
              id?: string;
              type?: string;
              attributes?: { address?: string };
              relationships?: { base_token?: { data?: { id?: string } } };
            }>)
          : [];
        const firstPool =
          includedPools.find(
            (p) =>
              p?.type === 'pool' && p.relationships?.base_token?.data?.id === `solana_${address}`,
          ) ?? includedPools.find((p) => p?.type === 'pool');
        resolvedPool =
          firstPool?.attributes?.address ||
          (typeof firstPool?.id === 'string' ? firstPool.id.replace(/^solana_/, '') : '') ||
          '';
        if (resolvedPool) resolutionMode = 'pool_from_top_pools';
      }
      if (resolvedPool) {
        const ohlcvGt = await fetchDirectGeckoTerminal(
          `/networks/solana/pools/${encodeURIComponent(resolvedPool)}/ohlcv/${encodeURIComponent(timeframe)}?aggregate=${aggregate}&limit=${limit}&currency=${currency}&token=${tokenSide}`,
        );
        if (ohlcvGt) {
          ok = true;
          status = 200;
          json = {
            data: ohlcvGt,
            resolvedPoolAddress: resolvedPool,
            resolutionMode,
            tier: 'geckoterminal_public',
          };
        }
      }
    }
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko ohlcv error (${status})`,
      );
    }

    const dataContainer = json.data as {
      data?: { attributes?: { ohlcv_list?: unknown[][] } };
      attributes?: { ohlcv_list?: unknown[][] };
    };
    const rawList = (dataContainer.data?.attributes?.ohlcv_list ??
      dataContainer.attributes?.ohlcv_list ??
      []) as unknown[][];

    const candles: CoinGeckoOhlcvCandle[] = [];
    for (const row of rawList) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const timestamp = toFiniteNumber(row[0]);
      const open = toFiniteNumber(row[1]);
      const high = toFiniteNumber(row[2]);
      const low = toFiniteNumber(row[3]);
      const close = toFiniteNumber(row[4]);
      const volume = toFiniteNumber(row[5]);
      if (
        timestamp !== null &&
        open !== null &&
        high !== null &&
        low !== null &&
        close !== null &&
        volume !== null
      ) {
        candles.push({ timestamp, open, high, low, close, volume });
      }
    }

    candles.sort((a, b) => a.timestamp - b.timestamp);

    const modeRaw = json.resolutionMode;
    const resolutionMode =
      modeRaw === 'pool_direct' ||
      modeRaw === 'pool_from_top_pools' ||
      modeRaw === 'token_pro_direct'
        ? modeRaw
        : 'unknown';

    return {
      candles,
      poolAddress:
        typeof json.resolvedPoolAddress === 'string' ? json.resolvedPoolAddress : pool || null,
      resolutionMode,
      timeframe,
      aggregate,
      stale: Boolean(json.stale),
      tier: typeof json.tier === 'string' ? json.tier : undefined,
    };
  });
}

/**
 * Fetches recent live swaps for a Solana pool (or resolves top pool from token mint)
 * and computes buy/sell pressure metrics.
 */
export async function fetchSolanaPoolTrades(
  poolOrAddress: string,
  options: { isTokenAddress?: boolean; minVolumeUsd?: number } = {},
): Promise<CoinGeckoPoolTradesResponse> {
  const clean = poolOrAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana pool or token address');
  }

  const qs = new URLSearchParams({ action: 'pool_trades' });
  if (options.isTokenAddress) {
    qs.set('address', clean);
  } else {
    qs.set('pool', clean);
  }
  if (typeof options.minVolumeUsd === 'number' && options.minVolumeUsd > 0) {
    qs.set('trade_volume_in_usd_greater_than', String(options.minVolumeUsd));
  }

  return cachedRequest(`pool_trades:${qs.toString()}`, 15_000, async () => {
    let { ok, status, json } = await fetchProxyJson(`/api/coingecko?${qs.toString()}`);
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      let resolvedPool = options.isTokenAddress ? '' : clean;
      if (!resolvedPool && options.isTokenAddress) {
        const tokenGt = await fetchDirectGeckoTerminal(
          `/networks/solana/tokens/${encodeURIComponent(clean)}?include=top_pools`,
        );
        const includedPools = Array.isArray(tokenGt?.included)
          ? (tokenGt.included as Array<{
              id?: string;
              type?: string;
              attributes?: { address?: string };
              relationships?: { base_token?: { data?: { id?: string } } };
            }>)
          : [];
        const firstPool =
          includedPools.find(
            (p) => p?.type === 'pool' && p.relationships?.base_token?.data?.id === `solana_${clean}`,
          ) ?? includedPools.find((p) => p?.type === 'pool');
        resolvedPool =
          firstPool?.attributes?.address ||
          (typeof firstPool?.id === 'string' ? firstPool.id.replace(/^solana_/, '') : '') ||
          '';
      }
      if (resolvedPool) {
        const minVol =
          typeof options.minVolumeUsd === 'number' && options.minVolumeUsd > 0
            ? `?trade_volume_in_usd_greater_than=${encodeURIComponent(String(options.minVolumeUsd))}`
            : '';
        const tradesGt = await fetchDirectGeckoTerminal(
          `/networks/solana/pools/${encodeURIComponent(resolvedPool)}/trades${minVol}`,
        );
        if (tradesGt) {
          ok = true;
          status = 200;
          json = { data: tradesGt, resolvedPoolAddress: resolvedPool };
        }
      }
    }
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko pool_trades error (${status})`,
      );
    }

    const items = Array.isArray((json.data as { data?: unknown[] }).data)
      ? ((json.data as { data: Array<Record<string, unknown>> }).data ?? [])
      : [];

    const trades: CoinGeckoPoolTrade[] = [];
    let buyCount = 0;
    let sellCount = 0;
    let buyVolumeUsd = 0;
    let sellVolumeUsd = 0;

    for (const item of items) {
      const attrs = (item.attributes ?? {}) as Record<string, unknown>;
      const kind: 'buy' | 'sell' =
        String(attrs.kind || '').toLowerCase() === 'sell' ? 'sell' : 'buy';
      const volumeUsd = toFiniteNumber(attrs.volume_in_usd);
      const priceUsd =
        kind === 'buy'
          ? toFiniteNumber(attrs.price_to_in_usd) ?? toFiniteNumber(attrs.price_from_in_usd)
          : toFiniteNumber(attrs.price_from_in_usd) ?? toFiniteNumber(attrs.price_to_in_usd);

      if (kind === 'buy') {
        buyCount += 1;
        buyVolumeUsd += volumeUsd ?? 0;
      } else {
        sellCount += 1;
        sellVolumeUsd += volumeUsd ?? 0;
      }

      trades.push({
        id: typeof item.id === 'string' ? item.id : String(attrs.tx_hash || trades.length),
        txHash: typeof attrs.tx_hash === 'string' ? attrs.tx_hash : '',
        blockTimestamp: typeof attrs.block_timestamp === 'string' ? attrs.block_timestamp : '',
        kind,
        volumeUsd,
        priceUsd,
        fromTokenAmount: toFiniteNumber(attrs.from_token_amount),
        toTokenAmount: toFiniteNumber(attrs.to_token_amount),
        txFromAddress:
          typeof attrs.tx_from_address === 'string' ? attrs.tx_from_address.trim() : null,
      });
    }

    const totalVolume = buyVolumeUsd + sellVolumeUsd;
    const totalCount = buyCount + sellCount;
    const buyPressurePct =
      totalVolume > 0
        ? Math.round((buyVolumeUsd / totalVolume) * 100)
        : totalCount > 0
          ? Math.round((buyCount / totalCount) * 100)
          : 50;

    return {
      poolAddress:
        typeof json.resolvedPoolAddress === 'string'
          ? json.resolvedPoolAddress
          : options.isTokenAddress
            ? null
            : clean,
      trades,
      buyCount,
      sellCount,
      buyVolumeUsd,
      sellVolumeUsd,
      buyPressurePct,
      stale: Boolean(json.stale),
    };
  });
}

/**
 * Fetches trending Solana pools with base/quote token metadata.
 */
export async function fetchSolanaTrendingPools(
  options: { page?: number; duration?: '5m' | '1h' | '6h' | '24h' } = {},
): Promise<CoinGeckoPoolSummary[]> {
  const qs = new URLSearchParams({ action: 'trending' });
  if (options.page && options.page > 1) qs.set('page', String(options.page));
  if (options.duration) qs.set('duration', options.duration);

  return cachedRequest(`trending:${qs.toString()}`, 60_000, async () => {
    let { ok, status, json } = await fetchProxyJson(`/api/coingecko?${qs.toString()}`);
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      const gtParams = new URLSearchParams({ include: 'base_token,quote_token,dex' });
      if (options.page && options.page > 1) gtParams.set('page', String(options.page));
      if (options.duration) gtParams.set('duration', options.duration);
      const gtData = await fetchDirectGeckoTerminal(
        `/networks/solana/trending_pools?${gtParams.toString()}`,
      );
      if (gtData) {
        ok = true;
        status = 200;
        json = { data: gtData };
      }
    }
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko trending error (${status})`,
      );
    }
    return parsePoolsListPayload(json.data);
  });
}

/**
 * Fetches newly created Solana liquidity pools.
 */
export async function fetchSolanaNewPools(
  options: { page?: number } = {},
): Promise<CoinGeckoPoolSummary[]> {
  const qs = new URLSearchParams({ action: 'new_pools' });
  if (options.page && options.page > 1) qs.set('page', String(options.page));

  return cachedRequest(`new_pools:${qs.toString()}`, 60_000, async () => {
    let { ok, status, json } = await fetchProxyJson(`/api/coingecko?${qs.toString()}`);
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      const gtParams = new URLSearchParams({ include: 'base_token,quote_token,dex' });
      if (options.page && options.page > 1) gtParams.set('page', String(options.page));
      const gtData = await fetchDirectGeckoTerminal(
        `/networks/solana/new_pools?${gtParams.toString()}`,
      );
      if (gtData) {
        ok = true;
        status = 200;
        json = { data: gtData };
      }
    }
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko new_pools error (${status})`,
      );
    }
    return parsePoolsListPayload(json.data);
  });
}

/**
 * Searches Solana pools by token symbol, name, or mint address.
 */
export async function searchSolanaPools(
  query: string,
  options: { page?: number } = {},
): Promise<CoinGeckoPoolSummary[]> {
  const clean = query.trim();
  if (clean.length < 1 || clean.length > 64) {
    throw new Error('Search query must be between 1 and 64 characters');
  }

  const qs = new URLSearchParams({ action: 'search', query: clean });
  if (options.page && options.page > 1) qs.set('page', String(options.page));

  return cachedRequest(`search:${qs.toString()}`, 45_000, async () => {
    let { ok, status, json } = await fetchProxyJson(`/api/coingecko?${qs.toString()}`);
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      const gtParams = new URLSearchParams({
        query: clean,
        network: 'solana',
        include: 'base_token,quote_token,dex',
      });
      if (options.page && options.page > 1) gtParams.set('page', String(options.page));
      const gtData = await fetchDirectGeckoTerminal(`/search/pools?${gtParams.toString()}`);
      if (gtData) {
        ok = true;
        status = 200;
        json = { data: gtData };
      }
    }
    if (!ok || !json?.data) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko search error (${status})`,
      );
    }
    return parsePoolsListPayload(json.data);
  });
}

/**
 * Fetches Solana token top holders (Analyst/Pro tier).
 * Gracefully returns `{ available: false, degraded: true, holders: [] }` on Demo tier.
 */
export async function fetchSolanaTopHolders(
  address: string,
): Promise<CoinGeckoTopHoldersResponse> {
  const clean = address.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana token mint address');
  }

  return cachedRequest(`top_holders:${clean}`, 180_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=top_holders&address=${encodeURIComponent(clean)}`,
    );
    if (!ok || !json) {
      throw new Error(
        typeof json?.error === 'string' ? json.error : `CoinGecko top_holders error (${status})`,
      );
    }

    return {
      address: clean,
      available: Boolean(json.available),
      degraded: Boolean(json.degraded),
      tier: typeof json.tier === 'string' ? json.tier : undefined,
      reason: typeof json.reason === 'string' ? json.reason : undefined,
      message: typeof json.message === 'string' ? json.message : undefined,
      holders: parseTopHoldersList(json.data),
      stale: Boolean(json.stale),
    };
  });
}

/**
 * Translates 24h ecosystem price movement into a plain-English Market Mood badge.
 */
export function computeSolanaMarketMood(tokens: CoinGeckoMarketToken[]): SolanaMarketMood {
  const nonStableChanges = tokens
    .filter((t) => t.id !== 'usd-coin' && t.symbol.toLowerCase() !== 'usdc')
    .map((t) => t.price_change_percentage_24h)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (nonStableChanges.length === 0) {
    return { label: 'Calm', avgChange24h: 0, tone: 'sky' };
  }

  const avg = nonStableChanges.reduce((sum, v) => sum + v, 0) / nonStableChanges.length;
  const maxAbs = Math.max(...nonStableChanges.map((v) => Math.abs(v)));
  const roundedAvg = Math.round(avg * 10) / 10;

  if (avg >= 2.5) {
    return { label: 'Moving Up', avgChange24h: roundedAvg, tone: 'emerald' };
  }
  if (avg <= -2.5) {
    return { label: 'Cooling Down', avgChange24h: roundedAvg, tone: 'rose' };
  }
  if (maxAbs >= 8) {
    return { label: 'Busy Day', avgChange24h: roundedAvg, tone: 'amber' };
  }
  return { label: 'Calm', avgChange24h: roundedAvg, tone: 'sky' };
}

const UNSAFE_TRENDING_RE =
  /(penis|p=nis|p3nis|cock|dick|pussy|porn|nsfw|cum|boob|tits|fuck|bitch|shit|nigg|rape|sex|anal|hentai|whore|slut|retard)/i;

/**
 * Filters out NSFW/profanity spam tickers and ultra-thin noise pools from trending feeds.
 */
export function filterSafeTrendingPools(pools: CoinGeckoPoolSummary[]): CoinGeckoPoolSummary[] {
  return pools.filter((pool) => {
    const label = `${pool.name || ''} ${pool.baseTokenSymbol || ''} ${pool.baseTokenName || ''}`;
    if (UNSAFE_TRENDING_RE.test(label)) return false;
    if (pool.reserveUsd !== null && pool.reserveUsd < 5_000) return false;
    return Boolean(pool.baseTokenAddress);
  });
}

export interface CoinGeckoMultiTokenItem {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number | null;
  reserveUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  coingeckoCoinId: string | null;
  topPoolAddress: string | null;
}

export interface SolanaWalletHolding {
  mint: string;
  symbol: string;
  name: string;
  balance: number;
  decimals: number;
  isNative: boolean;
  priceUsd: number | null;
  change24h: number | null;
  valueUsd: number | null;
  reserveUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  topPoolAddress: string | null;
  isLowLiquidity: boolean;
}

export interface SolanaWalletPortfolio {
  address: string;
  chain: 'solana';
  fetchedAt: string;
  holdings: SolanaWalletHolding[];
  totals: {
    valueUsd: number;
    change24hUsd: number | null;
    change24hPct: number | null;
    excludedUsd: number;
    excludedCount: number;
  };
}

/**
 * Fetches logos, prices, liquidity, and top pools for up to 30 Solana mints in one call (`tokens/multi`).
 */
export async function fetchSolanaTokensMulti(
  addresses: string[],
): Promise<Record<string, CoinGeckoMultiTokenItem>> {
  const clean = Array.from(new Set(addresses.map((a) => a.trim()).filter(isValidSolanaMintAddress))).slice(
    0,
    30,
  );
  if (clean.length === 0) return {};
  const joined = clean.join(',');

  return cachedRequest(`tokens_multi:${joined}`, 60_000, async () => {
    let { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=tokens_multi&addresses=${encodeURIComponent(joined)}`,
    );
    if ((!ok || !json?.data) && shouldFallbackToGeckoTerminal(status, json)) {
      const gtData = await fetchDirectGeckoTerminal(
        `/networks/solana/tokens/multi/${encodeURIComponent(joined)}?include=top_pools`,
      );
      if (gtData) {
        ok = true;
        status = 200;
        json = { data: gtData };
      }
    }
    if (!ok || !json?.data || typeof json.data !== 'object') {
      return {};
    }

    const root = json.data as {
      data?: Array<{
        id?: string;
        attributes?: Record<string, unknown>;
        relationships?: { top_pools?: { data?: Array<{ id?: string }> } };
      }>;
      included?: Array<{ id?: string; type?: string; attributes?: Record<string, unknown> }>;
    };
    const includedPools = Array.isArray(root.included)
      ? root.included.filter((i) => i && i.type === 'pool')
      : [];

    const out: Record<string, CoinGeckoMultiTokenItem> = {};
    for (const item of Array.isArray(root.data) ? root.data : []) {
      const attrs = item.attributes ?? {};
      const mint =
        (typeof attrs.address === 'string' && attrs.address.trim()) ||
        stripSolanaPrefix(item.id) ||
        '';
      if (!mint) continue;
      const relPoolId = item.relationships?.top_pools?.data?.[0]?.id;
      const matchedPool = includedPools.find((p) => p.id === relPoolId);
      const topPoolAddress =
        (typeof matchedPool?.attributes?.address === 'string'
          ? matchedPool.attributes.address.trim()
          : stripSolanaPrefix(relPoolId)) ?? null;
      const volObj = (attrs.volume_usd ?? {}) as Record<string, unknown>;
      out[mint] = {
        address: mint,
        symbol: typeof attrs.symbol === 'string' && attrs.symbol.trim() ? attrs.symbol.trim() : 'TOKEN',
        name: typeof attrs.name === 'string' && attrs.name.trim() ? attrs.name.trim() : 'Solana Token',
        imageUrl:
          typeof attrs.image_url === 'string' && attrs.image_url.trim()
            ? attrs.image_url.trim()
            : null,
        priceUsd: toFiniteNumber(attrs.price_usd),
        reserveUsd:
          toFiniteNumber(attrs.total_reserve_in_usd) ??
          toFiniteNumber(matchedPool?.attributes?.reserve_in_usd),
        fdvUsd: toFiniteNumber(attrs.fdv_usd),
        marketCapUsd: toFiniteNumber(attrs.market_cap_usd),
        volume24hUsd: toFiniteNumber(volObj.h24),
        coingeckoCoinId:
          typeof attrs.coingecko_coin_id === 'string' && attrs.coingecko_coin_id.trim()
            ? attrs.coingecko_coin_id.trim()
            : null,
        topPoolAddress,
      };
    }
    return out;
  });
}

/**
 * Fetches live Solana wallet balances (SOL + SPL + Token-2022) enriched with CoinGecko logos, prices, and 24h changes.
 */
export async function fetchSolanaWalletPortfolio(
  walletAddress: string,
): Promise<SolanaWalletPortfolio> {
  const clean = walletAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana wallet address');
  }
  return cachedRequest(`wallet_portfolio:${clean}`, 30_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=wallet_portfolio&address=${encodeURIComponent(clean)}`,
    );
    if (!ok || !json?.data || typeof json.data !== 'object') {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `Unable to load Solana wallet portfolio (${status})`,
      );
    }
    return json.data as SolanaWalletPortfolio;
  });
}

// ---------------------------------------------------------------------------
// CoinGecko Onchain Wallets API — Solana (Balances, PnL, DEX Trades, Transfers)
// https://docs.coingecko.com/reference/onchain-wallets-overview
// ---------------------------------------------------------------------------

export interface CoinGeckoSolanaWalletBalanceItem {
  network: string;
  address: string;
  tokenType: string;
  name: string;
  symbol: string;
  decimals: number;
  coingeckoCoinId: string | null;
  balanceRaw: string;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  change24hPct: number | null;
  totalReserveInUsd: number | null;
}

export interface CoinGeckoSolanaWalletBalancesResult {
  available: boolean;
  reason?: string;
  message?: string;
  walletAddress: string;
  totalValueUsd: number;
  holdingsCount: number;
  lastUpdatedAt: string | null;
  balances: CoinGeckoSolanaWalletBalanceItem[];
}

export interface CoinGeckoSolanaWalletPnlTokenStat {
  network: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number | null;
  totalPnlUsd: number;
  averageBuyPriceUsd: number | null;
  averageSellPriceUsd: number | null;
  totalBuyCount: number;
  totalSellCount: number;
  totalBuyTokenAmount: number;
  totalSellTokenAmount: number;
  totalBuyUsd: number;
  totalSellUsd: number;
}

export interface CoinGeckoSolanaWalletPnlResult {
  available: boolean;
  reason?: string;
  message?: string;
  walletAddress: string;
  totalRealizedPnlUsd: number;
  totalUnrealizedPnlUsd: number;
  totalPnlUsd: number;
  totalTokens: number;
  winCount: number;
  lossCount: number;
  winRatePct: number | null;
  tokenStats: CoinGeckoSolanaWalletPnlTokenStat[];
}

export interface CoinGeckoSolanaWalletTrade {
  id: string;
  poolAddress: string | null;
  poolDex: string | null;
  blockNumber: number | null;
  blockTimestamp: string | null;
  txHash: string | null;
  txFromAddress: string | null;
  kind: 'buy' | 'sell';
  fromTokenAddress: string | null;
  toTokenAddress: string | null;
  fromTokenAmount: number | null;
  toTokenAmount: number | null;
  priceFromInUsd: number | null;
  priceToInUsd: number | null;
  volumeUsd: number | null;
  isAnomalous: boolean;
}

export interface CoinGeckoSolanaWalletTradesResult {
  available: boolean;
  reason?: string;
  message?: string;
  walletAddress: string;
  trades: CoinGeckoSolanaWalletTrade[];
}

export interface CoinGeckoSolanaWalletTransfer {
  id: string;
  blockNumber: number | null;
  txHash: string | null;
  direction: 'in' | 'out';
  tokenAddress: string | null;
  amountRaw: string;
  amount: number | null;
  blockTimestamp: string | null;
  fromAddress: string | null;
  toAddress: string | null;
  name: string;
  symbol: string;
  decimals: number;
}

export interface CoinGeckoSolanaWalletTransfersResult {
  available: boolean;
  reason?: string;
  message?: string;
  walletAddress: string;
  transfers: CoinGeckoSolanaWalletTransfer[];
}

export interface CoinGeckoSolanaWalletIntel {
  walletAddress: string;
  balances: CoinGeckoSolanaWalletBalancesResult;
  pnl: CoinGeckoSolanaWalletPnlResult;
  trades: CoinGeckoSolanaWalletTradesResult;
  transfers: CoinGeckoSolanaWalletTransfersResult;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

/**
 * Fetches Solana Mainnet token balances via CoinGecko Onchain Wallets API.
 */
export async function fetchCoinGeckoSolanaWalletBalances(
  walletAddress: string,
): Promise<CoinGeckoSolanaWalletBalancesResult> {
  const clean = walletAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana wallet address');
  }

  return cachedRequest(`cg_wallet_balances:${clean}`, 30_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=wallet_balances&address=${encodeURIComponent(clean)}`,
    );
    if (!ok) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `Unable to load CoinGecko wallet balances (${status})`,
      );
    }
    if (json?.available === false || json?.degraded) {
      return {
        available: false,
        reason: asString(json?.reason, 'unavailable'),
        message: asString(json?.message, 'CoinGecko Onchain Wallet Balances unavailable.'),
        walletAddress: clean,
        totalValueUsd: 0,
        holdingsCount: 0,
        lastUpdatedAt: null,
        balances: [],
      };
    }

    const payload = asRecord(json?.data);
    const dataNode = asRecord(payload?.data) ?? payload;
    const attrs = asRecord(dataNode?.attributes) ?? dataNode ?? {};
    const networks = Array.isArray(attrs.networks) ? attrs.networks : [];
    const solNet =
      networks
        .map(asRecord)
        .find((n) => n && asString(n.network).toLowerCase() === 'solana') ?? null;

    const rawBalances = Array.isArray(attrs.balances) ? attrs.balances : [];
    const balances: CoinGeckoSolanaWalletBalanceItem[] = [];
    for (const item of rawBalances) {
      const b = asRecord(item);
      if (!b) continue;
      const network = asString(b.network, 'solana');
      if (network.toLowerCase() !== 'solana') continue;
      const address = asString(b.address);
      const balance = toFiniteNumber(b.balance) ?? 0;
      const priceUsd = toFiniteNumber(b.price_usd);
      const valueUsd =
        toFiniteNumber(b.value_usd) ?? (priceUsd !== null ? balance * priceUsd : null);
      balances.push({
        network,
        address,
        tokenType: asString(b.token_type, 'spl'),
        name: asString(b.name) || asString(b.symbol) || 'Solana Token',
        symbol: asString(b.symbol).toUpperCase() || 'TOKEN',
        decimals: Math.max(0, Math.round(toFiniteNumber(b.decimals) ?? 6)),
        coingeckoCoinId: asString(b.coingecko_coin_id) || null,
        balanceRaw: asString(b.balance_raw, '0'),
        balance,
        priceUsd,
        valueUsd,
        change24hPct: toFiniteNumber(b.h24_price_change_percentage),
        totalReserveInUsd: toFiniteNumber(b.total_reserve_in_usd),
      });
    }

    balances.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

    const computedTotal = balances.reduce((acc, item) => acc + (item.valueUsd ?? 0), 0);
    const totalValueUsd = toFiniteNumber(solNet?.value_usd) ?? computedTotal;
    const holdingsCount = Math.round(toFiniteNumber(solNet?.holdings) ?? balances.length);
    const lastUpdatedAt = asString(solNet?.last_updated_at) || null;

    return {
      available: true,
      walletAddress: clean,
      totalValueUsd,
      holdingsCount,
      lastUpdatedAt,
      balances,
    };
  });
}

/**
 * Fetches Solana Mainnet realized & unrealized PnL via CoinGecko Onchain Wallets API.
 */
export async function fetchCoinGeckoSolanaWalletPnl(
  walletAddress: string,
  sort:
    | 'realized_pnl_usd_desc'
    | 'unrealized_pnl_usd_desc'
    | 'total_buy_usd_desc'
    | 'total_sell_usd_desc' = 'realized_pnl_usd_desc',
): Promise<CoinGeckoSolanaWalletPnlResult> {
  const clean = walletAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana wallet address');
  }

  return cachedRequest(`cg_wallet_pnl:${clean}:${sort}`, 60_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=wallet_pnl&address=${encodeURIComponent(clean)}&sort=${encodeURIComponent(sort)}&per_page=50`,
    );
    if (!ok) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `Unable to load CoinGecko wallet PnL (${status})`,
      );
    }
    if (json?.available === false || json?.degraded) {
      return {
        available: false,
        reason: asString(json?.reason, 'unavailable'),
        message: asString(json?.message, 'CoinGecko Onchain Wallet PnL unavailable.'),
        walletAddress: clean,
        totalRealizedPnlUsd: 0,
        totalUnrealizedPnlUsd: 0,
        totalPnlUsd: 0,
        totalTokens: 0,
        winCount: 0,
        lossCount: 0,
        winRatePct: null,
        tokenStats: [],
      };
    }

    const payload = asRecord(json?.data);
    const dataNode = asRecord(payload?.data) ?? payload;
    const attrs = asRecord(dataNode?.attributes) ?? dataNode ?? {};
    const networks = Array.isArray(attrs.networks) ? attrs.networks : [];
    const solNet =
      networks
        .map(asRecord)
        .find((n) => n && asString(n.network).toLowerCase() === 'solana') ?? null;

    const totalRealizedPnlUsd =
      toFiniteNumber(solNet?.realized_pnl_usd) ??
      toFiniteNumber(attrs.total_realized_pnl_usd) ??
      0;
    const totalUnrealizedPnlUsd =
      toFiniteNumber(solNet?.unrealized_pnl_usd) ??
      toFiniteNumber(attrs.total_unrealized_pnl_usd) ??
      0;
    const totalTokens = Math.round(
      toFiniteNumber(solNet?.tokens) ?? toFiniteNumber(attrs.total_tokens) ?? 0,
    );

    const rawStats = Array.isArray(attrs.token_stats) ? attrs.token_stats : [];
    const tokenStats: CoinGeckoSolanaWalletPnlTokenStat[] = [];
    let winCount = 0;
    let lossCount = 0;

    for (const item of rawStats) {
      const s = asRecord(item);
      if (!s) continue;
      const network = asString(s.network, 'solana');
      if (network.toLowerCase() !== 'solana') continue;
      const realized = toFiniteNumber(s.realized_pnl_usd) ?? 0;
      const unrealized = toFiniteNumber(s.unrealized_pnl_usd);
      const totalPnl = realized + (unrealized ?? 0);
      if (totalPnl > 0.01) winCount += 1;
      else if (totalPnl < -0.01) lossCount += 1;

      tokenStats.push({
        network,
        address: asString(s.address),
        name: asString(s.name) || asString(s.symbol) || 'Solana Token',
        symbol: asString(s.symbol).toUpperCase() || 'TOKEN',
        decimals: Math.max(0, Math.round(toFiniteNumber(s.decimals) ?? 6)),
        realizedPnlUsd: realized,
        unrealizedPnlUsd: unrealized,
        totalPnlUsd: totalPnl,
        averageBuyPriceUsd: toFiniteNumber(s.average_buy_price_usd),
        averageSellPriceUsd: toFiniteNumber(s.average_sell_price_usd),
        totalBuyCount: Math.max(0, Math.round(toFiniteNumber(s.total_buy_count) ?? 0)),
        totalSellCount: Math.max(0, Math.round(toFiniteNumber(s.total_sell_count) ?? 0)),
        totalBuyTokenAmount: toFiniteNumber(s.total_buy_token_amount) ?? 0,
        totalSellTokenAmount: toFiniteNumber(s.total_sell_token_amount) ?? 0,
        totalBuyUsd: toFiniteNumber(s.total_buy_usd) ?? 0,
        totalSellUsd: toFiniteNumber(s.total_sell_usd) ?? 0,
      });
    }

    const decidedCount = winCount + lossCount;
    const winRatePct = decidedCount > 0 ? (winCount / decidedCount) * 100 : null;

    return {
      available: true,
      walletAddress: asString(attrs.wallet_address, clean),
      totalRealizedPnlUsd,
      totalUnrealizedPnlUsd,
      totalPnlUsd: totalRealizedPnlUsd + totalUnrealizedPnlUsd,
      totalTokens: totalTokens || tokenStats.length,
      winCount,
      lossCount,
      winRatePct,
      tokenStats,
    };
  });
}

/**
 * Fetches recent Solana DEX trades executed by a wallet via CoinGecko Onchain Wallets API.
 */
export async function fetchCoinGeckoSolanaWalletTrades(
  walletAddress: string,
): Promise<CoinGeckoSolanaWalletTradesResult> {
  const clean = walletAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana wallet address');
  }

  return cachedRequest(`cg_wallet_trades:${clean}`, 20_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=wallet_trades&address=${encodeURIComponent(clean)}`,
    );
    if (!ok) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `Unable to load CoinGecko wallet trades (${status})`,
      );
    }
    if (json?.available === false || json?.degraded) {
      return {
        available: false,
        reason: asString(json?.reason, 'unavailable'),
        message: asString(json?.message, 'CoinGecko Onchain Wallet Trades unavailable.'),
        walletAddress: clean,
        trades: [],
      };
    }

    const payload = asRecord(json?.data);
    const list = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(json?.data)
        ? (json.data as unknown[])
        : [];

    const trades: CoinGeckoSolanaWalletTrade[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const row = asRecord(list[i]);
      if (!row) continue;
      const attrs = asRecord(row.attributes) ?? row;
      const rawKind = asString(attrs.kind, 'buy').toLowerCase();
      trades.push({
        id: asString(row.id) || `trade-${i}`,
        poolAddress: asString(attrs.pool_address) || null,
        poolDex: asString(attrs.pool_dex) || null,
        blockNumber: toFiniteNumber(attrs.block_number),
        blockTimestamp: asString(attrs.block_timestamp) || null,
        txHash: asString(attrs.tx_hash) || null,
        txFromAddress: asString(attrs.tx_from_address) || null,
        kind: rawKind === 'sell' ? 'sell' : 'buy',
        fromTokenAddress: asString(attrs.from_token_address) || null,
        toTokenAddress: asString(attrs.to_token_address) || null,
        fromTokenAmount: toFiniteNumber(attrs.from_token_amount),
        toTokenAmount: toFiniteNumber(attrs.to_token_amount),
        priceFromInUsd: toFiniteNumber(attrs.price_from_in_usd),
        priceToInUsd: toFiniteNumber(attrs.price_to_in_usd),
        volumeUsd: toFiniteNumber(attrs.volume_in_usd) ?? toFiniteNumber(attrs.volume_usd),
        isAnomalous: Boolean(attrs.is_anomalous),
      });
    }

    return {
      available: true,
      walletAddress: clean,
      trades,
    };
  });
}

/**
 * Fetches recent Solana token transfers for a wallet via CoinGecko Onchain Wallets API.
 */
export async function fetchCoinGeckoSolanaWalletTransfers(
  walletAddress: string,
): Promise<CoinGeckoSolanaWalletTransfersResult> {
  const clean = walletAddress.trim();
  if (!SOLANA_BASE58_REGEX.test(clean)) {
    throw new Error('Invalid Solana wallet address');
  }

  return cachedRequest(`cg_wallet_transfers:${clean}`, 30_000, async () => {
    const { ok, status, json } = await fetchProxyJson(
      `/api/coingecko?action=wallet_transfers&address=${encodeURIComponent(clean)}`,
    );
    if (!ok) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : `Unable to load CoinGecko wallet transfers (${status})`,
      );
    }
    if (json?.available === false || json?.degraded) {
      return {
        available: false,
        reason: asString(json?.reason, 'unavailable'),
        message: asString(json?.message, 'CoinGecko Onchain Wallet Transfers unavailable.'),
        walletAddress: clean,
        transfers: [],
      };
    }

    const payload = asRecord(json?.data);
    const list = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(json?.data)
        ? (json.data as unknown[])
        : [];

    const transfers: CoinGeckoSolanaWalletTransfer[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const row = asRecord(list[i]);
      if (!row) continue;
      const attrs = asRecord(row.attributes) ?? row;
      const dir = asString(attrs.direction, 'in').toLowerCase();
      transfers.push({
        id: asString(row.id) || `transfer-${i}`,
        blockNumber: toFiniteNumber(attrs.block_number),
        txHash: asString(attrs.tx_hash) || null,
        direction: dir === 'out' ? 'out' : 'in',
        tokenAddress: asString(attrs.token_address) || null,
        amountRaw: asString(attrs.amount_raw, '0'),
        amount: toFiniteNumber(attrs.amount),
        blockTimestamp: asString(attrs.block_timestamp) || null,
        fromAddress: asString(attrs.from_address) || null,
        toAddress: asString(attrs.to_address) || null,
        name: asString(attrs.name) || asString(attrs.symbol) || 'Solana Token',
        symbol: asString(attrs.symbol).toUpperCase() || 'TOKEN',
        decimals: Math.max(0, Math.round(toFiniteNumber(attrs.decimals) ?? 6)),
      });
    }

    return {
      available: true,
      walletAddress: clean,
      transfers,
    };
  });
}

/**
 * Fetches full Solana Mainnet wallet intelligence (Balances, PnL, DEX Trades, Transfers) in parallel.
 */
export async function fetchCoinGeckoSolanaWalletIntel(
  walletAddress: string,
): Promise<CoinGeckoSolanaWalletIntel> {
  const clean = walletAddress.trim();
  const [balRes, pnlRes, tradesRes, transfersRes] = await Promise.allSettled([
    fetchCoinGeckoSolanaWalletBalances(clean),
    fetchCoinGeckoSolanaWalletPnl(clean),
    fetchCoinGeckoSolanaWalletTrades(clean),
    fetchCoinGeckoSolanaWalletTransfers(clean),
  ]);

  return {
    walletAddress: clean,
    balances:
      balRes.status === 'fulfilled'
        ? balRes.value
        : {
            available: false,
            reason: 'fetch_error',
            message: balRes.reason instanceof Error ? balRes.reason.message : 'Unable to fetch balances',
            walletAddress: clean,
            totalValueUsd: 0,
            holdingsCount: 0,
            lastUpdatedAt: null,
            balances: [],
          },
    pnl:
      pnlRes.status === 'fulfilled'
        ? pnlRes.value
        : {
            available: false,
            reason: 'fetch_error',
            message: pnlRes.reason instanceof Error ? pnlRes.reason.message : 'Unable to fetch PnL',
            walletAddress: clean,
            totalRealizedPnlUsd: 0,
            totalUnrealizedPnlUsd: 0,
            totalPnlUsd: 0,
            totalTokens: 0,
            winCount: 0,
            lossCount: 0,
            winRatePct: null,
            tokenStats: [],
          },
    trades:
      tradesRes.status === 'fulfilled'
        ? tradesRes.value
        : {
            available: false,
            reason: 'fetch_error',
            message: tradesRes.reason instanceof Error ? tradesRes.reason.message : 'Unable to fetch trades',
            walletAddress: clean,
            trades: [],
          },
    transfers:
      transfersRes.status === 'fulfilled'
        ? transfersRes.value
        : {
            available: false,
            reason: 'fetch_error',
            message:
              transfersRes.reason instanceof Error ? transfersRes.reason.message : 'Unable to fetch transfers',
            walletAddress: clean,
            transfers: [],
          },
  };
}


