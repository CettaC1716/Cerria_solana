import crypto from 'node:crypto';

/**
 * Shared Ed25519 attester plumbing for the game's serverless signing
 * endpoints (`/api/fish-attest`, `/api/shop-rent-quote`).
 *
 * Every attester signs a canonical `|` -joined message with the game
 * server's Ed25519 key (NEAR format, `ed25519:<base58>`, held only in an
 * environment variable) and the market contract verifies the signature
 * on-chain against the configured attester public key. This module holds
 * the parts that are identical across endpoints — base58, key loading,
 * the account-id shape, the CORS origin list and the HTTP shell — so each
 * endpoint file keeps only its own domain validation and message format.
 * Files prefixed with `_` are not routed by Vercel.
 */

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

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

export interface Ed25519SignerKey {
  keyObject: crypto.KeyObject;
  pubKeyBytes: Uint8Array;
  pubKeyFormatted: string;
}

/**
 * Loads an Ed25519 signing key from a NEAR-format secret
 * (`ed25519:<base58>` of a 32-byte seed or a 64-byte keypair).
 * `keyDescription` names the key in the thrown error, e.g.
 * 'FISH_ATTESTER_PRIVATE_KEY'.
 */
export function loadEd25519SignerKey(rawSecret: string, keyDescription: string): Ed25519SignerKey {
  const clean = rawSecret.trim().replace(/^ed25519:/i, '');
  const decoded = base58Decode(clean);
  if (decoded.length !== 64 && decoded.length !== 32) {
    throw new Error(`${keyDescription} must be a 32-byte or 64-byte base58 Ed25519 key`);
  }
  const seed32 = decoded.slice(0, 32);
  // PKCS#8 Ed25519 ASN.1 prefix for a 32-byte private seed (same import
  // path as the near-relayer function).
  const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const keyObject = crypto.createPrivateKey({
    key: Buffer.concat([pkcs8Prefix, Buffer.from(seed32)]),
    format: 'der',
    type: 'pkcs8',
  });
  const spki = crypto.createPublicKey(keyObject).export({ format: 'der', type: 'spki' });
  const pubKeyBytes = new Uint8Array(spki.subarray(spki.length - 32));
  return {
    keyObject,
    pubKeyBytes,
    pubKeyFormatted: `ed25519:${base58Encode(pubKeyBytes)}`,
  };
}

/** Signs a canonical message and returns the signature as hex. */
export function signCanonicalMessage(key: Ed25519SignerKey, message: string): string {
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), key.keyObject);
  return Buffer.from(signature).toString('hex');
}

export const ACCOUNT_ID_RE = /^[a-z0-9._-]+(\.testnet|\.near)$/;

export const ATTEST_ALLOWED_ORIGINS = [
  'https://cerria-social-games.vercel.app',
  'https://cettac1716.github.io',
  'https://buddies-rouge.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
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
