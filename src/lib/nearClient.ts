/**
 * NEAR Protocol Integration for Cerria (`docs.near.org` compliant)
 * - Uses live NEAR JSON-RPC (`https://rpc.testnet.fastnear.com` / `https://rpc.mainnet.fastnear.com`)
 * - Supports NEP-413 cryptographic message verification (`signMessage`) for wallet ownership
 * - Generates scoped Ed25519 `FunctionCall` session keys for seedless `<handle>.buddiesblitz.testnet` onboarding
 * - Synchronized 1:1 with `contracts/buddies-market/src/lib.rs` (NEP-141, NEP-145, NEP-171/181, NEP-245)
 */

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export type NearNetworkId = 'testnet' | 'mainnet';
export type NearOnboardingMode = 'social_invisible' | 'wallet_selector';

export interface Nep171OwnershipHistoryEntry {
  fromAccount: string;
  toAccount: string;
  txHash: string;
  timestampIso: string;
  settledPayoutRespite: number;
  transferredTreasuryRespite: number;
  revokedAccessKey: string;
  rotatedAccessKey: string;
}

export interface Nep171GamepassSubAccountLedger {
  tokenId: string;
  ownerNearAccount: string;
  subAccountId: string;
  network: NearNetworkId;
  treasuryRespite: number;
  totalEarnedRespite: number;
  totalPaidOutRespite: number;
  pendingPayoutRespite: number;
  activeAccessKey: string;
  revokedAccessKeys: string[];
  lastTransferTxHash: string;
  ownershipHistory: Nep171OwnershipHistoryEntry[];
}

const DEFAULT_NETWORK = ((metaEnv.VITE_NEAR_NETWORK || 'testnet').toLowerCase() === 'mainnet'
  ? 'mainnet'
  : 'testnet') as NearNetworkId;

export const NEAR_CONFIG = {
  network: DEFAULT_NETWORK,
  rpcUrl:
    metaEnv.VITE_NEAR_RPC_URL ||
    (DEFAULT_NETWORK === 'mainnet'
      ? 'https://rpc.mainnet.fastnear.com'
      : 'https://rpc.testnet.fastnear.com'),
  mainnetRpcUrl: 'https://rpc.mainnet.fastnear.com',
  testnetRpcUrl: 'https://rpc.testnet.fastnear.com',
  walletConnectRedirectUrl:
    DEFAULT_NETWORK === 'mainnet'
      ? 'https://app.mynearwallet.com/login/'
      : 'https://testnet.mynearwallet.com/login/',
  mainnetWalletConnectRedirectUrl: 'https://app.mynearwallet.com/login/',
  testnetWalletConnectRedirectUrl: 'https://testnet.mynearwallet.com/login/',
  masterAccountId: metaEnv.VITE_NEAR_MASTER_ACCOUNT_ID || 'buddiesblitz.testnet',
  marketContractId: metaEnv.VITE_NEAR_MARKET_CONTRACT_ID || 'market.buddiesblitz.testnet',
  gamepassContractId: metaEnv.VITE_NEAR_GAMEPASS_CONTRACT_ID || 'market.buddiesblitz.testnet',
  nep245MultiTokenContractId:
    metaEnv.VITE_NEAR_NEP245_CONTRACT_ID || 'market.buddiesblitz.testnet',
  nep141RespiteContractId:
    metaEnv.VITE_NEAR_RESPITE_CONTRACT_ID || 'market.buddiesblitz.testnet',
};

export function getMyNearWalletLoginUrl(network: NearNetworkId = NEAR_CONFIG.network): string {
  const base =
    network === 'mainnet'
      ? NEAR_CONFIG.mainnetWalletConnectRedirectUrl
      : NEAR_CONFIG.testnetWalletConnectRedirectUrl;
  return `${base}?contract_id=${encodeURIComponent(NEAR_CONFIG.marketContractId)}`;
}

export function resolveNearRpcUrl(accountOrNetwork?: string): {
  network: NearNetworkId;
  rpcUrl: string;
} {
  const clean = (accountOrNetwork || NEAR_CONFIG.network).trim().toLowerCase();
  if (clean === 'mainnet' || clean.endsWith('.near')) {
    return { network: 'mainnet', rpcUrl: NEAR_CONFIG.mainnetRpcUrl };
  }
  if (clean === 'testnet' || clean.endsWith('.testnet')) {
    return { network: 'testnet', rpcUrl: NEAR_CONFIG.testnetRpcUrl };
  }
  return {
    network: NEAR_CONFIG.network,
    rpcUrl: NEAR_CONFIG.rpcUrl,
  };
}

export function getNearBlocksAccountUrl(accountId: string, network?: NearNetworkId): string {
  const net = network || resolveNearRpcUrl(accountId).network;
  const host = net === 'mainnet' ? 'https://nearblocks.io' : 'https://testnet.nearblocks.io';
  return `${host}/address/${encodeURIComponent(accountId.trim())}`;
}

export function getNearBlocksTxUrl(txHash: string, network: NearNetworkId = 'testnet'): string {
  const host = network === 'mainnet' ? 'https://nearblocks.io' : 'https://testnet.nearblocks.io';
  return `${host}/txns/${encodeURIComponent(txHash.trim())}`;
}

const BASE58_CHARS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase58(bytes: Uint8Array): string {
  let num = 0n;
  for (const b of bytes) {
    num = (num << 8n) + BigInt(b);
  }
  let encoded = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    encoded = BASE58_CHARS[rem] + encoded;
    num /= 58n;
  }
  for (const b of bytes) {
    if (b === 0) encoded = '1' + encoded;
    else break;
  }
  return encoded || '1';
}

function decodeBase58(input: string): Uint8Array {
  let num = 0n;
  for (const ch of input.trim()) {
    const idx = BASE58_CHARS.indexOf(ch);
    if (idx < 0) throw new Error('Invalid Base58 character');
    num = num * 58n + BigInt(idx);
  }
  const bytes: number[] = [];
  while (num > 0n) {
    bytes.push(Number(num & 0xffn));
    num >>= 8n;
  }
  bytes.reverse();
  let leadingZeros = 0;
  for (const ch of input.trim()) {
    if (ch === '1') leadingZeros += 1;
    else break;
  }
  const out = new Uint8Array(leadingZeros + bytes.length);
  out.set(bytes, leadingZeros);
  return out;
}

const SESSION_KEY_STORAGE_ID = 'bb_citizen_fc_session_pubkey_v1';
const SESSION_KEYPAIR_STORAGE_ID = 'bb_citizen_fc_keypair_v2';

interface StoredCitizenSessionKeyPair {
  publicKey: string;
  privateJwk: JsonWebKey;
}

let inMemorySessionKeyPair: {
  publicKey: string;
  privateKey: CryptoKey | null;
} | null = null;

async function getOrCreateCitizenSessionKeyPair(): Promise<{
  publicKey: string;
  privateKey: CryptoKey | null;
}> {
  if (inMemorySessionKeyPair?.publicKey) {
    return inMemorySessionKeyPair;
  }

  if (typeof window !== 'undefined' && typeof crypto !== 'undefined' && crypto.subtle?.importKey) {
    try {
      const rawStored = window.localStorage.getItem(SESSION_KEYPAIR_STORAGE_ID);
      if (rawStored) {
        const parsed = JSON.parse(rawStored) as StoredCitizenSessionKeyPair;
        if (
          parsed?.publicKey?.startsWith('ed25519:') &&
          parsed.publicKey.length > 30 &&
          parsed?.privateJwk
        ) {
          const importedPriv = await crypto.subtle.importKey(
            'jwk',
            parsed.privateJwk,
            { name: 'Ed25519' },
            false,
            ['sign'],
          );
          inMemorySessionKeyPair = {
            publicKey: parsed.publicKey,
            privateKey: importedPriv,
          };
          return inMemorySessionKeyPair;
        }
      }
    } catch {
      // Regenerate below if corrupted or unsupported
    }
  }

  let pubKeyBytes = new Uint8Array(32);
  let privateKey: CryptoKey | null = null;
  let privateJwk: JsonWebKey | null = null;

  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.generateKey) {
      const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
        'sign',
        'verify',
      ])) as CryptoKeyPair;
      const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
      pubKeyBytes = new Uint8Array(raw);
      privateJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
      privateKey = kp.privateKey;
    } else if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(pubKeyBytes);
    }
  } catch {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(pubKeyBytes);
    }
  }

  const formatted = `ed25519:${encodeBase58(pubKeyBytes)}`;
  inMemorySessionKeyPair = { publicKey: formatted, privateKey };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SESSION_KEY_STORAGE_ID, formatted);
      if (privateJwk) {
        const payload: StoredCitizenSessionKeyPair = {
          publicKey: formatted,
          privateJwk,
        };
        window.localStorage.setItem(SESSION_KEYPAIR_STORAGE_ID, JSON.stringify(payload));
      }
    } catch {
      // ignore storage quota errors
    }
  }

  return inMemorySessionKeyPair;
}

/**
 * Generates or retrieves a browser-scoped Ed25519 `FunctionCall` public key (`ed25519:...`)
 * used for Dual-Key citizen sub-account custody (`<handle>.buddiesblitz.testnet`),
 * persisting the matching WebCrypto signing key in `localStorage`.
 */
export async function getOrCreateCitizenSessionPublicKey(): Promise<string> {
  const kp = await getOrCreateCitizenSessionKeyPair();
  return kp.publicKey;
}

/**
 * Checks live NEAR Testnet availability for `<handle>.buddiesblitz.testnet`.
 * If the account already exists, checks whether THIS browser's Ed25519 key already owns it.
 */
export async function checkCitizenSubAccountAvailability(handle: string): Promise<{
  cleanHandle: string;
  subAccountId: string;
  validFormat: boolean;
  available: boolean;
  ownedByCurrentDevice: boolean;
  reason?: string;
}> {
  const cleanHandle = handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
  const subAccountId = cleanHandle ? `${cleanHandle}.${NEAR_CONFIG.masterAccountId}` : '';

  if (cleanHandle.length < 2) {
    return {
      cleanHandle,
      subAccountId,
      validFormat: false,
      available: false,
      ownedByCurrentDevice: false,
      reason: 'Enter at least 2 letters or numbers.',
    };
  }

  if (cleanHandle === 'market' || cleanHandle === 'admin' || cleanHandle === 'treasury') {
    return {
      cleanHandle,
      subAccountId,
      validFormat: false,
      available: false,
      ownedByCurrentDevice: false,
      reason: `"${cleanHandle}" is reserved. Try another name.`,
    };
  }

  const existing = await fetchNearAccountView(subAccountId);
  if (!existing) {
    return {
      cleanHandle,
      subAccountId,
      validFormat: true,
      available: true,
      ownedByCurrentDevice: false,
    };
  }

  try {
    const sessionPublicKey = await getOrCreateCitizenSessionPublicKey();
    const { rpcUrl } = resolveNearRpcUrl(subAccountId);
    const akResp = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'check-subaccount-owner',
        method: 'query',
        params: {
          request_type: 'view_access_key',
          finality: 'final',
          account_id: subAccountId,
          public_key: sessionPublicKey,
        },
      }),
    });
    const akJson = await akResp.json();
    if (akJson?.result?.permission) {
      return {
        cleanHandle,
        subAccountId,
        validFormat: true,
        available: true,
        ownedByCurrentDevice: true,
      };
    }
  } catch {
    // ignore RPC error
  }

  return {
    cleanHandle,
    subAccountId,
    validFormat: true,
    available: false,
    ownedByCurrentDevice: false,
    reason: 'Already taken. Try another name.',
  };
}

