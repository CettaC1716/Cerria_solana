/**
 * Shared Solana domain types for Cerria.
 * Kept free of browser/Three.js dependencies so both frontend modules and
 * pure unit tests can import them cleanly.
 */

export type SolanaCluster = 'mainnet-beta' | 'devnet';

export type SolanaPrivyChainId = 'solana:mainnet' | 'solana:devnet';

export type SolanaCaip2ChainId =
  | 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
  | 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';

export type SolanaWalletAuthMode = 'privy_google_solana' | 'solana_wallet' | 'guest';

export type SolanaWalletSource =
  | 'privy_embedded'
  | 'external_wallet_standard'
  | 'read_only';

export type SolanaPaymentAsset = 'RESPITE' | 'SOL' | 'USDC' | 'SPL';

export interface SolanaTokenMetadata {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  coingeckoId?: string;
  logoUri?: string;
}

export interface SolanaWalletBalances {
  sol: number;
  usdc: number;
  lamports: bigint;
  usdcMicro: bigint;
  splBalances?: Record<string, number>;
  updatedAtMs: number;
}

export interface SolanaSessionAuth {
  walletAddress: string;
  sessionToken: string;
  expiresAtIso: string;
  verifiedAtIso: string;
  authMode: SolanaWalletAuthMode;
}

export interface SolanaTxVerificationResult {
  ok: boolean;
  txSignature: string;
  signer?: string;
  recipient?: string;
  amountUi?: number;
  amountUsd?: number;
  currency?: 'SOL' | 'USDC' | 'SPL';
  memo?: string;
  explorerUrl?: string;
  error?: string;
}

export interface SolanaCollectibleOwnershipEntry {
  fromWallet: string;
  toWallet: string;
  txSignature: string;
  timestampIso: string;
  settledPayoutRespite: number;
  transferredTreasuryRespite: number;
}

export interface SolanaCitizenPassLedger {
  tokenId: string;
  ownerWalletAddress: string;
  embeddedWalletAddress: string;
  cluster: SolanaCluster;
  treasuryRespite: number;
  totalEarnedRespite: number;
  totalPaidOutRespite: number;
  pendingPayoutRespite: number;
  lastTransferTxSignature: string;
  ownershipHistory: SolanaCollectibleOwnershipEntry[];
}

export interface JupiterQuoteSummary {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string;
  slippageBps: number;
  swapMode?: 'ExactIn' | 'ExactOut';
  rawQuote: Record<string, unknown>;
}
