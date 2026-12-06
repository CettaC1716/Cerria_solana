import bs58 from 'bs58';
import type {
  SolanaCaip2ChainId,
  SolanaCluster,
  SolanaPrivyChainId,
  SolanaTokenMetadata,
} from './solanaTypes';

const metaEnv =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

function readEnv(key: string): string {
  const fromVite = metaEnv[key];
  if (typeof fromVite === 'string' && fromVite.trim().length > 0) {
    return fromVite.trim();
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key]!.trim();
  }
  return '';
}

/**
 * Case-sensitive Base58 Solana public key / mint address format (32-byte Ed25519 key).
 * NEVER call `.toLowerCase()` on Solana addresses.
 */
export const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Case-sensitive Base58 Solana transaction signature format (64-byte Ed25519 signature).
 */
export const SOLANA_TX_SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const USDC_DECIMALS = 6;
/** Unified Cerria anchor: 1 RESPITE = $0.01 USD (100 RESPITE = $1.00 USDC). */
export const DEFAULT_RESPITE_USD_ANCHOR = 0.01;
/** Fallback SOL/USD spot rate when live CoinGecko feed is unavailable. */
export const DEFAULT_FALLBACK_SOL_USD = 150;

/**
 * Computes how many RESPITE 1 SOL buys at the given CoinGecko SOL/USD spot price.
 * Uses the unified $0.01/RESPITE anchor (e.g. $150/SOL -> 15,000 RESPITE/SOL).
 */
export function computeRespitePerSol(solUsdPrice?: number | null): number {
  const effectiveSolUsd =
    typeof solUsdPrice === 'number' && Number.isFinite(solUsdPrice) && solUsdPrice > 0
      ? solUsdPrice
      : DEFAULT_FALLBACK_SOL_USD;
  return Math.max(100, Math.round(effectiveSolUsd / DEFAULT_RESPITE_USD_ANCHOR));
}

/**
 * Converts a RESPITE amount to its USD equivalent ($0.01/RESPITE).
 */
export function respiteToUsd(respite: number): number {
  if (!Number.isFinite(respite) || respite <= 0) return 0;
  return Number((respite * DEFAULT_RESPITE_USD_ANCHOR).toFixed(6));
}

/**
 * Converts a RESPITE amount to its SOL equivalent at the given CoinGecko SOL/USD spot price.
 */
export function respiteToSol(respite: number, solUsdPrice?: number | null): number {
  if (!Number.isFinite(respite) || respite <= 0) return 0;
  return respite / computeRespitePerSol(solUsdPrice);
}

/**
 * Converts a SOL UI amount to unsigned Solana lamports (1 SOL = 1,000,000,000 lamports).
 */
export function solToLamports(sol: number): bigint {
  if (!Number.isFinite(sol) || sol <= 0) return 0n;
  return BigInt(Math.max(0, Math.round(sol * LAMPORTS_PER_SOL)));
}

/**
 * Converts a RESPITE amount directly to Solana lamports at the given CoinGecko SOL/USD spot price.
 */
export function respiteToLamports(respite: number, solUsdPrice?: number | null): bigint {
  return solToLamports(respiteToSol(respite, solUsdPrice));
}

export const SOLANA_CAIP2_CHAIN_IDS: Record<SolanaCluster, SolanaCaip2ChainId> = {
  'mainnet-beta': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  devnet: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
};

export const SOLANA_PRIVY_CHAIN_IDS: Record<SolanaCluster, SolanaPrivyChainId> = {
  'mainnet-beta': 'solana:mainnet',
  devnet: 'solana:devnet',
};

export const SOLANA_RPC_DEFAULTS: Record<SolanaCluster, { http: string; ws: string }> = {
  'mainnet-beta': {
    http: 'https://api.mainnet-beta.solana.com',
    ws: 'wss://api.mainnet-beta.solana.com',
  },
  devnet: {
    http: 'https://api.devnet.solana.com',
    ws: 'wss://api.devnet.solana.com',
  },
};

export const SOLANA_KNOWN_MINTS = {
  WSOL: 'So11111111111111111111111111111111111111112',
  USDC_MAINNET: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDC_DEVNET: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  JTO: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  // Verified Backed Finance xStocks (Tokenized U.S. Equities / ETFs on Solana Mainnet)
  TSLAX: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
  NVDAX: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
  AAPLX: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
  SPYX: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
  GOOGLX: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
  MSTRX: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ',
} as const;

