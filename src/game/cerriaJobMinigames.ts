import type {
  BotanistTaskKind,
  EcoCleanupTrashSpot,
  ResidenceTaskKind,
} from './cerriaCitizenJobs';

export const MAX_JOB_MINIGAME_ATTEMPTS = 3;

export type JobMinigameKind =
  | 'botanist_watering'
  | 'botanist_lamp_fuse'
  | 'scooter_tuneup'
  | 'residence_calibration'
  | 'eco_waste_sorting'
  | 'boutique_style_match';

export type JobMinigameStatus = 'playing' | 'passed' | 'failed';

export interface JobMinigameOutcome {
  passed: boolean;
  mistakes: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  isPerfect: boolean;
  skillBonusCerbuck: number;
}

export interface JobMinigameSessionBase {
  sessionId: string;
  kind: JobMinigameKind;
  jobKind:
    | 'eco_cleanup'
    | 'park_botanist'
    | 'scooter_redistribution'
    | 'boutique_inventory_runner'
    | 'residence_inspector';
  spotId?: string;
  title: string;
  subtitle: string;
  employerName: string;
  isSpotTask: boolean;
  maxAttempts: number;
}

export interface WateringMinigameConfig extends JobMinigameSessionBase {
  kind: 'botanist_watering';
  mode: 'water' | 'prune';
  targetMin: number;
  targetMax: number;
  unitLabel: string;
  actionLabel: string;
}

export interface FuseChannelSpec {
  id: string;
  code: 'A' | 'B' | 'C';
  label: string;
  accentHex: string;
}

export interface LampFuseMinigameConfig extends JobMinigameSessionBase {
  kind: 'botanist_lamp_fuse';
  leftChannels: readonly FuseChannelSpec[];
  rightSockets: readonly FuseChannelSpec[];
}

export interface ScooterTuneupMinigameConfig extends JobMinigameSessionBase {
  kind: 'scooter_tuneup';
  psiTargetMin: number;
  psiTargetMax: number;
  chargeTargetMin: number;
  chargeTargetMax: number;
  scooterCount: number;
}

export interface CalibrationChannelSpec {
  id: string;
  label: string;
  unit: string;
  targetMin: number;
  targetMax: number;
  speedDegPerSec: number;
}

export interface ResidenceCalibrationMinigameConfig extends JobMinigameSessionBase {
  kind: 'residence_calibration';
  channels: readonly CalibrationChannelSpec[];
}

export type WasteBinCategory = 'plastic' | 'organic' | 'paper_metal';

export interface WasteSortingItemSpec {
  id: string;
  label: string;
  detailHint: string;
  correctBin: WasteBinCategory;
}

export interface EcoWasteSortingMinigameConfig extends JobMinigameSessionBase {
  kind: 'eco_waste_sorting';
  items: readonly WasteSortingItemSpec[];
}

export interface BoutiqueShowcaseItemSpec {
  id: string;
  name: string;
  styleTag: string;
  swatchHex: string;
  secondaryHex: string;
  matchesBrief: boolean;
  mismatchReason: string;
}

export interface BoutiqueStyleMatchMinigameConfig extends JobMinigameSessionBase {
  kind: 'boutique_style_match';
  themeTitle: string;
  themeBrief: string;
  requiredMatches: number;
  items: readonly BoutiqueShowcaseItemSpec[];
}

export type ActiveJobMinigameSession =
  | WateringMinigameConfig
  | LampFuseMinigameConfig
  | ScooterTuneupMinigameConfig
  | ResidenceCalibrationMinigameConfig
  | EcoWasteSortingMinigameConfig
  | BoutiqueStyleMatchMinigameConfig;

export interface AttemptTrackerState {
  mistakes: number;
  maxAttempts: number;
  status: JobMinigameStatus;
}

export function createAttemptTracker(
  maxAttempts: number = MAX_JOB_MINIGAME_ATTEMPTS,
): AttemptTrackerState {
  return {
    mistakes: 0,
    maxAttempts,
    status: 'playing',
  };
}

/**
 * Records a mistake in a job mini-game. On the 3rd mistake (`mistakes >= maxAttempts`),
 * the session immediately transitions to `'failed'`.
 */
