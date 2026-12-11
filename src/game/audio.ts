import { clamp, CollisionMaterialTag, computeCollisionAudioParams } from './cerriaRules';
import {
  type AmbientSoundscapeInput,
  computeAmbientSoundscapeMix,
  computeAmbientWaveCycleEnvelope,
  type FootstepSurfaceType,
} from './cerriaAmbientAudioRules';

/**
 * Authentic Cerria Audio & Physics Impact Sound Engine
 * Loads and decodes real bundled Blitz `.mp3` audio files from `/assets/cerria/audio/`
 * (`hit-metal.mp3`, `hit-wood.mp3`, `hit-concrete.mp3`, `hit-brick-01.mp3`, `hit-brick-02.mp3`,
 * `hit-plastic.mp3`, `hit-generic.mp3`, `barrel-explode.mp3`, `player-move.mp3`, `player-boost.mp3`,
 * `player-shoot.mp3`, `grass.mp3`, `button-click.mp3`, `collect-gear.mp3`, `victory-01.mp3`, etc.)
 * with Web Audio API pitch/volume modulation (`playbackRate` 0.90–1.15 proportional to `impactSpeed`)
 * and instant procedural Web Audio synthesis fallback.
 */

export type BlitzSampleKey =
  | 'hit-metal'
  | 'hit-wood'
  | 'hit-concrete'
  | 'hit-brick-01'
  | 'hit-brick-02'
  | 'hit-plastic'
  | 'hit-generic'
  | 'barrel-explode'
  | 'player-explode'
  | 'player-shoot'
  | 'boss-shoot-02'
  | 'player-hit'
  | 'boss-hit'
  | 'fodder-hit'
  | 'player-move'
  | 'player-boost'
  | 'stunned'
  | 'grass'
  | 'button-click'
  | 'collect-gear'
  | 'release'
  | 'victory-01';

const BLITZ_AUDIO_PATHS: Record<BlitzSampleKey, string> = {
  'hit-metal': '/assets/cerria/audio/sfx/physics/hit-metal.mp3',
  'hit-wood': '/assets/cerria/audio/sfx/physics/hit-wood.mp3',
  'hit-concrete': '/assets/cerria/audio/sfx/physics/hit-concrete.mp3',
  'hit-brick-01': '/assets/cerria/audio/sfx/physics/hit-brick-01.mp3',
  'hit-brick-02': '/assets/cerria/audio/sfx/physics/hit-brick-02.mp3',
  'hit-plastic': '/assets/cerria/audio/sfx/physics/hit-plastic.mp3',
  'hit-generic': '/assets/cerria/audio/sfx/physics/hit-generic.mp3',
  'barrel-explode': '/assets/cerria/audio/sfx/vfx/barrel-explode.mp3',
  'player-explode': '/assets/cerria/audio/sfx/player/player-explode.mp3',
  'player-shoot': '/assets/cerria/audio/sfx/player/player-shoot.mp3',
  'boss-shoot-02': '/assets/cerria/audio/sfx/enemy/boss-shoot-02.mp3',
  'player-hit': '/assets/cerria/audio/sfx/player/player-hit.mp3',
  'boss-hit': '/assets/cerria/audio/sfx/enemy/boss-hit.mp3',
  'fodder-hit': '/assets/cerria/audio/sfx/enemy/fodder-hit.mp3',
  'player-move': '/assets/cerria/audio/sfx/player/player-move.mp3',
  'player-boost': '/assets/cerria/audio/sfx/player/player-boost.mp3',
  stunned: '/assets/cerria/audio/sfx/vfx/stunned.mp3',
  grass: '/assets/cerria/audio/sfx/object/grass.mp3',
  'button-click': '/assets/cerria/audio/ui/button-click.mp3',
  'collect-gear': '/assets/cerria/audio/sfx/object/collect-gear.mp3',
  release: '/assets/cerria/audio/sfx/grab-mode/release.mp3',
  'victory-01': '/assets/cerria/audio/sfx/object/victory-01.mp3',
};

interface ActiveLoopVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  key: BlitzSampleKey;
}

export interface TacticalAudioSpec {
  masterBus: {
    lowPassCutoffHz: number;
    compressorThresholdDb: number;
    compressorRatio: number;
  };
  skyshield: {
    radarLockChirpStartHz: number;
    radarLockChirpEndHz: number;
    radarLockChirpDurationSec: number;
    radarLockChirpRepeats: number;
    servoStartHz: number;
    servoEndHz: number;
    burstIntervalMs: number;
    shotPunchStartHz: number;
    shotPunchEndHz: number;
    shotPunchDurationSec: number;
    shotNoiseBandpassHz: number;
    shotNoiseQ: number;
    shotNoiseDurationSec: number;
    flakSubStartHz: number;
    flakSubEndHz: number;
    flakSubDurationSec: number;
    flakSnapBandpassHz: number;
  };
  fighterJet: {
    lfoRateHz: number;
    coreOscHz: number;
    noiseBandpassHz: number;
    noiseQ: number;
    burstDurationSec: number;
    dopplerStartHz: number;
    dopplerPeakHz: number;
    dopplerEndHz: number;
  };
  bazookaLaunch: {
    subStartHz: number;
    subEndHz: number;
    subDurationSec: number;
    whooshStartHz: number;
    whooshEndHz: number;
    whooshQ: number;
  };
  tacticalExplosion: {
    subStartHz: number;
    subEndHz: number;
    durationSec: number;
    rumbleLowPassStartHz: number;
    rumbleLowPassEndHz: number;
    usesSoftClipWaveShaper: boolean;
  };
  firearm: {
    punchStartHz: number;
    punchEndHz: number;
    punchDurationSec: number;
    noiseDurationSec: number;
    noiseLowPassHz: number;
  };
}

export const TACTICAL_AUDIO_SPEC: TacticalAudioSpec = {
  masterBus: {
    lowPassCutoffHz: 4500,
    compressorThresholdDb: -6,
    compressorRatio: 12,
  },
  skyshield: {
    radarLockChirpStartHz: 1400,
    radarLockChirpEndHz: 1800,
    radarLockChirpDurationSec: 0.04,
    radarLockChirpRepeats: 2,
    servoStartHz: 120,
    servoEndHz: 220,
    burstIntervalMs: 40,
    shotPunchStartHz: 260,
    shotPunchEndHz: 70,
    shotPunchDurationSec: 0.03,
    shotNoiseBandpassHz: 1400,
    shotNoiseQ: 3.0,
    shotNoiseDurationSec: 0.035,
    flakSubStartHz: 110,
    flakSubEndHz: 40,
    flakSubDurationSec: 0.12,
    flakSnapBandpassHz: 900,
  },
  fighterJet: {
    lfoRateHz: 60,
    coreOscHz: 130,
    noiseBandpassHz: 650,
    noiseQ: 2.0,
    burstDurationSec: 0.42,
    dopplerStartHz: 250,
    dopplerPeakHz: 900,
    dopplerEndHz: 200,
  },
  bazookaLaunch: {
    subStartHz: 180,
    subEndHz: 45,
    subDurationSec: 0.15,
    whooshStartHz: 1200,
    whooshEndHz: 300,
    whooshQ: 2.5,
  },
  tacticalExplosion: {
    subStartHz: 90,
    subEndHz: 25,
    durationSec: 0.45,
    rumbleLowPassStartHz: 800,
    rumbleLowPassEndHz: 80,
    usesSoftClipWaveShaper: true,
  },
  firearm: {
    punchStartHz: 300,
    punchEndHz: 60,
    punchDurationSec: 0.05,
    noiseDurationSec: 0.06,
    noiseLowPassHz: 1800,
  },
};

export type BgmMode = 'city' | 'warzone';

interface BossaBarSpec {
  bassRootHz: number;
  bassFifthHz: number;
  chordHz: readonly [number, number, number, number];
  melodyNotes: readonly { step: number; hz: number; durSteps: number }[];
}

// Gentle Sunny Morning Bossa Nova progression in F Major / C Major (~104 BPM)
const CITY_SUNNY_BOSSA_PROGRESSION: readonly BossaBarSpec[] = [
  // Bar 0: Fmaj9
  {
    bassRootHz: 87.31,
    bassFifthHz: 130.81,
    chordHz: [220.0, 261.63, 329.63, 392.0],
    melodyNotes: [
      { step: 2, hz: 523.25, durSteps: 4 },
      { step: 6, hz: 659.25, durSteps: 4 },
      { step: 11, hz: 587.33, durSteps: 4 },
    ],
  },
  // Bar 1: G13
  {
    bassRootHz: 98.0,
    bassFifthHz: 146.83,
    chordHz: [174.61, 246.94, 329.63, 440.0],
    melodyNotes: [
      { step: 0, hz: 659.25, durSteps: 5 },
      { step: 8, hz: 587.33, durSteps: 4 },
      { step: 12, hz: 523.25, durSteps: 4 },
    ],
  },
  // Bar 2: Em9
  {
    bassRootHz: 82.41,
    bassFifthHz: 123.47,
    chordHz: [196.0, 246.94, 293.66, 369.99],
    melodyNotes: [
      { step: 2, hz: 493.88, durSteps: 5 },
      { step: 10, hz: 587.33, durSteps: 5 },
    ],
  },
  // Bar 3: A7(b13)
  {
    bassRootHz: 110.0,
    bassFifthHz: 164.81,
    chordHz: [196.0, 277.18, 349.23, 440.0],
    melodyNotes: [
      { step: 0, hz: 554.37, durSteps: 5 },
      { step: 6, hz: 523.25, durSteps: 4 },
      { step: 11, hz: 440.0, durSteps: 5 },
    ],
  },
  // Bar 4: Dm9
  {
    bassRootHz: 73.42,
    bassFifthHz: 110.0,
    chordHz: [174.61, 220.0, 261.63, 329.63],
    melodyNotes: [
      { step: 2, hz: 440.0, durSteps: 4 },
      { step: 6, hz: 523.25, durSteps: 4 },
      { step: 10, hz: 659.25, durSteps: 5 },
    ],
  },
  // Bar 5: G13
  {
    bassRootHz: 98.0,
    bassFifthHz: 146.83,
    chordHz: [174.61, 246.94, 329.63, 440.0],
    melodyNotes: [
      { step: 0, hz: 587.33, durSteps: 5 },
      { step: 8, hz: 493.88, durSteps: 4 },
      { step: 12, hz: 440.0, durSteps: 4 },
    ],
  },
  // Bar 6: Cmaj9
  {
    bassRootHz: 65.41,
    bassFifthHz: 98.0,
    chordHz: [164.81, 196.0, 246.94, 293.66],
    melodyNotes: [
      { step: 2, hz: 587.33, durSteps: 6 },
      { step: 10, hz: 523.25, durSteps: 5 },
    ],
  },
  // Bar 7: Gm9 -> C13 Turnaround
  {
    bassRootHz: 98.0,
    bassFifthHz: 130.81,
    chordHz: [233.08, 293.66, 349.23, 440.0],
    melodyNotes: [
      { step: 0, hz: 440.0, durSteps: 4 },
      { step: 6, hz: 466.16, durSteps: 4 },
      { step: 11, hz: 523.25, durSteps: 5 },
    ],
  },
];

// Chill Upbeat Bossa / Lo-Fi Groove in E Dorian / G Major (~118 BPM) for Warzone
const WARZONE_CHILL_BEAT_BOSSA_PROGRESSION: readonly BossaBarSpec[] = [
  // Bar 0: Em9
  {
    bassRootHz: 82.41,
    bassFifthHz: 123.47,
    chordHz: [196.0, 246.94, 293.66, 369.99],
    melodyNotes: [
      { step: 0, hz: 587.33, durSteps: 3 },
      { step: 6, hz: 659.25, durSteps: 4 },
      { step: 11, hz: 493.88, durSteps: 4 },
    ],
  },
  // Bar 1: Am9
  {
    bassRootHz: 110.0,
    bassFifthHz: 164.81,
    chordHz: [196.0, 261.63, 329.63, 493.88],
    melodyNotes: [
      { step: 2, hz: 523.25, durSteps: 4 },
      { step: 8, hz: 587.33, durSteps: 3 },
      { step: 12, hz: 659.25, durSteps: 4 },
    ],
  },
  // Bar 2: D13
  {
    bassRootHz: 73.42,
    bassFifthHz: 110.0,
    chordHz: [185.0, 261.63, 329.63, 493.88],
    melodyNotes: [
      { step: 0, hz: 739.99, durSteps: 4 },
      { step: 6, hz: 659.25, durSteps: 4 },
      { step: 11, hz: 587.33, durSteps: 4 },
    ],
  },
  // Bar 3: Gmaj9
  {
    bassRootHz: 98.0,
    bassFifthHz: 146.83,
    chordHz: [185.0, 246.94, 293.66, 440.0],
    melodyNotes: [
      { step: 2, hz: 587.33, durSteps: 5 },
      { step: 10, hz: 493.88, durSteps: 5 },
    ],
  },
  // Bar 4: Cmaj9
  {
    bassRootHz: 65.41,
    bassFifthHz: 98.0,
    chordHz: [164.81, 196.0, 246.94, 293.66],
    melodyNotes: [
      { step: 0, hz: 523.25, durSteps: 3 },
      { step: 6, hz: 587.33, durSteps: 4 },
      { step: 12, hz: 659.25, durSteps: 4 },
    ],
  },
  // Bar 5: F#m7b5
  {
    bassRootHz: 92.5,
    bassFifthHz: 130.81,
    chordHz: [164.81, 220.0, 261.63, 329.63],
    melodyNotes: [
      { step: 2, hz: 659.25, durSteps: 4 },
      { step: 8, hz: 587.33, durSteps: 4 },
      { step: 13, hz: 523.25, durSteps: 3 },
    ],
  },
  // Bar 6: B7(b9)
  {
    bassRootHz: 61.74,
    bassFifthHz: 92.5,
    chordHz: [155.56, 220.0, 261.63, 369.99],
    melodyNotes: [
      { step: 0, hz: 493.88, durSteps: 4 },
      { step: 6, hz: 523.25, durSteps: 4 },
      { step: 11, hz: 493.88, durSteps: 4 },
    ],
  },
  // Bar 7: Em9 Turnaround
  {
    bassRootHz: 82.41,
    bassFifthHz: 123.47,
    chordHz: [196.0, 246.94, 293.66, 369.99],
    melodyNotes: [
      { step: 2, hz: 659.25, durSteps: 5 },
      { step: 10, hz: 587.33, durSteps: 5 },
    ],
  },
];

export const UI_SFX_PITCH_MIN = 0.95;
export const UI_SFX_PITCH_MAX = 1.05;

/**
 * Returns an organic pitch multiplier in [0.95, 1.05] so repeated UI interactions
 * never sound mechanical or repetitive.
 */
export function sampleUiPitchMultiplier(randomValue = Math.random()): number {
  const r = clamp(randomValue, 0, 1);
  return UI_SFX_PITCH_MIN + r * (UI_SFX_PITCH_MAX - UI_SFX_PITCH_MIN);
}

