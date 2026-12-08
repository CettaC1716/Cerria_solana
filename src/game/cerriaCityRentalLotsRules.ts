import type { IndividualCommanderBaseState } from './cerriaRules';
import { MODEL_ESTATE_BASE_PLOT_SPEC, isCommanderBasePlotActive } from './cerriaRules';

/**
 * ============================================================================
 * CERRIA — COMMERCIAL BLOCK LAYOUT, SHOP BUILDING SPECS & RENTAL LOTS
 * ============================================================================
 * Locked Owner Decisions (26 Nov):
 * - Sold item is the building's FORM, never a business type.
 * - Buildings are player-owned items placed on developer-owned rented land.
 *   Land is NEVER sold or deeded. Apartments/deeds are a separate layer.
 * - Lot geometry: 15.0m x 15.0m. PACKAGE STANDARD (Owner decision 27 Nov 2026):
 *   the former 9.6m x 9.6m shell envelope is RETIRED for catalog buildings.
 *   A catalog building is a complete package (building + its own paving) of at
 *   most 14.0m x 14.0m, placed CENTRED on the lot (no rear shift); the
 *   package's own paving is the lot surface treatment. Buildings never touch.
 * - Block layout: 4 blocks of 4 lots (16 total) between widened avenues
 *   (Roads 1, 3, 5 at x = -60, 0, +60 widened to 10.4m; divider Roads 2 & 4
 *   at x = -30, +30 closed). Inside each block, lots sit back-to-back on the
 *   block's center line (x = -30 or x = +30): 2 left lots face WEST, 2 right
 *   lots face EAST.
 */

export type CityRentalLotStatus = 'available' | 'rented' | 'grace' | 'freeing';

export type CityRentalLotSide = 'north' | 'south';
export type CityRentalLotRow = 'front' | 'rear';
export type CityRentalLotFacing = 'west' | 'east';
export type CommercialBlockId = 'block-nw' | 'block-ne' | 'block-sw' | 'block-se';

/**
 * The 3 purchasable Shop Building Forms — named strictly by architectural FORM.
 * Empty neutral interiors, blank default rooftop billboard.
 */
export type ShopBuildingFormId =
  | 'glass_corner_3story'
  | 'canopy_storefront_2story'
  | 'brick_rooftop_deck';

/** Legacy alias preserved for backward compatibility with older callers. */
export type StandardShopShellVariantId = ShopBuildingFormId;

export interface ShopBillboardMeshSpec {
  readonly meshName: 'rooftop_billboard_face';
  readonly materialName: 'rooftop_billboard_mat';
  readonly defaultColorHex: string;
  readonly aspectRatio: number;
  readonly textureWidthPx: number;
  readonly textureHeightPx: number;
}

export const SHOP_BILLBOARD_MESH_SPEC: ShopBillboardMeshSpec = {
  meshName: 'rooftop_billboard_face',
  materialName: 'rooftop_billboard_mat',
  defaultColorHex: '#e5e7eb',
  aspectRatio: 4.0,
  textureWidthPx: 1024,
  textureHeightPx: 256,
} as const;

/**
 * Exact raw GLB local coordinates of each building's front rooftop screen backing
 * (`Blank_Screen_Panel`, `Sign_Rooftop_Blank_Canvas`, `Billboard_Blank`), with a safe
 * front Z clearance (+0.014..+0.015 raw units) so custom billboards fill 100% of the
 * rooftop frame edge-to-edge with zero side gaps, zero top truss overlap, and zero Z-fighting.
 */
export const SHOP_BILLBOARD_RAW_QUAD_BY_FORM: Readonly<
  Record<
    ShopBuildingFormId,
    {
      width: number;
      height: number;
      centerX: number;
      centerY: number;
      frontZ: number;
    }
  >
> = {
  glass_corner_3story: {
    width: 7.9,
    height: 1.76,
    centerX: 0,
    centerY: 8.81,
    frontZ: 4.676,
  },
  canopy_storefront_2story: {
    width: 6.48,
    height: 1.54,
    centerX: 0,
    centerY: 9.42,
    frontZ: 3.785,
  },
  brick_rooftop_deck: {
    width: 6.44,
    height: 1.76,
    centerX: -0.05,
    centerY: 8.26,
    frontZ: 3.705,
  },
} as const;

export interface ShopWallColliderLocalSpec {
  centerX: number;
  centerZ: number;
  halfX: number;
  halfZ: number;
  heightY: number;
}

export interface ShopBuildingFormSpec {
  id: ShopBuildingFormId;
  catalogItemId: string;
  tokenId: string;
  /** Working name strictly by architectural FORM (never a business type). */
  name: string;
  subtitle: string;
  stories: 2 | 3;
  /** Scale multiplier applied to raw GLB so building + paving fills the 20m x 20m commercial lot. */
  glbScale: number;
  /** Vertical grounding offset (m) aligning GLB paving top cleanly onto the +0.105m lot terrace. */
  glbGroundOffsetY: number;
  /** Solid wall-only OBB collider in local scaled building space (outer paving remains walkable). */
  wallColliderLocal: ShopWallColliderLocalSpec;
  footprintWidthM: number;
  footprintDepthM: number;
  heightM: number;
  /** Starting catalog price in RESPITE (super-admin editable in commercial config). */
  defaultPriceRespite: number;
  glbPath: string;
  renderImagePath: string;
  materialNotes: string;
  billboard: {
    widthM: number;
    heightM: number;
    centerYM: number;
    offsetFrontZM: number;
  };
  palette: {
    wallHex: string;
    trimHex: string;
    roofHex: string;
    accentHex: string;
  };
}

export const CITY_RENTAL_LOT_SIZE_M = {
  width: 20.0,
  depth: 20.0,
  halfWidth: 10.0,
  halfDepth: 10.0,
  areaSqM: 400.0,
} as const;

export const STANDARD_SHOP_FOOTPRINT_SPEC = {
  /** Full-lot architectural package envelope (building + distinct building paving inside 20m x 20m lot). */
  width: 19.6,
  depth: 19.6,
  halfWidth: 9.8,
  halfDepth: 9.8,
  areaSqM: 384.16,
  /** 384.16 / 400.0 = 0.9604 (96.04% maximum coverage inside the 20m x 20m lot) */
  lotCoverageRatio: (19.6 * 19.6) / (20.0 * 20.0),
  maxAllowedCoverageRatio: (19.6 * 19.6) / (20.0 * 20.0),
  /**
   * Local Z offset along the lot's road-facing forward axis (+localZ = front toward avenue).
   * Package standard: buildings are placed CENTRED on the 20m lot, so the offset is 0.
   * Per-form margins are (20 - footprint) / 2 on every side (0.2m minimum reveal border).
   */
  localDepthOffsetTowardRearM: 0,
  sideMarginM: 0.2,
  rearMarginM: 0.2,
  frontApronMarginM: 0.2,
  /** Awning/canopy protrusions are part of the measured package bounds, never extra. */
  maxAwningProtrusionM: 0,
} as const;

/**
 * Commercial Block Avenue & 4-Sided Curbed Block Sidewalk Geometry:
 * - Divider Roads 2 (x = -30) and 4 (x = +30) are CLOSED and become the block center lines.
 * - Avenues 1 (x = -60), 3 (x = 0), and 5 (x = +60) are WIDENED to 10.4m (half-width 5.2m).
 * - Each of the 4 blocks spans 49.6m x 48.17m (asphalt-to-asphalt) with a continuous 4-sided
 *   tram-style curbed city sidewalk framing an inner 40.0m x 40.0m pad completely filled by
 *   four 20.0m x 20.0m commercial shop lots (zero leftover grass margin).
 */