export function recordMinigameMistake(state: AttemptTrackerState): AttemptTrackerState {
  if (state.status !== 'playing') return state;
  const nextMistakes = state.mistakes + 1;
  return {
    mistakes: nextMistakes,
    maxAttempts: state.maxAttempts,
    status: nextMistakes >= state.maxAttempts ? 'failed' : 'playing',
  };
}

export function markMinigamePassed(state: AttemptTrackerState): AttemptTrackerState {
  if (state.status !== 'playing') return state;
  return {
    ...state,
    status: 'passed',
  };
}

export function computeMinigameOutcome(
  state: AttemptTrackerState,
  isSpotTask: boolean,
): JobMinigameOutcome {
  const passed = state.status === 'passed';
  const attemptsRemaining = Math.max(0, state.maxAttempts - state.mistakes);
  const isPerfect = passed && state.mistakes === 0;
  let skillBonusCerbuck = 0;
  if (passed) {
    if (state.mistakes === 0) {
      skillBonusCerbuck = isSpotTask ? 10 : 20;
    } else if (state.mistakes === 1) {
      skillBonusCerbuck = isSpotTask ? 5 : 10;
    }
  }
  return {
    passed,
    mistakes: state.mistakes,
    attemptsUsed: state.mistakes,
    attemptsRemaining,
    isPerfect,
    skillBonusCerbuck,
  };
}

export function evaluateGaugeRelease(
  value: number,
  targetMin: number,
  targetMax: number,
): { hit: boolean; direction: 'ok' | 'low' | 'high' } {
  if (value < targetMin) return { hit: false, direction: 'low' };
  if (value > targetMax) return { hit: false, direction: 'high' };
  return { hit: true, direction: 'ok' };
}

export function evaluateFuseConnection(
  leftCode: FuseChannelSpec['code'],
  rightCode: FuseChannelSpec['code'],
): boolean {
  return leftCode === rightCode;
}

export function evaluateWasteBinDrop(
  item: WasteSortingItemSpec,
  selectedBin: WasteBinCategory,
): boolean {
  return item.correctBin === selectedBin;
}

export function evaluateBoutiqueItemSelection(item: BoutiqueShowcaseItemSpec): boolean {
  return item.matchesBrief;
}

function deterministicSeedFromText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

const FUSE_BASE_CHANNELS: readonly FuseChannelSpec[] = [
  { id: 'fuse_a', code: 'A', label: 'Line A · Blue', accentHex: '#38bdf8' },
  { id: 'fuse_b', code: 'B', label: 'Line B · Amber', accentHex: '#f59e0b' },
  { id: 'fuse_c', code: 'C', label: 'Line C · Emerald', accentHex: '#10b981' },
];

export function buildParkBotanistMinigameSession(params: {
  spotId: string;
  spotLabel: string;
  districtLabel: string;
  taskKind: BotanistTaskKind;
  nowMs?: number;
}): WateringMinigameConfig | LampFuseMinigameConfig {
  const { spotId, spotLabel, districtLabel, taskKind, nowMs = Date.now() } = params;
  const seed = deterministicSeedFromText(`${spotId}:${nowMs}`);

  if (taskKind === 'check_park_lamp') {
    // Rotate sockets so right-hand order never trivially aligns 1:1 with left-hand order
    const orders: ReadonlyArray<readonly [number, number, number]> = [
      [1, 2, 0],
      [2, 0, 1],
      [0, 2, 1],
      [2, 1, 0],
    ];
    const pickedOrder = orders[seed % orders.length];
    return {
      sessionId: `lamp_${spotId}_${nowMs}`,
      kind: 'botanist_lamp_fuse',
      jobKind: 'park_botanist',
      spotId,
      title: 'Park Lamp Fuse Repair',
      subtitle: `${spotLabel} · ${districtLabel}`,
      employerName: 'Kenji',
      isSpotTask: true,
      maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
      leftChannels: FUSE_BASE_CHANNELS,
      rightSockets: pickedOrder.map((idx) => FUSE_BASE_CHANNELS[idx]),
    };
  }

  const isPrune = taskKind === 'clear_dry_leaves';
  const offset = seed % 12; // 0..11
  const targetMin = (isPrune ? 56 : 60) + offset;
  const targetMax = targetMin + 18;

  return {
    sessionId: `botanist_${spotId}_${nowMs}`,
    kind: 'botanist_watering',
    jobKind: 'park_botanist',
    spotId,
    title: isPrune ? 'Trim & Clear Foliage' : 'Precision Plant Watering',
    subtitle: `${spotLabel} · ${districtLabel}`,
    employerName: 'Kenji',
    isSpotTask: true,
    maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
    mode: isPrune ? 'prune' : 'water',
    targetMin,
    targetMax,
    unitLabel: isPrune ? '% Trimmed' : '% Moisture',
    actionLabel: isPrune ? 'Hold to Trim' : 'Hold to Water',
  };
}