/**
 * The game is mirrored on GitHub Pages (static hosting, no serverless API).
 * From there, API calls go to the production deployment that hosts them;
 * everywhere else they stay same-origin relative.
 */
export function resolveApiUrl(path: string): string {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    return `https://cerria-social-games.vercel.app${path}`;
  }
  return path;
}

/**
 * Provisions or resolves `<handle>.buddiesblitz.testnet` via `/api/near-relayer` with a browser
 * session key scoped strictly to `<handle>.buddiesblitz.testnet`.
 */
export async function spawnSubAccountOnChainViaMaster(params: {
  handle: string;
  email?: string;
  strictUniqueHandle?: boolean;
}): Promise<{
  ok: boolean;
  subAccountId: string;
  sessionPublicKey: string;
  custodyMode: 'onchain_provisioned' | 'onchain_existing' | 'session_key_ready';
  txHash?: string;
  code?: string;
  error?: string;
}> {
  const cleanHandle = params.handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);

  if (cleanHandle.length < 2) {
    return {
      ok: false,
      subAccountId: '',
      sessionPublicKey: '',
      custodyMode: 'session_key_ready',
      error: 'Player ID must be at least 2 letters or numbers.',
    };
  }

  const sessionPublicKey = await getOrCreateCitizenSessionPublicKey();
  const subAccountId = `${cleanHandle}.${NEAR_CONFIG.masterAccountId}`;

  const relayerUrl = resolveApiUrl('/api/near-relayer');
  const requestInit: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'create_subaccount',
      handle: cleanHandle,
      sessionPublicKey,
      email: params.email || undefined,
      strictUniqueHandle: Boolean(params.strictUniqueHandle),
    }),
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetch(relayerUrl, requestInit);
      const json = await resp.json().catch(() => null);
      if (!resp.ok || json?.ok === false) {
        // Retry once on transient 5xx cold-start/gateway errors
        if (attempt === 0 && resp.status >= 500) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        return {
          ok: false,
          subAccountId,
          sessionPublicKey,
          custodyMode: 'session_key_ready',
          code: json?.code ? String(json.code) : undefined,
          error: String(
            json?.error || `Could not create account ${subAccountId}. Try another name.`,
          ),
        };
      }
      if (json?.ok) {
        setActiveWalletAuthKind('citizen-subaccount');
        return {
          ok: true,
          subAccountId: String(json.subAccountId || subAccountId),
          sessionPublicKey,
          custodyMode: json.custodyMode || 'session_key_ready',
          txHash: json.txHash ? String(json.txHash) : undefined,
        };
      }
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      return {
        ok: false,
        subAccountId,
        sessionPublicKey,
        custodyMode: 'session_key_ready',
        error: 'Account service unreachable. Check your connection and try again.',
      };
    }
  }

  return {
    ok: false,
    subAccountId,
    sessionPublicKey,
    custodyMode: 'session_key_ready',
    error: 'Account service returned an unexpected response. Please try again.',
  };
}

const RESERVED_CITIZEN_HANDLES = new Set([
  'market',
  'admin',
  'treasury',
  'guest',
  'player1',
  'testnet',
]);

function normalizeHandleCandidate(raw: string): string {
  const sanitized = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 24);
  if (sanitized.length < 2 || RESERVED_CITIZEN_HANDLES.has(sanitized)) {
    return '';
  }
  return sanitized;
}

/**
 * Derives a valid lowercase sub-account base handle from a player's display name
 * (falling back to their email local-part or `buddy`) for zero-friction onboarding.
 */
export function deriveBaseCitizenHandle(displayName: string, email?: string): string {
  const fromName = normalizeHandleCandidate(displayName || '');
  if (fromName) return fromName;
  const emailLocal = (email || '').split('@')[0] || '';
  const fromEmail = normalizeHandleCandidate(emailLocal);
  if (fromEmail) return fromEmail;
  return 'buddy';
}

function defaultHandleSuffix(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * Automatically chooses an unused handle from Display Name and provisions the
 * `<handle>.buddiesblitz.testnet` account without requiring a manual wallet-naming step.
 */
export async function provisionUniqueCitizenSubAccount(params: {
  displayName: string;
  email?: string;
  preferredHandle?: string;
  checkAvailability?: typeof checkCitizenSubAccountAvailability;
  spawnSubAccount?: typeof spawnSubAccountOnChainViaMaster;
  suffixGenerator?: () => string;
}): Promise<Awaited<ReturnType<typeof spawnSubAccountOnChainViaMaster>>> {
  const checkAvail = params.checkAvailability ?? checkCitizenSubAccountAvailability;
  const spawnFn = params.spawnSubAccount ?? spawnSubAccountOnChainViaMaster;
  const nextSuffix = params.suffixGenerator ?? defaultHandleSuffix;

  const base =
    normalizeHandleCandidate(params.preferredHandle || '') ||
    deriveBaseCitizenHandle(params.displayName, params.email);

  const tried = new Set<string>();
  let candidate = base;

  for (let attempt = 0; attempt < 6; attempt++) {
    // Pick an unused candidate when an availability check finds a taken name.
    while (tried.has(candidate)) {
      candidate = `${base.slice(0, 22)}-${nextSuffix()}`;
    }
    tried.add(candidate);

    try {
      const avail = await checkAvail(candidate);
      if (!avail.validFormat || !avail.available || avail.ownedByCurrentDevice) {
        candidate = `${base.slice(0, 22)}-${nextSuffix()}`;
        continue;
      }
    } catch {
      // Proceed to relayer check even if optimistic pre-check hits a transient network glitch
    }

    const res = await spawnFn({
      handle: candidate,
      email: params.email,
      strictUniqueHandle: true,
    });
    if (res.ok) {
      return res;
    }

    const isCollision =
      res.code === 'HANDLE_TAKEN' ||
      /already registered|HANDLE_TAKEN|already taken/i.test(res.error || '');
    if (!isCollision) {
      return res;
    }
    candidate = `${base.slice(0, 22)}-${nextSuffix()}`;
  }

  return {
    ok: false,
    subAccountId: `${candidate}.${NEAR_CONFIG.masterAccountId}`,
    sessionPublicKey: '',
    custodyMode: 'session_key_ready',
    error: 'Could not reserve a unique player ID right now. Please try again.',
  };
}

export interface NearAccountView {
  accountId: string;
  amount: string; // yoctoNEAR
  locked: string;
  storageUsage: number;
  blockHeight: number;
  blockHash: string;
}

export interface NearGamepassNftMetadata {
  tokenId: string;
  ownerId: string;
  title: string;
  description: string;
  tier: 'Commander Genesis Pass';
  houseStyle?: 'glass_modern' | null;
  issuedAt: string;
  perks: string[];
}

export interface NearNetworkStatus {
  networkId: string;
  chainId: string;
  latestBlockHeight: number;
  blockHeight: number;
  syncing: boolean;
  rpcUrl: string;
  isLiveRpc: boolean;
}

export async function fetchNearNetworkStatus(): Promise<NearNetworkStatus> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(NEAR_CONFIG.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'cerria-status',
        method: 'status',
        params: [],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.ok) {
      const json = await response.json();
      const res = json?.result;
      if (res?.sync_info) {
        const height = Number(res.sync_info.latest_block_height ?? 0);
        return {
          networkId: NEAR_CONFIG.network,
          chainId: String(res.chain_id ?? `near-${NEAR_CONFIG.network}`),
          latestBlockHeight: height,
          blockHeight: height,
          syncing: Boolean(res.sync_info.syncing),
          rpcUrl: NEAR_CONFIG.rpcUrl,
          isLiveRpc: true,
        };
      }
    }
  } catch {
    // RPC unreachable
  }

  return {
    networkId: NEAR_CONFIG.network,
    chainId: `near-${NEAR_CONFIG.network}-unreachable`,
    latestBlockHeight: 0,
    blockHeight: 0,
    syncing: false,
    rpcUrl: NEAR_CONFIG.rpcUrl,
    isLiveRpc: false,
  };
}

export async function fetchNearAccountView(
  accountId: string,
  finality: 'final' | 'optimistic' = 'final',
): Promise<NearAccountView | null> {
  const cleanId = accountId.trim().toLowerCase();
  if (!cleanId) return null;
  const { rpcUrl } = resolveNearRpcUrl(cleanId);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'cerria-account',
        method: 'query',
        params: {
          request_type: 'view_account',
          finality,
          account_id: cleanId,
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.ok) {
      const json = await response.json();
      if (json?.result && !json?.error) {
        return {
          accountId: cleanId,
          amount: String(json.result.amount ?? '0'),
          locked: String(json.result.locked ?? '0'),
          storageUsage: Number(json.result.storage_usage ?? 0),
          blockHeight: Number(json.result.block_height ?? 0),
          blockHash: String(json.result.block_hash ?? ''),
        };
      }
    }
  } catch {
    // Account not found or RPC unreachable
  }

  return null;
}

