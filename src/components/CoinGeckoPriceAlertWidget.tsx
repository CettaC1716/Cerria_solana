import React, { useEffect, useMemo, useState } from 'react';
import { fetchSolanaEcosystemMarkets, type CoinGeckoMarketToken } from '../lib/coingecko';
import { soundEngine } from '../game/audio';

export const ALERT_WATCHLIST_IDS = [
  'solana',
  'jupiter-exchange-solana',
  'bonk',
  'dogwifcoin',
  'jito-governance-token',
  'raydium',
  'ethereum',
  'bitcoin',
] as const;

const FALLBACK_TOKENS: CoinGeckoMarketToken[] = [
  { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'jupiter-exchange-solana', symbol: 'jup', name: 'Jupiter', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'bonk', symbol: 'bonk', name: 'Bonk', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'dogwifcoin', symbol: 'wif', name: 'dogwifhat', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'jito-governance-token', symbol: 'jto', name: 'Jito', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'raydium', symbol: 'ray', name: 'Raydium', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'ethereum', symbol: 'eth', name: 'Ethereum', current_price: 0, price_change_percentage_24h: 0 },
  { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', current_price: 0, price_change_percentage_24h: 0 },
];

function formatAlertUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return 'Loading...';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  return `$${price.toFixed(6)}`;
}

function classifyPriceAlert(change24h: number | null | undefined): {
  tag: string;
  severity: 'surge' | 'dip' | 'watch';
} {
  const chg = typeof change24h === 'number' && Number.isFinite(change24h) ? change24h : 0;
  if (chg >= 3) return { tag: 'SURGE', severity: 'surge' };
  if (chg <= -3) return { tag: 'DIP', severity: 'dip' };
  if (Math.abs(chg) >= 1) return { tag: 'MOVER', severity: 'watch' };
  return { tag: 'ALERT', severity: 'watch' };
}

function buildRotatingAlertOrder(tokens: CoinGeckoMarketToken[]): CoinGeckoMarketToken[] {
  const filtered = tokens.filter(
    (t) => t.id !== 'usd-coin' && t.symbol.toLowerCase() !== 'usdc',
  );
  if (filtered.length === 0) return FALLBACK_TOKENS;

  const orderWeight = new Map<string, number>(
    ALERT_WATCHLIST_IDS.map((id, idx) => [id, idx]),
  );
  return [...filtered].sort((a, b) => {
    const aAlert = Math.abs(a.price_change_percentage_24h ?? 0) >= 3 ? 0 : 1;
    const bAlert = Math.abs(b.price_change_percentage_24h ?? 0) >= 3 ? 0 : 1;
    if (aAlert !== bAlert) return aAlert - bAlert;
    const wa = orderWeight.get(a.id) ?? 99;
    const wb = orderWeight.get(b.id) ?? 99;
    return wa - wb;
  });
}

