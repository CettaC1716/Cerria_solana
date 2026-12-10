import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Vercel Serverless Function & Vite Dev Handler: `/api/coingecko`
 * ============================================================================
 * Self-contained (zero `../src/` imports for Vercel Node 22 ESM safety).
 * Unified proxy for CoinGecko API v3 + Onchain (GeckoTerminal) Solana endpoints.
 *
 * Security & Reliability:
 * - Keeps COINGECKO_API_KEY strictly server-side (never exposed to browser).
 * - Strict Demo vs Pro routing (`api.coingecko.com` + `x-cg-demo-api-key` vs
 *   `pro-api.coingecko.com` + `x-cg-pro-api-key`) to prevent 10010/10011 errors.
 * - Keyless local dev fallback for onchain endpoints via `api.geckoterminal.com/api/v2`.
 * - Case-preserving Base58 validation for all Solana mint & pool addresses.
 * - Tier-aware routing:
 *   - `ohlcv` defaults to pool-level `/pools/{pool}/ohlcv/{timeframe}` on Demo
 *     (resolving `top_pools[0]` via cached `tokens/{address}?include=top_pools`
 *     when given a token mint); only calls `/tokens/{address}/ohlcv/{timeframe}`
 *     directly when `COINGECKO_API_TIER === 'pro'`.
 *   - `top_holders` is strictly gated behind `COINGECKO_API_TIER === 'pro'`,
 *     returning graceful degraded metadata on Demo without burning quota.
 * - Server-side LRU TTL cache (max 200 entries), in-flight request deduplication,
 *   and 429 exponential backoff with stale-snapshot fallback (up to 10 minutes).
 */

export const SOLANA_BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const COINGECKO_COIN_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VS_CURRENCY_RE = /^[a-z]{2,8}$/;

export const DEFAULT_MARKET_IDS = [
  'solana',
  'usd-coin',
  'jupiter-exchange-solana',
  'bonk',
  'dogwifcoin',
  'jito-governance-token',
].join(',');

export const DEFAULT_SIMPLE_PRICE_IDS = 'solana,usd-coin';

export const SUPPORTED_COINGECKO_ACTIONS = [
  'markets',
  'simple_price',
  'token_prices',
  'tokens_multi',
  'wallet_portfolio',
  'wallet_balances',
  'wallet_pnl',
  'wallet_trades',
  'wallet_transfers',
  'token',
  'token_info',
  'token_check',
  'ohlcv',
  'pool_trades',
  'trending',
  'new_pools',
  'search',
  'top_holders',
] as const;

export type CoinGeckoProxyAction = (typeof SUPPORTED_COINGECKO_ACTIONS)[number];
export type CoinGeckoApiTier = 'pro' | 'demo' | 'keyless';
export type OhlcvTimeframe = 'minute' | 'hour' | 'day';

const VALID_TIMEFRAMES = new Set<OhlcvTimeframe>(['minute', 'hour', 'day']);
const VALID_AGGREGATES_BY_TIMEFRAME: Record<OhlcvTimeframe, Set<string>> = {
  minute: new Set(['1', '5', '15']),
  hour: new Set(['1', '4', '12']),
  day: new Set(['1']),
};
const VALID_TRENDING_DURATIONS = new Set(['5m', '1h', '6h', '24h']);

const CACHE_TTL_POLICY: Record<CoinGeckoProxyAction, { ttlSec: number; swrSec: number }> = {
  markets: { ttlSec: 30, swrSec: 60 },
  simple_price: { ttlSec: 20, swrSec: 45 },
  token_prices: { ttlSec: 20, swrSec: 45 },
  tokens_multi: { ttlSec: 60, swrSec: 120 },
  wallet_portfolio: { ttlSec: 30, swrSec: 60 },
  wallet_balances: { ttlSec: 30, swrSec: 60 },
  wallet_pnl: { ttlSec: 60, swrSec: 120 },
  wallet_trades: { ttlSec: 20, swrSec: 45 },
  wallet_transfers: { ttlSec: 30, swrSec: 60 },
  token: { ttlSec: 30, swrSec: 60 },
  token_info: { ttlSec: 120, swrSec: 300 },
  token_check: { ttlSec: 30, swrSec: 60 },
  ohlcv: { ttlSec: 30, swrSec: 60 },
  pool_trades: { ttlSec: 15, swrSec: 30 },
  trending: { ttlSec: 60, swrSec: 120 },
  new_pools: { ttlSec: 60, swrSec: 120 },
  search: { ttlSec: 45, swrSec: 90 },
  top_holders: { ttlSec: 180, swrSec: 300 },
};

const MAX_CACHE_ENTRIES = 200;
const STALE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_RETRY_BASE_MS = 400;
const MAX_429_RETRIES = 1;

export interface CoinGeckoRoutingConfig {
  tier: CoinGeckoApiTier;
  baseUrl: string;
  onchainBaseUrl: string;
  headers: Record<string, string>;
  onchainHeaders: Record<string, string>;
  source: 'coingecko' | 'geckoterminal';
}

interface CacheEntry {
  data: unknown;
  storedAt: number;
  freshUntil: number;
  staleUntil: number;
  source: 'coingecko' | 'geckoterminal';
}

interface UpstreamFetchOutcome {
  ok: boolean;
  status: number;
  data: unknown;
  stale: boolean;
  cached: boolean;
  source: 'coingecko' | 'geckoterminal';
  error?: string;
  errorCode?: number;
  warning?: string;
}

export interface CoinGeckoProxyResult {
  status: number;
  cacheControl: string;
  body: Record<string, unknown>;
}

export interface CoinGeckoExecutionOptions {
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  nowFn?: () => number;
  retryBaseMs?: number;
}

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<UpstreamFetchOutcome>>();

export function clearCoinGeckoProxyCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
}

export function isValidSolanaAddress(value: string | null | undefined): value is string {
  return typeof value === 'string' && SOLANA_BASE58_RE.test(value);
}

