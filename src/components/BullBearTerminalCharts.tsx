import React, { useEffect, useId, useState } from 'react';
import { BarChart3, ExternalLink, Flag, LineChart } from 'lucide-react';
import type { CoinGeckoOhlcvCandle } from '../lib/coingecko';

export const BullSilhouetteIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  const maskId = `bull-cut-${uid}`;
  return (
    <svg viewBox="0 0 48 34" fill="currentColor" className={className} aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="48" height="34" fill="white" />
          {/* Curved neck/shoulder muscle highlight */}
          <path
            d="M15.5 11.5 C18.5 14.5 19.5 18 17.5 22.5"
            fill="none"
            stroke="black"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          {/* Raised front knee overlap crease */}
          <path
            d="M14.5 19 L11.8 22.2 L14.8 24.5"
            fill="none"
            stroke="black"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Rear thigh highlight */}
          <path
            d="M35.5 15 C37.2 17.8 38.2 21 37.8 23.5"
            fill="none"
            stroke="black"
            strokeWidth="1.05"
            strokeLinecap="round"
          />
          {/* Eye */}
          <circle cx="9.2" cy="13" r="0.9" fill="black" />
          {/* Hoof stripes */}
          <line x1="17.8" y1="28.2" x2="21" y2="28.2" stroke="black" strokeWidth="1" />
          <line x1="39.5" y1="28.2" x2="43.2" y2="28.2" stroke="black" strokeWidth="1" />
        </mask>
      </defs>
      <path
        mask={`url(#${maskId})`}
        d="M9.8 10.2 C7.8 8.6 6.2 6.6 6.3 4.2 C7.6 5.9 9.2 7.2 11.2 7.8 C11.1 6.4 11.4 5.1 12.1 4.1 C12.7 5.7 13.7 7.1 15.1 8.1 C19.5 6.8 24.8 7.5 29.8 9.2 C33.5 9.8 36.2 9.8 38.6 10.4 C41.6 10.6 44.3 12.5 44.6 16.8 C44.7 18.2 44.2 19.3 43.4 19.9 C43.4 18.1 43.2 16 41.9 14.3 C41.1 13.2 39.8 12.6 38.7 12.7 C39.5 15.1 39.9 17.8 40.5 20.6 L42.9 28.8 C43.2 29.7 42.6 30.4 41.6 30.4 L39.2 30.4 C38.5 30.4 38 29.9 37.8 29.2 L35.8 22.4 L32.2 21.8 L30.8 28.7 C30.6 29.4 30 29.9 29.3 29.9 L27.3 29.9 C26.4 29.9 25.9 29.1 26.2 28.2 L28.4 20.8 C25.2 20.5 22.1 20.4 19.5 20.6 L21.4 28.9 C21.6 29.7 21 30.4 20 30.4 L17.8 30.4 C17.1 30.4 16.6 29.8 16.5 29.1 L15.4 22.6 L14.4 25.4 C14.1 26.1 13.3 26.5 12.6 26.3 L10.7 25.6 C10.1 25.4 9.8 24.7 10.2 24 L11.8 21.6 L10.2 19.9 C11.4 19.2 12.6 18.4 13.4 17.5 C10.2 17.2 7 16.6 4.8 15.8 C3.9 15.4 3.7 14.4 4.3 13.6 C5.8 11.7 7.6 10.5 9.8 10.2 Z"
      />
    </svg>
  );
};

