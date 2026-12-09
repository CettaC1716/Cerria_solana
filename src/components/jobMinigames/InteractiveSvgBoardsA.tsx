import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateFuseConnection,
  evaluateGaugeRelease,
  playMinigameSynthSfx,
  type FuseChannelSpec,
  type LampFuseMinigameConfig,
  type ScooterTuneupMinigameConfig,
  type WateringMinigameConfig,
} from '../../game/cerriaJobMinigames';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

// ============================================================================
// 1. Park Botanist: Universal Garden Flower Cluster, Watering Can & Liquid Hydration Meter
// ============================================================================
export const WateringSvgBoard: React.FC<{
  config: WateringMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const [level, setLevel] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [dropPhase, setDropPhase] = useState(0);
  const levelRef = useRef(0);
  const dirRef = useRef(1);
  const holdingRef = useRef(false);

  const startHold = useCallback(() => {
    if (!isPlaying || holdingRef.current) return;
    playMinigameSynthSfx('click');
    holdingRef.current = true;
    setIsHolding(true);
  }, [isPlaying]);

  const releaseHold = useCallback(() => {
    if (!holdingRef.current || !isPlaying) return;
    holdingRef.current = false;
    setIsHolding(false);
    const val = Math.round(levelRef.current);
    const res = evaluateGaugeRelease(val, config.targetMin, config.targetMax);
    if (res.hit) {
      onSuccess();
    } else {
      const hint =
        res.direction === 'low'
          ? `Too dry (${val}%). Hold the watering can until hydration reaches the green zone (${config.targetMin}–${config.targetMax}%).`
          : `Over-watered (${val}%). Release inside the green optimal zone (${config.targetMin}–${config.targetMax}%).`;
      levelRef.current = 0;
      dirRef.current = 1;
      setLevel(0);
      onMistake(hint);
    }
  }, [config.targetMax, config.targetMin, isPlaying, onMistake, onSuccess]);

  useEffect(() => {
    if (!isPlaying) {
      holdingRef.current = false;
      setIsHolding(false);
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (holdingRef.current) {
        levelRef.current += dirRef.current * 50 * dt;
        if (levelRef.current >= 100) {
          levelRef.current = 100;
          dirRef.current = -1;
        } else if (levelRef.current <= 0) {
          levelRef.current = 0;
          dirRef.current = 1;
        }
        setLevel(levelRef.current);
        setDropPhase((p) => (p + dt * 5.2) % 1);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startHold();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        releaseHold();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isPlaying, releaseHold, startHold]);

  const inZone = level >= config.targetMin && level <= config.targetMax;
  const overFlooded = level > config.targetMax;
  const hydrationNorm = Math.min(1, level / Math.max(1, config.targetMax));
  const bloomScale = 0.78 + hydrationNorm * 0.34;
  // Thirsty stem droops left (-12 deg), perks upright (0 deg) in optimal zone, bends slightly (+9 deg) if over-flooded
  const stemLean = overFlooded ? 9 : -12 * (1 - Math.min(1, level / Math.max(1, config.targetMin)));

  // Vertical Liquid Hydration Pillar geometry (y=246 is 0%, y=56 is 100%, total height = 190px)
  const barTopY = 56;
  const barBottomY = 246;
  const barHeight = barBottomY - barTopY;
  const valToY = (v: number) => barBottomY - (Math.max(0, Math.min(100, v)) / 100) * barHeight;
  const fillTopY = valToY(level);
  const fillHeight = Math.max(0, barBottomY - fillTopY);
  const zoneTopY = valToY(config.targetMax);
  const zoneBottomY = valToY(config.targetMin);
  const zoneHeight = Math.max(8, zoneBottomY - zoneTopY);

  // Water remaining inside the watering can sight-window drains down as hydration rises
  const canWaterRatio = Math.max(0.15, 1 - (level / 100) * 0.75);

  return (
    <div className="select-none">
      {/* Universal Diegetic Garden Flower & Watering Can Stage */}
      <div
        role="button"
        tabIndex={0}
        aria-label={config.actionLabel}
        onPointerDown={startHold}
        onPointerUp={releaseHold}
        onPointerLeave={() => {
          if (holdingRef.current) releaseHold();
        }}
        className="group relative cursor-pointer"
      >
        <svg
          viewBox="0 0 520 300"
          className="h-[300px] w-full drop-shadow-[0_24px_38px_rgba(2,6,23,0.65)]"
        >
          <defs>
            <linearGradient id="gardenTurfGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" />
              <stop offset="60%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
            <linearGradient id="gardenSoilGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={overFlooded ? '#0369a1' : level > 25 ? '#5c3a21' : '#855834'} />
              <stop offset="100%" stopColor={overFlooded ? '#0c4a6e' : '#3b2313'} />
            </linearGradient>
            <linearGradient id="enamelCanBody" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="35%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="roseNozzleGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#a16207" />
            </linearGradient>
            <linearGradient id="hydrationLiquidGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={inZone ? '#34d399' : overFlooded ? '#fb7185' : '#7dd3fc'}
              />
              <stop
                offset="100%"
                stopColor={inZone ? '#059669' : overFlooded ? '#e11d48' : '#0284c7'}
              />
            </linearGradient>
            <clipPath id="hydrationTubeClip">
              <rect x="412" y={barTopY} width="28" height={barHeight} rx="14" />
            </clipPath>
          </defs>

          {/* Soft Ground Ambient Shadow & Hydration Ring Pulse around Garden Flower */}
          <ellipse cx="195" cy="256" rx="115" ry="18" fill="#020617" opacity="0.42" />
          <ellipse
            cx="195"
            cy="252"
            rx="96"
            ry="15"
            fill="none"
            stroke={inZone ? '#34d399' : overFlooded ? '#fb7185' : '#38bdf8'}
            strokeWidth={inZone ? '3' : '1.8'}
            strokeDasharray={inZone ? undefined : '6 5'}
            opacity={level > 2 ? 0.75 : 0.25}
          />

          {/* Natural Outdoor Garden Turf, Soil Mound & Grass Blades (No Pot, No Wooden Table) */}
          <g transform="translate(195, 250)">
            {/* Lush grass turf base */}
            <ellipse cx="0" cy="2" rx="84" ry="13" fill="url(#gardenTurfGrad)" stroke="#86efac" strokeOpacity="0.4" strokeWidth="1" />
            {/* Moist garden earth mound */}
            <path
              d="M -54 0 Q -48 -17 0 -18 Q 48 -17 54 0 Z"
              fill="url(#gardenSoilGrad)"
            />
            {/* Moisture Absorption Ripple on Soil */}
            {level > 8 && (
              <ellipse
                cx="0"
                cy="-5"
                rx={Math.min(50, 14 + level * 0.36)}
                ry={Math.min(7, 2 + level * 0.05)}
                fill={overFlooded ? '#38bdf8' : inZone ? '#34d399' : '#0ea5e9'}
                opacity={overFlooded ? 0.65 : 0.32}
              />
            )}
            {/* Decorative Garden Grass Blades & Small Stones */}
            <path d="M -64 2 Q -72 -14 -78 -22 Q -62 -12 -56 2 Z" fill="#22c55e" />
            <path d="M -52 3 Q -58 -12 -63 -18 Q -50 -10 -46 3 Z" fill="#4ade80" />
            <path d="M 54 2 Q 64 -14 72 -21 Q 56 -11 48 2 Z" fill="#22c55e" />
            <path d="M 42 3 Q 48 -10 54 -16 Q 43 -8 37 3 Z" fill="#4ade80" />
            <ellipse cx="-38" cy="2" rx="7" ry="3.5" fill="#94a3b8" opacity="0.65" />
            <ellipse cx="36" cy="3" rx="6" ry="3" fill="#cbd5e1" opacity="0.55" />

            {/* Multi-Stem Garden Flower Cluster */}
            <g transform={`translate(0, -10) rotate(${stemLean.toFixed(2)})`}>
              {/* Stems */}
              <path d="M -14 4 Q -32 -44 -38 -88" stroke="#15803d" strokeWidth="5.5" fill="none" strokeLinecap="round" />
              <path d="M 14 4 Q 34 -40 40 -82" stroke="#15803d" strokeWidth="5.5" fill="none" strokeLinecap="round" />
              <path d="M 0 6 Q -4 -58 0 -116" stroke="#16a34a" strokeWidth="7" fill="none" strokeLinecap="round" />

              {/* Layered Botanical Leaves with Veins & Dewdrops */}
              <g transform="translate(-32, -32) rotate(-28)">
                <ellipse rx="26" ry="12" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.1" />
                <line x1="-22" y1="0" x2="22" y2="0" stroke="#14532d" strokeWidth="1.4" />
              </g>
              <g transform="translate(32, -28) rotate(26)">
                <ellipse rx="26" ry="12" fill="#16a34a" stroke="#bbf7d0" strokeWidth="1.1" />
                <line x1="-22" y1="0" x2="22" y2="0" stroke="#14532d" strokeWidth="1.4" />
              </g>
              <g transform="translate(-18, -66) rotate(-18)">
                <ellipse rx="20" ry="9.5" fill="#4ade80" stroke="#dcfce7" strokeWidth="1" />
                <line x1="-16" y1="0" x2="16" y2="0" stroke="#15803d" strokeWidth="1.2" />
              </g>
              <g transform="translate(20, -62) rotate(18)">
                <ellipse rx="20" ry="9.5" fill="#22c55e" stroke="#dcfce7" strokeWidth="1" />
                <line x1="-16" y1="0" x2="16" y2="0" stroke="#15803d" strokeWidth="1.2" />
              </g>

              {/* Left Secondary Blossom */}
              <g transform={`translate(-38, -92) scale(${(bloomScale * 0.78).toFixed(3)})`}>
                {[-12, 12, 0].map((ox, i) => (
                  <circle
                    key={`l-${i}`}
                    cx={ox}
                    cy={i === 2 ? -10 : 2}
                    r="13"
                    fill={inZone ? '#93c5fd' : '#38bdf8'}
                    stroke="#ffffff"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                ))}
                <circle cx="0" cy="-2" r="5" fill="#fef08a" />
              </g>

              {/* Right Secondary Blossom */}
              <g transform={`translate(40, -86) scale(${(bloomScale * 0.76).toFixed(3)})`}>
                {[-12, 12, 0].map((ox, i) => (
                  <circle
                    key={`r-${i}`}
                    cx={ox}
                    cy={i === 2 ? -10 : 2}
                    r="13"
                    fill={inZone ? '#a5b4fc' : '#60a5fa'}
                    stroke="#ffffff"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                ))}
                <circle cx="0" cy="-2" r="5" fill="#fef08a" />
              </g>

              {/* Main Central Hydrangea Flower Crown */}
              <g transform={`translate(0, -124) scale(${bloomScale.toFixed(3)})`}>
                {[
                  { cx: -24, cy: -4, r: 17, fill: inZone ? '#60a5fa' : '#38bdf8' },
                  { cx: 24, cy: -4, r: 17, fill: inZone ? '#818cf8' : '#6366f1' },
                  { cx: -14, cy: -22, r: 17, fill: inZone ? '#93c5fd' : '#38bdf8' },
                  { cx: 14, cy: -22, r: 17, fill: inZone ? '#a5b4fc' : '#60a5fa' },
                  { cx: -14, cy: 12, r: 16, fill: '#38bdf8' },
                  { cx: 14, cy: 12, r: 16, fill: '#60a5fa' },
                  { cx: 0, cy: -6, r: 18, fill: inZone ? '#e0f2fe' : '#bae6fd' },
                ].map((petal, idx) => (
                  <g key={idx}>
                    <circle
                      cx={petal.cx}
                      cy={petal.cy}
                      r={petal.r}
                      fill={petal.fill}
                      stroke="#ffffff"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                      opacity={overFlooded ? 0.72 : 0.98}
                    />
                    <circle cx={petal.cx - 3} cy={petal.cy - 3} r="4" fill="#fef08a" opacity="0.92" />
                  </g>
                ))}

                {/* Optimal Green-Zone Bloom Sparkles */}
                {inZone && (
                  <g fill="#fef08a">
                    <path d="M -44 -28 L -41 -36 L -38 -28 L -30 -25 L -38 -22 L -41 -14 L -44 -22 L -52 -25 Z" />
                    <path d="M 38 -32 L 41 -39 L 44 -32 L 51 -29 L 44 -26 L 41 -19 L 38 -26 L 31 -29 Z" />
                    <path d="M 0 -46 L 2 -52 L 4 -46 L 10 -44 L 4 -42 L 2 -36 L 0 -42 L -6 -44 Z" />
                  </g>
                )}
              </g>
            </g>
          </g>

          {/* Glistening Multi-Stream Shower Spray from Watering Can Rose to Flower */}
          {isHolding && (
            <g>
              {/* Soft shower fan lines */}
              {[-10, -5, 0, 5, 10].map((spread, idx) => (
                <line
                  key={`stream-${idx}`}
                  x1={232}
                  y1={84}
                  x2={182 + spread * 2.2}
                  y2={146 + Math.abs(spread) * 1.4}
                  stroke="#bae6fd"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  opacity="0.65"
                />
              ))}
              {/* Animated falling water droplets */}
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const t = (dropPhase + i * 0.125) % 1;
                const lane = (i % 4) - 1.5;
                const dx = 230 - t * 48 + lane * (6 + t * 8);
                const dy = 84 + t * 88;
                return (
                  <ellipse
                    key={`drop-${i}`}
                    cx={dx}
                    cy={dy}
                    rx="3.2"
                    ry="6.5"
                    transform={`rotate(22 ${dx} ${dy})`}
                    fill="#7dd3fc"
                    opacity={0.95 - t * 0.4}
                  />
                );
              })}
            </g>
          )}

          {/* Interactive Garden Watering Can with Live Translucent Water Sight-Window */}
          <g
            transform={`translate(304, 78) rotate(${isHolding ? -32 : -6})`}
            style={{ transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            {/* Long Spout & Perforated Brass Shower Rose Head */}
            <path
              d="M -26 10 L -78 -12 L -72 -23 L -22 -5 Z"
              fill="url(#enamelCanBody)"
              stroke="#bae6fd"
              strokeWidth="1.3"
            />
            <ellipse
              cx="-78"
              cy="-18"
              rx="8"
              ry="14"
              transform="rotate(-22 -78 -18)"
              fill="url(#roseNozzleGold)"
              stroke="#fef9c3"
              strokeWidth="1"
            />
            {/* Ergonomic Top-to-Back Arch Handle */}
            <path
              d="M -8 -24 C -8 -44, 48 -42, 46 12 C 45 24, 34 24, 28 20"
              fill="none"
              stroke="#0284c7"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <path
              d="M -8 -24 C -8 -42, 46 -40, 44 12"
              fill="none"
              stroke="#bae6fd"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.65"
            />
            {/* Main Watering Can Body */}
            <rect
              x="-28"
              y="-24"
              width="62"
              height="52"
              rx="12"
              fill="url(#enamelCanBody)"
              stroke="#e0f2fe"
              strokeOpacity="0.8"
              strokeWidth="1.5"
            />
            {/* Top Fill Opening Rim */}
            <ellipse cx="3" cy="-24" rx="24" ry="5.5" fill="#0c4a6e" stroke="#bae6fd" strokeWidth="1.2" />
            {/* Live Water-Level Sight Window on Can Side */}
            <rect x="-8" y="-12" width="22" height="32" rx="6" fill="#082f49" stroke="#7dd3fc" strokeOpacity="0.65" strokeWidth="1.2" />
            <rect
              x="-6"
              y={-10 + 28 * (1 - canWaterRatio)}
              width="18"
              height={28 * canWaterRatio}
              rx="4"
              fill="#38bdf8"
            />
            {/* Specular Gloss Highlight */}
            <rect x="-21" y="-13" width="6" height="30" rx="3" fill="#ffffff" opacity="0.32" />
          </g>

          {/* Integrated Botanical Hydration Meter (Vertical Dew-Drop Pillar on Right) */}
          <g>
            {/* Outer frosted dark capsule housing */}
            <rect
              x="396"
              y="36"
              width="104"
              height="234"
              rx="22"
              fill="#0f172a"
              fillOpacity="0.82"
              stroke="#ffffff"
              strokeOpacity="0.18"
              strokeWidth="1.5"
            />

            {/* Header Label */}
            <text
              x="448"
              y="51"
              textAnchor="middle"
              className="fill-sky-200/90 font-sans text-[9.5px] font-bold uppercase tracking-wider"
            >
              HYDRATION
            </text>

            {/* Vertical Glass Tube Track */}
            <rect
              x="412"
              y={barTopY}
              width="28"
              height={barHeight}
              rx="14"
              fill="#020617"
              stroke="#334155"
              strokeWidth="2"
            />

            {/* Optimal Green Sweet-Spot Band inside & beside tube */}
            <rect
              x="408"
              y={zoneTopY}
              width="36"
              height={zoneHeight}
              rx="6"
              fill="#10b981"
              fillOpacity={inZone ? '0.42' : '0.24'}
              stroke="#34d399"
              strokeWidth={inZone ? '2' : '1.4'}
            />

            {/* Rising Liquid Hydration Column */}
            <g clipPath="url(#hydrationTubeClip)">
              <rect
                x="412"
                y={fillTopY}
                width="28"
                height={fillHeight}
                fill="url(#hydrationLiquidGrad)"
              />
              {level > 1 && (
                <ellipse
                  cx="426"
                  cy={fillTopY}
                  rx="14"
                  ry="3.5"
                  fill="#e0f2fe"
                  opacity="0.75"
                />
              )}
            </g>

            {/* Optimal Target Range Bracket & Label */}
            <line x1="447" y1={zoneTopY} x2="454" y2={zoneTopY} stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="454" y1={zoneTopY} x2="454" y2={zoneBottomY} stroke="#34d399" strokeWidth="1.8" />
            <line x1="447" y1={zoneBottomY} x2="454" y2={zoneBottomY} stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
            <text
              x="460"
              y={(zoneTopY + zoneBottomY) / 2 - 2}
              className="fill-emerald-300 font-sans text-[9.5px] font-bold"
            >
              IDEAL
            </text>
            <text
              x="460"
              y={(zoneTopY + zoneBottomY) / 2 + 10}
              className="fill-emerald-200/90 font-mono text-[9.5px] font-semibold"
            >
              {config.targetMin}–{config.targetMax}%
            </text>

            {/* Tube Glass Highlight */}
            <rect
              x="416"
              y={barTopY + 6}
              width="5"
              height={barHeight - 12}
              rx="2.5"
              fill="#ffffff"
              opacity="0.22"
              pointerEvents="none"
            />

            {/* Live Marker Pointer on Tube */}
            <polygon
              points={`405,${fillTopY} 399,${fillTopY - 5} 399,${fillTopY + 5}`}
              fill={inZone ? '#34d399' : overFlooded ? '#fb7185' : '#38bdf8'}
            />

            {/* Digital Readout Pill at Bottom of Capsule */}
            <text
              x="467"
              y="236"
              textAnchor="middle"
              className={`font-mono text-[15px] font-bold ${
                inZone ? 'fill-emerald-300' : overFlooded ? 'fill-rose-300' : 'fill-white'
              }`}
            >
              {Math.round(level)}%
            </text>
            <text
              x="467"
              y="249"
              textAnchor="middle"
              className={`font-sans text-[8.5px] font-bold uppercase tracking-wider ${
                inZone ? 'fill-emerald-400' : overFlooded ? 'fill-rose-400' : 'fill-slate-400'
              }`}
            >
              {inZone ? 'OPTIMAL' : overFlooded ? 'TOO MUCH' : level > 0 ? 'WATERING' : 'DRY'}
            </text>
          </g>
        </svg>

        {/* Subtle Floating Diegetic Prompt */}
        <div className="mt-1 text-center text-xs font-medium text-white/90 drop-shadow">
          {isHolding
            ? `Release when hydration enters the green IDEAL zone (${config.targetMin}–${config.targetMax}%)!`
            : `Click & hold watering can or press Space · Ideal Hydration ${config.targetMin}–${config.targetMax}%`}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Park Botanist: Physical Hinged Outdoor Electrical Lamp Box + Drag Cables
// ============================================================================
export const LampFuseSvgBoard: React.FC<{
  config: LampFuseMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [doorOpen, setDoorOpen] = useState(false);
  const [connectedCodes, setConnectedCodes] = useState<Set<FuseChannelSpec['code']>>(new Set());
  const [draggingCode, setDraggingCode] = useState<FuseChannelSpec['code'] | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [sparkPos, setSparkPos] = useState<{ x: number; y: number } | null>(null);

  const leftX = 94;
  const rightX = 386;
  const rowYs = [120, 178, 236];

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 240, y: 178 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 480,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * 300,
    };
  }, []);

  const attemptConnect = useCallback(
    (leftCode: FuseChannelSpec['code'], rightSocket: FuseChannelSpec, rightY: number) => {
      if (!isPlaying || !doorOpen || connectedCodes.has(leftCode) || connectedCodes.has(rightSocket.code))
        return;
      if (evaluateFuseConnection(leftCode, rightSocket.code)) {
        const next = new Set(connectedCodes);
        next.add(rightSocket.code);
        setConnectedCodes(next);
        setDraggingCode(null);
        setDragPos(null);
        if (next.size >= config.leftChannels.length) {
          onSuccess();
        } else {
          playMinigameSynthSfx('hit');
        }
      } else {
        setDraggingCode(null);
        setDragPos(null);
        setSparkPos({ x: rightX, y: rightY });
        window.setTimeout(() => setSparkPos(null), 420);
        onMistake(`Short circuit! Wire ${leftCode} does not match Socket ${rightSocket.code}.`);
      }
    },
    [config.leftChannels.length, connectedCodes, doorOpen, isPlaying, onMistake, onSuccess],
  );

  const poweredRatio = connectedCodes.size / Math.max(1, config.leftChannels.length);

  return (
    <div className="select-none space-y-2">
      <div
        className="relative mx-auto w-full max-w-[490px]"
        style={{ perspective: '1150px' }}
      >
        {/* Physical Outdoor Junction Box Interior + Top Glass Lamp Globe */}
        <svg
          ref={svgRef}
          viewBox="0 0 480 300"
          className="h-[300px] w-full touch-none drop-shadow-[0_28px_46px_rgba(2,6,23,0.72)]"
          onPointerMove={(e) => {
            if (!draggingCode || !isPlaying || !doorOpen) return;
            setDragPos(clientToSvg(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            if (!draggingCode || !isPlaying || !doorOpen) return;
            const pt = clientToSvg(e.clientX, e.clientY);
            for (let i = 0; i < config.rightSockets.length; i++) {
              const sock = config.rightSockets[i];
              const ry = rowYs[i];
              if (Math.hypot(pt.x - rightX, pt.y - ry) <= 40) {
                attemptConnect(draggingCode, sock, ry);
                return;
              }
            }
            const li = config.leftChannels.findIndex((c) => c.code === draggingCode);
            const ly = rowYs[Math.max(0, li)];
            if (Math.hypot(pt.x - leftX, pt.y - ly) > 26) {
              setDraggingCode(null);
              setDragPos(null);
            } else {
              setDragPos(null);
            }
          }}
          onPointerLeave={() => {
            if (dragPos) {
              setDraggingCode(null);
              setDragPos(null);
            }
          }}
        >
          <defs>
            <radialGradient id="lampGlobeGlow" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity={0.35 + poweredRatio * 0.65} />
              <stop offset="60%" stopColor="#f59e0b" stopOpacity={poweredRatio * 0.55} />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="boxHousing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>

          {/* Mounted Park Lamp Glass Globe on Top of Junction Box */}
          <g transform="translate(240, 42)">
            {poweredRatio > 0 && <circle r={34 + poweredRatio * 20} fill="url(#lampGlobeGlow)" />}
            <rect x="-24" y="16" width="48" height="14" rx="3" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
            <circle
              cx="0"
              cy="0"
              r="24"
              fill={poweredRatio >= 1 ? '#fef08a' : poweredRatio > 0 ? '#fde68a' : '#cbd5e1'}
              fillOpacity={0.35 + poweredRatio * 0.65}
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            {/* Filament */}
            <path
              d="M -8 12 L -5 -4 L 0 2 L 5 -4 L 8 12"
              fill="none"
              stroke={poweredRatio > 0 ? '#f59e0b' : '#475569'}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M -13 -12 A 16 16 0 0 1 6 -16" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />
          </g>

          {/* Cast-Metal Electrical Enclosure Body */}
          <rect x="28" y="68" width="424" height="222" rx="16" fill="url(#boxHousing)" stroke="#94a3b8" strokeOpacity="0.45" strokeWidth="2" />
          {/* Recessed Inner Cavity */}
          <rect x="44" y="84" width="392" height="190" rx="10" fill="#0b1120" stroke="#1e293b" strokeWidth="2.5" />
          {/* Subtle Metallic Backplate Grid */}
          <line x1="154" y1="92" x2="154" y2="266" stroke="#1e293b" strokeWidth="1.5" strokeDasharray="4 4" />
          <line x1="326" y1="92" x2="326" y2="266" stroke="#1e293b" strokeWidth="1.5" strokeDasharray="4 4" />

          {/* Connected Glossy Thick Rubber Cables */}
          {config.leftChannels.map((ch, li) => {
            if (!connectedCodes.has(ch.code)) return null;
            const ri = config.rightSockets.findIndex((s) => s.code === ch.code);
            if (ri < 0) return null;
            const y1 = rowYs[li];
            const y2 = rowYs[ri];
            return (
              <g key={`wire_${ch.code}`}>
                <path
                  d={`M ${leftX + 20} ${y1} C 200 ${y1}, 280 ${y2}, ${rightX - 20} ${y2}`}
                  fill="none"
                  stroke="#020617"
                  strokeWidth="11"
                  strokeLinecap="round"
                  opacity="0.6"
                  transform="translate(0,4)"
                />
                <path
                  d={`M ${leftX + 20} ${y1} C 200 ${y1}, 280 ${y2}, ${rightX - 20} ${y2}`}
                  fill="none"
                  stroke={ch.accentHex}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                <path
                  d={`M ${leftX + 20} ${y1} C 200 ${y1}, 280 ${y2}, ${rightX - 20} ${y2}`}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.45"
                />
              </g>
            );
          })}

          {/* Live Dragging Cable */}
          {draggingCode && dragPos && (() => {
            const li = config.leftChannels.findIndex((c) => c.code === draggingCode);
            const ch = config.leftChannels[li];
            if (!ch) return null;
            const y1 = rowYs[li];
            const midX = (leftX + 20 + dragPos.x) / 2;
            return (
              <g pointerEvents="none">
                <path
                  d={`M ${leftX + 20} ${y1} C ${midX} ${y1}, ${midX} ${dragPos.y}, ${dragPos.x} ${dragPos.y}`}
                  fill="none"
                  stroke={ch.accentHex}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                <circle cx={dragPos.x} cy={dragPos.y} r="9" fill="#d97706" stroke="#fef08a" strokeWidth="2" />
              </g>
            );
          })()}

          {/* Left Copper Terminals */}
          {config.leftChannels.map((ch, idx) => {
            const y = rowYs[idx];
            const isConnected = connectedCodes.has(ch.code);
            const isSelected = draggingCode === ch.code;
            return (
              <g
                key={ch.id}
                transform={`translate(${leftX}, ${y})`}
                className={isPlaying && doorOpen && !isConnected ? 'cursor-grab active:cursor-grabbing' : ''}
                onPointerDown={(e) => {
                  if (!isPlaying || !doorOpen || isConnected) return;
                  e.stopPropagation();
                  playMinigameSynthSfx('click');
                  setDraggingCode(ch.code);
                  setDragPos(clientToSvg(e.clientX, e.clientY));
                }}
              >
                <rect
                  x="-38"
                  y="-21"
                  width="74"
                  height="42"
                  rx="8"
                  fill={isConnected ? '#064e3b' : '#1e293b'}
                  stroke={isSelected ? '#ffffff' : ch.accentHex}
                  strokeWidth={isSelected ? '2.4' : '1.8'}
                />
                <circle cx="16" cy="0" r="12" fill="#b45309" stroke="#fde68a" strokeWidth="1.6" />
                <circle cx="16" cy="0" r="7" fill={ch.accentHex} />
                <text x="-15" y="5" textAnchor="middle" className="fill-white font-mono text-[14px] font-bold">
                  {ch.code}
                </text>
              </g>
            );
          })}

          {/* Right Copper Binding Sockets */}
          {config.rightSockets.map((sock, idx) => {
            const y = rowYs[idx];
            const isConnected = connectedCodes.has(sock.code);
            return (
              <g
                key={`sock_${sock.id}`}
                transform={`translate(${rightX}, ${y})`}
                className={isPlaying && doorOpen && !isConnected && draggingCode ? 'cursor-pointer' : ''}
                onClick={() => {
                  if (draggingCode && !isConnected) {
                    attemptConnect(draggingCode, sock, y);
                  }
                }}
              >
                <rect
                  x="-36"
                  y="-21"
                  width="74"
                  height="42"
                  rx="8"
                  fill={isConnected ? '#064e3b' : '#1e293b'}
                  stroke={isConnected ? '#34d399' : sock.accentHex}
                  strokeWidth="1.8"
                />
                <circle cx="-16" cy="0" r="12" fill="#0f172a" stroke="#d97706" strokeWidth="2.2" />
                <circle cx="-16" cy="0" r="6" fill={isConnected ? sock.accentHex : '#334155'} />
                <text x="15" y="5" textAnchor="middle" className="fill-white font-mono text-[14px] font-bold">
                  {sock.code}
                </text>
              </g>
            );
          })}

          {/* Mistake Spark */}
          {sparkPos && (
            <g transform={`translate(${sparkPos.x - 16}, ${sparkPos.y})`} stroke="#fb7185" strokeWidth="2.8" strokeLinecap="round">
              <line x1="-16" y1="-12" x2="-4" y2="-3" />
              <line x1="16" y1="-11" x2="5" y2="-3" />
              <line x1="-14" y1="13" x2="-3" y2="4" />
              <line x1="14" y1="12" x2="4" y2="4" />
              <circle r="7" fill="#fef08a" stroke="none" />
            </g>
          )}
        </svg>

        {/* Physical Hinged Metal Door Overlay (Pull Handle to Swing Open!) */}
        <button
          type="button"
          onClick={() => {
            if (!doorOpen) {
              playMinigameSynthSfx('click');
              setDoorOpen(true);
            }
          }}
          aria-label="Open fuse box cover"
          style={{
            transformOrigin: 'left center',
            transform: doorOpen ? 'rotateY(-118deg)' : 'rotateY(0deg)',
            opacity: doorOpen ? 0 : 1,
            pointerEvents: doorOpen ? 'none' : 'auto',
            transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease',
          }}
          className="absolute left-[6%] right-[6%] top-[23%] bottom-[3.5%] flex items-center justify-between rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 px-6 text-left shadow-[inset_0_2px_6px_rgba(255,255,255,0.45),0_18px_36px_rgba(0,0,0,0.5)] cursor-pointer"
        >
          <div className="space-y-1.5">
            <div className="inline-block rounded bg-slate-950/85 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wide text-amber-300">
              KENJI · PARK LAMP PANEL
            </div>
            <div className="text-lg font-bold text-slate-950">Pull Latch to Open Box</div>
            <div className="text-xs font-medium text-slate-900/80">
              Connect wires A, B, and C to their matching sockets
            </div>
          </div>
          {/* Sculpted Chrome Latch Handle */}
          <div className="flex h-24 w-9 flex-col items-center justify-center rounded-xl border border-white/60 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-lg">
            <div className="h-12 w-2.5 rounded-full bg-slate-700/80 shadow-inner" />
          </div>
        </button>
      </div>

      <div className="text-center text-xs font-medium text-white/90 drop-shadow">
        {!doorOpen
          ? 'Click the chrome handle to open the fuse box'
          : `Drag wires from left terminals to right sockets · ${connectedCodes.size} / ${config.leftChannels.length} connected`}
      </div>
    </div>
  );
};

// ============================================================================
// 3. Scooter Pit-Stop: Chrome Workshop Manometer Pump + Molded E-Scooter Battery
// ============================================================================
export const ScooterTuneupSvgBoard: React.FC<{
  config: ScooterTuneupMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const [stage, setStage] = useState<'psi' | 'battery'>('psi');
  const [psi, setPsi] = useState(20);
  const [isPumping, setIsPumping] = useState(false);
  const [chargeNeedle, setChargeNeedle] = useState(14);

  const psiRef = useRef(20);
  const pumpingRef = useRef(false);
  const needleRef = useRef(14);
  const needleDirRef = useRef(1);

  const startPump = useCallback(() => {
    if (!isPlaying || stage !== 'psi' || pumpingRef.current) return;
    playMinigameSynthSfx('click');
    pumpingRef.current = true;
    setIsPumping(true);
  }, [isPlaying, stage]);

  const releasePump = useCallback(() => {
    if (!pumpingRef.current || !isPlaying || stage !== 'psi') return;
    pumpingRef.current = false;
    setIsPumping(false);
    const val = Math.round(psiRef.current);
    const res = evaluateGaugeRelease(val, config.psiTargetMin, config.psiTargetMax);
    if (res.hit) {
      playMinigameSynthSfx('hit');
      setStage('battery');
    } else {
      const hint =
        res.direction === 'low'
          ? `Tire pressure too low (${val} PSI). Target ${config.psiTargetMin}–${config.psiTargetMax} PSI.`
          : `Overinflated (${val} PSI). Target ${config.psiTargetMin}–${config.psiTargetMax} PSI.`;
      psiRef.current = 20;
      setPsi(20);
      onMistake(hint);
    }
  }, [config.psiTargetMax, config.psiTargetMin, isPlaying, onMistake, stage]);

  const lockBattery = useCallback(() => {
    if (!isPlaying || stage !== 'battery') return;
    const val = Math.round(needleRef.current);
    const res = evaluateGaugeRelease(val, config.chargeTargetMin, config.chargeTargetMax);
    if (res.hit) {
      onSuccess();
    } else {
      onMistake(
        `Missed charge zone (${val}%). Lock power inside ${config.chargeTargetMin}–${config.chargeTargetMax}%.`,
      );
    }
  }, [config.chargeTargetMax, config.chargeTargetMin, isPlaying, onMistake, onSuccess, stage]);

  useEffect(() => {
    if (!isPlaying) {
      pumpingRef.current = false;
      setIsPumping(false);
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (stage === 'psi' && pumpingRef.current) {
        psiRef.current = Math.min(100, psiRef.current + 44 * dt);
        setPsi(psiRef.current);
      } else if (stage === 'battery') {
        needleRef.current += needleDirRef.current * 112 * dt;
        if (needleRef.current >= 100) {
          needleRef.current = 100;
          needleDirRef.current = -1;
        } else if (needleRef.current <= 0) {
          needleRef.current = 0;
          needleDirRef.current = 1;
        }
        setChargeNeedle(needleRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, stage]);

  useEffect(() => {
    if (!isPlaying) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (stage === 'psi') startPump();
        else lockBattery();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && stage === 'psi') {
        e.preventDefault();
        releasePump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isPlaying, lockBattery, releasePump, stage, startPump]);

  const valToAngle = (v: number) => -125 + (v / 100) * 250;
  const psiInZone = psi >= config.psiTargetMin && psi <= config.psiTargetMax;
  const chargeInZone = chargeNeedle >= config.chargeTargetMin && chargeNeedle <= config.chargeTargetMax;

  return (
    <div className="select-none space-y-2">
      {stage === 'psi' ? (
        <div
          role="button"
          tabIndex={0}
          onPointerDown={startPump}
          onPointerUp={releasePump}
          onPointerLeave={() => {
            if (pumpingRef.current) releasePump();
          }}
          className="cursor-pointer"
        >
          <svg
            viewBox="0 0 500 280"
            className="h-[280px] w-full drop-shadow-[0_26px_42px_rgba(2,6,23,0.72)]"
          >
            <defs>
              <linearGradient id="chromeBezel" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f8fafc" />
                <stop offset="38%" stopColor="#94a3b8" />
                <stop offset="68%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#475569" />
              </linearGradient>
              <linearGradient id="pumpRed" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="40%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#7f1d1d" />
              </linearGradient>
              <radialGradient id="dialGlass" cx="30%" cy="22%" r="70%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
                <stop offset="55%" stopColor="#ffffff" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.22" />
              </radialGradient>
            </defs>

            {/* Braided Rubber Air Hose */}
            <path
              d="M 146 230 C 204 260, 260 245, 294 205"
              fill="none"
              stroke="#1e293b"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 146 230 C 204 260, 260 245, 294 205"
              fill="none"
              stroke="#64748b"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />

            {/* Realistic Red Floor Air Pump */}
            <g transform="translate(120, 240)">
              <ellipse cx="0" cy="12" rx="54" ry="9" fill="#020617" opacity="0.5" />
              <rect x="-46" y="-12" width="92" height="18" rx="5" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
              <rect x="-18" y="-134" width="36" height="124" rx="8" fill="url(#pumpRed)" stroke="#fca5a5" strokeOpacity="0.5" strokeWidth="1.4" />
              <rect x="-10" y="-124" width="6" height="106" rx="3" fill="#ffffff" opacity="0.22" />
              {/* Sliding Chrome Piston & Ergonomic Handle */}
              <g
                transform={`translate(0, ${isPumping ? 40 : 0})`}
                style={{ transition: 'transform 140ms ease-out' }}
              >
                <rect x="-6" y="-190" width="12" height="60" fill="url(#chromeBezel)" />
                <rect x="-48" y="-204" width="96" height="18" rx="9" fill={isPumping ? '#10b981' : '#1e293b'} stroke="#94a3b8" strokeWidth="1.8" />
                <rect x="-36" y="-199" width="72" height="4" rx="2" fill="#ffffff" opacity="0.28" />
              </g>
            </g>

            {/* Chrome-Bezel Workshop Tire Manometer */}
            <g transform="translate(342, 134)">
              <circle r="106" fill="url(#chromeBezel)" />
              <circle r="94" fill="#f8fafc" stroke="#334155" strokeWidth="2.5" />
              {[0, 20, 40, 60, 80, 100].map((v) => {
                const p1 = polarToCartesian(0, 0, 68, valToAngle(v));
                const p2 = polarToCartesian(0, 0, 82, valToAngle(v));
                return (
                  <line key={v} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#334155" strokeWidth="2.6" />
                );
              })}
              <path
                d={describeArc(0, 0, 75, valToAngle(config.psiTargetMin), valToAngle(config.psiTargetMax))}
                fill="none"
                stroke="#10b981"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d={describeArc(0, 0, 75, valToAngle(config.psiTargetMax + 2), 125)}
                fill="none"
                stroke="#e11d48"
                strokeWidth="6"
                opacity="0.6"
              />
              <g transform={`rotate(${valToAngle(psi)})`}>
                <line x1="0" y1="16" x2="0" y2="-68" stroke={psiInZone ? '#059669' : '#dc2626'} strokeWidth="4" strokeLinecap="round" />
                <circle r="11" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
                <circle r="3.5" fill="#f8fafc" />
              </g>
              <circle r="94" fill="url(#dialGlass)" pointerEvents="none" />
              <text x="0" y="46" textAnchor="middle" className="fill-slate-900 font-mono text-[22px] font-bold">
                {Math.round(psi)} PSI
              </text>
            </g>
          </svg>
        </div>
      ) : (
        <div role="button" tabIndex={0} onClick={lockBattery} className="cursor-pointer">
          <svg
            viewBox="0 0 500 260"
            className="h-[260px] w-full drop-shadow-[0_26px_42px_rgba(2,6,23,0.72)]"
          >
            <defs>
              <linearGradient id="packShell" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>
            {/* Molded E-Scooter Lithium Battery Pack */}
            <rect x="34" y="34" width="414" height="148" rx="22" fill="url(#packShell)" stroke="#64748b" strokeWidth="2.5" />
            <rect x="448" y="82" width="18" height="52" rx="6" fill="#94a3b8" />
            {/* Recessed Charge LCD Bay */}
            <rect x="60" y="60" width="362" height="62" rx="12" fill="#020617" stroke="#334155" strokeWidth="2" />
            <rect
              x={68 + (config.chargeTargetMin / 100) * 346}
              y="68"
              width={((config.chargeTargetMax - config.chargeTargetMin) / 100) * 346}
              height="46"
              rx="6"
              fill="#10b981"
              fillOpacity="0.32"
              stroke="#34d399"
              strokeWidth="2.2"
            />
            <rect
              x={68 + (chargeNeedle / 100) * 346 - 6}
              y="62"
              width="12"
              height="58"
              rx="5"
              fill={chargeInZone ? '#34d399' : '#f8fafc'}
            />
            <text x="240" y="158" textAnchor="middle" className="fill-sky-300 font-mono text-[15px] font-bold">
              CERRIA EV-PACK · {Math.round(chargeNeedle)}%
            </text>
            {/* Physical Push Button on Pack */}
            <g transform="translate(240, 220)">
              <rect
                x="-126"
                y="-24"
                width="252"
                height="48"
                rx="14"
                fill={chargeInZone ? '#10b981' : '#0ea5e9'}
                stroke="#ffffff"
                strokeOpacity="0.4"
                strokeWidth="1.6"
              />
              <text x="0" y="6" textAnchor="middle" className="fill-slate-950 text-[13.5px] font-bold">
                {chargeInZone ? 'LOCK BATTERY DOCK NOW!' : 'CLICK / SPACE IN GREEN ZONE'}
              </text>
            </g>
          </svg>
        </div>
      )}

      <div className="text-center text-xs font-medium text-white/90 drop-shadow">
        {stage === 'psi'
          ? `Step 1/2 · Hold pump (or Space) and release at ${config.psiTargetMin}–${config.psiTargetMax} PSI`
          : `Step 2/2 · Lock battery sync in ${config.chargeTargetMin}–${config.chargeTargetMax}%`}
      </div>
    </div>
  );
};
