-- Idempotent migration: unify Warzone Gold into CerBucks (CERBUCK)
-- Safe to run once in Supabase SQL Editor, even on partial schemas.

DO $$
BEGIN
  IF to_regclass('public.bb_profiles') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'bb_profiles' AND column_name = 'warzone_gold'
     )
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'bb_profiles' AND column_name = 'cerbuck_balance'
     ) THEN
    UPDATE public.bb_profiles
    SET cerbuck_balance = LEAST(1000000, cerbuck_balance + warzone_gold),
        warzone_gold = 0
    WHERE warzone_gold > 0;
  END IF;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.bb_market_transactions') IS NOT NULL THEN
    ALTER TABLE public.bb_market_transactions DROP CONSTRAINT IF EXISTS bb_market_transactions_currency_check;
    UPDATE public.bb_market_transactions SET currency = 'CERBUCK' WHERE currency = 'GOLD';
    ALTER TABLE public.bb_market_transactions
      ADD CONSTRAINT bb_market_transactions_currency_check
      CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'NEAR'));

    DROP POLICY IF EXISTS "bb_market_transactions_insert" ON public.bb_market_transactions;
    CREATE POLICY "bb_market_transactions_insert" ON public.bb_market_transactions
      FOR INSERT TO anon, authenticated
      WITH CHECK (
        currency IN ('CERBUCK', 'CERCOIN')
        OR (currency IN ('RESPITE', 'NEAR') AND near_tx_hash IS NOT NULL AND char_length(near_tx_hash) > 0)
      );
  END IF;
END;
$$;
