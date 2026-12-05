import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATELIER_DROP_CYCLE_DURATION_MS,
  HANA_WEST_PLAZA_ATELIER_DROP,
  NADIA_CENTRAL_PLAZA_ATELIER_DROP,
  computeCurrentAtelierDropWindow,
  evaluateAtelierDropCountdown,
  resolveAtelierDropShowcaseItems,
  resolveCentralPlazaAtelierDropShowcaseItems,
} from './atelierDropRules';
import {
  buildCentralPlazaDepartments,
  buildWestPlazaDepartments,
} from './shopStorefrontCatalogEngine';

test('Atelier Drop countdown transitions cleanly across upcoming, live (30-day), and ended windows', () => {
  const start = Date.UTC(2026, 11, 3, 0, 0, 0);
  const end = start + ATELIER_DROP_CYCLE_DURATION_MS;
  assert.equal(ATELIER_DROP_CYCLE_DURATION_MS, 30 * 24 * 3600 * 1000);

  const upcoming = evaluateAtelierDropCountdown(start - 3661_000, start, end);
  assert.equal(upcoming.status, 'upcoming');
  assert.equal(upcoming.totalHours, 1);
  assert.equal(upcoming.minutes, 1);
  assert.equal(upcoming.seconds, 1);
  assert.equal(upcoming.compactHms, '01H : 01M : 01S');

  const live = evaluateAtelierDropCountdown(start + (3 * 3600 + 14 * 60 + 56) * 1000, start, end);
  assert.equal(live.status, 'live');
  assert.equal(live.days, 29);
  assert.equal(live.hours, 20);
  assert.equal(live.minutes, 45);
  assert.equal(live.seconds, 4);
  assert.equal(live.compactHms, '29D : 20H : 45M : 04S');

  const ended = evaluateAtelierDropCountdown(end + 5000, start, end);
  assert.equal(ended.status, 'ended');
  assert.equal(ended.remainingMs, 0);
  assert.equal(ended.compactHms, 'DROP ENDED');
});

test('computeCurrentAtelierDropWindow always produces a valid active rolling window', () => {
  const now = Date.UTC(2026, 11, 5, 15, 14, 56);
  const win = computeCurrentAtelierDropWindow(now);
  assert.ok(win.cycleIndex >= 1);
  assert.equal(win.endsAtMs - win.startsAtMs, ATELIER_DROP_CYCLE_DURATION_MS);
  assert.ok(now >= win.startsAtMs && now < win.endsAtMs);
});

test('resolveAtelierDropShowcaseItems maps 6 unique West Plaza (Hana) limited editions with RESPITE pricing', () => {
  const depts = buildWestPlazaDepartments();
  const showcase = resolveAtelierDropShowcaseItems(depts, HANA_WEST_PLAZA_ATELIER_DROP);

  assert.equal(showcase.length, 6);
  const uniqueIds = new Set(showcase.map((s) => s.catalogItem.id));
  assert.equal(uniqueIds.size, 6, 'Every Hana Atelier Drop slot must have a distinct catalog item ID');

  for (const entry of showcase) {
    assert.equal(entry.catalogItem.priceCurrency, 'RESPITE');
    assert.ok(entry.catalogItem.basePriceRespite > 0);
    assert.equal(entry.isUnlimited, true);
    assert.equal(entry.editionCap, null);
    assert.equal(entry.remainingMint, null);
    assert.ok(entry.mintedCount >= 0);
    assert.ok(
      entry.catalogItem.previewGlbPath?.includes('cerria_') &&
        entry.catalogItem.previewGlbPath?.includes('atelier'),
      `Expected Blaze Red Atelier Drop GLB for ${entry.slotId}, got ${entry.catalogItem.previewGlbPath}`,
    );
  }
});

test('resolveCentralPlazaAtelierDropShowcaseItems maps 6 unique Central Plaza (Nadia) open editions with RESPITE pricing', () => {
  const depts = buildCentralPlazaDepartments();
  const showcase = resolveCentralPlazaAtelierDropShowcaseItems(
    depts,
    NADIA_CENTRAL_PLAZA_ATELIER_DROP,
  );

  assert.equal(showcase.length, 6);
  const uniqueIds = new Set(showcase.map((s) => s.catalogItem.id));
  assert.equal(uniqueIds.size, 6, 'Every Nadia Atelier Drop slot must have a distinct catalog item ID');

  for (const entry of showcase) {
    assert.equal(entry.catalogItem.priceCurrency, 'RESPITE');
    assert.ok(entry.catalogItem.basePriceRespite > 0);
    assert.equal(entry.isUnlimited, true);
    assert.equal(entry.editionCap, null);
    assert.equal(entry.remainingMint, null);
    assert.ok(entry.mintedCount >= 0);
  }
});