async function callNearContractViewMethod<T = unknown>(params: {
  contractId: string;
  methodName: string;
  args?: Record<string, unknown>;
  networkOrAccount?: string;
  finality?: 'final' | 'optimistic';
}): Promise<T | null> {
  const argsJson = JSON.stringify(params.args ?? {});
  const argsBase64 = typeof btoa === 'function' ? btoa(argsJson) : '';
  const { rpcUrl } = resolveNearRpcUrl(params.networkOrAccount || params.contractId);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `view-${params.methodName}`,
        method: 'query',
        params: {
          request_type: 'call_function',
          finality: params.finality ?? 'final',
          account_id: params.contractId,
          method_name: params.methodName,
          args_base64: argsBase64,
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) return null;
    const json = await response.json();
    const rawBytes = json?.result?.result;
    if (!Array.isArray(rawBytes)) return null;
    const decoded = new TextDecoder().decode(new Uint8Array(rawBytes));
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

export interface OnChainFishNftListing {
  listing_id: string;
  token_id: string;
  seller_id: string;
  species_id: string;
  species_name: string;
  water_zone: string;
  rarity: string;
  weight_kg_x100: number;
  price_respite: string;
  listed_at_ms?: number;
}

export async function fetchCerriaMarketFishListings(): Promise<OnChainFishNftListing[]> {
  const list = await callNearContractViewMethod<OnChainFishNftListing[]>({
    contractId: NEAR_CONFIG.marketContractId,
    methodName: 'get_fish_listings',
    args: {},
  });
  return Array.isArray(list) ? list : [];
}

/** Escrowed property-market listing as stored by contract v1.3.0+. */
export interface OnChainPropertyListing {
  listing_id: string;
  seller_id: string;
  /** 'deed' (house deed NFT) or 'furniture' (NEP-245 catalog item). */
  asset_kind: 'deed' | 'furniture';
  token_id: string;
  amount: string;
  price_respite: string;
  listed_at_ms: number;
}

export async function fetchCerriaMarketPropertyListings(): Promise<
  OnChainPropertyListing[]
> {
  const list = await callNearContractViewMethod<OnChainPropertyListing[]>({
    contractId: NEAR_CONFIG.marketContractId,
    methodName: 'get_property_listings',
    args: {},
  });
  return Array.isArray(list) ? list : [];
}

export interface OnChainHouseDeed {
  owner_id: string;
  deed_token_id: string;
  sub_account_id: string;
  purchased_at_ms: number;
  price_paid_respite: string;
  key_epoch: number;
}

export interface OnChainCitizenEstateSummary {
  account_id: string;
  respite_balance: string;
  owns_house: boolean;
  house_deed: OnChainHouseDeed | null;
  fish_nft_count: number;
}

export async function fetchCerriaMarketEstate(
  accountId: string,
  finality: 'final' | 'optimistic' = 'final',
): Promise<OnChainCitizenEstateSummary | null> {
  if (!accountId || !accountId.trim()) return null;
  return callNearContractViewMethod<OnChainCitizenEstateSummary>({
    contractId: NEAR_CONFIG.marketContractId,
    methodName: 'get_player_estate',
    args: { account_id: accountId.trim() },
    finality,
  });
}

/**
 * Queries NEP-245 `mt_batch_balance_of` on `market.buddiesblitz.testnet` to return
 * authoritative on-chain quantities per tokenId (furniture, themes, collector rods).
 * Returns `null` when RPC is unreachable so callers can safely keep local cache.
 */
export async function fetchOwnedNep245CatalogCounts(
  accountId: string,
  tokenIds: readonly string[],
  finality: 'final' | 'optimistic' = 'optimistic',
): Promise<Record<string, number> | null> {
  const cleanAccount = accountId.trim();
  const cleanIds = tokenIds.map((t) => t.trim()).filter((t) => t.startsWith('nep245:'));
  if (!cleanAccount || cleanIds.length === 0) return null;
  const raw = await callNearContractViewMethod<Array<string | number>>({
    contractId: NEAR_CONFIG.nep245MultiTokenContractId,
    methodName: 'mt_batch_balance_of',
    args: { account_id: cleanAccount, token_ids: cleanIds },
    networkOrAccount: cleanAccount,
    finality,
  });
  if (!Array.isArray(raw) || raw.length !== cleanIds.length) return null;
  const counts: Record<string, number> = {};
  cleanIds.forEach((id, idx) => {
    const qty = Math.max(0, Math.floor(Number(raw[idx] ?? 0) || 0));
    if (qty > 0) counts[id] = qty;
  });
  return counts;
}

/**
 * Queries NEP-141 fungible token balance (`ft_balance_of`) on NEAR RPC.
 */
export function getRespiteContractDecimals(contractId: string): number {
  const clean = (contractId || '').trim().toLowerCase();
  return clean.endsWith('.cerria-social.testnet') || clean === 'respite.cerria-social.testnet'
    ? 8
    : 0;
}

export function formatRawRespiteUnitsToWhole(rawUnits: string | number, contractId: string): string {
  const rawStr = typeof rawUnits === 'number' ? Math.trunc(rawUnits).toString() : rawUnits.trim();
  const decimals = getRespiteContractDecimals(contractId);
  if (decimals === 0) return rawStr;
  try {
    const scale = 10n ** BigInt(decimals);
    const bi = BigInt(rawStr || '0');
    const whole = bi / scale;
    const frac = bi % scale;
    if (frac === 0n) return whole.toString();
    const frac2 = Number((frac * 100n) / scale);
    return frac2 > 0 ? `${whole}.${String(frac2).padStart(2, '0').replace(/0+$/, '')}` : whole.toString();
  } catch {
    return rawStr;
  }
}

export function toRawRespiteUnits(wholeRespite: number, contractId: string): string {
  const safe = Math.max(0, Number(wholeRespite) || 0);
  const decimals = getRespiteContractDecimals(contractId);
  if (decimals === 0) return String(Math.round(safe));
  const scaled = BigInt(Math.round(safe * 100)) * 10n ** BigInt(decimals - 2);
  return scaled.toString();
}

export async function fetchNep141Balance(
  contractId: string,
  accountId: string,
  finality: 'final' | 'optimistic' = 'final',
): Promise<string | null> {
  const cleanAccount = accountId.trim();
  if (!cleanAccount) return null;
  const res = await callNearContractViewMethod<string | number>({
    contractId,
    methodName: 'ft_balance_of',
    args: { account_id: cleanAccount },
    networkOrAccount: cleanAccount,
    finality,
  });
  if (typeof res === 'string') return formatRawRespiteUnitsToWhole(res, contractId);
  if (typeof res === 'number') return formatRawRespiteUnitsToWhole(res, contractId);
  return null;
}

/**
 * Extracts house architecture style ('glass_modern') from NEP-171 House Deed
 * token metadata (`extra` JSON or `title`/`description`), or returns `null`
 * when a legacy deed does not encode an architecture style yet. Glass Modern
 * is the single house style; deeds minted for the retired Plaza Manor /
 * Japanese Pavilion styles resolve to it as well.
 */
export function extractHouseStyleFromNftMetadata(
  metadata?: {
    title?: string | null;
    description?: string | null;
    extra?: string | null;
  } | null,
): 'glass_modern' | null {
  if (!metadata) return null;
  const parseStyleText = (raw: unknown): 'glass_modern' | null => {
    if (typeof raw !== 'string') return null;
    const s = raw.trim().toLowerCase();
    if (!s) return null;
    if (
      s === 'glass_modern' ||
      s.includes('glass modern') ||
      s === 'japanese_pavilion' ||
      s.includes('japanese pavilion') ||
      s.includes('pavilion') ||
      s === 'plaza_manor' ||
      s.includes('plaza manor') ||
      s.includes('manor')
    ) {
      return 'glass_modern';
    }
    return null;
  };
  const rawExtra = typeof metadata.extra === 'string' ? metadata.extra.trim() : '';
  if (rawExtra.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawExtra) as Record<string, unknown>;
      const fromField =
        parseStyleText(parsed.house_style) ??
        parseStyleText(parsed.houseStyle) ??
        parseStyleText(parsed.architecture_style) ??
        parseStyleText(parsed.style) ??
        parseStyleText(parsed.plan_id);
      if (fromField) return fromField;
    } catch {
      // ignore malformed extra JSON
    }
  } else {
    const fromRaw = parseStyleText(rawExtra);
    if (fromRaw) return fromRaw;
  }
  const normalizedTitle =
    typeof metadata.title === 'string' ? metadata.title.trim().toLowerCase() : '';
  // Legacy contract deeds before per-style metadata used "Modern Japanese Wooden Pavilion Deed #N"
  // as a generic title for all houses; treat that legacy title as unspecified unless extra says otherwise.
  if (normalizedTitle.startsWith('modern japanese wooden pavilion deed')) {
    return parseStyleText(metadata.description);
  }
  return parseStyleText(metadata.title) ?? parseStyleText(metadata.description);
}

/**
 * Queries NEP-171 `nft_tokens_for_owner` on `market.buddiesblitz.testnet` via NEAR RPC
 * and strictly filters for House Ownership Deeds (`house-deed-*` / `house_deed`),
 * never falsely unlocking the house when a citizen owns a Fish NFT (`nep171-fish-*`).
 */
export async function verifyNep171GamepassOwnership(accountId: string): Promise<{
  verified: boolean;
  token: NearGamepassNftMetadata | null;
  houseStyle: 'glass_modern' | null;
  source: 'near-rpc';
}> {
  const cleanId = accountId.trim();
  if (!cleanId) {
    return { verified: false, source: 'near-rpc', token: null, houseStyle: null };
  }

  const parsed = await callNearContractViewMethod<
    Array<{
      token_id?: string;
      metadata?: { title?: string; description?: string; extra?: string };
    }>
  >({
    contractId: NEAR_CONFIG.gamepassContractId,
    methodName: 'nft_tokens_for_owner',
    args: { account_id: cleanId, from_index: '0', limit: 50 },
    networkOrAccount: cleanId,
  });

  if (Array.isArray(parsed) && parsed.length > 0) {
    const deedToken = parsed.find((t) => {
      const tid = String(t?.token_id || '').toLowerCase();
      const extra = String(t?.metadata?.extra || '').toLowerCase();
      const title = String(t?.metadata?.title || '').toLowerCase();
      return (
        tid.startsWith('house-deed-') ||
        extra.includes('"house_deed"') ||
        title.includes('house deed')
      );
    });

    if (deedToken) {
      const houseStyle = extractHouseStyleFromNftMetadata(deedToken.metadata);
      return {
        verified: true,
        source: 'near-rpc',
        houseStyle,
        token: {
          tokenId: String(deedToken.token_id || 'house-deed-0001'),
          ownerId: cleanId,
          title: String(deedToken?.metadata?.title || 'Cerria Citizen Deed'),
          description: String(
            deedToken?.metadata?.description ||
              'NEP-171 Base Commander Ownership & Safezone Plot Pass',
          ),
          tier: 'Commander Genesis Pass',
          houseStyle,
          issuedAt: new Date().toISOString(),
          perks: [
            'Claim & Customize Safezone / Warzone Plot',
            '3D Private House Interior & Sub-Account Control',
            'Autonomous Buddy Harvester Privileges',
          ],
        },
      };
    }
  }

  return {
    verified: false,
    source: 'near-rpc',
    token: null,
    houseStyle: null,
  };
}

export interface OnChainOwnedFishNftRecord {
  tokenId: string;
  speciesId: string;
  speciesName: string;
  waterZone: 'central_oasis' | 'east_beach';
  rarity: 'Common' | 'Uncommon' | 'Rare' | 'Mythic';
  weightKg: number;
}

/**
 * Queries `nft_tokens_for_owner` on `market.buddiesblitz.testnet` and returns all
 * Fish NFTs currently owned by `accountId` (excluding House Deeds).
 */
