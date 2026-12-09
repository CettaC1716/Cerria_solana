import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, it } from 'node:test';
import bs58 from 'bs58';
import {
  ALLOWED_RPC_PROXY_METHODS,
  createSolanaAuthChallenge,
  handleJupiterQuote,
  handleJupiterSwap,
  handlePayTxRequest,
  handleRpcProxy,
  handleVerifyTx,
  isValidSolanaAddress,
  issueSolanaSessionToken,
  verifySolanaAuthChallengeResponse,
  verifySolanaEd25519Signature,
  verifySolanaSessionToken,
} from '../../api/solana';
import {
  handleSolanaActionRequest,
  SOLANA_ACTIONS_VERSION,
} from '../../api/actions/[kind]';
import { getTransactionDecoder } from '@solana/kit';

/**
 * Generates a real Ed25519 Solana-compatible keypair using Node 22 `node:crypto`.
 */
function generateTestSolanaKeypair(): {
  walletAddress: string;
  signMessageBase58: (message: string) => string;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  // Ed25519 SPKI DER is 12-byte ASN.1 header + 32-byte raw public key
  const rawPubKey = spkiDer.subarray(spkiDer.length - 32);
  assert.equal(rawPubKey.length, 32);
  const walletAddress = bs58.encode(rawPubKey);

  return {
    walletAddress,
    signMessageBase58(message: string): string {
      const sig = crypto.sign(null, Buffer.from(message, 'utf8'), privateKey);
      assert.equal(sig.length, 64);
      return bs58.encode(sig);
    },
  };
}

function createMockRes(): {
  res: ServerResponse;
  getStatus: () => number;
  getHeaders: () => Record<string, string>;
  getJson: () => Record<string, unknown>;
} {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let body = '';

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    writableEnded: false,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = String(value);
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
      (this as { writableEnded: boolean }).writableEnded = true;
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getJson: () => JSON.parse(body || '{}') as Record<string, unknown>,
  };
}

