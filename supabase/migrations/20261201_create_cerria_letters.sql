-- Create missing `public.cerria_letters` table used for friend requests,
-- trade offers, invitations, purchase receipts, and Cerria OS Letters inbox.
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

ALTER TABLE public.cerria_letters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cerria_letters_select" ON public.cerria_letters;
CREATE POLICY "cerria_letters_select" ON public.cerria_letters
  FOR SELECT TO anon, authenticated
  USING (true);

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

NOTIFY pgrst, 'reload schema';