export function resolveCoinGeckoRouting(
  env: Record<string, string | undefined> = process.env,
): CoinGeckoRoutingConfig {
  const apiKey = (env.COINGECKO_API_KEY || '').trim();
  const requestedTier = (env.COINGECKO_API_TIER || 'demo').trim().toLowerCase();

  if (apiKey && requestedTier === 'pro') {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'x-cg-pro-api-key': apiKey,
    };
    return {
      tier: 'pro',
      baseUrl: 'https://pro-api.coingecko.com/api/v3',
      onchainBaseUrl: 'https://pro-api.coingecko.com/api/v3/onchain',
      headers,
      onchainHeaders: headers,
      source: 'coingecko',
    };
  }

  if (apiKey) {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'x-cg-demo-api-key': apiKey,
    };
    return {
      tier: 'demo',
      baseUrl: 'https://api.coingecko.com/api/v3',
      onchainBaseUrl: 'https://api.coingecko.com/api/v3/onchain',
      headers,
      onchainHeaders: headers,
      source: 'coingecko',
    };
  }

  // Local dev keyless mode: standard CoinGecko public v3 + GeckoTerminal public v2 for onchain
  const keylessHeaders: Record<string, string> = {
    Accept: 'application/json',
  };
  return {
    tier: 'keyless',
    baseUrl: 'https://api.coingecko.com/api/v3',
    onchainBaseUrl: 'https://api.geckoterminal.com/api/v2',
    headers: keylessHeaders,
    onchainHeaders: keylessHeaders,
    source: 'geckoterminal',
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function cacheSet(key: string, entry: CacheEntry): void {
  if (responseCache.has(key)) {
    responseCache.delete(key);
  }
  responseCache.set(key, entry);
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey === undefined) break;
    responseCache.delete(oldestKey);
  }
}

function cacheGetFresh(key: string, now: number): CacheEntry | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (now >= entry.staleUntil) {
    responseCache.delete(key);
    return null;
  }
  if (now < entry.freshUntil) {
    // Refresh LRU order
    responseCache.delete(key);
    responseCache.set(key, entry);
    return entry;
  }
  return null;
}

function cacheGetStale(key: string, now: number): CacheEntry | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (now >= entry.staleUntil) {
    responseCache.delete(key);
    return null;
  }
  return entry;
}

function extractCoinGeckoErrorCode(payload: unknown): number | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const obj = payload as Record<string, unknown>;
  const statusObj = obj.status as Record<string, unknown> | undefined;
  if (statusObj && typeof statusObj.error_code === 'number') {
    return statusObj.error_code;
  }
  if (typeof obj.error_code === 'number') {
    return obj.error_code;
  }
  return undefined;
}

function formatSanitizedUpstreamError(status: number, errorCode?: number): string {
  if (errorCode === 10010 || errorCode === 10011) {
    return `CoinGecko API tier/key mismatch (code ${errorCode}). Check COINGECKO_API_TIER vs COINGECKO_API_KEY.`;
  }
  if (status === 429) {
    return 'CoinGecko rate limit reached. Please retry shortly.';
  }
  return `CoinGecko upstream error (${status})`;
}

async function fetchUpstreamCached(params: {
  cacheKey: string;
  url: string;
  headers: Record<string, string>;
  ttlSec: number;
  source: 'coingecko' | 'geckoterminal';
  options: CoinGeckoExecutionOptions;
}): Promise<UpstreamFetchOutcome> {
  const nowFn = params.options.nowFn ?? Date.now;
  const fetchFn = params.options.fetchFn ?? fetch;
  const sleepFn = params.options.sleepFn ?? defaultSleep;
  const retryBaseMs = params.options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;

  const now = nowFn();
  const fresh = cacheGetFresh(params.cacheKey, now);
  if (fresh) {
    return {
      ok: true,
      status: 200,
      data: fresh.data,
      stale: false,
      cached: true,
      source: fresh.source,
    };
  }

  const existingInFlight = inFlightRequests.get(params.cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise: Promise<UpstreamFetchOutcome> = (async () => {
    let lastStatus = 502;
    let lastErrorCode: number | undefined;
    let lastError = 'Upstream request failed';

    for (let attempt = 0; attempt <= MAX_429_RETRIES; attempt += 1) {
      try {
        const upstream = await fetchFn(params.url, {
          method: 'GET',
          headers: params.headers,
          signal: AbortSignal.timeout(8_000),
        });

        if (upstream.ok) {
          const data = await upstream.json();
          const storedAt = nowFn();
          cacheSet(params.cacheKey, {
            data,
            storedAt,
            freshUntil: storedAt + params.ttlSec * 1000,
            staleUntil: storedAt + Math.max(STALE_MAX_AGE_MS, params.ttlSec * 1000),
            source: params.source,
          });
          return {
            ok: true,
            status: 200,
            data,
            stale: false,
            cached: false,
            source: params.source,
          };
        }

        lastStatus = upstream.status;
        let parsedErr: unknown = null;
        try {
          parsedErr = await upstream.json();
        } catch {
          // ignore non-JSON upstream error body
        }
        lastErrorCode = extractCoinGeckoErrorCode(parsedErr);
        lastError = formatSanitizedUpstreamError(upstream.status, lastErrorCode);

        if (upstream.status === 429 && attempt < MAX_429_RETRIES) {
          const retryAfterRaw = upstream.headers?.get?.('retry-after');
          const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
          const jitter = Math.floor(Math.random() * 120);
          const backoffMs =
            Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 2
              ? Math.round(retryAfterSec * 1000)
              : Math.min(1500, retryBaseMs * Math.pow(2, attempt) + jitter);
          await sleepFn(backoffMs);
          continue;
        }

        // Do not retry non-429 4xx responses
        if (upstream.status >= 400 && upstream.status < 500) {
          break;
        }
      } catch (err) {
        lastStatus = 502;
        lastError = err instanceof Error ? err.message : 'CoinGecko network error';
      }
    }

    // Serve stale warm-cache snapshot on 429 / 5xx / transient network outage
    if (lastStatus === 429 || lastStatus >= 500) {
      const stale = cacheGetStale(params.cacheKey, nowFn());
      if (stale) {
        return {
          ok: true,
          status: 200,
          data: stale.data,
          stale: true,
          cached: true,
          source: stale.source,
          warning:
            lastStatus === 429
              ? 'Served cached snapshot while CoinGecko rate limit cools down.'
              : 'Served cached snapshot during temporary upstream outage.',
        };
      }
    }

    return {
      ok: false,
      status: lastStatus,
      data: null,
      stale: false,
      cached: false,
      source: params.source,
      error: lastError,
      errorCode: lastErrorCode,
    };
  })();

  inFlightRequests.set(params.cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightRequests.delete(params.cacheKey);
  }
}

export function extractTopPoolAddressFromTokenPayload(
  payload: unknown,
  targetTokenAddress?: string,
): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as {
    data?: {
      id?: string;
      attributes?: { address?: string };
      relationships?: {
        top_pools?: {
          data?: Array<{ id?: string; type?: string }>;
        };
      };
    };
    included?: Array<{
      id?: string;
      type?: string;
      attributes?: { address?: string; name?: string };
      relationships?: {
        base_token?: { data?: { id?: string } };
        quote_token?: { data?: { id?: string } };
      };
    }>;
  };

  const includedPools = Array.isArray(root.included)
    ? root.included.filter((item) => item && item.type === 'pool')
    : [];

  const targetAddr =
    (typeof targetTokenAddress === 'string' && targetTokenAddress.trim()) ||
    (typeof root.data?.attributes?.address === 'string' ? root.data.attributes.address.trim() : '') ||
    (typeof root.data?.id === 'string' ? root.data.id.replace(/^solana_/, '').trim() : '');
  const expectedBaseId = targetAddr ? `solana_${targetAddr}` : '';

  const resolvePoolAddr = (pool: (typeof includedPools)[number]): string | null => {
    const addr = pool.attributes?.address?.trim();
    if (isValidSolanaAddress(addr)) return addr;
    const stripped = typeof pool.id === 'string' ? pool.id.replace(/^solana_/, '').trim() : '';
    return isValidSolanaAddress(stripped) ? stripped : null;
  };

  const relTopPools = root.data?.relationships?.top_pools?.data;
  const orderedPools: Array<(typeof includedPools)[number]> = [];
  const seenIds = new Set<string>();

  if (Array.isArray(relTopPools)) {
    for (const rel of relTopPools) {
      if (!rel?.id || seenIds.has(rel.id)) continue;
      const matched = includedPools.find((pool) => pool.id === rel.id);
      if (matched) {
        orderedPools.push(matched);
        seenIds.add(rel.id);
      }
    }
  }
  for (const pool of includedPools) {
    const pid = pool.id || pool.attributes?.address || '';
    if (pid && seenIds.has(pid)) continue;
    orderedPools.push(pool);
    if (pid) seenIds.add(pid);
  }

  // First pass: prefer pools where the requested token is the base_token (prevents quote pools like MONERO/SOL from hijacking SOL)
  if (expectedBaseId) {
    const baseMatched = orderedPools.filter(
      (pool) => pool.relationships?.base_token?.data?.id === expectedBaseId,
    );
    const usdcBaseMatched = baseMatched.find(
      (pool) =>
        pool.relationships?.quote_token?.data?.id ===
        'solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    );
    if (usdcBaseMatched) {
      const addr = resolvePoolAddr(usdcBaseMatched);
      if (addr) return addr;
    }
    for (const pool of baseMatched) {
      const addr = resolvePoolAddr(pool);
      if (addr) return addr;
    }
    if (
      targetAddr === 'So11111111111111111111111111111111111111112' &&
      includedPools.length > 0
    ) {
      return 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE';
    }
  }

  // Second pass: legacy relationship top_pools[0] fallback
  if (Array.isArray(relTopPools) && relTopPools.length > 0) {
    const firstId = relTopPools[0]?.id;
    if (typeof firstId === 'string') {
      const matchedIncluded = includedPools.find((pool) => pool.id === firstId);
      if (matchedIncluded) {
        const includedAddr = resolvePoolAddr(matchedIncluded);
        if (includedAddr) return includedAddr;
      }
      const stripped = firstId.replace(/^solana_/, '').trim();
      if (isValidSolanaAddress(stripped)) {
        return stripped;
      }
    }
  }

  for (const pool of includedPools) {
    const addr = resolvePoolAddr(pool);
    if (addr) return addr;
  }

  return null;
}

function parseCoinIds(raw: string | null, fallback: string, maxCount = 25): string[] | null {
  const input = (raw ?? '').trim() || fallback;
  const parts = input
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > maxCount) return null;
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const id of parts) {
    if (!COINGECKO_COIN_ID_RE.test(id)) return null;
    if (!seen.has(id)) {
      seen.add(id);
      deduped.push(id);
    }
  }
  return deduped;
}