export const BearSilhouetteIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  const maskId = `bear-cut-${uid}`;
  return (
    <svg viewBox="0 0 48 34" fill="currentColor" className={className} aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="48" height="34" fill="white" />
          {/* Rounded bear ear outline */}
          <path
            d="M32.4 8.2 C33.1 6.7 35.1 6.7 35.7 8.4"
            fill="none"
            stroke="black"
            strokeWidth="1.05"
            strokeLinecap="round"
          />
          {/* Heavy front shoulder contour */}
          <path
            d="M30.5 11.8 C33 14.5 33.8 18.2 32.8 22.8"
            fill="none"
            stroke="black"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          {/* Back thigh muscle curve */}
          <path
            d="M11 14.5 C12.4 17.6 12.8 21.2 12.4 24"
            fill="none"
            stroke="black"
            strokeWidth="1.05"
            strokeLinecap="round"
          />
          {/* Eye */}
          <circle cx="38.8" cy="12" r="0.9" fill="black" />
        </mask>
      </defs>
      <path
        mask={`url(#${maskId})`}
        d="M5.4 11.2 C7.8 8.3 12.2 7.3 17.4 8.2 C21.2 8.7 23.6 7.1 27.6 7.3 C30.2 7.4 32.1 8.4 33.2 9.4 C33 7.7 34.1 6.3 35.5 6.4 C36.8 6.5 37.7 7.9 37.2 9.6 C39.5 10.6 41.6 12.1 43.8 13.7 C44.5 14.2 44.5 15.1 43.7 15.6 L41.2 16.4 L42.9 17.5 C43.4 17.9 43.1 18.7 42.4 18.8 C40.5 19.1 38.4 18.9 36.7 18.4 C37.2 21.2 38 25.1 38.9 28.8 C39.1 29.7 38.5 30.4 37.6 30.4 L35.1 30.4 C34.3 30.4 33.7 29.8 33.5 29 L31.9 21.7 L29.4 21.9 L29.9 28.9 C30 29.7 29.4 30.4 28.5 30.4 L26.3 30.4 C25.6 30.4 25 29.8 24.9 29 L24.5 22.1 C21.4 22.4 18.5 22.1 16.1 21.4 L16.7 28.9 C16.8 29.7 16.2 30.4 15.3 30.4 L13.1 30.4 C12.4 30.4 11.8 29.8 11.7 29 L11.2 21.6 L9.9 28.9 C9.8 29.7 9.1 30.4 8.3 30.4 L5.7 30.4 C4.8 30.4 4.2 29.6 4.4 28.7 L5.3 22.2 C3.8 19.6 3.5 14.2 5.4 11.2 Z"
      />
    </svg>
  );
};

