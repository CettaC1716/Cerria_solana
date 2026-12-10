import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  fetchCoinGeckoSolanaWalletIntel,
  fetchSolanaOhlcv,
  fetchSolanaTokenCheck,
  fetchSolanaWalletPortfolio,
  isValidSolanaMintAddress,
  type CoinGeckoFullTokenCheck,
  type CoinGeckoOhlcvCandle,
  type CoinGeckoSolanaWalletIntel,
  type SolanaWalletHolding,
  type SolanaWalletPortfolio,
} from '../lib/coingecko';
import {
  formatShortSolanaAddress,
  getSolscanAccountUrl,
  getSolscanTxUrl,
  getVerifiedXStockMeta,
} from '../lib/solanaConfig';
import { evaluateFullTokenCheckSafety } from '../lib/tokenSafetyScore';
import { soundEngine } from '../game/audio';
import { TokenLogo } from './TokenLogo';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';

export interface ConsumerWalletViewProps {
  connectedWalletAddress?: string | null;
  initialInspectAddress?: string | null;
  onConnectWallet?: () => void;
  onSelectTokenForTrade: (mint: string, poolAddress?: string | null, symbol?: string) => void;
}

type MainnetIntelSubTab = 'pnl' | 'trades' | 'transfers';

function formatRelativeIso(iso: string | null | undefined): string {
  if (!iso) return 'recent';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

const ALLOCATION_COLORS = ['#8b7eff', '#67e8f9', '#6e5dff', '#34d399', '#f5b13d', '#f0616d'];

function formatUsdFull(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value >= 1000 ? 0 : 2,
    maximumFractionDigits: value >= 1000 ? 2 : value >= 1 ? 2 : 4,
  }).format(value);
}

function formatTokenPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return '—';
  if (price >= 1000) {
    return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toFixed(8)}`;
}

function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function formatSignedUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${formatCompactUsd(Math.abs(value))}`;
}

function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function formatBalance(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 10_000) return `${(val / 1_000).toFixed(2)}K`;
  if (val >= 1) return val.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return val.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

function isPrimaryHolding(h: SolanaWalletHolding): boolean {
  return !h.isLowLiquidity && h.valueUsd !== null && h.valueUsd >= 1;
}

function getGtTone(score: number | null | undefined): {
  cls: string;
  label: string;
} {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return { cls: 'text-[#8c92b8] bg-[#23264a] border-indigo-300/15', label: 'n/a' };
  }
  if (score >= 70) {
    return {
      cls: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30',
      label: `GT ${Math.round(score)}`,
    };
  }
  if (score >= 40) {
    return {
      cls: 'text-[#f5b13d] bg-[#f5b13d]/12 border-[#f5b13d]/30',
      label: `GT ${Math.round(score)}`,
    };
  }
  return {
    cls: 'text-[#f0616d] bg-[#f0616d]/12 border-[#f0616d]/30',
    label: `GT ${Math.round(score)}`,
  };
}

