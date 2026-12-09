import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  SOLANA_CONFIG,
  formatShortSolanaAddress,
  getSolscanAccountUrl,
  getSolscanTokenUrl,
  isValidSolanaAddress,
  respiteToSol,
  respiteToUsd,
} from './solanaConfig';
import type { SolanaCluster } from './solanaTypes';

/**
 * In-phone pending transaction queue rules & plain-English Solana formatting.
 *
 * Every wallet transaction requires explicit player approval before signing.
 * Requests carry an expiry and cannot be confirmed once expired.
 */

export const PENDING_TX_TTL_MS = 120_000;

export type PendingTokenSafetyBadge = 'healthy' | 'caution' | 'high_risk';

export interface LocalTxConfirmRequest {
  signerAccountId: string;
  receiverId: string;
  methodName: string;
  args?: Record<string, unknown>;
  /** Optional Solana lamports amount for native SOL transfers/swaps. */
  lamports?: string | number;
  /** Optional SPL token amount in human units (e.g. USDC, BONK, JUP). */
  tokenAmountUi?: number;
  /** Optional currency symbol ('SOL' | 'USDC' | 'RESPITE' | 'BONK' | etc.). */
  tokenSymbol?: string;
  /** Optional SPL token mint address (Base58) for Solscan link & safety check. */
  tokenMint?: string;
  /** Live USD value computed via CoinGecko spot price. */
  amountUsd?: number;
  /** Live SOL/USD rate from CoinGecko when estimating SOL payments. */
  solUsdPrice?: number;
  /** Optional pre-swap token safety verdict from Token Check. */
  safetyVerdict?: PendingTokenSafetyBadge;
  /** Optional safety summary pill text (e.g. "Supply locked · Easy to trade"). */
  safetyNote?: string;
  /** Optional Solana cluster override. */
  cluster?: SolanaCluster;
  /** Optional legacy gas / raw deposit fields kept optional for backward test compatibility. */
  gas?: string;
  depositYocto?: string;
}

export interface PendingWalletTxItem {
  id: string;
  request: LocalTxConfirmRequest;
  createdAtMs: number;
  expiresAtMs: number;
  resolve: (approved: boolean) => void;
  resolved?: boolean;
}

export interface PendingTxDisplaySummary {
  actionLabel: string;
  itemLabel: string | null;
  amountLabel: string | null;
  usdEstimateLabel: string | null;
  solEstimateLabel: string | null;
  networkLabel: string;
  recipientLabel: string;
  recipientExplorerUrl: string | null;
  tokenExplorerUrl: string | null;
  safetyVerdict: PendingTokenSafetyBadge | null;
  safetyNote: string | null;
  detailRows: ReadonlyArray<[string, string]>;
  feeNote: string;
}

