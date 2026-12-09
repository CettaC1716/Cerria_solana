import assert from 'node:assert/strict';
import test from 'node:test';
import bs58 from 'bs58';
import { getTransactionDecoder } from '@solana/kit';
import {
  SOLANA_MARK_DATA_URI,
  SOLANA_MARK_SVG,
  SOLANA_WORDMARK_DATA_URI,
  SOLANA_WORDMARK_SVG,
} from '../assets/solanaBrandAssets';
import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  SOLANA_KNOWN_MINTS,
  buildCerriaOnChainMemo,
  buildSolanaSignInMessage,
  buildSolanaTransferAndMemoTx,
  classifyExternalSolanaWalletError,
  clearSolanaBlockhashCache,
  compileSolanaTransferAndMemoTx,
  computeRespitePerSol,
  fetchSolanaLatestBlockhash,
  formatShortSolanaAddress,
  getSolscanAccountUrl,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  isValidSolanaAddress,
  normalizeSolanaAddress,
  parseSolanaTokenAccountsResponse,
  prewarmSolanaBlockhash,
  respiteToLamports,
  respiteToSol,
  respiteToUsd,
  sameSolanaAddress,
  signAndSendTransactionWithExternalSolanaWallet,
  solToLamports,
} from './solanaClient';
import { handleVerifyTx } from '../../api/solana';
import { buildNpcSystemInstruction } from '../../api/npc-agent';
import {
  buildCerriaBlinkActionUrl,
  buildCerriaBlinkShareUrl,
  buildSolanaBlinkUrl,
  buildSolanaPayQrDataUri,
  buildSolanaPaySolUrl,
  buildSolanaPayTransferUrl,
  buildSolanaPayUsdcUrl,
  encodeQrMatrix,
  formatSolanaPayAmount,
  parseSolanaPayUrl,
  renderSolanaPayQrSvg,
} from './solanaPay';
import {
  SPL_MEMO_PROGRAM_IDS,
  evaluateSolanaPaymentRpcResult,
  evaluateSolanaTxReplay,
  extractSolanaTxMemos,
  isValidSolanaTxSignature,
  resolveRequiredRespiteAmount,
  resolveRequiredSolLamportsForUsd,
  resolveRequiredUsdcMicroForRespite,
  type SolanaRpcTransactionResult,
} from './solanaTxVerification';

// Deterministic valid 32-byte Base58 addresses & 64-byte Base58 signatures for tests
const BUYER_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 11) & 0xff));
const TREASURY_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + 3) & 0xff));
const ATTACKER_WALLET = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 19 + 5) & 0xff));
const REFERENCE_KEY_1 = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 3 + 29) & 0xff));
const REFERENCE_KEY_2 = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 5 + 41) & 0xff));
const TREASURY_USDC_ATA = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 17) & 0xff));
const FAKE_MINT = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 23 + 9) & 0xff));
const VALID_TX_SIG = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 9 + 1) & 0xff));

// ============================================================================
// 1. solanaClient.ts pure helpers
// ============================================================================

test('Base58 address validation and comparison strictly preserve character case', () => {
  assert.equal(isValidSolanaAddress(BUYER_WALLET), true);
  assert.equal(isValidSolanaAddress(`  ${BUYER_WALLET}  `), true);
  assert.equal(normalizeSolanaAddress(`  ${BUYER_WALLET}  `), BUYER_WALLET);

  // Lowercasing a mixed-case Solana Base58 address corrupts it and must NOT match
  const lowercased = BUYER_WALLET.toLowerCase();
  assert.notEqual(lowercased, BUYER_WALLET);
  assert.equal(sameSolanaAddress(BUYER_WALLET, BUYER_WALLET), true);
  assert.equal(sameSolanaAddress(BUYER_WALLET, lowercased), false);

  // Reject invalid Base58 chars (0, O, I, l) and dotted domain handles
  assert.equal(isValidSolanaAddress('alice.invalid.wallet'), false);
  assert.equal(isValidSolanaAddress('0OIl1111111111111111111111111111111111111111'), false);
  assert.equal(isValidSolanaAddress('short'), false);
});

test('formatShortSolanaAddress preserves exact Base58 casing', () => {
  const short = formatShortSolanaAddress(SOLANA_KNOWN_MINTS.USDC_MAINNET, 4, 4);
  assert.equal(short, 'EPjF...Dt1v');
  assert.equal(formatShortSolanaAddress(''), '');
  assert.equal(formatShortSolanaAddress('1234567890', 4, 4), '1234567890');
});

test('Solscan explorer URLs build accurately for mainnet-beta and devnet', () => {
  assert.equal(
    getSolscanTxUrl(VALID_TX_SIG, 'mainnet-beta'),
    `https://solscan.io/tx/${VALID_TX_SIG}`,
  );
  assert.equal(
    getSolscanTxUrl(VALID_TX_SIG, 'devnet'),
    `https://solscan.io/tx/${VALID_TX_SIG}?cluster=devnet`,
  );
  assert.equal(
    getSolscanAccountUrl(BUYER_WALLET, 'mainnet-beta'),
    `https://solscan.io/account/${BUYER_WALLET}`,
  );
  assert.equal(
    getSolscanAccountUrl(BUYER_WALLET, 'devnet'),
    `https://solscan.io/account/${BUYER_WALLET}?cluster=devnet`,
  );
  assert.equal(
    getSolscanTokenUrl(SOLANA_KNOWN_MINTS.USDC_MAINNET, 'mainnet-beta'),
    `https://solscan.io/token/${SOLANA_KNOWN_MINTS.USDC_MAINNET}`,
  );
  assert.equal(
    getSolscanTokenUrl(SOLANA_KNOWN_MINTS.USDC_DEVNET, 'devnet'),
    `https://solscan.io/token/${SOLANA_KNOWN_MINTS.USDC_DEVNET}?cluster=devnet`,
  );
});

