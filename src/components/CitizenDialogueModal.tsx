import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Wifi, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  CITIZEN_DAILY_GIFT_CATALOG,
  type CitizenGiftReactionTier,
  type CitizenId,
  type CitizenProfile,
  type CitizenFriendshipStore,
  generateCitizenChatReply,
  getCitizenFriendshipRecord,
  getCitizenHeartProgress,
  getCitizenLocalDateKey,
  getCitizenProfile,
  listCitizenDirectory,
  pickCitizenContextualDialogue,
} from '../game/cerriaCitizenRoles';
import type { CaughtFishItem } from '../game/cerriaFishingMarket';
import {
  canLongConversation,
  canPairPose,
  createEmptyNpcClosenessStore,
  getNpcClosenessBand,
  resolveNpcId,
  type NpcClosenessStore,
  type NpcId,
} from '../game/npcClosenessEngine';
import {
  EMPTY_NPC_TOGETHERNESS_STATE,
  type NpcTogethernessStateSnapshot,
} from '../game/npcTogetherness';
import {
  createEmptyNpcPacingStore,
  detectProgressiveChatIntent,
  detectSitNextToMePreference,
  evaluateProgressiveCategoryVerdict,
  getLastCompletedCategoryForNpc,
  isLikelyIndonesianChatInput,
  type NpcPacingStore,
  type PairedPoseCategory,
  type TogethernessActionCategory,
} from '../game/npcTogethernessRegistry';
import { TogethernessDockIcon } from './TogethernessDockIcon';
import {
} from '../game/npcTogethernessSession';
import type { UrbanScooterKind } from '../game/cerriaUrbanScooterRules';
import {
  EMPTY_GIFT_PICKER_HINT,
  canGiftNpcToday,
  filterGiftPickerItems,
  type GiftItemInput,
} from '../game/npcGiftEngine';
import type { NpcEmotionTag } from '../game/npcPersonaRegistry';
import {
  buildNaturalApproachedGreeting,
  buildNpcChatCapabilities,
  buildNpcChatSituation,
  detectRecentIndonesianPreference,
  extractRecentNpcReplyOpenings,
  requestNpcProactiveTopic,
  requestNpcSensoryReaction,
  sendNpcChatMessage,
  type NpcWorldDestination,
  type TariShiftStage,
} from '../game/npcTextChat';
import { NPC_PROACTIVE_TOPIC_EVENT } from '../game/qaDirectorMode';
import {
  appendNpcChatTurns,
  clearNpcChatTranscript,
  loadFreshNpcChatTranscript,
  splitTranscriptForDialogueUi,
} from '../game/npcChatHistoryStore';
import {
  GiftBoxBubbleSvg,
  InteractionRequestBubble,
  type NpcChatVisualPayload,
} from './NpcChatVisualBubbles';
import {
  resolveNpcPhotoUrl,
  useNpcPortraitVersion,
} from '../game/npcPortraitRegistry';

export interface CitizenGiftOutcome {
  accepted: boolean;
  reactionLine: string;
  tier: CitizenGiftReactionTier;
  pointsAwarded: number;
}

export interface NpcOwnedGiftOutcome {
  accepted: boolean;
  reactionLine: string;
  itemName: string;
}

export interface CitizenDialogueModalProps {
  isOpen: boolean;
  citizenId: CitizenId | null;
  accountKey?: string;
  openSeq?: number;
  initialTab?: 'sesi_chat' | 'gift' | 'directory';
  friendshipStore: CitizenFriendshipStore;
  npcClosenessStore?: NpcClosenessStore;
  caughtFishBucket: readonly CaughtFishItem[];
  ownedApparelIds?: readonly string[];
  ownedMerchantItemIds?: readonly string[];
  ownedCafeFoodIds?: readonly string[];
  ownedPairedIds?: readonly string[];
  playerName?: string;
  isRaining: boolean;
  daytimePhase?: 'day' | 'evening' | 'night';
  /** WS29: Current HUD named place label (e.g. "Grand Casino Plaza") and weather label. */
  currentPlaceLabel?: string;
  weatherLabel?: string;
  talkedBonusJustAwarded?: boolean;
  playerBubbleBgColor?: string;
  playerBubbleTextColor?: string;
  onClose: () => void;
  onGiveCatalogGift: (citizenId: CitizenId, giftId: string) => CitizenGiftOutcome;
  onGiveFishGift: (citizenId: CitizenId, fish: CaughtFishItem) => CitizenGiftOutcome;
  onGiveNpcOwnedGift?: (
    npcId: NpcId,
    itemInput: GiftItemInput,
    fishInstanceId?: string,
  ) => NpcOwnedGiftOutcome;
  onNpcConversationTurn?: (
    npcId: NpcId,
    closenessDelta: number,
    emotion: NpcEmotionTag,
  ) => void;
  npcTogethernessState?: NpcTogethernessStateSnapshot;
  playerScooterKind?: UrbanScooterKind | null;
  /** True when opened as a remote phone chat: no togetherness chips and no physical actions can trigger. */
  isPhoneChat?: boolean;
  /** Live per-category pacing/cooldown store from App. */
  npcPacingStore?: NpcPacingStore;
  onToggleNpcWalkTogether?: (
    npcId: NpcId,
    mode?: 'toggle' | 'start_only',
  ) => void | { accepted: boolean; replyLine?: string; ended?: boolean };
  onTriggerNpcPairPose?: (
    npcId: NpcId,
    poseId?: string,
  ) => void | { accepted: boolean; replyLine?: string; ended?: boolean };
  onToggleNpcRideTogether?: (
    npcId: NpcId,
  ) => void | { accepted: boolean; replyLine?: string; ended?: boolean };
  onOpenCategoryPosePicker?: (npcId: NpcId, category: PairedPoseCategory) => void;
  onRecordTogethernessSession?: (npcId: NpcId, category: TogethernessActionCategory) => void;
  /** WS27: Lifted pending dock chip callbacks owned by App (rendered in the world NPC profile dock). */
  onAcceptTogethernessCategory?: (npcId: NpcId, category: TogethernessActionCategory) => void;
  onDeclineTogethernessCategory?: (npcId: NpcId, category: TogethernessActionCategory) => void;
  onOtherTopicChatTurn?: (npcId: NpcId) => void;
  onClearPendingDockChip?: (npcId: NpcId) => void;
  /** WS31: Start or end a bench/seat sit session for this NPC. */
  onStartNpcSit?: (npcId: NpcId, preferNearPlayer: boolean) => void;
  onEndNpcSit?: (npcId: NpcId) => void;
  /** Autonomous worldAction: NPC decides to step away and walk to another spot in the city. */
  onWalkAwayNpc?: (npcId: NpcId) => void;
  /** Autonomous worldAction: NPC decides to lead the player to a public city destination (e.g. Glasshouse Cafe). */
  onLeadToPlaceNpc?: (npcId: NpcId, destination: NpcWorldDestination) => void;
  /** True when the player is currently inside Glasshouse Cafe interior. */
  isInsideGlasshouseCafe?: boolean;
  /** False until the player completes their first Glasshouse Cafe shift order (gates Tari's progressive closeness). */
  tariCafeShiftCompleted?: boolean;
  /** True when this face-to-face session is the player's very first meeting with this named NPC. */
  npcFirstTimeMeet?: boolean;
  /** Tari's shift progression stage for her opening greeting. */
  tariShiftStage?: TariShiftStage;
  /** True if the player already finished an eco-cleanup before meeting Raka for the first time. */
  rakaEcoCleanedBefore?: boolean;
  /** Autonomous worldAction: Tari opens the real Glasshouse Cafe Order Menu so the player can order and watch her brew & serve in 3D. */
  onOpenCafeOrderMenu?: () => void;
  onVisitDirectoryCitizen: (profile: CitizenProfile) => void;
  /** Active Express Delivery order targeted at this citizen NPC. */
  activeDeliveryOrder?: {
    itemLabel: string;
    originLabel: string;
    totalCerbuck: number;
    closenessBonus: number;
    thankYouReply: string;
  } | null;
  onDeliverOrderInChat?: () => void;
  /** CoinGecko x Solana Hackathon District Tour prompt mode when Hana greets after flyover or arrival. */
  districtTourMode?: 'intro' | 'arrived' | null;
  onLeadToCoinGeckoSolanaDistrict?: () => void;
  onOpenTokenCheckFromDialogue?: () => void;
  onOpenCoinGeckoRwaFromDialogue?: () => void;
  onOpenSolanaStoreFromDialogue?: () => void;
}

