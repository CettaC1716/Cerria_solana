import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import {
  type CatalogItemVisibility,
  type CerriaLiveOpsConfig,
  type LiveOpsAnnouncementTone,
  updateLiveOpsConfigViaApi,
} from '../lib/liveOpsConfig';
import { supabase } from '../lib/supabaseClient';
import { MERCHANT_CATALOG_ITEMS } from '../game/cerriaMerchantPricing';
import { BLENDER_MODULAR_WARDROBE_ITEMS } from '../game/cerriaGeneratedWardrobeOutfits';
import { URBAN_SCOOTER_CATALOG_ITEMS } from '../game/cerriaUrbanScooterRules';

// =============================================================================
// 1. PLAYER-FACING MAINTENANCE OVERLAY (shown when maintenanceEnabled === true)
// =============================================================================

export interface CerriaMaintenanceOverlayProps {
  config: CerriaLiveOpsConfig;
  isRetrying: boolean;
  onRetry: () => void;
}

export const CerriaMaintenanceOverlay: React.FC<CerriaMaintenanceOverlayProps> = ({
  config,
  isRetrying,
  onRetry,
}) => {
  if (!config.maintenanceEnabled) return null;

  return (
    <div
      data-cerria-maintenance-overlay="true"
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0b101b]/82 backdrop-blur-md select-none"
    >
      <div className="w-full max-w-[430px] rounded-[28px] bg-gradient-to-b from-[#172133] via-[#121a29] to-[#0d1320] border border-white/18 shadow-[0_28px_80px_rgba(0,0,0,0.68)] text-white p-6 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/18 border border-amber-300/35 flex items-center justify-center shadow-inner">
          <Wrench className="w-7 h-7 text-amber-300" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-[10px] font-bold uppercase tracking-[0.14em]">
            <span>Cerria Social Games</span>
            {config.maintenanceEta && <span>· ETA {config.maintenanceEta}</span>}
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">
            {config.maintenanceTitle || 'Under Maintenance'}
          </h2>
          <p className="text-xs sm:text-[13px] leading-relaxed text-white/78 pt-0.5">
            {config.maintenanceMessage}
          </p>
        </div>

        <div className="pt-1 flex items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className="flex-1 py-2.5 px-5 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs tracking-wide shadow-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-[0.98]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRetrying ? 'Checking...' : 'Retry Connection'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 2. LIVE ANNOUNCEMENT BANNER (optional slim floating ticker)
// =============================================================================

export const CerriaAnnouncementBanner: React.FC<{
  config: CerriaLiveOpsConfig;
  dismissedText: string;
  onDismiss: (text: string) => void;
}> = ({ config, dismissedText, onDismiss }) => {
  const text = config.announcementText.trim();
  if (!text || text === dismissedText || config.maintenanceEnabled) return null;

  const toneClass =
    config.announcementTone === 'warning'
      ? 'bg-amber-950/90 border-amber-400/45 text-amber-100'
      : config.announcementTone === 'event'
        ? 'bg-indigo-950/90 border-indigo-400/45 text-indigo-100'
        : 'bg-slate-900/88 border-sky-400/40 text-sky-100';

  return (
    <div
      data-cerria-announcement-banner="true"
      style={{ top: 'max(0.6rem, var(--safe-top))' }}
      className="fixed left-1/2 -translate-x-1/2 z-[65] pointer-events-auto max-w-[min(520px,calc(100vw-2rem))]"
    >
      <div
        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md shadow-lg text-[11px] font-semibold ${toneClass}`}
      >
        <Megaphone className="w-3.5 h-3.5 shrink-0 opacity-90" aria-hidden="true" />
        <span className="truncate">{text}</span>
        <button
          type="button"
          onClick={() => onDismiss(text)}
          aria-label="Dismiss announcement"
          className="ml-1 w-4 h-4 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-2.5 h-2.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

// =============================================================================
// 3. JWT-GATED LIVE-OPS ADMIN PANEL (Zero NEAR/Treasury access!)
// =============================================================================

export interface LiveOpsAdminModalProps {
  isOpen: boolean;
  config: CerriaLiveOpsConfig;
  onConfigSaved: (next: CerriaLiveOpsConfig) => void;
  onClose: () => void;
}

interface CatalogRowItem {
  id: string;
  name: string;
  group: 'Furniture' | 'Outfits' | 'Vehicles' | 'Properties & Gear';
}

const VISIBILITY_CYCLE: readonly CatalogItemVisibility[] = [
  'active',
  'hidden',
  'retired',
  'disabled',
];

export const LiveOpsAdminModal: React.FC<LiveOpsAdminModalProps> = ({
  isOpen,
  config,
  onConfigSaved,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'server' | 'catalog'>('server');
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(config.maintenanceEnabled);
  const [maintenanceTitle, setMaintenanceTitle] = useState(config.maintenanceTitle);
  const [maintenanceMessage, setMaintenanceMessage] = useState(config.maintenanceMessage);
  const [maintenanceEta, setMaintenanceEta] = useState(config.maintenanceEta);
  const [announcementText, setAnnouncementText] = useState(config.announcementText);
  const [announcementTone, setAnnouncementTone] = useState<LiveOpsAnnouncementTone>(
    config.announcementTone,
  );
  const [visibilityMap, setVisibilityMap] = useState<Record<string, CatalogItemVisibility>>(
    () => ({ ...config.catalogVisibility }),
  );
  const [catalogSearch, setCatalogSearch] = useState('');
  const [adminSecret, setAdminSecret] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const allCatalogRows = useMemo<CatalogRowItem[]>(() => {
    const map = new Map<string, CatalogRowItem>();
    for (const m of MERCHANT_CATALOG_ITEMS) {
      map.set(m.id, {
        id: m.id,
        name: m.name,
        group:
          m.category === 'nft_collector_furniture' || m.category === 'non_nft_furniture'
            ? 'Furniture'
            : 'Properties & Gear',
      });
    }
    for (const v of URBAN_SCOOTER_CATALOG_ITEMS) {
      map.set(v.id, { id: v.id, name: v.name, group: 'Vehicles' });
    }
    for (const w of BLENDER_MODULAR_WARDROBE_ITEMS) {
      if (!map.has(w.id)) {
        map.set(w.id, { id: w.id, name: w.name, group: 'Outfits' });
      }
    }
    return Array.from(map.values());
  }, []);

  const filteredCatalogRows = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = q
      ? allCatalogRows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            r.group.toLowerCase().includes(q),
        )
      : allCatalogRows;
    // Show non-active overrides first so hidden/retired items are immediately easy to spot
    return [...list].sort((a, b) => {
      const aOver = visibilityMap[a.id] && visibilityMap[a.id] !== 'active' ? 0 : 1;
      const bOver = visibilityMap[b.id] && visibilityMap[b.id] !== 'active' ? 0 : 1;
      return aOver - bOver;
    });
  }, [allCatalogRows, catalogSearch, visibilityMap]);

  if (!isOpen) return null;

  const cycleItemVisibility = (itemId: string) => {
    setVisibilityMap((prev) => {
      const cur: CatalogItemVisibility = prev[itemId] ?? 'active';
      const next = VISIBILITY_CYCLE[(VISIBILITY_CYCLE.indexOf(cur) + 1) % VISIBILITY_CYCLE.length];
      const copy = { ...prev };
      if (next === 'active') {
        delete copy[itemId];
      } else {
        copy[itemId] = next;
      }
      return copy;
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      let accessToken: string | undefined;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        accessToken = data.session?.access_token || undefined;
      }
      const res = await updateLiveOpsConfigViaApi({
        accessToken,
        adminSecret: adminSecret.trim() || undefined,
        patch: {
          maintenanceEnabled,
          maintenanceTitle,
          maintenanceMessage,
          maintenanceEta,
          announcementText,
          announcementTone,
          catalogVisibility: visibilityMap,
        },
      });
      if (!res.ok || !res.config) {
        setFeedback({ type: 'err', text: res.error || 'Failed to save Live-Ops config.' });
      } else {
        onConfigSaved(res.config);
        setFeedback({
          type: 'ok',
          text: 'Live-Ops config saved! All players will receive the update automatically.',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const statusBadgeClass = (st: CatalogItemVisibility) => {
    if (st === 'hidden') return 'bg-slate-500/25 text-slate-200 border-slate-400/40';
    if (st === 'retired') return 'bg-amber-500/20 text-amber-200 border-amber-400/40';
    if (st === 'disabled') return 'bg-rose-500/20 text-rose-200 border-rose-400/40';
    return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';
  };

  return (
    <div
      data-live-ops-admin-modal="true"
      className="fixed inset-0 z-[210] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md select-none"
    >
      <div className="w-full max-w-[740px] max-h-[88dvh] rounded-3xl bg-[#0F1420] border border-white/18 text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 bg-[#151C2C] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white flex items-center gap-2">
                <span>Cerria Live-Ops Control</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[9.5px] font-bold uppercase">
                  Web2 Only · No Treasury Keys
                </span>
              </div>
              <div className="text-[10.5px] text-slate-400">
                Changes save to Supabase &amp; write an audit log — zero git push needed.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live-Ops Admin"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-5 pt-3 pb-2 bg-[#121826] border-b border-white/10 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('server')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'server'
                  ? 'bg-sky-500 text-white'
                  : 'bg-white/8 text-slate-300 hover:bg-white/15'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Maintenance &amp; Banner</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'catalog'
                  ? 'bg-sky-500 text-white'
                  : 'bg-white/8 text-slate-300 hover:bg-white/15'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Catalog Visibility ({Object.keys(visibilityMap).length} overrides)</span>
            </button>
          </div>
          <div className="text-[10.5px] text-slate-400">
            Last updated by <span className="text-slate-200 font-mono">{config.updatedBy || 'system'}</span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {activeTab === 'server' ? (
            <>
              {/* Maintenance Switch Card */}
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  maintenanceEnabled
                    ? 'bg-amber-500/10 border-amber-400/45'
                    : 'bg-white/[0.04] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
                      <span>Maintenance Mode</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Shows the &ldquo;Under Maintenance&rdquo; screen to all players while you run updates.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMaintenanceEnabled((v) => !v)}
                    className={`px-4 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                      maintenanceEnabled
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/12 hover:bg-white/20 text-white'
                    }`}
                  >
                    {maintenanceEnabled ? 'ON · Turn Off' : 'OFF · Turn On'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Modal Title</span>
                    <input
                      type="text"
                      value={maintenanceTitle}
                      onChange={(e) => setMaintenanceTitle(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Optional ETA (e.g. 15 min)
                    </span>
                    <input
                      type="text"
                      value={maintenanceEta}
                      onChange={(e) => setMaintenanceEta(e.target.value)}
                      placeholder="15 min"
                      className="w-full px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Message Shown to Players
                  </span>
                  <textarea
                    rows={2}
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
                  />
                </label>
              </div>

              {/* Announcement Banner Card */}
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-white">Live Announcement Banner</div>
                  <div className="flex items-center gap-1">
                    {(['info', 'event', 'warning'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAnnouncementTone(t)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase cursor-pointer ${
                          announcementTone === t
                            ? 'bg-sky-500 text-white'
                            : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="Leave empty to hide banner (e.g. Weekend Spring Drop live at West Plaza!)"
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
                />
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search item name, id, or group..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
                  />
                </div>
                <div className="text-[10.5px] text-slate-400">
                  Click status to cycle: <b className="text-emerald-300">ACTIVE</b> →{' '}
                  <b className="text-slate-300">HIDDEN</b> →{' '}
                  <b className="text-amber-300">RETIRED</b> →{' '}
                  <b className="text-rose-300">DISABLED</b>
                </div>
              </div>

              <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
                {filteredCatalogRows.map((row) => {
                  const st: CatalogItemVisibility = visibilityMap[row.id] ?? 'active';
                  return (
                    <div
                      key={row.id}
                      className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{row.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">
                          {row.id} · {row.group}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => cycleItemVisibility(row.id)}
                        className={`px-3 py-1 rounded-full border text-[10px] font-extrabold uppercase cursor-pointer shrink-0 transition-colors ${statusBadgeClass(st)}`}
                      >
                        {st}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Session Admin Key (needed only if LIVE_OPS_ADMIN_EMAILS JWT is not configured yet) */}
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-[10.5px] font-semibold text-slate-400 shrink-0">
              Admin Auth (auto uses Supabase JWT; optional key):
            </span>
            <input
              type="password"
              value={adminSecret}
              onChange={(e) => setAdminSecret(e.target.value)}
              placeholder="Optional SUPER_ADMIN_API_KEY (never saved to storage)"
              className="flex-1 px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 text-xs text-white outline-none focus:border-sky-400"
            />
          </div>

          {feedback && (
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 bg-[#151C2C] border-t border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/18 text-white text-xs font-bold cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
          >
            {isSaving ? 'Saving to Supabase...' : 'Save Live Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
