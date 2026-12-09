import {
  isHighTierMerchantNpc,
  resolveNpcId,
  type ClosenessBand,
  type NpcClosenessStore,
  type NpcId,
} from './npcClosenessEngine';
import {
  getNpcPersona,
  normalizeNpcEmotionTag,
  type NpcEmotionTag,
} from './npcPersonaRegistry';
import type { NpcTogethernessStateSnapshot } from './npcTogetherness';
import { evaluateTogethernessInvitation } from './npcTogethernessSession';
import type { UrbanScooterKind } from './cerriaUrbanScooterRules';
import {
  TOGETHERNESS_ACTION_LABELS,
  getLastCompletedCategoryForNpc,
  type NpcPacingStore,
} from './npcTogethernessRegistry';
import { ensureAllNpcPersonasRegistered } from './personas/index';
import {
  buildLocalProactiveTopic,
  type ProactiveTopicTriggerReason,
} from './npcProactiveTopics';
import { resolveApiUrl } from '../lib/apiUrl';

/**
 * Client-side Gemini Text Chat (Foundation F2 + WS29 Situational Awareness)
 * =========================================================================
 * - Sends text chat turns for the 7 named NPCs to server-side `/api/npc-chat`.
 * - Never holds or exposes any API key in the browser.
 * - Attaches a per-turn `situation` sense block + `recentOpenings` so the NPC
 *   always knows where she is, what she is doing, and avoids repeating openings.
 */

export type NpcSituationActivity =
  | 'standing_in_territory'
  | 'walking_with_player'
  | 'riding_as_passenger'
  | 'just_got_off_scooter'
  | 'in_session_pose'
  | 'seated_on_bench';

export type NpcLiveMoodTag =
  | 'upbeat'
  | 'relaxed'
  | 'cozy'
  | 'playful'
  | 'thoughtful'
  | 'shy'
  | 'tired'
  | 'guarded'
  | 'touched';

export interface NpcLiveMoodSnapshot {
  moodTag: NpcLiveMoodTag;
  moodLabel: string;
  sensoryCue: string;
  energyLevel: 'low' | 'medium' | 'high';
  emotion: NpcEmotionTag;
}

export interface NpcChatSituation {
  placeLabel: string;
  activity: NpcSituationActivity;
  timePhase: 'day' | 'evening' | 'night';
  weather: string;
  lastSharedEvent: string | null;
  nearbyObjects?: string | null;
  moodTag?: NpcLiveMoodTag;
  moodLabel?: string;
  moodCue?: string;
  lastEmotion?: NpcEmotionTag;
}

export interface NpcTextChatHistoryTurn {
  role: 'player' | 'npc';
  text: string;
}

const JUST_GOT_OFF_WINDOW_MS = 5 * 60 * 1000;
const RECENT_EVENT_WINDOW_MS = 15 * 60 * 1000;

function formatElapsedMinutesAgo(ageMs: number): string {
  if (ageMs < 45_000) return 'just now';
  const mins = Math.max(1, Math.round(ageMs / 60_000));
  return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
}

const NIGHT_OWL_NPCS: ReadonlySet<NpcId> = new Set(['mira', 'raka', 'kenji']);

/**
 * Synthesizes an NPC's live mood ("suasana hati") from real world senses
 * (time, weather, activity, location, emotional momentum, gift warmth, and closeness)
 * so greetings, gift reactions, and pair-pose responses feel alive instead of templated.
 */
export function computeNpcLiveMood(params: {
  npcId: NpcId;
  closenessBand?: ClosenessBand;
  situation: Pick<NpcChatSituation, 'placeLabel' | 'activity' | 'timePhase' | 'weather'>;
  lastEmotion?: NpcEmotionTag | null;
  giftedToday?: boolean;
  nowMs?: number;
}): NpcLiveMoodSnapshot {
  const { npcId, situation, lastEmotion, giftedToday } = params;
  const band: ClosenessBand = params.closenessBand ?? 'acquaintance';
  const rainy = /rain|storm|drizzle/i.test(situation.weather || '');
  const windyOrCloudy = /fog|cloud|wind|overcast/i.test(situation.weather || '');
  const activity = situation.activity;
  const timePhase = situation.timePhase;

  // 1. Carry genuine emotional momentum from the previous turn if expressive
  if (lastEmotion === 'annoyed') {
    return {
      moodTag: 'guarded',
      moodLabel: 'a little guarded and cool-headed',
      sensoryCue: 'still slightly prickly from earlier, speaking briefly and testing the vibe',
      energyLevel: 'low',
      emotion: 'annoyed',
    };
  }
  if (lastEmotion === 'sad') {
    return {
      moodTag: 'thoughtful',
      moodLabel: 'quiet and reflective',
      sensoryCue: 'a bit soft-spoken and reflective, appreciating gentle company',
      energyLevel: 'low',
      emotion: 'sad',
    };
  }
  if (lastEmotion === 'shy') {
    return {
      moodTag: 'shy',
      moodLabel: 'warmly bashful and slightly flustered',
      sensoryCue: 'feeling a soft rush of shyness, smiling a little while trying to stay composed',
      energyLevel: 'medium',
      emotion: 'shy',
    };
  }
  if (lastEmotion === 'laugh') {
    return {
      moodTag: 'playful',
      moodLabel: 'lighthearted and playfully amused',
      sensoryCue: 'still grinning from a fun moment, upbeat and easy to tease with',
      energyLevel: 'high',
      emotion: 'laugh',
    };
  }
  if (lastEmotion === 'awkward') {
    return {
      moodTag: 'guarded',
      moodLabel: 'slightly self-conscious and careful',
      sensoryCue: 'warming back up after a slightly awkward beat, polite and observant',
      energyLevel: 'low',
      emotion: 'awkward',
    };
  }

  // 2. Active shared moments heighten the mood
  if (activity === 'riding_as_passenger' || activity === 'walking_with_player') {
    return {
      moodTag: 'playful',
      moodLabel: 'breezy and enjoying the company',
      sensoryCue:
        activity === 'riding_as_passenger'
          ? 'feeling the city breeze on the ride, lively and smiling'
          : 'matching steps together in good spirits, relaxed and chatty',
      energyLevel: 'high',
      emotion: 'happy',
    };
  }
  if (activity === 'in_session_pose') {
    return {
      moodTag: band === 'close' || band === 'trusted' ? 'shy' : 'playful',
      moodLabel: band === 'close' || band === 'trusted' ? 'warm and a little bashful' : 'playful and spirited',
      sensoryCue: 'caught up in a fun shared moment together',
      energyLevel: 'high',
      emotion: band === 'close' || band === 'trusted' ? 'shy' : 'happy',
    };
  }
  if (activity === 'seated_on_bench') {
    return {
      moodTag: 'relaxed',
      moodLabel: 'unhurried and content',
      sensoryCue: 'settled comfortably on a seat, enjoying a quiet breather',
      energyLevel: 'low',
      emotion: 'happy',
    };
  }

  // 3. Gift received earlier today leaves a warm afterglow
  if (giftedToday) {
    return {
      moodTag: 'touched',
      moodLabel: 'warmly appreciative and in great spirits',
      sensoryCue: 'still smiling from the thoughtful gift received earlier today',
      energyLevel: 'medium',
      emotion: 'happy',
    };
  }

  // 4. Weather + time-of-day + persona temperament
  if (rainy) {
    return {
      moodTag: 'cozy',
      moodLabel: 'cozy and mellow in the rain',
      sensoryCue: 'listening to the rain, feeling unhurried and inclined toward warm, gentle talk',
      energyLevel: 'low',
      emotion: 'neutral',
    };
  }

  if (timePhase === 'night') {
    if (NIGHT_OWL_NPCS.has(npcId)) {
      return {
        moodTag: 'relaxed',
        moodLabel: 'chill and comfortably awake in the night air',
        sensoryCue: 'enjoying the calm night vibe, unhurried and open to easy banter',
        energyLevel: 'medium',
        emotion: 'happy',
      };
    }
    return {
      moodTag: 'tired',
      moodLabel: 'winding down and softly mellow',
      sensoryCue: 'a bit sleepy as the evening gets late, speaking gently and calmly',
      energyLevel: 'low',
      emotion: 'neutral',
    };
  }

  if (timePhase === 'evening') {
    return {
      moodTag: 'relaxed',
      moodLabel: 'easygoing and warmed by the evening breeze',
      sensoryCue: 'unwinding as the day slows down, friendly and conversational',
      energyLevel: 'medium',
      emotion: 'happy',
    };
  }

  // Daytime clear / cloudy — rotate subtly across natural daily moods using time bucket + npc hash
  const bucket = Math.floor((params.nowMs ?? Date.now()) / (3 * 60 * 1000));
  const seed = npcId.charCodeAt(0) + npcId.charCodeAt(npcId.length - 1) + bucket;
  if (windyOrCloudy || seed % 3 === 1) {
    return {
      moodTag: 'relaxed',
      moodLabel: 'laid-back and easygoing',
      sensoryCue: 'taking the afternoon at a relaxed pace, happy to chat casually',
      energyLevel: 'medium',
      emotion: 'neutral',
    };
  }
  if (seed % 3 === 2 && (band === 'friendly' || band === 'close' || band === 'trusted')) {
    return {
      moodTag: 'playful',
      moodLabel: 'cheerful and playfully upbeat',
      sensoryCue: 'in a bright, teasing mood and glad to see a familiar face',
      energyLevel: 'high',
      emotion: 'happy',
    };
  }
  return {
    moodTag: 'upbeat',
    moodLabel: 'bright and approachable',
    sensoryCue: 'feeling fresh and welcoming in the daylight',
    energyLevel: 'medium',
    emotion: 'happy',
  };
}