test('buildSolanaSignInMessage builds canonical SIWS message preserving exact address case', () => {
  const msg = buildSolanaSignInMessage({
    walletAddress: BUYER_WALLET,
    nonce: '0123456789abcdef0123456789abcdef',
    issuedAtIso: '2026-12-06T00:00:00.000Z',
    expiresAtIso: '2026-12-06T00:05:00.000Z',
  });
  assert.ok(msg.includes('cerria.app wants you to sign in with your Solana account:'));
  assert.ok(msg.includes(BUYER_WALLET));
  assert.ok(msg.includes('Nonce: 0123456789abcdef0123456789abcdef'));
  assert.throws(() =>
    buildSolanaSignInMessage({
      walletAddress: 'invalid.wallet.addr',
      nonce: 'abc',
      issuedAtIso: '2026-12-06T00:00:00.000Z',
      expiresAtIso: '2026-12-06T00:05:00.000Z',
    }),
  );
});

test('parseSolanaTokenAccountsResponse sums multiple SPL token accounts and extracts USDC micro-units', () => {
  const parsed = parseSolanaTokenAccountsResponse(
    [
      {
        account: {
          data: {
            parsed: {
              info: {
                mint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
                tokenAmount: { amount: '2500000', decimals: 6, uiAmountString: '2.5' },
              },
            },
          },
        },
      },
      {
        account: {
          data: {
            parsed: {
              info: {
                mint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
                tokenAmount: { amount: '1250000', decimals: 6, uiAmountString: '1.25' },
              },
            },
          },
        },
      },
      {
        account: {
          data: {
            parsed: {
              info: {
                mint: SOLANA_KNOWN_MINTS.BONK,
                tokenAmount: { amount: '50000000000', decimals: 5, uiAmountString: '500000' },
              },
            },
          },
        },
      },
    ],
    SOLANA_KNOWN_MINTS.USDC_MAINNET,
  );

  assert.equal(parsed.usdcMicro, 3_750_000n);
  assert.equal(parsed.usdc, 3.75);
  assert.equal(parsed.splBalances[SOLANA_KNOWN_MINTS.USDC_MAINNET], 3.75);
  assert.equal(parsed.splBalances[SOLANA_KNOWN_MINTS.BONK], 500_000);
});

// ============================================================================
// 2. solanaPay.ts — Solana Pay URIs, Blinks & SVG QR generator
// ============================================================================

test('Solana Pay URI builder formats SOL and USDC SPL transfer requests and round-trips cleanly', () => {
  assert.equal(formatSolanaPayAmount(2.5), '2.5');
  assert.equal(formatSolanaPayAmount('0.000500000'), '0.0005');
  assert.throws(() => formatSolanaPayAmount(0));
  assert.throws(() => formatSolanaPayAmount(-1));

  const usdcUri = buildSolanaPayUsdcUrl({
    recipient: TREASURY_WALLET,
    amountUsdc: 2.5,
    reference: [REFERENCE_KEY_1, REFERENCE_KEY_2],
    label: 'Cerria Plaza Shop',
    message: 'Electric Scooter Bike',
    memo: 'order:scooter-001',
    cluster: 'mainnet-beta',
  });

  assert.ok(usdcUri.startsWith(`solana:${TREASURY_WALLET}?`));
  assert.ok(usdcUri.includes('amount=2.5'));
  assert.ok(usdcUri.includes(`spl-token=${SOLANA_KNOWN_MINTS.USDC_MAINNET}`));
  assert.ok(usdcUri.includes(`reference=${REFERENCE_KEY_1}`));
  assert.ok(usdcUri.includes(`reference=${REFERENCE_KEY_2}`));

  const parsed = parseSolanaPayUrl(usdcUri);
  assert.equal(parsed.recipient, TREASURY_WALLET);
  assert.equal(parsed.amount, '2.5');
  assert.equal(parsed.splToken, SOLANA_KNOWN_MINTS.USDC_MAINNET);
  assert.deepEqual(parsed.references, [REFERENCE_KEY_1, REFERENCE_KEY_2]);
  assert.equal(parsed.label, 'Cerria Plaza Shop');
  assert.equal(parsed.message, 'Electric Scooter Bike');
  assert.equal(parsed.memo, 'order:scooter-001');

  const solUri = buildSolanaPaySolUrl({
    recipient: TREASURY_WALLET,
    amountSol: 0.05,
    memo: 'starter-pass',
  });
  const parsedSol = parseSolanaPayUrl(solUri);
  assert.equal(parsedSol.recipient, TREASURY_WALLET);
  assert.equal(parsedSol.amount, '0.05');
  assert.equal(parsedSol.splToken, undefined);
  assert.equal(parsedSol.memo, 'starter-pass');

  assert.throws(() =>
    buildSolanaPayTransferUrl({ recipient: 'not-a-solana-address', amount: 1 }),
  );
  assert.throws(() =>
    buildSolanaPayTransferUrl({ recipient: TREASURY_WALLET, splToken: 'bad-mint', amount: 1 }),
  );
});

test('Solana Blink URL builder generates valid dial.to Action URLs', () => {
  const actionUrl = buildCerriaBlinkActionUrl({
    origin: 'https://cerria.app/',
    kind: 'listing',
    query: { sku: 'atelier_noir_set', priceUsd: 3.25 },
  });
  assert.equal(
    actionUrl,
    'https://cerria.app/api/actions/listing?sku=atelier_noir_set&priceUsd=3.25',
  );

  const blinkUrl = buildCerriaBlinkShareUrl({
    origin: 'https://cerria.app',
    kind: 'pay',
    query: { orderId: 'ord-42', amountUsdc: 5 },
  });
  assert.ok(blinkUrl.startsWith('https://dial.to/?action=solana-action%3A'));
  assert.ok(decodeURIComponent(blinkUrl).includes('solana-action:https://cerria.app/api/actions/pay?'));

  assert.throws(() => buildSolanaBlinkUrl('/relative/path'));
});

