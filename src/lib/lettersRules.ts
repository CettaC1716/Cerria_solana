import { CERRIA_CITY_NAME } from './cerriaBrand';

/**
 * Pure domain rules for the Cerria Letters inbox (email model).
 *
 * Letters represent formal city messages that a player reads and optionally
 * answers:
 * - Read-only kinds: `announcement`, `certificate` (no reply, no decision card)
 * - Reply-only kind: `message` (read + reply, no decision card)
 * - Decision-bearing kinds: `invitation`, `trade_offer`, `friend_request`
 *   (read + reply + embedded decision card)
 */

export type CerriaLetterKind =
  | 'announcement'
  | 'invitation'
  | 'trade_offer'
  | 'friend_request'
  | 'certificate'
  | 'message';

export type LegacyCerriaLetterKind = 'property_purchase' | 'item_purchase';

export type CerriaLetterInputKind = CerriaLetterKind | LegacyCerriaLetterKind;

export type CerriaLetterDecisionState = 'pending' | 'accepted' | 'declined';

export interface CerriaLetterPayload {
  // Email & formal letter fields
  senderName?: string;
  senderAccount?: string;
  body?: string;
  replyToLetterId?: string;
  replyToSubject?: string;
  letterKind?: CerriaLetterKind;
  decisionState?: CerriaLetterDecisionState;
  decisionUpdatedAt?: string;

  // Event invitation fields
  eventTitle?: string;
  eventLocation?: string;
  eventTime?: string;

  // Formal trade offer fields
  tradeListingId?: string;
  tradeOfferSummary?: string;

  // Mutual friend acceptance confirmation metadata
  friendAcceptedByAccount?: string;
  friendAcceptedByName?: string;

  // Purchase certificate fields (kept compatible with existing records)
  buyerName?: string;
  buyerAccount?: string;
  sellerName?: string;
  sellerAccount?: string;
  itemName?: string;
  itemId?: string;
  tokenId?: string;
  assetKind?: string;
  houseStyle?: string;
  deedTokenId?: string;
  estateAccount?: string;
  priceAmount?: number;
  priceCurrency?: string;
  settlementContract?: string;
  paymentTx?: string;

  // P2P RESPITE transfer invoice & modern boutique receipt fields
  documentType?: 'ownership_deed' | 'respite_transfer_invoice' | 'boutique_receipt';
  transferNote?: string;
  orderNumber?: string;
  storefrontLocation?: string;
  receiptItems?: Array<{
    itemId?: string;
    name: string;
    category?: string;
    variant?: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    thumbnailUrl?: string;
  }>;
  subtotalAmount?: number;
  serviceFeeAmount?: number;
  paymentMethodLabel?: string;
  conversionNote?: string;
  technicalReference?: string;
  explorerUrl?: string;
}

export interface CerriaLetter {
  id: string;
  recipientAccount: string;
  kind: CerriaLetterKind;
  title: string;
  payload: CerriaLetterPayload;
  txHash: string | null;
  isRead: boolean;
  decisionState: CerriaLetterDecisionState | null;
  createdAt: string;
}

const CANONICAL_LETTER_KINDS = new Set<CerriaLetterKind>([
  'announcement',
  'invitation',
  'trade_offer',
  'friend_request',
  'certificate',
  'message',
]);

const DECISION_BEARING_KINDS = new Set<CerriaLetterKind>([
  'invitation',
  'trade_offer',
  'friend_request',
]);

const READ_ONLY_KINDS = new Set<CerriaLetterKind>([
  'announcement',
  'certificate',
]);

export function isCanonicalLetterKind(value: unknown): value is CerriaLetterKind {
  return typeof value === 'string' && CANONICAL_LETTER_KINDS.has(value as CerriaLetterKind);
}

/**
 * Normalizes legacy DB kinds (`property_purchase`, `item_purchase`) and
 * payload-embedded `letterKind` overrides into one of the six canonical kinds.
 */
export function normalizeLetterKind(
  rawKind: string | null | undefined,
  payload?: CerriaLetterPayload | null,
): CerriaLetterKind {
  if (payload?.letterKind && isCanonicalLetterKind(payload.letterKind)) {
    return payload.letterKind;
  }
  const clean = typeof rawKind === 'string' ? rawKind.trim().toLowerCase() : '';
  if (isCanonicalLetterKind(clean)) {
    return clean;
  }
  if (clean === 'property_purchase' || clean === 'item_purchase') {
    return 'certificate';
  }
  if (
    payload &&
    (payload.deedTokenId ||
      payload.itemName ||
      payload.settlementContract ||
      payload.paymentTx)
  ) {
    return 'certificate';
  }
  return 'message';
}

export function hasLetterDecisionCard(kind: CerriaLetterKind): boolean {
  return DECISION_BEARING_KINDS.has(kind);
}

export function isLetterReadOnly(kind: CerriaLetterKind): boolean {
  return READ_ONLY_KINDS.has(kind);
}

export function normalizeLetterDecisionState(
  kind: CerriaLetterKind,
  rawState: unknown,
): CerriaLetterDecisionState | null {
  if (!hasLetterDecisionCard(kind)) return null;
  if (rawState === 'accepted' || rawState === 'declined' || rawState === 'pending') {
    return rawState;
  }
  return 'pending';
}

export function letterNeedsAnswer(
  letter: Pick<CerriaLetter, 'kind' | 'decisionState'>,
): boolean {
  return hasLetterDecisionCard(letter.kind) && letter.decisionState === 'pending';
}

