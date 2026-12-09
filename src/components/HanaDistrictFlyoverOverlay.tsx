import React, { useEffect, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  DISTRICT_CINEMATIC_NARRATION_STEPS,
  type DistrictFlyoverInteractivePhase,
  type DistrictNarrationStep,
} from '../game/cerriaDistrictFlyover';
import { HANA_CORAL_GUIDE_PORTRAIT_URL } from './HanaOnboardingTourOverlay';

export interface HanaDistrictFlyoverOverlayProps {
  active: boolean;
  phase: DistrictFlyoverInteractivePhase;
  stepIndex: number;
  onSelectStep: (stepIndex: number) => void;
  onNext: () => void;
  onSkip: () => void;
}

export const HanaDistrictFlyoverOverlay: React.FC<HanaDistrictFlyoverOverlayProps> = ({
  active,
  phase,
  stepIndex,
  onSelectStep,
  onNext,
  onSkip,
}) => {
  const steps = DISTRICT_CINEMATIC_NARRATION_STEPS;
  const clampedIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const currentStep: DistrictNarrationStep = steps[clampedIdx];
  const isBubbleVisible = active && (phase === 'lift_and_glide' || phase === 'narrating');
  const fullBody = isBubbleVisible ? currentStep.body : '';
  const [typedLen, setTypedLen] = useState<number>(0);

  // Reset typewriter whenever active state or narration step changes
  useEffect(() => {
    setTypedLen(0);
  }, [isBubbleVisible, clampedIdx, fullBody]);

  // Cozy typewriter cadence matching HanaOnboardingTourOverlay
  useEffect(() => {
    if (!isBubbleVisible || !fullBody) return;
    if (typedLen >= fullBody.length) return;
    const prevChar = typedLen > 0 ? fullBody[typedLen - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 125
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 75
          : 26;
    const timer = window.setTimeout(() => {
      setTypedLen((n) => Math.min(fullBody.length, n + 1));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isBubbleVisible, fullBody, typedLen]);

  // Keyboard shortcut: Enter/Space advances, Escape skips
  useEffect(() => {
    if (!isBubbleVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playUiClick();
        onSkip();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (typedLen < fullBody.length) {
          setTypedLen(fullBody.length);
        } else {
          soundEngine.playUiConfirm();
          onNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBubbleVisible, typedLen, fullBody.length, onNext, onSkip]);

  if (!isBubbleVisible) return null;

  const isTyping = typedLen < fullBody.length;
  const visibleBody = fullBody.slice(0, typedLen);

  const handleAdvance = () => {
    if (isTyping) {
      setTypedLen(fullBody.length);
      return;
    }
    soundEngine.playUiConfirm();
    onNext();
  };

  return (
    <div
      data-district-flyover-overlay="true"
      data-hana-district-step={currentStep.id}
      className="fixed z-[175] pointer-events-none flex items-end flex-row-reverse left-3 right-3 sm:left-1/2 sm:-translate-x-[45%] bottom-0 sm:w-[min(720px,calc(100vw-2.5rem))]"
    >
      {/* Waist-up Hana portrait anchored flush to the bottom edge of the viewport */}
      <div className="relative shrink-0 pointer-events-none select-none z-20 hidden sm:block self-end w-[200px] md:w-[216px] -ml-4 mb-0">
        <img
          src={HANA_CORAL_GUIDE_PORTRAIT_URL}
          alt="Hana"
          draggable={false}
          className="w-full h-auto block"
          style={{
            filter: 'drop-shadow(0 12px 22px rgba(42, 28, 16, 0.36))',
          }}
        />
      </div>

      {/* Warm Cream-Ivory Dialogue Box + Apricot Nameplate elevated above Hana's lower body */}
      <div className="relative flex-1 min-w-0 pointer-events-auto mb-5 sm:mb-[136px]">
        {/* Compact mobile avatar badge */}
        <div className="sm:hidden absolute -top-9 right-3 z-30 w-14 h-14 rounded-full overflow-hidden border-2 border-[#e2c698] bg-[#f8e9cf] shadow-md">
          <img
            src={HANA_CORAL_GUIDE_PORTRAIT_URL}
            alt="Hana"
            draggable={false}
            className="w-full h-full object-cover object-top"
          />
        </div>

        {/* Floating Apricot-Cream Nameplate */}
        <div
          className="absolute -top-[19px] left-5 z-30 inline-flex items-center gap-1.5 px-4 py-1 rounded-[12px] border-[1.5px] shadow-[0_5px_14px_rgba(68,46,22,0.16)]"
          style={{
            background: 'linear-gradient(180deg, #f8e9cf 0%, #eed7b1 100%)',
            borderColor: '#e2c698',
            color: '#9b642c',
          }}
        >
          <span
            className="text-[16px] font-bold italic leading-none tracking-tight"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Hana
          </span>
          <span className="text-[13px] text-[#d9826c] leading-none" aria-hidden="true">
            ♡
          </span>
          <span className="pl-1.5 ml-0.5 border-l border-[#9b642c]/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-[#8f6a45]">
            West Plaza Manager
          </span>
        </div>

        {/* Speech Box */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleAdvance}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleAdvance();
            }
          }}
          className="relative rounded-[18px] border-[1.5px] px-5 pt-6 pb-3.5 min-h-[144px] flex flex-col justify-between gap-3 cursor-pointer select-none transition-transform active:scale-[0.995]"
          style={{
            background: 'linear-gradient(180deg, #fcfaf3 0%, #f6f0e2 100%)',
            borderColor: 'rgba(214, 194, 160, 0.88)',
            boxShadow:
              '0 14px 36px rgba(48, 34, 20, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
          }}
        >
          {/* Speech Bubble Pointer Tail toward Hana (desktop) */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute top-5 -right-[9px] w-[18px] h-[18px] rotate-45 bg-[#fbf8ef] border-r-[1.5px] border-t-[1.5px]"
            style={{ borderColor: 'rgba(214, 194, 160, 0.88)' }}
          />

          <div className="relative z-10 space-y-1">
            <h3 className="text-[11px] font-extrabold tracking-[0.02em] text-[#a16236]">
              {currentStep.title}
            </h3>
            <p className="text-[14px] leading-[1.55] font-semibold text-[#3c332c] min-h-[44px]">
              {visibleBody}
              {isTyping && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[1em] align-[-0.14em] ml-0.5 bg-[#c57a45]"
                />
              )}
            </p>
          </div>

          {/* Progress Dots + Skip / Next */}
          <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#b69e7d]/35">
            <div className="flex items-center gap-1.5">
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`View ${s.lotTag}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    soundEngine.playUiClick();
                    onSelectStep(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === clampedIdx
                      ? 'w-5 bg-[#c57a45]'
                      : 'w-1.5 bg-[#dccdb5] hover:bg-[#c8b292]'
                  }`}
                />
              ))}
              <span className="ml-1 text-[10.5px] font-bold text-[#9a856f]">
                {clampedIdx + 1}/{steps.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-district-flyover-skip-btn="true"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playUiClick();
                  onSkip();
                }}
                className="px-2.5 py-1.5 rounded-full text-[#937f6c] hover:text-[#5b4b3d] hover:bg-[#937f6c]/12 text-[11.5px] font-bold transition-colors cursor-pointer"
              >
                Skip
              </button>
              <button
                type="button"
                data-district-flyover-next-btn="true"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdvance();
                }}
                className="px-4 py-1.5 rounded-full bg-[#5c402c] hover:bg-[#463020] text-[#fffaf0] text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(92,64,44,0.25)] transition-colors cursor-pointer"
              >
                <span>{currentStep.ctaLabel}</span>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <span className="w-1 h-1 rounded-full bg-[#f3d2a4]" />
                  <span className="w-1 h-1 rounded-full bg-[#f3d2a4]" />
                  <span className="w-1 h-1 rounded-full bg-[#f3d2a4]" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
