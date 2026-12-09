import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: `/api/live-ops`
 * ============================================================================
 * Self-contained (zero `../src/` imports for Vercel Node ESM safety).
 * Strictly Web2 Live-Ops ONLY — NEVER imports or accesses Solana private keys,
 * Treasury wallets, or signing credentials.
 *
 * - GET  `/api/live-ops`  -> public read of active Live-Ops config (Maintenance,
 *                            Announcement banner, Catalog item visibility map).
 * - POST `/api/live-ops`  -> Admin-only update protected by:
 *                            (1) Verified Supabase Auth JWT (`Authorization: Bearer ...`)
 *                                whose email matches `LIVE_OPS_ADMIN_EMAILS`, OR
 *                            (2) Timing-safe `X-Admin-Key` matching `SUPER_ADMIN_API_KEY`.
 *                            Every write records an audit log row in `cerria_live_ops_audit_logs`.
 */

const ALLOWED_ORIGINS = [
  'https://cerria-social-games.vercel.app',
  'https://cettac1716.github.io',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
];

const VALID_VISIBILITIES = new Set(['active', 'hidden', 'retired', 'disabled']);
const VALID_TONES = new Set(['info', 'event', 'warning']);

interface LiveOpsRow {
  id: string;
  maintenance_enabled: boolean;
  maintenance_title: string;
  maintenance_message: string;
  maintenance_eta: string;
  announcement_text: string;
  announcement_tone: string;
  catalog_visibility: Record<string, string>;
  updated_by: string;
  updated_at: string;
}

const DEFAULT_ROW: LiveOpsRow = {
  id: 'default',
  maintenance_enabled: false,
  maintenance_title: 'Under Maintenance',
  maintenance_message:
    "We're polishing Cerria right now. Your progress and items are safe — please check back shortly!",
  maintenance_eta: '',
  announcement_text: '',
  announcement_tone: 'info',
  catalog_visibility: {},
  updated_by: 'system',
  updated_at: '',
};

function getSupabaseServerConfig(): { url: string; serviceKey: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey, anonKey };
}

function sanitizeVisibilityMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim();
    if (!cleanKey || cleanKey.length > 96) continue;
    const cleanVal = typeof v === 'string' ? v.trim().toLowerCase() : '';
    if (VALID_VISIBILITIES.has(cleanVal)) {
      if (cleanVal !== 'active') {
        // Only store non-default overrides so the JSON stays tidy and fast
        out[cleanKey] = cleanVal;
      }
    }
  }
  return out;
}

function formatClientConfig(row: LiveOpsRow) {
  return {
    maintenanceEnabled: Boolean(row.maintenance_enabled),
    maintenanceTitle: row.maintenance_title || DEFAULT_ROW.maintenance_title,
    maintenanceMessage: row.maintenance_message || DEFAULT_ROW.maintenance_message,
    maintenanceEta: row.maintenance_eta || '',
    announcementText: row.announcement_text || '',
    announcementTone: VALID_TONES.has(row.announcement_tone) ? row.announcement_tone : 'info',
    catalogVisibility: sanitizeVisibilityMap(row.catalog_visibility),
    updatedBy: row.updated_by && row.updated_by !== 'system' ? 'cerria-admin' : 'system',
    updatedAt: row.updated_at || '',
  };
}

function timingSafeEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function fetchCurrentRow(cfg: { url: string; serviceKey: string }): Promise<{
  row: LiveOpsRow;
  tableExists: boolean;
}> {
  const resp = await fetch(
    `${cfg.url}/rest/v1/cerria_live_ops_config?id=eq.default&select=*&limit=1`,
    {
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
    },
  );
  if (!resp.ok) {
    return { row: { ...DEFAULT_ROW }, tableExists: false };
  }
  const rows = (await resp.json().catch(() => [])) as LiveOpsRow[];
  if (Array.isArray(rows) && rows[0]) {
    return { row: rows[0], tableExists: true };
  }
  return { row: { ...DEFAULT_ROW }, tableExists: true };
}

async function authorizeAdminRequest(params: {
  authHeader: string;
  adminKeyHeader: string;
  cfg: { url: string; serviceKey: string; anonKey: string };
}): Promise<{ ok: true; actorEmail: string } | { ok: false; status: number; error: string }> {
  const allowedEmails = (process.env.LIVE_OPS_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  // 1. Preferred: Verified Supabase Auth JWT (`Authorization: Bearer <access_token>`)
  const bearerMatch = params.authHeader.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch && allowedEmails.length > 0) {
    const token = bearerMatch[1].trim();
    const apiKeyForAuth = params.cfg.anonKey || params.cfg.serviceKey;
    try {
      const userResp = await fetch(`${params.cfg.url}/auth/v1/user`, {
        headers: {
          apikey: apiKeyForAuth,
          Authorization: `Bearer ${token}`,
        },
      });
      if (userResp.ok) {
        const userJson = (await userResp.json().catch(() => null)) as {
          email?: string;
        } | null;
        const email = String(userJson?.email || '')
          .trim()
          .toLowerCase();
        if (email && allowedEmails.includes(email)) {
          return { ok: true, actorEmail: email };
        }
        return {
          ok: false,
          status: 403,
          error: 'Signed-in account is not authorized for Cerria Live-Ops.',
        };
      }
    } catch {
      // Fall through to check admin key if provided
    }
  }

  // 2. Fallback: Server-verified `SUPER_ADMIN_API_KEY` header (timing-safe)
  const expectedSecret = (process.env.SUPER_ADMIN_API_KEY || '').trim();
  if (expectedSecret && params.adminKeyHeader && timingSafeEquals(params.adminKeyHeader.trim(), expectedSecret)) {
    return { ok: true, actorEmail: 'super-admin-key' };
  }

  return {
    ok: false,
    status: 401,
    error: 'Admin authorization required. Sign in as Live-Ops Admin or provide a valid admin key.',
  };
}