export async function fetchOwnedFishNftsFromChain(
  accountId: string,
): Promise<OnChainOwnedFishNftRecord[]> {
  const cleanId = accountId.trim().toLowerCase();
  if (!cleanId) return [];

  const parsed = await callNearContractViewMethod<
    Array<{
      token_id?: string;
      metadata?: { title?: string; description?: string; extra?: string };
    }>
  >({
    contractId: NEAR_CONFIG.gamepassContractId,
    methodName: 'nft_tokens_for_owner',
    args: { account_id: cleanId, from_index: '0', limit: 50 },
    networkOrAccount: cleanId,
  });

  if (!Array.isArray(parsed) || parsed.length === 0) return [];

  const results: OnChainOwnedFishNftRecord[] = [];
  for (const t of parsed) {
    const tokenId = String(t?.token_id || '').trim();
    if (!tokenId) continue;
    const tidLower = tokenId.toLowerCase();
    const rawExtra = String(t?.metadata?.extra || '');
    const title = String(t?.metadata?.title || '');

    if (
      tidLower.startsWith('house-deed-') ||
      rawExtra.toLowerCase().includes('"house_deed"') ||
      title.toLowerCase().includes('house deed')
    ) {
      continue;
    }

    let extraObj: Record<string, unknown> = {};
    try {
      if (rawExtra.trim().startsWith('{')) {
        extraObj = JSON.parse(rawExtra) as Record<string, unknown>;
      }
    } catch {
      // ignore malformed extra
    }

    const isFish =
      tidLower.startsWith('nep171-fish-') ||
      tidLower.startsWith('fish-') ||
      extraObj.kind === 'fish' ||
      extraObj.kind === 'fish_nft';
    if (!isFish) continue;

    const speciesFromTokenId = tidLower
      .replace(/^nep171-fish-/, '')
      .replace(/^fish-/, '')
      .replace(/-\d+$/, '');
    const speciesId = String(extraObj.species_id || speciesFromTokenId || 'coral_sardine');
    const cleanTitleName = title.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const speciesName =
      cleanTitleName ||
      speciesId
        .split('_')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join(' ');

    const rawZone = String(extraObj.water_zone || '');
    const waterZone: 'central_oasis' | 'east_beach' =
      rawZone === 'central_oasis' || /oasis|lake/i.test(rawZone) ? 'central_oasis' : 'east_beach';

    const rawRarity = String(extraObj.rarity || 'Common');
    const rarity: 'Common' | 'Uncommon' | 'Rare' | 'Mythic' =
      rawRarity === 'Mythic' || rawRarity === 'Legendary'
        ? 'Mythic'
        : rawRarity === 'Rare' || rawRarity === 'Epic'
          ? 'Rare'
          : rawRarity === 'Uncommon'
            ? 'Uncommon'
            : 'Common';

    const weightX100 = Number(extraObj.weight_kg_x100 ?? 0);
    const titleKgMatch = title.match(/([\d.]+)\s*kg/i);
    const weightKg =
      weightX100 > 0
        ? Number((weightX100 / 100).toFixed(2))
        : titleKgMatch?.[1]
          ? Math.max(0.1, Number(Number(titleKgMatch[1]).toFixed(2)))
          : 2.5;

    results.push({
      tokenId,
      speciesId,
      speciesName,
      waterZone,
      rarity,
      weightKg,
    });
  }

  return results;
}

export type NearWalletAuthKind =
  | 'near-connect'
  | 'injected'
  | 'citizen-subaccount'
  | 'rpc-observer';

const WALLET_AUTH_KIND_STORAGE_ID = 'bb_wallet_auth_kind_v1';

export function setActiveWalletAuthKind(kind: NearWalletAuthKind): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WALLET_AUTH_KIND_STORAGE_ID, kind);
  } catch {
    // ignore storage errors
  }
}

export function getActiveWalletAuthKind(): NearWalletAuthKind | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WALLET_AUTH_KIND_STORAGE_ID);
    if (
      raw === 'near-connect' ||
      raw === 'injected' ||
      raw === 'citizen-subaccount' ||
      raw === 'rpc-observer'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return null;
}

export function isActiveWalletReadOnlyObserver(): boolean {
  return getActiveWalletAuthKind() === 'rpc-observer';
}

/**
 * In-game wallet confirmation: before the local session key signs, the app
 * may register a handler that shows a Meteor-style confirm dialog. The
 * handler resolves true (sign) or false (reject). No handler = sign
 * immediately (headless contexts).
 */
export interface LocalTxConfirmRequest {
  signerAccountId: string;
  receiverId: string;
  methodName: string;
  args: Record<string, unknown>;
  gas: string;
  depositYocto: string;
}

type LocalTxConfirmHandler = (request: LocalTxConfirmRequest) => Promise<boolean>;
let localTxConfirmHandler: LocalTxConfirmHandler | null = null;

export function setLocalTxConfirmHandler(handler: LocalTxConfirmHandler | null): void {
  localTxConfirmHandler = handler;
}

const KNOWN_CITIZEN_MASTER_ACCOUNTS = [
  'cerria-social.testnet',
  'buddiesblitz.testnet',
] as const;

/**
 * True for citizen sub-accounts minted by the game relayer
 * (`<handle>.cerria-social.testnet` or legacy `<handle>.buddiesblitz.testnet`).
 */
export function isCitizenSubAccountId(accountId: string): boolean {
  const clean = (accountId || '').trim().toLowerCase();
  if (!clean) return false;
  const masters = new Set<string>([
    NEAR_CONFIG.masterAccountId.trim().toLowerCase(),
    ...KNOWN_CITIZEN_MASTER_ACCOUNTS,
  ]);
  for (const master of masters) {
    if (master && clean.endsWith(`.${master}`) && clean !== master) {
      return true;
    }
  }
  return false;
}

export interface NearWalletConnectionResult {
  accountId: string;
  walletProvider:
    | 'near-connect'
    | 'meteor-extension'
    | 'sender-extension'
    | 'near-extension'
    | 'citizen-subaccount'
    | 'rpc-observer';
  walletName?: string;
  isSignatureVerified: boolean;
  nep413Signature?: string;
  isLiveRpc: boolean;
  blockHeight: number;
  amountYoctoNear: string;
}

type SigningWalletListener = (result: NearWalletConnectionResult) => void;
const signingWalletListeners = new Set<SigningWalletListener>();

export function onNearSigningWalletConnected(listener: SigningWalletListener): () => void {
  signingWalletListeners.add(listener);
  return () => {
    signingWalletListeners.delete(listener);
  };
}

function notifySigningWalletConnected(result: NearWalletConnectionResult): void {
  for (const listener of signingWalletListeners) {
    try {
      listener(result);
    } catch {
      // ignore listener errors
    }
  }
}

let nearConnectorInstance: any | null = null;
let nearConnectorNetwork: NearNetworkId | null = null;

async function getNearConnector(
  network: NearNetworkId = NEAR_CONFIG.network,
): Promise<any | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return null;
  }
  if (nearConnectorInstance && nearConnectorNetwork === network) {
    return nearConnectorInstance;
  }
  const mod = (null as any);
  const NearConnectorCtor =
    mod.NearConnector ||
    (mod as unknown as { default?: { NearConnector?: typeof mod.NearConnector } }).default
      ?.NearConnector;
  if (!NearConnectorCtor) return null;

  const instance = new NearConnectorCtor({
    network,
    autoConnect: true,
    providers: {
      testnet: [NEAR_CONFIG.testnetRpcUrl],
      mainnet: [NEAR_CONFIG.mainnetRpcUrl],
    },
    footerBranding: null,
  });
  nearConnectorInstance = instance;
  nearConnectorNetwork = network;
  return instance;
}

/**
 * Opens the interactive `@hot-labs/near-connect` Wallet Selector modal (Meteor Web Popup & Extension,
 * MyNearWallet, Intear, HOT, Nightly, Sender, etc.) in any browser — no extension required.
 */
export async function connectWithNearConnectorModal(
  network: NearNetworkId = NEAR_CONFIG.network,
): Promise<NearWalletConnectionResult> {
  const connector = await getNearConnector(network);
  if (!connector) {
    throw new Error('NEAR browser wallet connector is unavailable in this environment.');
  }

  const wallet = await connector.connect();
  const accounts = await wallet.getAccounts({ network });
  const rawAccountId = accounts?.[0]?.accountId?.trim().toLowerCase() || '';
  if (!rawAccountId) {
    throw new Error('Selected NEAR wallet did not return an active account ID.');
  }

  const [status, view] = await Promise.all([
    fetchNearNetworkStatus(),
    fetchNearAccountView(rawAccountId),
  ]);

  setActiveWalletAuthKind('near-connect');
  const result: NearWalletConnectionResult = {
    accountId: rawAccountId,
    walletProvider: 'near-connect',
    walletName: wallet.manifest?.name || 'NEAR Wallet',
    isSignatureVerified: true,
    isLiveRpc: status.isLiveRpc,
    blockHeight: view?.blockHeight || status.blockHeight,
    amountYoctoNear: view?.amount || '0',
  };
  notifySigningWalletConnected(result);
  return result;
}

/**
 * Restores a previously connected `@hot-labs/near-connect` signing wallet session on page reload.
 */
export async function restoreConnectedNearSigningWallet(
  network: NearNetworkId = NEAR_CONFIG.network,
): Promise<NearWalletConnectionResult | null> {
  try {
    const connector = await getNearConnector(network);
    if (!connector) return null;
    const { wallet, accounts } = await connector.getConnectedWallet();
    const rawAccountId = accounts?.[0]?.accountId?.trim().toLowerCase() || '';
    if (!rawAccountId) return null;

    const [status, view] = await Promise.all([
      fetchNearNetworkStatus(),
      fetchNearAccountView(rawAccountId),
    ]);
    setActiveWalletAuthKind('near-connect');
    return {
      accountId: rawAccountId,
      walletProvider: 'near-connect',
      walletName: wallet.manifest?.name || 'NEAR Wallet',
      isSignatureVerified: true,
      isLiveRpc: status.isLiveRpc,
      blockHeight: view?.blockHeight || status.blockHeight,
      amountYoctoNear: view?.amount || '0',
    };
  } catch {
    return null;
  }
}

/**
 * Disconnects any active `@hot-labs/near-connect` wallet session and clears persisted auth kind.
 */
export async function disconnectNearWallet(): Promise<void> {
  try {
    const connector = await getNearConnector(NEAR_CONFIG.network);
    if (connector) {
      await connector.disconnect();
    }
  } catch {
    // ignore if already disconnected
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(WALLET_AUTH_KIND_STORAGE_ID);
      window.localStorage.removeItem('buddies_near_wallet_v2');
    } catch {
      // ignore
    }
  }
}

interface InjectedNearWalletProvider {
  accountId?: string;
  getAccountId?: () => Promise<string> | string;
  requestSignIn?: (params: { contractId: string }) => Promise<{ accountId?: string }>;
  signMessage?: (params: {
    message: string;
    recipient: string;
    nonce: Uint8Array;
  }) => Promise<{ signature?: string; publicKey?: string; accountId?: string }>;
  requestSignTransactions?: (opts: {
    transactions: Array<{
      receiverId: string;
      actions: Array<{
        type: 'FunctionCall';
        params: {
          methodName: string;
          args: Record<string, unknown>;
          gas: string;
          deposit: string;
        };
      }>;
    }>;
  }) => Promise<WalletSignTransactionOutcome[] | WalletSignTransactionOutcome>;
}

function getInjectedNearWallet(): {
  provider: InjectedNearWalletProvider | null;
  providerName: 'meteor-extension' | 'sender-extension' | 'near-extension';
} {
  if (typeof window === 'undefined') {
    return { provider: null, providerName: 'near-extension' };
  }
  const win = window as unknown as {
    meteorWallet?: InjectedNearWalletProvider;
    sender?: InjectedNearWalletProvider;
    near?: InjectedNearWalletProvider;
  };
  if (win.meteorWallet) return { provider: win.meteorWallet, providerName: 'meteor-extension' };
  if (win.sender) return { provider: win.sender, providerName: 'sender-extension' };
  if (win.near) return { provider: win.near, providerName: 'near-extension' };
  return { provider: null, providerName: 'near-extension' };
}

