import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWalletPin,
  clearWalletPinUnlockSession,
  formatWalletPinSessionRemaining,
  hasWalletPinConfigured,
  isValidWalletPinFormat,
  isWalletPinSessionUnlocked,
  readActiveWalletPinUnlockSession,
  readStoredWalletPinRecord,
  saveWalletPin,
  saveWalletPinUnlockSession,
  verifyWalletPin,
  WALLET_PIN_STORAGE_KEY,
  type PinStorageLike,
} from './walletPinLock';

const WALLET_A = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const WALLET_B = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

function createMemoryStorage(): PinStorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('walletPinLock', () => {
  it('validates 4 to 6 digit PIN format', () => {
    assert.equal(isValidWalletPinFormat('1234'), true);
    assert.equal(isValidWalletPinFormat('12345'), true);
    assert.equal(isValidWalletPinFormat('123456'), true);
    assert.equal(isValidWalletPinFormat('123'), false);
    assert.equal(isValidWalletPinFormat('1234567'), false);
    assert.equal(isValidWalletPinFormat('12a4'), false);
    assert.equal(isValidWalletPinFormat(''), false);
  });

  it('stores PIN only as a salted hash and never plaintext', async () => {
    const storage = createMemoryStorage();
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), false);

    const record = await saveWalletPin('4829', WALLET_A, storage);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), true);
    assert.equal(record.algorithm, 'pbkdf2-sha256');
    assert.equal(record.walletId, WALLET_A);
    assert.ok(record.saltHex.length >= 32);
    assert.equal(record.hashHex.length, 64);

    const rawStored = storage.getItem(WALLET_PIN_STORAGE_KEY);
    assert.ok(rawStored);
    assert.equal(rawStored.includes('4829'), false);

    assert.equal(await verifyWalletPin('4829', WALLET_A, storage), true);
    assert.equal(await verifyWalletPin('4820', WALLET_A, storage), false);
    assert.equal(await verifyWalletPin('123456', WALLET_A, storage), false);
    assert.equal(await verifyWalletPin('abc', WALLET_A, storage), false);
  });

  it('uses a fresh random salt for each save', async () => {
    const storageA = createMemoryStorage();
    const storageB = createMemoryStorage();
    const recA = await saveWalletPin('5555', WALLET_A, storageA);
    const recB = await saveWalletPin('5555', WALLET_A, storageB);
    assert.notEqual(recA.saltHex, recB.saltHex);
    assert.notEqual(recA.hashHex, recB.hashHex);
    assert.equal(await verifyWalletPin('5555', WALLET_A, storageA), true);
    assert.equal(await verifyWalletPin('5555', WALLET_A, storageB), true);
  });

  it('binds the PIN to one wallet: a different wallet starts with no PIN', async () => {
    const storage = createMemoryStorage();
    await saveWalletPin('4829', WALLET_A, storage);

    // Wallet B on the same device must not inherit wallet A's PIN lock.
    assert.equal(hasWalletPinConfigured(WALLET_B, storage), false);
    assert.equal(readStoredWalletPinRecord(WALLET_B, storage), null);
    assert.equal(await verifyWalletPin('4829', WALLET_B, storage), false);

    // Base58 wallet binding is strictly case-sensitive: lowercased variant must NOT inherit wallet A's PIN.
    assert.equal(hasWalletPinConfigured(WALLET_A.toLowerCase(), storage), false);
    assert.equal(await verifyWalletPin('4829', WALLET_A.toLowerCase(), storage), false);

    // The owning wallet is unaffected.
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), true);
    assert.equal(await verifyWalletPin('4829', WALLET_A, storage), true);
  });

  it('ignores legacy device-only records that carry no wallet binding', async () => {
    const storage = createMemoryStorage();
    const record = await saveWalletPin('4829', WALLET_A, storage);
    const legacy = { ...record } as unknown as Record<string, unknown>;
    delete legacy.walletId;
    storage.setItem(WALLET_PIN_STORAGE_KEY, JSON.stringify(legacy));

    // A pre-binding record must not lock any wallet, not even its creator's:
    // ownership can no longer be proven, so every wallet starts fresh.
    assert.equal(readStoredWalletPinRecord(WALLET_A, storage), null);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), false);
    assert.equal(await verifyWalletPin('4829', WALLET_A, storage), false);
  });

  it('clearWalletPin only removes the record bound to the given wallet', async () => {
    const storage = createMemoryStorage();
    await saveWalletPin('123456', WALLET_A, storage);

    clearWalletPin(WALLET_B, storage);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), true);

    clearWalletPin(WALLET_A, storage);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), false);
  });

  it('handles corrupted storage and clearWalletPin cleanly', async () => {
    const storage = createMemoryStorage();
    storage.setItem(WALLET_PIN_STORAGE_KEY, '{not-json');
    assert.equal(readStoredWalletPinRecord(WALLET_A, storage), null);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), false);

    await saveWalletPin('123456', WALLET_A, storage);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), true);
    clearWalletPin(WALLET_A, storage);
    assert.equal(hasWalletPinConfigured(WALLET_A, storage), false);
  });

  it('supports timed PIN unlock sessions bound to a Solana wallet', async () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;
    await saveWalletPin('4829', WALLET_A, storage);

    assert.equal(isWalletPinSessionUnlocked(WALLET_A, t0, storage), false);
    const session = saveWalletPinUnlockSession(WALLET_A, '1d', t0, storage);
    assert.ok(session);
    assert.equal(session.durationId, '1d');
    assert.equal(isWalletPinSessionUnlocked(WALLET_A, t0 + 60_000, storage), true);
    assert.equal(isWalletPinSessionUnlocked(WALLET_B, t0 + 60_000, storage), false);
    assert.equal(formatWalletPinSessionRemaining(session.expiresAtMs, t0), '1d');

    // Expires after 24 hours
    const afterExpiry = t0 + 24 * 60 * 60 * 1000 + 1;
    assert.equal(isWalletPinSessionUnlocked(WALLET_A, afterExpiry, storage), false);
    assert.equal(readActiveWalletPinUnlockSession(WALLET_A, afterExpiry, storage), null);

    // Re-create and manually lock
    saveWalletPinUnlockSession(WALLET_A, '1h', t0, storage);
    assert.equal(isWalletPinSessionUnlocked(WALLET_A, t0 + 1000, storage), true);
    clearWalletPinUnlockSession(WALLET_A, storage);
    assert.equal(isWalletPinSessionUnlocked(WALLET_A, t0 + 1000, storage), false);
  });
});