/**
 * Builds the compact per-turn `situation` object purely from existing live state
 * (togetherness snapshot, HUD place label, pacing store, time/weather, live mood).
 */
export function buildNpcChatSituation(params: {
  npcId: NpcId;
  placeLabel: string;
  togethernessState: NpcTogethernessStateSnapshot;
  pacingStore?: NpcPacingStore;
  giftedToday?: boolean;
  timePhase: 'day' | 'evening' | 'night';
  isRaining: boolean;
  weatherLabel?: string;
  closenessBand?: ClosenessBand;
  lastEmotion?: NpcEmotionTag | null;
  nowMs?: number;
}): NpcChatSituation {
  const nowMs = params.nowMs ?? Date.now();
  const cleanPlace = (params.placeLabel || '').trim() || 'Central Plaza';
  const weather =
    (params.weatherLabel || '').trim() || (params.isRaining ? 'rainy' : 'clear');
  const lastCompleted = params.pacingStore
    ? getLastCompletedCategoryForNpc(params.pacingStore, params.npcId)
    : null;
  const lastAgeMs =
    lastCompleted && Number.isFinite(lastCompleted.completedAtMs)
      ? Math.max(0, nowMs - lastCompleted.completedAtMs)
      : null;

  let activity: NpcSituationActivity = 'standing_in_territory';
  if (params.togethernessState.ridingNpcId === params.npcId) {
    activity = 'riding_as_passenger';
  } else if (params.togethernessState.sittingNpcId === params.npcId) {
    activity = 'seated_on_bench';
  } else if (params.togethernessState.pairPoseNpcId === params.npcId) {
    activity = 'in_session_pose';
  } else if (params.togethernessState.walkingNpcId === params.npcId) {
    activity = 'walking_with_player';
  } else if (
    lastCompleted?.category === 'ride' &&
    lastAgeMs !== null &&
    lastAgeMs <= JUST_GOT_OFF_WINDOW_MS
  ) {
    activity = 'just_got_off_scooter';
  }

  let lastSharedEvent: string | null = null;
  if (lastCompleted && lastAgeMs !== null && lastAgeMs <= RECENT_EVENT_WINDOW_MS) {
    const ago = formatElapsedMinutesAgo(lastAgeMs);
    if (lastCompleted.category === 'ride') {
      lastSharedEvent =
        activity === 'riding_as_passenger'
          ? `started riding together on the scooter ${ago}`
          : `rode together and got off here ${ago}`;
    } else if (lastCompleted.category === 'walk') {
      lastSharedEvent = `walked together here ${ago}`;
    } else {
      const catLabel = TOGETHERNESS_ACTION_LABELS[lastCompleted.category].toLowerCase();
      lastSharedEvent = `shared a ${catLabel} moment together ${ago}`;
    }
  } else if (params.giftedToday) {
    lastSharedEvent = 'received a gift from the player today';
  }

  const mood = computeNpcLiveMood({
    npcId: params.npcId,
    closenessBand: params.closenessBand,
    situation: {
      placeLabel: cleanPlace,
      activity,
      timePhase: params.timePhase,
      weather,
    },
    lastEmotion: params.lastEmotion,
    giftedToday: params.giftedToday,
    nowMs,
  });

  return {
    placeLabel: cleanPlace,
    activity,
    timePhase: params.timePhase,
    weather,
    lastSharedEvent,
    nearbyObjects: params.togethernessState.nearbySeatsSummary ?? null,
    moodTag: mood.moodTag,
    moodLabel: mood.moodLabel,
    moodCue: mood.sensoryCue,
    ...(params.lastEmotion ? { lastEmotion: params.lastEmotion } : {}),
  };
}

/**
 * Extracts the NPC's last N reply openings (first clause / up to 6 words)
 * for the server anti-repetition guard.
 */
export function extractRecentNpcReplyOpenings(
  history: readonly NpcTextChatHistoryTurn[],
  maxCount: number = 3,
): string[] {
  const openings: string[] = [];
  const seen = new Set<string>();
  for (let i = history.length - 1; i >= 0 && openings.length < maxCount; i--) {
    const turn = history[i];
    if (!turn || turn.role !== 'npc') continue;
    const clean = turn.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const clause = clean.split(/[.!?—\n]/)[0]?.trim() || clean;
    const words = clause.split(' ').slice(0, 6).join(' ').slice(0, 48).trim();
    const key = words.toLowerCase();
    if (!words || seen.has(key)) continue;
    seen.add(key);
    openings.push(words);
  }
  return openings.reverse();
}

export type NpcWorldAction =
  | 'none'
  | 'end_chat'
  | 'walk_away'
  | 'start_walk'
  | 'start_ride'
  | 'sit_nearby'
  | 'stop_together'
  | 'lead_to_place'
  | 'open_cafe_menu'
  | 'open_kai_catalog'
  | 'open_kai_haggle'
  | 'open_central_plaza_catalog'
  | 'open_west_plaza_catalog';

export type NpcWorldDestination =
  | 'glasshouse_cafe'
  | 'west_plaza'
  | 'central_plaza'
  | 'beach_club'
  | 'grand_casino';