const CompactAlertSparkline: React.FC<{ prices?: number[]; up: boolean }> = ({ prices, up }) => {
  if (!prices || prices.length < 2) {
    return (
      <div className="h-3.5 w-full flex items-center">
        <div className="h-[1.5px] w-full rounded-full bg-slate-200" />
      </div>
    );
  }
  const step = Math.max(1, Math.floor(prices.length / 20));
  const sampled: number[] = [];
  for (let i = 0; i < prices.length; i += step) {
    sampled.push(prices[i]);
  }
  if (sampled[sampled.length - 1] !== prices[prices.length - 1]) {
    sampled.push(prices[prices.length - 1]);
  }
  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const span = Math.max(1e-9, max - min);
  const w = 112;
  const h = 16;
  const pts = sampled
    .map((p, idx) => {
      const x = (idx / Math.max(1, sampled.length - 1)) * w;
      const y = 2 + ((max - p) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-3.5 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={up ? '#10b981' : '#f43f5e'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

export interface RotatingCoinGeckoPriceAlertCardProps {
  seedTokens?: CoinGeckoMarketToken[];
}

export const RotatingCoinGeckoPriceAlertCard: React.FC<RotatingCoinGeckoPriceAlertCardProps> = ({
  seedTokens = [],
}) => {
  const [alertTokens, setAlertTokens] = useState<CoinGeckoMarketToken[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchSolanaEcosystemMarkets([...ALERT_WATCHLIST_IDS])
      .then((rows) => {
        if (!cancelled && rows.length > 0) {
          setAlertTokens(rows);
        }
      })
      .catch(() => {
        // Fallback smoothly to seedTokens if rate-limited
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const orderedTokens = useMemo(() => {
    const source = alertTokens.length > 0 ? alertTokens : seedTokens;
    return buildRotatingAlertOrder(source);
  }, [alertTokens, seedTokens]);

  useEffect(() => {
    if (orderedTokens.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % orderedTokens.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [orderedTokens.length, isPaused]);

  const safeIndex = activeIndex % Math.max(1, orderedTokens.length);
  const current = orderedTokens[safeIndex] ?? FALLBACK_TOKENS[0];
  const chg = current.price_change_percentage_24h ?? 0;
  const up = chg >= 0;
  const alertMeta = classifyPriceAlert(chg);
  const hasLivePrice = Number.isFinite(current.current_price) && current.current_price > 0;

  const headerGradient =
    alertMeta.severity === 'dip'
      ? 'from-rose-500 to-orange-500'
      : alertMeta.severity === 'surge'
        ? 'from-emerald-500 to-lime-500'
        : 'from-emerald-500 to-teal-500';

  return (
    <button
      type="button"
      data-smartphone-price-alert-card="true"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onClick={() => {
        soundEngine.playUiClick();
        setActiveIndex((prev) => (prev + 1) % Math.max(1, orderedTokens.length));
      }}
      className="group rounded-2xl bg-white/95 hover:bg-white text-slate-900 overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.22)] text-left flex flex-col cursor-pointer transition-transform active:scale-[0.98]"
      title="CoinGecko Price Alert Widget — Tap to cycle next token"
    >
      <div
        className={`px-2.5 py-1.5 bg-gradient-to-r ${headerGradient} text-white text-[10px] font-semibold flex items-center justify-between gap-1`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <img
            src="/assets/branding/coingecko-logo.svg"
            alt="CoinGecko"
            width={14}
            height={14}
            className="w-3.5 h-3.5 rounded-full shrink-0 bg-white/95 p-[1px] shadow-xs"
          />
          <span className="truncate">Price Alert</span>
        </span>
        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[9px] font-bold shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
          {hasLivePrice ? `${up ? '+' : ''}${chg.toFixed(1)}%` : alertMeta.tag}
        </span>
      </div>

      <div
        key={current.id}
        className="p-2.5 flex-1 flex flex-col justify-between min-h-[72px]"
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {current.image ? (
              <img
                src={current.image}
                alt={current.symbol.toUpperCase()}
                className="w-4 h-4 rounded-full shrink-0 bg-slate-100"
              />
            ) : (
              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[8px] font-bold flex items-center justify-center shrink-0">
                {current.symbol.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="text-[11.5px] font-bold uppercase text-slate-900 truncate">
              {current.symbol}
            </span>
            <span
              className={`px-1 py-0.5 rounded text-[8px] font-bold uppercase leading-none shrink-0 ${
                alertMeta.severity === 'dip'
                  ? 'bg-rose-100 text-rose-700'
                  : alertMeta.severity === 'surge'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {alertMeta.tag}
            </span>
          </div>
          <span className="text-[8.5px] font-mono tabular-nums text-slate-400 shrink-0">
            {safeIndex + 1}/{orderedTokens.length}
          </span>
        </div>

        <div className="text-[12px] font-mono font-bold tabular-nums text-slate-900 leading-tight mt-0.5">
          {formatAlertUsdPrice(current.current_price)}
        </div>

        <div className="mt-0.5 space-y-0.5">
          <CompactAlertSparkline prices={current.sparkline_in_7d?.price} up={up} />
          <div className="flex items-center justify-between text-[8.5px] text-slate-500">
            <a
              href="https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="truncate font-medium hover:text-emerald-700 hover:underline"
            >
              CoinGecko · {current.name}
            </a>
            <span className="font-semibold text-emerald-600 shrink-0">Next ↻</span>
          </div>
        </div>
      </div>
    </button>
  );
};
