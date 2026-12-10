import bs58 from 'bs58';
import { getTransactionDecoder } from '@solana/kit';
import { resolveApiUrl } from './apiUrl';
import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  SOLANA_CONFIG,
  SOLANA_ECOSYSTEM_TOKENS,
  SOLANA_KNOWN_MINTS,
  USDC_DECIMALS,
  computeRespitePerSol,
  formatShortSolanaAddress,
  getSolanaBlinkDialUrl,
  getSolscanAccountUrl,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  getUsdcMintForCluster,
  isValidSolanaAddress,
  isValidSolanaSignature,
  normalizeSolanaAddress,
  resolveSolanaCluster,
  resolveSolanaRpcUrl,
  resolveSolanaWsUrl,
  respiteToLamports,
  respiteToSol,
  respiteToUsd,
  sameSolanaAddress,
  solToLamports,
} from './solanaConfig';
import {
  CERRIA_MEMO_PREFIX,
  MAX_CERRIA_MEMO_BYTES,
  buildCerriaOnChainMemo,
  buildSolanaTransferAndMemoTx,
  callSolanaRpcProxyFirst,
  clearSolanaBlockhashCache,
  compileSolanaTransferAndMemoTx,
  fetchSolanaLatestBlockhash,
  prewarmSolanaBlockhash,
  type BuildSolanaTransferAndMemoTxParams,
  type BuiltSolanaTransaction,
  type CerriaMemoParts,
  type CompileSolanaTransferAndMemoParams,
} from './solanaTxBuilder';
import type {
  JupiterQuoteSummary,
  SolanaCluster,
  SolanaSessionAuth,
  SolanaTxVerificationResult,
  SolanaWalletAuthMode,
  SolanaWalletBalances,
} from './solanaTypes';

export {
  CERRIA_MEMO_PREFIX,
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  MAX_CERRIA_MEMO_BYTES,
  SOLANA_CONFIG,
  SOLANA_ECOSYSTEM_TOKENS,
  SOLANA_KNOWN_MINTS,
  USDC_DECIMALS,
  buildCerriaOnChainMemo,
  buildSolanaTransferAndMemoTx,
  callSolanaRpcProxyFirst,
  clearSolanaBlockhashCache,
  compileSolanaTransferAndMemoTx,
  computeRespitePerSol,
  fetchSolanaLatestBlockhash,
  prewarmSolanaBlockhash,
  formatShortSolanaAddress,
  getSolanaBlinkDialUrl,
  getSolscanAccountUrl,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  getUsdcMintForCluster,
  isValidSolanaAddress,
  isValidSolanaSignature,
  normalizeSolanaAddress,
  resolveSolanaCluster,
  resolveSolanaRpcUrl,
  resolveSolanaWsUrl,
  respiteToLamports,
  respiteToSol,
  respiteToUsd,
  sameSolanaAddress,
  solToLamports,
  type BuildSolanaTransferAndMemoTxParams,
  type BuiltSolanaTransaction,
  type CerriaMemoParts,
  type CompileSolanaTransferAndMemoParams,
};

const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const SOLANA_SESSION_STORAGE_KEY = 'cerria_solana_session_v1';
const SOLANA_ACTIVE_WALLET_KEY = 'cerria_solana_active_wallet_v1';

// ============================================================================
// 1. Solana JSON-RPC Balance & Token Fetching
// ============================================================================

export interface SolanaTokenAccountRpcEntry {
  pubkey?: string;
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          owner?: string;
          tokenAmount?: {
            amount?: string;
            decimals?: number;
            uiAmount?: number | null;
            uiAmountString?: string;
          };
        };
      };
    };
  };
}

export interface ParsedSolanaTokenBalances {
  usdc: number;
  usdcMicro: bigint;
  splBalances: Record<string, number>;
}

/**
 * Pure parser for Solana `getTokenAccountsByOwner` (`jsonParsed`) RPC responses.
 * Aggregates multiple token accounts of the same mint and extracts USDC micro-units.
 */
export function parseSolanaTokenAccountsResponse(
  accounts: readonly SolanaTokenAccountRpcEntry[] | null | undefined,
  usdcMint: string = SOLANA_CONFIG.usdcMint,
): ParsedSolanaTokenBalances {
  const splBalances: Record<string, number> = {};
  let usdcMicro = 0n;
  const cleanUsdcMint = normalizeSolanaAddress(usdcMint);

  if (!Array.isArray(accounts)) {
    return { usdc: 0, usdcMicro: 0n, splBalances };
  }

  for (const entry of accounts) {
    const info = entry?.account?.data?.parsed?.info;
    const mint = normalizeSolanaAddress(info?.mint);
    const tokenAmount = info?.tokenAmount;
    if (!mint || !tokenAmount) continue;

    const rawAmountStr = typeof tokenAmount.amount === 'string' ? tokenAmount.amount.trim() : '0';
    const decimals =
      typeof tokenAmount.decimals === 'number' && Number.isFinite(tokenAmount.decimals)
        ? tokenAmount.decimals
        : 0;

    let uiAmount = 0;
    if (typeof tokenAmount.uiAmountString === 'string' && tokenAmount.uiAmountString.trim()) {
      const parsed = Number(tokenAmount.uiAmountString);
      if (Number.isFinite(parsed)) uiAmount = parsed;
    } else if (typeof tokenAmount.uiAmount === 'number' && Number.isFinite(tokenAmount.uiAmount)) {
      uiAmount = tokenAmount.uiAmount;
    } else if (/^\d+$/.test(rawAmountStr)) {
      uiAmount = Number(rawAmountStr) / 10 ** decimals;
    }

    if (uiAmount > 0) {
      splBalances[mint] = (splBalances[mint] ?? 0) + uiAmount;
    }

    if (sameSolanaAddress(mint, cleanUsdcMint) && /^\d+$/.test(rawAmountStr)) {
      usdcMicro += BigInt(rawAmountStr);
    }
  }

  const usdc = Number(usdcMicro) / 10 ** USDC_DECIMALS;
  return {
    usdc,
    usdcMicro,
    splBalances,
  };
}

/**
 * Fetches live native SOL + USDC & SPL token balances for a Solana Base58 address
 * via Solana JSON-RPC (`getBalance` + `getTokenAccountsByOwner`).
 */
