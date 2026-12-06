import {
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  SOLANA_CONFIG,
  USDC_DECIMALS,
  getSolscanTxUrl,
  isValidSolanaAddress,
  isValidSolanaSignature,
  normalizeSolanaAddress,
  sameSolanaAddress,
} from './solanaConfig';
import type { SolanaCluster } from './solanaTypes';

/**
 * Deterministic On-Chain Solana Payment Verification & Anti-Replay Rules
 * ======================================================================
 * Verifies Solana `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 0`)
 * results for SOL, USDC, and SPL token payments (including Jupiter-routed inner instructions).
 *
 * Defends against:
 * 1. Invalid / malformed Base58 transaction signatures (must decode to 64 bytes)
 * 2. Unconfirmed / failed transactions (`meta.err !== null`)
 * 3. Signer spoofing (case-sensitive Base58 buyer wallet must be a tx signer)
 * 4. Alt-wallet diversion (destination / token owner must match authorized treasury)
 * 5. Fake mint spoofing (SPL mint must strictly match expected USDC / SPL mint)
 * 6. Underpayment & price tampering (enforces canonical server-side minimum price)
 * 7. Missing or tampered order memo (`spl-memo`) when orderId binding is required
 * 8. Replay attacks across accounts or orders (case-sensitive Base58 comparison)
 */

export const SPL_MEMO_PROGRAM_IDS = new Set<string>([
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo',
]);

export const SPL_TOKEN_PROGRAM_IDS = new Set<string>([
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
]);

export const SYSTEM_PROGRAM_ID = '11111111111111111111111111111111';

/**
 * Authoritative minimum RESPITE prices for high-value catalog SKUs.
 */
export const CANONICAL_MIN_RESPITE_PRICE_BY_SKU: Readonly<Record<string, number>> = {
  private_house_deed: 100,
  spring_courtyard_villa_deed: 180,
  spring_courtyard_villa: 180,
  electric_scooter_bike: 85,
  shop_glass_corner_3story: 250,
  shop_brick_rooftop_deck: 200,
  shop_canopy_storefront_2story: 160,
  nft_golden_poseidon_rod: 15,
  nft_sonar_fishfinder_pro: 12,
  atelier_noir_set: 65,
  atelier_solaris_set: 70,
};

export interface SolanaRpcAccountKey {
  pubkey: string;
  signer?: boolean;
  writable?: boolean;
  source?: string;
}

export interface SolanaRpcParsedInstruction {
  program?: string;
  programId?: string;
  parsed?:
    | string
    | {
        type?: string;
        info?: Record<string, unknown>;
      };
  data?: string;
  accounts?: string[];
}

export interface SolanaRpcInnerInstructionGroup {
  index: number;
  instructions: SolanaRpcParsedInstruction[];
}

export interface SolanaRpcTokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  programId?: string;
  uiTokenAmount?: {
    amount?: string;
    decimals?: number;
    uiAmount?: number | null;
    uiAmountString?: string;
  };
}

export interface SolanaRpcTransactionResult {
  slot?: number;
  blockTime?: number | null;
  version?: number | 'legacy';
  transaction?: {
    signatures?: string[];
    message?: {
      accountKeys?: Array<string | SolanaRpcAccountKey>;
      instructions?: SolanaRpcParsedInstruction[];
    };
  };
  meta?: {
    err: unknown;
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: SolanaRpcTokenBalance[];
    postTokenBalances?: SolanaRpcTokenBalance[];
    innerInstructions?: SolanaRpcInnerInstructionGroup[] | null;
    logMessages?: string[] | null;
  } | null;
}

export type SolanaExpectedCurrency = 'SOL' | 'USDC' | 'SPL';

export interface VerifySolanaPaymentRpcInput {
  txSignature: string;
  txResult: SolanaRpcTransactionResult | null | undefined;
  buyerWallet: string;
  authorizedRecipients: readonly string[];
  expectedCurrency: SolanaExpectedCurrency;
  /** Expected mint address when currency is 'USDC' or 'SPL'. */
  expectedMint?: string;
  /** Minimum base units required (lamports for SOL, micro-units for USDC/SPL). */
  requiredBaseUnits: bigint;
  /** Token decimals (9 for SOL, 6 for USDC). */
  decimals?: number;
  /** Optional orderId that must appear inside an spl-memo instruction. */
  expectedOrderId?: string;
  cluster?: SolanaCluster;
}

