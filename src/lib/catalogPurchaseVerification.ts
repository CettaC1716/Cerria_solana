/**
 * Server-Side On-Chain Catalog Purchase Verification Rules
 * ========================================================
 * Pure, deterministic verification logic shared by `api/near-relayer.ts`
 * (running on Vercel / Vite server) and unit tests.
 *
 * Defends against all classic Web3 storefront spoofing attacks:
 * 1. Fake / unconfirmed txHash (verified directly against NEAR RPC `tx` response)
 * 2. Signer spoofing (tx.signer_id must strictly match buyerAccountId)
 * 3. Fake FT contract spoofing (tx.receiver_id must strictly match official RESPITE contract)
 * 4. Alt-wallet diversion (ft_transfer / ft_transfer_call args.receiver_id must be official Treasury or Assets contract)
 * 5. Underpayment / price tampering (paid amount >= canonical server-side minimum * qty)
 * 6. NEP-141 `ft_transfer_call` silent refund exploit (checks `ft_resolve_transfer` SuccessValue >= required amount!)
 * 7. Receipt failure & Replay attacks (txHash cannot be reused across accounts or different orders)
 */

export const RESPITE_DECIMALS = 8n;
export const RESPITE_UNITS_PER_WHOLE = 10n ** RESPITE_DECIMALS; // 100_000_000n

/**
 * Authoritative server-side minimum RESPITE unit prices for high-value catalog SKUs.
 * Prevents a tampered client from claiming a 100 RESPITE villa or 85 RESPITE scooter
 * by sending a 1 RESPITE transaction.
 */
export const CANONICAL_MIN_RESPITE_PRICE_BY_SKU: Readonly<Record<string, number>> = {
  // Houses & Deeds
  private_house_deed: 100,
  spring_courtyard_villa_deed: 180,
  spring_courtyard_villa: 180,
  // Mobility
  electric_scooter_bike: 85,
  // Shop Buildings
  shop_glass_corner_3story: 250,
  shop_brick_rooftop_deck: 200,
  shop_canopy_storefront_2story: 160,
  // Kai's Collector Fishing Gear
  nft_golden_poseidon_rod: 15,
  nft_sonar_fishfinder_pro: 12,
  // Atelier Genesis Drops
  atelier_noir_set: 65,
  atelier_solaris_set: 70,
};

export interface NearRpcTxAction {
  FunctionCall?: {
    method_name?: string;
    args?: string;
    gas?: number;
    deposit?: string;
  };
}

export interface NearRpcExecutionStatus {
  SuccessValue?: string;
  SuccessReceiptId?: string;
  Failure?: unknown;
}

export interface NearRpcReceiptOutcome {
  id?: string;
  outcome?: {
    executor_id?: string;
    status?: NearRpcExecutionStatus;
  };
}

export interface NearRpcTxResult {
  status?: NearRpcExecutionStatus;
  transaction?: {
    hash?: string;
    signer_id?: string;
    receiver_id?: string;
    actions?: NearRpcTxAction[];
  };
  receipts_outcome?: NearRpcReceiptOutcome[];
}

export interface VerifyCatalogPurchaseRpcInput {
  txResult: NearRpcTxResult | null | undefined;
  buyerAccountId: string;
  skuId: string;
  quantity: number;
  expectedRespite: number;
  respiteContractId: string;
  treasuryAccountId: string;
  assetsContractId: string;
}

export type VerifyCatalogPurchaseRpcOutcome =
  | {
      ok: true;
      methodName: 'ft_transfer' | 'ft_transfer_call';
      receiverId: string;
      paidBaseUnits: string;
      paidWholeRespite: number;
    }
  | {
      ok: false;
      code:
        | 'tx_not_found'
        | 'tx_failed'
        | 'receipt_failed'
        | 'signer_mismatch'
        | 'invalid_token_contract'
        | 'missing_transfer_action'
        | 'invalid_transfer_args'
        | 'unauthorized_receiver'
        | 'underpaid_or_refunded';
      error: string;
    };

export function isValidNearTxHashFormat(txHash: string): boolean {
  const clean = txHash.trim();
  return clean.length >= 32 && clean.length <= 64 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(clean);
}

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

function decodeBase64Utf8(b64: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  return atob(b64);
}