export async function fetchSolanaBalances(
  address: string,
  options?: {
    cluster?: SolanaCluster;
    rpcUrl?: string;
    usdcMint?: string;
    signal?: AbortSignal;
  },
): Promise<SolanaWalletBalances> {
  const cleanAddress = normalizeSolanaAddress(address);
  if (!isValidSolanaAddress(cleanAddress)) {
    throw new Error('Invalid Solana wallet address.');
  }

  const cluster = options?.cluster ?? SOLANA_CONFIG.cluster;
  const usdcMint = options?.usdcMint || getUsdcMintForCluster(cluster);

  // Industry standard: in browser sessions, prefer server-side `/api/solana?action=balances`
  // proxy first to avoid browser CORS / public RPC throttling, then fall back to direct RPC.
  if (typeof window !== 'undefined' && !options?.rpcUrl && !options?.usdcMint) {
    try {
      const proxyUrl = resolveApiUrl(
        `/api/solana?action=balances&wallet=${encodeURIComponent(cleanAddress)}&cluster=${encodeURIComponent(cluster)}`,
      );
      const proxyRes = await fetch(proxyUrl, { method: 'GET', signal: options?.signal });
      if (proxyRes.ok) {
        const proxyJson = (await proxyRes.json()) as {
          ok?: boolean;
          sol?: number;
          usdc?: number;
          lamports?: string;
          usdcMicro?: string;
          splBalances?: Record<string, number>;
          updatedAtMs?: number;
        };
        if (proxyJson?.ok && typeof proxyJson.sol === 'number' && Number.isFinite(proxyJson.sol)) {
          return {
            sol: proxyJson.sol,
            usdc: typeof proxyJson.usdc === 'number' && Number.isFinite(proxyJson.usdc) ? proxyJson.usdc : 0,
            lamports: BigInt(proxyJson.lamports && /^\d+$/.test(proxyJson.lamports) ? proxyJson.lamports : '0'),
            usdcMicro: BigInt(proxyJson.usdcMicro && /^\d+$/.test(proxyJson.usdcMicro) ? proxyJson.usdcMicro : '0'),
            splBalances: proxyJson.splBalances && typeof proxyJson.splBalances === 'object' ? proxyJson.splBalances : {},
            updatedAtMs: proxyJson.updatedAtMs ?? Date.now(),
          };
        }
      }
    } catch {
      // Fall back to direct JSON-RPC below
    }
  }

  const [balanceRes, tokenAccountsRes] = await Promise.all([
    callSolanaRpcProxyFirst<{ value?: number }>(
      'getBalance',
      [cleanAddress, { commitment: 'confirmed' }],
      { cluster, rpcUrl: options?.rpcUrl, signal: options?.signal },
    ),
    callSolanaRpcProxyFirst<{ value?: SolanaTokenAccountRpcEntry[] }>(
      'getTokenAccountsByOwner',
      [
        cleanAddress,
        { programId: SPL_TOKEN_PROGRAM_ID },
        { encoding: 'jsonParsed', commitment: 'confirmed' },
      ],
      { cluster, rpcUrl: options?.rpcUrl, signal: options?.signal },
    ).catch(() => ({ value: [] as SolanaTokenAccountRpcEntry[] })),
  ]);
  if (!balanceRes) {
    throw new Error('Solana RPC balance lookup failed.');
  }

  const rawLamports =
    typeof balanceRes?.value === 'number' && Number.isFinite(balanceRes.value) && balanceRes.value >= 0
      ? Math.trunc(balanceRes.value)
      : 0;
  const lamports = BigInt(rawLamports);
  const sol = rawLamports / LAMPORTS_PER_SOL;

  const parsedTokens = parseSolanaTokenAccountsResponse(tokenAccountsRes?.value, usdcMint);

  return {
    sol,
    usdc: parsedTokens.usdc,
    lamports,
    usdcMicro: parsedTokens.usdcMicro,
    splBalances: parsedTokens.splBalances,
    updatedAtMs: Date.now(),
  };
}

// ============================================================================
// 2. External Browser Solana Wallet Adapter (Phantom / Solflare / Backpack)
// ============================================================================

export type ExternalSolanaWalletKind = 'phantom' | 'solflare' | 'backpack' | 'solana';

export interface InjectedSolanaPublicKey {
  toBase58?: () => string;
  toString?: () => string;
  toBytes?: () => Uint8Array;
}

export interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  isConnected?: boolean;
  publicKey?: InjectedSolanaPublicKey | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: InjectedSolanaPublicKey } | void>;
  disconnect: () => Promise<void>;
  signMessage?: (
    message: Uint8Array,
    display?: 'utf8' | 'hex',
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
  signTransaction?: <T = unknown>(transaction: T) => Promise<T>;
  signAndSendTransaction?: (
    transaction: unknown,
    options?: { skipPreflight?: boolean; preflightCommitment?: string },
  ) => Promise<{ signature: string } | string>;
  request?: (args: { method: string; params?: Record<string, unknown> }) => Promise<unknown>;
}

interface SolanaWindowGlobals {
  phantom?: { solana?: InjectedSolanaProvider };
  solflare?: InjectedSolanaProvider;
  backpack?: { solana?: InjectedSolanaProvider };
  solana?: InjectedSolanaProvider;
}

export interface DetectedSolanaWalletInfo {
  kind: ExternalSolanaWalletKind;
  name: string;
  installed: boolean;
  installUrl: string;
}

let activeExternalProvider: InjectedSolanaProvider | null = null;
let activeExternalKind: ExternalSolanaWalletKind | null = null;

function getSolanaWindow(): SolanaWindowGlobals | null {
  if (typeof window === 'undefined') return null;
  return window as unknown as SolanaWindowGlobals;
}

function extractProviderPubkey(
  candidate: InjectedSolanaPublicKey | { publicKey?: InjectedSolanaPublicKey } | null | undefined,
): string {
  if (!candidate) return '';
  const pk =
    'publicKey' in candidate && candidate.publicKey ? candidate.publicKey : (candidate as InjectedSolanaPublicKey);
  if (typeof pk?.toBase58 === 'function') {
    return normalizeSolanaAddress(pk.toBase58());
  }
  if (typeof pk?.toString === 'function') {
    return normalizeSolanaAddress(pk.toString());
  }
  return '';
}