export type VerifySolanaPaymentRpcOutcome =
  | {
      ok: true;
      txSignature: string;
      currency: SolanaExpectedCurrency;
      signer: string;
      recipient: string;
      mint?: string;
      paidBaseUnits: string;
      paidUiAmount: number;
      memo?: string;
      explorerUrl: string;
    }
  | {
      ok: false;
      code:
        | 'invalid_signature'
        | 'invalid_buyer_wallet'
        | 'tx_not_found'
        | 'tx_failed'
        | 'signer_mismatch'
        | 'missing_transfer'
        | 'unauthorized_recipient'
        | 'mint_mismatch'
        | 'underpaid'
        | 'memo_mismatch';
      error: string;
    };

/**
 * Strictly validates a 64-byte Base58 Solana transaction signature (case-sensitive).
 */
export function isValidSolanaTxSignature(txSignature: string | null | undefined): boolean {
  return isValidSolanaSignature(txSignature);
}

/**
 * Resolves the authoritative minimum RESPITE price for a catalog SKU order.
 */
export function resolveRequiredRespiteAmount(params: {
  skuId: string;
  quantity: number;
  claimedRespite: number;
}): number {
  const safeQty = Math.max(1, Math.floor(Number(params.quantity) || 1));
  const cleanSku = params.skuId.trim().toLowerCase();
  const canonicalUnit = CANONICAL_MIN_RESPITE_PRICE_BY_SKU[cleanSku] ?? 0;
  const canonicalTotal = canonicalUnit * safeQty;
  const claimedTotal = Math.max(1, Math.round(Number(params.claimedRespite) || 0));
  return Math.max(canonicalTotal, claimedTotal);
}

/**
 * Converts a RESPITE total to required USDC base units (6 decimals) using the USD anchor.
 */
export function resolveRequiredUsdcMicroForRespite(
  respiteAmount: number,
  respiteUsdAnchor = DEFAULT_RESPITE_USD_ANCHOR,
): bigint {
  const usd = Math.max(0, respiteAmount) * Math.max(0.0001, respiteUsdAnchor);
  return BigInt(Math.ceil(usd * 10 ** USDC_DECIMALS));
}

/**
 * Converts a USD price to required SOL lamports given a live CoinGecko SOL/USD spot price,
 * with a small slippage tolerance (default 1.5%) to account for quote-to-settlement ticks.
 */
export function resolveRequiredSolLamportsForUsd(
  usdAmount: number,
  solUsdPrice: number,
  tolerancePct = 0.015,
): bigint {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) return 0n;
  if (!Number.isFinite(solUsdPrice) || solUsdPrice <= 0) {
    throw new Error('Live SOL/USD price must be positive.');
  }
  const discountedUsd = usdAmount * Math.max(0.5, 1 - Math.max(0, tolerancePct));
  const solNeeded = discountedUsd / solUsdPrice;
  return BigInt(Math.max(1, Math.floor(solNeeded * LAMPORTS_PER_SOL)));
}

function getAccountKeysList(txResult: SolanaRpcTransactionResult): SolanaRpcAccountKey[] {
  const raw = txResult.transaction?.message?.accountKeys ?? [];
  return raw.map((entry, idx) => {
    if (typeof entry === 'string') {
      return { pubkey: entry, signer: idx === 0 };
    }
    return {
      pubkey: String(entry.pubkey || ''),
      signer: Boolean(entry.signer),
      writable: Boolean(entry.writable),
      source: entry.source,
    };
  });
}

function collectAllInstructions(txResult: SolanaRpcTransactionResult): SolanaRpcParsedInstruction[] {
  const top = txResult.transaction?.message?.instructions ?? [];
  const innerGroups = txResult.meta?.innerInstructions ?? [];
  const all: SolanaRpcParsedInstruction[] = [...top];
  for (const group of innerGroups) {
    if (Array.isArray(group?.instructions)) {
      all.push(...group.instructions);
    }
  }
  return all;
}

/**
 * Extracts all SPL Memo strings present in top-level or inner instructions.
 */
export function extractSolanaTxMemos(txResult: SolanaRpcTransactionResult): string[] {
  const memos: string[] = [];
  for (const ix of collectAllInstructions(txResult)) {
    const isMemo =
      ix.program === 'spl-memo' ||
      (typeof ix.programId === 'string' && SPL_MEMO_PROGRAM_IDS.has(ix.programId));
    if (!isMemo) continue;

    if (typeof ix.parsed === 'string' && ix.parsed.trim().length > 0) {
      memos.push(ix.parsed.trim());
    } else if (ix.parsed && typeof ix.parsed === 'object' && typeof ix.parsed.info?.memo === 'string') {
      const m = ix.parsed.info.memo.trim();
      if (m) memos.push(m);
    }
  }
  return memos;
}