export function getTacticalAudioSpec(): TacticalAudioSpec {
  return TACTICAL_AUDIO_SPEC;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterInputGain: GainNode | null = null;
  private masterLowShelfFilter: BiquadFilterNode | null = null;
  private masterLowPassFilter: BiquadFilterNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private bgmBusGain: GainNode | null = null;
  private bgmWarmFilter: BiquadFilterNode | null = null;
  private buffers = new Map<BlitzSampleKey, AudioBuffer>();
  private rawAudioBuffers = new Map<BlitzSampleKey, ArrayBuffer>();
  private loadingKeys = new Set<BlitzSampleKey>();
  private preloadStarted = false;
  private audioPreloadPromise: Promise<void> | null = null;
  private audioPreloadComplete = false;
  private activeLoops = new Map<BlitzSampleKey, ActiveLoopVoice>();
  private lastKeyPlayMs = new Map<string, number>();
  private recentExplosionTimestamps: number[] = [];
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private softClipCurves = new Map<number, Float32Array<ArrayBuffer>>();
  private currentSpatialNode: GainNode | null = null;

  private bgmStarted = false;
  private bgmMode: BgmMode = 'city';
  private bgmVolume = 0.34;
  private bgmTimerId: ReturnType<typeof setInterval> | null = null;
  private bgmNextNoteTime = 0;
  private bgmStepIndex = 0;
  private bgmUnlockBound = false;

  private sessionMusicTrack: 'none' | 'landing' | 'ingame' = 'none';
  private landingBgmAudio: HTMLAudioElement | null = null;
  private ingameBgmAudio: HTMLAudioElement | null = null;
  private sessionMusicUnlockBound = false;
  private sessionLoopMonitorId: ReturnType<typeof setInterval> | null = null;
  private sessionFadeRafId: number | null = null;
  private sessionFadeMultiplier = 1.0;
  private isSessionLoopFading = false;

  // Web Audio BGM softening chain (9000Hz lowpass + high-shelf cut + gentle compressor)
  private sessionBgmFilterChainReady = false;
  private landingMediaSourceWired = false;
  private ingameMediaSourceWired = false;
  private sessionBgmInputGain: GainNode | null = null;

  // Clean loop segments (excludes noisy/crowded mid-song brass & transition sections)
  private static readonly LANDING_LOOP_START_SEC = 0.2;
  private static readonly LANDING_LOOP_END_SEC = 48.2;
  private static readonly INGAME_LOOP_START_SEC = 21.0;
  private static readonly INGAME_LOOP_END_SEC = 60.8;
  private static readonly LOOP_FADE_MS = 180;

  private _muted = false;
  private _musicMuted = false;
  private _masterVolume = 1.0;
  private _sfxVolume = 1.0;
  private _musicVolume = 1.0;

  // Ambient Nature Soundscape Engine (Ocean Swell, Lake Shimmer, Hidden Forest Waterfall/Stream/Breeze/Campfire, Rain Hush, Stereo Birds, Crickets, Owl & Gulls)
  private ambientGraphReady = false;
  private ambientBusGain: GainNode | null = null;
  private ambientBrownSource: AudioBufferSourceNode | null = null;
  private ambientPinkSource: AudioBufferSourceNode | null = null;
  private oceanSwellFilter: BiquadFilterNode | null = null;
  private oceanSwellGain: GainNode | null = null;
  private oceanFoamBand: BiquadFilterNode | null = null;
  private oceanFoamCutoff: BiquadFilterNode | null = null;
  private oceanFoamGain: GainNode | null = null;
  private lakeBandFilter: BiquadFilterNode | null = null;
  private lakeGainNode: GainNode | null = null;
  private fountainLowFilter: BiquadFilterNode | null = null;
  private fountainSprayBand: BiquadFilterNode | null = null;
  private fountainSprayCutoff: BiquadFilterNode | null = null;
  private fountainGainNode: GainNode | null = null;
  private waterfallLowFilter: BiquadFilterNode | null = null;
  private waterfallLowGain: GainNode | null = null;
  private waterfallSprayBand: BiquadFilterNode | null = null;
  private waterfallSprayCutoff: BiquadFilterNode | null = null;
  private waterfallSprayGain: GainNode | null = null;
  private forestBreezeHighpass: BiquadFilterNode | null = null;
  private forestBreezeBand: BiquadFilterNode | null = null;
  private forestBreezeGain: GainNode | null = null;
  private forestLeafRustleHighpass: BiquadFilterNode | null = null;
  private forestLeafRustleBand: BiquadFilterNode | null = null;
  private forestLeafRustleGain: GainNode | null = null;
  private campfireBedFilter: BiquadFilterNode | null = null;
  private campfireBedGain: GainNode | null = null;
  private rainLowPassFilter: BiquadFilterNode | null = null;
  private rainGainNode: GainNode | null = null;
  private lastAmbientParamUpdateMs = 0;
  private nextSongbirdAtMs = 0;
  private nextSeagullAtMs = 0;
  private nextCampfireCrackleAtMs = 0;
  private nextNightCricketAtMs = 0;
  private nextOwlAtMs = 0;
  private nextLakeLapAtMs = 0;
  private ambientBgmDuckMultiplier = 1.0;

  // Synthesized Urban Vehicle Audio Engine (Electric Scooter Matic, Push Kick Scooter, City Tram)
  private vehicleGraphReady = false;
  private vehicleBusGain: GainNode | null = null;
  private vehiclePinkSource: AudioBufferSourceNode | null = null;
  private vehicleBrownSource: AudioBufferSourceNode | null = null;

  // Electric Scooter Bike (EV Hub Motor + Gentle Inverter + Tire-on-Asphalt)
  private eScooterMotorOsc1: OscillatorNode | null = null;
  private eScooterMotorOsc2: OscillatorNode | null = null;
  private eScooterMotorLpf: BiquadFilterNode | null = null;
  private eScooterMotorGain: GainNode | null = null;
  private eScooterInverterOsc: OscillatorNode | null = null;
  private eScooterInverterGain: GainNode | null = null;
  private eScooterTireBpf: BiquadFilterNode | null = null;
  private eScooterTireGain: GainNode | null = null;
  private lastEScooterParamMs = 0;

  // Push Kick Scooter (Polyurethane Wheel Pavement Rumble + Bearing Whirr)
  private pushScooterRumbleLpf: BiquadFilterNode | null = null;
  private pushScooterRumbleGain: GainNode | null = null;
  private pushScooterWhirBpf: BiquadFilterNode | null = null;
  private pushScooterWhirGain: GainNode | null = null;
  private lastPushScooterParamMs = 0;

  // City Tram (Electric Streetcar Traction Motor + Inverter + Steel Rail Rumble + Brake Hiss)
  private tramTractionOsc1: OscillatorNode | null = null;
  private tramTractionOsc2: OscillatorNode | null = null;
  private tramTractionLpf: BiquadFilterNode | null = null;
  private tramTractionGain: GainNode | null = null;
  private tramInverterOsc: OscillatorNode | null = null;
  private tramInverterGain: GainNode | null = null;
  private tramRailLpf: BiquadFilterNode | null = null;
  private tramRailBpf: BiquadFilterNode | null = null;
  private tramRailGain: GainNode | null = null;
  private tramBrakeBpf: BiquadFilterNode | null = null;
  private tramBrakeGain: GainNode | null = null;
  private lastTramParamMs = 0;

  private get effectiveAmbientBusGain(): number {
    return this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0
      ? 0
      : 0.44 * this._sfxVolume * this._masterVolume;
  }

  private get effectiveVehicleBusGain(): number {
    return this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0
      ? 0
      : 0.92 * this._sfxVolume * this._masterVolume;
  }

  private get effectiveSfxGain(): number {
    return this._muted || this._sfxVolume <= 0
      ? 0
      : 1.58 * this._sfxVolume * this._masterVolume;
  }

  private get effectiveBgmGain(): number {
    return this.musicSilent
      ? 0
      : this.bgmVolume * this._musicVolume * this._masterVolume * this.ambientBgmDuckMultiplier;
  }

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = Boolean(val);
    if (this._muted) {
      this.stopAllLoops();
      if (this.ctx && this.masterInputGain) {
        this.masterInputGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
    } else {
      if (this.ctx && this.masterInputGain) {
        this.masterInputGain.gain.setValueAtTime(this.effectiveSfxGain, this.ctx.currentTime);
      }
    }
    this.syncAmbientBusGain();
    this.syncVehicleBusGain();
  }

  /** Music-only mute: silences the BGM buses and session tracks while
   *  leaving UI clicks and every other SFX under the SFX `muted` flag. */
  public get musicMuted(): boolean {
    return this._musicMuted;
  }

  public set musicMuted(val: boolean) {
    this._musicMuted = Boolean(val);
    if (this._musicMuted) {
      this.clearBgmScheduler();
    }
    if (this.ctx && this.bgmBusGain) {
      this.bgmBusGain.gain.setTargetAtTime(
        this.effectiveBgmGain,
        this.ctx.currentTime,
        0.05,
      );
    }
    if (!this.musicSilent && this.bgmStarted) {
      this.ensureBgmSchedulerRunning();
    }
    this.syncSessionMusicPlayback();
  }

  /** Music is silent when music mute is active or music/master volume is 0. */
  private get musicSilent(): boolean {
    return this._musicMuted || this._musicVolume <= 0 || this._masterVolume <= 0;
  }

  public get masterVolume(): number {
    return this._masterVolume;
  }

  public get sfxVolume(): number {
    return this._sfxVolume;
  }

  public get musicVolume(): number {
    return this._musicVolume;
  }

  public setSfxVolume(vol: number): void {
    this._sfxVolume = clamp(vol, 0, 1);
    if (this.ctx && this.masterInputGain) {
      this.masterInputGain.gain.setValueAtTime(
        this.effectiveSfxGain,
        this.ctx.currentTime,
      );
    }
    this.syncAmbientBusGain();
    this.syncVehicleBusGain();
  }

  public setMusicVolume(vol: number): void {
    this._musicVolume = clamp(vol, 0, 1);
    if (this.ctx && this.bgmBusGain) {
      this.bgmBusGain.gain.setTargetAtTime(
        this.effectiveBgmGain,
        this.ctx.currentTime,
        0.05,
      );
    }
    if (!this.musicSilent && this.bgmStarted) {
      this.ensureBgmSchedulerRunning();
    } else if (this.musicSilent) {
      this.clearBgmScheduler();
    }
    this.syncSessionMusicPlayback();
  }

  public setMasterVolume(vol: number): void {
    this._masterVolume = clamp(vol, 0, 1);
    if (this.ctx && this.masterInputGain) {
      this.masterInputGain.gain.setValueAtTime(
        this.effectiveSfxGain,
        this.ctx.currentTime,
      );
    }
    if (this.ctx && this.bgmBusGain) {
      this.bgmBusGain.gain.setTargetAtTime(
        this.effectiveBgmGain,
        this.ctx.currentTime,
        0.05,
      );
    }
    this.syncAmbientBusGain();
    this.syncVehicleBusGain();
    this.syncSessionMusicPlayback();
  }

  /**
   * Builds a gentle Web Audio softening chain for HTMLAudioElement BGM tracks:
   * High-Shelf (-3.5dB @ 6500Hz) -> Low-Pass (9000Hz, Q=0.65) -> Gentle Glue Compressor -> Destination.
   * Only wires MediaElementAudioSourceNode once the AudioContext is actively running so playback is never blocked.
   */
  private ensureSessionBgmFilterChain(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (
      !this.sessionBgmFilterChainReady &&
      typeof this.ctx.createBiquadFilter === 'function' &&
      typeof this.ctx.createDynamicsCompressor === 'function'
    ) {
      const now = this.ctx.currentTime;
      const inGain = this.ctx.createGain();
      inGain.gain.setValueAtTime(1.0, now);

      // Soften sharp upper-treble transients above 6.5kHz
      const highShelf = this.ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.setValueAtTime(6500, now);
      highShelf.gain.setValueAtTime(-3.5, now);

      // Warm 9000Hz Low-Pass Filter so high frequencies never pierce the ears
      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(9000, now);
      lowpass.Q.setValueAtTime(0.65, now);

      // Gentle dynamic smoothing so busy passages stay even and unobtrusive
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-20, now);
      comp.knee.setValueAtTime(14, now);
      comp.ratio.setValueAtTime(2.6, now);
      comp.attack.setValueAtTime(0.015, now);
      comp.release.setValueAtTime(0.18, now);

      inGain.connect(highShelf);
      highShelf.connect(lowpass);
      lowpass.connect(comp);
      comp.connect(this.ctx.destination);

      this.sessionBgmInputGain = inGain;
      this.sessionBgmFilterChainReady = true;
    }

    if (
      this.sessionBgmInputGain &&
      typeof this.ctx.createMediaElementSource === 'function'
    ) {
      if (this.landingBgmAudio && !this.landingMediaSourceWired) {
        try {
          const src = this.ctx.createMediaElementSource(this.landingBgmAudio);
          src.connect(this.sessionBgmInputGain);
          this.landingMediaSourceWired = true;
        } catch {
          this.landingMediaSourceWired = true;
        }
      }
      if (this.ingameBgmAudio && !this.ingameMediaSourceWired) {
        try {
          const src = this.ctx.createMediaElementSource(this.ingameBgmAudio);
          src.connect(this.sessionBgmInputGain);
          this.ingameMediaSourceWired = true;
        } catch {
          this.ingameMediaSourceWired = true;
        }
      }
    }
  }

  private applySessionAudioVolumes(): void {
    const baseVolume = this.musicSilent
      ? 0
      : clamp(this.effectiveBgmGain * 0.95, 0, 1);
    const effectiveVolume = clamp(baseVolume * this.sessionFadeMultiplier, 0, 1);

    if (this.landingBgmAudio) {
      this.landingBgmAudio.muted = this.musicSilent;
      this.landingBgmAudio.volume = effectiveVolume;
    }
    if (this.ingameBgmAudio) {
      this.ingameBgmAudio.muted = this.musicSilent;
      this.ingameBgmAudio.volume = effectiveVolume;
    }
  }

  /**
   * Performs a smooth ~180ms volume fade-out to near-zero, seeks to `loopStartSec`,
   * and smoothly fades back in over ~180ms so loop boundaries never sound abrupt.
   */
  private triggerSmoothLoopJump(audio: HTMLAudioElement, loopStartSec: number): void {
    if (this.isSessionLoopFading) return;
    this.isSessionLoopFading = true;
    if (this.sessionFadeRafId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.sessionFadeRafId);
      this.sessionFadeRafId = null;
    }

    const fadeMs = SoundEngine.LOOP_FADE_MS;
    const stepMs = 20;
    const totalSteps = Math.max(4, Math.round(fadeMs / stepMs));
    let step = 0;
    let phase: 'out' | 'in' = 'out';

    this.sessionFadeRafId = window.setInterval(() => {
      step += 1;
      const t = clamp(step / totalSteps, 0, 1);
      if (phase === 'out') {
        // Cosine-eased fade out (1.0 -> 0.03) over 180ms
        this.sessionFadeMultiplier = 0.03 + 0.97 * (0.5 * (1 + Math.cos(Math.PI * t)));
        this.applySessionAudioVolumes();
        if (step >= totalSteps) {
          try {
            audio.currentTime = loopStartSec;
          } catch {
            // ignore seek error if not buffered yet
          }
          if (!this.musicSilent && this.sessionMusicTrack !== 'none' && audio.paused) {
            audio.play().catch(() => {});
          }
          phase = 'in';
          step = 0;
        }
      } else {
        // Cosine-eased fade in (0.03 -> 1.0) over 180ms
        this.sessionFadeMultiplier = 0.03 + 0.97 * (0.5 * (1 - Math.cos(Math.PI * t)));
        this.applySessionAudioVolumes();
        if (step >= totalSteps) {
          this.sessionFadeMultiplier = 1.0;
          this.applySessionAudioVolumes();
          this.isSessionLoopFading = false;
          if (this.sessionFadeRafId !== null) {
            window.clearInterval(this.sessionFadeRafId);
            this.sessionFadeRafId = null;
          }
        }
      }
    }, stepMs) as unknown as number;
  }

  private startSessionLoopMonitor(): void {
    if (this.sessionLoopMonitorId !== null || typeof window === 'undefined') return;
    const fadeLeadSec = SoundEngine.LOOP_FADE_MS / 1000;
    this.sessionLoopMonitorId = setInterval(() => {
      if (this.musicSilent || this.sessionMusicTrack === 'none') return;
      this.ensureSessionBgmFilterChain();

      if (this.sessionMusicTrack === 'landing' && this.landingBgmAudio && !this.landingBgmAudio.paused) {
        const cur = this.landingBgmAudio.currentTime;
        if (cur >= SoundEngine.LANDING_LOOP_END_SEC - fadeLeadSec) {
          this.triggerSmoothLoopJump(this.landingBgmAudio, SoundEngine.LANDING_LOOP_START_SEC);
        }
      } else if (this.sessionMusicTrack === 'ingame' && this.ingameBgmAudio && !this.ingameBgmAudio.paused) {
        const cur = this.ingameBgmAudio.currentTime;
        if (cur < SoundEngine.INGAME_LOOP_START_SEC - 0.25 && !this.isSessionLoopFading) {
          try {
            this.ingameBgmAudio.currentTime = SoundEngine.INGAME_LOOP_START_SEC;
          } catch {
            // ignore
          }
        } else if (cur >= SoundEngine.INGAME_LOOP_END_SEC - fadeLeadSec) {
          this.triggerSmoothLoopJump(this.ingameBgmAudio, SoundEngine.INGAME_LOOP_START_SEC);
        }
      }
    }, 60);
  }

  private stopSessionLoopMonitor(): void {
    if (this.sessionLoopMonitorId !== null) {
      clearInterval(this.sessionLoopMonitorId);
      this.sessionLoopMonitorId = null;
    }
    if (this.sessionFadeRafId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.sessionFadeRafId);
      this.sessionFadeRafId = null;
    }
    this.isSessionLoopFading = false;
    this.sessionFadeMultiplier = 1.0;
  }

  private ensureSessionMusicElements(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (!this.landingBgmAudio) {
      const landingAudio = new Audio('/assets/audio/bgm-landing-funkopolis.mp3');
      landingAudio.preload = 'none';
      landingAudio.loop = true;
      landingAudio.addEventListener('timeupdate', () => {
        if (
          landingAudio.currentTime >=
          SoundEngine.LANDING_LOOP_END_SEC - SoundEngine.LOOP_FADE_MS / 1000
        ) {
          this.triggerSmoothLoopJump(landingAudio, SoundEngine.LANDING_LOOP_START_SEC);
        }
      });
      this.landingBgmAudio = landingAudio;
    }
    if (!this.ingameBgmAudio) {
      const ingameAudio = new Audio('/assets/audio/bgm-ingame-shibuya.mp3');
      // Keep preload="none" initially so it never blocks initial 3D loading or landing screen
      ingameAudio.preload = 'none';
      ingameAudio.loop = true;
      ingameAudio.addEventListener('loadedmetadata', () => {
        if (ingameAudio.currentTime < SoundEngine.INGAME_LOOP_START_SEC) {
          try {
            ingameAudio.currentTime = SoundEngine.INGAME_LOOP_START_SEC;
          } catch {
            // ignore
          }
        }
      });
      ingameAudio.addEventListener('timeupdate', () => {
        if (
          ingameAudio.currentTime >=
          SoundEngine.INGAME_LOOP_END_SEC - SoundEngine.LOOP_FADE_MS / 1000
        ) {
          this.triggerSmoothLoopJump(ingameAudio, SoundEngine.INGAME_LOOP_START_SEC);
        }
      });
      this.ingameBgmAudio = ingameAudio;
    }
  }

  /**
   * Asynchronously warms up the in-game BGM audio element after the player leaves
   * the landing screen / enters character creation, without blocking any UI or 3D load.
   */
  public preloadIngameBgmAsync(): void {
    if (typeof window === 'undefined') return;
    this.ensureSessionMusicElements();
    if (this.ingameBgmAudio && this.ingameBgmAudio.preload === 'none') {
      this.ingameBgmAudio.preload = 'auto';
      try {
        this.ingameBgmAudio.load();
      } catch {
        // Ignore background load errors
      }
    }
  }

  private bindSessionMusicUnlock(): void {
    if (this.sessionMusicUnlockBound || typeof window === 'undefined') return;
    this.sessionMusicUnlockBound = true;
    const unlock = () => {
      this.sessionMusicUnlockBound = false;
      this.userInteracted = true;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      this.ensureCtx();
      this.ensureSessionBgmFilterChain();
      this.syncSessionMusicPlayback();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, once: true });
    window.addEventListener('keydown', unlock, { capture: true, once: true });
  }

  private syncSessionMusicPlayback(): void {
    if (typeof window === 'undefined') return;
    if (this.sessionMusicTrack === 'none' && !this.landingBgmAudio && !this.ingameBgmAudio) {
      return;
    }
    this.ensureSessionMusicElements();
    this.ensureSessionBgmFilterChain();
    this.applySessionAudioVolumes();

    if (this.musicSilent || this.sessionMusicTrack === 'none') {
      this.stopSessionLoopMonitor();
      if (this.landingBgmAudio && !this.landingBgmAudio.paused) {
        this.landingBgmAudio.pause();
      }
      if (this.ingameBgmAudio && !this.ingameBgmAudio.paused) {
        this.ingameBgmAudio.pause();
      }
      return;
    }

    this.startSessionLoopMonitor();

    if (this.sessionMusicTrack === 'landing') {
      if (this.ingameBgmAudio) {
        if (!this.ingameBgmAudio.paused) {
          this.ingameBgmAudio.pause();
        }
        try {
          this.ingameBgmAudio.currentTime = SoundEngine.INGAME_LOOP_START_SEC;
        } catch {
          // ignore
        }
      }
      if (this.landingBgmAudio) {
        if (this.landingBgmAudio.preload === 'none') {
          this.landingBgmAudio.preload = 'auto';
        }
        if (
          this.landingBgmAudio.currentTime < SoundEngine.LANDING_LOOP_START_SEC ||
          this.landingBgmAudio.currentTime >= SoundEngine.LANDING_LOOP_END_SEC
        ) {
          try {
            this.landingBgmAudio.currentTime = SoundEngine.LANDING_LOOP_START_SEC;
          } catch {
            // ignore
          }
        }
        if (this.landingBgmAudio.paused) {
          this.landingBgmAudio.play().catch(() => {
            this.bindSessionMusicUnlock();
          });
        }
      }
    } else if (this.sessionMusicTrack === 'ingame') {
      if (this.landingBgmAudio) {
        if (!this.landingBgmAudio.paused) {
          this.landingBgmAudio.pause();
        }
        try {
          this.landingBgmAudio.currentTime = SoundEngine.LANDING_LOOP_START_SEC;
        } catch {
          // ignore
        }
      }
      if (this.ingameBgmAudio) {
        if (this.ingameBgmAudio.preload === 'none') {
          this.ingameBgmAudio.preload = 'auto';
        }
        if (
          this.ingameBgmAudio.currentTime < SoundEngine.INGAME_LOOP_START_SEC ||
          this.ingameBgmAudio.currentTime >= SoundEngine.INGAME_LOOP_END_SEC
        ) {
          try {
            this.ingameBgmAudio.currentTime = SoundEngine.INGAME_LOOP_START_SEC;
          } catch {
            // ignore
          }
        }
        if (this.ingameBgmAudio.paused) {
          this.ingameBgmAudio.play().catch(() => {
            this.bindSessionMusicUnlock();
          });
        }
      }
    }
  }

  public setSessionMusicTrack(track: 'none' | 'landing' | 'ingame'): void {
    const prevTrack = this.sessionMusicTrack;
    this.sessionMusicTrack = track;
    if (prevTrack !== track) {
      this.isSessionLoopFading = false;
      this.sessionFadeMultiplier = 1.0;
      if (track !== 'none') {
        this.ensureSessionMusicElements();
        if (track === 'landing' && this.landingBgmAudio) {
          try {
            this.landingBgmAudio.currentTime = SoundEngine.LANDING_LOOP_START_SEC;
          } catch {
            // ignore
          }
        } else if (track === 'ingame' && this.ingameBgmAudio) {
          if (this.ingameBgmAudio.preload === 'none') {
            this.ingameBgmAudio.preload = 'auto';
          }
          try {
            this.ingameBgmAudio.currentTime = SoundEngine.INGAME_LOOP_START_SEC;
          } catch {
            // ignore
          }
        }
      }
    }
    this.clearBgmScheduler();
    this.syncSessionMusicPlayback();
  }

  public getSessionMusicTrack(): 'none' | 'landing' | 'ingame' {
    return this.sessionMusicTrack;
  }

  public getBgmMode(): BgmMode {
    return this.bgmMode;
  }

  public setBgmMode(mode: BgmMode): void {
    const nextMode: BgmMode = mode === 'warzone' ? 'warzone' : 'city';
    if (this.bgmMode === nextMode) return;
    this.bgmMode = nextMode;
    const nextBarStep = Math.ceil(this.bgmStepIndex / 16) * 16;
    this.bgmStepIndex = nextBarStep % 128;
    if (this.bgmStarted && !this.musicSilent) {
      this.ensureBgmSchedulerRunning();
    }
  }

  private userInteracted = false;
  private interactionListenersBound = false;

  private bindUserInteractionUnlock(): void {
    if (this.interactionListenersBound || typeof window === 'undefined') return;
    this.interactionListenersBound = true;
    const unlock = () => {
      this.userInteracted = true;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, { capture: true, once: true });
    window.addEventListener('keydown', unlock, { capture: true, once: true });
  }

  private ensureCtx(): AudioContext | null {
    if ((this._muted && this._musicMuted) || typeof window === 'undefined') return null;
    if (!this.userInteracted) {
      const hasActivation =
        typeof navigator !== 'undefined' &&
        'userActivation' in navigator &&
        Boolean((navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive);
      if (hasActivation) {
        this.userInteracted = true;
      } else if (typeof navigator !== 'undefined' && 'userActivation' in navigator) {
        this.bindUserInteractionUnlock();
        return null;
      }
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (
          typeof this.ctx.createDynamicsCompressor === 'function' &&
          typeof this.ctx.createBiquadFilter === 'function'
        ) {
          // 1. Pre-bus makeup gain (1.58x * sfxVolume * masterVolume) for loud, assertive tactical presence
          const inputGain = this.ctx.createGain();
          inputGain.gain.setValueAtTime(this.effectiveSfxGain, this.ctx.currentTime);

          // 2. Low-Shelf Punch EQ (+4.8 dB below 145Hz) for chest-thumping weight
          const lowShelf = this.ctx.createBiquadFilter();
          lowShelf.type = 'lowshelf';
          lowShelf.frequency.setValueAtTime(145, this.ctx.currentTime);
          lowShelf.gain.setValueAtTime(4.8, this.ctx.currentTime);

          // 3. Master Low-Pass Filter (~4500Hz) with slight resonant presence (Q=0.85)
          const lpf = this.ctx.createBiquadFilter();
          lpf.type = 'lowpass';
          lpf.frequency.setValueAtTime(
            TACTICAL_AUDIO_SPEC.masterBus.lowPassCutoffHz,
            this.ctx.currentTime,
          );
          lpf.Q.setValueAtTime(0.85, this.ctx.currentTime);

          // 4. Glue Compressor / Limiter
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(
            TACTICAL_AUDIO_SPEC.masterBus.compressorThresholdDb,
            this.ctx.currentTime,
          );
          comp.knee.setValueAtTime(5, this.ctx.currentTime);
          comp.ratio.setValueAtTime(
            TACTICAL_AUDIO_SPEC.masterBus.compressorRatio,
            this.ctx.currentTime,
          );
          comp.attack.setValueAtTime(0.004, this.ctx.currentTime);
          comp.release.setValueAtTime(0.09, this.ctx.currentTime);

          inputGain.connect(lowShelf);
          lowShelf.connect(lpf);
          lpf.connect(comp);
          comp.connect(this.ctx.destination);

          this.masterInputGain = inputGain;
          this.masterLowShelfFilter = lowShelf;
          this.masterLowPassFilter = lpf;
          this.masterCompressor = comp;

          // Dedicated warm BGM bus (bypasses combat limiter so Sunny Morning Bossa stays silky & uncompressed)
          const bgmFilter = this.ctx.createBiquadFilter();
          bgmFilter.type = 'lowpass';
          bgmFilter.frequency.setValueAtTime(5200, this.ctx.currentTime);
          bgmFilter.Q.setValueAtTime(0.65, this.ctx.currentTime);

          const bgmGain = this.ctx.createGain();
          bgmGain.gain.setValueAtTime(
            this.effectiveBgmGain,
            this.ctx.currentTime,
          );
          bgmFilter.connect(bgmGain);
          bgmGain.connect(this.ctx.destination);
          this.bgmWarmFilter = bgmFilter;
          this.bgmBusGain = bgmGain;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.preloadStarted) {
      this.preloadStarted = true;
      this.preloadAllBlitzSamples();
    }
    if (this.ctx && this.bgmStarted && !this.musicSilent && this.bgmTimerId === null) {
      this.startBgmSchedulerForCtx(this.ctx);
    }
    return this.ctx;
  }

  private getBgmDestination(ctx: AudioContext): AudioNode {
    return this.bgmWarmFilter || this.bgmBusGain || ctx.destination;
  }

  private clearBgmScheduler(): void {
    if (this.bgmTimerId !== null) {
      clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
  }

  public stopBgm(): void {
    this.bgmStarted = false;
    this.clearBgmScheduler();
    this.setSessionMusicTrack('none');
  }

  public startBgm(mode?: BgmMode): void {
    if (mode) {
      this.bgmMode = mode === 'warzone' ? 'warzone' : 'city';
    }
    this.bgmStarted = false;
    this.clearBgmScheduler();
    this.syncSessionMusicPlayback();
  }

  private ensureBgmSchedulerRunning(): void {
    this.clearBgmScheduler();
    this.syncSessionMusicPlayback();
  }

  private startBgmSchedulerForCtx(ctx: AudioContext): void {
    // Dedicated session MP3 soundtracks (Landing & In-Game) replace procedural synth BGM
    this.clearBgmScheduler();
    this.syncSessionMusicPlayback();
    if (!this.bgmStarted || this.musicSilent || this.sessionMusicTrack !== 'none' || this.bgmUnlockBound) {
      return;
    }
    if (this.bgmTimerId !== null) return;
    this.bgmNextNoteTime = ctx.currentTime + 0.06;
    this.bgmTimerId = setInterval(() => {
      if (!this.bgmStarted || this.musicSilent || !this.ctx) {
        this.clearBgmScheduler();
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      const now = this.ctx.currentTime;
      if (this.bgmNextNoteTime < now - 0.3) {
        this.bgmNextNoteTime = now + 0.04;
      }
      const lookaheadSec = 0.24;
      let guard = 0;
      while (this.bgmNextNoteTime < now + lookaheadSec && guard < 8) {
        guard++;
        const isWarzone = this.bgmMode === 'warzone';
        const stepDurSec = isWarzone ? 60 / 118 / 4 : 60 / 104 / 4;
        this.scheduleBossaStep(
          this.ctx,
          this.bgmStepIndex,
          this.bgmNextNoteTime,
          stepDurSec,
          isWarzone,
        );
        this.bgmNextNoteTime += stepDurSec;
        this.bgmStepIndex = (this.bgmStepIndex + 1) % 128;
      }
    }, 110);
  }

  private scheduleBossaStep(
    ctx: AudioContext,
    globalStep: number,
    when: number,
    stepDur: number,
    isWarzone: boolean,
  ): void {
    const barIdx = Math.floor(globalStep / 16) % 8;
    const step = globalStep % 16;
    const isEvenBar = barIdx % 2 === 0;
    const bar = isWarzone
      ? WARZONE_CHILL_BEAT_BOSSA_PROGRESSION[barIdx]
      : CITY_SUNNY_BOSSA_PROGRESSION[barIdx];
    const dest = this.getBgmDestination(ctx);

    // 1. Warm Fender Rhodes Electric Piano Pad (step 0 of every bar)
    if (step === 0) {
      this.triggerBossaRhodesPad(ctx, dest, bar.chordHz, when, stepDur * 15.2, isWarzone ? 0.052 : 0.062);
    }

    // 2. Authentic Brazilian 2-3 Bossa Clave Nylon-String Acoustic Guitar Comping
    const cityGuitarComp = isEvenBar
      ? step === 0 || step === 3 || step === 6 || step === 10 || step === 14
      : step === 2 || step === 6 || step === 9 || step === 12;
    const warzoneGuitarComp = isEvenBar
      ? step === 0 || step === 3 || step === 6 || step === 10 || step === 12 || step === 14
      : step === 2 || step === 6 || step === 9 || step === 12 || step === 15;

    if (isWarzone ? warzoneGuitarComp : cityGuitarComp) {
      const dur = step === 0 || step === 6 ? stepDur * 2.9 : stepDur * 2.1;
      const accent = step === 0 || step === 3 || step === 6 ? 1.0 : 0.78;
      this.triggerBossaNylonStrum(ctx, dest, bar.chordHz, when, dur, (isWarzone ? 0.072 : 0.078) * accent);
    }

    // 3. Warm Acoustic Contrabass (gentle root-fifth surdo feel in City; bouncy pocket in Warzone)
    if (!isWarzone) {
      if (step === 0) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassRootHz, when, stepDur * 6.8, 0.16);
      } else if (step === 7) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassFifthHz, when, stepDur * 1.1, 0.085);
      } else if (step === 8) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassFifthHz, when, stepDur * 6.5, 0.145);
      } else if (step === 15) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassRootHz, when, stepDur * 0.95, 0.08);
      }
    } else {
      if (step === 0) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassRootHz, when, stepDur * 3.2, 0.19);
      } else if (step === 3) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassRootHz * 1.5, when, stepDur * 2.2, 0.13);
      } else if (step === 6) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassFifthHz, when, stepDur * 1.8, 0.14);
      } else if (step === 8) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassFifthHz, when, stepDur * 3.0, 0.18);
      } else if (step === 11) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassRootHz, when, stepDur * 2.2, 0.135);
      } else if (step === 14) {
        this.triggerBossaUprightBass(ctx, dest, bar.bassFifthHz, when, stepDur * 1.6, 0.12);
      }
    }

    // 4. Sunlit Rhodes / Flute Lyrical Melody Touches
    for (let i = 0; i < bar.melodyNotes.length; i++) {
      const m = bar.melodyNotes[i];
      if (m.step === step) {
        this.triggerBossaSunlitMelody(
          ctx,
          dest,
          m.hz,
          when,
          stepDur * m.durSteps,
          isWarzone ? 0.058 : 0.068,
        );
      }
    }

    // 5. Percussion:
    //    - City: Whisper-light brushed cabasa/shaker only (gentle sunlit cafe breeze)
    //    - Warzone: Soft round lo-fi bossa kick + crisp wooden cross-stick rimshot + syncopated shaker pocket
    if (!isWarzone) {
      if (step % 2 === 0) {
        const shakerGain = step === 4 || step === 12 ? 0.028 : 0.016;
        this.triggerBossaShaker(ctx, dest, when, stepDur * 0.62, shakerGain, 5800);
      }
    } else {
      // Soft round lo-fi/bossa kick drum ("sedikit beat tapi tetap chill")
      if (step === 0 || step === 7 || step === 8 || step === 15) {
        const kickVol = step === 0 || step === 8 ? 0.21 : 0.135;
        this.triggerChillBossaKick(ctx, dest, when, kickVol);
      }
      // Wooden cross-stick rimshot on 2-3 bossa clave
      const rimHit = isEvenBar
        ? step === 0 || step === 3 || step === 6 || step === 10 || step === 12
        : step === 2 || step === 6 || step === 10 || step === 13;
      if (rimHit) {
        this.triggerBossaCrossStick(ctx, dest, when, step === 6 || step === 12 ? 0.085 : 0.062);
      }
      // Crisp 16th-note pocket shaker/hi-hat
      if (step % 2 === 0 || step === 3 || step === 11) {
        const hatVol = step === 4 || step === 12 ? 0.044 : step % 2 === 0 ? 0.026 : 0.018;
        this.triggerBossaShaker(ctx, dest, when, stepDur * 0.52, hatVol, 6600);
      }
    }
  }

  private triggerBossaNylonStrum(
    ctx: AudioContext,
    dest: AudioNode,
    chordHz: readonly [number, number, number, number],
    when: number,
    durSec: number,
    peakGain: number,
  ): void {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2150, when);
    lpf.frequency.exponentialRampToValueAtTime(780, when + durSec + 0.04);
    lpf.connect(dest);

    for (let i = 0; i < chordHz.length; i++) {
      const noteTime = when + i * 0.012;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(chordHz[i], noteTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, noteTime);
      g.gain.linearRampToValueAtTime(peakGain, noteTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, noteTime + durSec);

      osc.connect(g);
      g.connect(lpf);
      const isLast = i === chordHz.length - 1;
      osc.onended = () => {
        g.disconnect();
        if (isLast) lpf.disconnect();
      };
      osc.start(noteTime);
      osc.stop(noteTime + durSec + 0.03);
    }
  }

  private triggerBossaRhodesPad(
    ctx: AudioContext,
    dest: AudioNode,
    chordHz: readonly [number, number, number, number],
    when: number,
    durSec: number,
    peakGain: number,
  ): void {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakGain, when + 0.06);
    g.gain.exponentialRampToValueAtTime(peakGain * 0.42, when + durSec * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0008, when + durSec);
    g.connect(dest);

    for (let i = 0; i < chordHz.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chordHz[i], when);
      osc.connect(g);
      if (i === chordHz.length - 1) {
        osc.onended = () => {
          g.disconnect();
        };
      }
      osc.start(when);
      osc.stop(when + durSec + 0.04);
    }
  }

  private triggerBossaSunlitMelody(
    ctx: AudioContext,
    dest: AudioNode,
    hz: number,
    when: number,
    durSec: number,
    peakGain: number,
  ): void {
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(hz, when);

    const tineOsc = ctx.createOscillator();
    tineOsc.type = 'triangle';
    tineOsc.frequency.setValueAtTime(hz * 2, when);

    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(peakGain * 0.24, when);
    tineGain.gain.exponentialRampToValueAtTime(0.0005, when + Math.min(0.16, durSec * 0.5));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peakGain, when + 0.018);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.48, when + durSec * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0008, when + durSec);

    bodyOsc.connect(env);
    tineOsc.connect(tineGain);
    tineGain.connect(env);
    env.connect(dest);
    bodyOsc.onended = () => {
      tineGain.disconnect();
      env.disconnect();
    };

    bodyOsc.start(when);
    tineOsc.start(when);
    bodyOsc.stop(when + durSec + 0.03);
    tineOsc.stop(when + durSec + 0.03);
  }

  private triggerBossaUprightBass(
    ctx: AudioContext,
    dest: AudioNode,
    hz: number,
    when: number,
    durSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz * 1.03, when);
    osc.frequency.exponentialRampToValueAtTime(hz, when + 0.025);

    const pluckOsc = ctx.createOscillator();
    pluckOsc.type = 'triangle';
    pluckOsc.frequency.setValueAtTime(hz, when);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(340, when);
    lpf.frequency.exponentialRampToValueAtTime(160, when + durSec);

    const pluckGain = ctx.createGain();
    pluckGain.gain.setValueAtTime(0.45, when);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peakGain, when + 0.014);
    env.gain.exponentialRampToValueAtTime(0.001, when + durSec);

    osc.connect(env);
    pluckOsc.connect(lpf);
    lpf.connect(pluckGain);
    pluckGain.connect(env);
    env.connect(dest);
    osc.onended = () => {
      lpf.disconnect();
      pluckGain.disconnect();
      env.disconnect();
    };

    osc.start(when);
    pluckOsc.start(when);
    osc.stop(when + durSec + 0.03);
    pluckOsc.stop(when + durSec + 0.03);
  }

  private triggerBossaShaker(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    durSec: number,
    peakGain: number,
    centerHz: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.ensurePinkNoiseBuffer(ctx);
    const maxOffset = Math.max(0, src.buffer.duration - durSec - 0.05);
    const offset = (when * 0.37) % Math.max(0.05, maxOffset);

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(centerHz, when);
    bpf.Q.setValueAtTime(1.8, when);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakGain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, when + durSec);

    src.connect(bpf);
    bpf.connect(g);
    g.connect(dest);
    src.onended = () => {
      bpf.disconnect();
      g.disconnect();
    };
    src.start(when, offset, durSec + 0.02);
  }

  private triggerChillBossaKick(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(116, when);
    osc.frequency.exponentialRampToValueAtTime(48, when + 0.085);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakGain, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, when + 0.19);

    osc.connect(g);
    g.connect(dest);
    osc.onended = () => {
      g.disconnect();
    };
    osc.start(when);
    osc.stop(when + 0.21);
  }

  private triggerBossaCrossStick(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(820, when);
    osc.frequency.exponentialRampToValueAtTime(410, when + 0.028);

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1450, when);
    bpf.Q.setValueAtTime(2.6, when);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakGain, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0006, when + 0.055);

    osc.connect(bpf);
    bpf.connect(g);
    g.connect(dest);
    osc.onended = () => {
      bpf.disconnect();
      g.disconnect();
    };
    osc.start(when);
    osc.stop(when + 0.065);
  }

  private getMasterBusNode(ctx: AudioContext): AudioNode {
    return (
      this.masterInputGain ||
      this.masterLowShelfFilter ||
      this.masterLowPassFilter ||
      this.masterCompressor ||
      ctx.destination
    );
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    if (this.currentSpatialNode) {
      return this.currentSpatialNode;
    }
    return this.getMasterBusNode(ctx);
  }

  /**
   * Executes a sound callback with 3D spatial distance attenuation.
   * When `gain <= 0.015` (e.g. player is outside the base or beyond hearing range),
   * skips execution completely so distant AI / crate / build-box sounds never leak!
   */
  public withSpatialGain(gain: number, fn: () => void): void {
    const clampedGain = clamp(gain, 0, 1);
    if (clampedGain <= 0.015) return;
    if (clampedGain >= 0.99) {
      fn();
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const prevNode = this.currentSpatialNode;
    const spatialNode = ctx.createGain();
    spatialNode.gain.setValueAtTime(clampedGain, ctx.currentTime);
    spatialNode.connect(prevNode || this.getMasterBusNode(ctx));
    this.currentSpatialNode = spatialNode;
    try {
      fn();
    } finally {
      this.currentSpatialNode = prevNode;
    }
  }

  /**
   * Generates a full-scale 1.2-second Pink Noise (-3dB/octave) buffer using Paul Kellet's 7-state filter
   * normalized to high energy so bandpass-filtered bursts & whooshes cut through clearly.
   */
  private ensurePinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkNoiseBuffer) return this.pinkNoiseBuffer;
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = clamp(pink * 0.44, -1, 1);
    }
    this.pinkNoiseBuffer = buf;
    return buf;
  }

  /**
   * Generates a full-scale 1.2-second Brown/Red Noise (-6dB/octave) buffer using a leaky integrator
   * for heavy, chest-shaking explosion rumbles and artillery body.
   */
  private ensureBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownNoiseBuffer) return this.brownNoiseBuffer;
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = clamp(lastOut * 4.6, -1, 1);
    }
    this.brownNoiseBuffer = buf;
    return buf;
  }

  /**
   * Creates a smooth tanh soft-clipping WaveShaperNode with configurable drive for punchy harmonic grit.
   */
  private createSoftClipWaveShaper(ctx: AudioContext, drive = 2.8): WaveShaperNode {
    const key = Math.round(drive * 10);
    let curve = this.softClipCurves.get(key);
    if (!curve) {
      const samples = 1024;
      curve = new Float32Array(new ArrayBuffer(samples * 4));
      const norm = Math.tanh(drive);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / (samples - 1) - 1;
        curve[i] = Math.tanh(x * drive) / norm;
      }
      this.softClipCurves.set(key, curve);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = curve;
    shaper.oversample = '2x';
    return shaper;
  }

  private preloadAllBlitzSamples(): void {
    const keys = Object.keys(BLITZ_AUDIO_PATHS) as BlitzSampleKey[];
    for (const key of keys) {
      this.loadSample(key);
    }
  }

  /**
   * Preloads all 22 SFX `.mp3` files concurrently via `Promise.all`,
   * reporting progress `(loaded, total)` and logging a warning on any missing optional file
   * without blocking the preload gate.
   */
  public preloadAllAudioAssets(
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<void> {
    const sampleKeys = Object.keys(BLITZ_AUDIO_PATHS) as BlitzSampleKey[];
    const total = sampleKeys.length;

    if (this.audioPreloadComplete || typeof fetch === 'undefined') {
      onProgress?.(total, total);
      return Promise.resolve();
    }

    let loaded = 0;
    onProgress?.(0, total);

    const advance = () => {
      loaded += 1;
      onProgress?.(loaded, total);
    };

    const samplePromises = sampleKeys.map(async (key) => {
      if (this.rawAudioBuffers.has(key) || this.buffers.has(key)) {
        advance();
        return;
      }
      const url = BLITZ_AUDIO_PATHS[key];
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const arr = await res.arrayBuffer();
        this.rawAudioBuffers.set(key, arr);
        if (this.ctx) {
          try {
            const decoded = await this.ctx.decodeAudioData(arr.slice(0));
            if (decoded) {
              this.buffers.set(key, decoded);
            }
          } catch {
            // Will decode on demand or use procedural synth fallback
          }
        }
      } catch (err) {
        console.warn(`[PreloadGate] Non-critical audio sample failed to preload (${url}):`, err);
      } finally {
        advance();
      }
    });

    const allPromise = Promise.all(samplePromises).then(() => {
      this.audioPreloadComplete = true;
    });

    if (!this.audioPreloadPromise) {
      this.audioPreloadPromise = allPromise;
    }
    return allPromise;
  }

  private loadSample(key: BlitzSampleKey): void {
    if (this.buffers.has(key) || this.loadingKeys.has(key) || typeof fetch === 'undefined') return;
    this.loadingKeys.add(key);

    const cachedRaw = this.rawAudioBuffers.get(key);
    if (cachedRaw && this.ctx) {
      this.ctx
        .decodeAudioData(cachedRaw.slice(0))
        .then((decoded) => {
          if (decoded) {
            this.buffers.set(key, decoded);
          }
        })
        .catch(() => {
          // Fallback synthesis handles undecodable audio seamlessly
        })
        .finally(() => {
          this.loadingKeys.delete(key);
        });
      return;
    }

    const url = BLITZ_AUDIO_PATHS[key];
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((arr) => {
        this.rawAudioBuffers.set(key, arr);
        if (!this.ctx) return null;
        return this.ctx.decodeAudioData(arr.slice(0));
      })
      .then((decoded) => {
        if (decoded) {
          this.buffers.set(key, decoded);
        }
      })
      .catch(() => {
        // Fallback synthesis handles missing or undecodable audio seamlessly
      })
      .finally(() => {
        this.loadingKeys.delete(key);
      });
  }

  private pitchJitter(baseFreq: number): number {
    return baseFreq * (0.92 + Math.random() * 0.16);
  }

  /**
   * Plays a decoded Blitz `.mp3` sample with custom volume & playbackRate (0.90 - 1.15).
   * Returns true if the real Blitz sample buffer played, or false if fallback synth should run.
   */
  public playSample(
    key: BlitzSampleKey,
    volume = 0.5,
    playbackRate = 1.0,
    throttleMs = 35,
  ): boolean {
    const ctx = this.ensureCtx();
    if (!ctx) return false;

    const nowMs = performance.now();
    const throttleKey = this.currentSpatialNode !== null ? `spatial:${key}` : key;
    const prevMs = this.lastKeyPlayMs.get(throttleKey) || 0;
    if (throttleMs > 0 && nowMs - prevMs < throttleMs) {
      return true;
    }
    this.lastKeyPlayMs.set(throttleKey, nowMs);

    const buf = this.buffers.get(key);
    if (!buf) {
      this.loadSample(key);
      return false;
    }

    try {
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.playbackRate.setValueAtTime(clamp(playbackRate, 0.75, 1.45), ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(clamp(volume, 0.01, 1.25), ctx.currentTime);

      source.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      source.start(ctx.currentTime);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 1a. Metal / Pipe / Tank / Vehicle Collision SFX (`hit-metal.mp3`)
   * Volume and playbackRate (0.90 - 1.15) scale proportionally with `impactSpeed`.
   */
  public playMetalImpact(impactSpeed = 6.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());

    if (this.playSample('hit-metal', volume * 0.75, playbackRate, 45)) {
      return;
    }

    // Warm metallic clank fallback (no harsh square wave)
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const freqs = [340 * playbackRate, 585 * playbackRate, 920 * playbackRate];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.42, now + 0.14);
      gain.gain.setValueAtTime((volume * 0.22) / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.16);
    });
  }

  /**
   * 1b. Wood Crate / Barricade Hit (`hit-wood.mp3`) & Smash/Break (`hit-wood.mp3` + `hit-brick-01.mp3`)
   */
  public playWoodHit(impactSpeed = 5.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());

    if (this.playSample('hit-wood', volume * 0.72, playbackRate, 45)) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195 * playbackRate, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
    gain.gain.setValueAtTime(volume * 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playWoodBreak(impactSpeed = 10.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());

    this.playSample('hit-wood', Math.min(1.0, volume * 0.95), playbackRate, 0);
    const playedCrunch = this.playSample(
      Math.random() < 0.5 ? 'hit-brick-01' : 'hit-brick-02',
      Math.min(1.0, volume * 0.85),
      clamp(playbackRate * 0.96, 0.9, 1.15),
      0,
    );
    if (playedCrunch) return;

    // Multi-splinter wood break synthesis fallback using warm Pink Noise
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420 * playbackRate, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    noise.start(now);
    noise.stop(now + 0.25);
  }

  /**
   * 1c. Stone / Concrete / Tree Trunk Thud (`hit-concrete.mp3`, `hit-brick-01.mp3`, + `grass.mp3` foliage rustle)
   */
  public playHeavyThud(impactSpeed = 6.0, isTree = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());

    if (isTree) {
      // Combine deep trunk thud + brief foliage rustle
      this.playSample('hit-wood', volume * 0.68, clamp(playbackRate * 0.92, 0.9, 1.12), 45);
      this.playSample('hit-concrete', volume * 0.55, clamp(playbackRate * 0.95, 0.9, 1.12), 45);
      return;
    }

    if (this.playSample('hit-concrete', volume * 0.78, playbackRate, 45)) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125 * playbackRate, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    gain.gain.setValueAtTime(volume * 0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Plastic / Traffic Cone / Recycle Bin Impact (`hit-plastic.mp3`)
   */
  public playPlasticHit(impactSpeed = 5.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());
    if (this.playSample('hit-plastic', volume * 0.72, playbackRate, 45)) {
      return;
    }
    this.playWoodHit(impactSpeed);
  }

  /**
   * Brick / Masonry Impact (`hit-brick-01.mp3` & `hit-brick-02.mp3`, baseVolume: 0.50, throttleMs: 90)
   */
  public playBrickHit(impactSpeed = 4.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (impactSpeed < 0.2) return;
    const volScale = clamp(impactSpeed / 6.0, 0.45, 1.0);
    const playbackRate = 1.0 + (Math.random() * 2 - 1) * 0.1;
    const key: BlitzSampleKey = Math.random() < 0.5 ? 'hit-brick-01' : 'hit-brick-02';
    if (this.playSample(key, 0.5 * volScale, playbackRate, 90)) {
      return;
    }
    this.playHeavyThud(impactSpeed, false);
  }

  /**
   * Dispatches the surface material impact SFX for any `CollisionMaterialTag`.
   */
  public playMaterialImpact(materialTag: CollisionMaterialTag, impactSpeed: number): void {
    const isBrick = materialTag === 'brick';
    if (impactSpeed < (isBrick ? 0.2 : 0.3)) return;
    switch (materialTag) {
      case 'brick':
        this.playBrickHit(impactSpeed);
        break;
      case 'metal':
        this.playMetalImpact(impactSpeed);
        break;
      case 'wood':
        this.playWoodHit(impactSpeed);
        break;
      case 'tree':
        this.playHeavyThud(impactSpeed, true);
        break;
      case 'concrete':
        this.playHeavyThud(impactSpeed, false);
        break;
      case 'plastic':
        this.playPlasticHit(impactSpeed);
        break;
      default: {
        const { volume, playbackRate } = computeCollisionAudioParams(impactSpeed, Math.random());
        if (!this.playSample('hit-generic', volume * 0.55, playbackRate, 90)) {
          this.playHeavyThud(impactSpeed, false);
        }
        break;
      }
    }
  }

  /**
   * 1d. Blitz Tank Engine / Tracks (`player-move.mp3`), Boost (`player-boost.mp3`), and Grass (`grass.mp3`) loop
   */
  public updateVehicleMovementLoop(
    speed: number,
    isBoosting: boolean,
    isOnGrass: boolean,
    isActive = true,
  ): void {
    if (this._muted || !isActive || speed < 0.35) {
      this.stopLoop('player-move');
      this.stopLoop('player-boost');
      this.stopLoop('grass');
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const speedNorm = clamp(speed / 15.2, 0, 1);
    const moveVol = clamp(0.06 + speedNorm * 0.16, 0.04, 0.24);
    const moveRate = clamp(0.85 + speedNorm * 0.45, 0.85, 1.35);
    this.ensureLoopPlaying('player-move', moveVol, moveRate);

    if (isBoosting && speed > 2.0) {
      const boostVol = clamp(0.14 + speedNorm * 0.22, 0.1, 0.36);
      const boostRate = clamp(0.92 + speedNorm * 0.28, 0.9, 1.25);
      this.ensureLoopPlaying('player-boost', boostVol, boostRate);
    } else {
      this.stopLoop('player-boost');
    }

    if (isOnGrass && speed > 1.0) {
      const grassVol = clamp(0.08 + speedNorm * 0.18, 0.05, 0.26);
      const grassRate = clamp(0.9 + speedNorm * 0.3, 0.9, 1.25);
      this.ensureLoopPlaying('grass', grassVol, grassRate);
    } else {
      this.stopLoop('grass');
    }
  }

  private ensureLoopPlaying(key: BlitzSampleKey, volume: number, rate: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const existing = this.activeLoops.get(key);
    if (existing) {
      existing.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
      existing.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.05);
      return;
    }

    const buf = this.buffers.get(key);
    if (!buf) {
      this.loadSample(key);
      return;
    }

    try {
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;
      source.playbackRate.setValueAtTime(rate, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);

      source.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      source.start(ctx.currentTime);

      this.activeLoops.set(key, { source, gain, key });
    } catch {
      // Ignore loop start errors
    }
  }

  private stopLoop(key: BlitzSampleKey): void {
    const active = this.activeLoops.get(key);
    if (!active) return;
    try {
      active.source.stop();
      active.source.disconnect();
      active.gain.disconnect();
    } catch {
      // Ignore stop errors
    }
    this.activeLoops.delete(key);
  }

  public stopAllLoops(): void {
    for (const key of Array.from(this.activeLoops.keys())) {
      this.stopLoop(key);
    }
    this.silenceAmbientBeds();
    this.silenceVehicleSynthLoops();
  }

  private isThrottled(tag: string, throttleMs: number): boolean {
    if (throttleMs <= 0) return false;
    const nowMs = performance.now();
    const prevMs = this.lastKeyPlayMs.get(tag) || 0;
    if (nowMs - prevMs < throttleMs) return true;
    this.lastKeyPlayMs.set(tag, nowMs);
    return false;
  }

  // ============================================================================
  // MODERN STYLIZED 3D TACTICAL ARCADE — MULTI-LAYER SYNTHESIS ENGINE
  // ============================================================================

  /**
   * 1a. Skyshield Anti-Drone System — Radar Lock SFX
   * - Crystal-smooth chirp: Sine wave 1400Hz -> 1800Hz (0.04s), repeated 2x
   * - Turret servo motor whirr: Triangle wave 120Hz -> 220Hz
   */
  public playSkyshieldRadarLock(): void {
    if (this.isThrottled('skyshield-radar-lock', 220)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.skyshield;

    // Two crisp crystal Sine + Triangle harmonic chirps (1400Hz -> 1800Hz, 0.04s each)
    for (let i = 0; i < spec.radarLockChirpRepeats; i++) {
      const t0 = now + i * 0.055;
      const chirpOsc = ctx.createOscillator();
      const harmOsc = ctx.createOscillator();
      const chirpGain = ctx.createGain();
      chirpOsc.type = 'sine';
      harmOsc.type = 'triangle';
      chirpOsc.frequency.setValueAtTime(spec.radarLockChirpStartHz, t0);
      chirpOsc.frequency.exponentialRampToValueAtTime(
        spec.radarLockChirpEndHz,
        t0 + spec.radarLockChirpDurationSec,
      );
      harmOsc.frequency.setValueAtTime(spec.radarLockChirpStartHz * 0.5, t0);
      harmOsc.frequency.exponentialRampToValueAtTime(
        spec.radarLockChirpEndHz * 0.5,
        t0 + spec.radarLockChirpDurationSec,
      );
      chirpGain.gain.setValueAtTime(0.001, t0);
      chirpGain.gain.linearRampToValueAtTime(0.36, t0 + 0.004);
      chirpGain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.radarLockChirpDurationSec);
      chirpOsc.connect(chirpGain);
      harmOsc.connect(chirpGain);
      chirpGain.connect(out);
      chirpOsc.start(t0);
      harmOsc.start(t0);
      chirpOsc.stop(t0 + spec.radarLockChirpDurationSec + 0.006);
      harmOsc.stop(t0 + spec.radarLockChirpDurationSec + 0.006);
    }

    // Turret servo motor whirr (Triangle + Sawtooth body 120Hz -> 220Hz)
    const servoStart = now + 0.035;
    const servoDur = 0.15;
    const servoOsc = ctx.createOscillator();
    const servoSaw = ctx.createOscillator();
    const servoFilter = ctx.createBiquadFilter();
    const servoGain = ctx.createGain();
    servoOsc.type = 'triangle';
    servoSaw.type = 'sawtooth';
    servoOsc.frequency.setValueAtTime(spec.servoStartHz, servoStart);
    servoOsc.frequency.exponentialRampToValueAtTime(spec.servoEndHz, servoStart + servoDur);
    servoSaw.frequency.setValueAtTime(spec.servoStartHz * 2, servoStart);
    servoSaw.frequency.exponentialRampToValueAtTime(spec.servoEndHz * 2, servoStart + servoDur);
    servoFilter.type = 'lowpass';
    servoFilter.frequency.setValueAtTime(980, servoStart);
    servoGain.gain.setValueAtTime(0.001, servoStart);
    servoGain.gain.linearRampToValueAtTime(0.28, servoStart + 0.02);
    servoGain.gain.exponentialRampToValueAtTime(0.001, servoStart + servoDur);
    servoOsc.connect(servoFilter);
    servoSaw.connect(servoFilter);
    servoFilter.connect(servoGain);
    servoGain.connect(out);
    servoOsc.start(servoStart);
    servoSaw.start(servoStart);
    servoOsc.stop(servoStart + servoDur + 0.01);
    servoSaw.stop(servoStart + servoDur + 0.01);
  }

  /**
   * 1b. Skyshield Anti-Drone System — Single High-RPM AHEAD Cannon Round
   * Zero square waves. Hard-hitting C-RAM "THUMP-CLACK" combining:
   * - Mechanical punch: Saturated Sine + Triangle pitch drop 260Hz -> 70Hz in 0.03s
   * - Breech bolt transient click: Triangle 1650Hz -> 280Hz in 0.014s
   * - Crisp metallic burst: Bandpass-filtered Pink Noise at 1400Hz, Q = 3.0, duration 0.035s
   */
  public playSkyshieldShot(delaySec = 0): void {
    if (delaySec <= 0 && this.isThrottled('skyshield-shot', 26)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const spec = TACTICAL_AUDIO_SPEC.skyshield;
    const t0 = ctx.currentTime + Math.max(0, delaySec);
    const out = this.getOutputNode(ctx);
    const jitter = 0.96 + Math.random() * 0.08;
    const shaper = this.createSoftClipWaveShaper(ctx, 3.2);
    shaper.connect(out);

    // Layer A: Saturated Mechanical Thump (Sine + Triangle pitch drop 260Hz -> 70Hz in 0.03s)
    const punchOsc = ctx.createOscillator();
    const bodyTri = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'sine';
    bodyTri.type = 'triangle';
    punchOsc.frequency.setValueAtTime(spec.shotPunchStartHz * jitter, t0);
    punchOsc.frequency.exponentialRampToValueAtTime(
      spec.shotPunchEndHz,
      t0 + spec.shotPunchDurationSec,
    );
    bodyTri.frequency.setValueAtTime(spec.shotPunchStartHz * 1.25 * jitter, t0);
    bodyTri.frequency.exponentialRampToValueAtTime(
      spec.shotPunchEndHz,
      t0 + spec.shotPunchDurationSec,
    );
    punchGain.gain.setValueAtTime(0.68, t0);
    punchGain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.shotPunchDurationSec + 0.008);
    punchOsc.connect(punchGain);
    bodyTri.connect(punchGain);
    punchGain.connect(shaper);
    punchOsc.start(t0);
    bodyTri.start(t0);
    punchOsc.stop(t0 + spec.shotPunchDurationSec + 0.012);
    bodyTri.stop(t0 + spec.shotPunchDurationSec + 0.012);

    // Layer A2: Breech bolt transient snap (1650Hz -> 280Hz in 0.014s) for tactile mechanical bite
    const snapOsc = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snapOsc.type = 'triangle';
    snapOsc.frequency.setValueAtTime(1650 * jitter, t0);
    snapOsc.frequency.exponentialRampToValueAtTime(280, t0 + 0.014);
    snapGain.gain.setValueAtTime(0.42, t0);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.015);
    snapOsc.connect(snapGain);
    snapGain.connect(shaper);
    snapOsc.start(t0);
    snapOsc.stop(t0 + 0.017);

    // Layer B: Crisp metallic burst (Bandpass-filtered Pink Noise at 1400Hz, Q=3.0, duration 0.035s)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensurePinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(spec.shotNoiseBandpassHz * jitter, t0);
    bp.Q.setValueAtTime(spec.shotNoiseQ, t0);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.76, t0);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.shotNoiseDurationSec);
    noiseSrc.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(shaper);
    const offset = Math.random() * 0.6;
    noiseSrc.start(t0, offset, spec.shotNoiseDurationSec + 0.01);
  }

  /**
   * 1c. Skyshield Flak / Airburst Detonation (Anti-Drone Airburst)
   * - Short sub-bass pop: Sine + Triangle 110Hz -> 40Hz (0.12s)
   * - Filtered Pink Noise snap at 900Hz
   */
  public playSkyshieldFlakAirburst(): void {
    if (this.isThrottled('skyshield-flak-airburst', 35)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.skyshield;
    const { volumeScale } = this.computeExplosionDucking();
    const shaper = this.createSoftClipWaveShaper(ctx, 3.0);
    shaper.connect(out);

    // Sub-bass pop (Sine + Triangle 110Hz -> 40Hz, 0.12s)
    const subOsc = ctx.createOscillator();
    const triOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    triOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(spec.flakSubStartHz, now);
    subOsc.frequency.exponentialRampToValueAtTime(spec.flakSubEndHz, now + spec.flakSubDurationSec);
    triOsc.frequency.setValueAtTime(spec.flakSubStartHz * 1.4, now);
    triOsc.frequency.exponentialRampToValueAtTime(spec.flakSubEndHz, now + spec.flakSubDurationSec);
    subGain.gain.setValueAtTime(0.75 * volumeScale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + spec.flakSubDurationSec);
    subOsc.connect(subGain);
    triOsc.connect(subGain);
    subGain.connect(shaper);
    subOsc.start(now);
    triOsc.start(now);
    subOsc.stop(now + spec.flakSubDurationSec + 0.01);
    triOsc.stop(now + spec.flakSubDurationSec + 0.01);

    // Filtered Pink Noise snap at 900Hz
    const snapNoise = ctx.createBufferSource();
    snapNoise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(spec.flakSnapBandpassHz, now);
    bp.Q.setValueAtTime(1.8, now);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.82 * volumeScale, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    snapNoise.connect(bp);
    bp.connect(snapGain);
    snapGain.connect(shaper);
    snapNoise.start(now, Math.random() * 0.5, 0.11);
  }

  /**
   * 2. Fighter Jet Strafe & Rotary Cannon "BRRRT" (3600 RPM Vulcan Burst + Jet Turbine Doppler Whoosh)
   * - Layer 1 (Rotary Vulcan Cannon "BRRRT"): Fast AM / LFO (55Hz-65Hz for 3600 RPM) modulating
   *   combined low Sawtooth + Triangle (130Hz) + Bandpass Pink Noise (650Hz, Q=2.0) over 0.35s-0.5s.
   * - Layer 2 (Jet Turbine Doppler Whoosh): Pink Noise through Bandpass Filter sweeping up
   *   250Hz -> 900Hz then down -> 200Hz.
   */
  public playFighterJetRotaryBurst(): void {
    if (this.isThrottled('fighter-jet-rotary-burst', 220)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.fighterJet;
    const dur = spec.burstDurationSec; // 0.42s (within 0.35s - 0.50s)

    // --- LAYER 1: Ferocious Rotary Vulcan Cannon "BRRRRRRT" (AM LFO at 60Hz on 130Hz Saw+Tri + 650Hz BP Pink Noise) ---
    const vulcanBus = ctx.createGain();
    // Deep 100% AM modulation (0.50 +/- 0.50) driven through soft-clipper so every 3600 RPM pulse rips hard!
    vulcanBus.gain.setValueAtTime(0.55, now);

    const lfo = ctx.createOscillator();
    const lfoShaper = this.createSoftClipWaveShaper(ctx, 2.6);
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(spec.lfoRateHz + (Math.random() * 6 - 3), now); // 57Hz - 63Hz
    lfoDepth.gain.setValueAtTime(0.54, now);
    lfo.connect(lfoShaper);
    lfoShaper.connect(lfoDepth);
    lfoDepth.connect(vulcanBus.gain);

    // Low Sawtooth + Detuned Saw + Sub-Triangle at 130Hz / 65Hz for iconic GAU-8 Warthog growl
    const sawOsc = ctx.createOscillator();
    const sawOsc2 = ctx.createOscillator();
    const triOsc = ctx.createOscillator();
    const sawGain = ctx.createGain();
    const triGain = ctx.createGain();
    sawOsc.type = 'sawtooth';
    sawOsc2.type = 'sawtooth';
    triOsc.type = 'triangle';
    const baseHz = spec.coreOscHz * (0.97 + Math.random() * 0.06);
    sawOsc.frequency.setValueAtTime(baseHz, now);
    sawOsc.frequency.exponentialRampToValueAtTime(baseHz * 0.86, now + dur);
    sawOsc2.frequency.setValueAtTime(baseHz * 1.5, now);
    sawOsc2.frequency.exponentialRampToValueAtTime(baseHz * 1.28, now + dur);
    triOsc.frequency.setValueAtTime(baseHz * 0.5, now); // 65Hz chest sub-fundamental
    triOsc.frequency.exponentialRampToValueAtTime(baseHz * 0.44, now + dur);
    sawGain.gain.setValueAtTime(0.46, now);
    triGain.gain.setValueAtTime(0.52, now);
    sawOsc.connect(sawGain);
    sawOsc2.connect(sawGain);
    triOsc.connect(triGain);
    sawGain.connect(vulcanBus);
    triGain.connect(vulcanBus);

    // Bandpass Pink Noise (center 650Hz, Q=2.0) + High-Mid Bite Bandpass (1350Hz, Q=2.2)
    const vulcanNoise = ctx.createBufferSource();
    vulcanNoise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const vulcanBp = ctx.createBiquadFilter();
    vulcanBp.type = 'bandpass';
    vulcanBp.frequency.setValueAtTime(spec.noiseBandpassHz, now);
    vulcanBp.Q.setValueAtTime(spec.noiseQ, now);
    const vulcanBiteBp = ctx.createBiquadFilter();
    vulcanBiteBp.type = 'bandpass';
    vulcanBiteBp.frequency.setValueAtTime(1350, now);
    vulcanBiteBp.Q.setValueAtTime(2.2, now);
    const vulcanNoiseGain = ctx.createGain();
    vulcanNoiseGain.gain.setValueAtTime(0.78, now);
    vulcanNoise.connect(vulcanBp);
    vulcanNoise.connect(vulcanBiteBp);
    vulcanBp.connect(vulcanNoiseGain);
    vulcanBiteBp.connect(vulcanNoiseGain);
    vulcanNoiseGain.connect(vulcanBus);

    // Aggressive soft-clipper & punchy envelope for the Vulcan cannon bus
    const vulcanEnv = ctx.createGain();
    vulcanEnv.gain.setValueAtTime(0.001, now);
    vulcanEnv.gain.linearRampToValueAtTime(1.05, now + 0.01);
    vulcanEnv.gain.setValueAtTime(0.98, now + dur - 0.05);
    vulcanEnv.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const shaper = this.createSoftClipWaveShaper(ctx, 3.6);
    vulcanBus.connect(shaper);
    shaper.connect(vulcanEnv);
    vulcanEnv.connect(out);

    lfo.start(now);
    sawOsc.start(now);
    sawOsc2.start(now);
    triOsc.start(now);
    vulcanNoise.start(now, Math.random() * 0.4, dur + 0.02);
    lfo.stop(now + dur + 0.02);
    sawOsc.stop(now + dur + 0.02);
    sawOsc2.stop(now + dur + 0.02);
    triOsc.stop(now + dur + 0.02);

    // --- LAYER 2: Jet Turbine Doppler Whoosh (Pink Noise Bandpass 250Hz -> 900Hz -> 200Hz) ---
    const dopplerDur = dur + 0.10;
    const jetNoise = ctx.createBufferSource();
    jetNoise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const jetBp = ctx.createBiquadFilter();
    jetBp.type = 'bandpass';
    jetBp.Q.setValueAtTime(1.5, now);
    jetBp.frequency.setValueAtTime(spec.dopplerStartHz, now);
    jetBp.frequency.exponentialRampToValueAtTime(spec.dopplerPeakHz, now + dopplerDur * 0.42);
    jetBp.frequency.exponentialRampToValueAtTime(spec.dopplerEndHz, now + dopplerDur);

    const jetGain = ctx.createGain();
    jetGain.gain.setValueAtTime(0.001, now);
    jetGain.gain.linearRampToValueAtTime(0.62, now + dopplerDur * 0.38);
    jetGain.gain.exponentialRampToValueAtTime(0.001, now + dopplerDur);

    jetNoise.connect(jetBp);
    jetBp.connect(jetGain);
    jetGain.connect(out);
    jetNoise.start(now, Math.random() * 0.3, dopplerDur + 0.02);
  }

  /**
   * 3. Bazooka Launcher (When Fired)
   * - (a) Sine/Triangle sub-bass pitch drop (180Hz exponential drop to 45Hz in 0.15s) for the heavy "THUMP"
   * - (b) Pink Noise with BiquadFilter bandpass sweeping from 1200Hz down to 300Hz (Q=2.5) for powerful rocket propellant "WHOOSH"
   */
  public playBazookaLaunch(): void {
    if (this.isThrottled('bazooka-launch', 90)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.bazookaLaunch;
    const shaper = this.createSoftClipWaveShaper(ctx, 3.4);
    shaper.connect(out);

    // Layer (a): Heavy Sine + Triangle sub-bass pitch drop (180Hz -> 45Hz in 0.15s) + ignition transient crack
    const sineOsc = ctx.createOscillator();
    const triOsc = ctx.createOscillator();
    const crackOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    const crackGain = ctx.createGain();
    sineOsc.type = 'sine';
    triOsc.type = 'triangle';
    crackOsc.type = 'sawtooth';
    sineOsc.frequency.setValueAtTime(spec.subStartHz, now);
    sineOsc.frequency.exponentialRampToValueAtTime(spec.subEndHz, now + spec.subDurationSec);
    triOsc.frequency.setValueAtTime(spec.subStartHz * 1.15, now);
    triOsc.frequency.exponentialRampToValueAtTime(spec.subEndHz, now + spec.subDurationSec);
    crackOsc.frequency.setValueAtTime(520, now);
    crackOsc.frequency.exponentialRampToValueAtTime(75, now + 0.038);

    subGain.gain.setValueAtTime(0.84, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + spec.subDurationSec + 0.025);
    crackGain.gain.setValueAtTime(0.48, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    sineOsc.connect(subGain);
    triOsc.connect(subGain);
    crackOsc.connect(crackGain);
    subGain.connect(shaper);
    crackGain.connect(shaper);
    sineOsc.start(now);
    triOsc.start(now);
    crackOsc.start(now);
    sineOsc.stop(now + spec.subDurationSec + 0.03);
    triOsc.stop(now + spec.subDurationSec + 0.03);
    crackOsc.stop(now + 0.045);

    // Layer (b): Pink Noise with Bandpass filter (1200Hz -> 300Hz, Q=2.5) for powerful propellant "whoosh"
    const whooshDur = 0.30;
    const propellantNoise = ctx.createBufferSource();
    propellantNoise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(spec.whooshQ, now);
    bp.frequency.setValueAtTime(spec.whooshStartHz, now);
    bp.frequency.exponentialRampToValueAtTime(spec.whooshEndHz, now + whooshDur);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now);
    whooshGain.gain.linearRampToValueAtTime(0.86, now + 0.015);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + whooshDur);

    propellantNoise.connect(bp);
    bp.connect(whooshGain);
    whooshGain.connect(shaper);
    propellantNoise.start(now, Math.random() * 0.4, whooshDur + 0.02);
  }

  /**
   * 4. Bazooka & Tank Projectile Explosion (3-Layer Heavy Warm Tactical Boom)
   * - (a) Sub-bass boom: Sine + Triangle wave 90Hz -> 25Hz, duration 0.45s
   * - (b) Brown/Pink Noise with exponential Low-Pass Filter (800Hz -> 80Hz) + initial detonation punch
   * - (c) Soft-clipping WaveShaperNode saturation
   */
  public playTacticalExplosion(intensity = 1.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const { volumeScale, playbackRate } = this.computeExplosionDucking();
    const scale = clamp(intensity, 0.7, 1.35) * volumeScale;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.tacticalExplosion;
    const dur = spec.durationSec; // 0.45s

    // Blend studio explosion impact sample alongside the 3-layer synthesis for maximum chest impact
    this.playSample('barrel-explode', 0.58 * scale, clamp(playbackRate, 0.88, 1.06), 25);

    // Layer (c): Soft-clipping WaveShaper summing bus (high drive = 3.5 for thick harmonic weight)
    const shaper = this.createSoftClipWaveShaper(ctx, 3.5);
    const masterExplGain = ctx.createGain();
    masterExplGain.gain.setValueAtTime(1.12 * scale, now);
    shaper.connect(masterExplGain);
    masterExplGain.connect(out);

    // Layer (a): Sub-bass boom (Sine + Triangle 90Hz -> 25Hz, duration 0.45s) + initial impact slam (220Hz -> 38Hz in 0.07s)
    const subOsc = ctx.createOscillator();
    const subTri = ctx.createOscillator();
    const slamOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    const slamGain = ctx.createGain();
    subOsc.type = 'sine';
    subTri.type = 'triangle';
    slamOsc.type = 'triangle';
    const startHz = spec.subStartHz * clamp(playbackRate, 0.92, 1.08);
    subOsc.frequency.setValueAtTime(startHz, now);
    subOsc.frequency.exponentialRampToValueAtTime(spec.subEndHz, now + dur);
    subTri.frequency.setValueAtTime(startHz * 1.2, now);
    subTri.frequency.exponentialRampToValueAtTime(spec.subEndHz, now + dur);
    slamOsc.frequency.setValueAtTime(220, now);
    slamOsc.frequency.exponentialRampToValueAtTime(38, now + 0.075);

    subGain.gain.setValueAtTime(0.92, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    slamGain.gain.setValueAtTime(0.72, now);
    slamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    subOsc.connect(subGain);
    subTri.connect(subGain);
    slamOsc.connect(slamGain);
    subGain.connect(shaper);
    slamGain.connect(shaper);
    subOsc.start(now);
    subTri.start(now);
    slamOsc.start(now);
    subOsc.stop(now + dur + 0.02);
    subTri.stop(now + dur + 0.02);
    slamOsc.stop(now + 0.085);

    // Layer (b): Brown + Pink Noise with exponential Low-Pass Filter (800Hz -> 80Hz over 0.45s)
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.ensureBrownNoiseBuffer(ctx);
    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = this.ensurePinkNoiseBuffer(ctx);

    const rumbleLpf = ctx.createBiquadFilter();
    rumbleLpf.type = 'lowpass';
    rumbleLpf.Q.setValueAtTime(1.4, now);
    rumbleLpf.frequency.setValueAtTime(spec.rumbleLowPassStartHz, now);
    rumbleLpf.frequency.exponentialRampToValueAtTime(spec.rumbleLowPassEndHz, now + dur);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, now);
    rumbleGain.gain.linearRampToValueAtTime(0.94, now + 0.008);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    brownSrc.connect(rumbleLpf);
    pinkSrc.connect(rumbleLpf);
    rumbleLpf.connect(rumbleGain);
    rumbleGain.connect(shaper);

    brownSrc.start(now, Math.random() * 0.4, dur + 0.02);
    pinkSrc.start(now, Math.random() * 0.4, dur + 0.02);
  }

  /**
   * 5. Pistol & Assault Rifle ("Pop/Thwack" Tactical Firearm)
   * - Tight transient punch: Saturated Sine + Triangle fast pitch drop 300Hz -> 60Hz in 0.05s
   * - Mechanical bolt transient snap: Triangle 1100Hz -> 190Hz in 0.016s
   * - Short Pink Noise burst (0.06s) with Low-Pass Filter at 1800Hz
   */
  public playTacticalFirearm(variant: 'pistol' | 'rifle' = 'rifle'): void {
    if (this.isThrottled(`tactical-firearm-${variant}`, 30)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spec = TACTICAL_AUDIO_SPEC.firearm;
    const jitter = (variant === 'pistol' ? 1.04 : 0.96) * (0.96 + Math.random() * 0.08);
    const shaper = this.createSoftClipWaveShaper(ctx, 3.2);
    shaper.connect(out);

    // Layer A: Saturated tight transient punch (Sine + Triangle pitch drop 300Hz -> 60Hz in 0.05s)
    const punchOsc = ctx.createOscillator();
    const bodyTri = ctx.createOscillator();
    const boltSnap = ctx.createOscillator();
    const punchGain = ctx.createGain();
    const boltGain = ctx.createGain();
    punchOsc.type = 'sine';
    bodyTri.type = 'triangle';
    boltSnap.type = 'triangle';
    punchOsc.frequency.setValueAtTime(spec.punchStartHz * jitter, now);
    punchOsc.frequency.exponentialRampToValueAtTime(
      spec.punchEndHz,
      now + spec.punchDurationSec,
    );
    bodyTri.frequency.setValueAtTime(spec.punchStartHz * 1.3 * jitter, now);
    bodyTri.frequency.exponentialRampToValueAtTime(
      spec.punchEndHz,
      now + spec.punchDurationSec,
    );
    boltSnap.frequency.setValueAtTime(1150 * jitter, now);
    boltSnap.frequency.exponentialRampToValueAtTime(190, now + 0.016);

    punchGain.gain.setValueAtTime(variant === 'rifle' ? 0.72 : 0.62, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + spec.punchDurationSec + 0.01);
    boltGain.gain.setValueAtTime(variant === 'rifle' ? 0.45 : 0.38, now);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

    punchOsc.connect(punchGain);
    bodyTri.connect(punchGain);
    boltSnap.connect(boltGain);
    punchGain.connect(shaper);
    boltGain.connect(shaper);
    punchOsc.start(now);
    bodyTri.start(now);
    boltSnap.start(now);
    punchOsc.stop(now + spec.punchDurationSec + 0.014);
    bodyTri.stop(now + spec.punchDurationSec + 0.014);
    boltSnap.stop(now + 0.02);

    // Layer B: Short Pink Noise burst (0.06s) with Low-Pass filter at 1800Hz (Q=1.6)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensurePinkNoiseBuffer(ctx);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(spec.noiseLowPassHz * jitter, now);
    lpf.Q.setValueAtTime(1.6, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(variant === 'rifle' ? 0.74 : 0.64, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + spec.noiseDurationSec);

    noiseSrc.connect(lpf);
    lpf.connect(noiseGain);
    noiseGain.connect(shaper);
    noiseSrc.start(now, Math.random() * 0.5, spec.noiseDurationSec + 0.01);
  }

  /**
   * Heavy Tank Cannon Breech Thump + Muzzle Blast (combines deep breech punch + warm low-pass blast)
   */
  public playTankCannonFire(): void {
    if (this.isThrottled('tank-cannon-fire', 80)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const shaper = this.createSoftClipWaveShaper(ctx, 3.6);
    shaper.connect(out);

    this.playSample('boss-shoot-02', 0.52, 0.94 + Math.random() * 0.1, 60);

    // Heavy cannon breech thump (Sine + Triangle + Sawtooth punch 230Hz -> 36Hz in 0.15s)
    const sineOsc = ctx.createOscillator();
    const triOsc = ctx.createOscillator();
    const slamOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    sineOsc.type = 'sine';
    triOsc.type = 'triangle';
    slamOsc.type = 'sawtooth';
    sineOsc.frequency.setValueAtTime(230, now);
    sineOsc.frequency.exponentialRampToValueAtTime(36, now + 0.15);
    triOsc.frequency.setValueAtTime(175, now);
    triOsc.frequency.exponentialRampToValueAtTime(34, now + 0.15);
    slamOsc.frequency.setValueAtTime(480, now);
    slamOsc.frequency.exponentialRampToValueAtTime(55, now + 0.045);
    subGain.gain.setValueAtTime(0.88, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    sineOsc.connect(subGain);
    triOsc.connect(subGain);
    slamOsc.connect(subGain);
    subGain.connect(shaper);
    sineOsc.start(now);
    triOsc.start(now);
    slamOsc.start(now);
    sineOsc.stop(now + 0.17);
    triOsc.stop(now + 0.17);
    slamOsc.stop(now + 0.05);

    // Muzzle blast (Brown + Pink Noise through Low-Pass 1600Hz -> 160Hz in 0.20s)
    const blastNoise = ctx.createBufferSource();
    blastNoise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const brownNoise = ctx.createBufferSource();
    brownNoise.buffer = this.ensureBrownNoiseBuffer(ctx);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.setValueAtTime(1.5, now);
    lpf.frequency.setValueAtTime(1600, now);
    lpf.frequency.exponentialRampToValueAtTime(160, now + 0.20);
    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.85, now);
    blastGain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    blastNoise.connect(lpf);
    brownNoise.connect(lpf);
    lpf.connect(blastGain);
    blastGain.connect(shaper);
    blastNoise.start(now, Math.random() * 0.4, 0.21);
    brownNoise.start(now, Math.random() * 0.4, 0.21);
  }

  /** Per-category timestamps (ms) for UI sound rate-limiting / anti-spam. */
  private _uiSoundLastPlayedMs = new Map<string, number>();
  /** Timestamp (ms) of the most recent non-hover UI action SFX (used to prevent duplicate delegated clicks). */
  private _lastUiActionPlayedMs = -Infinity;

  /**
   * Unlocks and resumes the Web Audio API context on the first user gesture so UI SFX
   * responds instantaneously with zero latency.
   */
  public unlockUiAudio(): boolean {
    if (typeof window === 'undefined') return false;
    this.userInteracted = true;
    if (this._muted && this._musicMuted) {
      return Boolean(this.ctx);
    }
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  /**
   * Returns true if a non-hover UI action SFX (click/confirm/cancel/error/panel/tab)
   * was already triggered within `windowMs`, preventing duplicate global listener chimes.
   */
  public wasUiActionPlayedRecently(windowMs = 65, nowMs = performance.now()): boolean {
    return nowMs - this._lastUiActionPlayedMs < windowMs;
  }

  /**
   * Checks anti-spam cooldown for a UI sound key. Returns true and records
   * the timestamp when enough time has elapsed; false when throttled.
   */
  public canPlayUiSound(key: string, cooldownMs: number, nowMs = performance.now()): boolean {
    const prev = this._uiSoundLastPlayedMs.get(key);
    if (prev !== undefined && nowMs - prev < cooldownMs) {
      return false;
    }
    this._uiSoundLastPlayedMs.set(key, nowMs);
    return true;
  }

  /**
   * Organic pitch randomization in [0.95x .. 1.05x] (±5% default) so repeated UI taps
   * feel tactile and alive rather than repetitive or robotic.
   */
  private jitterUiPitch(baseHz: number, spread = 0.05): number {
    if (Math.abs(spread - 0.05) < 1e-6) {
      return baseHz * sampleUiPitchMultiplier();
    }
    return baseHz * (1 + (Math.random() * 2 - 1) * spread);
  }

  /**
   * Creates a warm low-pass BiquadFilterNode routed directly to destination
   * (bypassing the combat compressor) for soft, organic inZOI-style UI acoustics.
   */
  private createWarmUiLowpass(ctx: AudioContext, now: number, cutoffHz = 1320): BiquadFilterNode {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(cutoffHz, now);
    lpf.Q.setValueAtTime(0.68, now);
    lpf.connect(ctx.destination);
    return lpf;
  }

  /**
   * Schedules a microscopic band-limited pink-noise felt/air transient for organic tactility.
   */
  private triggerSoftOrganicTransient(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    opts: {
      durationSec: number;
      peakGain: number;
      filterType: 'bandpass' | 'lowpass';
      filterHz: number;
      q?: number;
      attackSec?: number;
    },
  ): void {
    if (
      typeof ctx.createBufferSource !== 'function' ||
      typeof ctx.createBuffer !== 'function' ||
      opts.peakGain <= 0.0001
    ) {
      return;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensurePinkNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.filterHz, now);
    filter.Q.setValueAtTime(opts.q ?? 1.1, now);

    const gain = ctx.createGain();
    const attack = opts.attackSec ?? 0.003;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.peakGain, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.durationSec);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    const offset = Math.random() * 0.45;
    noise.start(now, offset, opts.durationSec + 0.008);
    noise.stop(now + opts.durationSec + 0.006);
  }

  /**
   * Safe UI audio preflight: respects mute, masterVolume * sfxVolume, audio unlock state,
   * and per-key anti-spam cooldown.
   */
  private prepareUiAudio(
    key: string,
    cooldownMs: number,
    allowResumeOnGesture = true,
  ): { ctx: AudioContext; vol: number; now: number } | null {
    if (this._muted) return null;
    const vol = clamp(this._masterVolume * this._sfxVolume, 0, 1);
    if (vol <= 0.0001) return null;

    if (allowResumeOnGesture) {
      this.userInteracted = true;
    } else if (!this.ctx || this.ctx.state !== 'running') {
      // Hover is not a browser audio-unlock gesture; avoid autoplay warnings or queued ticks.
      return null;
    }

    const ctx = this.ensureCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      if (!allowResumeOnGesture) {
        return null;
      }
      ctx.resume().catch(() => {});
    }

    const nowMs = performance.now();
    if (!this.canPlayUiSound(key, cooldownMs, nowMs)) return null;
    if (key !== 'ui_hover') {
      this._lastUiActionPlayedMs = nowMs;
    }
    return { ctx, vol, now: ctx.currentTime };
  }

  /**
   * 0. UI Hover is intentionally silent (hover audio disabled; its feathery tick timbre
   * is used as the primary click sound in `playUiClick`).
   */
  public playUiHover(): void {
    // Intentionally silent per user preference.
  }

  /**
   * 1. Soft Organic UI Click / Select (inZOI-style): feathery microscopic wooden tick
   * + whisper-soft organic air brush (promoted from hover timbre), low-pass filtered
   * at 1450Hz with 0.95x–1.05x pitch randomization.
   */
  public playUiClick(): void {
    const prep = this.prepareUiAudio('ui_click', 42, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const dur = 0.032;
    const peakGain = Math.max(0.0002, 0.044 * vol);
    const lpf = this.createWarmUiLowpass(ctx, now, 1450);

    // Layer 1: Feathery rounded organic tick (620Hz -> 707Hz)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startHz = 620 * pitch;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 1.14, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + dur + 0.004);

    // Layer 2: Soft organic brush / air rustle transient
    this.triggerSoftOrganicTransient(ctx, lpf, now, {
      durationSec: 0.022,
      peakGain: 0.015 * vol,
      filterType: 'bandpass',
      filterHz: 1750 * pitch,
      q: 1.35,
      attackSec: 0.003,
    });
  }

  /**
   * 1B. Aesthetic Tab / Menu Switch: flowing warm wooden marimba glide (0.95x–1.05x pitch jitter).
   */
  public playUiTabSwitch(direction: -1 | 1 = 1): void {
    const prep = this.prepareUiAudio('ui_tab', 65, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const dur = 0.058;
    const peakGain = Math.max(0.0002, 0.048 * vol);
    const lpf = this.createWarmUiLowpass(ctx, now, 1450);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';

    const startHz = (direction >= 0 ? 410 : 475) * pitch;
    const endHz = direction >= 0 ? startHz * 1.22 : startHz * 0.82;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + dur + 0.005);
  }

  /**
   * 1C. Panel / Modal Open: airy ascending perfect-fifth organic dyad (E4 + B4).
   */
  public playUiPanelOpen(): void {
    const prep = this.prepareUiAudio('ui_panel_open', 110, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const lpf = this.createWarmUiLowpass(ctx, now, 1500);
    const tones = [
      { freq: 329.63 * pitch, delay: 0, dur: 0.085, gainScale: 0.038 },
      { freq: 493.88 * pitch, delay: 0.024, dur: 0.098, gainScale: 0.034 },
    ];
    for (const t of tones) {
      const t0 = now + t.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(t.freq * 1.025, t0 + t.dur);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, t.gainScale * vol), t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + t.dur);

      osc.connect(gain);
      gain.connect(lpf);
      osc.start(t0);
      osc.stop(t0 + t.dur + 0.005);
    }
  }

  /**
   * 1D. Panel / Modal Close: soft descending wooden breath (A4 -> D4, 78ms).
   */
  public playUiPanelClose(): void {
    const prep = this.prepareUiAudio('ui_panel_close', 110, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const dur = 0.078;
    const peakGain = Math.max(0.0002, 0.042 * vol);
    const lpf = this.createWarmUiLowpass(ctx, now, 1180);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(410 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(265 * pitch, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + dur + 0.005);
  }

  /**
   * 1E. Soft Chat / Notification Bubble Pop: gentle D5 -> G5 droplet (220ms anti-spam).
   */
  public playUiChatPop(): void {
    const prep = this.prepareUiAudio('ui_chat_pop', 220, false);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const dur = 0.068;
    const peakGain = Math.max(0.0002, 0.044 * vol);
    const lpf = this.createWarmUiLowpass(ctx, now, 1650);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f0 = this.jitterUiPitch(587.33, 0.03);
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.334, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + dur + 0.005);
  }

  /**
   * 1F. Warm Checkout / Purchase / Lease Success: soothing Rhodes major-9th arpeggio.
   */
  public playUiSuccess(): void {
    const prep = this.prepareUiAudio('ui_success', 220, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const lpf = this.createWarmUiLowpass(ctx, now, 1750);
    const notes: ReadonlyArray<{ freq: number; delay: number; dur: number; scale: number }> = [
      { freq: 523.25 * pitch, delay: 0.0, dur: 0.095, scale: 0.048 }, // C5
      { freq: 659.25 * pitch, delay: 0.055, dur: 0.105, scale: 0.054 }, // E5
      { freq: 783.99 * pitch, delay: 0.11, dur: 0.145, scale: 0.058 }, // G5
      { freq: 1174.66 * pitch, delay: 0.155, dur: 0.185, scale: 0.028 }, // D6 shimmer
    ];

    for (const n of notes) {
      const t0 = now + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, n.scale * vol), t0 + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      osc.connect(gain);
      gain.connect(lpf);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.006);
    }
  }

  /**
   * 2. Organic Confirm / Positive Action (inZOI-style): gentle two-tone ascending chime
   * (warm marimba/Rhodes A4 -> D5 with soft octave bloom, 0.95x–1.05x coherent pitch jitter).
   */
  public playUiConfirm(): void {
    const prep = this.prepareUiAudio('ui_confirm', 75, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const lpf = this.createWarmUiLowpass(ctx, now, 1520);

    const notes: ReadonlyArray<{ freq: number; startOffset: number; dur: number; gainScale: number }> = [
      { freq: 440.0 * pitch, startOffset: 0.0, dur: 0.082, gainScale: 0.058 }, // A4
      { freq: 587.33 * pitch, startOffset: 0.052, dur: 0.118, gainScale: 0.066 }, // D5
      { freq: 1174.66 * pitch, startOffset: 0.054, dur: 0.072, gainScale: 0.013 }, // soft D6 bloom
    ];

    for (const n of notes) {
      const t0 = now + n.startOffset;
      const attack = 0.008;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 1.008, t0 + n.dur);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, n.gainScale * vol), t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      osc.connect(gain);
      gain.connect(lpf);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.006);
    }
  }

  /**
   * 3. Organic Cancel / Close (inZOI-style): soft descending tone + muted low felt thud.
   * Low-pass filtered at 920Hz, 0.95x–1.05x pitch jitter, calm and non-jarring.
   */
  public playUiCancel(): void {
    const prep = this.prepareUiAudio('ui_cancel', 75, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const dur = 0.078;
    const attack = 0.006;

    const lpf = this.createWarmUiLowpass(ctx, now, 920);

    // Layer 1: Gentle descending wooden tone (295Hz -> 182Hz)
    const toneOsc = ctx.createOscillator();
    const toneGain = ctx.createGain();
    toneOsc.type = 'sine';
    toneOsc.frequency.setValueAtTime(295 * pitch, now);
    toneOsc.frequency.exponentialRampToValueAtTime(182 * pitch, now + dur);

    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.052 * vol), now + attack);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    toneOsc.connect(toneGain);
    toneGain.connect(lpf);
    toneOsc.start(now);
    toneOsc.stop(now + dur + 0.005);

    // Layer 2: Soft low organic felt thud (142Hz -> 82Hz)
    const thudDur = 0.058;
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(142 * pitch, now);
    thudOsc.frequency.exponentialRampToValueAtTime(82 * pitch, now + thudDur);

    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.044 * vol), now + 0.005);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + thudDur);

    thudOsc.connect(thudGain);
    thudGain.connect(lpf);
    thudOsc.start(now);
    thudOsc.stop(now + thudDur + 0.005);
  }

  /**
   * 3B. Organic Soft Error / Blocked Action: calm muted double-thud descending drop
   * (never an angry electronic buzzer).
   */
  public playUiError(): void {
    const prep = this.prepareUiAudio('ui_error', 110, true);
    if (!prep) return;
    const { ctx, vol, now } = prep;

    const pitch = sampleUiPitchMultiplier();
    const lpf = this.createWarmUiLowpass(ctx, now, 840);
    const hits = [
      { startHz: 240 * pitch, endHz: 175 * pitch, offset: 0.0, dur: 0.056, gainScale: 0.048 },
      { startHz: 185 * pitch, endHz: 126 * pitch, offset: 0.058, dur: 0.072, gainScale: 0.044 },
    ];
    for (const h of hits) {
      const t0 = now + h.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(h.startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(h.endHz, t0 + h.dur);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, h.gainScale * vol), t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + h.dur);

      osc.connect(gain);
      gain.connect(lpf);
      osc.start(t0);
      osc.stop(t0 + h.dur + 0.005);
    }
  }

  /**
   * 4. Warm Acoustic Cafe Chime: gentle two-harmonic sine bell
   * Pure sine 784Hz [G5] + 1174.66Hz [D6] through 1400Hz lowpass filter,
   * peak gain 0.045, 8ms soft linear attack, 400ms smooth exponential decay.
   */
  public playOrderBell(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;

    const now = ctx.currentTime;
    const dur = 0.4;
    const attack = 0.008;
    const lpf = this.createWarmUiLowpass(ctx, now);

    // Warm G5 fundamental (784Hz)
    const fundPeak = Math.max(0.0002, 0.045 * vol);
    const fundOsc = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fundOsc.type = 'sine';
    fundOsc.frequency.setValueAtTime(784, now);
    fundGain.gain.setValueAtTime(0.0001, now);
    fundGain.gain.linearRampToValueAtTime(fundPeak, now + attack);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    fundOsc.connect(fundGain);
    fundGain.connect(lpf);
    fundOsc.start(now);
    fundOsc.stop(now + dur + 0.006);

    // Soft fifth harmonic D6 (1174.66Hz)
    const harmPeak = Math.max(0.0002, 0.022 * vol);
    const harmOsc = ctx.createOscillator();
    const harmGain = ctx.createGain();
    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(1174.66, now);
    harmGain.gain.setValueAtTime(0.0001, now);
    harmGain.gain.linearRampToValueAtTime(harmPeak, now + attack);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85);
    harmOsc.connect(harmGain);
    harmGain.connect(lpf);
    harmOsc.start(now);
    harmOsc.stop(now + dur);
  }

  /** Quiet synth-only tap for high-frequency action buttons (fishing) - warm sine + 1400Hz lowpass. */
  public playSoftTap(): void {
    this.playUiClick();
  }

  private phoneRingTimer: number | null = null;

  /** Gentle two-tone phone ring (synth only): a few short cycles, auto-stops. */
  public playPhoneRing(): void {
    this.stopPhoneRing();
    const ctx = this.ensureCtx();
    if (!ctx) return;
    let cycles = 0;
    const ringCycle = () => {
      const c = this.ensureCtx();
      if (!c) return;
      const t0 = c.currentTime;
      const out = this.getOutputNode(c);
      for (let i = 0; i < 4; i += 1) {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 440 : 480, t0 + i * 0.32);
        gain.gain.setValueAtTime(0.0001, t0 + i * 0.32);
        gain.gain.exponentialRampToValueAtTime(0.05, t0 + i * 0.32 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.32 + 0.24);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t0 + i * 0.32);
        osc.stop(t0 + i * 0.32 + 0.26);
      }
      cycles += 1;
      if (cycles >= 3 && this.phoneRingTimer !== null) {
        window.clearInterval(this.phoneRingTimer);
        this.phoneRingTimer = null;
      }
    };
    ringCycle();
    this.phoneRingTimer = window.setInterval(ringCycle, 3000);
  }

  public stopPhoneRing(): void {
    if (this.phoneRingTimer !== null) {
      window.clearInterval(this.phoneRingTimer);
      this.phoneRingTimer = null;
    }
  }

  public playHit(): void {
    if (this.playSample('player-hit', 0.36, 0.94 + Math.random() * 0.12, 35)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.pitchJitter(175), now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(0.20, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playEnemyHit(isBoss = false): void {
    const key: BlitzSampleKey = isBoss ? 'boss-hit' : 'fodder-hit';
    if (this.playSample(key, 0.35, 0.92 + Math.random() * 0.16, 55)) return;
    this.playHit();
  }

  public playStunned(): void {
    this.playSample('stunned', 0.32, 1.0, 250);
  }

  private computeExplosionDucking(): { volumeScale: number; playbackRate: number } {
    const res = computeExplosionDucking(performance.now(), this.recentExplosionTimestamps, Math.random());
    this.recentExplosionTimestamps = res.updatedTimestampsMs;
    return { volumeScale: res.duckingGain, playbackRate: res.playbackRate };
  }

  public playBarrelExplosion(): void {
    this.playTacticalExplosion(1.0);
  }

  public playPickup(): void {
    // Soft synth arpeggio only - the 'collect-gear' sample (peak -1.3 dB at 0.65
    // gain) sounded harsh, and this fires on every cast and rod equip.
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      gain.gain.setValueAtTime(0.09, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.15);
    });
  }

  public playCrateThrow(): void {
    if (this.playSample('release', 0.55, 0.94 + Math.random() * 0.12, 30)) return;
    this.playTacticalFirearm('pistol');
  }

  public playVictory(): void {
    if (this.playSample('victory-01', 0.75, 1.0, 0)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.18, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  public playPowerCore(): void {
    this.playVictory();
  }

  /**
   * Warm, compact, non-intrusive Build Box / Stacking Pad Craft SFX.
   * Replaces the loud fanfare (`victory-01`) when crafting crates on a base stacking pad
   * so pad crafting sounds tactile and never noisy.
   */
  public playBuildBoxCraft(isAiPad = false): void {
    if (this.isThrottled(isAiPad ? 'build-box-craft-ai' : 'build-box-craft-player', isAiPad ? 420 : 180)) {
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const scale = isAiPad ? 0.45 : 0.85;

    // Soft tactile latch thud (Sine 165Hz -> 62Hz in 0.08s)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(165, now);
    thudOsc.frequency.exponentialRampToValueAtTime(62, now + 0.08);
    thudGain.gain.setValueAtTime(0.22 * scale, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thudOsc.connect(thudGain);
    thudGain.connect(out);
    thudOsc.start(now);
    thudOsc.stop(now + 0.1);

    // Warm 2-note confirmation harmonic (Sine + low-passed Triangle, 440Hz -> 587.33Hz)
    const notes = [440, 587.33];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1400, t0);
      gain.gain.setValueAtTime(0.16 * scale, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /**
   * Hydraulic cylinder lift whine + pneumatic hiss when Dump Truck raises its cargo vessel
   */
  public playHydraulicLift(): void {
    this.playSample('release', 0.48, 0.85, 80);
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(310, now + 0.48);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.55);
  }

  /**
   * Metallic tailgate clank + wooden crate tumble when crates slide out of the raised hydraulic vessel
   */
  public playHydraulicDump(): void {
    this.playSample('hit-metal', 0.62, 0.94, 50);
    this.playSample('hit-wood', 0.72, 1.02, 50);
  }

  /**
   * Cerria Character Jump Whoosh / Spring Hop SFX
   */
  public playJump(): void {
    // Jump takeoff sound disabled per user request
  }

  /**
   * Cerria Unarmed Fist Punch Whoosh + Optional Flesh/Crate Impact Thud
   */
  public playPunch(hitTarget = false): void {
    if (hitTarget) {
      this.playSample('player-hit', 0.55, 1.05 + Math.random() * 0.12, 35);
    } else {
      this.playSample('release', 0.32, 1.32 + Math.random() * 0.1, 35);
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = hitTarget ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(hitTarget ? 210 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(hitTarget ? 62 : 110, now + 0.09);
    gain.gain.setValueAtTime(hitTarget ? 0.24 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * Cerria Heavy Boot Kick Swing + Impact Punt SFX
   */
  public playKick(hitTarget = false): void {
    if (hitTarget) {
      this.playSample('hit-generic', 0.68, 0.96 + Math.random() * 0.1, 40);
    } else {
      this.playSample('release', 0.42, 0.98 + Math.random() * 0.1, 40);
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hitTarget ? 165 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.14);
    gain.gain.setValueAtTime(hitTarget ? 0.28 : 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /**
   * LG-88 Photon Lance Directed-Energy Laser Beam Discharge + Thermal Target Ignition Sizzle
   */
  public playLaserGunFire(): void {
    this.playSample('player-shoot', 0.45, 1.55 + Math.random() * 0.12, 35);
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Coherent Photon Beam Frequency Sweep (1850 Hz -> 340 Hz)
    const beamOsc = ctx.createOscillator();
    const beamGain = ctx.createGain();
    beamOsc.type = 'sawtooth';
    beamOsc.frequency.setValueAtTime(1850 + Math.random() * 140, now);
    beamOsc.frequency.exponentialRampToValueAtTime(340, now + 0.13);
    beamGain.gain.setValueAtTime(0.22, now);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    beamOsc.connect(beamGain);
    beamGain.connect(out);
    beamOsc.start(now);
    beamOsc.stop(now + 0.15);

    // 2. Harmonic Crystal Plasma Resonance (2600 Hz -> 920 Hz)
    const harmOsc = ctx.createOscillator();
    const harmGain = ctx.createGain();
    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(2600, now);
    harmOsc.frequency.exponentialRampToValueAtTime(920, now + 0.11);
    harmGain.gain.setValueAtTime(0.16, now);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    harmOsc.connect(harmGain);
    harmGain.connect(out);
    harmOsc.start(now);
    harmOsc.stop(now + 0.13);
  }

  /**
   * TITAN-6 Rotary Gatling Gun: High-RPM 6-Barrel Rotary Motor Whirr + Heavy 7.62mm Percussive Burst + Brass Casing Clatter
   */
  public playGatlingGunFire(): void {
    this.playSample('player-shoot', 0.72, 1.18 + Math.random() * 0.14, 22);
    this.playSample('hit-metal', 0.24, 1.65 + Math.random() * 0.2, 28);
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Heavy 7.62mm Rotary Muzzle Punch (290 Hz -> 58 Hz)
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'square';
    punchOsc.frequency.setValueAtTime(290 + Math.random() * 35, now);
    punchOsc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
    punchGain.gain.setValueAtTime(0.26, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    punchOsc.connect(punchGain);
    punchGain.connect(out);
    punchOsc.start(now);
    punchOsc.stop(now + 0.065);

    // 2. Electric 6-Barrel Rotary Drive Whirr (480 Hz -> 540 Hz)
    const motorOsc = ctx.createOscillator();
    const motorGain = ctx.createGain();
    motorOsc.type = 'triangle';
    motorOsc.frequency.setValueAtTime(480, now);
    motorOsc.frequency.linearRampToValueAtTime(545, now + 0.06);
    motorGain.gain.setValueAtTime(0.11, now);
    motorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    motorOsc.connect(motorGain);
    motorGain.connect(out);
    motorOsc.start(now);
    motorOsc.stop(now + 0.075);
  }

  /**
   * Mechanical slot cabinet pull-lever latch + spring release whoosh.
   */
  public playCasinoLeverPull(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Spring latch snap (260Hz -> 120Hz)
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(260, now);
    latchOsc.frequency.exponentialRampToValueAtTime(115, now + 0.09);
    latchGain.gain.setValueAtTime(0.0001, now);
    latchGain.gain.linearRampToValueAtTime(0.16 * vol, now + 0.008);
    latchGain.gain.exponentialRampToValueAtTime(0.0002, now + 0.11);
    latchOsc.connect(latchGain);
    latchGain.connect(out);
    latchOsc.start(now);
    latchOsc.stop(now + 0.12);

    // 2. Ratchet gear zip (420Hz -> 780Hz)
    const gearOsc = ctx.createOscillator();
    const gearGain = ctx.createGain();
    gearOsc.type = 'sine';
    gearOsc.frequency.setValueAtTime(420, now + 0.04);
    gearOsc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
    gearGain.gain.setValueAtTime(0.0001, now + 0.04);
    gearGain.gain.linearRampToValueAtTime(0.085 * vol, now + 0.06);
    gearGain.gain.exponentialRampToValueAtTime(0.0002, now + 0.16);
    gearOsc.connect(gearGain);
    gearGain.connect(out);
    gearOsc.start(now + 0.04);
    gearOsc.stop(now + 0.17);
  }

  /**
   * Subtle high-frequency mechanical reel spin tick (throttled for rapid intervals).
   */
  public playSlotReelTick(pitchOffset = 0): void {
    if (this.isThrottled('slot-reel-tick', 45)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(2100, now);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseHz = 520 + pitchOffset * 35 + Math.random() * 25;
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.55, now + 0.025);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036 * vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /**
   * Heavy staggered reel-lock mechanical clunk; ascends pitch per column and adds bright ping on near-miss pair.
   */
  public playSlotReelLock(reelIndex: number, isPairTension = false): void {
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const thudFreq = 195 + reelIndex * 32;
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(thudFreq, now);
    thudOsc.frequency.exponentialRampToValueAtTime(72, now + 0.085);
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.18 * vol, now + 0.006);
    thudGain.gain.exponentialRampToValueAtTime(0.0002, now + 0.095);
    thudOsc.connect(thudGain);
    thudGain.connect(out);
    thudOsc.start(now);
    thudOsc.stop(now + 0.11);

    const chimeHz = isPairTension ? 1046.5 : 440 + reelIndex * 110;
    const chimeOsc = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chimeOsc.type = 'sine';
    chimeOsc.frequency.setValueAtTime(chimeHz, now);
    chimeGain.gain.setValueAtTime(0.0001, now);
    chimeGain.gain.linearRampToValueAtTime((isPairTension ? 0.12 : 0.065) * vol, now + 0.005);
    chimeGain.gain.exponentialRampToValueAtTime(0.0002, now + (isPairTension ? 0.22 : 0.11));
    chimeOsc.connect(chimeGain);
    chimeGain.connect(out);
    chimeOsc.start(now);
    chimeOsc.stop(now + (isPairTension ? 0.24 : 0.12));
  }

  /**
   * Snappy pentatonic arcade blip for Lucky Draw perimeter LED chase.
   */
  public playLuckyChaseStep(stepIndex: number): void {
    if (this.isThrottled('lucky-chase-step', 45)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(2400, now);

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = scale[((stepIndex % scale.length) + scale.length) % scale.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.052 * vol, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Crisp wooden/brass wheel peg-flick click synced to Fortune Wheel flapper bounces.
   */
  public playWheelPegTick(speed01 = 0.5): void {
    if (this.isThrottled('wheel-peg-tick', 36)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(2200, now);

    const s = clamp(speed01, 0, 1);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const startHz = 620 + s * 280;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.032);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime((0.055 + s * 0.035) * vol, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /**
   * Ceramic poker chip clink when selecting or placing chips on Roulette/Blackjack.
   */
  public playCasinoChipClink(chips = 1): void {
    if (this.isThrottled('casino-chip-clink', 32)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(3600, now);

    const hits = Math.min(2, Math.max(1, chips));
    for (let i = 0; i < hits; i += 1) {
      const t0 = now + i * 0.026;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const pitch = 2150 + i * 240 + Math.random() * 90;
      osc.frequency.setValueAtTime(pitch, t0);
      osc.frequency.exponentialRampToValueAtTime(1450, t0 + 0.036);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.055 * vol, t0 + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
      osc.connect(gain);
      gain.connect(lpf);
      osc.start(t0);
      osc.stop(t0 + 0.05);
    }
  }

  /**
   * Ivory roulette ball track clatter / pocket bounce click.
   */
  public playRouletteBallBounce(intensity01 = 0.5): void {
    if (this.isThrottled('roulette-ball-bounce', 48)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(2900, now);

    const k = clamp(intensity01, 0, 1);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250 + k * 420, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.024);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime((0.03 + k * 0.035) * vol, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /**
   * Crisp paper card flick / flip SFX for Blackjack deal & hit.
   */
  public playCardDealFlip(): void {
    if (this.isThrottled('card-deal-flip', 35)) return;
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const lpf = this.createWarmUiLowpass(ctx, now);
    lpf.frequency.setValueAtTime(1900, now);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.048 * vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain);
    gain.connect(lpf);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Bright sparkling anime-arcade win fanfare for casino payouts & jackpots.
   */
  public playCasinoJackpotFanfare(isBigWin = false): void {
    const ctx = this.ensureCtx();
    if (!ctx || this._muted) return;
    const vol = clamp(this._masterVolume, 0, 1);
    if (vol <= 0.0001) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes = isBigWin
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.11 * vol, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0002, t0 + (idx === notes.length - 1 ? 0.34 : 0.16));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  // ============================================================================
  // PROCEDURAL DIEGETIC AMBIENT SOUNDSCAPE & SURFACE-AWARE FOOTSTEPS
  // ============================================================================

  private syncAmbientBusGain(): void {
    if (this.ctx && this.ambientBusGain) {
      this.ambientBusGain.gain.setTargetAtTime(
        this.effectiveAmbientBusGain,
        this.ctx.currentTime,
        0.06,
      );
    }
  }

  private silenceAmbientBeds(): void {
    if (!this.ctx || !this.ambientGraphReady) return;
    const now = this.ctx.currentTime;
    this.oceanSwellGain?.gain.setTargetAtTime(0, now, 0.08);
    this.oceanFoamGain?.gain.setTargetAtTime(0, now, 0.08);
    this.lakeGainNode?.gain.setTargetAtTime(0, now, 0.08);
    this.fountainGainNode?.gain.setTargetAtTime(0, now, 0.08);
    this.waterfallLowGain?.gain.setTargetAtTime(0, now, 0.08);
    this.waterfallSprayGain?.gain.setTargetAtTime(0, now, 0.08);
    this.forestBreezeGain?.gain.setTargetAtTime(0, now, 0.08);
    this.forestLeafRustleGain?.gain.setTargetAtTime(0, now, 0.08);
    this.campfireBedGain?.gain.setTargetAtTime(0, now, 0.08);
    this.rainGainNode?.gain.setTargetAtTime(0, now, 0.08);
  }

  /**
   * Generates a 4.0s seamless stereo looping noise buffer (Pink or Brown noise with gentle
   * L/R decorrelation and cosine loop-wrap crossfade so continuous waves/rain have zero clicks).
   */
  private createSeamlessStereoNoiseBuffer(
    ctx: AudioContext,
    kind: 'pink' | 'brown',
    durationSec = 4.0,
  ): AudioBuffer {
    const sr = ctx.sampleRate || 48000;
    const length = Math.max(1024, Math.floor(sr * durationSec));
    const fadeSamples = Math.floor(sr * 0.4);
    const totalGen = length + fadeSamples;
    const buf = ctx.createBuffer(2, length, sr);

    const makeMonoTrack = (): Float32Array => {
      const raw = new Float32Array(totalGen);
      if (kind === 'pink') {
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < totalGen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          b6 = white * 0.115926;
          raw[i] = clamp(pink * 0.32, -1, 1);
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < totalGen; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.036 * white) / 1.036;
          raw[i] = clamp(lastOut * 4.2, -1, 1);
        }
      }
      const out = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        out[i] = raw[i];
      }
      // Equal-power overlap crossfade across loop boundary [0 .. fadeSamples)
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / Math.max(1, fadeSamples);
        const a = Math.sin(t * Math.PI * 0.5);
        const b = Math.cos(t * Math.PI * 0.5);
        out[i] = raw[i] * a + raw[length + i] * b;
      }
      return out;
    };

    const chL = makeMonoTrack();
    const chR = makeMonoTrack();
    const dstL = buf.getChannelData(0);
    const dstR = buf.getChannelData(1);
    for (let i = 0; i < length; i++) {
      // Subtle stereo correlation (0.68 common mid + 0.32 spatial diff)
      dstL[i] = clamp(chL[i] * 0.72 + chR[i] * 0.28, -1, 1);
      dstR[i] = clamp(chR[i] * 0.72 + chL[i] * 0.28, -1, 1);
    }
    return buf;
  }

  private ensureAmbientGraph(ctx: AudioContext): boolean {
    if (this.ambientGraphReady) return true;
    if (
      typeof ctx.createBufferSource !== 'function' ||
      typeof ctx.createBiquadFilter !== 'function' ||
      typeof ctx.createGain !== 'function'
    ) {
      return false;
    }

    const now = ctx.currentTime;
    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(this.effectiveAmbientBusGain, now);
    busGain.connect(ctx.destination);
    this.ambientBusGain = busGain;

    const brownBuf = this.createSeamlessStereoNoiseBuffer(ctx, 'brown', 4.0);
    const pinkBuf = this.createSeamlessStereoNoiseBuffer(ctx, 'pink', 4.0);

    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = brownBuf;
    brownSrc.loop = true;

    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = pinkBuf;
    pinkSrc.loop = true;

    // 1a. Ocean Surf Low Swell (warm 185-470Hz tide breathing)
    const swellLpf = ctx.createBiquadFilter();
    swellLpf.type = 'lowpass';
    swellLpf.frequency.setValueAtTime(260, now);
    swellLpf.Q.setValueAtTime(0.55, now);

    const swellGain = ctx.createGain();
    swellGain.gain.setValueAtTime(0, now);
    brownSrc.connect(swellLpf);
    swellLpf.connect(swellGain);
    swellGain.connect(busGain);

    // 1b. Ocean Shoreline Foam Wash (filtered sandy surf sizzle 680-2350Hz)
    const foamBpf = ctx.createBiquadFilter();
    foamBpf.type = 'bandpass';
    foamBpf.frequency.setValueAtTime(1280, now);
    foamBpf.Q.setValueAtTime(0.65, now);

    const foamCutoff = ctx.createBiquadFilter();
    foamCutoff.type = 'lowpass';
    foamCutoff.frequency.setValueAtTime(2200, now);
    foamCutoff.Q.setValueAtTime(0.55, now);

    const foamGain = ctx.createGain();
    foamGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(foamBpf);
    foamBpf.connect(foamCutoff);
    foamCutoff.connect(foamGain);
    foamGain.connect(busGain);

    // 2. NW Oasis Lake & Plaza Pond Calm Still Water Hush (also adapts to Hidden Forest Stream when in forest)
    const lakeBpf = ctx.createBiquadFilter();
    lakeBpf.type = 'bandpass';
    lakeBpf.frequency.setValueAtTime(360, now);
    lakeBpf.Q.setValueAtTime(0.62, now);

    const lakeGain = ctx.createGain();
    lakeGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(lakeBpf);
    lakeBpf.connect(lakeGain);
    lakeGain.connect(busGain);

    // 2b. Central Park Stone Fountain Light Sparkling Water-Jet Shimmer (zero waterfall bass roar!)
    const ftnLowLpf = ctx.createBiquadFilter();
    ftnLowLpf.type = 'highpass';
    ftnLowLpf.frequency.setValueAtTime(1050, now);
    ftnLowLpf.Q.setValueAtTime(0.65, now);

    const ftnSprayBpf = ctx.createBiquadFilter();
    ftnSprayBpf.type = 'bandpass';
    ftnSprayBpf.frequency.setValueAtTime(2150, now);
    ftnSprayBpf.Q.setValueAtTime(0.85, now);

    const ftnSprayCutoff = ctx.createBiquadFilter();
    ftnSprayCutoff.type = 'lowpass';
    ftnSprayCutoff.frequency.setValueAtTime(3900, now);
    ftnSprayCutoff.Q.setValueAtTime(0.55, now);

    const ftnGain = ctx.createGain();
    ftnGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(ftnLowLpf);
    ftnLowLpf.connect(ftnSprayBpf);
    ftnSprayBpf.connect(ftnSprayCutoff);
    ftnSprayCutoff.connect(ftnGain);
    ftnGain.connect(busGain);

    // 3a. Hidden Forest Waterfall Deep Plunge Pool Rush (warm 310Hz falling water weight)
    const wfLowLpf = ctx.createBiquadFilter();
    wfLowLpf.type = 'lowpass';
    wfLowLpf.frequency.setValueAtTime(310, now);
    wfLowLpf.Q.setValueAtTime(0.62, now);

    const wfLowGain = ctx.createGain();
    wfLowGain.gain.setValueAtTime(0, now);
    brownSrc.connect(wfLowLpf);
    wfLowLpf.connect(wfLowGain);
    wfLowGain.connect(busGain);

    // 3b. Hidden Forest Waterfall Shimmering Cascade Spray (bandpass + distance lowpass roll-off)
    const wfSprayBpf = ctx.createBiquadFilter();
    wfSprayBpf.type = 'bandpass';
    wfSprayBpf.frequency.setValueAtTime(1180, now);
    wfSprayBpf.Q.setValueAtTime(0.58, now);

    const wfSprayCutoff = ctx.createBiquadFilter();
    wfSprayCutoff.type = 'lowpass';
    wfSprayCutoff.frequency.setValueAtTime(2100, now);
    wfSprayCutoff.Q.setValueAtTime(0.55, now);

    const wfSprayGain = ctx.createGain();
    wfSprayGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(wfSprayBpf);
    wfSprayBpf.connect(wfSprayCutoff);
    wfSprayCutoff.connect(wfSprayGain);
    wfSprayGain.connect(busGain);

    // 4a. Pooled Woodland Canopy Breeze (high-passed airy wind whoosh sweeping 780..1500Hz; zero river rumble)
    const breezeHpf = ctx.createBiquadFilter();
    breezeHpf.type = 'highpass';
    breezeHpf.frequency.setValueAtTime(680, now);
    breezeHpf.Q.setValueAtTime(0.65, now);

    const breezeBpf = ctx.createBiquadFilter();
    breezeBpf.type = 'bandpass';
    breezeBpf.frequency.setValueAtTime(980, now);
    breezeBpf.Q.setValueAtTime(1.55, now);

    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(breezeHpf);
    breezeHpf.connect(breezeBpf);
    breezeBpf.connect(breezeGain);
    breezeGain.connect(busGain);

    // 4b. Delicate Leaf-Whisper Shimmer (crisp 2.6-4.0kHz foliage rustle during gusts)
    const leafHpf = ctx.createBiquadFilter();
    leafHpf.type = 'highpass';
    leafHpf.frequency.setValueAtTime(2100, now);
    leafHpf.Q.setValueAtTime(0.6, now);

    const leafBpf = ctx.createBiquadFilter();
    leafBpf.type = 'bandpass';
    leafBpf.frequency.setValueAtTime(3050, now);
    leafBpf.Q.setValueAtTime(1.25, now);

    const leafGain = ctx.createGain();
    leafGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(leafHpf);
    leafHpf.connect(leafBpf);
    leafBpf.connect(leafGain);
    leafGain.connect(busGain);

    // 5. Hidden Forest & Lodge Lakeside Campfire Warm Ember Purr (low 260Hz hearth warmth, zero hiss)
    const campLpf = ctx.createBiquadFilter();
    campLpf.type = 'lowpass';
    campLpf.frequency.setValueAtTime(260, now);
    campLpf.Q.setValueAtTime(0.65, now);

    const campGain = ctx.createGain();
    campGain.gain.setValueAtTime(0, now);
    brownSrc.connect(campLpf);
    campLpf.connect(campGain);
    campGain.connect(busGain);

    // 6. Soft Drizzle Rain Hush (filtered lowpass rain mist)
    const rainLpf = ctx.createBiquadFilter();
    rainLpf.type = 'lowpass';
    rainLpf.frequency.setValueAtTime(1900, now);
    rainLpf.Q.setValueAtTime(0.5, now);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(rainLpf);
    rainLpf.connect(rainGain);
    rainGain.connect(busGain);

    brownSrc.start(now);
    pinkSrc.start(now);

    this.ambientBrownSource = brownSrc;
    this.ambientPinkSource = pinkSrc;
    this.oceanSwellFilter = swellLpf;
    this.oceanSwellGain = swellGain;
    this.oceanFoamBand = foamBpf;
    this.oceanFoamCutoff = foamCutoff;
    this.oceanFoamGain = foamGain;
    this.lakeBandFilter = lakeBpf;
    this.lakeGainNode = lakeGain;
    this.fountainLowFilter = ftnLowLpf;
    this.fountainSprayBand = ftnSprayBpf;
    this.fountainSprayCutoff = ftnSprayCutoff;
    this.fountainGainNode = ftnGain;
    this.waterfallLowFilter = wfLowLpf;
    this.waterfallLowGain = wfLowGain;
    this.waterfallSprayBand = wfSprayBpf;
    this.waterfallSprayCutoff = wfSprayCutoff;
    this.waterfallSprayGain = wfSprayGain;
    this.forestBreezeHighpass = breezeHpf;
    this.forestBreezeBand = breezeBpf;
    this.forestBreezeGain = breezeGain;
    this.forestLeafRustleHighpass = leafHpf;
    this.forestLeafRustleBand = leafBpf;
    this.forestLeafRustleGain = leafGain;
    this.campfireBedFilter = campLpf;
    this.campfireBedGain = campGain;
    this.rainLowPassFilter = rainLpf;
    this.rainGainNode = rainGain;
    this.ambientGraphReady = true;
    return true;
  }

  private triggerAmbientSongbird(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.02) return;
    const now = ctx.currentTime;
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.78, now);
      panner.connect(this.ambientBusGain);
    }
    const dest: AudioNode = panner || this.ambientBusGain;

    const noteCount = 2 + Math.floor(Math.random() * 3);
    const basePitchHz = 2400 + Math.random() * 1950;
    let cursor = now + 0.02;

    for (let i = 0; i < noteCount; i++) {
      const dur = 0.048 + Math.random() * 0.062;
      const gap = 0.055 + Math.random() * 0.085;
      const fStart = basePitchHz * (0.9 + Math.random() * 0.24);
      const fEnd = fStart * (Math.random() < 0.65 ? 1.18 + Math.random() * 0.18 : 0.84);
      const peakGain = clamp((0.028 + Math.random() * 0.018) * gainScale, 0.002, 0.065);

      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(fStart, cursor);
      osc.frequency.exponentialRampToValueAtTime(clamp(fEnd, 1200, 6800), cursor + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(peakGain, cursor + dur * 0.28);
      g.gain.exponentialRampToValueAtTime(0.00015, cursor + dur);

      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        g.disconnect();
        if (panner && i === noteCount - 1) panner.disconnect();
      };
      osc.start(cursor);
      osc.stop(cursor + dur + 0.015);
      cursor += dur + gap;
    }
  }

  private triggerAmbientCampfireCrackle(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.02) return;
    const now = ctx.currentTime;
    const popCount = Math.random() < 0.42 ? 2 : 1;
    let cursor = now + 0.01;
    for (let i = 0; i < popCount; i++) {
      const dur = 0.018 + Math.random() * 0.022;
      const freq = 1850 + Math.random() * 2150;
      const peakGain = clamp((0.032 + Math.random() * 0.026) * gainScale, 0.002, 0.075);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, cursor);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, cursor + dur);

      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(freq * 0.85, cursor);
      bpf.Q.setValueAtTime(2.4, cursor);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(peakGain, cursor + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

      osc.connect(bpf);
      bpf.connect(g);
      g.connect(this.ambientBusGain);
      osc.onended = () => {
        bpf.disconnect();
        g.disconnect();
      };
      osc.start(cursor);
      osc.stop(cursor + dur + 0.008);
      cursor += dur + 0.035 + Math.random() * 0.06;
    }
  }

  private triggerAmbientNightCricket(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.02) return;
    const now = ctx.currentTime;
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.82, now);
      panner.connect(this.ambientBusGain);
    }
    const dest: AudioNode = panner || this.ambientBusGain;

    // Soft woodland cricket stridulation (3 to 4 gentle rapid pulses around 4.1-4.5 kHz)
    const pulses = 3 + Math.floor(Math.random() * 2);
    const carrierHz = 4080 + Math.random() * 440;
    let cursor = now + 0.015;

    for (let i = 0; i < pulses; i++) {
      const dur = 0.026 + Math.random() * 0.012;
      const gap = 0.018 + Math.random() * 0.012;
      const peakGain = clamp((0.012 + Math.random() * 0.007) * gainScale, 0.001, 0.026);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(carrierHz, cursor);
      osc.frequency.linearRampToValueAtTime(carrierHz * 0.97, cursor + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(peakGain, cursor + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        g.disconnect();
        if (panner && i === pulses - 1) panner.disconnect();
      };
      osc.start(cursor);
      osc.stop(cursor + dur + 0.008);
      cursor += dur + gap;
    }
  }

  private triggerAmbientForestOwl(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.02) return;
    const now = ctx.currentTime;
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.68, now);
      panner.connect(this.ambientBusGain);
    }
    const dest: AudioNode = panner || this.ambientBusGain;

    // Gentle distant woodland owl ("hoo... hoo-hoo" around 360-420Hz)
    const baseHz = 365 + Math.random() * 55;
    const notes = [
      { offset: 0.02, dur: 0.36, startHz: baseHz * 1.02, endHz: baseHz * 0.94, gainMul: 0.85 },
      { offset: 0.56, dur: 0.22, startHz: baseHz * 1.05, endHz: baseHz * 0.98, gainMul: 1.0 },
      { offset: 0.86, dur: 0.44, startHz: baseHz * 0.96, endHz: baseHz * 0.86, gainMul: 0.78 },
    ];

    notes.forEach((n, idx) => {
      const t0 = now + n.offset;
      const peakGain = clamp(0.028 * n.gainMul * gainScale, 0.002, 0.048);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(n.endHz, t0 + n.dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + n.dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.00012, t0 + n.dur);

      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        g.disconnect();
        if (panner && idx === notes.length - 1) panner.disconnect();
      };
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    });
  }

  private triggerAmbientSeagull(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.02) return;
    const now = ctx.currentTime;
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(0.28 + Math.random() * 0.56, now);
      panner.connect(this.ambientBusGain);
    }
    const dest: AudioNode = panner || this.ambientBusGain;

    const cries = Math.random() < 0.55 ? 2 : 3;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1820, now);
    filter.Q.setValueAtTime(1.45, now);
    filter.connect(dest);

    let cursor = now + 0.02;
    for (let i = 0; i < cries; i++) {
      const dur = 0.2 + Math.random() * 0.09;
      const gap = 0.14 + Math.random() * 0.11;
      const peakHz = 2050 + Math.random() * 340 - i * 95;
      const endHz = 1360 + Math.random() * 140 - i * 45;
      const peakGain = clamp((0.036 + Math.random() * 0.016) * gainScale, 0.002, 0.075);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(peakHz * 0.86, cursor);
      osc.frequency.exponentialRampToValueAtTime(peakHz, cursor + dur * 0.24);
      osc.frequency.exponentialRampToValueAtTime(endHz, cursor + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(peakGain, cursor + dur * 0.22);
      g.gain.exponentialRampToValueAtTime(0.0002, cursor + dur);

      osc.connect(g);
      g.connect(filter);
      osc.onended = () => {
        g.disconnect();
        if (i === cries - 1) {
          filter.disconnect();
          panner?.disconnect();
        }
      };
      osc.start(cursor);
      osc.stop(cursor + dur + 0.02);
      cursor += dur + gap;
    }
  }

  /**
   * Delicate calm-lake shoreline ripple lap (soft low-mid water kiss on sand/lily pads
   * with an occasional tiny water-droplet plip — never a rushing river).
   */
  private triggerAmbientCalmLakeLap(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.03) return;
    const now = ctx.currentTime;
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.58, now);
      panner.connect(this.ambientBusGain);
    }
    const dest: AudioNode = panner || this.ambientBusGain;

    // 1. Soft slow shoreline lap (low-mid filtered noise envelope, 0.55–0.95s)
    const lapDur = 0.55 + Math.random() * 0.4;
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensurePinkNoiseBuffer(ctx);
    const lapBpf = ctx.createBiquadFilter();
    lapBpf.type = 'bandpass';
    const startHz = 440 + Math.random() * 140;
    lapBpf.frequency.setValueAtTime(startHz, now);
    lapBpf.frequency.exponentialRampToValueAtTime(240 + Math.random() * 60, now + lapDur);
    lapBpf.Q.setValueAtTime(0.95, now);

    const lapGain = ctx.createGain();
    const peakLap = clamp((0.015 + Math.random() * 0.008) * gainScale, 0.001, 0.028);
    lapGain.gain.setValueAtTime(0.0001, now);
    lapGain.gain.linearRampToValueAtTime(peakLap, now + lapDur * 0.34);
    lapGain.gain.exponentialRampToValueAtTime(0.00015, now + lapDur);

    noiseSrc.connect(lapBpf);
    lapBpf.connect(lapGain);
    lapGain.connect(dest);
    noiseSrc.onended = () => {
      lapBpf.disconnect();
      lapGain.disconnect();
      panner?.disconnect();
    };
    noiseSrc.start(now, Math.random() * 1.2, lapDur + 0.04);

    // 2. Occasional subtle still-water bubble / lily-pad droplet plip
    if (Math.random() < 0.45) {
      const plipT = now + lapDur * (0.28 + Math.random() * 0.25);
      const plipDur = 0.042 + Math.random() * 0.018;
      const baseHz = 460 + Math.random() * 190;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz, plipT);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 1.38, plipT + plipDur);

      const pg = ctx.createGain();
      const plipPeak = clamp(0.0085 * gainScale, 0.0008, 0.014);
      pg.gain.setValueAtTime(0.0001, plipT);
      pg.gain.linearRampToValueAtTime(plipPeak, plipT + 0.007);
      pg.gain.exponentialRampToValueAtTime(0.0001, plipT + plipDur);

      osc.connect(pg);
      pg.connect(dest);
      osc.onended = () => {
        pg.disconnect();
      };
      osc.start(plipT);
      osc.stop(plipT + plipDur + 0.01);
    }
  }

  /**
   * Delicate sparkling ornamental-fountain water droplets & tiered-basin splashes
   * (crisp crystalline bubbles + tiny high-frequency water-bead patters, zero waterfall roar).
   */
  private triggerAmbientFountainDroplets(ctx: AudioContext, gainScale: number): void {
    if (!this.ambientBusGain || gainScale <= 0.04) return;
    const now = ctx.currentTime;
    const dropCount = Math.random() < 0.55 ? 2 : 3;

    for (let i = 0; i < dropCount; i++) {
      const t0 = now + i * 0.062 + Math.random() * 0.048;
      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.42, t0);
        panner.connect(this.ambientBusGain);
      }
      const dest: AudioNode = panner || this.ambientBusGain;

      // Tiny sparkling upward water-droplet bubble ("plip / tinkle")
      const dur = 0.026 + Math.random() * 0.022;
      const startHz = 680 + Math.random() * 780;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(startHz * (1.32 + Math.random() * 0.24), t0 + dur);

      const g = ctx.createGain();
      const peak = clamp((0.0075 + Math.random() * 0.0055) * gainScale, 0.0006, 0.015);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        g.disconnect();
        panner?.disconnect();
      };
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
    }

    // Crisp tiny water-bead surface patter on ~55% of 200ms ticks
    if (Math.random() < 0.55) {
      const splashT = now + Math.random() * 0.12;
      const splashDur = 0.035 + Math.random() * 0.028;
      const src = ctx.createBufferSource();
      src.buffer = this.ensurePinkNoiseBuffer(ctx);
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(2450 + Math.random() * 1150, splashT);
      bpf.Q.setValueAtTime(1.65, splashT);

      const sg = ctx.createGain();
      const splashPeak = clamp((0.009 + Math.random() * 0.005) * gainScale, 0.0008, 0.016);
      sg.gain.setValueAtTime(0.0001, splashT);
      sg.gain.linearRampToValueAtTime(splashPeak, splashT + 0.006);
      sg.gain.exponentialRampToValueAtTime(0.0001, splashT + splashDur);

      src.connect(bpf);
      bpf.connect(sg);
      sg.connect(this.ambientBusGain);
      src.onended = () => {
        bpf.disconnect();
        sg.disconnect();
      };
      src.start(splashT, Math.random() * 1.4, splashDur + 0.02);
    }
  }

  /**
   * Steps continuous ocean waves, lake shimmer, Hidden Forest waterfall/breeze/campfire/crickets,
   * gentle drizzle hush, and natural stereo birds cleanly without per-frame allocations
   * (parameter automation throttled to ~15Hz).
   */
  public updateAmbientSoundscape(input: AmbientSoundscapeInput, timeSec: number): void {
    const mix = computeAmbientSoundscapeMix(input);
    if (Math.abs(this.ambientBgmDuckMultiplier - mix.bgmDuckMultiplier) > 0.005) {
      this.ambientBgmDuckMultiplier += (mix.bgmDuckMultiplier - this.ambientBgmDuckMultiplier) * 0.18;
      if (Math.abs(this.ambientBgmDuckMultiplier - mix.bgmDuckMultiplier) <= 0.006) {
        this.ambientBgmDuckMultiplier = mix.bgmDuckMultiplier;
      }
      this.applySessionAudioVolumes();
      if (this.ctx && this.bgmBusGain) {
        this.bgmBusGain.gain.setTargetAtTime(this.effectiveBgmGain, this.ctx.currentTime, 0.08);
      }
    }

    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) {
      this.silenceAmbientBeds();
      return;
    }
    if (!this.userInteracted && !this.ctx) {
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') {
      return;
    }

    const nowMs = performance.now();
    if (nowMs - this.lastAmbientParamUpdateMs < 48) {
      return;
    }
    this.lastAmbientParamUpdateMs = nowMs;

    if (!this.ensureAmbientGraph(ctx)) {
      return;
    }

    const wave = computeAmbientWaveCycleEnvelope(timeSec, mix.oceanFoamCutoffHz);
    const now = ctx.currentTime;
    // Smooth 220ms crossfade time constant pairs seamlessly with 200ms proximity polling
    const ramp = 0.22;

    const surfBase = mix.oceanSurfGain * mix.uiDuckMultiplier;
    this.oceanSwellFilter?.frequency.setTargetAtTime(wave.swellCutoffHz, now, ramp);
    this.oceanSwellGain?.gain.setTargetAtTime(surfBase * 0.26 * wave.swellGain01, now, ramp);

    this.oceanFoamCutoff?.frequency.setTargetAtTime(wave.foamCutoffHz, now, ramp);
    this.oceanFoamGain?.gain.setTargetAtTime(surfBase * 0.14 * wave.foamGain01, now, ramp);

    const isFlowingForestStream = mix.forestStreamGain > 0.05;
    if (isFlowingForestStream) {
      const streamWave = 0.5 + 0.5 * Math.sin(timeSec * 0.95) * Math.cos(timeSec * 0.41);
      this.lakeBandFilter?.frequency.setTargetAtTime(1180 + streamWave * 280, now, ramp);
      this.lakeBandFilter?.Q.setTargetAtTime(0.78, now, ramp);
      this.lakeGainNode?.gain.setTargetAtTime(
        mix.lakeWaterGain * mix.uiDuckMultiplier * 0.044,
        now,
        ramp,
      );
    } else {
      // Calm, glassy still lake (Oasis Lake / Plaza Pond): whisper-quiet deep hush, zero rushing river hiss
      const calmBreath01 = 0.5 + 0.5 * Math.sin(timeSec * 0.42) * Math.cos(timeSec * 0.19);
      this.lakeBandFilter?.frequency.setTargetAtTime(310 + calmBreath01 * 140, now, ramp);
      this.lakeBandFilter?.Q.setTargetAtTime(0.62, now, ramp);
      this.lakeGainNode?.gain.setTargetAtTime(
        mix.lakeWaterGain * mix.uiDuckMultiplier * (0.004 + calmBreath01 * 0.0065),
        now,
        ramp,
      );
    }

    // Central Park Stone Fountain airy sparkling water-jet shimmer (no waterfall bass rumble)
    const ftnBase = mix.fountainWaterGain * mix.uiDuckMultiplier;
    const ftnPulse = 0.9 + 0.1 * Math.sin(timeSec * 1.9) * Math.cos(timeSec * 0.77);
    this.fountainSprayBand?.frequency.setTargetAtTime(2050 + ftnPulse * 280, now, ramp);
    this.fountainGainNode?.gain.setTargetAtTime(ftnBase * 0.0115 * ftnPulse, now, ramp);

    // Hidden Forest Waterfall Cascade & Plunge Pool Rush (organic water surge modulation)
    const wfBase = mix.waterfallGain * mix.uiDuckMultiplier;
    const wfPulse = 0.86 + 0.14 * Math.sin(timeSec * 1.65) * Math.cos(timeSec * 0.72);
    this.waterfallLowFilter?.frequency.setTargetAtTime(280 + wfPulse * 65, now, ramp);
    this.waterfallLowGain?.gain.setTargetAtTime(wfBase * 0.21 * wfPulse, now, ramp);
    this.waterfallSprayCutoff?.frequency.setTargetAtTime(mix.waterfallCutoffHz, now, ramp);
    this.waterfallSprayGain?.gain.setTargetAtTime(wfBase * 0.115 * wfPulse, now, ramp);

    // Pooled Foliage & Canopy Wind Rustle: rising/falling gust swells + pitch glide + crisp leaf whisper
    // (deep calm lulls between gusts so it sounds unmistakably like wind in leaves, never running water)
    const foliageBase = Math.max(mix.forestBreezeGain, mix.foliageRustleGain) * mix.uiDuckMultiplier;
    const gustWaveA = 0.5 + 0.5 * Math.sin(timeSec * 0.41 + 0.6);
    const gustWaveB = 0.5 + 0.5 * Math.sin(timeSec * 0.23 - 0.8);
    const gustEnv = Math.pow(clamp(gustWaveA * 0.62 + gustWaveB * 0.38, 0, 1), 1.75);
    this.forestBreezeBand?.frequency.setTargetAtTime(780 + gustEnv * 720, now, ramp);
    this.forestBreezeGain?.gain.setTargetAtTime(
      foliageBase * (0.005 + gustEnv * 0.032),
      now,
      ramp,
    );
    this.forestLeafRustleBand?.frequency.setTargetAtTime(2600 + gustEnv * 1400, now, ramp);
    this.forestLeafRustleGain?.gain.setTargetAtTime(
      foliageBase * (gustEnv * gustEnv * 0.016),
      now,
      ramp,
    );

    // Hidden Forest & Lodge Campfire Warm Ember Bed (subtle low hearth purr, crackles carry fire character)
    const campBase = mix.campfireGain * mix.uiDuckMultiplier;
    const campFlicker = 0.78 + 0.22 * Math.sin(timeSec * 4.7) * Math.cos(timeSec * 2.1);
    this.campfireBedGain?.gain.setTargetAtTime(campBase * 0.036 * campFlicker, now, ramp);

    this.rainLowPassFilter?.frequency.setTargetAtTime(mix.rainLowPassHz, now, ramp);
    this.rainGainNode?.gain.setTargetAtTime(
      mix.rainBedGain * mix.uiDuckMultiplier * 0.085,
      now,
      ramp,
    );

    // Schedule organic stereo forest songbirds
    if (mix.songbirdRatePerMin > 0.2 && mix.songbirdGain > 0.02) {
      const avgIntervalMs = 60000 / mix.songbirdRatePerMin;
      if (this.nextSongbirdAtMs <= 0) {
        this.nextSongbirdAtMs = nowMs + avgIntervalMs * (0.25 + Math.random() * 0.6);
      } else if (nowMs >= this.nextSongbirdAtMs) {
        this.triggerAmbientSongbird(ctx, mix.songbirdGain * mix.uiDuckMultiplier);
        this.nextSongbirdAtMs = nowMs + avgIntervalMs * (0.55 + Math.random() * 0.9);
      }
    } else {
      this.nextSongbirdAtMs = 0;
    }

    // Schedule lakeside campfire wood-spark crackles
    if (mix.campfireCrackleRatePerMin > 0.5 && mix.campfireGain > 0.04) {
      const avgIntervalMs = 60000 / mix.campfireCrackleRatePerMin;
      if (this.nextCampfireCrackleAtMs <= 0) {
        this.nextCampfireCrackleAtMs = nowMs + avgIntervalMs * (0.25 + Math.random() * 0.55);
      } else if (nowMs >= this.nextCampfireCrackleAtMs) {
        this.triggerAmbientCampfireCrackle(ctx, mix.campfireGain * mix.uiDuckMultiplier);
        this.nextCampfireCrackleAtMs = nowMs + avgIntervalMs * (0.45 + Math.random() * 0.95);
      }
    } else {
      this.nextCampfireCrackleAtMs = 0;
    }

    // Schedule nocturnal forest cricket stridulation chorus
    if (mix.nightCricketGain > 0.05) {
      const cricketIntervalMs = 520 + Math.random() * 680;
      if (this.nextNightCricketAtMs <= 0) {
        this.nextNightCricketAtMs = nowMs + 240;
      } else if (nowMs >= this.nextNightCricketAtMs) {
        this.triggerAmbientNightCricket(ctx, mix.nightCricketGain * mix.uiDuckMultiplier);
        this.nextNightCricketAtMs = nowMs + cricketIntervalMs;
      }
    } else {
      this.nextNightCricketAtMs = 0;
    }

    // Schedule distant nighttime forest owl hoots
    if (mix.owlRatePerMin > 0.15 && mix.owlGain > 0.04) {
      const avgOwlIntervalMs = 60000 / mix.owlRatePerMin;
      if (this.nextOwlAtMs <= 0) {
        this.nextOwlAtMs = nowMs + avgOwlIntervalMs * (0.3 + Math.random() * 0.5);
      } else if (nowMs >= this.nextOwlAtMs) {
        this.triggerAmbientForestOwl(ctx, mix.owlGain * mix.uiDuckMultiplier);
        this.nextOwlAtMs = nowMs + avgOwlIntervalMs * (0.65 + Math.random() * 0.75);
      }
    } else {
      this.nextOwlAtMs = 0;
    }

    // Schedule sparse coastal seagulls
    if (mix.seagullRatePerMin > 0.15 && mix.seagullGain > 0.02) {
      const avgIntervalMs = 60000 / mix.seagullRatePerMin;
      if (this.nextSeagullAtMs <= 0) {
        this.nextSeagullAtMs = nowMs + avgIntervalMs * (0.3 + Math.random() * 0.65);
      } else if (nowMs >= this.nextSeagullAtMs) {
        this.triggerAmbientSeagull(ctx, mix.seagullGain * mix.uiDuckMultiplier);
        this.nextSeagullAtMs = nowMs + avgIntervalMs * (0.6 + Math.random() * 0.8);
      }
    } else {
      this.nextSeagullAtMs = 0;
    }

    // Schedule delicate calm-lake shoreline water laps (still Oasis Lake / Pond only)
    if (!isFlowingForestStream && mix.lakeWaterGain > 0.12) {
      if (this.nextLakeLapAtMs <= 0) {
        this.nextLakeLapAtMs = nowMs + 1400 + Math.random() * 1800;
      } else if (nowMs >= this.nextLakeLapAtMs) {
        this.triggerAmbientCalmLakeLap(ctx, mix.lakeWaterGain * mix.uiDuckMultiplier);
        this.nextLakeLapAtMs = nowMs + 2800 + Math.random() * 3000;
      }
    } else {
      this.nextLakeLapAtMs = 0;
    }

    // Schedule light sparkling droplets for Central Park Stone Fountain (driven cleanly on 200ms ticks)
    if (ftnBase > 0.05) {
      this.triggerAmbientFountainDroplets(ctx, ftnBase);
    }
  }

  /**
   * Footstep audio disabled by design to prevent unwanted foley and main-thread Web Audio overhead.
   */
  public playSurfaceFootstep(
    _surface: FootstepSurfaceType,
    _speedNorm = 0.65,
    _stepParity = 0,
  ): void {
    // Intentionally disabled
  }

  public disposeAmbientSoundscape(): void {
    if (this.ambientBrownSource) {
      try {
        this.ambientBrownSource.stop();
        this.ambientBrownSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.ambientBrownSource = null;
    }
    if (this.ambientPinkSource) {
      try {
        this.ambientPinkSource.stop();
        this.ambientPinkSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.ambientPinkSource = null;
    }
    this.oceanSwellFilter?.disconnect();
    this.oceanSwellGain?.disconnect();
    this.oceanFoamBand?.disconnect();
    this.oceanFoamCutoff?.disconnect();
    this.oceanFoamGain?.disconnect();
    this.lakeBandFilter?.disconnect();
    this.lakeGainNode?.disconnect();
    this.fountainLowFilter?.disconnect();
    this.fountainSprayBand?.disconnect();
    this.fountainSprayCutoff?.disconnect();
    this.fountainGainNode?.disconnect();
    this.waterfallLowFilter?.disconnect();
    this.waterfallLowGain?.disconnect();
    this.waterfallSprayBand?.disconnect();
    this.waterfallSprayCutoff?.disconnect();
    this.waterfallSprayGain?.disconnect();
    this.forestBreezeHighpass?.disconnect();
    this.forestBreezeBand?.disconnect();
    this.forestBreezeGain?.disconnect();
    this.forestLeafRustleHighpass?.disconnect();
    this.forestLeafRustleBand?.disconnect();
    this.forestLeafRustleGain?.disconnect();
    this.campfireBedFilter?.disconnect();
    this.campfireBedGain?.disconnect();
    this.rainLowPassFilter?.disconnect();
    this.rainGainNode?.disconnect();
    this.ambientBusGain?.disconnect();

    this.oceanSwellFilter = null;
    this.oceanSwellGain = null;
    this.oceanFoamBand = null;
    this.oceanFoamCutoff = null;
    this.oceanFoamGain = null;
    this.lakeBandFilter = null;
    this.lakeGainNode = null;
    this.fountainLowFilter = null;
    this.fountainSprayBand = null;
    this.fountainSprayCutoff = null;
    this.fountainGainNode = null;
    this.waterfallLowFilter = null;
    this.waterfallLowGain = null;
    this.waterfallSprayBand = null;
    this.waterfallSprayCutoff = null;
    this.waterfallSprayGain = null;
    this.forestBreezeHighpass = null;
    this.forestBreezeBand = null;
    this.forestBreezeGain = null;
    this.forestLeafRustleHighpass = null;
    this.forestLeafRustleBand = null;
    this.forestLeafRustleGain = null;
    this.campfireBedFilter = null;
    this.campfireBedGain = null;
    this.rainLowPassFilter = null;
    this.rainGainNode = null;
    this.ambientBusGain = null;
    this.ambientGraphReady = false;
    this.nextSongbirdAtMs = 0;
    this.nextSeagullAtMs = 0;
    this.nextCampfireCrackleAtMs = 0;
    this.nextNightCricketAtMs = 0;
    this.nextOwlAtMs = 0;
    this.disposeVehicleLoops();
  }

  public disposeVehicleLoops(): void {
    const stopAndDisconnect = (node: OscillatorNode | AudioBufferSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore if already stopped
      }
    };
    stopAndDisconnect(this.vehiclePinkSource);
    stopAndDisconnect(this.vehicleBrownSource);
    stopAndDisconnect(this.eScooterMotorOsc1);
    stopAndDisconnect(this.eScooterMotorOsc2);
    stopAndDisconnect(this.eScooterInverterOsc);
    stopAndDisconnect(this.tramTractionOsc1);
    stopAndDisconnect(this.tramTractionOsc2);
    stopAndDisconnect(this.tramInverterOsc);

    this.eScooterMotorLpf?.disconnect();
    this.eScooterMotorGain?.disconnect();
    this.eScooterInverterGain?.disconnect();
    this.eScooterTireBpf?.disconnect();
    this.eScooterTireGain?.disconnect();
    this.pushScooterRumbleLpf?.disconnect();
    this.pushScooterRumbleGain?.disconnect();
    this.pushScooterWhirBpf?.disconnect();
    this.pushScooterWhirGain?.disconnect();
    this.tramTractionLpf?.disconnect();
    this.tramTractionGain?.disconnect();
    this.tramInverterGain?.disconnect();
    this.tramRailLpf?.disconnect();
    this.tramRailBpf?.disconnect();
    this.tramRailGain?.disconnect();
    this.tramBrakeBpf?.disconnect();
    this.tramBrakeGain?.disconnect();
    this.vehicleBusGain?.disconnect();

    this.vehiclePinkSource = null;
    this.vehicleBrownSource = null;
    this.eScooterMotorOsc1 = null;
    this.eScooterMotorOsc2 = null;
    this.eScooterMotorLpf = null;
    this.eScooterMotorGain = null;
    this.eScooterInverterOsc = null;
    this.eScooterInverterGain = null;
    this.eScooterTireBpf = null;
    this.eScooterTireGain = null;
    this.pushScooterRumbleLpf = null;
    this.pushScooterRumbleGain = null;
    this.pushScooterWhirBpf = null;
    this.pushScooterWhirGain = null;
    this.tramTractionOsc1 = null;
    this.tramTractionOsc2 = null;
    this.tramTractionLpf = null;
    this.tramTractionGain = null;
    this.tramInverterOsc = null;
    this.tramInverterGain = null;
    this.tramRailLpf = null;
    this.tramRailBpf = null;
    this.tramRailGain = null;
    this.tramBrakeBpf = null;
    this.tramBrakeGain = null;
    this.vehicleBusGain = null;
    this.vehicleGraphReady = false;
  }

  // ============================================================================
  // URBAN VEHICLE SYNTHESIS ENGINE (E-SCOOTER MATIC, PUSH SCOOTER, CITY TRAM)
  // ============================================================================

  private syncVehicleBusGain(): void {
    if (this.ctx && this.vehicleBusGain) {
      this.vehicleBusGain.gain.setTargetAtTime(
        this.effectiveVehicleBusGain,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  private silenceVehicleSynthLoops(): void {
    if (!this.ctx || !this.vehicleGraphReady) return;
    const now = this.ctx.currentTime;
    this.eScooterMotorGain?.gain.setTargetAtTime(0, now, 0.05);
    this.eScooterInverterGain?.gain.setTargetAtTime(0, now, 0.05);
    this.eScooterTireGain?.gain.setTargetAtTime(0, now, 0.05);
    this.pushScooterRumbleGain?.gain.setTargetAtTime(0, now, 0.05);
    this.pushScooterWhirGain?.gain.setTargetAtTime(0, now, 0.05);
    this.tramTractionGain?.gain.setTargetAtTime(0, now, 0.06);
    this.tramInverterGain?.gain.setTargetAtTime(0, now, 0.06);
    this.tramRailGain?.gain.setTargetAtTime(0, now, 0.06);
    this.tramBrakeGain?.gain.setTargetAtTime(0, now, 0.06);
  }

  private ensureVehicleGraph(ctx: AudioContext): boolean {
    if (this.vehicleGraphReady) return true;
    if (
      typeof ctx.createOscillator !== 'function' ||
      typeof ctx.createBufferSource !== 'function' ||
      typeof ctx.createBiquadFilter !== 'function' ||
      typeof ctx.createGain !== 'function'
    ) {
      return false;
    }

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(this.effectiveVehicleBusGain, now);
    bus.connect(ctx.destination);
    this.vehicleBusGain = bus;

    const pinkBuf = this.createSeamlessStereoNoiseBuffer(ctx, 'pink', 4.0);
    const brownBuf = this.createSeamlessStereoNoiseBuffer(ctx, 'brown', 4.0);

    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = pinkBuf;
    pinkSrc.loop = true;

    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = brownBuf;
    brownSrc.loop = true;

    // 1. Electric Scooter Bike (Silky Brushless EV Hub Motor + Mellow Inverter Whisper + Soft Tire Roll)
    const eMotorOsc1 = ctx.createOscillator();
    eMotorOsc1.type = 'sine';
    eMotorOsc1.frequency.setValueAtTime(74, now);

    const eMotorOsc2 = ctx.createOscillator();
    eMotorOsc2.type = 'sine';
    eMotorOsc2.frequency.setValueAtTime(148, now);

    const eMotorOsc2Gain = ctx.createGain();
    eMotorOsc2Gain.gain.setValueAtTime(0.15, now);

    const eMotorLpf = ctx.createBiquadFilter();
    eMotorLpf.type = 'lowpass';
    eMotorLpf.frequency.setValueAtTime(320, now);
    eMotorLpf.Q.setValueAtTime(0.65, now);

    const eMotorGain = ctx.createGain();
    eMotorGain.gain.setValueAtTime(0, now);

    eMotorOsc1.connect(eMotorLpf);
    eMotorOsc2.connect(eMotorOsc2Gain);
    eMotorOsc2Gain.connect(eMotorLpf);
    eMotorLpf.connect(eMotorGain);
    eMotorGain.connect(bus);

    const eInvOsc = ctx.createOscillator();
    eInvOsc.type = 'sine';
    eInvOsc.frequency.setValueAtTime(310, now);

    const eInvGain = ctx.createGain();
    eInvGain.gain.setValueAtTime(0, now);
    eInvOsc.connect(eInvGain);
    eInvGain.connect(bus);

    const eTireBpf = ctx.createBiquadFilter();
    eTireBpf.type = 'bandpass';
    eTireBpf.frequency.setValueAtTime(260, now);
    eTireBpf.Q.setValueAtTime(0.7, now);

    const eTireGain = ctx.createGain();
    eTireGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(eTireBpf);
    eTireBpf.connect(eTireGain);
    eTireGain.connect(bus);

    // 2. Push Kick Scooter (Polyurethane Wheel Rolling Rumble + Bearing Whirr — zero electric whine)
    const pRumbleLpf = ctx.createBiquadFilter();
    pRumbleLpf.type = 'lowpass';
    pRumbleLpf.frequency.setValueAtTime(240, now);
    pRumbleLpf.Q.setValueAtTime(0.8, now);

    const pRumbleGain = ctx.createGain();
    pRumbleGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(pRumbleLpf);
    pRumbleLpf.connect(pRumbleGain);
    pRumbleGain.connect(bus);

    const pWhirBpf = ctx.createBiquadFilter();
    pWhirBpf.type = 'bandpass';
    pWhirBpf.frequency.setValueAtTime(720, now);
    pWhirBpf.Q.setValueAtTime(1.5, now);

    const pWhirGain = ctx.createGain();
    pWhirGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(pWhirBpf);
    pWhirBpf.connect(pWhirGain);
    pWhirGain.connect(bus);

    // 3. City Tram (Smooth Trackless Asphalt EV Traction Motor + Gentle Inverter + Soft Rubber Tire Roll + Soft Air Stop)
    const tMotorOsc1 = ctx.createOscillator();
    tMotorOsc1.type = 'sine';
    tMotorOsc1.frequency.setValueAtTime(58, now);

    const tMotorOsc2 = ctx.createOscillator();
    tMotorOsc2.type = 'sine';
    tMotorOsc2.frequency.setValueAtTime(116, now);

    const tMotorOsc2Gain = ctx.createGain();
    tMotorOsc2Gain.gain.setValueAtTime(0.16, now);

    const tMotorLpf = ctx.createBiquadFilter();
    tMotorLpf.type = 'lowpass';
    tMotorLpf.frequency.setValueAtTime(260, now);
    tMotorLpf.Q.setValueAtTime(0.65, now);

    const tMotorGain = ctx.createGain();
    tMotorGain.gain.setValueAtTime(0, now);

    tMotorOsc1.connect(tMotorLpf);
    tMotorOsc2.connect(tMotorOsc2Gain);
    tMotorOsc2Gain.connect(tMotorLpf);
    tMotorLpf.connect(tMotorGain);
    tMotorGain.connect(bus);

    const tInvOsc = ctx.createOscillator();
    tInvOsc.type = 'sine';
    tInvOsc.frequency.setValueAtTime(180, now);

    const tInvGain = ctx.createGain();
    tInvGain.gain.setValueAtTime(0, now);
    tInvOsc.connect(tInvGain);
    tInvGain.connect(bus);

    // Smooth rubber-tire-on-asphalt rolling cushion (replaces harsh steel-rail grinding)
    const tRailLpf = ctx.createBiquadFilter();
    tRailLpf.type = 'lowpass';
    tRailLpf.frequency.setValueAtTime(140, now);
    tRailLpf.Q.setValueAtTime(0.58, now);

    const tAsphaltLowTrim = ctx.createGain();
    tAsphaltLowTrim.gain.setValueAtTime(0.52, now);

    const tRailBpf = ctx.createBiquadFilter();
    tRailBpf.type = 'bandpass';
    tRailBpf.frequency.setValueAtTime(210, now);
    tRailBpf.Q.setValueAtTime(0.55, now);

    const tAsphaltTexTrim = ctx.createGain();
    tAsphaltTexTrim.gain.setValueAtTime(0.18, now);

    const tRailGain = ctx.createGain();
    tRailGain.gain.setValueAtTime(0, now);
    brownSrc.connect(tRailLpf);
    tRailLpf.connect(tAsphaltLowTrim);
    tAsphaltLowTrim.connect(tRailGain);
    pinkSrc.connect(tRailBpf);
    tRailBpf.connect(tAsphaltTexTrim);
    tAsphaltTexTrim.connect(tRailGain);
    tRailGain.connect(bus);

    const tBrakeBpf = ctx.createBiquadFilter();
    tBrakeBpf.type = 'bandpass';
    tBrakeBpf.frequency.setValueAtTime(680, now);
    tBrakeBpf.Q.setValueAtTime(0.78, now);

    const tBrakeSoftTrim = ctx.createGain();
    tBrakeSoftTrim.gain.setValueAtTime(0.45, now);

    const tBrakeGain = ctx.createGain();
    tBrakeGain.gain.setValueAtTime(0, now);
    pinkSrc.connect(tBrakeBpf);
    tBrakeBpf.connect(tBrakeSoftTrim);
    tBrakeSoftTrim.connect(tBrakeGain);
    tBrakeGain.connect(bus);

    pinkSrc.start(now);
    brownSrc.start(now);
    eMotorOsc1.start(now);
    eMotorOsc2.start(now);
    eInvOsc.start(now);
    tMotorOsc1.start(now);
    tMotorOsc2.start(now);
    tInvOsc.start(now);

    this.vehiclePinkSource = pinkSrc;
    this.vehicleBrownSource = brownSrc;
    this.eScooterMotorOsc1 = eMotorOsc1;
    this.eScooterMotorOsc2 = eMotorOsc2;
    this.eScooterMotorLpf = eMotorLpf;
    this.eScooterMotorGain = eMotorGain;
    this.eScooterInverterOsc = eInvOsc;
    this.eScooterInverterGain = eInvGain;
    this.eScooterTireBpf = eTireBpf;
    this.eScooterTireGain = eTireGain;
    this.pushScooterRumbleLpf = pRumbleLpf;
    this.pushScooterRumbleGain = pRumbleGain;
    this.pushScooterWhirBpf = pWhirBpf;
    this.pushScooterWhirGain = pWhirGain;
    this.tramTractionOsc1 = tMotorOsc1;
    this.tramTractionOsc2 = tMotorOsc2;
    this.tramTractionLpf = tMotorLpf;
    this.tramTractionGain = tMotorGain;
    this.tramInverterOsc = tInvOsc;
    this.tramInverterGain = tInvGain;
    this.tramRailLpf = tRailLpf;
    this.tramRailBpf = tRailBpf;
    this.tramRailGain = tRailGain;
    this.tramBrakeBpf = tBrakeBpf;
    this.tramBrakeGain = tBrakeGain;
    this.vehicleGraphReady = true;
    return true;
  }

  /**
   * Smooth brushless EV hub motor + gentle e-matic inverter + rubber tire roll
   * for `electric_scooter_bike`.
   */
  public updateElectricScooterLoop(
    speedMps: number,
    isThrottleActive: boolean,
    isBraking: boolean,
    isActive = true,
  ): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0 || !isActive) {
      if (this.ctx && this.vehicleGraphReady) {
        const now = this.ctx.currentTime;
        this.eScooterMotorGain?.gain.setTargetAtTime(0, now, 0.05);
        this.eScooterInverterGain?.gain.setTargetAtTime(0, now, 0.05);
        this.eScooterTireGain?.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }
    if (!this.userInteracted && !this.ctx) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastEScooterParamMs < 28) return;
    this.lastEScooterParamMs = nowMs;

    if (!this.ensureVehicleGraph(ctx)) return;

    const p = computeElectricScooterAudioParams(speedMps, isThrottleActive, isBraking);
    const now = ctx.currentTime;
    const ramp = 0.11;

    this.eScooterMotorOsc1?.frequency.setTargetAtTime(p.motorFreqHz, now, ramp);
    this.eScooterMotorOsc2?.frequency.setTargetAtTime(p.motorFreqHz * 2, now, ramp);
    this.eScooterMotorLpf?.frequency.setTargetAtTime(260 + p.speedNorm * 240, now, ramp);
    this.eScooterMotorGain?.gain.setTargetAtTime(p.motorGain, now, ramp);

    this.eScooterInverterOsc?.frequency.setTargetAtTime(p.inverterFreqHz, now, ramp);
    this.eScooterInverterGain?.gain.setTargetAtTime(p.inverterGain, now, ramp);

    this.eScooterTireBpf?.frequency.setTargetAtTime(p.tireCutoffHz, now, ramp);
    this.eScooterTireGain?.gain.setTargetAtTime(p.tireGain, now, ramp);
  }

  /**
   * Subtle futuristic two-tone EV scooter startup chime on mount.
   */
  public playElectricScooterMountChime(): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes = [698.46, 880.0]; // F5 -> A5
    notes.forEach((hz, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.065, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.14);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  /**
   * Clean polyurethane wheel-on-pavement rolling rumble & bearing whirr
   * for `push_kick_scooter` (no electric motor whine).
   */
  public updatePushScooterLoop(speedMps: number, isActive = true): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0 || !isActive) {
      if (this.ctx && this.vehicleGraphReady) {
        const now = this.ctx.currentTime;
        this.pushScooterRumbleGain?.gain.setTargetAtTime(0, now, 0.05);
        this.pushScooterWhirGain?.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }
    if (!this.userInteracted && !this.ctx) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastPushScooterParamMs < 28) return;
    this.lastPushScooterParamMs = nowMs;

    if (!this.ensureVehicleGraph(ctx)) return;

    const p = computePushScooterAudioParams(speedMps);
    const now = ctx.currentTime;
    const ramp = 0.06;

    this.pushScooterRumbleLpf?.frequency.setTargetAtTime(p.rumbleCutoffHz, now, ramp);
    this.pushScooterRumbleGain?.gain.setTargetAtTime(p.rumbleGain, now, ramp);
    this.pushScooterWhirBpf?.frequency.setTargetAtTime(p.wheelWhirHz, now, ramp);
    this.pushScooterWhirGain?.gain.setTargetAtTime(p.wheelWhirGain, now, ramp);
  }

  /**
   * Friendly aluminum handlebar bell ding when mounting the push scooter.
   */
  public playPushScooterMountBell(): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const freqs = [1975.5, 3951.0];
    freqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.025, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0004, now + (idx === 0 ? 0.28 : 0.16));
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  /**
   * Realistic sneaker-on-asphalt kick stroke (heel plant + sole push scrape) for push scooter.
   */
  public playPushScooterKickStroke(speedNorm = 0.4): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    if (this.isThrottled('push-scooter-kick-stroke', 140)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const scale = clamp(0.65 + speedNorm * 0.35, 0.5, 1.0);
    const jitter = 0.94 + Math.random() * 0.12;

    // 1. Soft sneaker sole heel tap
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(148 * jitter, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(56, now + 0.055);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.09 * scale, now + 0.005);
    thumpGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.065);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(out);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.075);

    // 2. Crisp asphalt push brush
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensurePinkNoiseBuffer(ctx);
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(980 * jitter, now + 0.01);
    bpf.frequency.exponentialRampToValueAtTime(460, now + 0.11);
    bpf.Q.setValueAtTime(1.5, now + 0.01);

    const brushGain = ctx.createGain();
    brushGain.gain.setValueAtTime(0.0001, now + 0.01);
    brushGain.gain.linearRampToValueAtTime(0.085 * scale, now + 0.028);
    brushGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);

    noiseSrc.connect(bpf);
    bpf.connect(brushGain);
    brushGain.connect(out);
    noiseSrc.start(now + 0.01, Math.random() * 0.4, 0.13);
  }

  /**
   * Soft hollow deck step-on thock when raising pushing foot onto the rear scooter deck to coast.
   */
  public playPushScooterDeckStep(): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    if (this.isThrottled('push-scooter-deck-step', 160)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const deckOsc = ctx.createOscillator();
    const deckGain = ctx.createGain();
    deckOsc.type = 'triangle';
    deckOsc.frequency.setValueAtTime(188, now);
    deckOsc.frequency.exponentialRampToValueAtTime(78, now + 0.065);
    deckGain.gain.setValueAtTime(0.0001, now);
    deckGain.gain.linearRampToValueAtTime(0.085, now + 0.004);
    deckGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.075);
    deckOsc.connect(deckGain);
    deckGain.connect(out);
    deckOsc.start(now);
    deckOsc.stop(now + 0.085);
  }

  /**
   * Subtle pavement seam tick when push scooter wheels roll over sidewalk joints.
   */
  public playPushScooterSeamTick(speedNorm = 0.5): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    if (this.isThrottled('push-scooter-seam', 110)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 + speedNorm * 140, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.022);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022 + speedNorm * 0.018, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.026);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /**
   * Electric City Streetcar / Tram continuous traction motor, inverter hum,
   * steel-rail bogie rumble, and smooth braking air hiss (supports cabin & spatial exterior mix).
   */
  public updateTramMovementLoop(
    speedMps: number,
    isAboard: boolean,
    isBraking: boolean,
    spatialGain = 1.0,
    isActive = true,
  ): void {
    if (
      this._muted ||
      this._sfxVolume <= 0 ||
      this._masterVolume <= 0 ||
      !isActive ||
      (!isAboard && spatialGain <= 0.015)
    ) {
      if (this.ctx && this.vehicleGraphReady) {
        const now = this.ctx.currentTime;
        this.tramTractionGain?.gain.setTargetAtTime(0, now, 0.06);
        this.tramInverterGain?.gain.setTargetAtTime(0, now, 0.06);
        this.tramRailGain?.gain.setTargetAtTime(0, now, 0.06);
        this.tramBrakeGain?.gain.setTargetAtTime(0, now, 0.06);
      }
      return;
    }
    if (!this.userInteracted && !this.ctx) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastTramParamMs < 32) return;
    this.lastTramParamMs = nowMs;

    if (!this.ensureVehicleGraph(ctx)) return;

    const p = computeCityTramAudioParams(speedMps, isAboard, isBraking, spatialGain);
    const now = ctx.currentTime;
    const ramp = 0.12;

    this.tramTractionOsc1?.frequency.setTargetAtTime(p.tractionFreqHz, now, ramp);
    this.tramTractionOsc2?.frequency.setTargetAtTime(p.tractionFreqHz * 2, now, ramp);
    this.tramTractionLpf?.frequency.setTargetAtTime(220 + p.speedNorm * 190, now, ramp);
    this.tramTractionGain?.gain.setTargetAtTime(p.tractionGain, now, ramp);

    this.tramInverterOsc?.frequency.setTargetAtTime(p.inverterFreqHz, now, ramp);
    this.tramInverterGain?.gain.setTargetAtTime(p.inverterGain, now, ramp);

    this.tramRailLpf?.frequency.setTargetAtTime(p.railRumbleCutoffHz, now, ramp);
    this.tramRailBpf?.frequency.setTargetAtTime(p.railBandHz, now, ramp);
    this.tramRailGain?.gain.setTargetAtTime(p.railRumbleGain, now, ramp);

    this.tramBrakeGain?.gain.setTargetAtTime(p.brakeGain, now, ramp);
  }

  /**
   * Classic brass streetcar / tram bell ("TING-TING!") on boarding & station departure.
   */
  public playTramBell(rings = 2, spatialGain = 1.0): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    const atten = clamp(spatialGain, 0, 1);
    if (atten <= 0.02) return;
    if (this.isThrottled('city-tram-bell', 350)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const strikeCount = clamp(Math.round(rings), 1, 3);
    const harmonics = [
      { ratio: 1.0, weight: 1.0, decay: 0.42 },
      { ratio: 2.18, weight: 0.42, decay: 0.28 },
      { ratio: 3.34, weight: 0.18, decay: 0.18 },
    ];
    const baseHz = 1046.5; // C6 warm bronze gong

    for (let s = 0; s < strikeCount; s++) {
      const t0 = now + s * 0.135;
      for (const h of harmonics) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseHz * h.ratio, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.095 * h.weight * atten, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0004, t0 + h.decay);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + h.decay + 0.02);
      }
    }
  }

  /**
   * Subtle muted rubber-tire asphalt seam cushion (kept soft with zero metallic railway clack).
   */
  public playTramRailClack(speedNorm = 0.7, spatialGain = 1.0): void {
    if (this._muted || this._sfxVolume <= 0 || this._masterVolume <= 0) return;
    const atten = clamp(spatialGain, 0, 1);
    if (atten <= 0.04) return;
    if (this.isThrottled('city-tram-rail-clack', 260)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const s = clamp(speedNorm, 0.15, 1.0);

    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(84, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.06);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.022 * s * atten, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.075);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(out);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.085);
  }
}