/**
 * Connects to a NEAR wallet via `@hot-labs/near-connect` or injected wallet when no explicit
 * account is provided, or performs a read-only RPC lookup (`rpc-observer`) if an explicit account ID
 * is inspected without a wallet signer.
 */
export async function connectNearWalletSelector(
  preferredAccountId?: string,
  options?: { requireWalletSignature?: boolean },
): Promise<NearWalletConnectionResult> {
  if (!preferredAccountId?.trim()) {
    // 1. Prefer interactive @hot-labs/near-connect modal (supports Meteor Web Popup, Extension, MyNearWallet, Intear, etc.)
    if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
      return connectWithNearConnectorModal(NEAR_CONFIG.network);
    }
  }

  const status = await fetchNearNetworkStatus();
  const { provider, providerName } = getInjectedNearWallet();

  if (provider && !preferredAccountId?.trim()) {
    try {
      let extAccountId =
        typeof provider.getAccountId === 'function'
          ? await provider.getAccountId()
          : provider.accountId;

      if (!extAccountId && typeof provider.requestSignIn === 'function') {
        const res = await provider.requestSignIn({
          contractId: NEAR_CONFIG.marketContractId,
        });
        extAccountId =
          res?.accountId ||
          (typeof provider.getAccountId === 'function'
            ? await provider.getAccountId()
            : provider.accountId);
      }

      if (extAccountId && typeof extAccountId === 'string' && extAccountId.trim().length > 0) {
        const cleanExtId = extAccountId.trim().toLowerCase();
        let nep413Signature: string | undefined;
        let isSignatureVerified = false;

        if (typeof provider.signMessage === 'function') {
          try {
            // 1. Request server-issued 32-byte NEP-413 challenge nonce (docs.near.org/web3-apps/tutorials/near-auth)
            const challengeResp = await fetch('/api/near-auth', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'challenge',
                accountId: cleanExtId,
                recipient: NEAR_CONFIG.marketContractId,
              }),
            });
            const challengeData = (await challengeResp.json().catch(() => null)) as {
              ok?: boolean;
              nonceBase64?: string;
              recipient?: string;
              message?: string;
              challengeToken?: string;
            } | null;

            if (
              challengeResp.ok &&
              challengeData?.ok &&
              challengeData.nonceBase64 &&
              challengeData.message &&
              challengeData.recipient &&
              challengeData.challengeToken
            ) {
              const binaryStr = atob(challengeData.nonceBase64);
              const nonce = new Uint8Array(binaryStr.length);
              for (let i = 0; i < binaryStr.length; i++) {
                nonce[i] = binaryStr.charCodeAt(i);
              }

              // 2. Ask connected NEAR wallet to sign the challenge using NEP-413
              const signed = await provider.signMessage({
                message: challengeData.message,
                recipient: challengeData.recipient,
                nonce,
              });

              if (signed?.signature && signed?.publicKey) {
                nep413Signature = signed.signature;

                // 3. Verify Ed25519 signature + on-chain FullAccess key on backend
                const verifyResp = await fetch('/api/near-auth', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    action: 'verify',
                    accountId: cleanExtId,
                    publicKey: signed.publicKey,
                    signature: signed.signature,
                    message: challengeData.message,
                    nonceBase64: challengeData.nonceBase64,
                    recipient: challengeData.recipient,
                    challengeToken: challengeData.challengeToken,
                  }),
                });
                const verifyData = (await verifyResp.json().catch(() => null)) as {
                  ok?: boolean;
                  verified?: boolean;
                  sessionToken?: string;
                } | null;

                if (verifyResp.ok && verifyData?.ok && verifyData?.verified) {
                  isSignatureVerified = true;
                  if (verifyData.sessionToken && typeof sessionStorage !== 'undefined') {
                    sessionStorage.setItem('cerria_near_auth_session_v1', verifyData.sessionToken);
                  }
                }
              }
            }
          } catch {
            // Wallet declined or does not support NEP-413; keep isSignatureVerified = false
            isSignatureVerified = false;
          }
        }

        const view = await fetchNearAccountView(cleanExtId);
        setActiveWalletAuthKind('injected');
        const res: NearWalletConnectionResult = {
          accountId: cleanExtId,
          walletProvider: providerName,
          isSignatureVerified,
          nep413Signature,
          isLiveRpc: status.isLiveRpc,
          blockHeight: view?.blockHeight || status.blockHeight,
          amountYoctoNear: view?.amount || '0',
        };
        notifySigningWalletConnected(res);
        return res;
      }
    } catch {
      // Wallet extension declined
    }
  }

  if (options?.requireWalletSignature) {
    throw new Error(
      'Cryptographic NEAR wallet signature required. Click CONNECT NEAR WALLET to sign in with Meteor Wallet or MyNearWallet.',
    );
  }

  const candidateId = (preferredAccountId || '').trim().toLowerCase();
  if (!candidateId) {
    throw new Error(
      'No NEAR browser wallet connected. Click CONNECT NEAR WALLET to sign in with Meteor Wallet (Web or Extension).',
    );
  }

  const view = await fetchNearAccountView(candidateId);
  if (!view) {
    throw new Error(`Account "${candidateId}" was not found on the NEAR blockchain.`);
  }

  setActiveWalletAuthKind('rpc-observer');
  return {
    accountId: view.accountId,
    walletProvider: 'rpc-observer',
    isSignatureVerified: false,
    isLiveRpc: true,
    blockHeight: view.blockHeight || status.blockHeight,
    amountYoctoNear: view.amount,
  };
}

const ACTIVE_RESPITE_DECIMALS = getRespiteContractDecimals(NEAR_CONFIG.nep141RespiteContractId);

/**
 * NEP-141 `RESPITE` Token Metadata & Smart Contract Constants
 * - On `respite.cerria-social.testnet`: 8 decimals (`10^8`), `1 NEAR = 100 RESPITE`
 * - On legacy `market.buddiesblitz.testnet`: 0 decimals, `1 NEAR = 400 RESPITE`
 */
export const RESPITE_NEP141_METADATA = {
  spec: 'ft-1.0.0',
  name: 'Cerria Respite',
  symbol: 'RESPITE',
  decimals: ACTIVE_RESPITE_DECIMALS,
  contractId: NEAR_CONFIG.nep141RespiteContractId,
  rateRespitePerNear: ACTIVE_RESPITE_DECIMALS === 8 ? 100 : 400,
} as const;

export const HOUSE_OWNERSHIP_PRICE_RESPITE = 100;

export interface NearRespiteSwapReceipt {
  direction: 'near_to_respite' | 'respite_to_near';
  accountId: string;
  contractId: string;
  tokenContractId?: string;
  methodName: 'swap_near_for_respite';
  nearAmount: number;
  respiteAmount: number;
  txHash: string;
  timestampIso: string;
}

interface WalletSignTransactionOutcome {
  transaction?: { hash?: string };
  transaction_outcome?: { id?: string };
  status?: Record<string, unknown> | string;
  receipts_outcome?: Array<{ outcome?: { status?: Record<string, unknown> | string } }>;
  hash?: string;
}

let lastNearTransactionError: string | null = null;

export function getLastNearTransactionError(): string | null {
  return lastNearTransactionError;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function borshU32LE(val: number): Uint8Array {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, val >>> 0, true);
  return new Uint8Array(buf);
}

function borshU64LE(val: bigint): Uint8Array {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, val, true);
  return new Uint8Array(buf);
}

function borshU128LE(val: bigint): Uint8Array {
  const lo = val & 0xffffffffffffffffn;
  const hi = val >> 64n;
  return concatBytes([borshU64LE(lo), borshU64LE(hi)]);
}

function borshStringBytes(str: string): Uint8Array {
  const encoded = new TextEncoder().encode(str);
  return concatBytes([borshU32LE(encoded.length), encoded]);
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function extractExecutionFailureMessage(outcome: unknown): string | null {
  if (!outcome || typeof outcome !== 'object') return null;
  const rec = outcome as WalletSignTransactionOutcome;
  const topStatus = rec.status;
  if (topStatus && typeof topStatus === 'object' && 'Failure' in topStatus) {
    return JSON.stringify((topStatus as { Failure?: unknown }).Failure);
  }
  if (Array.isArray(rec.receipts_outcome)) {
    for (const r of rec.receipts_outcome) {
      const st = r?.outcome?.status;
      if (st && typeof st === 'object' && 'Failure' in st) {
        return JSON.stringify((st as { Failure?: unknown }).Failure);
      }
    }
  }
  return null;
}

/**
 * Queries `view_access_key` with `optimistic` finality so freshly spawned
 * `<handle>.buddiesblitz.testnet` sub-accounts are immediately recognized,
 * retrying once briefly if a newly created account is still propagating across RPC nodes.
 */
async function queryCitizenAccessKeyWithRetry(
  rpcUrl: string,
  cleanSigner: string,
  publicKey: string,
): Promise<any | null> {
  const attempts = isCitizenSubAccountId(cleanSigner) && typeof window !== 'undefined' ? 2 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const akResp = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'check-fc-key',
        method: 'query',
        params: {
          request_type: 'view_access_key',
          finality: 'optimistic',
          account_id: cleanSigner,
          public_key: publicKey,
        },
      }),
    });
    if (akResp.ok) {
      const akJson = await akResp.json();
      if (!akJson?.error && akJson?.result?.block_hash) {
        return akJson.result;
      }
    }
    if (attempt + 1 < attempts) {
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
  }
  return null;
}

/**
 * Signs and broadcasts a FunctionCall directly via FastNEAR RPC when the browser's
 * persistent Ed25519 key (`bb_citizen_fc_keypair_v2`) is authorized on `signerAccountId`.
 * Supports both zero-deposit FunctionCall keys and attached-deposit calls when the browser key
 * holds `FullAccess` on the citizen's isolated `<handle>.buddiesblitz.testnet` sub-account.
 */
