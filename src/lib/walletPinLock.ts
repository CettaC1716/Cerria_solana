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