export function getExternalSolanaProvider(
  preferred?: ExternalSolanaWalletKind,
): { provider: InjectedSolanaProvider; kind: ExternalSolanaWalletKind; name: string } | null {
  const win = getSolanaWindow();
  if (!win) return null;

  const phantomProvider = win.phantom?.solana?.isPhantom
    ? win.phantom.solana
    : win.solana?.isPhantom
      ? win.solana
      : null;

  const solflareProvider = win.solflare?.isSolflare
    ? win.solflare
    : win.solana?.isSolflare
      ? win.solana
      : null;

  const backpackProvider = win.backpack?.solana?.isBackpack
    ? win.backpack.solana
    : win.solana?.isBackpack
      ? win.solana
      : null;

  if (preferred === 'phantom') {
    return phantomProvider ? { provider: phantomProvider, kind: 'phantom', name: 'Phantom' } : null;
  }
  if (preferred === 'solflare') {
    return solflareProvider
      ? { provider: solflareProvider, kind: 'solflare', name: 'Solflare' }
      : null;
  }
  if (preferred === 'backpack') {
    return backpackProvider
      ? { provider: backpackProvider, kind: 'backpack', name: 'Backpack' }
      : null;
  }
  if (preferred === 'solana') {
    return win.solana ? { provider: win.solana, kind: 'solana', name: 'Solana Wallet' } : null;
  }

  if (phantomProvider) return { provider: phantomProvider, kind: 'phantom', name: 'Phantom' };
  if (solflareProvider) return { provider: solflareProvider, kind: 'solflare', name: 'Solflare' };
  if (backpackProvider) return { provider: backpackProvider, kind: 'backpack', name: 'Backpack' };
  if (win.solana) return { provider: win.solana, kind: 'solana', name: 'Solana Wallet' };
  return null;
}

export function detectInstalledSolanaWallets(): DetectedSolanaWalletInfo[] {
  return [
    {
      kind: 'phantom',
      name: 'Phantom',
      installed: Boolean(getExternalSolanaProvider('phantom')),
      installUrl: 'https://phantom.app/download',
    },
    {
      kind: 'solflare',
      name: 'Solflare',
      installed: Boolean(getExternalSolanaProvider('solflare')),
      installUrl: 'https://solflare.com/download',
    },
    {
      kind: 'backpack',
      name: 'Backpack',
      installed: Boolean(getExternalSolanaProvider('backpack')),
      installUrl: 'https://backpack.app/downloads',
    },
  ];
}

export async function connectExternalSolanaWallet(
  preferred?: ExternalSolanaWalletKind,
): Promise<{
  walletAddress: string;
  providerKind: ExternalSolanaWalletKind;
  providerName: string;
}> {
  const found = getExternalSolanaProvider(preferred);
  if (!found) {
    const label = preferred
      ? preferred.charAt(0).toUpperCase() + preferred.slice(1)
      : 'Solana wallet';
    throw new Error(
      `${label} browser extension was not detected. Install ${label} or sign in with Google for an instant wallet.`,
    );
  }

  let resp: Awaited<ReturnType<InjectedSolanaProvider['connect']>>;
  try {
    resp = await found.provider.connect();
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr ?? '');
    // Phantom MV3 extensions occasionally throw a transient "Unexpected error" on first wake-up on HTTPS origins
    if (/unexpected error/i.test(firstMsg)) {
      await new Promise((r) => setTimeout(r, 250));
      resp = await found.provider.connect({ onlyIfTrusted: false });
    } else {
      throw firstErr;
    }
  }
  const walletAddress =
    extractProviderPubkey(resp ?? null) || extractProviderPubkey(found.provider.publicKey);

  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error(`Could not read a valid Solana address from ${found.name}.`);
  }

  activeExternalProvider = found.provider;
  activeExternalKind = found.kind;
  saveActiveSolanaWalletRecord({
    walletAddress,
    providerKind: found.kind,
    providerName: found.name,
  });

  return {
    walletAddress,
    providerKind: found.kind,
    providerName: found.name,
  };
}

export async function disconnectExternalSolanaWallet(): Promise<void> {
  const provider =
    activeExternalProvider ??
    (activeExternalKind ? getExternalSolanaProvider(activeExternalKind)?.provider : null);
  activeExternalProvider = null;
  activeExternalKind = null;
  clearActiveSolanaWalletRecord();
  clearStoredSolanaSession();

  if (provider && typeof provider.disconnect === 'function') {
    try {
      await provider.disconnect();
    } catch {
      // Ignore disconnect errors from closed extensions
    }
  }
}

export async function signMessageWithExternalSolanaWallet(
  message: string | Uint8Array,
  preferred?: ExternalSolanaWalletKind,
): Promise<{
  signature: Uint8Array;
  signatureBase58: string;
  walletAddress: string;
}> {
  const provider =
    (preferred ? getExternalSolanaProvider(preferred)?.provider : null) ??
    activeExternalProvider ??
    getExternalSolanaProvider()?.provider;

  if (!provider || typeof provider.signMessage !== 'function') {
    throw new Error('Connected external Solana wallet does not support message signing.');
  }

  if (!provider.publicKey) {
    await provider.connect();
  }
  const walletAddress = extractProviderPubkey(provider.publicKey);
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error('External Solana wallet is not connected.');
  }

  const bytes = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  const raw = await provider.signMessage(bytes, 'utf8');
  const signature = raw instanceof Uint8Array ? raw : raw?.signature;
  if (!(signature instanceof Uint8Array) || signature.length !== 64) {
    throw new Error('External Solana wallet returned an invalid Ed25519 signature.');
  }

  return {
    signature,
    signatureBase58: bs58.encode(signature),
    walletAddress,
  };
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

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.trim();
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

interface WalletStandardAccount {
  readonly address: string;
  readonly publicKey?: Uint8Array;
  readonly chains?: readonly string[];
  readonly features?: readonly string[];
}

interface WalletStandardSolanaWallet {
  readonly name: string;
  readonly chains?: readonly string[];
  readonly accounts?: readonly WalletStandardAccount[];
  readonly features?: {
    readonly 'standard:connect'?: {
      connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletStandardAccount[] }>;
    };
    readonly 'solana:signTransaction'?: {
      signTransaction: (
        ...inputs: Array<{
          transaction: Uint8Array;
          account: WalletStandardAccount;
          chain?: string;
          options?: {
            preflightCommitment?: 'processed' | 'confirmed' | 'finalized';
            minContextSlot?: number;
          };
        }>
      ) => Promise<readonly Array<{ signedTransaction: Uint8Array }>[number][]>;
    };
    readonly 'solana:signAndSendTransaction'?: {
      signAndSendTransaction: (
        ...inputs: Array<{
          transaction: Uint8Array;
          account: WalletStandardAccount;
          chain: string;
          options?: {
            skipPreflight?: boolean;
            preflightCommitment?: 'processed' | 'confirmed' | 'finalized';
            minContextSlot?: number;
          };
        }>
      ) => Promise<readonly Array<{ signature: Uint8Array | string }>[number][]>;
    };
  };
}

