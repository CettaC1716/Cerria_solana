-- Idempotent migration: rename all public.bb_* tables, views, triggers, functions, and policies to public.cerria_*
-- Also folds warzone_gold -> cerbuck_balance and removes 'GOLD' from cerria_market_transactions.
-- Safe to run once in Supabase SQL Editor, even on partial schemas.

DO $$
DECLARE
  tbl_pair text[];
  pairs text[][] := ARRAY[
    ARRAY['bb_profiles', 'cerria_profiles'],
    ARRAY['bb_social_messages', 'cerria_social_messages'],
    ARRAY['bb_npc_merchants', 'cerria_npc_merchants'],
    ARRAY['bb_house_interiors', 'cerria_house_interiors'],
    ARRAY['bb_fish_listings', 'cerria_fish_listings'],
    ARRAY['bb_market_transactions', 'cerria_market_transactions'],
    ARRAY['bb_gamepass_nfts', 'cerria_gamepass_nfts'],
    ARRAY['bb_base_plots', 'cerria_base_plots'],
    ARRAY['bb_profile_contacts', 'cerria_profile_contacts'],
    ARRAY['bb_relayer_spawn_log', 'cerria_relayer_spawn_log'],
    ARRAY['bb_npc_treasury', 'cerria_npc_treasury'],
    ARRAY['bb_trade_sessions', 'cerria_trade_sessions']
  ];
BEGIN
  FOREACH tbl_pair SLICE 1 IN ARRAY pairs
  LOOP
    IF to_regclass('public.' || tbl_pair[1]) IS NOT NULL
       AND to_regclass('public.' || tbl_pair[2]) IS NULL THEN
      EXECUTE format('ALTER TABLE public.%I RENAME TO %I', tbl_pair[1], tbl_pair[2]);
    END IF;
  END LOOP;
END;
$$;

