import React, { useMemo, useState } from 'react';
import { Building2, DoorOpen, Store } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  partitionMyThingsInventory,
  sanitizeOwnedItemLabel,
} from './myThingsRules';

export interface MyApartmentPhoneAppProps {
  hasOwnedHouse: boolean;
  ownerDisplayName: string;
  architectureTitle: string;
  architectureImageSrc: string;
  deedBadgeLabel?: string | null;
  onEnterMyApartment: () => void;
  ownedMerchantItemIds?: readonly string[];
  placedLotIdByBuildingForm?: Partial<Record<string, string>>;
  hasActiveRentedLot?: boolean;
  onPlaceShopBuilding?: (buildingFormId: string) => void;
  onRemoveShopBuilding?: (buildingFormId: string) => void;
  onUploadShopBillboardLogo?: (buildingFormId: string, logoUrl: string | null) => void;
}

const APARTMENT_RING_SLOTS = Array.from({ length: 10 }, (_, idx) => idx);

const ApartmentSpiralRings: React.FC<{ idPrefix?: string; compact?: boolean }> = ({
  idPrefix = 'apt',
  compact = false,
}) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute top-0 z-20 flex items-start justify-between ${
      compact ? 'inset-x-4' : 'inset-x-5'
    }`}
  >
    {APARTMENT_RING_SLOTS.map((slot) => {
      const gradId = `${idPrefix}SpiralWire-${slot}`;
      return (
        <svg
          key={slot}
          viewBox="0 0 18 24"
          className={`${
            compact ? 'w-[13px] h-[19px]' : 'w-[15px] h-[22px]'
          } drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="45%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <circle cx="9" cy="18.2" r="3.2" fill="#070a0d" fillOpacity="0.95" />
          <circle cx="9" cy="18.2" r="2.1" fill="#020508" />
          <path
            d="M5.6 18.2 C5.0 7.2, 5.4 2.2, 7.6 2.2 C9.3 2.2, 9.6 7.5, 8.9 18.2"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M9.6 18.2 C9.0 7.2, 9.4 2.2, 11.6 2.2 C13.3 2.2, 13.6 7.5, 12.9 18.2"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    })}
  </div>
);