export const COMMERCIAL_AVENUE_SPEC = {
  widenedAvenueXs: [-60.0, 0.0, 60.0] as const,
  closedDividerRoadXs: [-30.0, 30.0] as const,
  /** Roadway half-width = 5.2m (10.4m asphalt roadway) */
  widenedHalfWidthM: 5.2,
  widenedFullWidthM: 10.4,
  /** Continuous curbed tram-style block sidewalk width along E/W avenues (4.80m each side) */
  sidewalkWidthM: 4.8,
  /** Tram-ring front block sidewalk width (matches 4.40m zebra crosswalks) */
  tramSidewalkWidthM: 4.4,
  /** Rear collector road block sidewalk width (|z| in [100.33 .. 104.10]) */
  rearSidewalkWidthM: 3.77,
  totalAvenueCrossSectionWidthM: 20.0,
  sidewalkInnerOffsetFromCenterM: 5.2,
  sidewalkOuterOffsetFromCenterM: 10.0,
  sidewalkCenterOffsetFromAvenueM: 7.6,
  /** Sidewalks run the full length of each commercial block (|z| in [55.93 .. 104.10]) */
  sidewalkZRangeAbs: { minAbsZ: 55.93, maxAbsZ: 104.1 } as const,
  /** Inner 40.0m Z span of the 2x2 commercial lots inside each block */
  blockInnerZRangeAbs: { minAbsZ: 60.33, maxAbsZ: 100.33 } as const,
  blockCenterXs: [-30.0, 30.0] as const,
  northRowZs: [-70.33, -90.33] as const,
  southRowZs: [70.33, 90.33] as const,
  blockZSpan: { minAbsZ: 52.0, maxAbsZ: 108.0 } as const,
} as const;

export interface CommercialBlockPerimeterSpec {
  blockId: CommercialBlockId;
  side: CityRentalLotSide;
  xOuterMin: number;
  xOuterMax: number;
  zOuterMin: number;
  zOuterMax: number;
  xInnerMin: number;
  xInnerMax: number;
  zInnerMin: number;
  zInnerMax: number;
}

export const COMMERCIAL_BLOCK_PERIMETERS: readonly CommercialBlockPerimeterSpec[] = [
  {
    blockId: 'block-nw',
    side: 'north',
    xOuterMin: -54.8,
    xOuterMax: -5.2,
    zOuterMin: -104.1,
    zOuterMax: -55.93,
    xInnerMin: -50.0,
    xInnerMax: -10.0,
    zInnerMin: -100.33,
    zInnerMax: -60.33,
  },
  {
    blockId: 'block-ne',
    side: 'north',
    xOuterMin: 5.2,
    xOuterMax: 54.8,
    zOuterMin: -104.1,
    zOuterMax: -55.93,
    xInnerMin: 10.0,
    xInnerMax: 50.0,
    zInnerMin: -100.33,
    zInnerMax: -60.33,
  },
  {
    blockId: 'block-sw',
    side: 'south',
    xOuterMin: -54.8,
    xOuterMax: -5.2,
    zOuterMin: 55.93,
    zOuterMax: 104.1,
    xInnerMin: -50.0,
    xInnerMax: -10.0,
    zInnerMin: 60.33,
    zInnerMax: 100.33,
  },
  {
    blockId: 'block-se',
    side: 'south',
    xOuterMin: 5.2,
    xOuterMax: 54.8,
    zOuterMin: 55.93,
    zOuterMax: 104.1,
    xInnerMin: 10.0,
    xInnerMax: 50.0,
    zInnerMin: 60.33,
    zInnerMax: 100.33,
  },
] as const;

export interface CommercialSidewalkStripSpec {
  id: string;
  avenueX: number;
  sideOfAvenue: 'west' | 'east';
  centerX: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  widthM: number;
  lengthM: number;
  districtSide: 'north' | 'south';
}

export const COMMERCIAL_SIDEWALK_STRIPS: readonly CommercialSidewalkStripSpec[] = (() => {
  const strips: CommercialSidewalkStripSpec[] = [];
  const { widenedAvenueXs, sidewalkInnerOffsetFromCenterM, sidewalkOuterOffsetFromCenterM, sidewalkWidthM, sidewalkZRangeAbs } =
    COMMERCIAL_AVENUE_SPEC;
  const len = +(sidewalkZRangeAbs.maxAbsZ - sidewalkZRangeAbs.minAbsZ).toFixed(3);
  for (const districtSide of ['north', 'south'] as const) {
    const minZ = districtSide === 'north' ? -sidewalkZRangeAbs.maxAbsZ : sidewalkZRangeAbs.minAbsZ;
    const maxZ = districtSide === 'north' ? -sidewalkZRangeAbs.minAbsZ : sidewalkZRangeAbs.maxAbsZ;
    for (const avenueX of widenedAvenueXs) {
      for (const sideOfAvenue of ['west', 'east'] as const) {
        // Only build sidewalks on sides that front a commercial block (x in [-60..+60])
        if (avenueX === -60 && sideOfAvenue === 'west') continue;
        if (avenueX === 60 && sideOfAvenue === 'east') continue;
        const sign = sideOfAvenue === 'east' ? 1 : -1;
        const a = avenueX + sign * sidewalkInnerOffsetFromCenterM;
        const b = avenueX + sign * sidewalkOuterOffsetFromCenterM;
        strips.push({
          id: `sidewalk_${districtSide}_${avenueX}_${sideOfAvenue}`,
          avenueX,
          sideOfAvenue,
          centerX: (a + b) * 0.5,
          minX: Math.min(a, b),
          maxX: Math.max(a, b),
          minZ,
          maxZ,
          widthM: sidewalkWidthM,
          lengthM: len,
          districtSide,
        });
      }
    }
  }
  return strips;
})();

export interface CommercialSidewalkWaypoint {
  x: number;
  z: number;
  sidewalkId: string;
}

/** Pedestrian patrol waypoints running cleanly down the center of each 2m commercial sidewalk. */
export const COMMERCIAL_SIDEWALK_PATROL_WAYPOINTS: readonly CommercialSidewalkWaypoint[] =
  COMMERCIAL_SIDEWALK_STRIPS.flatMap((strip) => [
    { x: strip.centerX, z: strip.minZ + 2.0, sidewalkId: strip.id },
    { x: strip.centerX, z: (strip.minZ + strip.maxZ) * 0.5, sidewalkId: strip.id },
    { x: strip.centerX, z: strip.maxZ - 2.0, sidewalkId: strip.id },
  ]);

