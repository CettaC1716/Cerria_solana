import {
  CITY_RENTAL_LOTS,
  SHOP_BUILDING_FORMS,
  SHOP_BUILDING_FORM_IDS,
  type ShopBuildingFormId,
} from './cerriaCityRentalLotsRules';
import { FASHION_APPAREL_CATALOG_ITEMS } from './cerriaFashionKioskRules';
import { URBAN_SCOOTER_CATALOG_ITEMS } from './cerriaUrbanScooterRules';
import { MERCHANT_CATALOG_ITEMS } from './cerriaMerchantPricing';
import { CAFE_MENU_ITEMS, type CafeMenuItemId } from './cerriaCafeRules';
import {
  BEACH_BAR_DRINK_ITEMS,
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS,
} from './npcGiftEngine';
import {
  getWardrobeCatalogItemCurrency,
  getWardrobeCatalogItemPriceCercoin,
  getWardrobeCatalogItemPriceRespite,
  partitionWardrobeCategoryItems,
  shouldFlipWardrobeThumbY,
  type WardrobeCatalogItem,
} from './cerriaWardrobeStudioRules';

/**
 * ============================================================================
 * SHOP STOREFRONT CATALOG, WALLET ESCROW VAULT & ATOMIC SETTLEMENT ENGINE
 * ============================================================================
 * Powers the Landscape Editorial Tablet Storefront (`Home` + `Catalog` + `Shop` +
 * `My Bag` + `Manage Store`):
 * - Per-building editorial theme & default curated 6-item 3D catalog:
 *   1. `brick_rooftop_deck`      -> Atelier & Boutique (Warm Terracotta & Espresso)
 *   2. `glass_corner_3story`     -> Circuit & Byte (Cerulean Tech Blue & Slate)
 *   3. `canopy_storefront_2story`-> Maison Botanica (Sage Forest & Warm Brass)
 * - Owner Wallet (`My Things`) -> Store Escrow Vault stocking & unstocking
 * - Hybrid Product Slots: supports in-game digital asset escrow sales (`RESPITE`)
 *   AND/OR external promotional/marketplace links (`externalUrl` / `externalLabel`)
 * - Instant Atomic Settlement on checkout:
 *   - 97.5% settles immediately to the store owner's wallet balance / revenue ledger
 *   - 2.5% commercial district fee
 *   - Escrowed digital asset transfers immediately to the buyer's `My Things`
 */

export const SHOP_STOREFRONT_STORAGE_KEY = 'cerria_shop_storefront_catalog_v1';
export const STORE_ATOMIC_OWNER_SHARE_BPS = 9750; // 97.5% direct to store owner wallet
export const STORE_CITY_TREASURY_FEE_BPS = 250; // 2.5% city commercial tax

export type StoreProduct3DArchetype =
  | 'tailored_coat'
  | 'classic_blazer'
  | 'leather_satchel'
  | 'pleated_dress'
  | 'fedora_hat'
  | 'knit_cardigan'
  | 'pro_gamepad'
  | 'anc_headset'
  | 'ultrabook_laptop'
  | 'flagship_phone'
  | 'pulse_earbuds'
  | 'hifi_speaker'
  | 'pourover_carafe'
  | 'espresso_tin'
  | 'ceramic_mug_set'
  | 'botanical_diffuser'
  | 'matcha_whisk_kit'
  | 'linen_apron'
  | 'urban_scooter'
  | 'apartment_deed'
  | 'shop_building'
  | 'lounge_furniture'
  | 'beauty_palette'
  | 'flower_bouquet'
  | 'gift_box'
  | 'motion_pose'
  | 'fishing_rod'
  | 'fishing_reel'
  | 'fishing_lure'
  | 'fishing_cooler'
  | 'fishing_sonar'
  | 'tropical_drink';

export type CentralPlazaGiftPreviewKind =
  | 'rose_bouquet'
  | 'sunflower_bouquet'
  | 'lavender_bouquet'
  | 'macaron_box'
  | 'truffle_box'
  | 'tea_set';

