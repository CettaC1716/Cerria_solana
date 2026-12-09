import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Backpack,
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
import {
  CitizenPassportCardArtwork,
  VerifiedCitizenBadge,
} from './CitizenPassportCardArtwork';
import type { CitizenPassportRecord } from '../lib/citizenPassport';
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
  /** Minted Citizen On-Chain Passport displayed in My Things -> Loot */
  citizenPassportRecord?: CitizenPassportRecord | null;
  citizenAvatarUrl?: string;
  citizenNetWorthUsd?: number;
  onOpenCitizenPassportStudio?: () => void;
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
  citizenPassportRecord = null,
  citizenAvatarUrl = '/assets/aistudio/avatars/player_male_default.png',
  citizenNetWorthUsd = 0,
  onOpenCitizenPassportStudio,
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
            ? 'bg-amber-400/20 text-amber-300 border-amber-400/45 hover:bg-rose-500/25 hover:text-rose-200 hover:border-rose-400/45 shadow-xs'
            : 'bg-[#0a0e12] text-[#8796a6] border-white/[0.12] hover:bg-[#19212a] hover:text-white hover:border-white/[0.22]'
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
          ? 'relative w-full h-full flex-1 flex flex-col bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] overflow-hidden min-h-0'
          : 'relative flex-1 flex flex-col rounded-[28px] bg-[#0d1217] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-[#dfe5ec] overflow-hidden min-h-0'
      }
    >
      {/* Header matching Settings / Profile Dark Obsidian */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.08] bg-[#13191f] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Backpack className="w-4 h-4 text-[#5cce14] stroke-[2.2] shrink-0" aria-hidden="true" />
          <h2 className="text-[13px] font-semibold tracking-tight text-white truncate leading-none">
            Backpack
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10.5px] font-mono tabular-nums text-[#8796a6]">
            {pocketTotalCount} {pocketTotalCount === 1 ? 'item' : 'items'}
          </span>

          {!embeddedInPhone && onClose && (
            <button
              type="button"
              data-close-my-things-btn="true"
              onClick={() => {
                soundEngine.playUiCancel();
                onClose();
              }}
              className="w-7 h-7 rounded-xl bg-[#0a0e12] hover:bg-rose-500/20 border border-white/[0.10] text-[#8796a6] hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer active:scale-95 shrink-0"
              aria-label="Close Backpack"
            >
              <X className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col px-3 pt-2.5 overflow-hidden">
        {/* 4 Pocket-Bag Segmented Tabs (Matched to Settings Obsidian Tab Style) */}
        <div
          role="tablist"
          aria-label="Backpack Sections"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08] shrink-0"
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
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap truncate transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                  isSelected
                    ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-xs'
                    : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={`text-[9px] font-mono tabular-nums ${
                      isSelected ? 'text-[#5cce14]' : 'text-[#5b6876]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Compact Sort Row (Matched to Settings Segmented Control Style) */}
        {activeSection !== 'collectibles' && (
          <div className="flex items-center justify-between gap-2 mt-2 px-0.5 shrink-0">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#8796a6]">
              <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
              <span>Sort</span>
            </span>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0a0e12] border border-white/[0.08]">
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
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all cursor-pointer ${
                    sortMode === opt.id
                      ? 'bg-[#19212a] text-white ring-1 ring-[#5cce14]/65'
                      : 'text-[#8796a6] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Obsidian Hang-Tag Cards Grid (with signature metallic lanyard clasp) */}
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
                            ? 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004]'
                            : 'bg-[#0a0e12] hover:bg-[#1f2935] text-[#dfe5ec] border border-white/[0.14]'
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
                          ? 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004]'
                          : 'bg-[#0a0e12] hover:bg-[#1f2935] text-[#dfe5ec] border border-white/[0.14]'
                      }`}
                    >
                      {isActive ? 'Dismount' : 'Ride'}
                    </button>
                  }
                />
              );
            })}

            {sortedVehicles.length === 0 && (
              <div className="col-span-full py-8 px-4 text-center rounded-2xl bg-[#13191f] text-[#dfe5ec] border border-white/[0.09] text-xs space-y-1">
                <div className="font-semibold text-white">No vehicles yet</div>
                <div className="text-[11px] text-[#8796a6]">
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
              <div className="py-8 px-4 text-center rounded-2xl bg-[#13191f] text-[#dfe5ec] border border-white/[0.09] text-xs space-y-1">
                <div className="font-semibold text-white">No gifts in bag</div>
                <div className="text-[11px] text-[#8796a6]">
                  Flowers & cafe treats bought in town appear here to gift to neighbors.
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: LOOT & PASSES (Citizen Passport + Cerria Tester Pass + Caught Fish + Listed Fish) */}
        {activeSection === 'collectibles' && (
          <div data-my-things-section="collectibles" className="grid grid-cols-3 gap-1.5 pt-2.5 pb-3">
            {(inventory.hasCitizenPassport || citizenPassportRecord) && (
              <div
                data-my-things-citizen-passport="true"
                className="col-span-3 space-y-2 rounded-[18px] bg-[#151c24] text-[#dfe5ec] border border-white/[0.11] shadow-[0_8px_22px_rgba(0,0,0,0.4)] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <VerifiedCitizenBadge size="xs" />
                    <span className="text-[11px] font-semibold leading-tight text-white">
                      Solana × CoinGecko Pass · {citizenPassportRecord?.serialId || 'COLLECTED'}
                    </span>
                  </div>
                  {onOpenCitizenPassportStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenCitizenPassportStudio();
                      }}
                      className="px-2 py-0.5 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      View Pass
                    </button>
                  )}
                </div>
                <div className="rounded-[14px] bg-[radial-gradient(circle_at_50%_42%,#131E26_0%,#080C14_100%)] p-2">
                  <CitizenPassportCardArtwork
                    compact
                    displayName={citizenPassportRecord?.displayName || 'Collector'}
                    avatarUrl={citizenAvatarUrl}
                    roleLabel="Event Collector"
                    serialId={citizenPassportRecord?.serialId || 'CR-SOL-EVENT01'}
                    netWorthUsd={citizenNetWorthUsd}
                    fxRate={1}
                    displayCurrency={citizenPassportRecord?.displayCurrency || 'usd'}
                    theme={citizenPassportRecord?.theme || 'solana_iridescent'}
                    isVerified
                    showAchievementBadge={citizenPassportRecord?.showAchievementBadge ?? true}
                    achievementTitle={citizenPassportRecord?.achievementTitle || 'Genesis Collector'}
                  />
                </div>
              </div>
            )}

            {inventory.hasTesterWelcomePass && (
              <div
                data-my-things-tester-pass="true"
                className="col-span-3 rounded-[16px] bg-[#151c24] text-[#dfe5ec] border border-white/[0.11] shadow-[0_8px_20px_rgba(0,0,0,0.4)] p-2 flex items-center gap-2.5"
              >
                <div className="w-16 aspect-[1.62/1] rounded-lg overflow-hidden shrink-0 shadow-sm ring-1 ring-white/15">
                  <HanaTesterPassCardArtwork />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-white truncate">
                    Cerria Tester Pass
                  </div>
                  <div className="text-[9.5px] text-[#5cce14] font-medium truncate mt-0.5">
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
                        className="flex-1 py-1 rounded-lg bg-[#0a0e12] hover:bg-[#1f2935] text-[#dfe5ec] border border-white/[0.14] text-[9px] font-bold cursor-pointer"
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
                          className="flex-1 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 text-[9px] font-bold cursor-pointer"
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
              !inventory.hasCitizenPassport &&
              !citizenPassportRecord &&
              caughtFishBucket.length === 0 &&
              playerListedFish.length === 0 && (
                <div className="col-span-full py-8 px-4 text-center rounded-2xl bg-[#13191f] text-[#dfe5ec] border border-white/[0.09] text-xs space-y-1">
                  <div className="font-semibold text-white">No loot yet</div>
                  <div className="text-[11px] text-[#8796a6]">
                    Caught fish, your Citizen Passport, and special passes will show up here.
                  </div>
                </div>
              )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
