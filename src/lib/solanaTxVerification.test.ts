import assert from 'node:assert/strict';
import test from 'node:test';
import bs58 from 'bs58';
import {
  CANONICAL_MIN_RESPITE_PRICE_BY_SKU,
  SPL_MEMO_PROGRAM_IDS,
  SPL_TOKEN_PROGRAM_IDS,
  SYSTEM_PROGRAM_ID,
  evaluateSolanaPaymentRpcResult,
  evaluateSolanaTxReplay,
  extractSolanaTxMemos,
  isValidSolanaTxSignature,
  resolveRequiredRespiteAmount,
  resolveRequiredSolLamportsForUsd,
  resolveRequiredUsdcMicroForRespite,
  type SolanaRpcTransactionResult,
} from './solanaTxVerification';
import { LAMPORTS_PER_SOL, SOLANA_KNOWN_MINTS } from './solanaConfig';

const BUYER_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 7) & 0xff));
const TREASURY_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 17 + 13) & 0xff));
const SECONDARY_TREASURY = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 29 + 3) & 0xff));
const ATTACKER_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 23 + 19) & 0xff));
const TREASURY_ATA = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 31 + 5) & 0xff));
const FAKE_MINT = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 37 + 9) & 0xff));
const VALID_SIG = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 13 + 5) & 0xff));

function makeSolTx(params?: {
  signer?: string;
  recipient?: string;
  lamports?: number;
  postRecipientDelta?: number;
  memo?: string;
  err?: unknown;
}): SolanaRpcTransactionResult {
  const signer = params?.signer ?? BUYER_WALLET;
  const recipient = params?.recipient ?? TREASURY_WALLET;
  const lamports = params?.lamports ?? 100_000_000;
  const delta = params?.postRecipientDelta ?? lamports;
  const memoProgramId = Array.from(SPL_MEMO_PROGRAM_IDS)[0];

  return {
    slot: 320_000_001,
    version: 0,
    transaction: {
      signatures: [VALID_SIG],
      message: {
        accountKeys: [
          { pubkey: signer, signer: true, writable: true },
          { pubkey: recipient, signer: false, writable: true },
        ],
        instructions: [
          {
            program: 'system',
            programId: SYSTEM_PROGRAM_ID,
            parsed: {
              type: 'transfer',
              info: { source: signer, destination: recipient, lamports },
            },
          },
          ...(params?.memo
            ? [{ program: 'spl-memo', programId: memoProgramId, parsed: params.memo }]
            : []),
        ],
      },
    },
    meta: {
      err: params?.err ?? null,
      fee: 5000,
      preBalances: [500_000_000, 100_000_000],
      postBalances: [500_000_000 - lamports - 5000, 100_000_000 + delta],
    },
  };
}

function makeSplTx(params?: {
  signer?: string;
  owner?: string;
  mint?: string;
  amountMicro?: number;
  postDeltaMicro?: number;
  type?: 'transfer' | 'transferChecked';
  inInner?: boolean;
  memo?: string;
  err?: unknown;
}): SolanaRpcTransactionResult {
  const signer = params?.signer ?? BUYER_WALLET;
  const owner = params?.owner ?? TREASURY_WALLET;
  const mint = params?.mint ?? SOLANA_KNOWN_MINTS.USDC_MAINNET;
  const amountMicro = params?.amountMicro ?? 5_000_000;
  const deltaMicro = params?.postDeltaMicro ?? amountMicro;
  const ixType = params?.type ?? 'transferChecked';
  const splProgramId = Array.from(SPL_TOKEN_PROGRAM_IDS)[0];
  const memoProgramId = Array.from(SPL_MEMO_PROGRAM_IDS)[0];

  const ix =
    ixType === 'transferChecked'
      ? {
          program: 'spl-token',
          programId: splProgramId,
          parsed: {
            type: 'transferChecked',
            info: {
              authority: signer,
              destination: TREASURY_ATA,
              mint,
              tokenAmount: {
                amount: String(amountMicro),
                decimals: 6,
                uiAmount: amountMicro / 1_000_000,
              },
            },
          },
        }
      : {
          program: 'spl-token',
          programId: splProgramId,
          parsed: {
            type: 'transfer',
            info: {
              authority: signer,
              destination: TREASURY_ATA,
              amount: String(amountMicro),
            },
          },
        };

  return {
    slot: 320_000_002,
    version: 0,
    transaction: {
      signatures: [VALID_SIG],
      message: {
        accountKeys: [
          { pubkey: signer, signer: true, writable: true },
          { pubkey: TREASURY_ATA, signer: false, writable: true },
        ],
        instructions: [
          ...(params?.inInner ? [] : [ix]),
          ...(params?.memo
            ? [{ program: 'spl-memo', programId: memoProgramId, parsed: params.memo }]
            : []),
        ],
      },
    },
    meta: {
      err: params?.err ?? null,
      preTokenBalances: [
        {
          accountIndex: 1,
          mint,
          owner,
          uiTokenAmount: { amount: '1000000', decimals: 6 },
        },
      ],
      postTokenBalances: [
        {
          accountIndex: 1,
          mint,
          owner,
          uiTokenAmount: { amount: String(1_000_000 + deltaMicro), decimals: 6 },
        },
      ],
      innerInstructions: params?.inInner ? [{ index: 0, instructions: [ix] }] : [],
    },
  };
}