const walletStandardRegistry = new Map<string, WalletStandardSolanaWallet>();
let walletStandardInitialized = false;

function initWalletStandardDiscovery(): void {
  if (walletStandardInitialized || typeof window === 'undefined') return;
  walletStandardInitialized = true;

  const register = (...wallets: WalletStandardSolanaWallet[]): (() => void) => {
    for (const wallet of wallets) {
      if (!wallet || typeof wallet.name !== 'string') continue;
      if (
        wallet.features?.['solana:signTransaction'] ||
        wallet.features?.['solana:signAndSendTransaction']
      ) {
        walletStandardRegistry.set(wallet.name.toLowerCase(), wallet);
      }
    }
    return () => {
      for (const wallet of wallets) {
        if (wallet?.name) {
          walletStandardRegistry.delete(wallet.name.toLowerCase());
        }
      }
    };
  };

  try {
    window.addEventListener('wallet-standard:register-wallet', ((event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === 'function') {
        (detail as (api: { register: typeof register }) => void)({ register });
      }
    }) as EventListener);
    window.dispatchEvent(
      new CustomEvent('wallet-standard:app-ready', {
        detail: Object.freeze({ register }),
      }),
    );
  } catch {
    // Ignore in restricted environments
  }
}

function findMatchingWalletStandard(
  preferredKind: ExternalSolanaWalletKind | null,
  expectedAddress: string,
): { wallet: WalletStandardSolanaWallet; account: WalletStandardAccount | null } | null {
  initWalletStandardDiscovery();
  if (walletStandardRegistry.size === 0) return null;

  const candidates = Array.from(walletStandardRegistry.values());
  const matchesKind = (w: WalletStandardSolanaWallet, kind: ExternalSolanaWalletKind | null) => {
    if (!kind || kind === 'solana') return true;
    return w.name.toLowerCase().includes(kind);
  };

  const ordered = [
    ...candidates.filter((w) => matchesKind(w, preferredKind)),
    ...candidates.filter((w) => !matchesKind(w, preferredKind)),
  ];

  for (const wallet of ordered) {
    const accounts = Array.isArray(wallet.accounts) ? wallet.accounts : [];
    if (expectedAddress) {
      const exact = accounts.find((acc) => sameSolanaAddress(acc.address, expectedAddress));
      if (exact) return { wallet, account: exact };
    }
    if (accounts.length > 0 && matchesKind(wallet, preferredKind)) {
      return { wallet, account: accounts[0] };
    }
  }

  const kindMatch = ordered.find((w) => matchesKind(w, preferredKind));
  return kindMatch ? { wallet: kindMatch, account: null } : null;
}

function extractMessageBytesFromWireTx(txBytes: Uint8Array): Uint8Array {
  try {
    const decoded = getTransactionDecoder().decode(txBytes);
    if (decoded.messageBytes && decoded.messageBytes.length > 0) {
      return new Uint8Array(decoded.messageBytes);
    }
  } catch {
    // Fallback manual compact-u16 signature prefix skip
    if (txBytes.length > 65) {
      const sigCount = txBytes[0];
      if (sigCount > 0 && sigCount < 16) {
        const offset = 1 + sigCount * 64;
        if (offset < txBytes.length) {
          return txBytes.slice(offset);
        }
      }
    }
  }
  return txBytes;
}

function encodeCompactU16(len: number): Uint8Array {
  const bytes: number[] = [];
  let rem = Math.max(0, len);
  while (true) {
    let elem = rem & 0x7f;
    rem >>= 7;
    if (rem === 0) {
      bytes.push(elem);
      break;
    }
    elem |= 0x80;
    bytes.push(elem);
  }
  return Uint8Array.from(bytes);
}

function buildVersionedTxCompatWrapper(txBytes: Uint8Array, messageBytes: Uint8Array) {
  const isV0 = messageBytes.length > 0 && (messageBytes[0] & 0x80) !== 0;
  const sigCount = txBytes.length > 0 && txBytes[0] > 0 && txBytes[0] < 16 ? txBytes[0] : 1;
  const signatures: Uint8Array[] = [];
  for (let i = 0; i < sigCount; i++) {
    const start = 1 + i * 64;
    signatures.push(
      start + 64 <= txBytes.length ? txBytes.slice(start, start + 64) : new Uint8Array(64),
    );
  }
  const wrapper = {
    version: isV0 ? (0 as const) : ('legacy' as const),
    signatures,
    message: {
      serialize: () => messageBytes,
    },
    serialize: () => {
      const liveSigs = Array.isArray(wrapper.signatures) ? wrapper.signatures : [];
      const countPrefix = encodeCompactU16(liveSigs.length);
      const out = new Uint8Array(countPrefix.length + liveSigs.length * 64 + messageBytes.length);
      out.set(countPrefix, 0);
      let offset = countPrefix.length;
      for (const entry of liveSigs) {
        const rawSig =
          entry instanceof Uint8Array
            ? entry
            : entry &&
                typeof entry === 'object' &&
                'signature' in entry &&
                (entry as { signature?: unknown }).signature instanceof Uint8Array
              ? (entry as { signature: Uint8Array }).signature
              : new Uint8Array(64);
        const sig64 = new Uint8Array(64);
        sig64.set(rawSig.subarray(0, 64), 0);
        out.set(sig64, offset);
        offset += 64;
      }
      out.set(messageBytes, offset);
      return out;
    },
    serializeMessage: () => messageBytes,
  };
  return wrapper;
}

/**
 * Classifies external Solana wallet signing/broadcast errors into clean user messages
 * and flags terminal errors (user rejection, insufficient SOL, expired blockhash) that
 * must NOT fall through to trigger a second wallet approval popup.
 */
