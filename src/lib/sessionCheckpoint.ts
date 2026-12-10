export const PLAYER_SESSION_CHECKPOINT_KEY = 'cerria_player_session_checkpoint_v1';
export const PLAYER_SESSION_CHECKPOINT_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const PLAYER_SESSION_CHECKPOINT_MAX_COORD = 160;

export interface PlayerSessionCheckpoint {
  x: number;
  z: number;
  yaw: number;
  worldMode: 'lobby' | 'safezone';
  savedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // ignore storage access errors in restricted/private contexts
  }
  return null;
}

export function isValidCheckpointCoords(x: number, z: number, yaw: number): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    Number.isFinite(yaw) &&
    Math.abs(x) <= PLAYER_SESSION_CHECKPOINT_MAX_COORD &&
    Math.abs(z) <= PLAYER_SESSION_CHECKPOINT_MAX_COORD
  );
}

/**
 * Persists the player's latest outdoor city position & facing into sessionStorage
 * so a page refresh or post-deploy auto-reload resumes right where they were standing.
 */
export function savePlayerSessionCheckpoint(
  params: {
    x: number;
    z: number;
    yaw: number;
    worldMode: string;
    nowMs?: number;
  },
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  if (params.worldMode !== 'lobby' && params.worldMode !== 'safezone') return false;
  if (!isValidCheckpointCoords(params.x, params.z, params.yaw)) return false;

  const payload: PlayerSessionCheckpoint = {
    x: Math.round(params.x * 1000) / 1000,
    z: Math.round(params.z * 1000) / 1000,
    yaw: Math.round(params.yaw * 10000) / 10000,
    worldMode: params.worldMode,
    savedAt: Number.isFinite(params.nowMs) ? Number(params.nowMs) : Date.now(),
  };
  try {
    storage.setItem(PLAYER_SESSION_CHECKPOINT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads a fresh (< 15 min) outdoor checkpoint matching the active worldMode.
 */
export function readPlayerSessionCheckpoint(
  expectedWorldMode: string,
  nowMs = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): { x: number; z: number; yaw: number } | null {
  if (!storage) return null;
  if (expectedWorldMode !== 'lobby' && expectedWorldMode !== 'safezone') return null;

  try {
    const raw = storage.getItem(PLAYER_SESSION_CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerSessionCheckpoint> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.worldMode !== expectedWorldMode) return null;
    const x = Number(parsed.x);
    const z = Number(parsed.z);
    const yaw = Number(parsed.yaw);
    const savedAt = Number(parsed.savedAt);
    if (!isValidCheckpointCoords(x, z, yaw)) return null;
    if (!Number.isFinite(savedAt) || nowMs - savedAt > PLAYER_SESSION_CHECKPOINT_TTL_MS || savedAt > nowMs + 60_000) {
      return null;
    }
    return { x, z, yaw };
  } catch {
    return null;
  }
}

export function clearPlayerSessionCheckpoint(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(PLAYER_SESSION_CHECKPOINT_KEY);
  } catch {
    // ignore
  }
}
