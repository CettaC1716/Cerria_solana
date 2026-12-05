export interface CityFeedComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  text: string;
  createdAtMs: number;
}

export interface CityFeedPost {
  id: string;
  authorId: string;
  authorNearAccount?: string | null;
  authorName: string;
  authorAvatarUrl?: string;
  authorTeam: 'blue' | 'red';
  authorGender: 'male' | 'female';
  text: string;
  mood?: string;
  location?: string;
  photoUrl?: string;
  createdAtMs: number;
  likedByIds: string[];
  comments: CityFeedComment[];
}

interface DbCityFeedRow {
  id: string;
  author_id: string;
  author_near_account: string | null;
  author_name: string;
  author_avatar_url: string | null;
  author_team: 'blue' | 'red';
  author_gender: 'male' | 'female';
  text: string;
  mood: string | null;
  location: string | null;
  photo_url: string | null;
  created_at_ms: number | string;
  liked_by_ids: unknown;
  comments: unknown;
}

const MAX_FEED_POSTS = 80;
const MAX_COMMENTS_PER_POST = 30;

// In-memory fallback ONLY when Supabase server credentials are absent (e.g. local unit tests)
let fallbackMemoryPosts: CityFeedPost[] = [];

function getSupabaseServerConfig(): { url: string; serviceKey: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey, anonKey };
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function sanitizePhotoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/docs/')) {
    return trimmed.slice(0, 260);
  }
  if (trimmed.startsWith('https://') && trimmed.length <= 512) {
    return trimmed;
  }
  if (trimmed.startsWith('data:image/') && trimmed.length <= 650_000) {
    return trimmed;
  }
  return undefined;
}

function normalizeComments(raw: unknown): CityFeedComment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c): CityFeedComment | null => {
      if (!c || typeof c !== 'object') return null;
      const co = c as Record<string, unknown>;
      const cid = sanitizeText(co.id, 96);
      const caid = sanitizeText(co.authorId, 96);
      const cname = sanitizeText(co.authorName, 48);
      const ctext = sanitizeText(co.text, 160);
      if (!cid || !caid || !cname || !ctext) return null;
      return {
        id: cid,
        authorId: caid,
        authorName: cname,
        authorAvatarUrl: sanitizePhotoUrl(co.authorAvatarUrl),
        text: ctext,
        createdAtMs:
          typeof co.createdAtMs === 'number' && Number.isFinite(co.createdAtMs)
            ? co.createdAtMs
            : Date.now(),
      };
    })
    .filter((x): x is CityFeedComment => x !== null)
    .slice(-MAX_COMMENTS_PER_POST);
}

function normalizeLikedByIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.map((v) => sanitizeText(v, 96)).filter(Boolean)),
  ).slice(0, 500);
}

function normalizePost(raw: unknown): CityFeedPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeText(obj.id, 96);
  const authorId = sanitizeText(obj.authorId, 96);
  const authorName = sanitizeText(obj.authorName, 48);
  const text = sanitizeText(obj.text, 220);
  if (!id || !authorId || !authorName || !text) return null;

  return {
    id,
    authorId,
    authorNearAccount:
      typeof obj.authorNearAccount === 'string'
        ? sanitizeText(obj.authorNearAccount, 64) || null
        : null,
    authorName,
    authorAvatarUrl: sanitizePhotoUrl(obj.authorAvatarUrl),
    authorTeam: obj.authorTeam === 'red' ? 'red' : 'blue',
    authorGender: obj.authorGender === 'female' ? 'female' : 'male',
    text,
    mood: sanitizeText(obj.mood, 24) || undefined,
    location: sanitizeText(obj.location, 48) || undefined,
    photoUrl: sanitizePhotoUrl(obj.photoUrl),
    createdAtMs:
      typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
        ? Math.floor(obj.createdAtMs)
        : Date.now(),
    likedByIds: normalizeLikedByIds(obj.likedByIds),
    comments: normalizeComments(obj.comments),
  };
}

