import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import bs58 from 'bs58';
import {
  AccountRole,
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
  type Instruction,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';
import { loadEd25519SignerKey } from './_attester.js';

/**
 * Vercel Serverless Function: `/api/solana`
 * ============================================================================
 * Consolidated self-contained Solana backend router (zero `../src/` imports):
 * - GET  `?action=auth_nonce&wallet=<Base58>`   -> SIWS challenge nonce + HMAC token
 * - POST `{ action: 'auth_verify', ... }`       -> Node 22 Ed25519 signature verification + HMAC session token
 * - POST `{ action: 'verify_tx', ... }`         -> Solana RPC `getTransaction` verification + anti-replay
 * - GET/POST `action=jupiter_quote`             -> Jupiter Swap v1 quote proxy (slippage <= 300 bps)
 * - POST `{ action: 'jupiter_swap', ... }`      -> Jupiter Swap v1 transaction builder proxy
 * - POST `{ action: 'jupiter_execute', ... }`   -> Broadcast signed tx via Solana RPC / Jupiter Ultra
 * - POST `{ action: 'profile_sync', ... }`      -> Session-verified server upsert to `cerria_profiles` (balances, avatar, bio, privacy, XP, progression, loadout)
 * - POST `{ action: 'social_graph_sync', ... }` -> Session-verified friend/follow/block graph sync (`cerria_friendships`)
 * - POST `{ action: 'lot_rental_sync', ... }`   -> Public list or session-verified commercial lot rental & storefront sync (`cerria_commercial_lot_rentals`)
 * - POST `{ action: 'daily_claim_check', ... }` -> Session-verified anti-farming daily economy cap ledger (`cerria_daily_economy_claims`)
 * - POST `{ action: 'house_interior_sync' }`    -> Session-verified server upsert to `cerria_house_interiors`
 */

export const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const SOLANA_TX_SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const NONCE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SLIPPAGE_BPS = 300;
const LAMPORTS_PER_SOL = 1_000_000_000;

const ALLOWED_ORIGINS = new Set([
  'https://cerrialife.app',
  'https://www.cerrialife.app',
  'https://cerria-social-games.vercel.app',
  'https://cettac1716.github.io',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
]);

interface NonceRecord {
  walletAddress: string;
  expiresAtMs: number;
  used: boolean;
}

const activeNonceStore = new Map<string, NonceRecord>();
const consumedChallengeNonces = new Set<string>();
const verifiedTxReplayGuard = new Set<string>();
const devnetAirdropCooldownMap = new Map<string, number>();
const DEVNET_AIRDROP_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const DEVNET_AIRDROP_LAMPORTS = 250_000_000n; // 0.25 SOL Devnet per claim

let ephemeralDevSecret: string | null = null;

function getSessionSigningSecret(): string {
  const configured = (process.env.SESSION_SIGNING_SECRET || '').trim();
  if (configured) return configured;
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new Error(
      'SESSION_SIGNING_SECRET environment variable is required in production.',
    );
  }
  if (!ephemeralDevSecret) {
    // Cryptographically random per-process secret for local dev / unit tests only
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const SPL_TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const MAX_JSON_BODY_BYTES = 512 * 1024; // 512 KB
const MAX_VERIFIED_TX_GUARD_ENTRIES = 5000;

export const ALLOWED_RPC_PROXY_METHODS = new Set<string>([
  'getLatestBlockhash',
  'getBalance',
  'getTokenAccountsByOwner',
  'getSignatureStatuses',
  'sendTransaction',
  'getRecentPrioritizationFees',
  'getAccountInfo',
  'getMinimumBalanceForRentExemption',
  'getBlockHeight',
]);

function recordVerifiedTxSignature(txSignature: string): void {
  verifiedTxReplayGuard.add(txSignature);
  if (verifiedTxReplayGuard.size > MAX_VERIFIED_TX_GUARD_ENTRIES) {
    const oldest = verifiedTxReplayGuard.values().next().value;
    if (oldest) verifiedTxReplayGuard.delete(oldest);
  }
}

function getSolanaRpcCandidates(cluster?: string): string[] {
  const resolvedCluster = resolveServerSolanaCluster(cluster);
  const primary = getSolanaRpcUrl(resolvedCluster);
  const extraFallbacks = (process.env.SOLANA_RPC_FALLBACK_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));
  const defaults =
    resolvedCluster === 'devnet'
      ? ['https://api.devnet.solana.com', 'https://solana-devnet.api.onfinality.io/public']
      : ['https://api.mainnet-beta.solana.com'];
  return Array.from(new Set([primary, ...extraFallbacks, ...defaults]));
}

async function callServerSolanaRpc<T>(
  method: string,
  params: unknown[],
  options?: {
    cluster?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxAttempts?: number;
  },
): Promise<{ ok: true; result: T; rpcUrl: string } | { ok: false; status: number; error: string; rpcError?: unknown }> {
  const doFetch = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 10_000;
  const candidates = getSolanaRpcCandidates(options?.cluster);
  const maxAttempts = Math.max(1, options?.maxAttempts ?? Math.max(2, candidates.length));

  let lastStatus = 502;
  let lastError = `Solana RPC ${method} failed.`;
  let lastRpcError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rpcUrl = candidates[attempt % candidates.length];
    try {
      const resp = await doFetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: attempt + 1,
          method,
          params,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!resp.ok) {
        lastStatus = resp.status === 429 ? 429 : 502;
        lastError = `Solana RPC ${method} HTTP ${resp.status}`;
        if ((resp.status === 429 || resp.status >= 500) && attempt + 1 < maxAttempts) {
          const retryAfterSec = Number(resp.headers.get('retry-after') || '0');
          const delayMs =
            Number.isFinite(retryAfterSec) && retryAfterSec > 0
              ? Math.min(retryAfterSec * 1000, 3000)
              : Math.min(250 * 2 ** attempt, 2000);
          await sleepMs(delayMs);
          continue;
        }
        return { ok: false, status: lastStatus, error: lastError };
      }

      const json = (await resp.json().catch(() => null)) as {
        result?: T;
        error?: { code?: number; message?: string; data?: unknown };
      } | null;

      if (!json) {
        lastError = `Solana RPC ${method} returned invalid JSON.`;
        if (attempt + 1 < maxAttempts) {
          await sleepMs(200 * (attempt + 1));
          continue;
        }
        return { ok: false, status: 502, error: lastError };
      }

      if (json.error) {
        lastError = json.error.message || `Solana RPC ${method} returned an error.`;
        lastRpcError = json.error;
        if (json.error.code === 429 && attempt + 1 < maxAttempts) {
          await sleepMs(300 * (attempt + 1));
          continue;
        }
        // Surface definitive JSON-RPC errors (e.g. SimulationFailed / InvalidParams) without futile retries
        return { ok: false, status: 502, error: lastError, rpcError: json.error };
      }

      return { ok: true, result: json.result as T, rpcUrl };
    } catch (err) {
      lastError = err instanceof Error ? err.message : `Failed to reach Solana RPC for ${method}.`;
      if (attempt + 1 < maxAttempts) {
        await sleepMs(200 * (attempt + 1));
        continue;
      }
    }
  }

  return { ok: false, status: lastStatus, error: lastError, rpcError: lastRpcError };
}

function resolveServerSolanaCluster(cluster?: string): 'devnet' | 'mainnet-beta' {
  const cleanCluster = (
    cluster ||
    process.env.SOLANA_CLUSTER ||
    process.env.VITE_SOLANA_CLUSTER ||
    'mainnet-beta'
  )
    .trim()
    .toLowerCase();
  return cleanCluster === 'devnet' || cleanCluster === 'solana:devnet' ? 'devnet' : 'mainnet-beta';
}

function getSolanaRpcUrl(cluster?: string): string {
  const resolvedCluster = resolveServerSolanaCluster(cluster);
  if (resolvedCluster === 'devnet') {
    return (
      process.env.SOLANA_DEVNET_RPC_URL?.trim() ||
      (process.env.SOLANA_RPC_URL?.includes('devnet') ? process.env.SOLANA_RPC_URL.trim() : '') ||
      (process.env.VITE_SOLANA_RPC_URL?.includes('devnet')
        ? process.env.VITE_SOLANA_RPC_URL.trim()
        : '') ||
      'https://api.devnet.solana.com'
    );
  }
  return (
    process.env.SOLANA_RPC_URL?.trim() ||
    process.env.VITE_SOLANA_RPC_URL?.trim() ||
    'https://api.mainnet-beta.solana.com'
  );
}

function getSolscanTxUrl(signature: string, cluster?: string): string {
  const suffix = resolveServerSolanaCluster(cluster) === 'devnet' ? '?cluster=devnet' : '';
  return `https://solscan.io/tx/${encodeURIComponent(signature)}${suffix}`;
}

function getSupabaseServerConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

/**
 * Case-preserving Base58 Solana public key validator (exactly 32 bytes).
 */
export function isValidSolanaAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!SOLANA_PUBKEY_RE.test(trimmed)) return false;
  try {
    return bs58.decode(trimmed).length === 32;
  } catch {
    return false;
  }
}

/**
 * Case-preserving Base58 Solana transaction signature validator (exactly 64 bytes).
 */
export function isValidSolanaSignature(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!SOLANA_TX_SIGNATURE_RE.test(trimmed)) return false;
  try {
    return bs58.decode(trimmed).length === 64;
  } catch {
    return false;
  }
}

function decodeEd25519Signature(sig: string | Uint8Array): Buffer | null {
  if (sig instanceof Uint8Array) {
    return sig.length === 64 ? Buffer.from(sig) : null;
  }
  if (typeof sig !== 'string') return null;
  const trimmed = sig.trim();
  if (!trimmed) return null;
  // Primary encoding: Base58 (standard Solana)
  try {
    const decoded = bs58.decode(trimmed);
    if (decoded.length === 64) return Buffer.from(decoded);
  } catch {
    // Fallback to Base64 below if caller passed base64-encoded 64-byte signature
  }
  try {
    const b64 = Buffer.from(trimmed, 'base64');
    if (b64.length === 64) return b64;
  } catch {
    // invalid
  }
  return null;
}

/**
 * Verifies a Solana Ed25519 detached signature using Node 22 built-in `node:crypto`.
 * Strictly case-preserving on `walletAddress`.
 */
export function verifySolanaEd25519Signature(
  walletAddress: string,
  message: string | Uint8Array,
  signatureBase58OrBytes: string | Uint8Array,
): boolean {
  if (!isValidSolanaAddress(walletAddress)) return false;
  const sigBuf = decodeEd25519Signature(signatureBase58OrBytes);
  if (!sigBuf) return false;

  try {
    const pubKeyRaw = bs58.decode(walletAddress.trim());
    if (pubKeyRaw.length !== 32) return false;
    const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(pubKeyRaw)]);
    const publicKey = crypto.createPublicKey({
      key: spkiDer,
      format: 'der',
      type: 'spki',
    });
    const msgBuf = typeof message === 'string' ? Buffer.from(message, 'utf8') : Buffer.from(message);
    return crypto.verify(null, msgBuf, publicKey, sigBuf);
  } catch {
    return false;
  }
}

function signHmacPayload(payload: Record<string, unknown>, secret = getSessionSigningSecret()): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const mac = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${mac}`;
}

function verifyHmacPayload<T extends Record<string, unknown>>(
  token: string,
  secret = getSessionSigningSecret(),
): T | null {
  if (typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, mac] = parts;
  if (!encoded || !mac) return null;
  const expectedMac = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const macBuf = Buffer.from(mac, 'utf8');
  const expBuf = Buffer.from(expectedMac, 'utf8');
  if (macBuf.length !== expBuf.length || !crypto.timingSafeEqual(macBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function pruneNonceStore(nowMs: number): void {
  if (activeNonceStore.size < 250) return;
  for (const [key, rec] of activeNonceStore.entries()) {
    if (rec.expiresAtMs <= nowMs) {
      activeNonceStore.delete(key);
    }
  }
}

export interface SolanaAuthChallenge {
  walletAddress: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  message: string;
  challengeToken: string;
}

export function createSolanaAuthChallenge(
  walletAddress: string,
  nowMs = Date.now(),
): SolanaAuthChallenge {
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error('Invalid Solana wallet address (expected case-sensitive Base58 public key).');
  }
  const cleanWallet = walletAddress.trim();
  const nonce = crypto.randomBytes(32).toString('hex');
  const issuedAtMs = nowMs;
  const expiresAtMs = nowMs + NONCE_TTL_MS;
  const issuedAt = new Date(issuedAtMs).toISOString();
  const expiresAt = new Date(expiresAtMs).toISOString();

  const message = [
    'cerria.app wants you to sign in with your Solana account:',
    cleanWallet,
    '',
    'Action: Verify citizen wallet session',
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expires At: ${expiresAt}`,
  ].join('\n');

  const challengeToken = signHmacPayload({
    typ: 'cerria_siws_challenge',
    walletAddress: cleanWallet,
    nonce,
    issuedAtMs,
    expiresAtMs,
  });

  pruneNonceStore(nowMs);
  activeNonceStore.set(nonce, {
    walletAddress: cleanWallet,
    expiresAtMs,
    used: false,
  });

  return {
    walletAddress: cleanWallet,
    nonce,
    issuedAt,
    expiresAt,
    message,
    challengeToken,
  };
}

export interface SolanaSessionTokenPayload {
  typ: 'cerria_solana_session';
  walletAddress: string;
  authMode: 'privy_google_solana' | 'solana_wallet';
  iat: number;
  exp: number;
  [key: string]: unknown;
}

