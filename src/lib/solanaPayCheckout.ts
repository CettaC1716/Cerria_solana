import bs58 from 'bs58';
import {
  DEFAULT_FALLBACK_SOL_USD,
  SOLANA_CONFIG,
  USDC_DECIMALS,
  getSolscanTxUrl,
  getUsdcMintForCluster,
  isValidSolanaAddress,
  respiteToLamports,
  respiteToSol,
  respiteToUsd,
  solToLamports,
} from './solanaConfig';
import {
  buildSolanaPaySolUrl,
  buildSolanaPayTransactionRequestUrl,
  buildSolanaPayUsdcUrl,
} from './solanaPay';
import {
  evaluateSolanaPaymentRpcResult,
  type SolanaRpcTransactionResult,
} from './solanaTxVerification';
import type { SolanaCluster } from './solanaTypes';

export type CheckoutCurrency = 'RESPITE' | 'SOL' | 'USDC';
export type CheckoutPaymentMode = 'direct' | 'qr';

export interface CheckoutAmountQuote {
  respite: number;
  usd: number;
  sol: number;
  usdc: number;
  lamports: bigint;
  usdcMicro: bigint;
}

/**
 * Generates a cryptographically random 32-byte Base58 Solana Pay reference key
 * so cross-wallet QR payments can be tracked uniquely on-chain without replay.
 */
export function generateSolanaPayReferenceKey(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bs58.encode(bytes);
}

/**
 * Computes consistent RESPITE, USD, SOL, and USDC amounts for checkout using
 * live CoinGecko SOL/USD pricing.
 */
export function computeCheckoutAmounts(params: {
  priceRespite: number;
  solUsdPrice?: number | null;
  usdOverride?: number | null;
}): CheckoutAmountQuote {
  const respite = Math.max(0, Number.isFinite(params.priceRespite) ? params.priceRespite : 0);
  const usd =
    typeof params.usdOverride === 'number' && Number.isFinite(params.usdOverride) && params.usdOverride > 0
      ? Number(params.usdOverride.toFixed(2))
      : Number(respiteToUsd(respite).toFixed(2));
  const effectiveSolUsd =
    typeof params.solUsdPrice === 'number' && Number.isFinite(params.solUsdPrice) && params.solUsdPrice > 0
      ? params.solUsdPrice
      : DEFAULT_FALLBACK_SOL_USD;
  const sol =
    typeof params.usdOverride === 'number' && params.usdOverride > 0
      ? Number((usd / effectiveSolUsd).toFixed(6))
      : Number(respiteToSol(respite, effectiveSolUsd).toFixed(6));
  const lamports =
    typeof params.usdOverride === 'number' && params.usdOverride > 0
      ? solToLamports(sol)
      : respiteToLamports(respite, effectiveSolUsd);
  const usdc = usd;
  const usdcMicro = BigInt(Math.max(1, Math.round(usdc * 10 ** USDC_DECIMALS)));
  return { respite, usd, sol, usdc, lamports, usdcMicro };
}

function isPublicHttpsOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  try {
    const u = new URL(origin);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.local');
  } catch {
    return false;
  }
}

/**
 * Builds a Solana Pay Transaction Request URI (`solana:https%3A%2F%2F...`) pointing to
 * `/api/solana?action=pay_tx_request&...` so Phantom Mobile, Solflare, and Backpack
 * receive a server-built transaction with guaranteed `reference` key + `memo`.
 */
export function buildCheckoutSolanaPayTransactionRequestUri(params: {
  origin: string;
  currency: 'SOL' | 'USDC';
  recipient: string;
  quote: CheckoutAmountQuote;
  reference: string;
  label?: string;
  memo?: string;
  cluster?: SolanaCluster;
}): string {
  const cleanOrigin = params.origin.trim().replace(/\/+$/, '');
  if (!isPublicHttpsOrigin(cleanOrigin)) {
    throw new Error('Solana Pay Transaction Request requires a public https:// origin.');
  }
  const recipient = (params.recipient || SOLANA_CONFIG.treasuryWallet || '').trim();
  if (!isValidSolanaAddress(recipient)) {
    throw new Error('Checkout recipient Solana address is not configured.');
  }
  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;
  const sp = new URLSearchParams();
  sp.set('action', 'pay_tx_request');
  sp.set('recipient', recipient);
  sp.set('amount', params.currency === 'USDC' ? String(params.quote.usdc) : String(params.quote.sol));
  sp.set('reference', params.reference);
  sp.set('cluster', cluster);
  const compactMemo = params.memo ? params.memo.trim().slice(0, 36) : '';
  if (compactMemo) {
    sp.set('memo', compactMemo);
  }
  const compactLabel = (params.label ?? '').trim().slice(0, 20);
  if (compactLabel && compactLabel !== 'Cerria' && compactLabel !== 'Cerria City') {
    sp.set('label', compactLabel);
  }
  return buildSolanaPayTransactionRequestUrl(`${cleanOrigin}/api/solana?${sp.toString()}`);
}

