import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addFollowingEntry,
  addFriendEntry,
  addPendingOutgoingFriendRequest,
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  removeFriendEntry,
} from './cerriaSocialGraph';
import {
  FRIEND_WORLD_RING_COLOR_HEX,
  resolveRemoteAvatarFriendRing,
} from './friendWorldRing';

test('WS16 friend ring: mutual friend gets blue radial ring, disappears live when removed', () => {
  const empty = DEFAULT_PLAYER_SOCIAL_GRAPH;
  const withFriend = addFriendEntry(empty, {
    id: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    name: 'Alice',
  });

  const friendRing = resolveRemoteAvatarFriendRing({
    isLocalPlayer: false,
    socialGraph: withFriend,
    peerNearAccountId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    peerSessionId: 'sess_alice',
    peerDisplayName: 'Alice',
  });
  assert.equal(friendRing.visible, true);
  assert.equal(friendRing.colorHex, FRIEND_WORLD_RING_COLOR_HEX);

  // Removing friend clears the ring immediately without reconnect
  const afterRemove = removeFriendEntry(withFriend, 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru');
  const removedRing = resolveRemoteAvatarFriendRing({
    isLocalPlayer: false,
    socialGraph: afterRemove,
    peerNearAccountId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    peerSessionId: 'sess_alice',
    peerDisplayName: 'Alice',
  });
  assert.equal(removedRing.visible, false);
  assert.equal(removedRing.colorHex, null);
});

test('WS16 friend ring: one-way follow and pending friend request are NOT marked', () => {
  const empty = DEFAULT_PLAYER_SOCIAL_GRAPH;
  const withFollowOnly = addFollowingEntry(empty, {
    id: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz',
    name: 'Bob',
  });
  const withPendingOnly = addPendingOutgoingFriendRequest(withFollowOnly, {
    id: '31jFyKabojxmrDqP43WSVCMwy3UxYa79pqDZwESjbQNS',
    name: 'Carol',
  });

  const followDecision = resolveRemoteAvatarFriendRing({
    isLocalPlayer: false,
    socialGraph: withPendingOnly,
    peerNearAccountId: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz',
    peerDisplayName: 'Bob',
  });
  assert.equal(followDecision.visible, false);
  assert.equal(followDecision.colorHex, null);

  const pendingDecision = resolveRemoteAvatarFriendRing({
    isLocalPlayer: false,
    socialGraph: withPendingOnly,
    peerNearAccountId: '31jFyKabojxmrDqP43WSVCMwy3UxYa79pqDZwESjbQNS',
    peerDisplayName: 'Carol',
  });
  assert.equal(pendingDecision.visible, false);
  assert.equal(pendingDecision.colorHex, null);
});

test('WS16 friend ring: stranger gets no ring and local player avatar is never ringed', () => {
  const graph = addFriendEntry(DEFAULT_PLAYER_SOCIAL_GRAPH, {
    id: 'F2BqyB7T2CyKzEWGF4cPXna9ekQzLcy8EiKdQiR8g8Wh',
    name: 'SelfPlayer',
  });

  const strangerDecision = resolveRemoteAvatarFriendRing({
    isLocalPlayer: false,
    socialGraph: graph,
    peerNearAccountId: 'Bnqzvy3vFLkzwLSdBwfcsAdEkjQRhGiovYZZsVMc7fyf',
    peerDisplayName: 'Stranger',
  });
  assert.equal(strangerDecision.visible, false);
  assert.equal(strangerDecision.colorHex, null);

  // Even if local player's own id were in graph, local avatar is NEVER ringed
  const localDecision = resolveRemoteAvatarFriendRing({
    isLocalPlayer: true,
    socialGraph: graph,
    peerNearAccountId: 'F2BqyB7T2CyKzEWGF4cPXna9ekQzLcy8EiKdQiR8g8Wh',
    peerDisplayName: 'SelfPlayer',
  });
  assert.equal(localDecision.visible, false);
  assert.equal(localDecision.colorHex, null);
});