export const SHOP_BUILDING_FORMS: Readonly<Record<ShopBuildingFormId, ShopBuildingFormSpec>> = {
  glass_corner_3story: {
    id: 'glass_corner_3story',
    catalogItemId: 'shop_glass_corner_3story',
    tokenId: 'nep245:shop_building:glass_corner_3story',
    name: 'Glass Corner 3-Story',
    subtitle: 'Three-story concrete and glass corner tower with rooftop solar panels and front sign band',
    stories: 3,
    glbScale: 1.44,
    glbGroundOffsetY: -0.105,
    wallColliderLocal: { centerX: 0, centerZ: 0, halfX: 6.91, halfZ: 6.91, heightY: 16.5 },
    footprintWidthM: 19.3,
    footprintDepthM: 19.3,
    heightM: 18.72,
    defaultPriceRespite: 250,
    glbPath: '/assets/buildings/shop_glass_corner_3story.glb',
    renderImagePath: '/assets/buildings/renders/shop_glass_corner_3story.png',
    materialNotes:
      'Light architectural concrete frame and core, full-height corner display glazing with bronze mullions, dark steel rooftop frame with solar panels and satellite dish, and a blank front sign band holding the neutral default billboard.',
    billboard: {
      widthM: 11.38,
      heightM: 2.53,
      centerYM: 12.58,
      offsetFrontZM: 6.73,
    },
    palette: {
      wallHex: '#e8e4dc',
      trimHex: '#2c323d',
      roofHex: '#525b68',
      accentHex: '#7dd3fc',
    },
  },
  canopy_storefront_2story: {
    id: 'canopy_storefront_2story',
    catalogItemId: 'shop_canopy_storefront_2story',
    tokenId: 'nep245:shop_building:canopy_storefront_2story',
    name: 'Canopy Storefront 2-Story',
    subtitle: 'Two-story limestone facade with dark metal wrap-around canopy and rooftop billboard',
    stories: 2,
    glbScale: 1.46,
    glbGroundOffsetY: 0.105,
    wallColliderLocal: { centerX: 0, centerZ: 0, halfX: 6.79, halfZ: 6.79, heightY: 13.5 },
    footprintWidthM: 19.39,
    footprintDepthM: 19.39,
    heightM: 15.1,
    defaultPriceRespite: 200,
    glbPath: '/assets/buildings/shop_canopy_storefront_2story.glb',
    renderImagePath: '/assets/buildings/renders/shop_canopy_storefront_2story.png',
    materialNotes:
      'Cream limestone stucco upper story with framed rectangular windows, dark charcoal steel & frosted-glass cantilevered storefront canopy, double glass entrance doors, and horizontal rooftop banner billboard.',
    billboard: {
      widthM: 9.46,
      heightM: 2.25,
      centerYM: 13.86,
      offsetFrontZM: 5.53,
    },
    palette: {
      wallHex: '#f2eadb',
      trimHex: '#252a34',
      roofHex: '#434a54',
      accentHex: '#93c5fd',
    },
  },
  brick_rooftop_deck: {
    id: 'brick_rooftop_deck',
    catalogItemId: 'shop_brick_rooftop_deck',
    tokenId: 'nep245:shop_building:brick_rooftop_deck',
    name: 'Brick Block with Rooftop Deck',
    subtitle: 'Two-story brick and concrete shell with timber rooftop terrace and rooftop billboard',
    stories: 2,
    glbScale: 1.52,
    glbGroundOffsetY: -0.115,
    wallColliderLocal: { centerX: 0, centerZ: 0, halfX: 6.54, halfZ: 6.54, heightY: 12.5 },
    footprintWidthM: 19.15,
    footprintDepthM: 19.15,
    heightM: 14.37,
    defaultPriceRespite: 200,
    glbPath: '/assets/buildings/shop_brick_rooftop_deck.glb',
    renderImagePath: '/assets/buildings/renders/shop_brick_rooftop_deck.png',
    materialNotes:
      'Ground-floor concrete frame with clear glass storefront, terracotta brick upper story with multi-pane industrial windows, timber-planked rooftop terrace, blank fascia signboard, and panoramic rooftop billboard with spotlights.',
    billboard: {
      widthM: 9.79,
      heightM: 2.68,
      centerYM: 12.44,
      offsetFrontZM: 5.63,
    },
    palette: {
      wallHex: '#a85742',
      trimHex: '#282c34',
      roofHex: '#c49a6c',
      accentHex: '#d6d0c4',
    },
  },
} as const;

export const SHOP_BUILDING_FORM_IDS: readonly ShopBuildingFormId[] = [
  'glass_corner_3story',
  'canopy_storefront_2story',
  'brick_rooftop_deck',
] as const;

export const STANDARD_SHOP_SHELL_VARIANTS = SHOP_BUILDING_FORMS;

/**
 * Shared Commercial Config (single backend source of truth, all fields editable by super admin).
 * Golden rule: a price change ONLY affects NEW rentals; active rentals lock their rate for the term.
 */
export interface CommercialSystemConfig {
  rentPriceRespite: number;
  rentTermDays: number;
  gracePeriodDays: number;
  /** Extension always adds `rentTermDays` from the current term expiry (never truncating remaining time). */
  extensionCountedFromExpiry: true;
  /** Short-lived validity window for server-signed rent price quotes (seconds). */
  quoteExpirySeconds: number;
  buildingPricesRespite: Record<ShopBuildingFormId, number>;
  updatedAtIso?: string;
  updatedByWallet?: string | null;
}

export const DEFAULT_COMMERCIAL_CONFIG: Readonly<CommercialSystemConfig> = {
  rentPriceRespite: 50,
  rentTermDays: 30,
  gracePeriodDays: 3,
  extensionCountedFromExpiry: true,
  quoteExpirySeconds: 300,
  buildingPricesRespite: {
    glass_corner_3story: 250,
    canopy_storefront_2story: 200,
    brick_rooftop_deck: 200,
  },
} as const;

export interface CityRentalLotSpec {
  /** Stable slot identifier ('lot-n-01'..'lot-n-08', 'lot-s-01'..'lot-s-08') */
  slotId: string;
  /** Short display code ('N-01'..'N-08', 'S-01'..'S-08') */
  shortCode: string;
  /** 0..15 index */
  index: number;
  /** Commercial 4-lot block identifier ('block-nw' | 'block-ne' | 'block-sw' | 'block-se') */
  blockId: CommercialBlockId;
  side: CityRentalLotSide;
  row: CityRentalLotRow;
  /** Cardinal avenue facing inside the block ('west' for left 2 lots, 'east' for right 2 lots) */
  facing: CityRentalLotFacing;
  /** 0..3 west-to-east column bay index */
  bayIndex: 0 | 1 | 2 | 3;
  /** World X center in meters (-37.5, -22.5, +22.5, +37.5) */
  x: number;
  /** World Z center in meters (-71.0, -89.0, +71.0, +89.0) */
  z: number;
  /** Lot width (X span) in meters = 15.0 */
  width: number;
  /** Lot depth (Z span) in meters = 15.0 */
  depth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /**
   * Avenue-facing orientation yaw in radians so local +Z points toward the lot's avenue:
   * - facing === 'west' => local +Z points toward -World X (`-Math.PI / 2`)
   * - facing === 'east' => local +Z points toward +World X (`+Math.PI / 2`)
   */
  facingYaw: number;
  /** Unit normal vector (nx, nz) pointing from lot center toward the avenue */
  frontDirX: number;
  frontDirZ: number;
  /** Avenue reference ('West Avenue' | 'Central Avenue' | 'East Avenue') */
  facingRoadLabel: string;
  /** World X center of the widened avenue this lot faces (-60, 0, or +60) */
  facingAvenueX: number;
  /** Default showcase building form for fit preview */
  buildingVariantId: ShopBuildingFormId;
  /** Legacy bay team ('red' for north, 'blue' for south) and commander pad index (0..3) */
  legacyBayTeam: 'red' | 'blue';
  legacyBayIndex: 0 | 1 | 2 | 3;
}

