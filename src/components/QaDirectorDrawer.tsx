import React, { useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  Gamepad2,
  MapPin,
  Package,
  PhoneCall,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Store,
  Users,
  Wallet,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  CLOSENESS_UNLOCK_ORDER,
  NAMED_NPC_IDS,
  type NpcClosenessStore,
  type NpcId,
} from '../game/npcClosenessEngine';
import { NPC_EMOTION_TAGS, type NpcEmotionTag } from '../game/npcPersonaRegistry';
import {
  CITY_RENTAL_LOTS,
  FLAGSHIP_RESERVED_LOT_IDS,
  SHOP_BUILDING_FORMS,
  SHOP_BUILDING_FORM_IDS,
  getFlagshipShowcaseLotMeta,
  type ShopBuildingFormId,
} from '../game/cerriaCityRentalLotsRules';
import {
  APARTMENT_BUILDING_MODELS,
  APARTMENT_BUILDING_MODEL_IDS,
  type ApartmentBuildingModelId,
} from '../game/cerriaHouseSceneBuilder';
import { resolveLotLifecycleStatus, type LotRentalStore } from '../game/shopRentalEngine';
import {
  CITIZEN_JOB_CATALOG,
  EXPRESS_DELIVERY_ORDER_CATALOG,
  RESIDENCE_INSPECTOR_DISTRICT_ZONES,
  formatJobTrackerHudSummary,
  getCitizenJobCatalogEntry,
  type ActiveCitizenJobState,
  type CitizenJobKind,
  type KioskJobId,
  type ResidenceInspectorDistrictZone,
} from '../game/cerriaCitizenJobs';
import { evaluateJobSocialAccess } from '../game/cerriaSocialJobNetwork';
import {
  CITY_MILESTONE_MISSIONS,
  DAILY_MISSIONS_CATALOG,
  REPEATABLE_DAILY_MISSIONS,
  summarizeDailyMissions,
  type DailyMissionId,
  type DailyMissionsState,
} from '../game/cerriaDailyMissions';
import type { JobMinigameKind } from '../game/cerriaJobMinigames';
import type { CityTransitStationId } from '../game/cerriaRules';
import {
  QA_CLOSENESS_PRESETS,
  QA_JOB_MINIGAME_LABELS,
  buildQaNpcClosenessDiagnostic,
  evaluateQaShopLotDiagnostic,
  resolveQaNextJobObjectiveTarget,
  type QaArenaTelemetrySnapshot,
  type QaBillboardTestPreset,
  type QaDailyMissionAction,
  type QaDirectorState,
  type QaShopLeaseStatePreset,
} from '../game/qaDirectorMode';

type QaTabId = 'items' | 'director' | 'jobs' | 'shops' | 'sensors';

const NPC_DISPLAY_LABELS: Record<NpcId, { name: string; role: string }> = {
  hana: { name: 'Hana', role: 'West Merchant' },
  kai: { name: 'Kai', role: 'Harbor Host' },
  mira: { name: 'Mira', role: 'Beach Dancer' },
  nadia: { name: 'Nadia', role: 'Central Merchant' },
  tari: { name: 'Tari', role: 'Cafe Staff' },
  bima: { name: 'Bima', role: 'Scooter Mechanic' },
  kenji: { name: 'Kenji', role: 'Park Steward' },
  raka: { name: 'Raka', role: 'Beach Security' },
};

const WORLD_HOUR_PRESETS: Array<{ label: string; hour: number | null }> = [
  { label: 'Auto', hour: null },
  { label: '08:00', hour: 8 },
  { label: '13:00', hour: 13 },
  { label: '18:30', hour: 18.5 },
  { label: '22:30', hour: 22.5 },
];

const SHOP_FORM_SHORT_LABELS: Record<ShopBuildingFormId, { short: string; tag: string }> = {
  glass_corner_3story: { short: 'Glass Corner', tag: '3F · 13.4m' },
  canopy_storefront_2story: { short: 'Canopy Store', tag: '2F · 13.3m' },
  brick_rooftop_deck: { short: 'Brick Deck', tag: '2F · 12.6m' },
};

const SHOP_LEASE_PRESETS: Array<{ id: QaShopLeaseStatePreset; label: string }> = [
  { id: 'available', label: 'Available' },
  { id: 'rented_30d', label: 'Rented 30d' },
  { id: 'expiring_soon', label: '<24h Left' },
  { id: 'grace_3d', label: 'Grace 3d' },
  { id: 'expired_freeing', label: 'Expired' },
];

const SHOP_BILLBOARD_PRESETS: Array<{ id: QaBillboardTestPreset; label: string }> = [
  { id: 'blank', label: 'Blank' },
  { id: 'uv_grid', label: 'UV Grid' },
  { id: 'brand_day', label: 'Day Brand' },
  { id: 'neon_night', label: 'Night Neon' },
];

export type QaNewPlayerSimPhase = 'welcome' | 'smartphone' | 'bottom_dock' | 'character_creator';

export interface QaDirectorDrawerProps {
  qaState: QaDirectorState;
  realGold: number;
  effectiveGold: number;
  closenessStore: NpcClosenessStore;
  lotRentalStore: LotRentalStore;
  telemetry: QaArenaTelemetrySnapshot | null;
  onUpdateQaState: (patch: Partial<QaDirectorState>) => void;
  onAddQaWalletCerbuck: (amount: number) => void;
  onResetQaWalletBonus: () => void;
  onRestoreOriginalSnapshot: () => void;
  onSetNpcClosenessPreset: (target: NpcId | 'all', score: number) => void;
  onSimulateNpcDecay: (target: NpcId | 'all', days: number) => void;
  onTeleportToNpc: (npcId: NpcId) => void;
  onSummonNpc: (npcId: NpcId) => void;
  onTriggerNpcEmotion: (npcId: NpcId, emotion: NpcEmotionTag) => void;
  onTriggerProactiveTopic: (npcId: NpcId) => void;
  onTriggerGiftTest: (npcId: NpcId) => void;
  onTriggerWalkTogether: (npcId: NpcId) => void;
  onTriggerPairPose: (npcId: NpcId) => void;
  onTriggerRideTogether: (npcId: NpcId) => void;
  onQaPlaceShopBuilding: (lotId: string, formId: ShopBuildingFormId | null) => void;
  onQaSetShopLeasePreset: (lotId: string, preset: QaShopLeaseStatePreset) => void;
  onQaSetShopBillboardPreset: (lotId: string, preset: QaBillboardTestPreset) => void;
  onQaTeleportToLot: (lotId: string) => void;
  onQaOpenLotRentalModal: (lotId: string) => void;
  onQaResetShopsOverride: () => void;
  onQaEnterApartment?: (modelId: ApartmentBuildingModelId, mode: 'visit' | 'studio') => void;
  onQaExitApartment?: () => void;
  onQaOpenApartmentsCatalog?: () => void;
  hanaTourPhase?: 'none' | 'welcome' | 'smartphone' | 'bottom_dock';
  hanaTourStepIdx?: number;
  hideFloatingToggle?: boolean;
  onQaSimulateNewPlayerTour?: (phase: QaNewPlayerSimPhase) => void;
  onQaStopOnboardingTour?: () => void;
  isFreeCameraPreviewActive?: boolean;
  onToggleFreeCameraPreview?: (active: boolean) => void;
  activeCitizenJob: ActiveCitizenJobState;
  dailyMissionsState: DailyMissionsState;
  onQaStartCitizenJobInstant: (jobId: KioskJobId, expressOrderId?: string) => void;
  onQaTriggerCitizenJobCall: (kind: CitizenJobKind, expressOrderId?: string) => void;
  onQaTeleportToJobObjective: (jobId?: KioskJobId) => void;
  onQaAdvanceActiveJobStep: () => string;
  onQaCancelActiveJob: () => void;
  onQaPreviewJobMinigame: (kind: JobMinigameKind) => void;
  onQaMutateDailyMission: (action: QaDailyMissionAction) => void;
  onQaFocusMission: (missionId: DailyMissionId, stationId: CityTransitStationId) => void;
  onQaOpenMissionsModal: () => void;
}