export function classifyExternalSolanaWalletError(
  err: unknown,
  cluster: SolanaCluster = SOLANA_CONFIG.cluster,
): { isTerminal: boolean; message: string } {
  const code =
    err && typeof err === 'object' && 'code' in err ? Number((err as { code?: unknown }).code) : NaN;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message)
          : '';
  const lower = rawMessage.toLowerCase();

  if (
    code === 4001 ||
    lower.includes('reject') ||
    lower.includes('cancel') ||
    lower.includes('denied') ||
    lower.includes('declined') ||
    lower.includes('user closed')
  ) {
    return {
      isTerminal: true,
      message: 'Transaction approval was cancelled in your Solana wallet.',
    };
  }

  if (
    lower.includes('insufficient') ||
    lower.includes('not enough sol') ||
    lower.includes('no record of a prior credit') ||
    lower.includes('attempt to debit an account') ||
    lower.includes('custom program error: 0x1')
  ) {
    return {
      isTerminal: true,
      message:
        cluster === 'devnet'
          ? 'Insufficient Devnet SOL to complete this transaction and cover network fees. Top up free Devnet SOL at faucet.solana.com and try again.'
          : 'Insufficient SOL balance to complete this transaction and cover network fees.',
    };
  }

  if (lower.includes('blockhash not found') || lower.includes('block height exceeded')) {
    return {
      isTerminal: true,
      message: 'Solana transaction blockhash expired before confirmation. Please try again.',
    };
  }

  if (
    lower.includes('simulation failed') ||
    lower.includes('signature verification failure') ||
    lower.includes('already been processed') ||
    lower.includes('account not found')
  ) {
    return {
      isTerminal: true,
      message: rawMessage || 'Solana transaction failed preflight simulation.',
    };
  }

  return {
    isTerminal: false,
    message: rawMessage || 'External Solana wallet failed to sign and send this transaction.',
  };
}

/**
 * Signs and broadcasts a serialized Solana transaction (`Uint8Array` or base64 string)
 * via Wallet Standard (`solana:signAndSendTransaction`) or the active injected browser
 * Solana wallet (Phantom / Solflare / Backpack).
 */
/**
 * Broadcasts an already-signed wire-serialized Solana transaction through the
 * backend `/api/solana` RPC proxy (with automatic multi-RPC failover), avoiding
 * browser-side public Devnet RPC rate limits (`429`) and WebSocket drops.
 */
export async function broadcastSignedSolanaTransaction(
  signedWireBytes: Uint8Array,
  options?: { cluster?: SolanaCluster; skipPreflight?: boolean },
): Promise<string> {
  const cluster = options?.cluster ?? SOLANA_CONFIG.cluster;
  return callSolanaRpcProxyFirst<string>(
    'sendTransaction',
    [
      bytesToBase64(signedWireBytes),
      {
        encoding: 'base64',
        skipPreflight: Boolean(options?.skipPreflight),
        preflightCommitment: 'confirmed',
        maxRetries: 3,
      },
    ],
    { cluster },
  );
}

export async function signAndSendTransactionWithExternalSolanaWallet(
  serializedTx: Uint8Array | string,
  options?: {
    preferred?: ExternalSolanaWalletKind;
    cluster?: SolanaCluster;
    skipPreflight?: boolean;
    walletAddress?: string;
  },
): Promise<{
  txSignature: string;
  explorerUrl: string;
}> {
  const resolvedProviderInfo =
    (options?.preferred ? getExternalSolanaProvider(options.preferred) : null) ??
    (activeExternalProvider
      ? {
          provider: activeExternalProvider,
          kind: activeExternalKind ?? ('solana' as ExternalSolanaWalletKind),
          name: 'Solana Wallet',
        }
      : getExternalSolanaProvider());

  const provider = resolvedProviderInfo?.provider ?? null;
  const preferredKind = options?.preferred ?? resolvedProviderInfo?.kind ?? activeExternalKind;
  const txBytes = typeof serializedTx === 'string' ? base64ToBytes(serializedTx) : serializedTx;
  const messageBytes = extractMessageBytesFromWireTx(txBytes);
  const cluster = options?.cluster ?? SOLANA_CONFIG.cluster;
  const expectedWallet =
    normalizeSolanaAddress(options?.walletAddress) ||
    extractProviderPubkey(provider?.publicKey) ||
    getActiveSolanaWalletRecord()?.walletAddress ||
    '';

  let lastErrorMessage = '';

  const broadcastSignedWireTx = async (signedBytes: Uint8Array): Promise<string> => {
    return callSolanaRpcProxyFirst<string>(
      'sendTransaction',
      [
        bytesToBase64(signedBytes),
        {
          encoding: 'base64',
          skipPreflight: Boolean(options?.skipPreflight),
          preflightCommitment: 'confirmed',
          maxRetries: 3,
        },
      ],
      { cluster },
    );
  };

  const wsMatch = findMatchingWalletStandard(preferredKind, expectedWallet);
  let wsAccount = wsMatch?.account ?? null;
  if (wsMatch && !wsAccount && wsMatch.wallet.features?.['standard:connect']) {
    try {
      const res = await wsMatch.wallet.features['standard:connect'].connect({ silent: true });
      wsAccount =
        (expectedWallet
          ? res.accounts.find((a) => sameSolanaAddress(a.address, expectedWallet))
          : null) ??
        res.accounts[0] ??
        null;
    } catch {
      wsAccount = null;
    }
  }

  const wsChain = cluster === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
  let signedWireBytes: Uint8Array | null = null;

  // 1. Prefer Wallet Standard `solana:signTransaction` (signing ONLY — broadcast happens
  //    strictly outside the fallback loop so a broadcast error NEVER re-opens Phantom).
  if (wsMatch?.wallet.features?.['solana:signTransaction'] && wsAccount) {
    try {
      const outputs = await wsMatch.wallet.features['solana:signTransaction'].signTransaction({
        transaction: txBytes,
        account: wsAccount,
        chain: wsChain,
      });
      const signedBytes = outputs?.[0]?.signedTransaction;
      if (signedBytes instanceof Uint8Array && signedBytes.length > 0) {
        signedWireBytes = signedBytes;
      }
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      if (classified.isTerminal) {
        throw new Error(classified.message);
      }
      lastErrorMessage = classified.message;
    }
  }

  const txCompat = buildVersionedTxCompatWrapper(txBytes, messageBytes);

  // 2. Prefer injected `provider.signTransaction(txCompat)` (signing ONLY — broadcast happens
  //    strictly outside the fallback loop).
  if (!signedWireBytes && provider && typeof provider.signTransaction === 'function') {
    if (!provider.publicKey && typeof provider.connect === 'function') {
      await provider.connect();
    }
    try {
      const signed = await provider.signTransaction(txCompat);
      const signedBytes =
        signed instanceof Uint8Array
          ? signed
          : typeof (signed as { serialize?: () => Uint8Array })?.serialize === 'function'
            ? (signed as { serialize: () => Uint8Array }).serialize()
            : null;

      if (signedBytes && signedBytes.length > 0) {
        signedWireBytes = signedBytes;
      }
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      if (classified.isTerminal) {
        throw new Error(classified.message);
      }
      lastErrorMessage = classified.message;
    }
  }

  // Broadcast signed wire transaction via dedicated ZAN RPC (`rpc_proxy`).
  // If broadcast fails after the user already signed, throw immediately — NEVER re-open Phantom!
  if (signedWireBytes) {
    try {
      const sig = await broadcastSignedWireTx(signedWireBytes);
      if (!isValidSolanaSignature(sig)) {
        throw new Error('Solana RPC returned an invalid transaction signature.');
      }
      return {
        txSignature: sig,
        explorerUrl: getSolscanTxUrl(sig, cluster),
      };
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      throw new Error(classified.message);
    }
  }

  // 3. Fallback: Wallet Standard `solana:signAndSendTransaction`
  if (wsMatch?.wallet.features?.['solana:signAndSendTransaction'] && wsAccount) {
    try {
      const outputs = await wsMatch.wallet.features['solana:signAndSendTransaction'].signAndSendTransaction({
        transaction: txBytes,
        account: wsAccount,
        chain: wsChain,
        options: {
          skipPreflight: Boolean(options?.skipPreflight),
          preflightCommitment: 'confirmed',
        },
      });
      const firstSig = outputs?.[0]?.signature;
      const sig =
        firstSig instanceof Uint8Array
          ? bs58.encode(firstSig)
          : typeof firstSig === 'string'
            ? firstSig.trim()
            : '';
      if (isValidSolanaSignature(sig)) {
        return {
          txSignature: sig,
          explorerUrl: getSolscanTxUrl(sig, cluster),
        };
      }
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      if (classified.isTerminal) {
        throw new Error(classified.message);
      }
      lastErrorMessage = classified.message;
    }
  }

  if (!provider) {
    throw new Error(lastErrorMessage || 'No external Solana wallet is connected.');
  }

  if (!provider.publicKey && typeof provider.connect === 'function') {
    await provider.connect();
  }

  // 4. Fallback: Phantom / Backpack injected `request({ method: 'signAndSendTransaction', params: { message: base58(messageBytes) } })`
  //    CRITICAL: Phantom's `request` RPC expects Base58-encoded compiled MESSAGE bytes (NOT wire tx bytes).
  if (typeof provider.request === 'function') {
    try {
      const resp = (await provider.request({
        method: 'signAndSendTransaction',
        params: {
          message: bs58.encode(messageBytes),
          options: {
            skipPreflight: Boolean(options?.skipPreflight),
            preflightCommitment: 'confirmed',
          },
        },
      })) as { signature?: string } | string | null;

      const sig = typeof resp === 'string' ? resp.trim() : (resp?.signature ?? '').trim();
      if (isValidSolanaSignature(sig)) {
        return {
          txSignature: sig,
          explorerUrl: getSolscanTxUrl(sig, cluster),
        };
      }
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      if (classified.isTerminal) {
        throw new Error(classified.message);
      }
      lastErrorMessage = classified.message;
    }
  }

  // 5. Fallback: Injected `provider.signAndSendTransaction(txCompat, options)` (Solflare / Phantom / Backpack)
  if (typeof provider.signAndSendTransaction === 'function') {
    try {
      const resp = await provider.signAndSendTransaction(txCompat, {
        skipPreflight: Boolean(options?.skipPreflight),
        preflightCommitment: 'confirmed',
      });
      const sig = typeof resp === 'string' ? resp.trim() : (resp?.signature ?? '').trim();
      if (isValidSolanaSignature(sig)) {
        return {
          txSignature: sig,
          explorerUrl: getSolscanTxUrl(sig, cluster),
        };
      }
    } catch (err) {
      const classified = classifyExternalSolanaWalletError(err, cluster);
      if (classified.isTerminal) {
        throw new Error(classified.message);
      }
      lastErrorMessage = classified.message;
    }
  }

  throw new Error(
    lastErrorMessage || 'Connected external wallet could not sign and send this Solana transaction.',
  );
}