const BLOCK_COLUMNS: ReadonlyArray<{
  bayIndex: 0 | 1 | 2 | 3;
  x: number;
  facing: CityRentalLotFacing;
  frontDirX: number;
  facingYaw: number;
  facingRoadLabel: string;
  facingAvenueX: number;
  blockSide: 'w' | 'e';
}> = [
  {
    bayIndex: 0,
    x: -40.0,
    facing: 'west',
    frontDirX: -1,
    facingYaw: -Math.PI / 2,
    facingRoadLabel: 'West Avenue',
    facingAvenueX: -60.0,
    blockSide: 'w',
  },
  {
    bayIndex: 1,
    x: -20.0,
    facing: 'east',
    frontDirX: 1,
    facingYaw: Math.PI / 2,
    facingRoadLabel: 'Central Avenue',
    facingAvenueX: 0.0,
    blockSide: 'w',
  },
  {
    bayIndex: 2,
    x: 20.0,
    facing: 'west',
    frontDirX: -1,
    facingYaw: -Math.PI / 2,
    facingRoadLabel: 'Central Avenue',
    facingAvenueX: 0.0,
    blockSide: 'e',
  },
  {
    bayIndex: 3,
    x: 40.0,
    facing: 'east',
    frontDirX: 1,
    facingYaw: Math.PI / 2,
    facingRoadLabel: 'East Avenue',
    facingAvenueX: 60.0,
    blockSide: 'e',
  },
];

function buildCityRentalLotsManifest(): readonly CityRentalLotSpec[] {
  const lots: CityRentalLotSpec[] = [];
  const w = CITY_RENTAL_LOT_SIZE_M.width;
  const d = CITY_RENTAL_LOT_SIZE_M.depth;
  const hw = CITY_RENTAL_LOT_SIZE_M.halfWidth;
  const hd = CITY_RENTAL_LOT_SIZE_M.halfDepth;

  let idx = 0;

  // 1. NORTH BLOCKS (block-nw & block-ne, 8 lots total: inner row z = -71.0, outer row z = -89.0)
  const northRows: ReadonlyArray<{ row: CityRentalLotRow; z: number }> = [
    { row: 'front', z: COMMERCIAL_AVENUE_SPEC.northRowZs[0] },
    { row: 'rear', z: COMMERCIAL_AVENUE_SPEC.northRowZs[1] },
  ];
  for (let rIdx = 0; rIdx < northRows.length; rIdx++) {
    const rSpec = northRows[rIdx];
    for (let bIdx = 0; bIdx < BLOCK_COLUMNS.length; bIdx++) {
      const col = BLOCK_COLUMNS[bIdx];
      const slotNum = rIdx * 4 + bIdx + 1;
      const variantId = SHOP_BUILDING_FORM_IDS[(slotNum - 1) % SHOP_BUILDING_FORM_IDS.length];
      const redCommanderIdx = (3 - bIdx) as 0 | 1 | 2 | 3;
      const blockId: CommercialBlockId = col.blockSide === 'w' ? 'block-nw' : 'block-ne';
      lots.push({
        slotId: `lot-n-0${slotNum}`,
        shortCode: `N-0${slotNum}`,
        index: idx++,
        blockId,
        side: 'north',
        row: rSpec.row,
        facing: col.facing,
        bayIndex: col.bayIndex,
        x: col.x,
        z: rSpec.z,
        width: w,
        depth: d,
        minX: col.x - hw,
        maxX: col.x + hw,
        minZ: rSpec.z - hd,
        maxZ: rSpec.z + hd,
        facingYaw: col.facingYaw,
        frontDirX: col.frontDirX,
        frontDirZ: 0,
        facingRoadLabel: col.facingRoadLabel,
        facingAvenueX: col.facingAvenueX,
        buildingVariantId: variantId,
        legacyBayTeam: 'red',
        legacyBayIndex: redCommanderIdx,
      });
    }
  }

  // 2. SOUTH BLOCKS (block-sw & block-se, 8 lots total: inner row z = +71.0, outer row z = +89.0)
  const southRows: ReadonlyArray<{ row: CityRentalLotRow; z: number }> = [
    { row: 'front', z: COMMERCIAL_AVENUE_SPEC.southRowZs[0] },
    { row: 'rear', z: COMMERCIAL_AVENUE_SPEC.southRowZs[1] },
  ];
  for (let rIdx = 0; rIdx < southRows.length; rIdx++) {
    const rSpec = southRows[rIdx];
    for (let bIdx = 0; bIdx < BLOCK_COLUMNS.length; bIdx++) {
      const col = BLOCK_COLUMNS[bIdx];
      const slotNum = rIdx * 4 + bIdx + 1;
      const variantId = SHOP_BUILDING_FORM_IDS[(slotNum + 1) % SHOP_BUILDING_FORM_IDS.length];
      const blockId: CommercialBlockId = col.blockSide === 'w' ? 'block-sw' : 'block-se';
      lots.push({
        slotId: `lot-s-0${slotNum}`,
        shortCode: `S-0${slotNum}`,
        index: idx++,
        blockId,
        side: 'south',
        row: rSpec.row,
        facing: col.facing,
        bayIndex: col.bayIndex,
        x: col.x,
        z: rSpec.z,
        width: w,
        depth: d,
        minX: col.x - hw,
        maxX: col.x + hw,
        minZ: rSpec.z - hd,
        maxZ: rSpec.z + hd,
        facingYaw: col.facingYaw,
        frontDirX: col.frontDirX,
        frontDirZ: 0,
        facingRoadLabel: col.facingRoadLabel,
        facingAvenueX: col.facingAvenueX,
        buildingVariantId: variantId,
        legacyBayTeam: 'blue',
        legacyBayIndex: col.bayIndex,
      });
    }
  }

  return lots;
}

export const CITY_RENTAL_LOTS: readonly CityRentalLotSpec[] = buildCityRentalLotsManifest();

export interface StandardShopPlacementBounds {
  slotId: string;
  variantId: ShopBuildingFormId;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  awningMinX: number;
  awningMaxX: number;
  awningMinZ: number;
  awningMaxZ: number;
  facingYaw: number;
  signboardWorldX: number;
  signboardWorldZ: number;
  signboardNormalX: number;
  signboardNormalZ: number;
  lotCoverageRatio: number;
  leftMarginM: number;
  rightMarginM: number;
  rearMarginM: number;
  frontApronMarginM: number;
  fitsStrictlyInsideLot: boolean;
}

/**
 * Computes the exact world-space bounding box, margins, and avenue-facing billboard alignment
 * when placing any of the 3 shop building forms on any of the 16 block rental lots.
 * Supports both East-West (block layout: frontDirX = ±1) and North-South facings.
 */