const VALID_NPC_WORLD_ACTIONS: ReadonlySet<string> = new Set([
  'none',
  'end_chat',
  'walk_away',
  'start_walk',
  'start_ride',
  'sit_nearby',
  'stop_together',
  'lead_to_place',
  'open_cafe_menu',
  'open_kai_catalog',
  'open_kai_haggle',
  'open_central_plaza_catalog',
  'open_west_plaza_catalog',
]);

const VALID_NPC_WORLD_DESTINATIONS: ReadonlySet<string> = new Set([
  'glasshouse_cafe',
  'west_plaza',
  'central_plaza',
  'beach_club',
  'grand_casino',
]);

export function normalizeNpcWorldAction(raw: unknown): NpcWorldAction {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (VALID_NPC_WORLD_ACTIONS.has(clean)) {
      return clean as NpcWorldAction;
    }
  }
  return 'none';
}

export function normalizeNpcWorldDestination(raw: unknown): NpcWorldDestination | null {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (VALID_NPC_WORLD_DESTINATIONS.has(clean)) {
      return clean as NpcWorldDestination;
    }
  }
  return null;
}

export interface NpcChatCapabilities {
  inPerson: boolean;
  isMerchantOnDuty: boolean;
  canWalkNow: boolean;
  walkBlockedReason?: 'not_close_enough' | 'merchant_duty' | 'phone_chat' | 'already_active' | null;
  canRideNow: boolean;
  rideBlockedReason?:
    | 'no_scooter_bike'
    | 'not_close_enough'
    | 'merchant_duty'
    | 'phone_chat'
    | 'already_active'
    | null;
  canSitNow: boolean;
  nearestSeatLabel?: string | null;
  isWalkingWithPlayer?: boolean;
  isRidingWithPlayer?: boolean;
  isSittingNow?: boolean;
  isInsideGlasshouseCafe?: boolean;
  /** False for Tari until the player completes their first Glasshouse Cafe barista shift. */
  tariCafeShiftCompleted?: boolean;
  /** Number of non-minted raw fish currently in the player's bucket when speaking to Kai. */
  kaiSellableFishCount?: number;
}

/**
 * Computes live physical-action eligibility flags for an NPC so `/api/npc-chat`
 * can let the NPC decide freely (`worldAction`) while staying 100% grounded in
 * Cerria's real closeness, vehicle, seat, and merchant-duty rules.
 */
export function buildNpcChatCapabilities(params: {
  npcId: NpcId;
  closenessStore: NpcClosenessStore;
  togethernessState: NpcTogethernessStateSnapshot;
  playerScooterKind: UrbanScooterKind | null;
  inPerson: boolean;
  isInsideGlasshouseCafe?: boolean;
  tariCafeShiftCompleted?: boolean;
  kaiSellableFishCount?: number;
}): NpcChatCapabilities {
  const {
    npcId,
    closenessStore,
    togethernessState,
    playerScooterKind,
    inPerson,
    isInsideGlasshouseCafe = false,
    tariCafeShiftCompleted,
    kaiSellableFishCount,
  } = params;
  const isMerchantOnDuty = isHighTierMerchantNpc(npcId);
  const isTariStrangerLocked = npcId === 'tari' && tariCafeShiftCompleted === false;
  const isWalkingWithPlayer = togethernessState.walkingNpcId === npcId;
  const isRidingWithPlayer = togethernessState.ridingNpcId === npcId;
  const isSittingNow = togethernessState.sittingNpcId === npcId;

  const walkDecision =
    inPerson && !isTariStrangerLocked
      ? evaluateTogethernessInvitation({
          store: closenessStore,
          npcId,
          kind: 'walk',
          playerScooterKind,
        })
      : null;
  const rideDecision =
    inPerson && !isTariStrangerLocked
      ? evaluateTogethernessInvitation({
          store: closenessStore,
          npcId,
          kind: 'ride',
          playerScooterKind,
        })
      : null;

  return {
    inPerson,
    isMerchantOnDuty,
    canWalkNow:
      !isTariStrangerLocked &&
      Boolean(walkDecision?.accepted) &&
      !isWalkingWithPlayer &&
      !isRidingWithPlayer,
    walkBlockedReason: !inPerson
      ? 'phone_chat'
      : isTariStrangerLocked
        ? 'not_close_enough'
        : isWalkingWithPlayer || isRidingWithPlayer
          ? 'already_active'
          : walkDecision?.reason === 'merchant_role_restricted'
            ? 'merchant_duty'
            : walkDecision?.reason === 'closeness_too_low'
              ? 'not_close_enough'
              : null,
    canRideNow: !isTariStrangerLocked && Boolean(rideDecision?.accepted) && !isRidingWithPlayer,
    rideBlockedReason: !inPerson
      ? 'phone_chat'
      : isTariStrangerLocked
        ? 'not_close_enough'
        : isRidingWithPlayer
          ? 'already_active'
          : rideDecision?.reason === 'requires_electric_scooter_bike'
            ? 'no_scooter_bike'
            : rideDecision?.reason === 'merchant_role_restricted'
              ? 'merchant_duty'
              : rideDecision?.reason === 'closeness_too_low'
                ? 'not_close_enough'
                : null,
    canSitNow: !isMerchantOnDuty && inPerson && Boolean(togethernessState.hasFreeSeatNearby) && !isSittingNow,
    nearestSeatLabel: togethernessState.nearestFreeSeatLabel ?? null,
    isWalkingWithPlayer,
    isRidingWithPlayer,
    isSittingNow,
    isInsideGlasshouseCafe,
    tariCafeShiftCompleted: npcId === 'tari' ? tariCafeShiftCompleted : undefined,
    kaiSellableFishCount:
      npcId === 'kai' && typeof kaiSellableFishCount === 'number'
        ? Math.max(0, Math.floor(kaiSellableFishCount))
        : undefined,
  };
}

export interface SendNpcChatParams {
  npcId: string;
  message: string;
  history?: NpcTextChatHistoryTurn[];
  closenessBand: ClosenessBand;
  canLongConversation: boolean;
  playerName?: string;
  situation?: NpcChatSituation;
  capabilities?: NpcChatCapabilities;
  recentOpenings?: string[];
  fetchImpl?: typeof fetch;
}

export type NpcChatActionVerdict = 'ride_together' | 'walk_together' | 'end_togetherness';

export function normalizeNpcChatAction(raw: unknown): NpcChatActionVerdict | null {
  if (raw === 'ride_together' || raw === 'walk_together' || raw === 'end_togetherness') {
    return raw;
  }
  return null;
}

export interface NpcChatClientResult {
  ok: boolean;
  npcId: NpcId | null;
  reply: string;
  emotion: NpcEmotionTag;
  closenessDelta: number;
  fallback: boolean;
  /** Optional togetherness verdict action returned by `/api/npc-chat`. */
  action?: NpcChatActionVerdict | null;
  /** Autonomous 3D world action chosen by the NPC and validated by the server. */
  worldAction?: NpcWorldAction;
  /** Verified public city destination when worldAction === 'lead_to_place'. */
  worldDestination?: NpcWorldDestination | null;
}