export function buildScooterTuneupMinigameSession(params: {
  scooterCount: number;
  nowMs?: number;
}): ScooterTuneupMinigameConfig {
  const { scooterCount, nowMs = Date.now() } = params;
  const seed = deterministicSeedFromText(`scooter_hub:${scooterCount}:${nowMs}`);
  const psiTargetMin = 56 + (seed % 10);
  const chargeTargetMin = 38 + ((seed >> 3) % 14);
  return {
    sessionId: `scooter_tuneup_${nowMs}`,
    kind: 'scooter_tuneup',
    jobKind: 'scooter_redistribution',
    title: 'Scooter Pit-Stop Tune-Up',
    subtitle: `${scooterCount} scooter${scooterCount === 1 ? '' : 's'} returned · West Plaza Scooter Hub`,
    employerName: 'Bima',
    isSpotTask: false,
    maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
    psiTargetMin,
    psiTargetMax: psiTargetMin + 16,
    chargeTargetMin,
    chargeTargetMax: chargeTargetMin + 20,
    scooterCount,
  };
}

export function buildResidenceCalibrationMinigameSession(params: {
  spotId: string;
  spotLabel: string;
  districtLabel: string;
  taskKind: ResidenceTaskKind;
  employerName?: string;
  nowMs?: number;
}): ResidenceCalibrationMinigameConfig {
  const {
    spotId,
    spotLabel,
    districtLabel,
    taskKind,
    employerName = 'Hana',
    nowMs = Date.now(),
  } = params;
  const seed = deterministicSeedFromText(`${spotId}:${taskKind}:${nowMs}`);

  const baseA = 34 + (seed % 16);
  const baseB = 46 + ((seed >> 2) % 16);
  const baseC = 30 + ((seed >> 4) % 18);

  const labelsByKind: Record<
    ResidenceTaskKind,
    readonly [
      { label: string; unit: string },
      { label: string; unit: string },
      { label: string; unit: string },
    ]
  > = {
    read_utility_meter: [
      { label: 'Main Voltage', unit: 'V' },
      { label: 'Water Pressure', unit: 'PSI' },
      { label: 'Breaker Stability', unit: 'Hz' },
    ],
    check_mailbox: [
      { label: 'Box Lock Sensor', unit: '%' },
      { label: 'Hinge Calibration', unit: '%' },
      { label: 'Unit Code Check', unit: '%' },
    ],
    tidy_front_garden: [
      { label: 'Sprinkler PSI', unit: 'PSI' },
      { label: 'Auto Porch Light', unit: 'Lx' },
      { label: 'Gate Sensor', unit: '%' },
    ],
  };

  const labels = labelsByKind[taskKind];

  return {
    sessionId: `residence_${spotId}_${nowMs}`,
    kind: 'residence_calibration',
    jobKind: 'residence_inspector',
    spotId,
    title: 'Building Meter & Plot Kiosk Calibration',
    subtitle: `${spotLabel} · ${districtLabel}`,
    employerName,
    isSpotTask: true,
    maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
    channels: [
      {
        id: 'ch_1',
        label: labels[0].label,
        unit: labels[0].unit,
        targetMin: baseA,
        targetMax: baseA + 22,
        speedDegPerSec: 112,
      },
      {
        id: 'ch_2',
        label: labels[1].label,
        unit: labels[1].unit,
        targetMin: baseB,
        targetMax: baseB + 20,
        speedDegPerSec: 138,
      },
      {
        id: 'ch_3',
        label: labels[2].label,
        unit: labels[2].unit,
        targetMin: baseC,
        targetMax: baseC + 18,
        speedDegPerSec: 162,
      },
    ],
  };
}

