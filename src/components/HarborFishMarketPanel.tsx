import React, { useEffect, useMemo, useState } from 'react';
import { Award, Eye, Fish, Scale, Sparkles, Tag, Trash2 } from 'lucide-react';
import {
  getFishSpeciesRespiteStandardPrice,
  type CaughtFishItem,
  type FishNftMarketplaceListing,
} from '../game/cerriaFishingMarket';
import { soundEngine } from '../game/audio';
import {
  DEFAULT_FALLBACK_SOL_USD,
  SOLANA_CONFIG,
  formatShortSolanaAddress,
  isValidSolanaAddress,
  respiteToSol,
  respiteToUsd,
} from '../lib/solanaConfig';
import { fetchSolanaSimplePrices } from '../lib/coingecko';
import { buildCerriaBlinkShareUrl } from '../lib/solanaPay';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import {
  Fish3dPreviewModal,
  Fish3dThumbnail,
  type Fish3dPreviewSpec,
} from './Fish3dPreviewModal';

export interface HarborFishMarketPanelProps {
  walletConnected: boolean;
  playerAccountId: string;
  cerbuckBalance: number;
  respiteBalance: number;
  solUsdPrice?: number;
  caughtFishBucket: CaughtFishItem[];
  fishMarketListings: FishNftMarketplaceListing[];
  onConnectWallet?: () => void;
  onSellCaughtFish?: (fish: CaughtFishItem) => void;
  onReleaseCaughtFish?: (fish: CaughtFishItem) => void;
  onReleaseAllCommonFish?: () => void;
  onMintFishAsNft?: (fish: CaughtFishItem) => Promise<boolean> | boolean | void;
  onListFishNftOnMarket?: (
    fish: CaughtFishItem,
    priceRespite: number,
  ) => Promise<boolean> | boolean | void;
  onBuyFishNftFromMarket?: (
    listing: FishNftMarketplaceListing,
  ) => Promise<boolean> | boolean | void;
}

function formatFriendlyAnglerHandle(rawAccount: string): string {
  const clean = (rawAccount || '').trim();
  if (!clean) return 'Angler';
  if (isValidSolanaAddress(clean)) {
    return formatShortSolanaAddress(clean, 4, 4);
  }
  return clean.startsWith('@') ? clean : `@${clean}`;
}

function getRarityPillClass(rarity: string): string {
  if (rarity === 'Mythic') return 'bg-[#F3E8FF] text-[#6B21A8] border-[#D8B4FE]';
  if (rarity === 'Rare') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
  if (rarity === 'Uncommon') return 'bg-[#DCF5F7] text-[#0E697D] border-[#99DCE4]';
  return 'bg-[#EFF6F7] text-[#3B6D7B] border-[#C5E0E5]';
}

