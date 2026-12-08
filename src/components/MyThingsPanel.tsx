import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Pin,
  X,
} from 'lucide-react';
import {
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS,
  filterGiftPickerItems,
  type GiftCatalogItem,
} from '../game/npcGiftEngine';
import { CAFE_MENU_ITEMS } from '../game/cerriaCafeRules';
import { soundEngine } from '../game/audio';
import type { CaughtFishItem, FishNftMarketplaceListing } from '../game/cerriaFishingMarket';
import type { UrbanScooterKind } from '../game/cerriaUrbanScooterRules';
import { Fish3dThumbnail, type Fish3dPreviewSpec } from './Fish3dPreviewModal';
import { FishingGear3dThumbnail } from './fishingGear3dThumbnail';
import {
  GiftItemArtwork,
  resolveGiftVisualKindFromCafeId,
  resolveGiftVisualKindFromPreviewGiftKind,
  type GiftVisualKind,
} from './GiftItemArtwork';
import { HanaTesterPassCardArtwork } from './HanaTesterPassCard';
import { WalletAssetPortraitCard } from './WalletAssetPortraitCard';
import {
  partitionMyThingsInventory,
  sanitizeOwnedItemLabel,
  type MyThingsSectionId,
} from './myThingsRules';
import {
  STARTER_FISHING_ROD_HOTBAR_ID,
  getHotbarSlotIndex,
  makeGearHotbarId,
  makeGiftHotbarId,
  makeScooterHotbarId,
  sortPocketItems,
  type MyThingsSortMode,
  type QuickHotbarItemDescriptor,
  type QuickHotbarSlots,
} from '../lib/quickHotbarLoadout';

export interface MyThingsHouseAccountSummary {
  ready: string;
  earned: string;
  paid: string;
  history: ReadonlyArray<{ epoch: number; amount: string }>;
}

export interface MyThingsPanelProps {
  embeddedInPhone: boolean;
  onClose?: () => void;
  activeSection: MyThingsSectionId;
  onSelectSection: (section: MyThingsSectionId) => void;
  characterGender: 'male' | 'female';
  isWarzone: boolean;
  isFishingRodEquipped: boolean;
  onToggleFishingRod: () => void;
  ownedMerchantItemIds: readonly string[];
  ownedGiftItemIds?: readonly string[];
  placedFurnitureCounts: Record<string, number>;
  ownedApparelIds: readonly string[];
  onOpenWardrobe: () => void;
  ownedScooterIds: readonly string[];
  equippedScooterKind: UrbanScooterKind | null;
  onToggleScooter: (kind: UrbanScooterKind) => void;
  getScooterPortraitUrl: (kind: UrbanScooterKind) => string;
  hasHouseOwnership: boolean;
  houseTitle: string;
  houseImageSrc: string;
  houseStyleKey: string;
  houseAccountBadgeLabel: string;
  houseAccountSummary: MyThingsHouseAccountSummary | null;
  isLoadingHouseAccount: boolean;
  isHouseAccountBusy: boolean;
  canAddToHouseAccount: boolean;
  canCollectHouseAccount: boolean;
  houseAccountFeedback: {
    type: 'success' | 'error';
    text: string;
    receiptUrl?: string;
  } | null;
  onAddHouseAccountFunds: () => void;
  onCollectHouseAccount: () => void;
  onSyncHouseAccount: () => void;
  onEnterOwnHouse?: () => void;
  caughtFishBucket: readonly CaughtFishItem[];
  playerListedFish: readonly FishNftMarketplaceListing[];
  onPreviewFish: (spec: Fish3dPreviewSpec) => void;
  onReleaseFish: (fishId: string) => void;
  placedLotIdByBuildingForm?: Partial<Record<string, string>>;
  hasActiveRentedLot?: boolean;
  onPlaceShopBuilding?: (buildingFormId: string) => void;
  onRemoveShopBuilding?: (buildingFormId: string) => void;
  onUploadShopBillboardLogo?: (buildingFormId: string, logoUrl: string | null) => void;
  /** 5-Slot Quick Hotbar Loadout synced with the bottom HUD dock via Pin buttons */
  hotbarSlots?: QuickHotbarSlots;
  hotbarCatalog?: ReadonlyMap<string, QuickHotbarItemDescriptor>;
  onPinHotbarItem?: (itemId: string, preferredSlotIndex?: number) => void;
  onUnpinHotbarSlot?: (slotIndex: number) => void;
  onMoveHotbarSlot?: (slotIndex: number, direction: -1 | 1) => void;
}