export function buildEcoWasteSortingMinigameSession(params: {
  collectedSpots: readonly EcoCleanupTrashSpot[];
  nowMs?: number;
}): EcoWasteSortingMinigameConfig {
  const { collectedSpots, nowMs = Date.now() } = params;

  const mapSpotToSortingItem = (
    spot: EcoCleanupTrashSpot,
    idx: number,
  ): WasteSortingItemSpec => {
    switch (spot.trashKind) {
      case 'coffee_cup':
        return {
          id: `${spot.id}_${idx}`,
          label: 'Paper Coffee Cup',
          detailHint: 'Disposable takeaway paper cup',
          correctBin: 'paper_metal',
        };
      case 'soda_can':
        return {
          id: `${spot.id}_${idx}`,
          label: 'Aluminum Soda Can',
          detailHint: 'Lightweight metal beverage can',
          correctBin: 'paper_metal',
        };
      case 'cardboard_box':
        return {
          id: `${spot.id}_${idx}`,
          label: 'Folded Cardboard Box',
          detailHint: 'Dry recyclable cardboard',
          correctBin: 'paper_metal',
        };
      case 'trash_bag':
      default: {
        // Alternate trash bags between organic food scraps and plastic wrap so all 3 bins stay active
        const isOrganic = idx % 2 === 0;
        return isOrganic
          ? {
              id: `${spot.id}_${idx}`,
              label: 'Leaf & Compost Scraps',
              detailHint: 'Organic park garden waste',
              correctBin: 'organic',
            }
          : {
              id: `${spot.id}_${idx}`,
              label: 'Plastic Bottle & Wrap',
              detailHint: 'Single-use PET plastic',
              correctBin: 'plastic',
            };
      }
    }
  };

  let items = collectedSpots.map(mapSpotToSortingItem);
  // Guarantee at least one plastic and one organic item when >= 3 items so player actively uses all 3 bins
  if (items.length >= 3) {
    const hasPlastic = items.some((it) => it.correctBin === 'plastic');
    const hasOrganic = items.some((it) => it.correctBin === 'organic');
    if (!hasPlastic) {
      items = [
        ...items.slice(0, items.length - 1),
        {
          id: `eco_plastic_${nowMs}`,
          label: 'Plastic Water Bottle',
          detailHint: 'Single-use PET plastic',
          correctBin: 'plastic',
        },
      ];
    }
    if (!hasOrganic) {
      items = [
        {
          id: `eco_organic_${nowMs}`,
          label: 'Fruit Peels & Dry Leaves',
          detailHint: 'Compostable organic scraps',
          correctBin: 'organic',
        },
        ...items.slice(1),
      ];
    }
  }
  if (items.length === 0) {
    items = [
      {
        id: 'fallback_1',
        label: 'Plastic Water Bottle',
        detailHint: 'Single-use PET plastic',
        correctBin: 'plastic',
      },
      {
        id: 'fallback_2',
        label: 'Leaf & Compost Scraps',
        detailHint: 'Organic city park waste',
        correctBin: 'organic',
      },
      {
        id: 'fallback_3',
        label: 'Aluminum Soda Can',
        detailHint: 'Recyclable metal can',
        correctBin: 'paper_metal',
      },
    ];
  }

  return {
    sessionId: `eco_sort_${nowMs}`,
    kind: 'eco_waste_sorting',
    jobKind: 'eco_cleanup',
    title: 'Quick Recycling Sort',
    subtitle: `Sort ${items.length} items into the right bins · Recycle Station`,
    employerName: 'Raka',
    isSpotTask: false,
    maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
    items,
  };
}

interface BoutiqueThemePreset {
  themeTitle: string;
  themeBrief: string;
  items: readonly BoutiqueShowcaseItemSpec[];
}

