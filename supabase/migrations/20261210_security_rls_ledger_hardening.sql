-- ============================================================================
-- CERRIA SOLANA — SECURITY RLS LEDGER & FISH LISTINGS HARDENING (2026-12-10)
-- ============================================================================
-- Restricts direct client-side INSERT/UPDATE/DELETE on authoritative tables
-- (`cerria_market_transactions`, `cerria_fish_listings`) so ledger entries and
-- verified fish payouts are written exclusively by server-side `service_role`.
-- Public read remains available for transparency and marketplace browsing.
-- ============================================================================

-- 1. Lock down `cerria_market_transactions` INSERT to service_role only
DROP POLICY IF EXISTS cerria_market_transactions_insert ON public.cerria_market_transactions;
REVOKE INSERT, UPDATE, DELETE ON public.cerria_market_transactions FROM anon, authenticated;

-- 2. Lock down `cerria_fish_listings` mutations to service_role only
DROP POLICY IF EXISTS cerria_fish_listings_auth_write ON public.cerria_fish_listings;
REVOKE INSERT, UPDATE, DELETE ON public.cerria_fish_listings FROM anon, authenticated;
