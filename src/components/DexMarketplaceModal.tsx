import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import type {
  MerchantAgentMarketState,
  MerchantCatalogItem,
} from '../game/cerriaMerchantPricing';
import type {
  CaughtFishItem,
  FishNftMarketplaceListing,
} from '../game/cerriaFishingMarket';
import {
  fetchSolanaEcosystemMarkets,
  fetchSolanaOhlcv,
  fetchSolanaPoolTrades,
  fetchSolanaTokenCheck,
  fetchSolanaTokenPrices,
  fetchSolanaTokensMulti,
  fetchSolanaTrendingPools,
  filterSafeTrendingPools,
  isValidSolanaMintAddress,
  searchSolanaPools,
  type CoinGeckoFullTokenCheck,
  type CoinGeckoMarketToken,
  type CoinGeckoMultiTokenItem,
  type CoinGeckoOhlcvTimeframe,
  type CoinGeckoPoolSummary,
  type CoinGeckoPoolTrade,
  type CoinGeckoTokenPriceEntry,
} from '../lib/coingecko';
import type { SolanaWalletSource } from '../lib/solanaTypes';
import {
  DEFAULT_FALLBACK_SOL_USD,
  SOLANA_CONFIG,
  SOLANA_KNOWN_MINTS,
  SOLANA_XSTOCKS_TOKENS,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  getVerifiedXStockMeta,
  isValidSolanaAddress,
  formatShortSolanaAddress,
  type VerifiedXStockMeta,
} from '../lib/solanaConfig';
import type {
  CitizenPassportRecord,
  CollectionPassMarketListing,
} from '../lib/citizenPassport';
import {
  type DbMarketTransactionRow,
  type FishNftMarketSalesStats,
  fetchMarketTransactionsFromSupabase,
  subscribeToMarketTransactions,
} from '../lib/supabaseClient';
import {
  evaluateFullTokenCheckSafety,
  evaluateTokenSafety,
  formatCompactUsd,
  type ScreenerDecision,
  type TokenSafetyBullet,
} from '../lib/tokenSafetyScore';
import {
  CerriaMarketplaceView,
  type CerriaMarketplaceSectionId,
  type CollectionPassActionResult,
  type MarketplacePayOptions,
} from './CerriaMarketplaceView';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { ConsumerWalletView } from './ConsumerWalletView';
import { SolanaWalletIntelDrawer } from './SolanaWalletIntelDrawer';
import { JupiterIntegratedWidget } from './JupiterIntegratedWidget';
import { TokenLogo } from './TokenLogo';

export type DexTopTab = 'wallet' | 'trade' | 'discover' | 'marketplace';
type DexBottomTab = 'swaps' | 'safety';
type AssetCategoryId = 'crypto' | 'xstocks';
type DexPresetPairId =
  | 'sol_usdc'
  | 'jup_usdc'
  | 'bonk_usdc'
  | 'wif_usdc'
  | 'jto_usdc'
  | 'tslax_usdc'
  | 'nvdax_usdc'
  | 'googlx_usdc'
  | 'aaplx_usdc'
  | 'spyx_usdc'
  | 'mstrx_usdc'
  | 'custom_solana';
type DexTimeframeId = '5m' | '15m' | '1H' | '1D' | 'All';

interface SolanaPresetPairSpec {
  id: Exclude<DexPresetPairId, 'custom_solana'>;
  category: 'crypto' | 'xstocks';
  label: string;
  symbol: string;
  name: string;
  mint: string;
  poolAddress?: string;
  decimals: number;
  coingeckoId?: string;
  xstock?: VerifiedXStockMeta;
}

const CRYPTO_PRESET_PAIRS: readonly SolanaPresetPairSpec[] = [
  {
    id: 'sol_usdc',
    category: 'crypto',
    label: 'SOL / USDC',
    symbol: 'SOL',
    name: 'Solana',
    mint: SOLANA_KNOWN_MINTS.WSOL,
    // Canonical Orca SOL/USDC Whirlpool (prevents quote pools like MONERO/SOL from hijacking SOL chart)
    poolAddress: 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE',
    decimals: 9,
    coingeckoId: 'solana',
  },
  {
    id: 'jup_usdc',
    category: 'crypto',
    label: 'JUP / USDC',
    symbol: 'JUP',
    name: 'Jupiter',
    mint: SOLANA_KNOWN_MINTS.JUP,
    decimals: 6,
    coingeckoId: 'jupiter-exchange-solana',
  },
  {
    id: 'bonk_usdc',
    category: 'crypto',
    label: 'BONK / USDC',
    symbol: 'BONK',
    name: 'Bonk',
    mint: SOLANA_KNOWN_MINTS.BONK,
    decimals: 5,
    coingeckoId: 'bonk',
  },
  {
    id: 'wif_usdc',
    category: 'crypto',
    label: 'WIF / USDC',
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: SOLANA_KNOWN_MINTS.WIF,
    decimals: 6,
    coingeckoId: 'dogwifcoin',
  },
  {
    id: 'jto_usdc',
    category: 'crypto',
    label: 'JTO / USDC',
    symbol: 'JTO',
    name: 'Jito',
    mint: SOLANA_KNOWN_MINTS.JTO,
    decimals: 9,
    coingeckoId: 'jito-governance-token',
  },
];

const XSTOCK_PRESET_PAIRS: readonly SolanaPresetPairSpec[] = SOLANA_XSTOCKS_TOKENS.map((item) => ({
  id: item.id,
  category: 'xstocks',
  label: `${item.symbol} / USDC`,
  symbol: item.symbol,
  name: item.name,
  mint: item.mint,
  poolAddress: item.poolAddress,
  decimals: item.decimals,
  xstock: item,
}));

const ALL_SOLANA_PRESETS: readonly SolanaPresetPairSpec[] = [
  ...CRYPTO_PRESET_PAIRS,
  ...XSTOCK_PRESET_PAIRS,
];

interface CustomSolanaTokenSpec {
  mint: string;
  poolAddress?: string | null;
  symbol: string;
  name: string;
  decimals: number;
}

interface CandleDatum {
  index: number;
  label: string;
  timestampMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface DexSwapReceipt {
  txHash?: string;
  nearAmount?: number;
  solAmount?: number;
  respiteAmount: number;
}

export interface JupiterQuoteSummary {
  inputMint: string;
  outputMint: string;
  inAmountRaw: string;
  outAmountRaw: string;
  outAmountUi: number;
  priceImpactPct: number | null;
  routeLabel: string;
  source: 'jupiter' | 'coingecko_est';
  rawQuote?: unknown;
}

export interface DexMarketplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletConnected: boolean;
  playerNearAccount: string;
  nearTestnetBalance: number;
  respiteBalance: number;
  marketState?: MerchantAgentMarketState;
  ownedItemIds?: string[];
  caughtFishBucket?: CaughtFishItem[];
  fishMarketListings?: FishNftMarketplaceListing[];
  fishSalesStats?: FishNftMarketSalesStats | null;
  onConnectWallet: () => void;
  onSwapNearAndRespite: (
    direction: 'near_to_respite' | 'respite_to_near',
    inputAmount: number,
  ) => Promise<DexSwapReceipt | null>;
  onBuyMerchantItem?: (
    item: MerchantCatalogItem,
    exactPricePaid: number,
  ) => Promise<{ ok: boolean; txHash?: string }>;
  onMintFishAsNft?: (fish: CaughtFishItem) => Promise<boolean>;
  onListFishNftOnMarket?: (fish: CaughtFishItem, priceRespite: number) => Promise<boolean>;
  onBuyFishNftFromMarket?: (
    listing: FishNftMarketplaceListing,
    paymentOptions?: MarketplacePayOptions,
  ) => Promise<boolean>;
  onRefreshMarket?: () => void;
  initialTokenMint?: string | null;
  initialPoolAddress?: string | null;
  solBalance?: number;
  usdcBalance?: number;
  playerDisplayName?: string;
  walletSource?: SolanaWalletSource | null;
  onExecuteSolanaSwap?: (params: {
    inputMint: string;
    outputMint: string;
    inputAmount: number;
    side: 'buy' | 'sell';
    symbol: string;
    quote: JupiterQuoteSummary;
  }) => Promise<{ ok: boolean; txSignature?: string; error?: string }>;
  onJupiterPluginSuccess?: (txid: string, symbol: string) => void;
  initialTopTab?: DexTopTab | null;
  initialMarketplaceSection?: CerriaMarketplaceSectionId | null;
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
}

const TIMEFRAME_TO_COINGECKO: Record<
  DexTimeframeId,
  { timeframe: CoinGeckoOhlcvTimeframe; aggregate: number; limit: number }
> = {
  '5m': { timeframe: 'minute', aggregate: 5, limit: 48 },
  '15m': { timeframe: 'minute', aggregate: 15, limit: 48 },
  '1H': { timeframe: 'hour', aggregate: 1, limit: 48 },
  '1D': { timeframe: 'day', aggregate: 1, limit: 48 },
  All: { timeframe: 'day', aggregate: 1, limit: 90 },
};

function shortenWalletLabel(account: string): string {
  const clean = (account || '').trim();
  if (!clean) return 'Guest';
  if (isValidSolanaAddress(clean)) return formatShortSolanaAddress(clean, 5, 5);
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 6)}…${clean.slice(-5)}`;
}

function formatPriceUsd(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  if (val >= 1000) return `$${val.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (!Number.isFinite(val) || val <= 0) return '—';
  if (val >= 10) return `$${val.toFixed(2)}`;
  if (val >= 1) return `$${val.toFixed(3)}`;
  if (val >= 0.01) return `$${val.toFixed(4)}`;
  if (val >= 0.0001) return `$${val.toFixed(6)}`;
  return `$${val.toExponential(2)}`;
}

function formatCompactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toFixed(0);
}