export const SOLANA_KNOWN_TOKEN_LOGOS: Readonly<Record<string, string>> = {
  [SOLANA_KNOWN_MINTS.WSOL]:
    'https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989',
  [SOLANA_KNOWN_MINTS.USDC_MAINNET]:
    'https://coin-images.coingecko.com/coins/images/6319/large/USDC.png?1769615602',
  [SOLANA_KNOWN_MINTS.JUP]:
    'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
  [SOLANA_KNOWN_MINTS.BONK]:
    'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587',
  [SOLANA_KNOWN_MINTS.WIF]:
    'https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428',
  [SOLANA_KNOWN_MINTS.JTO]:
    'https://coin-images.coingecko.com/coins/images/33228/large/jto.png?1701137022',
  [SOLANA_KNOWN_MINTS.TSLAX]:
    'https://coin-images.coingecko.com/coins/images/55638/large/Ticker_TSLA__Company_Name_Tesla_Inc.__size_200x200_2x.png?1746863299',
  [SOLANA_KNOWN_MINTS.NVDAX]:
    'https://coin-images.coingecko.com/coins/images/55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704',
  [SOLANA_KNOWN_MINTS.AAPLX]:
    'https://coin-images.coingecko.com/coins/images/55586/large/Ticker_AAPL__Company_Name_Apple_Inc.__size_200x200_2x.png?1746807196',
  [SOLANA_KNOWN_MINTS.SPYX]:
    'https://coin-images.coingecko.com/coins/images/66695/large/Ticker_SPX__Company_Name_SP500__size_200x200_2x.png?1750266819',
  [SOLANA_KNOWN_MINTS.GOOGLX]:
    'https://coin-images.coingecko.com/coins/images/55610/large/Ticker_GOOG__Company_Name_Alphabet_Inc.__size_200x200_2x.png?1746858803',
  [SOLANA_KNOWN_MINTS.MSTRX]:
    'https://coin-images.coingecko.com/coins/images/55631/large/Ticker_MSTR__Company_Name_MicroStrategy__size_200x200_2x.png?1746862528',
};

export interface VerifiedXStockMeta {
  id: 'tslax_usdc' | 'nvdax_usdc' | 'aaplx_usdc' | 'spyx_usdc' | 'googlx_usdc' | 'mstrx_usdc';
  symbol: string;
  name: string;
  referenceAsset: string;
  issuer: string;
  category: 'Tokenized Stock' | 'Tokenized ETF';
  mint: string;
  poolAddress: string;
  decimals: number;
  logoUrl: string;
}

export const SOLANA_XSTOCKS_TOKENS: readonly VerifiedXStockMeta[] = [
  {
    id: 'tslax_usdc',
    symbol: 'TSLAx',
    name: 'Tesla xStock',
    referenceAsset: 'Tesla (TSLA)',
    issuer: 'Backed Finance',
    category: 'Tokenized Stock',
    mint: SOLANA_KNOWN_MINTS.TSLAX,
    poolAddress: '8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.TSLAX],
  },
  {
    id: 'nvdax_usdc',
    symbol: 'NVDAx',
    name: 'NVIDIA xStock',
    referenceAsset: 'NVIDIA (NVDA)',
    issuer: 'Backed Finance',
    category: 'Tokenized Stock',
    mint: SOLANA_KNOWN_MINTS.NVDAX,
    poolAddress: '49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.NVDAX],
  },
  {
    id: 'googlx_usdc',
    symbol: 'GOOGLx',
    name: 'Alphabet xStock',
    referenceAsset: 'Alphabet (GOOGL)',
    issuer: 'Backed Finance',
    category: 'Tokenized Stock',
    mint: SOLANA_KNOWN_MINTS.GOOGLX,
    poolAddress: 'B8YAwjGYk6qidWzGBXMAxP7nYfG8g74EZ3Y4gFSsobRw',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.GOOGLX],
  },
  {
    id: 'aaplx_usdc',
    symbol: 'AAPLx',
    name: 'Apple xStock',
    referenceAsset: 'Apple (AAPL)',
    issuer: 'Backed Finance',
    category: 'Tokenized Stock',
    mint: SOLANA_KNOWN_MINTS.AAPLX,
    poolAddress: 'CKwJZwm7oj3nu4653N1EpDrqXbXAYXoPFiPeEnLouF8y',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.AAPLX],
  },
  {
    id: 'spyx_usdc',
    symbol: 'SPYx',
    name: 'S&P 500 xStock',
    referenceAsset: 'S&P 500 ETF (SPY)',
    issuer: 'Backed Finance',
    category: 'Tokenized ETF',
    mint: SOLANA_KNOWN_MINTS.SPYX,
    poolAddress: '6truu3rZuiB9rKQg4VYC3Dt3QwV7DgwGqXrYUcrvnDDE',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.SPYX],
  },
  {
    id: 'mstrx_usdc',
    symbol: 'MSTRx',
    name: 'MicroStrategy xStock',
    referenceAsset: 'Strategy (MSTR)',
    issuer: 'Backed Finance',
    category: 'Tokenized Stock',
    mint: SOLANA_KNOWN_MINTS.MSTRX,
    poolAddress: '2ngTuP7xA581dqX9uJkGRqxmKuehY3k4SDfPebeoRG2J',
    decimals: 8,
    logoUrl: SOLANA_KNOWN_TOKEN_LOGOS[SOLANA_KNOWN_MINTS.MSTRX],
  },
] as const;