const POCKET_TABS: readonly { id: MyThingsSectionId; label: string }[] = [
  { id: 'items', label: 'Gear' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'properties', label: 'Gifts' },
  { id: 'collectibles', label: 'Loot' },
] as const;

const CAFE_ITEM_BY_ID = new Map(CAFE_MENU_ITEMS.map((item) => [item.id, item]));
const SPECIAL_GIFT_BY_ID = new Map(
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS.map((item) => [item.id, item]),
);

function resolveGiftVisualKind(item: GiftCatalogItem): GiftVisualKind {
  const cafe = CAFE_ITEM_BY_ID.get(item.itemId as (typeof CAFE_MENU_ITEMS)[number]['id']);
  if (cafe) return resolveGiftVisualKindFromCafeId(cafe.id);
  const special = SPECIAL_GIFT_BY_ID.get(item.itemId);
  if (special) return resolveGiftVisualKindFromPreviewGiftKind(special.previewGiftKind);
  if (item.category === 'cooked_dish') return 'cooked_dish';
  return 'gift_box';
}

export const MyThingsPanel: React.FC<MyThingsPanelProps> = ({
  embeddedInPhone,
  onClose,
  activeSection,
  onSelectSection,
  characterGender,
  isWarzone: _isWarzone,
  isFishingRodEquipped,
  onToggleFishingRod,
  ownedMerchantItemIds,
  ownedGiftItemIds = [],
  placedFurnitureCounts: _placedFurnitureCounts,
  ownedApparelIds,
  onOpenWardrobe: _onOpenWardrobe,
  ownedScooterIds,
  equippedScooterKind,
  onToggleScooter,
  getScooterPortraitUrl,
  hasHouseOwnership,
  houseTitle: _houseTitle,
  houseImageSrc: _houseImageSrc,
  houseStyleKey: _houseStyleKey,
  houseAccountBadgeLabel: _houseAccountBadgeLabel,
  houseAccountSummary: _houseAccountSummary,
  isLoadingHouseAccount: _isLoadingHouseAccount,
  isHouseAccountBusy: _isHouseAccountBusy,
  canAddToHouseAccount: _canAddToHouseAccount,
  canCollectHouseAccount: _canCollectHouseAccount,
  houseAccountFeedback: _houseAccountFeedback,
  onAddHouseAccountFunds: _onAddHouseAccountFunds,
  onCollectHouseAccount: _onCollectHouseAccount,
  onSyncHouseAccount: _onSyncHouseAccount,
  onEnterOwnHouse: _onEnterOwnHouse,
  caughtFishBucket,
  playerListedFish,
  onPreviewFish,
  onReleaseFish,
  placedLotIdByBuildingForm: _placedLotIdByBuildingForm,
  hasActiveRentedLot: _hasActiveRentedLot,
  onPlaceShopBuilding: _onPlaceShopBuilding,
  onRemoveShopBuilding: _onRemoveShopBuilding,
  onUploadShopBillboardLogo: _onUploadShopBillboardLogo,
  hotbarSlots = [null, null, null, null, null],
  hotbarCatalog: _hotbarCatalog,
  onPinHotbarItem,
  onUnpinHotbarSlot,
  onMoveHotbarSlot: _onMoveHotbarSlot,
}) => {
  const [sortMode, setSortMode] = useState<MyThingsSortMode>('pinned');

  const inventory = useMemo(
    () =>
      partitionMyThingsInventory({
        ownedMerchantItemIds,
        ownedApparelIds,
        ownedScooterIds,
        hasHouseOwnership,
        caughtFishCount: caughtFishBucket.length,
        listedFishCount: playerListedFish.length,
        characterGender,
      }),
    [
      ownedMerchantItemIds,
      ownedApparelIds,
      ownedScooterIds,
      hasHouseOwnership,
      caughtFishBucket.length,
      playerListedFish.length,
      characterGender,
    ],
  );

  // Grouped gifts for the Pocket Bag
  const groupedGifts = useMemo(() => {
    const giftItems = filterGiftPickerItems(ownedGiftItemIds);
    const map = new Map<
      string,
      { itemId: string; name: string; qty: number; visualKind: GiftVisualKind }
    >();
    for (const g of giftItems) {
      const prev = map.get(g.itemId);
      map.set(g.itemId, {
        itemId: g.itemId,
        name: g.name,
        qty: (prev?.qty ?? 0) + 1,
        visualKind: prev?.visualKind ?? resolveGiftVisualKind(g),
      });
    }
    return Array.from(map.values());
  }, [ownedGiftItemIds]);

  const totalGiftQty = useMemo(
    () => groupedGifts.reduce((sum, item) => sum + item.qty, 0),
    [groupedGifts],
  );

  // Gear list (Starter Rod + Fishing Gear) sorted by active sortMode
  const sortedGearCards = useMemo(() => {
    const raw = [
      {
        id: 'starter_fishing_rod',
        hotbarId: STARTER_FISHING_ROD_HOTBAR_ID,
        name: 'Fishing Rod',
        qty: 1,
        isEquippableRod: true,
        isActive: isFishingRodEquipped,
        isStarterRod: true,
      },
      ...inventory.ownedFishingGear.map((gear) => ({
        id: gear.id,
        hotbarId: makeGearHotbarId(gear.id),
        name: sanitizeOwnedItemLabel(gear.name),
        qty: inventory.ownedMerchantCounts[gear.id] ?? 1,
        isEquippableRod: Boolean(gear.isEquippableRod),
        isActive: Boolean(gear.isEquippableRod && isFishingRodEquipped),
        isStarterRod: false,
      })),
    ];
    return sortPocketItems(raw, sortMode, hotbarSlots);
  }, [inventory.ownedFishingGear, inventory.ownedMerchantCounts, isFishingRodEquipped, sortMode, hotbarSlots]);

  const sortedVehicles = useMemo(() => {
    const raw = inventory.ownedVehicles.map((v) => ({
      vehicle: v,
      hotbarId: makeScooterHotbarId(v.kind),
      name: sanitizeOwnedItemLabel(v.name),
      qty: 1,
      isActive: equippedScooterKind === v.kind,
    }));
    return sortPocketItems(raw, sortMode, hotbarSlots);
  }, [inventory.ownedVehicles, equippedScooterKind, sortMode, hotbarSlots]);

  const sortedGifts = useMemo(() => {
    const raw = groupedGifts.map((g) => ({
      ...g,
      hotbarId: makeGiftHotbarId(g.itemId),
    }));
    return sortPocketItems(raw, sortMode, hotbarSlots);
  }, [groupedGifts, sortMode, hotbarSlots]);

  const gearCount = sortedGearCards.reduce((sum, g) => sum + g.qty, 0);
  const vehiclesCount = inventory.ownedVehicles.length;
  const giftsCount = totalGiftQty;
  const lootCount =
    (inventory.hasTesterWelcomePass ? 1 : 0) +
    caughtFishBucket.length +
    playerListedFish.length;
  const pocketTotalCount = gearCount + vehiclesCount + giftsCount + lootCount;

  const tabCounts: Record<MyThingsSectionId, number> = {
    items: gearCount,
    vehicles: vehiclesCount,
    properties: giftsCount,
    collectibles: lootCount,
  };

  const handleTogglePin = (e: React.MouseEvent, hotbarId: string) => {
    e.stopPropagation();
    if (!onPinHotbarItem || !onUnpinHotbarSlot) return;
    const existingIdx = getHotbarSlotIndex(hotbarSlots, hotbarId);
    if (existingIdx !== -1) {
      soundEngine.playUiTabSwitch(-1);
      onUnpinHotbarSlot(existingIdx);
    } else {
      soundEngine.playUiClick();
      onPinHotbarItem(hotbarId);
    }
  };

  const renderPinButton = (hotbarId: string, slotIdx: number) => {
    if (!onPinHotbarItem || !onUnpinHotbarSlot) return null;
    const isPinned = slotIdx !== -1;
    return (
      <button
        type="button"
        data-my-things-pin-btn={hotbarId}
        onClick={(e) => handleTogglePin(e, hotbarId)}
        title={isPinned ? 'Pinned to bottom dock · Tap to unpin' : 'Pin to bottom dock'}
        aria-label={isPinned ? 'Unpin from bottom dock' : 'Pin to bottom dock'}
        className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0 border ${
          isPinned
            ? 'bg-amber-500 text-white border-amber-600/40 hover:bg-rose-500 hover:border-rose-600/40 shadow-xs'
            : 'bg-neutral-100 text-neutral-500 border-neutral-200/90 hover:bg-neutral-900 hover:text-white hover:border-neutral-900'
        }`}
      >
        <Pin className="w-2.5 h-2.5" aria-hidden="true" />
      </button>
    );
  };

  return (
    <div
      data-my-things-modal={embeddedInPhone ? 'true' : undefined}
      className={
        embeddedInPhone
          ? 'relative w-full h-full flex-1 flex flex-col bg-transparent p-3 text-white overflow-hidden min-h-0'
          : 'relative flex-1 flex flex-col rounded-[32px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] p-4 text-white overflow-hidden min-h-0'
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/12 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-white truncate">
            My Things
          </h2>
          <p className="text-[10.5px] text-white/65 truncate">
            {pocketTotalCount} {pocketTotalCount === 1 ? 'item' : 'items'} in bag
          </p>
        </div>

        {!embeddedInPhone && onClose && (
          <button
            type="button"
            data-close-my-things-btn="true"
            onClick={() => {
              soundEngine.playUiCancel();
              onClose();
            }}
            className="w-7 h-7 rounded-full bg-white/12 hover:bg-rose-500/35 border border-white/20 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95 shrink-0"
            aria-label="Close My Things"
          >
            <X className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 4 Pocket-Bag Segmented Tabs: Gear · Vehicles · Gifts · Loot */}
      <div
        role="tablist"
        aria-label="My Things Sections"
        className="grid grid-cols-4 gap-1 p-1 mt-2.5 rounded-2xl bg-white/90 text-slate-600 shadow-xs shrink-0"
      >
        {POCKET_TABS.map((tab) => {
          const isSelected = activeSection === tab.id;
          const count = tabCounts[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-my-things-tab={tab.id}
              onClick={() => {
                soundEngine.playUiClick();
                onSelectSection(tab.id);
              }}
              className={`py-1.5 px-1 rounded-xl text-[10.5px] font-semibold whitespace-nowrap truncate transition-all cursor-pointer flex items-center justify-center gap-1 ${
                isSelected
                  ? 'bg-white text-slate-950 shadow-[0_2px_8px_rgba(15,23,42,0.14)]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/55'
              }`}
            >
              <span>{tab.label}</span>
              {count > 0 && (
                <span className="text-[9px] font-mono opacity-65">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Compact Sort Row (Gear / Vehicles / Gifts) */}
      {activeSection !== 'collectibles' && (
        <div className="flex items-center justify-between gap-2 mt-2 px-0.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-white/60">
            <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
            <span>Sort</span>
          </span>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'pinned', label: 'Pinned' },
                { id: 'name', label: 'A–Z' },
                { id: 'qty', label: 'Qty' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-my-things-sort={opt.id}
                onClick={() => {
                  soundEngine.playUiClick();
                  setSortMode(opt.id);
                }}
                className={`px-2 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors cursor-pointer ${
                  sortMode === opt.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'bg-white/10 hover:bg-white/18 text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* White Hang-Tag Cards Grid (with signature metallic lanyard clasp) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden pr-0.5 mt-2 min-h-0">
        {/* TAB 1: GEAR (Fishing Rod + Fishing Tackle) */}
        {activeSection === 'items' && (
          <div data-my-things-section="items" className="grid grid-cols-3 gap-1.5 pt-2.5 pb-3">
            {sortedGearCards.map((gear) => {
              const slotIdx = getHotbarSlotIndex(hotbarSlots, gear.hotbarId);
              const isPinned = slotIdx !== -1;
              return (
                <WalletAssetPortraitCard
                  key={gear.id}
                  compact
                  dataAttrs={{
                    'data-my-things-item': gear.isStarterRod ? 'fishing_rod' : gear.id,
                  }}
                  badgeLabel={
                    isPinned
                      ? 'Pin'
                      : gear.qty > 1
                        ? `×${gear.qty}`
                        : undefined
                  }
                  badgeTone={isPinned ? 'amber' : 'neutral'}
                  title={gear.name}
                  headerAction={renderPinButton(gear.hotbarId, slotIdx)}
                  visualAspectClass="aspect-square"
                  visual={
                    <FishingGear3dThumbnail
                      gearId={gear.id}
                      name={gear.name}
                      isEquippableRod={gear.isEquippableRod}
                    />
                  }
                  statusLabel={
                    gear.isEquippableRod
                      ? undefined
                      : 'Passive'
                  }
                  statusTone="neutral"
                  extraFooter={
                    gear.isEquippableRod ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onToggleFishingRod();
                        }}
                        className={`w-full py-1 rounded-lg text-[9.5px] font-bold transition-colors cursor-pointer ${
                          gear.isActive
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                        }`}
                      >
                        {gear.isActive ? 'Unequip' : 'Equip'}
                      </button>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        )}

        {/* TAB 2: VEHICLES */}
        {activeSection === 'vehicles' && (
          <div data-my-things-section="vehicles" className="grid grid-cols-3 gap-1.5 pt-2.5 pb-3">
            {sortedVehicles.map(({ vehicle, name, isActive }) => {
              const portraitUrl = getScooterPortraitUrl(vehicle.kind);
              return (
                <WalletAssetPortraitCard
                  key={vehicle.id}
                  compact
                  dataAttrs={{ 'data-my-things-vehicle': vehicle.id }}
                  badgeLabel={isActive ? 'Riding' : undefined}
                  badgeTone={isActive ? 'emerald' : 'neutral'}
                  title={name}
                  visualAspectClass="aspect-square"
                  visual={
                    portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={name}
                        draggable={false}
                        className="w-full h-full object-contain scale-[1.08]"
                      />
                    ) : (
                      <Bike className="w-9 h-9 text-amber-600" aria-hidden="true" />
                    )
                  }
                  extraFooter={
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onToggleScooter(vehicle.kind);
                      }}
                      className={`w-full py-1 rounded-lg text-[9.5px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                      }`}
                    >
                      {isActive ? 'Dismount' : 'Ride'}
                    </button>
                  }
                />
              );
            })}

            {sortedVehicles.length === 0 && (
              <div className="col-span-full py-8 px-4 text-center rounded-2xl bg-white/95 text-neutral-800 border border-white shadow-md text-xs space-y-1">
                <div className="font-bold text-neutral-900">No vehicles yet</div>
                <div className="text-[11px] text-neutral-500">
                  Scooters you own will appear here.
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: GIFTS (Pocket consumables/gifts + optional owned shop buildings) */}
        {activeSection === 'properties' && (
          <div data-my-things-section="properties" className="space-y-3 pt-2.5 pb-3">
            {sortedGifts.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5">
                {sortedGifts.map((gift) => {
                  const slotIdx = getHotbarSlotIndex(hotbarSlots, gift.hotbarId);
                  const isPinned = slotIdx !== -1;
                  return (
                    <WalletAssetPortraitCard
                      key={`gift_${gift.itemId}`}
                      compact
                      dataAttrs={{ 'data-my-things-gift-item': gift.itemId }}
                      badgeLabel={
                        isPinned
                          ? 'Pin'
                          : gift.qty > 1
                            ? `×${gift.qty}`
                            : undefined
                      }
                      badgeTone={isPinned ? 'amber' : 'neutral'}
                      title={gift.name}
                      headerAction={renderPinButton(gift.hotbarId, slotIdx)}
                      visualAspectClass="aspect-square"
                      visual={
                        <GiftItemArtwork
                          kind={gift.visualKind}
                          uid={`mythings_${gift.itemId}`}
                          className="w-[88%] h-[88%] drop-shadow-[0_3px_6px_rgba(15,23,42,0.16)]"
                        />
                      }
                      statusLabel={gift.qty > 1 ? `×${gift.qty} Bag` : 'In Bag'}
                      statusTone="emerald"
                    />
                  );
                })}
              </div>
            ) : (
              <div className="py-8 px-4 text-center rounded-2xl bg-white/95 text-neutral-800 border border-white shadow-md text-xs space-y-1">
                <div className="font-bold text-neutral-900">No gifts in bag</div>
                <div className="text-[11px] text-neutral-500">
                  Flowers & cafe treats bought in town appear here to gift to neighbors.
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: LOOT & PASSES (Cerria Tester Pass + Caught Fish + Listed Fish) */}
        {activeSection === 'collectibles' && (
          <div data-my-things-section="collectibles" className="grid grid-cols-3 gap-1.5 pt-2.5 pb-3">
            {inventory.hasTesterWelcomePass && (
              <div
                data-my-things-tester-pass="true"
                className="col-span-3 rounded-[16px] bg-[#fafafa] text-neutral-900 border border-white/70 shadow-[0_8px_20px_rgba(0,0,0,0.26)] p-2 flex items-center gap-2.5"
              >
                <div className="w-16 aspect-[1.62/1] rounded-lg overflow-hidden shrink-0 shadow-sm ring-1 ring-black/10">
                  <HanaTesterPassCardArtwork />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-neutral-950 truncate">
                    Cerria Tester Pass
                  </div>
                  <div className="text-[9.5px] text-violet-700 font-medium truncate mt-0.5">
                    Soulbound · From Hana
                  </div>
                </div>
              </div>
            )}

            {caughtFishBucket.map((fish) => {
              const openFishPreview = () => {
                onPreviewFish({
                  speciesId: fish.speciesId,
                  speciesName: fish.speciesName,
                  rarity: fish.rarity,
                  weightKg: fish.weightKg,
                  lengthCm: fish.lengthCm,
                  waterZoneLabel: fish.waterZoneLabel,
                  colorHex: fish.colorHex,
                  isTrophy: fish.isTrophy,
                  isMintedNft: fish.isMintedNft,
                  nftTokenId: fish.nftTokenId,
                  valueLabel: `${fish.weightKg.toFixed(2)} kg`,
                  ownerOrSellerLabel: fish.caughtByAccount
                    ? `Angler: ${fish.caughtByAccount}`
                    : undefined,
                });
              };
              return (
                <WalletAssetPortraitCard
                  key={fish.id}
                  compact
                  dataAttrs={{ 'data-my-things-fish': fish.speciesId }}
                  badgeLabel={`${fish.weightKg.toFixed(1)}kg`}
                  badgeTone="sky"
                  title={fish.speciesName}
                  visualAspectClass="aspect-square"
                  visual={
                    <div className="w-full h-full">
                      <Fish3dThumbnail
                        speciesId={fish.speciesId}
                        speciesName={fish.speciesName}
                        colorHex={fish.colorHex}
                        variant="studio"
                        onInspect={openFishPreview}
                      />
                    </div>
                  }
                  extraFooter={
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-my-things-fish-view-btn={fish.id}
                        onClick={() => {
                          soundEngine.playUiClick();
                          openFishPreview();
                        }}
                        className="flex-1 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-[9px] font-bold cursor-pointer"
                      >
                        View
                      </button>
                      {!fish.isMintedNft && (
                        <button
                          type="button"
                          data-my-things-release-fish-btn={fish.id}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onReleaseFish(fish.id);
                          }}
                          className="flex-1 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[9px] font-bold cursor-pointer"
                        >
                          Free
                        </button>
                      )}
                    </div>
                  }
                />
              );
            })}

            {playerListedFish.map((listing) => (
              <WalletAssetPortraitCard
                key={listing.listingId}
                compact
                dataAttrs={{ 'data-my-things-listed-fish': listing.listingId }}
                badgeLabel="Listed"
                badgeTone="amber"
                title={listing.speciesName}
                visualAspectClass="aspect-square"
                visual={
                  <div className="w-full h-full">
                    <Fish3dThumbnail
                      speciesId={listing.speciesId}
                      speciesName={listing.speciesName}
                      colorHex={listing.colorHex}
                      variant="studio"
                      onInspect={() =>
                        onPreviewFish({
                          speciesId: listing.speciesId,
                          speciesName: listing.speciesName,
                          rarity: listing.rarity,
                          weightKg: listing.weightKg,
                          lengthCm: listing.lengthCm,
                          waterZoneLabel: listing.waterZoneLabel,
                          colorHex: listing.colorHex,
                          isTrophy: listing.isTrophy,
                          isMintedNft: true,
                          nftTokenId: listing.nftTokenId,
                          valueLabel: `${listing.priceRespite.toLocaleString()} RESPITE`,
                          ownerOrSellerLabel: 'Listed by you',
                        })
                      }
                    />
                  </div>
                }
                statusLabel={`${listing.priceRespite.toLocaleString()} RSP`}
                statusTone="amber"
              />
            ))}

            {!inventory.hasTesterWelcomePass &&
              caughtFishBucket.length === 0 &&
              playerListedFish.length === 0 && (
                <div className="col-span-full py-8 px-4 text-center rounded-2xl bg-white/95 text-neutral-800 border border-white shadow-md text-xs space-y-1">
                  <div className="font-bold text-neutral-900">No loot yet</div>
                  <div className="text-[11px] text-neutral-500">
                    Caught fish and special passes will show up here.
                  </div>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
};
