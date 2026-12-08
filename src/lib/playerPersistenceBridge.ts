/**
 * ============================================================================
 * CERRIA P0 + P1 PLAYER PERSISTENCE BRIDGE (SUPABASE <-> LOCAL CACHE)
 * ============================================================================
 * Keeps critical multiplayer, identity, social graph, progression, and loadout
 * state synchronized between Supabase PostgreSQL (via session-verified
 * `/api/solana` actions) and instant-read browser localStorage caches.
 */

import {
  fetchSocialGraphFromBackend,
  syncPlayerProfileExtrasToBackend,
  syncSocialGraphToBackend,
  type DbPlayerProfile,
} from './supabaseClient';
import {
  DEFAULT_PLAYER_PRIVACY_SETTINGS,
  PRIVACY_SETTINGS_STORAGE_KEY,
  PRIVACY_SETTINGS_UPDATED_EVENT,
  sanitizePlayerPrivacySettings,
  type PlayerPrivacySettings,
} from '../game/cerriaPrivacySettings';
import {
  BUILDING_PROJECT_STORAGE_KEY,
  ROLE_BADGE_STORAGE_KEY,
  SOCIAL_LINKS_STORAGE_KEY,
} from '../game/cerriaProfileIdentity';
import {
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  SOCIAL_GRAPH_STORAGE_KEY,
  SOCIAL_GRAPH_UPDATED_EVENT,
  sanitizePlayerSocialGraph,
  type PlayerSocialGraph,
  type SocialContactEntry,
} from '../game/cerriaSocialGraph';
import { CITIZEN_FRIENDSHIP_STORAGE_KEY } from '../game/cerriaCitizenRoles';
import { QUICK_HOTBAR_STORAGE_KEY } from './quickHotbarLoadout';

const PROFILE_IDENTITY_UPDATED_EVENT = 'bb-profile-identity-updated';

const AVATAR_PHOTO_KEY = 'bb_player_avatar_photo_v1';
const STATUS_PHOTO_KEY = 'bb_player_status_photo_v1';
const STATUS_CAPTION_KEY = 'bb_player_status_caption_v1';
const TOTAL_XP_KEY = 'bb_player_total_xp_v1';
const ECO_CLEANED_KEY = 'bb_eco_cleaned_v1';
const KAI_PHONE_KEY = 'bb_kai_phone_v1';
const PREFERRED_SCOOTER_KEY = 'bb_preferred_scooter_kind_v1';
const CHAT_BUBBLE_STYLE_KEY = 'bb_chat_bubble_style_v1';

export const PROFILE_PERSISTENCE_DIRTY_EVENT = 'cerria-profile-persistence-dirty';
export const CAUGHT_FISH_HYDRATED_EVENT = 'cerria-caught-fish-hydrated';

export function getCaughtFishBucketStorageKey(walletAddress: string | null | undefined): string {
  const clean = (walletAddress || 'guest').trim().toLowerCase();
  return `bb_caught_fish_bucket_v2:${clean || 'guest'}`;
}

/**
 * Clears global (non-wallet-prefixed) account caches on explicit logout so
 * Account A's avatar, social graph, XP, and hotbar never bleed into Account B.
 */
export function clearAccountScopedLocalCaches(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const keysToClear = [
    AVATAR_PHOTO_KEY,
    STATUS_PHOTO_KEY,
    STATUS_CAPTION_KEY,
    ROLE_BADGE_STORAGE_KEY,
    BUILDING_PROJECT_STORAGE_KEY,
    SOCIAL_LINKS_STORAGE_KEY,
    SOCIAL_GRAPH_STORAGE_KEY,
    PRIVACY_SETTINGS_STORAGE_KEY,
    TOTAL_XP_KEY,
    ECO_CLEANED_KEY,
    KAI_PHONE_KEY,
    QUICK_HOTBAR_STORAGE_KEY,
    CITIZEN_FRIENDSHIP_STORAGE_KEY,
  ];
  for (const key of keysToClear) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
  window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT, { detail: { ...DEFAULT_PLAYER_SOCIAL_GRAPH } }));
  window.dispatchEvent(
    new CustomEvent(PRIVACY_SETTINGS_UPDATED_EVENT, { detail: { ...DEFAULT_PLAYER_PRIVACY_SETTINGS } }),
  );
  window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
}

