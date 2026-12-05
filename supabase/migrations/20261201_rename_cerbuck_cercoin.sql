-- Idempotent migration: rename legacy LUL/CYON columns and currency values to CERBUCK/CERCOIN
-- Safe to run once in Supabase SQL Editor, even on partial schemas.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bb_profiles' AND column_name = 'lul_balance'
  ) THEN
    ALTER TABLE public.bb_profiles RENAME COLUMN lul_balance TO cerbuck_balance;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bb_profiles' AND column_name = 'cyon_balance'
  ) THEN
    ALTER TABLE public.bb_profiles RENAME COLUMN cyon_balance TO cercoin_balance;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bb_npc_merchants' AND column_name = 'cyon_treasury'
  ) THEN
    ALTER TABLE public.bb_npc_merchants RENAME COLUMN cyon_treasury TO cercoin_treasury;
  END IF;
END;
$$;

-- Ensure bb_profile_contacts exists before referencing it in bb_profiles_update policy
CREATE TABLE IF NOT EXISTS public.bb_profile_contacts (
  near_account_id text PRIMARY KEY,
  email text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_profile_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bb_profile_contacts FROM anon, authenticated;

-- Recreate public.bb_public_profiles view and update bb_profiles RLS policies if bb_profiles exists
DO $$
BEGIN
  IF to_regclass('public.bb_profiles') IS NOT NULL THEN
    DROP VIEW IF EXISTS public.bb_public_profiles;
    CREATE OR REPLACE VIEW public.bb_public_profiles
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
    FROM public.bb_profiles;

    GRANT SELECT ON public.bb_public_profiles TO anon, authenticated;

    DROP POLICY IF EXISTS "bb_profiles_insert" ON public.bb_profiles;
    CREATE POLICY "bb_profiles_insert" ON public.bb_profiles FOR INSERT TO authenticated
      WITH CHECK (
        char_length(near_account_id) BETWEEN 2 AND 64
        AND cerbuck_balance >= 0 AND cerbuck_balance <= 1000000
        AND cercoin_balance >= 0 AND cercoin_balance <= 1000000
      );

    DROP POLICY IF EXISTS "bb_profiles_update" ON public.bb_profiles;
    CREATE POLICY "bb_profiles_update" ON public.bb_profiles FOR UPDATE TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.bb_profile_contacts c
          WHERE c.near_account_id = bb_profiles.near_account_id
            AND c.email = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
      )
      WITH CHECK (cerbuck_balance <= 1000000 AND cercoin_balance <= 1000000 AND respite_balance <= 100000);
  END IF;
END;
$$;

-- Migrate bb_market_transactions.currency values, CHECK constraint, and RLS policy if table exists
DO $$
BEGIN
  IF to_regclass('public.bb_market_transactions') IS NOT NULL THEN
    ALTER TABLE public.bb_market_transactions DROP CONSTRAINT IF EXISTS bb_market_transactions_currency_check;
    UPDATE public.bb_market_transactions SET currency = 'CERBUCK' WHERE currency = 'LUL';
    UPDATE public.bb_market_transactions SET currency = 'CERCOIN' WHERE currency = 'CYON';
    ALTER TABLE public.bb_market_transactions
      ADD CONSTRAINT bb_market_transactions_currency_check
      CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'GOLD', 'NEAR'));

    DROP POLICY IF EXISTS "bb_market_transactions_insert" ON public.bb_market_transactions;
    CREATE POLICY "bb_market_transactions_insert" ON public.bb_market_transactions
      FOR INSERT TO anon, authenticated
      WITH CHECK (
        currency IN ('CERBUCK', 'CERCOIN', 'GOLD')
        OR (currency IN ('RESPITE', 'NEAR') AND near_tx_hash IS NOT NULL AND char_length(near_tx_hash) > 0)
      );
  END IF;
END;
$$;