function parseBigIntSafe(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === 'string') {
    const clean = value.trim();
    if (/^\d+$/.test(clean)) return BigInt(clean);
  }
  return 0n;
}

/**
 * Evaluates a Solana JSON-RPC `getTransaction` (`jsonParsed`) result against expected
 * signer, authorized recipient(s), currency/mint, minimum base-unit amount, and optional orderId memo.
 */
export function evaluateSolanaPaymentRpcResult(
  input: VerifySolanaPaymentRpcInput,
): VerifySolanaPaymentRpcOutcome {
  const txSignature = normalizeSolanaAddress(input.txSignature);
  if (!isValidSolanaTxSignature(txSignature)) {
    return {
      ok: false,
      code: 'invalid_signature',
      error: 'Invalid Solana transaction signature format.',
    };
  }

  const buyerWallet = normalizeSolanaAddress(input.buyerWallet);
  if (!isValidSolanaAddress(buyerWallet)) {
    return {
      ok: false,
      code: 'invalid_buyer_wallet',
      error: 'Invalid buyer Solana wallet address.',
    };
  }

  const txResult = input.txResult;
  if (!txResult || !txResult.transaction || !txResult.meta) {
    return {
      ok: false,
      code: 'tx_not_found',
      error: 'Transaction was not found or is not yet confirmed on Solana.',
    };
  }

  // 1. Transaction must have succeeded with zero execution error
  if (txResult.meta.err !== null && txResult.meta.err !== undefined) {
    return {
      ok: false,
      code: 'tx_failed',
      error: 'On-chain Solana transaction failed during execution.',
    };
  }

  // 2. Verify buyerWallet is a transaction signer (strictly case-sensitive Base58)
  const accountKeys = getAccountKeysList(txResult);
  const buyerIsSigner = accountKeys.some(
    (k) => k.signer && sameSolanaAddress(k.pubkey, buyerWallet),
  );
  if (!buyerIsSigner) {
    return {
      ok: false,
      code: 'signer_mismatch',
      error: 'Transaction signer does not match the authenticated buyer wallet.',
    };
  }

  // 3. Verify optional orderId memo anti-replay binding
  const memos = extractSolanaTxMemos(txResult);
  const combinedMemo = memos.length > 0 ? memos.join(' | ') : undefined;
  if (input.expectedOrderId && input.expectedOrderId.trim().length > 0) {
    const targetOrder = input.expectedOrderId.trim();
    const memoMatches = memos.some((m) => m.includes(targetOrder));
    if (!memoMatches) {
      return {
        ok: false,
        code: 'memo_mismatch',
        error: 'Transaction memo does not match the expected order reference.',
      };
    }
  }

  const authorizedSet = new Set(
    input.authorizedRecipients
      .map((addr) => normalizeSolanaAddress(addr))
      .filter((addr) => isValidSolanaAddress(addr)),
  );
  if (authorizedSet.size === 0) {
    return {
      ok: false,
      code: 'unauthorized_recipient',
      error: 'No authorized Cerria treasury recipient configured.',
    };
  }

  const allInstructions = collectAllInstructions(txResult);
  const cluster = input.cluster ?? SOLANA_CONFIG.cluster;

  // 4A. Native SOL transfer verification
  if (input.expectedCurrency === 'SOL') {
    let sawAnySolTransfer = false;
    let matchedRecipient: string | null = null;
    let instructionLamports = 0n;

    for (const ix of allInstructions) {
      const isSystem = ix.program === 'system' || ix.programId === SYSTEM_PROGRAM_ID;
      if (!isSystem || !ix.parsed || typeof ix.parsed !== 'object') continue;
      if (ix.parsed.type !== 'transfer') continue;

      const info = ix.parsed.info ?? {};
      const dest = normalizeSolanaAddress(typeof info.destination === 'string' ? info.destination : '');
      const lamports = parseBigIntSafe(info.lamports);
      if (!dest || lamports <= 0n) continue;

      sawAnySolTransfer = true;
      if (authorizedSet.has(dest)) {
        matchedRecipient = dest;
        instructionLamports += lamports;
      }
    }

    if (!sawAnySolTransfer) {
      return {
        ok: false,
        code: 'missing_transfer',
        error: 'Transaction does not contain a native SOL transfer instruction.',
      };
    }

    if (!matchedRecipient) {
      return {
        ok: false,
        code: 'unauthorized_recipient',
        error: 'SOL payment recipient is not an authorized Cerria treasury wallet.',
      };
    }

    // Cross-check recipient balance delta when preBalances/postBalances are present
    let verifiedLamports = instructionLamports;
    const recipientIdx = accountKeys.findIndex((k) => sameSolanaAddress(k.pubkey, matchedRecipient));
    const preBalances = txResult.meta.preBalances;
    const postBalances = txResult.meta.postBalances;
    if (
      recipientIdx >= 0 &&
      Array.isArray(preBalances) &&
      Array.isArray(postBalances) &&
      preBalances[recipientIdx] !== undefined &&
      postBalances[recipientIdx] !== undefined
    ) {
      const delta = BigInt(postBalances[recipientIdx]) - BigInt(preBalances[recipientIdx]);
      if (delta < verifiedLamports) {
        verifiedLamports = delta > 0n ? delta : 0n;
      }
    }

    if (verifiedLamports < input.requiredBaseUnits) {
      return {
        ok: false,
        code: 'underpaid',
        error: `Verified SOL amount (${Number(verifiedLamports) / LAMPORTS_PER_SOL} SOL) is below required minimum.`,
      };
    }

    return {
      ok: true,
      txSignature,
      currency: 'SOL',
      signer: buyerWallet,
      recipient: matchedRecipient,
      paidBaseUnits: verifiedLamports.toString(),
      paidUiAmount: Number(verifiedLamports) / LAMPORTS_PER_SOL,
      memo: combinedMemo,
      explorerUrl: getSolscanTxUrl(txSignature, cluster),
    };
  }

  // 4B. USDC / SPL token transfer verification (supports transfer & transferChecked + Jupiter inner ixs)
  const expectedMint = normalizeSolanaAddress(
    input.expectedMint || (input.expectedCurrency === 'USDC' ? SOLANA_CONFIG.usdcMint : ''),
  );
  if (!isValidSolanaAddress(expectedMint)) {
    return {
      ok: false,
      code: 'mint_mismatch',
      error: 'Expected SPL token mint is missing or invalid.',
    };
  }

  const preTokens = txResult.meta.preTokenBalances ?? [];
  const postTokens = txResult.meta.postTokenBalances ?? [];

  // Map token account pubkey -> { owner, mint, decimals } from postTokenBalances / preTokenBalances
  const tokenAccountInfo = new Map<string, { owner: string; mint: string; decimals: number }>();
  for (const tb of [...preTokens, ...postTokens]) {
    const pubkey = accountKeys[tb.accountIndex]?.pubkey;
    if (!pubkey) continue;
    tokenAccountInfo.set(pubkey, {
      owner: normalizeSolanaAddress(tb.owner),
      mint: normalizeSolanaAddress(tb.mint),
      decimals: tb.uiTokenAmount?.decimals ?? (input.decimals ?? USDC_DECIMALS),
    });
  }

  let sawAnyTokenTransfer = false;
  let sawAuthorizedRecipient = false;
  let sawWrongMintForRecipient = false;
  let matchedRecipientOwner: string | null = null;
  let instructionUnits = 0n;
  let resolvedDecimals = input.decimals ?? USDC_DECIMALS;

  for (const ix of allInstructions) {
    const isSpl =
      ix.program === 'spl-token' ||
      ix.program === 'spl-token-2022' ||
      (typeof ix.programId === 'string' && SPL_TOKEN_PROGRAM_IDS.has(ix.programId));
    if (!isSpl || !ix.parsed || typeof ix.parsed !== 'object') continue;

    const ixType = ix.parsed.type;
    if (ixType !== 'transfer' && ixType !== 'transferChecked') continue;

    const info = ix.parsed.info ?? {};
    const destinationAccount = normalizeSolanaAddress(
      typeof info.destination === 'string' ? info.destination : '',
    );
    if (!destinationAccount) continue;

    const tokenMeta = tokenAccountInfo.get(destinationAccount);
    const ixMint = normalizeSolanaAddress(
      (typeof info.mint === 'string' ? info.mint : '') || tokenMeta?.mint || '',
    );
    const destinationOwner = tokenMeta?.owner || (authorizedSet.has(destinationAccount) ? destinationAccount : '');

    let amountRaw = 0n;
    if (ixType === 'transferChecked') {
      const tokenAmount = info.tokenAmount as { amount?: string; decimals?: number } | undefined;
      amountRaw = parseBigIntSafe(tokenAmount?.amount);
      if (typeof tokenAmount?.decimals === 'number') {
        resolvedDecimals = tokenAmount.decimals;
      }
    } else {
      amountRaw = parseBigIntSafe(info.amount);
      if (tokenMeta?.decimals !== undefined) {
        resolvedDecimals = tokenMeta.decimals;
      }
    }

    if (amountRaw <= 0n) continue;
    sawAnyTokenTransfer = true;

    const recipientAuthorized =
      (destinationOwner && authorizedSet.has(destinationOwner)) ||
      authorizedSet.has(destinationAccount);

    if (!recipientAuthorized) continue;
    sawAuthorizedRecipient = true;

    if (!ixMint || !sameSolanaAddress(ixMint, expectedMint)) {
      sawWrongMintForRecipient = true;
      continue;
    }

    matchedRecipientOwner = authorizedSet.has(destinationOwner)
      ? destinationOwner
      : destinationAccount;
    instructionUnits += amountRaw;
  }

  if (!sawAnyTokenTransfer) {
    return {
      ok: false,
      code: 'missing_transfer',
      error: `Transaction does not contain a valid ${input.expectedCurrency} SPL token transfer.`,
    };
  }

  if (!sawAuthorizedRecipient) {
    return {
      ok: false,
      code: 'unauthorized_recipient',
      error: 'SPL token payment destination is not owned by an authorized Cerria treasury wallet.',
    };
  }

  if (!matchedRecipientOwner && sawWrongMintForRecipient) {
    return {
      ok: false,
      code: 'mint_mismatch',
      error: `SPL transfer used an unexpected token mint instead of ${input.expectedCurrency}.`,
    };
  }

  // Cross-check net token balance delta for (matchedRecipientOwner, expectedMint)
  let verifiedUnits = instructionUnits;
  if (postTokens.length > 0 && matchedRecipientOwner) {
    let preSum = 0n;
    let postSum = 0n;
    for (const tb of preTokens) {
      if (
        sameSolanaAddress(tb.owner, matchedRecipientOwner) &&
        sameSolanaAddress(tb.mint, expectedMint)
      ) {
        preSum += parseBigIntSafe(tb.uiTokenAmount?.amount);
      }
    }
    for (const tb of postTokens) {
      if (
        sameSolanaAddress(tb.owner, matchedRecipientOwner) &&
        sameSolanaAddress(tb.mint, expectedMint)
      ) {
        postSum += parseBigIntSafe(tb.uiTokenAmount?.amount);
        if (typeof tb.uiTokenAmount?.decimals === 'number') {
          resolvedDecimals = tb.uiTokenAmount.decimals;
        }
      }
    }
    const delta = postSum - preSum;
    if (delta < verifiedUnits) {
      verifiedUnits = delta > 0n ? delta : 0n;
    }
  }

  if (verifiedUnits < input.requiredBaseUnits) {
    return {
      ok: false,
      code: 'underpaid',
      error: `Verified ${input.expectedCurrency} amount is below the required minimum.`,
    };
  }

  const paidUiAmount = Number(verifiedUnits) / 10 ** resolvedDecimals;
  return {
    ok: true,
    txSignature,
    currency: input.expectedCurrency,
    signer: buyerWallet,
    recipient: matchedRecipientOwner!,
    mint: expectedMint,
    paidBaseUnits: verifiedUnits.toString(),
    paidUiAmount,
    memo: combinedMemo,
    explorerUrl: getSolscanTxUrl(txSignature, cluster),
  };
}

