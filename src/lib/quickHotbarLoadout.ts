/**
 * Pure 5-slot Quick Hotbar Loadout & Inventory Sorting Engine.
 * Links the bottom HUD Quick Bar (Slots 1–5) with the player's Pocket Bag (My Things).
 */

import type { UrbanScooterKind } from '../game/cerriaUrbanScooterRules';

export const QUICK_HOTBAR_SLOT_COUNT = 5;
export const QUICK_HOTBAR_STORAGE_KEY = 'bb_quick_hotbar_slots_v2';

export type QuickHotbarSlotId = string | null;
export type QuickHotbarSlots = [
  QuickHotbarSlotId,
  QuickHotbarSlotId,
  QuickHotbarSlotId,
  QuickHotbarSlotId,
  QuickHotbarSlotId,
];

export type QuickHotbarItemKind = 'fishing_rod' | 'fishing_gear' | 'scooter' | 'gift';

export interface QuickHotbarItemDescriptor {
  id: string;
  kind: QuickHotbarItemKind;
  label: string;
  shortLabel: string;
  /** Underlying scooter kind when kind === 'scooter' */
  scooterKind?: UrbanScooterKind;
  /** Underlying gift itemId when kind === 'gift' */
  giftItemId?: string;
  /** Underlying merchant gear id when kind === 'fishing_gear' */
  gearId?: string;
  /** Quantity badge when > 1 */
  qty?: number;
}

export type MyThingsSortMode = 'pinned' | 'name' | 'qty';

export const STARTER_FISHING_ROD_HOTBAR_ID = 'tool:fishing_rod';

export function makeGearHotbarId(gearId: string): string {
  return `gear:${gearId}`;
}

export function makeScooterHotbarId(scooterKind: UrbanScooterKind): string {
  return `scooter:${scooterKind}`;
}

export function makeGiftHotbarId(giftItemId: string): string {
  return `gift:${giftItemId}`;
}

export function createDefaultHotbarSlots(
  availableItems: readonly QuickHotbarItemDescriptor[],
): QuickHotbarSlots {
  const slots: QuickHotbarSlots = [null, null, null, null, null];
  const hasRod = availableItems.some((item) => item.id === STARTER_FISHING_ROD_HOTBAR_ID);
  if (hasRod) {
    slots[0] = STARTER_FISHING_ROD_HOTBAR_ID;
  }
  return slots;
}

/**
 * Ensures hotbar slots always have length 5, no duplicates, and only reference
 * currently owned/available items.
 */
export function sanitizeHotbarSlots(
  rawSlots: readonly (string | null | undefined)[] | null | undefined,
  availableIds: ReadonlySet<string>,
): QuickHotbarSlots {
  const result: QuickHotbarSlots = [null, null, null, null, null];
  if (!Array.isArray(rawSlots)) return result;

  const seen = new Set<string>();
  for (let i = 0; i < QUICK_HOTBAR_SLOT_COUNT; i++) {
    const candidate = rawSlots[i];
    if (
      typeof candidate === 'string' &&
      candidate.trim().length > 0 &&
      availableIds.has(candidate) &&
      !seen.has(candidate)
    ) {
      result[i] = candidate;
      seen.add(candidate);
    }
  }
  return result;
}

export function getHotbarSlotIndex(slots: readonly QuickHotbarSlotId[], itemId: string): number {
  return slots.findIndex((id) => id === itemId);
}

/**
 * Pins an item into the first open slot (or replaces the last slot if all 5 are full).
 * If the item is already pinned, returns the slots unchanged (or swaps with preferredSlotIndex).
 */
export function pinItemToHotbar(
  slots: readonly QuickHotbarSlotId[],
  itemId: string,
  preferredSlotIndex?: number,
): QuickHotbarSlots {
  const next: QuickHotbarSlots = [
    slots[0] ?? null,
    slots[1] ?? null,
    slots[2] ?? null,
    slots[3] ?? null,
    slots[4] ?? null,
  ];
  const existingIdx = next.indexOf(itemId);
  if (existingIdx !== -1) {
    if (
      typeof preferredSlotIndex === 'number' &&
      preferredSlotIndex >= 0 &&
      preferredSlotIndex < QUICK_HOTBAR_SLOT_COUNT &&
      preferredSlotIndex !== existingIdx
    ) {
      const displaced = next[preferredSlotIndex];
      next[preferredSlotIndex] = itemId;
      next[existingIdx] = displaced;
    }
    return next;
  }

  if (
    typeof preferredSlotIndex === 'number' &&
    preferredSlotIndex >= 0 &&
    preferredSlotIndex < QUICK_HOTBAR_SLOT_COUNT
  ) {
    next[preferredSlotIndex] = itemId;
    return next;
  }

  const emptyIdx = next.indexOf(null);
  if (emptyIdx !== -1) {
    next[emptyIdx] = itemId;
  } else {
    next[QUICK_HOTBAR_SLOT_COUNT - 1] = itemId;
  }
  return next;
}