async function trySignAndBroadcastWithLocalSessionKey(params: {
  signerAccountId: string;
  receiverId: string;
  methodName: string;
  args: Record<string, unknown>;
  gas: string;
  depositYocto: string;
  skipLocalConfirm?: boolean;
}): Promise<{ ok: boolean; txHash: string; error?: string } | null> {
  const cleanSigner = params.signerAccountId.trim().toLowerCase();
  if (!cleanSigner) return null;
  // A citizen sub-account is never read-only for itself: if this browser
  // holds its session key, the on-chain access-key check below is the real
  // gate. The observer veto only applies to foreign accounts being viewed.
  if (isActiveWalletReadOnlyObserver() && !isCitizenSubAccountId(cleanSigner)) return null;

  const { publicKey, privateKey } = await getOrCreateCitizenSessionKeyPair();
  if (!privateKey || !publicKey.startsWith('ed25519:') || typeof crypto === 'undefined') {
    return null;
  }

  const depositBigInt = BigInt(params.depositYocto || '0');
  const { rpcUrl } = resolveNearRpcUrl(cleanSigner);
  try {
    const akResult = await queryCitizenAccessKeyWithRetry(rpcUrl, cleanSigner, publicKey);
    if (!akResult) {
      return null;
    }

    const isFullAccess = akResult.permission === 'FullAccess';
    if (depositBigInt > 0n && !isFullAccess) {
      // Scoped FunctionCall keys cannot attach NEAR deposit > 0 on NEAR protocol
      return null;
    }

    // The in-game wallet reviews the transaction before signing, exactly
    // like an external wallet popup. Callers that already completed an explicit
    // in-catalog confirmation + Wallet PIN check pass `skipLocalConfirm: true`
    // so the player is never prompted twice.
    if (localTxConfirmHandler && !params.skipLocalConfirm) {
      let approved = false;
      try {
        approved = await localTxConfirmHandler({
          signerAccountId: cleanSigner,
          receiverId: params.receiverId,
          methodName: params.methodName,
          args: params.args ?? {},
          gas: params.gas,
          depositYocto: params.depositYocto,
        });
      } catch {
        approved = false;
      }
      if (!approved) {
        return { ok: false, txHash: '', error: 'Transaction rejected in your in-game wallet.' };
      }
    }

    const nextNonce = BigInt(akResult.nonce) + 1n;
    const blockHashBytes = decodeBase58(String(akResult.block_hash));
    const pubKeyBytes = decodeBase58(publicKey.replace(/^ed25519:/i, ''));
    if (pubKeyBytes.length !== 32 || blockHashBytes.length !== 32) {
      return null;
    }

    const argsBytes = new TextEncoder().encode(JSON.stringify(params.args ?? {}));
    const functionCallAction = concatBytes([
      new Uint8Array([2]), // Action::FunctionCall
      borshStringBytes(params.methodName),
      borshU32LE(argsBytes.length),
      argsBytes,
      borshU64LE(BigInt(params.gas)),
      borshU128LE(depositBigInt),
    ]);

    const txBytes = concatBytes([
      borshStringBytes(cleanSigner),
      new Uint8Array([0]), // PublicKey::ED25519
      pubKeyBytes,
      borshU64LE(nextNonce),
      borshStringBytes(params.receiverId),
      blockHashBytes,
      borshU32LE(1),
      functionCallAction,
    ]);

    const txDigest = await crypto.subtle.digest(
      'SHA-256',
      txBytes.buffer.slice(txBytes.byteOffset, txBytes.byteOffset + txBytes.byteLength) as ArrayBuffer,
    );
    const sigBuffer = await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, txDigest);
    const signedTxBytes = concatBytes([
      txBytes,
      new Uint8Array([0]), // Signature::ED25519
      new Uint8Array(sigBuffer),
    ]);

    const bcastResp = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'bcast-fc-tx',
        method: 'broadcast_tx_commit',
        params: [bytesToBase64(signedTxBytes)],
      }),
    });
    const bcastJson = await bcastResp.json();
    if (bcastJson?.error) {
      const rawErrData = bcastJson.error?.data;
      const errDetail =
        typeof rawErrData === 'string'
          ? rawErrData
          : rawErrData
            ? JSON.stringify(rawErrData)
            : String(bcastJson.error?.message || 'RPC broadcast failed');
      return {
        ok: false,
        txHash: '',
        error: errDetail,
      };
    }

    const failure = extractExecutionFailureMessage(bcastJson?.result);
    if (failure) {
      return {
        ok: false,
        txHash: '',
        error: `Smart contract execution failed: ${failure}`,
      };
    }

    const confirmedHash = String(
      bcastJson?.result?.transaction?.hash ||
        bcastJson?.result?.transaction_outcome?.id ||
        encodeBase58(new Uint8Array(txDigest)),
    );
    // Let the app re-read balances and claim status from chain right away —
    // the wallet principle is that the UI mirrors the chain, not a cache.
    try {
      window.dispatchEvent(
        new CustomEvent('cerria:citizen-tx-settled', {
          detail: { signerAccountId: cleanSigner, methodName: params.methodName },
        }),
      );
    } catch {
      // ignore
    }
    return { ok: true, txHash: confirmedHash };
  } catch {
    return null;
  }
}

export async function signAndSendNearTransaction(params: {
  signerAccountId?: string;
  receiverId: string;
  methodName: string;
  args: Record<string, unknown>;
  gas: string;
  depositYocto: string;
  skipLocalConfirm?: boolean;
}): Promise<{ ok: boolean; txHash: string; signerAccountId?: string; error?: string }> {
  lastNearTransactionError = null;
  const network = resolveNearRpcUrl(params.receiverId).network;

  // 1. Browser self-custody Ed25519 key on in-game citizen sub-accounts
  //    (`<handle>.cerria-social.testnet` / `<handle>.buddiesblitz.testnet`).
  //    In-game citizen wallets MUST stay inside the in-game confirmation flow
  //    and NEVER redirect to external Meteor / wallet-selector popups.
  if (params.signerAccountId) {
    const cleanSigner = params.signerAccountId.trim().toLowerCase();
    const isCitizenWallet = isCitizenSubAccountId(cleanSigner);
    let sessionResult = await trySignAndBroadcastWithLocalSessionKey({
      signerAccountId: params.signerAccountId,
      receiverId: params.receiverId,
      methodName: params.methodName,
      args: params.args,
      gas: params.gas,
      depositYocto: params.depositYocto,
      skipLocalConfirm: params.skipLocalConfirm,
    });

    // Auto self-heal: if this is an in-game Google citizen sub-account whose
    // on-chain account or browser Ed25519 key wasn't provisioned yet (e.g.
    // first tx on a new device or prior to relayer key activation), provision/re-attach
    // via /api/near-relayer and retry in-game signing before failing.
    if (!sessionResult && isCitizenWallet && typeof window !== 'undefined') {
      const handle = cleanSigner.split('.')[0] || '';
      let storedEmail = '';
      try {
        storedEmail = (window.localStorage.getItem('bb_connected_google_email_v2') || '').trim();
      } catch {
        storedEmail = '';
      }
      if (handle.length >= 2) {
        const heal = await spawnSubAccountOnChainViaMaster({
          handle,
          email: storedEmail || undefined,
          strictUniqueHandle: false,
        });
        if (heal.ok && heal.custodyMode !== 'session_key_ready') {
          sessionResult = await trySignAndBroadcastWithLocalSessionKey({
            signerAccountId: heal.subAccountId || params.signerAccountId,
            receiverId: params.receiverId,
            methodName: params.methodName,
            args: params.args,
            gas: params.gas,
            depositYocto: params.depositYocto,
            skipLocalConfirm: params.skipLocalConfirm,
          });
        }
      }
    }

    if (sessionResult) {
      if (!sessionResult.ok) {
        lastNearTransactionError = sessionResult.error || 'In-game wallet transaction failed.';
      }
      return {
        ...sessionResult,
        signerAccountId: params.signerAccountId,
      };
    }

    // Hard boundary: NEVER fall through to external Meteor / MyNearWallet for an in-game citizen account!
    if (isCitizenWallet) {
      const errMsg =
        'Your in-game Cerria wallet is not activated on-chain yet. Please refresh or sign in with Google again.';
      lastNearTransactionError = errMsg;
      return {
        ok: false,
        txHash: '',
        signerAccountId: params.signerAccountId,
        error: errMsg,
      };
    }
  }

  // 2. Connected @hot-labs/near-connect wallet (Meteor Web Popup / Extension, MyNearWallet, Intear, HOT, etc.)
  const connector = await getNearConnector(network);
  if (connector) {
    let activeWallet: any | null = null;
    let activeAccountId = '';

    try {
      const connected = await connector.getConnectedWallet();
      activeWallet = connected.wallet;
      activeAccountId = connected.accounts?.[0]?.accountId?.trim().toLowerCase() || '';
    } catch {
      activeWallet = null;
    }

    // If no signing wallet is connected yet (e.g. user was in Read-Only Inspect mode), prompt wallet selector modal!
    if (!activeWallet) {
      try {
        const connectedRes = await connectWithNearConnectorModal(network);
        activeAccountId = connectedRes.accountId;
        activeWallet = await connector.wallet();
      } catch (connectErr) {
        const msg =
          connectErr instanceof Error
            ? connectErr.message
            : 'Connect a NEAR signing wallet (Meteor Wallet or MyNearWallet) to authorize this transaction.';
        lastNearTransactionError = msg;
        return { ok: false, txHash: '', error: msg };
      }
    }

    if (activeWallet) {
      try {
        const outcome = await activeWallet.signAndSendTransaction({
          network,
          signerId: activeAccountId || undefined,
          receiverId: params.receiverId,
          actions: [
            {
              type: 'FunctionCall',
              params: {
                methodName: params.methodName,
                args: params.args,
                gas: params.gas,
                deposit: params.depositYocto,
              },
            },
          ],
        });

        const failure = extractExecutionFailureMessage(outcome);
        if (failure) {
          const errMsg = `Contract rejected transaction: ${failure}`;
          lastNearTransactionError = errMsg;
          return { ok: false, txHash: '', error: errMsg };
        }

        const anyOutcome = outcome as unknown as WalletSignTransactionOutcome;
        const txHash =
          anyOutcome?.transaction?.hash ||
          anyOutcome?.transaction_outcome?.id ||
          anyOutcome?.hash ||
          '';

        if (!txHash) {
          const errMsg = 'Wallet did not return a confirmed NEAR transaction hash.';
          lastNearTransactionError = errMsg;
          return { ok: false, txHash: '', error: errMsg };
        }

        return {
          ok: true,
          txHash,
          signerAccountId: activeAccountId || params.signerAccountId,
        };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Transaction signing was cancelled or failed.';
        lastNearTransactionError = msg;
        return { ok: false, txHash: '', error: msg };
      }
    }
  }

  // 3. Fallback: Legacy injected window.meteorWallet / window.sender / window.near
  const { provider } = getInjectedNearWallet();
  if (!provider || typeof provider.requestSignTransactions !== 'function') {
    const errMsg =
      'Active NEAR wallet signer is required. Click WALLET and connect Meteor Wallet (Web or Extension) to sign transactions.';
    lastNearTransactionError = errMsg;
    return {
      ok: false,
      txHash: '',
      error: errMsg,
    };
  }

  try {
    const result = await provider.requestSignTransactions({
      transactions: [
        {
          receiverId: params.receiverId,
          actions: [
            {
              type: 'FunctionCall',
              params: {
                methodName: params.methodName,
                args: params.args,
                gas: params.gas,
                deposit: params.depositYocto,
              },
            },
          ],
        },
      ],
    });

    const first = Array.isArray(result) ? result[0] : result;
    const failure = extractExecutionFailureMessage(first);
    if (failure) {
      const errMsg = `Contract rejected transaction: ${failure}`;
      lastNearTransactionError = errMsg;
      return { ok: false, txHash: '', error: errMsg };
    }

    const txHash =
      first?.transaction?.hash || first?.transaction_outcome?.id || first?.hash || '';

    if (!txHash) {
      const errMsg = 'Wallet did not return a confirmed NEAR transaction hash.';
      lastNearTransactionError = errMsg;
      return { ok: false, txHash: '', error: errMsg };
    }

    return { ok: true, txHash, signerAccountId: params.signerAccountId };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : 'Transaction signing was rejected.';
    lastNearTransactionError = errMsg;
    return { ok: false, txHash: '', error: errMsg };
  }
}

