import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bs58 from 'bs58';
import {
  filterRealHumanOnlinePlayers,
  isRealHumanWhisperTarget,
  isOwnChatMessage,
  deduplicateChatMessages,
  shouldTriggerIncomingPrivateChatNotification,
  ChatMessage,
  NearbyEntityUser,
} from './SocialChatModal';
import { buildNpcProfileDisplay, getPhotoCropClassName } from './CharacterProfileModal';
import { getCitizenProfile } from '../game/cerriaCitizenRoles';
import { isLegacyRemovedAvatarUrl } from '../game/npcPortraitRegistry';

const BUDDY_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 3 + 7) & 0xff));
const COMMANDER_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 5 + 11) & 0xff));
const ALEX_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 13) & 0xff));
const VISIBLE_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 17) & 0xff));
const HIDDEN_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + 19) & 0xff));
const DEFAULT_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 17 + 23) & 0xff));
const LOCAL_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 19 + 29) & 0xff));

describe('SocialChatModal & CharacterProfileModal pure rules (Solana Base58)', () => {
  it('excludes NPCs (Hana, Kai, npc_* ids) and self from ONLINE LIST and PRIVATE whisper targets', () => {
    const sampleEntities: NearbyEntityUser[] = [
      { id: 0, name: 'Buddy Male (YOU)', distance: 0, isSelf: true, isNpc: false },
      { id: 'npc_lobby', name: 'HANA — Lobby Exchange', distance: 4, isNpc: true },
      { id: 'npc_kai', name: 'KAI — Fish Market', distance: 12, isNpc: true },
      { id: 'peer_fake_hana', name: 'Hana', distance: 5, isNpc: false },
      { id: 'peer_real_1', name: 'AlexRunner', distance: 8, isNpc: false, isSelf: false },
      { id: 'peer_real_2', name: 'Buddy Male', distance: 2, isNpc: false, isSelf: false },
    ];

    const filtered = filterRealHumanOnlinePlayers(sampleEntities, 'Buddy Male', BUDDY_WALLET);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'peer_real_1');
    assert.equal(filtered[0].name, 'AlexRunner');

    assert.equal(
      isRealHumanWhisperTarget(sampleEntities[1], 'Buddy Male', BUDDY_WALLET),
      false,
    );
    assert.equal(
      isRealHumanWhisperTarget(sampleEntities[4], 'Buddy Male', BUDDY_WALLET),
      true,
    );
  });

  it('recognizes own messages across Guest mode and connected Solana wallet sessions', () => {
    const guestSelfMsg: ChatMessage = {
      id: 'db-uuid-101',
      senderName: 'Buddy Male',
      recipientName: 'AlexRunner',
      text: 'Hello there!',
      timestamp: '10:15 AM',
      type: 'private',
    };

    assert.equal(isOwnChatMessage(guestSelfMsg, 'Buddy Male', ''), true);
    assert.equal(isOwnChatMessage(guestSelfMsg, 'OtherPlayer', BUDDY_WALLET), false);

    const walletSelfMsg: ChatMessage = {
      id: 'db-uuid-102',
      senderId: COMMANDER_WALLET,
      senderName: 'OldName',
      text: 'GG!',
      timestamp: '10:16 AM',
      type: 'public',
    };

    assert.equal(isOwnChatMessage(walletSelfMsg, 'NewName', COMMANDER_WALLET), true);
  });

  it('deduplicates optimistic local whisper/public messages against echoed realtime rows', () => {
    const messages: ChatMessage[] = [
      {
        id: 'priv-1731234567890-abc',
        senderName: 'Buddy Male',
        recipientName: 'AlexRunner',
        isSelf: true,
        text: 'Want to team up?',
        timestamp: '10:20 AM',
        type: 'private',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440000',
        senderName: 'Buddy Male',
        recipientName: 'AlexRunner',
        text: 'Want to team up?',
        timestamp: '10:20 AM',
        type: 'private',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440001',
        senderName: 'AlexRunner',
        recipientName: 'Buddy Male',
        text: 'Sure, let us go!',
        timestamp: '10:21 AM',
        type: 'private',
      },
    ];

    const deduped = deduplicateChatMessages(messages, 'Buddy Male', '');
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0].isSelf, true);
    assert.equal(deduped[0].text, 'Want to team up?');
    assert.equal(deduped[1].isSelf, false);
    assert.equal(deduped[1].text, 'Sure, let us go!');
  });

  it('sanitizes removed legacy profile photo URLs and centers live portraits', () => {
    assert.equal(isLegacyRemovedAvatarUrl('/assets/kiosk/family_member_male.jpg'), true);
    assert.equal(isLegacyRemovedAvatarUrl('/docs/hero-1-beach-pier.jpg'), true);
    assert.equal(isLegacyRemovedAvatarUrl('data:image/jpeg;base64,test'), false);
    assert.equal(
      getPhotoCropClassName('data:image/jpeg;base64,test'),
      'object-cover object-center',
    );
  });

  it('triggers incoming chat notifications strictly for PRIVATE messages from other real players when their thread is not open', () => {
    const incomingWhisper: ChatMessage = {
      id: 'priv-msg-1',
      senderId: ALEX_WALLET,
      senderName: 'AlexRunner',
      recipientName: 'Buddy Male',
      text: 'Meet at Central Plaza!',
      timestamp: '10:25 AM',
      type: 'private',
    };

    assert.equal(
      shouldTriggerIncomingPrivateChatNotification({
        message: incomingWhisper,
        localPlayerName: 'Buddy Male',
        localPlayerUid: BUDDY_WALLET,
        isSocialChatModalOpen: false,
        activeTab: 'public',
        selectedPrivateUser: null,
      }),
      true,
    );

    assert.equal(
      shouldTriggerIncomingPrivateChatNotification({
        message: incomingWhisper,
        localPlayerName: 'Buddy Male',
        localPlayerUid: BUDDY_WALLET,
        isSocialChatModalOpen: true,
        activeTab: 'private',
        selectedPrivateUser: {
          id: ALEX_WALLET,
          nearAccountId: ALEX_WALLET,
          name: 'AlexRunner',
          distance: 5,
        },
      }),
      false,
    );

    const publicMsg: ChatMessage = {
      id: 'pub-msg-1',
      senderId: ALEX_WALLET,
      senderName: 'AlexRunner',
      text: 'Hello everyone!',
      timestamp: '10:26 AM',
      type: 'public',
    };
    assert.equal(
      shouldTriggerIncomingPrivateChatNotification({
        message: publicMsg,
        localPlayerName: 'Buddy Male',
        localPlayerUid: BUDDY_WALLET,
        isSocialChatModalOpen: false,
        activeTab: 'public',
        selectedPrivateUser: null,
      }),
      false,
    );

    const ownWhisper: ChatMessage = {
      ...incomingWhisper,
      id: 'priv-self-1',
      senderId: BUDDY_WALLET,
      senderName: 'Buddy Male',
      recipientName: 'AlexRunner',
      isSelf: true,
    };
    assert.equal(
      shouldTriggerIncomingPrivateChatNotification({
        message: ownWhisper,
        localPlayerName: 'Buddy Male',
        localPlayerUid: BUDDY_WALLET,
        isSocialChatModalOpen: false,
        activeTab: 'public',
        selectedPrivateUser: null,
      }),
      false,
    );
  });

  it('deduplicates fast Broadcast messages against echoed DB realtime rows for peers and preserves bubble styles', () => {
    const peerBroadcastPublic: ChatMessage = {
      id: 'bc-9001',
      clientMsgId: 'bc-9001',
      senderId: ALEX_WALLET,
      senderName: 'AlexRunner',
      text: 'Meet at the glasshouse cafe!',
      timestamp: '10:30 AM',
      createdAtMs: 500_000,
      bubbleBgColor: '#fbcfe8',
      bubbleTextColor: '#0f172a',
      type: 'public',
    };
    const peerDbPublic: ChatMessage = {
      id: '550e8400-e29b-41d4-a716-446655440077',
      senderId: ALEX_WALLET,
      senderName: 'AlexRunner',
      text: 'Meet at the glasshouse cafe!',
      timestamp: '10:30 AM',
      createdAtMs: 500_550,
      type: 'public',
    };

    const deduped = deduplicateChatMessages(
      [peerBroadcastPublic, peerDbPublic],
      'Buddy Male',
      BUDDY_WALLET,
    );
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].id, peerDbPublic.id);
    assert.equal(deduped[0].bubbleBgColor, '#fbcfe8');
    assert.equal(deduped[0].bubbleTextColor, '#0f172a');
    assert.equal(deduped[0].isSelf, false);
  });

  it('excludes players who turned off Appear in the Online list from filterRealHumanOnlinePlayers', () => {
    const peers: NearbyEntityUser[] = [
      { id: VISIBLE_WALLET, name: 'VisiblePeer', distance: 5, appearOnline: true },
      { id: HIDDEN_WALLET, name: 'HiddenPeer', distance: 4, appearOnline: false },
      { id: DEFAULT_WALLET, name: 'DefaultPeer', distance: 6 },
    ];
    const filtered = filterRealHumanOnlinePlayers(peers, 'LocalPlayer', LOCAL_WALLET);
    assert.deepEqual(
      filtered.map((p) => p.id),
      [VISIBLE_WALLET, DEFAULT_WALLET],
    );
  });

  it('builds real per-NPC profile metadata with concise Work and Break hour schedules', () => {
    const hanaProfile = getCitizenProfile('npc_hana');
    const hanaDisplay = buildNpcProfileDisplay(
      hanaProfile,
      { id: 'npc_hana', name: 'HANA', distance: 2, isNpc: true, isMerchant: true },
      'HANA',
      true,
    );
    assert.equal(hanaDisplay.displayName, 'Hana');
    assert.equal(hanaDisplay.headerRoleLabel, 'Merchant');
    assert.equal(hanaDisplay.shortDistrict, 'West Plaza');
    assert.match(hanaDisplay.roleTitle, /West Plaza/i);
    assert.equal(
      hanaDisplay.workScheduleLine,
      'West Plaza Real Estate & Interior Studio · 06:00–21:00, 21:00–06:00',
    );
    assert.equal(hanaDisplay.breakScheduleLine, 'Around the city');
    assert.ok(hanaDisplay.favoriteTags.length >= 2);
    assert.doesNotMatch(hanaDisplay.roleTitle, /The City/i);

    const miraProfile = getCitizenProfile('citizen_mira');
    const miraDisplay = buildNpcProfileDisplay(
      miraProfile,
      { id: 'citizen_mira', name: 'Mira', distance: 4, isNpc: true },
      'Mira',
      false,
    );
    assert.equal(miraDisplay.displayName, 'Mira');
    assert.equal(miraDisplay.headerRoleLabel, 'Dancer');
    assert.equal(miraDisplay.shortDistrict, 'Beach Club & Waterfront');
    assert.equal(miraDisplay.workScheduleLine, 'Beach Club · 06:00–11:00, 15:00–23:00, 23:00–02:00');

    const kaiProfile = getCitizenProfile('npc_kai');
    const kaiDisplay = buildNpcProfileDisplay(
      kaiProfile,
      { id: 'npc_kai', name: 'KAI', distance: 8, isNpc: true, isMerchant: true },
      'KAI',
      true,
    );
    assert.equal(kaiDisplay.workScheduleLine, 'Fish Market Pier · 06:00–15:00, 21:00–06:00');
    assert.equal(kaiDisplay.breakScheduleLine, 'Oasis Lake · 15:00–21:00');
  });
});
