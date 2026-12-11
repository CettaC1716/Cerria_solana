import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  CasinoCoinCrestSvg,
  CasinoCrownCrestSvg,
  CasinoTrophyCrestSvg,
} from './CasinoArcadeArtwork';

export type CasinoWinBannerTier = 'standard' | 'blackjack' | 'jackpot';

export interface CasinoWinBannerPayload {
  id: number;
  tier: CasinoWinBannerTier;
  title: string;
  subtitle?: string;
  payoutCerbuck: number;
  durationMs?: number;
}

export interface CasinoWinBannerProps {
  banner: CasinoWinBannerPayload | null;
  onDismiss: () => void;
}

export const CASINO_WIN_BANNER_DEFAULT_DURATION_MS = 2750;
export const CASINO_WIN_BANNER_MIN_DURATION_MS = 2500;
export const CASINO_WIN_BANNER_MAX_DURATION_MS = 3000;
export const CASINO_WIN_BANNER_EXIT_MS = 200;

export function clampWinBannerDurationMs(durationMs?: number): number {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs)) {
    return CASINO_WIN_BANNER_DEFAULT_DURATION_MS;
  }
  return Math.max(
    CASINO_WIN_BANNER_MIN_DURATION_MS,
    Math.min(CASINO_WIN_BANNER_MAX_DURATION_MS, Math.round(durationMs)),
  );
}

export function computeWinBannerCountValue(
  targetCerbuck: number,
  progress01: number,
): number {
  const safeTarget = Math.max(0, targetCerbuck);
  const clamped = Math.max(0, Math.min(1, progress01));
  if (clamped >= 1) return safeTarget;
  const eased = 1 - Math.pow(1 - clamped, 3);
  const raw = safeTarget * eased;
  return Number.isInteger(safeTarget)
    ? Math.floor(raw)
    : Math.round(raw * 10) / 10;
}