describe('Solana Ed25519 Auth & Base58 Case Sensitivity (api/solana.ts)', () => {
  it('validates genuine 32-byte Base58 addresses and rejects lowercased variants', () => {
    const kp = generateTestSolanaKeypair();
    assert.equal(isValidSolanaAddress(kp.walletAddress), true);
    assert.equal(isValidSolanaAddress('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), true);

    // Lowercasing a mixed-case Solana Base58 address corrupts the key and MUST fail
    const lowercasedUsdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'.toLowerCase();
    assert.equal(isValidSolanaAddress(lowercasedUsdc), false);
    assert.equal(isValidSolanaAddress('alice.invalid.wallet'), false);
    assert.equal(isValidSolanaAddress(''), false);
  });

  it('verifies a genuine Node 22 Ed25519 signature and rejects tampering or wrong keys', () => {
    const alice = generateTestSolanaKeypair();
    const bob = generateTestSolanaKeypair();
    const msg = 'cerria.app wants you to sign in with your Solana account';
    const sigBase58 = alice.signMessageBase58(msg);

    assert.equal(verifySolanaEd25519Signature(alice.walletAddress, msg, sigBase58), true);
    // Tampered message MUST fail
    assert.equal(verifySolanaEd25519Signature(alice.walletAddress, `${msg}!`, sigBase58), false);
    // Wrong signer wallet MUST fail
    assert.equal(verifySolanaEd25519Signature(bob.walletAddress, msg, sigBase58), false);
    // Lowercased wallet address MUST fail
    assert.equal(
      verifySolanaEd25519Signature(alice.walletAddress.toLowerCase(), msg, sigBase58),
      false,
    );
    // Mutated signature MUST fail
    const mutatedSig = sigBase58.slice(0, -1) + (sigBase58.endsWith('A') ? 'B' : 'A');
    assert.equal(verifySolanaEd25519Signature(alice.walletAddress, msg, mutatedSig), false);
  });

  it('runs full auth_nonce -> Ed25519 sign -> auth_verify flow and blocks nonce replay', async () => {
    const kp = generateTestSolanaKeypair();
    const challenge = createSolanaAuthChallenge(kp.walletAddress);
    assert.equal(challenge.walletAddress, kp.walletAddress);
    assert.ok(challenge.message.includes(kp.walletAddress));
    assert.ok(challenge.message.includes(challenge.nonce));

    const sigBase58 = kp.signMessageBase58(challenge.message);

    // First verification succeeds and returns an HMAC-signed session token
    const verified = await verifySolanaAuthChallengeResponse({
      walletAddress: kp.walletAddress,
      message: challenge.message,
      signatureBase58: sigBase58,
      challengeToken: challenge.challengeToken,
      authMode: 'privy_google_solana',
    });
    assert.equal(verified.ok, true);
    if (!verified.ok) return;

    assert.equal(verified.walletAddress, kp.walletAddress);
    assert.equal(verified.authMode, 'privy_google_solana');
    assert.ok(verified.sessionToken.includes('.'));

    // Session token verifies cleanly for exact case-preserving wallet
    const sessionCheck = verifySolanaSessionToken(verified.sessionToken, kp.walletAddress);
    assert.equal(sessionCheck.ok, true);

    // Replaying the same nonce MUST be rejected with 409
    const replay = await verifySolanaAuthChallengeResponse({
      walletAddress: kp.walletAddress,
      message: challenge.message,
      signatureBase58: sigBase58,
      challengeToken: challenge.challengeToken,
    });
    assert.equal(replay.ok, false);
    if (!replay.ok) {
      assert.equal(replay.status, 409);
    }
  });

  it('enforces HMAC integrity, expiry, and case-sensitive wallet binding on session tokens', () => {
    const kp = generateTestSolanaKeypair();
    const other = generateTestSolanaKeypair();
    const now = Date.now();
    const { sessionToken } = issueSolanaSessionToken(kp.walletAddress, 'solana_wallet', now);

    // Exact match passes
    const okRes = verifySolanaSessionToken(sessionToken, kp.walletAddress, now + 1000);
    assert.equal(okRes.ok, true);

    // Wrong wallet fails
    const wrongWallet = verifySolanaSessionToken(sessionToken, other.walletAddress, now + 1000);
    assert.equal(wrongWallet.ok, false);

    // Case-mutated wallet fails (even if Base58 string has uppercase chars)
    if (kp.walletAddress !== kp.walletAddress.toLowerCase()) {
      const lowerCheck = verifySolanaSessionToken(
        sessionToken,
        kp.walletAddress.toLowerCase(),
        now + 1000,
      );
      assert.equal(lowerCheck.ok, false);
    }

    // Tampered HMAC signature fails
    const tampered = `${sessionToken.slice(0, -2)}xx`;
    assert.equal(verifySolanaSessionToken(tampered, kp.walletAddress, now + 1000).ok, false);

    // Expired token (> 24h) fails
    const expired = verifySolanaSessionToken(
      sessionToken,
      kp.walletAddress,
      now + 25 * 60 * 60 * 1000,
    );
    assert.equal(expired.ok, false);
  });
});

describe('Solana Actions / Blinks Endpoint (api/actions/[kind].ts)', () => {
  it('returns compliant ActionGetResponse metadata & CORS headers for pay and listing', async () => {
    for (const kind of ['pay', 'listing'] as const) {
      const req = {
        method: 'GET',
        url: `/api/actions/${kind}?title=Harbor+Pass&amount=0.05`,
        headers: { host: 'cerria-social-games.vercel.app' },
      } as unknown as IncomingMessage;
      const mock = createMockRes();
      await handleSolanaActionRequest(req, mock.res);

      assert.equal(mock.getStatus(), 200);
      const headers = mock.getHeaders();
      assert.equal(headers['access-control-allow-origin'], '*');
      assert.equal(headers['x-action-version'], SOLANA_ACTIONS_VERSION);
      assert.ok(headers['x-blockchain-ids']?.startsWith('solana:'));

      const json = mock.getJson();
      assert.equal(json.type, 'action');
      assert.ok(typeof json.title === 'string' && json.title.length > 0);
      assert.ok(typeof json.icon === 'string' && json.icon.startsWith('http'));
      assert.ok(typeof json.label === 'string' && json.label.length > 0);
      assert.ok(json.links && typeof json.links === 'object');
    }
  });

  it('rejects unknown action kinds with 404 and preserves CORS headers', async () => {
    const req = {
      method: 'GET',
      url: '/api/actions/unknown',
      headers: { host: 'localhost:3000' },
    } as unknown as IncomingMessage;
    const mock = createMockRes();
    await handleSolanaActionRequest(req, mock.res);

    assert.equal(mock.getStatus(), 404);
    assert.equal(mock.getHeaders()['access-control-allow-origin'], '*');
    assert.equal(
      mock.getHeaders()['access-control-expose-headers'],
      'X-Action-Version, X-Blockchain-Ids',
    );
    assert.ok(typeof mock.getJson().message === 'string');
  });

  it('rejects untrusted recipient/seller overrides and underpriced listing tampering on POST', async () => {
    const buyer = generateTestSolanaKeypair();
    const treasury = generateTestSolanaKeypair();
    const attacker = generateTestSolanaKeypair();
    const prevTreasury = process.env.SOLANA_TREASURY_WALLET;
    process.env.SOLANA_TREASURY_WALLET = treasury.walletAddress;

    try {
      // 1. Attacker attempts to hijack recipient on /api/actions/pay
      const hijackReq = {
        method: 'POST',
        url: `/api/actions/pay?recipient=${attacker.walletAddress}&amount=0.5`,
        headers: { host: 'cerria-social-games.vercel.app' },
        body: { account: buyer.walletAddress },
      } as unknown as IncomingMessage;
      const hijackRes = createMockRes();
      await handleSolanaActionRequest(hijackReq, hijackRes.res);
      assert.equal(hijackRes.getStatus(), 403);
      assert.ok(String(hijackRes.getJson().message).includes('Untrusted recipient/seller'));

      // 2. Attacker attempts to tamper price down on /api/actions/listing for a canonical SKU
      const tamperReq = {
        method: 'POST',
        url: `/api/actions/listing?id=private_house_deed&amount=0.0001`,
        headers: { host: 'cerria-social-games.vercel.app' },
        body: { account: buyer.walletAddress },
      } as unknown as IncomingMessage;
      const tamperRes = createMockRes();
      await handleSolanaActionRequest(tamperReq, tamperRes.res);
      assert.equal(tamperRes.getStatus(), 400);
      assert.ok(String(tamperRes.getJson().message).includes('below authoritative server price'));
    } finally {
      if (prevTreasury === undefined) delete process.env.SOLANA_TREASURY_WALLET;
      else process.env.SOLANA_TREASURY_WALLET = prevTreasury;
    }
  });
});

describe('Solana Backend RPC Proxy, Pay Tx Request, VerifyTx & Devnet Guards (api/solana.ts)', () => {
  it('rpc_proxy forwards allowlisted methods and blocks non-allowlisted methods with 403', async () => {
    assert.ok(ALLOWED_RPC_PROXY_METHODS.has('getLatestBlockhash'));
    assert.ok(ALLOWED_RPC_PROXY_METHODS.has('getTokenAccountsByOwner'));
    assert.ok(ALLOWED_RPC_PROXY_METHODS.has('sendTransaction'));
    assert.equal(ALLOWED_RPC_PROXY_METHODS.has('requestAirdrop'), false);

    const blocked = await handleRpcProxy({
      method: 'requestAirdrop',
      params: [],
      cluster: 'devnet',
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.payload.code, 'RPC_METHOD_NOT_ALLOWED');

    const badParams = await handleRpcProxy({
      method: 'getBalance',
      params: 'not-an-array',
      cluster: 'devnet',
    });
    assert.equal(badParams.status, 400);

    let capturedMethod = '';
    const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body || '{}')) as { method?: string };
      capturedMethod = parsed.method || '';
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { value: { blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 12345 } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const okRes = await handleRpcProxy(
      { method: 'getLatestBlockhash', params: [{ commitment: 'confirmed' }], cluster: 'devnet' },
      { fetchImpl: mockFetch },
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.payload.ok, true);
    assert.equal(capturedMethod, 'getLatestBlockhash');
  });

  it('pay_tx_request returns GET metadata and builds a valid POST wire tx with reference + memo', async () => {
    const buyer = generateTestSolanaKeypair();
    const treasury = generateTestSolanaKeypair();
    const refKey = generateTestSolanaKeypair();
    const attacker = generateTestSolanaKeypair();
    const mockReq = {
      headers: { host: 'cerria-social-games.vercel.app', 'x-forwarded-proto': 'https' },
    } as unknown as IncomingMessage;

    const getRes = await handlePayTxRequest('GET', mockReq, { label: 'Cerria Store' }, {});
    assert.equal(getRes.status, 200);
    assert.equal(getRes.payload.label, 'Cerria Store');
    assert.ok(String(getRes.payload.icon).startsWith('https://'));

    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            value: {
              blockhash: bs58.encode(Uint8Array.from({ length: 32 }, (_, i) => i + 1)),
              lastValidBlockHeight: 999_000,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const prevTreasury = process.env.SOLANA_TREASURY_WALLET;
    process.env.SOLANA_TREASURY_WALLET = treasury.walletAddress;
    try {
      // Untrusted recipient override MUST be rejected
      const hijacked = await handlePayTxRequest(
        'POST',
        mockReq,
        { recipient: attacker.walletAddress, amount: '0.05' },
        { account: buyer.walletAddress },
        { fetchImpl: mockFetch },
      );
      assert.equal(hijacked.status, 400);

      // Valid request builds decodable wire tx
      const postRes = await handlePayTxRequest(
        'POST',
        mockReq,
        {
          recipient: treasury.walletAddress,
          amount: '0.05',
          reference: refKey.walletAddress,
          memo: 'cerria:v1|pay|order-42|50000000',
          cluster: 'devnet',
        },
        { account: buyer.walletAddress },
        { fetchImpl: mockFetch },
      );
      assert.equal(postRes.status, 200);
      assert.equal(typeof postRes.payload.transaction, 'string');
      assert.equal(postRes.payload.lastValidBlockHeight, '999000');

      const txBytes = new Uint8Array(Buffer.from(String(postRes.payload.transaction), 'base64'));
      const decoded = getTransactionDecoder().decode(txBytes);
      assert.ok(decoded.messageBytes.length > 0);
    } finally {
      if (prevTreasury === undefined) delete process.env.SOLANA_TREASURY_WALLET;
      else process.env.SOLANA_TREASURY_WALLET = prevTreasury;
    }
  });

  it('handleVerifyTx rejects processed commitment, 0-transfer bypass, and CPI round-trip SOL inflation', async () => {
    const buyer = generateTestSolanaKeypair();
    const treasury = generateTestSolanaKeypair();
    const sigProcessed = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 3 + 5) & 0xff));
    const sigZeroTx = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 5 + 7) & 0xff));
    const sigBounce = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 7 + 11) & 0xff));

    // 1. Reject `processed` commitment
    const procRes = await handleVerifyTx(
      { txSignature: sigProcessed, commitment: 'processed', cluster: 'devnet' },
      { skipSupabaseCheck: true },
    );
    assert.equal(procRes.status, 400);
    assert.ok(String(procRes.payload.error).includes('processed'));

    // 2. Reject 0-transfer bypass (no transfer and no memo receipt requested)
    const emptyTxFetch = (async () =>
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            slot: 400_000_001,
            meta: { err: null, preBalances: [1_000_000_000], postBalances: [999_995_000] },
            transaction: {
              message: {
                accountKeys: [{ pubkey: buyer.walletAddress, signer: true, writable: true }],
                instructions: [],
              },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const zeroRes = await handleVerifyTx(
      { txSignature: sigZeroTx, walletAddress: buyer.walletAddress, cluster: 'devnet' },
      { fetchImpl: emptyTxFetch, maxAttempts: 1, retryDelayMs: 0, skipSupabaseCheck: true },
    );
    assert.equal(zeroRes.status, 400);
    assert.equal(zeroRes.payload.ok, false);

    // 3. Catch SOL CPI round-trip where instruction claims 1 SOL but net balance delta is 0
    const bounceFetch = (async () =>
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            slot: 400_000_002,
            meta: {
              err: null,
              preBalances: [2_000_000_000, 5_000_000_000],
              postBalances: [1_999_995_000, 5_000_000_000], // treasury net delta = 0!
            },
            transaction: {
              message: {
                accountKeys: [
                  { pubkey: buyer.walletAddress, signer: true, writable: true },
                  { pubkey: treasury.walletAddress, signer: false, writable: true },
                ],
                instructions: [
                  {
                    program: 'system',
                    programId: '11111111111111111111111111111111',
                    parsed: {
                      type: 'transfer',
                      info: {
                        source: buyer.walletAddress,
                        destination: treasury.walletAddress,
                        lamports: 1_000_000_000,
                      },
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const bounceRes = await handleVerifyTx(
      {
        txSignature: sigBounce,
        walletAddress: buyer.walletAddress,
        expectedRecipient: treasury.walletAddress,
        minLamports: 1_000_000_000,
        cluster: 'devnet',
      },
      { fetchImpl: bounceFetch, maxAttempts: 1, retryDelayMs: 0, skipSupabaseCheck: true },
    );
    assert.equal(bounceRes.status, 400);
    assert.equal(bounceRes.payload.ok, false);
  });

  it('handleVerifyTx stays pinned to primary RPC on result:null and rotates only on 429/5xx', async () => {
    const buyer = generateTestSolanaKeypair();
    const sigPinned = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 19 + 1) & 0xff));
    const sigFailover = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 23 + 2) & 0xff));

    const prevDevnetRpc = process.env.SOLANA_DEVNET_RPC_URL;
    process.env.SOLANA_DEVNET_RPC_URL = 'https://primary-zan-devnet.example/rpc';
    try {
      // 1. Primary returns result:null on attempts 1..4, confirms on attempt 5 — must stay on primary URL
      const seenUrlsPinned: string[] = [];
      const pinnedFetch = (async (url: string | URL | Request) => {
        seenUrlsPinned.push(String(url));
        if (seenUrlsPinned.length < 5) {
          return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 5,
            result: {
              slot: 500_000_001,
              meta: { err: null },
              transaction: {
                message: {
                  accountKeys: [{ pubkey: buyer.walletAddress, signer: true, writable: true }],
                  instructions: [
                    {
                      program: 'spl-memo',
                      programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
                      parsed: 'cerria:v1|market_list|pass-1|100',
                    },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      const pinnedRes = await handleVerifyTx(
        {
          txSignature: sigPinned,
          walletAddress: buyer.walletAddress,
          minLamports: 0,
          expectedMemo: 'market_list',
          cluster: 'devnet',
        },
        { fetchImpl: pinnedFetch, maxAttempts: 6, retryDelayMs: 0, skipSupabaseCheck: true },
      );
      assert.equal(pinnedRes.status, 200);
      assert.equal(seenUrlsPinned.length, 5);
      assert.ok(seenUrlsPinned.every((u) => u === 'https://primary-zan-devnet.example/rpc'));

      // 2. Primary returns HTTP 429 on attempt 1 — must rotate to fallback RPC on attempt 2
      const seenUrlsFailover: string[] = [];
      const failoverFetch = (async (url: string | URL | Request) => {
        seenUrlsFailover.push(String(url));
        if (seenUrlsFailover.length === 1) {
          return new Response('Too Many Requests', { status: 429 });
        }
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            result: {
              slot: 500_000_002,
              meta: { err: null },
              transaction: {
                message: {
                  accountKeys: [{ pubkey: buyer.walletAddress, signer: true, writable: true }],
                  instructions: [
                    {
                      program: 'spl-memo',
                      programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
                      parsed: 'cerria:v1|market_list|pass-2|100',
                    },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      const failoverRes = await handleVerifyTx(
        {
          txSignature: sigFailover,
          walletAddress: buyer.walletAddress,
          minLamports: 0,
          expectedMemo: 'market_list',
          cluster: 'devnet',
        },
        { fetchImpl: failoverFetch, maxAttempts: 3, retryDelayMs: 0, skipSupabaseCheck: true },
      );
      assert.equal(failoverRes.status, 200);
      assert.equal(seenUrlsFailover[0], 'https://primary-zan-devnet.example/rpc');
      assert.notEqual(seenUrlsFailover[1], 'https://primary-zan-devnet.example/rpc');
    } finally {
      if (prevDevnetRpc === undefined) delete process.env.SOLANA_DEVNET_RPC_URL;
      else process.env.SOLANA_DEVNET_RPC_URL = prevDevnetRpc;
    }
  });

  it('allows jupiter_quote Devnet preview (devnetPreviewOnly: true) while guarding jupiter_swap with 400 DEVNET_UNSUPPORTED', async () => {
    const mockQuoteFetch = (async () =>
      new Response(
        JSON.stringify({
          inputMint: 'So11111111111111111111111111111111111111112',
          outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          inAmount: '1000000',
          outAmount: '150000',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const quoteRes = await handleJupiterQuote(
      {
        inputMint: 'So11111111111111111111111111111111111111112',
        outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        amount: '1000000',
        cluster: 'devnet',
      },
      { fetchImpl: mockQuoteFetch },
    );
    assert.equal(quoteRes.status, 200);
    assert.equal(quoteRes.payload.ok, true);
    assert.equal(quoteRes.payload.devnetPreviewOnly, true);
    assert.ok(quoteRes.payload.quote && typeof quoteRes.payload.quote === 'object');

    const buyer = generateTestSolanaKeypair();
    const swapRes = await handleJupiterSwap({
      userPublicKey: buyer.walletAddress,
      quoteResponse: {},
      cluster: 'devnet',
    });
    assert.equal(swapRes.status, 400);
    assert.equal(swapRes.payload.code, 'DEVNET_UNSUPPORTED');
    assert.equal(swapRes.payload.error, 'Jupiter swap requires Mainnet-beta');
  });
});
