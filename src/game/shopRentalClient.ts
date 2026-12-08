import {
  DEFAULT_COMMERCIAL_CONFIG,
  FLAGSHIP_RESERVED_LOT_IDS,
  type CommercialSystemConfig,
} from './cerriaCityRentalLotsRules';
import { resolveApiUrl } from '../lib/apiUrl';
import type { LotRentalRecord, LotRentalStore } from './shopRentalEngine';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface LotRentQuotePayload {
  lotId: string;
  accountId: string;
  amountRespite: number;
  termDays: number;
  expiresAtMs: number;
  signatureHex: string;
}

export type LotRentActionResult =
  | { ok: true; txHash?: string; explorerUrl?: string }
  | { ok: false; error: string };

function sameAccount(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return Boolean(left) && Boolean(right) && left === right;
}

function resolveLifecycle(
  record: LotRentalRecord | null | undefined,
  nowMs: number = Date.now(),
): 'available' | 'rented' | 'grace' | 'freeing' {
  if (!record) return 'available';
  if (nowMs <= record.expiresAtMs) return 'rented';
  const graceEndMs = record.expiresAtMs + record.gracePeriodDays * MS_PER_DAY;
  if (nowMs <= graceEndMs) return 'grace';
  return 'freeing';
}

export async function fetchLiveCommercialConfig(): Promise<CommercialSystemConfig> {
  if (typeof fetch === 'undefined') return DEFAULT_COMMERCIAL_CONFIG;
  try {
    const resp = await fetch(resolveApiUrl('/api/shop-rent-quote'), { method: 'GET' });
    if (!resp.ok) return DEFAULT_COMMERCIAL_CONFIG;
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      config?: Partial<CommercialSystemConfig>;
    } | null;
    if (!json?.ok || !json.config) return DEFAULT_COMMERCIAL_CONFIG;
    return {
      ...DEFAULT_COMMERCIAL_CONFIG,
      ...json.config,
      buildingPricesRespite: {
        ...DEFAULT_COMMERCIAL_CONFIG.buildingPricesRespite,
        ...(json.config.buildingPricesRespite ?? {}),
      },
    };
  } catch {
    return DEFAULT_COMMERCIAL_CONFIG;
  }
}

export async function requestLotRentQuote(params: {
  lotId: string;
  playerAccount: string;
}): Promise<
  | { ok: true; quote: LotRentQuotePayload; config: CommercialSystemConfig }
  | { ok: false; error: string }
> {
  const lotId = params.lotId.trim();
  const playerAccount = params.playerAccount.trim();
  if (!lotId || !playerAccount) {
    return { ok: false, error: 'Wallet sign-in is required to rent this lot.' };
  }
  if (FLAGSHIP_RESERVED_LOT_IDS.has(lotId)) {
    return {
      ok: false,
      error: 'This lot is permanently occupied by a Flagship Pavilion and cannot be rented.',
    };
  }
  try {
    const resp = await fetch(resolveApiUrl('/api/shop-rent-quote'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lotId, playerAccount }),
    });
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      quote?: LotRentQuotePayload;
      config?: Partial<CommercialSystemConfig>;
    } | null;
    if (!resp.ok || !json?.ok || !json.quote) {
      return {
        ok: false,
        error: json?.error || 'Could not obtain a signed rental quote from the server.',
      };
    }
    return {
      ok: true,
      quote: json.quote,
      config: {
        ...DEFAULT_COMMERCIAL_CONFIG,
        ...(json.config ?? {}),
        buildingPricesRespite: {
          ...DEFAULT_COMMERCIAL_CONFIG.buildingPricesRespite,
          ...(json.config?.buildingPricesRespite ?? {}),
        },
      },
    };
  } catch {
    return { ok: false, error: 'Network error while requesting rental quote.' };
  }
}

/**
 * Pure browser-safe reducer that records a verified paid lot rental into LotRentalStore
 * with the locked RESPITE rate from the server quote.
 */
export function applyPaidLotRentalRecord(params: {
  store: LotRentalStore;
  lotId: string;
  accountId: string;
  amountRespite: number;
  termDays: number;
  gracePeriodDays: number;
  nowMs?: number;
}): { ok: true; store: LotRentalStore; record: LotRentalRecord } | { ok: false; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  const accountId = params.accountId.trim();
  if (!accountId) {
    return { ok: false, error: 'Connected wallet account is required.' };
  }
  const existing = params.store.rentalsByLotId[params.lotId];
  const existingStatus = resolveLifecycle(existing, nowMs);
  if (existing && existingStatus !== 'freeing') {
    return { ok: false, error: 'Lot is already rented.' };
  }

  const record: LotRentalRecord = {
    lotId: params.lotId,
    renterAccountId: accountId,
    lockedRentRespite: Math.max(0, Math.round(params.amountRespite)),
    termDays: Math.max(1, Math.round(params.termDays)),
    gracePeriodDays: Math.max(0, Math.round(params.gracePeriodDays)),
    startedAtMs: nowMs,
    expiresAtMs: nowMs + Math.max(1, Math.round(params.termDays)) * MS_PER_DAY,
    placedBuildingFormId: null,
    billboardLogoUrl: null,
  };

  return {
    ok: true,
    record,
    store: {
      ...params.store,
      rentalsByLotId: {
        ...params.store.rentalsByLotId,
        [record.lotId]: record,
      },
    },
  };
}

/**
 * Pure browser-safe reducer that extends an active/grace lot rental from its current
 * expiry (never truncating remaining lease days).
 */
export function applyPaidLotRentalExtension(params: {
  store: LotRentalStore;
  lotId: string;
  accountId: string;
  termDays: number;
  nowMs?: number;
}): { ok: true; store: LotRentalStore; record: LotRentalRecord } | { ok: false; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  const existing = params.store.rentalsByLotId[params.lotId];
  if (!existing) {
    return { ok: false, error: 'Lot has no active rental to extend.' };
  }
  if (!sameAccount(existing.renterAccountId, params.accountId)) {
    return { ok: false, error: 'Only the active renter can extend this lot.' };
  }
  const status = resolveLifecycle(existing, nowMs);
  if (status !== 'rented' && status !== 'grace') {
    return { ok: false, error: 'Lease has expired past grace period.' };
  }

  const updated: LotRentalRecord = {
    ...existing,
    expiresAtMs: existing.expiresAtMs + Math.max(1, Math.round(params.termDays)) * MS_PER_DAY,
  };

  return {
    ok: true,
    record: updated,
    store: {
      ...params.store,
      rentalsByLotId: {
        ...params.store.rentalsByLotId,
        [updated.lotId]: updated,
      },
    },
  };
}