export function unpinHotbarSlot(
  slots: readonly QuickHotbarSlotId[],
  slotIndex: number,
): QuickHotbarSlots {
  const next: QuickHotbarSlots = [
    slots[0] ?? null,
    slots[1] ?? null,
    slots[2] ?? null,
    slots[3] ?? null,
    slots[4] ?? null,
  ];
  if (slotIndex >= 0 && slotIndex < QUICK_HOTBAR_SLOT_COUNT) {
    next[slotIndex] = null;
  }
  return next;
}

export function unpinItemFromHotbar(
  slots: readonly QuickHotbarSlotId[],
  itemId: string,
): QuickHotbarSlots {
  const idx = slots.indexOf(itemId);
  if (idx === -1) {
    return [
      slots[0] ?? null,
      slots[1] ?? null,
      slots[2] ?? null,
      slots[3] ?? null,
      slots[4] ?? null,
    ];
  }
  return unpinHotbarSlot(slots, idx);
}

/**
 * Swaps a slot with its left (-1) or right (+1) neighbor to reorder the Quick Bar.
 */
export function moveHotbarSlot(
  slots: readonly QuickHotbarSlotId[],
  slotIndex: number,
  direction: -1 | 1,
): QuickHotbarSlots {
  const next: QuickHotbarSlots = [
    slots[0] ?? null,
    slots[1] ?? null,
    slots[2] ?? null,
    slots[3] ?? null,
    slots[4] ?? null,
  ];
  const targetIdx = slotIndex + direction;
  if (
    slotIndex < 0 ||
    slotIndex >= QUICK_HOTBAR_SLOT_COUNT ||
    targetIdx < 0 ||
    targetIdx >= QUICK_HOTBAR_SLOT_COUNT
  ) {
    return next;
  }
  const temp = next[targetIdx];
  next[targetIdx] = next[slotIndex];
  next[slotIndex] = temp;
  return next;
}

export function readStoredHotbarSlots(): QuickHotbarSlots | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(QUICK_HOTBAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return [
      typeof parsed[0] === 'string' ? parsed[0] : null,
      typeof parsed[1] === 'string' ? parsed[1] : null,
      typeof parsed[2] === 'string' ? parsed[2] : null,
      typeof parsed[3] === 'string' ? parsed[3] : null,
      typeof parsed[4] === 'string' ? parsed[4] : null,
    ];
  } catch {
    return null;
  }
}

export function writeStoredHotbarSlots(slots: QuickHotbarSlots): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUICK_HOTBAR_STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Generic game-inventory sorting helper supporting:
 * - 'pinned': Hotbar Slot 1..5 first, then active/equipped, then A-Z
 * - 'name': Alphabetical A-Z
 * - 'qty': Highest quantity first, then A-Z
 */
export function sortPocketItems<
  T extends { hotbarId?: string; name: string; qty?: number; isActive?: boolean },
>(items: readonly T[], sortMode: MyThingsSortMode, hotbarSlots: readonly QuickHotbarSlotId[]): T[] {
  return [...items].sort((a, b) => {
    if (sortMode === 'pinned') {
      const slotA = a.hotbarId ? getHotbarSlotIndex(hotbarSlots, a.hotbarId) : -1;
      const slotB = b.hotbarId ? getHotbarSlotIndex(hotbarSlots, b.hotbarId) : -1;
      const pinnedA = slotA !== -1;
      const pinnedB = slotB !== -1;
      if (pinnedA !== pinnedB) return pinnedA ? -1 : 1;
      if (pinnedA && pinnedB && slotA !== slotB) return slotA - slotB;
      if (Boolean(a.isActive) !== Boolean(b.isActive)) return a.isActive ? -1 : 1;
      return a.name.localeCompare(b.name);
    }
    if (sortMode === 'qty') {
      const qtyDiff = (b.qty ?? 1) - (a.qty ?? 1);
      if (qtyDiff !== 0) return qtyDiff;
      return a.name.localeCompare(b.name);
    }
    return a.name.localeCompare(b.name);
  });
}
