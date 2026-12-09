import test from 'node:test';
import assert from 'node:assert/strict';
import bs58 from 'bs58';
import {
  buildCheckoutSolanaPayTransactionRequestUri,
  buildCheckoutSolanaPayUri,
  computeCheckoutAmounts,
  generateSolanaPayReferenceKey,
} from './solanaPayCheckout';
import { isValidSolanaAddress } from './solanaConfig';
import {
  buildSolanaPayQrDataUri,
  buildSolanaPayTransferUrl,
  encodeQrMatrix,
  parseSolanaPayUrl,
} from './solanaPay';
import { verifySolanaTxOnServer } from './solanaClient';

const SAMPLE_TREASURY = bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 7) & 0xff));
const SAMPLE_SIG = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 13 + 5) & 0xff));

test('generateSolanaPayReferenceKey creates unique valid Base58 Solana public keys', () => {
  const refA = generateSolanaPayReferenceKey();
  const refB = generateSolanaPayReferenceKey();
  assert.ok(isValidSolanaAddress(refA), `Expected valid Solana address, got ${refA}`);
  assert.ok(isValidSolanaAddress(refB), `Expected valid Solana address, got ${refB}`);
  assert.notEqual(refA, refB);
});

test('computeCheckoutAmounts converts RESPITE accurately into USD, SOL, and USDC', () => {
  const quote = computeCheckoutAmounts({ priceRespite: 25, solUsdPrice: 125 });
  assert.equal(quote.respite, 25);
  assert.equal(quote.usd, 0.25);
  assert.equal(quote.usdc, 0.25);
  assert.ok(Math.abs(quote.sol - 0.002) < 1e-6);
  assert.equal(quote.lamports, 2_000_000n);
  assert.equal(quote.usdcMicro, 250_000n);
});

test('buildCheckoutSolanaPayUri generates valid SOL and USDC Solana Pay URIs with reference and memo', () => {
  const ref = generateSolanaPayReferenceKey();
  const quote = computeCheckoutAmounts({ priceRespite: 25, solUsdPrice: 100 });

  const solUri = buildCheckoutSolanaPayUri({
    currency: 'SOL',
    recipient: SAMPLE_TREASURY,
    quote,
    reference: ref,
    label: 'Cerria City',
    message: 'Collection Pass #9645',
    memo: 'cerria:pass:walletA',
  });
  const parsedSol = parseSolanaPayUrl(solUri);
  assert.equal(parsedSol.recipient, SAMPLE_TREASURY);
  assert.equal(parsedSol.splToken, undefined);
  assert.deepEqual(parsedSol.references, [ref]);
  assert.equal(parsedSol.memo, 'cerria:pass:walletA');

  const usdcUri = buildCheckoutSolanaPayUri({
    currency: 'USDC',
    recipient: SAMPLE_TREASURY,
    quote,
    reference: ref,
    label: 'Cerria City',
    message: 'Collection Pass #9645',
    memo: 'cerria:pass:walletA',
    cluster: 'devnet',
  });
  const parsedUsdc = parseSolanaPayUrl(usdcUri);
  assert.equal(parsedUsdc.recipient, SAMPLE_TREASURY);
  assert.ok(parsedUsdc.splToken && isValidSolanaAddress(parsedUsdc.splToken));
  assert.deepEqual(parsedUsdc.references, [ref]);
  assert.equal(parsedUsdc.amount, '0.25');
});

test('buildCheckoutSolanaPayUri emits Transaction Request on public HTTPS origin and falls back to Transfer Request on localhost', () => {
  const ref = generateSolanaPayReferenceKey();
  const quote = computeCheckoutAmounts({ priceRespite: 25, solUsdPrice: 125 });

  const httpsTxReqUri = buildCheckoutSolanaPayUri({
    currency: 'SOL',
    recipient: SAMPLE_TREASURY,
    quote,
    reference: ref,
    memo: 'pass:CER-9645',
    cluster: 'devnet',
    origin: 'https://cerria-social-games.vercel.app',
    preferTransactionRequest: true,
  });
  assert.ok(httpsTxReqUri.startsWith('solana:https%3A%2F%2F'));
  const parsedTxReq = parseSolanaPayUrl(httpsTxReqUri);
  assert.equal(parsedTxReq.isTransactionRequest, true);
  assert.ok(parsedTxReq.link?.includes('/api/solana?action=pay_tx_request'));
  assert.deepEqual(parsedTxReq.references, [ref]);
  assert.equal(parsedTxReq.memo, 'pass:CER-9645');

  // Verify the Transaction Request URI encodes cleanly into a QR matrix & SVG data URI
  const qrMatrix = encodeQrMatrix(httpsTxReqUri);
  assert.ok(qrMatrix.version <= 12);
  assert.ok(buildSolanaPayQrDataUri(httpsTxReqUri).startsWith('data:image/svg+xml;utf8,'));

  // Localhost falls back to compact Transfer Request URI
  const localUri = buildCheckoutSolanaPayUri({
    currency: 'SOL',
    recipient: SAMPLE_TREASURY,
    quote,
    reference: ref,
    memo: 'pass:CER-9645',
    cluster: 'devnet',
    origin: 'http://localhost:3000',
    preferTransactionRequest: true,
  });
  const parsedLocal = parseSolanaPayUrl(localUri);
  assert.equal(parsedLocal.isTransactionRequest, undefined);
  assert.equal(parsedLocal.recipient, SAMPLE_TREASURY);
  assert.deepEqual(parsedLocal.references, [ref]);
});

test('buildCheckoutSolanaPayTransactionRequestUri rejects non-HTTPS origins', () => {
  const ref = generateSolanaPayReferenceKey();
  const quote = computeCheckoutAmounts({ priceRespite: 25, solUsdPrice: 125 });
  assert.throws(() =>
    buildCheckoutSolanaPayTransactionRequestUri({
      origin: 'http://localhost:3000',
      currency: 'SOL',
      recipient: SAMPLE_TREASURY,
      quote,
      reference: ref,
    }),
  );
});

test('compact Collection Pass Transfer URI stays well under 271 bytes and encodes cleanly to QR', () => {
  const passUri = buildSolanaPayTransferUrl({
    recipient: SAMPLE_TREASURY,
    amount: 0.05,
    label: 'Cerria Pass',
    message: 'Tip CitizenBuilder (CER-9645)',
    memo: 'pass:CER-9645',
  });
  assert.ok(new TextEncoder().encode(passUri).length < 200);
  const qr = encodeQrMatrix(passUri);
  assert.ok(qr.version <= 8);
});

test('verifySolanaTxOnServer fails closed when /api/solana returns 500 (no browser processed fallback)', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ ok: false, error: 'RPC upstream unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const result = await verifySolanaTxOnServer({
      txSignature: SAMPLE_SIG,
      cluster: 'devnet',
    });
    assert.equal(result.ok, false);
    assert.equal(fetchCalls, 1, 'Must not fall back to direct browser getSignatureStatuses polling');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