const MiniSparkline: React.FC<{ candles: CoinGeckoOhlcvCandle[] }> = ({ candles }) => {
  const closes = candles.map((c) => c.close).filter((n) => Number.isFinite(n));
  if (closes.length < 2) {
    return <p className="text-xs text-[#8796a6]">No recent price history available.</p>;
  }
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = Math.max(max - min, max * 0.0001 || 1e-9);
  const w = 260;
  const h = 88;
  const padY = 8;

  const pts = closes.map((val, idx) => {
    const x = (idx / (closes.length - 1)) * w;
    const y = h - padY - ((val - min) / span) * (h - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const first = closes[0];
  const last = closes[closes.length - 1];
  const isUp = last >= first;
  const deltaPct = first > 0 ? ((last - first) / first) * 100 : 0;
  const stroke = isUp ? '#34d399' : '#f0616d';
  const fill = isUp ? 'rgba(52,211,153,0.14)' : 'rgba(240,97,109,0.14)';
  const areaPath = `M 0,${h} L ${pts.join(' L ')} L ${w},${h} Z`;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[88px] block overflow-visible">
        <path d={areaPath} fill={fill} />
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={pts.join(' ')}
        />
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8c92b8]">
        <span>L {formatTokenPrice(min)}</span>
        <span className={isUp ? 'text-emerald-400 font-semibold' : 'text-[#f0616d] font-semibold'}>
          {formatPct(deltaPct)} (7d)
        </span>
        <span>H {formatTokenPrice(max)}</span>
      </div>
    </div>
  );
};

export const ConsumerWalletView: React.FC<ConsumerWalletViewProps> = ({
  connectedWalletAddress,
  initialInspectAddress,
  onConnectWallet,
  onSelectTokenForTrade,
}) => {
  const normalizedConnected =
    connectedWalletAddress && isValidSolanaMintAddress(connectedWalletAddress.trim())
      ? connectedWalletAddress.trim()
      : '';
  const [addressInput, setAddressInput] = useState('');
  const [activeWallet, setActiveWallet] = useState(normalizedConnected);
  const [portfolio, setPortfolio] = useState<SolanaWalletPortfolio | null>(null);
  const [walletIntel, setWalletIntel] = useState<CoinGeckoSolanaWalletIntel | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelTab, setIntelTab] = useState<MainnetIntelSubTab>('pnl');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [showMoreRows, setShowMoreRows] = useState(false);

  const [expandedMint, setExpandedMint] = useState<string | null>(null);
  const [checksByMint, setChecksByMint] = useState<Record<string, CoinGeckoFullTokenCheck>>({});
  const [checkingMints, setCheckingMints] = useState<Record<string, boolean>>({});
  const [chartsByMint, setChartsByMint] = useState<
    Record<string, CoinGeckoOhlcvCandle[] | 'loading' | null>
  >({});

  const runTokenSafetyCheck = useCallback(async (mint: string) => {
    setCheckingMints((prev) => ({ ...prev, [mint]: true }));
    try {
      const check = await fetchSolanaTokenCheck(mint);
      setChecksByMint((prev) => ({ ...prev, [mint]: check }));
    } catch {
      // Ignore transient single-token safety check errors
    } finally {
      setCheckingMints((prev) => ({ ...prev, [mint]: false }));
    }
  }, []);

  const loadWallet = useCallback(
    async (targetAddress: string, options?: { syncInput?: boolean }) => {
      const clean = targetAddress.trim();
      if (!isValidSolanaMintAddress(clean)) {
        setError('Please enter a valid Solana wallet address (Base58).');
        return;
      }
      setActiveWallet(clean);
      if (options?.syncInput) {
        setAddressInput(clean);
      }
      setLoading(true);
      setIntelLoading(true);
      setError(null);
      setExpandedMint(null);
      setShowMoreRows(false);

      // Fire CoinGecko Mainnet Onchain Wallets API intel in parallel (non-blocking)
      void fetchCoinGeckoSolanaWalletIntel(clean)
        .then((intelData) => {
          setWalletIntel(intelData);
        })
        .catch(() => {
          setWalletIntel(null);
        })
        .finally(() => {
          setIntelLoading(false);
        });

      try {
        const data = await fetchSolanaWalletPortfolio(clean);
        setPortfolio(data);

        // Automatically run safety checks for the top 6 primary holdings (just like the recipe!)
        const topPrimary = data.holdings.filter(isPrimaryHolding).slice(0, 6);
        void Promise.allSettled(topPrimary.map((h) => runTokenSafetyCheck(h.mint)));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load Solana wallet holdings right now. Try again shortly.',
        );
      } finally {
        setLoading(false);
      }
    },
    [runTokenSafetyCheck],
  );

  useEffect(() => {
    const inspectClean =
      initialInspectAddress && isValidSolanaMintAddress(initialInspectAddress.trim())
        ? initialInspectAddress.trim()
        : '';
    if (inspectClean) {
      void loadWallet(inspectClean, { syncInput: true });
      return;
    }
    if (normalizedConnected) {
      setAddressInput('');
      void loadWallet(normalizedConnected);
    } else {
      setActiveWallet('');
      setPortfolio(null);
      setWalletIntel(null);
      setError(null);
    }
  }, [initialInspectAddress, normalizedConnected, loadWallet]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playUiClick();
    if (!addressInput.trim()) {
      if (normalizedConnected) {
        void loadWallet(normalizedConnected);
      }
      return;
    }
    void loadWallet(addressInput, { syncInput: true });
  };

  const handleToggleRow = async (h: SolanaWalletHolding) => {
    soundEngine.playUiClick();
    if (expandedMint === h.mint) {
      setExpandedMint(null);
      return;
    }
    setExpandedMint(h.mint);

    if (!checksByMint[h.mint] && !checkingMints[h.mint]) {
      void runTokenSafetyCheck(h.mint);
    }

    if (chartsByMint[h.mint] === undefined) {
      setChartsByMint((prev) => ({ ...prev, [h.mint]: 'loading' }));
      try {
        const ohlcv = await fetchSolanaOhlcv({
          pool: h.topPoolAddress ?? undefined,
          address: h.topPoolAddress ? undefined : h.mint,
          timeframe: 'hour',
          aggregate: 4,
          limit: 42,
        });
        setChartsByMint((prev) => ({
          ...prev,
          [h.mint]: ohlcv.candles.length >= 2 ? ohlcv.candles : null,
        }));
      } catch {
        setChartsByMint((prev) => ({ ...prev, [h.mint]: null }));
      }
    }
  };

  const handleCopyAddress = () => {
    if (!activeWallet) return;
    navigator.clipboard?.writeText(activeWallet).catch(() => {});
    setCopiedAddr(true);
    window.setTimeout(() => setCopiedAddr(false), 1400);
  };

  const { primaryHoldings, secondaryHoldings, rwaStats, safetyStats, allocationSegments } =
    useMemo(() => {
      const holdings = portfolio?.holdings ?? [];
      const primary = holdings.filter(isPrimaryHolding);
      const secondary = holdings.filter((h) => !isPrimaryHolding(h));

      const rwaItems = primary.filter((h) => Boolean(getVerifiedXStockMeta(h.mint)));
      const rwaValueUsd = rwaItems.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0);
      const rwaIssuers = Array.from(
        new Set(
          rwaItems
            .map((h) => getVerifiedXStockMeta(h.mint)?.issuer)
            .filter((v): v is string => Boolean(v)),
        ),
      );

      let checkedCount = 0;
      let flaggedCount = 0;
      let lowScoreCount = 0;
      for (const h of primary) {
        const check = checksByMint[h.mint];
        if (!check) continue;
        checkedCount += 1;
        const safety = evaluateFullTokenCheckSafety(check);
        if (safety.tone === 'amber' || safety.tone === 'rose') {
          flaggedCount += 1;
        }
        if ((check.security?.gtScore ?? 100) < 40) {
          lowScoreCount += 1;
        }
      }

      const totalVal = portfolio?.totals.valueUsd ?? 0;
      const segs: Array<{ label: string; value: number; pct: number; color: string }> = [];
      if (totalVal > 0 && primary.length > 0) {
        const top = primary.slice(0, 6);
        let used = 0;
        top.forEach((h, idx) => {
          const val = h.valueUsd ?? 0;
          used += val;
          segs.push({
            label: h.symbol,
            value: val,
            pct: (val / totalVal) * 100,
            color: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length],
          });
        });
        const rest = Math.max(0, totalVal - used);
        if (rest > totalVal * 0.002) {
          segs.push({
            label: 'Other',
            value: rest,
            pct: (rest / totalVal) * 100,
            color: '#5b6876',
          });
        }
      }

      return {
        primaryHoldings: primary,
        secondaryHoldings: secondary,
        rwaStats: {
          count: rwaItems.length,
          valueUsd: rwaValueUsd,
          sharePct: totalVal > 0 ? (rwaValueUsd / totalVal) * 100 : 0,
          issuers: rwaIssuers,
        },
        safetyStats: {
          checkedCount,
          flaggedCount,
          lowScoreCount,
        },
        allocationSegments: segs,
      };
    }, [portfolio, checksByMint]);

  const renderHoldingRow = (h: SolanaWalletHolding) => {
    const xStock = getVerifiedXStockMeta(h.mint);
    const isOpen = expandedMint === h.mint;
    const check = checksByMint[h.mint];
    const isChecking = Boolean(checkingMints[h.mint]);
    const safetyEval = check ? evaluateFullTokenCheckSafety(check) : null;
    const gtScore = check?.security?.gtScore ?? null;
    const gtTone = getGtTone(gtScore);
    const chartData = chartsByMint[h.mint];
    const rowBg = isOpen ? '#202243' : '#1a1c36';

    const formatAuthority = (val: string | boolean | null | undefined) => {
      if (val === false || val === 'no' || val === null) {
        return <span className="text-emerald-400">Off</span>;
      }
      if (val === true || (typeof val === 'string' && val.length > 0)) {
        return <span className="text-[#f0616d]">On</span>;
      }
      return <span className="text-[#8c92b8]">n/a</span>;
    };

    return (
      <div key={h.mint} className="border-b border-indigo-300/10 last:border-b-0">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => void handleToggleRow(h)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              void handleToggleRow(h);
            }
          }}
          className={`grid grid-cols-1 md:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_20px] items-center gap-3 px-4 py-3.5 transition-colors cursor-pointer ${
            isOpen ? 'bg-[#202243]' : 'bg-[#1a1c36] hover:bg-indigo-400/[0.06]'
          } ${h.isLowLiquidity ? 'opacity-65' : ''}`}
        >
          {/* Token Logo + Symbol + RWA tag + Name */}
          <div className="flex items-center gap-3.5 min-w-0">
            <TokenLogo
              symbol={h.symbol}
              mint={h.mint}
              imageUrl={h.imageUrl ?? check?.imageUrl ?? xStock?.logoUrl}
              size={36}
              showSolanaVenn={Boolean(xStock)}
              ringColor={rowBg}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-[14.5px] font-semibold text-white truncate">
                  {h.symbol}
                </span>
                {xStock && (
                  <span
                    className="text-[10.5px] font-mono font-semibold text-[#c4b5fd] whitespace-nowrap"
                    title={`${xStock.name}, issued by ${xStock.issuer}`}
                  >
                    · {xStock.category === 'Tokenized ETF' ? 'ETF' : 'Stock'} · {xStock.issuer}
                  </span>
                )}
                {h.isLowLiquidity && (
                  <span className="text-[10.5px] font-mono font-semibold text-[#f5b13d] bg-[#f5b13d]/12 border border-[#f5b13d]/30 rounded px-1.5 py-0.5 whitespace-nowrap">
                    Low liquidity
                  </span>
                )}
              </div>
              <div className="text-[12.5px] text-[#8c92b8] truncate">{h.name}</div>
            </div>
          </div>

          {/* Price */}
          <div className="flex items-center justify-between md:block font-mono tabular-nums text-[13.5px] text-white">
            <span className="md:hidden text-[11px] text-[#8c92b8] font-sans">Price</span>
            <span>{formatTokenPrice(h.priceUsd)}</span>
          </div>

          {/* 24h Change */}
          <div className="flex items-center justify-between md:block font-mono tabular-nums text-[13.5px]">
            <span className="md:hidden text-[11px] text-[#8c92b8] font-sans">24h</span>
            <span
              className={
                h.change24h === null
                  ? 'text-[#8c92b8]'
                  : h.change24h >= 0
                    ? 'text-emerald-400'
                    : 'text-[#f0616d]'
              }
            >
              {formatPct(h.change24h)}
            </span>
          </div>

          {/* Value & Balance */}
          <div className="flex items-center justify-between md:block md:text-right font-mono tabular-nums">
            <span className="md:hidden text-[11px] text-[#8c92b8] font-sans">Value</span>
            <div>
              <div
                className={`text-[13.5px] font-semibold ${
                  h.isLowLiquidity ? 'text-[#8c92b8] line-through' : 'text-white'
                }`}
              >
                {formatUsdFull(h.valueUsd)}
              </div>
              <div className="text-[11.5px] text-[#8c92b8] truncate">
                {formatBalance(h.balance)} {h.symbol}
              </div>
            </div>
          </div>

          {/* Pool Liquidity */}
          <div className="flex items-center justify-between md:block md:text-right font-mono tabular-nums text-[13px] text-[#c7cbef]">
            <span className="md:hidden text-[11px] text-[#8c92b8] font-sans">Liquidity</span>
            <span>{h.isNative ? 'Native' : formatCompactUsd(h.reserveUsd)}</span>
          </div>

          {/* Safety GT Score */}
          <div className="flex items-center justify-between md:justify-start">
            <span className="md:hidden text-[11px] text-[#8c92b8]">Safety</span>
            {check ? (
              <span
                className={`inline-flex items-center gap-1.5 text-[11.5px] font-mono font-bold px-2.5 py-1 rounded-full border whitespace-nowrap ${gtTone.cls}`}
              >
                <span>{gtTone.label}</span>
                {safetyEval && safetyEval.tone !== 'emerald' && (
                  <span className="font-normal opacity-85">{safetyEval.verdict}</span>
                )}
              </span>
            ) : isChecking ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8c92b8]">
                <Loader2 className="w-3 h-3 animate-spin text-[#8b7eff]" />
                Checking
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void runTokenSafetyCheck(h.mint);
                }}
                className="text-[11.5px] font-semibold text-[#c7cbef] hover:text-white bg-[#23264a] hover:bg-[#6e5dff] border border-indigo-300/15 rounded-full px-2.5 py-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                Check
              </button>
            )}
          </div>

          {/* Chevron */}
          <div className="hidden md:flex justify-end">
            <ChevronRight
              className={`w-4 h-4 transition-transform ${
                isOpen ? 'rotate-90 text-[#8b7eff]' : 'text-[#6c7399]'
              }`}
            />
          </div>
        </div>

        {/* Inline Expanded Detail Drawer */}
        {isOpen && (
          <div className="bg-[#15172e] px-4 pb-4 pt-2 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 border-t border-indigo-300/10">
            {/* Block 1: 7d Price Sparkline */}
            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl p-3.5 space-y-2.5">
              <div className="text-[11px] font-mono text-[#8c92b8]">Price · Last 7 days</div>
              {chartData === undefined || chartData === 'loading' ? (
                <div className="h-[88px] rounded-lg bg-[#23264a] animate-pulse" />
              ) : chartData === null ? (
                <p className="text-xs text-[#8c92b8]">No OHLCV pool history available.</p>
              ) : (
                <MiniSparkline candles={chartData} />
              )}
            </div>

            {/* Block 2: Safety Checks */}
            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl p-3.5 space-y-2.5">
              <div className="text-[11px] font-mono text-[#8c92b8]">Safety checks</div>
              {check?.security ? (
                <ul className="space-y-1.5 text-[12.5px]">
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-[#8c92b8]">GT Score</span>
                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded-full border ${gtTone.cls}`}>
                      {gtScore !== null ? `${Math.round(gtScore)} / 100` : 'n/a'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-[#8c92b8]">Mint authority</span>
                    <span className="font-mono font-semibold">{formatAuthority(check.security.mintAuthority)}</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-[#8c92b8]">Freeze authority</span>
                    <span className="font-mono font-semibold">{formatAuthority(check.security.freezeAuthority)}</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-[#8c92b8]">Top 10 holders</span>
                    <span
                      className={`font-mono font-semibold ${
                        (check.security.top10HoldersPct ?? 0) > 50 ? 'text-[#f0616d]' : 'text-white'
                      }`}
                    >
                      {check.security.top10HoldersPct !== null
                        ? `${check.security.top10HoldersPct.toFixed(1)}%`
                        : 'n/a'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-[#8c92b8]">Holders</span>
                    <span className="font-mono font-semibold text-white">
                      {check.security.holdersCount !== null
                        ? check.security.holdersCount.toLocaleString('en-US')
                        : 'n/a'}
                    </span>
                  </li>
                </ul>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-[#8c92b8]">
                    {isChecking ? 'Checking CoinGecko Onchain security…' : 'Security report not loaded yet.'}
                  </p>
                  {!isChecking && (
                    <button
                      type="button"
                      onClick={() => void runTokenSafetyCheck(h.mint)}
                      className="text-xs font-semibold text-white bg-[#23264a] hover:bg-[#6e5dff] border border-indigo-300/15 rounded-lg px-3 py-1.5 cursor-pointer transition-colors"
                    >
                      Run safety check
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Block 3: Market & RWA */}
            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl p-3.5 space-y-2.5">
              <div className="text-[11px] font-mono text-[#8c92b8]">Market &amp; verification</div>
              <ul className="space-y-1.5 text-[12.5px]">
                <li className="flex items-center justify-between gap-2">
                  <span className="text-[#8c92b8]">Pool liquidity</span>
                  <span className="font-mono font-semibold text-white">
                    {formatCompactUsd(h.reserveUsd ?? check?.reserveUsd)}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="text-[#8c92b8]">24h volume</span>
                  <span className="font-mono font-semibold text-white">
                    {formatCompactUsd(h.volume24hUsd ?? check?.volume24hUsd)}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="text-[#8c92b8]">Market cap / FDV</span>
                  <span className="font-mono font-semibold text-white">
                    {formatCompactUsd(h.marketCapUsd ?? h.fdvUsd ?? check?.fdvUsd)}
                  </span>
                </li>
              </ul>
              {xStock && (
                <p className="text-[12px] text-[#c4b5fd] leading-relaxed">
                  <strong className="text-white">{xStock.name}</strong> · issued by {xStock.issuer}, verified by Solana mint address.
                </p>
              )}
              <div className="flex items-center flex-wrap gap-3 text-[11.5px] pt-0.5">
                <code className="font-mono text-[#8c92b8]">{formatShortSolanaAddress(h.mint, 5, 5)}</code>
                <a
                  href={`https://www.geckoterminal.com/solana/tokens/${h.mint}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#67e8f9] hover:underline inline-flex items-center gap-0.5"
                >
                  GeckoTerminal <ExternalLink className="w-3 h-3" />
                </a>
                {h.coingeckoCoinId && (
                  <a
                    href={`https://www.coingecko.com/en/coins/${h.coingeckoCoinId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#67e8f9] hover:underline inline-flex items-center gap-0.5"
                  >
                    CoinGecko <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Block 4: Jupiter Trade Action */}
            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono text-[#8c92b8]">Trade on Cerria DEX</div>
                <p className="text-[12.5px] text-[#c7cbef] leading-relaxed">
                  Open live candlestick chart, pool swaps, and instant Jupiter routing for{' '}
                  <strong className="text-white">{h.symbol}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelectTokenForTrade(h.mint, h.topPoolAddress ?? check?.topPoolAddress, h.symbol);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-[0_8px_20px_rgba(110,93,255,0.28)]"
              >
                <span>Chart &amp; Swap {h.symbol} on Jupiter</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 bg-[#121324]">
      <div className="max-w-[1160px] mx-auto space-y-5">
        {/* Top Search + Real Wallet Presets */}
        <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-2xl p-4 space-y-3">
          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              spellCheck={false}
              placeholder="Paste a Solana wallet address"
              className="flex-1 min-w-[220px] h-10 px-3.5 rounded-xl bg-[#14162c] border border-indigo-300/15 focus:border-[#8b7eff] text-[13.5px] font-mono text-white placeholder:text-[#6c7399] outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white font-bold text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {loading ? 'Loading…' : 'View wallet'}
            </button>
            {connectedWalletAddress ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setAddressInput('');
                  void loadWallet(connectedWalletAddress);
                }}
                className={`h-10 px-3.5 rounded-xl border font-semibold text-[13px] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeWallet === normalizedConnected
                    ? 'bg-[#6e5dff]/18 border-[#8b7eff]/55 text-white'
                    : 'bg-[#23264a] hover:bg-[#2a2e58] border-indigo-300/15 text-[#eef0ff]'
                }`}
              >
                <Wallet className="w-4 h-4 text-[#a59bff]" />
                <span>My Wallet ({formatShortSolanaAddress(connectedWalletAddress, 4, 4)})</span>
              </button>
            ) : onConnectWallet ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onConnectWallet();
                }}
                className="h-10 px-3.5 rounded-xl bg-[#23264a] hover:bg-[#2a2e58] border border-indigo-300/15 text-white font-semibold text-[13px] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wallet className="w-4 h-4 text-[#a59bff]" />
                <span>Connect Wallet</span>
              </button>
            ) : null}
            {activeWallet && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  void loadWallet(activeWallet);
                }}
                aria-label="Refresh portfolio"
                title="Refresh holdings"
                className="h-10 w-10 rounded-xl bg-[#14162c] border border-indigo-300/15 text-[#8c92b8] hover:text-white hover:bg-[#23264a] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#8b7eff]' : ''}`} />
              </button>
            )}
          </form>
        </div>

        {error && (
          <div className="rounded-xl bg-[#f0616d]/12 border border-[#f0616d]/35 px-4 py-3 text-sm text-[#f0616d]">
            {error}
          </div>
        )}

        {!activeWallet ? (
          <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-2xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#6e5dff]/15 border border-[#8b7eff]/35 mx-auto flex items-center justify-center">
              <Wallet className="w-6 h-6 text-[#a59bff]" />
            </div>
            <div className="text-base font-bold text-white">
              Connect your Solana wallet to view your holdings
            </div>
            <p className="text-xs text-[#8c92b8] max-w-md mx-auto leading-relaxed">
              Your live SOL, SPL, Token-2022, and xStocks balances will appear here automatically. You can also paste any Solana address in the bar above to inspect it.
            </p>
            {onConnectWallet && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onConnectWallet();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-white font-bold text-xs transition-colors cursor-pointer shadow-[0_8px_20px_rgba(110,93,255,0.28)]"
              >
                <Wallet className="w-4 h-4" />
                <span>Connect Solana Wallet</span>
              </button>
            )}
          </div>
        ) : (
        <>
        {/* 2-Column Summary Strip (Total Value + Allocation Bar | 3 KPI Blocks) */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-4">
          {/* Left: Total Portfolio Value & Allocation */}
          <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center flex-wrap gap-2 text-xs text-[#8c92b8]">
                <span className="font-mono font-semibold text-white bg-[#23264a] border border-indigo-300/15 px-2 py-0.5 rounded">
                  Solana
                </span>
                {activeWallet === normalizedConnected && (
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-[#6e5dff]/20 border border-[#8b7eff]/40 text-[#c4b5fd]">
                    My Wallet
                  </span>
                )}
                <code className="font-mono text-[#c7cbef]" title={activeWallet}>
                  {formatShortSolanaAddress(activeWallet, 6, 6)}
                </code>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1 text-[#8c92b8] hover:text-white cursor-pointer"
                >
                  {copiedAddr ? <Check className="w-3.5 h-3.5 text-[#67e8f9]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={getSolscanAccountUrl(activeWallet, 'mainnet-beta')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#67e8f9] hover:underline inline-flex items-center gap-0.5"
                >
                  Explorer <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="text-xs text-[#8c92b8]">Total value</div>
              {loading && !portfolio ? (
                <div className="h-10 w-52 rounded-lg bg-[#23264a] animate-pulse" />
              ) : (
                <div className="flex items-baseline flex-wrap gap-3">
                  <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-white tracking-tight">
                    {formatUsdFull(portfolio?.totals.valueUsd ?? 0)}
                  </div>
                  {portfolio?.totals.change24hUsd !== null &&
                    portfolio?.totals.change24hUsd !== undefined && (
                      <div
                        className={`text-sm font-mono tabular-nums font-semibold ${
                          portfolio.totals.change24hUsd >= 0 ? 'text-emerald-400' : 'text-[#f0616d]'
                        }`}
                      >
                        {formatSignedUsd(portfolio.totals.change24hUsd)} (
                        {formatPct(portfolio.totals.change24hPct)}){' '}
                        <span className="text-[#8c92b8] font-normal">24h</span>
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* Allocation Bar + Legend */}
            {allocationSegments.length > 0 && (
              <div className="space-y-2.5">
                <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-[#121324]">
                  {allocationSegments.map((seg) => (
                    <div
                      key={seg.label}
                      style={{ flexGrow: Math.max(seg.pct, 0.5), backgroundColor: seg.color }}
                      title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
                    />
                  ))}
                </div>
                <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-[#c7cbef]">
                  {allocationSegments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                      <strong className="text-white">{seg.pct.toFixed(1)}%</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(portfolio?.totals.excludedCount ?? 0) > 0 && (
              <p className="text-xs text-[#8c92b8]">
                Not counted: {portfolio?.totals.excludedCount} low-liquidity token
                {(portfolio?.totals.excludedCount ?? 0) > 1 ? 's' : ''} quoted at{' '}
                {formatCompactUsd(portfolio?.totals.excludedUsd)}, each with under $10K in pools.
              </p>
            )}
          </div>

          {/* Right: 3 Compact Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl px-4 py-3.5 flex flex-col justify-center">
              <span className="text-xs text-[#8c92b8]">Tokenized stocks &amp; ETFs (RWA)</span>
              <span className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                {rwaStats.count > 0 ? formatCompactUsd(rwaStats.valueUsd) : 'None'}
              </span>
              <span className="text-xs text-[#c4b5fd] mt-0.5">
                {rwaStats.count > 0
                  ? `${rwaStats.count} xStock${rwaStats.count > 1 ? 's' : ''} · ${rwaStats.issuers.join(', ')} · ${rwaStats.sharePct.toFixed(0)}% of wallet`
                  : 'No Backed Finance xStocks detected in this wallet'}
              </span>
            </div>

            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl px-4 py-3.5 flex flex-col justify-center">
              <span className="text-xs text-[#8c92b8]">Pre-swap safety checks</span>
              <span className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                {safetyStats.checkedCount} checked
              </span>
              <span className="text-xs text-[#8c92b8] mt-0.5">
                {safetyStats.flaggedCount} with flags
                {safetyStats.lowScoreCount > 0
                  ? ` · ${safetyStats.lowScoreCount} with GT Score under 40`
                  : ' · Live CoinGecko Onchain scores'}
              </span>
            </div>

            <div className="bg-[#1a1c36] border border-indigo-300/12 rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs text-[#8c92b8] block">Trade any holding</span>
                <span className="text-sm font-semibold text-white mt-0.5 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#67e8f9]" />
                  <span>Jupiter Swap ready</span>
                </span>
                <span className="text-xs text-[#8c92b8] block mt-0.5">
                  Click any token row for chart, safety &amp; instant swap
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Holdings Table with Crystal-Clear Logos */}
        <div className="border border-indigo-300/12 rounded-2xl overflow-hidden bg-[#1a1c36]">
          {/* Table Header */}
          <div className="hidden md:grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_20px] items-center gap-3 px-4 py-3 border-b border-indigo-300/10 text-[11px] font-mono text-[#8c92b8] tracking-wider bg-[#15172e]">
            <span>TOKEN</span>
            <span>PRICE</span>
            <span>24H</span>
            <span className="text-right">VALUE</span>
            <span className="text-right">LIQUIDITY</span>
            <span>SAFETY</span>
            <span />
          </div>

          {loading && !portfolio ? (
            <div className="divide-y divide-indigo-300/10">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="px-4 py-4 flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-[#23264a] animate-pulse shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-[#23264a] animate-pulse" />
                    <div className="h-3 w-48 rounded bg-[#15172e] animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : primaryHoldings.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[#8c92b8]">
              No priced holdings worth $1 or more with ≥ $10K pool liquidity found in this wallet.
            </div>
          ) : (
            <div>{primaryHoldings.map(renderHoldingRow)}</div>
          )}

          {/* Show More (dust / low liquidity) */}
          {secondaryHoldings.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowMoreRows((prev) => !prev);
                }}
                className="w-full text-left px-4 py-3.5 border-t border-indigo-300/10 text-[13.5px] font-semibold text-[#a59bff] hover:text-white hover:bg-indigo-400/[0.06] transition-colors cursor-pointer"
              >
                {showMoreRows ? 'Hide' : 'Show'} {secondaryHoldings.length} more{' '}
                <span className="font-normal text-[#8c92b8]">
                  (under $1, unpriced, or under $10K liquidity)
                </span>
              </button>
              {showMoreRows && <div>{secondaryHoldings.map(renderHoldingRow)}</div>}
            </>
          )}
        </div>

        {/* CoinGecko Onchain Wallets API — Solana Mainnet PnL, DEX Trades & Transfers */}
        <div className="border border-indigo-300/15 rounded-2xl overflow-hidden bg-[#1a1c36]">
          <div className="px-5 py-4 border-b border-indigo-300/10 bg-[#15172e] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <Award className="w-4 h-4 text-[#67e8f9]" aria-hidden="true" />
                <span className="text-sm font-bold text-white">
                  Solana Mainnet Wallet Analytics
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/12 text-[#67e8f9] border border-cyan-400/25">
                  CoinGecko Onchain Wallets API
                </span>
              </div>
              <p className="text-xs text-[#8c92b8]">
                Realized &amp; unrealized PnL, recent Solana DEX trades, and token transfers for{' '}
                <code className="font-mono text-[#c7cbef]">
                  {formatShortSolanaAddress(activeWallet, 5, 5)}
                </code>
              </p>
            </div>
            {intelLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#67e8f9]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading CoinGecko Wallet Data...
              </span>
            )}
          </div>

          <div className="p-5 space-y-4">
            {walletIntel &&
            !walletIntel.pnl.available &&
            !walletIntel.trades.available &&
            !walletIntel.balances.available &&
            (walletIntel.pnl.reason === 'pro_tier_required' ||
              walletIntel.pnl.reason === 'upstream_plan_restricted') ? (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100/90">
                <strong className="text-amber-200">CoinGecko Analyst/Pro Tier Required:</strong>{' '}
                {walletIntel.pnl.message ||
                  'Configure a CoinGecko Analyst/Pro API key to unlock Solana Mainnet Wallet PnL, DEX Trades, and Transfers.'}
              </div>
            ) : (
              <>
                {/* Mainnet PnL & Activity KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#15172e] border border-indigo-300/12 p-3.5">
                    <div className="text-[11px] text-[#8c92b8]">All-Time Solana PnL</div>
                    <div
                      className={`mt-1 text-xl font-bold font-mono tabular-nums flex items-center gap-1.5 ${
                        !walletIntel?.pnl.available
                          ? 'text-white'
                          : walletIntel.pnl.totalPnlUsd >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {walletIntel?.pnl.available ? (
                        <>
                          {walletIntel.pnl.totalPnlUsd >= 0 ? (
                            <TrendingUp className="w-4 h-4 shrink-0" />
                          ) : (
                            <TrendingDown className="w-4 h-4 shrink-0" />
                          )}
                          <span>{formatSignedUsd(walletIntel.pnl.totalPnlUsd)}</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-[#8c92b8]">
                      {walletIntel?.pnl.available
                        ? `Realized ${formatSignedUsd(walletIntel.pnl.totalRealizedPnlUsd)} · Unreal ${formatSignedUsd(walletIntel.pnl.totalUnrealizedPnlUsd)}`
                        : 'No Mainnet PnL history'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#15172e] border border-indigo-300/12 p-3.5">
                    <div className="text-[11px] text-[#8c92b8]">Token Win Rate</div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
                      {walletIntel?.pnl.available && walletIntel.pnl.winRatePct !== null
                        ? `${walletIntel.pnl.winRatePct.toFixed(0)}%`
                        : '—'}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-[#8c92b8]">
                      {walletIntel?.pnl.available
                        ? `${walletIntel.pnl.winCount}W / ${walletIntel.pnl.lossCount}L across ${walletIntel.pnl.totalTokens} tokens`
                        : 'Traded token performance'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#15172e] border border-indigo-300/12 p-3.5">
                    <div className="text-[11px] text-[#8c92b8]">Mainnet Portfolio (CoinGecko)</div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#67e8f9]">
                      {walletIntel?.balances.available
                        ? formatCompactUsd(walletIntel.balances.totalValueUsd)
                        : '—'}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-[#8c92b8]">
                      {walletIntel?.balances.available
                        ? `${walletIntel.balances.holdingsCount} Mainnet SPL tokens · ${walletIntel.trades.trades.length} recent swaps`
                        : 'Mainnet SPL holdings'}
                    </div>
                  </div>
                </div>

                {/* Sub-tabs: PnL | DEX Trades | Transfers */}
                <div className="flex flex-wrap items-center gap-2 border-b border-indigo-300/10 pb-2.5">
                  {(
                    [
                      { id: 'pnl', label: `Token PnL (${walletIntel?.pnl.tokenStats.length ?? 0})` },
                      {
                        id: 'trades',
                        label: `DEX Trades (${walletIntel?.trades.trades.length ?? 0})`,
                      },
                      {
                        id: 'transfers',
                        label: `Transfers (${walletIntel?.transfers.transfers.length ?? 0})`,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setIntelTab(t.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        intelTab === t.id
                          ? 'bg-[#6e5dff] text-white'
                          : 'bg-[#15172e] text-[#a2a8d3] hover:text-white hover:bg-[#232752]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Sub-tab 1: Token PnL */}
                {intelTab === 'pnl' && (
                  <div className="space-y-2">
                    {!walletIntel || walletIntel.pnl.tokenStats.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#8c92b8] rounded-xl bg-[#15172e] border border-indigo-300/10">
                        {intelLoading
                          ? 'Loading Solana Mainnet token PnL...'
                          : 'No Solana Mainnet token PnL records for this address yet. Paste any active Mainnet trader address above to inspect their PnL.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {walletIntel.pnl.tokenStats.slice(0, 12).map((stat) => {
                          const isPos = stat.totalPnlUsd >= 0;
                          const canTrade = isValidSolanaMintAddress(stat.address);
                          return (
                            <div
                              key={`${stat.address}-${stat.symbol}`}
                              className="rounded-xl bg-[#15172e] border border-indigo-300/12 p-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-white truncate">
                                    {stat.symbol}
                                  </span>
                                  <span className="text-[11px] text-[#8c92b8] truncate">
                                    {stat.name}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[10.5px] font-mono tabular-nums text-[#8c92b8]">
                                  {stat.totalBuyCount}B ({formatCompactUsd(stat.totalBuyUsd)}) ·{' '}
                                  {stat.totalSellCount}S ({formatCompactUsd(stat.totalSellUsd)})
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="text-right font-mono tabular-nums">
                                  <div
                                    className={`text-xs font-bold ${
                                      isPos ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {formatSignedUsd(stat.totalPnlUsd)}
                                  </div>
                                  <div className="text-[10px] text-[#8c92b8]">
                                    Realized {formatSignedUsd(stat.realizedPnlUsd)}
                                  </div>
                                </div>
                                {canTrade && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      onSelectTokenForTrade(stat.address, null, stat.symbol);
                                    }}
                                    className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 transition-colors cursor-pointer"
                                    title={`Trade ${stat.symbol}`}
                                  >
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-tab 2: Recent DEX Trades */}
                {intelTab === 'trades' && (
                  <div className="space-y-2">
                    {!walletIntel || walletIntel.trades.trades.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#8c92b8] rounded-xl bg-[#15172e] border border-indigo-300/10">
                        {intelLoading
                          ? 'Loading recent Solana DEX trades...'
                          : 'No recent Solana Mainnet DEX trades returned for this wallet.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {walletIntel.trades.trades.slice(0, 15).map((trade) => {
                          const isBuy = trade.kind === 'buy';
                          return (
                            <div
                              key={trade.id}
                              className="rounded-xl bg-[#15172e] border border-indigo-300/12 px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                    isBuy
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-rose-500/15 text-rose-300'
                                  }`}
                                >
                                  <Activity className="w-3 h-3" />
                                  {isBuy ? 'Buy' : 'Sell'}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-mono text-white truncate">
                                    {trade.poolDex
                                      ? trade.poolDex.replace(/_/g, ' ')
                                      : 'Solana DEX'}
                                    <span className="text-[#8c92b8] ml-2 text-[11px]">
                                      {formatRelativeIso(trade.blockTimestamp)}
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] font-mono tabular-nums text-[#8c92b8] truncate">
                                    {trade.fromTokenAmount !== null
                                      ? formatBalance(trade.fromTokenAmount)
                                      : '—'}{' '}
                                    ({trade.fromTokenAddress ? formatShortSolanaAddress(trade.fromTokenAddress, 3, 3) : '—'})
                                    {' → '}
                                    {trade.toTokenAmount !== null
                                      ? formatBalance(trade.toTokenAmount)
                                      : '—'}{' '}
                                    ({trade.toTokenAddress ? formatShortSolanaAddress(trade.toTokenAddress, 3, 3) : '—'})
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-bold font-mono tabular-nums text-white">
                                  {formatCompactUsd(trade.volumeUsd)}
                                </div>
                                {trade.txHash && (
                                  <a
                                    href={getSolscanTxUrl(trade.txHash, 'mainnet-beta')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-[#67e8f9] hover:underline"
                                  >
                                    Solscan <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-tab 3: Token Transfers */}
                {intelTab === 'transfers' && (
                  <div className="space-y-2">
                    {!walletIntel || walletIntel.transfers.transfers.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#8c92b8] rounded-xl bg-[#15172e] border border-indigo-300/10">
                        {intelLoading
                          ? 'Loading recent Solana token transfers...'
                          : 'No recent Solana Mainnet token transfers returned for this wallet.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {walletIntel.transfers.transfers.slice(0, 15).map((tr) => {
                          const isIn = tr.direction === 'in';
                          return (
                            <div
                              key={tr.id}
                              className="rounded-xl bg-[#15172e] border border-indigo-300/12 px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                    isIn
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-300'
                                  }`}
                                >
                                  {isIn ? (
                                    <ArrowDownLeft className="w-3 h-3" />
                                  ) : (
                                    <ArrowUpRight className="w-3 h-3" />
                                  )}
                                  {isIn ? 'In' : 'Out'}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {tr.symbol}{' '}
                                    <span className="font-normal text-[#8c92b8] text-[11px] ml-1">
                                      {formatRelativeIso(tr.blockTimestamp)}
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] font-mono text-[#8c92b8] truncate">
                                    {isIn
                                      ? `From ${tr.fromAddress ? formatShortSolanaAddress(tr.fromAddress, 4, 4) : '—'}`
                                      : `To ${tr.toAddress ? formatShortSolanaAddress(tr.toAddress, 4, 4) : '—'}`}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-bold font-mono tabular-nums text-white">
                                  {isIn ? '+' : '-'}
                                  {tr.amount !== null ? formatBalance(tr.amount) : '—'} {tr.symbol}
                                </div>
                                {tr.txHash && (
                                  <a
                                    href={getSolscanTxUrl(tr.txHash, 'mainnet-beta')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-[#67e8f9] hover:underline"
                                  >
                                    Solscan <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        </>
        )}

        {/* Clean Data Attribution Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 pt-1">
          <p className="text-xs text-[#8c92b8] leading-relaxed flex-1 min-w-[220px]">
            Live Solana SPL &amp; Token-2022 balances enriched with CoinGecko Onchain logos, real-time USD prices, 7-day OHLCV sparklines, GT Score safety checks, and verified Backed Finance xStocks mint detection. Holdings under $1 or under $10K pool liquidity are excluded from the total.
          </p>
          <CoinGeckoAttributionBadge variant="onchain" compact />
        </div>
      </div>
    </div>
  );
};

export default ConsumerWalletView;
