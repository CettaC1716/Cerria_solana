-- Security & Anti-Botfarm RLS Hardening (2026-12-07)
-- 1. Prevent anonymous email -> wallet PII enumeration via SECURITY DEFINER RPC.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'cerria_lookup_account_by_email'
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.cerria_lookup_account_by_email(text) FROM anon;
  END IF;
END $$;

-- 2. Lock down cerria_trade_sessions to service_role only (server api/npc-trade.ts).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cerria_trade_sessions') THEN
    ALTER TABLE public.cerria_trade_sessions ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS cerria_trade_sessions_anon_all ON public.cerria_trade_sessions;
    DROP POLICY IF EXISTS cerria_trade_sessions_public_read ON public.cerria_trade_sessions;
    DROP POLICY IF EXISTS cerria_trade_sessions_write ON public.cerria_trade_sessions;
  END IF;
END $$;

-- 3. Restrict cerria_market_transactions direct INSERT from anonymous callers (prevent forged receipts).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cerria_market_transactions') THEN
    DROP POLICY IF EXISTS cerria_market_transactions_insert ON public.cerria_market_transactions;
    CREATE POLICY cerria_market_transactions_insert
      ON public.cerria_market_transactions
      FOR INSERT
      TO authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- 4. Restrict cerria_fish_listings mutations from anonymous callers (keep public board SELECT).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cerria_fish_listings') THEN
    DROP POLICY IF EXISTS cerria_fish_listings_write ON public.cerria_fish_listings;
    DROP POLICY IF EXISTS cerria_fish_listings_auth_write ON public.cerria_fish_listings;
    CREATE POLICY cerria_fish_listings_auth_write
      ON public.cerria_fish_listings
      FOR ALL
      TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
