import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_CHAT_HISTORY_TTL_MS,
  WORLD_CHAT_HUD_TTL_MS,
  buildWorldChatTopFeedItems,
  isPublicChatMessageActive,
  shouldShowWorldChatTopFeed,
} from './worldChatFeedHelper';
import type { ChatMessage } from '../components/SocialChatModal';

test('isPublicChatMessageActive keeps public chat for 1 hour and never expires private chat', () => {
  const nowMs = 10_000_000;
  assert.equal(
    isPublicChatMessageActive(
      { type: 'public', createdAtMs: nowMs - PUBLIC_CHAT_HISTORY_TTL_MS + 1000 },
      nowMs,
    ),
    true,
  );
  assert.equal(
    isPublicChatMessageActive(
      { type: 'public', createdAtMs: nowMs - PUBLIC_CHAT_HISTORY_TTL_MS - 1000 },
      nowMs,
    ),
    false,
  );
  assert.equal(
    isPublicChatMessageActive({ type: 'public', createdAtMs: undefined }, nowMs),
    false,
  );
  assert.equal(
    isPublicChatMessageActive(
      { type: 'private', createdAtMs: nowMs - PUBLIC_CHAT_HISTORY_TTL_MS * 24 },
      nowMs,
    ),
    true,
  );
});

test('buildWorldChatTopFeedItems shows only recent live public chat name + text, excludes private, blocked, and expired history', () => {
  const nowMs = 1_000_000;
  const chatMessages: ChatMessage[] = [
    {
      id: 'm_old',
      senderId: 'alice.near',
      senderName: 'Alice',
      text: 'Old message from earlier session should stay only in smartphone modal',
      timestamp: '12:00',
      createdAtMs: nowMs - WORLD_CHAT_HUD_TTL_MS - 2_000,
      type: 'public',
    },
    {
      id: 'm1',
      senderId: 'bob.near',
      senderName: 'Bob',
      text: 'Private whisper should never leak to top-left world feed',
      timestamp: '13:01',
      createdAtMs: nowMs - 2_000,
      type: 'private',
    },
    {
      id: 'm2',
      senderId: 'blocked.near',
      senderName: 'Spammer',
      text: 'Blocked spam message',
      timestamp: '13:02',
      createdAtMs: nowMs - 1_500,
      type: 'public',
    },
    {
      id: 'm3',
      senderId: 'alice.near',
      senderName: 'Alice',
      text: 'Anyone hanging out by the Wisteria pond?',
      timestamp: '13:05',
      createdAtMs: nowMs - 4_000,
      type: 'public',
    },
    {
      id: 'm4',
      senderId: 'me.near',
      senderName: 'Raka',
      isSelf: true,
      text: 'Omw to Central Plaza now!',
      timestamp: '13:06',
      createdAtMs: nowMs - 1_000,
      type: 'public',
    },
  ];

  const items = buildWorldChatTopFeedItems({
    chatMessages,
    blockedPlayers: [{ id: 'blocked.near', name: 'Spammer' }],
    localPlayerName: 'Raka',
    localPlayerUid: 'me.near',
    maxItems: 3,
    nowMs,
  });

  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Alice');
  assert.equal(items[0].snippet, 'Anyone hanging out by the Wisteria pond?');
  assert.equal(items[1].title, 'Raka');
  assert.equal(items[1].snippet, 'Omw to Central Plaza now!');

  assert.equal(
    items.some(
      (i) =>
        i.snippet.includes('Private whisper') ||
        i.snippet.includes('Blocked spam') ||
        i.snippet.includes('Old message'),
    ),
    false,
  );

  // After TTL expires, HUD feed clears completely
  const expiredItems = buildWorldChatTopFeedItems({
    chatMessages,
    blockedPlayers: [{ id: 'blocked.near', name: 'Spammer' }],
    localPlayerName: 'Raka',
    localPlayerUid: 'me.near',
    maxItems: 3,
    nowMs: nowMs + WORLD_CHAT_HUD_TTL_MS + 100,
  });
  assert.equal(expiredItems.length, 0);
});

test('shouldShowWorldChatTopFeed hides feed during smartphone, NPC chat, interiors, warzone, and onboarding', () => {
  const base = {
    isPreloadComplete: true,
    onboardingStep: 'completed',
    westPlazaIntroLoading: false,
    playMode: 'sandbox',
    worldMode: 'lobby',
    isInsidePrivateHouse: false,
    isInsideGlasshouseCafe: false,
    isInsideGrandCasino: false,
    activeSpecialModal: 'none',
    activeTeleportKioskModal: 'none',
    hasDistrictCatalogOpen: false,
    isCitizenDialogueOpen: false,
    isSmartphoneOsOpen: false,
    isSocialChatModalOpen: false,
    isWardrobeStudioOpen: false,
    isTramRideCutsceneActive: false,
    cameraMode: 'none',
  };

  assert.equal(shouldShowWorldChatTopFeed(base), true);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, isSmartphoneOsOpen: true }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, worldMode: 'warzone' }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, isInsidePrivateHouse: true }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, isCitizenDialogueOpen: true }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, onboardingStep: 'avatar' }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, westPlazaIntroLoading: true }), false);
  assert.equal(shouldShowWorldChatTopFeed({ ...base, cameraMode: 'landing_tour' }), false);
});
