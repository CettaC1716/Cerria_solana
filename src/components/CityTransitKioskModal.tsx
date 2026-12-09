import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  Compass,
  Lock,
  MapPin,
  PhoneCall,
  RefreshCw,
  Search,
  Store,
  TrainFront,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  CityTransitDestinationSpec,
  CityTransitStationId,
  getCityTransitDestinationById,
  getTravelDistrictDestinations,
} from '../game/cerriaRules';
import { soundEngine } from '../game/audio';
import { TabletDeviceMockupShell } from './TabletDeviceMockupShell';

import type { HouseArchitectureStyle } from '../game/cerriaRules';
import {
  CITIZEN_JOB_CATALOG,
  CITIZEN_JOB_CATEGORIES,
  formatJobTrackerHudSummary,
  type ActiveCitizenJobState,
  type CitizenJobAccentColor,
  type CitizenJobCatalogEntry,
  type CitizenJobCategory,
  type CitizenJobKind,
  type KioskJobId,
} from '../game/cerriaCitizenJobs';
import {
  createEmptyNpcClosenessStore,
  type NpcClosenessStore,
} from '../game/npcClosenessEngine';
import {
  evaluateJobSocialAccess,
} from '../game/cerriaSocialJobNetwork';

export interface PublicApartmentEntry {
  id: string;
  title: string;
  shortTitle: string;
  ownerName: string;
  styleLabel: string;
  tag: string;
  description: string;
  imageUrl: string;
  architectureStyle: HouseArchitectureStyle;
  isOwnApartment?: boolean;
  isModelShowcase?: boolean;
}

export interface CityTransitKioskModalProps {
  isOpen: boolean;
  originStationId: CityTransitStationId;
  worldMode: 'lobby' | 'safezone' | 'warzone' | 'house_interior';
  blueTeamOnlineCount?: number;
  redTeamOnlineCount?: number;
  hasOwnedHouse: boolean;
  publicApartments?: readonly PublicApartmentEntry[];
  onClose: () => void;
  onConfirmEnterDestination: (
    destination: CityTransitDestinationSpec,
    team?: 'blue' | 'red',
  ) => void;
  onVisitPublicApartment?: (apartment: PublicApartmentEntry) => void;
  onEnterMyHouseStudio: () => void;
  onOpenHouseCatalog: () => void;
  onOpenShopAndExchange: () => void;
  /** Live cafe job status peeked from the shift channel (null = unknown). */
  cafeJobStatus?: { workerName: string | null; queueCount: number } | null;
  onEnterGlasshouseCafe?: () => void;
  /** Active mission transit guidance: auto-opens Travel & Districts on this target station. */
  missionTargetStationId?: CityTransitStationId | null;
  missionAcceptedStationIds?: readonly CityTransitStationId[];
  missionTitle?: string | null;
  activeCitizenJob?: ActiveCitizenJobState;
  npcClosenessStore?: NpcClosenessStore;
  onStartCitizenJob?: (kind: CitizenJobKind) => void;
  onStartEcoCleanupJob?: () => void;
  onStartExpressDeliveryJob?: () => void;
  onCancelCitizenJob?: () => void;
}

const RECENT_STATIONS_STORAGE_KEY = 'buddies_blitz_recent_transit_stations_v1';

const DEX_PREVIEW_CANDLES: ReadonlyArray<{
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}> = [
  { o: 68, h: 74, l: 64, c: 72, v: 22 },
  { o: 72, h: 75, l: 66, c: 67, v: 30 },
  { o: 67, h: 71, l: 62, c: 69, v: 18 },
  { o: 69, h: 73, l: 65, c: 71, v: 24 },
  { o: 71, h: 72, l: 42, c: 45, v: 78 },
  { o: 45, h: 52, l: 38, c: 48, v: 46 },
  { o: 48, h: 56, l: 44, c: 53, v: 34 },
  { o: 53, h: 55, l: 46, c: 49, v: 22 },
  { o: 49, h: 53, l: 45, c: 51, v: 20 },
  { o: 51, h: 54, l: 47, c: 52, v: 18 },
  { o: 52, h: 57, l: 49, c: 55, v: 25 },
  { o: 55, h: 56, l: 46, c: 48, v: 28 },
  { o: 48, h: 51, l: 41, c: 43, v: 42 },
  { o: 43, h: 49, l: 36, c: 46, v: 55 },
  { o: 46, h: 52, l: 42, c: 50, v: 26 },
  { o: 50, h: 55, l: 46, c: 53, v: 24 },
  { o: 53, h: 56, l: 48, c: 50, v: 21 },
  { o: 50, h: 54, l: 47, c: 52, v: 26 },
];

