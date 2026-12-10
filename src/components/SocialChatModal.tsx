import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  Clock,
  Globe,
  Mail,
  MailOpen,
  MessageCircle,
  PhoneCall,
  Reply,
  Search,
  Send,
  Settings,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  createEmptyNpcClosenessStore,
  type NpcClosenessStore,
} from '../game/npcClosenessEngine';
import type { CitizenJobKind } from '../game/cerriaCitizenJobs';
import {
  buildSocialJobNetworkSummary,
  getCitizenJobCatalogEntrySafe,
  resolveNpcLiveRoutineStatus,
} from './socialJobNetworkUiHelper';
import { getWeatherControlConfig } from '../game/cerriaWeatherSystem';
import { CerriaSakuraTreeMark } from './WalletCurrencyCardStack';
import {
  buildOrderReceiptFromLetter,
  loadOrderReceiptsForAccount,
} from '../lib/orderReceipt';
import { BoutiqueReceiptCard } from './BoutiqueReceiptModal';
import {
  resolveDefaultPlayerPhotoUrl,
  resolveNpcCitizenIdFromEntity,
  resolveNpcPhotoUrl,
  useNpcPortraitVersion,
} from '../game/npcPortraitRegistry';
import {
  createLetterForAccount,
  fetchLettersForAccount,
  isLetterLocallyRead,
  markLetterRead,
  searchPlayerProfiles,
  updateLetterDecision,
  type CerriaLetter,
  type CerriaLetterDecisionState,
  type SearchedPlayerProfile,
} from '../lib/supabaseClient';
import {
  canReplyToLetter,
  formatReplySubject,
  getLetterDecisionCopy,
  getLetterKindLabel,
  getLetterListRowState,
  getLetterReplyRecipientAccount,
  getLetterSenderDisplayName,
  hasLetterDecisionCard,
  letterNeedsAnswer,
} from '../lib/lettersRules';
import { CERRIA_CITY_NAME } from '../lib/cerriaBrand';
import {
  formatShortSolanaAddress,
  getSolscanTxUrl,
  isValidSolanaAddress,
} from '../lib/solanaConfig';
import {
  mergeRealtimeSocialChatMessage,
  resolveBubbleStyle,
} from '../game/cerriaRemotePresenceSync';
import {
  PUBLIC_CHAT_HISTORY_TTL_MS,
  isPublicChatMessageActive,
} from '../lib/worldChatFeedHelper';
import { RoleBadgeCircle } from './RoleBadgeCircle';
import {
  getPlayerRoleBadgeSpec,
  type PlayerRoleBadgeId,
} from '../game/cerriaProfileIdentity';
import {
  DEFAULT_GRAPHICS_QUALITY,
  GRAPHICS_QUALITY_OPTIONS,
  type GraphicsQualityPreset,
} from '../game/cerriaGraphicsSettings';
import {
  APARTMENT_VISIT_PERMISSION_OPTIONS,
  canSendPrivateMessageTo,
  DEFAULT_PLAYER_PRIVACY_SETTINGS,
  isPlayerBlocked,
  normalizePlayerPrivacyKey,
  PRIVATE_MESSAGE_PERMISSION_OPTIONS,
  type ApartmentVisitPermission,
  type PlayerPrivacySettings,
  type PrivateMessagePermission,
} from '../game/cerriaPrivacySettings';
import {
  canShowAddFriendAction,
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  extractPendingIncomingFriendRequests,
  hasPendingOutgoingFriendRequest,
  isFollowingPlayer,
  isFriendWith,
  type IncomingFriendRequestItem,
  type PlayerSocialGraph,
} from '../game/cerriaSocialGraph';
import {
  resolveProfileDockActions,
  resolvePublicChatSenderAction,
} from '../game/publicChatNameTap';

export interface NearbyEntityUser {
  id: number | string;
  nearAccountId?: string;
  name: string;
  distance: number;
  isNpc?: boolean;
  isMerchant?: boolean;
  merchantLocation?: 'lobby_cafe' | 'beach_house' | 'central_plaza';
  gender?: 'male' | 'female';
  isSelf?: boolean;
  team?: 'red' | 'blue';
  status?: string;
  roleBadge?: PlayerRoleBadgeId;
  buildingProject?: string;
  socialX?: string;
  socialGithub?: string;
  socialWebsite?: string;
  appearOnline?: boolean;
  allowFriendRequests?: boolean;
  privateMessages?: PrivateMessagePermission;
  apartmentVisits?: ApartmentVisitPermission;
  showWalletAddressOnProfile?: boolean;
  showThingsOnProfile?: boolean;
  scooterKind?: 'electric_scooter_bike' | 'push_kick_scooter' | null;
  ridingDriverSessionId?: string | null;
}

export interface ChatMessage {
  id: string;
  clientMsgId?: string;
  senderId?: string;
  senderName: string;
  recipientId?: string;
  recipientName?: string;
  isSelf?: boolean;
  text: string;
  timestamp: string;
  createdAtMs?: number;
  bubbleBgColor?: string;
  bubbleTextColor?: string;
  type: 'public' | 'private';
}

interface SocialChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerName: string;
  playerUid?: string | null;
  onChangePlayerName?: (newName: string) => void;
  nearbyUsers: NearbyEntityUser[];
  selectedPrivateUser: NearbyEntityUser | null;
  onSelectPrivateUser: (user: NearbyEntityUser | null) => void;
  chatMessages: ChatMessage[];
  onSendPublicChat: (text: string) => void;
  onSendPrivateChat: (recipient: NearbyEntityUser, text: string) => void;
  playerBubbleBgColor?: string;
  playerBubbleTextColor?: string;
  onChangeBubbleBgColor?: (hex: string) => void;
  onChangeBubbleTextColor?: (hex: string) => void;
  isMuted?: boolean;
  audioVolumePct?: number;
  onToggleAudio?: () => void;
  onChangeVolumePct?: (pct: number) => void;
  graphicsQuality?: GraphicsQualityPreset;
  onChangeGraphicsQuality?: (preset: GraphicsQualityPreset) => void;
  privacySettings?: PlayerPrivacySettings;
  onUpdatePrivacySettings?: (patch: Partial<PlayerPrivacySettings>) => void;
  onUnblockPlayer?: (targetIdOrName: string) => void;
  connectedAccountEmail?: string;
  onLogOut?: () => void;
  unreadPrivateCount?: number;
  onClearUnreadPrivate?: () => void;
  kaiRawFishCount?: number;
  kaiHasMet?: boolean;
  onCallKai?: () => void;
  onMeetKai?: () => void;
  embeddedInPhone?: boolean;
  initialTab?: SocialChatSubTab;
  lockedTab?: SocialChatSubTab;
  onSwitchPhoneApp?: (app: 'contacts' | 'messages') => void;
  onUnreadLettersCountChange?: (count: number) => void;
  onLettersLoaded?: (letters: CerriaLetter[]) => void;
  onAcceptTradeOfferLetter?: (letter: CerriaLetter) => Promise<boolean> | boolean;
  onAcceptFriendRequestLetter?: (letter: CerriaLetter) => Promise<boolean> | boolean;
  socialGraph?: PlayerSocialGraph;
  pendingIncomingFriendRequests?: IncomingFriendRequestItem[];
  respondingFriendRequestAccount?: string | null;
  onRespondIncomingFriendRequest?: (
    req: IncomingFriendRequestItem,
    decision: 'accepted' | 'declined',
  ) => Promise<boolean> | boolean;
  onSendFriendRequest?: (
    user: NearbyEntityUser,
  ) => Promise<{ ok: boolean; reason?: string }> | { ok: boolean; reason?: string };
  onRemoveFriend?: (targetIdOrName: string) => void;
  onToggleFollowPlayer?: (user: NearbyEntityUser) => void;
  onOpenPlayerProfile?: (user: NearbyEntityUser) => void;
  npcClosenessStore?: NpcClosenessStore;
  onCallNpcForJob?: (kind: CitizenJobKind) => void;
}

export type SocialChatSubTab = 'online' | 'public' | 'private' | 'letters' | 'kai' | 'settings';

export const BUBBLE_COLOR_SWATCHES: { bg: string; text: string; label: string }[] = [
  { bg: '#ffffff', text: '#0f172a', label: 'Pure White' },
  { bg: '#fef08a', text: '#0f172a', label: 'Sunny Yellow' },
  { bg: '#bae6fd', text: '#0f172a', label: 'Sky Blue' },
  { bg: '#bbf7d0', text: '#0f172a', label: 'Mint Green' },
  { bg: '#fbcfe8', text: '#0f172a', label: 'Candy Pink' },
  { bg: '#0f172a', text: '#f8fafc', label: 'Midnight Dark' },
];

const KNOWN_NPC_NAMES = new Set(['hana', 'kai', 'merchant hana', 'merchant kai']);

export function simplifyDisplayName(rawName: string): string {
  const cleaned = (rawName || '').replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim();
  const parts = cleaned.split(/\s*[—–-]\s*/);
  return (parts[0] || cleaned).trim();
}

export function isRealHumanWhisperTarget(
  user: NearbyEntityUser | null | undefined,
  localPlayerName?: string,
  localPlayerUid?: string | null,
): user is NearbyEntityUser {
  if (!user) return false;
  if (user.isNpc || user.isSelf) return false;
  const idStr = String(user.id || '').trim().toLowerCase();
  if (!idStr || idStr === '0' || idStr.startsWith('npc')) return false;

  const cleanName = simplifyDisplayName(user.name).toLowerCase();
  if (!cleanName || KNOWN_NPC_NAMES.has(cleanName)) return false;
  if (cleanName === 'you' || cleanName === 'anda' || cleanName === 'kamu') return false;

  if (localPlayerUid && idStr === localPlayerUid.trim().toLowerCase()) {
    return false;
  }
  if (localPlayerName) {
    const cleanLocal = simplifyDisplayName(localPlayerName).toLowerCase();
    if (cleanLocal && cleanName === cleanLocal) {
      return false;
    }
  }
  return true;
}

export function filterRealHumanOnlinePlayers(
  nearbyUsers: NearbyEntityUser[],
  localPlayerName?: string,
  localPlayerUid?: string | null,
): NearbyEntityUser[] {
  const seenIds = new Set<string>();
  const result: NearbyEntityUser[] = [];
  for (const user of nearbyUsers) {
    if (user.appearOnline === false) continue;
    if (!isRealHumanWhisperTarget(user, localPlayerName, localPlayerUid)) continue;
    const key = String(user.id).toLowerCase();
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    result.push(user);
  }
  return result;
}

export function isOwnChatMessage(
  msg: ChatMessage,
  playerName: string,
  playerUid?: string | null,
): boolean {
  if (msg.isSelf) return true;
  if (
    playerUid &&
    msg.senderId &&
    msg.senderId.trim().toLowerCase() === playerUid.trim().toLowerCase()
  ) {
    return true;
  }
  const cleanSender = simplifyDisplayName(msg.senderName).toLowerCase();
  if (cleanSender === 'you' || cleanSender === 'anda' || cleanSender === 'kamu') {
    return true;
  }
  const cleanPlayer = simplifyDisplayName(playerName).toLowerCase();
  if (cleanPlayer && cleanSender === cleanPlayer) {
    return true;
  }
  return false;
}

export function deduplicateChatMessages(
  messages: ChatMessage[],
  playerName: string,
  playerUid?: string | null,
): ChatMessage[] {
  let result: ChatMessage[] = [];
  for (const rawMsg of messages) {
    if (!rawMsg || !rawMsg.id) continue;
    const merged = mergeRealtimeSocialChatMessage(result, rawMsg, {
      localPlayerName: playerName,
      localPlayerUid: playerUid,
      isOwnFn: (m) => isOwnChatMessage(m, playerName, playerUid),
      simplifyNameFn: simplifyDisplayName,
    });
    result = merged.nextMessages;
  }
  return result;
}

/**
 * Evaluates whether an incoming chat message should trigger a notification popup/badge:
 * - Strictly returns `true` ONLY for genuine incoming `private` (whisper) messages from another
 *   real human player addressed to the local player while that sender's private conversation
 *   is not actively open on screen.
 * - NEVER triggers for `public` chat messages, NPC/system messages, or the local player's own outgoing messages.
 */
export function shouldTriggerIncomingPrivateChatNotification(params: {
  msg?: ChatMessage;
  message?: ChatMessage;
  localPlayerName: string;
  localPlayerUid?: string | null;
  isSocialChatModalOpen: boolean;
  activeChatTab?: SocialChatSubTab;
  activeTab?: SocialChatSubTab;
  activePrivateUser?: NearbyEntityUser | null;
  selectedPrivateUser?: NearbyEntityUser | null;
}): boolean {
  const msg = params.msg ?? params.message;
  const { localPlayerName, localPlayerUid, isSocialChatModalOpen } = params;
  const activeChatTab = params.activeChatTab ?? params.activeTab;
  const activePrivateUser = params.activePrivateUser ?? params.selectedPrivateUser;
  if (!msg || msg.type !== 'private') return false;
  if (!msg.text || !msg.text.trim()) return false;
  if (isOwnChatMessage(msg, localPlayerName, localPlayerUid)) return false;

  const cleanSender = simplifyDisplayName(msg.senderName).toLowerCase();
  if (!cleanSender || KNOWN_NPC_NAMES.has(cleanSender) || cleanSender === 'system') {
    return false;
  }
  const senderIdStr = String(msg.senderId || '').trim().toLowerCase();
  if (senderIdStr.startsWith('npc')) return false;

  // Verify the whisper is addressed to the local player if recipient metadata is present
  const cleanRecipientName = simplifyDisplayName(msg.recipientName || '').toLowerCase();
  const recipientIdStr = String(msg.recipientId || '').trim().toLowerCase();
  const cleanLocalName = simplifyDisplayName(localPlayerName).toLowerCase();
  const cleanLocalUid = String(localPlayerUid || '').trim().toLowerCase();

  if (recipientIdStr || cleanRecipientName) {
    const matchesUid = Boolean(cleanLocalUid && recipientIdStr && recipientIdStr === cleanLocalUid);
    const matchesName = Boolean(
      cleanRecipientName &&
        (cleanRecipientName === cleanLocalName ||
          cleanRecipientName === 'you' ||
          cleanRecipientName === 'anda' ||
          cleanRecipientName === 'kamu'),
    );
    if (!matchesUid && !matchesName) {
      return false;
    }
  }

  // Suppress notification if the user already has SocialChatModal open to this sender's PRIVATE thread
  if (isSocialChatModalOpen && (activeChatTab === 'private' || !activeChatTab) && activePrivateUser) {
    const openPeerName = simplifyDisplayName(activePrivateUser.name).toLowerCase();
    const openPeerId = String(activePrivateUser.id || '').trim().toLowerCase();
    if (
      (senderIdStr && openPeerId && senderIdStr === openPeerId) ||
      (cleanSender && openPeerName && cleanSender === openPeerName)
    ) {
      return false;
    }
  }

  return true;
}

