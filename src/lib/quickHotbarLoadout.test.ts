import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUICK_HOTBAR_SLOT_COUNT,
  STARTER_FISHING_ROD_HOTBAR_ID,
  createDefaultHotbarSlots,
  makeGearHotbarId,
  makeGiftHotbarId,
  makeScooterHotbarId,
  moveHotbarSlot,
  pinItemToHotbar,
  sanitizeHotbarSlots,
  sortPocketItems,
  unpinHotbarSlot,
  unpinItemFromHotbar,
  type QuickHotbarItemDescriptor,
} from './quickHotbarLoadout';

describe('quickHotbarLoadout (5-slot quick bar + My Things sorting)', () => {
  const sampleItems: QuickHotbarItemDescriptor[] = [
    {
      id: STARTER_FISHING_ROD_HOTBAR_ID,
      kind: 'fishing_rod',
      label: 'Fishing Rod',
      shortLabel: 'Rod',
    },
    {
      id: makeScooterHotbarId('push_kick_scooter'),
      kind: 'scooter',
      label: 'Push Scooter',
      shortLabel: 'Scooter',
      scooterKind: 'push_kick_scooter',
    },
    {
      id: makeGiftHotbarId('rose_bouquet'),
      kind: 'gift',
      label: 'Velvet Rose Bouquet',
      shortLabel: 'Rose',
      giftItemId: 'rose_bouquet',
      qty: 3,
    },
    {
      id: makeGearHotbarId('fishing_lure_luminous_minnow'),
      kind: 'fishing_gear',
      label: 'Luminous Minnow Lure Box',
      shortLabel: 'Lure',
      gearId: 'fishing_lure_luminous_minnow',
      qty: 1,
    },
    {
      id: makeGearHotbarId('fishing_rod_golden_kraken'),
      kind: 'fishing_gear',
      label: 'Poseidon Golden Kraken Rod',
      shortLabel: 'Kraken',
      gearId: 'fishing_rod_golden_kraken',
      qty: 1,
    },
    {
      id: makeGearHotbarId('fishing_cooler_marine_ice'),
      kind: 'fishing_gear',
      label: 'Shoreline Marine Ice Cooler',
      shortLabel: 'Cooler',
      gearId: 'fishing_cooler_marine_ice',
      qty: 1,
    },
    {
      id: makeGearHotbarId('fishing_sonar_fishfinder'),
      kind: 'fishing_gear',
      label: 'Shoreline Sonar Fishfinder',
      shortLabel: 'Sonar',
      gearId: 'fishing_sonar_fishfinder',
      qty: 1,
    },
  ];

  it('creates smart defaults with 5 slots and Fishing Rod in slot 1', () => {
    assert.equal(QUICK_HOTBAR_SLOT_COUNT, 5);
    const defaults = createDefaultHotbarSlots(sampleItems);
    assert.deepEqual(defaults, [STARTER_FISHING_ROD_HOTBAR_ID, null, null, null, null]);
  });

  it('pins up to 5 items, reorders (moves left/right), unpins, and sanitizes hotbar slots cleanly', () => {
    let slots = createDefaultHotbarSlots(sampleItems);
    slots = pinItemToHotbar(slots, makeGiftHotbarId('rose_bouquet'));
    slots = pinItemToHotbar(slots, makeGearHotbarId('fishing_lure_luminous_minnow'));
    slots = pinItemToHotbar(slots, makeGearHotbarId('fishing_rod_golden_kraken'));
    slots = pinItemToHotbar(slots, makeGearHotbarId('fishing_cooler_marine_ice'));
    assert.deepEqual(slots, [
      STARTER_FISHING_ROD_HOTBAR_ID,
      makeGiftHotbarId('rose_bouquet'),
      makeGearHotbarId('fishing_lure_luminous_minnow'),
      makeGearHotbarId('fishing_rod_golden_kraken'),
      makeGearHotbarId('fishing_cooler_marine_ice'),
    ]);

    // Pinning a 6th item replaces the 5th slot cleanly
    slots = pinItemToHotbar(slots, makeGearHotbarId('fishing_sonar_fishfinder'));
    assert.equal(slots[4], makeGearHotbarId('fishing_sonar_fishfinder'));

    // Move gift from slot 1 -> slot 0 (swaps with Fishing Rod)
    slots = moveHotbarSlot(slots, 1, -1);
    assert.equal(slots[0], makeGiftHotbarId('rose_bouquet'));
    assert.equal(slots[1], STARTER_FISHING_ROD_HOTBAR_ID);

    // Unpin by item ID and by slot index
    slots = unpinItemFromHotbar(slots, makeGiftHotbarId('rose_bouquet'));
    assert.equal(slots[0], null);
    slots = unpinHotbarSlot(slots, 4);
    assert.equal(slots[4], null);

    // Sanitize handles legacy 4-slot arrays and strips unavailable/duplicate IDs
    const available = new Set(sampleItems.map((i) => i.id));
    const cleaned = sanitizeHotbarSlots(
      [STARTER_FISHING_ROD_HOTBAR_ID, 'nonexistent_item', STARTER_FISHING_ROD_HOTBAR_ID, null],
      available,
    );
    assert.deepEqual(cleaned, [STARTER_FISHING_ROD_HOTBAR_ID, null, null, null, null]);
  });

  it('sorts pocket items by pinned slot order, quantity, or name A-Z', () => {
    const slots = [
      makeGiftHotbarId('rose_bouquet'),
      STARTER_FISHING_ROD_HOTBAR_ID,
      null,
      null,
      makeGearHotbarId('fishing_sonar_fishfinder'),
    ] as const;

    const list = [
      { hotbarId: makeGearHotbarId('fishing_lure_luminous_minnow'), name: 'Luminous Minnow', qty: 1 },
      { hotbarId: makeGearHotbarId('fishing_sonar_fishfinder'), name: 'Shoreline Sonar', qty: 1 },
      { hotbarId: STARTER_FISHING_ROD_HOTBAR_ID, name: 'Fishing Rod', qty: 1 },
      { hotbarId: makeGiftHotbarId('rose_bouquet'), name: 'Velvet Rose', qty: 5 },
    ];

    assert.deepEqual(
      sortPocketItems(list, 'pinned', slots).map((i) => i.name),
      ['Velvet Rose', 'Fishing Rod', 'Shoreline Sonar', 'Luminous Minnow'],
    );
    assert.deepEqual(
      sortPocketItems(list, 'name', slots).map((i) => i.name),
      ['Fishing Rod', 'Luminous Minnow', 'Shoreline Sonar', 'Velvet Rose'],
    );
    assert.deepEqual(
      sortPocketItems(list, 'qty', slots).map((i) => i.name),
      ['Velvet Rose', 'Fishing Rod', 'Luminous Minnow', 'Shoreline Sonar'],
    );
  });
});
