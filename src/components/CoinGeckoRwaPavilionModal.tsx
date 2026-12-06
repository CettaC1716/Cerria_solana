import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, ShieldCheck, Store, X } from 'lucide-react';
import {
  fetchSolanaEcosystemMarkets,
  fetchSolanaSimplePrices,
  type CoinGeckoMarketToken,
} from '../lib/coingecko';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';

type DisplayCurrency = 'usd' | 'idr' | 'myr' | 'eur';

interface CuratedRwaAssetSpec {
  coinGeckoId: string;
  symbol: string;
  name: string;
  category: 'Gold' | 'US Treasuries' | 'Solana Core';
  referenceAsset: string;
  plainSummary: string;
  solanaMint?: string;
}

const CURATED_RWA_ASSETS: readonly CuratedRwaAssetSpec[] = [
  {
    coinGeckoId: 'pax-gold',
    symbol: 'PAXG',
    name: 'PAX Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz London Good Delivery gold',
    plainSummary:
      'Tokenized physical gold held in regulated vaults. Everyday savers track spot bullion value 24/7 with live CoinGecko market depth.',
  },
  {
    coinGeckoId: 'tether-gold',
    symbol: 'XAUT',
    name: 'Tether Gold',
    category: 'Gold',
    referenceAsset: '1 fine troy oz Swiss vaulted gold bar',
    plainSummary:
      'Digital ownership of physical gold bars with continuous global price discovery and deep secondary market volume.',
  },
  {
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
    coinGeckoId: 'jupiter-exchange-solana',
    symbol: 'JUP',
    name: 'Jupiter',
    category: 'Solana Core',
    referenceAsset: 'Solana DEX liquidity & swap routing layer',
    plainSummary:
      'Routes any Solana token into USDC automatically when paying at Cerria storefronts or swapping RWA assets.',
    solanaMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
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
  if (val < 1 && currency === 'usd') {
    return `${meta.symbol}${val.toFixed(4)}`;
  }
  return `${meta.symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}

function formatCompactMarketUsd(val?: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`;
  return `$${val.toFixed(0)}`;
}

function describeLiquidityPlainly(volume24hUsd?: number): string {
  if (typeof volume24hUsd !== 'number' || !Number.isFinite(volume24hUsd)) return 'Live feed active';
  if (volume24hUsd >= 25_000_000) return 'Deep liquidity — easy to trade';
  if (volume24hUsd >= 2_000_000) return 'Healthy daily trading volume';
  if (volume24hUsd >= 250_000) return 'Moderate volume — check spread';
  return 'Thin market — trade small sizes';
}

const MiniSparklineSvg: React.FC<{ prices?: number[]; positive: boolean }> = ({
  prices,
  positive,
}) => {
  if (!prices || prices.length < 2) {
    return <span className="text-xs text-slate-400">7d trend loading</span>;
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const w = 128;
  const h = 34;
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
        stroke={positive ? '#15803d' : '#be123c'}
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
  const [fxRates, setFxRates] = useState<Record<DisplayCurrency, number>>({
    usd: 1,
    idr: 16000,
    myr: 4.45,
    eur: 0.92,
  });
  const [currency, setCurrency] = useState<DisplayCurrency>('usd');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Gold' | 'US Treasuries' | 'Solana Core'>('All');
  const [selectedId, setSelectedId] = useState<string>('pax-gold');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

  const loadLiveRwaData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const ids = CURATED_RWA_ASSETS.map((a) => a.coinGeckoId);
      const [marketRows, simpleFx] = await Promise.all([
        fetchSolanaEcosystemMarkets(ids),
        fetchSolanaSimplePrices(['usd-coin'], ['usd', 'idr', 'myr', 'eur']).catch(() => null),
      ]);
      setMarkets(marketRows);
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

  const filteredSpecs = useMemo(
    () =>
      categoryFilter === 'All'
        ? CURATED_RWA_ASSETS
        : CURATED_RWA_ASSETS.filter((a) => a.category === categoryFilter),
    [categoryFilter],
  );

  const selectedSpec =
    CURATED_RWA_ASSETS.find((a) => a.coinGeckoId === selectedId) ?? CURATED_RWA_ASSETS[0];
  const selectedMarket = marketById.get(selectedSpec.coinGeckoId) ?? null;

  if (!isOpen) return null;

  const activeFx = fxRates[currency];

  return (
    <div
      className="fixed inset-0 z-[185] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      data-flagship-rwa-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-[#f8faf7] text-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Editorial Header */}
        <header className="px-6 py-5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-4 bg-white">
          <div className="min-w-0">
            <div className="text-xs font-medium text-emerald-700">
              Lot N-01 · North West Avenue · Real-World Assets &amp; Market Data
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              CoinGecko RWA &amp; Digital Asset Pavilion
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Local Currency Switcher */}
            <div className="flex items-center gap-0.5 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Display currency">
              {(['usd', 'idr', 'myr', 'eur'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    currency === cur
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cur.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadLiveRwaData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
              aria-label="Refresh CoinGecko prices"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={onSwitchToSolanaStore}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              Next Door: Solana Store
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Close CoinGecko RWA Pavilion"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Category Filter Bar */}
        <div className="px-6 py-3 border-b border-slate-200/70 bg-[#f8faf7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['All', 'Gold', 'US Treasuries', 'Solana Core'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {lastUpdatedLabel ? `Live CoinGecko snapshot · Updated ${lastUpdatedLabel}` : 'Fetching live CoinGecko prices...'}
          </div>
        </div>

        {/* Main Split Content */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
          {/* Left Asset Directory */}
          <div className="lg:col-span-7 divide-y divide-slate-200/70 bg-white">
            {errorMsg && (
              <div className="px-6 py-4 text-sm text-rose-700 bg-rose-50">
                {errorMsg}
              </div>
            )}
            {filteredSpecs.map((spec) => {
              const live = marketById.get(spec.coinGeckoId);
              const chg = live?.price_change_percentage_24h ?? null;
              const isPos = chg === null || chg >= 0;
              const isSelected = spec.coinGeckoId === selectedSpec.coinGeckoId;

              return (
                <button
                  key={spec.coinGeckoId}
                  type="button"
                  onClick={() => setSelectedId(spec.coinGeckoId)}
                  className={`w-full text-left px-6 py-4 transition-colors flex items-center justify-between gap-4 ${
                    isSelected ? 'bg-emerald-50/75' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-900">{spec.name}</span>
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        {spec.symbol}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {spec.category} · {spec.referenceAsset}
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="hidden sm:block">
                      <MiniSparklineSvg prices={live?.sparkline_in_7d?.price} positive={isPos} />
                    </div>
                    <div className="text-right tabular-nums font-mono">
                      <div className="text-base font-bold text-slate-900">
                        {live ? formatCurrencyValue(live.current_price, activeFx, currency) : '—'}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          chg === null
                            ? 'text-slate-400'
                            : isPos
                              ? 'text-emerald-700'
                              : 'text-rose-600'
                        }`}
                      >
                        {chg === null ? 'Live' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% (24h)`}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Selected RWA Plain-English Inspector */}
          <div className="lg:col-span-5 p-6 bg-[#f8faf7] flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs font-medium text-slate-500">
                {selectedSpec.category} · Plain-English Market Brief
              </div>
              <h3 className="text-xl font-bold text-slate-900 mt-1">
                {selectedSpec.name}{' '}
                <span className="font-mono text-base font-semibold text-slate-500">
                  ({selectedSpec.symbol})
                </span>
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mt-2">
                {selectedSpec.plainSummary}
              </p>

              {/* Clean Tabular Metrics */}
              <dl className="mt-5 border-t border-slate-200/80 divide-y divide-slate-200/70 text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Reference backing</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {selectedSpec.referenceAsset}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Live spot price ({currency.toUpperCase()})</dt>
                  <dd className="font-mono font-bold tabular-nums text-slate-900">
                    {selectedMarket
                      ? formatCurrencyValue(selectedMarket.current_price, activeFx, currency)
                      : 'Loading...'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">24h trading volume</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatCompactMarketUsd(selectedMarket?.total_volume)}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Market cap</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatCompactMarketUsd(selectedMarket?.market_cap)}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Liquidity verdict</dt>
                  <dd className="font-semibold text-emerald-700 text-right">
                    {describeLiquidityPlainly(selectedMarket?.total_volume)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Consumer Actions */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTokenCheck(selectedSpec.solanaMint);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Run 3-Second On-Chain Safety Check
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDexSwap();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold transition-colors"
              >
                Open Live OHLCV Chart &amp; Jupiter Swap
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Compliant CoinGecko Attribution Footer */}
        <footer className="px-6 py-3 border-t border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Real-time spot rates, 7-day history, and liquidity metrics served via server-side CoinGecko proxy.
          </p>
          <div className="flex items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" theme="light" />
            <CoinGeckoAttributionBadge variant="geckoterminal" theme="light" />
          </div>
        </footer>
      </div>
    </div>
  );
};
