import type { IncomingMessage, ServerResponse } from 'node:http';
import bs58 from 'bs58';
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';

/**
 * Vercel Serverless Function: `/api/actions/[kind]`
 * ============================================================================
 * Solana Actions / Blinks Specification v2.1.3 endpoint (self-contained, zero `../src/` imports).
 * Supports:
 * - `kind = 'pay'`     -> Cerria City Pay & Tipping Blink (`/api/actions/pay`)
 * - `kind = 'listing'` -> Cerria Marketplace Listing Blink (Atelier, Fish, Real Estate, Lot Rent)
 */

export const SOLANA_ACTIONS_VERSION = '2.4';
export const SOLANA_MAINNET_CAIP2 = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
export const SOLANA_DEVNET_CAIP2 = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';

const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const LAMPORTS_PER_SOL = 1_000_000_000;
const MAX_ACTION_BODY_BYTES = 256 * 1024;
const DEFAULT_RESPITE_USD_ANCHOR = 0.01;
const DEFAULT_FALLBACK_SOL_USD = 150;

/**
 * Authoritative server-side catalog prices (in RESPITE, where 1 RESPITE = $0.01 USD).
 * Prevents untrusted query-string price tampering on `POST /api/actions/listing`.
 */
const CANONICAL_LISTING_RESPITE_PRICE: Readonly<Record<string, number>> = {
  private_house_deed: 100,
  spring_courtyard_villa_deed: 180,
  spring_courtyard_villa: 180,
  electric_scooter_bike: 85,
  shop_glass_corner_3story: 250,
  shop_brick_rooftop_deck: 200,
  shop_canopy_storefront_2story: 160,
  nft_golden_poseidon_rod: 15,
  nft_sonar_fishfinder_pro: 12,
  atelier_noir_set: 65,
  atelier_solaris_set: 70,
};

function getServerTreasuryWallet(): string {
  return (
    process.env.SOLANA_TREASURY_WALLET ||
    process.env.VITE_SOLANA_TREASURY_WALLET ||
    ''
  ).trim();
}

function sendActionError(res: ServerResponse, status: number, message: string): void {
  res.statusCode = status;
  res.end(JSON.stringify({ message, error: message }));
}

let cachedSolPriceUsd: { price: number; ts: number } | null = null;

function isValidSolanaAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!SOLANA_PUBKEY_RE.test(trimmed)) return false;
  try {
    return bs58.decode(trimmed).length === 32;
  } catch {
    return false;
  }
}

function getBlockchainId(): string {
  const cluster = (process.env.SOLANA_CLUSTER || process.env.VITE_SOLANA_CLUSTER || 'mainnet-beta')
    .trim()
    .toLowerCase();
  return cluster === 'devnet' ? SOLANA_DEVNET_CAIP2 : SOLANA_MAINNET_CAIP2;
}

function getSolanaRpcUrl(): string {
  const cluster = (process.env.SOLANA_CLUSTER || process.env.VITE_SOLANA_CLUSTER || 'mainnet-beta')
    .trim()
    .toLowerCase();
  if (cluster === 'devnet') {
    return process.env.SOLANA_DEVNET_RPC_URL?.trim() || 'https://api.devnet.solana.com';
  }
  return (
    process.env.SOLANA_RPC_URL?.trim() ||
    process.env.VITE_SOLANA_RPC_URL?.trim() ||
    'https://api.mainnet-beta.solana.com'
  );
}

function applyActionsCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  );
  res.setHeader('Access-Control-Expose-Headers', 'X-Action-Version, X-Blockchain-Ids');
  res.setHeader('X-Action-Version', SOLANA_ACTIONS_VERSION);
  res.setHeader('X-Blockchain-Ids', getBlockchainId());
  res.setHeader('Content-Type', 'application/json');
}

function resolveOrigin(req: IncomingMessage): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'cerria-social-games.vercel.app');
  const proto = String(req.headers['x-forwarded-proto'] || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https'));
  return `${proto}://${host}`;
}

function resolveKind(req: IncomingMessage, parsedUrl: URL): string {
  const reqWithQuery = req as IncomingMessage & { query?: Record<string, string | string[]> };
  const fromQuery = reqWithQuery.query?.kind;
  if (typeof fromQuery === 'string' && fromQuery.trim()) {
    return fromQuery.trim().toLowerCase();
  }
  if (Array.isArray(fromQuery) && fromQuery[0]) {
    return fromQuery[0].trim().toLowerCase();
  }
  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  // Handles `/api/actions/pay` and `/pay` (when mounted under `/api/actions` in Vite)
  if (segments[0] === 'api' && segments[1] === 'actions' && segments[2]) {
    return segments[2].toLowerCase();
  }
  return (segments[0] || '').toLowerCase();
}