const PLAIN_ENGLISH_METHOD_LABELS: Record<string, string> = {
  swap_sol_for_respite: 'Exchange SOL for RESPITE',
  swap_usdc_for_respite: 'Exchange USDC for RESPITE',
  swap_respite_for_sol: 'Exchange RESPITE for SOL',
  swap_jupiter: 'Swap Solana Tokens (Jupiter)',
  solana_pay_usdc: 'Pay with USDC (Solana Pay)',
  solana_pay_sol: 'Pay with SOL (Solana Pay)',
  pay_with_any_token: 'Pay with Solana Token',
  topup_respite_sol: 'Top Up RESPITE with SOL',
  transfer_spl: 'Send SPL Token',
  transfer_respite: 'Send RESPITE',
  buy_starter_pack: 'Buy Cerria Starter Pass',
  certify_fish_collectible: 'Save Fish Collectible on Solana',
  rent_commercial_lot: 'Rent Commercial Shop Lot',
  sign_session_auth: 'Verify Citizen Wallet Session',
  buy_merchant_item: 'Buy item from Shop',
  sell_merchant_item: 'Sell item to Shop',
  purchase_citizen_asset: 'Buy House or Companion',
  list_property_deed: 'List House for sale',
  list_property_furniture: 'List Furniture for sale',
  buy_property: 'Buy listed property',
  cancel_property_listing: 'Cancel property listing',
  mint_fish_nft: 'Save Fish as Collectible',
  mint_fish_nft_attested: 'Save Fish as Collectible',
  list_fish_nft: 'List Fish for sale',
  buy_fish_nft: 'Buy Fish',
  unlist_fish_nft: 'Remove Fish listing',
  ft_transfer: 'Send RESPITE',
  ft_transfer_call: 'Pay with RESPITE',
  nft_transfer: 'Send Collectible',
  mt_transfer: 'Send Collectible Item',
  fund_deed_royalty: 'Add to House Account',
  claim_deed_payout: 'Collect from House Account',
  authorize_deed_session_key: 'Allow House Access',
  mint_merchant_item: 'Claim Shop Item',
  bull_bear_bet: 'Stake RESPITE in Bull vs Bear Arena',
  mint_citizen_passport: 'Mint Solana × CoinGecko Collection Pass',
  list_collection_pass: 'List Collection Pass on Cerria Marketplace',
  buy_collection_pass: 'Buy Collection Pass on Cerria Marketplace',
  unlist_collection_pass: 'Cancel Collection Pass Listing',
  // Legacy method aliases mapped to clean Solana copy
  swap_near_for_respite: 'Exchange SOL for RESPITE',
  claim_hana_welcome_near: 'Buy Cerria Starter Pass',
  claim_hana_welcome_near_attested: 'Buy Cerria Starter Pass',
};

const DETAIL_KEY_LABELS: Record<string, string> = {
  catalog_id: 'Item',
  token_id: 'Collectible ID',
  listing_id: 'Listing',
  item_id: 'Item',
  amount: 'Amount',
  price: 'Price',
  receiver_id: 'Recipient',
  memo: 'Order Ref',
  order_id: 'Order Ref',
};

export function createPendingWalletTxItem(params: {
  id: string;
  request: LocalTxConfirmRequest;
  resolve: (approved: boolean) => void;
  nowMs?: number;
  ttlMs?: number;
}): PendingWalletTxItem {
  const createdAtMs = params.nowMs ?? Date.now();
  const ttlMs = params.ttlMs ?? PENDING_TX_TTL_MS;
  return {
    id: params.id,
    request: params.request,
    createdAtMs,
    expiresAtMs: createdAtMs + Math.max(1_000, ttlMs),
    resolve: params.resolve,
    resolved: false,
  };
}

export function isPendingTxExpired(
  item: Pick<PendingWalletTxItem, 'expiresAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  return nowMs >= item.expiresAtMs;
}

export function canConfirmPendingTx(
  item: Pick<PendingWalletTxItem, 'expiresAtMs' | 'resolved'>,
  nowMs: number = Date.now(),
): boolean {
  return !item.resolved && !isPendingTxExpired(item, nowMs);
}

export function getPendingTxRemainingSeconds(
  item: Pick<PendingWalletTxItem, 'expiresAtMs'>,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, Math.ceil((item.expiresAtMs - nowMs) / 1000));
}