/**
 * Builds a Solana Pay URI for SOL or USDC checkout:
 * - When `preferTransactionRequest` is true on a public `https://` origin for SOL, emits an
 *   official Solana Pay Transaction Request (`solana:https%3A%2F%2F...`) matching `/api/solana?action=pay_tx_request`
 *   so Phantom Mobile preserves `reference` and `memo` reliably.
 * - For USDC or `localhost` dev, emits a compact Transfer Request URI (`spl-token` + `reference`).
 */
export function buildCheckoutSolanaPayUri(params: {
  currency: 'SOL' | 'USDC';
  recipient: string;
  quote: CheckoutAmountQuote;
  reference: string;
  label?: string;
  message?: string;
  memo?: string;
  cluster?: SolanaCluster;
  origin?: string;
  preferTransactionRequest?: boolean;
}): string {
  const recipient = (params.recipient || SOLANA_CONFIG.treasuryWallet || '').trim();
  if (!isValidSolanaAddress(recipient)) {
    throw new Error('Checkout recipient Solana address is not configured.');
  }
  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;

  if (
    params.preferTransactionRequest &&
    params.currency === 'SOL' &&
    isPublicHttpsOrigin(params.origin)
  ) {
    return buildCheckoutSolanaPayTransactionRequestUri({
      origin: params.origin!,
      currency: params.currency,
      recipient,
      quote: params.quote,
      reference: params.reference,
      label: params.label,
      memo: params.memo,
      cluster,
    });
  }

  // Keep label, message & memo concise so the Solana Pay QR URI stays well under the QR cap
  // even when USDC's 44-char `spl-token` and 44-char `reference` are both included.
  const compactLabel = (params.label ?? 'Cerria').trim().slice(0, 20);
  const compactMessage = params.message ? params.message.trim().slice(0, 36) : undefined;
  const compactMemo = params.memo ? params.memo.trim().slice(0, 36) : undefined;
  if (params.currency === 'USDC') {
    return buildSolanaPayUsdcUrl({
      recipient,
      amountUsdc: params.quote.usdc,
      reference: params.reference,
      label: compactLabel,
      message: compactMessage,
      memo: compactMemo,
      cluster,
    });
  }
  return buildSolanaPaySolUrl({
    recipient,
    amountSol: params.quote.sol,
    reference: params.reference,
    label: compactLabel,
    message: compactMessage,
    memo: compactMemo,
  });
}

export interface PollSolanaPayConfirmationResult {
  confirmed: boolean;
  txHash?: string;
  explorerUrl?: string;
  payer?: string;
  error?: string;
}

const CLAIMED_QR_SIGS_KEY = 'cerria_claimed_qr_tx_sigs_v1';

function readClaimedQrSignatures(): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(CLAIMED_QR_SIGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markQrSignatureClaimed(sig: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !sig) return;
    const set = readClaimedQrSignatures();
    set.add(sig);
    // Keep last 200 claimed signatures
    const arr = Array.from(set).slice(-200);
    window.localStorage.setItem(CLAIMED_QR_SIGS_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

async function verifySignatureCandidate(params: {
  signature: string;
  recipient: string;
  currency: 'SOL' | 'USDC';
  quote: CheckoutAmountQuote;
  rpcUrl: string;
  cluster: SolanaCluster;
}): Promise<PollSolanaPayConfirmationResult> {
  const txRes = await fetch(params.rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'getTransaction',
      params: [
        params.signature,
        { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
      ],
    }),
  });
  if (!txRes.ok) {
    return { confirmed: false };
  }
  const txJson = (await txRes.json()) as { result?: SolanaRpcTransactionResult | null };
  if (!txJson?.result) {
    return { confirmed: false };
  }

  // Extract the actual transaction fee-payer / signer so ANY external mobile wallet (Wallet B) can pay
  const accountKeys = txJson.result.transaction?.message?.accountKeys || [];
  const signerEntry = accountKeys.find((k) =>
    typeof k === 'string' ? false : Boolean(k?.signer),
  );
  const firstKey = accountKeys[0];
  const detectedPayer =
    (typeof signerEntry === 'string' ? signerEntry : signerEntry?.pubkey) ||
    (typeof firstKey === 'string' ? firstKey : firstKey?.pubkey) ||
    '';

  // Allow 3% slippage tolerance on live SOL/USD quote (and exact/near-exact on USDC)
  const minLamports = (params.quote.lamports * 97n) / 100n;
  const minUsdcMicro = (params.quote.usdcMicro * 99n) / 100n;

  const evalOutcome = evaluateSolanaPaymentRpcResult({
    txSignature: params.signature,
    txResult: txJson.result,
    buyerWallet: detectedPayer,
    authorizedRecipients: [params.recipient],
    expectedCurrency: params.currency,
    expectedMint: params.currency === 'USDC' ? getUsdcMintForCluster(params.cluster) : undefined,
    requiredBaseUnits: params.currency === 'USDC' ? minUsdcMicro : minLamports,
    cluster: params.cluster,
  });

  if (!evalOutcome.ok) {
    // Allow founder/developer Devnet self-transfer testing when payer === treasury wallet:
    // on a self-transfer, `postBalances - preBalances` is negative (fee only) even though the
    // parsed SystemProgram.transfer instruction explicitly transferred >= minLamports.
    if (
      params.currency === 'SOL' &&
      params.cluster === 'devnet' &&
      detectedPayer &&
      detectedPayer === params.recipient &&
      !txJson.result.meta?.err
    ) {
      const instructions = txJson.result.transaction?.message?.instructions || [];
      let selfTransferLamports = 0n;
      for (const ix of instructions) {
        const parsed = typeof ix?.parsed === 'object' && ix.parsed !== null ? ix.parsed : null;
        if (
          ix?.program === 'system' &&
          parsed?.type === 'transfer' &&
          parsed?.info?.destination === params.recipient
        ) {
          const amt = parsed.info.lamports;
          if (typeof amt === 'number' && Number.isFinite(amt) && amt > 0) {
            selfTransferLamports += BigInt(Math.floor(amt));
          }
        }
      }
      if (selfTransferLamports >= minLamports) {
        markQrSignatureClaimed(params.signature);
        return {
          confirmed: true,
          txHash: params.signature,
          explorerUrl: getSolscanTxUrl(params.signature, params.cluster),
          payer: detectedPayer,
        };
      }
    }

    return {
      confirmed: false,
      error: evalOutcome.error || 'Transaction found but did not match expected payment.',
    };
  }

  markQrSignatureClaimed(params.signature);
  return {
    confirmed: true,
    txHash: params.signature,
    explorerUrl: evalOutcome.explorerUrl || getSolscanTxUrl(params.signature, params.cluster),
    payer: evalOutcome.signer || detectedPayer || undefined,
  };
}

