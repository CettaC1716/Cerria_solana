import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Instruction,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';
import { resolveApiUrl } from './apiUrl';
import {
  SOLANA_CONFIG,
  isValidSolanaAddress,
  normalizeSolanaAddress,
  resolveSolanaRpcUrl,
} from './solanaConfig';
import type { SolanaCluster } from './solanaTypes';

export const CERRIA_MEMO_PREFIX = 'cerria:v1';
export const MAX_CERRIA_MEMO_BYTES = 128;

export interface CerriaMemoParts {
  action: string;
  itemId?: string | null;
  amount?: string | number | bigint | null;
  extra?: string | null;
}

export interface LatestBlockhashInfo {
  blockhash: string;
  lastValidBlockHeight: bigint;
}

export interface CompileSolanaTransferAndMemoParams {
  payerAddress: string;
  /** Required when `lamports > 0n`. Self-transfer (`payerAddress === recipientAddress`) is supported. */
  recipientAddress?: string | null;
  /** Lamports to transfer via SystemProgram. Set `0n` (or omit) for memo-only on-chain receipts. */
  lamports?: bigint | number;
  /** Explicit memo string, or auto-generated from `action`/`itemId`/`amount`. */
  memo?: string | null;
  action?: string;
  itemId?: string | null;
  amount?: string | number | bigint | null;
  recentBlockhash: string;
  lastValidBlockHeight?: bigint | number;
  cluster?: SolanaCluster;
  /** Defaults to `'legacy'` for universal compatibility with Phantom, Solflare, Backpack, Privy, and Wallet Standard. */
  version?: 'legacy' | 0;
}

export interface BuildSolanaTransferAndMemoTxParams
  extends Omit<CompileSolanaTransferAndMemoParams, 'recentBlockhash'> {
  rpcUrl?: string;
  recentBlockhash?: string;
  commitment?: 'processed' | 'confirmed' | 'finalized';
  bypassCache?: boolean;
  signal?: AbortSignal;
}

export interface BuiltSolanaTransaction {
  /** Serialized wire transaction bytes ready for Privy or external Solana wallet signing. */
  transactionBytes: Uint8Array;
  /** Serialized compiled transaction message bytes (used by Phantom `request` RPC). */
  messageBytes: Uint8Array;
  /** Base64-encoded wire transaction string. */
  transactionBase64: string;
  blockhash: string;
  lastValidBlockHeight: bigint;
  payerAddress: string;
  recipientAddress: string;
  lamports: bigint;
  memo: string;
  instructionCount: number;
  cluster: SolanaCluster;
}

function sanitizeMemoSegment(value: string | number | bigint | null | undefined, fallback: string): string {
  if (value === null || value === undefined) return fallback;
  const cleaned = String(value)
    .replace(/[\r\n\t|]+/g, '_')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  return cleaned || fallback;
}

function truncateUtf8(text: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(text).length <= maxBytes) return text;
  let out = '';
  for (const ch of text) {
    if (encoder.encode(out + ch).length > maxBytes) break;
    out += ch;
  }
  return out;
}

/**
 * Formats a canonical, human-readable Cerria on-chain SPL Memo receipt:
 * `cerria:v1|<action>|<itemId>|<amount>` (optionally `|<extra>`).
 */
export function buildCerriaOnChainMemo(parts: CerriaMemoParts): string {
  const action = sanitizeMemoSegment(parts.action, 'tx');
  const itemId = sanitizeMemoSegment(parts.itemId, 'cerria');
  const amount = sanitizeMemoSegment(parts.amount, '0');
  const segments = [CERRIA_MEMO_PREFIX, action, itemId, amount];
  if (parts.extra !== undefined && parts.extra !== null && String(parts.extra).trim()) {
    segments.push(sanitizeMemoSegment(parts.extra, ''));
  }
  return truncateUtf8(segments.join('|'), MAX_CERRIA_MEMO_BYTES);
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function normalizeLamports(raw: bigint | number | undefined): bigint {
  if (typeof raw === 'bigint') {
    if (raw < 0n) throw new Error('SOL transfer lamports cannot be negative.');
    return raw;
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) {
      throw new Error('SOL transfer lamports must be a non-negative finite number.');
    }
    return BigInt(Math.round(raw));
  }
  return 0n;
}

