import crypto from 'node:crypto';
import {
  ATTEST_ALLOWED_ORIGINS,
  isValidSolanaAddress,
  loadEd25519SignerKey,
  serveAttestation,
  signCanonicalMessage,
  type AttestHandlerResult,
  type Ed25519SignerKey,
} from './_attester.js';

/**
 * Vercel Serverless Function: `/api/shop-rent-quote`
 * ==================================================
 * Self-contained (zero `../src/` imports for Vercel Node runtime safety).
 *
 * 1. GET `/api/shop-rent-quote` -> returns the active super-admin editable
 *    commercial config (rent price, term days, grace days, building prices).
 * 2. POST `/api/shop-rent-quote` with `{ action: 'update_config', ... }` ->
 *    updates commercial config ONLY when case-sensitive Solana `actorWallet`
 *    matches `SUPER_ADMIN_WALLET` and timing-safe `SUPER_ADMIN_API_KEY`.
 * 3. POST `/api/shop-rent-quote` with `{ lotId, playerWallet | playerAccount }` ->
 *    fetches live CoinGecko SOL/USD spot pricing server-side (cached 30s, with
 *    graceful offline fallback), computes fair USDC & SOL amounts, and issues
 *    a short-lived Ed25519-signed rent price quote binding:
 *      cerria-lot-rent-v2|<lot_id>|<wallet>|<amount_respite>|<amount_usdc_micro>|<term_days>|<expires_at_ms>
 */

const LOT_ID_RE = /^lot-[ns]-0[1-8]$/;
const FLAGSHIP_RESERVED_LOT_IDS = new Set(['lot-n-01', 'lot-n-02']);
/** Unified Cerria anchor: 1 RESPITE = $0.01 USD (100 RESPITE = $1.00 USDC). */
const RESPITE_USD_ANCHOR = 0.01;
const FALLBACK_SOL_USD_PRICE = 150;
const PRICE_CACHE_TTL_MS = 30_000;

let cachedSolSpot: { solUsd: number; usdcUsd: number; fetchedAtMs: number; source: 'coingecko' | 'fallback' } | null = null;

async function fetchLiveCoinGeckoSpotPrices(): Promise<{
  solUsd: number;
  usdcUsd: number;
  source: 'coingecko' | 'fallback';
}> {
  const now = Date.now();
  if (cachedSolSpot && now - cachedSolSpot.fetchedAtMs < PRICE_CACHE_TTL_MS) {
    return {
      solUsd: cachedSolSpot.solUsd,
      usdcUsd: cachedSolSpot.usdcUsd,
      source: cachedSolSpot.source,
    };
  }

  try {
    const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
    const isPro = Boolean(apiKey && process.env.COINGECKO_API_TIER === 'pro');
    const baseUrl = isPro
      ? 'https://pro-api.coingecko.com/api/v3'
      : 'https://api.coingecko.com/api/v3';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey) {
      headers[isPro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = apiKey;
    }
    const resp = await fetch(
      `${baseUrl}/simple/price?ids=solana,usd-coin&vs_currencies=usd`,
      { headers, signal: AbortSignal.timeout(3500) },
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        solana?: { usd?: number };
        'usd-coin'?: { usd?: number };
      };
      const solUsd = Number(json?.solana?.usd);
      const usdcUsd = Number(json?.['usd-coin']?.usd) || 1;
      if (Number.isFinite(solUsd) && solUsd > 0) {
        cachedSolSpot = { solUsd, usdcUsd, fetchedAtMs: now, source: 'coingecko' };
        return { solUsd, usdcUsd, source: 'coingecko' };
      }
    }
  } catch {
    // Graceful fallback below
  }

  const fallback = cachedSolSpot
    ? { solUsd: cachedSolSpot.solUsd, usdcUsd: cachedSolSpot.usdcUsd, source: 'fallback' as const }
    : { solUsd: FALLBACK_SOL_USD_PRICE, usdcUsd: 1, source: 'fallback' as const };
  return fallback;
}

let activeCommercialConfig = {
  rentPriceRespite: 50,
  rentTermDays: 30,
  gracePeriodDays: 3,
  extensionCountedFromExpiry: true,
  quoteExpirySeconds: 300,
  buildingPricesRespite: {
    glass_corner_3story: 250,
    canopy_storefront_2story: 200,
    brick_rooftop_deck: 200,
  },
  updatedAtIso: new Date().toISOString(),
  updatedByWallet: null as string | null,
};

