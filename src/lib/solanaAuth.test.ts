import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, it } from 'node:test';
import bs58 from 'bs58';
import {
  createSolanaAuthChallenge,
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
  });
});
