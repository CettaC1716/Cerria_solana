import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bs58 from 'bs58';
import {
  canConfirmPendingTx,
  createPendingWalletTxItem,
  formatPendingTxCountdown,
  formatPendingTxSummary,
  formatSolFromLamports,
  getPendingTxRemainingSeconds,
  isPendingTxExpired,
  partitionPendingWalletTxs,
} from './pendingWalletTxQueue';
import { SOLANA_KNOWN_MINTS } from './solanaConfig';

const ALICE_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 5 + 11) & 0xff));
const BOB_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 19) & 0xff));
const TREASURY_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + 3) & 0xff));

describe('pendingWalletTxQueue (Solana + CoinGecko USD formatting)', () => {
  it('enforces expiry and prevents confirming expired requests', () => {
    const now = 1_700_000_000_000;
    const item = createPendingWalletTxItem({
      id: 'tx-1',
      request: {
        signerAccountId: ALICE_WALLET,
        receiverId: TREASURY_WALLET,
        methodName: 'buy_merchant_item',
        args: { catalog_id: 'cozy_lamp', price: 25 },
      },
      resolve: () => {},
      nowMs: now,
      ttlMs: 60_000,
    });

    assert.equal(isPendingTxExpired(item, now + 30_000), false);
    assert.equal(canConfirmPendingTx(item, now + 30_000), true);
    assert.equal(getPendingTxRemainingSeconds(item, now + 30_000), 30);
    assert.equal(formatPendingTxCountdown(30), '0:30');
    assert.equal(formatPendingTxCountdown(95), '1:35');

    assert.equal(isPendingTxExpired(item, now + 60_000), true);
    assert.equal(canConfirmPendingTx(item, now + 60_000), false);
    assert.equal(getPendingTxRemainingSeconds(item, now + 75_000), 0);
  });

  it('partitions active and expired pending requests', () => {
    const now = 1_700_000_000_000;
    const expiredItem = createPendingWalletTxItem({
      id: 'old',
      request: {
        signerAccountId: ALICE_WALLET,
        receiverId: TREASURY_WALLET,
        methodName: 'transfer_respite',
        args: { receiver_id: BOB_WALLET, amount: '10' },
      },
      resolve: () => {},
      nowMs: now - 130_000,
      ttlMs: 120_000,
    });
    const freshItem = createPendingWalletTxItem({
      id: 'fresh',
      request: {
        signerAccountId: ALICE_WALLET,
        receiverId: TREASURY_WALLET,
        methodName: 'swap_sol_for_respite',
        lamports: '250000000',
        solUsdPrice: 150,
      },
      resolve: () => {},
      nowMs: now - 10_000,
      ttlMs: 120_000,
    });

    const { active, expired } = partitionPendingWalletTxs([expiredItem, freshItem], now);
    assert.deepEqual(
      active.map((i) => i.id),
      ['fresh'],
    );
    assert.deepEqual(
      expired.map((i) => i.id),
      ['old'],
    );
  });

  it('formats plain-English Solana summaries with SOL/USDC/RESPITE, CoinGecko USD estimate, Solscan links, and safety badge', () => {
    assert.equal(formatSolFromLamports('250000000'), '0.25');
    assert.equal(formatSolFromLamports('0'), '0');

    const transferSummary = formatPendingTxSummary({
      signerAccountId: ALICE_WALLET,
      receiverId: TREASURY_WALLET,
      methodName: 'transfer_respite',
      args: { receiver_id: BOB_WALLET, amount: '120' },
      cluster: 'mainnet-beta',
    });
    assert.equal(transferSummary.actionLabel, 'Send RESPITE');
    assert.equal(transferSummary.amountLabel, '120 RESPITE');
    assert.equal(transferSummary.usdEstimateLabel, '≈ $1.20 USD · Live rate by CoinGecko');
    assert.equal(transferSummary.solEstimateLabel, '≈ 0.0080 SOL (1 RESPITE = $0.01)');
    assert.equal(transferSummary.networkLabel, 'Solana Mainnet');
    assert.equal(
      transferSummary.recipientExplorerUrl,
      `https://solscan.io/account/${BOB_WALLET}`,
    );
    assert.equal(transferSummary.feeNote, 'Solana network fee: < $0.001 (~0.000005 SOL)');

    const solSwapSummary = formatPendingTxSummary({
      signerAccountId: ALICE_WALLET,
      receiverId: TREASURY_WALLET,
      methodName: 'swap_sol_for_respite',
      lamports: '250000000',
      solUsdPrice: 160,
      cluster: 'devnet',
    });
    assert.equal(solSwapSummary.actionLabel, 'Exchange SOL for RESPITE');
    assert.equal(solSwapSummary.amountLabel, '0.25 SOL');
    assert.equal(solSwapSummary.usdEstimateLabel, '≈ $40.00 USD · Live rate by CoinGecko');
    assert.equal(
      solSwapSummary.recipientExplorerUrl,
      `https://solscan.io/account/${TREASURY_WALLET}?cluster=devnet`,
    );

    const jupiterSummary = formatPendingTxSummary({
      signerAccountId: ALICE_WALLET,
      receiverId: TREASURY_WALLET,
      methodName: 'swap_jupiter',
      tokenAmountUi: 10,
      tokenSymbol: 'USDC',
      tokenMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
      safetyVerdict: 'healthy',
      safetyNote: 'Supply locked · Easy to trade',
      cluster: 'mainnet-beta',
    });
    assert.equal(jupiterSummary.actionLabel, 'Swap Solana Tokens (Jupiter)');
    assert.equal(jupiterSummary.amountLabel, '10 USDC');
    assert.equal(jupiterSummary.usdEstimateLabel, '≈ $10.00 USD · Live rate by CoinGecko');
    assert.equal(
      jupiterSummary.tokenExplorerUrl,
      `https://solscan.io/token/${SOLANA_KNOWN_MINTS.USDC_MAINNET}`,
    );
    assert.equal(jupiterSummary.safetyVerdict, 'healthy');
    assert.equal(jupiterSummary.safetyNote, 'Supply locked · Easy to trade');

    const rawUnitRespiteSummary = formatPendingTxSummary({
      signerAccountId: ALICE_WALLET,
      receiverId: TREASURY_WALLET,
      methodName: 'transfer_respite',
      args: { receiver_id: BOB_WALLET, amount: '1000000000' },
    });
    assert.equal(rawUnitRespiteSummary.amountLabel, '10 RESPITE');
    assert.equal(
      rawUnitRespiteSummary.detailRows.some(([k]) => k === 'Amount'),
      false,
      'must not duplicate raw base-unit amount row in Wallet Review',
    );
  });
});
