import crypto from 'node:crypto';
import {
  ATTEST_ALLOWED_ORIGINS,
  isValidSolanaAddress,
  verifySolanaSessionBearer,
} from './_attester.js';

/**
 * Vercel Serverless Function: `/api/wardrobe-purchase`
 * Self-contained (zero `../src/` imports for Vercel Node runtime safety).
 *
 * Server-authoritative anti-hack purchase & entitlement endpoint for the
 * Wardrobe Studio catalog (Body Shapes, Face Customization, Style Animations).
 *
 * Security invariants enforced server-side:
 * 1. Canonical Catalog & Pricing live ONLY on the server (`WARDROBE_SERVER_CATALOG`).
 * 2. Player identity is verified against EITHER a signed Solana Ed25519 session
 *    token (`/api/solana` `auth_verify`) OR an authenticated Supabase JWT.
 * 3. Queries `cerria_profiles` by exact case-preserving `wallet_address`.
 * 4. Returns an HMAC-SHA256 signed entitlement receipt (`WARDROBE_SIGNING_SECRET`).
 */

export interface ServerWardrobeCatalogEntry {
  id: string;
  slot:
    | 'top'
    | 'bottoms'
    | 'shoes'
    | 'hair'
    | 'set'
    | 'body_shape'
    | 'face_eyes'
    | 'face_brows'
    | 'face_lips'
    | 'face_eyeshadow'
    | 'face_blush'
    | 'face_facepaint'
    | 'face_beard'
    | 'style_anim'
    | 'style_dance'
    | 'style_pose'
    | 'style_action'
    | 'style_paired';
  priceCercoin: number;
  active: boolean;
}

function convertCerbuckPriceToCercoin(priceCerbuck: number): number {
  if (!Number.isFinite(priceCerbuck) || priceCerbuck <= 0) return 0;
  return Math.min(100, Math.max(10, Math.round((priceCerbuck * 2) / 5) * 5));
}

export const WARDROBE_SERVER_CATALOG: Readonly<Record<string, ServerWardrobeCatalogEntry>> = {
  // Body Shapes (Unisex)
  apparel_body_slim_runway: { id: 'apparel_body_slim_runway', slot: 'body_shape', priceCercoin: 40, active: true },
  apparel_body_athletic_sculpt: { id: 'apparel_body_athletic_sculpt', slot: 'body_shape', priceCercoin: 50, active: true },
  apparel_body_glam_hourglass: { id: 'apparel_body_glam_hourglass', slot: 'body_shape', priceCercoin: 55, active: true },
  apparel_body_petite_studio: { id: 'apparel_body_petite_studio', slot: 'body_shape', priceCercoin: 40, active: true },
  apparel_body_power_hero: { id: 'apparel_body_power_hero', slot: 'body_shape', priceCercoin: 60, active: true },

  // Face Customization (Unisex)
  face_eyes_espresso_doll: { id: 'face_eyes_espresso_doll', slot: 'face_eyes', priceCercoin: 20, active: true },
  face_eyes_smoky_emerald: { id: 'face_eyes_smoky_emerald', slot: 'face_eyes', priceCercoin: 30, active: true },
  face_eyes_violet_idol: { id: 'face_eyes_violet_idol', slot: 'face_eyes', priceCercoin: 30, active: true },
  face_brows_bold_blade: { id: 'face_brows_bold_blade', slot: 'face_brows', priceCercoin: 15, active: true },
  face_brows_feather_gold: { id: 'face_brows_feather_gold', slot: 'face_brows', priceCercoin: 20, active: true },
  face_brows_sharp_noir: { id: 'face_brows_sharp_noir', slot: 'face_brows', priceCercoin: 25, active: true },
  face_lips_cherry_gloss: { id: 'face_lips_cherry_gloss', slot: 'face_lips', priceCercoin: 20, active: true },
  face_lips_berry_plum: { id: 'face_lips_berry_plum', slot: 'face_lips', priceCercoin: 25, active: true },
  face_lips_coral_blush: { id: 'face_lips_coral_blush', slot: 'face_lips', priceCercoin: 25, active: true },

  // Style: Animation Sets & Dance Poses (Unisex)
  style_anim_energetic: { id: 'style_anim_energetic', slot: 'style_anim', priceCercoin: 30, active: true },
  style_anim_sassy: { id: 'style_anim_sassy', slot: 'style_anim', priceCercoin: 30, active: true },
  style_anim_formal: { id: 'style_anim_formal', slot: 'style_anim', priceCercoin: 30, active: true },
  style_anim_street: { id: 'style_anim_street', slot: 'style_anim', priceCercoin: 30, active: true },
  style_anim_urban: { id: 'style_anim_urban', slot: 'style_anim', priceCercoin: 25, active: true },
  style_dance_salute: { id: 'style_dance_salute', slot: 'style_dance', priceCercoin: 20, active: true },
  style_dance_idol_pop: { id: 'style_dance_idol_pop', slot: 'style_dance', priceCercoin: 30, active: true },
  style_dance_hiphop: { id: 'style_dance_hiphop', slot: 'style_dance', priceCercoin: 35, active: true },

  // Style: Paired Dance Duo items
  anim_paired_4b1e57bf_interdance_meme01_p2: {
    id: 'anim_paired_4b1e57bf_interdance_meme01_p2',
    slot: 'style_paired',
    priceCercoin: convertCerbuckPriceToCercoin(15),
    active: true,
  },
  anim_paired_2597cce7_interdance_swing02: {
    id: 'anim_paired_2597cce7_interdance_swing02',
    slot: 'style_paired',
    priceCercoin: convertCerbuckPriceToCercoin(18),
    active: true,
  },
  anim_paired_79549142_interdance_bachata02: {
    id: 'anim_paired_79549142_interdance_bachata02',
    slot: 'style_paired',
    priceCercoin: convertCerbuckPriceToCercoin(22),
    active: true,
  },
};