export type SolanaTxReplayStatus =
  | { status: 'fresh' }
  | { status: 'idempotent_same_order'; existingOrderId: string }
  | { status: 'replay_blocked'; reason: string };

/**
 * Enforces anti-replay protection on Solana transaction signatures.
 * Strictly preserves Base58 character casing when comparing wallet addresses.
 */
export function evaluateSolanaTxReplay(
  existingRows: ReadonlyArray<{
    actor_wallet_address?: string | null;
    wallet_address?: string | null;
    item_id?: string | null;
    order_id?: string | null;
    tx_signature?: string | null;
  }>,
  buyerWallet: string,
  orderOrSkuId: string,
): SolanaTxReplayStatus {
  if (!existingRows || existingRows.length === 0) {
    return { status: 'fresh' };
  }

  const cleanBuyer = normalizeSolanaAddress(buyerWallet);
  const cleanOrder = orderOrSkuId.trim().toLowerCase();

  const matching = existingRows.find((row) => {
    const rowWallet = normalizeSolanaAddress(row.actor_wallet_address ?? row.wallet_address);
    const rowOrder = String(row.order_id ?? row.item_id ?? '').trim().toLowerCase();
    return sameSolanaAddress(rowWallet, cleanBuyer) && rowOrder === cleanOrder;
  });

  if (matching) {
    return {
      status: 'idempotent_same_order',
      existingOrderId: String(matching.order_id ?? matching.item_id ?? orderOrSkuId),
    };
  }

  return {
    status: 'replay_blocked',
    reason: 'This Solana transaction signature has already been redeemed for another order or wallet.',
  };
}
