import { resolveApiUrl } from './nearClient';

export type CatalogItemVisibility = 'active' | 'hidden' | 'retired' | 'disabled';
export type LiveOpsAnnouncementTone = 'info' | 'event' | 'warning';

export interface CerriaLiveOpsConfig {
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceEta: string;
  announcementText: string;
  announcementTone: LiveOpsAnnouncementTone;
  /** Map of catalog item/SKU id -> visibility override (`active` | `hidden` | `retired` | `disabled`). */
  catalogVisibility: Record<string, CatalogItemVisibility>;
  updatedBy: string;
  updatedAt: string;
}

export const DEFAULT_LIVE_OPS_CONFIG: CerriaLiveOpsConfig = {
  maintenanceEnabled: false,
  maintenanceTitle: 'Under Maintenance',
  maintenanceMessage:
    "We're polishing Cerria right now. Your progress and items are safe — please check back shortly!",
  maintenanceEta: '',
  announcementText: '',
  announcementTone: 'info',
  catalogVisibility: {},
  updatedBy: 'system',
  updatedAt: '',
};

const VALID_VISIBILITIES = new Set<CatalogItemVisibility>([
  'active',
  'hidden',
  'retired',
  'disabled',
]);

const VALID_TONES = new Set<LiveOpsAnnouncementTone>(['info', 'event', 'warning']);

export function normalizeCatalogVisibilityMap(
  raw: unknown,
): Record<string, CatalogItemVisibility> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, CatalogItemVisibility> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim();
    if (!cleanKey || cleanKey.length > 96) continue;
    const cleanVal = typeof v === 'string' ? v.trim().toLowerCase() : '';
    if (VALID_VISIBILITIES.has(cleanVal as CatalogItemVisibility)) {
      out[cleanKey] = cleanVal as CatalogItemVisibility;
    }
  }
  return out;
}

export function normalizeLiveOpsConfig(raw: unknown): CerriaLiveOpsConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LIVE_OPS_CONFIG };
  const r = raw as Record<string, unknown>;
  const rawTone = String(r.announcementTone ?? r.announcement_tone ?? 'info').toLowerCase();
  const announcementTone: LiveOpsAnnouncementTone = VALID_TONES.has(
    rawTone as LiveOpsAnnouncementTone,
  )
    ? (rawTone as LiveOpsAnnouncementTone)
    : 'info';

  return {
    maintenanceEnabled: Boolean(r.maintenanceEnabled ?? r.maintenance_enabled ?? false),
    maintenanceTitle:
      String(r.maintenanceTitle ?? r.maintenance_title ?? DEFAULT_LIVE_OPS_CONFIG.maintenanceTitle)
        .trim()
        .slice(0, 80) || DEFAULT_LIVE_OPS_CONFIG.maintenanceTitle,
    maintenanceMessage:
      String(
        r.maintenanceMessage ??
          r.maintenance_message ??
          DEFAULT_LIVE_OPS_CONFIG.maintenanceMessage,
      )
        .trim()
        .slice(0, 320) || DEFAULT_LIVE_OPS_CONFIG.maintenanceMessage,
    maintenanceEta: String(r.maintenanceEta ?? r.maintenance_eta ?? '')
      .trim()
      .slice(0, 64),
    announcementText: String(r.announcementText ?? r.announcement_text ?? '')
      .trim()
      .slice(0, 180),
    announcementTone,
    catalogVisibility: normalizeCatalogVisibilityMap(
      r.catalogVisibility ?? r.catalog_visibility,
    ),
    updatedBy: String(r.updatedBy ?? r.updated_by ?? 'system').trim(),
    updatedAt: String(r.updatedAt ?? r.updated_at ?? '').trim(),
  };
}

export function resolveCatalogItemVisibility(
  config: CerriaLiveOpsConfig,
  candidateIds: ReadonlyArray<string | null | undefined>,
): CatalogItemVisibility {
  for (const rawId of candidateIds) {
    if (!rawId) continue;
    const status = config.catalogVisibility[rawId.trim()];
    if (status) return status;
  }
  return 'active';
}

/**
 * Store catalogs only show `active` items.
 * `hidden`, `retired`, and `disabled` items are withheld from storefronts.
 */
export function isCatalogItemVisibleInStore(
  config: CerriaLiveOpsConfig,
  candidateIds: ReadonlyArray<string | null | undefined>,
): boolean {
  return resolveCatalogItemVisibility(config, candidateIds) === 'active';
}

/**
 * Existing owners keep full access to `active` AND `retired` items in Wardrobe / My Things / Build Mode.
 * `hidden` (unreleased WIP) and `disabled` (emergency hotfix) are withheld.
 */
export function isCatalogItemVisibleInOwnedInventory(
  config: CerriaLiveOpsConfig,
  candidateIds: ReadonlyArray<string | null | undefined>,
): boolean {
  const status = resolveCatalogItemVisibility(config, candidateIds);
  return status === 'active' || status === 'retired';
}

export function filterStoreItemsByLiveOps<
  T extends { id: string; linkedInventoryItemId?: string | null },
>(items: readonly T[], config: CerriaLiveOpsConfig): T[] {
  if (!config || Object.keys(config.catalogVisibility).length === 0) {
    return [...items];
  }
  return items.filter((item) =>
    isCatalogItemVisibleInStore(config, [item.linkedInventoryItemId, item.id]),
  );
}

export async function fetchLiveOpsConfig(): Promise<CerriaLiveOpsConfig> {
  try {
    const resp = await fetch(resolveApiUrl('/api/live-ops'), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!resp.ok) return { ...DEFAULT_LIVE_OPS_CONFIG };
    const json = await resp.json().catch(() => null);
    if (json?.ok && json?.config) {
      return normalizeLiveOpsConfig(json.config);
    }
    return { ...DEFAULT_LIVE_OPS_CONFIG };
  } catch {
    return { ...DEFAULT_LIVE_OPS_CONFIG };
  }
}

export async function updateLiveOpsConfigViaApi(params: {
  accessToken?: string;
  adminSecret?: string;
  patch: Partial<
    Pick<
      CerriaLiveOpsConfig,
      | 'maintenanceEnabled'
      | 'maintenanceTitle'
      | 'maintenanceMessage'
      | 'maintenanceEta'
      | 'announcementText'
      | 'announcementTone'
      | 'catalogVisibility'
    >
  >;
}): Promise<{ ok: boolean; config?: CerriaLiveOpsConfig; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.accessToken) {
      headers.Authorization = `Bearer ${params.accessToken}`;
    }
    if (params.adminSecret) {
      headers['X-Admin-Key'] = params.adminSecret;
    }
    const resp = await fetch(resolveApiUrl('/api/live-ops'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ patch: params.patch }),
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json?.ok) {
      return {
        ok: false,
        error: String(json?.error || `Live-Ops update rejected (HTTP ${resp.status}).`),
      };
    }
    return {
      ok: true,
      config: normalizeLiveOpsConfig(json.config),
    };
  } catch {
    return { ok: false, error: 'Live-Ops API unreachable. Check your connection.' };
  }
}
