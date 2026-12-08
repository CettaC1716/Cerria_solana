-- =============================================================================
-- Cerria P0 + P1 Player Persistence Hardening (Idempotent Migration)
-- =============================================================================
-- Moves critical multiplayer & anti-cheat state from browser localStorage to
-- Supabase PostgreSQL with strict Row Level Security:
--   1. `cerria_profiles` P0/P1 columns:
--        avatar_url, status_photo_url, status_caption, role_badge,
--        building_project, social_links, privacy_settings, total_xp,
--        progression_json, loadout_prefs
--      + refreshed `cerria_public_profiles` view (still excluding PII `email`)
--   2. `cerria_friendships` (P0): Friend list, pending requests, following, blocks
--   3. `cerria_commercial_lot_rentals` (P0): Commercial lot rentals & player
--        storefront catalogs (enforcing Flagship lots N-01/N-02 reserved)
--   4. `cerria_daily_economy_claims` (P0): Server-enforced daily claim &
--        anti-farming ledger (apartment CerBucks, daily earn caps, drops)
-- =============================================================================

-- 1. Extend `public.cerria_profiles` with P0/P1 profile, privacy, progression & loadout columns
ALTER TABLE public.cerria_profiles
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS status_photo_url text,
  ADD COLUMN IF NOT EXISTS status_caption text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS role_badge text,
  ADD COLUMN IF NOT EXISTS building_project text,
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS total_xp integer NOT NULL DEFAULT 0 CHECK (total_xp >= 0 AND total_xp <= 100000000),
  ADD COLUMN IF NOT EXISTS progression_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS loadout_prefs jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Refresh `cerria_public_profiles` view (appends new columns at the end for Postgres CREATE OR REPLACE VIEW compatibility; never exposes PII `email`)
CREATE OR REPLACE VIEW public.cerria_public_profiles
WITH (security_invoker = true) AS
SELECT
  id,
  wallet_address,
  auth_mode,
  display_name,
  cerbuck_balance,
  cercoin_balance,
  respite_balance,
  warzone_gold,
  owned_token_ids,
  unlocked_skins,
  updated_at,
  avatar_url,
  status_photo_url,
  status_caption,
  role_badge,
  building_project,
  social_links,
  privacy_settings,
  total_xp,
  loadout_prefs
FROM public.cerria_profiles;

GRANT SELECT ON public.cerria_public_profiles TO anon, authenticated;

-- 2. P0 Friendships, Following & Block Graph (`cerria_friendships`)
CREATE TABLE IF NOT EXISTS public.cerria_friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_wallet text NOT NULL CHECK (char_length(requester_wallet) BETWEEN 2 AND 64),
  addressee_wallet text NOT NULL CHECK (char_length(addressee_wallet) BETWEEN 2 AND 64),
  addressee_display_name text NOT NULL DEFAULT '',
  relation_type text NOT NULL DEFAULT 'friend' CHECK (relation_type IN ('friend', 'follow', 'block')),
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted', 'blocked')),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cerria_friendships_no_self CHECK (requester_wallet <> addressee_wallet),
  CONSTRAINT cerria_friendships_unique_edge UNIQUE (requester_wallet, addressee_wallet, relation_type)
);

CREATE INDEX IF NOT EXISTS idx_cerria_friendships_requester
  ON public.cerria_friendships (requester_wallet, relation_type, status);

CREATE INDEX IF NOT EXISTS idx_cerria_friendships_addressee
  ON public.cerria_friendships (addressee_wallet, relation_type, status);

ALTER TABLE public.cerria_friendships ENABLE ROW LEVEL SECURITY;

-- Public read only for non-blocked social edges; all mutations go through session-verified server API (service_role)
DROP POLICY IF EXISTS "cerria_friendships_public_read_non_blocked" ON public.cerria_friendships;
CREATE POLICY "cerria_friendships_public_read_non_blocked"
  ON public.cerria_friendships
  FOR SELECT
  TO anon, authenticated
  USING (status <> 'blocked' AND relation_type <> 'block');

REVOKE INSERT, UPDATE, DELETE ON public.cerria_friendships FROM anon, authenticated;

-- 3. P0 Commercial Lot Rentals & Player Storefront Catalogs (`cerria_commercial_lot_rentals`)
CREATE TABLE IF NOT EXISTS public.cerria_commercial_lot_rentals (
  lot_id text PRIMARY KEY CHECK (
    lot_id ~ '^lot-[ns]-0[1-8]$'
    AND lot_id NOT IN ('lot-n-01', 'lot-n-02')
  ),
  tenant_wallet text NOT NULL CHECK (char_length(tenant_wallet) BETWEEN 2 AND 64),
  tenant_display_name text NOT NULL DEFAULT 'CITIZEN',
  shop_name text NOT NULL DEFAULT 'Cerria Shop' CHECK (char_length(shop_name) BETWEEN 1 AND 64),
  billboard_tagline text NOT NULL DEFAULT '' CHECK (char_length(billboard_tagline) <= 140),
  billboard_image_url text,
  rented_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  storefront_catalog jsonb NOT NULL DEFAULT '[]'::jsonb,
  sales_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  tx_signature text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cerria_lot_rentals_tenant
  ON public.cerria_commercial_lot_rentals (tenant_wallet);

CREATE INDEX IF NOT EXISTS idx_cerria_lot_rentals_expires
  ON public.cerria_commercial_lot_rentals (expires_at DESC);

ALTER TABLE public.cerria_commercial_lot_rentals ENABLE ROW LEVEL SECURITY;

-- Every player in Cerria can read active commercial lot rentals & shop billboards
DROP POLICY IF EXISTS "cerria_lot_rentals_public_read" ON public.cerria_commercial_lot_rentals;
CREATE POLICY "cerria_lot_rentals_public_read"
  ON public.cerria_commercial_lot_rentals
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.cerria_commercial_lot_rentals FROM anon, authenticated;

-- 4. P0 Anti-Farming Daily Economy Claims Ledger (`cerria_daily_economy_claims`)
CREATE TABLE IF NOT EXISTS public.cerria_daily_economy_claims (
  wallet_address text NOT NULL CHECK (char_length(wallet_address) BETWEEN 2 AND 64),
  claim_type text NOT NULL CHECK (char_length(claim_type) BETWEEN 2 AND 48),
  utc_date date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  claimed_amount numeric NOT NULL DEFAULT 0 CHECK (claimed_amount >= 0),
  claim_count integer NOT NULL DEFAULT 1 CHECK (claim_count >= 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (wallet_address, claim_type, utc_date)
);

ALTER TABLE public.cerria_daily_economy_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cerria_daily_economy_claims FROM anon, authenticated;
