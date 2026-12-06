import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearCoinGeckoProxyCache,
  executeCoinGeckoAction,
  extractTopPoolAddressFromTokenPayload,
  isValidSolanaAddress,
  resolveCoinGeckoRouting,
} from '../../api/coingecko';
import {
  checkSolanaTokenByAddress,
  clearCoinGeckoClientCache,
  computeSolanaMarketMood,
  fetchSolanaEcosystemMarkets,
  fetchSolanaNewPools,
  fetchSolanaOhlcv,
  fetchSolanaPoolTrades,
  fetchSolanaSimplePrices,
  fetchSolanaTokenCheck,
  fetchSolanaTokenPrices,
  fetchSolanaTopHolders,
  fetchSolanaTrendingPools,
  searchSolanaPools,
} from './coingecko';

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const JUP_POOL = 'C1MgLjobfoLeoKZPDkQ44gQ5L71gS2v6jV2P8kF2m9xR';

function makeJsonResponse(payload: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function makeSampleTokenPayload(mint = JUP_MINT, pool = JUP_POOL) {
  return {
    data: {
      id: `solana_${mint}`,
      type: 'token',
      attributes: {
        address: mint,
        name: 'Jupiter',
        symbol: 'JUP',
        decimals: 6,
        image_url: 'https://assets.example/jup.png',
        coingecko_coin_id: 'jupiter-exchange-solana',
        price_usd: '0.84',
        fdv_usd: '8400000000',
        market_cap_usd: '1134000000',
        total_reserve_in_usd: '18500000',
        volume_usd: { h24: '42000000' },
        price_change_percentage: { h24: '4.25' },
      },
      relationships: {
        top_pools: {
          data: [{ id: `solana_${pool}`, type: 'pool' }],
        },
      },
    },
    included: [
      {
        id: `solana_${pool}`,
        type: 'pool',
        attributes: {
          address: pool,
          name: 'JUP / USDC',
          base_token_price_usd: '0.84',
          reserve_in_usd: '18500000',
          volume_usd: { h24: '42000000' },
          price_change_percentage: { m5: '0.2', h1: '1.1', h6: '2.5', h24: '4.25' },
          pool_created_at: '2024-01-31T15:00:00Z',
        },
        relationships: {
          dex: { data: { id: 'raydium' } },
          base_token: { data: { id: `solana_${mint}` } },
          quote_token: { data: { id: `solana_${USDC_MINT}` } },
        },
      },
    ],
  };
}

function makeSampleTokenInfoPayload(mint = JUP_MINT) {
  return {
    data: {
      id: `solana_${mint}`,
      type: 'token',
      attributes: {
        address: mint,
        gt_score: 91.5,
        gt_score_details: { info: 100, pool: 95, transactions: 90, creation: 88, holders: 85 },
        mint_authority: 'no',
        freeze_authority: 'no',
        is_honeypot: false,
        developer_holding_percentage: '0.4',
        holders: {
          count: 420000,
          distribution_percentage: {
            top_10: '18.5',
            '11_20': '7.2',
            '21_40': '9.1',
            rest: '65.2',
          },
        },
        websites: ['https://jup.ag'],
        description: 'Solana swap aggregator governance token.',
      },
    },
  };
}

describe('CoinGecko proxy routing & validation (api/coingecko.ts)', () => {
  beforeEach(() => {
    clearCoinGeckoProxyCache();
  });

  it('strictly separates Demo, Pro, and Keyless routing and headers', () => {
    const demo = resolveCoinGeckoRouting({
      COINGECKO_API_KEY: 'CG-demo-secret',
      COINGECKO_API_TIER: 'demo',
    });
    assert.equal(demo.tier, 'demo');
    assert.equal(demo.baseUrl, 'https://api.coingecko.com/api/v3');
    assert.equal(demo.onchainBaseUrl, 'https://api.coingecko.com/api/v3/onchain');
    assert.equal(demo.headers['x-cg-demo-api-key'], 'CG-demo-secret');
    assert.equal(demo.headers['x-cg-pro-api-key'], undefined);

    const pro = resolveCoinGeckoRouting({
      COINGECKO_API_KEY: 'CG-pro-secret',
      COINGECKO_API_TIER: 'pro',
    });
    assert.equal(pro.tier, 'pro');
    assert.equal(pro.baseUrl, 'https://pro-api.coingecko.com/api/v3');
    assert.equal(pro.onchainBaseUrl, 'https://pro-api.coingecko.com/api/v3/onchain');
    assert.equal(pro.headers['x-cg-pro-api-key'], 'CG-pro-secret');
    assert.equal(pro.headers['x-cg-demo-api-key'], undefined);

    const keyless = resolveCoinGeckoRouting({});
    assert.equal(keyless.tier, 'keyless');
    assert.equal(keyless.baseUrl, 'https://api.coingecko.com/api/v3');
    assert.equal(keyless.onchainBaseUrl, 'https://api.geckoterminal.com/api/v2');
    assert.equal(keyless.headers['x-cg-demo-api-key'], undefined);
    assert.equal(keyless.headers['x-cg-pro-api-key'], undefined);
  });

  it('validates Base58 Solana addresses strictly while preserving case', () => {
    assert.equal(isValidSolanaAddress(JUP_MINT), true);
    assert.equal(isValidSolanaAddress(USDC_MINT), true);
    assert.equal(isValidSolanaAddress('too-short'), false);
    assert.equal(isValidSolanaAddress('0OIl11111111111111111111111111111111'), false);
    assert.equal(isValidSolanaAddress('alice.invalid.wallet'), false);
  });

  it('rejects invalid inputs before making any upstream calls (zero quota waste)', async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls += 1;
      return makeJsonResponse({});
    };
    const env = { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' };

    const badAction = await executeCoinGeckoAction('/api/coingecko?action=hack', { env, fetchFn });
    assert.equal(badAction.status, 400);

    const badMint = await executeCoinGeckoAction('/api/coingecko?action=token&address=0xdeadbeef', {
      env,
      fetchFn,
    });
    assert.equal(badMint.status, 400);

    const badTimeframe = await executeCoinGeckoAction(
      `/api/coingecko?action=ohlcv&pool=${JUP_POOL}&timeframe=week`,
      { env, fetchFn },
    );
    assert.equal(badTimeframe.status, 400);

    const badAggregate = await executeCoinGeckoAction(
      `/api/coingecko?action=ohlcv&pool=${JUP_POOL}&timeframe=minute&aggregate=7`,
      { env, fetchFn },
    );
    assert.equal(badAggregate.status, 400);

    const emptySearch = await executeCoinGeckoAction('/api/coingecko?action=search&query=   ', {
      env,
      fetchFn,
    });
    assert.equal(emptySearch.status, 400);

    assert.equal(calls, 0, 'Invalid requests must never hit upstream CoinGecko');
  });

  it('routes ohlcv on Demo through cached top_pools[0] -> pool OHLCV (never token OHLCV)', async () => {
    const requestedUrls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes(`/tokens/${JUP_MINT}?include=top_pools`)) {
        return makeJsonResponse(makeSampleTokenPayload());
      }
      if (url.includes(`/pools/${JUP_POOL}/ohlcv/minute`)) {
        return makeJsonResponse({
          data: {
            attributes: {
              ohlcv_list: [
                [1700000900, 0.82, 0.85, 0.81, 0.84, 150000],
                [1700000000, 0.80, 0.83, 0.79, 0.82, 120000],
              ],
            },
          },
        });
      }
      return makeJsonResponse({ error: 'unexpected url' }, 500);
    };

    const res = await executeCoinGeckoAction(
      `/api/coingecko?action=ohlcv&address=${JUP_MINT}&timeframe=minute&aggregate=15`,
      {
        env: { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' },
        fetchFn,
      },
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.resolutionMode, 'pool_from_top_pools');
    assert.equal(res.body.resolvedPoolAddress, JUP_POOL);
    assert.equal(requestedUrls.length, 2);
    assert.ok(requestedUrls[0].startsWith('https://api.coingecko.com/api/v3/onchain/networks/solana/tokens/'));
    assert.ok(requestedUrls[0].includes(JUP_MINT), 'Must preserve Base58 casing');
    assert.ok(
      requestedUrls[1].includes(`/pools/${JUP_POOL}/ohlcv/minute?aggregate=15`),
      'Must call pool-level OHLCV on Demo',
    );
    assert.ok(
      !requestedUrls.some((u) => u.includes('/tokens/') && u.includes('/ohlcv/')),
      'Demo tier must NEVER call token-level OHLCV endpoint',
    );
  });

  it('routes ohlcv on Pro directly to token-level OHLCV when given a token mint', async () => {
    const requestedUrls: string[] = [];
    const requestedHeaders: Array<HeadersInit | undefined> = [];
    const fetchFn: typeof fetch = async (input, init) => {
      requestedUrls.push(String(input));
      requestedHeaders.push(init?.headers);
      return makeJsonResponse({
        data: { attributes: { ohlcv_list: [[1700000000, 0.8, 0.85, 0.79, 0.84, 99999]] } },
      });
    };

    const res = await executeCoinGeckoAction(
      `/api/coingecko?action=ohlcv&address=${JUP_MINT}&timeframe=hour&aggregate=1`,
      {
        env: { COINGECKO_API_KEY: 'CG-pro', COINGECKO_API_TIER: 'pro' },
        fetchFn,
      },
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.resolutionMode, 'token_pro_direct');
    assert.equal(requestedUrls.length, 1);
    assert.ok(
      requestedUrls[0].startsWith(
        `https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${JUP_MINT}/ohlcv/hour`,
      ),
    );
    const hdrs = requestedHeaders[0] as Record<string, string>;
    assert.equal(hdrs['x-cg-pro-api-key'], 'CG-pro');
  });

  it('gates top_holders strictly to Pro tier without burning Demo quota', async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls += 1;
      return makeJsonResponse({});
    };

    const demoRes = await executeCoinGeckoAction(
      `/api/coingecko?action=top_holders&address=${JUP_MINT}`,
      {
        env: { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' },
        fetchFn,
      },
    );

    assert.equal(demoRes.status, 200);
    assert.equal(demoRes.body.available, false);
    assert.equal(demoRes.body.degraded, true);
    assert.equal(demoRes.body.reason, 'pro_tier_required');
    assert.equal(demoRes.body.data, null);
    assert.equal(calls, 0, 'Demo tier must not burn quota calling top_holders');

    // Also verify Pro gracefully degrades if upstream returns 403/10011
    const proRestrictedRes = await executeCoinGeckoAction(
      `/api/coingecko?action=top_holders&address=${JUP_MINT}`,
      {
        env: { COINGECKO_API_KEY: 'CG-pro', COINGECKO_API_TIER: 'pro' },
        fetchFn: async () =>
          makeJsonResponse({ status: { error_code: 10011, error_message: 'Plan restricted' } }, 403),
      },
    );
    assert.equal(proRestrictedRes.status, 200);
    assert.equal(proRestrictedRes.body.available, false);
    assert.equal(proRestrictedRes.body.degraded, true);
    assert.equal(proRestrictedRes.body.reason, 'upstream_plan_restricted');
  });

  it('aggregates token_check in 1 request and omits top_holders on Demo while including it on Pro', async () => {
    const demoUrls: string[] = [];
    const demoFetch: typeof fetch = async (input) => {
      const url = String(input);
      demoUrls.push(url);
      if (url.includes('/info')) return makeJsonResponse(makeSampleTokenInfoPayload());
      return makeJsonResponse(makeSampleTokenPayload());
    };

    const demoRes = await executeCoinGeckoAction(
      `/api/coingecko?action=token_check&address=${JUP_MINT}`,
      {
        env: { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' },
        fetchFn: demoFetch,
      },
    );
    assert.equal(demoRes.status, 200);
    assert.equal(demoUrls.length, 2);
    assert.ok(!demoUrls.some((u) => u.includes('top_holders')));
    const demoData = demoRes.body.data as Record<string, unknown>;
    assert.equal(demoData.topPoolAddress, JUP_POOL);
    assert.equal(demoData.topHolders, null);

    clearCoinGeckoProxyCache();

    const proUrls: string[] = [];
    const proFetch: typeof fetch = async (input) => {
      const url = String(input);
      proUrls.push(url);
      if (url.includes('/top_holders')) {
        return makeJsonResponse({
          data: {
            attributes: {
              holders: [{ rank: 1, address: USDC_MINT, percentage: '4.5', value: '1200000' }],
            },
          },
        });
      }
      if (url.includes('/info')) return makeJsonResponse(makeSampleTokenInfoPayload());
      return makeJsonResponse(makeSampleTokenPayload());
    };

    const proRes = await executeCoinGeckoAction(
      `/api/coingecko?action=token_check&address=${JUP_MINT}`,
      {
        env: { COINGECKO_API_KEY: 'CG-pro', COINGECKO_API_TIER: 'pro' },
        fetchFn: proFetch,
      },
    );
    assert.equal(proRes.status, 200);
    assert.equal(proUrls.length, 3);
    assert.ok(proUrls.some((u) => u.includes('/top_holders')));
  });

  it('deduplicates concurrent in-flight requests and serves cache hits within TTL', async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return makeJsonResponse([{ id: 'solana', symbol: 'sol', name: 'Solana', current_price: 180 }]);
    };
    const env = { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' };

    const [a, b] = await Promise.all([
      executeCoinGeckoAction('/api/coingecko?action=markets', { env, fetchFn }),
      executeCoinGeckoAction('/api/coingecko?action=markets', { env, fetchFn }),
    ]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(calls, 1, 'In-flight requests with same key must deduplicate to 1 upstream call');

    const c = await executeCoinGeckoAction('/api/coingecko?action=markets', { env, fetchFn });
    assert.equal(c.status, 200);
    assert.equal(c.body.cached, true);
    assert.equal(calls, 1, 'Subsequent request within TTL must hit server cache');
  });

  it('retries 429 with backoff and falls back to stale cache snapshot when rate-limited', async () => {
    let now = 1_000_000;
    let sleepCalls = 0;
    let attempt = 0;
    const env = { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' };

    // First populate warm cache
    const initial = await executeCoinGeckoAction('/api/coingecko?action=simple_price', {
      env,
      nowFn: () => now,
      fetchFn: async () => makeJsonResponse({ solana: { usd: 185.5, usd_24h_change: 3.1 } }),
    });
    assert.equal(initial.status, 200);
    assert.equal(initial.body.stale, false);

    // Advance past fresh TTL (20s) but within stale window (10m)
    now += 30_000;
    const staleFallback = await executeCoinGeckoAction('/api/coingecko?action=simple_price', {
      env,
      nowFn: () => now,
      retryBaseMs: 5,
      sleepFn: async () => {
        sleepCalls += 1;
      },
      fetchFn: async () => {
        attempt += 1;
        return makeJsonResponse({ error: 'Rate limit' }, 429);
      },
    });

    assert.equal(attempt, 2, 'Should retry once after initial 429');
    assert.equal(sleepCalls, 1, 'Should wait via backoff before retrying');
    assert.equal(staleFallback.status, 200, 'Should degrade gracefully to stale snapshot');
    assert.equal(staleFallback.body.stale, true);
    assert.deepEqual(staleFallback.body.data, { solana: { usd: 185.5, usd_24h_change: 3.1 } });
  });

  it('supports token_prices, pool_trades, trending, new_pools, and search with Base58 preservation', async () => {
    const urls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      urls.push(String(input));
      return makeJsonResponse({ data: [] });
    };
    const env = { COINGECKO_API_KEY: 'CG-demo', COINGECKO_API_TIER: 'demo' };

    const r1 = await executeCoinGeckoAction(
      `/api/coingecko?action=token_prices&addresses=${JUP_MINT},${USDC_MINT}`,
      { env, fetchFn },
    );
    assert.equal(r1.status, 200);
    assert.ok(decodeURIComponent(urls[0]).includes(`${JUP_MINT},${USDC_MINT}`));

    const r2 = await executeCoinGeckoAction(`/api/coingecko?action=pool_trades&pool=${JUP_POOL}`, {
      env,
      fetchFn,
    });
    assert.equal(r2.status, 200);
    assert.ok(urls[1].includes(`/pools/${JUP_POOL}/trades`));

    const r3 = await executeCoinGeckoAction('/api/coingecko?action=trending&duration=24h', {
      env,
      fetchFn,
    });
    assert.equal(r3.status, 200);
    assert.ok(urls[2].includes('/trending_pools?include=base_token,quote_token&page=1&duration=24h'));

    const r4 = await executeCoinGeckoAction('/api/coingecko?action=new_pools&page=2', {
      env,
      fetchFn,
    });
    assert.equal(r4.status, 200);
    assert.ok(urls[3].includes('/new_pools?include=base_token,quote_token&page=2'));

    const r5 = await executeCoinGeckoAction('/api/coingecko?action=search&query=BONK', {
      env,
      fetchFn,
    });
    assert.equal(r5.status, 200);
    assert.ok(urls[4].includes('/search/pools?query=BONK&network=solana'));
  });

  it('extracts top pool address cleanly from token payload', () => {
    assert.equal(extractTopPoolAddressFromTokenPayload(makeSampleTokenPayload()), JUP_POOL);
    assert.equal(extractTopPoolAddressFromTokenPayload({}), null);
  });
});

