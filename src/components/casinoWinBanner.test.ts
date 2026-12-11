import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASINO_WIN_BANNER_DEFAULT_DURATION_MS,
  CASINO_WIN_BANNER_MAX_DURATION_MS,
  CASINO_WIN_BANNER_MIN_DURATION_MS,
  clampWinBannerDurationMs,
  computeWinBannerCountValue,
  formatWinBannerCerbuck,
} from './CasinoWinBanner';

test('clampWinBannerDurationMs stays strictly within the 2.5s–3.0s auto-dismiss range', () => {
  assert.equal(clampWinBannerDurationMs(), CASINO_WIN_BANNER_DEFAULT_DURATION_MS);
  assert.equal(clampWinBannerDurationMs(Number.NaN), CASINO_WIN_BANNER_DEFAULT_DURATION_MS);
  assert.equal(clampWinBannerDurationMs(900), CASINO_WIN_BANNER_MIN_DURATION_MS);
  assert.equal(clampWinBannerDurationMs(6000), CASINO_WIN_BANNER_MAX_DURATION_MS);
  assert.equal(clampWinBannerDurationMs(2749.6), 2750);
  assert.ok(
    CASINO_WIN_BANNER_DEFAULT_DURATION_MS >= 2500 &&
      CASINO_WIN_BANNER_DEFAULT_DURATION_MS <= 3000,
  );
});

test('computeWinBannerCountValue smoothly accelerates from 0 to integer & decimal CB totals', () => {
  assert.equal(computeWinBannerCountValue(250, 0), 0);
  assert.equal(computeWinBannerCountValue(250, -0.5), 0);
  assert.equal(computeWinBannerCountValue(250, 1), 250);
  assert.equal(computeWinBannerCountValue(250, 1.5), 250);

  const quarter = computeWinBannerCountValue(1000, 0.25);
  const half = computeWinBannerCountValue(1000, 0.5);
  const threeQuarters = computeWinBannerCountValue(1000, 0.75);
  assert.ok(quarter > 0 && quarter < half && half < threeQuarters && threeQuarters < 1000);
  assert.equal(Number.isInteger(quarter), true);

  // Supports 3:2 Blackjack half-CB payouts cleanly
  assert.equal(computeWinBannerCountValue(37.5, 1), 37.5);
  const midDecimal = computeWinBannerCountValue(37.5, 0.5);
  assert.ok(midDecimal > 0 && midDecimal < 37.5);

  // Never goes negative
  assert.equal(computeWinBannerCountValue(-50, 0.5), 0);
});

test('formatWinBannerCerbuck renders comma-separated integers and up to 2 decimals cleanly', () => {
  assert.equal(formatWinBannerCerbuck(0), '0');
  assert.equal(formatWinBannerCerbuck(1250), '1,250');
  assert.equal(formatWinBannerCerbuck(37.5), '37.5');
  assert.equal(formatWinBannerCerbuck(125.25), '125.25');
});
