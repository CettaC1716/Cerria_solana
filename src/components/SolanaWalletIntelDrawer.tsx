import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  fetchCoinGeckoSolanaWalletIntel,
  isValidSolanaMintAddress,
  type CoinGeckoSolanaWalletIntel,
} from '../lib/coingecko';
import {
  formatShortSolanaAddress,
  getSolscanAccountUrl,
  getSolscanTxUrl,
} from '../lib/solanaConfig';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';

export interface SolanaWalletIntelDrawerProps {
  walletAddress: string | null;
  contextLabel?: string | null;
  onClose: () => void;
  onSelectTokenForTrade?: (mint: string, poolAddress?: string | null, symbol?: string) => void;
  onOpenInWalletTab?: (walletAddress: string) => void;
}

type IntelTab = 'pnl' | 'holdings' | 'trades' | 'transfers';

function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  if (abs > 0) return `${sign}$${abs.toFixed(4)}`;
  return '$0.00';
}

function formatSignedUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const prefix = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${prefix}${formatCompactUsd(Math.abs(value))}`;
}

function formatTokenPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value >= 1000) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  if (value >= 0.0001) return `$${value.toFixed(6)}`;
  return `$${value.toFixed(8)}`;
}

function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(2)}K`;
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 3 });
  return value.toFixed(5).replace(/0+$/, '').replace(/\.$/, '') || '0';
}

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'recent';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const SolanaWalletIntelDrawer: React.FC<SolanaWalletIntelDrawerProps> = ({
  walletAddress,
  contextLabel,
  onClose,
  onSelectTokenForTrade,
  onOpenInWalletTab,
}) => {
  const [activeTab, setActiveTab] = useState<IntelTab>('pnl');
  const [intel, setIntel] = useState<CoinGeckoSolanaWalletIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const cleanAddress = walletAddress?.trim() || '';

  const loadIntel = useCallback(async (addr: string) => {
    if (!addr || !isValidSolanaMintAddress(addr)) {
      setError('Invalid Solana wallet address.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCoinGeckoSolanaWalletIntel(addr);
      setIntel(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load CoinGecko Solana wallet intelligence.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cleanAddress) {
      setIntel(null);
      setError(null);
      return;
    }
    setActiveTab('pnl');
    void loadIntel(cleanAddress);
  }, [cleanAddress, loadIntel]);

  useEffect(() => {
    if (!cleanAddress) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cleanAddress, onClose]);

  const smartMoneyBadge = useMemo(() => {
    if (!intel) return null;
    const pnl = intel.pnl;
    const bal = intel.balances;
    if (pnl.available && pnl.totalPnlUsd >= 25_000 && (pnl.winRatePct ?? 0) >= 55) {
      return {
        label: 'Smart Money',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
      };
    }
    if (bal.available && bal.totalValueUsd >= 100_000) {
      return {
        label: 'Solana Whale',
        cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
      };
    }
    if (pnl.available && pnl.totalPnlUsd > 0) {
      return {
        label: 'Profitable Trader',
        cls: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/30',
      };
    }
    if (intel.trades.available && intel.trades.trades.length >= 10) {
      return {
        label: 'Active DEX Trader',
        cls: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30',
      };
    }
    return null;
  }, [intel]);

  const recentTradeVolUsd = useMemo(() => {
    if (!intel?.trades.available) return 0;
    return intel.trades.trades.reduce((acc, t) => acc + (t.volumeUsd ?? 0), 0);
  }, [intel]);

  if (!cleanAddress) return null;

  const isProRestricted =
    intel &&
    !intel.balances.available &&
    !intel.pnl.available &&
    !intel.trades.available &&
    (intel.pnl.reason === 'pro_tier_required' ||
      intel.pnl.reason === 'upstream_plan_restricted');

  const handleCopy = () => {
    void navigator.clipboard?.writeText(cleanAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Solana Smart Money Wallet Inspector"
    >
      <div
        className="w-full max-w-[580px] h-full bg-[#111328] border-l border-indigo-300/15 shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-indigo-300/12 bg-[#161936] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#67e8f9]">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                {contextLabel || 'Smart Money Inspector'}
              </span>
              {smartMoneyBadge && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${smartMoneyBadge.cls}`}
                >
                  {smartMoneyBadge.label}
                </span>
              )}
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/15 text-[#b7bce8] border border-indigo-300/20">
                Solana Mainnet
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-white">
                {formatShortSolanaAddress(cleanAddress, 6, 6)}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="p-1 rounded-md bg-white/5 hover:bg-white/10 text-[#b7bce8] hover:text-white transition-colors"
                title="Copy full wallet address"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <a
                href={getSolscanAccountUrl(cleanAddress, 'mainnet-beta')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-[11px] text-[#8c92b8] hover:text-[#67e8f9] transition-colors"
              >
                Solscan <ExternalLink className="w-3 h-3" />
              </a>
              {onOpenInWalletTab && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenInWalletTab(cleanAddress);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-[11px] font-medium text-indigo-200 transition-colors"
                >
                  <Wallet className="w-3 h-3" />
                  Open in Wallet Tab
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadIntel(cleanAddress)}
              disabled={loading}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#b7bce8] hover:text-white transition-colors disabled:opacity-50"
              title="Refresh CoinGecko wallet data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#b7bce8] hover:text-white transition-colors"
              aria-label="Close wallet inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && !intel ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 text-[#67e8f9] animate-spin" />
              <div className="text-sm font-medium text-white">
                Fetching Solana Wallet Data from CoinGecko API...
              </div>
              <div className="text-xs text-[#8c92b8]">
                Loading Mainnet balances, realized/unrealized PnL, DEX trades & transfers
              </div>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200">
              {error}
            </div>
          ) : isProRestricted ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-amber-200">
                CoinGecko Analyst / Pro API Tier Required
              </div>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                {intel?.pnl.message ||
                  'Solana Onchain Wallet Data (balances, PnL, trades, transfers) requires a CoinGecko Analyst/Pro API key configured on the server.'}
              </p>
            </div>
          ) : intel ? (
            <>
              {/* 4-Card KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-indigo-300/12 bg-[#171a38] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#8c92b8]">
                    Mainnet Portfolio
                  </div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                    {intel.balances.available
                      ? formatCompactUsd(intel.balances.totalValueUsd)
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8c92b8]">
                    {intel.balances.available
                      ? `${intel.balances.holdingsCount} SPL holdings`
                      : 'Balances unavailable'}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-300/12 bg-[#171a38] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#8c92b8]">
                    All-Time Solana PnL
                  </div>
                  <div
                    className={`mt-1 text-lg font-bold font-mono tabular-nums flex items-center gap-1 ${
                      !intel.pnl.available
                        ? 'text-white'
                        : intel.pnl.totalPnlUsd >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {intel.pnl.available ? (
                      <>
                        {intel.pnl.totalPnlUsd >= 0 ? (
                          <TrendingUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <TrendingDown className="w-4 h-4 shrink-0" />
                        )}
                        {formatSignedUsd(intel.pnl.totalPnlUsd)}
                      </>
                    ) : (
                      '—'
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] font-mono tabular-nums text-[#8c92b8] truncate">
                    {intel.pnl.available
                      ? `Realized ${formatSignedUsd(intel.pnl.totalRealizedPnlUsd)} · Unreal ${formatSignedUsd(intel.pnl.totalUnrealizedPnlUsd)}`
                      : 'PnL unavailable'}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-300/12 bg-[#171a38] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#8c92b8]">
                    Token Win Rate
                  </div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                    {intel.pnl.available && intel.pnl.winRatePct !== null
                      ? `${intel.pnl.winRatePct.toFixed(0)}%`
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#8c92b8]">
                    {intel.pnl.available
                      ? `${intel.pnl.winCount}W / ${intel.pnl.lossCount}L (${intel.pnl.totalTokens} tokens)`
                      : 'No traded tokens'}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-300/12 bg-[#171a38] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#8c92b8]">
                    Recent DEX Swaps
                  </div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#67e8f9]">
                    {intel.trades.available ? `${intel.trades.trades.length} swaps` : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#8c92b8]">
                    {intel.trades.available
                      ? `Vol ${formatCompactUsd(recentTradeVolUsd)}`
                      : 'Trades unavailable'}
                  </div>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="flex items-center gap-1.5 border-b border-indigo-300/12 pb-2">
                {(
                  [
                    { id: 'pnl', label: `PnL (${intel.pnl.tokenStats.length})` },
                    { id: 'holdings', label: `Holdings (${intel.balances.balances.length})` },
                    { id: 'trades', label: `DEX Trades (${intel.trades.trades.length})` },
                    { id: 'transfers', label: `Transfers (${intel.transfers.transfers.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      activeTab === t.id
                        ? 'bg-[#6e5dff] text-white shadow-sm'
                        : 'bg-[#1a1d3d] text-[#a2a8d3] hover:text-white hover:bg-[#232752]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab Content: PnL Breakdown */}
              {activeTab === 'pnl' && (
                <div className="space-y-2">
                  {intel.pnl.tokenStats.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8c92b8] rounded-xl border border-indigo-300/10 bg-[#151833]">
                      No Solana Mainnet token PnL history returned for this wallet yet.
                    </div>
                  ) : (
                    intel.pnl.tokenStats.slice(0, 25).map((stat) => {
                      const isPos = stat.totalPnlUsd >= 0;
                      const canTrade =
                        Boolean(onSelectTokenForTrade) && isValidSolanaMintAddress(stat.address);
                      return (
                        <div
                          key={`${stat.address}-${stat.symbol}`}
                          className="rounded-xl border border-indigo-300/12 bg-[#161936] p-3 flex items-center justify-between gap-3 hover:border-indigo-400/30 transition-colors"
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
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono tabular-nums text-[#8c92b8]">
                              <span>
                                Buys: {stat.totalBuyCount} ({formatCompactUsd(stat.totalBuyUsd)})
                              </span>
                              <span>
                                Sells: {stat.totalSellCount} ({formatCompactUsd(stat.totalSellUsd)})
                              </span>
                              {stat.averageBuyPriceUsd !== null && (
                                <span>Avg Buy {formatTokenPrice(stat.averageBuyPriceUsd)}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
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
                                  onSelectTokenForTrade?.(stat.address, null, stat.symbol);
                                  onClose();
                                }}
                                className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 transition-colors"
                                title={`Inspect & trade ${stat.symbol} on Cerria DEX`}
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab Content: Holdings */}
              {activeTab === 'holdings' && (
                <div className="space-y-2">
                  {intel.balances.balances.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8c92b8] rounded-xl border border-indigo-300/10 bg-[#151833]">
                      No Solana Mainnet holdings found for this wallet.
                    </div>
                  ) : (
                    intel.balances.balances.slice(0, 30).map((b) => {
                      const canTrade =
                        Boolean(onSelectTokenForTrade) && isValidSolanaMintAddress(b.address);
                      return (
                        <div
                          key={`${b.address}-${b.symbol}`}
                          className="rounded-xl border border-indigo-300/12 bg-[#161936] p-3 flex items-center justify-between gap-3 hover:border-indigo-400/30 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-white">{b.symbol}</span>
                              <span className="text-[11px] text-[#8c92b8] truncate">{b.name}</span>
                              <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-[#8c92b8] font-mono">
                                {b.tokenType}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] font-mono tabular-nums text-[#a2a8d3]">
                              {formatAmount(b.balance)} {b.symbol} · {formatTokenPrice(b.priceUsd)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right font-mono tabular-nums">
                              <div className="text-xs font-bold text-white">
                                {formatCompactUsd(b.valueUsd)}
                              </div>
                              {b.change24hPct !== null && (
                                <div
                                  className={`text-[10px] font-semibold ${
                                    b.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {b.change24hPct >= 0 ? '+' : ''}
                                  {b.change24hPct.toFixed(2)}%
                                </div>
                              )}
                            </div>
                            {canTrade && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectTokenForTrade?.(b.address, null, b.symbol);
                                  onClose();
                                }}
                                className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 transition-colors"
                                title={`Trade ${b.symbol} on Cerria DEX`}
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab Content: DEX Trades */}
              {activeTab === 'trades' && (
                <div className="space-y-2">
                  {intel.trades.trades.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8c92b8] rounded-xl border border-indigo-300/10 bg-[#151833]">
                      No recent Solana DEX trades returned for this wallet.
                    </div>
                  ) : (
                    intel.trades.trades.slice(0, 25).map((trade) => {
                      const isBuy = trade.kind === 'buy';
                      return (
                        <div
                          key={trade.id}
                          className="rounded-xl border border-indigo-300/12 bg-[#161936] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isBuy
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                <Activity className="w-3 h-3" />
                                {isBuy ? 'Buy' : 'Sell'}
                              </span>
                              <span className="text-[11px] font-mono text-[#a2a8d3]">
                                {trade.poolDex ? trade.poolDex.replace(/_/g, ' ') : 'Solana DEX'}
                              </span>
                              <span className="text-[10px] text-[#8c92b8]">
                                {formatRelativeTime(trade.blockTimestamp)}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#8c92b8] truncate">
                              {trade.fromTokenAmount !== null ? formatAmount(trade.fromTokenAmount) : '—'}{' '}
                              ({trade.fromTokenAddress ? formatShortSolanaAddress(trade.fromTokenAddress, 3, 3) : '—'})
                              {' → '}
                              {trade.toTokenAmount !== null ? formatAmount(trade.toTokenAmount) : '—'}{' '}
                              ({trade.toTokenAddress ? formatShortSolanaAddress(trade.toTokenAddress, 3, 3) : '—'})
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
                                Tx <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab Content: Transfers */}
              {activeTab === 'transfers' && (
                <div className="space-y-2">
                  {intel.transfers.transfers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8c92b8] rounded-xl border border-indigo-300/10 bg-[#151833]">
                      No recent Solana token transfers returned for this wallet.
                    </div>
                  ) : (
                    intel.transfers.transfers.slice(0, 25).map((tr) => {
                      const isIn = tr.direction === 'in';
                      return (
                        <div
                          key={tr.id}
                          className="rounded-xl border border-indigo-300/12 bg-[#161936] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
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
                              <span className="text-xs font-semibold text-white">{tr.symbol}</span>
                              <span className="text-[10px] text-[#8c92b8]">
                                {formatRelativeTime(tr.blockTimestamp)}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-[#8c92b8] truncate">
                              {isIn
                                ? `From ${tr.fromAddress ? formatShortSolanaAddress(tr.fromAddress, 4, 4) : '—'}`
                                : `To ${tr.toAddress ? formatShortSolanaAddress(tr.toAddress, 4, 4) : '—'}`}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-bold font-mono tabular-nums text-white">
                              {isIn ? '+' : '-'}
                              {formatAmount(tr.amount)} {tr.symbol}
                            </div>
                            {tr.txHash && (
                              <a
                                href={getSolscanTxUrl(tr.txHash, 'mainnet-beta')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] font-mono text-[#67e8f9] hover:underline"
                              >
                                Tx <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-indigo-300/12 bg-[#141731] flex items-center justify-between gap-3 shrink-0">
          <CoinGeckoAttributionBadge compact />
          <span className="text-[10px] font-mono text-[#8c92b8]">
            CoinGecko Onchain Wallets API · Solana
          </span>
        </div>
      </div>
    </div>
  );
};
