-- =============================================================================
-- Cerria Migration: NEAR Protocol -> Solana (Idempotent & Case-Preserving Base58)
-- =============================================================================
-- Safe to run repeatedly on an existing NEAR-era Supabase database OR a fresh DB.
-- Preserves exact Base58 character casing on all Solana public keys & signatures
-- (NEVER lowercases wallet addresses or transaction signatures).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. cerria_profiles: near_account_id -> wallet_address, auth_mode -> Solana
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_profiles' AND column_name = 'near_account_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_profiles' AND column_name = 'wallet_address'
  ) THEN
    ALTER TABLE public.cerria_profiles RENAME COLUMN near_account_id TO wallet_address;
  END IF;
END $$;

-- Migrate legacy auth_mode values before tightening CHECK constraint
ALTER TABLE public.cerria_profiles DROP CONSTRAINT IF EXISTS bb_profiles_auth_mode_check;
ALTER TABLE public.cerria_profiles DROP CONSTRAINT IF EXISTS cerria_profiles_auth_mode_check;

UPDATE public.cerria_profiles
SET auth_mode = CASE
  WHEN auth_mode = 'social_invisible' THEN 'privy_google_solana'
  WHEN auth_mode IN ('wallet_selector', 'near_wallet') THEN 'solana_wallet'
  WHEN auth_mode IN ('privy_google_solana', 'solana_wallet', 'guest') THEN auth_mode
  ELSE 'guest'
END
WHERE auth_mode NOT IN ('privy_google_solana', 'solana_wallet', 'guest');

ALTER TABLE public.cerria_profiles
  ALTER COLUMN auth_mode SET DEFAULT 'solana_wallet';

ALTER TABLE public.cerria_profiles DROP CONSTRAINT IF EXISTS bb_profiles_auth_mode_check;
ALTER TABLE public.cerria_profiles DROP CONSTRAINT IF EXISTS cerria_profiles_auth_mode_check;
ALTER TABLE public.cerria_profiles ADD CONSTRAINT cerria_profiles_auth_mode_check
  CHECK (auth_mode IN ('privy_google_solana', 'solana_wallet', 'guest'));

DROP VIEW IF EXISTS public.cerria_public_profiles;
CREATE VIEW public.cerria_public_profiles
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
  updated_at
FROM public.cerria_profiles;

GRANT SELECT ON public.cerria_public_profiles TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. cerria_profile_contacts + email extraction trigger & lookup RPC
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_profile_contacts' AND column_name = 'near_account_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_profile_contacts' AND column_name = 'wallet_address'
  ) THEN
    ALTER TABLE public.cerria_profile_contacts RENAME COLUMN near_account_id TO wallet_address;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cerria_profile_contacts_email
  ON public.cerria_profile_contacts (email);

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

-- Refresh cerria_profiles RLS policies to reference wallet_address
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

-- -----------------------------------------------------------------------------
-- 3. cerria_social_messages: sender_near_account -> sender_wallet_address
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_social_messages' AND column_name = 'sender_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_social_messages' AND column_name = 'sender_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_social_messages RENAME COLUMN sender_near_account TO sender_wallet_address;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. cerria_npc_merchants: near_wallet_address -> solana_wallet_address
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_npc_merchants' AND column_name = 'near_wallet_address'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_npc_merchants' AND column_name = 'solana_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_npc_merchants RENAME COLUMN near_wallet_address TO solana_wallet_address;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. cerria_house_interiors: owner_near_account -> owner_wallet_address + RLS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_house_interiors' AND column_name = 'owner_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_house_interiors' AND column_name = 'owner_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_house_interiors RENAME COLUMN owner_near_account TO owner_wallet_address;
  END IF;
END $$;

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

