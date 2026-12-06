import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Leaf,
  Package,
  Recycle,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  computeMinigameOutcome,
  createAttemptTracker,
  markMinigamePassed,
  playMinigameSynthSfx,
  recordMinigameMistake,
  type ActiveJobMinigameSession,
  type AttemptTrackerState,
  type JobMinigameOutcome,
} from '../game/cerriaJobMinigames';
import {
  LampFuseSvgBoard,
  ScooterTuneupSvgBoard,
  WateringSvgBoard,
} from './jobMinigames/InteractiveSvgBoardsA';
import {
  BoutiqueStyleMatchSvgBoard,
  EcoWasteSortingSvgBoard,
  ResidenceCalibrationSvgBoard,
} from './jobMinigames/InteractiveSvgBoardsB';

interface CitizenJobMinigameModalProps {
  session: ActiveJobMinigameSession | null;
  onPass: (session: ActiveJobMinigameSession, outcome: JobMinigameOutcome) => void;
  onFail: (session: ActiveJobMinigameSession, outcome: JobMinigameOutcome) => void;
  onCancel: () => void;
}

/**
 * Compact diegetic 3-Fuse / Glass Bulb Attempt Indicator paired with explicit numeric readout
 * (3 / 3 -> 0 / 3) embedded directly into the floating top HUD bar.
 */