function buildClientFallback(
  npcId: NpcId,
  closenessBand: ClosenessBand,
  reason: string,
  recentOpenings?: readonly string[],
): NpcChatClientResult {
  console.warn('[npc-chat] client fallback reply used', {
    npcId,
    closenessBand,
    reason,
  });
  ensureAllNpcPersonasRegistered();
  const pack = getNpcPersona(npcId);
  const bank = pack?.fallbackReplies?.[closenessBand] ?? [];
  const recentSet = new Set(
    (recentOpenings ?? []).map((op) => op.trim().toLowerCase().slice(0, 24)),
  );
  const fresh = bank.filter((line) => !recentSet.has(line.trim().toLowerCase().slice(0, 24)));
  const pool = fresh.length > 0 ? fresh : bank;
  const reply =
    pool.length > 0
      ? pool[Math.abs(recentSet.size + Date.now()) % pool.length]
      : `Good to see you! Let's chat more when you have a moment.`;
  return {
    ok: true,
    npcId,
    reply,
    emotion:
      closenessBand === 'friendly' || closenessBand === 'close' || closenessBand === 'trusted'
        ? 'happy'
        : 'neutral',
    closenessDelta: 1,
    fallback: true,
  };
}

function clampClientDelta(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-3, Math.min(6, Math.round(num)));
}

/**
 * Sends a player chat turn to `/api/npc-chat` for one of the 7 named NPCs.
 * Ambient or unknown NPC IDs are rejected without calling the server.
 */
