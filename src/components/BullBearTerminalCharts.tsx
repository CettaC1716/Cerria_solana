import React, { useId } from 'react';
import { Flag } from 'lucide-react';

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

export interface LivePulseSentimentChartProps {
  points: number[];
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
  const safePoints = useMemoSafeSeries(points, livePriceUsd);
  const svgW = 920;
  const svgH = 268;
  const padTop = 18;
  const padBottom = 26;
  const padLeft = 14;
  const padRight = 114;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const allValues =
    lockedEntryPriceUsd && lockedEntryPriceUsd > 0
      ? [...safePoints, lockedEntryPriceUsd]
      : safePoints;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = rawMax - rawMin || Math.max(livePriceUsd * 0.004, 0.000001);
  const minVal = rawMin - span * 0.14;
  const maxVal = rawMax + span * 0.14;
  const totalSpan = maxVal - minVal || 1;

  const xEndRatio = roundPhase === 'counting' ? 0.78 : 0.85;
  const coords = safePoints.map((val, idx) => {
    const x =
      padLeft + (idx / Math.max(1, safePoints.length - 1)) * (plotW * xEndRatio);
    const y = padTop + plotH - ((val - minVal) / totalSpan) * plotH;
    return { x, y, val };
  });

  const lastPt = coords[coords.length - 1];
  const entryY =
    lockedEntryPriceUsd && lockedEntryPriceUsd > 0
      ? padTop + plotH - ((lockedEntryPriceUsd - minVal) / totalSpan) * plotH
      : null;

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

  // Build crisp candlestick bodies + high/low wicks from sequential price deltas
  const candleBars = coords.slice(1).map((c, idx) => {
    const prev = coords[idx];
    const topY = Math.min(prev.y, c.y);
    const barH = Math.max(6, Math.abs(c.y - prev.y));
    const wickPad = Math.max(4, Math.min(14, barH * 0.35));
    const wickTop = Math.max(padTop + 2, topY - wickPad);
    const wickBottom = Math.min(padTop + plotH - 2, topY + barH + wickPad);
    const up = c.val >= prev.val;
    return {
      cx: c.x,
      x: c.x - 5.5,
      y: topY,
      h: barH,
      wickTop,
      wickBottom,
      up,
    };
  });

  const xLabels =
    roundPhase === 'counting'
      ? ['Entry', `${Math.max(1, 15 - secondsLeft)}s`, 'Live', 'Finish']
      : ['T-24', 'T-16', 'T-8', 'Now'];

  return (
    <div className="relative flex-1 min-h-[168px] sm:min-h-[196px] w-full rounded-2xl border border-[#DCE6CC] bg-gradient-to-b from-[#FAFDF6] to-[#F3F8EB] overflow-hidden flex flex-col justify-center">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-full min-h-[168px] sm:min-h-[196px] max-h-[340px] block select-none"
        role="img"
        aria-label={`${symbol} live price and sentiment chart`}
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

        {/* Dynamic Bull/Bear Candlesticks with High/Low Wicks */}
        {candleBars.map((bar, idx) => {
          const strokeClr = bar.up ? '#4B9B18' : '#DC382A';
          const fillClr = bar.up ? 'rgba(101, 184, 40, 0.42)' : 'rgba(229, 72, 58, 0.36)';
          return (
            <g key={idx}>
              <line
                x1={bar.cx}
                y1={bar.wickTop}
                x2={bar.cx}
                y2={bar.wickBottom}
                stroke={strokeClr}
                strokeOpacity="0.65"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <rect
                x={bar.x}
                y={bar.y}
                width="11"
                height={bar.h}
                rx="2.5"
                fill={fillClr}
                stroke={strokeClr}
                strokeOpacity="0.7"
                strokeWidth="1"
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

        {/* Main Trend Area + Crisp Line */}
        <path d={areaPath} fill="url(#bullBearAreaGrad)" />
        <polyline
          fill="none"
          stroke={lineStroke}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyLinePoints}
        />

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

        {/* Floating Warm-Gold LIVE Spot Price Pill */}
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

        {/* X-Axis Horizon Labels */}
        {xLabels.map((lbl, idx) => {
          const x = padLeft + (idx / Math.max(1, xLabels.length - 1)) * (plotW * 0.9);
          return (
            <text
              key={lbl}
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
        className="pointer-events-none absolute top-3 flex items-center gap-6 text-[#567440]"
        style={{ right: '124px' }}
        aria-hidden="true"
      >
        <Flag className="w-4 h-4 opacity-65" />
        <Flag className="w-4 h-4 text-[#52A81D]" />
      </div>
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
