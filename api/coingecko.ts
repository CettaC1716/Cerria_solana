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

export function extractTopPoolAddressFromTokenPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as {
    data?: {
      relationships?: {
        top_pools?: {
          data?: Array<{ id?: string; type?: string }>;
        };
      };
    };
    included?: Array<{
      id?: string;
      type?: string;
      attributes?: { address?: string };
    }>;
  };

  const includedPools = Array.isArray(root.included)
    ? root.included.filter((item) => item && item.type === 'pool')
    : [];

  const relTopPools = root.data?.relationships?.top_pools?.data;
  if (Array.isArray(relTopPools) && relTopPools.length > 0) {
    const firstId = relTopPools[0]?.id;
    if (typeof firstId === 'string') {
      const matchedIncluded = includedPools.find((pool) => pool.id === firstId);
      const includedAddr = matchedIncluded?.attributes?.address?.trim();
      if (isValidSolanaAddress(includedAddr)) {
        return includedAddr;
      }
      const stripped = firstId.replace(/^solana_/, '').trim();
      if (isValidSolanaAddress(stripped)) {
        return stripped;
      }
    }
  }

  for (const pool of includedPools) {
    const addr = pool.attributes?.address?.trim();
    if (isValidSolanaAddress(addr)) {
      return addr;
    }
    const stripped = typeof pool.id === 'string' ? pool.id.replace(/^solana_/, '').trim() : '';
    if (isValidSolanaAddress(stripped)) {
      return stripped;
    }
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
        topPoolAddress: extractTopPoolAddressFromTokenPayload(outcome.data),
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

    const topPoolAddress = extractTopPoolAddressFromTokenPayload(tokenOutcome.data);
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

      resolvedPoolAddress = extractTopPoolAddressFromTokenPayload(tokenOutcome.data);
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
      const extracted = extractTopPoolAddressFromTokenPayload(tokenOutcome.data);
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

export async function handleCoinGeckoRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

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