function safeGetLocal(key: string): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetLocal(key: string, value: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function loadPlayerPrivacySettings(): PlayerPrivacySettings {
  const parsed = safeParseJson<Partial<PlayerPrivacySettings>>(
    safeGetLocal(PRIVACY_SETTINGS_STORAGE_KEY),
  );
  return parsed ? sanitizePlayerPrivacySettings(parsed) : { ...DEFAULT_PLAYER_PRIVACY_SETTINGS };
}

function savePlayerPrivacySettings(next: PlayerPrivacySettings): void {
  const clean = sanitizePlayerPrivacySettings(next);
  safeSetLocal(PRIVACY_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PRIVACY_SETTINGS_UPDATED_EVENT, { detail: clean }));
  }
}

function loadPlayerSocialGraph(): PlayerSocialGraph {
  const parsed = safeParseJson<Partial<PlayerSocialGraph>>(safeGetLocal(SOCIAL_GRAPH_STORAGE_KEY));
  return parsed ? sanitizePlayerSocialGraph(parsed) : { ...DEFAULT_PLAYER_SOCIAL_GRAPH };
}

function savePlayerSocialGraph(next: PlayerSocialGraph): void {
  const clean = sanitizePlayerSocialGraph(next);
  safeSetLocal(SOCIAL_GRAPH_STORAGE_KEY, JSON.stringify(clean));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT, { detail: clean }));
  }
}

/**
 * Hydrates P0 + P1 profile photo, bio, privacy, XP, progression, loadout prefs,
 * and friend/follow/block graph from Supabase into local state on wallet login.
 */