const CompactFuseAttemptMeter: React.FC<{ tracker: AttemptTrackerState }> = ({ tracker }) => {
  const remaining = Math.max(0, tracker.maxAttempts - tracker.mistakes);
  return (
    <div
      className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5"
      aria-label={`${remaining} of ${tracker.maxAttempts} attempts left`}
    >
      <svg viewBox="0 0 88 18" className="h-[18px] w-[88px] shrink-0">
        {Array.from({ length: tracker.maxAttempts }).map((_, idx) => {
          const isIntact = idx < remaining;
          const x = idx * 30;
          const coreColor = !isIntact
            ? '#3f1d2b'
            : remaining === 1
              ? '#fbbf24'
              : '#34d399';
          const borderColor = !isIntact
            ? '#f43f5e'
            : remaining === 1
              ? '#f59e0b'
              : '#10b981';
          return (
            <g key={idx} transform={`translate(${x}, 1)`}>
              <rect x="0" y="3" width="4" height="10" rx="1" fill="#94a3b8" />
              <rect x="24" y="3" width="4" height="10" rx="1" fill="#94a3b8" />
              <rect
                x="4"
                y="2"
                width="20"
                height="12"
                rx="3"
                fill="#020617"
                stroke={borderColor}
                strokeWidth="1.4"
              />
              {isIntact ? (
                <rect x="6.5" y="6" width="15" height="4" rx="2" fill={coreColor} />
              ) : (
                <g stroke="#fb7185" strokeWidth="1.5" strokeLinecap="round">
                  <line x1="7" y1="8" x2="11.5" y2="8" />
                  <line x1="16.5" y1="8" x2="21" y2="8" />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <span
        className={`font-mono text-xs font-bold tabular-nums ${
          remaining === 0
            ? 'text-rose-400'
            : remaining === 1
              ? 'text-amber-300'
              : 'text-emerald-300'
        }`}
      >
        {remaining}/{tracker.maxAttempts}
      </span>
    </div>
  );
};

export const CitizenJobMinigameModal: React.FC<CitizenJobMinigameModalProps> = ({
  session,
  onPass,
  onFail,
  onCancel,
}) => {
  const [tracker, setTracker] = useState<AttemptTrackerState>(() => createAttemptTracker());
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [shakeTick, setShakeTick] = useState(0);

  useEffect(() => {
    if (!session) return;
    setTracker(createAttemptTracker(session.maxAttempts));
    setFeedback(null);
    setShakeTick(0);
  }, [session?.sessionId]);

  const handleMistake = useCallback(
    (reason: string) => {
      if (!session) return;
      setTracker((prev) => {
        if (prev.status !== 'playing') return prev;
        const next = recordMinigameMistake(prev);
        const rem = Math.max(0, next.maxAttempts - next.mistakes);
        if (next.status === 'failed') {
          playMinigameSynthSfx('fail');
          setFeedback({
            tone: 'error',
            text: `Failed on attempt ${next.maxAttempts}. ${reason}`,
          });
        } else {
          playMinigameSynthSfx('mistake');
          setFeedback({
            tone: 'error',
            text: `${reason} ${rem} attempt${rem === 1 ? '' : 's'} left.`,
          });
        }
        return next;
      });
      setShakeTick((t) => t + 1);
    },
    [session],
  );

  const handleSuccess = useCallback(() => {
    if (!session) return;
    setTracker((prev) => {
      if (prev.status !== 'playing') return prev;
      playMinigameSynthSfx('pass');
      setFeedback({
        tone: 'success',
        text: 'Task completed with precision!',
      });
      return markMinigamePassed(prev);
    });
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (tracker.status === 'failed') {
          onFail(session, computeMinigameOutcome(tracker, session.isSpotTask));
        } else if (tracker.status === 'passed') {
          onPass(session, computeMinigameOutcome(tracker, session.isSpotTask));
        } else {
          onCancel();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, onFail, onPass, session, tracker]);

  if (!session) return null;

  const outcome = computeMinigameOutcome(tracker, session.isSpotTask);
  const isPlaying = tracker.status === 'playing';

  const headerIcon =
    session.kind === 'botanist_watering' ? (
      <Leaf className="h-4 w-4 text-emerald-300" />
    ) : session.kind === 'botanist_lamp_fuse' ? (
      <Zap className="h-4 w-4 text-amber-300" />
    ) : session.kind === 'scooter_tuneup' ? (
      <Wrench className="h-4 w-4 text-sky-300" />
    ) : session.kind === 'residence_calibration' ? (
      <Gauge className="h-4 w-4 text-sky-300" />
    ) : session.kind === 'eco_waste_sorting' ? (
      <Recycle className="h-4 w-4 text-emerald-300" />
    ) : (
      <Package className="h-4 w-4 text-amber-300" />
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={session.title}
      data-citizen-job-minigame-modal={session.kind}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-slate-950/42 p-4 backdrop-blur-[4px]"
    >
      <div
        key={shakeTick > 0 ? `stage-shake-${shakeTick}` : 'stage-steady'}
        className="flex w-full max-w-[548px] flex-col items-center gap-3"
      >
        {/* Minimal Translucent Floating HUD Header Bar (No Outer Card Around Object) */}
        <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/15 bg-slate-950/78 px-3.5 py-2.5 text-slate-100 shadow-[0_14px_34px_rgba(2,6,23,0.5)] backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              {headerIcon}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold tracking-tight text-white">
                {session.title}
              </h2>
              <p className="truncate text-[11px] text-slate-300/90">
                {session.employerName} · {session.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <CompactFuseAttemptMeter tracker={tracker} />
            <button
              type="button"
              onClick={() => {
                if (tracker.status === 'failed') {
                  onFail(session, outcome);
                } else if (tracker.status === 'passed') {
                  onPass(session, outcome);
                } else {
                  onCancel();
                }
              }}
              aria-label="Close mini-game"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Floating Live Mistake Toast Strip */}
        {feedback && isPlaying && (
          <div
            role="status"
            className="flex w-full items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/88 px-3.5 py-2 text-xs font-medium text-rose-100 shadow-lg backdrop-blur-md"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Frameless Physical Object Stage OR Compact Pass / 3-Strike Fail Card */}
        {tracker.status === 'passed' ? (
          <div className="w-full max-w-[440px] rounded-2xl border border-emerald-400/45 bg-slate-950/88 p-6 text-center text-white shadow-[0_24px_60px_rgba(2,6,23,0.75)] backdrop-blur-md space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/20 text-emerald-300">
              {outcome.isPerfect ? (
                <Sparkles className="h-6 w-6" />
              ) : (
                <CheckCircle2 className="h-6 w-6" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-white">
                {outcome.isPerfect ? 'Perfect! Zero Mistakes' : 'Task Completed'}
              </h3>
              <p className="text-xs text-slate-300">
                Mistakes:{' '}
                <span className="font-mono tabular-nums">
                  {outcome.mistakes} / {tracker.maxAttempts}
                </span>
                {outcome.skillBonusCerbuck > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-semibold text-emerald-300">
                      Skill Bonus +{outcome.skillBonusCerbuck} CB
                    </span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onPass(session, outcome)}
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
            >
              Continue
            </button>
          </div>
        ) : tracker.status === 'failed' ? (
          <div className="w-full max-w-[440px] rounded-2xl border border-rose-400/45 bg-slate-950/88 p-6 text-center text-white shadow-[0_24px_60px_rgba(2,6,23,0.75)] backdrop-blur-md space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-white">
                Task Failed · 3 / 3 Attempts Used
              </h3>
              <p className="text-xs text-slate-300">
                {feedback?.text ?? 'Out of attempts. Task was not completed and no payout was issued.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onFail(session, outcome)}
              className="w-full min-h-[44px] rounded-xl border border-white/20 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 cursor-pointer"
            >
              Close & Retry On Site
            </button>
          </div>
        ) : (
          <div className="w-full">
            {session.kind === 'botanist_watering' && (
              <WateringSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
            {session.kind === 'botanist_lamp_fuse' && (
              <LampFuseSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
            {session.kind === 'scooter_tuneup' && (
              <ScooterTuneupSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
            {session.kind === 'residence_calibration' && (
              <ResidenceCalibrationSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
            {session.kind === 'eco_waste_sorting' && (
              <EcoWasteSortingSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
            {session.kind === 'boutique_style_match' && (
              <BoutiqueStyleMatchSvgBoard
                key={session.sessionId}
                config={session}
                isPlaying={isPlaying}
                onMistake={handleMistake}
                onSuccess={handleSuccess}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CitizenJobMinigameModal;
