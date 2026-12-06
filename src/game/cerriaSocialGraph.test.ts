import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addFollowingEntry,
  addFriendEntry,
  addPendingOutgoingFriendRequest,
  canShowAddFriendAction,
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  encodeSocialGraphToSkinsTags,
  extractPendingIncomingFriendRequests,
  hasPendingOutgoingFriendRequest,
  isFollowingPlayer,
  isFriendWith,
  parseSocialGraphFromSkinsTags,
  readStoredSocialGraph,
  reconcileAcceptedFriendLetters,
  reconcileMutualFriendsFromRemoteProfiles,
  removeFollowingEntry,
  removeFriendEntry,
  writeStoredSocialGraph,
} from './cerriaSocialGraph';

describe('cerriaSocialGraph', () => {
  it('keeps friends and following as separate relationships', () => {
    let graph = DEFAULT_PLAYER_SOCIAL_GRAPH;
    graph = addFollowingEntry(graph, { id: 'WBz3jS9GtKkXAE3rvAaUTP6A7Bot6hDoQNJCH4LTYvF', name: 'Maya', buildingProject: 'Soundscape' });
    assert.equal(isFollowingPlayer(graph, 'WBz3jS9GtKkXAE3rvAaUTP6A7Bot6hDoQNJCH4LTYvF'), true);
    assert.equal(isFriendWith(graph, 'WBz3jS9GtKkXAE3rvAaUTP6A7Bot6hDoQNJCH4LTYvF'), false);

    graph = addPendingOutgoingFriendRequest(graph, { id: 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR', name: 'Ren' });
    assert.equal(hasPendingOutgoingFriendRequest(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), true);
    assert.equal(isFriendWith(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), false);

    // Confirming friendship moves Ren from pending to friends without affecting follow
    graph = addFriendEntry(graph, { id: 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR', name: 'Ren' });
    assert.equal(isFriendWith(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), true);
    assert.equal(hasPendingOutgoingFriendRequest(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), false);
    assert.equal(isFollowingPlayer(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), false);

    graph = removeFollowingEntry(graph, 'WBz3jS9GtKkXAE3rvAaUTP6A7Bot6hDoQNJCH4LTYvF');
    assert.equal(isFollowingPlayer(graph, 'WBz3jS9GtKkXAE3rvAaUTP6A7Bot6hDoQNJCH4LTYvF'), false);
    assert.equal(isFriendWith(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), true);

    graph = removeFriendEntry(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR');
    assert.equal(isFriendWith(graph, 'Etq5ei3Z1e5ud6oXeBgY1Rbv87XUfRxvKnKLT8Knw2hR'), false);
  });

  it('hides the Add Friend button completely when allowFriendRequests is false', () => {
    assert.equal(
      canShowAddFriendAction({
        isSelf: false,
        isNpc: false,
        isBlocked: false,
        isFriend: false,
        allowFriendRequests: true,
      }),
      true,
    );
    assert.equal(
      canShowAddFriendAction({
        isSelf: false,
        isNpc: false,
        isBlocked: false,
        isFriend: false,
        allowFriendRequests: false,
      }),
      false,
    );
    assert.equal(
      canShowAddFriendAction({
        isSelf: false,
        isNpc: false,
        isBlocked: false,
        isFriend: true,
        allowFriendRequests: true,
      }),
      false,
    );
    assert.equal(
      canShowAddFriendAction({
        isSelf: false,
        isNpc: false,
        isBlocked: true,
        isFriend: false,
        allowFriendRequests: true,
      }),
      false,
    );
  });

  it('round-trips friends, following, and pending requests through unlocked_skins tags', () => {
    let graph = DEFAULT_PLAYER_SOCIAL_GRAPH;
    graph = addFriendEntry(graph, { id: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', name: 'Alice' });
    graph = addFollowingEntry(graph, { id: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz', name: 'Bob Builder' });
    graph = addPendingOutgoingFriendRequest(graph, { id: 'BN4Ly52DUJJ1kbJBjtPeTZb4YtYWbtA8ULqWjirn8tHm', name: 'Cara' });

    const tags = encodeSocialGraphToSkinsTags(graph);
    const parsed = parseSocialGraphFromSkinsTags(['default', 'gender:male', ...tags]);

    assert.deepEqual(parsed.friends, [
      { id: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru'.toLowerCase(), name: 'Alice' },
    ]);
    assert.deepEqual(parsed.following, [
      { id: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz'.toLowerCase(), name: 'Bob Builder' },
    ]);
    assert.deepEqual(parsed.pendingOutgoingFriendRequests, [
      { id: 'BN4Ly52DUJJ1kbJBjtPeTZb4YtYWbtA8ULqWjirn8tHm'.toLowerCase(), name: 'Cara' },
    ]);
  });

  it('reconciles mutual friendship from acceptance confirmation letters', () => {
    let graph = addPendingOutgoingFriendRequest(DEFAULT_PLAYER_SOCIAL_GRAPH, {
      id: '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX',
      name: 'Hana',
    });

    const { nextGraph, newlyAddedFriends } = reconcileAcceptedFriendLetters(graph, [
      {
        kind: 'message',
        decisionState: null,
        payload: {
          senderAccount: '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX',
          senderName: 'Hana',
          friendAcceptedByAccount: '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX',
          friendAcceptedByName: 'Hana',
          body: 'Hana accepted your friend request.',
        },
      },
    ]);

    assert.equal(newlyAddedFriends.length, 1);
    assert.equal(
      newlyAddedFriends[0].id,
      '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX'.toLowerCase(),
    );
    assert.equal(isFriendWith(nextGraph, '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX'), true);
    assert.equal(hasPendingOutgoingFriendRequest(nextGraph, '4zUAsyr9khAMbRBcfa4j6fPkomhJuA1AksB8mAgzFSuX'), false);
  });

  it('reconciles mutual friendship when remote profile tags already list local player', () => {
    const graph = addPendingOutgoingFriendRequest(DEFAULT_PLAYER_SOCIAL_GRAPH, {
      id: '6L2iQNYrXYKKAyjSETgwUK9TxDKBHyXUxEFWccehkF1F',
      name: 'Kai',
    });

    const { nextGraph, newlyAddedFriends } = reconcileMutualFriendsFromRemoteProfiles(
      graph,
      '7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX',
      [
        {
          nearAccountId: '6L2iQNYrXYKKAyjSETgwUK9TxDKBHyXUxEFWccehkF1F',
          displayName: 'Kai',
          friendIds: ['7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX'],
        },
      ],
    );

    assert.equal(newlyAddedFriends.length, 1);
    assert.equal(isFriendWith(nextGraph, '6L2iQNYrXYKKAyjSETgwUK9TxDKBHyXUxEFWccehkF1F'), true);
    assert.equal(hasPendingOutgoingFriendRequest(nextGraph, '6L2iQNYrXYKKAyjSETgwUK9TxDKBHyXUxEFWccehkF1F'), false);
  });

  it('persists and restores social graph in localStorage', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    const initial = addFollowingEntry(
      addFriendEntry(DEFAULT_PLAYER_SOCIAL_GRAPH, { id: '9u1HK5473L9yVibvGuGi9DjSc7QFQYWxA8WZ44pAeKg4', name: 'Sam' }),
      { id: 'HvdEVt85F99rW8xD9yMtKBP3nk3tAA776qJYhWWaeJGV', name: 'Leo' },
    );
    writeStoredSocialGraph(initial, fakeStorage);
    const restored = readStoredSocialGraph(fakeStorage);
    assert.equal(isFriendWith(restored, '9u1HK5473L9yVibvGuGi9DjSc7QFQYWxA8WZ44pAeKg4'), true);
    assert.equal(isFollowingPlayer(restored, 'HvdEVt85F99rW8xD9yMtKBP3nk3tAA776qJYhWWaeJGV'), true);
  });

  it('merges pending friend_request letters with live broadcast signals and excludes friends/resolved/blocked', () => {
    const graph = addFriendEntry(DEFAULT_PLAYER_SOCIAL_GRAPH, {
      id: '3J64mTAoLmqppdt6M1xyFFGk1LDidNvh7xpCtdqQ9hJi',
      name: 'AlreadyFriend',
    });
    const requests = extractPendingIncomingFriendRequests({
      socialGraph: graph,
      blockedPlayers: [{ id: 'DeuPBjCB9Lpp8AJnckafYKfMyBofX6mozUJ9ujMtcHet', name: 'BlockedUser' }],
      letters: [
        {
          id: 'l-pending',
          recipientAccount: '7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX',
          kind: 'friend_request',
          title: 'Akuna wants to be friends',
          payload: { senderAccount: 'FsobAVzTA5MqCWUhjerCzbfqgx2XkXqYBRxYZG2u45YW', senderName: 'akuna', decisionState: 'pending' },
          isRead: false,
          txHash: null,
          decisionState: 'pending',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'l-declined',
          recipientAccount: '7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX',
          kind: 'friend_request',
          title: 'Declined user',
          payload: { senderAccount: '9iJpJmwkRknQA2ThAC8iBmEzKaZjVmMfWJYZwGzfJLvR', senderName: 'Nope', decisionState: 'declined' },
          isRead: true,
          txHash: null,
          decisionState: 'declined',
          createdAt: '2026-12-01T11:00:00.000Z',
        },
        {
          id: 'l-already-friend',
          recipientAccount: '7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX',
          kind: 'friend_request',
          title: 'Already friend',
          payload: { senderAccount: '3J64mTAoLmqppdt6M1xyFFGk1LDidNvh7xpCtdqQ9hJi', senderName: 'AlreadyFriend', decisionState: 'pending' },
          isRead: false,
          txHash: null,
          decisionState: 'pending',
          createdAt: '2026-12-01T11:30:00.000Z',
        },
        {
          id: 'l-blocked',
          recipientAccount: '7LcnbMx6d6MkG7v5qk2d6efuvMxEjTyBeyJMEvMszoqX',
          kind: 'friend_request',
          title: 'Blocked',
          payload: { senderAccount: 'DeuPBjCB9Lpp8AJnckafYKfMyBofX6mozUJ9ujMtcHet', senderName: 'BlockedUser', decisionState: 'pending' },
          isRead: false,
          txHash: null,
          decisionState: 'pending',
          createdAt: '2026-12-01T11:45:00.000Z',
        },
      ],
      liveSignals: [
        // Duplicate of l-pending: should dedupe and keep letterId
        {
          senderAccount: 'FsobAVzTA5MqCWUhjerCzbfqgx2XkXqYBRxYZG2u45YW',
          senderName: 'akuna',
          receivedAtMs: Date.parse('2026-12-01T10:00:05.000Z'),
        },
        // Brand-new live signal before DB fetch completes: should appear newest first
        {
          senderAccount: '2mxWn4QLgVZ2jPyAJSiTcboCmVvYSfU4g2jVoDcxa6Qh',
          senderName: 'Baru',
          receivedAtMs: Date.parse('2026-12-01T12:00:00.000Z'),
        },
      ],
    });

    assert.equal(requests.length, 2);
    assert.equal(
      requests[0].senderAccount,
      '2mxWn4QLgVZ2jPyAJSiTcboCmVvYSfU4g2jVoDcxa6Qh'.toLowerCase(),
    );
    assert.equal(
      requests[1].senderAccount,
      'FsobAVzTA5MqCWUhjerCzbfqgx2XkXqYBRxYZG2u45YW'.toLowerCase(),
    );
    assert.equal(requests[1].letterId, 'l-pending');
  });
});