test('Pure TypeScript QR code encoder generates deterministic matrix and inline SVG for Solana Pay URIs', () => {
  const uri = buildSolanaPayUsdcUrl({
    recipient: TREASURY_WALLET,
    amountUsdc: 2.5,
    memo: 'cerria-qr-test',
    cluster: 'mainnet-beta',
  });

  const matrix = encodeQrMatrix(uri);
  assert.ok(matrix.version >= 1 && matrix.version <= 10);
  assert.equal(matrix.size, 21 + (matrix.version - 1) * 4);
  assert.equal(matrix.modules.length, matrix.size);
  // Top-left finder pattern center (3,3) and outer corner (0,0) must be dark
  assert.equal(matrix.modules[0][0], true);
  assert.equal(matrix.modules[3][3], true);
  // Top-left finder white ring (1,1) must be light
  assert.equal(matrix.modules[1][1], false);

  const svg = renderSolanaPayQrSvg(uri, { sizePx: 200 });
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('width="200"'));
  assert.ok(svg.includes('<path d="M'));

  const dataUri = buildSolanaPayQrDataUri(uri);
  assert.ok(dataUri.startsWith('data:image/svg+xml;utf8,'));
});

// ============================================================================
// 3. solanaTxVerification.ts — Signature validation, RPC checks & Anti-replay
// ============================================================================

test('isValidSolanaTxSignature enforces 64-byte Base58 signatures', () => {
  assert.equal(isValidSolanaTxSignature(VALID_TX_SIG), true);
  assert.equal(isValidSolanaTxSignature(` ${VALID_TX_SIG} `), true);
  // 32-byte pubkey is NOT a 64-byte tx signature
  assert.equal(isValidSolanaTxSignature(BUYER_WALLET), false);
  // Invalid Base58 characters
  assert.equal(isValidSolanaTxSignature('0'.repeat(88)), false);
  assert.equal(isValidSolanaTxSignature(''), false);
});

test('Price floor helpers enforce canonical SKU minimums and USD/SOL conversions', () => {
  assert.equal(
    resolveRequiredRespiteAmount({ skuId: 'electric_scooter_bike', quantity: 1, claimedRespite: 1 }),
    85,
  );
  assert.equal(resolveRequiredUsdcMicroForRespite(50, 0.05), 2_500_000n);
  assert.equal(resolveRequiredUsdcMicroForRespite(100), 1_000_000n); // default $0.01/RESPITE -> 100 RESPITE = $1.00 USDC
  const lamports = resolveRequiredSolLamportsForUsd(15, 150, 0);
  assert.equal(lamports, BigInt(0.1 * LAMPORTS_PER_SOL));
});

function makeSolPaymentTx(overrides?: {
  signer?: string;
  recipient?: string;
  lamports?: number;
  err?: unknown;
  memo?: string;
}): SolanaRpcTransactionResult {
  const signer = overrides?.signer ?? BUYER_WALLET;
  const recipient = overrides?.recipient ?? TREASURY_WALLET;
  const lamports = overrides?.lamports ?? 50_000_000; // 0.05 SOL
  const memoProgram = Array.from(SPL_MEMO_PROGRAM_IDS)[0];

  return {
    slot: 310_000_000,
    version: 0,
    transaction: {
      signatures: [VALID_TX_SIG],
      message: {
        accountKeys: [
          { pubkey: signer, signer: true, writable: true },
          { pubkey: recipient, signer: false, writable: true },
        ],
        instructions: [
          {
            program: 'system',
            programId: '11111111111111111111111111111111',
            parsed: {
              type: 'transfer',
              info: { source: signer, destination: recipient, lamports },
            },
          },
          ...(overrides?.memo
            ? [{ program: 'spl-memo', programId: memoProgram, parsed: overrides.memo }]
            : []),
        ],
      },
    },
    meta: {
      err: overrides?.err ?? null,
      fee: 5000,
      preBalances: [200_000_000, 100_000_000],
      postBalances: [200_000_000 - lamports - 5000, 100_000_000 + lamports],
    },
  };
}

function makeUsdcPaymentTx(overrides?: {
  signer?: string;
  recipientOwner?: string;
  mint?: string;
  microUsdc?: number;
  inInnerInstruction?: boolean;
  memo?: string;
  err?: unknown;
}): SolanaRpcTransactionResult {
  const signer = overrides?.signer ?? BUYER_WALLET;
  const recipientOwner = overrides?.recipientOwner ?? TREASURY_WALLET;
  const mint = overrides?.mint ?? SOLANA_KNOWN_MINTS.USDC_MAINNET;
  const microUsdc = overrides?.microUsdc ?? 2_500_000;
  const memoProgram = Array.from(SPL_MEMO_PROGRAM_IDS)[0];

  const transferIx = {
    program: 'spl-token',
    programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    parsed: {
      type: 'transferChecked',
      info: {
        authority: signer,
        destination: TREASURY_USDC_ATA,
        mint,
        tokenAmount: {
          amount: String(microUsdc),
          decimals: 6,
          uiAmount: microUsdc / 1_000_000,
        },
      },
    },
  };

  return {
    slot: 310_000_123,
    version: 0,
    transaction: {
      signatures: [VALID_TX_SIG],
      message: {
        accountKeys: [
          { pubkey: signer, signer: true, writable: true },
          { pubkey: TREASURY_USDC_ATA, signer: false, writable: true },
        ],
        instructions: [
          ...(overrides?.inInnerInstruction ? [] : [transferIx]),
          ...(overrides?.memo
            ? [{ program: 'spl-memo', programId: memoProgram, parsed: overrides.memo }]
            : []),
        ],
      },
    },
    meta: {
      err: overrides?.err ?? null,
      preTokenBalances: [
        {
          accountIndex: 1,
          mint,
          owner: recipientOwner,
          uiTokenAmount: { amount: '1000000', decimals: 6 },
        },
      ],
      postTokenBalances: [
        {
          accountIndex: 1,
          mint,
          owner: recipientOwner,
          uiTokenAmount: { amount: String(1_000_000 + microUsdc), decimals: 6 },
        },
      ],
      innerInstructions: overrides?.inInnerInstruction
        ? [{ index: 0, instructions: [transferIx] }]
        : [],
    },
  };
}

test('evaluateSolanaPaymentRpcResult accepts valid SOL payment and extracts memo', () => {
  const tx = makeSolPaymentTx({ lamports: 50_000_000, memo: 'order:pass-77' });
  assert.deepEqual(extractSolanaTxMemos(tx), ['order:pass-77']);

  const res = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: tx,
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 50_000_000n,
    expectedOrderId: 'order:pass-77',
    cluster: 'mainnet-beta',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.currency, 'SOL');
    assert.equal(res.signer, BUYER_WALLET);
    assert.equal(res.recipient, TREASURY_WALLET);
    assert.equal(res.paidBaseUnits, '50000000');
    assert.equal(res.paidUiAmount, 0.05);
    assert.equal(res.memo, 'order:pass-77');
    assert.equal(res.explorerUrl, `https://solscan.io/tx/${VALID_TX_SIG}`);
  }
});