async function fetchLiveSolPriceUsd(): Promise<number | null> {
  const now = Date.now();
  if (cachedSolPriceUsd && now - cachedSolPriceUsd.ts < 30_000) {
    return cachedSolPriceUsd.price;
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
      `${baseUrl}/simple/price?ids=solana&vs_currencies=usd`,
      { headers, signal: AbortSignal.timeout(3000) },
    );
    if (!resp.ok) return cachedSolPriceUsd?.price ?? null;
    const json = (await resp.json()) as { solana?: { usd?: number } };
    const price = Number(json?.solana?.usd);
    if (Number.isFinite(price) && price > 0) {
      cachedSolPriceUsd = { price, ts: now };
      return price;
    }
  } catch {
    // Non-blocking enrichment
  }
  return cachedSolPriceUsd?.price ?? null;
}

function clampSolAmount(raw: string | null | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(0.0001, Math.min(1000, Number(parsed.toFixed(6))));
}

function sanitizeLabel(raw: string | null | undefined, fallback: string, maxLen = 64): string {
  const clean = (raw || '').replace(/[\r\n\t]+/g, ' ').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const reqWithBody = req as IncomingMessage & { body?: unknown };
  if (reqWithBody.body !== undefined) {
    if (typeof reqWithBody.body === 'string') {
      return reqWithBody.body.trim()
        ? (JSON.parse(reqWithBody.body) as Record<string, unknown>)
        : {};
    }
    if (reqWithBody.body && typeof reqWithBody.body === 'object') {
      return reqWithBody.body as Record<string, unknown>;
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    let byteLen = 0;
    req.on('error', reject);
    req.on('data', (chunk) => {
      const piece = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
      byteLen += Buffer.byteLength(piece, 'utf8');
      if (byteLen > MAX_ACTION_BODY_BYTES) {
        reject(new Error('Request body exceeds maximum allowed size (256 KB).'));
        req.destroy();
        return;
      }
      raw += piece;
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function fetchLatestBlockhash(): Promise<{
  blockhash: string;
  lastValidBlockHeight: bigint;
}> {
  const rpcUrl = getSolanaRpcUrl();
  const resp = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getLatestBlockhash',
      params: [{ commitment: 'confirmed' }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Solana RPC getLatestBlockhash failed (${resp.status}).`);
  }
  const json = (await resp.json()) as {
    result?: { value?: { blockhash?: string; lastValidBlockHeight?: number } };
    error?: { message?: string };
  };
  const value = json?.result?.value;
  if (!value?.blockhash) {
    throw new Error(json?.error?.message || 'Unable to fetch recent Solana blockhash.');
  }
  return {
    blockhash: value.blockhash,
    lastValidBlockHeight: BigInt(value.lastValidBlockHeight ?? 0),
  };
}

function buildUnsignedSolTransferBase64(params: {
  payerWallet: string;
  recipientWallet: string;
  lamports: bigint;
  memoText?: string;
  recentBlockhash: string;
  lastValidBlockHeight: bigint;
}): string {
  const payerSigner = createNoopSigner(address(params.payerWallet));
  const instructions = [
    getTransferSolInstruction({
      source: payerSigner,
      destination: address(params.recipientWallet),
      amount: params.lamports,
    }),
    ...(params.memoText
      ? [getAddMemoInstruction({ memo: params.memoText.slice(0, 128), signers: [payerSigner] })]
      : []),
  ];

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payerSigner, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: blockhash(params.recentBlockhash),
          lastValidBlockHeight: params.lastValidBlockHeight,
        },
        m,
      ),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );

  const compiled = compileTransaction(txMessage);
  return getBase64EncodedWireTransaction(compiled);
}

export async function handleSolanaActionRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applyActionsCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const kind = resolveKind(req, parsedUrl);

  if (kind !== 'pay' && kind !== 'listing') {
    sendActionError(
      res,
      404,
      `Unknown Cerria Solana Action kind "${kind}". Expected "pay" or "listing".`,
    );
    return;
  }

  const origin = resolveOrigin(req);
  const iconUrl = `${origin}/assets/branding/coingecko-logo.svg`;

  if (req.method === 'GET') {
    const solUsd = await fetchLiveSolPriceUsd();
    const qs = parsedUrl.searchParams;

    if (kind === 'pay') {
      const itemTitle = sanitizeLabel(
        qs.get('item') || qs.get('title') || qs.get('label'),
        'Cerria City Top-Up',
      );
      const amountUsdcRaw = Number(qs.get('amountUsdc'));
      const derivedSolFromUsdc =
        Number.isFinite(amountUsdcRaw) && amountUsdcRaw > 0 && solUsd && solUsd > 0
          ? (amountUsdcRaw / solUsd).toFixed(4)
          : null;
      const defaultSol = clampSolAmount(
        qs.get('amount') || qs.get('amountSol') || derivedSolFromUsdc,
        0.05,
      );
      const recipientParam = (qs.get('recipient') || '').trim();
      const recipientQs = isValidSolanaAddress(recipientParam)
        ? `&recipient=${encodeURIComponent(recipientParam)}`
        : '';
      const itemQs = `&item=${encodeURIComponent(itemTitle)}`;
      const usdNote = solUsd
        ? ` (~$${(defaultSol * solUsd).toFixed(2)} USD via CoinGecko)`
        : '';

      const actionResponse = {
        type: 'action',
        icon: iconUrl,
        title: `Cerria Pay — ${itemTitle}`,
        description: `Send an instant Solana payment in Cerria 3D Social City for ${itemTitle}${usdNote}. Live USD pricing powered by CoinGecko.`,
        label: `Pay ${defaultSol} SOL`,
        links: {
          actions: [
            {
              type: 'transaction',
              label: `Pay ${defaultSol} SOL`,
              href: `/api/actions/pay?amount=${defaultSol}${itemQs}${recipientQs}`,
            },
            {
              type: 'transaction',
              label: 'Pay 0.1 SOL',
              href: `/api/actions/pay?amount=0.1${itemQs}${recipientQs}`,
            },
            {
              type: 'transaction',
              label: 'Custom Amount',
              href: `/api/actions/pay?amount={amount}${itemQs}${recipientQs}`,
              parameters: [
                {
                  name: 'amount',
                  label: 'Enter SOL amount (e.g. 0.05)',
                  required: true,
                },
              ],
            },
          ],
        },
      };

      res.statusCode = 200;
      res.end(JSON.stringify(actionResponse));
      return;
    }

    // kind === 'listing'
    const listingId = sanitizeLabel(qs.get('id') || qs.get('itemId'), 'cerria-featured-drop', 64);
    const title = sanitizeLabel(
      qs.get('title') || qs.get('item') || qs.get('label'),
      'Cerria Collectible Listing',
      72,
    );
    const category = sanitizeLabel(qs.get('category'), 'marketplace', 24);
    const rarity = sanitizeLabel(qs.get('rarity'), '', 24);
    const seller = (qs.get('seller') || '').trim();
    const listingUsdcRaw = Number(qs.get('amountUsdc'));
    const listingDerivedSol =
      Number.isFinite(listingUsdcRaw) && listingUsdcRaw > 0 && solUsd && solUsd > 0
        ? (listingUsdcRaw / solUsd).toFixed(4)
        : null;
    const priceSol = clampSolAmount(
      qs.get('priceSol') || qs.get('amount') || listingDerivedSol,
      0.1,
    );
    const usdNote = solUsd ? ` (~$${(priceSol * solUsd).toFixed(2)} USD via CoinGecko)` : '';
    const rarityPrefix = rarity ? `[${rarity}] ` : '';

    const sellerQs = isValidSolanaAddress(seller)
      ? `&seller=${encodeURIComponent(seller)}`
      : '';
    const baseHref = `/api/actions/listing?id=${encodeURIComponent(listingId)}&title=${encodeURIComponent(title)}&category=${encodeURIComponent(category)}${sellerQs}`;

    const actionResponse = {
      type: 'action',
      icon: iconUrl,
      title: `${rarityPrefix}${title}`,
      description: `Cerria ${category} listing on Solana — ${priceSol} SOL${usdNote}. Instant wallet checkout with live CoinGecko pricing.`,
      label: `Buy for ${priceSol} SOL`,
      links: {
        actions: [
          {
            type: 'transaction',
            label: `Buy Now (${priceSol} SOL)`,
            href: `${baseHref}&amount=${priceSol}`,
          },
          {
            type: 'transaction',
            label: 'Tip Creator (0.02 SOL)',
            href: `${baseHref}&amount=0.02&tip=1`,
          },
        ],
      },
    };

    res.statusCode = 200;
    res.end(JSON.stringify(actionResponse));
    return;
  }

  if (req.method !== 'POST') {
    sendActionError(res, 405, 'Method not allowed.');
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON request body.';
    sendActionError(res, msg.includes('maximum allowed size') ? 413 : 400, msg);
    return;
  }

  const account = typeof body.account === 'string' ? body.account.trim() : '';
  if (!isValidSolanaAddress(account)) {
    sendActionError(
      res,
      400,
      'Invalid or missing "account" Solana Base58 public key in request body.',
    );
    return;
  }

  const qs = parsedUrl.searchParams;
  const serverTreasury = getServerTreasuryWallet();
  const untrustedRecipientParam = (qs.get('recipient') || qs.get('seller') || '').trim();

  // Security: NEVER allow untrusted query-string recipient/seller overrides to hijack Blink payouts.
  if (!isValidSolanaAddress(serverTreasury)) {
    sendActionError(
      res,
      503,
      'Cerria treasury wallet (SOLANA_TREASURY_WALLET) is not configured on the server.',
    );
    return;
  }
  if (untrustedRecipientParam && untrustedRecipientParam !== serverTreasury) {
    sendActionError(
      res,
      403,
      'Untrusted recipient/seller query parameter is not permitted; payouts must route to the authorized Cerria treasury.',
    );
    return;
  }
  const candidateRecipient = serverTreasury;

  const listingIdRaw = (qs.get('id') || qs.get('itemId') || '').trim().toLowerCase();
  const isTip = qs.get('tip') === '1';
  let amountSol = clampSolAmount(
    qs.get('amount') || qs.get('amountSol') || qs.get('priceSol'),
    kind === 'listing' ? 0.1 : 0.05,
  );

  // For `listing` purchases (non-tip), enforce authoritative server-side catalog pricing
  // so untrusted query-string `amount` / `priceSol` cannot underpay or tamper with price.
  if (kind === 'listing' && !isTip) {
    const canonicalRespite = CANONICAL_LISTING_RESPITE_PRICE[listingIdRaw];
    if (canonicalRespite && canonicalRespite > 0) {
      const liveSolUsd = (await fetchLiveSolPriceUsd()) ?? DEFAULT_FALLBACK_SOL_USD;
      const authoritativeSol = Number(
        ((canonicalRespite * DEFAULT_RESPITE_USD_ANCHOR) / liveSolUsd).toFixed(6),
      );
      const requestedRaw = Number(qs.get('amount') || qs.get('amountSol') || qs.get('priceSol'));
      if (Number.isFinite(requestedRaw) && requestedRaw > 0 && requestedRaw + 1e-6 < authoritativeSol * 0.98) {
        sendActionError(
          res,
          400,
          `Requested listing price (${requestedRaw} SOL) is below authoritative server price (${authoritativeSol} SOL).`,
        );
        return;
      }
      amountSol = clampSolAmount(String(authoritativeSol), authoritativeSol);
    }
  } else if (kind === 'listing' && isTip) {
    amountSol = Math.min(5, amountSol);
  }

  const lamports = BigInt(Math.round(amountSol * LAMPORTS_PER_SOL));
  const itemRef = sanitizeLabel(qs.get('id') || qs.get('item') || qs.get('title'), kind, 48);
  const memoText = sanitizeLabel(qs.get('memo'), `cerria:blink:${kind}:${itemRef}`, 120);

  try {
    const latest = await fetchLatestBlockhash();
    const txBase64 = buildUnsignedSolTransferBase64({
      payerWallet: account,
      recipientWallet: candidateRecipient,
      lamports,
      memoText,
      recentBlockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    });

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        type: 'transaction',
        transaction: txBase64,
        message: `Confirm ${amountSol} SOL payment for ${itemRef} in Cerria.`,
      }),
    );
  } catch (err) {
    sendActionError(
      res,
      502,
      err instanceof Error
        ? `Failed to build Solana Action transaction: ${err.message}`
        : 'Failed to build Solana Action transaction.',
    );
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleSolanaActionRequest(req, res);
}