const DEVNET_FALLBACK_RPC_URL = 'https://solana-devnet.api.onfinality.io/public';

class SolanaRpcProxyAppError extends Error {}

/**
 * Sends a Solana JSON-RPC request via the server-side `/api/solana` `rpc_proxy`
 * action first in browser sessions (using the configured dedicated ZAN RPC),
 * falling back to direct RPC only if `/api/solana` is unreachable (e.g. offline
 * static build or local non-API test environment).
 */
export async function callSolanaRpcProxyFirst<T>(
  method: string,
  params: unknown[],
  options?: {
    cluster?: SolanaCluster;
    rpcUrl?: string;
    signal?: AbortSignal;
  },
): Promise<T> {
  const cluster = options?.cluster ?? SOLANA_CONFIG.cluster;
  const rpcUrl = options?.rpcUrl || resolveSolanaRpcUrl(cluster);

  // 1. Browser sessions without an explicit custom rpcUrl override: prefer `/api/solana` rpc_proxy
  if (typeof window !== 'undefined' && !options?.rpcUrl) {
    try {
      const proxyRes = await fetch(resolveApiUrl('/api/solana'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'rpc_proxy',
          method,
          params,
          cluster,
        }),
        signal: options?.signal,
      });

      const proxyJson = (await proxyRes.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        result?: T;
        error?: { code?: number; message?: string } | string;
        rpcError?: { code?: number; message?: string } | string;
      } | null;

      if (
        proxyRes.ok &&
        proxyJson &&
        !proxyJson.error &&
        !proxyJson.rpcError &&
        proxyJson.ok !== false &&
        'result' in proxyJson
      ) {
        return proxyJson.result as T;
      }

      // Always propagate real JSON-RPC application errors (e.g. simulation failed, signature verification
      // failure, invalid params) immediately instead of silently falling back to rate-limited public RPC.
      const rpcErrObj =
        proxyJson?.rpcError && typeof proxyJson.rpcError === 'object' ? proxyJson.rpcError : null;
      const rpcErrCode = rpcErrObj?.code;
      const rpcErrMsg =
        rpcErrObj?.message ||
        (typeof proxyJson?.rpcError === 'string' ? proxyJson.rpcError : undefined);
      const topErrMsg =
        typeof proxyJson?.error === 'string'
          ? proxyJson.error
          : proxyJson?.error && typeof proxyJson.error === 'object'
            ? proxyJson.error.message
            : undefined;
      const topErrCode =
        proxyJson?.error && typeof proxyJson.error === 'object' ? proxyJson.error.code : undefined;

      if (
        (proxyJson?.rpcError && rpcErrCode !== 429) ||
        (proxyRes.status === 400 && proxyJson?.code !== 'RPC_METHOD_NOT_ALLOWED') ||
        (proxyJson?.error && typeof proxyJson.error === 'object' && topErrCode !== 429)
      ) {
        throw new SolanaRpcProxyAppError(
          topErrMsg || rpcErrMsg || `Solana RPC ${method} failed (${proxyRes.status}).`,
        );
      }
    } catch (err) {
      if (options?.signal?.aborted || err instanceof SolanaRpcProxyAppError) {
        throw err;
      }
      // Network/transport failure reaching `/api/solana` -> fall through to direct RPC below
    }
  }

  // 2. Direct JSON-RPC fallback (Node/test environments, explicit custom rpcUrl, or offline static builds)
  const candidates =
    cluster === 'devnet' && rpcUrl === 'https://api.devnet.solana.com' && !options?.rpcUrl
      ? [rpcUrl, DEVNET_FALLBACK_RPC_URL]
      : [rpcUrl];

  let lastError: Error | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const targetUrl = candidates[i];
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method,
          params,
        }),
        signal: options?.signal,
      });

      if (!res.ok) {
        lastError = new Error(`Solana RPC ${method} HTTP error (${res.status}).`);
        if ((res.status === 429 || res.status >= 500) && i + 1 < candidates.length) {
          continue;
        }
        throw lastError;
      }

      const json = (await res.json()) as {
        result?: T;
        error?: { code?: number; message?: string };
      };

      if (json.error) {
        lastError = new Error(json.error.message || `Solana RPC ${method} failed.`);
        if (json.error.code === 429 && i + 1 < candidates.length) {
          continue;
        }
        throw lastError;
      }

      return json.result as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(`Solana RPC ${method} failed.`);
      if (i + 1 < candidates.length && !options?.signal?.aborted) {
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error(`Solana RPC ${method} failed.`);
}