function formatCandleLabel(timestampMs: number, timeframe: DexTimeframeId): string {
  const d = new Date(timestampMs);
  if (timeframe === '1D' || timeframe === 'All') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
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

function SafetyBulletIcon({ level }: { level: TokenSafetyBullet['level'] }) {
  if (level === 'good') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  if (level === 'danger') {
    return <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  if (level === 'caution') {
    return <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  return <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />;
}

export const DexMarketplaceModal: React.FC<DexMarketplaceModalProps> = ({
  isOpen,
  onClose,
  walletConnected,
  playerNearAccount,
  nearTestnetBalance,
  respiteBalance,
  caughtFishBucket = [],
  fishMarketListings = [],
  fishSalesStats = null,
  onConnectWallet,
  onSwapNearAndRespite,
  onMintFishAsNft,
  onListFishNftOnMarket,
  onBuyFishNftFromMarket,
  onRefreshMarket,
  onJupiterPluginSuccess,
  initialTokenMint,
  initialPoolAddress,
  solBalance,
  usdcBalance = 0,
  playerDisplayName = 'Collector',
  walletSource = null,
  initialTopTab = null,
  initialMarketplaceSection = null,
  hasVerifiedPassport = false,
  passportRecord = null,
  passportAvatarUrl,
  passportNetWorthUsd = 0,
  collectionPassListings = [],
  onListCollectionPass,
  onBuyCollectionPass,
  onUnlistCollectionPass,
  onOpenCollectionPassMintModal,
}) => {
  const effectiveSolBalance = solBalance ?? nearTestnetBalance;
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';
  const isDevnetCluster = SOLANA_CONFIG.cluster === 'devnet';

  const [topTab, setTopTab] = useState<DexTopTab>(() =>
    initialTopTab ? initialTopTab : 'trade',
  );
  const [marketplaceSection, setMarketplaceSection] = useState<CerriaMarketplaceSectionId>(
    initialMarketplaceSection ?? 'city_token',
  );
  const [bottomTab, setBottomTab] = useState<DexBottomTab>('swaps');
  const [inspectedWallet, setInspectedWallet] = useState<{
    address: string;
    label?: string;
  } | null>(null);
  const [walletTabInspectAddress, setWalletTabInspectAddress] = useState<string | null>(null);
  const [assetCategory, setAssetCategory] = useState<AssetCategoryId>('xstocks');
  const [activePair, setActivePair] = useState<DexPresetPairId>('tslax_usdc');
  const [timeframe, setTimeframe] = useState<DexTimeframeId>('1H');

  const [customToken, setCustomToken] = useState<CustomSolanaTokenSpec | null>(null);
  const [pairSearchInput, setPairSearchInput] = useState<string>('');
  const [pairSearchResults, setPairSearchResults] = useState<CoinGeckoPoolSummary[]>([]);
  const [pairSearchBusy, setPairSearchBusy] = useState<boolean>(false);
  const [pairSearchError, setPairSearchError] = useState<string | null>(null);

  // Live CoinGecko Market Data
  const [solUsdPrice, setSolUsdPrice] = useState<number | null>(null);
  const [ecosystemMarkets, setEcosystemMarkets] = useState<CoinGeckoMarketToken[]>([]);
  const [xstockPricesByMint, setXstockPricesByMint] = useState<
    Record<string, CoinGeckoTokenPriceEntry>
  >({});
  const [xstockMultiByMint, setXstockMultiByMint] = useState<
    Record<string, CoinGeckoMultiTokenItem>
  >({});
  const [trendingPools, setTrendingPools] = useState<CoinGeckoPoolSummary[]>([]);

  // Active Solana Token Chart + Full Safety Check + Live Pool Swaps
  const [liveCandles, setLiveCandles] = useState<CandleDatum[]>([]);
  const [chartViewMode, setChartViewMode] = useState<'candles' | 'geckoterminal'>('candles');
  const [chartVisibleCount, setChartVisibleCount] = useState<number>(48);
  const [chartPanOffset, setChartPanOffset] = useState<number>(0);
  const chartDragRef = useRef<{ startX: number; startOffset: number } | null>(null);
  const [ohlcvLoading, setOhlcvLoading] = useState<boolean>(false);
  const [ohlcvError, setOhlcvError] = useState<string | null>(null);
  const [ohlcvPoolAddress, setOhlcvPoolAddress] = useState<string | null>(null);
  const [ohlcvStale, setOhlcvStale] = useState<boolean>(false);

  const [activeTokenCheck, setActiveTokenCheck] = useState<CoinGeckoFullTokenCheck | null>(null);
  const [tokenCheckLoading, setTokenCheckLoading] = useState<boolean>(false);
  const [livePoolTrades, setLivePoolTrades] = useState<CoinGeckoPoolTrade[]>([]);
  const [liveBuyPressurePct, setLiveBuyPressurePct] = useState<number | null>(null);
  const [tradesLoading, setTradesLoading] = useState<boolean>(false);

  // Refresh & feedback states
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState<boolean>(false);
  const [copiedMint, setCopiedMint] = useState<boolean>(false);
  const [jupiterFeedback, setJupiterFeedback] = useState<{
    ok: boolean;
    text: string;
    txSig?: string;
  } | null>(null);

  const [rawCityTx, setRawCityTx] = useState<DbMarketTransactionRow[]>([]);

  // Interactive chart hover state
  const [hoveredCandleIdx, setHoveredCandleIdx] = useState<number | null>(null);
  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  const selectSolanaMint = useCallback(
    (mint: string, pool?: string | null, symbolHint?: string | null) => {
      const clean = mint.trim();
      if (!isValidSolanaMintAddress(clean)) return;
      const preset = ALL_SOLANA_PRESETS.find((p) => p.mint === clean);
      if (preset) {
        setActivePair(preset.id);
        setAssetCategory(preset.category);
      } else {
        setCustomToken({
          mint: clean,
          poolAddress: pool ?? null,
          symbol: (symbolHint || formatShortSolanaAddress(clean, 3, 3)).toUpperCase(),
          name: symbolHint || 'Solana SPL Token',
          decimals: 6,
        });
        setActivePair('custom_solana');
        setAssetCategory(getVerifiedXStockMeta(clean) ? 'xstocks' : 'crypto');
      }
      setTopTab('trade');
      setHoveredCandleIdx(null);
      setPairSearchResults([]);
      setPairSearchError(null);
    },
    [],
  );

  // Sync external initialTokenMint / initialTopTab props & custom events
  useEffect(() => {
    if (!isOpen) return;
    if (initialTopTab) {
      setTopTab(initialTopTab);
    }
    if (initialMarketplaceSection) {
      setMarketplaceSection(initialMarketplaceSection);
    }
    if (initialTokenMint && isValidSolanaMintAddress(initialTokenMint)) {
      selectSolanaMint(initialTokenMint, initialPoolAddress);
    }
  }, [isOpen, initialTopTab, initialMarketplaceSection, initialTokenMint, initialPoolAddress, selectSolanaMint]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenDexToken = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mint?: string; pool?: string | null; symbol?: string }>)
        .detail;
      if (detail?.mint && isValidSolanaMintAddress(detail.mint)) {
        selectSolanaMint(detail.mint, detail.pool, detail.symbol);
      }
    };
    const onOpenMarketplaceTab = (ev: Event) => {
      const detail = (ev as CustomEvent<{ section?: CerriaMarketplaceSectionId }>).detail;
      setTopTab('marketplace');
      if (detail?.section) {
        setMarketplaceSection(detail.section);
      }
    };
    window.addEventListener('cerria-open-dex-token', onOpenDexToken);
    window.addEventListener('cerria-open-marketplace', onOpenMarketplaceTab);
    return () => {
      window.removeEventListener('cerria-open-dex-token', onOpenDexToken);
      window.removeEventListener('cerria-open-marketplace', onOpenMarketplaceTab);
    };
  }, [selectSolanaMint]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        soundEngine.playUiClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeSolanaSpec = useMemo(() => {
    if (activePair === 'custom_solana') {
      if (!customToken) return null;
      const xstock = getVerifiedXStockMeta(customToken.mint);
      return {
        mint: customToken.mint,
        poolAddress: customToken.poolAddress ?? xstock?.poolAddress ?? null,
        symbol:
          activeTokenCheck?.address === customToken.mint
            ? activeTokenCheck.symbol
            : customToken.symbol,
        name:
          activeTokenCheck?.address === customToken.mint ? activeTokenCheck.name : customToken.name,
        decimals:
          activeTokenCheck?.address === customToken.mint && activeTokenCheck.decimals !== null
            ? activeTokenCheck.decimals
            : customToken.decimals,
        coingeckoId: activeTokenCheck?.coingeckoCoinId ?? null,
        xstock,
      };
    }
    const preset = ALL_SOLANA_PRESETS.find((p) => p.id === activePair);
    if (!preset) return null;
    return {
      mint: preset.mint,
      poolAddress: preset.poolAddress ?? null,
      symbol: preset.symbol,
      name: preset.name,
      decimals: preset.decimals,
      coingeckoId: preset.coingeckoId ?? null,
      xstock: preset.xstock ?? null,
    };
  }, [activePair, customToken, activeTokenCheck]);

  // Fetch Solana ecosystem markets + verified xStocks live batch prices + safe trending pools
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    fetchSolanaEcosystemMarkets()
      .then((rows) => {
        if (cancelled) return;
        setEcosystemMarkets(rows);
        const solRow = rows.find((r) => r.id === 'solana');
        if (solRow && Number.isFinite(solRow.current_price)) {
          setSolUsdPrice(solRow.current_price);
        }
      })
      .catch(() => {
        // Silent fallback on rate limit
      });

    fetchSolanaTokenPrices(SOLANA_XSTOCKS_TOKENS.map((t) => t.mint))
      .then((priceMap) => {
        if (!cancelled) setXstockPricesByMint(priceMap);
      })
      .catch(() => {
        // Silent fallback on rate limit
      });

    fetchSolanaTokensMulti(SOLANA_XSTOCKS_TOKENS.map((t) => t.mint))
      .then((multiMap) => {
        if (!cancelled) setXstockMultiByMint(multiMap);
      })
      .catch(() => {
        // Silent fallback on rate limit
      });

    fetchSolanaTrendingPools({ duration: '24h' })
      .then((pools) => {
        if (!cancelled) setTrendingPools(filterSafeTrendingPools(pools).slice(0, 6));
      })
      .catch(() => {
        // Silent fallback
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, refreshNonce]);

  // Fetch REAL CoinGecko Onchain OHLCV + Full Token Safety Check + Live Pool Swaps
  useEffect(() => {
    if (!isOpen || !activeSolanaSpec) return;
    let cancelled = false;

    const tfCfg = TIMEFRAME_TO_COINGECKO[timeframe];
    setOhlcvLoading(true);
    setOhlcvError(null);
    setTokenCheckLoading(true);
    setTradesLoading(true);

    const tokenCheckPromise = fetchSolanaTokenCheck(activeSolanaSpec.mint).catch(() => null);
    const ohlcvPromise = fetchSolanaOhlcv({
      address: activeSolanaSpec.mint,
      pool: activeSolanaSpec.poolAddress ?? undefined,
      timeframe: tfCfg.timeframe,
      aggregate: tfCfg.aggregate,
      limit: Math.max(tfCfg.limit, 120),
    });

    void Promise.all([tokenCheckPromise, ohlcvPromise])
      .then(async ([checkDetail, ohlcvRes]) => {
        if (cancelled) return;
        if (checkDetail) {
          setActiveTokenCheck(checkDetail);
        }
        setTokenCheckLoading(false);

        const mappedCandles: CandleDatum[] = ohlcvRes.candles.map((c, idx) => {
          const tsMs = c.timestamp < 1e12 ? c.timestamp * 1000 : c.timestamp;
          return {
            index: idx,
            label: formatCandleLabel(tsMs, timeframe),
            timestampMs: tsMs,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
          };
        });

        setLiveCandles(mappedCandles);
        setChartPanOffset(0);
        setChartVisibleCount(Math.min(Math.max(24, mappedCandles.length), 48));
        setOhlcvPoolAddress(ohlcvRes.poolAddress ?? checkDetail?.topPoolAddress ?? null);
        setOhlcvStale(ohlcvRes.stale);
        setOhlcvLoading(false);

        const poolForTrades =
          ohlcvRes.poolAddress ?? checkDetail?.topPoolAddress ?? activeSolanaSpec.poolAddress;
        try {
          const tradesRes = await fetchSolanaPoolTrades(
            poolForTrades || activeSolanaSpec.mint,
            { isTokenAddress: !poolForTrades },
          );
          if (!cancelled) {
            setLivePoolTrades(tradesRes.trades);
            setLiveBuyPressurePct(tradesRes.buyPressurePct);
          }
        } catch {
          if (!cancelled) {
            setLivePoolTrades([]);
            setLiveBuyPressurePct(null);
          }
        } finally {
          if (!cancelled) setTradesLoading(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLiveCandles([]);
        setLivePoolTrades([]);
        setLiveBuyPressurePct(null);
        setOhlcvError(
          err instanceof Error
            ? err.message
            : 'Unable to load live CoinGecko OHLCV chart right now.',
        );
        setOhlcvLoading(false);
        setTokenCheckLoading(false);
        setTradesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeSolanaSpec?.mint, activeSolanaSpec?.poolAddress, timeframe, refreshNonce]);

  // Subscribe to city RESPITE & marketplace activity when viewing Cerria Marketplace
  useEffect(() => {
    if (!isOpen || topTab !== 'marketplace') return;
    let active = true;
    const unsub = subscribeToMarketTransactions((rows) => {
      if (active) {
        setRawCityTx(rows);
      }
    });
    void fetchMarketTransactionsFromSupabase(playerNearAccount || null, 25).then((rows) => {
      if (!active) return;
      setRawCityTx(rows);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen, topTab, playerNearAccount, refreshNonce]);

  const effectiveSolUsd = solUsdPrice ?? DEFAULT_FALLBACK_SOL_USD;

  const matchedPoolMeta = useMemo(() => {
    if (!activeSolanaSpec) return null;
    const pools = activeTokenCheck?.topPools ?? [];
    if (activeSolanaSpec.poolAddress) {
      const exact = pools.find((p) => p.address === activeSolanaSpec.poolAddress);
      if (exact) return exact;
    }
    return (
      pools.find(
        (p) =>
          p.baseTokenAddress === activeSolanaSpec.mint &&
          p.quoteTokenAddress === SOLANA_KNOWN_MINTS.USDC_MAINNET,
      ) ??
      pools.find((p) => p.baseTokenAddress === activeSolanaSpec.mint) ??
      pools[0] ??
      null
    );
  }, [activeSolanaSpec, activeTokenCheck]);

  const activeSafety = useMemo(() => {
    if (!activeTokenCheck || activeTokenCheck.address !== activeSolanaSpec?.mint) return null;
    const adjusted: CoinGeckoFullTokenCheck = {
      ...activeTokenCheck,
      reserveUsd: activeSolanaSpec?.poolAddress
        ? (matchedPoolMeta?.reserveUsd ?? activeTokenCheck.reserveUsd)
        : (activeTokenCheck.reserveUsd ?? matchedPoolMeta?.reserveUsd ?? null),
      volume24hUsd: activeSolanaSpec?.poolAddress
        ? (matchedPoolMeta?.volume24hUsd ?? activeTokenCheck.volume24hUsd)
        : (activeTokenCheck.volume24hUsd ?? matchedPoolMeta?.volume24hUsd ?? null),
    };
    return evaluateFullTokenCheckSafety(adjusted);
  }, [activeTokenCheck, activeSolanaSpec, matchedPoolMeta]);

  const candles = useMemo(() => {
    const total = liveCandles.length;
    if (total === 0) return [];
    const visibleCount = Math.max(12, Math.min(total, chartVisibleCount));
    const maxOffset = Math.max(0, total - visibleCount);
    const clampedOffset = Math.max(0, Math.min(maxOffset, chartPanOffset));
    const endIdx = total - clampedOffset;
    const startIdx = Math.max(0, endIdx - visibleCount);
    return liveCandles.slice(startIdx, endIdx).map((c, i) => ({ ...c, index: i }));
  }, [liveCandles, chartVisibleCount, chartPanOffset]);

  const canZoomIn = liveCandles.length > 14 && chartVisibleCount > 14;
  const canZoomOut = liveCandles.length > 14 && chartVisibleCount < liveCandles.length;
  const isChartZoomedOrPanned =
    chartPanOffset > 0 ||
    (liveCandles.length > 0 && chartVisibleCount !== Math.min(Math.max(24, liveCandles.length), 48));

  const adjustChartZoom = (direction: 'in' | 'out') => {
    const total = liveCandles.length;
    if (total <= 14) return;
    setChartVisibleCount((prev) => {
      const next =
        direction === 'in'
          ? Math.max(14, Math.round(prev * 0.72))
          : Math.min(total, Math.round(prev * 1.4));
      return next;
    });
    setHoveredCandleIdx(null);
  };

  const resetChartZoom = () => {
    setChartPanOffset(0);
    setChartVisibleCount(Math.min(Math.max(24, liveCandles.length), 48));
    setHoveredCandleIdx(null);
  };

  const chartStats = useMemo(() => {
    const first = candles[0];
    const last = candles[candles.length - 1];
    const highest =
      candles.length > 0 ? candles.reduce((m, c) => (c.high > m ? c.high : m), -Infinity) : 1;
    const lowest =
      candles.length > 0 ? candles.reduce((m, c) => (c.low < m ? c.low : m), Infinity) : 0;
    const maxVol =
      candles.length > 0 ? candles.reduce((m, c) => (c.volume > m ? c.volume : m), 1) : 1;

    const ecosystemRow = activeSolanaSpec?.coingeckoId
      ? ecosystemMarkets.find((m) => m.id === activeSolanaSpec.coingeckoId)
      : undefined;
    const xstockEntry = activeSolanaSpec ? xstockPricesByMint[activeSolanaSpec.mint] : undefined;

    const currentPrice =
      last?.close ??
      (activeTokenCheck && activeTokenCheck.address === activeSolanaSpec?.mint
        ? activeTokenCheck.priceUsd
        : null) ??
      xstockEntry?.priceUsd ??
      ecosystemRow?.current_price ??
      0;

    const candleChange =
      first && last && first.open > 0 ? ((last.close - first.open) / first.open) * 100 : 0;
    const pct24h =
      matchedPoolMeta?.priceChange24h ??
      (activeTokenCheck && activeTokenCheck.address === activeSolanaSpec?.mint
        ? activeTokenCheck.priceChange24h
        : null) ??
      xstockEntry?.priceChange24h ??
      ecosystemRow?.price_change_percentage_24h ??
      candleChange;
    const pct5m = matchedPoolMeta?.priceChange5m ?? candleChange * 0.25;
    const pct1h = matchedPoolMeta?.priceChange1h ?? candleChange * 0.55;

    return {
      currentPrice,
      highest,
      lowest,
      maxVol,
      pct24h,
      pct5m,
      pct1h,
    };
  }, [
    candles,
    activeSolanaSpec,
    activeTokenCheck,
    ecosystemMarkets,
    xstockPricesByMint,
    matchedPoolMeta,
  ]);

  const highCandle = useMemo(
    () =>
      candles.length > 0
        ? candles.reduce((best, c) => (c.high > best.high ? c : best), candles[0])
        : null,
    [candles],
  );
  const lowCandle = useMemo(
    () =>
      candles.length > 0
        ? candles.reduce((best, c) => (c.low < best.low ? c : best), candles[0])
        : null,
    [candles],
  );

  const isOverallPositive = chartStats.pct24h >= 0;
  const buyPct = liveBuyPressurePct ?? 50;

  // Chart SVG coordinates
  const svgW = 760;
  const svgH = 264;
  const padLeft = 10;
  const padRight = 76;
  const padTop = 14;
  const pricePlotH = 172;
  const volTop = padTop + pricePlotH + 14;
  const volPlotH = 42;
  const plotW = svgW - padLeft - padRight;

  const priceRangeRaw = Math.max(0.00000001, chartStats.highest - chartStats.lowest);
  const minPrice = Math.max(0, chartStats.lowest - priceRangeRaw * 0.08);
  const maxPrice = chartStats.highest + priceRangeRaw * 0.08;
  const priceSpan = Math.max(0.00000001, maxPrice - minPrice);

  const priceToY = (p: number) => padTop + (1 - (p - minPrice) / priceSpan) * pricePlotH;
  const stepX = plotW / Math.max(1, candles.length);
  const candleBodyW = Math.max(4, Math.min(13, stepX * 0.62));
  const currentPriceY = Math.min(
    padTop + pricePlotH,
    Math.max(padTop, priceToY(chartStats.currentPrice)),
  );

  // Mini sparkline
  const sparkW = 84;
  const sparkH = 22;
  const sparkLinePath = useMemo(() => {
    if (candles.length < 2) return '';
    return candles
      .map((c, idx) => {
        const x = (idx / Math.max(1, candles.length - 1)) * sparkW;
        const y = sparkH - 2 - ((c.close - minPrice) / priceSpan) * (sparkH - 4);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [candles, minPrice, priceSpan]);

  const inspectedCandle =
    hoveredCandleIdx !== null && candles[hoveredCandleIdx]
      ? candles[hoveredCandleIdx]
      : candles[candles.length - 1] ?? null;
  const isInspectedBull = inspectedCandle ? inspectedCandle.close >= inspectedCandle.open : true;

  const activeAddressForCopy = activeSolanaSpec?.mint ?? SOLANA_KNOWN_MINTS.WSOL;

  const handleCopyMint = () => {
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(activeAddressForCopy);
      setCopiedMint(true);
      window.setTimeout(() => setCopiedMint(false), 1600);
    }
  };

  const handleTriggerRefresh = () => {
    soundEngine.playUiClick();
    setIsRefreshingFeed(true);
    setRefreshNonce((n) => n + 1);
    onRefreshMarket?.();
    window.setTimeout(() => setIsRefreshingFeed(false), 650);
  };

  const handlePairSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pairSearchInput.trim();
    if (!trimmed) return;
    const normalizedQuery = trimmed.toLowerCase();
    soundEngine.playUiClick();

    if (isValidSolanaMintAddress(trimmed)) {
      selectSolanaMint(trimmed);
      setPairSearchInput('');
      return;
    }

    const localMatch = ALL_SOLANA_PRESETS.find(
      (p) =>
        p.symbol.toLowerCase() === normalizedQuery ||
        p.name.toLowerCase() === normalizedQuery,
    );
    if (localMatch) {
      selectSolanaMint(localMatch.mint, localMatch.poolAddress, localMatch.symbol);
      setPairSearchInput('');
      return;
    }

    setPairSearchBusy(true);
    setPairSearchError(null);
    try {
      const results = await searchSolanaPools(trimmed);
      const filtered = results.filter((p) => p.baseTokenAddress);
      if (filtered.length === 0) {
        setPairSearchResults([]);
        setPairSearchError(`No Solana pools found for "${trimmed}". Try pasting the mint address.`);
      } else if (filtered.length === 1 && filtered[0].baseTokenAddress) {
        selectSolanaMint(
          filtered[0].baseTokenAddress,
          filtered[0].address,
          filtered[0].baseTokenSymbol || filtered[0].name,
        );
        setPairSearchInput('');
      } else {
        setPairSearchResults(filtered.slice(0, 5));
      }
    } catch (err) {
      setPairSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setPairSearchBusy(false);
    }
  };

  const handleChartPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!chartSvgRef.current || candles.length === 0) return;
    const rect = chartSvgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    if (chartDragRef.current) {
      const dxPx = e.clientX - chartDragRef.current.startX;
      const pxPerCandle = Math.max(4, (rect.width * (plotW / svgW)) / Math.max(1, candles.length));
      const deltaCandles = Math.round(dxPx / pxPerCandle);
      const maxOffset = Math.max(0, liveCandles.length - Math.min(liveCandles.length, chartVisibleCount));
      setChartPanOffset(Math.max(0, Math.min(maxOffset, chartDragRef.current.startOffset + deltaCandles)));
      return;
    }
    const xSvg = ((e.clientX - rect.left) / rect.width) * svgW;
    const idx = Math.floor((xSvg - padLeft) / stepX);
    if (idx >= 0 && idx < candles.length) {
      setHoveredCandleIdx(idx);
    } else {
      setHoveredCandleIdx(null);
    }
  };

  const handleChartWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (liveCandles.length <= 14) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      adjustChartZoom('in');
    } else if (e.deltaY > 0) {
      adjustChartZoom('out');
    }
  };

  if (!isOpen) return null;

  const visibleCategoryPairs =
    assetCategory === 'xstocks' ? XSTOCK_PRESET_PAIRS : CRYPTO_PRESET_PAIRS;

  const volume24hDisplay = activeSolanaSpec?.poolAddress
    ? (matchedPoolMeta?.volume24hUsd ?? activeTokenCheck?.volume24hUsd)
    : (activeTokenCheck?.volume24hUsd ?? matchedPoolMeta?.volume24hUsd);

  const liquidityDisplay = activeSolanaSpec?.poolAddress
    ? (matchedPoolMeta?.reserveUsd ?? activeTokenCheck?.reserveUsd)
    : (activeTokenCheck?.reserveUsd ?? matchedPoolMeta?.reserveUsd);

  const activePairTitle = activeSolanaSpec
    ? `${activeSolanaSpec.symbol} / USDC`
    : 'SOL / USDC';

  const renderLiveSwapsTable = () => {

    const maxVol = Math.max(1, ...livePoolTrades.map((t) => t.volumeUsd ?? 0));
    return (
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-indigo-300/10 text-[11px] font-medium text-[#8c92b8]">
              <th className="py-2.5 pr-3 font-medium">Time</th>
              <th className="py-2.5 px-3 font-medium">Side</th>
              <th className="py-2.5 px-3 font-medium">Price (USD)</th>
              <th className="py-2.5 px-3 font-medium">Size (USD)</th>
              <th className="py-2.5 px-3 font-medium">Trader (PnL)</th>
              <th className="py-2.5 pl-3 text-right font-medium">Solscan Tx</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-300/8">
            {tradesLoading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs text-[#8c92b8]">
                  Loading live Solana swaps from CoinGecko Onchain...
                </td>
              </tr>
            ) : livePoolTrades.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs text-[#8c92b8]">
                  No recent swaps returned for this pool right now. Click Refresh to check again.
                </td>
              </tr>
            ) : (
              livePoolTrades.slice(0, 20).map((trade) => {
                const isBuy = trade.kind === 'buy';
                const volUsd = trade.volumeUsd ?? 0;
                const depthPct = Math.min(100, Math.max(8, Math.round((volUsd / maxVol) * 100)));
                return (
                  <tr key={trade.id} className="hover:bg-indigo-400/[0.06] transition-colors">
                    <td className="py-2.5 pr-3 text-[#8c92b8] whitespace-nowrap">
                      {trade.blockTimestamp ? formatRelativeTime(trade.blockTimestamp) : 'recent'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                        isBuy ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isBuy ? 'Buy' : 'Sell'}
                    </td>
                    <td className="py-2.5 px-3 text-white whitespace-nowrap">
                      {trade.priceUsd !== null ? formatPriceUsd(trade.priceUsd) : '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="relative inline-flex items-center px-2 py-0.5 rounded min-w-[84px] overflow-hidden">
                        <div
                          className={`absolute inset-y-0 left-0 ${
                            isBuy ? 'bg-emerald-500/18' : 'bg-rose-500/18'
                          }`}
                          style={{ width: `${depthPct}%` }}
                        />
                        <span
                          className={`relative z-10 font-semibold ${
                            isBuy ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {formatCompactUsd(volUsd)}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {trade.txFromAddress && isValidSolanaAddress(trade.txFromAddress) ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setInspectedWallet({
                              address: trade.txFromAddress!,
                              label: `Live Swap Trader (${isBuy ? 'Buyer' : 'Seller'})`,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-400/25 hover:border-[#67e8f9]/50 font-mono text-[11px] text-[#c7cbef] hover:text-[#67e8f9] transition-colors cursor-pointer"
                          title={`Inspect wallet PnL & holdings via CoinGecko API: ${trade.txFromAddress}`}
                        >
                          <span>{formatShortSolanaAddress(trade.txFromAddress, 4, 4)}</span>
                          <span className="text-[9px] font-sans font-semibold uppercase text-[#67e8f9]">
                            PnL
                          </span>
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#8c92b8]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap font-mono text-[11px] text-[#8c92b8]">
                      {trade.txHash ? (
                        <a
                          href={getSolscanTxUrl(trade.txHash, 'mainnet-beta')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-[#67e8f9] transition-colors"
                          title={`View on Solscan: ${trade.txHash}`}
                        >
                          <span>{formatShortSolanaAddress(trade.txHash, 4, 4)}</span>
                          <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />
                        </a>
                      ) : (
                        <span>
                          {trade.txFromAddress ? formatShortSolanaAddress(trade.txFromAddress) : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  };

  const renderPreSwapSafetyPanel = () => {
    if (!activeSolanaSpec) {
      return (
        <div className="py-8 text-center text-xs text-[#8c92b8]">
          Select any Solana crypto token or xStock pair above to run a plain-English CoinGecko
          pre-swap safety check.
        </div>
      );
    }

    if (tokenCheckLoading && !activeSafety) {
      return (
        <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#8c92b8]">
          <Loader2 className="w-5 h-5 text-[#8b7eff] animate-spin" aria-hidden="true" />
          <span>Checking liquidity, creator controls, and holder spread on CoinGecko...</span>
        </div>
      );
    }

    if (!activeSafety || !activeTokenCheck) {
      return (
        <div className="py-8 text-center text-xs text-[#8c92b8]">
          Safety data could not be loaded for this mint right now. Click Refresh to try again.
        </div>
      );
    }

    const toneCls =
      activeSafety.tone === 'emerald'
        ? 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30'
        : activeSafety.tone === 'amber'
          ? 'text-amber-200 bg-amber-500/12 border-amber-400/30'
          : 'text-rose-200 bg-rose-500/12 border-rose-400/30';

    return (
      <div className="space-y-4">
        {/* Verdict Summary */}
        <div className={`p-3.5 rounded-xl border ${toneCls} flex flex-wrap items-start justify-between gap-3`}>
          <div className="space-y-1 max-w-xl">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{activeSafety.verdict}</span>
              <span className="text-xs font-mono opacity-80 tabular-nums">
                · Score {activeSafety.score}/100
              </span>
            </div>
            <p className="text-xs text-[#dfe3ff] leading-relaxed">{activeSafety.summary}</p>
          </div>

          {activeSolanaSpec.xstock && (
            <div className="text-right text-xs text-[#dfe3ff] space-y-0.5 shrink-0">
              <div className="font-semibold text-[#67e8f9]">Verified Tokenized Stock (RWA)</div>
              <div className="text-[11px] text-[#c7cbef]">
                Issuer: {activeSolanaSpec.xstock.issuer} · Tracks {activeSolanaSpec.xstock.referenceAsset}
              </div>
            </div>
          )}
        </div>

        {/* 4 Key Signals Grid (Clean single-level hairline cells) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
            <div className="text-[11px] text-[#8c92b8]">Market Depth</div>
            <div className="text-xs font-semibold text-white mt-1 truncate">
              {activeSafety.pills.liquidity}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
            <div className="text-[11px] text-[#8c92b8]">Token Controls</div>
            <div className="text-xs font-semibold text-white mt-1 truncate">
              {activeSafety.pills.safety}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
            <div className="text-[11px] text-[#8c92b8]">Holders</div>
            <div className="text-xs font-semibold text-white mt-1 truncate">
              {activeSafety.pills.holders}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
            <div className="text-[11px] text-[#8c92b8]">24h Activity</div>
            <div className="text-xs font-semibold text-white mt-1 truncate">
              {activeSafety.pills.activity}
            </div>
          </div>
        </div>

        {/* Plain-English Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeSafety.bullets.map((bullet) => (
            <div
              key={bullet.id}
              className="p-3 rounded-xl bg-[#15172e] border border-indigo-300/10 flex items-start gap-2.5"
            >
              <SafetyBulletIcon level={bullet.level} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">{bullet.label}</div>
                <p className="text-[11.5px] text-[#8c92b8] leading-relaxed mt-0.5">
                  {bullet.detail}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Interactive Top Holders — Smart Money PnL Inspector */}
        {activeTokenCheck.topHolders.length > 0 && (
          <div className="rounded-xl bg-[#15172e] border border-indigo-300/12 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white flex items-center gap-2">
                <span>Top Token Holders</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/12 text-[#67e8f9] border border-cyan-400/25">
                  Smart Money Inspector
                </span>
              </div>
              <span className="text-[11px] text-[#8c92b8]">
                Click any holder to check Mainnet PnL & DEX trades via CoinGecko Wallet API
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeTokenCheck.topHolders.slice(0, 8).map((holder) => {
                const validAddr = isValidSolanaAddress(holder.address);
                return (
                  <button
                    key={`${holder.rank}-${holder.address}`}
                    type="button"
                    disabled={!validAddr}
                    onClick={() => {
                      if (!validAddr) return;
                      soundEngine.playUiClick();
                      setInspectedWallet({
                        address: holder.address,
                        label: `Top Holder #${holder.rank}${
                          holder.percentage !== null ? ` (${holder.percentage.toFixed(2)}%)` : ''
                        }`,
                      });
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#1b1e3b] hover:bg-[#232752] border border-indigo-300/12 hover:border-[#67e8f9]/45 transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono text-[10px] text-[#8c92b8]">#{holder.rank}</span>
                        <span className="font-mono font-semibold text-white truncate">
                          {holder.label || formatShortSolanaAddress(holder.address, 4, 4)}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-[#8c92b8]">
                        {holder.percentage !== null ? `${holder.percentage.toFixed(2)}% supply` : 'Holder'}
                        {holder.valueUsd !== null ? ` · ${formatCompactUsd(holder.valueUsd)}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded bg-indigo-500/20 text-[10px] font-semibold text-[#67e8f9]">
                      Inspect PnL →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDiscoverSection = () => {
    const decisionBadge = (d: ScreenerDecision) =>
      d === 'BUY'
        ? 'bg-[#4bcc00]/16 text-[#5cce14] border-[#5cce14]/35'
        : d === 'WATCH'
          ? 'bg-[#f5b13d]/16 text-[#f5b13d] border-[#f5b13d]/35'
          : 'bg-[#f0616d]/16 text-[#f0616d] border-[#f0616d]/35';

    // Build live Trading Screener candidates (interleaving xStocks + Trending Solana pools)
    const stockCandidates = SOLANA_XSTOCKS_TOKENS.map((stock) => {
      const live = xstockPricesByMint[stock.mint];
      const multi = xstockMultiByMint[stock.mint];
      const evalRes = evaluateTokenSafety({
        reserveUsd: multi?.reserveUsd ?? null,
        volume24hUsd: multi?.volume24hUsd ?? null,
        fdvUsd: multi?.fdvUsd ?? null,
        priceChange24h: live?.priceChange24h ?? null,
        isHoneypot: false,
        isTokenizedStock: true,
      });
      return {
        key: `stock-${stock.mint}`,
        mint: stock.mint,
        poolAddress: multi?.topPoolAddress ?? stock.poolAddress,
        symbol: stock.symbol,
        name: stock.name,
        imageUrl: multi?.imageUrl ?? stock.logoUrl,
        isStock: true,
        priceUsd: live?.priceUsd ?? multi?.priceUsd ?? null,
        change24h: live?.priceChange24h ?? null,
        eval: evalRes,
      };
    });

    const poolCandidates = trendingPools
      .filter((p) => Boolean(p.baseTokenAddress))
      .slice(0, 6)
      .map((pool) => {
        const evalRes = evaluateTokenSafety({
          reserveUsd: pool.reserveUsd,
          volume24hUsd: pool.volume24hUsd,
          fdvUsd: pool.fdvUsd,
          priceChange24h: pool.priceChange24h,
          poolAgeDays: pool.poolAgeDays,
          isTokenizedStock: Boolean(getVerifiedXStockMeta(pool.baseTokenAddress || '')),
        });
        return {
          key: `pool-${pool.address}`,
          mint: pool.baseTokenAddress as string,
          poolAddress: pool.address,
          symbol: pool.baseTokenSymbol || pool.name,
          name: pool.baseTokenName || pool.name,
          imageUrl: pool.baseTokenImageUrl,
          isStock: Boolean(getVerifiedXStockMeta(pool.baseTokenAddress || '')),
          priceUsd: pool.priceUsd,
          change24h: pool.priceChange24h,
          eval: evalRes,
        };
      });

    const screenerRows = [...stockCandidates.slice(0, 4), ...poolCandidates.slice(0, 4)].sort(
      (a, b) => b.eval.score - a.eval.score,
    );
    const buyCount = screenerRows.filter((r) => r.eval.decision === 'BUY').length;
    const watchCount = screenerRows.filter((r) => r.eval.decision === 'WATCH').length;
    const avoidCount = screenerRows.filter((r) => r.eval.decision === 'AVOID').length;

    return (
    <div className="space-y-6">
      {/* Section 0: Trading Screener & Decision Log (Stock vs Token Rules) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Solana Screener &amp; Decision Log
            </h3>
            <p className="text-xs text-[#8c92b8] mt-0.5">
              Live 4-part scoring (Safety · Liquidity · Momentum · Holders) with dedicated Stock vs Token rules.
            </p>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold">
            <span className={`px-2 py-0.5 rounded border ${decisionBadge('BUY')}`}>
              {buyCount} BUY
            </span>
            <span className={`px-2 py-0.5 rounded border ${decisionBadge('WATCH')}`}>
              {watchCount} WATCH
            </span>
            <span className={`px-2 py-0.5 rounded border ${decisionBadge('AVOID')}`}>
              {avoidCount} AVOID
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 overflow-hidden divide-y divide-indigo-300/10">
          {screenerRows.map((row) => {
            const p = row.eval.parts;
            const totalW = 4;
            return (
              <div
                key={row.key}
                className="px-4 py-3 hover:bg-white/[0.03] transition-colors grid grid-cols-1 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1.6fr)_auto] items-center gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <TokenLogo
                    symbol={row.symbol}
                    mint={row.mint}
                    imageUrl={row.imageUrl}
                    size={32}
                    showSolanaVenn={row.isStock}
                    ringColor="#1a1c36"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{row.symbol}</span>
                      {row.isStock && (
                        <span className="text-[10px] font-mono text-[#c4b5fd]">Stock</span>
                      )}
                      {row.priceUsd !== null && (
                        <span className="text-[11px] font-mono text-[#8c92b8] tabular-nums">
                          {formatPriceUsd(row.priceUsd)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#8c92b8] truncate mt-0.5">
                      {row.eval.headline}
                    </div>
                  </div>
                </div>

                {/* Stacked 4-Part Score Bar */}
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-indigo-300/10 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${p.safety / totalW}%` }}
                      title={`Safety ${p.safety}`}
                    />
                    <div
                      className="h-full bg-[#67e8f9]"
                      style={{ width: `${p.liquidity / totalW}%` }}
                      title={`Liquidity ${p.liquidity}`}
                    />
                    <div
                      className="h-full bg-[#8b7eff]"
                      style={{ width: `${p.momentum / totalW}%` }}
                      title={`Momentum ${p.momentum}`}
                    />
                    <div
                      className="h-full bg-[#f5b13d]"
                      style={{ width: `${p.holders / totalW}%` }}
                      title={`Holders ${p.holders}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#8c92b8] tabular-nums">
                    <span>S {p.safety} · L {p.liquidity} · M {p.momentum} · H {p.holders}</span>
                    <span className="text-white font-semibold">{row.eval.score}/100</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded border text-[10.5px] font-mono font-bold ${decisionBadge(
                      row.eval.decision,
                    )}`}
                  >
                    {row.eval.decision}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      selectSolanaMint(row.mint, row.poolAddress, row.symbol);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#23264a] hover:bg-[#6e5dff] border border-indigo-300/15 text-[#eef0ff] text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    Trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 1: Verified Tokenized Stocks (xStocks) on Solana */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Tokenized U.S. Stocks on Solana (xStocks)
            </h3>
            <p className="text-xs text-[#8c92b8] mt-0.5">
              Verified Backed Finance SPL contracts — inspect live CoinGecko data and swap directly via Jupiter.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#8c92b8]">Verified Mint Match · 24/7 Solana Liquidity</span>
        </div>

        <div className="border border-indigo-300/12 rounded-2xl overflow-hidden bg-[#1a1c36]">
          <div className="hidden sm:grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 border-b border-indigo-300/10 text-[11px] font-mono text-[#8c92b8] tracking-wider">
            <span>XSTOCK ASSET</span>
            <span>PRICE</span>
            <span>24H</span>
            <span className="text-right">ACTION</span>
          </div>
          <div className="divide-y divide-indigo-300/10">
            {SOLANA_XSTOCKS_TOKENS.map((stock) => {
              const livePrice = xstockPricesByMint[stock.mint];
              const chg = livePrice?.priceChange24h ?? null;
              const up = (chg ?? 0) >= 0;
              const isSelected = activeSolanaSpec?.mint === stock.mint;
              return (
                <div
                  key={stock.mint}
                  className={`grid grid-cols-1 sm:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-center gap-3 px-4 py-3.5 transition-colors ${
                    isSelected ? 'bg-[#23264a]' : 'hover:bg-indigo-400/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TokenLogo
                      symbol={stock.symbol}
                      mint={stock.mint}
                      imageUrl={stock.logoUrl}
                      size={36}
                      showSolanaVenn
                      ringColor={isSelected ? '#23264a' : '#1a1c36'}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-sm font-semibold text-white">{stock.symbol}</span>
                        <span className="text-[10.5px] font-mono font-semibold text-[#c4b5fd]">
                          · {stock.category === 'Tokenized ETF' ? 'ETF' : 'Stock'} · {stock.issuer}
                        </span>
                      </div>
                      <div className="text-xs text-[#8c92b8] truncate mt-0.5">
                        {stock.name} · Tracks {stock.referenceAsset}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-white">
                    {livePrice?.priceUsd ? formatPriceUsd(livePrice.priceUsd) : 'Live on chart'}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      chg === null ? 'text-[#8c92b8]' : up ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {chg !== null ? `${up ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                  </div>
                  <div className="sm:text-right">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        selectSolanaMint(stock.mint, stock.poolAddress, stock.symbol);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <span>Chart &amp; Swap</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Solana Ecosystem Markets (CoinGecko Live) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Solana Ecosystem Spot Markets</h3>
        </div>

        <div className="rounded-2xl bg-[#1a1c36] border border-indigo-300/12 overflow-hidden">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="border-b border-indigo-300/10 text-[11px] font-mono text-[#8c92b8]">
                <th className="py-2.5 px-4 font-medium">TOKEN</th>
                <th className="py-2.5 px-3 font-medium">PRICE</th>
                <th className="py-2.5 px-3 font-medium">24H</th>
                <th className="py-2.5 px-3 font-medium hidden sm:table-cell">24H VOLUME</th>
                <th className="py-2.5 px-4 text-right font-medium">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-300/10">
              {CRYPTO_PRESET_PAIRS.map((pair) => {
                const m = ecosystemMarkets.find((row) => row.id === pair.coingeckoId);
                const chg = m?.price_change_percentage_24h ?? null;
                const up = (chg ?? 0) >= 0;
                return (
                  <tr key={pair.id} className="hover:bg-indigo-400/[0.06] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <TokenLogo
                          symbol={pair.symbol}
                          mint={pair.mint}
                          imageUrl={m?.image}
                          size={32}
                          showSolanaVenn={false}
                        />
                        <div>
                          <div className="font-semibold text-sm text-white">{pair.symbol}</div>
                          <div className="text-xs text-[#8c92b8]">{pair.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-white">
                      {m ? formatPriceUsd(m.current_price) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono font-semibold ${
                        chg === null ? 'text-[#8c92b8]' : up ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {chg !== null ? `${up ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-[#c7cbef] hidden sm:table-cell">
                      {m?.total_volume ? formatCompactUsd(m.total_volume) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          selectSolanaMint(pair.mint, pair.poolAddress, pair.symbol);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#23264a] hover:bg-[#6e5dff] border border-indigo-300/15 text-[#eef0ff] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Filtered Trending Long-Tail Solana Pools */}
      {trendingPools.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Trending Long-Tail Solana Pools
              </h3>
              <p className="text-xs text-[#8c92b8] mt-0.5">
                Spam-filtered high-activity DEX pools from CoinGecko Onchain — run safety checks before swapping.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {trendingPools.map((pool) => {
              const chg = pool.priceChange24h;
              const up = (chg ?? 0) >= 0;
              return (
                <button
                  key={pool.address}
                  type="button"
                  onClick={() => {
                    if (!pool.baseTokenAddress) return;
                    soundEngine.playUiClick();
                    selectSolanaMint(
                      pool.baseTokenAddress,
                      pool.address,
                      pool.baseTokenSymbol || pool.name,
                    );
                  }}
                  className="p-3.5 rounded-xl bg-[#1a1c36] hover:bg-[#222548] border border-indigo-300/12 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TokenLogo
                      symbol={pool.baseTokenSymbol || pool.name}
                      mint={pool.baseTokenAddress}
                      imageUrl={pool.baseTokenImageUrl}
                      size={32}
                      ringColor="#1a1c36"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{pool.name}</div>
                      <div className="text-[11px] font-mono text-[#8c92b8] mt-0.5 tabular-nums">
                        Liq {formatCompactUsd(pool.reserveUsd)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-semibold text-white">
                      {formatPriceUsd(pool.priceUsd)}
                    </div>
                    {typeof chg === 'number' && Number.isFinite(chg) && (
                      <div className={`text-[11px] font-semibold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {up ? '+' : ''}
                        {chg.toFixed(1)}%
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cerria Solana DEX & CoinGecko Terminal"
      data-dex-marketplace-modal="true"
      className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4 bg-[#070818]/75 backdrop-blur-sm pointer-events-auto select-none"
      onClick={() => {
        soundEngine.playUiClick();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1340px] h-[min(860px,95vh)] rounded-3xl bg-[#121324] border border-indigo-300/15 shadow-[0_28px_80px_rgba(6,7,22,0.82)] text-[#eef0ff] flex flex-col md:flex-row overflow-hidden"
      >
        {/* SLIM LEFT ICON RAIL (Midnight Ungu-Biru sidebar matching reference UI) */}
        <aside
          aria-label="DEX sidebar navigation"
          className="shrink-0 w-full md:w-[68px] px-3 py-2.5 md:px-0 md:py-4 bg-[#171931] border-b md:border-b-0 md:border-r border-indigo-300/12 flex md:flex-col items-center justify-between gap-3"
        >
          {/* Brand Emblem -> Cerria */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setTopTab('trade');
            }}
            title="Cerria DEX"
            data-dex-cerria-brand-btn="true"
            className="w-10 h-10 rounded-xl overflow-hidden border border-indigo-300/25 bg-[#202344] flex items-center justify-center shrink-0 hover:border-[#a59bff] transition-colors cursor-pointer"
          >
            <img
              src="/assets/aistudio/cerria_logo.webp"
              alt="Cerria"
              decoding="sync"
              width={40}
              height={40}
              className="w-full h-full object-cover"
            />
          </button>

          {/* Primary Vertical Icon Rail (4 Active App Views) */}
          <nav
            aria-label="DEX navigation"
            className="flex md:flex-col items-center gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'trade', label: 'Trade & Chart', short: 'Trade', icon: TrendingUp },
                { id: 'marketplace', label: 'Cerria Marketplace', short: 'Market', icon: Store },
                { id: 'discover', label: 'Screener & xStocks', short: 'Screener', icon: Compass },
                { id: 'wallet', label: 'Wallet & Portfolio', short: 'Wallet', icon: Wallet },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = topTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  data-dex-top-tab={item.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTopTab(item.id);
                  }}
                  className={`relative h-10 md:w-11 md:h-11 px-3 md:px-0 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#6e5dff]/24 text-white border border-[#8b7eff]/55 shadow-[0_6px_20px_rgba(110,93,255,0.28)]'
                      : 'text-[#8c92b8] hover:text-white hover:bg-indigo-300/[0.08] border border-transparent'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="hidden md:block absolute -left-[11px] top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#8b7eff]"
                    />
                  )}
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="md:hidden">{item.short}</span>
                </button>
              );
            })}
          </nav>

          {/* Bottom Rail Actions: Live Refresh */}
          <div className="hidden md:flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={handleTriggerRefresh}
              aria-label="Refresh CoinGecko market data"
              title="Refresh live CoinGecko data"
              className="w-10 h-10 rounded-xl bg-[#1f2242] hover:bg-[#2a2e58] border border-indigo-300/15 text-[#c7cbef] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshingFeed || ohlcvLoading ? 'animate-spin text-[#a59bff]' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </aside>

        {/* RIGHT MAIN SHELL */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* 1. CLEAN TOP WORKSPACE BAR (Large Page Title Left + Search & Actions Right) */}
          <header className="shrink-0 h-14 px-4 sm:px-5 border-b border-indigo-300/10 bg-[#121324] flex items-center justify-between gap-3">
            {/* Left: Enlarged Workspace Title */}
            <h1 className="text-base sm:text-xl font-bold tracking-tight text-white whitespace-nowrap truncate">
              {topTab === 'trade'
                ? 'Trade & Chart'
                : topTab === 'marketplace'
                  ? 'Cerria Marketplace'
                  : topTab === 'discover'
                    ? 'Screener & xStocks'
                    : 'Wallet & Portfolio'}
            </h1>

            {/* Right: Moved Search Bar + Refresh (mobile), Network, Wallet, Avatar, Close */}
            <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
              <form
                onSubmit={(e) => {
                  if (topTab === 'marketplace') {
                    e.preventDefault();
                    soundEngine.playUiClick();
                    return;
                  }
                  void handlePairSearchSubmit(e);
                }}
                className="flex items-center gap-1.5 w-36 sm:w-64 lg:w-72 shrink min-w-0"
              >
                <div className="h-9 flex-1 min-w-0 px-3 rounded-xl bg-[#1a1c36] border border-indigo-300/15 focus-within:border-[#8b7eff] flex items-center gap-2 transition-colors">
                  <Search className="w-3.5 h-3.5 text-[#8c92b8] shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    value={pairSearchInput}
                    onChange={(e) => setPairSearchInput(e.target.value)}
                    placeholder={
                      topTab === 'marketplace'
                        ? 'Search Fish NFTs, serial ID, seller...'
                        : 'Search token, xStock, or paste mint...'
                    }
                    aria-label={
                      topTab === 'marketplace'
                        ? 'Filter Cerria Marketplace items'
                        : 'Search Solana token or paste mint address'
                    }
                    data-dex-mint-search="true"
                    className="flex-1 min-w-0 h-full bg-transparent text-xs text-white placeholder:text-[#6f759c] focus:outline-none"
                  />
                </div>
                {topTab !== 'marketplace' && (
                  <button
                    type="submit"
                    disabled={pairSearchBusy}
                    className="h-9 px-3 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {pairSearchBusy ? '...' : 'Go'}
                  </button>
                )}
              </form>

              <button
                type="button"
                onClick={handleTriggerRefresh}
                aria-label="Refresh CoinGecko market data"
                className="md:hidden w-8 h-8 rounded-xl bg-[#1a1c36] hover:bg-[#252850] border border-indigo-300/15 text-[#c7cbef] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingFeed || ohlcvLoading ? 'animate-spin text-[#a59bff]' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {(() => {
                const isCityDevnet =
                  topTab === 'marketplace' && SOLANA_CONFIG.cluster === 'devnet';
                return (
                  <span
                    data-dex-network-pill="true"
                    title={
                      isCityDevnet
                        ? 'Cerria City Marketplace RESPITE & NFTs run on Solana Devnet while CoinGecko & Jupiter run on Mainnet'
                        : 'Live Solana Mainnet — CoinGecko Onchain data & Jupiter Ultra swaps'
                    }
                    className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                      isCityDevnet
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-indigo-500/15 border-indigo-400/35 text-[#c4b5fd]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isCityDevnet ? 'bg-amber-400' : 'bg-[#67e8f9] animate-pulse'
                      }`}
                    />
                    <span>{isCityDevnet ? 'Devnet (City)' : 'Mainnet'}</span>
                  </span>
                );
              })()}

              <button
                type="button"
                data-dex-wallet-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onConnectWallet();
                }}
                className={`h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  walletConnected
                    ? 'bg-[#1a1c36] hover:bg-[#252850] text-[#eef0ff] border border-indigo-300/18'
                    : 'bg-[#6e5dff] hover:bg-[#7d6eff] text-white'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {walletConnected ? shortenWalletLabel(playerNearAccount) : 'Connect Solana'}
                </span>
              </button>

              {passportAvatarUrl && (
                <div
                  title={hasVerifiedPassport ? 'Verified Collector' : 'Citizen'}
                  className="hidden sm:flex w-8 h-8 rounded-xl overflow-hidden border border-indigo-300/25 bg-[#1a1c36] shrink-0"
                >
                  <img
                    src={passportAvatarUrl}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <button
                type="button"
                data-dex-close-btn="true"
                aria-label="Close Cerria DEX"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                className="w-8 h-8 rounded-xl bg-[#1a1c36] hover:bg-rose-500/25 border border-indigo-300/15 text-[#c7cbef] hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Search Results Dropdown (Trade / Screener mode) */}
          {topTab !== 'marketplace' && (pairSearchResults.length > 0 || pairSearchError) && (
            <div className="shrink-0 mx-5 mt-2 rounded-xl bg-[#1a1c36] border border-indigo-300/20 p-2 space-y-1">
              {pairSearchError ? (
                <div className="px-2 py-1 text-xs text-amber-300">{pairSearchError}</div>
              ) : (
                pairSearchResults.map((pool) => (
                  <button
                    key={pool.address}
                    type="button"
                    onClick={() => {
                      if (!pool.baseTokenAddress) return;
                      soundEngine.playUiClick();
                      selectSolanaMint(
                        pool.baseTokenAddress,
                        pool.address,
                        pool.baseTokenSymbol || pool.name,
                      );
                      setPairSearchInput('');
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-indigo-400/12 flex items-center justify-between gap-2.5 text-left text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TokenLogo
                        symbol={pool.baseTokenSymbol || pool.name}
                        mint={pool.baseTokenAddress}
                        imageUrl={pool.baseTokenImageUrl}
                        size={26}
                        ringColor="#1a1c36"
                      />
                      <span className="font-semibold text-white truncate">
                        {pool.name}
                        <span className="ml-2 font-mono text-[11px] text-[#8c92b8]">
                          {pool.baseTokenAddress ? formatShortSolanaAddress(pool.baseTokenAddress) : ''}
                        </span>
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#67e8f9] tabular-nums shrink-0">
                      Liq {formatCompactUsd(pool.reserveUsd)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* VIEW ROUTER: WALLET | CERRIA MARKETPLACE | TRADE & SCREENER */}
          {topTab === 'wallet' ? (
            <ConsumerWalletView
              connectedWalletAddress={
                walletConnected && isValidSolanaAddress(playerNearAccount) ? playerNearAccount : null
              }
              initialInspectAddress={walletTabInspectAddress}
              onConnectWallet={onConnectWallet}
              onSelectTokenForTrade={(mint, pool, sym) => {
                selectSolanaMint(mint, pool, sym);
              }}
            />
          ) : topTab === 'marketplace' ? (
            <CerriaMarketplaceView
              activeSection={marketplaceSection}
              onChangeSection={setMarketplaceSection}
              searchQuery={pairSearchInput}
              walletConnected={walletConnected}
              playerWalletAddress={playerNearAccount}
              playerDisplayName={playerDisplayName}
              effectiveSolBalance={effectiveSolBalance}
              usdcBalance={usdcBalance}
              respiteBalance={respiteBalance}
              effectiveSolUsd={effectiveSolUsd}
              onConnectWallet={onConnectWallet}
              onSwapNearAndRespite={onSwapNearAndRespite}
              rawCityTx={rawCityTx}
              hasVerifiedPassport={hasVerifiedPassport}
              passportRecord={passportRecord}
              passportAvatarUrl={passportAvatarUrl}
              passportNetWorthUsd={passportNetWorthUsd}
              collectionPassListings={collectionPassListings}
              onListCollectionPass={onListCollectionPass}
              onBuyCollectionPass={onBuyCollectionPass}
              onUnlistCollectionPass={onUnlistCollectionPass}
              onOpenCollectionPassMintModal={onOpenCollectionPassMintModal}
              caughtFishBucket={caughtFishBucket}
              fishMarketListings={fishMarketListings}
              fishSalesStats={fishSalesStats}
              onMintFishAsNft={onMintFishAsNft}
              onListFishNftOnMarket={onListFishNftOnMarket}
              onBuyFishNftFromMarket={onBuyFishNftFromMarket}
            />
          ) : (
            <>
              {/* 2. COMPACT ASSET CATEGORY & TELEMETRY TOOLBAR */}
              <div className="shrink-0 px-5 py-2.5 border-b border-indigo-300/10 bg-[#15172e] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {/* Category Segmented Switcher: xStocks (RWA) | Solana Crypto */}
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1a1c36] border border-indigo-300/12 shrink-0">
                      {(
                        [
                          { id: 'xstocks', label: 'xStocks (RWA)' },
                          { id: 'crypto', label: 'Solana Crypto' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setAssetCategory(cat.id);
                            if (cat.id === 'xstocks' && !activePair.endsWith('x_usdc')) {
                              setActivePair('tslax_usdc');
                              setTopTab('trade');
                            } else if (cat.id === 'crypto' && activePair.endsWith('x_usdc')) {
                              setActivePair('sol_usdc');
                              setTopTab('trade');
                            }
                            setHoveredCandleIdx(null);
                          }}
                          className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            assetCategory === cat.id
                              ? 'bg-[#6e5dff] text-white'
                              : 'text-[#8c92b8] hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    {/* Active Category Pairs WITH LOGOS */}
                    <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar">
                      {visibleCategoryPairs.map((pair) => (
                        <button
                          key={pair.id}
                          type="button"
                          data-dex-pair={pair.id}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setActivePair(pair.id);
                            setTopTab('trade');
                            setHoveredCandleIdx(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
                            activePair === pair.id
                              ? 'bg-[#6e5dff]/22 text-white border-[#8b7eff]/60'
                              : 'bg-[#1a1c36] text-[#c7cbef] hover:text-white border-indigo-300/12'
                          }`}
                        >
                          <TokenLogo
                            symbol={pair.symbol}
                            mint={pair.mint}
                            imageUrl={xstockMultiByMint[pair.mint]?.imageUrl ?? pair.xstock?.logoUrl}
                            size={20}
                            showSolanaVenn={false}
                          />
                          <span>{pair.symbol}</span>
                        </button>
                      ))}

                      {customToken && (
                        <button
                          type="button"
                          data-dex-pair="custom_solana"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setActivePair('custom_solana');
                            setTopTab('trade');
                            setHoveredCandleIdx(null);
                          }}
                          className={`px-2.5 py-1 rounded-xl text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
                            activePair === 'custom_solana'
                              ? 'bg-[#6e5dff]/22 text-white border-[#8b7eff]/60'
                              : 'bg-[#1a1c36] text-[#c7cbef] hover:text-white border-indigo-300/12'
                          }`}
                        >
                          <TokenLogo
                            symbol={
                              activeTokenCheck?.address === customToken.mint
                                ? activeTokenCheck.symbol
                                : customToken.symbol
                            }
                            mint={customToken.mint}
                            imageUrl={
                              activeTokenCheck?.address === customToken.mint
                                ? activeTokenCheck.imageUrl
                                : null
                            }
                            size={20}
                            showSolanaVenn={false}
                          />
                          <span>
                            {activeTokenCheck?.address === customToken.mint
                              ? activeTokenCheck.symbol
                              : customToken.symbol}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Clean Unboxed Telemetry Row */}
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-2 border-t border-indigo-300/10 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    {activeSolanaSpec && (
                      <div className="flex items-center gap-3 pr-2 border-r border-indigo-300/12">
                        <TokenLogo
                          symbol={activeSolanaSpec.symbol}
                          mint={activeSolanaSpec.mint}
                          imageUrl={activeTokenCheck?.imageUrl ?? activeSolanaSpec.xstock?.logoUrl}
                          size={34}
                          showSolanaVenn={Boolean(activeSolanaSpec.xstock)}
                          ringColor="#15172e"
                        />
                        <div>
                          <div className="text-sm font-bold text-white leading-tight">
                            {activeSolanaSpec.symbol}
                          </div>
                          <div className="text-[11px] text-[#8c92b8] leading-tight mt-0.5">
                            {activeSolanaSpec.xstock?.name ?? activeSolanaSpec.name}
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="text-[11px] text-[#8c92b8]">Spot Price</div>
                      <div className="text-sm font-bold font-mono text-white">
                        {formatPriceUsd(chartStats.currentPrice)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-[#8c92b8]">24h Change</div>
                      <div
                        className={`text-sm font-bold font-mono ${
                          isOverallPositive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isOverallPositive ? '+' : ''}
                        {chartStats.pct24h.toFixed(2)}%
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-[#8c92b8]">24h Volume</div>
                      <div className="text-xs font-semibold font-mono text-white mt-0.5">
                        {formatCompactUsd(volume24hDisplay)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#8c92b8]">Liquidity</div>
                      <div className="text-xs font-semibold font-mono text-white mt-0.5">
                        {formatCompactUsd(liquidityDisplay)}
                      </div>
                    </div>
                    {activeSafety && (
                      <div>
                        <div className="text-[11px] text-[#8c92b8]">Pre-Swap Safety</div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setTopTab('trade');
                            setBottomTab('safety');
                          }}
                          className={`text-xs font-semibold mt-0.5 inline-flex items-center gap-1 cursor-pointer hover:underline ${
                            activeSafety.tone === 'emerald'
                              ? 'text-emerald-400'
                              : activeSafety.tone === 'amber'
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }`}
                        >
                          <span>{activeSafety.verdict}</span>
                          <span className="font-mono opacity-80">({activeSafety.score}/100)</span>
                        </button>
                      </div>
                    )}
                    {activeSolanaSpec?.xstock && (
                      <div>
                        <div className="text-[11px] text-[#8c92b8]">Verified RWA</div>
                        <div className="text-xs font-semibold text-[#c4b5fd] mt-0.5 inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {activeSolanaSpec.xstock.issuer} · {activeSolanaSpec.xstock.referenceAsset}
                          </span>
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="text-[11px] text-[#8c92b8]">Solana Mint</div>
                      <div className="flex items-center gap-1.5 text-xs font-mono text-[#c7cbef] mt-0.5">
                        <a
                          href={getSolscanTokenUrl(activeAddressForCopy, 'mainnet-beta')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#67e8f9] transition-colors"
                        >
                          {formatShortSolanaAddress(activeAddressForCopy, 5, 5)}
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyMint}
                          aria-label="Copy Solana mint address"
                          className="text-[#8c92b8] hover:text-white cursor-pointer"
                        >
                          {copiedMint ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-[#8c92b8] whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#8b7eff]" aria-hidden="true" />
                    <span>Solana Mainnet · CoinGecko Onchain</span>
                  </div>
                </div>
              </div>

              {/* 3. MAIN TWO-COLUMN WORKSPACE */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_372px]">
                {/* LEFT WORKSPACE */}
                <div className="min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-indigo-300/10 bg-[#121324] overflow-y-auto">
                  {topTab === 'trade' && (
                    <>
                      {/* Candlestick Chart Section */}
                      <section className="shrink-0 p-4 border-b border-indigo-300/10 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                            <span className="font-semibold text-white">{activePairTitle}</span>
                            {activeSolanaSpec?.xstock && (
                              <span className="text-[11px] text-[#c4b5fd]">
                                · {activeSolanaSpec.xstock.name}
                              </span>
                            )}
                            {inspectedCandle && (
                              <>
                                <span className="text-[#4c527a]">·</span>
                                <span className="text-[#8c92b8]">
                                  O{' '}
                                  <span
                                    className={
                                      isInspectedBull
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-rose-400 font-semibold'
                                    }
                                  >
                                    {formatPriceUsd(inspectedCandle.open)}
                                  </span>
                                </span>
                                <span className="text-[#8c92b8]">
                                  H{' '}
                                  <span
                                    className={
                                      isInspectedBull
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-rose-400 font-semibold'
                                    }
                                  >
                                    {formatPriceUsd(inspectedCandle.high)}
                                  </span>
                                </span>
                                <span className="text-[#8c92b8]">
                                  L{' '}
                                  <span
                                    className={
                                      isInspectedBull
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-rose-400 font-semibold'
                                    }
                                  >
                                    {formatPriceUsd(inspectedCandle.low)}
                                  </span>
                                </span>
                                <span className="text-[#8c92b8]">
                                  C{' '}
                                  <span
                                    className={
                                      isInspectedBull
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-rose-400 font-semibold'
                                    }
                                  >
                                    {formatPriceUsd(inspectedCandle.close)}
                                  </span>
                                </span>
                                <span className="text-[#8c92b8]">
                                  Vol{' '}
                                  <span className="text-white font-semibold">
                                    {formatCompactNumber(inspectedCandle.volume)}
                                  </span>
                                </span>
                              </>
                            )}
                          </div>

                          {/* Timeframe + Zoom + Pro Chart Controls */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {chartViewMode === 'candles' && (
                              <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
                                <button
                                  type="button"
                                  title="Zoom Out (or scroll down on chart)"
                                  disabled={!canZoomOut}
                                  onClick={() => adjustChartZoom('out')}
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-[#c7cbef] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer transition-colors"
                                >
                                  −
                                </button>
                                <button
                                  type="button"
                                  title="Zoom In (or scroll up on chart)"
                                  disabled={!canZoomIn}
                                  onClick={() => adjustChartZoom('in')}
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-[#c7cbef] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer transition-colors"
                                >
                                  +
                                </button>
                                {isChartZoomedOrPanned && (
                                  <button
                                    type="button"
                                    title="Reset zoom & pan"
                                    onClick={resetChartZoom}
                                    className="px-1.5 py-1 rounded-lg text-[10px] font-semibold text-[#a5b4fc] hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            )}
                            {ohlcvPoolAddress && (
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setChartViewMode((m) =>
                                    m === 'candles' ? 'geckoterminal' : 'candles',
                                  );
                                }}
                                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  chartViewMode === 'geckoterminal'
                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                                    : 'bg-[#1a1c36] border-indigo-300/15 text-[#c7cbef] hover:text-white'
                                }`}
                              >
                                {chartViewMode === 'geckoterminal' ? 'Simple Chart' : 'Pro Chart'}
                              </button>
                            )}
                            {chartViewMode === 'candles' && (
                              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#1a1c36] border border-indigo-300/12">
                                {(['5m', '15m', '1H', '1D', 'All'] as const).map((tf) => (
                                  <button
                                    key={tf}
                                    type="button"
                                    data-dex-tf={tf}
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      setTimeframe(tf);
                                      setHoveredCandleIdx(null);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      timeframe === tf
                                        ? 'bg-[#6e5dff] text-white'
                                        : 'text-[#8c92b8] hover:text-white'
                                    }`}
                                  >
                                    {tf}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Interactive Candlestick + Volume SVG or Official GeckoTerminal Pro Chart */}
                        <div className="relative rounded-2xl bg-[#14162c] border border-indigo-300/14 overflow-hidden">
                          {chartViewMode === 'geckoterminal' && ohlcvPoolAddress ? (
                            <iframe
                              title={`GeckoTerminal live chart for ${activeSolanaSpec?.symbol || 'Solana pool'}`}
                              src={`https://www.geckoterminal.com/solana/pools/${encodeURIComponent(ohlcvPoolAddress)}?embed=1&info=0&swaps=0&grayscale=0&light_chart=0`}
                              className="w-full h-[310px] sm:h-[340px] border-0 bg-[#14162c]"
                              loading="lazy"
                              allow="clipboard-write"
                            />
                          ) : ohlcvLoading && candles.length === 0 ? (
                            <div className="h-[265px] sm:h-[295px] flex flex-col items-center justify-center gap-2 text-xs text-[#8c92b8]">
                              <Loader2 className="w-5 h-5 text-[#8b7eff] animate-spin" aria-hidden="true" />
                              <span>Loading live CoinGecko OHLCV candles...</span>
                            </div>
                          ) : candles.length === 0 ? (
                            <div className="h-[265px] sm:h-[295px] flex flex-col items-center justify-center gap-2.5 px-4 text-center text-xs text-[#8c92b8]">
                              <div>{ohlcvError || 'No OHLCV candles available for this timeframe yet.'}</div>
                              <button
                                type="button"
                                onClick={handleTriggerRefresh}
                                className="px-3 py-1.5 rounded-xl bg-[#6e5dff]/22 hover:bg-[#6e5dff]/35 border border-[#8b7eff]/45 text-indigo-100 font-semibold cursor-pointer"
                              >
                                Retry Live Chart
                              </button>
                            </div>
                          ) : (
                            <svg
                              ref={chartSvgRef}
                              viewBox={`0 0 ${svgW} ${svgH}`}
                              onWheel={handleChartWheel}
                              onMouseDown={(e) => {
                                chartDragRef.current = {
                                  startX: e.clientX,
                                  startOffset: chartPanOffset,
                                };
                              }}
                              onMouseMove={handleChartPointerMove}
                              onMouseUp={() => {
                                chartDragRef.current = null;
                              }}
                              onMouseLeave={() => {
                                chartDragRef.current = null;
                                setHoveredCandleIdx(null);
                              }}
                              className="w-full h-[265px] sm:h-[295px] block select-none cursor-crosshair"
                            >
                              {/* Horizontal Gridlines & Y-Axis */}
                              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                                const y = padTop + frac * pricePlotH;
                                const val = maxPrice - frac * priceSpan;
                                return (
                                  <g key={frac}>
                                    <line
                                      x1={padLeft}
                                      y1={y}
                                      x2={svgW - padRight}
                                      y2={y}
                                      stroke="rgba(165,180,252,0.09)"
                                      strokeWidth="1"
                                    />
                                    <text
                                      x={svgW - padRight + 8}
                                      y={y + 3.5}
                                      fill="rgba(165,180,252,0.72)"
                                      fontSize="9.5"
                                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                    >
                                      {formatPriceUsd(val)}
                                    </text>
                                  </g>
                                );
                              })}

                              {/* X-Axis Labels */}
                              {candles
                                .filter(
                                  (_, idx) =>
                                    idx % Math.max(1, Math.floor(candles.length / 6)) === 0 ||
                                    idx === candles.length - 1,
                                )
                                .map((c) => {
                                  const cx = padLeft + (c.index + 0.5) * stepX;
                                  return (
                                    <g key={c.index}>
                                      <line
                                        x1={cx}
                                        y1={padTop}
                                        x2={cx}
                                        y2={volTop + volPlotH}
                                        stroke="rgba(165,180,252,0.05)"
                                        strokeWidth="1"
                                      />
                                      <text
                                        x={cx}
                                        y={svgH - 6}
                                        textAnchor="middle"
                                        fill="rgba(165,180,252,0.65)"
                                        fontSize="9.5"
                                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                      >
                                        {c.label}
                                      </text>
                                    </g>
                                  );
                                })}

                              {/* Volume Separator */}
                              <line
                                x1={padLeft}
                                y1={volTop - 6}
                                x2={svgW - padRight}
                                y2={volTop - 6}
                                stroke="rgba(165,180,252,0.12)"
                                strokeWidth="1"
                              />

                              {/* Candles + Volume */}
                              {candles.map((c) => {
                                const cx = padLeft + (c.index + 0.5) * stepX;
                                const isBull = c.close >= c.open;
                                const color = isBull ? '#10b981' : '#f43f5e';
                                const volColor = isBull
                                  ? 'rgba(16,185,129,0.32)'
                                  : 'rgba(244,63,94,0.32)';

                                const yHigh = priceToY(c.high);
                                const yLow = priceToY(c.low);
                                const yOpen = priceToY(c.open);
                                const yClose = priceToY(c.close);
                                const bodyTop = Math.min(yOpen, yClose);
                                const bodyH = Math.max(2, Math.abs(yClose - yOpen));
                                const volBarH = Math.max(
                                  2,
                                  (c.volume / Math.max(1, chartStats.maxVol)) * volPlotH,
                                );
                                const isHovered = hoveredCandleIdx === c.index;

                                return (
                                  <g key={c.index}>
                                    {isHovered && (
                                      <rect
                                        x={cx - stepX / 2}
                                        y={padTop}
                                        width={stepX}
                                        height={volTop + volPlotH - padTop}
                                        fill="rgba(139,126,255,0.12)"
                                      />
                                    )}
                                    <line
                                      x1={cx}
                                      y1={yHigh}
                                      x2={cx}
                                      y2={yLow}
                                      stroke={color}
                                      strokeWidth="1.4"
                                    />
                                    <rect
                                      x={cx - candleBodyW / 2}
                                      y={bodyTop}
                                      width={candleBodyW}
                                      height={bodyH}
                                      rx="1"
                                      fill={color}
                                    />
                                    <rect
                                      x={cx - candleBodyW / 2}
                                      y={volTop + volPlotH - volBarH}
                                      width={candleBodyW}
                                      height={volBarH}
                                      rx="1"
                                      fill={volColor}
                                    />
                                  </g>
                                );
                              })}

                              {/* High / Low Callouts */}
                              {highCandle && (
                                <text
                                  x={Math.min(
                                    svgW - padRight - 46,
                                    Math.max(padLeft + 44, padLeft + (highCandle.index + 0.5) * stepX),
                                  )}
                                  y={Math.max(12, priceToY(highCandle.high) - 5)}
                                  textAnchor="middle"
                                  fill="#a5b4fc"
                                  fontSize="9"
                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                >
                                  H {formatPriceUsd(highCandle.high)}
                                </text>
                              )}
                              {lowCandle && (
                                <text
                                  x={Math.min(
                                    svgW - padRight - 46,
                                    Math.max(padLeft + 44, padLeft + (lowCandle.index + 0.5) * stepX),
                                  )}
                                  y={Math.min(volTop - 10, priceToY(lowCandle.low) + 12)}
                                  textAnchor="middle"
                                  fill="#a5b4fc"
                                  fontSize="9"
                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                >
                                  L {formatPriceUsd(lowCandle.low)}
                                </text>
                              )}

                              {/* Current Price Line & Label */}
                              <line
                                x1={padLeft}
                                y1={currentPriceY}
                                x2={svgW - padRight}
                                y2={currentPriceY}
                                stroke={isOverallPositive ? '#10b981' : '#f43f5e'}
                                strokeWidth="1"
                                strokeDasharray="3 3"
                              />
                              <rect
                                x={svgW - padRight + 2}
                                y={currentPriceY - 9}
                                width={padRight - 6}
                                height="18"
                                rx="4"
                                fill={isOverallPositive ? '#10b981' : '#f43f5e'}
                              />
                              <text
                                x={svgW - padRight + (padRight - 2) / 2}
                                y={currentPriceY + 3.5}
                                textAnchor="middle"
                                fill="#052e16"
                                fontSize="9"
                                fontWeight="700"
                                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              >
                                {formatPriceUsd(chartStats.currentPrice)}
                              </text>

                              {hoveredCandleIdx !== null && candles[hoveredCandleIdx] && (
                                <line
                                  x1={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                                  y1={padTop}
                                  x2={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                                  y2={volTop + volPlotH}
                                  stroke="rgba(226,232,240,0.38)"
                                  strokeDasharray="2 2"
                                  pointerEvents="none"
                                />
                              )}
                            </svg>
                          )}

                          {/* Chart Attribution Footer */}
                          <div className="px-3.5 py-2 border-t border-indigo-300/10 bg-[#171932] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-2 text-[#8c92b8] min-w-0">
                              <span>
                                {ohlcvPoolAddress
                                  ? `Pool ${formatShortSolanaAddress(ohlcvPoolAddress)}`
                                  : 'Live Solana OHLCV'}
                              </span>
                              {ohlcvStale && <span className="text-amber-300">· Cached</span>}
                            </div>
                            <CoinGeckoAttributionBadge variant="onchain" compact />
                          </div>
                        </div>
                      </section>

                      {/* Lower 2-Tab Intelligence Section: Live Swaps | Pre-Swap Safety */}
                      <section className="flex-1 min-h-0 flex flex-col">
                        <div className="shrink-0 px-5 border-b border-indigo-300/10 flex items-center gap-5">
                          <button
                            type="button"
                            data-dex-bottom-tab="swaps"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setBottomTab('swaps');
                            }}
                            className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                              bottomTab === 'swaps'
                                ? 'border-[#8b7eff] text-white'
                                : 'border-transparent text-[#8c92b8] hover:text-white'
                            }`}
                          >
                            Live Swaps ({livePoolTrades.length})
                          </button>
                          <button
                            type="button"
                            data-dex-bottom-tab="safety"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setBottomTab('safety');
                            }}
                            className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                              bottomTab === 'safety'
                                ? 'border-[#8b7eff] text-white'
                                : 'border-transparent text-[#8c92b8] hover:text-white'
                            }`}
                          >
                            Pre-Swap Safety Check
                            {activeSafety ? ` · ${activeSafety.score}/100` : ''}
                          </button>
                        </div>

                        <div className="flex-1 p-5 overflow-y-auto">
                          {bottomTab === 'swaps'
                            ? renderLiveSwapsTable()
                            : renderPreSwapSafetyPanel()}
                        </div>
                      </section>
                    </>
                  )}

                  {topTab === 'discover' && (
                    <div className="flex-1 p-5 overflow-y-auto">{renderDiscoverSection()}</div>
                  )}
                </div>

                {/* RIGHT EXECUTION PANEL (Midnight Ungu-Biru ambient gradient matching reference) */}
                <aside className="min-h-0 overflow-y-auto p-3.5 space-y-3 bg-gradient-to-b from-[#23204a] via-[#171834] to-[#121326] flex flex-col">
                  {/* Momentum & Buy Pressure */}
                  <div className="shrink-0 p-3 rounded-2xl bg-[#1a1c38]/90 border border-indigo-300/15 space-y-2 tabular-nums">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-3">
                        <span>
                          <span className="text-[#8c92b8] mr-1">5m</span>
                          <span
                            className={`font-semibold ${chartStats.pct5m >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                          >
                            {chartStats.pct5m >= 0 ? '+' : ''}
                            {chartStats.pct5m.toFixed(1)}%
                          </span>
                        </span>
                        <span>
                          <span className="text-[#8c92b8] mr-1">1h</span>
                          <span
                            className={`font-semibold ${chartStats.pct1h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                          >
                            {chartStats.pct1h >= 0 ? '+' : ''}
                            {chartStats.pct1h.toFixed(1)}%
                          </span>
                        </span>
                        <span>
                          <span className="text-[#8c92b8] mr-1">24h</span>
                          <span
                            className={`font-semibold ${chartStats.pct24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                          >
                            {chartStats.pct24h >= 0 ? '+' : ''}
                            {chartStats.pct24h.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <span className="font-semibold text-[#67e8f9] shrink-0">{buyPct}% Buy</span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 rounded-full bg-rose-500/35 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#6e5dff] to-[#67e8f9] transition-all duration-300"
                          style={{ width: `${buyPct}%` }}
                        />
                      </div>
                      <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="w-16 h-4 shrink-0 overflow-visible">
                        {sparkLinePath && (
                          <path
                            d={sparkLinePath}
                            fill="none"
                            stroke={isOverallPositive ? '#67e8f9' : '#f43f5e'}
                            strokeWidth="2"
                          />
                        )}
                      </svg>
                    </div>
                  </div>

                  {/* Execution Terminal: Jupiter Official Swap */}
                  <div className="shrink-0 p-3 rounded-2xl bg-[#1a1c38]/90 border border-indigo-300/15 space-y-2.5 flex flex-col overflow-hidden">
                    {activeSolanaSpec && (
                      <div className="shrink-0 flex flex-col gap-2" data-dex-jupiter-swap="true">
                        {isDevnetCluster && (
                          <div
                            data-dex-devnet-jupiter-notice="true"
                            className="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[10.5px] text-amber-100 flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              <strong className="text-amber-200">Devnet:</strong> Jupiter executes on Mainnet
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setTopTab('marketplace');
                                setMarketplaceSection('city_token');
                              }}
                              className="px-2 py-0.5 rounded-lg bg-[#6e5dff]/30 hover:bg-[#6e5dff]/45 border border-[#8b7eff]/45 text-indigo-100 font-semibold text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              City Token
                            </button>
                          </div>
                        )}

                        <JupiterIntegratedWidget
                          outputMint={activeSolanaSpec.mint}
                          symbol={activeSolanaSpec.symbol}
                          walletConnected={walletConnected}
                          walletAddress={playerNearAccount}
                          walletSource={walletSource}
                          onRequestConnectWallet={onConnectWallet}
                          onSwapSuccess={(txid, sym) => {
                            setJupiterFeedback({
                              ok: true,
                              text: `Swapped ${sym} via Jupiter.`,
                              txSig: txid,
                            });
                            onJupiterPluginSuccess?.(txid, sym);
                          }}
                        />

                        {jupiterFeedback && (
                          <div
                            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                              jupiterFeedback.ok
                                ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-100'
                                : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                            }`}
                          >
                            <div>{jupiterFeedback.text}</div>
                            {jupiterFeedback.txSig && (
                              <a
                                href={getSolscanTxUrl(jupiterFeedback.txSig, 'mainnet-beta')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#67e8f9] hover:text-cyan-200 underline font-mono"
                              >
                                <span>View on Solscan</span>
                                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Solana Asset Info Card */}
                  <div className="shrink-0 p-3.5 rounded-2xl bg-[#1a1c38]/90 border border-indigo-300/15 space-y-2.5 text-xs tabular-nums">
                    <div className="flex items-center justify-between text-white font-semibold">
                      <span>Solana Market Info</span>
                      <span className="text-[11px] text-[#a5b4fc] font-mono">SPL</span>
                    </div>
                    <div className="grid grid-cols-2 gap-y-2 text-[11.5px] text-[#8c92b8]">
                      <span>Network</span>
                      <span className="text-right font-semibold text-white">{networkLabel}</span>
                      <span>Execution</span>
                      <span className="text-right font-semibold text-white">Jupiter Aggregator</span>
                      {activeSolanaSpec?.xstock ? (
                        <>
                          <span>RWA Issuer</span>
                          <span className="text-right font-semibold text-[#67e8f9]">
                            {activeSolanaSpec.xstock.issuer}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>SOL Reference</span>
                          <span className="text-right font-semibold text-white">
                            ${effectiveSolUsd.toFixed(2)}
                          </span>
                        </>
                      )}
                      <span>Est. Network Fee</span>
                      <span className="text-right font-semibold text-white">&lt; $0.001</span>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </div>

      <SolanaWalletIntelDrawer
        walletAddress={inspectedWallet?.address ?? null}
        contextLabel={inspectedWallet?.label ?? null}
        onClose={() => setInspectedWallet(null)}
        onSelectTokenForTrade={(mint, pool, sym) => {
          selectSolanaMint(mint, pool, sym);
          setTopTab('trade');
        }}
        onOpenInWalletTab={(addr) => {
          setWalletTabInspectAddress(addr);
          setTopTab('wallet');
        }}
      />
    </div>
  );
};

export default DexMarketplaceModal;
