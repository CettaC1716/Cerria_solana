import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  Coins,
  Eye,
  Fish,
  Lock,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  getFishSpeciesRespiteStandardPrice,
  type CaughtFishItem,
  type FishNftMarketplaceListing,
} from '../game/cerriaFishingMarket';
import {
  canBuyCollectionPassListing,
  normalizePassportAccountKey,
  walletHasOwnedOrListedCollectionPass,
  type CitizenPassportRecord,
  type CollectionPassMarketListing,
} from '../lib/citizenPassport';
import {
  DEFAULT_RESPITE_USD_ANCHOR,
  SOLANA_CONFIG,
  computeRespitePerSol,
  formatShortSolanaAddress,
  getSolscanTxUrl,
  isValidSolanaAddress,
  respiteToSol,
  respiteToUsd,
} from '../lib/solanaConfig';
import type {
  DbMarketTransactionRow,
  FishNftMarketSalesStats,
} from '../lib/supabaseClient';
import { CitizenPassportCardArtwork } from './CitizenPassportCardArtwork';
import {
  Fish3dPreviewModal,
  Fish3dThumbnail,
  type Fish3dPreviewSpec,
} from './Fish3dPreviewModal';
import { SolanaPayCheckoutModal, SolanaPayWordmark } from './SolanaPayCheckoutModal';
import type { CheckoutCurrency } from '../lib/solanaPayCheckout';

export type CerriaMarketplaceSectionId = 'city_token' | 'collection_pass' | 'fish_nfts';

export interface MarketplacePayOptions {
  currency?: CheckoutCurrency;
  qrReceipt?: {
    txHash: string;
    explorerUrl?: string;
    payer?: string;
    reference?: string;
  };
}

export interface MarketplaceSwapReceipt {
  txHash?: string;
  nearAmount?: number;
  solAmount?: number;
  respiteAmount: number;
}

export type CollectionPassActionResult =
  | boolean
  | { ok: boolean; txHash?: string; explorerUrl?: string; error?: string };

export interface CerriaMarketplaceViewProps {
  activeSection: CerriaMarketplaceSectionId;
  onChangeSection: (section: CerriaMarketplaceSectionId) => void;
  searchQuery?: string;
  walletConnected: boolean;
  playerWalletAddress: string;
  playerDisplayName?: string;
  effectiveSolBalance: number;
  usdcBalance?: number;
  respiteBalance: number;
  effectiveSolUsd: number;
  onConnectWallet: () => void;
  onSwapNearAndRespite: (
    direction: 'near_to_respite' | 'respite_to_near',
    inputAmount: number,
  ) => Promise<MarketplaceSwapReceipt | null>;
  rawCityTx: DbMarketTransactionRow[];
  hasVerifiedPassport?: boolean;
  passportRecord?: CitizenPassportRecord | null;
  passportAvatarUrl?: string;
  passportNetWorthUsd?: number;
  collectionPassListings?: CollectionPassMarketListing[];
  onListCollectionPass?: (priceRespite: number) => Promise<CollectionPassActionResult>;
  onBuyCollectionPass?: (
    listing: CollectionPassMarketListing,
    paymentOptions?: MarketplacePayOptions,
  ) => Promise<CollectionPassActionResult>;
  onUnlistCollectionPass?: (listing: CollectionPassMarketListing) => Promise<CollectionPassActionResult>;
  onOpenCollectionPassMintModal?: () => void;
  caughtFishBucket: CaughtFishItem[];
  fishMarketListings: FishNftMarketplaceListing[];
  fishSalesStats?: FishNftMarketSalesStats | null;
  onMintFishAsNft?: (fish: CaughtFishItem) => Promise<boolean>;
  onListFishNftOnMarket?: (fish: CaughtFishItem, priceRespite: number) => Promise<boolean>;
  onBuyFishNftFromMarket?: (
    listing: FishNftMarketplaceListing,
    paymentOptions?: MarketplacePayOptions,
  ) => Promise<boolean>;
}