const NEUTRAL_ACCOUNT_RE = /^[A-Za-z0-9._@-]{3,96}$/;

function getSupabaseAdminConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) return null;
  return { url: url.replace(/\/$/, ''), serviceKey };
}

async function sbAdminFetch(path: string, init?: RequestInit): Promise<any> {
  const cfg = getSupabaseAdminConfig();
  if (!cfg) throw new Error('Server database credentials (SUPABASE_SERVICE_ROLE_KEY) not configured.');
  const resp = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init?.headers || {}),
    },
  });
  if (!resp.ok) {
    throw new Error(`Supabase admin error (${resp.status}): ${await resp.text()}`);
  }
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

export function signWardrobeEntitlementReceipt(params: {
  accountId: string;
  itemId: string;
  priceCercoin: number;
  issuedAtIso: string;
}): string {
  const secret = process.env.WARDROBE_SIGNING_SECRET || '';
  if (!secret) {
    throw new Error('WARDROBE_SIGNING_SECRET is not configured.');
  }
  const payload = `${params.accountId}|${params.itemId}|${params.priceCercoin}|${params.issuedAtIso}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

async function verifySupabaseBearerToken(
  authHeader: string | undefined,
  cfg: { url: string; serviceKey: string },
): Promise<{ id: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const resp = await fetch(`${cfg.url}/auth/v1/user`, {
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!resp.ok) return null;
  const user = (await resp.json()) as { id?: string; email?: string };
  return user?.id ? { id: user.id, email: user.email } : null;
}

export async function handleWardrobePurchaseRequest(
  body: Record<string, unknown>,
  authHeader?: string,
): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  // Strictly preserve Base58 casing for Solana walletAddress / accountId
  const accountId =
    typeof body.walletAddress === 'string'
      ? body.walletAddress.trim()
      : typeof body.accountId === 'string'
        ? body.accountId.trim()
        : '';
  const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';

  if (!isValidSolanaAddress(accountId) && !NEUTRAL_ACCOUNT_RE.test(accountId)) {
    return { status: 400, payload: { ok: false, reason: 'invalid_account', error: 'Invalid player wallet address.' } };
  }

  const catalogItem = WARDROBE_SERVER_CATALOG[itemId];
  if (!catalogItem || !catalogItem.active) {
    return { status: 404, payload: { ok: false, reason: 'unknown_item', error: 'Catalog item not found or inactive.' } };
  }

  const cfg = getSupabaseAdminConfig();
  if (!cfg || !process.env.WARDROBE_SIGNING_SECRET) {
    return {
      status: 503,
      payload: {
        ok: false,
        reason: 'server_not_configured',
        error: 'Authoritative wardrobe ledger is not configured on this environment.',
      },
    };
  }

  // Authorize via EITHER signed Solana Ed25519 session token OR Supabase Auth JWT
  const solanaSession = verifySolanaSessionBearer(authHeader, accountId);
  if (!solanaSession) {
    const authedUser = await verifySupabaseBearerToken(authHeader, cfg);
    if (!authedUser) {
      return {
        status: 401,
        payload: { ok: false, reason: 'unauthorized', error: 'Valid Solana session or Bearer token required.' },
      };
    }
    const authedEmail = (authedUser.email || '').trim().toLowerCase();
    if (!authedEmail) {
      return {
        status: 403,
        payload: { ok: false, reason: 'forbidden', error: 'Authenticated account must have a verified email.' },
      };
    }
    const contactRows = await sbAdminFetch(
      `cerria_profile_contacts?wallet_address=eq.${encodeURIComponent(accountId)}&email=eq.${encodeURIComponent(authedEmail)}&select=wallet_address&limit=1`,
    );
    if (!Array.isArray(contactRows) || contactRows.length === 0) {
      return {
        status: 403,
        payload: { ok: false, reason: 'forbidden', error: 'Authenticated user does not own this player account.' },
      };
    }
  }

  // 1. Read authoritative profile balance & owned wardrobe transactions from Supabase
  const profileRows = await sbAdminFetch(
    `cerria_profiles?wallet_address=eq.${encodeURIComponent(accountId)}&select=wallet_address,cercoin_balance&limit=1`,
  );
  const profile = Array.isArray(profileRows) && profileRows.length > 0 ? profileRows[0] : null;
  if (!profile) {
    return { status: 404, payload: { ok: false, reason: 'profile_not_found', error: 'Player profile not found.' } };
  }

  const existingTx = await sbAdminFetch(
    `cerria_market_transactions?actor_wallet_address=eq.${encodeURIComponent(accountId)}&item_id=eq.${encodeURIComponent(itemId)}&action_type=eq.wardrobe_purchase&select=id&limit=1`,
  );
  if (Array.isArray(existingTx) && existingTx.length > 0) {
    const issuedAtIso = new Date().toISOString();
    return {
      status: 200,
      payload: {
        ok: true,
        alreadyOwned: true,
        itemId: catalogItem.id,
        slot: catalogItem.slot,
        priceChargedCercoin: 0,
        nextCercoinBalance: Number(profile.cercoin_balance) || 0,
        receiptSignature: signWardrobeEntitlementReceipt({
          accountId,
          itemId: catalogItem.id,
          priceCercoin: 0,
          issuedAtIso,
        }),
        issuedAtIso,
      },
    };
  }

  const currentCercoin = Number(profile.cercoin_balance) || 0;
  if (currentCercoin < catalogItem.priceCercoin) {
    return {
      status: 402,
      payload: {
        ok: false,
        reason: 'insufficient_cercoin',
        error: `Insufficient CerCoins balance. Need ${catalogItem.priceCercoin} CerCoins.`,
      },
    };
  }

  const nextCercoinBalance = currentCercoin - catalogItem.priceCercoin;
  const issuedAtIso = new Date().toISOString();
  const receiptSignature = signWardrobeEntitlementReceipt({
    accountId,
    itemId: catalogItem.id,
    priceCercoin: catalogItem.priceCercoin,
    issuedAtIso,
  });

  // 2. Record the server-side ownership entitlement in the audit ledger FIRST
  await sbAdminFetch(`cerria_market_transactions`, {
    method: 'POST',
    body: JSON.stringify({
      actor_wallet_address: accountId,
      action_type: 'wardrobe_purchase',
      item_id: catalogItem.id,
      currency: 'CERCOIN',
      amount: catalogItem.priceCercoin,
      unit_price: catalogItem.priceCercoin,
      reasoning_summary: `wardrobe:${catalogItem.slot}:${receiptSignature.slice(0, 24)}`,
      created_at: issuedAtIso,
    }),
  });

  const rollbackEntitlement = async (): Promise<void> => {
    try {
      await sbAdminFetch(
        `cerria_market_transactions?actor_wallet_address=eq.${encodeURIComponent(accountId)}&item_id=eq.${encodeURIComponent(catalogItem.id)}&created_at=eq.${encodeURIComponent(issuedAtIso)}`,
        { method: 'DELETE' },
      );
    } catch {
      // Ignore compensation errors; surface the deduction failure instead.
    }
  };

  // 3. Optimistic-concurrency balance deduction
  let updatedRows: any;
  try {
    updatedRows = await sbAdminFetch(
      `cerria_profiles?wallet_address=eq.${encodeURIComponent(accountId)}&cercoin_balance=eq.${currentCercoin}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          cercoin_balance: nextCercoinBalance,
          updated_at: issuedAtIso,
        }),
      },
    );
  } catch (err) {
    await rollbackEntitlement();
    throw err;
  }
  if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
    await rollbackEntitlement();
    return {
      status: 409,
      payload: {
        ok: false,
        reason: 'balance_conflict',
        error: 'Balance changed during checkout. Please retry.',
      },
    };
  }

  return {
    status: 200,
    payload: {
      ok: true,
      alreadyOwned: false,
      itemId: catalogItem.id,
      slot: catalogItem.slot,
      priceChargedCercoin: catalogItem.priceCercoin,
      nextCercoinBalance,
      receiptSignature,
      issuedAtIso,
    },
  };
}

export default async function handler(req: any, res: any): Promise<void> {
  const requestOrigin = String(req.headers?.origin || '');
  if (ATTEST_ALLOWED_ORIGINS.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const authHeader = typeof req.headers?.authorization === 'string' ? req.headers.authorization : undefined;
    const result = await handleWardrobePurchaseRequest(body, authHeader);
    res.status(result.status).json(result.payload);
  } catch (err) {
    res.status(500).json({
      ok: false,
      reason: 'server_error',
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
