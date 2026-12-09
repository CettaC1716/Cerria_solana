import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  formatPassportCurrency,
  type CitizenPassportTheme,
  type PassportDisplayCurrency,
} from '../lib/citizenPassport';

/**
 * Reusable Verified Collector Checkmark Badge (Solana #14F195 -> #9945FF scallop seal).
 * Shown beside the player's name in HUD, Profile, Chat, and Collection Pass once minted.
 */
export const VerifiedCitizenBadge: React.FC<{
  size?: 'xs' | 'sm' | 'md';
  title?: string;
  className?: string;
}> = ({
  size = 'sm',
  title = 'Verified Collector (Solana × CoinGecko Collection Pass)',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `cerria-verified-${uid}`;
  const dim = size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';

  return (
    <span
      title={title}
      aria-label="Verified Collector"
      data-verified-citizen-badge="true"
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg viewBox="0 0 24 24" className={dim} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14F195" />
            <stop offset="52%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#9945FF" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8l2.55 1.85 3.12-.32 1.02 2.98 2.84 1.38-.66 3.07 1.72 2.63-2.1 2.34.18 3.14-3.04.86-1.52 2.76-3.04-.82L12 22.8l-2.07-1.93-3.04.82-1.52-2.76-3.04-.86.18-3.14-2.1-2.34 1.72-2.63-.66-3.07 2.84-1.38 1.02-2.98 3.12.32L12 1.8z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M8.4 12.2l2.35 2.35 4.95-5.15"
          stroke="#ffffff"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

export interface CitizenPassportCardArtworkProps {
  displayName: string;
  avatarUrl: string;
  roleLabel: string;
  serialId: string;
  netWorthUsd: number;
  fxRate: number;
  displayCurrency: PassportDisplayCurrency;
  theme: CitizenPassportTheme;
  isVerified: boolean;
  showAchievementBadge: boolean;
  achievementTitle?: string;
  qrDataUri?: string;
  compact?: boolean;
}

const THEME_STYLES: Record<
  CitizenPassportTheme,
  {
    ambientGlow: string;
    lowerFrameGrad: string;
    lowerSurfaceBg: string;
    seamGlow: string;
    recessPill: string;
    lowerInk: string;
    lowerMutedInk: string;
    lowerRule: string;
    sparkStroke: string;
    portraitRim: string;
    medallionGrad: string;
    tabAccentBg: string;
  }
> = {
  solana_iridescent: {
    ambientGlow: 'bg-[radial-gradient(circle_at_50%_60%,rgba(20,241,149,0.52),rgba(153,69,255,0.34),transparent_74%)]',
    lowerFrameGrad: 'bg-[linear-gradient(135deg,#14F195_0%,#38BDF8_48%,#9945FF_100%)]',
    lowerSurfaceBg:
      'bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,255,255,0.45)_0%,transparent_58%),linear-gradient(135deg,#6BF5CB_0%,#66DEC9_38%,#86B7FA_74%,#B197FC_100%)]',
    seamGlow: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,255,255,0.88)_0%,rgba(20,241,149,0.7)_42%,transparent_75%)]',
    recessPill: 'bg-slate-950/10 border-slate-950/22 text-slate-950 shadow-[inset_0_2px_4px_rgba(15,23,42,0.16)]',
    lowerInk: 'text-slate-950',
    lowerMutedInk: 'text-slate-900/75',
    lowerRule: 'border-slate-950/20',
    sparkStroke: '#0F172A',
    portraitRim: 'bg-[linear-gradient(145deg,#14F195_0%,#FFFFFF_50%,#9945FF_100%)]',
    medallionGrad: 'from-[#14F195] via-[#38BDF8] to-[#9945FF]',
    tabAccentBg: 'text-slate-900',
  },
  coingecko_meadow: {
    ambientGlow: 'bg-[radial-gradient(circle_at_50%_60%,rgba(20,241,149,0.58),rgba(101,184,40,0.4),transparent_74%)]',
    lowerFrameGrad: 'bg-[linear-gradient(135deg,#14F195_0%,#65B828_55%,#0EA571_100%)]',
    lowerSurfaceBg:
      'bg-[radial-gradient(ellipse_at_50%_0%,rgba(204,255,220,0.6)_0%,transparent_58%),linear-gradient(138deg,#22EA9B_0%,#42D674_44%,#70CE42_82%,#16B877_100%)]',
    seamGlow: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(217,255,232,0.92)_0%,rgba(20,241,149,0.82)_44%,transparent_76%)]',
    recessPill: 'bg-emerald-950/12 border-emerald-950/24 text-emerald-950 shadow-[inset_0_2px_4px_rgba(6,78,59,0.2)]',
    lowerInk: 'text-emerald-950',
    lowerMutedInk: 'text-emerald-950/75',
    lowerRule: 'border-emerald-950/20',
    sparkStroke: '#022C22',
    portraitRim: 'bg-[linear-gradient(145deg,#D9FFE8_0%,#14F195_50%,#059669_100%)]',
    medallionGrad: 'from-[#8DC63F] via-[#36D97C] to-[#0D9488]',
    tabAccentBg: 'text-emerald-950',
  },
  midnight_auroral: {
    ambientGlow: 'bg-[radial-gradient(circle_at_50%_60%,rgba(20,241,149,0.42),rgba(153,69,255,0.45),transparent_75%)]',
    lowerFrameGrad: 'bg-[linear-gradient(135deg,#14F195_0%,#38BDF8_50%,#9945FF_100%)]',
    lowerSurfaceBg:
      'bg-[radial-gradient(ellipse_at_50%_0%,rgba(20,241,149,0.34)_0%,transparent_54%),linear-gradient(142deg,#0C1A24_0%,#112736_48%,#1E163B_100%)]',
    seamGlow: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(20,241,149,0.75)_0%,rgba(153,69,255,0.4)_48%,transparent_76%)]',
    recessPill: 'bg-white/10 border-[#14F195]/45 text-[#7CF9CE] shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]',
    lowerInk: 'text-white',
    lowerMutedInk: 'text-slate-300',
    lowerRule: 'border-white/18',
    sparkStroke: '#14F195',
    portraitRim: 'bg-[linear-gradient(145deg,#14F195_0%,#38BDF8_50%,#9945FF_100%)]',
    medallionGrad: 'from-[#9945FF] via-[#38BDF8] to-[#14F195]',
    tabAccentBg: 'text-slate-900',
  },
};

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2];