// ============================================================================
// 3. Local Session & Wallet Persistence Helpers (Case-Preserving Base58)
// ============================================================================

export interface ActiveSolanaWalletRecord {
  walletAddress: string;
  providerKind: ExternalSolanaWalletKind | 'privy_embedded' | 'read_only';
  providerName: string;
}

export function getActiveSolanaWalletRecord(): ActiveSolanaWalletRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(SOLANA_ACTIVE_WALLET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSolanaWalletRecord>;
    if (!parsed.walletAddress || !isValidSolanaAddress(parsed.walletAddress)) return null;
    return {
      walletAddress: normalizeSolanaAddress(parsed.walletAddress),
      providerKind: parsed.providerKind ?? 'solana',
      providerName: parsed.providerName ?? 'Solana Wallet',
    };
  } catch {
    return null;
  }
}

export function saveActiveSolanaWalletRecord(record: ActiveSolanaWalletRecord): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!isValidSolanaAddress(record.walletAddress)) return;
  try {
    window.localStorage.setItem(
      SOLANA_ACTIVE_WALLET_KEY,
      JSON.stringify({
        ...record,
        walletAddress: normalizeSolanaAddress(record.walletAddress),
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveSolanaWalletRecord(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(SOLANA_ACTIVE_WALLET_KEY);
  } catch {
    // Ignore
  }
}

export function getStoredSolanaSession(expectedWallet?: string): SolanaSessionAuth | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(SOLANA_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SolanaSessionAuth>;
    if (
      !parsed.walletAddress ||
      !isValidSolanaAddress(parsed.walletAddress) ||
      !parsed.sessionToken ||
      !parsed.expiresAtIso
    ) {
      return null;
    }
    if (Date.parse(parsed.expiresAtIso) <= Date.now()) {
      clearStoredSolanaSession();
      return null;
    }
    if (expectedWallet && !sameSolanaAddress(parsed.walletAddress, expectedWallet)) {
      return null;
    }
    return {
      walletAddress: normalizeSolanaAddress(parsed.walletAddress),
      sessionToken: parsed.sessionToken,
      expiresAtIso: parsed.expiresAtIso,
      verifiedAtIso: parsed.verifiedAtIso ?? new Date().toISOString(),
      authMode: parsed.authMode ?? 'solana_wallet',
    };
  } catch {
    return null;
  }
}

export function saveStoredSolanaSession(session: SolanaSessionAuth): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!isValidSolanaAddress(session.walletAddress)) return;
  try {
    window.localStorage.setItem(
      SOLANA_SESSION_STORAGE_KEY,
      JSON.stringify({
        ...session,
        walletAddress: normalizeSolanaAddress(session.walletAddress),
      }),
    );
  } catch {
    // Ignore
  }
}