test('validates 64-byte Base58 Solana transaction signatures strictly', () => {
  assert.equal(isValidSolanaTxSignature(VALID_SIG), true);
  assert.equal(isValidSolanaTxSignature(BUYER_WALLET), false);
  assert.equal(isValidSolanaTxSignature('bad-sig-0OIl'), false);
  assert.equal(isValidSolanaTxSignature(''), false);
});

test('enforces canonical SKU RESPITE minimums and computes USDC/SOL requirements', () => {
  assert.equal(CANONICAL_MIN_RESPITE_PRICE_BY_SKU.electric_scooter_bike, 85);
  assert.equal(
    resolveRequiredRespiteAmount({
      skuId: 'spring_courtyard_villa',
      quantity: 1,
      claimedRespite: 5,
    }),
    180,
  );
  assert.equal(
    resolveRequiredRespiteAmount({
      skuId: 'electric_scooter_bike',
      quantity: 2,
      claimedRespite: 100,
    }),
    170,
  );
  assert.equal(resolveRequiredUsdcMicroForRespite(100, 0.05), 5_000_000n);
  assert.equal(
    resolveRequiredSolLamportsForUsd(15, 150, 0),
    BigInt(Math.floor(0.1 * LAMPORTS_PER_SOL)),
  );
});

test('accepts verified SOL payment to authorized treasury and returns Solscan URL', () => {
  const tx = makeSolTx({ lamports: 100_000_000, memo: 'cerria:order-881' });
  assert.deepEqual(extractSolanaTxMemos(tx), ['cerria:order-881']);

  const res = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: tx,
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET, SECONDARY_TREASURY],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 100_000_000n,
    expectedOrderId: 'order-881',
    cluster: 'devnet',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.currency, 'SOL');
    assert.equal(res.recipient, TREASURY_WALLET);
    assert.equal(res.paidBaseUnits, '100000000');
    assert.equal(res.paidUiAmount, 0.1);
    assert.equal(res.explorerUrl, `https://solscan.io/tx/${VALID_SIG}?cluster=devnet`);
  }
});

test('accepts USDC transfer and Jupiter inner transferChecked payments', () => {
  const direct = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSplTx({ type: 'transfer', amountMicro: 5_000_000 }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 5_000_000n,
    cluster: 'mainnet-beta',
  });
  assert.equal(direct.ok, true);

  const routed = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSplTx({
      type: 'transferChecked',
      inInner: true,
      owner: SECONDARY_TREASURY,
      amountMicro: 9_000_000,
      memo: 'jup:order-villa-1',
    }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET, SECONDARY_TREASURY],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 9_000_000n,
    expectedOrderId: 'order-villa-1',
    cluster: 'mainnet-beta',
  });
  assert.equal(routed.ok, true);
  if (routed.ok) {
    assert.equal(routed.recipient, SECONDARY_TREASURY);
    assert.equal(routed.paidUiAmount, 9);
    assert.equal(routed.explorerUrl, `https://solscan.io/tx/${VALID_SIG}`);
  }
});

test('blocks silent balance-delta spoofing, signer spoofing, alt-wallet diversion, fake mints, and failed txs', () => {
  const balanceSpoof = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSplTx({ amountMicro: 5_000_000, postDeltaMicro: 0 }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 5_000_000n,
  });
  assert.equal(balanceSpoof.ok, false);
  if (!balanceSpoof.ok) assert.equal(balanceSpoof.code, 'underpaid');

  const wrongCaseBuyer = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSolTx({ signer: BUYER_WALLET }),
    buyerWallet: BUYER_WALLET.toLowerCase(),
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 100_000_000n,
  });
  assert.equal(wrongCaseBuyer.ok, false);

  const diverted = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSplTx({ owner: ATTACKER_WALLET }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 5_000_000n,
  });
  assert.equal(diverted.ok, false);
  if (!diverted.ok) assert.equal(diverted.code, 'unauthorized_recipient');

  const fakeMint = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSplTx({ mint: FAKE_MINT }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 5_000_000n,
  });
  assert.equal(fakeMint.ok, false);
  if (!fakeMint.ok) assert.equal(fakeMint.code, 'mint_mismatch');

  const failedTx = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_SIG,
    txResult: makeSolTx({ err: 'InsufficientFundsForRent' }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 1n,
  });
  assert.equal(failedTx.ok, false);
  if (!failedTx.ok) assert.equal(failedTx.code, 'tx_failed');
});

test('enforces case-sensitive Base58 anti-replay checks across wallets and orders', () => {
  assert.equal(evaluateSolanaTxReplay([], BUYER_WALLET, 'electric_scooter_bike').status, 'fresh');

  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_SIG }],
      BUYER_WALLET,
      'electric_scooter_bike',
    ).status,
    'idempotent_same_order',
  );

  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_SIG }],
      BUYER_WALLET.toLowerCase(),
      'electric_scooter_bike',
    ).status,
    'replay_blocked',
  );

  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_SIG }],
      ATTACKER_WALLET,
      'electric_scooter_bike',
    ).status,
    'replay_blocked',
  );
});