export async function hydratePlayerPersistenceFromSupabase(
  walletAddress: string,
  profile: DbPlayerProfile | null | undefined,
): Promise<void> {
  if (!walletAddress || typeof window === 'undefined') return;

  if (profile) {
    if (typeof profile.avatar_url === 'string' && profile.avatar_url.length > 0) {
      safeSetLocal(AVATAR_PHOTO_KEY, profile.avatar_url);
    }
    if (typeof profile.status_photo_url === 'string' && profile.status_photo_url.length > 0) {
      safeSetLocal(STATUS_PHOTO_KEY, profile.status_photo_url);
    }
    if (typeof profile.status_caption === 'string' && profile.status_caption.length > 0) {
      safeSetLocal(STATUS_CAPTION_KEY, profile.status_caption);
    }
    if (typeof profile.role_badge === 'string' && profile.role_badge.length > 0) {
      safeSetLocal(ROLE_BADGE_STORAGE_KEY, profile.role_badge);
    }
    if (typeof profile.building_project === 'string' && profile.building_project.length > 0) {
      safeSetLocal(BUILDING_PROJECT_STORAGE_KEY, profile.building_project);
    }
    if (profile.social_links && typeof profile.social_links === 'object') {
      const keys = Object.keys(profile.social_links);
      if (keys.length > 0) {
        safeSetLocal(SOCIAL_LINKS_STORAGE_KEY, JSON.stringify(profile.social_links));
      }
    }
    if (profile.privacy_settings && typeof profile.privacy_settings === 'object') {
      const keys = Object.keys(profile.privacy_settings);
      if (keys.length > 0) {
        const current = loadPlayerPrivacySettings();
        savePlayerPrivacySettings({
          ...current,
          ...(profile.privacy_settings as Partial<PlayerPrivacySettings>),
        });
      }
    }
    if (typeof profile.total_xp === 'number' && Number.isFinite(profile.total_xp) && profile.total_xp > 0) {
      const localXp = Number(safeGetLocal(TOTAL_XP_KEY) ?? 0);
      const mergedXp = Math.max(Number.isFinite(localXp) ? localXp : 0, Math.floor(profile.total_xp));
      safeSetLocal(TOTAL_XP_KEY, String(mergedXp));
    }
    if (profile.progression_json && typeof profile.progression_json === 'object') {
      const prog = profile.progression_json as Record<string, unknown>;
      if (prog.citizenFriendship && typeof prog.citizenFriendship === 'object' && !safeGetLocal(CITIZEN_FRIENDSHIP_STORAGE_KEY)) {
        safeSetLocal(CITIZEN_FRIENDSHIP_STORAGE_KEY, JSON.stringify(prog.citizenFriendship));
      }
      if (typeof prog.ecoCleaned === 'number' && prog.ecoCleaned > Number(safeGetLocal(ECO_CLEANED_KEY) ?? 0)) {
        safeSetLocal(ECO_CLEANED_KEY, String(prog.ecoCleaned));
      }
      if (prog.kaiPhoneUnlocked === true) {
        safeSetLocal(KAI_PHONE_KEY, '1');
      }
      if (Array.isArray(prog.caughtFishBucket) && prog.caughtFishBucket.length > 0) {
        const fishKey = getCaughtFishBucketStorageKey(walletAddress);
        const existingLocal = safeParseJson<Array<{ id?: string; speciesId?: string; weightKg?: number }>>(
          safeGetLocal(fishKey),
        );
        const remoteFish = prog.caughtFishBucket.filter(
          (f): f is { id: string; speciesId: string; weightKg: number } =>
            Boolean(f && typeof f === 'object' && typeof (f as { id?: unknown }).id === 'string' && typeof (f as { speciesId?: unknown }).speciesId === 'string'),
        );
        const localFish = Array.isArray(existingLocal) ? existingLocal : [];
        const mergedById = new Map<string, unknown>();
        for (const f of remoteFish) mergedById.set(f.id, f);
        for (const f of localFish) {
          if (f && typeof f.id === 'string') mergedById.set(f.id, f);
        }
        const mergedList = Array.from(mergedById.values()).slice(0, 30);
        safeSetLocal(fishKey, JSON.stringify(mergedList));
        window.dispatchEvent(
          new CustomEvent(CAUGHT_FISH_HYDRATED_EVENT, {
            detail: { walletKey: fishKey, items: mergedList },
          }),
        );
      }
    }
    if (profile.loadout_prefs && typeof profile.loadout_prefs === 'object') {
      const prefs = profile.loadout_prefs as Record<string, unknown>;
      if (Array.isArray(prefs.quickHotbar) && prefs.quickHotbar.length > 0 && !safeGetLocal(QUICK_HOTBAR_STORAGE_KEY)) {
        safeSetLocal(QUICK_HOTBAR_STORAGE_KEY, JSON.stringify(prefs.quickHotbar));
      }
      if (typeof prefs.preferredScooter === 'string' && prefs.preferredScooter) {
        safeSetLocal(PREFERRED_SCOOTER_KEY, prefs.preferredScooter);
      }
      if (typeof prefs.chatBubbleStyle === 'string' && prefs.chatBubbleStyle) {
        safeSetLocal(CHAT_BUBBLE_STYLE_KEY, prefs.chatBubbleStyle);
      }
    }
  }

  // Hydrate P0 Friendships / Following / Pending Requests / Blocks from `cerria_friendships`
  const edges = await fetchSocialGraphFromBackend(walletAddress);
  if (edges && edges.length > 0) {
    const friends: SocialContactEntry[] = [];
    const following: SocialContactEntry[] = [];
    const pendingOutgoingFriendRequests: SocialContactEntry[] = [];
    const blockedIds = new Map<string, string>();

    for (const edge of edges) {
      const entry: SocialContactEntry = {
        id: edge.addressee_wallet,
        name: edge.addressee_display_name || edge.addressee_wallet,
        ...(edge.metadata_json?.buildingProject
          ? { buildingProject: edge.metadata_json.buildingProject }
          : {}),
      };
      if (edge.relation_type === 'friend' && edge.status === 'accepted') {
        friends.push(entry);
      } else if (edge.relation_type === 'friend' && edge.status === 'pending') {
        pendingOutgoingFriendRequests.push(entry);
      } else if (edge.relation_type === 'follow') {
        following.push(entry);
      } else if (edge.relation_type === 'block' || edge.status === 'blocked') {
        blockedIds.set(entry.id, entry.name);
      }
    }

    const existingGraph = loadPlayerSocialGraph();
    const mergeUnique = (
      primary: SocialContactEntry[],
      secondary: SocialContactEntry[],
    ): SocialContactEntry[] => {
      const map = new Map<string, SocialContactEntry>();
      for (const item of secondary) map.set(item.id, item);
      for (const item of primary) map.set(item.id, item);
      return Array.from(map.values());
    };

    const mergedGraph: PlayerSocialGraph = {
      friends: mergeUnique(friends, existingGraph.friends),
      following: mergeUnique(following, existingGraph.following),
      pendingOutgoingFriendRequests: mergeUnique(
        pendingOutgoingFriendRequests,
        existingGraph.pendingOutgoingFriendRequests,
      ),
    };
    savePlayerSocialGraph(mergedGraph);

    if (blockedIds.size > 0) {
      const privacy = loadPlayerPrivacySettings();
      const existingBlocked = new Set(privacy.blockedPlayers.map((b) => b.id));
      const nextBlocked = [...privacy.blockedPlayers];
      for (const [id, name] of blockedIds.entries()) {
        if (!existingBlocked.has(id)) {
          nextBlocked.push({ id, name });
        }
      }
      savePlayerPrivacySettings({ ...privacy, blockedPlayers: nextBlocked });
    }
  }
}

