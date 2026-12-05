import React, { useEffect, useState } from 'react';
import { Check, Gift, Navigation, NotebookPen, X } from 'lucide-react';
import {
  CITY_MILESTONE_MISSIONS,
  DAILY_ALL_CLEAR_BONUS,
  REPEATABLE_DAILY_MISSIONS,
  formatDailyResetCountdown,
  summarizeDailyMissions,
  type DailyMissionCategory,
  type DailyMissionDefinition,
  type DailyMissionId,
  type DailyMissionsState,
} from '../game/cerriaDailyMissions';
import type { CityTransitStationId } from '../game/cerriaRules';
import { DailyMissionArtwork } from './DailyMissionArtwork';
import { soundEngine } from '../game/audio';

export interface DailyMissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  embeddedInPhone?: boolean;
  missionsState: DailyMissionsState;
  activeMissionId?: DailyMissionId | null;
  claimedPlotSummary: {
    hasClaimedPlot: boolean;
    team: 'blue' | 'red' | null;
    plotIndex: number | null;
  };
  onClaimMission: (missionId: DailyMissionId) => void;
  onClaimAllClearBonus: () => void;
  onClaimAllMissions?: (scope: DailyMissionCategory) => void;
  onShortcutTravel: (missionId: DailyMissionId, stationId: CityTransitStationId) => void;
  dailyXpEarned?: number;
  dailyXpMax?: number;
  dailyCerbucksEarned?: number;
  dailyCerbucksMax?: number;
}

const InkStrikeSvg: React.FC<{ variant?: 'rose' | 'ink' }> = ({ variant = 'rose' }) => (
  <svg
    viewBox="0 0 180 12"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="mission-ink-strike-svg pointer-events-none absolute -inset-x-1 top-1/2 -translate-y-1/2 w-[calc(100%+8px)] h-[10px]"
  >
    <path
      d="M2 6.8 C 36 4.4, 72 8.2, 110 5.5 C 138 3.9, 160 7.1, 178 5.2"
      fill="none"
      stroke={variant === 'rose' ? '#be123c' : '#334155'}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeOpacity="0.86"
    />
  </svg>
);

