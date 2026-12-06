import React, { useEffect, useState } from 'react';
import {
  Backpack,
  Building2,
  ChevronLeft,
  ClipboardList,
  Globe,
  Home,
  Mail,
  Map as MapIcon,
  Maximize2,
  MessageCircle,
  Minimize2,
  Newspaper,
  Settings,
  ShieldCheck,
  Shirt,
  TrendingUp,
  User,
  Users,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import {
  computeSolanaMarketMood,
  fetchSolanaEcosystemMarkets,
  type CoinGeckoMarketToken,
} from '../lib/coingecko';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { TokenCheckPhoneApp } from './TokenCheckPhoneApp';
import { soundEngine } from '../game/audio';
import { formatClock24h } from '../game/cerriaWeatherSystem';
import type { LightingPresetKey, WeatherConditionKey } from '../game/cerriaRules';
import type { CityNewsCardSummary } from '../lib/phoneHomeCityNews';
import { useAdaptiveViewport } from '../lib/useAdaptiveViewport';
import { CERRIA_CITY_NAME } from '../lib/cerriaBrand';

export type SmartphoneAppId =
  | 'home'
  | 'wallet'
  | 'token_check'
  | 'my_things'
  | 'my_apartment'
  | 'missions'
  | 'profile'
  | 'public'
  | 'city_feed'
  | 'messages'
  | 'contacts'
  | 'letters'
  | 'settings';

export interface SmartphoneOsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeApp: SmartphoneAppId;
  canGoBack: boolean;
  onNavigateApp: (app: SmartphoneAppId) => void;
  onGoBack: () => void;
  onGoHome: () => void;
  renderAppContent: (app: Exclude<SmartphoneAppId, 'home'>) => React.ReactNode;
  timeOfDayHours: number;
  lightingPreset: LightingPresetKey;
  weatherCondition: WeatherConditionKey;
  cityNews: CityNewsCardSummary;
  pendingWalletTxCount?: number;
  completedMissionsCount: number;
  totalMissionsCount: number;
  actionableMissionsCount: number;
  activeMissionTitle?: string | null;
  unreadMessagesCount: number;
  unreadLettersCount?: number;
  pendingFriendRequestsCount?: number;
  onlinePeersCount?: number;
  newAssetCount: number;
  isFishingRodEquipped: boolean;
  isRidingScooter: boolean;
  onOpenCityMap: () => void;
  onOpenWardrobe: () => void;
  isGuestMode?: boolean;
  onGuestSignIn?: () => void;
  highlightedTourAppId?: 'my_things' | 'wallet' | 'missions' | 'contacts' | null;
  onOpenDexForToken?: (mintAddress: string, poolAddress?: string | null) => void;
}

const WEATHER_DISPLAY: Record<WeatherConditionKey, { icon: string; label: string }> = {
  cerah: { icon: '☀️', label: 'Clear' },
  berangin: { icon: '💨', label: 'Windy' },
  kabut: { icon: '🌫️', label: 'Foggy' },
  hujan: { icon: '🌧️', label: 'Rain' },
};

const PHASE_DISPLAY: Record<LightingPresetKey, string> = {
  dawn: 'Dawn',
  day: 'Daytime',
  dusk: 'Dusk',
  night: 'Night',
};

/**
 * Angled glossy lavender/purple inZOI-style Smartphone SVG icon for HUD docks & triggers.
 */
export const HudSmartphoneIcon: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="blitzPhoneBody" x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#d8b4fe" />
        <stop offset="52%" stopColor="#a855f7" />
        <stop offset="100%" stopColor="#7e22ce" />
      </linearGradient>
      <linearGradient id="blitzPhoneScreen" x1="8" y1="6" x2="22" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f3e8ff" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#c084fc" stopOpacity="0.88" />
      </linearGradient>
    </defs>
    <g transform="rotate(-14 16 16)">
      {/* Soft side thickness */}
      <rect x="7" y="4.5" width="18" height="24" rx="4.5" fill="#4c1d95" opacity="0.55" />
      {/* Phone body */}
      <rect
        x="7"
        y="3"
        width="18"
        height="24.5"
        rx="4.2"
        fill="url(#blitzPhoneBody)"
        stroke="#f5d0fe"
        strokeWidth="1"
      />
      {/* Screen */}
      <rect x="9.2" y="5.4" width="13.6" height="19.6" rx="2.4" fill="url(#blitzPhoneScreen)" />
      {/* Mini app dots / hello pill on screen */}
      <rect x="11.2" y="19.4" width="9.6" height="3.2" rx="1.6" fill="#1e1b4b" opacity="0.88" />
      <circle cx="13.2" cy="11.2" r="1.4" fill="#7e22ce" opacity="0.65" />
      <circle cx="16.5" cy="11.2" r="1.4" fill="#38bdf8" opacity="0.85" />
      <circle cx="19.6" cy="11.2" r="1.4" fill="#fb7185" opacity="0.85" />
      {/* Top speaker notch */}
      <rect x="13.8" y="4.1" width="4.4" height="0.85" rx="0.42" fill="#3b0764" opacity="0.55" />
    </g>
  </svg>
);

