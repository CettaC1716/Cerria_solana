import crypto from 'node:crypto';
import {
  ACCOUNT_ID_RE,
  ATTEST_ALLOWED_ORIGINS,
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
 *    updates commercial config ONLY when `actorWallet` matches `SUPER_ADMIN_WALLET`
 *    (bound to the super admin's Supabase identity / wallet).
 * 3. POST `/api/shop-rent-quote` with `{ lotId, playerAccount }` ->
 *    issues a short-lived Ed25519-signed rent price quote binding:
 *      buddies-lot-rent-v1|<lot_id>|<account_id>|<amount_respite>|<term_days>|<expires_at_ms>
 *    mirroring the v1.4.0 `/api/fish-attest` attestation pattern.
 *
 * Shared signing plumbing lives in `./_attester`.
 */

const LOT_ID_RE = /^lot-[ns]-0[1-8]$/;

const ALLOWED_ORIGINS = [...ATTEST_ALLOWED_ORIGINS, 'http://localhost:5174'];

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
    return {
      status: 200,
      payload: { ok: true, config: activeCommercialConfig },
    };
  }

  if (body.action === 'update_config') {
    const adminWallet = (
      envOverride?.superAdminWallet ??
      process.env.SUPER_ADMIN_WALLET ??
      ''
    )
      .trim()
      .toLowerCase();
    const actorWallet =
      typeof body.actorWallet === 'string' ? body.actorWallet.trim().toLowerCase() : '';
    const adminSecret = (process.env.SUPER_ADMIN_API_KEY ?? '').trim();
    const providedSecret =
      typeof body.adminSecret === 'string' ? body.adminSecret.trim() : '';
    const secretValid =
      Boolean(adminSecret) &&
      providedSecret.length === adminSecret.length &&
      crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(adminSecret));
    if (!adminWallet || !actorWallet || actorWallet !== adminWallet || !secretValid) {
      return {
        status: 403,
        payload: { ok: false, error: 'Super-admin wallet and secret authorization required.' },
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
  const playerAccount =
    typeof body.playerAccount === 'string' ? body.playerAccount.trim() : '';
  if (!LOT_ID_RE.test(lotId)) {
    return { status: 400, payload: { ok: false, error: 'Invalid commercial lot id.' } };
  }
  if (!ACCOUNT_ID_RE.test(playerAccount) || playerAccount.length > 64) {
    return { status: 400, payload: { ok: false, error: 'Invalid player account.' } };
  }

  let quoter: Ed25519SignerKey;
  try {
    quoter = loadEd25519SignerKey(secret, 'Rent quoter private key');
  } catch {
    return { status: 503, payload: { ok: false, error: 'Invalid server signing key.' } };
  }

  const amountRespite = activeCommercialConfig.rentPriceRespite;
  const termDays = activeCommercialConfig.rentTermDays;
  const expiresAtMs = Date.now() + activeCommercialConfig.quoteExpirySeconds * 1000;
  const canonicalMsg = [
    'buddies-lot-rent-v1',
    lotId,
    playerAccount,
    String(amountRespite),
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
        accountId: playerAccount,
        amountRespite,
        termDays,
        expiresAtMs,
        signatureHex,
      },
      quoterPublicKey: quoter.pubKeyFormatted,
      config: activeCommercialConfig,
    },
  };
}

export default async function handler(req: any, res: any): Promise<void> {
  await serveAttestation(req, res, {
    origins: ALLOWED_ORIGINS,
    allowMethods: 'GET, POST, OPTIONS',
    handleGet: () => handleShopRentQuoteRequest({ action: 'get_config' }),
    handlePost: (body) => handleShopRentQuoteRequest(body),
  });
}