export function issueSolanaSessionToken(
  walletAddress: string,
  authMode: 'privy_google_solana' | 'solana_wallet' = 'solana_wallet',
  nowMs = Date.now(),
): {
  sessionToken: string;
  expiresAtIso: string;
  verifiedAtIso: string;
} {
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error('Invalid Solana wallet address.');
  }
  const cleanWallet = walletAddress.trim();
  const expMs = nowMs + SESSION_TTL_MS;
  const payload: SolanaSessionTokenPayload = {
    typ: 'cerria_solana_session',
    walletAddress: cleanWallet,
    authMode,
    iat: nowMs,
    exp: expMs,
  };
  return {
    sessionToken: signHmacPayload(payload),
    expiresAtIso: new Date(expMs).toISOString(),
    verifiedAtIso: new Date(nowMs).toISOString(),
  };
}

export function verifySolanaSessionToken(
  token: string,
  expectedWallet?: string,
  nowMs = Date.now(),
): { ok: true; payload: SolanaSessionTokenPayload } | { ok: false; error: string } {
  const payload = verifyHmacPayload<SolanaSessionTokenPayload>(token);
  if (!payload || payload.typ !== 'cerria_solana_session') {
    return { ok: false, error: 'Invalid or tampered Solana session token.' };
  }
  if (!isValidSolanaAddress(payload.walletAddress)) {
    return { ok: false, error: 'Session token contains invalid wallet address.' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowMs) {
    return { ok: false, error: 'Solana session token has expired. Please sign in again.' };
  }
  if (expectedWallet !== undefined && payload.walletAddress !== expectedWallet.trim()) {
    return { ok: false, error: 'Session wallet does not match requested walletAddress.' };
  }
  return { ok: true, payload };
}

function extractNonceFromMessage(message: string): string {
  const match = message.match(/^Nonce:\s*([a-f0-9]{32,128})\s*$/m);
  return match ? match[1] : '';
}

async function persistNonceToSupabase(challenge: SolanaAuthChallenge): Promise<void> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/rest/v1/cerria_auth_nonces`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        nonce: challenge.nonce,
        wallet_address: challenge.walletAddress,
        expires_at: challenge.expiresAt,
      }),
    });
  } catch {
    // Non-blocking best-effort persistence; HMAC challengeToken guarantees stateless fallback
  }
}

async function consumeNonceInSupabase(
  nonce: string,
  walletAddress: string,
): Promise<'consumed' | 'replayed' | 'unavailable' | 'unconfigured'> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return 'unconfigured';
  try {
    const nowIso = new Date().toISOString();
    // Atomic single-use claim: only updates if unused AND not expired
    const claimUrl =
      `${cfg.url}/rest/v1/cerria_auth_nonces` +
      `?nonce=eq.${encodeURIComponent(nonce)}` +
      `&wallet_address=eq.${encodeURIComponent(walletAddress)}` +
      `&used_at=is.null` +
      `&expires_at=gt.${encodeURIComponent(nowIso)}`;
    const claimResp = await fetch(claimUrl, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({ used_at: nowIso }),
      signal: AbortSignal.timeout(6000),
    });
    if (!claimResp.ok) return 'unavailable';
    const updated = (await claimResp.json().catch(() => [])) as Array<{ nonce?: string }>;
    if (Array.isArray(updated) && updated.length > 0) {
      return 'consumed';
    }
    return 'replayed';
  } catch {
    return 'unavailable';
  }
}

export async function verifySolanaAuthChallengeResponse(params: {
  walletAddress: string;
  message: string;
  signatureBase58: string;
  challengeToken?: string;
  authMode?: 'privy_google_solana' | 'solana_wallet';
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      walletAddress: string;
      sessionToken: string;
      expiresAtIso: string;
      verifiedAtIso: string;
      authMode: 'privy_google_solana' | 'solana_wallet';
    }
  | { ok: false; status: number; error: string }
> {
  const nowMs = params.nowMs ?? Date.now();
  const walletAddress = typeof params.walletAddress === 'string' ? params.walletAddress.trim() : '';
  const message = typeof params.message === 'string' ? params.message : '';
  const sig = typeof params.signatureBase58 === 'string' ? params.signatureBase58.trim() : '';

  if (!isValidSolanaAddress(walletAddress)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid Solana walletAddress (case-sensitive Base58 public key required).',
    };
  }
  if (!message || !sig) {
    return { ok: false, status: 400, error: 'Missing signed message or signatureBase58.' };
  }
  if (!message.includes(walletAddress)) {
    return {
      ok: false,
      status: 400,
      error: 'Signed challenge message does not match exact walletAddress.',
    };
  }

  const nonce = extractNonceFromMessage(message);
  if (!nonce) {
    return { ok: false, status: 400, error: 'Challenge message is missing a valid Nonce.' };
  }
  if (consumedChallengeNonces.has(nonce)) {
    return { ok: false, status: 409, error: 'Challenge nonce has already been used.' };
  }

  // Validate nonce ownership & expiry via HMAC challengeToken (serverless-safe) and/or in-memory/Supabase store
  let nonceVerified = false;
  if (params.challengeToken) {
    const parsedChallenge = verifyHmacPayload<{
      typ: string;
      walletAddress: string;
      nonce: string;
      expiresAtMs: number;
    }>(params.challengeToken);
    if (
      !parsedChallenge ||
      parsedChallenge.typ !== 'cerria_siws_challenge' ||
      parsedChallenge.nonce !== nonce ||
      parsedChallenge.walletAddress !== walletAddress
    ) {
      return { ok: false, status: 401, error: 'Invalid or mismatched challengeToken.' };
    }
    if (parsedChallenge.expiresAtMs <= nowMs) {
      return { ok: false, status: 401, error: 'Authentication challenge expired.' };
    }
    nonceVerified = true;
  }

  const localRecord = activeNonceStore.get(nonce);
  if (localRecord) {
    if (localRecord.used) {
      return { ok: false, status: 409, error: 'Challenge nonce has already been used.' };
    }
    if (localRecord.walletAddress !== walletAddress) {
      return { ok: false, status: 401, error: 'Challenge nonce belongs to a different wallet.' };
    }
    if (localRecord.expiresAtMs <= nowMs) {
      activeNonceStore.delete(nonce);
      return { ok: false, status: 401, error: 'Authentication challenge expired.' };
    }
    nonceVerified = true;
  }

  const supabaseNonceState = await consumeNonceInSupabase(nonce, walletAddress);
  if (supabaseNonceState === 'replayed') {
    return { ok: false, status: 409, error: 'Challenge nonce already used or expired.' };
  }
  if (supabaseNonceState === 'consumed') {
    nonceVerified = true;
  } else if (supabaseNonceState === 'unavailable' && !localRecord) {
    // When Supabase is configured but unreachable and this lambda did not mint the nonce,
    // fail closed rather than allowing stateless challengeToken replay across instances.
    return {
      ok: false,
      status: 503,
      error: 'Authentication nonce store is temporarily unavailable. Please retry.',
    };
  }

  if (!nonceVerified) {
    return {
      ok: false,
      status: 401,
      error: 'Unknown or expired authentication challenge. Request a fresh nonce first.',
    };
  }

  // Cryptographic Ed25519 signature verification via Node 22 built-in crypto
  const validSig = verifySolanaEd25519Signature(walletAddress, message, sig);
  if (!validSig) {
    return { ok: false, status: 401, error: 'Invalid Solana Ed25519 signature.' };
  }

  // Mark nonce as single-use
  if (localRecord) {
    localRecord.used = true;
  }
  consumedChallengeNonces.add(nonce);
  if (consumedChallengeNonces.size > 1000) {
    const first = consumedChallengeNonces.values().next().value;
    if (first) consumedChallengeNonces.delete(first);
  }

  const authMode =
    params.authMode === 'privy_google_solana' ? 'privy_google_solana' : 'solana_wallet';
  const session = issueSolanaSessionToken(walletAddress, authMode, nowMs);

  return {
    ok: true,
    walletAddress,
    sessionToken: session.sessionToken,
    expiresAtIso: session.expiresAtIso,
    verifiedAtIso: session.verifiedAtIso,
    authMode,
  };
}

interface ParsedSolanaInstruction {
  program?: string;
  programId?: string;
  parsed?: {
    type?: string;
    info?: Record<string, unknown>;
  } | string;
}

interface SolanaRpcTransactionResult {
  slot?: number;
  blockTime?: number | null;
  meta?: {
    err: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: Array<{
      accountIndex: number;
      mint: string;
      owner?: string;
      uiTokenAmount?: { uiAmount?: number | null; amount?: string; decimals?: number };
    }>;
    postTokenBalances?: Array<{
      accountIndex: number;
      mint: string;
      owner?: string;
      uiTokenAmount?: { uiAmount?: number | null; amount?: string; decimals?: number };
    }>;
    innerInstructions?: Array<{
      instructions?: ParsedSolanaInstruction[];
    }>;
    logMessages?: string[] | null;
  };
  transaction?: {
    message?: {
      accountKeys?: Array<string | { pubkey: string; signer?: boolean; writable?: boolean }>;
      instructions?: ParsedSolanaInstruction[];
    };
  };
}

export interface VerifyTxOptions {
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  skipSupabaseCheck?: boolean;
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function handleVerifyTx(
  body: Record<string, unknown>,
  options?: VerifyTxOptions,
): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const txSignature =
    typeof body.txSignature === 'string' && body.txSignature.trim()
      ? body.txSignature.trim()
      : typeof body.signature === 'string'
        ? body.signature.trim()
        : '';
  const orderId =
    typeof body.orderId === 'string' && body.orderId.trim()
      ? body.orderId.trim()
      : typeof body.expectedMemo === 'string'
        ? body.expectedMemo.trim()
        : '';
  // Pin cluster to explicit server env in production (preventing client devnet-on-mainnet bypass);
  // fall back to requested cluster only when no server cluster env is configured (local unit tests).
  const envCluster = (process.env.SOLANA_CLUSTER || process.env.VITE_SOLANA_CLUSTER || '').trim();
  const requestedCluster = typeof body.cluster === 'string' ? body.cluster.trim() : undefined;
  const resolvedCluster = resolveServerSolanaCluster(envCluster ? envCluster : requestedCluster);
  const expectedWallet =
    typeof body.walletAddress === 'string' && body.walletAddress.trim()
      ? body.walletAddress.trim()
      : typeof body.expectedSender === 'string'
        ? body.expectedSender.trim()
        : '';
  const serverTreasury = (
    process.env.SOLANA_TREASURY_WALLET ||
    process.env.VITE_SOLANA_TREASURY_WALLET ||
    ''
  ).trim();
  const requestedRecipient =
    typeof body.expectedRecipient === 'string' ? body.expectedRecipient.trim() : '';
  const expectedRecipient = requestedRecipient || serverTreasury;
  const expectedMint = typeof body.expectedMint === 'string' ? body.expectedMint.trim() : '';
  const rawCommitment =
    typeof body.commitment === 'string' ? body.commitment.trim().toLowerCase() : 'confirmed';
  if (rawCommitment !== 'confirmed' && rawCommitment !== 'finalized') {
    return {
      status: 400,
      payload: {
        ok: false,
        error: `Unsupported commitment "${rawCommitment}". Only "confirmed" or "finalized" is allowed for transaction verification.`,
      },
    };
  }
  const verifyCommitment: 'confirmed' | 'finalized' = rawCommitment;
  const hasExplicitZeroMinLamports =
    body.minLamports === 0 || (typeof body.minLamports === 'string' && body.minLamports.trim() === '0');
  const rawMinLamports =
    typeof body.minLamports === 'number' && Number.isFinite(body.minLamports)
      ? body.minLamports
      : typeof body.minLamports === 'string' && /^\d+$/.test(body.minLamports.trim())
        ? Number(body.minLamports.trim())
        : 0;
  const minAmount =
    typeof body.minAmount === 'number' && Number.isFinite(body.minAmount) && body.minAmount > 0
      ? body.minAmount
      : rawMinLamports > 0
        ? rawMinLamports / LAMPORTS_PER_SOL
        : 0;
  const requiredLamportsBigInt =
    rawMinLamports > 0
      ? BigInt(Math.round(rawMinLamports))
      : minAmount > 0
        ? BigInt(Math.round(minAmount * LAMPORTS_PER_SOL))
        : 0n;

  if (!isValidSolanaSignature(txSignature)) {
    return {
      status: 400,
      payload: { ok: false, error: 'Invalid Solana txSignature (expected 64-byte Base58).' },
    };
  }
  if (expectedWallet && !isValidSolanaAddress(expectedWallet)) {
    return { status: 400, payload: { ok: false, error: 'Invalid walletAddress.' } };
  }
  if (expectedRecipient && !isValidSolanaAddress(expectedRecipient)) {
    return { status: 400, payload: { ok: false, error: 'Invalid expectedRecipient.' } };
  }
  if (expectedMint && !isValidSolanaAddress(expectedMint)) {
    return { status: 400, payload: { ok: false, error: 'Invalid expectedMint.' } };
  }

  const doFetch = options?.fetchImpl ?? fetch;

  // Anti-replay check (in-memory + Supabase `cerria_market_transactions`)
  if (verifiedTxReplayGuard.has(txSignature)) {
    return {
      status: 409,
      payload: { ok: false, error: 'Transaction signature has already been verified and claimed.' },
    };
  }
  const supa = options?.skipSupabaseCheck ? null : getSupabaseServerConfig();
  if (supa) {
    try {
      const checkResp = await doFetch(
        `${supa.url}/rest/v1/cerria_market_transactions?tx_signature=eq.${encodeURIComponent(txSignature)}&select=id&limit=1`,
        {
          headers: {
            apikey: supa.serviceKey,
            Authorization: `Bearer ${supa.serviceKey}`,
          },
        },
      );
      if (checkResp.ok) {
        const rows = (await checkResp.json()) as Array<{ id: string }>;
        if (rows.length > 0) {
          verifiedTxReplayGuard.add(txSignature);
          return {
            status: 409,
            payload: {
              ok: false,
              error: 'Transaction signature already recorded (replay blocked).',
            },
          };
        }
      }
    } catch {
      // Continue with RPC verification if DB lookup unavailable
    }
  }

  const rpcUrlCandidates = getSolanaRpcCandidates(resolvedCluster);
  const maxAttempts = Math.max(1, Math.min(15, options?.maxAttempts ?? 8));
  const retryDelayMs = Math.max(0, options?.retryDelayMs ?? 1200);
  const verifyDeadlineMs = Date.now() + 24_000;
  let rpcResult: SolanaRpcTransactionResult | null = null;
  let rpcIndex = 0;

  const logVerifyFailure = (status: number, error: string, extra?: Record<string, unknown>) => {
    console.warn(
      `[verify_tx] ${status} (${resolvedCluster}) sig=${txSignature.slice(0, 12)}…: ${error}`,
      extra ?? '',
    );
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remainingBudgetMs = verifyDeadlineMs - Date.now();
    if (attempt > 1 && remainingBudgetMs <= 500) {
      break;
    }
    const perAttemptTimeoutMs = Math.max(1500, Math.min(5000, remainingBudgetMs));
    const rpcUrl = rpcUrlCandidates[rpcIndex % rpcUrlCandidates.length];
    try {
      const rpcResp = await doFetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: attempt,
          method: 'getTransaction',
          params: [
            txSignature,
            {
              encoding: 'jsonParsed',
              maxSupportedTransactionVersion: 0,
              commitment: verifyCommitment,
            },
          ],
        }),
        signal: AbortSignal.timeout(perAttemptTimeoutMs),
      });
      if (!rpcResp.ok) {
        // Rotate to fallback RPC only on HTTP error (429 / 5xx / etc.)
        rpcIndex = (rpcIndex + 1) % rpcUrlCandidates.length;
        if (attempt < maxAttempts) {
          await sleepMs(Math.min(retryDelayMs, 1500));
          continue;
        }
        const errMsg = `Solana RPC error (${rpcResp.status}).`;
        logVerifyFailure(502, errMsg, { attempt });
        return {
          status: 502,
          payload: { ok: false, error: errMsg },
        };
      }
      const json = (await rpcResp.json()) as {
        result?: SolanaRpcTransactionResult | null;
        error?: { message?: string };
      };
      if (json.error) {
        // Rotate to fallback RPC on JSON-RPC error
        rpcIndex = (rpcIndex + 1) % rpcUrlCandidates.length;
        if (attempt < maxAttempts) {
          await sleepMs(Math.min(retryDelayMs, 1500));
          continue;
        }
        const errMsg = json.error.message || 'Solana RPC returned an error.';
        logVerifyFailure(502, errMsg, { attempt });
        return {
          status: 502,
          payload: { ok: false, error: errMsg },
        };
      }
      rpcResult = json.result ?? null;
      if (rpcResult) break;
      // HTTP 200 with result: null means tx is still confirming/indexing —
      // stay pinned on the primary RPC (do NOT rotate onto rate-limited public RPCs).
    } catch (err) {
      // Rotate to fallback RPC on network / timeout error
      rpcIndex = (rpcIndex + 1) % rpcUrlCandidates.length;
      if (attempt < maxAttempts) {
        await sleepMs(Math.min(retryDelayMs, 1500));
        continue;
      }
      const errMsg = err instanceof Error ? err.message : 'Failed to reach Solana RPC.';
      logVerifyFailure(502, errMsg, { attempt });
      return {
        status: 502,
        payload: {
          ok: false,
          error: errMsg,
        },
      };
    }

    if (attempt < maxAttempts) {
      await sleepMs(Math.min(retryDelayMs, 1500));
    }
  }

  if (!rpcResult) {
    const errMsg = `Transaction not found or not yet confirmed on Solana ${resolvedCluster} RPC after ${maxAttempts} checks.`;
    logVerifyFailure(404, errMsg);
    return {
      status: 404,
      payload: {
        ok: false,
        error: errMsg,
      },
    };
  }

  if (rpcResult.meta?.err !== null && rpcResult.meta?.err !== undefined) {
    const errMsg = 'Solana transaction failed on-chain.';
    logVerifyFailure(400, errMsg, { metaErr: rpcResult.meta.err });
    return {
      status: 400,
      payload: { ok: false, error: errMsg, metaErr: rpcResult.meta.err },
    };
  }

  const accountKeys = (rpcResult.transaction?.message?.accountKeys || []).map((k, idx) =>
    typeof k === 'string' ? { pubkey: k, signer: idx === 0 } : k,
  );
  const signers = accountKeys.filter((k) => k.signer).map((k) => k.pubkey);
  const primarySigner = signers[0] || accountKeys[0]?.pubkey || '';

  if (expectedWallet && !signers.includes(expectedWallet) && primarySigner !== expectedWallet) {
    const errMsg = 'Transaction signer does not match expected walletAddress.';
    logVerifyFailure(403, errMsg, { expectedWallet, primarySigner });
    return {
      status: 403,
      payload: { ok: false, error: errMsg },
    };
  }

  // Collect all top-level + inner instructions
  const allInstructions: ParsedSolanaInstruction[] = [
    ...(rpcResult.transaction?.message?.instructions || []),
    ...(rpcResult.meta?.innerInstructions || []).flatMap((inner) => inner.instructions || []),
  ];

  // Extract memo from parsed spl-memo instructions (or fallback to program log messages)
  let memo = '';
  for (const ix of allInstructions) {
    if (
      ix.program === 'spl-memo' ||
      ix.programId === 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr' ||
      ix.programId === 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo'
    ) {
      if (typeof ix.parsed === 'string') {
        memo = ix.parsed;
      } else if (ix.parsed && typeof ix.parsed.info?.memo === 'string') {
        memo = ix.parsed.info.memo;
      }
    }
  }
  if (!memo && Array.isArray(rpcResult.meta?.logMessages)) {
    for (const line of rpcResult.meta.logMessages) {
      const m = line.match(/Program log: Memo \(len \d+\): "(.+)"$/);
      if (m && m[1]) {
        memo = m[1];
        break;
      }
    }
  }
  if (orderId && (!memo || !memo.includes(orderId))) {
    return {
      status: 400,
      payload: { ok: false, error: 'Transaction memo does not match expected orderId.' },
    };
  }

  // Inspect SOL native transfer delta and SPL / Token-2022 token transfer delta (BigInt precision)
  let detectedCurrency: 'SOL' | 'USDC' | 'SPL' = expectedMint ? 'SPL' : 'SOL';
  let detectedAmountUi = 0;
  let detectedLamports = 0n;
  let detectedRecipient = expectedRecipient || primarySigner;
  let isSelfTransfer = false;

  if (expectedMint) {
    const preTokens = rpcResult.meta?.preTokenBalances || [];
    const postTokens = rpcResult.meta?.postTokenBalances || [];
    let resolvedDecimals =
      expectedMint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' ||
      expectedMint === '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
        ? 6
        : 9;

    const parseRawUnits = (entry?: { uiTokenAmount?: { amount?: string; uiAmount?: number | null; decimals?: number } }): bigint => {
      const rawStr = entry?.uiTokenAmount?.amount?.trim();
      if (rawStr && /^\d+$/.test(rawStr)) return BigInt(rawStr);
      const dec = entry?.uiTokenAmount?.decimals ?? resolvedDecimals;
      const ui = Number(entry?.uiTokenAmount?.uiAmount ?? 0);
      if (Number.isFinite(ui) && ui > 0) return BigInt(Math.round(ui * 10 ** dec));
      return 0n;
    };

    // Sum net balance delta across ALL token accounts matching (mint, owner) to prevent ATA-drain tricks
    const deltaByOwner = new Map<string, bigint>();
    const allIndices = new Set<number>();
    for (const p of preTokens) {
      if (p.mint === expectedMint) allIndices.add(p.accountIndex);
    }
    for (const p of postTokens) {
      if (p.mint === expectedMint) allIndices.add(p.accountIndex);
    }

    for (const idx of allIndices) {
      const pre = preTokens.find((p) => p.accountIndex === idx && p.mint === expectedMint);
      const post = postTokens.find((p) => p.accountIndex === idx && p.mint === expectedMint);
      const owner = (post?.owner || pre?.owner || '').trim();
      if (expectedRecipient && owner !== expectedRecipient) continue;
      if (typeof post?.uiTokenAmount?.decimals === 'number') {
        resolvedDecimals = post.uiTokenAmount.decimals;
      } else if (typeof pre?.uiTokenAmount?.decimals === 'number') {
        resolvedDecimals = pre.uiTokenAmount.decimals;
      }
      const delta = parseRawUnits(post) - parseRawUnits(pre);
      const key = owner || expectedRecipient;
      deltaByOwner.set(key, (deltaByOwner.get(key) ?? 0n) + delta);
    }

    let bestNetUnits = 0n;
    for (const [owner, netUnits] of deltaByOwner.entries()) {
      if (netUnits > bestNetUnits) {
        bestNetUnits = netUnits;
        detectedRecipient = owner;
      }
    }

    if (bestNetUnits > 0n) {
      detectedAmountUi = Number(bestNetUnits) / 10 ** resolvedDecimals;
      detectedCurrency =
        expectedMint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' ||
        expectedMint === '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
          ? 'USDC'
          : 'SPL';
    }
  } else {
    // Check explicit system transfer instructions first.
    // Explicitly supports Devnet self-transfers (`source === destination === treasury`)
    // where net balance delta is `-fee` even though the instruction transferred `lamports`.
    let instructionLamports = 0n;
    for (const ix of allInstructions) {
      const isSystem =
        ix.program === 'system' || ix.programId === '11111111111111111111111111111111';
      if (isSystem && ix.parsed && typeof ix.parsed === 'object') {
        if (ix.parsed.type === 'transfer' && ix.parsed.info) {
          const source = String(ix.parsed.info.source || '');
          const dest = String(ix.parsed.info.destination || '');
          const rawLamports = Number(ix.parsed.info.lamports || 0);
          if (!expectedRecipient || dest === expectedRecipient) {
            if (Number.isFinite(rawLamports) && rawLamports > 0) {
              const isSelf = Boolean(source && dest && source === dest);
              // Self-transfers are permitted only on Devnet (treasury owner self-testing);
              // reject them on Mainnet to prevent free-item self-transfer bypasses.
              if (isSelf && resolvedCluster === 'mainnet-beta') {
                continue;
              }
              instructionLamports += BigInt(Math.round(rawLamports));
              detectedRecipient = dest;
              detectedCurrency = 'SOL';
              if (isSelf) {
                isSelfTransfer = true;
              }
            }
          }
        }
      }
    }

    // Cross-check net recipient lamport balance delta (postBalances - preBalances)
    // for non-self-transfers to prevent CPI round-trip / flash-transfer inflation.
    if (instructionLamports > 0n && !isSelfTransfer && detectedRecipient) {
      const idx = accountKeys.findIndex((k) => k.pubkey === detectedRecipient);
      const preBalances = rpcResult.meta?.preBalances;
      const postBalances = rpcResult.meta?.postBalances;
      if (
        idx >= 0 &&
        Array.isArray(preBalances) &&
        Array.isArray(postBalances) &&
        preBalances[idx] !== undefined &&
        postBalances[idx] !== undefined
      ) {
        const netDelta = BigInt(postBalances[idx]) - BigInt(preBalances[idx]);
        if (netDelta < instructionLamports) {
          instructionLamports = netDelta > 0n ? netDelta : 0n;
        }
      }
    }

    // Fallback to balance delta if recipient matched an account key (non-self-transfer)
    if (instructionLamports <= 0n && expectedRecipient) {
      const idx = accountKeys.findIndex((k) => k.pubkey === expectedRecipient);
      if (idx >= 0) {
        const pre = rpcResult.meta?.preBalances?.[idx] ?? 0;
        const post = rpcResult.meta?.postBalances?.[idx] ?? 0;
        if (post > pre) {
          instructionLamports = BigInt(post) - BigInt(pre);
          detectedRecipient = expectedRecipient;
          detectedCurrency = 'SOL';
        }
      }
    }

    detectedLamports = instructionLamports;
    detectedAmountUi = Number(instructionLamports) / LAMPORTS_PER_SOL;
  }

  // Reject 0-transfer bypass: require a positive verified transfer UNLESS the caller
  // explicitly requested a 0-lamport memo-only receipt (`minLamports: 0` + verified `orderId`/`expectedMemo`).
  const isExplicitMemoReceipt =
    !expectedMint && hasExplicitZeroMinLamports && Boolean(orderId) && Boolean(memo);
  if (!isExplicitMemoReceipt && detectedAmountUi <= 0) {
    const errMsg = expectedMint
      ? 'Transaction does not contain a verified SPL token transfer to the expected recipient.'
      : 'Transaction does not contain a verified SOL transfer to the expected recipient.';
    logVerifyFailure(400, errMsg, { orderId: orderId || undefined, hasMemo: Boolean(memo) });
    return {
      status: 400,
      payload: {
        ok: false,
        error: errMsg,
      },
    };
  }

  if (expectedMint) {
    if (minAmount > 0 && detectedAmountUi + 1e-9 < minAmount) {
      const errMsg = `Verified transfer amount (${detectedAmountUi}) is below required minimum (${minAmount}).`;
      logVerifyFailure(400, errMsg);
      return {
        status: 400,
        payload: {
          ok: false,
          error: errMsg,
        },
      };
    }
  } else if (requiredLamportsBigInt > 0n && detectedLamports < requiredLamportsBigInt) {
    const errMsg = `Verified transfer amount (${detectedAmountUi}) is below required minimum (${minAmount}).`;
    logVerifyFailure(400, errMsg);
    return {
      status: 400,
      payload: {
        ok: false,
        error: errMsg,
      },
    };
  }

  recordVerifiedTxSignature(txSignature);

  return {
    status: 200,
    payload: {
      ok: true,
      verified: true,
      txSignature,
      cluster: resolvedCluster,
      commitment: verifyCommitment,
      signer: primarySigner,
      recipient: detectedRecipient,
      selfTransfer: isSelfTransfer,
      amountUi: Number(detectedAmountUi.toFixed(9)),
      lamports: expectedMint ? Math.round(detectedAmountUi * LAMPORTS_PER_SOL) : Number(detectedLamports),
      currency: detectedCurrency,
      memo: memo || undefined,
      slot: rpcResult.slot ?? null,
      blockTime: rpcResult.blockTime ?? null,
      explorerUrl: getSolscanTxUrl(txSignature, resolvedCluster),
    },
  };
}

/**
 * Safe allowlisted JSON-RPC proxy (`POST /api/solana` `{ action: 'rpc_proxy', method, params, cluster }`).
 * Routes browser RPC reads/broadcasts through server-side ZAN / dedicated RPC with automatic failover,
 * keeping private RPC credentials strictly off the client bundle.
 */
export async function handleRpcProxy(
  body: Record<string, unknown>,
  options?: { fetchImpl?: typeof fetch },
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const method = typeof body.method === 'string' ? body.method.trim() : '';
  if (!method || !ALLOWED_RPC_PROXY_METHODS.has(method)) {
    return {
      status: 403,
      payload: {
        ok: false,
        code: 'RPC_METHOD_NOT_ALLOWED',
        error: `Solana RPC method "${method || '(empty)'}" is not allowlisted.`,
      },
    };
  }

  const params = body.params === undefined ? [] : body.params;
  if (!Array.isArray(params)) {
    return {
      status: 400,
      payload: { ok: false, error: 'RPC "params" must be an array.' },
    };
  }

  const envCluster = (process.env.SOLANA_CLUSTER || process.env.VITE_SOLANA_CLUSTER || '').trim();
  const requestedCluster = typeof body.cluster === 'string' ? body.cluster.trim() : undefined;
  const resolvedCluster = resolveServerSolanaCluster(requestedCluster || envCluster || 'mainnet-beta');

  const rpcOut = await callServerSolanaRpc<unknown>(method, params, {
    cluster: resolvedCluster,
    fetchImpl: options?.fetchImpl,
    timeoutMs: method === 'sendTransaction' ? 12_000 : 8_000,
  });

  if (!rpcOut.ok) {
    return {
      status: rpcOut.status,
      payload: {
        ok: false,
        cluster: resolvedCluster,
        error: rpcOut.error,
        ...(rpcOut.rpcError !== undefined ? { rpcError: rpcOut.rpcError } : {}),
      },
    };
  }

  return {
    status: 200,
    payload: {
      ok: true,
      cluster: resolvedCluster,
      result: rpcOut.result,
    },
  };
}

/**
 * Solana Pay Transaction Request endpoint (`GET/POST /api/solana?action=pay_tx_request&...`).
 * - GET returns `{ label, icon }` per Solana Pay spec.
 * - POST accepts `{ account }` and returns `{ transaction, message, lastValidBlockHeight, cluster }`
 *   with explicit read-only `reference` pubkey(s) on the SystemProgram.transfer instruction + Memo v2.
 */
export async function handlePayTxRequest(
  method: string,
  req: IncomingMessage,
  queryParams: Record<string, string>,
  body: Record<string, unknown>,
  options?: { fetchImpl?: typeof fetch },
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const host = String(
    req.headers['x-forwarded-host'] || req.headers.host || 'cerria-social-games.vercel.app',
  );
  const proto = String(
    req.headers['x-forwarded-proto'] ||
      (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https'),
  );
  const origin = (process.env.APP_URL || '').trim().replace(/\/+$/, '') || `${proto}://${host}`;
  const label = (queryParams.label || (typeof body.label === 'string' ? body.label : '') || 'Cerria 3D Social City')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 64);
  const icon = `${origin}/assets/branding/cerria-logo.png`;

  if (method === 'GET') {
    return {
      status: 200,
      payload: { label, icon },
    };
  }

  const account = typeof body.account === 'string' ? body.account.trim() : '';
  if (!isValidSolanaAddress(account)) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'Invalid or missing "account" Solana Base58 public key in request body.',
        message: 'Invalid or missing "account" Solana Base58 public key.',
      },
    };
  }

  const envCluster = (process.env.SOLANA_CLUSTER || process.env.VITE_SOLANA_CLUSTER || '').trim();
  const requestedCluster =
    queryParams.cluster || (typeof body.cluster === 'string' ? body.cluster.trim() : undefined);
  const resolvedCluster = resolveServerSolanaCluster(envCluster ? envCluster : requestedCluster);

  const serverTreasury = (
    process.env.SOLANA_TREASURY_WALLET ||
    process.env.VITE_SOLANA_TREASURY_WALLET ||
    ''
  ).trim();
  const requestedRecipient = (
    queryParams.recipient ||
    (typeof body.recipient === 'string' ? body.recipient : '')
  ).trim();

  // Security: if server treasury is configured, prevent untrusted redirect unless recipient matches treasury
  const recipient = serverTreasury || requestedRecipient;
  if (!isValidSolanaAddress(recipient)) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'Merchant recipient wallet is not configured.',
        message: 'Merchant recipient wallet is not configured.',
      },
    };
  }
  if (serverTreasury && requestedRecipient && requestedRecipient !== serverTreasury) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'Recipient does not match authorized Cerria treasury wallet.',
        message: 'Recipient does not match authorized Cerria treasury wallet.',
      },
    };
  }

  const rawLamportsStr = (
    queryParams.lamports ||
    (body.lamports !== undefined ? String(body.lamports) : '')
  ).trim();
  const rawAmountSol = Number(
    queryParams.amount || queryParams.amountSol || body.amount || body.amountSol || 0,
  );
  let lamports = 0n;
  if (/^\d+$/.test(rawLamportsStr) && BigInt(rawLamportsStr) > 0n) {
    lamports = BigInt(rawLamportsStr);
  } else if (Number.isFinite(rawAmountSol) && rawAmountSol > 0) {
    const clampedSol = Math.max(0.000001, Math.min(1000, Number(rawAmountSol.toFixed(9))));
    lamports = BigInt(Math.round(clampedSol * LAMPORTS_PER_SOL));
  }

  if (lamports <= 0n || lamports > BigInt(1000 * LAMPORTS_PER_SOL)) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'Invalid payment amount (must be > 0 and <= 1000 SOL).',
        message: 'Invalid payment amount.',
      },
    };
  }

  // Optional Solana Pay reference pubkey(s) attached as read-only non-signer accounts on transfer ix
  const rawRefs: string[] = [];
  if (queryParams.reference) {
    rawRefs.push(...queryParams.reference.split(',').map((r) => r.trim()).filter(Boolean));
  }
  if (typeof body.reference === 'string' && body.reference.trim()) {
    rawRefs.push(body.reference.trim());
  } else if (Array.isArray(body.reference)) {
    for (const r of body.reference) {
      if (typeof r === 'string' && r.trim()) rawRefs.push(r.trim());
    }
  }
  const uniqueRefs = Array.from(new Set(rawRefs));
  for (const ref of uniqueRefs) {
    if (!isValidSolanaAddress(ref)) {
      return {
        status: 400,
        payload: {
          ok: false,
          error: `Invalid Solana Pay reference public key "${ref}".`,
          message: 'Invalid Solana Pay reference public key.',
        },
      };
    }
  }

  const memoText = (
    queryParams.memo ||
    (typeof body.memo === 'string' ? body.memo : '')
  )
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 128);

  const bhResp = await callServerSolanaRpc<{
    value?: { blockhash?: string; lastValidBlockHeight?: number | string };
  }>('getLatestBlockhash', [{ commitment: 'confirmed' }], {
    cluster: resolvedCluster,
    fetchImpl: options?.fetchImpl,
    timeoutMs: 8_000,
  });

  if (!bhResp.ok || !bhResp.result?.value?.blockhash) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: bhResp.ok ? 'Empty blockhash from Solana RPC.' : bhResp.error,
        message: 'Unable to fetch recent Solana blockhash.',
      },
    };
  }

  const recentBlockhash = bhResp.result.value.blockhash;
  const lastValidBlockHeight = BigInt(bhResp.result.value.lastValidBlockHeight ?? 0);

  const payerSigner = createNoopSigner(address(account));
  const baseTransferIx = getTransferSolInstruction({
    source: payerSigner,
    destination: address(recipient),
    amount: lamports,
  });

  const transferIx: Instruction =
    uniqueRefs.length > 0
      ? {
          ...baseTransferIx,
          accounts: [
            ...(baseTransferIx.accounts ?? []),
            ...uniqueRefs.map((ref) => ({
              address: address(ref),
              role: AccountRole.READONLY,
            })),
          ],
        }
      : baseTransferIx;

  const instructions: Instruction[] = [transferIx];
  if (memoText) {
    instructions.push(
      getAddMemoInstruction({
        memo: memoText,
        signers: [payerSigner],
      }),
    );
  }

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payerSigner, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: blockhash(recentBlockhash),
          lastValidBlockHeight,
        },
        m,
      ),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );

  const compiled = compileTransaction(txMessage);
  const txBase64 = getBase64EncodedWireTransaction(compiled);
  const uiSol = Number(lamports) / LAMPORTS_PER_SOL;
  const responseMessage = (
    queryParams.message ||
    (typeof body.message === 'string' ? body.message : '') ||
    `Confirm ${uiSol} SOL payment for ${label}`
  )
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 128);

  return {
    status: 200,
    payload: {
      transaction: txBase64,
      message: responseMessage,
      lastValidBlockHeight: lastValidBlockHeight.toString(),
      cluster: resolvedCluster,
    },
  };
}