test('evaluateSolanaPaymentRpcResult accepts USDC transferChecked inside Jupiter innerInstructions', () => {
  const tx = makeUsdcPaymentTx({
    microUsdc: 4_250_000,
    inInnerInstruction: true,
    memo: 'cerria:order-scooter-99',
  });

  const res = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: tx,
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 4_250_000n,
    expectedOrderId: 'order-scooter-99',
    cluster: 'mainnet-beta',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.currency, 'USDC');
    assert.equal(res.mint, SOLANA_KNOWN_MINTS.USDC_MAINNET);
    assert.equal(res.recipient, TREASURY_WALLET);
    assert.equal(res.paidBaseUnits, '4250000');
    assert.equal(res.paidUiAmount, 4.25);
  }
});

test('evaluateSolanaPaymentRpcResult blocks failed tx, signer spoofing, alt-wallet diversion, fake mint, underpayment, and memo mismatch', () => {
  // Failed tx
  const failed = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeSolPaymentTx({ err: { InstructionError: [0, 'Custom'] } }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 10_000n,
  });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.code, 'tx_failed');

  // Signer spoofing
  const spoofedSigner = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeSolPaymentTx({ signer: ATTACKER_WALLET }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'SOL',
    requiredBaseUnits: 10_000n,
  });
  assert.equal(spoofedSigner.ok, false);
  if (!spoofedSigner.ok) assert.equal(spoofedSigner.code, 'signer_mismatch');

  // Diverted recipient
  const diverted = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeUsdcPaymentTx({ recipientOwner: ATTACKER_WALLET }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 2_500_000n,
  });
  assert.equal(diverted.ok, false);
  if (!diverted.ok) assert.equal(diverted.code, 'unauthorized_recipient');

  // Fake SPL mint spoofing
  const fakeMint = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeUsdcPaymentTx({ mint: FAKE_MINT }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 2_500_000n,
  });
  assert.equal(fakeMint.ok, false);
  if (!fakeMint.ok) assert.equal(fakeMint.code, 'mint_mismatch');

  // Underpayment
  const underpaid = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeUsdcPaymentTx({ microUsdc: 1_000_000 }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 2_500_000n,
  });
  assert.equal(underpaid.ok, false);
  if (!underpaid.ok) assert.equal(underpaid.code, 'underpaid');

  // Memo mismatch
  const badMemo = evaluateSolanaPaymentRpcResult({
    txSignature: VALID_TX_SIG,
    txResult: makeUsdcPaymentTx({ memo: 'other-order-123' }),
    buyerWallet: BUYER_WALLET,
    authorizedRecipients: [TREASURY_WALLET],
    expectedCurrency: 'USDC',
    expectedMint: SOLANA_KNOWN_MINTS.USDC_MAINNET,
    requiredBaseUnits: 2_500_000n,
    expectedOrderId: 'order-999',
  });
  assert.equal(badMemo.ok, false);
  if (!badMemo.ok) assert.equal(badMemo.code, 'memo_mismatch');
});

test('evaluateSolanaTxReplay enforces case-sensitive Base58 anti-replay protection', () => {
  assert.equal(evaluateSolanaTxReplay([], BUYER_WALLET, 'electric_scooter_bike').status, 'fresh');

  // Same wallet (exact Base58 case) & same order -> idempotent
  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_TX_SIG }],
      BUYER_WALLET,
      'electric_scooter_bike',
    ).status,
    'idempotent_same_order',
  );

  // Different wallet -> replay blocked
  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_TX_SIG }],
      ATTACKER_WALLET,
      'electric_scooter_bike',
    ).status,
    'replay_blocked',
  );

  // Lowercased wallet string must NOT match mixed-case Base58 wallet -> replay blocked
  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'electric_scooter_bike', tx_signature: VALID_TX_SIG }],
      BUYER_WALLET.toLowerCase(),
      'electric_scooter_bike',
    ).status,
    'replay_blocked',
  );

  // Different item/order with same tx -> replay blocked
  assert.equal(
    evaluateSolanaTxReplay(
      [{ actor_wallet_address: BUYER_WALLET, item_id: 'nft_golden_poseidon_rod', tx_signature: VALID_TX_SIG }],
      BUYER_WALLET,
      'spring_courtyard_villa',
    ).status,
    'replay_blocked',
  );
});

// ============================================================================
// 4. solanaBrandAssets.ts — Self-hosted inline SVGs & Data URIs
// ============================================================================

test('Solana brand assets provide valid self-hosted inline SVGs and data URIs', () => {
  assert.ok(SOLANA_MARK_SVG.includes('<svg'));
  assert.ok(SOLANA_MARK_SVG.includes('linearGradient'));
  assert.ok(SOLANA_WORDMARK_SVG.includes('SOLANA'));
  assert.ok(SOLANA_MARK_DATA_URI.startsWith('data:image/svg+xml;utf8,'));
  assert.ok(SOLANA_WORDMARK_DATA_URI.startsWith('data:image/svg+xml;utf8,'));
});

// ============================================================================
// 5. Unified SOL <-> RESPITE Rate ($0.01/RESPITE anchored to live CoinGecko SOL/USD)
// ============================================================================

