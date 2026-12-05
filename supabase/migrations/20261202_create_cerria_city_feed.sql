-- =============================================================================
-- Cerria City Feed Persistent Table (Replaces Ephemeral /tmp JSON)
-- =============================================================================
-- Enables live cross-player City Feed posts, likes, comments & deletions across
-- all devices and Vercel Serverless invocations.
-- =============================================================================

create table if not exists public.cerria_city_feed_posts (
  id text primary key,
  author_id text not null,
  author_near_account text,
  author_name text not null,
  author_avatar_url text,
  author_team text not null default 'blue' check (author_team in ('blue', 'red')),
  author_gender text not null default 'male' check (author_gender in ('male', 'female')),
  text text not null,
  mood text,
  location text,
  photo_url text,
  created_at_ms bigint not null,
  liked_by_ids jsonb not null default '[]'::jsonb,
  comments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cerria_city_feed_posts_created_at_ms
  on public.cerria_city_feed_posts (created_at_ms desc);

alter table public.cerria_city_feed_posts enable row level security;

drop policy if exists "cerria_city_feed_public_read" on public.cerria_city_feed_posts;
create policy "cerria_city_feed_public_read"
  on public.cerria_city_feed_posts
  for select
  to anon, authenticated
  using (true);

-- Writes (publish, like, comment, delete) are validated server-side via `/api/city-feed`
-- using `service_role`.