/**
 * inZOI-inspired Translucent Frosted Glass Smartphone OS Launcher Modal.
 * Serves as the unified single-entry hub replacing the old World button:
 * Clock + Weather header, 2 white Bento Widgets (Missions + Wallet),
 * 4-column squircle app grid, and 4-icon bottom phone dock.
 */
const MiniSparklineSvg: React.FC<{ prices?: number[]; up: boolean }> = ({ prices, up }) => {
  if (!prices || prices.length < 2) return null;
  // Downsample to ~18 points for crisp micro sparkline rendering
  const step = Math.max(1, Math.floor(prices.length / 18));
  const sampled: number[] = [];
  for (let i = 0; i < prices.length; i += step) {
    sampled.push(prices[i]);
  }
  if (sampled[sampled.length - 1] !== prices[prices.length - 1]) {
    sampled.push(prices[prices.length - 1]);
  }
  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const span = Math.max(1e-9, max - min);
  const w = 64;
  const h = 16;
  const pts = sampled
    .map((p, idx) => {
      const x = (idx / Math.max(1, sampled.length - 1)) * w;
      const y = 2 + ((max - p) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-3.5 mt-1 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={up ? '#34d399' : '#fb7185'}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

export const SmartphoneOsModal: React.FC<SmartphoneOsModalProps> = ({
  isOpen,
  onClose,
  activeApp,
  canGoBack,
  onNavigateApp,
  onGoBack,
  onGoHome,
  renderAppContent,
  timeOfDayHours,
  lightingPreset,
  weatherCondition,
  cityNews,
  pendingWalletTxCount = 0,
  completedMissionsCount,
  totalMissionsCount,
  actionableMissionsCount,
  activeMissionTitle,
  unreadMessagesCount,
  unreadLettersCount = 0,
  pendingFriendRequestsCount = 0,
  onlinePeersCount = 0,
  newAssetCount,
  isFishingRodEquipped,
  isRidingScooter,
  onOpenCityMap,
  onOpenWardrobe,
  isGuestMode = false,
  onGuestSignIn,
  highlightedTourAppId = null,
  onOpenDexForToken,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const adaptive = useAdaptiveViewport();
  const isPhoneOverlay = adaptive.isPhonePortrait;
  const isShortLandscape = adaptive.isCompactHeight;

  useEffect(() => {
    if (!isOpen) {
      setIsExpanded(false);
      setHasEntered(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      setHasEntered(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (activeApp !== 'home') {
          onGoHome();
        } else if (isExpanded) {
          setIsExpanded(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeApp, isExpanded, onGoHome, onClose]);

  const [cgTokens, setCgTokens] = useState<CoinGeckoMarketToken[]>([]);
  const [cgLoading, setCgLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || activeApp !== 'home') return;
    let cancelled = false;
    setCgLoading(true);
    fetchSolanaEcosystemMarkets()
      .then((rows) => {
        if (!cancelled) setCgTokens(rows);
      })
      .catch(() => {
        // Keep silent fallback if rate-limited offline
      })
      .finally(() => {
        if (!cancelled) setCgLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeApp]);

  if (!isOpen) return null;

  const isHome = activeApp === 'home';
  const isDarkShell =
    isHome ||
    activeApp === 'profile' ||
    activeApp === 'city_feed' ||
    activeApp === 'wallet' ||
    activeApp === 'token_check' ||
    activeApp === 'my_things' ||
    activeApp === 'my_apartment' ||
    activeApp === 'missions' ||
    activeApp === 'public' ||
    activeApp === 'messages' ||
    activeApp === 'contacts' ||
    activeApp === 'letters' ||
    activeApp === 'settings';
  const clockLabel = formatClock24h(timeOfDayHours);
  const weatherMeta = WEATHER_DISPLAY[weatherCondition] ?? WEATHER_DISPLAY.cerah;
  const phaseLabel = PHASE_DISPLAY[lightingPreset] ?? 'Daytime';

  const openInPhone = (app: SmartphoneAppId) => {
    soundEngine.playUiTabSwitch(1);
    onNavigateApp(app);
  };

  const launchExternal = (fn: () => void) => {
    soundEngine.playUiClick();
    onClose();
    fn();
  };

  const gridApps: ReadonlyArray<{
    id: string;
    label: string;
    gradient: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeColor?: string;
    onClick: () => void;
  }> = [
    {
      id: 'city_map',
      label: 'City Map',
      gradient: 'from-sky-400 to-blue-600',
      icon: <MapIcon className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => launchExternal(onOpenCityMap),
    },
    {
      id: 'wardrobe',
      label: 'Wardrobe',
      gradient: 'from-fuchsia-400 to-purple-600',
      icon: <Shirt className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => launchExternal(onOpenWardrobe),
    },
    {
      id: 'my_things',
      label: 'My Things',
      gradient: 'from-emerald-400 to-teal-600',
      icon: <Backpack className="w-6 h-6 text-white stroke-[1.9]" />,
      badge: isRidingScooter
        ? 'ON'
        : isFishingRodEquipped
          ? '🎣'
          : newAssetCount > 0
            ? newAssetCount
            : undefined,
      badgeColor: isRidingScooter
        ? 'bg-emerald-400 text-slate-950'
        : isFishingRodEquipped
          ? 'bg-sky-300 text-slate-950'
          : 'bg-rose-500 text-white',
      onClick: () => openInPhone('my_things'),
    },
    {
      id: 'wallet',
      label: 'Wallet',
      gradient: 'from-yellow-400 to-amber-500',
      icon: <Wallet className="w-6 h-6 text-white stroke-[1.9]" />,
      badge:
        pendingWalletTxCount > 0
          ? pendingWalletTxCount > 9
            ? '9+'
            : pendingWalletTxCount
          : undefined,
      badgeColor: 'bg-rose-500 text-white',
      onClick: () => openInPhone('wallet'),
    },
    {
      id: 'my_apartment',
      label: 'My Apartment',
      gradient: 'from-rose-400 to-orange-500',
      icon: <Building2 className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => openInPhone('my_apartment'),
    },
    {
      id: 'profile',
      label: 'Profile',
      gradient: 'from-emerald-400 to-green-600',
      icon: <User className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => openInPhone('profile'),
    },
    {
      id: 'letters',
      label: 'Letters',
      gradient: 'from-amber-400 to-orange-500',
      icon: <Mail className="w-6 h-6 text-white stroke-[1.9]" />,
      badge: unreadLettersCount > 0 ? (unreadLettersCount > 9 ? '9+' : unreadLettersCount) : undefined,
      badgeColor: 'bg-rose-500 text-white',
      onClick: () => openInPhone('letters'),
    },
    {
      id: 'settings',
      label: 'Settings',
      gradient: 'from-slate-500 to-zinc-700',
      icon: <Settings className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => openInPhone('settings'),
    },
    {
      id: 'missions',
      label: 'Missions',
      gradient: 'from-purple-400 to-fuchsia-600',
      icon: <ClipboardList className="w-6 h-6 text-white stroke-[1.9]" />,
      badge: actionableMissionsCount > 0 ? actionableMissionsCount : undefined,
      badgeColor: 'bg-emerald-400 text-slate-950',
      onClick: () => openInPhone('missions'),
    },
    {
      id: 'token_check',
      label: 'Token Check',
      gradient: 'from-emerald-400 to-cyan-600',
      icon: <ShieldCheck className="w-6 h-6 text-white stroke-[1.9]" />,
      onClick: () => openInPhone('token_check'),
    },
  ];

  const pulseTokens = cgTokens
    .filter((t) => t.id !== 'usd-coin' && t.symbol.toLowerCase() !== 'usdc')
    .slice(0, 3);
  const marketMood = computeSolanaMarketMood(cgTokens);
  const moodBadgeClass =
    marketMood.tone === 'emerald'
      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/35'
      : marketMood.tone === 'rose'
        ? 'bg-rose-500/25 text-rose-200 border-rose-400/35'
        : marketMood.tone === 'amber'
          ? 'bg-amber-500/25 text-amber-200 border-amber-400/35'
          : 'bg-sky-500/25 text-sky-200 border-sky-400/35';

  return (
    <div
      role="dialog"
      aria-modal={isExpanded}
      aria-label="Cerria Smartphone"
      data-smartphone-os-modal="true"
      data-smartphone-active-app={activeApp}
      data-smartphone-expanded={isExpanded ? 'true' : 'false'}
      onPointerDown={(e) => {
        if ((isExpanded || isPhoneOverlay) && e.target === e.currentTarget) {
          soundEngine.playUiPanelClose();
          onClose();
        }
      }}
      className={`fixed inset-0 z-50 select-none transition-colors duration-200 ${
        isExpanded || isPhoneOverlay
          ? 'bg-black/40 pointer-events-auto'
          : 'bg-transparent pointer-events-none'
      }`}
    >
      {/* Outer Positioning Wrapper: full centered mobile sheet on phones; docked left on tablet/desktop */}
      <div
        className={`fixed pointer-events-auto transition-transform duration-200 ease-out ${
          isPhoneOverlay
            ? `inset-x-2.5 top-[max(0.6rem,var(--safe-top))] bottom-[max(0.6rem,var(--safe-bottom))] mx-auto max-w-[400px] ${
                hasEntered ? 'translate-y-0' : 'translate-y-4'
              }`
            : isExpanded
              ? 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(560px,calc(100vw-1.5rem))] h-[min(680px,90dvh)]'
              : isShortLandscape
                ? `left-[max(0.75rem,var(--safe-left))] top-2 bottom-2 w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)] ${
                    hasEntered ? 'translate-x-0' : '-translate-x-8'
                  }`
                : `left-3 sm:left-4 top-14 bottom-[76px] my-auto w-[min(340px,calc(100vw-1.5rem))] sm:w-[356px] max-h-[min(620px,calc(100dvh-7.5rem))] ${
                    hasEntered ? 'translate-x-0' : '-translate-x-8'
                  }`
        }`}
      >
        {/* Unified Smartphone OS Frame */}
        <div
          className={`w-full h-full rounded-[32px] overflow-hidden flex flex-col border transition-colors duration-200 ${
            isDarkShell
              ? 'bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] text-white'
              : 'bg-[#f4f6f9]/98 border-white/80 shadow-[0_24px_70px_rgba(0,0,0,0.52)] text-slate-900'
          }`}
        >
          {/* Persistent Phone Status Bar */}
          <div
            className={`shrink-0 flex items-center justify-between text-[10.5px] font-medium px-4 pt-3 pb-2 transition-colors ${
              isDarkShell
                ? 'text-white/90'
                : 'bg-white/95 text-slate-700 border-b border-slate-200/60'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Wifi
                className={`w-3 h-3 ${isDarkShell ? 'text-white/85' : 'text-slate-600'}`}
                aria-hidden="true"
              />
              <span className="tracking-wide font-semibold">CERRIA OS</span>
            </div>
            <span className="font-mono tabular-nums font-semibold">{clockLabel}</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums opacity-85">92%</span>
              <button
                type="button"
                data-smartphone-nav-close="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close Smartphone"
                title="Close"
                className={`w-6 h-6 rounded-full flex items-center justify-center border transition-all cursor-pointer active:scale-90 ${
                  isDarkShell
                    ? 'bg-white/12 hover:bg-white/25 border-white/20 text-white/90 hover:text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200/90 text-slate-700 hover:text-slate-950'
                }`}
              >
                <X className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Middle Flexible Screen */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {isHome ? (
              <div className="flex-1 min-h-0 flex flex-col px-4 pt-2 pb-3 overflow-y-auto">
                {/* Clock + Weather Header */}
                <div className="flex items-end justify-between px-1 mb-3">
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-white/75">
                      {phaseLabel}
                    </div>
                    <div className="text-[30px] font-semibold leading-none tracking-tight font-mono tabular-nums text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
                      {clockLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-right">
                    <div>
                      <div className="text-xs font-semibold text-white/95">{weatherMeta.label}</div>
                      <div className="text-[10px] text-white/70">{CERRIA_CITY_NAME}</div>
                    </div>
                    <span aria-hidden="true" className="text-2xl leading-none drop-shadow">
                      {weatherMeta.icon}
                    </span>
                  </div>
                </div>

                {/* 2 White Bento Widgets (hidden in Guest City Tour mode) */}
                {isGuestMode ? (
                  <div
                    data-smartphone-guest-tour-card="true"
                    className="mb-4 rounded-2xl bg-white/[0.12] border border-white/20 p-3.5 text-white space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                        City Tour · Guest Mode
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[9.5px] font-semibold">
                        Tour + NPC Chat
                      </span>
                    </div>
                    <p className="text-[11px] text-white/80 leading-relaxed">
                      Sign in with Google or a Solana Wallet to unlock Wallet, Wardrobe, Apartment, Mini-Games, and Social Chat.
                    </p>
                    {onGuestSignIn && (
                      <button
                        type="button"
                        data-smartphone-guest-signin-btn="true"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onGuestSignIn();
                        }}
                        className="w-full py-2 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-sm cursor-pointer transition-colors"
                      >
                        Sign In to Unlock Full City
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 mb-3.5">
                  {/* Widget 1: Daily Mission Notes */}
                  <button
                    type="button"
                    onClick={() => openInPhone('missions')}
                    className="group rounded-2xl bg-white/95 hover:bg-white text-slate-900 overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.22)] text-left flex flex-col cursor-pointer transition-transform active:scale-[0.98]"
                  >
                    <div className="px-2.5 py-1.5 bg-gradient-to-r from-violet-400 to-purple-500 text-white text-[10px] font-semibold flex items-center justify-between">
                      <span className="flex items-center gap-1 truncate">
                        <ClipboardList className="w-3 h-3 shrink-0" />
                        <span>Missions</span>
                      </span>
                      <span className="font-mono tabular-nums text-[9.5px] opacity-90">
                        {completedMissionsCount}/{totalMissionsCount}
                      </span>
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between min-h-[72px]">
                      <div className="text-[11px] font-semibold text-slate-900 leading-snug line-clamp-2">
                        {activeMissionTitle || 'Daily City Goals'}
                      </div>
                      <div className="text-[9.5px] text-slate-500 mt-1">
                        {actionableMissionsCount > 0
                          ? `${actionableMissionsCount} reward ready`
                          : 'Tap to view tasks'}
                      </div>
                    </div>
                  </button>

                  {/* Widget 2: City News (City Feed / Letters pulse — no open balances on home) */}
                  <button
                    type="button"
                    data-smartphone-city-news-card="true"
                    onClick={() => openInPhone(cityNews.targetApp)}
                    className="group rounded-2xl bg-white/95 hover:bg-white text-slate-900 overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.22)] text-left flex flex-col cursor-pointer transition-transform active:scale-[0.98]"
                  >
                    <div className="px-2.5 py-1.5 bg-gradient-to-r from-cyan-500 to-teal-500 text-white text-[10px] font-semibold flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1 truncate">
                        <Newspaper className="w-3 h-3 shrink-0" />
                        <span>City News</span>
                      </span>
                      <span className="text-[9px] font-semibold opacity-90 shrink-0">
                        {cityNews.badgeLabel}
                      </span>
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between min-h-[72px]">
                      <div className="text-[11px] font-semibold text-slate-900 leading-snug line-clamp-2">
                        {cityNews.headline}
                      </div>
                      <div className="text-[9.5px] text-slate-500 mt-1 truncate">
                        {cityNews.subtitle}
                      </div>
                    </div>
                  </button>

                  {/* Widget 3: CoinGecko Solana Pulse (Non-button outer card so attribution link is valid HTML) */}
                  <div
                    role="group"
                    aria-label="Solana Market Pulse"
                    data-smartphone-solana-pulse="true"
                    className="col-span-2 rounded-2xl bg-slate-900/90 border border-emerald-400/25 text-white overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.22)]"
                  >
                    <div className="px-2.5 py-1.5 bg-gradient-to-r from-emerald-500/20 to-teal-500/15 border-b border-white/10 flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300 min-w-0">
                        <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">Solana Pulse</span>
                        {cgTokens.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[8.5px] font-bold border leading-none shrink-0 ${moodBadgeClass}`}
                          >
                            {marketMood.label}
                          </span>
                        )}
                      </span>
                      <CoinGeckoAttributionBadge variant="market" compact />
                    </div>
                    <button
                      type="button"
                      data-smartphone-pulse-open-check="true"
                      onClick={() => openInPhone('token_check')}
                      className="w-full px-2.5 py-2 hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                    >
                      <div className="grid grid-cols-3 gap-2">
                        {pulseTokens.length > 0 ? (
                          pulseTokens.map((t) => {
                            const chg = t.price_change_percentage_24h ?? 0;
                            const up = chg >= 0;
                            return (
                              <div key={t.id} className="min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[10px] font-bold uppercase text-white truncate">
                                    {t.symbol}
                                  </span>
                                  <span
                                    className={`text-[9px] font-mono tabular-nums ${
                                      up ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {up ? '+' : ''}
                                    {chg.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="text-[10.5px] font-mono tabular-nums text-slate-200 truncate">
                                  $
                                  {t.current_price < 0.01
                                    ? t.current_price.toFixed(6)
                                    : t.current_price.toFixed(2)}
                                </div>
                                <MiniSparklineSvg prices={t.sparkline_in_7d?.price} up={up} />
                              </div>
                            );
                          })
                        ) : (
                          <div className="col-span-3 text-[10px] text-slate-400 py-0.5">
                            {cgLoading
                              ? 'Loading live Solana prices...'
                              : 'Tap to run a Pre-Swap Token Check'}
                          </div>
                        )}
                      </div>
                    </button>
                  </div>
                </div>
                )}

                {/* 4-Column Squircle App Icon Grid */}
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-3 px-0.5 flex-1 content-start">
                  {(isGuestMode
                    ? gridApps.filter(
                        (app) =>
                          app.id === 'city_map' ||
                          app.id === 'token_check' ||
                          app.id === 'settings',
                      )
                    : gridApps
                  ).map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      data-smartphone-app={app.id}
                      onClick={app.onClick}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span
                        className={`relative w-12 h-12 rounded-[14px] bg-gradient-to-br ${app.gradient} shadow-[0_6px_16px_rgba(0,0,0,0.28)] flex items-center justify-center transition-all group-hover:scale-105 group-active:scale-95 ${
                          highlightedTourAppId === app.id
                            ? 'ring-[3px] ring-amber-300 ring-offset-2 ring-offset-[#121826] scale-110 shadow-[0_0_24px_rgba(251,191,36,0.75)] animate-pulse'
                            : highlightedTourAppId
                              ? 'opacity-45'
                              : ''
                        }`}
                      >
                        {app.icon}
                        {app.badge !== undefined && (
                          <span
                            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center shadow-sm border border-white/60 ${
                              app.badgeColor ?? 'bg-rose-500 text-white'
                            }`}
                          >
                            {app.badge}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-medium text-white/90 truncate max-w-[74px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                        {app.label}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Home Screen 4-App Dock (hidden in Guest City Tour mode) */}
                {!isGuestMode && (
                  <div className="mt-auto pt-3">
                    <div className="grid grid-cols-4 gap-2 px-2 py-2 rounded-2xl bg-white/[0.12] border border-white/15">
                    <button
                      type="button"
                      data-smartphone-dock="public"
                      onClick={() => openInPhone('public')}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="relative w-11 h-11 rounded-[13px] bg-gradient-to-br from-rose-400 to-pink-600 shadow-md flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95">
                        <Globe className="w-5 h-5 text-white stroke-[2]" />
                        {onlinePeersCount > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-bold flex items-center justify-center border border-white/70">
                            {onlinePeersCount > 9 ? '9+' : onlinePeersCount}
                          </span>
                        )}
                      </span>
                      <span className="text-[9.5px] font-medium text-white/90">Public</span>
                    </button>

                    <button
                      type="button"
                      data-smartphone-dock="city_feed"
                      onClick={() => openInPhone('city_feed')}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-11 h-11 rounded-[13px] bg-gradient-to-br from-cyan-400 to-teal-600 shadow-md flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95">
                        <Newspaper className="w-5 h-5 text-white stroke-[2]" />
                      </span>
                      <span className="text-[9.5px] font-medium text-white/90">City Feed</span>
                    </button>

                    <button
                      type="button"
                      data-smartphone-dock="messages"
                      onClick={() => openInPhone('messages')}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="relative w-11 h-11 rounded-[13px] bg-gradient-to-br from-sky-400 to-blue-500 shadow-md flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95">
                        <MessageCircle className="w-5 h-5 text-white stroke-[2]" />
                        {unreadMessagesCount > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center border border-white/70">
                            {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                          </span>
                        )}
                      </span>
                      <span className="text-[9.5px] font-medium text-white/90">Private</span>
                    </button>

                    <button
                      type="button"
                      data-smartphone-dock="contacts"
                      onClick={() => openInPhone('contacts')}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span
                        className={`relative w-11 h-11 rounded-[13px] bg-gradient-to-br from-lime-400 to-emerald-500 shadow-md flex items-center justify-center transition-all group-hover:scale-105 group-active:scale-95 ${
                          highlightedTourAppId === 'contacts'
                            ? 'ring-[3px] ring-amber-300 ring-offset-2 ring-offset-[#121826] scale-110 shadow-[0_0_24px_rgba(251,191,36,0.75)] animate-pulse'
                            : highlightedTourAppId
                              ? 'opacity-45'
                              : ''
                        }`}
                      >
                        <Users className="w-5 h-5 text-white stroke-[2]" />
                        {pendingFriendRequestsCount > 0 && (
                          <span
                            data-smartphone-dock-friend-requests-badge="true"
                            className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center border border-white/70"
                          >
                            {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
                          </span>
                        )}
                      </span>
                      <span className="text-[9.5px] font-medium text-white/90">Contacts</span>
                    </button>
                  </div>
                </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {activeApp === 'token_check' ? (
                  <TokenCheckPhoneApp
                    onOpenInDex={
                      onOpenDexForToken
                        ? (mint, pool) => {
                            onClose();
                            onOpenDexForToken(mint, pool);
                          }
                        : undefined
                    }
                    onClose={onGoHome}
                  />
                ) : (
                  renderAppContent(activeApp)
                )}
              </div>
            )}
          </div>

          {/* Real Smartphone Bottom Navigation Bar (Back · Home · Expand) */}
          <nav
            aria-label="Smartphone Navigation"
            data-smartphone-nav-bar="true"
            className={`h-12 px-10 flex items-center justify-between shrink-0 border-t transition-colors ${
              isDarkShell
                ? 'bg-[#0d1118]/45 border-white/15 text-white/85'
                : 'bg-white/96 border-slate-200/80 text-slate-600'
            }`}
          >
            <button
              type="button"
              data-smartphone-nav-back="true"
              onClick={() => {
                if (canGoBack) {
                  soundEngine.playUiTabSwitch(-1);
                } else {
                  soundEngine.playUiPanelClose();
                }
                onGoBack();
              }}
              aria-label="Back"
              title={canGoBack ? 'Back' : 'Close'}
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-90 ${
                isDarkShell
                  ? 'hover:bg-white/12 text-white/75 hover:text-white'
                  : 'hover:bg-slate-100 text-slate-700 hover:text-slate-950'
              }`}
            >
              <ChevronLeft className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-smartphone-nav-home="true"
              onClick={() => {
                soundEngine.playUiTabSwitch(-1);
                onGoHome();
              }}
              aria-label="Home"
              title="Home"
              className={`w-12 h-7 rounded-full flex items-center justify-center transition-[transform,background-color,color] duration-150 cursor-pointer active:scale-90 ${
                isDarkShell
                  ? 'bg-white/22 text-white ring-1 ring-white/35'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-950'
              }`}
            >
              <Home className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-smartphone-expand-btn="true"
              onClick={() => {
                soundEngine.playUiClick();
                setIsExpanded((prev) => !prev);
              }}
              aria-label={isExpanded ? 'Collapse Smartphone' : 'Expand Smartphone'}
              title={isExpanded ? 'Collapse to left' : 'Expand'}
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-90 ${
                isDarkShell
                  ? 'hover:bg-white/12 text-white/75 hover:text-white'
                  : 'hover:bg-slate-100 text-slate-600 hover:text-slate-950'
              }`}
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
              )}
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
};