export const SegmentedCountdownRing: React.FC<{
  secondsLeft: number;
  totalSeconds: number;
  roundPhase: 'ready' | 'confirming_tx' | 'counting' | 'settling' | 'settled';
  directionTone: 'bull' | 'bear' | 'neutral';
}> = ({ secondsLeft, totalSeconds, roundPhase, directionTone }) => {
  const segments = 12;
  const radius = 22;
  const cx = 28;
  const cy = 28;

  const progress =
    roundPhase === 'counting'
      ? Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSeconds)))
      : 1;
  const filledSegments =
    roundPhase === 'confirming_tx' || roundPhase === 'settling'
      ? segments
      : Math.max(0, Math.round(progress * segments));

  const activeColor =
    roundPhase === 'counting'
      ? directionTone === 'bear'
        ? '#E5483A'
        : '#65B828'
      : roundPhase === 'confirming_tx' || roundPhase === 'settling'
        ? '#7C3AED'
        : '#F59E0B';

  const trackColor = '#E6EED9';

  return (
    <div className="relative w-[56px] h-[56px] flex items-center justify-center shrink-0">
      <svg viewBox="0 0 56 56" className="w-[56px] h-[56px]" aria-hidden="true">
        <circle cx={cx} cy={cy} r={16.5} fill="#FFFFFF" stroke="#E2EAD5" strokeWidth="1.2" />
        {Array.from({ length: segments }).map((_, idx) => {
          const startAngleDeg = -90 + idx * (360 / segments) + 4;
          const endAngleDeg = -90 + (idx + 1) * (360 / segments) - 4;
          const startRad = (startAngleDeg * Math.PI) / 180;
          const endRad = (endAngleDeg * Math.PI) / 180;
          const x1 = cx + radius * Math.cos(startRad);
          const y1 = cy + radius * Math.sin(startRad);
          const x2 = cx + radius * Math.cos(endRad);
          const y2 = cy + radius * Math.sin(endRad);
          const isFilled = idx < filledSegments;
          return (
            <path
              key={idx}
              d={`M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`}
              fill="none"
              stroke={isFilled ? activeColor : trackColor}
              strokeWidth="4.8"
              strokeLinecap="butt"
              className="transition-colors duration-200"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[14px] font-black font-mono text-[#14200F] tabular-nums">
          {roundPhase === 'confirming_tx'
            ? 'SIGN'
            : roundPhase === 'settling'
              ? '...'
              : secondsLeft}
        </span>
        <span className="text-[8px] font-bold uppercase tracking-wider text-[#5B6D52] mt-0.5">
          {roundPhase === 'confirming_tx'
            ? 'Wallet'
            : roundPhase === 'counting'
              ? 'Sec'
              : roundPhase === 'settling'
                ? 'Settle'
                : 'Sec'}
        </span>
      </div>
    </div>
  );
};

export type PulseChartTimeframe = '15m' | '1h' | '4h' | '1d';

export interface LivePulseSentimentChartProps {
  points: number[];
  ohlcvCandles?: CoinGeckoOhlcvCandle[];
  geckoTerminalPoolAddress?: string | null;
  timeframe?: PulseChartTimeframe;
  onTimeframeChange?: (tf: PulseChartTimeframe) => void;
  showTimeframeControls?: boolean;
  symbol: string;
  formattedLivePrice: string;
  formattedLockedEntry: string | null;
  lockedEntryPriceUsd: number | null;
  livePriceUsd: number;
  sentimentMode: 'bull' | 'bear';
  roundPhase: 'ready' | 'confirming_tx' | 'counting' | 'settling' | 'settled';
  secondsLeft: number;
  formatAxisPrice: (usd: number) => string;
}

export const LivePulseSentimentChart: React.FC<LivePulseSentimentChartProps> = ({
  points,
  ohlcvCandles = [],
  geckoTerminalPoolAddress = null,
  timeframe = '1h',
  onTimeframeChange,
  showTimeframeControls = false,
  symbol,
  formattedLivePrice,
  formattedLockedEntry,
  lockedEntryPriceUsd,
  livePriceUsd,
  sentimentMode,
  roundPhase,
  secondsLeft,
  formatAxisPrice,
}) => {
  const [chartMode, setChartMode] = useState<'candles' | 'line' | 'geckoterminal'>('candles');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // When a live 15s countdown round starts, switch back to the Arena chart so the player
  // can watch their locked entry threshold and live countdown ticks in real time.
  useEffect(() => {
    if (roundPhase === 'counting' && chartMode === 'geckoterminal') {
      setChartMode('candles');
    }
  }, [roundPhase, chartMode]);

  // Reset to Candles if switching to a token without a GeckoTerminal pool (e.g. BTC/ETH)
  useEffect(() => {
    if (!geckoTerminalPoolAddress && chartMode === 'geckoterminal') {
      setChartMode('candles');
    }
  }, [geckoTerminalPoolAddress, chartMode]);

  const useRealOhlcv =
    roundPhase !== 'counting' &&
    ohlcvCandles.length >= 2 &&
    ohlcvCandles.every(
      (c) =>
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close) &&
        c.close > 0,
    );

  const slicedOhlcv = useRealOhlcv ? ohlcvCandles.slice(-36) : [];
  const safePoints = useMemoSafeSeries(
    useRealOhlcv ? slicedOhlcv.map((c) => c.close) : points,
    livePriceUsd,
  );

  const svgW = 920;
  const svgH = 268;
  const padTop = 22;
  const padBottom = 26;
  const padLeft = 14;
  const padRight = 116;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const allValues: number[] = useRealOhlcv
    ? slicedOhlcv.flatMap((c) => [c.high, c.low, c.open, c.close])
    : [...safePoints];
  if (lockedEntryPriceUsd && lockedEntryPriceUsd > 0) {
    allValues.push(lockedEntryPriceUsd);
  }
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = rawMax - rawMin || Math.max(livePriceUsd * 0.004, 0.000001);
  const minVal = rawMin - span * 0.14;
  const maxVal = rawMax + span * 0.14;
  const totalSpan = maxVal - minVal || 1;

  const xEndRatio = roundPhase === 'counting' ? 0.78 : 0.85;
  const priceToY = (val: number) => padTop + plotH - ((val - minVal) / totalSpan) * plotH;

  const coords = safePoints.map((val, idx) => {
    const x =
      padLeft + (idx / Math.max(1, safePoints.length - 1)) * (plotW * xEndRatio);
    const y = priceToY(val);
    const candle = useRealOhlcv ? slicedOhlcv[idx] : undefined;
    return { x, y, val, candle };
  });

  const lastPt = coords[coords.length - 1];
  const entryY =
    lockedEntryPriceUsd && lockedEntryPriceUsd > 0 ? priceToY(lockedEntryPriceUsd) : null;

  const isAboveEntry =
    lockedEntryPriceUsd && lockedEntryPriceUsd > 0
      ? livePriceUsd >= lockedEntryPriceUsd
      : sentimentMode === 'bull';

  const lineStroke =
    roundPhase === 'counting' || roundPhase === 'settled'
      ? isAboveEntry
        ? '#52A81D'
        : '#E5483A'
      : sentimentMode === 'bull'
        ? '#52A81D'
        : '#E5483A';

  const areaGradientTop =
    lineStroke === '#52A81D' ? 'rgba(101, 184, 40, 0.22)' : 'rgba(229, 72, 58, 0.18)';

  const polyLinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L ${coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' L ')} L ${lastPt.x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const lockFlagX = padLeft + plotW * 0.85;
  const finishFlagX = padLeft + plotW * 0.94;
  const beaconClampedY = Math.max(padTop + 21, Math.min(padTop + plotH - 21, lastPt.y));

  // Real OHLC candlesticks when available, otherwise clean sequential delta candles
  const candleWidth = Math.max(
    5,
    Math.min(13, ((plotW * xEndRatio) / Math.max(10, coords.length)) * 0.62),
  );
  const maxVolume = useRealOhlcv
    ? Math.max(...slicedOhlcv.map((c) => c.volume || 0), 1)
    : 0;

  const candleBars = useRealOhlcv
    ? coords.map((c, idx) => {
        const ohlc = slicedOhlcv[idx];
        const openY = priceToY(ohlc.open);
        const closeY = priceToY(ohlc.close);
        const highY = priceToY(ohlc.high);
        const lowY = priceToY(ohlc.low);
        const topY = Math.min(openY, closeY);
        const barH = Math.max(3, Math.abs(closeY - openY));
        const up = ohlc.close >= ohlc.open;
        const volH = maxVolume > 0 ? Math.max(2, ((ohlc.volume || 0) / maxVolume) * 34) : 0;
        return {
          idx,
          cx: c.x,
          x: c.x - candleWidth / 2,
          w: candleWidth,
          y: topY,
          h: barH,
          wickTop: Math.max(padTop + 1, highY),
          wickBottom: Math.min(padTop + plotH - 1, lowY),
          up,
          volH,
        };
      })
    : coords.slice(1).map((c, rawIdx) => {
        const prev = coords[rawIdx];
        const topY = Math.min(prev.y, c.y);
        const barH = Math.max(5, Math.abs(c.y - prev.y));
        const wickPad = Math.max(4, Math.min(14, barH * 0.35));
        const wickTop = Math.max(padTop + 2, topY - wickPad);
        const wickBottom = Math.min(padTop + plotH - 2, topY + barH + wickPad);
        const up = c.val >= prev.val;
        return {
          idx: rawIdx + 1,
          cx: c.x,
          x: c.x - candleWidth / 2,
          w: candleWidth,
          y: topY,
          h: barH,
          wickTop,
          wickBottom,
          up,
          volH: 0,
        };
      });

  const formatShortTimestamp = (tsSec: number) => {
    const ms = tsSec > 1e12 ? tsSec : tsSec * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    if (timeframe === '1d') {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  };

  const xLabels =
    roundPhase === 'counting'
      ? ['Entry', `${Math.max(1, 15 - secondsLeft)}s`, 'Live', 'Finish']
      : useRealOhlcv && slicedOhlcv.length >= 4
        ? [
            formatShortTimestamp(slicedOhlcv[0].timestamp),
            formatShortTimestamp(slicedOhlcv[Math.floor(slicedOhlcv.length / 3)].timestamp),
            formatShortTimestamp(slicedOhlcv[Math.floor((slicedOhlcv.length * 2) / 3)].timestamp),
            'Now',
          ]
        : ['T-24', 'T-16', 'T-8', 'Now'];

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = i;
      }
    }
    setHoverIdx(nearestIdx);
  };

  const hoveredCoord = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const firstVal = coords[0]?.val ?? livePriceUsd;
  const inspectedVal = hoveredCoord ? hoveredCoord.val : livePriceUsd;
  const inspectedDeltaPct = firstVal > 0 ? ((inspectedVal - firstVal) / firstVal) * 100 : 0;

  return (
    <div className="relative flex-1 min-h-[208px] sm:min-h-[236px] w-full rounded-2xl border border-[#DCE6CC] bg-gradient-to-b from-[#FAFDF6] to-[#F3F8EB] overflow-hidden flex flex-col">
      {/* Interactive Chart Top Controls Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#E3ECD6] bg-white/80 backdrop-blur-xs">
        {/* Left: Live / Hovered OHLC Readout */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono tabular-nums min-w-0">
          {hoveredCoord?.candle ? (
            <>
              <span className="font-bold text-[#5E7055]">
                {formatShortTimestamp(hoveredCoord.candle.timestamp)}
              </span>
              <span className="text-[#4B5D41]">
                O <strong className="text-[#14200F]">{formatAxisPrice(hoveredCoord.candle.open)}</strong>
              </span>
              <span className="text-[#4B5D41]">
                H <strong className="text-[#4C9A17]">{formatAxisPrice(hoveredCoord.candle.high)}</strong>
              </span>
              <span className="text-[#4B5D41]">
                L <strong className="text-[#DC382A]">{formatAxisPrice(hoveredCoord.candle.low)}</strong>
              </span>
              <span className="text-[#4B5D41]">
                C <strong className="text-[#14200F]">{formatAxisPrice(hoveredCoord.candle.close)}</strong>
              </span>
            </>
          ) : (
            <>
              <span className="font-extrabold text-[#14200F]">
                {symbol} {hoveredCoord ? formatAxisPrice(hoveredCoord.val) : formattedLivePrice}
              </span>
              <span
                className={`font-bold ${
                  inspectedDeltaPct >= 0 ? 'text-[#4C9A17]' : 'text-[#DC382A]'
                }`}
              >
                {inspectedDeltaPct >= 0 ? '+' : ''}
                {inspectedDeltaPct.toFixed(2)}%
              </span>
              <span className="hidden sm:inline text-[10px] font-sans text-[#6B7D60]">
                {hoveredCoord ? 'Inspecting point' : 'Hover chart to inspect'}
              </span>
            </>
          )}
        </div>

        {/* Right: Timeframe + Chart Mode Switcher (Candles / Line / GeckoTerminal Embed) */}
        <div className="flex items-center gap-1.5">
          {showTimeframeControls && onTimeframeChange && chartMode !== 'geckoterminal' && (
            <div className="inline-flex items-center rounded-lg bg-[#EFF5E6] p-0.5 border border-[#D8E2CA]">
              {(['15m', '1h', '4h', '1d'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onTimeframeChange(tf)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                    timeframe === tf
                      ? 'bg-[#65B828] text-white shadow-xs'
                      : 'text-[#4B5D41] hover:text-[#14200F]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex items-center rounded-lg bg-[#EFF5E6] p-0.5 border border-[#D8E2CA]">
            <button
              type="button"
              onClick={() => setChartMode('candles')}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                chartMode === 'candles'
                  ? 'bg-white text-[#14200F] shadow-xs'
                  : 'text-[#5A6D50] hover:text-[#14200F]'
              }`}
              title="Interactive Candlestick Chart"
            >
              <BarChart3 className="w-3 h-3" />
              <span className="hidden sm:inline">Candles</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('line')}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                chartMode === 'line'
                  ? 'bg-white text-[#14200F] shadow-xs'
                  : 'text-[#5A6D50] hover:text-[#14200F]'
              }`}
              title="Interactive Line Chart"
            >
              <LineChart className="w-3 h-3" />
              <span className="hidden sm:inline">Line</span>
            </button>
            {geckoTerminalPoolAddress && (
              <button
                type="button"
                onClick={() => setChartMode('geckoterminal')}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                  chartMode === 'geckoterminal'
                    ? 'bg-[#14200F] text-[#B8FF3C] shadow-xs'
                    : 'text-[#4C9A17] hover:text-[#14200F]'
                }`}
                title="Official CoinGecko / GeckoTerminal TradingView Chart"
              >
                <ExternalLink className="w-2.5 h-2.5" />
                <span>GeckoTerminal</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Chart Body: Either Official GeckoTerminal Embed OR Interactive SVG Crosshair Chart */}
      {chartMode === 'geckoterminal' && geckoTerminalPoolAddress ? (
        <div className="relative flex-1 min-h-[210px] sm:min-h-[245px] w-full bg-white">
          <iframe
            title={`${symbol} GeckoTerminal Live Chart`}
            src={`https://www.geckoterminal.com/solana/pools/${encodeURIComponent(
              geckoTerminalPoolAddress,
            )}?embed=1&info=0&swaps=0&grayscale=0&light_chart=1`}
            className="w-full h-full min-h-[210px] sm:min-h-[245px] border-0"
            allow="clipboard-write"
            loading="lazy"
          />
        </div>
      ) : (
        <div className="relative flex-1 flex flex-col justify-center">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-full min-h-[172px] sm:min-h-[200px] max-h-[340px] block select-none cursor-crosshair touch-none"
            role="img"
            aria-label={`${symbol} live price and sentiment chart`}
            onPointerMove={handleSvgPointerMove}
            onPointerDown={handleSvgPointerMove}
            onPointerLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="bullBearAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={areaGradientTop} />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
            </defs>

            {/* Horizontal daylight botanical gridlines + Y-axis labels */}
            {gridTicks.map((ratio, idx) => {
              const y = padTop + ratio * plotH;
              const val = maxVal - ratio * totalSpan;
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={padLeft + plotW}
                    y2={y}
                    stroke="#E1EAD3"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft + plotW + 10}
                    y={y + 4}
                    fill="#5E7055"
                    fontSize="11.5"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fontWeight="700"
                  >
                    {formatAxisPrice(val)}
                  </text>
                </g>
              );
            })}

            {/* Vertical entry/settlement finish lines */}
            <line
              x1={lockFlagX}
              y1={padTop}
              x2={lockFlagX}
              y2={padTop + plotH}
              stroke="#CBD8B8"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <line
              x1={finishFlagX}
              y1={padTop}
              x2={finishFlagX}
              y2={padTop + plotH}
              stroke="#CBD8B8"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />

            {/* Subtle OHLCV Volume Histogram at bottom */}
            {useRealOhlcv &&
              candleBars.map((bar) =>
                bar.volH > 0 ? (
                  <rect
                    key={`vol-${bar.idx}`}
                    x={bar.x}
                    y={padTop + plotH - bar.volH}
                    width={bar.w}
                    height={bar.volH}
                    rx="1.5"
                    fill={bar.up ? 'rgba(101, 184, 40, 0.16)' : 'rgba(229, 72, 58, 0.14)'}
                  />
                ) : null,
              )}

            {/* Dynamic Bull/Bear Candlesticks with High/Low Wicks (shown in Candles mode) */}
            {chartMode === 'candles' &&
              candleBars.map((bar) => {
                const isHovered = hoverIdx === bar.idx;
                const strokeClr = bar.up ? '#4B9B18' : '#DC382A';
                const fillClr = bar.up
                  ? isHovered
                    ? 'rgba(82, 168, 29, 0.85)'
                    : 'rgba(101, 184, 40, 0.45)'
                  : isHovered
                    ? 'rgba(220, 56, 42, 0.85)'
                    : 'rgba(229, 72, 58, 0.38)';
                return (
                  <g key={`c-${bar.idx}`}>
                    <line
                      x1={bar.cx}
                      y1={bar.wickTop}
                      x2={bar.cx}
                      y2={bar.wickBottom}
                      stroke={strokeClr}
                      strokeOpacity={isHovered ? '1' : '0.7'}
                      strokeWidth={isHovered ? '2.2' : '1.6'}
                      strokeLinecap="round"
                    />
                    <rect
                      x={bar.x}
                      y={bar.y}
                      width={bar.w}
                      height={bar.h}
                      rx="2"
                      fill={fillClr}
                      stroke={strokeClr}
                      strokeOpacity={isHovered ? '1' : '0.75'}
                      strokeWidth={isHovered ? '1.5' : '1'}
                    />
                  </g>
                );
              })}

            {/* Locked entry threshold line when a round is running */}
            {entryY !== null && (
              <g>
                <line
                  x1={padLeft}
                  y1={entryY}
                  x2={padLeft + plotW}
                  y2={entryY}
                  stroke="#C27803"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                {formattedLockedEntry && (
                  <g transform={`translate(${padLeft + 8}, ${Math.max(padTop + 4, entryY - 22)})`}>
                    <rect width="142" height="19" rx="6" fill="#FEF6D8" stroke="#F5CE5D" />
                    <text
                      x="8"
                      y="13"
                      fill="#6B4100"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="ui-monospace, monospace"
                    >
                      Entry {formattedLockedEntry}
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* Dotted live price horizontal guideline */}
            <line
              x1={lastPt.x}
              y1={lastPt.y}
              x2={padLeft + plotW}
              y2={lastPt.y}
              stroke={lineStroke}
              strokeOpacity="0.5"
              strokeWidth="1.3"
              strokeDasharray="2 3"
            />

            {/* Main Trend Area + Crisp Line (prominent in Line mode, subtle guide in Candles mode) */}
            <path
              d={areaPath}
              fill="url(#bullBearAreaGrad)"
              opacity={chartMode === 'line' ? 1 : 0.45}
            />
            <polyline
              fill="none"
              stroke={lineStroke}
              strokeOpacity={chartMode === 'line' ? 1 : 0.65}
              strokeWidth={chartMode === 'line' ? '2.8' : '1.8'}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyLinePoints}
            />

            {/* Interactive Crosshair & Cursor Price Pill */}
            {hoveredCoord && (
              <g className="pointer-events-none">
                <line
                  x1={hoveredCoord.x}
                  y1={padTop}
                  x2={hoveredCoord.x}
                  y2={padTop + plotH}
                  stroke="#3F5732"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padLeft}
                  y1={hoveredCoord.y}
                  x2={padLeft + plotW}
                  y2={hoveredCoord.y}
                  stroke="#3F5732"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={hoveredCoord.x}
                  cy={hoveredCoord.y}
                  r="5.5"
                  fill="#14200F"
                  stroke="#B8FF3C"
                  strokeWidth="2.2"
                />
                <g
                  transform={`translate(${padLeft + plotW + 4}, ${Math.max(
                    padTop,
                    Math.min(padTop + plotH - 20, hoveredCoord.y - 10),
                  )})`}
                >
                  <rect width="104" height="20" rx="6" fill="#14200F" />
                  <text
                    x="52"
                    y="13.5"
                    textAnchor="middle"
                    fill="#B8FF3C"
                    fontSize="10.5"
                    fontWeight="800"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {formatAxisPrice(hoveredCoord.val)}
                  </text>
                </g>
              </g>
            )}

            {/* Animated Live Spot Beacon */}
            <circle cx={lastPt.x} cy={lastPt.y} r="9" fill={lineStroke} fillOpacity="0.18" />
            <circle
              cx={lastPt.x}
              cy={lastPt.y}
              r="5"
              fill="#FFFFFF"
              stroke={lineStroke}
              strokeWidth="2.6"
            />

            {/* Floating Warm-Gold LIVE Spot Price Pill (hidden while hovering to avoid overlap) */}
            {!hoveredCoord && (
              <g transform={`translate(${padLeft + plotW - 10}, ${beaconClampedY - 21})`}>
                <rect
                  width="112"
                  height="42"
                  rx="11"
                  fill="#FEF6D8"
                  stroke="#F5CE5D"
                  strokeWidth="1.5"
                />
                <text
                  x="56"
                  y="15.5"
                  textAnchor="middle"
                  fill="#8B5D12"
                  fontSize="9.5"
                  fontWeight="800"
                  letterSpacing="0.5"
                >
                  LIVE {symbol}
                </text>
                <text
                  x="56"
                  y="32"
                  textAnchor="middle"
                  fill="#14200F"
                  fontSize="12.5"
                  fontWeight="800"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {formattedLivePrice}
                </text>
              </g>
            )}

            {/* X-Axis Horizon Labels */}
            {xLabels.map((lbl, idx) => {
              const x = padLeft + (idx / Math.max(1, xLabels.length - 1)) * (plotW * 0.9);
              return (
                <text
                  key={`${lbl}-${idx}`}
                  x={x}
                  y={svgH - 7}
                  fill="#677A5E"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="ui-monospace, monospace"
                >
                  {lbl}
                </text>
              );
            })}
          </svg>

          {/* Crisp Start / Finish Flag markers aligned with vertical finish zone */}
          <div
            className="pointer-events-none absolute top-2.5 flex items-center gap-6 text-[#567440]"
            style={{ right: '124px' }}
            aria-hidden="true"
          >
            <Flag className="w-4 h-4 opacity-65" />
            <Flag className="w-4 h-4 text-[#52A81D]" />
          </div>
        </div>
      )}
    </div>
  );
};

function useMemoSafeSeries(points: number[], fallback: number): number[] {
  const clean = points.filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (clean.length >= 2) {
    return clean.slice(-32);
  }
  const base = Number.isFinite(fallback) && fallback > 0 ? fallback : 1;
  return [
    base * 0.996,
    base * 0.998,
    base * 0.997,
    base * 1.001,
    base * 0.999,
    base,
  ];
}