export const QaDirectorDrawer: React.FC<QaDirectorDrawerProps> = ({
  qaState,
  realGold,
  effectiveGold,
  closenessStore,
  lotRentalStore,
  telemetry,
  onUpdateQaState,
  onAddQaWalletCerbuck,
  onResetQaWalletBonus,
  onRestoreOriginalSnapshot,
  onSetNpcClosenessPreset,
  onSimulateNpcDecay,
  onTeleportToNpc,
  onSummonNpc,
  onTriggerNpcEmotion,
  onTriggerProactiveTopic,
  onTriggerGiftTest,
  onTriggerWalkTogether,
  onTriggerPairPose,
  onTriggerRideTogether,
  onQaPlaceShopBuilding,
  onQaSetShopLeasePreset,
  onQaSetShopBillboardPreset,
  onQaTeleportToLot,
  onQaOpenLotRentalModal,
  onQaResetShopsOverride,
  onQaEnterApartment,
  onQaExitApartment,
  onQaOpenApartmentsCatalog,
  hanaTourPhase = 'none',
  hanaTourStepIdx = 0,
  hideFloatingToggle = false,
  onQaSimulateNewPlayerTour,
  onQaStopOnboardingTour,
  isFreeCameraPreviewActive = false,
  onToggleFreeCameraPreview,
  activeCitizenJob,
  dailyMissionsState,
  onQaStartCitizenJobInstant,
  onQaTriggerCitizenJobCall,
  onQaTeleportToJobObjective,
  onQaAdvanceActiveJobStep,
  onQaCancelActiveJob,
  onQaPreviewJobMinigame,
  onQaMutateDailyMission,
  onQaFocusMission,
  onQaOpenMissionsModal,
}) => {
  const [activeTab, setActiveTab] = useState<QaTabId>('items');
  const [selectedNpc, setSelectedNpc] = useState<NpcId>('mira');
  const [selectedJobId, setSelectedJobId] = useState<KioskJobId>('eco_cleanup');
  const [selectedExpressOrderId, setSelectedExpressOrderId] = useState<string>(
    EXPRESS_DELIVERY_ORDER_CATALOG[0]?.orderId ?? 'order_mira_matcha_set',
  );
  const [selectedInspectorZone, setSelectedInspectorZone] =
    useState<ResidenceInspectorDistrictZone>('central_plaza');
  const [selectedMissionId, setSelectedMissionId] = useState<DailyMissionId>('meet_hana');
  const [selectedLotId, setSelectedLotId] = useState<string>(
    CITY_RENTAL_LOTS.find((l) => !FLAGSHIP_RESERVED_LOT_IDS.has(l.slotId))?.slotId ?? 'lot-n-03',
  );
  const [selectedApartmentId, setSelectedApartmentId] =
    useState<ApartmentBuildingModelId>('spring_courtyard_villa');
  const [lastActionNote, setLastActionNote] = useState<string>('');

  const note = (msg: string) => setLastActionNote(msg);

  const selectedJobEntry = useMemo(
    () => getCitizenJobCatalogEntry(selectedJobId),
    [selectedJobId],
  );
  const selectedJobSocial = useMemo(
    () => evaluateJobSocialAccess(closenessStore, selectedJobId),
    [closenessStore, selectedJobId],
  );
  const activeJobHud = useMemo(
    () => formatJobTrackerHudSummary(activeCitizenJob, Date.now()),
    [activeCitizenJob],
  );
  const nextActiveObjective = useMemo(
    () =>
      resolveQaNextJobObjectiveTarget(
        activeCitizenJob,
        telemetry?.playerX ?? 0,
        telemetry?.playerZ ?? 0,
      ),
    [activeCitizenJob, telemetry?.playerX, telemetry?.playerZ],
  );
  const missionsSummary = useMemo(
    () => summarizeDailyMissions(dailyMissionsState),
    [dailyMissionsState],
  );
  const selectedMissionDef = useMemo(
    () => DAILY_MISSIONS_CATALOG.find((m) => m.id === selectedMissionId) ?? DAILY_MISSIONS_CATALOG[0],
    [selectedMissionId],
  );
  const selectedMissionProgress = dailyMissionsState.missions[selectedMissionDef.id];

  const selectedDiag = useMemo(
    () => buildQaNpcClosenessDiagnostic(closenessStore, selectedNpc),
    [closenessStore, selectedNpc],
  );

  const selectedTelemetry = useMemo(() => {
    if (!telemetry) return null;
    return telemetry.npcs.find((n) => n.npcId === selectedNpc) ?? null;
  }, [telemetry, selectedNpc]);

  const stuckNpcCount = useMemo(() => {
    if (!telemetry) return 0;
    return telemetry.npcs.filter((n) => n.stuckTimer > 0.5 || n.consecutiveStuckReplans > 0).length;
  }, [telemetry]);

  const selectedShopDiag = useMemo(
    () => evaluateQaShopLotDiagnostic(lotRentalStore, selectedLotId),
    [lotRentalStore, selectedLotId],
  );
  const selectedFlagshipMeta = useMemo(
    () => getFlagshipShowcaseLotMeta(selectedLotId),
    [selectedLotId],
  );

  const selectedLotRenderMode = telemetry?.shops?.renderModeBySlotId[selectedLotId] ?? 'none';

  const allPreviewOn =
    qaState.previewApparelAndPoses &&
    qaState.previewVehicles &&
    qaState.previewMerchantAndShops &&
    qaState.previewCafeGifts;

  if (!qaState.drawerOpen) {
    if (hideFloatingToggle) {
      return null;
    }
    return (
      <div
        style={{
          top: 'max(0.65rem, var(--safe-top))',
          left: 'max(0.75rem, var(--safe-left))',
        }}
        className="fixed z-[65] pointer-events-auto select-none flex items-center"
      >
        <button
          type="button"
          data-qa-director-toggle="true"
          onClick={() => onUpdateQaState({ drawerOpen: true })}
          title="Open Dev QA Director (Ctrl+Shift+Q)"
          className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0d121d]/90 hover:bg-[#161f33] text-slate-100 border border-emerald-400/40 shadow-lg text-[10.5px] font-semibold tracking-tight cursor-pointer transition-colors"
        >
          <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
          <span>QA Director</span>
          <span className="text-[9.5px] font-mono text-slate-400">
            {qaState.enabled ? 'ON' : 'OFF'}
            <span className="hidden sm:inline"> · Ctrl+Shift+Q</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      data-qa-director-drawer="true"
      aria-label="Dev QA Director"
      style={{
        top: 'max(2.5rem, calc(var(--safe-top) + 1.95rem))',
        left: 'max(0.75rem, var(--safe-left))',
      }}
      className="fixed z-[65] w-[min(450px,calc(100vw-1.5rem))] max-h-[min(80vh,670px)] flex flex-col rounded-xl bg-[#0c111b]/96 text-slate-100 border border-slate-700/90 shadow-2xl overflow-hidden select-none pointer-events-auto"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#111827] border-b border-slate-700/80">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white leading-tight truncate">
              Cerria QA Director (Dev Only)
            </div>
            <div className="text-[10px] text-slate-400 leading-tight truncate">
              Non-destructive memory overrides · Ctrl+Shift+Q
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateQaState({ enabled: !qaState.enabled })}
            className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
              qaState.enabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                : 'bg-slate-800 text-slate-400 border-slate-600'
            }`}
          >
            {qaState.enabled ? 'QA ACTIVE' : 'QA PAUSED'}
          </button>
          <button
            type="button"
            onClick={() => onUpdateQaState({ drawerOpen: false })}
            aria-label="Collapse QA Director"
            className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 grid grid-cols-5 border-b border-slate-800 bg-[#0f1624] text-[10px] font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('items')}
          className={`flex items-center justify-center gap-1 py-2 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'items'
              ? 'border-emerald-400 text-emerald-300 bg-[#141d2f]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Package className="w-3 h-3 shrink-0" />
          <span>Items</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('director')}
          className={`flex items-center justify-center gap-1 py-2 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'director'
              ? 'border-sky-400 text-sky-300 bg-[#141d2f]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-3 h-3 shrink-0" />
          <span>NPCs</span>
        </button>
        <button
          type="button"
          data-qa-tab="jobs"
          onClick={() => setActiveTab('jobs')}
          className={`flex items-center justify-center gap-1 py-2 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'jobs'
              ? 'border-violet-400 text-violet-300 bg-[#141d2f]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Briefcase className="w-3 h-3 shrink-0" />
          <span>Jobs{activeCitizenJob.kind !== 'none' ? ' ●' : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shops')}
          className={`flex items-center justify-center gap-1 py-2 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'shops'
              ? 'border-lime-400 text-lime-300 bg-[#141d2f]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Store className="w-3 h-3 shrink-0" />
          <span>Shops</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sensors')}
          className={`flex items-center justify-center gap-1 py-2 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'sensors'
              ? 'border-amber-400 text-amber-300 bg-[#141d2f]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="w-3 h-3 shrink-0" />
          <span>Sensors{stuckNpcCount > 0 ? ` (${stuckNpcCount}!)` : ''}</span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs min-h-0">
        {/* Always-Visible Editor Free Camera Preview Card */}
        {onToggleFreeCameraPreview && (
          <div
            data-qa-free-camera-card="true"
            className={`p-2.5 rounded-lg border space-y-1.5 ${
              isFreeCameraPreviewActive
                ? 'bg-[#112433] border-sky-400/65'
                : 'bg-[#131b2c] border-sky-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sky-200 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Free Camera Preview (Editor)</span>
                </div>
                <div className="text-[10px] text-slate-300">
                  WASD / Middle / Right / Alt+Left Drag: Orbit · Left Drag / Arrows: Pan · Scroll: Zoom
                </div>
              </div>
              <button
                type="button"
                data-qa-free-camera-toggle="true"
                onClick={() => {
                  const nextActive = !isFreeCameraPreviewActive;
                  onToggleFreeCameraPreview(nextActive);
                  note(
                    nextActive
                      ? 'Activated Editor Free Camera Preview (pan/orbit/zoom freely across the map).'
                      : 'Exited Editor Free Camera Preview back to normal player camera.',
                  );
                }}
                className={`px-2.5 py-1.5 rounded text-[10.5px] font-bold border cursor-pointer transition-colors shrink-0 ${
                  isFreeCameraPreviewActive
                    ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-100 border-rose-400/60'
                    : 'bg-sky-500/25 hover:bg-sky-500/35 text-sky-100 border-sky-400/60'
                }`}
              >
                {isFreeCameraPreviewActive ? '✕ Exit Free Cam' : '▶ Free Camera'}
              </button>
            </div>
          </div>
        )}

        {/* Always-Visible New Player & Onboarding Tour Simulation Card */}
        {onQaSimulateNewPlayerTour && (
          <div
            data-qa-new-player-sim-card="true"
            className="p-2.5 rounded-lg bg-[#191724] border border-amber-400/45 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>New Player Onboarding Sim</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Phase:{' '}
                  <span className="font-mono text-amber-300 uppercase">
                    {hanaTourPhase === 'none'
                      ? 'Idle / Completed'
                      : `${hanaTourPhase} (step ${hanaTourStepIdx + 1})`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-qa-sim-full-new-player="true"
                onClick={() => {
                  onQaSimulateNewPlayerTour('welcome');
                  note('Started Full New Player Tour: Phase 1 (Welcome & Game Overview).');
                }}
                className="px-2.5 py-1.5 rounded bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-400/60 text-[10.5px] font-bold cursor-pointer transition-colors"
              >
                ▶ New Player Sim
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                data-qa-sim-phase="welcome"
                onClick={() => {
                  onQaSimulateNewPlayerTour('welcome');
                  note('Jumped to Phase 1: Welcome & Game Overview.');
                }}
                className={`px-1.5 py-1.5 rounded text-center text-[10px] font-semibold border cursor-pointer transition-colors ${
                  hanaTourPhase === 'welcome'
                    ? 'bg-amber-500/25 text-amber-100 border-amber-400/60'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                1. Welcome
              </button>
              <button
                type="button"
                data-qa-sim-phase="smartphone"
                onClick={() => {
                  onQaSimulateNewPlayerTour('smartphone');
                  note('Jumped to Phase 2: Smartphone OS Feature Guide.');
                }}
                className={`px-1.5 py-1.5 rounded text-center text-[10px] font-semibold border cursor-pointer transition-colors ${
                  hanaTourPhase === 'smartphone'
                    ? 'bg-amber-500/25 text-amber-100 border-amber-400/60'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                2. Phone UI
              </button>
              <button
                type="button"
                data-qa-sim-phase="bottom_dock"
                onClick={() => {
                  onQaSimulateNewPlayerTour('bottom_dock');
                  note('Jumped to Phase 3: City Controls & Bottom HUD.');
                }}
                className={`px-1.5 py-1.5 rounded text-center text-[10px] font-semibold border cursor-pointer transition-colors ${
                  hanaTourPhase === 'bottom_dock'
                    ? 'bg-amber-500/25 text-amber-100 border-amber-400/60'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                3. City HUD
              </button>
              <button
                type="button"
                data-qa-sim-phase="character_creator"
                onClick={() => {
                  onQaSimulateNewPlayerTour('character_creator');
                  note('Opened Character Setup Screen (Full New Player Entry).');
                }}
                className="px-1.5 py-1.5 rounded text-center text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-sky-200 border border-sky-500/40 cursor-pointer transition-colors"
              >
                Char Setup
              </button>
            </div>

            {hanaTourPhase !== 'none' && onQaStopOnboardingTour && (
              <button
                type="button"
                onClick={() => {
                  onQaStopOnboardingTour();
                  note('Stopped Hana Onboarding Tour.');
                }}
                className="w-full py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold cursor-pointer"
              >
                Stop Active Onboarding Tour
              </button>
            )}
          </div>
        )}

        {activeTab === 'items' && (
          <>
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-100">Virtual Item Preview</div>
                  <div className="text-[10px] text-slate-400">
                    Bypasses ownership in memory without editing real saves.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !(allPreviewOn && qaState.freeBuyAndLotSim);
                    onUpdateQaState({
                      enabled: true,
                      previewApparelAndPoses: nextVal,
                      previewVehicles: nextVal,
                      previewMerchantAndShops: nextVal,
                      previewCafeGifts: nextVal,
                      freeBuyAndLotSim: nextVal,
                    });
                    note(
                      nextVal
                        ? 'All catalog categories & Free Buy / QA Lot Sim unlocked in QA memory.'
                        : 'All virtual previews & QA Free Buy disabled.',
                    );
                  }}
                  className={`px-2.5 py-1 rounded text-[10.5px] font-bold border cursor-pointer ${
                    qaState.enabled && allPreviewOn && qaState.freeBuyAndLotSim
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                      : 'bg-slate-800 text-slate-200 border-slate-600'
                  }`}
                >
                  {qaState.enabled && allPreviewOn && qaState.freeBuyAndLotSim
                    ? 'All Unlocked + Free Buy'
                    : 'Unlock All + Free Buy'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {(
                  [
                    ['previewApparelAndPoses', 'Wardrobe, Poses & Paired'],
                    ['previewVehicles', 'Scooters & E-Bikes'],
                    ['previewMerchantAndShops', 'Furniture, Shops & Gear'],
                    ['previewCafeGifts', 'Cafe Foods & Gifts'],
                  ] as const
                ).map(([key, label]) => {
                  const active = qaState.enabled && qaState[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateQaState({ enabled: true, [key]: !qaState[key] })}
                      className={`px-2.5 py-1.5 rounded text-left text-[11px] font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : '○ '}
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-qa-free-buy-toggle="true"
                onClick={() => {
                  const nextVal = !qaState.freeBuyAndLotSim;
                  onUpdateQaState({ enabled: true, freeBuyAndLotSim: nextVal });
                  note(
                    nextVal
                      ? 'QA Free Buy & Lot Sim ON — catalog buys & lot rentals cost 0 in memory.'
                      : 'QA Free Buy OFF — lot rentals & catalog buys use real RESPITE + Wallet Confirm.',
                  );
                }}
                className={`w-full px-2.5 py-1.5 rounded text-left text-[11px] font-semibold border cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                  qaState.enabled && qaState.freeBuyAndLotSim
                    ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/50'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <span>
                  {qaState.enabled && qaState.freeBuyAndLotSim ? '✓ ' : '○ '}
                  Free Buy &amp; Lot Rental Sim (0 Cost · No Login)
                </span>
                <span className="text-[9.5px] font-mono uppercase">
                  {qaState.enabled && qaState.freeBuyAndLotSim ? 'QA FREE' : 'REAL PAY'}
                </span>
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Wallet className="w-3.5 h-3.5 text-amber-400" />
                  <span>QA Test Wallet</span>
                </div>
                <span className="font-mono text-[11px] text-amber-300">
                  {effectiveGold.toLocaleString()} CerBucks
                </span>
              </div>
              <div className="text-[10px] text-slate-400">
                Real saved: {realGold.toLocaleString()} CerBucks · Virtual QA bonus: +
                {(qaState.enabled ? qaState.qaBonusCerbuck : 0).toLocaleString()} CerBucks
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onAddQaWalletCerbuck(50_000);
                    note('Added +50,000 virtual QA CerBucks.');
                  }}
                  className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 text-[11px] font-semibold cursor-pointer"
                >
                  +50,000 CerBucks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddQaWalletCerbuck(250_000);
                    note('Added +250,000 virtual QA CerBucks.');
                  }}
                  className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 text-[11px] font-semibold cursor-pointer"
                >
                  +250,000 CerBucks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetQaWalletBonus();
                    note('Reset QA wallet bonus to 0.');
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  Reset Bonus
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onRestoreOriginalSnapshot();
                note('Restored real saved closeness, shop lots & reset QA overrides.');
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/40 text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Original Save Snapshot &amp; Exit QA Overrides</span>
            </button>
          </>
        )}

        {activeTab === 'director' && (
          <>
            {/* NPC Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
                <span>Target NPC</span>
                <span className="font-mono text-sky-300">
                  {NPC_DISPLAY_LABELS[selectedNpc].name} · score {selectedDiag.score} ({selectedDiag.band})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {NAMED_NPC_IDS.map((npcId) => (
                  <button
                    key={npcId}
                    type="button"
                    onClick={() => setSelectedNpc(npcId)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                      selectedNpc === npcId
                        ? 'bg-sky-500/25 text-sky-100 border-sky-400/60'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {NPC_DISPLAY_LABELS[npcId].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Instant Closeness Band Jump */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">Closeness &amp; Unlock Jump</span>
                <button
                  type="button"
                  onClick={() => {
                    onSetNpcClosenessPreset('all', 92);
                    note('All 7 NPCs set to Trusted (92) in QA memory.');
                  }}
                  className="text-[10px] font-semibold text-emerald-300 hover:underline cursor-pointer"
                >
                  Max All 7 NPCs
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {QA_CLOSENESS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={`${preset.label} — ${preset.unlockHint}`}
                    onClick={() => {
                      onSetNpcClosenessPreset(selectedNpc, preset.score);
                      note(`${NPC_DISPLAY_LABELS[selectedNpc].name} -> ${preset.label}`);
                    }}
                    className={`px-1.5 py-1.5 rounded text-center text-[10px] font-semibold border cursor-pointer ${
                      selectedDiag.band === preset.id
                        ? 'bg-sky-500/25 text-sky-100 border-sky-400/60'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    <div>{preset.shortLabel}</div>
                    <div className="text-[9px] text-slate-400 font-mono">{preset.score}</div>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-slate-400">Absence Decay:</span>
                <button
                  type="button"
                  onClick={() => {
                    onSimulateNpcDecay(selectedNpc, 4);
                    note(`Simulated +4 days absence on ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] cursor-pointer"
                >
                  +4d (-1pt)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSimulateNpcDecay(selectedNpc, 10);
                    note(`Simulated +10 days absence on ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] cursor-pointer"
                >
                  +10d (-7pt)
                </button>
              </div>
            </div>

            {/* Direct World & Chat Triggers */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="font-bold text-slate-100">Direct Actions &amp; Natural Chat QA</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onTeleportToNpc(selectedNpc);
                    note(`Teleported player to ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  Teleport to NPC
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSummonNpc(selectedNpc);
                    note(`Summoned ${NPC_DISPLAY_LABELS[selectedNpc].name} beside player.`);
                  }}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  Summon NPC Here
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerProactiveTopic(selectedNpc);
                    note(`Triggered proactive topic starter for ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="col-span-2 px-2.5 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/50 text-[11px] font-semibold cursor-pointer"
                >
                  Trigger Proactive Topic Chat ({NPC_DISPLAY_LABELS[selectedNpc].name})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerWalkTogether(selectedNpc);
                    note(`Requested Walk Together with ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/40 text-[10.5px] font-semibold cursor-pointer"
                >
                  Walk Together
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerPairPose(selectedNpc);
                    note(`Requested Pair Pose with ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/40 text-[10.5px] font-semibold cursor-pointer"
                >
                  Pair Pose
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerRideTogether(selectedNpc);
                    note(`Requested Ride Together with ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/40 text-[10.5px] font-semibold cursor-pointer"
                >
                  Ride Together
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerGiftTest(selectedNpc);
                    note(`Simulated favorite cafe gift to ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                  }}
                  className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 text-[10.5px] font-semibold cursor-pointer"
                >
                  Simulate Gift
                </button>
              </div>
            </div>

            {/* Direct Emotion Trigger + World Clock */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="font-bold text-slate-100">Trigger 3D Emotion Reaction</div>
              <div className="flex flex-wrap gap-1">
                {NPC_EMOTION_TAGS.filter((e) => e !== 'neutral').map((emotion) => (
                  <button
                    key={emotion}
                    type="button"
                    onClick={() => {
                      onTriggerNpcEmotion(selectedNpc, emotion);
                      note(`Triggered "${emotion}" on ${NPC_DISPLAY_LABELS[selectedNpc].name}.`);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] font-medium capitalize cursor-pointer"
                  >
                    {emotion}
                  </button>
                ))}
              </div>
              <div className="pt-1 border-t border-slate-800 flex items-center justify-between gap-1.5 flex-wrap">
                <span className="text-[10.5px] text-slate-400">Schedule Clock:</span>
                <div className="flex gap-1 flex-wrap">
                  {WORLD_HOUR_PRESETS.map((preset) => {
                    const active = qaState.worldHourOverride === preset.hour;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          onUpdateQaState({ worldHourOverride: preset.hour });
                          note(`World schedule clock -> ${preset.label}`);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                          active
                            ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'jobs' && (
          <>
            {/* 1. Active Job Live Evaluator */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-violet-500/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-violet-200 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                  <span>Active Job Live Evaluator</span>
                </div>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                  {activeCitizenJob.kind === 'none'
                    ? 'IDLE'
                    : activeJobHud.badgeLabel || activeCitizenJob.kind}
                </span>
              </div>

              {activeCitizenJob.kind === 'none' ? (
                <div className="text-[10.5px] text-slate-400">
                  No active citizen job right now. Select any role below to trigger a call or instant start.
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-100 leading-snug">
                    {activeJobHud.headline}
                  </div>
                  <div className="text-[10px] text-slate-300 leading-snug">
                    {activeJobHud.subline}
                  </div>
                  {nextActiveObjective && (
                    <div className="px-2 py-1 rounded bg-slate-900/90 border border-slate-800 text-[10px] text-sky-200">
                      Next: <span className="font-bold">{nextActiveObjective.label}</span> ·{' '}
                      <span className="text-slate-400">{nextActiveObjective.districtLabel}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onQaTeleportToJobObjective();
                        note(
                          nextActiveObjective
                            ? `Teleported near: ${nextActiveObjective.label}`
                            : 'Teleported to next objective',
                        );
                      }}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 border border-sky-400/50 text-[10px] font-bold cursor-pointer"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>TP Obj</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const msg = onQaAdvanceActiveJobStep();
                        note(msg);
                      }}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/50 text-[10px] font-bold cursor-pointer"
                    >
                      <SkipForward className="w-3 h-3 shrink-0" />
                      <span>Step +1</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onQaCancelActiveJob();
                        note('Cancelled active citizen job cleanly.');
                      }}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
                    >
                      <X className="w-3 h-3 shrink-0" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. NPC Jobs Directory (9 Roles - Evaluate One-by-One) */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">
                  NPC Jobs ({CITIZEN_JOB_CATALOG.length} Roles · One-by-One)
                </span>
                <span className="font-mono text-[10px] text-violet-300">
                  {selectedJobEntry.employerName}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {CITIZEN_JOB_CATALOG.map((job) => {
                  const isSel = selectedJobId === job.id;
                  const isRunning = activeCitizenJob.kind === job.id;
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => setSelectedJobId(job.id)}
                      className={`px-1.5 py-1.5 rounded text-left border cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-violet-500/25 text-white border-violet-400/70'
                          : isRunning
                            ? 'bg-emerald-500/15 text-emerald-100 border-emerald-400/50'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[10px] font-bold truncate leading-tight">
                        {job.shortTitle}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 truncate leading-tight">
                        {job.employerName} · {job.categoryLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Job Inspector */}
              <div className="p-2 rounded bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[11px] text-white truncate">
                    {selectedJobEntry.title}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[9.5px] border ${
                      selectedJobSocial.isUnlocked
                        ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-200 border-amber-500/40'
                    }`}
                  >
                    {selectedJobSocial.contractBadgeLabel}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 leading-snug">
                  {selectedJobEntry.description}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{selectedJobEntry.districtLabel}</span>
                  <span className="text-amber-300 font-bold">
                    {selectedJobSocial.scaledPayRangeLabel}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {selectedJobEntry.stepsSummary.map((st, idx) => (
                    <span
                      key={st}
                      className="px-1.5 py-0.5 rounded bg-slate-800/90 text-[9.5px] text-slate-300"
                    >
                      {idx + 1}. {st}
                    </span>
                  ))}
                </div>

                {selectedJobId === 'express_delivery' && (
                  <div className="pt-1.5 border-t border-slate-800 space-y-1">
                    <div className="text-[9.5px] font-mono text-sky-300 uppercase">
                      Select Express Order ({EXPRESS_DELIVERY_ORDER_CATALOG.length})
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {EXPRESS_DELIVERY_ORDER_CATALOG.map((ord) => (
                        <button
                          key={ord.orderId}
                          type="button"
                          onClick={() => setSelectedExpressOrderId(ord.orderId)}
                          className={`px-1.5 py-1 rounded text-left text-[9.5px] border cursor-pointer truncate ${
                            selectedExpressOrderId === ord.orderId
                              ? 'bg-sky-500/20 text-sky-100 border-sky-400/60'
                              : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {ord.senderName} → {ord.recipientName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedJobId === 'residence_inspector' && (
                  <div className="pt-1.5 border-t border-slate-800 space-y-1">
                    <div className="text-[9.5px] font-mono text-amber-300 uppercase">
                      Select Single-District Shift ({RESIDENCE_INSPECTOR_DISTRICT_ZONES.length})
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {RESIDENCE_INSPECTOR_DISTRICT_ZONES.map((z) => (
                        <button
                          key={z.zoneId}
                          type="button"
                          onClick={() => setSelectedInspectorZone(z.zoneId)}
                          className={`px-1.5 py-1 rounded text-left text-[9.5px] border cursor-pointer truncate ${
                            selectedInspectorZone === z.zoneId
                              ? 'bg-amber-500/20 text-amber-100 border-amber-400/60'
                              : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {z.districtLabel} · {z.employerName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {selectedJobId === 'cafe_glasshouse' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onQaStartCitizenJobInstant('cafe_glasshouse');
                          note('Entered Glasshouse Cafe for Barista Shift.');
                        }}
                        className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/60 text-[10px] font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 shrink-0" />
                        <span>Enter Glasshouse Cafe</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onQaTeleportToJobObjective('cafe_glasshouse');
                          note('Teleported to Glasshouse Cafe door.');
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] font-bold cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>TP Door</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onQaTriggerCitizenJobCall(
                            selectedJobId,
                            selectedJobId === 'express_delivery'
                              ? selectedExpressOrderId
                              : selectedJobId === 'residence_inspector'
                                ? selectedInspectorZone
                                : undefined,
                          );
                          note(`Triggered ${selectedJobEntry.employerName} incoming call.`);
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/50 text-[10px] font-bold cursor-pointer"
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>Ring Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onQaStartCitizenJobInstant(
                            selectedJobId,
                            selectedJobId === 'express_delivery'
                              ? selectedExpressOrderId
                              : selectedJobId === 'residence_inspector'
                                ? selectedInspectorZone
                                : undefined,
                          );
                          note(`Started ${selectedJobEntry.shortTitle} directly.`);
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/60 text-[10px] font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 shrink-0" />
                        <span>Start Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onQaTeleportToJobObjective(selectedJobId);
                          note(`Teleported to ${selectedJobEntry.employerName}.`);
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] font-bold cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>TP NPC</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Standalone Minigame Evaluator */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Gamepad2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Job Minigames Standalone QA ({QA_JOB_MINIGAME_LABELS.length})</span>
                </div>
                <span className="text-[10px] text-slate-400">No job save mutation</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QA_JOB_MINIGAME_LABELS.map((mg) => (
                  <button
                    key={mg.kind}
                    type="button"
                    onClick={() => {
                      onQaPreviewJobMinigame(mg.kind);
                      note(`Opened standalone preview: ${mg.shortLabel}`);
                    }}
                    className="px-2 py-1.5 rounded bg-slate-900 hover:bg-cyan-500/20 text-slate-200 hover:text-cyan-100 border border-slate-700 hover:border-cyan-400/50 text-left cursor-pointer transition-colors"
                  >
                    <div className="text-[10px] font-bold truncate">{mg.shortLabel}</div>
                    <div className="text-[9px] text-slate-400 truncate">{mg.employer}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Daily & Milestone Missions (9 Quests - One-by-One) */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-100">
                  Missions ({DAILY_MISSIONS_CATALOG.length} · One-by-One)
                </span>
                <span className="font-mono text-[10px] text-emerald-300">
                  Daily {missionsSummary.dailyCompletedCount}/{missionsSummary.dailyTotalCount} · Mile{' '}
                  {missionsSummary.milestoneCompletedCount}/{missionsSummary.milestoneTotalCount}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onQaOpenMissionsModal();
                    note('Opened Daily Missions UI.');
                  }}
                  className="px-1.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 border border-sky-400/50 text-[9.5px] font-bold cursor-pointer"
                >
                  Open UI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQaMutateDailyMission({ type: 'complete_all_daily' });
                    note('Marked 5/5 repeatable daily missions READY.');
                  }}
                  className="px-1.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/50 text-[9.5px] font-bold cursor-pointer"
                >
                  Ready 5/5
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQaMutateDailyMission({ type: 'reset_all_daily' });
                    note('Reset daily missions to 0/5.');
                  }}
                  className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[9.5px] font-bold cursor-pointer"
                >
                  Reset 0/5
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQaMutateDailyMission({ type: 'reset_all' });
                    note('Reset all 9 missions to 0/9 in QA memory.');
                  }}
                  className="px-1.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40 text-[9.5px] font-bold cursor-pointer"
                >
                  Reset 0/9
                </button>
              </div>

              {/* 9-Mission List */}
              <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                {[...REPEATABLE_DAILY_MISSIONS, ...CITY_MILESTONE_MISSIONS].map((def) => {
                  const prog = dailyMissionsState.missions[def.id];
                  const isReady = prog.progress >= def.targetCount && !prog.claimed;
                  const isClaimed = prog.claimed;
                  const isSel = selectedMissionId === def.id;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => setSelectedMissionId(def.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left border cursor-pointer ${
                        isSel
                          ? 'bg-violet-500/20 text-white border-violet-400/60'
                          : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1 rounded text-[8.5px] font-mono uppercase shrink-0 ${
                            def.category === 'daily'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {def.category === 'daily' ? 'DAY' : 'MILE'}
                        </span>
                        <span className="text-[10px] font-semibold truncate">{def.title}</span>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[9.5px] px-1.5 rounded ${
                          isClaimed
                            ? 'bg-slate-800 text-slate-400'
                            : isReady
                              ? 'bg-emerald-500/25 text-emerald-200 font-bold'
                              : 'bg-slate-950 text-slate-400'
                        }`}
                      >
                        {isClaimed ? 'CLAIMED' : isReady ? 'READY' : `${prog.progress}/${def.targetCount}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Mission Inspector */}
              <div className="p-2 rounded bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-white truncate">
                    {selectedMissionDef.title}
                  </span>
                  <span className="shrink-0 font-mono text-[9.5px] text-amber-300">
                    +{selectedMissionDef.rewardCerbuck} CB · +{selectedMissionDef.rewardXp} XP
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 leading-snug">
                  {selectedMissionDef.hintText}
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onQaFocusMission(
                        selectedMissionDef.id,
                        selectedMissionDef.shortcutStationId,
                      );
                      note(`Guided to mission: ${selectedMissionDef.title}`);
                    }}
                    className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 border border-sky-400/50 text-[10px] font-bold cursor-pointer"
                  >
                    <Compass className="w-3 h-3 shrink-0" />
                    <span>{selectedMissionDef.shortcutLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onQaMutateDailyMission({
                        type: 'complete_one',
                        missionId: selectedMissionDef.id,
                      });
                      note(`Marked READY (1/1): ${selectedMissionDef.title}`);
                    }}
                    className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/50 text-[10px] font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>Ready (1/1)</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedMissionProgress.progress === 0 && !selectedMissionProgress.claimed}
                    onClick={() => {
                      onQaMutateDailyMission({
                        type: 'reset_one',
                        missionId: selectedMissionDef.id,
                      });
                      note(`Reset (0/1): ${selectedMissionDef.title}`);
                    }}
                    className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-slate-200 border border-slate-600 text-[10px] font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                    <span>Reset (0/1)</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'shops' && (
          <>
            {/* District Showcase & 3D Bounds Overlay */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Building2 className="w-3.5 h-3.5 text-lime-400" />
                  <span>District Shop Building QA</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onQaResetShopsOverride();
                    note('Restored real saved rental lots & cleared QA shop overlays.');
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/40 text-[10px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Shops QA</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-qa-shop-preview-all="true"
                  onClick={() => {
                    const nextVal = !qaState.previewAllShopBuildings;
                    onUpdateQaState({ enabled: true, previewAllShopBuildings: nextVal });
                    note(
                      nextVal
                        ? 'Previewing all 16 lots simultaneously in 3D.'
                        : 'Returned to live placed shop buildings.',
                    );
                  }}
                  className={`px-2.5 py-1.5 rounded text-[10.5px] font-bold border cursor-pointer transition-colors ${
                    qaState.enabled && qaState.previewAllShopBuildings
                      ? 'bg-lime-500/20 text-lime-200 border-lime-400/60'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {qaState.enabled && qaState.previewAllShopBuildings
                    ? '✓ All 16 Lots Preview ON'
                    : '○ Preview All 16 Lots'}
                </button>
                <button
                  type="button"
                  data-qa-shop-bounds-3d="true"
                  onClick={() => {
                    const nextVal = !qaState.debugShopBounds3D;
                    onUpdateQaState({ enabled: true, debugShopBounds3D: nextVal });
                    note(
                      nextVal
                        ? '3D 15m lot / 14m cap / facing arrows enabled.'
                        : '3D lot bounds overlay disabled.',
                    );
                  }}
                  className={`px-2.5 py-1.5 rounded text-[10.5px] font-bold border cursor-pointer transition-colors ${
                    qaState.enabled && qaState.debugShopBounds3D
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {qaState.enabled && qaState.debugShopBounds3D
                    ? '✓ 3D Bounds & Margins ON'
                    : '○ 3D Bounds & Margins'}
                </button>
              </div>
              <button
                type="button"
                data-qa-shop-free-sim="true"
                onClick={() => {
                  const nextVal = !qaState.freeBuyAndLotSim;
                  onUpdateQaState({ enabled: true, freeBuyAndLotSim: nextVal });
                  note(
                    nextVal
                      ? 'Lot Rental Mode: QA Free Sim (0 RESPITE, guest allowed).'
                      : 'Lot Rental Mode: Production (50 RESPITE + Wallet Confirm Modal).',
                  );
                }}
                className={`w-full px-2.5 py-1.5 rounded text-[10.5px] font-bold border cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                  qaState.enabled && qaState.freeBuyAndLotSim
                    ? 'bg-emerald-500/18 text-emerald-200 border-emerald-400/50'
                    : 'bg-amber-500/15 text-amber-200 border-amber-400/45'
                }`}
              >
                <span>
                  {qaState.enabled && qaState.freeBuyAndLotSim
                    ? '✓ Lot Rent & Shop Buy: QA Free Sim (0 Cost)'
                    : '○ Lot Rent & Shop Buy: Production (50 RESPITE + Confirm)'}
                </span>
                <span className="font-mono text-[9.5px] uppercase">
                  {qaState.enabled && qaState.freeBuyAndLotSim ? 'QA' : 'PROD'}
                </span>
              </button>
              {telemetry?.shops && (
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                  <span>3D Visible: {telemetry.shops.visibleBuildingsCount}/16</span>
                  <span>
                    GLB: {telemetry.shops.glbLoadedCount} · Shell:{' '}
                    {telemetry.shops.proceduralFallbackCount}
                  </span>
                </div>
              )}
            </div>

            {/* 16-Lot Selector Grid */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-100">Commercial Lots (16)</span>
                {selectedShopDiag && (
                  <span className="font-mono text-[10px] text-lime-300">
                    {selectedShopDiag.lotSpec.shortCode} · {selectedShopDiag.lotSpec.facingRoadLabel}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {CITY_RENTAL_LOTS.map((lot) => {
                  const isFlagshipLot = FLAGSHIP_RESERVED_LOT_IDS.has(lot.slotId);
                  const rec = lotRentalStore.rentalsByLotId[lot.slotId] ?? null;
                  const st = resolveLotLifecycleStatus(rec);
                  const hasBldg = Boolean(rec?.placedBuildingFormId) && (st === 'rented' || st === 'grace');
                  const dotClass = isFlagshipLot
                    ? 'bg-cyan-400'
                    : hasBldg
                      ? 'bg-lime-400'
                      : st === 'grace'
                        ? 'bg-amber-400'
                        : st === 'rented'
                          ? 'bg-sky-400'
                          : 'bg-slate-600';
                  const active = selectedLotId === lot.slotId;
                  return (
                    <button
                      key={lot.slotId}
                      type="button"
                      title={isFlagshipLot ? `${lot.shortCode} · Permanent Flagship Pavilion` : lot.shortCode}
                      onClick={() => setSelectedLotId(lot.slotId)}
                      className={`flex items-center justify-between px-2 py-1 rounded text-[10.5px] font-mono border cursor-pointer transition-colors ${
                        active
                          ? 'bg-lime-500/20 text-lime-100 border-lime-400/60 font-bold'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>{lot.shortCode}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  data-qa-shop-teleport="true"
                  onClick={() => {
                    onQaTeleportToLot(selectedLotId);
                    note(`Teleported to sidewalk facing Lot ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId}.`);
                  }}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/50 text-[11px] font-semibold cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Teleport to Lot</span>
                </button>
                <button
                  type="button"
                  data-qa-shop-open-modal="true"
                  onClick={() => {
                    onQaOpenLotRentalModal(selectedLotId);
                    note(`Opened Lot Rental Modal for ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId}.`);
                  }}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Lot Modal</span>
                </button>
              </div>
            </div>

            {/* Instant 3-Form Swap & Placement */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">Instant Building Form Swap</span>
                <span className="text-[10px] font-mono text-slate-400">
                  {selectedFlagshipMeta
                    ? `Flagship · ${selectedFlagshipMeta.shortLabel}`
                    : selectedShopDiag?.placedFormId
                      ? SHOP_FORM_SHORT_LABELS[selectedShopDiag.placedFormId].short
                      : 'Empty Lot'}
                </span>
              </div>
              {selectedFlagshipMeta ? (
                <div className="rounded bg-cyan-500/10 border border-cyan-400/35 px-2.5 py-2 text-[10.5px] text-cyan-200">
                  {selectedFlagshipMeta.name} occupies Lot {selectedShopDiag?.lotSpec.shortCode ?? selectedLotId} permanently and cannot be rented or replaced.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SHOP_BUILDING_FORM_IDS.map((formId) => {
                      const isPlaced = selectedShopDiag?.placedFormId === formId;
                      return (
                        <button
                          key={formId}
                          type="button"
                          onClick={() => {
                            onQaPlaceShopBuilding(selectedLotId, formId);
                            note(
                              `Placed ${SHOP_BUILDING_FORMS[formId].name} on Lot ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId}.`,
                            );
                          }}
                          className={`px-2 py-1.5 rounded text-left border cursor-pointer transition-colors ${
                            isPlaced
                              ? 'bg-lime-500/20 text-lime-100 border-lime-400/60'
                              : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          <div className="text-[10.5px] font-bold leading-tight">
                            {SHOP_FORM_SHORT_LABELS[formId].short}
                          </div>
                          <div className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                            {SHOP_FORM_SHORT_LABELS[formId].tag}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onQaPlaceShopBuilding(selectedLotId, null);
                      note(`Cleared placed building on Lot ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId}.`);
                    }}
                    className="w-full py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[10.5px] font-semibold cursor-pointer"
                  >
                    Remove Building (Keep Rental / Test Paving Revert)
                  </button>
                </>
              )}
            </div>

            {/* Apartment Buildings QA (Glass Modern House & Spring Courtyard Villa) */}
            <div
              data-qa-apartments-panel="true"
              className="p-2.5 rounded-lg bg-[#131b2c] border border-emerald-500/35 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Apartment Buildings QA</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-300">
                  {APARTMENT_BUILDING_MODELS[selectedApartmentId].short}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {APARTMENT_BUILDING_MODEL_IDS.map((aptId) => {
                  const spec = APARTMENT_BUILDING_MODELS[aptId];
                  const selected = selectedApartmentId === aptId;
                  return (
                    <button
                      key={aptId}
                      type="button"
                      data-qa-apartment-model={aptId}
                      onClick={() => {
                        setSelectedApartmentId(aptId);
                        note(`Selected apartment model: ${spec.name}.`);
                      }}
                      className={`px-2 py-1.5 rounded text-left border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/60'
                          : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[10.5px] font-bold leading-tight">{spec.short}</div>
                      <div className="text-[9.5px] font-mono text-slate-400 mt-0.5">{spec.tag}</div>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-qa-apartment-visit="true"
                  onClick={() => {
                    onQaEnterApartment?.(selectedApartmentId, 'visit');
                    note(`Entered ${APARTMENT_BUILDING_MODELS[selectedApartmentId].name} (Walk-In Visit).`);
                  }}
                  className="px-2 py-1.5 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/50 text-[10.5px] font-semibold cursor-pointer"
                >
                  Walk-In Visit
                </button>
                <button
                  type="button"
                  data-qa-apartment-studio="true"
                  onClick={() => {
                    onQaEnterApartment?.(selectedApartmentId, 'studio');
                    note(`Entered ${APARTMENT_BUILDING_MODELS[selectedApartmentId].name} (Decor Studio).`);
                  }}
                  className="px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/50 text-[10.5px] font-semibold cursor-pointer"
                >
                  Decor Studio
                </button>
                <button
                  type="button"
                  data-qa-apartment-exit="true"
                  onClick={() => {
                    onQaExitApartment?.();
                    note('Exited apartment back to City.');
                  }}
                  className="px-2 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-[10.5px] font-semibold cursor-pointer"
                >
                  Exit to City
                </button>
              </div>
              <button
                type="button"
                data-qa-apartment-catalog="true"
                onClick={() => {
                  onQaOpenApartmentsCatalog?.();
                  note('Opened West Plaza Apartments Catalog.');
                }}
                className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-[10.5px] font-semibold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open Apartments Catalog (West Plaza)</span>
              </button>
            </div>

            {/* Lease Lifecycle & Rooftop Billboard QA */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">Lease Lifecycle State QA</span>
                <span className="font-mono text-[10px] text-amber-300 uppercase">
                  {selectedFlagshipMeta ? 'FLAGSHIP (FIXED)' : selectedShopDiag?.lifecycleStatus ?? 'available'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {SHOP_LEASE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={Boolean(selectedFlagshipMeta)}
                    onClick={() => {
                      if (selectedFlagshipMeta) return;
                      onQaSetShopLeasePreset(selectedLotId, preset.id);
                      note(`Set Lot ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId} lease -> ${preset.label}.`);
                    }}
                    className={`px-1 py-1 rounded border text-[9.5px] font-semibold ${
                      selectedFlagshipMeta
                        ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700 cursor-pointer'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="pt-1.5 border-t border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-100">Rooftop Billboard UV &amp; Lighting</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateQaState({ enabled: true, worldHourOverride: 13 });
                        note('World lighting -> Day (13:00).');
                      }}
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border cursor-pointer ${
                        qaState.worldHourOverride === 13
                          ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      Day
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateQaState({ enabled: true, worldHourOverride: 22.5 });
                        note('World lighting -> Night (22:30).');
                      }}
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border cursor-pointer ${
                        qaState.worldHourOverride === 22.5
                          ? 'bg-indigo-500/30 text-indigo-200 border-indigo-400/60'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      Night
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {SHOP_BILLBOARD_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onQaSetShopBillboardPreset(selectedLotId, preset.id);
                        note(
                          `Applied "${preset.label}" billboard test to Lot ${selectedShopDiag?.lotSpec.shortCode ?? selectedLotId}.`,
                        );
                      }}
                      className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-[10px] font-semibold cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Architectural Fit & Compliance Diagnostics */}
            {selectedShopDiag && (
              <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-100">
                    Fit &amp; Compliance ({selectedShopDiag.formSpec.stories}F ·{' '}
                    {selectedShopDiag.formSpec.heightM}m H)
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                      selectedShopDiag.allChecksPass
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                        : 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                    }`}
                  >
                    {selectedShopDiag.allChecksPass ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {selectedShopDiag.allChecksPass ? 'ALL PASS' : 'CHECK FAIL'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  {selectedShopDiag.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className={`px-2 py-1 rounded border ${
                        chk.pass
                          ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-200 border-rose-500/40'
                      }`}
                    >
                      <div className="font-bold">
                        {chk.pass ? '✓ ' : '✕ '}
                        {chk.label}
                      </div>
                      <div className="text-[9.5px] text-slate-300 truncate">{chk.detail}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                  <span>
                    3D Mesh:{' '}
                    <strong className="text-slate-200 uppercase">{selectedLotRenderMode}</strong>
                  </span>
                  <span>
                    Margins L/R/F/B: {selectedShopDiag.bounds.leftMarginM}/
                    {selectedShopDiag.bounds.rightMarginM}/
                    {selectedShopDiag.bounds.frontApronMarginM}/
                    {selectedShopDiag.bounds.rearMarginM}m
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'sensors' && (
          <>
            {/* 3D Pathfinder Debug Toggle */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Compass className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-slate-100">3D Pathfinder Overlay</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    Render A* path lines &amp; avoidance rings in 3D scene
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateQaState({ debugPathfinder3D: !qaState.debugPathfinder3D })
                }
                className={`px-2.5 py-1 rounded text-[10.5px] font-bold border cursor-pointer shrink-0 ${
                  qaState.debugPathfinder3D
                    ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                    : 'bg-slate-800 text-slate-300 border-slate-600'
                }`}
              >
                {qaState.debugPathfinder3D ? '3D LINES ON' : '3D LINES OFF'}
              </button>
            </div>

            {/* Selected NPC Closeness + Sensor Readout */}
            <div className="p-2.5 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">
                  {NPC_DISPLAY_LABELS[selectedNpc].name} — Closeness &amp; Sensors
                </span>
                <span className="font-mono text-[10.5px] text-sky-300">
                  {selectedDiag.score}/100 · {selectedDiag.band}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                {CLOSENESS_UNLOCK_ORDER.map((unlockId) => {
                  const unlocked = selectedDiag.unlocks.includes(unlockId);
                  return (
                    <div
                      key={unlockId}
                      className={`px-2 py-1 rounded border font-mono ${
                        unlocked
                          ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                          : 'bg-slate-900 text-slate-500 border-slate-800'
                      }`}
                    >
                      {unlocked ? '✓ ' : '✕ '}
                      {unlockId}
                    </div>
                  );
                })}
              </div>

              {selectedTelemetry ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 border-t border-slate-800 font-mono text-[10.5px] text-slate-300">
                  <div>Dist: {selectedTelemetry.distanceToPlayerM.toFixed(1)}m</div>
                  <div>Speed: {selectedTelemetry.speedMps.toFixed(2)} m/s</div>
                  <div>Activity: {selectedTelemetry.activeActivity}</div>
                  <div>Emotion: {selectedTelemetry.activeEmotion}</div>
                  <div>
                    Nav: {selectedTelemetry.navWaypointIndex}/{selectedTelemetry.navPathLength}
                  </div>
                  <div
                    className={
                      selectedTelemetry.stuckTimer > 0.45 ? 'text-rose-300 font-bold' : ''
                    }
                  >
                    Stuck: {selectedTelemetry.stuckTimer.toFixed(2)}s (esc:{selectedTelemetry.consecutiveStuckReplans})
                  </div>
                  <div>
                    Avoid: side {selectedTelemetry.avoidSide} ({selectedTelemetry.avoidTimer.toFixed(1)}s)
                  </div>
                  <div>
                    Replans: {selectedTelemetry.replanCount} · Yield:{selectedTelemetry.yieldForHazard ? 'YES' : 'no'}
                  </div>
                </div>
              ) : (
                <div className="text-[10.5px] text-slate-400">
                  Waiting for live 3D arena telemetry (visible in City/Plaza mode).
                </div>
              )}
            </div>

            {/* Live Pathfinder Health Table for All NPCs */}
            {telemetry && telemetry.npcs.length > 0 && (
              <div className="p-2 rounded-lg bg-[#131b2c] border border-slate-700/80 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pb-1 border-b border-slate-800">
                  <span>ALL NPC PATHFINDER HEALTH</span>
                  <span>
                    {telemetry.worldClockHour.toFixed(1)}h · {telemetry.weatherLabel}
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {telemetry.npcs.map((entry) => {
                    const isWarn = entry.stuckTimer > 0.5 || entry.consecutiveStuckReplans > 0;
                    return (
                      <button
                        key={entry.citizenId}
                        type="button"
                        onClick={() => {
                          if (entry.npcId) setSelectedNpc(entry.npcId);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left font-mono text-[10px] cursor-pointer ${
                          isWarn
                            ? 'bg-rose-500/15 text-rose-200 border border-rose-500/35'
                            : entry.npcId === selectedNpc
                              ? 'bg-sky-500/15 text-sky-100 border border-sky-400/40'
                              : 'bg-slate-900/80 text-slate-300 border border-slate-800'
                        }`}
                      >
                        <span className="truncate font-semibold">{entry.displayName}</span>
                        <span className="shrink-0">
                          {entry.isSitting
                            ? 'SIT'
                            : entry.isMoving
                              ? `${entry.speedMps.toFixed(1)}m/s`
                              : 'IDLE'}{' '}
                          · stk:{entry.stuckTimer.toFixed(1)}s · nav:{entry.navPathLength}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {lastActionNote && (
          <div className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-[10.5px] text-emerald-300">
            {lastActionNote}
          </div>
        )}
      </div>
    </aside>
  );
};