function rowToPost(row: DbCityFeedRow): CityFeedPost {
  return {
    id: row.id,
    authorId: row.author_id,
    authorNearAccount: row.author_near_account || null,
    authorName: row.author_name,
    authorAvatarUrl: row.author_avatar_url || undefined,
    authorTeam: row.author_team === 'red' ? 'red' : 'blue',
    authorGender: row.author_gender === 'female' ? 'female' : 'male',
    text: row.text,
    mood: row.mood || undefined,
    location: row.location || undefined,
    photoUrl: row.photo_url || undefined,
    createdAtMs: Number(row.created_at_ms) || Date.now(),
    likedByIds: normalizeLikedByIds(row.liked_by_ids),
    comments: normalizeComments(row.comments),
  };
}

function postToRow(post: CityFeedPost): DbCityFeedRow {
  return {
    id: post.id,
    author_id: post.authorId,
    author_near_account: post.authorNearAccount || null,
    author_name: post.authorName,
    author_avatar_url: post.authorAvatarUrl || null,
    author_team: post.authorTeam,
    author_gender: post.authorGender,
    text: post.text,
    mood: post.mood || null,
    location: post.location || null,
    photo_url: post.photoUrl || null,
    created_at_ms: Math.floor(post.createdAtMs),
    liked_by_ids: post.likedByIds,
    comments: post.comments,
  };
}

async function fetchPostsFromStore(): Promise<CityFeedPost[]> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return [...fallbackMemoryPosts].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }
  const resp = await fetch(
    `${cfg.url}/rest/v1/cerria_city_feed_posts?select=*&order=created_at_ms.desc&limit=${MAX_FEED_POSTS}`,
    {
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
    },
  );
  if (!resp.ok) {
    return [...fallbackMemoryPosts].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }
  const rows = (await resp.json().catch(() => [])) as DbCityFeedRow[];
  return Array.isArray(rows) ? rows.map(rowToPost) : [];
}

async function fetchSinglePostFromStore(postId: string): Promise<CityFeedPost | null> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    return fallbackMemoryPosts.find((p) => p.id === postId) ?? null;
  }
  const resp = await fetch(
    `${cfg.url}/rest/v1/cerria_city_feed_posts?select=*&id=eq.${encodeURIComponent(postId)}&limit=1`,
    {
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
    },
  );
  if (!resp.ok) return null;
  const rows = (await resp.json().catch(() => [])) as DbCityFeedRow[];
  return Array.isArray(rows) && rows[0] ? rowToPost(rows[0]) : null;
}

async function upsertPostToStore(post: CityFeedPost): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    const idx = fallbackMemoryPosts.findIndex((p) => p.id === post.id);
    if (idx >= 0) fallbackMemoryPosts[idx] = post;
    else fallbackMemoryPosts = [post, ...fallbackMemoryPosts].slice(0, MAX_FEED_POSTS);
    return true;
  }
  const resp = await fetch(`${cfg.url}/rest/v1/cerria_city_feed_posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(postToRow(post)),
  });
  return resp.ok;
}

async function patchPostInStore(
  postId: string,
  patch: Partial<Pick<DbCityFeedRow, 'liked_by_ids' | 'comments'>>,
): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    const target = fallbackMemoryPosts.find((p) => p.id === postId);
    if (!target) return false;
    if (patch.liked_by_ids !== undefined) target.likedByIds = normalizeLikedByIds(patch.liked_by_ids);
    if (patch.comments !== undefined) target.comments = normalizeComments(patch.comments);
    return true;
  }
  const resp = await fetch(
    `${cfg.url}/rest/v1/cerria_city_feed_posts?id=eq.${encodeURIComponent(postId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(patch),
    },
  );
  return resp.ok;
}