export interface SolanaDemoWalletPreset {
  label: string;
  blurb: string;
  address: string;
}

export const SOLANA_DEMO_WALLET_PRESETS: readonly SolanaDemoWalletPreset[] = [
  {
    label: 'xStocks trader',
    blurb: 'Tesla, Alphabet, Nvidia and Strategy xStocks on Solana',
    address: '4gtnFprfzM2CRtRZeh8BuscNFTKvkvF4Cfzb1uneuAJs',
  },
  {
    label: 'Stocks & stablecoins',
    blurb: 'S&P 500 xStock, USDC, USDY and SOL',
    address: 'E9LBfA9FkqXnNF86WqN4fQJmDNUEevJruvGUJ1tPDA8E',
  },
  {
    label: 'Memecoin whale',
    blurb: 'SOL, RENDER, WIF, BOME and long-tail memecoins',
    address: '6QJzieMYfp7yr3EdrePaQoG3Ghxs2wM98xSLRu8Xh56U',
  },
] as const;

export function getVerifiedXStockMeta(mint: string | null | undefined): VerifiedXStockMeta | null {
  if (!mint) return null;
  const clean = mint.trim();
  return SOLANA_XSTOCKS_TOKENS.find((item) => item.mint === clean) ?? null;
}

export function getKnownSolanaTokenLogo(mint: string | null | undefined): string | null {
  if (!mint) return null;
  return SOLANA_KNOWN_TOKEN_LOGOS[mint.trim()] ?? null;
}

export function resolveSolanaCluster(input?: string | null): SolanaCluster {
  const clean = (input || '').trim().toLowerCase();
  if (clean === 'devnet' || clean === 'solana:devnet') {
    return 'devnet';
  }
  return 'mainnet-beta';
}

const DEFAULT_CLUSTER: SolanaCluster = resolveSolanaCluster(
  readEnv('VITE_SOLANA_CLUSTER') || readEnv('SOLANA_CLUSTER') || 'mainnet-beta',
);

const DEFAULT_USDC_MINT =
  readEnv('VITE_SOLANA_USDC_MINT') ||
  (DEFAULT_CLUSTER === 'devnet'
    ? SOLANA_KNOWN_MINTS.USDC_DEVNET
    : SOLANA_KNOWN_MINTS.USDC_MAINNET);

export const SOLANA_CONFIG = {
  cluster: DEFAULT_CLUSTER,
  privyChainId: SOLANA_PRIVY_CHAIN_IDS[DEFAULT_CLUSTER],
  caip2ChainId: SOLANA_CAIP2_CHAIN_IDS[DEFAULT_CLUSTER],
  rpcUrl:
    readEnv('VITE_SOLANA_RPC_URL') ||
    readEnv('SOLANA_RPC_URL') ||
    SOLANA_RPC_DEFAULTS[DEFAULT_CLUSTER].http,
  wsUrl:
    readEnv('VITE_SOLANA_WS_URL') || SOLANA_RPC_DEFAULTS[DEFAULT_CLUSTER].ws,
  mainnetRpcUrl: SOLANA_RPC_DEFAULTS['mainnet-beta'].http,
  devnetRpcUrl: SOLANA_RPC_DEFAULTS.devnet.http,
  mainnetWsUrl: SOLANA_RPC_DEFAULTS['mainnet-beta'].ws,
  devnetWsUrl: SOLANA_RPC_DEFAULTS.devnet.ws,
  treasuryWallet:
    readEnv('VITE_SOLANA_TREASURY_WALLET') || readEnv('SOLANA_TREASURY_WALLET') || '',
  usdcMint: DEFAULT_USDC_MINT,
  wsolMint: SOLANA_KNOWN_MINTS.WSOL,
  respiteUsdAnchor: DEFAULT_RESPITE_USD_ANCHOR,
} as const;