test('Unified SOL <-> RESPITE rate helpers anchor 1 RESPITE = $0.01 USD (100 RESPITE = $1 USDC)', () => {
  assert.equal(DEFAULT_RESPITE_USD_ANCHOR, 0.01);
  assert.equal(DEFAULT_FALLBACK_SOL_USD, 150);

  // At $150/SOL -> 15,000 RESPITE/SOL; at $100/SOL -> 10,000 RESPITE/SOL
  assert.equal(computeRespitePerSol(150), 15_000);
  assert.equal(computeRespitePerSol(100), 10_000);
  assert.equal(computeRespitePerSol(null), 15_000);
  assert.equal(computeRespitePerSol(undefined), 15_000);
  assert.equal(computeRespitePerSol(0), 15_000);
  assert.equal(computeRespitePerSol(-25), 15_000);
  // Floor at 100 RESPITE/SOL
  assert.equal(computeRespitePerSol(0.5), 100);

  assert.equal(respiteToUsd(100), 1);
  assert.equal(respiteToUsd(57), 0.57);
  assert.equal(respiteToUsd(0), 0);
  assert.equal(respiteToUsd(-10), 0);

  assert.equal(respiteToSol(150, 150), 0.01);
  assert.equal(respiteToSol(100, 100), 0.01);
  assert.equal(respiteToSol(0, 150), 0);

  assert.equal(solToLamports(0.01), 10_000_000n);
  assert.equal(solToLamports(1), 1_000_000_000n);
  assert.equal(solToLamports(0), 0n);
  assert.equal(solToLamports(-1), 0n);

  assert.equal(respiteToLamports(150, 150), 10_000_000n);
  assert.equal(respiteToLamports(100, 100), 10_000_000n);

  // Verify NPC agent prompt reflects the $0.01/RESPITE rate
  const prompt = buildNpcSystemInstruction('lobby_cafe', undefined, {
    solUsd: 150,
    solChange24h: 2.5,
    jupUsd: null,
    bonkUsd: null,
    wifUsd: null,
    jtoUsd: null,
    marketMood: 'Calm',
    fetchedAtIso: '2026-12-06T00:00:00.000Z',
  });
  assert.ok(prompt.includes('1 RESPITE = $0.01 USD'));
  assert.ok(prompt.includes('15,000 RESPITE per 1 SOL'));
  assert.ok(!prompt.includes('1 RESPITE = $0.05 USD'));
});

// ============================================================================
// 6. Real On-Chain Solana Transaction Builder (solanaTxBuilder.ts)
// ============================================================================

const RECENT_BLOCKHASH = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 17 + 23) & 0xff));

test('buildCerriaOnChainMemo formats sanitized cerria:v1 receipt memos', () => {
  assert.equal(
    buildCerriaOnChainMemo({ action: 'swap', itemId: 'sol_to_respite', amount: 150 }),
    'cerria:v1|swap|sol_to_respite|150',
  );
  // Pipes and newlines inside fields are sanitized so pipe delimiters stay intact
  assert.equal(
    buildCerriaOnChainMemo({ action: 'buy|item', itemId: 'scooter\n01', amount: '85' }),
    'cerria:v1|buy_item|scooter_01|85',
  );
});

test('compileSolanaTransferAndMemoTx builds valid wire transactions for transfer+memo, memo-only, and self-transfer', () => {
  // 1. Transfer + Memo
  const transferTx = compileSolanaTransferAndMemoTx({
    payerAddress: BUYER_WALLET,
    recipientAddress: TREASURY_WALLET,
    lamports: 10_000_000n,
    action: 'swap',
    itemId: 'respite',
    amount: 150,
    recentBlockhash: RECENT_BLOCKHASH,
    lastValidBlockHeight: 123_456n,
    cluster: 'devnet',
  });
  assert.equal(transferTx.instructionCount, 2);
  assert.equal(transferTx.memo, 'cerria:v1|swap|respite|150');
  assert.equal(transferTx.lamports, 10_000_000n);
  assert.ok(transferTx.transactionBytes instanceof Uint8Array && transferTx.transactionBytes.length > 100);
  const decodedTransfer = getTransactionDecoder().decode(transferTx.transactionBytes);
  assert.deepEqual(Object.keys(decodedTransfer.signatures), [BUYER_WALLET]);
  assert.deepEqual(new Uint8Array(decodedTransfer.messageBytes), transferTx.messageBytes);

  // 2. Memo-only receipt (lamports === 0n, e.g. in-game RESPITE catalog purchase)
  const memoOnlyTx = compileSolanaTransferAndMemoTx({
    payerAddress: BUYER_WALLET,
    lamports: 0n,
    action: 'catalog_buy',
    itemId: 'electric_scooter_bike',
    amount: 85,
    recentBlockhash: RECENT_BLOCKHASH,
    cluster: 'devnet',
  });
  assert.equal(memoOnlyTx.instructionCount, 1);
  assert.equal(memoOnlyTx.lamports, 0n);
  assert.equal(memoOnlyTx.memo, 'cerria:v1|catalog_buy|electric_scooter_bike|85');
  const decodedMemo = getTransactionDecoder().decode(memoOnlyTx.transactionBytes);
  assert.deepEqual(Object.keys(decodedMemo.signatures), [BUYER_WALLET]);

  // 3. Devnet self-transfer (payer === recipient)
  const selfTx = compileSolanaTransferAndMemoTx({
    payerAddress: TREASURY_WALLET,
    recipientAddress: TREASURY_WALLET,
    lamports: 5_000_000n,
    action: 'lot_rent',
    itemId: 'lot-n-01',
    amount: 50,
    recentBlockhash: RECENT_BLOCKHASH,
    cluster: 'devnet',
  });
  assert.equal(selfTx.instructionCount, 2);
  assert.equal(selfTx.payerAddress, TREASURY_WALLET);
  assert.equal(selfTx.recipientAddress, TREASURY_WALLET);
  const decodedSelf = getTransactionDecoder().decode(selfTx.transactionBytes);
  assert.deepEqual(Object.keys(decodedSelf.signatures), [TREASURY_WALLET]);

  // Rejects invalid addresses
  assert.throws(() =>
    compileSolanaTransferAndMemoTx({
      payerAddress: 'invalid-wallet',
      lamports: 1000n,
      recentBlockhash: RECENT_BLOCKHASH,
    }),
  );
});

