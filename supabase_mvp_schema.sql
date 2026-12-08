-- Cerria Database Schema (Supabase PostgreSQL — Hardened Idempotent Solana Schema)
-- Economy Invariant: CERBUCK & CERCOIN are strictly off-chain social currencies.
-- SOL, USDC, RESPITE settlements, Collectible Deeds, and Trophy Fish run on Solana
-- with live USD valuation powered by CoinGecko API.
-- Base58 Invariant: All `wallet_address` and `tx_signature` values are case-sensitive
-- Solana Base58 strings and MUST NEVER be lowercased.

-- 1. Player Profiles (Off-Chain Social Balances & UI Read-Cache)
CREATE TABLE IF NOT EXISTS public.cerria_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address text UNIQUE NOT NULL CHECK (char_length(wallet_address) BETWEEN 2 AND 64),
  auth_mode text NOT NULL DEFAULT 'solana_wallet' CHECK (auth_mode IN ('privy_google_solana', 'solana_wallet', 'guest')),
  display_name text NOT NULL DEFAULT 'CITIZEN' CHECK (char_length(display_name) BETWEEN 4 AND 8),
  email text,
  cerbuck_balance numeric NOT NULL DEFAULT 0 CHECK (cerbuck_balance >= 0 AND cerbuck_balance <= 1000000),
  cercoin_balance numeric NOT NULL DEFAULT 0 CHECK (cercoin_balance >= 0 AND cercoin_balance <= 1000000),
  respite_balance numeric NOT NULL DEFAULT 0 CHECK (respite_balance >= 0 AND respite_balance <= 100000),
  warzone_gold numeric NOT NULL DEFAULT 0 CHECK (warzone_gold >= 0 AND warzone_gold <= 1000000),
  owned_token_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  unlocked_skins jsonb NOT NULL DEFAULT '["default"]'::jsonb,
  avatar_url text,
  status_photo_url text,
  status_caption text NOT NULL DEFAULT '',
  role_badge text,
  building_project text,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  privacy_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_xp integer NOT NULL DEFAULT 0 CHECK (total_xp >= 0 AND total_xp <= 100000000),
  progression_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  loadout_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cerria_profiles_unique_display_name_lower
  ON public.cerria_profiles (lower(display_name));

ALTER TABLE public.cerria_profiles
  ALTER COLUMN auth_mode SET DEFAULT 'solana_wallet',
  ALTER COLUMN cerbuck_balance SET DEFAULT 0,
  ALTER COLUMN cercoin_balance SET DEFAULT 0,
  ALTER COLUMN respite_balance SET DEFAULT 0,
  ALTER COLUMN warzone_gold SET DEFAULT 0,
  ALTER COLUMN owned_token_ids SET DEFAULT '[]'::jsonb;

ALTER TABLE public.cerria_profiles DROP CONSTRAINT IF EXISTS cerria_profiles_auth_mode_check;
ALTER TABLE public.cerria_profiles ADD CONSTRAINT cerria_profiles_auth_mode_check
  CHECK (auth_mode IN ('privy_google_solana', 'solana_wallet', 'guest'));

-- Public safe projection excluding PII (`email`)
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

-- 2. Social & Spatial Radius Chat Messages
CREATE TABLE IF NOT EXISTS public.cerria_social_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name text NOT NULL CHECK (char_length(sender_name) BETWEEN 1 AND 48),
  sender_wallet_address text,
  recipient_name text,
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 280),
  bubble_color text NOT NULL DEFAULT '#38bdf8' CHECK (char_length(bubble_color) <= 16),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Autonomous Agent NPC Merchants (Dynamic Stock/Demand Pricing)