export const SocialChatModal: React.FC<SocialChatModalProps> = ({
  isOpen,
  onClose,
  playerName,
  playerUid,
  nearbyUsers,
  selectedPrivateUser,
  onSelectPrivateUser,
  chatMessages,
  onSendPublicChat: _onSendPublicChat,
  onSendPrivateChat: _onSendPrivateChat,
  playerBubbleBgColor = '#ffffff',
  playerBubbleTextColor = '#0f172a',
  onChangeBubbleBgColor: _onChangeBubbleBgColor,
  onChangeBubbleTextColor: _onChangeBubbleTextColor,
  isMuted = false,
  audioVolumePct = 80,
  onToggleAudio,
  onChangeVolumePct,
  graphicsQuality = DEFAULT_GRAPHICS_QUALITY,
  onChangeGraphicsQuality,
  privacySettings = DEFAULT_PLAYER_PRIVACY_SETTINGS,
  onUpdatePrivacySettings,
  onUnblockPlayer,
  connectedAccountEmail = '',
  onLogOut,
  unreadPrivateCount = 0,
  onClearUnreadPrivate,
  kaiRawFishCount = 0,
  kaiHasMet: _kaiHasMet = false,
  onCallKai,
  onMeetKai,
  embeddedInPhone = false,
  initialTab,
  lockedTab,
  onSwitchPhoneApp,
  onUnreadLettersCountChange,
  onLettersLoaded,
  onAcceptTradeOfferLetter,
  onAcceptFriendRequestLetter,
  socialGraph = DEFAULT_PLAYER_SOCIAL_GRAPH,
  pendingIncomingFriendRequests: pendingIncomingFriendRequestsProp,
  respondingFriendRequestAccount = null,
  onRespondIncomingFriendRequest,
  onSendFriendRequest,
  onRemoveFriend,
  onToggleFollowPlayer,
  onOpenPlayerProfile,
  npcClosenessStore,
  onCallNpcForJob,
}) => {
  useNpcPortraitVersion();
  const [activeTab, setActiveTab] = useState<SocialChatSubTab>(lockedTab ?? initialTab ?? 'public');
  const isInboxMergedMode = Boolean(
    embeddedInPhone && (lockedTab === 'private' || lockedTab === 'letters'),
  );
  const effectiveTab: SocialChatSubTab = isInboxMergedMode
    ? activeTab === 'letters'
      ? 'letters'
      : 'private'
    : (lockedTab ?? activeTab);
  const isStandaloneGlassChat = !embeddedInPhone;
  const isPhoneGlassMode = Boolean((embeddedInPhone && lockedTab) || isStandaloneGlassChat);
  const [letters, setLetters] = useState<CerriaLetter[]>([]);
  const [openLetter, setOpenLetter] = useState<CerriaLetter | null>(null);
  const [isReplyComposerOpen, setIsReplyComposerOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyStatus, setReplyStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [decisionBusyId, setDecisionBusyId] = useState<string | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);
  const [peopleSearchQuery, setPeopleSearchQuery] = useState<string>('');
  const [peopleSearchResults, setPeopleSearchResults] = useState<SearchedPlayerProfile[]>([]);
  const [isSearchingPeople, setIsSearchingPeople] = useState<boolean>(false);
  const [friendRequestStatusMsg, setFriendRequestStatusMsg] = useState<string | null>(null);
  const [publicChatProfileDockUser, setPublicChatProfileDockUser] =
    useState<NearbyEntityUser | null>(null);
  const [showPublicOnlinePeers, setShowPublicOnlinePeers] = useState(false);
  const [onlineSubView, setOnlineSubView] = useState<'friends' | 'requests' | 'npc_work'>(
    'friends',
  );
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'privacy'>('general');
  const isObsidianSettings = effectiveTab === 'settings';
  const effectiveNpcClosenessStore = useMemo(
    () => npcClosenessStore ?? createEmptyNpcClosenessStore(),
    [npcClosenessStore],
  );
  const npcWorkSummary = useMemo(
    () => buildSocialJobNetworkSummary(effectiveNpcClosenessStore),
    [effectiveNpcClosenessStore],
  );
  const metWorkContacts = useMemo(
    () => npcWorkSummary.contacts.filter((c) => c.hasMet),
    [npcWorkSummary.contacts],
  );
  const [lettersFilter, setLettersFilter] = useState<'all' | 'unread'>('all');
  // Official Letters exclude friend_request rows (which are routed cleanly to Online -> Requests)
  const officialLetters = useMemo(
    () => letters.filter((l) => l.kind !== 'friend_request'),
    [letters],
  );
  const filteredOfficialLetters = useMemo(
    () => (lettersFilter === 'unread' ? officialLetters.filter((l) => !l.isRead) : officialLetters),
    [officialLetters, lettersFilter],
  );
  const lettersUnreadCount = officialLetters.filter((l) => !l.isRead).length;
  const lettersNeedsAnswerCount = officialLetters.filter((l) => letterNeedsAnswer(l)).length;
  const effectivePendingIncomingRequests = useMemo(
    () =>
      pendingIncomingFriendRequestsProp ??
      extractPendingIncomingFriendRequests({
        letters,
        socialGraph,
        blockedPlayers: privacySettings.blockedPlayers,
      }),
    [pendingIncomingFriendRequestsProp, letters, socialGraph, privacySettings.blockedPlayers],
  );

  useEffect(() => {
    if (isOpen && (lockedTab || initialTab)) {
      setActiveTab(lockedTab ?? initialTab ?? 'public');
    }
  }, [isOpen, initialTab, lockedTab]);

  useEffect(() => {
    if (!isOpen) return;
    const account = (playerUid ?? '').trim();
    if (account.length < 2) return;
    let cancelled = false;
    void fetchLettersForAccount(account).then((rows) => {
      if (cancelled) return;
      const localReceipts = loadOrderReceiptsForAccount(account);
      const existingRefs = new Set<string>();
      for (const r of rows) {
        if (r.payload.orderNumber) existingRefs.add(r.payload.orderNumber);
        if (r.txHash) existingRefs.add(r.txHash);
        if (r.payload.technicalReference) existingRefs.add(r.payload.technicalReference);
      }
      const syntheticLocalLetters: CerriaLetter[] = localReceipts
        .filter((rec) => {
          if (existingRefs.has(rec.orderNumber)) return false;
          if (rec.technicalRef && existingRefs.has(rec.technicalRef)) return false;
          return true;
        })
        .map((rec) => {
          const safeItems = Array.isArray(rec.items) ? rec.items : [];
          const totalUnits = safeItems.reduce((s, i) => s + (Number(i?.quantity) || 1), 0);
          const firstItem = safeItems[0];
          const title =
            rec.items.length === 1 && firstItem
              ? `Order Receipt — ${firstItem.name}`
              : `Order Receipt — ${totalUnits} Items`;
          return {
            id: `local-receipt:${rec.orderNumber}`,
            recipientAccount: account,
            kind: 'certificate',
            title,
            payload: {
              documentType: 'boutique_receipt',
              orderNumber: rec.orderNumber,
              buyerName: rec.customerName,
              buyerAccount: account,
              sellerName: rec.storeName,
              storefrontLocation: rec.storeLocation,
              itemName: firstItem?.name || 'Cerria Order',
              itemId: firstItem?.itemId,
              assetKind: firstItem?.category || 'Boutique Order',
              priceAmount: rec.totalAmount,
              subtotalAmount: rec.subtotalAmount,
              serviceFeeAmount: rec.serviceFeeAmount,
              priceCurrency: rec.currency,
              paymentMethodLabel: rec.paymentMethodLabel,
              conversionNote: rec.conversionNote,
              receiptItems: rec.items,
              technicalReference: rec.technicalRef,
              explorerUrl: rec.explorerUrl,
            },
            txHash: rec.technicalRef || null,
            isRead: isLetterLocallyRead(`local-receipt:${rec.orderNumber}`),
            decisionState: null,
            createdAt: rec.createdAtIso,
          };
        });
      const merged = [...syntheticLocalLetters, ...rows].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
      setLetters(merged);
      onUnreadLettersCountChange?.(
        merged.filter((l) => !l.isRead && l.kind !== 'friend_request').length,
      );
      onLettersLoaded?.(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, playerUid, effectiveTab]);

  useEffect(() => {
    if (effectiveTab !== 'letters') setOpenLetter(null);
    if (effectiveTab !== 'public') setShowPublicOnlinePeers(false);
  }, [effectiveTab]);

  useEffect(() => {
    setIsReplyComposerOpen(false);
    setReplyDraft('');
    setReplyStatus('idle');
    setDecisionNotice(null);
  }, [openLetter?.id]);

  const handleOpenLetter = (letter: CerriaLetter) => {
    soundEngine.playUiClick();
    const opened: CerriaLetter = letter.isRead ? letter : { ...letter, isRead: true };
    setOpenLetter(opened);
    if (!letter.isRead) {
      setLetters((prev) => {
        const next = prev.map((l) => (l.id === letter.id ? { ...l, isRead: true } : l));
        const nextUnread = next.filter((l) => !l.isRead && l.kind !== 'friend_request');
        onUnreadLettersCountChange?.(nextUnread.length);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cerria-letters-read-updated', {
              detail: {
                unreadCount: nextUnread.length,
                latestUnread: nextUnread[0] ?? null,
              },
            }),
          );
        }
        return next;
      });
      void markLetterRead(letter.id);
    }
  };

  const handleLetterDecision = async (
    letter: CerriaLetter,
    decision: Exclude<CerriaLetterDecisionState, 'pending'>,
  ) => {
    if (!hasLetterDecisionCard(letter.kind) || decisionBusyId === letter.id) return;
    soundEngine.playUiClick();
    setDecisionBusyId(letter.id);
    setDecisionNotice(null);
    try {
      if (decision === 'accepted' && letter.kind === 'trade_offer') {
        if (!onAcceptTradeOfferLetter) {
          setDecisionNotice('This trade offer cannot be completed from here right now.');
          return;
        }
        const ok = await onAcceptTradeOfferLetter(letter);
        if (!ok) {
          setDecisionNotice('Trade was not completed. You can try again or decline.');
          return;
        }
      } else if (decision === 'accepted' && letter.kind === 'friend_request' && onAcceptFriendRequestLetter) {
        const ok = await onAcceptFriendRequestLetter(letter);
        if (!ok) {
          setDecisionNotice('Could not complete the friend request right now.');
          return;
        }
      }

      const saved = await updateLetterDecision(letter.id, decision, letter.payload);
      if (!saved) {
        setDecisionNotice('Could not save your answer right now. Please try again.');
        return;
      }

      const updatedPayload = {
        ...letter.payload,
        decisionState: decision,
        decisionUpdatedAt: new Date().toISOString(),
      };
      setLetters((prev) => {
        const next = prev.map((l) =>
          l.id === letter.id
            ? { ...l, isRead: true, decisionState: decision, payload: updatedPayload }
            : l,
        );
        onUnreadLettersCountChange?.(
          next.filter((l) => !l.isRead && l.kind !== 'friend_request').length,
        );
        return next;
      });
      setOpenLetter((prev) =>
        prev && prev.id === letter.id
          ? { ...prev, isRead: true, decisionState: decision, payload: updatedPayload }
          : prev,
      );
    } catch (err) {
      setDecisionNotice(
        err instanceof Error && err.message
          ? err.message
          : 'Could not complete your action right now. Please try again.',
      );
    } finally {
      setDecisionBusyId(null);
    }
  };

  const handleSendLetterReply = async () => {
    if (!openLetter || !canReplyToLetter(openLetter)) return;
    const recipientAccount = getLetterReplyRecipientAccount(openLetter);
    const trimmedBody = replyDraft.trim();
    if (!recipientAccount || !trimmedBody) return;
    soundEngine.playUiClick();
    setReplyStatus('sending');
    const senderAccount = (playerUid ?? '').trim().toLowerCase() || undefined;
    try {
      const ok = await createLetterForAccount({
        recipientAccount,
        kind: 'message',
        title: formatReplySubject(openLetter.title),
        payload: {
          senderName: simplifyDisplayName(playerName) || 'Cerria Citizen',
          senderAccount,
          body: trimmedBody,
          replyToLetterId: openLetter.id,
          replyToSubject: openLetter.title,
        },
      });
      if (ok) {
        setReplyDraft('');
        setIsReplyComposerOpen(false);
        setReplyStatus('sent');
      } else {
        setReplyStatus('error');
      }
    } catch {
      setReplyStatus('error');
    }
  };
  const publicEndRef = useRef<HTMLDivElement | null>(null);
  const privateEndRef = useRef<HTMLDivElement | null>(null);

  const realHumanOnlinePeers = useMemo(
    () => filterRealHumanOnlinePlayers(nearbyUsers, playerName, playerUid),
    [nearbyUsers, playerName, playerUid],
  );

  // Debounced player search by name or Solana wallet (merges live peers + Supabase profiles)
  useEffect(() => {
    const q = peopleSearchQuery.trim();
    if (!isOpen || (effectiveTab !== 'online' && effectiveTab !== 'private') || q.length < 1) {
      setPeopleSearchResults([]);
      setIsSearchingPeople(false);
      return;
    }
    let cancelled = false;
    setIsSearchingPeople(true);
    const timer = window.setTimeout(() => {
      void searchPlayerProfiles(q, 15).then((rows) => {
        if (!cancelled) {
          setPeopleSearchResults(rows);
          setIsSearchingPeople(false);
        }
      });
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [peopleSearchQuery, isOpen, effectiveTab]);

  const mergedPeopleSearchMatches = useMemo((): NearbyEntityUser[] => {
    const q = peopleSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const selfKey = normalizePlayerPrivacyKey(playerUid);
    const selfNameKey = normalizePlayerPrivacyKey(playerName);
    const byKey = new Map<string, NearbyEntityUser>();

    for (const peer of realHumanOnlinePeers) {
      const peerId = String(peer.nearAccountId || peer.id || '').toLowerCase();
      const peerName = simplifyDisplayName(peer.name).toLowerCase();
      if (peerName.includes(q) || peerId.includes(q)) {
        byKey.set(peerId || peerName, peer);
      }
    }

    for (const profile of peopleSearchResults) {
      const acc = normalizePlayerPrivacyKey(profile.nearAccountId);
      const disp = normalizePlayerPrivacyKey(profile.displayName);
      if (!acc || (selfKey && acc === selfKey) || (selfNameKey && disp === selfNameKey && !selfKey)) {
        continue;
      }
      if (!byKey.has(acc)) {
        byKey.set(acc, {
          id: profile.nearAccountId,
          nearAccountId: profile.nearAccountId,
          name: profile.displayName,
          distance: 999,
          isNpc: false,
          roleBadge: profile.roleBadge,
          buildingProject: profile.buildingProject,
          socialX: profile.socialX,
          socialGithub: profile.socialGithub,
          socialWebsite: profile.socialWebsite,
          allowFriendRequests: profile.allowFriendRequests,
          privateMessages: profile.privateMessages,
          apartmentVisits: profile.apartmentVisits,
          showWalletAddressOnProfile: profile.showWalletAddressOnProfile,
          showThingsOnProfile: profile.showThingsOnProfile,
        });
      }
    }
    return Array.from(byKey.values());
  }, [peopleSearchQuery, realHumanOnlinePeers, peopleSearchResults, playerUid, playerName]);

  const triggerSendFriendRequest = async (target: NearbyEntityUser) => {
    if (!onSendFriendRequest) return;
    soundEngine.playUiClick();
    setFriendRequestStatusMsg(null);
    const res = await onSendFriendRequest(target);
    if (!res.ok && res.reason) {
      setFriendRequestStatusMsg(res.reason);
    }
  };

  const renderPeopleSearchBox = () => (
    <div className="mb-2.5 space-y-1.5 shrink-0">
      <div
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
          isPhoneGlassMode
            ? 'bg-[#0a0e12] border-white/[0.09] text-white focus-within:border-[#5cce14]/50'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <Search
          className={`w-3.5 h-3.5 shrink-0 ${isPhoneGlassMode ? 'text-white/45' : 'text-slate-400'}`}
          aria-hidden="true"
        />
        <input
          type="text"
          data-people-search-input="true"
          value={peopleSearchQuery}
          onChange={(e) => {
            setPeopleSearchQuery(e.target.value);
            setFriendRequestStatusMsg(null);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder="Search by player name or handle..."
          className={`flex-1 min-w-0 bg-transparent text-[11.5px] font-medium focus:outline-none ${
            isPhoneGlassMode ? 'text-white placeholder:text-white/35' : 'text-slate-900 placeholder:text-slate-400'
          }`}
        />
        {peopleSearchQuery && (
          <button
            type="button"
            onClick={() => {
              setPeopleSearchQuery('');
              setFriendRequestStatusMsg(null);
            }}
            aria-label="Clear search"
            className={`p-0.5 rounded-full cursor-pointer ${
              isPhoneGlassMode ? 'text-white/50 hover:text-white' : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>

      {friendRequestStatusMsg && (
        <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10.5px] font-medium">
          {friendRequestStatusMsg}
        </div>
      )}

      {peopleSearchQuery.trim().length > 0 && (
        <div
          data-people-search-results="true"
          className={`rounded-xl border p-2 space-y-1.5 max-h-48 overflow-y-auto ${
            isPhoneGlassMode
              ? 'bg-[#13191f] border-white/[0.09]'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between px-1">
            <span
              className={`text-[10px] font-semibold tracking-wide ${
                isPhoneGlassMode ? 'text-white/50' : 'text-slate-500'
              }`}
            >
              Search results
            </span>
            {isSearchingPeople && (
              <span className={`text-[10px] ${isPhoneGlassMode ? 'text-white/45' : 'text-slate-400'}`}>
                Searching...
              </span>
            )}
          </div>
          {mergedPeopleSearchMatches.length === 0 && !isSearchingPeople ? (
            <div
              className={`px-2 py-2 text-[11px] text-center ${
                isPhoneGlassMode ? 'text-white/50' : 'text-slate-500'
              }`}
            >
              No players found matching &ldquo;{peopleSearchQuery.trim()}&rdquo;.
            </div>
          ) : (
            mergedPeopleSearchMatches.map((match) => {
              const matchId = match.nearAccountId || match.id;
              const matchCleanName = simplifyDisplayName(match.name);
              const isBlocked = isPlayerBlocked(privacySettings.blockedPlayers, matchId, matchCleanName);
              const isFriend = isFriendWith(socialGraph, matchId, matchCleanName);
              const isFollowing = isFollowingPlayer(socialGraph, matchId, matchCleanName);
              const isPending = hasPendingOutgoingFriendRequest(socialGraph, matchId, matchCleanName);
              const canAddFriend = canShowAddFriendAction({
                isSelf: match.isSelf,
                isNpc: match.isNpc,
                isBlocked,
                isFriend,
                allowFriendRequests: match.allowFriendRequests,
              });
              return (
                <div
                  key={String(matchId)}
                  data-people-search-row={String(matchId)}
                  className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                    isPhoneGlassMode
                      ? 'bg-[#0a0e12] border-white/[0.08] text-white'
                      : 'bg-white border-slate-200/80 text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenPlayerProfile) {
                        soundEngine.playUiClick();
                        onOpenPlayerProfile(match);
                      }
                    }}
                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    <RoleBadgeCircle roleId={match.roleBadge} size="xs" />
                    <div className="min-w-0">
                      <div
                        className={`text-[11.5px] font-semibold truncate flex items-center gap-1.5 ${
                          isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        <span className="truncate">{matchCleanName}</span>
                        {isFriend && (
                          <span className="text-[9.5px] font-semibold text-[#5cce14] shrink-0">
                            · Friend
                          </span>
                        )}
                      </div>
                      {match.showWalletAddressOnProfile !== false && match.nearAccountId && (
                        <div
                          className={`text-[10px] font-mono truncate ${
                            isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                          }`}
                        >
                          {match.nearAccountId}
                        </div>
                      )}
                      {match.buildingProject && (
                        <div
                          className={`text-[10px] truncate ${
                            isPhoneGlassMode ? 'text-white/60' : 'text-slate-600'
                          }`}
                        >
                          Building — {match.buildingProject}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {canAddFriend && onSendFriendRequest && (
                      <button
                        type="button"
                        data-search-add-friend-btn={String(matchId)}
                        disabled={isPending}
                        onClick={() => void triggerSendFriendRequest(match)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                          isPending
                            ? 'bg-white/[0.08] text-white/45 cursor-default'
                            : 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] cursor-pointer'
                        }`}
                      >
                        {isPending ? 'Sent' : 'Add'}
                      </button>
                    )}
                    {!isBlocked && onToggleFollowPlayer && (
                      <button
                        type="button"
                        data-search-follow-btn={String(matchId)}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onToggleFollowPlayer(match);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                          isFollowing
                            ? 'bg-[#19212a] text-[#5cce14] border-[#5cce14]/45'
                            : isPhoneGlassMode
                              ? 'bg-[#1a222b] hover:bg-[#232d39] text-white/80 border-white/[0.10]'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  const validSelectedPrivateUser = useMemo(
    () =>
      isRealHumanWhisperTarget(selectedPrivateUser, playerName, playerUid)
        ? selectedPrivateUser
        : null,
    [selectedPrivateUser, playerName, playerUid],
  );

  const normalizedMessages = useMemo(
    () => deduplicateChatMessages(chatMessages, playerName, playerUid),
    [chatMessages, playerName, playerUid],
  );

  const prevPrivatePeerKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const nextPeerKey = validSelectedPrivateUser
      ? String(
          validSelectedPrivateUser.nearAccountId ||
            validSelectedPrivateUser.id ||
            validSelectedPrivateUser.name,
        )
      : null;
    const didPeerChange = nextPeerKey !== null && nextPeerKey !== prevPrivatePeerKeyRef.current;
    prevPrivatePeerKeyRef.current = nextPeerKey;

    if (selectedPrivateUser && !isRealHumanWhisperTarget(selectedPrivateUser, playerName, playerUid)) {
      onSelectPrivateUser(null);
    } else if (
      validSelectedPrivateUser &&
      isOpen &&
      (!lockedTab || (isInboxMergedMode && didPeerChange))
    ) {
      setActiveTab('private');
      onClearUnreadPrivate?.();
    }
  }, [
    selectedPrivateUser,
    validSelectedPrivateUser,
    isOpen,
    lockedTab,
    isInboxMergedMode,
    playerName,
    playerUid,
    onSelectPrivateUser,
    onClearUnreadPrivate,
  ]);

  useEffect(() => {
    if (isOpen && effectiveTab === 'private') {
      onClearUnreadPrivate?.();
    }
  }, [isOpen, effectiveTab, onClearUnreadPrivate]);

  useEffect(() => {
    if (isOpen) {
      publicEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      privateEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [normalizedMessages.length, isOpen, effectiveTab]);

  const [publicExpiryNowMs, setPublicExpiryNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setPublicExpiryNowMs(Date.now());
  }, [normalizedMessages, isOpen, effectiveTab]);

  const publicMessages = useMemo(
    () =>
      normalizedMessages.filter(
        (m) => m.type === 'public' && isPublicChatMessageActive(m, publicExpiryNowMs),
      ),
    [normalizedMessages, publicExpiryNowMs],
  );

  useEffect(() => {
    if (publicMessages.length === 0) return;
    const oldestMs = publicMessages.reduce(
      (min, m) => Math.min(min, m.createdAtMs ?? publicExpiryNowMs),
      publicMessages[0].createdAtMs ?? publicExpiryNowMs,
    );
    const msUntilNextExpiry = Math.max(
      1000,
      oldestMs + PUBLIC_CHAT_HISTORY_TTL_MS - Date.now() + 50,
    );
    const timer = window.setTimeout(() => {
      setPublicExpiryNowMs(Date.now());
    }, msUntilNextExpiry);
    return () => window.clearTimeout(timer);
  }, [publicMessages, publicExpiryNowMs]);

  const privateMessages = useMemo(() => {
    if (!validSelectedPrivateUser) return [];
    const targetCleanName = simplifyDisplayName(validSelectedPrivateUser.name).toLowerCase();
    const targetIdStr = String(validSelectedPrivateUser.id).toLowerCase();

    return normalizedMessages.filter((m) => {
      if (m.type !== 'private') return false;
      if (m.isSelf) {
        if (m.recipientId && String(m.recipientId).toLowerCase() === targetIdStr) return true;
        return simplifyDisplayName(m.recipientName || '').toLowerCase() === targetCleanName;
      }
      if (m.senderId && String(m.senderId).toLowerCase() === targetIdStr) return true;
      return simplifyDisplayName(m.senderName).toLowerCase() === targetCleanName;
    });
  }, [normalizedMessages, validSelectedPrivateUser]);

  const privateConversationThreads = useMemo(() => {
    interface ThreadSummary {
      key: string;
      targetUser: NearbyEntityUser;
      onlineMatch: NearbyEntityUser | undefined;
      lastText: string;
      lastTimestamp: string;
      lastIsSelf: boolean;
      lastOrder: number;
      messageCount: number;
    }
    const byPeerKey = new Map<string, ThreadSummary>();
    normalizedMessages.forEach((m, idx) => {
      if (m.type !== 'private') return;
      const peerIdRaw = m.isSelf ? (m.recipientId ?? '') : (m.senderId ?? '');
      const peerNameRaw = m.isSelf ? (m.recipientName ?? '') : m.senderName;
      const cleanName = simplifyDisplayName(peerNameRaw || peerIdRaw).trim();
      const normalizedId = normalizePlayerPrivacyKey(peerIdRaw);
      const normalizedName = normalizePlayerPrivacyKey(cleanName);
      const key = normalizedId || normalizedName;
      if (!key) return;

      const onlineMatch = realHumanOnlinePeers.find(
        (p) =>
          (normalizedId &&
            (normalizePlayerPrivacyKey(p.nearAccountId || p.id) === normalizedId ||
              normalizePlayerPrivacyKey(String(p.id)) === normalizedId)) ||
          (normalizedName &&
            normalizePlayerPrivacyKey(simplifyDisplayName(p.name)) === normalizedName),
      );
      const friendMatch = socialGraph.friends.find(
        (f) =>
          (normalizedId && normalizePlayerPrivacyKey(f.id) === normalizedId) ||
          (normalizedName && normalizePlayerPrivacyKey(f.name) === normalizedName),
      );

      const resolvedUser: NearbyEntityUser = onlineMatch ?? {
        id: peerIdRaw || friendMatch?.id || cleanName,
        nearAccountId:
          (peerIdRaw && peerIdRaw.includes('.') ? peerIdRaw : undefined) ??
          friendMatch?.id,
        name: cleanName || friendMatch?.name || peerIdRaw || 'Player',
        distance: 999,
        isNpc: false,
        roleBadge: friendMatch?.roleBadge,
        buildingProject: friendMatch?.buildingProject,
      };

      const prev = byPeerKey.get(key);
      byPeerKey.set(key, {
        key,
        targetUser: onlineMatch ?? prev?.targetUser ?? resolvedUser,
        onlineMatch: onlineMatch ?? prev?.onlineMatch,
        lastText: m.text,
        lastTimestamp: m.timestamp,
        lastIsSelf: Boolean(m.isSelf),
        lastOrder: m.createdAtMs ?? idx,
        messageCount: (prev?.messageCount ?? 0) + 1,
      });
    });
    return Array.from(byPeerKey.values()).sort((a, b) => b.lastOrder - a.lastOrder);
  }, [normalizedMessages, realHumanOnlinePeers, socialGraph.friends]);

  if (embeddedInPhone && !isOpen) {
    return null;
  }

  const lockedHeaderMeta: Record<
    SocialChatSubTab,
    { title: string; subtitle: string; icon: React.ReactNode; badgeBg: string }
  > = {
    online: {
      title: 'Contacts',
      subtitle: 'Friends, requests & NPCs',
      icon: <Users className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-lime-400 to-emerald-500',
    },
    public: {
      title: 'Public Chat',
      subtitle: 'All citizens · 1h rolling',
      icon: <Globe className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-rose-400 to-pink-600',
    },
    private: {
      title: validSelectedPrivateUser
        ? simplifyDisplayName(validSelectedPrivateUser.name)
        : 'Inbox',
      subtitle: validSelectedPrivateUser ? 'Private Whisper' : 'Messages & Letters',
      icon: <MessageCircle className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-sky-400 to-blue-500',
    },
    letters: {
      title: 'Inbox',
      subtitle: 'Official city mail',
      icon: <Mail className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-amber-400 to-orange-500',
    },
    settings: {
      title: 'Settings',
      subtitle: 'Graphics, audio & privacy',
      icon: <Settings className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-slate-500 to-zinc-700',
    },
    kai: {
      title: 'Kai',
      subtitle: 'East Beach fish merchant',
      icon: <MessageCircle className="w-4 h-4 text-[#5cce14] stroke-[2.2]" aria-hidden="true" />,
      badgeBg: 'from-sky-500 to-teal-400',
    },
  };

  const resolvePeerPortraitUrl = (peer: NearbyEntityUser): string => {
    const npcCid = resolveNpcCitizenIdFromEntity(peer);
    if (npcCid) return resolveNpcPhotoUrl(npcCid, 'avatar');
    const onlineLookup = realHumanOnlinePeers.find(
      (p) =>
        normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
          normalizePlayerPrivacyKey(peer.nearAccountId || String(peer.id)) ||
        normalizePlayerPrivacyKey(simplifyDisplayName(p.name)) ===
          normalizePlayerPrivacyKey(simplifyDisplayName(peer.name)),
    );
    const resolvedGender = peer.gender ?? onlineLookup?.gender;
    const isFemale =
      resolvedGender === 'female' ||
      simplifyDisplayName(peer.name).toLowerCase().includes('nadia') ||
      simplifyDisplayName(peer.name).toLowerCase().includes('hana');
    return resolveDefaultPlayerPhotoUrl(isFemale ? 'female' : 'male', 'avatar');
  };

  const activeStandaloneHeaderMeta = lockedHeaderMeta[effectiveTab];
  const standalonePeerPortraitUrl = validSelectedPrivateUser
    ? resolvePeerPortraitUrl(validSelectedPrivateUser)
    : null;
  const isSelectedPrivatePeerOnline = Boolean(
    validSelectedPrivateUser &&
      realHumanOnlinePeers.some(
        (p) =>
          normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
            normalizePlayerPrivacyKey(
              validSelectedPrivateUser.nearAccountId || String(validSelectedPrivateUser.id),
            ) ||
          normalizePlayerPrivacyKey(simplifyDisplayName(p.name)) ===
            normalizePlayerPrivacyKey(simplifyDisplayName(validSelectedPrivateUser.name)),
      ),
  );

  const innerPanel = (
      <div
        className={
          isObsidianSettings || isPhoneGlassMode
            ? embeddedInPhone
              ? 'relative w-full h-full bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] flex flex-col overflow-hidden'
              : 'relative h-full rounded-[28px] bg-[#0d1217] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-[#dfe5ec] flex flex-col overflow-hidden'
            : embeddedInPhone
              ? 'relative w-full h-full bg-white text-slate-900 flex flex-col overflow-hidden'
              : 'relative h-full rounded-[28px] bg-white/96 backdrop-blur-2xl border border-white/80 shadow-[0_24px_64px_rgba(15,23,42,0.28)] text-slate-900 flex flex-col overflow-hidden'
        }
      >
        {/* TOP BAR: Unified dark glass header with Close X for standalone player chat, or locked app header in Smartphone OS */}
        {isStandaloneGlassChat ? (
          <>
            <div className="shrink-0 flex items-center justify-between text-[10.5px] font-medium px-4 pt-3 pb-1.5 text-white/90">
              <div className="flex items-center gap-1.5">
                <Wifi className="w-3 h-3 text-white/85" aria-hidden="true" />
                <span className="tracking-wide font-semibold">CERRIA OS</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close Chat"
                title="Close"
                className="w-6 h-6 rounded-full flex items-center justify-center border bg-white/12 hover:bg-rose-500/35 border-white/20 text-white/90 hover:text-white cursor-pointer active:scale-90 transition-all shrink-0"
              >
                <X className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2.5 border-b border-white/12 bg-transparent px-3.5 py-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {effectiveTab === 'private' && standalonePeerPortraitUrl ? (
                  <img
                    src={standalonePeerPortraitUrl}
                    alt={activeStandaloneHeaderMeta.title}
                    draggable={false}
                    className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/25 shrink-0"
                  />
                ) : (
                  <span
                    className={`w-7 h-7 rounded-xl bg-gradient-to-br ${activeStandaloneHeaderMeta.badgeBg} shadow-sm flex items-center justify-center shrink-0`}
                  >
                    {activeStandaloneHeaderMeta.icon}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight truncate">
                    {activeStandaloneHeaderMeta.title}
                  </div>
                  <div className="text-[10px] text-white/65 leading-tight truncate">
                    {activeStandaloneHeaderMeta.subtitle}
                  </div>
                </div>
              </div>
              {effectiveTab === 'private' && validSelectedPrivateUser && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0" />
              )}
              {effectiveTab === 'public' && (
                <button
                  type="button"
                  data-public-online-toggle="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowPublicOnlinePeers((prev) => !prev);
                  }}
                  className={`px-2.5 py-0.5 rounded-full border text-[9.5px] font-semibold cursor-pointer transition-colors shrink-0 ${
                    showPublicOnlinePeers
                      ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                      : 'bg-white/10 hover:bg-white/18 text-white/85 border-white/15'
                  }`}
                >
                  {realHumanOnlinePeers.length} online
                </button>
              )}
            </div>
          </>
        ) : isPhoneGlassMode && lockedTab ? (
          <div className="shrink-0 bg-[#13191f] border-b border-white/[0.08]">
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                {effectiveTab === 'private' && validSelectedPrivateUser && standalonePeerPortraitUrl ? (
                  <button
                    type="button"
                    data-private-header-profile-btn="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenPlayerProfile?.(validSelectedPrivateUser);
                    }}
                    title={`View ${simplifyDisplayName(validSelectedPrivateUser.name)}'s profile`}
                    className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                  >
                    <span className="relative shrink-0">
                      <img
                        src={standalonePeerPortraitUrl}
                        alt={lockedHeaderMeta[effectiveTab].title}
                        draggable={false}
                        className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/20 group-hover:ring-[#5cce14]/70 transition-all"
                      />
                      {isSelectedPrivatePeerOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#5cce14] ring-2 ring-[#13191f]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-white group-hover:text-[#5cce14] leading-tight truncate transition-colors">
                        {lockedHeaderMeta[effectiveTab].title}
                      </div>
                      <div className="text-[10px] text-white/50 leading-tight truncate mt-0.5">
                        {isSelectedPrivatePeerOnline ? 'Online · Tap for profile' : 'Private Whisper'}
                      </div>
                    </div>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 flex items-center justify-center">
                      {lockedHeaderMeta[effectiveTab].icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold tracking-tight text-white leading-tight truncate">
                        {lockedHeaderMeta[effectiveTab].title}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {effectiveTab === 'online' && effectivePendingIncomingRequests.length > 0 && (
                <button
                  type="button"
                  data-online-header-requests-pill="true"
                  onClick={() => {
                    soundEngine.playUiTabSwitch(1);
                    setOnlineSubView('requests');
                  }}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[10px] font-semibold cursor-pointer transition-colors shrink-0"
                >
                  {effectivePendingIncomingRequests.length} req
                </button>
              )}
              {effectiveTab === 'public' && (
                <button
                  type="button"
                  data-public-online-toggle="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowPublicOnlinePeers((prev) => !prev);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold font-mono tabular-nums cursor-pointer transition-colors shrink-0 ${
                    showPublicOnlinePeers
                      ? 'bg-[#4bcc00] text-[#081004] border-[#5cce14] font-bold'
                      : 'bg-[#0a0e12] hover:bg-[#19212a] text-white/80 border-white/[0.10]'
                  }`}
                >
                  {realHumanOnlinePeers.length} online
                </button>
              )}
              {!isInboxMergedMode && effectiveTab === 'letters' && lettersUnreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/35 text-rose-200 text-[10px] font-semibold shrink-0">
                  {lettersUnreadCount} new
                </span>
              )}
            </div>
            {isInboxMergedMode && (
              <div className="px-3 pb-2.5">
                <div
                  role="tablist"
                  aria-label="Inbox sections"
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveTab === 'private'}
                    data-inbox-subtab="private"
                    onClick={() => {
                      if (effectiveTab !== 'private') {
                        soundEngine.playUiTabSwitch(-1);
                        setActiveTab('private');
                      }
                      onClearUnreadPrivate?.();
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      effectiveTab === 'private'
                        ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                        : 'text-white/55 hover:text-white/85 border border-transparent'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Private</span>
                    {unreadPrivateCount > 0 && effectiveTab !== 'private' && (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold inline-flex items-center justify-center">
                        {unreadPrivateCount > 9 ? '9+' : unreadPrivateCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveTab === 'letters'}
                    data-inbox-subtab="letters"
                    onClick={() => {
                      if (effectiveTab !== 'letters') {
                        soundEngine.playUiTabSwitch(1);
                        setActiveTab('letters');
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      effectiveTab === 'letters'
                        ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                        : 'text-white/55 hover:text-white/85 border border-transparent'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Letters</span>
                    {lettersUnreadCount > 0 && (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold inline-flex items-center justify-center">
                        {lettersUnreadCount > 9 ? '9+' : lettersUnreadCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            className={`flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 shrink-0 ${
              embeddedInPhone ? 'px-3 py-2.5' : 'px-4 pt-3.5 pb-3'
            }`}
          >
            <div className={`flex items-center flex-wrap min-w-0 ${embeddedInPhone ? 'gap-1' : 'gap-1.5'}`}>
              {(
                [
                  { id: 'online', label: 'Contacts' },
                  { id: 'public', label: 'Public' },
                  { id: 'private', label: 'Private' },
                  { id: 'letters', label: 'Letters' },
                  { id: 'settings', label: 'Settings' },
                ] as { id: SocialChatSubTab; label: string }[]
              ).map((tab) => {
                const active = effectiveTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-social-tab={tab.id}
                    onClick={() => {
                      soundEngine.playUiTabSwitch(1);
                      setActiveTab(tab.id);
                      if (tab.id === 'private') {
                        onClearUnreadPrivate?.();
                      }
                    }}
                    className={`relative rounded-full font-semibold cursor-pointer transition-[transform,background-color,color] duration-150 active:scale-[0.97] ${
                      embeddedInPhone ? 'px-2.5 py-1 text-[10.5px]' : 'px-3 py-1.5 text-[11px]'
                    } ${
                      active
                        ? 'bg-sky-500 text-white shadow-sm'
                        : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id === 'online' && effectivePendingIncomingRequests.length > 0 && (
                      <span
                        data-online-tab-requests-dot="true"
                        className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 ring-2 ring-white text-white text-[9px] font-bold flex items-center justify-center"
                      >
                        {effectivePendingIncomingRequests.length}
                      </span>
                    )}
                    {tab.id === 'private' && unreadPrivateCount > 0 && (
                      <span
                        data-private-tab-unread-dot="true"
                        className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 ring-2 ring-white text-white text-[9px] font-bold flex items-center justify-center"
                      >
                        {unreadPrivateCount}
                      </span>
                    )}
                    {tab.id === 'letters' && lettersUnreadCount > 0 && (
                      <span
                        data-letters-tab-unread-dot="true"
                        className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 ring-2 ring-white text-white text-[9px] font-bold flex items-center justify-center"
                      >
                        {lettersUnreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {!embeddedInPhone && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close Social Chat"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200/80 flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* SUB-TAB BODY CONTENT */}
        <div
          className={`relative flex-1 flex flex-col min-h-0 overflow-hidden ${
            isObsidianSettings || isPhoneGlassMode
              ? 'bg-[#0d1217] px-3 py-2.5'
              : `bg-[#f2f4f8] ${embeddedInPhone ? 'px-3 py-2.5' : 'px-3.5 py-3'}`
          }`}
        >
          {/* OPENED LETTER OVERLAY (white paper look belongs only inside an opened letter) */}
          {openLetter && effectiveTab === 'letters' && (() => {
            const senderName = getLetterSenderDisplayName(openLetter);
            const kindLabel = getLetterKindLabel(openLetter.kind);
            const decisionCopy = getLetterDecisionCopy(openLetter.kind);
            const replyAllowed = canReplyToLetter(openLetter);
            const replyRecipientAccount = getLetterReplyRecipientAccount(openLetter);
            const isDecisionBusy = decisionBusyId === openLetter.id;
            const bodyParagraphs = (openLetter.payload.body || '')
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean);
            const formattedDate = new Date(openLetter.createdAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });

            return (
              <div
                data-letter-reader="true"
                data-letter-certificate={openLetter.kind === 'certificate' ? 'true' : undefined}
                data-letter-kind={openLetter.kind}
                className={`absolute inset-0 z-20 flex flex-col px-3.5 pt-3 pb-6 overflow-y-auto ${
                  isPhoneGlassMode ? 'bg-[#0d1217]' : 'bg-[#fbfaf7]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenLetter(null);
                  }}
                  className={`self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer mb-3 transition-colors shrink-0 ${
                    isPhoneGlassMode
                      ? 'bg-[#1a222b] hover:bg-[#232d39] text-white border border-white/[0.10]'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/90 shadow-xs'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Letters</span>
                </button>

                {openLetter.kind === 'certificate' ? (
                  (() => {
                    const isTransferInvoice =
                      openLetter.payload?.documentType === 'respite_transfer_invoice';
                    const isBoutiqueReceipt =
                      openLetter.payload?.documentType === 'boutique_receipt' ||
                      (!isTransferInvoice &&
                        !openLetter.payload?.deedTokenId &&
                        openLetter.payload?.documentType !== 'ownership_deed' &&
                        !(openLetter.title || '').toLowerCase().includes('real estate'));
                    if (isBoutiqueReceipt) {
                      return (
                        <BoutiqueReceiptCard
                          receipt={buildOrderReceiptFromLetter(openLetter)}
                          compact
                        />
                      );
                    }
                    const transferNote = String(openLetter.payload.transferNote || '').trim();
                    const formatFriendlyHandle = (raw?: string | null): string => {
                      const clean = String(raw || '').trim();
                      if (!clean) return '';
                      if (isValidSolanaAddress(clean)) {
                        return formatShortSolanaAddress(clean, 5, 5);
                      }
                      const lower = clean.toLowerCase();
                      if (lower === 'cerria-city' || lower === 'cerria-treasury') {
                        return 'Cerria Treasury';
                      }
                      return clean;
                    };
                    if (isTransferInvoice) {
                      const transferCurrency = openLetter.payload.priceCurrency || 'SOL';
                      return (
                        <div
                          data-letter-paper="true"
                          className={`rounded-2xl border p-4 space-y-3 ${
                            isPhoneGlassMode
                              ? 'bg-[#141a22] border-white/[0.10] text-white'
                              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
                                isPhoneGlassMode ? 'text-emerald-300/90' : 'text-emerald-700'
                              }`}
                            >
                              Transfer Received
                            </span>
                            <span
                              className={`text-[10.5px] ${
                                isPhoneGlassMode ? 'text-white/45' : 'text-slate-400'
                              }`}
                            >
                              {formattedDate}
                            </span>
                          </div>

                          {typeof openLetter.payload.priceAmount === 'number' && (
                            <div className="py-1">
                              <div className="text-[22px] font-bold tracking-tight">
                                +{openLetter.payload.priceAmount.toLocaleString()}{' '}
                                <span
                                  className={`text-[13px] font-semibold ${
                                    isPhoneGlassMode ? 'text-white/60' : 'text-slate-500'
                                  }`}
                                >
                                  {transferCurrency}
                                </span>
                              </div>
                              <div
                                className={`text-[11px] mt-0.5 ${
                                  isPhoneGlassMode ? 'text-white/55' : 'text-slate-500'
                                }`}
                              >
                                From <strong className="font-semibold">{senderName}</strong>
                              </div>
                            </div>
                          )}

                          {transferNote && (
                            <div
                              className={`rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed break-words ${
                                isPhoneGlassMode
                                  ? 'bg-white/[0.04] border-white/[0.08] text-white/85'
                                  : 'bg-slate-50 border-slate-200/80 text-slate-700'
                              }`}
                            >
                              &ldquo;{transferNote}&rdquo;
                            </div>
                          )}

                          <div
                            className={`rounded-xl border px-3 py-2 space-y-1.5 text-[11px] ${
                              isPhoneGlassMode
                                ? 'bg-white/[0.03] border-white/[0.07]'
                                : 'bg-slate-50/70 border-slate-200/70'
                            }`}
                          >
                            {openLetter.payload.senderAccount && (
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={
                                    isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                                  }
                                >
                                  Sender
                                </span>
                                <span className="font-mono text-[10.5px] truncate max-w-[170px]">
                                  {formatFriendlyHandle(openLetter.payload.senderAccount)}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={
                                  isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                                }
                              >
                                Recipient
                              </span>
                              <span className="font-mono text-[10.5px] truncate max-w-[170px]">
                                {formatFriendlyHandle(
                                  openLetter.payload.buyerAccount || openLetter.recipientAccount,
                                )}
                              </span>
                            </div>
                            {openLetter.txHash && (
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                                <span
                                  className={
                                    isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                                  }
                                >
                                  Reference
                                </span>
                                <a
                                  href={getSolscanTxUrl(openLetter.txHash)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`inline-flex items-center gap-1 text-[10.5px] font-medium hover:underline ${
                                    isPhoneGlassMode ? 'text-sky-300' : 'text-slate-600'
                                  }`}
                                >
                                  View details ↗
                                </a>
                              </div>
                            )}
                          </div>

                          {replyAllowed && replyRecipientAccount && (
                            <div className="pt-1">
                              {!isReplyComposerOpen ? (
                                <div className="flex flex-col gap-1.5">
                                  <button
                                    type="button"
                                    data-letter-reply-open="true"
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      setReplyStatus('idle');
                                      setIsReplyComposerOpen(true);
                                    }}
                                    className={`w-full py-2 px-3 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors ${
                                      isPhoneGlassMode
                                        ? 'bg-white text-slate-900 hover:bg-slate-100'
                                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                                    }`}
                                  >
                                    Say Thanks to {senderName}
                                  </button>
                                  {replyStatus === 'sent' && (
                                    <span className="text-center text-[10.5px] font-semibold text-emerald-500">
                                      Reply sent to {senderName}.
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <textarea
                                    rows={2}
                                    value={replyDraft}
                                    onChange={(e) => setReplyDraft(e.target.value)}
                                    placeholder={`Write a quick note to ${senderName}...`}
                                    className={`w-full rounded-xl border focus:outline-none px-3 py-2 text-xs resize-none ${
                                      isPhoneGlassMode
                                        ? 'bg-white/[0.06] border-white/[0.12] text-white placeholder:text-white/35'
                                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                                    }`}
                                  />
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setIsReplyComposerOpen(false);
                                        setReplyStatus('idle');
                                      }}
                                      className={`px-3 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                                        isPhoneGlassMode
                                          ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white/80'
                                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={replyStatus === 'sending' || !replyDraft.trim()}
                                      data-letter-reply-send="true"
                                      onClick={() => void handleSendLetterReply()}
                                      className={`px-3.5 py-1 rounded-lg disabled:opacity-45 text-[10.5px] font-semibold cursor-pointer ${
                                        isPhoneGlassMode
                                          ? 'bg-white text-slate-900 hover:bg-slate-100'
                                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                                      }`}
                                    >
                                      {replyStatus === 'sending' ? 'Sending...' : 'Send'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return (
                  <div
                    data-letter-paper="true"
                    style={{
                      background: 'radial-gradient(circle at 50% 0%, #fffef9 0%, #faf3e2 100%)',
                      boxShadow: '0 12px 28px rgba(0,0,0,0.42)',
                    }}
                    className="rounded-[20px] p-2 border border-amber-300/80 text-slate-900"
                  >
                    <div className="rounded-[14px] border-2 border-amber-600/35 p-3.5 space-y-3">
                      {/* Header Crest */}
                      <div className="text-center border-b border-amber-800/15 pb-2.5">
                        <div className="text-[8.5px] font-extrabold uppercase tracking-[0.22em] text-amber-800/75">
                          {`${CERRIA_CITY_NAME} Land & Asset Registry`}
                        </div>
                        <div
                          className="text-[15px] font-black tracking-tight text-slate-900 mt-0.5"
                          style={{ fontFamily: 'Georgia, serif' }}
                        >
                          Certificate of Ownership
                        </div>
                        <div className="inline-flex items-center gap-1.5 mt-1 px-2 py-0.5 rounded-full bg-amber-100/90 border border-amber-300/80 text-[9.5px] font-mono font-bold text-amber-900">
                          {openLetter.payload.deedTokenId ? (
                            <span>
                              DEED #{String(openLetter.payload.deedTokenId).replace(/^.*-0*/, '')}
                            </span>
                          ) : openLetter.payload.tokenId ? (
                            <span>REF {openLetter.payload.tokenId}</span>
                          ) : (
                            <span>OFFICIAL DEED</span>
                          )}
                          <span>·</span>
                          <span>{formattedDate}</span>
                        </div>
                      </div>

                      {/* Structured Official Deed Ledger */}
                        <div className="rounded-xl bg-white/85 border border-stone-200/90 px-3 py-2.5 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-stone-500 font-medium">Property / Asset</span>
                            <span className="font-extrabold text-slate-900 text-right">
                              {openLetter.payload.itemName || openLetter.title || 'Purchased Asset'}
                            </span>
                          </div>
                          <div className="border-t border-dashed border-stone-200" />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-stone-500 font-medium">Registered Owner</span>
                            <span className="font-bold text-slate-800 text-right">
                              {openLetter.payload.buyerName ||
                                formatFriendlyHandle(openLetter.payload.buyerAccount) ||
                                'Owner'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-stone-500 font-medium">Issued By</span>
                            <span className="font-semibold text-slate-700 text-right">
                              {openLetter.payload.sellerName ||
                                formatFriendlyHandle(openLetter.payload.sellerAccount) ||
                                senderName}
                            </span>
                          </div>
                          {typeof openLetter.payload.priceAmount === 'number' && (
                            <>
                              <div className="border-t border-dashed border-stone-200" />
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-stone-600 font-bold uppercase text-[9.5px] tracking-wider">
                                  Amount Settled
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-violet-100 border border-violet-300 text-violet-900 font-mono font-black text-[11px]">
                                  {openLetter.payload.priceAmount}{' '}
                                  {openLetter.payload.priceCurrency || 'RESPITE'}
                                </span>
                              </div>
                            </>
                          )}
                        </div>

                      {/* Signature, Receipt Link & Embossed Gold Sakura Wax Seal */}
                      <div className="flex items-end justify-between gap-2 pt-0.5">
                        <div className="space-y-1 min-w-0">
                          <div
                            className="text-[12.5px] italic font-bold text-slate-800 leading-none"
                            style={{ fontFamily: 'Georgia, serif' }}
                          >
                            Hana · Cerria Registrar
                          </div>
                          <div className="w-28 border-t border-stone-400/70 pt-0.5 text-[8.5px] uppercase tracking-wider text-stone-500 font-semibold">
                            Verified Proof of Title
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {openLetter.txHash && (
                              <a
                                href={getSolscanTxUrl(openLetter.txHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[9.5px] font-semibold text-violet-700 hover:underline"
                              >
                                View on Solscan ↗
                              </a>
                            )}
                            {openLetter.payload.paymentTx && (
                              <a
                                href={getSolscanTxUrl(openLetter.payload.paymentTx)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[9.5px] font-semibold text-violet-700 hover:underline"
                              >
                                Payment Receipt ↗
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Embossed Gold Cerria Sakura Wax Seal */}
                        <svg
                          viewBox="0 0 96 96"
                          className="w-12 h-12 shrink-0"
                          style={{ filter: 'drop-shadow(0 3px 5px rgba(120,70,10,0.35))' }}
                          fill="none"
                          aria-hidden="true"
                        >
                          <defs>
                            <radialGradient id="cerriaDeedWaxSealGrad" cx="38%" cy="32%" r="68%">
                              <stop offset="0%" stopColor="#fde68a" />
                              <stop offset="48%" stopColor="#d99a1e" />
                              <stop offset="100%" stopColor="#8c5408" />
                            </radialGradient>
                          </defs>
                          <circle
                            cx="48"
                            cy="48"
                            r="42"
                            fill="url(#cerriaDeedWaxSealGrad)"
                            stroke="#fef3c7"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r="35"
                            fill="#b87610"
                            stroke="#fde68a"
                            strokeOpacity="0.7"
                            strokeWidth="1.5"
                            strokeDasharray="3 2.5"
                          />
                          <g transform="translate(8, 8) scale(0.83)">
                            <CerriaSakuraTreeMark
                              treeFill="#fef3c7"
                              cutColor="#925808"
                              dotColor="#fef3c7"
                            />
                          </g>
                        </svg>
                      </div>
                    </div>
                  </div>
                    );
                  })()
                ) : (
                <div
                  data-letter-paper="true"
                  className="rounded-[20px] bg-[#fffdf8] border border-stone-200/90 shadow-[0_14px_38px_rgba(0,0,0,0.34)] p-4 text-slate-900"
                >
                  <div className="flex items-center justify-between gap-2 text-[9.5px] font-bold uppercase tracking-widest text-stone-400">
                    <span>{CERRIA_CITY_NAME} &middot; {kindLabel}</span>
                    <span>{formattedDate}</span>
                  </div>
                  <div className="mt-1.5 text-[15px] font-bold text-slate-900 leading-snug">
                    {openLetter.title}
                  </div>
                  <div className="mt-1 text-[11.5px] text-slate-500">
                    From <strong className="font-semibold text-slate-800">{senderName}</strong>
                  </div>
                  <div className="my-3 border-t border-stone-200" />
                  <>
                      <div className="space-y-2.5 text-xs leading-relaxed text-slate-700">
                        {bodyParagraphs.length > 0 ? (
                          bodyParagraphs.map((paragraph, idx) => (
                            <p key={idx} className="whitespace-pre-wrap break-words">
                              {paragraph}
                            </p>
                          ))
                        ) : (
                          <p className="text-slate-600">
                            {openLetter.kind === 'invitation'
                              ? `${senderName} invited you to an event in ${CERRIA_CITY_NAME}.`
                              : openLetter.kind === 'trade_offer'
                                ? `${senderName} sent you a formal trade offer.`
                                : openLetter.kind === 'friend_request'
                                  ? `${senderName} would like to add you as a friend in ${CERRIA_CITY_NAME}.`
                                  : 'Official city message.'}
                          </p>
                        )}
                      </div>

                      {openLetter.kind === 'invitation' &&
                        (openLetter.payload.eventLocation || openLetter.payload.eventTime) && (
                          <div className="mt-3.5 rounded-xl bg-stone-50 border border-stone-200/80 px-3 py-2.5 text-[11.5px] text-slate-700 space-y-1">
                            {openLetter.payload.eventTime && (
                              <div>
                                <span className="font-semibold text-slate-900">When:</span>{' '}
                                {openLetter.payload.eventTime}
                              </div>
                            )}
                            {openLetter.payload.eventLocation && (
                              <div>
                                <span className="font-semibold text-slate-900">Where:</span>{' '}
                                {openLetter.payload.eventLocation}
                              </div>
                            )}
                          </div>
                        )}

                      {openLetter.kind === 'trade_offer' &&
                        (openLetter.payload.tradeOfferSummary ||
                          openLetter.payload.itemName ||
                          typeof openLetter.payload.priceAmount === 'number') && (
                          <div className="mt-3.5 rounded-xl bg-stone-50 border border-stone-200/80 px-3 py-2.5 text-[11.5px] text-slate-700 space-y-1">
                            {openLetter.payload.tradeOfferSummary && (
                              <div className="font-medium text-slate-800">
                                {openLetter.payload.tradeOfferSummary}
                              </div>
                            )}
                            {openLetter.payload.itemName && (
                              <div>
                                <span className="font-semibold text-slate-900">Item:</span>{' '}
                                {openLetter.payload.itemName}
                              </div>
                            )}
                            {typeof openLetter.payload.priceAmount === 'number' && (
                              <div>
                                <span className="font-semibold text-slate-900">Price:</span>{' '}
                                {openLetter.payload.priceAmount}{' '}
                                {openLetter.payload.priceCurrency || 'RESPITE'}
                              </div>
                            )}
                          </div>
                        )}

                      {/* EMBEDDED DECISION CARD — only for invitation, trade_offer, friend_request */}
                      {decisionCopy && (
                        <div
                          data-letter-decision-card={openLetter.kind}
                          className="mt-4 rounded-xl border border-stone-200 bg-stone-50/90 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                              {decisionCopy.heading}
                            </span>
                            {openLetter.decisionState === 'pending' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                Waiting for your answer
                              </span>
                            )}
                            {openLetter.decisionState === 'accepted' && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                                {decisionCopy.acceptedBadge}
                              </span>
                            )}
                            {openLetter.decisionState === 'declined' && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-semibold">
                                {decisionCopy.declinedBadge}
                              </span>
                            )}
                          </div>

                          {openLetter.decisionState === 'pending' && (
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isDecisionBusy}
                                data-letter-decision-accept="true"
                                onClick={() => void handleLetterDecision(openLetter, 'accepted')}
                                className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
                              >
                                {isDecisionBusy ? 'Working...' : decisionCopy.acceptLabel}
                              </button>
                              <button
                                type="button"
                                disabled={isDecisionBusy}
                                data-letter-decision-decline="true"
                                onClick={() => void handleLetterDecision(openLetter, 'declined')}
                                className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-stone-100 disabled:opacity-50 text-slate-700 border border-stone-300 text-xs font-semibold cursor-pointer transition-colors"
                              >
                                {decisionCopy.declineLabel}
                              </button>
                            </div>
                          )}

                          {decisionNotice && (
                            <p className="mt-2 text-[11px] text-amber-700 leading-snug">
                              {decisionNotice}
                            </p>
                          )}
                        </div>
                      )}

                      {/* REPLY ACTION & COMPOSER — omitted for read-only announcement & certificate */}
                      {replyAllowed && (
                        <div
                          data-letter-reply-section="true"
                          className="mt-4 pt-3.5 border-t border-stone-200"
                        >
                          {!isReplyComposerOpen ? (
                            <div className="flex items-center justify-between gap-2">
                              {replyRecipientAccount ? (
                                <button
                                  type="button"
                                  data-letter-reply-open="true"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setReplyStatus('idle');
                                    setIsReplyComposerOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
                                >
                                  <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Reply</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-stone-400">
                                  This sender does not accept direct replies.
                                </span>
                              )}
                              {replyStatus === 'sent' && (
                                <span className="text-[11px] font-semibold text-emerald-700">
                                  Reply sent to {senderName}.
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="text-[11px] text-stone-500">
                                Reply to <strong className="text-slate-800">{senderName}</strong>{' '}
                                &middot; {formatReplySubject(openLetter.title)}
                              </div>
                              <textarea
                                rows={3}
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                placeholder={`Write your reply to ${senderName}...`}
                                className="w-full rounded-xl bg-white border border-stone-300 focus:border-slate-500 focus:outline-none px-3 py-2 text-xs text-slate-900 placeholder:text-stone-400 resize-none"
                              />
                              {replyStatus === 'error' && (
                                <p className="text-[11px] text-rose-600">
                                  Could not send your reply right now. Please try again.
                                </p>
                              )}
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setIsReplyComposerOpen(false);
                                    setReplyStatus('idle');
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={replyStatus === 'sending' || !replyDraft.trim()}
                                  data-letter-reply-send="true"
                                  onClick={() => void handleSendLetterReply()}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  <Send className="w-3 h-3" aria-hidden="true" />
                                  <span>{replyStatus === 'sending' ? 'Sending...' : 'Send Reply'}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 1. CONTACTS (FRIENDS · REQUESTS · NPC) */}
          {effectiveTab === 'online' && (
            <div className="flex-1 flex flex-col min-h-0">
              {renderPeopleSearchBox()}

              {/* 3-Way Sub-View Switcher: Friends · Req · NPC (Settings obsidian style) */}
              <div
                data-online-subview-bar="true"
                className={`mb-2.5 grid grid-cols-3 gap-1 p-1 rounded-xl border shrink-0 ${
                  isPhoneGlassMode
                    ? 'bg-[#0a0e12] border-white/[0.08]'
                    : 'bg-white border-slate-200/80 shadow-xs'
                }`}
              >
                {(
                  [
                    {
                      id: 'friends' as const,
                      label: 'Friends',
                      count: socialGraph.friends.length,
                      isAlert: false,
                    },
                    {
                      id: 'requests' as const,
                      label: 'Req',
                      count: effectivePendingIncomingRequests.length,
                      isAlert: effectivePendingIncomingRequests.length > 0,
                    },
                    {
                      id: 'npc_work' as const,
                      label: 'NPC',
                      count: metWorkContacts.length,
                      isAlert: false,
                    },
                  ] as const
                ).map((sub) => {
                  const active = onlineSubView === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      data-online-subview={sub.id}
                      onClick={() => {
                        soundEngine.playUiTabSwitch(1);
                        setOnlineSubView(sub.id);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        active
                          ? isPhoneGlassMode
                            ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                            : 'bg-sky-500 text-white shadow-xs'
                          : isPhoneGlassMode
                            ? 'text-white/55 hover:text-white/85 border border-transparent'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{sub.label}</span>
                      {(sub.count > 0 || sub.id !== 'requests') && (
                        <span
                          className={`text-[9.5px] font-mono tabular-nums font-bold leading-none ${
                            sub.isAlert
                              ? 'px-1.5 py-0.5 rounded-full bg-rose-500 text-white'
                              : active
                                ? isPhoneGlassMode
                                  ? 'text-[#5cce14]'
                                  : 'text-white/90'
                                : isPhoneGlassMode
                                  ? 'text-white/35'
                                  : 'text-slate-500'
                          }`}
                        >
                          {sub.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {onlineSubView === 'friends' && (
                <div
                  data-online-friends-list="true"
                  className="flex-1 overflow-y-auto space-y-2 pr-0.5"
                >
                  {socialGraph.friends.length === 0 ? (
                    <div
                      data-online-friends-empty="true"
                      className={`h-44 rounded-2xl flex flex-col items-center justify-center text-center p-5 border text-xs font-medium space-y-1.5 ${
                        isPhoneGlassMode
                          ? 'bg-[#13191f] border-white/[0.08] text-white/55'
                          : 'bg-white/80 border-slate-300 text-slate-500'
                      }`}
                    >
                      <div className="font-semibold text-white/85">No friends yet</div>
                    </div>
                  ) : (
                    [...socialGraph.friends]
                      .map((friend) => {
                        const onlineMatch = realHumanOnlinePeers.find(
                          (p) =>
                            normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
                              normalizePlayerPrivacyKey(friend.id) ||
                            normalizePlayerPrivacyKey(p.name) ===
                              normalizePlayerPrivacyKey(friend.name),
                        );
                        return { friend, onlineMatch };
                      })
                      .sort((a, b) => {
                        const aOn = a.onlineMatch ? 1 : 0;
                        const bOn = b.onlineMatch ? 1 : 0;
                        if (aOn !== bOn) return bOn - aOn;
                        return a.friend.name.localeCompare(b.friend.name);
                      })
                      .map(({ friend, onlineMatch }) => {
                        const targetUser: NearbyEntityUser = onlineMatch ?? {
                          id: friend.id,
                          nearAccountId: friend.id,
                          name: friend.name,
                          distance: 999,
                          isNpc: false,
                          roleBadge: friend.roleBadge,
                          buildingProject: friend.buildingProject,
                        };
                        const friendCleanName = simplifyDisplayName(friend.name);
                        return (
                          <div
                            key={friend.id}
                            data-online-friend-row={friend.id}
                            onClick={() => {
                              soundEngine.playUiClick();
                              onOpenPlayerProfile?.(targetUser);
                            }}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isPhoneGlassMode
                                ? 'bg-[#13191f] hover:bg-[#19212a] border-white/[0.08]'
                                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-xs'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative shrink-0">
                                <img
                                  src={resolvePeerPortraitUrl(targetUser)}
                                  alt={friendCleanName}
                                  draggable={false}
                                  className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/15"
                                />
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ${
                                    isPhoneGlassMode ? 'ring-[#13191f]' : 'ring-white'
                                  } ${onlineMatch ? 'bg-[#5cce14]' : 'bg-white/25'}`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className={`text-xs font-semibold truncate ${
                                    isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                                  }`}
                                >
                                  {friendCleanName}
                                </div>
                                <div
                                  className={`text-[10px] truncate ${
                                    isPhoneGlassMode ? 'text-white/50' : 'text-slate-500'
                                  }`}
                                >
                                  {onlineMatch ? `Online · ${onlineMatch.distance}m away` : 'Offline'}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                soundEngine.playUiClick();
                                onSelectPrivateUser(targetUser);
                                if (isPhoneGlassMode && onSwitchPhoneApp) {
                                  onSwitchPhoneApp('messages');
                                } else {
                                  setActiveTab('private');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#1a222b] hover:bg-[#232d39] border border-white/[0.11] text-white font-semibold text-[10.5px] cursor-pointer transition-colors shrink-0"
                            >
                              Message
                            </button>
                          </div>
                        );
                      })
                  )}
                </div>
              )}

              {onlineSubView === 'requests' && (
                <div
                  data-online-requests-list="true"
                  className="flex-1 overflow-y-auto space-y-2.5 pr-0.5"
                >
                  {effectivePendingIncomingRequests.length === 0 &&
                  socialGraph.pendingOutgoingFriendRequests.length === 0 ? (
                    <div
                      data-online-requests-empty="true"
                      className={`h-44 rounded-2xl flex flex-col items-center justify-center text-center p-5 border text-xs font-medium space-y-1.5 ${
                        isPhoneGlassMode
                          ? 'bg-[#13191f] border-white/[0.08] text-white/55'
                          : 'bg-white/80 border-slate-300 text-slate-500'
                      }`}
                    >
                      <div className="font-semibold text-white/85">No friend requests</div>
                    </div>
                  ) : (
                    <>
                      {effectivePendingIncomingRequests.length > 0 && (
                        <div className="space-y-1.5">
                          <div
                            className={`text-[10px] font-semibold tracking-wide px-1 ${
                              isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                            }`}
                          >
                            Incoming ({effectivePendingIncomingRequests.length})
                          </div>
                          {effectivePendingIncomingRequests.map((req) => {
                            const onlineSender = realHumanOnlinePeers.find(
                              (p) =>
                                normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
                                  req.senderAccount ||
                                normalizePlayerPrivacyKey(p.name) ===
                                  normalizePlayerPrivacyKey(req.senderName),
                            );
                            const senderTarget: NearbyEntityUser = onlineSender ?? {
                              id: req.senderAccount,
                              nearAccountId: req.senderAccount,
                              name: req.senderName,
                              distance: 999,
                              isNpc: false,
                            };
                            const isBusy =
                              respondingFriendRequestAccount === req.senderAccount ||
                              (Boolean(req.letterId) && decisionBusyId === req.letterId);
                            const senderCleanName = simplifyDisplayName(req.senderName);
                            return (
                              <div
                                key={req.senderAccount}
                                data-online-incoming-request-row={req.senderAccount}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                  isPhoneGlassMode
                                    ? 'bg-[#13191f] border-white/[0.10]'
                                    : 'bg-white border-indigo-200/80 shadow-xs'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    onOpenPlayerProfile?.(senderTarget);
                                  }}
                                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                                >
                                  <div className="relative shrink-0">
                                    <img
                                      src={resolvePeerPortraitUrl(senderTarget)}
                                      alt={senderCleanName}
                                      draggable={false}
                                      className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/15"
                                    />
                                    {onlineSender && (
                                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#5cce14] ring-2 ring-[#13191f]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      className={`text-xs font-semibold truncate ${
                                        isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                                      }`}
                                    >
                                      {senderCleanName}
                                    </div>
                                    <div className="text-[10px] text-[#5cce14] font-medium truncate">
                                      Wants to be friends
                                    </div>
                                  </div>
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    data-online-request-accept={req.senderAccount}
                                    disabled={isBusy}
                                    onClick={() => {
                                      soundEngine.playUiConfirm();
                                      if (onRespondIncomingFriendRequest) {
                                        void onRespondIncomingFriendRequest(req, 'accepted');
                                      } else if (req.letter) {
                                        void handleLetterDecision(req.letter, 'accepted');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-60 text-[#081004] font-bold text-[10px] cursor-pointer transition-colors"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    data-online-request-decline={req.senderAccount}
                                    disabled={isBusy}
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      if (onRespondIncomingFriendRequest) {
                                        void onRespondIncomingFriendRequest(req, 'declined');
                                      } else if (req.letter) {
                                        void handleLetterDecision(req.letter, 'declined');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#1a222b] hover:bg-[#232d39] disabled:opacity-60 text-white/75 border border-white/[0.10] font-semibold text-[10px] cursor-pointer transition-colors"
                                  >
                                    Decline
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {socialGraph.pendingOutgoingFriendRequests.length > 0 && (
                        <div className="space-y-1.5">
                          <div
                            className={`text-[10px] font-semibold tracking-wide px-1 ${
                              isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                            }`}
                          >
                            Sent ({socialGraph.pendingOutgoingFriendRequests.length})
                          </div>
                          {socialGraph.pendingOutgoingFriendRequests.map((sent) => {
                            const onlineSent = realHumanOnlinePeers.find(
                              (p) =>
                                normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
                                  normalizePlayerPrivacyKey(sent.id) ||
                                normalizePlayerPrivacyKey(p.name) ===
                                  normalizePlayerPrivacyKey(sent.name),
                            );
                            const sentTarget: NearbyEntityUser = onlineSent ?? {
                              id: sent.id,
                              nearAccountId: sent.id,
                              name: sent.name,
                              distance: 999,
                              isNpc: false,
                              roleBadge: sent.roleBadge,
                              buildingProject: sent.buildingProject,
                            };
                            const sentCleanName = simplifyDisplayName(sent.name);
                            return (
                              <div
                                key={sent.id}
                                data-online-outgoing-request-row={sent.id}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onOpenPlayerProfile?.(sentTarget);
                                }}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isPhoneGlassMode
                                    ? 'bg-[#13191f] hover:bg-[#19212a] border-white/[0.08]'
                                    : 'bg-white/95 hover:bg-slate-50 border-slate-200/80 shadow-xs'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <img
                                    src={resolvePeerPortraitUrl(sentTarget)}
                                    alt={sentCleanName}
                                    draggable={false}
                                    className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/15 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div
                                      className={`text-xs font-semibold truncate ${
                                        isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                                      }`}
                                    >
                                      {sentCleanName}
                                    </div>
                                    <div
                                      className={`text-[10px] truncate ${
                                        isPhoneGlassMode ? 'text-white/50' : 'text-slate-500'
                                      }`}
                                    >
                                      Waiting for response
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[10px] font-semibold text-white/45 shrink-0">
                                  Pending
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {onlineSubView === 'npc_work' && (
                <div
                  data-online-npc-work-list="true"
                  className="flex-1 overflow-y-auto space-y-2.5 pr-0.5"
                >
                  {metWorkContacts.length === 0 ? (
                    <div
                      className={`h-44 rounded-2xl flex items-center justify-center p-5 border text-center ${
                        isPhoneGlassMode
                          ? 'bg-[#13191f] border-white/[0.08] text-white/60'
                          : 'bg-white/90 border-slate-300 text-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold">No NPC Contact yet</div>
                    </div>
                  ) : (
                    metWorkContacts.map((contact) => {
                      const portraitUrl = resolveNpcPhotoUrl(contact.citizenId, 'avatar');
                      const liveRoutine = resolveNpcLiveRoutineStatus(
                        contact.npcId,
                        getWeatherControlConfig().timeOfDayHours,
                      );
                      const isMerchantContact =
                        contact.npcId === 'hana' ||
                        contact.npcId === 'kai' ||
                        contact.npcId === 'nadia';
                      return (
                        <div
                          key={contact.npcId}
                          data-npc-work-contact={contact.npcId}
                          className={`rounded-2xl p-3 border space-y-2 ${
                            isPhoneGlassMode
                              ? 'bg-[#13191f] border-white/[0.08] text-white'
                              : 'bg-white border-slate-200 text-slate-900 shadow-xs'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onOpenPlayerProfile?.({
                                id: contact.citizenId,
                                name: contact.name,
                                distance: 999,
                                isNpc: true,
                                isMerchant: isMerchantContact,
                                status: contact.role,
                              });
                            }}
                            title={`View ${contact.name}'s profile`}
                            className="w-full flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                          >
                            <img
                              src={portraitUrl}
                              alt={contact.name}
                              draggable={false}
                              className="w-10 h-10 rounded-full object-cover object-top ring-1 ring-[#5cce14]/45 group-hover:ring-[#5cce14] transition-all shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate group-hover:text-[#5cce14] transition-colors">
                                {contact.name}
                              </div>
                              <div
                                className={`text-[10px] truncate ${
                                  isPhoneGlassMode ? 'text-white/55' : 'text-slate-500'
                                }`}
                              >
                                {contact.role}
                              </div>
                              {liveRoutine && (
                                <div
                                  className={`text-[9.5px] truncate mt-0.5 ${
                                    liveRoutine.isSurpriseDetour
                                      ? isPhoneGlassMode
                                        ? 'text-amber-300 font-semibold'
                                        : 'text-amber-600 font-semibold'
                                      : liveRoutine.shiftKind === 'off_duty'
                                        ? isPhoneGlassMode
                                          ? 'text-sky-300/85'
                                          : 'text-sky-700'
                                        : isPhoneGlassMode
                                          ? 'text-[#5cce14]'
                                          : 'text-emerald-700'
                                  }`}
                                >
                                  {liveRoutine.isSurpriseDetour
                                    ? `Surprise detour: ${liveRoutine.locationLabel}`
                                    : liveRoutine.shiftKind === 'off_duty'
                                      ? `Off-duty: ${liveRoutine.locationLabel}`
                                      : `On duty: ${liveRoutine.locationLabel}`}
                                </div>
                              )}
                            </div>
                          </button>

                          <div className="space-y-1.5">
                            {contact.unlockedJobs.map((jobAccess) => {
                              if (jobAccess.jobId === 'cafe_glasshouse') return null;
                              const jobMeta = getCitizenJobCatalogEntrySafe(jobAccess.jobId);
                              return (
                                <div
                                  key={jobAccess.jobId}
                                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border ${
                                    isPhoneGlassMode
                                      ? 'bg-[#0a0e12] border-white/[0.07]'
                                      : 'bg-slate-50 border-slate-200/80'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-semibold truncate">
                                      {jobMeta.shortTitle}
                                    </div>
                                    <div className="text-[10px] font-mono tabular-nums text-[#5cce14]">
                                      {jobAccess.scaledPayRangeLabel}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    data-npc-contact-call-job={jobAccess.jobId}
                                    onClick={() => {
                                      soundEngine.playUiConfirm();
                                      onCallNpcForJob?.(jobAccess.jobId as CitizenJobKind);
                                      onClose();
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0"
                                  >
                                    <PhoneCall className="w-3 h-3" aria-hidden="true" />
                                    <span>Ask for Work</span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. PUBLIC CHAT SUB-TAB */}
          {effectiveTab === 'public' && (
            <div className="flex-1 flex flex-col min-h-0">
              {!isPhoneGlassMode && (
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 px-1">
                  <span>All citizens room feed</span>
                  <button
                    type="button"
                    data-public-online-toggle="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setShowPublicOnlinePeers((prev) => !prev);
                    }}
                    className="text-[10px] font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                  >
                    {realHumanOnlinePeers.length} online
                  </button>
                </div>
              )}

              {showPublicOnlinePeers && (
                <div
                  data-public-online-drawer="true"
                  className={`mb-2 rounded-xl border p-2 space-y-1.5 max-h-40 overflow-y-auto shrink-0 ${
                    isPhoneGlassMode
                      ? 'bg-[#13191f] border-white/[0.09] text-white'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <span
                      className={`text-[10px] font-semibold tracking-wide ${
                        isPhoneGlassMode ? 'text-white/55' : 'text-slate-500'
                      }`}
                    >
                      Online Citizens ({realHumanOnlinePeers.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPublicOnlinePeers(false)}
                      aria-label="Close online list"
                      className={`p-0.5 rounded-full cursor-pointer ${
                        isPhoneGlassMode
                          ? 'text-white/55 hover:text-white'
                          : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                  {realHumanOnlinePeers.length === 0 ? (
                    <div
                      className={`px-2 py-2 text-[11px] text-center ${
                        isPhoneGlassMode ? 'text-white/50' : 'text-slate-500'
                      }`}
                    >
                      No other players online
                    </div>
                  ) : (
                    realHumanOnlinePeers.map((peer) => {
                      const peerClean = simplifyDisplayName(peer.name);
                      return (
                        <button
                          key={String(peer.id)}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setPublicChatProfileDockUser(peer);
                            setShowPublicOnlinePeers(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                            isPhoneGlassMode
                              ? 'bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.06]'
                              : 'bg-slate-50 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <img
                              src={resolvePeerPortraitUrl(peer)}
                              alt={peerClean}
                              draggable={false}
                              className="w-6 h-6 rounded-full object-cover object-top shrink-0"
                            />
                            <span className="text-[11px] font-semibold truncate">{peerClean}</span>
                          </span>
                          <span
                            className={`text-[10px] font-mono tabular-nums shrink-0 ${
                              isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                            }`}
                          >
                            {peer.distance}m
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto px-1 py-2 space-y-3">
                {publicMessages.length === 0 ? (
                  <div
                    className={`h-full flex flex-col items-center justify-center text-center p-5 text-xs font-medium ${
                      isPhoneGlassMode ? 'text-white/70' : 'text-slate-400'
                    }`}
                  >
                    No public messages yet
                  </div>
                ) : (
                  publicMessages.map((msg) => {
                    const isSelf = Boolean(msg.isSelf);
                    const hasCustomSelfColor =
                      isSelf &&
                      playerBubbleBgColor &&
                      playerBubbleBgColor.toLowerCase() !== '#ffffff';
                    const peerBubbleStyle =
                      !isSelf && msg.bubbleBgColor
                        ? resolveBubbleStyle(msg.bubbleBgColor, msg.bubbleTextColor)
                        : null;
                    return (
                      <div
                        key={msg.id}
                        data-chat-message-id={msg.id}
                        data-chat-is-self={isSelf ? 'true' : 'false'}
                        className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1.5">
                          {(() => {
                            const tapAction = resolvePublicChatSenderAction({
                              msg,
                              localPlayerName: playerName,
                              localPlayerUid: playerUid,
                              nearbyUsers,
                            });
                            const displaySender = isSelf
                              ? `${simplifyDisplayName(playerName)} (You)`
                              : simplifyDisplayName(msg.senderName);
                            if (tapAction.kind === 'none') {
                              return (
                                <span
                                  className={`text-[10.5px] font-semibold ${
                                    isPhoneGlassMode ? 'text-white/80' : 'text-slate-500'
                                  }`}
                                >
                                  {displaySender}
                                </span>
                              );
                            }
                            return (
                              <button
                                type="button"
                                data-public-chat-sender-btn={
                                  tapAction.kind === 'npc_profile' ? 'npc' : 'player'
                                }
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  if (tapAction.kind === 'npc_profile') {
                                    setPublicChatProfileDockUser(null);
                                    onOpenPlayerProfile?.(tapAction.npcEntity);
                                  } else {
                                    setPublicChatProfileDockUser(tapAction.user);
                                  }
                                }}
                                className={`text-[10.5px] font-semibold cursor-pointer hover:underline focus:outline-none ${
                                  isPhoneGlassMode
                                    ? 'text-sky-200 hover:text-white'
                                    : 'text-sky-700 hover:text-sky-900'
                                }`}
                              >
                                {displaySender}
                              </button>
                            );
                          })()}
                          <span
                            className={`text-[10px] ${
                              isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                            }`}
                          >
                            {msg.timestamp}
                          </span>
                        </div>
                        <div
                          style={
                            hasCustomSelfColor
                              ? {
                                  backgroundColor: playerBubbleBgColor,
                                  color: playerBubbleTextColor,
                                }
                              : peerBubbleStyle
                                ? {
                                    backgroundColor: peerBubbleStyle.bgColor,
                                    color: peerBubbleStyle.textColor,
                                  }
                                : undefined
                          }
                          className={`max-w-[85%] px-3.5 py-2.5 text-xs font-medium leading-relaxed shadow-sm break-words ${
                            isSelf
                              ? hasCustomSelfColor
                                ? 'rounded-2xl rounded-tr-sm border border-white/15'
                                : isPhoneGlassMode
                                  ? 'rounded-2xl rounded-tr-sm bg-[#1c2b3a] text-white border border-sky-400/25'
                                  : 'rounded-2xl rounded-tr-sm bg-sky-500 text-white'
                              : peerBubbleStyle
                                ? 'rounded-2xl rounded-tl-sm border border-white/15'
                                : isPhoneGlassMode
                                  ? 'rounded-2xl rounded-tl-sm bg-[#151c24] text-white/95 border border-white/[0.09]'
                                  : 'rounded-2xl rounded-tl-sm bg-white text-slate-800 border border-slate-200/50'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={publicEndRef} />
              </div>

              {/* WS17: Compact Bottom Profile Dock overlaid on Public Chat feed */}
              {publicChatProfileDockUser &&
                (() => {
                  const dockUser = publicChatProfileDockUser;
                  const dockActions = resolveProfileDockActions({
                    user: dockUser,
                    socialGraph,
                    privacySettings,
                  });
                  const cleanDockName = simplifyDisplayName(dockUser.name);
                  const roleSpec = dockUser.roleBadge
                    ? getPlayerRoleBadgeSpec(dockUser.roleBadge)
                    : null;
                  return (
                    <div
                      data-public-chat-profile-dock="true"
                      className="mt-2 rounded-2xl bg-[#13191f] border border-white/[0.12] text-white shadow-[0_-10px_30px_rgba(0,0,0,0.55)] p-3 space-y-2.5 shrink-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-400 to-indigo-600 border border-white/30 flex items-center justify-center text-xs font-extrabold text-white shrink-0">
                            {cleanDockName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">
                                {cleanDockName}
                              </span>
                              {dockUser.roleBadge && (
                                <RoleBadgeCircle roleId={dockUser.roleBadge} size="sm" />
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-white/65">
                              {roleSpec && <span>{roleSpec.label}</span>}
                              {dockActions.friendshipStatus === 'friend' && (
                                <span className="px-1.5 py-0.2 rounded-full bg-sky-500/25 text-sky-200 border border-sky-300/35 font-semibold">
                                  Friend
                                </span>
                              )}
                              {dockActions.friendshipStatus === 'pending' && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/25 text-amber-200 border border-amber-300/35 font-semibold">
                                  Request Sent
                                </span>
                              )}
                              {dockActions.friendshipStatus === 'following' && (
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-300/35 font-semibold">
                                  Following
                                </span>
                              )}
                              {dockActions.isBlocked && (
                                <span className="px-1.5 py-0.2 rounded-full bg-rose-500/25 text-rose-200 border border-rose-300/35 font-semibold">
                                  Blocked
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          data-public-chat-profile-dock-close="true"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setPublicChatProfileDockUser(null);
                          }}
                          aria-label="Close profile dock"
                          className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {dockActions.isBlocked ? (
                        <div className="text-[11px] text-white/60">
                          Actions unavailable for this player.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {dockActions.isFriend ? (
                            <span
                              data-dock-action="friend-badge"
                              className="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-300/35 text-sky-100 text-[10.5px] font-semibold inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                              Friend
                            </span>
                          ) : dockActions.canAddFriend && onSendFriendRequest ? (
                            <button
                              type="button"
                              data-dock-action="add-friend"
                              disabled={dockActions.isPendingRequest}
                              onClick={() => {
                                soundEngine.playUiClick();
                                if (!dockActions.isPendingRequest) {
                                  void onSendFriendRequest(dockUser);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                dockActions.isPendingRequest
                                  ? 'bg-amber-500/20 border border-amber-300/35 text-amber-100 cursor-default'
                                  : 'bg-indigo-500/30 hover:bg-indigo-500/45 border border-indigo-300/40 text-indigo-100 cursor-pointer'
                              }`}
                            >
                              <UserPlus className="w-3 h-3" aria-hidden="true" />
                              {dockActions.isPendingRequest ? 'Request Sent' : 'Add Friend'}
                            </button>
                          ) : null}

                          {dockActions.canFollow && onToggleFollowPlayer && (
                            <button
                              type="button"
                              data-dock-action="follow"
                              onClick={() => {
                                soundEngine.playUiClick();
                                onToggleFollowPlayer(dockUser);
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer transition-colors ${
                                dockActions.isFollowing
                                  ? 'bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-300/40 text-emerald-100'
                                  : 'bg-white/12 hover:bg-white/22 border border-white/20 text-white/90'
                              }`}
                            >
                              {dockActions.isFollowing ? 'Unfollow' : 'Follow'}
                            </button>
                          )}

                          {dockActions.canWhisper && (
                            <button
                              type="button"
                              data-dock-action="whisper"
                              onClick={() => {
                                soundEngine.playUiClick();
                                onSelectPrivateUser(dockUser);
                                setPublicChatProfileDockUser(null);
                                if (lockedTab && onSwitchPhoneApp) {
                                  onSwitchPhoneApp('messages');
                                } else {
                                  setActiveTab('private');
                                }
                              }}
                              className="px-2.5 py-1 rounded-full bg-sky-500/30 hover:bg-sky-500/45 border border-sky-300/40 text-sky-100 text-[10.5px] font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors"
                            >
                              <MessageCircle className="w-3 h-3" aria-hidden="true" />
                              Whisper
                            </button>
                          )}

                          {dockActions.canViewProfile && onOpenPlayerProfile && (
                            <button
                              type="button"
                              data-dock-action="view-profile"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setPublicChatProfileDockUser(null);
                                onOpenPlayerProfile(dockUser);
                              }}
                              className="px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white/90 text-[10.5px] font-semibold cursor-pointer transition-colors"
                            >
                              View Profile
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
            </div>
          )}

          {/* 3. PRIVATE / FRIENDS APP SUB-TAB (Friends list lives here + private conversations) */}
          {effectiveTab === 'private' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div
                className={`mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold px-0.5 ${
                  isPhoneGlassMode ? 'text-white/65' : 'text-slate-500'
                }`}
              >
                <span className="truncate flex items-center gap-1.5">
                  {validSelectedPrivateUser ? (
                    <>
                      <button
                        type="button"
                        data-private-back-to-friends="true"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSelectPrivateUser(null);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                          isPhoneGlassMode
                            ? 'bg-[#1a222b] hover:bg-[#232d39] text-white border-white/[0.10]'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                        <span>Inbox</span>
                      </button>
                      <span className="truncate text-white">
                        {simplifyDisplayName(validSelectedPrivateUser.name)}
                      </span>
                    </>
                  ) : (
                    <span>
                      Chats ({privateConversationThreads.length}) · Friends ({socialGraph.friends.length})
                    </span>
                  )}
                </span>
                {!validSelectedPrivateUser && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      if (isPhoneGlassMode && onSwitchPhoneApp) {
                        onSwitchPhoneApp('contacts');
                      } else {
                        setActiveTab('online');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors shrink-0 ${
                      isPhoneGlassMode
                        ? 'bg-[#1a222b] hover:bg-[#232d39] text-white/85 border-white/[0.10]'
                        : 'bg-white hover:bg-sky-50 text-slate-600 hover:text-sky-700 border-slate-200/80'
                    }`}
                  >
                    <span>Contacts</span>
                  </button>
                )}
              </div>

              {!validSelectedPrivateUser ? (
                <div className="flex-1 flex flex-col min-h-0">
                  {renderPeopleSearchBox()}

                  {/* Multi-Person Private Conversations Inbox + Confirmed Friends List */}
                  <div
                    data-private-friends-list="true"
                    className="flex-1 overflow-y-auto space-y-2 pr-0.5"
                  >
                    {privateConversationThreads.length > 0 && (
                      <div className="space-y-1.5" data-private-conversations-inbox="true">
                        <div
                          className={`text-[10px] font-semibold tracking-wide px-1 ${
                            isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                          }`}
                        >
                          Private Messages ({privateConversationThreads.length})
                        </div>
                        {privateConversationThreads.map((thread) => {
                          const avatarUrl = resolvePeerPortraitUrl(thread.targetUser);
                          return (
                            <div
                              key={thread.key}
                              data-private-conversation-row={thread.key}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onSelectPrivateUser(thread.targetUser);
                              }}
                              className={`p-2.5 rounded-xl border flex items-center gap-2.5 cursor-pointer transition-colors ${
                                isPhoneGlassMode
                                  ? 'bg-[#13191f] hover:bg-[#19212a] border-white/[0.08] text-white'
                                  : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-xs text-slate-900'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playUiClick();
                                  onOpenPlayerProfile?.(thread.targetUser);
                                }}
                                title={`View ${simplifyDisplayName(thread.targetUser.name)}'s profile`}
                                className="relative shrink-0 cursor-pointer"
                              >
                                <img
                                  src={avatarUrl}
                                  alt={simplifyDisplayName(thread.targetUser.name)}
                                  draggable={false}
                                  className={`w-9 h-9 rounded-full object-cover object-top ${
                                    isPhoneGlassMode
                                      ? 'ring-1 ring-white/15'
                                      : 'ring-1 ring-slate-200'
                                  }`}
                                />
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ${
                                    isPhoneGlassMode ? 'ring-[#13191f]' : 'ring-white'
                                  } ${thread.onlineMatch ? 'bg-[#5cce14]' : 'bg-white/25'}`}
                                />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-xs font-semibold truncate ${
                                      isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                                    }`}
                                  >
                                    {simplifyDisplayName(thread.targetUser.name)}
                                  </span>
                                  <span
                                    className={`text-[9.5px] shrink-0 font-mono tabular-nums ${
                                      isPhoneGlassMode ? 'text-white/45' : 'text-slate-400'
                                    }`}
                                  >
                                    {thread.lastTimestamp}
                                  </span>
                                </div>
                                <div
                                  className={`text-[11px] truncate mt-0.5 ${
                                    isPhoneGlassMode ? 'text-white/60' : 'text-slate-500'
                                  }`}
                                >
                                  {thread.lastIsSelf ? 'You: ' : ''}
                                  {thread.lastText}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {socialGraph.friends.length === 0 && privateConversationThreads.length === 0 ? (
                      <div
                        data-social-private-empty="true"
                        className={`rounded-2xl p-6 border text-center space-y-1.5 text-xs font-medium ${
                          isPhoneGlassMode
                            ? 'bg-[#13191f] border-white/[0.08] text-white/55'
                            : 'bg-white/80 border-slate-300 text-slate-500'
                        }`}
                      >
                        <div className="font-semibold text-white/85">No private chats yet</div>
                      </div>
                    ) : socialGraph.friends.length > 0 ? (
                      <>
                        {privateConversationThreads.length > 0 && (
                          <div
                            className={`pt-1 text-[10px] font-semibold tracking-wide px-1 ${
                              isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                            }`}
                          >
                            Friends ({socialGraph.friends.length})
                          </div>
                        )}
                        {socialGraph.friends.map((friend) => {
                          const onlineMatch = realHumanOnlinePeers.find(
                            (p) =>
                              normalizePlayerPrivacyKey(p.nearAccountId || p.id) ===
                                normalizePlayerPrivacyKey(friend.id) ||
                              normalizePlayerPrivacyKey(p.name) ===
                                normalizePlayerPrivacyKey(friend.name),
                          );
                          const targetUser: NearbyEntityUser = onlineMatch ?? {
                            id: friend.id,
                            nearAccountId: friend.id,
                            name: friend.name,
                            distance: 999,
                            isNpc: false,
                            roleBadge: friend.roleBadge,
                            buildingProject: friend.buildingProject,
                          };
                          return (
                            <div
                              key={friend.id}
                              data-private-friend-row={friend.id}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onSelectPrivateUser(targetUser);
                              }}
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                isPhoneGlassMode
                                  ? 'bg-[#13191f] hover:bg-[#19212a] border-white/[0.08]'
                                  : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-xs'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={resolvePeerPortraitUrl(targetUser)}
                                  alt={friend.name}
                                  draggable={false}
                                  className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-white/15 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-semibold truncate flex items-center gap-1.5 ${
                                      isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                                    }`}
                                  >
                                    <span className="truncate">{friend.name}</span>
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        onlineMatch ? 'bg-[#5cce14]' : 'bg-white/25'
                                      }`}
                                      title={onlineMatch ? 'Online' : 'Offline'}
                                    />
                                  </div>
                                  <div
                                    className={`text-[10px] truncate ${
                                      isPhoneGlassMode ? 'text-white/45' : 'text-slate-500'
                                    }`}
                                  >
                                    {onlineMatch ? 'Online now' : friend.id}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    soundEngine.playUiClick();
                                    onSelectPrivateUser(targetUser);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] font-bold text-[10.5px] cursor-pointer transition-colors"
                                >
                                  Message
                                </button>
                                {onRemoveFriend && (
                                  <button
                                    type="button"
                                    data-private-remove-friend-btn={friend.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      soundEngine.playUiClick();
                                      onRemoveFriend(friend.id);
                                    }}
                                    aria-label={`Remove ${friend.name}`}
                                    title="Remove friend"
                                    className="w-6 h-6 rounded-lg bg-[#0a0e12] hover:bg-rose-500/20 text-white/45 hover:text-rose-300 border border-white/[0.08] flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    <X className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </>
                    ) : null}

                    {/* Quick online players strip if any non-friend peers are online */}
                    {realHumanOnlinePeers.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <div
                          className={`text-[10px] font-semibold tracking-wide px-1 ${
                            isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                          }`}
                        >
                          Online nearby
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          {realHumanOnlinePeers.map((peer) => {
                            const peerId = peer.nearAccountId || peer.id;
                            const peerFriend = isFriendWith(socialGraph, peerId, peer.name);
                            const pmCheck = canSendPrivateMessageTo({
                              localSettings: privacySettings,
                              recipientId: peerId,
                              recipientName: peer.name,
                              recipientPrivateMessages: peer.privateMessages,
                              isFriend: peerFriend,
                            });
                            return (
                              <button
                                key={String(peer.id)}
                                type="button"
                                disabled={!pmCheck.allowed}
                                onClick={() => {
                                  if (!pmCheck.allowed) return;
                                  soundEngine.playUiClick();
                                  onSelectPrivateUser(peer);
                                }}
                                className={`px-3 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-all ${
                                  !pmCheck.allowed
                                    ? 'opacity-45 cursor-not-allowed bg-[#0a0e12] text-white/45 border-white/[0.06]'
                                    : isPhoneGlassMode
                                      ? 'bg-[#13191f] hover:bg-[#19212a] text-white border-white/[0.10] cursor-pointer'
                                      : 'bg-white hover:bg-sky-50 text-slate-700 border-slate-200/80 cursor-pointer'
                                }`}
                              >
                                <span>{simplifyDisplayName(peer.name)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto px-1 py-2 space-y-3">
                  {privateMessages.length === 0 ? (
                    <div
                      className={`h-full flex flex-col items-center justify-center text-center p-5 text-xs font-medium ${
                        isPhoneGlassMode ? 'text-white/55' : 'text-slate-500'
                      }`}
                    >
                      Start a private message with{' '}
                      <span
                        className={`font-semibold mt-0.5 ${
                          isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {simplifyDisplayName(validSelectedPrivateUser.name)}
                      </span>
                    </div>
                  ) : (
                    privateMessages.map((msg) => {
                      const isSelf = Boolean(msg.isSelf);
                      return (
                        <div
                          key={msg.id}
                          data-private-message-id={msg.id}
                          data-private-is-self={isSelf ? 'true' : 'false'}
                          className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1.5">
                            <span
                              className={`text-[10.5px] font-semibold ${
                                isPhoneGlassMode ? 'text-white/75' : 'text-slate-500'
                              }`}
                            >
                              {isSelf
                                ? `You → ${simplifyDisplayName(msg.recipientName || validSelectedPrivateUser.name)}`
                                : simplifyDisplayName(msg.senderName)}
                            </span>
                            <span
                              className={`text-[10px] font-mono tabular-nums ${
                                isPhoneGlassMode ? 'text-white/40' : 'text-slate-400'
                              }`}
                            >
                              {msg.timestamp}
                            </span>
                          </div>
                          <div
                            className={`max-w-[85%] px-3.5 py-2.5 text-xs font-medium leading-relaxed shadow-sm break-words ${
                              isSelf
                                ? isPhoneGlassMode
                                  ? 'rounded-2xl rounded-tr-sm bg-[#1c2b3a] text-white border border-sky-400/25'
                                  : 'rounded-2xl rounded-tr-sm bg-sky-500 text-white'
                                : isPhoneGlassMode
                                  ? 'rounded-2xl rounded-tl-sm bg-[#151c24] text-white/95 border border-white/[0.09]'
                                  : 'rounded-2xl rounded-tl-sm bg-white text-slate-800 border border-slate-200/50'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={privateEndRef} />
                </div>
              )}
            </div>
          )}

          {/* 3A. LETTERS SUB-TAB (Cerria City Post — Inbox A Stationery Envelopes, Official Mail Only) */}
          {effectiveTab === 'letters' && (
            <div className="flex-1 flex flex-col min-h-0" data-letters-inbox="true">
              {/* Obsidian Header + Settings-Style Segmented Filter */}
              <div className="flex items-center justify-between gap-2 pb-2.5 px-0.5 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-semibold tracking-tight ${
                        isPhoneGlassMode ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {CERRIA_CITY_NAME} Post
                    </span>
                    {lettersNeedsAnswerCount > 0 && (
                      <span className="text-[10px] font-semibold text-amber-300">
                        · {lettersNeedsAnswerCount} waiting
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg border shrink-0 ${
                    isPhoneGlassMode
                      ? 'bg-[#0a0e12] border-white/[0.08]'
                      : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setLettersFilter('all');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-all ${
                      lettersFilter === 'all'
                        ? isPhoneGlassMode
                          ? 'bg-[#19212a] text-white border border-white/[0.10]'
                          : 'bg-slate-900 text-white'
                        : isPhoneGlassMode
                          ? 'text-white/50 hover:text-white/85 border border-transparent'
                          : 'text-slate-600'
                    }`}
                  >
                    All ({officialLetters.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setLettersFilter('unread');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-all ${
                      lettersFilter === 'unread'
                        ? isPhoneGlassMode
                          ? 'bg-[#19212a] text-white border border-white/[0.10]'
                          : 'bg-slate-900 text-white'
                        : isPhoneGlassMode
                          ? 'text-white/50 hover:text-white/85 border border-transparent'
                          : 'text-slate-600'
                    }`}
                  >
                    Unread ({lettersUnreadCount})
                  </button>
                </div>
              </div>

              {filteredOfficialLetters.length === 0 ? (
                <div
                  className={`flex-1 flex flex-col items-center justify-center rounded-2xl border p-6 text-center space-y-2 ${
                    isPhoneGlassMode
                      ? 'bg-[#13191f] border-white/[0.08] text-white/60'
                      : 'bg-white border-slate-200/80 text-slate-500 shadow-xs'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      isPhoneGlassMode
                        ? 'bg-[#0a0e12] text-white/50 border border-white/[0.08]'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Mail className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      isPhoneGlassMode ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    {lettersFilter === 'unread' ? 'No unread letters' : 'No official letters yet'}
                  </div>
                  <div
                    className={`text-[11px] leading-relaxed max-w-[230px] ${
                      isPhoneGlassMode ? 'text-white/50' : 'text-slate-400'
                    }`}
                  >
                    Deed certificates, official invitations, trade offers, and city notices will
                    arrive here.
                  </div>
                </div>
              ) : (
                <div
                  className={`flex-1 min-h-0 overflow-y-auto rounded-xl border divide-y ${
                    isPhoneGlassMode
                      ? 'bg-[#11161d] border-white/[0.08] divide-white/[0.06]'
                      : 'bg-white border-slate-200/80 divide-slate-100'
                  }`}
                >
                  {filteredOfficialLetters.map((letter) => {
                    const rowState = getLetterListRowState(letter);
                    const senderName = getLetterSenderDisplayName(letter);
                    const decisionCopy = getLetterDecisionCopy(letter.kind);
                    const isUnread = rowState.isUnread;
                    const compactTypeTag =
                      letter.payload?.documentType === 'respite_transfer_invoice'
                        ? 'Transfer'
                        : letter.payload?.documentType === 'boutique_receipt' ||
                            (letter.kind === 'certificate' && !letter.payload?.deedTokenId)
                          ? 'Receipt'
                          : letter.kind === 'certificate'
                            ? 'Deed'
                            : getLetterKindLabel(letter.kind);

                    return (
                      <button
                        key={letter.id}
                        type="button"
                        data-letter-row={letter.id}
                        data-letter-kind={letter.kind}
                        data-letter-read={letter.isRead ? 'true' : 'false'}
                        data-letter-needs-answer={rowState.needsAnswer ? 'true' : 'false'}
                        onClick={() => handleOpenLetter(letter)}
                        className={`w-full px-3 py-2.5 text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                          isPhoneGlassMode
                            ? isUnread
                              ? 'bg-white/[0.03] hover:bg-white/[0.07] text-white'
                              : 'hover:bg-white/[0.04] text-white/75'
                            : isUnread
                              ? 'bg-slate-50/80 hover:bg-slate-100/80 text-slate-900'
                              : 'hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        {/* Compact Unread Dot + Minimal Icon */}
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isUnread ? 'bg-emerald-400' : 'bg-transparent'
                          }`}
                        />
                        <span
                          data-letter-envelope={rowState.envelopeIcon}
                          aria-label={isUnread ? 'Unread letter' : 'Read letter'}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isPhoneGlassMode
                              ? isUnread
                                ? 'bg-white/[0.09] text-white/90'
                                : 'bg-white/[0.04] text-white/40'
                              : isUnread
                                ? 'bg-slate-200/80 text-slate-800'
                                : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {letter.kind === 'certificate' ? (
                            <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : rowState.envelopeIcon === 'closed' ? (
                            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <MailOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </span>

                        {/* Compact 2-Line Inbox Content */}
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={`truncate text-xs ${
                                isUnread
                                  ? isPhoneGlassMode
                                    ? 'font-bold text-white'
                                    : 'font-bold text-slate-900'
                                  : isPhoneGlassMode
                                    ? 'font-medium text-white/75'
                                    : 'font-medium text-slate-700'
                              }`}
                            >
                              {senderName}
                            </span>
                            <span
                              className={`text-[10px] tabular-nums shrink-0 ${
                                isPhoneGlassMode ? 'text-white/40' : 'text-slate-400'
                              }`}
                            >
                              {new Date(letter.createdAt).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                              })}
                            </span>
                          </span>

                          <span className="mt-0.5 flex items-center justify-between gap-2">
                            <span
                              className={`truncate text-[11px] ${
                                isUnread
                                  ? isPhoneGlassMode
                                    ? 'text-white/85 font-medium'
                                    : 'text-slate-800 font-medium'
                                  : isPhoneGlassMode
                                    ? 'text-white/50'
                                    : 'text-slate-500'
                              }`}
                            >
                              {letter.title}
                            </span>

                            <span className="shrink-0 inline-flex items-center gap-1">
                              {rowState.needsAnswer ? (
                                <span
                                  data-letter-needs-answer-badge="true"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-400"
                                >
                                  <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Pending</span>
                                </span>
                              ) : rowState.decisionBadge === 'accepted' && decisionCopy ? (
                                <span className="text-[10px] font-semibold text-emerald-400">
                                  {decisionCopy.acceptedBadge}
                                </span>
                              ) : rowState.decisionBadge === 'declined' && decisionCopy ? (
                                <span
                                  className={`text-[10px] font-medium ${
                                    isPhoneGlassMode ? 'text-white/40' : 'text-slate-400'
                                  }`}
                                >
                                  {decisionCopy.declinedBadge}
                                </span>
                              ) : (
                                <span
                                  className={`text-[10px] font-medium ${
                                    isPhoneGlassMode ? 'text-white/40' : 'text-slate-400'
                                  }`}
                                >
                                  {compactTypeTag}
                                </span>
                              )}
                            </span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3B. KAI CONTACT SUB-TAB (phone contact for the fish merchant) */}
          {effectiveTab === 'kai' && (
            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5" data-kai-contact="true">
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 shrink-0 rounded-full bg-gradient-to-tr from-sky-500 to-teal-400 ring-2 ring-sky-100 flex items-center justify-center text-white font-bold text-lg shadow-xs">
                    K
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">Kai</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                        Online
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Fisherman &amp; Beach Keeper · East Beach
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-start">
                <div className="flex items-center gap-1.5 mb-1 px-1.5">
                  <span className="text-[10.5px] font-semibold text-slate-500">Kai</span>
                </div>
                <div className="max-w-[92%] px-3.5 py-2.5 rounded-2xl rounded-tl-sm text-xs font-medium leading-relaxed bg-white text-slate-800 border border-slate-200/50 shadow-sm">
                  {kaiRawFishCount > 0
                    ? 'Heard you caught something! I buy raw fish, and we can haggle the price right in chat — by phone too. Feel free to ask.'
                    : "Hey! I'm Kai, fisherman and beach keeper at East Beach. Catch a fish and I'll buy it — we can even haggle the price in chat. Feel free to ask."}
                </div>
              </div>

              {kaiRawFishCount > 0 ? (
                <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 shadow-xs space-y-2.5">
                  <div className="text-xs font-semibold text-amber-900">
                    {kaiRawFishCount} raw fish in your bucket
                  </div>
                  <p className="text-[11.5px] text-amber-800 leading-snug">
                    Kai is buying. Open the chat and tap Start Haggling on the trade card.
                  </p>
                  <button
                    type="button"
                    data-kai-call-button="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onCallKai?.();
                    }}
                    className="w-full px-4 py-2.5 rounded-full bg-sky-500 hover:bg-sky-600 text-white shadow-sm font-semibold text-xs cursor-pointer active:scale-[0.99] transition-all"
                  >
                    Call Kai — Haggle Now
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    data-kai-call-button="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onCallKai?.();
                    }}
                    className="w-full px-4 py-2.5 rounded-full bg-sky-500 hover:bg-sky-600 text-white shadow-sm font-semibold text-xs cursor-pointer active:scale-[0.99] transition-all"
                  >
                    Call Kai — Chat
                  </button>
                  <button
                    type="button"
                    data-kai-meet-button="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onMeetKai?.();
                    }}
                    className="w-full px-4 py-2.5 rounded-full bg-white hover:bg-sky-50 text-slate-800 border border-slate-200/90 shadow-xs font-semibold text-xs cursor-pointer active:scale-[0.99] transition-all"
                  >
                    Meet Kai at East Beach
                  </button>
                  <p className="text-[11px] text-slate-500 leading-snug px-1">
                    No fish yet? Kai waits at East Beach — follow the marker, or call him first and
                    say hello.
                  </p>
                </div>
              )}

              <p className="text-[10.5px] text-slate-400 leading-snug px-1">
                Phone haggling covers raw fish for CerBucks. Fish NFT trades happen at Kai&apos;s market
                stall in person.
              </p>
            </div>
          )}

          {/* 4. SETTINGS SUB-TAB: Chat, Controls, Graphics, Privacy, Account */}
          {effectiveTab === 'settings' && (() => {
            const activeGraphicsOption =
              GRAPHICS_QUALITY_OPTIONS.find((opt) => opt.id === graphicsQuality) ??
              GRAPHICS_QUALITY_OPTIONS[3];

            const renderToggleSwitch = (
              enabled: boolean,
              onToggle: () => void,
              label: string,
              testAttr: Record<string, string>,
            ) => (
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={label}
                {...testAttr}
                onClick={() => {
                  soundEngine.playUiClick();
                  onToggle();
                }}
                className={`relative w-10 h-[22px] rounded-full shrink-0 transition-colors duration-150 cursor-pointer border ${
                  enabled
                    ? 'bg-[#4bcc00] border-[#5cce14]'
                    : 'bg-[#1c242d] border-white/[0.12] hover:bg-[#242f3b]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`block w-[16px] h-[16px] rounded-full shadow-sm transition-transform duration-150 ${
                    enabled
                      ? 'translate-x-[20px] bg-[#081004]'
                      : 'translate-x-[2px] bg-[#9fb0c2]'
                  }`}
                />
              </button>
            );

            return (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
                {/* 2-Tab Obsidian Segmented Switcher: General | Privacy */}
                <div
                  role="tablist"
                  aria-label="Settings sections"
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08] shrink-0"
                >
                  {(
                    [
                      { id: 'general', label: 'General' },
                      { id: 'privacy', label: 'Privacy' },
                    ] as const
                  ).map((tab) => {
                    const active = settingsSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-settings-tab={tab.id}
                        onClick={() => {
                          soundEngine.playUiTabSwitch(tab.id === 'general' ? -1 : 1);
                          setSettingsSubTab(tab.id);
                        }}
                        className={`py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-xs'
                            : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* TAB CONTENT */}
                <div
                  key={settingsSubTab}
                  className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar space-y-2.5 cerria-tab-enter"
                >
                  {settingsSubTab === 'general' ? (
                    <>
                      {/* GRAPHICS QUALITY */}
                      <section
                        data-settings-section="graphics"
                        className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-white">
                            Graphics quality
                          </span>
                          <span className="text-[11px] font-semibold text-[#5cce14]">
                            {activeGraphicsOption.label}
                          </span>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Graphics quality"
                          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
                        >
                          {GRAPHICS_QUALITY_OPTIONS.map((opt) => {
                            const selected = graphicsQuality === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                data-setting-graphics-option={opt.id}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onChangeGraphicsQuality?.(opt.id);
                                }}
                                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all whitespace-nowrap truncate ${
                                  selected
                                    ? 'bg-[#19212a] text-white ring-1 ring-[#5cce14]/70'
                                    : 'text-[#8796a6] hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#8796a6] leading-snug">
                          {activeGraphicsOption.description}
                        </p>
                      </section>

                      {/* SOUND & VOLUME */}
                      {(onToggleAudio || onChangeVolumePct) && (
                        <section
                          data-settings-section="audio"
                          className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3.5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {isMuted ? (
                                <VolumeX className="w-4 h-4 text-[#8796a6] shrink-0" aria-hidden="true" />
                              ) : (
                                <Volume2 className="w-4 h-4 text-[#5cce14] shrink-0" aria-hidden="true" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold text-white">
                                  City sound
                                </div>
                                <div className="text-[10.5px] text-[#8796a6]">
                                  {isMuted ? 'Muted' : `${audioVolumePct}% volume`}
                                </div>
                              </div>
                            </div>
                            {onToggleAudio &&
                              renderToggleSwitch(
                                !isMuted,
                                onToggleAudio,
                                'Toggle city sound',
                                { 'data-setting-audio-toggle': 'true' },
                              )}
                          </div>

                          {onChangeVolumePct && (
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={isMuted ? 0 : audioVolumePct}
                              onChange={(e) => onChangeVolumePct(Number(e.target.value))}
                              aria-label="Master volume"
                              className="w-full h-1.5 rounded-full appearance-none bg-[#0a0e12] accent-[#5cce14] cursor-pointer"
                            />
                          )}
                        </section>
                      )}

                      {/* ACCOUNT */}
                      <section
                        data-settings-section="account"
                        className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-medium text-[#8796a6]">
                            Signed in as
                          </div>
                          <div className="text-[12px] font-semibold text-white truncate mt-0.5">
                            {connectedAccountEmail || 'Guest Session'}
                          </div>
                        </div>
                        {onLogOut && (
                          <button
                            type="button"
                            data-switch-or-disconnect-wallet-btn="true"
                            data-settings-logout-btn="true"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onLogOut();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#0a0e12] hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 border border-rose-400/25 font-semibold text-[11px] transition-colors cursor-pointer shrink-0"
                          >
                            Log Out
                          </button>
                        )}
                      </section>
                    </>
                  ) : (
                    <>
                      {/* PRIVACY: PERMISSIONS */}
                      <section
                        data-settings-section="privacy"
                        className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3.5 space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="text-[11.5px] font-semibold text-white">
                            Private messages
                          </div>
                          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]">
                            {PRIVATE_MESSAGE_PERMISSION_OPTIONS.map((opt) => {
                              const selected = privacySettings.privateMessages === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  data-setting-privacy-pm={opt.id}
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    onUpdatePrivacySettings?.({ privateMessages: opt.id });
                                  }}
                                  className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap truncate ${
                                    selected
                                      ? 'bg-[#19212a] text-white ring-1 ring-[#5cce14]/65'
                                      : 'text-[#8796a6] hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/[0.07] space-y-1.5">
                          <div className="text-[11.5px] font-semibold text-white">
                            Apartment visits
                          </div>
                          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]">
                            {APARTMENT_VISIT_PERMISSION_OPTIONS.map((opt) => {
                              const selected = privacySettings.apartmentVisits === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  data-setting-privacy-apartment={opt.id}
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    onUpdatePrivacySettings?.({ apartmentVisits: opt.id });
                                  }}
                                  className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap truncate ${
                                    selected
                                      ? 'bg-[#19212a] text-white ring-1 ring-[#5cce14]/65'
                                      : 'text-[#8796a6] hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </section>

                      {/* PRIVACY: VISIBILITY TOGGLES */}
                      <section className="rounded-2xl bg-[#13191f] border border-white/[0.09] divide-y divide-white/[0.07]">
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-white">
                              Allow friend requests
                            </div>
                            <div className="text-[10.5px] text-[#8796a6] leading-snug">
                              Show Add Friend button on your profile
                            </div>
                          </div>
                          {renderToggleSwitch(
                            privacySettings.allowFriendRequests,
                            () =>
                              onUpdatePrivacySettings?.({
                                allowFriendRequests: !privacySettings.allowFriendRequests,
                              }),
                            'Allow friend requests',
                            { 'data-setting-privacy-friend-requests': 'true' },
                          )}
                        </div>

                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-white">
                              Appear online
                            </div>
                            <div className="text-[10.5px] text-[#8796a6] leading-snug">
                              Turn off to appear offline to others
                            </div>
                          </div>
                          {renderToggleSwitch(
                            privacySettings.appearOnline,
                            () =>
                              onUpdatePrivacySettings?.({
                                appearOnline: !privacySettings.appearOnline,
                              }),
                            'Appear online',
                            { 'data-setting-privacy-online': 'true' },
                          )}
                        </div>

                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-white">
                              Hide wallet balances
                            </div>
                            <div className="text-[10.5px] text-[#8796a6] leading-snug">
                              Mask balances until you tap Peek
                            </div>
                          </div>
                          {renderToggleSwitch(
                            privacySettings.hideBalances,
                            () =>
                              onUpdatePrivacySettings?.({
                                hideBalances: !privacySettings.hideBalances,
                              }),
                            'Hide wallet balances',
                            { 'data-setting-privacy-hide-balances': 'true' },
                          )}
                        </div>

                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-white">
                              Show wallet on profile
                            </div>
                            <div className="text-[10.5px] text-[#8796a6] leading-snug">
                              Display address & gift option publicly
                            </div>
                          </div>
                          {renderToggleSwitch(
                            privacySettings.showWalletAddressOnProfile,
                            () =>
                              onUpdatePrivacySettings?.({
                                showWalletAddressOnProfile: !privacySettings.showWalletAddressOnProfile,
                              }),
                            'Show wallet on profile',
                            { 'data-setting-privacy-show-address': 'true' },
                          )}
                        </div>

                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-white">
                              Show items on profile
                            </div>
                            <div className="text-[10.5px] text-[#8796a6] leading-snug">
                              Display asset summary tiles on profile
                            </div>
                          </div>
                          {renderToggleSwitch(
                            privacySettings.showThingsOnProfile,
                            () =>
                              onUpdatePrivacySettings?.({
                                showThingsOnProfile: !privacySettings.showThingsOnProfile,
                              }),
                            'Show items on profile',
                            { 'data-setting-privacy-show-things': 'true' },
                          )}
                        </div>
                      </section>

                      {/* BLOCKED PLAYERS */}
                      <section className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-semibold text-white">
                            Blocked players
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[#8796a6]">
                            {privacySettings.blockedPlayers.length}
                          </span>
                        </div>
                        {privacySettings.blockedPlayers.length === 0 ? (
                          <div
                            data-setting-privacy-blocked-empty="true"
                            className="px-3 py-2 rounded-xl bg-[#0a0e12] border border-dashed border-white/[0.10] text-[10.5px] text-[#8796a6]"
                          >
                            No blocked players. You can block someone from their profile card.
                          </div>
                        ) : (
                          <div
                            data-setting-privacy-blocked-list="true"
                            className="space-y-1.5 max-h-36 overflow-y-auto"
                          >
                            {privacySettings.blockedPlayers.map((entry) => (
                              <div
                                key={entry.id}
                                data-setting-privacy-blocked-item={entry.id}
                                className="px-2.5 py-2 rounded-xl bg-[#0a0e12] border border-white/[0.08] flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-[11.5px] font-semibold text-white truncate">
                                    {entry.name}
                                  </div>
                                  {entry.name.toLowerCase() !== entry.id.toLowerCase() && (
                                    <div className="text-[10px] font-mono text-[#8796a6] truncate">
                                      {entry.id}
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  data-setting-privacy-unblock-btn={entry.id}
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    onUnblockPlayer?.(entry.id);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#19212a] hover:bg-[#232e3b] text-[#dfe5ec] border border-white/[0.10] text-[10.5px] font-semibold cursor-pointer shrink-0 transition-colors"
                                >
                                  Unblock
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
  );

  if (embeddedInPhone) {
    return (
      <div
        role="region"
        aria-label="Social Chat Room"
        data-social-chat-modal="true"
        className="w-full h-full flex flex-col overflow-hidden select-none"
      >
        {innerPanel}
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-hidden={!isOpen}
      aria-label="Social Chat Room"
      data-social-chat-modal="true"
      data-chat-glass-modal="true"
      className={`fixed inset-x-2.5 sm:inset-x-auto sm:left-4 top-[max(0.5rem,var(--safe-top))] sm:top-14 bottom-[calc(64px+var(--safe-bottom))] sm:bottom-[76px] my-auto z-40 sm:w-[356px] max-w-[400px] mx-auto sm:mx-0 max-h-[min(620px,calc(100dvh-4.75rem))] select-none transition-all duration-300 ease-out transform ${
        isOpen
          ? 'translate-x-0 opacity-100 pointer-events-auto'
          : '-translate-x-[120%] opacity-0 pointer-events-none'
      }`}
    >
      {innerPanel}
    </aside>
  );
};
