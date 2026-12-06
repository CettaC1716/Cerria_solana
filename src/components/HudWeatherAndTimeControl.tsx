import { useEffect, useRef, useState } from 'react';
import { Music, RefreshCw, Sun, Volume1, Volume2, VolumeX } from 'lucide-react';
import {
  CITY_LIGHTS_SCALE_BOUNDS,
  TIME_PHASE_LABELS,
  WEATHER_PRESETS,
  type LightingPresetKey,
  type RainIntensityTier,
  type WeatherConditionKey,
} from '../game/cerriaRules';
import { clampAudioVolumePct } from '../game/cerriaRealEstateKioskRules';
import { formatClock24h, type VisualLightingOverride } from '../game/cerriaWeatherSystem';
import { soundEngine } from '../game/audio';

export interface HudWeatherAudioControls {
  isMusicMuted: boolean;
  isSfxMuted: boolean;
  musicVolumePct: number;
  sfxVolumePct: number;
  onToggleMusicMute: () => void;
  onToggleSfxMute: () => void;
  onChangeMusicVolumePct: (nextPct: number) => void;
  onChangeSfxVolumePct: (nextPct: number) => void;
}

export interface HudWeatherAndTimeControlProps {
  contextId: 'city' | 'warzone' | 'city_view';
  popoverPlacement?: 'top' | 'bottom';
  popoverAlign?: 'left' | 'right';
  lightingPreset: LightingPresetKey;
  visualLightingOverride?: VisualLightingOverride;
  timeOfDayHours: number;
  weatherCondition: WeatherConditionKey;
  rainIntensityTier: RainIntensityTier;
  autoCycleEnabled: boolean;
  isSoloTutorial?: boolean;
  cityLightsScale: number;
  onSelectTimePhase: (phase: LightingPresetKey) => void;
  onSelectVisualLighting?: (mode: VisualLightingOverride) => void;
  onCycleTimePhase: () => void;
  onChangeTimeOfDayHours: (hours: number) => void;
  onSelectWeatherCondition: (condition: WeatherConditionKey) => void;
  onSelectRainIntensityTier: (tier: RainIntensityTier) => void;
  onToggleAutoCycle: (enabled: boolean) => void;
  onChangeCityLightsScale: (scale: number) => void;
  audioControls?: HudWeatherAudioControls;
  compactPill?: boolean;
}

const TIME_PHASE_ITEMS: ReadonlyArray<{
  key: LightingPresetKey;
  icon: string;
  label: string;
  fullLabel: string;
}> = [
  { key: 'dawn', icon: '🌄', label: 'Dawn', fullLabel: 'Dawn' },
  { key: 'day', icon: '☀️', label: 'Day', fullLabel: 'Daytime' },
  { key: 'dusk', icon: '🌅', label: 'Dusk', fullLabel: 'Dusk' },
  { key: 'night', icon: '🌙', label: 'Night', fullLabel: 'Night' },
];

const WEATHER_ITEMS: ReadonlyArray<{
  key: WeatherConditionKey;
  icon: string;
  label: string;
}> = [
  { key: 'cerah', icon: '☀️', label: 'Clear' },
  { key: 'berangin', icon: '💨', label: 'Windy' },
  { key: 'kabut', icon: '🌫️', label: 'Foggy' },
  { key: 'hujan', icon: '🌧️', label: 'Rain' },
];

function getTimePhaseMeta(phase: LightingPresetKey): {
  icon: string;
  label: string;
  fullLabel: string;
} {
  return (
    TIME_PHASE_ITEMS.find((item) => item.key === phase) ?? {
      icon: '☀️',
      label: TIME_PHASE_LABELS[phase] ?? 'Day',
      fullLabel: TIME_PHASE_LABELS[phase] ?? 'Daytime',
    }
  );
}

function getWeatherMeta(condition: WeatherConditionKey): { icon: string; label: string } {
  return (
    WEATHER_ITEMS.find((item) => item.key === condition) ?? {
      icon: '☀️',
      label: WEATHER_PRESETS[condition]?.shortLabel ?? 'Clear',
    }
  );
}

/**
 * Compact Frosted Glass HUD pill + dark translucent Environment & Audio popover
 * styled to match the BLITZ OS translucent dark glass aesthetic (no stacked inner white cards).
 */
