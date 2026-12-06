/**
 * Local device PIN lock for the in-phone Wallet privacy screen.
 *
 * Security model:
 * - This is a screen-privacy lock stored only on this device.
 * - The PIN is never transmitted over any network and never stored in plaintext.
 * - Stored as a salted PBKDF2-SHA256 hash in localStorage.
 * - The record is bound to one wallet identity (walletId). A PIN set for one
 *   wallet never locks another wallet on the same device: a new or different
 *   wallet always starts with no PIN configured. Records written before this
 *   binding existed carry no walletId and are ignored for every wallet.
 */

export const WALLET_PIN_STORAGE_KEY = 'bb_wallet_pin_hash_v1';
export const WALLET_PIN_SESSION_STORAGE_KEY = 'bb_wallet_pin_session_v1';
export const WALLET_PIN_MIN_LENGTH = 4;
export const WALLET_PIN_MAX_LENGTH = 6;
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTE_LENGTH = 16;

export type WalletPinSessionDurationId = '15m' | '1h' | '1d' | '7d';

export const DEFAULT_WALLET_PIN_SESSION_DURATION: WalletPinSessionDurationId = '1d';

export const WALLET_PIN_SESSION_DURATION_OPTIONS: ReadonlyArray<{
  id: WalletPinSessionDurationId;
  label: string;
  durationMs: number;
}> = [
  { id: '15m', label: '15 mins', durationMs: 15 * 60 * 1000 },
  { id: '1h', label: '1 hour', durationMs: 60 * 60 * 1000 },
  { id: '1d', label: '1 day', durationMs: 24 * 60 * 60 * 1000 },
  { id: '7d', label: '7 days', durationMs: 7 * 24 * 60 * 60 * 1000 },
];

export interface StoredWalletPinRecord {
  version: 1;
  algorithm: 'pbkdf2-sha256';
  iterations: number;
  saltHex: string;
  hashHex: string;
  walletId: string;
}

export interface StoredWalletPinSession {
  version: 1;
  walletId: string;
  unlockedAtMs: number;
  expiresAtMs: number;
  durationId: WalletPinSessionDurationId;
}

function normalizeWalletPinOwnerId(walletId: string | null | undefined): string | null {
  if (typeof walletId !== 'string') return null;
  const trimmed = walletId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface PinStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): PinStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isValidWalletPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getWebCrypto(): Crypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