const BLOCKHASH_CACHE_TTL_MS = 15_000;
const latestBlockhashCache = new Map<
  string,
  { info: LatestBlockhashInfo; fetchedAtMs: number }
>();

/**
 * Clears the in-memory recent blockhash cache (useful for tests or forced refresh).
 */
export function clearSolanaBlockhashCache(): void {
  latestBlockhashCache.clear();
}

/**
 * Fire-and-forget warm-up of the recent blockhash cache so Phantom / wallet
 * signing popups open instantaneously when the user clicks Confirm.
 */
export function prewarmSolanaBlockhash(cluster?: SolanaCluster): void {
  void fetchSolanaLatestBlockhash({ cluster }).catch(() => {
    // Non-blocking warm-up; ignore transient errors
  });
}

/**
 * Fetches a fresh recent blockhash and lastValidBlockHeight from Solana JSON-RPC
 * (routing through `/api/solana` `rpc_proxy` first in browser sessions, with a
 * 15-second per-(cluster, commitment) in-memory cache unless `rpcUrl` or `bypassCache` is set).
 */
export async function fetchSolanaLatestBlockhash(options?: {
  cluster?: SolanaCluster;
  rpcUrl?: string;
  commitment?: 'processed' | 'confirmed' | 'finalized';
  bypassCache?: boolean;
  signal?: AbortSignal;
}): Promise<LatestBlockhashInfo> {
  const cluster = options?.cluster ?? SOLANA_CONFIG.cluster;
  const commitment = options?.commitment ?? 'confirmed';
  const cacheKey = `${cluster}:${commitment}`;
  const canUseCache = !options?.rpcUrl && !options?.bypassCache;

  if (canUseCache) {
    const cached = latestBlockhashCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAtMs < BLOCKHASH_CACHE_TTL_MS) {
      return cached.info;
    }
  }

  const result = await callSolanaRpcProxyFirst<{
    value?: { blockhash?: string; lastValidBlockHeight?: number | string };
  }>('getLatestBlockhash', [{ commitment }], {
    cluster,
    rpcUrl: options?.rpcUrl,
    signal: options?.signal,
  });

  const bh = result?.value?.blockhash?.trim();
  if (!bh) {
    throw new Error('Solana RPC returned an empty blockhash.');
  }

  const rawHeight = result?.value?.lastValidBlockHeight ?? 0;
  const lastValidBlockHeight =
    typeof rawHeight === 'bigint' ? rawHeight : BigInt(Math.max(0, Number(rawHeight) || 0));

  const info: LatestBlockhashInfo = {
    blockhash: bh,
    lastValidBlockHeight,
  };

  if (!options?.rpcUrl) {
    latestBlockhashCache.set(cacheKey, { info, fetchedAtMs: Date.now() });
  }

  return info;
}

/**
 * Pure, synchronous compiler that builds and serializes an unsigned Solana
 * transaction (`Uint8Array`) containing:
 * - `SystemProgram.transfer` (`getTransferSolInstruction`) when `lamports > 0n`
 *   (explicitly allowing self-transfer `payer === recipient` for Devnet testing), AND
 * - `SPL Memo` (`getAddMemoInstruction`) recording `cerria:v1|<action>|<itemId>|<amount>`.
 */