export const MyApartmentPhoneApp: React.FC<MyApartmentPhoneAppProps> = ({
  hasOwnedHouse,
  ownerDisplayName,
  architectureTitle,
  architectureImageSrc,
  deedBadgeLabel,
  onEnterMyApartment,
  ownedMerchantItemIds = [],
  placedLotIdByBuildingForm,
  hasActiveRentedLot = false,
  onPlaceShopBuilding,
  onRemoveShopBuilding,
  onUploadShopBillboardLogo,
}) => {
  const [activeTab, setActiveTab] = useState<'apartment' | 'shops'>('apartment');
  const [brokenShopImages, setBrokenShopImages] = useState<Record<string, boolean>>({});

  const ownedShopBuildings = useMemo(() => {
    const inv = partitionMyThingsInventory({
      ownedMerchantItemIds,
      ownedApparelIds: [],
      ownedScooterIds: [],
      hasHouseOwnership: hasOwnedHouse,
      caughtFishCount: 0,
      listedFishCount: 0,
      characterGender: 'female',
    });
    return inv.ownedPropertyItems.filter(
      (item) => item.category === 'nft_shop_building' && Boolean(item.buildingFormId),
    );
  }, [ownedMerchantItemIds, hasOwnedHouse]);

  return (
    <div
      data-my-apartment-phone-app="true"
      className="flex-1 min-h-0 flex flex-col bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] overflow-hidden"
    >
      {/* Obsidian App Header (matches Settings & Backpack) */}
      <div className="px-3.5 py-2.5 bg-[#13191f] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <Building2 className="w-4 h-4 text-[#5cce14] stroke-[2.2] shrink-0" aria-hidden="true" />
          <h2 className="text-[13px] font-semibold tracking-tight text-white whitespace-nowrap">
            My Property
          </h2>
        </div>
        {hasOwnedHouse && deedBadgeLabel ? (
          <span className="text-[10px] font-mono tabular-nums font-semibold text-[#5cce14] truncate min-w-0">
            {deedBadgeLabel}
          </span>
        ) : (
          <span className="text-[10.5px] text-white/45 truncate min-w-0">
            {ownerDisplayName}
          </span>
        )}
      </div>

      {/* 2 Segmented Property Tabs (Settings obsidian style) */}
      <div className="px-3 pt-2.5 pb-2 bg-[#13191f]/55 border-b border-white/[0.06] shrink-0">
        <div
          role="tablist"
          aria-label="My Property Sections"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apartment'}
            data-my-property-tab="apartment"
            onClick={() => {
              soundEngine.playUiClick();
              setActiveTab('apartment');
            }}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'apartment'
                ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                : 'text-white/55 hover:text-white/85 border border-transparent'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Apartment</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shops'}
            data-my-property-tab="shops"
            onClick={() => {
              soundEngine.playUiClick();
              setActiveTab('shops');
            }}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'shops'
                ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                : 'text-white/55 hover:text-white/85 border border-transparent'
            }`}
          >
            <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Shop Buildings</span>
            <span
              className={`text-[10px] font-mono tabular-nums font-bold ${
                activeTab === 'shops' ? 'text-[#5cce14]' : 'text-white/40'
              }`}
            >
              {ownedShopBuildings.length}
            </span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 flex flex-col">
        {activeTab === 'apartment' ? (
          <div className="relative pt-3 my-auto">
            <ApartmentSpiralRings idPrefix="apt-main" />

            {!hasOwnedHouse ? (
              <div
                data-my-apartment-empty-state="true"
                className="rounded-[22px] p-6 bg-[#151c24] border border-white/[0.10] shadow-[0_14px_32px_rgba(0,0,0,0.5)] text-center space-y-2.5 select-none"
              >
                <div className="w-11 h-11 mx-auto rounded-xl bg-[#0a0e12] border border-white/[0.08] text-white/55 flex items-center justify-center">
                  <Building2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="text-[14px] font-bold tracking-tight text-white">
                  No Deed Yet
                </div>
                <p className="text-[11px] text-white/55 leading-relaxed max-w-[230px] mx-auto">
                  Visit Hana at West Plaza Commercial Hub to purchase your first Glass Modern House
                  or Spring Courtyard Villa.
                </p>
              </div>
            ) : (
              <div className="rounded-[22px] overflow-hidden bg-[#151c24] border border-white/[0.11] shadow-[0_14px_34px_rgba(0,0,0,0.56)]">
                {/* Real Apartment Exterior Image */}
                <div className="h-44 w-full overflow-hidden bg-[#0a0e12] relative">
                  <img
                    src={architectureImageSrc || '/assets/kiosk/glass_modern_exterior.jpg'}
                    alt={architectureTitle}
                    className="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#151c24] via-[#151c24]/45 to-transparent"
                  />
                </div>

                {/* Obsidian Deed Footer */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-medium text-white/50">
                        Private Residence
                      </div>
                      <div className="text-[15px] font-bold tracking-tight text-white leading-tight mt-0.5 truncate">
                        {architectureTitle}
                      </div>
                    </div>
                    {deedBadgeLabel && (
                      <span className="text-[10px] font-mono tabular-nums font-semibold text-[#5cce14] shrink-0 pt-0.5">
                        {deedBadgeLabel}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-white/60 leading-snug">
                    Enter your apartment anytime to decorate rooms and manage visitor access.
                  </p>

                  <button
                    type="button"
                    data-smartphone-enter-my-apartment-btn="true"
                    onClick={() => {
                      soundEngine.playUiConfirm();
                      onEnterMyApartment();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] font-bold text-xs tracking-wide flex items-center justify-center gap-2 shadow-[0_4px_14px_rgba(75,204,0,0.22)] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <DoorOpen className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    <span>Enter My Apartment</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div data-my-property-shops-section="true" className="space-y-3.5 pt-0.5 pb-2">
            {ownedShopBuildings.length > 0 ? (
              ownedShopBuildings.map((item, idx) => {
                const formId = item.buildingFormId!;
                const placedLotId = placedLotIdByBuildingForm?.[formId];
                const cleanName = sanitizeOwnedItemLabel(item.name);
                const imageBroken = Boolean(brokenShopImages[item.id]);
                return (
                  <div
                    key={item.id}
                    data-my-things-property-item={item.id}
                    className="relative pt-2.5"
                  >
                    <ApartmentSpiralRings idPrefix={`shop-${idx}`} compact />

                    <div className="rounded-[20px] overflow-hidden bg-[#151c24] border border-white/[0.11] shadow-[0_10px_26px_rgba(0,0,0,0.48)]">
                      {/* Real 3D Shop Building Render Banner */}
                      <div className="h-28 w-full overflow-hidden bg-[#0a0e12] relative flex items-center justify-center">
                        {item.renderImagePath && !imageBroken ? (
                          <img
                            src={item.renderImagePath}
                            alt={cleanName}
                            onError={() =>
                              setBrokenShopImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Store className="w-8 h-8 text-white/25" aria-hidden="true" />
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#151c24] via-[#151c24]/50 to-transparent"
                        />
                        {item.footprintLabel && (
                          <span className="absolute bottom-2 left-3 text-[10px] font-mono tabular-nums font-medium text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                            {item.footprintLabel}
                          </span>
                        )}
                      </div>

                      {/* Obsidian Deed Footer */}
                      <div className="px-3.5 pt-2 pb-3 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold tracking-tight text-white truncate">
                            {cleanName}
                          </div>
                          <div
                            className={`text-[10.5px] truncate mt-0.5 flex items-center gap-1.5 ${
                              placedLotId ? 'text-[#5cce14] font-medium' : 'text-white/50'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                placedLotId ? 'bg-[#5cce14]' : 'bg-white/30'
                              }`}
                            />
                            <span className="truncate">
                              {placedLotId ? 'Placed on Lot' : 'Ready to place on rented lot'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {placedLotId ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onRemoveShopBuilding?.(formId);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#1c2530] hover:bg-[#253140] border border-white/[0.10] text-white/85 text-[10.5px] font-semibold cursor-pointer transition-colors"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  const url = window.prompt(
                                    'Paste your shop sign logo image URL (leave blank to clear):',
                                  );
                                  if (url === null) return;
                                  const trimmed = url.trim();
                                  onUploadShopBillboardLogo?.(formId, trimmed ? trimmed : null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#19212a] hover:bg-[#222d3a] border border-sky-400/35 text-sky-300 text-[10.5px] font-semibold cursor-pointer transition-colors"
                              >
                                Logo
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={!hasActiveRentedLot}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onPlaceShopBuilding?.(formId);
                              }}
                              className={`px-3 py-1.5 rounded-lg text-[10.5px] font-bold transition-colors ${
                                hasActiveRentedLot
                                  ? 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] shadow-[0_2px_10px_rgba(75,204,0,0.2)] cursor-pointer'
                                  : 'bg-[#0a0e12] border border-white/[0.10] text-white/50 cursor-not-allowed'
                              }`}
                            >
                              {hasActiveRentedLot ? 'Place' : 'Rent Lot'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="relative pt-3 my-auto">
                <ApartmentSpiralRings idPrefix="shop-empty" />
                <div className="py-7 px-5 text-center rounded-[22px] bg-[#151c24] border border-white/[0.10] shadow-[0_14px_32px_rgba(0,0,0,0.5)] text-xs space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-xl bg-[#0a0e12] border border-white/[0.08] text-white/50 flex items-center justify-center">
                    <Store className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="text-[14px] font-bold tracking-tight text-white">
                    No Shop Buildings Owned
                  </div>
                  <div className="text-[11px] text-white/55 leading-relaxed max-w-[230px] mx-auto">
                    Visit Hana at West Plaza Commercial Hub to purchase shop buildings for your
                    rented commercial lots.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