/** Canonical landscape design dimensions so compact/narrow previews never squish into a square */
const CANONICAL_LANDSCAPE_WIDTH = 520;
const FALLBACK_LANDSCAPE_HEIGHT = 338;

export const CitizenPassportCardArtwork: React.FC<CitizenPassportCardArtworkProps> = ({
  displayName,
  avatarUrl,
  roleLabel,
  serialId,
  netWorthUsd,
  fxRate,
  displayCurrency,
  theme,
  isVerified,
  showAchievementBadge,
  achievementTitle = 'Genesis Collector',
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const t = THEME_STYLES[theme] ?? THEME_STYLES.solana_iridescent;
  const formattedNetWorth = formatPassportCurrency(netWorthUsd, fxRate, displayCurrency);
  const serialSuffix = serialId.split('-').pop()?.slice(0, 4) || '001';
  const sealPathId = `passport-seal-${uid}`;
  const sparkGradId = `passport-spark-${uid}`;

  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [naturalHeight, setNaturalHeight] = useState<number>(FALLBACK_LANDSCAPE_HEIGHT);

  useLayoutEffect(() => {
    const outerEl = outerRef.current;
    if (!outerEl) return;

    const measure = () => {
      const nextWidth = outerEl.clientWidth;
      if (nextWidth > 0) {
        setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 0.5 ? nextWidth : prev));
      }
      const innerEl = innerRef.current;
      if (innerEl && innerEl.offsetHeight > 0) {
        const nextHeight = innerEl.offsetHeight;
        setNaturalHeight((prev) => (Math.abs(prev - nextHeight) > 0.5 ? nextHeight : prev));
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(outerEl);
    if (innerRef.current) ro.observe(innerRef.current);
    return () => ro.disconnect();
  }, [compact, showAchievementBadge, displayName, formattedNetWorth]);

  // Scale proportionally from the canonical 520px landscape chassis whenever rendered in any
  // container narrower than 520px (Marketplace rail, listing cards, Backpack, narrow viewports)
  // so the card always keeps its authentic ~1.54:1 landscape silhouette.
  const shouldScaleLandscape =
    containerWidth > 0 ? containerWidth < CANONICAL_LANDSCAPE_WIDTH : compact;
  const effectiveScale =
    shouldScaleLandscape && containerWidth > 0
      ? Math.min(1, containerWidth / CANONICAL_LANDSCAPE_WIDTH)
      : 1;
  const scaledHeight =
    shouldScaleLandscape && containerWidth > 0
      ? Math.ceil(naturalHeight * effectiveScale)
      : undefined;

  const cardBody = (
    <div
      ref={innerRef}
      data-citizen-passport-card="true"
      data-passport-theme={theme}
      className={`relative select-none px-1.5 pb-1.5 ${
        shouldScaleLandscape ? 'w-[520px]' : 'w-full'
      }`}
      style={
        shouldScaleLandscape
          ? {
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
            }
          : undefined
      }
    >
      {/* Ambient Lower Chassis Underglow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-3 top-10 bottom-0 rounded-[28px] blur-xl opacity-85 ${t.ambientGlow}`}
      />

      {/* TOP BRUSHED METALLIC LAYER (100% percentage chamfer vertices for rock-solid rendering) */}
      <div className="relative z-20 drop-shadow-[0_12px_20px_rgba(2,6,23,0.45)]">
        <div className="relative w-full overflow-hidden bg-[linear-gradient(145deg,#F4F6F9_0%,#D2D9E1_36%,#E9EEF3_62%,#B4C0CC_100%)] text-slate-950 border border-white/80 [clip-path:polygon(3%_0,97%_0,100%_10%,100%_100%,76%_100%,71%_82%,43%_82%,38%_100%,0_100%,0_10%)] px-5 pt-3.5 pb-6">
          {/* Subtle Metallic Diagonal Sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_20%,rgba(255,255,255,0.42)_44%,transparent_64%)] opacity-80"
          />

          {/* Top Micro-Band + Corner Screws */}
          <div className="relative flex items-center justify-between gap-2 pb-2 border-b border-slate-400/35">
            <span
              className="w-2 h-2 rounded-full bg-slate-300 border border-slate-500/60 shadow-inner shrink-0"
              aria-hidden="true"
            />
            <span className="font-mono font-bold tracking-[0.2em] uppercase text-slate-600/90 text-[8.5px] whitespace-nowrap">
              SOLANA × COINGECKO · COLLECTION PASS EVENT
            </span>
            <span
              className="w-2 h-2 rounded-full bg-slate-300 border border-slate-500/60 shadow-inner shrink-0"
              aria-hidden="true"
            />
          </div>

          {/* Upper Plate Content: Left Cerria + Collector | Center Floating Cubes | Right Rivet + Stamp */}
          <div className="relative grid grid-cols-12 items-center gap-2 pt-3">
            {/* Left 6 cols: Borderless Cerria Blossom + Collector Identity */}
            <div className="col-span-6 flex items-center gap-2 min-w-0">
              <div
                className={`w-11 h-11 shrink-0 rounded-full bg-gradient-to-br ${t.medallionGrad} p-[2px] shadow-sm`}
              >
                <div className="w-full h-full rounded-full bg-white overflow-hidden flex items-center justify-center">
                  <img
                    src="/assets/aistudio/cerria_logo.webp"
                    alt="Cerria"
                    decoding="sync"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-600 truncate text-[10px]">
                  {roleLabel}
                </div>
                <div className="flex items-center gap-1 min-w-0">
                  <span className="font-extrabold tracking-tight text-slate-950 truncate text-[17px]">
                    {displayName}
                  </span>
                  {isVerified && <VerifiedCitizenBadge size="sm" />}
                </div>
                {showAchievementBadge && (
                  <div className="font-mono font-bold text-slate-700 truncate text-[10px]">
                    {achievementTitle}
                  </div>
                )}
              </div>
            </div>

            {/* Center 3 cols: Transparent CoinGecko × Solana Cubes */}
            <div className="col-span-3 flex items-center justify-center">
              <img
                src="/assets/aistudio/solana_coingecko_cubes.webp"
                alt="CoinGecko × Solana"
                decoding="sync"
                className="w-[98px] h-[70px] object-contain drop-shadow-[0_6px_10px_rgba(15,23,42,0.22)]"
              />
            </div>

            {/* Right 3 cols: Rivet Divider + Circular Event Stamp */}
            <div className="col-span-3 flex items-center justify-end gap-2">
              <div className="flex flex-col items-center justify-between h-12 py-0.5 shrink-0" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full border border-slate-400/70 bg-slate-200" />
                <span className="w-px flex-1 bg-slate-400/50 my-0.5" />
                <span className="w-1.5 h-1.5 rounded-full border border-slate-400/70 bg-slate-200" />
              </div>

              <svg
                viewBox="0 0 64 64"
                className="w-[54px] h-[54px] text-slate-700/80 -rotate-12 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <path
                    id={sealPathId}
                    d="M 32,32 m -21,0 a 21,21 0 1,1 42,0 a 21,21 0 1,1 -42,0"
                  />
                </defs>
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeDasharray="2.5 2"
                />
                <text fill="currentColor" fontSize="5.4" fontWeight="800" letterSpacing="1.35">
                  <textPath href={`#${sealPathId}`} startOffset="0%">
                    {isVerified ? 'SOLANA × COINGECKO · EVENT · ' : 'COLLECTION · PASS · PREVIEW · '}
                  </textPath>
                </text>
                <circle cx="32" cy="32" r="11" fill="none" stroke="currentColor" strokeWidth="1" />
                <text
                  x="32"
                  y="34.5"
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="6.8"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  {isVerified ? 'GEN1' : 'DRF'}
                </text>
              </svg>
            </div>
          </div>

          {/* Lower Notch Corner Rivets */}
          <span
            aria-hidden="true"
            className="absolute left-3 bottom-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 border border-slate-500/60"
          />
          <span
            aria-hidden="true"
            className="absolute right-3 bottom-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 border border-slate-500/60"
          />
        </div>
      </div>

      {/* BOTTOM LUMINOUS TRANSLUCENT LAYER (Pure percentage chamfer polygon — never breaks) */}
      <div className="relative z-10 -mt-5">
        <div
          className={`relative p-[1.5px] ${t.lowerFrameGrad} shadow-[0_18px_36px_rgba(2,6,23,0.42)] [clip-path:polygon(0_0,100%_0,100%_90%,95%_100%,64%_100%,58%_92%,42%_92%,36%_100%,0_100%)]`}
        >
          <div
            className={`relative ${t.lowerSurfaceBg} [clip-path:polygon(0_0,100%_0,100%_90%,95%_100%,64%_100%,58%_92%,42%_92%,36%_100%,0_100%)] px-5 pt-7 pb-5`}
          >
            {/* Glowing Seam Beam Emanating Under the Metallic Arch Notch */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-[34%] right-[22%] top-0 h-10 ${t.seamGlow}`}
            />

            {/* Main Lower Grid: Left Event Metadata + Net Worth Sparkline, Right Bottom Collector Portrait */}
            <div className="relative grid grid-cols-12 items-end gap-3.5">
              {/* Left 8 Columns */}
              <div className="col-span-8 min-w-0 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 font-extrabold tracking-[0.12em] uppercase text-[10.5px] shrink-0 ${t.recessPill}`}
                  >
                    Collection Pass
                  </span>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <img
                      src="/assets/branding/coingecko-logo.svg"
                      alt="CoinGecko"
                      className="w-4 h-4 object-contain shrink-0"
                    />
                    <span className={`font-semibold truncate text-[11px] ${t.lowerInk}`}>
                      Powered by CoinGecko
                    </span>
                  </div>
                </div>

                {/* Middle Rule + Valuation & Mini Sparkline */}
                <div className={`pt-2 border-t ${t.lowerRule} flex items-end justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className={`font-medium text-[10px] whitespace-nowrap ${t.lowerMutedInk}`}>
                      Live CoinGecko Portfolio
                    </div>
                    <div
                      className={`font-mono font-extrabold tabular-nums leading-tight text-[19px] whitespace-nowrap ${t.lowerInk}`}
                    >
                      {formattedNetWorth}
                    </div>
                  </div>

                  {/* Mini Trend Chart Graphic */}
                  <div className="shrink-0 w-28 h-9">
                    <svg viewBox="0 0 110 36" className="w-full h-full overflow-visible" aria-hidden="true">
                      <defs>
                        <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={t.sparkStroke} stopOpacity="0.28" />
                          <stop offset="100%" stopColor={t.sparkStroke} stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 4 29 L 24 21 L 44 24 L 66 15 L 86 17 L 103 8 L 103 33 L 4 33 Z"
                        fill={`url(#${sparkGradId})`}
                      />
                      <polyline
                        fill="none"
                        stroke={t.sparkStroke}
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points="4,29 24,21 44,24 66,15 86,17 103,8"
                      />
                      <circle cx="103" cy="8" r="3" fill={t.sparkStroke} />
                      <circle cx="103" cy="8" r="5.5" fill="none" stroke={t.sparkStroke} strokeOpacity="0.35" strokeWidth="1.2" />
                    </svg>
                  </div>
                </div>

                {/* Bottom Spacer leaving clean room for protruding Barcode Plate */}
                <div className="h-11 pl-[172px] flex items-end">
                  <span
                    className={`font-mono font-bold tracking-wider whitespace-nowrap text-[9.5px] ${t.lowerMutedInk}`}
                  >
                    #{serialSuffix} · EVENT PASS
                  </span>
                </div>
              </div>

              {/* Bottom-Right 4 Columns: Collector Portrait Frame */}
              <div className="col-span-4 flex flex-col items-end justify-end">
                <div
                  className={`relative p-[2px] ${t.portraitRim} shadow-[0_10px_22px_rgba(2,6,23,0.42)] [clip-path:polygon(12%_0,100%_0,100%_88%,88%_100%,0_100%,0_12%)] w-[98px] h-[114px]`}
                >
                  <div className="relative w-full h-full bg-slate-950 overflow-hidden [clip-path:polygon(12%_0,100%_0,100%_88%,88%_100%,0_100%,0_12%)]">
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover object-top"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent px-1.5 pt-2 pb-1 flex items-center justify-center">
                      <span
                        className={`font-mono font-extrabold tracking-[0.12em] uppercase text-[8.5px] ${
                          isVerified ? 'text-[#14F195]' : 'text-slate-200'
                        }`}
                      >
                        {isVerified ? 'COLLECTOR' : 'PREVIEW'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Recessed Stencil Edition Index ("01") positioned cleanly clear of Barcode Plate & Serial */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute right-[138px] bottom-11 text-3xl font-black tracking-tighter leading-none opacity-20 ${t.lowerInk}`}
        >
          01
        </div>

        {/* Protruding Bottom-Left Brushed Metallic Barcode Plate */}
        <div className="relative z-30 -mt-9 inline-flex flex-col justify-center bg-[linear-gradient(145deg,#F4F6F9_0%,#CBD3DD_45%,#E5EAEF_72%,#B2BECB_100%)] border border-white/80 shadow-[0_10px_20px_rgba(2,6,23,0.42)] [clip-path:polygon(0_0,100%_0,100%_78%,90%_100%,0_100%)] px-3.5 py-2 min-w-[162px]">
          <div className="flex items-stretch justify-between gap-[2.5px] h-5" aria-hidden="true">
            {BARCODE_WIDTHS.map((bw, idx) => (
              <span
                key={idx}
                className={`bg-slate-700/80 ${bw === 3 ? 'w-[4px]' : bw === 2 ? 'w-[2.5px]' : 'w-[1.5px]'}`}
              />
            ))}
          </div>
          <div
            className={`mt-1 font-mono font-extrabold tracking-[0.14em] text-center text-[9.5px] ${t.tabAccentBg}`}
          >
            {serialId}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={outerRef}
      className={`relative w-full ${
        shouldScaleLandscape
          ? scaledHeight !== undefined
            ? 'overflow-hidden'
            : 'overflow-hidden aspect-[520/338]'
          : ''
      }`}
      style={scaledHeight !== undefined ? { height: `${scaledHeight}px` } : undefined}
    >
      {cardBody}
    </div>
  );
};