export function computeStandardShopPlacementForLot(
  lot: CityRentalLotSpec,
  overrideVariantId?: ShopBuildingFormId,
): StandardShopPlacementBounds {
  const variantId = overrideVariantId ?? lot.buildingVariantId;
  const variant = SHOP_BUILDING_FORMS[variantId];
  // Package standard: placement bounds are the form's own measured package
  // footprint (building + its paving), not a fixed shell size.
  const shellW = variant.footprintWidthM;
  const shellD = variant.footprintDepthM;

  const isEastWest = Math.abs(lot.frontDirX) >= Math.abs(lot.frontDirZ);
  // Package standard: the building package is centred on the lot (offset 0).
  const shiftAlongFront = STANDARD_SHOP_FOOTPRINT_SPEC.localDepthOffsetTowardRearM;
  const centerX = lot.x + lot.frontDirX * shiftAlongFront;
  const centerZ = lot.z + lot.frontDirZ * shiftAlongFront;

  const halfWorldX = (isEastWest ? shellD : shellW) * 0.5;
  const halfWorldZ = (isEastWest ? shellW : shellD) * 0.5;

  const minX = centerX - halfWorldX;
  const maxX = centerX + halfWorldX;
  const minZ = centerZ - halfWorldZ;
  const maxZ = centerZ + halfWorldZ;

  const awningProtrusion = STANDARD_SHOP_FOOTPRINT_SPEC.maxAwningProtrusionM;
  let awningMinX = minX;
  let awningMaxX = maxX;
  let awningMinZ = minZ;
  let awningMaxZ = maxZ;
  let signboardWorldX = centerX;
  let signboardWorldZ = centerZ;
  let leftMarginM = 0;
  let rightMarginM = 0;
  let frontApronMarginM = 0;
  let rearMarginM = 0;
  let awningFrontClearanceM = 0;

  if (isEastWest) {
    const frontFacadeX = centerX + lot.frontDirX * halfWorldX;
    const rearFacadeX = centerX - lot.frontDirX * halfWorldX;
    const frontBorderX = lot.x + lot.frontDirX * (lot.width * 0.5);
    const rearBorderX = lot.x - lot.frontDirX * (lot.width * 0.5);
    const awningEdgeX = frontFacadeX + lot.frontDirX * awningProtrusion;
    awningMinX = Math.min(minX, awningEdgeX);
    awningMaxX = Math.max(maxX, awningEdgeX);
    signboardWorldX = frontFacadeX + lot.frontDirX * 0.08;
    signboardWorldZ = centerZ;
    leftMarginM = +(minZ - lot.minZ).toFixed(3);
    rightMarginM = +(lot.maxZ - maxZ).toFixed(3);
    frontApronMarginM = +Math.abs(frontBorderX - frontFacadeX).toFixed(3);
    rearMarginM = +Math.abs(rearFacadeX - rearBorderX).toFixed(3);
    awningFrontClearanceM = +Math.abs(frontBorderX - awningEdgeX).toFixed(3);
  } else {
    const frontFacadeZ = centerZ + lot.frontDirZ * halfWorldZ;
    const rearFacadeZ = centerZ - lot.frontDirZ * halfWorldZ;
    const frontBorderZ = lot.z + lot.frontDirZ * (lot.depth * 0.5);
    const rearBorderZ = lot.z - lot.frontDirZ * (lot.depth * 0.5);
    const awningEdgeZ = frontFacadeZ + lot.frontDirZ * awningProtrusion;
    awningMinZ = Math.min(minZ, awningEdgeZ);
    awningMaxZ = Math.max(maxZ, awningEdgeZ);
    signboardWorldX = centerX;
    signboardWorldZ = frontFacadeZ + lot.frontDirZ * 0.08;
    leftMarginM = +(minX - lot.minX).toFixed(3);
    rightMarginM = +(lot.maxX - maxX).toFixed(3);
    frontApronMarginM = +Math.abs(frontBorderZ - frontFacadeZ).toFixed(3);
    rearMarginM = +Math.abs(rearFacadeZ - rearBorderZ).toFixed(3);
    awningFrontClearanceM = +Math.abs(frontBorderZ - awningEdgeZ).toFixed(3);
  }

  const lotCoverageRatio =
    (variant.footprintWidthM * variant.footprintDepthM) / (lot.width * lot.depth);
  const fitsStrictlyInsideLot =
    variant.footprintWidthM <= STANDARD_SHOP_FOOTPRINT_SPEC.width &&
    variant.footprintDepthM <= STANDARD_SHOP_FOOTPRINT_SPEC.depth &&
    lotCoverageRatio <= STANDARD_SHOP_FOOTPRINT_SPEC.maxAllowedCoverageRatio &&
    leftMarginM >= STANDARD_SHOP_FOOTPRINT_SPEC.sideMarginM &&
    rightMarginM >= STANDARD_SHOP_FOOTPRINT_SPEC.sideMarginM &&
    rearMarginM >= STANDARD_SHOP_FOOTPRINT_SPEC.rearMarginM &&
    frontApronMarginM >= STANDARD_SHOP_FOOTPRINT_SPEC.frontApronMarginM &&
    awningFrontClearanceM >= STANDARD_SHOP_FOOTPRINT_SPEC.frontApronMarginM &&
    awningMinX > lot.minX &&
    awningMaxX < lot.maxX &&
    awningMinZ > lot.minZ &&
    awningMaxZ < lot.maxZ;

  return {
    slotId: lot.slotId,
    variantId,
    centerX,
    centerZ,
    width: variant.footprintWidthM,
    depth: variant.footprintDepthM,
    minX,
    maxX,
    minZ,
    maxZ,
    awningMinX,
    awningMaxX,
    awningMinZ,
    awningMaxZ,
    facingYaw: lot.facingYaw,
    signboardWorldX,
    signboardWorldZ,
    signboardNormalX: lot.frontDirX,
    signboardNormalZ: lot.frontDirZ,
    lotCoverageRatio,
    leftMarginM,
    rightMarginM,
    rearMarginM,
    frontApronMarginM,
    fitsStrictlyInsideLot,
  };
}

export interface CityRentalLotConflictReport {
  slotId: string;
  hasConflict: boolean;
  conflictKind: 'none' | 'legacy_model_estate' | 'legacy_claimed_house';
  conflictSourceId: string | null;
  description: string | null;
}

/**
 * Derives suppression strictly from real world-space AABB overlap against the
 * pre-existing Model Estate (`blue_0` at `(-45.0, 81.7)`, `19.6m x 35.0m`) or
 * any actively claimed legacy house plot.
 */
