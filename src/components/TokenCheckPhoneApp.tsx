import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  SOLANA_POPULAR_TOKENS,
  fetchSolanaNewPools,
  fetchSolanaTokenCheck,
  fetchSolanaTrendingPools,
  filterSafeTrendingPools,
  isValidSolanaMintAddress,
  searchSolanaPools,
  type CoinGeckoFullTokenCheck,
  type CoinGeckoPoolSummary,
} from '../lib/coingecko';
import {
  evaluateFullTokenCheckSafety,
  formatCompactUsd,
  type ScreenerDecision,
  type TokenSafetyBullet,
} from '../lib/tokenSafetyScore';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import {
  SOLANA_KNOWN_MINTS,
  SOLANA_XSTOCKS_TOKENS,
  formatShortSolanaAddress,
  getSolscanTokenUrl,
  getVerifiedXStockMeta,
} from '../lib/solanaConfig';
import { TokenLogo } from './TokenLogo';

export interface TokenCheckPhoneAppProps {
  initialMint?: string | null;
  onOpenInDex?: (mintAddress: string, poolAddress?: string | null) => void;
  onClose?: () => void;
}

type PocketDiscoveryMode = 'xstocks' | 'crypto' | 'trending' | 'new';

function formatTokenPriceUsd(price: number | null): string {
  if (price === null || !Number.isFinite(price)) return 'N/A';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toExponential(2)}`;
}

function BulletIcon({ level }: { level: TokenSafetyBullet['level'] }) {
  if (level === 'good') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-[#5cce14] shrink-0" aria-hidden="true" />;
  }
  if (level === 'danger') {
    return <ShieldAlert className="w-3.5 h-3.5 text-[#f0616d] shrink-0" aria-hidden="true" />;
  }
  if (level === 'caution') {
    return <AlertTriangle className="w-3.5 h-3.5 text-[#f5b13d] shrink-0" aria-hidden="true" />;
  }
  return <Info className="w-3.5 h-3.5 text-[#66b8ff] shrink-0" aria-hidden="true" />;
}

function decisionBadgeClass(decision: ScreenerDecision): string {
  if (decision === 'BUY') {
    return 'bg-[#4bcc00]/18 text-[#5cce14] border-[#5cce14]/40';
  }
  if (decision === 'WATCH') {
    return 'bg-[#f5b13d]/18 text-[#f5b13d] border-[#f5b13d]/40';
  }
  return 'bg-[#f0616d]/18 text-[#f0616d] border-[#f0616d]/40';
}

function scoreBarFillClass(score: number): string {
  if (score >= 72) return 'bg-[#5cce14]';
  if (score >= 48) return 'bg-[#f5b13d]';
  return 'bg-[#f0616d]';
}

export const TokenCheckPhoneApp: React.FC<TokenCheckPhoneAppProps> = ({
  initialMint,
  onOpenInDex,
}) => {
  const [query, setQuery] = useState<string>(initialMint || '');
  const [selectedMint, setSelectedMint] = useState<string>(
    initialMint && isValidSolanaMintAddress(initialMint)
      ? initialMint
      : SOLANA_XSTOCKS_TOKENS[0].mint,
  );
  const [selectedPoolOverride, setSelectedPoolOverride] = useState<string | null>(
    initialMint ? null : SOLANA_XSTOCKS_TOKENS[0].poolAddress,
  );
  const [discoveryMode, setDiscoveryMode] = useState<PocketDiscoveryMode>('xstocks');
  const [trendingPools, setTrendingPools] = useState<CoinGeckoPoolSummary[]>([]);
  const [newPools, setNewPools] = useState<CoinGeckoPoolSummary[]>([]);
  const [searchResults, setSearchResults] = useState<CoinGeckoPoolSummary[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [tokenCheck, setTokenCheck] = useState<CoinGeckoFullTokenCheck | null>(null);
  const [loadingCheck, setLoadingCheck] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedMint, setCopiedMint] = useState<boolean>(false);
  const [detailsExpanded, setDetailsExpanded] = useState<boolean>(false);

  const loadTokenCheck = useCallback(async (mint: string, poolOverride?: string | null) => {
    const clean = mint.trim();
    if (!isValidSolanaMintAddress(clean)) {
      setErrorText('Enter a valid Solana mint or symbol.');
      return;
    }
    const verifiedXStock = getVerifiedXStockMeta(clean);
    setSelectedMint(clean);
    setSelectedPoolOverride(poolOverride ?? verifiedXStock?.poolAddress ?? null);
    setSearchResults([]);
    setLoadingCheck(true);
    setErrorText(null);
    setDetailsExpanded(false);

    try {
      const result = await fetchSolanaTokenCheck(clean);
      setTokenCheck(result);
    } catch (err) {
      setTokenCheck(null);
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Check unavailable right now. Please retry.',
      );
    } finally {
      setLoadingCheck(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSolanaTrendingPools()
      .then((pools) => {
        if (!cancelled) setTrendingPools(filterSafeTrendingPools(pools).slice(0, 8));
      })
      .catch(() => {
        // Keep presets available
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (discoveryMode !== 'new' || newPools.length > 0) return;
    let cancelled = false;
    fetchSolanaNewPools()
      .then((pools) => {
        if (!cancelled) setNewPools(filterSafeTrendingPools(pools).slice(0, 8));
      })
      .catch(() => {
        // Silent fallback
      });
    return () => {
      cancelled = true;
    };
  }, [discoveryMode, newPools.length]);

  useEffect(() => {
    void loadTokenCheck(selectedMint, selectedPoolOverride);
  }, [loadTokenCheck, selectedMint, selectedPoolOverride]);

  useEffect(() => {
    if (initialMint && isValidSolanaMintAddress(initialMint)) {
      setQuery(initialMint);
      setSelectedMint(initialMint);
      setSelectedPoolOverride(getVerifiedXStockMeta(initialMint)?.poolAddress ?? null);
    }
  }, [initialMint]);

  const activeXStock = useMemo(() => getVerifiedXStockMeta(selectedMint), [selectedMint]);

  const safety = useMemo(
    () => (tokenCheck ? evaluateFullTokenCheckSafety(tokenCheck) : null),
    [tokenCheck],
  );

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    const normalizedQuery = trimmed.toLowerCase();
    soundEngine.playUiClick();

    if (isValidSolanaMintAddress(trimmed)) {
      void loadTokenCheck(trimmed);
      return;
    }

    const matchedXStock = SOLANA_XSTOCKS_TOKENS.find(
      (s) =>
        s.symbol.toLowerCase() === normalizedQuery ||
        s.name.toLowerCase().includes(normalizedQuery),
    );
    if (matchedXStock) {
      void loadTokenCheck(matchedXStock.mint, matchedXStock.poolAddress);
      return;
    }

    setIsSearching(true);
    setErrorText(null);
    try {
      const matches = await searchSolanaPools(trimmed);
      const validMatches = matches.filter((p) => p.baseTokenAddress);
      if (validMatches.length === 0) {
        setSearchResults([]);
        setErrorText(`No Solana tokens matched "${trimmed}".`);
      } else if (validMatches.length === 1 && validMatches[0].baseTokenAddress) {
        void loadTokenCheck(validMatches[0].baseTokenAddress, validMatches[0].address);
      } else {
        setSearchResults(validMatches.slice(0, 5));
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Search unavailable.');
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

  const openFullDex = (mint?: string, pool?: string | null) => {
    soundEngine.playUiClick();
    const targetMint = mint || tokenCheck?.address || selectedMint || SOLANA_KNOWN_MINTS.WSOL;
    const targetPool =
      pool ?? selectedPoolOverride ?? tokenCheck?.topPoolAddress ?? null;
    if (onOpenInDex) {
      onOpenInDex(targetMint, targetPool);
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('cerria-open-dex-token', {
          detail: {
            mint: targetMint,
            pool: targetPool,
            symbol: tokenCheck?.symbol,
          },
        }),
      );
    }
  };

  const poolList = discoveryMode === 'trending' ? trendingPools : newPools;
  const activeSymbol = tokenCheck?.symbol || activeXStock?.symbol || 'SOL';

  return (
    <div
      data-token-check-app="true"
      className="flex-1 min-h-0 flex flex-col bg-[#0d1217] text-[#dfe5ec] overflow-hidden"
    >
      {/* Compact Pocket Header */}
      <div className="shrink-0 px-3 py-2 border-b border-white/[0.09] bg-[#13191f] flex items-center justify-between gap-2">
        <a
          href={
            selectedPoolOverride ?? tokenCheck?.topPoolAddress
              ? `https://www.geckoterminal.com/solana/pools/${selectedPoolOverride ?? tokenCheck?.topPoolAddress}?utm_source=cerria&utm_medium=referral`
              : 'https://www.geckoterminal.com/solana/pools?utm_source=cerria&utm_medium=referral'
          }
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => soundEngine.playUiClick()}
          title="Open CoinGecko GeckoTerminal (Solana)"
          className="flex items-center gap-2 min-w-0 group cursor-pointer no-underline"
        >
          <span className="w-6 h-6 rounded-md bg-[#8dc63f]/15 border border-[#8dc63f]/40 flex items-center justify-center shrink-0">
            <img
              src="/assets/branding/coingecko-logo.svg"
              alt="CoinGecko"
              width={15}
              height={15}
              className="w-3.5 h-3.5 rounded-full"
            />
          </span>
          <span className="text-xs font-bold text-[#dfe5ec] group-hover:text-[#5cce14] transition-colors truncate">
            Cerria × CoinGecko
          </span>
        </a>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            void loadTokenCheck(selectedMint, selectedPoolOverride);
          }}
          disabled={loadingCheck}
          aria-label="Refresh screener"
          className="w-7 h-7 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] flex items-center justify-center text-[#becbda] hover:text-white cursor-pointer disabled:opacity-50 transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCheck ? 'animate-spin text-[#5cce14]' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Compact Pocket Screener Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2.5">
        {/* Search Input */}
        <form onSubmit={handleSubmitSearch} className="flex items-center gap-1.5">
          <div className="h-8 flex-1 min-w-0 px-2.5 rounded-lg bg-[#0a0e12] border border-white/[0.12] focus-within:border-[#5cce14] flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[#8796a6] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Mint or symbol (TSLAx, SOL...)"
              aria-label="Solana token address or symbol"
              data-token-check-input="true"
              className="flex-1 min-w-0 h-full bg-transparent text-[11px] text-[#dfe5ec] placeholder:text-[#5b6876] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || loadingCheck}
            className="h-8 px-2.5 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#dfe5ec] font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSearching ? '...' : 'Go'}
          </button>
        </form>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <div className="rounded-xl bg-[#13191f] border border-white/[0.12] p-1.5 space-y-0.5">
            {searchResults.map((pool) => (
              <button
                key={pool.address}
                type="button"
                onClick={() => {
                  if (!pool.baseTokenAddress) return;
                  soundEngine.playUiClick();
                  setQuery('');
                  void loadTokenCheck(pool.baseTokenAddress, pool.address);
                }}
                className="w-full px-2 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TokenLogo
                    symbol={pool.baseTokenSymbol || pool.name}
                    mint={pool.baseTokenAddress}
                    imageUrl={pool.baseTokenImageUrl}
                    size={24}
                    ringColor="#13191f"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#dfe5ec] truncate">
                      {pool.baseTokenSymbol || pool.name}
                    </div>
                    <div className="text-[9.5px] font-mono text-[#8796a6]">
                      Liq {formatCompactUsd(pool.reserveUsd)}
                    </div>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono font-semibold text-[#dfe5ec] tabular-nums shrink-0">
                  {formatTokenPriceUsd(pool.priceUsd)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Segmented Category Tabs + Single-Row Horizontal Token Logo Strip */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#13191f] border border-white/[0.08]">
            {(
              [
                { id: 'xstocks', label: 'xStocks' },
                { id: 'crypto', label: 'Crypto' },
                { id: 'trending', label: 'Hot' },
                { id: 'new', label: 'New' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setDiscoveryMode(tab.id);
                }}
                className={`py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                  discoveryMode === tab.id
                    ? 'bg-[#19212a] text-[#dfe5ec]'
                    : 'text-[#8796a6] hover:text-[#dfe5ec]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Horizontal Scrollable Logo Strip (compact single row so card stays above the fold) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {discoveryMode === 'xstocks' &&
              SOLANA_XSTOCKS_TOKENS.map((stock) => {
                const active = selectedMint === stock.mint;
                return (
                  <button
                    key={stock.mint}
                    type="button"
                    data-token-check-chip={stock.symbol}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setQuery('');
                      void loadTokenCheck(stock.mint, stock.poolAddress);
                    }}
                    className={`h-9 px-2 rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#13191f] border-[#5cce14]/60 text-[#dfe5ec]'
                        : 'bg-[#0a0e12] hover:bg-[#13191f] border-white/[0.09] text-[#becbda]'
                    }`}
                  >
                    <TokenLogo
                      symbol={stock.symbol}
                      mint={stock.mint}
                      imageUrl={stock.logoUrl}
                      size={22}
                      showSolanaVenn
                      ringColor={active ? '#13191f' : '#0a0e12'}
                    />
                    <span className="text-[11px] font-bold">{stock.symbol}</span>
                  </button>
                );
              })}

            {discoveryMode === 'crypto' &&
              SOLANA_POPULAR_TOKENS.filter((t) => t.symbol !== 'USDC').map((token) => {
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
                    className={`h-9 px-2 rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#13191f] border-[#5cce14]/60 text-[#dfe5ec]'
                        : 'bg-[#0a0e12] hover:bg-[#13191f] border-white/[0.09] text-[#becbda]'
                    }`}
                  >
                    <TokenLogo
                      symbol={token.symbol}
                      mint={token.mint}
                      size={20}
                      showSolanaVenn={false}
                    />
                    <span className="text-[11px] font-bold">{token.symbol}</span>
                  </button>
                );
              })}

            {(discoveryMode === 'trending' || discoveryMode === 'new') &&
              (poolList.length === 0 ? (
                <span className="text-[10px] text-[#8796a6] py-2 px-1">Loading pools...</span>
              ) : (
                poolList.map((pool) => {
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
                        void loadTokenCheck(pool.baseTokenAddress, pool.address);
                      }}
                      className={`h-9 px-2 rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#13191f] border-[#5cce14]/60 text-[#dfe5ec]'
                          : 'bg-[#0a0e12] hover:bg-[#13191f] border-white/[0.09] text-[#becbda]'
                      }`}
                    >
                      <TokenLogo
                        symbol={pool.baseTokenSymbol || 'TOKEN'}
                        mint={pool.baseTokenAddress}
                        imageUrl={pool.baseTokenImageUrl}
                        size={20}
                        showSolanaVenn={false}
                      />
                      <span className="text-[11px] font-semibold">
                        {pool.baseTokenSymbol || 'TOKEN'}
                      </span>
                      {chg !== null && (
                        <span
                          className={`font-mono text-[9.5px] ${
                            up ? 'text-[#5cce14]' : 'text-[#f0616d]'
                          }`}
                        >
                          {up ? '+' : ''}
                          {chg.toFixed(0)}%
                        </span>
                      )}
                    </button>
                  );
                })
              ))}
          </div>
        </div>

        {/* Loading / Error State */}
        {loadingCheck && (
          <div className="rounded-xl bg-[#13191f] border border-white/[0.09] py-8 px-4 flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="w-5 h-5 text-[#5cce14] animate-spin" aria-hidden="true" />
            <div className="text-xs font-semibold text-[#dfe5ec]">Screening token...</div>
          </div>
        )}

        {!loadingCheck && errorText && (
          <div className="rounded-xl bg-[#f0616d]/12 border border-[#f0616d]/35 p-3 text-[11px] text-[#f0616d] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorText}</span>
          </div>
        )}

        {/* Scannable Pocket Screener Card (Zero walls of text!) */}
        {!loadingCheck && tokenCheck && safety && (
          <div
            data-token-check-verdict={safety.verdict}
            className="rounded-xl bg-[#13191f] border border-white/[0.09] overflow-hidden"
          >
            {/* 1. Token Identity + Live Price */}
            <div className="p-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <TokenLogo
                  symbol={tokenCheck.symbol}
                  mint={tokenCheck.address}
                  imageUrl={tokenCheck.imageUrl ?? activeXStock?.logoUrl}
                  size={36}
                  showSolanaVenn={Boolean(activeXStock)}
                  ringColor="#13191f"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#dfe5ec] truncate">
                      {tokenCheck.symbol}
                    </span>
                    {activeXStock && (
                      <span className="text-[9.5px] font-mono font-semibold text-[#d8b8ff]">
                        Stock
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#8796a6] truncate">
                    {activeXStock ? activeXStock.referenceAsset : tokenCheck.name}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-xs font-bold text-[#dfe5ec]">
                  {formatTokenPriceUsd(tokenCheck.priceUsd)}
                </div>
                {tokenCheck.priceChange24h !== null && (
                  <div
                    className={`text-[10px] font-semibold ${
                      tokenCheck.priceChange24h >= 0 ? 'text-[#5cce14]' : 'text-[#f0616d]'
                    }`}
                  >
                    {tokenCheck.priceChange24h >= 0 ? '+' : ''}
                    {tokenCheck.priceChange24h.toFixed(1)}%
                  </div>
                )}
              </div>
            </div>

            {/* 2. Trading Screener 1-Line Decision Strip (BUY / WATCH / AVOID + Score) */}
            <div className="px-3 py-2.5 border-b border-white/[0.08] bg-[#0a0e12]/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold tracking-wide shrink-0 ${decisionBadgeClass(
                    safety.decision,
                  )}`}
                >
                  {safety.decision}
                </span>
                <span className="text-[10.5px] text-[#becbda] truncate">
                  {safety.headline}
                </span>
              </div>
              <span className="text-xs font-mono font-bold tabular-nums text-[#dfe5ec] shrink-0">
                {safety.score}
                <span className="text-[9.5px] text-[#8796a6] font-normal">/100</span>
              </span>
            </div>

            {/* 3. Single-Row 4-Metric Strip (ultra-concise tabular figures) */}
            <div className="grid grid-cols-4 divide-x divide-white/[0.07] border-b border-white/[0.08] text-center tabular-nums">
              <div className="py-2 px-1">
                <div className="text-[9px] text-[#8796a6]">Liq</div>
                <div className="text-[10.5px] font-mono font-semibold text-[#dfe5ec] truncate mt-0.5">
                  {safety.compact.liquidity}
                </div>
              </div>
              <div className="py-2 px-1">
                <div className="text-[9px] text-[#8796a6]">24h Vol</div>
                <div className="text-[10.5px] font-mono font-semibold text-[#dfe5ec] truncate mt-0.5">
                  {safety.compact.volume24h}
                </div>
              </div>
              <div className="py-2 px-1">
                <div className="text-[9px] text-[#8796a6]">Top 10</div>
                <div className="text-[10.5px] font-mono font-semibold text-[#dfe5ec] truncate mt-0.5">
                  {safety.compact.top10}
                </div>
              </div>
              <div className="py-2 px-1">
                <div className="text-[9px] text-[#8796a6]">Rules</div>
                <div className="text-[10.5px] font-semibold text-[#dfe5ec] truncate mt-0.5">
                  {safety.compact.rules}
                </div>
              </div>
            </div>

            {/* 4. Trading Screener 4-Part Visual Score Bars (2x2 compact grid) */}
            <div className="p-3 grid grid-cols-2 gap-x-3 gap-y-2 border-b border-white/[0.08]">
              {(
                [
                  { label: 'Safety', value: safety.parts.safety },
                  { label: 'Liquidity', value: safety.parts.liquidity },
                  { label: 'Momentum', value: safety.parts.momentum },
                  { label: 'Holders', value: safety.parts.holders },
                ] as const
              ).map((metric) => (
                <div key={metric.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#8796a6]">{metric.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#dfe5ec]">
                      {metric.value}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${scoreBarFillClass(
                        metric.value,
                      )}`}
                      style={{ width: `${metric.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 5. Collapsible Check Details (Hidden by default to keep phone clean!) */}
            <div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setDetailsExpanded((prev) => !prev);
                }}
                className="w-full px-3 py-2 flex items-center justify-between text-[10.5px] font-semibold text-[#8796a6] hover:text-[#dfe5ec] hover:bg-white/[0.03] cursor-pointer transition-colors"
              >
                <span>
                  {detailsExpanded ? 'Hide check log' : `Decision log (${safety.bullets.length})`}
                </span>
                {detailsExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              {detailsExpanded && (
                <div className="px-3 pb-3 pt-1 space-y-2 border-t border-white/[0.07] bg-[#0a0e12]/50">
                  <div className="space-y-1.5">
                    {safety.bullets.map((bullet) => (
                      <div key={bullet.id} className="flex items-center gap-2 text-[10.5px]">
                        <BulletIcon level={bullet.level} />
                        <span className="text-[#dfe5ec] truncate">{bullet.label}</span>
                      </div>
                    ))}
                  </div>

                  {/* Contract quick links */}
                  <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[10px] font-mono text-[#8796a6]">
                    <span>{formatShortSolanaAddress(tokenCheck.address, 5, 5)}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyMint}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        {copiedMint ? (
                          <Check className="w-3 h-3 text-[#5cce14]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedMint ? 'Copied' : 'Copy'}</span>
                      </button>
                      <a
                        href={getSolscanTokenUrl(tokenCheck.address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-[#5cce14]"
                      >
                        <span>Solscan</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pinned Thumb-Zone Primary Action */}
      <div className="shrink-0 p-3 border-t border-white/[0.09] bg-[#0a0e12] space-y-2">
        <button
          type="button"
          data-token-check-open-dex="true"
          onClick={() =>
            openFullDex(
              tokenCheck?.address || selectedMint,
              selectedPoolOverride ?? tokenCheck?.topPoolAddress,
            )
          }
          className="w-full h-10 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-[0.99]"
        >
          <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Chart &amp; Swap {activeSymbol} on Jupiter</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <div className="flex justify-center">
          <CoinGeckoAttributionBadge variant="onchain" compact />
        </div>
      </div>
    </div>
  );
};

export default TokenCheckPhoneApp;