export async function sendNpcChatMessage(
  params: SendNpcChatParams,
): Promise<NpcChatClientResult> {
  const npcId = resolveNpcId(params.npcId);
  const message = params.message.trim();
  if (!npcId || !message) {
    return {
      ok: false,
      npcId: null,
      reply: '',
      emotion: 'neutral',
      closenessDelta: 0,
      fallback: true,
    };
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const recentOpenings =
    params.recentOpenings && params.recentOpenings.length > 0
      ? params.recentOpenings.slice(-3)
      : extractRecentNpcReplyOpenings(params.history ?? [], 3);

  try {
    const res = await fetchFn(resolveApiUrl('/api/npc-chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        npcId,
        message,
        history: (params.history ?? []).slice(-10),
        closenessBand: params.closenessBand,
        canLongConversation: params.canLongConversation,
        ...(params.playerName ? { playerName: params.playerName } : {}),
        ...(params.situation ? { situation: params.situation } : {}),
        ...(params.capabilities ? { capabilities: params.capabilities } : {}),
        ...(recentOpenings.length > 0 ? { recentOpenings } : {}),
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      reply?: string;
      emotion?: unknown;
      closenessDelta?: unknown;
      fallback?: boolean;
      action?: unknown;
      worldAction?: unknown;
      worldDestination?: unknown;
    };

    if (res.ok && data?.ok && typeof data.reply === 'string' && data.reply.trim()) {
      return {
        ok: true,
        npcId,
        reply: data.reply.trim(),
        emotion: normalizeNpcEmotionTag(data.emotion),
        closenessDelta: clampClientDelta(data.closenessDelta),
        fallback: Boolean(data.fallback),
        action: normalizeNpcChatAction(data.action),
        worldAction: normalizeNpcWorldAction(data.worldAction),
        worldDestination: normalizeNpcWorldDestination(data.worldDestination),
      };
    }
    return buildClientFallback(npcId, params.closenessBand, `http_${res.status}`, recentOpenings);
  } catch (err) {
    // Fall back gracefully if offline / network error
    return buildClientFallback(
      npcId,
      params.closenessBand,
      err instanceof Error ? err.message : 'network_error',
      recentOpenings,
    );
  }
}

export interface RequestNpcProactiveTopicParams {
  npcId: string;
  history?: NpcTextChatHistoryTurn[];
  closenessBand: ClosenessBand;
  canLongConversation: boolean;
  playerName?: string;
  situation: NpcChatSituation;
  recentOpenings?: string[];
  triggerReason?: ProactiveTopicTriggerReason;
  fetchImpl?: typeof fetch;
}

/**
 * Requests a natural, persona-grounded proactive conversation starter from `/api/npc-chat`
 * (`mode: 'proactive_opener'`), falling back cleanly to `buildLocalProactiveTopic` when
 * offline or when the API key is unavailable.
 */
export async function requestNpcProactiveTopic(
  params: RequestNpcProactiveTopicParams,
): Promise<NpcChatClientResult> {
  const npcId = resolveNpcId(params.npcId);
  if (!npcId) {
    return {
      ok: false,
      npcId: null,
      reply: '',
      emotion: 'neutral',
      closenessDelta: 0,
      fallback: true,
    };
  }

  const recentOpenings =
    params.recentOpenings && params.recentOpenings.length > 0
      ? params.recentOpenings.slice(-3)
      : extractRecentNpcReplyOpenings(params.history ?? [], 3);

  const localTopic = buildLocalProactiveTopic({
    npcId,
    closenessBand: params.closenessBand,
    situation: params.situation,
    playerName: params.playerName,
    recentOpenings,
    triggerReason: params.triggerReason,
  });

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(resolveApiUrl('/api/npc-chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        npcId,
        mode: 'proactive_opener',
        message: '',
        history: (params.history ?? []).slice(-8),
        closenessBand: params.closenessBand,
        canLongConversation: params.canLongConversation,
        ...(params.playerName ? { playerName: params.playerName } : {}),
        situation: params.situation,
        ...(recentOpenings.length > 0 ? { recentOpenings } : {}),
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      reply?: string;
      emotion?: unknown;
      fallback?: boolean;
    };

    if (
      res.ok &&
      data?.ok &&
      !data.fallback &&
      typeof data.reply === 'string' &&
      data.reply.trim()
    ) {
      return {
        ok: true,
        npcId,
        reply: data.reply.trim(),
        emotion: normalizeNpcEmotionTag(data.emotion),
        closenessDelta: 0,
        fallback: false,
      };
    }
  } catch {
    // Fall back cleanly to persona-situational local proactive topic below
  }

  return {
    ok: true,
    npcId,
    reply: localTopic.reply,
    emotion: localTopic.emotion,
    closenessDelta: 0,
    fallback: true,
  };
}

export type NpcSensoryReactionMode =
  | 'greeting_opener'
  | 'gift_reaction'
  | 'pair_pose_reaction';

export type KaiMeetingStage =
  | 'first_meet_no_fish'
  | 'first_meet_with_fish'
  | 'returning';

export type TariShiftStage =
  | 'before_shift_in_cafe'
  | 'before_shift_outside'
  | 'just_finished_shift'
  | 'returning';

export interface NpcSensoryEventContext {
  kind: 'greeting' | 'gift' | 'pair_pose';
  itemName?: string;
  accepted?: boolean;
  category?: string;
  alreadyGiftedToday?: boolean;
  isFavorite?: boolean;
  fallbackHint?: string;
  kaiMeetingStage?: KaiMeetingStage;
  sellableFishCount?: number;
  npcFirstMeet?: boolean;
  tariShiftStage?: TariShiftStage;
  rakaEcoCleanedBefore?: boolean;
}

const CLIENT_INDONESIAN_HINT_PATTERN =
  /\b(hai|halo|kamu|aku|gue|lo|gak|nggak|lagi|apa|gimana|bagaimana|kenapa|mau|yuk|ayo|makasih|terima\s*kasih|banget|nih|dong|deh|sih|jalan|bareng|hadiah|pose|foto|kopi|kafe|santai|selamat)\b/i;

export function detectRecentIndonesianPreference(
  history?: readonly NpcTextChatHistoryTurn[],
): boolean {
  if (!Array.isArray(history) || history.length === 0) return false;
  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (!turn?.text) continue;
    if (CLIENT_INDONESIAN_HINT_PATTERN.test(turn.text)) return true;
  }
  return false;
}

function pickNonRepeatingLine(
  candidates: readonly string[],
  recentOpenings: readonly string[] | undefined,
  seed: number,
): string {
  const recentSet = new Set(
    (recentOpenings ?? []).map((s) => s.trim().toLowerCase().slice(0, 22)),
  );
  const fresh = candidates.filter(
    (line) => !recentSet.has(line.trim().toLowerCase().slice(0, 22)),
  );
  const pool = fresh.length > 0 ? fresh : candidates;
  if (pool.length === 0) return "Hey! What's up?";
  return pool[Math.abs(seed) % pool.length];
}

/**
 * Builds a natural, reactive greeting when the PLAYER walks up to start a chat
 * on a fresh or auto-cleared session — responding like a real person being approached
 * ("Hey! What's up?", "Oh hey, how's your day going?") shaped by live mood instead of
 * reciting an unprompted scenery monologue.
 */
export function buildNaturalApproachedGreeting(params: {
  npcId: NpcId;
  closenessBand?: ClosenessBand;
  situation: NpcChatSituation;
  mood?: NpcLiveMoodSnapshot;
  preferIndonesian?: boolean;
  recentOpenings?: readonly string[];
  kaiMeetingStage?: KaiMeetingStage;
  npcFirstMeet?: boolean;
  tariShiftStage?: TariShiftStage;
  rakaEcoCleanedBefore?: boolean;
  nowMs?: number;
}): { reply: string; emotion: NpcEmotionTag; mood: NpcLiveMoodSnapshot } {
  const mood =
    params.mood ??
    computeNpcLiveMood({
      npcId: params.npcId,
      closenessBand: params.closenessBand,
      situation: params.situation,
      lastEmotion: params.situation.lastEmotion,
      nowMs: params.nowMs,
    });
  const seed =
    Math.floor((params.nowMs ?? Date.now()) / 1000) +
    params.npcId.charCodeAt(0) * 13 +
    (params.recentOpenings?.length ?? 0) * 7;

  const isNight = params.situation.timePhase === 'night';
  const isEvening = params.situation.timePhase === 'evening';
  const timeWordId = isNight ? 'malam ini' : isEvening ? 'sore ini' : 'hari ini';
  const timeWordEn = isNight ? 'tonight' : isEvening ? 'this evening' : 'today';

  // Dedicated, time-aware first-meeting scenarios for Kai at Beachfront Harbor
  if (params.npcId === 'kai' && params.kaiMeetingStage === 'first_meet_no_fish') {
    const reply = params.preferIndonesian
      ? isNight
        ? 'Malam! Aku Kai dari Harbor Fish Market—kalau mau coba mancing pakai joran starter di dermaga atau danau, bawa hasil tangkapannya ke sini buat nego harga, atau bilang aja kalau mau cek Katalog Kai!'
        : isEvening
          ? 'Sore! Kenalin, aku Kai di Harbor Fish Market—cobain lempar kail pakai joran starter di dermaga atau danau, nanti ikannya bisa kita nego di sini dan kamu juga bisa minta lihat Katalog Kai kapan aja.'
          : 'Hai! Kenalin, aku Kai penjaga Harbor Fish Market—kamu bisa langsung mancing di dermaga atau NW Fishing Lake pakai joran starter, nanti hasil tangkapannya bawa ke sini buat nego harga atau minta lihat Katalog Kai!'
      : isNight
        ? "Evening! I'm Kai from the Harbor Fish Market—if you cast your starter rod off the pier or NW Fishing Lake, bring your catch back here to haggle, or just ask anytime to browse my Gear Catalog."
        : isEvening
          ? "Hey, nice evening down at the harbor! I'm Kai—try casting your starter rod off the pier or NW Fishing Lake, bring your catch back to haggle with me, or ask to check my Gear Catalog anytime."
          : "Hey there! I'm Kai from the Harbor Fish Market—cast your starter rod off the pier or NW Fishing Lake anytime, bring your catches here to haggle, or ask to see my Gear Catalog when you want to upgrade your rod.";
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'kai' && params.kaiMeetingStage === 'first_meet_with_fish') {
    const reply = params.preferIndonesian
      ? isNight
        ? 'Malam! Aku Kai dari Harbor Fish Market—wah kelihatannya udah dapat tangkapan ya? Ngobrol santai dulu boleh, atau bilang aja kalau mau nego jual ikannya dan lihat upgrade joran di katalog!'
        : 'Hai! Kenalin, aku Kai dari Harbor Fish Market—wah udah bawa tangkapan segar tuh! Mau ngobrol santai dulu, nego jual ikannya di sini, atau intip upgrade alat pancing di katalogku?'
      : isNight
        ? "Hey, quiet night on the pier! I'm Kai from the Harbor Fish Market—looks like you already landed a catch. Feel free to hang out, tell me when you want to haggle for it, or ask to peek at my Gear Catalog!"
        : "Hey there! I'm Kai from the Harbor Fish Market—looks like you've already got a fresh catch with you. Just say the word if you want to haggle a price or check out rod upgrades in my catalog!";
    return { reply, emotion: 'happy', mood };
  }

  // Dedicated 3-stage shift scenarios for Tari at Glasshouse Cafe
  if (params.npcId === 'tari' && params.tariShiftStage === 'before_shift_in_cafe') {
    const reply = params.preferIndonesian
      ? `Halo, selamat datang di Glasshouse Cafe! Aku Tari—${timeWordId} mau pesan kopi hangat, atau cobain shift barista singkat di papan kasir buat dapat CerBucks & XP?`
      : `Hey, welcome to Glasshouse Cafe! I'm Tari—feel like ordering a coffee ${timeWordEn}, or trying a quick barista shift on the counter board to earn CerBucks & XP?`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'tari' && params.tariShiftStage === 'before_shift_outside') {
    const reply = params.preferIndonesian
      ? `Hai! Kenalin, aku Tari dari Glasshouse Cafe di West Plaza—kapan-kapan mampir ya buat ngopi atau cobain shift barista singkat!`
      : `Hey! I'm Tari from Glasshouse Cafe on West Plaza—drop by anytime for a coffee or a quick barista shift!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'tari' && params.tariShiftStage === 'just_finished_shift') {
    const reply = params.preferIndonesian
      ? `Eh, makasih banyak ya udah bantuin shift barista pertamamu! Sekarang kita resmi jadi partner shift—kapan aja mau ngobrol santai atau pesan kopi, bilang aja!`
      : `Hey, thanks so much for helping out on your first barista shift! Now that we're official shift buddies, feel free to chat freely or grab a coffee anytime!`;
    return { reply, emotion: 'happy', mood };
  }

  // First-time introductions for Nadia & Job-Network Citizens (Raka, Bima, Kenji, Mira)
  if (params.npcId === 'nadia' && params.npcFirstMeet) {
    const reply = params.preferIndonesian
      ? `Hai, selamat datang di Central Plaza! Aku Nadia—kalau ${timeWordId} mau lihat katalog Red Studio, Bites & Sips, atau Glow Studio, bilang aja ya; aku simpan kontakmu juga buat kerjaan butik nanti!`
      : `Hey, welcome to Central Plaza! I'm Nadia—just say the word if you want to browse Red Studio, Bites & Sips, or Glow Studio ${timeWordEn}, and I'll keep your number in case I need a Boutique Runner!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'raka' && params.npcFirstMeet) {
    const reply = params.preferIndonesian
      ? params.rakaEcoCleanedBefore
        ? `Halo, aku Raka—jaga keamanan Beach Club di sini. Dengar-dengar kamu udah bantu bersih-bersih pantai ya? Keren banget, aku simpan kontakmu kalau butuh bantuan lagi nanti!`
        : `Halo, aku Raka—jaga keamanan di area Beach Club sini. Santai aja nikmatin suasana ${timeWordId}, aku simpan kontakmu juga kalau butuh bantuan bersih-bersih pantai nanti!`
      : params.rakaEcoCleanedBefore
        ? `Hey, I'm Raka—Beach Club security here. Heard you already helped clean up the shoreline—respect! I'll keep your number in case we run another cleanup.`
        : `Hey there, I'm Raka—I keep the Beach Club promenade calm and clean. Take it easy ${timeWordEn}, and I'll save your contact in case I need a hand on a coastal cleanup!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'bima' && params.npcFirstMeet) {
    const reply = params.preferIndonesian
      ? `Eh halo! Aku Bima—mekanik skuter di West Plaza Scooter Hub sekaligus sering keliling Cerria ngecek rute dan skuter sewaan. Aku simpan kontakmu ya, siapa tau kapan-kapan butuh bantuan rapihin armada skuter!`
      : `Hey! I'm Bima—scooter mechanic over at the West Plaza Scooter Hub, and I roam Cerria checking mobility lanes and rental scooters. I'll save your contact in case I ever need a hand moving or tuning the fleet!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'kenji' && params.npcFirstMeet) {
    const reply = params.preferIndonesian
      ? `Halo, salam kenal—aku Kenji, biasa jalan santai sambil merawat taman dan lampu taman di Cerria. Kalau nanti butuh bantuan rawat taman, aku kabari lewat HP ya!`
      : `Hello there, nice to meet you—I'm Kenji, and I look after Cerria's parks and garden paths. I'll keep your contact in case I ever need a hand tending the gardens!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.npcId === 'mira' && params.npcFirstMeet) {
    const reply = params.preferIndonesian
      ? `Hai! Kenalin, aku Mira—biasa nge-bartender di Cocktail Bar sekaligus nge-dance di Beach Club. Seneng ketemu ${timeWordId}, mampir ke bar atau tonton set musiknya ya!`
      : `Hey there! I'm Mira—I bartend at the Beach Club Cocktail Bar and dance along the waterfront. Nice meeting you ${timeWordEn}, pull up a stool or catch a music set sometime!`;
    return { reply, emotion: 'happy', mood };
  }

  if (params.preferIndonesian) {
    const idPools: Record<NpcLiveMoodTag, readonly string[]> = {
      upbeat: [
        'Hai! Ada apa nih? Gimana kabarmu hari ini?',
        'Eh, hai! Lagi cari sesuatu atau mau ngobrol santai aja?',
        'Hai juga! Kelihatan cerah hari ini, gimana harimu?',
      ],
      relaxed: [
        'Eh hai, lagi santai aja nih. Gimana kabarmu?',
        'Hai—pas banget ketemu di sini. Ada apa ya?',
        'Halo! Lagi jalan-jalan santai atau ada perlu nih?',
      ],
      cozy: [
        'Hai! Hujannya lumayan ya—kamu nggak kehujanan kan? Ada apa nih?',
        'Eh hai, suasana adem banget ya. Gimana kabarmu hari ini?',
        'Halo! Pas banget mampir, lagi pengen ngobrol apa nih?',
      ],
      playful: [
        'Eh, hai! Ada rencana seru apa hari ini?',
        'Hai kamu—mau ngajak ngobrol atau ada sesuatu nih?',
        'Oh hai! Gimana kabarmu, lagi mood ngapain sekarang?',
      ],
      thoughtful: [
        'Eh... hai. Gimana harimu sejauh ini?',
        'Hai. Lagi butuh teman ngobrol sebentar?',
        'Oh hai, maaf agak melamun dikit tadi. Ada apa ya?',
      ],
      shy: [
        'Eh, hai! Seneng ketemu kamu—gimana kabarmu?',
        'Oh, hai... baru aja kepikiran, eh ketemu. Ada apa nih?',
        'Hai! Gimana harimu? Lagi santai juga?',
      ],
      tired: [
        'Hai... udah agak larut ya. Gimana malemmu?',
        'Eh hai, masih keliling juga jam segini? Ada apa nih?',
        'Halo—lagi santai sebelum istirahat nih. Kamu gimana?',
      ],
      guarded: [
        'Oh, hai. Ada apa ya?',
        'Hai. Lagi ada perlu?',
        'Eh, hai. Gimana?',
      ],
      touched: [
        'Hai! Seneng banget ketemu kamu lagi—gimana kabarmu hari ini?',
        'Eh hai! Masih kebayang hadiah tadi nih, ada apa ya?',
        'Halo! Harimu lagi enak juga kan? Mau ngobrol apa nih?',
      ],
    };
    const reply = pickNonRepeatingLine(idPools[mood.moodTag], params.recentOpenings, seed);
    return { reply, emotion: mood.emotion, mood };
  }

  const enPools: Record<NpcLiveMoodTag, readonly string[]> = {
    upbeat: [
      "Hey! What's up? How's your day going?",
      "Oh hey! Need something, or just stopping by to chat?",
      "Hey there—good to see you. How've you been?",
    ],
    relaxed: [
      "Hey, just taking it easy here. What's up?",
      "Oh hey—good timing. How's your day going?",
      "Hey there. Just passing through, or feel like chatting?",
    ],
    cozy: [
      "Hey! Staying dry in this weather? What's up?",
      "Oh hey—nice running into you. How's your day going?",
      "Hey there, pretty cozy out here right now. What's on your mind?",
    ],
    playful: [
      "Oh hey! What's the move today?",
      "Hey you—need a hand with something, or just hanging out?",
      "Hey! Good to see you. What are you up to right now?",
    ],
    thoughtful: [
      "Oh, hey... how's your day treating you?",
      "Hey. Just caught me daydreaming a little—what's up?",
      "Hey there. Everything going okay on your end?",
    ],
    shy: [
      "Oh, hey! Good to see you—how are you doing?",
      "Hey... nice running into you. What's up?",
      "Oh, hi! How's your day been so far?",
    ],
    tired: [
      "Hey... still out and about? How's your night going?",
      "Oh hey, winding down a bit here. What's up?",
      "Hey there—quiet night, huh? Everything good?",
    ],
    guarded: [
      "Oh, hey. What's up?",
      "Hey. Need something?",
      "Hi. Everything alright?",
    ],
    touched: [
      "Hey! Still smiling from earlier—how's your day going?",
      "Oh hey, glad you came by! What's up?",
      "Hey there! Good seeing you again—what's on your mind?",
    ],
  };

  const reply = pickNonRepeatingLine(enPools[mood.moodTag], params.recentOpenings, seed);
  return { reply, emotion: mood.emotion, mood };
}

function buildMoodAwareLocalGiftReaction(params: {
  npcId: NpcId;
  mood: NpcLiveMoodSnapshot;
  eventContext: NpcSensoryEventContext;
  preferIndonesian?: boolean;
  recentOpenings?: readonly string[];
  nowMs?: number;
}): { reply: string; emotion: NpcEmotionTag } {
  const item = (params.eventContext.itemName || 'this').trim();
  const accepted = params.eventContext.accepted !== false;
  const seed =
    Math.floor((params.nowMs ?? Date.now()) / 1000) +
    item.length * 11 +
    params.npcId.charCodeAt(0) * 5;

  if (!accepted) {
    const declinedLines = params.preferIndonesian
      ? [
          `Eh, ${item} lagi? Tadi kan kamu udah kasih hadiah—simpen buat besok aja ya, biar makin seru!`,
          `Wah makasih niatnya, tapi hari ini aku udah kebagian hadiah dari kamu. Besok lagi ya!`,
          `Lucu deh, perhatian banget—tapi hari ini udah cukup dulu ya, simpen ${item}-nya buat besok.`,
        ]
      : [
          `Wait, another ${item}? You already treated me today—save that one for tomorrow!`,
          `Aw, you're sweet, but I already got a gift from you today. Keep it for next time!`,
          `Haha, spoiling me twice in one day? Let's save the ${item} for tomorrow so I can enjoy it properly.`,
        ];
    return {
      reply: pickNonRepeatingLine(declinedLines, params.recentOpenings, seed),
      emotion: params.mood.moodTag === 'guarded' ? 'neutral' : 'happy',
    };
  }

  if (params.preferIndonesian) {
    const byMood: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
      guarded: [
        `Eh... ${item}? Makasih ya, jujur nggak nyangka kamu kepikiran bawain ini.`,
        `Oh, ${item}. Makasih banyak—lumayan bikin suasana hati membaik sih.`,
      ],
      thoughtful: [
        `Wah, ${item}... pas banget lagi butuh sesuatu yang bikin adem. Makasih ya.`,
        `Eh, makasih banyak buat ${item}-nya. Beneran bikin hariku kerasa lebih ringan.`,
      ],
      shy: [
        `Eh, beneran buat aku? ${item}-nya manis banget... makasih ya!`,
        `Aduh, kamu selalu bikin salah tingkah—makasih banyak buat ${item}-nya!`,
      ],
      playful: [
        `Wih, ${item}! Tau aja sih cara bikin aku senyum lebar. Makasih ya!`,
        `Haha, serius bawain ${item}? Oke deh, mood aku langsung naik drastis!`,
      ],
      tired: [
        `Wah, ${item} pas lagi agak capek begini... makasih banget ya, perhatian banget.`,
        `Aduh, jadi seger lagi liat ${item}. Makasih ya udah repot-repot.`,
      ],
    };
    const defaultId = [
      `Wah, ${item}! Makasih banyak ya, kamu perhatian banget hari ini.`,
      `Eh, serius nih ${item} buat aku? Suka banget, makasih ya!`,
      `Asik, dapet ${item}! Bikin mood hari ini makin enak aja nih.`,
    ];
    const pool = byMood[params.mood.moodTag] ?? defaultId;
    const emotion: NpcEmotionTag =
      params.mood.moodTag === 'shy'
        ? 'shy'
        : params.mood.moodTag === 'playful'
          ? 'laugh'
          : params.mood.moodTag === 'guarded'
            ? 'surprised'
            : 'happy';
    return {
      reply: pickNonRepeatingLine(pool, params.recentOpenings, seed),
      emotion,
    };
  }

  const byMoodEn: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
    guarded: [
      `Wait, ${item}? Thanks—honestly wasn't expecting that, it actually helps a lot.`,
      `Oh, ${item}... appreciate it. That definitely softens my mood a bit.`,
    ],
    thoughtful: [
      `A ${item}... honestly, that's exactly what I needed right now. Thank you.`,
      `You brought me ${item}? That's really kind of you—it genuinely lifted my spirits.`,
    ],
    shy: [
      `Wait, is this ${item} really for me? You're way too thoughtful... thank you!`,
      `Oh—${item}! You really know how to catch me off guard in the best way. Thanks!`,
    ],
    playful: [
      `Ooh, ${item}! Okay, you definitely know how to earn instant brownie points—love it!`,
      `No way, ${item}? My mood just jumped straight to ten. Thanks a ton!`,
    ],
    tired: [
      `${item} right when I'm winding down? That's seriously thoughtful—thank you.`,
      `Aw, ${item} is such a nice pick-me-up right now. Really appreciate it!`,
    ],
  };
  const defaultEn = [
    `Oh, ${item}! Thank you so much—you totally brightened my day.`,
    `Wait, ${item} for me? That's super thoughtful, I love it!`,
    `Nice, ${item}! You always seem to pick the right moment—thanks!`,
  ];
  const pool = byMoodEn[params.mood.moodTag] ?? defaultEn;
  const emotion: NpcEmotionTag =
    params.mood.moodTag === 'shy'
      ? 'shy'
      : params.mood.moodTag === 'playful'
        ? 'laugh'
        : params.mood.moodTag === 'guarded'
          ? 'surprised'
          : 'happy';
  return {
    reply: pickNonRepeatingLine(pool, params.recentOpenings, seed),
    emotion,
  };
}