export function evaluateNearCatalogPurchaseRpcResult(
  input: VerifyCatalogPurchaseRpcInput,
): VerifyCatalogPurchaseRpcOutcome {
  const {
    txResult,
    buyerAccountId,
    skuId,
    quantity,
    expectedRespite,
    respiteContractId,
    treasuryAccountId,
    assetsContractId,
  } = input;

  if (!txResult || !txResult.transaction) {
    return {
      ok: false,
      code: 'tx_not_found',
      error: 'Transaction was not found on the NEAR network yet.',
    };
  }

  // 1. Verify top-level transaction succeeded
  if (
    !txResult.status ||
    'Failure' in txResult.status ||
    typeof txResult.status.SuccessValue !== 'string'
  ) {
    return {
      ok: false,
      code: 'tx_failed',
      error: 'On-chain payment transaction did not succeed.',
    };
  }

  // 2. Verify every receipt succeeded (no silent inner panic)
  const receipts = Array.isArray(txResult.receipts_outcome) ? txResult.receipts_outcome : [];
  for (const r of receipts) {
    if (r?.outcome?.status && 'Failure' in r.outcome.status && r.outcome.status.Failure != null) {
      return {
        ok: false,
        code: 'receipt_failed',
        error: 'An on-chain receipt failed during settlement. Your balance was not charged.',
      };
    }
  }

  // 3. Verify signer matches claiming buyer
  const actualSigner = String(txResult.transaction.signer_id || '')
    .trim()
    .toLowerCase();
  const expectedBuyer = buyerAccountId.trim().toLowerCase();
  if (!actualSigner || actualSigner !== expectedBuyer) {
    return {
      ok: false,
      code: 'signer_mismatch',
      error: 'Transaction signer does not match the logged-in buyer account.',
    };
  }

  // 4. Verify contract called is strictly the official RESPITE token contract
  const actualContract = String(txResult.transaction.receiver_id || '')
    .trim()
    .toLowerCase();
  const officialRespiteContract = respiteContractId.trim().toLowerCase();
  if (!actualContract || actualContract !== officialRespiteContract) {
    return {
      ok: false,
      code: 'invalid_token_contract',
      error: 'Transaction did not call the official RESPITE token contract.',
    };
  }

  // 5. Locate ft_transfer or ft_transfer_call action
  const actions = Array.isArray(txResult.transaction.actions) ? txResult.transaction.actions : [];
  const fnCall = actions.find(
    (a) =>
      a?.FunctionCall?.method_name === 'ft_transfer' ||
      a?.FunctionCall?.method_name === 'ft_transfer_call',
  )?.FunctionCall;

  if (!fnCall || !fnCall.method_name || typeof fnCall.args !== 'string') {
    return {
      ok: false,
      code: 'missing_transfer_action',
      error: 'Transaction does not contain a valid RESPITE transfer action.',
    };
  }

  const methodName = fnCall.method_name as 'ft_transfer' | 'ft_transfer_call';
  let parsedArgs: { receiver_id?: string; amount?: string; msg?: string; memo?: string } = {};
  try {
    parsedArgs = JSON.parse(decodeBase64Utf8(fnCall.args));
  } catch {
    return {
      ok: false,
      code: 'invalid_transfer_args',
      error: 'Could not decode on-chain transfer arguments.',
    };
  }

  // 6. Verify receiver_id is strictly official Treasury Vault or Assets Contract
  const transferReceiver = String(parsedArgs.receiver_id || '')
    .trim()
    .toLowerCase();
  const allowedReceivers = new Set<string>([
    treasuryAccountId.trim().toLowerCase(),
    assetsContractId.trim().toLowerCase(),
  ]);
  if (!transferReceiver || !allowedReceivers.has(transferReceiver)) {
    return {
      ok: false,
      code: 'unauthorized_receiver',
      error: 'Payment receiver is not an authorized Cerria City Treasury account.',
    };
  }

  // 7. Parse transferred base units and enforce canonical minimum price
  let transferredBaseUnits: bigint;
  try {
    transferredBaseUnits = BigInt(String(parsedArgs.amount || '0').trim());
  } catch {
    return {
      ok: false,
      code: 'invalid_transfer_args',
      error: 'Invalid transfer amount in transaction.',
    };
  }

  const requiredWholeRespite = resolveRequiredRespiteAmount({
    skuId,
    quantity,
    claimedRespite: expectedRespite,
  });
  const requiredBaseUnits = BigInt(requiredWholeRespite) * RESPITE_UNITS_PER_WHOLE;

  // 8. For ft_transfer_call (NEP-141), inspect ft_resolve_transfer return value to catch silent refunds!
  let effectivePaidBaseUnits = transferredBaseUnits;
  if (methodName === 'ft_transfer_call') {
    try {
      const decodedSuccess = decodeBase64Utf8(txResult.status.SuccessValue).trim();
      const keptStr = JSON.parse(decodedSuccess);
      const keptUnits = BigInt(String(keptStr || '0').trim());
      if (keptUnits < effectivePaidBaseUnits) {
        effectivePaidBaseUnits = keptUnits;
      }
    } catch {
      return {
        ok: false,
        code: 'underpaid_or_refunded',
        error: 'Could not verify final settled amount from ft_transfer_call.',
      };
    }
  }

  if (effectivePaidBaseUnits < requiredBaseUnits) {
    return {
      ok: false,
      code: 'underpaid_or_refunded',
      error: `Verified payment amount is below the required ${requiredWholeRespite} RESPITE.`,
    };
  }

  const paidWholeRespite = Number(effectivePaidBaseUnits / RESPITE_UNITS_PER_WHOLE);
  return {
    ok: true,
    methodName,
    receiverId: transferReceiver,
    paidBaseUnits: effectivePaidBaseUnits.toString(),
    paidWholeRespite,
  };
}

export type PurchaseTxReplayStatus =
  | { status: 'fresh' }
  | { status: 'idempotent_same_order'; existingItemId: string }
  | { status: 'replay_blocked'; reason: string };

export function evaluatePurchaseTxReplay(
  existingRows: ReadonlyArray<{
    actor_near_account?: string | null;
    item_id?: string | null;
    near_tx_hash?: string | null;
  }>,
  buyerAccountId: string,
  skuId: string,
): PurchaseTxReplayStatus {
  if (!existingRows || existingRows.length === 0) {
    return { status: 'fresh' };
  }
  const cleanBuyer = buyerAccountId.trim().toLowerCase();
  const cleanSku = skuId.trim().toLowerCase();
  const matching = existingRows.find(
    (r) =>
      String(r.actor_near_account || '').trim().toLowerCase() === cleanBuyer &&
      String(r.item_id || '').trim().toLowerCase() === cleanSku,
  );
  if (matching) {
    return {
      status: 'idempotent_same_order',
      existingItemId: String(matching.item_id || skuId),
    };
  }
  return {
    status: 'replay_blocked',
    reason: 'This transaction receipt has already been redeemed for another purchase.',
  };
}