export function evaluateCityRentalLotConflict(
  lot: CityRentalLotSpec,
  blueCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>,
  redCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>,
): CityRentalLotConflictReport {
  const MODEL_ESTATE_WIDTH = 19.6;
  const MODEL_ESTATE_DEPTH = 35.0;
  const modelMinX = MODEL_ESTATE_BASE_PLOT_SPEC.plotCenterX - MODEL_ESTATE_WIDTH * 0.5;
  const modelMaxX = MODEL_ESTATE_BASE_PLOT_SPEC.plotCenterX + MODEL_ESTATE_WIDTH * 0.5;
  const modelMinZ = MODEL_ESTATE_BASE_PLOT_SPEC.plotCenterZ - MODEL_ESTATE_DEPTH * 0.5;
  const modelMaxZ = MODEL_ESTATE_BASE_PLOT_SPEC.plotCenterZ + MODEL_ESTATE_DEPTH * 0.5;

  // Only suppress for legacy Model Estate when an active Model Estate plot is actually present
  // (after WS20 removes on-map houses in Safezone, Arena passes blueCommanderBases: [] so all 16 lots appear).
  const hasActiveModelEstate =
    blueCommanderBases === undefined
      ? true
      : blueCommanderBases.some((p) => Boolean(p && isCommanderBasePlotActive(p) && p.isModelEstate));

  const overlapsModelEstate =
    hasActiveModelEstate &&
    lot.maxX > modelMinX &&
    lot.minX < modelMaxX &&
    lot.maxZ > modelMinZ &&
    lot.minZ < modelMaxZ;

  if (overlapsModelEstate) {
    return {
      slotId: lot.slotId,
      hasConflict: true,
      conflictKind: 'legacy_model_estate',
      conflictSourceId: 'blue_0',
      description:
        'Overlaps pre-existing South-West Model Estate showcase (blue_0 at [-54.8..-35.2, 64.2..99.2]); legacy Model Estate visuals preserved untouched.',
    };
  }

  const checkPlotOverlap = (
    plots: ReadonlyArray<IndividualCommanderBaseState> | undefined,
    teamLabel: 'blue' | 'red',
  ): CityRentalLotConflictReport | null => {
    if (!plots) return null;
    const plotHalfW = 10.5;
    const plotHalfD = 17.0;
    for (let i = 0; i < plots.length; i++) {
      const p = plots[i];
      if (!p || !isCommanderBasePlotActive(p)) continue;
      const pMinX = p.plotCenterX - plotHalfW;
      const pMaxX = p.plotCenterX + plotHalfW;
      const pMinZ = p.plotCenterZ - plotHalfD;
      const pMaxZ = p.plotCenterZ + plotHalfD;
      if (lot.maxX > pMinX && lot.minX < pMaxX && lot.maxZ > pMinZ && lot.minZ < pMaxZ) {
        return {
          slotId: lot.slotId,
          hasConflict: true,
          conflictKind: 'legacy_claimed_house',
          conflictSourceId: `${teamLabel}_${i}`,
          description: `Overlaps active legacy house plot ${teamLabel}_${i}; legacy plot visuals preserved.`,
        };
      }
    }
    return null;
  };

  const blueConflict = checkPlotOverlap(blueCommanderBases, 'blue');
  if (blueConflict) return blueConflict;
  const redConflict = checkPlotOverlap(redCommanderBases, 'red');
  if (redConflict) return redConflict;

  return {
    slotId: lot.slotId,
    hasConflict: false,
    conflictKind: 'none',
    conflictSourceId: null,
    description: null,
  };
}

export interface CityRentalLotResolvedState {
  spec: CityRentalLotSpec;
  status: CityRentalLotStatus;
  conflict: CityRentalLotConflictReport;
  /** True when the 3D rental lot boundary & selection marker are rendered in the world */
  isVisibleInWorld: boolean;
  /** True when a placed shop building should stand on this lot */
  showShopBuilding: boolean;
  placedBuildingFormId: ShopBuildingFormId | null;
}

export function resolveCityRentalLotsState(params: {
  blueCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
  redCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
  rentedSlotIds?: ReadonlySet<string> | ReadonlyArray<string>;
  lotStatusBySlotId?: Readonly<Record<string, CityRentalLotStatus>>;
  placedBuildingBySlotId?: Readonly<Record<string, ShopBuildingFormId | null | undefined>>;
  previewAllBuildingsFit?: boolean;
}): CityRentalLotResolvedState[] {
  const rentedSet =
    params.rentedSlotIds instanceof Set
      ? params.rentedSlotIds
      : Array.isArray(params.rentedSlotIds)
        ? new Set(params.rentedSlotIds)
        : null;

  return CITY_RENTAL_LOTS.map((spec) => {
    const conflict = evaluateCityRentalLotConflict(
      spec,
      params.blueCommanderBases,
      params.redCommanderBases,
    );
    const explicitStatus = params.lotStatusBySlotId?.[spec.slotId];
    const isRented = Boolean(rentedSet && rentedSet.has(spec.slotId));
    const status: CityRentalLotStatus = explicitStatus ?? (isRented ? 'rented' : 'available');
    const isVisibleInWorld = !conflict.hasConflict;
    const placedForm = params.placedBuildingBySlotId?.[spec.slotId] ?? null;
    const hasActiveLease = status === 'rented' || status === 'grace';
    const showShopBuilding =
      isVisibleInWorld &&
      ((hasActiveLease && Boolean(placedForm)) || Boolean(params.previewAllBuildingsFit));

    return {
      spec,
      status,
      conflict,
      isVisibleInWorld,
      showShopBuilding,
      placedBuildingFormId: placedForm ?? (params.previewAllBuildingsFit ? spec.buildingVariantId : null),
    };
  });
}

export function pickCityRentalLotAtWorldPoint(
  worldX: number,
  worldZ: number,
  options?: {
    includeConflicting?: boolean;
    blueCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
    redCommanderBases?: ReadonlyArray<IndividualCommanderBaseState>;
    paddingM?: number;
  },
): CityRentalLotSpec | null {
  const pad = options?.paddingM ?? 0;
  for (let i = 0; i < CITY_RENTAL_LOTS.length; i++) {
    const lot = CITY_RENTAL_LOTS[i];
    if (
      worldX >= lot.minX - pad &&
      worldX <= lot.maxX + pad &&
      worldZ >= lot.minZ - pad &&
      worldZ <= lot.maxZ + pad
    ) {
      if (!options?.includeConflicting) {
        const conflict = evaluateCityRentalLotConflict(
          lot,
          options?.blueCommanderBases,
          options?.redCommanderBases,
        );
        if (conflict.hasConflict) {
          return null;
        }
      }
      return lot;
    }
  }
  return null;
}

export function getCityRentalLotById(slotId: string | null | undefined): CityRentalLotSpec | null {
  if (!slotId) return null;
  return CITY_RENTAL_LOTS.find((l) => l.slotId === slotId) ?? null;
}

export interface PlacedShopBuildingCollider {
  id: string;
  slotId: string;
  formId: ShopBuildingFormId;
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  rotY: number;
  heightY: number;
  mat: 'concrete' | 'metal' | 'wood';
}

/**
 * Builds solid world-space OBB wall colliders for every visible placed shop building
 * (or all 16 lots when QA fit-preview is active). Outer paving remains unobstructed
 * so players and NPCs can walk up to storefronts and beneath overhead canopies.
 */
export function buildPlacedShopBuildingColliders(
  resolvedLots: ReadonlyArray<CityRentalLotResolvedState>,
): PlacedShopBuildingCollider[] {
  const out: PlacedShopBuildingCollider[] = [];
  for (let i = 0; i < resolvedLots.length; i++) {
    const entry = resolvedLots[i];
    if (!entry.isVisibleInWorld || !entry.showShopBuilding || !entry.placedBuildingFormId) {
      continue;
    }
    const form = SHOP_BUILDING_FORMS[entry.placedBuildingFormId];
    if (!form) continue;
    const w = form.wallColliderLocal;
    const yaw = entry.spec.facingYaw;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // Match Three.js Object3D.rotation.y transform: x' = x*cos + z*sin, z' = -x*sin + z*cos
    const worldX = +(entry.spec.x + w.centerX * cosY + w.centerZ * sinY).toFixed(3);
    const worldZ = +(entry.spec.z - w.centerX * sinY + w.centerZ * cosY).toFixed(3);
    const isQuarterTurn = Math.abs(cosY) < 1e-4;
    const halfX = +(isQuarterTurn ? w.halfZ : w.halfX).toFixed(3);
    const halfZ = +(isQuarterTurn ? w.halfX : w.halfZ).toFixed(3);
    out.push({
      id: `shop_building_${entry.spec.slotId}`,
      slotId: entry.spec.slotId,
      formId: entry.placedBuildingFormId,
      x: worldX,
      z: worldZ,
      halfX,
      halfZ,
      rotY: isQuarterTurn ? 0 : yaw,
      heightY: w.heightY,
      mat: 'concrete',
    });
  }
  return out;
}

