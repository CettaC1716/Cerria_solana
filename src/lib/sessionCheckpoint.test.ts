import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPlayerSessionCheckpoint,
  PLAYER_SESSION_CHECKPOINT_TTL_MS,
  readPlayerSessionCheckpoint,
  savePlayerSessionCheckpoint,
  type StorageLike,
} from './sessionCheckpoint';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('sessionCheckpoint (reload position resume)', () => {
  it('saves and restores outdoor position & yaw within TTL for matching worldMode', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;
    const saved = savePlayerSessionCheckpoint(
      { x: -16.45, z: -64.12, yaw: 1.57, worldMode: 'safezone', nowMs: now },
      storage,
    );
    assert.equal(saved, true);

    const restored = readPlayerSessionCheckpoint('safezone', now + 5_000, storage);
    assert.deepEqual(restored, { x: -16.45, z: -64.12, yaw: 1.57 });

    // Different worldMode must not restore cross-mode coordinates
    assert.equal(readPlayerSessionCheckpoint('lobby', now + 5_000, storage), null);
  });

  it('expires stale checkpoints older than TTL and rejects invalid/out-of-bounds coordinates', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;
    assert.equal(
      savePlayerSessionCheckpoint({ x: 999, z: 0, yaw: 0, worldMode: 'safezone', nowMs: now }, storage),
      false,
    );
    assert.equal(
      savePlayerSessionCheckpoint({ x: Number.NaN, z: 0, yaw: 0, worldMode: 'safezone', nowMs: now }, storage),
      false,
    );
    assert.equal(
      savePlayerSessionCheckpoint({ x: 12, z: -20, yaw: 0.5, worldMode: 'warzone', nowMs: now }, storage),
      false,
    );

    assert.equal(
      savePlayerSessionCheckpoint({ x: 12, z: -20, yaw: 0.5, worldMode: 'safezone', nowMs: now }, storage),
      true,
    );
    assert.equal(
      readPlayerSessionCheckpoint('safezone', now + PLAYER_SESSION_CHECKPOINT_TTL_MS + 1, storage),
      null,
    );

    clearPlayerSessionCheckpoint(storage);
    assert.equal(readPlayerSessionCheckpoint('safezone', now + 1000, storage), null);
  });
});
