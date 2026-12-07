import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  fetchSolanaEcosystemMarkets,
  fetchSolanaSimplePrices,
  fetchSolanaTokenPrices,
  fetchSolanaTokensMulti,
  type CoinGeckoMarketToken,
  type CoinGeckoMultiTokenItem,
  type CoinGeckoTokenPriceEntry,
} from '../lib/coingecko';
import { SOLANA_XSTOCKS_TOKENS } from '../lib/solanaConfig';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { TokenLogo } from './TokenLogo';

type DisplayCurrency = 'usd' | 'idr' | 'myr' | 'eur';
type RwaCategory = 'All' | 'xStocks' | 'Gold' | 'US Treasuries' | 'Solana Core';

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

const BASE_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = [
  {
    id: 'pax-gold',
    coinGeckoId: 'pax-gold',
    symbol: 'PAXG',
    name: 'PAX Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz London Good Delivery gold',
    plainSummary:
      'Tokenized physical gold held in regulated vaults. Everyday savers track spot bullion value 24/7 with live CoinGecko market depth.',
  },
  {
    id: 'tether-gold',
    coinGeckoId: 'tether-gold',
    symbol: 'XAUT',
    name: 'Tether Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz Swiss vaulted gold bar',
    plainSummary:
      'Digital ownership of physical gold bars with continuous global price discovery and deep secondary market volume.',
  },
  {
    id: 'ondo-us-dollar-yield',
    coinGeckoId: 'ondo-us-dollar-yield',
    symbol: 'USDY',
    name: 'Ondo US Dollar Yield',
    category: 'US Treasuries',
    referenceAsset: 'Short-term US Treasury bills & bank deposits',
    plainSummary:
      'Tokenized yield-bearing US Treasury note on Solana. Designed so everyday users see steady reference value next to crypto holdings.',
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
      'Sub-second settlement layer powering Cerria payments, Blinks, and RWA trading with fractions-of-a-cent network fees.',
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
      'Powering Cerria DEX Ultra swaps across long-tail Solana tokens, stablecoins, and tokenized real-world equities.',
    solanaMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  },
];

const XSTOCK_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = SOLANA_XSTOCKS_TOKENS.map((stock) => ({
  id: `xstock-${stock.mint}`,
  symbol: stock.symbol,
  name: stock.name,
  category: 'xStocks' as const,
  referenceAsset: `${stock.issuer} ${stock.category.toLowerCase()} tracking ${stock.referenceAsset}`,
  plainSummary: `24/7 on-chain Solana exposure to ${stock.name} (${stock.referenceAsset}). Track live prices in your local currency and verify pool safety before trading.`,
  solanaMint: stock.mint,
  isXStock: true,
}));