export default async function handler(
  req: {
    method?: string;
    headers: Record<string, string | string[] | undefined>;
    body?: unknown;
  },
  res: {
    status: (code: number) => { json: (data: unknown) => void; end: () => void };
    setHeader: (name: string, value: string) => void;
  },
) {
  const origin = String(req.headers.origin || '');
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const cfg = getSupabaseServerConfig();

  if (req.method === 'GET') {
    const reqAny = req as { query?: Record<string, unknown>; url?: string };
    const isCheckAdmin =
      String(reqAny.query?.checkAdmin || '') === '1' ||
      String(reqAny.url || '').includes('checkAdmin=1');
    if (isCheckAdmin) {
      if (!cfg) {
        res.status(200).json({ ok: true, isAdmin: false });
        return;
      }
      const authHeader = String(req.headers.authorization || '');
      const adminKeyHeader = String(req.headers['x-admin-key'] || '');
      const auth = await authorizeAdminRequest({ authHeader, adminKeyHeader, cfg });
      res.status(200).json({ ok: true, isAdmin: auth.ok });
      return;
    }
    if (!cfg) {
      res.status(200).json({ ok: true, config: formatClientConfig(DEFAULT_ROW) });
      return;
    }
    try {
      const { row } = await fetchCurrentRow(cfg);
      res.status(200).json({ ok: true, config: formatClientConfig(row) });
    } catch {
      res.status(200).json({ ok: true, config: formatClientConfig(DEFAULT_ROW) });
    }
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  if (!cfg) {
    res.status(503).json({ ok: false, error: 'Supabase server credentials are not configured.' });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const adminKeyHeader = String(req.headers['x-admin-key'] || '');
  const authResult = await authorizeAdminRequest({ authHeader, adminKeyHeader, cfg });
  if (!authResult.ok) {
    res.status(authResult.status).json({ ok: false, error: authResult.error });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as Record<string, unknown>)
        : ((req.body ?? {}) as Record<string, unknown>);
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
    return;
  }
  const patch = (body.patch ?? body) as Record<string, unknown>;

  const { row: prevRow, tableExists } = await fetchCurrentRow(cfg);
  if (!tableExists) {
    res.status(503).json({
      ok: false,
      error:
        'Live-Ops table not found in Supabase yet. Run supabase/migrations/20261202_cerria_live_ops.sql in Supabase SQL Editor first.',
    });
    return;
  }

  const nextRow: LiveOpsRow = {
    id: 'default',
    maintenance_enabled:
      typeof patch.maintenanceEnabled === 'boolean'
        ? patch.maintenanceEnabled
        : prevRow.maintenance_enabled,
    maintenance_title:
      typeof patch.maintenanceTitle === 'string'
        ? patch.maintenanceTitle.trim().slice(0, 80) || DEFAULT_ROW.maintenance_title
        : prevRow.maintenance_title,
    maintenance_message:
      typeof patch.maintenanceMessage === 'string'
        ? patch.maintenanceMessage.trim().slice(0, 320) || DEFAULT_ROW.maintenance_message
        : prevRow.maintenance_message,
    maintenance_eta:
      typeof patch.maintenanceEta === 'string'
        ? patch.maintenanceEta.trim().slice(0, 64)
        : prevRow.maintenance_eta,
    announcement_text:
      typeof patch.announcementText === 'string'
        ? patch.announcementText.trim().slice(0, 180)
        : prevRow.announcement_text,
    announcement_tone:
      typeof patch.announcementTone === 'string' && VALID_TONES.has(patch.announcementTone)
        ? patch.announcementTone
        : prevRow.announcement_tone,
    catalog_visibility:
      patch.catalogVisibility !== undefined
        ? sanitizeVisibilityMap(patch.catalogVisibility)
        : sanitizeVisibilityMap(prevRow.catalog_visibility),
    updated_by: authResult.actorEmail,
    updated_at: new Date().toISOString(),
  };

  const upsertResp = await fetch(`${cfg.url}/rest/v1/cerria_live_ops_config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(nextRow),
  });

  if (!upsertResp.ok) {
    const errText = await upsertResp.text().catch(() => '');
    res.status(500).json({
      ok: false,
      error: `Failed to save Live-Ops config (${upsertResp.status}): ${errText.slice(0, 160)}`,
    });
    return;
  }

  // Append immutable audit log (best effort; never blocks saved config)
  try {
    await fetch(`${cfg.url}/rest/v1/cerria_live_ops_audit_logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        actor_email: authResult.actorEmail,
        action: 'update_live_ops_config',
        previous_config: formatClientConfig(prevRow),
        next_config: formatClientConfig(nextRow),
      }),
    });
  } catch {
    // ignore audit log write error
  }

  res.status(200).json({ ok: true, config: formatClientConfig(nextRow) });
}
