import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addBlockedPlayer,
  APARTMENT_VISIT_PERMISSION_OPTIONS,
  canPlayerVisitApartment,
  canReceivePrivateMessageFrom,
  canSendPrivateMessageTo,
  DEFAULT_PLAYER_PRIVACY_SETTINGS,
  encodePrivacySettingsToSkinsTags,
  isPlayerBlocked,
  mapApartmentVisitPermissionToSafezoneMode,
  parsePrivacySettingsFromSkinsTags,
  PRIVATE_MESSAGE_PERMISSION_OPTIONS,
  readStoredPrivacySettings,
  removeBlockedPlayer,
  writeStoredPrivacySettings,
} from './cerriaPrivacySettings';

describe('cerriaPrivacySettings', () => {
  it('uses expected defaults (hideBalances on, showThingsOnProfile on, appearOnline on, allowFriendRequests on)', () => {
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.privateMessages, 'everyone');
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.apartmentVisits, 'everyone');
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.allowFriendRequests, true);
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.appearOnline, true);
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.hideBalances, true);
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.showWalletAddressOnProfile, true);
    assert.equal(DEFAULT_PLAYER_PRIVACY_SETTINGS.showThingsOnProfile, true);
    assert.deepEqual(DEFAULT_PLAYER_PRIVACY_SETTINGS.blockedPlayers, []);
    assert.deepEqual(
      PRIVATE_MESSAGE_PERMISSION_OPTIONS.map((o) => o.id),
      ['everyone', 'friends_only', 'no_one'],
    );
    assert.deepEqual(
      APARTMENT_VISIT_PERMISSION_OPTIONS.map((o) => o.id),
      ['everyone', 'friends', 'only_me'],
    );
  });

  it('round-trips privacy settings through unlocked_skins tags without schema changes', () => {
    const custom = {
      privateMessages: 'friends_only' as const,
      apartmentVisits: 'friends' as const,
      allowFriendRequests: false,
      appearOnline: false,
      hideBalances: false,
      showWalletAddressOnProfile: false,
      showThingsOnProfile: false,
      blockedPlayers: [
        { id: '8aTDqau5KdNb4rDynRbdUZ74k2VKzr2eoGKQej4Qf2q5', name: 'Spammer' },
        { id: 'peer-2', name: 'Guest Two' },
      ],
    };

    const tags = encodePrivacySettingsToSkinsTags(custom);
    const parsed = parsePrivacySettingsFromSkinsTags(['default', 'gender:female', ...tags]);
    assert.deepEqual(parsed, {
      ...custom,
      blockedPlayers: custom.blockedPlayers.map((p) => ({ ...p, id: p.id.toLowerCase() })),
    });
  });

  it('enforces private message receiving, sending, and blocking rules', () => {
    const blocked = addBlockedPlayer(DEFAULT_PLAYER_PRIVACY_SETTINGS, {
      id: 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc',
      name: 'Troll',
    });

    assert.equal(isPlayerBlocked(blocked.blockedPlayers, 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc', 'Troll'), true);
    assert.equal(
      canReceivePrivateMessageFrom({
        localSettings: blocked,
        senderId: 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc',
        senderName: 'Troll',
      }).allowed,
      false,
    );
    assert.equal(
      canSendPrivateMessageTo({
        localSettings: blocked,
        recipientId: 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc',
        recipientName: 'Troll',
      }).allowed,
      false,
    );

    const unblocked = removeBlockedPlayer(blocked, 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc');
    assert.equal(isPlayerBlocked(unblocked.blockedPlayers, 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc', 'Troll'), false);
    assert.equal(
      canReceivePrivateMessageFrom({
        localSettings: unblocked,
        senderId: 'ChYbJoJxS2W9GTeWXTQXHj3fTfUTVPWULXWwhKBZGYYc',
        senderName: 'Troll',
      }).allowed,
      true,
    );

    const noOnePm = { ...DEFAULT_PLAYER_PRIVACY_SETTINGS, privateMessages: 'no_one' as const };
    assert.equal(
      canReceivePrivateMessageFrom({
        localSettings: noOnePm,
        senderId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
        senderName: 'Alice',
      }).allowed,
      false,
    );
    assert.equal(
      canSendPrivateMessageTo({
        localSettings: DEFAULT_PLAYER_PRIVACY_SETTINGS,
        recipientId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
        recipientName: 'Alice',
        recipientPrivateMessages: 'no_one',
      }).allowed,
      false,
    );

    const friendsOnlyPm = {
      ...DEFAULT_PLAYER_PRIVACY_SETTINGS,
      privateMessages: 'friends_only' as const,
    };
    assert.equal(
      canReceivePrivateMessageFrom({
        localSettings: friendsOnlyPm,
        senderId: 'Bnqzvy3vFLkzwLSdBwfcsAdEkjQRhGiovYZZsVMc7fyf',
        senderName: 'Stranger',
        isFriend: false,
      }).allowed,
      false,
    );
    assert.equal(
      canReceivePrivateMessageFrom({
        localSettings: friendsOnlyPm,
        senderId: 'E7DSRHj41Hpv1yHbCADturePXkSncVeyceRWJWCCrG2n',
        senderName: 'Buddy',
        isFriend: true,
      }).allowed,
      true,
    );
    assert.equal(
      canSendPrivateMessageTo({
        localSettings: DEFAULT_PLAYER_PRIVACY_SETTINGS,
        recipientId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
        recipientName: 'Alice',
        recipientPrivateMessages: 'friends_only',
        isFriend: false,
      }).reason,
      'recipient_friends_only',
    );
    assert.equal(
      canSendPrivateMessageTo({
        localSettings: DEFAULT_PLAYER_PRIVACY_SETTINGS,
        recipientId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
        recipientName: 'Alice',
        recipientPrivateMessages: 'friends_only',
        isFriend: true,
      }).allowed,
      true,
    );
  });

  it('enforces apartment visit permissions and blocks blocked players', () => {
    const withBlock = addBlockedPlayer(DEFAULT_PLAYER_PRIVACY_SETTINGS, {
      id: 'By6aGuiSw1KCHeHf7sKRy3RjbMyq8Ucext1sLRp3eCWz',
      name: 'Bad',
    });
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: withBlock,
        isOwner: false,
        visitorId: 'By6aGuiSw1KCHeHf7sKRy3RjbMyq8Ucext1sLRp3eCWz',
        visitorName: 'Bad',
      }),
      false,
    );
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: withBlock,
        isOwner: false,
        visitorId: '3EajEzG1nh6viKHiqZrpkNVTQX1yNmJU1cNT8B6fzQjF',
        visitorName: 'Good',
      }),
      true,
    );

    const friendsApt = { ...DEFAULT_PLAYER_PRIVACY_SETTINGS, apartmentVisits: 'friends' as const };
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: friendsApt,
        isOwner: false,
        visitorId: 'Bnqzvy3vFLkzwLSdBwfcsAdEkjQRhGiovYZZsVMc7fyf',
        isFriend: false,
      }),
      false,
    );
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: friendsApt,
        isOwner: false,
        visitorId: 'E7DSRHj41Hpv1yHbCADturePXkSncVeyceRWJWCCrG2n',
        isFriend: true,
      }),
      true,
    );
    assert.equal(mapApartmentVisitPermissionToSafezoneMode('everyone'), 'PUBLIC');
    assert.equal(mapApartmentVisitPermissionToSafezoneMode('friends'), 'FRIENDS_ONLY');
    assert.equal(mapApartmentVisitPermissionToSafezoneMode('only_me'), 'PRIVATE');

    const onlyMe = { ...DEFAULT_PLAYER_PRIVACY_SETTINGS, apartmentVisits: 'only_me' as const };
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: onlyMe,
        isOwner: false,
        visitorId: '3EajEzG1nh6viKHiqZrpkNVTQX1yNmJU1cNT8B6fzQjF',
      }),
      false,
    );
    assert.equal(
      canPlayerVisitApartment({
        ownerSettings: onlyMe,
        isOwner: true,
        visitorId: '3KnRRa8U21gPX8Brk8LFZuZHCVGiLSLSNEpr2gbZvgXa',
      }),
      true,
    );
  });

  it('persists and restores privacy settings in localStorage', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    const written = writeStoredPrivacySettings(
      { ...DEFAULT_PLAYER_PRIVACY_SETTINGS, appearOnline: false, hideBalances: false },
      fakeStorage,
    );
    assert.equal(written.appearOnline, false);
    assert.equal(written.hideBalances, false);

    const restored = readStoredPrivacySettings(fakeStorage);
    assert.equal(restored.appearOnline, false);
    assert.equal(restored.hideBalances, false);
    assert.equal(restored.showThingsOnProfile, true);
  });
});