async function derivePinHashHex(
  pin: string,
  saltBytes: Uint8Array,
  iterations: number,
): Promise<string> {
  const webCrypto = getWebCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await webCrypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derivedBits = await webCrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength,
      ) as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export function readStoredWalletPinRecord(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): StoredWalletPinRecord | null {
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId || !storage) return null;
  try {
    const raw = storage.getItem(WALLET_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWalletPinRecord>;
    if (
      parsed &&
      parsed.version === 1 &&
      parsed.algorithm === 'pbkdf2-sha256' &&
      typeof parsed.iterations === 'number' &&
      parsed.iterations >= 10_000 &&
      typeof parsed.saltHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      typeof parsed.hashHex === 'string' &&
      parsed.hashHex.length === 64 &&
      parsed.walletId === ownerId
    ) {
      return parsed as StoredWalletPinRecord;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasWalletPinConfigured(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): boolean {
  return readStoredWalletPinRecord(walletId, storage) !== null;
}

export async function createWalletPinRecord(
  pin: string,
  walletId: string,
): Promise<StoredWalletPinRecord> {
  if (!isValidWalletPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId) {
    throw new Error('A wallet is required to set a PIN.');
  }
  const webCrypto = getWebCrypto();
  const saltBytes = new Uint8Array(SALT_BYTE_LENGTH);
  webCrypto.getRandomValues(saltBytes);
  const hashHex = await derivePinHashHex(pin, saltBytes, PBKDF2_ITERATIONS);
  return {
    version: 1,
    algorithm: 'pbkdf2-sha256',
    iterations: PBKDF2_ITERATIONS,
    saltHex: bytesToHex(saltBytes),
    hashHex,
    walletId: ownerId,
  };
}

export async function saveWalletPin(
  pin: string,
  walletId: string,
  storage: PinStorageLike | null = getDefaultStorage(),
): Promise<StoredWalletPinRecord> {
  const record = await createWalletPinRecord(pin, walletId);
  if (storage) {
    try {
      storage.setItem(WALLET_PIN_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // ignore storage quota errors
    }
  }
  return record;
}

export async function verifyWalletPin(
  pin: string,
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): Promise<boolean> {
  if (!isValidWalletPinFormat(pin)) return false;
  const record = readStoredWalletPinRecord(walletId, storage);
  if (!record) return false;
  try {
    const saltBytes = hexToBytes(record.saltHex);
    const derivedHex = await derivePinHashHex(pin, saltBytes, record.iterations);
    return timingSafeEqualHex(derivedHex, record.hashHex);
  } catch {
    return false;
  }
}

export function saveWalletPinUnlockSession(
  walletId: string | null | undefined,
  durationId: WalletPinSessionDurationId = DEFAULT_WALLET_PIN_SESSION_DURATION,
  nowMs: number = Date.now(),
  storage: PinStorageLike | null = getDefaultStorage(),
): StoredWalletPinSession | null {
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId || !storage) return null;
  const option =
    WALLET_PIN_SESSION_DURATION_OPTIONS.find((o) => o.id === durationId) ??
    WALLET_PIN_SESSION_DURATION_OPTIONS.find((o) => o.id === DEFAULT_WALLET_PIN_SESSION_DURATION)!;
  const session: StoredWalletPinSession = {
    version: 1,
    walletId: ownerId,
    unlockedAtMs: nowMs,
    expiresAtMs: nowMs + option.durationMs,
    durationId: option.id,
  };
  try {
    storage.setItem(WALLET_PIN_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
  return session;
}

export function readActiveWalletPinUnlockSession(
  walletId: string | null | undefined,
  nowMs: number = Date.now(),
  storage: PinStorageLike | null = getDefaultStorage(),
): StoredWalletPinSession | null {
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId || !storage) return null;
  try {
    const raw = storage.getItem(WALLET_PIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWalletPinSession>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.walletId !== ownerId ||
      typeof parsed.unlockedAtMs !== 'number' ||
      typeof parsed.expiresAtMs !== 'number' ||
      typeof parsed.durationId !== 'string'
    ) {
      return null;
    }
    if (nowMs >= parsed.expiresAtMs) {
      storage.removeItem(WALLET_PIN_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed as StoredWalletPinSession;
  } catch {
    return null;
  }
}

export function isWalletPinSessionUnlocked(
  walletId: string | null | undefined,
  nowMs: number = Date.now(),
  storage: PinStorageLike | null = getDefaultStorage(),
): boolean {
  return readActiveWalletPinUnlockSession(walletId, nowMs, storage) !== null;
}

export function clearWalletPinUnlockSession(
  walletId: string | null = null,
  storage: PinStorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    if (walletId !== null) {
      const raw = storage.getItem(WALLET_PIN_SESSION_STORAGE_KEY);
      if (!raw) return;
      let boundId: unknown = null;
      try {
        boundId = (JSON.parse(raw) as Partial<StoredWalletPinSession>).walletId;
      } catch {
        return;
      }
      if (boundId !== normalizeWalletPinOwnerId(walletId)) return;
    }
    storage.removeItem(WALLET_PIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function formatWalletPinSessionRemaining(
  expiresAtMs: number,
  nowMs: number = Date.now(),
): string {
  const diffMs = Math.max(0, expiresAtMs - nowMs);
  if (diffMs <= 0) return 'Expired';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function clearWalletPin(
  walletId: string | null = null,
  storage: PinStorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    if (walletId !== null) {
      // Scoped clear: only remove the record bound to this wallet.
      const raw = storage.getItem(WALLET_PIN_STORAGE_KEY);
      if (!raw) return;
      let boundId: unknown = null;
      try {
        boundId = (JSON.parse(raw) as Partial<StoredWalletPinRecord>).walletId;
      } catch {
        return;
      }
      if (boundId !== normalizeWalletPinOwnerId(walletId)) return;
    }
    storage.removeItem(WALLET_PIN_STORAGE_KEY);
    clearWalletPinUnlockSession(walletId, storage);
  } catch {
    // ignore
  }
}

// ============================================================================
// WebAuthn Biometric Passkey (Face ID / Touch ID / Windows Hello)
// Bound per Solana wallet address in localStorage for Unlock & Tx Confirm
// ============================================================================

const WALLET_PASSKEY_STORAGE_KEY = 'cerria_wallet_passkey_v1';

interface StoredWalletPasskeyRecord {
  version: 1;
  walletId: string;
  credentialIdBase64Url: string;
  createdAtMs: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function isWebAuthnPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

function readWalletPasskeyRecord(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): StoredWalletPasskeyRecord | null {
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId || !storage) return null;
  try {
    const raw = storage.getItem(WALLET_PASSKEY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWalletPasskeyRecord>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.walletId !== ownerId ||
      typeof parsed.credentialIdBase64Url !== 'string' ||
      !parsed.credentialIdBase64Url
    ) {
      return null;
    }
    return parsed as StoredWalletPasskeyRecord;
  } catch {
    return null;
  }
}

export function hasWalletPasskey(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): boolean {
  return readWalletPasskeyRecord(walletId, storage) !== null;
}

export function clearWalletPasskey(
  walletId: string | null = null,
  storage: PinStorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    if (walletId !== null) {
      const rec = readWalletPasskeyRecord(walletId, storage);
      if (!rec) return;
    }
    storage.removeItem(WALLET_PASSKEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function registerWalletPasskey(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): Promise<{ ok: boolean; error?: string }> {
  if (!isWebAuthnPasskeySupported()) {
    return { ok: false, error: 'Passkeys are not supported on this browser/device.' };
  }
  const ownerId = normalizeWalletPinOwnerId(walletId);
  if (!ownerId || !storage) {
    return { ok: false, error: 'Connect a Solana wallet first.' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userIdBytes = new TextEncoder().encode(ownerId.slice(0, 32));
    const shortWallet =
      ownerId.length > 10 ? `${ownerId.slice(0, 4)}...${ownerId.slice(-4)}` : ownerId;

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Cerria Solana Wallet',
          id: window.location.hostname,
        },
        user: {
          id: userIdBytes,
          name: shortWallet,
          displayName: `Cerria (${shortWallet})`,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;

    if (!cred?.rawId) {
      return { ok: false, error: 'Passkey setup was cancelled.' };
    }

    const record: StoredWalletPasskeyRecord = {
      version: 1,
      walletId: ownerId,
      credentialIdBase64Url: bytesToBase64Url(new Uint8Array(cred.rawId)),
      createdAtMs: Date.now(),
    };
    storage.setItem(WALLET_PASSKEY_STORAGE_KEY, JSON.stringify(record));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Passkey registration cancelled or failed.',
    };
  }
}

export async function verifyWalletPasskey(
  walletId: string | null | undefined,
  storage: PinStorageLike | null = getDefaultStorage(),
): Promise<{ ok: boolean; error?: string }> {
  if (!isWebAuthnPasskeySupported()) {
    return { ok: false, error: 'Passkeys are not supported on this browser.' };
  }
  const rec = readWalletPasskeyRecord(walletId, storage);
  if (!rec) {
    return { ok: false, error: 'No Passkey registered for this wallet.' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const credIdBytes = base64UrlToBytes(rec.credentialIdBase64Url);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: credIdBytes.buffer as ArrayBuffer,
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });

    if (!assertion) {
      return { ok: false, error: 'Passkey verification cancelled.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Passkey verification cancelled or failed.',
    };
  }
}
