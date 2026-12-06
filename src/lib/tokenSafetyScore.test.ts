import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFullTokenCheckSafety,
  evaluateTokenSafety,
  formatCompactUsd,
  type TokenSafetyInput,
} from './tokenSafetyScore';
import type { CoinGeckoFullTokenCheck } from './coingecko';

const JARGON_FORBIDDEN_RE =
  /\b(mint_authority|freeze_authority|honeypot|fdv|tvl|slippage|rugpull|gt_score|lp|spl)\b/i;

function assertZeroJargon(result: ReturnType<typeof evaluateTokenSafety>): void {
  const texts = [
    result.summary,
    result.pills.liquidity,
    result.pills.safety,
    result.pills.holders,
    result.pills.activity,
    ...result.bullets.flatMap((b) => [b.label, b.detail]),
  ];
  for (const text of texts) {
    assert.doesNotMatch(text, JARGON_FORBIDDEN_RE, `Found crypto jargon in consumer text: "${text}"`);
  }
}

describe('tokenSafetyScore deterministic evaluator', () => {
  it('returns identical deterministic results for identical inputs', () => {
    const input: TokenSafetyInput = {
      reserveUsd: 2_400_000,
      volume24hUsd: 8_900_000,
      fdvUsd: 250_000_000,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: false,
      top10HoldersPct: 19.2,
      poolAgeDays: 240,
      gtScore: 88,
    };

    const a = evaluateTokenSafety(input);
    const b = evaluateTokenSafety(input);
    assert.deepEqual(a, b);
    assert.equal(a.verdict, 'Looks Healthy');
    assert.equal(a.tone, 'emerald');
    assert.ok(a.score >= 85);
    assertZeroJargon(a);
  });

  it('evaluates blue-chip established Solana token as Looks Healthy', () => {
    const res = evaluateTokenSafety({
      reserveUsd: 18_500_000,
      volume24hUsd: 42_000_000,
      fdvUsd: 8_400_000_000,
      mintAuthority: 'no',
      freezeAuthority: 'no',
      isHoneypot: false,
      top10HoldersPct: 18.5,
      poolAgeDays: 420,
      gtScore: 92,
    });

    assert.equal(res.verdict, 'Looks Healthy');
    assert.equal(res.tone, 'emerald');
    assert.equal(res.pills.safety, 'Supply locked');
    assert.ok(res.pills.liquidity.includes('Easy to trade'));
    assert.ok(res.flags.length === 0);
    assertZeroJargon(res);
  });

  it('flags honeypot tokens as High Risk regardless of liquidity or volume', () => {
    const res = evaluateTokenSafety({
      reserveUsd: 5_000_000,
      volume24hUsd: 10_000_000,
      fdvUsd: 20_000_000,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: true,
      top10HoldersPct: 15,
      poolAgeDays: 180,
      gtScore: 85,
    });

    assert.equal(res.verdict, 'High Risk');
    assert.equal(res.tone, 'rose');
    assert.ok(res.score <= 10);
    assert.ok(res.flags.includes('selling_blocked'));
    assert.equal(res.pills.safety, 'Selling may be blocked');
    assertZeroJargon(res);
  });

  it('flags very low liquidity (< $10K) as High Risk', () => {
    const res = evaluateTokenSafety({
      reserveUsd: 2_400,
      volume24hUsd: 800,
      fdvUsd: 120_000,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: false,
      top10HoldersPct: 22,
      poolAgeDays: 30,
      gtScore: 60,
    });

    assert.equal(res.verdict, 'High Risk');
    assert.equal(res.tone, 'rose');
    assert.ok(res.flags.includes('very_low_cash_depth'));
    assertZeroJargon(res);
  });

  it('flags extreme top-10 holder concentration (>= 70%) as High Risk', () => {
    const res = evaluateTokenSafety({
      reserveUsd: 350_000,
      volume24hUsd: 120_000,
      fdvUsd: 4_000_000,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: false,
      top10HoldersPct: 78,
      poolAgeDays: 95,
      gtScore: 76,
    });

    assert.equal(res.verdict, 'High Risk');
    assert.equal(res.tone, 'rose');
    assert.ok(res.flags.includes('high_holder_concentration'));
    assertZeroJargon(res);
  });

  it('caps active mintAuthority or freezeAuthority to Check Carefully on otherwise solid markets', () => {
    const mintActive = evaluateTokenSafety({
      reserveUsd: 400_000,
      volume24hUsd: 180_000,
      mintAuthority: 'yes',
      freezeAuthority: null,
      isHoneypot: false,
      top10HoldersPct: 20,
      poolAgeDays: 120,
      gtScore: 80,
    });
    assert.equal(mintActive.verdict, 'Check Carefully');
    assert.equal(mintActive.tone, 'amber');
    assert.ok(mintActive.flags.includes('creator_can_create_supply'));
    assertZeroJargon(mintActive);

    const freezeActive = evaluateTokenSafety({
      reserveUsd: 400_000,
      volume24hUsd: 180_000,
      mintAuthority: null,
      freezeAuthority: 'TokenAuthWallet1111111111111111111111111111',
      isHoneypot: false,
      top10HoldersPct: 20,
      poolAgeDays: 120,
      gtScore: 80,
    });
    assert.equal(freezeActive.verdict, 'Check Carefully');
    assert.ok(freezeActive.flags.includes('transfers_can_be_paused'));
    assertZeroJargon(freezeActive);
  });

  it('marks small tokens with both mint & freeze controls active as High Risk while major regulated assets stay Check Carefully', () => {
    const smallBoth = evaluateTokenSafety({
      reserveUsd: 45_000,
      volume24hUsd: 15_000,
      mintAuthority: true,
      freezeAuthority: true,
      isHoneypot: false,
      top10HoldersPct: 35,
      poolAgeDays: 12,
      gtScore: 52,
    });
    assert.equal(smallBoth.verdict, 'High Risk');
    assertZeroJargon(smallBoth);

    const regulatedStable = evaluateTokenSafety({
      reserveUsd: 50_000_000,
      volume24hUsd: 120_000_000,
      fdvUsd: 35_000_000_000,
      mintAuthority: 'yes',
      freezeAuthority: 'yes',
      isHoneypot: false,
      top10HoldersPct: 19,
      poolAgeDays: 900,
      gtScore: 95,
    });
    assert.equal(regulatedStable.verdict, 'Check Carefully');
    assertZeroJargon(regulatedStable);
  });

  it('detects thin markets, brand-new pools, and valuation-vs-depth mismatches', () => {
    const thinAndNew = evaluateTokenSafety({
      reserveUsd: 22_000,
      volume24hUsd: 18_000,
      fdvUsd: 25_000_000,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: false,
      top10HoldersPct: 34,
      poolAgeDays: 0.8,
      gtScore: 55,
    });

    assert.notEqual(thinAndNew.verdict, 'Looks Healthy');
    assert.ok(thinAndNew.flags.includes('thin_market'));
    assert.ok(thinAndNew.flags.includes('brand_new_market'));
    assert.ok(thinAndNew.flags.includes('valuation_vs_depth_mismatch'));
    assertZeroJargon(thinAndNew);
  });

  it('never marks empty/unknown input as Looks Healthy', () => {
    const empty = evaluateTokenSafety({});
    assert.equal(empty.verdict, 'Check Carefully');
    assert.equal(empty.score, 50);
    assertZeroJargon(empty);
  });

  it('evaluates CoinGeckoFullTokenCheck via evaluateFullTokenCheckSafety wrapper', () => {
    const mockCheck: CoinGeckoFullTokenCheck = {
      address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      name: 'Jupiter',
      symbol: 'JUP',
      priceUsd: 0.84,
      fdvUsd: 8_400_000_000,
      marketCapUsd: 1_100_000_000,
      volume24hUsd: 42_000_000,
      reserveUsd: 18_500_000,
      priceChange24h: 4.2,
      imageUrl: null,
      decimals: 6,
      coingeckoCoinId: 'jupiter-exchange-solana',
      topPoolAddress: 'C1MgLjobfoLeoKZPDkQ44gQ5L71gS2v6jV2P8kF2m9xR',
      topPools: [],
      poolAgeDays: 365,
      stale: false,
      security: {
        address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        gtScore: 91,
        gtScoreDetails: null,
        mintAuthority: 'no',
        freezeAuthority: 'no',
        isHoneypot: false,
        developerHoldingPct: 0.5,
        top10HoldersPct: 18.5,
        holdersCount: 400000,
        holderDistribution: { top10: 18.5, next11To20: 7, next21To40: 9, rest: 65.5 },
        imageUrl: null,
        coingeckoCoinId: 'jupiter-exchange-solana',
        websites: [],
        description: null,
      },
      topHolders: [],
      topHoldersAvailable: false,
    };

    const res = evaluateFullTokenCheckSafety(mockCheck);
    assert.equal(res.verdict, 'Looks Healthy');
    assertZeroJargon(res);
  });

  it('formats compact USD cleanly', () => {
    assert.equal(formatCompactUsd(1_250_000_000), '$1.25B');
    assert.equal(formatCompactUsd(4_200_000), '$4.2M');
    assert.equal(formatCompactUsd(18_400), '$18K');
    assert.equal(formatCompactUsd(420), '$420');
    assert.equal(formatCompactUsd(0.45), '$0.45');
    assert.equal(formatCompactUsd(null), 'N/A');
  });
});