const BOUTIQUE_STYLE_PRESETS: readonly BoutiqueThemePreset[] = [
  {
    themeTitle: 'Morning Pastel · Beach Style',
    themeBrief: 'Pick 3 soft pastel, breezy items for the morning Boutique display.',
    items: [
      {
        id: 'pastel_linen_shirt',
        name: 'Mint Linen Shirt',
        styleTag: 'Pastel · Casual',
        swatchHex: '#a7f3d0',
        secondaryHex: '#ecfdf5',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'neon_cyber_jacket',
        name: 'Jet Black Leather Jacket',
        styleTag: 'Dark · Night',
        swatchHex: '#18181b',
        secondaryHex: '#dc2626',
        matchesBrief: false,
        mismatchReason: 'Too dark and heavy for a morning pastel theme.',
      },
      {
        id: 'peach_sun_hat',
        name: 'Peach Sun Hat',
        styleTag: 'Pastel · Coastal',
        swatchHex: '#fed7aa',
        secondaryHex: '#fff7ed',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'heavy_winter_boots',
        name: 'Heavy Winter Boots',
        styleTag: 'Thick · Formal',
        swatchHex: '#451a03',
        secondaryHex: '#78350f',
        matchesBrief: false,
        mismatchReason: 'Thick winter boots clash with a breezy beach look.',
      },
      {
        id: 'sky_tote_bag',
        name: 'Sky Blue Canvas Tote Bag',
        styleTag: 'Pastel · Casual',
        swatchHex: '#bae6fd',
        secondaryHex: '#f0f9ff',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'crimson_tuxedo',
        name: 'Crimson Velvet Blazer',
        styleTag: 'Luxe · Gala',
        swatchHex: '#7f1d1d',
        secondaryHex: '#450a0a',
        matchesBrief: false,
        mismatchReason: 'Deep crimson is too formal for the morning showcase.',
      },
    ],
  },
  {
    themeTitle: 'Sleek Monochrome · Plaza Night',
    themeBrief: 'Pick 3 crisp monochrome items for the Central Plaza evening display.',
    items: [
      {
        id: 'charcoal_blazer',
        name: 'Tailored Charcoal Blazer',
        styleTag: 'Monochrome · Sleek',
        swatchHex: '#27272a',
        secondaryHex: '#71717a',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'tropical_surf_shorts',
        name: 'Pineapple Surf Shorts',
        styleTag: 'Tropical · Casual',
        swatchHex: '#facc15',
        secondaryHex: '#4ade80',
        matchesBrief: false,
        mismatchReason: 'Too casual and colorful for a monochrome theme.',
      },
      {
        id: 'ivory_silk_scarf',
        name: 'Ivory Silk Scarf',
        styleTag: 'Monochrome · Crisp',
        swatchHex: '#f4f4f5',
        secondaryHex: '#d4d4d8',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'orange_rain_parka',
        name: 'Neon Orange Rain Parka',
        styleTag: 'Outdoor · Bright',
        swatchHex: '#f97316',
        secondaryHex: '#fed7aa',
        matchesBrief: false,
        mismatchReason: 'Bright orange breaks the monochrome palette.',
      },
      {
        id: 'silver_clutch',
        name: 'Matte Silver Clutch Bag',
        styleTag: 'Monochrome · Evening',
        swatchHex: '#a1a1aa',
        secondaryHex: '#3f3f46',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'lime_sport_cap',
        name: 'Lime Sport Cap',
        styleTag: 'Sporty · Bright',
        swatchHex: '#84cc16',
        secondaryHex: '#365314',
        matchesBrief: false,
        mismatchReason: 'Bright sporty style clashes with an evening display.',
      },
    ],
  },
  {
    themeTitle: 'Sunset Warmth · Cafe Stroll',
    themeBrief: 'Pick 3 warm earth-tone items (cream, brown, terracotta) for the afternoon display.',
    items: [
      {
        id: 'oat_knit_cardigan',
        name: 'Oat Cream Knit Cardigan',
        styleTag: 'Earth-Tone · Warm',
        swatchHex: '#e7e5e4',
        secondaryHex: '#a8a29e',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'electric_blue_visor',
        name: 'Electric Blue Plastic Visor',
        styleTag: 'Futuristic · Cool',
        swatchHex: '#2563eb',
        secondaryHex: '#60a5fa',
        matchesBrief: false,
        mismatchReason: 'Electric blue feels too cool for a warm sunset palette.',
      },
      {
        id: 'terracotta_loafers',
        name: 'Terracotta Suede Loafers',
        styleTag: 'Earth-Tone · Dusk',
        swatchHex: '#c2410c',
        secondaryHex: '#fdba74',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'espresso_leather_bag',
        name: 'Espresso Leather Crossbody Bag',
        styleTag: 'Earth-Tone · Cafe',
        swatchHex: '#78350f',
        secondaryHex: '#d97706',
        matchesBrief: true,
        mismatchReason: '',
      },
      {
        id: 'magenta_party_glasses',
        name: 'Magenta Party Glasses',
        styleTag: 'Neon · Party',
        swatchHex: '#db2777',
        secondaryHex: '#f472b6',
        matchesBrief: false,
        mismatchReason: 'Neon party glasses clash with an afternoon cafe vibe.',
      },
      {
        id: 'icy_silver_parka',
        name: 'Icy Silver Parka',
        styleTag: 'Cool · Winter',
        swatchHex: '#cbd5e1',
        secondaryHex: '#38bdf8',
        matchesBrief: false,
        mismatchReason: 'Cool metallic tones clash with the warm sunset theme.',
      },
    ],
  },
];

