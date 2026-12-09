import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  BellRing,
  ChevronDown,
  ChevronRight,
  Coins,
  ExternalLink,
  Flame,
  Gauge,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import {
  fetchSolanaEcosystemMarkets,
  fetchSolanaOhlcv,
  fetchSolanaSimplePrices,
  fetchSolanaTokenCheck,
  fetchSolanaTokenPrices,
  fetchSolanaTokensMulti,
  fetchSolanaTrendingPools,
  filterSafeTrendingPools,
  isValidSolanaMintAddress,
  type CoinGeckoFullTokenCheck,
  type CoinGeckoMarketToken,
  type CoinGeckoMultiTokenItem,
  type CoinGeckoOhlcvCandle,
  type CoinGeckoPoolSummary,
  type CoinGeckoTokenPriceEntry,
} from '../lib/coingecko';
import { SOLANA_XSTOCKS_TOKENS } from '../lib/solanaConfig';
import {
  PULSE_STAKE_OPTIONS_RESPITE,
  computePoolSafetyHeadlineScore,
  evaluateMarketPulsePrediction,
  readMarketPulseStats,
  recordMarketPulseResult,
  type MarketPulsePredictionOutcome,
  type MarketPulseStats,
} from '../lib/citizenPassport';
import { soundEngine } from '../game/audio';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { TokenLogo } from './TokenLogo';
import { VerifiedCitizenBadge } from './CitizenPassportCardArtwork';
import {
  BearSilhouetteIcon,
  BullSilhouetteIcon,
  LivePulseSentimentChart,
  SegmentedCountdownRing,
  type PulseChartTimeframe,
} from './BullBearTerminalCharts';
import { SolanaPayCheckoutModal } from './SolanaPayCheckoutModal';

type DisplayCurrency = 'usd' | 'idr' | 'myr' | 'eur';
type PavilionTab = 'pulse_arena' | 'rwa_explorer';
type RwaCategory = 'All' | 'xStocks' | 'Gold' | 'US Treasuries' | 'Solana Core';
type SentimentViewMode = 'auto' | 'bull' | 'bear';

interface CuratedRwaAssetSpec {
  id: string;
  coinGeckoId?: string;
  symbol: string;
  name: string;
  category: Exclude<RwaCategory, 'All'>;
  referenceAsset: string;
  plainSummary: string;
  solanaMint?: string;
  isXStock?: boolean;
}

interface PulseArenaTokenCandidate {
  id: string;
  symbol: string;
  name: string;
  mint: string;
  coinGeckoId?: string;
  chainLabel: 'Solana' | 'Bitcoin' | 'Ethereum';
  isSolanaToken: boolean;
  poolAddress: string | null;
  imageUrl: string | null;
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  buyPressurePct: number;
  sparkline: number[];
  poolSummary?: CoinGeckoPoolSummary | null;
}

interface SessionRoundHistoryItem {
  id: string;
  symbol: string;
  direction: 'bull' | 'bear';
  status: 'win' | 'loss' | 'push';
  deltaPct: number;
}

const BASE_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = [
  {
    id: 'pax-gold',
    coinGeckoId: 'pax-gold',
    symbol: 'PAXG',
    name: 'PAX Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz London Good Delivery gold',
    plainSummary:
      'Tokenized physical gold held in regulated vaults. Track live bullion value in local currency with deep global liquidity.',
  },
  {
    id: 'tether-gold',
    coinGeckoId: 'tether-gold',
    symbol: 'XAUT',
    name: 'Tether Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz Swiss vaulted gold bar',
    plainSummary:
      'Digital ownership of vaulted gold bullion with continuous CoinGecko price discovery and deep secondary liquidity.',
  },
  {
    id: 'ondo-us-dollar-yield',
    coinGeckoId: 'ondo-us-dollar-yield',
    symbol: 'USDY',
    name: 'Ondo US Dollar Yield',
    category: 'US Treasuries',
    referenceAsset: 'Short-term US Treasury bills & bank deposits',
    plainSummary:
      'Yield-bearing tokenized US Treasury note on Solana designed for everyday stability next to volatile assets.',
    solanaMint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
  },
  {
    id: 'solana',
    coinGeckoId: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    category: 'Solana Core',
    referenceAsset: 'Native Solana network settlement asset',
    plainSummary:
      'Sub-second settlement layer powering Cerria payments, Citizen Passports, Blinks, and RWA trading.',
    solanaMint: 'So11111111111111111111111111111111111111112',
  },
  {
    id: 'jupiter-exchange-solana',
    coinGeckoId: 'jupiter-exchange-solana',
    symbol: 'JUP',
    name: 'Jupiter',
    category: 'Solana Core',
    referenceAsset: 'Solana DEX liquidity & swap routing layer',
    plainSummary:
      'Powering Cerria DEX swaps across long-tail Solana tokens, stablecoins, and tokenized stocks.',
    solanaMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  },
];

const XSTOCK_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = SOLANA_XSTOCKS_TOKENS.map((stock) => ({
  id: `xstock-${stock.mint}`,
  symbol: stock.symbol,
  name: stock.name,
  category: 'xStocks' as const,
  referenceAsset: `${stock.issuer} tracking ${stock.referenceAsset}`,
  plainSummary: `24/7 Solana exposure to ${stock.name} (${stock.referenceAsset}). Inspect live prices in your currency and check pool depth before trading.`,
  solanaMint: stock.mint,
  isXStock: true,
}));

const CURATED_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = [
  ...XSTOCK_RWA_ASSETS,
  ...BASE_RWA_ASSETS,
];

const FALLBACK_PULSE_CANDIDATES: readonly PulseArenaTokenCandidate[] = [
  {
    id: 'sol-fallback',
    symbol: 'SOL',
    name: 'Solana',
    mint: 'So11111111111111111111111111111111111111112',
    coinGeckoId: 'solana',
    chainLabel: 'Solana',
    isSolanaToken: true,
    poolAddress: null,
    imageUrl:
      'https://coin-images.coingecko.com/coins/images/4128/large/solana.png',
    priceUsd: 142.5,
    change24hPct: 4.18,
    volume24hUsd: 3_400_000_000,
    reserveUsd: 140_000_000,
    buyPressurePct: 58,
    sparkline: [134.2, 136.4, 135.8, 138.1, 139.9, 141.2, 142.5],
  },
  {
    id: 'btc-fallback',
    symbol: 'BTC',
    name: 'Bitcoin',
    mint: '',
    coinGeckoId: 'bitcoin',
    chainLabel: 'Bitcoin',
    isSolanaToken: false,
    poolAddress: null,
    imageUrl:
      'https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png',
    priceUsd: 88250,
    change24hPct: 2.34,
    volume24hUsd: 34_000_000_000,
    reserveUsd: null,
    buyPressurePct: 55,
    sparkline: [85600, 86120, 86900, 86450, 87310, 87900, 88250],
  },
  {
    id: 'eth-fallback',
    symbol: 'ETH',
    name: 'Ethereum',
    mint: '',
    coinGeckoId: 'ethereum',
    chainLabel: 'Ethereum',
    isSolanaToken: false,
    poolAddress: null,
    imageUrl:
      'https://coin-images.coingecko.com/coins/images/279/large/ethereum.png',
    priceUsd: 2460,
    change24hPct: -1.12,
    volume24hUsd: 18_500_000_000,
    reserveUsd: null,
    buyPressurePct: 47,
    sparkline: [2510, 2498, 2484, 2490, 2472, 2465, 2460],
  },
  {
    id: 'jup-fallback',
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    coinGeckoId: 'jupiter-exchange-solana',
    chainLabel: 'Solana',
    isSolanaToken: true,
    poolAddress: null,
    imageUrl: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
    priceUsd: 0.84,
    change24hPct: 6.24,
    volume24hUsd: 92_000_000,
    reserveUsd: 24_000_000,
    buyPressurePct: 61,
    sparkline: [0.76, 0.78, 0.77, 0.8, 0.81, 0.83, 0.84],
  },
  {
    id: 'bonk-fallback',
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    coinGeckoId: 'bonk',
    chainLabel: 'Solana',
    isSolanaToken: true,
    poolAddress: null,
    imageUrl: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587',
    priceUsd: 0.0000234,
    change24hPct: -2.41,
    volume24hUsd: 118_000_000,
    reserveUsd: 16_000_000,
    buyPressurePct: 46,
    sparkline: [0.0000248, 0.0000245, 0.0000241, 0.0000243, 0.0000238, 0.0000236, 0.0000234],
  },
];

const CURRENCY_META: Record<DisplayCurrency, { label: string; symbol: string; decimals: number }> = {
  usd: { label: 'USD', symbol: '$', decimals: 2 },
  idr: { label: 'IDR', symbol: 'Rp ', decimals: 0 },
  myr: { label: 'MYR', symbol: 'RM ', decimals: 2 },
  eur: { label: 'EUR', symbol: '€', decimals: 2 },
};

function formatCurrencyValue(usdPrice: number, fxRate: number, currency: DisplayCurrency): string {
  const val = usdPrice * fxRate;
  if (!Number.isFinite(val)) return '—';
  const meta = CURRENCY_META[currency];
  if (val > 0 && val < 0.01 && currency === 'usd') {
    return `${meta.symbol}${val.toFixed(6)}`;
  }
  if (val > 0 && val < 1 && currency === 'usd') {
    return `${meta.symbol}${val.toFixed(4)}`;
  }
  return `${meta.symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}

function formatCompactMarketUsd(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`;
  return `$${val.toFixed(0)}`;
}

function describeLiquidityPlainly(
  volume24hUsd?: number | null,
): { label: string; tone: 'emerald' | 'amber' | 'slate' } {
  if (typeof volume24hUsd !== 'number' || !Number.isFinite(volume24hUsd) || volume24hUsd <= 0) {
    return { label: 'Live CoinGecko feed active', tone: 'slate' };
  }
  if (volume24hUsd >= 25_000_000) return { label: 'Deep liquidity — easy to trade', tone: 'emerald' };
  if (volume24hUsd >= 2_000_000) return { label: 'Healthy daily trading volume', tone: 'emerald' };
  if (volume24hUsd >= 250_000) return { label: 'Moderate volume — check spread', tone: 'amber' };
  return { label: 'Niche pool — verify depth', tone: 'amber' };
}