const DexKioskThumbnailPreview: React.FC = () => (
  <div
    aria-hidden="true"
    className="absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(110,93,255,0.28),transparent_55%),linear-gradient(180deg,#0f1126_0%,#090a18_100%)] overflow-hidden pointer-events-none select-none group-hover:scale-105 transition-transform duration-300"
  >
    <div className="absolute inset-x-2.5 top-8 -bottom-2 rounded-t-xl bg-[#121324] text-[#eef0ff] border border-indigo-300/25 shadow-[0_8px_30px_rgba(5,6,20,0.75)] flex overflow-hidden">
      {/* Slim Left Sidebar (#171931) */}
      <div className="w-7 sm:w-8 shrink-0 bg-[#171931] border-r border-indigo-300/15 py-1.5 flex flex-col items-center justify-between">
      <div className="w-4.5 h-4.5 rounded-md overflow-hidden border border-indigo-300/30 bg-[#202344]">
        <img
          src="/assets/aistudio/cerria_logo.webp"
          alt=""
          className="w-full h-full object-cover"
        />
      </div>
      <div className="flex flex-col items-center gap-1.5">
        <div className="relative w-5 h-5 rounded-md bg-[#6e5dff]/30 border border-[#8b7eff]/60 flex items-center justify-center text-white">
          <span className="absolute -left-[6px] top-1 bottom-1 w-[2px] rounded-r bg-[#8b7eff]" />
          <TrendingUp className="w-2.5 h-2.5" />
        </div>
        <div className="w-5 h-5 rounded-md flex items-center justify-center text-[#8c92b8]">
          <Store className="w-2.5 h-2.5" />
        </div>
        <div className="w-5 h-5 rounded-md flex items-center justify-center text-[#8c92b8]">
          <Compass className="w-2.5 h-2.5" />
        </div>
        <div className="w-5 h-5 rounded-md flex items-center justify-center text-[#8c92b8]">
          <Wallet className="w-2.5 h-2.5" />
        </div>
      </div>
      <div className="w-4.5 h-4.5 rounded-md bg-[#1f2242] border border-indigo-300/15 flex items-center justify-center text-[#c7cbef]">
        <RefreshCw className="w-2.5 h-2.5" />
      </div>
    </div>

    {/* Main DEX Workspace */}
    <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      {/* Top Header */}
      <div className="shrink-0 h-6 px-2.5 border-b border-indigo-300/12 bg-[#121324] flex items-center justify-between gap-2">
        <span className="text-[9px] sm:text-[10px] font-bold tracking-tight text-white truncate">
          Trade &amp; Chart
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <div className="h-3.5 px-1.5 rounded bg-[#1a1c36] border border-indigo-300/15 flex items-center gap-1 text-[6.5px] text-[#6f759c]">
            <Search className="w-2 h-2 text-[#8c92b8]" />
            <span>Search token...</span>
          </div>
          <span className="h-3.5 px-1.5 rounded bg-[#6e5dff] text-white text-[6.5px] font-bold inline-flex items-center">
            Go
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 h-3.5 px-1.5 rounded bg-indigo-500/15 border border-indigo-400/35 text-[#c4b5fd] text-[6.5px] font-bold">
            <span className="w-1 h-1 rounded-full bg-[#67e8f9]" />
            Mainnet
          </span>
          <span className="h-3.5 px-1.5 rounded bg-[#1a1c36] border border-indigo-300/20 text-[#eef0ff] text-[6.5px] font-semibold inline-flex items-center">
            9vPH...3oMT
          </span>
        </div>
      </div>

      {/* Category & Telemetry Toolbar */}
      <div className="shrink-0 px-2.5 py-1.5 border-b border-indigo-300/10 bg-[#15172e] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          <span className="px-1.5 py-0.5 rounded bg-[#6e5dff] text-white text-[6.5px] font-semibold whitespace-nowrap">
            xStocks (RWA)
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#1a1c36] text-[#8c92b8] text-[6.5px] font-semibold whitespace-nowrap">
            Solana
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#6e5dff]/22 border border-[#8b7eff]/55 text-white text-[6.5px] font-semibold">
            TSLAx
          </span>
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#1a1c36] border border-indigo-300/12 text-[#c7cbef] text-[6.5px]">
            NVDAx
          </span>
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#1a1c36] border border-indigo-300/12 text-[#c7cbef] text-[6.5px]">
            GOOGLx
          </span>
        </div>
        <div className="flex items-center gap-2 text-[7px] font-mono tabular-nums shrink-0">
          <span className="font-bold text-white">$361.99</span>
          <span className="font-semibold text-rose-400">-1.45%</span>
        </div>
      </div>

      {/* 2-Column Body: Candlestick Chart Left + Jupiter Swap Right */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_33%]">
        {/* Left Chart Column */}
        <div className="min-w-0 p-2 border-r border-indigo-300/10 bg-[#121324] flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-1 text-[6.5px] tabular-nums">
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-bold text-white">TSLAx / USDC</span>
              <span className="text-[#c4b5fd]">· Tesla xStock</span>
            </div>
            <div className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#1a1c36] border border-indigo-300/12 text-[6px]">
              <span className="px-1 rounded text-[#8c92b8]">5m</span>
              <span className="px-1 rounded text-[#8c92b8]">15m</span>
              <span className="px-1 rounded bg-[#6e5dff] text-white font-bold">1H</span>
              <span className="px-1 rounded text-[#8c92b8]">1D</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 rounded-lg bg-[#14162c] border border-indigo-300/15 p-1 flex flex-col">
            <svg viewBox="0 0 240 105" className="w-full h-full block">
              {[14, 34, 54, 74].map((y) => (
                <line
                  key={y}
                  x1="4"
                  y1={y}
                  x2="202"
                  y2={y}
                  stroke="rgba(165,180,252,0.1)"
                  strokeWidth="0.7"
                />
              ))}
              <line
                x1="4"
                y1="80"
                x2="202"
                y2="80"
                stroke="rgba(165,180,252,0.14)"
                strokeWidth="0.7"
              />
              {DEX_PREVIEW_CANDLES.map((c, idx) => {
                const x = 10 + idx * 10.6;
                const bull = c.c >= c.o;
                const col = bull ? '#10b981' : '#f43f5e';
                const toY = (val: number) => 76 - ((val - 34) / 44) * 64;
                const yH = toY(c.h);
                const yL = toY(c.l);
                const yO = toY(c.o);
                const yC = toY(c.c);
                const bodyTop = Math.min(yO, yC);
                const bodyH = Math.max(2, Math.abs(yC - yO));
                const volH = Math.max(2, (c.v / 80) * 18);
                return (
                  <g key={idx}>
                    <line x1={x} y1={yH} x2={x} y2={yL} stroke={col} strokeWidth="1" />
                    <rect x={x - 2.6} y={bodyTop} width="5.2" height={bodyH} rx="0.6" fill={col} />
                    <rect
                      x={x - 2.6}
                      y={101 - volH}
                      width="5.2"
                      height={volH}
                      rx="0.6"
                      fill={bull ? 'rgba(16,185,129,0.34)' : 'rgba(244,63,94,0.34)'}
                    />
                  </g>
                );
              })}
              <line
                x1="4"
                y1="50"
                x2="202"
                y2="50"
                stroke="#f43f5e"
                strokeWidth="0.75"
                strokeDasharray="2.5 2.5"
              />
              <rect x="204" y="44" width="33" height="12" rx="2.5" fill="#f43f5e" />
              <text
                x="220.5"
                y="52.3"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="6"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                $361.99
              </text>
            </svg>
          </div>
        </div>

        {/* Right Midnight Ungu-Biru Swap Column */}
        <div className="p-2 bg-gradient-to-b from-[#23204a] via-[#171834] to-[#121326] flex flex-col gap-1.5">
          {/* Momentum Card */}
          <div className="p-1.5 rounded-lg bg-[#1a1c38]/90 border border-indigo-300/15 space-y-1">
            <div className="flex items-center justify-between text-[6px] tabular-nums">
              <span className="text-rose-400 font-semibold">24h -1.4%</span>
              <span className="text-[#67e8f9] font-semibold">50% Buy</span>
            </div>
            <div className="h-1 rounded-full bg-rose-500/35 overflow-hidden">
              <div className="h-full w-1/2 bg-gradient-to-r from-[#6e5dff] to-[#67e8f9]" />
            </div>
          </div>

          {/* Jupiter Swap Widget Mini */}
          <div className="flex-1 min-h-0 p-1.5 rounded-lg bg-[#1a1c38]/95 border border-indigo-300/18 flex flex-col justify-between gap-1">
            <div className="flex items-center justify-between text-[6.5px] font-bold text-white">
              <span>Cerria × Jupiter</span>
              <span className="text-[#c4b5fd] font-mono">SOL</span>
            </div>
            <div className="p-1.5 rounded-md bg-[#121324] border border-indigo-300/12 flex items-center justify-between text-[6.5px]">
              <span className="px-1 py-0.5 rounded bg-[#202344] text-white font-semibold">USDC</span>
              <span className="font-mono font-bold text-white">0.00</span>
            </div>
            <div className="mx-auto w-3.5 h-3.5 rounded-full bg-[#23264a] border border-indigo-300/20 flex items-center justify-center text-[#a5b4fc]">
              <ArrowUpDown className="w-2 h-2" />
            </div>
            <div className="p-1.5 rounded-md bg-[#121324] border border-indigo-300/12 flex items-center justify-between text-[6.5px]">
              <span className="px-1 py-0.5 rounded bg-[#202344] text-white font-semibold">TSLAx</span>
              <span className="font-mono font-bold text-white">0.00</span>
            </div>
            <div className="h-4 rounded-md bg-[#6e5dff] text-white text-[6.5px] font-bold flex items-center justify-center">
              Swap
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  </div>
);

export const CityTransitKioskModal: React.FC<CityTransitKioskModalProps> = ({
  isOpen,
  originStationId,
  worldMode,
  hasOwnedHouse,
  publicApartments = [],
  onClose,
  onConfirmEnterDestination,
  onVisitPublicApartment,
  onEnterMyHouseStudio,
  onOpenHouseCatalog,
  onOpenShopAndExchange,
  cafeJobStatus = null,
  onEnterGlasshouseCafe,
  missionTargetStationId = null,
  missionAcceptedStationIds,
  missionTitle = null,
  activeCitizenJob = { kind: 'none' },
  npcClosenessStore,
  onStartCitizenJob,
  onStartEcoCleanupJob,
  onStartExpressDeliveryJob,
  onCancelCitizenJob,
}) => {
  void worldMode;
  void hasOwnedHouse;
  void onEnterMyHouseStudio;
  void onOpenHouseCatalog;
  const [levelView, setLevelView] = useState<
    'grid' | 'browser' | 'publicApartments' | 'jobs'
  >('grid');
  const [selectedApartmentId, setSelectedApartmentId] = useState<string>('');
  const [apartmentSearchQuery, setApartmentSearchQuery] = useState<string>('');
  const [jobCategoryFilter, setJobCategoryFilter] = useState<CitizenJobCategory>('all');
  const [jobSearchQuery, setJobSearchQuery] = useState<string>('');
  const [selectedJobId, setSelectedJobId] = useState<KioskJobId>('cafe_glasshouse');
  const [kioskThumbnails, setKioskThumbnails] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      const winStore = window as unknown as {
        __CERRIA_KIOSK_THUMBNAILS__?: Record<string, string>;
      };
      return winStore.__CERRIA_KIOSK_THUMBNAILS__ ?? {};
    }
    return {};
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncThumbnails = () => {
      const winStore = window as unknown as {
        __CERRIA_KIOSK_THUMBNAILS__?: Record<string, string>;
      };
      if (winStore.__CERRIA_KIOSK_THUMBNAILS__) {
        setKioskThumbnails({ ...winStore.__CERRIA_KIOSK_THUMBNAILS__ });
      }
    };
    syncThumbnails();
    window.addEventListener('kiosk-thumbnails-ready', syncThumbnails);
    return () => {
      window.removeEventListener('kiosk-thumbnails-ready', syncThumbnails);
    };
  }, []);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const winStore = window as unknown as {
      __CERRIA_KIOSK_THUMBNAILS__?: Record<string, string>;
    };
    const store = winStore.__CERRIA_KIOSK_THUMBNAILS__;
    if (store) {
      setKioskThumbnails({ ...store });
    }
    const requiredDistrictKeys: CityTransitStationId[] = [
      'central_plaza',
      'central_park',
      'glasshouse_cafe',
      'grand_casino',
      'beach_club',
      'beachfront_harbor',
      'kai_fish_market',
      'north_residence',
      'south_residence',
    ];
    const hasAllDistrictSnapshots =
      store?._version === '2026_12_v5_cinematic_hd' &&
      Boolean(store?.travel_districts) &&
      Boolean(store?.shop_exchange) &&
      Boolean(store?.jobs_cafe) &&
      Boolean(store?.spring_villa_exterior) &&
      requiredDistrictKeys.every((key) => Boolean(store?.[key]));
    if (hasAllDistrictSnapshots) return;
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('request-kiosk-thumbnails'));
    }, 40);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  const [browserSectionTitle, setBrowserSectionTitle] = useState<string>('TRAVEL & DISTRICTS');
  const [selectedStationId, setSelectedStationId] = useState<CityTransitStationId>('central_plaza');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showRecentOnly, setShowRecentOnly] = useState<boolean>(false);
  const travelDistrictDestinations = useMemo(() => getTravelDistrictDestinations(), []);
  const [recentStationIds, setRecentStationIds] = useState<CityTransitStationId[]>(() => {
    const validIds = new Set(getTravelDistrictDestinations().map((d) => d.id));
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(RECENT_STATIONS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const cleaned = parsed.filter(
              (id): id is CityTransitStationId =>
                typeof id === 'string' && validIds.has(id as CityTransitStationId),
            );
            if (cleaned.length > 0) return cleaned;
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    return ['central_plaza', 'central_park', 'beachfront_harbor'];
  });

  const activeOriginId: CityTransitStationId = originStationId;
  const originSpec = getCityTransitDestinationById(activeOriginId);

  const missionStationSet = useMemo(() => {
    const set = new Set<CityTransitStationId>();
    if (missionTargetStationId) set.add(missionTargetStationId);
    if (missionAcceptedStationIds) {
      for (const id of missionAcceptedStationIds) set.add(id);
    }
    return set;
  }, [missionTargetStationId, missionAcceptedStationIds]);

  const primaryMissionDest = useMemo(
    () => (missionTargetStationId ? getCityTransitDestinationById(missionTargetStationId) : null),
    [missionTargetStationId],
  );

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setApartmentSearchQuery('');
      setJobCategoryFilter('all');
      setJobSearchQuery('');
      setShowRecentOnly(false);
      const validMissionTarget =
        missionTargetStationId &&
        missionTargetStationId !== activeOriginId &&
        travelDistrictDestinations.some((d) => d.id === missionTargetStationId)
          ? missionTargetStationId
          : null;
      if (validMissionTarget) {
        setLevelView('browser');
        setBrowserSectionTitle('TRAVEL & DISTRICTS');
        setSelectedStationId(validMissionTarget);
        if (typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            const row = document.querySelector(
              `[data-transit-destination-row="${validMissionTarget}"]`,
            );
            row?.scrollIntoView({ block: 'nearest' });
          });
        }
      } else {
        setLevelView('grid');
        const defaultTarget: CityTransitStationId =
          activeOriginId === 'central_plaza' ? 'beachfront_harbor' : 'central_plaza';
        setSelectedStationId(defaultTarget);
      }
      if (publicApartments.length > 0) {
        setSelectedApartmentId(publicApartments[0].id);
      }
    }
    // Only reset navigation state when modal opens, origin changes, or mission target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeOriginId, missionTargetStationId]);

  useEffect(() => {
    if (!isOpen || publicApartments.length === 0) return;
    setSelectedApartmentId((prev) =>
      prev && publicApartments.some((apt) => apt.id === prev) ? prev : publicApartments[0].id,
    );
  }, [isOpen, publicApartments]);

  const recordRecentStation = (stationId: CityTransitStationId) => {
    setRecentStationIds((prev) => {
      const next = [stationId, ...prev.filter((id) => id !== stationId)].slice(0, 5);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(RECENT_STATIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const filteredDestinations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return travelDistrictDestinations.filter((dest) => {
      if (showRecentOnly && !recentStationIds.includes(dest.id)) {
        return false;
      }
      if (!q) return true;
      return (
        dest.title.toLowerCase().includes(q) ||
        dest.shortTitle.toLowerCase().includes(q) ||
        dest.tag.toLowerCase().includes(q) ||
        dest.description.toLowerCase().includes(q)
      );
    }).map((dest) => {
      const liveSnap = kioskThumbnails[dest.id];
      return liveSnap
        ? { ...dest, heroImageUrl: liveSnap, thumbnailUrl: liveSnap }
        : dest;
    });
  }, [travelDistrictDestinations, searchQuery, showRecentOnly, recentStationIds, kioskThumbnails]);

  const districtDestinationCount = travelDistrictDestinations.length;

  const selectedDestination: CityTransitDestinationSpec = useMemo(() => {
    const found = filteredDestinations.find((d) => d.id === selectedStationId);
    if (found) return found;
    if (filteredDestinations.length > 0) return filteredDestinations[0];
    const fallback = getCityTransitDestinationById(selectedStationId);
    const liveSnap = kioskThumbnails[fallback.id];
    return liveSnap
      ? { ...fallback, heroImageUrl: liveSnap, thumbnailUrl: liveSnap }
      : fallback;
  }, [filteredDestinations, selectedStationId, kioskThumbnails]);

  const filteredPublicApartments = useMemo(() => {
    const q = apartmentSearchQuery.trim().toLowerCase();
    if (!q) return publicApartments;
    return publicApartments.filter(
      (apt) =>
        apt.title.toLowerCase().includes(q) ||
        apt.shortTitle.toLowerCase().includes(q) ||
        apt.ownerName.toLowerCase().includes(q) ||
        apt.styleLabel.toLowerCase().includes(q) ||
        apt.description.toLowerCase().includes(q),
    );
  }, [publicApartments, apartmentSearchQuery]);

  const selectedPublicApartment: PublicApartmentEntry | null = useMemo(() => {
    const found = filteredPublicApartments.find((a) => a.id === selectedApartmentId);
    return found ?? filteredPublicApartments[0] ?? publicApartments[0] ?? null;
  }, [filteredPublicApartments, selectedApartmentId, publicApartments]);

  const effectiveClosenessStore = useMemo(
    () => npcClosenessStore ?? createEmptyNpcClosenessStore(),
    [npcClosenessStore],
  );

  const jobAccessMap = useMemo(() => {
    const map = new Map<KioskJobId, ReturnType<typeof evaluateJobSocialAccess>>();
    for (const job of CITIZEN_JOB_CATALOG) {
      map.set(job.id, evaluateJobSocialAccess(effectiveClosenessStore, job));
    }
    return map;
  }, [effectiveClosenessStore]);

  const availableJobs = useMemo(
    () => CITIZEN_JOB_CATALOG.filter((job) => Boolean(jobAccessMap.get(job.id)?.isPublicJob)),
    [jobAccessMap],
  );

  const filteredJobs = useMemo(() => {
    const q = jobSearchQuery.trim().toLowerCase();
    const matched = availableJobs.filter((job) => {
      if (jobCategoryFilter !== 'all' && job.category !== jobCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.shortTitle.toLowerCase().includes(q) ||
        job.employerName.toLowerCase().includes(q) ||
        job.districtLabel.toLowerCase().includes(q) ||
        job.categoryLabel.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q)
      );
    });
    // Sort: Public open jobs first (Cafe Glasshouse & Eco Cleanup), then unlocked NPC contracts (VIP -> Regular -> Starter)
    const tierOrder = { public: 0, vip: 1, regular: 2, starter: 3, locked: 4 } as const;
    return [...matched].sort((a, b) => {
      const accA = jobAccessMap.get(a.id);
      const accB = jobAccessMap.get(b.id);
      const pubA = accA?.isPublicJob ? 0 : 1;
      const pubB = accB?.isPublicJob ? 0 : 1;
      if (pubA !== pubB) return pubA - pubB;
      const rankA = accA ? tierOrder[accA.contractTier] : 5;
      const rankB = accB ? tierOrder[accB.contractTier] : 5;
      return rankA - rankB;
    });
  }, [availableJobs, jobAccessMap, jobCategoryFilter, jobSearchQuery]);

  const selectedJob: CitizenJobCatalogEntry = useMemo(() => {
    const found = filteredJobs.find((job) => job.id === selectedJobId);
    if (found) return found;
    if (filteredJobs.length > 0) return filteredJobs[0];
    if (availableJobs.length > 0) return availableJobs[0];
    return CITIZEN_JOB_CATALOG[0];
  }, [availableJobs, filteredJobs, selectedJobId]);

  const activeJobHudSummary = useMemo(
    () => formatJobTrackerHudSummary(activeCitizenJob, Date.now()),
    [activeCitizenJob],
  );

  const resolveJobThumbnail = (job: CitizenJobCatalogEntry): string | null => {
    for (const key of job.thumbnailKeys) {
      if (kioskThumbnails[key]) return kioskThumbnails[key];
    }
    return (
      kioskThumbnails.central_plaza ||
      kioskThumbnails.travel_districts ||
      job.fallbackImageUrl ||
      null
    );
  };

  const getJobAccentStyles = (accent: CitizenJobAccentColor) => {
    switch (accent) {
      case 'cyan':
        return {
          rowActive: 'bg-cyan-500/18 border-cyan-400/70 ring-1 ring-cyan-400/35',
          text: 'text-cyan-300',
          borderLeft: 'border-l-cyan-400',
          cta: 'bg-cyan-400 hover:bg-cyan-300 text-slate-950',
        };
      case 'rose':
        return {
          rowActive: 'bg-rose-500/18 border-rose-400/70 ring-1 ring-rose-400/35',
          text: 'text-rose-300',
          borderLeft: 'border-l-rose-400',
          cta: 'bg-rose-400 hover:bg-rose-300 text-slate-950',
        };
      case 'violet':
        return {
          rowActive: 'bg-violet-500/18 border-violet-400/70 ring-1 ring-violet-400/35',
          text: 'text-violet-300',
          borderLeft: 'border-l-violet-400',
          cta: 'bg-violet-400 hover:bg-violet-300 text-slate-950',
        };
      case 'amber':
        return {
          rowActive: 'bg-amber-500/18 border-amber-400/70 ring-1 ring-amber-400/35',
          text: 'text-amber-300',
          borderLeft: 'border-l-amber-400',
          cta: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
        };
      case 'sky':
        return {
          rowActive: 'bg-sky-500/18 border-sky-400/70 ring-1 ring-sky-400/35',
          text: 'text-sky-300',
          borderLeft: 'border-l-sky-400',
          cta: 'bg-sky-400 hover:bg-sky-300 text-slate-950',
        };
      case 'emerald':
      default:
        return {
          rowActive: 'bg-emerald-500/18 border-emerald-400/70 ring-1 ring-emerald-400/35',
          text: 'text-emerald-300',
          borderLeft: 'border-l-emerald-400',
          cta: 'bg-emerald-400 hover:bg-emerald-300 text-slate-950',
        };
    }
  };

  if (!isOpen) return null;

  const isAlreadyAtSelected = selectedDestination.id === activeOriginId;

  const handleOpenTravelBrowser = () => {
    soundEngine.playUiClick();
    setBrowserSectionTitle('TRAVEL & DISTRICTS');
    setSearchQuery('');
    setShowRecentOnly(false);
    const defaultDistrict: CityTransitStationId =
      activeOriginId === 'central_plaza' ? 'beachfront_harbor' : 'central_plaza';
    setSelectedStationId(defaultDistrict);
    setLevelView('browser');
  };

  const handleOpenPublicApartmentsBrowser = () => {
    soundEngine.playUiTabSwitch(1);
    setBrowserSectionTitle('PUBLIC APARTMENTS · OPEN RESIDENCES');
    setApartmentSearchQuery('');
    if (publicApartments.length > 0) {
      setSelectedApartmentId(publicApartments[0].id);
    }
    setLevelView('publicApartments');
  };

  const handleClickShopExchange = () => {
    soundEngine.playUiTabSwitch(1);
    onOpenShopAndExchange();
  };

  const handleOpenJobsBrowser = () => {
    soundEngine.playUiTabSwitch(1);
    setBrowserSectionTitle('City Jobs');
    setJobCategoryFilter('all');
    setJobSearchQuery('');
    if (
      activeCitizenJob.kind !== 'none' &&
      availableJobs.some((job) => job.id === activeCitizenJob.kind)
    ) {
      setSelectedJobId(activeCitizenJob.kind);
    }
    setLevelView('jobs');
  };

  const handleEnterCafeGlasshouseJob = () => {
    soundEngine.playUiConfirm();
    if (onEnterGlasshouseCafe) {
      onEnterGlasshouseCafe();
    } else {
      onClose();
      window.dispatchEvent(new CustomEvent('enter-glasshouse-cafe'));
    }
  };

  const handleLaunchSelectedJob = (job: CitizenJobCatalogEntry) => {
    const access = jobAccessMap.get(job.id);
    if (access && !access.isUnlocked) {
      soundEngine.playUiClick();
      setBrowserSectionTitle('TRAVEL & DISTRICTS');
      setSelectedStationId(access.employerTransitStationId);
      setLevelView('browser');
      return;
    }
    if (job.id === 'cafe_glasshouse') {
      handleEnterCafeGlasshouseJob();
      return;
    }
    soundEngine.playUiConfirm();
    if (onStartCitizenJob) {
      onStartCitizenJob(job.id);
    } else if (job.id === 'eco_cleanup') {
      onStartEcoCleanupJob?.();
    } else if (job.id === 'express_delivery') {
      onStartExpressDeliveryJob?.();
    }
    onClose();
  };

  const handleConfirmEnter = () => {
    if (isAlreadyAtSelected) return;
    soundEngine.playUiConfirm();
    recordRecentStation(selectedDestination.id);
    onConfirmEnterDestination(selectedDestination);
  };

  const headerTitle =
    levelView === 'grid' ? 'City Transit & Services Kiosk' : browserSectionTitle;

  const headerSubtitle = `Station: ${originSpec.title}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="City Transit Self-Service Kiosk"
      data-teleport-kiosk-modal="true"
      data-transit-kiosk-level={levelView}
      className="cerria-backdrop-fade fixed inset-0 z-[105] flex items-center justify-center p-2.5 sm:p-5 bg-black/25 pointer-events-auto select-none"
      onClick={() => {
        soundEngine.playUiPanelClose();
        onClose();
      }}
    >
      <TabletDeviceMockupShell
        appLabel="TRANSIT OS"
        title={headerTitle}
        subtitle={headerSubtitle}
        headerIcon={<TrainFront className="w-5 h-5" aria-hidden="true" />}
        surfaceVariant="cerria_frosted"
        maxWidthClass="max-w-[960px]"
        heightClass="h-[min(560px,88vh)]"
        onClose={onClose}
        closeAriaLabel="Close City Transit Kiosk"
        closeButtonProps={{ 'data-teleport-kiosk-close': 'true' }}
        backButton={
          levelView !== 'grid' ? (
            <button
              type="button"
              data-transit-kiosk-back="true"
              onClick={() => {
                soundEngine.playUiTabSwitch(-1);
                setLevelView('grid');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 font-semibold text-xs uppercase tracking-wide cursor-pointer active:scale-95 transition-[transform,background-color,border-color] duration-150 shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : undefined
        }
        headerRight={
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-semibold uppercase tracking-wide text-white/85 whitespace-nowrap">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span>{originSpec.title}</span>
          </div>
        }
        footer={
          levelView === 'browser' ? (
            <div className="px-4 sm:px-5 py-3 bg-white/[0.04] border-t border-white/[0.12] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-transit-recent-filter="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowRecentOnly((prev) => !prev);
                  }}
                  className={`px-4 py-1.5 rounded-full border font-bold text-xs uppercase tracking-wide cursor-pointer transition-all ${
                    showRecentOnly
                      ? 'bg-sky-500 border-sky-400 text-white shadow-sm'
                      : 'bg-white/10 hover:bg-white/15 border-white/15 text-white/85'
                  }`}
                >
                  RECENT ({recentStationIds.length})
                </button>
                {showRecentOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setShowRecentOnly(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-[11px] font-bold uppercase cursor-pointer transition-colors"
                  >
                    SHOW ALL
                  </button>
                )}
              </div>

              <div className="w-full sm:w-64">
                <input
                  type="text"
                  data-transit-search-input="true"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stations..."
                  aria-label="Search transit destinations"
                  className="w-full px-4 py-1.5 rounded-full bg-white/10 border border-white/15 focus:border-sky-400/70 focus:bg-white/15 focus:ring-2 focus:ring-sky-400/25 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none transition-all"
                />
              </div>
            </div>
          ) : levelView === 'publicApartments' ? (
            <div className="px-4 sm:px-5 py-3 bg-white/[0.04] border-t border-white/[0.12] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/90">
                OPEN FOR PUBLIC VISITS ({filteredPublicApartments.length}) · MANAGE PRIVACY IN SMARTPHONE → MY APARTMENT
              </div>
              <div className="w-full sm:w-64">
                <input
                  type="text"
                  data-transit-public-apartment-search="true"
                  value={apartmentSearchQuery}
                  onChange={(e) => setApartmentSearchQuery(e.target.value)}
                  placeholder="Search public apartments..."
                  aria-label="Search public apartments"
                  className="w-full px-4 py-1.5 rounded-full bg-white/10 border border-white/15 focus:border-emerald-400/70 focus:bg-white/15 focus:ring-2 focus:ring-emerald-400/25 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none transition-all"
                />
              </div>
            </div>
          ) : levelView === 'jobs' ? (
            <div className="px-4 sm:px-5 py-2.5 bg-white/[0.04] border-t border-white/[0.12] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div
                role="tablist"
                aria-label="Job categories"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar"
              >
                {CITIZEN_JOB_CATEGORIES.map((cat) => {
                  const isActive = jobCategoryFilter === cat.id;
                  const count =
                    cat.id === 'all'
                      ? availableJobs.length
                      : availableJobs.filter((j) => j.category === cat.id).length;
                  if (cat.id !== 'all' && count === 0) return null;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-transit-job-category={cat.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setJobCategoryFilter(cat.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-emerald-400 border-emerald-300 text-slate-950 shadow-xs'
                          : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-white/80'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="w-full sm:w-56">
                <input
                  type="text"
                  data-transit-job-search-input="true"
                  value={jobSearchQuery}
                  onChange={(e) => setJobSearchQuery(e.target.value)}
                  placeholder="Search jobs, NPCs, districts..."
                  aria-label="Search citizen jobs"
                  className="w-full px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 focus:border-emerald-400/70 focus:bg-white/15 focus:ring-2 focus:ring-emerald-400/25 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none transition-all"
                />
              </div>
            </div>
          ) : undefined
        }
      >
        {levelView === 'grid' ? (
          <div key="kiosk-view-grid" className="cerria-tab-enter flex-1 min-h-0 flex flex-col p-3.5 sm:p-4 overflow-y-auto sm:overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:grid-rows-2 gap-3 flex-1 min-h-0">
              {/* CARD 1: TRAVEL & DISTRICTS (Top-Left) */}
              <button
                type="button"
                data-transit-card="travel_districts"
                data-teleport-option="safezone"
                onClick={handleOpenTravelBrowser}
                className="group relative min-h-[144px] sm:min-h-0 rounded-2xl bg-slate-900/70 border border-white/15 shadow-md hover:border-sky-400/60 hover:shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                {kioskThumbnails.travel_districts ? (
                  <img
                    src={kioskThumbnails.travel_districts}
                    alt="Travel & Districts"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 animate-pulse" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-3 flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-500/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                    THE CITY NETWORK
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white border border-white/20 text-[10px] font-bold uppercase">
                    {districtDestinationCount} DISTRICTS
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                    TRAVEL &amp; DISTRICTS
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-slate-200/90 line-clamp-2">
                    Fast-travel by City Tram across Cerria districts.
                  </p>
                </div>
              </button>

              {/* CARD 2: PUBLIC APARTMENT (Top-Right) */}
              <button
                type="button"
                data-transit-card="public_apartment"
                onClick={handleOpenPublicApartmentsBrowser}
                className="group relative min-h-[144px] sm:min-h-0 rounded-2xl bg-slate-900/70 border border-white/15 shadow-md hover:border-emerald-400/60 hover:shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                <img
                  src={
                    kioskThumbnails.spring_villa_exterior ||
                    '/assets/outfit/thumbs/house__spring_courtyard_villa.webp?v=20261203v3'
                  }
                  alt="Spring Villa Exterior"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                    OPEN RESIDENCES
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white border border-white/20 text-[10px] font-bold uppercase">
                    {publicApartments.length} PUBLIC
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                    PUBLIC APARTMENT
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-slate-200/90 line-clamp-2">
                    Tour open public apartments and model residences.
                  </p>
                </div>
              </button>

              {/* CARD 3: DEX & MARKETPLACE (Bottom-Left) */}
              <button
                type="button"
                data-transit-card="shop_exchange"
                onClick={handleClickShopExchange}
                className="group relative min-h-[144px] sm:min-h-0 rounded-2xl bg-[#121324] border border-indigo-300/20 shadow-md hover:border-[#8b7eff]/70 hover:shadow-[0_12px_30px_rgba(110,93,255,0.25)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                <DexKioskThumbnailPreview />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090a16]/95 via-[#090a16]/35 to-[#090a16]/10" />

                <div className="relative z-10 p-3 flex items-center justify-between gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/90 text-slate-950 text-[9.5px] font-bold uppercase tracking-wider shadow-xs truncate">
                    CRYPTO &amp; DEX
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900/80 text-white border border-white/20 text-[9.5px] font-bold uppercase shrink-0">
                    SOLANA / RESPITE
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base font-extrabold uppercase tracking-tight text-white">
                    DEX &amp; MARKETPLACE
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-200/90 line-clamp-2">
                    Live CoinGecko candlestick charts, Jupiter Solana swaps &amp; city marketplace.
                  </p>
                  <div className="mt-1.5 text-[9.5px] font-semibold text-emerald-300/90">
                    Powered by CoinGecko
                  </div>
                </div>
              </button>

              {/* CARD 4: JOBS (Bottom-Right) */}
              <button
                type="button"
                data-transit-card="jobs"
                onClick={handleOpenJobsBrowser}
                className="group relative min-h-[144px] sm:min-h-0 rounded-2xl bg-slate-900/70 border border-white/15 shadow-md hover:border-emerald-400/60 hover:shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                {(kioskThumbnails.jobs_cafe || kioskThumbnails.glasshouse_cafe || kioskThumbnails.cafe_glasshouse) ? (
                  <img
                    src={
                      kioskThumbnails.jobs_cafe ||
                      kioskThumbnails.glasshouse_cafe ||
                      kioskThumbnails.cafe_glasshouse
                    }
                    alt="Citizen Jobs - Cafe Glasshouse"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 animate-pulse" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-3 flex items-center justify-between gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs truncate">
                    PUBLIC OPEN JOBS
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white border border-white/20 text-[10px] font-bold uppercase shrink-0 tabular-nums">
                    {activeCitizenJob.kind !== 'none'
                      ? 'SHIFT ACTIVE'
                      : cafeJobStatus?.workerName
                        ? 'ON SHIFT'
                        : '2 OPEN'}
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                    JOBS
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-slate-200/90 line-clamp-2">
                    2 public jobs open · Meet citizens to unlock more in Contacts.
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : levelView === 'jobs' ? (
          /* =================================================================
             JOBS MASTER-DETAIL BROWSER (9 CITIZEN JOBS + CATEGORY FILTERS)
             ================================================================= */
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col md:flex-row">
            {/* LEFT SIDEBAR (~35% WIDTH): ACTIVE SHIFT BANNER + JOB LIST */}
            <div
              data-transit-jobs-sidebar="true"
              className="w-full md:w-[35%] h-[165px] md:h-full md:min-h-0 overflow-y-auto border-b md:border-b-0 md:border-r border-white/[0.12] bg-white/[0.03] p-3 space-y-2"
            >
              {activeCitizenJob.kind !== 'none' && activeJobHudSummary.active && (
                <div
                  data-transit-active-job-banner={activeCitizenJob.kind}
                  className="p-2.5 rounded-xl bg-emerald-500/14 border border-emerald-400/40 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 truncate">
                      Active · {activeJobHudSummary.badgeLabel}
                    </div>
                    <div className="text-[11px] text-white/80 truncate mt-0.5">
                      {activeJobHudSummary.headline}
                    </div>
                  </div>
                  {onCancelCitizenJob && (
                    <button
                      type="button"
                      data-transit-cancel-job="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onCancelCitizenJob();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}

              {filteredJobs.length === 0 ? (
                <div className="p-4 text-center text-xs font-semibold text-white/55">
                  No jobs match your filter.
                </div>
              ) : (
                filteredJobs.map((job) => {
                  const isSelected = selectedJob.id === job.id;
                  const isRunning = activeCitizenJob.kind === job.id;
                  const thumb = resolveJobThumbnail(job);
                  const accent = getJobAccentStyles(job.accentColor);
                  const access = jobAccessMap.get(job.id);
                  const isLocked = access ? !access.isUnlocked : false;
                  return (
                    <button
                      key={job.id}
                      type="button"
                      data-transit-job-card={job.id}
                      data-transit-job-locked={isLocked ? 'true' : 'false'}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedJobId(job.id);
                      }}
                      className={`w-full p-2.5 rounded-xl flex items-center gap-2.5 text-left transition-all cursor-pointer border ${
                        isSelected
                          ? `${accent.rowActive} shadow-sm`
                          : isLocked
                            ? 'bg-white/[0.03] hover:bg-white/[0.07] border-white/8 opacity-75'
                            : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10'
                      }`}
                    >
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-slate-900 border border-white/12">
                        {thumb && (
                          <img
                            src={thumb}
                            alt={job.shortTitle}
                            className={`w-full h-full object-cover ${isLocked ? 'grayscale brightness-50' : ''}`}
                          />
                        )}
                        {isLocked && (
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55">
                            <Lock className="w-4 h-4 text-amber-300" aria-hidden="true" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">
                            {job.shortTitle}
                          </span>
                          <span
                            className={`text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                              isLocked ? 'text-white/45' : accent.text
                            }`}
                          >
                            {access ? access.scaledPayRangeLabel : job.payRangeLabel}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-white/65 truncate mt-0.5">
                          {job.employerName} · {job.districtLabel}
                        </div>
                        <div className="text-[10px] font-semibold uppercase tracking-wide mt-0.5 flex items-center justify-between gap-2">
                          <span
                            className={
                              isLocked
                                ? 'text-amber-300/85'
                                : access?.contractTier === 'vip'
                                  ? 'text-amber-300'
                                  : access?.contractTier === 'regular'
                                    ? 'text-sky-300'
                                    : access?.isPublicJob
                                      ? 'text-emerald-300'
                                      : 'text-white/55'
                            }
                          >
                            {access?.contractBadgeLabel ?? job.categoryLabel}
                          </span>
                          {isRunning && (
                            <span className="text-emerald-300 font-bold">In Progress</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}

              <p className="px-1 pt-1 text-[11px] leading-snug text-white/50">
                Meet citizens around town to unlock private contracts in Contacts.
              </p>
            </div>

            {/* RIGHT SHOWCASE PANEL (~65% WIDTH): SELECTED JOB DETAILS */}
            {(() => {
              const heroThumb = resolveJobThumbnail(selectedJob);
              const accent = getJobAccentStyles(selectedJob.accentColor);
              const isThisJobActive = activeCitizenJob.kind === selectedJob.id;
              const selectedAccess = jobAccessMap.get(selectedJob.id);
              const isSelectedLocked = selectedAccess ? !selectedAccess.isUnlocked : false;
              return (
                <div
                  data-transit-selected-job-panel={selectedJob.id}
                  className="w-full md:w-[65%] flex-1 md:flex-none md:h-full md:min-h-0 relative bg-slate-900 overflow-hidden flex flex-col justify-between"
                >
                  {heroThumb ? (
                    <img
                      src={heroThumb}
                      alt={selectedJob.title}
                      className={`absolute inset-0 w-full h-full object-cover ${
                        isSelectedLocked ? 'grayscale-[45%] brightness-75' : ''
                      }`}
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/78 to-slate-950/35" />

                  {/* Top Metadata Strip (Unboxed Editorial Typography) */}
                  <div className="relative z-10 px-5 pt-4 flex items-center justify-between gap-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-white/90 truncate">
                      <span className={isSelectedLocked ? 'text-amber-300' : accent.text}>
                        {selectedAccess?.contractBadgeLabel ?? selectedJob.categoryLabel}
                      </span>
                      <span className="text-white/40 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {selectedJob.employerName} ({selectedJob.employerRole})
                      </span>
                    </div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-white/90 tabular-nums whitespace-nowrap shrink-0">
                      <span className={accent.text}>
                        {selectedAccess?.scaledPayRangeLabel ?? selectedJob.payRangeLabel}
                      </span>
                      <span className="text-white/40 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>+{selectedJob.xpReward} XP</span>
                    </div>
                  </div>

                  {/* Bottom Showcase Body */}
                  <div className="relative z-10 p-5 bg-slate-950/86 border-t border-white/10 flex flex-col gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                        District · {selectedJob.districtLabel}
                      </div>
                      <h3
                        data-transit-selected-job-title="true"
                        className="mt-0.5 text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-tight"
                      >
                        {selectedJob.title}
                      </h3>
                      <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-slate-200 leading-snug">
                        {selectedJob.description}
                      </p>
                    </div>

                    {isSelectedLocked && selectedAccess?.lockHintText ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/12 px-3.5 py-2 text-xs text-amber-100">
                        <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="text-amber-100/90 leading-snug">
                          {selectedAccess.lockHintText}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {selectedJob.stepsSummary.map((step, idx) => (
                          <div
                            key={step}
                            className="px-2.5 py-2 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] leading-snug text-slate-200/90"
                          >
                            <span className={`font-extrabold tabular-nums mr-1 ${accent.text}`}>
                              0{idx + 1}.
                            </span>
                            {step}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Primary Action Row */}
                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <div className="text-[11px] text-white/75 truncate">
                        {isSelectedLocked ? (
                          <span>
                            Meet {selectedJob.employerName} at{' '}
                            {selectedAccess?.employerDistrictHint ?? selectedJob.districtLabel}
                          </span>
                        ) : (
                          <>
                            <span className={`font-semibold ${accent.text}`}>Bonus: </span>
                            <span>{selectedJob.bonusSummary}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isThisJobActive && onCancelCitizenJob ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onCancelCitizenJob();
                            }}
                            className="px-4 py-2 rounded-full font-bold text-xs uppercase tracking-wider bg-rose-500/85 hover:bg-rose-500 text-white cursor-pointer transition-colors whitespace-nowrap"
                          >
                            Cancel Shift
                          </button>
                        ) : isSelectedLocked ? (
                          <button
                            type="button"
                            data-transit-meet-npc-btn={selectedJob.id}
                            onClick={() => handleLaunchSelectedJob(selectedJob)}
                            className="px-5 py-2 rounded-full font-extrabold text-xs uppercase tracking-wider bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md cursor-pointer active:scale-95 transition-all whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>VISIT {selectedJob.employerName.toUpperCase()}&apos;S DISTRICT</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-transit-start-job-btn={selectedJob.id}
                            onClick={() => handleLaunchSelectedJob(selectedJob)}
                            className={`px-6 py-2.5 rounded-full font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-md cursor-pointer active:scale-95 transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${accent.cta}`}
                          >
                            {selectedJob.id !== 'cafe_glasshouse' && selectedJob.id !== 'eco_cleanup' && (
                              <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {selectedJob.id === 'cafe_glasshouse'
                                ? 'ENTER CAFE >'
                                : selectedJob.id === 'eco_cleanup'
                                  ? 'START SHIFT >'
                                  : `CALL ${selectedJob.employerName.toUpperCase()} >`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : levelView === 'publicApartments' ? (
          /* =================================================================
             PUBLIC APARTMENT MASTER-DETAIL BROWSER (SAME UX AS TRAVEL)
             ================================================================= */
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col md:flex-row">
            {/* LEFT SIDEBAR (~30% WIDTH) */}
            <div
              data-transit-public-apartments-sidebar="true"
              className="w-full md:w-[30%] h-[160px] md:h-full md:min-h-0 overflow-y-auto border-b md:border-b-0 md:border-r border-white/[0.12] bg-white/[0.03] p-3 space-y-2"
            >
              {filteredPublicApartments.length === 0 ? (
                <div className="p-4 text-center text-xs font-bold uppercase text-white/50">
                  NO PUBLIC APARTMENTS FOUND
                </div>
              ) : (
                filteredPublicApartments.map((apt) => {
                  const isSelected = selectedPublicApartment?.id === apt.id;
                  return (
                    <button
                      key={apt.id}
                      type="button"
                      data-transit-public-apartment-row={apt.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedApartmentId(apt.id);
                      }}
                      className={`w-full p-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-emerald-500/20 border-emerald-400/70 ring-1 ring-emerald-400/35 shadow-sm'
                          : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10'
                      }`}
                    >
                      <img
                        src={
                          apt.id === 'public_hana_west_penthouse' && kioskThumbnails.my_house
                            ? kioskThumbnails.my_house
                            : apt.imageUrl
                        }
                        alt={apt.shortTitle}
                        className="w-11 h-11 rounded-xl object-cover shrink-0 bg-slate-900 border border-white/10"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold uppercase tracking-tight text-white truncate">
                          {apt.shortTitle}
                        </div>
                        <div className="text-[10px] text-white/60 truncate mt-0.5">
                          Host: {apt.ownerName}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                              apt.isOwnApartment
                                ? 'bg-amber-400/25 text-amber-200 border border-amber-300/35'
                                : 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/30'
                            }`}
                          >
                            {apt.tag}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* RIGHT SHOWCASE PANEL (~70% WIDTH) */}
            {selectedPublicApartment ? (
              <div className="w-full md:w-[70%] flex-1 md:flex-none md:h-full md:min-h-0 relative bg-slate-900 overflow-hidden flex flex-col justify-between">
                <img
                  src={
                    selectedPublicApartment.id === 'public_hana_west_penthouse' &&
                    kioskThumbnails.my_house
                      ? kioskThumbnails.my_house
                      : selectedPublicApartment.imageUrl
                  }
                  alt={selectedPublicApartment.title}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-4 flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/90 text-white text-xs font-bold uppercase tracking-wider shadow-sm">
                    {selectedPublicApartment.tag}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-slate-950/75 text-white/90 border border-white/15 text-[11px] font-bold uppercase shadow-sm">
                    {selectedPublicApartment.styleLabel}
                  </span>
                </div>

                <div className="relative z-10 p-5 sm:p-6 bg-slate-950/78 border-t border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                      HOST: {selectedPublicApartment.ownerName}
                    </div>
                    <h3
                      data-transit-selected-apartment-title="true"
                      className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-tight"
                    >
                      {selectedPublicApartment.title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-200 line-clamp-2 leading-snug">
                      {selectedPublicApartment.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-transit-visit-apartment-btn={selectedPublicApartment.id}
                    onClick={() => {
                      soundEngine.playUiConfirm();
                      onVisitPublicApartment?.(selectedPublicApartment);
                    }}
                    className="px-6 py-3 rounded-full font-bold text-xs sm:text-sm uppercase tracking-wider shrink-0 bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md cursor-pointer active:scale-95 transition-all"
                  >
                    VISIT APARTMENT &gt;
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full md:w-[70%] flex-1 md:flex-none md:h-full md:min-h-0 flex flex-col items-center justify-center text-center px-8 gap-2 text-white/60">
                <p className="text-sm font-bold text-white/80">No Public Player Apartments Open</p>
                <p className="text-xs text-white/55 max-w-sm leading-relaxed">
                  Only apartments with Visitor Access set to Public appear here.
                </p>
              </div>
            )}
          </div>
        ) : (
          /* =================================================================
             LEVEL 2: MASTER-DETAIL SPLIT-VIEW BROWSER
             - Left Sidebar (~30% width, scrollable)
             - Right Showcase Panel (~70% width, hero preview + ENTER >)
             ================================================================= */
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col md:flex-row">
            {/* LEFT SIDEBAR (~30% WIDTH) */}
            <div
              data-transit-sidebar="true"
              className="w-full md:w-[30%] h-[160px] md:h-full md:min-h-0 overflow-y-auto border-b md:border-b-0 md:border-r border-white/[0.12] bg-white/[0.03] p-3 space-y-2"
            >
              {filteredDestinations.length === 0 ? (
                <div className="p-4 text-center text-xs font-bold uppercase text-white/50">
                  NO MATCHING STATIONS
                </div>
              ) : (
                filteredDestinations.map((dest) => {
                  const isSelected = dest.id === selectedDestination.id;
                  const isHere = dest.id === activeOriginId;
                  const isMissionMatch = missionStationSet.has(dest.id);

                  return (
                    <button
                      key={dest.id}
                      type="button"
                      data-transit-destination-row={dest.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedStationId(dest.id);
                      }}
                      className={`w-full p-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-all cursor-pointer border ${
                        isSelected
                          ? isMissionMatch
                            ? 'bg-emerald-500/20 border-emerald-400/80 ring-1 ring-emerald-400/40 shadow-sm'
                            : 'bg-sky-500/20 border-sky-400/70 ring-1 ring-sky-400/35 shadow-sm'
                          : isMissionMatch
                            ? 'bg-emerald-500/10 hover:bg-emerald-500/18 border-emerald-400/40'
                            : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10'
                      }`}
                    >
                      {kioskThumbnails[dest.id] || dest.heroImageUrl ? (
                        <img
                          src={kioskThumbnails[dest.id] || dest.heroImageUrl}
                          alt={dest.shortTitle}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 bg-slate-900 border border-white/10"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl shrink-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border border-white/10 animate-pulse" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold uppercase tracking-tight text-white truncate">
                          {dest.shortTitle}
                        </div>
                        <div className="mt-1 flex items-center flex-wrap gap-1">
                          {isMissionMatch && !isHere && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 border border-emerald-400/50 text-[9px] font-bold uppercase">
                              MISSION
                            </span>
                          )}
                          {isHere ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 text-[9px] font-bold uppercase">
                              HERE
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-sky-500/20 text-sky-300 border border-sky-400/25">
                              {dest.tag}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* RIGHT SHOWCASE PANEL (~70% WIDTH) */}
            <div className="w-full md:w-[70%] flex-1 md:flex-none md:h-full md:min-h-0 relative bg-slate-900 overflow-hidden flex flex-col justify-between">
              {kioskThumbnails[selectedDestination.id] || selectedDestination.heroImageUrl ? (
                <img
                  src={
                    kioskThumbnails[selectedDestination.id] ||
                    selectedDestination.heroImageUrl
                  }
                  alt={selectedDestination.title}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 animate-pulse" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-slate-950/15" />

              {/* Top Badges inside Right Showcase */}
              <div className="relative z-10 p-4 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm bg-sky-500/90 text-white">
                    {selectedDestination.tag}
                  </span>
                  {missionStationSet.has(selectedDestination.id) && (
                    <span className="px-3 py-1 rounded-full bg-emerald-500/90 text-white text-xs font-bold uppercase tracking-wider shadow-sm">
                      MISSION{missionTitle ? ` · ${missionTitle}` : ''}
                    </span>
                  )}
                  {!missionStationSet.has(selectedDestination.id) &&
                    primaryMissionDest &&
                    primaryMissionDest.id !== activeOriginId && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedStationId(primaryMissionDest.id);
                          const row = document.querySelector(
                            `[data-transit-destination-row="${primaryMissionDest.id}"]`,
                          );
                          row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                        }}
                        className="px-3 py-1 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/50 text-[11px] font-bold uppercase tracking-wide shadow-sm transition-colors cursor-pointer"
                      >
                        Mission Target: {primaryMissionDest.shortTitle} ↗
                      </button>
                    )}
                </div>

                <span className="px-3 py-1 rounded-full bg-slate-950/75 text-white/90 border border-white/15 text-[11px] font-bold uppercase shadow-sm">
                  {selectedDestination.hasHalteShelter
                    ? 'RAIL TRANSIT STATION'
                    : 'STANDALONE TRANSIT KIOSK'}
                </span>
              </div>

              {/* Frosted Bottom Overlay with Title, 1-2 Line Description, and Pill ENTER > Button */}
              <div className="relative z-10 p-5 sm:p-6 bg-slate-950/78 border-t border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h3
                    data-transit-selected-title="true"
                    className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-tight"
                  >
                    {selectedDestination.title}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-200 line-clamp-2 leading-snug">
                    {selectedDestination.description}
                  </p>
                </div>

                <button
                  type="button"
                  data-teleport-kiosk-confirm="true"
                  data-transit-enter-btn={selectedDestination.id}
                  disabled={isAlreadyAtSelected}
                  onClick={handleConfirmEnter}
                  className={`px-6 py-3 rounded-full font-bold text-xs sm:text-sm uppercase tracking-wider shrink-0 transition-all ${
                    isAlreadyAtSelected
                      ? 'bg-white/15 text-slate-300 border border-white/15 cursor-not-allowed'
                      : missionStationSet.has(selectedDestination.id)
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-md cursor-pointer active:scale-95'
                        : 'bg-sky-500 hover:bg-sky-400 text-white shadow-md cursor-pointer active:scale-95'
                  }`}
                >
                  {isAlreadyAtSelected ? 'CURRENT LOCATION' : 'ENTER >'}
                </button>
              </div>
            </div>
          </div>
        )}
      </TabletDeviceMockupShell>
    </div>
  );
};