/**
 * Executes a real `swap_near_for_respite` transaction on `market.buddiesblitz.testnet`
 * (`1 NEAR = 400 RESPITE`, minimum `0.0025 NEAR = 1 RESPITE`).
 */
export async function executeNearTestnetAndRespiteSwap(params: {
  direction: 'near_to_respite' | 'respite_to_near';
  accountId?: string;
  signerAccountId?: string;
  inputAmount: number;
  networkId?: NearNetworkId;
}): Promise<NearRespiteSwapReceipt | null> {
  if (params.direction !== 'near_to_respite') {
    // RESPITE is a one-way utility token (no reverse NEAR drain path per anti-bot firewall)
    lastNearTransactionError = 'RESPITE is a non-convertible utility token (one-way NEAR -> RESPITE).';
    return null;
  }

  const rate = RESPITE_NEP141_METADATA.rateRespitePerNear;
  const cleanNearAmount = Math.max(0, Number(params.inputAmount) || 0);
  if (cleanNearAmount < 0.0025) {
    lastNearTransactionError = 'Minimum swap deposit is 0.0025 NEAR (= 1 RESPITE).';
    return null;
  }

  const requestedAccount = (params.accountId || params.signerAccountId || '').trim();
  const respiteAmount = Math.floor(cleanNearAmount * rate);
  const depositYocto = `${BigInt(Math.max(25, Math.round(cleanNearAmount * 10_000))) * 10n ** 20n}`;

  const txResult = await signAndSendNearTransaction({
    signerAccountId: requestedAccount || undefined,
    receiverId: RESPITE_NEP141_METADATA.contractId,
    methodName: 'swap_near_for_respite',
    args: {},
    gas: '50000000000000',
    depositYocto,
  });

  if (!txResult.ok || !txResult.txHash) {
    return null;
  }

  const confirmedAccount = (txResult.signerAccountId || requestedAccount || '').trim();
  return {
    direction: 'near_to_respite',
    accountId: confirmedAccount,
    contractId: RESPITE_NEP141_METADATA.contractId,
    tokenContractId: RESPITE_NEP141_METADATA.contractId,
    methodName: 'swap_near_for_respite',
    nearAmount: cleanNearAmount,
    respiteAmount,
    txHash: txResult.txHash,
    timestampIso: new Date().toISOString(),
  };
}

export type CerriaMarketMethodName =
  | 'purchase_citizen_asset'
  | 'mint_fish_nft'
  | 'mint_fish_nft_attested'
  | 'list_fish_nft'
  | 'buy_fish_nft'
  | 'buy_merchant_item'
  | 'sell_merchant_item'
  | 'list_property_deed'
  | 'list_property_furniture'
  | 'buy_property'
  | 'cancel_property_listing'
  | 'unlist_fish_nft'
  | 'ft_transfer'
  | 'nft_transfer'
  | 'authorize_deed_session_key'
  | 'fund_deed_royalty'
  | 'claim_deed_payout'
  | 'mint_merchant_item'
  | 'mt_transfer'
  | 'rent_lot_with_quote'
  | 'extend_lot_rent_with_quote'
  | 'claim_hana_welcome_near'
  | 'claim_hana_welcome_near_attested';

const ONE_YOCTO_REQUIRED_METHODS: ReadonlySet<CerriaMarketMethodName> = new Set([
  'ft_transfer',
  'nft_transfer',
  'mt_transfer',
]);

/**
 * Executes a strongly-typed state-mutating call on `market.buddiesblitz.testnet`
 * matching the exact JSON method signatures in `contracts/buddies-market/src/lib.rs`.
 */
export async function executeMarketContractCallOnChain(params: {
  methodName: CerriaMarketMethodName;
  args: Record<string, unknown>;
  depositNear?: string;
  signerAccountId?: string;
}): Promise<{
  ok: boolean;
  txHash: string;
  signerAccountId?: string;
  explorerUrl: string;
  contractId: string;
  methodName: CerriaMarketMethodName;
  error?: string;
}> {
  const nearFloat = Number(params.depositNear || '0') || 0;
  const depositYocto =
    nearFloat > 0
      ? `${BigInt(Math.max(1, Math.round(nearFloat * 10000))) * 10n ** 20n}`
      : ONE_YOCTO_REQUIRED_METHODS.has(params.methodName)
        ? '1'
        : '0';

  const res = await signAndSendNearTransaction({
    signerAccountId: params.signerAccountId,
    receiverId: NEAR_CONFIG.marketContractId,
    methodName: params.methodName,
    args: params.args,
    gas: '60000000000000',
    depositYocto,
  });

  return {
    ok: res.ok,
    txHash: res.txHash,
    signerAccountId: res.signerAccountId,
    explorerUrl: res.txHash ? getNearBlocksTxUrl(res.txHash, NEAR_CONFIG.network) : '',
    contractId: NEAR_CONFIG.marketContractId,
    methodName: params.methodName,
    error: res.error,
  };
}

export const CERRIA_RESPITE_CONTRACT_ID =
  metaEnv.VITE_NEAR_RESPITE_CONTRACT_ID ||
  metaEnv.VITE_CERRIA_RESPITE_CONTRACT_ID ||
  'respite.cerria-social.testnet';
export const CERRIA_ASSETS_CONTRACT_ID =
  metaEnv.VITE_NEAR_ASSETS_CONTRACT_ID ||
  metaEnv.VITE_CERRIA_ASSETS_CONTRACT_ID ||
  'assets.cerria-social.testnet';

export async function transferRespiteOnChain(params: {
  signerAccountId?: string;
  receiverId: string;
  amountRespite: number;
  memo?: string;
}): Promise<{
  ok: boolean;
  txHash: string;
  signerAccountId?: string;
  explorerUrl: string;
  contractId: string;
  error?: string;
}> {
  const contractId = NEAR_CONFIG.nep141RespiteContractId;
  const cleanReceiver = params.receiverId.trim().toLowerCase();
  const rawAmount = toRawRespiteUnits(params.amountRespite, contractId);

  // NEP-141 (`respite.cerria-social.testnet`) requires the recipient to be registered
  // via `storage_deposit`. Only existing Cerria sub-wallets (`*.<master>`) get automatic
  // one-time storage sponsorship via the relayer; unregistered external or nonexistent
  // accounts fail fast with a clear error instead of draining relayer funds.
  if (getRespiteContractDecimals(contractId) > 0) {
    const storageBal = await callNearContractViewMethod<{ total?: string } | null>({
      contractId,
      methodName: 'storage_balance_of',
      args: { account_id: cleanReceiver },
      networkOrAccount: cleanReceiver,
      finality: 'optimistic',
    }).catch(() => null);

    if (!storageBal || !storageBal.total) {
      const master = NEAR_CONFIG.masterAccountId;
      const isCerriaSubWallet =
        cleanReceiver === master ||
        (cleanReceiver.endsWith(`.${master}`) &&
          cleanReceiver.slice(0, -(master.length + 1)).indexOf('.') === -1);

      if (!isCerriaSubWallet) {
        return {
          ok: false,
          txHash: '',
          explorerUrl: '',
          contractId,
          error: 'Recipient account is not registered to receive RESPITE.',
        };
      }

      const regResp = await fetch(resolveApiUrl('/api/near-relayer'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ensure_respite_storage',
          accountId: cleanReceiver,
        }),
      }).catch(() => null);

      const regData = regResp
        ? ((await regResp.json().catch(() => ({}))) as { ok?: boolean; error?: string })
        : null;
      if (!regResp || !regResp.ok || !regData?.ok) {
        return {
          ok: false,
          txHash: '',
          explorerUrl: '',
          contractId,
          error: regData?.error || 'Recipient account is not registered.',
        };
      }
    }
  }

  const res = await signAndSendNearTransaction({
    signerAccountId: params.signerAccountId,
    receiverId: contractId,
    methodName: 'ft_transfer',
    args: {
      receiver_id: cleanReceiver,
      amount: rawAmount,
      memo: params.memo || 'Cerria P2P RESPITE Transfer',
    },
    gas: '50000000000000',
    depositYocto: '1',
  });
  return {
    ok: res.ok,
    txHash: res.txHash,
    signerAccountId: res.signerAccountId,
    explorerUrl: res.txHash ? getNearBlocksTxUrl(res.txHash, NEAR_CONFIG.network) : '',
    contractId,
    error: res.error,
  };
}

export const CERRIA_TREASURY_ACCOUNT_ID =
  metaEnv.VITE_NEAR_TREASURY_ACCOUNT_ID ||
  metaEnv.VITE_CERRIA_TREASURY_ACCOUNT_ID ||
  'treasury.cerria-social.testnet';

export async function purchaseCatalogItemOnChain(params: {
  skuId: string;
  quantity: number;
  amountRespite: number;
  signerAccountId?: string;
  confirmedInCatalog?: boolean;
}): Promise<{
  ok: boolean;
  txHash: string;
  signerAccountId?: string;
  explorerUrl: string;
  error?: string;
}> {
  const safeQty = Math.max(1, Math.floor(params.quantity));
  const wholeRespite = Math.max(1, Math.round(params.amountRespite));
  const amountRaw = toRawRespiteUnits(wholeRespite, CERRIA_RESPITE_CONTRACT_ID);

  // Check if this SKU is an individually registered on-chain Deed / Atelier Drop
  // inside `assets.cerria-social.testnet`. If yes, use `ft_transfer_call` so the
  // assets contract mints the on-chain token + forwards RESPITE to Treasury.
  // For standard boutique/catalog items not pre-listed in `assets.skus`, settle
  // RESPITE directly to `treasury.cerria-social.testnet` via `ft_transfer`.
  let useAssetsContractMint = false;
  try {
    const sku = await callNearContractViewMethod<{
      sku_id?: string;
      price_respite?: string;
      active?: boolean;
      drop_start_ms?: number;
      drop_end_ms?: number;
      max_supply?: number;
      minted_count?: number;
    } | null>({
      contractId: CERRIA_ASSETS_CONTRACT_ID,
      methodName: 'get_sku',
      args: { sku_id: params.skuId },
      networkOrAccount: CERRIA_ASSETS_CONTRACT_ID,
      finality: 'optimistic',
    });
    if (sku && sku.active && sku.price_respite) {
      const expectedTotal = BigInt(sku.price_respite) * BigInt(safeQty);
      const nowMs = Date.now();
      const withinWindow =
        (!sku.drop_start_ms || nowMs >= sku.drop_start_ms) &&
        (!sku.drop_end_ms || nowMs < sku.drop_end_ms);
      const hasSupply =
        !sku.max_supply || sku.max_supply <= 0 || (sku.minted_count ?? 0) + safeQty <= sku.max_supply;
      if (expectedTotal === BigInt(amountRaw) && withinWindow && hasSupply) {
        useAssetsContractMint = true;
      }
    }
  } catch {
    useAssetsContractMint = false;
  }

  const res = useAssetsContractMint
    ? await signAndSendNearTransaction({
        signerAccountId: params.signerAccountId,
        receiverId: CERRIA_RESPITE_CONTRACT_ID,
        methodName: 'ft_transfer_call',
        args: {
          receiver_id: CERRIA_ASSETS_CONTRACT_ID,
          amount: amountRaw,
          msg: JSON.stringify({ sku_id: params.skuId, quantity: safeQty }),
        },
        gas: '100000000000000',
        depositYocto: '1',
        skipLocalConfirm: Boolean(params.confirmedInCatalog),
      })
    : await signAndSendNearTransaction({
        signerAccountId: params.signerAccountId,
        receiverId: CERRIA_RESPITE_CONTRACT_ID,
        methodName: 'ft_transfer',
        args: {
          receiver_id: CERRIA_TREASURY_ACCOUNT_ID,
          amount: amountRaw,
          memo: JSON.stringify({ catalog_purchase: params.skuId, quantity: safeQty }),
        },
        gas: '50000000000000',
        depositYocto: '1',
        skipLocalConfirm: Boolean(params.confirmedInCatalog),
      });

  return {
    ok: res.ok,
    txHash: res.txHash,
    signerAccountId: res.signerAccountId,
    explorerUrl: res.txHash ? getNearBlocksTxUrl(res.txHash, NEAR_CONFIG.network) : '',
    error: res.error,
  };
}