export const SOLANA_ECOSYSTEM_TOKENS: readonly SolanaTokenMetadata[] = [
  {
    symbol: 'SOL',
    name: 'Solana',
    mint: SOLANA_KNOWN_MINTS.WSOL,
    decimals: 9,
    coingeckoId: 'solana',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    mint: SOLANA_CONFIG.usdcMint,
    decimals: USDC_DECIMALS,
    coingeckoId: 'usd-coin',
  },
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: SOLANA_KNOWN_MINTS.JUP,
    decimals: 6,
    coingeckoId: 'jupiter-exchange-solana',
  },
  {
    symbol: 'BONK',
    name: 'Bonk',
    mint: SOLANA_KNOWN_MINTS.BONK,
    decimals: 5,
    coingeckoId: 'bonk',
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: SOLANA_KNOWN_MINTS.WIF,
    decimals: 6,
    coingeckoId: 'dogwifcoin',
  },
  {
    symbol: 'JTO',
    name: 'Jito',
    mint: SOLANA_KNOWN_MINTS.JTO,
    decimals: 9,
    coingeckoId: 'jito-governance-token',
  },
] as const;

/**
 * Trims a Solana Base58 address while strictly preserving character case.
 */
export function normalizeSolanaAddress(input: string | null | undefined): string {
  return typeof input === 'string' ? input.trim() : '';
}

/**
 * Validates a Solana Base58 public key / mint address (case-preserving, 32 decoded bytes).
 */
export function isValidSolanaAddress(input: string | null | undefined): boolean {
  const trimmed = normalizeSolanaAddress(input);
  if (!SOLANA_PUBKEY_RE.test(trimmed)) return false;
  try {
    return bs58.decode(trimmed).length === 32;
  } catch {
    return false;
  }
}

/**
 * Validates a Solana Base58 transaction signature (case-preserving, 64 decoded bytes).
 */
export function isValidSolanaSignature(input: string | null | undefined): boolean {
  const trimmed = normalizeSolanaAddress(input);
  if (!SOLANA_TX_SIGNATURE_RE.test(trimmed)) return false;
  try {
    return bs58.decode(trimmed).length === 64;
  } catch {
    return false;
  }
}

/**
 * Exact case-sensitive comparison for two Solana Base58 addresses.
 */
export function sameSolanaAddress(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const left = normalizeSolanaAddress(a);
  const right = normalizeSolanaAddress(b);
  return Boolean(left) && Boolean(right) && left === right;
}

/**
 * Formats a Solana Base58 address concisely (`7xKp...9mQz`), preserving case.
 */
export function formatShortSolanaAddress(
  address: string | null | undefined,
  head = 4,
  tail = 4,
): string {
  const trimmed = normalizeSolanaAddress(address);
  if (!trimmed) return '';
  if (trimmed.length <= head + tail + 3) return trimmed;
  return `${trimmed.slice(0, head)}...${trimmed.slice(-tail)}`;
}

export function resolveSolanaRpcUrl(cluster: SolanaCluster = SOLANA_CONFIG.cluster): string {
  if (cluster === SOLANA_CONFIG.cluster) {
    return SOLANA_CONFIG.rpcUrl;
  }
  return SOLANA_RPC_DEFAULTS[cluster].http;
}

export function resolveSolanaWsUrl(cluster: SolanaCluster = SOLANA_CONFIG.cluster): string {
  if (cluster === SOLANA_CONFIG.cluster) {
    return SOLANA_CONFIG.wsUrl;
  }
  return SOLANA_RPC_DEFAULTS[cluster].ws;
}

export function getUsdcMintForCluster(cluster: SolanaCluster = SOLANA_CONFIG.cluster): string {
  if (cluster === SOLANA_CONFIG.cluster) {
    return SOLANA_CONFIG.usdcMint;
  }
  return cluster === 'devnet'
    ? SOLANA_KNOWN_MINTS.USDC_DEVNET
    : SOLANA_KNOWN_MINTS.USDC_MAINNET;
}

function solscanClusterQuery(cluster: SolanaCluster): string {
  return cluster === 'devnet' ? '?cluster=devnet' : '';
}

export function getSolscanTxUrl(
  txSignature: string,
  cluster: SolanaCluster = SOLANA_CONFIG.cluster,
): string {
  const clean = normalizeSolanaAddress(txSignature);
  return `https://solscan.io/tx/${encodeURIComponent(clean)}${solscanClusterQuery(cluster)}`;
}

export function getSolscanAccountUrl(
  walletAddress: string,
  cluster: SolanaCluster = SOLANA_CONFIG.cluster,
): string {
  const clean = normalizeSolanaAddress(walletAddress);
  return `https://solscan.io/account/${encodeURIComponent(clean)}${solscanClusterQuery(cluster)}`;
}

export function getSolscanTokenUrl(
  mintAddress: string,
  cluster: SolanaCluster = SOLANA_CONFIG.cluster,
): string {
  const clean = normalizeSolanaAddress(mintAddress);
  return `https://solscan.io/token/${encodeURIComponent(clean)}${solscanClusterQuery(cluster)}`;
}

export function getSolanaBlinkDialUrl(actionUrl: string): string {
  return `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl}`)}`;
}
