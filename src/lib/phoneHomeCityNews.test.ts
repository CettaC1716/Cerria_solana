import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCityNewsCardSummary,
  buildOrderedWalletBalances,
  CANONICAL_BALANCE_ORDER,
} from './phoneHomeCityNews';

describe('phoneHomeCityNews & Solana balance ordering', () => {
  it('orders wallet balances as RESPITE first, then SOL (with CoinGecko USD & USDC sub-balance), then CERBUCK & CERCOIN', () => {
    assert.deepEqual(CANONICAL_BALANCE_ORDER.slice(0, 3), ['RESPITE', 'SOL', 'CERBUCK']);

    const rows = buildOrderedWalletBalances({
      respiteBalance: 420,
      solBalance: 1.5,
      usdcBalance: 12.5,
      solUsdPrice: 150,
      cerbuckBalance: 980,
      cercoinBalance: 35,
      includeCercoin: true,
    });
    assert.deepEqual(
      rows.map((r) => r.id),
      ['RESPITE', 'SOL', 'CERBUCK', 'CERCOIN'],
    );
    assert.equal(rows[0].formattedAmount, '420');
    assert.equal(rows[0].usdEstimateText, '≈ $4.20');
    assert.equal(rows[1].formattedAmount, '1.50');
    assert.equal(rows[1].usdEstimateText, '≈ $237.50');
    assert.equal(rows[1].subBalanceText, '+ 12.50 USDC');
    assert.equal(rows[2].formattedAmount, '980');
    assert.equal(rows[3].formattedAmount, '35');
  });

  it('prefers newer unread city letter and routes to letters', () => {
    const summary = buildCityNewsCardSummary({
      latestPost: {
        text: 'Sunset hangout at Central Plaza',
        authorName: 'Hana',
        location: 'Central Plaza',
        createdAtMs: 1_700_000_000_000,
      },
      latestUnreadLetter: {
        title: 'Welcome gift from Cerria City Hall',
        createdAt: new Date(1_700_000_050_000).toISOString(),
        isRead: false,
      },
    });
    assert.equal(summary.targetApp, 'letters');
    assert.equal(summary.headline, 'Welcome gift from Cerria City Hall');
  });

  it('shows latest City Feed post and routes to city_feed when newer', () => {
    const summary = buildCityNewsCardSummary({
      latestPost: {
        text: 'Night market opens by the beach!',
        authorName: 'Kai',
        location: 'East Beach',
        createdAtMs: 1_700_000_100_000,
      },
      latestUnreadLetter: {
        title: 'Older letter',
        createdAt: new Date(1_700_000_010_000).toISOString(),
        isRead: false,
      },
    });
    assert.equal(summary.targetApp, 'city_feed');
    assert.equal(summary.headline, 'Night market opens by the beach!');
    assert.equal(summary.subtitle, 'Kai · East Beach');
  });

  it('provides a city pulse fallback when no posts or letters exist yet', () => {
    const summary = buildCityNewsCardSummary({ onlinePeersCount: 4 });
    assert.equal(summary.targetApp, 'city_feed');
    assert.equal(summary.headline, '4 neighbors out in Cerria');

    const emptySummary = buildCityNewsCardSummary({ onlinePeersCount: 0 });
    assert.equal(emptySummary.headline, 'Cerria City Pulse');
  });
});