export function HudWeatherAndTimeControl({
  contextId,
  popoverPlacement = 'top',
  popoverAlign = 'right',
  lightingPreset,
  visualLightingOverride = 'auto',
  timeOfDayHours,
  weatherCondition,
  rainIntensityTier,
  autoCycleEnabled,
  isSoloTutorial = false,
  cityLightsScale,
  onSelectTimePhase,
  onSelectVisualLighting,
  onCycleTimePhase,
  onChangeTimeOfDayHours: _onChangeTimeOfDayHours,
  onSelectWeatherCondition,
  onSelectRainIntensityTier,
  onToggleAutoCycle: _onToggleAutoCycle,
  onChangeCityLightsScale,
  audioControls,
  compactPill = false,
}: HudWeatherAndTimeControlProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const openPopover = () => {
    setIsOpen(true);
    window.dispatchEvent(
      new CustomEvent('hud-corner-popover-open', { detail: 'weather' }),
    );
  };

  useEffect(() => {
    const onOtherPopoverOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail && detail !== 'weather') {
        setIsOpen(false);
      }
    };
    window.addEventListener('hud-corner-popover-open', onOtherPopoverOpen);
    return () => {
      window.removeEventListener('hud-corner-popover-open', onOtherPopoverOpen);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('hud-corner-popover-state', {
        detail: { id: `weather-${contextId}`, isOpen },
      }),
    );
  }, [contextId, isOpen]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent('hud-corner-popover-state', {
          detail: { id: `weather-${contextId}`, isOpen: false },
        }),
      );
    };
  }, [contextId]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDownOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDownOutside, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDownOutside, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const timeMeta = getTimePhaseMeta(lightingPreset);
  const effectiveVisualPhase: LightingPresetKey =
    visualLightingOverride !== 'auto' ? visualLightingOverride : lightingPreset;
  const visualMeta = getTimePhaseMeta(effectiveVisualPhase);
  const weatherMeta = getWeatherMeta(weatherCondition);
  const clockLabel = formatClock24h(timeOfDayHours);
  const cityLightsPct = Math.round(
    Math.max(
      CITY_LIGHTS_SCALE_BOUNDS.min,
      Math.min(CITY_LIGHTS_SCALE_BOUNDS.max, cityLightsScale),
    ) * 100,
  );
  const effectiveMusicPct = audioControls
    ? audioControls.isMusicMuted
      ? 0
      : clampAudioVolumePct(audioControls.musicVolumePct)
    : 0;
  const effectiveSfxPct = audioControls
    ? audioControls.isSfxMuted
      ? 0
      : clampAudioVolumePct(audioControls.sfxVolumePct)
    : 0;
  const SfxIcon =
    !audioControls || audioControls.isSfxMuted || effectiveSfxPct === 0
      ? VolumeX
      : effectiveSfxPct < 50
        ? Volume1
        : Volume2;

  const handleChooseVisualMode = (mode: VisualLightingOverride) => {
    soundEngine.playUiClick();
    if (onSelectVisualLighting) {
      onSelectVisualLighting(mode);
    } else if (mode !== 'auto') {
      onSelectTimePhase(mode);
    }
  };

  return (
    <div
      ref={rootRef}
      data-hud-weather-controls={contextId}
      data-weather-popover-open={isOpen ? 'true' : 'false'}
      data-weather-condition={weatherCondition}
      data-time-phase={lightingPreset}
      data-visual-lighting={visualLightingOverride}
      className="relative flex items-center select-none pointer-events-auto"
    >
      {isOpen && (
        <div
          role="region"
          aria-label={audioControls ? 'Weather, Time & Audio' : 'City Weather & Time'}
          data-hud-weather-popover="true"
          data-hud-audio-mixer={audioControls ? 'true' : undefined}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={`cerria-popover-enter absolute ${popoverAlign === 'left' ? 'left-0' : 'right-0'} ${
            popoverPlacement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
          } z-50 w-[264px] max-h-[76vh] overflow-y-auto rounded-[20px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 text-white border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)]`}
        >
          {/* Compact Top Clock + Weather Header */}
          <div className="px-3 pt-2.5 pb-2 border-b border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span
                  data-weather-clock-label="true"
                  className="text-[17px] font-bold leading-none tracking-tight font-mono tabular-nums text-white"
                >
                  {clockLabel}
                </span>
                <span className="text-[10px] font-semibold text-white/70 truncate">
                  {timeMeta.label} · {weatherMeta.label}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-weather-quick-cycle-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onCycleTimePhase();
                  }}
                  title="Cycle Visual Eye Comfort [L]"
                  className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-white/12 hover:bg-white/22 text-[9.5px] font-semibold text-amber-200 border border-white/18 cursor-pointer transition-colors active:scale-95"
                >
                  <RefreshCw className="w-2.5 h-2.5 stroke-[2.2]" aria-hidden="true" />
                  <span>View</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setIsOpen(false);
                  }}
                  aria-label="Close Weather & Time Menu"
                  className="h-5 px-2 rounded-full bg-white/12 hover:bg-white/22 text-[9.5px] font-semibold text-white/90 border border-white/18 cursor-pointer transition-colors active:scale-95"
                >
                  &times;
                </button>
              </div>
            </div>
          </div>

          {/* Compact Flat Sections separated by subtle hairlines */}
          <div className="px-3 pb-2.5 divide-y divide-white/10">
            {/* Live Cycle World Clock Status */}
            <div className="py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold text-white/85">
                {isSoloTutorial ? 'Tutorial Daylight' : 'City Clock (24h Cycle)'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                  isSoloTutorial
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35'
                    : autoCycleEnabled
                      ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/35'
                      : 'bg-white/10 text-white/75 border border-white/15'
                }`}
              >
                {autoCycleEnabled && !isSoloTutorial && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <span>{isSoloTutorial ? 'Solo Tutorial' : autoCycleEnabled ? 'Live Auto' : 'Custom'}</span>
              </span>
            </div>

            {/* Eye Comfort Visual Lighting (does NOT pause or alter 24h NPC / city cycle) */}
            <div className="py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-white/80">Eye Comfort · View</span>
                <span className="font-semibold text-amber-300">
                  {visualLightingOverride === 'auto'
                    ? `Auto (${timeMeta.label})`
                    : `${visualMeta.label} Comfort`}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  data-weather-time-btn="auto"
                  onClick={() => handleChooseVisualMode('auto')}
                  className={`py-1.5 px-1 rounded-[10px] border text-[9px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all active:scale-95 ${
                    visualLightingOverride === 'auto'
                      ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 border-emerald-200/70 font-bold shadow-[0_4px_12px_rgba(16,185,129,0.28)]'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] text-white/85 border-white/12 font-medium'
                  }`}
                >
                  <span aria-hidden="true" className="text-[11px] leading-none">
                    🔄
                  </span>
                  <span className="leading-none">Auto</span>
                </button>
                {TIME_PHASE_ITEMS.map((item) => {
                  const isActive = visualLightingOverride === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      data-weather-time-btn={item.key}
                      onClick={() => handleChooseVisualMode(item.key)}
                      className={`py-1.5 px-1 rounded-[10px] border text-[9px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all active:scale-95 ${
                        isActive
                          ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 border-amber-200/70 font-bold shadow-[0_4px_12px_rgba(245,158,11,0.3)]'
                          : 'bg-white/[0.08] hover:bg-white/[0.15] text-white/85 border-white/12 font-medium'
                      }`}
                    >
                      <span aria-hidden="true" className="text-[11px] leading-none">
                        {item.icon}
                      </span>
                      <span className="leading-none">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather + City Lights */}
            <div className="py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-white/70">Weather</span>
                <span className="font-semibold text-sky-300">{weatherMeta.label}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {WEATHER_ITEMS.map((item) => {
                  const isActive = weatherCondition === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      data-weather-cond-btn={item.key}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onSelectWeatherCondition(item.key);
                      }}
                      className={`py-1.5 px-1 rounded-[10px] border text-[9.5px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all active:scale-95 ${
                        isActive
                          ? 'bg-gradient-to-br from-sky-400 to-blue-600 text-white border-sky-300/60 font-bold shadow-[0_4px_12px_rgba(56,189,248,0.3)]'
                          : 'bg-white/[0.08] hover:bg-white/[0.15] text-white/85 border-white/12 font-medium'
                      }`}
                    >
                      <span aria-hidden="true" className="text-[11px] leading-none">
                        {item.icon}
                      </span>
                      <span className="leading-none">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {weatherCondition === 'hujan' && (
                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  <button
                    type="button"
                    data-weather-rain-tier="ringan"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSelectRainIntensityTier('ringan');
                    }}
                    className={`px-2 py-1 rounded-lg border text-[9.5px] cursor-pointer transition-all ${
                      rainIntensityTier === 'ringan'
                        ? 'bg-sky-400 text-slate-950 border-sky-300/70 font-bold shadow-sm'
                        : 'bg-white/[0.08] hover:bg-white/[0.15] text-white/85 border-white/12 font-medium'
                    }`}
                  >
                    🌦️ Light Rain
                  </button>
                  <button
                    type="button"
                    data-weather-rain-tier="deras"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSelectRainIntensityTier('deras');
                    }}
                    className={`px-2 py-1 rounded-lg border text-[9.5px] cursor-pointer transition-all ${
                      rainIntensityTier === 'deras'
                        ? 'bg-sky-500 text-white border-sky-300/70 font-bold shadow-sm'
                        : 'bg-white/[0.08] hover:bg-white/[0.15] text-white/85 border-white/12 font-medium'
                    }`}
                  >
                    ⛈️ Heavy Rain
                  </button>
                </div>
              )}

              {/* City Lights (50% - 250%) */}
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <label
                    htmlFor={`hud-city-lights-${contextId}`}
                    className="flex items-center gap-1 font-medium text-white/85 whitespace-nowrap"
                  >
                    <Sun className="w-3 h-3 text-amber-300" aria-hidden="true" />
                    <span>City Lights</span>
                  </label>
                  <span
                    data-weather-city-lights-label="true"
                    className="font-mono tabular-nums font-semibold text-amber-300"
                  >
                    {cityLightsPct}%
                  </span>
                </div>
                <input
                  id={`hud-city-lights-${contextId}`}
                  type="range"
                  min={50}
                  max={250}
                  step={5}
                  aria-label="City Lights"
                  data-weather-city-lights-slider="true"
                  value={cityLightsPct}
                  onChange={(e) => onChangeCityLightsScale(Number(e.currentTarget.value) / 100)}
                  className="w-full h-1.5 accent-amber-400 bg-white/18 rounded-full cursor-pointer"
                />
              </div>
            </div>

            {/* Audio Volume (Music + Sound FX) */}
            {audioControls && (
              <div className="pt-3 space-y-2.5">
                <div className="text-[11px] font-semibold text-white/75 tracking-tight">
                  Audio Volume
                </div>

                {/* Channel 1: Music Volume */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-mixer-music-mute-btn="true"
                    onClick={audioControls.onToggleMusicMute}
                    aria-label={
                      audioControls.isMusicMuted ? 'Unmute Music Channel' : 'Mute Music Channel'
                    }
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-white/12 hover:bg-white/20 border border-white/15 cursor-pointer shrink-0 transition-colors active:scale-95"
                  >
                    <span className="relative flex items-center justify-center">
                      <Music
                        className={`w-3.5 h-3.5 ${
                          effectiveMusicPct === 0 ? 'text-white/45' : 'text-emerald-300'
                        }`}
                      />
                      {effectiveMusicPct === 0 && (
                        <span className="absolute w-4 h-[1.5px] bg-rose-400 rotate-[-45deg]" />
                      )}
                    </span>
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`hud-music-vol-${contextId}`}
                        className="text-[11.5px] font-medium text-white/90 whitespace-nowrap"
                      >
                        Music
                      </label>
                      <span
                        data-hud-music-pct-label="true"
                        className="text-[10.5px] font-mono tabular-nums font-semibold text-emerald-300 whitespace-nowrap"
                      >
                        {effectiveMusicPct}%
                      </span>
                    </div>
                    <input
                      id={`hud-music-vol-${contextId}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      aria-label="Music Volume"
                      data-hud-music-slider="true"
                      value={effectiveMusicPct}
                      onChange={(e) =>
                        audioControls.onChangeMusicVolumePct(Number(e.currentTarget.value))
                      }
                      className="w-full h-1.5 accent-emerald-400 bg-white/18 rounded-full cursor-pointer"
                    />
                  </div>
                </div>

                {/* Channel 2: Sound FX Volume */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-mixer-sfx-mute-btn="true"
                    onClick={audioControls.onToggleSfxMute}
                    aria-label={
                      audioControls.isSfxMuted
                        ? 'Unmute Sound FX Channel'
                        : 'Mute Sound FX Channel'
                    }
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-white/12 hover:bg-white/20 border border-white/15 cursor-pointer shrink-0 transition-colors active:scale-95"
                  >
                    <SfxIcon
                      className={`w-3.5 h-3.5 ${
                        effectiveSfxPct === 0 ? 'text-white/45' : 'text-sky-300'
                      }`}
                    />
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`hud-sfx-vol-${contextId}`}
                        className="text-[11.5px] font-medium text-white/90 whitespace-nowrap"
                      >
                        Sound FX
                      </label>
                      <span
                        data-hud-sfx-pct-label="true"
                        className="text-[10.5px] font-mono tabular-nums font-semibold text-sky-300 whitespace-nowrap"
                      >
                        {effectiveSfxPct}%
                      </span>
                    </div>
                    <input
                      id={`hud-sfx-vol-${contextId}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      aria-label="Sound FX Volume"
                      data-hud-sfx-slider="true"
                      value={effectiveSfxPct}
                      onChange={(e) =>
                        audioControls.onChangeSfxVolumePct(Number(e.currentTarget.value))
                      }
                      className="w-full h-1.5 accent-sky-400 bg-white/18 rounded-full cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact Frosted Glass Time, Weather & Sound Pill */}
      <button
        type="button"
        data-hud-weather-pill="true"
        data-hud-sound-toggle={audioControls ? 'true' : undefined}
        aria-expanded={isOpen}
        onClick={(e) => {
          e.currentTarget.blur();
          if (isOpen) {
            soundEngine.playUiPanelClose();
            setIsOpen(false);
          } else {
            soundEngine.playUiPanelOpen();
            openPopover();
          }
        }}
        title={
          audioControls
            ? `Weather, Time & Audio: ${timeMeta.label} (${clockLabel}) · View ${visualMeta.label} · ${weatherMeta.label} · Sound ${effectiveSfxPct}%`
            : `Weather & Time: ${timeMeta.label} (${clockLabel}) · View ${visualMeta.label} · ${weatherMeta.label} (Press [L] for eye comfort)`
        }
        className={`${compactPill ? 'h-8 px-2.5 gap-1.5' : 'h-9 px-3 gap-2'} rounded-full flex items-center border shadow-[0_6px_20px_rgba(0,0,0,0.35)] cursor-pointer active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70 ${
          isOpen
            ? 'bg-[#1c2436]/92 border-white/35 text-white'
            : 'bg-[#111622]/84 hover:bg-[#192133]/92 border-white/18 hover:border-white/30 text-white'
        }`}
      >
        <span className={`flex items-center ${compactPill ? 'gap-1 text-[11px]' : 'gap-1.5 text-[11.5px]'} font-medium whitespace-nowrap`}>
          <span className="font-mono tabular-nums font-semibold text-white/95">
            {clockLabel}
          </span>
          <span className="text-white/25">·</span>
          <span aria-hidden="true" className="text-xs leading-none">{visualMeta.icon}</span>
          {!compactPill && (
            <span className="text-white/80 hidden sm:inline">
              {visualLightingOverride !== 'auto' ? `${visualMeta.label} View` : timeMeta.label}
            </span>
          )}
          {!compactPill && <span className="text-white/25 hidden sm:inline">·</span>}
          {(!compactPill || weatherMeta.icon !== visualMeta.icon) && (
            <span aria-hidden="true" className="text-xs leading-none">{weatherMeta.icon}</span>
          )}
          {!compactPill && <span className="text-sky-200/95">{weatherMeta.label}</span>}
          {autoCycleEnabled && !isSoloTutorial && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
            />
          )}
          {audioControls && (
            <>
              <span className="w-px h-3.5 bg-white/20 mx-0.5" aria-hidden="true" />
              <SfxIcon
                className={`w-3.5 h-3.5 stroke-[2] ${
                  effectiveSfxPct === 0 ? 'text-white/45' : 'text-white/90'
                }`}
                aria-hidden="true"
              />
            </>
          )}
        </span>
      </button>
    </div>
  );
}