export function computeExplosionDucking(
  nowMs: number,
  recentTimestampsMs: number[],
  rand01 = 0.5,
): {
  duckingGain: number;
  playbackRate: number;
  updatedTimestampsMs: number[];
} {
  const filtered = recentTimestampsMs.filter((t) => nowMs - t < 350);
  const count = filtered.length;
  const updatedTimestampsMs = [...filtered, nowMs];
  const duckingGain = count === 0 ? 1.0 : count === 1 ? 0.85 : count === 2 ? 0.72 : 0.6;
  const jitter = 0.08 + Math.min(count * 0.03, 0.12);
  const playbackRate = 1.0 + (rand01 * 2 - 1) * jitter;
  return { duckingGain, playbackRate, updatedTimestampsMs };
}

/**
 * Computes 3D spatial distance attenuation gain (0.0 to 1.0) between the player listener
 * and a sound source on the map.
 * - Within `refDistance`: returns `1.0`
 * - At or beyond `maxDistance`: returns `0.0` (completely culled)
 * - Between `refDistance` and `maxDistance`: smooth quadratic roll-off `(1 - t)^2`
 */
export function computeSpatialAudioGain(
  listenerX: number,
  listenerZ: number,
  sourceX: number,
  sourceZ: number,
  maxDistance = 22,
  refDistance = 4.5,
): number {
  const dist = Math.hypot(sourceX - listenerX, sourceZ - listenerZ);
  if (dist >= maxDistance) return 0;
  if (dist <= refDistance) return 1;
  const span = Math.max(0.001, maxDistance - refDistance);
  const t = clamp((dist - refDistance) / span, 0, 1);
  return (1 - t) * (1 - t);
}