/**
 * Checks Solana RPC for a confirmed payment for this QR checkout session:
 * 1. Primary lookup by unique `reference` public key (Solflare / strict Solana Pay wallets).
 * 2. Fallback lookup on `recipient` recent signatures since `sessionStartedAtSec`
 *    (for Phantom Mobile which strips `reference` on plain Transfer Request URIs).
 */
export async function checkSolanaPayReferenceOnChain(params: {
  reference: string;
  recipient: string;
  currency: 'SOL' | 'USDC';
  quote: CheckoutAmountQuote;
  sessionStartedAtSec?: number;
  rpcUrl?: string;
  cluster?: SolanaCluster;
}): Promise<PollSolanaPayConfirmationResult> {
  const rpcUrl = params.rpcUrl || SOLANA_CONFIG.rpcUrl;
  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;
  const claimed = readClaimedQrSignatures();

  try {
    // 1. Primary: lookup by unique Solana Pay reference key
    const refRes = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignaturesForAddress',
        params: [params.reference, { limit: 5, commitment: 'confirmed' }],
      }),
    });
    if (refRes.ok) {
      const refJson = (await refRes.json()) as {
        result?: Array<{ signature?: string; err?: unknown }>;
      };
      const refEntries = Array.isArray(refJson?.result) ? refJson.result : [];
      const refCandidate = refEntries.find(
        (e) => typeof e.signature === 'string' && !e.err && !claimed.has(e.signature),
      );
      if (refCandidate?.signature) {
        const verified = await verifySignatureCandidate({
          signature: refCandidate.signature,
          recipient: params.recipient,
          currency: params.currency,
          quote: params.quote,
          rpcUrl,
          cluster,
        });
        if (verified.confirmed) return verified;
      }
    }

    // 2. Fallback: lookup recent transfers directly to `recipient` since this QR session opened
    //    (handles Phantom Mobile, which sends SystemProgram/SPL transfer without `reference` key)
    const minBlockTime =
      typeof params.sessionStartedAtSec === 'number' && params.sessionStartedAtSec > 0
        ? params.sessionStartedAtSec - 15
        : Math.floor(Date.now() / 1000) - 300;

    const recRes = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'getSignaturesForAddress',
        params: [params.recipient, { limit: 8, commitment: 'confirmed' }],
      }),
    });
    if (!recRes.ok) {
      return { confirmed: false };
    }
    const recJson = (await recRes.json()) as {
      result?: Array<{ signature?: string; err?: unknown; blockTime?: number | null }>;
    };
    const recEntries = Array.isArray(recJson?.result) ? recJson.result : [];
    for (const entry of recEntries) {
      if (!entry.signature || entry.err || claimed.has(entry.signature)) continue;
      if (typeof entry.blockTime === 'number' && entry.blockTime < minBlockTime) {
        break; // Older than this checkout session
      }
      const verified = await verifySignatureCandidate({
        signature: entry.signature,
        recipient: params.recipient,
        currency: params.currency,
        quote: params.quote,
        rpcUrl,
        cluster,
      });
      if (verified.confirmed) return verified;
    }

    return { confirmed: false };
  } catch {
    return { confirmed: false };
  }
}