function buildMoodAwareLocalPairPoseReaction(params: {
  npcId: NpcId;
  mood: NpcLiveMoodSnapshot;
  eventContext: NpcSensoryEventContext;
  preferIndonesian?: boolean;
  recentOpenings?: readonly string[];
  nowMs?: number;
}): { reply: string; emotion: NpcEmotionTag } {
  const accepted = Boolean(params.eventContext.accepted);
  const seed =
    Math.floor((params.nowMs ?? Date.now()) / 1000) +
    params.npcId.charCodeAt(0) * 17 +
    (params.eventContext.category?.length ?? 0) * 3;

  if (accepted) {
    if (params.preferIndonesian) {
      const byMood: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
        shy: [
          'B-boleh deh, pose bareng... tapi jangan bikin aku salah tingkah ya!',
          'Oke yuk, pose bareng—pilih gayanya ya, aku ikutin!',
        ],
        playful: [
          'Gas banget! Ayo pilih pose yang paling keren!',
          'Haha ayo! Lagi mood banget nih buat pose bareng!',
        ],
        tired: [
          'Boleh banget, pose santai aja ya—pilih deh yang kamu suka.',
          'Yuk, lumayan biar makin semangat lagi. Mau pose apa nih?',
        ],
        guarded: [
          'Oke deh, boleh. Pilih aja posenya, aku ikut.',
          'Hmm, ya udah yuk—sekalian ganti suasana biar lebih santai.',
        ],
      };
      const defaultId = [
        'Ayo! Lagi enak banget mood-nya buat pose bareng—pilih gayanya ya!',
        'Boleh banget! Yuk pilih pose yang cocok buat sekarang.',
        'Siap, ayo pose bareng! Kamu yang pilih gayanya ya.',
      ];
      return {
        reply: pickNonRepeatingLine(
          byMood[params.mood.moodTag] ?? defaultId,
          params.recentOpenings,
          seed,
        ),
        emotion: params.mood.moodTag === 'shy' ? 'shy' : 'happy',
      };
    }

    const byMoodEn: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
      shy: [
        "Sure, I'd love to—just pick a cute one and don't make me blush too hard!",
        "Okay, let's do it! Go ahead and pick the pose, I'll match your lead.",
      ],
      playful: [
        "Oh I'm totally in the mood for that—pick a fun one!",
        "Yes! Let's make it a great shot—what pose are we doing?",
      ],
      tired: [
        "Sure, something chill sounds nice right now—pick whichever one you like.",
        "Yeah, I'm down for a relaxed pose. Go ahead and choose!",
      ],
      guarded: [
        "Alright, sure—let's do a quick pose. Pick one.",
        "Okay, why not—might even lift the vibe a little. Your pick.",
      ],
    };
    const defaultEn = [
      "Sounds fun! I'm totally in the mood—go ahead and pick our pose.",
      "I'm in! Pick whatever style feels right for the moment.",
      "Sure thing, let's do a pair pose! Show me which one you have in mind.",
    ];
    return {
      reply: pickNonRepeatingLine(
        byMoodEn[params.mood.moodTag] ?? defaultEn,
        params.recentOpenings,
        seed,
      ),
      emotion: params.mood.moodTag === 'shy' ? 'shy' : 'happy',
    };
  }

  // Declined politely in character based on mood (never leaking closeness numbers/tiers!)
  if (params.preferIndonesian) {
    const byMood: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
      guarded: [
        'Hmm, kayaknya belum dulu ya—kita ngobrol santai dulu aja.',
        'Nanti dulu ya, aku lagi belum terlalu mood buat pose bareng sekarang.',
      ],
      shy: [
        'Eh, kayaknya agak canggung deh kalau sekarang... kita kenal lebih dekat dulu ya?',
        'Aduh, aku masih agak malu kalau langsung pose bareng—ngobrol dulu aja yuk!',
      ],
      tired: [
        'Lagi agak pengen santai dulu nih, lain kali aja ya kalau udah lebih akrab.',
        'Kayaknya nanti dulu deh, sekarang enakan ngobrol ringan aja dulu.',
      ],
    };
    const defaultId = [
      'Haha, pelan-pelan dulu ya—kita ngobrol dan kenalan lebih santai dulu, nanti pasti seru!',
      'Belum dulu deh untuk sekarang, tapi aku seneng kok ngobrol bareng kamu dulu.',
      'Simpen buat nanti aja ya kalau kita udah lebih klop—sekarang ngobrol santai dulu yuk.',
    ];
    return {
      reply: pickNonRepeatingLine(
        byMood[params.mood.moodTag] ?? defaultId,
        params.recentOpenings,
        seed,
      ),
      emotion: params.mood.moodTag === 'shy' ? 'shy' : 'neutral',
    };
  }

  const byMoodEn: Partial<Record<NpcLiveMoodTag, readonly string[]>> = {
    guarded: [
      "Let's hold off on that for now—I'd rather just talk a bit first.",
      "Not really in the mood for a pose right now, maybe another time.",
    ],
    shy: [
      "Oh, that feels a little sudden for me right now—let's hang out and talk a bit more first?",
      "I'm a bit too shy for that just yet, haha. Maybe once we know each other better!",
    ],
    tired: [
      "I'm keeping things low-key right now—let's just chat first and save poses for later.",
      "Maybe another time when I've got more energy and we've hung out a bit more.",
    ],
  };
  const defaultEn = [
    "Let's take it easy first—chat with me a bit more and we'll definitely do a pose sometime!",
    "Not quite yet, haha—let's get to know each other a little better first.",
    "Let's save that for later once we've hung out more! Happy to chat right now though.",
  ];
  return {
    reply: pickNonRepeatingLine(
      byMoodEn[params.mood.moodTag] ?? defaultEn,
      params.recentOpenings,
      seed,
    ),
    emotion: params.mood.moodTag === 'shy' ? 'shy' : 'neutral',
  };
}

