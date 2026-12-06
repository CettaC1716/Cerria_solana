import {
  isPlayerBlocked,
  normalizePlayerPrivacyKey,
  type BlockedPlayerEntry,
} from '../game/cerriaPrivacySettings';
import type { ChatMessage, NearbyEntityUser } from '../components/SocialChatModal';
import type { CityFeedPost } from './cityFeedService';

export const WORLD_CHAT_HUD_TTL_MS = 10_000;
export const PUBLIC_CHAT_HISTORY_TTL_MS = 60 * 60 * 1000;

export function isPublicChatMessageActive(
  msg: { type: 'public' | 'private'; createdAtMs?: number },
  nowMs: number = Date.now(),
  ttlMs: number = PUBLIC_CHAT_HISTORY_TTL_MS,
): boolean {
  if (msg.type !== 'public') return true;
  if (typeof msg.createdAtMs !== 'number' || !Number.isFinite(msg.createdAtMs)) {
    return false;
  }
  const ageMs = nowMs - msg.createdAtMs;
  return ageMs >= -60_000 && ageMs <= ttlMs;
}

export interface WorldChatTopFeedItem {
  id: string;
  kind: 'world_chat';
  title: string;
  snippet: string;
  isSelf: boolean;
  orderMs: number;
}

export interface BuildWorldChatTopFeedParams {
  chatMessages: ReadonlyArray<ChatMessage>;
  latestCityFeedPost?: CityFeedPost | null;
  nearbyUsers?: ReadonlyArray<NearbyEntityUser>;
  blockedPlayers?: ReadonlyArray<BlockedPlayerEntry>;
  localPlayerName: string;
  localPlayerUid?: string | null;
  localCharacterGender?: 'male' | 'female';
  maxItems?: number;
  nowMs?: number;
  maxAgeMs?: number;
}

export interface WorldChatTopFeedVisibilityFlags {
  isPreloadComplete: boolean;
  onboardingStep: string;
  westPlazaIntroLoading: boolean;
  playMode: string;
  worldMode: string;
  isInsidePrivateHouse: boolean;
  isInsideGlasshouseCafe: boolean;
  isInsideGrandCasino: boolean;
  activeSpecialModal: string;
  activeTeleportKioskModal: string;
  hasDistrictCatalogOpen: boolean;
  isCitizenDialogueOpen: boolean;
  isSmartphoneOsOpen: boolean;
  isSocialChatModalOpen: boolean;
  isWardrobeStudioOpen: boolean;
  isTramRideCutsceneActive: boolean;
  cameraMode?: string | null;
}

function cleanFeedDisplayName(raw: string): string {
  const cleaned = (raw || '').replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim();
  const parts = cleaned.split(/\s*[—–-]\s*/);
  return (parts[0] || cleaned).trim() || 'Citizen';
}

function isLocalSender(
  msg: ChatMessage,
  localPlayerName: string,
  localPlayerUid?: string | null,
): boolean {
  if (msg.isSelf) return true;
  if (
    localPlayerUid &&
    msg.senderId &&
    msg.senderId.trim().toLowerCase() === localPlayerUid.trim().toLowerCase()
  ) {
    return true;
  }
  const cleanSender = cleanFeedDisplayName(msg.senderName).toLowerCase();
  if (cleanSender === 'you' || cleanSender === 'anda' || cleanSender === 'kamu') {
    return true;
  }
  const cleanLocal = cleanFeedDisplayName(localPlayerName).toLowerCase();
  return Boolean(cleanLocal && cleanSender === cleanLocal);
}

export function buildWorldChatTopFeedItems({
  chatMessages,
  blockedPlayers = [],
  localPlayerName,
  localPlayerUid = null,
  maxItems = 3,
  nowMs = Date.now(),
  maxAgeMs = WORLD_CHAT_HUD_TTL_MS,
}: BuildWorldChatTopFeedParams): WorldChatTopFeedItem[] {
  const clampedMax = Math.max(1, Math.min(4, maxItems));
  const publicMsgs = chatMessages.filter((m) => {
    if (m.type !== 'public' || !m.text || m.text.trim().length === 0) return false;
    if (maxAgeMs > 0) {
      if (typeof m.createdAtMs !== 'number' || !Number.isFinite(m.createdAtMs)) {
        return false;
      }
      const ageMs = nowMs - m.createdAtMs;
      if (ageMs < -5_000 || ageMs > maxAgeMs) {
        return false;
      }
    }
    return true;
  });

  const recentReversed: WorldChatTopFeedItem[] = [];
  for (let i = publicMsgs.length - 1; i >= 0; i--) {
    const msg = publicMsgs[i];
    const isSelf = isLocalSender(msg, localPlayerName, localPlayerUid);
    const cleanName = cleanFeedDisplayName(isSelf ? localPlayerName : msg.senderName);
    if (
      !isSelf &&
      isPlayerBlocked(blockedPlayers, msg.senderId, normalizePlayerPrivacyKey(cleanName) || cleanName)
    ) {
      continue;
    }
    recentReversed.push({
      id: `chat:${msg.id || msg.clientMsgId || i}`,
      kind: 'world_chat',
      title: cleanName,
      snippet: msg.text.trim(),
      isSelf,
      orderMs: msg.createdAtMs ?? i,
    });
    if (recentReversed.length >= clampedMax) break;
  }

  return recentReversed.sort((a, b) => a.orderMs - b.orderMs);
}

export function shouldShowWorldChatTopFeed(
  flags: WorldChatTopFeedVisibilityFlags,
): boolean {
  if (!flags.isPreloadComplete) return false;
  if (flags.onboardingStep !== 'completed') return false;
  if (flags.westPlazaIntroLoading) return false;
  if (flags.playMode === 'editor') return false;
  if (flags.worldMode === 'warzone') return false;
  if (flags.isInsidePrivateHouse || flags.isInsideGlasshouseCafe || flags.isInsideGrandCasino) {
    return false;
  }
  if (flags.activeSpecialModal !== 'none') return false;
  if (flags.activeTeleportKioskModal !== 'none') return false;
  if (flags.hasDistrictCatalogOpen) return false;
  if (flags.isCitizenDialogueOpen) return false;
  if (flags.isSmartphoneOsOpen || flags.isSocialChatModalOpen) return false;
  if (flags.isWardrobeStudioOpen) return false;
  if (flags.isTramRideCutsceneActive) return false;
  if (flags.cameraMode === 'landing_tour' || flags.cameraMode === 'fly_to_plaza') {
    return false;
  }
  return true;
}