/**
 * Compact deterministic signature of active placed shop building colliders for O(1) cache invalidation.
 */
export function computePlacedShopCollidersSignature(
  resolvedLots: ReadonlyArray<CityRentalLotResolvedState>,
): string {
  let sig = '';
  for (let i = 0; i < resolvedLots.length; i++) {
    const entry = resolvedLots[i];
    if (!entry.isVisibleInWorld || !entry.showShopBuilding || !entry.placedBuildingFormId) {
      continue;
    }
    if (sig.length > 0) sig += ',';
    sig += `${entry.spec.slotId}:${entry.placedBuildingFormId}`;
  }
  return sig || 'none';
}

/**
 * Computes the front-facing 3/4 camera pose framing a specific rental lot building
 * from its avenue-facing front side at an elevated 35-45 degree angle.
 */
export type FlagshipPavilionId = 'coingecko_rwa' | 'solana_store';

export interface FlagshipShowcaseLotMeta {
  readonly lotId: string;
  readonly pavilionId: FlagshipPavilionId;
  readonly name: string;
  readonly shortLabel: string;
  readonly categoryLabel: string;
  readonly badgeText: string;
  readonly buildingFormId: ShopBuildingFormId;
  readonly metricHeadline: string;
  readonly metricSubline: string;
  readonly itemCountLine: string;
  readonly description: string;
  readonly specTiles: readonly CityRentalLotSpecTile[];
  readonly accentHex: string;
}

/**
 * Permanent flagship showcase pavilions occupying Lots N-01 (CoinGecko) & N-02 (Solana).
 * These pre-built lots cannot be rented or overwritten as empty commercial plots.
 */
export const FLAGSHIP_SHOWCASE_LOT_BY_ID: Readonly<Record<string, FlagshipShowcaseLotMeta>> = {
  'lot-n-01': {
    lotId: 'lot-n-01',
    pavilionId: 'coingecko_rwa',
    name: 'CoinGecko Live Data Hub',
    shortLabel: 'CoinGecko Hub',
    categoryLabel: 'FLAGSHIP PAVILION',
    badgeText: 'Occupied · Flagship',
    buildingFormId: 'glass_corner_3story',
    metricHeadline: 'LIVE',
    metricSubline: 'Real-time RWA, gold & Solana market hub on West Avenue',
    itemCountLine: 'Flagship · Market Hub',
    description:
      'Permanent CoinGecko Live Data Hub building on Lot N-01. Not available for rent.',
    specTiles: [
      { title: 'Live RWA & Markets', subtitle: 'Gold, Treasuries & xStocks' },
      { title: 'West Avenue', subtitle: 'Lot N-01 (Reserved)' },
      { title: 'Glass Corner', subtitle: '3-story showcase building' },
      { title: 'Not Rentable', subtitle: 'Permanent flagship lot' },
    ],
    accentHex: '#84cc16',
  },
  'lot-n-02': {
    lotId: 'lot-n-02',
    pavilionId: 'solana_store',
    name: 'Solana Flagship Store',
    shortLabel: 'Solana Store',
    categoryLabel: 'FLAGSHIP PAVILION',
    badgeText: 'Occupied · Flagship',
    buildingFormId: 'canopy_storefront_2story',
    metricHeadline: 'LIVE',
    metricSubline: 'Solana Pay instant checkout & Blink showcase on Central Avenue',
    itemCountLine: 'Flagship · Solana Store',
    description:
      'Permanent Solana Flagship Store building on Lot N-02. Not available for rent.',
    specTiles: [
      { title: 'Solana Pay & Blinks', subtitle: 'Pay with any Solana token' },
      { title: 'Central Avenue', subtitle: 'Lot N-02 (Reserved)' },
      { title: 'Canopy Storefront', subtitle: '2-story flagship building' },
      { title: 'Not Rentable', subtitle: 'Permanent flagship lot' },
    ],
    accentHex: '#38bdf8',
  },
} as const;

export const FLAGSHIP_RESERVED_LOT_IDS: ReadonlySet<string> = new Set(
  Object.keys(FLAGSHIP_SHOWCASE_LOT_BY_ID),
);

export function getFlagshipShowcaseLotMeta(
  slotId: string | null | undefined,
): FlagshipShowcaseLotMeta | null {
  if (!slotId) return null;
  return FLAGSHIP_SHOWCASE_LOT_BY_ID[slotId] ?? null;
}

export interface CityRentalLotSpecTile {
  title: string;
  subtitle: string;
}

export interface CityRentalLotMapCardInfo {
  lotId: string;
  shortCode: string;
  side: 'north' | 'south';
  facingRoadLabel: string;
  hasShop: boolean;
  shopName: string;
  categoryLabel: string;
  badgeText: string;
  metricHeadline: string;
  metricSubline: string;
  itemCount: number;
  itemCountLine: string;
  description: string;
  features: string[];
  specTiles: CityRentalLotSpecTile[];
  buildingFormId: ShopBuildingFormId | null;
  buildingFormName: string;
  isAvailableForRent: boolean;
  flagshipPavilionId?: FlagshipPavilionId | null;
  accentHex: string;
}

/**
 * Steps through the 8 lots of North Residence or South Residence in deterministic lot order
 * (lot-n-01..08 or lot-s-01..08), never skipping empty lots.
 */
export function getAdjacentCityRentalLotId(
  side: 'north' | 'south',
  currentLotId: string | null,
  direction: -1 | 1,
): string {
  const lots = CITY_RENTAL_LOTS.filter((l) => l.side === side);
  if (lots.length === 0) return side === 'north' ? 'lot-n-01' : 'lot-s-01';
  if (!currentLotId) {
    return direction > 0 ? lots[0].slotId : lots[lots.length - 1].slotId;
  }
  const idx = lots.findIndex((l) => l.slotId === currentLotId);
  if (idx < 0) return lots[0].slotId;
  return lots[(idx + direction + lots.length) % lots.length].slotId;
}

/**
 * Builds deterministic map button and Cerria-style info card content for a given lot
 * based on current rental store and storefront catalog.
 */