export function formatWinBannerCerbuck(amountCerbuck: number): string {
  const safe = Math.max(0, amountCerbuck);
  if (Number.isInteger(safe)) {
    return safe.toLocaleString('en-US');
  }
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

export const CasinoWinBanner: React.FC<CasinoWinBannerProps> = ({
  banner,
  onDismiss,
}) => {
  const [displayAmount, setDisplayAmount] = useState<number>(0);
  const [isCounting, setIsCounting] = useState<boolean>(false);
  const [isExiting, setIsExiting] = useState<boolean>(false);

  const countRafRef = useRef<number | null>(null);
  const autoExitTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const clearBannerTimers = useCallback(() => {
    if (countRafRef.current !== null) {
      window.cancelAnimationFrame(countRafRef.current);
      countRafRef.current = null;
    }
    if (autoExitTimerRef.current !== null) {
      window.clearTimeout(autoExitTimerRef.current);
      autoExitTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const triggerSmoothExit = useCallback((exitMs: number) => {
    if (autoExitTimerRef.current !== null) {
      window.clearTimeout(autoExitTimerRef.current);
      autoExitTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setIsExiting(true);
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      onDismissRef.current();
    }, exitMs);
  }, []);

  useEffect(() => {
    clearBannerTimers();
    if (!banner || banner.payoutCerbuck <= 0) {
      setIsExiting(false);
      setIsCounting(false);
      setDisplayAmount(0);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targetAmount = Math.max(0, banner.payoutCerbuck);
    const totalLifetimeMs = clampWinBannerDurationMs(banner.durationMs);
    const exitDelayMs = Math.max(1200, totalLifetimeMs - CASINO_WIN_BANNER_EXIT_MS);

    setIsExiting(false);

    if (prefersReducedMotion) {
      setDisplayAmount(targetAmount);
      setIsCounting(false);
    } else {
      const countDurationMs =
        banner.tier === 'jackpot' || banner.tier === 'blackjack' ? 640 : 500;
      const startTime = performance.now();
      setIsCounting(true);
      setDisplayAmount(0);

      const tickCount = (now: number) => {
        const progress = Math.min(1, (now - startTime) / countDurationMs);
        setDisplayAmount(computeWinBannerCountValue(targetAmount, progress));
        if (progress < 1) {
          countRafRef.current = window.requestAnimationFrame(tickCount);
        } else {
          countRafRef.current = null;
          setIsCounting(false);
        }
      };

      countRafRef.current = window.requestAnimationFrame(tickCount);
    }

    autoExitTimerRef.current = window.setTimeout(() => {
      triggerSmoothExit(CASINO_WIN_BANNER_EXIT_MS);
    }, exitDelayMs);

    return () => {
      clearBannerTimers();
    };
  }, [banner, clearBannerTimers, triggerSmoothExit]);

  if (!banner || banner.payoutCerbuck <= 0) {
    return null;
  }

  const handleBannerClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isExiting) return;

    soundEngine.playUiClick();

    // Snap counter to final CB immediately and dismiss smoothly without blocking controls behind it
    if (countRafRef.current !== null) {
      window.cancelAnimationFrame(countRafRef.current);
      countRafRef.current = null;
    }
    setDisplayAmount(banner.payoutCerbuck);
    setIsCounting(false);
    triggerSmoothExit(160);
  };

  const isSignatureWin = banner.tier === 'blackjack' || banner.tier === 'jackpot';

  return (
    <div
      data-casino-win-banner-wrap="true"
      className="fixed top-2 sm:top-3 left-1/2 -translate-x-1/2 z-[75] pointer-events-none px-3 w-full max-w-[min(92vw,420px)] flex justify-center select-none"
      role="status"
      aria-live="polite"
    >
      <button
        key={banner.id}
        type="button"
        data-casino-win-banner="true"
        data-win-tier={banner.tier}
        onClick={handleBannerClick}
        aria-label={`${banner.title} +${formatWinBannerCerbuck(banner.payoutCerbuck)} CB — klik untuk menutup`}
        className={`group relative overflow-hidden rounded-xl px-3.5 py-2 w-full flex items-center justify-between gap-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4d782] ${
          isExiting
            ? 'pointer-events-none opacity-0 -translate-y-2.5 scale-[0.98]'
            : 'pointer-events-auto opacity-100 translate-y-0 scale-100 cursor-pointer hover:brightness-110 active:scale-[0.985]'
        } casino-win-banner-surface`}
      >
        {/* Brief diagonal champagne-gold gleam sweep on entry */}
        <span
          aria-hidden="true"
          className="casino-win-banner-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
        />

        {/* Subtle Art Deco corner ticks */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-[#f4d782]/55 rounded-tl-[2px]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#f4d782]/55 rounded-br-[2px]"
        />

        {/* Left: Luxury Casino Crest + Headline/Subtitle */}
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
              isSignatureWin
                ? 'bg-[#1a1305]/85 border-[#fae39c]/75 shadow-[inset_0_1px_6px_rgba(250,204,21,0.28)]'
                : 'bg-[#04140e]/85 border-[#c9a84c]/55 shadow-[inset_0_1px_6px_rgba(0,0,0,0.55)]'
            }`}
          >
            {isSignatureWin ? (
              <CasinoCrownCrestSvg className="w-5 h-5 shrink-0" />
            ) : (
              <CasinoTrophyCrestSvg className="w-[18px] h-[18px] shrink-0" />
            )}
          </div>

          <div className="min-w-0">
            <div
              className={`font-cinzel text-xs sm:text-[13px] font-black uppercase tracking-[0.14em] leading-tight truncate ${
                isSignatureWin ? 'text-[#fef08a]' : 'text-[#f4d782]'
              }`}
            >
              {banner.title}
            </div>
            {banner.subtitle && (
              <div className="text-[11px] font-medium text-[#b8d4c7] leading-tight truncate mt-0.5">
                {banner.subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Right: Rapidly Counting CB Payout + Subtle Dismiss Cue */}
        <div className="relative z-10 flex items-center gap-2 shrink-0 pl-2 border-l border-[#c9a84c]/25">
          <div className="flex items-center gap-1.5">
            <CasinoCoinCrestSvg className="w-4 h-4 shrink-0" />
            <span
              className={`font-mono-tabular text-sm sm:text-[15px] font-black tracking-tight whitespace-nowrap ${
                isCounting
                  ? 'text-[#fde68a]'
                  : isSignatureWin
                    ? 'text-[#fef08a]'
                    : 'text-emerald-300'
              }`}
            >
              +{formatWinBannerCerbuck(displayAmount)} CB
            </span>
          </div>
          <X
            className="w-3.5 h-3.5 text-[#c9a84c]/65 group-hover:text-[#f4d782] transition-colors shrink-0"
            aria-hidden="true"
          />
        </div>
      </button>
    </div>
  );
};