export function clearStoredSolanaSession(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(SOLANA_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// ============================================================================
// 4. Canonical Sign-In With Solana Message & `/api/solana` Backend Helpers
// ============================================================================

export function buildSolanaSignInMessage(params: {
  walletAddress: string;
  nonce: string;
  issuedAtIso: string;
  expiresAtIso: string;
  action?: string;
  domain?: string;
}): string {
  const wallet = normalizeSolanaAddress(params.walletAddress);
  if (!isValidSolanaAddress(wallet)) {
    throw new Error('Invalid Solana walletAddress for sign-in message.');
  }
  const domain = (params.domain || 'cerria.app').trim();
  const action = (params.action || 'Verify citizen wallet session').trim();
  return [
    `${domain} wants you to sign in with your Solana account:`,
    wallet,
    '',
    `Action: ${action}`,
    `Nonce: ${params.nonce.trim()}`,
    `Issued At: ${params.issuedAtIso.trim()}`,
    `Expires At: ${params.expiresAtIso.trim()}`,
  ].join('\n');
}

export interface SolanaAuthNonceResponse {
  ok: true;
  walletAddress: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  message: string;
  challengeToken?: string;
}

export async function requestSolanaAuthNonce(
  walletAddress: string,
): Promise<SolanaAuthNonceResponse> {
  const cleanWallet = normalizeSolanaAddress(walletAddress);
  if (!isValidSolanaAddress(cleanWallet)) {
    throw new Error('Invalid Solana wallet address.');
  }

  const url = `${resolveApiUrl('/api/solana')}?action=auth_nonce&wallet=${encodeURIComponent(cleanWallet)}`;
  const res = await fetch(url, { method: 'GET' });
  const data = (await res.json().catch(() => null)) as
    | (SolanaAuthNonceResponse & { error?: string })
    | null;

  if (!res.ok || !data?.ok || !data.nonce) {
    throw new Error(data?.error || `Failed to request Solana auth nonce (${res.status}).`);
  }

  const issuedAt = data.issuedAt || new Date().toISOString();
  const expiresAt = data.expiresAt || new Date(Date.now() + 5 * 60_000).toISOString();
  const message =
    data.message ||
    buildSolanaSignInMessage({
      walletAddress: cleanWallet,
      nonce: data.nonce,
      issuedAtIso: issuedAt,
      expiresAtIso: expiresAt,
    });

  return {
    ok: true,
    walletAddress: cleanWallet,
    nonce: data.nonce,
    issuedAt,
    expiresAt,
    message,
    challengeToken: data.challengeToken,
  };
}

export async function verifySolanaAuthSignature(params: {
  walletAddress: string;
  message: string;
  signatureBase58: string;
  challengeToken?: string;
  authMode?: Exclude<SolanaWalletAuthMode, 'guest'>;
  persistSession?: boolean;
}): Promise<SolanaSessionAuth> {
  const cleanWallet = normalizeSolanaAddress(params.walletAddress);
  if (!isValidSolanaAddress(cleanWallet)) {
    throw new Error('Invalid Solana wallet address.');
  }

  const res = await fetch(resolveApiUrl('/api/solana'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'auth_verify',
      walletAddress: cleanWallet,
      message: params.message,
      signatureBase58: params.signatureBase58.trim(),
      challengeToken: params.challengeToken,
      authMode: params.authMode ?? 'solana_wallet',
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | ({
        ok?: boolean;
        walletAddress?: string;
        sessionToken?: string;
        expiresAtIso?: string;
        verifiedAtIso?: string;
        authMode?: SolanaWalletAuthMode;
        error?: string;
      })
    | null;

  if (!res.ok || !data?.ok || !data.sessionToken) {
    throw new Error(data?.error || `Solana signature verification failed (${res.status}).`);
  }

  const session: SolanaSessionAuth = {
    walletAddress: normalizeSolanaAddress(data.walletAddress || cleanWallet),
    sessionToken: data.sessionToken,
    expiresAtIso: data.expiresAtIso || new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    verifiedAtIso: data.verifiedAtIso || new Date().toISOString(),
    authMode: data.authMode ?? params.authMode ?? 'solana_wallet',
  };

  if (params.persistSession !== false) {
    saveStoredSolanaSession(session);
  }

  return session;
}

export async function syncSolanaProfile(params: {
  sessionToken: string;
  walletAddress: string;
  profile: Record<string, unknown>;
}): Promise<{ ok: boolean; persisted?: boolean; walletAddress: string; profile?: unknown; error?: string }> {
  const cleanWallet = normalizeSolanaAddress(params.walletAddress);
  if (!isValidSolanaAddress(cleanWallet)) {
    throw new Error('Invalid Solana wallet address.');
  }

  const res = await fetch(resolveApiUrl('/api/solana'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.sessionToken}`,
    },
    body: JSON.stringify({
      action: 'profile_sync',
      walletAddress: cleanWallet,
      profile: params.profile,
    }),
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    persisted?: boolean;
    walletAddress?: string;
    profile?: unknown;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to sync Solana profile (${res.status}).`);
  }

  return {
    ok: true,
    persisted: data.persisted,
    walletAddress: data.walletAddress ?? cleanWallet,
    profile: data.profile,
  };
}

export async function syncSolanaHouseInterior(params: {
  sessionToken: string;
  walletAddress: string;
  interior: Record<string, unknown>;
}): Promise<{ ok: boolean; persisted?: boolean; walletAddress: string; interior?: unknown; error?: string }> {
  const cleanWallet = normalizeSolanaAddress(params.walletAddress);
  if (!isValidSolanaAddress(cleanWallet)) {
    throw new Error('Invalid Solana wallet address.');
  }

  const res = await fetch(resolveApiUrl('/api/solana'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.sessionToken}`,
    },
    body: JSON.stringify({
      action: 'house_interior_sync',
      walletAddress: cleanWallet,
      interior: params.interior,
    }),
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    persisted?: boolean;
    walletAddress?: string;
    interior?: unknown;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to sync house interior (${res.status}).`);
  }

  return {
    ok: true,
    persisted: data.persisted,
    walletAddress: data.walletAddress ?? cleanWallet,
    interior: data.interior,
  };
}

export async function fetchJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amount: string | number | bigint;
  slippageBps?: number;
  swapMode?: 'ExactIn' | 'ExactOut';
}): Promise<JupiterQuoteSummary> {
  const inputMint = normalizeSolanaAddress(params.inputMint);
  const outputMint = normalizeSolanaAddress(params.outputMint);
  if (!isValidSolanaAddress(inputMint) || !isValidSolanaAddress(outputMint)) {
    throw new Error('Invalid inputMint or outputMint for Jupiter quote.');
  }

  const amountStr = String(params.amount).trim();
  if (!/^\d+$/.test(amountStr) || BigInt(amountStr) <= 0n) {
    throw new Error('Jupiter quote amount must be a positive integer in base units.');
  }

  const slippageBps = Math.max(1, Math.min(300, Math.round(params.slippageBps ?? 50)));
  const swapMode = params.swapMode === 'ExactOut' ? 'ExactOut' : 'ExactIn';

  const qs = new URLSearchParams({
    action: 'jupiter_quote',
    inputMint,
    outputMint,
    amount: amountStr,
    slippageBps: String(slippageBps),
    swapMode,
    cluster: SOLANA_CONFIG.cluster,
  });

  const res = await fetch(`${resolveApiUrl('/api/solana')}?${qs.toString()}`, { method: 'GET' });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    slippageBps?: number;
    quote?: Record<string, unknown>;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok || !data.quote) {
    throw new Error(data?.error || `Failed to fetch Jupiter swap quote (${res.status}).`);
  }

  const q = data.quote;
  return {
    inputMint: String(q.inputMint || inputMint),
    outputMint: String(q.outputMint || outputMint),
    inAmount: String(q.inAmount || amountStr),
    outAmount: String(q.outAmount || '0'),
    otherAmountThreshold:
      typeof q.otherAmountThreshold === 'string' ? q.otherAmountThreshold : undefined,
    priceImpactPct: typeof q.priceImpactPct === 'string' ? q.priceImpactPct : undefined,
    slippageBps: data.slippageBps ?? slippageBps,
    swapMode,
    rawQuote: q,
  };
}