export function formatPendingTxCountdown(remainingSeconds: number): string {
  const clamped = Math.max(0, Math.floor(remainingSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function partitionPendingWalletTxs<T extends Pick<PendingWalletTxItem, 'expiresAtMs'>>(
  items: readonly T[],
  nowMs: number = Date.now(),
): { active: T[]; expired: T[] } {
  const active: T[] = [];
  const expired: T[] = [];
  for (const item of items) {
    if (isPendingTxExpired(item, nowMs)) {
      expired.push(item);
    } else {
      active.push(item);
    }
  }
  return { active, expired };
}

export function formatSolFromLamports(lamports: string | number | bigint | undefined): string {
  if (lamports === undefined || lamports === null) return '0';
  try {
    const raw =
      typeof lamports === 'bigint'
        ? lamports
        : typeof lamports === 'number'
          ? BigInt(Math.max(0, Math.trunc(lamports)))
          : BigInt(String(lamports).trim() || '0');
    if (raw <= 0n) return '0';
    const whole = raw / BigInt(LAMPORTS_PER_SOL);
    const frac = raw % BigInt(LAMPORTS_PER_SOL);
    const fracStr = frac.toString().padStart(9, '0').slice(0, 6).replace(/0+$/, '');
    return fracStr ? `${whole}.${fracStr}` : `${whole}`;
  } catch {
    return '0';
  }
}

function formatUsdCost(usd: number): string | null {
  if (!Number.isFinite(usd) || usd <= 0) return null;
  if (usd < 0.01) return '≈ < $0.01 USD · Live rate by CoinGecko';
  return `≈ $${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD · Live rate by CoinGecko`;
}

function normalizeRespiteRawUnits(rawAmount: string): string {
  const trimmed = rawAmount.trim();
  if (/^\d{9,}$/.test(trimmed)) {
    const raw = BigInt(trimmed);
    const whole = raw / 100_000_000n;
    const frac = raw % 100_000_000n;
    const fracStr = frac.toString().padStart(8, '0').slice(0, 4).replace(/0+$/, '');
    return fracStr ? `${whole}.${fracStr}` : `${whole}`;
  }
  return trimmed;
}

export function formatPendingTxSummary(request: LocalTxConfirmRequest): PendingTxDisplaySummary {
  const actionLabel = PLAIN_ENGLISH_METHOD_LABELS[request.methodName] ?? 'Confirm Solana Payment';
  const args = request.args ?? {};
  const cluster = request.cluster ?? SOLANA_CONFIG.cluster;
  const networkLabel = cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';
  const effectiveSolUsd =
    typeof request.solUsdPrice === 'number' &&
    Number.isFinite(request.solUsdPrice) &&
    request.solUsdPrice > 0
      ? request.solUsdPrice
      : DEFAULT_FALLBACK_SOL_USD;

  const itemRaw = args.catalog_id ?? args.item_id ?? args.listing_id ?? args.token_id;
  const itemLabel =
    typeof itemRaw === 'string' || typeof itemRaw === 'number'
      ? String(itemRaw).replace(/_/g, ' ')
      : null;

  const recipientRaw =
    typeof args.receiver_id === 'string' && args.receiver_id.trim().length > 0
      ? args.receiver_id.trim()
      : request.receiverId;
  const recipientIsSolana = isValidSolanaAddress(recipientRaw);
  const recipientLabel = recipientIsSolana
    ? formatShortSolanaAddress(recipientRaw, 6, 6)
    : recipientRaw;
  const recipientExplorerUrl = recipientIsSolana
    ? getSolscanAccountUrl(recipientRaw, cluster)
    : null;
  const tokenExplorerUrl =
    request.tokenMint && isValidSolanaAddress(request.tokenMint)
      ? getSolscanTokenUrl(request.tokenMint, cluster)
      : null;

  const solAmountStr = formatSolFromLamports(request.lamports);
  const hasSolLamports = solAmountStr !== '0';

  const isRespiteMethod =
    request.methodName === 'ft_transfer' ||
    request.methodName === 'ft_transfer_call' ||
    request.methodName === 'transfer_respite' ||
    request.methodName === 'swap_respite_for_sol';

  let amountLabel: string | null = null;
  let computedUsd: number | null =
    typeof request.amountUsd === 'number' && Number.isFinite(request.amountUsd) && request.amountUsd > 0
      ? request.amountUsd
      : null;
  let computedSolEstimate: number | null = null;
  let amountShownInHeader = false;
  let priceShownInHeader = false;

  if (
    typeof request.tokenAmountUi === 'number' &&
    Number.isFinite(request.tokenAmountUi) &&
    request.tokenAmountUi > 0
  ) {
    const sym = (request.tokenSymbol || 'USDC').trim().toUpperCase();
    const formatted = request.tokenAmountUi.toLocaleString('en-US', {
      maximumFractionDigits: sym === 'USDC' ? 2 : 6,
    });
    amountLabel = `${formatted} ${sym}`;
    amountShownInHeader = true;
    if (computedUsd === null && sym === 'USDC') {
      computedUsd = request.tokenAmountUi;
    } else if (computedUsd === null && sym === 'SOL') {
      computedUsd = request.tokenAmountUi * effectiveSolUsd;
    } else if (computedUsd === null && sym === 'RESPITE') {
      computedUsd = respiteToUsd(request.tokenAmountUi);
    }
    if (sym === 'RESPITE') {
      computedSolEstimate = respiteToSol(request.tokenAmountUi, effectiveSolUsd);
    }
  } else if (hasSolLamports) {
    amountLabel = `${solAmountStr} SOL`;
    amountShownInHeader = true;
    if (computedUsd === null) {
      computedUsd = Number(solAmountStr) * effectiveSolUsd;
    }
  } else if (typeof args.amount === 'string' || typeof args.amount === 'number') {
    const normalizedStr = isRespiteMethod
      ? normalizeRespiteRawUnits(String(args.amount))
      : String(args.amount);
    const num = Number(normalizedStr);
    const formatted = Number.isFinite(num)
      ? num.toLocaleString('en-US', { maximumFractionDigits: 4 })
      : normalizedStr;
    const sym = request.tokenSymbol?.trim().toUpperCase() || (isRespiteMethod ? 'RESPITE' : '');
    amountLabel = sym ? `${formatted} ${sym}` : formatted;
    amountShownInHeader = true;
    if (Number.isFinite(num) && num > 0 && sym === 'RESPITE') {
      if (computedUsd === null) computedUsd = respiteToUsd(num);
      computedSolEstimate = respiteToSol(num, effectiveSolUsd);
    }
  } else if (typeof args.price === 'string' || typeof args.price === 'number') {
    const num = Number(args.price);
    const formatted = Number.isFinite(num)
      ? num.toLocaleString('en-US', { maximumFractionDigits: 4 })
      : String(args.price);
    amountLabel = `${formatted} RESPITE`;
    priceShownInHeader = true;
    if (Number.isFinite(num) && num > 0) {
      if (computedUsd === null) computedUsd = respiteToUsd(num);
      computedSolEstimate = respiteToSol(num, effectiveSolUsd);
    }
  }

  const detailRows: Array<[string, string]> = [];
  const interesting = ['catalog_id', 'item_id', 'listing_id', 'token_id', 'order_id', 'memo', 'amount', 'price'];
  for (const key of interesting) {
    if (key === 'amount' && amountShownInHeader) continue;
    if (key === 'price' && priceShownInHeader) continue;
    const value = args[key];
    if (typeof value === 'string' || typeof value === 'number') {
      const displayVal =
        key === 'catalog_id' || key === 'item_id'
          ? String(value).replace(/_/g, ' ')
          : key === 'amount' && isRespiteMethod
            ? `${normalizeRespiteRawUnits(String(value))} RESPITE`
            : String(value);
      detailRows.push([DETAIL_KEY_LABELS[key] ?? key.replace(/_/g, ' '), displayVal]);
    }
  }

  return {
    actionLabel,
    itemLabel,
    amountLabel,
    usdEstimateLabel: computedUsd !== null ? formatUsdCost(computedUsd) : null,
    solEstimateLabel:
      computedSolEstimate !== null && Number.isFinite(computedSolEstimate) && computedSolEstimate > 0
        ? `≈ ${computedSolEstimate.toFixed(4)} SOL (1 RESPITE = $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)})`
        : null,
    networkLabel,
    recipientLabel,
    recipientExplorerUrl,
    tokenExplorerUrl,
    safetyVerdict: request.safetyVerdict ?? null,
    safetyNote: request.safetyNote ?? null,
    detailRows: detailRows.slice(0, 3),
    feeNote: 'Solana network fee: < $0.001 (~0.000005 SOL)',
  };
}