const SketchCheckbox: React.FC<{ checked: boolean }> = ({ checked }) => (
  <svg
    viewBox="0 0 22 22"
    aria-hidden="true"
    className="w-[18px] h-[18px] shrink-0"
  >
    <path
      d="M3.5 4.2 L17.8 3.6 L18.4 18.1 L4.1 18.5 Z"
      fill={checked ? '#dcfce7' : '#fffdf5'}
      stroke={checked ? '#15803d' : '#64748b'}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {checked && (
      <path
        d="M5.6 11.4 L9.8 15.2 L16.8 6.4"
        fill="none"
        stroke="#15803d"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

const SPIRAL_RING_SLOTS = Array.from({ length: 11 }, (_, idx) => idx);

const NotebookSpiralRings: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute top-0 inset-x-5 sm:inset-x-7 z-20 flex items-start justify-between"
  >
    {SPIRAL_RING_SLOTS.map((slot) => (
      <svg
        key={slot}
        viewBox="0 0 18 24"
        className="w-[15px] h-[22px] drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
      >
        <defs>
          <linearGradient id={`spiralWire-${slot}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        {/* Punched circular hole at top edge of the purple binder */}
        <circle cx="9" cy="18.2" r="3.1" fill="#1e1b4b" fillOpacity="0.82" />
        <circle cx="9" cy="18.2" r="2.1" fill="#0f172a" fillOpacity="0.72" />
        {/* Twin metallic wire loops arching over the top edge */}
        <path
          d="M5.6 18.2 C5.0 7.2, 5.4 2.2, 7.6 2.2 C9.3 2.2, 9.6 7.5, 8.9 18.2"
          fill="none"
          stroke={`url(#spiralWire-${slot})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M9.6 18.2 C9.0 7.2, 9.4 2.2, 11.6 2.2 C13.3 2.2, 13.6 7.5, 12.9 18.2"
          fill="none"
          stroke={`url(#spiralWire-${slot})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    ))}
  </div>
);

export const DailyMissionsModal: React.FC<DailyMissionsModalProps> = ({
  isOpen,
  onClose,
  embeddedInPhone = false,
  missionsState,
  activeMissionId = null,
  claimedPlotSummary,
  onClaimMission,
  onClaimAllClearBonus,
  onClaimAllMissions,
  onShortcutTravel,
  dailyXpEarned = 0,
  dailyXpMax = 1200,
  dailyCerbucksEarned = 0,
  dailyCerbucksMax = 500,
}) => {
  const summary = summarizeDailyMissions(missionsState);
  const [activeTab, setActiveTab] = useState<DailyMissionCategory>('daily');
  const [expandedHintId, setExpandedHintId] = useState<DailyMissionId | null>(null);
  const [resetCountdown, setResetCountdown] = useState<string>(() =>
    formatDailyResetCountdown(),
  );

  useEffect(() => {
    if (!isOpen) return;
    setResetCountdown(formatDailyResetCountdown());
    const dailyHasClaimable = summary.dailyClaimableCount > 0 || summary.bonusReady;
    const milestoneHasClaimable = summary.milestoneClaimableCount > 0;
    if (!dailyHasClaimable && milestoneHasClaimable) {
      setActiveTab('milestone');
    } else {
      setActiveTab('daily');
    }
    setExpandedHintId(null);

    const timer = window.setInterval(() => {
      setResetCountdown(formatDailyResetCountdown());
    }, 30000);
    return () => window.clearInterval(timer);
    // Only pick the initial tab when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const resolveStationForMission = (
    missionId: DailyMissionId,
    defaultStationId: CityTransitStationId,
  ): CityTransitStationId => {
    if (missionId === 'visit_claimed_house' && claimedPlotSummary.hasClaimedPlot) {
      return claimedPlotSummary.team === 'blue' ? 'south_residence' : 'north_residence';
    }
    return defaultStationId;
  };

  const goFishingEntry = missionsState.missions.go_fishing;
  const meetKaiEntry = missionsState.missions.meet_kai;
  const visibleDailyMissions = REPEATABLE_DAILY_MISSIONS.filter((def) => {
    // Progressive chain: `meet_kai` unlocks after catching a fish (or immediately if player met Kai early).
    if (def.id === 'meet_kai') {
      return goFishingEntry.progress >= 1 || meetKaiEntry.progress >= 1;
    }
    // Once `go_fishing` has been claimed, `meet_kai` cleanly takes its slot in the progressive list.
    if (def.id === 'go_fishing') {
      return !goFishingEntry.claimed;
    }
    return true;
  });

  const activeMissions: readonly DailyMissionDefinition[] =
    activeTab === 'daily' ? visibleDailyMissions : CITY_MILESTONE_MISSIONS;

  const activeTabClaimableCount =
    activeTab === 'daily'
      ? summary.dailyClaimableCount + (summary.bonusReady ? 1 : 0)
      : summary.milestoneClaimableCount;

  const buyHouseDone = missionsState.missions.buy_house.progress >= 1;

  const handleClaimAll = () => {
    if (activeTabClaimableCount <= 0) return;
    if (onClaimAllMissions) {
      onClaimAllMissions(activeTab);
      return;
    }
    for (const def of activeMissions) {
      const entry = missionsState.missions[def.id];
      if (entry.progress >= def.targetCount && !entry.claimed) {
        onClaimMission(def.id);
      }
    }
    if (activeTab === 'daily' && summary.bonusReady) {
      onClaimAllClearBonus();
    }
  };

  const renderMissionRow = (def: DailyMissionDefinition) => {
    const entry = missionsState.missions[def.id];
    const isComplete = entry.progress >= def.targetCount;
    const isClaimed = entry.claimed;
    const isTracked = !isComplete && activeMissionId === def.id;
    const isExpanded = expandedHintId === def.id;
    const targetStationId = resolveStationForMission(def.id, def.shortcutStationId);
    const needsHouseDeedFirst =
      (def.id === 'claim_plot_house' || def.id === 'visit_claimed_house') &&
      !buyHouseDone &&
      !isComplete &&
      entry.progress === 0;
    const isStruckThrough = isComplete || isClaimed;

    return (
      <div
        key={def.id}
        data-daily-mission-card={def.id}
        className={`border-b border-slate-300/60 last:border-b-0 transition-colors ${
          isTracked
            ? 'bg-sky-100/55'
            : isComplete && !isClaimed
              ? 'bg-emerald-100/45'
              : isClaimed
                ? 'bg-transparent'
                : 'hover:bg-amber-100/35'
        }`}
      >
        <div className="flex items-center gap-2 py-2.5 pl-2.5 pr-1">
          {/* Margin-Gutter Sketch Checkbox + Artwork Tile */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setExpandedHintId((prev) => (prev === def.id ? null : def.id));
            }}
            aria-label={`Details for ${def.title}`}
            className="flex items-center gap-4 shrink-0 cursor-pointer transition-transform active:scale-95"
          >
            <span className="w-[22px] flex items-center justify-center shrink-0">
              <SketchCheckbox checked={isStruckThrough} />
            </span>
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                isComplete && !isClaimed
                  ? 'bg-emerald-100/80 border-emerald-400/60'
                  : isClaimed
                    ? 'bg-slate-100/80 border-slate-300/70 opacity-75'
                    : 'bg-amber-50/90 border-slate-300/70'
              }`}
            >
              <DailyMissionArtwork missionId={def.id} className="w-6 h-6" />
            </span>
          </button>

          {/* Handwritten Mission Info */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setExpandedHintId((prev) => (prev === def.id ? null : def.id));
            }}
            className="min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <span
                className={`relative inline-block max-w-full font-handwriting text-[16px] font-bold leading-[1.15] tracking-[0.01em] ${
                  isStruckThrough ? 'text-slate-500' : 'text-slate-900'
                }`}
              >
                <span className="block truncate">{def.title}</span>
                {isStruckThrough && <InkStrikeSvg variant="rose" />}
              </span>
            </div>

            <div
              className={`font-handwriting text-[13.5px] leading-snug line-clamp-1 mt-0.5 ${
                isClaimed ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {def.description}
            </div>

            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[10.5px] font-mono tabular-nums">
              <span className="text-amber-700 font-semibold">+{def.rewardCerbuck} CerBucks</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-emerald-700 font-semibold">+{def.rewardXp} XP</span>
              {isTracked && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sky-700 font-sans font-semibold">Tracking</span>
                </>
              )}
              {!isComplete && !isTracked && needsHouseDeedFirst && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 font-sans">Needs Apartment Deed</span>
                </>
              )}
              {def.id === 'visit_claimed_house' &&
                claimedPlotSummary.hasClaimedPlot &&
                claimedPlotSummary.plotIndex != null && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-600 font-sans font-medium">
                      Plot #{claimedPlotSummary.plotIndex}
                    </span>
                  </>
                )}
            </div>
          </button>

          {/* 1-Tap Action Control / Ink Stamp */}
          <div className="shrink-0">
            {isClaimed ? (
              <div
                data-daily-mission-claimed={def.id}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 -rotate-6 rounded-md border border-emerald-600/45 bg-emerald-50/80 font-handwriting-script text-[16px] font-bold text-emerald-700 whitespace-nowrap select-none"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                <span>Done</span>
              </div>
            ) : isComplete ? (
              <button
                type="button"
                data-daily-mission-claim-btn={def.id}
                onClick={() => onClaimMission(def.id)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11.5px] whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer active:scale-95"
              >
                Claim
              </button>
            ) : (
              <button
                type="button"
                data-daily-mission-go-btn={def.id}
                onClick={() => {
                  soundEngine.playUiClick();
                  onShortcutTravel(def.id, targetStationId);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl font-semibold text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95 ${
                  isTracked
                    ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-xs'
                    : 'bg-violet-100 hover:bg-violet-200 text-violet-900 border border-violet-300/75'
                }`}
              >
                <Navigation className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                <span>{isTracked ? 'Active' : 'Go'}</span>
              </button>
            )}
          </div>
        </div>

        {isExpanded && (
          <div className="mb-2.5 ml-[48px] mr-1 pl-2.5 pr-2 py-1.5 rounded-r-lg border-l-2 border-amber-500/75 bg-amber-100/55 font-handwriting text-[13.5px] text-slate-700 leading-snug flex items-center justify-between gap-2">
            <span>{def.hintText}</span>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 shrink-0">
              {entry.progress}/{def.targetCount}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderNotepadSheet = (showStandaloneClose: boolean) => (
    <div className="relative flex flex-col h-full min-h-0 pt-2.5 select-none">
      <NotebookSpiralRings />
      <div
        className={`flex flex-col h-full min-h-0 overflow-hidden bg-[#fffdf5] text-slate-900 ${
          embeddedInPhone
            ? 'rounded-[22px] border border-black/15 shadow-[0_14px_34px_rgba(0,0,0,0.34)]'
            : 'rounded-[26px] border border-black/20 shadow-[0_24px_70px_rgba(0,0,0,0.58)]'
        }`}
      >
        {/* Purple Binder Header — Echoes CERRIA OS Home Missions Note Widget */}
        <div className="bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white px-4 pt-4 pb-2.5 border-b border-purple-700/25 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
            <NotebookPen className="w-4 h-4 stroke-[2.1] text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-handwriting text-[20px] font-bold tracking-wide leading-none text-white">
              Daily Missions
            </h2>
            <p className="text-[11px] text-purple-100 mt-1 font-mono tabular-nums truncate">
              {activeTab === 'daily' ? (
                <>
                  <span className="font-sans">Resets in </span>
                  <span>{resetCountdown}</span>
                  <span className="mx-1.5 opacity-60" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {summary.dailyCompletedCount}/{summary.dailyTotalCount}
                  </span>
                  <span className="font-sans"> done</span>
                </>
              ) : (
                <>
                  <span className="font-sans">City Milestones</span>
                  <span className="mx-1.5 opacity-60" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {summary.milestoneCompletedCount}/{summary.milestoneTotalCount}
                  </span>
                  <span className="font-sans"> done</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeTabClaimableCount > 1 && (
            <button
              type="button"
              onClick={handleClaimAll}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-semibold whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer active:scale-95"
            >
              Claim All ({activeTabClaimableCount})
            </button>
          )}
          {showStandaloneClose && (
            <button
              type="button"
              data-daily-missions-close-btn="true"
              onClick={() => {
                soundEngine.playUiCancel();
                onClose();
              }}
              aria-label="Close Daily Missions"
              className="w-8 h-8 rounded-full bg-white/18 hover:bg-white/28 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Paper Index Tabs: Daily vs Milestones */}
      <div
        role="tablist"
        aria-label="Mission categories"
        className="grid grid-cols-2 gap-1.5 px-3 py-2 bg-[#f8f2e2] border-b border-amber-900/12 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'daily'}
          onClick={() => {
            soundEngine.playUiClick();
            setActiveTab('daily');
            setExpandedHintId(null);
          }}
          className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'daily'
              ? 'bg-[#fffdf5] text-slate-900 border border-amber-900/15 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Daily</span>
          <span
            className={`font-mono tabular-nums text-[10.5px] ${
              activeTab === 'daily' ? 'text-purple-700' : 'text-slate-500'
            }`}
          >
            {summary.dailyCompletedCount}/{summary.dailyTotalCount}
          </span>
          {activeTab !== 'daily' &&
            summary.dailyClaimableCount + (summary.bonusReady ? 1 : 0) > 0 && (
              <span className="font-mono tabular-nums text-[10.5px] font-bold text-emerald-700">
                +{summary.dailyClaimableCount + (summary.bonusReady ? 1 : 0)}
              </span>
            )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'milestone'}
          onClick={() => {
            soundEngine.playUiClick();
            setActiveTab('milestone');
            setExpandedHintId(null);
          }}
          className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'milestone'
              ? 'bg-[#fffdf5] text-slate-900 border border-amber-900/15 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Milestones</span>
          <span
            className={`font-mono tabular-nums text-[10.5px] ${
              activeTab === 'milestone' ? 'text-purple-700' : 'text-slate-500'
            }`}
          >
            {summary.milestoneCompletedCount}/{summary.milestoneTotalCount}
          </span>
          {activeTab !== 'milestone' && summary.milestoneClaimableCount > 0 && (
            <span className="font-mono tabular-nums text-[10.5px] font-bold text-emerald-700">
              +{summary.milestoneClaimableCount}
            </span>
          )}
        </button>
      </div>

      {/* Ruled Notepad Scroll Area — Margin checkboxes in left gutter; body aligned at 48px rail */}
      <div className="mission-notepad-paper flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-3 py-2 space-y-2.5">
        {/* Handwritten Checklist Rows */}
        <div>
          {activeMissions.map((def) => renderMissionRow(def))}
        </div>

        {/* All-Clear Bonus Note Strip (Below Mission List) */}
        {activeTab === 'daily' && (
          <div
            className={`ml-[48px] rounded-xl border px-3 py-2 transition-colors ${
              summary.bonusReady
                ? 'bg-emerald-100/70 border-emerald-400/60'
                : 'bg-amber-100/45 border-amber-300/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    summary.bonusReady
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-200/80 text-amber-800'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="min-w-0">
                    <span
                      className={`relative inline-block font-handwriting text-[15.5px] font-bold leading-tight ${
                        summary.bonusClaimed ? 'text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      <span>All-Clear Daily Bonus</span>
                      {summary.bonusClaimed && <InkStrikeSvg variant="rose" />}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono tabular-nums text-slate-600 mt-0.5">
                    <span className="text-amber-700 font-semibold">
                      +{DAILY_ALL_CLEAR_BONUS.rewardCerbuck} CerBucks
                    </span>
                    <span className="mx-1 text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-700 font-semibold">
                      +{DAILY_ALL_CLEAR_BONUS.rewardXp} XP
                    </span>
                  </div>
                </div>
              </div>

              {summary.bonusClaimed ? (
                <span
                  data-daily-bonus-claimed="true"
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 -rotate-6 rounded-md border border-emerald-600/45 bg-emerald-50/85 font-handwriting-script text-[15px] font-bold text-emerald-700 shrink-0 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  <span>Claimed</span>
                </span>
              ) : summary.bonusReady ? (
                <button
                  type="button"
                  data-daily-bonus-claim-btn="true"
                  onClick={onClaimAllClearBonus}
                  className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-semibold whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer active:scale-95"
                >
                  Claim
                </button>
              ) : (
                <span className="text-[11.5px] font-bold font-mono tabular-nums text-slate-700 shrink-0">
                  {summary.dailyCompletedCount}/{summary.dailyTotalCount}
                </span>
              )}
            </div>

            {/* 4-Step Segmented Progress Track */}
            <div
              className="grid gap-1.5 mt-2"
              style={{
                gridTemplateColumns: `repeat(${summary.dailyTotalCount}, minmax(0, 1fr))`,
              }}
              aria-hidden="true"
            >
              {REPEATABLE_DAILY_MISSIONS.map((def, idx) => {
                const filled = idx < summary.dailyCompletedCount;
                return (
                  <div
                    key={def.id}
                    className={`h-1.5 rounded-full transition-colors ${
                      filled ? 'bg-emerald-600' : 'bg-slate-300/75'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Global Daily Earn Cap Note (Footer Below All-Clear Bonus) */}
        {activeTab === 'daily' && (
          <div
            data-daily-earn-cap-card="true"
            className="ml-[48px] border-t border-dashed border-slate-300/85 pt-2.5 pb-1 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-handwriting text-[15.5px] font-bold text-slate-800">
                Daily Earn Cap
              </span>
              <span className="text-[10.5px] font-mono text-slate-500">
                Resets 00:00
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                  <span className="text-amber-700 font-semibold">CerBucks</span>
                  <span className="text-slate-900 font-bold">
                    {dailyCerbucksEarned}/{dailyCerbucksMax}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200/90 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((dailyCerbucksEarned / Math.max(1, dailyCerbucksMax)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                  <span className="text-emerald-700 font-semibold">Daily XP</span>
                  <span className="text-slate-900 font-bold">
                    {dailyXpEarned}/{dailyXpMax}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200/90 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((dailyXpEarned / Math.max(1, dailyXpMax)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );

  if (embeddedInPhone) {
    return (
      <div
        data-daily-missions-modal="true"
        className="relative w-full h-full bg-transparent px-2.5 pt-1.5 pb-2 flex flex-col overflow-hidden"
      >
        {renderNotepadSheet(false)}
      </div>
    );
  }

  return (
    <div
      data-daily-missions-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Missions"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm pointer-events-auto cerria-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] max-h-[85vh] flex flex-col overflow-hidden cerria-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {renderNotepadSheet(true)}
      </div>
    </div>
  );
};