const DaylightSparklineSvg: React.FC<{
  prices?: number[];
  positive: boolean;
  width?: number;
  height?: number;
}> = ({ prices, positive, width = 128, height = 38 }) => {
  if (!prices || prices.length < 2) {
    return (
      <span className="text-[11px] font-medium text-[#5f6f58]">
        Live on-chain pool
      </span>
    );
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const strokeColor = positive ? '#52a81d' : '#e11d48';
  const fillTop = positive ? 'rgba(101,184,40,0.22)' : 'rgba(225,29,72,0.16)';

  const coords = prices.map((p, idx) => {
    const x = (idx / (prices.length - 1)) * width;
    const y = height - 4 - ((p - min) / span) * (height - 8);
    return { x, y };
  });
  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `M 0,${height} L ${coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' L ')} L ${width},${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <path d={areaPath} fill={fillTop} />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
};

export interface CoinGeckoRwaPavilionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTokenCheck: (mintAddress?: string) => void;
  onOpenDexSwap: () => void;
  onSwitchToSolanaStore: () => void;
  respiteBalance?: number;
  solBalance?: number;
  usdcBalance?: number;
  liveSolUsdPrice?: number;
  accountWalletAddress?: string;
  walletConnected?: boolean;
  onConnectWallet?: () => void;
  onOpenWalletTopUp?: () => void;
  playerDisplayName?: string;
  avatarUrl?: string;
  isVerifiedCitizen?: boolean;
  onPlaceMarketPulseBet?: (params: {
    direction: 'bull' | 'bear';
    stakeRespite: number;
    tokenSymbol: string;
    tokenMint: string;
    entryPriceUsd: number;
    currency?: 'RESPITE' | 'SOL' | 'USDC';
    qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string };
  }) => Promise<{ ok: boolean; txHash?: string; explorerUrl?: string; error?: string }>;
  onSettleMarketPulseBet?: (params: {
    outcome: MarketPulsePredictionOutcome;
    tokenSymbol: string;
    tokenMint: string;
    entryPriceUsd: number;
    settledPriceUsd: number;
    betTxHash?: string;
  }) => Promise<void> | void;
}

const PULSE_ROUND_DURATION_SECONDS = 15;

export const CoinGeckoRwaPavilionModal: React.FC<CoinGeckoRwaPavilionModalProps> = ({
  isOpen,
  onClose,
  onOpenTokenCheck,
  onOpenDexSwap,
  onSwitchToSolanaStore,
  respiteBalance = 0,
  solBalance = 0,
  usdcBalance = 0,
  liveSolUsdPrice = 150,
  accountWalletAddress = '',
  walletConnected = false,
  onConnectWallet,
  onOpenWalletTopUp,
  playerDisplayName = 'Citizen',
  avatarUrl,
  isVerifiedCitizen = false,
  onPlaceMarketPulseBet,
  onSettleMarketPulseBet,
}) => {
  const [activeTab, setActiveTab] = useState<PavilionTab>('pulse_arena');
  const [markets, setMarkets] = useState<CoinGeckoMarketToken[]>([]);
  const [trendingPools, setTrendingPools] = useState<CoinGeckoPoolSummary[]>([]);
  const [xStockPrices, setXStockPrices] = useState<Record<string, CoinGeckoTokenPriceEntry>>({});
  const [xStockMeta, setXStockMeta] = useState<Record<string, CoinGeckoMultiTokenItem>>({});
  const [fxRates, setFxRates] = useState<Record<DisplayCurrency, number>>({
    usd: 1,
    idr: 16000,
    myr: 4.45,
    eur: 0.92,
  });
  const [currency, setCurrency] = useState<DisplayCurrency>('usd');
  const [categoryFilter, setCategoryFilter] = useState<RwaCategory>('All');
  const [selectedId, setSelectedId] = useState<string>(CURATED_RWA_ASSETS[0].id);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

  // Bull vs Bear Live Prediction Terminal State (Real On-Chain RESPITE Wagering)
  const [candidateIdx, setCandidateIdx] = useState<number>(0);
  const [isAssetMenuOpen, setIsAssetMenuOpen] = useState<boolean>(false);
  const [sentimentView, setSentimentView] = useState<SentimentViewMode>('auto');
  const [showIntelDrawer, setShowIntelDrawer] = useState<boolean>(false);
  const [reversalAlertEnabled, setReversalAlertEnabled] = useState<boolean>(false);
  const [reversalAlertBanner, setReversalAlertBanner] = useState<string | null>(null);
  const [activeTokenCheck, setActiveTokenCheck] = useState<CoinGeckoFullTokenCheck | null>(null);
  const [activeOhlcvSeries, setActiveOhlcvSeries] = useState<number[]>([]);
  const [activeOhlcvCandles, setActiveOhlcvCandles] = useState<CoinGeckoOhlcvCandle[]>([]);
  const [activeResolvedPoolAddress, setActiveResolvedPoolAddress] = useState<string | null>(null);
  const [chartTimeframe, setChartTimeframe] = useState<PulseChartTimeframe>('1h');
  const [pendingAtomicCheckoutDir, setPendingAtomicCheckoutDir] = useState<'bull' | 'bear' | null>(
    null,
  );
  const [liveTickHistory, setLiveTickHistory] = useState<number[]>([]);
  const [stakeRespite, setStakeRespite] = useState<number>(PULSE_STAKE_OPTIONS_RESPITE[0]);
  const [secondsLeft, setSecondsLeft] = useState<number>(PULSE_ROUND_DURATION_SECONDS);
  const [roundPhase, setRoundPhase] = useState<
    'ready' | 'confirming_tx' | 'counting' | 'settling' | 'settled'
  >('ready');
  const [chosenDirection, setChosenDirection] = useState<'bull' | 'bear' | null>(null);
  const [lockedEntryPriceUsd, setLockedEntryPriceUsd] = useState<number | null>(null);
  const [liveCountdownPriceUsd, setLiveCountdownPriceUsd] = useState<number | null>(null);
  const [settledPriceUsd, setSettledPriceUsd] = useState<number | null>(null);
  const [betTxHash, setBetTxHash] = useState<string | null>(null);
  const [betExplorerUrl, setBetExplorerUrl] = useState<string | null>(null);
  const [betError, setBetError] = useState<string | null>(null);
  const [roundOutcome, setRoundOutcome] = useState<MarketPulsePredictionOutcome | null>(null);
  const [pulseStats, setPulseStats] = useState<MarketPulseStats>(() => readMarketPulseStats());
  const [recentRounds, setRecentRounds] = useState<SessionRoundHistoryItem[]>([]);
  const roundSettlingRef = useRef<boolean>(false);
  const assetDropdownRef = useRef<HTMLDivElement | null>(null);

  const loadLiveGuildData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const ids = Array.from(
        new Set([
          ...BASE_RWA_ASSETS.map((a) => a.coinGeckoId!).filter(Boolean),
          'bitcoin',
          'ethereum',
          'bonk',
          'dogwifcoin',
        ]),
      );
      const xMints = SOLANA_XSTOCKS_TOKENS.map((s) => s.mint);
      const [marketRows, simpleFx, onchainPrices, onchainMulti, rawTrending] = await Promise.all([
        fetchSolanaEcosystemMarkets(ids).catch(() => []),
        fetchSolanaSimplePrices(['usd-coin'], ['usd', 'idr', 'myr', 'eur']).catch(() => null),
        fetchSolanaTokenPrices(xMints).catch(() => ({} as Record<string, CoinGeckoTokenPriceEntry>)),
        fetchSolanaTokensMulti(xMints).catch(() => ({} as Record<string, CoinGeckoMultiTokenItem>)),
        fetchSolanaTrendingPools({ duration: '1h' }).catch(() => []),
      ]);

      setMarkets(marketRows);
      setXStockPrices(onchainPrices || {});
      setXStockMeta(onchainMulti || {});
      setTrendingPools(filterSafeTrendingPools(rawTrending));

      const usdcFx = simpleFx?.['usd-coin'];
      if (usdcFx) {
        setFxRates({
          usd: 1,
          idr: typeof usdcFx.idr === 'number' && usdcFx.idr > 0 ? usdcFx.idr : 16000,
          myr: typeof usdcFx.myr === 'number' && usdcFx.myr > 0 ? usdcFx.myr : 4.45,
          eur: typeof usdcFx.eur === 'number' && usdcFx.eur > 0 ? usdcFx.eur : 0.92,
        });
      }
      setLastUpdatedLabel(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      );

      // Keep 3D rooftop LED billboard on Lot N-01 synced with live CoinGecko data
      const billboardPayload = marketRows.slice(0, 4).map((m) => ({
        symbol: m.symbol.toUpperCase(),
        priceUsd: m.current_price,
        change24h: m.price_change_percentage_24h,
      }));
      if (billboardPayload.length > 0) {
        window.dispatchEvent(
          new CustomEvent('flagship-billboard-live-prices', { detail: billboardPayload }),
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach CoinGecko right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadLiveGuildData();
  }, [isOpen, loadLiveGuildData]);

  // Close asset selector menu on outside click
  useEffect(() => {
    if (!isAssetMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (assetDropdownRef.current && !assetDropdownRef.current.contains(e.target as Node)) {
        setIsAssetMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [isAssetMenuOpen]);

  const marketById = useMemo(() => {
    const map = new Map<string, CoinGeckoMarketToken>();
    for (const m of markets) map.set(m.id, m);
    return map;
  }, [markets]);

  // Build ordered list of multi-chain leaders (SOL, BTC, ETH, JUP) + live trending Solana pools
  const pulseCandidates = useMemo<PulseArenaTokenCandidate[]>(() => {
    const list: PulseArenaTokenCandidate[] = [];
    const seenKeys = new Set<string>();

    const majorSpecs: Array<{
      id: string;
      symbol: string;
      name: string;
      mint: string;
      chainLabel: 'Solana' | 'Bitcoin' | 'Ethereum';
      isSolanaToken: boolean;
      fallback: PulseArenaTokenCandidate;
    }> = [
      {
        id: 'solana',
        symbol: 'SOL',
        name: 'Solana',
        mint: 'So11111111111111111111111111111111111111112',
        chainLabel: 'Solana',
        isSolanaToken: true,
        fallback: FALLBACK_PULSE_CANDIDATES[0],
      },
      {
        id: 'bitcoin',
        symbol: 'BTC',
        name: 'Bitcoin',
        mint: '',
        chainLabel: 'Bitcoin',
        isSolanaToken: false,
        fallback: FALLBACK_PULSE_CANDIDATES[1],
      },
      {
        id: 'ethereum',
        symbol: 'ETH',
        name: 'Ethereum',
        mint: '',
        chainLabel: 'Ethereum',
        isSolanaToken: false,
        fallback: FALLBACK_PULSE_CANDIDATES[2],
      },
      {
        id: 'jupiter-exchange-solana',
        symbol: 'JUP',
        name: 'Jupiter',
        mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        chainLabel: 'Solana',
        isSolanaToken: true,
        fallback: FALLBACK_PULSE_CANDIDATES[3],
      },
    ];

    for (const spec of majorSpecs) {
      const m = marketById.get(spec.id);
      const changePct = m?.price_change_percentage_24h ?? spec.fallback.change24hPct;
      const buyEst = Math.max(25, Math.min(78, Math.round(50 + changePct * 1.8)));
      const key = spec.mint || spec.id;
      seenKeys.add(key);
      list.push({
        id: `${spec.symbol.toLowerCase()}-live`,
        symbol: spec.symbol,
        name: spec.name,
        mint: spec.mint,
        coinGeckoId: spec.id,
        chainLabel: spec.chainLabel,
        isSolanaToken: spec.isSolanaToken,
        poolAddress: null,
        imageUrl: m?.image ?? spec.fallback.imageUrl,
        priceUsd: m?.current_price ?? spec.fallback.priceUsd,
        change24hPct: changePct,
        volume24hUsd: m?.total_volume ?? spec.fallback.volume24hUsd,
        reserveUsd: spec.fallback.reserveUsd,
        buyPressurePct: buyEst,
        sparkline: m?.sparkline_in_7d?.price ?? spec.fallback.sparkline,
      });
    }

    for (const pool of trendingPools) {
      const mint = pool.baseTokenAddress;
      if (!mint || seenKeys.has(mint)) continue;
      seenKeys.add(mint);
      const buys = pool.buys24h ?? 0;
      const sells = pool.sells24h ?? 0;
      const buyPct = buys + sells > 0 ? Math.round((buys / (buys + sells)) * 100) : 52;
      list.push({
        id: `pool-${pool.address}`,
        symbol: (pool.baseTokenSymbol || 'POOL').toUpperCase(),
        name: pool.baseTokenName || pool.name || 'Solana Pool',
        mint,
        chainLabel: 'Solana',
        isSolanaToken: true,
        poolAddress: pool.address,
        imageUrl: pool.baseTokenImageUrl ?? null,
        priceUsd: pool.priceUsd ?? 1,
        change24hPct: pool.priceChange24h ?? 0,
        volume24hUsd: pool.volume24hUsd,
        reserveUsd: pool.reserveUsd,
        buyPressurePct: buyPct,
        sparkline: [],
        poolSummary: pool,
      });
      if (list.length >= 10) break;
    }

    for (const fallback of FALLBACK_PULSE_CANDIDATES) {
      const key = fallback.mint || fallback.coinGeckoId || fallback.id;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        list.push(fallback);
      }
    }

    return list;
  }, [marketById, trendingPools]);

  const activeCandidate =
    pulseCandidates[candidateIdx % Math.max(1, pulseCandidates.length)] ??
    FALLBACK_PULSE_CANDIDATES[0];

  // Fetch detailed pool safety & OHLCV candles for Solana tokens; use real 7d/24h sparklines for BTC/ETH
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setActiveTokenCheck(null);
    setActiveOhlcvSeries([]);
    setActiveOhlcvCandles([]);
    setActiveResolvedPoolAddress(activeCandidate?.poolAddress ?? null);
    setLiveTickHistory([]);
    setReversalAlertBanner(null);

    if (!activeCandidate?.isSolanaToken || !isValidSolanaMintAddress(activeCandidate.mint)) {
      return;
    }

    const tfParams: { timeframe: 'minute' | 'hour' | 'day'; aggregate: number; limit: number } =
      chartTimeframe === '15m'
        ? { timeframe: 'minute', aggregate: 15, limit: 32 }
        : chartTimeframe === '4h'
          ? { timeframe: 'hour', aggregate: 4, limit: 32 }
          : chartTimeframe === '1d'
            ? { timeframe: 'day', aggregate: 1, limit: 30 }
            : { timeframe: 'hour', aggregate: 1, limit: 28 };

    void Promise.all([
      fetchSolanaTokenCheck(activeCandidate.mint).catch(() => null),
      fetchSolanaOhlcv({
        pool: activeCandidate.poolAddress ?? undefined,
        address: activeCandidate.poolAddress ? undefined : activeCandidate.mint,
        timeframe: tfParams.timeframe,
        aggregate: tfParams.aggregate,
        limit: tfParams.limit,
      }).catch(() => null),
    ]).then(([checkRes, ohlcvRes]) => {
      if (cancelled) return;
      if (checkRes) setActiveTokenCheck(checkRes);
      if (ohlcvRes?.poolAddress) {
        setActiveResolvedPoolAddress(ohlcvRes.poolAddress);
      }
      if (ohlcvRes && ohlcvRes.candles.length >= 2) {
        setActiveOhlcvCandles(ohlcvRes.candles);
        setActiveOhlcvSeries(ohlcvRes.candles.map((c) => c.close));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeCandidate.id,
    activeCandidate.isSolanaToken,
    activeCandidate.mint,
    activeCandidate.poolAddress,
    chartTimeframe,
  ]);

  const fetchSpotPriceForCandidate = useCallback(
    async (candidate: PulseArenaTokenCandidate, fallbackPrice: number): Promise<number> => {
      if (candidate.coinGeckoId) {
        const simple = await fetchSolanaSimplePrices([candidate.coinGeckoId], ['usd']).catch(
          () => null,
        );
        const coinUsd = simple?.[candidate.coinGeckoId]?.usd;
        if (typeof coinUsd === 'number' && coinUsd > 0) return coinUsd;
      }
      if (candidate.isSolanaToken && isValidSolanaMintAddress(candidate.mint)) {
        const fresh = await fetchSolanaTokenPrices([candidate.mint]).catch(
          () => ({} as Record<string, CoinGeckoTokenPriceEntry>),
        );
        const tokenUsd = fresh?.[candidate.mint]?.priceUsd;
        if (typeof tokenUsd === 'number' && tokenUsd > 0) return tokenUsd;
      }
      return fallbackPrice;
    },
    [],
  );

  const liveCountdownPriceRef = useRef<number | null>(liveCountdownPriceUsd);
  liveCountdownPriceRef.current = liveCountdownPriceUsd;

  // Settle active wager against live CoinGecko spot feed when 15s countdown reaches 0
  const settleLiveCountdownRound = useCallback(async () => {
    if (roundSettlingRef.current || !chosenDirection) return;
    roundSettlingRef.current = true;
    setRoundPhase('settling');

    try {
      const entryPrice =
        lockedEntryPriceUsd && lockedEntryPriceUsd > 0
          ? lockedEntryPriceUsd
          : activeTokenCheck?.priceUsd ?? activeCandidate.priceUsd;
      const finalSpot = await fetchSpotPriceForCandidate(
        activeCandidate,
        liveCountdownPriceRef.current ?? entryPrice,
      );
      setSettledPriceUsd(finalSpot);
      setLiveTickHistory((prev) => [...prev, finalSpot].slice(-20));

      const outcome = evaluateMarketPulsePrediction({
        direction: chosenDirection,
        stakeRespite,
        initialPriceUsd: entryPrice,
        settledPriceUsd: finalSpot,
        isVerifiedCitizen,
      });
      setRoundOutcome(outcome);
      setRoundPhase('settled');
      setRecentRounds((prev) => [
        {
          id: `${Date.now()}-${activeCandidate.symbol}`,
          symbol: activeCandidate.symbol,
          direction: chosenDirection,
          status: outcome.outcomeStatus,
          deltaPct: outcome.deltaPct,
        },
        ...prev,
      ].slice(0, 10));

      if (reversalAlertEnabled && Math.abs(outcome.deltaPct) >= 0.05) {
        setReversalAlertBanner(
          `${activeCandidate.symbol} moved ${outcome.deltaPct >= 0 ? '+' : ''}${outcome.deltaPct.toFixed(3)}% vs entry.`,
        );
      }

      if (outcome.isWin) {
        soundEngine.playUiConfirm();
      } else {
        soundEngine.playUiClick();
      }
      setPulseStats((prev) => recordMarketPulseResult(prev, outcome));
      await onSettleMarketPulseBet?.({
        outcome,
        tokenSymbol: activeCandidate.symbol,
        tokenMint: activeCandidate.mint || activeCandidate.coinGeckoId || activeCandidate.id,
        entryPriceUsd: entryPrice,
        settledPriceUsd: finalSpot,
        betTxHash: betTxHash ?? undefined,
      });
    } catch (err) {
      setBetError(
        err instanceof Error
          ? err.message
          : 'Unable to settle this round right now. Please try again.',
      );
      setRoundPhase('ready');
      setChosenDirection(null);
    } finally {
      roundSettlingRef.current = false;
    }
  }, [
    activeCandidate,
    activeTokenCheck?.priceUsd,
    betTxHash,
    chosenDirection,
    fetchSpotPriceForCandidate,
    isVerifiedCitizen,
    lockedEntryPriceUsd,
    onSettleMarketPulseBet,
    reversalAlertEnabled,
    stakeRespite,
  ]);

  // Real 15-second live round countdown ONLY runs once wallet transaction is confirmed
  useEffect(() => {
    if (!isOpen || roundPhase !== 'counting') return;
    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isOpen, roundPhase]);

  // Trigger settlement cleanly outside the state updater when countdown reaches 0
  useEffect(() => {
    if (isOpen && roundPhase === 'counting' && secondsLeft === 0) {
      void settleLiveCountdownRound();
    }
  }, [isOpen, roundPhase, secondsLeft, settleLiveCountdownRound]);

  // Poll live CoinGecko price mid-round so the live terminal chart & beacon respond in real time
  useEffect(() => {
    if (!isOpen || roundPhase !== 'counting') return;
    if (secondsLeft !== 12 && secondsLeft !== 8 && secondsLeft !== 4) return;
    let cancelled = false;
    void fetchSpotPriceForCandidate(
      activeCandidate,
      liveCountdownPriceUsd ?? lockedEntryPriceUsd ?? activeCandidate.priceUsd,
    ).then((latest) => {
      if (!cancelled && latest > 0) {
        setLiveCountdownPriceUsd(latest);
        setLiveTickHistory((prev) => [...prev, latest].slice(-20));
        if (reversalAlertEnabled && lockedEntryPriceUsd && lockedEntryPriceUsd > 0) {
          const swingPct = ((latest - lockedEntryPriceUsd) / lockedEntryPriceUsd) * 100;
          if (Math.abs(swingPct) >= 0.05) {
            setReversalAlertBanner(
              `Trend Alert: ${activeCandidate.symbol} ticked ${swingPct >= 0 ? '+' : ''}${swingPct.toFixed(3)}% from locked entry.`,
            );
          }
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeCandidate,
    fetchSpotPriceForCandidate,
    isOpen,
    liveCountdownPriceUsd,
    lockedEntryPriceUsd,
    reversalAlertEnabled,
    roundPhase,
    secondsLeft,
  ]);

  const executeMarketPulseWager = async (
    dir: 'bull' | 'bear',
    options?: {
      currency?: 'RESPITE' | 'SOL' | 'USDC';
      qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string };
    },
  ): Promise<{ ok: boolean; txHash?: string; explorerUrl?: string; error?: string }> => {
    if (!onPlaceMarketPulseBet) {
      const errMsg = 'On-chain wagering handler is not ready yet.';
      setBetError(errMsg);
      return { ok: false, error: errMsg };
    }

    setChosenDirection(dir);
    setRoundPhase('confirming_tx');
    roundSettlingRef.current = false;

    try {
      const freshEntry = await fetchSpotPriceForCandidate(
        activeCandidate,
        activeTokenCheck?.priceUsd ?? activeCandidate.priceUsd,
      );
      const txRes = await onPlaceMarketPulseBet({
        direction: dir,
        stakeRespite,
        tokenSymbol: activeCandidate.symbol,
        tokenMint: activeCandidate.mint || activeCandidate.coinGeckoId || activeCandidate.id,
        entryPriceUsd: freshEntry,
        currency: options?.currency ?? 'RESPITE',
        qrReceipt: options?.qrReceipt,
      });
      if (!txRes.ok) {
        setChosenDirection(null);
        setRoundPhase('ready');
        const errMsg =
          txRes.error || 'Wallet transaction was cancelled. Your balance was not charged.';
        setBetError(errMsg);
        return { ok: false, error: errMsg };
      }

      soundEngine.playUiConfirm();
      setBetTxHash(txRes.txHash || null);
      setBetExplorerUrl(txRes.explorerUrl || null);
      setLockedEntryPriceUsd(freshEntry);
      setLiveCountdownPriceUsd(freshEntry);
      setLiveTickHistory([freshEntry]);
      setSettledPriceUsd(null);
      setSecondsLeft(PULSE_ROUND_DURATION_SECONDS);
      setRoundPhase('counting');
      return { ok: true, txHash: txRes.txHash, explorerUrl: txRes.explorerUrl };
    } catch (err) {
      setChosenDirection(null);
      setRoundPhase('ready');
      const errMsg =
        err instanceof Error ? err.message : 'Unable to lock your on-chain wager.';
      setBetError(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const handleVoteDirection = async (dir: 'bull' | 'bear') => {
    if (roundPhase !== 'ready') return;
    soundEngine.playUiClick();
    setBetError(null);
    setReversalAlertBanner(null);

    if (!walletConnected) {
      // Allow Solana Pay QR checkout even before connecting, or prompt wallet connect inside checkout
      setPendingAtomicCheckoutDir(dir);
      return;
    }
    if (respiteBalance < stakeRespite) {
      // Seamless Atomic Swap-and-Pay (SOL / USDC / Solana Pay QR -> auto-settled in RESPITE)
      setPendingAtomicCheckoutDir(dir);
      return;
    }
    await executeMarketPulseWager(dir, { currency: 'RESPITE' });
  };

  const handleSelectCandidate = (idx: number) => {
    if (roundPhase === 'confirming_tx' || roundPhase === 'counting' || roundPhase === 'settling') {
      return;
    }
    soundEngine.playUiClick();
    setCandidateIdx(idx);
    setIsAssetMenuOpen(false);
    setChosenDirection(null);
    setLockedEntryPriceUsd(null);
    setLiveCountdownPriceUsd(null);
    setLiveTickHistory([]);
    setSettledPriceUsd(null);
    setBetTxHash(null);
    setBetExplorerUrl(null);
    setBetError(null);
    setRoundOutcome(null);
    setSecondsLeft(PULSE_ROUND_DURATION_SECONDS);
    setRoundPhase('ready');
  };

  const handleNextRound = (advanceToken = true) => {
    if (roundPhase === 'confirming_tx' || roundPhase === 'counting' || roundPhase === 'settling') {
      return;
    }
    soundEngine.playUiClick();
    if (advanceToken) {
      setCandidateIdx((prev) => (prev + 1) % Math.max(1, pulseCandidates.length));
    }
    setChosenDirection(null);
    setLockedEntryPriceUsd(null);
    setLiveCountdownPriceUsd(null);
    setLiveTickHistory([]);
    setSettledPriceUsd(null);
    setBetTxHash(null);
    setBetExplorerUrl(null);
    setBetError(null);
    setRoundOutcome(null);
    setSecondsLeft(PULSE_ROUND_DURATION_SECONDS);
    setRoundPhase('ready');
  };

  const resolveAssetMetrics = (spec: CuratedRwaAssetSpec) => {
    if (spec.isXStock && spec.solanaMint) {
      const priceEntry = xStockPrices[spec.solanaMint];
      const multi = xStockMeta[spec.solanaMint];
      const priceUsd =
        (typeof priceEntry?.priceUsd === 'number' && priceEntry.priceUsd > 0
          ? priceEntry.priceUsd
          : null) ??
        (typeof multi?.priceUsd === 'number' && multi.priceUsd > 0 ? multi.priceUsd : null);
      return {
        priceUsd,
        change24h:
          typeof priceEntry?.priceChange24h === 'number' ? priceEntry.priceChange24h : null,
        volume24hUsd: multi?.volume24hUsd ?? null,
        marketCapUsd: multi?.marketCapUsd ?? multi?.fdvUsd ?? null,
        sparkline: undefined as number[] | undefined,
        imageUrl: multi?.imageUrl ?? null,
      };
    }
    const m = spec.coinGeckoId ? marketById.get(spec.coinGeckoId) : undefined;
    return {
      priceUsd: typeof m?.current_price === 'number' ? m.current_price : null,
      change24h:
        typeof m?.price_change_percentage_24h === 'number' ? m.price_change_percentage_24h : null,
      volume24hUsd: typeof m?.total_volume === 'number' ? m.total_volume : null,
      marketCapUsd: typeof m?.market_cap === 'number' ? m.market_cap : null,
      sparkline: m?.sparkline_in_7d?.price,
      imageUrl: m?.image ?? null,
    };
  };

  const filteredSpecs = useMemo(
    () =>
      categoryFilter === 'All'
        ? CURATED_RWA_ASSETS
        : CURATED_RWA_ASSETS.filter((a) => a.category === categoryFilter),
    [categoryFilter],
  );

  useEffect(() => {
    if (!filteredSpecs.some((a) => a.id === selectedId) && filteredSpecs.length > 0) {
      setSelectedId(filteredSpecs[0].id);
    }
  }, [filteredSpecs, selectedId]);

  const selectedSpec =
    CURATED_RWA_ASSETS.find((a) => a.id === selectedId) ?? CURATED_RWA_ASSETS[0];
  const selectedMetrics = resolveAssetMetrics(selectedSpec);
  const selectedLiquidity = describeLiquidityPlainly(selectedMetrics.volume24hUsd);

  if (!isOpen) return null;

  const fx = fxRates[currency];
  const isRoundBusy =
    roundPhase === 'confirming_tx' || roundPhase === 'counting' || roundPhase === 'settling';
  const activeDisplayPrice =
    roundPhase === 'counting' && liveCountdownPriceUsd
      ? liveCountdownPriceUsd
      : activeTokenCheck?.priceUsd ?? activeCandidate.priceUsd;
  const activeDisplayChange = activeTokenCheck?.priceChange24h ?? activeCandidate.change24hPct;
  const baseChartPoints =
    activeOhlcvSeries.length >= 2 ? activeOhlcvSeries : activeCandidate.sparkline;
  const activeChartPoints =
    liveTickHistory.length > 0
      ? [...baseChartPoints.slice(-22), ...liveTickHistory]
      : baseChartPoints;
  const safetyHeadline = computePoolSafetyHeadlineScore(
    activeCandidate.poolSummary,
    activeTokenCheck,
  );
  const multiplier = isVerifiedCitizen ? 1.95 : 1.85;
  const potentialPayoutRespite = Math.round(stakeRespite * multiplier);

  // Market-wide real sentiment index derived strictly from loaded CoinGecko candidates
  const marketAverageChange24h =
    pulseCandidates.reduce((sum, c) => sum + c.change24hPct, 0) /
    Math.max(1, pulseCandidates.length);
  const marketSentimentIndex = Math.max(
    10,
    Math.min(92, Math.round(50 + marketAverageChange24h * 4)),
  );
  const resolvedSentimentTone: 'bull' | 'bear' =
    sentimentView === 'bull'
      ? 'bull'
      : sentimentView === 'bear'
        ? 'bear'
        : activeDisplayChange >= 0
          ? 'bull'
          : 'bear';

  const topGainersList = [...pulseCandidates]
    .sort((a, b) => b.change24hPct - a.change24hPct)
    .slice(0, 3);
  const dipWatchList = [...pulseCandidates]
    .sort((a, b) => a.change24hPct - b.change24hPct)
    .slice(0, 3);
  const winRatePct =
    pulseStats.rounds > 0 ? Math.round((pulseStats.wins / pulseStats.rounds) * 100) : 0;

  const bullRatioSegments = Math.max(1, Math.min(5, Math.round((activeCandidate.buyPressurePct / 100) * 5)));
  const bearRatioSegments = Math.max(1, 5 - bullRatioSegments);

  const respiteEquivalent =
    selectedMetrics.priceUsd && selectedMetrics.priceUsd > 0
      ? Math.round(selectedMetrics.priceUsd / 0.01)
      : null;

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-slate-900/45 backdrop-blur-[6px] p-2 sm:p-3.5"
      data-flagship-modal="coingecko-rwa"
      role="dialog"
      aria-modal="true"
      aria-label="CoinGecko Market Pulse Guild"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isRoundBusy) onClose();
      }}
    >
      <div className="relative w-full max-w-[95vw] xl:max-w-[1620px] max-h-[93vh] flex flex-col rounded-[26px] bg-[#FAFBF7] text-[#182214] shadow-[0_28px_80px_rgba(15,23,42,0.28)] border border-[#D8E2CA] overflow-hidden">
        {/* Top Sentiment Accent Ribbon (Daylight Lime <-> Coral Shift) */}
        <div
          className="h-1 w-full shrink-0 transition-all duration-300"
          style={{
            background:
              resolvedSentimentTone === 'bear'
                ? 'linear-gradient(90deg, #E5483A 0%, #F59E0B 55%, #65B828 100%)'
                : 'linear-gradient(90deg, #65B828 0%, #8DC647 55%, #14F195 100%)',
          }}
        />

        {/* Compact Daylight Header */}
        <header className="shrink-0 bg-white border-b border-[#E5ECD9] px-4 sm:px-5 pt-2.5 pb-2 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#ECF7DF] border border-[#C6E3A3] flex items-center justify-center shrink-0">
                <img
                  src="/assets/branding/coingecko-logo.svg"
                  alt="CoinGecko"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[#567440] leading-tight">
                  Multi-Chain Sentiment Terminal · On-Chain RESPITE
                </div>
                <h2 className="text-base sm:text-[17px] font-bold leading-tight text-[#14200F]">
                  CoinGecko Market Pulse Guild
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#ECF7DF] border border-[#BBE28F] text-xs font-bold text-[#254A0A] tabular-nums whitespace-nowrap">
                <Coins className="w-3.5 h-3.5 text-[#4C9A17] shrink-0" />
                <span>{respiteBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} RESPITE</span>
              </div>

              <button
                type="button"
                disabled={isRoundBusy}
                onClick={onSwitchToSolanaStore}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F3EEFF] hover:bg-[#EAE1FF] text-xs font-bold text-[#5B21B6] border border-[#D8C7FF] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <span>Solana Passport Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={isRoundBusy}
                onClick={onClose}
                aria-label="Close CoinGecko Guild"
                className="w-8 h-8 rounded-xl bg-[#F1F5EC] hover:bg-[#E4ECD9] border border-[#D9E3CA] flex items-center justify-center text-[#45563B] hover:text-[#14200F] transition-colors cursor-pointer shrink-0 disabled:opacity-45"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sub-Toolbar: Mode Tabs + Bull/Bear View Switch + Currency */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#EDF3E3]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#EEF3E6] p-0.5 border border-[#DDE7CE]">
                <button
                  type="button"
                  onClick={() => setActiveTab('pulse_arena')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'pulse_arena'
                      ? 'bg-[#65B828] text-white shadow-sm'
                      : 'text-[#4B5D41] hover:text-[#14200F]'
                  }`}
                >
                  Bull vs Bear Arena
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rwa_explorer')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'rwa_explorer'
                      ? 'bg-[#65B828] text-white shadow-sm'
                      : 'text-[#4B5D41] hover:text-[#14200F]'
                  }`}
                >
                  RWA &amp; xStocks
                </button>
              </div>

              {activeTab === 'pulse_arena' && (
                <div
                  className="inline-flex rounded-xl bg-[#EEF3E6] p-0.5 border border-[#DDE7CE]"
                  role="group"
                  aria-label="Market Sentiment Mode"
                >
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'bull', label: 'Bull Mode' },
                      { id: 'bear', label: 'Bear Mode' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSentimentView(mode.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        sentimentView === mode.id
                          ? mode.id === 'bear'
                            ? 'bg-[#E5483A] text-white shadow-xs'
                            : mode.id === 'bull'
                              ? 'bg-[#65B828] text-white shadow-xs'
                              : 'bg-white text-[#14200F] shadow-xs'
                          : 'text-[#5C6D52] hover:text-[#14200F]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSwitchToSolanaStore}
                className="sm:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EEFF] hover:bg-[#EAE1FF] text-[11px] font-bold text-[#5B21B6] border border-[#D8C7FF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Passport</span>
                <ChevronRight className="w-3 h-3" />
              </button>

              <div
                className="inline-flex rounded-xl bg-[#EEF3E6] p-0.5 border border-[#DDE7CE]"
                role="group"
                aria-label="Display currency"
              >
                {(['usd', 'idr', 'myr', 'eur'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      currency === cur
                        ? 'bg-white text-[#14200F] shadow-xs'
                        : 'text-[#5C6D52] hover:text-[#14200F]'
                    }`}
                  >
                    {CURRENCY_META[cur].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </header>

        {/* TAB 1: BULL VS BEAR LIVE SENTIMENT & PREDICTION TERMINAL (FITS VIEWPORT) */}
        {activeTab === 'pulse_arena' ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3.5 bg-[#FAFBF7]">
            <div className="mx-auto min-h-full grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              {/* LEFT TERMINAL STAGE (9 cols on xl desktop for wide candle chart) */}
              <div
                className={`lg:col-span-8 xl:col-span-9 rounded-2xl border bg-white p-3 sm:p-3.5 shadow-[0_10px_26px_rgba(34,58,20,0.05)] flex flex-col justify-between gap-2.5 transition-colors duration-300 ${
                  resolvedSentimentTone === 'bear' ? 'border-[#F2CAC5]' : 'border-[#DCE6CC]'
                }`}
              >
                {/* 1. Unified Top Terminal Control Row: Asset Selector + Bear/Countdown/Bull Tug + Alerts */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5ECD9] bg-[#F7FAF2] px-3 py-1.5">
                  {/* Asset Dropdown */}
                  <div className="relative" ref={assetDropdownRef}>
                    <button
                      type="button"
                      disabled={isRoundBusy}
                      onClick={() => setIsAssetMenuOpen((o) => !o)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#ECF7DF] border border-[#D4E1C1] transition-colors cursor-pointer disabled:opacity-55"
                    >
                      <TokenLogo
                        symbol={activeCandidate.symbol}
                        mint={activeCandidate.mint || undefined}
                        imageUrl={activeCandidate.imageUrl}
                        size={24}
                      />
                      <div className="text-left leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-[#14200F]">
                            {activeCandidate.name}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-[#5C6D52]">
                            {activeCandidate.symbol}
                          </span>
                        </div>
                        <div className="text-[10px] font-semibold text-[#5E7055]">
                          {activeCandidate.chainLabel} ·{' '}
                          <span
                            className={`font-mono font-bold ${
                              activeDisplayChange >= 0 ? 'text-[#4C9A17]' : 'text-[#DC2626]'
                            }`}
                          >
                            {activeDisplayChange >= 0 ? '+' : ''}
                            {activeDisplayChange.toFixed(2)}%
                          </span>
                        </div>
                      </div>
                      <ChevronDown className="w-3.5 h-3.5 text-[#4B5D41]" />
                    </button>

                    {isAssetMenuOpen && (
                      <div className="absolute left-0 top-full mt-1.5 z-30 w-72 max-h-64 overflow-y-auto rounded-2xl bg-white border border-[#D4E1C1] shadow-[0_18px_40px_rgba(15,23,42,0.16)] p-1.5 space-y-0.5">
                        {pulseCandidates.map((cand, idx) => {
                          const pos = cand.change24hPct >= 0;
                          const isCurrent = cand.id === activeCandidate.id;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => handleSelectCandidate(idx)}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                                isCurrent ? 'bg-[#ECF7DF]' : 'hover:bg-[#F5F9EF]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <TokenLogo
                                  symbol={cand.symbol}
                                  mint={cand.mint || undefined}
                                  imageUrl={cand.imageUrl}
                                  size={22}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#14200F] truncate">
                                    {cand.symbol}{' '}
                                    <span className="font-normal text-[#5C6D52]">
                                      · {cand.chainLabel}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-[#6B7D62] truncate">
                                    {cand.name}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-[11px] font-mono font-bold text-[#14200F] tabular-nums">
                                  {formatCurrencyValue(cand.priceUsd, fx, currency)}
                                </div>
                                <div
                                  className={`text-[10px] font-mono font-bold tabular-nums ${
                                    pos ? 'text-[#4C9A17]' : 'text-[#DC2626]'
                                  }`}
                                >
                                  {pos ? '+' : ''}
                                  {cand.change24hPct.toFixed(2)}%
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Center Bear Silhouettes + 56px Segmented Countdown Dial + Bull Silhouettes */}
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div
                      className="hidden sm:flex items-center gap-0.5"
                      title={`${100 - activeCandidate.buyPressurePct}% Bear Sell Flow`}
                    >
                      {Array.from({ length: 4 }).map((_, i) => (
                        <span
                          key={i}
                          className={`transition-all ${
                            i >= 4 - Math.min(4, bearRatioSegments)
                              ? 'text-[#E5483A] opacity-100'
                              : 'text-[#C8D3BA] opacity-55'
                          }`}
                        >
                          <BearSilhouetteIcon className="w-7 h-5" />
                        </span>
                      ))}
                    </div>

                    <SegmentedCountdownRing
                      secondsLeft={secondsLeft}
                      totalSeconds={PULSE_ROUND_DURATION_SECONDS}
                      roundPhase={roundPhase}
                      directionTone={
                        chosenDirection ?? (resolvedSentimentTone === 'bear' ? 'bear' : 'bull')
                      }
                    />

                    <div
                      className="hidden sm:flex items-center gap-0.5"
                      title={`${activeCandidate.buyPressurePct}% Bull Buy Flow`}
                    >
                      {Array.from({ length: 4 }).map((_, i) => (
                        <span
                          key={i}
                          className={`transition-all ${
                            i < Math.min(4, bullRatioSegments)
                              ? 'text-[#52A81D] opacity-100'
                              : 'text-[#C8D3BA] opacity-55'
                          }`}
                        >
                          <BullSilhouetteIcon className="w-7 h-5" />
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Right Alert + Sync Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setReversalAlertEnabled((prev) => !prev);
                        setReversalAlertBanner(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                        reversalAlertEnabled
                          ? 'bg-[#FEF6D8] border-[#F5CE5D] text-[#6B4100]'
                          : 'bg-white border-[#D8E2CA] text-[#4B5D41] hover:bg-[#ECF7DF]'
                      }`}
                      title="Alert on live round spot swing >= 0.05%"
                    >
                      {reversalAlertEnabled ? (
                        <BellRing className="w-3.5 h-3.5 text-[#C27803]" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden md:inline">
                        {reversalAlertEnabled ? 'Alert On' : 'Alert'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void loadLiveGuildData()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#ECF7DF] border border-[#D8E2CA] text-[11px] font-bold text-[#3F5732] transition-colors cursor-pointer disabled:opacity-50"
                      title={lastUpdatedLabel ? `Last synced ${lastUpdatedLabel}` : 'Refresh CoinGecko feeds'}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#52A81D] ${loading ? 'animate-spin' : ''}`} />
                      <span className="hidden md:inline">Sync</span>
                    </button>
                  </div>
                </div>

                {reversalAlertBanner && (
                  <div className="rounded-xl bg-[#FEF6D8] border border-[#F5CE5D] px-3 py-1.5 text-[11px] font-bold text-[#6B4100] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BellRing className="w-3.5 h-3.5 text-[#C27803] shrink-0" />
                      <span>{reversalAlertBanner}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReversalAlertBanner(null)}
                      className="underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* 2. Interactive Live Price, OHLCV & GeckoTerminal Chart */}
                <LivePulseSentimentChart
                  points={activeChartPoints}
                  ohlcvCandles={activeOhlcvCandles}
                  geckoTerminalPoolAddress={activeResolvedPoolAddress ?? activeCandidate.poolAddress}
                  timeframe={chartTimeframe}
                  onTimeframeChange={setChartTimeframe}
                  showTimeframeControls={activeCandidate.isSolanaToken}
                  symbol={activeCandidate.symbol}
                  formattedLivePrice={formatCurrencyValue(activeDisplayPrice, fx, currency)}
                  formattedLockedEntry={
                    lockedEntryPriceUsd !== null
                      ? formatCurrencyValue(lockedEntryPriceUsd, fx, currency)
                      : null
                  }
                  lockedEntryPriceUsd={lockedEntryPriceUsd}
                  livePriceUsd={activeDisplayPrice}
                  sentimentMode={resolvedSentimentTone}
                  roundPhase={roundPhase}
                  secondsLeft={secondsLeft}
                  formatAxisPrice={(usd) => formatCurrencyValue(usd, fx, currency)}
                />

                {/* 3. Single-Row Compact Stats Strip + Inline Session Calls */}
                <div className="rounded-2xl border border-[#E2EAD5] bg-[#F7FAF2] px-3 py-2 space-y-1.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                    <div className="rounded-xl bg-[#FEF6D8] border border-[#F5CE5D] px-2.5 py-1.5">
                      <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold uppercase text-[#8B5D12]">
                        <span>Payout ({multiplier}x)</span>
                        {isVerifiedCitizen && <VerifiedCitizenBadge size="xs" />}
                      </div>
                      <div className="text-sm font-black font-mono text-[#6B4100] tabular-nums">
                        {potentialPayoutRespite} RESPITE
                      </div>
                    </div>

                    <div className="px-2">
                      <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#607257]">
                        Win Rate
                      </div>
                      <div className="text-sm font-black font-mono text-[#14200F] tabular-nums">
                        {pulseStats.rounds > 0 ? `${winRatePct}%` : '—'}{' '}
                        <span className="text-[11px] font-semibold text-[#5E7055]">
                          ({pulseStats.wins}/{pulseStats.rounds})
                        </span>
                      </div>
                    </div>

                    <div className="px-2">
                      <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#607257]">
                        RESPITE Won
                      </div>
                      <div className="text-sm font-black font-mono text-[#4C9A17] tabular-nums">
                        +{pulseStats.totalRespiteEarned.toLocaleString()}
                      </div>
                    </div>

                    <div className="px-2">
                      <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#607257]">
                        24h Vol · Safety
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-black font-mono text-[#14200F] tabular-nums">
                        <span>
                          {formatCompactMarketUsd(
                            activeTokenCheck?.volume24hUsd ?? activeCandidate.volume24hUsd,
                          )}
                        </span>
                        {activeCandidate.isSolanaToken && (
                          <button
                            type="button"
                            onClick={() => onOpenTokenCheck(activeCandidate.mint)}
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#4C9A17] hover:underline cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{safetyHeadline.score}/100</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {recentRounds.length > 0 && (
                    <div className="pt-1.5 border-t border-[#E4ECD8] flex flex-wrap items-center gap-1.5">
                      <span className="text-[9.5px] font-bold uppercase text-[#5E7055] mr-1">
                        Calls:
                      </span>
                      {recentRounds.slice(0, 6).map((r) => (
                        <span
                          key={r.id}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                            r.status === 'win'
                              ? 'bg-[#ECF7DF] border-[#BBE28F] text-[#254A0A]'
                              : r.status === 'push'
                                ? 'bg-[#FEF6D8] border-[#F5CE5D] text-[#6B4100]'
                                : 'bg-[#FFF5F4] border-[#F6B8B1] text-[#8C1D18]'
                          }`}
                        >
                          {r.direction === 'bull' ? (
                            <BullSilhouetteIcon className="w-3 h-2.5" />
                          ) : (
                            <BearSilhouetteIcon className="w-3 h-2.5" />
                          )}
                          <span>{r.symbol}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. Compact 5-Option Stake Bar + Conditional Wallet Status */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-5 gap-2">
                    {PULSE_STAKE_OPTIONS_RESPITE.map((amt) => {
                      const selected = stakeRespite === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={roundPhase !== 'ready'}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setBetError(null);
                            setStakeRespite(amt);
                          }}
                          className={`py-1.5 px-2 rounded-xl text-center transition-all cursor-pointer disabled:opacity-55 border ${
                            selected
                              ? 'bg-gradient-to-b from-[#FEF6D8] to-[#FBD36B] border-[#E8A317] text-[#5B3500] shadow-xs'
                              : 'bg-[#F4F8EE] hover:bg-[#ECF3E2] border-[#D8E2CA] text-[#14200F]'
                          }`}
                        >
                          <span className="text-sm sm:text-base font-black font-mono tabular-nums">
                            {amt}
                          </span>{' '}
                          <span className="text-[9px] font-bold uppercase opacity-75">RESPITE</span>
                        </button>
                      );
                    })}
                  </div>

                  {((lockedEntryPriceUsd !== null && roundPhase !== 'ready') ||
                    !walletConnected ||
                    respiteBalance < stakeRespite ||
                    betExplorerUrl) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-0.5">
                      {lockedEntryPriceUsd !== null && roundPhase !== 'ready' ? (
                        <span className="font-mono font-bold text-[#254A0A] bg-[#ECF7DF] border border-[#C2E09D] px-2 py-0.5 rounded-lg text-[11px]">
                          Locked Entry: {formatCurrencyValue(lockedEntryPriceUsd, fx, currency)}
                        </span>
                      ) : !walletConnected && onConnectWallet ? (
                        <button
                          type="button"
                          onClick={onConnectWallet}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <Wallet className="w-3 h-3 text-[#14F195]" />
                          <span>Connect Solana Wallet to Bet RESPITE</span>
                        </button>
                      ) : respiteBalance < stakeRespite ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#ECF7DF] border border-[#BBE28F] text-[#254A0A] text-[11px] font-bold">
                            <span>
                              Auto-Pay active: Wager with SOL, USDC, or Solana Pay QR (settled in RESPITE)
                            </span>
                          </span>
                          {onOpenWalletTopUp && (
                            <button
                              type="button"
                              onClick={onOpenWalletTopUp}
                              className="text-[11px] font-bold text-[#4C9A17] hover:underline cursor-pointer"
                            >
                              Top Up RESPITE
                            </button>
                          )}
                        </div>
                      ) : <span />}

                      {betExplorerUrl && (roundPhase === 'counting' || roundPhase === 'settling') && (
                        <a
                          href={betExplorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4C9A17] hover:underline"
                        >
                          <span>On-Chain Receipt</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {betError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FFF5F4] border border-[#F6B8B1] px-3 py-2 text-xs font-semibold text-[#8C1D18] flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{betError}</span>
                    {!walletConnected && onConnectWallet ? (
                      <button
                        type="button"
                        onClick={onConnectWallet}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Connect Wallet
                      </button>
                    ) : respiteBalance < stakeRespite && onOpenWalletTopUp ? (
                      <button
                        type="button"
                        onClick={onOpenWalletTopUp}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                      >
                        Top Up RESPITE
                      </button>
                    ) : null}
                  </div>
                )}

                {/* 5. Bottom 3-Part CTA Row OR Settled Result Banner */}
                {roundPhase === 'settled' && roundOutcome ? (
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                      roundOutcome.outcomeStatus === 'win'
                        ? 'bg-[#EDF9E1] border-[#8DD358] text-[#1A3808]'
                        : roundOutcome.outcomeStatus === 'push'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-[#FFF5F4] border-[#F6B8B1] text-[#5C1A14]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-black">{roundOutcome.summaryText}</div>
                      <div className="text-[11px] opacity-85 flex flex-wrap items-center gap-x-2">
                        <span>
                          Entry:{' '}
                          {lockedEntryPriceUsd !== null
                            ? formatCurrencyValue(lockedEntryPriceUsd, fx, currency)
                            : '—'}{' '}
                          -&gt; Close:{' '}
                          {settledPriceUsd !== null
                            ? formatCurrencyValue(settledPriceUsd, fx, currency)
                            : '—'}
                        </span>
                        {betExplorerUrl && (
                          <a
                            href={betExplorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold underline"
                          >
                            <span>On-Chain Tx</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeCandidate.isSolanaToken && (
                        <button
                          type="button"
                          onClick={() => onOpenTokenCheck(activeCandidate.mint)}
                          className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer transition-colors"
                        >
                          Safety Check
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleNextRound(false)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#65B828] hover:bg-[#57A220] text-white text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
                      >
                        Play Next Round
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-12 gap-2.5 items-stretch">
                    <button
                      type="button"
                      disabled={roundPhase !== 'ready'}
                      onClick={() => void handleVoteDirection('bear')}
                      className={`col-span-5 min-h-[46px] px-3 py-2 rounded-2xl flex items-center justify-center gap-2 text-sm sm:text-base font-black text-white transition-all cursor-pointer disabled:opacity-65 ${
                        chosenDirection === 'bear'
                          ? 'bg-[#D93D2F] ring-4 ring-[#FECACA]'
                          : 'bg-[#F05A48] hover:bg-[#E14A38] shadow-[0_4px_0_#B73121] active:translate-y-[2px]'
                      }`}
                    >
                      {roundPhase === 'confirming_tx' && chosenDirection === 'bear' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <BearSilhouetteIcon className="w-6 h-5 shrink-0" />
                      )}
                      <span>Down Pool</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowIntelDrawer((prev) => !prev);
                      }}
                      className={`col-span-2 min-h-[46px] rounded-2xl flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                        showIntelDrawer
                          ? 'bg-[#F59E0B] text-white border-[#C27803] shadow-inner'
                          : 'bg-gradient-to-b from-[#FEF6D8] to-[#FBD36B] hover:from-[#FDEEB7] hover:to-[#F7C548] text-[#6B4100] border-[#E8A317] shadow-[0_4px_0_#C27803] active:translate-y-[2px]'
                      }`}
                      title="Toggle Live Market Sentiment Radar & Buy Heatmap"
                      aria-expanded={showIntelDrawer}
                    >
                      <Trophy className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline text-[10px] font-black uppercase">
                        Radar
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={roundPhase !== 'ready'}
                      onClick={() => void handleVoteDirection('bull')}
                      className={`col-span-5 min-h-[46px] px-3 py-2 rounded-2xl flex items-center justify-center gap-2 text-sm sm:text-base font-black text-white transition-all cursor-pointer disabled:opacity-65 ${
                        chosenDirection === 'bull'
                          ? 'bg-[#4E9D19] ring-4 ring-[#B9EB8F]'
                          : 'bg-[#6EC32E] hover:bg-[#61B223] shadow-[0_4px_0_#448215] active:translate-y-[2px]'
                      }`}
                    >
                      {roundPhase === 'confirming_tx' && chosenDirection === 'bull' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <BullSilhouetteIcon className="w-6 h-5 shrink-0" />
                      )}
                      <span>Up Pool</span>
                    </button>
                  </div>
                )}

                {/* Collapsible Trophy Radar Drawer: Fear/Confidence Index + Buy Pressure Heatmap */}
                {showIntelDrawer && (
                  <div className="rounded-2xl border border-[#F5CE5D] bg-[#FFFDF4] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-[#6B4100] uppercase tracking-wider">
                        <Gauge className="w-3.5 h-3.5 text-[#C27803]" />
                        <span>Live Sentiment Radar &amp; Buy Heatmap</span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#6B4100]">
                        Index {marketSentimentIndex}/100 (
                        {marketSentimentIndex >= 58
                          ? 'Bullish'
                          : marketSentimentIndex <= 42
                            ? 'Fear Zone'
                            : 'Balanced'}
                        )
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-gradient-to-r from-[#E5483A] via-[#F59E0B] to-[#65B828] relative overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 w-1.5 bg-[#14200F] ring-2 ring-white rounded-full transition-all duration-300"
                        style={{ left: `calc(${marketSentimentIndex}% - 3px)` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {pulseCandidates.slice(0, 6).map((cand, idx) => {
                        const pos = cand.change24hPct >= 0;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            disabled={isRoundBusy}
                            onClick={() => handleSelectCandidate(idx)}
                            className={`rounded-xl border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                              pos
                                ? 'bg-[#ECF7DF] border-[#C2E09D] hover:bg-[#E1F1CE]'
                                : 'bg-[#FFF5F4] border-[#F6B8B1] hover:bg-[#FCEAE8]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#14200F]">
                              <span>{cand.symbol}</span>
                              <span className={pos ? 'text-[#4C9A17]' : 'text-[#DC2626]'}>
                                {pos ? '+' : ''}
                                {cand.change24hPct.toFixed(1)}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR: UP POOL & DOWN POOL */}
              <aside className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between gap-3">
                {/* UP POOL CARD */}
                <div className="flex-1 rounded-2xl border border-[#BBE28F] bg-white p-3.5 shadow-[0_8px_22px_rgba(34,58,20,0.05)] flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#4C9A17]">
                        Bullish Momentum
                      </div>
                      <h3 className="text-base font-black text-[#4C9A17] leading-tight">Up Pool</h3>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-[#ECF7DF] border border-[#C6E3A3] flex items-center justify-center text-[#52A81D]">
                      <BullSilhouetteIcon className="w-6 h-5" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] font-bold">
                      <span className="text-[#4C9A17] font-mono">
                        {activeCandidate.buyPressurePct}% Buy Pressure
                      </span>
                      <span className="text-[#5C6D52]">{activeCandidate.symbol}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#EDF3E3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#65B828] transition-all duration-300"
                        style={{ width: `${activeCandidate.buyPressurePct}%` }}
                      />
                    </div>
                  </div>

                  {chosenDirection === 'bull' && (
                    <div className="rounded-xl bg-[#ECF7DF] border border-[#8DD358] p-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={playerDisplayName}
                            className="w-7 h-7 rounded-full object-cover border border-[#52A81D] shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#52A81D] text-white font-black text-[10px] flex items-center justify-center shrink-0">
                            {playerDisplayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#14200F] truncate">
                            <span className="truncate">{playerDisplayName}</span>
                            {isVerifiedCitizen && <VerifiedCitizenBadge size="xs" />}
                          </div>
                          <div className="text-[9.5px] font-bold text-[#4C9A17]">
                            Active Bull · {activeCandidate.symbol}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-black font-mono text-[#254A0A] shrink-0">
                        {stakeRespite} RESPITE
                      </span>
                    </div>
                  )}

                  <div className="pt-1 border-t border-[#EDF3E3] space-y-1">
                    <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-[#5C6D52]">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-[#52A81D]" />
                        <span>Top Gainers</span>
                      </span>
                      <span>Click to load</span>
                    </div>
                    <div className="space-y-1">
                      {topGainersList.map((tok) => {
                        const targetIdx = pulseCandidates.findIndex((c) => c.id === tok.id);
                        const isSelected = tok.id === activeCandidate.id;
                        return (
                          <button
                            key={tok.id}
                            type="button"
                            disabled={isRoundBusy}
                            onClick={() => {
                              if (targetIdx >= 0) handleSelectCandidate(targetIdx);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                              isSelected
                                ? 'bg-[#ECF7DF] border-[#8DD358]'
                                : 'bg-[#FAFDF6] hover:bg-[#F1F8E7] border-[#E4ECD8]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TokenLogo
                                symbol={tok.symbol}
                                mint={tok.mint || undefined}
                                imageUrl={tok.imageUrl}
                                size={20}
                              />
                              <span className="text-xs font-bold text-[#14200F] truncate">
                                {tok.symbol}
                              </span>
                              <span className="text-[10px] font-mono text-[#5C6D52] tabular-nums">
                                {formatCurrencyValue(tok.priceUsd, fx, currency)}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-extrabold tabular-nums shrink-0 ${
                                tok.change24hPct >= 0 ? 'text-[#4C9A17]' : 'text-[#DC2626]'
                              }`}
                            >
                              {tok.change24hPct >= 0 ? '+' : ''}
                              {tok.change24hPct.toFixed(2)}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* DOWN POOL CARD */}
                <div className="flex-1 rounded-2xl border border-[#F6B8B1] bg-white p-3.5 shadow-[0_8px_22px_rgba(34,58,20,0.05)] flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#C93B2B]">
                        Downtrend &amp; Dip Watch
                      </div>
                      <h3 className="text-base font-black text-[#E5483A] leading-tight">Down Pool</h3>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-[#FFF5F4] border border-[#F6B8B1] flex items-center justify-center text-[#E5483A]">
                      <BearSilhouetteIcon className="w-6 h-5" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] font-bold">
                      <span className="inline-flex items-center gap-1 text-[#C93B2B]">
                        <Activity className="w-3 h-3" />
                        <span>Sentiment {marketSentimentIndex}/100</span>
                      </span>
                      <span className="font-mono text-[#8C1D18]">
                        {100 - activeCandidate.buyPressurePct}% Sell
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#FCEAE8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E5483A] transition-all duration-300"
                        style={{ width: `${100 - activeCandidate.buyPressurePct}%` }}
                      />
                    </div>
                  </div>

                  {chosenDirection === 'bear' && (
                    <div className="rounded-xl bg-[#FFF5F4] border border-[#F6B8B1] p-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={playerDisplayName}
                            className="w-7 h-7 rounded-full object-cover border border-[#E5483A] shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#E5483A] text-white font-black text-[10px] flex items-center justify-center shrink-0">
                            {playerDisplayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#14200F] truncate">
                            <span className="truncate">{playerDisplayName}</span>
                            {isVerifiedCitizen && <VerifiedCitizenBadge size="xs" />}
                          </div>
                          <div className="text-[9.5px] font-bold text-[#C93B2B]">
                            Active Bear · {activeCandidate.symbol}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-black font-mono text-[#8C1D18] shrink-0">
                        {stakeRespite} RESPITE
                      </span>
                    </div>
                  )}

                  <div className="pt-1 border-t border-[#F7DFDC] space-y-1">
                    <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-[#8C4A43]">
                      <span>Top Losers &amp; Cooling Pools</span>
                      <span>Click to load</span>
                    </div>
                    <div className="space-y-1">
                      {dipWatchList.map((tok) => {
                        const targetIdx = pulseCandidates.findIndex((c) => c.id === tok.id);
                        const isSelected = tok.id === activeCandidate.id;
                        return (
                          <button
                            key={tok.id}
                            type="button"
                            disabled={isRoundBusy}
                            onClick={() => {
                              if (targetIdx >= 0) handleSelectCandidate(targetIdx);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                              isSelected
                                ? 'bg-[#FFF5F4] border-[#E5483A]'
                                : 'bg-[#FFFDFD] hover:bg-[#FFF5F4] border-[#F3DCDA]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TokenLogo
                                symbol={tok.symbol}
                                mint={tok.mint || undefined}
                                imageUrl={tok.imageUrl}
                                size={20}
                              />
                              <span className="text-xs font-bold text-[#14200F] truncate">
                                {tok.symbol}
                              </span>
                              <span className="text-[10px] font-mono text-[#5C6D52] tabular-nums">
                                {formatCompactMarketUsd(tok.volume24hUsd)}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-extrabold tabular-nums shrink-0 ${
                                tok.change24hPct >= 0 ? 'text-[#4C9A17]' : 'text-[#DC2626]'
                              }`}
                            >
                              {tok.change24hPct >= 0 ? '+' : ''}
                              {tok.change24hPct.toFixed(2)}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        ) : (
          /* TAB 2: BRIGHT DAYLIGHT RWA & XSTOCKS LIVE EXPLORER */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFBF7]">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-2.5 border-b border-[#E5ECD9] bg-[#F4F8EE]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'xStocks', 'Gold', 'US Treasuries', 'Solana Core'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#65B828] text-white shadow-xs'
                        : 'bg-white text-[#4E6144] border border-[#DCE6CC] hover:text-[#14200F]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void loadLiveGuildData()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#EDF3E4] text-xs font-bold text-[#3D5231] border border-[#D8E2CA] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#52A31C] ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Prices</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              {/* Left: RWA & xStocks Market List */}
              <div className="lg:col-span-7 overflow-y-auto divide-y divide-[#E7EFE0] border-b lg:border-b-0 lg:border-r border-[#E2EAD5] bg-white">
                {errorMsg && (
                  <div className="m-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    {errorMsg}
                  </div>
                )}

                {filteredSpecs.map((spec) => {
                  const m = resolveAssetMetrics(spec);
                  const isSelected = spec.id === selectedSpec.id;
                  const change = m.change24h ?? 0;
                  const positive = change >= 0;

                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => setSelectedId(spec.id)}
                      className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F0F9E4]'
                          : 'hover:bg-[#F8FBF4]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <TokenLogo
                          symbol={spec.symbol}
                          mint={spec.solanaMint}
                          imageUrl={m.imageUrl}
                          size={36}
                          showSolanaVenn={Boolean(spec.isXStock)}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[14px] font-bold text-[#14200F]">
                            <span className="truncate">{spec.name}</span>
                            <span className="text-[11px] font-mono font-bold text-[#5D6F54] shrink-0">
                              {spec.symbol}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[#5C6D52] truncate mt-0.5">
                            {spec.category} · {spec.referenceAsset}
                          </p>
                        </div>
                      </div>

                      <div className="hidden sm:flex items-center shrink-0">
                        <DaylightSparklineSvg
                          prices={m.sparkline}
                          positive={positive}
                          width={96}
                          height={28}
                        />
                      </div>

                      <div className="text-right shrink-0 min-w-[106px]">
                        <div className="font-mono font-extrabold text-[14px] text-[#14200F] tabular-nums">
                          {typeof m.priceUsd === 'number'
                            ? formatCurrencyValue(m.priceUsd, fx, currency)
                            : loading
                              ? '...'
                              : '—'}
                        </div>
                        {m.change24h !== null ? (
                          <div
                            className={`text-[11px] font-mono font-bold tabular-nums ${
                              positive ? 'text-[#4C9A17]' : 'text-[#DC2626]'
                            }`}
                          >
                            {positive ? '+' : ''}
                            {change.toFixed(2)}%
                          </div>
                        ) : (
                          <div className="text-[11px] font-semibold text-[#528E27]">
                            On-chain RWA
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Plain-English Asset Summary & Actions */}
              <aside className="lg:col-span-5 overflow-y-auto p-5 sm:p-6 bg-[#FAFBF7] flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <TokenLogo
                      symbol={selectedSpec.symbol}
                      mint={selectedSpec.solanaMint}
                      imageUrl={selectedMetrics.imageUrl}
                      size={44}
                      showSolanaVenn={Boolean(selectedSpec.isXStock)}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#529922]">
                        {selectedSpec.category} · Plain-English Brief
                      </div>
                      <h3 className="text-lg font-extrabold text-[#14200F] mt-0.5 truncate">
                        {selectedSpec.name}{' '}
                        <span className="text-[#5C6D52] font-semibold text-sm">
                          ({selectedSpec.symbol})
                        </span>
                      </h3>
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-[#3F4E38]">
                    {selectedSpec.plainSummary}
                  </p>

                  <div className="rounded-2xl bg-white border border-[#E2EAD5] p-4 space-y-2.5 text-[12.5px]">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[#5F7057] shrink-0">Reference backing</span>
                      <span className="text-right font-semibold text-[#14200F]">
                        {selectedSpec.referenceAsset}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#5F7057]">
                        Live spot ({CURRENCY_META[currency].label})
                      </span>
                      <span className="font-mono font-bold text-[#14200F] tabular-nums">
                        {typeof selectedMetrics.priceUsd === 'number'
                          ? formatCurrencyValue(selectedMetrics.priceUsd, fx, currency)
                          : '—'}
                      </span>
                    </div>
                    {respiteEquivalent !== null && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#5F7057]">Cerria City value</span>
                        <span className="font-mono font-bold text-[#4C9A17] tabular-nums">
                          Est. {respiteEquivalent.toLocaleString('en-US')} RESPITE
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#5F7057]">24h volume</span>
                      <span className="font-mono font-semibold text-[#14200F] tabular-nums">
                        {formatCompactMarketUsd(selectedMetrics.volume24hUsd)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#E9EFE0] flex items-center justify-between gap-3">
                      <span className="text-[#5F7057]">Liquidity verdict</span>
                      <span
                        className={`font-semibold text-right ${
                          selectedLiquidity.tone === 'emerald'
                            ? 'text-[#4C9A17]'
                            : selectedLiquidity.tone === 'amber'
                              ? 'text-[#D97706]'
                              : 'text-[#4B5B44]'
                        }`}
                      >
                        {selectedLiquidity.label}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenTokenCheck(selectedSpec.solanaMint)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#65B828] hover:bg-[#57A220] text-white text-[13px] font-extrabold transition-colors cursor-pointer shadow-sm"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Run Safety Check in Smartphone</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDexSwap}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#EFF5E7] text-[#14200F] text-[13px] font-bold border border-[#D4E1C1] transition-colors cursor-pointer"
                  >
                    <TrendingUp className="w-4 h-4 text-[#52A31C]" />
                    <span>Open Jupiter DEX Swap</span>
                    <ArrowUpRight className="w-4 h-4 text-[#6B7D62]" />
                  </button>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* Compact Attribution Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-1.5 border-t border-[#E5ECD9] bg-white">
          <span className="text-[10.5px] text-[#5B6D52]">
            Live Solana trending pools, market charts, and multi-currency FX powered by CoinGecko.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" theme="light" compact asSpan />
            <CoinGeckoAttributionBadge variant="geckoterminal" theme="light" compact asSpan />
          </div>
        </footer>
      </div>

      {/* Unified Cerria Pay / Solana Pay Atomic Checkout for Bull vs Bear Wagers */}
      <SolanaPayCheckoutModal
        isOpen={pendingAtomicCheckoutDir !== null}
        onClose={() => setPendingAtomicCheckoutDir(null)}
        title="Bull vs Bear Wager Checkout"
        actionLabel={`${
          pendingAtomicCheckoutDir === 'bear' ? 'Down Pool (Bear)' : 'Up Pool (Bull)'
        } · ${activeCandidate.symbol} (${stakeRespite} RESPITE)`}
        deliveryLabel={`15s Live Round · Potential Payout ${potentialPayoutRespite} RESPITE (${multiplier}x)`}
        badgeNote="Auto-settled in RESPITE · Live CoinGecko Feed"
        priceRespite={stakeRespite}
        allowRespite={true}
        defaultMode={walletConnected ? 'direct' : 'qr'}
        recipientLabel="Cerria Market Pulse Pool"
        accountDisplayName={playerDisplayName}
        accountWalletAddress={accountWalletAddress}
        walletConnected={walletConnected}
        onConnectWallet={() => {
          setPendingAtomicCheckoutDir(null);
          onConnectWallet?.();
        }}
        onOpenWalletTopUp={() => {
          setPendingAtomicCheckoutDir(null);
          onOpenWalletTopUp?.();
        }}
        respiteBalance={respiteBalance}
        solBalance={solBalance}
        usdcBalance={usdcBalance}
        solUsdPrice={liveSolUsdPrice}
        memoPayload={`pulse:${activeCandidate.symbol}:${pendingAtomicCheckoutDir ?? 'bull'}:${stakeRespite}`}
        onConfirmDirect={async (selectedCurrency) => {
          const dir = pendingAtomicCheckoutDir;
          if (!dir) return { ok: false, error: 'No direction selected.' };
          const res = await executeMarketPulseWager(dir, { currency: selectedCurrency });
          if (res.ok) {
            setPendingAtomicCheckoutDir(null);
          }
          return res;
        }}
        onQrPaymentConfirmed={async (qr) => {
          const dir = pendingAtomicCheckoutDir;
          if (!dir) return { ok: false, error: 'No direction selected.' };
          const res = await executeMarketPulseWager(dir, {
            currency: qr.currency,
            qrReceipt: { txHash: qr.txHash, explorerUrl: qr.explorerUrl, payer: qr.payer },
          });
          if (res.ok) {
            setPendingAtomicCheckoutDir(null);
          }
          return res;
        }}
      />
    </div>
  );
};