CREATE TABLE IF NOT EXISTS public.cerria_npc_merchants (
  merchant_id text PRIMARY KEY CHECK (merchant_id IN ('lobby_cafe', 'beach_house')),
  npc_name text NOT NULL,
  solana_wallet_address text NOT NULL,
  cercoin_treasury numeric NOT NULL DEFAULT 0 CHECK (cercoin_treasury >= 0 AND cercoin_treasury <= 5000000),
  respite_treasury numeric NOT NULL DEFAULT 0 CHECK (respite_treasury >= 0 AND respite_treasury <= 500000),
  is_bankrupt boolean NOT NULL DEFAULT false,
  stock_by_item jsonb NOT NULL DEFAULT '{}'::jsonb,
  recent_demand_by_item jsonb NOT NULL DEFAULT '{}'::jsonb,
  investors jsonb NOT NULL DEFAULT '[]'::jsonb,
  simulated_day integer NOT NULL DEFAULT 1 CHECK (simulated_day >= 1 AND simulated_day <= 100000),
  last_headline text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Private Citizen House Interior Studio State
CREATE TABLE IF NOT EXISTS public.cerria_house_interiors (
  owner_wallet_address text PRIMARY KEY CHECK (char_length(owner_wallet_address) BETWEEN 2 AND 64),
  active_theme_id text NOT NULL DEFAULT 'theme_japanese_zen',
  daylight_hour numeric NOT NULL DEFAULT 14 CHECK (daylight_hour >= 0 AND daylight_hour <= 24),
  placed_furniture jsonb NOT NULL DEFAULT '[]'::jsonb,
  mood_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Normalized P2P Fish Collectible Marketplace Order Book
CREATE TABLE IF NOT EXISTS public.cerria_fish_listings (
  listing_id text PRIMARY KEY CHECK (char_length(listing_id) BETWEEN 2 AND 96),
  token_id text UNIQUE NOT NULL CHECK (char_length(token_id) BETWEEN 2 AND 96),
  seller_wallet_address text NOT NULL CHECK (char_length(seller_wallet_address) BETWEEN 2 AND 64),
  seller_display_name text NOT NULL DEFAULT 'Citizen Angler',
  species_id text NOT NULL,
  species_name text NOT NULL,
  water_zone text NOT NULL DEFAULT 'East Beach Shoreline',
  rarity text NOT NULL CHECK (rarity IN ('Common', 'Uncommon', 'Rare', 'Epic', 'Mythic', 'Legendary')),
  weight_kg numeric NOT NULL CHECK (weight_kg > 0 AND weight_kg <= 500),
  length_cm numeric NOT NULL DEFAULT 30,
  price_respite numeric NOT NULL CHECK (price_respite >= 1 AND price_respite <= 100000),
  tx_signature text,
  listed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cerria_fish_listings_listed_at
  ON public.cerria_fish_listings (listed_at DESC);

-- 6. Market Transactions, Citizen Pass Ledgers & Claimable Base Plots
CREATE TABLE IF NOT EXISTS public.cerria_market_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id text,
  actor_wallet_address text NOT NULL CHECK (char_length(actor_wallet_address) BETWEEN 2 AND 64),
  action_type text NOT NULL,
  item_id text,
  collectible_token_id text,
  currency text NOT NULL CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'SOL', 'USDC')),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 1000000),
  unit_price numeric NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  reasoning_summary text NOT NULL DEFAULT '' CHECK (char_length(reasoning_summary) <= 280),
  tx_signature text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cerria_market_tx_unique_signature
  ON public.cerria_market_transactions (tx_signature)
  WHERE tx_signature IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cerria_market_tx_actor_created
  ON public.cerria_market_transactions (actor_wallet_address, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cerria_gamepass_nfts (
  token_id text PRIMARY KEY,
  owner_wallet_address text NOT NULL,
  embedded_wallet_address text NOT NULL,
  treasury_respite numeric NOT NULL DEFAULT 0 CHECK (treasury_respite >= 0 AND treasury_respite <= 100000),
  total_earned_respite numeric NOT NULL DEFAULT 0,
  total_paid_out_respite numeric NOT NULL DEFAULT 0,
  pending_payout_respite numeric NOT NULL DEFAULT 0,
  active_access_key text NOT NULL DEFAULT '',
  ownership_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  network text NOT NULL DEFAULT 'devnet' CHECK (network IN ('mainnet-beta', 'devnet')),
  tx_signature text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cerria_base_plots (
  plot_key text PRIMARY KEY,
  team text NOT NULL CHECK (team IN ('blue', 'red')),
  plot_index integer NOT NULL,
  is_model_estate boolean NOT NULL DEFAULT false,
  is_claimed boolean NOT NULL DEFAULT false,
  claimed_by_wallet_address text,
  claimed_by_token_id text,
  base_level integer NOT NULL DEFAULT 1 CHECK (base_level BETWEEN 1 AND 3),
  skin_theme_id text NOT NULL DEFAULT 'default',
  garden_preset_id text NOT NULL DEFAULT 'zen_garden',
  access_mode text NOT NULL DEFAULT 'PUBLIC' CHECK (access_mode IN ('PUBLIC', 'FRIENDS_ONLY', 'PRIVATE')),
  allowed_friends jsonb NOT NULL DEFAULT '[]'::jsonb,
  active_harvesters jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. City Feed Posts & Letters Inbox
CREATE TABLE IF NOT EXISTS public.cerria_city_feed_posts (
  id text PRIMARY KEY,
  author_id text NOT NULL,
  author_wallet_address text,
  author_name text NOT NULL,
  author_avatar_url text,
  author_team text NOT NULL DEFAULT 'blue' CHECK (author_team IN ('blue', 'red')),
  author_gender text NOT NULL DEFAULT 'male' CHECK (author_gender IN ('male', 'female')),
  text text NOT NULL,
  mood text,
  location text,
  photo_url text,
  created_at_ms bigint NOT NULL,
  liked_by_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  comments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cerria_city_feed_posts_created_at_ms
  ON public.cerria_city_feed_posts (created_at_ms DESC);

CREATE TABLE IF NOT EXISTS public.cerria_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_account text NOT NULL CHECK (char_length(recipient_account) BETWEEN 2 AND 96),
  kind text NOT NULL CHECK (char_length(kind) BETWEEN 1 AND 48),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  tx_hash text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cerria_letters_recipient_created_idx
  ON public.cerria_letters (recipient_account, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cerria_letters_tx_hash
  ON public.cerria_letters (tx_hash)
  WHERE tx_hash IS NOT NULL;

-- 8. Locked Contacts Table + Single-Use Solana Auth Nonces
CREATE TABLE IF NOT EXISTS public.cerria_profile_contacts (
  wallet_address text PRIMARY KEY,
  email text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cerria_profile_contacts_email
  ON public.cerria_profile_contacts (email);

ALTER TABLE public.cerria_profile_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cerria_profile_contacts FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.cerria_auth_nonces (
  nonce text PRIMARY KEY CHECK (char_length(nonce) BETWEEN 32 AND 128),
  wallet_address text NOT NULL CHECK (char_length(wallet_address) BETWEEN 32 AND 44),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cerria_auth_nonces_expires_at
  ON public.cerria_auth_nonces (expires_at);

CREATE INDEX IF NOT EXISTS idx_cerria_auth_nonces_wallet
  ON public.cerria_auth_nonces (wallet_address, created_at DESC);

ALTER TABLE public.cerria_auth_nonces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cerria_auth_nonces FROM anon, authenticated;

-- Email extraction trigger & lookup RPC
CREATE OR REPLACE FUNCTION public.cerria_profiles_extract_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NOT NULL AND length(trim(NEW.email)) > 3 THEN
    INSERT INTO public.cerria_profile_contacts (wallet_address, email, updated_at)
    VALUES (NEW.wallet_address, lower(trim(NEW.email)), now())
    ON CONFLICT (wallet_address) DO UPDATE SET email = EXCLUDED.email, updated_at = now();
    NEW.email := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bb_profiles_extract_email ON public.cerria_profiles;
DROP TRIGGER IF EXISTS trg_cerria_profiles_extract_email ON public.cerria_profiles;
CREATE TRIGGER trg_cerria_profiles_extract_email
BEFORE INSERT OR UPDATE ON public.cerria_profiles
FOR EACH ROW EXECUTE FUNCTION public.cerria_profiles_extract_email();

CREATE OR REPLACE FUNCTION public.cerria_lookup_account_by_email(p_email text) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT wallet_address FROM public.cerria_profile_contacts
  WHERE email = lower(trim(p_email)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.cerria_lookup_account_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cerria_lookup_account_by_email(text) TO anon, authenticated;

-- 9. Enable Row Level Security (RLS) Across All Public Tables
ALTER TABLE public.cerria_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_social_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_npc_merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_house_interiors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_fish_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_market_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_gamepass_nfts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_base_plots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_city_feed_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cerria_letters ENABLE ROW LEVEL SECURITY;

-- Hardened RLS Policies:
-- Solana-only / Privy Google writes to `cerria_profiles` and `cerria_house_interiors`
-- are routed server-side via `POST /api/solana` (`profile_sync` / `house_interior_sync`)
-- after verifying the Ed25519 Solana session token.
DROP POLICY IF EXISTS "cerria_profiles_select" ON public.cerria_profiles;
DROP POLICY IF EXISTS "cerria_profiles_insert" ON public.cerria_profiles;
DROP POLICY IF EXISTS "cerria_profiles_update" ON public.cerria_profiles;
CREATE POLICY "cerria_profiles_select" ON public.cerria_profiles
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "cerria_profiles_insert" ON public.cerria_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    char_length(wallet_address) BETWEEN 2 AND 64
    AND cerbuck_balance >= 0 AND cerbuck_balance <= 1000000
    AND cercoin_balance >= 0 AND cercoin_balance <= 1000000
  );
CREATE POLICY "cerria_profiles_update" ON public.cerria_profiles
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cerria_profile_contacts c
      WHERE c.wallet_address = cerria_profiles.wallet_address
        AND c.email = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  )
  WITH CHECK (
    cerbuck_balance <= 1000000
    AND cercoin_balance <= 1000000
    AND respite_balance <= 100000
  );

DROP POLICY IF EXISTS "cerria_social_messages_select" ON public.cerria_social_messages;
CREATE POLICY "cerria_social_messages_select" ON public.cerria_social_messages
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cerria_social_messages_insert" ON public.cerria_social_messages;
CREATE POLICY "cerria_social_messages_insert" ON public.cerria_social_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(trim(message)) BETWEEN 1 AND 280);

DROP POLICY IF EXISTS "cerria_npc_merchants_select" ON public.cerria_npc_merchants;
CREATE POLICY "cerria_npc_merchants_select" ON public.cerria_npc_merchants
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_house_interiors_select" ON public.cerria_house_interiors;
DROP POLICY IF EXISTS "cerria_house_interiors_insert" ON public.cerria_house_interiors;
DROP POLICY IF EXISTS "cerria_house_interiors_update" ON public.cerria_house_interiors;
CREATE POLICY "cerria_house_interiors_select" ON public.cerria_house_interiors
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "cerria_house_interiors_insert" ON public.cerria_house_interiors
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.cerria_profile_contacts c
      WHERE c.wallet_address = cerria_house_interiors.owner_wallet_address
        AND c.email = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );
CREATE POLICY "cerria_house_interiors_update" ON public.cerria_house_interiors
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cerria_profile_contacts c
      WHERE c.wallet_address = cerria_house_interiors.owner_wallet_address
        AND c.email = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  )
  WITH CHECK (daylight_hour >= 0 AND daylight_hour <= 24);

DROP POLICY IF EXISTS "cerria_fish_listings_select" ON public.cerria_fish_listings;
CREATE POLICY "cerria_fish_listings_select" ON public.cerria_fish_listings
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cerria_fish_listings_write" ON public.cerria_fish_listings;
CREATE POLICY "cerria_fish_listings_write" ON public.cerria_fish_listings
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (price_respite >= 1 AND price_respite <= 100000);

DROP POLICY IF EXISTS "cerria_market_transactions_select" ON public.cerria_market_transactions;
CREATE POLICY "cerria_market_transactions_select" ON public.cerria_market_transactions
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cerria_market_transactions_insert" ON public.cerria_market_transactions;
CREATE POLICY "cerria_market_transactions_insert" ON public.cerria_market_transactions
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    currency IN ('CERBUCK', 'CERCOIN')
    OR (
      currency IN ('RESPITE', 'SOL', 'USDC')
      AND tx_signature IS NOT NULL
      AND char_length(tx_signature) BETWEEN 32 AND 96
    )
  );

DROP POLICY IF EXISTS "cerria_gamepass_nfts_select" ON public.cerria_gamepass_nfts;
CREATE POLICY "cerria_gamepass_nfts_select" ON public.cerria_gamepass_nfts
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_base_plots_select" ON public.cerria_base_plots;
CREATE POLICY "cerria_base_plots_select" ON public.cerria_base_plots
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_city_feed_public_read" ON public.cerria_city_feed_posts;
CREATE POLICY "cerria_city_feed_public_read" ON public.cerria_city_feed_posts
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_letters_select" ON public.cerria_letters;
CREATE POLICY "cerria_letters_select" ON public.cerria_letters
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cerria_letters_insert" ON public.cerria_letters;
CREATE POLICY "cerria_letters_insert" ON public.cerria_letters
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(recipient_account) BETWEEN 2 AND 96
    AND char_length(kind) BETWEEN 1 AND 48
    AND char_length(title) BETWEEN 1 AND 160
  );
DROP POLICY IF EXISTS "cerria_letters_update" ON public.cerria_letters;
CREATE POLICY "cerria_letters_update" ON public.cerria_letters
  FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (char_length(recipient_account) BETWEEN 2 AND 96);

-- 10. Kai Autonomous Treasury Agent Tables (`api/npc-trade.ts`)
CREATE TABLE IF NOT EXISTS public.cerria_npc_treasury (
  merchant_location text PRIMARY KEY CHECK (char_length(merchant_location) BETWEEN 1 AND 64),
  ledger jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cerria_npc_treasury ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cerria_npc_treasury_select" ON public.cerria_npc_treasury;
CREATE POLICY "cerria_npc_treasury_select" ON public.cerria_npc_treasury
  FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.cerria_trade_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  npc text NOT NULL DEFAULT 'kai',
  player_account text NOT NULL CHECK (char_length(player_account) BETWEEN 2 AND 64),
  token_id text NOT NULL CHECK (char_length(token_id) BETWEEN 1 AND 96),
  species_id text NOT NULL CHECK (char_length(species_id) BETWEEN 1 AND 64),
  rarity text NOT NULL,
  weight_kg_x100 integer NOT NULL CHECK (weight_kg_x100 > 0),
  base_value_respite integer NOT NULL CHECK (base_value_respite > 0),
  ceiling_respite integer NOT NULL CHECK (ceiling_respite > 0),
  agreed_price_respite integer,
  listing_id text,
  tx_hash text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'expired', 'failed', 'settled')),
  expires_at timestamptz NOT NULL,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cerria_trade_sessions_player_created_idx
  ON public.cerria_trade_sessions (player_account, created_at DESC);

