import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Anchor,
  Armchair,
  ArrowLeft,
  ArrowUpRight,
  Bike,
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Disc3,
  Eye,
  EyeOff,
  FileText,
  Fish,
  GlassWater,
  Hammer,
  Home,
  ImagePlus,
  Lock,
  Package,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  HarborFishMarketPanel,
  type HarborFishMarketPanelProps,
} from './HarborFishMarketPanel';
import { GiftItemArtwork, resolveGiftVisualKindFromStoreItem } from './GiftItemArtwork';
import {
  getCachedCafeFoodThumbnail,
  getCachedSpecialGiftThumbnail,
  renderCafeFoodThumbnailAsync,
  renderSpecialGiftThumbnailAsync,
} from './giftAndFood3dThumbnail';
import { renderFishingGearThumbnailSync } from './fishingGear3dThumbnail';
import {
  DEFAULT_FALLBACK_SOL_USD,
  SOLANA_CONFIG,
  respiteToSol,
  respiteToUsd,
} from '../lib/solanaConfig';
import { fetchSolanaSimplePrices } from '../lib/coingecko';
import type { CheckoutCurrency } from '../lib/solanaPayCheckout';
import {
  formatFriendlyPaymentMethod,
  formatReceiptDateTime,
  generateCerriaOrderNumber,
  loadOrderReceiptsForAccount,
  saveOrderReceiptForAccount,
  type CerriaOrderReceipt,
  type OrderReceiptLineItem,
} from '../lib/orderReceipt';
import { BoutiqueReceiptModal } from './BoutiqueReceiptModal';
import { SolanaPayCheckoutModal } from './SolanaPayCheckoutModal';
import {
  clearWalletPinUnlockSession,
  DEFAULT_WALLET_PIN_SESSION_DURATION,
  hasWalletPinConfigured,
  readActiveWalletPinUnlockSession,
  saveWalletPinUnlockSession,
  verifyWalletPin,
  WALLET_PIN_MAX_LENGTH,
  WALLET_PIN_MIN_LENGTH,
  WALLET_PIN_SESSION_DURATION_OPTIONS,
  type WalletPinSessionDurationId,
} from '../lib/walletPinLock';
import {
  readStoreSalesCounts,
  recordStoreItemSales,
  selectDynamicHomeShowcase,
  type StoreItemSalesMap,
} from '../lib/storefrontHomeCuration';
import {
  SHOP_BUILDING_FORMS,
  type ShopBuildingFormId,
  type ShopBuildingFormSpec,
} from '../game/cerriaCityRentalLotsRules';
import {
  BEACHFRONT_HARBOR_THEME,
  CENTRAL_PLAZA_THEME,
  buildBeachfrontHarborDepartments,
  buildCentralPlazaDepartments,
  buildWestPlazaDepartments,
  canEditStorefrontConfig,
  computeAtomicSaleSettlement,
  createDefaultLotStorefrontConfig,
  SHOP_BUILDING_THEMES,
  type BeachfrontHarborDepartmentId,
  type CentralPlazaDepartmentId,
  type LotStorefrontConfig,
  type StoreCatalogItem,
  type StoreProduct3DArchetype,
  type StoreProductOptionTier,
  type WestPlazaDepartmentId,
} from '../game/shopStorefrontCatalogEngine';
import {
  DEFAULT_BILLBOARD_IMAGE_PLACEMENT,
  SHOP_BILLBOARD_BANNER_THEMES,
  createShopBillboardBannerDataUrl,
  readBillboardSourceImageDataUrl,
  renderBillboardImageFromSource,
  type BillboardFitMode,
  type ShopBillboardBannerTheme,
} from '../game/shopStorefrontBillboard';
import {
  DEFAULT_WARDROBE_ANIM_SET_ID,
  EMPTY_WARDROBE_DRAFT,
  applyItemSelectionToDraft,
  getWardrobeCatalogItemById,
  isWardrobeItemOwned,
  loadExternalWardrobeCatalogs,
  sanitizeDraftToOwnedOnly,
  type WardrobeCatalogItem,
  type WardrobeOutfitDraft,
} from '../game/cerriaWardrobeStudioRules';
import {
  ShopBuilding3DDiorama,
  ShopProduct3DTurntable,
  StorefrontAvatarTryOnStage,
  type ShopBuildingDioramaViewPreset,
  type StorefrontTriedOnPieceSummary,
} from './ShopProduct3DTurntable';
import {
  getCachedScooterPortraitUrl,
  renderScooterPortraitUrlAsync,
} from './UrbanScooterShowroomModal';
import {
  getCachedFurniturePortraitUrl,
  renderFurniturePortraitUrlAsync,
} from './Furniture3dThumbnail';
import {
  getCachedWardrobeItemThumbnail,
  renderWardrobeItemThumbnail,
} from './wardrobe3dThumbnailRasterizer';
import {
  getCachedMotionSilhouetteThumbnail,
  renderMotionSilhouetteThumbnail,
} from '../game/shopMotionSilhouetteRenderer';
import { soundEngine } from '../game/audio';
import {
  HANA_WEST_PLAZA_ATELIER_DROP,
  NADIA_CENTRAL_PLAZA_ATELIER_DROP,
  computeCurrentAtelierDropWindow,
  evaluateAtelierDropCountdown,
  resolveAtelierDropShowcaseItems,
  resolveCentralPlazaAtelierDropShowcaseItems,
} from '../game/atelierDropRules';

export interface ShopStorefrontTabletModalProps {
  lotId: string;
  buildingFormId: ShopBuildingFormId;
  config: LotStorefrontConfig;
  isOwner: boolean;
  ownerAccountId: string;
  visitorAccountId: string;
  respiteBalance: number;
  /** Optional connected wallet SOL & USDC balances for Solana Pay Atomic Swap-and-Pay. */
  solBalance?: number;
  usdcBalance?: number;
  walletConnected?: boolean;
  accountDisplayName?: string;
  onConnectWallet?: () => void;
  /** Directly equips a newly purchased apparel/item in-game from the Payment Confirmed screen. */
  onEquipPurchasedItem?: (itemId: string) => void;
  /** Optional live CoinGecko SOL/USD spot price. */
  solUsdPrice?: number;
  /** Player CERCOIN balance — CERCOIN-denominated listings (West Plaza wardrobe outfits) settle against it. */
  cercoinBalance?: number;
  ownedMerchantItemIds: readonly string[];
  /** Owned Wardrobe apparel IDs (used to mark owned outfits with a green checkmark). */
  ownedApparelIds?: readonly string[];
  /** Player's currently active avatar gender so unisex try-on defaults to match the player. */
  playerAvatarGender?: 'male' | 'female';
  /** Player's currently equipped wardrobe drafts by gender so 3D try-on plays the player's equipped idle animation. */
  playerEquippedDraftByGender?: Record<'male' | 'female', WardrobeOutfitDraft>;
  billboardLogoUrl: string | null;
  leaseExpiresText: string;
  isGracePeriod: boolean;
  termDays: number;
  onClose: () => void;
  onUpdateConfig: (nextConfig: LotStorefrontConfig) => void;
  onUpdateBillboardLogo: (logoUrl: string | null) => void;
  onAtomicPurchase: (params: {
    items: Array<{
      item: StoreCatalogItem;
      colorLabel: string;
      tierLabel: string;
      unitPriceRespite: number;
      quantity: number;
    }>;
    grossRespite: number;
    ownerSettledRespite: number;
    cityFeeRespite: number;
    paymentCurrency?: CheckoutCurrency;
    qrReceipt?: {
      txHash: string;
      explorerUrl?: string;
      payer?: string;
      reference?: string;
    };
  }) =>
    | Promise<boolean | { ok: boolean; txHash?: string; explorerUrl?: string; error?: string } | void>
    | boolean
    | { ok: boolean; txHash?: string; explorerUrl?: string; error?: string }
    | void;
  /**
   * Settles a purchase of CERCOIN-denominated listings (priceCurrency 'CERCOIN',
   * e.g. West Plaza wardrobe outfits) against the player's CERCOIN balance.
   * RESPITE listings keep using onAtomicPurchase.
   */
  onCercoinPurchase?: (params: {
    items: Array<{
      item: StoreCatalogItem;
      colorLabel: string;
      tierLabel: string;
      unitPriceCercoin: number;
      quantity: number;
    }>;
    grossCercoin: number;
  }) => void;
  onExtendLease: () => void;
  onEndLease: () => void;
  onRemoveBuilding: () => void;
  /** Optional quick-launch buttons for District Flagship catalogs. */
  districtStudioActions?: Array<{
    id: string;
    label: string;
    badge: string;
    onSelect: () => void;
  }>;
  /** Optional initial store to open directly in West Plaza (omit or null to open mixed Home). */
  initialWestPlazaDepartment?: WestPlazaDepartmentId | null;
  /** Optional initial department to open directly in Kai's Beachfront Harbor Hub. */
  initialHarborDepartment?: BeachfrontHarborDepartmentId | null;
  /** Live Fish Bucket & Harbor Board props for Kai's Beachfront Harbor Fish Market tab. */
  harborFishMarketProps?: HarborFishMarketPanelProps;
  /** Opens Smartphone Wallet Swap tab with Hana's 2-step SOL / USDC -> RESPITE guide. */
  onOpenSwapRespiteGuide?: () => void;
}

type StoreItemCurrency = 'RESPITE' | 'CERCOIN';

/** Settlement currency of a catalog listing; absent priceCurrency means RESPITE. */
const storeItemCurrency = (item: StoreCatalogItem): StoreItemCurrency =>
  item.priceCurrency ?? 'RESPITE';

/**
 * Shelf unit price in the item's own settlement currency. Option tiers only
 * carry RESPITE deltas, so CERCOIN listings price straight from basePriceCercoin.
 */
const storeItemUnitPrice = (
  item: StoreCatalogItem,
  tier?: StoreProductOptionTier | null,
): number =>
  storeItemCurrency(item) === 'CERCOIN'
    ? Math.max(0, item.basePriceCercoin ?? 0)
    : Math.max(0, item.basePriceRespite + (tier?.priceDeltaRespite ?? 0));

/** "1,250 RESPITE" / "300 CerCoins" style shelf label in the item's own currency. */
const storeItemPriceLabel = (item: StoreCatalogItem): string =>
  `${storeItemUnitPrice(item).toLocaleString()} ${storeItemCurrency(item) === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`;

/** Strips repetitive "Atelier / Atelier Drop / Atelier Edition" prefixes for compact edition strip cards. */
const formatCompactAtelierTitle = (title: string): string =>
  title.replace(/^Atelier\s+(?:Drop\s+|Edition\s+)?/i, '').trim() || title;

type TabletTabId = 'home' | 'atelier_drop' | 'catalog' | 'shop' | 'bag' | 'manage';

interface BagLineItem {
  key: string;
  itemId: string;
  colorId: string;
  tierId: string;
  quantity: number;
}

/**
 * Crisp editorial product illustration badge used in Bestsellers, Featured Goods,
 * and the bottom 6-item collection strip.
 */
