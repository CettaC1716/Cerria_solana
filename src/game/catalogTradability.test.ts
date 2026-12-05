import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_BOUND_NOTICE,
  getCatalogBoundNotice,
  getCatalogOwnershipClass,
  isCatalogItemTradable,
} from './catalogTradability.ts';

describe('catalogTradability', () => {
  it('classifies catalog NFTs (furniture, buildings, fishing) as soulbound', () => {
    assert.equal(
      getCatalogOwnershipClass({ tokenId: 'nep245:furniture:tatami_tea_table', isNft: true }),
      'soulbound',
    );
    assert.equal(
      getCatalogOwnershipClass({ tokenId: 'nep245:shop_building:glass_corner_3story', isNft: true }),
      'soulbound',
    );
    assert.equal(
      getCatalogOwnershipClass({ tokenId: 'nep245:fishing:golden_poseidon_rod', isNft: true }),
      'soulbound',
    );
  });

  it('classifies Atelier Drop NFTs as the only tradable class', () => {
    const drop = { tokenId: 'nep245:atelier_drop:spring_courtyard_gown', isNft: true };
    assert.equal(getCatalogOwnershipClass(drop), 'tradable');
    assert.equal(isCatalogItemTradable(drop), true);
  });

  it('classifies items without an on-chain token as off-chain', () => {
    assert.equal(getCatalogOwnershipClass({ tokenId: '', isNft: false }), 'offchain');
    assert.equal(getCatalogOwnershipClass({}), 'offchain');
    assert.equal(getCatalogOwnershipClass({ tokenId: null, isNft: true }), 'offchain');
  });

  it('shows the bound notice only for soulbound items', () => {
    assert.equal(
      getCatalogBoundNotice({ tokenId: 'nep245:furniture:sakura_bonsai_pot', isNft: true }),
      CATALOG_BOUND_NOTICE,
    );
    // Tradable items get no label: no resale promise while no venue exists.
    assert.equal(
      getCatalogBoundNotice({ tokenId: 'nep245:atelier_drop:spring_courtyard_gown', isNft: true }),
      null,
    );
    assert.equal(getCatalogBoundNotice({ tokenId: '', isNft: false }), null);
  });
});
