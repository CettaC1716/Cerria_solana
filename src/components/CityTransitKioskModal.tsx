import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, MapPin, TrainFront } from 'lucide-react';
import {
  CityTransitDestinationSpec,
  CityTransitStationId,
  getCityTransitDestinationById,
  getTravelDistrictDestinations,
} from '../game/cerriaRules';
import { soundEngine } from '../game/audio';
import { TabletDeviceMockupShell } from './TabletDeviceMockupShell';

import type { HouseArchitectureStyle } from '../game/cerriaRules';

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
}

const RECENT_STATIONS_STORAGE_KEY = 'buddies_blitz_recent_transit_stations_v1';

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
    setBrowserSectionTitle('JOBS · SELECT WORKPLACE');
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
                    Fast-travel by City Tram across Central Plaza, Central Park, Beachfront Harbor, NW Fishing Lake, and Residences.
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
                  src={kioskThumbnails.my_house || '/assets/kiosk/glass_modern_interior.jpg'}
                  alt="Public Apartments"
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
                    Tour open public apartments and city model residences. Access your own apartment anytime via Smartphone &rarr; My Apartment.
                  </p>
                </div>
              </button>

              {/* CARD 3: DEX & MARKETPLACE (Bottom-Left) */}
              <button
                type="button"
                data-transit-card="shop_exchange"
                onClick={handleClickShopExchange}
                className="group relative min-h-[144px] sm:min-h-0 rounded-2xl bg-slate-900/70 border border-white/15 shadow-md hover:border-emerald-400/60 hover:shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                {kioskThumbnails.shop_exchange ? (
                  <img
                    src={kioskThumbnails.shop_exchange}
                    alt="DEX & Marketplace"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 animate-pulse" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-3 flex items-center justify-between gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/90 text-slate-950 text-[9.5px] font-bold uppercase tracking-wider shadow-xs truncate">
                    CRYPTO &amp; DEX
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900/75 text-white border border-white/20 text-[9.5px] font-bold uppercase shrink-0">
                    NEAR / RESPITE
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base font-extrabold uppercase tracking-tight text-white">
                    DEX &amp; MARKETPLACE
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-200/90 line-clamp-2">
                    Live candlestick chart, swap terminal, and player marketplace.
                  </p>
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
                    WORK &amp; EARN CERBUCKS
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white border border-white/20 text-[10px] font-bold uppercase shrink-0">
                    {cafeJobStatus
                      ? cafeJobStatus.workerName
                        ? `ON SHIFT`
                        : 'APRON FREE'
                      : '1 JOB OPEN'}
                  </span>
                </div>

                <div className="relative z-10 p-3.5 pt-0">
                  <div className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                    JOBS
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-slate-200/90 line-clamp-2">
                    Take a citizen job shift across the city to earn CerBucks &amp; XP.
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : levelView === 'jobs' ? (
          /* =================================================================
             JOBS SUB-VIEW: SAME CARD LAYOUT WITH 1 JOB (CAFE GLASSHOUSE)
             ================================================================= */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/60">
                SELECT A CITIZEN JOB TO START WORKING
              </div>
              <div className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-semibold uppercase tracking-wide text-white/80">
                1 AVAILABLE JOB
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* JOB CARD 1: CAFE GLASSHOUSE */}
              <button
                type="button"
                data-transit-job-card="cafe_glasshouse"
                onClick={handleEnterCafeGlasshouseJob}
                className="group relative h-[196px] sm:h-[214px] rounded-2xl bg-slate-900/70 border border-white/15 shadow-md hover:border-emerald-400/60 hover:shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 transition-all text-left overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                {(kioskThumbnails.jobs_cafe || kioskThumbnails.glasshouse_cafe || kioskThumbnails.cafe_glasshouse) ? (
                  <img
                    src={
                      kioskThumbnails.jobs_cafe ||
                      kioskThumbnails.glasshouse_cafe ||
                      kioskThumbnails.cafe_glasshouse
                    }
                    alt="Cafe Glasshouse"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 animate-pulse" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                <div className="relative z-10 p-3.5 flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                    BARISTA SHIFT
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-900/75 text-white border border-white/20 text-[10px] font-bold uppercase">
                    CerBucks / XP
                  </span>
                </div>

                <div className="relative z-10 p-4 pt-0">
                  <div className="text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white">
                    CAFE GLASSHOUSE
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-200/90 line-clamp-2">
                    Register at the Work Rota board inside Cafe Glasshouse, prepare customer drinks and pastries, and earn XP for every serve.
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : levelView === 'publicApartments' ? (
          /* =================================================================
             PUBLIC APARTMENT MASTER-DETAIL BROWSER (SAME UX AS TRAVEL)
             ================================================================= */
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* LEFT SIDEBAR (~30% WIDTH) */}
            <div
              data-transit-public-apartments-sidebar="true"
              className="w-full md:w-[30%] h-[165px] md:h-[430px] overflow-y-auto border-b md:border-b-0 md:border-r border-white/[0.12] bg-white/[0.03] p-3 space-y-2"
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
              <div className="w-full md:w-[70%] h-[280px] md:h-[430px] relative bg-slate-900 overflow-hidden flex flex-col justify-between">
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
              <div className="w-full md:w-[70%] h-[280px] md:h-[430px] flex flex-col items-center justify-center text-center px-8 gap-2 text-white/60">
                <p className="text-sm font-bold text-white/80">No Public Player Apartments Open</p>
                <p className="text-xs text-white/55 max-w-sm leading-relaxed">
                  Only apartments owned by players with Visitor Access set to Public appear here. Manage your apartment privacy in Smartphone → My Apartment.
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
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* LEFT SIDEBAR (~30% WIDTH) */}
            <div
              data-transit-sidebar="true"
              className="w-full md:w-[30%] h-[165px] md:h-[430px] overflow-y-auto border-b md:border-b-0 md:border-r border-white/[0.12] bg-white/[0.03] p-3 space-y-2"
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
            <div className="w-full md:w-[70%] h-[280px] md:h-[430px] relative bg-slate-900 overflow-hidden flex flex-col justify-between">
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