export interface RequestNpcSensoryReactionParams {
  npcId: string;
  mode: NpcSensoryReactionMode;
  eventContext: NpcSensoryEventContext;
  history?: NpcTextChatHistoryTurn[];
  closenessBand: ClosenessBand;
  canLongConversation: boolean;
  playerName?: string;
  situation: NpcChatSituation;
  recentOpenings?: string[];
  preferIndonesian?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Requests a live mood-aware reaction ("indra respon sesuai suasana hati") from `/api/npc-chat`
 * for fresh approached greetings, gifts, and pair-pose invitations — falling back gracefully
 * to varied mood-grounded local reactions when offline or without an API key.
 */
export async function requestNpcSensoryReaction(
  params: RequestNpcSensoryReactionParams,
): Promise<NpcChatClientResult> {
  const npcId = resolveNpcId(params.npcId);
  if (!npcId) {
    return {
      ok: false,
      npcId: null,
      reply: '',
      emotion: 'neutral',
      closenessDelta: 0,
      fallback: true,
    };
  }

  const recentOpenings =
    params.recentOpenings && params.recentOpenings.length > 0
      ? params.recentOpenings.slice(-3)
      : extractRecentNpcReplyOpenings(params.history ?? [], 3);

  const preferIndonesian =
    params.preferIndonesian ?? detectRecentIndonesianPreference(params.history);

  const mood = computeNpcLiveMood({
    npcId,
    closenessBand: params.closenessBand,
    situation: params.situation,
    lastEmotion: params.situation.lastEmotion,
  });

  const enrichedSituation: NpcChatSituation = {
    ...params.situation,
    moodTag: params.situation.moodTag ?? mood.moodTag,
    moodLabel: params.situation.moodLabel ?? mood.moodLabel,
    moodCue: params.situation.moodCue ?? mood.sensoryCue,
  };

  let localFallback: { reply: string; emotion: NpcEmotionTag };
  if (params.mode === 'greeting_opener') {
    const g = buildNaturalApproachedGreeting({
      npcId,
      closenessBand: params.closenessBand,
      situation: enrichedSituation,
      mood,
      preferIndonesian,
      recentOpenings,
      kaiMeetingStage: params.eventContext.kaiMeetingStage,
      npcFirstMeet: params.eventContext.npcFirstMeet,
      tariShiftStage: params.eventContext.tariShiftStage,
      rakaEcoCleanedBefore: params.eventContext.rakaEcoCleanedBefore,
    });
    localFallback = { reply: g.reply, emotion: g.emotion };
  } else if (params.mode === 'gift_reaction') {
    localFallback = buildMoodAwareLocalGiftReaction({
      npcId,
      mood,
      eventContext: params.eventContext,
      preferIndonesian,
      recentOpenings,
    });
  } else {
    localFallback = buildMoodAwareLocalPairPoseReaction({
      npcId,
      mood,
      eventContext: params.eventContext,
      preferIndonesian,
      recentOpenings,
    });
  }

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(resolveApiUrl('/api/npc-chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        npcId,
        mode: params.mode,
        message: '',
        history: (params.history ?? []).slice(-8),
        closenessBand: params.closenessBand,
        canLongConversation: params.canLongConversation,
        ...(params.playerName ? { playerName: params.playerName } : {}),
        situation: enrichedSituation,
        eventContext: params.eventContext,
        ...(recentOpenings.length > 0 ? { recentOpenings } : {}),
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      reply?: string;
      emotion?: unknown;
      fallback?: boolean;
    };

    if (
      res.ok &&
      data?.ok &&
      !data.fallback &&
      typeof data.reply === 'string' &&
      data.reply.trim()
    ) {
      return {
        ok: true,
        npcId,
        reply: data.reply.trim(),
        emotion: normalizeNpcEmotionTag(data.emotion),
        closenessDelta: 0,
        fallback: false,
      };
    }
  } catch {
    // Fall back cleanly to mood-aware local reaction below
  }

  return {
    ok: true,
    npcId,
    reply: localFallback.reply,
    emotion: localFallback.emotion,
    closenessDelta: 0,
    fallback: true,
  };
}

