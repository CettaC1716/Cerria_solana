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
// 1. Park Botanist: Sunlit Wooden Garden Bench, Sculpted Terracotta Pot & Enamel Can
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
          ? `Too low (${val}%). Hold until the needle reaches the green zone (${config.targetMin}–${config.targetMax}%).`
          : `Too much (${val}%). Release inside the green zone (${config.targetMin}–${config.targetMax}%).`;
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
        levelRef.current += dirRef.current * 52 * dt;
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
  const bloomScale = 0.72 + Math.min(1, level / Math.max(1, config.targetMax)) * 0.38;
  const stemLean = overFlooded ? 12 : Math.max(0, 14 - (level / 60) * 14);
  const valToAngle = (v: number) => -115 + (v / 100) * 230;
  const needleAngle = valToAngle(level);

  return (
    <div className="select-none">
      {/* Frameless Physical Botanical Object Floating Over World */}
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
          className="h-[300px] w-full drop-shadow-[0_28px_42px_rgba(2,6,23,0.65)]"
        >
          <defs>
            <linearGradient id="woodBenchTop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d6a77a" />
              <stop offset="55%" stopColor="#b07c4f" />
              <stop offset="100%" stopColor="#7c5231" />
            </linearGradient>
            <linearGradient id="woodBenchFront" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#855834" />
              <stop offset="100%" stopColor="#4f311b" />
            </linearGradient>
            <linearGradient id="terraPotBody" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9a3412" />
              <stop offset="28%" stopColor="#ea580c" />
              <stop offset="52%" stopColor="#f97316" />
              <stop offset="85%" stopColor="#c2410c" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
            <linearGradient id="enamelCan" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="30%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="brassRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#ca8a04" />
              <stop offset="100%" stopColor="#713f12" />
            </linearGradient>
            <radialGradient id="glassShine" cx="30%" cy="25%" r="65%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.2" />
            </radialGradient>
          </defs>

          {/* Physical Cedar Garden Table / Planter Bench */}
          <ellipse cx="260" cy="276" rx="228" ry="18" fill="#020617" opacity="0.45" />
          <path d="M 46 218 L 474 218 L 494 252 L 26 252 Z" fill="url(#woodBenchTop)" stroke="#f5d0a9" strokeOpacity="0.45" strokeWidth="1.2" />
          <rect x="26" y="252" width="468" height="20" rx="5" fill="url(#woodBenchFront)" />
          {/* Wood grain planks */}
          <line x1="60" y1="234" x2="462" y2="234" stroke="#6b4423" strokeOpacity="0.35" strokeWidth="1.5" />
          <ellipse cx="180" cy="236" rx="68" ry="11" fill="#3f2411" opacity="0.48" />

          {/* Sculpted Terracotta Planter Pot */}
          <g transform="translate(180, 236)">
            <polygon points="-50,-74 50,-74 39,0 -39,0" fill="url(#terraPotBody)" />
            <rect x="-56" y="-88" width="112" height="17" rx="6" fill="url(#terraPotBody)" stroke="#fed7aa" strokeOpacity="0.45" strokeWidth="1.2" />
            {/* Dark soil bed */}
            <ellipse
              cx="0"
              cy="-83"
              rx="46"
              ry="7"
              fill={overFlooded ? '#0284c7' : level > 25 ? '#3b1c0a' : '#78350f'}
            />
            {overFlooded && (
              <ellipse cx="0" cy="-83" rx="34" ry="4" fill="#7dd3fc" opacity="0.55" />
            )}

            {/* Hydrangea Plant */}
            <g transform={`translate(0, -83) rotate(${stemLean})`}>
              <path d="M 0 0 Q -8 -36 -5 -70" stroke="#15803d" strokeWidth="5.5" fill="none" strokeLinecap="round" />
              <path d="M 0 0 Q 14 -28 18 -56" stroke="#166534" strokeWidth="4.5" fill="none" strokeLinecap="round" />
              {/* Lush Leaves with veins */}
              <g transform="translate(-26,-28) rotate(-26)">
                <ellipse rx="21" ry="10.5" fill="#22c55e" stroke="#86efac" strokeWidth="1" />
                <line x1="-18" y1="0" x2="18" y2="0" stroke="#15803d" strokeWidth="1.3" />
              </g>
              <g transform="translate(28,-22) rotate(24)">
                <ellipse rx="20" ry="10" fill="#16a34a" stroke="#86efac" strokeWidth="1" />
                <line x1="-16" y1="0" x2="16" y2="0" stroke="#14532d" strokeWidth="1.3" />
              </g>
              {/* Hydrangea Blossoms */}
              <g transform={`translate(-3, -76) scale(${bloomScale.toFixed(3)})`}>
                {[
                  { cx: -22, cy: -4, r: 15, fill: inZone ? '#60a5fa' : '#38bdf8' },
                  { cx: 18, cy: -6, r: 15, fill: inZone ? '#818cf8' : '#6366f1' },
                  { cx: 0, cy: -20, r: 16, fill: inZone ? '#93c5fd' : '#38bdf8' },
                  { cx: -10, cy: 10, r: 14, fill: '#38bdf8' },
                  { cx: 12, cy: 9, r: 14, fill: '#60a5fa' },
                  { cx: 0, cy: -2, r: 15, fill: inZone ? '#e0f2fe' : '#bae6fd' },
                ].map((petal, idx) => (
                  <g key={idx}>
                    <circle
                      cx={petal.cx}
                      cy={petal.cy}
                      r={petal.r}
                      fill={petal.fill}
                      stroke="#ffffff"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                      opacity={overFlooded ? 0.65 : 0.98}
                    />
                    <circle cx={petal.cx - 3} cy={petal.cy - 3} r="2.2" fill="#ffffff" opacity="0.7" />
                  </g>
                ))}
                {inZone && (
                  <g fill="#fef08a">
                    <path d="M -36 -26 L -34 -32 L -32 -26 L -26 -24 L -32 -22 L -34 -16 L -36 -22 L -42 -24 Z" />
                    <path d="M 32 -20 L 34 -25 L 36 -20 L 41 -18 L 36 -16 L 34 -11 L 32 -16 L 27 -18 Z" />
                  </g>
                )}
              </g>
            </g>
          </g>

          {/* Physical Enamel Watering Can (tilts smoothly when pressed) */}
          <g
            transform={`translate(292, 86) rotate(${isHolding ? -34 : -4})`}
            style={{ transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            {/* Spout & Brass Rose Head */}
            <path d="M -24 8 L -74 -12 L -69 -22 L -20 -5 Z" fill="url(#enamelCan)" stroke="#bae6fd" strokeWidth="1.2" />
            <ellipse cx="-74" cy="-17" rx="7" ry="12" transform="rotate(-24 -74 -17)" fill="url(#brassRim)" />
            {/* Rounded Handle */}
            <path d="M 28 -12 C 52 -12, 52 22, 28 22" fill="none" stroke="#0284c7" strokeWidth="7" strokeLinecap="round" />
            <path d="M 28 -12 C 50 -12, 50 22, 28 22" fill="none" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
            {/* Main Enamel Can Cylinder */}
            <rect x="-26" y="-24" width="58" height="48" rx="10" fill="url(#enamelCan)" stroke="#e0f2fe" strokeOpacity="0.65" strokeWidth="1.4" />
            {/* Top Rim & Specular Highlight */}
            <ellipse cx="3" cy="-23" rx="26" ry="5.5" fill="#0369a1" stroke="#bae6fd" strokeWidth="1.2" />
            <rect x="-18" y="-14" width="8" height="32" rx="4" fill="#ffffff" opacity="0.28" />
          </g>

          {/* Glistening Water Stream & Droplets */}
          {isHolding && (
            <g>
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const t = (dropPhase + i * 0.17) % 1;
                const dx = 222 - t * 44 + Math.sin(i * 2.3) * 9;
                const dy = 96 + t * 62;
                return (
                  <ellipse
                    key={i}
                    cx={dx}
                    cy={dy}
                    rx="3"
                    ry="6"
                    fill="#7dd3fc"
                    opacity={0.95 - t * 0.45}
                  />
                );
              })}
            </g>
          )}

          {/* Brass-Bezel Analog Moisture Hygrometer Mounted on Bench */}
          <g transform="translate(418, 166)">
            <ellipse cx="0" cy="68" rx="44" ry="8" fill="#3f2411" opacity="0.5" />
            <rect x="-14" y="42" width="28" height="26" rx="4" fill="url(#brassRim)" />
            <circle r="60" fill="url(#brassRim)" />
            <circle r="52" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
            <path
              d={describeArc(0, 0, 40, -115, 115)}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d={describeArc(0, 0, 40, valToAngle(config.targetMin), valToAngle(config.targetMax))}
              fill="none"
              stroke="#10b981"
              strokeWidth="10"
              strokeLinecap="round"
            />
            {/* Needle */}
            <g transform={`rotate(${needleAngle})`}>
              <line x1="0" y1="8" x2="0" y2="-38" stroke={inZone ? '#059669' : overFlooded ? '#e11d48' : '#0f172a'} strokeWidth="3.2" strokeLinecap="round" />
              <circle r="6" fill="#0f172a" />
              <circle r="2.2" fill="#facc15" />
            </g>
            {/* Glass Lens Glare */}
            <circle r="52" fill="url(#glassShine)" pointerEvents="none" />
            <text x="0" y="29" textAnchor="middle" className="fill-slate-900 font-mono text-[14px] font-bold">
              {Math.round(level)}%
            </text>
          </g>
        </svg>

        {/* Subtle Floating Diegetic Prompt */}
        <div className="mt-1 text-center text-xs font-medium text-white/90 drop-shadow">
          {isHolding
            ? `Release when the needle enters the green zone (${config.targetMin}–${config.targetMax}%)!`
            : `Click & hold can/pot or press Space · Target ${config.targetMin}–${config.targetMax}%`}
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