export interface StoreProductColorVariant {
  id: string;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export interface StoreProductOptionTier {
  id: string;
  label: string;
  priceDeltaRespite: number;
}

export interface StoreCatalogItem {
  id: string;
  slotIndex: number;
  title: string;
  categoryLabel: string;
  description: string;
  basePriceRespite: number;
  /**
   * Settlement currency for this listing. Absent means 'RESPITE' (the
   * storefront escrow default). Wardrobe outfit listings are 'CERCOIN':
   * clothing settles in CERCOIN through the wardrobe purchase path, never
   * in RESPITE.
   */
  priceCurrency?: 'RESPITE' | 'CERCOIN';
  /** Explicit CERCOIN shelf price when `priceCurrency` is 'CERCOIN'. */
  basePriceCercoin?: number;
  /** Number of units locked in the Store Escrow Vault available for instant purchase. */
  escrowStockCount: number;
  /** Optional linked wallet / My Things catalog item id when stocked from owner's inventory. */
  linkedInventoryItemId: string | null;
  /** 3D procedural turntable model archetype rendered in the interactive showcase stage. */
  archetype3d: StoreProduct3DArchetype;
  colorVariants: StoreProductColorVariant[];
  optionTiers: StoreProductOptionTier[];
  /** Optional external marketplace / promotional URL (e.g. Official Store / Tokopedia / Website). */
  externalUrl: string;
  externalCtaLabel: string;
  /** Optional real 3D GLB model path for the interactive drag-to-rotate product showcase. */
  previewGlbPath?: string;
  /** Optional real image render path for product thumbnails and architectural showcases. */
  previewImageUrl?: string;
  /** True when a UV-exported beauty thumbnail should be vertically flipped upright. */
  previewThumbFlipY?: boolean;
  /** Optional real catalog furniture id rendered via buildOriginalCerriaCatalogFurnitureMesh. */
  previewFurnitureId?: string;
  /** Optional real 3D scooter kind rendered via cerriaUrbanScooterBuilder. */
  previewScooterKind?: 'electric_scooter_bike' | 'push_kick_scooter';
  /** Optional real 3D cafe food/drink prop rendered via cerriaCafeFoodPropBuilder. */
  previewCafeFoodId?: CafeMenuItemId;
  /** Optional 3D floral / confection gift prop kind for Cerria Bites & Sips. */
  previewGiftKind?: CentralPlazaGiftPreviewKind;
  /** Optional sub-filter group label inside large multi-category stores (e.g. Eyes, Lips, Dances). */
  subGroupLabel?: string;
  /** Optional gender affinity for filtering Men / Women / Unisex items. */
  itemGender?: 'male' | 'female' | 'unisex';
  /** Optional concise real product spec rows displayed cleanly without fake color/size selectors. */
  previewSpecs?: ReadonlyArray<{ readonly label: string; readonly value: string }>;
  isFeatured: boolean;
  isBestseller: boolean;
}

export interface StoreSaleReceipt {
  id: string;
  lotId: string;
  itemId: string;
  itemTitle: string;
  colorLabel: string;
  tierLabel: string;
  quantity: number;
  grossRespite: number;
  ownerSettledRespite: number;
  cityFeeRespite: number;
  buyerAccountId: string;
  sellerAccountId: string;
  timestampMs: number;
}

export type DistrictPlazaStoreId = 'WEST-PLAZA' | 'CENTRAL-PLAZA' | 'BEACHFRONT-HARBOR';

export interface LotStorefrontConfig {
  lotId: string;
  buildingFormId: ShopBuildingFormId;
  /** Optional custom 3D building GLB path for district flagship dioramas (e.g. Central Plaza Vintage Cafe). */
  customDioramaGlbPath?: string;
  /** Optional Major NPC Manager badge displayed in the tablet header/footer. */
  managerNpcName?: string;
  managerRoleTitle?: string;
  brandName: string;
  brandCategory: string;
  heroHeadlineLines: [string, string, string];
  heroTagsLine: string;
  stickyNoteLines: [string, string, string];
  seasonTag: string;
  seasonHeadline: string;
  seasonSubtitle: string;
  footerTagline: string;
  defaultExternalUrl: string;
  defaultExternalLabel: string;
  items: StoreCatalogItem[];
  /** Optional banner color theme used when generating the 3D rooftop text banner. */
  bannerTheme?: 'dark' | 'cream' | 'sky' | 'rose' | 'emerald';
  /** True once the building owner has customized branding/texts. */
  userCustomized?: boolean;
  /** Cumulative RESPITE settled directly to the store owner's wallet via atomic checkout. */
  totalSettledOwnerRespite: number;
  /** Cumulative 2.5% city fee collected from sales at this storefront. */
  totalCityFeeRespite: number;
  totalUnitsSold: number;
  recentSales: StoreSaleReceipt[];
}

export interface ShopStorefrontThemeTokens {
  formId: ShopBuildingFormId;
  themeName: string;
  canvasBgHex: string;
  cardBgHex: string;
  stageBgHex: string;
  borderHex: string;
  primaryTextHex: string;
  mutedTextHex: string;
  accentHex: string;
  accentSoftBgHex: string;
  activeNavPillHex: string;
  darkButtonHex: string;
  externalBadgeHex: string;
}

export const SHOP_BUILDING_THEMES: Readonly<
  Record<ShopBuildingFormId, ShopStorefrontThemeTokens>
> = {
  brick_rooftop_deck: {
    formId: 'brick_rooftop_deck',
    themeName: 'Heritage Brick Atelier',
    canvasBgHex: '#F5EFE6',
    cardBgHex: '#FAF6F0',
    stageBgHex: '#F1E8DA',
    borderHex: '#E5DDD0',
    primaryTextHex: '#231812',
    mutedTextHex: '#7A685B',
    accentHex: '#A3583D',
    accentSoftBgHex: '#F6E3DC',
    activeNavPillHex: '#E06451',
    darkButtonHex: '#2B1D16',
    externalBadgeHex: '#2E8B57',
  },
  glass_corner_3story: {
    formId: 'glass_corner_3story',
    themeName: 'Modern Glass Flagship',
    canvasBgHex: '#F4EFE8',
    cardBgHex: '#FAF7F2',
    stageBgHex: '#EFE7DA',
    borderHex: '#E3DBD0',
    primaryTextHex: '#18202C',
    mutedTextHex: '#697282',
    accentHex: '#1588D8',
    accentSoftBgHex: '#E1F0FB',
    activeNavPillHex: '#E25B4B',
    darkButtonHex: '#1B222C',
    externalBadgeHex: '#2E8B57',
  },
  canopy_storefront_2story: {
    formId: 'canopy_storefront_2story',
    themeName: 'Botanical Canopy Boutique',
    canvasBgHex: '#F3EFE7',
    cardBgHex: '#F9F6F0',
    stageBgHex: '#EDE6D8',
    borderHex: '#E1DACD',
    primaryTextHex: '#1B2620',
    mutedTextHex: '#68756C',
    accentHex: '#2E6F54',
    accentSoftBgHex: '#E1EFE8',
    activeNavPillHex: '#D66844',
    darkButtonHex: '#1E2A23',
    externalBadgeHex: '#2E8B57',
  },
};

/**
 * Sunlit Tropical Beach & Lagoon theme dedicated to Kai's Beachfront Harbor Hub:
 * airy seafoam-aqua canvas, sunlit sand accents, lagoon turquoise pills, deep ocean navy ink.
 */
export const BEACHFRONT_HARBOR_THEME: ShopStorefrontThemeTokens = {
  formId: 'canopy_storefront_2story',
  themeName: 'Sunlit Lagoon & Driftwood Harbor',
  canvasBgHex: '#EAF7F8',
  cardBgHex: '#F7FDFD',
  stageBgHex: '#E1F3F5',
  borderHex: '#B6DDE3',
  primaryTextHex: '#0F3D4C',
  mutedTextHex: '#3B6D7B',
  accentHex: '#0E8A96',
  accentSoftBgHex: '#DDF3F6',
  activeNavPillHex: '#0E8A96',
  darkButtonHex: '#0F3D4C',
  externalBadgeHex: '#EA6A47',
};

/**
 * Strawberry Red & Blush Cream editorial theme dedicated to Nadia's Central Plaza Lifestyle Hub:
 * delicate strawberry-cream canvas, rose hairline borders, ripe strawberry red accents, deep berry ink.
 */
export const CENTRAL_PLAZA_THEME: ShopStorefrontThemeTokens = {
  formId: 'brick_rooftop_deck',
  themeName: 'Strawberry Cream & Berry Boutique',
  canvasBgHex: '#FDF2F4',
  cardBgHex: '#FFF9FA',
  stageBgHex: '#F8E5E9',
  borderHex: '#EED2D7',
  primaryTextHex: '#2E1219',
  mutedTextHex: '#7D4B56',
  accentHex: '#C82D4B',
  accentSoftBgHex: '#FCE2E7',
  activeNavPillHex: '#DF3B57',
  darkButtonHex: '#3B1520',
  externalBadgeHex: '#2E8B57',
};



export type WestPlazaDepartmentId =
  | 'outfits'
  | 'vehicles'
  | 'apartments'
  | 'furniture'
  | 'shop_buildings';

export interface WestPlazaDepartmentSpec {
  id: WestPlazaDepartmentId;
  tabLabel: string;
  storeTag: string;
  storeTitle: string;
  storeSubtitle: string;
  heroTagsLine: string;
  stickyNoteLines: [string, string, string];
  brandCategory: string;
  items: StoreCatalogItem[];
}

export function buildWestPlazaDepartments(): Record<
  WestPlazaDepartmentId,
  WestPlazaDepartmentSpec
> {
  const defaultOptionTier = [{ id: 'standard', label: 'Standard', priceDeltaRespite: 0 }];

  // 1. OUTFITS — All Wardrobe outfit items (Sets, Tops, Bottoms, Shoes, Hair, Hats)
  const wardrobeOutfitSlotDefs: ReadonlyArray<{
    slot: 'set' | 'top' | 'bottoms' | 'shoes' | 'hair' | 'hat';
    subGroup: string;
    typeLabel: string;
    femaleArchetype: StoreProduct3DArchetype;
    maleArchetype: StoreProduct3DArchetype;
  }> = [
    {
      slot: 'set',
      subGroup: 'Set',
      typeLabel: 'Full Outfit Set',
      femaleArchetype: 'pleated_dress',
      maleArchetype: 'classic_blazer',
    },
    {
      slot: 'top',
      subGroup: 'Top',
      typeLabel: 'Top Apparel',
      femaleArchetype: 'knit_cardigan',
      maleArchetype: 'classic_blazer',
    },
    {
      slot: 'bottoms',
      subGroup: 'Bottoms',
      typeLabel: 'Bottoms Apparel',
      femaleArchetype: 'pleated_dress',
      maleArchetype: 'tailored_coat',
    },
    {
      slot: 'shoes',
      subGroup: 'Shoes',
      typeLabel: 'Footwear',
      femaleArchetype: 'leather_satchel',
      maleArchetype: 'leather_satchel',
    },
    {
      slot: 'hair',
      subGroup: 'Hair',
      typeLabel: 'Hairstyle',
      femaleArchetype: 'fedora_hat',
      maleArchetype: 'fedora_hat',
    },
    {
      slot: 'hat',
      subGroup: 'Hat',
      typeLabel: 'Headwear',
      femaleArchetype: 'fedora_hat',
      maleArchetype: 'fedora_hat',
    },
  ];

  const seenWardrobeIds = new Set<string>(FASHION_APPAREL_CATALOG_ITEMS.map((i) => i.id));
  const mapWardrobeOutfitToStoreItem = (
    w: WardrobeCatalogItem,
    def: (typeof wardrobeOutfitSlotDefs)[number],
    idx: number,
  ): StoreCatalogItem => {
    const fitLabel =
      w.gender === 'female' ? 'Female Rig' : w.gender === 'male' ? 'Male Rig' : 'Unisex Rig';
    const isFreeWear = w.priceCerbuck <= 0;
    // Wardrobe outfits are clothing: they settle in CERCOIN through the
    // wardrobe purchase path, never in RESPITE. The CERCOIN shelf price is
    // the wardrobe's own price for the same item
    // (getWardrobeCatalogItemPriceCercoin — the CERBUCK->CERCOIN conversion the
    // wardrobe purchase path and its server catalog apply); free wear
    // stays free. basePriceRespite is 0 so no RESPITE charge can be
    // derived from this listing — settlement must use basePriceCercoin.
    const outfitCurrency = getWardrobeCatalogItemCurrency(w);
    const outfitPriceCercoin = outfitCurrency === 'CERCOIN' ? getWardrobeCatalogItemPriceCercoin(w) : 0;
    const outfitPriceRespite =
      outfitCurrency === 'RESPITE' ? getWardrobeCatalogItemPriceRespite(w) : 0;
    return {
      id: `wp_outfit_${w.id}`,
      slotIndex: idx,
      title: w.name,
      categoryLabel: w.collection.toUpperCase(),
      description: `${w.subtitle}. ${
        isFreeWear
          ? 'Included Free Wear outfit ready to equip in your Wardrobe.'
          : 'Modular Wardrobe outfit ready to equip in your Wardrobe & Personal Bag.'
      }`,
      basePriceRespite: outfitPriceRespite,
      priceCurrency: outfitCurrency,
      basePriceCercoin: outfitPriceCercoin,
      escrowStockCount: 99,
      linkedInventoryItemId: w.id,
      archetype3d: w.gender === 'female' ? def.femaleArchetype : def.maleArchetype,
      colorVariants: [
        {
          id: 'default',
          label: w.collection,
          primaryHex: w.swatchGradient?.[0] || '#475569',
          secondaryHex: w.swatchGradient?.[1] || '#1E293B',
          accentHex: w.accentHex || '#C99B42',
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewGlbPath: w.glbPath ?? undefined,
      subGroupLabel: def.subGroup,
      itemGender: w.gender,
      previewSpecs: [
        { label: 'Collection', value: w.collection },
        { label: 'Fit', value: fitLabel },
        { label: 'Type', value: def.typeLabel },
        { label: 'Delivery', value: isFreeWear ? 'Free Wear · Wardrobe' : 'Wardrobe & Bag' },
      ],
      isBestseller: def.slot === 'set' && idx < 4,
      isFeatured: idx < 4,
    };
  };

  const wardrobeSetStoreItems: StoreCatalogItem[] = [];
  const wardrobePieceGroupedLists: StoreCatalogItem[][] = [];

  for (const def of wardrobeOutfitSlotDefs) {
    const rawSlotItems = partitionWardrobeCategoryItems(
      def.slot,
      [],
      'all',
      'featured',
    ).allVisible.filter((w) => {
      if (w.isStarterDefault || !w.glbPath) return false;
      if (seenWardrobeIds.has(w.id)) return false;
      seenWardrobeIds.add(w.id);
      return true;
    });

    const mapped = rawSlotItems.map((w, idx) => mapWardrobeOutfitToStoreItem(w, def, idx));
    if (def.slot === 'set') {
      wardrobeSetStoreItems.push(...mapped);
    } else if (mapped.length > 0) {
      wardrobePieceGroupedLists.push(mapped);
    }
  }

  const interleavedWardrobePieces = interleaveByGroup(wardrobePieceGroupedLists);
  const outfitItems: StoreCatalogItem[] = [
    ...wardrobeSetStoreItems,
    ...interleavedWardrobePieces,
  ].map((item, idx) => ({
    ...item,
    slotIndex: idx,
  }));

  // 2. VEHICLES — Electric Scooter Bike only in catalog (Push Kick Scooter is starter-owned for all new players)
  const vehicleItems: StoreCatalogItem[] = URBAN_SCOOTER_CATALOG_ITEMS.filter(
    (veh) => veh.kind !== 'push_kick_scooter',
  ).map((veh, idx) => ({
    id: `wp_vehicle_${veh.id}`,
    slotIndex: idx,
    title: veh.name,
    categoryLabel: veh.subtitle.toUpperCase(),
    description: veh.description,
    basePriceRespite: veh.priceRespite,
    escrowStockCount: 10,
    linkedInventoryItemId: veh.id,
    archetype3d: 'urban_scooter',
    colorVariants: [
      {
        id: 'default',
        label: veh.subtitle,
        primaryHex: veh.kind === 'electric_scooter_bike' ? '#F2EFE9' : '#B8BEC7',
        secondaryHex: '#232830',
        accentHex: veh.kind === 'electric_scooter_bike' ? '#2563EB' : '#D97706',
      },
    ],
    optionTiers: defaultOptionTier,
    externalUrl: '',
    externalCtaLabel: '',
    previewScooterKind: veh.kind,
    previewSpecs: veh.specs,
    isBestseller: true,
    isFeatured: true,
  }));

  // 3. APARTMENTS — Real 3D Private Residences (Glass Modern House & Spring Courtyard Villa)
  const apartmentItems: StoreCatalogItem[] = [
    {
      id: 'wp_apt_glass_modern_house',
      slotIndex: 0,
      title: 'Glass Modern House',
      categoryLabel: 'STARTER APARTMENT · CERCOINS',
      description:
        'Glass-walled modern apartment wrapped around a private zen garden with lotus pond, bamboo grove, and maple shade, plus a full private cutaway studio inside.',
      basePriceRespite: 0,
      priceCurrency: 'CERCOIN',
      basePriceCercoin: 200,
      escrowStockCount: 20,
      linkedInventoryItemId: 'private_house_deed',
      archetype3d: 'apartment_deed',
      colorVariants: [
        {
          id: 'default',
          label: 'Glass Modern',
          primaryHex: '#E8E3DA',
          secondaryHex: '#2D343E',
          accentHex: '#A6543A',
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewGlbPath: '/assets/houses/glass_modern_house.glb',
      previewSpecs: [
        { label: 'Plot Zoning', value: 'Private Residence Deed' },
        { label: 'Architecture', value: 'Glass Modern & Zen Garden' },
        { label: 'Studio Slots', value: '5 Custom Placements' },
        { label: 'Access', value: 'Smartphone · My Apartment' },
      ],
      isBestseller: true,
      isFeatured: true,
    },
    {
      id: 'wp_apt_spring_courtyard_villa',
      slotIndex: 1,
      title: 'Spring Courtyard Villa',
      categoryLabel: 'NFT PROPERTY DEED · 2-STORY VILLA',
      description:
        'Two-story Cerria Spring Courtyard Villa featuring sunlit timber terraces, blooming seasonal courtyard landscaping, and spacious multi-level living quarters.',
      basePriceRespite: 180,
      escrowStockCount: 12,
      linkedInventoryItemId: 'spring_courtyard_villa_deed',
      archetype3d: 'apartment_deed',
      colorVariants: [
        {
          id: 'default',
          label: 'Spring Courtyard',
          primaryHex: '#F3E9DC',
          secondaryHex: '#5C4433',
          accentHex: '#D97757',
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewGlbPath: '/assets/houses/spring_courtyard_villa.glb',
      previewSpecs: [
        { label: 'Plot Zoning', value: '2-Story Villa Deed' },
        { label: 'Architecture', value: 'Spring Courtyard · 2 Floors' },
        { label: 'Studio Slots', value: '8 Custom Placements' },
        { label: 'Access', value: 'Smartphone · My Apartment' },
      ],
      isBestseller: true,
      isFeatured: true,
    },
  ];

  // 4. FURNITURE — Exact all 7 real NFT Collector Furniture items from MERCHANT_CATALOG_ITEMS
  const furnitureSlotLabel: Record<string, string> = {
    center_table: 'Centerpiece Floor Slot',
    left_wall: 'Left Wall Studio Slot',
    right_wall: 'Right Lounge Wall Slot',
    corner_plant: 'Courtyard Corner Slot',
    trophy_pedestal: 'Showcase Pedestal Slot',
  };

  const furnitureItems: StoreCatalogItem[] = MERCHANT_CATALOG_ITEMS.filter(
    (it) => it.category === 'nft_collector_furniture',
  ).map((furn, idx) => ({
    id: `wp_furn_${furn.id}`,
    slotIndex: idx,
    title: furn.name,
    categoryLabel: 'COLLECTOR FURNITURE · NFT',
    description: furn.description,
    basePriceRespite: furn.basePrice,
    escrowStockCount: furn.initialStock,
    linkedInventoryItemId: furn.id,
    archetype3d: 'lounge_furniture',
    colorVariants: [
      {
        id: 'default',
        label: furn.name,
        primaryHex: '#C59A6B',
        secondaryHex: '#4E3724',
        accentHex: '#A6543A',
      },
    ],
    optionTiers: defaultOptionTier,
    externalUrl: '',
    externalCtaLabel: '',
    previewFurnitureId: furn.id,
    previewSpecs: [
      {
        label: 'Interior Slot',
        value: (furn.interiorSlot && furnitureSlotLabel[furn.interiorSlot]) || 'Custom Floor Slot',
      },
      { label: 'Token Standard', value: 'Solana Collectible' },
      { label: 'Height', value: furn.height ? `${Math.round(furn.height * 100)} cm` : 'Standard' },
      { label: 'Placement', value: 'Private Apartment' },
    ],
    isBestseller: idx < 4,
    isFeatured: idx >= 2,
  }));

  // 5. SHOP BUILDINGS — Exact all 3 real architectural shop building packages from SHOP_BUILDING_FORMS
  const shopBuildingItems: StoreCatalogItem[] = SHOP_BUILDING_FORM_IDS.map((formId, idx) => {
    const spec = SHOP_BUILDING_FORMS[formId];
    return {
      id: `wp_bldg_${formId}`,
      slotIndex: idx,
      title: spec.name,
      categoryLabel: `SHOP BUILDING · ${spec.stories}-STORY`,
      description: `${spec.subtitle}. ${spec.materialNotes}`,
      basePriceRespite: spec.defaultPriceRespite,
      escrowStockCount: 10,
      linkedInventoryItemId: spec.catalogItemId,
      archetype3d: 'shop_building',
      colorVariants: [
        {
          id: 'default',
          label: spec.name,
          primaryHex: spec.palette.wallHex,
          secondaryHex: spec.palette.trimHex,
          accentHex: spec.palette.accentHex,
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewGlbPath: spec.glbPath,
      previewImageUrl: spec.renderImagePath,
      previewSpecs: [
        { label: 'Stories', value: `${spec.stories} Floors` },
        {
          label: 'Footprint',
          value: `${spec.footprintWidthM.toFixed(1)}m × ${spec.footprintDepthM.toFixed(1)}m`,
        },
        { label: 'Height', value: `${spec.heightM.toFixed(1)}m` },
        { label: 'Rooftop Billboard', value: 'Customizable Logo' },
      ],
      isBestseller: true,
      isFeatured: true,
    };
  });

  return {
    outfits: {
      id: 'outfits',
      tabLabel: 'Outfits',
      storeTag: 'WEST PLAZA BOUTIQUE',
      storeTitle: 'Fashion Boutique',
      storeSubtitle: 'MODULAR OUTFITS · STREETWEAR SETS',
      heroTagsLine: 'MODULAR OUTFITS · STREETWEAR SETS',
      stickyNoteLines: ['✨ West Plaza Flagship', 'Handpicked Outfits & Living', 'Curated with Care ♥'],
      brandCategory: 'FASHION BOUTIQUE',
      items: outfitItems,
    },
    vehicles: {
      id: 'vehicles',
      tabLabel: 'Vehicles',
      storeTag: 'WEST PLAZA MOBILITY',
      storeTitle: 'Urban Vehicles',
      storeSubtitle: 'ELECTRIC SCOOTER · PUSH KICK SCOOTER',
      heroTagsLine: 'ELECTRIC SCOOTER · PUSH KICK SCOOTER',
      stickyNoteLines: ['⚡ Urban Mobility', 'Eco Scooters & Rides', 'Ready to Ride ♥'],
      brandCategory: 'URBAN VEHICLES',
      items: vehicleItems,
    },
    apartments: {
      id: 'apartments',
      tabLabel: 'Apartments',
      storeTag: 'WEST PLAZA RESIDENCES',
      storeTitle: 'Private Apartments',
      storeSubtitle: 'GLASS MODERN HOUSE · ARCHITECTURE THEMES',
      heroTagsLine: 'GLASS MODERN HOUSE · ARCHITECTURE THEMES',
      stickyNoteLines: ['🏡 Private Residences', 'Glass Modern & Villa', 'Exclusive Deeds ♥'],
      brandCategory: 'PRIVATE APARTMENTS',
      items: apartmentItems,
    },
    furniture: {
      id: 'furniture',
      tabLabel: 'Furniture',
      storeTag: 'WEST PLAZA LIVING',
      storeTitle: 'Home & Furniture',
      storeSubtitle: 'INTERIOR DECOR · LIGHTING · COLLECTIBLES',
      heroTagsLine: 'INTERIOR DECOR · LIGHTING · COLLECTIBLES',
      stickyNoteLines: ['🪑 Collector Living', 'Crafted Interior Decor', 'Warm Interiors ♥'],
      brandCategory: 'HOME & FURNITURE',
      items: furnitureItems,
    },
    shop_buildings: {
      id: 'shop_buildings',
      tabLabel: 'Shop Buildings',
      storeTag: 'WEST PLAZA ARCHITECTURE',
      storeTitle: 'Shop Buildings',
      storeSubtitle: 'COMMERCIAL LOT BUILDINGS · 20×20M LOTS',
      heroTagsLine: 'COMMERCIAL LOTS · 3D ARCHITECTURAL FORMS',
      stickyNoteLines: ['🏢 Architectural Hub', 'Commercial 3D Lots', 'Build Your Shop ♥'],
      brandCategory: 'SHOP BUILDINGS',
      items: shopBuildingItems,
    },
  };
}

export type CentralPlazaDepartmentId = 'glow' | 'bites_sips' | 'red_studio';

export interface CentralPlazaDepartmentConfig {
  id: CentralPlazaDepartmentId;
  tabLabel: string;
  storeTag: string;
  storeTitle: string;
  storeSubtitle: string;
  heroTagsLine: string;
  stickyNoteLines: [string, string, string];
  brandCategory: string;
  items: StoreCatalogItem[];
}

/**
 * Central Plaza shelf prices come from the wardrobe items themselves
 * (explicit RESPITE price = Nadia-store SBT shelf; otherwise the CerCoins
 * conversion). The old fixed RESPITE tables from the retired price list
 * were removed with the launch catalog diet (30 Nov 2026).
 */

function interleaveByGroup<T>(groups: readonly T[][]): T[] {
  const result: T[] = [];
  const maxLen = groups.reduce((acc, g) => Math.max(acc, g.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const group of groups) {
      if (i < group.length) {
        result.push(group[i]);
      }
    }
  }
  return result;
}

export function buildCentralPlazaDepartments(): Record<
  CentralPlazaDepartmentId,
  CentralPlazaDepartmentConfig
> {
  const defaultOptionTier: StoreProductOptionTier[] = [
    { id: 'standard', label: 'Standard', priceDeltaRespite: 0 },
  ];

  // 1. GLOW — All real Face / Makeup items from the Wardrobe Face menu
  const glowSlots: ReadonlyArray<{
    slot:
      | 'face_eyes'
      | 'face_brows'
      | 'face_lips'
      | 'face_eyeshadow'
      | 'face_blush'
      | 'face_facepaint'
      | 'face_beard';
    subGroup: string;
    categoryUpper: string;
    fallbackPalette: [string, string, string];
  }> = [
    {
      slot: 'face_eyes',
      subGroup: 'Eyes',
      categoryUpper: 'GLOW STUDIO · EYES',
      fallbackPalette: ['#6E90B5', '#231812', '#C99B42'],
    },
    {
      slot: 'face_lips',
      subGroup: 'Lips',
      categoryUpper: 'GLOW STUDIO · LIPS',
      fallbackPalette: ['#C85564', '#6E2B35', '#E8B4B8'],
    },
    {
      slot: 'face_brows',
      subGroup: 'Brows',
      categoryUpper: 'GLOW STUDIO · BROWS',
      fallbackPalette: ['#5A4234', '#2C1E16', '#C8A582'],
    },
    {
      slot: 'face_eyeshadow',
      subGroup: 'Eyeshadow',
      categoryUpper: 'GLOW STUDIO · EYESHADOW',
      fallbackPalette: ['#B87E78', '#52323A', '#E2B887'],
    },
    {
      slot: 'face_blush',
      subGroup: 'Blush',
      categoryUpper: 'GLOW STUDIO · BLUSH',
      fallbackPalette: ['#E58F94', '#A64D58', '#F6D5D7'],
    },
    {
      slot: 'face_facepaint',
      subGroup: 'Face Art',
      categoryUpper: 'GLOW STUDIO · FACE ART',
      fallbackPalette: ['#B5825E', '#3A2820', '#E0B973'],
    },
    {
      slot: 'face_beard',
      subGroup: 'Beard',
      categoryUpper: 'GLOW STUDIO · BEARD',
      fallbackPalette: ['#4A372B', '#241913', '#9C7E66'],
    },
  ];

  const glowGroupedLists: StoreCatalogItem[][] = glowSlots.map((slotDef) => {
    const rawItems: WardrobeCatalogItem[] = partitionWardrobeCategoryItems(
      slotDef.slot,
      [],
      'all',
      'featured',
    ).allVisible.filter(
      (w) => !w.isStarterDefault && ((w.priceRespite ?? 0) > 0 || w.priceCerbuck > 0),
    );

    return rawItems.map((w, idx) => {
      const pHex = w.swatchGradient?.[0] || slotDef.fallbackPalette[0];
      const sHex = w.swatchGradient?.[1] || slotDef.fallbackPalette[1];
      const aHex = w.accentHex || slotDef.fallbackPalette[2];
      const fitLabel =
        w.gender === 'female' ? 'Female Face' : w.gender === 'male' ? 'Male Face' : 'Unisex Face';
      const hdBeautyUrl =
        w.gender === 'male'
          ? (w.beautyOverlay?.m?.url ?? w.beautyOverlay?.f?.url ?? w.thumbUrl)
          : (w.beautyOverlay?.f?.url ?? w.beautyOverlay?.m?.url ?? w.thumbUrl);
      const needsBeautyFlipY =
        Boolean(w.beautyOverlay?.f?.url || w.beautyOverlay?.m?.url) || shouldFlipWardrobeThumbY(w);
      return {
        id: `cp_glow_${w.id}`,
        slotIndex: idx,
        title: w.name,
        categoryLabel: slotDef.categoryUpper,
        description: `${w.subtitle}. Unlocks immediately in your Wardrobe Face & Makeup menu.`,
        // Shelf price comes from the item itself: an explicit RESPITE price
        // means the Nadia-store SBT shelf; otherwise the item is a CerCoins
        // listing priced by the wardrobe conversion.
        ...(typeof w.priceRespite === 'number' && w.priceRespite > 0
          ? { basePriceRespite: w.priceRespite }
          : {
              basePriceRespite: 0,
              priceCurrency: 'CERCOIN' as const,
              basePriceCercoin: getWardrobeCatalogItemPriceCercoin(w),
            }),
        escrowStockCount: 99,
        linkedInventoryItemId: w.id,
        archetype3d: 'beauty_palette',
        colorVariants: [
          {
            id: 'default',
            label: w.collection,
            primaryHex: pHex,
            secondaryHex: sHex,
            accentHex: aHex,
          },
        ],
        optionTiers: defaultOptionTier,
        externalUrl: '',
        externalCtaLabel: '',
        previewImageUrl: hdBeautyUrl ?? undefined,
        previewThumbFlipY: needsBeautyFlipY,
        subGroupLabel: slotDef.subGroup,
        itemGender: w.gender,
        previewSpecs: [
          { label: 'Category', value: slotDef.subGroup },
          { label: 'Collection', value: w.collection },
          { label: 'Fit', value: fitLabel },
          { label: 'Delivery', value: 'Wardrobe · Face' },
        ],
        isBestseller: idx < 2,
        isFeatured: idx < 4,
      };
    });
  });

  const glowItems: StoreCatalogItem[] = interleaveByGroup(glowGroupedLists).map((item, idx) => ({
    ...item,
    slotIndex: idx,
  }));

  // 2. CERRIA BITES & SIPS — NPC-giftable Flowers, Gift Boxes, Food & Drinks
  const giftSpecialItems: StoreCatalogItem[] = CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS.map(
    (gift, idx) => ({
      id: `cp_gift_${gift.id}`,
      slotIndex: idx,
      title: gift.name,
      categoryLabel:
        gift.subCategory === 'flower'
          ? 'CERRIA BITES & SIPS · FLOWERS'
          : 'CERRIA BITES & SIPS · GIFT BOX',
      description: gift.description,
      // Gifts are emotional consumables (used up the moment they are
      // given), so Nadia's gift shelf settles in CerCoins — the gift
      // formulation locked 30 Nov 2026. A future special-edition gift can
      // carry a RESPITE price via the spec instead.
      basePriceRespite: 0,
      priceCurrency: 'CERCOIN' as const,
      basePriceCercoin: gift.priceCercoin,
      escrowStockCount: 30,
      linkedInventoryItemId: gift.id,
      archetype3d: gift.subCategory === 'flower' ? 'flower_bouquet' : 'gift_box',
      colorVariants: [
        {
          id: 'default',
          label: gift.subCategory === 'flower' ? 'Fresh Florals' : 'Gift Box',
          primaryHex: gift.primaryHex,
          secondaryHex: gift.secondaryHex,
          accentHex: gift.accentHex,
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewGiftKind: gift.previewGiftKind,
      subGroupLabel: 'Flowers & Gifts',
      previewSpecs: [
        {
          label: 'Category',
          value:
            gift.subCategory === 'flower'
              ? 'Floral Bouquet'
              : gift.subCategory === 'tea'
                ? 'Artisan Tea Gift'
                : 'Patisserie Gift',
        },
        { label: 'NPC Gifting', value: 'Eligible Gift' },
        { label: 'Wrapping', value: 'Plaza Ribbon Pack' },
        { label: 'Delivery', value: 'Personal Gift Bag' },
      ],
      isBestseller: idx < 3,
      isFeatured: true,
    }),
  );

  const cafeFoodColorMap: Record<CafeMenuItemId, [string, string, string]> = {
    latte: ['#C89A6A', '#4B2E1B', '#F4ECE1'],
    espresso: ['#3B2316', '#1F130C', '#C48A47'],
    iced_latte: ['#D5A879', '#5A3A24', '#E5F2FA'],
    hot_mocha: ['#56301D', '#2A170D', '#E8D5C0'],
    croissant: ['#D9913B', '#8C4E18', '#F6D9A5'],
    sandwich: ['#D8A86C', '#4E7A3C', '#C84B31'],
    cinnamon_roll: ['#C47E3E', '#6B3D1B', '#F9F3E8'],
    donut: ['#E57EA3', '#B8783E', '#FFF3C4'],
    muffin: ['#D49547', '#334E82', '#F4DFB6'],
  };

  const cafeGiftItems: StoreCatalogItem[] = CAFE_MENU_ITEMS.map((food, idx) => {
    const [pHex, sHex, aHex] = cafeFoodColorMap[food.id] ?? ['#C89A6A', '#4B2E1B', '#E5D3BD'];
    const subGroup = food.category === 'drink' ? 'Drinks' : 'Food';
    return {
      id: `cp_cafe_${food.id}`,
      slotIndex: giftSpecialItems.length + idx,
      title: food.name,
      categoryLabel: `CERRIA BITES & SIPS · ${food.category === 'drink' ? 'DRINK' : 'BAKERY'}`,
      description: `${food.prepHint}. Stored in your Personal Gift Bag and ready to gift to any NPC in Cerria.`,
      basePriceRespite: food.priceRespite,
      escrowStockCount: 40,
      linkedInventoryItemId: food.id,
      archetype3d: food.category === 'drink' ? 'pourover_carafe' : 'ceramic_mug_set',
      colorVariants: [
        {
          id: 'default',
          label: subGroup,
          primaryHex: pHex,
          secondaryHex: sHex,
          accentHex: aHex,
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      previewCafeFoodId: food.id,
      subGroupLabel: subGroup,
      previewSpecs: [
        { label: 'Category', value: food.category === 'drink' ? 'Cafe Beverage' : 'Artisan Food' },
        { label: 'NPC Gifting', value: 'Eligible Gift' },
        {
          label: 'Preparation',
          value: food.category === 'drink' ? 'Fresh Barista Pour' : 'Fresh Bakery Batch',
        },
        { label: 'Delivery', value: 'Personal Gift Bag' },
      ],
      isBestseller: idx < 3,
      isFeatured: idx >= 2,
    };
  });

  const bitesSipsItems: StoreCatalogItem[] = [...giftSpecialItems, ...cafeGiftItems];

  // 3. RED STUDIO — Real Animation Sets, Dances, Poses, Actions & Paired Motions
  const redMotionSlots: ReadonlyArray<{
    slot: 'style_anim' | 'style_dance' | 'style_pose' | 'style_action' | 'style_paired';
    subGroup: string;
    typeLabel: string;
    categoryUpper: string;
    fallbackPalette: [string, string, string];
  }> = [
    {
      slot: 'style_anim',
      subGroup: 'Animation Sets',
      typeLabel: 'Animation Set',
      categoryUpper: 'RED STUDIO · ANIMATION SET',
      fallbackPalette: ['#B84237', '#2B1D16', '#E5B769'],
    },
    {
      slot: 'style_dance',
      subGroup: 'Dances',
      typeLabel: 'Dance Routine',
      categoryUpper: 'RED STUDIO · DANCE',
      fallbackPalette: ['#D45448', '#231812', '#F3C97A'],
    },
    {
      slot: 'style_pose',
      subGroup: 'Poses',
      typeLabel: 'Editorial Pose',
      categoryUpper: 'RED STUDIO · POSE',
      fallbackPalette: ['#A3483D', '#32221B', '#DFB06E'],
    },
    {
      slot: 'style_action',
      subGroup: 'Actions',
      typeLabel: 'Expressive Action',
      categoryUpper: 'RED STUDIO · ACTION',
      fallbackPalette: ['#8F3B34', '#261914', '#E6A75C'],
    },
    {
      slot: 'style_paired',
      subGroup: 'Paired',
      typeLabel: 'Paired Motion',
      categoryUpper: 'RED STUDIO · PAIRED',
      fallbackPalette: ['#C95A52', '#2E1E19', '#F0C38E'],
    },
  ];

  const redGroupedLists: StoreCatalogItem[][] = redMotionSlots.map((slotDef) => {
    const rawItems: WardrobeCatalogItem[] = partitionWardrobeCategoryItems(
      slotDef.slot,
      [],
      'all',
      'featured',
    ).allVisible.filter(
      (w) => !w.isStarterDefault && ((w.priceRespite ?? 0) > 0 || w.priceCerbuck > 0),
    );

    return rawItems.map((w, idx) => {
      const pHex = w.swatchGradient?.[0] || slotDef.fallbackPalette[0];
      const sHex = w.swatchGradient?.[1] || slotDef.fallbackPalette[1];
      const aHex = w.accentHex || slotDef.fallbackPalette[2];
      return {
        id: `cp_red_${w.id}`,
        slotIndex: idx,
        title: w.name,
        categoryLabel: slotDef.categoryUpper,
        description: `${w.subtitle}. Unlocks immediately for your avatar in Wardrobe Style & city emotes.`,
        // Shelf price comes from the item itself: an explicit RESPITE price
        // means the Nadia-store SBT shelf; otherwise the item is a CerCoins
        // listing priced by the wardrobe conversion.
        ...(typeof w.priceRespite === 'number' && w.priceRespite > 0
          ? { basePriceRespite: w.priceRespite }
          : {
              basePriceRespite: 0,
              priceCurrency: 'CERCOIN' as const,
              basePriceCercoin: getWardrobeCatalogItemPriceCercoin(w),
            }),
        escrowStockCount: 99,
        linkedInventoryItemId: w.id,
        archetype3d: 'motion_pose',
        colorVariants: [
          {
            id: 'default',
            label: slotDef.typeLabel,
            primaryHex: pHex,
            secondaryHex: sHex,
            accentHex: aHex,
          },
        ],
        optionTiers: defaultOptionTier,
        externalUrl: '',
        externalCtaLabel: '',
        subGroupLabel: slotDef.subGroup,
        previewSpecs: [
          { label: 'Motion Type', value: slotDef.typeLabel },
          { label: 'Collection', value: w.collection },
          { label: 'Compatibility', value: 'All Avatars' },
          { label: 'Delivery', value: 'Wardrobe & Emotes' },
        ],
        isBestseller: idx < 2,
        isFeatured: idx < 4,
      };
    });
  });

  const redStudioItems: StoreCatalogItem[] = interleaveByGroup(redGroupedLists).map(
    (item, idx) => ({
      ...item,
      slotIndex: idx,
    }),
  );

  return {
    glow: {
      id: 'glow',
      tabLabel: 'Glow',
      storeTag: 'CENTRAL PLAZA BEAUTY',
      storeTitle: 'Glow Studio',
      storeSubtitle: 'EYES · BROWS · LIPS · BLUSH · BEARD',
      heroTagsLine: 'EYES · BROWS · LIPS · BLUSH · BEARD',
      stickyNoteLines: ['Curated by Nadia', 'Face & Makeup ♥', 'Glow Studio'],
      brandCategory: 'GLOW STUDIO',
      items: glowItems,
    },
    bites_sips: {
      id: 'bites_sips',
      tabLabel: 'Cerria Bites & Sips',
      storeTag: 'CENTRAL PLAZA GIFTS & CAFE',
      storeTitle: 'Cerria Bites & Sips',
      storeSubtitle: 'NPC GIFTS · FLOWERS · FOOD · DRINKS',
      heroTagsLine: 'NPC GIFTS · FLOWERS · FOOD · DRINKS',
      stickyNoteLines: ['Curated by Nadia', 'Gifts & Florals ♥', 'Bites & Sips'],
      brandCategory: 'CERRIA BITES & SIPS',
      items: bitesSipsItems,
    },
    red_studio: {
      id: 'red_studio',
      tabLabel: 'Red Studio',
      storeTag: 'CENTRAL PLAZA MOTION',
      storeTitle: 'Red Studio',
      storeSubtitle: 'ANIMATION SETS · POSES · DANCES · ACTIONS',
      heroTagsLine: 'ANIMATION SETS · POSES · DANCES · ACTIONS',
      stickyNoteLines: ['Curated by Nadia', 'Poses & Dances ♥', 'Red Studio'],
      brandCategory: 'RED STUDIO',
      items: redStudioItems,
    },
  };
}

export type BeachfrontHarborDepartmentId =
  | 'fish_market'
  | 'fishing_gear'
  | 'beachwear'
  | 'beach_bar';

export interface BeachfrontHarborDepartmentData {
  id: BeachfrontHarborDepartmentId;
  tabLabel: string;
  storeTag: string;
  storeTitle: string;
  storeSubtitle: string;
  heroTagsLine: string;
  stickyNoteLines: [string, string, string];
  brandCategory: string;
  items: StoreCatalogItem[];
}

const BEACHWEAR_CURATED_IDS = new Set<string>([
  'bl_bl_m_o3_top',
  'bl_bl_m_o3_legs',
  'bl_bl_m_o1_top',
  'bl_bl_m_np_legs',
  'new_player_f_top_halter',
  'bl_bl_f_o3_legs',
  'fit_m_bottoms_7b7b18f',
  'fit_m_bottoms_8968f424',
  'fit_m_bottoms_e304fa65',
  'fit_m_bottoms_f7331549',
  'fit_m_shoes_6c2a5a08',
  'fit_f_hair_e0e28643',
  'fit_f_bottoms_2ccf0814',
  'fit_f_bottoms_96b736aa',
  'fit_f_bottoms_315bb15b',
  'fit_f_shoes_b7b023da',
  'fit_m_shoes_62c0a36e',
]);

const BEACHWEAR_NAME_REGEX =
  /\b(swim|beach|coastal|floral|flame|shorts|halter|slippers|tank|villa|samba|sunny)\b/i;

function resolveFishingGearArchetype(itemId: string): StoreProduct3DArchetype {
  if (itemId.includes('rod')) return 'fishing_rod';
  if (itemId.includes('reel')) return 'fishing_reel';
  if (itemId.includes('lure')) return 'fishing_lure';
  if (itemId.includes('cooler')) return 'fishing_cooler';
  if (itemId.includes('sonar')) return 'fishing_sonar';
  return 'fishing_rod';
}

function cleanHarborPlayerTitle(rawName: string): string {
  return rawName.replace(/\s+NFT\b/gi, '').trim();
}

export function buildBeachfrontHarborDepartments(): Record<
  BeachfrontHarborDepartmentId,
  BeachfrontHarborDepartmentData
> {
  const defaultOptionTier = [{ id: 'standard', label: 'Standard', priceDeltaRespite: 0 }];

  // 1. Fishing Gear & Tackle (real MERCHANT_CATALOG_ITEMS for beach_house)
  const fishingGearItems: StoreCatalogItem[] = MERCHANT_CATALOG_ITEMS.filter(
    (m) => m.category === 'fishing_gear',
  ).map((m, idx) => {
    const isRespite = m.currency === 'RESPITE';
    const isGolden = m.id.includes('golden_poseidon');
    const cleanTitle = cleanHarborPlayerTitle(m.name);
    const subGroup = m.isEquippableRod
      ? 'Fishing Rods'
      : isRespite
        ? 'Collector Tackle'
        : 'Reels & Bait';
    return {
      id: `bh_gear_${m.id}`,
      slotIndex: idx,
      title: cleanTitle,
      categoryLabel: isRespite ? 'Collector Edition' : 'Harbor Tackle',
      description: m.description,
      basePriceRespite: isRespite ? m.basePrice : 0,
      priceCurrency: isRespite ? 'RESPITE' : 'CERCOIN',
      basePriceCercoin: isRespite ? undefined : m.basePrice,
      escrowStockCount: Math.max(1, m.initialStock),
      linkedInventoryItemId: m.id,
      archetype3d: resolveFishingGearArchetype(m.id),
      colorVariants: [
        {
          id: 'default',
          label: isGolden ? 'Sunlit Gold' : 'Lagoon Steel',
          primaryHex: isGolden ? '#D99B26' : '#0E8A96',
          secondaryHex: isGolden ? '#2B2118' : '#0F3D4C',
          accentHex: isGolden ? '#FDE68A' : '#EA6A47',
        },
      ],
      optionTiers: defaultOptionTier,
      externalUrl: '',
      externalCtaLabel: '',
      subGroupLabel: subGroup,
      previewSpecs: [
        { label: 'Type', value: m.isEquippableRod ? 'Equippable Fishing Rod' : 'Harbor Tackle' },
        { label: 'Tier', value: isRespite ? 'Collector Edition' : 'Harbor Standard' },
        { label: 'Delivery', value: 'My Things · Bag' },
        { label: 'Curated By', value: 'Kai · East Beach Pier' },
      ],
      isFeatured: idx < 3,
      isBestseller: idx < 4,
    };
  });

  // 2. Coastal & Resort Beachwear (curated from real 3D Wardrobe GLBs)
  const beachSlotDefs = [
    { key: 'top' as const, subGroup: 'Resort Tops', archetype: 'knit_cardigan' as StoreProduct3DArchetype },
    { key: 'bottoms' as const, subGroup: 'Swim & Shorts', archetype: 'pleated_dress' as StoreProduct3DArchetype },
    { key: 'shoes' as const, subGroup: 'Beach Footwear', archetype: 'leather_satchel' as StoreProduct3DArchetype },
    { key: 'hair' as const, subGroup: 'Coastal Hair', archetype: 'fedora_hat' as StoreProduct3DArchetype },
  ] as const;

  const beachwearItems: StoreCatalogItem[] = [];
  const seenBeachIds = new Set<string>();
  let bwIdx = 0;

  for (const def of beachSlotDefs) {
    const seenForSlot = new Set<string>();
    const combined: WardrobeCatalogItem[] = [];
    const rawSlotItems = partitionWardrobeCategoryItems(
      def.key,
      [],
      'all',
      'featured',
    ).allVisible;
    for (const w of rawSlotItems) {
      if (seenForSlot.has(w.id)) continue;
      seenForSlot.add(w.id);
      if (!w.glbPath) continue;
      const isCuratedBeach =
        BEACHWEAR_CURATED_IDS.has(w.id) || BEACHWEAR_NAME_REGEX.test(`${w.name} ${w.collection}`);
      if (!isCuratedBeach) continue;
      combined.push(w);
    }

    // Prioritize Kai's signature floral shirt & swim shorts first
    combined.sort((a, b) => {
      const aPri = BEACHWEAR_CURATED_IDS.has(a.id) ? 0 : 1;
      const bPri = BEACHWEAR_CURATED_IDS.has(b.id) ? 0 : 1;
      return aPri - bPri;
    });

    for (const w of combined) {
      if (seenBeachIds.has(w.id)) continue;
      seenBeachIds.add(w.id);
      const isFreeWear = w.priceCerbuck === 0 && !w.isStarterDefault;
      const itemCurrency = getWardrobeCatalogItemCurrency(w);
      const cercoinPrice = isFreeWear ? 0 : getWardrobeCatalogItemPriceCercoin(w);
      const respitePrice = isFreeWear ? 0 : getWardrobeCatalogItemPriceRespite(w);
      const fitLabel =
        w.gender === 'female' ? 'Women' : w.gender === 'male' ? 'Men' : 'Unisex';
      const displayName =
        w.id === 'bl_bl_m_o3_top'
          ? 'Kai Tropical Floral Shirt'
          : w.id === 'bl_bl_m_o3_legs'
            ? 'Sunset Flame Beach Shorts'
            : w.id === 'bl_bl_f_o3_legs'
              ? 'Sunny Resort Shorts'
              : w.id === 'new_player_f_top_halter'
                ? 'Summer Halter Top'
                : w.name;
      beachwearItems.push({
        id: `bh_bw_${w.id}`,
        slotIndex: bwIdx++,
        title: displayName,
        categoryLabel: `${def.subGroup} · ${fitLabel}`,
        description: `${displayName} — handpicked by Kai for sunny days along East Beach & the boardwalk. Preview in 3D before adding to your Wardrobe.`,
        basePriceRespite: itemCurrency === 'RESPITE' ? respitePrice : 0,
        priceCurrency: itemCurrency,
        basePriceCercoin: itemCurrency === 'CERCOIN' ? cercoinPrice : undefined,
        escrowStockCount: 99,
        linkedInventoryItemId: w.id,
        archetype3d: def.archetype,
        colorVariants: [
          {
            id: 'default',
            label: w.collection,
            primaryHex: w.swatchGradient[0] || '#0E8A96',
            secondaryHex: w.swatchGradient[1] || '#F0D8AE',
            accentHex: w.accentHex || '#EA6A47',
          },
        ],
        optionTiers: defaultOptionTier,
        externalUrl: '',
        externalCtaLabel: '',
        previewGlbPath: w.glbPath ?? undefined,
        subGroupLabel: def.subGroup,
        itemGender: w.gender,
        previewSpecs: [
          { label: 'Style', value: def.subGroup },
          { label: 'Fit', value: fitLabel },
          { label: 'Collection', value: 'East Beach Resort Edit' },
          { label: 'Delivery', value: isFreeWear ? 'Free Resort Wear' : 'Wardrobe' },
        ],
        isFeatured: bwIdx <= 4,
        isBestseller: bwIdx <= 4,
      });
    }
  }

  // 3. Beach Bar & Tropical Drinks (matches chalkboard behind Kai)
  const beachBarItems: StoreCatalogItem[] = BEACH_BAR_DRINK_ITEMS.map((drink, idx) => ({
    id: `bh_bar_${drink.id}`,
    slotIndex: idx,
    title: drink.name,
    categoryLabel: drink.tag,
    description: drink.description,
    basePriceRespite: 0,
    priceCurrency: 'CERCOIN',
    basePriceCercoin: drink.priceCercoin,
    escrowStockCount: 99,
    linkedInventoryItemId: drink.id,
    archetype3d: 'tropical_drink',
    colorVariants: [
      {
        id: 'default',
        label: drink.tag,
        primaryHex: drink.primaryHex,
        secondaryHex: drink.secondaryHex,
        accentHex: drink.accentHex,
      },
    ],
    optionTiers: defaultOptionTier,
    externalUrl: '',
    externalCtaLabel: '',
    subGroupLabel: idx < 3 ? 'Signature Blends' : 'Summer Coolers',
    previewSpecs: [
      { label: 'Category', value: 'Tropical Beach Drink' },
      { label: 'Serve Style', value: drink.tag },
      { label: 'NPC Gifting', value: 'Eligible Gift' },
      { label: 'Delivery', value: 'Personal Gift Bag' },
    ],
    isFeatured: idx < 3,
    isBestseller: idx < 4,
  }));

  return {
    fish_market: {
      id: 'fish_market',
      tabLabel: 'Fish Market',
      storeTag: 'BEACHFRONT HARBOR · CATCHES',
      storeTitle: 'Harbor Fish Market',
      storeSubtitle: 'SELL CATCHES · TROPHY BOARD · DAILY PRICES',
      heroTagsLine: 'SELL CATCHES · TROPHY BOARD · DAILY PRICES',
      stickyNoteLines: ['Curated by Kai', 'Fresh Daily Catch', 'East Beach Pier'],
      brandCategory: 'HARBOR FISH MARKET',
      items: [],
    },
    fishing_gear: {
      id: 'fishing_gear',
      tabLabel: 'Fishing Gear',
      storeTag: 'HARBOR TACKLE SHOP',
      storeTitle: 'Fishing Gear',
      storeSubtitle: 'RODS · REELS · LUMINOUS LURES · SONAR',
      heroTagsLine: 'RODS · REELS · LUMINOUS LURES · SONAR',
      stickyNoteLines: ['Curated by Kai', 'Rods & Tackle', 'Harbor Pier'],
      brandCategory: 'FISHING GEAR',
      items: fishingGearItems,
    },
    beachwear: {
      id: 'beachwear',
      tabLabel: 'Beachwear',
      storeTag: 'COASTAL RESORT WARDROBE',
      storeTitle: 'Beachwear',
      storeSubtitle: 'FLORAL SHIRTS · SWIM SHORTS · RESORT WEAR',
      heroTagsLine: 'FLORAL SHIRTS · SWIM SHORTS · RESORT WEAR',
      stickyNoteLines: ['Curated by Kai', 'Sunlit Beachwear', 'East Beach'],
      brandCategory: 'BEACHWEAR',
      items: beachwearItems,
    },
    beach_bar: {
      id: 'beach_bar',
      tabLabel: 'Beach Bar',
      storeTag: 'ICE COLD & NATURAL',
      storeTitle: 'Kai’s Beach Bar',
      storeSubtitle: 'FRESH COCONUT · MANGO SMOOTHIE · TROPICAL JUICE',
      heroTagsLine: 'FRESH COCONUT · MANGO SMOOTHIE · TROPICAL JUICE',
      stickyNoteLines: ['Curated by Kai', 'Ice Cold & Natural', 'Beach Bar'],
      brandCategory: 'BEACH BAR',
      items: beachBarItems,
    },
  };
}

export function createDistrictPlazaStorefrontConfig(
  plazaId: DistrictPlazaStoreId,
): LotStorefrontConfig {
  if (plazaId === 'WEST-PLAZA') {
    const depts = buildWestPlazaDepartments();
    return {
      lotId: 'WEST-PLAZA',
      buildingFormId: 'brick_rooftop_deck',
      customDioramaGlbPath: '/assets/buildings/shop_brick_rooftop_deck.glb',
      managerNpcName: 'Hana',
      managerRoleTitle: 'West Plaza Commercial & Lifestyle Manager',
      brandName: 'West Plaza Flagship',
      brandCategory: 'OUTFITS · VEHICLES · APARTMENTS · FURNITURE',
      heroHeadlineLines: ['West Plaza', 'Commercial', 'Hub'],
      heroTagsLine: depts.outfits.heroTagsLine,
      stickyNoteLines: depts.outfits.stickyNoteLines,
      seasonTag: depts.outfits.storeTag,
      seasonHeadline: depts.outfits.storeTitle,
      seasonSubtitle: depts.outfits.storeSubtitle,
      footerTagline: 'Managed by Hana · West Plaza Commercial Hub',
      defaultExternalUrl: 'https://solana.com',
      defaultExternalLabel: 'West Plaza Lookbook',
      items: depts.outfits.items,
      totalSettledOwnerRespite: 0,
      totalCityFeeRespite: 0,
      totalUnitsSold: 0,
      recentSales: [],
    };
  }

  if (plazaId === 'BEACHFRONT-HARBOR') {
    const harborDepts = buildBeachfrontHarborDepartments();
    return {
      lotId: 'BEACHFRONT-HARBOR',
      buildingFormId: 'canopy_storefront_2story',
      managerNpcName: 'Kai',
      managerRoleTitle: 'Beachfront Harbor · Fish Market & Beach Bar',
      brandName: 'Beachfront Harbor Hub',
      brandCategory: 'FISH MARKET · FISHING GEAR · BEACHWEAR · BEACH BAR',
      heroHeadlineLines: ['Beachfront', 'Harbor', 'Hub'],
      heroTagsLine: 'FISH MARKET · FISHING GEAR · BEACHWEAR · BEACH BAR',
      stickyNoteLines: ['Curated by Kai', 'Sunlit Coast ☀', 'Harbor Bar & Pier'],
      seasonTag: 'BEACHFRONT HARBOR',
      seasonHeadline: "Kai's Coastal Edit",
      seasonSubtitle: 'FISH MARKET · FISHING GEAR · BEACHWEAR · BEACH BAR',
      footerTagline: 'Managed by Kai · Beachfront Harbor Market',
      defaultExternalUrl: '',
      defaultExternalLabel: '',
      items: [
        ...harborDepts.fishing_gear.items.slice(0, 2),
        ...harborDepts.beachwear.items.slice(0, 1),
        ...harborDepts.beach_bar.items.slice(0, 1),
      ],
      totalSettledOwnerRespite: 0,
      totalCityFeeRespite: 0,
      totalUnitsSold: 0,
      recentSales: [],
    };
  }

  const centralDepts = buildCentralPlazaDepartments();
  return {
    lotId: 'CENTRAL-PLAZA',
    buildingFormId: 'brick_rooftop_deck',
    customDioramaGlbPath: '/assets/buildings/bites_sips_pavilion.glb',
    managerNpcName: 'Nadia',
    managerRoleTitle: 'Central Plaza Hospitality & Lifestyle Manager',
    brandName: 'Central Plaza Lifestyle Hub',
    brandCategory: 'GLOW · CERRIA BITES & SIPS · RED STUDIO',
    heroHeadlineLines: ['Central Plaza', 'Lifestyle', 'Hub'],
    heroTagsLine: 'GLOW · CERRIA BITES & SIPS · RED STUDIO',
    stickyNoteLines: ['Curated by Nadia', 'Beauty & Gifts ♥', 'Motion Studio'],
    seasonTag: 'CENTRAL PLAZA HUB',
    seasonHeadline: "Nadia's Plaza Edit",
    seasonSubtitle: 'GLOW · CERRIA BITES & SIPS · RED STUDIO',
    footerTagline: 'Managed by Nadia · Central Plaza Lifestyle Hub',
    defaultExternalUrl: '',
    defaultExternalLabel: '',
    items: centralDepts.bites_sips.items,
    totalSettledOwnerRespite: 0,
    totalCityFeeRespite: 0,
    totalUnitsSold: 0,
    recentSales: [],
  };
}

/**
 * Detects untouched legacy mockup defaults (e.g. Circuit & Byte / Future Tech & Sound)
 * so existing lots cleanly upgrade to the neutral "In Development" storefront state
 * unless the owner explicitly customized their shop.
 */
export function isLegacyMockupStorefrontConfig(
  cfg: Partial<LotStorefrontConfig> | null | undefined,
): boolean {
  if (!cfg || cfg.userCustomized) return false;
  if (
    cfg.lotId === 'WEST-PLAZA' ||
    cfg.lotId === 'CENTRAL-PLAZA' ||
    cfg.lotId === 'BEACHFRONT-HARBOR'
  )
    return false;
  const brand = (cfg.brandName ?? '').trim();
  const h0 = cfg.heroHeadlineLines?.[0] ?? '';
  return (
    brand.startsWith('Circuit & Byte') ||
    brand.startsWith('Maison Botanica') ||
    brand.startsWith('Atelier & Boutique') ||
    (h0 === 'Future' && cfg.seasonHeadline === 'Next-Gen Tech') ||
    (h0 === 'Crafted' && cfg.seasonHeadline === 'Morning Rituals') ||
    (h0 === 'Tailored' && cfg.seasonHeadline === 'Tailored Style')
  );
}

/**
 * Only the building owner (not in visitor-preview mode) may edit storefront
 * banners, modal titles, or settings on a player shop building.
 */
export function canEditStorefrontConfig(params: {
  lotId: string;
  isOwner: boolean;
  previewAsVisitor?: boolean;
}): boolean {
  if (
    params.lotId === 'WEST-PLAZA' ||
    params.lotId === 'CENTRAL-PLAZA' ||
    params.lotId === 'BEACHFRONT-HARBOR'
  ) {
    return false;
  }
  return Boolean(params.isOwner) && !Boolean(params.previewAsVisitor);
}

export function createDefaultLotStorefrontConfig(
  lotId: string,
  buildingFormId: ShopBuildingFormId,
): LotStorefrontConfig {
  if (
    lotId === 'WEST-PLAZA' ||
    lotId === 'CENTRAL-PLAZA' ||
    lotId === 'BEACHFRONT-HARBOR'
  ) {
    return createDistrictPlazaStorefrontConfig(lotId);
  }
  const lotSpec = CITY_RENTAL_LOTS.find((l) => l.slotId === lotId);
  const shortCode = lotSpec?.shortCode ?? 'N-01';

  return {
    lotId,
    buildingFormId,
    brandName: `My Storefront ${shortCode}`,
    brandCategory: 'STOREFRONT · IN DEVELOPMENT',
    heroHeadlineLines: ['Storefront', 'Under', 'Development'],
    heroTagsLine: 'OWNER CUSTOMIZABLE · TRADING IN DEV',
    stickyNoteLines: ['Owner Editable:', 'Banner & Title ✓', 'Shop Slots In Dev'],
    seasonTag: 'IN DEVELOPMENT',
    seasonHeadline: 'Storefront In Development',
    seasonSubtitle: 'ATELIER DROP RESALE & OPEN STALLS COMING SOON',
    footerTagline: 'Player Storefront · In Development',
    defaultExternalUrl: '',
    defaultExternalLabel: '',
    items: [],
    bannerTheme: buildingFormId === 'glass_corner_3story' ? 'dark' : 'cream',
    userCustomized: false,
    totalSettledOwnerRespite: 0,
    totalCityFeeRespite: 0,
    totalUnitsSold: 0,
    recentSales: [],
  };
}

export type StorefrontCatalogMap = Record<string, LotStorefrontConfig>;

export function loadPersistedStorefrontCatalogMap(): StorefrontCatalogMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SHOP_STOREFRONT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StorefrontCatalogMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function savePersistedStorefrontCatalogMap(map: StorefrontCatalogMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHOP_STOREFRONT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

export function resolveLotStorefrontConfig(
  map: StorefrontCatalogMap,
  lotId: string,
  buildingFormId: ShopBuildingFormId,
): LotStorefrontConfig {
  const existing = map[lotId];
  if (
    lotId === 'WEST-PLAZA' ||
    lotId === 'CENTRAL-PLAZA' ||
    lotId === 'BEACHFRONT-HARBOR'
  ) {
    const fresh = createDistrictPlazaStorefrontConfig(lotId);
    if (existing) {
      return {
        ...fresh,
        totalSettledOwnerRespite: existing.totalSettledOwnerRespite || 0,
        totalCityFeeRespite: existing.totalCityFeeRespite || 0,
        totalUnitsSold: existing.totalUnitsSold || 0,
        recentSales: existing.recentSales ?? [],
      };
    }
    return fresh;
  }
  if (
    existing &&
    existing.buildingFormId === buildingFormId &&
    !isLegacyMockupStorefrontConfig(existing)
  ) {
    return {
      ...existing,
      items: Array.isArray(existing.items) ? existing.items : [],
    };
  }
  const fresh = createDefaultLotStorefrontConfig(lotId, buildingFormId);
  if (existing) {
    return {
      ...fresh,
      totalSettledOwnerRespite: existing.totalSettledOwnerRespite || 0,
      totalCityFeeRespite: existing.totalCityFeeRespite || 0,
      totalUnitsSold: existing.totalUnitsSold || 0,
      recentSales: existing.recentSales ?? [],
    };
  }
  return fresh;
}

export function computeAtomicSaleSettlement(grossRespite: number): {
  grossRespite: number;
  ownerSettledRespite: number;
  cityFeeRespite: number;
} {
  const cleanGross = Math.max(0, Math.round(grossRespite));
  const cityFeeRespite = Math.max(
    1,
    Math.round((cleanGross * STORE_CITY_TREASURY_FEE_BPS) / 10000),
  );
  const ownerSettledRespite = Math.max(0, cleanGross - cityFeeRespite);
  return {
    grossRespite: cleanGross,
    ownerSettledRespite,
    cityFeeRespite,
  };
}

export interface WalletInventoryStockCandidate {
  catalogItemId: string;
  title: string;
  categoryLabel: string;
  suggestedPriceRespite: number;
  archetype3d: StoreProduct3DArchetype;
  description: string;
}

const WALLET_ASSET_CATALOG_PRESETS: Readonly<Record<string, WalletInventoryStockCandidate>> = {
  fashion_autumn_trench: {
    catalogItemId: 'fashion_autumn_trench',
    title: 'Autumn Heritage Trench',
    categoryLabel: 'COLLECTOR APPAREL',
    suggestedPriceRespite: 135,
    archetype3d: 'tailored_coat',
    description: 'Authenticated wardrobe trench piece stocked directly from owner wallet vault.',
  },
  fashion_velvet_blazer: {
    catalogItemId: 'fashion_velvet_blazer',
    title: 'Velvet Evening Blazer',
    categoryLabel: 'COLLECTOR APPAREL',
    suggestedPriceRespite: 95,
    archetype3d: 'classic_blazer',
    description: 'Tailored evening jacket locked in storefront escrow for instant settlement.',
  },
  scooter_vespa_mint: {
    catalogItemId: 'scooter_vespa_mint',
    title: 'Mint Collector Edition Kit',
    categoryLabel: 'MOBILITY & GEAR',
    suggestedPriceRespite: 210,
    archetype3d: 'pro_gamepad',
    description: 'Verified citizen mobility & controller kit stocked from owner My Things vault.',
  },
  furniture_arcade_cabinet: {
    catalogItemId: 'furniture_arcade_cabinet',
    title: 'Retro Neon Gaming Rig',
    categoryLabel: 'COLLECTOR HARDWARE',
    suggestedPriceRespite: 165,
    archetype3d: 'ultrabook_laptop',
    description: 'Collector-grade interactive hardware unit backed 1:1 in store escrow.',
  },
};

export function buildOwnerWalletStockCandidates(
  ownedCatalogItemIds: readonly string[],
): WalletInventoryStockCandidate[] {
  const out: WalletInventoryStockCandidate[] = [];
  const seen = new Set<string>();
  const shopFormCatalogIds = new Set(
    Object.values(SHOP_BUILDING_FORMS).map((f) => f.catalogItemId),
  );

  for (const id of ownedCatalogItemIds) {
    if (!id || seen.has(id) || shopFormCatalogIds.has(id)) continue;
    seen.add(id);
    const preset = WALLET_ASSET_CATALOG_PRESETS[id];
    if (preset) {
      out.push(preset);
      continue;
    }
    const cleanTitle = id
      .replace(/^(fashion_|furniture_|scooter_|item_|cafe_)/i, '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const isTech = /arcade|neon|cyber|scooter| audio|speaker|phone/i.test(id);
    const isBotanical = /cafe|coffee|tea|plant|sofa|lamp|oak/i.test(id);
    out.push({
      catalogItemId: id,
      title: cleanTitle || 'Digital Collector Asset',
      categoryLabel: isTech
        ? 'DIGITAL HARDWARE'
        : isBotanical
          ? 'ARTISAN COLLECTIBLE'
          : 'WARDROBE & EDITION',
      suggestedPriceRespite: isTech ? 120 : 65,
      archetype3d: isTech
        ? 'anc_headset'
        : isBotanical
          ? 'pourover_carafe'
          : 'leather_satchel',
      description: `Verified digital asset (${cleanTitle}) deposited from the store owner's wallet into Store Escrow for instant atomic purchase.`,
    });
  }

  return out;
}