/**
 * Checks whether the player listener is currently inside the fortified perimeter of a team's base.
 */
export function isListenerInsideBasePerimeter(
  listenerX: number,
  listenerZ: number,
  baseHqX: number,
  baseHqZ: number,
  halfWidthX = 38.5,
  halfDepthZ = 24.5,
): boolean {
  return (
    Math.abs(listenerX - baseHqX) <= halfWidthX &&
    Math.abs(listenerZ - baseHqZ) <= halfDepthZ
  );
}

/**
 * Computes spatial audio gain specifically for Build Box / Stacking Pad / Base Crate events.
 * Strictly returns `0` when the player is outside that base's perimeter so build-box noises
 * NEVER leak outside the base!
 */
export function computeBuildBoxAudioGain(
  listenerX: number,
  listenerZ: number,
  padX: number,
  padZ: number,
  baseHqX: number,
  baseHqZ: number,
  isPlayerAction = false,
): number {
  if (!isListenerInsideBasePerimeter(listenerX, listenerZ, baseHqX, baseHqZ)) {
    return 0;
  }
  const distGain = computeSpatialAudioGain(
    listenerX,
    listenerZ,
    padX,
    padZ,
    isPlayerAction ? 22 : 16,
    isPlayerAction ? 5.5 : 3.5,
  );
  return isPlayerAction ? distGain : distGain * 0.45;
}