export async function buildJupiterSwap(params: {
  quoteResponse: Record<string, unknown>;
  userPublicKey: string;
  destinationTokenAccount?: string;
  wrapAndUnwrapSol?: boolean;
  dynamicComputeUnitLimit?: boolean;
  prioritizationFeeLamports?: number | 'auto';
}): Promise<{
  swapTransaction: string;
  lastValidBlockHeight?: number;
  prioritizationFeeLamports?: number;
}> {
  const userPublicKey = normalizeSolanaAddress(params.userPublicKey);
  if (!isValidSolanaAddress(userPublicKey)) {
    throw new Error('Invalid userPublicKey for Jupiter swap.');
  }

  const res = await fetch(resolveApiUrl('/api/solana'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'jupiter_swap',
      quoteResponse: params.quoteResponse,
      userPublicKey,
      destinationTokenAccount: params.destinationTokenAccount,
      wrapAndUnwrapSol: params.wrapAndUnwrapSol !== false,
      dynamicComputeUnitLimit: params.dynamicComputeUnitLimit !== false,
      prioritizationFeeLamports: params.prioritizationFeeLamports ?? 'auto',
      cluster: SOLANA_CONFIG.cluster,
    }),
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    swapTransaction?: string;
    lastValidBlockHeight?: number;
    prioritizationFeeLamports?: number;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok || !data.swapTransaction) {
    throw new Error(data?.error || `Failed to build Jupiter swap transaction (${res.status}).`);
  }

  return {
    swapTransaction: data.swapTransaction,
    lastValidBlockHeight: data.lastValidBlockHeight,
    prioritizationFeeLamports: data.prioritizationFeeLamports,
  };
}

export async function verifySolanaTxOnServer(params: {
  txSignature?: string;
  /** Alias for `txSignature`. */
  signature?: string;
  orderId?: string;
  /** Alias for `orderId` / expected memo substring. */
  expectedMemo?: string;
  walletAddress?: string;
  /** Alias for `walletAddress`. */
  expectedSender?: string;
  expectedRecipient?: string;
  expectedMint?: string;
  minAmount?: number;
  /** Optional minimum SOL transfer in lamports (converted to SOL for server verification). */
  minLamports?: number | bigint;
  expectedUsd?: number;
  cluster?: SolanaCluster;
  sessionToken?: string;
}): Promise<SolanaTxVerificationResult> {
  const txSignature = normalizeSolanaAddress(params.txSignature ?? params.signature);
  if (!isValidSolanaSignature(txSignature)) {
    return {
      ok: false,
      txSignature,
      error: 'Invalid Solana transaction signature format.',
    };
  }

  const resolvedWallet = normalizeSolanaAddress(params.walletAddress ?? params.expectedSender);
  const resolvedOrderId = (params.orderId ?? params.expectedMemo ?? '').trim() || undefined;
  const resolvedMinLamports =
    typeof params.minLamports === 'bigint'
      ? Number(params.minLamports)
      : typeof params.minLamports === 'number' && Number.isFinite(params.minLamports)
        ? params.minLamports
        : undefined;
  const resolvedMinAmount =
    typeof params.minAmount === 'number' && Number.isFinite(params.minAmount)
      ? params.minAmount
      : resolvedMinLamports !== undefined && resolvedMinLamports > 0
        ? resolvedMinLamports / LAMPORTS_PER_SOL
        : undefined;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.sessionToken) {
    headers.Authorization = `Bearer ${params.sessionToken}`;
  }

  const cluster = params.cluster ?? SOLANA_CONFIG.cluster;
  const explorerUrl = getSolscanTxUrl(txSignature, cluster);

  let serverError = '';
  let serverStatus = 0;
  try {
    const res = await fetch(resolveApiUrl('/api/solana'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'verify_tx',
        txSignature,
        orderId: resolvedOrderId,
        walletAddress: resolvedWallet || undefined,
        expectedRecipient: params.expectedRecipient
          ? normalizeSolanaAddress(params.expectedRecipient)
          : undefined,
        expectedMint: params.expectedMint ? normalizeSolanaAddress(params.expectedMint) : undefined,
        minAmount: resolvedMinAmount,
        minLamports: resolvedMinLamports,
        expectedUsd: params.expectedUsd,
        cluster,
      }),
    });

    serverStatus = res.status;
    const data = (await res.json().catch(() => null)) as
      | (SolanaTxVerificationResult & { error?: string })
      | null;

    if (res.ok && data?.ok) {
      return {
        ...data,
        ok: true,
        txSignature,
        explorerUrl: data.explorerUrl || explorerUrl,
      };
    }

    serverError = data?.error || `Transaction verification failed (${res.status}).`;
  } catch (err) {
    serverError = err instanceof Error ? err.message : 'Unable to reach /api/solana.';
  }

  // Fail closed: never trust unverified browser-side `getSignatureStatuses` (`processed`)
  // fallback when server-side verification rejects or `/api/solana` is unreachable.
  return {
    ok: false,
    txSignature,
    explorerUrl,
    error: serverError || `Transaction verification failed (${serverStatus || 'network'}).`,
  };
}