test('buildSolanaTransferAndMemoTx fetches live blockhash from Solana RPC', async () => {
  const originalFetch = globalThis.fetch;
  let capturedMethod = '';
  let capturedRpcUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedRpcUrl = String(input);
    const parsed = JSON.parse(String(init?.body || '{}')) as { method?: string };
    capturedMethod = parsed.method ?? '';
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          value: {
            blockhash: RECENT_BLOCKHASH,
            lastValidBlockHeight: 999_888,
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const built = await buildSolanaTransferAndMemoTx({
      payerAddress: BUYER_WALLET,
      recipientAddress: TREASURY_WALLET,
      lamports: 1_000_000n,
      action: 'swap',
      itemId: 'respite',
      amount: 15,
      cluster: 'devnet',
    });
    assert.equal(capturedMethod, 'getLatestBlockhash');
    assert.ok(capturedRpcUrl.includes('devnet'));
    assert.equal(built.blockhash, RECENT_BLOCKHASH);
    assert.equal(built.lastValidBlockHeight, 999_888n);
    assert.equal(built.instructionCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ============================================================================
// 7. External Wallet Signing & Error Classification (solanaClient.ts)
// ============================================================================

test('classifyExternalSolanaWalletError maps user rejection and insufficient Devnet SOL clearly', () => {
  const rejected = classifyExternalSolanaWalletError({ code: 4001, message: 'User rejected the request.' }, 'devnet');
  assert.equal(rejected.isTerminal, true);
  assert.ok(rejected.message.toLowerCase().includes('cancelled'));

  const noDevnetSol = classifyExternalSolanaWalletError(
    new Error('Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.'),
    'devnet',
  );
  assert.equal(noDevnetSol.isTerminal, true);
  assert.ok(noDevnetSol.message.includes('faucet.solana.com'));

  const noMainnetSol = classifyExternalSolanaWalletError(
    new Error('Insufficient funds for fee'),
    'mainnet-beta',
  );
  assert.equal(noMainnetSol.isTerminal, true);
  assert.ok(!noMainnetSol.message.includes('faucet.solana.com'));
});

test('signAndSendTransactionWithExternalSolanaWallet passes decoded messageBytes to Phantom request and stops on user rejection', async () => {
  const built = compileSolanaTransferAndMemoTx({
    payerAddress: BUYER_WALLET,
    recipientAddress: TREASURY_WALLET,
    lamports: 10_000_000n,
    action: 'swap',
    itemId: 'respite',
    amount: 150,
    recentBlockhash: RECENT_BLOCKHASH,
    cluster: 'devnet',
  });

  const prevWindow = (globalThis as { window?: unknown }).window;
  let capturedMessageParam = '';
  let fallbackSignAndSendCalled = false;

  // Case A: Phantom `request` receives decoded messageBytes (NOT full wire tx bytes!)
  (globalThis as { window?: unknown }).window = {
    phantom: {
      solana: {
        isPhantom: true,
        publicKey: { toBase58: () => BUYER_WALLET },
        connect: async () => ({ publicKey: { toBase58: () => BUYER_WALLET } }),
        disconnect: async () => {},
        request: async (args: { method: string; params?: Record<string, unknown> }) => {
          if (args.method === 'signAndSendTransaction') {
            capturedMessageParam = String(args.params?.message || '');
            return { signature: VALID_TX_SIG };
          }
          return null;
        },
        signAndSendTransaction: async () => {
          fallbackSignAndSendCalled = true;
          return { signature: VALID_TX_SIG };
        },
      },
    },
  };

  try {
    const sent = await signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
      preferred: 'phantom',
      cluster: 'devnet',
    });
    assert.equal(sent.txSignature, VALID_TX_SIG);
    assert.equal(sent.explorerUrl, `https://solscan.io/tx/${VALID_TX_SIG}?cluster=devnet`);
    assert.equal(capturedMessageParam, bs58.encode(built.messageBytes));
    assert.notEqual(capturedMessageParam, bs58.encode(built.transactionBytes));
    assert.equal(fallbackSignAndSendCalled, false);

    // Case B: User rejects in Phantom `request` -> throws cancelled error, NEVER falls through!
    ((globalThis as { window?: any }).window.phantom.solana).request = async () => {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    };
    await assert.rejects(
      () =>
        signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
          preferred: 'phantom',
          cluster: 'devnet',
        }),
      /cancelled/i,
    );
    assert.equal(fallbackSignAndSendCalled, false);

    // Case C: Solflare-style provider without `request` receives compat tx object with `.serialize()`
    let receivedSerializeBytes: Uint8Array | null = null;
    (globalThis as { window?: unknown }).window = {
      solflare: {
        isSolflare: true,
        publicKey: { toBase58: () => BUYER_WALLET },
        connect: async () => ({ publicKey: { toBase58: () => BUYER_WALLET } }),
        disconnect: async () => {},
        signAndSendTransaction: async (txObj: { serialize?: () => Uint8Array }) => {
          receivedSerializeBytes = typeof txObj?.serialize === 'function' ? txObj.serialize() : null;
          return { signature: VALID_TX_SIG };
        },
      },
    };
    const solflareSent = await signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
      preferred: 'solflare',
      cluster: 'devnet',
    });
    assert.equal(solflareSent.txSignature, VALID_TX_SIG);
    assert.ok(receivedSerializeBytes !== null);
    assert.deepEqual(receivedSerializeBytes, built.transactionBytes);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('fetchSolanaLatestBlockhash caches per (cluster, commitment) for 15s and prewarmSolanaBlockhash warms it', async () => {
  clearSolanaBlockhashCache();
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: fetchCount,
        result: {
          value: {
            blockhash: RECENT_BLOCKHASH,
            lastValidBlockHeight: 999_000 + fetchCount,
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const first = await fetchSolanaLatestBlockhash({ cluster: 'devnet' });
    const second = await fetchSolanaLatestBlockhash({ cluster: 'devnet' });
    assert.equal(fetchCount, 1, 'Second call within 15s should hit in-memory cache');
    assert.equal(second.blockhash, first.blockhash);
    assert.equal(second.lastValidBlockHeight, first.lastValidBlockHeight);

    // bypassCache forces a fresh RPC fetch
    const bypassed = await fetchSolanaLatestBlockhash({ cluster: 'devnet', bypassCache: true });
    assert.equal(fetchCount, 2);
    assert.equal(bypassed.lastValidBlockHeight, 999_002n);

    // prewarmSolanaBlockhash warms cache without throwing
    clearSolanaBlockhashCache();
    prewarmSolanaBlockhash('devnet');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fetchCount, 3);
    const warmed = await fetchSolanaLatestBlockhash({ cluster: 'devnet' });
    assert.equal(fetchCount, 3, 'Pre-warmed blockhash should serve immediately from cache');
    assert.equal(warmed.blockhash, RECENT_BLOCKHASH);
  } finally {
    clearSolanaBlockhashCache();
    globalThis.fetch = originalFetch;
  }
});

test('signAndSendTransactionWithExternalSolanaWallet prefers signTransaction + rpc_proxy sendTransaction broadcast and never falls through on rejection', async () => {
  const built = compileSolanaTransferAndMemoTx({
    payerAddress: BUYER_WALLET,
    recipientAddress: TREASURY_WALLET,
    lamports: 10_000_000n,
    action: 'swap',
    itemId: 'respite',
    amount: 150,
    recentBlockhash: RECENT_BLOCKHASH,
    cluster: 'devnet',
  });

  const prevWindow = (globalThis as { window?: unknown }).window;
  const originalFetch = globalThis.fetch;
  let capturedProxyBody = null as Record<string, unknown> | null;
  let fallbackCalled = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/solana')) {
      capturedProxyBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({ ok: true, cluster: 'devnet', result: VALID_TX_SIG }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ error: 'unexpected direct rpc' }), { status: 500 });
  }) as typeof fetch;

  (globalThis as { window?: unknown }).window = {
    location: { hostname: 'cerria-social-games.vercel.app' },
    phantom: {
      solana: {
        isPhantom: true,
        publicKey: { toBase58: () => BUYER_WALLET },
        connect: async () => ({ publicKey: { toBase58: () => BUYER_WALLET } }),
        disconnect: async () => {},
        signTransaction: async (txObj: { serialize: () => Uint8Array }) => ({
          serialize: () => txObj.serialize(),
        }),
        request: async () => {
          fallbackCalled = true;
          return { signature: VALID_TX_SIG };
        },
        signAndSendTransaction: async () => {
          fallbackCalled = true;
          return { signature: VALID_TX_SIG };
        },
      },
    },
  };

  try {
    const sent = await signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
      preferred: 'phantom',
      cluster: 'devnet',
    });
    assert.equal(sent.txSignature, VALID_TX_SIG);
    assert.equal(fallbackCalled, false, 'Should use signTransaction + ZAN rpc_proxy instead of signAndSendTransaction');
    assert.equal(capturedProxyBody?.action, 'rpc_proxy');
    assert.equal(capturedProxyBody?.method, 'sendTransaction');
    assert.equal(capturedProxyBody?.cluster, 'devnet');

    // User rejects in signTransaction -> MUST throw immediately and NEVER fall back to signAndSendTransaction
    ((globalThis as { window?: any }).window.phantom.solana).signTransaction = async () => {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    };
    await assert.rejects(
      () =>
        signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
          preferred: 'phantom',
          cluster: 'devnet',
        }),
      /cancelled/i,
    );
    assert.equal(fallbackCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('txCompat.serialize includes mutated signatures[0] and broadcast failure NEVER triggers a second wallet popup or public RPC fallback', async () => {
  const built = compileSolanaTransferAndMemoTx({
    payerAddress: BUYER_WALLET,
    recipientAddress: TREASURY_WALLET,
    lamports: 10_000_000n,
    action: 'swap',
    itemId: 'respite',
    amount: 150,
    recentBlockhash: RECENT_BLOCKHASH,
    cluster: 'devnet',
  });

  const mutatedSig = Uint8Array.from({ length: 64 }, (_, i) => (i * 5 + 31) & 0xff);
  const prevWindow = (globalThis as { window?: unknown }).window;
  const originalFetch = globalThis.fetch;

  let broadcastBase64 = '';
  let directRpcCalls = 0;
  let signTxCalls = 0;
  let fallbackSignCalls = 0;

  // (a) Verify mutated signatures[0] is serialized into the wire bytes sent to rpc_proxy
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/solana')) {
      const body = JSON.parse(String(init?.body || '{}')) as { params?: unknown[] };
      broadcastBase64 = String(body.params?.[0] ?? '');
      return new Response(
        JSON.stringify({ ok: true, cluster: 'devnet', result: VALID_TX_SIG }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    directRpcCalls += 1;
    return new Response(JSON.stringify({ error: 'unexpected direct rpc' }), { status: 500 });
  }) as typeof fetch;

  (globalThis as { window?: unknown }).window = {
    location: { hostname: 'cerria-social-games.vercel.app' },
    phantom: {
      solana: {
        isPhantom: true,
        publicKey: { toBase58: () => BUYER_WALLET },
        connect: async () => ({ publicKey: { toBase58: () => BUYER_WALLET } }),
        disconnect: async () => {},
        signTransaction: async (txObj: { signatures: Uint8Array[]; serialize: () => Uint8Array }) => {
          signTxCalls += 1;
          // Phantom mutates signatures[0] in-place and returns the same object
          txObj.signatures[0] = mutatedSig;
          return txObj;
        },
        request: async () => {
          fallbackSignCalls += 1;
          return { signature: VALID_TX_SIG };
        },
        signAndSendTransaction: async () => {
          fallbackSignCalls += 1;
          return { signature: VALID_TX_SIG };
        },
      },
    },
  };

  try {
    const sent = await signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
      preferred: 'phantom',
      cluster: 'devnet',
    });
    assert.equal(sent.txSignature, VALID_TX_SIG);
    assert.equal(signTxCalls, 1);
    assert.equal(fallbackSignCalls, 0);
    assert.equal(directRpcCalls, 0);

    const decodedWire = Buffer.from(broadcastBase64, 'base64');
    assert.equal(decodedWire[0], 1, 'Compact-u16 signature count must be 1');
    assert.deepEqual(
      new Uint8Array(decodedWire.subarray(1, 65)),
      mutatedSig,
      'txCompat.serialize() MUST contain the mutated 64-byte signature, not all-zero unsigned bytes',
    );
    assert.deepEqual(
      new Uint8Array(decodedWire.subarray(65)),
      built.messageBytes,
      'txCompat.serialize() MUST preserve exact messageBytes after signatures',
    );

    // (b) If broadcast fails via rpc_proxy HTTP 502 with rpcError, MUST throw immediately:
    //     NO second wallet popup (fallbackSignCalls === 0) AND NO fallback to public Devnet RPC (directRpcCalls === 0)
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/solana')) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'Transaction simulation failed: AccountNotFound',
            rpcError: { code: -32002, message: 'Transaction simulation failed: AccountNotFound' },
          }),
          { status: 502, headers: { 'Content-Type': 'application/json' } },
        );
      }
      directRpcCalls += 1;
      return new Response(JSON.stringify({ error: 'public rpc must not be called' }), { status: 429 });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        signAndSendTransactionWithExternalSolanaWallet(built.transactionBytes, {
          preferred: 'phantom',
          cluster: 'devnet',
        }),
      /simulation failed/i,
    );
    assert.equal(signTxCalls, 2, 'signTransaction should only be called once for the second attempt');
    assert.equal(fallbackSignCalls, 0, 'Broadcast error MUST NOT re-open Phantom via fallback sign methods');
    assert.equal(directRpcCalls, 0, 'rpc_proxy JSON-RPC error MUST NOT fall back to public Devnet RPC');
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