async function deletePostFromStore(postId: string): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) {
    fallbackMemoryPosts = fallbackMemoryPosts.filter((p) => p.id !== postId);
    return true;
  }
  const resp = await fetch(
    `${cfg.url}/rest/v1/cerria_city_feed_posts?id=eq.${encodeURIComponent(postId)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Prefer: 'return=minimal',
      },
    },
  );
  return resp.ok;
}

async function verifyCityFeedBearer(authHeader: string | undefined): Promise<{ id: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const cfg = getSupabaseServerConfig();
  if (!cfg) return null;
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: { apikey: cfg.anonKey || cfg.serviceKey, Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return null;
    const user = (await resp.json()) as { id?: string };
    return user?.id ? { id: user.id } : null;
  } catch {
    return null;
  }
}

/**
 * Verifies that a Privy-email or NEAR-subaccount citizen actually exists in `cerria_profiles`
 * so registered Cerria citizens can publish & manage their own City Feed posts seamlessly
 * even when authenticated via Privy/NEAR rather than Supabase Auth JWT.
 */
async function verifyRegisteredCitizenAccount(
  candidateAccounts: ReadonlyArray<string | null | undefined>,
): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return false;
  for (const raw of candidateAccounts) {
    const clean = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (!clean || clean.length < 3 || clean.length > 64) continue;
    if (!/^[a-z0-9._-]+$/.test(clean)) continue;
    try {
      const resp = await fetch(
        `${cfg.url}/rest/v1/cerria_profiles?select=near_account_id&near_account_id=eq.${encodeURIComponent(clean)}&limit=1`,
        {
          headers: {
            apikey: cfg.serviceKey,
            Authorization: `Bearer ${cfg.serviceKey}`,
          },
        },
      );
      if (resp.ok) {
        const rows = (await resp.json().catch(() => [])) as Array<{ near_account_id?: string }>;
        if (Array.isArray(rows) && rows.length > 0) return true;
      }
    } catch {
      // try next candidate
    }
  }
  return false;
}

export async function handleCityFeedGetRequest(): Promise<{
  status: number;
  payload: { ok: boolean; posts: CityFeedPost[] };
}> {
  const posts = await fetchPostsFromStore();
  return {
    status: 200,
    payload: {
      ok: true,
      posts,
    },
  };
}

export async function handleCityFeedActionRequest(
  body: Record<string, unknown>,
  authHeader?: string,
): Promise<{ status: number; payload: unknown }> {
  const action = sanitizeText(body.action, 32);

  if (action === 'publish') {
    const candidate = normalizePost(body.post);
    if (!candidate) {
      return { status: 400, payload: { ok: false, error: 'Invalid post payload' } };
    }
    const authedUser = await verifyCityFeedBearer(authHeader);
    const hasRegisteredProfile = authedUser
      ? true
      : await verifyRegisteredCitizenAccount([candidate.authorNearAccount, candidate.authorId]);
    if (!hasRegisteredProfile) {
      return { status: 401, payload: { ok: false, error: 'Signed-in citizen account required to publish' } };
    }
    const saved = await upsertPostToStore(candidate);
    if (!saved) {
      return { status: 500, payload: { ok: false, error: 'Failed to save City Feed post' } };
    }
    const posts = await fetchPostsFromStore();
    return { status: 200, payload: { ok: true, post: candidate, posts } };
  }

  if (action === 'toggle_like') {
    const postId = sanitizeText(body.postId, 96);
    const actorId = sanitizeText(body.actorId, 96);
    if (!postId || !actorId) {
      return { status: 400, payload: { ok: false, error: 'Missing postId or actorId' } };
    }
    const post = await fetchSinglePostFromStore(postId);
    if (!post) {
      return { status: 404, payload: { ok: false, error: 'Post not found' } };
    }
    const hasLiked = post.likedByIds.includes(actorId);
    const nextLiked = hasLiked
      ? post.likedByIds.filter((id) => id !== actorId)
      : [...post.likedByIds, actorId];
    post.likedByIds = nextLiked;
    await patchPostInStore(postId, { liked_by_ids: nextLiked });
    const posts = await fetchPostsFromStore();
    return { status: 200, payload: { ok: true, post, posts } };
  }

  if (action === 'comment') {
    const postId = sanitizeText(body.postId, 96);
    const rawComment = body.comment as Record<string, unknown> | undefined;
    if (!postId || !rawComment || typeof rawComment !== 'object') {
      return { status: 400, payload: { ok: false, error: 'Invalid comment payload' } };
    }
    const post = await fetchSinglePostFromStore(postId);
    if (!post) {
      return { status: 404, payload: { ok: false, error: 'Post not found' } };
    }
    const cid = sanitizeText(rawComment.id, 96) || `cmt-${Date.now().toString(36)}`;
    const authorId = sanitizeText(rawComment.authorId, 96);
    const authorName = sanitizeText(rawComment.authorName, 48);
    const text = sanitizeText(rawComment.text, 160);
    if (!authorId || !authorName || !text) {
      return { status: 400, payload: { ok: false, error: 'Comment text required' } };
    }
    if (!post.comments.some((c) => c.id === cid)) {
      const nextComments: CityFeedComment[] = [
        ...post.comments,
        {
          id: cid,
          authorId,
          authorName,
          authorAvatarUrl: sanitizePhotoUrl(rawComment.authorAvatarUrl),
          text,
          createdAtMs:
            typeof rawComment.createdAtMs === 'number' && Number.isFinite(rawComment.createdAtMs)
              ? rawComment.createdAtMs
              : Date.now(),
        },
      ].slice(-MAX_COMMENTS_PER_POST);
      post.comments = nextComments;
      await patchPostInStore(postId, { comments: nextComments });
    }
    const posts = await fetchPostsFromStore();
    return { status: 200, payload: { ok: true, post, posts } };
  }

  if (action === 'delete') {
    const postId = sanitizeText(body.postId, 96);
    const actorId = sanitizeText(body.actorId, 96);
    if (!postId || !actorId) {
      return { status: 400, payload: { ok: false, error: 'Missing postId or actorId' } };
    }
    const target = await fetchSinglePostFromStore(postId);
    if (!target) {
      const posts = await fetchPostsFromStore();
      return { status: 200, payload: { ok: true, posts } };
    }
    const matchesAuthor =
      target.authorId.toLowerCase() === actorId.toLowerCase() ||
      (target.authorNearAccount &&
        target.authorNearAccount.toLowerCase() === actorId.toLowerCase());
    if (!matchesAuthor) {
      return { status: 403, payload: { ok: false, error: 'Forbidden' } };
    }
    const authedUser = await verifyCityFeedBearer(authHeader);
    const hasRegisteredProfile = authedUser
      ? true
      : await verifyRegisteredCitizenAccount([actorId, target.authorNearAccount, target.authorId]);
    if (!hasRegisteredProfile) {
      return { status: 401, payload: { ok: false, error: 'Authentication required to delete' } };
    }
    await deletePostFromStore(postId);
    const posts = await fetchPostsFromStore();
    return { status: 200, payload: { ok: true, posts } };
  }

  return { status: 400, payload: { ok: false, error: 'Unsupported city-feed action' } };
}

const CITY_FEED_ALLOWED_ORIGINS = [
  'https://cerria-social-games.vercel.app',
  'https://cettac1716.github.io',
  'https://buddies-rouge.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
];

export default async function handler(req: any, res: any): Promise<void> {
  const requestOrigin = String(req.headers?.origin || '');
  if (CITY_FEED_ALLOWED_ORIGINS.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  try {
    if (req.method === 'GET') {
      const result = await handleCityFeedGetRequest();
      res.status(result.status).json(result.payload);
      return;
    }
    if (req.method === 'POST') {
      let body: Record<string, unknown>;
      try {
        body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      } catch {
        res.status(400).json({ ok: false, error: 'Invalid JSON body' });
        return;
      }
      const authHeader =
        typeof req.headers?.authorization === 'string' ? req.headers.authorization : undefined;
      const result = await handleCityFeedActionRequest(body, authHeader);
      res.status(result.status).json(result.payload);
      return;
    }
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