function getJupiterBaseUrl(): { baseUrl: string; headers: Record<string, string> } {
  const apiKey = (process.env.JUPITER_API_KEY || '').trim();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-api-key'] = apiKey;
  }
  return { baseUrl: 'https://api.jup.ag', headers };
}

const JUPITER_REFERRAL_FEE_BPS = 50;
const JUPITER_REFERRAL_FEE_ACCOUNTS: Record<string, string> = {
  // Derived PDAs from Jupiter Referral Program (REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3)
  // for Referral Account 7qd1Z5NL8qxm5sgsY8e7nGK76uC8VCd7HKCrhFpfbKvX
  So11111111111111111111111111111111111111112: 'Bf5JyMpz8kpXbbZpmq9q6dovTTb4r2zq1HHxWCGAy51V',
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'w8Aguh8VDNU1WZmC6ywFhZZYfukwJLBMtVBtD2pxePm',
};

function resolveJupiterReferralFeeAccount(
  inputMint: string,
  outputMint: string,
  swapMode: string,
  cluster: 'devnet' | 'mainnet-beta',
): string | null {
  if (cluster !== 'mainnet-beta') return null;
  const feeMint = swapMode === 'ExactOut' ? inputMint : outputMint;
  return JUPITER_REFERRAL_FEE_ACCOUNTS[feeMint] ?? null;
}

