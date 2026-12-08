import test from 'node:test';
import assert from 'node:assert/strict';
import { selectDynamicHomeShowcase } from './storefrontHomeCuration.ts';

interface MockItem {
  id: string;
  price: number;
  owned?: boolean;
}

test('selectDynamicHomeShowcase excludes free starter items when paid items exist and fills 4+4 slots without duplicates', () => {
  const outfits: MockItem[] = [
    { id: 'free_starter_1', price: 0, owned: true },
    { id: 'free_starter_2', price: 0, owned: true },
    { id: 'paid_outfit_1', price: 45 },
    { id: 'paid_outfit_2', price: 60 },
    { id: 'paid_outfit_3', price: 85 },
  ];
  const vehicles: MockItem[] = [{ id: 'paid_scooter_1', price: 30 }];
  const apartments: MockItem[] = [
    { id: 'paid_apt_1', price: 200 },
    { id: 'paid_apt_2', price: 320 },
  ];
  const furniture: MockItem[] = [
    { id: 'paid_furn_1', price: 8 },
    { id: 'paid_furn_2', price: 18 },
    { id: 'paid_furn_3', price: 24 },
  ];
  const shops: MockItem[] = [{ id: 'paid_shop_1', price: 250 }];

  const result = selectDynamicHomeShowcase({
    departmentBuckets: [outfits, vehicles, apartments, furniture, shops],
    getUnitPrice: (it) => it.price,
    isOwned: (it) => Boolean(it.owned),
    salesCounts: {},
    rotationSeed: 42,
  });

  assert.equal(result.bestsellers.length, 4);
  assert.equal(result.featured.length, 4);
  assert.ok(result.heroItem && result.heroItem.price > 0);

  const combinedIds = [
    ...result.bestsellers.map((it) => it.id),
    ...result.featured.map((it) => it.id),
  ];
  assert.equal(new Set(combinedIds).size, 8, 'all 8 showcase slots must be unique');
  for (const item of [...result.bestsellers, ...result.featured]) {
    assert.ok(item.price > 0, `expected paid item, got free item ${item.id}`);
  }
});

test('selectDynamicHomeShowcase rotates products across different seeds', () => {
  const outfits: MockItem[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `outfit_${idx}`,
    price: 20 + idx * 5,
  }));
  const furniture: MockItem[] = Array.from({ length: 8 }, (_, idx) => ({
    id: `furn_${idx}`,
    price: 10 + idx * 4,
  }));

  const first = selectDynamicHomeShowcase({
    departmentBuckets: [outfits, furniture],
    getUnitPrice: (it) => it.price,
    isOwned: () => false,
    salesCounts: {},
    rotationSeed: 101,
  });
  const second = selectDynamicHomeShowcase({
    departmentBuckets: [outfits, furniture],
    getUnitPrice: (it) => it.price,
    isOwned: () => false,
    salesCounts: {},
    rotationSeed: 202,
  });

  const firstSig = [...first.bestsellers, ...first.featured].map((i) => i.id).join(',');
  const secondSig = [...second.bestsellers, ...second.featured].map((i) => i.id).join(',');
  assert.notEqual(firstSig, secondSig, 'different rotation seeds should yield fresh picks');
});

test('selectDynamicHomeShowcase promotes items with real purchase counts into Bestsellers', () => {
  const outfits: MockItem[] = [
    { id: 'hot_jacket', price: 75 },
    { id: 'regular_tee', price: 25 },
    { id: 'regular_hat', price: 30 },
  ];
  const furniture: MockItem[] = [
    { id: 'hot_sofa', price: 40 },
    { id: 'lamp_1', price: 12 },
    { id: 'table_1', price: 15 },
    { id: 'rug_1', price: 18 },
    { id: 'chair_1', price: 14 },
  ];

  const result = selectDynamicHomeShowcase({
    departmentBuckets: [outfits, furniture],
    getUnitPrice: (it) => it.price,
    isOwned: () => false,
    salesCounts: { hot_jacket: 7, hot_sofa: 3 },
    rotationSeed: 99,
  });

  assert.equal(result.bestsellers[0]?.id, 'hot_jacket');
  assert.equal(result.bestsellers[1]?.id, 'hot_sofa');
  assert.equal(result.bestsellers.length, 4);
  assert.equal(result.featured.length, 4);
});