/**
 * Industry-standard server-side verification of an on-chain RESPITE catalog purchase.
 * Calls `/api/near-relayer` (`action: 'verify_catalog_purchase'`), which:
 *  1. Checks replay protection against `cerria_market_transactions`
 *  2. Queries NEAR JSON-RPC directly for `txHash` (signer, RESPITE contract, Treasury/Assets receiver,
 *     canonical minimum price, receipt success, and NEP-141 `ft_resolve_transfer` refund check)
 *  3. Writes the authoritative verified receipt & updates `cerria_profiles.owned_token_ids` server-side
 */
export async function verifyCatalogPurchaseOnBackend(params: {
  txHash: string;
  buyerAccountId: string;
  skuId: string;
  itemTitle: string;
  quantity: number;
  expectedRespite: number;
  merchantId: 'lobby_cafe' | 'central_plaza' | 'beach_house' | 'storefront';
}): Promise<{
  ok: boolean;
  verified?: boolean;
  alreadyVerified?: boolean;
  paidWholeRespite?: number;
  liveRespiteBalance?: number;
  code?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/near-relayer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify_catalog_purchase',
        txHash: params.txHash,
        buyerAccountId: params.buyerAccountId,
        skuId: params.skuId,
        itemTitle: params.itemTitle,
        quantity: params.quantity,
        expectedRespite: params.expectedRespite,
        merchantId: params.merchantId,
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      verified?: boolean;
      alreadyVerified?: boolean;
      paidWholeRespite?: number;
      liveRespiteBalance?: number;
      code?: string;
      error?: string;
    } | null;
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        verified: false,
        code: data?.code,
        error:
          data?.error ||
          'We could not verify your payment receipt with Cerria City Bank. Please try again.',
      };
    }
    return {
      ok: true,
      verified: Boolean(data.verified),
      alreadyVerified: Boolean(data.alreadyVerified),
      paidWholeRespite: data.paidWholeRespite,
      liveRespiteBalance: data.liveRespiteBalance,
    };
  } catch (err) {
    return {
      ok: false,
      verified: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error while verifying your payment receipt.',
    };
  }
}

export interface HanaSmartContractTreasuryStatus {
  grantAmountNear: number;
  liquidTreasuryNear: number;
  callerAlreadyClaimed: boolean;
  verified?: boolean;
}

function formatYoctoNearToNear(yocto: string): number {
  try {
    const raw = BigInt((yocto || '0').trim() || '0');
    const milliNear = Number(raw / 10n ** 21n);
    return Math.round(milliNear) / 1000;
  } catch {
    return 0;
  }
}

export async function fetchHanaTreasuryStatus(
  accountId?: string,
  finality: 'final' | 'optimistic' = 'final',
): Promise<HanaSmartContractTreasuryStatus> {
  const cleanId = (accountId || '').trim().toLowerCase();
  if (cleanId) {
    const claimed = await callNearContractViewMethod<boolean>({
      contractId: CERRIA_RESPITE_CONTRACT_ID,
      methodName: 'has_claimed_starter_pack',
      args: { account_id: cleanId },
      networkOrAccount: cleanId,
      finality,
    });
    if (typeof claimed === 'boolean') {
      return {
        grantAmountNear: 0,
        liquidTreasuryNear: 0,
        callerAlreadyClaimed: claimed,
        verified: true,
      };
    }
  }
  const parsed = await callNearContractViewMethod<{
    grant_amount_yocto?: string;
    liquid_treasury_yocto?: string;
    caller_already_claimed?: boolean;
  }>({
    contractId: NEAR_CONFIG.marketContractId,
    methodName: 'get_hana_treasury_status',
    args: cleanId ? { account_id: cleanId } : {},
    networkOrAccount: cleanId || NEAR_CONFIG.marketContractId,
    finality,
  });

  if (!parsed) {
    return {
      grantAmountNear: 0.3,
      liquidTreasuryNear: 0,
      callerAlreadyClaimed: false,
      verified: false,
    };
  }

  return {
    grantAmountNear: formatYoctoNearToNear(String(parsed.grant_amount_yocto || '300000000000000000000000')),
    liquidTreasuryNear: formatYoctoNearToNear(String(parsed.liquid_treasury_yocto || '0')),
    callerAlreadyClaimed: Boolean(parsed.caller_already_claimed),
    verified: true,
  };
}

export async function claimHanaWelcomeNearOnChain(signerAccountId: string): Promise<{
  ok: boolean;
  txHash: string;
  explorerUrl: string;
  amountNear: number;
  amountRespite?: number;
  amountCerbuck?: number;
  amountCercoin?: number;
  cerbuckBalance?: number;
  cercoinBalance?: number;
  alreadyClaimed?: boolean;
  error?: string;
}> {
  const cleanAccount = String(signerAccountId || '').trim().toLowerCase();
  if (cleanAccount.length < 3) {
    return {
      ok: false,
      txHash: '',
      explorerUrl: '',
      amountNear: 0,
      error: 'Sign in first so Hana can send your Welcome Pass directly to your wallet.',
    };
  }
  try {
    const sessionPublicKey = isCitizenSubAccountId(cleanAccount)
      ? await getOrCreateCitizenSessionPublicKey().catch(() => '')
      : '';
    let authHeader: string | undefined;
    try {
      const { supabase } = await import('./supabaseClient');
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      if (token) authHeader = `Bearer ${token}`;
    } catch {
      authHeader = undefined;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authHeader) headers.Authorization = authHeader;
    const resp = await fetch(resolveApiUrl('/api/near-relayer'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'claim_welcome_gift',
        accountId: cleanAccount,
        sessionPublicKey: sessionPublicKey || undefined,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      alreadyClaimed?: boolean;
      txHash?: string;
      amountNear?: number;
      amountCerbuck?: number;
      amountCercoin?: number;
      cerbuckBalance?: number;
      cercoinBalance?: number;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        txHash: '',
        explorerUrl: '',
        amountNear: 0,
        error: data.error || 'Could not claim Welcome Pass right now. Please try again.',
      };
    }
    const txHash = typeof data.txHash === 'string' ? data.txHash : '';
    return {
      ok: true,
      alreadyClaimed: Boolean(data.alreadyClaimed),
      txHash,
      explorerUrl: txHash ? getNearBlocksTxUrl(txHash, NEAR_CONFIG.network) : '',
      amountNear: typeof data.amountNear === 'number' ? data.amountNear : 0,
      amountCerbuck: typeof data.amountCerbuck === 'number' ? data.amountCerbuck : 1000,
      amountCercoin: typeof data.amountCercoin === 'number' ? data.amountCercoin : 350,
      cerbuckBalance: typeof data.cerbuckBalance === 'number' ? data.cerbuckBalance : undefined,
      cercoinBalance: typeof data.cercoinBalance === 'number' ? data.cercoinBalance : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      txHash: '',
      explorerUrl: '',
      amountNear: 0,
      error: err instanceof Error ? err.message : 'Network error while claiming Welcome Pass.',
    };
  }
}

export interface OnChainNftSubAccountLedger {
  token_id: string;
  sub_account_id: string;
  owner_id: string;
  key_epoch: number;
  active_session_key: string;
  treasury_respite: string;
  pending_payout_respite: string;
  total_earned_respite: string;
  total_paid_out_respite: string;
  ownership_history: Array<{
    from_owner: string;
    to_owner: string;
    transferred_treasury_respite: string;
    new_key_epoch: number;
    timestamp_ms: number;
  }>;
}

/**
 * Fetches live on-chain Sub-Account Ledger history & treasury counters
 * (`get_nft_ledger_history`) for an NEP-171 House Deed on `market.buddiesblitz.testnet`.
 */
export async function fetchNftSubAccountLedgerFromChain(
  tokenId: string,
  finality: 'final' | 'optimistic' = 'optimistic',
): Promise<OnChainNftSubAccountLedger | null> {
  const cleanId = tokenId.trim();
  if (!cleanId) return null;
  return await callNearContractViewMethod<OnChainNftSubAccountLedger>({
    contractId: NEAR_CONFIG.marketContractId,
    methodName: 'get_nft_ledger_history',
    args: { token_id: cleanId },
    networkOrAccount: cleanId,
    finality,
  });
}

/**
 * Reconciles UI NEAR balance immediately after `claim_hana_welcome_near` commits.
 * Because `Promise::new(caller).transfer(0.30 NEAR)` settles 1-2 blocks after
 * `broadcast_tx_commit` resolves, an immediate RPC query can return the pre-payout
 * balance (~0.08 NEAR). In that case, project the expected post-grant balance at once
 * while returning `receiptConfirmedOnChain: false` so background optimistic polls
 * converge cleanly to the exact on-chain balance without regressing UI state.
 */
export function resolvePostClaimNearBalance(params: {
  previousNearBalance: number;
  observedNearBalance: number | null;
  grantAmountNear: number;
}): {
  nextNearBalance: number;
  receiptConfirmedOnChain: boolean;
  pendingFloorNear: number;
} {
  const grant =
    Number.isFinite(params.grantAmountNear) && params.grantAmountNear > 0
      ? params.grantAmountNear
      : 0.3;
  const prev =
    Number.isFinite(params.previousNearBalance) && params.previousNearBalance >= 0
      ? params.previousNearBalance
      : 0;
  const obs =
    params.observedNearBalance !== null &&
    Number.isFinite(params.observedNearBalance) &&
    params.observedNearBalance >= 0
      ? params.observedNearBalance
      : null;

  const confirmThreshold = prev + grant * 0.5;
  if (obs !== null && obs >= confirmThreshold) {
    return {
      nextNearBalance: Number(obs.toFixed(4)),
      receiptConfirmedOnChain: true,
      pendingFloorNear: confirmThreshold,
    };
  }

  const baseNear = obs !== null ? Math.max(prev, obs) : prev;
  return {
    nextNearBalance: Number((baseNear + grant).toFixed(4)),
    receiptConfirmedOnChain: false,
    pendingFloorNear: Number((baseNear + grant * 0.5).toFixed(4)),
  };
}