const ProductArchetypeArtwork: React.FC<{
  archetype: StoreProduct3DArchetype;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  sizeClass?: string;
}> = ({ archetype, primaryHex, secondaryHex, accentHex, sizeClass = 'w-12 h-12' }) => {
  return (
    <div
      className={`${sizeClass} rounded-full bg-[#EFE7DA] flex items-center justify-center shrink-0 relative overflow-hidden`}
    >
      <svg viewBox="0 0 64 64" className="w-4/5 h-4/5" aria-hidden="true">
        {(archetype === 'tailored_coat' ||
          archetype === 'classic_blazer' ||
          archetype === 'knit_cardigan' ||
          archetype === 'linen_apron') && (
          <g>
            <path
              d="M21 15 L27 11 L37 11 L43 15 L51 24 L45 30 L41 24 L41 51 L23 51 L23 24 L19 30 L13 24 Z"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M27 11 L32 25 L37 11"
              fill="none"
              stroke={secondaryHex}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <rect x="23" y="31" width="18" height="3.5" rx="1.5" fill={accentHex} />
          </g>
        )}

        {archetype === 'pleated_dress' && (
          <g>
            <path
              d="M25 13 L39 13 L37 27 L47 51 L17 51 L27 27 Z"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="26" y="25.5" width="12" height="3.2" rx="1.5" fill={accentHex} />
            <line x1="28" y1="29" x2="24" y2="50" stroke={secondaryHex} strokeWidth="1.6" />
            <line x1="36" y1="29" x2="40" y2="50" stroke={secondaryHex} strokeWidth="1.6" />
          </g>
        )}

        {archetype === 'leather_satchel' && (
          <g>
            <path
              d="M25 21 C25 15, 39 15, 39 21"
              fill="none"
              stroke={secondaryHex}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <rect
              x="14"
              y="21"
              width="36"
              height="27"
              rx="6"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <path
              d="M14 25 L50 25 L47 36 L17 36 Z"
              fill={secondaryHex}
              stroke="#231812"
              strokeWidth="1.8"
            />
            <rect x="29" y="33" width="6" height="6" rx="1.5" fill={accentHex} />
          </g>
        )}

        {archetype === 'fedora_hat' && (
          <g>
            <ellipse
              cx="32"
              cy="41"
              rx="22"
              ry="6.5"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <path
              d="M19 39 L22 22 C26 19, 38 19, 42 22 L45 39 Z"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="20" y="34" width="24" height="4.5" rx="1.5" fill={secondaryHex} />
          </g>
        )}

        {archetype === 'pro_gamepad' && (
          <g>
            <path
              d="M18 23 L46 23 C51 23, 53 38, 48 45 C44 49, 40 42, 37 38 L27 38 C24 42, 20 49, 16 45 C11 38, 13 23, 18 23 Z"
              fill={primaryHex}
              stroke="#18202C"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="31" r="3.8" fill={secondaryHex} stroke={accentHex} strokeWidth="1.8" />
            <circle cx="39" cy="33" r="3.8" fill={secondaryHex} stroke={accentHex} strokeWidth="1.8" />
            <circle cx="43" cy="27" r="1.8" fill={accentHex} />
          </g>
        )}

        {archetype === 'anc_headset' && (
          <g>
            <path
              d="M17 36 L17 29 C17 18, 47 18, 47 29 L47 36"
              fill="none"
              stroke={primaryHex}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <rect
              x="13"
              y="32"
              width="8"
              height="15"
              rx="4"
              fill={primaryHex}
              stroke={accentHex}
              strokeWidth="1.8"
            />
            <rect
              x="43"
              y="32"
              width="8"
              height="15"
              rx="4"
              fill={primaryHex}
              stroke={accentHex}
              strokeWidth="1.8"
            />
          </g>
        )}

        {archetype === 'ultrabook_laptop' && (
          <g>
            <rect
              x="15"
              y="17"
              width="34"
              height="23"
              rx="3"
              fill={secondaryHex}
              stroke={primaryHex}
              strokeWidth="2.4"
            />
            <path d="M18 36 L46 21 L46 37 Z" fill={accentHex} opacity="0.75" />
            <path
              d="M10 41 L54 41 L50 46 L14 46 Z"
              fill={primaryHex}
              stroke="#18202C"
              strokeWidth="2"
            />
          </g>
        )}

        {(archetype === 'flagship_phone' ||
          archetype === 'pulse_earbuds' ||
          archetype === 'hifi_speaker') && (
          <g>
            <rect
              x="21"
              y="13"
              width="22"
              height="38"
              rx="4.5"
              fill={primaryHex}
              stroke="#18202C"
              strokeWidth="2.2"
            />
            <circle cx="32" cy="25" r="4.5" fill={secondaryHex} stroke={accentHex} strokeWidth="1.8" />
            <circle cx="32" cy="39" r="6" fill={secondaryHex} stroke={accentHex} strokeWidth="1.8" />
          </g>
        )}

        {(archetype === 'pourover_carafe' ||
          archetype === 'espresso_tin' ||
          archetype === 'ceramic_mug_set' ||
          archetype === 'botanical_diffuser' ||
          archetype === 'matcha_whisk_kit') && (
          <g>
            <path
              d="M23 16 L41 16 L37 28 L44 47 L20 47 L27 28 Z"
              fill={primaryHex}
              stroke="#1E2A23"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="25" y="25" width="14" height="6" rx="2" fill={secondaryHex} />
            <circle cx="32" cy="38" r="4" fill={accentHex} />
          </g>
        )}

        {archetype === 'urban_scooter' && (
          <g>
            <circle cx="19" cy="44" r="6" fill={secondaryHex} stroke="#231812" strokeWidth="2.2" />
            <circle cx="45" cy="44" r="6" fill={secondaryHex} stroke="#231812" strokeWidth="2.2" />
            <path
              d="M17 36 L34 36 L41 21 L47 21"
              fill="none"
              stroke="#231812"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="14"
              y="28"
              width="18"
              height="9"
              rx="4"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2"
            />
            <rect x="17" y="25" width="12" height="4" rx="2" fill={secondaryHex} />
            <circle cx="43" cy="25" r="2.8" fill={accentHex} />
          </g>
        )}

        {(archetype === 'apartment_deed' || archetype === 'shop_building') && (
          <g>
            <rect
              x="14"
              y="18"
              width="36"
              height="32"
              rx="3"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <rect x="11" y="14" width="42" height="6" rx="2" fill={secondaryHex} stroke="#231812" strokeWidth="1.8" />
            <rect x="20" y="24" width="9" height="8" rx="1.5" fill={accentHex} stroke="#231812" strokeWidth="1.5" />
            <rect x="35" y="24" width="9" height="8" rx="1.5" fill={accentHex} stroke="#231812" strokeWidth="1.5" />
            <rect x="27" y="38" width="10" height="12" rx="1.5" fill={secondaryHex} />
          </g>
        )}

        {archetype === 'lounge_furniture' && (
          <g>
            <rect
              x="14"
              y="22"
              width="36"
              height="14"
              rx="5"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <rect
              x="11"
              y="31"
              width="42"
              height="12"
              rx="4"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <rect x="20" y="25" width="10" height="7" rx="2" fill={accentHex} />
            <line x1="16" y1="43" x2="16" y2="50" stroke={secondaryHex} strokeWidth="2.8" strokeLinecap="round" />
            <line x1="48" y1="43" x2="48" y2="50" stroke={secondaryHex} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        )}

        {archetype === 'beauty_palette' && (
          <g>
            <rect
              x="14"
              y="18"
              width="36"
              height="28"
              rx="5"
              fill={secondaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <circle cx="25" cy="27" r="4.5" fill={primaryHex} />
            <circle cx="39" cy="27" r="4.5" fill={accentHex} />
            <circle cx="25" cy="38" r="4.5" fill={accentHex} />
            <circle cx="39" cy="38" r="4.5" fill={primaryHex} />
          </g>
        )}

        {archetype === 'flower_bouquet' && (
          <g>
            <path
              d="M22 31 L42 31 L36 52 L28 52 Z"
              fill={accentHex}
              stroke="#231812"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="24" r="7" fill={primaryHex} stroke="#231812" strokeWidth="1.8" />
            <circle cx="40" cy="24" r="7" fill={primaryHex} stroke="#231812" strokeWidth="1.8" />
            <circle cx="32" cy="18" r="8" fill={primaryHex} stroke="#231812" strokeWidth="1.8" />
            <circle cx="32" cy="18" r="3" fill={secondaryHex} />
          </g>
        )}

        {archetype === 'gift_box' && (
          <g>
            <rect
              x="16"
              y="24"
              width="32"
              height="24"
              rx="4"
              fill={primaryHex}
              stroke="#231812"
              strokeWidth="2.2"
            />
            <rect
              x="14"
              y="19"
              width="36"
              height="7"
              rx="2.5"
              fill={secondaryHex}
              stroke="#231812"
              strokeWidth="2"
            />
            <rect x="29" y="19" width="6" height="29" fill={accentHex} />
            <circle cx="27" cy="15" r="4" fill="none" stroke={accentHex} strokeWidth="2.5" />
            <circle cx="37" cy="15" r="4" fill="none" stroke={accentHex} strokeWidth="2.5" />
          </g>
        )}

        {archetype === 'motion_pose' && (
          <g fill="#111318">
            <ellipse cx="32" cy="56" rx="10" ry="2.2" fill="#111318" opacity="0.14" />
            <circle cx="33" cy="14" r="4.8" />
            <path d="M27.5 21.5 C29.5 19.8 36.5 19.8 38.2 22.5 L37.2 35.2 L28.4 35.2 Z" />
            <path
              d="M28.4 22.6 L23.2 17.4 L28.2 13.8"
              fill="none"
              stroke="#111318"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M37.4 23.2 L39.2 33.4 L37.6 37.8"
              fill="none"
              stroke="#111318"
              strokeWidth="3.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M30.2 34.8 L28.6 52.8 M35.6 34.8 L39.2 53.5"
              fill="none"
              stroke="#111318"
              strokeWidth="3.8"
              strokeLinecap="round"
            />
          </g>
        )}

        {archetype === 'fishing_rod' && (
          <g>
            {/* Diagonal carbon/gold fishing rod with cork handle, spinning reel & coral bobber */}
            <line
              x1="15"
              y1="50"
              x2="23"
              y2="42"
              stroke="#C79A63"
              strokeWidth="5.2"
              strokeLinecap="round"
            />
            <line
              x1="22"
              y1="43"
              x2="48"
              y2="15"
              stroke={primaryHex}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="28" cy="40" r="5" fill={secondaryHex} stroke="#0F3D4C" strokeWidth="1.8" />
            <circle cx="28" cy="40" r="2" fill={accentHex} />
            <path
              d="M48 15 Q53 26 48 36"
              fill="none"
              stroke="#3B6D7B"
              strokeWidth="1.6"
              strokeDasharray="2.5 2"
            />
            <circle cx="48" cy="39" r="4.5" fill={accentHex} stroke="#0F3D4C" strokeWidth="1.6" />
            <path d="M44 39 A4 4 0 0 0 52 39 Z" fill="#FFFFFF" />
          </g>
        )}

        {archetype === 'fishing_reel' && (
          <g>
            <rect x="27" y="12" width="10" height="10" rx="2" fill={secondaryHex} />
            <circle cx="32" cy="34" r="14" fill={primaryHex} stroke="#0F3D4C" strokeWidth="2.2" />
            <circle cx="32" cy="34" r="8" fill={secondaryHex} stroke="#FFFFFF" strokeWidth="1.8" />
            <circle cx="32" cy="34" r="3.2" fill={accentHex} />
            <line x1="38" y1="34" x2="50" y2="26" stroke={accentHex} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="51" cy="25" r="3.5" fill="#0F3D4C" />
          </g>
        )}

        {archetype === 'fishing_lure' && (
          <g>
            <ellipse
              cx="32"
              cy="30"
              rx="17"
              ry="8.5"
              transform="rotate(-18 32 30)"
              fill={primaryHex}
              stroke="#0F3D4C"
              strokeWidth="2"
            />
            <path
              d="M20 35 Q33 28 45 27"
              fill="none"
              stroke={accentHex}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <polygon points="14,36 8,30 9,42" fill={accentHex} stroke="#0F3D4C" strokeWidth="1.5" />
            <circle cx="43" cy="25" r="2.6" fill="#FFFFFF" />
            <circle cx="43.6" cy="25" r="1.2" fill="#0F3D4C" />
            <path
              d="M27 38 C25 46, 33 49, 36 44"
              fill="none"
              stroke="#0F3D4C"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {archetype === 'fishing_cooler' && (
          <g>
            <rect
              x="12"
              y="22"
              width="40"
              height="26"
              rx="5"
              fill={primaryHex}
              stroke="#0F3D4C"
              strokeWidth="2.2"
            />
            <rect
              x="10"
              y="17"
              width="44"
              height="8"
              rx="3.5"
              fill="#FFFFFF"
              stroke="#0F3D4C"
              strokeWidth="2.2"
            />
            <rect x="19" y="21" width="5" height="7" rx="1.5" fill={accentHex} />
            <rect x="40" y="21" width="5" height="7" rx="1.5" fill={accentHex} />
            <line x1="15" y1="35" x2="49" y2="35" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.7" />
          </g>
        )}

        {archetype === 'fishing_sonar' && (
          <g>
            <line x1="42" y1="10" x2="42" y2="19" stroke={accentHex} strokeWidth="2.6" strokeLinecap="round" />
            <rect
              x="17"
              y="16"
              width="30"
              height="36"
              rx="6"
              fill={secondaryHex}
              stroke="#0F3D4C"
              strokeWidth="2.2"
            />
            <rect x="21" y="21" width="22" height="19" rx="3" fill="#0D4F5C" />
            <circle cx="32" cy="30.5" r="7" fill="none" stroke="#38BDF8" strokeWidth="1.2" opacity="0.65" />
            <circle cx="32" cy="30.5" r="3.5" fill="none" stroke="#38BDF8" strokeWidth="1.2" opacity="0.85" />
            <circle cx="36" cy="27" r="2.2" fill={accentHex} />
            <circle cx="26" cy="46" r="2.2" fill="#FFFFFF" opacity="0.85" />
            <circle cx="38" cy="46" r="2.2" fill={accentHex} />
          </g>
        )}

        {archetype === 'tropical_drink' && (
          <g>
            {/* Cocktail umbrella */}
            <line x1="26" y1="26" x2="18" y2="14" stroke="#9A6B3E" strokeWidth="2" strokeLinecap="round" />
            <path d="M10 17 Q17 8 27 14 Z" fill={accentHex} stroke="#0F3D4C" strokeWidth="1.5" />
            {/* Straw */}
            <line x1="36" y1="28" x2="43" y2="12" stroke={accentHex} strokeWidth="2.8" strokeLinecap="round" />
            {primaryHex.toLowerCase() === '#7a5230' ? (
              <>
                <circle cx="32" cy="37" r="14" fill="#7A5230" stroke="#0F3D4C" strokeWidth="2.2" />
                <ellipse cx="32" cy="26" rx="9" ry="3.2" fill="#FAF4E8" stroke="#0F3D4C" strokeWidth="1.6" />
              </>
            ) : (
              <>
                <path
                  d="M21 24 L43 24 L39 51 L25 51 Z"
                  fill={primaryHex}
                  stroke="#0F3D4C"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <ellipse cx="32" cy="24" rx="11" ry="3" fill={secondaryHex} stroke="#0F3D4C" strokeWidth="1.6" />
                <circle cx="44" cy="25" r="4.5" fill="#FDE047" stroke="#0F3D4C" strokeWidth="1.5" />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
};

/**
 * Architectural Building Diorama with custom rooftop billboard & streetlamp silhouette
 * that anchors the center of the `Home` view and glides to the bottom-left with
 * the cursive `"you are here"` badge in the `Shop` view.
 */
const ArchitecturalBuildingDiorama: React.FC<{
  formSpec: ShopBuildingFormSpec;
  customGlbPath?: string;
  customDioramaMode?:
    | 'lot_glb'
    | 'west_plaza_arcade'
    | 'central_plaza_trio'
    | 'beachfront_harbor_bar';
  brandName: string;
  brandCategory: string;
  footerTagline?: string;
  bannerTheme?: ShopBillboardBannerTheme;
  accentHex: string;
  billboardLogoUrl: string | null;
  compact?: boolean;
  fullBleed?: boolean;
  viewPreset?: ShopBuildingDioramaViewPreset;
  cornerAnchorRef?: React.RefObject<HTMLDivElement | null>;
}> = ({
  formSpec,
  customGlbPath,
  customDioramaMode = 'lot_glb',
  brandName,
  brandCategory,
  footerTagline,
  bannerTheme,
  accentHex,
  billboardLogoUrl,
  compact = false,
  fullBleed = false,
  viewPreset = 'home',
  cornerAnchorRef,
}) => {
  return (
    <ShopBuilding3DDiorama
      formSpec={formSpec}
      customGlbPath={customGlbPath}
      customDioramaMode={customDioramaMode}
      brandName={brandName}
      brandCategory={brandCategory}
      footerTagline={footerTagline}
      bannerTheme={bannerTheme}
      accentHex={accentHex}
      billboardLogoUrl={billboardLogoUrl}
      compact={compact}
      fullBleed={fullBleed}
      viewPreset={viewPreset}
      cornerAnchorRef={cornerAnchorRef}
    />
  );
};

/**
 * Isolated 1-second live countdown clock for the Atelier Drop header so the
 * parent 6,700-line `ShopStorefrontTabletModal` tree never re-renders every second.
 */
const AtelierDropLiveClock: React.FC<{
  startsAtMs: number;
  endsAtMs: number;
  initialEnded: boolean;
}> = React.memo(({ startsAtMs, endsAtMs, initialEnded }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (initialEnded) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [initialEnded, startsAtMs, endsAtMs]);

  const countdown = evaluateAtelierDropCountdown(nowMs, startsAtMs, endsAtMs);
  return <>{countdown.status === 'ended' ? 'Ended' : countdown.compactHms}</>;
});
AtelierDropLiveClock.displayName = 'AtelierDropLiveClock';

const CatalogItemThumbnail: React.FC<{
  item: StoreCatalogItem;
  fallbackPrimaryHex: string;
  fallbackSecondaryHex: string;
  fallbackAccentHex: string;
  sizeClass?: string;
  variant?: 'thumb' | 'card';
  stageBgHex?: string;
}> = React.memo(({
  item,
  fallbackPrimaryHex,
  fallbackSecondaryHex,
  fallbackAccentHex,
  sizeClass = 'w-12 h-12',
  variant = 'thumb',
  stageBgHex,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const outfitGlbPath =
    item.previewGlbPath &&
    (item.previewGlbPath.includes('/assets/outfit/') ||
      item.previewGlbPath.includes('/assets/houses/'))
      ? item.previewGlbPath
      : null;
  const motionItemId =
    item.archetype3d === 'motion_pose' && item.linkedInventoryItemId
      ? item.linkedInventoryItemId
      : null;
  const furnitureId = !item.previewImageUrl && !outfitGlbPath && !motionItemId
    ? (item.previewFurnitureId ?? null)
    : null;
  const scooterKind =
    !item.previewImageUrl && !outfitGlbPath && !motionItemId && !furnitureId
      ? (item.previewScooterKind ?? null)
      : null;
  const giftKind =
    !item.previewImageUrl && !outfitGlbPath && !motionItemId && !furnitureId && !scooterKind
      ? (item.previewGiftKind ?? null)
      : null;
  const cafeFoodId =
    !item.previewImageUrl &&
    !outfitGlbPath &&
    !motionItemId &&
    !furnitureId &&
    !scooterKind &&
    !giftKind
      ? (item.previewCafeFoodId ?? null)
      : null;
  const isFishingGearArchetype =
    item.archetype3d === 'fishing_rod' ||
    item.archetype3d === 'fishing_reel' ||
    item.archetype3d === 'fishing_lure' ||
    item.archetype3d === 'fishing_cooler' ||
    item.archetype3d === 'fishing_sonar';
  const fishingGearId =
    !item.previewImageUrl &&
    !outfitGlbPath &&
    !motionItemId &&
    !furnitureId &&
    !scooterKind &&
    !giftKind &&
    !cafeFoodId &&
    isFishingGearArchetype
      ? (item.linkedInventoryItemId || item.id)
      : null;
  const isFishingRod = item.archetype3d === 'fishing_rod';

  const [glbThumbUrl, setGlbThumbUrl] = useState<string | null>(() => {
    if (outfitGlbPath) return getCachedWardrobeItemThumbnail(outfitGlbPath);
    if (motionItemId) return getCachedMotionSilhouetteThumbnail(motionItemId);
    if (furnitureId) return getCachedFurniturePortraitUrl(furnitureId) || null;
    if (scooterKind) return getCachedScooterPortraitUrl(scooterKind);
    if (giftKind) return getCachedSpecialGiftThumbnail(giftKind);
    if (cafeFoodId) return getCachedCafeFoodThumbnail(cafeFoodId);
    if (fishingGearId) return renderFishingGearThumbnailSync(fishingGearId, isFishingRod);
    return null;
  });

  useEffect(() => {
    if (
      !outfitGlbPath &&
      !motionItemId &&
      !furnitureId &&
      !scooterKind &&
      !giftKind &&
      !cafeFoodId &&
      !fishingGearId
    ) {
      setGlbThumbUrl(null);
      return;
    }
    const cached = outfitGlbPath
      ? getCachedWardrobeItemThumbnail(outfitGlbPath)
      : motionItemId
        ? getCachedMotionSilhouetteThumbnail(motionItemId)
        : furnitureId
          ? getCachedFurniturePortraitUrl(furnitureId) || null
          : scooterKind
            ? getCachedScooterPortraitUrl(scooterKind)
            : giftKind
              ? getCachedSpecialGiftThumbnail(giftKind)
              : cafeFoodId
                ? getCachedCafeFoodThumbnail(cafeFoodId)
                : fishingGearId
                  ? renderFishingGearThumbnailSync(fishingGearId, isFishingRod)
                  : null;
    if (cached) {
      setGlbThumbUrl(cached);
      return;
    }
    setGlbThumbUrl(null);
    const el = containerRef.current;
    let cancelled = false;
    let deferTimer = 0;

    const triggerRender = () => {
      // Yield briefly so the hero 3D building diorama renders first without CPU contention
      deferTimer = window.setTimeout(() => {
        if (cancelled) return;
        const renderPromise = outfitGlbPath
          ? renderWardrobeItemThumbnail(outfitGlbPath)
          : motionItemId
            ? renderMotionSilhouetteThumbnail(motionItemId)
            : furnitureId
              ? renderFurniturePortraitUrlAsync(furnitureId).then((u) => u || null)
              : scooterKind
                ? renderScooterPortraitUrlAsync(scooterKind)
                : giftKind
                  ? renderSpecialGiftThumbnailAsync(giftKind)
                  : cafeFoodId
                    ? renderCafeFoodThumbnailAsync(cafeFoodId)
                    : Promise.resolve(null);
        void renderPromise.then((url) => {
          if (!cancelled && url) {
            setGlbThumbUrl(url);
          }
        });
      }, 36);
    };

    if (el && typeof IntersectionObserver !== 'undefined') {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            obs.disconnect();
            triggerRender();
          }
        },
        { rootMargin: '160px' },
      );
      obs.observe(el);
      return () => {
        cancelled = true;
        if (deferTimer) window.clearTimeout(deferTimer);
        obs.disconnect();
      };
    }

    triggerRender();
    return () => {
      cancelled = true;
      if (deferTimer) window.clearTimeout(deferTimer);
    };
  }, [
    outfitGlbPath,
    motionItemId,
    furnitureId,
    scooterKind,
    giftKind,
    cafeFoodId,
    fishingGearId,
    isFishingRod,
  ]);

  const portraitSrc = useMemo(() => {
    if (item.previewImageUrl) return item.previewImageUrl;
    if (glbThumbUrl) return glbThumbUrl;
    return '';
  }, [item.previewImageUrl, glbThumbUrl]);

  const isCardVariant = variant === 'card';

  if (portraitSrc) {
    const isBeautyThumb =
      Boolean(item.previewThumbFlipY) || portraitSrc.includes('/assets/beauty/');
    const isMotionThumb = Boolean(motionItemId && glbThumbUrl && portraitSrc === glbThumbUrl);
    const isOutfitThumb = Boolean(outfitGlbPath && glbThumbUrl && portraitSrc === glbThumbUrl);
    return (
      <div
        ref={containerRef}
        className={`${sizeClass} ${
          isCardVariant
            ? ''
            : 'rounded-xl border border-black/10'
        } overflow-hidden flex items-center justify-center shrink-0`}
        style={{
          backgroundColor:
            isBeautyThumb || isMotionThumb
              ? '#FFFDFC'
              : (stageBgHex ?? (isCardVariant ? '#F5EDE2' : '#F3ECE1')),
        }}
      >
        <img
          src={portraitSrc}
          alt={item.title}
          className={`w-full h-full ${
            item.previewImageUrl && !isBeautyThumb && !isOutfitThumb && !isMotionThumb
              ? 'object-cover'
              : isMotionThumb
                ? isCardVariant
                  ? 'object-contain p-1.5'
                  : 'object-contain p-0.5'
                : isCardVariant
                  ? 'object-contain p-2 transition-transform duration-200 group-hover:scale-[1.04]'
                  : 'object-contain p-1'
          } ${item.previewThumbFlipY ? 'scale-y-[-1]' : ''}`}
        />
      </div>
    );
  }

  const giftVisualKind = resolveGiftVisualKindFromStoreItem(item);
  if (giftVisualKind) {
    return (
      <div
        ref={containerRef}
        className={`${sizeClass} ${
          isCardVariant ? '' : 'rounded-xl border border-black/10'
        } flex items-center justify-center shrink-0 overflow-hidden`}
        style={{ backgroundColor: stageBgHex ?? '#F7F1E7' }}
      >
        <GiftItemArtwork
          kind={giftVisualKind}
          uid={`store_${item.id}`}
          className={`${
            isCardVariant ? 'w-[72%] h-[72%] transition-transform duration-200 group-hover:scale-[1.05]' : 'w-[82%] h-[82%]'
          } drop-shadow-[0_2px_4px_rgba(35,24,18,0.18)]`}
        />
      </div>
    );
  }

  const col = item.colorVariants[0];
  return (
    <div
      ref={containerRef}
      className={`${isCardVariant ? sizeClass : ''} shrink-0 flex items-center justify-center`}
      style={isCardVariant ? { backgroundColor: stageBgHex ?? '#F5EDE2' } : undefined}
    >
      <ProductArchetypeArtwork
        archetype={item.archetype3d}
        primaryHex={col?.primaryHex ?? fallbackPrimaryHex}
        secondaryHex={col?.secondaryHex ?? fallbackSecondaryHex}
        accentHex={col?.accentHex ?? fallbackAccentHex}
        sizeClass={isCardVariant ? 'w-24 h-24' : sizeClass}
      />
    </div>
  );
});
CatalogItemThumbnail.displayName = 'CatalogItemThumbnail';

export const ShopStorefrontTabletModal: React.FC<ShopStorefrontTabletModalProps> = ({
  lotId,
  buildingFormId,
  config,
  isOwner,
  ownerAccountId,
  visitorAccountId,
  respiteBalance,
  solBalance = 0,
  usdcBalance = 0,
  walletConnected = false,
  accountDisplayName = 'Citizen',
  onConnectWallet,
  onEquipPurchasedItem,
  solUsdPrice: solUsdPriceProp,
  cercoinBalance = 0,
  ownedMerchantItemIds,
  ownedApparelIds = [],
  playerAvatarGender = 'female',
  playerEquippedDraftByGender,
  billboardLogoUrl,
  leaseExpiresText,
  isGracePeriod,
  termDays,
  onClose,
  onUpdateConfig,
  onUpdateBillboardLogo,
  onAtomicPurchase,
  onCercoinPurchase,
  onExtendLease,
  onEndLease,
  onRemoveBuilding,
  districtStudioActions,
  initialWestPlazaDepartment,
  initialHarborDepartment,
  harborFishMarketProps,
}) => {
  const isWestPlazaHub = lotId === 'WEST-PLAZA';
  const isCentralPlazaHub = lotId === 'CENTRAL-PLAZA';
  const isBeachfrontHarborHub = lotId === 'BEACHFRONT-HARBOR';
  const isDistrictHub = isWestPlazaHub || isCentralPlazaHub || isBeachfrontHarborHub;
  const [liveSolUsd, setLiveSolUsd] = useState<number>(
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : DEFAULT_FALLBACK_SOL_USD,
  );
  useEffect(() => {
    if (solUsdPriceProp && solUsdPriceProp > 0) {
      setLiveSolUsd(solUsdPriceProp);
      return;
    }
    let cancelled = false;
    void fetchSolanaSimplePrices(['solana'])
      .then((map) => {
        const usd = map.solana?.usd;
        if (!cancelled && typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
          setLiveSolUsd(usd);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [solUsdPriceProp]);
  const effectiveSolUsd =
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : liveSolUsd;
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';
  const shopDioramaAnchorRef = useRef<HTMLDivElement | null>(null);
  const [wardrobeCatalogRevision, setWardrobeCatalogRevision] = useState(0);
  const [isPurchasing, setIsPurchasing] = useState(false);
  useEffect(() => {
    if (!isDistrictHub) return;
    let active = true;
    void loadExternalWardrobeCatalogs().then((count) => {
      if (active && count > 0) {
        setWardrobeCatalogRevision((r) => r + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [isDistrictHub]);

  const westPlazaDepts = useMemo(() => {
    void wardrobeCatalogRevision;
    return isWestPlazaHub
      ? buildWestPlazaDepartments()
      : ({} as ReturnType<typeof buildWestPlazaDepartments>);
  }, [isWestPlazaHub, wardrobeCatalogRevision]);
  const centralPlazaDepts = useMemo(() => {
    void wardrobeCatalogRevision;
    return isCentralPlazaHub
      ? buildCentralPlazaDepartments()
      : ({} as ReturnType<typeof buildCentralPlazaDepartments>);
  }, [isCentralPlazaHub, wardrobeCatalogRevision]);
  const beachfrontHarborDepts = useMemo(() => {
    void wardrobeCatalogRevision;
    return isBeachfrontHarborHub
      ? buildBeachfrontHarborDepartments()
      : ({} as ReturnType<typeof buildBeachfrontHarborDepartments>);
  }, [isBeachfrontHarborHub, wardrobeCatalogRevision]);

  const [activeWestPlazaDept, setActiveWestPlazaDept] = useState<WestPlazaDepartmentId>(
    initialWestPlazaDepartment ?? 'outfits',
  );
  const [activeCentralPlazaDept, setActiveCentralPlazaDept] =
    useState<CentralPlazaDepartmentId>('glow');
  const [activeHarborDept, setActiveHarborDept] = useState<BeachfrontHarborDepartmentId>(
    initialHarborDepartment ?? 'fishing_gear',
  );
  const [activeSubGroupFilter, setActiveSubGroupFilter] = useState<string>('All');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const quickChoiceStripRef = useRef<HTMLDivElement | null>(null);
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'unowned'>('all');
  const [priceSort, setPriceSort] = useState<'default' | 'low_to_high' | 'high_to_low'>('default');
  const [visibleStripCount, setVisibleStripCount] = useState<number>(24);
  // Mount the hero building diorama immediately on Frame 0 when opening on the Home tab
  // (where no product turntable is mounted), and only stagger if opening directly into a Shop department.
  const opensDirectlyIntoShopTab = Boolean(
    (isWestPlazaHub && initialWestPlazaDepartment) ||
      (isBeachfrontHarborHub && initialHarborDepartment),
  );
  const [is3dStageMounted, setIs3dStageMounted] = useState<boolean>(false);
  const [isDioramaReady, setIsDioramaReady] = useState<boolean>(() => !opensDirectlyIntoShopTab);
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      setIs3dStageMounted(true);
      if (!isDioramaReady) {
        raf2 = window.requestAnimationFrame(() => {
          setIsDioramaReady(true);
        });
      }
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [isDioramaReady]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDownOutside = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDownOutside);
    return () => window.removeEventListener('mousedown', onPointerDownOutside);
  }, [filterOpen]);

  const [activeTab, setActiveTab] = useState<TabletTabId>(() =>
    (isWestPlazaHub && initialWestPlazaDepartment) ||
    (isBeachfrontHarborHub && initialHarborDepartment)
      ? 'shop'
      : 'home',
  );
  const [shopBrowseView, setShopBrowseView] = useState<'grid' | 'detail'>('grid');
  const [storeSalesCounts, setStoreSalesCounts] = useState<StoreItemSalesMap>(() =>
    readStoreSalesCounts(),
  );
  const [homeRotationSeed, setHomeRotationSeed] = useState<number>(
    () => ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1,
  );
  const [atelierDropNowMs, setAtelierDropNowMs] = useState<number>(() => Date.now());
  // Pause the background 3D city world while the fullscreen storefront tablet is open so
  // storefront turntables & avatar try-on never contend with CerriaArena for WebGL GPU resources,
  // and cleanly resume the city loop the instant the storefront closes.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('wardrobe-studio-pause', { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('wardrobe-studio-pause', { detail: { paused: false } }));
    };
  }, []);
  useEffect(() => {
    if (!isDistrictHub) return;
    setAtelierDropNowMs(Date.now());
    // Coarse 60-second check for window status only — the live 1-second HH:MM:SS display lives
    // inside `<AtelierDropLiveClock />` so the full 6,700-line modal never re-renders every second!
    const id = window.setInterval(() => {
      setAtelierDropNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isDistrictHub]);

  const activeAtelierDropSpec = isCentralPlazaHub
    ? NADIA_CENTRAL_PLAZA_ATELIER_DROP
    : HANA_WEST_PLAZA_ATELIER_DROP;

  const atelierDropWindow = useMemo(
    () => computeCurrentAtelierDropWindow(atelierDropNowMs),
    [atelierDropNowMs],
  );
  const atelierDropCountdown = useMemo(
    () =>
      evaluateAtelierDropCountdown(
        atelierDropNowMs,
        atelierDropWindow.startsAtMs,
        atelierDropWindow.endsAtMs,
      ),
    [atelierDropNowMs, atelierDropWindow.startsAtMs, atelierDropWindow.endsAtMs],
  );
  const atelierDropShowcaseItems = useMemo(
    () =>
      isWestPlazaHub
        ? resolveAtelierDropShowcaseItems(westPlazaDepts, HANA_WEST_PLAZA_ATELIER_DROP)
        : isCentralPlazaHub
          ? resolveCentralPlazaAtelierDropShowcaseItems(
              centralPlazaDepts,
              NADIA_CENTRAL_PLAZA_ATELIER_DROP,
            )
          : [],
    [isWestPlazaHub, isCentralPlazaHub, westPlazaDepts, centralPlazaDepts],
  );
  const [selectedAtelierDropSlotId, setSelectedAtelierDropSlotId] = useState<string>(
    activeAtelierDropSpec.slots[0]?.slotId ?? 'atelier_drop_01',
  );
  const [atelierDropMintedCounts, setAtelierDropMintedCounts] = useState<Record<string, number>>(
    () => {
      try {
        const raw = window.localStorage.getItem('cerria_atelier_drop_minted_v1');
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, number>;
        }
      } catch {
        // Ignore storage read errors
      }
      return {};
    },
  );
  const recordAtelierDropMint = useCallback((itemId: string) => {
    setAtelierDropMintedCounts((prev) => {
      const next = { ...prev, [itemId]: (prev[itemId] ?? 0) + 1 };
      try {
        window.localStorage.setItem('cerria_atelier_drop_minted_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);
  const activeAtelierDropEntry = useMemo(
    () =>
      atelierDropShowcaseItems.find((entry) => entry.slotId === selectedAtelierDropSlotId) ??
      atelierDropShowcaseItems[0] ??
      null,
    [atelierDropShowcaseItems, selectedAtelierDropSlotId],
  );
  const [atelierDropStageMode, setAtelierDropStageMode] = useState<'avatar' | 'object'>('avatar');
  const [atelierDropPreviewGender, setAtelierDropPreviewGender] = useState<'male' | 'female'>(
    () => playerAvatarGender,
  );
  useEffect(() => {
    setAtelierDropPreviewGender(playerAvatarGender);
  }, [playerAvatarGender]);
  useEffect(() => {
    setAtelierDropStageMode('avatar');
  }, [selectedAtelierDropSlotId]);

  const atelierDropAvatarPreview = useMemo(() => {
    void wardrobeCatalogRevision;
    const invId = activeAtelierDropEntry?.catalogItem.linkedInventoryItemId;
    if (!invId) return null;
    const wItem = getWardrobeCatalogItemById(invId);
    if (!wItem || wItem.slot === 'body_shape' || wItem.slot.startsWith('style_')) {
      return null;
    }
    const targetGender: 'male' | 'female' =
      wItem.gender === 'male'
        ? 'male'
        : wItem.gender === 'female'
          ? 'female'
          : atelierDropPreviewGender;
    const equippedSource =
      playerEquippedDraftByGender?.[playerAvatarGender] ??
      playerEquippedDraftByGender?.[targetGender] ??
      null;
    const ownedEquipped = equippedSource
      ? sanitizeDraftToOwnedOnly(equippedSource, ownedApparelIds, playerAvatarGender)
      : null;
    const baseDraft: WardrobeOutfitDraft = {
      ...EMPTY_WARDROBE_DRAFT,
      animSetId: ownedEquipped?.animSetId ?? DEFAULT_WARDROBE_ANIM_SET_ID,
    };
    const draft = applyItemSelectionToDraft(baseDraft, wItem);
    return {
      wardrobeItem: wItem,
      gender: targetGender,
      canToggleGender: wItem.gender === 'unisex',
      cameraFocus: (wItem.slot.startsWith('face_') ? 'face' : 'full') as 'full' | 'face',
      draft,
    };
  }, [
    wardrobeCatalogRevision,
    activeAtelierDropEntry,
    atelierDropPreviewGender,
    playerEquippedDraftByGender,
    playerAvatarGender,
    ownedApparelIds,
  ]);

  // 3D Avatar Try-On state (Mix & Match across outfit slots + Auto-Rig Gender + Auto-Return to Building on non-outfit tabs)
  const [isAvatarTryOnOpen, setIsAvatarTryOnOpen] = useState<boolean>(false);
  const [activeTryOnGender, setActiveTryOnGender] = useState<'male' | 'female'>(
    () => playerAvatarGender,
  );
  const [tryOnDraftByGender, setTryOnDraftByGender] = useState<
    Record<'male' | 'female', WardrobeOutfitDraft>
  >(() => ({
    male: { ...EMPTY_WARDROBE_DRAFT },
    female: { ...EMPTY_WARDROBE_DRAFT },
  }));

  // Keep default try-on gender synced with player's avatar when idle and unfiltered
  useEffect(() => {
    if (!isAvatarTryOnOpen && genderFilter === 'all') {
      setActiveTryOnGender(playerAvatarGender);
    }
  }, [playerAvatarGender, isAvatarTryOnOpen, genderFilter]);

  // Merge the player's currently equipped animation style into the 3D try-on draft (without polluting tried-on item chips)
  const tryOnStageDraft = useMemo<WardrobeOutfitDraft>(() => {
    void wardrobeCatalogRevision;
    const baseDraft = tryOnDraftByGender[activeTryOnGender];
    const equippedSource =
      playerEquippedDraftByGender?.[playerAvatarGender] ??
      playerEquippedDraftByGender?.[activeTryOnGender] ??
      null;
    if (!equippedSource) return baseDraft;
    const ownedEquipped = sanitizeDraftToOwnedOnly(
      equippedSource,
      ownedApparelIds,
      playerAvatarGender,
    );
    return {
      ...baseDraft,
      animSetId: ownedEquipped.animSetId ?? DEFAULT_WARDROBE_ANIM_SET_ID,
      dancePoseId: ownedEquipped.dancePoseId ?? null,
      stylePoseId: ownedEquipped.stylePoseId ?? null,
      styleActionId: ownedEquipped.styleActionId ?? null,
    };
  }, [
    wardrobeCatalogRevision,
    tryOnDraftByGender,
    activeTryOnGender,
    playerEquippedDraftByGender,
    playerAvatarGender,
    ownedApparelIds,
  ]);
  const [tryOnStoreItemByWardrobeId, setTryOnStoreItemByWardrobeId] = useState<
    Record<string, { storeItemId: string; title: string; slotLabel: string }>
  >({});

  const isTryOnSupportedDepartment =
    activeTab === 'shop' &&
    (isWestPlazaHub
      ? activeWestPlazaDept === 'outfits'
      : isCentralPlazaHub
        ? activeCentralPlazaDept === 'glow'
        : isBeachfrontHarborHub
          ? activeHarborDept === 'beachwear'
          : true);

  useEffect(() => {
    if (!isTryOnSupportedDepartment && isAvatarTryOnOpen) {
      setIsAvatarTryOnOpen(false);
    }
  }, [isTryOnSupportedDepartment, isAvatarTryOnOpen]);

  const showAvatarTryOnStage = isAvatarTryOnOpen && isTryOnSupportedDepartment;
  const isHarborFishMarketView =
    isBeachfrontHarborHub && activeTab === 'shop' && activeHarborDept === 'fish_market';

  const dioramaViewPreset: ShopBuildingDioramaViewPreset =
    activeTab === 'home'
      ? 'home'
      : activeTab === 'shop' && !showAvatarTryOnStage && !isHarborFishMarketView
        ? 'shop_corner'
        : 'hidden';
  const isDioramaInteractiveTab =
    activeTab === 'home' ||
    (activeTab === 'shop' && !showAvatarTryOnStage && !isHarborFishMarketView);
  useEffect(() => {
    if (isWestPlazaHub && initialWestPlazaDepartment) {
      setActiveWestPlazaDept(initialWestPlazaDepartment);
      const firstItem = westPlazaDepts[initialWestPlazaDepartment]?.items[0];
      if (firstItem) setSelectedItemId(firstItem.id);
      setActiveSubGroupFilter('All');
      setShopBrowseView('grid');
      setActiveTab('shop');
    }
  }, [isWestPlazaHub, initialWestPlazaDepartment, westPlazaDepts]);
  useEffect(() => {
    if (isBeachfrontHarborHub && initialHarborDepartment) {
      setActiveHarborDept(initialHarborDepartment);
      const firstItem = beachfrontHarborDepts[initialHarborDepartment]?.items[0];
      if (firstItem) setSelectedItemId(firstItem.id);
      setActiveSubGroupFilter('All');
      setShopBrowseView('grid');
      setActiveTab('shop');
    }
  }, [isBeachfrontHarborHub, initialHarborDepartment, beachfrontHarborDepts]);

  const activeWestDept = westPlazaDepts[activeWestPlazaDept];
  const activeCentralDept = centralPlazaDepts[activeCentralPlazaDept];
  const activeHarborDeptData = beachfrontHarborDepts[activeHarborDept];
  const activeDistrictDept = isWestPlazaHub
    ? activeWestDept
    : isBeachfrontHarborHub
      ? activeHarborDeptData
      : activeCentralDept;

  const ownedMerchantSet = useMemo(() => new Set(ownedMerchantItemIds), [ownedMerchantItemIds]);
  const ownedApparelSet = useMemo(() => new Set(ownedApparelIds), [ownedApparelIds]);

  const isStoreItemOwned = useCallback(
    (item: StoreCatalogItem): boolean => {
      const invId = item.linkedInventoryItemId;
      if (!invId) return false;
      if (ownedApparelSet.has(invId) || ownedMerchantSet.has(invId)) return true;
      const wardrobeItem = getWardrobeCatalogItemById(invId);
      if (wardrobeItem) {
        return isWardrobeItemOwned(wardrobeItem, ownedApparelIds);
      }
      return false;
    },
    [ownedApparelIds, ownedApparelSet, ownedMerchantSet],
  );

  const resolveItemGender = useCallback((item: StoreCatalogItem): 'male' | 'female' | 'unisex' => {
    if (item.itemGender) return item.itemGender;
    const cat = item.categoryLabel.toUpperCase();
    if (cat.includes('WOMEN') || cat.includes('FEMALE')) return 'female';
    if (cat.includes('MEN') || cat.includes('MALE')) return 'male';
    const fitSpec = item.previewSpecs?.find((s) => s.label.toLowerCase() === 'fit')?.value ?? '';
    if (/female|women/i.test(fitSpec)) return 'female';
    if (/male|men/i.test(fitSpec)) return 'male';
    return 'unisex';
  }, []);

  const westPlazaDeptByItemId = useMemo(() => {
    const map: Record<string, WestPlazaDepartmentId> = {};
    (Object.keys(westPlazaDepts) as WestPlazaDepartmentId[]).forEach((deptId) => {
      westPlazaDepts[deptId].items.forEach((it) => {
        map[it.id] = deptId;
      });
    });
    return map;
  }, [westPlazaDepts]);

  const centralPlazaDeptByItemId = useMemo(() => {
    const map: Record<string, CentralPlazaDepartmentId> = {};
    (Object.keys(centralPlazaDepts) as CentralPlazaDepartmentId[]).forEach((deptId) => {
      centralPlazaDepts[deptId].items.forEach((it) => {
        map[it.id] = deptId;
      });
    });
    return map;
  }, [centralPlazaDepts]);

  const harborDeptByItemId = useMemo(() => {
    const map: Record<string, BeachfrontHarborDepartmentId> = {};
    (Object.keys(beachfrontHarborDepts) as BeachfrontHarborDepartmentId[]).forEach((deptId) => {
      beachfrontHarborDepts[deptId].items.forEach((it) => {
        map[it.id] = deptId;
      });
    });
    return map;
  }, [beachfrontHarborDepts]);

  const rawDeptItems = useMemo(() => {
    const base = isWestPlazaHub
      ? (activeWestDept?.items ?? [])
      : isCentralPlazaHub
        ? (activeCentralDept?.items ?? [])
        : isBeachfrontHarborHub
          ? (activeHarborDeptData?.items ?? [])
          : config.items;
    // Free wear belongs in the player's wardrobe, not in merchant catalogs.
    return base.filter((it) => storeItemUnitPrice(it) > 0);
  }, [
    isWestPlazaHub,
    isCentralPlazaHub,
    isBeachfrontHarborHub,
    activeWestDept?.items,
    activeCentralDept?.items,
    activeHarborDeptData?.items,
    config.items,
  ]);

  const availableSubGroups = useMemo(() => {
    if (!isDistrictHub) return [];
    const seen = new Set<string>();
    for (const it of rawDeptItems) {
      if (genderFilter !== 'all') {
        const g = resolveItemGender(it);
        if (g !== 'unisex' && g !== genderFilter) continue;
      }
      if (it.subGroupLabel) seen.add(it.subGroupLabel);
    }
    const list = Array.from(seen);
    return list.length > 1 ? ['All', ...list] : [];
  }, [isDistrictHub, rawDeptItems, genderFilter, resolveItemGender]);

  useEffect(() => {
    if (
      activeSubGroupFilter !== 'All' &&
      availableSubGroups.length > 0 &&
      !availableSubGroups.includes(activeSubGroupFilter)
    ) {
      setActiveSubGroupFilter('All');
    }
  }, [activeSubGroupFilter, availableSubGroups]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (genderFilter !== 'all') count += 1;
    if (ownershipFilter !== 'all') count += 1;
    if (priceSort !== 'default') count += 1;
    return count;
  }, [genderFilter, ownershipFilter, priceSort]);

  const resetStoreFilters = useCallback(() => {
    setGenderFilter('all');
    setOwnershipFilter('all');
    setPriceSort('default');
    setSearchQuery('');
  }, []);

  const displayItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = rawDeptItems.filter((it) => {
      if (isDistrictHub && activeSubGroupFilter !== 'All' && it.subGroupLabel !== activeSubGroupFilter) {
        return false;
      }
      if (genderFilter !== 'all') {
        const g = resolveItemGender(it);
        if (g !== 'unisex' && g !== genderFilter) return false;
      }
      if (ownershipFilter !== 'all') {
        const owned = isStoreItemOwned(it);
        if (ownershipFilter === 'owned' && !owned) return false;
        if (ownershipFilter === 'unowned' && owned) return false;
      }

      if (q) {
        const hay = `${it.title} ${it.categoryLabel} ${it.description} ${it.subGroupLabel ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (priceSort === 'low_to_high') {
      return [...filtered].sort((a, b) => storeItemUnitPrice(a) - storeItemUnitPrice(b));
    }
    if (priceSort === 'high_to_low') {
      return [...filtered].sort((a, b) => storeItemUnitPrice(b) - storeItemUnitPrice(a));
    }
    return filtered;
  }, [
    rawDeptItems,
    isDistrictHub,
    activeSubGroupFilter,
    genderFilter,
    ownershipFilter,
    priceSort,
    searchQuery,
    resolveItemGender,
    isStoreItemOwned,
  ]);

  useEffect(() => {
    setVisibleStripCount(24);
  }, [
    activeWestPlazaDept,
    activeCentralPlazaDept,
    activeSubGroupFilter,
    genderFilter,
    ownershipFilter,
    priceSort,
    searchQuery,
  ]);

  const allCatalogItemsForBag = useMemo(
    () =>
      isWestPlazaHub
        ? [
            ...Object.values(westPlazaDepts).flatMap((dept) => dept.items),
            ...atelierDropShowcaseItems.map((entry) => entry.catalogItem),
          ]
        : isCentralPlazaHub
          ? [
              ...Object.values(centralPlazaDepts).flatMap((dept) => dept.items),
              ...atelierDropShowcaseItems.map((entry) => entry.catalogItem),
            ]
          : isBeachfrontHarborHub
            ? Object.values(beachfrontHarborDepts).flatMap((dept) => dept.items)
            : config.items,
    [
      isWestPlazaHub,
      isCentralPlazaHub,
      isBeachfrontHarborHub,
      westPlazaDepts,
      atelierDropShowcaseItems,
      centralPlazaDepts,
      beachfrontHarborDepts,
      config.items,
    ],
  );

  const theme = isBeachfrontHarborHub
    ? BEACHFRONT_HARBOR_THEME
    : isCentralPlazaHub
      ? CENTRAL_PLAZA_THEME
      : SHOP_BUILDING_THEMES[buildingFormId] ?? SHOP_BUILDING_THEMES.brick_rooftop_deck;
  const formSpec = SHOP_BUILDING_FORMS[buildingFormId];

  // Allow owner to toggle between Owner Studio and Visitor View-Only preview;
  // other players are strictly View Only (`canAccessManage === false`).
  const [previewAsVisitor, setPreviewAsVisitor] = useState<boolean>(false);
  const canAccessManage = canEditStorefrontConfig({
    lotId,
    isOwner,
    previewAsVisitor,
  });

  useEffect(() => {
    if (!canAccessManage && activeTab === 'manage') {
      setActiveTab('home');
    }
  }, [canAccessManage, activeTab]);

  const [selectedItemId, setSelectedItemId] = useState<string>(
    () => displayItems[0]?.id ?? config.items[0]?.id ?? '',
  );
  useEffect(() => {
    if (shopBrowseView !== 'detail') return;
    const strip = quickChoiceStripRef.current;
    if (!strip) return;
    const activeBtn = strip.querySelector<HTMLElement>('[data-quick-choice-active="true"]');
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [shopBrowseView, selectedItemId]);
  const [selectedColorByItemId, setSelectedColorByItemId] = useState<Record<string, string>>({});
  const [selectedTierByItemId, setSelectedTierByItemId] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState<number>(1);
  const [bagItems, setBagItems] = useState<BagLineItem[]>([]);
  const [, setToastMessage] = useState<string | null>(null);
  const [confirmOutcome, setConfirmOutcome] = useState<{
    status: 'idle' | 'processing' | 'success' | 'error';
    message?: string;
    txHash?: string;
    explorerUrl?: string;
    remainingRespite?: number;
    remainingCercoin?: number;
    orderReceipt?: CerriaOrderReceipt;
  }>({ status: 'idle' });
  const [pendingConfirmPurchase, setPendingConfirmPurchase] = useState<{
    title: string;
    subtitle: string;
    itemCategory?: string;
    equipItemId?: string;
    receiptItems?: OrderReceiptLineItem[];
    totalLabel: string;
    requiredRespite: number;
    requiredCercoin: number;
    ownerSettledRespite?: number;
    cityFeeRespite?: number;
    onConfirm: (paymentOptions?: {
      currency?: CheckoutCurrency;
      qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string; reference?: string };
    }) =>
      | Promise<{ ok: boolean; message?: string; txHash?: string; explorerUrl?: string } | void>
      | { ok: boolean; message?: string; txHash?: string; explorerUrl?: string }
      | void;
  } | null>(null);
  const [solanaPayStorefrontMode, setSolanaPayStorefrontMode] = useState<'direct' | 'qr' | null>(null);
  const [selectedPayMethodOverride, setSelectedPayMethodOverride] = useState<
    'RESPITE' | 'USDC' | 'SOL' | 'QR' | null
  >(null);
  const [payMethodPickerOpen, setPayMethodPickerOpen] = useState<boolean>(false);
  const [activeReceiptModal, setActiveReceiptModal] = useState<CerriaOrderReceipt | null>(null);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState<boolean>(false);
  const [accountReceipts, setAccountReceipts] = useState<CerriaOrderReceipt[]>(() =>
    loadOrderReceiptsForAccount(visitorAccountId),
  );
  useEffect(() => {
    setAccountReceipts(loadOrderReceiptsForAccount(visitorAccountId));
  }, [visitorAccountId]);
  const [confirmPinInput, setConfirmPinInput] = useState<string>('');
  const [confirmPinVisible, setConfirmPinVisible] = useState<boolean>(false);
  const [confirmPinError, setConfirmPinError] = useState<string | null>(null);
  const [isVerifyingConfirmPin, setIsVerifyingConfirmPin] = useState<boolean>(false);
  const [keepPinUnlocked, setKeepPinUnlocked] = useState<boolean>(true);
  const [pinSessionDurationId, setPinSessionDurationId] = useState<WalletPinSessionDurationId>(
    DEFAULT_WALLET_PIN_SESSION_DURATION,
  );
  const [pinSessionNonce, setPinSessionNonce] = useState<number>(0);

  useEffect(() => {
    if (pendingConfirmPurchase) {
      setConfirmPinInput('');
      setConfirmPinVisible(false);
      setConfirmPinError(null);
      setIsVerifyingConfirmPin(false);
    }
  }, [pendingConfirmPurchase]);

  // Owner Manage Store Editing State
  const [logoInputUrl, setLogoInputUrl] = useState<string>(billboardLogoUrl ?? '');
  const [isUploadingBannerImage, setIsUploadingBannerImage] = useState<boolean>(false);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerRawSourceByLotRef = useRef<Record<string, string>>({});
  const bannerRenderSeqRef = useRef<number>(0);
  const bannerDebounceRef = useRef<number | null>(null);
  const [bannerFitMode, setBannerFitMode] = useState<BillboardFitMode>(
    DEFAULT_BILLBOARD_IMAGE_PLACEMENT.fitMode,
  );
  const [bannerZoom, setBannerZoom] = useState<number>(DEFAULT_BILLBOARD_IMAGE_PLACEMENT.zoom);
  const [bannerOffsetX, setBannerOffsetX] = useState<number>(
    DEFAULT_BILLBOARD_IMAGE_PLACEMENT.offsetX,
  );
  const [bannerOffsetY, setBannerOffsetY] = useState<number>(
    DEFAULT_BILLBOARD_IMAGE_PLACEMENT.offsetY,
  );
  const [bannerBrightness, setBannerBrightness] = useState<number>(
    DEFAULT_BILLBOARD_IMAGE_PLACEMENT.brightness,
  );
  const [hasEditableImageSource, setHasEditableImageSource] = useState<boolean>(
    Boolean(billboardLogoUrl),
  );

  useEffect(() => {
    setLogoInputUrl(billboardLogoUrl ?? '');
    setHasEditableImageSource(Boolean(billboardLogoUrl));
  }, [billboardLogoUrl, lotId]);

  useEffect(() => {
    return () => {
      if (bannerDebounceRef.current !== null) {
        window.clearTimeout(bannerDebounceRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const defaultLotConfig = useMemo(
    () => createDefaultLotStorefrontConfig(lotId, buildingFormId),
    [lotId, buildingFormId],
  );
  const [showOptionalStoreTextFields, setShowOptionalStoreTextFields] = useState(false);

  const isAllDefaultStoreTexts = useMemo(() => {
    if (!config.userCustomized) return true;
    return (
      config.brandName === defaultLotConfig.brandName &&
      config.brandCategory === defaultLotConfig.brandCategory &&
      (config.heroHeadlineLines[0] ?? '') === (defaultLotConfig.heroHeadlineLines[0] ?? '') &&
      (config.heroHeadlineLines[1] ?? '') === (defaultLotConfig.heroHeadlineLines[1] ?? '') &&
      (config.heroHeadlineLines[2] ?? '') === (defaultLotConfig.heroHeadlineLines[2] ?? '') &&
      config.heroTagsLine === defaultLotConfig.heroTagsLine &&
      config.footerTagline === defaultLotConfig.footerTagline &&
      config.seasonTag === defaultLotConfig.seasonTag &&
      config.seasonHeadline === defaultLotConfig.seasonHeadline &&
      config.seasonSubtitle === defaultLotConfig.seasonSubtitle &&
      (config.stickyNoteLines[0] ?? '') === (defaultLotConfig.stickyNoteLines[0] ?? '') &&
      (config.stickyNoteLines[1] ?? '') === (defaultLotConfig.stickyNoteLines[1] ?? '') &&
      (config.stickyNoteLines[2] ?? '') === (defaultLotConfig.stickyNoteLines[2] ?? '')
    );
  }, [config, defaultLotConfig]);

  const getOwnerEditorFieldValue = (val: string | undefined): string =>
    isAllDefaultStoreTexts ? '' : (val ?? '');

  const displayBrandName = config.brandName?.trim() || defaultLotConfig.brandName;
  const displayBrandCategory = config.brandCategory?.trim() || defaultLotConfig.brandCategory;
  const displayFooterTagline = config.footerTagline?.trim() || defaultLotConfig.footerTagline;
  const displayHeroHeadlineLines: [string, string, string] = config.heroHeadlineLines.some(
    (l) => (l ?? '').trim().length > 0,
  )
    ? config.heroHeadlineLines
    : defaultLotConfig.heroHeadlineLines;
  const displayHeroTagsLine = config.heroTagsLine?.trim() || defaultLotConfig.heroTagsLine;
  const displayStickyNoteLines: [string, string, string] = config.stickyNoteLines.some(
    (l) => (l ?? '').trim().length > 0,
  )
    ? config.stickyNoteLines
    : defaultLotConfig.stickyNoteLines;
  const displaySeasonTag = config.seasonTag?.trim() || defaultLotConfig.seasonTag;
  const displaySeasonHeadline = config.seasonHeadline?.trim() || defaultLotConfig.seasonHeadline;
  const displaySeasonSubtitle = config.seasonSubtitle?.trim() || defaultLotConfig.seasonSubtitle;

  const handleOwnerUpdateConfig = (patch: Partial<LotStorefrontConfig>) => {
    if (!canAccessManage) return;
    onUpdateConfig({
      ...config,
      ...patch,
      userCustomized: true,
    });
  };

  const handleOwnerUpdateTextConfig = (patch: Partial<LotStorefrontConfig>) => {
    if (!canAccessManage) return;
    const baseTextPatch: Partial<LotStorefrontConfig> = isAllDefaultStoreTexts
      ? {
          brandName: '',
          brandCategory: '',
          heroHeadlineLines: ['', '', ''],
          heroTagsLine: '',
          footerTagline: '',
          seasonTag: '',
          seasonHeadline: '',
          seasonSubtitle: '',
          stickyNoteLines: ['', '', ''],
        }
      : {};
    onUpdateConfig({
      ...config,
      ...baseTextPatch,
      ...patch,
      userCustomized: true,
    });
  };

  const handleClearAllStoreTexts = () => {
    if (!canAccessManage) return;
    onUpdateConfig({
      ...config,
      brandName: '',
      brandCategory: '',
      heroHeadlineLines: ['', '', ''],
      heroTagsLine: '',
      footerTagline: '',
      seasonTag: '',
      seasonHeadline: '',
      seasonSubtitle: '',
      stickyNoteLines: ['', '', ''],
      userCustomized: true,
    });
    showToast('Cleared all custom store text fields.');
  };

  const applyPlacementRender = async (
    nextOpts: {
      fitMode: BillboardFitMode;
      zoom: number;
      offsetX: number;
      offsetY: number;
      brightness: number;
    },
    explicitSourceUrl?: string,
  ) => {
    if (!canAccessManage) return;
    let source =
      explicitSourceUrl ||
      bannerRawSourceByLotRef.current[lotId] ||
      billboardLogoUrl ||
      logoInputUrl.trim();
    if (!source) return;
    if (!bannerRawSourceByLotRef.current[lotId] && source.startsWith('data:')) {
      bannerRawSourceByLotRef.current[lotId] = source;
    }

    const seq = ++bannerRenderSeqRef.current;
    try {
      const rendered = await renderBillboardImageFromSource(source, {
        ...nextOpts,
        formId: buildingFormId,
      });
      if (seq !== bannerRenderSeqRef.current) return;
      onUpdateBillboardLogo(rendered);
      setLogoInputUrl(rendered);
      setHasEditableImageSource(true);
    } catch {
      if (seq !== bannerRenderSeqRef.current) return;
      showToast('External image URLs cannot be auto-cropped; upload a file directly to adjust positioning.');
    }
  };

  const scheduleBillboardPlacementChange = (
    patch: Partial<{
      fitMode: BillboardFitMode;
      zoom: number;
      offsetX: number;
      offsetY: number;
      brightness: number;
    }>,
    immediate = false,
  ) => {
    const next = {
      fitMode: patch.fitMode ?? bannerFitMode,
      zoom: patch.zoom ?? bannerZoom,
      offsetX: patch.offsetX ?? bannerOffsetX,
      offsetY: patch.offsetY ?? bannerOffsetY,
      brightness: patch.brightness ?? bannerBrightness,
    };
    setBannerFitMode(next.fitMode);
    setBannerZoom(next.zoom);
    setBannerOffsetX(next.offsetX);
    setBannerOffsetY(next.offsetY);
    setBannerBrightness(next.brightness);

    if (bannerDebounceRef.current !== null) {
      window.clearTimeout(bannerDebounceRef.current);
      bannerDebounceRef.current = null;
    }
    if (immediate) {
      void applyPlacementRender(next);
    } else {
      bannerDebounceRef.current = window.setTimeout(() => {
        bannerDebounceRef.current = null;
        void applyPlacementRender(next);
      }, 55);
    }
  };

  const handleApplyGeneratedTextBanner = (
    overrideBannerTheme?: ShopBillboardBannerTheme,
  ) => {
    if (!canAccessManage) return;
    const bannerTheme = overrideBannerTheme ?? config.bannerTheme ?? (buildingFormId === 'glass_corner_3story' ? 'dark' : 'cream');
    const dataUrl = createShopBillboardBannerDataUrl({
      brandName: displayBrandName,
      brandCategory: displayBrandCategory,
      footerTagline: displayFooterTagline,
      accentHex: theme.accentHex,
      bannerTheme,
      formId: buildingFormId,
    });
    if (overrideBannerTheme) {
      handleOwnerUpdateConfig({ bannerTheme: overrideBannerTheme });
    }
    if (dataUrl) {
      delete bannerRawSourceByLotRef.current[lotId];
      onUpdateBillboardLogo(dataUrl);
      setLogoInputUrl(dataUrl);
      setHasEditableImageSource(true);
      showToast('3D text banner applied to your building!');
    }
  };

  const handleUploadBannerImageFile = async (file: File | null | undefined) => {
    if (!canAccessManage || !file) return;
    setIsUploadingBannerImage(true);
    try {
      const sourceDataUrl = await readBillboardSourceImageDataUrl(file);
      bannerRawSourceByLotRef.current[lotId] = sourceDataUrl;
      const freshPlacement = { ...DEFAULT_BILLBOARD_IMAGE_PLACEMENT };
      setBannerFitMode(freshPlacement.fitMode);
      setBannerZoom(freshPlacement.zoom);
      setBannerOffsetX(freshPlacement.offsetX);
      setBannerOffsetY(freshPlacement.offsetY);
      setBannerBrightness(freshPlacement.brightness);

      const dataUrl = await renderBillboardImageFromSource(sourceDataUrl, {
        ...freshPlacement,
        formId: buildingFormId,
      });
      onUpdateBillboardLogo(dataUrl);
      setLogoInputUrl(dataUrl);
      setHasEditableImageSource(true);
      handleOwnerUpdateConfig({ userCustomized: true });
      showToast('3D image banner successfully applied! Use the controls below to adjust framing & brightness.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to read banner image file.');
    } finally {
      setIsUploadingBannerImage(false);
    }
  };

  const activeItem = useMemo(
    () =>
      displayItems.find((it) => it.id === selectedItemId) ??
      displayItems[0],
    [displayItems, selectedItemId],
  );

  const wearableAvatarSlots = useMemo(
    () =>
      new Set([
        'top',
        'bottoms',
        'shoes',
        'hair',
        'set',
        'underwear',
        'face_eyes',
        'face_brows',
        'face_lips',
        'face_eyeshadow',
        'face_blush',
        'face_facepaint',
        'face_beard',
      ]),
    [],
  );

  const activeWardrobeItem: WardrobeCatalogItem | null = useMemo(() => {
    void wardrobeCatalogRevision;
    if (!activeItem?.linkedInventoryItemId) return null;
    const w = getWardrobeCatalogItemById(activeItem.linkedInventoryItemId);
    if (!w || !wearableAvatarSlots.has(w.slot)) return null;
    return w;
  }, [activeItem, wardrobeCatalogRevision, wearableAvatarSlots]);

  const isFaceWardrobeSlot = useCallback((slot?: string | null): boolean => {
    return (
      slot === 'face_eyes' ||
      slot === 'face_brows' ||
      slot === 'face_lips' ||
      slot === 'face_eyeshadow' ||
      slot === 'face_blush' ||
      slot === 'face_facepaint' ||
      slot === 'face_beard' ||
      slot === 'face_nose'
    );
  }, []);

  const isFaceTryOnFocus =
    (isCentralPlazaHub && activeCentralPlazaDept === 'glow') ||
    Boolean(activeWardrobeItem && isFaceWardrobeSlot(activeWardrobeItem.slot));

  const activeBeautyWardrobeItem: WardrobeCatalogItem | null =
    activeWardrobeItem && isFaceWardrobeSlot(activeWardrobeItem.slot) ? activeWardrobeItem : null;

  const isWardrobeItemEquippedInDraft = useCallback(
    (draft: WardrobeOutfitDraft, item: WardrobeCatalogItem): boolean => {
      const id = item.id;
      switch (item.slot) {
        case 'set':
          return draft.setId === id;
        case 'top':
          return draft.topId === id;
        case 'bottoms':
          return draft.bottomsId === id;
        case 'shoes':
          return draft.shoesId === id;
        case 'hair':
          return draft.hairId === id;
        case 'hat':
          return draft.hatId === id;
        case 'underwear':
          return draft.underwearId === id || draft.corewearId === id;
        case 'face_eyes':
          return draft.eyeStyleId === id;
        case 'face_brows':
          return draft.browStyleId === id;
        case 'face_lips':
          return draft.lipStyleId === id;
        case 'face_eyeshadow':
          return draft.eyeshadowId === id;
        case 'face_blush':
          return draft.blushId === id;
        case 'face_facepaint':
          return draft.facepaintId === id;
        case 'face_beard':
          return draft.beardId === id;
        default:
          return false;
      }
    },
    [],
  );

  const resolveTargetTryOnGenderForItem = useCallback(
    (item: StoreCatalogItem, wItem: WardrobeCatalogItem): 'male' | 'female' => {
      if (wItem.gender === 'male' || wItem.gender === 'female') return wItem.gender;
      const resolved = resolveItemGender(item);
      if (resolved === 'male' || resolved === 'female') return resolved;
      if (genderFilter === 'male' || genderFilter === 'female') return genderFilter;
      return activeTryOnGender;
    },
    [resolveItemGender, genderFilter, activeTryOnGender],
  );

  const switchTryOnGenderWithUnisexCarryover = useCallback(
    (nextGender: 'male' | 'female') => {
      if (nextGender === activeTryOnGender) return;
      soundEngine.playUiClick();
      setTryOnDraftByGender((prev) => {
        const src = prev[activeTryOnGender];
        const dst = { ...prev[nextGender] };
        const unisexKeys: Array<keyof WardrobeOutfitDraft> = [
          'eyeStyleId',
          'browStyleId',
          'lipStyleId',
          'eyeshadowId',
          'blushId',
          'facepaintId',
        ];
        for (const key of unisexKeys) {
          const id = src[key];
          if (typeof id === 'string' && id) {
            const w = getWardrobeCatalogItemById(id);
            if (!w || w.gender === 'unisex' || w.gender === nextGender) {
              (dst as Record<string, unknown>)[key] = id;
            }
          }
        }
        if (nextGender === 'female') {
          dst.beardId = null;
        }
        return {
          ...prev,
          [nextGender]: dst,
        };
      });
      setActiveTryOnGender(nextGender);
    },
    [activeTryOnGender],
  );

  // Sync try-on preview face/avatar gender whenever the player selects Men or Women in the Filter popover
  useEffect(() => {
    if (genderFilter === 'male' || genderFilter === 'female') {
      if (activeTryOnGender !== genderFilter) {
        switchTryOnGenderWithUnisexCarryover(genderFilter);
      }
    }
  }, [genderFilter, activeTryOnGender, switchTryOnGenderWithUnisexCarryover]);

  const canToggleTryOnGender = useMemo(() => {
    if (!showAvatarTryOnStage) return false;
    if (activeWardrobeItem) {
      if (activeWardrobeItem.gender === 'unisex') return true;
      if (activeWardrobeItem.slot === 'face_beard') return false;
    }
    return isFaceTryOnFocus;
  }, [showAvatarTryOnStage, activeWardrobeItem, isFaceTryOnFocus]);

  const effectivePreviewImageUrl = useMemo(() => {
    if (!activeItem) return undefined;
    if (activeBeautyWardrobeItem?.beautyOverlay) {
      const preferMale =
        activeBeautyWardrobeItem.gender === 'male' ||
        (activeBeautyWardrobeItem.gender === 'unisex' &&
          (genderFilter === 'male' || (genderFilter === 'all' && activeTryOnGender === 'male')));
      const genderUrl = preferMale
        ? (activeBeautyWardrobeItem.beautyOverlay.m?.url ?? activeBeautyWardrobeItem.beautyOverlay.f?.url)
        : (activeBeautyWardrobeItem.beautyOverlay.f?.url ?? activeBeautyWardrobeItem.beautyOverlay.m?.url);
      if (genderUrl) return genderUrl;
    }
    return activeItem.previewImageUrl;
  }, [activeItem, activeBeautyWardrobeItem, genderFilter, activeTryOnGender]);

  const isActiveItemTryingOn = useMemo(() => {
    if (!showAvatarTryOnStage || !activeItem || !activeWardrobeItem) return false;
    const targetGender = resolveTargetTryOnGenderForItem(activeItem, activeWardrobeItem);
    return (
      activeTryOnGender === targetGender &&
      isWardrobeItemEquippedInDraft(tryOnDraftByGender[targetGender], activeWardrobeItem)
    );
  }, [
    showAvatarTryOnStage,
    activeItem,
    activeWardrobeItem,
    activeTryOnGender,
    tryOnDraftByGender,
    resolveTargetTryOnGenderForItem,
    isWardrobeItemEquippedInDraft,
  ]);

  const hasAnyItemInDraft = useCallback((d: WardrobeOutfitDraft): boolean => {
    return Boolean(
      d.setId ||
        d.topId ||
        d.bottomsId ||
        d.shoesId ||
        d.hairId ||
        d.hatId ||
        d.underwearId ||
        d.corewearId ||
        d.eyeStyleId ||
        d.browStyleId ||
        d.lipStyleId ||
        d.eyeshadowId ||
        d.blushId ||
        d.facepaintId ||
        d.beardId,
    );
  }, []);

  const handleToggleTryOnActiveItem = useCallback(() => {
    if (!activeItem || !activeWardrobeItem) return;
    soundEngine.playUiClick();
    const targetGender = resolveTargetTryOnGenderForItem(activeItem, activeWardrobeItem);
    const currentDraft = tryOnDraftByGender[targetGender];
    const alreadyEquippedAndVisible =
      showAvatarTryOnStage &&
      activeTryOnGender === targetGender &&
      isWardrobeItemEquippedInDraft(currentDraft, activeWardrobeItem);

    const nextDraft = alreadyEquippedAndVisible
      ? applyItemSelectionToDraft(currentDraft, activeWardrobeItem)
      : isWardrobeItemEquippedInDraft(currentDraft, activeWardrobeItem)
        ? currentDraft
        : applyItemSelectionToDraft(currentDraft, activeWardrobeItem);

    const slotLabel =
      activeItem.subGroupLabel ||
      (activeWardrobeItem.slot === 'set'
        ? 'Set'
        : activeWardrobeItem.slot === 'top'
          ? 'Top'
          : activeWardrobeItem.slot === 'bottoms'
            ? 'Bottoms'
            : activeWardrobeItem.slot === 'shoes'
              ? 'Shoes'
              : activeWardrobeItem.slot === 'hair'
                ? 'Hair'
                : activeWardrobeItem.slot === 'hat'
                  ? 'Hat'
                  : 'Item');

    setTryOnStoreItemByWardrobeId((prev) => ({
      ...prev,
      [activeWardrobeItem.id]: {
        storeItemId: activeItem.id,
        title: activeItem.title,
        slotLabel,
      },
    }));

    setTryOnDraftByGender((prev) => ({
      ...prev,
      [targetGender]: nextDraft,
    }));
    setActiveTryOnGender(targetGender);
    setIsAvatarTryOnOpen(hasAnyItemInDraft(nextDraft));
  }, [
    activeItem,
    activeWardrobeItem,
    resolveTargetTryOnGenderForItem,
    tryOnDraftByGender,
    showAvatarTryOnStage,
    activeTryOnGender,
    isWardrobeItemEquippedInDraft,
    hasAnyItemInDraft,
  ]);

  const handleRemoveTriedOnPiece = useCallback(
    (wardrobeItemId: string) => {
      soundEngine.playUiClick();
      const w = getWardrobeCatalogItemById(wardrobeItemId);
      if (!w) return;
      const currentDraft = tryOnDraftByGender[activeTryOnGender];
      if (!isWardrobeItemEquippedInDraft(currentDraft, w)) return;
      const nextDraft = applyItemSelectionToDraft(currentDraft, w);
      setTryOnDraftByGender((prev) => ({
        ...prev,
        [activeTryOnGender]: nextDraft,
      }));
      if (!hasAnyItemInDraft(nextDraft)) {
        setIsAvatarTryOnOpen(false);
      }
    },
    [tryOnDraftByGender, activeTryOnGender, isWardrobeItemEquippedInDraft, hasAnyItemInDraft],
  );

  const handleReturnToBuildingDiorama = useCallback(() => {
    soundEngine.playUiClick();
    setIsAvatarTryOnOpen(false);
    setTryOnDraftByGender({
      male: { ...EMPTY_WARDROBE_DRAFT },
      female: { ...EMPTY_WARDROBE_DRAFT },
    });
  }, []);

  const activeTriedOnPieces: StorefrontTriedOnPieceSummary[] = useMemo(() => {
    const draft = tryOnDraftByGender[activeTryOnGender];
    const slotOrder: Array<{ id: string | null | undefined; fallbackLabel: string }> = [
      { id: draft.setId, fallbackLabel: 'Set' },
      { id: draft.topId, fallbackLabel: 'Top' },
      { id: draft.bottomsId, fallbackLabel: 'Bottoms' },
      { id: draft.shoesId, fallbackLabel: 'Shoes' },
      { id: draft.hairId, fallbackLabel: 'Hair' },
      { id: draft.hatId, fallbackLabel: 'Hat' },
      { id: draft.underwearId, fallbackLabel: 'Underwear' },
      { id: draft.corewearId, fallbackLabel: 'Corewear' },
      { id: draft.eyeStyleId, fallbackLabel: 'Eyes' },
      { id: draft.lipStyleId, fallbackLabel: 'Lips' },
      { id: draft.browStyleId, fallbackLabel: 'Brows' },
      { id: draft.eyeshadowId, fallbackLabel: 'Eyeshadow' },
      { id: draft.blushId, fallbackLabel: 'Blush' },
      { id: draft.facepaintId, fallbackLabel: 'Face Art' },
      { id: draft.beardId, fallbackLabel: 'Beard' },
    ];
    const out: StorefrontTriedOnPieceSummary[] = [];
    for (const entry of slotOrder) {
      if (!entry.id) continue;
      const meta = tryOnStoreItemByWardrobeId[entry.id];
      const w = getWardrobeCatalogItemById(entry.id);
      out.push({
        storeItemId: meta?.storeItemId ?? `wp_outfit_${entry.id}`,
        wardrobeItemId: entry.id,
        title: meta?.title ?? w?.name ?? entry.id,
        slotLabel: meta?.slotLabel ?? entry.fallbackLabel,
      });
    }
    return out;
  }, [tryOnDraftByGender, activeTryOnGender, tryOnStoreItemByWardrobeId]);

  const activeColor = useMemo(() => {
    if (!activeItem) return null;
    const savedId = selectedColorByItemId[activeItem.id];
    return (
      activeItem.colorVariants.find((c) => c.id === savedId) ??
      activeItem.colorVariants[0] ??
      null
    );
  }, [activeItem, selectedColorByItemId]);

  const activeTier = useMemo(() => {
    if (!activeItem) return null;
    const savedId = selectedTierByItemId[activeItem.id];
    return (
      activeItem.optionTiers.find((t) => t.id === savedId) ??
      activeItem.optionTiers[1] ??
      activeItem.optionTiers[0] ??
      null
    );
  }, [activeItem, selectedTierByItemId]);

  const activeItemBagKey = useMemo(() => {
    if (!activeItem) return '';
    return `${activeItem.id}:${activeColor?.id ?? 'default'}:${activeTier?.id ?? 'default'}`;
  }, [activeItem, activeColor, activeTier]);

  const isActiveItemInBag = useMemo(
    () => Boolean(activeItemBagKey && bagItems.some((line) => line.key === activeItemBagKey)),
    [activeItemBagKey, bagItems],
  );

  const unitPriceRespite = useMemo(() => {
    if (!activeItem) return 0;
    return Math.max(0, activeItem.basePriceRespite + (activeTier?.priceDeltaRespite ?? 0));
  }, [activeItem, activeTier]);

  const totalLinePriceRespite = unitPriceRespite * quantity;

  const activeItemCurrency: StoreItemCurrency = activeItem
    ? storeItemCurrency(activeItem)
    : 'RESPITE';

  const unitPriceCercoin = useMemo(() => {
    if (!activeItem) return 0;
    return activeItemCurrency === 'CERCOIN' ? Math.max(0, activeItem.basePriceCercoin ?? 0) : 0;
  }, [activeItem, activeItemCurrency]);

  const totalLinePriceCercoin = unitPriceCercoin * quantity;

  /** Unit / line price of the active item in its own settlement currency. */
  const activeUnitPrice = activeItemCurrency === 'CERCOIN' ? unitPriceCercoin : unitPriceRespite;
  const activeTotalLinePrice =
    activeItemCurrency === 'CERCOIN' ? totalLinePriceCercoin : totalLinePriceRespite;

  const totalBagCount = useMemo(
    () => bagItems.reduce((acc, line) => acc + line.quantity, 0),
    [bagItems],
  );

  const detailedBagLines = useMemo(() => {
    return bagItems
      .map((line) => {
        const item = allCatalogItemsForBag.find((i) => i.id === line.itemId);
        if (!item) return null;
        const color =
          item.colorVariants.find((c) => c.id === line.colorId) ?? item.colorVariants[0];
        const tier =
          item.optionTiers.find((t) => t.id === line.tierId) ?? item.optionTiers[0];
        const currency = storeItemCurrency(item);
        const unitPrice = storeItemUnitPrice(item, tier);
        return {
          ...line,
          item,
          colorLabel: color?.label ?? 'Standard',
          tierLabel: tier?.label ?? 'Standard',
          currency,
          unitPriceRespite: currency === 'RESPITE' ? unitPrice : 0,
          unitPriceCercoin: currency === 'CERCOIN' ? unitPrice : 0,
          lineTotalRespite: currency === 'RESPITE' ? unitPrice * line.quantity : 0,
          lineTotalCercoin: currency === 'CERCOIN' ? unitPrice * line.quantity : 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [bagItems, allCatalogItemsForBag]);

  const bagSubtotalRespite = useMemo(
    () => detailedBagLines.reduce((acc, l) => acc + l.lineTotalRespite, 0),
    [detailedBagLines],
  );

  const bagSubtotalCercoin = useMemo(
    () => detailedBagLines.reduce((acc, l) => acc + l.lineTotalCercoin, 0),
    [detailedBagLines],
  );

  const handleOpenProductInShop = (itemId: string) => {
    soundEngine.playUiClick();
    if (isWestPlazaHub) {
      const targetDept = westPlazaDeptByItemId[itemId];
      if (targetDept) {
        setActiveWestPlazaDept(targetDept);
      }
    } else if (isCentralPlazaHub) {
      const targetDept = centralPlazaDeptByItemId[itemId];
      if (targetDept) {
        setActiveCentralPlazaDept(targetDept);
      }
    } else if (isBeachfrontHarborHub) {
      const targetDept = harborDeptByItemId[itemId];
      if (targetDept) {
        setActiveHarborDept(targetDept);
      }
    }
    setActiveSubGroupFilter('All');
    setSelectedItemId(itemId);
    setQuantity(1);
    setShopBrowseView('detail');
    setActiveTab('shop');
  };

  const handleAddToBag = () => {
    if (!activeItem) return;
    if (activeItem.escrowStockCount <= 0) {
      showToast(`${activeItem.title} is currently out of stock in the Store Vault.`);
      return;
    }
    soundEngine.playUiClick();
    const colorId = activeColor?.id ?? 'default';
    const tierId = activeTier?.id ?? 'default';
    const key = `${activeItem.id}:${colorId}:${tierId}`;
    setBagItems((prev) => {
      const idx = prev.findIndex((p) => p.key === key);
      if (idx >= 0) {
        const next = [...prev];
        const cappedQty = Math.min(
          activeItem.escrowStockCount,
          next[idx].quantity + quantity,
        );
        next[idx] = { ...next[idx], quantity: cappedQty };
        return next;
      }
      return [
        ...prev,
        {
          key,
          itemId: activeItem.id,
          colorId,
          tierId,
          quantity: Math.min(activeItem.escrowStockCount, quantity),
        },
      ];
    });
    showToast(`Added ${quantity}× ${activeItem.title} (${activeColor?.label ?? ''}) to My Bag.`);
  };

  const normalizeAtomicPurchaseResult = (
    raw: boolean | { ok: boolean; txHash?: string; explorerUrl?: string; error?: string } | void,
  ): { ok: boolean; txHash?: string; explorerUrl?: string; error?: string } => {
    if (raw === false) {
      return {
        ok: false,
        error: 'Something went wrong while confirming your order. Your RESPITE was not charged.',
      };
    }
    if (raw && typeof raw === 'object') {
      return {
        ok: Boolean(raw.ok),
        txHash: raw.txHash,
        explorerUrl: raw.explorerUrl,
        error: raw.error,
      };
    }
    return { ok: true };
  };

  const handleInstantBuyDropItem = async (
    item: StoreCatalogItem,
    paymentOptions?: {
      currency?: CheckoutCurrency;
      qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string; reference?: string };
    },
  ): Promise<{ ok: boolean; message?: string; txHash?: string; explorerUrl?: string }> => {
    if (atelierDropCountdown.status === 'ended') {
      return { ok: false, message: 'This limited drop window has ended.' };
    }
    const color = item.colorVariants[0];
    const tier = item.optionTiers[0];
    const currency = storeItemCurrency(item);
    const unitPrice = storeItemUnitPrice(item, tier);
    if (isStoreItemOwned(item) && unitPrice === 0) {
      soundEngine.playUiClick();
      return { ok: true, message: `${item.title} is already in your Wardrobe & Backpack.` };
    }
    if (currency === 'CERCOIN') {
      if (!onCercoinPurchase) {
        return { ok: false, message: 'CerCoins checkout is unavailable at this store.' };
      }
      if (cercoinBalance < unitPrice) {
        return {
          ok: false,
          message: `Not enough CerCoins (${cercoinBalance.toLocaleString()} available, ${unitPrice.toLocaleString()} required).`,
        };
      }
      soundEngine.playUiSuccess();
      onCercoinPurchase({
        items: [
          {
            item,
            colorLabel: color?.label ?? 'Standard',
            tierLabel: tier?.label ?? 'Standard',
            unitPriceCercoin: unitPrice,
            quantity: 1,
          },
        ],
        grossCercoin: unitPrice,
      });
      return {
        ok: true,
        message: `${item.title} is now in your Wardrobe & Backpack.`,
      };
    }
    const settlement = computeAtomicSaleSettlement(unitPrice);
    const payCurrency = paymentOptions?.currency ?? 'RESPITE';
    const isExternalSolanaPay = Boolean(paymentOptions?.qrReceipt) || payCurrency !== 'RESPITE';
    if (!isExternalSolanaPay && respiteBalance < settlement.grossRespite) {
      return {
        ok: false,
        message: `Not enough RESPITE (${respiteBalance.toLocaleString()} available, ${settlement.grossRespite.toLocaleString()} required).`,
      };
    }
    setIsPurchasing(true);
    try {
      const raw = await onAtomicPurchase({
        items: [
          {
            item,
            colorLabel: color?.label ?? 'Standard',
            tierLabel: tier?.label ?? 'Standard',
            unitPriceRespite: unitPrice,
            quantity: 1,
          },
        ],
        ...settlement,
        paymentCurrency: payCurrency,
        qrReceipt: paymentOptions?.qrReceipt,
      });
      const parsed = normalizeAtomicPurchaseResult(raw);
      if (!parsed.ok) {
        return {
          ok: false,
          message:
            parsed.error ||
            'Something went wrong while confirming your order. Your RESPITE was not charged.',
        };
      }
      soundEngine.playUiSuccess();
      recordAtelierDropMint(item.id);
      return {
        ok: true,
        message: `${item.title} is now in your Wardrobe & Backpack.`,
        txHash: parsed.txHash,
        explorerUrl: parsed.explorerUrl,
      };
    } catch {
      return {
        ok: false,
        message: 'Something went wrong while confirming your order. Your RESPITE was not charged.',
      };
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleInstantAtomicBuySingle = async (paymentOptions?: {
    currency?: CheckoutCurrency;
    qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string; reference?: string };
  }): Promise<{
    ok: boolean;
    message?: string;
    txHash?: string;
    explorerUrl?: string;
  }> => {
    if (!activeItem) return { ok: false, message: 'No item selected.' };
    if (isStoreItemOwned(activeItem) && unitPriceRespite === 0) {
      soundEngine.playUiClick();
      return { ok: true, message: `${activeItem.title} is already in your Wardrobe & Backpack.` };
    }
    if (activeItem.escrowStockCount < quantity) {
      return {
        ok: false,
        message: `Only ${activeItem.escrowStockCount} left in stock.`,
      };
    }
    if (activeItemCurrency === 'CERCOIN') {
      if (!onCercoinPurchase) {
        return { ok: false, message: 'CerCoins checkout is unavailable at this store.' };
      }
      if (cercoinBalance < totalLinePriceCercoin) {
        return {
          ok: false,
          message: `Not enough CerCoins (${cercoinBalance.toLocaleString()} available, ${totalLinePriceCercoin.toLocaleString()} required).`,
        };
      }
      soundEngine.playUiSuccess();
      onCercoinPurchase({
        items: [
          {
            item: activeItem,
            colorLabel: activeColor?.label ?? 'Standard',
            tierLabel: activeTier?.label ?? 'Standard',
            unitPriceCercoin,
            quantity,
          },
        ],
        grossCercoin: totalLinePriceCercoin,
      });
      setStoreSalesCounts((prev) =>
        recordStoreItemSales([{ itemId: activeItem.id, quantity }], prev),
      );
      return {
        ok: true,
        message: `${activeItem.title} is now in your Wardrobe & Backpack.`,
      };
    }
    const settlement = computeAtomicSaleSettlement(totalLinePriceRespite);
    const payCurrency = paymentOptions?.currency ?? 'RESPITE';
    const isExternalSolanaPay = Boolean(paymentOptions?.qrReceipt) || payCurrency !== 'RESPITE';
    if (!isExternalSolanaPay && respiteBalance < settlement.grossRespite) {
      return {
        ok: false,
        message: `Not enough RESPITE (${respiteBalance.toLocaleString()} available, ${settlement.grossRespite.toLocaleString()} required).`,
      };
    }
    setIsPurchasing(true);
    try {
      const raw = await onAtomicPurchase({
        items: [
          {
            item: activeItem,
            colorLabel: activeColor?.label ?? 'Standard',
            tierLabel: activeTier?.label ?? 'Standard',
            unitPriceRespite,
            quantity,
          },
        ],
        ...settlement,
        paymentCurrency: payCurrency,
        qrReceipt: paymentOptions?.qrReceipt,
      });
      const parsed = normalizeAtomicPurchaseResult(raw);
      if (!parsed.ok) {
        return {
          ok: false,
          message:
            parsed.error ||
            'Something went wrong while confirming your order. Your RESPITE was not charged.',
        };
      }
      soundEngine.playUiSuccess();
      setStoreSalesCounts((prev) =>
        recordStoreItemSales([{ itemId: activeItem.id, quantity }], prev),
      );
      return {
        ok: true,
        message: `${activeItem.title} is now in your Wardrobe & Backpack.`,
        txHash: parsed.txHash,
        explorerUrl: parsed.explorerUrl,
      };
    } catch {
      return {
        ok: false,
        message: 'Something went wrong while confirming your order. Your RESPITE was not charged.',
      };
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleCheckoutBagAtomic = async (paymentOptions?: {
    currency?: CheckoutCurrency;
    qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string; reference?: string };
  }): Promise<{
    ok: boolean;
    message?: string;
    txHash?: string;
    explorerUrl?: string;
  }> => {
    if (detailedBagLines.length === 0) return { ok: false, message: 'Your bag is empty.' };
    const respiteLines = detailedBagLines.filter((l) => l.currency === 'RESPITE');
    const cercoinLines = detailedBagLines.filter((l) => l.currency === 'CERCOIN');
    if (cercoinLines.length > 0 && !onCercoinPurchase) {
      return { ok: false, message: 'CerCoins checkout is unavailable at this store.' };
    }
    if (bagSubtotalCercoin > 0 && cercoinBalance < bagSubtotalCercoin) {
      return {
        ok: false,
        message: `Not enough CerCoins (${cercoinBalance.toLocaleString()} available, ${bagSubtotalCercoin.toLocaleString()} required).`,
      };
    }
    const settlement =
      respiteLines.length > 0 ? computeAtomicSaleSettlement(bagSubtotalRespite) : null;
    const payCurrency = paymentOptions?.currency ?? 'RESPITE';
    const isExternalSolanaPay = Boolean(paymentOptions?.qrReceipt) || payCurrency !== 'RESPITE';
    if (settlement && !isExternalSolanaPay && respiteBalance < settlement.grossRespite) {
      return {
        ok: false,
        message: `Not enough RESPITE (${respiteBalance.toLocaleString()} available, ${settlement.grossRespite.toLocaleString()} required).`,
      };
    }
    let txHash: string | undefined;
    let explorerUrl: string | undefined;
    if (settlement) {
      setIsPurchasing(true);
      try {
        const raw = await onAtomicPurchase({
          items: respiteLines.map((l) => ({
            item: l.item,
            colorLabel: l.colorLabel,
            tierLabel: l.tierLabel,
            unitPriceRespite: l.unitPriceRespite,
            quantity: l.quantity,
          })),
          ...settlement,
          paymentCurrency: payCurrency,
          qrReceipt: paymentOptions?.qrReceipt,
        });
        const parsed = normalizeAtomicPurchaseResult(raw);
        if (!parsed.ok) {
          return {
            ok: false,
            message:
              parsed.error ||
              'Something went wrong while confirming your order. Your RESPITE was not charged.',
          };
        }
        txHash = parsed.txHash;
        explorerUrl = parsed.explorerUrl;
      } catch {
        return {
          ok: false,
          message: 'Something went wrong while confirming your order. Your RESPITE was not charged.',
        };
      } finally {
        setIsPurchasing(false);
      }
    }
    soundEngine.playUiSuccess();
    if (cercoinLines.length > 0 && onCercoinPurchase) {
      onCercoinPurchase({
        items: cercoinLines.map((l) => ({
          item: l.item,
          colorLabel: l.colorLabel,
          tierLabel: l.tierLabel,
          unitPriceCercoin: l.unitPriceCercoin,
          quantity: l.quantity,
        })),
        grossCercoin: bagSubtotalCercoin,
      });
    }
    const purchasedQty = totalBagCount;
    const purchasedEntries = detailedBagLines.map((l) => ({
      itemId: l.item.id,
      quantity: l.quantity,
    }));
    setStoreSalesCounts((prev) => recordStoreItemSales(purchasedEntries, prev));
    setBagItems([]);
    return {
      ok: true,
      message: `${purchasedQty} item${purchasedQty > 1 ? 's' : ''} added to your Wardrobe & Backpack.`,
      txHash,
      explorerUrl,
    };
  };

  const dynamicHomeShowcase = useMemo(() => {
    const departmentBuckets: StoreCatalogItem[][] = isWestPlazaHub
      ? [
          westPlazaDepts.outfits.items,
          westPlazaDepts.vehicles.items,
          westPlazaDepts.apartments.items,
          westPlazaDepts.furniture.items,
          westPlazaDepts.shop_buildings.items,
        ]
      : isCentralPlazaHub
        ? [
            centralPlazaDepts.glow.items,
            centralPlazaDepts.bites_sips.items,
            centralPlazaDepts.red_studio.items,
          ]
        : isBeachfrontHarborHub
          ? [
              beachfrontHarborDepts.fishing_gear.items,
              beachfrontHarborDepts.beachwear.items,
              beachfrontHarborDepts.beach_bar.items,
            ]
          : [displayItems];

    return selectDynamicHomeShowcase({
      departmentBuckets,
      getUnitPrice: storeItemUnitPrice,
      isOwned: isStoreItemOwned,
      salesCounts: storeSalesCounts,
      rotationSeed: homeRotationSeed,
      bestsellerCount: 4,
      featuredCount: 4,
    });
  }, [
    isWestPlazaHub,
    isCentralPlazaHub,
    isBeachfrontHarborHub,
    westPlazaDepts,
    centralPlazaDepts,
    beachfrontHarborDepts,
    displayItems,
    isStoreItemOwned,
    storeSalesCounts,
    homeRotationSeed,
  ]);

  const homeHeroItem = dynamicHomeShowcase.heroItem;
  const bestsellerItems = dynamicHomeShowcase.bestsellers;
  const featuredItems = dynamicHomeShowcase.featured;

  const activeShopBuildingFormSpec = formSpec;

  const activeDioramaMode:
    | 'lot_glb'
    | 'west_plaza_arcade'
    | 'central_plaza_trio'
    | 'beachfront_harbor_bar' = isWestPlazaHub
    ? 'west_plaza_arcade'
    : isCentralPlazaHub
      ? 'central_plaza_trio'
      : isBeachfrontHarborHub
        ? 'beachfront_harbor_bar'
        : 'lot_glb';
  const activeDioramaGlbPath = config.customDioramaGlbPath;

  const activeExternalUrl =
    (activeItem?.externalUrl || config.defaultExternalUrl || '').trim();
  const activeExternalLabel =
    (activeItem?.externalCtaLabel || config.defaultExternalLabel || 'Visit Official Store').trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayBrandName} storefront tablet`}
      data-lot-rental-modal="true"
      data-shop-storefront-tablet="true"
      onClick={() => {
        soundEngine.playUiCancel();
        onClose();
      }}
      className="fixed inset-0 z-[215] flex items-center justify-center p-2.5 sm:p-5 bg-black/45 pointer-events-auto select-none"
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Large Landscape Editorial Tablet Frame (matches Teleport Kiosk scale) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[1340px] h-[min(860px,92vh)] rounded-[32px] border-[3px] shadow-[0_32px_90px_rgba(18,12,8,0.52)] flex flex-col justify-between overflow-hidden transition-colors duration-300 ${
          isBeachfrontHarborHub ? 'border-[#0E7483]/30' : 'border-[#2B1D16]/20'
        }`}
        style={{
          backgroundColor: theme.canvasBgHex,
          backgroundImage: isBeachfrontHarborHub
            ? 'linear-gradient(155deg, #E6F6F8 0%, #F3FBFB 45%, #FBF3E4 100%)'
            : undefined,
          color: theme.primaryTextHex,
        }}
      >
        {/* Persistent full-bleed 3D Diorama Stage — smoothly glides between Home Center and Bottom-Left "you are here" */}
        <div
          className={`absolute inset-0 z-0 transition-opacity duration-300 ${
            dioramaViewPreset === 'hidden'
              ? 'opacity-0 pointer-events-none'
              : 'opacity-100 pointer-events-auto'
          }`}
        >
          {isDioramaReady && (
            <ArchitecturalBuildingDiorama
              formSpec={activeShopBuildingFormSpec}
              customGlbPath={activeDioramaGlbPath}
              customDioramaMode={activeDioramaMode}
              brandName={
                isWestPlazaHub
                  ? 'West Plaza Commercial Hub'
                  : isCentralPlazaHub
                    ? 'Central Plaza Lifestyle Hub'
                    : isBeachfrontHarborHub
                      ? 'Beachfront Harbor Hub'
                      : displayBrandName
              }
              brandCategory={
                isWestPlazaHub
                  ? 'OUTFITS · VEHICLES · APARTMENTS · FURNITURE'
                  : isCentralPlazaHub
                    ? 'GLOW · CERRIA BITES & SIPS · RED STUDIO'
                    : isBeachfrontHarborHub
                      ? 'FISH MARKET · FISHING GEAR · BEACHWEAR · BEACH BAR'
                      : displayBrandCategory
              }
              footerTagline={isDistrictHub ? undefined : displayFooterTagline}
              bannerTheme={isDistrictHub ? undefined : config.bannerTheme}
              accentHex={theme.accentHex}
              billboardLogoUrl={billboardLogoUrl}
              fullBleed
              viewPreset={dioramaViewPreset}
              cornerAnchorRef={shopDioramaAnchorRef}
            />
          )}
        </div>

        {/* ================================================================= */}
        {/* TOP EDITORIAL FLOATING BAR                                        */}
        {/* ================================================================= */}
        <header
          className={`relative z-20 flex items-center justify-between gap-4 px-6 sm:px-8 pt-5 pb-3 shrink-0 ${
            isDioramaInteractiveTab ? 'pointer-events-none' : ''
          }`}
        >
          {/* Left: Back Button */}
          <div className="flex items-center gap-2.5 shrink-0 pointer-events-auto">
            <button
              type="button"
              data-lot-rental-close="true"
              onClick={() => {
                soundEngine.playUiClick();
                if (
                  activeTab === 'shop' &&
                  isDistrictHub &&
                  !isHarborFishMarketView &&
                  shopBrowseView === 'detail'
                ) {
                  setShopBrowseView('grid');
                } else if (
                  activeTab === 'shop' ||
                  (isDistrictHub && (activeTab === 'bag' || activeTab === 'atelier_drop'))
                ) {
                  setActiveTab('home');
                } else {
                  onClose();
                }
              }}
              className="px-4 py-2.5 rounded-full text-xs font-bold tracking-tight text-[#FAF6F0] flex items-center gap-2 shadow-sm hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: theme.darkButtonHex }}
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {activeTab === 'shop' ||
                (isDistrictHub && (activeTab === 'bag' || activeTab === 'atelier_drop'))
                  ? 'Back'
                  : 'Back to City'}
              </span>
            </button>

            {isOwner ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setPreviewAsVisitor((v) => {
                    const next = !v;
                    if (next && activeTab === 'manage') setActiveTab('home');
                    return next;
                  });
                }}
                className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: theme.cardBgHex,
                  borderColor: theme.borderHex,
                  color: theme.mutedTextHex,
                }}
                title="Switch between Owner Studio and Visitor View-Only preview"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{previewAsVisitor ? 'Preview: View Only' : 'Owner Mode'}</span>
              </button>
            ) : (
              !isDistrictHub && (
                <span
                  data-storefront-view-only-badge="true"
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-bold border whitespace-nowrap"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                    color: theme.mutedTextHex,
                  }}
                  title="Only the building owner can customize this storefront and banner"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View Only</span>
                </span>
              )
            )}
          </div>

          {/* Center: Floating Cream Pill Navigation (hidden on dedicated Atelier Drop minting page) */}
          {activeTab !== 'atelier_drop' && (
          <nav
            aria-label="Storefront navigation"
            className="flex items-center gap-1 p-1.5 rounded-full border shadow-[0_6px_20px_rgba(35,24,18,0.06)] overflow-x-auto pointer-events-auto"
            style={{
              backgroundColor: theme.cardBgHex,
              borderColor: theme.borderHex,
            }}
          >
            {isWestPlazaHub
              ? (
                  [
                    { id: 'outfits' as const, label: 'Outfits', icon: Shirt },
                    { id: 'vehicles' as const, label: 'Vehicles', icon: Bike },
                    { id: 'apartments' as const, label: 'Apartments', icon: Building2 },
                    { id: 'furniture' as const, label: 'Furniture', icon: Armchair },
                    { id: 'shop_buildings' as const, label: 'Shop Buildings', icon: Store },
                  ] as const
                ).map((dept) => {
                  const isActive = activeTab === 'shop' && activeWestPlazaDept === dept.id;
                  const Icon = dept.icon;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      data-west-plaza-dept={dept.id}
                      onClick={() => {
                        soundEngine.playUiTabSwitch(1);
                        setActiveWestPlazaDept(dept.id);
                        setActiveSubGroupFilter('All');
                        const firstItem = westPlazaDepts[dept.id].items[0];
                        if (firstItem) setSelectedItemId(firstItem.id);
                        setQuantity(1);
                        setShopBrowseView('grid');
                        setActiveTab('shop');
                      }}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-[transform,opacity,background-color,color] duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive ? 'text-white shadow-sm' : 'hover:opacity-80'
                      }`}
                      style={{
                        backgroundColor: isActive ? theme.activeNavPillHex : 'transparent',
                        color: isActive ? '#FFFFFF' : theme.primaryTextHex,
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{dept.label}</span>
                    </button>
                  );
                })
              : isCentralPlazaHub
                ? (
                    [
                      { id: 'glow' as const, label: 'Glow', icon: Sparkles },
                      { id: 'bites_sips' as const, label: 'Cerria Bites & Sips', icon: Coffee },
                      { id: 'red_studio' as const, label: 'Red Studio', icon: Disc3 },
                    ] as const
                  ).map((dept) => {
                    const isActive = activeTab === 'shop' && activeCentralPlazaDept === dept.id;
                    const Icon = dept.icon;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        data-central-plaza-dept={dept.id}
                        onClick={() => {
                          soundEngine.playUiTabSwitch(1);
                          setActiveCentralPlazaDept(dept.id);
                          setActiveSubGroupFilter('All');
                          const firstItem = centralPlazaDepts[dept.id].items[0];
                          if (firstItem) setSelectedItemId(firstItem.id);
                          setQuantity(1);
                          setShopBrowseView('grid');
                          setActiveTab('shop');
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-[transform,opacity,background-color,color] duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                          isActive ? 'text-white shadow-sm' : 'hover:opacity-80'
                        }`}
                        style={{
                          backgroundColor: isActive ? theme.activeNavPillHex : 'transparent',
                          color: isActive ? '#FFFFFF' : theme.primaryTextHex,
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{dept.label}</span>
                      </button>
                    );
                  })
                : isBeachfrontHarborHub
                  ? (
                      [
                        { id: 'fish_market' as const, label: 'Fish Market', icon: Fish },
                        { id: 'fishing_gear' as const, label: 'Fishing Gear', icon: Anchor },
                        { id: 'beachwear' as const, label: 'Beachwear', icon: Sun },
                        { id: 'beach_bar' as const, label: 'Beach Bar', icon: GlassWater },
                      ] as const
                    ).map((dept) => {
                      const isActive = activeTab === 'shop' && activeHarborDept === dept.id;
                      const Icon = dept.icon;
                      const fishCount = harborFishMarketProps?.caughtFishBucket.length ?? 0;
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          data-harbor-dept={dept.id}
                          onClick={() => {
                            soundEngine.playUiTabSwitch(1);
                            setActiveHarborDept(dept.id);
                            setActiveSubGroupFilter('All');
                            const firstItem = beachfrontHarborDepts[dept.id].items[0];
                            if (firstItem) setSelectedItemId(firstItem.id);
                            setQuantity(1);
                            setShopBrowseView('grid');
                            setActiveTab('shop');
                          }}
                          className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-[transform,opacity,background-color,color] duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                            isActive ? 'text-white shadow-sm' : 'hover:opacity-80'
                          }`}
                          style={{
                            backgroundColor: isActive ? theme.activeNavPillHex : 'transparent',
                            color: isActive ? '#FFFFFF' : theme.primaryTextHex,
                          }}
                        >
                          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{dept.label}</span>
                          {dept.id === 'fish_market' && fishCount > 0 && (
                            <span
                              className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold"
                              style={{
                                backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : '#EA6A47',
                                color: '#FFFFFF',
                              }}
                            >
                              {fishCount}
                            </span>
                          )}
                        </button>
                      );
                    })
                  : (
                    [
                      { id: 'home' as const, label: 'Home', icon: Home },
                      { id: 'catalog' as const, label: 'Catalog', icon: Package },
                      { id: 'shop' as const, label: 'Shop', icon: ShoppingBag },
                      ...(canAccessManage
                        ? [{ id: 'manage' as const, label: 'Edit Store & Banner', icon: Palette }]
                        : []),
                    ] as const
                  ).map((tab) => {
                    const isActive = activeTab === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-storefront-tab={tab.id}
                        onClick={() => {
                          soundEngine.playUiTabSwitch(1);
                          setActiveTab(tab.id);
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-[transform,opacity,background-color,color] duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                          isActive ? 'text-white shadow-sm' : 'hover:opacity-80'
                        }`}
                        style={{
                          backgroundColor: isActive ? theme.activeNavPillHex : 'transparent',
                          color: isActive ? '#FFFFFF' : theme.primaryTextHex,
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
          </nav>
          )}

          {/* Right: Wallet Balance & Search */}
          <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
            <div
              className="px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-2 tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: theme.cardBgHex,
                borderColor: theme.borderHex,
              }}
              title="Connected wallet RESPITE balance"
            >
              <img
                src="/assets/currency/respite_icon_sm.png"
                alt="RESPITE"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span>{respiteBalance.toLocaleString()} RESPITE</span>
            </div>
            <div
              className="px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-2 tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: theme.cardBgHex,
                borderColor: theme.borderHex,
              }}
              title="CerCoins balance"
            >
              <img
                src="/assets/currency/cercoin_icon_sm.png"
                alt="CerCoins"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span>{cercoinBalance.toLocaleString()} CerCoins</span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setAccountReceipts(loadOrderReceiptsForAccount(visitorAccountId));
                setIsOrderHistoryOpen(true);
              }}
              title="Order History & Receipts"
              className="px-3 py-2 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
              style={{
                backgroundColor: theme.cardBgHex,
                borderColor: theme.borderHex,
                color: '#231812',
              }}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Receipts</span>
              {accountReceipts.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-black/10 text-[10px] font-bold tabular-nums">
                  {accountReceipts.length}
                </span>
              )}
            </button>

            {searchOpen || searchQuery ? (
              <div
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition-all"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderColor: theme.activeNavPillHex,
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    if (val.trim().length > 0) {
                      setShopBrowseView('grid');
                      if (activeTab === 'home') {
                        setActiveTab('shop');
                      }
                    }
                  }}
                  placeholder="Search items..."
                  className="w-28 sm:w-40 bg-transparent outline-none text-xs font-medium placeholder:text-[#9A8A7B]"
                  style={{ color: theme.primaryTextHex }}
                />
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  className="p-0.5 rounded-full hover:bg-black/5 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" style={{ color: theme.mutedTextHex }} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSearchOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 20);
                }}
                className="p-2.5 rounded-full border text-xs font-bold flex items-center justify-center cursor-pointer transition-transform active:scale-95 hover:opacity-90"
                style={{
                  backgroundColor: theme.cardBgHex,
                  borderColor: theme.borderHex,
                  color: theme.primaryTextHex,
                }}
                title="Search catalog items"
                aria-label="Search catalog items"
              >
                <Search className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
              </button>
            )}
          </div>
        </header>

        {/* Confirm Purchase Modal (In-Modal Status, Friendly Copy, PIN Shown Only When Locked) */}
        {pendingConfirmPurchase &&
          (() => {
            // Read current PIN configuration and active timed session lease for this wallet
            void pinSessionNonce;
            const cleanVisitorWallet = (visitorAccountId || '').trim();
            const walletForPin =
              cleanVisitorWallet && cleanVisitorWallet !== 'guest' ? cleanVisitorWallet : '';
            const friendlyStoreLabel =
              config.brandName?.trim() ||
              (isWestPlazaHub
                ? 'West Plaza Boutique'
                : isBeachfrontHarborHub
                  ? 'Beachfront Harbor Hub'
                  : 'Cerria Store');
            const walletHasPin = hasWalletPinConfigured(walletForPin);
            const activePinSession = walletHasPin
              ? readActiveWalletPinUnlockSession(walletForPin)
              : null;
            const isPinSessionUnlocked = !walletHasPin || activePinSession !== null;

            const reqRespite = pendingConfirmPurchase.requiredRespite;
            const reqCercoin = pendingConfirmPurchase.requiredCercoin;
            const reqUsd = reqRespite > 0 ? respiteToUsd(reqRespite) : 0;
            const reqSol = reqRespite > 0 ? respiteToSol(reqRespite, liveSolUsd) : 0;
            const hasEnoughRespite = respiteBalance >= reqRespite;
            const hasEnoughUsdc = reqRespite > 0 && usdcBalance >= reqUsd;
            const hasEnoughSol = reqRespite > 0 && solBalance >= reqSol;
            const hasEnoughCercoin = cercoinBalance >= reqCercoin;

            const autoSelectedMethod: 'RESPITE' | 'USDC' | 'SOL' | 'QR' =
              hasEnoughRespite
                ? 'RESPITE'
                : hasEnoughUsdc
                  ? 'USDC'
                  : hasEnoughSol
                    ? 'SOL'
                    : 'QR';
            const activePayMethod =
              reqRespite > 0 ? (selectedPayMethodOverride ?? autoSelectedMethod) : 'RESPITE';
            const allBalancesLowForRespiteOrder =
              reqRespite > 0 && !hasEnoughRespite && !hasEnoughUsdc && !hasEnoughSol;
            const canExecuteActiveMethod =
              hasEnoughCercoin &&
              (reqRespite <= 0 ||
                activePayMethod === 'QR' ||
                (activePayMethod === 'RESPITE' && hasEnoughRespite) ||
                (activePayMethod === 'USDC' && hasEnoughUsdc) ||
                (activePayMethod === 'SOL' && hasEnoughSol));

            const remainingRespite = respiteBalance - reqRespite;
            const remainingCercoin = cercoinBalance - reqCercoin;

            const isOutcomeProcessing = confirmOutcome.status === 'processing' || isPurchasing;
            const isOutcomeSuccess = confirmOutcome.status === 'success';
            const isOutcomeError = confirmOutcome.status === 'error';

            const handleCloseConfirmModal = () => {
              if (isOutcomeProcessing) return;
              soundEngine.playUiClick();
              setConfirmOutcome({ status: 'idle' });
              setSelectedPayMethodOverride(null);
              setPayMethodPickerOpen(false);
              setPendingConfirmPurchase(null);
            };

            const handleExecuteConfirmedPurchase = async () => {
              if (!canExecuteActiveMethod || isVerifyingConfirmPin || isOutcomeProcessing) return;
              if (reqRespite > 0 && activePayMethod === 'QR') {
                soundEngine.playUiClick();
                setSolanaPayStorefrontMode('qr');
                return;
              }
              if (walletHasPin && !isPinSessionUnlocked) {
                if (confirmPinInput.length < WALLET_PIN_MIN_LENGTH) {
                  setConfirmPinError(
                    `Enter your ${WALLET_PIN_MIN_LENGTH}–${WALLET_PIN_MAX_LENGTH} digit Security PIN.`,
                  );
                  return;
                }
                setIsVerifyingConfirmPin(true);
                setConfirmPinError(null);
                try {
                  const ok = await verifyWalletPin(confirmPinInput, walletForPin);
                  if (!ok) {
                    soundEngine.playUiCancel();
                    setConfirmPinError('Incorrect Security PIN. Please try again.');
                    setConfirmPinInput('');
                    return;
                  }
                  if (keepPinUnlocked) {
                    saveWalletPinUnlockSession(walletForPin, pinSessionDurationId);
                  } else {
                    clearWalletPinUnlockSession(walletForPin);
                  }
                  setPinSessionNonce((n) => n + 1);
                } catch (err) {
                  setConfirmPinError(
                    err instanceof Error && err.message
                      ? err.message
                      : 'Unable to verify Security PIN right now. Please try again.',
                  );
                  return;
                } finally {
                  setIsVerifyingConfirmPin(false);
                }
              }
              const action = pendingConfirmPurchase.onConfirm;
              const chosenCurrency: CheckoutCurrency =
                activePayMethod === 'USDC'
                  ? 'USDC'
                  : activePayMethod === 'SOL'
                    ? 'SOL'
                    : 'RESPITE';
              setConfirmOutcome({ status: 'processing' });
              try {
                const outcome = await action(
                  reqRespite > 0 ? { currency: chosenCurrency } : undefined,
                );
                if (outcome && outcome.ok === false) {
                  setConfirmOutcome({
                    status: 'error',
                    message:
                      outcome.message ||
                      'Something went wrong while confirming your order. Your balance was not charged.',
                  });
                  return;
                }
                const isCercoinOnly = reqRespite <= 0 && reqCercoin > 0;
                const friendlyPay = formatFriendlyPaymentMethod({
                  settlementCurrency: isCercoinOnly ? 'CerCoins' : 'RESPITE',
                  paidWith: isCercoinOnly ? 'CERCOIN' : chosenCurrency,
                });
                const receiptSubtotal = isCercoinOnly
                  ? reqCercoin
                  : (pendingConfirmPurchase.ownerSettledRespite ?? reqRespite);
                const receiptFee = isCercoinOnly ? 0 : (pendingConfirmPurchase.cityFeeRespite ?? 0);
                const generatedReceipt: CerriaOrderReceipt = {
                  orderNumber: generateCerriaOrderNumber(),
                  accountKey: visitorAccountId || accountDisplayName || 'guest',
                  customerName: accountDisplayName || 'Cerria Resident',
                  storeName: friendlyStoreLabel,
                  storeLocation: isWestPlazaHub
                    ? 'West Plaza'
                    : isCentralPlazaHub
                      ? 'Central Plaza'
                      : isBeachfrontHarborHub
                        ? 'Beachfront Harbor'
                        : 'Cerria City',
                  status: 'PAID',
                  createdAtIso: new Date().toISOString(),
                  items:
                    pendingConfirmPurchase.receiptItems &&
                    pendingConfirmPurchase.receiptItems.length > 0
                      ? pendingConfirmPurchase.receiptItems
                      : [
                          {
                            itemId: pendingConfirmPurchase.equipItemId,
                            name: pendingConfirmPurchase.title,
                            category: pendingConfirmPurchase.itemCategory || 'Boutique Item',
                            variant: pendingConfirmPurchase.subtitle,
                            quantity: 1,
                            unitPrice: receiptSubtotal,
                            subtotal: receiptSubtotal,
                          },
                        ],
                  currency: isCercoinOnly ? 'CerCoins' : 'RESPITE',
                  subtotalAmount: receiptSubtotal,
                  serviceFeeAmount: receiptFee,
                  totalAmount: isCercoinOnly ? reqCercoin : reqRespite,
                  paymentMethodLabel:
                    chosenCurrency === 'USDC'
                      ? 'USDC Balance'
                      : chosenCurrency === 'SOL'
                        ? 'SOL Balance'
                        : friendlyPay.label,
                  conversionNote: friendlyPay.conversionNote,
                  technicalRef: outcome?.txHash,
                  explorerUrl: outcome?.explorerUrl,
                };
                const savedList = saveOrderReceiptForAccount(generatedReceipt);
                setAccountReceipts(savedList);
                setConfirmOutcome({
                  status: 'success',
                  message:
                    outcome?.message ||
                    `${pendingConfirmPurchase.title} is now in your Wardrobe & Inventory.`,
                  txHash: outcome?.txHash,
                  explorerUrl: outcome?.explorerUrl,
                  remainingRespite:
                    chosenCurrency === 'RESPITE' ? remainingRespite : respiteBalance,
                  remainingCercoin,
                  orderReceipt: generatedReceipt,
                });
              } catch {
                setConfirmOutcome({
                  status: 'error',
                  message:
                    'Something went wrong while confirming your order. Your balance was not charged.',
                });
              }
            };

            const activeMethodMeta =
              reqRespite <= 0
                ? {
                    label: 'CerCoins Balance',
                    sub: `Balance: ${cercoinBalance.toLocaleString()} CerCoins`,
                  }
                : activePayMethod === 'RESPITE'
                  ? {
                      label: 'RESPITE Balance',
                      sub: `Balance: ${respiteBalance.toLocaleString()} RESPITE · Instant`,
                    }
                  : activePayMethod === 'USDC'
                    ? {
                        label: 'USDC Balance',
                        sub: `$${reqUsd.toFixed(2)} USDC · Auto-settled as ${reqRespite.toLocaleString()} RESPITE`,
                      }
                    : activePayMethod === 'SOL'
                      ? {
                          label: 'SOL Balance',
                          sub: `${reqSol.toFixed(4)} SOL · Auto-settled as ${reqRespite.toLocaleString()} RESPITE`,
                        }
                      : {
                          label: 'Solana Pay QR',
                          sub: `Scan from mobile app · Auto-settled as ${reqRespite.toLocaleString()} RESPITE`,
                        };

            const heroTotalDisplay =
              reqRespite > 0
                ? `$${reqUsd.toFixed(2)}`
                : `${reqCercoin.toLocaleString()} CerCoins`;
            const heroTotalSub =
              reqRespite > 0
                ? `USD · ${reqRespite.toLocaleString()} RESPITE${reqCercoin > 0 ? ` + ${reqCercoin.toLocaleString()} CerCoins` : ''}`
                : 'Boutique Style Currency';

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Review Payment"
                data-storefront-wallet-confirm="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) handleCloseConfirmModal();
                }}
              >
                <div
                  className="w-full max-w-[412px] rounded-2xl border shadow-2xl overflow-hidden bg-white text-[#1C1917]"
                  style={{ borderColor: theme.borderHex }}
                >
                  {/* Top Header & Hero Total Amount (GoPay Review Payment Style) */}
                  <div
                    className="px-5 pt-5 pb-4 bg-white border-b"
                    style={{ borderColor: theme.borderHex }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1C1917]">
                        {isOutcomeSuccess
                          ? 'Payment Confirmed'
                          : isOutcomeProcessing
                            ? 'Verifying Payment'
                            : 'Review Payment'}
                      </span>
                      <button
                        type="button"
                        disabled={isOutcomeProcessing}
                        onClick={handleCloseConfirmModal}
                        aria-label="Close payment review"
                        className="w-7 h-7 rounded-full bg-[#F5F2EB] hover:bg-[#EAE4D8] text-[#57534E] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {!isOutcomeSuccess && (
                      <div className="mt-3">
                        <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#A8A29E]">
                          Total Amount
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-baseline gap-2 tabular-nums">
                          <span className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
                            {heroTotalDisplay}
                          </span>
                          <span className="text-xs font-semibold text-[#78716C]">
                            {heroTotalSub}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Body (Soft Cream Boutique Surface) */}
                  <div className="px-5 py-4 space-y-3.5 bg-[#FAF8F4]">
                    {/* Receiver Detail */}
                    {!isOutcomeSuccess && (
                      <div className="space-y-1.5">
                        <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#A8A29E]">
                          Receiver Detail
                        </div>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#1C1917] text-white flex items-center justify-center font-bold text-xs shrink-0">
                            {friendlyStoreLabel.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[#1C1917] truncate">
                                {friendlyStoreLabel}
                              </span>
                              <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white inline-flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                              </span>
                            </div>
                            <div className="text-[11px] text-[#78716C] truncate">
                              {pendingConfirmPurchase.title} · {pendingConfirmPurchase.subtitle}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Pay With Smart Auto-Select Row */}
                    {!isOutcomeSuccess && !isOutcomeProcessing && (
                      <div
                        className="rounded-xl bg-white border overflow-hidden"
                        style={{ borderColor: theme.borderHex }}
                      >
                        <button
                          type="button"
                          disabled={reqRespite <= 0}
                          onClick={() => {
                            if (reqRespite <= 0) return;
                            soundEngine.playUiClick();
                            setPayMethodPickerOpen((v) => !v);
                          }}
                          className={`w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left transition-colors ${
                            reqRespite > 0 ? 'hover:bg-[#FAF8F4] cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] text-[#059669] flex items-center justify-center shrink-0">
                              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#78716C]">Pay with</div>
                              <div className="text-xs font-bold text-[#1C1917] truncate">
                                {activeMethodMeta.label}
                              </div>
                              <div className="text-[10.5px] text-[#059669] truncate">
                                {activeMethodMeta.sub}
                              </div>
                            </div>
                          </div>
                          {reqRespite > 0 && (
                            <span className="text-xs font-semibold text-[#78716C] shrink-0">
                              {payMethodPickerOpen ? 'Done' : 'Change'}
                            </span>
                          )}
                        </button>

                        {payMethodPickerOpen && reqRespite > 0 && (
                          <div
                            className="border-t divide-y text-xs bg-[#FCFBF8]"
                            style={{ borderColor: theme.borderHex }}
                          >
                            {(
                              [
                                {
                                  id: 'RESPITE' as const,
                                  title: 'RESPITE Balance',
                                  sub: `Balance: ${respiteBalance.toLocaleString()} RESPITE`,
                                  ready: hasEnoughRespite,
                                  tag: hasEnoughRespite ? 'Ready' : 'Low',
                                },
                                {
                                  id: 'USDC' as const,
                                  title: 'USDC Balance',
                                  sub: `Balance: $${usdcBalance.toFixed(2)} USDC · Auto-converts`,
                                  ready: hasEnoughUsdc,
                                  tag: hasEnoughUsdc ? 'Ready' : 'Low',
                                },
                                {
                                  id: 'SOL' as const,
                                  title: 'SOL Balance',
                                  sub: `Balance: ${solBalance.toFixed(4)} SOL · Auto-converts`,
                                  ready: hasEnoughSol,
                                  tag: hasEnoughSol ? 'Ready' : 'Low',
                                },
                                {
                                  id: 'QR' as const,
                                  title: 'Solana Pay QR',
                                  sub: 'Scan from mobile app · Auto-converts',
                                  ready: true,
                                  tag: 'QR',
                                },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!opt.ready}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setSelectedPayMethodOverride(opt.id);
                                  setPayMethodPickerOpen(false);
                                }}
                                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                                  opt.ready
                                    ? 'hover:bg-[#F5F2EB] cursor-pointer'
                                    : 'opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#1C1917] flex items-center gap-1.5">
                                    <span>{opt.title}</span>
                                    {activePayMethod === opt.id && (
                                      <Check className="w-3 h-3 text-[#16A34A]" aria-hidden="true" />
                                    )}
                                  </div>
                                  <div className="text-[10.5px] text-[#78716C] truncate">
                                    {opt.sub}
                                  </div>
                                </div>
                                <span
                                  className={`text-[10.5px] font-semibold shrink-0 ${
                                    opt.ready ? 'text-[#059669]' : 'text-[#A8A29E]'
                                  }`}
                                >
                                  {opt.tag}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* CerCoins Missing Warning (only if CerCoins order has insufficient CerCoins) */}
                    {reqCercoin > 0 && !hasEnoughCercoin && !isOutcomeSuccess && (
                      <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          Need {Math.abs(remainingCercoin).toLocaleString()} more CerCoins to
                          complete this style order.
                        </span>
                      </div>
                    )}

                    {/* Subtle Add Funds option ONLY when ALL balances (RESPITE, USDC, SOL) are insufficient */}
                    {allBalancesLowForRespiteOrder && !isOutcomeSuccess && !isOutcomeProcessing && (
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-dashed border-[#D6CFC2] text-[11px]">
                        <span className="text-[#57534E]">Need balance on this account?</span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            const addr = walletForPin;
                            const url = addr
                              ? `https://buy.moonpay.com/?currencyCode=sol&walletAddress=${encodeURIComponent(addr)}`
                              : 'https://buy.moonpay.com/?currencyCode=sol';
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                          className="font-bold text-[#1C1917] underline cursor-pointer shrink-0"
                        >
                          Add Funds · Apple Pay / Card
                        </button>
                      </div>
                    )}

                    {/* Security PIN Guard — ONLY shown when Security PIN is locked & paying directly */}
                    {walletHasPin &&
                      canExecuteActiveMethod &&
                      activePayMethod !== 'QR' &&
                      !isPinSessionUnlocked &&
                      !isOutcomeProcessing &&
                      !isOutcomeSuccess && (
                        <div
                          data-storefront-pin-guard="true"
                          className="rounded-xl p-3.5 bg-[#141622] text-white border border-white/15 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                              <span>Enter Security PIN</span>
                            </div>
                            <span className="text-[10.5px] text-white/55 font-mono">
                              {WALLET_PIN_MIN_LENGTH}–{WALLET_PIN_MAX_LENGTH} digits
                            </span>
                          </div>

                          <div className="relative flex items-center">
                            <input
                              type={confirmPinVisible ? 'text' : 'password'}
                              inputMode="numeric"
                              autoFocus
                              maxLength={WALLET_PIN_MAX_LENGTH}
                              value={confirmPinInput}
                              onChange={(e) => {
                                const digitsOnly = e.target.value
                                  .replace(/\D/g, '')
                                  .slice(0, WALLET_PIN_MAX_LENGTH);
                                setConfirmPinInput(digitsOnly);
                                setConfirmPinError(null);
                              }}
                              onKeyDown={(e) => {
                                if (
                                  e.key === 'Enter' &&
                                  confirmPinInput.length >= WALLET_PIN_MIN_LENGTH
                                ) {
                                  e.preventDefault();
                                  void handleExecuteConfirmedPurchase();
                                }
                              }}
                              placeholder="Enter Security PIN"
                              className="w-full rounded-xl bg-white/[0.08] border border-white/18 px-3.5 py-2 pr-10 text-xs font-mono tracking-widest text-white placeholder:text-white/40 placeholder:tracking-normal placeholder:font-sans outline-none focus:border-amber-300/70"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playSoftTap();
                                setConfirmPinVisible((v) => !v);
                              }}
                              aria-label={confirmPinVisible ? 'Hide PIN' : 'Show PIN'}
                              className="absolute right-2 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
                            >
                              {confirmPinVisible ? (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-white/85 pt-0.5">
                            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={keepPinUnlocked}
                                onChange={(e) => {
                                  soundEngine.playSoftTap();
                                  setKeepPinUnlocked(e.target.checked);
                                }}
                                className="w-3.5 h-3.5 rounded accent-emerald-400 cursor-pointer"
                              />
                              <span>Keep unlocked for</span>
                            </label>
                            <select
                              value={pinSessionDurationId}
                              disabled={!keepPinUnlocked}
                              onChange={(e) => {
                                soundEngine.playSoftTap();
                                setPinSessionDurationId(e.target.value as WalletPinSessionDurationId);
                              }}
                              aria-label="Keep security PIN unlocked duration"
                              className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/20 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-40"
                            >
                              {WALLET_PIN_SESSION_DURATION_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id} className="bg-[#141622] text-white">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {confirmPinError && (
                            <p role="alert" className="text-[11px] font-semibold text-rose-300">
                              {confirmPinError}
                            </p>
                          )}
                        </div>
                      )}

                    {/* Processing State */}
                    {isOutcomeProcessing && (
                      <div className="rounded-xl px-4 py-5 bg-white border border-[#EFECE4] text-center space-y-2">
                        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#E7E1D6] border-t-[#16A34A] animate-spin" />
                        <div className="text-xs font-bold text-[#1C1917]">Verifying payment...</div>
                        <p className="text-[11px] text-[#78716C]">
                          Confirming your order of {heroTotalDisplay} with {friendlyStoreLabel}.
                        </p>
                      </div>
                    )}

                    {/* Confirmed State */}
                    {isOutcomeSuccess && (
                      <div className="rounded-xl p-4 bg-white border border-[#A7F3D0] space-y-3">
                        <div className="text-center space-y-1">
                          <div className="w-10 h-10 mx-auto rounded-full bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center">
                            <Check className="w-5 h-5 stroke-[2.75]" aria-hidden="true" />
                          </div>
                          <div className="text-sm font-bold text-[#1C1917]">Payment Confirmed</div>
                          <div className="text-xs text-[#78716C]">
                            {pendingConfirmPurchase.title}
                            {pendingConfirmPurchase.itemCategory
                              ? ` · ${pendingConfirmPurchase.itemCategory}`
                              : ''}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#FAF8F4] border border-[#EFECE4] px-3 py-2.5 space-y-1.5 text-xs tabular-nums">
                          {confirmOutcome.orderReceipt && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#78716C]">Order Number</span>
                              <span className="font-mono font-bold text-[#1C1917]">
                                {confirmOutcome.orderReceipt.orderNumber}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between gap-2">
                            <span className="text-[#78716C]">Total Paid</span>
                            <span className="font-bold text-[#1C1917]">
                              {reqRespite > 0
                                ? `$${reqUsd.toFixed(2)} USD (${reqRespite.toLocaleString()} RESPITE)`
                                : `${reqCercoin.toLocaleString()} CerCoins`}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-[#78716C]">Status</span>
                            <span className="font-bold text-[#16A34A]">Paid</span>
                          </div>
                        </div>

                        <p className="text-[11px] text-[#78716C] text-center">
                          Receipt saved to your account Order History &amp; Inbox.
                        </p>
                      </div>
                    )}

                    {/* Error State */}
                    {isOutcomeError && (
                      <div
                        role="alert"
                        className="rounded-xl px-3.5 py-3 bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1"
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Payment Couldn&apos;t Be Completed</span>
                        </div>
                        <p className="text-[11px]">{confirmOutcome.message}</p>
                      </div>
                    )}

                    {/* Primary Footer Actions */}
                    {isOutcomeSuccess ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          {confirmOutcome.orderReceipt && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setActiveReceiptModal(confirmOutcome.orderReceipt ?? null);
                              }}
                              className="flex-1 h-10 px-3 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#DDD6C7] text-[#1C1917] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>View Receipt</span>
                            </button>
                          )}
                          {pendingConfirmPurchase.equipItemId && onEquipPurchasedItem ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                const idToEquip = pendingConfirmPurchase.equipItemId;
                                handleCloseConfirmModal();
                                if (idToEquip) onEquipPurchasedItem(idToEquip);
                              }}
                              className="flex-1 h-10 px-3 rounded-xl bg-[#1C1917] hover:bg-[#292524] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Equip Now</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleCloseConfirmModal}
                              className="flex-1 h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              Continue Shopping
                            </button>
                          )}
                        </div>
                        {pendingConfirmPurchase.equipItemId && onEquipPurchasedItem && (
                          <button
                            type="button"
                            onClick={handleCloseConfirmModal}
                            className="w-full py-1.5 text-xs font-semibold text-[#78716C] hover:text-[#1C1917] cursor-pointer transition-colors"
                          >
                            Continue Shopping
                          </button>
                        )}
                      </div>
                    ) : (
                      !isOutcomeProcessing && (
                        <button
                          type="button"
                          disabled={
                            !canExecuteActiveMethod ||
                            isVerifyingConfirmPin ||
                            (walletHasPin &&
                              activePayMethod !== 'QR' &&
                              !isPinSessionUnlocked &&
                              confirmPinInput.length < WALLET_PIN_MIN_LENGTH)
                          }
                          onClick={() => {
                            void handleExecuteConfirmedPurchase();
                          }}
                          className="w-full h-12 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-45 disabled:cursor-not-allowed text-white font-extrabold text-xs tracking-wide flex items-center justify-between shadow-sm cursor-pointer transition-colors"
                        >
                          <span>
                            {isVerifyingConfirmPin
                              ? 'VERIFYING PIN...'
                              : activePayMethod === 'QR'
                                ? 'SCAN QR & PAY'
                                : 'CONFIRM & PAY'}
                          </span>
                          <span className="inline-flex items-center gap-2 tabular-nums">
                            <span className="text-sm font-extrabold">{heroTotalDisplay}</span>
                            <span className="w-6 h-6 rounded-full bg-white text-[#16A34A] inline-flex items-center justify-center">
                              <ChevronRight className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
                            </span>
                          </span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* ================================================================= */}
        {/* MAIN TABLET VIEWPORT BODY                                         */}
        {/* ================================================================= */}
        <div
          className={`relative z-10 flex-1 min-h-0 px-6 sm:px-8 py-2 overflow-y-auto ${
            isDioramaInteractiveTab ? 'pointer-events-none' : ''
          }`}
        >
          {/* --------------------------------------------------------------- */}
          {/* VIEW 1: HOME (3-COLUMN EDITORIAL LANDING OVER FULL-BLEED 3D)    */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'home' && (
            <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-center pointer-events-none">
              {/* Left Column: Big Editorial Serif Title + Menu Stack + Pinned Sticky Note */}
              <div className="lg:col-span-3 flex flex-col justify-between h-full py-1 space-y-3 pointer-events-none">
                <div>
                  <h1
                    className="text-3xl xl:text-[42px] leading-[1.06] tracking-tight font-normal"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {isWestPlazaHub ? (
                      <>
                        <span className="block">West Plaza</span>
                        <span className="block">Commercial</span>
                        <span className="block">
                          Hub <span style={{ color: theme.activeNavPillHex }}>♥</span>
                        </span>
                      </>
                    ) : isCentralPlazaHub ? (
                      <>
                        <span className="block">Central Plaza</span>
                        <span className="block">Lifestyle</span>
                        <span className="block">
                          Hub <span style={{ color: theme.activeNavPillHex }}>♥</span>
                        </span>
                      </>
                    ) : isBeachfrontHarborHub ? (
                      <>
                        <span className="block">Beachfront</span>
                        <span className="block">Harbor</span>
                        <span className="block">
                          Hub <span style={{ color: '#EA6A47' }}>☀</span>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="block">{displayHeroHeadlineLines[0]}</span>
                        <span className="block">{displayHeroHeadlineLines[1]}</span>
                        <span className="block">{displayHeroHeadlineLines[2]}</span>
                      </>
                    )}
                  </h1>

                  <p
                    className="mt-3 text-[10.5px] font-bold tracking-[0.18em] uppercase"
                    style={{ color: theme.mutedTextHex }}
                  >
                    {isWestPlazaHub
                      ? 'OUTFITS · VEHICLES · APARTMENTS · FURNITURE'
                      : isCentralPlazaHub
                        ? 'GLOW · CERRIA BITES & SIPS · RED STUDIO'
                        : isBeachfrontHarborHub
                          ? 'FISH MARKET · FISHING GEAR · BEACHWEAR · BEACH BAR'
                          : displayHeroTagsLine}
                  </p>

                  {/* Vertical Menu Stack */}
                  <div className="mt-4 space-y-2 max-w-[230px] pointer-events-auto">
                    {(isBeachfrontHarborHub
                      ? ([
                          { id: 'home' as const, label: 'HOME', badge: null },
                          {
                            id: 'harbor_fish' as const,
                            label: 'FISH MARKET',
                            badge:
                              (harborFishMarketProps?.caughtFishBucket.length ?? 0) > 0
                                ? `${harborFishMarketProps?.caughtFishBucket.length} FISH`
                                : 'OPEN',
                          },
                          { id: 'bag' as const, label: `MY BAG (${totalBagCount})`, badge: null },
                        ] as const)
                      : isDistrictHub
                      ? ([
                          { id: 'home' as const, label: 'HOME', badge: null },
                          {
                            id: 'atelier_drop' as const,
                            label: 'ATELIER DROP',
                            badge: atelierDropCountdown.status === 'live' ? 'LIVE' : null,
                          },
                          { id: 'bag' as const, label: `MY BAG (${totalBagCount})`, badge: null },
                        ] as const)
                      : ([
                          { id: 'home' as const, label: 'HOME', badge: null },
                          { id: 'catalog' as const, label: 'CATALOG', badge: 'IN DEV' },
                          { id: 'shop' as const, label: 'SHOP', badge: 'IN DEV' },
                          ...(canAccessManage
                            ? [{ id: 'manage' as const, label: 'EDIT STORE & BANNER', badge: 'OWNER' }]
                            : []),
                        ] as const)
                    ).map((navItem) => {
                      const active =
                        navItem.id === 'harbor_fish'
                          ? isHarborFishMarketView
                          : activeTab === navItem.id;
                      return (
                        <button
                          key={navItem.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            if (navItem.id === 'harbor_fish') {
                              setActiveHarborDept('fish_market');
                              setActiveTab('shop');
                            } else {
                              setActiveTab(navItem.id);
                            }
                          }}
                          className="w-full px-4 py-2.5 rounded-xl border text-left text-xs font-bold tracking-wider flex items-center justify-between transition-all cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? theme.activeNavPillHex
                              : theme.cardBgHex,
                            borderColor: active ? theme.activeNavPillHex : theme.borderHex,
                            color: active ? '#FFFFFF' : theme.primaryTextHex,
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <span>{navItem.label}</span>
                            {navItem.badge && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold tracking-widest uppercase"
                                style={{
                                  backgroundColor: active
                                    ? 'rgba(255,255,255,0.22)'
                                    : theme.accentSoftBgHex,
                                  color: active ? '#FFFFFF' : theme.activeNavPillHex,
                                }}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full animate-pulse"
                                  style={{
                                    backgroundColor: active ? '#FFFFFF' : theme.activeNavPillHex,
                                  }}
                                />
                                {navItem.badge}
                              </span>
                            )}
                          </span>
                          <span aria-hidden="true">›</span>
                        </button>
                      );
                    })}
                  </div>

                  {!isDistrictHub && districtStudioActions && districtStudioActions.length > 0 && (
                    <div className="mt-3 pt-3 border-t space-y-1.5 max-w-[230px] pointer-events-auto" style={{ borderColor: theme.borderHex }}>
                      <p
                        className="text-[10px] font-extrabold tracking-[0.16em] uppercase"
                        style={{ color: theme.mutedTextHex }}
                      >
                        {config.managerNpcName
                          ? `${config.managerNpcName.toUpperCase()} STUDIOS`
                          : 'DISTRICT STUDIOS'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {districtStudioActions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              act.onSelect();
                            }}
                            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                            style={{
                              backgroundColor: theme.accentSoftBgHex,
                              borderColor: theme.borderHex,
                              color: theme.primaryTextHex,
                            }}
                          >
                            <span>{act.label}</span>
                            <span
                              className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: theme.cardBgHex,
                                color: theme.accentHex,
                              }}
                            >
                              {act.badge}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Tilted Pinned Sticky Note */}
                <div
                  className="relative max-w-[215px] rounded-2xl border p-3.5 shadow-[0_10px_24px_rgba(35,24,18,0.06)] -rotate-2 pointer-events-auto"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <span
                    className="w-3 h-3 rounded-full absolute -top-1.5 left-1/2 -translate-x-1/2 shadow-sm"
                    style={{ backgroundColor: theme.accentHex }}
                  />
                  <div
                    className="text-[15px] leading-snug italic"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    <p>{displayStickyNoteLines[0]}</p>
                    <p>{displayStickyNoteLines[1]}</p>
                    <p>{displayStickyNoteLines[2]}</p>
                  </div>
                </div>
              </div>

              {/* Center Spacer: Open interactive window directly over the unbounded 3D diorama */}
              <div className="hidden lg:block lg:col-span-4 pointer-events-none" aria-hidden="true" />

              {/* Right Column */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-3 pointer-events-auto">
                {isDistrictHub ? (
                  <>
                {/* 1. Storefront Hero Card (District Flagship) */}
                <div
                  className="rounded-[22px] border p-4 flex items-center justify-between gap-4 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="space-y-1">
                    <span
                      className="inline-block text-[10px] font-extrabold tracking-[0.18em] uppercase px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: theme.accentSoftBgHex,
                        color: theme.accentHex,
                      }}
                    >
                      {isWestPlazaHub
                        ? 'WEST PLAZA HUB'
                        : isBeachfrontHarborHub
                          ? 'BEACHFRONT HARBOR HUB'
                          : 'CENTRAL PLAZA HUB'}
                    </span>
                    <h2
                      className="text-2xl sm:text-[26px] font-bold leading-tight"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {isWestPlazaHub
                        ? "Hana's Commercial Edit"
                        : isBeachfrontHarborHub
                          ? "Kai's Coastal Edit"
                          : "Nadia's Plaza Edit"}{' '}
                      <span style={{ color: isBeachfrontHarborHub ? '#EA6A47' : theme.activeNavPillHex }}>
                        {isBeachfrontHarborHub ? '☀' : '♥'}
                      </span>
                    </h2>
                    <p
                      className="text-[10.5px] font-bold tracking-[0.16em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      {isWestPlazaHub
                        ? 'FEATURED COLLECTION · CURATED FOR YOU'
                        : isBeachfrontHarborHub
                          ? 'FISH MARKET · TACKLE · BEACHWEAR · BEACH BAR'
                          : 'GLOW · LIFESTYLE · SPECIAL DROP'}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveSubGroupFilter('All');
                          setShopBrowseView('grid');
                          setActiveTab('shop');
                        }}
                        className="px-4 py-2 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        <span>Explore &amp; Order</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </div>

                  {(homeHeroItem ?? bestsellerItems[0] ?? displayItems[0]) && (() => {
                    const spotlightItem = homeHeroItem ?? bestsellerItems[0] ?? displayItems[0];
                    if (!spotlightItem) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => handleOpenProductInShop(spotlightItem.id)}
                        title={`Inspect ${spotlightItem.title}`}
                        className="shrink-0 rounded-2xl hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2"
                      >
                        <CatalogItemThumbnail
                          item={spotlightItem}
                          fallbackPrimaryHex={theme.accentHex}
                          fallbackSecondaryHex={theme.darkButtonHex}
                          fallbackAccentHex={theme.accentHex}
                          sizeClass="w-18 h-18"
                          stageBgHex={theme.stageBgHex}
                        />
                      </button>
                    );
                  })()}
                </div>

                {/* 2. Our Bestsellers (4-column Grid) */}
                <div
                  className="rounded-[24px] border p-4 space-y-3 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-extrabold tracking-[0.16em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      OUR BESTSELLERS
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActiveSubGroupFilter('All');
                        setShopBrowseView('grid');
                        setActiveTab('shop');
                      }}
                      className="text-[11px] font-bold tracking-wider uppercase hover:underline cursor-pointer"
                      style={{ color: theme.accentHex }}
                    >
                      VIEW ALL →
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {bestsellerItems.map((item) => {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleOpenProductInShop(item.id)}
                          className="rounded-2xl border p-3 flex flex-col items-center text-center hover:-translate-y-0.5 transition-all cursor-pointer"
                          style={{
                            backgroundColor: '#FFFFFF',
                            borderColor: theme.borderHex,
                          }}
                        >
                          <CatalogItemThumbnail
                            item={item}
                            fallbackPrimaryHex={theme.accentHex}
                            fallbackSecondaryHex={theme.darkButtonHex}
                            fallbackAccentHex={theme.accentHex}
                            sizeClass="w-12 h-12"
                            stageBgHex={theme.stageBgHex}
                          />
                          <p className="mt-2 text-xs font-bold truncate w-full">{item.title}</p>
                          <p
                            className="mt-0.5 text-[11px] font-semibold tabular-nums"
                            style={{ color: theme.mutedTextHex }}
                          >
                            {storeItemPriceLabel(item)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Featured Goods (4-column Grid) */}
                <div
                  className="rounded-[24px] border p-4 space-y-3 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-extrabold tracking-[0.16em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      FEATURED GOODS
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setHomeRotationSeed((prev) => ((prev + 1013904223) >>> 0) || 1);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold hover:opacity-80 transition-opacity cursor-pointer"
                        style={{ color: theme.mutedTextHex }}
                        title="Refresh curated picks"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveSubGroupFilter('All');
                          setShopBrowseView('grid');
                          setActiveTab('shop');
                        }}
                        className="text-[11px] font-bold tracking-wider uppercase hover:underline cursor-pointer"
                        style={{ color: theme.accentHex }}
                      >
                        SHOP NOW →
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {featuredItems.map((item) => {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleOpenProductInShop(item.id)}
                          className="rounded-2xl border p-3 flex flex-col items-center text-center hover:-translate-y-0.5 transition-all cursor-pointer"
                          style={{
                            backgroundColor: '#FFFFFF',
                            borderColor: theme.borderHex,
                          }}
                        >
                          <CatalogItemThumbnail
                            item={item}
                            fallbackPrimaryHex={theme.accentHex}
                            fallbackSecondaryHex={theme.darkButtonHex}
                            fallbackAccentHex={theme.accentHex}
                            sizeClass="w-12 h-12"
                            stageBgHex={theme.stageBgHex}
                          />
                          <p className="mt-2 text-xs font-bold truncate w-full">{item.title}</p>
                          <p
                            className="mt-0.5 text-[11px] font-semibold tabular-nums"
                            style={{ color: theme.mutedTextHex }}
                          >
                            {storeItemPriceLabel(item)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
                  </>
                ) : (
                  <>
                {/* Player-Owned Shop Building: Clean "In Development" Cards (Zero Mockup Products) */}
                <div
                  className="rounded-[22px] border p-4 flex items-center justify-between gap-4 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-block text-[10px] font-extrabold tracking-[0.18em] uppercase px-2.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: theme.accentSoftBgHex,
                          color: theme.accentHex,
                        }}
                      >
                        {displaySeasonTag}
                      </span>
                      {!canAccessManage && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border"
                          style={{ borderColor: theme.borderHex, color: theme.mutedTextHex }}
                        >
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>View Only</span>
                        </span>
                      )}
                    </div>
                    <h2
                      className="text-2xl sm:text-[26px] font-bold leading-tight truncate"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {displaySeasonHeadline}
                    </h2>
                    <p
                      className="text-[10.5px] font-bold tracking-[0.14em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      {displaySeasonSubtitle}
                    </p>
                    <p className="text-[11px] leading-relaxed" style={{ color: theme.mutedTextHex }}>
                      Owner: <span className="font-bold">{ownerAccountId || 'Lot Owner'}</span> · Trading &amp; consignment slots are currently in development.
                    </p>
                    {canAccessManage && (
                      <div className="pt-1">
                        <button
                          type="button"
                          data-open-owner-customize="true"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setActiveTab('manage');
                          }}
                          className="px-4 py-2 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                          style={{ backgroundColor: theme.accentHex }}
                        >
                          <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit Banner &amp; Modal Title</span>
                          <span aria-hidden="true">→</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    className="w-16 h-16 rounded-2xl border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderColor: theme.borderHex,
                      color: theme.accentHex,
                    }}
                  >
                    <Hammer className="w-7 h-7" aria-hidden="true" />
                  </div>
                </div>

                {/* Slot Grid 1: Marketplace Showcase Slots (In Development) */}
                <div
                  className="rounded-[24px] border p-4 space-y-3 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-extrabold tracking-[0.16em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      SHOWCASE SLOTS · ATELIER RESALE
                    </span>
                    <span
                      className="text-[10px] font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: theme.accentSoftBgHex,
                        color: theme.accentHex,
                      }}
                    >
                      IN DEVELOPMENT
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[1, 2, 3, 4].map((slotNum) => (
                      <div
                        key={`in-dev-showcase-${slotNum}`}
                        data-in-dev-product-card="true"
                        className="rounded-2xl border border-dashed p-3 flex flex-col items-center text-center"
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderColor: theme.borderHex,
                        }}
                      >
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center"
                          style={{
                            backgroundColor: theme.stageBgHex,
                            color: theme.accentHex,
                          }}
                        >
                          <Package className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-xs font-bold truncate w-full">In Development</p>
                        <p
                          className="mt-0.5 text-[10.5px] font-semibold"
                          style={{ color: theme.mutedTextHex }}
                        >
                          Slot #{slotNum} · Soon
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Slot Grid 2: Open Stalls / Consignment Stalls (In Development) */}
                <div
                  className="rounded-[24px] border p-4 space-y-3 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-extrabold tracking-[0.16em] uppercase"
                      style={{ color: theme.mutedTextHex }}
                    >
                      OPEN STALLS · CONSIGNMENT
                    </span>
                    <span
                      className="text-[10px] font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: theme.accentSoftBgHex,
                        color: theme.accentHex,
                      }}
                    >
                      IN DEVELOPMENT
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[1, 2, 3, 4].map((stallNum) => (
                      <div
                        key={`in-dev-stall-${stallNum}`}
                        data-in-dev-product-card="true"
                        className="rounded-2xl border border-dashed p-3 flex flex-col items-center text-center"
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderColor: theme.borderHex,
                        }}
                      >
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center"
                          style={{
                            backgroundColor: theme.stageBgHex,
                            color: theme.mutedTextHex,
                          }}
                        >
                          <Store className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-xs font-bold truncate w-full">In Development</p>
                        <p
                          className="mt-0.5 text-[10.5px] font-semibold"
                          style={{ color: theme.mutedTextHex }}
                        >
                          Stall #{stallNum} · Soon
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* VIEW 2: SHOP / ORDER PRODUCT (2-COLUMN FOCUS + "YOU ARE HERE")  */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'shop' && isHarborFishMarketView && harborFishMarketProps && (
            <div className="h-full min-h-0 flex flex-col gap-3 pointer-events-auto">
              <div className="flex items-center justify-between gap-3 shrink-0">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActiveTab('home');
                    }}
                    className="text-[11px] font-bold tracking-[0.16em] uppercase hover:underline cursor-pointer flex items-center gap-1.5"
                    style={{ color: theme.mutedTextHex }}
                  >
                    <span>← BACK TO HARBOR HOME</span>
                  </button>
                  <h1
                    className="mt-1 text-2xl sm:text-3xl leading-tight italic font-normal"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Harbor Fish Market
                  </h1>
                </div>
                <p
                  className="hidden sm:block text-[11px] font-bold tracking-[0.16em] uppercase"
                  style={{ color: theme.mutedTextHex }}
                >
                  SELL CATCHES · TROPHY BOARD · EAST BEACH PIER
                </p>
              </div>
              <div className="flex-1 min-h-0">
                <HarborFishMarketPanel {...harborFishMarketProps} />
              </div>
            </div>
          )}

          {activeTab === 'shop' && !isHarborFishMarketView && (
            <div className="h-full min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pointer-events-none">
              {/* Left Anchor Column: Order Product Heading + "you are here" anchor for persistent 3D diorama */}
              <div className="lg:col-span-4 h-full min-h-0 overflow-hidden flex flex-col justify-between py-2 pointer-events-none">
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActiveTab('home');
                    }}
                    className="text-[11px] font-bold tracking-[0.16em] uppercase hover:underline cursor-pointer flex items-center gap-1.5 pointer-events-auto"
                    style={{ color: theme.mutedTextHex }}
                  >
                    <span>← BACK TO STORE HOME</span>
                  </button>

                  <h1
                    className="mt-2 text-4xl sm:text-[44px] leading-tight italic font-normal"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {isBeachfrontHarborHub
                      ? activeHarborDeptData.storeTitle
                      : isDistrictHub
                        ? 'Order Product'
                        : displayBrandName}
                  </h1>

                  <p
                    className="mt-2 text-[11px] font-bold tracking-[0.18em] uppercase"
                    style={{ color: theme.mutedTextHex }}
                  >
                    {isDistrictHub
                      ? isWestPlazaHub
                        ? activeWestDept.storeSubtitle
                        : isBeachfrontHarborHub
                          ? activeHarborDeptData.storeSubtitle
                          : activeCentralDept.storeSubtitle
                      : 'PLAYER STOREFRONT · IN DEVELOPMENT'}
                  </p>
                </div>

                {/* Bottom-Left: 3D Avatar Try-On Fitting Stage OR "you are here" 3D Building Diorama Anchor */}
                {showAvatarTryOnStage ? (
                  <div className="pt-3 flex-1 min-h-0 flex flex-col pointer-events-auto">
                    <StorefrontAvatarTryOnStage
                      gender={activeTryOnGender}
                      draft={tryOnStageDraft}
                      cameraFocus={isFaceTryOnFocus ? 'face' : 'full'}
                      canToggleGender={canToggleTryOnGender}
                      onToggleGender={switchTryOnGenderWithUnisexCarryover}
                      stageBgHex={theme.stageBgHex}
                      cardBgHex={theme.cardBgHex}
                      borderHex={theme.borderHex}
                      accentHex={theme.accentHex}
                      primaryTextHex={theme.primaryTextHex}
                      mutedTextHex={theme.mutedTextHex}
                      triedOnItems={activeTriedOnPieces}
                      onRemoveTriedOnItem={handleRemoveTriedOnPiece}
                      onReturnToBuilding={handleReturnToBuildingDiorama}
                      onSelectStoreItem={(storeItemId) => {
                        soundEngine.playUiClick();
                        setSelectedItemId(storeItemId);
                        setQuantity(1);
                        setShopBrowseView('detail');
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center pt-4 pointer-events-none">
                    <div
                      className="px-4 py-1.5 rounded-full border shadow-sm text-lg italic"
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderColor: theme.borderHex,
                        color: theme.accentHex,
                        fontFamily: "'Playfair Display', Georgia, serif",
                      }}
                    >
                      you are here
                    </div>
                    {/* Hand-drawn curved arrow SVG */}
                    <svg
                      viewBox="0 0 36 32"
                      className="w-7 h-6 my-1"
                      style={{ color: theme.accentHex }}
                      aria-hidden="true"
                    >
                      <path
                        d="M14 2 C19 10, 21 18, 20 27 M14 22 L20 28 L26 21"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>

                    {/* Transparent landing zone for the persistent full-bleed 3D building diorama */}
                    <div
                      ref={shopDioramaAnchorRef}
                      className="w-full h-[215px] pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>

              {/* Right 8-Col Main Showcase Card */}
              <div
                className="lg:col-span-8 h-full min-h-0 overflow-hidden rounded-[28px] border p-4 sm:p-5 flex flex-col justify-between shadow-[0_12px_36px_rgba(35,24,18,0.05)] pointer-events-auto"
                style={{
                  backgroundColor: theme.cardBgHex,
                  borderColor: theme.borderHex,
                }}
              >
                {!isDistrictHub ? (
                  <div className="h-full flex flex-col justify-between gap-4 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold tracking-[0.16em] uppercase"
                        style={{
                          backgroundColor: theme.accentSoftBgHex,
                          color: theme.accentHex,
                        }}
                      >
                        <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>IN DEVELOPMENT</span>
                      </span>
                      {!canAccessManage && (
                        <span
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold"
                          style={{ borderColor: theme.borderHex, color: theme.mutedTextHex }}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View Only · Owner Customization Only</span>
                        </span>
                      )}
                    </div>

                    <div className="flex-1 flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4">
                      <div
                        className="w-16 h-16 rounded-2xl border flex items-center justify-center"
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderColor: theme.borderHex,
                          color: theme.accentHex,
                        }}
                      >
                        <Store className="w-8 h-8" aria-hidden="true" />
                      </div>
                      <h2
                        className="text-3xl font-bold"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        Storefront Trading Is In Development
                      </h2>
                      <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: theme.mutedTextHex }}>
                        This shop building is being prepared for reselling limited edition items from{' '}
                        <strong style={{ color: theme.primaryTextHex }}>Atelier Drop</strong> and hosting{' '}
                        <strong style={{ color: theme.primaryTextHex }}>Open Stalls (Consignment)</strong> for other players.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left pt-2">
                        <div
                          className="rounded-2xl border p-3.5"
                          style={{ backgroundColor: '#FFFFFF', borderColor: theme.borderHex }}
                        >
                          <p className="text-[10.5px] font-extrabold tracking-wider uppercase" style={{ color: theme.accentHex }}>
                            Atelier Drop Resale
                          </p>
                          <p className="mt-1 text-xs font-bold">In Development</p>
                          <p className="mt-0.5 text-[11px]" style={{ color: theme.mutedTextHex }}>
                            Display &amp; sell limited edition items directly from the owner&apos;s inventory.
                          </p>
                        </div>
                        <div
                          className="rounded-2xl border p-3.5"
                          style={{ backgroundColor: '#FFFFFF', borderColor: theme.borderHex }}
                        >
                          <p className="text-[10.5px] font-extrabold tracking-wider uppercase" style={{ color: theme.accentHex }}>
                            Open Stalls (Consignment)
                          </p>
                          <p className="mt-1 text-xs font-bold">In Development</p>
                          <p className="mt-0.5 text-[11px]" style={{ color: theme.mutedTextHex }}>
                            Other players will be able to list their items in your shop&apos;s consignment stalls.
                          </p>
                        </div>
                      </div>

                      {canAccessManage && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setActiveTab('manage');
                          }}
                          className="mt-2 px-5 py-2.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-2 shadow-sm hover:opacity-95 cursor-pointer"
                          style={{ backgroundColor: theme.accentHex }}
                        >
                          <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit Store Banner &amp; Modal Title →</span>
                        </button>
                      )}
                    </div>

                    <p className="text-center text-[11px]" style={{ color: theme.mutedTextHex }}>
                      Drag the 3D building on the left to inspect your rooftop sign from every angle.
                    </p>
                  </div>
                ) : (
                <>
                {/* Header Row: Grid Breadcrumb + Filters OR Detail Back-to-Catalog + Stepper */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b min-h-[42px] shrink-0" style={{ borderColor: theme.borderHex }}>
                  {shopBrowseView === 'detail' && activeItem ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShopBrowseView('grid');
                        }}
                        className="px-3.5 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 bg-white hover:bg-[#FAF6F0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        style={{
                          borderColor: theme.borderHex,
                          color: theme.primaryTextHex,
                        }}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          Back to {activeDistrictDept.storeTitle} ({displayItems.length})
                        </span>
                      </button>

                      {displayItems.length > 1 && (() => {
                        const currentIndex = Math.max(
                          0,
                          displayItems.findIndex((it) => it.id === activeItem.id),
                        );
                        const goToOffset = (delta: number) => {
                          soundEngine.playUiClick();
                          const nextIdx =
                            (currentIndex + delta + displayItems.length) % displayItems.length;
                          const nextItem = displayItems[nextIdx];
                          if (nextItem) {
                            setSelectedItemId(nextItem.id);
                            setQuantity(1);
                          }
                        };
                        return (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => goToOffset(-1)}
                              className="w-7 h-7 rounded-full border bg-white hover:bg-[#FAF6F0] flex items-center justify-center transition-colors cursor-pointer"
                              style={{ borderColor: theme.borderHex, color: theme.primaryTextHex }}
                              aria-label="Previous product"
                              title="Previous product"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span
                              className="text-[11px] font-bold tabular-nums px-1.5"
                              style={{ color: theme.mutedTextHex }}
                            >
                              {currentIndex + 1} / {displayItems.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => goToOffset(1)}
                              className="w-7 h-7 rounded-full border bg-white hover:bg-[#FAF6F0] flex items-center justify-center transition-colors cursor-pointer"
                              style={{ borderColor: theme.borderHex, color: theme.primaryTextHex }}
                              aria-label="Next product"
                              title="Next product"
                            >
                              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar">
                        <span
                          className="text-[11px] font-bold tracking-[0.16em] uppercase whitespace-nowrap shrink-0"
                          style={{ color: theme.mutedTextHex }}
                        >
                          {activeDistrictDept.storeTitle.toUpperCase()} ({displayItems.length})
                        </span>
                        {availableSubGroups.length > 0 && (
                          <div className="flex items-center gap-1 shrink-0">
                            {availableSubGroups.map((group) => {
                              const selected = activeSubGroupFilter === group;
                              return (
                                <button
                                  key={group}
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setActiveSubGroupFilter(group);
                                    const nextList =
                                      group === 'All'
                                        ? rawDeptItems
                                        : rawDeptItems.filter((it) => it.subGroupLabel === group);
                                    if (nextList[0]) {
                                      setSelectedItemId(nextList[0].id);
                                      setQuantity(1);
                                    }
                                    setShopBrowseView('grid');
                                  }}
                                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  style={{
                                    backgroundColor: selected ? theme.activeNavPillHex : '#FFFFFF',
                                    borderColor: selected ? theme.activeNavPillHex : theme.borderHex,
                                    color: selected ? '#FFFFFF' : theme.primaryTextHex,
                                  }}
                                >
                                  {group}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Filter Icon & Popover (Men/Women, Owned with green check, Price Range) */}
                      <div ref={filterPopoverRef} className="relative flex items-center gap-2 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setFilterOpen((v) => !v);
                          }}
                          className="px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer hover:opacity-90"
                          style={{
                            backgroundColor:
                              filterOpen || activeFilterCount > 0 ? theme.activeNavPillHex : '#FFFFFF',
                            borderColor:
                              filterOpen || activeFilterCount > 0
                                ? theme.activeNavPillHex
                                : theme.borderHex,
                            color:
                              filterOpen || activeFilterCount > 0 ? '#FFFFFF' : theme.primaryTextHex,
                          }}
                          title="Filter items by Men/Women, Owned, and Price"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Filter</span>
                          {activeFilterCount > 0 && (
                            <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white/25 text-[10px] font-extrabold tabular-nums">
                              {activeFilterCount}
                            </span>
                          )}
                        </button>

                        {filterOpen && (
                          <div
                            className="absolute right-0 top-full mt-2 w-[285px] sm:w-[310px] rounded-2xl border p-3.5 shadow-[0_18px_42px_rgba(35,24,18,0.16)] z-30 space-y-3"
                            style={{
                              backgroundColor: '#FFFDF9',
                              borderColor: theme.borderHex,
                              color: theme.primaryTextHex,
                            }}
                          >
                            <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: theme.borderHex }}>
                              <span className="text-[11px] font-extrabold tracking-[0.14em] uppercase">
                                Filter Products
                              </span>
                            </div>

                            {/* Gender Filter: Men / Women */}
                            <div className="space-y-1.5">
                              <p
                                className="text-[10px] font-extrabold tracking-[0.14em] uppercase"
                                style={{ color: theme.mutedTextHex }}
                              >
                                Men / Women
                              </p>
                              <div className="grid grid-cols-3 gap-1.5">
                                {(
                                  [
                                    { id: 'all', label: 'All' },
                                    { id: 'male', label: 'Men' },
                                    { id: 'female', label: 'Women' },
                                  ] as const
                                ).map((opt) => {
                                  const selected = genderFilter === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setGenderFilter(opt.id);
                                      }}
                                      className="py-1.5 px-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer"
                                      style={{
                                        backgroundColor: selected ? theme.darkButtonHex : '#FFFFFF',
                                        borderColor: selected ? theme.darkButtonHex : theme.borderHex,
                                        color: selected ? '#FFFFFF' : theme.primaryTextHex,
                                      }}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Ownership Filter */}
                            <div className="space-y-1.5">
                              <p
                                className="text-[10px] font-extrabold tracking-[0.14em] uppercase"
                                style={{ color: theme.mutedTextHex }}
                              >
                                Ownership Status
                              </p>
                              <div className="grid grid-cols-3 gap-1.5">
                                {(
                                  [
                                    { id: 'all', label: 'All' },
                                    { id: 'owned', label: 'Owned' },
                                    { id: 'unowned', label: 'Shop Only' },
                                  ] as const
                                ).map((opt) => {
                                  const selected = ownershipFilter === opt.id;
                                  const isOwnedBtn = opt.id === 'owned';
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setOwnershipFilter(opt.id);
                                      }}
                                      className="py-1.5 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                                      style={{
                                        backgroundColor: selected
                                          ? isOwnedBtn
                                            ? '#16A34A'
                                            : theme.darkButtonHex
                                          : '#FFFFFF',
                                        borderColor: selected
                                          ? isOwnedBtn
                                            ? '#16A34A'
                                            : theme.darkButtonHex
                                          : theme.borderHex,
                                        color: selected ? '#FFFFFF' : theme.primaryTextHex,
                                      }}
                                    >
                                      {isOwnedBtn && (
                                        <Check
                                          className="w-3 h-3 stroke-[3]"
                                          style={{ color: selected ? '#FFFFFF' : '#16A34A' }}
                                        />
                                      )}
                                      <span>{opt.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Price Sort */}
                            <div className="space-y-1.5">
                              <p
                                className="text-[10px] font-extrabold tracking-[0.14em] uppercase"
                                style={{ color: theme.mutedTextHex }}
                              >
                                Price
                              </p>
                              <div className="grid grid-cols-2 gap-1.5">
                                {(
                                  [
                                    { id: 'low_to_high', label: 'Low to High' },
                                    { id: 'high_to_low', label: 'High to Low' },
                                  ] as const
                                ).map((opt) => {
                                  const selected = priceSort === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setPriceSort((prev) => (prev === opt.id ? 'default' : opt.id));
                                      }}
                                      className="py-1.5 px-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer"
                                      style={{
                                        backgroundColor: selected ? theme.activeNavPillHex : '#FFFFFF',
                                        borderColor: selected
                                          ? theme.activeNavPillHex
                                          : theme.borderHex,
                                        color: selected ? '#FFFFFF' : theme.primaryTextHex,
                                      }}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {displayItems.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center space-y-3">
                    <p
                      className="text-xl font-bold"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      No matching products found
                    </p>
                    <p className="text-xs max-w-xs" style={{ color: theme.mutedTextHex }}>
                      Try adjusting your search query or clearing the Men/Women or Ownership filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        resetStoreFilters();
                        setActiveSubGroupFilter('All');
                      }}
                      className="px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider text-white cursor-pointer"
                      style={{ backgroundColor: theme.darkButtonHex }}
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : shopBrowseView === 'grid' || !activeItem ? (
                  /* --------------------------------------------------------- */
                  /* MODE 1: VISUAL CATALOG GRID (BROWSE AT A GLANCE)          */
                  /* --------------------------------------------------------- */
                  <div className="flex-1 min-h-0 overflow-y-auto pt-3 pr-1 pb-1">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 content-start">
                      {displayItems.slice(0, visibleStripCount).map((item) => {
                        const itemOwned = isStoreItemOwned(item);
                        const itemCurrency = storeItemCurrency(item);
                        const itemUnitPrice =
                          itemCurrency === 'CERCOIN'
                            ? Math.max(0, item.basePriceCercoin ?? 0)
                            : Math.max(0, item.basePriceRespite ?? 0);
                        const priceText =
                          itemUnitPrice === 0
                            ? 'FREE WEAR'
                            : `${itemUnitPrice.toLocaleString()} ${itemCurrency === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedItemId(item.id);
                              setQuantity(1);
                              setShopBrowseView('detail');
                            }}
                            className="group relative rounded-2xl border bg-white overflow-hidden flex flex-col text-left transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(35,24,18,0.09)] cursor-pointer focus-visible:outline-none focus-visible:ring-2"
                            style={{
                              borderColor: theme.borderHex,
                            }}
                          >
                            {/* Large Visual Product Stage */}
                            <div
                              className="relative w-full aspect-[4/3] overflow-hidden shrink-0"
                              style={{ backgroundColor: theme.stageBgHex }}
                            >
                              <CatalogItemThumbnail
                                item={item}
                                fallbackPrimaryHex={theme.accentHex}
                                fallbackSecondaryHex={theme.darkButtonHex}
                                fallbackAccentHex={theme.accentHex}
                                sizeClass="w-full h-full"
                                variant="card"
                                stageBgHex={theme.stageBgHex}
                              />
                              {itemOwned && (
                                <span
                                  className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#16A34A] text-white text-[9.5px] font-extrabold tracking-wide uppercase flex items-center gap-1 shadow-sm pointer-events-none"
                                  title="Owned"
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3.2]" aria-hidden="true" />
                                  <span>Owned</span>
                                </span>
                              )}
                            </div>

                            {/* Readable Title & Price Footer */}
                            <div className="p-3 flex flex-col flex-1 justify-between gap-2 min-w-0">
                              <div className="min-w-0">
                                <p
                                  className="text-[10px] font-semibold tracking-wide truncate"
                                  style={{ color: theme.mutedTextHex }}
                                >
                                  {item.subGroupLabel || item.categoryLabel}
                                </p>
                                <h3
                                  className="mt-0.5 text-[13.5px] font-bold leading-snug line-clamp-2 min-h-[36px]"
                                  style={{ color: theme.primaryTextHex }}
                                >
                                  {item.title}
                                </h3>
                              </div>

                              <div
                                className="flex items-center justify-between gap-1.5 pt-2 border-t"
                                style={{ borderColor: theme.borderHex }}
                              >
                                <span
                                  className="text-[12.5px] font-extrabold tabular-nums truncate"
                                  style={{
                                    color: itemUnitPrice === 0 ? '#16A34A' : theme.accentHex,
                                  }}
                                >
                                  {priceText}
                                </span>
                                <span
                                  className="text-[10.5px] font-bold opacity-60 group-hover:opacity-100 transition-opacity whitespace-nowrap shrink-0"
                                  style={{ color: theme.mutedTextHex }}
                                >
                                  3D →
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {displayItems.length > visibleStripCount && (
                      <div className="mt-4 flex justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setVisibleStripCount((c) => c + 48);
                          }}
                          className="px-5 py-2.5 rounded-full border bg-white hover:bg-[#FAF6F0] text-xs font-bold transition-colors cursor-pointer"
                          style={{
                            borderColor: theme.borderHex,
                            color: theme.accentHex,
                          }}
                        >
                          Load more ({displayItems.length - visibleStripCount} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* --------------------------------------------------------- */
                  /* MODE 2: SPACIOUS 3D PRODUCT DETAIL VIEW + QUICK CHOICE    */
                  /* --------------------------------------------------------- */
                  <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 pt-2.5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch flex-1 min-h-0">
                      {/* Left: Interactive 3D Product Turntable Stage */}
                      <div className="md:col-span-5 flex flex-col relative min-h-[245px] h-full">
                        {is3dStageMounted ? (
                          <ShopProduct3DTurntable
                            archetype={activeItem.archetype3d}
                            primaryHex={activeColor?.primaryHex ?? theme.accentHex}
                            secondaryHex={activeColor?.secondaryHex ?? theme.darkButtonHex}
                            accentHex={activeColor?.accentHex ?? theme.accentHex}
                            stageBgHex={theme.stageBgHex}
                            previewGlbPath={activeItem.previewGlbPath}
                            previewFurnitureId={activeItem.previewFurnitureId}
                            previewScooterKind={activeItem.previewScooterKind}
                            previewCafeFoodId={activeItem.previewCafeFoodId}
                            previewGiftKind={activeItem.previewGiftKind}
                            previewMotionItemId={
                              activeItem.archetype3d === 'motion_pose'
                                ? (activeItem.linkedInventoryItemId ?? undefined)
                                : undefined
                            }
                            previewImageUrl={effectivePreviewImageUrl}
                            previewThumbFlipY={activeItem.previewThumbFlipY}
                            previewImageAlt={activeItem.title}
                            previewBeautyWardrobeItem={activeBeautyWardrobeItem}
                            canTryOnAvatar={Boolean(activeWardrobeItem && isTryOnSupportedDepartment)}
                            isTryingOnAvatar={isActiveItemTryingOn}
                            onToggleTryOnAvatar={handleToggleTryOnActiveItem}
                          />
                        ) : (
                          <div
                            className="w-full h-full min-h-[245px] rounded-[24px] border flex items-center justify-center"
                            style={{
                              backgroundColor: theme.stageBgHex,
                              borderColor: theme.borderHex,
                            }}
                          >
                            <CatalogItemThumbnail
                              item={activeItem}
                              fallbackPrimaryHex={activeColor?.primaryHex ?? theme.accentHex}
                              fallbackSecondaryHex={activeColor?.secondaryHex ?? theme.darkButtonHex}
                              fallbackAccentHex={activeColor?.accentHex ?? theme.accentHex}
                              sizeClass="w-36 h-36"
                            />
                          </div>
                        )}
                        {isStoreItemOwned(activeItem) && (
                          <div
                            className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#16A34A] text-white text-[10px] font-extrabold tracking-wide uppercase flex items-center gap-1 shadow-sm pointer-events-none"
                            title="Item already owned in your Wardrobe / Bag"
                          >
                            <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                            <span>Owned</span>
                          </div>
                        )}
                      </div>

                      {/* Right: Spacious Product Details, Specs & Purchase Controls */}
                      <div className="md:col-span-7 flex flex-col justify-between gap-2.5 min-w-0 overflow-y-auto no-scrollbar py-0.5">
                        <div className="min-w-0 space-y-1.5">
                          <p
                            className="text-[11px] font-extrabold tracking-[0.16em] uppercase truncate"
                            style={{ color: theme.accentHex }}
                          >
                            {isDistrictHub
                              ? activeItem.categoryLabel
                              : `${activeItem.categoryLabel} · ${(activeColor?.label ?? 'STANDARD').toUpperCase()}`}
                          </p>

                          <h2
                            className="text-2xl sm:text-[28px] font-bold leading-[1.16] line-clamp-2"
                            style={{
                              fontFamily: "'Playfair Display', Georgia, serif",
                              textWrap: 'balance',
                            }}
                          >
                            {activeItem.title}
                          </h2>

                          <div>
                            <p
                              className="text-xl sm:text-2xl font-extrabold tabular-nums"
                              style={{
                                color: activeUnitPrice === 0 ? '#16A34A' : theme.accentHex,
                              }}
                            >
                              {activeUnitPrice === 0
                                ? 'FREE WEAR'
                                : `${activeTotalLinePrice.toLocaleString()} ${activeItemCurrency === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`}
                            </p>
                            {activeUnitPrice > 0 && activeItemCurrency === 'RESPITE' && (
                              <p
                                className="text-[11px] font-semibold tabular-nums mt-0.5"
                                style={{ color: theme.mutedTextHex }}
                              >
                                ≈ ${respiteToUsd(activeTotalLinePrice).toFixed(2)} USD ·{' '}
                                {respiteToSol(activeTotalLinePrice, effectiveSolUsd).toFixed(4)} SOL
                                {' '}· {networkLabel}
                              </p>
                            )}
                          </div>

                          <p
                            className="pt-0.5 text-[13px] leading-relaxed line-clamp-2"
                            style={{ color: theme.mutedTextHex }}
                          >
                            {activeItem.description}
                          </p>
                        </div>

                        {/* District Plaza Hubs: Clean 2x2 Real Product Specs */}
                        {isDistrictHub &&
                          activeItem.previewSpecs &&
                          activeItem.previewSpecs.length > 0 && (
                            <div className="grid grid-cols-2 gap-2">
                              {activeItem.previewSpecs.slice(0, 4).map((spec) => (
                                <div
                                  key={spec.label}
                                  className="rounded-xl border px-3 py-2"
                                  style={{
                                    backgroundColor: '#FFFFFF',
                                    borderColor: theme.borderHex,
                                  }}
                                >
                                  <p
                                    className="text-[10px] font-bold tracking-[0.12em] uppercase"
                                    style={{ color: theme.mutedTextHex }}
                                  >
                                    {spec.label}
                                  </p>
                                  <p className="mt-0.5 text-xs font-bold truncate">{spec.value}</p>
                                </div>
                              ))}
                            </div>
                          )}

                        {/* Real-Time Color Variants (player-owned custom storefronts only) */}
                        {!isDistrictHub && activeItem.colorVariants.length > 1 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold tracking-wider uppercase">
                              <span style={{ color: theme.mutedTextHex }}>COLOR VARIANT: </span>
                              <span>{activeColor?.label}</span>
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeItem.colorVariants.map((variant) => {
                                const isSelected = activeColor?.id === variant.id;
                                return (
                                  <button
                                    key={variant.id}
                                    type="button"
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      setSelectedColorByItemId((prev) => ({
                                        ...prev,
                                        [activeItem.id]: variant.id,
                                      }));
                                    }}
                                    className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer"
                                    style={{
                                      backgroundColor: '#FFFFFF',
                                      borderColor: isSelected
                                        ? theme.primaryTextHex
                                        : theme.borderHex,
                                      boxShadow: isSelected
                                        ? `0 0 0 1.5px ${theme.primaryTextHex}`
                                        : 'none',
                                    }}
                                  >
                                    <span
                                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: variant.primaryHex }}
                                    />
                                    <span>{variant.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Size / Package Spec Tiers (player-owned custom storefronts only) */}
                        {!isDistrictHub && activeItem.optionTiers.length > 1 && (
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {activeItem.optionTiers.map((tier) => {
                              const isSelected = activeTier?.id === tier.id;
                              return (
                                <button
                                  key={tier.id}
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setSelectedTierByItemId((prev) => ({
                                      ...prev,
                                      [activeItem.id]: tier.id,
                                    }));
                                  }}
                                  className="px-2.5 py-2 rounded-xl border text-xs font-bold text-center transition-all cursor-pointer truncate"
                                  style={{
                                    backgroundColor: isSelected
                                      ? theme.darkButtonHex
                                      : '#FFFFFF',
                                    borderColor: isSelected
                                      ? theme.darkButtonHex
                                      : theme.borderHex,
                                    color: isSelected ? '#FFFFFF' : theme.primaryTextHex,
                                  }}
                                  title={tier.label}
                                >
                                  {tier.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Purchase CTA or Owned Confirmation */}
                        {isStoreItemOwned(activeItem) ? (
                          <div
                            className="rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 shrink-0"
                            style={{
                              backgroundColor: '#F0FDF4',
                              borderColor: '#BBF7D0',
                              color: '#15803D',
                            }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Check className="w-4 h-4 stroke-[2.8] shrink-0" aria-hidden="true" />
                              <span className="text-xs font-bold truncate">
                                Already owned in your collection
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setShopBrowseView('grid');
                              }}
                              className="text-[11px] font-bold underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80"
                            >
                              All items
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              disabled={activeItem.escrowStockCount <= 0}
                              onClick={handleAddToBag}
                              className="flex-1 min-w-[150px] py-2.5 px-4 rounded-full text-xs font-extrabold tracking-wider uppercase text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
                              style={{
                                backgroundColor: isActiveItemInBag ? '#16A34A' : theme.accentHex,
                              }}
                            >
                              {isActiveItemInBag ? (
                                <>
                                  <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                                  <span>ADDED</span>
                                </>
                              ) : (
                                <span>+ ADD TO BAG</span>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={activeItem.escrowStockCount <= 0}
                              onClick={() => {
                                soundEngine.playUiClick();
                                const settlement =
                                  activeItemCurrency === 'RESPITE'
                                    ? computeAtomicSaleSettlement(totalLinePriceRespite)
                                    : null;
                                setPendingConfirmPurchase({
                                  title: activeItem.title,
                                  subtitle: `${activeColor?.label ?? 'Standard'} · ${activeTier?.label ?? 'Standard'}${quantity > 1 ? ` · Qty ${quantity}` : ''}`,
                                  itemCategory: activeItem.categoryLabel,
                                  equipItemId: activeItem.linkedInventoryItemId || activeItem.id,
                                  receiptItems: [
                                    {
                                      itemId: activeItem.linkedInventoryItemId || activeItem.id,
                                      name: activeItem.title,
                                      category: activeItem.categoryLabel,
                                      variant: `${activeColor?.label ?? 'Standard'} · ${activeTier?.label ?? 'Standard'}`,
                                      quantity,
                                      unitPrice: activeUnitPrice,
                                      subtotal: activeTotalLinePrice,
                                      thumbnailUrl: activeItem.previewImageUrl,
                                    },
                                  ],
                                  totalLabel: `${activeTotalLinePrice.toLocaleString()} ${activeItemCurrency === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`,
                                  requiredRespite:
                                    activeItemCurrency === 'RESPITE'
                                      ? (settlement?.grossRespite ?? totalLinePriceRespite)
                                      : 0,
                                  requiredCercoin:
                                    activeItemCurrency === 'CERCOIN' ? totalLinePriceCercoin : 0,
                                  ownerSettledRespite: settlement?.ownerSettledRespite,
                                  cityFeeRespite: settlement?.cityFeeRespite,
                                  onConfirm: handleInstantAtomicBuySingle,
                                });
                              }}
                              className="py-2.5 px-5 rounded-full text-xs font-extrabold tracking-wider uppercase text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-40"
                              style={{ backgroundColor: theme.darkButtonHex }}
                              title="Buy now"
                            >
                              BUY NOW
                            </button>
                          </div>
                        )}

                        {/* Optional External Promotional / Marketplace Link */}
                        {!isDistrictHub && activeExternalUrl && (() => {
                          let safeExternalHref: string | null = null;
                          try {
                            const parsed = new URL(activeExternalUrl, window.location.origin);
                            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                              safeExternalHref = parsed.href;
                            }
                          } catch {
                            safeExternalHref = null;
                          }
                          if (!safeExternalHref) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-2.5">
                              <a
                                href={safeExternalHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => soundEngine.playUiClick()}
                                className="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold tracking-wider uppercase text-white inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
                                style={{ backgroundColor: theme.externalBadgeHex }}
                              >
                                <span>{activeExternalLabel}</span>
                                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                              <span
                                className="text-[11px] font-medium tabular-nums"
                                style={{ color: theme.mutedTextHex }}
                              >
                                ({activeTotalLinePrice} {activeItemCurrency} · {activeTier?.label})
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Bottom Quick Choice Strip (Horizontal Cards — Unclipped, Instant Switch) */}
                    {displayItems.length > 1 && (
                      <div
                        className="pt-2.5 border-t shrink-0"
                        style={{ borderColor: theme.borderHex }}
                      >
                        <div
                          ref={quickChoiceStripRef}
                          className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-0.5 py-1"
                        >
                          {displayItems.slice(0, visibleStripCount).map((item) => {
                            const isSelected = item.id === activeItem.id;
                            const itemOwned = isStoreItemOwned(item);
                            const itemCurrency = storeItemCurrency(item);
                            const itemUnitPrice =
                              itemCurrency === 'CERCOIN'
                                ? Math.max(0, item.basePriceCercoin ?? 0)
                                : Math.max(0, item.basePriceRespite ?? 0);
                            const priceLabel =
                              itemUnitPrice === 0
                                ? 'FREE WEAR'
                                : `${itemUnitPrice.toLocaleString()} ${itemCurrency === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`;

                            return (
                              <button
                                key={item.id}
                                type="button"
                                data-quick-choice-active={isSelected ? 'true' : undefined}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setSelectedItemId(item.id);
                                  setQuantity(1);
                                }}
                                className={`relative shrink-0 w-[176px] h-[64px] rounded-2xl p-1.5 flex items-center gap-2.5 text-left transition-[transform,box-shadow,border-color,background-color] duration-150 cursor-pointer ${
                                  isSelected
                                    ? 'border-2 shadow-[0_4px_14px_rgba(35,24,18,0.09)]'
                                    : 'border hover:bg-white'
                                }`}
                                style={{
                                  backgroundColor: isSelected ? '#FFFFFF' : theme.cardBgHex,
                                  borderColor: isSelected
                                    ? theme.activeNavPillHex
                                    : theme.borderHex,
                                }}
                              >
                                <div className="relative w-12 h-12 shrink-0">
                                  <CatalogItemThumbnail
                                    item={item}
                                    fallbackPrimaryHex={theme.accentHex}
                                    fallbackSecondaryHex={theme.darkButtonHex}
                                    fallbackAccentHex={theme.accentHex}
                                    sizeClass="w-12 h-12"
                                    stageBgHex={theme.stageBgHex}
                                  />
                                  {itemOwned && (
                                    <span
                                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shadow-sm"
                                      title="Owned"
                                    >
                                      <Check className="w-2.5 h-2.5 stroke-[3.2]" aria-hidden="true" />
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1 pr-1">
                                  <p
                                    className="text-[11.5px] font-bold leading-tight truncate"
                                    style={{ color: theme.primaryTextHex }}
                                  >
                                    {item.title}
                                  </p>
                                  <p
                                    className="mt-1 text-[10.5px] font-extrabold tabular-nums truncate"
                                    style={{
                                      color: itemUnitPrice === 0 ? '#16A34A' : theme.accentHex,
                                    }}
                                  >
                                    {priceLabel}
                                  </p>
                                </div>
                              </button>
                            );
                          })}

                          {displayItems.length > visibleStripCount && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setVisibleStripCount((c) => c + 48);
                              }}
                              className="shrink-0 h-[64px] px-4 rounded-2xl border border-dashed bg-white/60 hover:bg-white flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
                              style={{
                                borderColor: theme.borderHex,
                                color: theme.accentHex,
                              }}
                            >
                              <span className="text-[11px] font-extrabold whitespace-nowrap">
                                +{displayItems.length - visibleStripCount} more
                              </span>
                              <span
                                className="text-[10px] font-semibold mt-0.5 whitespace-nowrap"
                                style={{ color: theme.mutedTextHex }}
                              >
                                Load next 48
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                </>
                )}
              </div>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* VIEW 2B: ATELIER DROP (EDITORIAL COLLECTOR SHOWCASE & MINT)     */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'atelier_drop' && isDistrictHub && activeAtelierDropEntry && (() => {
            const dropItem = activeAtelierDropEntry.catalogItem;
            const dropColor = dropItem.colorVariants[0];
            const dropOwned = isStoreItemOwned(dropItem);
            const isDropEnded = atelierDropCountdown.status === 'ended';
            const isUnlimitedEdition = activeAtelierDropEntry.isUnlimited;
            const isSoldOut =
              !isUnlimitedEdition && (activeAtelierDropEntry.remainingMint ?? 0) <= 0;
            const mintedCount = Math.max(
              activeAtelierDropEntry.mintedCount + (atelierDropMintedCounts[dropItem.id] ?? 0),
              dropOwned ? 1 : 0,
            );
            const windowSpanMs = Math.max(
              1,
              atelierDropWindow.endsAtMs - atelierDropWindow.startsAtMs,
            );
            const windowElapsedPct = Math.min(
              100,
              Math.max(
                4,
                Math.round(
                  ((atelierDropNowMs - atelierDropWindow.startsAtMs) / windowSpanMs) * 100,
                ),
              ),
            );
            const mintProgressPct = isUnlimitedEdition
              ? isDropEnded
                ? 100
                : windowElapsedPct
              : Math.min(
                  100,
                  Math.max(
                    0,
                    Math.round((mintedCount / Math.max(1, activeAtelierDropEntry.editionCap ?? 1)) * 100),
                  ),
                );
            const slotIndex = Math.max(
              0,
              atelierDropShowcaseItems.findIndex((e) => e.slotId === activeAtelierDropEntry.slotId),
            );
            const canPreviewOnAvatar = Boolean(atelierDropAvatarPreview);
            const showAvatarRunway = canPreviewOnAvatar && atelierDropStageMode === 'avatar';
            const curatorName = isCentralPlazaHub ? 'Nadia' : 'Hana';
            const hubBackLabel = isCentralPlazaHub
              ? '← Back to Central Plaza'
              : '← Back to West Plaza';
            const isOwnedWearable = dropOwned && canPreviewOnAvatar;

            return (
              <div className="h-full min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
                {/* Left 5-Col Focal Stage: Full-Height 3D Avatar Runway or 3D Collector Turntable */}
                <div className="lg:col-span-5 h-full min-h-0 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActiveTab('home');
                      }}
                      className="text-xs font-semibold tracking-wide hover:underline cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
                      style={{ color: theme.mutedTextHex }}
                    >
                      {hubBackLabel}
                    </button>

                    {canPreviewOnAvatar && (
                      <div
                        className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                        style={{
                          backgroundColor: theme.cardBgHex,
                          borderColor: theme.borderHex,
                        }}
                        role="group"
                        aria-label="Preview view mode"
                      >
                        {(
                          [
                            { id: 'avatar', label: 'On Avatar' },
                            { id: 'object', label: 'Item View' },
                          ] as const
                        ).map((mode) => {
                          const active = atelierDropStageMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setAtelierDropStageMode(mode.id);
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              style={{
                                backgroundColor: active ? theme.darkButtonHex : 'transparent',
                                color: active ? '#FFFFFF' : theme.mutedTextHex,
                              }}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div
                    className="relative flex-1 min-h-[340px] rounded-[24px] overflow-hidden border"
                    style={{
                      backgroundColor: theme.stageBgHex,
                      borderColor: theme.borderHex,
                    }}
                  >
                    {showAvatarRunway && atelierDropAvatarPreview ? (
                      <div className="relative w-full h-full">
                        <StorefrontAvatarTryOnStage
                          gender={atelierDropAvatarPreview.gender}
                          draft={atelierDropAvatarPreview.draft}
                          cameraFocus={atelierDropAvatarPreview.cameraFocus}
                          canToggleGender={atelierDropAvatarPreview.canToggleGender}
                          onToggleGender={(nextGender) => {
                            soundEngine.playUiClick();
                            setAtelierDropPreviewGender(nextGender);
                          }}
                          stageBgHex={theme.stageBgHex}
                          cardBgHex={theme.cardBgHex}
                          borderHex="transparent"
                          accentHex={theme.activeNavPillHex}
                          primaryTextHex={theme.primaryTextHex}
                          mutedTextHex={theme.mutedTextHex}
                          triedOnItems={[]}
                          onRemoveTriedOnItem={() => {}}
                          onReturnToBuilding={() => {}}
                          hideCloseButton
                        />
                        <p
                          className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] font-medium tracking-wide pointer-events-none select-none whitespace-nowrap"
                          style={{ color: theme.mutedTextHex }}
                        >
                          ‹ drag to rotate ›
                        </p>
                      </div>
                    ) : (
                      <ShopProduct3DTurntable
                        archetype={dropItem.archetype3d}
                        primaryHex={dropColor?.primaryHex ?? theme.accentHex}
                        secondaryHex={dropColor?.secondaryHex ?? theme.darkButtonHex}
                        accentHex={dropColor?.accentHex ?? theme.accentHex}
                        stageBgHex={theme.stageBgHex}
                        previewGlbPath={dropItem.previewGlbPath}
                        previewFurnitureId={dropItem.previewFurnitureId}
                        previewScooterKind={dropItem.previewScooterKind}
                        previewCafeFoodId={dropItem.previewCafeFoodId}
                        previewGiftKind={dropItem.previewGiftKind}
                        previewMotionItemId={
                          dropItem.archetype3d === 'motion_pose'
                            ? (dropItem.linkedInventoryItemId ?? undefined)
                            : undefined
                        }
                        previewImageUrl={dropItem.previewImageUrl}
                        previewThumbFlipY={dropItem.previewThumbFlipY}
                        previewImageAlt={dropItem.title}
                        previewBeautyWardrobeItem={atelierDropAvatarPreview?.wardrobeItem ?? null}
                        heightClassName="h-full min-h-[340px]"
                      />
                    )}
                  </div>
                </div>

                {/* Right 7-Col Contiguous Collector Mint Module + 6-Edition Strip */}
                <div
                  className="lg:col-span-7 h-full min-h-0 rounded-[28px] border p-5 sm:p-6 flex flex-col justify-between shadow-[0_12px_36px_rgba(35,24,18,0.05)]"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  {/* Top Editorial Bar: Unboxed Curator Metadata + Single Countdown */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b shrink-0"
                    style={{ borderColor: theme.borderHex }}
                  >
                    <div
                      className="flex items-center gap-2 text-xs font-medium"
                      style={{ color: theme.mutedTextHex }}
                    >
                      <span
                        className="font-semibold"
                        style={{ color: theme.primaryTextHex }}
                      >
                        {activeAtelierDropSpec.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Curated by {curatorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeAtelierDropSpec.tokenStandardBadge}</span>
                    </div>

                    <div className="flex items-center gap-2 text-xs tabular-nums whitespace-nowrap shrink-0">
                      <span style={{ color: theme.mutedTextHex }}>
                        {isDropEnded ? 'Drop status' : 'Closes in'}
                      </span>
                      <span
                        className="font-bold tracking-wide"
                        style={{ color: isDropEnded ? theme.mutedTextHex : theme.primaryTextHex }}
                      >
                        <AtelierDropLiveClock
                          startsAtMs={atelierDropWindow.startsAtMs}
                          endsAtMs={atelierDropWindow.endsAtMs}
                          initialEnded={isDropEnded}
                        />
                      </span>
                    </div>
                  </div>

                  {/* Center Contiguous Edition Details & Mint Progress */}
                  <div className="flex-1 min-h-0 flex flex-col justify-center py-4 space-y-4 overflow-y-auto no-scrollbar">
                    <div className="space-y-2">
                      <div
                        className="flex items-center gap-2 text-xs font-semibold"
                        style={{ color: theme.accentHex }}
                      >
                        <span className="tabular-nums">
                          {isUnlimitedEdition
                            ? `Open Edition ${String(slotIndex + 1).padStart(2, '0')} of ${String(atelierDropShowcaseItems.length).padStart(2, '0')}`
                            : `Edition ${String(slotIndex + 1).padStart(2, '0')} of ${activeAtelierDropEntry.editionCap}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeAtelierDropEntry.rarity}</span>
                      </div>

                      <h1
                        className="text-2xl sm:text-[34px] font-bold leading-[1.12] text-balance"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {dropItem.title}
                      </h1>

                      <div className="flex flex-wrap items-baseline gap-3 pt-0.5">
                        <span
                          className="text-xl sm:text-2xl font-extrabold tabular-nums"
                          style={{ color: theme.primaryTextHex }}
                        >
                          {storeItemPriceLabel(dropItem)}
                        </span>
                        {storeItemCurrency(dropItem) === 'RESPITE' && storeItemUnitPrice(dropItem) > 0 && (
                          <span
                            className="text-xs font-semibold tabular-nums"
                            style={{ color: theme.mutedTextHex }}
                          >
                            ≈ ${respiteToUsd(storeItemUnitPrice(dropItem)).toFixed(2)} USD ·{' '}
                            {respiteToSol(storeItemUnitPrice(dropItem), effectiveSolUsd).toFixed(4)} SOL
                          </span>
                        )}

                        {dropOwned && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
                            <span>Owned · In your collection</span>
                          </span>
                        )}
                      </div>

                      <p
                        className="text-[13px] leading-relaxed max-w-[58ch] pt-0.5"
                        style={{ color: theme.mutedTextHex }}
                      >
                        {dropItem.description}
                      </p>
                    </div>

                    {/* Mint Status & Open Edition Counter */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold" style={{ color: theme.primaryTextHex }}>
                          {isUnlimitedEdition
                            ? `${mintedCount.toLocaleString()} minted`
                            : `${mintedCount} / ${activeAtelierDropEntry.editionCap} minted`}
                        </span>
                        <span
                          className="font-semibold"
                          style={{
                            color:
                              isDropEnded || isSoldOut ? theme.mutedTextHex : theme.accentHex,
                          }}
                        >
                          {isDropEnded
                            ? 'Mint closed'
                            : isUnlimitedEdition
                              ? 'Unlimited · 30d Open Edition'
                              : isSoldOut
                                ? 'Sold out'
                                : `${activeAtelierDropEntry.remainingMint} remaining`}
                        </span>
                      </div>
                      <div
                        className="w-full h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: theme.stageBgHex }}
                      >
                        <div
                          className="h-full rounded-full transition-transform duration-300 origin-left"
                          style={{
                            width: `${mintProgressPct}%`,
                            backgroundColor: theme.activeNavPillHex,
                          }}
                        />
                      </div>
                    </div>

                    {/* Clean 3-Column Hairline Spec Row (No Nested Cards) */}
                    <div
                      className="grid grid-cols-3 border-y py-3 divide-x"
                      style={{
                        borderColor: theme.borderHex,
                      }}
                    >
                      {(
                        [
                          { label: 'Collection', value: activeAtelierDropEntry.dropEventLabel },
                          { label: 'Standard', value: activeAtelierDropEntry.tokenStandardLabel },
                          { label: 'Delivery', value: activeAtelierDropEntry.avatarDeliveryLabel },
                        ] as const
                      ).map((spec, idx) => (
                        <div
                          key={spec.label}
                          className={idx === 0 ? 'pr-3 min-w-0' : idx === 1 ? 'px-3 min-w-0' : 'pl-3 min-w-0'}
                          style={{ borderColor: theme.borderHex }}
                        >
                          <p className="text-[11px] font-medium" style={{ color: theme.mutedTextHex }}>
                            {spec.label}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold truncate">{spec.value}</p>
                        </div>
                      ))}
                    </div>

                    {/* Single Focused Primary Action */}
                    <div className="pt-1">
                      {isOwnedWearable ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            showToast(
                              `${dropItem.title} is already owned — equip it anytime from your Wardrobe Studio.`,
                            );
                          }}
                          className="w-full py-3 px-6 rounded-xl border text-xs font-bold tracking-wide transition-opacity hover:opacity-90 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                          style={{
                            backgroundColor: '#ECFDF5',
                            borderColor: '#A7F3D0',
                            color: '#15803D',
                          }}
                        >
                          <Check className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
                          <span>Owned · Ready in Wardrobe</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isDropEnded || isSoldOut}
                          onClick={() => {
                            soundEngine.playUiClick();
                            const dropCurrency = storeItemCurrency(dropItem);
                            const dropTier = dropItem.optionTiers[0];
                            const dropColor = dropItem.colorVariants[0];
                            const dropPrice = storeItemUnitPrice(dropItem, dropTier);
                            const dropSettlement =
                              dropCurrency === 'RESPITE'
                                ? computeAtomicSaleSettlement(dropPrice)
                                : null;
                            setPendingConfirmPurchase({
                              title: dropItem.title,
                              subtitle: `${dropColor?.label ?? 'Standard'} · ${dropTier?.label ?? 'Limited Edition'}`,
                              itemCategory: dropItem.categoryLabel,
                              equipItemId: dropItem.linkedInventoryItemId || dropItem.id,
                              receiptItems: [
                                {
                                  itemId: dropItem.linkedInventoryItemId || dropItem.id,
                                  name: dropItem.title,
                                  category: dropItem.categoryLabel,
                                  variant: `${dropColor?.label ?? 'Standard'} · ${dropTier?.label ?? 'Limited Edition'}`,
                                  quantity: 1,
                                  unitPrice: dropPrice,
                                  subtotal: dropPrice,
                                  thumbnailUrl: dropItem.previewImageUrl,
                                },
                              ],
                              totalLabel: `${dropPrice.toLocaleString()} ${dropCurrency === 'CERCOIN' ? 'CerCoins' : 'RESPITE'}`,
                              requiredRespite:
                                dropCurrency === 'RESPITE'
                                  ? (dropSettlement?.grossRespite ?? dropPrice)
                                  : 0,
                              requiredCercoin: dropCurrency === 'CERCOIN' ? dropPrice : 0,
                              ownerSettledRespite: dropSettlement?.ownerSettledRespite,
                              cityFeeRespite: dropSettlement?.cityFeeRespite,
                              onConfirm: (paymentOptions) =>
                                handleInstantBuyDropItem(dropItem, paymentOptions),
                            });
                          }}
                          className="w-full py-3 px-6 rounded-xl text-xs font-bold tracking-wide text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap tabular-nums"
                          style={{ backgroundColor: theme.darkButtonHex }}
                        >
                          {isDropEnded
                            ? 'Drop Window Ended'
                            : isSoldOut
                              ? 'Sold Out'
                              : `Mint Edition · ${storeItemPriceLabel(dropItem)}`}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom 6-Edition Selector Strip */}
                  <div
                    className="pt-3.5 border-t shrink-0"
                    style={{ borderColor: theme.borderHex }}
                  >
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {atelierDropShowcaseItems.map((entry) => {
                        const isSelected = entry.slotId === activeAtelierDropEntry.slotId;
                        const entryOwned = isStoreItemOwned(entry.catalogItem);
                        const shortTitle = formatCompactAtelierTitle(entry.catalogItem.title);
                        return (
                          <button
                            key={entry.slotId}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedAtelierDropSlotId(entry.slotId);
                            }}
                            title={entry.catalogItem.title}
                            className="relative rounded-xl border p-2 flex flex-col items-center text-center transition-all cursor-pointer hover:-translate-y-0.5"
                            style={{
                              backgroundColor: isSelected ? '#FFFFFF' : theme.stageBgHex,
                              borderColor: isSelected ? theme.darkButtonHex : theme.borderHex,
                              borderWidth: isSelected ? '1.5px' : '1px',
                            }}
                          >
                            {entryOwned && (
                              <span
                                className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center z-10"
                                title="Owned"
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                              </span>
                            )}
                            <CatalogItemThumbnail
                              item={entry.catalogItem}
                              fallbackPrimaryHex={theme.accentHex}
                              fallbackSecondaryHex={theme.darkButtonHex}
                              fallbackAccentHex={theme.accentHex}
                              sizeClass="w-11 h-11"
                            />
                            <span className="mt-1.5 text-[11px] font-semibold truncate w-full leading-tight">
                              {shortTitle}
                            </span>
                            <span
                              className="mt-0.5 text-[10px] font-medium tabular-nums whitespace-nowrap"
                              style={{ color: isSelected ? theme.accentHex : theme.mutedTextHex }}
                            >
                              {entry.catalogItem.basePriceRespite} R ·{' '}
                              {entry.isUnlimited ? 'Open' : `${entry.remainingMint} left`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* --------------------------------------------------------------- */}
          {/* --------------------------------------------------------------- */}
          {/* VIEW 3: CATALOG (FULL COLLECTION GRID OR IN DEVELOPMENT SLOTS)  */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'catalog' && (
            !isDistrictHub ? (
              <div className="space-y-5 py-2">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p
                      className="text-[11px] font-extrabold tracking-[0.18em] uppercase"
                      style={{ color: theme.accentHex }}
                    >
                      {displayBrandName} · IN DEVELOPMENT
                    </p>
                    <h1
                      className="text-3xl sm:text-4xl font-bold"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      Storefront Showcase Slots
                    </h1>
                  </div>
                  <div className="flex items-center gap-2">
                    {!canAccessManage ? (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold"
                        style={{ borderColor: theme.borderHex, color: theme.mutedTextHex }}
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Only</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveTab('manage');
                        }}
                        className="px-4 py-2 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit Store &amp; Banner →</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((slotIdx) => (
                    <div
                      key={`catalog-indev-slot-${slotIdx}`}
                      data-in-dev-product-card="true"
                      className="rounded-[24px] border border-dashed p-5 flex flex-col justify-between space-y-4 shadow-[0_8px_24px_rgba(35,24,18,0.03)]"
                      style={{
                        backgroundColor: theme.cardBgHex,
                        borderColor: theme.borderHex,
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className="text-[10px] font-extrabold tracking-[0.16em] uppercase"
                            style={{ color: theme.accentHex }}
                          >
                            {slotIdx <= 3 ? `SHOWCASE SLOT #${slotIdx}` : `OPEN STALL #${slotIdx - 3}`}
                          </span>
                          <h3
                            className="text-xl font-bold"
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            In Development
                          </h3>
                        </div>
                        <div
                          className="w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: '#FFFFFF',
                            borderColor: theme.borderHex,
                            color: theme.accentHex,
                          }}
                        >
                          {slotIdx <= 3 ? (
                            <Package className="w-5 h-5" aria-hidden="true" />
                          ) : (
                            <Store className="w-5 h-5" aria-hidden="true" />
                          )}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed" style={{ color: theme.mutedTextHex }}>
                        {slotIdx <= 3
                          ? 'Owner Atelier Drop minted display slot is currently in development.'
                          : 'Consignment stall slot for other players is currently in development.'}
                      </p>

                      <div
                        className="flex items-center justify-between pt-2 border-t text-[11px] font-bold"
                        style={{ borderColor: theme.borderHex, color: theme.mutedTextHex }}
                      >
                        <span>Status: In Development</span>
                        <span>Coming Soon</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
            <div className="space-y-4 py-2">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p
                    className="text-[11px] font-extrabold tracking-[0.18em] uppercase"
                    style={{ color: theme.accentHex }}
                  >
                    {activeDistrictDept.storeTitle} · COMPLETE COLLECTION
                  </p>
                  <h1
                    className="text-3xl sm:text-4xl font-bold"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {`${activeDistrictDept.storeTitle} Catalog`}
                  </h1>
                </div>
                <p className="text-xs" style={{ color: theme.mutedTextHex }}>
                  Select any item to inspect in 3D or buy instantly.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayItems.slice(0, visibleStripCount).map((item) => {
                  const itemOwned = isStoreItemOwned(item);
                  return (
                    <div
                      key={item.id}
                      className="relative rounded-[24px] border p-5 flex flex-col justify-between space-y-4 shadow-[0_8px_24px_rgba(35,24,18,0.04)]"
                      style={{
                        backgroundColor: theme.cardBgHex,
                        borderColor: theme.borderHex,
                      }}
                    >
                      {itemOwned && (
                        <span
                          className="absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center shadow-sm"
                          title="Owned"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                      <div className="flex items-start justify-between gap-3 pr-6">
                        <div className="space-y-1">
                          <span
                            className="text-[10px] font-extrabold tracking-[0.16em] uppercase"
                            style={{ color: theme.accentHex }}
                          >
                            {item.categoryLabel}
                          </span>
                          <h3
                            className="text-xl font-bold"
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            {item.title}
                          </h3>
                          <p
                            className="text-base font-extrabold tabular-nums"
                            style={{ color: storeItemUnitPrice(item) === 0 ? '#16A34A' : theme.accentHex }}
                          >
                            {storeItemUnitPrice(item) === 0
                              ? 'FREE WEAR'
                              : storeItemPriceLabel(item)}
                          </p>
                        </div>
                        <CatalogItemThumbnail
                          item={item}
                          fallbackPrimaryHex={theme.accentHex}
                          fallbackSecondaryHex={theme.darkButtonHex}
                          fallbackAccentHex={theme.accentHex}
                          sizeClass="w-16 h-16"
                        />
                      </div>

                      <p
                        className="text-xs leading-relaxed line-clamp-2"
                        style={{ color: theme.mutedTextHex }}
                      >
                        {item.description}
                      </p>

                      <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: theme.borderHex }}>
                        <span className="text-[11px] font-semibold" style={{ color: itemOwned ? '#16A34A' : theme.mutedTextHex }}>
                          {itemOwned ? '✓ Owned in Wardrobe' : `Stock: ${item.escrowStockCount}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenProductInShop(item.id)}
                          className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                          style={{ backgroundColor: theme.darkButtonHex }}
                        >
                          Inspect &amp; Order →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {displayItems.length > visibleStripCount && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setVisibleStripCount((c) => c + 48);
                    }}
                    className="px-5 py-2.5 rounded-full border text-xs font-bold cursor-pointer hover:bg-white transition-colors"
                    style={{ borderColor: theme.borderHex, color: theme.primaryTextHex }}
                  >
                    Load more ({displayItems.length - visibleStripCount} remaining)
                  </button>
                </div>
              )}
            </div>
            )
          )}

          {/* --------------------------------------------------------------- */}
          {/* VIEW 4: MY BAG & ATOMIC SETTLEMENT CHECKOUT                     */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'bag' && (
            <div className="max-w-4xl mx-auto py-3 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p
                    className="text-[11px] font-extrabold tracking-[0.18em] uppercase"
                    style={{ color: theme.accentHex }}
                  >
                    DIRECT WALLET ESCROW CHECKOUT
                  </p>
                  <h1
                    className="text-3xl font-bold"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    My Shopping Bag ({totalBagCount})
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('shop')}
                  className="text-xs font-bold underline cursor-pointer"
                  style={{ color: theme.accentHex }}
                >
                  ← Continue Shopping
                </button>
              </div>

              {detailedBagLines.length === 0 ? (
                <div
                  className="rounded-[26px] border p-10 text-center space-y-3"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <ShoppingBag className="w-10 h-10 mx-auto opacity-45" />
                  <h3 className="text-lg font-bold">Your bag is currently empty</h3>
                  <p className="text-xs max-w-md mx-auto" style={{ color: theme.mutedTextHex }}>
                    Explore the storefront collection, customize colors and options in 3D, and add items to your bag for instant checkout.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shop')}
                    className="px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: theme.accentHex }}
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-3">
                    {detailedBagLines.map((line) => {
                      const col = line.item.colorVariants[0];
                      return (
                        <div
                          key={line.key}
                          className="rounded-2xl border p-4 flex items-center justify-between gap-4"
                          style={{
                            backgroundColor: theme.cardBgHex,
                            borderColor: theme.borderHex,
                          }}
                        >
                          <div className="flex items-center gap-3.5">
                            <CatalogItemThumbnail
                              item={line.item}
                              fallbackPrimaryHex={col?.primaryHex ?? theme.accentHex}
                              fallbackSecondaryHex={col?.secondaryHex ?? theme.darkButtonHex}
                              fallbackAccentHex={col?.accentHex ?? theme.accentHex}
                              sizeClass="w-14 h-14"
                            />
                            <div>
                              <h4 className="text-sm font-bold">{line.item.title}</h4>
                              <p className="text-xs" style={{ color: theme.mutedTextHex }}>
                                {line.colorLabel} · {line.tierLabel}
                              </p>
                              <p
                                className="mt-1 text-xs font-extrabold tabular-nums"
                                style={{ color: theme.accentHex }}
                              >
                                {line.currency === 'CERCOIN'
                                  ? `${line.unitPriceCercoin} CerCoins × ${line.quantity} = ${line.lineTotalCercoin} CerCoins`
                                  : `${line.unitPriceRespite} RESPITE × ${line.quantity} = ${line.lineTotalRespite} RESPITE`}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setBagItems((prev) => prev.filter((p) => p.key !== line.key));
                            }}
                            className="p-2 rounded-full hover:bg-black/5 text-rose-700 cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Atomic Settlement Breakdown Card */}
                  <div
                    className="lg:col-span-5 rounded-[24px] border p-5 space-y-4"
                    style={{
                      backgroundColor: theme.cardBgHex,
                      borderColor: theme.borderHex,
                    }}
                  >
                    <h3
                      className="text-xl font-bold"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      Order Summary
                    </h3>
                    {(() => {
                      const split = computeAtomicSaleSettlement(bagSubtotalRespite);
                      return (
                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between">
                            <span style={{ color: theme.mutedTextHex }}>Order Subtotal</span>
                            <span className="font-bold tabular-nums">
                              {split.grossRespite} RESPITE
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span style={{ color: theme.mutedTextHex }}>
                              Direct to Store Owner Wallet (97.5%)
                            </span>
                            <span className="font-bold tabular-nums text-emerald-700">
                              {split.ownerSettledRespite} RESPITE
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span style={{ color: theme.mutedTextHex }}>
                              City Commercial Fee (2.5%)
                            </span>
                            <span className="font-semibold tabular-nums">
                              {split.cityFeeRespite} RESPITE
                            </span>
                          </div>
                          <div
                            className="pt-2 border-t flex justify-between text-sm font-extrabold"
                            style={{ borderColor: theme.borderHex }}
                          >
                            <span>Total Settlement</span>
                            <span style={{ color: theme.accentHex }}>
                              {split.grossRespite} RESPITE
                            </span>
                          </div>
                          {bagSubtotalCercoin > 0 && (
                            <div className="pt-2 border-t space-y-2" style={{ borderColor: theme.borderHex }}>
                              <div className="flex justify-between">
                                <span style={{ color: theme.mutedTextHex }}>
                                  Outfits &amp; Style (paid from CerCoins balance)
                                </span>
                                <span className="font-bold tabular-nums">
                                  {bagSubtotalCercoin} CerCoins
                                </span>
                              </div>
                              <div className="flex justify-between text-sm font-extrabold">
                                <span>CerCoins Total</span>
                                <span style={{ color: theme.accentHex }}>
                                  {bagSubtotalCercoin} CerCoins
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <p className="text-[11px] leading-relaxed" style={{ color: theme.mutedTextHex }}>
                      Payment goes directly to {ownerAccountId || 'the store owner'}, and your new items are added to your inventory right away.
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        const settlement =
                          bagSubtotalRespite > 0
                            ? computeAtomicSaleSettlement(bagSubtotalRespite)
                            : null;
                        const totalParts: string[] = [];
                        if (settlement && settlement.grossRespite > 0) {
                          totalParts.push(`${settlement.grossRespite.toLocaleString()} RESPITE`);
                        }
                        if (bagSubtotalCercoin > 0) {
                          totalParts.push(`${bagSubtotalCercoin.toLocaleString()} CerCoins`);
                        }
                        setPendingConfirmPurchase({
                          title:
                            detailedBagLines.length === 1
                              ? detailedBagLines[0].item.title
                              : `My Shopping Bag (${totalBagCount} items)`,
                          subtitle:
                            detailedBagLines.length === 1
                              ? `${detailedBagLines[0].colorLabel} · ${detailedBagLines[0].tierLabel} · Qty ${detailedBagLines[0].quantity}`
                              : `${detailedBagLines.length} items · Express Boutique Checkout`,
                          itemCategory:
                            detailedBagLines.length === 1
                              ? detailedBagLines[0].item.categoryLabel
                              : 'Multi-Item Order',
                          equipItemId:
                            detailedBagLines.length === 1
                              ? detailedBagLines[0].item.linkedInventoryItemId ||
                                detailedBagLines[0].item.id
                              : undefined,
                          receiptItems: detailedBagLines.map((l) => ({
                            itemId: l.item.linkedInventoryItemId || l.item.id,
                            name: l.item.title,
                            category: l.item.categoryLabel,
                            variant: `${l.colorLabel} · ${l.tierLabel}`,
                            quantity: l.quantity,
                            unitPrice:
                              l.currency === 'CERCOIN' ? l.unitPriceCercoin : l.unitPriceRespite,
                            subtotal:
                              l.currency === 'CERCOIN' ? l.lineTotalCercoin : l.lineTotalRespite,
                            thumbnailUrl: l.item.previewImageUrl,
                          })),
                          totalLabel: totalParts.join(' + ') || '0 RESPITE',
                          requiredRespite: settlement?.grossRespite ?? 0,
                          requiredCercoin: bagSubtotalCercoin,
                          ownerSettledRespite: settlement?.ownerSettledRespite,
                          cityFeeRespite: settlement?.cityFeeRespite,
                          onConfirm: handleCheckoutBagAtomic,
                        });
                      }}
                      className="w-full py-3.5 rounded-full text-xs font-extrabold tracking-wider uppercase text-white shadow-md hover:opacity-95 cursor-pointer"
                      style={{ backgroundColor: theme.accentHex }}
                    >
                      Settle &amp; Purchase Now
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* VIEW 5: OWNER CUSTOMIZE STORE & 3D BANNER STUDIO (OWNER ONLY)   */}
          {/* --------------------------------------------------------------- */}
          {activeTab === 'manage' && canAccessManage && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 py-1">
              {/* Left 6-Col: Simple Store Texts & Branding Editor */}
              <div
                className="lg:col-span-6 rounded-[26px] border p-5 space-y-4"
                style={{
                  backgroundColor: theme.cardBgHex,
                  borderColor: theme.borderHex,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p
                      className="text-[10.5px] font-extrabold tracking-[0.16em] uppercase"
                      style={{ color: theme.accentHex }}
                    >
                      OWNER ONLY · AUTO-SAVED
                    </p>
                    <h2
                      className="text-2xl font-bold"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      Store Info &amp; Texts
                    </h2>
                    <p className="mt-0.5 text-xs" style={{ color: theme.mutedTextHex }}>
                      Type directly into any field below. Empty fields automatically use clean defaults.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        handleClearAllStoreTexts();
                      }}
                      className="px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 bg-white hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: theme.borderHex }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
                      <span>Clear All</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateConfig(
                          createDefaultLotStorefrontConfig(lotId, buildingFormId),
                        );
                        showToast('Reset store texts to default settings.');
                      }}
                      className="px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 bg-white hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: theme.borderHex }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Defaults</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                        Store Name
                      </label>
                      <input
                        type="text"
                        maxLength={28}
                        value={getOwnerEditorFieldValue(config.brandName)}
                        placeholder={`e.g. ${defaultLotConfig.brandName}`}
                        onChange={(e) => handleOwnerUpdateTextConfig({ brandName: e.target.value })}
                        className="w-full h-10 px-3.5 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                        style={{ borderColor: theme.borderHex }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                        Category Label
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={getOwnerEditorFieldValue(config.brandCategory)}
                        placeholder="e.g. FASHION & LIFESTYLE"
                        onChange={(e) =>
                          handleOwnerUpdateTextConfig({ brandCategory: e.target.value.toUpperCase() })
                        }
                        className="w-full h-10 px-3.5 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                        style={{ borderColor: theme.borderHex }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                      Welcome Title (up to 3 short lines)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[0, 1, 2].map((lineIdx) => (
                        <input
                          key={`headline-line-${lineIdx}`}
                          type="text"
                          maxLength={18}
                          value={getOwnerEditorFieldValue(config.heroHeadlineLines[lineIdx])}
                          placeholder={`Line ${lineIdx + 1} (e.g. ${defaultLotConfig.heroHeadlineLines[lineIdx] ?? ''})`}
                          onChange={(e) => {
                            const currentLines = isAllDefaultStoreTexts
                              ? ['', '', '']
                              : [
                                  config.heroHeadlineLines[0] ?? '',
                                  config.heroHeadlineLines[1] ?? '',
                                  config.heroHeadlineLines[2] ?? '',
                                ];
                            const next: [string, string, string] = [
                              currentLines[0],
                              currentLines[1],
                              currentLines[2],
                            ];
                            next[lineIdx] = e.target.value;
                            handleOwnerUpdateTextConfig({ heroHeadlineLines: next });
                          }}
                          className="w-full h-10 px-3 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                          style={{ borderColor: theme.borderHex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                        Short Subtitle
                      </label>
                      <input
                        type="text"
                        maxLength={44}
                        value={getOwnerEditorFieldValue(config.heroTagsLine)}
                        placeholder="e.g. OPEN DAILY · CUSTOM GOODS"
                        onChange={(e) =>
                          handleOwnerUpdateTextConfig({ heroTagsLine: e.target.value.toUpperCase() })
                        }
                        className="w-full h-10 px-3.5 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                        style={{ borderColor: theme.borderHex }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                        Bottom Bar Note
                      </label>
                      <input
                        type="text"
                        maxLength={44}
                        value={getOwnerEditorFieldValue(config.footerTagline)}
                        placeholder="e.g. Welcome to our store"
                        onChange={(e) => handleOwnerUpdateTextConfig({ footerTagline: e.target.value })}
                        className="w-full h-10 px-3.5 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                        style={{ borderColor: theme.borderHex }}
                      />
                    </div>
                  </div>

                  {/* Collapsible Optional Section: Status Card & Sticky Note */}
                  <div className="pt-2 border-t" style={{ borderColor: theme.borderHex }}>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowOptionalStoreTextFields((prev) => !prev);
                      }}
                      className="w-full py-1.5 flex items-center justify-between text-xs font-bold cursor-pointer hover:opacity-80"
                      style={{ color: theme.accentHex }}
                    >
                      <span className="flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {showOptionalStoreTextFields
                            ? 'Hide Optional Card & Sticky Note Text'
                            : 'Edit Optional Card & Sticky Note Text'}
                        </span>
                      </span>
                      <span>{showOptionalStoreTextFields ? '−' : '+'}</span>
                    </button>

                    {showOptionalStoreTextFields && (
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                              Status Badge
                            </label>
                            <input
                              type="text"
                              maxLength={24}
                              value={getOwnerEditorFieldValue(config.seasonTag)}
                              placeholder="e.g. IN DEVELOPMENT"
                              onChange={(e) =>
                                handleOwnerUpdateTextConfig({ seasonTag: e.target.value.toUpperCase() })
                              }
                              className="w-full h-10 px-3 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                              style={{ borderColor: theme.borderHex }}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                              Card Title
                            </label>
                            <input
                              type="text"
                              maxLength={34}
                              value={getOwnerEditorFieldValue(config.seasonHeadline)}
                              placeholder="e.g. Storefront In Development"
                              onChange={(e) => handleOwnerUpdateTextConfig({ seasonHeadline: e.target.value })}
                              className="w-full h-10 px-3 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                              style={{ borderColor: theme.borderHex }}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                              Card Subtitle
                            </label>
                            <input
                              type="text"
                              maxLength={48}
                              value={getOwnerEditorFieldValue(config.seasonSubtitle)}
                              placeholder="e.g. NEW ITEMS COMING SOON"
                              onChange={(e) =>
                                handleOwnerUpdateTextConfig({ seasonSubtitle: e.target.value.toUpperCase() })
                              }
                              className="w-full h-10 px-3 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                              style={{ borderColor: theme.borderHex }}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold mb-1.5" style={{ color: theme.primaryTextHex }}>
                            Sticky Note (up to 3 short lines)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {[0, 1, 2].map((noteIdx) => (
                              <input
                                key={`sticky-line-${noteIdx}`}
                                type="text"
                                maxLength={22}
                                value={getOwnerEditorFieldValue(config.stickyNoteLines[noteIdx])}
                                placeholder={`Note ${noteIdx + 1}`}
                                onChange={(e) => {
                                  const currentNotes = isAllDefaultStoreTexts
                                    ? ['', '', '']
                                    : [
                                        config.stickyNoteLines[0] ?? '',
                                        config.stickyNoteLines[1] ?? '',
                                        config.stickyNoteLines[2] ?? '',
                                      ];
                                  const next: [string, string, string] = [
                                    currentNotes[0],
                                    currentNotes[1],
                                    currentNotes[2],
                                  ];
                                  next[noteIdx] = e.target.value;
                                  handleOwnerUpdateTextConfig({ stickyNoteLines: next });
                                }}
                                className="w-full h-10 px-3 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                                style={{ borderColor: theme.borderHex }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right 6-Col: 3D Rooftop Banner Studio + Lease + In-Dev Status */}
              <div className="lg:col-span-6 space-y-4">
                {/* 3D Rooftop Banner Studio */}
                <div
                  className="rounded-[26px] border p-5 space-y-3.5"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p
                        className="text-[10.5px] font-extrabold tracking-[0.16em] uppercase"
                        style={{ color: theme.accentHex }}
                      >
                        3D ROOFTOP BILLBOARD STUDIO
                      </p>
                      <h3
                        className="text-xl font-bold"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        Building Sign &amp; Image Banner
                      </h3>
                    </div>
                    <ImagePlus className="w-5 h-5" style={{ color: theme.accentHex }} aria-hidden="true" />
                  </div>

                  {/* Live Preview matching exact 3D rooftop frame aspect ratio */}
                  <div
                    className="rounded-2xl border overflow-hidden w-full flex items-center justify-center bg-[#111827]"
                    style={{
                      borderColor: theme.borderHex,
                      aspectRatio: `${formSpec.billboard.widthM} / ${formSpec.billboard.heightM}`,
                    }}
                  >
                    {billboardLogoUrl ? (
                      <img
                        src={billboardLogoUrl}
                        alt="3D Rooftop Billboard Preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-fill"
                      />
                    ) : (
                      <div className="text-center px-4 text-white/85 space-y-1">
                        <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-sky-300">
                          {displayBrandCategory}
                        </p>
                        <p className="text-lg font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                          {displayBrandName}
                        </p>
                        <p className="text-[11px] text-white/65">
                          Click &ldquo;Apply Text Banner&rdquo; or upload an image to display your sign on the 3D building in the city.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Theme Pickers + Apply Text Banner */}
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: theme.mutedTextHex }}>
                        Text Banner Color:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {SHOP_BILLBOARD_BANNER_THEMES.map((bTheme) => {
                          const active =
                            (config.bannerTheme ?? (buildingFormId === 'glass_corner_3story' ? 'dark' : 'cream')) ===
                            bTheme.id;
                          return (
                            <button
                              key={bTheme.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                handleApplyGeneratedTextBanner(bTheme.id);
                              }}
                              className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor: active ? bTheme.bgHex : '#FFFFFF',
                                color: active ? bTheme.titleHex : theme.primaryTextHex,
                                borderColor: active ? bTheme.borderHex : theme.borderHex,
                              }}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20"
                                style={{ backgroundColor: bTheme.bgHex }}
                              />
                              <span>{bTheme.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          handleApplyGeneratedTextBanner();
                        }}
                        className="py-2.5 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap shrink-0"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Apply Text Banner to 3D Building</span>
                      </button>

                      <input
                        ref={bannerFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          void handleUploadBannerImageFile(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={isUploadingBannerImage}
                        onClick={() => {
                          soundEngine.playUiClick();
                          bannerFileInputRef.current?.click();
                        }}
                        className="py-2.5 px-3 rounded-xl border bg-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-black/5 disabled:opacity-50 whitespace-nowrap shrink-0"
                        style={{ borderColor: theme.borderHex }}
                      >
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isUploadingBannerImage ? 'Processing...' : 'Upload Image (PNG / JPG)'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Billboard Frame Placement Controls */}
                  {hasEditableImageSource && (
                    <div
                      className="rounded-2xl border p-3.5 space-y-3 text-xs"
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderColor: theme.borderHex,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold" style={{ color: theme.primaryTextHex }}>
                          Billboard Frame Placement Controls
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            scheduleBillboardPlacementChange(
                              {
                                fitMode: DEFAULT_BILLBOARD_IMAGE_PLACEMENT.fitMode,
                                zoom: DEFAULT_BILLBOARD_IMAGE_PLACEMENT.zoom,
                                offsetX: DEFAULT_BILLBOARD_IMAGE_PLACEMENT.offsetX,
                                offsetY: DEFAULT_BILLBOARD_IMAGE_PLACEMENT.offsetY,
                                brightness: DEFAULT_BILLBOARD_IMAGE_PLACEMENT.brightness,
                              },
                              true,
                            );
                          }}
                          className="text-[11px] font-semibold underline cursor-pointer whitespace-nowrap shrink-0"
                          style={{ color: theme.accentHex }}
                        >
                          Reset Position
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/5">
                        {(
                          [
                            { id: 'cover', label: 'Cover (Fill)' },
                            { id: 'stretch', label: 'Stretch Full' },
                            { id: 'contain', label: 'Contain (Fit)' },
                          ] as const
                        ).map((opt) => {
                          const isSelected = bannerFitMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                scheduleBillboardPlacementChange({ fitMode: opt.id }, true);
                              }}
                              className="py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor: isSelected ? theme.darkButtonHex : 'transparent',
                                color: isSelected ? '#FFFFFF' : theme.primaryTextHex,
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                        <label className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span style={{ color: theme.mutedTextHex }}>Image Zoom</span>
                            <span className="font-mono tabular-nums font-semibold">
                              {Math.round(bannerZoom * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={100}
                            max={220}
                            step={5}
                            value={Math.round(bannerZoom * 100)}
                            onChange={(e) =>
                              scheduleBillboardPlacementChange({
                                zoom: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-slate-900 cursor-pointer"
                          />
                        </label>

                        <label className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span style={{ color: theme.mutedTextHex }}>Daylight Brightness</span>
                            <span className="font-mono tabular-nums font-semibold">
                              {Math.round(bannerBrightness * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={85}
                            max={145}
                            step={5}
                            value={Math.round(bannerBrightness * 100)}
                            onChange={(e) =>
                              scheduleBillboardPlacementChange({
                                brightness: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-slate-900 cursor-pointer"
                          />
                        </label>

                        <label className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span style={{ color: theme.mutedTextHex }}>Horizontal Pan</span>
                            <span className="font-mono tabular-nums font-semibold">
                              {Math.round(bannerOffsetX * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-100}
                            max={100}
                            step={5}
                            value={Math.round(bannerOffsetX * 100)}
                            onChange={(e) =>
                              scheduleBillboardPlacementChange({
                                offsetX: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-slate-900 cursor-pointer"
                          />
                        </label>

                        <label className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span style={{ color: theme.mutedTextHex }}>Vertical Pan</span>
                            <span className="font-mono tabular-nums font-semibold">
                              {Math.round(bannerOffsetY * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-100}
                            max={100}
                            step={5}
                            value={Math.round(bannerOffsetY * 100)}
                            onChange={(e) =>
                              scheduleBillboardPlacementChange({
                                offsetY: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-slate-900 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Direct Image URL + Clear */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold" style={{ color: theme.primaryTextHex }}>
                      Or Paste Image URL (https:// or /assets/)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={logoInputUrl.startsWith('data:') ? '' : logoInputUrl}
                        onChange={(e) => setLogoInputUrl(e.target.value)}
                        placeholder={
                          logoInputUrl.startsWith('data:')
                            ? 'Custom uploaded / generated 3D banner active'
                            : 'https://... or /assets/...'
                        }
                        className="flex-1 h-10 px-3.5 py-2 rounded-xl border bg-white text-[13px] leading-normal font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-black/15"
                        style={{ borderColor: theme.borderHex }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          const trimmed = logoInputUrl.trim();
                          delete bannerRawSourceByLotRef.current[lotId];
                          onUpdateBillboardLogo(trimmed || null);
                          setHasEditableImageSource(Boolean(trimmed));
                          showToast(
                            trimmed
                              ? 'Updated 3D rooftop billboard banner.'
                              : 'Cleared custom 3D rooftop billboard banner.',
                          );
                        }}
                        className="h-10 px-4 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                        style={{ backgroundColor: theme.darkButtonHex }}
                      >
                        Apply
                      </button>
                      {billboardLogoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            delete bannerRawSourceByLotRef.current[lotId];
                            setLogoInputUrl('');
                            setHasEditableImageSource(false);
                            onUpdateBillboardLogo(null);
                            showToast('Reset 3D rooftop billboard banner to neutral.');
                          }}
                          className="h-10 px-3.5 rounded-xl border bg-white text-xs font-bold text-rose-700 cursor-pointer hover:bg-rose-50 whitespace-nowrap shrink-0"
                          style={{ borderColor: theme.borderHex }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Lease & Building Lifecycle */}
                <div
                  className="rounded-[24px] border p-4 space-y-2.5"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>{isGracePeriod ? 'Grace Period Ends' : 'Lease Expires'}</span>
                    </span>
                    <span className="font-semibold">{leaseExpiresText}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      data-lot-rental-extend="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onExtendLease();
                      }}
                      className="py-2 px-2 rounded-xl border bg-white text-[11px] font-bold cursor-pointer hover:bg-black/5"
                      style={{ borderColor: theme.borderHex }}
                    >
                      Extend +{termDays}d
                    </button>
                    <button
                      type="button"
                      data-lot-rental-remove-building="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onRemoveBuilding();
                      }}
                      className="py-2 px-2 rounded-xl border bg-amber-50 text-amber-900 border-amber-300 text-[11px] font-bold cursor-pointer hover:bg-amber-100"
                    >
                      Unbuild to Bag
                    </button>
                    <button
                      type="button"
                      data-lot-rental-end="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onEndLease();
                      }}
                      className="py-2 px-2 rounded-xl border bg-rose-50 text-rose-800 border-rose-300 text-[11px] font-bold cursor-pointer hover:bg-rose-100"
                    >
                      End Lease
                    </button>
                  </div>
                </div>

                {/* Storefront Commerce Status (In Development) */}
                <div
                  className="rounded-[24px] border border-dashed p-4 space-y-1.5"
                  style={{
                    backgroundColor: theme.cardBgHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <p
                    className="text-[10.5px] font-extrabold tracking-[0.16em] uppercase"
                    style={{ color: theme.accentHex }}
                  >
                    ATELIER RESALE &amp; OPEN STALLS · IN DEVELOPMENT
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: theme.mutedTextHex }}>
                    Product slots for reselling limited items from Atelier Drop and renting out open consignment stalls to other players are currently in development. Right now, you can customize your 3D building banner and store texts here.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* BOTTOM EDITORIAL FOOTER BAR                                       */}
        {/* ================================================================= */}
        <footer
          className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-6 sm:px-8 py-3 border-t shrink-0"
          style={{
            borderColor: theme.borderHex,
            backgroundColor: isDioramaInteractiveTab ? `${theme.canvasBgHex}EB` : undefined,
          }}
        >
          {/* Left: Store Brand Lockup */}
          <div className="flex items-center gap-2.5">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: theme.accentHex }}
            />
            <p className="text-xs font-extrabold leading-tight">
              {isWestPlazaHub
                ? activeTab === 'atelier_drop'
                  ? activeAtelierDropSpec.footerTitle
                  : activeTab === 'shop'
                    ? activeWestDept.storeTitle
                    : 'West Plaza Commercial Hub'
                : isCentralPlazaHub
                  ? activeTab === 'atelier_drop'
                    ? activeAtelierDropSpec.footerTitle
                    : activeTab === 'shop'
                      ? activeCentralDept.storeTitle
                      : 'Central Plaza Lifestyle Hub'
                  : isBeachfrontHarborHub
                    ? activeTab === 'shop'
                      ? activeHarborDeptData.storeTitle
                      : 'Beachfront Harbor Hub'
                    : displayBrandName}
            </p>
          </div>

          {/* Center: Italic Serif Tagline */}
          <p
            className="hidden md:block text-base italic"
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              color: theme.mutedTextHex,
            }}
          >
            {displayFooterTagline}{' '}
            <span style={{ color: isBeachfrontHarborHub ? '#EA6A47' : theme.accentHex }}>
              {isBeachfrontHarborHub ? '☀' : '♥'}
            </span>
          </p>

          {/* Right Spacer to keep tagline optically balanced */}
          <div className="hidden md:block w-[160px]" aria-hidden="true" />
        </footer>
      </div>

      {/* Unified Express Pay / QR Checkout Modal for Storefront Catalog */}
      {pendingConfirmPurchase && solanaPayStorefrontMode && pendingConfirmPurchase.requiredRespite > 0 && (
        <SolanaPayCheckoutModal
          isOpen={true}
          onClose={() => setSolanaPayStorefrontMode(null)}
          title={`${displayBrandName} · Payment Confirmation`}
          actionLabel={pendingConfirmPurchase.title}
          itemCategory={pendingConfirmPurchase.itemCategory}
          storeLocation={
            isWestPlazaHub
              ? 'West Plaza'
              : isCentralPlazaHub
                ? 'Central Plaza'
                : isBeachfrontHarborHub
                  ? 'Beachfront Harbor'
                  : 'Cerria City'
          }
          serviceFeeRespite={pendingConfirmPurchase.cityFeeRespite ?? 0}
          receiptItems={pendingConfirmPurchase.receiptItems}
          deliveryLabel={`Wardrobe & Inventory · ${accountDisplayName}`}
          badgeNote={`Automatically settled as ${pendingConfirmPurchase.requiredRespite.toLocaleString()} RESPITE`}
          priceRespite={pendingConfirmPurchase.requiredRespite}
          allowRespite={true}
          defaultMode={solanaPayStorefrontMode}
          defaultCurrency={
            solanaPayStorefrontMode === 'qr' || respiteBalance < pendingConfirmPurchase.requiredRespite
              ? 'SOL'
              : 'RESPITE'
          }
          recipientLabel={displayBrandName}
          accountDisplayName={accountDisplayName}
          accountWalletAddress={visitorAccountId}
          walletConnected={walletConnected}
          onConnectWallet={() => {
            setSolanaPayStorefrontMode(null);
            onConnectWallet?.();
          }}
          onEquipNow={
            pendingConfirmPurchase.equipItemId && onEquipPurchasedItem
              ? () => {
                  const idToEquip = pendingConfirmPurchase.equipItemId;
                  setSolanaPayStorefrontMode(null);
                  setPendingConfirmPurchase(null);
                  setConfirmOutcome({ status: 'idle' });
                  if (idToEquip) onEquipPurchasedItem(idToEquip);
                }
              : undefined
          }
          onReceiptCreated={(receipt) => {
            setAccountReceipts(loadOrderReceiptsForAccount(visitorAccountId));
            setConfirmOutcome((prev) => ({ ...prev, orderReceipt: receipt }));
          }}
          respiteBalance={respiteBalance}
          solBalance={solBalance}
          usdcBalance={usdcBalance}
          solUsdPrice={liveSolUsd}
          memoPayload={`shop:${lotId}:${pendingConfirmPurchase.title.slice(0, 24)}`}
          onConfirmDirect={async (selectedCurrency) => {
            const outcome = await pendingConfirmPurchase.onConfirm({
              currency: selectedCurrency,
            });
            if (outcome && outcome.ok === false) {
              return {
                ok: false,
                error: outcome.message || 'Purchase cancelled or failed.',
              };
            }
            setConfirmOutcome({
              status: 'success',
              message:
                outcome?.message ||
                `${pendingConfirmPurchase.title} is now in your Wardrobe & Inventory.`,
              txHash: outcome?.txHash,
              explorerUrl: outcome?.explorerUrl,
              remainingRespite:
                selectedCurrency === 'RESPITE'
                  ? Math.max(0, respiteBalance - pendingConfirmPurchase.requiredRespite)
                  : respiteBalance,
              remainingCercoin: Math.max(0, cercoinBalance - pendingConfirmPurchase.requiredCercoin),
            });
            return {
              ok: true,
              txHash: outcome?.txHash,
              explorerUrl: outcome?.explorerUrl,
            };
          }}
          onQrPaymentConfirmed={async (qr) => {
            const outcome = await pendingConfirmPurchase.onConfirm({
              currency: qr.currency,
              qrReceipt: {
                txHash: qr.txHash,
                explorerUrl: qr.explorerUrl,
                payer: qr.payer,
                reference: qr.reference,
              },
            });
            if (outcome && outcome.ok === false) {
              return {
                ok: false,
                error: outcome.message || 'Delivery failed after payment verification.',
              };
            }
            setConfirmOutcome({
              status: 'success',
              message:
                outcome?.message ||
                `${pendingConfirmPurchase.title} is now in your Wardrobe & Inventory.`,
              txHash: qr.txHash,
              explorerUrl: qr.explorerUrl,
              remainingRespite: respiteBalance,
              remainingCercoin: Math.max(0, cercoinBalance - pendingConfirmPurchase.requiredCercoin),
            });
            return { ok: true, txHash: qr.txHash, explorerUrl: qr.explorerUrl };
          }}
        />
      )}

      {/* Standalone Modern Boutique Receipt Modal */}
      <BoutiqueReceiptModal
        isOpen={Boolean(activeReceiptModal)}
        receipt={activeReceiptModal}
        onClose={() => setActiveReceiptModal(null)}
        onEquipNow={
          activeReceiptModal?.items[0]?.itemId && onEquipPurchasedItem
            ? () => {
                const equipId = activeReceiptModal.items[0]?.itemId;
                setActiveReceiptModal(null);
                setPendingConfirmPurchase(null);
                setConfirmOutcome({ status: 'idle' });
                if (equipId) onEquipPurchasedItem(equipId);
              }
            : undefined
        }
      />

      {/* Order History / Receipts Drawer */}
      {isOrderHistoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Order History and Receipts"
          className="fixed inset-0 z-[1550] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOrderHistoryOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[82vh] rounded-2xl bg-[#FCFBF8] border border-[#E7E1D6] text-[#1C1917] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-white border-b border-[#EFECE4] flex items-center justify-between gap-3">
              <div>
                <h3
                  className="text-base font-bold text-[#1C1917]"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Order History &amp; Receipts
                </h3>
                <p className="text-[11px] text-[#78716C] mt-0.5">
                  Saved to {accountDisplayName}&apos;s Cerria account
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOrderHistoryOpen(false)}
                aria-label="Close order history"
                className="w-8 h-8 rounded-full bg-[#F5F2EB] hover:bg-[#EAE4D8] text-[#57534E] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {accountReceipts.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <FileText className="w-7 h-7 text-[#A8A29E] mx-auto" aria-hidden="true" />
                  <div className="text-xs font-semibold text-[#1C1917]">No Receipts Yet</div>
                  <p className="text-[11px] text-[#78716C] max-w-xs mx-auto">
                    Completed purchases in Cerria will automatically appear here and in your Account
                    Inbox.
                  </p>
                </div>
              ) : (
                accountReceipts.map((rec) => (
                  <button
                    key={rec.orderNumber}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setIsOrderHistoryOpen(false);
                      setActiveReceiptModal(rec);
                    }}
                    className="w-full text-left p-3.5 rounded-xl bg-white hover:bg-[#F7F4EE] border border-[#EFECE4] transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#1C1917]">
                        {rec.orderNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[9.5px] font-bold uppercase tracking-wider">
                        Paid
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#1C1917] truncate">
                      {rec.items[0]?.name || 'Cerria Order'}
                      {rec.items.length > 1 ? ` +${rec.items.length - 1} more` : ''}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C] tabular-nums">
                      <span>{formatReceiptDateTime(rec.createdAtIso)}</span>
                      <span className="font-bold text-[#1C1917]">
                        {rec.totalAmount.toLocaleString()} {rec.currency}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
