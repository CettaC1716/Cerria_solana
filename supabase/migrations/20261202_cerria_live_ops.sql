-- =============================================================================
-- Cerria Live-Ops Remote Config & Audit Log (Web2 Operations Only)
-- =============================================================================
-- Strictly isolated from NEAR private keys, Treasury, and Smart Contracts.
-- - Public players (anon/authenticated): READ-ONLY access to `cerria_live_ops_config`.
-- - Writes: ONLY via Supabase Dashboard (2FA protected) or JWT-verified `/api/live-ops`
--   using `service_role` on the server.
-- =============================================================================

create table if not exists public.cerria_live_ops_config (
  id text primary key default 'default',
  maintenance_enabled boolean not null default false,
  maintenance_title text not null default 'Under Maintenance',
  maintenance_message text not null default 'We''re polishing Cerria right now. Your progress and items are safe — please check back shortly!',
  maintenance_eta text not null default '',
  announcement_text text not null default '',
  announcement_tone text not null default 'info' check (announcement_tone in ('info', 'event', 'warning')),
  -- Map of item_id / sku_id -> 'active' | 'hidden' | 'retired' | 'disabled'
  -- Example: { "bl_bl_f_o1_skirt": "retired", "atelier_noir_set": "hidden" }
  catalog_visibility jsonb not null default '{}'::jsonb,
  updated_by text not null default 'system',
  updated_at timestamptz not null default now()
);

insert into public.cerria_live_ops_config (id)
values ('default')
on conflict (id) do nothing;

alter table public.cerria_live_ops_config enable row level security;

drop policy if exists "cerria_live_ops_public_read" on public.cerria_live_ops_config;
create policy "cerria_live_ops_public_read"
  on public.cerria_live_ops_config
  for select
  to anon, authenticated
  using (id = 'default');

-- Intentionally NO insert/update/delete policies for anon or authenticated roles.
-- Only Supabase Dashboard (owner) and server-side `service_role` (`/api/live-ops`) can write.

create table if not exists public.cerria_live_ops_audit_logs (
  id bigint generated always as identity primary key,
  actor_email text not null,
  action text not null,
  previous_config jsonb,
  next_config jsonb,
  created_at timestamptz not null default now()
);

alter table public.cerria_live_ops_audit_logs enable row level security;

-- Zero public/authenticated policies on audit logs: strictly private to Dashboard & service_role.