function parseSolanaAddressList(raw: string | null, maxCount = 100): string[] | null {
  if (!raw) return null;
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > maxCount) return null;
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const addr of parts) {
    // Preserve exact Base58 casing!
    if (!isValidSolanaAddress(addr)) return null;
    if (!seen.has(addr)) {
      seen.add(addr);
      deduped.push(addr);
    }
  }
  return deduped;
}

function parsePage(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return 1;
  return Math.min(n, 10);
}

function buildCacheControlHeader(action: CoinGeckoProxyAction, stale: boolean): string {
  if (stale) {
    return 'public, s-maxage=5, stale-while-revalidate=30';
  }
  const policy = CACHE_TTL_POLICY[action];
  return `public, s-maxage=${policy.ttlSec}, stale-while-revalidate=${policy.swrSec}`;
}

function badRequest(message: string, extra?: Record<string, unknown>): CoinGeckoProxyResult {
  return {
    status: 400,
    cacheControl: 'no-store',
    body: {
      error: message,
      ...extra,
    },
  };
}

export async function executeCoinGeckoAction(
  rawUrl: string,
  options: CoinGeckoExecutionOptions = {},
): Promise<CoinGeckoProxyResult> {
  const url = new URL(rawUrl || '/', 'http://localhost');
  const actionParam = (url.searchParams.get('action') || 'markets').trim().toLowerCase();

  if (!SUPPORTED_COINGECKO_ACTIONS.includes(actionParam as CoinGeckoProxyAction)) {
    return badRequest(`Unsupported CoinGecko action: ${actionParam}`, {
      supportedActions: SUPPORTED_COINGECKO_ACTIONS,
    });
  }

  const action = actionParam as CoinGeckoProxyAction;
  const routing = resolveCoinGeckoRouting(options.env ?? process.env);
  const policy = CACHE_TTL_POLICY[action];

  if (action === 'markets') {
    const ids = parseCoinIds(url.searchParams.get('ids'), DEFAULT_MARKET_IDS, 25);
    if (!ids) {
      return badRequest('Invalid coin ids parameter');
    }
    const perPage = Math.max(1, Math.min(25, ids.length));
    const encodedIds = encodeURIComponent(ids.join(','));
    const target =
      `${routing.baseUrl}/coins/markets?vs_currency=usd&ids=${encodedIds}` +
      `&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true&price_change_percentage=24h`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `markets:${routing.tier}:${ids.join(',')}`,
      url: target,
      headers: routing.headers,
      ttlSec: policy.ttlSec,
      source: 'coingecko',
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'simple_price') {
    const ids = parseCoinIds(url.searchParams.get('ids'), DEFAULT_SIMPLE_PRICE_IDS, 25);
    if (!ids) {
      return badRequest('Invalid coin ids parameter');
    }
    const vsRaw = (url.searchParams.get('vs_currencies') || 'usd').trim().toLowerCase();
    const vsList = vsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (vsList.length === 0 || vsList.length > 5 || !vsList.every((c) => VS_CURRENCY_RE.test(c))) {
      return badRequest('Invalid vs_currencies parameter');
    }

    const target =
      `${routing.baseUrl}/simple/price?ids=${encodeURIComponent(ids.join(','))}` +
      `&vs_currencies=${encodeURIComponent(vsList.join(','))}&include_24hr_change=true`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `simple_price:${routing.tier}:${ids.join(',')}:${vsList.join(',')}`,
      url: target,
      headers: routing.headers,
      ttlSec: policy.ttlSec,
      source: 'coingecko',
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'token_prices') {
    const addresses = parseSolanaAddressList(url.searchParams.get('addresses'), 100);
    if (!addresses) {
      return badRequest('Invalid Solana token mint addresses (expected 1-100 comma-separated Base58 addresses)');
    }
    const joined = addresses.join(',');
    const target = `${routing.onchainBaseUrl}/simple/networks/solana/token_price/${encodeURIComponent(joined)}?include_24hr_price_change=true`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `token_prices:${routing.tier}:${joined}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'tokens_multi') {
    const addresses = parseSolanaAddressList(url.searchParams.get('addresses'), 30);
    if (!addresses) {
      return badRequest('Invalid Solana token mint addresses (expected 1-30 comma-separated Base58 addresses)');
    }
    const joined = addresses.join(',');
    const target = `${routing.onchainBaseUrl}/networks/solana/tokens/multi/${encodeURIComponent(joined)}?include=top_pools`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `tokens_multi:${routing.tier}:${joined}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'wallet_portfolio') {
    const walletAddress = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(walletAddress)) {
      return badRequest('Invalid Solana wallet address');
    }

    const cacheKey = `wallet_portfolio:${routing.tier}:${walletAddress}`;
    const nowFn = options.nowFn ?? Date.now;
    const fetchFn = options.fetchFn ?? fetch;
    const freshHit = cacheGetFresh(cacheKey, nowFn());
    if (freshHit) {
      return {
        status: 200,
        cacheControl: buildCacheControlHeader(action, false),
        body: {
          source: freshHit.source,
          tier: routing.tier,
          stale: false,
          cached: true,
          data: freshHit.data,
        },
      };
    }

    const env = options.env ?? process.env;
    const rpcUrl =
      (env.SOLANA_RPC_URL || env.VITE_SOLANA_RPC_URL || '').trim() ||
      'https://api.mainnet-beta.solana.com';
    const WSOL_MINT = 'So11111111111111111111111111111111111111112';

    const rpcCall = async (method: string, params: unknown[]): Promise<unknown> => {
      const resp = await fetchFn(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) {
        throw new Error(`Solana RPC error (${resp.status})`);
      }
      const parsed = (await resp.json()) as { result?: unknown; error?: { message?: string } };
      if (parsed.error) {
        throw new Error(parsed.error.message || 'Solana RPC returned an error');
      }
      return parsed.result;
    };

    try {
      const [balRes, splRes, token2022Res] = await Promise.all([
        rpcCall('getBalance', [walletAddress]),
        rpcCall('getTokenAccountsByOwner', [
          walletAddress,
          { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
          { encoding: 'jsonParsed' },
        ]),
        rpcCall('getTokenAccountsByOwner', [
          walletAddress,
          { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' },
          { encoding: 'jsonParsed' },
        ]),
      ]);

      const solLamports = Number((balRes as { value?: number } | null)?.value ?? 0);
      const solBalance = Number.isFinite(solLamports) ? solLamports / 1_000_000_000 : 0;

      const balanceMap = new Map<string, { balance: number; decimals: number; isNative: boolean }>();
      if (solBalance > 0.000001) {
        balanceMap.set(WSOL_MINT, { balance: solBalance, decimals: 9, isNative: true });
      }

      const rawAccounts = [
        ...(((splRes as { value?: unknown[] } | null)?.value ?? []) as Array<Record<string, unknown>>),
        ...(((token2022Res as { value?: unknown[] } | null)?.value ?? []) as Array<Record<string, unknown>>),
      ];

      for (const acc of rawAccounts) {
        const info = (
          (acc.account as { data?: { parsed?: { info?: Record<string, unknown> } } } | undefined)
            ?.data?.parsed?.info ?? null
        ) as {
          mint?: string;
          tokenAmount?: { uiAmount?: number; uiAmountString?: string; decimals?: number };
        } | null;
        if (!info?.mint || !isValidSolanaAddress(info.mint)) continue;
        const amount = Number(info.tokenAmount?.uiAmount ?? info.tokenAmount?.uiAmountString ?? 0);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const decimals = Number(info.tokenAmount?.decimals ?? 6);
        const existing = balanceMap.get(info.mint);
        if (existing) {
          existing.balance += amount;
        } else {
          balanceMap.set(info.mint, { balance: amount, decimals, isNative: false });
        }
      }

      const allMints = Array.from(balanceMap.keys()).slice(0, 30);
      let multiPayload: unknown = null;
      let pricePayload: unknown = null;

      if (allMints.length > 0) {
        const joined = allMints.join(',');
        const [multiOutcome, priceOutcome] = await Promise.all([
          fetchUpstreamCached({
            cacheKey: `tokens_multi:${routing.tier}:${joined}`,
            url: `${routing.onchainBaseUrl}/networks/solana/tokens/multi/${encodeURIComponent(joined)}?include=top_pools`,
            headers: routing.onchainHeaders,
            ttlSec: CACHE_TTL_POLICY.tokens_multi.ttlSec,
            source: routing.source,
            options,
          }),
          fetchUpstreamCached({
            cacheKey: `token_prices:${routing.tier}:${joined}`,
            url: `${routing.onchainBaseUrl}/simple/networks/solana/token_price/${encodeURIComponent(joined)}?include_24hr_price_change=true`,
            headers: routing.onchainHeaders,
            ttlSec: CACHE_TTL_POLICY.token_prices.ttlSec,
            source: routing.source,
            options,
          }),
        ]);
        if (multiOutcome.ok) multiPayload = multiOutcome.data;
        if (priceOutcome.ok) pricePayload = priceOutcome.data;
      }

      const priceAttrs = (
        (pricePayload as { data?: { attributes?: Record<string, unknown> } } | null)?.data
          ?.attributes ?? {}
      ) as {
        token_prices?: Record<string, string | number | null>;
        h24_price_change_percentage?: Record<string, string | number | null>;
      };

      const multiRoot = (multiPayload ?? {}) as {
        data?: Array<{
          id?: string;
          attributes?: Record<string, unknown>;
          relationships?: { top_pools?: { data?: Array<{ id?: string }> } };
        }>;
        included?: Array<{
          id?: string;
          type?: string;
          attributes?: Record<string, unknown>;
          relationships?: {
            base_token?: { data?: { id?: string } };
            quote_token?: { data?: { id?: string } };
          };
        }>;
      };

      const metaByMint = new Map<
        string,
        {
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
      >();

      const includedPools = Array.isArray(multiRoot.included)
        ? multiRoot.included.filter((i) => i && i.type === 'pool')
        : [];

      for (const item of Array.isArray(multiRoot.data) ? multiRoot.data : []) {
        const attrs = item.attributes ?? {};
        const mint =
          (typeof attrs.address === 'string' && attrs.address.trim()) ||
          (typeof item.id === 'string' ? item.id.replace(/^solana_/, '').trim() : '');
        if (!mint) continue;

        const relPoolId = item.relationships?.top_pools?.data?.[0]?.id;
        const matchedPool = includedPools.find((p) => p.id === relPoolId);
        const topPoolAddress =
          mint === WSOL_MINT
            ? 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'
            : (typeof matchedPool?.attributes?.address === 'string'
                ? matchedPool.attributes.address.trim()
                : typeof relPoolId === 'string'
                  ? relPoolId.replace(/^solana_/, '').trim()
                  : null) || null;

        const poolReserve = Number(matchedPool?.attributes?.reserve_in_usd ?? NaN);
        const tokenReserve = Number(attrs.total_reserve_in_usd ?? NaN);
        const reserveUsd = Number.isFinite(tokenReserve)
          ? tokenReserve
          : Number.isFinite(poolReserve)
            ? poolReserve
            : null;
        const volObj = (attrs.volume_usd ?? {}) as Record<string, unknown>;
        const priceNum = Number(attrs.price_usd ?? NaN);
        const fdvNum = Number(attrs.fdv_usd ?? NaN);
        const mcapNum = Number(attrs.market_cap_usd ?? NaN);
        const volNum = Number(volObj.h24 ?? NaN);

        metaByMint.set(mint, {
          symbol:
            mint === WSOL_MINT
              ? 'SOL'
              : typeof attrs.symbol === 'string' && attrs.symbol.trim()
                ? attrs.symbol.trim()
                : mint.slice(0, 4),
          name:
            mint === WSOL_MINT
              ? 'Solana'
              : typeof attrs.name === 'string' && attrs.name.trim()
                ? attrs.name.trim()
                : 'Solana Token',
          imageUrl:
            typeof attrs.image_url === 'string' && attrs.image_url.trim()
              ? attrs.image_url.trim()
              : null,
          priceUsd: Number.isFinite(priceNum) ? priceNum : null,
          reserveUsd,
          fdvUsd: Number.isFinite(fdvNum) ? fdvNum : null,
          marketCapUsd: Number.isFinite(mcapNum) ? mcapNum : null,
          volume24hUsd: Number.isFinite(volNum) ? volNum : null,
          coingeckoCoinId:
            typeof attrs.coingecko_coin_id === 'string' && attrs.coingecko_coin_id.trim()
              ? attrs.coingecko_coin_id.trim()
              : null,
          topPoolAddress,
        });
      }

      const holdings = Array.from(balanceMap.entries()).map(([mint, info]) => {
        const meta = metaByMint.get(mint);
        const fallbackPrice = Number(priceAttrs.token_prices?.[mint] ?? NaN);
        const priceUsd = meta?.priceUsd ?? (Number.isFinite(fallbackPrice) ? fallbackPrice : null);
        const changeRaw = Number(priceAttrs.h24_price_change_percentage?.[mint] ?? NaN);
        const change24h = Number.isFinite(changeRaw) ? changeRaw : null;
        const valueUsd = priceUsd !== null ? info.balance * priceUsd : null;
        const reserveUsd = meta?.reserveUsd ?? null;
        const isLowLiquidity =
          !info.isNative && reserveUsd !== null && reserveUsd < 10_000;

        return {
          mint,
          symbol: meta?.symbol ?? (info.isNative ? 'SOL' : `${mint.slice(0, 4)}...`),
          name: meta?.name ?? (info.isNative ? 'Solana' : 'Unknown Token'),
          balance: info.balance,
          decimals: info.decimals,
          isNative: info.isNative,
          priceUsd,
          change24h,
          valueUsd,
          reserveUsd,
          fdvUsd: meta?.fdvUsd ?? null,
          marketCapUsd: meta?.marketCapUsd ?? null,
          volume24hUsd: meta?.volume24hUsd ?? null,
          imageUrl: meta?.imageUrl ?? null,
          coingeckoCoinId: meta?.coingeckoCoinId ?? null,
          topPoolAddress: meta?.topPoolAddress ?? null,
          isLowLiquidity,
        };
      });

      holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

      let totalValueUsd = 0;
      let weightedPrevUsd = 0;
      let excludedUsd = 0;
      let excludedCount = 0;

      for (const h of holdings) {
        if (h.valueUsd === null) continue;
        if (h.isLowLiquidity) {
          excludedUsd += h.valueUsd;
          excludedCount += 1;
          continue;
        }
        if (h.valueUsd >= 1) {
          totalValueUsd += h.valueUsd;
          if (h.change24h !== null && h.change24h > -99.9) {
            weightedPrevUsd += h.valueUsd / (1 + h.change24h / 100);
          } else {
            weightedPrevUsd += h.valueUsd;
          }
        }
      }

      const change24hUsd = totalValueUsd > 0 ? totalValueUsd - weightedPrevUsd : null;
      const change24hPct =
        weightedPrevUsd > 0 && change24hUsd !== null
          ? (change24hUsd / weightedPrevUsd) * 100
          : null;

      const portfolioData = {
        address: walletAddress,
        chain: 'solana',
        fetchedAt: new Date(nowFn()).toISOString(),
        holdings,
        totals: {
          valueUsd: totalValueUsd,
          change24hUsd,
          change24hPct,
          excludedUsd,
          excludedCount,
        },
      };

      const storedAt = nowFn();
      cacheSet(cacheKey, {
        data: portfolioData,
        storedAt,
        freshUntil: storedAt + policy.ttlSec * 1000,
        staleUntil: storedAt + Math.max(STALE_MAX_AGE_MS, policy.ttlSec * 1000),
        source: routing.source,
      });

      return {
        status: 200,
        cacheControl: buildCacheControlHeader(action, false),
        body: {
          source: routing.source,
          tier: routing.tier,
          stale: false,
          cached: false,
          data: portfolioData,
        },
      };
    } catch (err) {
      const stale = cacheGetStale(cacheKey, nowFn());
      if (stale) {
        return {
          status: 200,
          cacheControl: buildCacheControlHeader(action, true),
          body: {
            source: stale.source,
            tier: routing.tier,
            stale: true,
            cached: true,
            data: stale.data,
          },
        };
      }
      return {
        status: 502,
        cacheControl: 'no-store',
        body: {
          error: err instanceof Error ? err.message : 'Unable to fetch Solana wallet portfolio',
        },
      };
    }
  }

  if (
    action === 'wallet_balances' ||
    action === 'wallet_pnl' ||
    action === 'wallet_trades' ||
    action === 'wallet_transfers'
  ) {
    const address = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(address)) {
      return badRequest('Invalid Solana wallet address');
    }

    // CoinGecko Onchain Wallets API (Solana) requires Analyst/Pro tier
    if (routing.tier !== 'pro') {
      return {
        status: 200,
        cacheControl: buildCacheControlHeader(action, false),
        body: {
          source: 'coingecko',
          tier: routing.tier,
          degraded: true,
          available: false,
          reason: 'pro_tier_required',
          message:
            'CoinGecko Onchain Solana Wallet Data (balances, PnL, trades, transfers) requires Analyst/Pro API tier.',
          data: null,
        },
      };
    }

    let target = '';
    let cacheKey = '';

    if (action === 'wallet_balances') {
      target = `${routing.onchainBaseUrl}/wallets/${encodeURIComponent(address)}/balances?networks=solana`;
      cacheKey = `wallet_balances:${routing.tier}:${address}`;
    } else if (action === 'wallet_pnl') {
      const VALID_PNL_SORTS = new Set([
        'realized_pnl_usd_desc',
        'unrealized_pnl_usd_desc',
        'total_buy_usd_desc',
        'total_sell_usd_desc',
      ]);
      const rawSort = url.searchParams.get('sort')?.trim() || 'realized_pnl_usd_desc';
      const sort = VALID_PNL_SORTS.has(rawSort) ? rawSort : 'realized_pnl_usd_desc';
      const perPageRaw = Number.parseInt(url.searchParams.get('per_page') || '50', 10);
      const perPage = Number.isFinite(perPageRaw) ? Math.min(100, Math.max(1, perPageRaw)) : 50;
      target = `${routing.onchainBaseUrl}/wallets/${encodeURIComponent(address)}/pnl?networks=solana&sort=${encodeURIComponent(sort)}&per_page=${perPage}`;
      cacheKey = `wallet_pnl:${routing.tier}:${address}:${sort}:${perPage}`;
    } else if (action === 'wallet_trades') {
      target = `${routing.onchainBaseUrl}/networks/solana/wallets/${encodeURIComponent(address)}/trades`;
      cacheKey = `wallet_trades:${routing.tier}:${address}`;
    } else {
      target = `${routing.onchainBaseUrl}/networks/solana/wallets/${encodeURIComponent(address)}/transfers`;
      cacheKey = `wallet_transfers:${routing.tier}:${address}`;
    }

    const outcome = await fetchUpstreamCached({
      cacheKey,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: 'coingecko',
      options,
    });

    if (
      !outcome.ok &&
      (outcome.status === 401 ||
        outcome.status === 403 ||
        outcome.errorCode === 10010 ||
        outcome.errorCode === 10011)
    ) {
      return {
        status: 200,
        cacheControl: 'public, s-maxage=60, stale-while-revalidate=120',
        body: {
          source: 'coingecko',
          tier: routing.tier,
          degraded: true,
          available: false,
          reason: 'upstream_plan_restricted',
          message: 'CoinGecko Onchain Wallet Data endpoint is not enabled for the configured API key.',
          data: null,
        },
      };
    }

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        degraded: false,
        available: true,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'token') {
    const address = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(address)) {
      return badRequest('Invalid Solana token mint address');
    }
    const target = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `token:${routing.tier}:${address}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        topPoolAddress: extractTopPoolAddressFromTokenPayload(outcome.data, address),
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'token_info') {
    const address = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(address)) {
      return badRequest('Invalid Solana token mint address');
    }
    const target = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}/info`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `token_info:${routing.tier}:${address}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'top_holders') {
    const address = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(address)) {
      return badRequest('Invalid Solana token mint address');
    }

    // Strictly gated behind Pro/Analyst tier — never burn Demo quota or emit raw 403/10010/10011
    if (routing.tier !== 'pro') {
      return {
        status: 200,
        cacheControl: buildCacheControlHeader(action, false),
        body: {
          source: 'coingecko',
          tier: routing.tier,
          degraded: true,
          available: false,
          reason: 'pro_tier_required',
          message:
            'Top holders breakdown requires CoinGecko Analyst/Pro API tier. Use token_info holder distribution on Demo tier.',
          data: null,
        },
      };
    }

    const target = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}/top_holders`;
    const outcome = await fetchUpstreamCached({
      cacheKey: `top_holders:${routing.tier}:${address}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: 'coingecko',
      options,
    });

    // Gracefully degrade plan-restricted responses rather than crashing consumer UI
    if (
      !outcome.ok &&
      (outcome.status === 401 ||
        outcome.status === 403 ||
        outcome.errorCode === 10010 ||
        outcome.errorCode === 10011)
    ) {
      return {
        status: 200,
        cacheControl: 'public, s-maxage=60, stale-while-revalidate=120',
        body: {
          source: 'coingecko',
          tier: routing.tier,
          degraded: true,
          available: false,
          reason: 'upstream_plan_restricted',
          message: 'Top holders endpoint is not enabled for the configured API key.',
          data: null,
        },
      };
    }

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        degraded: false,
        available: true,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'token_check') {
    const address = url.searchParams.get('address')?.trim();
    if (!isValidSolanaAddress(address)) {
      return badRequest('Invalid Solana token mint address');
    }

    const tokenUrl = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`;
    const infoUrl = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}/info`;

    const tokenPromise = fetchUpstreamCached({
      cacheKey: `token:${routing.tier}:${address}`,
      url: tokenUrl,
      headers: routing.onchainHeaders,
      ttlSec: CACHE_TTL_POLICY.token.ttlSec,
      source: routing.source,
      options,
    });

    const infoPromise = fetchUpstreamCached({
      cacheKey: `token_info:${routing.tier}:${address}`,
      url: infoUrl,
      headers: routing.onchainHeaders,
      ttlSec: CACHE_TTL_POLICY.token_info.ttlSec,
      source: routing.source,
      options,
    });

    const holdersPromise: Promise<UpstreamFetchOutcome | null> =
      routing.tier === 'pro'
        ? fetchUpstreamCached({
            cacheKey: `top_holders:${routing.tier}:${address}`,
            url: `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(address)}/top_holders`,
            headers: routing.onchainHeaders,
            ttlSec: CACHE_TTL_POLICY.top_holders.ttlSec,
            source: 'coingecko',
            options,
          })
        : Promise.resolve(null);

    const [tokenOutcome, infoOutcome, holdersOutcome] = await Promise.all([
      tokenPromise,
      infoPromise,
      holdersPromise,
    ]);

    if (!tokenOutcome.ok) {
      return {
        status: tokenOutcome.status,
        cacheControl: 'no-store',
        body: { error: tokenOutcome.error, errorCode: tokenOutcome.errorCode },
      };
    }

    const topPoolAddress = extractTopPoolAddressFromTokenPayload(tokenOutcome.data, address);
    const stale = Boolean(tokenOutcome.stale || (infoOutcome.ok && infoOutcome.stale));
    const topHoldersMeta =
      routing.tier !== 'pro'
        ? { available: false, degraded: true, reason: 'pro_tier_required' }
        : holdersOutcome?.ok
          ? { available: true, degraded: false }
          : {
              available: false,
              degraded: true,
              reason:
                holdersOutcome?.status === 401 || holdersOutcome?.status === 403
                  ? 'upstream_plan_restricted'
                  : 'unavailable',
            };

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, stale),
      body: {
        source: tokenOutcome.source,
        tier: routing.tier,
        stale,
        cached: tokenOutcome.cached && (!infoOutcome.ok || infoOutcome.cached),
        ...(tokenOutcome.warning ? { warning: tokenOutcome.warning } : {}),
        data: {
          address,
          topPoolAddress,
          token: tokenOutcome.data,
          info: infoOutcome.ok ? infoOutcome.data : null,
          topHolders: holdersOutcome?.ok ? holdersOutcome.data : null,
          topHoldersMeta,
        },
      },
    };
  }

  if (action === 'ohlcv') {
    const poolParam = url.searchParams.get('pool')?.trim() || '';
    const addressParam = url.searchParams.get('address')?.trim() || '';

    if (!poolParam && !addressParam) {
      return badRequest('Provide a valid Solana pool or token address for OHLCV');
    }
    if (poolParam && !isValidSolanaAddress(poolParam)) {
      return badRequest('Invalid Solana pool address');
    }
    if (addressParam && !isValidSolanaAddress(addressParam)) {
      return badRequest('Invalid Solana token mint address');
    }

    const timeframeRaw = (url.searchParams.get('timeframe') || 'hour').trim().toLowerCase();
    if (!VALID_TIMEFRAMES.has(timeframeRaw as OhlcvTimeframe)) {
      return badRequest('Invalid OHLCV timeframe (allowed: minute, hour, day)');
    }
    const timeframe = timeframeRaw as OhlcvTimeframe;

    const defaultAggregate = timeframe === 'minute' ? '15' : '1';
    const aggregate = (url.searchParams.get('aggregate') || defaultAggregate).trim();
    if (!VALID_AGGREGATES_BY_TIMEFRAME[timeframe].has(aggregate)) {
      return badRequest(
        `Invalid aggregate "${aggregate}" for timeframe "${timeframe}" (allowed: ${Array.from(VALID_AGGREGATES_BY_TIMEFRAME[timeframe]).join(', ')})`,
      );
    }

    const limitRaw = Number(url.searchParams.get('limit') || '100');
    const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(1000, limitRaw)) : 100;

    const currencyRaw = (url.searchParams.get('currency') || 'usd').trim().toLowerCase();
    const currency = currencyRaw === 'token' ? 'token' : 'usd';
    const tokenSideRaw = (url.searchParams.get('token') || 'base').trim().toLowerCase();
    const tokenSide = tokenSideRaw === 'quote' ? 'quote' : 'base';

    let targetUrl: string;
    let cacheKey: string;
    let resolvedPoolAddress: string | null = poolParam || null;
    let resolutionMode: 'pool_direct' | 'pool_from_top_pools' | 'token_pro_direct';

    if (poolParam) {
      resolutionMode = 'pool_direct';
      targetUrl =
        `${routing.onchainBaseUrl}/networks/solana/pools/${encodeURIComponent(poolParam)}/ohlcv/${timeframe}` +
        `?aggregate=${aggregate}&limit=${limit}&currency=${currency}&token=${tokenSide}`;
      cacheKey = `ohlcv:pool:${routing.tier}:${poolParam}:${timeframe}:${aggregate}:${limit}:${currency}:${tokenSide}`;
    } else if (routing.tier === 'pro') {
      // Analyst/Pro tier supports direct token-level OHLCV endpoint
      resolutionMode = 'token_pro_direct';
      targetUrl =
        `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(addressParam)}/ohlcv/${timeframe}` +
        `?aggregate=${aggregate}&limit=${limit}&currency=${currency}`;
      cacheKey = `ohlcv:token:${routing.tier}:${addressParam}:${timeframe}:${aggregate}:${limit}:${currency}`;
    } else {
      // Demo & keyless tiers MUST use pool-level OHLCV by resolving top_pools[0] from cached token detail
      const tokenLookupUrl = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(addressParam)}?include=top_pools`;
      const tokenOutcome = await fetchUpstreamCached({
        cacheKey: `token:${routing.tier}:${addressParam}`,
        url: tokenLookupUrl,
        headers: routing.onchainHeaders,
        ttlSec: CACHE_TTL_POLICY.token.ttlSec,
        source: routing.source,
        options,
      });

      if (!tokenOutcome.ok) {
        return {
          status: tokenOutcome.status,
          cacheControl: 'no-store',
          body: { error: tokenOutcome.error, errorCode: tokenOutcome.errorCode },
        };
      }

      resolvedPoolAddress = extractTopPoolAddressFromTokenPayload(tokenOutcome.data, addressParam);
      if (!resolvedPoolAddress) {
        return {
          status: 404,
          cacheControl: 'no-store',
          body: { error: 'No active Solana liquidity pool found for this token' },
        };
      }

      resolutionMode = 'pool_from_top_pools';
      targetUrl =
        `${routing.onchainBaseUrl}/networks/solana/pools/${encodeURIComponent(resolvedPoolAddress)}/ohlcv/${timeframe}` +
        `?aggregate=${aggregate}&limit=${limit}&currency=${currency}&token=${tokenSide}`;
      cacheKey = `ohlcv:pool:${routing.tier}:${resolvedPoolAddress}:${timeframe}:${aggregate}:${limit}:${currency}:${tokenSide}`;
    }

    const outcome = await fetchUpstreamCached({
      cacheKey,
      url: targetUrl,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        resolvedPoolAddress,
        resolutionMode,
        timeframe,
        aggregate: Number(aggregate),
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'pool_trades') {
    const poolParam = url.searchParams.get('pool')?.trim() || '';
    const addressParam = url.searchParams.get('address')?.trim() || '';

    if (!poolParam && !addressParam) {
      return badRequest('Provide a valid Solana pool or token address for pool_trades');
    }
    if (poolParam && !isValidSolanaAddress(poolParam)) {
      return badRequest('Invalid Solana pool address');
    }
    if (addressParam && !isValidSolanaAddress(addressParam)) {
      return badRequest('Invalid Solana token mint address');
    }

    let resolvedPoolAddress = poolParam;
    if (!resolvedPoolAddress && addressParam) {
      const tokenLookupUrl = `${routing.onchainBaseUrl}/networks/solana/tokens/${encodeURIComponent(addressParam)}?include=top_pools`;
      const tokenOutcome = await fetchUpstreamCached({
        cacheKey: `token:${routing.tier}:${addressParam}`,
        url: tokenLookupUrl,
        headers: routing.onchainHeaders,
        ttlSec: CACHE_TTL_POLICY.token.ttlSec,
        source: routing.source,
        options,
      });
      if (!tokenOutcome.ok) {
        return {
          status: tokenOutcome.status,
          cacheControl: 'no-store',
          body: { error: tokenOutcome.error, errorCode: tokenOutcome.errorCode },
        };
      }
      const extracted = extractTopPoolAddressFromTokenPayload(tokenOutcome.data, addressParam);
      if (!extracted) {
        return {
          status: 404,
          cacheControl: 'no-store',
          body: { error: 'No active Solana liquidity pool found for this token' },
        };
      }
      resolvedPoolAddress = extracted;
    }

    const minUsdRaw = url.searchParams.get('trade_volume_in_usd_greater_than')?.trim();
    let minUsdQuery = '';
    if (minUsdRaw) {
      const parsedMin = Number(minUsdRaw);
      if (!Number.isFinite(parsedMin) || parsedMin < 0) {
        return badRequest('Invalid trade_volume_in_usd_greater_than parameter');
      }
      minUsdQuery = `?trade_volume_in_usd_greater_than=${encodeURIComponent(String(parsedMin))}`;
    }

    const target = `${routing.onchainBaseUrl}/networks/solana/pools/${encodeURIComponent(resolvedPoolAddress)}/trades${minUsdQuery}`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `pool_trades:${routing.tier}:${resolvedPoolAddress}:${minUsdRaw || '0'}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        resolvedPoolAddress,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'trending') {
    const page = parsePage(url.searchParams.get('page'));
    const durationRaw = url.searchParams.get('duration')?.trim().toLowerCase() || '';
    if (durationRaw && !VALID_TRENDING_DURATIONS.has(durationRaw)) {
      return badRequest('Invalid trending duration (allowed: 5m, 1h, 6h, 24h)');
    }
    const durationParam = durationRaw ? `&duration=${encodeURIComponent(durationRaw)}` : '';
    const target = `${routing.onchainBaseUrl}/networks/solana/trending_pools?include=base_token,quote_token&page=${page}${durationParam}`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `trending:${routing.tier}:${page}:${durationRaw || 'default'}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  if (action === 'new_pools') {
    const page = parsePage(url.searchParams.get('page'));
    const target = `${routing.onchainBaseUrl}/networks/solana/new_pools?include=base_token,quote_token&page=${page}`;

    const outcome = await fetchUpstreamCached({
      cacheKey: `new_pools:${routing.tier}:${page}`,
      url: target,
      headers: routing.onchainHeaders,
      ttlSec: policy.ttlSec,
      source: routing.source,
      options,
    });

    if (!outcome.ok) {
      return {
        status: outcome.status,
        cacheControl: 'no-store',
        body: { error: outcome.error, errorCode: outcome.errorCode },
      };
    }

    return {
      status: 200,
      cacheControl: buildCacheControlHeader(action, outcome.stale),
      body: {
        source: outcome.source,
        tier: routing.tier,
        stale: outcome.stale,
        cached: outcome.cached,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        data: outcome.data,
      },
    };
  }

  // action === 'search'
  const query = (url.searchParams.get('query') ?? url.searchParams.get('q') ?? '').trim();
  if (query.length < 1 || query.length > 64) {
    return badRequest('Search query must be between 1 and 64 characters');
  }
  const page = parsePage(url.searchParams.get('page'));
  const target = `${routing.onchainBaseUrl}/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token,quote_token&page=${page}`;

  const outcome = await fetchUpstreamCached({
    cacheKey: `search:${routing.tier}:${query}:${page}`,
    url: target,
    headers: routing.onchainHeaders,
    ttlSec: policy.ttlSec,
    source: routing.source,
    options,
  });

  if (!outcome.ok) {
    return {
      status: outcome.status,
      cacheControl: 'no-store',
      body: { error: outcome.error, errorCode: outcome.errorCode },
    };
  }

  return {
    status: 200,
    cacheControl: buildCacheControlHeader(action, outcome.stale),
    body: {
      source: outcome.source,
      tier: routing.tier,
      stale: outcome.stale,
      cached: outcome.cached,
      ...(outcome.warning ? { warning: outcome.warning } : {}),
      data: outcome.data,
    },
  };
}

const ALLOWED_LOGO_HOSTS = new Set([
  'coin-images.coingecko.com',
  'assets.coingecko.com',
  'static.geckoterminal.com',
]);

const logoProxyCache = new Map<
  string,
  { contentType: string; bytes: Buffer; expiresAt: number }
>();

const ALLOWED_RASTER_LOGO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const MAX_LOGO_BYTES = 512 * 1024;

function applyLogoSecurityHeaders(res: ServerResponse, contentType: string): void {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
}

async function handleTokenLogoProxy(
  rawUrl: string,
  res: ServerResponse,
): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid logo URL' }));
    return;
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_LOGO_HOSTS.has(parsed.hostname)) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Logo host not allowed' }));
    return;
  }

  const cacheKey = parsed.toString();
  const cached = logoProxyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    applyLogoSecurityHeaders(res, cached.contentType);
    res.statusCode = 200;
    res.end(cached.bytes);
    return;
  }

  try {
    const upstream = await fetch(cacheKey, {
      redirect: 'error',
      headers: {
        Accept: 'image/webp,image/png,image/jpeg,image/avif;q=0.9',
        'User-Agent': 'CerriaSolanaApp/1.0',
      },
      signal: AbortSignal.timeout(8_000),
    });

    if (!upstream.ok) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.statusCode = upstream.status;
      res.end();
      return;
    }

    const rawContentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_RASTER_LOGO_MIMES.has(rawContentType)) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 415;
      res.end();
      return;
    }

    const declaredLen = Number(upstream.headers.get('content-length') || '0');
    if (Number.isFinite(declaredLen) && declaredLen > MAX_LOGO_BYTES) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 413;
      res.end();
      return;
    }

    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_LOGO_BYTES) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 413;
      res.end();
      return;
    }

    if (logoProxyCache.size >= 150) {
      const oldestKey = logoProxyCache.keys().next().value;
      if (oldestKey) logoProxyCache.delete(oldestKey);
    }
    logoProxyCache.set(cacheKey, {
      contentType: rawContentType,
      bytes,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    });

    applyLogoSecurityHeaders(res, rawContentType);
    res.statusCode = 200;
    res.end(bytes);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 502;
    res.end();
  }
}

export async function handleCoinGeckoRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost');
  if (reqUrl.searchParams.get('action') === 'token_logo') {
    const targetUrl = reqUrl.searchParams.get('url') || '';
    await handleTokenLogoProxy(targetUrl, res);
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const result = await executeCoinGeckoAction(req.url || '/');
    res.setHeader('Cache-Control', result.cacheControl);
    res.statusCode = result.status;
    res.end(JSON.stringify(result.body));
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 500;
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'CoinGecko proxy error',
      }),
    );
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  return handleCoinGeckoRequest(req, res);
}