/**
 * Collects current P0/P1 profile extras from localStorage and pushes them to
 * Supabase `cerria_profiles` via session-verified `/api/solana`.
 */
export async function pushCurrentProfileExtrasToSupabase(
  walletAddress: string,
  baseBalances?: {
    displayName?: string;
    cerbuckBalance?: number;
    cercoinBalance?: number;
    respiteBalance?: number;
    warzoneGold?: number;
    ownedTokenIds?: string[];
    unlockedSkins?: string[];
  },
): Promise<boolean> {
  if (!walletAddress) return false;
  const socialLinks = safeParseJson<Record<string, string>>(safeGetLocal(SOCIAL_LINKS_STORAGE_KEY));
  const privacySettings = safeParseJson<Record<string, unknown>>(
    safeGetLocal(PRIVACY_SETTINGS_STORAGE_KEY),
  );
  const citizenFriendship = safeParseJson<Record<string, unknown>>(
    safeGetLocal(CITIZEN_FRIENDSHIP_STORAGE_KEY),
  );
  const quickHotbar = safeParseJson<unknown[]>(safeGetLocal(QUICK_HOTBAR_STORAGE_KEY));
  const caughtFishBucket = safeParseJson<unknown[]>(
    safeGetLocal(getCaughtFishBucketStorageKey(walletAddress)),
  );
  const totalXpRaw = Number(safeGetLocal(TOTAL_XP_KEY) ?? 0);
  const ecoCleanedRaw = Number(safeGetLocal(ECO_CLEANED_KEY) ?? 0);

  return syncPlayerProfileExtrasToBackend(walletAddress, {
    ...baseBalances,
    avatarUrl: safeGetLocal(AVATAR_PHOTO_KEY),
    statusPhotoUrl: safeGetLocal(STATUS_PHOTO_KEY),
    statusCaption: safeGetLocal(STATUS_CAPTION_KEY) ?? '',
    roleBadge: safeGetLocal(ROLE_BADGE_STORAGE_KEY),
    buildingProject: safeGetLocal(BUILDING_PROJECT_STORAGE_KEY),
    socialLinks: socialLinks ?? {},
    privacySettings: privacySettings ?? {},
    totalXp: Number.isFinite(totalXpRaw) ? Math.max(0, Math.floor(totalXpRaw)) : 0,
    progressionJson: {
      ...(citizenFriendship ? { citizenFriendship } : {}),
      ecoCleaned: Number.isFinite(ecoCleanedRaw) ? ecoCleanedRaw : 0,
      kaiPhoneUnlocked: safeGetLocal(KAI_PHONE_KEY) === '1',
      caughtFishBucket: Array.isArray(caughtFishBucket) ? caughtFishBucket.slice(0, 30) : [],
    },
    loadoutPrefs: {
      ...(quickHotbar ? { quickHotbar } : {}),
      preferredScooter: safeGetLocal(PREFERRED_SCOOTER_KEY) ?? undefined,
      chatBubbleStyle: safeGetLocal(CHAT_BUBBLE_STYLE_KEY) ?? undefined,
    },
  });
}