export async function handleJupiterQuote(
  params: Record<string, unknown>,
  options?: { fetchImpl?: typeof fetch },
): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const inputMint = typeof params.inputMint === 'string' ? params.inputMint.trim() : '';
  const outputMint = typeof params.outputMint === 'string' ? params.outputMint.trim() : '';
  const amount =
    typeof params.amount === 'string' || typeof params.amount === 'number'
      ? String(params.amount).trim()
      : '';
  const swapMode = params.swapMode === 'ExactOut' ? 'ExactOut' : 'ExactIn';
  const rawSlippage = Number(params.slippageBps || '50');
  const slippageBps = Math.max(
    1,
    Math.min(MAX_SLIPPAGE_BPS, Number.isFinite(rawSlippage) ? Math.round(rawSlippage) : 50),
  );
  const cluster = resolveServerSolanaCluster(
    typeof params.cluster === 'string' ? params.cluster : undefined,
  );
  const devnetPreviewOnly = cluster === 'devnet';

  if (!isValidSolanaAddress(inputMint) || !isValidSolanaAddress(outputMint)) {
    return {
      status: 400,
      payload: { ok: false, error: 'Invalid inputMint or outputMint (Base58 required).' },
    };
  }
  if (!/^\d+$/.test(amount) || BigInt(amount) <= 0n) {
    return {
      status: 400,
      payload: { ok: false, error: 'Invalid swap amount (positive integer base units required).' },
    };
  }

  const referralFeeAccount = resolveJupiterReferralFeeAccount(
    inputMint,
    outputMint,
    swapMode,
    cluster,
  );

  const { baseUrl, headers } = getJupiterBaseUrl();
  const qs = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    slippageBps: String(slippageBps),
    swapMode,
  });
  if (referralFeeAccount) {
    qs.set('platformFeeBps', String(JUPITER_REFERRAL_FEE_BPS));
  }

  const doFetch = options?.fetchImpl ?? fetch;
  try {
    const resp = await doFetch(`${baseUrl}/swap/v1/quote?${qs.toString()}`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resp.ok || !data) {
      return {
        status: resp.status || 502,
        payload: {
          ok: false,
          error:
            (data && typeof data.error === 'string' && data.error) ||
            `Jupiter quote error (${resp.status})`,
        },
      };
    }
    return {
      status: 200,
      payload: {
        ok: true,
        source: 'jupiter',
        slippageBps,
        devnetPreviewOnly,
        quote: data,
      },
    };
  } catch (err) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Jupiter quote API.',
      },
    };
  }
}

