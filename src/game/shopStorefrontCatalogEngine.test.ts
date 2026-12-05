import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEACHFRONT_HARBOR_THEME,
  buildBeachfrontHarborDepartments,
  canEditStorefrontConfig,
  createDefaultLotStorefrontConfig,
  isLegacyMockupStorefrontConfig,
  resolveLotStorefrontConfig,
} from './shopStorefrontCatalogEngine';
import { getGiftCatalogItem, isGiftPickerEligibleItem } from './npcGiftEngine';
import { resolveBillboardBannerPalette } from './shopStorefrontBillboard';

test('createDefaultLotStorefrontConfig returns clean In-Development storefront defaults without mockup products', () => {
  const cfg = createDefaultLotStorefrontConfig('lot-n-01', 'glass_corner_3story');

  assert.equal(cfg.lotId, 'lot-n-01');
  assert.equal(cfg.buildingFormId, 'glass_corner_3story');
  assert.equal(cfg.brandName, 'My Storefront N-01');
  assert.deepEqual(cfg.items, []);
  assert.equal(cfg.userCustomized, false);
  assert.equal(cfg.bannerTheme, 'dark');
  assert.ok(!cfg.brandName.includes('Circuit'));
  assert.ok(!cfg.heroHeadlineLines.join(' ').includes('Future Tech'));

  // Flagship NPC hubs remain completely populated
  const westPlaza = createDefaultLotStorefrontConfig('WEST-PLAZA', 'brick_rooftop_deck');
  assert.ok(westPlaza.items.length > 0);
  const centralPlaza = createDefaultLotStorefrontConfig('CENTRAL-PLAZA', 'brick_rooftop_deck');
  assert.ok(centralPlaza.items.length > 0);
});

test('isLegacyMockupStorefrontConfig upgrades untouched mockup storefronts while preserving owner customizations', () => {
  const untouchedMockup = {
    lotId: 'lot-n-01',
    buildingFormId: 'glass_corner_3story' as const,
    brandName: 'Circuit & Byte N-01',
    heroHeadlineLines: ['Future', 'Tech &', 'Sound'] as [string, string, string],
    seasonHeadline: 'Next-Gen Tech',
    userCustomized: false,
    items: [{ id: 'fake_1' }] as never[],
  };
  assert.equal(isLegacyMockupStorefrontConfig(untouchedMockup), true);

  const resolvedUpgraded = resolveLotStorefrontConfig(
    { 'lot-n-01': untouchedMockup as never },
    'lot-n-01',
    'glass_corner_3story',
  );
  assert.equal(resolvedUpgraded.brandName, 'My Storefront N-01');
  assert.deepEqual(resolvedUpgraded.items, []);

  // Explicitly owner-customized stores stay intact even with custom title & empty items
  const ownerCustomized = {
    ...createDefaultLotStorefrontConfig('lot-n-02', 'canopy_storefront_2story'),
    brandName: 'Kopi Cerria Pagi',
    heroHeadlineLines: ['Atelier', 'Resale', 'Corner'] as [string, string, string],
    bannerTheme: 'emerald' as const,
    userCustomized: true,
    items: [],
  };
  assert.equal(isLegacyMockupStorefrontConfig(ownerCustomized), false);
  const resolvedCustom = resolveLotStorefrontConfig(
    { 'lot-n-02': ownerCustomized },
    'lot-n-02',
    'canopy_storefront_2story',
  );
  assert.equal(resolvedCustom.brandName, 'Kopi Cerria Pagi');
  assert.equal(resolvedCustom.bannerTheme, 'emerald');
  assert.equal(resolvedCustom.userCustomized, true);
  assert.deepEqual(resolvedCustom.items, []);
});

test('canEditStorefrontConfig strictly allows only the building owner outside visitor preview and district hubs', () => {
  assert.equal(
    canEditStorefrontConfig({ lotId: 'lot-n-01', isOwner: true, previewAsVisitor: false }),
    true,
  );
  assert.equal(
    canEditStorefrontConfig({ lotId: 'lot-n-01', isOwner: false, previewAsVisitor: false }),
    false,
  );
  assert.equal(
    canEditStorefrontConfig({ lotId: 'lot-n-01', isOwner: true, previewAsVisitor: true }),
    false,
  );
  assert.equal(
    canEditStorefrontConfig({ lotId: 'WEST-PLAZA', isOwner: true, previewAsVisitor: false }),
    false,
  );
  assert.equal(
    canEditStorefrontConfig({ lotId: 'CENTRAL-PLAZA', isOwner: true, previewAsVisitor: false }),
    false,
  );
});

test('resolveBillboardBannerPalette resolves explicit theme and building fallback', () => {
  assert.equal(resolveBillboardBannerPalette(undefined, 'glass_corner_3story').id, 'dark');
  assert.equal(resolveBillboardBannerPalette(undefined, 'canopy_storefront_2story').id, 'cream');
  assert.equal(resolveBillboardBannerPalette('rose', 'glass_corner_3story').id, 'rose');
});

test('Beachfront Harbor Hub provides coastal theme, non-crypto fishing gear, beachwear, and giftable Beach Bar drinks', () => {
  const harborCfg = createDefaultLotStorefrontConfig('BEACHFRONT-HARBOR', 'canopy_storefront_2story');
  assert.equal(harborCfg.lotId, 'BEACHFRONT-HARBOR');
  assert.equal(harborCfg.managerNpcName, 'Kai');
  assert.equal(
    canEditStorefrontConfig({ lotId: 'BEACHFRONT-HARBOR', isOwner: true, previewAsVisitor: false }),
    false,
  );
  assert.equal(BEACHFRONT_HARBOR_THEME.accentHex, '#0E8A96');

  const depts = buildBeachfrontHarborDepartments();
  assert.equal(depts.fishing_gear.items.length, 6);
  for (const gear of depts.fishing_gear.items) {
    assert.ok(!/\bNFT\b/i.test(gear.title), `Expected non-crypto fishing gear title, got: ${gear.title}`);
  }
  assert.ok(depts.beachwear.items.length >= 4);
  assert.equal(depts.beach_bar.items.length, 6);
  for (const drink of depts.beach_bar.items) {
    assert.ok(drink.linkedInventoryItemId);
    const gift = getGiftCatalogItem(drink.linkedInventoryItemId);
    assert.ok(gift, `Beach Bar drink ${drink.title} must be registered in gift catalog`);
    assert.equal(isGiftPickerEligibleItem(gift), true);
  }
});