-- -----------------------------------------------------------------------------
-- 6. cerria_fish_listings: seller_near_account -> seller_wallet_address, tx_hash -> tx_signature
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_fish_listings' AND column_name = 'seller_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_fish_listings' AND column_name = 'seller_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_fish_listings RENAME COLUMN seller_near_account TO seller_wallet_address;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_fish_listings' AND column_name = 'tx_hash'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_fish_listings' AND column_name = 'tx_signature'
  ) THEN
    ALTER TABLE public.cerria_fish_listings RENAME COLUMN tx_hash TO tx_signature;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 7. cerria_market_transactions: Solana columns, currencies & anti-replay index
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'actor_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'actor_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_market_transactions RENAME COLUMN actor_near_account TO actor_wallet_address;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'nep245_token_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'collectible_token_id'
  ) THEN
    ALTER TABLE public.cerria_market_transactions RENAME COLUMN nep245_token_id TO collectible_token_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'near_tx_hash'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_market_transactions' AND column_name = 'tx_signature'
  ) THEN
    ALTER TABLE public.cerria_market_transactions RENAME COLUMN near_tx_hash TO tx_signature;
  END IF;
END $$;

ALTER TABLE public.cerria_market_transactions DROP CONSTRAINT IF EXISTS bb_market_transactions_currency_check;
ALTER TABLE public.cerria_market_transactions DROP CONSTRAINT IF EXISTS cerria_market_transactions_currency_check;

UPDATE public.cerria_market_transactions
SET currency = 'SOL'
WHERE currency = 'NEAR';

ALTER TABLE public.cerria_market_transactions ADD CONSTRAINT cerria_market_transactions_currency_check
  CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'SOL', 'USDC'));

-- Partial unique index for on-chain Solana tx_signature replay protection
CREATE UNIQUE INDEX IF NOT EXISTS idx_cerria_market_tx_unique_signature
  ON public.cerria_market_transactions (tx_signature)
  WHERE tx_signature IS NOT NULL AND char_length(tx_signature) >= 64;

CREATE INDEX IF NOT EXISTS idx_cerria_market_tx_actor_created
  ON public.cerria_market_transactions (actor_wallet_address, created_at DESC);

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

-- -----------------------------------------------------------------------------
-- 8. cerria_gamepass_nfts: Solana Citizen Pass columns & cluster constraint
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'owner_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'owner_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_gamepass_nfts RENAME COLUMN owner_near_account TO owner_wallet_address;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'sub_account_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'embedded_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_gamepass_nfts RENAME COLUMN sub_account_id TO embedded_wallet_address;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'tx_hash'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_gamepass_nfts' AND column_name = 'tx_signature'
  ) THEN
    ALTER TABLE public.cerria_gamepass_nfts RENAME COLUMN tx_hash TO tx_signature;
  END IF;
END $$;

UPDATE public.cerria_gamepass_nfts
SET network = CASE
  WHEN network = 'mainnet' THEN 'mainnet-beta'
  WHEN network IN ('mainnet-beta', 'devnet') THEN network
  ELSE 'devnet'
END
WHERE network NOT IN ('mainnet-beta', 'devnet');

ALTER TABLE public.cerria_gamepass_nfts
  ALTER COLUMN network SET DEFAULT 'devnet';
ALTER TABLE public.cerria_gamepass_nfts DROP CONSTRAINT IF EXISTS cerria_gamepass_nfts_network_check;
ALTER TABLE public.cerria_gamepass_nfts ADD CONSTRAINT cerria_gamepass_nfts_network_check
  CHECK (network IN ('mainnet-beta', 'devnet'));

-- -----------------------------------------------------------------------------
-- 9. cerria_base_plots: claimed_by_near_account -> claimed_by_wallet_address
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_base_plots' AND column_name = 'claimed_by_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_base_plots' AND column_name = 'claimed_by_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_base_plots RENAME COLUMN claimed_by_near_account TO claimed_by_wallet_address;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 10. cerria_city_feed_posts: author_near_account -> author_wallet_address
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_city_feed_posts' AND column_name = 'author_near_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cerria_city_feed_posts' AND column_name = 'author_wallet_address'
  ) THEN
    ALTER TABLE public.cerria_city_feed_posts RENAME COLUMN author_near_account TO author_wallet_address;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 11. cerria_letters: preserve case-sensitive recipient_account & tx_hash length
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'cerria_letters'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_cerria_letters_tx_hash
      ON public.cerria_letters (tx_hash)
      WHERE tx_hash IS NOT NULL;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 12. New locked table: cerria_auth_nonces (single-use Solana SIWS nonces)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 13. Deprecate legacy NEAR relayer spawn log table
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.cerria_relayer_spawn_log;

NOTIFY pgrst, 'reload schema';
