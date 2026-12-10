import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canReplyToLetter,
  formatReplySubject,
  getLetterDecisionCopy,
  getLetterKindLabel,
  getLetterListRowState,
  getLetterReplyRecipientAccount,
  getLetterSenderDisplayName,
  hasLetterDecisionCard,
  isLetterReadOnly,
  letterNeedsAnswer,
  normalizeLetterDecisionState,
  normalizeLetterKind,
  shouldCreateTransferLetter,
  type CerriaLetter,
} from './lettersRules';

describe('lettersRules (official inbox email model)', () => {
  it('normalizes legacy purchase certificate kinds to certificate and preserves canonical kinds', () => {
    assert.equal(normalizeLetterKind('property_purchase'), 'certificate');
    assert.equal(normalizeLetterKind('item_purchase'), 'certificate');
    assert.equal(normalizeLetterKind('announcement'), 'announcement');
    assert.equal(normalizeLetterKind('invitation'), 'invitation');
    assert.equal(normalizeLetterKind('trade_offer'), 'trade_offer');
    assert.equal(normalizeLetterKind('friend_request'), 'friend_request');
    assert.equal(normalizeLetterKind('certificate'), 'certificate');
    assert.equal(normalizeLetterKind('message'), 'message');

    // Payload-embedded letterKind takes precedence when DB row used a fallback kind
    assert.equal(
      normalizeLetterKind('item_purchase', { letterKind: 'invitation', eventTitle: 'Plaza Jam' }),
      'invitation',
    );
    assert.equal(
      normalizeLetterKind('item_purchase', { letterKind: 'message', body: 'Hello!' }),
      'message',
    );
  });

  it('embeds decision cards ONLY in invitation, trade_offer, and friend_request', () => {
    assert.equal(hasLetterDecisionCard('invitation'), true);
    assert.equal(hasLetterDecisionCard('trade_offer'), true);
    assert.equal(hasLetterDecisionCard('friend_request'), true);

    assert.equal(hasLetterDecisionCard('announcement'), false);
    assert.equal(hasLetterDecisionCard('certificate'), false);
    assert.equal(hasLetterDecisionCard('message'), false);

    assert.ok(getLetterDecisionCopy('invitation'));
    assert.ok(getLetterDecisionCopy('trade_offer'));
    assert.ok(getLetterDecisionCopy('friend_request'));
    assert.equal(getLetterDecisionCopy('announcement'), null);
    assert.equal(getLetterDecisionCopy('certificate'), null);
    assert.equal(getLetterDecisionCopy('message'), null);
  });

  it('treats announcement and certificate as strictly read-only (no reply, no decision card)', () => {
    assert.equal(isLetterReadOnly('announcement'), true);
    assert.equal(isLetterReadOnly('certificate'), true);
    assert.equal(isLetterReadOnly('message'), false);
    assert.equal(isLetterReadOnly('invitation'), false);
    assert.equal(isLetterReadOnly('trade_offer'), false);
    assert.equal(isLetterReadOnly('friend_request'), false);

    assert.equal(
      canReplyToLetter({ kind: 'announcement', payload: { senderAccount: 'cerria_city_hall' } }),
      false,
    );
    assert.equal(
      canReplyToLetter({
        kind: 'certificate',
        payload: { sellerAccount: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
      }),
      false,
    );
    assert.equal(
      canReplyToLetter({
        kind: 'message',
        payload: { senderAccount: 'So11111111111111111111111111111111111111112' },
      }),
      true,
    );
    assert.equal(
      canReplyToLetter({
        kind: 'invitation',
        payload: { senderAccount: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
      }),
      true,
    );
  });

  it('tracks the three letter list states: unread, read, and needs-an-answer even after reading', () => {
    const unreadMessage: Pick<CerriaLetter, 'kind' | 'isRead' | 'decisionState'> = {
      kind: 'message',
      isRead: false,
      decisionState: null,
    };
    assert.deepEqual(getLetterListRowState(unreadMessage), {
      isUnread: true,
      needsAnswer: false,
      envelopeIcon: 'closed',
      decisionBadge: null,
    });

    const readMessage: Pick<CerriaLetter, 'kind' | 'isRead' | 'decisionState'> = {
      kind: 'message',
      isRead: true,
      decisionState: null,
    };
    assert.deepEqual(getLetterListRowState(readMessage), {
      isUnread: false,
      needsAnswer: false,
      envelopeIcon: 'open',
      decisionBadge: null,
    });

    // Decision-bearing letter keeps "waiting for your answer" after being read
    const readPendingInvite: Pick<CerriaLetter, 'kind' | 'isRead' | 'decisionState'> = {
      kind: 'invitation',
      isRead: true,
      decisionState: 'pending',
    };
    assert.equal(letterNeedsAnswer(readPendingInvite), true);
    assert.deepEqual(getLetterListRowState(readPendingInvite), {
      isUnread: false,
      needsAnswer: true,
      envelopeIcon: 'open',
      decisionBadge: 'waiting',
    });

    // Once answered, needsAnswer clears
    const acceptedInvite: Pick<CerriaLetter, 'kind' | 'isRead' | 'decisionState'> = {
      kind: 'invitation',
      isRead: true,
      decisionState: 'accepted',
    };
    assert.equal(letterNeedsAnswer(acceptedInvite), false);
    assert.deepEqual(getLetterListRowState(acceptedInvite), {
      isUnread: false,
      needsAnswer: false,
      envelopeIcon: 'open',
      decisionBadge: 'accepted',
    });
  });

  it('defaults decisionState to pending for decision-bearing kinds and null for others', () => {
    assert.equal(normalizeLetterDecisionState('trade_offer', undefined), 'pending');
    assert.equal(normalizeLetterDecisionState('friend_request', 'accepted'), 'accepted');
    assert.equal(normalizeLetterDecisionState('invitation', 'declined'), 'declined');
    assert.equal(normalizeLetterDecisionState('announcement', 'pending'), null);
    assert.equal(normalizeLetterDecisionState('certificate', 'pending'), null);
    assert.equal(normalizeLetterDecisionState('message', 'pending'), null);
  });

  it('formats reply subjects without stacking Re: prefixes and resolves sender names cleanly', () => {
    assert.equal(formatReplySubject('Sunset Plaza Meetup'), 'Re: Sunset Plaza Meetup');
    assert.equal(formatReplySubject('Re: Sunset Plaza Meetup'), 'Re: Sunset Plaza Meetup');
    assert.equal(formatReplySubject('   '), 'Re: Your letter');

    assert.equal(
      getLetterSenderDisplayName({ kind: 'announcement', payload: {} }),
      'City Hall',
    );
    assert.equal(
      getLetterSenderDisplayName({
        kind: 'certificate',
        payload: { sellerName: 'Urban Scooter Showroom' },
      }),
      'Urban Scooter Showroom',
    );
    assert.equal(
      getLetterReplyRecipientAccount({ payload: { senderAccount: 'Alex_Cerria' } }),
      'alex_cerria',
    );
    assert.equal(getLetterKindLabel('announcement'), 'City Notice');
  });

  it('skips Letters for small everyday transfers without a note, and sends Letters only for noted or large transfers', () => {
    assert.equal(shouldCreateTransferLetter({ amount: 0.01, currency: 'SOL', amountUsd: 1.5 }), false);
    assert.equal(shouldCreateTransferLetter({ amount: 50, currency: 'RESPITE', amountUsd: 0.5 }), false);
    assert.equal(shouldCreateTransferLetter({ amount: 0.01, currency: 'SOL', note: '   ', amountUsd: 1.5 }), false);

    // Personal note always warrants a Letter
    assert.equal(
      shouldCreateTransferLetter({ amount: 0.01, currency: 'SOL', note: 'Coffee treat!', amountUsd: 1.5 }),
      true,
    );
    // Large transfer warrants a Letter
    assert.equal(shouldCreateTransferLetter({ amount: 0.25, currency: 'SOL', amountUsd: 35 }), true);
    assert.equal(shouldCreateTransferLetter({ amount: 2500, currency: 'RESPITE' }), true);
    assert.equal(shouldCreateTransferLetter({ amount: 0.3, currency: 'SOL' }), true);
  });
});
