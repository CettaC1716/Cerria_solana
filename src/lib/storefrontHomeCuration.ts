export const STORE_SALES_STORAGE_KEY = 'bb_storefront_item_sales_v1';

export type StoreItemSalesMap = Record<string, number>;

export function readStoreSalesCounts(): StoreItemSalesMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STORE_SALES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: StoreItemSalesMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = Math.floor(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordStoreItemSales(
  entries: ReadonlyArray<{ itemId: string; quantity: number }>,
  existing?: StoreItemSalesMap,
): StoreItemSalesMap {
  const next: StoreItemSalesMap = { ...(existing ?? readStoreSalesCounts()) };
  for (const entry of entries) {
    const qty = Math.max(1, Math.floor(entry.quantity || 1));
    if (!entry.itemId) continue;
    next[entry.itemId] = (next[entry.itemId] ?? 0) + qty;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORE_SALES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

function hashStringWithSeed(input: string, seed: number): number {
  let h = (2166136261 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  h ^= h >>> 15;
  return h >>> 0;
}

function seededSort<T extends { id: string }>(items: readonly T[], seed: number): T[] {
  return [...items].sort((a, b) => {
    const ha = hashStringWithSeed(a.id, seed);
    const hb = hashStringWithSeed(b.id, seed);
    if (ha !== hb) return ha - hb;
    return a.id.localeCompare(b.id);
  });
}

export interface DynamicHomeShowcaseOptions<T extends { id: string }> {
  departmentBuckets: ReadonlyArray<ReadonlyArray<T>>;
  getUnitPrice: (item: T) => number;
  isOwned: (item: T) => boolean;
  salesCounts: StoreItemSalesMap;
  rotationSeed: number;
  bestsellerCount?: number;
  featuredCount?: number;
}

export interface DynamicHomeShowcaseResult<T> {
  heroItem: T | null;
  bestsellers: T[];
  featured: T[];
}

/**
 * Selects a dynamic, cross-department Home showcase (Hero + 4 Bestsellers + 4 Featured Goods).
 * - Filters out 0-price starter items whenever paid items exist.
 * - Promotes real purchased items into Bestsellers while rotating picks on each visit/refresh.
 * - Guarantees full 4+4 slots (up to total distinct catalog items) with zero duplicates.
 */
export function selectDynamicHomeShowcase<T extends { id: string }>({
  departmentBuckets,
  getUnitPrice,
  isOwned,
  salesCounts,
  rotationSeed,
  bestsellerCount = 4,
  featuredCount = 4,
}: DynamicHomeShowcaseOptions<T>): DynamicHomeShowcaseResult<T> {
  const seenAll = new Set<string>();
  const allItems: T[] = [];
  const normalizedBuckets: T[][] = [];

  for (const bucket of departmentBuckets) {
    const cleanBucket: T[] = [];
    for (const item of bucket) {
      if (!item || seenAll.has(item.id)) continue;
      seenAll.add(item.id);
      allItems.push(item);
      cleanBucket.push(item);
    }
    if (cleanBucket.length > 0) {
      normalizedBuckets.push(cleanBucket);
    }
  }

  if (allItems.length === 0) {
    return { heroItem: null, bestsellers: [], featured: [] };
  }

  const paidItems = allItems.filter((it) => getUnitPrice(it) > 0);
  const freeItems = allItems.filter((it) => getUnitPrice(it) <= 0);
  const usedIds = new Set<string>();

  const pickBestFromPool = (pool: readonly T[], seed: number, preferUnowned: boolean): T | null => {
    const candidates = pool.filter((it) => !usedIds.has(it.id));
    if (candidates.length === 0) return null;
    if (preferUnowned) {
      const unowned = candidates.filter((it) => !isOwned(it));
      if (unowned.length > 0) {
        return seededSort(unowned, seed)[0] ?? null;
      }
    }
    return seededSort(candidates, seed)[0] ?? null;
  };

  // 1. Bestsellers: lead with up to 2 genuinely purchased paid items, then diversify across departments
  const bestsellers: T[] = [];
  const purchasedPaid = paidItems
    .filter((it) => (salesCounts[it.id] ?? 0) > 0)
    .sort((a, b) => {
      const diff = (salesCounts[b.id] ?? 0) - (salesCounts[a.id] ?? 0);
      if (diff !== 0) return diff;
      return hashStringWithSeed(a.id, rotationSeed) - hashStringWithSeed(b.id, rotationSeed);
    });

  for (const item of purchasedPaid.slice(0, Math.min(2, bestsellerCount))) {
    usedIds.add(item.id);
    bestsellers.push(item);
  }

  const bucketOrderBestsellers = normalizedBuckets
    .map((bucket, idx) => ({
      bucket,
      rank: hashStringWithSeed(`dept_best_${idx}`, rotationSeed),
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.bucket);

  for (const bucket of bucketOrderBestsellers) {
    if (bestsellers.length >= bestsellerCount) break;
    const paidInBucket = bucket.filter((it) => getUnitPrice(it) > 0);
    const chosen = pickBestFromPool(paidInBucket, rotationSeed + bestsellers.length * 31, true);
    if (chosen) {
      usedIds.add(chosen.id);
      bestsellers.push(chosen);
    }
  }

  // Backfill Bestsellers from remaining paid items (prefer unowned, then owned), then free items only if exhausted
  while (bestsellers.length < bestsellerCount) {
    const nextPaid = pickBestFromPool(paidItems, rotationSeed + 101 + bestsellers.length * 17, true);
    if (nextPaid) {
      usedIds.add(nextPaid.id);
      bestsellers.push(nextPaid);
      continue;
    }
    const nextFree = pickBestFromPool(freeItems, rotationSeed + 211 + bestsellers.length * 17, true);
    if (!nextFree) break;
    usedIds.add(nextFree.id);
    bestsellers.push(nextFree);
  }

  // 2. Featured Goods: fresh cross-department picks, strongly preferring unowned paid items
  const featured: T[] = [];
  const featuredSeed = rotationSeed + 7919;
  const bucketOrderFeatured = normalizedBuckets
    .map((bucket, idx) => ({
      bucket,
      rank: hashStringWithSeed(`dept_feat_${idx}`, featuredSeed),
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.bucket);

  for (const bucket of bucketOrderFeatured) {
    if (featured.length >= featuredCount) break;
    const paidInBucket = bucket.filter((it) => getUnitPrice(it) > 0);
    const chosen = pickBestFromPool(paidInBucket, featuredSeed + featured.length * 37, true);
    if (chosen) {
      usedIds.add(chosen.id);
      featured.push(chosen);
    }
  }

  while (featured.length < featuredCount) {
    const nextPaid = pickBestFromPool(paidItems, featuredSeed + 307 + featured.length * 23, true);
    if (nextPaid) {
      usedIds.add(nextPaid.id);
      featured.push(nextPaid);
      continue;
    }
    const nextFree = pickBestFromPool(freeItems, featuredSeed + 409 + featured.length * 23, true);
    if (!nextFree) break;
    usedIds.add(nextFree.id);
    featured.push(nextFree);
  }

  // 3. Hero Spotlight: prefer a standout unowned paid item from featured/bestsellers
  const heroCandidates = [...featured, ...bestsellers].filter((it) => getUnitPrice(it) > 0);
  const unownedHeroCandidates = heroCandidates.filter((it) => !isOwned(it));
  const heroPool =
    unownedHeroCandidates.length > 0
      ? unownedHeroCandidates
      : heroCandidates.length > 0
        ? heroCandidates
        : bestsellers;
  const heroItem = seededSort(heroPool, rotationSeed + 1337)[0] ?? bestsellers[0] ?? allItems[0];

  return {
    heroItem,
    bestsellers,
    featured,
  };
}
