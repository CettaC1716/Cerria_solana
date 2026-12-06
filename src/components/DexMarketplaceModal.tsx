import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Fish,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  MERCHANT_CATALOG_ITEMS,
  type MerchantAgentMarketState,
  type MerchantCatalogItem,
  evaluateMerchantItemQuote,
} from '../game/cerriaMerchantPricing';
import {
  getFishSpeciesRespiteStandardPrice,
  type CaughtFishItem,
  type FishNftMarketplaceListing,
} from '../game/cerriaFishingMarket';
import {
  fetchSolanaEcosystemMarkets,
  fetchSolanaOhlcv,
  fetchSolanaPoolTrades,
  fetchSolanaTokenDetail,
  isValidSolanaMintAddress,
  searchSolanaPools,
  type CoinGeckoOhlcvTimeframe,
  type CoinGeckoPoolSummary,
  type CoinGeckoPoolTrade,
  type CoinGeckoTokenDetail,
} from '../lib/coingecko';
import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  SOLANA_CONFIG,
  SOLANA_KNOWN_MINTS,
  computeRespitePerSol,
  formatShortSolanaAddress,
  getSolscanTokenUrl,
  getSolscanTxUrl,
  isValidSolanaAddress,
  respiteToSol,
  respiteToUsd,
} from '../lib/solanaConfig';
import {
  type DbMarketTransactionRow,
  type FishNftMarketSalesStats,
  fetchMarketTransactionsFromSupabase,
  subscribeToMarketTransactions,
} from '../lib/supabaseClient';
import { formatCompactUsd } from '../lib/tokenSafetyScore';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import {
  Fish3dPreviewModal,
  Fish3dThumbnail,
  type Fish3dPreviewSpec,
} from './Fish3dPreviewModal';
import {
  Furniture3dPreviewModal,
  type Furniture3dPreviewSpec,
} from './Furniture3dPreviewModal';

type DexTopTab = 'chart' | 'marketplace' | 'portfolio';
type DexBottomTab = 'trades' | 'fish_nfts' | 'collector_nfts' | 'portfolio';
type DexPresetPairId =
  | 'sol_usdc'
  | 'jup_usdc'
  | 'bonk_usdc'
  | 'wif_usdc'
  | 'jto_usdc'
  | 'respite_sol'
  | 'nft_market'
  | 'custom_solana';
type DexTimeframeId = '5m' | '15m' | '1H' | '1D' | 'All';

interface SolanaPresetPairSpec {
  id: Exclude<DexPresetPairId, 'respite_sol' | 'nft_market' | 'custom_solana'>;
  label: string;
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  coingeckoId: string;
}

const SOLANA_PRESET_PAIRS: readonly SolanaPresetPairSpec[] = [
  {
    id: 'sol_usdc',
    label: 'SOL / USDC',
    symbol: 'SOL',
    name: 'Solana',
    mint: SOLANA_KNOWN_MINTS.WSOL,
    decimals: 9,
    coingeckoId: 'solana',
  },
  {
    id: 'jup_usdc',
    label: 'JUP / USDC',
    symbol: 'JUP',
    name: 'Jupiter',
    mint: SOLANA_KNOWN_MINTS.JUP,
    decimals: 6,
    coingeckoId: 'jupiter-exchange-solana',
  },
  {
    id: 'bonk_usdc',
    label: 'BONK / USDC',
    symbol: 'BONK',
    name: 'Bonk',
    mint: SOLANA_KNOWN_MINTS.BONK,
    decimals: 5,
    coingeckoId: 'bonk',
  },
  {
    id: 'wif_usdc',
    label: 'WIF / USDC',
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: SOLANA_KNOWN_MINTS.WIF,
    decimals: 6,
    coingeckoId: 'dogwifcoin',
  },
  {
    id: 'jto_usdc',
    label: 'JTO / USDC',
    symbol: 'JTO',
    name: 'Jito',
    mint: SOLANA_KNOWN_MINTS.JTO,
    decimals: 9,
    coingeckoId: 'jito-governance-token',
  },
] as const;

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
  marketState: MerchantAgentMarketState;
  ownedItemIds: string[];
  caughtFishBucket: CaughtFishItem[];
  fishMarketListings: FishNftMarketplaceListing[];
  fishSalesStats?: FishNftMarketSalesStats | null;
  onConnectWallet: () => void;
  onSwapNearAndRespite: (
    direction: 'near_to_respite' | 'respite_to_near',
    inputAmount: number,
  ) => Promise<DexSwapReceipt | null>;
  onBuyMerchantItem: (
    item: MerchantCatalogItem,
    exactPricePaid: number,
  ) => Promise<{ ok: boolean; txHash?: string }>;
  onMintFishAsNft?: (fish: CaughtFishItem) => Promise<boolean>;
  onListFishNftOnMarket?: (
    fish: CaughtFishItem,
    priceRespite: number,
  ) => Promise<boolean>;
  onBuyFishNftFromMarket?: (
    listing: FishNftMarketplaceListing,
  ) => Promise<boolean>;
  onRefreshMarket?: () => void;
  // Optional Solana Phase 3/4 props (100% backward-compatible with App.tsx)
  initialTokenMint?: string | null;
  initialPoolAddress?: string | null;
  solBalance?: number;
  usdcBalance?: number;
  onExecuteSolanaSwap?: (params: {
    inputMint: string;
    outputMint: string;
    inputAmount: number;
    side: 'buy' | 'sell';
    symbol: string;
    quote: JupiterQuoteSummary;
  }) => Promise<{ ok: boolean; txSignature?: string; error?: string }>;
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
  All: 48 * 60 * 60 * 1000,
};

function formatCompactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 10_000) return `${(val / 1_000).toFixed(1)}K`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(2)}K`;
  if (val >= 100) return val.toFixed(1);
  if (val >= 1) return val.toFixed(2);
  return val.toFixed(4);
}

function formatPriceAxis(val: number, pair: DexPresetPairId): string {
  if (!Number.isFinite(val)) return '0';
  if (pair === 'respite_sol') {
    return val.toFixed(5);
  }
  if (pair === 'nft_market') {
    return val >= 100 ? val.toFixed(1) : val.toFixed(2);
  }
  if (val >= 1000) return `$${val.toFixed(1)}`;
  if (val >= 1) return `$${val.toFixed(3)}`;
  if (val >= 0.01) return `$${val.toFixed(4)}`;
  if (val >= 0.0001) return `$${val.toFixed(6)}`;
  return `$${val.toExponential(2)}`;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function shortenWalletLabel(account: string): string {
  const trimmed = account.trim();
  if (!trimmed) return 'Solana Wallet';
  if (isValidSolanaAddress(trimmed)) {
    return formatShortSolanaAddress(trimmed, 5, 5);
  }
  if (trimmed.length <= 18) return trimmed;
  return `${trimmed.slice(0, 8)}..${trimmed.slice(-6)}`;
}

function formatCandleLabel(ms: number, tf: DexTimeframeId): string {
  const d = new Date(ms);
  if (tf === '1D' || tf === 'All') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isCryptoTransactionRow(row: DbMarketTransactionRow): boolean {
  const cur = String(row.currency || '').toUpperCase();
  if (cur === 'RESPITE' || cur === 'SOL' || cur === 'USDC' || cur === 'NEAR') {
    return true;
  }
  const action = row.action_type.toUpperCase();
  return (
    action === 'BUY_FISH_NFT' ||
    action === 'LIST_FISH_NFT' ||
    action === 'MINT_FISH_NFT'
  );
}

function getTradeDisplayInfo(
  row: DbMarketTransactionRow,
  solPerRespite: number,
  respitePerSol: number,
): {
  typeLabel: string;
  isPositive: boolean;
  assetLabel: string;
  priceDisplay: string;
  amountDisplay: string;
  totalRespite: number;
} {
  const action = row.action_type.toUpperCase();
  if (action === 'EXCHANGE' && row.currency === 'RESPITE') {
    const respiteAmt = Math.max(0, Number(row.amount || 0));
    const solPaid =
      row.unit_price > 0
        ? Number(row.unit_price)
        : Number((respiteAmt / Math.max(1, respitePerSol)).toFixed(4));
    return {
      typeLabel: 'Swap Buy',
      isPositive: true,
      assetLabel: 'RESPITE / SOL',
      priceDisplay: `${solPerRespite.toFixed(5)} SOL`,
      amountDisplay: `${respiteAmt.toLocaleString()} R`,
      totalRespite: respiteAmt || Math.round(solPaid * respitePerSol),
    };
  }
  if (action === 'BUY_FISH_NFT') {
    const price = Math.max(1, Number(row.unit_price || row.amount || 0));
    return {
      typeLabel: 'Buy Collectible',
      isPositive: true,
      assetLabel: row.item_id ? `Fish: ${row.item_id.replace(/_/g, ' ')}` : 'Fish Collectible',
      priceDisplay: `${price.toLocaleString()} R`,
      amountDisplay: '1',
      totalRespite: price,
    };
  }
  if (action === 'LIST_FISH_NFT') {
    const price = Math.max(1, Number(row.unit_price || row.amount || 0));
    return {
      typeLabel: 'List Collectible',
      isPositive: false,
      assetLabel: row.item_id ? `Fish: ${row.item_id.replace(/_/g, ' ')}` : 'Fish Collectible',
      priceDisplay: `${price.toLocaleString()} R`,
      amountDisplay: '1',
      totalRespite: price,
    };
  }
  if (action === 'UNLIST_FISH_NFT') {
    const price = Math.max(0, Number(row.unit_price || 0));
    return {
      typeLabel: 'Unlist',
      isPositive: false,
      assetLabel: row.item_id ? `Fish: ${row.item_id.replace(/_/g, ' ')}` : 'Fish Collectible',
      priceDisplay: `${price.toLocaleString()} R`,
      amountDisplay: '1',
      totalRespite: price,
    };
  }
  if (action === 'SELL_ITEM') {
    const refund = Math.max(1, Number(row.unit_price || 0));
    return {
      typeLabel: 'Sell Item',
      isPositive: false,
      assetLabel: row.item_id ? row.item_id.replace(/_/g, ' ') : 'City Collectible',
      priceDisplay: `${refund.toLocaleString()} R`,
      amountDisplay: `${Math.max(1, row.amount || 1)}`,
      totalRespite: refund,
    };
  }
  const unitPrice = Math.max(1, Number(row.unit_price || row.amount || 0));
  const qty = Math.max(1, Number(row.amount || 1));
  return {
    typeLabel: 'Buy Collectible',
    isPositive: true,
    assetLabel: row.item_id ? row.item_id.replace(/_/g, ' ') : 'Solana Asset',
    priceDisplay: `${unitPrice.toLocaleString()} R`,
    amountDisplay: `${qty}`,
    totalRespite: unitPrice,
  };
}

export const DexMarketplaceModal: React.FC<DexMarketplaceModalProps> = ({
  isOpen,
  onClose,
  walletConnected,
  playerNearAccount,
  nearTestnetBalance,
  respiteBalance,
  marketState,
  ownedItemIds,
  caughtFishBucket,
  fishMarketListings,
  fishSalesStats,
  onConnectWallet,
  onSwapNearAndRespite,
  onBuyMerchantItem,
  onMintFishAsNft,
  onListFishNftOnMarket,
  onBuyFishNftFromMarket,
  onRefreshMarket,
  initialTokenMint,
  initialPoolAddress,
  solBalance,
  usdcBalance = 0,
  onExecuteSolanaSwap,
}) => {
  const effectiveSolBalance = solBalance ?? nearTestnetBalance;
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

  const [topTab, setTopTab] = useState<DexTopTab>('chart');
  const [bottomTab, setBottomTab] = useState<DexBottomTab>('trades');
  const [activePair, setActivePair] = useState<DexPresetPairId>('sol_usdc');
  const [timeframe, setTimeframe] = useState<DexTimeframeId>('1H');
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [swapMode, setSwapMode] = useState<'jupiter' | 'respite_topup'>('jupiter');

  const [customToken, setCustomToken] = useState<CustomSolanaTokenSpec | null>(null);
  const [pairSearchInput, setPairSearchInput] = useState<string>('');
  const [pairSearchResults, setPairSearchResults] = useState<CoinGeckoPoolSummary[]>([]);
  const [pairSearchBusy, setPairSearchBusy] = useState<boolean>(false);
  const [pairSearchError, setPairSearchError] = useState<string | null>(null);

  // Live CoinGecko state
  const [solUsdPrice, setSolUsdPrice] = useState<number | null>(null);
  const [marketPricesById, setMarketPricesById] = useState<Record<string, { price: number; change24h: number | null }>>({});
  const [liveCandles, setLiveCandles] = useState<CandleDatum[]>([]);
  const [ohlcvLoading, setOhlcvLoading] = useState<boolean>(false);
  const [ohlcvError, setOhlcvError] = useState<string | null>(null);
  const [ohlcvPoolAddress, setOhlcvPoolAddress] = useState<string | null>(null);
  const [ohlcvResolutionMode, setOhlcvResolutionMode] = useState<string>('');
  const [ohlcvStale, setOhlcvStale] = useState<boolean>(false);

  const [activeTokenDetail, setActiveTokenDetail] = useState<CoinGeckoTokenDetail | null>(null);
  const [livePoolTrades, setLivePoolTrades] = useState<CoinGeckoPoolTrade[]>([]);
  const [liveBuyPressurePct, setLiveBuyPressurePct] = useState<number | null>(null);
  const [tradesLoading, setTradesLoading] = useState<boolean>(false);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  // Jupiter Swap state
  const [jupiterInputStr, setJupiterInputStr] = useState<string>('10');
  const [jupiterQuote, setJupiterQuote] = useState<JupiterQuoteSummary | null>(null);
  const [jupiterQuoteLoading, setJupiterQuoteLoading] = useState<boolean>(false);
  const [jupiterSwapBusy, setJupiterSwapBusy] = useState<boolean>(false);
  const [jupiterFeedback, setJupiterFeedback] = useState<{ ok: boolean; text: string; txSig?: string } | null>(null);

  // City RESPITE Top-Up Swap state (0.01 SOL ≈ 150 RESPITE / $1.50 at $150/SOL)
  const [swapInputStr, setSwapInputStr] = useState<string>('0.01');
  const [isSwapping, setIsSwapping] = useState<boolean>(false);
  const [swapErrorText, setSwapErrorText] = useState<string | null>(null);
  const [lastSwapReceipt, setLastSwapReceipt] = useState<DexSwapReceipt | null>(null);

  // City Supabase transactions feed
  const [rawTransactions, setRawTransactions] = useState<DbMarketTransactionRow[]>([]);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState<boolean>(false);
  const [copiedMint, setCopiedMint] = useState<boolean>(false);

  // Marketplace interaction state
  const [marketSearch, setMarketSearch] = useState<string>('');
  const [rarityFilter, setRarityFilter] = useState<string>('All');
  const [listingPriceByFishId, setListingPriceByFishId] = useState<Record<string, string>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [marketFeedback, setMarketFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Chart hover state
  const [hoveredCandleIdx, setHoveredCandleIdx] = useState<number | null>(null);
  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  // 3D modal previews
  const [preview3dFish, setPreview3dFish] = useState<Fish3dPreviewSpec | null>(null);
  const [preview3dFurniture, setPreview3dFurniture] = useState<Furniture3dPreviewSpec | null>(null);

  const selectSolanaMint = useCallback(
    (mint: string, pool?: string | null, symbolHint?: string | null) => {
      const clean = mint.trim();
      if (!isValidSolanaMintAddress(clean)) return;
      const preset = SOLANA_PRESET_PAIRS.find((p) => p.mint === clean);
      if (preset) {
        setActivePair(preset.id);
      } else {
        setCustomToken({
          mint: clean,
          poolAddress: pool ?? null,
          symbol: (symbolHint || formatShortSolanaAddress(clean, 3, 3)).toUpperCase(),
          name: symbolHint || 'Custom Solana Token',
          decimals: 6,
        });
        setActivePair('custom_solana');
      }
      setSwapMode('jupiter');
      setTopTab('chart');
      setHoveredCandleIdx(null);
      setPairSearchResults([]);
      setPairSearchError(null);
    },
    [],
  );

  // Sync external initialTokenMint prop or TokenCheck "Open in DEX" event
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

  const activeSolanaSpec = useMemo(() => {
    if (activePair === 'respite_sol' || activePair === 'nft_market') return null;
    if (activePair === 'custom_solana') {
      return customToken
        ? {
            mint: customToken.mint,
            poolAddress: customToken.poolAddress ?? null,
            symbol: activeTokenDetail?.address === customToken.mint ? activeTokenDetail.symbol : customToken.symbol,
            name: activeTokenDetail?.address === customToken.mint ? activeTokenDetail.name : customToken.name,
            decimals:
              activeTokenDetail?.address === customToken.mint && activeTokenDetail.decimals !== null
                ? activeTokenDetail.decimals
                : customToken.decimals,
            coingeckoId: activeTokenDetail?.coingeckoCoinId ?? null,
          }
        : null;
    }
    const preset = SOLANA_PRESET_PAIRS.find((p) => p.id === activePair);
    if (!preset) return null;
    return {
      mint: preset.mint,
      poolAddress: null as string | null,
      symbol: preset.symbol,
      name: preset.name,
      decimals: preset.decimals,
      coingeckoId: preset.coingeckoId,
    };
  }, [activePair, customToken, activeTokenDetail]);

  const isSolanaTokenPair = activeSolanaSpec !== null;

  // Keep right-panel swap mode aligned with selected pair
  useEffect(() => {
    if (isSolanaTokenPair) {
      setSwapMode('jupiter');
    } else {
      setSwapMode('respite_topup');
    }
  }, [isSolanaTokenPair]);

  // Fetch Solana ecosystem spot prices (SOL/USD + preset tokens)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchSolanaEcosystemMarkets()
      .then((rows) => {
        if (cancelled) return;
        const map: Record<string, { price: number; change24h: number | null }> = {};
        for (const row of rows) {
          if (Number.isFinite(row.current_price)) {
            map[row.id] = {
              price: row.current_price,
              change24h: row.price_change_percentage_24h,
            };
          }
        }
        setMarketPricesById(map);
        if (map.solana) {
          setSolUsdPrice(map.solana.price);
        }
      })
      .catch(() => {
        // Silent fallback if rate-limited
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, refreshNonce]);

  // Fetch REAL CoinGecko Onchain OHLCV, Token Detail & Pool Trades for Solana pairs
  useEffect(() => {
    if (!isOpen || !activeSolanaSpec) return;
    let cancelled = false;

    const tfCfg = TIMEFRAME_TO_COINGECKO[timeframe];
    setOhlcvLoading(true);
    setOhlcvError(null);
    setTradesLoading(true);

    const tokenDetailPromise = fetchSolanaTokenDetail(activeSolanaSpec.mint).catch(() => null);
    const ohlcvPromise = fetchSolanaOhlcv({
      address: activeSolanaSpec.mint,
      pool: activeSolanaSpec.poolAddress ?? undefined,
      timeframe: tfCfg.timeframe,
      aggregate: tfCfg.aggregate,
      limit: tfCfg.limit,
    });

    void Promise.all([tokenDetailPromise, ohlcvPromise])
      .then(async ([detail, ohlcvRes]) => {
        if (cancelled) return;
        if (detail) {
          setActiveTokenDetail(detail);
        }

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
        setOhlcvPoolAddress(ohlcvRes.poolAddress ?? detail?.topPoolAddress ?? null);
        setOhlcvResolutionMode(ohlcvRes.resolutionMode);
        setOhlcvStale(ohlcvRes.stale);
        setOhlcvLoading(false);

        const poolForTrades =
          ohlcvRes.poolAddress ?? detail?.topPoolAddress ?? activeSolanaSpec.poolAddress;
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
        setTradesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeSolanaSpec?.mint, activeSolanaSpec?.poolAddress, timeframe, refreshNonce]);

  // Load & subscribe to real Supabase city transactions (for NFT INDEX / RESPITE)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const unsub = subscribeToMarketTransactions((rows) => {
      if (!active) return;
      setRawTransactions(rows);
    });
    void fetchMarketTransactionsFromSupabase(playerNearAccount || null, 40).then((rows) => {
      if (!active || rows.length === 0) return;
      setRawTransactions((prev) => {
        const seen = new Set(prev.map((r) => r.near_tx_hash || r.id));
        const merged = [...prev];
        for (const r of rows) {
          const key = r.near_tx_hash || r.id;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(r);
          }
        }
        return merged.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen, playerNearAccount]);

  const cryptoTrades = useMemo(
    () => rawTransactions.filter(isCryptoTransactionRow),
    [rawTransactions],
  );

  // Dynamic SOL <-> RESPITE rate anchored to $0.01 USD per RESPITE using live CoinGecko SOL/USD
  const effectiveSolUsd = solUsdPrice ?? DEFAULT_FALLBACK_SOL_USD;
  const respiteRatePerSol = computeRespitePerSol(effectiveSolUsd);
  const solPerRespite = 1 / respiteRatePerSol;
  const isDevnetCluster = SOLANA_CONFIG.cluster === 'devnet';

  // Active Solana token USD price (from token detail -> last OHLCV close -> markets fallback)
  const activeSolanaPriceUsd = useMemo(() => {
    if (!activeSolanaSpec) return null;
    if (activeTokenDetail?.address === activeSolanaSpec.mint && activeTokenDetail.priceUsd !== null) {
      return activeTokenDetail.priceUsd;
    }
    if (liveCandles.length > 0) {
      return liveCandles[liveCandles.length - 1].close;
    }
    if (activeSolanaSpec.coingeckoId && marketPricesById[activeSolanaSpec.coingeckoId]) {
      return marketPricesById[activeSolanaSpec.coingeckoId].price;
    }
    return null;
  }, [activeSolanaSpec, activeTokenDetail, liveCandles, marketPricesById]);

  // Fetch live Jupiter Quote via /api/solana?action=jupiter_quote (with CoinGecko live fallback)
  useEffect(() => {
    if (!isOpen || swapMode !== 'jupiter' || !activeSolanaSpec) {
      setJupiterQuote(null);
      return;
    }
    const amountUi = Number(jupiterInputStr);
    if (!Number.isFinite(amountUi) || amountUi <= 0) {
      setJupiterQuote(null);
      return;
    }

    let cancelled = false;
    const usdcMint = SOLANA_KNOWN_MINTS.USDC_MAINNET;
    const isBuy = tradeSide === 'buy';
    const inputMint = isBuy ? usdcMint : activeSolanaSpec.mint;
    const outputMint = isBuy ? activeSolanaSpec.mint : usdcMint;
    const inDecimals = isBuy ? 6 : activeSolanaSpec.decimals;
    const outDecimals = isBuy ? activeSolanaSpec.decimals : 6;
    const inAmountRaw = String(Math.max(1, Math.floor(amountUi * Math.pow(10, inDecimals))));

    const timer = window.setTimeout(async () => {
      setJupiterQuoteLoading(true);
      try {
        const res = await fetch(
          `/api/solana?action=jupiter_quote` +
            `&inputMint=${encodeURIComponent(inputMint)}` +
            `&outputMint=${encodeURIComponent(outputMint)}` +
            `&amount=${encodeURIComponent(inAmountRaw)}` +
            `&slippageBps=50`,
          { headers: { Accept: 'application/json' } },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            quote?: {
              outAmount?: string;
              priceImpactPct?: string | number;
              routePlan?: Array<{ swapInfo?: { label?: string } }>;
            };
            data?: {
              outAmount?: string;
              priceImpactPct?: string | number;
              routePlan?: Array<{ swapInfo?: { label?: string } }>;
            };
          };
          const q = json.quote ?? json.data;
          if (q?.outAmount && !cancelled) {
            const outUi = Number(q.outAmount) / Math.pow(10, outDecimals);
            const routeLabels = (q.routePlan ?? [])
              .map((r) => r.swapInfo?.label)
              .filter(Boolean)
              .slice(0, 2);
            setJupiterQuote({
              inputMint,
              outputMint,
              inAmountRaw,
              outAmountRaw: q.outAmount,
              outAmountUi: outUi,
              priceImpactPct:
                q.priceImpactPct !== undefined ? Number(q.priceImpactPct) : null,
              routeLabel: routeLabels.length > 0 ? routeLabels.join(' → ') : 'Jupiter Ultra',
              source: 'jupiter',
              rawQuote: q,
            });
            setJupiterQuoteLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to CoinGecko spot estimate below
      }

      if (!cancelled) {
        if (activeSolanaPriceUsd && activeSolanaPriceUsd > 0) {
          const estOut = isBuy
            ? amountUi / activeSolanaPriceUsd
            : amountUi * activeSolanaPriceUsd;
          setJupiterQuote({
            inputMint,
            outputMint,
            inAmountRaw,
            outAmountRaw: String(Math.floor(estOut * Math.pow(10, outDecimals))),
            outAmountUi: estOut,
            priceImpactPct: null,
            routeLabel: 'CoinGecko Live Rate',
            source: 'coingecko_est',
          });
        } else {
          setJupiterQuote(null);
        }
        setJupiterQuoteLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    swapMode,
    activeSolanaSpec?.mint,
    activeSolanaSpec?.decimals,
    tradeSide,
    jupiterInputStr,
    activeSolanaPriceUsd,
  ]);

  // City NFT catalog (strictly RESPITE collectibles)
  const collectorNftItems = useMemo(
    () =>
      MERCHANT_CATALOG_ITEMS.filter(
        (item) => item.currency === 'RESPITE' && item.isNft,
      ),
    [],
  );

  const filteredFishListings = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    return fishMarketListings.filter((listing) => {
      if (rarityFilter !== 'All' && listing.rarity !== rarityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        listing.speciesName.toLowerCase().includes(q) ||
        listing.rarity.toLowerCase().includes(q) ||
        listing.sellerNearAccount.toLowerCase().includes(q) ||
        listing.waterZoneLabel.toLowerCase().includes(q)
      );
    });
  }, [fishMarketListings, marketSearch, rarityFilter]);

  const filteredCollectorNfts = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    return collectorNftItems.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [collectorNftItems, marketSearch]);

  const marketMetrics = useMemo(() => {
    const listingPrices = fishMarketListings
      .map((l) => Math.max(1, l.priceRespite || l.priceCerbuck || 0))
      .filter((p) => p > 0);
    const floorRespite = listingPrices.length > 0 ? Math.min(...listingPrices) : 14;
    const avgListingRespite =
      listingPrices.length > 0
        ? listingPrices.reduce((s, v) => s + v, 0) / listingPrices.length
        : 24;
    const recentSalePrice = fishSalesStats?.recentSale?.priceRespite ?? null;
    const activeNftPriceRespite = recentSalePrice ?? avgListingRespite;

    const totalRespiteSwapVol = cryptoTrades
      .filter((t) => t.action_type.toUpperCase() === 'EXCHANGE')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalNftTradeVol = cryptoTrades
      .filter((t) => t.action_type.toUpperCase() !== 'EXCHANGE')
      .reduce((sum, t) => sum + Number(t.unit_price || t.amount || 0), 0);

    const swapBuyCount = cryptoTrades.filter(
      (t) => t.action_type.toUpperCase() === 'EXCHANGE',
    ).length;

    return {
      floorRespite,
      activeNftPriceRespite,
      totalRespiteSwapVol,
      totalNftTradeVol,
      swapBuyCount,
    };
  }, [fishMarketListings, fishSalesStats, cryptoTrades]);

  // City pairs (`nft_market` / `respite_sol`): real transaction-bucketed bars (zero synthetic noise)
  const cityCandles = useMemo<CandleDatum[]>(() => {
    if (isSolanaTokenPair) return [];
    const count = 24;
    const stepMs = TIMEFRAME_STEP_MS[timeframe];
    const now = Date.now();
    const anchor =
      activePair === 'respite_sol'
        ? solPerRespite
        : Math.max(1, marketMetrics.activeNftPriceRespite);

    const result: CandleDatum[] = [];
    let prevClose = anchor;

    for (let i = 0; i < count; i++) {
      const ts = now - (count - 1 - i) * stepMs;
      let open = prevClose;
      let close = open;
      let high = open;
      let low = open;
      let volume = 0;

      for (const tx of cryptoTrades) {
        const txMs = Date.parse(tx.created_at);
        if (!Number.isFinite(txMs)) continue;
        if (Math.abs(ts - txMs) <= stepMs * 0.5) {
          const txVol = Number(tx.unit_price || tx.amount || 0);
          volume += Math.max(1, Math.round(txVol));
          if (activePair === 'nft_market') {
            const p = Number(tx.unit_price || tx.amount || close);
            if (p > 0) {
              close = p;
              high = Math.max(high, p);
              low = Math.min(low, p);
            }
          }
        }
      }

      if (i === count - 1) {
        close = anchor;
        high = Math.max(high, anchor);
        low = Math.min(low, anchor);
      }

      result.push({
        index: i,
        label: formatCandleLabel(ts, timeframe),
        timestampMs: ts,
        open,
        high,
        low,
        close,
        volume,
      });
      prevClose = close;
    }
    return result;
  }, [isSolanaTokenPair, activePair, timeframe, solPerRespite, marketMetrics, cryptoTrades]);

  const candles = isSolanaTokenPair ? liveCandles : cityCandles;

  const primaryPoolMeta = activeTokenDetail?.topPools?.[0] ?? null;

  const chartStats = useMemo(() => {
    const first = candles[0];
    const last = candles[candles.length - 1];
    const highest =
      candles.length > 0
        ? candles.reduce((m, c) => (c.high > m ? c.high : m), -Infinity)
        : 1;
    const lowest =
      candles.length > 0
        ? candles.reduce((m, c) => (c.low < m ? c.low : m), Infinity)
        : 0;
    const maxVol =
      candles.length > 0
        ? candles.reduce((m, c) => (c.volume > m ? c.volume : m), 1)
        : 1;

    const candlePct =
      first && last && first.open > 0
        ? ((last.close - first.open) / first.open) * 100
        : 0;
    const c5m = candles[Math.max(0, candles.length - 2)];
    const c1h = candles[Math.max(0, candles.length - 7)];
    const derived5m = c5m && last && c5m.open > 0 ? ((last.close - c5m.open) / c5m.open) * 100 : 0;
    const derived1h = c1h && last && c1h.open > 0 ? ((last.close - c1h.open) / c1h.open) * 100 : 0;

    const pct5m = isSolanaTokenPair && primaryPoolMeta?.priceChange5m !== null && primaryPoolMeta?.priceChange5m !== undefined
      ? primaryPoolMeta.priceChange5m
      : derived5m;
    const pct1h = isSolanaTokenPair && primaryPoolMeta?.priceChange1h !== null && primaryPoolMeta?.priceChange1h !== undefined
      ? primaryPoolMeta.priceChange1h
      : derived1h;
    const pct24h =
      isSolanaTokenPair && activeTokenDetail?.priceChange24h !== null && activeTokenDetail?.priceChange24h !== undefined
        ? activeTokenDetail.priceChange24h
        : isSolanaTokenPair && activeSolanaSpec?.coingeckoId && marketPricesById[activeSolanaSpec.coingeckoId]?.change24h !== null && marketPricesById[activeSolanaSpec.coingeckoId]?.change24h !== undefined
          ? marketPricesById[activeSolanaSpec.coingeckoId].change24h!
          : candlePct;

    return {
      currentPrice: last?.close ?? activeSolanaPriceUsd ?? 0,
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
    primaryPoolMeta,
    activeTokenDetail,
    activeSolanaSpec,
    marketPricesById,
    activeSolanaPriceUsd,
  ]);

  const inspectedCandle =
    candles.length > 0
      ? hoveredCandleIdx !== null && candles[hoveredCandleIdx]
        ? candles[hoveredCandleIdx]
        : candles[candles.length - 1]
      : null;

  const isInspectedBull = inspectedCandle
    ? inspectedCandle.close >= inspectedCandle.open
    : chartStats.pct24h >= 0;

  if (!isOpen) return null;

  // City RESPITE Top-Up calculations
  const parsedSwapInput = Math.max(0, Number(swapInputStr) || 0);
  const estimatedRespiteOutput = Math.floor(parsedSwapInput * respiteRatePerSol);
  const exceedsKnownSolBalance =
    walletConnected &&
    effectiveSolBalance > 0 &&
    parsedSwapInput > effectiveSolBalance;
  const canExecuteRespiteTopUp =
    walletConnected &&
    !isSwapping &&
    parsedSwapInput >= 0.001 &&
    estimatedRespiteOutput >= 1 &&
    !exceedsKnownSolBalance;

  const ownListings = fishMarketListings.filter(
    (l) =>
      playerNearAccount &&
      l.sellerNearAccount.trim() === playerNearAccount.trim(),
  );
  const mintedBucketFish = caughtFishBucket.filter((f) => f.isMintedNft);
  const ownedNftItems = collectorNftItems.filter((item) =>
    ownedItemIds.includes(item.id),
  );

  // SVG chart coordinate math
  const svgW = 760;
  const svgH = 310;
  const padLeft = 14;
  const padRight = 76;
  const padTop = 18;
  const pricePlotH = 205;
  const volTop = 236;
  const volPlotH = 52;
  const plotW = svgW - padLeft - padRight;

  const rawRange = Math.max(
    chartStats.highest * 0.002 || 1e-6,
    chartStats.highest - chartStats.lowest,
  );
  const minPrice = Math.max(0, chartStats.lowest - rawRange * 0.09);
  const maxPrice = chartStats.highest + rawRange * 0.09;
  const priceSpan = Math.max(1e-9, maxPrice - minPrice);

  const priceToY = (price: number) =>
    padTop + ((maxPrice - price) / priceSpan) * pricePlotH;

  const stepX = plotW / Math.max(1, candles.length);
  const candleBodyW = Math.max(4, Math.min(11, stepX * 0.62));

  const highCandle =
    candles.length > 0
      ? candles.reduce((best, c) => (c.high > best.high ? c : best), candles[0])
      : null;
  const lowCandle =
    candles.length > 0
      ? candles.reduce((best, c) => (c.low < best.low ? c : best), candles[0])
      : null;

  const currentPriceY = priceToY(chartStats.currentPrice);
  const isOverallPositive = chartStats.pct24h >= 0;

  // Mini sparkline path for Right Panel "24h Market Trend"
  const sparkW = 280;
  const sparkH = 62;
  const sparkSlice = candles.slice(-24);
  const sparkMin =
    sparkSlice.length > 0 ? Math.min(...sparkSlice.map((c) => c.close)) : 0;
  const sparkMax =
    sparkSlice.length > 0 ? Math.max(...sparkSlice.map((c) => c.close)) : 1;
  const sparkSpan = Math.max(1e-9, sparkMax - sparkMin);
  const sparkPoints = sparkSlice.map((c, idx) => {
    const x = (idx / Math.max(1, sparkSlice.length - 1)) * sparkW;
    const y = 8 + ((sparkMax - c.close) / sparkSpan) * (sparkH - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const sparkLinePath =
    sparkPoints.length > 0 ? `M ${sparkPoints.join(' L ')}` : '';
  const sparkAreaPath =
    sparkPoints.length > 0
      ? `${sparkLinePath} L ${sparkW},${sparkH} L 0,${sparkH} Z`
      : '';

  const cityBuyPct =
    cryptoTrades.length > 0
      ? Math.round(
          ((marketMetrics.swapBuyCount +
            cryptoTrades.filter(
              (t) => t.action_type.toUpperCase() === 'BUY_FISH_NFT',
            ).length) /
            cryptoTrades.length) *
            100,
        )
      : 50;
  const buyPct = isSolanaTokenPair
    ? (liveBuyPressurePct ?? 50)
    : cityBuyPct;

  const activeAddressForCopy =
    activeSolanaSpec?.mint || SOLANA_CONFIG.treasuryWallet || SOLANA_KNOWN_MINTS.WSOL;

  const handleCopyMint = () => {
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard && activeAddressForCopy) {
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
    void fetchMarketTransactionsFromSupabase(playerNearAccount || null, 40).then((rows) => {
      if (rows.length > 0) setRawTransactions(rows);
    });
    window.setTimeout(() => setIsRefreshingFeed(false), 600);
  };

  const handlePairSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = pairSearchInput.trim();
    if (!q) return;
    soundEngine.playUiClick();
    setPairSearchError(null);

    if (isValidSolanaMintAddress(q)) {
      selectSolanaMint(q);
      setPairSearchInput('');
      return;
    }

    setPairSearchBusy(true);
    try {
      const results = await searchSolanaPools(q);
      const valid = results.filter((p) => p.baseTokenAddress);
      if (valid.length === 0) {
        setPairSearchResults([]);
        setPairSearchError(`No Solana pools found for "${q}".`);
      } else if (valid.length === 1 && valid[0].baseTokenAddress) {
        selectSolanaMint(valid[0].baseTokenAddress, valid[0].address, valid[0].baseTokenSymbol);
        setPairSearchInput('');
      } else {
        setPairSearchResults(valid.slice(0, 5));
      }
    } catch (err) {
      setPairSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setPairSearchBusy(false);
    }
  };

  const handleChartPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (candles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const idx = Math.floor((relX - padLeft) / stepX);
    if (idx >= 0 && idx < candles.length) {
      setHoveredCandleIdx(idx);
    } else {
      setHoveredCandleIdx(null);
    }
  };

  const switchTopTab = (next: DexTopTab) => {
    soundEngine.playUiClick();
    setTopTab(next);
    if (next === 'marketplace') {
      setBottomTab('fish_nfts');
    } else if (next === 'portfolio') {
      setBottomTab('portfolio');
    }
  };

  const renderMarketplaceSection = (isExpanded: boolean) => (
    <div className="space-y-4">
      {/* Sub-filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-dex-subtab="fish_nfts"
            onClick={() => {
              soundEngine.playUiClick();
              setBottomTab('fish_nfts');
            }}
            className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bottomTab !== 'collector_nfts'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                : 'text-white/65 hover:text-white hover:bg-white/8 border border-transparent'
            }`}
          >
            Fish Collectibles ({fishMarketListings.length})
          </button>
          <button
            type="button"
            data-dex-subtab="collector_nfts"
            onClick={() => {
              soundEngine.playUiClick();
              setBottomTab('collector_nfts');
            }}
            className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bottomTab === 'collector_nfts'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                : 'text-white/65 hover:text-white hover:bg-white/8 border border-transparent'
            }`}
          >
            Collector Items ({collectorNftItems.length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {bottomTab !== 'collector_nfts' && (
            <div className="flex items-center gap-1">
              {(['All', 'Common', 'Uncommon', 'Rare', 'Mythic'] as const).map((rar) => (
                <button
                  key={rar}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setRarityFilter(rar);
                  }}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    rarityFilter === rar
                      ? 'bg-white/15 text-white'
                      : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {rar}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            value={marketSearch}
            onChange={(e) => setMarketSearch(e.target.value)}
            placeholder="Filter species, seller, item..."
            aria-label="Filter collectible marketplace"
            className="h-8 w-44 px-3 rounded-lg bg-white/[0.06] border border-white/14 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-emerald-400/60"
          />
        </div>
      </div>

      {marketFeedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
            marketFeedback.ok
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
          }`}
        >
          {marketFeedback.text}
        </div>
      )}

      {bottomTab === 'collector_nfts' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredCollectorNfts.map((item) => {
            const quote = evaluateMerchantItemQuote(marketState, item);
            const isOwned = ownedItemIds.includes(item.id);
            const canBuy =
              walletConnected &&
              !isOwned &&
              quote.stock > 0 &&
              respiteBalance >= quote.buyPrice &&
              busyActionId === null;
            const has3dModel =
              item.category === 'nft_collector_furniture' || Boolean(item.interiorSlot);

            return (
              <div
                key={item.id}
                data-dex-collector-nft={item.id}
                className="p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/12 flex flex-col justify-between gap-2.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                    <div className="text-[10.5px] text-white/50 mt-0.5 tabular-nums">
                      Solana Collectible · Stock {quote.stock}/{item.targetStock}
                    </div>
                    <p className="text-[11px] text-white/65 mt-1 line-clamp-2 leading-snug">
                      {item.description}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold text-emerald-300">
                      {quote.buyPrice.toLocaleString()} RESPITE
                    </div>
                    <div className="text-[10px] text-white/45">
                      ≈ ${respiteToUsd(quote.buyPrice).toFixed(2)} · {respiteToSol(quote.buyPrice, effectiveSolUsd).toFixed(4)} SOL
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  {has3dModel ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreview3dFurniture({
                          catalogId: item.id,
                          name: item.name,
                          description: item.description,
                          isNft: true,
                          currency: 'RESPITE',
                          priceLabel: `${quote.buyPrice} RESPITE`,
                          stock: quote.stock,
                          isOwned,
                          canBuy,
                          onBuy: () => {
                            if (!canBuy) return;
                            void onBuyMerchantItem(item, quote.buyPrice);
                          },
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-white/80 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>3D View</span>
                    </button>
                  ) : (
                    <span className="text-[10.5px] text-white/45 font-mono truncate">
                      {item.tokenId}
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={async () => {
                      if (!canBuy) return;
                      soundEngine.playPickup();
                      setMarketFeedback(null);
                      setBusyActionId(item.id);
                      try {
                        const res = await onBuyMerchantItem(item, quote.buyPrice);
                        setMarketFeedback(
                          res.ok
                            ? {
                                ok: true,
                                text: `Acquired ${item.name} for ${quote.buyPrice} RESPITE.`,
                              }
                            : {
                                ok: false,
                                text: 'Purchase failed. Check your RESPITE balance.',
                              },
                        );
                      } finally {
                        setBusyActionId(null);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isOwned
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 cursor-default'
                        : canBuy
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                          : 'bg-white/8 text-white/35 cursor-not-allowed'
                    }`}
                  >
                    {busyActionId === item.id
                      ? 'Confirming...'
                      : isOwned
                        ? 'Owned'
                        : `Buy · ${quote.buyPrice} R`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {caughtFishBucket.length > 0 && (
            <div className="rounded-xl bg-white/[0.03] border border-white/12 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white/90 inline-flex items-center gap-1.5">
                  <Fish className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Your Fish Bucket · Certify &amp; List ({caughtFishBucket.length})</span>
                </div>
                <span className="text-[10.5px] text-white/50">Settled on Solana in RESPITE</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {caughtFishBucket.slice(0, isExpanded ? 12 : 4).map((fish) => {
                  const suggested = Math.max(
                    1,
                    fish.suggestedRespitePrice ||
                      getFishSpeciesRespiteStandardPrice(fish.speciesId) ||
                      1,
                  );
                  const priceInput = listingPriceByFishId[fish.id] ?? String(suggested);
                  const parsedPrice = Math.max(1, Math.floor(Number(priceInput) || suggested));
                  return (
                    <div
                      key={fish.id}
                      className="p-2.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {fish.speciesName}
                          <span className="ml-1.5 text-[10.5px] font-normal text-white/55 tabular-nums">
                            {fish.weightKg.toFixed(2)} kg · {fish.rarity}
                          </span>
                        </div>
                        <div className="text-[10px] text-white/45 truncate">
                          {fish.isMintedNft
                            ? `Collectible Ready · ${fish.nftTokenId}`
                            : 'Raw catch · Certify on Solana before listing'}
                        </div>
                      </div>

                      {!fish.isMintedNft ? (
                        <button
                          type="button"
                          disabled={!walletConnected || busyActionId !== null}
                          onClick={async () => {
                            soundEngine.playUiClick();
                            setMarketFeedback(null);
                            setBusyActionId(fish.id);
                            try {
                              const ok = await onMintFishAsNft?.(fish);
                              setMarketFeedback({
                                ok: Boolean(ok),
                                text: ok
                                  ? `Certified ${fish.speciesName} collectible. Set your RESPITE price to list.`
                                  : 'Could not certify fish collectible.',
                              });
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-violet-500/25 hover:bg-violet-500/40 disabled:opacity-40 text-violet-200 border border-violet-400/35 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          {busyActionId === fish.id ? 'Certifying...' : 'Certify'}
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={priceInput}
                            onChange={(e) =>
                              setListingPriceByFishId((prev) => ({
                                ...prev,
                                [fish.id]: e.target.value,
                              }))
                            }
                            aria-label="Listing price in RESPITE"
                            className="w-16 h-7 px-2 rounded-md bg-black/35 border border-white/15 text-xs font-semibold text-white tabular-nums focus:outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={!walletConnected || busyActionId !== null}
                            onClick={async () => {
                              soundEngine.playUiClick();
                              setMarketFeedback(null);
                              setBusyActionId(fish.id);
                              try {
                                const ok = await onListFishNftOnMarket?.(fish, parsedPrice);
                                setMarketFeedback({
                                  ok: Boolean(ok),
                                  text: ok
                                    ? `Listed ${fish.speciesName} on DEX for ${parsedPrice} RESPITE.`
                                    : 'Could not list fish collectible.',
                                });
                              } finally {
                                setBusyActionId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                          >
                            {busyActionId === fish.id ? 'Listing...' : `List ${parsedPrice} R`}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {filteredFishListings.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-white/15 text-xs text-white/50">
              No active P2P fish listings match your filter. Catch &amp; certify fish at East Beach or Oasis Lake to list them here.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredFishListings.map((listing) => {
                const isOwn =
                  Boolean(playerNearAccount) &&
                  listing.sellerNearAccount.trim() === playerNearAccount.trim();
                const priceRespite = Math.max(
                  1,
                  listing.priceRespite || listing.priceCerbuck || 1,
                );
                const canAct =
                  walletConnected &&
                  busyActionId === null &&
                  (isOwn || respiteBalance >= priceRespite);

                const openFish3d = () => {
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
                    valueLabel: `${priceRespite.toLocaleString()} RESPITE`,
                    ownerOrSellerLabel: `Seller: ${shortenWalletLabel(listing.sellerNearAccount)}`,
                  });
                };

                return (
                  <div
                    key={listing.listingId}
                    data-dex-fish-listing={listing.listingId}
                    className="p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/12 flex items-center justify-between gap-2.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Fish3dThumbnail
                        speciesId={listing.speciesId}
                        speciesName={listing.speciesName}
                        colorHex={listing.colorHex}
                        variant="compact"
                        onInspect={openFish3d}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {listing.speciesName}
                          {listing.isTrophy && (
                            <span className="ml-1.5 text-[10px] font-semibold text-amber-300">
                              Trophy
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-white/55 tabular-nums truncate">
                          {listing.rarity} · {listing.weightKg.toFixed(2)} kg
                          {listing.lengthCm ? ` · ${listing.lengthCm} cm` : ''}
                        </div>
                        <div className="text-[10px] text-white/40 truncate">
                          Seller: {shortenWalletLabel(listing.sellerNearAccount)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-xs font-bold text-emerald-300">
                          {priceRespite.toLocaleString()} RESPITE
                        </div>
                        <div className="text-[10px] text-white/45">
                          ≈ ${respiteToUsd(priceRespite).toFixed(2)} · {respiteToSol(priceRespite, effectiveSolUsd).toFixed(4)} SOL
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            openFish3d();
                          }}
                          className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-white/75 text-[10.5px] font-medium cursor-pointer transition-colors"
                        >
                          3D
                        </button>
                        <button
                          type="button"
                          disabled={!canAct}
                          onClick={async () => {
                            if (!canAct) return;
                            soundEngine.playUiClick();
                            setMarketFeedback(null);
                            setBusyActionId(listing.listingId);
                            try {
                              const ok = await onBuyFishNftFromMarket?.({
                                ...listing,
                                priceRespite,
                                priceCerbuck: priceRespite,
                              });
                              setMarketFeedback({
                                ok: Boolean(ok),
                                text: ok
                                  ? isOwn
                                    ? `Removed ${listing.speciesName} listing.`
                                    : `Purchased ${listing.speciesName} for ${priceRespite} RESPITE.`
                                  : 'Order failed. Check your RESPITE balance.',
                              });
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                            isOwn
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                              : canAct
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                                : 'bg-white/8 text-white/35 cursor-not-allowed'
                          }`}
                        >
                          {busyActionId === listing.listingId ? '...' : isOwn ? 'Unlist' : 'Buy'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderPortfolioSection = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/12">
          <div className="text-[10.5px] text-white/50">RESPITE Balance</div>
          <div className="text-base font-bold text-emerald-300 mt-0.5 tabular-nums">
            {respiteBalance.toLocaleString()} R
          </div>
          <div className="text-[10px] text-white/45 mt-0.5 tabular-nums">
            ≈ ${respiteToUsd(respiteBalance).toFixed(2)} USD · {respiteToSol(respiteBalance, effectiveSolUsd).toFixed(4)} SOL
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/12">
          <div className="text-[10.5px] text-white/50">SOL Balance</div>
          <div className="text-base font-bold text-white mt-0.5 tabular-nums">
            {effectiveSolBalance.toFixed(4)} SOL
          </div>
          <div className="text-[10px] text-white/45 mt-0.5 tabular-nums">
            ≈ ${(effectiveSolBalance * effectiveSolUsd).toFixed(2)} USD
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/12">
          <div className="text-[10.5px] text-white/50">Owned Collectibles</div>
          <div className="text-base font-bold text-white mt-0.5 tabular-nums">
            {ownedNftItems.length + mintedBucketFish.length}
          </div>
          <div className="text-[10px] text-white/45 mt-0.5">
            {mintedBucketFish.length} Fish · {ownedNftItems.length} Collector
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/12">
          <div className="text-[10.5px] text-white/50">Active Listings</div>
          <div className="text-base font-bold text-white mt-0.5 tabular-nums">
            {ownListings.length}
          </div>
          <div className="text-[10px] text-white/45 mt-0.5 tabular-nums">
            {ownListings
              .reduce((s, l) => s + Math.max(1, l.priceRespite || 0), 0)
              .toLocaleString()}{' '}
            R listed value
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white/[0.03] border border-white/12 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between text-xs font-semibold text-white/85">
          <span>Your Solana Assets</span>
          <span className="text-[10.5px] font-mono text-white/45">
            {walletConnected ? shortenWalletLabel(playerNearAccount) : 'Not connected'}
          </span>
        </div>
        {ownedNftItems.length === 0 &&
        mintedBucketFish.length === 0 &&
        ownListings.length === 0 ? (
          <div className="py-8 text-center text-xs text-white/45">
            {walletConnected
              ? 'No collectibles in your DEX portfolio yet. Swap on Solana or trade collectibles in the Marketplace.'
              : 'Connect your Solana wallet to inspect balances, active listings, and owned collectibles.'}
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {ownListings.map((l) => (
              <div
                key={l.listingId}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{l.speciesName}</span>
                  <span className="ml-2 text-[10.5px] text-amber-300">
                    Listed · {l.weightKg.toFixed(2)} kg
                  </span>
                </div>
                <span className="font-semibold text-emerald-300 tabular-nums shrink-0">
                  {l.priceRespite} RESPITE
                </span>
              </div>
            ))}
            {mintedBucketFish.map((f) => (
              <div
                key={f.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{f.speciesName}</span>
                  <span className="ml-2 text-[10.5px] text-white/50">
                    In Bucket · {f.weightKg.toFixed(2)} kg
                  </span>
                </div>
                <span className="text-[10.5px] font-mono text-white/45 shrink-0">
                  {f.nftTokenId}
                </span>
              </div>
            ))}
            {ownedNftItems.map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{item.name}</span>
                  <span className="ml-2 text-[10.5px] text-white/50">City Collectible</span>
                </div>
                <span className="text-[10.5px] font-mono text-emerald-300/80 shrink-0">
                  {item.tokenId}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderSolanaPoolTradesTable = () => {
    const maxVol = Math.max(
      1,
      ...livePoolTrades.map((t) => t.volumeUsd ?? 0),
    );
    return (
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-[11px] font-medium text-white/45">
              <th className="py-2 pr-3 font-medium">Time</th>
              <th className="py-2 px-3 font-medium">Side</th>
              <th className="py-2 px-3 font-medium">Price (USD)</th>
              <th className="py-2 px-3 font-medium">Total (USD)</th>
              <th className="py-2 pl-3 text-right font-medium">Solscan Tx</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {tradesLoading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-white/50">
                  Loading live Solana trades from CoinGecko Onchain...
                </td>
              </tr>
            ) : livePoolTrades.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-white/45">
                  No recent swaps returned for this pool right now. Click Refresh to check again.
                </td>
              </tr>
            ) : (
              livePoolTrades.slice(0, 25).map((trade) => {
                const isBuy = trade.kind === 'buy';
                const volUsd = trade.volumeUsd ?? 0;
                const depthPct = Math.min(100, Math.max(8, Math.round((volUsd / maxVol) * 100)));
                return (
                  <tr key={trade.id} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2 pr-3 text-white/55 whitespace-nowrap">
                      {trade.blockTimestamp ? formatRelativeTime(trade.blockTimestamp) : 'recent'}
                    </td>
                    <td
                      className={`py-2 px-3 font-semibold whitespace-nowrap ${
                        isBuy ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isBuy ? 'Buy' : 'Sell'}
                    </td>
                    <td className="py-2 px-3 text-white/85 whitespace-nowrap">
                      {trade.priceUsd !== null
                        ? formatPriceAxis(trade.priceUsd, activePair)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="relative inline-flex items-center px-2 py-0.5 rounded min-w-[84px] overflow-hidden">
                        <div
                          className={`absolute inset-y-0 left-0 ${
                            isBuy ? 'bg-emerald-500/20' : 'bg-rose-500/20'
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
                    <td className="py-2 pl-3 text-right whitespace-nowrap font-mono text-[11px] text-white/60">
                      {trade.txHash ? (
                        <a
                          href={getSolscanTxUrl(trade.txHash, 'mainnet-beta')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors"
                          title={`View on Solscan: ${trade.txHash}`}
                        >
                          <span>{formatShortSolanaAddress(trade.txHash, 4, 4)}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                        </a>
                      ) : (
                        <span>{trade.txFromAddress ? formatShortSolanaAddress(trade.txFromAddress) : '—'}</span>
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

  const renderCityTradesTable = () => {
    const maxTotal = Math.max(
      1,
      ...cryptoTrades.map((t) => getTradeDisplayInfo(t, solPerRespite, respiteRatePerSol).totalRespite),
    );

    return (
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-[11px] font-medium text-white/45">
              <th className="py-2 pr-3 font-medium">Age / Time</th>
              <th className="py-2 px-3 font-medium">Type</th>
              <th className="py-2 px-3 font-medium">Pair / Asset</th>
              <th className="py-2 px-3 font-medium">Price</th>
              <th className="py-2 px-3 font-medium">Amount</th>
              <th className="py-2 px-3 font-medium">Total (R)</th>
              <th className="py-2 pl-3 text-right font-medium">Account</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {cryptoTrades.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-white/45">
                  No city RESPITE / Solana swaps or collectible trades recorded in this session yet.
                </td>
              </tr>
            ) : (
              cryptoTrades.slice(0, 24).map((row) => {
                const info = getTradeDisplayInfo(row, solPerRespite, respiteRatePerSol);
                const depthPct = Math.min(
                  100,
                  Math.max(8, Math.round((info.totalRespite / maxTotal) * 100)),
                );
                return (
                  <tr key={row.id} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2 pr-3 text-white/55 whitespace-nowrap">
                      {formatRelativeTime(row.created_at)}
                    </td>
                    <td
                      className={`py-2 px-3 font-semibold whitespace-nowrap ${
                        info.isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {info.typeLabel}
                    </td>
                    <td className="py-2 px-3 text-white/85 whitespace-nowrap">
                      {info.assetLabel}
                    </td>
                    <td className="py-2 px-3 text-white/80 whitespace-nowrap">
                      {info.priceDisplay}
                    </td>
                    <td className="py-2 px-3 text-white whitespace-nowrap">
                      {info.amountDisplay}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="relative inline-flex items-center px-2 py-0.5 rounded min-w-[82px] overflow-hidden">
                        <div
                          className={`absolute inset-y-0 left-0 ${
                            info.isPositive ? 'bg-emerald-500/20' : 'bg-rose-500/20'
                          }`}
                          style={{ width: `${depthPct}%` }}
                        />
                        <span
                          className={`relative z-10 font-semibold ${
                            info.isPositive ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {info.totalRespite.toLocaleString()} R
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pl-3 text-right whitespace-nowrap font-mono text-[11px] text-white/60">
                      {row.near_tx_hash ? (
                        <a
                          href={getSolscanTxUrl(row.near_tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors"
                          title={`View Tx on Solscan: ${row.near_tx_hash}`}
                        >
                          <span>{shortenWalletLabel(row.actor_near_account)}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                        </a>
                      ) : (
                        <span>{shortenWalletLabel(row.actor_near_account)}</span>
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

  const activePairTitle = activeSolanaSpec
    ? `${activeSolanaSpec.symbol} / USDC · Solana SPL`
    : activePair === 'respite_sol'
      ? 'RESPITE / SOL · City Token'
      : 'CITY COLLECTIBLE INDEX · RESPITE';

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Solana DEX & Marketplace Terminal"
        data-dex-marketplace-modal="true"
        className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4 bg-black/35 pointer-events-auto select-none"
        onClick={() => {
          soundEngine.playUiClick();
          onClose();
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[1160px] h-[min(760px,92vh)] rounded-[24px] bg-gradient-to-b from-[#171d2c]/90 via-[#111622]/88 to-[#0c101a]/92 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.62)] text-white flex flex-col overflow-hidden"
        >
          {/* 1. TOP HEADER BAR */}
          <header className="shrink-0 h-13 px-4 border-b border-white/12 flex items-center justify-between gap-3">
            <div className="flex items-center gap-5 min-w-0">
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
                  DEX &amp; MARKETPLACE
                </span>
              </div>

              <nav aria-label="DEX navigation" className="flex items-center gap-1">
                {(
                  [
                    { id: 'chart', label: 'Chart' },
                    { id: 'marketplace', label: 'Marketplace' },
                    { id: 'portfolio', label: 'Portfolio' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-dex-top-tab={item.id}
                    onClick={() => switchTopTab(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topTab === item.id
                        ? 'bg-white/12 text-white'
                        : 'text-white/55 hover:text-white hover:bg-white/6'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTriggerRefresh}
                aria-label="Refresh market feed"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white/75 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                title="Refresh live CoinGecko data"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingFeed || ohlcvLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>

              <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/12 text-xs font-semibold tabular-nums whitespace-nowrap">
                {solUsdPrice !== null && (
                  <>
                    <span className="text-teal-300" title="Live SOL/USD via CoinGecko API">
                      SOL ${solUsdPrice.toFixed(2)}
                    </span>
                    <span className="text-white/25">·</span>
                  </>
                )}
                <span className="text-emerald-300">
                  {respiteBalance.toLocaleString()} RESPITE
                </span>
                <span className="text-white/25">·</span>
                <span className="text-sky-300">{effectiveSolBalance.toFixed(3)} SOL</span>
              </div>

              <button
                type="button"
                data-dex-wallet-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onConnectWallet();
                }}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  walletConnected
                    ? 'bg-white/10 hover:bg-white/18 text-white border border-white/15'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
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
                aria-label="Close DEX & Marketplace"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-rose-500/30 border border-white/15 text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* 2. PAIR SELECTOR + LONG-TAIL SEARCH + LIVE TELEMETRY STRIP */}
          <div className="shrink-0 px-4 py-2 border-b border-white/10 bg-black/20 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Pair Selector Pills */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/12 overflow-x-auto max-w-full">
                {SOLANA_PRESET_PAIRS.map((pair) => (
                  <button
                    key={pair.id}
                    type="button"
                    data-dex-pair={pair.id}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePair(pair.id);
                      setHoveredCandleIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePair === pair.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {pair.label}
                  </button>
                ))}
                {customToken && (
                  <button
                    type="button"
                    data-dex-pair="custom_solana"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePair('custom_solana');
                      setHoveredCandleIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePair === 'custom_solana'
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {activeTokenDetail?.address === customToken.mint
                      ? `${activeTokenDetail.symbol} / USDC`
                      : `${customToken.symbol} / USDC`}
                  </button>
                )}
                <button
                  type="button"
                  data-dex-pair="respite_sol"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActivePair('respite_sol');
                    setHoveredCandleIdx(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePair === 'respite_sol'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  RESPITE / SOL
                </button>
                <button
                  type="button"
                  data-dex-pair="nft_market"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActivePair('nft_market');
                    setHoveredCandleIdx(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePair === 'nft_market'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  NFT INDEX / RESPITE
                </button>
              </div>

              {/* Paste Any Solana Mint / Search Bar */}
              <form
                onSubmit={handlePairSearchSubmit}
                className="relative flex items-center gap-1.5"
              >
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={pairSearchInput}
                    onChange={(e) => setPairSearchInput(e.target.value)}
                    placeholder="Search token or paste Solana mint..."
                    aria-label="Search Solana token or paste mint address"
                    data-dex-mint-search="true"
                    className="h-8 w-52 sm:w-60 pl-8 pr-2.5 rounded-lg bg-white/[0.06] border border-white/14 focus:border-emerald-400/70 text-[11px] text-white placeholder:text-white/35 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pairSearchBusy}
                  className="h-8 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {pairSearchBusy ? '...' : 'Go'}
                </button>
              </form>
            </div>

            {/* Search Dropdown Results */}
            {(pairSearchResults.length > 0 || pairSearchError) && (
              <div className="rounded-xl bg-slate-900/95 border border-white/15 p-2 space-y-1">
                {pairSearchError ? (
                  <div className="text-[11px] text-rose-300 px-1">{pairSearchError}</div>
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
                          pool.baseTokenSymbol,
                        );
                        setPairSearchInput('');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-white truncate">
                        {pool.name}
                        <span className="ml-2 font-mono text-[10px] text-white/45">
                          {pool.baseTokenAddress
                            ? formatShortSolanaAddress(pool.baseTokenAddress)
                            : ''}
                        </span>
                      </span>
                      <span className="text-[11px] text-emerald-300 tabular-nums shrink-0">
                        Depth {formatCompactUsd(pool.reserveUsd)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Key Live Telemetry Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-5 flex-wrap tabular-nums">
                <div>
                  <div className="text-[10px] text-white/45">
                    {isSolanaTokenPair
                      ? 'Spot Price'
                      : activePair === 'respite_sol'
                        ? 'City Rate'
                        : 'Avg Collectible'}
                  </div>
                  <div className="text-xs font-bold text-white">
                    {isSolanaTokenPair
                      ? formatPriceAxis(chartStats.currentPrice, activePair)
                      : activePair === 'respite_sol'
                        ? `${solPerRespite.toFixed(5)} SOL`
                        : `${chartStats.currentPrice.toFixed(1)} RESPITE`}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-white/45">24h Change</div>
                  <div
                    className={`text-xs font-bold ${
                      isOverallPositive ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isOverallPositive ? '+' : ''}
                    {chartStats.pct24h.toFixed(2)}%
                  </div>
                </div>

                {isSolanaTokenPair ? (
                  <>
                    <div>
                      <div className="text-[10px] text-white/45">24h Volume</div>
                      <div className="text-xs font-semibold text-white/90">
                        {formatCompactUsd(activeTokenDetail?.volume24hUsd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/45">Liquidity</div>
                      <div className="text-xs font-semibold text-white/90">
                        {formatCompactUsd(activeTokenDetail?.reserveUsd)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-[10px] text-white/45">
                        {activePair === 'respite_sol' ? 'Live Anchor' : 'Floor Price'}
                      </div>
                      <div className="text-xs font-semibold text-white/90">
                        {activePair === 'respite_sol'
                          ? `1 SOL ≈ ${respiteRatePerSol.toLocaleString()} R`
                          : `${marketMetrics.floorRespite.toLocaleString()} R`}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/45">Active Listings</div>
                      <div className="text-xs font-semibold text-white/90">
                        {fishMarketListings.length} Fish · {collectorNftItems.length} Items
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <div className="text-[10px] text-white/45">Solana Mint</div>
                  <div className="flex items-center gap-1 text-xs font-mono text-white/80">
                    <a
                      href={getSolscanTokenUrl(activeAddressForCopy, 'mainnet-beta')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-emerald-300 transition-colors"
                    >
                      {formatShortSolanaAddress(activeAddressForCopy, 5, 5)}
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyMint}
                      aria-label="Copy Solana mint address"
                      className="p-0.5 text-white/45 hover:text-white cursor-pointer"
                    >
                      {copiedMint ? (
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/90 whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{networkLabel} · Live CoinGecko Onchain</span>
              </div>
            </div>
          </div>

          {/* 3. MAIN TERMINAL SPLIT */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px]">
            {/* LEFT WORKSPACE */}
            <div className="min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto">
              {topTab === 'chart' && (
                <>
                  {/* Candlestick Chart Section */}
                  <section className="shrink-0 p-3.5 border-b border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums">
                        <span className="font-semibold text-white">{activePairTitle}</span>
                        {inspectedCandle && (
                          <>
                            <span className="text-white/35">·</span>
                            <span className="text-white/55">
                              O{' '}
                              <span
                                className={
                                  isInspectedBull
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-rose-400 font-semibold'
                                }
                              >
                                {formatPriceAxis(inspectedCandle.open, activePair)}
                              </span>
                            </span>
                            <span className="text-white/55">
                              H{' '}
                              <span
                                className={
                                  isInspectedBull
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-rose-400 font-semibold'
                                }
                              >
                                {formatPriceAxis(inspectedCandle.high, activePair)}
                              </span>
                            </span>
                            <span className="text-white/55">
                              L{' '}
                              <span
                                className={
                                  isInspectedBull
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-rose-400 font-semibold'
                                }
                              >
                                {formatPriceAxis(inspectedCandle.low, activePair)}
                              </span>
                            </span>
                            <span className="text-white/55">
                              C{' '}
                              <span
                                className={
                                  isInspectedBull
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-rose-400 font-semibold'
                                }
                              >
                                {formatPriceAxis(inspectedCandle.close, activePair)}
                              </span>
                            </span>
                            <span className="text-white/55">
                              Vol{' '}
                              <span className="text-white/85 font-semibold">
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
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              timeframe === tf
                                ? 'bg-white/14 text-white'
                                : 'text-white/50 hover:text-white hover:bg-white/6'
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Candlestick + Volume Histogram SVG */}
                    <div className="relative rounded-xl bg-[#0a0e17]/75 border border-white/10 overflow-hidden">
                      {isSolanaTokenPair && ohlcvLoading && candles.length === 0 ? (
                        <div className="h-[250px] sm:h-[285px] flex flex-col items-center justify-center gap-2 text-xs text-white/65">
                          <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" aria-hidden="true" />
                          <span>Loading live CoinGecko OHLCV candles...</span>
                        </div>
                      ) : isSolanaTokenPair && candles.length === 0 ? (
                        <div className="h-[250px] sm:h-[285px] flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-white/60">
                          <div>{ohlcvError || 'No OHLCV candles available for this timeframe yet.'}</div>
                          <button
                            type="button"
                            onClick={handleTriggerRefresh}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 font-semibold cursor-pointer"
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
                          className="w-full h-[250px] sm:h-[285px] block select-none cursor-crosshair"
                        >
                          {/* Horizontal Price Gridlines & Right Y-Axis Labels */}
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
                                  stroke="rgba(255,255,255,0.06)"
                                  strokeWidth="1"
                                />
                                <text
                                  x={svgW - padRight + 8}
                                  y={y + 3.5}
                                  fill="rgba(255,255,255,0.45)"
                                  fontSize="9.5"
                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                >
                                  {formatPriceAxis(val, activePair)}
                                </text>
                              </g>
                            );
                          })}

                          {/* Vertical Time Gridlines & Bottom X-Axis Labels */}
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
                                    stroke="rgba(255,255,255,0.04)"
                                    strokeWidth="1"
                                  />
                                  <text
                                    x={cx}
                                    y={svgH - 6}
                                    textAnchor="middle"
                                    fill="rgba(255,255,255,0.42)"
                                    fontSize="9.5"
                                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                  >
                                    {c.label}
                                  </text>
                                </g>
                              );
                            })}

                          {/* Volume Separator Line */}
                          <line
                            x1={padLeft}
                            y1={volTop - 6}
                            x2={svgW - padRight}
                            y2={volTop - 6}
                            stroke="rgba(255,255,255,0.07)"
                            strokeWidth="1"
                          />

                          {/* Candles + Volume Bars */}
                          {candles.map((c) => {
                            const cx = padLeft + (c.index + 0.5) * stepX;
                            const isBull = c.close >= c.open;
                            const color = isBull ? '#10b981' : '#f43f5e';
                            const volColor = isBull
                              ? 'rgba(16,185,129,0.34)'
                              : 'rgba(244,63,94,0.34)';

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
                                    fill="rgba(255,255,255,0.04)"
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

                          {/* Peak High Callout Tag */}
                          {highCandle && (
                            <g>
                              <rect
                                x={Math.min(
                                  svgW - padRight - 88,
                                  Math.max(
                                    padLeft,
                                    padLeft + (highCandle.index + 0.5) * stepX - 42,
                                  ),
                                )}
                                y={Math.max(4, priceToY(highCandle.high) - 18)}
                                width="84"
                                height="15"
                                rx="3"
                                fill="rgba(30,41,59,0.9)"
                                stroke="rgba(148,163,184,0.35)"
                              />
                              <text
                                x={
                                  Math.min(
                                    svgW - padRight - 88,
                                    Math.max(
                                      padLeft,
                                      padLeft + (highCandle.index + 0.5) * stepX - 42,
                                    ),
                                  ) + 42
                                }
                                y={Math.max(4, priceToY(highCandle.high) - 18) + 10.5}
                                textAnchor="middle"
                                fill="#cbd5e1"
                                fontSize="9"
                                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              >
                                H {formatPriceAxis(highCandle.high, activePair)}
                              </text>
                            </g>
                          )}

                          {/* Trough Low Callout Tag */}
                          {lowCandle && (
                            <g>
                              <rect
                                x={Math.min(
                                  svgW - padRight - 88,
                                  Math.max(
                                    padLeft,
                                    padLeft + (lowCandle.index + 0.5) * stepX - 42,
                                  ),
                                )}
                                y={Math.min(volTop - 22, priceToY(lowCandle.low) + 4)}
                                width="84"
                                height="15"
                                rx="3"
                                fill="rgba(30,41,59,0.9)"
                                stroke="rgba(148,163,184,0.35)"
                              />
                              <text
                                x={
                                  Math.min(
                                    svgW - padRight - 88,
                                    Math.max(
                                      padLeft,
                                      padLeft + (lowCandle.index + 0.5) * stepX - 42,
                                    ),
                                  ) + 42
                                }
                                y={Math.min(volTop - 22, priceToY(lowCandle.low) + 4) + 10.5}
                                textAnchor="middle"
                                fill="#cbd5e1"
                                fontSize="9"
                                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              >
                                L {formatPriceAxis(lowCandle.low, activePair)}
                              </text>
                            </g>
                          )}

                          {/* Active Current Price Line */}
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
                            {formatPriceAxis(chartStats.currentPrice, activePair)}
                          </text>

                          {/* Hover Crosshair */}
                          {hoveredCandleIdx !== null && candles[hoveredCandleIdx] && (
                            <g pointerEvents="none">
                              <line
                                x1={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                                y1={padTop}
                                x2={padLeft + (candles[hoveredCandleIdx].index + 0.5) * stepX}
                                y2={volTop + volPlotH}
                                stroke="rgba(255,255,255,0.28)"
                                strokeDasharray="2 2"
                              />
                            </g>
                          )}
                        </svg>
                      )}

                      {/* Chart Attribution & Pool Footer */}
                      <div className="px-3 py-1.5 border-t border-white/10 bg-black/35 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex items-center gap-2 text-white/55 min-w-0">
                          {isSolanaTokenPair ? (
                            <>
                              <span>
                                {ohlcvPoolAddress
                                  ? `Pool ${formatShortSolanaAddress(ohlcvPoolAddress)}`
                                  : 'Live Solana OHLCV'}
                              </span>
                              {ohlcvResolutionMode && (
                                <span className="text-white/35 hidden sm:inline">
                                  · {ohlcvResolutionMode === 'token_pro_direct' ? 'Pro Token OHLCV' : 'Pool OHLCV'}
                                </span>
                              )}
                              {ohlcvStale && (
                                <span className="text-amber-300/90">· Cached</span>
                              )}
                            </>
                          ) : (
                            <span>City Ledger · Live CoinGecko SOL/USD Reference</span>
                          )}
                        </div>
                        <CoinGeckoAttributionBadge variant="onchain" compact />
                      </div>
                    </div>
                  </section>

                  {/* Lower Tabbed Ledger */}
                  <section className="flex-1 min-h-0 flex flex-col">
                    <div className="shrink-0 px-4 border-b border-white/10 flex items-center gap-1 overflow-x-auto">
                      {(
                        [
                          {
                            id: 'trades',
                            label: isSolanaTokenPair
                              ? `Live Swaps (${livePoolTrades.length})`
                              : `City Trades (${cryptoTrades.length})`,
                          },
                          {
                            id: 'fish_nfts',
                            label: `Fish Market (${fishMarketListings.length})`,
                          },
                          {
                            id: 'collector_nfts',
                            label: `Collector Items (${collectorNftItems.length})`,
                          },
                          {
                            id: 'portfolio',
                            label: 'Portfolio',
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          data-dex-bottom-tab={tab.id}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setBottomTab(tab.id);
                          }}
                          className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            bottomTab === tab.id
                              ? 'border-emerald-400 text-white'
                              : 'border-transparent text-white/50 hover:text-white/85'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex-1 p-4 overflow-y-auto">
                      {bottomTab === 'trades' &&
                        (isSolanaTokenPair
                          ? renderSolanaPoolTradesTable()
                          : renderCityTradesTable())}
                      {(bottomTab === 'fish_nfts' || bottomTab === 'collector_nfts') &&
                        renderMarketplaceSection(false)}
                      {bottomTab === 'portfolio' && renderPortfolioSection()}
                    </div>
                  </section>
                </>
              )}

              {topTab === 'marketplace' && (
                <div className="flex-1 p-4 overflow-y-auto">{renderMarketplaceSection(true)}</div>
              )}

              {topTab === 'portfolio' && (
                <div className="flex-1 p-4 overflow-y-auto">{renderPortfolioSection()}</div>
              )}
            </div>

            {/* RIGHT EXECUTION & METRICS PANEL */}
            <aside className="min-h-0 overflow-y-auto p-3.5 space-y-3.5 bg-black/15">
              {/* 5m / 1h / 24h Change Row */}
              <div className="grid grid-cols-3 divide-x divide-white/10 rounded-xl bg-white/[0.04] border border-white/12 py-2 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-white/45">5m</div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      chartStats.pct5m >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {chartStats.pct5m >= 0 ? '+' : ''}
                    {chartStats.pct5m.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-white/45">1h</div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      chartStats.pct1h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {chartStats.pct1h >= 0 ? '+' : ''}
                    {chartStats.pct1h.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-white/45">24h</div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      chartStats.pct24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {chartStats.pct24h >= 0 ? '+' : ''}
                    {chartStats.pct24h.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Volume Ratio + Live Buy Pressure + Sparkline */}
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/12 space-y-2.5 tabular-nums">
                <div className="flex items-center justify-between text-[11px]">
                  <div>
                    <div className="text-white/45">24h Volume</div>
                    <div className="font-bold text-white mt-0.5">
                      {isSolanaTokenPair
                        ? formatCompactUsd(activeTokenDetail?.volume24hUsd)
                        : `${(
                            marketMetrics.totalRespiteSwapVol + marketMetrics.totalNftTradeVol
                          ).toLocaleString()} RESPITE`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-white/45">Buy Pressure</div>
                    <div className="font-bold text-emerald-400 mt-0.5">{buyPct}% Buy</div>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-rose-500/35 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${buyPct}%` }}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-white/45 mb-1">
                    <span>Recent Price Trend</span>
                    <span className="font-mono">
                      {activeSolanaSpec
                        ? `${activeSolanaSpec.symbol}/USDC`
                        : activePair === 'respite_sol'
                          ? 'RESPITE/SOL'
                          : 'CITY IDX'}
                    </span>
                  </div>
                  <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="w-full h-14 overflow-visible">
                    <defs>
                      <linearGradient id="dexSparkFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={isOverallPositive ? '#10b981' : '#f43f5e'}
                          stopOpacity="0.28"
                        />
                        <stop
                          offset="100%"
                          stopColor={isOverallPositive ? '#10b981' : '#f43f5e'}
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>
                    {sparkAreaPath && <path d={sparkAreaPath} fill="url(#dexSparkFill)" />}
                    {sparkLinePath && (
                      <path
                        d={sparkLinePath}
                        fill="none"
                        stroke={isOverallPositive ? '#10b981' : '#f43f5e'}
                        strokeWidth="1.75"
                      />
                    )}
                  </svg>
                </div>
              </div>

              {/* Execution Terminal Switcher: Jupiter Two-Way Swap | City RESPITE Top-Up */}
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/14 space-y-3">
                <div className="flex items-center justify-between gap-1 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSwapMode('jupiter');
                      if (!isSolanaTokenPair) setActivePair('sol_usdc');
                    }}
                    className={`flex-1 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      swapMode === 'jupiter'
                        ? 'bg-white/14 text-white'
                        : 'text-white/50 hover:text-white'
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
                    className={`flex-1 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      swapMode === 'respite_topup'
                        ? 'bg-white/14 text-white'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    City RESPITE
                  </button>
                </div>

                {swapMode === 'jupiter' && activeSolanaSpec ? (
                  <div className="space-y-2.5" data-dex-jupiter-swap="true">
                    {isDevnetCluster && (
                      <div
                        data-dex-devnet-jupiter-notice="true"
                        className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[10.5px] text-amber-100 space-y-1.5 leading-snug"
                      >
                        <div>
                          <strong className="text-amber-200">Devnet Active:</strong> Jupiter SPL
                          token swaps execute on <strong>Solana Mainnet</strong>. Use{' '}
                          <strong>City RESPITE</strong> for real on-chain{' '}
                          <strong>Solana Devnet</strong> transactions (SOL → RESPITE + Solscan
                          receipt).
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSwapMode('respite_topup');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 font-semibold text-[10px] cursor-pointer transition-colors"
                        >
                          Switch to City RESPITE (Devnet On-Chain)
                        </button>
                      </div>
                    )}
                    {/* Buy / Sell Two-Way Toggle */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/30 border border-white/10">
                      <button
                        type="button"
                        data-dex-trade-side="buy"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setTradeSide('buy');
                          setJupiterFeedback(null);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          tradeSide === 'buy'
                            ? 'bg-emerald-500 text-slate-950 shadow-sm'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        Buy {activeSolanaSpec.symbol}
                      </button>
                      <button
                        type="button"
                        data-dex-trade-side="sell"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setTradeSide('sell');
                          setJupiterFeedback(null);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          tradeSide === 'sell'
                            ? 'bg-rose-500 text-white shadow-sm'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        Sell {activeSolanaSpec.symbol}
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-white/55 tabular-nums">
                      <span>Pay ({tradeSide === 'buy' ? 'USDC' : activeSolanaSpec.symbol})</span>
                      <span>
                        {tradeSide === 'buy'
                          ? `Bal: ${usdcBalance.toFixed(2)} USDC`
                          : activeSolanaSpec.symbol === 'SOL'
                            ? `Bal: ${effectiveSolBalance.toFixed(4)} SOL`
                            : 'Solana SPL'}
                      </span>
                    </div>

                    <div className="relative flex items-center">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        data-dex-jupiter-input="true"
                        value={jupiterInputStr}
                        onChange={(e) => {
                          setJupiterInputStr(e.target.value);
                          setJupiterFeedback(null);
                        }}
                        aria-label="Swap input amount"
                        className="w-full h-10 pl-3 pr-16 rounded-xl bg-black/35 border border-white/15 focus:border-emerald-400/70 text-sm font-bold text-white tabular-nums focus:outline-none"
                      />
                      <span className="absolute right-3 text-xs font-bold text-emerald-300 pointer-events-none">
                        {tradeSide === 'buy' ? 'USDC' : activeSolanaSpec.symbol}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {(tradeSide === 'buy' ? ['5', '10', '25', '50'] : ['0.1', '0.5', '1', '5']).map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setJupiterInputStr(preset);
                              setJupiterFeedback(null);
                            }}
                            className="py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[10.5px] font-semibold text-white/80 tabular-nums cursor-pointer"
                          >
                            {tradeSide === 'buy' ? `$${preset}` : preset}
                          </button>
                        ),
                      )}
                    </div>

                    {/* Jupiter Live Quote Output */}
                    <div className="px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-white/55">Receive</span>
                        <span className="font-bold text-emerald-300">
                          {jupiterQuoteLoading
                            ? 'Quoting...'
                            : jupiterQuote
                              ? `${jupiterQuote.outAmountUi < 0.01 ? jupiterQuote.outAmountUi.toFixed(6) : jupiterQuote.outAmountUi.toFixed(4)} ${tradeSide === 'buy' ? activeSolanaSpec.symbol : 'USDC'}`
                              : '—'}
                        </span>
                      </div>
                      {jupiterQuote && (
                        <div className="flex items-center justify-between text-[10px] text-white/50">
                          <span>
                            {jupiterQuote.source === 'jupiter' ? 'Jupiter Quote' : 'CoinGecko Est.'} ·{' '}
                            {jupiterQuote.routeLabel}
                          </span>
                          <span>Fee &lt; $0.001</span>
                        </div>
                      )}
                    </div>

                    {!walletConnected && (
                      <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                        <span>Connect Solana wallet to swap.</span>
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

                    {jupiterFeedback && (
                      <div
                        className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                          jupiterFeedback.ok
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                        }`}
                      >
                        <div>{jupiterFeedback.text}</div>
                        {jupiterFeedback.txSig && (
                          <a
                            href={getSolscanTxUrl(jupiterFeedback.txSig)}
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

                    <button
                      type="button"
                      data-dex-jupiter-submit-btn="true"
                      disabled={
                        !walletConnected ||
                        jupiterSwapBusy ||
                        jupiterQuoteLoading ||
                        !jupiterQuote
                      }
                      onClick={async () => {
                        if (!walletConnected) {
                          onConnectWallet();
                          return;
                        }
                        if (!jupiterQuote || !activeSolanaSpec) return;
                        soundEngine.playUiClick();
                        if (isDevnetCluster) {
                          setJupiterFeedback({
                            ok: false,
                            text: 'Jupiter SPL swaps require Solana Mainnet. Switch to the City RESPITE tab above to execute real on-chain Solana Devnet SOL → RESPITE swaps.',
                          });
                          return;
                        }
                        setJupiterFeedback(null);
                        setJupiterSwapBusy(true);
                        try {
                          if (onExecuteSolanaSwap) {
                            const outcome = await onExecuteSolanaSwap({
                              inputMint: jupiterQuote.inputMint,
                              outputMint: jupiterQuote.outputMint,
                              inputAmount: Number(jupiterInputStr) || 0,
                              side: tradeSide,
                              symbol: activeSolanaSpec.symbol,
                              quote: jupiterQuote,
                            });
                            setJupiterFeedback({
                              ok: outcome.ok,
                              text: outcome.ok
                                ? `Swapped ${jupiterInputStr} ${tradeSide === 'buy' ? 'USDC' : activeSolanaSpec.symbol} via Jupiter.`
                                : outcome.error || 'Swap could not be completed.',
                              txSig: outcome.txSignature,
                            });
                          } else {
                            setJupiterFeedback({
                              ok: true,
                              text: `Live quote locked (${jupiterQuote.outAmountUi.toFixed(4)} ${tradeSide === 'buy' ? activeSolanaSpec.symbol : 'USDC'}). Connect an active Solana signer to broadcast.`,
                            });
                          }
                        } finally {
                          setJupiterSwapBusy(false);
                        }
                      }}
                      className={`w-full h-10 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all ${
                        walletConnected && jupiterQuote && !jupiterSwapBusy
                          ? tradeSide === 'buy'
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                            : 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                          : 'bg-white/10 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {jupiterSwapBusy
                          ? 'Routing via Jupiter...'
                          : isDevnetCluster
                            ? `Jupiter Mainnet Only (${activeSolanaSpec.symbol})`
                            : `${tradeSide === 'buy' ? 'Buy' : 'Sell'} ${activeSolanaSpec.symbol}`}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-white/55 tabular-nums">
                      <span>SOL → RESPITE ({networkLabel})</span>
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
                        className="w-full h-10 pl-3 pr-16 rounded-xl bg-black/35 border border-white/15 focus:border-emerald-400/70 text-sm font-bold text-white tabular-nums focus:outline-none"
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
                              Math.max(
                                0,
                                Number(Math.max(0, effectiveSolBalance - 0.01).toFixed(4)),
                              ),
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
                          className="py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[10.5px] font-semibold text-white/80 tabular-nums cursor-pointer transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-white/55">Receive</span>
                        <span data-dex-swap-output="true" className="font-bold text-emerald-300">
                          +{estimatedRespiteOutput.toLocaleString()} RESPITE
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-white/55">
                        <span>
                          1 RESPITE = ${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 1 SOL ≈{' '}
                          {respiteRatePerSol.toLocaleString()} RESPITE
                        </span>
                        <span>≈ ${(parsedSwapInput * effectiveSolUsd).toFixed(2)}</span>
                      </div>
                      <div className="text-[9.5px] text-emerald-300/80">
                        Live CoinGecko · Real on-chain {networkLabel} tx + Solscan receipt
                      </div>
                    </div>

                    {!walletConnected && (
                      <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                        <span>Connect Solana wallet to top up.</span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onConnectWallet();
                          }}
                          className="px-2.5 py-1 rounded-md bg-emerald-500 text-slate-950 font-semibold cursor-pointer shrink-0"
                        >
                          Sign in
                        </button>
                      </div>
                    )}

                    {exceedsKnownSolBalance && (
                      <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-[11px] text-rose-200">
                        Insufficient SOL ({effectiveSolBalance.toFixed(4)} SOL available).
                      </div>
                    )}

                    {swapErrorText && (
                      <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-[11px] text-rose-200">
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
                          : 'bg-white/10 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isSwapping
                          ? 'Confirming on Solana...'
                          : `Get ${estimatedRespiteOutput.toLocaleString()} RESPITE`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        switchTopTab('marketplace');
                      }}
                      className="w-full py-2 rounded-lg bg-white/8 hover:bg-white/14 text-white/85 text-[11px] font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Browse City Collectibles</span>
                    </button>

                    {lastSwapReceipt && (
                      <div
                        data-dex-swap-receipt="true"
                        className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 space-y-1"
                      >
                        <div className="font-semibold">
                          Swapped {lastSwapReceipt.solAmount ?? lastSwapReceipt.nearAmount ?? parsedSwapInput} SOL &rarr; +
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

              {/* Token & Network Summary Footer */}
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 text-[11px] tabular-nums">
                <div className="flex items-center justify-between text-white/75 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Market Info</span>
                  </span>
                  <span className="text-white/45 font-mono">SPL</span>
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-white/60">
                  <span>Network</span>
                  <span className="text-right font-semibold text-white">{networkLabel}</span>
                  <span>City Rate (CoinGecko)</span>
                  <span className="text-right font-semibold text-white">
                    1 R = ${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 1 SOL ≈{' '}
                    {respiteRatePerSol.toLocaleString()} R
                  </span>
                  <span>Collectible Floor</span>
                  <span className="text-right font-semibold text-emerald-300">
                    {marketMetrics.floorRespite.toLocaleString()} RESPITE
                  </span>
                  <span>Network Fee</span>
                  <span className="text-right font-semibold text-white">&lt; $0.001</span>
                </div>
                <div className="pt-1.5 border-t border-white/10 flex justify-end">
                  <CoinGeckoAttributionBadge variant="coingecko" compact />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <Fish3dPreviewModal fish={preview3dFish} onClose={() => setPreview3dFish(null)} />
      <Furniture3dPreviewModal
        item={preview3dFurniture}
        onClose={() => setPreview3dFurniture(null)}
      />
    </>
  );
};