export async function handleShopRentQuoteRequest(
  body: Record<string, unknown>,
  envOverride?: { secret?: string; superAdminWallet?: string },
): Promise<AttestHandlerResult> {
  if (body.action === 'get_config') {
    const spot = await fetchLiveCoinGeckoSpotPrices();
    const rentUsd = Number((activeCommercialConfig.rentPriceRespite * RESPITE_USD_ANCHOR).toFixed(2));
    const respitePerSol = Math.max(100, Math.round(spot.solUsd / RESPITE_USD_ANCHOR));
    return {
      status: 200,
      payload: {
        ok: true,
        config: activeCommercialConfig,
        pricing: {
          respiteUsdAnchor: RESPITE_USD_ANCHOR,
          respitePerSol,
          rentPriceUsd: rentUsd,
          rentPriceSol: Number((rentUsd / spot.solUsd).toFixed(6)),
          solPriceUsd: spot.solUsd,
          pricingSource: spot.source,
        },
      },
    };
  }

  if (body.action === 'update_config') {
    // Strictly case-preserving comparison for Base58 Solana addresses (NEVER .toLowerCase()!)
    const adminWallet = (
      envOverride?.superAdminWallet ??
      process.env.SUPER_ADMIN_WALLET ??
      ''
    ).trim();
    const actorWallet =
      typeof body.actorWallet === 'string' ? body.actorWallet.trim() : '';
    const adminSecret = (process.env.SUPER_ADMIN_API_KEY ?? '').trim();
    const providedSecret =
      typeof body.adminSecret === 'string' ? body.adminSecret.trim() : '';
    const providedBuf = Buffer.from(providedSecret, 'utf8');
    const adminBuf = Buffer.from(adminSecret, 'utf8');
    const secretValid =
      adminBuf.byteLength > 0 &&
      providedBuf.byteLength === adminBuf.byteLength &&
      crypto.timingSafeEqual(providedBuf, adminBuf);
    if (
      !isValidSolanaAddress(adminWallet) ||
      !isValidSolanaAddress(actorWallet) ||
      actorWallet !== adminWallet ||
      !secretValid
    ) {
      return {
        status: 403,
        payload: {
          ok: false,
          error: 'Valid case-sensitive Solana super-admin wallet and secret authorization required.',
        },
      };
    }
    const patch = (body.patch ?? {}) as Record<string, unknown>;
    const rentPrice =
      typeof patch.rentPriceRespite === 'number' && patch.rentPriceRespite > 0
        ? Math.round(patch.rentPriceRespite)
        : activeCommercialConfig.rentPriceRespite;
    const termDays =
      typeof patch.rentTermDays === 'number' && patch.rentTermDays >= 1
        ? Math.round(patch.rentTermDays)
        : activeCommercialConfig.rentTermDays;
    const graceDays =
      typeof patch.gracePeriodDays === 'number' && patch.gracePeriodDays >= 0
        ? Math.round(patch.gracePeriodDays)
        : activeCommercialConfig.gracePeriodDays;

    activeCommercialConfig = {
      ...activeCommercialConfig,
      rentPriceRespite: rentPrice,
      rentTermDays: termDays,
      gracePeriodDays: graceDays,
      updatedAtIso: new Date().toISOString(),
      updatedByWallet: actorWallet,
    };
    return {
      status: 200,
      payload: { ok: true, config: activeCommercialConfig },
    };
  }

  const secret =
    envOverride?.secret ??
    process.env.SOLANA_ATTESTER_PRIVATE_KEY ??
    process.env.RENT_QUOTER_PRIVATE_KEY ??
    process.env.FISH_ATTESTER_PRIVATE_KEY ??
    '';
  if (!secret) {
    return {
      status: 503,
      payload: { ok: false, error: 'Rent price quote signing is not configured on the server.' },
    };
  }

  const lotId = typeof body.lotId === 'string' ? body.lotId.trim() : '';
  const playerWallet =
    typeof body.playerWallet === 'string'
      ? body.playerWallet.trim()
      : typeof body.playerAccount === 'string'
        ? body.playerAccount.trim()
        : '';
  if (!LOT_ID_RE.test(lotId)) {
    return { status: 400, payload: { ok: false, error: 'Invalid commercial lot id.' } };
  }
  if (FLAGSHIP_RESERVED_LOT_IDS.has(lotId)) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'This lot is permanently occupied by a Flagship Pavilion and cannot be rented.',
      },
    };
  }
  if (!isValidSolanaAddress(playerWallet)) {
    return {
      status: 400,
      payload: { ok: false, error: 'Invalid Solana player wallet address (Base58 required).' },
    };
  }

  let quoter: Ed25519SignerKey;
  try {
    quoter = loadEd25519SignerKey(secret, 'SOLANA_ATTESTER_PRIVATE_KEY');
  } catch {
    return { status: 503, payload: { ok: false, error: 'Invalid server signing key.' } };
  }

  const spot = await fetchLiveCoinGeckoSpotPrices();
  const amountRespite = activeCommercialConfig.rentPriceRespite;
  const amountUsd = Number((amountRespite * RESPITE_USD_ANCHOR).toFixed(2));
  const amountUsdc = Number((amountUsd / (spot.usdcUsd || 1)).toFixed(6));
  const amountUsdcMicro = Math.round(amountUsdc * 1_000_000);
  const amountSol = Number((amountUsd / spot.solUsd).toFixed(6));
  const respitePerSol = Math.max(100, Math.round(spot.solUsd / RESPITE_USD_ANCHOR));
  const termDays = activeCommercialConfig.rentTermDays;
  const expiresAtMs = Date.now() + activeCommercialConfig.quoteExpirySeconds * 1000;

  const canonicalMsg = [
    'cerria-lot-rent-v2',
    lotId,
    playerWallet,
    String(amountRespite),
    String(amountUsdcMicro),
    String(termDays),
    String(expiresAtMs),
  ].join('|');
  const signatureHex = signCanonicalMessage(quoter, canonicalMsg);

  return {
    status: 200,
    payload: {
      ok: true,
      quote: {
        lotId,
        accountId: playerWallet,
        walletAddress: playerWallet,
        amountRespite,
        amountUsd,
        amountUsdc,
        amountUsdcMicro,
        amountSol,
        respiteUsdAnchor: RESPITE_USD_ANCHOR,
        respitePerSol,
        solPriceUsd: spot.solUsd,
        pricingSource: spot.source,
        termDays,
        expiresAtMs,
        signatureHex,
      },
      quoterPublicKey: quoter.pubKeyBase58,
      config: activeCommercialConfig,
    },
  };
}

export default async function handler(req: any, res: any): Promise<void> {
  await serveAttestation(req, res, {
    origins: ATTEST_ALLOWED_ORIGINS,
    allowMethods: 'GET, POST, OPTIONS',
    handleGet: () => handleShopRentQuoteRequest({ action: 'get_config' }),
    handlePost: (body) => handleShopRentQuoteRequest(body),
  });
}