export interface ElectricScooterAudioParams {
  speedNorm: number;
  motorFreqHz: number;
  inverterFreqHz: number;
  tireCutoffHz: number;
  motorGain: number;
  inverterGain: number;
  tireGain: number;
}

export function computeElectricScooterAudioParams(
  speedMps: number,
  isThrottleActive: boolean,
  isBraking: boolean,
): ElectricScooterAudioParams {
  const absSpeed = Math.abs(speedMps);
  const speedNorm = clamp(absSpeed / 12.5, 0, 1);
  const motorFreqHz = 74 + speedNorm * 112 + (isThrottleActive ? 6 : 0);
  const inverterFreqHz = 310 + speedNorm * 320;
  const tireCutoffHz = 220 + speedNorm * 320;
  const motorGain =
    absSpeed > 0.12
      ? 0.016 + speedNorm * 0.044 + (isThrottleActive ? 0.008 : 0)
      : isThrottleActive
        ? 0.007
        : 0;
  const inverterGain =
    absSpeed > 0.18
      ? 0.004 + speedNorm * 0.011 + (isBraking && absSpeed > 1.1 ? 0.008 : 0)
      : 0;
  const tireGain = absSpeed > 0.2 ? 0.006 + speedNorm * 0.032 : 0;
  return {
    speedNorm,
    motorFreqHz,
    inverterFreqHz,
    tireCutoffHz,
    motorGain,
    inverterGain,
    tireGain,
  };
}