// ============================================================================
// 8. Server Verification `handleVerifyTx` Polling, Self-Transfer & Anti-Replay (api/solana.ts)
// ============================================================================

test('handleVerifyTx polls Devnet RPC until confirmed, accepts self-transfer and memo-only txs, and enforces anti-replay', async () => {
  const sigSelfTransfer = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 11 + 7) & 0xff));
  const sigMemoOnly = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 13 + 9) & 0xff));
  const sigFailed = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 17 + 3) & 0xff));

  // 1. Self-transfer on Devnet (payer === treasury) that lands on RPC attempt #3
  let rpcCalls = 0;
  const selfTransferFetch = (async () => {
    rpcCalls += 1;
    if (rpcCalls < 3) {
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: rpcCalls, result: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: rpcCalls,
        result: {
          slot: 400_000_123,
          blockTime: 1_765_000_000,
          meta: {
            err: null,
            // Net balance drops by 5000 lamports fee on self-transfer!
            preBalances: [2_000_000_000],
            postBalances: [1_999_995_000],
          },
          transaction: {
            message: {
              accountKeys: [{ pubkey: TREASURY_WALLET, signer: true, writable: true }],
              instructions: [
                {
                  program: 'system',
                  programId: '11111111111111111111111111111111',
                  parsed: {
                    type: 'transfer',
                    info: {
                      source: TREASURY_WALLET,
                      destination: TREASURY_WALLET,
                      lamports: 10_000_000,
                    },
                  },
                },
                {
                  program: 'spl-memo',
                  programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
                  parsed: 'cerria:v1|swap|respite|150',
                },
              ],
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const selfRes = await handleVerifyTx(
    {
      signature: sigSelfTransfer,
      expectedSender: TREASURY_WALLET,
      expectedRecipient: TREASURY_WALLET,
      minLamports: 10_000_000,
      expectedMemo: 'cerria:v1|swap|respite|150',
      cluster: 'devnet',
    },
    { fetchImpl: selfTransferFetch, maxAttempts: 4, retryDelayMs: 0, skipSupabaseCheck: true },
  );

  assert.equal(rpcCalls, 3);
  assert.equal(selfRes.status, 200);
  assert.equal(selfRes.payload.ok, true);
  assert.equal(selfRes.payload.selfTransfer, true);
  assert.equal(selfRes.payload.cluster, 'devnet');
  assert.equal(selfRes.payload.lamports, 10_000_000);
  assert.equal(selfRes.payload.explorerUrl, `https://solscan.io/tx/${sigSelfTransfer}?cluster=devnet`);

  // Replay of same signature MUST be blocked with 409
  const replayRes = await handleVerifyTx(
    {
      signature: sigSelfTransfer,
      expectedSender: TREASURY_WALLET,
      expectedRecipient: TREASURY_WALLET,
      minLamports: 10_000_000,
      cluster: 'devnet',
    },
    { fetchImpl: selfTransferFetch, maxAttempts: 1, retryDelayMs: 0, skipSupabaseCheck: true },
  );
  assert.equal(replayRes.status, 409);
  assert.equal(replayRes.payload.ok, false);

  // 2. Memo-only receipt (0 lamports) verified via signer + memo log fallback
  const memoOnlyFetch = (async () =>
    new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          slot: 400_000_200,
          meta: {
            err: null,
            logMessages: [
              'Program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr invoke [1]',
              'Program log: Memo (len 42): "cerria:v1|catalog_buy|electric_scooter|85"',
              'Program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr success',
            ],
          },
          transaction: {
            message: {
              accountKeys: [{ pubkey: BUYER_WALLET, signer: true, writable: true }],
              instructions: [],
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;

  const memoRes = await handleVerifyTx(
    {
      signature: sigMemoOnly,
      expectedSender: BUYER_WALLET,
      expectedRecipient: TREASURY_WALLET,
      minLamports: 0,
      expectedMemo: 'electric_scooter',
      cluster: 'devnet',
    },
    { fetchImpl: memoOnlyFetch, maxAttempts: 2, retryDelayMs: 0, skipSupabaseCheck: true },
  );
  assert.equal(memoRes.status, 200);
  assert.equal(memoRes.payload.ok, true);
  assert.equal(memoRes.payload.memo, 'cerria:v1|catalog_buy|electric_scooter|85');

  // 3. Failed on-chain tx (`meta.err !== null`) MUST be rejected with 400
  const failedFetch = (async () =>
    new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          slot: 400_000_300,
          meta: { err: { InstructionError: [0, 'InsufficientFunds'] } },
          transaction: {
            message: {
              accountKeys: [{ pubkey: BUYER_WALLET, signer: true, writable: true }],
              instructions: [],
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;

  const failedRes = await handleVerifyTx(
    {
      signature: sigFailed,
      expectedSender: BUYER_WALLET,
      cluster: 'devnet',
    },
    { fetchImpl: failedFetch, maxAttempts: 2, retryDelayMs: 0, skipSupabaseCheck: true },
  );
  assert.equal(failedRes.status, 400);
  assert.equal(failedRes.payload.ok, false);
});
