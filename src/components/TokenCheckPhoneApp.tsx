import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  SOLANA_POPULAR_TOKENS,
  fetchSolanaNewPools,
  fetchSolanaTokenCheck,
  fetchSolanaTrendingPools,
  isValidSolanaMintAddress,
  searchSolanaPools,
  type CoinGeckoFullTokenCheck,
  type CoinGeckoPoolSummary,
} from '../lib/coingecko';
import {
  evaluateFullTokenCheckSafety,
  formatCompactUsd,
  type TokenSafetyBullet,
} from '../lib/tokenSafetyScore';
import { formatShortSolanaAddress, getSolscanTokenUrl } from '../lib/solanaConfig';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';

export interface TokenCheckPhoneAppProps {
  initialMint?: string | null;
  onOpenInDex?: (mintAddress: string, poolAddress?: string | null) => void;
  onClose?: () => void;
}

function formatTokenPriceUsd(price: number | null): string {
  if (price === null || !Number.isFinite(price)) return 'Price N/A';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toExponential(2)}`;
}

function BulletIcon({ level }: { level: TokenSafetyBullet['level'] }) {
  if (level === 'good') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  if (level === 'danger') {
    return <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  if (level === 'caution') {
    return <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />;
  }
  return <Info className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />;
}

export const TokenCheckPhoneApp: React.FC<TokenCheckPhoneAppProps> = ({
  initialMint,
  onOpenInDex,
}) => {
  const [query, setQuery] = useState<string>(initialMint || '');
  const [selectedMint, setSelectedMint] = useState<string>(
    initialMint && isValidSolanaMintAddress(initialMint)
      ? initialMint
      : SOLANA_POPULAR_TOKENS[2].mint, // JUP default
  );
  const [discoveryTab, setDiscoveryTab] = useState<'trending' | 'new'>('trending');
  const [trendingPools, setTrendingPools] = useState<CoinGeckoPoolSummary[]>([]);
  const [newPools, setNewPools] = useState<CoinGeckoPoolSummary[]>([]);
  const [searchResults, setSearchResults] = useState<CoinGeckoPoolSummary[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [tokenCheck, setTokenCheck] = useState<CoinGeckoFullTokenCheck | null>(null);
  const [loadingCheck, setLoadingCheck] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedMint, setCopiedMint] = useState<boolean>(false);
  const [showTopHolders, setShowTopHolders] = useState<boolean>(false);

  const loadTokenCheck = useCallback(async (mint: string) => {
    const clean = mint.trim();
    if (!isValidSolanaMintAddress(clean)) {
      setErrorText('Please enter a valid Solana token address or search by symbol.');
      return;
    }
    setSelectedMint(clean);
    setSearchResults([]);
    setLoadingCheck(true);
    setErrorText(null);
    setShowTopHolders(false);

    try {
      const result = await fetchSolanaTokenCheck(clean);
      setTokenCheck(result);
    } catch (err) {
      setTokenCheck(null);
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Could not check this token right now. Please try again in a moment.',
      );
    } finally {
      setLoadingCheck(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSolanaTrendingPools()
      .then((pools) => {
        if (!cancelled) setTrendingPools(pools.slice(0, 8));
      })
      .catch(() => {
        // Keep popular chips available even if trending rate-limits
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (discoveryTab !== 'new' || newPools.length > 0) return;
    let cancelled = false;
    fetchSolanaNewPools()
      .then((pools) => {
        if (!cancelled) setNewPools(pools.slice(0, 8));
      })
      .catch(() => {
        // Silent fallback
      });
    return () => {
      cancelled = true;
    };
  }, [discoveryTab, newPools.length]);

  useEffect(() => {
    void loadTokenCheck(selectedMint);
  }, [loadTokenCheck, selectedMint]);

  useEffect(() => {
    if (initialMint && isValidSolanaMintAddress(initialMint)) {
      setQuery(initialMint);
      setSelectedMint(initialMint);
    }
  }, [initialMint]);

  const safety = useMemo(
    () => (tokenCheck ? evaluateFullTokenCheckSafety(tokenCheck) : null),
    [tokenCheck],
  );

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    soundEngine.playUiClick();

    if (isValidSolanaMintAddress(trimmed)) {
      void loadTokenCheck(trimmed);
      return;
    }

    setIsSearching(true);
    setErrorText(null);
    try {
      const matches = await searchSolanaPools(trimmed);
      const validMatches = matches.filter((p) => p.baseTokenAddress);
      if (validMatches.length === 0) {
        setSearchResults([]);
        setErrorText(`No Solana tokens matched "${trimmed}". Try pasting the mint address.`);
      } else if (validMatches.length === 1 && validMatches[0].baseTokenAddress) {
        void loadTokenCheck(validMatches[0].baseTokenAddress);
      } else {
        setSearchResults(validMatches.slice(0, 5));
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Search unavailable right now.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopyMint = () => {
    if (!tokenCheck) return;
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(tokenCheck.address);
      setCopiedMint(true);
      window.setTimeout(() => setCopiedMint(false), 1500);
    }
  };

  const handleOpenInDex = () => {
    if (!tokenCheck) return;
    soundEngine.playUiClick();
    if (onOpenInDex) {
      onOpenInDex(tokenCheck.address, tokenCheck.topPoolAddress);
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('cerria-open-dex-token', {
          detail: {
            mint: tokenCheck.address,
            pool: tokenCheck.topPoolAddress,
            symbol: tokenCheck.symbol,
          },
        }),
      );
    }
  };

  const discoveryPools = discoveryTab === 'trending' ? trendingPools : newPools;

  const verdictStyle =
    safety?.tone === 'emerald'
      ? {
          bg: 'bg-emerald-500/15 border-emerald-400/35',
          badge: 'bg-emerald-500 text-slate-950',
          text: 'text-emerald-300',
        }
      : safety?.tone === 'amber'
        ? {
            bg: 'bg-amber-500/15 border-amber-400/35',
            badge: 'bg-amber-400 text-slate-950',
            text: 'text-amber-200',
          }
        : {
            bg: 'bg-rose-500/15 border-rose-400/35',
            badge: 'bg-rose-500 text-white',
            text: 'text-rose-200',
          };

  return (
    <div
      data-token-check-app="true"
      className="flex-1 min-h-0 flex flex-col text-white overflow-hidden"
    >
      {/* App Header */}
      <div className="shrink-0 px-3.5 py-2.5 border-b border-white/10 bg-white/[0.04] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-600 flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="w-4 h-4 text-slate-950 stroke-[2.3]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold leading-tight text-white truncate">Token Check</div>
            <div className="text-[10px] text-white/60 truncate">
              Plain-English safety check before you swap
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            void loadTokenCheck(selectedMint);
          }}
          disabled={loadingCheck}
          aria-label="Refresh token check"
          title="Refresh check"
          className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/18 border border-white/12 flex items-center justify-center text-white/80 hover:text-white cursor-pointer disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCheck ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Single Paste/Search Input */}
        <form onSubmit={handleSubmitSearch} className="relative flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Paste Solana mint or search (JUP, BONK...)"
              aria-label="Solana token address or symbol"
              data-token-check-input="true"
              className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-white/[0.08] border border-white/15 focus:border-emerald-400/70 text-[11.5px] text-white placeholder:text-white/40 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || loadingCheck}
            className="h-9 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSearching ? '...' : 'Check'}
          </button>
        </form>

        {/* Search Match Picker */}
        {searchResults.length > 0 && (
          <div className="rounded-xl bg-white/[0.06] border border-white/14 p-2 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-white/50 px-1">
              Select matching token
            </div>
            {searchResults.map((pool) => (
              <button
                key={pool.address}
                type="button"
                onClick={() => {
                  if (!pool.baseTokenAddress) return;
                  soundEngine.playUiClick();
                  setQuery(pool.baseTokenAddress);
                  void loadTokenCheck(pool.baseTokenAddress);
                }}
                className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white truncate">
                    {pool.baseTokenSymbol || pool.name}
                    {pool.baseTokenName ? (
                      <span className="ml-1 font-normal text-white/55">{pool.baseTokenName}</span>
                    ) : null}
                  </div>
                  <div className="text-[9.5px] font-mono text-white/45 truncate">
                    {pool.baseTokenAddress ? formatShortSolanaAddress(pool.baseTokenAddress) : pool.name}
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-[10.5px] font-semibold text-white">
                    {formatTokenPriceUsd(pool.priceUsd)}
                  </div>
                  <div className="text-[9.5px] text-white/50">
                    Depth {formatCompactUsd(pool.reserveUsd)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Quick Ecosystem Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
              Popular on Solana
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setDiscoveryTab('trending');
                }}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold cursor-pointer transition-colors ${
                  discoveryTab === 'trending'
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/35'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Trending
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setDiscoveryTab('new');
                }}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold cursor-pointer transition-colors ${
                  discoveryTab === 'new'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/35'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                New
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {SOLANA_POPULAR_TOKENS.filter((t) => t.symbol !== 'USDC').map((token) => {
              const active = selectedMint === token.mint;
              return (
                <button
                  key={token.mint}
                  type="button"
                  data-token-check-chip={token.symbol}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setQuery('');
                    void loadTokenCheck(token.mint);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-white/[0.07] hover:bg-white/[0.14] text-white/85 border-white/12'
                  }`}
                >
                  {token.symbol}
                </button>
              );
            })}
          </div>

          {discoveryPools.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {discoveryPools.map((pool) => {
                if (!pool.baseTokenAddress) return null;
                const active = selectedMint === pool.baseTokenAddress;
                const chg = pool.priceChange24h;
                const up = (chg ?? 0) >= 0;
                return (
                  <button
                    key={pool.address}
                    type="button"
                    onClick={() => {
                      if (!pool.baseTokenAddress) return;
                      soundEngine.playUiClick();
                      setQuery('');
                      void loadTokenCheck(pool.baseTokenAddress);
                    }}
                    className={`px-2 py-1 rounded-full text-[10px] font-semibold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-cyan-400/25 text-cyan-100 border-cyan-300/60'
                        : 'bg-white/[0.05] hover:bg-white/[0.12] text-white/80 border-white/10'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span>{pool.baseTokenSymbol || 'TOKEN'}</span>
                    {chg !== null && (
                      <span
                        className={`font-mono text-[9px] ${up ? 'text-emerald-300' : 'text-rose-300'}`}
                      >
                        {up ? '+' : ''}
                        {chg.toFixed(0)}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Loading / Error State */}
        {loadingCheck && (
          <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-6 flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" aria-hidden="true" />
            <div className="text-xs font-semibold text-white">Checking token safety...</div>
            <div className="text-[10.5px] text-white/55">
              Reading live depth, trading activity, and holder signals
            </div>
          </div>
        )}

        {!loadingCheck && errorText && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/35 p-3.5 text-xs text-rose-200 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Could not complete check</span>
            </div>
            <p className="text-[11px] text-rose-100/85 leading-relaxed">{errorText}</p>
          </div>
        )}

        {/* Safety Verdict Card */}
        {!loadingCheck && tokenCheck && safety && (
          <div
            data-token-check-verdict={safety.verdict}
            className="rounded-2xl bg-white/[0.05] border border-white/14 overflow-hidden space-y-0"
          >
            {/* Token Identity & Price */}
            <div className="p-3 border-b border-white/10 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {tokenCheck.imageUrl ? (
                  <img
                    src={tokenCheck.imageUrl}
                    alt={tokenCheck.symbol}
                    className="w-9 h-9 rounded-full object-cover border border-white/20 bg-slate-900 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-500/30 to-cyan-500/30 border border-white/20 flex items-center justify-center text-xs font-extrabold text-white shrink-0">
                    {tokenCheck.symbol.slice(0, 3)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-white truncate">
                      {tokenCheck.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold text-white/80 shrink-0">
                      {tokenCheck.symbol}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono text-white/50">
                    <span>{formatShortSolanaAddress(tokenCheck.address, 5, 5)}</span>
                    <button
                      type="button"
                      onClick={handleCopyMint}
                      aria-label="Copy token address"
                      className="text-white/55 hover:text-white cursor-pointer"
                    >
                      {copiedMint ? (
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                    <a
                      href={getSolscanTokenUrl(tokenCheck.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="View on Solscan"
                      title="View on Solscan"
                      className="text-white/55 hover:text-emerald-300"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="text-xs font-extrabold text-white">
                  {formatTokenPriceUsd(tokenCheck.priceUsd)}
                </div>
                {tokenCheck.priceChange24h !== null && (
                  <div
                    className={`text-[10.5px] font-bold ${
                      tokenCheck.priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tokenCheck.priceChange24h >= 0 ? '+' : ''}
                    {tokenCheck.priceChange24h.toFixed(1)}% (24h)
                  </div>
                )}
              </div>
            </div>

            {/* Plain-English Verdict Banner */}
            <div className={`p-3 border-b border-white/10 ${verdictStyle.bg} border-x-0`}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-tight ${verdictStyle.badge}`}
                >
                  {safety.verdict}
                </span>
                <span className={`text-xs font-mono font-bold tabular-nums ${verdictStyle.text}`}>
                  Score {safety.score}/100
                </span>
              </div>
              <p className="mt-2 text-[11px] text-white/90 leading-relaxed">{safety.summary}</p>
            </div>

            {/* 4 Quick-Glance Consumer Pills */}
            <div className="p-3 grid grid-cols-2 gap-1.5 border-b border-white/10">
              <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
                <div className="text-[9px] uppercase tracking-wider text-white/45">Market Depth</div>
                <div className="text-[10.5px] font-semibold text-white truncate mt-0.5">
                  {safety.pills.liquidity}
                </div>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
                <div className="text-[9px] uppercase tracking-wider text-white/45">Token Rules</div>
                <div className="text-[10.5px] font-semibold text-white truncate mt-0.5">
                  {safety.pills.safety}
                </div>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
                <div className="text-[9px] uppercase tracking-wider text-white/45">Holders</div>
                <div className="text-[10.5px] font-semibold text-white truncate mt-0.5">
                  {safety.pills.holders}
                </div>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
                <div className="text-[9px] uppercase tracking-wider text-white/45">24h Activity</div>
                <div className="text-[10.5px] font-semibold text-white truncate mt-0.5">
                  {safety.pills.activity}
                </div>
              </div>
            </div>

            {/* Plain-English Bullet Breakdown */}
            <div className="p-3 space-y-2 border-b border-white/10">
              {safety.bullets.map((bullet) => (
                <div key={bullet.id} className="flex items-start gap-2">
                  <BulletIcon level={bullet.level} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-white leading-tight">
                      {bullet.label}
                    </div>
                    <div className="text-[10px] text-white/65 leading-snug mt-0.5">
                      {bullet.detail}
                    </div>
                  </div>
                </div>
              ))}

              {/* Optional Pro Top Holders Breakdown */}
              {tokenCheck.topHoldersAvailable && tokenCheck.topHolders.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowTopHolders((prev) => !prev)}
                    className="text-[10.5px] font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    {showTopHolders
                      ? 'Hide largest wallets'
                      : `View top ${Math.min(5, tokenCheck.topHolders.length)} largest wallets`}
                  </button>
                  {showTopHolders && (
                    <div className="mt-1.5 space-y-1 rounded-xl bg-black/25 border border-white/10 p-2">
                      {tokenCheck.topHolders.slice(0, 5).map((holder) => (
                        <div
                          key={`${holder.rank}-${holder.address}`}
                          className="flex items-center justify-between text-[10px] font-mono tabular-nums"
                        >
                          <span className="text-white/75 truncate">
                            #{holder.rank} {holder.label || formatShortSolanaAddress(holder.address)}
                          </span>
                          <span className="text-emerald-300 font-semibold shrink-0 ml-2">
                            {holder.percentage !== null ? `${holder.percentage.toFixed(1)}%` : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <div className="p-3 space-y-2">
              <button
                type="button"
                data-token-check-open-dex="true"
                onClick={handleOpenInDex}
                className="w-full py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-[0.99]"
              >
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open {tokenCheck.symbol} in DEX</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {tokenCheck.stale && (
                <div className="text-[9.5px] text-amber-200/80 text-center">
                  Showing recent cached snapshot while live rate limits cool down.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Persistent On-Chain Attribution Footer */}
      <div className="shrink-0 px-3.5 py-2 border-t border-white/10 bg-black/25 flex items-center justify-between gap-2">
        <span className="text-[9.5px] text-white/50 truncate">Solana On-Chain Check</span>
        <CoinGeckoAttributionBadge variant="onchain" compact />
      </div>
    </div>
  );
};

export default TokenCheckPhoneApp;