function formatWalletOrHandle(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Citizen';
  if (isValidSolanaAddress(clean)) return formatShortSolanaAddress(clean, 4, 4);
  if (clean.length <= 14) return clean;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function getRarityLabelClass(rarity: string): string {
  if (rarity === 'Mythic') return 'text-[#e9d5ff]';
  if (rarity === 'Rare') return 'text-[#fbbf24]';
  if (rarity === 'Uncommon') return 'text-[#67e8f9]';
  return 'text-[#a5b4fc]';
}

export const CerriaMarketplaceView: React.FC<CerriaMarketplaceViewProps> = ({
  activeSection,
  onChangeSection,
  searchQuery = '',
  walletConnected,
  playerWalletAddress,
  playerDisplayName = 'Collector',
  effectiveSolBalance,
  usdcBalance = 0,
  respiteBalance,
  effectiveSolUsd,
  onConnectWallet,
  onSwapNearAndRespite,
  rawCityTx,
  hasVerifiedPassport = false,
  passportRecord = null,
  passportAvatarUrl = '/assets/aistudio/avatars/player_male_default.png',
  passportNetWorthUsd = 0,
  collectionPassListings = [],
  onListCollectionPass,
  onBuyCollectionPass,
  onUnlistCollectionPass,
  onOpenCollectionPassMintModal,
  caughtFishBucket,
  fishMarketListings,
  fishSalesStats,
  onMintFishAsNft,
  onListFishNftOnMarket,
  onBuyFishNftFromMarket,
}) => {
  // City Token exchange state
  const [swapInputStr, setSwapInputStr] = useState<string>('0.01');
  const [isSwapping, setIsSwapping] = useState<boolean>(false);
  const [swapErrorText, setSwapErrorText] = useState<string | null>(null);
  const [lastSwapReceipt, setLastSwapReceipt] = useState<MarketplaceSwapReceipt | null>(null);

  // Collection Pass listing price & action feedback
  const [passListPriceStr, setPassListPriceStr] = useState<string>('45');
  const [passBusyId, setPassBusyId] = useState<string | null>(null);
  const [passFeedback, setPassFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Fish NFT marketplace state
  const [fishSubTab, setFishSubTab] = useState<'board' | 'bucket' | 'mine'>('board');
  const [rarityFilter, setRarityFilter] = useState<'All' | 'Mythic' | 'Rare' | 'Uncommon' | 'Common'>('All');
  const [fishPriceById, setFishPriceById] = useState<Record<string, string>>({});
  const [fishBusyId, setFishBusyId] = useState<string | null>(null);
  const [fishFeedback, setFishFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview3dFish, setPreview3dFish] = useState<Fish3dPreviewSpec | null>(null);
  const [selectedFishListingId, setSelectedFishListingId] = useState<string | null>(null);
  const [selectedPassListingId, setSelectedPassListingId] = useState<string | null>(null);
  const [activePayCheckout, setActivePayCheckout] = useState<
    | { kind: 'collection_pass'; listing: CollectionPassMarketListing; mode: 'direct' | 'qr' }
    | { kind: 'fish_nft'; listing: FishNftMarketplaceListing; mode: 'direct' | 'qr' }
    | null
  >(null);

  const respiteRatePerSol = computeRespitePerSol(effectiveSolUsd);
  const solPerRespite = 1 / respiteRatePerSol;
  const parsedSwapInput = Number.isFinite(Number(swapInputStr)) ? Math.max(0, Number(swapInputStr)) : 0;
  const estimatedRespiteOutput = Math.max(0, Math.round(parsedSwapInput * respiteRatePerSol));
  const exceedsKnownSolBalance =
    walletConnected && parsedSwapInput + 0.000005 > effectiveSolBalance;
  const canExecuteRespiteTopUp =
    walletConnected &&
    !isSwapping &&
    parsedSwapInput >= 0.001 &&
    !exceedsKnownSolBalance &&
    estimatedRespiteOutput > 0;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const cleanSelfNorm = normalizePassportAccountKey(playerWalletAddress);
  const myPassListing = useMemo(
    () =>
      collectionPassListings.find(
        (l) => normalizePassportAccountKey(l.sellerWallet) === cleanSelfNorm,
      ) ?? null,
    [collectionPassListings, cleanSelfNorm],
  );
  const otherPassListings = useMemo(() => {
    const others = collectionPassListings.filter(
      (l) => normalizePassportAccountKey(l.sellerWallet) !== cleanSelfNorm,
    );
    if (!normalizedQuery) return others;
    return others.filter(
      (l) =>
        (l.serialId || '').toLowerCase().includes(normalizedQuery) ||
        (l.sellerDisplayName || '').toLowerCase().includes(normalizedQuery) ||
        (l.achievementTitle || '').toLowerCase().includes(normalizedQuery),
    );
  }, [collectionPassListings, cleanSelfNorm, normalizedQuery]);
  const visiblePassListings = useMemo(() => {
    const base = !normalizedQuery
      ? collectionPassListings
      : collectionPassListings.filter(
          (l) =>
            (l.serialId || '').toLowerCase().includes(normalizedQuery) ||
            (l.sellerDisplayName || '').toLowerCase().includes(normalizedQuery) ||
            (l.achievementTitle || '').toLowerCase().includes(normalizedQuery) ||
            (l.sellerWallet || '').toLowerCase().includes(normalizedQuery),
        );
    return base;
  }, [collectionPassListings, normalizedQuery]);
  const ownershipState = useMemo(
    () =>
      walletHasOwnedOrListedCollectionPass({
        accountKey: playerWalletAddress,
        passportRecord,
        activeListings: collectionPassListings,
      }),
    [playerWalletAddress, passportRecord, collectionPassListings],
  );
  const walletHoldsAnyPass = hasVerifiedPassport || ownershipState.hasAnyPass;
  const parsedPassPrice = Math.max(1, Math.round(Number(passListPriceStr) || 45));

  const myFishListings = useMemo(
    () =>
      fishMarketListings.filter(
        (l) => normalizePassportAccountKey(l.sellerNearAccount) === cleanSelfNorm,
      ),
    [fishMarketListings, cleanSelfNorm],
  );
  const otherFishListings = useMemo(
    () =>
      fishMarketListings.filter(
        (l) => normalizePassportAccountKey(l.sellerNearAccount) !== cleanSelfNorm,
      ),
    [fishMarketListings, cleanSelfNorm],
  );

  const filteredBoardFish = useMemo(() => {
    const byRarity =
      rarityFilter === 'All'
        ? fishMarketListings
        : fishMarketListings.filter((l) => l.rarity === rarityFilter);
    if (!normalizedQuery) return byRarity;
    return byRarity.filter(
      (l) =>
        l.speciesName.toLowerCase().includes(normalizedQuery) ||
        l.rarity.toLowerCase().includes(normalizedQuery) ||
        l.waterZoneLabel.toLowerCase().includes(normalizedQuery) ||
        l.sellerNearAccount.toLowerCase().includes(normalizedQuery),
    );
  }, [fishMarketListings, rarityFilter, normalizedQuery]);

  const filteredBucketFish = useMemo(() => {
    const byRarity =
      rarityFilter === 'All'
        ? caughtFishBucket
        : caughtFishBucket.filter((f) => f.rarity === rarityFilter);
    if (!normalizedQuery) return byRarity;
    return byRarity.filter(
      (f) =>
        f.speciesName.toLowerCase().includes(normalizedQuery) ||
        f.rarity.toLowerCase().includes(normalizedQuery) ||
        f.waterZoneLabel.toLowerCase().includes(normalizedQuery),
    );
  }, [caughtFishBucket, rarityFilter, normalizedQuery]);

  const cityFeedTx = useMemo(
    () =>
      rawCityTx.filter((tx) => {
        const t = (tx.action_type || '').toUpperCase();
        return (
          t === 'EXCHANGE' ||
          t === 'LIST_FISH_NFT' ||
          t === 'BUY_FISH_NFT' ||
          t === 'MINT_CITIZEN_PASSPORT' ||
          t.includes('COLLECTION_PASS')
        );
      }),
    [rawCityTx],
  );

  const selectedFishListing = useMemo(() => {
    if (!selectedFishListingId) return null;
    return fishMarketListings.find((l) => l.listingId === selectedFishListingId) ?? null;
  }, [fishMarketListings, selectedFishListingId]);

  const selectedPassListing = useMemo(() => {
    if (!selectedPassListingId) return null;
    return collectionPassListings.find((l) => l.listingId === selectedPassListingId) ?? null;
  }, [collectionPassListings, selectedPassListingId]);

  const featuredFishListing = useMemo(() => {
    if (selectedFishListing) return selectedFishListing;
    return otherFishListings[0] ?? fishMarketListings[0] ?? null;
  }, [fishMarketListings, otherFishListings, selectedFishListing]);

  const featuredPassListing = useMemo(() => {
    if (selectedPassListing) return selectedPassListing;
    return otherPassListings[0] ?? collectionPassListings[0] ?? null;
  }, [collectionPassListings, otherPassListings, selectedPassListing]);

  // Build real price spline points from city marketplace trades / listed prices,
  // adapting dynamically to the currently previewed listed NFT so players see its price growth curve.
  const splineHistory = useMemo(() => {
    const activePreviewPass = activeSection === 'collection_pass' ? selectedPassListing : null;
    const activePreviewFish = activeSection === 'fish_nfts' ? selectedFishListing : null;

    const txValues = cityFeedTx
      .slice(0, 12)
      .reverse()
      .map((tx) => Math.max(1, Number(tx.unit_price || tx.amount || 0)))
      .filter((v) => Number.isFinite(v) && v > 0);
    const listedValues =
      activeSection === 'collection_pass'
        ? collectionPassListings.map((l) => l.priceRespite)
        : fishMarketListings.map((l) => l.priceRespite);

    let pointsRaw: number[];
    let baseRefPrice: number;
    let subjectLabel: string | null = null;
    let isRealSeries = txValues.length >= 3 || listedValues.length >= 1;

    if (activePreviewPass) {
      const mintBase = 25;
      const ask = Math.max(1, Math.round(activePreviewPass.priceRespite));
      baseRefPrice = mintBase;
      subjectLabel = `${activePreviewPass.serialId} vs 25 R mint`;
      const otherPrices = collectionPassListings
        .filter((l) => l.listingId !== activePreviewPass.listingId)
        .map((l) => l.priceRespite)
        .slice(0, 4);
      pointsRaw =
        otherPrices.length >= 1
          ? [mintBase, ...otherPrices, ask]
          : [mintBase, Math.round((mintBase + ask) / 2), ask];
      isRealSeries = true;
    } else if (activePreviewFish) {
      const stdBase = Math.max(
        5,
        getFishSpeciesRespiteStandardPrice(activePreviewFish.speciesId) ?? 15,
      );
      const ask = Math.max(1, Math.round(activePreviewFish.priceRespite));
      baseRefPrice = stdBase;
      subjectLabel = `${activePreviewFish.speciesName} vs ${stdBase} R base`;
      const sameOrOther = fishMarketListings
        .filter((l) => l.listingId !== activePreviewFish.listingId)
        .map((l) => l.priceRespite)
        .slice(0, 4);
      pointsRaw =
        sameOrOther.length >= 1
          ? [stdBase, ...sameOrOther, ask]
          : [stdBase, Math.round((stdBase + ask) / 2), ask];
      isRealSeries = true;
    } else if (txValues.length >= 3) {
      pointsRaw = txValues;
      baseRefPrice = pointsRaw[0];
    } else if (listedValues.length >= 1) {
      const baseVal = activeSection === 'collection_pass' ? 25 : Math.max(10, listedValues[0]);
      pointsRaw = [baseVal, ...listedValues.slice(0, 6)];
      baseRefPrice = baseVal;
    } else {
      pointsRaw = [22, 25, 29, 27, 34, 38, Math.max(25, Math.round(respiteRatePerSol / 500))];
      baseRefPrice = pointsRaw[0];
      isRealSeries = false;
    }

    const minVal = Math.min(...pointsRaw);
    const maxVal = Math.max(...pointsRaw);
    const span = Math.max(1, maxVal - minVal);
    const w = 290;
    const h = 88;
    const padX = 8;
    const padY = 14;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    const coords = pointsRaw.map((v, i) => ({
      x: padX + (i / Math.max(1, pointsRaw.length - 1)) * usableW,
      y: h - padY - ((v - minVal) / span) * usableH,
      val: v,
    }));

    const linePath = coords
      .map((pt, idx) => {
        if (idx === 0) return `M ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        const prev = coords[idx - 1];
        const midX = ((prev.x + pt.x) / 2).toFixed(1);
        return `C ${midX},${prev.y.toFixed(1)} ${midX},${pt.y.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)},${h} L ${coords[0].x.toFixed(1)},${h} Z`;
    const peakPt = coords.reduce((best, p) => (p.val > best.val ? p : best), coords[0]);
    const avgPrice = Math.round(
      pointsRaw.reduce((acc, v) => acc + v, 0) / Math.max(1, pointsRaw.length),
    );
    const latestVal = pointsRaw[pointsRaw.length - 1];
    const deltaPct =
      baseRefPrice > 0 ? Math.round(((latestVal - baseRefPrice) / baseRefPrice) * 100) : 0;

    return {
      w,
      h,
      coords,
      linePath,
      areaPath,
      peakPt,
      avgPrice,
      latestVal,
      deltaPct,
      subjectLabel,
      isRealSeries,
    };
  }, [
    activeSection,
    cityFeedTx,
    collectionPassListings,
    fishMarketListings,
    respiteRatePerSol,
    selectedFishListing,
    selectedPassListing,
  ]);

  const openFishPreview = (spec: Fish3dPreviewSpec) => {
    setPreview3dFish(spec);
  };

  return (
    <div
      data-cerria-marketplace-view="true"
      className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_372px] bg-[#121324] text-[#eef0ff] overflow-hidden"
    >
      {/* LEFT & CENTER SCROLLABLE WORKSPACE */}
      <div className="min-h-0 flex flex-col overflow-hidden border-b lg:border-b-0 lg:border-r border-indigo-300/10">
        {/* Clean Underline Navigation Strip (like Explore · Stats · Collections in reference) */}
        <div className="shrink-0 px-5 sm:px-6 border-b border-indigo-300/10 bg-[#14162c] flex flex-wrap items-center justify-between gap-4">
          <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar" aria-label="Marketplace sections">
            {(
              [
                {
                  id: 'city_token',
                  label: 'City Token (RESPITE)',
                  icon: Coins,
                },
                {
                  id: 'collection_pass',
                  label: `Collection Pass (${collectionPassListings.length})`,
                  icon: Award,
                },
                {
                  id: 'fish_nfts',
                  label: `Fish NFTs (${fishMarketListings.length})`,
                  icon: Fish,
                },
              ] as const
            ).map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-marketplace-section={sec.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onChangeSection(sec.id);
                  }}
                  className={`py-3.5 text-xs font-semibold border-b-2 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#8b7eff] text-white'
                      : 'border-transparent text-[#8c92b8] hover:text-[#e2e5ff]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${active ? 'text-[#a59bff]' : 'text-[#8c92b8]'}`}
                    aria-hidden="true"
                  />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden sm:flex items-center gap-4 text-xs font-mono tabular-nums py-2">
            <div>
              <span className="text-[#8c92b8] mr-1.5">RESPITE</span>
              <span className="font-bold text-[#a59bff]">{respiteBalance.toLocaleString()} R</span>
            </div>
            <div>
              <span className="text-[#8c92b8] mr-1.5">SOL</span>
              <span className="font-bold text-[#eef0ff]">{effectiveSolBalance.toFixed(4)}</span>
            </div>
          </div>
        </div>

        {/* Scrollable Content Canvas */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* SPOTLIGHT HERO BANNER (Violet-Indigo Gradient matching UI design reference) */}
          <section className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#6b5cff] via-[#5947f5] to-[#3f46e5] p-5 sm:p-6 shadow-[0_14px_38px_rgba(79,70,229,0.28)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.65) 1.5px, transparent 1.5px)',
                backgroundSize: '18px 18px',
                maskImage: 'radial-gradient(circle at 68% 55%, black 15%, transparent 65%)',
              }}
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-3 max-w-lg">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug text-balance">
                  {activeSection === 'city_token'
                    ? 'Cerria City Token & Instant Liquidity'
                    : activeSection === 'collection_pass'
                      ? 'Solana × CoinGecko Collection Pass Exchange'
                      : 'Discover & Collect Verified 3D Fish NFTs'}
                </h2>
                <p className="text-xs sm:text-[13px] text-indigo-100/90 leading-relaxed">
                  {activeSection === 'city_token'
                    ? `Anchored at $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} via CoinGecko (${respiteRatePerSol.toLocaleString()} RESPITE / SOL) for seamless on-chain marketplace settlement.`
                    : activeSection === 'collection_pass'
                      ? 'Non-editable collector cards sealed on-chain — strictly limited to 1 immutable pass per wallet.'
                      : 'Certify rare harbor catches as 3D collectibles, inspect from every angle, and trade peer-to-peer for RESPITE.'}
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  {activeSection === 'city_token' ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeSection('collection_pass');
                      }}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-[#221c69] text-xs font-bold shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Explore Collection Pass
                    </button>
                  ) : activeSection === 'collection_pass' ? (
                    !walletHoldsAnyPass && onOpenCollectionPassMintModal ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onOpenCollectionPassMintModal();
                        }}
                        className="px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-[#221c69] text-xs font-bold shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Mint Collection Pass (25 RESPITE)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeSection('fish_nfts');
                        }}
                        className="px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-[#221c69] text-xs font-bold shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Browse Fish NFTs
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setFishSubTab(fishSubTab === 'board' ? 'bucket' : 'board');
                      }}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-[#221c69] text-xs font-bold shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {fishSubTab === 'board'
                        ? `Open My Bucket (${caughtFishBucket.length})`
                        : 'Browse Market Board'}
                    </button>
                  )}
                </div>
              </div>

              <div className="hidden sm:flex items-center justify-center shrink-0 pr-2">
                <div className="w-24 h-24 rounded-2xl bg-white/12 border border-white/25 backdrop-blur-sm flex items-center justify-center shadow-[0_12px_30px_rgba(15,12,56,0.35)] rotate-3">
                  <img
                    src="/assets/aistudio/cerria_logo.webp"
                    alt="Cerria Emblem"
                    className="w-16 h-16 rounded-xl object-cover"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 1: CITY TOKEN (RESPITE) */}
          {activeSection === 'city_token' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 tabular-nums">
                <div className="p-4 rounded-2xl bg-[#1a1c36] border border-indigo-300/12">
                  <div className="text-[11px] text-[#8c92b8]">Wallet RESPITE</div>
                  <div className="text-xl font-bold font-mono text-white mt-1">
                    {respiteBalance.toLocaleString()} R
                  </div>
                  <div className="text-[11px] text-[#a5b4fc] mt-0.5">
                    ≈ ${respiteToUsd(respiteBalance).toFixed(2)} USD
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#1a1c36] border border-indigo-300/12">
                  <div className="text-[11px] text-[#8c92b8]">Live Conversion Rate</div>
                  <div className="text-xl font-bold font-mono text-[#c4b5fd] mt-1">
                    {respiteRatePerSol.toLocaleString()} R
                  </div>
                  <div className="text-[11px] text-[#a5b4fc] mt-0.5">
                    per 1.00 SOL (${effectiveSolUsd.toFixed(2)})
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#1a1c36] border border-indigo-300/12">
                  <div className="text-[11px] text-[#8c92b8]">Settlement Network</div>
                  <div className="text-xl font-bold font-mono text-white mt-1">
                    ${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-[#8c92b8] mt-0.5">
                    {SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet'} ·{' '}
                    {solPerRespite.toFixed(5)} SOL
                  </div>
                </div>
              </div>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    Recent City Token &amp; Marketplace Activity
                  </h3>
                  <span className="text-xs font-mono text-[#8c92b8] tabular-nums">
                    {cityFeedTx.length} entries
                  </span>
                </div>

                <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 overflow-hidden">
                  {cityFeedTx.length === 0 ? (
                    <div className="py-10 px-4 text-center text-xs text-[#8c92b8]">
                      No recent city token or NFT marketplace transactions recorded yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-indigo-300/10 text-[11px] font-mono text-[#8c92b8]">
                            <th className="py-2.5 px-4 font-medium">Time</th>
                            <th className="py-2.5 px-3 font-medium">Event</th>
                            <th className="py-2.5 px-3 font-medium">Amount</th>
                            <th className="py-2.5 px-3 font-medium">Account</th>
                            <th className="py-2.5 px-4 text-right font-medium">Tx</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-300/8">
                          {cityFeedTx.slice(0, 14).map((tx) => (
                            <tr key={tx.id} className="hover:bg-indigo-400/[0.06] transition-colors">
                              <td className="py-2.5 px-4 text-[#8c92b8]">
                                {formatRelativeTime(tx.created_at)}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-[#eef0ff]">
                                {tx.action_type.replace(/_/g, ' ')}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-[#c4b5fd]">
                                {Number(tx.amount).toLocaleString()} {tx.currency}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#a5b4fc]">
                                {formatWalletOrHandle(tx.actor_near_account)}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                {tx.near_tx_hash ? (
                                  <a
                                    href={getSolscanTxUrl(tx.near_tx_hash)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#67e8f9] hover:underline font-mono"
                                  >
                                    <span>Solscan</span>
                                    <ArrowUpRight className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <span className="text-[#5e6487]">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* SECTION 2: COLLECTION PASS NFTs (1 PER WALLET · IMMUTABLE) */}
          {activeSection === 'collection_pass' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">Trending Collection Passes</h3>
                  <p className="text-xs text-[#8c92b8] mt-0.5">
                    Immutable on-chain collectibles · Strictly limited to 1 Pass per wallet
                  </p>
                </div>
                <span className="text-xs font-mono text-[#a5b4fc] tabular-nums">
                  {visiblePassListings.length} listed
                </span>
              </div>

              {passFeedback && (
                <div
                  role="status"
                  className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                    passFeedback.ok
                      ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-100'
                      : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  }`}
                >
                  <span>{passFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setPassFeedback(null)}
                    className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {visiblePassListings.length === 0 ? (
                <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#252850] text-[#a59bff] mx-auto flex items-center justify-center">
                    <Store className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h4 className="text-sm font-bold text-white">No Collection Passes Listed Yet</h4>
                    <p className="text-xs text-[#8c92b8] leading-relaxed">
                      Collectors who mint an immutable Solana × CoinGecko Collection Pass can list it
                      here for fellow citizens. Each wallet may hold at most one pass.
                    </p>
                  </div>
                  {!walletHoldsAnyPass && onOpenCollectionPassMintModal && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenCollectionPassMintModal();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Mint First Collection Pass (25 RESPITE)
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {visiblePassListings.map((listing) => {
                    const isOwnListing =
                      Boolean(cleanSelfNorm) &&
                      normalizePassportAccountKey(listing.sellerWallet) === cleanSelfNorm;
                    const eligibility = canBuyCollectionPassListing({
                      listing,
                      buyerWallet: walletConnected ? playerWalletAddress : '',
                      buyerHoldsOrListsPass: walletHoldsAnyPass,
                      buyerRespiteBalance: respiteBalance,
                    });
                    const isBusy = passBusyId === listing.listingId;
                    const isSelected = featuredPassListing?.listingId === listing.listingId;
                    return (
                      <article
                        key={listing.listingId}
                        data-pass-listing={listing.serialId}
                        onClick={() => setSelectedPassListingId(listing.listingId)}
                        className={`rounded-2xl bg-[#1a1c36] hover:bg-[#202345] border p-3.5 flex flex-col justify-between gap-3.5 cursor-pointer transition-all shadow-[0_10px_28px_rgba(9,10,24,0.35)] ${
                          isSelected
                            ? 'border-[#8b7eff]/70 shadow-[0_0_0_1px_rgba(139,126,255,0.28)]'
                            : 'border-indigo-300/12'
                        }`}
                      >
                        {/* NFT Card Visual Preview Frame */}
                        <div className="relative rounded-xl overflow-hidden bg-gradient-to-b from-[#131731] to-[#080a16] border border-indigo-300/15 p-2.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                isOwnListing
                                  ? 'bg-[#6e5dff]/25 border border-[#8b7eff]/50 text-[#e0d9ff]'
                                  : 'bg-[#111326]/90 border border-indigo-300/20 text-[#c7cbef]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isOwnListing ? 'bg-[#34d399]' : 'bg-[#a59bff]'
                                }`}
                              />
                              <span>{isOwnListing ? 'Your Listing' : 'Immutable 1/1'}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 text-[#171834] text-[10px] font-bold font-mono shadow-sm">
                              <ShieldCheck className="w-3 h-3 text-[#6e5dff]" aria-hidden="true" />
                              <span>1.95x</span>
                            </span>
                          </div>

                          <div className="rounded-lg bg-[#04070D] p-1.5 border border-indigo-300/10">
                            <CitizenPassportCardArtwork
                              compact
                              displayName={listing.sellerDisplayName}
                              avatarUrl={listing.avatarUrl}
                              roleLabel={listing.roleLabel}
                              serialId={listing.serialId}
                              netWorthUsd={respiteToUsd(listing.priceRespite)}
                              fxRate={1}
                              displayCurrency={listing.displayCurrency}
                              theme={listing.theme}
                              isVerified
                              showAchievementBadge={listing.showAchievementBadge}
                              achievementTitle={listing.achievementTitle}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#151833]/90 border border-indigo-300/12">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {listing.serialId}
                              </div>
                              <div className="text-[10.5px] text-[#8c92b8] truncate">
                                {listing.achievementTitle} ·{' '}
                                {isOwnListing
                                  ? 'Listed by you'
                                  : formatWalletOrHandle(listing.sellerWallet)}
                              </div>
                            </div>
                            <span
                              className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#ec4899] to-[#8b5cf6] text-white inline-flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(236,72,153,0.4)]"
                              aria-hidden="true"
                            >
                              <Award className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>

                        {/* Price & Actions Footer */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 tabular-nums">
                            <div>
                              <div className="text-[11px] text-[#8c92b8]">List Price</div>
                              <div className="text-sm font-bold font-mono text-[#c4b5fd]">
                                {listing.priceRespite.toLocaleString()} RESPITE
                              </div>
                            </div>
                            <div className="text-right text-[10.5px] font-mono text-[#8c92b8]">
                              <div>≈ ${respiteToUsd(listing.priceRespite).toFixed(2)}</div>
                              <div>{respiteToSol(listing.priceRespite, effectiveSolUsd).toFixed(4)} SOL</div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            {isOwnListing ? (
                              <button
                                type="button"
                                disabled={isBusy || !onUnlistCollectionPass}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (!onUnlistCollectionPass) return;
                                  soundEngine.playUiClick();
                                  setPassBusyId(listing.listingId);
                                  try {
                                    const res = await onUnlistCollectionPass(listing);
                                    const ok = typeof res === 'boolean' ? res : res.ok;
                                    const errMsg =
                                      typeof res === 'object' && res?.error
                                        ? res.error
                                        : 'Unlisting failed or was cancelled.';
                                    if (ok) {
                                      setPassFeedback({
                                        ok: true,
                                        text: `Reclaimed ${listing.serialId} back into your Backpack.`,
                                      });
                                    } else {
                                      setPassFeedback({
                                        ok: false,
                                        text: errMsg,
                                      });
                                    }
                                  } finally {
                                    setPassBusyId(null);
                                  }
                                }}
                                className="h-9 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 disabled:opacity-45 text-rose-100 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                              >
                                {isBusy ? 'Cancelling...' : 'Cancel Listing'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={walletHoldsAnyPass || isBusy || !onBuyCollectionPass}
                                title={
                                  walletHoldsAnyPass
                                    ? eligibility.reason || '1 Collection Pass max per wallet'
                                    : 'Pay with Solana Pay (SOL / USDC / QR) or RESPITE — auto-settled in RESPITE'
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!onBuyCollectionPass || walletHoldsAnyPass) return;
                                  soundEngine.playUiClick();
                                  setActivePayCheckout({
                                    kind: 'collection_pass',
                                    listing,
                                    mode: !walletConnected ? 'qr' : 'direct',
                                  });
                                }}
                                className={`h-9 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors ${
                                  !walletHoldsAnyPass && !isBusy
                                    ? 'bg-[#6e5dff] hover:bg-[#7d6eff] text-white cursor-pointer'
                                    : 'bg-[#23264a] text-[#8c92b8] cursor-not-allowed'
                                }`}
                              >
                                {isBusy ? (
                                  'Buying...'
                                ) : walletHoldsAnyPass ? (
                                  '1 Pass Max'
                                ) : (
                                  <>
                                    <span>Buy ·</span>
                                    <SolanaPayWordmark className="text-[11px]" />
                                  </>
                                )}
                              </button>
                            )}

                            {listing.mintTxHash || listing.txSignature ? (
                              <a
                                href={getSolscanTxUrl(
                                  (listing.txSignature || listing.mintTxHash) as string,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="h-9 rounded-xl bg-[#23264a] hover:bg-[#2c305c] border border-indigo-300/15 text-[#eef0ff] text-xs font-semibold inline-flex items-center justify-center gap-1 no-underline transition-colors"
                              >
                                <span>History</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </a>
                            ) : (
                              <div className="h-9 rounded-xl bg-[#23264a]/60 border border-indigo-300/10 text-[#8c92b8] text-xs font-semibold inline-flex items-center justify-center">
                                Verified 1/1
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: FISH NFTs MARKETPLACE */}
          {activeSection === 'fish_nfts' && (
            <div className="space-y-4">
              {/* Sub-toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
                  {(
                    [
                      { id: 'board', label: `Market (${fishMarketListings.length})` },
                      { id: 'bucket', label: `My Bucket (${caughtFishBucket.length})` },
                      { id: 'mine', label: `My Listings (${myFishListings.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      data-fish-market-tab={tab.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setFishSubTab(tab.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        fishSubTab === tab.id
                          ? 'bg-[#6e5dff] text-white'
                          : 'text-[#8c92b8] hover:text-[#eef0ff]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {fishSubTab !== 'mine' && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(['All', 'Mythic', 'Rare', 'Uncommon', 'Common'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setRarityFilter(r);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          rarityFilter === r
                            ? 'bg-indigo-500/25 text-[#c4b5fd] border border-indigo-400/35'
                            : 'text-[#8c92b8] hover:text-[#eef0ff]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {fishFeedback && (
                <div
                  role="status"
                  className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                    fishFeedback.ok
                      ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-100'
                      : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  }`}
                >
                  <span>{fishFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setFishFeedback(null)}
                    className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* TAB A: MARKET BOARD */}
              {fishSubTab === 'board' &&
                (filteredBoardFish.length === 0 ? (
                  <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-12 text-center space-y-2.5">
                    <Fish className="w-8 h-8 text-[#a59bff] mx-auto" />
                    <h4 className="text-sm font-bold text-white">No Fish NFTs Listed on Market</h4>
                    <p className="text-xs text-[#8c92b8] max-w-md mx-auto">
                      Catch fish at the harbor or river, certify them as NFTs in My Bucket, and list
                      them here for RESPITE.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredBoardFish.map((listing) => {
                      const isOwnListing =
                        Boolean(cleanSelfNorm) &&
                        normalizePassportAccountKey(listing.sellerNearAccount) === cleanSelfNorm;
                      const isBusy = fishBusyId === listing.listingId;
                      const isSelected = featuredFishListing?.listingId === listing.listingId;
                      return (
                        <article
                          key={listing.listingId}
                          data-fish-nft-listing={listing.listingId}
                          onClick={() => setSelectedFishListingId(listing.listingId)}
                          className={`rounded-2xl bg-[#1a1c36] hover:bg-[#202345] border p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-[#8b7eff]/70 shadow-[0_0_0_1px_rgba(139,126,255,0.25)]'
                              : 'border-indigo-300/12'
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#111326] border border-indigo-300/10">
                              <Fish3dThumbnail
                                speciesId={listing.speciesId}
                                speciesName={listing.speciesName}
                                colorHex={listing.colorHex}
                                variant="studio"
                                onInspect={() =>
                                  openFishPreview({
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
                                    ownerOrSellerLabel: isOwnListing
                                      ? 'Listed by you'
                                      : `Seller: ${formatWalletOrHandle(listing.sellerNearAccount)}`,
                                  })
                                }
                              />
                              {isOwnListing && (
                                <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#6e5dff]/90 text-white text-[10px] font-bold shadow-sm">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#34d399]" />
                                  <span>Your Listing</span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openFishPreview({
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
                                    ownerOrSellerLabel: isOwnListing
                                      ? 'Listed by you'
                                      : `Seller: ${formatWalletOrHandle(listing.sellerNearAccount)}`,
                                  });
                                }}
                                className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-[#14162c]/85 hover:bg-[#6e5dff] text-white flex items-center justify-center cursor-pointer transition-colors"
                                aria-label={`Inspect ${listing.speciesName} in 3D`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-semibold ${getRarityLabelClass(listing.rarity)}`}>
                                  {listing.rarity}
                                  {listing.isTrophy ? ' · Trophy' : ''}
                                </span>
                                <span className="font-mono text-[#8c92b8] tabular-nums">
                                  {listing.weightKg.toFixed(2)} kg
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-white truncate">
                                {listing.speciesName}
                              </h4>
                              <div className="text-[11px] text-[#8c92b8] truncate">
                                {listing.waterZoneLabel} ·{' '}
                                {isOwnListing
                                  ? 'Listed by you'
                                  : formatWalletOrHandle(listing.sellerNearAccount)}
                              </div>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-indigo-300/10 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 tabular-nums text-xs">
                              <span className="text-[#8c92b8]">List Price</span>
                              <span className="font-bold font-mono text-[#c4b5fd]">
                                {listing.priceRespite.toLocaleString()} R{' '}
                                <span className="text-[#8c92b8] font-normal">
                                  (${respiteToUsd(listing.priceRespite).toFixed(2)})
                                </span>
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {isOwnListing ? (
                                <button
                                  type="button"
                                  disabled={isBusy || !onBuyFishNftFromMarket}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (!onBuyFishNftFromMarket) return;
                                    soundEngine.playUiClick();
                                    setFishBusyId(listing.listingId);
                                    try {
                                      const ok = await onBuyFishNftFromMarket(listing);
                                      if (ok) {
                                        setFishFeedback({
                                          ok: true,
                                          text: `Cancelled listing and returned ${listing.speciesName} to your bucket.`,
                                        });
                                      }
                                    } finally {
                                      setFishBusyId(null);
                                    }
                                  }}
                                  className="h-8 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 disabled:opacity-45 text-xs font-bold text-rose-100 whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  {isBusy ? 'Cancelling...' : 'Cancel Listing'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy || !onBuyFishNftFromMarket}
                                  title="Pay with Solana Pay (SOL / USDC / QR) or RESPITE — auto-settled in RESPITE"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!onBuyFishNftFromMarket) return;
                                    soundEngine.playUiClick();
                                    setActivePayCheckout({
                                      kind: 'fish_nft',
                                      listing,
                                      mode: !walletConnected ? 'qr' : 'direct',
                                    });
                                  }}
                                  className={`h-8 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
                                    !isBusy
                                      ? 'bg-[#6e5dff] hover:bg-[#7d6eff] text-white cursor-pointer'
                                      : 'bg-[#23264a] text-[#8c92b8] cursor-not-allowed'
                                  }`}
                                >
                                  {isBusy ? (
                                    'Buying...'
                                  ) : (
                                    <>
                                      <span>Buy ·</span>
                                      <SolanaPayWordmark className="text-[10.5px]" />
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playUiClick();
                                  openFishPreview({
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
                                    ownerOrSellerLabel: `Seller: ${formatWalletOrHandle(listing.sellerNearAccount)}`,
                                  });
                                }}
                                className="h-8 rounded-xl bg-[#23264a] hover:bg-[#2c305c] border border-indigo-300/15 text-xs font-semibold text-[#eef0ff] cursor-pointer transition-colors"
                              >
                                Inspect 3D
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ))}

              {/* TAB B: MY BUCKET */}
              {fishSubTab === 'bucket' &&
                (filteredBucketFish.length === 0 ? (
                  <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-12 text-center space-y-2.5">
                    <Fish className="w-8 h-8 text-[#8c92b8] mx-auto" />
                    <h4 className="text-sm font-bold text-white">No Fish in Your Bucket</h4>
                    <p className="text-xs text-[#8c92b8] max-w-md mx-auto">
                      Equip your Fishing Rod from Backpack, cast near any harbor or river, and turn
                      your catch into tradeable Fish NFTs here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredBucketFish.map((fish) => {
                      const defaultPrice = Math.max(
                        1,
                        fish.suggestedRespitePrice ||
                          getFishSpeciesRespiteStandardPrice(fish.speciesId) ||
                          5,
                      );
                      const priceStr = fishPriceById[fish.id] ?? String(defaultPrice);
                      const parsedPrice = Math.max(1, Math.round(Number(priceStr) || defaultPrice));
                      const isBusy = fishBusyId === fish.id;

                      return (
                        <article
                          key={fish.id}
                          data-bucket-fish-card={fish.id}
                          className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-3.5 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-3">
                            <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#111326] border border-indigo-300/10">
                              <Fish3dThumbnail
                                speciesId={fish.speciesId}
                                speciesName={fish.speciesName}
                                colorHex={fish.colorHex}
                                variant="studio"
                                onInspect={() =>
                                  openFishPreview({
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
                                    valueLabel: fish.isMintedNft
                                      ? `${parsedPrice} RESPITE`
                                      : `${fish.weightKg.toFixed(2)} kg`,
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-semibold ${getRarityLabelClass(fish.rarity)}`}>
                                  {fish.rarity}
                                  {fish.isMintedNft ? ' · Minted' : ''}
                                </span>
                                <span className="font-mono text-[#8c92b8] tabular-nums">
                                  {fish.weightKg.toFixed(2)} kg
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-white truncate">
                                {fish.speciesName}
                              </h4>
                              <div className="text-[11px] text-[#8c92b8] truncate">
                                {fish.waterZoneLabel}
                              </div>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-indigo-300/10 space-y-2">
                            {!fish.isMintedNft ? (
                              <button
                                type="button"
                                disabled={!walletConnected || isBusy || !onMintFishAsNft}
                                onClick={async () => {
                                  if (!onMintFishAsNft) return;
                                  soundEngine.playUiClick();
                                  setFishBusyId(fish.id);
                                  try {
                                    const ok = await onMintFishAsNft(fish);
                                    if (ok) {
                                      soundEngine.playPickup();
                                      setFishFeedback({
                                        ok: true,
                                        text: `${fish.speciesName} minted as Fish NFT!`,
                                      });
                                    } else {
                                      setFishFeedback({
                                        ok: false,
                                        text: 'Mint transaction failed or was cancelled.',
                                      });
                                    }
                                  } finally {
                                    setFishBusyId(null);
                                  }
                                }}
                                className="w-full h-9 rounded-xl bg-[#252850] hover:bg-[#6e5dff] disabled:opacity-45 border border-indigo-300/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-[#c4b5fd]" />
                                <span>{isBusy ? 'Minting NFT...' : 'Mint as Fish NFT'}</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <div className="relative flex-1 min-w-0">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={priceStr}
                                    onChange={(e) =>
                                      setFishPriceById((prev) => ({
                                        ...prev,
                                        [fish.id]: e.target.value,
                                      }))
                                    }
                                    aria-label={`Price for ${fish.speciesName} in RESPITE`}
                                    className="w-full h-9 pl-2.5 pr-8 rounded-xl bg-[#111326] border border-indigo-300/15 focus:border-[#8b7eff] text-xs font-bold text-white tabular-nums focus:outline-none"
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] font-mono text-[#8c92b8]">
                                    R
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={!walletConnected || isBusy || !onListFishNftOnMarket}
                                  onClick={async () => {
                                    if (!onListFishNftOnMarket) return;
                                    soundEngine.playUiClick();
                                    setFishBusyId(fish.id);
                                    try {
                                      const ok = await onListFishNftOnMarket(fish, parsedPrice);
                                      if (ok) {
                                        soundEngine.playPickup();
                                        setFishFeedback({
                                          ok: true,
                                          text: `Listed ${fish.speciesName} NFT for ${parsedPrice} RESPITE.`,
                                        });
                                      } else {
                                        setFishFeedback({
                                          ok: false,
                                          text: 'Listing failed or was cancelled.',
                                        });
                                      }
                                    } finally {
                                      setFishBusyId(null);
                                    }
                                  }}
                                  className="h-9 px-3 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  <Tag className="w-3 h-3" />
                                  <span>{isBusy ? 'Listing...' : 'List'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ))}

              {/* TAB C: MY ACTIVE FISH LISTINGS */}
              {fishSubTab === 'mine' &&
                (myFishListings.length === 0 ? (
                  <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-12 text-center space-y-2.5">
                    <Tag className="w-8 h-8 text-[#8c92b8] mx-auto" />
                    <h4 className="text-sm font-bold text-white">No Active Fish Listings</h4>
                    <p className="text-xs text-[#8c92b8] max-w-md mx-auto">
                      Mint any catch from My Bucket and set your RESPITE asking price to list it on
                      Cerria Marketplace.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {myFishListings.map((listing) => {
                      const isBusy = fishBusyId === listing.listingId;
                      return (
                        <article
                          key={listing.listingId}
                          className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 p-3.5 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-3">
                            <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#111326] border border-indigo-300/10">
                              <Fish3dThumbnail
                                speciesId={listing.speciesId}
                                speciesName={listing.speciesName}
                                colorHex={listing.colorHex}
                                variant="studio"
                                onInspect={() =>
                                  openFishPreview({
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
                                    ownerOrSellerLabel: 'Listed by you',
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-semibold ${getRarityLabelClass(listing.rarity)}`}>
                                  {listing.rarity}
                                </span>
                                <span className="font-mono font-bold text-[#c4b5fd] tabular-nums">
                                  {listing.priceRespite} RESPITE
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-white truncate">
                                {listing.speciesName}
                              </h4>
                              <div className="text-[11px] text-[#8c92b8]">
                                {listing.weightKg.toFixed(2)} kg · {listing.waterZoneLabel}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy || !onBuyFishNftFromMarket}
                            onClick={async () => {
                              if (!onBuyFishNftFromMarket) return;
                              soundEngine.playUiClick();
                              setFishBusyId(listing.listingId);
                              try {
                                const ok = await onBuyFishNftFromMarket(listing);
                                if (ok) {
                                  setFishFeedback({
                                    ok: true,
                                    text: `Cancelled listing and returned ${listing.speciesName} to your bucket.`,
                                  });
                                }
                              } finally {
                                setFishBusyId(null);
                              }
                            }}
                            className="w-full h-9 rounded-xl bg-[#23264a] hover:bg-rose-500/20 border border-indigo-300/15 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            {isBusy ? 'Cancelling...' : 'Cancel Listing'}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT FEATURED & PRICE HISTORY RAIL (Ambient Midnight Indigo-Violet Gradient) */}
      <aside className="min-h-0 overflow-y-auto p-5 bg-gradient-to-b from-[#23204a] via-[#171834] to-[#121326] space-y-5 flex flex-col justify-between">
        {/* TOP BLOCK: CONTEXTUAL FEATURED / WALLET VAULT / EXCHANGE */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              {activeSection === 'city_token'
                ? 'Get City Token'
                : activeSection === 'collection_pass'
                  ? selectedPassListing
                    ? 'Listing Preview'
                    : 'Your Owned NFTs'
                  : selectedFishListing
                    ? 'Listing Preview'
                    : 'Your Owned NFTs'}
            </h3>
            {(activeSection === 'collection_pass' && selectedPassListing) ||
            (activeSection === 'fish_nfts' && selectedFishListing) ? (
              <button
                type="button"
                aria-label="Close listing preview"
                title="Close preview and view your owned NFTs"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSelectedPassListingId(null);
                  setSelectedFishListingId(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-semibold text-[#c7cbef] hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>My NFTs</span>
              </button>
            ) : (
              <span className="text-[11px] font-mono text-[#a5b4fc]">
                {activeSection === 'city_token'
                  ? 'RESPITE'
                  : `${(passportRecord || myPassListing ? 1 : 0) + caughtFishBucket.length + myFishListings.length} owned`}
              </span>
            )}
          </div>

          {/* A. City Token Quick Swap Box */}
          {activeSection === 'city_token' && (
            <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#c7cbef]">SOL → RESPITE</span>
                <span className="text-[11px] font-mono text-[#8c92b8] tabular-nums">
                  Avail {effectiveSolBalance.toFixed(4)} SOL
                </span>
              </div>

              <div className="relative flex items-center">
                <input
                  type="number"
                  min={0.001}
                  step={0.005}
                  data-dex-swap-input="true"
                  value={swapInputStr}
                  onChange={(e) => {
                    setSwapInputStr(e.target.value);
                    setSwapErrorText(null);
                    setLastSwapReceipt(null);
                  }}
                  aria-label="SOL deposit amount"
                  className="w-full h-11 pl-3.5 pr-14 rounded-xl bg-[#111326] border border-indigo-300/15 focus:border-[#8b7eff] text-sm font-bold text-white tabular-nums focus:outline-none"
                />
                <span className="absolute right-3.5 text-xs font-bold text-[#67e8f9] pointer-events-none">
                  SOL
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { label: '0.005', val: '0.005' },
                    { label: '0.01', val: '0.01' },
                    { label: '0.05', val: '0.05' },
                    { label: '0.1', val: '0.1' },
                    {
                      label: 'MAX',
                      val: String(
                        Math.max(0, Number(Math.max(0, effectiveSolBalance - 0.01).toFixed(4))),
                      ),
                    },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSwapInputStr(preset.val);
                      setSwapErrorText(null);
                      setLastSwapReceipt(null);
                    }}
                    className="py-1.5 rounded-lg bg-[#111326] hover:bg-[#23264a] border border-indigo-300/12 text-[11px] font-semibold text-[#c7cbef] tabular-nums cursor-pointer transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="px-3.5 py-3 rounded-xl bg-[#111326] border border-indigo-300/12 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[#8c92b8]">Estimated Output</span>
                  <span data-dex-swap-output="true" className="font-bold font-mono text-[#c4b5fd]">
                    +{estimatedRespiteOutput.toLocaleString()} RESPITE
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#8c92b8]">
                  <span>1 SOL ≈ {respiteRatePerSol.toLocaleString()} R</span>
                  <span>≈ ${(parsedSwapInput * effectiveSolUsd).toFixed(2)} USD</span>
                </div>
              </div>

              {!walletConnected && (
                <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200 flex items-center justify-between gap-2">
                  <span>Connect wallet to exchange SOL.</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onConnectWallet();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#6e5dff] text-white font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    Connect
                  </button>
                </div>
              )}

              {exceedsKnownSolBalance && (
                <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200">
                  Insufficient SOL ({effectiveSolBalance.toFixed(4)} SOL available).
                </div>
              )}

              {swapErrorText && (
                <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200">
                  {swapErrorText}
                </div>
              )}

              <button
                type="button"
                data-dex-swap-submit-btn="true"
                disabled={!canExecuteRespiteTopUp}
                onClick={async () => {
                  if (!canExecuteRespiteTopUp) return;
                  soundEngine.playUiClick();
                  setSwapErrorText(null);
                  setLastSwapReceipt(null);
                  setIsSwapping(true);
                  try {
                    const receipt = await onSwapNearAndRespite(
                      'near_to_respite',
                      parsedSwapInput,
                    );
                    if (receipt) {
                      soundEngine.playPickup();
                      setLastSwapReceipt(receipt);
                    } else {
                      soundEngine.playHit();
                      setSwapErrorText('Swap failed or was cancelled.');
                    }
                  } catch (err) {
                    soundEngine.playHit();
                    setSwapErrorText(
                      err instanceof Error && err.message
                        ? err.message
                        : 'Swap failed or was cancelled.',
                    );
                  } finally {
                    setIsSwapping(false);
                  }
                }}
                className={`w-full h-10 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors ${
                  canExecuteRespiteTopUp
                    ? 'bg-[#6e5dff] hover:bg-[#7d6eff] text-white cursor-pointer'
                    : 'bg-[#23264a] text-[#6d7399] cursor-not-allowed'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isSwapping
                    ? 'Confirming on Solana...'
                    : `Exchange for ${estimatedRespiteOutput.toLocaleString()} RESPITE`}
                </span>
              </button>

              {lastSwapReceipt && (
                <div
                  data-dex-swap-receipt="true"
                  className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-400/35 text-xs text-indigo-100 space-y-1"
                >
                  <div className="font-semibold">
                    Swapped {lastSwapReceipt.solAmount ?? lastSwapReceipt.nearAmount ?? parsedSwapInput}{' '}
                    SOL → +{lastSwapReceipt.respiteAmount.toLocaleString()} RESPITE
                  </div>
                  {lastSwapReceipt.txHash && (
                    <a
                      href={getSolscanTxUrl(lastSwapReceipt.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#67e8f9] hover:underline font-mono"
                    >
                      <span>View Tx on Solscan</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* B. Collection Pass Inspector / Selected Listing Preview & Owned NFT Vault */}
          {activeSection === 'collection_pass' &&
            (selectedPassListing ? (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-[#8b7eff]/35 space-y-3.5">
                <div className="rounded-xl bg-[#04070D] p-2.5 border border-indigo-300/12">
                  <CitizenPassportCardArtwork
                    compact
                    displayName={selectedPassListing.sellerDisplayName}
                    avatarUrl={selectedPassListing.avatarUrl}
                    roleLabel={selectedPassListing.roleLabel}
                    serialId={selectedPassListing.serialId}
                    netWorthUsd={respiteToUsd(selectedPassListing.priceRespite)}
                    fxRate={1}
                    displayCurrency={selectedPassListing.displayCurrency}
                    theme={selectedPassListing.theme}
                    isVerified
                    showAchievementBadge={selectedPassListing.showAchievementBadge}
                    achievementTitle={selectedPassListing.achievementTitle}
                  />
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs tabular-nums">
                  <span className="text-[#8c92b8]">Serial ID</span>
                  <span className="text-right font-mono font-semibold text-white">
                    {selectedPassListing.serialId}
                  </span>
                  <span className="text-[#8c92b8]">Seller</span>
                  <span className="text-right font-medium text-[#c7cbef] truncate">
                    {selectedPassListing.sellerDisplayName ||
                      formatWalletOrHandle(selectedPassListing.sellerWallet)}
                  </span>
                  <span className="text-[#8c92b8]">Ask Price</span>
                  <span className="text-right font-mono font-bold text-[#c4b5fd]">
                    {selectedPassListing.priceRespite} RESPITE
                  </span>
                  <span className="text-[#8c92b8]">Est. Value</span>
                  <span className="text-right font-mono text-[#8c92b8]">
                    ${respiteToUsd(selectedPassListing.priceRespite).toFixed(2)} ·{' '}
                    {respiteToSol(selectedPassListing.priceRespite, effectiveSolUsd).toFixed(4)} SOL
                  </span>
                </div>
                {Boolean(cleanSelfNorm) &&
                normalizePassportAccountKey(selectedPassListing.sellerWallet) === cleanSelfNorm ? (
                  <button
                    type="button"
                    disabled={passBusyId === selectedPassListing.listingId || !onUnlistCollectionPass}
                    onClick={async () => {
                      if (!onUnlistCollectionPass) return;
                      soundEngine.playUiClick();
                      setPassBusyId(selectedPassListing.listingId);
                      try {
                        const res = await onUnlistCollectionPass(selectedPassListing);
                        const ok = typeof res === 'boolean' ? res : res.ok;
                        if (ok) {
                          setSelectedPassListingId(null);
                          setPassFeedback({
                            ok: true,
                            text: `Reclaimed ${selectedPassListing.serialId} back into your Backpack.`,
                          });
                        }
                      } finally {
                        setPassBusyId(null);
                      }
                    }}
                    className="w-full h-10 rounded-xl bg-[#23264a] hover:bg-rose-500/20 border border-indigo-300/15 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {passBusyId === selectedPassListing.listingId
                      ? 'Cancelling Listing...'
                      : 'Cancel Listing & Reclaim Pass'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!walletConnected && !onBuyCollectionPass}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePayCheckout({
                        kind: 'collection_pass',
                        listing: selectedPassListing,
                        mode: !walletConnected ? 'qr' : 'direct',
                      });
                    }}
                    className="w-full h-10 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>Buy for {selectedPassListing.priceRespite} RESPITE ·</span>
                    <SolanaPayWordmark className="text-[10.5px]" />
                  </button>
                )}
              </div>
            ) : passportRecord ? (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
                <div className="rounded-xl bg-[#04070D] p-2.5 border border-indigo-300/12">
                  <CitizenPassportCardArtwork
                    compact
                    displayName={passportRecord.displayName}
                    avatarUrl={passportAvatarUrl}
                    roleLabel="Verified Collector"
                    serialId={passportRecord.serialId}
                    netWorthUsd={passportNetWorthUsd}
                    fxRate={1}
                    displayCurrency={passportRecord.displayCurrency}
                    theme={passportRecord.theme}
                    isVerified
                    showAchievementBadge={passportRecord.showAchievementBadge}
                    achievementTitle={passportRecord.achievementTitle}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#a59bff]" />
                    <span>{passportRecord.serialId}</span>
                  </span>
                  <span className="text-[#8c92b8]">Non-Editable</span>
                </div>

                <div className="space-y-2 pt-2 border-t border-indigo-300/12">
                  <label className="block text-xs font-semibold text-[#c7cbef]">
                    Sell Pass Price (RESPITE)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={passListPriceStr}
                      onChange={(e) => setPassListPriceStr(e.target.value)}
                      className="w-full h-10 pl-3 pr-20 rounded-xl bg-[#111326] border border-indigo-300/15 focus:border-[#8b7eff] text-sm font-bold text-white tabular-nums focus:outline-none"
                    />
                    <span className="absolute right-3 text-xs font-mono font-bold text-[#c4b5fd]">
                      RESPITE
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#8c92b8] tabular-nums">
                    ≈ ${respiteToUsd(parsedPassPrice).toFixed(2)} USD ·{' '}
                    {respiteToSol(parsedPassPrice, effectiveSolUsd).toFixed(4)} SOL
                  </div>

                  <button
                    type="button"
                    disabled={!walletConnected || passBusyId === 'self_list' || !onListCollectionPass}
                    onClick={async () => {
                      if (!onListCollectionPass) return;
                      soundEngine.playUiClick();
                      setPassBusyId('self_list');
                      try {
                        const res = await onListCollectionPass(parsedPassPrice);
                        const ok = typeof res === 'boolean' ? res : res.ok;
                        const errMsg =
                          typeof res === 'object' && res?.error
                            ? res.error
                            : 'Listing failed or was cancelled.';
                        if (ok) {
                          soundEngine.playPickup();
                          setPassFeedback({
                            ok: true,
                            text: `Listed ${passportRecord.serialId} on Cerria Marketplace for ${parsedPassPrice} RESPITE.`,
                          });
                        } else {
                          setPassFeedback({
                            ok: false,
                            text: errMsg,
                          });
                        }
                      } finally {
                        setPassBusyId(null);
                      }
                    }}
                    className="w-full h-10 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] disabled:opacity-45 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {passBusyId === 'self_list'
                      ? 'Confirming in Wallet...'
                      : `List Pass for ${parsedPassPrice} RESPITE`}
                  </button>
                </div>
              </div>
            ) : myPassListing ? (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
                <div className="rounded-xl bg-[#04070D] p-2.5 border border-indigo-300/12">
                  <CitizenPassportCardArtwork
                    compact
                    displayName={myPassListing.sellerDisplayName}
                    avatarUrl={myPassListing.avatarUrl}
                    roleLabel={myPassListing.roleLabel}
                    serialId={myPassListing.serialId}
                    netWorthUsd={respiteToUsd(myPassListing.priceRespite)}
                    fxRate={1}
                    displayCurrency={myPassListing.displayCurrency}
                    theme={myPassListing.theme}
                    isVerified
                    showAchievementBadge={myPassListing.showAchievementBadge}
                    achievementTitle={myPassListing.achievementTitle}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[#8c92b8]">Listed Price</span>
                  <span className="font-mono font-bold text-[#c4b5fd]">
                    {myPassListing.priceRespite} RESPITE
                  </span>
                </div>

                <button
                  type="button"
                  disabled={passBusyId === myPassListing.listingId || !onUnlistCollectionPass}
                  onClick={async () => {
                    if (!onUnlistCollectionPass) return;
                    soundEngine.playUiClick();
                    setPassBusyId(myPassListing.listingId);
                    try {
                      const res = await onUnlistCollectionPass(myPassListing);
                      const ok = typeof res === 'boolean' ? res : res.ok;
                      const errMsg =
                        typeof res === 'object' && res?.error
                          ? res.error
                          : 'Unlisting failed or was cancelled.';
                      if (ok) {
                        setPassFeedback({
                          ok: true,
                          text: `Reclaimed ${myPassListing.serialId} back into your Backpack.`,
                        });
                      } else {
                        setPassFeedback({
                          ok: false,
                          text: errMsg,
                        });
                      }
                    } finally {
                      setPassBusyId(null);
                    }
                  }}
                  className="w-full h-10 rounded-xl bg-[#23264a] hover:bg-rose-500/20 border border-indigo-300/15 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {passBusyId === myPassListing.listingId
                    ? 'Cancelling Listing...'
                    : 'Cancel Listing & Reclaim Pass'}
                </button>
              </div>
            ) : featuredPassListing ? (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
                <div className="rounded-xl bg-[#04070D] p-2.5 border border-indigo-300/12">
                  <CitizenPassportCardArtwork
                    compact
                    displayName={featuredPassListing.sellerDisplayName}
                    avatarUrl={featuredPassListing.avatarUrl}
                    roleLabel={featuredPassListing.roleLabel}
                    serialId={featuredPassListing.serialId}
                    netWorthUsd={respiteToUsd(featuredPassListing.priceRespite)}
                    fxRate={1}
                    displayCurrency={featuredPassListing.displayCurrency}
                    theme={featuredPassListing.theme}
                    isVerified
                    showAchievementBadge={featuredPassListing.showAchievementBadge}
                    achievementTitle={featuredPassListing.achievementTitle}
                  />
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs tabular-nums">
                  <span className="text-[#8c92b8]">Serial ID</span>
                  <span className="text-right font-mono font-semibold text-white">
                    {featuredPassListing.serialId}
                  </span>
                  <span className="text-[#8c92b8]">Ask Price</span>
                  <span className="text-right font-mono font-bold text-[#c4b5fd]">
                    {featuredPassListing.priceRespite} RESPITE
                  </span>
                  <span className="text-[#8c92b8]">Arena Boost</span>
                  <span className="text-right font-mono text-[#67e8f9]">1.95x</span>
                </div>
                {onOpenCollectionPassMintModal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenCollectionPassMintModal();
                    }}
                    className="w-full h-9 rounded-xl bg-[#23264a] hover:bg-[#2d315e] border border-indigo-300/15 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Or Mint New Pass (25 RESPITE)
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#a59bff]" />
                  <span>Immutable 1 Pass Per Wallet</span>
                </div>
                <p className="text-xs text-[#8c92b8] leading-relaxed">
                  Mint your own Solana × CoinGecko Collection Pass or acquire one from another
                  collector when listed.
                </p>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs tabular-nums pt-2 border-t border-indigo-300/12">
                  <span className="text-[#8c92b8]">Mint Fee</span>
                  <span className="text-right font-mono font-bold text-white">25 RESPITE</span>
                  <span className="text-[#8c92b8]">Arena Boost</span>
                  <span className="text-right font-mono font-bold text-[#67e8f9]">1.95x</span>
                  <span className="text-[#8c92b8]">Limit</span>
                  <span className="text-right font-mono text-[#c4b5fd]">1 / Wallet</span>
                </div>
                {onOpenCollectionPassMintModal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenCollectionPassMintModal();
                    }}
                    className="w-full h-10 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Open Collection Pass Event
                  </button>
                )}
              </div>
            ))}

          {/* C. Fish NFT Selected Preview vs Your Owned Fish NFTs List */}
          {activeSection === 'fish_nfts' && !selectedFishListing && (
            <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#c7cbef]">Your Owned Fish &amp; Listings</span>
                <span className="font-mono text-[11px] text-[#8c92b8]">
                  {caughtFishBucket.length + myFishListings.length} total
                </span>
              </div>
              {caughtFishBucket.length === 0 && myFishListings.length === 0 ? (
                <div className="text-xs text-[#8c92b8] leading-relaxed">
                  No Fish NFTs in your bucket yet. Catch fish at the harbor or click any listed Fish
                  NFT on the left to preview &amp; check its price chart.
                </div>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                  {myFishListings.map((item) => (
                    <button
                      key={`own-list-${item.listingId}`}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedFishListingId(item.listingId);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#111326] hover:bg-[#1d2040] border border-emerald-400/20 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {item.speciesName}
                        </div>
                        <div className="text-[10.5px] text-emerald-300/85">
                          Listed · {item.priceRespite} RESPITE
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#a5b4fc] shrink-0">Preview</span>
                    </button>
                  ))}
                  {caughtFishBucket.slice(0, 8).map((fish) => (
                    <div
                      key={`own-bucket-${fish.id}`}
                      className="px-3 py-2 rounded-xl bg-[#111326] border border-indigo-300/12 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {fish.speciesName}
                        </div>
                        <div className="text-[10.5px] text-[#8c92b8]">
                          {fish.rarity} · {fish.weightKg.toFixed(2)} kg
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setFishSubTab('bucket');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#6e5dff]/20 hover:bg-[#6e5dff]/35 text-[10.5px] font-semibold text-[#c4b5fd] cursor-pointer shrink-0"
                      >
                        List
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {passportRecord || myPassListing ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedPassListingId(null);
                    onChangeSection('collection_pass');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-indigo-300/15 flex items-center justify-between text-xs text-[#c7cbef] cursor-pointer transition-colors"
                >
                  <span>1 Collection Pass owned</span>
                  <span className="font-mono text-[10.5px] text-[#a5b4fc]">View →</span>
                </button>
              ) : null}
            </div>
          )}

          {/* C2. Featured Fish NFT Selected Listing Preview */}
          {activeSection === 'fish_nfts' && selectedFishListing && featuredFishListing && (
              <div className="p-4 rounded-2xl bg-[#181a34]/90 border border-indigo-300/15 space-y-3.5">
                <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#111326] border border-indigo-300/10">
                  <Fish3dThumbnail
                    speciesId={featuredFishListing.speciesId}
                    speciesName={featuredFishListing.speciesName}
                    colorHex={featuredFishListing.colorHex}
                    variant="studio"
                    onInspect={() =>
                      openFishPreview({
                        speciesId: featuredFishListing.speciesId,
                        speciesName: featuredFishListing.speciesName,
                        rarity: featuredFishListing.rarity,
                        weightKg: featuredFishListing.weightKg,
                        lengthCm: featuredFishListing.lengthCm,
                        waterZoneLabel: featuredFishListing.waterZoneLabel,
                        colorHex: featuredFishListing.colorHex,
                        isTrophy: featuredFishListing.isTrophy,
                        isMintedNft: true,
                        nftTokenId: featuredFishListing.nftTokenId,
                        valueLabel: `${featuredFishListing.priceRespite} RESPITE`,
                        ownerOrSellerLabel: `Seller: ${formatWalletOrHandle(featuredFishListing.sellerNearAccount)}`,
                      })
                    }
                  />
                </div>

                <div>
                  <div className="text-sm font-bold text-white truncate">
                    {featuredFishListing.speciesName}
                  </div>
                  <div className="text-[11px] text-[#8c92b8] mt-0.5">
                    By {formatWalletOrHandle(featuredFishListing.sellerNearAccount)}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-y-1.5 text-xs tabular-nums pt-2 border-t border-indigo-300/10">
                  <span className="text-[#8c92b8]">Price</span>
                  <span className="text-right font-mono font-bold text-[#c4b5fd]">
                    {featuredFishListing.priceRespite} RESPITE
                  </span>
                  <span className="text-[#8c92b8]">Weight</span>
                  <span className="text-right font-mono text-white">
                    {featuredFishListing.weightKg.toFixed(2)} kg
                  </span>
                  <span className="text-[#8c92b8]">Rarity</span>
                  <span
                    className={`text-right font-semibold ${getRarityLabelClass(featuredFishListing.rarity)}`}
                  >
                    {featuredFishListing.rarity}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={
                      fishBusyId === featuredFishListing.listingId ||
                      !onBuyFishNftFromMarket
                    }
                    onClick={async () => {
                      if (!onBuyFishNftFromMarket) return;
                      soundEngine.playUiClick();
                      const isOwn =
                        Boolean(cleanSelfNorm) &&
                        normalizePassportAccountKey(featuredFishListing.sellerNearAccount) ===
                          cleanSelfNorm;
                      if (isOwn) {
                        setFishBusyId(featuredFishListing.listingId);
                        try {
                          const ok = await onBuyFishNftFromMarket(featuredFishListing);
                          if (ok) {
                            setFishFeedback({
                              ok: true,
                              text: `Cancelled listing and returned ${featuredFishListing.speciesName} to your bucket.`,
                            });
                          }
                        } finally {
                          setFishBusyId(null);
                        }
                        return;
                      }
                      setActivePayCheckout({
                        kind: 'fish_nft',
                        listing: featuredFishListing,
                        mode: !walletConnected ? 'qr' : 'direct',
                      });
                    }}
                    className="h-9 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    {normalizePassportAccountKey(featuredFishListing.sellerNearAccount) ===
                    cleanSelfNorm ? (
                      'Cancel Listing'
                    ) : (
                      <>
                        <span>Buy ·</span>
                        <SolanaPayWordmark className="text-[10.5px]" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      openFishPreview({
                        speciesId: featuredFishListing.speciesId,
                        speciesName: featuredFishListing.speciesName,
                        rarity: featuredFishListing.rarity,
                        weightKg: featuredFishListing.weightKg,
                        lengthCm: featuredFishListing.lengthCm,
                        waterZoneLabel: featuredFishListing.waterZoneLabel,
                        colorHex: featuredFishListing.colorHex,
                        isTrophy: featuredFishListing.isTrophy,
                        isMintedNft: true,
                        nftTokenId: featuredFishListing.nftTokenId,
                        valueLabel: `${featuredFishListing.priceRespite} RESPITE`,
                        ownerOrSellerLabel: `Seller: ${formatWalletOrHandle(featuredFishListing.sellerNearAccount)}`,
                      });
                    }}
                    className="h-9 rounded-xl bg-[#23264a] hover:bg-[#2d315e] border border-indigo-300/15 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    3D Preview
                  </button>
                </div>
              </div>
            )}
        </div>

        {/* BOTTOM BLOCK: PRICE HISTORY SPLINE CARD (Inspired by right-bottom reference chart) */}
        <div className="p-4 rounded-2xl bg-[#181a34]/85 border border-indigo-300/15 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <TrendingUp className="w-3.5 h-3.5 text-[#8b7eff]" aria-hidden="true" />
              <span>Price History</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono font-bold tabular-nums ${
                  splineHistory.deltaPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {splineHistory.deltaPct >= 0 ? `+${splineHistory.deltaPct}%` : `${splineHistory.deltaPct}%`}
              </span>
              <span className="text-[11px] font-mono text-[#c4b5fd] tabular-nums">
                Avg {splineHistory.avgPrice} R
              </span>
            </div>
          </div>

          <div className="flex items-baseline justify-between text-[11px] tabular-nums">
            <span className="text-[#8c92b8] truncate">
              {splineHistory.subjectLabel
                ? splineHistory.subjectLabel
                : fishSalesStats && fishSalesStats.totalSalesCount > 0
                  ? `${fishSalesStats.totalSalesCount} settled trades`
                  : splineHistory.isRealSeries
                    ? 'Live market curve'
                    : 'Reference curve'}
            </span>
            {fishSalesStats?.topSale ? (
              <span className="font-mono text-[#67e8f9] font-semibold">
                Top {fishSalesStats.topSale.priceRespite.toLocaleString()} R
              </span>
            ) : (
              <span className="font-mono text-[#a5b4fc]">Peak {splineHistory.peakPt.val} R</span>
            )}
          </div>

          <svg
            viewBox={`0 0 ${splineHistory.w} ${splineHistory.h}`}
            className="w-full h-[88px] block overflow-visible"
            aria-label="Marketplace price history"
          >
            <defs>
              <linearGradient id="cerriaPriceGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c6eff" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={splineHistory.areaPath} fill="url(#cerriaPriceGrad)" />
            <path
              d={splineHistory.linePath}
              fill="none"
              stroke="#8b7eff"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line
              x1={splineHistory.peakPt.x}
              y1={splineHistory.peakPt.y}
              x2={splineHistory.peakPt.x}
              y2={splineHistory.h}
              stroke="rgba(165,180,252,0.3)"
              strokeDasharray="2.5 2.5"
            />
            <circle
              cx={splineHistory.peakPt.x}
              cy={splineHistory.peakPt.y}
              r="4.2"
              fill="#67e8f9"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </aside>

      <Fish3dPreviewModal fish={preview3dFish} onClose={() => setPreview3dFish(null)} />

      {/* Unified Solana Pay / Atomic Auto-Convert Checkout for Marketplace NFTs */}
      {activePayCheckout && (
        <SolanaPayCheckoutModal
          isOpen={Boolean(activePayCheckout)}
          onClose={() => setActivePayCheckout(null)}
          title={
            activePayCheckout.kind === 'collection_pass'
              ? 'Collection Pass · Solana Pay'
              : 'Fish NFT · Solana Pay'
          }
          actionLabel={
            activePayCheckout.kind === 'collection_pass'
              ? `Buy Pass #${activePayCheckout.listing.serialId}`
              : `Buy ${activePayCheckout.listing.speciesName} NFT`
          }
          deliveryLabel={
            activePayCheckout.kind === 'collection_pass'
              ? `Backpack · ${playerDisplayName} (1.95x Boost)`
              : `Fish Bucket · ${playerDisplayName}`
          }
          badgeNote="Atomic Swap-and-Pay → Seller auto-settled in RESPITE"
          priceRespite={activePayCheckout.listing.priceRespite}
          allowRespite={true}
          defaultMode={activePayCheckout.mode}
          defaultCurrency={
            activePayCheckout.mode === 'qr' || respiteBalance < activePayCheckout.listing.priceRespite
              ? 'SOL'
              : 'RESPITE'
          }
          recipientLabel="Cerria Marketplace Escrow"
          accountDisplayName={playerDisplayName}
          accountWalletAddress={playerWalletAddress}
          walletConnected={walletConnected}
          onConnectWallet={() => {
            setActivePayCheckout(null);
            onConnectWallet();
          }}
          onOpenWalletTopUp={() => {
            setActivePayCheckout(null);
            onChangeSection('city_token');
          }}
          respiteBalance={respiteBalance}
          solBalance={effectiveSolBalance}
          usdcBalance={usdcBalance}
          solUsdPrice={effectiveSolUsd}
          memoPayload={
            activePayCheckout.kind === 'collection_pass'
              ? `buy_pass:${activePayCheckout.listing.serialId}`
              : `buy_fish:${activePayCheckout.listing.listingId}`
          }
          onConfirmDirect={async (selectedCurrency) => {
            if (activePayCheckout.kind === 'collection_pass') {
              if (!onBuyCollectionPass) return { ok: false, error: 'Purchase handler unavailable.' };
              const res = await onBuyCollectionPass(activePayCheckout.listing, {
                currency: selectedCurrency,
              });
              const ok = typeof res === 'boolean' ? res : res.ok;
              if (!ok) {
                return {
                  ok: false,
                  error:
                    typeof res === 'object' && res?.error
                      ? res.error
                      : 'Purchase cancelled or failed.',
                };
              }
              soundEngine.playPickup();
              setPassFeedback({
                ok: true,
                text: `Purchased ${activePayCheckout.listing.serialId} via ${selectedCurrency} (auto-settled in RESPITE)!`,
              });
              return {
                ok: true,
                txHash: typeof res === 'object' ? res.txHash : undefined,
                explorerUrl: typeof res === 'object' ? res.explorerUrl : undefined,
              };
            } else {
              if (!onBuyFishNftFromMarket) {
                return { ok: false, error: 'Purchase handler unavailable.' };
              }
              const ok = await onBuyFishNftFromMarket(activePayCheckout.listing, {
                currency: selectedCurrency,
              });
              if (!ok) return { ok: false, error: 'Purchase cancelled or failed.' };
              soundEngine.playPickup();
              setFishFeedback({
                ok: true,
                text: `Purchased ${activePayCheckout.listing.speciesName} NFT via ${selectedCurrency} (auto-settled in RESPITE)!`,
              });
              return { ok: true };
            }
          }}
          onQrPaymentConfirmed={async (qr) => {
            if (activePayCheckout.kind === 'collection_pass') {
              if (!onBuyCollectionPass) return { ok: false, error: 'Purchase handler unavailable.' };
              const res = await onBuyCollectionPass(activePayCheckout.listing, {
                currency: qr.currency,
                qrReceipt: {
                  txHash: qr.txHash,
                  explorerUrl: qr.explorerUrl,
                  payer: qr.payer,
                  reference: qr.reference,
                },
              });
              const ok = typeof res === 'boolean' ? res : res.ok;
              if (!ok) {
                return {
                  ok: false,
                  error:
                    typeof res === 'object' && res?.error
                      ? res.error
                      : 'Delivery failed after Solana Pay QR payment.',
                };
              }
              soundEngine.playPickup();
              setPassFeedback({
                ok: true,
                text: `Purchased ${activePayCheckout.listing.serialId} via Solana Pay QR (${qr.currency} → RESPITE)!`,
              });
              return { ok: true, txHash: qr.txHash, explorerUrl: qr.explorerUrl };
            } else {
              if (!onBuyFishNftFromMarket) {
                return { ok: false, error: 'Purchase handler unavailable.' };
              }
              const ok = await onBuyFishNftFromMarket(activePayCheckout.listing, {
                currency: qr.currency,
                qrReceipt: {
                  txHash: qr.txHash,
                  explorerUrl: qr.explorerUrl,
                  payer: qr.payer,
                  reference: qr.reference,
                },
              });
              if (!ok) {
                return { ok: false, error: 'Delivery failed after Solana Pay QR payment.' };
              }
              soundEngine.playPickup();
              setFishFeedback({
                ok: true,
                text: `Purchased ${activePayCheckout.listing.speciesName} NFT via Solana Pay QR (${qr.currency} → RESPITE)!`,
              });
              return { ok: true, txHash: qr.txHash, explorerUrl: qr.explorerUrl };
            }
          }}
        />
      )}
    </div>
  );
};
