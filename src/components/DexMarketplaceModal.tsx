import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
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
  DEFAULT_RESPITE_USD_ANCHOR,
  SOLANA_CONFIG,
  SOLANA_KNOWN_MINTS,
  SOLANA_XSTOCKS_TOKENS,
  computeRespitePerSol,
  formatShortSolanaAddress,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  getVerifiedXStockMeta,
  isValidSolanaAddress,
  type VerifiedXStockMeta,
} from '../lib/solanaConfig';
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
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { ConsumerWalletView } from './ConsumerWalletView';
import { JupiterIntegratedWidget } from './JupiterIntegratedWidget';
import { TokenLogo } from './TokenLogo';

type DexTopTab = 'wallet' | 'trade' | 'discover';
type DexBottomTab = 'swaps' | 'safety';
type AssetCategoryId = 'crypto' | 'xstocks' | 'city';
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
  | 'respite_sol'
  | 'custom_solana';
type DexTimeframeId = '5m' | '15m' | '1H' | '1D' | 'All';

interface SolanaPresetPairSpec {
  id: Exclude<DexPresetPairId, 'respite_sol' | 'custom_solana'>;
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
  onBuyFishNftFromMarket?: (listing: FishNftMarketplaceListing) => Promise<boolean>;
  onRefreshMarket?: () => void;
  initialTokenMint?: string | null;
  initialPoolAddress?: string | null;
  solBalance?: number;
  usdcBalance?: number;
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

const TIMEFRAME_STEP_MS: Record<DexTimeframeId, number> = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '1H': 60 * 60 * 1000,
  '1D': 24 * 60 * 60 * 1000,
  All: 24 * 60 * 60 * 1000,
};