export function buildCityRentalLotMapCardInfo(params: {
  lot: CityRentalLotSpec;
  rentalRecord: {
    renterAccountId: string;
    placedBuildingFormId: ShopBuildingFormId | null;
    expiresAtMs: number;
    termDays: number;
  } | null;
  storefrontConfig: {
    brandName?: string;
    brandCategory?: string;
    seasonSubtitle?: string;
    items?: Array<{ id: string; title: string; categoryLabel?: string }>;
  } | null;
}): CityRentalLotMapCardInfo {
  const { lot, rentalRecord, storefrontConfig } = params;
  const flagshipMeta = getFlagshipShowcaseLotMeta(lot.slotId);
  if (flagshipMeta) {
    const flagshipForm = SHOP_BUILDING_FORMS[flagshipMeta.buildingFormId];
    const specTiles: CityRentalLotSpecTile[] = flagshipMeta.specTiles.map((t) => ({ ...t }));
    return {
      lotId: lot.slotId,
      shortCode: lot.shortCode,
      side: lot.side,
      facingRoadLabel: lot.facingRoadLabel,
      hasShop: false,
      shopName: flagshipMeta.name,
      categoryLabel: flagshipMeta.categoryLabel,
      badgeText: flagshipMeta.badgeText,
      metricHeadline: flagshipMeta.metricHeadline,
      metricSubline: flagshipMeta.metricSubline,
      itemCount: 0,
      itemCountLine: flagshipMeta.itemCountLine,
      description: flagshipMeta.description,
      features: specTiles.map((t) => `${t.title} · ${t.subtitle}`),
      specTiles,
      buildingFormId: flagshipMeta.buildingFormId,
      buildingFormName: flagshipForm.name,
      isAvailableForRent: false,
      flagshipPavilionId: flagshipMeta.pavilionId,
      accentHex: flagshipMeta.accentHex,
    };
  }

  const placedFormId = rentalRecord?.placedBuildingFormId ?? null;
  const hasShop = Boolean(rentalRecord && placedFormId);
  const buildingForm = SHOP_BUILDING_FORMS[placedFormId ?? lot.buildingVariantId];

  if (hasShop && storefrontConfig) {
    const rawItems = Array.isArray(storefrontConfig.items) ? storefrontConfig.items : [];
    const itemCount = rawItems.length;
    const category = storefrontConfig.brandCategory || 'RETAIL';
    const shopName = storefrontConfig.brandName || buildingForm.name;

    if (itemCount === 0) {
      const description =
        storefrontConfig.seasonSubtitle ||
        'Atelier Drop resale & player open stalls (Buka Lapak) coming soon.';
      return {
        lotId: lot.slotId,
        shortCode: lot.shortCode,
        side: lot.side,
        facingRoadLabel: lot.facingRoadLabel,
        hasShop: true,
        shopName,
        categoryLabel: category,
        badgeText: `Lot ${lot.shortCode}`,
        metricHeadline: 'IN DEV',
        metricSubline: `In Development · ${description}`,
        itemCount: 0,
        itemCountLine: `${category} · In Development`,
        description,
        features: ['Custom Banner', 'Atelier Resale (Soon)', 'Open Stalls (Soon)'],
        specTiles: [
          { title: 'Storefront Status', subtitle: 'In Development' },
          { title: '3D Banner & Title', subtitle: 'Owner Editable' },
          { title: 'Atelier Resale', subtitle: 'Coming Soon' },
          { title: 'Buka Lapak', subtitle: 'Consignment Soon' },
        ],
        buildingFormId: placedFormId,
        buildingFormName: buildingForm.name,
        isAvailableForRent: false,
        accentHex: buildingForm.palette.accentHex || '#38bdf8',
      };
    }

    // Count items per real category to populate up to 4 feature tiles without invented numbers
    const categoryCounts = new Map<string, number>();
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      const key = (it.categoryLabel || it.title || '').trim();
      if (!key) continue;
      categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1);
    }
    const entries = Array.from(categoryCounts.entries()).slice(0, 4);
    const features = entries.map(([cat]) => cat);
    const specTiles: CityRentalLotSpecTile[] = entries.map(([cat, count]) => ({
      title: cat,
      subtitle: `${count} ${count === 1 ? 'item' : 'items'} in store`,
    }));

    const description =
      storefrontConfig.seasonSubtitle ||
      buildingForm.subtitle ||
      `Curated collection available on ${lot.facingRoadLabel}.`;

    return {
      lotId: lot.slotId,
      shortCode: lot.shortCode,
      side: lot.side,
      facingRoadLabel: lot.facingRoadLabel,
      hasShop: true,
      shopName,
      categoryLabel: category,
      badgeText: `Lot ${lot.shortCode}`,
      metricHeadline: `${itemCount}`,
      metricSubline: `${itemCount === 1 ? 'item' : 'items'} available · ${description}`,
      itemCount,
      itemCountLine: `${category} · ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`,
      description,
      features,
      specTiles,
      buildingFormId: placedFormId,
      buildingFormName: buildingForm.name,
      isAvailableForRent: false,
      accentHex: buildingForm.palette.accentHex || '#38bdf8',
    };
  }

  // Empty lot stop (first-class stop in lot order)
  const districtLabel = lot.side === 'north' ? 'North Residence' : 'South Residence';
  const specTiles: CityRentalLotSpecTile[] = [
    { title: '20m × 20m', subtitle: '400 m² commercial plot' },
    { title: lot.facingRoadLabel, subtitle: 'Direct avenue frontage' },
    { title: districtLabel, subtitle: `Lot ${lot.shortCode}` },
    { title: 'Available Now', subtitle: 'Ready for shop build' },
  ];

  return {
    lotId: lot.slotId,
    shortCode: lot.shortCode,
    side: lot.side,
    facingRoadLabel: lot.facingRoadLabel,
    hasShop: false,
    shopName: `Lot ${lot.shortCode}`,
    categoryLabel: 'COMMERCIAL LOT',
    badgeText: 'Available',
    metricHeadline: '400 m²',
    metricSubline: `20m × 20m corner-grade commercial lot on ${lot.facingRoadLabel}`,
    itemCount: 0,
    itemCountLine: 'Empty lot',
    description: `20m × 20m commercial building lot located on ${lot.facingRoadLabel}. Available for lease.`,
    features: specTiles.map((t) => `${t.title} · ${t.subtitle}`),
    specTiles,
    buildingFormId: null,
    buildingFormName: buildingForm.name,
    isAvailableForRent: true,
    accentHex: '#a3e635',
  };
}

/**
 * Computes the front-facing 3/4 camera pose framing a specific rental lot building
 * from its avenue-facing front side at an elevated 35-45 degree angle, pulled back
 * and lowered slightly so the full building silhouette, ground entrance, and rooftop
 * billboard are cleanly visible.
 */
export function computeCityRentalLotFrontCameraPose(lot: CityRentalLotSpec): {
  cameraPos: { x: number; y: number; z: number };
  lookAtPos: { x: number; y: number; z: number };
  fov: number;
} {
  // Building center is placed at lot center (x, z) with ground at +0.09m.
  // Lower lookAtY (4.5m) keeps the ground floor, entrance, and paving clearly in frame
  // alongside the full facade and rooftop billboard.
  const lookAtX = lot.x;
  const lookAtY = 4.5;
  const lookAtZ = lot.z;

  // Front direction unit vector (nx, nz)
  const frontDirX = lot.frontDirX;
  const frontDirZ = lot.frontDirZ !== 0 ? lot.frontDirZ : 0;

  // Orthogonal tangent vector along the avenue
  // If front is along X (frontDirX = ±1, frontDirZ = 0), tangent is along Z
  const tanX = -frontDirZ;
  const tanZ = frontDirX;

  // 3/4 angle: ~80% along front vector + ~38% diagonal offset along tangent
  const diagX = frontDirX * 0.8 + tanX * 0.38;
  const diagZ = frontDirZ * 0.8 + tanZ * 0.38;
  const diagLen = Math.hypot(diagX, diagZ) || 1;
  const normDiagX = diagX / diagLen;
  const normDiagZ = diagZ / diagLen;

  // Pulled back to 35m at 36 deg elevation so the full 19m building form and base are visible
  const dist = 35.0;
  const elevationAngleRad = (36 * Math.PI) / 180;
  const cosElev = Math.cos(elevationAngleRad);
  const sinElev = Math.sin(elevationAngleRad);

  const cameraPos = {
    x: lookAtX + normDiagX * cosElev * dist,
    y: lookAtY + sinElev * dist,
    z: lookAtZ + normDiagZ * cosElev * dist,
  };

  return {
    cameraPos,
    lookAtPos: { x: lookAtX, y: lookAtY, z: lookAtZ },
    fov: 42,
  };
}

