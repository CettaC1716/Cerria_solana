import crypto from 'node:crypto';

/**
 * Shared Ed25519 attester & Solana session verification plumbing for Cerria's
 * serverless signing endpoints (`/api/fish-attest`, `/api/shop-rent-quote`,
 * `/api/city-feed`, `/api/wardrobe-purchase`).
 *
 * Every attester signs a canonical `|`-joined message with the server's
 * Solana-compatible Ed25519 key (32-byte or 64-byte Base58 secret held ONLY
 * in server environment variables).
 * Files prefixed with `_` are not routed by Vercel.
 */

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Case-sensitive Solana Base58 public key / wallet address regex (32-byte Ed25519 key).
 * NEVER call `.toLowerCase()` on Solana Base58 addresses.
 */
export const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Case-sensitive Solana Base58 transaction signature regex (64-byte Ed25519 signature).
 */
export const SOLANA_TX_SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;

export function base58Decode(input: string): Uint8Array {
  let num = 0n;
  for (const ch of input) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base58 character');
    num = num * 58n + BigInt(idx);
  }
  const bytes: number[] = [];
  while (num > 0n) {
    bytes.push(Number(num & 0xffn));
    num >>= 8n;
  }
  bytes.reverse();
  let leadingZeros = 0;
  for (const ch of input) {
    if (ch === '1') leadingZeros += 1;
    else break;
  }
  return new Uint8Array([...new Array(leadingZeros).fill(0), ...bytes]);
}

export function base58Encode(bytes: Uint8Array): string {
  let num = 0n;
  for (const b of bytes) {
    num = (num << 8n) + BigInt(b);
  }
  let out = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    out = BASE58_ALPHABET[rem] + out;
    num /= 58n;
  }
  for (const b of bytes) {
    if (b === 0) out = '1' + out;
    else break;
  }
  return out || '1';
}

/**
 * Validates a case-sensitive Base58 Solana public key (exact 32 decoded bytes).
 */
export function isValidSolanaAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!SOLANA_PUBKEY_RE.test(trimmed)) return false;
  try {
    return base58Decode(trimmed).length === 32;
  } catch {
    return false;
  }
}

/**
 * Validates a case-sensitive Base58 Solana transaction signature (exact 64 decoded bytes).
 */
export function isValidSolanaSignature(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!SOLANA_TX_SIGNATURE_RE.test(trimmed)) return false;
  try {
    return base58Decode(trimmed).length === 64;
  } catch {
    return false;
  }
}

/**
 * Verifies a Solana Ed25519 signature using Node 22 built-in `node:crypto`.
 * Strictly case-preserving on `pubkeyBase58`.
 */
