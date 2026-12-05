import React, { useEffect, useMemo, useState } from 'react';
import { Gift, Send, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { CAFE_MENU_ITEMS } from '../game/cerriaCafeRules';
import {
  npcIdToCitizenId,
  type NpcClosenessStore,
  type NpcId,
} from '../game/npcClosenessEngine';
import {
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS,
  EMPTY_GIFT_PICKER_HINT,
  filterGiftPickerItems,
  hasGiftedNpcToday,
  type GiftCatalogItem,
  type GiftItemInput,
} from '../game/npcGiftEngine';
import { resolveNpcPhotoUrl, useNpcPortraitVersion } from '../game/npcPortraitRegistry';
import {
  GiftItemArtwork,
  resolveGiftVisualKindFromCafeId,
  resolveGiftVisualKindFromPreviewGiftKind,
  type GiftVisualKind,
} from './GiftItemArtwork';

export interface NpcDockGiftModalProps {
  npcId: NpcId;
  displayName: string;
  ownedBagItemIds: readonly string[];
  npcClosenessStore: NpcClosenessStore;
  onSendGift: (itemInput: GiftItemInput, label: string) => void;
  onClose: () => void;
}

interface StackedGiftEntry {
  item: GiftCatalogItem;
  count: number;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  visualKind: GiftVisualKind;
}

const CAFE_BY_ID = new Map(CAFE_MENU_ITEMS.map((item) => [item.id as string, item]));
const SPECIAL_GIFT_BY_ID = new Map(
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS.map((item) => [item.id as string, item]),
);

function resolveGiftVisualSpec(item: GiftCatalogItem): Pick<
  StackedGiftEntry,
  'subtitle' | 'accentHex' | 'secondaryHex' | 'visualKind'
> {
  const cafe = CAFE_BY_ID.get(item.itemId);
  if (cafe) {
    return {
      subtitle: cafe.prepHint,
      accentHex: cafe.accentHex,
      secondaryHex: cafe.category === 'drink' ? '#FDE68A' : '#F3E8D2',
      visualKind: resolveGiftVisualKindFromCafeId(cafe.id),
    };
  }

  const special = SPECIAL_GIFT_BY_ID.get(item.itemId);
  if (special) {
    return {
      subtitle: special.description,
      accentHex: special.primaryHex,
      secondaryHex: special.accentHex,
      visualKind: resolveGiftVisualKindFromPreviewGiftKind(special.previewGiftKind),
    };
  }

  if (item.category === 'cooked_dish') {
    return {
      subtitle: 'Homemade dish from your kitchen',
      accentHex: '#FB923C',
      secondaryHex: '#FEF3C7',
      visualKind: 'cooked_dish',
    };
  }

  return {
    subtitle: 'Thoughtful gift from your bag',
    accentHex: '#F43F5E',
    secondaryHex: '#FFE4E6',
    visualKind: 'gift_box',
  };
}

export const NpcDockGiftModal: React.FC<NpcDockGiftModalProps> = ({
  npcId,
  displayName,
  ownedBagItemIds,
  npcClosenessStore,
  onSendGift,
  onClose,
}) => {
  useNpcPortraitVersion();

  const stackedGifts = useMemo<StackedGiftEntry[]>(() => {
    const eligible = filterGiftPickerItems(ownedBagItemIds);
    const byId = new Map<string, { item: GiftCatalogItem; count: number }>();
    for (const item of eligible) {
      const existing = byId.get(item.itemId);
      if (existing) {
        existing.count += 1;
      } else {
        byId.set(item.itemId, { item, count: 1 });
      }
    }
    return Array.from(byId.values()).map(({ item, count }) => ({
      item,
      count,
      ...resolveGiftVisualSpec(item),
    }));
  }, [ownedBagItemIds]);

  const totalUnits = useMemo(
    () => stackedGifts.reduce((sum, entry) => sum + entry.count, 0),
    [stackedGifts],
  );

  const giftedToday = useMemo(
    () => hasGiftedNpcToday(npcClosenessStore, npcId),
    [npcClosenessStore, npcId],
  );

  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    () => stackedGifts[0]?.item.itemId ?? null,
  );

  useEffect(() => {
    if (stackedGifts.length === 0) {
      setSelectedItemId(null);
      return;
    }
    if (!selectedItemId || !stackedGifts.some((g) => g.item.itemId === selectedItemId)) {
      setSelectedItemId(stackedGifts[0].item.itemId);
    }
  }, [stackedGifts, selectedItemId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const selectedEntry = useMemo(
    () => stackedGifts.find((g) => g.item.itemId === selectedItemId) ?? stackedGifts[0] ?? null,
    [stackedGifts, selectedItemId],
  );

  const portraitUrl = useMemo(
    () => resolveNpcPhotoUrl(npcIdToCitizenId(npcId), 'avatar'),
    [npcId],
  );

  const handleConfirmSend = (entry: StackedGiftEntry | null) => {
    if (!entry || giftedToday) return;
    onSendGift(entry.item.itemId, entry.item.name);
  };

  return (
    <div
      data-npc-dock-gift-picker="true"
      role="dialog"
      aria-label={`Send Gift to ${displayName}`}
      className="cerria-popover-enter fixed bottom-[calc(146px+var(--safe-bottom))] left-1/2 -translate-x-1/2 z-[55] w-[372px] max-w-[94vw] max-h-[min(420px,54vh)] rounded-[22px] bg-[#101622]/94 border border-white/15 text-white shadow-[0_24px_60px_rgba(0,0,0,0.52)] backdrop-blur-xl flex flex-col overflow-hidden pointer-events-auto"
    >
      {/* Recipient Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-9 h-9 rounded-full overflow-hidden border border-white/20 bg-white/10 shrink-0">
            <img
              src={portraitUrl}
              alt={displayName}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-tight text-white truncate">
              Give to {displayName}
            </h2>
            <p
              className={`text-[11px] truncate ${
                giftedToday ? 'text-amber-300/90' : 'text-white/60'
              }`}
            >
              {giftedToday
                ? 'Already gifted today · Try again tomorrow'
                : totalUnits > 0
                  ? `1 gift available today · ${totalUnits} in bag`
                  : '1 gift available today'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onClose();
          }}
          className="w-7 h-7 rounded-full bg-white/8 hover:bg-white/18 text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          aria-label="Close gift picker"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Compact 3-Column Gift Card Grid */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 min-h-0">
        {stackedGifts.length === 0 ? (
          <div className="py-7 px-4 flex flex-col items-center text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-rose-300/90">
              <Gift className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold text-white/90">Your gift bag is empty</p>
            <p className="text-[11px] text-white/60 leading-relaxed max-w-[260px]">
              {EMPTY_GIFT_PICKER_HINT}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {stackedGifts.map((entry) => {
              const isSelected = selectedEntry?.item.itemId === entry.item.itemId;
              return (
                <button
                  key={entry.item.itemId}
                  type="button"
                  disabled={giftedToday}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedItemId(entry.item.itemId);
                  }}
                  onDoubleClick={() => handleConfirmSend(entry)}
                  title={`${entry.item.name} — ${entry.subtitle}`}
                  className={`group relative rounded-2xl border px-2 py-2.5 flex flex-col items-center text-center transition-all ${
                    giftedToday
                      ? 'bg-white/[0.04] border-white/8 opacity-65 cursor-not-allowed'
                      : isSelected
                        ? 'bg-white/[0.13] border-rose-400/80 shadow-[0_6px_18px_rgba(244,63,94,0.18)] cursor-pointer'
                        : 'bg-white/[0.05] hover:bg-white/[0.10] border-white/10 hover:border-white/25 hover:-translate-y-0.5 cursor-pointer'
                  }`}
                >
                  {entry.count > 1 && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/55 text-[10px] font-semibold text-white/90 tabular-nums leading-none">
                      ×{entry.count}
                    </span>
                  )}

                  <div
                    className="w-[52px] h-[52px] rounded-2xl flex items-center justify-center mb-1.5 transition-transform group-hover:scale-105"
                    style={{
                      background: `radial-gradient(circle at 50% 35%, ${entry.accentHex}33 0%, ${entry.accentHex}10 72%, transparent 100%)`,
                      border: `1px solid ${entry.accentHex}33`,
                    }}
                  >
                    <GiftItemArtwork kind={entry.visualKind} uid={entry.item.itemId} />
                  </div>

                  <span className="text-[11px] font-medium text-white/92 leading-tight line-clamp-2 w-full">
                    {entry.item.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Contiguous Selected Gift Preview + Single Primary Send CTA */}
      {stackedGifts.length > 0 && selectedEntry && (
        <div className="px-3.5 py-2.5 border-t border-white/10 bg-white/[0.03] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {selectedEntry.item.name}
              {selectedEntry.count > 1 ? (
                <span className="ml-1.5 text-[11px] font-medium text-white/55 tabular-nums">
                  ×{selectedEntry.count}
                </span>
              ) : null}
            </p>
            <p className="text-[11px] text-white/55 truncate">{selectedEntry.subtitle}</p>
          </div>

          <button
            type="button"
            disabled={giftedToday}
            onClick={() => handleConfirmSend(selectedEntry)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed bg-[#E11D48] hover:bg-[#F43F5E] active:scale-[0.98]"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{giftedToday ? 'Sent Today' : 'Send Gift'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