export interface PushScooterAudioParams {
  speedNorm: number;
  rumbleCutoffHz: number;
  wheelWhirHz: number;
  rumbleGain: number;
  wheelWhirGain: number;
}

export function computePushScooterAudioParams(speedMps: number): PushScooterAudioParams {
  const absSpeed = Math.abs(speedMps);
  const speedNorm = clamp(absSpeed / 8.5, 0, 1);
  return {
    speedNorm,
    rumbleCutoffHz: 210 + speedNorm * 340,
    wheelWhirHz: 620 + speedNorm * 760,
    rumbleGain: absSpeed > 0.14 ? 0.014 + speedNorm * 0.072 : 0,
    wheelWhirGain: absSpeed > 0.25 ? 0.007 + speedNorm * 0.048 : 0,
  };
}

export interface CityTramAudioParams {
  speedNorm: number;
  attenuation: number;
  tractionFreqHz: number;
  inverterFreqHz: number;
  railRumbleCutoffHz: number;
  railBandHz: number;
  tractionGain: number;
  inverterGain: number;
  railRumbleGain: number;
  brakeGain: number;
}

export function computeCityTramAudioParams(
  speedMps: number,
  isAboard: boolean,
  isBraking: boolean,
  spatialGain = 1.0,
): CityTramAudioParams {
  const absSpeed = Math.abs(speedMps);
  const speedNorm = clamp(absSpeed / 8.2, 0, 1);
  const attenuation = clamp(isAboard ? 1.0 : spatialGain, 0, 1);
  return {
    speedNorm,
    attenuation,
    tractionFreqHz: 58 + speedNorm * 76,
    inverterFreqHz: 180 + speedNorm * 165,
    railRumbleCutoffHz: 110 + speedNorm * 150,
    railBandHz: 190 + speedNorm * 170,
    tractionGain: attenuation * (absSpeed > 0.12 ? 0.015 + speedNorm * 0.048 : isAboard ? 0.008 : 0),
    inverterGain: attenuation * (absSpeed > 0.2 ? 0.006 + speedNorm * 0.018 : 0),
    railRumbleGain: attenuation * (absSpeed > 0.15 ? 0.014 + speedNorm * 0.072 : 0),
    brakeGain:
      attenuation * (isBraking && absSpeed > 0.35 ? clamp(0.012 + speedNorm * 0.022, 0, 0.034) : 0),
  };
}

export const soundEngine = new SoundEngine();