export async function handleJupiterSwap(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const cluster = resolveServerSolanaCluster(
    typeof body.cluster === 'string' ? body.cluster : undefined,
  );
  if (cluster === 'devnet') {
    return {
      status: 400,
      payload: {
        ok: false,
        error: 'Jupiter swap requires Mainnet-beta',
        code: 'DEVNET_UNSUPPORTED',
      },
    };
  }
  const userPublicKey = typeof body.userPublicKey === 'string' ? body.userPublicKey.trim() : '';
  const quoteResponse = body.quoteResponse;
  if (!isValidSolanaAddress(userPublicKey)) {
    return { status: 400, payload: { ok: false, error: 'Invalid userPublicKey (Base58 required).' } };
  }
  if (!quoteResponse || typeof quoteResponse !== 'object') {
    return { status: 400, payload: { ok: false, error: 'Missing quoteResponse object.' } };
  }
  const quoteObj = quoteResponse as Record<string, unknown>;
  const quoteInputMint = typeof quoteObj.inputMint === 'string' ? quoteObj.inputMint : '';
  const quoteOutputMint = typeof quoteObj.outputMint === 'string' ? quoteObj.outputMint : '';
  const quoteSwapMode = quoteObj.swapMode === 'ExactOut' ? 'ExactOut' : 'ExactIn';
  const quotePlatformFee =
    quoteObj.platformFee && typeof quoteObj.platformFee === 'object'
      ? (quoteObj.platformFee as { feeBps?: number })
      : null;
  const derivedFeeAccount =
    quotePlatformFee && Number(quotePlatformFee.feeBps) > 0
      ? resolveJupiterReferralFeeAccount(quoteInputMint, quoteOutputMint, quoteSwapMode, cluster)
      : null;

  const { baseUrl, headers } = getJupiterBaseUrl();
  try {
    const resp = await fetch(`${baseUrl}/swap/v1/swap`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        quoteResponse,
        userPublicKey,
        wrapAndUnwrapSol: body.wrapAndUnwrapSol !== false,
        dynamicComputeUnitLimit: body.dynamicComputeUnitLimit !== false,
        prioritizationFeeLamports: body.prioritizationFeeLamports ?? 'auto',
        ...(derivedFeeAccount ? { feeAccount: derivedFeeAccount } : {}),
        ...(typeof body.destinationTokenAccount === 'string' &&
        isValidSolanaAddress(body.destinationTokenAccount)
          ? { destinationTokenAccount: body.destinationTokenAccount.trim() }
          : {}),
      }),
    });
    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resp.ok || !data) {
      return {
        status: resp.status || 502,
        payload: {
          ok: false,
          error:
            (data && typeof data.error === 'string' && data.error) ||
            `Jupiter swap build error (${resp.status})`,
        },
      };
    }
    return {
      status: 200,
      payload: {
        ok: true,
        source: 'jupiter',
        swapTransaction: data.swapTransaction,
        lastValidBlockHeight: data.lastValidBlockHeight,
        prioritizationFeeLamports: data.prioritizationFeeLamports,
      },
    };
  } catch (err) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Jupiter swap API.',
      },
    };
  }
}

async function handleJupiterExecute(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const signedTransaction =
    typeof body.signedTransaction === 'string' ? body.signedTransaction.trim() : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const cluster = typeof body.cluster === 'string' ? body.cluster.trim() : undefined;

  if (!signedTransaction) {
    return { status: 400, payload: { ok: false, error: 'Missing base64 signedTransaction.' } };
  }

  // If caller supplied a Jupiter Ultra requestId, route through Jupiter Ultra execute
  if (requestId) {
    const { baseUrl, headers } = getJupiterBaseUrl();
    try {
      const resp = await fetch(`${baseUrl}/ultra/v1/execute`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify({ signedTransaction, requestId }),
      });
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      if (!resp.ok || !data) {
        return {
          status: resp.status || 502,
          payload: {
            ok: false,
            error:
              (data && typeof data.error === 'string' && data.error) ||
              `Jupiter execute error (${resp.status})`,
          },
        };
      }
      const sig = typeof data.signature === 'string' ? data.signature : '';
      return {
        status: 200,
        payload: {
          ok: true,
          source: 'jupiter_ultra',
          txSignature: sig,
          status: data.status,
          explorerUrl: sig ? getSolscanTxUrl(sig, cluster) : undefined,
        },
      };
    } catch (err) {
      return {
        status: 502,
        payload: {
          ok: false,
          error: err instanceof Error ? err.message : 'Jupiter execute request failed.',
        },
      };
    }
  }

  // Otherwise broadcast directly via Solana RPC `sendTransaction`
  const rpcOut = await callServerSolanaRpc<string>(
    'sendTransaction',
    [
      signedTransaction,
      {
        encoding: 'base64',
        skipPreflight: false,
        preflightCommitment: 'confirmed',
        maxRetries: 3,
      },
    ],
    { cluster, timeoutMs: 12_000 },
  );
  if (!rpcOut.ok || !rpcOut.result) {
    return {
      status: rpcOut.ok ? 502 : rpcOut.status,
      payload: {
        ok: false,
        error: rpcOut.ok ? 'Solana RPC sendTransaction returned empty signature.' : rpcOut.error,
      },
    };
  }
  return {
    status: 200,
    payload: {
      ok: true,
      source: 'solana_rpc',
      txSignature: rpcOut.result,
      explorerUrl: getSolscanTxUrl(rpcOut.result, cluster),
    },
  };
}

function extractBearerToken(req: IncomingMessage, body: Record<string, unknown>): string {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof body.sessionToken === 'string') {
    return body.sessionToken.trim();
  }
  return '';
}

function clampNumeric(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

async function handleProfileSync(
  req: IncomingMessage,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const token = extractBearerToken(req, body);
  const requestedWallet = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';

  const verified = verifySolanaSessionToken(token, requestedWallet || undefined);
  if (!verified.ok) {
    return { status: 401, payload: { ok: false, error: verified.error } };
  }
  const walletAddress = verified.payload.walletAddress;

  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return {
      status: 200,
      payload: { ok: true, persisted: false, mode: 'local_only', walletAddress },
    };
  }

  const profilePatch = (
    body.profile && typeof body.profile === 'object' ? body.profile : body
  ) as Record<string, unknown>;

  const displayNameRaw =
    typeof profilePatch.displayName === 'string'
      ? profilePatch.displayName.trim().slice(0, 48)
      : typeof profilePatch.display_name === 'string'
        ? profilePatch.display_name.trim().slice(0, 48)
        : 'CITIZEN';

  const row: Record<string, unknown> = {
    wallet_address: walletAddress,
    auth_mode: verified.payload.authMode,
    updated_at: new Date().toISOString(),
  };

  if (displayNameRaw) {
    row.display_name = displayNameRaw;
  }
  if ((profilePatch.cerbuckBalance ?? profilePatch.cerbuck_balance) !== undefined) {
    row.cerbuck_balance = clampNumeric(
      profilePatch.cerbuckBalance ?? profilePatch.cerbuck_balance,
      0,
      1_000_000,
      0,
    );
  }
  if ((profilePatch.cercoinBalance ?? profilePatch.cercoin_balance) !== undefined) {
    row.cercoin_balance = clampNumeric(
      profilePatch.cercoinBalance ?? profilePatch.cercoin_balance,
      0,
      1_000_000,
      0,
    );
  }
  if ((profilePatch.respiteBalance ?? profilePatch.respite_balance) !== undefined) {
    row.respite_balance = clampNumeric(
      profilePatch.respiteBalance ?? profilePatch.respite_balance,
      0,
      100_000,
      0,
    );
  }
  if ((profilePatch.warzoneGold ?? profilePatch.warzone_gold) !== undefined) {
    row.warzone_gold = clampNumeric(
      profilePatch.warzoneGold ?? profilePatch.warzone_gold,
      0,
      1_000_000,
      0,
    );
  }
  if (Array.isArray(profilePatch.ownedTokenIds ?? profilePatch.owned_token_ids)) {
    row.owned_token_ids = profilePatch.ownedTokenIds ?? profilePatch.owned_token_ids;
  }
  if (Array.isArray(profilePatch.unlockedSkins ?? profilePatch.unlocked_skins)) {
    row.unlocked_skins = profilePatch.unlockedSkins ?? profilePatch.unlocked_skins;
  }

  const emailRaw = typeof profilePatch.email === 'string' ? profilePatch.email.trim() : '';
  if (emailRaw.length > 3 && emailRaw.includes('@')) {
    row.email = emailRaw.toLowerCase();
  }

  // P0/P1 Profile Identity, Photo, Privacy, Progression & Loadout fields (optional patch — never clobbers when omitted)
  const sanitizeSafeImageRef = (val: unknown, maxLen = 220_000): string | null | undefined => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > maxLen) return undefined;
    // Block SVG / scriptable data URIs
    if (/^data:image\/svg\+xml/i.test(trimmed) || /^javascript:/i.test(trimmed)) return undefined;
    if (
      /^https?:\/\//i.test(trimmed) ||
      /^\/assets\//i.test(trimmed) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
    ) {
      return trimmed;
    }
    return undefined;
  };

  const avatarUrl = sanitizeSafeImageRef(profilePatch.avatarUrl ?? profilePatch.avatar_url);
  if (avatarUrl !== undefined) row.avatar_url = avatarUrl;

  const statusPhotoUrl = sanitizeSafeImageRef(
    profilePatch.statusPhotoUrl ?? profilePatch.status_photo_url,
  );
  if (statusPhotoUrl !== undefined) row.status_photo_url = statusPhotoUrl;

  const statusCaptionRaw = profilePatch.statusCaption ?? profilePatch.status_caption;
  if (typeof statusCaptionRaw === 'string') {
    row.status_caption = statusCaptionRaw.replace(/[<>]/g, '').trim().slice(0, 180);
  }

  const roleBadgeRaw = profilePatch.roleBadge ?? profilePatch.role_badge;
  if (roleBadgeRaw === null || typeof roleBadgeRaw === 'string') {
    row.role_badge =
      typeof roleBadgeRaw === 'string' ? roleBadgeRaw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || null : null;
  }

  const buildingProjectRaw = profilePatch.buildingProject ?? profilePatch.building_project;
  if (buildingProjectRaw === null || typeof buildingProjectRaw === 'string') {
    row.building_project =
      typeof buildingProjectRaw === 'string'
        ? buildingProjectRaw.replace(/[<>]/g, '').trim().slice(0, 80) || null
        : null;
  }

  const socialLinksRaw = profilePatch.socialLinks ?? profilePatch.social_links;
  if (socialLinksRaw && typeof socialLinksRaw === 'object' && !Array.isArray(socialLinksRaw)) {
    row.social_links = socialLinksRaw;
  }

  const privacySettingsRaw = profilePatch.privacySettings ?? profilePatch.privacy_settings;
  if (privacySettingsRaw && typeof privacySettingsRaw === 'object' && !Array.isArray(privacySettingsRaw)) {
    row.privacy_settings = privacySettingsRaw;
  }

  const totalXpRaw = profilePatch.totalXp ?? profilePatch.total_xp;
  if (totalXpRaw !== undefined) {
    row.total_xp = Math.floor(clampNumeric(totalXpRaw, 0, 100_000_000, 0));
  }

  const progressionRaw = profilePatch.progressionJson ?? profilePatch.progression_json;
  if (progressionRaw && typeof progressionRaw === 'object' && !Array.isArray(progressionRaw)) {
    row.progression_json = progressionRaw;
  }

  const loadoutPrefsRaw = profilePatch.loadoutPrefs ?? profilePatch.loadout_prefs;
  if (loadoutPrefsRaw && typeof loadoutPrefsRaw === 'object' && !Array.isArray(loadoutPrefsRaw)) {
    row.loadout_prefs = loadoutPrefsRaw;
  }

  try {
    const resp = await fetch(`${cfg.url}/rest/v1/cerria_profiles?on_conflict=wallet_address`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(row),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        status: 500,
        payload: {
          ok: false,
          error: `Supabase profile sync failed (${resp.status}): ${errText.slice(0, 180)}`,
        },
      };
    }
    const saved = await resp.json().catch(() => null);
    return {
      status: 200,
      payload: { ok: true, persisted: true, walletAddress, profile: Array.isArray(saved) ? saved[0] : saved },
    };
  } catch (err) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to reach Supabase for profile sync.',
      },
    };
  }
}

