import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIVE_OPS_CONFIG,
  filterStoreItemsByLiveOps,
  isCatalogItemVisibleInOwnedInventory,
  isCatalogItemVisibleInStore,
  normalizeLiveOpsConfig,
} from './liveOpsConfig';

test('normalizeLiveOpsConfig handles snake_case DB rows and malformed input safely', () => {
  assert.deepEqual(normalizeLiveOpsConfig(null), DEFAULT_LIVE_OPS_CONFIG);

  const parsed = normalizeLiveOpsConfig({
    maintenance_enabled: true,
    maintenance_title: 'Plaza Upgrade',
    maintenance_message: 'Back in 5 minutes!',
    maintenance_eta: '~5 min',
    announcement_text: 'Spring Atelier Drop tonight at 19:00!',
    announcement_tone: 'event',
    catalog_visibility: {
      tatami_tea_table: 'retired',
      atelier_noir_set: 'hidden',
      broken_item: 'disabled',
      bad_status: 'deleted_forever',
    },
    updated_by: 'admin@cerria.app',
  });

  assert.equal(parsed.maintenanceEnabled, true);
  assert.equal(parsed.maintenanceTitle, 'Plaza Upgrade');
  assert.equal(parsed.announcementTone, 'event');
  assert.deepEqual(parsed.catalogVisibility, {
    tatami_tea_table: 'retired',
    atelier_noir_set: 'hidden',
    broken_item: 'disabled',
  });
});

test('catalog lifecycle visibility enforces retired items stay in owned inventory while hidden from store', () => {
  const cfg = normalizeLiveOpsConfig({
    catalogVisibility: {
      tatami_tea_table: 'retired',
      atelier_noir_set: 'hidden',
      glitch_chair: 'disabled',
    },
  });

  // Active item (default)
  assert.equal(isCatalogItemVisibleInStore(cfg, ['sakura_bonsai_pot']), true);
  assert.equal(isCatalogItemVisibleInOwnedInventory(cfg, ['sakura_bonsai_pot']), true);

  // Retired item: hidden from store, preserved for existing owners!
  assert.equal(isCatalogItemVisibleInStore(cfg, ['tatami_tea_table', 'wp_furn_tatami_tea_table']), false);
  assert.equal(isCatalogItemVisibleInOwnedInventory(cfg, ['tatami_tea_table']), true);

  // Hidden (WIP) & Disabled (hotfix): hidden everywhere
  assert.equal(isCatalogItemVisibleInStore(cfg, ['atelier_noir_set']), false);
  assert.equal(isCatalogItemVisibleInOwnedInventory(cfg, ['atelier_noir_set']), false);
  assert.equal(isCatalogItemVisibleInStore(cfg, ['glitch_chair']), false);
  assert.equal(isCatalogItemVisibleInOwnedInventory(cfg, ['glitch_chair']), false);

  const filtered = filterStoreItemsByLiveOps(
    [
      { id: 'wp_furn_sakura_bonsai_pot', linkedInventoryItemId: 'sakura_bonsai_pot' },
      { id: 'wp_furn_tatami_tea_table', linkedInventoryItemId: 'tatami_tea_table' },
      { id: 'wp_drop_atelier', linkedInventoryItemId: 'atelier_noir_set' },
    ],
    cfg,
  );
  assert.deepEqual(
    filtered.map((x) => x.linkedInventoryItemId),
    ['sakura_bonsai_pot'],
  );
});