/**
 * Attaches debounced listeners so changes to friend list, privacy settings,
 * profile photo/bio, or loadout automatically sync to Supabase in the background.
 */
export function attachPlayerPersistenceSyncListeners(
  walletAddress: string,
  getBaseSnapshot?: () => {
    displayName?: string;
    cerbuckBalance?: number;
    cercoinBalance?: number;
    respiteBalance?: number;
    warzoneGold?: number;
    ownedTokenIds?: string[];
    unlockedSkins?: string[];
  },
): () => void {
  if (typeof window === 'undefined' || !walletAddress) return () => {};

  let profileTimer: number | null = null;
  let socialTimer: number | null = null;

  const scheduleProfileSync = () => {
    if (profileTimer !== null) window.clearTimeout(profileTimer);
    profileTimer = window.setTimeout(() => {
      profileTimer = null;
      void pushCurrentProfileExtrasToSupabase(walletAddress, getBaseSnapshot?.());
    }, 1200);
  };

  const scheduleSocialSync = () => {
    if (socialTimer !== null) window.clearTimeout(socialTimer);
    socialTimer = window.setTimeout(() => {
      socialTimer = null;
      const graph = loadPlayerSocialGraph();
      const privacy = loadPlayerPrivacySettings();
      void syncSocialGraphToBackend(walletAddress, graph, privacy.blockedPlayers);
    }, 1000);
  };

  const onSocialUpdated = () => scheduleSocialSync();
  const onPrivacyUpdated = () => {
    scheduleProfileSync();
    scheduleSocialSync();
  };
  const onProfileDirty = () => scheduleProfileSync();
  const onStorageChange = (ev: StorageEvent) => {
    if (!ev.key) return;
    if (ev.key === SOCIAL_GRAPH_STORAGE_KEY) {
      scheduleSocialSync();
    } else if (
      ev.key === AVATAR_PHOTO_KEY ||
      ev.key === STATUS_PHOTO_KEY ||
      ev.key === STATUS_CAPTION_KEY ||
      ev.key === ROLE_BADGE_STORAGE_KEY ||
      ev.key === BUILDING_PROJECT_STORAGE_KEY ||
      ev.key === SOCIAL_LINKS_STORAGE_KEY ||
      ev.key === TOTAL_XP_KEY ||
      ev.key === QUICK_HOTBAR_STORAGE_KEY
    ) {
      scheduleProfileSync();
    }
  };

  window.addEventListener(SOCIAL_GRAPH_UPDATED_EVENT, onSocialUpdated);
  window.addEventListener(PRIVACY_SETTINGS_UPDATED_EVENT, onPrivacyUpdated);
  window.addEventListener(PROFILE_IDENTITY_UPDATED_EVENT, onProfileDirty);
  window.addEventListener(PROFILE_PERSISTENCE_DIRTY_EVENT, onProfileDirty);
  window.addEventListener('storage', onStorageChange);

  return () => {
    if (profileTimer !== null) window.clearTimeout(profileTimer);
    if (socialTimer !== null) window.clearTimeout(socialTimer);
    window.removeEventListener(SOCIAL_GRAPH_UPDATED_EVENT, onSocialUpdated);
    window.removeEventListener(PRIVACY_SETTINGS_UPDATED_EVENT, onPrivacyUpdated);
    window.removeEventListener(PROFILE_IDENTITY_UPDATED_EVENT, onProfileDirty);
    window.removeEventListener(PROFILE_PERSISTENCE_DIRTY_EVENT, onProfileDirty);
    window.removeEventListener('storage', onStorageChange);
  };
}