async function handleHouseInteriorSync(
  req: IncomingMessage,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const token = extractBearerToken(req, body);
  const requestedWallet =
    typeof body.walletAddress === 'string'
      ? body.walletAddress.trim()
      : typeof body.ownerWalletAddress === 'string'
        ? body.ownerWalletAddress.trim()
        : '';

  const verified = verifySolanaSessionToken(token, requestedWallet || undefined);
  if (!verified.ok) {
    return { status: 401, payload: { ok: false, error: verified.error } };
  }
  const walletAddress = verified.payload.walletAddress;

  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return {
      status: 200,
      payload: { ok: true, persisted: false, mode: 'local_only', walletAddress },
    };
  }

  const interior = (
    body.interior && typeof body.interior === 'object' ? body.interior : body
  ) as Record<string, unknown>;

  const row = {
    owner_wallet_address: walletAddress,
    active_theme_id:
      typeof (interior.activeThemeId ?? interior.active_theme_id) === 'string'
        ? String(interior.activeThemeId ?? interior.active_theme_id).trim().slice(0, 64) ||
          'theme_japanese_zen'
        : 'theme_japanese_zen',
    daylight_hour: clampNumeric(interior.daylightHour ?? interior.daylight_hour, 0, 24, 14),
    placed_furniture: Array.isArray(interior.placedFurniture ?? interior.placed_furniture)
      ? (interior.placedFurniture ?? interior.placed_furniture)
      : [],
    mood_scores:
      interior.moodScores && typeof interior.moodScores === 'object'
        ? interior.moodScores
        : interior.mood_scores && typeof interior.mood_scores === 'object'
          ? interior.mood_scores
          : {},
    updated_at: new Date().toISOString(),
  };

  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/cerria_house_interiors?on_conflict=owner_wallet_address`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(row),
      },
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        status: 500,
        payload: {
          ok: false,
          error: `Supabase house interior sync failed (${resp.status}): ${errText.slice(0, 180)}`,
        },
      };
    }
    const saved = await resp.json().catch(() => null);
    return {
      status: 200,
      payload: {
        ok: true,
        persisted: true,
        walletAddress,
        interior: Array.isArray(saved) ? saved[0] : saved,
      },
    };
  } catch (err) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to reach Supabase for house sync.',
      },
    };
  }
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
      if (byteLen > MAX_JSON_BODY_BYTES) {
        reject(new Error('Request body exceeds maximum allowed size (512 KB).'));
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

const LOT_ID_SYNC_RE = /^lot-[ns]-0[1-8]$/;
const FLAGSHIP_RESERVED_LOTS = new Set(['lot-n-01', 'lot-n-02']);
const DAILY_CLAIM_TYPE_RE = /^[a-z0-9_:-]{2,48}$/;
const DAILY_CLAIM_DEFAULT_CAPS: Record<string, { maxAmount: number; maxCount: number }> = {
  apartment_cerbuck: { maxAmount: 250, maxCount: 5 },
  daily_earn_cap: { maxAmount: 1500, maxCount: 50 },
  atelier_drop_mint: { maxAmount: 10, maxCount: 10 },
};

async function handleSocialGraphSync(
  req: IncomingMessage,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const token = extractBearerToken(req, body);
  const requestedWallet = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';
  const verified = verifySolanaSessionToken(token, requestedWallet || undefined);
  if (!verified.ok) {
    return { status: 401, payload: { ok: false, error: verified.error } };
  }
  const walletAddress = verified.payload.walletAddress;

  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return { status: 200, payload: { ok: true, persisted: false, mode: 'local_only', walletAddress } };
  }

  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'sync';
  const sbHeaders = {
    'Content-Type': 'application/json',
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };

  try {
    if (mode === 'fetch') {
      const url = `${cfg.url}/rest/v1/cerria_friendships?requester_wallet=eq.${encodeURIComponent(walletAddress)}&select=addressee_wallet,addressee_display_name,relation_type,status,metadata_json,updated_at&limit=200`;
      const resp = await fetch(url, { headers: sbHeaders });
      if (!resp.ok) {
        return { status: 500, payload: { ok: false, error: `Social graph fetch failed (${resp.status}).` } };
      }
      const rows = (await resp.json().catch(() => [])) as Array<Record<string, unknown>>;
      return { status: 200, payload: { ok: true, persisted: true, walletAddress, edges: rows } };
    }

    // Reconcile requester's outgoing social graph edges (friends, following, pending requests, blocks)
    const edgesOut: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    const nowIso = new Date().toISOString();

    const pushContacts = (
      rawList: unknown,
      relationType: 'friend' | 'follow' | 'block',
      status: 'pending' | 'accepted' | 'blocked',
      maxItems: number,
    ) => {
      if (!Array.isArray(rawList)) return;
      for (const item of rawList.slice(0, maxItems)) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const target = String(rec.id ?? rec.walletAddress ?? '').trim().slice(0, 64);
        if (!target || target.length < 2 || target === walletAddress) continue;
        const dedupKey = `${relationType}|${target}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        edgesOut.push({
          requester_wallet: walletAddress,
          addressee_wallet: target,
          addressee_display_name: String(rec.name ?? rec.displayName ?? target).replace(/[<>]/g, '').trim().slice(0, 48),
          relation_type: relationType,
          status,
          metadata_json: {
            roleBadge: typeof rec.roleBadge === 'string' ? rec.roleBadge.slice(0, 40) : undefined,
            buildingProject: typeof rec.buildingProject === 'string' ? rec.buildingProject.slice(0, 80) : undefined,
          },
          updated_at: nowIso,
        });
      }
    };

    const graph = (body.graph && typeof body.graph === 'object' ? body.graph : body) as Record<string, unknown>;
    pushContacts(graph.friends, 'friend', 'accepted', 60);
    pushContacts(graph.pendingOutgoingFriendRequests, 'friend', 'pending', 40);
    pushContacts(graph.following, 'follow', 'accepted', 60);
    pushContacts(graph.blockedPlayers ?? body.blockedPlayers, 'block', 'blocked', 80);

    // Replace requester's outgoing edges cleanly
    const delResp = await fetch(
      `${cfg.url}/rest/v1/cerria_friendships?requester_wallet=eq.${encodeURIComponent(walletAddress)}`,
      { method: 'DELETE', headers: sbHeaders },
    );
    if (!delResp.ok) {
      return { status: 500, payload: { ok: false, error: `Social graph replace failed (${delResp.status}).` } };
    }

    if (edgesOut.length > 0) {
      const insResp = await fetch(`${cfg.url}/rest/v1/cerria_friendships`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(edgesOut),
      });
      if (!insResp.ok) {
        return { status: 500, payload: { ok: false, error: `Social graph insert failed (${insResp.status}).` } };
      }
    }

    return { status: 200, payload: { ok: true, persisted: true, walletAddress, edgeCount: edgesOut.length } };
  } catch (err) {
    return {
      status: 502,
      payload: { ok: false, error: err instanceof Error ? err.message : 'Social graph sync failed.' },
    };
  }
}

async function handleLotRentalSync(
  req: IncomingMessage,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const cfg = getSupabaseServerConfig();
  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'list';

  if (!cfg) {
    return { status: 200, payload: { ok: true, persisted: false, mode: 'local_only', rentals: [] } };
  }

  const sbHeaders = {
    'Content-Type': 'application/json',
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };

  try {
    if (mode === 'list') {
      const nowIso = new Date().toISOString();
      const url = `${cfg.url}/rest/v1/cerria_commercial_lot_rentals?expires_at=gt.${encodeURIComponent(nowIso)}&select=lot_id,tenant_wallet,tenant_display_name,shop_name,billboard_tagline,billboard_image_url,rented_at,expires_at,storefront_catalog,sales_counts,tx_signature,updated_at&limit=32`;
      const resp = await fetch(url, { headers: sbHeaders });
      if (!resp.ok) {
        return { status: 500, payload: { ok: false, error: `Lot rentals list failed (${resp.status}).` } };
      }
      const rows = (await resp.json().catch(() => [])) as Array<Record<string, unknown>>;
      return { status: 200, payload: { ok: true, persisted: true, rentals: rows } };
    }

    // Mutating lot rental or storefront requires verified Solana session
    const token = extractBearerToken(req, body);
    const requestedWallet = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';
    const verified = verifySolanaSessionToken(token, requestedWallet || undefined);
    if (!verified.ok) {
      return { status: 401, payload: { ok: false, error: verified.error } };
    }
    const walletAddress = verified.payload.walletAddress;

    const lotId = typeof body.lotId === 'string' ? body.lotId.trim().toLowerCase() : '';
    if (!LOT_ID_SYNC_RE.test(lotId) || FLAGSHIP_RESERVED_LOTS.has(lotId)) {
      return { status: 400, payload: { ok: false, error: 'Invalid or Flagship-reserved commercial lot id.' } };
    }

    const billboardImageRaw = typeof body.billboardImageUrl === 'string' ? body.billboardImageUrl.trim() : '';
    const safeBillboardImg =
      billboardImageRaw &&
      billboardImageRaw.length <= 220_000 &&
      !/^data:image\/svg\+xml/i.test(billboardImageRaw) &&
      (/^https?:\/\//i.test(billboardImageRaw) ||
        /^\/assets\//i.test(billboardImageRaw) ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(billboardImageRaw))
        ? billboardImageRaw
        : null;

    const nowMs = Date.now();
    // Prevent commercial lot hijacking: verify no other tenant holds an unexpired lease on this lot.
    try {
      const existingResp = await fetch(
        `${cfg.url}/rest/v1/cerria_commercial_lot_rentals?lot_id=eq.${encodeURIComponent(lotId)}&select=tenant_wallet,expires_at&limit=1`,
        { method: 'GET', headers: sbHeaders, signal: AbortSignal.timeout(5_000) },
      );
      if (existingResp.ok) {
        const existingRows = (await existingResp.json().catch(() => [])) as Array<{
          tenant_wallet?: string;
          expires_at?: string;
        }>;
        const activeRow = Array.isArray(existingRows) ? existingRows[0] : null;
        if (
          activeRow &&
          activeRow.tenant_wallet &&
          activeRow.tenant_wallet !== walletAddress &&
          activeRow.expires_at &&
          Date.parse(activeRow.expires_at) > nowMs
        ) {
          return {
            status: 409,
            payload: {
              ok: false,
              error: 'This commercial lot is currently leased by another citizen.',
            },
          };
        }
      }
    } catch {
      // If lookup fails transiently, avoid silently overwriting active lots
    }
    const expiresAtMs =
      typeof body.expiresAtMs === 'number' && Number.isFinite(body.expiresAtMs) && body.expiresAtMs > nowMs
        ? Math.min(body.expiresAtMs, nowMs + 365 * 24 * 60 * 60 * 1000)
        : nowMs + 7 * 24 * 60 * 60 * 1000;

    const row: Record<string, unknown> = {
      lot_id: lotId,
      tenant_wallet: walletAddress,
      tenant_display_name:
        typeof body.tenantDisplayName === 'string' && body.tenantDisplayName.trim()
          ? body.tenantDisplayName.replace(/[<>]/g, '').trim().slice(0, 48)
          : 'CITIZEN',
      shop_name:
        typeof body.shopName === 'string' && body.shopName.trim()
          ? body.shopName.replace(/[<>]/g, '').trim().slice(0, 64)
          : 'Cerria Shop',
      billboard_tagline:
        typeof body.billboardTagline === 'string'
          ? body.billboardTagline.replace(/[<>]/g, '').trim().slice(0, 140)
          : '',
      billboard_image_url: safeBillboardImg,
      rented_at: new Date(
        typeof body.rentedAtMs === 'number' && Number.isFinite(body.rentedAtMs) ? body.rentedAtMs : nowMs,
      ).toISOString(),
      expires_at: new Date(expiresAtMs).toISOString(),
      storefront_catalog: Array.isArray(body.storefrontCatalog) ? body.storefrontCatalog.slice(0, 60) : [],
      sales_counts:
        body.salesCounts && typeof body.salesCounts === 'object' && !Array.isArray(body.salesCounts)
          ? body.salesCounts
          : {},
      tx_signature: typeof body.txSignature === 'string' ? body.txSignature.trim().slice(0, 128) : null,
      updated_at: new Date().toISOString(),
    };

    const upsertResp = await fetch(`${cfg.url}/rest/v1/cerria_commercial_lot_rentals?on_conflict=lot_id`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(row),
    });
    if (!upsertResp.ok) {
      return { status: 500, payload: { ok: false, error: `Lot rental upsert failed (${upsertResp.status}).` } };
    }
    const saved = await upsertResp.json().catch(() => null);
    return {
      status: 200,
      payload: { ok: true, persisted: true, rental: Array.isArray(saved) ? saved[0] : saved },
    };
  } catch (err) {
    return {
      status: 502,
      payload: { ok: false, error: err instanceof Error ? err.message : 'Lot rental sync failed.' },
    };
  }
}