const CURATED_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = [
  ...XSTOCK_RWA_ASSETS,
  ...BASE_RWA_ASSETS,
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
  if (val < 1 && currency === 'usd') {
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

function describeLiquidityPlainly(volume24hUsd?: number | null): { label: string; tone: 'emerald' | 'amber' | 'slate' } {
  if (typeof volume24hUsd !== 'number' || !Number.isFinite(volume24hUsd) || volume24hUsd <= 0) {
    return { label: 'Live CoinGecko feed active', tone: 'slate' };
  }
  if (volume24hUsd >= 25_000_000) return { label: 'Deep liquidity — easy to trade', tone: 'emerald' };
  if (volume24hUsd >= 2_000_000) return { label: 'Healthy daily trading volume', tone: 'emerald' };
  if (volume24hUsd >= 250_000) return { label: 'Moderate volume — check spread', tone: 'amber' };
  return { label: 'Niche RWA pool — verify depth', tone: 'amber' };
}

const MiniSparklineSvg: React.FC<{ prices?: number[]; positive: boolean }> = ({
  prices,
  positive,
}) => {
  if (!prices || prices.length < 2) {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06]">
        On-chain live
      </span>
    );
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const w = 104;
  const h = 30;
  const points = prices
    .map((p, idx) => {
      const x = (idx / (prices.length - 1)) * w;
      const y = h - 3 - ((p - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={positive ? '#5cce14' : '#f43f5e'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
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
}

export const CoinGeckoRwaPavilionModal: React.FC<CoinGeckoRwaPavilionModalProps> = ({
  isOpen,
  onClose,
  onOpenTokenCheck,
  onOpenDexSwap,
  onSwitchToSolanaStore,
}) => {
  const [markets, setMarkets] = useState<CoinGeckoMarketToken[]>([]);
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

  const loadLiveRwaData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const ids = BASE_RWA_ASSETS.map((a) => a.coinGeckoId!).filter(Boolean);
      const xMints = SOLANA_XSTOCKS_TOKENS.map((s) => s.mint);
      const [marketRows, simpleFx, onchainPrices, onchainMulti] = await Promise.all([
        fetchSolanaEcosystemMarkets(ids).catch(() => []),
        fetchSolanaSimplePrices(['usd-coin'], ['usd', 'idr', 'myr', 'eur']).catch(() => null),
        fetchSolanaTokenPrices(xMints).catch(() => ({} as Record<string, CoinGeckoTokenPriceEntry>)),
        fetchSolanaTokensMulti(xMints).catch(() => ({} as Record<string, CoinGeckoMultiTokenItem>)),
      ]);
      setMarkets(marketRows);
      setXStockPrices(onchainPrices || {});
      setXStockMeta(onchainMulti || {});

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

      // Push live CoinGecko prices onto the 3D rooftop LED billboard on Lot N-01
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
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadLiveRwaData();
  }, [isOpen]);

  const marketById = useMemo(() => {
    const map = new Map<string, CoinGeckoMarketToken>();
    for (const m of markets) map.set(m.id, m);
    return map;
  }, [markets]);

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
      change24h: typeof m?.price_change_percentage_24h === 'number' ? m.price_change_percentage_24h : null,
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
  const respiteEquivalent =
    selectedMetrics.priceUsd && selectedMetrics.priceUsd > 0
      ? Math.round(selectedMetrics.priceUsd / 0.01)
      : null;

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-5"
      data-flagship-modal="coingecko-rwa"
      role="dialog"
      aria-modal="true"
      aria-label="CoinGecko RWA & Digital Asset Pavilion"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl h-[min(88vh,710px)] flex flex-col rounded-3xl bg-[#0b1014] text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,0.75)] border border-[#4bcc00]/25 overflow-hidden">
        {/* Official CoinGecko Lime Accent Strip */}
        <div
          className="h-1 w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, #4bcc00 0%, #8dc63f 55%, #14f195 100%)' }}
        />

        {/* Top Header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0e151a]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#4bcc00]/15 border border-[#4bcc00]/40 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(75,204,0,0.2)]">
              <img
                src="/assets/branding/coingecko-logo.svg"
                alt="CoinGecko"
                className="w-6 h-6 object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#8dc63f]">
                <span>Lot N-01 · North West Avenue</span>
                <span className="text-slate-600">•</span>
                <span className="text-emerald-300/90">Live RWA &amp; xStocks Hub</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white truncate">
                CoinGecko RWA &amp; Digital Asset Pavilion
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Multi-Currency Selector */}
            <div
              className="inline-flex rounded-xl bg-black/50 p-1 border border-white/[0.09]"
              role="group"
              aria-label="Display currency"
            >
              {(['usd', 'idr', 'myr', 'eur'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-all cursor-pointer ${
                    currency === cur
                      ? 'bg-[#4bcc00] text-[#081b00] shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {CURRENCY_META[cur].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadLiveRwaData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-slate-200 border border-white/[0.09] transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh live CoinGecko prices"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#8dc63f] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={onSwitchToSolanaStore}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#9945FF]/15 hover:bg-[#9945FF]/25 text-xs font-semibold text-[#d6b4ff] border border-[#9945FF]/35 transition-colors cursor-pointer"
            >
              <Store className="w-3.5 h-3.5 text-[#14F195]" />
              <span>Next Door: Solana Store</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close CoinGecko Pavilion"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Category Filter Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-2.5 border-b border-white/[0.07] bg-[#0c1216]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'xStocks', 'Gold', 'US Treasuries', 'Solana Core'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#4bcc00]/20 text-[#9df25c] border border-[#4bcc00]/55'
                    : 'bg-white/[0.04] text-slate-400 border border-white/[0.06] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {cat === 'xStocks' ? '✦ xStocks (Equities)' : cat}
              </button>
            ))}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lastUpdatedLabel ? `CoinGecko Live · ${lastUpdatedLabel}` : 'Syncing CoinGecko API...'}
          </div>
        </div>

        {/* Main 2-Column Body (Independently Scrollable — Zero Clipping!) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Curated RWA & xStocks Market List */}
          <div className="lg:col-span-7 overflow-y-auto divide-y divide-white/[0.06] border-b lg:border-b-0 lg:border-r border-white/[0.08]">
            {errorMsg && (
              <div className="m-4 p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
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
                      ? 'bg-[#4bcc00]/[0.11] border-l-2 border-l-[#4bcc00]'
                      : 'hover:bg-white/[0.03] border-l-2 border-l-transparent'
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
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[14px] text-white truncate">
                          {spec.name}
                        </span>
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-300 shrink-0">
                          {spec.symbol}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-400 truncate mt-0.5">
                        {spec.category} · {spec.referenceAsset}
                      </p>
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center shrink-0">
                    <MiniSparklineSvg prices={m.sparkline} positive={positive} />
                  </div>

                  <div className="text-right shrink-0 min-w-[108px]">
                    <div className="font-mono font-bold text-[14px] text-white tabular-nums">
                      {typeof m.priceUsd === 'number'
                        ? formatCurrencyValue(m.priceUsd, fx, currency)
                        : loading
                          ? '...'
                          : '—'}
                    </div>
                    {m.change24h !== null ? (
                      <div
                        className={`text-[11px] font-mono font-semibold tabular-nums ${
                          positive ? 'text-[#5cce14]' : 'text-rose-400'
                        }`}
                      >
                        {positive ? '+' : ''}
                        {change.toFixed(2)}% (24h)
                      </div>
                    ) : (
                      <div className="text-[10.5px] font-medium text-[#8dc63f]/90">
                        Verified xStock
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Consumer Plain-English Brief & Action Panel */}
          <aside className="lg:col-span-5 overflow-y-auto p-5 sm:p-6 bg-[#0f161c] flex flex-col justify-between gap-4">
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
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8dc63f]">
                    <Sparkles className="w-3 h-3" />
                    <span>{selectedSpec.category} · Plain-English Brief</span>
                  </div>
                  <h3 className="text-lg font-extrabold text-white mt-0.5 truncate">
                    {selectedSpec.name}{' '}
                    <span className="text-slate-400 font-semibold text-sm">
                      ({selectedSpec.symbol})
                    </span>
                  </h3>
                </div>
              </div>

              <p className="text-[13px] leading-relaxed text-slate-300">
                {selectedSpec.plainSummary}
              </p>

              {/* Key Metrics Card */}
              <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-3.5 space-y-2.5 text-[12.5px]">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-400 shrink-0">Reference backing</span>
                  <span className="text-right font-semibold text-slate-100">
                    {selectedSpec.referenceAsset}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">
                    Live spot ({CURRENCY_META[currency].label})
                  </span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {typeof selectedMetrics.priceUsd === 'number'
                      ? formatCurrencyValue(selectedMetrics.priceUsd, fx, currency)
                      : '—'}
                  </span>
                </div>
                {respiteEquivalent !== null && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Cerria City value</span>
                    <span className="font-mono font-semibold text-[#8dc63f] tabular-nums">
                      ≈ {respiteEquivalent.toLocaleString('en-US')} RESPITE
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">24h volume</span>
                  <span className="font-mono font-semibold text-slate-100 tabular-nums">
                    {formatCompactMarketUsd(selectedMetrics.volume24hUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">Market cap / FDV</span>
                  <span className="font-mono font-semibold text-slate-100 tabular-nums">
                    {formatCompactMarketUsd(selectedMetrics.marketCapUsd)}
                  </span>
                </div>
                <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-3">
                  <span className="text-slate-400">Liquidity verdict</span>
                  <span
                    className={`font-semibold text-right ${
                      selectedLiquidity.tone === 'emerald'
                        ? 'text-[#5cce14]'
                        : selectedLiquidity.tone === 'amber'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {selectedLiquidity.label}
                  </span>
                </div>
              </div>
            </div>

            {/* Action CTAs — Always 100% visible */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => onOpenTokenCheck(selectedSpec.solanaMint)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#071c00] text-[13px] font-extrabold transition-colors cursor-pointer shadow-[0_8px_24px_rgba(75,204,0,0.28)]"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Run 3-Second On-Chain Safety Check</span>
              </button>
              <button
                type="button"
                onClick={onOpenDexSwap}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-white text-[13px] font-semibold border border-white/[0.12] transition-colors cursor-pointer"
              >
                <TrendingUp className="w-4 h-4 text-[#8dc63f]" />
                <span>Open Full DEX Chart &amp; Jupiter Swap</span>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </aside>
        </div>

        {/* Official Attribution Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-2.5 border-t border-white/[0.08] bg-[#0a0f13]">
          <span className="text-[11px] text-slate-400">
            Real-time spot rates, 7d history &amp; verified xStocks served via server-side CoinGecko proxy.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" compact />
            <CoinGeckoAttributionBadge variant="geckoterminal" compact />
          </div>
        </footer>
      </div>
    </div>
  );
};