export function canReplyToLetter(
  letter: Pick<CerriaLetter, 'kind' | 'payload'>,
): boolean {
  if (
    letter.kind === 'certificate' &&
    letter.payload?.documentType === 'respite_transfer_invoice' &&
    Boolean(getLetterReplyRecipientAccount(letter))
  ) {
    return true;
  }
  return !isLetterReadOnly(letter.kind);
}

export const LARGE_TRANSFER_LETTER_USD_THRESHOLD = 25;
export const LARGE_TRANSFER_LETTER_SOL_THRESHOLD = 0.25;
export const LARGE_TRANSFER_LETTER_RESPITE_THRESHOLD = 2500;

/**
 * Decides whether a P2P transfer warrants a formal Letter in the recipient's
 * Inbox. Everyday small transfers without a personal note belong in Wallet
 * Activity + a lightweight toast rather than cluttering Letters.
 */
export function shouldCreateTransferLetter(params: {
  amount: number;
  currency?: string | null;
  note?: string | null;
  amountUsd?: number | null;
}): boolean {
  if (String(params.note || '').trim().length > 0) {
    return true;
  }
  const amt = Number(params.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return false;
  }
  const usd = Number(params.amountUsd);
  if (Number.isFinite(usd) && usd > 0) {
    return usd >= LARGE_TRANSFER_LETTER_USD_THRESHOLD;
  }
  const currency = String(params.currency || '').trim().toUpperCase();
  if (currency === 'SOL') {
    return amt >= LARGE_TRANSFER_LETTER_SOL_THRESHOLD;
  }
  if (currency === 'USDC') {
    return amt >= LARGE_TRANSFER_LETTER_USD_THRESHOLD;
  }
  if (currency === 'RESPITE') {
    return amt >= LARGE_TRANSFER_LETTER_RESPITE_THRESHOLD;
  }
  return false;
}

export function getLetterReplyRecipientAccount(
  letter: Pick<CerriaLetter, 'payload'>,
): string | null {
  const raw = (letter.payload.senderAccount || letter.payload.sellerAccount || '').trim().toLowerCase();
  return raw.length >= 2 ? raw : null;
}

export function getLetterSenderDisplayName(
  letter: Pick<CerriaLetter, 'kind' | 'payload'>,
): string {
  const explicit = letter.payload.senderName?.trim();
  if (explicit) return explicit;
  if (letter.kind === 'certificate') {
    return (
      letter.payload.sellerName?.trim() ||
      letter.payload.sellerAccount?.trim() ||
      CERRIA_CITY_NAME
    );
  }
  if (letter.kind === 'announcement') {
    return 'City Hall';
  }
  return letter.payload.senderAccount?.trim() || 'Cerria Citizen';
}

export function getLetterKindLabel(kind: CerriaLetterKind): string {
  switch (kind) {
    case 'announcement':
      return 'City Notice';
    case 'invitation':
      return 'Invitation';
    case 'trade_offer':
      return 'Trade Offer';
    case 'friend_request':
      return 'Friend Request';
    case 'certificate':
      return 'Certificate';
    case 'message':
      return 'Letter';
  }
}

export function getLetterDecisionCopy(kind: CerriaLetterKind): {
  heading: string;
  acceptLabel: string;
  declineLabel: string;
  acceptedBadge: string;
  declinedBadge: string;
} | null {
  switch (kind) {
    case 'invitation':
      return {
        heading: 'Event RSVP',
        acceptLabel: 'Going',
        declineLabel: 'Decline',
        acceptedBadge: 'Going',
        declinedBadge: 'Declined',
      };
    case 'trade_offer':
      return {
        heading: 'Formal Trade Offer',
        acceptLabel: 'Accept',
        declineLabel: 'Decline',
        acceptedBadge: 'Accepted',
        declinedBadge: 'Declined',
      };
    case 'friend_request':
      return {
        heading: 'Friend Request',
        acceptLabel: 'Accept',
        declineLabel: 'Decline',
        acceptedBadge: 'Accepted',
        declinedBadge: 'Declined',
      };
    default:
      return null;
  }
}

export function formatReplySubject(originalSubject: string): string {
  const clean = (originalSubject || '').trim();
  if (!clean) return 'Re: Your letter';
  if (/^re:\s*/i.test(clean)) return clean;
  return `Re: ${clean}`.slice(0, 160);
}

export interface LetterListRowState {
  isUnread: boolean;
  needsAnswer: boolean;
  envelopeIcon: 'closed' | 'open';
  decisionBadge: 'waiting' | 'accepted' | 'declined' | null;
}

export function getLetterListRowState(
  letter: Pick<CerriaLetter, 'kind' | 'isRead' | 'decisionState'>,
): LetterListRowState {
  const isUnread = !letter.isRead;
  const needsAnswer = letterNeedsAnswer(letter);
  let decisionBadge: LetterListRowState['decisionBadge'] = null;
  if (hasLetterDecisionCard(letter.kind)) {
    if (letter.decisionState === 'accepted') decisionBadge = 'accepted';
    else if (letter.decisionState === 'declined') decisionBadge = 'declined';
    else decisionBadge = 'waiting';
  }
  return {
    isUnread,
    needsAnswer,
    envelopeIcon: isUnread ? 'closed' : 'open',
    decisionBadge,
  };
}