-- Ensure cerria_profile_contacts exists and is locked down
CREATE TABLE IF NOT EXISTS public.cerria_profile_contacts (
  near_account_id text PRIMARY KEY,
  email text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cerria_profile_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cerria_profile_contacts FROM anon, authenticated;

-- Revoke anon/authenticated access on cerria_relayer_spawn_log if it exists
DO $$
BEGIN
  IF to_regclass('public.cerria_relayer_spawn_log') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "bb_relayer_spawn_log_select" ON public.cerria_relayer_spawn_log';
    EXECUTE 'DROP POLICY IF EXISTS "bb_relayer_spawn_log_insert" ON public.cerria_relayer_spawn_log';
    EXECUTE 'REVOKE ALL ON public.cerria_relayer_spawn_log FROM anon, authenticated';
  END IF;
END;
$$;

-- Recreate cerria_profiles_extract_email() trigger & cerria_lookup_account_by_email() RPC
DROP FUNCTION IF EXISTS public.bb_profiles_extract_email() CASCADE;
CREATE OR REPLACE FUNCTION public.cerria_profiles_extract_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NOT NULL AND length(trim(NEW.email)) > 3 THEN
    INSERT INTO public.cerria_profile_contacts (near_account_id, email, updated_at)
    VALUES (NEW.near_account_id, lower(trim(NEW.email)), now())
    ON CONFLICT (near_account_id) DO UPDATE SET email = EXCLUDED.email, updated_at = now();
    NEW.email := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.cerria_lookup_account_by_email(p_email text) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT near_account_id FROM public.cerria_profile_contacts
  WHERE email = lower(trim(p_email)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.cerria_lookup_account_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cerria_lookup_account_by_email(text) TO anon, authenticated;

-- Recreate public.cerria_public_profiles view, fold warzone_gold, and update cerria_profiles policies
DROP VIEW IF EXISTS public.bb_public_profiles;
DO $$
BEGIN
  IF to_regclass('public.cerria_profiles') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'cerria_profiles' AND column_name = 'warzone_gold'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'cerria_profiles' AND column_name = 'cerbuck_balance'
    ) THEN
      UPDATE public.cerria_profiles
      SET cerbuck_balance = LEAST(1000000, cerbuck_balance + warzone_gold),
          warzone_gold = 0
      WHERE warzone_gold > 0;
    END IF;

    DROP TRIGGER IF EXISTS trg_bb_profiles_extract_email ON public.cerria_profiles;
    DROP TRIGGER IF EXISTS trg_cerria_profiles_extract_email ON public.cerria_profiles;
    CREATE TRIGGER trg_cerria_profiles_extract_email
    BEFORE INSERT OR UPDATE ON public.cerria_profiles
    FOR EACH ROW EXECUTE FUNCTION public.cerria_profiles_extract_email();

    DROP VIEW IF EXISTS public.cerria_public_profiles;
    CREATE OR REPLACE VIEW public.cerria_public_profiles
    WITH (security_invoker = true) AS
    SELECT
      id,
      near_account_id,
      auth_mode,
      display_name,
      cerbuck_balance,
      cercoin_balance,
      respite_balance,
      warzone_gold,
      owned_token_ids,
      unlocked_skins,
      updated_at
    FROM public.cerria_profiles;

    GRANT SELECT ON public.cerria_public_profiles TO anon, authenticated;

    DROP POLICY IF EXISTS "bb_profiles_select" ON public.cerria_profiles;
    DROP POLICY IF EXISTS "cerria_profiles_select" ON public.cerria_profiles;
    CREATE POLICY "cerria_profiles_select" ON public.cerria_profiles FOR SELECT TO anon, authenticated USING (true);

    DROP POLICY IF EXISTS "bb_profiles_insert" ON public.cerria_profiles;
    DROP POLICY IF EXISTS "cerria_profiles_insert" ON public.cerria_profiles;
    CREATE POLICY "cerria_profiles_insert" ON public.cerria_profiles FOR INSERT TO authenticated
      WITH CHECK (
        char_length(near_account_id) BETWEEN 2 AND 64
        AND cerbuck_balance >= 0 AND cerbuck_balance <= 1000000
        AND cercoin_balance >= 0 AND cercoin_balance <= 1000000
      );

    DROP POLICY IF EXISTS "bb_profiles_update" ON public.cerria_profiles;
    DROP POLICY IF EXISTS "cerria_profiles_update" ON public.cerria_profiles;
    CREATE POLICY "cerria_profiles_update" ON public.cerria_profiles FOR UPDATE TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.cerria_profile_contacts c
          WHERE c.near_account_id = cerria_profiles.near_account_id
            AND c.email = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
      )
      WITH CHECK (cerbuck_balance <= 1000000 AND cercoin_balance <= 1000000 AND respite_balance <= 100000);
  END IF;
END;
$$;

-- Update cerria_market_transactions currency ('GOLD' -> 'CERBUCK') and RLS policy
DO $$
BEGIN
  IF to_regclass('public.cerria_market_transactions') IS NOT NULL THEN
    ALTER TABLE public.cerria_market_transactions DROP CONSTRAINT IF EXISTS bb_market_transactions_currency_check;
    ALTER TABLE public.cerria_market_transactions DROP CONSTRAINT IF EXISTS cerria_market_transactions_currency_check;
    UPDATE public.cerria_market_transactions SET currency = 'CERBUCK' WHERE currency = 'GOLD';
    ALTER TABLE public.cerria_market_transactions
      ADD CONSTRAINT cerria_market_transactions_currency_check
      CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'NEAR'));

    DROP POLICY IF EXISTS "bb_market_transactions_insert" ON public.cerria_market_transactions;
    DROP POLICY IF EXISTS "cerria_market_transactions_insert" ON public.cerria_market_transactions;
    CREATE POLICY "cerria_market_transactions_insert" ON public.cerria_market_transactions
      FOR INSERT TO anon, authenticated
      WITH CHECK (
        currency IN ('CERBUCK', 'CERCOIN')
        OR (currency IN ('RESPITE', 'NEAR') AND near_tx_hash IS NOT NULL AND char_length(near_tx_hash) > 0)
      );
  END IF;
END;
$$;
