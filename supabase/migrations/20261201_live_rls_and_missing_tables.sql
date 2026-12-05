-- Live Supabase hardening & missing backend tables migration
-- 1. Create missing backend tables required by api/near-relayer.ts & api/npc-trade.ts
CREATE TABLE IF NOT EXISTS public.cerria_relayer_spawn_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text NOT NULL,
  sub_account_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cerria_relayer_spawn_log_ip_created_idx
  ON public.cerria_relayer_spawn_log (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS cerria_relayer_spawn_log_created_idx
  ON public.cerria_relayer_spawn_log (created_at DESC);
ALTER TABLE public.cerria_relayer_spawn_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cerria_relayer_spawn_log FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.cerria_npc_treasury (
  merchant_location text PRIMARY KEY CHECK (char_length(merchant_location) BETWEEN 1 AND 64),
  ledger jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cerria_npc_treasury ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cerria_npc_treasury_select" ON public.cerria_npc_treasury;
CREATE POLICY "cerria_npc_treasury_select" ON public.cerria_npc_treasury FOR SELECT TO anon, authenticated USING (true);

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
CREATE POLICY "cerria_trade_sessions_select" ON public.cerria_trade_sessions FOR SELECT TO anon, authenticated USING (true);

-- 2. Drop all legacy permissive bb_*_public_all policies so strict RLS is actually enforced
DROP POLICY IF EXISTS "bb_profiles_public_all" ON public.cerria_profiles;
DROP POLICY IF EXISTS "bb_base_plots_public_all" ON public.cerria_base_plots;
DROP POLICY IF EXISTS "bb_fish_listings_public_all" ON public.cerria_fish_listings;
DROP POLICY IF EXISTS "bb_gamepass_nfts_public_all" ON public.cerria_gamepass_nfts;
DROP POLICY IF EXISTS "bb_house_interiors_public_all" ON public.cerria_house_interiors;
DROP POLICY IF EXISTS "bb_market_transactions_public_all" ON public.cerria_market_transactions;
DROP POLICY IF EXISTS "bb_npc_merchants_public_all" ON public.cerria_npc_merchants;
DROP POLICY IF EXISTS "bb_social_messages_public_all" ON public.cerria_social_messages;

-- 3. Ensure clean SELECT policies exist on all public-readable tables
DROP POLICY IF EXISTS "cerria_base_plots_select" ON public.cerria_base_plots;
CREATE POLICY "cerria_base_plots_select" ON public.cerria_base_plots FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_fish_listings_select" ON public.cerria_fish_listings;
CREATE POLICY "cerria_fish_listings_select" ON public.cerria_fish_listings FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_gamepass_nfts_select" ON public.cerria_gamepass_nfts;
CREATE POLICY "cerria_gamepass_nfts_select" ON public.cerria_gamepass_nfts FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_house_interiors_select" ON public.cerria_house_interiors;
CREATE POLICY "cerria_house_interiors_select" ON public.cerria_house_interiors FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_market_transactions_select" ON public.cerria_market_transactions;
CREATE POLICY "cerria_market_transactions_select" ON public.cerria_market_transactions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_npc_merchants_select" ON public.cerria_npc_merchants;
CREATE POLICY "cerria_npc_merchants_select" ON public.cerria_npc_merchants FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_social_messages_select" ON public.cerria_social_messages;
CREATE POLICY "cerria_social_messages_select" ON public.cerria_social_messages FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cerria_social_messages_insert" ON public.cerria_social_messages;
CREATE POLICY "cerria_social_messages_insert" ON public.cerria_social_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(message) BETWEEN 1 AND 280 AND char_length(sender_name) BETWEEN 1 AND 48);