function shortenWalletLabel(account: string): string {
  const clean = (account || '').trim();
  if (!clean) return 'Guest';
  if (isValidSolanaAddress(clean)) return formatShortSolanaAddress(clean, 5, 5);
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 6)}…${clean.slice(-5)}`;
}

function formatPriceUsd(val: number | null | undefined, pair?: DexPresetPairId): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  if (pair === 'respite_sol') return `${val.toFixed(5)} SOL`;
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
  onConnectWallet,
  onSwapNearAndRespite,
  onRefreshMarket,
  onJupiterPluginSuccess,
  initialTokenMint,
  initialPoolAddress,
  solBalance,
  walletSource = null,
}) => {
  const effectiveSolBalance = solBalance ?? nearTestnetBalance;
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';
  const isDevnetCluster = SOLANA_CONFIG.cluster === 'devnet';

  const [topTab, setTopTab] = useState<DexTopTab>(() =>
    initialTokenMint && isValidSolanaMintAddress(initialTokenMint) ? 'trade' : 'wallet',
  );
  const [bottomTab, setBottomTab] = useState<DexBottomTab>('swaps');
  const [assetCategory, setAssetCategory] = useState<AssetCategoryId>('xstocks');
  const [activePair, setActivePair] = useState<DexPresetPairId>('tslax_usdc');
  const [timeframe, setTimeframe] = useState<DexTimeframeId>('1H');
  const [swapMode, setSwapMode] = useState<'jupiter' | 'respite_topup'>('jupiter');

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

  // City RESPITE Top-Up Swap state (kept neatly inside City Token mode)
  const [swapInputStr, setSwapInputStr] = useState<string>('0.01');
  const [isSwapping, setIsSwapping] = useState<boolean>(false);
  const [swapErrorText, setSwapErrorText] = useState<string | null>(null);
  const [lastSwapReceipt, setLastSwapReceipt] = useState<DexSwapReceipt | null>(null);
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
      setSwapMode('jupiter');
      setTopTab('trade');
      setHoveredCandleIdx(null);
      setPairSearchResults([]);
      setPairSearchError(null);
    },
    [],
  );

  // Sync external initialTokenMint prop & custom event from Smartphone Cerria DEX
  useEffect(() => {
    if (isOpen && initialTokenMint && isValidSolanaMintAddress(initialTokenMint)) {
      selectSolanaMint(initialTokenMint, initialPoolAddress);
    }
  }, [isOpen, initialTokenMint, initialPoolAddress, selectSolanaMint]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenDexToken = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mint?: string; pool?: string | null; symbol?: string }>)
        .detail;
      if (detail?.mint && isValidSolanaMintAddress(detail.mint)) {
        selectSolanaMint(detail.mint, detail.pool, detail.symbol);
      }
    };
    window.addEventListener('cerria-open-dex-token', onOpenDexToken);
    return () => window.removeEventListener('cerria-open-dex-token', onOpenDexToken);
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
    if (activePair === 'respite_sol') return null;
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

  const isSolanaTokenPair = activeSolanaSpec !== null;

  useEffect(() => {
    setSwapMode(isSolanaTokenPair ? 'jupiter' : 'respite_topup');
  }, [isSolanaTokenPair]);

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
      limit: tfCfg.limit,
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

  // Subscribe to city RESPITE exchange history only when viewing RESPITE/SOL
  useEffect(() => {
    if (!isOpen || activePair !== 'respite_sol') return;
    let active = true;
    const unsub = subscribeToMarketTransactions((rows) => {
      if (active) {
        setRawCityTx(rows.filter((r) => r.action_type.toUpperCase() === 'EXCHANGE'));
      }
    });
    void fetchMarketTransactionsFromSupabase(playerNearAccount || null, 20).then((rows) => {
      if (!active) return;
      setRawCityTx(rows.filter((r) => r.action_type.toUpperCase() === 'EXCHANGE'));
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen, activePair, playerNearAccount]);

  // Derived rates & matched pool metrics
  const effectiveSolUsd = solUsdPrice ?? DEFAULT_FALLBACK_SOL_USD;
  const respiteRatePerSol = computeRespitePerSol(effectiveSolUsd);
  const solPerRespite = 1 / respiteRatePerSol;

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

  const cityCandles = useMemo<CandleDatum[]>(() => {
    if (isSolanaTokenPair) return [];
    const count = 24;
    const stepMs = TIMEFRAME_STEP_MS[timeframe];
    const now = Date.now();
    return Array.from({ length: count }, (_, i) => {
      const ts = now - (count - 1 - i) * stepMs;
      return {
        index: i,
        label: formatCandleLabel(ts, timeframe),
        timestampMs: ts,
        open: solPerRespite,
        high: solPerRespite,
        low: solPerRespite,
        close: solPerRespite,
        volume: 0,
      };
    });
  }, [isSolanaTokenPair, timeframe, solPerRespite]);

  const candles = isSolanaTokenPair ? liveCandles : cityCandles;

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

    const currentPrice = isSolanaTokenPair
      ? (last?.close ??
        (activeTokenCheck?.address === activeSolanaSpec?.mint ? activeTokenCheck.priceUsd : null) ??
        xstockEntry?.priceUsd ??
        ecosystemRow?.current_price ??
        0)
      : solPerRespite;

    const candleChange =
      first && last && first.open > 0 ? ((last.close - first.open) / first.open) * 100 : 0;
    const pct24h = isSolanaTokenPair
      ? (matchedPoolMeta?.priceChange24h ??
        (activeTokenCheck?.address === activeSolanaSpec?.mint
          ? activeTokenCheck.priceChange24h
          : null) ??
        xstockEntry?.priceChange24h ??
        ecosystemRow?.price_change_percentage_24h ??
        candleChange)
      : 0;
    const pct5m = isSolanaTokenPair ? (matchedPoolMeta?.priceChange5m ?? candleChange * 0.25) : 0;
    const pct1h = isSolanaTokenPair ? (matchedPoolMeta?.priceChange1h ?? candleChange * 0.55) : 0;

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
    isSolanaTokenPair,
    activeSolanaSpec,
    activeTokenCheck,
    ecosystemMarkets,
    xstockPricesByMint,
    matchedPoolMeta,
    solPerRespite,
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
  const buyPct = isSolanaTokenPair ? (liveBuyPressurePct ?? 50) : 50;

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

  // City RESPITE calculation
  const parsedSwapInput = Number.isFinite(Number(swapInputStr)) ? Math.max(0, Number(swapInputStr)) : 0;
  const estimatedRespiteOutput = Math.max(0, Math.round(parsedSwapInput * respiteRatePerSol));
  const exceedsKnownSolBalance =
    walletConnected && effectiveSolBalance > 0 && parsedSwapInput > effectiveSolBalance + 1e-6;
  const canExecuteRespiteTopUp =
    walletConnected &&
    !isSwapping &&
    parsedSwapInput >= 0.001 &&
    !exceedsKnownSolBalance &&
    estimatedRespiteOutput > 0;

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
    const xSvg = ((e.clientX - rect.left) / rect.width) * svgW;
    const idx = Math.floor((xSvg - padLeft) / stepX);
    if (idx >= 0 && idx < candles.length) {
      setHoveredCandleIdx(idx);
    } else {
      setHoveredCandleIdx(null);
    }
  };

  if (!isOpen) return null;

  const visibleCategoryPairs =
    assetCategory === 'xstocks'
      ? XSTOCK_PRESET_PAIRS
      : assetCategory === 'crypto'
        ? CRYPTO_PRESET_PAIRS
        : [];

  const volume24hDisplay = activeSolanaSpec?.poolAddress
    ? (matchedPoolMeta?.volume24hUsd ?? activeTokenCheck?.volume24hUsd)
    : (activeTokenCheck?.volume24hUsd ?? matchedPoolMeta?.volume24hUsd);

  const liquidityDisplay = activeSolanaSpec?.poolAddress
    ? (matchedPoolMeta?.reserveUsd ?? activeTokenCheck?.reserveUsd)
    : (activeTokenCheck?.reserveUsd ?? matchedPoolMeta?.reserveUsd);

  const activePairTitle = activeSolanaSpec
    ? `${activeSolanaSpec.symbol} / USDC`
    : 'RESPITE / SOL';

  const renderLiveSwapsTable = () => {
    if (!isSolanaTokenPair) {
      return (
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-700/60 text-[11px] font-medium text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Time</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium">Amount</th>
                <th className="py-2.5 pl-3 text-right font-medium">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rawCityTx.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                    No recent RESPITE exchanges recorded in this session yet.
                  </td>
                </tr>
              ) : (
                rawCityTx.slice(0, 20).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(row.created_at)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-400 whitespace-nowrap">
                      Top-Up RESPITE
                    </td>
                    <td className="py-2.5 px-3 text-slate-100 whitespace-nowrap">
                      {Math.round(Number(row.amount || 0)).toLocaleString()} RESPITE
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-slate-400">
                      {row.near_tx_hash ? (
                        <a
                          href={getSolscanTxUrl(row.near_tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-emerald-300"
                        >
                          <span>{shortenWalletLabel(row.actor_near_account)}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                        </a>
                      ) : (
                        shortenWalletLabel(row.actor_near_account)
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    const maxVol = Math.max(1, ...livePoolTrades.map((t) => t.volumeUsd ?? 0));
    return (
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-slate-700/60 text-[11px] font-medium text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Time</th>
              <th className="py-2.5 px-3 font-medium">Side</th>
              <th className="py-2.5 px-3 font-medium">Price (USD)</th>
              <th className="py-2.5 px-3 font-medium">Size (USD)</th>
              <th className="py-2.5 pl-3 text-right font-medium">Solscan Tx</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {tradesLoading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                  Loading live Solana swaps from CoinGecko Onchain...
                </td>
              </tr>
            ) : livePoolTrades.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                  No recent swaps returned for this pool right now. Click Refresh to check again.
                </td>
              </tr>
            ) : (
              livePoolTrades.slice(0, 20).map((trade) => {
                const isBuy = trade.kind === 'buy';
                const volUsd = trade.volumeUsd ?? 0;
                const depthPct = Math.min(100, Math.max(8, Math.round((volUsd / maxVol) * 100)));
                return (
                  <tr key={trade.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">
                      {trade.blockTimestamp ? formatRelativeTime(trade.blockTimestamp) : 'recent'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                        isBuy ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isBuy ? 'Buy' : 'Sell'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-100 whitespace-nowrap">
                      {trade.priceUsd !== null ? formatPriceUsd(trade.priceUsd, activePair) : '—'}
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
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap font-mono text-[11px] text-slate-400">
                      {trade.txHash ? (
                        <a
                          href={getSolscanTxUrl(trade.txHash, 'mainnet-beta')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors"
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
        <div className="py-8 text-center text-xs text-slate-400">
          Select any Solana crypto token or xStock pair above to run a plain-English CoinGecko
          pre-swap safety check.
        </div>
      );
    }

    if (tokenCheckLoading && !activeSafety) {
      return (
        <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" aria-hidden="true" />
          <span>Checking liquidity, creator controls, and holder spread on CoinGecko...</span>
        </div>
      );
    }

    if (!activeSafety || !activeTokenCheck) {
      return (
        <div className="py-8 text-center text-xs text-slate-400">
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
            <p className="text-xs text-slate-200 leading-relaxed">{activeSafety.summary}</p>
          </div>

          {activeSolanaSpec.xstock && (
            <div className="text-right text-xs text-slate-200 space-y-0.5 shrink-0">
              <div className="font-semibold text-sky-300">Verified Tokenized Stock (RWA)</div>
              <div className="text-[11px] text-slate-300">
                Issuer: {activeSolanaSpec.xstock.issuer} · Tracks {activeSolanaSpec.xstock.referenceAsset}
              </div>
            </div>
          )}
        </div>

        {/* 4 Key Signals Grid (Clean single-level hairline cells) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[#161e2e] border border-slate-700/50">
            <div className="text-[11px] text-slate-400">Market Depth</div>
            <div className="text-xs font-semibold text-slate-100 mt-1 truncate">
              {activeSafety.pills.liquidity}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#161e2e] border border-slate-700/50">
            <div className="text-[11px] text-slate-400">Token Controls</div>
            <div className="text-xs font-semibold text-slate-100 mt-1 truncate">
              {activeSafety.pills.safety}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#161e2e] border border-slate-700/50">
            <div className="text-[11px] text-slate-400">Holders</div>
            <div className="text-xs font-semibold text-slate-100 mt-1 truncate">
              {activeSafety.pills.holders}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#161e2e] border border-slate-700/50">
            <div className="text-[11px] text-slate-400">24h Activity</div>
            <div className="text-xs font-semibold text-slate-100 mt-1 truncate">
              {activeSafety.pills.activity}
            </div>
          </div>
        </div>

        {/* Plain-English Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeSafety.bullets.map((bullet) => (
            <div
              key={bullet.id}
              className="p-3 rounded-xl bg-[#141b29] border border-slate-800/90 flex items-start gap-2.5"
            >
              <SafetyBulletIcon level={bullet.level} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">{bullet.label}</div>
                <p className="text-[11.5px] text-slate-400 leading-relaxed mt-0.5">
                  {bullet.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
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
            <h3 className="text-sm font-semibold text-[#dfe5ec]">
              Solana Screener &amp; Decision Log
            </h3>
            <p className="text-xs text-[#8796a6] mt-0.5">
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

        <div className="rounded-2xl bg-[#0a0e12] border border-white/[0.09] overflow-hidden divide-y divide-white/[0.07]">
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
                    ringColor="#0a0e12"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#dfe5ec]">{row.symbol}</span>
                      {row.isStock && (
                        <span className="text-[10px] font-mono text-[#d8b8ff]">Stock</span>
                      )}
                      {row.priceUsd !== null && (
                        <span className="text-[11px] font-mono text-[#8796a6] tabular-nums">
                          {formatPriceUsd(row.priceUsd)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#8796a6] truncate mt-0.5">
                      {row.eval.headline}
                    </div>
                  </div>
                </div>

                {/* Stacked 4-Part Score Bar */}
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden flex">
                    <div
                      className="h-full bg-[#5cce14]"
                      style={{ width: `${p.safety / totalW}%` }}
                      title={`Safety ${p.safety}`}
                    />
                    <div
                      className="h-full bg-[#38bdf8]"
                      style={{ width: `${p.liquidity / totalW}%` }}
                      title={`Liquidity ${p.liquidity}`}
                    />
                    <div
                      className="h-full bg-[#a855f7]"
                      style={{ width: `${p.momentum / totalW}%` }}
                      title={`Momentum ${p.momentum}`}
                    />
                    <div
                      className="h-full bg-[#f5b13d]"
                      style={{ width: `${p.holders / totalW}%` }}
                      title={`Holders ${p.holders}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#8796a6] tabular-nums">
                    <span>S {p.safety} · L {p.liquidity} · M {p.momentum} · H {p.holders}</span>
                    <span className="text-[#dfe5ec] font-semibold">{row.eval.score}/100</span>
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
                    className="px-2.5 py-1 rounded-lg bg-[#19212a] hover:bg-[#4bcc00] hover:text-[#0b2a00] border border-white/15 text-[#dfe5ec] text-[11px] font-semibold cursor-pointer transition-colors"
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
            <h3 className="text-sm font-semibold text-slate-100">
              Tokenized U.S. Stocks on Solana (xStocks)
            </h3>
            <p className="text-xs text-[#8796a6] mt-0.5">
              Verified Backed Finance SPL contracts — inspect live CoinGecko data and swap directly via Jupiter.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#8796a6]">Verified Mint Match · 24/7 Solana Liquidity</span>
        </div>

        <div className="border border-white/[0.09] rounded-2xl overflow-hidden bg-[#0a0e12]">
          <div className="hidden sm:grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 border-b border-white/[0.09] text-[11px] font-mono text-[#8796a6] tracking-wider">
            <span>XSTOCK ASSET</span>
            <span>PRICE</span>
            <span>24H</span>
            <span className="text-right">ACTION</span>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {SOLANA_XSTOCKS_TOKENS.map((stock) => {
              const livePrice = xstockPricesByMint[stock.mint];
              const chg = livePrice?.priceChange24h ?? null;
              const up = (chg ?? 0) >= 0;
              const isSelected = activeSolanaSpec?.mint === stock.mint;
              return (
                <div
                  key={stock.mint}
                  className={`grid grid-cols-1 sm:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-center gap-3 px-4 py-3.5 transition-colors ${
                    isSelected ? 'bg-[#13191f]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TokenLogo
                      symbol={stock.symbol}
                      mint={stock.mint}
                      imageUrl={stock.logoUrl}
                      size={36}
                      showSolanaVenn
                      ringColor={isSelected ? '#13191f' : '#0a0e12'}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-sm font-semibold text-[#dfe5ec]">{stock.symbol}</span>
                        <span className="text-[10.5px] font-mono font-semibold text-[#d8b8ff] bg-[#a855f7]/15 border border-[#a855f7]/35 rounded px-1.5 py-0.5 whitespace-nowrap">
                          {stock.category === 'Tokenized ETF' ? 'ETF' : 'Stock'} · {stock.issuer}
                        </span>
                      </div>
                      <div className="text-xs text-[#8796a6] truncate mt-0.5">
                        {stock.name} · Tracks {stock.referenceAsset}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-[#dfe5ec]">
                    {livePrice?.priceUsd ? formatPriceUsd(livePrice.priceUsd) : 'Live on chart'}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      chg === null ? 'text-[#8796a6]' : up ? 'text-[#5cce14]' : 'text-[#f0616d]'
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
                      className="px-3 py-1.5 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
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
          <h3 className="text-sm font-semibold text-[#dfe5ec]">Solana Ecosystem Spot Markets</h3>
        </div>

        <div className="rounded-2xl bg-[#0a0e12] border border-white/[0.09] overflow-hidden">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/[0.09] text-[11px] font-mono text-[#8796a6]">
                <th className="py-2.5 px-4 font-medium">TOKEN</th>
                <th className="py-2.5 px-3 font-medium">PRICE</th>
                <th className="py-2.5 px-3 font-medium">24H</th>
                <th className="py-2.5 px-3 font-medium hidden sm:table-cell">24H VOLUME</th>
                <th className="py-2.5 px-4 text-right font-medium">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {CRYPTO_PRESET_PAIRS.map((pair) => {
                const m = ecosystemMarkets.find((row) => row.id === pair.coingeckoId);
                const chg = m?.price_change_percentage_24h ?? null;
                const up = (chg ?? 0) >= 0;
                return (
                  <tr key={pair.id} className="hover:bg-white/[0.03] transition-colors">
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
                          <div className="font-semibold text-sm text-[#dfe5ec]">{pair.symbol}</div>
                          <div className="text-xs text-[#8796a6]">{pair.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-[#dfe5ec]">
                      {m ? formatPriceUsd(m.current_price) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono font-semibold ${
                        chg === null ? 'text-[#8796a6]' : up ? 'text-[#5cce14]' : 'text-[#f0616d]'
                      }`}
                    >
                      {chg !== null ? `${up ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-[#becbda] hidden sm:table-cell">
                      {m?.total_volume ? formatCompactUsd(m.total_volume) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          selectSolanaMint(pair.mint, pair.poolAddress, pair.symbol);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/15 text-[#dfe5ec] text-xs font-semibold cursor-pointer transition-colors"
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
              <h3 className="text-sm font-semibold text-[#dfe5ec]">
                Trending Long-Tail Solana Pools
              </h3>
              <p className="text-xs text-[#8796a6] mt-0.5">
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
                  className="p-3.5 rounded-xl bg-[#0a0e12] hover:bg-[#13191f] border border-white/[0.09] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TokenLogo
                      symbol={pool.baseTokenSymbol || pool.name}
                      mint={pool.baseTokenAddress}
                      imageUrl={pool.baseTokenImageUrl}
                      size={32}
                      ringColor="#0a0e12"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#dfe5ec] truncate">{pool.name}</div>
                      <div className="text-[11px] font-mono text-[#8796a6] mt-0.5 tabular-nums">
                        Liq {formatCompactUsd(pool.reserveUsd)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-semibold text-[#dfe5ec]">
                      {formatPriceUsd(pool.priceUsd)}
                    </div>
                    {typeof chg === 'number' && Number.isFinite(chg) && (
                      <div className={`text-[11px] font-semibold ${up ? 'text-[#5cce14]' : 'text-[#f0616d]'}`}>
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
      className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-[2px] pointer-events-auto select-none"
      onClick={() => {
        soundEngine.playUiClick();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1280px] h-[min(860px,95vh)] rounded-2xl bg-[#0d1217] border border-white/[0.12] shadow-[0_24px_70px_rgba(0,0,0,0.72)] text-[#dfe5ec] flex flex-col overflow-hidden"
      >
        {/* 1. CLEAN 3-ZONE TOP HEADER (CoinGecko Onchain Dark Theme) */}
        <header className="shrink-0 h-14 px-5 border-b border-white/[0.09] bg-[#13191f] flex items-center justify-between gap-6">
          {/* Zone 1: Clickable Cerria × CoinGecko Brand Mark -> CoinGecko / GeckoTerminal */}
          <a
            href={
              ohlcvPoolAddress
                ? `https://www.geckoterminal.com/solana/pools/${ohlcvPoolAddress}?utm_source=cerria&utm_medium=referral`
                : 'https://www.geckoterminal.com/solana/pools?utm_source=cerria&utm_medium=referral'
            }
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => soundEngine.playUiClick()}
            title="Open CoinGecko GeckoTerminal (Solana)"
            data-dex-coingecko-brand-link="true"
            className="group flex items-center gap-2.5 shrink-0 px-2 py-1 -ml-2 rounded-xl hover:bg-white/[0.06] transition-colors cursor-pointer no-underline"
          >
            <span className="w-8 h-8 rounded-lg bg-[#8dc63f]/15 border border-[#8dc63f]/40 flex items-center justify-center shrink-0 group-hover:border-[#5cce14]/70 transition-colors">
              <img
                src="/assets/branding/coingecko-logo.svg"
                alt="CoinGecko"
                width={20}
                height={20}
                className="w-5 h-5 rounded-full"
              />
            </span>
            <span className="text-sm font-bold tracking-tight text-[#dfe5ec] group-hover:text-[#5cce14] transition-colors whitespace-nowrap inline-flex items-center gap-1.5">
              <span>Cerria × CoinGecko</span>
              <ExternalLink className="w-3 h-3 text-[#8796a6] group-hover:text-[#5cce14] transition-colors" aria-hidden="true" />
            </span>
          </a>

          {/* Zone 2: Clean single-line text navigation */}
          <nav aria-label="DEX navigation" className="flex items-center gap-6 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'wallet', label: 'Wallet & Portfolio', icon: Wallet },
                { id: 'trade', label: 'Trade & Chart', icon: TrendingUp },
                { id: 'discover', label: 'Screener & xStocks', icon: Compass },
              ] as const
            ).map((item) => {
              const active = topTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-dex-top-tab={item.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTopTab(item.id);
                  }}
                  className={`h-14 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#5cce14] text-[#dfe5ec]'
                      : 'border-transparent text-[#8796a6] hover:text-[#dfe5ec]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Refresh, Wallet, Close */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTriggerRefresh}
              aria-label="Refresh CoinGecko market data"
              title="Refresh live CoinGecko data"
              className="w-8 h-8 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#becbda] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshingFeed || ohlcvLoading ? 'animate-spin text-[#5cce14]' : ''}`}
                aria-hidden="true"
              />
            </button>

            {/* Live Network Indicator Pill (Always visible even before wallet connect!) */}
            {(() => {
              const isCityDevnet =
                topTab === 'trade' && swapMode !== 'jupiter' && SOLANA_CONFIG.cluster === 'devnet';
              return (
                <span
                  data-dex-network-pill="true"
                  title={
                    isCityDevnet
                      ? 'City RESPITE top-ups run on Solana Devnet while CoinGecko & Jupiter run on Mainnet'
                      : 'Live Solana Mainnet — CoinGecko Onchain data & Jupiter Ultra swaps'
                  }
                  className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                    isCityDevnet
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                      : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isCityDevnet ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                    }`}
                  />
                  <span>{isCityDevnet ? 'Devnet (Game)' : 'Mainnet'}</span>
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
              className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                walletConnected
                  ? 'bg-[#19212a] hover:bg-white/10 text-[#dfe5ec] border border-white/15'
                  : 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {walletConnected ? shortenWalletLabel(playerNearAccount) : 'Connect Solana'}
              </span>
            </button>

            <button
              type="button"
              data-dex-close-btn="true"
              aria-label="Close Cerria DEX"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="w-8 h-8 rounded-lg bg-[#19212a] hover:bg-[#f0616d]/25 border border-white/[0.12] text-[#becbda] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* FULL-WIDTH CONSUMER WALLET VIEW WHEN ON WALLET & PORTFOLIO TAB */}
        {topTab === 'wallet' ? (
          <ConsumerWalletView
            connectedWalletAddress={
              walletConnected && isValidSolanaAddress(playerNearAccount) ? playerNearAccount : null
            }
            onConnectWallet={onConnectWallet}
            onSelectTokenForTrade={(mint, pool, sym) => {
              selectSolanaMint(mint, pool, sym);
            }}
          />
        ) : (
        <>
        {/* 2. CALM ASSET SELECTOR & TELEMETRY TOOLBAR */}
        <div className="shrink-0 px-5 py-2.5 border-b border-white/[0.09] bg-[#0a0e12] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Category Segmented Switcher: xStocks (RWA) | Solana Crypto | City */}
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#13191f] border border-white/[0.09] shrink-0">
                {(
                  [
                    { id: 'xstocks', label: 'xStocks (RWA)' },
                    { id: 'crypto', label: 'Solana Crypto' },
                    { id: 'city', label: 'City Token' },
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
                      } else if (cat.id === 'crypto' && (activePair === 'respite_sol' || activePair.endsWith('x_usdc'))) {
                        setActivePair('sol_usdc');
                        setTopTab('trade');
                      } else if (cat.id === 'city') {
                        setActivePair('respite_sol');
                        setTopTab('trade');
                      }
                      setHoveredCandleIdx(null);
                    }}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      assetCategory === cat.id
                        ? 'bg-[#19212a] text-[#dfe5ec]'
                        : 'text-[#8796a6] hover:text-[#dfe5ec]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Active Category Pairs WITH CLEAR TOKEN LOGOS */}
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar">
                {assetCategory === 'city' ? (
                  <button
                    type="button"
                    data-dex-pair="respite_sol"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePair('respite_sol');
                      setTopTab('trade');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePair === 'respite_sol'
                        ? 'bg-[#4bcc00]/14 text-[#5cce14] border-[#5cce14]/45'
                        : 'bg-[#13191f] text-[#becbda] hover:text-white border-white/[0.09]'
                    }`}
                  >
                    RESPITE / SOL
                  </button>
                ) : (
                  visibleCategoryPairs.map((pair) => (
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
                      className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
                        activePair === pair.id
                          ? 'bg-[#4bcc00]/14 text-[#dfe5ec] border-[#5cce14]/50'
                          : 'bg-[#13191f] text-[#becbda] hover:text-white border-white/[0.09]'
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
                  ))
                )}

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
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
                      activePair === 'custom_solana'
                        ? 'bg-[#4bcc00]/14 text-[#dfe5ec] border-[#5cce14]/50'
                        : 'bg-[#13191f] text-[#becbda] hover:text-white border-white/[0.09]'
                    }`}
                  >
                    <TokenLogo
                      symbol={
                        activeTokenCheck?.address === customToken.mint
                          ? activeTokenCheck.symbol
                          : customToken.symbol
                      }
                      mint={customToken.mint}
                      imageUrl={activeTokenCheck?.address === customToken.mint ? activeTokenCheck.imageUrl : null}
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

            {/* Clean Search / Paste Mint Input */}
            <form onSubmit={handlePairSearchSubmit} className="flex items-center gap-1.5">
              <div className="h-8 w-64 sm:w-72 px-2.5 rounded-lg bg-[#13191f] border border-white/[0.12] focus-within:border-[#5cce14] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-[#8796a6] shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={pairSearchInput}
                  onChange={(e) => setPairSearchInput(e.target.value)}
                  placeholder="Search token, xStock, or paste mint..."
                  aria-label="Search Solana token or paste mint address"
                  data-dex-mint-search="true"
                  className="flex-1 min-w-0 h-full bg-transparent text-xs text-[#dfe5ec] placeholder:text-[#5b6876] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={pairSearchBusy}
                className="h-8 px-3 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
              >
                {pairSearchBusy ? '...' : 'Go'}
              </button>
            </form>
          </div>

          {/* Search Results Dropdown WITH LOGOS */}
          {(pairSearchResults.length > 0 || pairSearchError) && (
            <div className="rounded-xl bg-[#13191f] border border-white/[0.12] p-2 space-y-1">
              {pairSearchError ? (
                <div className="px-2 py-1 text-xs text-[#f5b13d]">{pairSearchError}</div>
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
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-2.5 text-left text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TokenLogo
                        symbol={pool.baseTokenSymbol || pool.name}
                        mint={pool.baseTokenAddress}
                        imageUrl={pool.baseTokenImageUrl}
                        size={26}
                        ringColor="#13191f"
                      />
                      <span className="font-semibold text-[#dfe5ec] truncate">
                        {pool.name}
                        <span className="ml-2 font-mono text-[11px] text-[#8796a6]">
                          {pool.baseTokenAddress ? formatShortSolanaAddress(pool.baseTokenAddress) : ''}
                        </span>
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#5cce14] tabular-nums shrink-0">
                      Liq {formatCompactUsd(pool.reserveUsd)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Clean Unboxed Telemetry Row WITH CLEAR TOKEN LOGO */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-2 border-t border-white/[0.08] text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {activeSolanaSpec && (
                <div className="flex items-center gap-3 pr-2 border-r border-white/[0.09]">
                  <TokenLogo
                    symbol={activeSolanaSpec.symbol}
                    mint={activeSolanaSpec.mint}
                    imageUrl={activeTokenCheck?.imageUrl ?? activeSolanaSpec.xstock?.logoUrl}
                    size={36}
                    showSolanaVenn={Boolean(activeSolanaSpec.xstock)}
                    ringColor="#0a0e12"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#dfe5ec] leading-tight">
                      {activeSolanaSpec.symbol}
                    </div>
                    <div className="text-[11px] text-[#8796a6] leading-tight mt-0.5">
                      {activeSolanaSpec.xstock?.name ?? activeSolanaSpec.name}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] text-[#8796a6]">
                  {isSolanaTokenPair ? 'Spot Price' : 'City Rate'}
                </div>
                <div className="text-sm font-bold font-mono text-[#dfe5ec]">
                  {isSolanaTokenPair
                    ? formatPriceUsd(chartStats.currentPrice, activePair)
                    : `${solPerRespite.toFixed(5)} SOL`}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#8796a6]">24h Change</div>
                <div
                  className={`text-sm font-bold font-mono ${
                    isOverallPositive ? 'text-[#5cce14]' : 'text-[#f0616d]'
                  }`}
                >
                  {isOverallPositive ? '+' : ''}
                  {chartStats.pct24h.toFixed(2)}%
                </div>
              </div>

              {isSolanaTokenPair ? (
                <>
                  <div>
                    <div className="text-[11px] text-[#8796a6]">24h Volume</div>
                    <div className="text-xs font-semibold font-mono text-[#dfe5ec] mt-0.5">
                      {formatCompactUsd(volume24hDisplay)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#8796a6]">Liquidity</div>
                    <div className="text-xs font-semibold font-mono text-[#dfe5ec] mt-0.5">
                      {formatCompactUsd(liquidityDisplay)}
                    </div>
                  </div>
                  {activeSafety && (
                    <div>
                      <div className="text-[11px] text-[#8796a6]">Pre-Swap Safety</div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setTopTab('trade');
                          setBottomTab('safety');
                        }}
                        className={`text-xs font-semibold mt-0.5 inline-flex items-center gap-1 cursor-pointer hover:underline ${
                          activeSafety.tone === 'emerald'
                            ? 'text-[#5cce14]'
                            : activeSafety.tone === 'amber'
                              ? 'text-[#f5b13d]'
                              : 'text-[#f0616d]'
                        }`}
                      >
                        <span>{activeSafety.verdict}</span>
                        <span className="font-mono opacity-80">({activeSafety.score}/100)</span>
                      </button>
                    </div>
                  )}
                  {activeSolanaSpec?.xstock && (
                    <div>
                      <div className="text-[11px] text-[#8796a6]">Verified RWA</div>
                      <div className="text-xs font-semibold text-[#d8b8ff] mt-0.5 inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {activeSolanaSpec.xstock.issuer} · {activeSolanaSpec.xstock.referenceAsset}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <div className="text-[11px] text-[#8796a6]">Live CoinGecko Anchor</div>
                  <div className="text-xs font-semibold text-[#dfe5ec] mt-0.5">
                    1 SOL ≈ {respiteRatePerSol.toLocaleString()} RESPITE ($
                    {DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)}/R)
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] text-[#8796a6]">Solana Mint</div>
                <div className="flex items-center gap-1.5 text-xs font-mono text-[#becbda] mt-0.5">
                  <a
                    href={getSolscanTokenUrl(activeAddressForCopy, 'mainnet-beta')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#5cce14] transition-colors"
                  >
                    {formatShortSolanaAddress(activeAddressForCopy, 5, 5)}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyMint}
                    aria-label="Copy Solana mint address"
                    className="text-[#8796a6] hover:text-white cursor-pointer"
                  >
                    {copiedMint ? (
                      <Check className="w-3.5 h-3.5 text-[#5cce14]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-[#8796a6] whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5cce14]" aria-hidden="true" />
              <span>Solana Mainnet · CoinGecko Onchain</span>
            </div>
          </div>
        </div>

        {/* 3. MAIN TWO-COLUMN WORKSPACE */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_372px]">
          {/* LEFT WORKSPACE */}
          <div className="min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/[0.09] bg-[#0d1217] overflow-y-auto">
            {topTab === 'trade' && (
              <>
                {/* Candlestick Chart Section */}
                <section className="shrink-0 p-4 border-b border-white/[0.09] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                      <span className="font-semibold text-[#dfe5ec]">{activePairTitle}</span>
                      {activeSolanaSpec?.xstock && (
                        <span className="text-[11px] text-[#d8b8ff]">
                          · {activeSolanaSpec.xstock.name}
                        </span>
                      )}
                      {inspectedCandle && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400">
                            O{' '}
                            <span
                              className={
                                isInspectedBull
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-rose-400 font-semibold'
                              }
                            >
                              {formatPriceUsd(inspectedCandle.open, activePair)}
                            </span>
                          </span>
                          <span className="text-slate-400">
                            H{' '}
                            <span
                              className={
                                isInspectedBull
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-rose-400 font-semibold'
                              }
                            >
                              {formatPriceUsd(inspectedCandle.high, activePair)}
                            </span>
                          </span>
                          <span className="text-slate-400">
                            L{' '}
                            <span
                              className={
                                isInspectedBull
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-rose-400 font-semibold'
                              }
                            >
                              {formatPriceUsd(inspectedCandle.low, activePair)}
                            </span>
                          </span>
                          <span className="text-slate-400">
                            C{' '}
                            <span
                              className={
                                isInspectedBull
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-rose-400 font-semibold'
                              }
                            >
                              {formatPriceUsd(inspectedCandle.close, activePair)}
                            </span>
                          </span>
                          <span className="text-slate-400">
                            Vol{' '}
                            <span className="text-slate-200 font-semibold">
                              {formatCompactNumber(inspectedCandle.volume)}
                            </span>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Timeframe Switcher */}
                    <div className="flex items-center gap-1">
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
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            timeframe === tf
                              ? 'bg-slate-700/90 text-white'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Candlestick + Volume SVG */}
                  <div className="relative rounded-xl bg-[#0c111b] border border-slate-800 overflow-hidden">
                    {isSolanaTokenPair && ohlcvLoading && candles.length === 0 ? (
                      <div className="h-[250px] sm:h-[275px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                        <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" aria-hidden="true" />
                        <span>Loading live CoinGecko OHLCV candles...</span>
                      </div>
                    ) : isSolanaTokenPair && candles.length === 0 ? (
                      <div className="h-[250px] sm:h-[275px] flex flex-col items-center justify-center gap-2.5 px-4 text-center text-xs text-slate-400">
                        <div>{ohlcvError || 'No OHLCV candles available for this timeframe yet.'}</div>
                        <button
                          type="button"
                          onClick={handleTriggerRefresh}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-200 font-semibold cursor-pointer"
                        >
                          Retry Live Chart
                        </button>
                      </div>
                    ) : (
                      <svg
                        ref={chartSvgRef}
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        onMouseMove={handleChartPointerMove}
                        onMouseLeave={() => setHoveredCandleIdx(null)}
                        className="w-full h-[250px] sm:h-[275px] block select-none cursor-crosshair"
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
                                stroke="rgba(148,163,184,0.1)"
                                strokeWidth="1"
                              />
                              <text
                                x={svgW - padRight + 8}
                                y={y + 3.5}
                                fill="rgba(148,163,184,0.72)"
                                fontSize="9.5"
                                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              >
                                {formatPriceUsd(val, activePair)}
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
                                  stroke="rgba(148,163,184,0.06)"
                                  strokeWidth="1"
                                />
                                <text
                                  x={cx}
                                  y={svgH - 6}
                                  textAnchor="middle"
                                  fill="rgba(148,163,184,0.65)"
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
                          stroke="rgba(148,163,184,0.12)"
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
                                  fill="rgba(148,163,184,0.08)"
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
                            fill="#94a3b8"
                            fontSize="9"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            H {formatPriceUsd(highCandle.high, activePair)}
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
                            fill="#94a3b8"
                            fontSize="9"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            L {formatPriceUsd(lowCandle.low, activePair)}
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
                          {formatPriceUsd(chartStats.currentPrice, activePair)}
                        </text>

                        {hoveredCandleIdx !== null && candles[hoveredCandleIdx] && (
                          <line
                            x1={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                            y1={padTop}
                            x2={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                            y2={volTop + volPlotH}
                            stroke="rgba(226,232,240,0.32)"
                            strokeDasharray="2 2"
                            pointerEvents="none"
                          />
                        )}
                      </svg>
                    )}

                    {/* Chart Attribution Footer */}
                    <div className="px-3.5 py-2 border-t border-slate-800 bg-[#0e131d] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 text-slate-400 min-w-0">
                        {isSolanaTokenPair ? (
                          <>
                            <span>
                              {ohlcvPoolAddress
                                ? `Pool ${formatShortSolanaAddress(ohlcvPoolAddress)}`
                                : 'Live Solana OHLCV'}
                            </span>
                            {ohlcvStale && <span className="text-amber-300">· Cached</span>}
                          </>
                        ) : (
                          <span>City Exchange · Live CoinGecko SOL/USD Reference</span>
                        )}
                      </div>
                      <CoinGeckoAttributionBadge variant="onchain" compact />
                    </div>
                  </div>
                </section>

                {/* Lower 2-Tab Intelligence Section: Live Swaps | Pre-Swap Safety */}
                <section className="flex-1 min-h-0 flex flex-col">
                  <div className="shrink-0 px-5 border-b border-slate-800 flex items-center gap-5">
                    <button
                      type="button"
                      data-dex-bottom-tab="swaps"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setBottomTab('swaps');
                      }}
                      className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                        bottomTab === 'swaps'
                          ? 'border-emerald-400 text-slate-100'
                          : 'border-transparent text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {isSolanaTokenPair
                        ? `Live Swaps (${livePoolTrades.length})`
                        : `City Swaps (${rawCityTx.length})`}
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
                          ? 'border-emerald-400 text-slate-100'
                          : 'border-transparent text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      Pre-Swap Safety Check
                      {activeSafety ? ` · ${activeSafety.score}/100` : ''}
                    </button>
                  </div>

                  <div className="flex-1 p-5 overflow-y-auto">
                    {bottomTab === 'swaps' ? renderLiveSwapsTable() : renderPreSwapSafetyPanel()}
                  </div>
                </section>
              </>
            )}

            {topTab === 'discover' && (
              <div className="flex-1 p-5 overflow-y-auto">{renderDiscoverSection()}</div>
            )}
          </div>

          {/* RIGHT EXECUTION PANEL */}
          <aside className="min-h-0 overflow-y-auto p-3.5 space-y-3 bg-[#0a0e12] flex flex-col">
            {/* Momentum & Buy Pressure */}
            <div className="shrink-0 p-3 rounded-xl bg-[#161e2e] border border-slate-700/55 space-y-2 tabular-nums">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-3">
                  <span>
                    <span className="text-slate-400 mr-1">5m</span>
                    <span className={`font-semibold ${chartStats.pct5m >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {chartStats.pct5m >= 0 ? '+' : ''}
                      {chartStats.pct5m.toFixed(1)}%
                    </span>
                  </span>
                  <span>
                    <span className="text-slate-400 mr-1">1h</span>
                    <span className={`font-semibold ${chartStats.pct1h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {chartStats.pct1h >= 0 ? '+' : ''}
                      {chartStats.pct1h.toFixed(1)}%
                    </span>
                  </span>
                  <span>
                    <span className="text-slate-400 mr-1">24h</span>
                    <span className={`font-semibold ${chartStats.pct24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {chartStats.pct24h >= 0 ? '+' : ''}
                      {chartStats.pct24h.toFixed(1)}%
                    </span>
                  </span>
                </div>
                <span className="font-semibold text-emerald-400 shrink-0">{buyPct}% Buy</span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="h-1.5 flex-1 rounded-full bg-rose-500/35 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${buyPct}%` }}
                  />
                </div>
                <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="w-16 h-4 shrink-0 overflow-visible">
                  {sparkLinePath && (
                    <path
                      d={sparkLinePath}
                      fill="none"
                      stroke={isOverallPositive ? '#10b981' : '#f43f5e'}
                      strokeWidth="2"
                    />
                  )}
                </svg>
              </div>
            </div>

            {/* Execution Terminal: Jupiter Official Swap | City RESPITE */}
            <div className="shrink-0 p-3 rounded-xl bg-[#161e2e] border border-slate-700/55 space-y-2.5 flex flex-col overflow-hidden">
              <div className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0f1520] border border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSwapMode('jupiter');
                    if (!isSolanaTokenPair) {
                      setAssetCategory('crypto');
                      setActivePair('sol_usdc');
                    }
                  }}
                  className={`py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                    swapMode === 'jupiter'
                      ? 'bg-slate-700/90 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  Jupiter Swap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSwapMode('respite_topup');
                  }}
                  className={`py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                    swapMode === 'respite_topup'
                      ? 'bg-slate-700/90 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  City RESPITE
                </button>
              </div>

              {swapMode === 'jupiter' && activeSolanaSpec ? (
                <div className="shrink-0 flex flex-col gap-2" data-dex-jupiter-swap="true">
                  {isDevnetCluster && (
                    <div
                      data-dex-devnet-jupiter-notice="true"
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/30 text-[10.5px] text-amber-100 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <strong className="text-amber-200">Devnet:</strong> Jupiter executes on Mainnet
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSwapMode('respite_topup');
                        }}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        City RESPITE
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
                          ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                          : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                      }`}
                    >
                      <div>{jupiterFeedback.text}</div>
                      {jupiterFeedback.txSig && (
                        <a
                          href={getSolscanTxUrl(jupiterFeedback.txSig, 'mainnet-beta')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline font-mono"
                        >
                          <span>View on Solscan</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#8796a6] tabular-nums">
                    <span>SOL → RESPITE ({respiteBalance.toLocaleString()} R)</span>
                    <span>Avail: {effectiveSolBalance.toFixed(4)} SOL</span>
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
                      className="w-full h-10 pl-3 pr-14 rounded-xl bg-[#0e131d] border border-slate-700/75 focus:border-emerald-400/70 text-sm font-bold text-slate-100 tabular-nums focus:outline-none"
                    />
                    <span className="absolute right-3 text-xs font-bold text-sky-300 pointer-events-none">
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
                        className="py-1.5 rounded-lg bg-[#0e131d] hover:bg-slate-800 border border-slate-700/60 text-[10.5px] font-semibold text-slate-300 tabular-nums cursor-pointer transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="px-3 py-2.5 rounded-xl bg-[#0e131d] border border-slate-800 space-y-1 text-xs tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Receive</span>
                      <span data-dex-swap-output="true" className="font-bold text-emerald-300">
                        +{estimatedRespiteOutput.toLocaleString()} RESPITE
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                      <span>1 SOL ≈ {respiteRatePerSol.toLocaleString()} RESPITE</span>
                      <span>≈ ${(parsedSwapInput * effectiveSolUsd).toFixed(2)}</span>
                    </div>
                  </div>

                  {!walletConnected && (
                    <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                      <span>Connect Solana wallet to top up.</span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onConnectWallet();
                        }}
                        className="px-2.5 py-1 rounded-md bg-emerald-500 text-slate-950 font-semibold cursor-pointer shrink-0"
                      >
                        Connect
                      </button>
                    </div>
                  )}

                  {exceedsKnownSolBalance && (
                    <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-[11px] text-rose-200">
                      Insufficient SOL ({effectiveSolBalance.toFixed(4)} SOL available).
                    </div>
                  )}

                  {swapErrorText && (
                    <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-[11px] text-rose-200">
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
                      } finally {
                        setIsSwapping(false);
                      }
                    }}
                    className={`w-full h-10 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all ${
                      canExecuteRespiteTopUp
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer active:scale-[0.99]'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isSwapping
                        ? 'Confirming on Solana...'
                        : `Get ${estimatedRespiteOutput.toLocaleString()} RESPITE`}
                    </span>
                  </button>

                  {lastSwapReceipt && (
                    <div
                      data-dex-swap-receipt="true"
                      className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-200 space-y-1"
                    >
                      <div className="font-semibold">
                        Swapped {lastSwapReceipt.solAmount ?? lastSwapReceipt.nearAmount ?? parsedSwapInput} SOL → +
                        {lastSwapReceipt.respiteAmount.toLocaleString()} RESPITE
                      </div>
                      {lastSwapReceipt.txHash && (
                        <a
                          href={getSolscanTxUrl(lastSwapReceipt.txHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline font-mono"
                        >
                          <span>View Tx on Solscan</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Solana Asset Info Card (Clean, zero game-item clutter) */}
            <div className="shrink-0 p-3.5 rounded-xl bg-[#161e2e] border border-slate-700/55 space-y-2.5 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-200 font-semibold">
                <span>Solana Market Info</span>
                <span className="text-[11px] text-slate-400 font-mono">SPL</span>
              </div>
              <div className="grid grid-cols-2 gap-y-2 text-[11.5px] text-slate-400">
                <span>Network</span>
                <span className="text-right font-semibold text-slate-100">{networkLabel}</span>
                <span>Execution</span>
                <span className="text-right font-semibold text-slate-100">Jupiter Aggregator</span>
                {activeSolanaSpec?.xstock ? (
                  <>
                    <span>RWA Issuer</span>
                    <span className="text-right font-semibold text-sky-300">
                      {activeSolanaSpec.xstock.issuer}
                    </span>
                  </>
                ) : (
                  <>
                    <span>SOL Reference</span>
                    <span className="text-right font-semibold text-slate-100">
                      ${effectiveSolUsd.toFixed(2)}
                    </span>
                  </>
                )}
                <span>Est. Network Fee</span>
                <span className="text-right font-semibold text-slate-100">&lt; $0.001</span>
              </div>
            </div>
          </aside>
        </div>
        </>
        )}
      </div>
    </div>
  );
};

export default DexMarketplaceModal;
