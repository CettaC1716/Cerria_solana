import React, { useEffect, useState } from 'react';
import { soundEngine } from '../game/audio';

export type HanaOnboardingTourPhase = 'none' | 'welcome' | 'smartphone' | 'bottom_dock';

export type HanaTourWelcomeTargetId = 'welcome_greeting' | 'game_overview';
export type HanaTourSmartphoneTargetId = 'my_things' | 'wallet' | 'missions' | 'contacts';
export type HanaTourBottomDockTargetId =
  | 'chat_bar'
  | 'action_buttons'
  | 'avatar_dock'
  | 'clock_weather';

export interface HanaWelcomeTourStep {
  targetId: HanaTourWelcomeTargetId;
  title: string;
  body: string;
}

export interface HanaSmartphoneTourStep {
  targetId: HanaTourSmartphoneTargetId;
  title: string;
  body: string;
}

export interface HanaBottomDockTourStep {
  targetId: HanaTourBottomDockTargetId;
  title: string;
  body: string;
  anchorClassName: string;
}

export const HANA_CORAL_GUIDE_PORTRAIT_URL = '/assets/portraits/hana-coral-guide.png';

export const HANA_WELCOME_TOUR_STEPS: readonly HanaWelcomeTourStep[] = [
  {
    targetId: 'welcome_greeting',
    title: 'Welcome to Cerria! · First Day in Town',
    body: "Hi there, neighbor! Welcome to Cerria—I'm Hana, the West Plaza Manager. We're so happy you just arrived in our seaside city!",
  },
  {
    targetId: 'game_overview',
    title: 'Life in Cerria · Explore, Socialize & Build',
    body: 'Here in Cerria, you can cruise around town, fish by the coast, style your outfit, decorate your own home, open a shop, and hang out with players and local citizens.',
  },
];

export const HANA_SMARTPHONE_TOUR_STEPS: readonly HanaSmartphoneTourStep[] = [
  {
    targetId: 'my_things',
    title: 'My Things · Your Starter Gear',
    body: "Let's start with your Cerria OS phone! Inside My Things, I've packed a free Push Scooter and Fishing Rod so you can ride around or fish right away.",
  },
  {
    targetId: 'wallet',
    title: 'Wallet · Balances & Exchange',
    body: 'Track your CerBucks, CerCoins, and RESPITE here. You can exchange currencies anytime or send RESPITE with a personal note to friends.',
  },
  {
    targetId: 'missions',
    title: 'Missions · Daily City Guide',
    body: 'Not sure where to go first? Open Missions for daily goals that reward CerBucks & XP—tap any task and golden arrows will guide your way.',
  },
  {
    targetId: 'contacts',
    title: 'Online · Neighbors & Friends',
    body: 'See who else is exploring Cerria right now, send or accept Friend Requests, and chat privately from anywhere in the city.',
  },
];

export const HANA_BOTTOM_DOCK_TOUR_STEPS: readonly HanaBottomDockTourStep[] = [
  {
    targetId: 'chat_bar',
    title: 'Chat & Quick Emotes',
    body: 'Say hello to nearby neighbors here, or type /wave and /dance whenever you want to strike a quick emote!',
    anchorClassName: 'left-4 right-4 sm:left-6 sm:right-6 bottom-24',
  },
  {
    targetId: 'action_buttons',
    title: 'Poses, Camera & Smartphone',
    body: 'Strike solo or duo poses, capture memories in Photo Mode, or reopen your Smartphone anytime from the lower buttons.',
    anchorClassName: 'left-4 right-4 sm:left-6 sm:right-6 bottom-24',
  },
  {
    targetId: 'avatar_dock',
    title: 'Meet Your Neighbors',
    body: 'Tap anyone nearby to view their profile, add them as a friend, share a gift, or hop onto an Electric Scooter together.',
    anchorClassName: 'left-4 right-4 sm:left-6 sm:right-6 bottom-24',
  },
  {
    targetId: 'clock_weather',
    title: 'See You at West Plaza!',
    body: 'City daylight and weather shift naturally as you explore. Come say hi to me at West Plaza whenever you are ready for your Welcome Pass!',
    anchorClassName: 'left-4 right-4 sm:left-6 sm:right-6 bottom-24',
  },
];

