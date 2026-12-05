/**
 * Single source of truth for whether a catalog item can change hands.
 *
 * Owner decisions (30 Nov 2026):
 * - Pay with an on-chain currency, receive an on-chain item.
 * - Catalog NFTs (Hana / Nadia shelves) are soulbound: ownership is proven
 *   on-chain but the item can never be transferred or resold.
 * - Only Atelier Drop editions are tradable NFTs.
 * - Off-chain items (CerCoins / CerBucks rail) are account-bound by nature.
 *
 * Player-facing display rule: only the BOUND restriction is ever shown,
 * in plain language. Tradability is never advertised while there is no
 * in-game resale venue (player shops are parked), so tradable items get
 * no label at all yet.
 */

export type CatalogOwnershipClass = 'offchain' | 'soulbound' | 'tradable';

/** Minimal structural shape shared by merchant / storefront catalog items. */
export interface TradabilitySourceItem {
  tokenId?: string | null;
  isNft?: boolean;
}

const ATELIER_DROP_TOKEN_PREFIX = 'nep245:atelier_drop:';
const NEP245_TOKEN_PREFIX = 'nep245:';

export function getCatalogOwnershipClass(item: TradabilitySourceItem): CatalogOwnershipClass {
  const tokenId = item.tokenId ?? '';
  if (item.isNft && tokenId.startsWith(ATELIER_DROP_TOKEN_PREFIX)) {
    return 'tradable';
  }
  if (item.isNft && tokenId.startsWith(NEP245_TOKEN_PREFIX)) {
    return 'soulbound';
  }
  return 'offchain';
}

export function isCatalogItemTradable(item: TradabilitySourceItem): boolean {
  return getCatalogOwnershipClass(item) === 'tradable';
}

/** Plain-language restriction shown to players before they pay. */
export const CATALOG_BOUND_NOTICE = 'Bound to your account';

/**
 * The only ownership notice a player ever sees: the bound restriction on
 * soulbound items. Tradable and off-chain items intentionally return null
 * (no resale promise while the resale venue does not exist).
 */
export function getCatalogBoundNotice(item: TradabilitySourceItem): string | null {
  return getCatalogOwnershipClass(item) === 'soulbound' ? CATALOG_BOUND_NOTICE : null;
}