export function verifySolanaEd25519Signature(
  pubkeyBase58: string,
  message: string | Uint8Array,
  signature: string | Uint8Array,
): boolean {
  if (!isValidSolanaAddress(pubkeyBase58)) return false;
  let sigBuf: Buffer | null = null;
  if (signature instanceof Uint8Array) {
    sigBuf = signature.length === 64 ? Buffer.from(signature) : null;
  } else if (typeof signature === 'string') {
    const clean = signature.trim();
    if (/^[0-9a-fA-F]{128}$/.test(clean)) {
      sigBuf = Buffer.from(clean, 'hex');
    } else {
      try {
        const decoded = base58Decode(clean);
        if (decoded.length === 64) sigBuf = Buffer.from(decoded);
      } catch {
        const b64 = Buffer.from(clean, 'base64');
        if (b64.length === 64) sigBuf = b64;
      }
    }
  }
  if (!sigBuf || sigBuf.length !== 64) return false;

  try {
    const pubKeyRaw = base58Decode(pubkeyBase58.trim());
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

export interface Ed25519SignerKey {
  keyObject: crypto.KeyObject;
  pubKeyBytes: Uint8Array;
  pubKeyBase58: string;
  pubKeyFormatted: string;
}

/**
 * Loads an Ed25519 signing key from a Solana-compatible Base58 secret
 * (32-byte seed or 64-byte Solana keypair; also accepts JSON byte array `[...]`
 * or optional `ed25519:` prefix).
 */
export function loadEd25519SignerKey(rawSecret: string, keyDescription: string): Ed25519SignerKey {
  const trimmed = rawSecret.trim();
  let decoded: Uint8Array;
  if (trimmed.startsWith('[')) {
    const arr = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(arr)) {
      throw new Error(`${keyDescription} JSON keypair must be an array of bytes`);
    }
    decoded = new Uint8Array(arr.map((n) => Number(n) & 0xff));
  } else {
    const clean = trimmed.replace(/^ed25519:/i, '');
    decoded = base58Decode(clean);
  }
  if (decoded.length !== 64 && decoded.length !== 32) {
    throw new Error(`${keyDescription} must be a 32-byte or 64-byte Solana Ed25519 key`);
  }
  const seed32 = decoded.slice(0, 32);
  const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const keyObject = crypto.createPrivateKey({
    key: Buffer.concat([pkcs8Prefix, Buffer.from(seed32)]),
    format: 'der',
    type: 'pkcs8',
  });
  const spki = crypto.createPublicKey(keyObject).export({ format: 'der', type: 'spki' });
  const pubKeyBytes = new Uint8Array(spki.subarray(spki.length - 32));
  const pubKeyBase58 = base58Encode(pubKeyBytes);
  return {
    keyObject,
    pubKeyBytes,
    pubKeyBase58,
    pubKeyFormatted: pubKeyBase58,
  };
}

/** Signs a canonical message and returns the signature as hex. */
export function signCanonicalMessage(key: Ed25519SignerKey, message: string): string {
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), key.keyObject);
  return Buffer.from(signature).toString('hex');
}

/**
 * Verifies an HMAC-SHA256 Solana session token issued by `/api/solana` (`auth_verify`).
 * Strictly preserves Base58 casing on `walletAddress`.
 */
export function verifySolanaSessionBearer(
  authHeader: string | undefined,
  expectedWallet?: string,
): { walletAddress: string; authMode: string } | null {
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const secret = (process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!token || !secret) return null;
  const parts = token.split('.');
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
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      typ?: string;
      walletAddress?: string;
      authMode?: string;
      exp?: number;
    };
    if (payload.typ !== 'cerria_solana_session') return null;
    if (!isValidSolanaAddress(payload.walletAddress)) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) return null;
    if (expectedWallet !== undefined && payload.walletAddress !== expectedWallet.trim()) {
      return null;
    }
    return {
      walletAddress: payload.walletAddress,
      authMode: payload.authMode || 'solana_wallet',
    };
  } catch {
    return null;
  }
}

export const ATTEST_ALLOWED_ORIGINS = [
  'https://cerria-social-games.vercel.app',
  'https://cettac1716.github.io',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
];

export interface AttestHandlerResult {
  status: number;
  payload: Record<string, unknown>;
}

/**
 * The HTTP shell shared by the attester endpoints: CORS for the allowed
 * origins, OPTIONS preflight, method dispatch, JSON body parsing and the
 * `{ status, payload }` response. `handlePost` also receives the client
 * IP (first `x-forwarded-for` hop) for rate limiting.
 */
export async function serveAttestation(
  req: any,
  res: any,
  options: {
    origins: readonly string[];
    allowMethods: string;
    handlePost: (body: Record<string, unknown>, clientIp: string) => Promise<AttestHandlerResult>;
    handleGet?: () => Promise<AttestHandlerResult>;
  },
): Promise<void> {
  const requestOrigin = String(req.headers?.origin || '');
  if (options.origins.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', options.allowMethods);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  try {
    if (req.method === 'GET' && options.handleGet) {
      const result = await options.handleGet();
      res.status(result.status).json(result.payload);
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed' });
      return;
    }
    let body: Record<string, unknown>;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON body' });
      return;
    }
    const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const clientIp = forwarded || String(req.socket?.remoteAddress || '');
    const result = await options.handlePost(body, clientIp);
    res.status(result.status).json(result.payload);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
