import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateBoutiqueItemSelection,
  evaluateGaugeRelease,
  evaluateWasteBinDrop,
  playMinigameSynthSfx,
  type BoutiqueShowcaseItemSpec,
  type BoutiqueStyleMatchMinigameConfig,
  type EcoWasteSortingMinigameConfig,
  type ResidenceCalibrationMinigameConfig,
  type WasteBinCategory,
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
// 4. House & Apartment Inspector: Brushed-Steel Wall Utility Cabinet w/ Hinged Door
// ============================================================================
export const ResidenceCalibrationSvgBoard: React.FC<{
  config: ResidenceCalibrationMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [doorOpen, setDoorOpen] = useState(false);
  // Start each dial clearly outside its target zone so the player must physically rotate the knob
  const [values, setValues] = useState<number[]>(() =>
    config.channels.map((ch, idx) => (ch.targetMin > 25 ? 12 + idx * 4 : 88 - idx * 4)),
  );
  const [locked, setLocked] = useState<boolean[]>([false, false, false]);
  const [draggingDialIdx, setDraggingDialIdx] = useState<number | null>(null);
  const [tripFlashIdx, setTripFlashIdx] = useState<number | null>(null);

  const dialCentersX = [101, 255, 409];
  const dialCenterY = 122;
  const valToAngle = (v: number) => -125 + (v / 100) * 250;

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 255, y: 122 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 510,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * 296,
    };
  }, []);

  const updateDialFromPointer = useCallback(
    (dialIdx: number, clientX: number, clientY: number) => {
      if (!isPlaying || !doorOpen || locked[dialIdx]) return;
      const pt = clientToSvg(clientX, clientY);
      const dx = pt.x - dialCentersX[dialIdx];
      const dy = pt.y - dialCenterY;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg > 180) deg -= 360;
      const clampedDeg = Math.max(-125, Math.min(125, deg));
      const pct = Math.round(((clampedDeg + 125) / 250) * 100);
      setValues((prev) => {
        if (prev[dialIdx] === pct) return prev;
        const next = [...prev];
        next[dialIdx] = pct;
        return next;
      });
    },
    [clientToSvg, doorOpen, isPlaying, locked],
  );

  const flipBreaker = useCallback(
    (idx: number) => {
      if (!isPlaying || !doorOpen || locked[idx]) return;
      const ch = config.channels[idx];
      const val = values[idx];
      const res = evaluateGaugeRelease(val, ch.targetMin, ch.targetMax);
      if (res.hit) {
        const nextLocked = [...locked];
        nextLocked[idx] = true;
        setLocked(nextLocked);
        if (nextLocked.every(Boolean)) {
          onSuccess();
        } else {
          playMinigameSynthSfx('hit');
        }
      } else {
        setTripFlashIdx(idx);
        window.setTimeout(() => setTripFlashIdx(null), 380);
        onMistake(
          `Breaker ${ch.label} tripped (${val} ${ch.unit}). Turn the dial to the green zone (${ch.targetMin}–${ch.targetMax}) first.`,
        );
      }
    },
    [config.channels, doorOpen, isPlaying, locked, onMistake, onSuccess, values],
  );

  const lockedCount = locked.filter(Boolean).length;

  return (
    <div className="select-none space-y-2">
      <div
        className="relative mx-auto w-full max-w-[520px]"
        style={{ perspective: '1200px' }}
      >
        {/* Physical Brushed-Aluminum Wall Utility Cabinet Interior */}
        <svg
          ref={svgRef}
          viewBox="0 0 510 296"
          className="h-[296px] w-full touch-none drop-shadow-[0_28px_46px_rgba(2,6,23,0.72)]"
          onPointerMove={(e) => {
            if (draggingDialIdx !== null) {
              updateDialFromPointer(draggingDialIdx, e.clientX, e.clientY);
            }
          }}
          onPointerUp={() => setDraggingDialIdx(null)}
          onPointerLeave={() => setDraggingDialIdx(null)}
        >
          <defs>
            <linearGradient id="cabinetSteelOuter" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="35%" stopColor="#94a3b8" />
              <stop offset="72%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="cabinetInnerWell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="gaugeBezelChrome" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="45%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id="gaugeGlassGlare" cx="28%" cy="22%" r="68%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
              <stop offset="52%" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.18" />
            </radialGradient>
            <linearGradient id="knobMetal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>

          {/* Left Heavy Hinges Mounted on Cabinet Edge */}
          <rect x="4" y="54" width="12" height="36" rx="3" fill="#64748b" stroke="#cbd5e1" strokeWidth="1" />
          <rect x="4" y="204" width="12" height="36" rx="3" fill="#64748b" stroke="#cbd5e1" strokeWidth="1" />

          {/* Brushed Aluminum Cabinet Outer Flange */}
          <rect
            x="12"
            y="10"
            width="486"
            height="276"
            rx="18"
            fill="url(#cabinetSteelOuter)"
            stroke="#f8fafc"
            strokeOpacity="0.65"
            strokeWidth="1.8"
          />
          {/* Recessed Steel Utility Cavity */}
          <rect
            x="24"
            y="22"
            width="462"
            height="252"
            rx="12"
            fill="url(#cabinetInnerWell)"
            stroke="#0f172a"
            strokeWidth="2.5"
          />

          {/* 4 Industrial Corner Screws */}
          {[
            [36, 34],
            [474, 34],
            [36, 262],
            [474, 262],
          ].map(([sx, sy], i) => (
            <g key={i} transform={`translate(${sx},${sy})`}>
              <circle r="5" fill="#94a3b8" stroke="#334155" strokeWidth="1.2" />
              <line x1="-2.8" y1="2.2" x2="2.8" y2="-2.2" stroke="#1e293b" strokeWidth="1.5" />
            </g>
          ))}

          {/* 3 Physical Analog Gauge Modules + Knobs + MCB Breakers */}
          {config.channels.map((ch, idx) => {
            const cx = dialCentersX[idx];
            const val = values[idx];
            const isLocked = locked[idx];
            const inZone = val >= ch.targetMin && val <= ch.targetMax;
            const isTripped = tripFlashIdx === idx;
            const angle = valToAngle(val);

            return (
              <g key={ch.id}>
                {/* Brushed Module Bay */}
                <rect
                  x={cx - 70}
                  y="34"
                  width="140"
                  height="228"
                  rx="11"
                  fill="#0f172a"
                  fillOpacity="0.72"
                  stroke={isLocked ? '#34d399' : isTripped ? '#fb7185' : '#64748b'}
                  strokeOpacity={isLocked || isTripped ? 0.95 : 0.45}
                  strokeWidth={isLocked || isTripped ? '2' : '1.4'}
                />

                {/* Top Status Pilot Lamp & Engraved Metal Label */}
                <circle
                  cx={cx - 52}
                  cy="52"
                  r="5.5"
                  fill={isLocked ? '#10b981' : isTripped ? '#f43f5e' : inZone ? '#fbbf24' : '#475569'}
                  stroke="#f8fafc"
                  strokeOpacity="0.55"
                  strokeWidth="1"
                />
                <text
                  x={cx + 6}
                  y="56"
                  textAnchor="middle"
                  className="fill-slate-100 text-[10px] font-semibold tracking-tight"
                >
                  {ch.label.length > 16 ? `${ch.label.slice(0, 15)}…` : ch.label}
                </text>

                {/* Ivory-Faced Analog Glass Gauge + Knurled Rotary Knob */}
                <g
                  transform={`translate(${cx}, ${dialCenterY})`}
                  className={isPlaying && doorOpen && !isLocked ? 'cursor-grab active:cursor-grabbing' : ''}
                  onPointerDown={(e) => {
                    if (!isPlaying || !doorOpen || isLocked) return;
                    e.stopPropagation();
                    playMinigameSynthSfx('click');
                    setDraggingDialIdx(idx);
                    updateDialFromPointer(idx, e.clientX, e.clientY);
                  }}
                >
                  {/* Chrome Outer Bezel */}
                  <circle r="54" fill="url(#gaugeBezelChrome)" />
                  {/* Warm Ivory Dial Face */}
                  <circle r="47" fill="#f8fafc" stroke="#334155" strokeWidth="1.8" />
                  {/* Track Arc */}
                  <path
                    d={describeArc(0, 0, 37, -125, 125)}
                    fill="none"
                    stroke="#cbd5e1"
                    strokeWidth="7.5"
                    strokeLinecap="round"
                  />
                  {/* Emerald Target Zone Arc */}
                  <path
                    d={describeArc(0, 0, 37, valToAngle(ch.targetMin), valToAngle(ch.targetMax))}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="8.5"
                    strokeLinecap="round"
                  />
                  {/* Minor Scale Ticks */}
                  {[0, 25, 50, 75, 100].map((tickV) => {
                    const p1 = polarToCartesian(0, 0, 31, valToAngle(tickV));
                    const p2 = polarToCartesian(0, 0, 42, valToAngle(tickV));
                    return (
                      <line
                        key={tickV}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="#475569"
                        strokeWidth="1.6"
                      />
                    );
                  })}
                  {/* Glass Glare */}
                  <circle r="47" fill="url(#gaugeGlassGlare)" pointerEvents="none" />

                  {/* Knurled Tactile Metallic Rotary Knob */}
                  <g transform={`rotate(${angle})`}>
                    <circle
                      r="23"
                      fill={isLocked ? '#065f46' : 'url(#knobMetal)'}
                      stroke={inZone ? '#34d399' : '#94a3b8'}
                      strokeWidth="2.2"
                    />
                    {/* Knurl Grip Dots */}
                    {[0, 60, 120, 180, 240, 300].map((d) => {
                      const kp = polarToCartesian(0, 0, 17, d);
                      return <circle key={d} cx={kp.x} cy={kp.y} r="1.5" fill="#cbd5e1" opacity="0.55" />;
                    })}
                    {/* Precision Pointer Needle */}
                    <line
                      x1="0"
                      y1="-4"
                      x2="0"
                      y2="-36"
                      stroke={inZone ? '#059669' : '#dc2626'}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <circle cx="0" cy="-14" r="3" fill={inZone ? '#34d399' : '#f8fafc'} />
                  </g>
                </g>

                {/* Recessed Digital Meter LCD */}
                <rect
                  x={cx - 48}
                  y="184"
                  width="96"
                  height="22"
                  rx="5"
                  fill="#020617"
                  stroke="#475569"
                  strokeWidth="1.2"
                />
                <text
                  x={cx}
                  y="199"
                  textAnchor="middle"
                  className={`font-mono text-[11.5px] font-bold ${
                    isLocked ? 'fill-emerald-400' : inZone ? 'fill-emerald-300' : 'fill-sky-300'
                  }`}
                >
                  {val} {ch.unit}
                </text>

                {/* Physical 3D-Shaded MCB Breaker Toggle Switch */}
                <g
                  transform={`translate(${cx}, 233)`}
                  className={isPlaying && doorOpen && !isLocked ? 'cursor-pointer' : ''}
                  onClick={() => flipBreaker(idx)}
                >
                  {/* Breaker Housing */}
                  <rect
                    x="-50"
                    y="-17"
                    width="100"
                    height="34"
                    rx="8"
                    fill={isLocked ? '#059669' : inZone ? '#0284c7' : '#334155'}
                    stroke={isLocked ? '#6ee7b7' : inZone ? '#7dd3fc' : '#64748b'}
                    strokeWidth="1.6"
                  />
                  {/* Sliding Sculpted Switch Lever */}
                  <rect
                    x={isLocked ? 16 : -42}
                    y="-11"
                    width="26"
                    height="22"
                    rx="5"
                    fill="#f8fafc"
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                    style={{ transition: 'x 150ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                  />
                  {/* Tactile Grip Line on Lever */}
                  <line
                    x1={isLocked ? 29 : -29}
                    y1="-6"
                    x2={isLocked ? 29 : -29}
                    y2="6"
                    stroke="#64748b"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <text
                    x={isLocked ? -13 : 14}
                    y="4.5"
                    textAnchor="middle"
                    className={`text-[10.5px] font-bold tracking-wide ${
                      isLocked || inZone ? 'fill-white' : 'fill-slate-200'
                    }`}
                  >
                    {isLocked ? 'ON' : 'LOCK'}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* Physical Hinged Brushed-Steel Cabinet Door (Pull Chrome Handle to Swing Open!) */}
        <button
          type="button"
          onClick={() => {
            if (!doorOpen) {
              playMinigameSynthSfx('click');
              setDoorOpen(true);
            }
          }}
          aria-label="Pull handle to open utility cabinet"
          style={{
            transformOrigin: 'left center',
            transform: doorOpen ? 'rotateY(-118deg)' : 'rotateY(0deg)',
            opacity: doorOpen ? 0 : 1,
            pointerEvents: doorOpen ? 'none' : 'auto',
            transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease',
          }}
          className="absolute inset-x-[2.4%] inset-y-[3.4%] flex items-center justify-between rounded-2xl border-2 border-slate-200/80 bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 px-7 text-left shadow-[inset_0_2px_8px_rgba(255,255,255,0.75),0_20px_40px_rgba(2,6,23,0.55)] cursor-pointer"
        >
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-sky-300 shadow-sm">
              UTILITY PANEL · HANA
            </div>
            <div className="text-xl font-bold tracking-tight text-slate-900">
              Pull Handle to Open Cabinet
            </div>
            <div className="text-xs font-medium text-slate-700">
              Turn all 3 dials to the green zone, then flip each MCB switch
            </div>
            {/* Realistic Stamped Metal Ventilation Louvres */}
            <div className="flex flex-col gap-1.5 pt-2">
              <div className="h-1.5 w-36 rounded-full bg-slate-500/60 shadow-inner" />
              <div className="h-1.5 w-36 rounded-full bg-slate-500/60 shadow-inner" />
              <div className="h-1.5 w-28 rounded-full bg-slate-500/60 shadow-inner" />
            </div>
          </div>

          {/* Sculpted Chrome Industrial Pull Handle */}
          <div className="flex h-32 w-11 flex-col items-center justify-between rounded-2xl border border-white/80 bg-gradient-to-b from-white via-slate-200 to-slate-400 py-3 shadow-[0_8px_20px_rgba(15,23,42,0.35)]">
            <div className="h-2.5 w-2.5 rounded-full bg-slate-500 shadow-inner" />
            <div className="h-16 w-3 rounded-full bg-gradient-to-r from-slate-700 via-slate-500 to-slate-700 shadow-inner" />
            <div className="h-2.5 w-2.5 rounded-full bg-slate-500 shadow-inner" />
          </div>
        </button>
      </div>

      <div className="text-center text-xs font-medium text-white/90 drop-shadow">
        {!doorOpen
          ? 'Click the chrome handle on the right to open the utility panel'
          : `Turn analog dials to green then click LOCK · Calibrated ${lockedCount} / ${config.channels.length}`}
      </div>
    </div>
  );
};

// ============================================================================
// 5. City Eco Cleanup: 3 Sculpted Molded-Plastic Recycling Bins w/ Hinged Lids
// ============================================================================
const ECO_BINS: ReadonlyArray<{
  id: WasteBinCategory;
  keyHint: string;
  label: string;
  x: number;
  gradId: string;
  lidColor: string;
  rimColor: string;
  badgeColor: string;
}> = [
  {
    id: 'plastic',
    keyHint: '1',
    label: 'Plastic',
    x: 100,
    gradId: 'binPlasticGrad',
    lidColor: '#0284c7',
    rimColor: '#7dd3fc',
    badgeColor: '#0369a1',
  },
  {
    id: 'organic',
    keyHint: '2',
    label: 'Organic',
    x: 255,
    gradId: 'binOrganicGrad',
    lidColor: '#059669',
    rimColor: '#6ee7b7',
    badgeColor: '#047857',
  },
  {
    id: 'paper_metal',
    keyHint: '3',
    label: 'Paper & Metal',
    x: 410,
    gradId: 'binPaperGrad',
    lidColor: '#d97706',
    rimColor: '#fde68a',
    badgeColor: '#b45309',
  },
];

const TrashItemSvgArt: React.FC<{ label: string; bin: WasteBinCategory }> = ({ label, bin }) => {
  const lower = label.toLowerCase();
  if (
    bin === 'plastic' ||
    lower.includes('plastic') ||
    lower.includes('bottle') ||
    lower.includes('plastik') ||
    lower.includes('botol')
  ) {
    return (
      <g>
        <rect x="-13" y="-15" width="26" height="35" rx="7" fill="#38bdf8" fillOpacity="0.88" stroke="#e0f2fe" strokeWidth="1.8" />
        <rect x="-7" y="-24" width="14" height="9" rx="2.5" fill="#0284c7" stroke="#f0f9ff" strokeWidth="1.5" />
        <rect x="-13" y="-3" width="26" height="11" fill="#ffffff" fillOpacity="0.82" />
        <rect x="-8" y="-12" width="4" height="26" rx="2" fill="#ffffff" opacity="0.4" />
      </g>
    );
  }
  if (
    bin === 'organic' ||
    lower.includes('leaf') ||
    lower.includes('compost') ||
    lower.includes('peel') ||
    lower.includes('daun') ||
    lower.includes('kompos') ||
    lower.includes('kulit')
  ) {
    return (
      <g>
        <path d="M -20 11 C -20 -15, 11 -24, 20 -11 C 18 11, -5 20, -20 11 Z" fill="#22c55e" stroke="#dcfce7" strokeWidth="1.8" />
        <path d="M -17 10 Q 0 -3 15 -11" stroke="#14532d" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <circle cx="-11" cy="-11" r="6.5" fill="#a3e635" stroke="#ecfccb" strokeWidth="1.2" />
      </g>
    );
  }
  if (lower.includes('can') || lower.includes('kaleng')) {
    return (
      <g>
        <rect x="-14" y="-19" width="28" height="38" rx="6" fill="#ef4444" stroke="#fecaca" strokeWidth="1.8" />
        <ellipse cx="0" cy="-19" rx="14" ry="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" />
        <rect x="-13" y="-4" width="26" height="7" fill="#ffffff" opacity="0.9" />
        <rect x="-9" y="-14" width="4.5" height="28" rx="2" fill="#ffffff" opacity="0.3" />
      </g>
    );
  }
  if (lower.includes('cup') || lower.includes('coffee') || lower.includes('gelas') || lower.includes('kopi')) {
    return (
      <g>
        <polygon points="-15,-14 15,-14 11,20 -11,20" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.8" />
        <rect x="-17" y="-21" width="34" height="8" rx="3.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
        <rect x="-13" y="-3" width="26" height="11" fill="#b45309" />
      </g>
    );
  }
  return (
    <g>
      <rect x="-20" y="-15" width="40" height="30" rx="5" fill="#d97706" stroke="#fef3c7" strokeWidth="1.8" />
      <line x1="-20" y1="-4" x2="20" y2="-4" stroke="#92400e" strokeWidth="2.2" />
      <rect x="-6" y="-15" width="12" height="15" fill="#fef3c7" fillOpacity="0.78" />
    </g>
  );
};

export const EcoWasteSortingSvgBoard: React.FC<{
  config: EcoWasteSortingMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [itemIdx, setItemIdx] = useState(0);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredBin, setHoveredBin] = useState<WasteBinCategory | null>(null);

  const homePos = { x: 255, y: 66 };
  const currentItem = config.items[Math.min(itemIdx, config.items.length - 1)];

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return homePos;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 510,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * 292,
    };
  }, []);

  const detectBinAt = (x: number, y: number): WasteBinCategory | null => {
    if (y < 142) return null;
    for (const bin of ECO_BINS) {
      if (Math.abs(x - bin.x) <= 72) return bin.id;
    }
    return null;
  };

  const handleDropIntoBin = useCallback(
    (binId: WasteBinCategory) => {
      if (!isPlaying || !currentItem) return;
      setDragPos(null);
      setHoveredBin(null);
      if (evaluateWasteBinDrop(currentItem, binId)) {
        if (itemIdx + 1 >= config.items.length) {
          onSuccess();
        } else {
          playMinigameSynthSfx('hit');
          setItemIdx(itemIdx + 1);
        }
      } else {
        const rightBin = ECO_BINS.find((b) => b.id === currentItem.correctBin);
        onMistake(`Wrong bin! "${currentItem.label}" belongs in ${rightBin?.label ?? 'another bin'}.`);
      }
    },
    [config.items.length, currentItem, isPlaying, itemIdx, onMistake, onSuccess],
  );

  useEffect(() => {
    if (!isPlaying) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1') handleDropIntoBin('plastic');
      else if (e.key === '2') handleDropIntoBin('organic');
      else if (e.key === '3') handleDropIntoBin('paper_metal');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDropIntoBin, isPlaying]);

  const itemX = dragPos ? dragPos.x : homePos.x;
  const itemY = dragPos ? dragPos.y : homePos.y;

  return (
    <div className="select-none space-y-2">
      <svg
        ref={svgRef}
        viewBox="0 0 510 292"
        className="h-[292px] w-full touch-none drop-shadow-[0_28px_46px_rgba(2,6,23,0.72)]"
        onPointerMove={(e) => {
          if (!dragPos || !isPlaying) return;
          const pt = clientToSvg(e.clientX, e.clientY);
          setDragPos(pt);
          setHoveredBin(detectBinAt(pt.x, pt.y));
        }}
        onPointerUp={(e) => {
          if (!dragPos || !isPlaying) return;
          const pt = clientToSvg(e.clientX, e.clientY);
          const bin = detectBinAt(pt.x, pt.y);
          if (bin) {
            handleDropIntoBin(bin);
          } else {
            setDragPos(null);
            setHoveredBin(null);
          }
        }}
        onPointerLeave={() => {
          if (dragPos) {
            setDragPos(null);
            setHoveredBin(null);
          }
        }}
      >
        <defs>
          <linearGradient id="binPlasticGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0369a1" />
            <stop offset="30%" stopColor="#38bdf8" />
            <stop offset="65%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0c4a6e" />
          </linearGradient>
          <linearGradient id="binOrganicGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#047857" />
            <stop offset="30%" stopColor="#34d399" />
            <stop offset="65%" stopColor="#059669" />
            <stop offset="100%" stopColor="#064e3b" />
          </linearGradient>
          <linearGradient id="binPaperGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="30%" stopColor="#fbbf24" />
            <stop offset="65%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <radialGradient id="sortingHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
            <stop offset="75%" stopColor="#e2e8f0" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.65" />
          </radialGradient>
        </defs>

        {/* Floating Frosted Sorting Tray Pedestal (No Dark Box!) */}
        <g transform="translate(255, 66)">
          <ellipse cx="0" cy="48" rx="92" ry="12" fill="#020617" opacity="0.34" />
          <rect
            x="-106"
            y="-44"
            width="212"
            height="92"
            rx="46"
            fill="#f8fafc"
            fillOpacity="0.14"
            stroke="#ffffff"
            strokeOpacity="0.45"
            strokeWidth="1.6"
          />
        </g>

        {currentItem && (
          <g transform="translate(255, 128)">
            <rect x="-86" y="-12" width="172" height="24" rx="12" fill="#0f172a" fillOpacity="0.82" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
            <text x="0" y="4" textAnchor="middle" className="fill-white text-[11.5px] font-semibold">
              {currentItem.label}
            </text>
          </g>
        )}

        {/* 3 Glossy Sculpted Molded-Plastic Park Recycling Bins */}
        {ECO_BINS.map((bin) => {
          const isOpen = hoveredBin === bin.id;
          return (
            <g
              key={bin.id}
              transform={`translate(${bin.x}, 220)`}
              className={isPlaying ? 'cursor-pointer' : ''}
              onClick={() => handleDropIntoBin(bin.id)}
              onPointerEnter={() => {
                if (!dragPos && isPlaying) setHoveredBin(bin.id);
              }}
              onPointerLeave={() => {
                if (!dragPos) setHoveredBin(null);
              }}
            >
              {/* Soft Cast Ground Shadow */}
              <ellipse cx="0" cy="54" rx="58" ry="11" fill="#020617" opacity="0.52" />

              {/* Dark Inner Opening Rim (Visible when lid swings open) */}
              <ellipse cx="0" cy="-38" rx="50" ry="9" fill="#020617" stroke={bin.rimColor} strokeWidth="1.5" />

              {/* Tapered Molded Plastic Bin Body */}
              <polygon
                points="-54,-38 54,-38 45,50 -45,50"
                fill={`url(#${bin.gradId})`}
                stroke={isOpen ? '#ffffff' : bin.rimColor}
                strokeWidth={isOpen ? '2.6' : '1.4'}
              />

              {/* Vertical Molded Plastic Structural Ribs & Specular Sheen */}
              <line x1="-26" y1="-26" x2="-22" y2="42" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="4" strokeLinecap="round" />
              <line x1="26" y1="-26" x2="22" y2="42" stroke="#020617" strokeOpacity="0.22" strokeWidth="4" strokeLinecap="round" />

              {/* Recessed Front Label Plaque */}
              <rect x="-42" y="-12" width="84" height="44" rx="8" fill={bin.badgeColor} fillOpacity="0.82" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.2" />
              <text x="0" y="7" textAnchor="middle" className="fill-white text-[12px] font-bold">
                {bin.label}
              </text>
              <text x="0" y="23" textAnchor="middle" className="fill-white/85 font-mono text-[10px] font-semibold">
                Key [{bin.keyHint}]
              </text>

              {/* Sculpted 3D Hinged Plastic Lid (Flips Open on Drag/Hover!) */}
              <g
                transform={`translate(-58, -40) rotate(${isOpen ? -34 : 0})`}
                style={{ transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              >
                <rect
                  x="0"
                  y="-12"
                  width="116"
                  height="14"
                  rx="6"
                  fill={bin.lidColor}
                  stroke="#ffffff"
                  strokeOpacity="0.65"
                  strokeWidth="1.4"
                />
                {/* Glossy Lid Top Handle */}
                <rect x="40" y="-20" width="36" height="8" rx="4" fill={bin.rimColor} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1" />
              </g>
            </g>
          );
        })}

        {/* Tactile Draggable Waste Object */}
        {currentItem && (
          <g
            transform={`translate(${itemX}, ${itemY}) scale(${dragPos ? 1.16 : 1.04})`}
            className={isPlaying ? 'cursor-grab active:cursor-grabbing' : ''}
            onPointerDown={(e) => {
              if (!isPlaying) return;
              e.stopPropagation();
              playMinigameSynthSfx('click');
              setDragPos(clientToSvg(e.clientX, e.clientY));
            }}
          >
            <circle
              r="34"
              fill="url(#sortingHalo)"
              stroke={dragPos ? '#38bdf8' : '#ffffff'}
              strokeWidth={dragPos ? '3' : '2'}
            />
            <TrashItemSvgArt label={currentItem.label} bin={currentItem.correctBin} />
          </g>
        )}
      </svg>

      <div className="text-center text-xs font-medium text-white/90 drop-shadow">
        Drag waste to the matching bin (or click bin / press 1, 2, 3) · Item{' '}
        <span className="font-mono tabular-nums font-semibold text-emerald-300">
          {Math.min(itemIdx + 1, config.items.length)} / {config.items.length}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// 6. Boutique Inventory Runner: Interactive Brass-Trimmed Boutique Showcase
// ============================================================================
function splitLabelIntoTwoLines(label: string, maxCharsPerLine = 17): string[] {
  const words = label.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= 2) return lines;
  return [lines[0], lines.slice(1).join(' ')];
}

function getShortPedestalLabel(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length <= 2) return name;
  const tail = words.slice(-2).join(' ');
  return tail.length <= 15 ? tail : words[words.length - 1];
}

const BoutiqueGarmentSvg: React.FC<{
  item: BoutiqueShowcaseItemSpec;
  size?: number;
}> = ({ item, size = 34 }) => {
  const lower = item.name.toLowerCase();
  const scale = size / 40;
  return (
    <g transform={`scale(${scale})`}>
      {lower.includes('glasses') || lower.includes('shades') || lower.includes('kacamata') ? (
        <>
          {/* Party Sunglasses / Eyewear */}
          <path d="M -17 -5 L -10 -12" stroke={item.secondaryHex} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 17 -5 L 10 -12" stroke={item.secondaryHex} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M -19 -4 L -3 -5 L -4 6 C -5 10, -17 10, -18 5 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M 19 -4 L 3 -5 L 4 6 C 5 10, 17 10, 18 5 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M -3 -4 Q 0 -7 3 -4" fill="none" stroke={item.secondaryHex} strokeWidth="2.2" strokeLinecap="round" />
          {/* Specular Lens Reflections */}
          <line x1="-15" y1="-1" x2="-10" y2="5" stroke="#ffffff" strokeOpacity="0.68" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="7" y1="-1" x2="12" y2="5" stroke="#ffffff" strokeOpacity="0.68" strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : lower.includes('visor') ? (
        <>
          {/* Curved Futuristic Visor */}
          <path
            d="M -17 -3 C -14 -12, 14 -12, 17 -3"
            fill="none"
            stroke={item.secondaryHex}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M -19 -2 C -12 -6, 12 -6, 19 -2 L 16 8 C 8 12, -8 12, -16 8 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M -12 1 Q 0 -2 12 1" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
        </>
      ) : lower.includes('cap') ? (
        <>
          {/* Sport Baseball Cap */}
          <path
            d="M -13 4 C -13 -11, 11 -12, 12 4 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.7"
          />
          <path d="M -1 4 C -1 -7, 3 -10, 5 4" fill="none" stroke={item.secondaryHex} strokeOpacity="0.55" strokeWidth="1.3" />
          <circle cx="0" cy="-9" r="1.8" fill={item.secondaryHex} />
          <path
            d="M -14 4 Q 4 1, 20 7 Q 6 11, -14 6 Z"
            fill={item.secondaryHex}
            stroke={item.swatchHex}
            strokeWidth="1"
          />
        </>
      ) : lower.includes('hat') || lower.includes('topi') ? (
        <>
          {/* Wide-Brim Sun Hat */}
          <ellipse cx="0" cy="7" rx="20" ry="6.5" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.6" />
          <path d="M -11 5 C -11 -11, 11 -11, 11 5 Z" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.6" />
          <path d="M -11 2 Q 0 5 11 2" fill="none" stroke={item.secondaryHex} strokeWidth="3" />
        </>
      ) : lower.includes('clutch') ? (
        <>
          {/* Sleek Evening Envelope Clutch */}
          <rect x="-18" y="-8" width="36" height="20" rx="4" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.8" />
          <path d="M -17 -7 L 0 4 L 17 -7" fill="none" stroke={item.secondaryHex} strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="0" cy="4" r="2.2" fill="#fef08a" stroke={item.secondaryHex} strokeWidth="1" />
        </>
      ) : lower.includes('crossbody') ? (
        <>
          {/* Crossbody Saddle Bag */}
          <path d="M -12 -6 C -14 -20, 14 -20, 12 -6" fill="none" stroke={item.secondaryHex} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="-14" y="-6" width="28" height="20" rx="6" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.8" />
          <path d="M -14 -2 C -6 6, 6 6, 14 -2" fill="none" stroke={item.secondaryHex} strokeWidth="1.7" />
          <rect x="-2.5" y="1" width="5" height="6" rx="1.5" fill={item.secondaryHex} />
        </>
      ) : lower.includes('bag') || lower.includes('tote') || lower.includes('tas') ? (
        <>
          {/* Structured Tote Bag */}
          <path d="M -7 -10 C -7 -19, 7 -19, 7 -10" fill="none" stroke={item.secondaryHex} strokeWidth="2.6" />
          <rect x="-14" y="-10" width="28" height="24" rx="4" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.8" />
          <line x1="-14" y1="-2" x2="14" y2="-2" stroke={item.secondaryHex} strokeWidth="1.4" />
        </>
      ) : lower.includes('boots') ? (
        <>
          {/* Tall Winter Boots */}
          <path
            d="M -14 -14 L -2 -14 L -1 1 L 15 5 C 18 7, 18 12, 14 12 L -15 12 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <rect x="-14.5" y="-14" width="13" height="4.5" rx="1.5" fill={item.secondaryHex} />
          <line x1="-15" y1="12" x2="17" y2="12" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : lower.includes('loafers') || lower.includes('shoes') || lower.includes('sepatu') ? (
        <>
          {/* Sleek Suede Loafer */}
          <path
            d="M -17 9 L -16 -3 L -6 -3 C -1 3, 7 3, 17 5 C 19 8, 17 11, 13 11 L -17 11 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M -5 2 L 6 4" stroke={item.secondaryHex} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="-17" y1="11.5" x2="16" y2="11.5" stroke="#292524" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : lower.includes('scarf') || lower.includes('syal') ? (
        <>
          {/* Draped Silk Scarf */}
          <path d="M -14 -8 C -4 -14, 10 -12, 14 -4 C 14 4, 2 8, -10 4 Z" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.6" />
          <rect x="4" y="-2" width="8" height="18" rx="3" fill={item.swatchHex} stroke={item.secondaryHex} strokeWidth="1.4" />
          <line x1="8" y1="1" x2="8" y2="14" stroke={item.secondaryHex} strokeOpacity="0.45" strokeWidth="1.2" />
        </>
      ) : lower.includes('shorts') ? (
        <>
          {/* Surf / Casual Shorts */}
          <rect x="-14" y="-12" width="28" height="5" rx="2" fill={item.secondaryHex} />
          <path
            d="M -14 -7 L 14 -7 L 17 13 L 3 13 L 0 2 L -3 13 L -17 13 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="-1" y1="-9" x2="-3" y2="-3" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="1" y1="-9" x2="3" y2="-3" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : lower.includes('parka') ? (
        <>
          {/* Hooded Parka */}
          <path d="M -8 -17 C -4 -21, 4 -21, 8 -17 L 10 -12 L -10 -12 Z" fill={item.secondaryHex} />
          <path
            d="M -10 -13 L 10 -13 L 19 -3 L 15 5 L 12 2 L 12 16 L -12 16 L -12 2 L -15 5 L -19 -3 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="0" y1="-12" x2="0" y2="16" stroke={item.secondaryHex} strokeWidth="1.8" />
          <rect x="-9" y="5" width="6" height="6" rx="1" fill={item.secondaryHex} fillOpacity="0.45" />
          <rect x="3" y="5" width="6" height="6" rx="1" fill={item.secondaryHex} fillOpacity="0.45" />
        </>
      ) : lower.includes('blazer') ? (
        <>
          {/* Tailored Blazer */}
          <path
            d="M -10 -15 L 10 -15 L 19 -4 L 14 4 L 11 1 L 11 16 L -11 16 L -11 1 L -14 4 L -19 -4 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polygon points="-5,-15 0,-2 5,-15" fill="#f8fafc" fillOpacity="0.88" />
          <path d="M -7 -15 L -1 -2 L -7 -4 Z" fill={item.secondaryHex} />
          <path d="M 7 -15 L 1 -2 L 7 -4 Z" fill={item.secondaryHex} />
          <circle cx="0" cy="3" r="1.4" fill={item.secondaryHex} />
          <circle cx="0" cy="9" r="1.4" fill={item.secondaryHex} />
        </>
      ) : lower.includes('jacket') ? (
        <>
          {/* Leather Moto Jacket */}
          <path
            d="M -10 -15 L 10 -15 L 19 -4 L 14 4 L 11 1 L 11 15 L -11 15 L -11 1 L -14 4 L -19 -4 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="-3" y1="-12" x2="4" y2="14" stroke={item.secondaryHex} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M -8 -14 L -2 -6 L -8 -5 Z" fill={item.secondaryHex} />
          <rect x="-11" y="12" width="22" height="3" rx="1" fill={item.secondaryHex} />
        </>
      ) : lower.includes('cardigan') ? (
        <>
          {/* Knit Buttoned Cardigan */}
          <path
            d="M -10 -15 L 10 -15 L 19 -4 L 14 4 L 11 1 L 11 16 L -11 16 L -11 1 L -14 4 L -19 -4 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polyline points="-5,-15 0,-3 5,-15" fill="none" stroke={item.secondaryHex} strokeWidth="1.6" />
          <line x1="0" y1="-3" x2="0" y2="16" stroke={item.secondaryHex} strokeWidth="1.4" />
          <circle cx="0" cy="1" r="1.4" fill={item.secondaryHex} />
          <circle cx="0" cy="6.5" r="1.4" fill={item.secondaryHex} />
          <circle cx="0" cy="12" r="1.4" fill={item.secondaryHex} />
        </>
      ) : (
        <>
          {/* Collared Button-Down Shirt */}
          <path
            d="M -10 -16 L 10 -16 L 20 -6 L 14 2 L 11 -1 L 11 16 L -11 16 L -11 -1 L -14 2 L -20 -6 Z"
            fill={item.swatchHex}
            stroke={item.secondaryHex}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polyline points="-6,-16 0,-10 6,-16" fill="none" stroke={item.secondaryHex} strokeWidth="1.5" />
          <line x1="0" y1="-10" x2="0" y2="15" stroke={item.secondaryHex} strokeWidth="1.4" />
        </>
      )}
    </g>
  );
};

interface BoutiqueDragState {
  item: BoutiqueShowcaseItemSpec;
  startClientX: number;
  startClientY: number;
  x: number;
  y: number;
  moved: boolean;
}

export const BoutiqueStyleMatchSvgBoard: React.FC<{
  config: BoutiqueStyleMatchMinigameConfig;
  isPlaying: boolean;
  onMistake: (reason: string) => void;
  onSuccess: () => void;
}> = ({ config, isPlaying, onMistake, onSuccess }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [pedestalSlots, setPedestalSlots] = useState<Array<BoutiqueShowcaseItemSpec | null>>([
    null,
    null,
    null,
  ]);
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const [dragState, setDragState] = useState<BoutiqueDragState | null>(null);
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [sparkSlotIdx, setSparkSlotIdx] = useState<number | null>(null);
  const [errorSlotIdx, setErrorSlotIdx] = useState<number | null>(null);

  const pedestalXs = [102, 255, 408];
  const placedItems = pedestalSlots.filter((x): x is BoutiqueShowcaseItemSpec => x !== null);
  const placedIds = new Set(placedItems.map((i) => i.id));

  const resolveOpenSlot = useCallback(
    (preferredIdx?: number | null): number => {
      if (
        preferredIdx !== null &&
        preferredIdx !== undefined &&
        preferredIdx >= 0 &&
        preferredIdx < 3 &&
        pedestalSlots[preferredIdx] === null
      ) {
        return preferredIdx;
      }
      if (pedestalSlots[activeSlotIdx] === null) return activeSlotIdx;
      const firstEmpty = pedestalSlots.findIndex((s) => s === null);
      return firstEmpty >= 0 ? firstEmpty : 0;
    },
    [activeSlotIdx, pedestalSlots],
  );

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 255, y: 160 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 510,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * 320,
    };
  }, []);

  const detectPedestalAt = useCallback(
    (x: number, y: number): number | null => {
      if (y > 176) return null;
      let bestIdx: number | null = null;
      let bestDist = 78;
      for (let i = 0; i < pedestalXs.length; i++) {
        if (pedestalSlots[i] !== null) continue;
        const dist = Math.abs(x - pedestalXs[i]);
        if (dist <= bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [pedestalSlots],
  );

  const attemptPlaceOnPedestal = useCallback(
    (item: BoutiqueShowcaseItemSpec, preferredSlot?: number | null) => {
      if (!isPlaying || placedIds.has(item.id) || rejectedIds.has(item.id)) return;
      const targetSlot = resolveOpenSlot(preferredSlot);

      if (evaluateBoutiqueItemSelection(item)) {
        const nextSlots = [...pedestalSlots];
        nextSlots[targetSlot] = item;
        setPedestalSlots(nextSlots);
        const nextEmpty = nextSlots.findIndex((s) => s === null);
        if (nextEmpty >= 0) setActiveSlotIdx(nextEmpty);
        setSparkSlotIdx(targetSlot);
        window.setTimeout(() => setSparkSlotIdx((cur) => (cur === targetSlot ? null : cur)), 520);

        const filledCount = nextSlots.filter(Boolean).length;
        if (filledCount >= config.requiredMatches) {
          onSuccess();
        } else {
          playMinigameSynthSfx('hit');
        }
      } else {
        const nextRej = new Set(rejectedIds);
        nextRej.add(item.id);
        setRejectedIds(nextRej);
        setErrorSlotIdx(targetSlot);
        window.setTimeout(() => setErrorSlotIdx((cur) => (cur === targetSlot ? null : cur)), 460);
        onMistake(item.mismatchReason || `"${item.name}" does not match the display theme.`);
      }
    },
    [
      config.requiredMatches,
      isPlaying,
      onMistake,
      onSuccess,
      pedestalSlots,
      placedIds,
      rejectedIds,
      resolveOpenSlot,
    ],
  );

  useEffect(() => {
    if (!dragState || !isPlaying) return;

    const handleMove = (e: PointerEvent) => {
      const pt = clientToSvg(e.clientX, e.clientY);
      const dist = Math.hypot(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY);
      const moved = dragState.moved || dist >= 7;
      setDragState((prev) => (prev ? { ...prev, x: pt.x, y: pt.y, moved } : null));
      if (moved) {
        setHoveredSlotIdx(detectPedestalAt(pt.x, pt.y));
      }
    };

    const handleUp = (e: PointerEvent) => {
      const pt = clientToSvg(e.clientX, e.clientY);
      if (!dragState.moved) {
        attemptPlaceOnPedestal(dragState.item, activeSlotIdx);
      } else {
        const dropSlot = detectPedestalAt(pt.x, pt.y);
        if (dropSlot !== null) {
          attemptPlaceOnPedestal(dragState.item, dropSlot);
        }
      }
      setDragState(null);
      setHoveredSlotIdx(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [
    activeSlotIdx,
    attemptPlaceOnPedestal,
    clientToSvg,
    detectPedestalAt,
    dragState,
    isPlaying,
  ]);

  const focusedSlot = resolveOpenSlot(null);

  return (
    <div className="select-none space-y-2">
      {/* Theme Brief Prompt */}
      <div className="text-center text-xs font-medium text-white/95 drop-shadow">
        {config.themeBrief}
      </div>

      {/* Unified Interactive SVG Boutique Display Window & Velvet Stock Tray */}
      <svg
        ref={svgRef}
        viewBox="0 0 510 320"
        className="h-[320px] w-full touch-none drop-shadow-[0_26px_42px_rgba(2,6,23,0.68)]"
      >
        <defs>
          <linearGradient id="brassFrame" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="32%" stopColor="#d4af37" />
            <stop offset="68%" stopColor="#f5d08a" />
            <stop offset="100%" stopColor="#854d0e" />
          </linearGradient>
          <linearGradient id="boutiqueBackdrop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fefce8" />
            <stop offset="65%" stopColor="#f5efe6" />
            <stop offset="100%" stopColor="#e7dcc8" />
          </linearGradient>
          <linearGradient id="warmSpot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="activeSpot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#facc15" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="errorSpot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fb7185" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="travertineBlock" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="100%" stopColor="#d6c7b2" />
          </linearGradient>
          <linearGradient id="windowGlassSheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
            <stop offset="28%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="velvetTrayBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c1917" />
            <stop offset="100%" stopColor="#0c0a09" />
          </linearGradient>
          <radialGradient id="dragItemHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.98" />
            <stop offset="75%" stopColor="#fde68a" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.82" />
          </radialGradient>
        </defs>

        {/* Brushed Champagne-Brass Display Frame */}
        <rect x="6" y="4" width="498" height="166" rx="16" fill="url(#brassFrame)" />
        {/* Warm Ivory Boutique Interior */}
        <rect
          x="15"
          y="13"
          width="480"
          height="148"
          rx="11"
          fill="url(#boutiqueBackdrop)"
          stroke="#a16207"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />

        {/* Brass Spotlight Track Bar */}
        <rect x="56" y="34" width="398" height="4" rx="2" fill="#78350f" fillOpacity="0.45" />

        {/* Engraved Theme Plaque Centered on Upper Valance */}
        <rect x="120" y="14" width="270" height="20" rx="5" fill="#292524" />
        <text
          x="255"
          y="27.5"
          textAnchor="middle"
          className="fill-amber-200 text-[10px] font-semibold tracking-wide"
        >
          {config.themeTitle.toUpperCase()} · {placedItems.length} / {config.requiredMatches}
        </text>

        {/* 3 Interactive Track Spotlights + Travertine Display Pedestals */}
        {[0, 1, 2].map((slotIdx) => {
          const sx = pedestalXs[slotIdx];
          const placed = pedestalSlots[slotIdx];
          const isDropHover = dragState?.moved && hoveredSlotIdx === slotIdx;
          const isError = errorSlotIdx === slotIdx;
          const isSpark = sparkSlotIdx === slotIdx;
          const isTarget = !placed && focusedSlot === slotIdx;

          const coneGrad = isError
            ? 'url(#errorSpot)'
            : isDropHover || isTarget
              ? 'url(#activeSpot)'
              : 'url(#warmSpot)';

          return (
            <g
              key={slotIdx}
              role={!placed ? 'button' : undefined}
              tabIndex={!placed && isPlaying ? 0 : -1}
              aria-label={
                placed
                  ? `Pedestal ${slotIdx + 1}: ${placed.name}`
                  : `Target Pedestal ${slotIdx + 1}`
              }
              className={!placed && isPlaying ? 'cursor-pointer' : ''}
              onClick={() => {
                if (!isPlaying || placed) return;
                playMinigameSynthSfx('click');
                setActiveSlotIdx(slotIdx);
              }}
              onKeyDown={(e) => {
                if (!isPlaying || placed) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  playMinigameSynthSfx('click');
                  setActiveSlotIdx(slotIdx);
                }
              }}
            >
              {/* Recessed Brass Track Spotlight Fixture */}
              <rect
                x={sx - 12}
                y="32"
                width="24"
                height="9"
                rx="3"
                fill={isDropHover || isTarget ? '#d97706' : '#57534e'}
                stroke="#fef08a"
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <ellipse
                cx={sx}
                cy="41"
                rx="8"
                ry="2.5"
                fill={isError ? '#fb7185' : '#fef08a'}
              />

              {/* Interactive Spotlight Beam */}
              <polygon
                points={`${sx - 11},41 ${sx + 11},41 ${sx + (isDropHover ? 60 : 54)},126 ${sx - (isDropHover ? 60 : 54)},126`}
                fill={coneGrad}
                style={{ transition: 'opacity 150ms ease' }}
              />

              {/* Target Drop Halo on Empty Pedestal */}
              {!placed && (isDropHover || isTarget) && (
                <ellipse
                  cx={sx}
                  cy="123"
                  rx="42"
                  ry="8"
                  fill="none"
                  stroke={isDropHover ? '#d97706' : '#f59e0b'}
                  strokeOpacity={isDropHover ? 0.95 : 0.65}
                  strokeWidth={isDropHover ? '2.2' : '1.4'}
                  strokeDasharray="4 3"
                />
              )}

              {/* Travertine Stone Pedestal */}
              <ellipse cx={sx} cy="147" rx="53" ry="6.5" fill="#78716c" opacity="0.26" />
              <rect
                x={sx - 50}
                y="123"
                width="100"
                height="22"
                rx="5"
                fill="url(#travertineBlock)"
                stroke={
                  isError
                    ? '#e11d48'
                    : placed
                      ? '#059669'
                      : isDropHover
                        ? '#d97706'
                        : isTarget
                          ? '#f59e0b'
                          : '#b45309'
                }
                strokeOpacity={placed || isDropHover || isError ? 0.92 : 0.4}
                strokeWidth={placed || isDropHover || isError ? '2' : '1.4'}
              />

              {/* Front Brass Nameplate */}
              <rect
                x={sx - 42}
                y="128"
                width="84"
                height="12"
                rx="3"
                fill={placed ? '#064e3b' : '#292524'}
                fillOpacity={placed ? 0.92 : 0.85}
              />
              <text
                x={sx}
                y="137"
                textAnchor="middle"
                className={`text-[8.2px] font-semibold ${
                  placed
                    ? 'fill-emerald-200'
                    : isDropHover
                      ? 'fill-amber-300'
                      : 'fill-stone-300'
                }`}
              >
                {placed
                  ? getShortPedestalLabel(placed.name)
                  : isDropHover
                    ? 'Release to Style'
                    : `Pedestal ${slotIdx + 1}`}
              </text>

              {/* Placed Garment OR Empty Drop Prompt */}
              {placed ? (
                <g transform={`translate(${sx}, 86) scale(${isSpark ? 1.12 : 1})`}>
                  <BoutiqueGarmentSvg item={placed} size={52} />
                  {isSpark && (
                    <g stroke="#10b981" strokeWidth="2" strokeLinecap="round">
                      <line x1="-26" y1="-16" x2="-34" y2="-22" />
                      <line x1="26" y1="-16" x2="34" y2="-22" />
                      <line x1="0" y1="-28" x2="0" y2="-36" />
                      <line x1="-28" y1="6" x2="-36" y2="8" />
                      <line x1="28" y1="6" x2="36" y2="8" />
                    </g>
                  )}
                </g>
              ) : (
                <g transform={`translate(${sx}, 88)`} opacity={isDropHover ? 0.95 : 0.52}>
                  <circle
                    r="16"
                    fill="#ffffff"
                    fillOpacity={isDropHover ? 0.65 : 0.35}
                    stroke={isDropHover ? '#d97706' : '#a8a29e'}
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="-5"
                    y1="0"
                    x2="5"
                    y2="0"
                    stroke={isDropHover ? '#b45309' : '#78716c'}
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <line
                    x1="0"
                    y1="-5"
                    x2="0"
                    y2="5"
                    stroke={isDropHover ? '#b45309' : '#78716c'}
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Diagonal Window Glass Reflection Overlay */}
        <path
          d="M 16 14 L 166 14 L 88 160 L 16 160 Z"
          fill="url(#windowGlassSheen)"
          pointerEvents="none"
        />

        {/* Lower Velvet Boutique Stock Tray */}
        <rect
          x="6"
          y="178"
          width="498"
          height="136"
          rx="14"
          fill="url(#velvetTrayBg)"
          stroke="#d4af37"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* 6 Tactile Garment Cards inside Velvet Stock Tray (2 rows x 3 cols) */}
        {config.items.map((item, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const cardX = 14 + col * 164;
          const cardY = 187 + row * 63;
          const isPlaced = placedIds.has(item.id);
          const isRejected = rejectedIds.has(item.id);
          const isDraggingThis = dragState?.moved && dragState.item.id === item.id;
          const isHovered = hoveredItemId === item.id && !isPlaced && !isRejected;
          const interactive = isPlaying && !isPlaced && !isRejected;
          const nameLines = splitLabelIntoTwoLines(item.name, 17);

          return (
            <g
              key={item.id}
              transform={`translate(${cardX}, ${cardY})`}
              role="button"
              tabIndex={interactive ? 0 : -1}
              aria-label={`${item.name} (${item.styleTag})`}
              className={
                interactive
                  ? isDraggingThis
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-default'
              }
              opacity={isRejected ? 0.42 : isDraggingThis ? 0.35 : 1}
              onPointerEnter={() => {
                if (interactive) setHoveredItemId(item.id);
              }}
              onPointerLeave={() => {
                if (hoveredItemId === item.id) setHoveredItemId(null);
              }}
              onPointerDown={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                playMinigameSynthSfx('click');
                const pt = clientToSvg(e.clientX, e.clientY);
                setDragState({
                  item,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  x: pt.x,
                  y: pt.y,
                  moved: false,
                });
              }}
              onKeyDown={(e) => {
                if (!interactive) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  attemptPlaceOnPedestal(item, activeSlotIdx);
                }
              }}
            >
              <rect
                x="0"
                y="0"
                width="154"
                height="55"
                rx="10"
                fill={
                  isPlaced
                    ? '#064e3b'
                    : isRejected
                      ? '#4c0519'
                      : isHovered
                        ? '#292524'
                        : '#1c1917'
                }
                stroke={
                  isPlaced
                    ? '#34d399'
                    : isRejected
                      ? '#fb7185'
                      : isHovered
                        ? '#fbbf24'
                        : '#d4af37'
                }
                strokeOpacity={isPlaced || isHovered ? 0.9 : 0.38}
                strokeWidth={isPlaced || isHovered ? '1.8' : '1.2'}
              />

              {/* Swatch Tile */}
              <rect
                x="7"
                y="6.5"
                width="42"
                height="42"
                rx="8"
                fill="#fffbeb"
                stroke="#d4af37"
                strokeOpacity="0.4"
                strokeWidth="1"
              />
              <g transform="translate(28, 27.5)">
                <BoutiqueGarmentSvg item={item} size={32} />
              </g>

              {/* Wrapped 1-2 Line Garment Name + Style Tag (Zero Truncation!) */}
              {nameLines.length === 1 ? (
                <>
                  <text x="56" y="23" className="fill-white text-[9.6px] font-semibold">
                    {nameLines[0]}
                  </text>
                  <text x="56" y="38" className="fill-amber-200/80 text-[8.5px]">
                    {item.styleTag}
                  </text>
                </>
              ) : (
                <>
                  <text x="56" y="18" className="fill-white text-[9.5px] font-semibold">
                    {nameLines[0]}
                  </text>
                  <text x="56" y="30" className="fill-white text-[9.5px] font-semibold">
                    {nameLines[1]}
                  </text>
                  <text x="56" y="43.5" className="fill-amber-200/80 text-[8.4px]">
                    {item.styleTag}
                  </text>
                </>
              )}

              {/* Placed Check / Rejected Cross Stamp */}
              {isPlaced && (
                <g transform="translate(141, 11)">
                  <circle r="6" fill="#10b981" />
                  <path
                    d="M -2.6 0.2 L -0.7 2.2 L 2.8 -2"
                    fill="none"
                    stroke="#022c22"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
              {isRejected && (
                <g transform="translate(141, 11)">
                  <circle r="6" fill="#e11d48" />
                  <path
                    d="M -2.2 -2.2 L 2.2 2.2 M 2.2 -2.2 L -2.2 2.2"
                    fill="none"
                    stroke="#fff1f2"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Floating Dragged Garment Ghost Preview Following Pointer */}
        {dragState?.moved && (
          <g transform={`translate(${dragState.x}, ${dragState.y}) scale(1.16)`} pointerEvents="none">
            <circle
              r="28"
              fill="url(#dragItemHalo)"
              stroke={hoveredSlotIdx !== null ? '#10b981' : '#f59e0b'}
              strokeWidth="2.4"
            />
            <BoutiqueGarmentSvg item={dragState.item} size={42} />
          </g>
        )}
      </svg>

      {/* Interactive Control Hint */}
      <div className="text-center text-xs font-medium text-white/90 drop-shadow">
        Drag any item onto a pedestal, or click a pedestal &amp; item ·{' '}
        <span className="font-mono tabular-nums font-semibold text-amber-300">
          {placedItems.length} / {config.requiredMatches} styled
        </span>
      </div>
    </div>
  );
};