export function buildBoutiqueStyleMatchMinigameSession(params?: {
  nowMs?: number;
}): BoutiqueStyleMatchMinigameConfig {
  const nowMs = params?.nowMs ?? Date.now();
  const seed = deterministicSeedFromText(`boutique_etalase:${nowMs}`);
  const preset = BOUTIQUE_STYLE_PRESETS[seed % BOUTIQUE_STYLE_PRESETS.length];
  return {
    sessionId: `boutique_style_${nowMs}`,
    kind: 'boutique_style_match',
    jobKind: 'boutique_inventory_runner',
    title: 'Boutique Display Styling',
    subtitle: 'Central Plaza Boutique',
    employerName: 'Nadia',
    isSpotTask: false,
    maxAttempts: MAX_JOB_MINIGAME_ATTEMPTS,
    themeTitle: preset.themeTitle,
    themeBrief: preset.themeBrief,
    requiredMatches: 3,
    items: preset.items,
  };
}

// ============================================================================
// Lightweight Web Audio API Tactile Synth FX for Mini-Games (Zero external assets)
// ============================================================================
let sharedMinigameAudioCtx: AudioContext | null = null;

function getMinigameAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedMinigameAudioCtx) {
    try {
      sharedMinigameAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedMinigameAudioCtx.state === 'suspended') {
    void sharedMinigameAudioCtx.resume().catch(() => {});
  }
  return sharedMinigameAudioCtx;
}

export function playMinigameSynthSfx(
  cue: 'click' | 'hit' | 'mistake' | 'pass' | 'fail',
): void {
  const ctx = getMinigameAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const scheduleTone = (
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now + delaySec);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        now + delaySec + durationSec,
      );
    }
    gain.gain.setValueAtTime(0.0001, now + delaySec);
    gain.gain.linearRampToValueAtTime(gainPeak, now + delaySec + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delaySec + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delaySec);
    osc.stop(now + delaySec + durationSec + 0.02);
  };

  if (cue === 'click') {
    scheduleTone(520, 640, 0.06, 'triangle', 0.07);
  } else if (cue === 'hit') {
    scheduleTone(587.33, 880, 0.11, 'sine', 0.1);
  } else if (cue === 'mistake') {
    scheduleTone(220, 145, 0.18, 'sawtooth', 0.08);
  } else if (cue === 'pass') {
    scheduleTone(523.25, 523.25, 0.11, 'triangle', 0.1, 0);
    scheduleTone(659.25, 659.25, 0.11, 'triangle', 0.1, 0.09);
    scheduleTone(783.99, 1046.5, 0.22, 'triangle', 0.12, 0.18);
  } else if (cue === 'fail') {
    scheduleTone(293.66, 246.94, 0.16, 'sawtooth', 0.085, 0);
    scheduleTone(220, 155.56, 0.28, 'sawtooth', 0.09, 0.16);
  }
}