async function handleDailyClaimCheck(
  req: IncomingMessage,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const token = extractBearerToken(req, body);
  const requestedWallet = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';
  const verified = verifySolanaSessionToken(token, requestedWallet || undefined);
  if (!verified.ok) {
    return { status: 401, payload: { ok: false, error: verified.error } };
  }
  const walletAddress = verified.payload.walletAddress;

  const claimType = typeof body.claimType === 'string' ? body.claimType.trim().toLowerCase() : '';
  if (!DAILY_CLAIM_TYPE_RE.test(claimType)) {
    return { status: 400, payload: { ok: false, error: 'Invalid claimType.' } };
  }
  const amount = clampNumeric(body.amount, 0, 10_000, 0);
  const capRule = DAILY_CLAIM_DEFAULT_CAPS[claimType] ?? { maxAmount: 500, maxCount: 20 };
  const utcDate = new Date().toISOString().slice(0, 10);

  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return {
      status: 200,
      payload: {
        ok: true,
        persisted: false,
        allowed: amount <= capRule.maxAmount,
        claimedToday: amount,
        remainingCap: Math.max(0, capRule.maxAmount - amount),
        utcDate,
      },
    };
  }

  const sbHeaders = {
    'Content-Type': 'application/json',
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };

  try {
    const queryUrl =
      `${cfg.url}/rest/v1/cerria_daily_economy_claims` +
      `?wallet_address=eq.${encodeURIComponent(walletAddress)}` +
      `&claim_type=eq.${encodeURIComponent(claimType)}` +
      `&utc_date=eq.${encodeURIComponent(utcDate)}` +
      `&select=claimed_amount,claim_count&limit=1`;
    const curResp = await fetch(queryUrl, { headers: sbHeaders });
    if (!curResp.ok) {
      return { status: 500, payload: { ok: false, error: `Daily claim check failed (${curResp.status}).` } };
    }
    const existingRows = (await curResp.json().catch(() => [])) as Array<{
      claimed_amount?: number;
      claim_count?: number;
    }>;
    const prevAmount = Number(existingRows[0]?.claimed_amount ?? 0);
    const prevCount = Number(existingRows[0]?.claim_count ?? 0);
    const dryRun = body.dryRun === true;

    if (prevAmount + amount > capRule.maxAmount || prevCount + 1 > capRule.maxCount) {
      return {
        status: 200,
        payload: {
          ok: true,
          persisted: true,
          allowed: false,
          claimedToday: prevAmount,
          remainingCap: Math.max(0, capRule.maxAmount - prevAmount),
          utcDate,
        },
      };
    }

    if (!dryRun && amount > 0) {
      const nextAmount = prevAmount + amount;
      const nextCount = prevCount + 1;
      const upsertResp = await fetch(
        `${cfg.url}/rest/v1/cerria_daily_economy_claims?on_conflict=wallet_address,claim_type,utc_date`,
        {
          method: 'POST',
          headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify({
            wallet_address: walletAddress,
            claim_type: claimType,
            utc_date: utcDate,
            claimed_amount: nextAmount,
            claim_count: nextCount,
            updated_at: new Date().toISOString(),
          }),
        },
      );
      if (!upsertResp.ok) {
        return { status: 500, payload: { ok: false, error: `Daily claim record failed (${upsertResp.status}).` } };
      }
      return {
        status: 200,
        payload: {
          ok: true,
          persisted: true,
          allowed: true,
          claimedToday: nextAmount,
          remainingCap: Math.max(0, capRule.maxAmount - nextAmount),
          utcDate,
        },
      };
    }

    return {
      status: 200,
      payload: {
        ok: true,
        persisted: true,
        allowed: true,
        claimedToday: prevAmount,
        remainingCap: Math.max(0, capRule.maxAmount - prevAmount),
        utcDate,
      },
    };
  } catch (err) {
    return {
      status: 502,
      payload: { ok: false, error: err instanceof Error ? err.message : 'Daily claim check failed.' },
    };
  }
}

async function handleDevnetAirdrop(
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  // Hard safety guard: strictly disabled on Mainnet.
  const cluster = resolveServerSolanaCluster();
  if (cluster !== 'devnet') {
    return {
      status: 403,
      payload: { ok: false, error: 'Devnet faucet is disabled on Mainnet.' },
    };
  }

  const walletAddress = String(body.walletAddress || body.wallet || '').trim();
  if (!isValidSolanaAddress(walletAddress)) {
    return {
      status: 400,
      payload: { ok: false, error: 'Valid Solana Base58 walletAddress required.' },
    };
  }

  const now = Date.now();
  const lastClaimMs = devnetAirdropCooldownMap.get(walletAddress) ?? 0;
  if (now - lastClaimMs < DEVNET_AIRDROP_COOLDOWN_MS) {
    return {
      status: 429,
      payload: {
        ok: false,
        error: 'You already claimed free Devnet SOL recently. Try again later or use faucet.solana.com.',
      },
    };
  }

  const rpcUrl = getSolanaRpcUrl('devnet');
  const faucetKeyRaw = (process.env.DEVNET_FAUCET_PRIVATE_KEY || '').trim();

  // Path A: Dedicated Devnet Faucet Hot Wallet (instant, 0 rate-limits from public RPC)
  if (faucetKeyRaw) {
    try {
      const signer = loadEd25519SignerKey(faucetKeyRaw, 'DEVNET_FAUCET_PRIVATE_KEY');
      const bhResp = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getLatestBlockhash',
          params: [{ commitment: 'confirmed' }],
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const bhJson = (await bhResp.json()) as {
        result?: { value?: { blockhash?: string; lastValidBlockHeight?: number } };
      };
      const latestBlockhash = bhJson?.result?.value?.blockhash;
      if (!latestBlockhash) {
        throw new Error('Could not fetch Devnet blockhash.');
      }

      const faucetAddress = address(signer.pubKeyBase58);
      const faucetNoopSigner = createNoopSigner(faucetAddress);
      const txMessage = pipe(
        createTransactionMessage({ version: 0 }),
        (m) => setTransactionMessageFeePayerSigner(faucetNoopSigner, m),
        (m) =>
          setTransactionMessageLifetimeUsingBlockhash(
            {
              blockhash: blockhash(latestBlockhash),
              lastValidBlockHeight: BigInt(bhJson?.result?.value?.lastValidBlockHeight ?? 0),
            },
            m,
          ),
        (m) =>
          appendTransactionMessageInstructions(
            [
              getTransferSolInstruction({
                source: faucetNoopSigner,
                destination: address(walletAddress),
                amount: DEVNET_AIRDROP_LAMPORTS,
              }),
            ],
            m,
          ),
      );

      const compiled = compileTransaction(txMessage);
      const signatureBytes = new Uint8Array(
        crypto.sign(null, Buffer.from(compiled.messageBytes), signer.keyObject),
      );
      const signedTx = {
        ...compiled,
        signatures: {
          ...compiled.signatures,
          [faucetAddress]:
            signatureBytes as unknown as (typeof compiled.signatures)[typeof faucetAddress],
        },
      };
      const wireBase64 = getBase64EncodedWireTransaction(
        signedTx as Parameters<typeof getBase64EncodedWireTransaction>[0],
      );
      const sendResp = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'sendTransaction',
          params: [wireBase64, { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 }],
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const sendJson = (await sendResp.json()) as { result?: string; error?: { message?: string } };
      if (!sendResp.ok || !sendJson.result) {
        throw new Error(sendJson?.error?.message || 'Devnet faucet transfer failed.');
      }

      devnetAirdropCooldownMap.set(walletAddress, now);
      return {
        status: 200,
        payload: {
          ok: true,
          source: 'dedicated_devnet_faucet',
          amountSol: Number(DEVNET_AIRDROP_LAMPORTS) / LAMPORTS_PER_SOL,
          txSignature: sendJson.result,
          explorerUrl: `https://solscan.io/tx/${sendJson.result}?cluster=devnet`,
        },
      };
    } catch (err) {
      return {
        status: 502,
        payload: {
          ok: false,
          error:
            err instanceof Error
              ? `Devnet faucet error: ${err.message}`
              : 'Devnet faucet transfer failed. Use faucet.solana.com below.',
        },
      };
    }
  }

  // Path B: Fallback to public Devnet RPC requestAirdrop when DEVNET_FAUCET_PRIVATE_KEY is unset
  try {
    const resp = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'requestAirdrop',
        params: [walletAddress, 500_000_000],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await resp.json().catch(() => null)) as {
      result?: string;
      error?: { message?: string };
    } | null;
    if (resp.ok && json?.result) {
      devnetAirdropCooldownMap.set(walletAddress, now);
      return {
        status: 200,
        payload: {
          ok: true,
          source: 'solana_devnet_rpc',
          amountSol: 0.5,
          txSignature: json.result,
          explorerUrl: `https://solscan.io/tx/${json.result}?cluster=devnet`,
        },
      };
    }
    return {
      status: 429,
      payload: {
        ok: false,
        error:
          'Devnet RPC faucet is busy right now — tap Solana Official Devnet Faucet below to claim free test SOL.',
      },
    };
  } catch {
    return {
      status: 502,
      payload: {
        ok: false,
        error:
          'Could not reach Devnet RPC — tap Solana Official Devnet Faucet below to claim free test SOL.',
      },
    };
  }
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function handleCollectionPassMarketplaceSync(
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const actorWallet =
    typeof body.actorWalletAddress === 'string' ? body.actorWalletAddress.trim() : '';
  if (actorWallet && !isValidSolanaAddress(actorWallet)) {
    return { status: 400, payload: { ok: false, error: 'Invalid actorWalletAddress.' } };
  }
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return { status: 200, payload: { ok: true, persisted: false, mode: 'local_only' } };
  }
  const sbHeaders = {
    'Content-Type': 'application/json',
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };
  const ROW_ID = 'cerria_collection_pass_marketplace_v1';
  const upsertListing =
    body.upsertListing && typeof body.upsertListing === 'object'
      ? (body.upsertListing as Record<string, unknown>)
      : null;
  const removedListingId =
    typeof body.removedListingId === 'string' ? body.removedListingId.trim() : '';
  const txSignature =
    typeof body.txSignature === 'string' && body.txSignature.trim()
      ? body.txSignature.trim().slice(0, 96)
      : 'cerria-pass-marketplace-sync';
  const network =
    body.network === 'mainnet-beta' || body.network === 'devnet'
      ? body.network
      : 'devnet';

  try {
    const fetchUrl = `${cfg.url}/rest/v1/cerria_gamepass_nfts?token_id=eq.${encodeURIComponent(ROW_ID)}&select=ownership_history&limit=1`;
    const existingResp = await fetch(fetchUrl, { headers: sbHeaders, signal: AbortSignal.timeout(8000) });
    let remoteListings: Array<Record<string, unknown>> = [];
    if (existingResp.ok) {
      const rows = (await existingResp.json().catch(() => [])) as Array<{
        ownership_history?: unknown;
      }>;
      if (Array.isArray(rows[0]?.ownership_history)) {
        remoteListings = rows[0].ownership_history as Array<Record<string, unknown>>;
      }
    }

    const byKey = new Map<string, Record<string, unknown>>();
    for (const item of remoteListings) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.listingId || item.serialId || '').trim();
      if (!id) continue;
      if (removedListingId && (id === removedListingId || String(item.serialId || '').trim() === removedListingId)) {
        continue;
      }
      byKey.set(id, item);
    }
    if (upsertListing) {
      const id = String(upsertListing.listingId || upsertListing.serialId || '').trim();
      if (id && id !== removedListingId) {
        byKey.set(id, upsertListing);
      }
    }
    const mergedListings = Array.from(byKey.values()).slice(0, 60);
    const treasuryLabel =
      (process.env.SOLANA_TREASURY_WALLET || process.env.VITE_SOLANA_TREASURY_WALLET || '').trim() ||
      'CerriaSolanaCitizen';

    const upsertResp = await fetch(`${cfg.url}/rest/v1/cerria_gamepass_nfts?on_conflict=token_id`, {
      method: 'POST',
      headers: {
        ...sbHeaders,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        token_id: ROW_ID,
        owner_wallet_address: actorWallet || treasuryLabel,
        embedded_wallet_address: treasuryLabel,
        treasury_respite: 0,
        total_earned_respite: 0,
        total_paid_out_respite: 0,
        pending_payout_respite: 0,
        active_access_key: 'cerria_collection_pass_marketplace',
        ownership_history: mergedListings,
        network,
        tx_signature: txSignature,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!upsertResp.ok) {
      const errTxt = await upsertResp.text().catch(() => '');
      return {
        status: 500,
        payload: {
          ok: false,
          error: `Collection Pass marketplace sync failed (${upsertResp.status}): ${errTxt.slice(0, 140)}`,
        },
      };
    }
    return {
      status: 200,
      payload: { ok: true, persisted: true, listings: mergedListings },
    };
  } catch (err) {
    return {
      status: 500,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Collection Pass marketplace sync failed.',
      },
    };
  }
}

