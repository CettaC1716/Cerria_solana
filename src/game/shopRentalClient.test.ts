import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyLotRentalStore, MS_PER_DAY } from './shopRentalEngine';
import {
  applyPaidLotRentalExtension,
  applyPaidLotRentalRecord,
} from './shopRentalClient';

test('applyPaidLotRentalRecord locks paid RESPITE rate and rejects unauthenticated or occupied lots', () => {
  const empty = createEmptyLotRentalStore();
  const t0 = 1_700_000_000_000;

  // Unauthenticated cannot rent in production paid flow
  const noAcct = applyPaidLotRentalRecord({
    store: empty,
    lotId: 'lot-n-06',
    accountId: '',
    amountRespite: 50,
    termDays: 30,
    gracePeriodDays: 3,
    nowMs: t0,
  });
  assert.equal(noAcct.ok, false);

  const paid = applyPaidLotRentalRecord({
    store: empty,
    lotId: 'lot-n-06',
    accountId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    amountRespite: 50,
    termDays: 30,
    gracePeriodDays: 3,
    nowMs: t0,
  });
  assert.equal(paid.ok, true);
  if (!paid.ok) return;

  assert.equal(paid.record.renterAccountId, 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru');
  assert.equal(paid.record.lockedRentRespite, 50);
  assert.equal(paid.record.termDays, 30);
  assert.equal(paid.record.gracePeriodDays, 3);
  assert.equal(paid.record.expiresAtMs, t0 + 30 * MS_PER_DAY);

  // Another account cannot rent while active
  const second = applyPaidLotRentalRecord({
    store: paid.store,
    lotId: 'lot-n-06',
    accountId: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz',
    amountRespite: 50,
    termDays: 30,
    gracePeriodDays: 3,
    nowMs: t0 + 5 * MS_PER_DAY,
  });
  assert.equal(second.ok, false);
});

test('applyPaidLotRentalExtension extends from current expiry and enforces renter ownership', () => {
  const empty = createEmptyLotRentalStore();
  const t0 = 1_700_000_000_000;
  const paid = applyPaidLotRentalRecord({
    store: empty,
    lotId: 'lot-n-06',
    accountId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    amountRespite: 50,
    termDays: 30,
    gracePeriodDays: 3,
    nowMs: t0,
  });
  assert.equal(paid.ok, true);
  if (!paid.ok) return;

  const wrongOwner = applyPaidLotRentalExtension({
    store: paid.store,
    lotId: 'lot-n-06',
    accountId: 'DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz',
    termDays: 30,
    nowMs: t0 + 10 * MS_PER_DAY,
  });
  assert.equal(wrongOwner.ok, false);

  const extended = applyPaidLotRentalExtension({
    store: paid.store,
    lotId: 'lot-n-06',
    accountId: 'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    termDays: 30,
    nowMs: t0 + 10 * MS_PER_DAY,
  });
  assert.equal(extended.ok, true);
  if (!extended.ok) return;

  // Extended from t0 + 30d -> t0 + 60d (never truncates remaining 20 days)
  assert.equal(extended.record.expiresAtMs, t0 + 60 * MS_PER_DAY);
  assert.equal(extended.record.lockedRentRespite, 50);
});