describe('CoinGecko browser client (src/lib/coingecko.ts)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCoinGeckoClientCache();
    globalThis.fetch = originalFetch;
  });

  it('maintains backward compatibility for fetchSolanaEcosystemMarkets & checkSolanaTokenByAddress with deduplication', async () => {
    let marketFetches = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/coingecko?action=markets')) {
        marketFetches += 1;
        await new Promise((r) => setTimeout(r, 5));
        return makeJsonResponse({
          source: 'coingecko',
          data: [
            {
              id: 'solana',
              symbol: 'sol',
              name: 'Solana',
              current_price: 182.4,
              price_change_percentage_24h: 3.4,
              sparkline_in_7d: { price: [170, 175, 182.4] },
            },
          ],
        });
      }
      if (url.startsWith('/api/coingecko?action=token&address=')) {
        return makeJsonResponse({
          source: 'coingecko',
          data: makeSampleTokenPayload(),
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const [m1, m2] = await Promise.all([
      fetchSolanaEcosystemMarkets(),
      fetchSolanaEcosystemMarkets(),
    ]);
    assert.equal(marketFetches, 1, 'Client must deduplicate concurrent market requests');
    assert.equal(m1.length, 1);
    assert.equal(m2[0].current_price, 182.4);

    const quickCheck = await checkSolanaTokenByAddress(JUP_MINT);
    assert.equal(quickCheck.address, JUP_MINT);
    assert.equal(quickCheck.symbol, 'JUP');
    assert.equal(quickCheck.priceUsd, 0.84);
    assert.equal(quickCheck.reserveUsd, 18_500_000);
    assert.equal(quickCheck.topPoolAddress, JUP_POOL);
  });

  it('parses full token_check, ohlcv, pool_trades, simple_price, token_prices, trending, new_pools, search, and degraded top_holders', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('action=token_check')) {
        return makeJsonResponse({
          source: 'coingecko',
          tier: 'demo',
          stale: false,
          data: {
            address: JUP_MINT,
            topPoolAddress: JUP_POOL,
            token: makeSampleTokenPayload(),
            info: makeSampleTokenInfoPayload(),
            topHolders: null,
            topHoldersMeta: { available: false, degraded: true, reason: 'pro_tier_required' },
          },
        });
      }
      if (url.includes('action=ohlcv')) {
        return makeJsonResponse({
          source: 'coingecko',
          tier: 'demo',
          resolvedPoolAddress: JUP_POOL,
          resolutionMode: 'pool_from_top_pools',
          data: {
            data: {
              id: `solana_${JUP_POOL}`,
              type: 'ohlcv_request_response',
              attributes: {
                ohlcv_list: [
                  [1700003600, 0.82, 0.86, 0.81, 0.84, 210000],
                  [1700000000, 0.78, 0.83, 0.77, 0.82, 180000],
                ],
              },
            },
          },
        });
      }
      if (url.includes('action=pool_trades')) {
        return makeJsonResponse({
          source: 'coingecko',
          resolvedPoolAddress: JUP_POOL,
          data: {
            data: [
              {
                id: 't1',
                attributes: {
                  tx_hash: '5xSigBuy1',
                  block_timestamp: '2026-12-06T05:00:00Z',
                  kind: 'buy',
                  volume_in_usd: '300',
                  price_to_in_usd: '0.84',
                  from_token_amount: '300',
                  to_token_amount: '357',
                  tx_from_address: USDC_MINT,
                },
              },
              {
                id: 't2',
                attributes: {
                  tx_hash: '5xSigSell1',
                  block_timestamp: '2026-12-06T04:59:00Z',
                  kind: 'sell',
                  volume_in_usd: '100',
                  price_from_in_usd: '0.83',
                  from_token_amount: '120',
                  to_token_amount: '100',
                  tx_from_address: JUP_MINT,
                },
              },
            ],
          },
        });
      }
      if (url.includes('action=simple_price')) {
        return makeJsonResponse({
          source: 'coingecko',
          data: { solana: { usd: 190, usd_24h_change: 2.1 }, 'usd-coin': { usd: 1 } },
        });
      }
      if (url.includes('action=token_prices')) {
        return makeJsonResponse({
          source: 'coingecko',
          data: {
            data: {
              attributes: {
                token_prices: { [JUP_MINT]: '0.84' },
                h24_price_change_percentage: { [JUP_MINT]: '4.25' },
              },
            },
          },
        });
      }
      if (url.includes('action=trending') || url.includes('action=new_pools') || url.includes('action=search')) {
        return makeJsonResponse({
          source: 'coingecko',
          data: {
            data: [makeSampleTokenPayload().included[0]],
            included: [makeSampleTokenPayload().data],
          },
        });
      }
      if (url.includes('action=top_holders')) {
        return makeJsonResponse({
          source: 'coingecko',
          tier: 'demo',
          available: false,
          degraded: true,
          reason: 'pro_tier_required',
          data: null,
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const full = await fetchSolanaTokenCheck(JUP_MINT);
    assert.equal(full.symbol, 'JUP');
    assert.equal(full.security?.gtScore, 91.5);
    assert.equal(full.security?.top10HoldersPct, 18.5);
    assert.equal(full.topHoldersAvailable, false);

    const ohlcv = await fetchSolanaOhlcv({ address: JUP_MINT, timeframe: 'hour', aggregate: 1 });
    assert.equal(ohlcv.resolutionMode, 'pool_from_top_pools');
    assert.equal(ohlcv.candles.length, 2);
    assert.equal(ohlcv.candles[0].timestamp, 1700000000, 'Candles must be sorted ascending');
    assert.equal(ohlcv.candles[1].timestamp, 1700003600);

    const trades = await fetchSolanaPoolTrades(JUP_POOL);
    assert.equal(trades.buyCount, 1);
    assert.equal(trades.sellCount, 1);
    assert.equal(trades.buyPressurePct, 75);

    const spot = await fetchSolanaSimplePrices();
    assert.equal(spot.solana?.usd, 190);

    const prices = await fetchSolanaTokenPrices([JUP_MINT]);
    assert.equal(prices[JUP_MINT].priceUsd, 0.84);

    const trending = await fetchSolanaTrendingPools();
    assert.equal(trending[0].address, JUP_POOL);
    assert.equal(trending[0].baseTokenSymbol, 'JUP');

    const newPools = await fetchSolanaNewPools();
    assert.equal(newPools.length, 1);

    const search = await searchSolanaPools('JUP');
    assert.equal(search[0].address, JUP_POOL);

    const holders = await fetchSolanaTopHolders(JUP_MINT);
    assert.equal(holders.available, false);
    assert.equal(holders.degraded, true);
    assert.deepEqual(holders.holders, []);
  });

  it('computes plain-English Market Mood from ecosystem 24h changes', () => {
    assert.equal(
      computeSolanaMarketMood([
        { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 180, price_change_percentage_24h: 4.2 },
        { id: 'usd-coin', symbol: 'usdc', name: 'USD Coin', current_price: 1, price_change_percentage_24h: 0 },
      ]).label,
      'Moving Up',
    );
    assert.equal(
      computeSolanaMarketMood([
        { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 160, price_change_percentage_24h: -5.1 },
      ]).label,
      'Cooling Down',
    );
    assert.equal(
      computeSolanaMarketMood([
        { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 180, price_change_percentage_24h: 0.4 },
      ]).label,
      'Calm',
    );
    assert.equal(
      computeSolanaMarketMood([
        { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 180, price_change_percentage_24h: -9.0 },
        { id: 'bonk', symbol: 'bonk', name: 'Bonk', current_price: 0.00002, price_change_percentage_24h: 10.2 },
      ]).label,
      'Busy Day',
    );
  });

  it('ships self-hosted SVG branding assets without external hotlinks', () => {
    const cgSvg = fs.readFileSync(
      path.join(process.cwd(), 'public/assets/branding/coingecko-logo.svg'),
      'utf8',
    );
    const gtSvg = fs.readFileSync(
      path.join(process.cwd(), 'public/assets/branding/geckoterminal-logo.svg'),
      'utf8',
    );
    assert.ok(cgSvg.includes('<svg'));
    assert.ok(gtSvg.includes('<svg'));
    assert.doesNotMatch(cgSvg, /https?:\/\/(?!www\.w3\.org)/i);
    assert.doesNotMatch(gtSvg, /https?:\/\/(?!www\.w3\.org)/i);
  });
});