type CitizenChatTab = 'sesi_chat' | 'gift' | 'directory';

interface CitizenChatEntry {
  id: string;
  role: 'player' | 'npc';
  text: string;
  visual?: NpcChatVisualPayload;
}

export const CitizenDialogueModal: React.FC<CitizenDialogueModalProps> = ({
  isOpen,
  citizenId,
  accountKey = 'guest',
  openSeq = 0,
  initialTab = 'sesi_chat',
  friendshipStore,
  npcClosenessStore,
  caughtFishBucket,
  ownedApparelIds: _ownedApparelIds = [],
  ownedMerchantItemIds: _ownedMerchantItemIds = [],
  ownedCafeFoodIds = [],
  ownedPairedIds,
  playerName = '',
  isRaining,
  daytimePhase = 'day',
  currentPlaceLabel,
  weatherLabel,
  talkedBonusJustAwarded: _talkedBonusJustAwarded = false,
  playerBubbleBgColor: _playerBubbleBgColor = '#fef9c3',
  playerBubbleTextColor: _playerBubbleTextColor = '#0f172a',
  onClose,
  onGiveCatalogGift,
  onGiveFishGift,
  onGiveNpcOwnedGift,
  onNpcConversationTurn,
  npcTogethernessState = EMPTY_NPC_TOGETHERNESS_STATE,
  playerScooterKind = null,
  isPhoneChat = false,
  npcPacingStore,
  onToggleNpcWalkTogether,
  onTriggerNpcPairPose,
  onToggleNpcRideTogether,
  onOpenCategoryPosePicker: _onOpenCategoryPosePicker,
  onRecordTogethernessSession: _onRecordTogethernessSession,
  onAcceptTogethernessCategory,
  onDeclineTogethernessCategory,
  onOtherTopicChatTurn,
  onClearPendingDockChip,
  onStartNpcSit,
  onEndNpcSit,
  onWalkAwayNpc,
  onLeadToPlaceNpc,
  isInsideGlasshouseCafe = false,
  tariCafeShiftCompleted = true,
  npcFirstTimeMeet = false,
  tariShiftStage,
  rakaEcoCleanedBefore = false,
  onOpenCafeOrderMenu,
  onVisitDirectoryCitizen,
  activeDeliveryOrder = null,
  onDeliverOrderInChat,
  districtTourMode = null,
  onLeadToCoinGeckoSolanaDistrict,
  onOpenTokenCheckFromDialogue,
  onOpenCoinGeckoRwaFromDialogue,
  onOpenSolanaStoreFromDialogue,
}) => {
  useNpcPortraitVersion();
  const [activeTab, setActiveTab] = useState<CitizenChatTab>('sesi_chat');
  const [chatHistory, setChatHistory] = useState<CitizenChatEntry[]>([]);
  const [npcFullText, setNpcFullText] = useState<string>('');
  const [npcTypedText, setNpcTypedText] = useState<string>('');
  const [isNpcThinking, setIsNpcThinking] = useState<boolean>(false);
  const [pendingCafeMenuOpen, setPendingCafeMenuOpen] = useState<boolean>(false);
  const effectivePacingStore = npcPacingStore ?? createEmptyNpcPacingStore();
  const [giftFeedback, setGiftFeedback] = useState<{
    citizenId: string;
    accepted: boolean;
    reactionLine: string;
    giftLabel: string;
  } | null>(null);

  const chatScrollEndRef = useRef<HTMLDivElement | null>(null);
  const npcFullTextRef = useRef<string>('');
  npcFullTextRef.current = npcFullText;
  const chatHistoryRef = useRef<CitizenChatEntry[]>([]);
  chatHistoryRef.current = chatHistory;
  const lastNpcEmotionRef = useRef<NpcEmotionTag | null>(null);
  const activeRequestIdRef = useRef<number>(0);
  const worldActionTimerRef = useRef<number | null>(null);
  const clearPendingWorldActionTimer = () => {
    if (worldActionTimerRef.current !== null) {
      window.clearTimeout(worldActionTimerRef.current);
      worldActionTimerRef.current = null;
    }
  };
  useEffect(() => () => clearPendingWorldActionTimer(), []);

  const profile = citizenId ? getCitizenProfile(citizenId) : null;
  const isNpcOpen = Boolean(isOpen && profile);
  const namedNpcId: NpcId | null = profile ? resolveNpcId(profile.id) : null;
  const effectiveClosenessStore = npcClosenessStore ?? createEmptyNpcClosenessStore();

  const todayKey = getCitizenLocalDateKey();
  const record = profile
    ? getCitizenFriendshipRecord(friendshipStore, profile.id)
    : null;
  const progress = getCitizenHeartProgress(record?.points ?? 0);
  const giftedToday = namedNpcId
    ? !canGiftNpcToday(effectiveClosenessStore, namedNpcId)
    : record?.lastGiftDate === todayKey;

  const ownedGiftItems = useMemo(
    () => filterGiftPickerItems(Array.from(new Set(ownedCafeFoodIds))),
    [ownedCafeFoodIds],
  );

  const resolveEffectiveTariStage = (): TariShiftStage => {
    if (tariShiftStage) return tariShiftStage;
    if (!tariCafeShiftCompleted) {
      return isInsideGlasshouseCafe ? 'before_shift_in_cafe' : 'before_shift_outside';
    }
    return 'returning';
  };

  const buildOpeningGreeting = (targetProfile: CitizenProfile): string => {
    const resolvedNamed = resolveNpcId(targetProfile.id);
    if (resolvedNamed) {
      const band = getNpcClosenessBand(effectiveClosenessStore, resolvedNamed);
      const situation = buildNpcChatSituation({
        npcId: resolvedNamed,
        placeLabel: (currentPlaceLabel || '').trim() || targetProfile.districtLabel,
        togethernessState: npcTogethernessState,
        pacingStore: effectivePacingStore,
        giftedToday,
        timePhase: daytimePhase,
        isRaining,
        weatherLabel,
        closenessBand: band,
        lastEmotion: lastNpcEmotionRef.current,
      });
      const greeting = buildNaturalApproachedGreeting({
        npcId: resolvedNamed,
        closenessBand: band,
        situation,
        npcFirstMeet: npcFirstTimeMeet,
        tariShiftStage: resolvedNamed === 'tari' ? resolveEffectiveTariStage() : undefined,
        rakaEcoCleanedBefore: resolvedNamed === 'raka' ? rakaEcoCleanedBefore : undefined,
      });
      return greeting.reply;
    }
    const rec = getCitizenFriendshipRecord(friendshipStore, targetProfile.id);
    const prog = getCitizenHeartProgress(rec.points);
    const dialogue = pickCitizenContextualDialogue({
      citizenId: targetProfile.id,
      hearts: prog.hearts,
      timePhase: daytimePhase,
      isRaining,
      talkedCount: rec.totalTalks,
    });
    return dialogue.greeting;
  };

  const idleProactiveSentRef = useRef<boolean>(false);

  const triggerProactiveTopicNow = (reason: 'idle_pause' | 'qa_manual') => {
    if (!profile || !namedNpcId) return;
    const reqId = activeRequestIdRef.current + 1;
    activeRequestIdRef.current = reqId;
    const prevNpcText = npcFullTextRef.current.trim();
    const baseHistory: CitizenChatEntry[] = prevNpcText
      ? [
          ...chatHistory,
          { id: `npc-prev-${Date.now()}`, role: 'npc', text: prevNpcText },
        ]
      : [...chatHistory];
    if (prevNpcText) {
      setChatHistory(baseHistory);
    }
    setActiveTab('sesi_chat');
    setIsNpcThinking(true);
    setNpcFullText('');
    setNpcTypedText('');

    const band = getNpcClosenessBand(effectiveClosenessStore, namedNpcId);
    const allowLong = canLongConversation(effectiveClosenessStore, namedNpcId);
    const historyTurns = baseHistory.slice(-8).map((h) => ({ role: h.role, text: h.text }));
    const situation = buildNpcChatSituation({
      npcId: namedNpcId,
      placeLabel: (currentPlaceLabel || '').trim() || profile.districtLabel,
      togethernessState: npcTogethernessState,
      pacingStore: effectivePacingStore,
      giftedToday,
      timePhase: daytimePhase,
      isRaining,
      weatherLabel,
      closenessBand: band,
      lastEmotion: lastNpcEmotionRef.current,
    });
    const recentOpenings = extractRecentNpcReplyOpenings(historyTurns, 3);

    void (async () => {
      const result = await requestNpcProactiveTopic({
        npcId: namedNpcId,
        history: historyTurns,
        closenessBand: band,
        canLongConversation: allowLong,
        playerName: playerName || undefined,
        situation,
        recentOpenings,
        triggerReason: reason,
      });
      if (activeRequestIdRef.current !== reqId) return;
      setIsNpcThinking(false);
      if (!result.ok || !result.reply.trim()) return;
      const line = result.reply.trim();
      lastNpcEmotionRef.current = result.emotion;
      onNpcConversationTurn?.(namedNpcId, 0, result.emotion);
      appendNpcChatTurns(accountKey, profile.id, [{ role: 'npc', text: line }]);
      setNpcFullText(line);
      setNpcTypedText('');
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
    })();
  };

  const triggerProactiveTopicRef = useRef(triggerProactiveTopicNow);
  triggerProactiveTopicRef.current = triggerProactiveTopicNow;

  useEffect(() => {
    clearPendingWorldActionTimer();
    if (!isOpen || !profile) return;
    const openReqId = activeRequestIdRef.current + 1;
    activeRequestIdRef.current = openReqId;
    idleProactiveSentRef.current = false;
    setIsNpcThinking(false);
    setPendingCafeMenuOpen(false);
    setActiveTab(initialTab);
    setGiftFeedback(null);
    const { turns: savedTranscript } = loadFreshNpcChatTranscript(accountKey, profile.id);
    if (savedTranscript.length > 0) {
      const { history, latestNpcText } = splitTranscriptForDialogueUi(savedTranscript);
      const lastSavedTurn = savedTranscript[savedTranscript.length - 1];
      const isFreshDeliveryNpcTurn =
        lastSavedTurn?.role === 'npc' &&
        Date.now() - (lastSavedTurn.timestampMs || 0) <= 2500;
      setChatHistory(history);
      setNpcFullText(latestNpcText);
      setNpcTypedText(isFreshDeliveryNpcTurn ? '' : latestNpcText);
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      }, 30);
    } else {
      setChatHistory([]);
      const resolvedNamed = resolveNpcId(profile.id);
      if (resolvedNamed) {
        const band = getNpcClosenessBand(effectiveClosenessStore, resolvedNamed);
        const allowLong = canLongConversation(effectiveClosenessStore, resolvedNamed);
        const situation = buildNpcChatSituation({
          npcId: resolvedNamed,
          placeLabel: (currentPlaceLabel || '').trim() || profile.districtLabel,
          togethernessState: npcTogethernessState,
          pacingStore: effectivePacingStore,
          giftedToday,
          timePhase: daytimePhase,
          isRaining,
          weatherLabel,
          closenessBand: band,
          lastEmotion: lastNpcEmotionRef.current,
        });
        setIsNpcThinking(true);
        setNpcFullText('');
        setNpcTypedText('');
        void (async () => {
          const res = await requestNpcSensoryReaction({
            npcId: resolvedNamed,
            mode: 'greeting_opener',
            eventContext: {
              kind: 'greeting',
              npcFirstMeet: npcFirstTimeMeet,
              tariShiftStage: resolvedNamed === 'tari' ? resolveEffectiveTariStage() : undefined,
              rakaEcoCleanedBefore: resolvedNamed === 'raka' ? rakaEcoCleanedBefore : undefined,
            },
            closenessBand: band,
            canLongConversation: allowLong,
            playerName: playerName || undefined,
            situation,
          });
          if (activeRequestIdRef.current !== openReqId) return;
          setIsNpcThinking(false);
          const greetingLine = res.ok && res.reply.trim() ? res.reply.trim() : buildOpeningGreeting(profile);
          lastNpcEmotionRef.current = res.emotion;
          onNpcConversationTurn?.(resolvedNamed, 0, res.emotion);
          setNpcFullText(greetingLine);
          setNpcTypedText('');
        })();
      } else {
        const greetingText = buildOpeningGreeting(profile);
        setNpcFullText(greetingText);
        setNpcTypedText('');
      }
    }
    // Restore persisted transcript (auto-cleared after 1 full in-game day cycle of inactivity) or show live mood greeting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, citizenId, accountKey, openSeq, initialTab]);

  // Disabled 26s auto-stacking proactive bubbles when player hasn't replied (manual QA trigger still works below).

  // QA Director / manual proactive topic event hook
  useEffect(() => {
    if (!isNpcOpen || !namedNpcId) return;
    const onProactiveEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ npcId?: NpcId }>).detail;
      if (!detail?.npcId || detail.npcId !== namedNpcId) return;
      triggerProactiveTopicRef.current('qa_manual');
    };
    window.addEventListener(NPC_PROACTIVE_TOPIC_EVENT, onProactiveEvent);
    return () => window.removeEventListener(NPC_PROACTIVE_TOPIC_EVENT, onProactiveEvent);
  }, [isNpcOpen, namedNpcId]);

  // Natural, cozy typewriter cadence matching Hana/Kai chat drawer
  useEffect(() => {
    if (!isNpcOpen || !npcFullText) return;
    if (npcTypedText.length >= npcFullText.length) return;
    const prevChar = npcTypedText.length > 0 ? npcFullText[npcTypedText.length - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 110
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 68
          : 28;
    const timer = window.setTimeout(() => {
      setNpcTypedText(npcFullText.slice(0, npcTypedText.length + 1));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isNpcOpen, npcFullText, npcTypedText]);

  const cafeMenuHandlersRef = useRef({ onClose, onOpenCafeOrderMenu });
  cafeMenuHandlersRef.current = { onClose, onOpenCafeOrderMenu };
  const isNpcTypingDone = Boolean(npcFullText) && npcTypedText.length >= npcFullText.length;

  // Open Glasshouse Cafe Order Menu ONLY after Tari finishes typing her hand-off line + natural reading beat
  useEffect(() => {
    if (!isNpcOpen || !pendingCafeMenuOpen) return;
    if (isNpcThinking || !isNpcTypingDone) return;
    const timer = window.setTimeout(() => {
      setPendingCafeMenuOpen(false);
      cafeMenuHandlersRef.current.onClose();
      cafeMenuHandlersRef.current.onOpenCafeOrderMenu?.();
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isNpcOpen, pendingCafeMenuOpen, isNpcThinking, isNpcTypingDone]);

  const submitPlayerQuestion = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !profile || !record) return;
    setPendingCafeMenuOpen(false);
    const prevNpcText = npcFullTextRef.current.trim();
    const nextEntries: CitizenChatEntry[] = [];
    if (prevNpcText) {
      nextEntries.push({
        id: `npc-${Date.now()}-${chatHistory.length}`,
        role: 'npc',
        text: prevNpcText,
      });
    }
    const playerTurnId = `player-${Date.now()}-${chatHistory.length}`;
    nextEntries.push({
      id: playerTurnId,
      role: 'player',
      text: trimmed,
    });
    const updatedHistory = [...chatHistory, ...nextEntries];
    setChatHistory(updatedHistory);
    setActiveTab('sesi_chat');
    appendNpcChatTurns(accountKey, profile.id, [
      { id: playerTurnId, role: 'player', text: trimmed },
    ]);

    // If the player is carrying an Express Delivery order for this NPC and mentions the delivery in chat, complete it immediately!
    if (
      activeDeliveryOrder &&
      !isPhoneChat &&
      /\b(antar|pesanan|order|deliver|delivery|paket|makanan|minuman|kurir|bento|kopi|matcha|latte|espresso)\b/i.test(
        trimmed,
      )
    ) {
      const reply = activeDeliveryOrder.thankYouReply;
      appendNpcChatTurns(accountKey, profile.id, [{ role: 'npc', text: reply }]);
      setNpcFullText(reply);
      setNpcTypedText('');
      onDeliverOrderInChat?.();
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
      return;
    }

    // Ambient citizens (e.g. Raka) stay strictly scripted — NO AI calls.
    if (!namedNpcId) {
      const { reply } = generateCitizenChatReply({
        citizenId: profile.id,
        userText: trimmed,
        hearts: progress.hearts,
        timePhase: daytimePhase,
        isRaining,
        talkedCount: record.totalTalks + chatHistory.length,
      });
      appendNpcChatTurns(accountKey, profile.id, [{ role: 'npc', text: reply }]);
      setNpcFullText(reply);
      setNpcTypedText('');
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
      return;
    }

    clearPendingWorldActionTimer();

    // Paired poses (hold_hands, hug, kiss, dance, sit_together, fun_pose) surface the pose-picker dock chip
    // so the player can pick their favorite animation. Walk, ride, sit, leave, and stop-together go directly
    // to the NPC's AI brain (/api/npc-chat) so the NPC replies naturally and acts of their own accord!
    const lastCompleted = getLastCompletedCategoryForNpc(effectivePacingStore, namedNpcId);
    const progressiveIntent = detectProgressiveChatIntent(trimmed, {
      lastCompletedCategory: lastCompleted?.category ?? null,
      lastCompletedAtMs: lastCompleted?.completedAtMs ?? null,
    });
    const preferIndonesian = isLikelyIndonesianChatInput(
      trimmed,
      chatHistory.filter((h) => h.role === 'player').map((h) => h.text),
    );
    const isPairedPoseIntent =
      progressiveIntent !== null &&
      progressiveIntent !== 'end' &&
      progressiveIntent !== 'sit' &&
      progressiveIntent !== 'walk' &&
      progressiveIntent !== 'ride';
    if (isPairedPoseIntent) {
      const verdict = evaluateProgressiveCategoryVerdict({
        store: effectiveClosenessStore,
        pacingStore: effectivePacingStore,
        npcId: namedNpcId,
        category: progressiveIntent,
        isInPerson: !isPhoneChat,
        playerScooterKind,
        preferIndonesian,
        ownedPairedIds,
      });
      if (verdict.accepted && !isPhoneChat) {
        // Only ONE pending chip at a time; newest acceptance replaces any old chip in the NPC profile dock
        onAcceptTogethernessCategory?.(namedNpcId, progressiveIntent);
      } else {
        onDeclineTogethernessCategory?.(namedNpcId, progressiveIntent);
      }
      const reqId = activeRequestIdRef.current + 1;
      activeRequestIdRef.current = reqId;
      setIsNpcThinking(true);
      setNpcFullText('');
      setNpcTypedText('');
      const band = getNpcClosenessBand(effectiveClosenessStore, namedNpcId);
      const allowLong = canLongConversation(effectiveClosenessStore, namedNpcId);
      const historyTurns = updatedHistory.slice(-8).map((h) => ({ role: h.role, text: h.text }));
      const situation = buildNpcChatSituation({
        npcId: namedNpcId,
        placeLabel: (currentPlaceLabel || '').trim() || profile.districtLabel,
        togethernessState: npcTogethernessState,
        pacingStore: effectivePacingStore,
        giftedToday,
        timePhase: daytimePhase,
        isRaining,
        weatherLabel,
        closenessBand: band,
        lastEmotion: lastNpcEmotionRef.current,
      });
      void (async () => {
        const res = await requestNpcSensoryReaction({
          npcId: namedNpcId,
          mode: 'pair_pose_reaction',
          eventContext: {
            kind: 'pair_pose',
            accepted: verdict.accepted,
            category: progressiveIntent.replace(/_/g, ' '),
            fallbackHint: verdict.replyLine,
          },
          history: historyTurns,
          closenessBand: band,
          canLongConversation: allowLong,
          playerName: playerName || undefined,
          situation,
          preferIndonesian,
        });
        if (activeRequestIdRef.current !== reqId) return;
        setIsNpcThinking(false);
        const replyLine = res.ok && res.reply.trim() ? res.reply.trim() : verdict.replyLine;
        lastNpcEmotionRef.current = res.emotion;
        onNpcConversationTurn?.(namedNpcId, 0, res.emotion);
        appendNpcChatTurns(accountKey, profile.id, [{ role: 'npc', text: replyLine }]);
        setNpcFullText(replyLine);
        setNpcTypedText('');
        window.setTimeout(() => {
          chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }, 40);
      })();
      return;
    }

    // Non-intent turn on another topic: advance pending chip turn counter in App (silently expires at 3 turns)
    if (!isPhoneChat) {
      onOtherTopicChatTurn?.(namedNpcId);
    }

    // Named NPCs use server-side Gemini text chat (/api/npc-chat) with live world capabilities
    // so the NPC can reply naturally and autonomously execute aligned 3D world actions.
    const reqId = activeRequestIdRef.current + 1;
    activeRequestIdRef.current = reqId;
    setIsNpcThinking(true);
    setNpcFullText('');
    setNpcTypedText('');

    const band = getNpcClosenessBand(effectiveClosenessStore, namedNpcId);
    const allowLong = canLongConversation(effectiveClosenessStore, namedNpcId);
    const historyTurns = updatedHistory.slice(-10).map((h) => ({ role: h.role, text: h.text }));
    const situation = buildNpcChatSituation({
      npcId: namedNpcId,
      placeLabel: (currentPlaceLabel || '').trim() || profile.districtLabel,
      togethernessState: npcTogethernessState,
      pacingStore: effectivePacingStore,
      giftedToday,
      timePhase: daytimePhase,
      isRaining,
      weatherLabel,
      closenessBand: band,
      lastEmotion: lastNpcEmotionRef.current,
    });
    const capabilities = buildNpcChatCapabilities({
      npcId: namedNpcId,
      closenessStore: effectiveClosenessStore,
      togethernessState: npcTogethernessState,
      playerScooterKind,
      inPerson: !isPhoneChat,
      isInsideGlasshouseCafe,
      tariCafeShiftCompleted: namedNpcId === 'tari' ? tariCafeShiftCompleted : undefined,
    });
    const recentOpenings = extractRecentNpcReplyOpenings(historyTurns, 3);

    void (async () => {
      const result = await sendNpcChatMessage({
        npcId: namedNpcId,
        message: trimmed,
        history: historyTurns,
        closenessBand: band,
        canLongConversation: allowLong,
        playerName: playerName || undefined,
        situation,
        capabilities,
        recentOpenings,
      });
      if (activeRequestIdRef.current !== reqId) return;
      setIsNpcThinking(false);
      const replyText =
        result.ok && result.reply.trim()
          ? result.reply.trim()
          : generateCitizenChatReply({
              citizenId: profile.id,
              userText: trimmed,
              hearts: progress.hearts,
              timePhase: daytimePhase,
              isRaining,
              talkedCount: record.totalTalks + chatHistory.length,
            }).reply;
      lastNpcEmotionRef.current = result.emotion;
      onNpcConversationTurn?.(namedNpcId, result.closenessDelta, result.emotion);
      appendNpcChatTurns(accountKey, profile.id, [{ role: 'npc', text: replyText }]);
      setNpcFullText(replyText);
      setNpcTypedText('');
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);

      // Autonomous worldAction chosen by the NPC (aligned with her words, validated by server & engine).
      const worldAction = result.worldAction ?? 'none';
      if (worldAction === 'open_cafe_menu' && !isPhoneChat) {
        onClearPendingDockChip?.(namedNpcId);
        setPendingCafeMenuOpen(true);
      } else if (worldAction === 'lead_to_place' && !isPhoneChat) {
        const dest = result.worldDestination ?? 'glasshouse_cafe';
        onClearPendingDockChip?.(namedNpcId);
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onLeadToPlaceNpc?.(namedNpcId, dest);
          onClose();
        }, 1350);
      } else if (worldAction === 'walk_away' && !isPhoneChat) {
        onClearPendingDockChip?.(namedNpcId);
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onWalkAwayNpc?.(namedNpcId);
          onClose();
        }, 1800);
      } else if (worldAction === 'end_chat') {
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onClose();
        }, 1800);
      } else if (worldAction === 'start_walk' && !isPhoneChat) {
        onClearPendingDockChip?.(namedNpcId);
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onToggleNpcWalkTogether?.(namedNpcId, 'start_only');
        }, 1350);
      } else if (worldAction === 'start_ride' && !isPhoneChat) {
        onClearPendingDockChip?.(namedNpcId);
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onToggleNpcRideTogether?.(namedNpcId);
        }, 1350);
      } else if (worldAction === 'sit_nearby' && !isPhoneChat) {
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          onStartNpcSit?.(namedNpcId, detectSitNextToMePreference(trimmed));
        }, 1100);
      } else if (worldAction === 'stop_together' && !isPhoneChat) {
        onClearPendingDockChip?.(namedNpcId);
        worldActionTimerRef.current = window.setTimeout(() => {
          worldActionTimerRef.current = null;
          if (npcTogethernessState.ridingNpcId === namedNpcId && onToggleNpcRideTogether) {
            onToggleNpcRideTogether(namedNpcId);
          } else if (npcTogethernessState.walkingNpcId === namedNpcId && onToggleNpcWalkTogether) {
            onToggleNpcWalkTogether(namedNpcId);
          } else if (npcTogethernessState.sittingNpcId === namedNpcId && onEndNpcSit) {
            onEndNpcSit(namedNpcId);
          }
        }, 1200);
      } else if (!isPhoneChat && result.action === 'ride_together') {
        onAcceptTogethernessCategory?.(namedNpcId, 'ride');
      } else if (!isPhoneChat && result.action === 'walk_together') {
        onAcceptTogethernessCategory?.(namedNpcId, 'walk');
      } else if (!isPhoneChat && result.action === 'end_togetherness') {
        onClearPendingDockChip?.(namedNpcId);
        if (npcTogethernessState.ridingNpcId === namedNpcId && onToggleNpcRideTogether) {
          onToggleNpcRideTogether(namedNpcId);
        } else if (npcTogethernessState.walkingNpcId === namedNpcId && onToggleNpcWalkTogether) {
          onToggleNpcWalkTogether(namedNpcId);
        }
      }
    })();
  };

  const submitPlayerQuestionRef = useRef(submitPlayerQuestion);
  submitPlayerQuestionRef.current = submitPlayerQuestion;

  useEffect(() => {
    if (!isNpcOpen) return;
    const onUserChat = (ev: Event) => {
      const text = (ev as CustomEvent<{ text?: string }>).detail?.text?.trim();
      if (!text) return;
      submitPlayerQuestionRef.current(text);
    };
    const onDockInteractionRequest = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          npcId?: string;
          kind?: 'pair_pose';
          targetEntity?: unknown;
        }>
      ).detail;
      if (!detail || !namedNpcId || detail.npcId !== namedNpcId) return;
      setActiveTab('sesi_chat');
      const reqId = activeRequestIdRef.current + 1;
      activeRequestIdRef.current = reqId;
      const accepted = canPairPose(effectiveClosenessStore, namedNpcId);
      const prevNpcText = npcFullTextRef.current.trim();
      const baseHistory: CitizenChatEntry[] = [...chatHistoryRef.current];
      if (prevNpcText) {
        baseHistory.push({ id: `npc_${Date.now()}_prev`, role: 'npc', text: prevNpcText });
      }
      baseHistory.push({
        id: `player_interact_${Date.now()}`,
        role: 'player',
        text: 'Pair Pose?',
        visual: { kind: 'interaction', emoji: '🤝✨', label: 'Pair Pose?' },
      });
      setChatHistory(baseHistory);
      appendNpcChatTurns(accountKey, profile?.id ?? namedNpcId, [
        {
          role: 'player',
          text: 'Pair Pose?',
          visual: { kind: 'interaction', emoji: '🤝✨', label: 'Pair Pose?' },
        },
      ]);
      setIsNpcThinking(true);
      setNpcFullText('');
      setNpcTypedText('');
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);

      const band = getNpcClosenessBand(effectiveClosenessStore, namedNpcId);
      const allowLong = canLongConversation(effectiveClosenessStore, namedNpcId);
      const historyTurns = baseHistory.slice(-8).map((h) => ({ role: h.role, text: h.text }));
      const preferIndonesian = detectRecentIndonesianPreference(historyTurns);
      const situation = buildNpcChatSituation({
        npcId: namedNpcId,
        placeLabel: (currentPlaceLabel || '').trim() || profile?.districtLabel || 'Central Plaza',
        togethernessState: npcTogethernessState,
        pacingStore: effectivePacingStore,
        giftedToday,
        timePhase: daytimePhase,
        isRaining,
        weatherLabel,
        closenessBand: band,
        lastEmotion: lastNpcEmotionRef.current,
      });

      void (async () => {
        const res = await requestNpcSensoryReaction({
          npcId: namedNpcId,
          mode: 'pair_pose_reaction',
          eventContext: {
            kind: 'pair_pose',
            accepted,
            category: 'pair pose',
          },
          history: historyTurns,
          closenessBand: band,
          canLongConversation: allowLong,
          playerName: playerName || undefined,
          situation,
          preferIndonesian,
        });
        if (activeRequestIdRef.current !== reqId) return;
        setIsNpcThinking(false);
        const reply = res.ok && res.reply.trim()
          ? res.reply.trim()
          : accepted
            ? "Sounds fun! Pick our pose!"
            : "Let's chat a bit more first—we'll do a pose sometime!";
        lastNpcEmotionRef.current = res.emotion;
        onNpcConversationTurn?.(namedNpcId, 0, res.emotion);
        appendNpcChatTurns(accountKey, profile?.id ?? namedNpcId, [{ role: 'npc', text: reply }]);
        setNpcFullText(reply);
        setNpcTypedText('');
        window.setTimeout(() => {
          chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }, 40);
        if (accepted) {
          window.setTimeout(() => {
            onClose();
            window.dispatchEvent(
              new CustomEvent('npc-chat-open-pair-pose-catalog', {
                detail: { npcId: namedNpcId, targetEntity: detail.targetEntity },
              }),
            );
          }, 950);
        }
      })();
    };
    const onDockGiftSent = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          npcId?: string;
          itemName?: string;
          accepted?: boolean;
          reactionLine?: string;
        }>
      ).detail;
      if (!detail || !namedNpcId || detail.npcId !== namedNpcId) return;
      setActiveTab('sesi_chat');
      const reqId = activeRequestIdRef.current + 1;
      activeRequestIdRef.current = reqId;
      const itemName = detail.itemName || 'Gift';
      const accepted = Boolean(detail.accepted);
      const prevNpcText = npcFullTextRef.current.trim();
      const baseHistory: CitizenChatEntry[] = [...chatHistoryRef.current];
      if (prevNpcText) {
        baseHistory.push({ id: `npc_${Date.now()}_prev`, role: 'npc', text: prevNpcText });
      }
      baseHistory.push({
        id: `player_gift_${Date.now()}`,
        role: 'player',
        text: `Sent a gift: ${itemName}`,
        visual: { kind: 'gift_box', itemName },
      });
      setChatHistory(baseHistory);
      appendNpcChatTurns(accountKey, profile?.id ?? namedNpcId, [
        {
          role: 'player',
          text: `Sent a gift: ${itemName}`,
          visual: { kind: 'gift_box', itemName },
        },
      ]);
      setIsNpcThinking(true);
      setNpcFullText('');
      setNpcTypedText('');
      window.setTimeout(() => {
        chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);

      const band = getNpcClosenessBand(effectiveClosenessStore, namedNpcId);
      const allowLong = canLongConversation(effectiveClosenessStore, namedNpcId);
      const historyTurns = baseHistory.slice(-8).map((h) => ({ role: h.role, text: h.text }));
      const preferIndonesian = detectRecentIndonesianPreference(historyTurns);
      const situation = buildNpcChatSituation({
        npcId: namedNpcId,
        placeLabel: (currentPlaceLabel || '').trim() || profile?.districtLabel || 'Central Plaza',
        togethernessState: npcTogethernessState,
        pacingStore: effectivePacingStore,
        giftedToday: accepted || giftedToday,
        timePhase: daytimePhase,
        isRaining,
        weatherLabel,
        closenessBand: band,
        lastEmotion: lastNpcEmotionRef.current,
      });

      void (async () => {
        const res = await requestNpcSensoryReaction({
          npcId: namedNpcId,
          mode: 'gift_reaction',
          eventContext: {
            kind: 'gift',
            itemName,
            accepted,
            alreadyGiftedToday: !accepted,
            fallbackHint: detail.reactionLine,
          },
          history: historyTurns,
          closenessBand: band,
          canLongConversation: allowLong,
          playerName: playerName || undefined,
          situation,
          preferIndonesian,
        });
        if (activeRequestIdRef.current !== reqId) return;
        setIsNpcThinking(false);
        const reply =
          res.ok && res.reply.trim()
            ? res.reply.trim()
            : detail.reactionLine ||
              (accepted
                ? `Oh, ${itemName}! That really brightened my mood—thanks!`
                : `Aw, save the ${itemName} for tomorrow—you already treated me today!`);
        lastNpcEmotionRef.current = res.emotion;
        onNpcConversationTurn?.(namedNpcId, 0, res.emotion);
        appendNpcChatTurns(accountKey, profile?.id ?? namedNpcId, [{ role: 'npc', text: reply }]);
        setNpcFullText(reply);
        setNpcTypedText('');
        window.setTimeout(() => {
          chatScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }, 40);
      })();
    };
    window.addEventListener('citizen-dialogue-user-chat', onUserChat);
    window.addEventListener('npc-chat-interaction-request', onDockInteractionRequest);
    window.addEventListener('npc-chat-gift-sent', onDockGiftSent);
    return () => {
      window.removeEventListener('citizen-dialogue-user-chat', onUserChat);
      window.removeEventListener('npc-chat-interaction-request', onDockInteractionRequest);
      window.removeEventListener('npc-chat-gift-sent', onDockGiftSent);
    };
  }, [
    isNpcOpen,
    namedNpcId,
    effectiveClosenessStore,
    effectivePacingStore,
    npcTogethernessState,
    currentPlaceLabel,
    daytimePhase,
    isRaining,
    weatherLabel,
    giftedToday,
    playerName,
    accountKey,
    onClose,
    onNpcConversationTurn,
    profile?.id,
    profile?.districtLabel,
  ]);

  const handleClearChat = () => {
    if (!profile) return;
    soundEngine.playUiClick();
    clearNpcChatTranscript(accountKey, profile.id);
    activeRequestIdRef.current += 1;
    lastNpcEmotionRef.current = null;
    setIsNpcThinking(false);
    setChatHistory([]);
    setNpcFullText(buildOpeningGreeting(profile));
    setNpcTypedText('');
  };

  const directoryEntries = listCitizenDirectory(friendshipStore, todayKey);
  const activeFeedback =
    profile && giftFeedback && giftFeedback.citizenId === profile.id ? giftFeedback : null;

  const handleOwnedGiftClick = (
    itemInput: GiftItemInput,
    giftLabel: string,
    fishInstanceId?: string,
  ) => {
    if (!profile || !namedNpcId || !onGiveNpcOwnedGift) return;
    soundEngine.playUiClick();
    const outcome = onGiveNpcOwnedGift(namedNpcId, itemInput, fishInstanceId);
    setGiftFeedback({
      citizenId: profile.id,
      accepted: outcome.accepted,
      reactionLine: outcome.reactionLine,
      giftLabel,
    });
  };

  const handleAmbientCatalogGiftClick = (giftId: string, giftLabel: string) => {
    if (!profile) return;
    const outcome = onGiveCatalogGift(profile.id, giftId);
    setGiftFeedback({
      citizenId: profile.id,
      accepted: outcome.accepted,
      reactionLine: outcome.reactionLine,
      giftLabel,
    });
  };

  const handleAmbientFishGiftClick = (fish: CaughtFishItem) => {
    if (!profile) return;
    const outcome = onGiveFishGift(profile.id, fish);
    setGiftFeedback({
      citizenId: profile.id,
      accepted: outcome.accepted,
      reactionLine: outcome.reactionLine,
      giftLabel: `${fish.speciesName} (${fish.weightKg.toFixed(1)}kg)`,
    });
  };

  const hasAnyOwnedNamedGift = ownedGiftItems.length > 0;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-hidden={!isNpcOpen}
      aria-label={profile ? `Chat with ${profile.name}` : 'Citizen Chat'}
      data-citizen-chat-modal="true"
      data-chat-glass-modal="true"
      className={`fixed inset-x-2.5 sm:inset-x-auto sm:left-4 top-[max(0.5rem,var(--safe-top))] sm:top-14 bottom-[calc(64px+var(--safe-bottom))] sm:bottom-[76px] my-auto z-40 sm:w-[356px] max-w-[400px] mx-auto sm:mx-0 max-h-[min(620px,calc(100dvh-4.75rem))] flex flex-col select-none transition-all duration-300 ease-out transform ${
        isNpcOpen
          ? 'translate-x-0 opacity-100 pointer-events-auto'
          : '-translate-x-[120%] opacity-0 pointer-events-none'
      }`}
    >
      {profile && (
        <div className="relative flex-1 flex flex-col rounded-[32px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] text-white overflow-hidden min-h-0">
          {/* Top Status Strip: CERRIA OS + Close Icon */}
          <div className="shrink-0 flex items-center justify-between text-[10.5px] font-medium px-4 pt-3 pb-1.5 text-white/90">
            <div className="flex items-center gap-1.5">
              <Wifi className="w-3 h-3 text-white/85" aria-hidden="true" />
              <span className="tracking-wide font-semibold">CERRIA OS</span>
            </div>
            <button
              type="button"
              data-citizen-chat-close="true"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="w-6 h-6 rounded-full flex items-center justify-center border bg-white/12 hover:bg-rose-500/35 border-white/20 text-white/90 hover:text-white cursor-pointer active:scale-90 transition-all shrink-0"
              aria-label="Close Citizen Chat"
              title="Close"
            >
              <X className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
            </button>
          </div>

          {/* Active Chat Person Header (no visible closeness indicators) */}
          <div className="shrink-0 flex items-center justify-between gap-2.5 px-3.5 py-2 border-b border-white/12">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={resolveNpcPhotoUrl(profile.id, 'avatar')}
                alt={profile.name}
                draggable={false}
                className="w-9 h-9 rounded-full object-cover object-center shadow-sm shrink-0 ring-1 ring-white/25"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white leading-tight truncate">
                  {profile.name}
                </div>
                <div className="text-[10px] text-white/65 leading-tight truncate">
                  {profile.roleBadge} · {profile.districtLabel}
                </div>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0" />
          </div>

          {/* Tab Viewport */}
          <div className="flex-1 flex flex-col overflow-hidden bg-transparent min-h-0">
            {activeTab === 'sesi_chat' && (
              <div className="flex-1 flex flex-col justify-between min-h-0">
                {activeDeliveryOrder && !isPhoneChat && (
                  <div
                    data-citizen-chat-delivery-banner="true"
                    className="mx-3.5 mt-2.5 p-2.5 rounded-2xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-between gap-2.5 shrink-0"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                        EXPRESS DELIVERY FOR {profile.name.toUpperCase()}
                      </div>
                      <div className="text-[11px] font-semibold text-white truncate">
                        {activeDeliveryOrder.itemLabel}
                      </div>
                      <div className="text-[10px] text-sky-200/85">
                        {activeDeliveryOrder.totalCerbuck} CerBucks
                      </div>
                    </div>
                    <button
                      type="button"
                      data-citizen-chat-deliver-btn="true"
                      onClick={() => {
                        soundEngine.playUiConfirm();
                        const deliveryLine = `Hi ${profile.name}, here's your ${activeDeliveryOrder.itemLabel} from ${activeDeliveryOrder.originLabel}!`;
                        const reply = activeDeliveryOrder.thankYouReply;
                        setChatHistory((prev) => {
                          const next = [...prev];
                          if (npcFullText.trim()) {
                            next.push({
                              id: `npc_${Date.now()}_prev`,
                              role: 'npc',
                              text: npcFullText,
                            });
                          }
                          next.push({
                            id: `player_delivery_${Date.now()}`,
                            role: 'player',
                            text: deliveryLine,
                          });
                          return next;
                        });
                        appendNpcChatTurns(accountKey, profile.id, [
                          { role: 'player', text: deliveryLine },
                          { role: 'npc', text: reply },
                        ]);
                        setNpcFullText(reply);
                        setNpcTypedText('');
                        onDeliverOrderInChat?.();
                        window.setTimeout(() => {
                          chatScrollEndRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'end',
                          });
                        }, 40);
                      }}
                      className="px-3 py-1.5 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer active:scale-95 transition-all shrink-0 shadow-sm"
                    >
                      Deliver Order
                    </button>
                  </div>
                )}
                {/* Scrollable Chat History + Active Typewriter Reply */}
                <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 min-h-0">
                  {chatHistory.map((entry) =>
                    entry.role === 'player' ? (
                      <div key={entry.id} className="flex flex-col items-end">
                        <div className="flex items-center gap-1.5 mb-1 px-1.5">
                          <span className="text-[10px] font-semibold text-white/75">You</span>
                          <span className="text-[9.5px] text-white/45">Sent</span>
                        </div>
                        <div
                          data-player-chat-bubble="true"
                          className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-tr-sm bg-sky-500 text-white shadow-sm"
                        >
                          {entry.visual?.kind === 'gift_box' ? (
                            <GiftBoxBubbleSvg itemName={entry.visual.itemName || entry.text} />
                          ) : entry.visual?.kind === 'interaction' ? (
                            <InteractionRequestBubble
                              emoji={entry.visual.emoji || '🤝✨'}
                              label={entry.visual.label || entry.text}
                            />
                          ) : (
                            <p className="text-xs font-medium leading-relaxed">
                              {entry.text}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div key={entry.id} className="flex flex-col items-start">
                        <div className="flex items-center gap-1.5 mb-1 px-1.5">
                          <span className="text-[10px] font-semibold text-white/75">
                            {profile.name}
                          </span>
                          <span className="text-[9.5px] text-white/45">
                            {profile.districtLabel}
                          </span>
                        </div>
                        <div className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#eef0f4]/92 text-slate-900 border border-white/80 shadow-sm">
                          <p className="text-xs font-medium leading-relaxed text-slate-900">
                            {entry.text}
                          </p>
                        </div>
                      </div>
                    ),
                  )}

                  {/* Active NPC Typewriter Speech Bubble or Thinking Indicator */}
                  <div className="flex flex-col items-start">
                    <div className="flex items-center gap-1.5 mb-1 px-1.5 flex-wrap">
                      <span className="text-[10px] font-semibold text-white/75">
                        {profile.name}
                      </span>
                      <span className="text-[9.5px] text-white/45 truncate">
                        {profile.districtLabel}
                      </span>
                    </div>
                    <div
                      data-npc-chat-bubble="true"
                      className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#eef0f4]/92 text-slate-900 border border-white/80 shadow-sm"
                    >
                      {isNpcThinking ? (
                        <p className="text-xs font-medium leading-relaxed text-slate-500">
                          Typing...
                        </p>
                      ) : (
                        <p className="text-xs font-medium leading-relaxed text-slate-900">
                          {npcTypedText}
                          {npcTypedText.length < npcFullText.length && (
                            <span className="inline-block w-1.5 h-3.5 rounded-full bg-sky-500 ml-0.5 align-middle animate-pulse" />
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div ref={chatScrollEndRef} />
                </div>

                {/* Active Togetherness Session Status + End-Session Control (pending chips live in the NPC profile dock per WS27; NEVER shown in phone chat) */}
                <div className="px-3.5 py-2.5 border-t border-white/10 shrink-0 bg-black/15 space-y-1.5">
                  {namedNpcId && !isPhoneChat &&
                    (() => {
                      const showStopPairPose =
                        npcTogethernessState.pairPoseNpcId === namedNpcId &&
                        Boolean(onTriggerNpcPairPose);
                      if (!showStopPairPose) return null;

                      return (
                        <div
                          className="space-y-1.5 pb-1 border-b border-white/10"
                          data-npc-togetherness-actions="true"
                          data-npc-chat-session-controls="true"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            {showStopPairPose && onTriggerNpcPairPose && (
                              <button
                                type="button"
                                data-npc-pair-pose-btn="true"
                                aria-label="Stop pose"
                                title="Stop pose"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onTriggerNpcPairPose(namedNpcId);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[10.5px] font-semibold cursor-pointer transition-colors bg-amber-500/30 hover:bg-amber-500/45 text-amber-100 border border-amber-300/45"
                              >
                                <TogethernessDockIcon kind="end" className="w-4 h-4 shrink-0" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  {namedNpcId === 'hana' && !isPhoneChat && districtTourMode && (
                    <div
                      className="pb-2 border-b border-white/10 space-y-1.5"
                      data-hana-district-tour-actions="true"
                    >
                      <div className="text-[10.5px] font-medium text-emerald-200/90">
                        {districtTourMode === 'intro'
                          ? 'Quick tour actions — or chat freely with Hana below'
                          : 'You arrived at North West Avenue — explore both pavilions'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {districtTourMode === 'intro' && onLeadToCoinGeckoSolanaDistrict && (
                          <button
                            type="button"
                            data-hana-lead-district-btn="true"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onLeadToCoinGeckoSolanaDistrict();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            Lead the way, Hana!
                          </button>
                        )}
                        {districtTourMode === 'intro' && onOpenTokenCheckFromDialogue && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onOpenTokenCheckFromDialogue();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            Check a token first (3s)
                          </button>
                        )}
                        {onOpenCoinGeckoRwaFromDialogue && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onOpenCoinGeckoRwaFromDialogue();
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                              districtTourMode === 'arrived'
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                : 'bg-white/10 hover:bg-white/20 text-white/90 border border-white/15'
                            }`}
                          >
                            CoinGecko RWA Pavilion (N-01)
                          </button>
                        )}
                        {districtTourMode === 'arrived' && onOpenSolanaStoreFromDialogue && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onOpenSolanaStoreFromDialogue();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            Solana Flagship Store (N-02)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      data-citizen-clear-chat-btn="true"
                      onClick={handleClearChat}
                      className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/18 text-white/75 hover:text-white border border-white/15 text-[10px] font-semibold cursor-pointer inline-flex items-center transition-colors shrink-0"
                    >
                      <span>Clear chat</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'gift' && (
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 min-h-0">
                <div className="p-3 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white/90">
                    {giftedToday
                      ? `You already gave ${profile.name} a gift today.`
                      : `Choose an item to give ${profile.name} today.`}
                  </div>
                </div>

                {activeFeedback && (
                  <div className="p-3 rounded-2xl bg-white/12 border border-sky-300/35 space-y-1">
                    <div className="text-[10.5px] font-medium text-white/65">
                      {activeFeedback.giftLabel}
                    </div>
                    <p className="text-xs font-medium text-white/95 leading-relaxed">
                      “{activeFeedback.reactionLine}”
                    </p>
                  </div>
                )}

                {namedNpcId && onGiveNpcOwnedGift ? (
                  <>
                    {!hasAnyOwnedNamedGift ? (
                      <div className="p-3 rounded-2xl bg-white/8 border border-dashed border-white/20 text-xs font-medium text-white/70 leading-relaxed">
                        {EMPTY_GIFT_PICKER_HINT}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-[10.5px] font-semibold text-white/65 px-0.5">
                          Gifts ({ownedGiftItems.length})
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {ownedGiftItems.map((item) => (
                            <button
                              key={item.itemId}
                              type="button"
                              disabled={giftedToday}
                              onClick={() => handleOwnedGiftClick(item.itemId, item.name)}
                              className={`p-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                                giftedToday
                                  ? 'bg-white/5 border-white/10 opacity-45 cursor-not-allowed'
                                  : 'bg-white/10 hover:bg-white/18 border-white/15 hover:border-sky-300/50 cursor-pointer'
                              }`}
                            >
                              <div className="text-xs font-semibold text-white truncate">
                                {item.name}
                              </div>
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-semibold shrink-0">
                                Give
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="text-[10.5px] font-semibold text-white/65 px-0.5">
                        Town Keepsakes &amp; Refreshments
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {CITIZEN_DAILY_GIFT_CATALOG.map((gift) => (
                          <button
                            key={gift.id}
                            type="button"
                            disabled={giftedToday}
                            onClick={() => handleAmbientCatalogGiftClick(gift.id, gift.label)}
                            className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                              giftedToday
                                ? 'bg-white/5 border-white/10 opacity-45 cursor-not-allowed'
                                : 'bg-white/10 hover:bg-white/18 border-white/15 hover:border-sky-300/50 cursor-pointer active:scale-[0.99]'
                            }`}
                          >
                            <span className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-base shrink-0">
                              {gift.emoji}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">
                                {gift.label}
                              </div>
                              <div className="text-[10px] text-white/60 line-clamp-1">
                                {gift.description}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[10.5px] font-semibold text-white/65 px-0.5">
                        Fresh Catch ({caughtFishBucket.length} in Bucket)
                      </div>
                      {caughtFishBucket.length === 0 ? (
                        <div className="p-3 rounded-2xl bg-white/8 border border-dashed border-white/20 text-xs font-medium text-white/65">
                          Catch fish at NW Oasis Lake or East Beach to gift fresh fish!
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2">
                          {caughtFishBucket.slice(0, 8).map((fish) => (
                            <button
                              key={fish.id}
                              type="button"
                              disabled={giftedToday}
                              onClick={() => handleAmbientFishGiftClick(fish)}
                              className={`p-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                                giftedToday
                                  ? 'bg-white/5 border-white/10 opacity-45 cursor-not-allowed'
                                  : 'bg-white/10 hover:bg-white/18 border-white/15 hover:border-sky-300/50 cursor-pointer'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">
                                  {fish.speciesName}
                                </div>
                                <div className="text-[10px] text-white/60">
                                  {fish.rarity} · {fish.weightKg.toFixed(1)}kg
                                </div>
                              </div>
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-semibold shrink-0">
                                Give
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'directory' && (
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 min-h-0">
                <div className="p-3 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white">Cerria City Residents</div>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {directoryEntries.map((entry) => {
                    const isCurrent = entry.profile.id === profile.id;
                    return (
                      <div
                        key={entry.profile.id}
                        className={`p-3 rounded-2xl border flex items-start justify-between gap-2 transition-all ${
                          isCurrent
                            ? 'bg-sky-500/20 border-sky-300/50 ring-1 ring-sky-300/30'
                            : 'bg-white/10 border-white/15'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <img
                              src={resolveNpcPhotoUrl(entry.profile.id, 'avatar')}
                              alt={entry.profile.name}
                              draggable={false}
                              className="w-7 h-7 rounded-full object-cover object-center ring-1 ring-white/25 shrink-0"
                            />
                            <span className="text-xs font-semibold text-white truncate">
                              {entry.profile.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-white/60 truncate mt-0.5">
                            {entry.profile.roleBadge} · {entry.profile.districtLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onVisitDirectoryCitizen(entry.profile)}
                          className="px-2.5 py-1 rounded-full bg-sky-500 hover:bg-sky-400 text-white text-[10px] font-semibold shadow-xs cursor-pointer transition-colors shrink-0"
                        >
                          Visit
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