CREATE INDEX IF NOT EXISTS cerria_trade_sessions_status_settled_idx
  ON public.cerria_trade_sessions (status, settled_at DESC);

ALTER TABLE public.cerria_trade_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cerria_trade_sessions_select" ON public.cerria_trade_sessions;
CREATE POLICY "cerria_trade_sessions_select" ON public.cerria_trade_sessions
  FOR SELECT TO anon, authenticated USING (true);

-- Enable Supabase Realtime idempotently across live game tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'cerria_profiles',
    'cerria_base_plots',
    'cerria_npc_merchants',
    'cerria_market_transactions',
    'cerria_house_interiors',
    'cerria_social_messages',
    'cerria_fish_listings'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END;
$$;

-- 11. P0 Friendships, Following & Block Graph (`cerria_friendships`)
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

DROP POLICY IF EXISTS "cerria_friendships_public_read_non_blocked" ON public.cerria_friendships;
CREATE POLICY "cerria_friendships_public_read_non_blocked"
  ON public.cerria_friendships
  FOR SELECT
  TO anon, authenticated
  USING (status <> 'blocked' AND relation_type <> 'block');

REVOKE INSERT, UPDATE, DELETE ON public.cerria_friendships FROM anon, authenticated;

-- 12. P0 Commercial Lot Rentals & Player Storefront Catalogs (`cerria_commercial_lot_rentals`)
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

DROP POLICY IF EXISTS "cerria_lot_rentals_public_read" ON public.cerria_commercial_lot_rentals;
CREATE POLICY "cerria_lot_rentals_public_read"
  ON public.cerria_commercial_lot_rentals
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.cerria_commercial_lot_rentals FROM anon, authenticated;

-- 13. P0 Anti-Farming Daily Economy Claims Ledger (`cerria_daily_economy_claims`)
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

DROP TABLE IF EXISTS public.cerria_relayer_spawn_log;

NOTIFY pgrst, 'reload schema';