export const HarborFishMarketPanel: React.FC<HarborFishMarketPanelProps> = ({
  walletConnected,
  playerAccountId,
  cerbuckBalance,
  respiteBalance,
  solUsdPrice: solUsdPriceProp,
  caughtFishBucket,
  fishMarketListings,
  onConnectWallet,
  onSellCaughtFish,
  onReleaseCaughtFish,
  onReleaseAllCommonFish,
  onMintFishAsNft,
  onListFishNftOnMarket,
  onBuyFishNftFromMarket,
}) => {
  const [subTab, setSubTab] = useState<'bucket' | 'board'>('bucket');
  const [selectedBucketFishId, setSelectedBucketFishId] = useState<string>(
    () => caughtFishBucket[0]?.id ?? '',
  );
  const [selectedListingId, setSelectedListingId] = useState<string>(
    () => fishMarketListings[0]?.listingId ?? '',
  );
  const [listingPriceByFishId, setListingPriceByFishId] = useState<Record<string, string>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [preview3dFish, setPreview3dFish] = useState<Fish3dPreviewSpec | null>(null);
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

  const normalizedSelf = playerAccountId.trim();
  const otherPlayerListings = useMemo(
    () =>
      fishMarketListings.filter(
        (l) => l.sellerNearAccount.trim() !== normalizedSelf,
      ),
    [fishMarketListings, normalizedSelf],
  );
  const myListings = useMemo(
    () =>
      fishMarketListings.filter(
        (l) => l.sellerNearAccount.trim() === normalizedSelf,
      ),
    [fishMarketListings, normalizedSelf],
  );

  const selectedBucketFish =
    caughtFishBucket.find((f) => f.id === selectedBucketFishId) ?? caughtFishBucket[0] ?? null;
  const selectedBoardListing =
    otherPlayerListings.find((l) => l.listingId === selectedListingId) ??
    otherPlayerListings[0] ??
    null;

  const hasCommonFish = caughtFishBucket.some((f) => !f.isMintedNft && f.rarity === 'Common');

  const openBucket3d = (fish: CaughtFishItem) => {
    const cerbuckValue = Math.max(5, fish.sellValueCerbuck || fish.sellValueCercoin || 25);
    const defaultRsp = Math.max(
      1,
      fish.suggestedRespitePrice || getFishSpeciesRespiteStandardPrice(fish.speciesId) || 1,
    );
    setPreview3dFish({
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
      valueLabel: fish.isMintedNft ? `${defaultRsp} RESPITE` : `+${cerbuckValue} CerBucks`,
      ownerOrSellerLabel: fish.caughtByAccount
        ? `Angler: ${formatFriendlyAnglerHandle(fish.caughtByAccount)}`
        : undefined,
    });
  };

  const openListing3d = (listing: FishNftMarketplaceListing) => {
    setPreview3dFish({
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
      valueLabel: `${listing.priceRespite} RESPITE`,
      ownerOrSellerLabel: `Seller: ${formatFriendlyAnglerHandle(listing.sellerNearAccount)}`,
    });
  };

  return (
    <div
      data-harbor-fish-market-panel="true"
      className="h-full flex flex-col gap-3 min-h-0"
    >
      {/* Top Sub-Tab & Balance Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-[#F7FDFD] border border-[#B6DDE3] shadow-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-harbor-fish-subtab="bucket"
            onClick={() => {
              soundEngine.playUiClick();
              setSubTab('bucket');
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
              subTab === 'bucket'
                ? 'bg-[#0E8A96] text-white border-[#0E8A96] shadow-xs'
                : 'bg-white text-[#2A5E6C] border-[#B6DDE3] hover:bg-[#E8F7F8]'
            }`}
          >
            My Bucket ({caughtFishBucket.length}/20)
          </button>
          <button
            type="button"
            data-harbor-fish-subtab="board"
            onClick={() => {
              soundEngine.playUiClick();
              setSubTab('board');
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
              subTab === 'board'
                ? 'bg-[#0E8A96] text-white border-[#0E8A96] shadow-xs'
                : 'bg-white text-[#2A5E6C] border-[#B6DDE3] hover:bg-[#E8F7F8]'
            }`}
          >
            Harbor Board ({otherPlayerListings.length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1 rounded-full bg-[#FFF5DF] border border-[#ECCD8B] text-[#9A5B13] text-xs font-bold tabular-nums">
            {cerbuckBalance.toLocaleString()} CerBucks
          </span>
          {subTab === 'bucket' && hasCommonFish && onReleaseAllCommonFish && walletConnected && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onReleaseAllCommonFish();
                setFeedback({
                  kind: 'success',
                  text: 'Released all Common fish back into the lagoon.',
                });
              }}
              className="px-3 py-1 rounded-full bg-white hover:bg-[#F3F8F9] border border-[#B6DDE3] text-[#3B6D7B] text-xs font-semibold cursor-pointer transition-colors"
            >
              Release Common
            </button>
          )}
          {!walletConnected && onConnectWallet && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onConnectWallet();
              }}
              className="px-3.5 py-1 rounded-full bg-[#0E8A96] hover:bg-[#0B737E] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Sign in to Trade
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shrink-0 ${
            feedback.kind === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
              : 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] opacity-70 hover:opacity-100 cursor-pointer font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 2-Column Editorial Split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Grid (7 cols) */}
        <div className="lg:col-span-7 flex flex-col min-h-0 gap-3 overflow-y-auto pr-1">
          {subTab === 'bucket' ? (
            <>
              {caughtFishBucket.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-[24px] border border-dashed border-[#A7D5DC] bg-[#F7FDFD]/80 space-y-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#DFF4F6] text-[#0E8A96] flex items-center justify-center">
                    <Fish className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3
                    className="text-lg font-bold text-[#0F3D4C]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Your Fish Bucket is Empty
                  </h3>
                  <p className="text-xs text-[#3B6D7B] max-w-sm leading-relaxed">
                    Equip your Fishing Rod from <strong>My Things</strong>, walk to the East Beach
                    shoreline or NW Fishing Lake, and press <strong>[F]</strong> to cast!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {caughtFishBucket.map((fish) => {
                    const isSelected = selectedBucketFish?.id === fish.id;
                    const cerbuckVal = Math.max(
                      5,
                      fish.sellValueCerbuck || fish.sellValueCercoin || 25,
                    );
                    return (
                      <button
                        key={fish.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedBucketFishId(fish.id);
                        }}
                        className={`text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                          isSelected
                            ? 'bg-[#DFF5F7] border-[#0E8A96] ring-2 ring-[#0E8A96]/25 shadow-sm'
                            : 'bg-[#F7FDFD] border-[#C5E3E8] hover:border-[#0E8A96]/60'
                        }`}
                      >
                        <Fish3dThumbnail
                          speciesId={fish.speciesId}
                          speciesName={fish.speciesName}
                          colorHex={fish.colorHex}
                          variant="compact"
                          onInspect={() => openBucket3d(fish)}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getRarityPillClass(
                                fish.rarity,
                              )}`}
                            >
                              {fish.rarity}
                            </span>
                            {fish.isTrophy && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#FFE8D6] text-[#B84A24] border border-[#F5C5A3] text-[9.5px] font-bold">
                                ★ Trophy
                              </span>
                            )}
                            {fish.isMintedNft && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[9.5px] font-bold">
                                Certified
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-bold text-[#0F3D4C] truncate">
                            {fish.speciesName}
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#3B6D7B] tabular-nums">
                              {fish.weightKg.toFixed(2)} kg
                            </span>
                            <span className="font-bold text-[#9A5B13] tabular-nums">
                              +{cerbuckVal} CB
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {myListings.length > 0 && (
                <div className="rounded-2xl border border-[#B6DDE3] bg-[#F7FDFD] p-3 space-y-2">
                  <div className="text-[11px] font-extrabold tracking-wider uppercase text-[#0E8A96]">
                    Your Active Harbor Listings ({myListings.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {myListings.map((listing) => (
                      <div
                        key={listing.listingId}
                        className="p-2.5 rounded-xl bg-white border border-[#D4EBEF] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F3D4C] truncate">
                            {listing.speciesName}
                          </div>
                          <div className="text-[11px] text-[#3B6D7B]">
                            {listing.weightKg.toFixed(2)} kg · Listed for{' '}
                            <strong className="text-[#5B3B99]">
                              {listing.priceRespite} RESPITE
                            </strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openListing3d(listing)}
                          className="p-1.5 rounded-lg bg-[#EAF7F8] text-[#0E8A96] hover:bg-[#D5EEF1] cursor-pointer shrink-0"
                          title="Inspect 3D"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : otherPlayerListings.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-[24px] border border-dashed border-[#A7D5DC] bg-[#F7FDFD]/80 space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#DFF4F6] text-[#0E8A96] flex items-center justify-center">
                <Award className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3
                className="text-lg font-bold text-[#0F3D4C]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                No Trophy Catches Listed Yet
              </h3>
              <p className="text-xs text-[#3B6D7B] max-w-sm leading-relaxed">
                Catch a rare fish, certify it as a <strong>Trophy Catch</strong> in{' '}
                <strong>My Bucket</strong>, and post it here for fellow citizens to collect!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {otherPlayerListings.map((listing) => {
                const isSelected = selectedBoardListing?.listingId === listing.listingId;
                return (
                  <button
                    key={listing.listingId}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedListingId(listing.listingId);
                    }}
                    className={`text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#DFF5F7] border-[#0E8A96] ring-2 ring-[#0E8A96]/25 shadow-sm'
                        : 'bg-[#F7FDFD] border-[#C5E3E8] hover:border-[#0E8A96]/60'
                    }`}
                  >
                    <Fish3dThumbnail
                      speciesId={listing.speciesId}
                      speciesName={listing.speciesName}
                      colorHex={listing.colorHex}
                      variant="compact"
                      onInspect={() => openListing3d(listing)}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${getRarityPillClass(
                          listing.rarity,
                        )}`}
                      >
                        {listing.rarity}
                      </span>
                      <div className="text-sm font-bold text-[#0F3D4C] truncate">
                        {listing.speciesName}
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#3B6D7B] truncate">
                          {formatFriendlyAnglerHandle(listing.sellerNearAccount)}
                        </span>
                        <span className="font-bold text-[#5B3B99] tabular-nums shrink-0">
                          {listing.priceRespite} RESPITE
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail & Action Card (5 cols) */}
        <div className="lg:col-span-5 rounded-[24px] bg-[#F7FDFD] border border-[#B6DDE3] p-5 flex flex-col justify-between shadow-sm">
          {subTab === 'bucket' && selectedBucketFish ? (
            (() => {
              const fish = selectedBucketFish;
              const cerbuckValue = Math.max(
                5,
                fish.sellValueCerbuck || fish.sellValueCercoin || 25,
              );
              const defaultRsp = Math.max(
                1,
                fish.suggestedRespitePrice ||
                  getFishSpeciesRespiteStandardPrice(fish.speciesId) ||
                  1,
              );
              const priceStr = listingPriceByFishId[fish.id] ?? String(defaultRsp);
              const parsedRsp = Math.max(1, Math.floor(Number(priceStr) || defaultRsp));
              const isBusy = busyActionId === fish.id;

              return (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#DFF4F6] text-[#0E8A96] text-[10.5px] font-extrabold tracking-widest uppercase">
                        Fresh Catch · Weigh-In
                      </span>
                      <button
                        type="button"
                        onClick={() => openBucket3d(fish)}
                        className="px-3 py-1 rounded-full bg-white hover:bg-[#E8F7F8] border border-[#B6DDE3] text-[#0F3D4C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Inspect 3D</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#FDF5E6] border border-[#ECD8B6]">
                      <Fish3dThumbnail
                        speciesId={fish.speciesId}
                        speciesName={fish.speciesName}
                        colorHex={fish.colorHex}
                        variant="compact"
                        onInspect={() => openBucket3d(fish)}
                      />
                      <div className="min-w-0">
                        <h3
                          className="text-xl font-bold text-[#0F3D4C] leading-tight truncate"
                          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                        >
                          {fish.speciesName}
                        </h3>
                        <p className="text-xs text-[#3B6D7B] mt-0.5">
                          {fish.waterZoneLabel} · {fish.rarity}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-[#D4EBEF]">
                        <div className="text-[10px] font-bold uppercase text-[#568491] flex items-center gap-1">
                          <Scale className="w-3 h-3" aria-hidden="true" /> Weight
                        </div>
                        <div className="font-bold text-[#0F3D4C] mt-0.5 tabular-nums">
                          {fish.weightKg.toFixed(2)} kg
                          {fish.lengthCm ? ` · ${fish.lengthCm} cm` : ''}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#D4EBEF]">
                        <div className="text-[10px] font-bold uppercase text-[#568491] flex items-center gap-1">
                          <Tag className="w-3 h-3" aria-hidden="true" /> Kai&apos;s Offer
                        </div>
                        <div className="font-bold text-[#9A5B13] mt-0.5 tabular-nums">
                          +{cerbuckValue.toLocaleString()} CerBucks
                        </div>
                      </div>
                    </div>

                    {fish.isMintedNft && (
                      <div className="p-3 rounded-xl bg-[#EAF7F8] border border-[#B6DDE3] space-y-2">
                        <label className="text-xs font-bold text-[#0F3D4C] flex items-center justify-between">
                          <span>Harbor Board Asking Price</span>
                          <span className="text-[11px] font-semibold text-[#3B6D7B]">
                            Suggested: {defaultRsp} RESPITE
                          </span>
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={priceStr}
                            onChange={(e) =>
                              setListingPriceByFishId((prev) => ({
                                ...prev,
                                [fish.id]: e.target.value,
                              }))
                            }
                            className="w-28 px-3 py-1.5 rounded-xl bg-white border border-[#B6DDE3] text-sm font-bold text-[#0F3D4C] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E8A96]/30"
                          />
                          <span className="text-xs font-bold text-[#5B3B99]">RESPITE</span>
                        </div>
                        <div className="text-[10.5px] text-[#3B6D7B] tabular-nums">
                          ≈ ${respiteToUsd(parsedRsp).toFixed(2)} USD ·{' '}
                          {respiteToSol(parsedRsp, effectiveSolUsd).toFixed(4)} SOL (Live CoinGecko)
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 mt-4 border-t border-[#D4EBEF] space-y-2">
                    {!fish.isMintedNft && onSellCaughtFish && (
                      <button
                        type="button"
                        disabled={!walletConnected || isBusy}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSellCaughtFish(fish);
                          setFeedback({
                            kind: 'success',
                            text: `Sold ${fish.speciesName} to Kai for +${cerbuckValue} CerBucks!`,
                          });
                        }}
                        className="w-full py-2.5 rounded-full bg-[#0E8A96] hover:bg-[#0B737E] disabled:opacity-45 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
                      >
                        Sell to Kai · +{cerbuckValue.toLocaleString()} CerBucks
                      </button>
                    )}

                    {!fish.isMintedNft && onMintFishAsNft && (
                      <button
                        type="button"
                        disabled={!walletConnected || isBusy}
                        onClick={async () => {
                          soundEngine.playUiClick();
                          setBusyActionId(fish.id);
                          try {
                            const ok = await onMintFishAsNft(fish);
                            if (ok !== false) {
                              setFeedback({
                                kind: 'success',
                                text: `${fish.speciesName} certified as a Trophy Catch! You can now list it on the Harbor Board.`,
                              });
                            }
                          } finally {
                            setBusyActionId(null);
                          }
                        }}
                        className="w-full py-2.5 rounded-full bg-[#0F3D4C] hover:bg-[#165266] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Certifying...' : 'Certify Trophy Catch'}</span>
                      </button>
                    )}

                    {fish.isMintedNft && onListFishNftOnMarket && (
                      <button
                        type="button"
                        disabled={!walletConnected || isBusy}
                        onClick={async () => {
                          soundEngine.playUiClick();
                          setBusyActionId(fish.id);
                          try {
                            const ok = await onListFishNftOnMarket(fish, parsedRsp);
                            if (ok !== false) {
                              setFeedback({
                                kind: 'success',
                                text: `Listed ${fish.speciesName} on Harbor Board for ${parsedRsp} RESPITE!`,
                              });
                            }
                          } finally {
                            setBusyActionId(null);
                          }
                        }}
                        className="w-full py-2.5 rounded-full bg-[#EA6A47] hover:bg-[#D55836] disabled:opacity-45 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        {isBusy
                          ? 'Posting Listing...'
                          : `List on Harbor Board · ${parsedRsp} RESPITE`}
                      </button>
                    )}

                    {!fish.isMintedNft && onReleaseCaughtFish && (
                      <button
                        type="button"
                        disabled={!walletConnected || isBusy}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onReleaseCaughtFish(fish);
                          setFeedback({
                            kind: 'success',
                            text: `Released ${fish.speciesName} back into the ocean.`,
                          });
                        }}
                        className="w-full py-2 rounded-full bg-white hover:bg-[#FFF1F2] border border-[#C5E3E8] hover:border-[#FECDD3] text-[#4C7A87] hover:text-[#BE123C] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Release Back to Water</span>
                      </button>
                    )}
                  </div>
                </>
              );
            })()
          ) : subTab === 'board' && selectedBoardListing ? (
            (() => {
              const listing = selectedBoardListing;
              const isBusy = busyActionId === listing.listingId;
              const canAfford = respiteBalance >= listing.priceRespite;

              return (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#FFE8D6] text-[#B84A24] text-[10.5px] font-extrabold tracking-widest uppercase">
                        Certified Trophy Catch
                      </span>
                      <button
                        type="button"
                        onClick={() => openListing3d(listing)}
                        className="px-3 py-1 rounded-full bg-white hover:bg-[#E8F7F8] border border-[#B6DDE3] text-[#0F3D4C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Inspect 3D</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#FDF5E6] border border-[#ECD8B6]">
                      <Fish3dThumbnail
                        speciesId={listing.speciesId}
                        speciesName={listing.speciesName}
                        colorHex={listing.colorHex}
                        variant="compact"
                        onInspect={() => openListing3d(listing)}
                      />
                      <div className="min-w-0">
                        <h3
                          className="text-xl font-bold text-[#0F3D4C] leading-tight truncate"
                          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                        >
                          {listing.speciesName}
                        </h3>
                        <p className="text-xs text-[#3B6D7B] mt-0.5">
                          Seller: {formatFriendlyAnglerHandle(listing.sellerNearAccount)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-[#D4EBEF]">
                        <div className="text-[10px] font-bold uppercase text-[#568491]">Size</div>
                        <div className="font-bold text-[#0F3D4C] mt-0.5 tabular-nums">
                          {listing.weightKg.toFixed(2)} kg
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#D4EBEF]">
                        <div className="text-[10px] font-bold uppercase text-[#568491]">Price</div>
                        <div className="font-bold text-[#5B3B99] mt-0.5 tabular-nums">
                          {listing.priceRespite} RESPITE
                        </div>
                        <div className="text-[10px] text-[#568491] tabular-nums">
                          ≈ ${respiteToUsd(listing.priceRespite).toFixed(2)} USD ·{' '}
                          {respiteToSol(listing.priceRespite, effectiveSolUsd).toFixed(4)} SOL
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-[#D4EBEF] space-y-2">
                    <button
                      type="button"
                      disabled={!walletConnected || !canAfford || isBusy || !onBuyFishNftFromMarket}
                      onClick={async () => {
                        if (!onBuyFishNftFromMarket) return;
                        soundEngine.playUiClick();
                        setBusyActionId(listing.listingId);
                        try {
                          const ok = await onBuyFishNftFromMarket(listing);
                          if (ok !== false) {
                            setFeedback({
                              kind: 'success',
                              text: `Purchased ${listing.speciesName} for ${listing.priceRespite} RESPITE!`,
                            });
                          }
                        } finally {
                          setBusyActionId(null);
                        }
                      }}
                      className="w-full py-2.5 rounded-full bg-[#0F3D4C] hover:bg-[#165266] disabled:opacity-45 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      {isBusy
                        ? 'Processing Order...'
                        : !canAfford
                          ? `Need ${listing.priceRespite} RESPITE`
                          : `Buy Trophy Catch · ${listing.priceRespite} RESPITE`}
                    </button>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <CoinGeckoAttributionBadge variant="coingecko" theme="light" compact />
                      <a
                        href={buildCerriaBlinkShareUrl({
                          kind: 'listing',
                          query: {
                            item: listing.listingId,
                            title: `${listing.speciesName} (${listing.weightKg.toFixed(1)}kg)`,
                            amountUsdc: respiteToUsd(listing.priceRespite).toFixed(2),
                          },
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-full bg-[#E6F6F8] hover:bg-[#D1EFF3] border border-[#B2DFE6] text-[10px] font-bold text-[#0F3D4C] transition-colors"
                      >
                        Share Blink ↗
                      </a>
                    </div>
                    <p className="text-[10px] text-[#3B6D7B] text-center">
                      Confirming signs a real {networkLabel} on-chain transaction · Solscan receipt
                    </p>
                  </div>
                </>
              );
            })()
          ) : (
            <div className="m-auto text-center text-xs text-[#3B6D7B] space-y-1.5 py-8">
              <p className="font-bold text-[#0F3D4C]">Select a catch to view details</p>
              <p>Weigh in your fish for instant CerBucks or trade Trophy Catches for RESPITE.</p>
            </div>
          )}
        </div>
      </div>

      <Fish3dPreviewModal fish={preview3dFish} onClose={() => setPreview3dFish(null)} />
    </div>
  );
};