export function compileSolanaTransferAndMemoTx(
  params: CompileSolanaTransferAndMemoParams,
): BuiltSolanaTransaction {
  const payerAddress = normalizeSolanaAddress(params.payerAddress);
  if (!isValidSolanaAddress(payerAddress)) {
    throw new Error('Invalid Solana payer wallet address.');
  }

  const lamports = normalizeLamports(params.lamports);
  const rawRecipient = normalizeSolanaAddress(params.recipientAddress);
  const recipientAddress = rawRecipient || payerAddress;

  if (lamports > 0n && !isValidSolanaAddress(recipientAddress)) {
    throw new Error('Invalid Solana recipient wallet address.');
  }

  const recentBlockhash = (params.recentBlockhash || '').trim();
  if (!recentBlockhash) {
    throw new Error('A valid Solana recentBlockhash is required to compile a transaction.');
  }

  const lastValidBlockHeight =
    typeof params.lastValidBlockHeight === 'bigint'
      ? params.lastValidBlockHeight
      : BigInt(Math.max(0, Math.trunc(Number(params.lastValidBlockHeight ?? 0) || 0)));

  const resolvedMemo =
    params.memo !== undefined && params.memo !== null
      ? truncateUtf8(String(params.memo).replace(/[\r\n]+/g, ' ').trim(), MAX_CERRIA_MEMO_BYTES)
      : buildCerriaOnChainMemo({
          action: params.action || (lamports > 0n ? 'transfer' : 'receipt'),
          itemId: params.itemId ?? 'cerria',
          amount: params.amount ?? lamports.toString(),
        });

  const payerSigner = createNoopSigner(address(payerAddress));
  const instructions: Instruction[] = [];

  if (lamports > 0n) {
    instructions.push(
      getTransferSolInstruction({
        source: payerSigner,
        destination: address(recipientAddress),
        amount: lamports,
      }),
    );
  }

  if (resolvedMemo) {
    instructions.push(
      getAddMemoInstruction({
        memo: resolvedMemo,
        signers: [payerSigner],
      }),
    );
  }

  if (instructions.length === 0) {
    throw new Error('Solana transaction must include a SOL transfer or an on-chain memo.');
  }

  const txVersion = params.version ?? 'legacy';
  const txMessage = pipe(
    createTransactionMessage({ version: txVersion }),
    (m) => setTransactionMessageFeePayerSigner(payerSigner, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: blockhash(recentBlockhash),
          lastValidBlockHeight,
        },
        m,
      ),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );

  const compiled = compileTransaction(txMessage);
  const encodedWire = getTransactionEncoder().encode(compiled);
  const transactionBytes = new Uint8Array(encodedWire);
  const messageBytes = new Uint8Array(compiled.messageBytes);
  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;

  return {
    transactionBytes,
    messageBytes,
    transactionBase64: bytesToBase64(transactionBytes),
    blockhash: recentBlockhash,
    lastValidBlockHeight,
    payerAddress,
    recipientAddress,
    lamports,
    memo: resolvedMemo,
    instructionCount: instructions.length,
    cluster,
  };
}

/**
 * Fetches a fresh Solana blockhash (unless provided) and builds a real, valid,
 * wire-serialized Solana transaction (`Uint8Array`) ready for Privy embedded
 * wallets or external browser wallets (Phantom / Solflare / Wallet Standard).
 */
export async function buildSolanaTransferAndMemoTx(
  params: BuildSolanaTransferAndMemoTxParams,
): Promise<BuiltSolanaTransaction> {
  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;
  let recentBlockhash = (params.recentBlockhash || '').trim();
  let lastValidBlockHeight =
    params.lastValidBlockHeight !== undefined
      ? typeof params.lastValidBlockHeight === 'bigint'
        ? params.lastValidBlockHeight
        : BigInt(Math.max(0, Math.trunc(Number(params.lastValidBlockHeight) || 0)))
      : 0n;

  if (!recentBlockhash) {
    const latest = await fetchSolanaLatestBlockhash({
      cluster,
      rpcUrl: params.rpcUrl,
      commitment: params.commitment ?? 'confirmed',
      bypassCache: params.bypassCache,
      signal: params.signal,
    });
    recentBlockhash = latest.blockhash;
    lastValidBlockHeight = latest.lastValidBlockHeight;
  }

  return compileSolanaTransferAndMemoTx({
    ...params,
    cluster,
    recentBlockhash,
    lastValidBlockHeight,
  });
}