export const HANA_ONBOARDING_TOUR_STORAGE_PREFIX = 'cerria_hana_onboarding_tour_done_v1:';

export function hasCompletedHanaOnboardingTour(accountKey: string): boolean {
  if (typeof window === 'undefined' || !accountKey) return false;
  try {
    return window.localStorage.getItem(`${HANA_ONBOARDING_TOUR_STORAGE_PREFIX}${accountKey}`) === '1';
  } catch {
    return false;
  }
}

export function markHanaOnboardingTourCompleted(accountKey: string): void {
  if (typeof window === 'undefined' || !accountKey) return;
  try {
    window.localStorage.setItem(`${HANA_ONBOARDING_TOUR_STORAGE_PREFIX}${accountKey}`, '1');
  } catch {
    // ignore storage errors
  }
}

export function resetHanaOnboardingTourCompleted(accountKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (accountKey) {
      window.localStorage.removeItem(`${HANA_ONBOARDING_TOUR_STORAGE_PREFIX}${accountKey}`);
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(HANA_ONBOARDING_TOUR_STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

export interface HanaOnboardingTourOverlayProps {
  phase: HanaOnboardingTourPhase;
  stepIndex: number;
  onNext: () => void;
  onSkip: () => void;
}

export const HanaOnboardingTourOverlay: React.FC<HanaOnboardingTourOverlayProps> = ({
  phase,
  stepIndex,
  onNext,
  onSkip,
}) => {
  const isWelcomePhase = phase === 'welcome';
  const isSmartphonePhase = phase === 'smartphone';
  const steps = isWelcomePhase
    ? HANA_WELCOME_TOUR_STEPS
    : isSmartphonePhase
      ? HANA_SMARTPHONE_TOUR_STEPS
      : HANA_BOTTOM_DOCK_TOUR_STEPS;
  const clampedIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const currentStep = steps[clampedIdx];
  const fullBody = phase === 'none' ? '' : currentStep.body;
  const [typedLen, setTypedLen] = useState<number>(0);

  // Reset typewriter whenever phase or step changes
  useEffect(() => {
    setTypedLen(0);
  }, [phase, clampedIdx, fullBody]);

  // Cozy, natural typewriter cadence (~34ms/char with gentle punctuation pauses)
  useEffect(() => {
    if (phase === 'none' || !fullBody) return;
    if (typedLen >= fullBody.length) return;
    const prevChar = typedLen > 0 ? fullBody[typedLen - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 140
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 85
          : 34;
    const timer = window.setTimeout(() => {
      setTypedLen((n) => Math.min(fullBody.length, n + 1));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [phase, fullBody, typedLen]);

  if (phase === 'none') return null;

  const isTyping = typedLen < fullBody.length;
  const visibleBody = fullBody.slice(0, typedLen);
  const isLastInPhase = clampedIdx === steps.length - 1;

  const ctaLabel = isWelcomePhase
    ? isLastInPhase
      ? 'Open Phone Guide'
      : 'Next'
    : isSmartphonePhase
      ? isLastInPhase
        ? 'City Controls'
        : 'Next'
      : isLastInPhase
        ? 'Meet Hana!'
        : 'Next';

  const handleAdvance = () => {
    if (isTyping) {
      setTypedLen(fullBody.length);
      return;
    }
    soundEngine.playUiConfirm();
    onNext();
  };

  // Welcome phase: centered cleanly at bottom while Smartphone is still closed so player sees West Plaza.
  // Phase 1 (Smartphone open on the left, right edge at ~372px): generous breathing gap (60-80px)
  // between the Smartphone frame and Hana's dialogue box so nothing feels cramped.
  // Phase 2 (City HUD spotlight): other bottom docks are hidden so Hana + dialogue box sit
  // proportionally right above the spotlighted dock with clean vertical clearance.
  const isRightAlignedDock =
    !isWelcomePhase && !isSmartphonePhase && currentStep.targetId === 'clock_weather';
  const portraitOnRight = isWelcomePhase || isSmartphonePhase || isRightAlignedDock;

  const containerPositionClass = isWelcomePhase
    ? 'left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 bottom-5 sm:bottom-8 sm:w-[min(680px,calc(100vw-4rem))]'
    : isSmartphonePhase
      ? 'left-3 right-3 bottom-4 sm:left-[432px] md:left-[452px] sm:right-8 sm:bottom-8 max-w-[640px]'
      : currentStep.targetId === 'avatar_dock'
        ? 'left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 bottom-[126px] sm:w-[min(700px,calc(100vw-4rem))]'
        : currentStep.targetId === 'clock_weather'
          ? 'left-3 right-3 sm:left-auto sm:right-8 bottom-[106px] sm:w-[min(700px,calc(100vw-4rem))]'
          : 'left-3 right-3 sm:left-8 sm:right-auto bottom-[106px] sm:w-[min(700px,calc(100vw-4rem))]';

  return (
    <div
      data-hana-onboarding-tour={phase}
      data-hana-onboarding-step={currentStep.targetId}
      className={`fixed z-[75] pointer-events-none flex items-end ${
        portraitOnRight ? 'flex-row-reverse' : 'flex-row'
      } ${containerPositionClass}`}
    >
      {/* Coral Island-style waist-up Hana portrait standing cleanly beside the speech box */}
      <div
        className={`relative shrink-0 pointer-events-none select-none z-20 hidden sm:block ${
          portraitOnRight ? 'w-[176px] -ml-5 -mb-5' : 'w-[196px] -mr-6 -mb-5'
        }`}
      >
        <img
          src={HANA_CORAL_GUIDE_PORTRAIT_URL}
          alt="Hana"
          draggable={false}
          className="w-full h-auto block"
          style={{
            transform: portraitOnRight ? undefined : 'scaleX(-1)',
            filter: 'drop-shadow(0 12px 22px rgba(42, 28, 16, 0.36))',
          }}
        />
      </div>

      {/* Warm Cream-Ivory Dialogue Box + Apricot Nameplate */}
      <div className="relative flex-1 min-w-0 pointer-events-auto mb-1">
        {/* Compact mobile avatar badge (visible only on small screens where side bust hides) */}
        <div className="sm:hidden absolute -top-9 right-3 z-30 w-14 h-14 rounded-full overflow-hidden border-2 border-[#e2c698] bg-[#f8e9cf] shadow-md">
          <img
            src={HANA_CORAL_GUIDE_PORTRAIT_URL}
            alt="Hana"
            draggable={false}
            className="w-full h-full object-cover object-top"
          />
        </div>

        {/* Floating Apricot-Cream Nameplate (Coral Island signature) */}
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
            {isSmartphonePhase ? 'Phone Guide' : 'West Plaza Manager'}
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
            className={`hidden sm:block absolute top-5 w-[18px] h-[18px] rotate-45 bg-[#fbf8ef] ${
              portraitOnRight
                ? '-right-[9px] border-r-[1.5px] border-t-[1.5px]'
                : '-left-[9px] border-l-[1.5px] border-b-[1.5px]'
            }`}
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
                  className="inline-block w-[2px] h-[1em] align-[-0.14em] ml-0.5 bg-[#c57a45] animate-pulse"
                />
              )}
            </p>
          </div>

          {/* Progress Dots + Skip / Next */}
          <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#b69e7d]/35">
            <div className="flex items-center gap-1.5">
              {steps.map((s, idx) => (
                <span
                  key={s.targetId}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === clampedIdx ? 'w-5 bg-[#c57a45]' : 'w-1.5 bg-[#dccdb5]'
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
                data-hana-tour-skip="true"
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
                data-hana-tour-next="true"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdvance();
                }}
                className="px-4 py-1.5 rounded-full bg-[#5c402c] hover:bg-[#463020] text-[#fffaf0] text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(92,64,44,0.25)] transition-colors cursor-pointer"
              >
                <span>{ctaLabel}</span>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <span className="w-1 h-1 rounded-full bg-[#f3d2a4] animate-pulse" />
                  <span
                    className="w-1 h-1 rounded-full bg-[#f3d2a4] animate-pulse"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="w-1 h-1 rounded-full bg-[#f3d2a4] animate-pulse"
                    style={{ animationDelay: '300ms' }}
                  />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
