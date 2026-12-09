import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Gauge,
  Leaf,
  Package,
  Recycle,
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
import { CurrencyEmbossedEmblem } from './WalletCurrencyCardStack';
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
              <rect x="0" y="3" width="4" height="10" rx="1" fill="#94a338" opacity="0" />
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
      } else if (e.key === 'Enter' && tracker.status !== 'playing') {
        e.preventDefault();
        if (tracker.status === 'failed') {
          onFail(session, computeMinigameOutcome(tracker, session.isSpotTask));
        } else if (tracker.status === 'passed') {
          onPass(session, computeMinigameOutcome(tracker, session.isSpotTask));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, onFail, onPass, session, tracker]);

  if (!session) return null;

  const outcome = computeMinigameOutcome(tracker, session.isSpotTask);
  const isPlaying = tracker.status === 'playing';
  const remainingAttempts = Math.max(0, tracker.maxAttempts - outcome.mistakes);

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
        {/* Minimal Translucent Floating HUD Header Bar (shown while playing) */}
        {isPlaying && (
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
                onClick={onCancel}
                aria-label="Close mini-game"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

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

        {/* Frameless Physical Object Stage OR Unified CerBucks Payout / Fail Receipt Card */}
        {tracker.status === 'passed' ? (
          <div className="w-full max-w-[396px] overflow-hidden rounded-[22px] border border-white/15 bg-slate-900/92 text-white shadow-[0_24px_60px_rgba(2,6,23,0.72)] backdrop-blur-xl">
            {/* Compact Integrated Header Strip */}
            <div className="flex items-center justify-between gap-2.5 border-b border-white/10 bg-slate-950/60 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/8">
                  {headerIcon}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{session.title}</p>
                  <p className="truncate text-[10.5px] text-slate-400">
                    {session.employerName} · {session.subtitle}
                  </p>
                </div>
              </div>
              <CompactFuseAttemptMeter tracker={tracker} />
            </div>

            {/* Centerpiece CerBuck SVG & Reward Showcase */}
            <div className="px-5 pt-5 pb-4">
              <div className="relative flex flex-col items-center rounded-2xl border border-emerald-400/25 bg-gradient-to-b from-emerald-950/55 via-slate-950/70 to-slate-950/90 px-4 py-4 shadow-inner">
                <div className="relative flex items-center justify-center">
                  <div
                    className="pointer-events-none absolute -inset-3 rounded-full bg-emerald-400/18 blur-xl"
                    aria-hidden="true"
                  />
                  <CurrencyEmbossedEmblem currency="CERBUCK" className="relative h-16 w-16" />
                </div>

                <h3 className="mt-2.5 text-[15px] font-bold tracking-tight text-white">
                  {outcome.isPerfect ? 'Perfect! Zero Mistakes' : 'Task Completed'}
                </h3>

                {/* Structured Stats Strip */}
                <div className="mt-3 grid w-full grid-cols-2 gap-2">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Accuracy
                    </span>
                    <span className="mt-0.5 font-mono text-xs font-bold tabular-nums text-slate-100">
                      {remainingAttempts} / {tracker.maxAttempts} Intact
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-200/80">
                      Skill Bonus
                    </span>
                    <span className="mt-0.5 font-mono text-xs font-bold tabular-nums text-emerald-300">
                      +{outcome.skillBonusCerbuck} CerBucks
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={() => onPass(session, outcome)}
                className="mt-4 flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400 to-emerald-600 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-[0_6px_20px_rgba(16,185,129,0.28)] transition-all hover:brightness-105 active:translate-y-[1px] cursor-pointer"
              >
                <span>Continue</span>
              </button>
            </div>
          </div>
        ) : tracker.status === 'failed' ? (
          <div className="w-full max-w-[396px] overflow-hidden rounded-[22px] border border-rose-400/30 bg-slate-900/92 text-white shadow-[0_24px_60px_rgba(2,6,23,0.72)] backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2.5 border-b border-white/10 bg-slate-950/60 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/8">
                  {headerIcon}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{session.title}</p>
                  <p className="truncate text-[10.5px] text-slate-400">
                    {session.employerName} · {session.subtitle}
                  </p>
                </div>
              </div>
              <CompactFuseAttemptMeter tracker={tracker} />
            </div>

            <div className="px-5 pt-5 pb-4 text-center">
              <div className="flex flex-col items-center rounded-2xl border border-rose-400/25 bg-gradient-to-b from-rose-950/50 to-slate-950/85 px-4 py-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h3 className="mt-2.5 text-[15px] font-bold tracking-tight text-white">
                  Task Failed · 3 / 3 Attempts Used
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {feedback?.text ?? 'Out of attempts. Task was not completed and no payout was issued.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onFail(session, outcome)}
                className="mt-4 w-full min-h-[42px] rounded-xl border border-white/15 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 cursor-pointer"
              >
                Close & Retry On Site
              </button>
            </div>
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