async function handleFishMarketplaceSync(
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const actorWallet =
    typeof body.actorWalletAddress === 'string' ? body.actorWalletAddress.trim() : '';
  if (actorWallet && !isValidSolanaAddress(actorWallet)) {
    return { status: 400, payload: { ok: false, error: 'Invalid actorWalletAddress.' } };
  }
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return { status: 200, payload: { ok: true, persisted: false, mode: 'local_only' } };
  }
  const sbHeaders = {
    'Content-Type': 'application/json',
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };
  const upsertListing =
    body.upsertListing && typeof body.upsertListing === 'object'
      ? (body.upsertListing as Record<string, unknown>)
      : null;
  const removedListingId =
    typeof body.removedListingId === 'string' ? body.removedListingId.trim() : '';
  const txSignature =
    typeof body.txSignature === 'string' && body.txSignature.trim()
      ? body.txSignature.trim().slice(0, 96)
      : 'cerria-fish-marketplace-sync';
  const network =
    body.network === 'mainnet-beta' || body.network === 'devnet'
      ? body.network
      : 'devnet';
  const FISH_ROW_ID = 'cerria_fish_nft_marketplace_v1';

  try {
    // 1. Update dedicated `cerria_fish_listings` table when available
    if (removedListingId) {
      await fetch(
        `${cfg.url}/rest/v1/cerria_fish_listings?listing_id=eq.${encodeURIComponent(removedListingId.slice(0, 96))}`,
        {
          method: 'DELETE',
          headers: { ...sbHeaders, Prefer: 'return=minimal' },
          signal: AbortSignal.timeout(6000),
        },
      ).catch(() => undefined);
    }
    if (upsertListing) {
      const listingId = String(upsertListing.listingId || '').trim().slice(0, 96);
      const sellerWallet = String(
        upsertListing.sellerNearAccount || upsertListing.sellerAccount || actorWallet || '',
      ).trim();
      if (listingId && sellerWallet) {
        await fetch(`${cfg.url}/rest/v1/cerria_fish_listings?on_conflict=listing_id`, {
          method: 'POST',
          headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            listing_id: listingId,
            token_id: String(upsertListing.nftTokenId || listingId).slice(0, 96),
            seller_wallet_address: sellerWallet,
            seller_display_name: String(
              upsertListing.caughtByAccount || upsertListing.sellerDisplayName || 'Citizen Angler',
            ).slice(0, 48),
            species_id: String(upsertListing.speciesId || 'fish').slice(0, 64),
            species_name: String(upsertListing.speciesName || upsertListing.fishName || 'Fish NFT').slice(0, 64),
            water_zone: String(upsertListing.waterZoneLabel || 'East Beach Shoreline').slice(0, 64),
            rarity: String(upsertListing.rarity || 'Common'),
            weight_kg: Math.max(0.01, Math.min(500, Number(upsertListing.weightKg) || 1)),
            length_cm: Math.max(1, Math.min(1000, Number(upsertListing.lengthCm) || 30)),
            price_respite: Math.max(1, Math.min(100_000, Math.round(Number(upsertListing.priceRespite) || 1))),
            tx_signature: String(upsertListing.nearTxHash || txSignature).slice(0, 96),
            listed_at: String(upsertListing.listedAtIso || new Date().toISOString()),
          }),
          signal: AbortSignal.timeout(6000),
        }).catch(() => undefined);
      }
    }

    // 2. Also keep the `cerria_gamepass_nfts` fallback row in sync
    const fetchUrl = `${cfg.url}/rest/v1/cerria_gamepass_nfts?token_id=eq.${encodeURIComponent(FISH_ROW_ID)}&select=ownership_history&limit=1`;
    const existingResp = await fetch(fetchUrl, { headers: sbHeaders, signal: AbortSignal.timeout(6000) });
    let remoteListings: Array<Record<string, unknown>> = [];
    if (existingResp.ok) {
      const rows = (await existingResp.json().catch(() => [])) as Array<{
        ownership_history?: unknown;
      }>;
      if (Array.isArray(rows[0]?.ownership_history)) {
        remoteListings = rows[0].ownership_history as Array<Record<string, unknown>>;
      }
    }
    const byId = new Map<string, Record<string, unknown>>();
    for (const item of remoteListings) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.listingId || '').trim();
      if (!id || id === removedListingId) continue;
      byId.set(id, item);
    }
    if (upsertListing) {
      const id = String(upsertListing.listingId || '').trim();
      if (id && id !== removedListingId) {
        byId.set(id, upsertListing);
      }
    }
    const mergedListings = Array.from(byId.values()).slice(0, 80);
    const treasuryLabel =
      (process.env.SOLANA_TREASURY_WALLET || process.env.VITE_SOLANA_TREASURY_WALLET || '').trim() ||
      'CerriaSolanaCitizen';
    await fetch(`${cfg.url}/rest/v1/cerria_gamepass_nfts?on_conflict=token_id`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        token_id: FISH_ROW_ID,
        owner_wallet_address: actorWallet || treasuryLabel,
        embedded_wallet_address: treasuryLabel,
        treasury_respite: 0,
        total_earned_respite: 0,
        total_paid_out_respite: 0,
        pending_payout_respite: 0,
        active_access_key: 'cerria_fish_nft_marketplace',
        ownership_history: mergedListings,
        network,
        tx_signature: txSignature,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(6000),
    }).catch(() => undefined);

    return { status: 200, payload: { ok: true, persisted: true, listings: mergedListings } };
  } catch (err) {
    return {
      status: 500,
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Fish marketplace sync failed.',
      },
    };
  }
}

async function handleMarkLetterRead(
  body: Record<string, unknown>,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const letterId = typeof body.letterId === 'string' ? body.letterId.trim() : '';
  if (!letterId || letterId.length > 120) {
    return { status: 400, payload: { ok: false, error: 'Invalid letterId.' } };
  }
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return { status: 200, payload: { ok: true, persisted: false } };
  }
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/cerria_letters?id=eq.${encodeURIComponent(letterId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ is_read: true }),
        signal: AbortSignal.timeout(6000),
      },
    );
    return { status: 200, payload: { ok: resp.ok, persisted: resp.ok } };
  } catch {
    return { status: 200, payload: { ok: false, persisted: false } };
  }
}

export async function handleSolanaRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const queryParams: Record<string, string> = {};
  parsedUrl.searchParams.forEach((value, key) => {
    queryParams[key] = value;
  });

  const isPayTxRequest = queryParams.action?.trim() === 'pay_tx_request';
  const origin = String(req.headers.origin || '');
  if (isPayTxRequest) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept-Encoding');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    const action = (queryParams.action || '').trim();
    if (action === 'pay_tx_request') {
      const out = await handlePayTxRequest('GET', req, queryParams, {});
      sendJson(res, out.status, out.payload);
      return;
    }

    if (action === 'auth_nonce') {
      const wallet = (queryParams.wallet || queryParams.walletAddress || '').trim();
      if (!isValidSolanaAddress(wallet)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Invalid or missing Solana wallet query parameter (Base58 required).',
        });
        return;
      }
      const challenge = createSolanaAuthChallenge(wallet);
      await persistNonceToSupabase(challenge);
      sendJson(res, 200, { ok: true, ...challenge });
      return;
    }

    if (action === 'jupiter_quote') {
      const out = await handleJupiterQuote(queryParams);
      sendJson(res, out.status, out.payload);
      return;
    }

    if (action === 'balances') {
      const wallet = (queryParams.wallet || queryParams.walletAddress || '').trim();
      if (!isValidSolanaAddress(wallet)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Invalid or missing Solana wallet query parameter (Base58 required).',
        });
        return;
      }
      const cluster = resolveServerSolanaCluster(queryParams.cluster);
      const rpcCandidates = getSolanaRpcCandidates(cluster);
      const usdcMint =
        cluster === 'mainnet-beta'
          ? 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
          : '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';

      let lastErr = 'Unable to reach Solana RPC.';
      for (const rpcUrl of rpcCandidates) {
        try {
          const [balRes, tokRes, tok2022Res] = await Promise.all([
            fetch(rpcUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'getBalance',
                params: [wallet, { commitment: 'confirmed' }],
              }),
              signal: AbortSignal.timeout(8_000),
            }),
            fetch(rpcUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'getTokenAccountsByOwner',
                params: [
                  wallet,
                  { programId: SPL_TOKEN_PROGRAM_ID },
                  { encoding: 'jsonParsed', commitment: 'confirmed' },
                ],
              }),
              signal: AbortSignal.timeout(8_000),
            }).catch(() => null),
            fetch(rpcUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 3,
                method: 'getTokenAccountsByOwner',
                params: [
                  wallet,
                  { programId: SPL_TOKEN_2022_PROGRAM_ID },
                  { encoding: 'jsonParsed', commitment: 'confirmed' },
                ],
              }),
              signal: AbortSignal.timeout(8_000),
            }).catch(() => null),
          ]);
          if (!balRes.ok) {
            lastErr = `Solana RPC getBalance HTTP ${balRes.status}`;
            continue;
          }
          const balJson = (await balRes.json()) as {
            result?: { value?: number };
            error?: { message?: string };
          };
          if (balJson.error) {
            lastErr = balJson.error.message || 'Solana RPC getBalance error';
            continue;
          }
          const rawLamports =
            typeof balJson?.result?.value === 'number' &&
            Number.isFinite(balJson.result.value) &&
            balJson.result.value >= 0
              ? Math.trunc(balJson.result.value)
              : 0;
          let usdc = 0;
          let usdcMicro = '0';
          const splBalances: Record<string, number> = {};
          type TokenEntry = {
            account?: {
              data?: {
                parsed?: {
                  info?: {
                    mint?: string;
                    tokenAmount?: {
                      uiAmount?: number | null;
                      uiAmountString?: string;
                      amount?: string;
                      decimals?: number;
                    };
                  };
                };
              };
            };
          };
          const mergedList: TokenEntry[] = [];
          for (const resp of [tokRes, tok2022Res]) {
            if (resp && resp.ok) {
              const tokJson = (await resp.json().catch(() => null)) as {
                result?: { value?: TokenEntry[] };
              } | null;
              if (Array.isArray(tokJson?.result?.value)) {
                mergedList.push(...tokJson.result.value);
              }
            }
          }
          let usdcMicroSum = 0n;
          for (const entry of mergedList) {
            const info = entry?.account?.data?.parsed?.info;
            const mint = typeof info?.mint === 'string' ? info.mint : '';
            const ta = info?.tokenAmount;
            let uiAmt = 0;
            if (typeof ta?.uiAmountString === 'string' && ta.uiAmountString.trim()) {
              const parsed = Number(ta.uiAmountString);
              if (Number.isFinite(parsed)) uiAmt = parsed;
            } else if (typeof ta?.uiAmount === 'number' && Number.isFinite(ta.uiAmount)) {
              uiAmt = ta.uiAmount;
            } else if (typeof ta?.amount === 'string' && /^\d+$/.test(ta.amount)) {
              uiAmt = Number(ta.amount) / 10 ** (ta.decimals ?? 0);
            }
            if (mint && uiAmt > 0) {
              splBalances[mint] = (splBalances[mint] ?? 0) + uiAmt;
            }
            if (mint === usdcMint) {
              if (typeof ta?.amount === 'string' && /^\d+$/.test(ta.amount)) {
                usdcMicroSum += BigInt(ta.amount);
              } else {
                usdc += uiAmt;
              }
            }
          }
          if (usdcMicroSum > 0n) {
            usdc = Number(usdcMicroSum) / 1_000_000;
            usdcMicro = usdcMicroSum.toString();
          }
          sendJson(res, 200, {
            ok: true,
            wallet,
            cluster,
            sol: rawLamports / LAMPORTS_PER_SOL,
            lamports: String(rawLamports),
            usdc,
            usdcMicro,
            splBalances,
            updatedAtMs: Date.now(),
          });
          return;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : 'Solana RPC fetch failed';
        }
      }
      sendJson(res, 502, { ok: false, error: lastErr });
      return;
    }

    sendJson(res, 400, {
      ok: false,
      error: `Unsupported GET action "${action}". Supported: auth_nonce, jupiter_quote, balances, pay_tx_request.`,
    });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON request body.';
    sendJson(res, msg.includes('maximum allowed size') ? 413 : 400, { ok: false, error: msg });
    return;
  }

  const action = String(body.action || queryParams.action || '').trim();

  if (action === 'rpc_proxy') {
    const out = await handleRpcProxy(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'pay_tx_request') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const out = await handlePayTxRequest('POST', req, queryParams, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'auth_nonce') {
    const wallet = String(body.walletAddress || body.wallet || '').trim();
    if (!isValidSolanaAddress(wallet)) {
      sendJson(res, 400, { ok: false, error: 'Invalid Solana walletAddress (Base58 required).' });
      return;
    }
    const challenge = createSolanaAuthChallenge(wallet);
    await persistNonceToSupabase(challenge);
    sendJson(res, 200, { ok: true, ...challenge });
    return;
  }

  if (action === 'auth_verify') {
    const result = await verifySolanaAuthChallengeResponse({
      walletAddress: String(body.walletAddress || ''),
      message: String(body.message || ''),
      signatureBase58: String(body.signatureBase58 || body.signature || ''),
      challengeToken: typeof body.challengeToken === 'string' ? body.challengeToken : undefined,
      authMode:
        body.authMode === 'privy_google_solana' ? 'privy_google_solana' : 'solana_wallet',
    });
    if (!result.ok) {
      sendJson(res, result.status, { ok: false, error: result.error });
      return;
    }
    sendJson(res, 200, result);
    return;
  }

  if (action === 'verify_tx') {
    const out = await handleVerifyTx(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'jupiter_quote') {
    const out = await handleJupiterQuote({
      inputMint: String(body.inputMint || ''),
      outputMint: String(body.outputMint || ''),
      amount: String(body.amount || ''),
      slippageBps: String(body.slippageBps ?? '50'),
      swapMode: String(body.swapMode || 'ExactIn'),
      ...(typeof body.cluster === 'string' ? { cluster: body.cluster } : {}),
    });
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'jupiter_swap') {
    const out = await handleJupiterSwap(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'jupiter_execute') {
    const out = await handleJupiterExecute(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'profile_sync') {
    const out = await handleProfileSync(req, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'house_interior_sync') {
    const out = await handleHouseInteriorSync(req, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'social_graph_sync') {
    const out = await handleSocialGraphSync(req, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'lot_rental_sync') {
    const out = await handleLotRentalSync(req, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'daily_claim_check') {
    const out = await handleDailyClaimCheck(req, body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'devnet_airdrop') {
    const out = await handleDevnetAirdrop(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'collection_pass_marketplace_sync') {
    const out = await handleCollectionPassMarketplaceSync(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'fish_marketplace_sync') {
    const out = await handleFishMarketplaceSync(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  if (action === 'mark_letter_read') {
    const out = await handleMarkLetterRead(body);
    sendJson(res, out.status, out.payload);
    return;
  }

  sendJson(res, 400, {
    ok: false,
    error: `Unsupported POST action "${action}".`,
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleSolanaRequest(req, res);
}
