/**
 * Supabase Full-Stack Client for Cerria
 * Handles:
 * - Real-time Social Chat (`cerria_social_messages`)
 * - Player Profile & Balances (`cerria_profiles`)
 * - Autonomous AI Merchant State & Market Transactions (`cerria_npc_merchants`, `cerria_market_transactions`)
 * - Solana Citizen Pass Ledgers (`cerria_gamepass_nfts`)
 * - Safezone / Warzone Claimed Base Plots (`cerria_base_plots`)
 * - 3D Private House Interior State (`cerria_house_interiors`)
 */

import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import {
  normalizeLetterDecisionState,
  normalizeLetterKind,
  type CerriaLetter,
  type CerriaLetterDecisionState,
  type CerriaLetterInputKind,
  type CerriaLetterKind,
  type CerriaLetterPayload,
} from './lettersRules';
import { SOLANA_CONFIG, isValidSolanaAddress } from './solanaConfig';
import type {
  SolanaCitizenPassLedger,
  SolanaCluster,
  SolanaCollectibleOwnershipEntry,
} from './solanaTypes';
import {
  mergeCollectionPassMarketListings,
  readCollectionPassMarketListings,
  saveCollectionPassMarketListings,
  type CollectionPassMarketListing,
} from './citizenPassport';
import { getStoredSolanaSession } from './solanaClient';
import {
  FISH_SPECIES_CATALOG,
  formatFishingWaterZoneLabel,
  type FishNftMarketplaceListing,
  type FishingWaterZoneId,
} from '../game/cerriaFishingMarket';
import type { NpcTreasuryLedger } from '../game/cerriaMerchantPricing';
import {
  reconcileWorldPeerPacket,
  resolveContrastingTextColor,
  sanitizeHexColor,
} from '../game/cerriaRemotePresenceSync';
import {
  DEFAULT_PLAYER_ROLE_BADGE,
  isPlayerRoleBadgeId,
  parseProfileIdentityFromSkinsTags,
  sanitizeLinkInput,
  sanitizeProjectName,
  type PlayerRoleBadgeId,
} from '../game/cerriaProfileIdentity';
import {
  isApartmentVisitPermission,
  isPrivateMessagePermission,
  parsePrivacySettingsFromSkinsTags,
  type ApartmentVisitPermission,
  type PrivateMessagePermission,
} from '../game/cerriaPrivacySettings';
import { parseSocialGraphFromSkinsTags } from '../game/cerriaSocialGraph';

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

const SUPABASE_URL = (metaEnv.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (metaEnv.VITE_SUPABASE_ANON_KEY || '').trim();

export function isValidSupabaseConfig(url: string, anonKey: string): boolean {
  if (!url || !anonKey) return false;
  if (
    url.includes('your-project-ref.supabase.co') ||
    url.includes('placeholder') ||
    url.includes('example.supabase.co') ||
    anonKey === 'your-anon-key-here' ||
    anonKey === 'placeholder'
  ) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = isValidSupabaseConfig(SUPABASE_URL, SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export interface DbPlayerProfile {
  id: string;
  wallet_address?: string;
  near_account_id: string;
  auth_mode: 'privy_google_solana' | 'solana_wallet' | 'guest' | 'social_invisible' | 'wallet_selector';
  display_name: string;
  email: string | null;
  cerbuck_balance: number;
  cercoin_balance: number;
  respite_balance: number;
  warzone_gold: number;
  owned_token_ids: string[];
  unlocked_skins: string[];
  avatar_url?: string | null;
  status_photo_url?: string | null;
  status_caption?: string | null;
  role_badge?: string | null;
  building_project?: string | null;
  social_links?: Record<string, string> | null;
  privacy_settings?: Record<string, unknown> | null;
  total_xp?: number | null;
  progression_json?: Record<string, unknown> | null;
  loadout_prefs?: Record<string, unknown> | null;
  updated_at?: string;
}

export interface DbNpcMerchantRow {
  merchant_id: 'lobby_cafe' | 'beach_house';
  npc_name: string;
  solana_wallet_address?: string;
  near_wallet_address: string;
  cercoin_treasury: number;
  respite_treasury: number;
  is_bankrupt: boolean;
  stock_by_item: Record<string, number>;
  recent_demand_by_item: Record<string, number>;
  investors: Array<{
    investorName: string;
    investedCercoin: number;
    sharePercent: number;
    dividendsPaidCercoin: number;
  }>;
  simulated_day: number;
  last_headline: string;
  updated_at?: string;
}

export interface DbSocialMessageRow {
  id: string;
  sender_name: string;
  sender_wallet_address?: string | null;
  sender_near_account: string | null;
  recipient_name: string | null;
  message: string;
  bubble_color: string;
  created_at: string;
  client_msg_id?: string;
  bubble_text_color?: string;
  room_id?: string;
  is_broadcast?: boolean;
}

export interface DbHouseInteriorRow {
  owner_wallet_address?: string;
  owner_near_account: string;
  active_theme_id: string;
  daylight_hour: number;
  placed_furniture: unknown[];
  mood_scores: Record<string, number>;
  updated_at?: string;
}

export interface DbGamepassNftRow {
  token_id: string;
  owner_wallet_address?: string;
  owner_near_account: string;
  embedded_wallet_address?: string;
  sub_account_id: string;
  treasury_respite: number;
  total_earned_respite: number;
  total_paid_out_respite: number;
  pending_payout_respite: number;
  active_access_key: string;
  ownership_history: SolanaCollectibleOwnershipEntry[];
  network: SolanaCluster;
  tx_signature?: string | null;
  tx_hash: string | null;
  updated_at?: string;
}

export interface DbBasePlotRow {
  plot_key: string;
  team: 'blue' | 'red';
  plot_index: number;
  is_model_estate: boolean;
  is_claimed: boolean;
  claimed_by_wallet_address?: string | null;
  claimed_by_near_account: string | null;
  claimed_by_token_id: string | null;
  base_level: number;
  skin_theme_id: string;
  garden_preset_id: string;
  access_mode: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  allowed_friends: string[];
  active_harvesters: unknown[];
  updated_at?: string;
}

/**
 * Normalizes a Solana Base58 wallet address or citizen handle while strictly
 * PRESERVING CASE (NEVER call `.toLowerCase()` on Solana Base58 public keys).
 */
function sanitizeAccountId(raw: string): string {
  return raw.trim().slice(0, 64);
}

/**
 * Compares two wallet/account identifiers while strictly preserving Base58 case
 * for Solana public keys (only non-Solana handles fall back to case-insensitive match).
 */
function isSameWalletAccount(a: string, b: string): boolean {
  const cleanA = sanitizeAccountId(a);
  const cleanB = sanitizeAccountId(b);
  if (!cleanA || !cleanB) return false;
  if (isValidSolanaAddress(cleanA) || isValidSolanaAddress(cleanB)) {
    return cleanA === cleanB;
  }
  return cleanA.toLowerCase() === cleanB.toLowerCase();
}

function sanitizeDisplayName(raw: string): string {
  const cleaned = raw
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 8);
  return cleaned.length >= 4 ? cleaned : (cleaned || 'CITIZEN').slice(0, 8);
}

export interface UsernameAvailabilityCheckResult {
  validFormat: boolean;
  available: boolean;
  cleaned: string;
  ownedByCurrentAccount: boolean;
  reason?: string;
}

/**
 * Checks whether a candidate username (4–8 chars) is valid and not already taken
 * by another player in Supabase `cerria_profiles` or local device profile cache.
 */
export async function checkUsernameAvailabilityInSupabase(
  candidateName: string,
  currentWalletOrAccountId?: string | null,
): Promise<UsernameAvailabilityCheckResult> {
  const { validateUsernameFormat } = await import('./usernameRules');
  const formatEval = validateUsernameFormat(candidateName);
  if (!formatEval.valid) {
    return {
      validFormat: false,
      available: false,
      cleaned: formatEval.cleaned,
      ownedByCurrentAccount: false,
      reason: formatEval.reason,
    };
  }

  const normalizedCandidate = formatEval.normalizedKey;
  const cleanCurrentWallet = sanitizeAccountId(currentWalletOrAccountId || '');

  // 1. Check local saved wallet profiles first so local testing & multi-profile switching also prevents duplicates
  if (typeof window !== 'undefined') {
    try {
      const rawMap = window.localStorage.getItem('bb_saved_wallet_profiles_v2');
      if (rawMap) {
        const parsed = JSON.parse(rawMap) as Record<
          string,
          { displayName?: string; gender?: 'male' | 'female' }
        >;
        for (const [walletKey, profileVal] of Object.entries(parsed)) {
          const savedNameLower = String(profileVal?.displayName || '').trim().toLowerCase();
          if (savedNameLower && savedNameLower === normalizedCandidate) {
            if (!cleanCurrentWallet || !isSameWalletAccount(walletKey, cleanCurrentWallet)) {
              return {
                validFormat: true,
                available: false,
                cleaned: formatEval.cleaned,
                ownedByCurrentAccount: false,
                reason: 'This username is already taken by another player. Please choose another.',
              };
            }
          }
        }
      }
    } catch {
      // ignore local storage parse errors
    }
  }

  // 2. Check Supabase `cerria_profiles` table case-insensitively
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('cerria_profiles')
        .select('wallet_address, display_name')
        .ilike('display_name', formatEval.cleaned)
        .limit(10);

      if (!error && Array.isArray(data)) {
        const matchingRows = (
          data as Array<{ wallet_address?: string | null; display_name?: string | null }>
        ).filter(
          (row) =>
            String(row.display_name || '')
              .trim()
              .toLowerCase() === normalizedCandidate,
        );

        const takenByOther = matchingRows.some((row) => {
          const rowWallet = String(row.wallet_address || '').trim();
          if (!rowWallet) return true;
          if (!cleanCurrentWallet) return true;
          return !isSameWalletAccount(rowWallet, cleanCurrentWallet);
        });

        if (takenByOther) {
          return {
            validFormat: true,
            available: false,
            cleaned: formatEval.cleaned,
            ownedByCurrentAccount: false,
            reason: 'This username is already registered. Please choose another.',
          };
        }

        const ownedBySelf = matchingRows.some((row) => {
          const rowWallet = String(row.wallet_address || '').trim();
          return Boolean(cleanCurrentWallet && isSameWalletAccount(rowWallet, cleanCurrentWallet));
        });

        return {
          validFormat: true,
          available: true,
          cleaned: formatEval.cleaned,
          ownedByCurrentAccount: ownedBySelf,
        };
      }
    } catch {
      // Fall through if network error
    }
  }

  return {
    validFormat: true,
    available: true,
    cleaned: formatEval.cleaned,
    ownedByCurrentAccount: false,
  };
}

function clampSafeBalance(val: number, max = 1_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Number(val.toFixed(4))));
}

/**
 * Initiates real Google OAuth sign-in via Supabase Auth.
 */
export async function signInWithSupabaseGoogle(): Promise<{ started: boolean; error?: string }> {
  if (!supabase) {
    return { started: false, error: 'Supabase not configured' };
  }
  try {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      return { started: false, error: error.message };
    }
    return { started: true };
  } catch (err) {
    return { started: false, error: err instanceof Error ? err.message : 'Google OAuth error' };
  }
}

/**
 * Signs out the active Supabase Auth session (Google OAuth / session).
 */
export async function signOutSupabaseAuth(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors
  }
}

/**
 * Fetches the currently authenticated Google OAuth user from Supabase Auth (if any),
 * and subscribes to future `onAuthStateChange` events.
 */
export function subscribeToSupabaseAuthUser(
  onAuthenticated: (user: { email: string; displayName: string; uid: string }) => void,
  onSignedOut?: () => void,
): () => void {
  if (!supabase) return () => {};

  supabase.auth
    .getUser()
    .then(({ data, error }) => {
      const u = data?.user;
      if (!error && u && u.email) {
        const meta = (u.user_metadata || {}) as Record<string, unknown>;
        const rawName = String(meta.full_name || meta.name || u.email.split('@')[0] || 'BUDDY');
        onAuthenticated({
          email: u.email,
          displayName: sanitizeDisplayName(rawName),
          uid: u.id,
        });
      } else if (error) {
        onSignedOut?.();
      }
    })
    .catch(() => {
      onSignedOut?.();
    });

  const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
    const u = session?.user;
    if (event === 'SIGNED_OUT' || !u) {
      onSignedOut?.();
      return;
    }
    if (u.email) {
      const meta = (u.user_metadata || {}) as Record<string, unknown>;
      const rawName = String(meta.full_name || meta.name || u.email.split('@')[0] || 'BUDDY');
      onAuthenticated({
        email: u.email,
        displayName: sanitizeDisplayName(rawName),
        uid: u.id,
      });
    }
  });

  return () => {
    sub?.subscription?.unsubscribe();
  };
}

/**
 * Fetches an existing player profile by Google email address.
 * Emails are stored in the locked `cerria_profile_contacts` table and are never
 * exposed through the REST API; the SECURITY DEFINER RPC
 * `cerria_lookup_account_by_email` returns only the matching Solana wallet address,
 * then the public profile row is loaded by `wallet_address`.
 */
function normalizeDbProfileRow(raw: Record<string, unknown>): DbPlayerProfile {
  const wallet = sanitizeAccountId(String(raw.wallet_address ?? raw.near_account_id ?? ''));
  return {
    ...(raw as unknown as DbPlayerProfile),
    wallet_address: wallet,
    near_account_id: wallet,
  };
}

export async function fetchPlayerProfileByEmail(email: string): Promise<DbPlayerProfile | null> {
  if (!supabase) return null;
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) return null;

  try {
    const { data: accountId, error: rpcError } = await supabase.rpc('cerria_lookup_account_by_email', {
      p_email: cleanEmail,
    });
    if (rpcError || !accountId) return null;

    const { data, error } = await supabase
      .from('cerria_profiles')
      .select('*')
      .eq('wallet_address', sanitizeAccountId(String(accountId)))
      .maybeSingle();

    if (error || !data) return null;
    return normalizeDbProfileRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Mirrors a recipient's verified Solana settlement RESPITE balance into
 * `cerria_profiles.respite_balance` as a UI read-cache.
 */
export async function mirrorRecipientOnChainRespiteCacheInSupabase(
  recipientWalletAddress: string,
  verifiedOnChainRespite: number,
): Promise<boolean> {
  if (!supabase) return false;
  const cleanRecipient = sanitizeAccountId(recipientWalletAddress);
  const cleanBalance = clampSafeBalance(verifiedOnChainRespite, 100_000);
  if (cleanRecipient.length < 2) return false;

  try {
    const { data: existing } = await supabase
      .from('cerria_profiles')
      .select('display_name')
      .eq('wallet_address', cleanRecipient)
      .maybeSingle();

    const { error } = await supabase.from('cerria_profiles').upsert(
      {
        wallet_address: cleanRecipient,
        display_name: existing?.display_name || cleanRecipient.slice(0, 8) || 'CITIZEN',
        respite_balance: cleanBalance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'wallet_address' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches or creates a Player Profile in `cerria_profiles` keyed by `wallet_address`.
 * Preserves exact Solana Base58 casing and never grants fake initial balances.
 */
export async function fetchOrCreatePlayerProfile(params: {
  walletAddress?: string;
  nearAccountId?: string;
  authMode: 'privy_google_solana' | 'solana_wallet' | 'guest' | 'social_invisible' | 'wallet_selector';
  displayName: string;
  email?: string;
}): Promise<DbPlayerProfile | null> {
  if (!supabase) return null;
  const cleanAccount = sanitizeAccountId(params.walletAddress || params.nearAccountId || '');
  if (cleanAccount.length < 2) return null;

  const normalizedAuthMode =
    params.authMode === 'social_invisible'
      ? 'privy_google_solana'
      : params.authMode === 'wallet_selector'
        ? 'solana_wallet'
        : params.authMode;

  try {
    const { data: existing, error: fetchErr } = await supabase
      .from('cerria_profiles')
      .select('*')
      .eq('wallet_address', cleanAccount)
      .maybeSingle();

    if (!fetchErr && existing) {
      if (params.email && !existing.email) {
        const availability = await checkUsernameAvailabilityInSupabase(
          params.displayName,
          cleanAccount,
        );
        const safeDisplayName =
          availability.validFormat && availability.available
            ? availability.cleaned
            : existing.display_name || cleanAccount.slice(0, 8);
        await supabase
          .from('cerria_profiles')
          .update({
            email: params.email.trim().toLowerCase().slice(0, 120),
            display_name: sanitizeDisplayName(safeDisplayName),
            updated_at: new Date().toISOString(),
          })
          .eq('wallet_address', cleanAccount);
      }
      return normalizeDbProfileRow(existing as Record<string, unknown>);
    }

    const initialCandidate = sanitizeDisplayName(params.displayName);
    const availability = await checkUsernameAvailabilityInSupabase(initialCandidate, cleanAccount);
    const uniqueDisplayName =
      availability.validFormat && availability.available
        ? availability.cleaned
        : sanitizeDisplayName(cleanAccount.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'CITIZEN');

    const newRow = {
      wallet_address: cleanAccount,
      auth_mode: normalizedAuthMode,
      display_name: uniqueDisplayName,
      email: params.email ? params.email.trim().toLowerCase().slice(0, 120) : null,
      cerbuck_balance: 100,
      cercoin_balance: 20,
      respite_balance: 0,
      warzone_gold: 0,
      owned_token_ids: [],
      unlocked_skins: ['default'],
    };

    const { data: inserted, error: insertErr } = await supabase
      .from('cerria_profiles')
      .upsert(newRow, { onConflict: 'wallet_address' })
      .select('*')
      .single();

    if (insertErr || !inserted) return null;
    return normalizeDbProfileRow(inserted as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Syncs updated player balances and owned Solana collectibles to `cerria_profiles`.
 */
export async function syncPlayerBalancesToSupabase(params: {
  walletAddress?: string;
  nearAccountId?: string;
  cerbuckBalance: number;
  cercoinBalance: number;
  respiteBalance: number;
  warzoneGold?: number;
  ownedTokenIds?: string[];
  unlockedSkins?: string[];
  displayName?: string;
}): Promise<boolean> {
  if (!supabase) return false;
  const cleanAccount = sanitizeAccountId(params.walletAddress || params.nearAccountId || '');
  if (cleanAccount.length < 2) return false;

  try {
    const updatePayload: Record<string, unknown> = {
      wallet_address: cleanAccount,
      cerbuck_balance: clampSafeBalance(params.cerbuckBalance),
      cercoin_balance: clampSafeBalance(params.cercoinBalance),
      respite_balance: clampSafeBalance(params.respiteBalance, 100_000),
      updated_at: new Date().toISOString(),
    };
    if (params.warzoneGold !== undefined) {
      updatePayload.warzone_gold = clampSafeBalance(params.warzoneGold);
    }
    if (params.ownedTokenIds !== undefined) {
      updatePayload.owned_token_ids = params.ownedTokenIds.slice(0, 100);
    }
    if (params.unlockedSkins !== undefined) {
      updatePayload.unlocked_skins = params.unlockedSkins.slice(0, 250);
    }
    if (params.displayName !== undefined) {
      const check = await checkUsernameAvailabilityInSupabase(params.displayName, cleanAccount);
      if (check.validFormat && check.available) {
        updatePayload.display_name = sanitizeDisplayName(check.cleaned);
      }
    }

    const { error } = await supabase
      .from('cerria_profiles')
      .upsert(updatePayload, { onConflict: 'wallet_address' });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches the authoritative persisted RESPITE balance for a Solana wallet from `cerria_profiles`.
 * Returns `null` when Supabase is unavailable or the profile does not exist yet so callers
 * never accidentally clobber state to `0`.
 */
export async function fetchAuthoritativePlayerRespiteFromSupabase(
  walletAddress: string,
): Promise<number | null> {
  if (!supabase) return null;
  const cleanAccount = sanitizeAccountId(walletAddress);
  if (cleanAccount.length < 2) return null;
  try {
    const { data, error } = await supabase
      .from('cerria_profiles')
      .select('respite_balance')
      .eq('wallet_address', cleanAccount)
      .maybeSingle();
    if (error || !data) return null;
    const raw = Number((data as { respite_balance?: unknown }).respite_balance);
    return Number.isFinite(raw) ? clampSafeBalance(raw, 100_000) : null;
  } catch {
    return null;
  }
}

/**
 * Credits a seller's persisted RESPITE balance in `cerria_profiles` upon a secondary
 * marketplace sale (Collection Pass or Fish NFT) while preserving exact Base58 casing.
 */
export async function creditSellerRespiteInSupabase(
  sellerWalletAddress: string,
  deltaRespite: number,
): Promise<{ ok: boolean; nextBalance?: number }> {
  if (!supabase) return { ok: false };
  const cleanSeller = sanitizeAccountId(sellerWalletAddress);
  const safeDelta = clampSafeBalance(deltaRespite, 100_000);
  if (cleanSeller.length < 2 || safeDelta <= 0) return { ok: false };

  try {
    const { data: existing } = await supabase
      .from('cerria_profiles')
      .select('display_name, respite_balance')
      .eq('wallet_address', cleanSeller)
      .maybeSingle();

    const currentBalance =
      existing && Number.isFinite(Number(existing.respite_balance))
        ? Math.max(0, Number(existing.respite_balance))
        : 0;
    const nextBalance = clampSafeBalance(currentBalance + safeDelta, 100_000);

    const { error } = await supabase.from('cerria_profiles').upsert(
      {
        wallet_address: cleanSeller,
        display_name: existing?.display_name || cleanSeller.slice(0, 8) || 'CITIZEN',
        respite_balance: nextBalance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'wallet_address' },
    );
    return error ? { ok: false } : { ok: true, nextBalance };
  } catch {
    return { ok: false };
  }
}

/**
 * Fetches all NPC Merchant rows (`lobby_cafe`, `beach_house`) from `cerria_npc_merchants`.
 */
export async function fetchNpcMerchantsFromSupabase(): Promise<DbNpcMerchantRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from('cerria_npc_merchants').select('*');
    if (error || !data) return [];
    return (data as Array<Record<string, unknown>>).map((row) => {
      const wallet = sanitizeAccountId(String(row.solana_wallet_address ?? row.near_wallet_address ?? ''));
      return {
        ...(row as unknown as DbNpcMerchantRow),
        solana_wallet_address: wallet,
        near_wallet_address: wallet,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Persists an NPC Merchant's treasury, stock, investors, and AI reasoning headline to `cerria_npc_merchants`.
 */
export async function syncNpcMerchantToSupabase(params: {
  merchantId?: 'lobby_cafe' | 'beach_house';
  merchant_id?: 'lobby_cafe' | 'beach_house';
  npcName?: string;
  solanaWalletAddress?: string;
  nearWalletAddress?: string;
  cercoinTreasury?: number;
  cercoin_treasury?: number;
  respiteTreasury?: number;
  isBankrupt?: boolean;
  is_bankrupt?: boolean;
  stockByItem?: Record<string, number>;
  stock_by_item?: Record<string, number>;
  recentDemandByItem?: Record<string, number>;
  recent_demand_by_item?: Record<string, number>;
  investors?: DbNpcMerchantRow['investors'];
  simulatedDay?: number;
  simulated_day?: number;
  lastHeadline?: string;
  last_headline?: string;
}): Promise<boolean> {
  if (!supabase) return false;
  const merchantId = params.merchantId || params.merchant_id;
  if (!merchantId) return false;
  try {
    const payload: Record<string, unknown> = {
      merchant_id: merchantId,
      updated_at: new Date().toISOString(),
    };
    if (params.npcName !== undefined) payload.npc_name = params.npcName.slice(0, 64);
    const merchantWallet = params.solanaWalletAddress ?? params.nearWalletAddress;
    if (merchantWallet !== undefined) {
      payload.solana_wallet_address = sanitizeAccountId(merchantWallet);
    }
    const cercoin = params.cercoinTreasury ?? params.cercoin_treasury;
    if (cercoin !== undefined) payload.cercoin_treasury = clampSafeBalance(cercoin, 5_000_000);
    if (params.respiteTreasury !== undefined) {
      payload.respite_treasury = clampSafeBalance(params.respiteTreasury, 500_000);
    }
    const bankrupt = params.isBankrupt ?? params.is_bankrupt;
    if (bankrupt !== undefined) payload.is_bankrupt = Boolean(bankrupt);
    const stock = params.stockByItem ?? params.stock_by_item;
    if (stock !== undefined) payload.stock_by_item = stock;
    const demand = params.recentDemandByItem ?? params.recent_demand_by_item;
    if (demand !== undefined) payload.recent_demand_by_item = demand;
    if (params.investors !== undefined) payload.investors = params.investors.slice(0, 50);
    const day = params.simulatedDay ?? params.simulated_day;
    if (day !== undefined) payload.simulated_day = Math.max(1, Math.min(100_000, Math.floor(day)));
    const headline = params.lastHeadline ?? params.last_headline;
    if (headline !== undefined) payload.last_headline = headline.slice(0, 240);

    const { error } = await supabase
      .from('cerria_npc_merchants')
      .upsert(payload, { onConflict: 'merchant_id' });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Loads the NPC treasury discipline ledger (`cerria_npc_treasury`) for one
 * merchant location. The ledger is the rules engine's memory for purchase
 * caps, the circuit breaker, the profit ratchet, and final-offer recall.
 */
export async function fetchNpcTreasuryLedgerFromSupabase(
  merchantLocation: string,
): Promise<NpcTreasuryLedger | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('cerria_npc_treasury')
      .select('ledger')
      .eq('merchant_location', merchantLocation)
      .maybeSingle();
    if (error || !data) return null;
    const ledger = (data as { ledger?: unknown }).ledger;
    if (!ledger || typeof ledger !== 'object') return null;
    return ledger as NpcTreasuryLedger;
  } catch {
    return null;
  }
}

/** Persists the NPC treasury discipline ledger for one merchant location. */
export async function saveNpcTreasuryLedgerToSupabase(
  merchantLocation: string,
  ledger: NpcTreasuryLedger,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('cerria_npc_treasury').upsert(
      {
        merchant_location: merchantLocation,
        ledger,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'merchant_location' },
    );
    return !error;
  } catch {
    return false;
  }
}

export interface DbMarketTransactionRow {
  id: string;
  merchant_id: 'lobby_cafe' | 'beach_house' | null;
  actor_wallet_address?: string;
  actor_near_account: string;
  action_type: string;
  item_id: string | null;
  collectible_token_id?: string | null;
  nep245_token_id: string | null;
  currency: 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL' | 'USDC' | 'NEAR';
  amount: number;
  unit_price: number;
  reasoning_summary: string;
  tx_signature?: string | null;
  near_tx_hash: string | null;
  created_at: string;
}

const sessionMarketTransactions: DbMarketTransactionRow[] = [];
const marketTransactionListeners = new Set<(rows: DbMarketTransactionRow[]) => void>();

export function subscribeToMarketTransactions(
  listener: (rows: DbMarketTransactionRow[]) => void,
): () => void {
  marketTransactionListeners.add(listener);
  listener([...sessionMarketTransactions]);
  return () => {
    marketTransactionListeners.delete(listener);
  };
}

/**
 * Logs an economy or Solana collectible transaction to `cerria_market_transactions`.
 */
export async function logMarketTransactionToSupabase(params: {
  merchantId?: 'lobby_cafe' | 'beach_house' | null;
  merchant_id?: 'lobby_cafe' | 'beach_house' | null;
  actorWalletAddress?: string;
  actor_wallet_address?: string;
  actorNearAccount?: string;
  actor_near_account?: string;
  actionType?: string;
  action_type?: string;
  itemId?: string;
  item_id?: string;
  collectibleTokenId?: string;
  collectible_token_id?: string;
  nep245TokenId?: string;
  nep245_token_id?: string;
  currency: 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL' | 'USDC' | 'NEAR';
  amount: number;
  unitPrice?: number;
  unit_price?: number;
  reasoningSummary?: string;
  reasoning_summary?: string;
  txSignature?: string;
  tx_signature?: string;
  nearTxHash?: string;
  near_tx_hash?: string;
}): Promise<boolean> {
  const rawActor =
    params.actorWalletAddress ||
    params.actor_wallet_address ||
    params.actorNearAccount ||
    params.actor_near_account ||
    '';
  const cleanActor = sanitizeAccountId(rawActor);
  const summary = (params.reasoningSummary || params.reasoning_summary || '')
    .replace(/[<>]/g, '')
    .slice(0, 280);
  const txSig =
    params.txSignature || params.tx_signature || params.nearTxHash || params.near_tx_hash;
  const collectibleId =
    params.collectibleTokenId ??
    params.collectible_token_id ??
    params.nep245TokenId ??
    params.nep245_token_id ??
    null;
  const actionType = (params.actionType || params.action_type || 'BUY_ITEM').toUpperCase();
  const normalizedCurrency = params.currency === 'NEAR' ? 'SOL' : params.currency;
  const createdAt = new Date().toISOString();

  const localEntry: DbMarketTransactionRow = {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    merchant_id: params.merchantId ?? params.merchant_id ?? null,
    actor_wallet_address: cleanActor || 'guest-session',
    actor_near_account: cleanActor || 'guest-session',
    action_type: actionType,
    item_id: params.itemId ?? params.item_id ?? null,
    collectible_token_id: collectibleId,
    nep245_token_id: collectibleId,
    currency: normalizedCurrency,
    amount: clampSafeBalance(params.amount),
    unit_price: clampSafeBalance(params.unitPrice ?? params.unit_price ?? 0),
    reasoning_summary: summary,
    tx_signature: txSig ? txSig.slice(0, 96) : null,
    near_tx_hash: txSig ? txSig.slice(0, 96) : null,
    created_at: createdAt,
  };

  sessionMarketTransactions.unshift(localEntry);
  if (sessionMarketTransactions.length > 50) {
    sessionMarketTransactions.length = 50;
  }
  marketTransactionListeners.forEach((cb) => {
    cb([...sessionMarketTransactions]);
  });

  if (!supabase || cleanActor.length < 2) return false;

  try {
    const { error } = await supabase.from('cerria_market_transactions').insert({
      merchant_id: localEntry.merchant_id,
      actor_wallet_address: cleanActor,
      action_type: localEntry.action_type,
      item_id: localEntry.item_id,
      collectible_token_id: localEntry.collectible_token_id,
      currency: normalizedCurrency,
      amount: localEntry.amount,
      unit_price: localEntry.unit_price,
      reasoning_summary: localEntry.reasoning_summary,
      tx_signature: localEntry.tx_signature,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches transaction history from `cerria_market_transactions` in Supabase merged with current session transactions.
 */
export async function fetchMarketTransactionsFromSupabase(
  actorWalletAddress?: string | null,
  limit = 40,
): Promise<DbMarketTransactionRow[]> {
  const cleanActor = actorWalletAddress ? sanitizeAccountId(actorWalletAddress) : '';
  const localFiltered = cleanActor
    ? sessionMarketTransactions.filter(
        (tx) =>
          (tx.actor_wallet_address || tx.actor_near_account) === cleanActor ||
          tx.actor_near_account === 'guest-session',
      )
    : [...sessionMarketTransactions];

  if (!supabase || cleanActor.length < 2) {
    return localFiltered.slice(0, limit);
  }

  try {
    const { data, error } = await supabase
      .from('cerria_market_transactions')
      .select('*')
      .eq('actor_wallet_address', cleanActor)
      .order('created_at', { ascending: false })
      .limit(Math.min(100, Math.max(1, limit)));

    if (error || !data) {
      return localFiltered.slice(0, limit);
    }

    const remoteRows = (data as Array<Record<string, unknown>>).map((r, idx) => {
      const actor = String(r.actor_wallet_address ?? r.actor_near_account ?? cleanActor);
      const tokenId = r.collectible_token_id ?? r.nep245_token_id;
      const sig = r.tx_signature ?? r.near_tx_hash;
      return {
        id: String(r.id ?? `db-tx-${idx}`),
        merchant_id: (r.merchant_id as 'lobby_cafe' | 'beach_house' | null) ?? null,
        actor_wallet_address: actor,
        actor_near_account: actor,
        action_type: String(r.action_type ?? 'TRANSACTION'),
        item_id: r.item_id ? String(r.item_id) : null,
        collectible_token_id: tokenId ? String(tokenId) : null,
        nep245_token_id: tokenId ? String(tokenId) : null,
        currency: (r.currency as DbMarketTransactionRow['currency']) ?? 'CERBUCK',
        amount: Number(r.amount ?? 0),
        unit_price: Number(r.unit_price ?? 0),
        reasoning_summary: String(r.reasoning_summary ?? ''),
        tx_signature: sig ? String(sig) : null,
        near_tx_hash: sig ? String(sig) : null,
        created_at: String(r.created_at ?? new Date().toISOString()),
      };
    });

    const seenKeys = new Set<string>();
    const merged: DbMarketTransactionRow[] = [];
    for (const row of [...remoteRows, ...localFiltered]) {
      const dedupeKey = `${row.action_type}:${row.currency}:${row.amount}:${row.tx_signature ?? row.near_tx_hash ?? row.reasoning_summary}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        merged.push(row);
      }
    }
    return merged.slice(0, limit);
  } catch {
    return localFiltered.slice(0, limit);
  }
}

export interface FishNftSaleRecord {
  speciesName: string;
  weightKg: number | null;
  priceRespite: number;
  buyerAccount: string;
  sellerAccount: string | null;
  txHash: string | null;
  soldAtIso: string;
}

export interface FishNftMarketSalesStats {
  topSale: FishNftSaleRecord | null;
  recentSale: FishNftSaleRecord | null;
  totalSalesCount: number;
}

function parseFishNftSaleRow(row: DbMarketTransactionRow): FishNftSaleRecord | null {
  const priceRespite = Math.max(0, Number(row.unit_price || 0), Number(row.amount || 0));
  if (priceRespite <= 0) return null;

  const spec = row.item_id
    ? FISH_SPECIES_CATALOG.find((s) => s.speciesId === row.item_id)
    : undefined;
  const summary = String(row.reasoning_summary || '');
  const speciesMatch = summary.match(/bought\s+(.+?)\s+NFT/i);
  const weightMatch = summary.match(/\(([\d.]+)\s*kg\)/i);
  const sellerMatch = summary.match(/from\s+([a-z0-9_.-]+)\s+for/i);

  const speciesName =
    spec?.speciesName || (speciesMatch?.[1] ? speciesMatch[1].trim() : 'Fish NFT');
  const parsedWeight = weightMatch?.[1] ? Number(weightMatch[1]) : NaN;
  const weightKg = Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : null;

  return {
    speciesName,
    weightKg,
    priceRespite,
    buyerAccount: String(row.actor_wallet_address || row.actor_near_account || 'player'),
    sellerAccount: sellerMatch?.[1] ? sellerMatch[1].trim() : null,
    txHash: row.tx_signature || row.near_tx_hash ? String(row.tx_signature || row.near_tx_hash) : null,
    soldAtIso: String(row.created_at || new Date().toISOString()),
  };
}

/**
 * Fetches live completed Fish Collectible sales stats (`BUY_FISH_NFT`) from `cerria_market_transactions`
 * merged with in-memory session sales so Hana and Kai can answer market record questions accurately.
 */
export async function fetchFishNftMarketSalesStats(): Promise<FishNftMarketSalesStats> {
  const localSales = sessionMarketTransactions.filter(
    (tx) => tx.action_type.toUpperCase() === 'BUY_FISH_NFT' && Math.max(tx.unit_price, tx.amount) > 0,
  );

  let remoteRows: DbMarketTransactionRow[] = [];
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('cerria_market_transactions')
        .select('*')
        .in('action_type', ['BUY_FISH_NFT', 'buy_fish_nft'])
        .gt('amount', 0)
        .order('amount', { ascending: false })
        .limit(40);

      if (!error && Array.isArray(data)) {
        remoteRows = (data as Array<Record<string, unknown>>).map((r, idx) => {
          const actor = String(r.actor_wallet_address ?? r.actor_near_account ?? 'player');
          const tokenId = r.collectible_token_id ?? r.nep245_token_id;
          const sig = r.tx_signature ?? r.near_tx_hash;
          return {
            id: String(r.id ?? `fish-sale-${idx}`),
            merchant_id: (r.merchant_id as 'lobby_cafe' | 'beach_house' | null) ?? 'beach_house',
            actor_wallet_address: actor,
            actor_near_account: actor,
            action_type: String(r.action_type ?? 'BUY_FISH_NFT'),
            item_id: r.item_id ? String(r.item_id) : null,
            collectible_token_id: tokenId ? String(tokenId) : null,
            nep245_token_id: tokenId ? String(tokenId) : null,
            currency: (r.currency as DbMarketTransactionRow['currency']) ?? 'RESPITE',
            amount: Number(r.amount ?? 0),
            unit_price: Number(r.unit_price ?? 0),
            reasoning_summary: String(r.reasoning_summary ?? ''),
            tx_signature: sig ? String(sig) : null,
            near_tx_hash: sig ? String(sig) : null,
            created_at: String(r.created_at ?? new Date().toISOString()),
          };
        });
      }
    } catch {
      // fall back to local sales
    }
  }

  const seenKeys = new Set<string>();
  const parsedSales: FishNftSaleRecord[] = [];
  for (const row of [...remoteRows, ...localSales]) {
    const key =
      row.tx_signature ||
      row.near_tx_hash ||
      `${row.actor_wallet_address || row.actor_near_account}:${row.collectible_token_id || row.nep245_token_id}:${row.amount}:${row.created_at}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const parsed = parseFishNftSaleRow(row);
    if (parsed) {
      parsedSales.push(parsed);
    }
  }

  if (parsedSales.length === 0) {
    return {
      topSale: null,
      recentSale: null,
      totalSalesCount: 0,
    };
  }

  const sortedByPrice = [...parsedSales].sort((a, b) => b.priceRespite - a.priceRespite);
  const sortedByDate = [...parsedSales].sort(
    (a, b) => new Date(b.soldAtIso).getTime() - new Date(a.soldAtIso).getTime(),
  );

  return {
    topSale: sortedByPrice[0] ?? null,
    recentSale: sortedByDate[0] ?? null,
    totalSalesCount: parsedSales.length,
  };
}

/**
 * Fetches recent social chat messages from `cerria_social_messages`.
 */
export async function fetchRecentSocialMessages(limit = 35): Promise<DbSocialMessageRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('cerria_social_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(100, Math.max(1, limit)));

    if (error || !data) return [];
    return (data as Array<Record<string, unknown>>).reverse().map((r) => {
      const senderWallet = r.sender_wallet_address ?? r.sender_near_account ?? null;
      return {
        ...(r as unknown as DbSocialMessageRow),
        sender_wallet_address: senderWallet ? String(senderWallet) : null,
        sender_near_account: senderWallet ? String(senderWallet) : null,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Inserts a new chat message into `cerria_social_messages`.
 */
export async function insertSocialMessageToSupabase(params: {
  senderName?: string;
  sender_name?: string;
  senderWalletAddress?: string;
  sender_wallet_address?: string;
  senderNearAccount?: string;
  sender_near_account?: string;
  recipientName?: string | null;
  recipient_name?: string | null;
  message: string;
  bubbleColor?: string;
  bubble_color?: string;
  room_id?: string;
}): Promise<boolean> {
  if (!supabase) return false;
  const cleanMsg = params.message.replace(/[<>]/g, '').trim().slice(0, 280);
  if (!cleanMsg) return false;

  const sender = params.senderName || params.sender_name || 'COMMANDER';
  const senderAccount =
    params.senderWalletAddress ||
    params.sender_wallet_address ||
    params.senderNearAccount ||
    params.sender_near_account;
  const recipient = params.recipientName ?? params.recipient_name;
  const color = params.bubbleColor || params.bubble_color || '#38bdf8';

  try {
    const { error } = await supabase.from('cerria_social_messages').insert({
      sender_name: sanitizeDisplayName(sender),
      sender_wallet_address: senderAccount ? sanitizeAccountId(senderAccount) : null,
      recipient_name: recipient ? sanitizeDisplayName(recipient) : null,
      message: cleanMsg,
      bubble_color: color.slice(0, 16),
    });
    return !error;
  } catch {
    return false;
  }
}

let activeSocialChatChannel: RealtimeChannel | null = null;
let isSocialChatChannelSubscribed = false;

/**
 * Broadcasts an instant social chat message over Supabase Realtime Broadcast (`cerria_social_messages_live`)
 * so peers see messages in <50ms while PostgreSQL INSERT persistence finishes in parallel.
 */
export function broadcastSocialChatMessage(params: {
  clientMsgId?: string;
  senderName?: string;
  sender_name?: string;
  senderWalletAddress?: string | null;
  sender_wallet_address?: string | null;
  senderNearAccount?: string | null;
  sender_near_account?: string | null;
  recipientName?: string | null;
  recipient_name?: string | null;
  message: string;
  bubbleColor?: string;
  bubble_color?: string;
  bubbleTextColor?: string;
  bubble_text_color?: string;
  createdAt?: string;
  roomId?: string;
  room_id?: string;
}): boolean {
  if (!supabase || !activeSocialChatChannel || !isSocialChatChannelSubscribed) return false;
  const cleanMsg = params.message.replace(/[<>]/g, '').trim().slice(0, 280);
  if (!cleanMsg) return false;

  const sender = params.senderName || params.sender_name || 'COMMANDER';
  const senderAccount =
    params.senderWalletAddress ??
    params.sender_wallet_address ??
    params.senderNearAccount ??
    params.sender_near_account;
  const recipient = params.recipientName ?? params.recipient_name;
  const bg = sanitizeHexColor(params.bubbleColor || params.bubble_color, '#38bdf8');
  const txt = sanitizeHexColor(
    params.bubbleTextColor || params.bubble_text_color,
    resolveContrastingTextColor(bg),
  );
  const clientMsgId =
    params.clientMsgId ||
    `bc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const cleanSenderWallet = senderAccount ? sanitizeAccountId(senderAccount) : null;
  try {
    void activeSocialChatChannel.send({
      type: 'broadcast',
      event: 'social_chat',
      payload: {
        id: clientMsgId,
        client_msg_id: clientMsgId,
        sender_name: sanitizeDisplayName(sender),
        sender_wallet_address: cleanSenderWallet,
        sender_near_account: cleanSenderWallet,
        recipient_name: recipient ? sanitizeDisplayName(recipient) : null,
        message: cleanMsg,
        bubble_color: bg,
        bubble_text_color: txt,
        created_at: params.createdAt || new Date().toISOString(),
        room_id: params.roomId || params.room_id || 'city',
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Unsubscribes a social chat channel and clears active broadcast tracking.
 */
export function unsubscribeSocialMessagesRealtime(channel: RealtimeChannel | null): void {
  if (!channel) return;
  if (activeSocialChatChannel === channel) {
    activeSocialChatChannel = null;
    isSocialChatChannelSubscribed = false;
  }
  try {
    void channel.unsubscribe();
  } catch {
    // ignore unsubscribe errors
  }
}

/**
 * Subscribes to live Supabase Realtime `INSERT` events AND fast Broadcast events
 * on `cerria_social_messages_live`.
 */
export function subscribeToSocialMessagesRealtime(
  onNewMessage: (row: DbSocialMessageRow) => void,
): RealtimeChannel | null {
  if (!supabase) return null;
  try {
    if (activeSocialChatChannel) {
      unsubscribeSocialMessagesRealtime(activeSocialChatChannel);
    }
    const channel = supabase
      .channel('cerria_social_messages_live', {
        config: {
          broadcast: { self: false, ack: false },
        },
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cerria_social_messages' },
        (payload) => {
          if (payload.new) {
            const raw = payload.new as DbSocialMessageRow & { sender_wallet_address?: string | null };
            const senderWallet = raw.sender_wallet_address ?? raw.sender_near_account ?? null;
            const bg = sanitizeHexColor(raw.bubble_color, '#ffffff');
            onNewMessage({
              ...raw,
              sender_wallet_address: senderWallet,
              sender_near_account: senderWallet,
              bubble_color: bg,
              bubble_text_color: sanitizeHexColor(
                raw.bubble_text_color,
                resolveContrastingTextColor(bg),
              ),
              is_broadcast: false,
            });
          }
        },
      )
      .on('broadcast', { event: 'social_chat' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const raw = payload as Partial<DbSocialMessageRow>;
        const cleanMsg = typeof raw.message === 'string' ? raw.message.replace(/[<>]/g, '').trim().slice(0, 280) : '';
        if (!cleanMsg) return;
        const sender =
          typeof raw.sender_name === 'string' && raw.sender_name.trim()
            ? sanitizeDisplayName(raw.sender_name)
            : 'CITIZEN';
        const bg = sanitizeHexColor(raw.bubble_color, '#ffffff');
        const txt = sanitizeHexColor(raw.bubble_text_color, resolveContrastingTextColor(bg));
        const cid =
          typeof raw.client_msg_id === 'string' && raw.client_msg_id
            ? raw.client_msg_id
            : typeof raw.id === 'string' && raw.id
              ? raw.id
              : `bc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const rawSender =
          typeof raw.sender_wallet_address === 'string' && raw.sender_wallet_address
            ? sanitizeAccountId(raw.sender_wallet_address)
            : typeof raw.sender_near_account === 'string' && raw.sender_near_account
              ? sanitizeAccountId(raw.sender_near_account)
              : null;
        onNewMessage({
          id: cid,
          client_msg_id: cid,
          sender_name: sender,
          sender_wallet_address: rawSender,
          sender_near_account: rawSender,
          recipient_name:
            typeof raw.recipient_name === 'string' && raw.recipient_name.trim()
              ? sanitizeDisplayName(raw.recipient_name)
              : null,
          message: cleanMsg,
          bubble_color: bg,
          bubble_text_color: txt,
          created_at:
            typeof raw.created_at === 'string' && raw.created_at
              ? raw.created_at
              : new Date().toISOString(),
          room_id: typeof raw.room_id === 'string' ? raw.room_id : undefined,
          is_broadcast: true,
        });
      })
      .subscribe((status) => {
        if (activeSocialChatChannel === channel) {
          isSocialChatChannelSubscribed = status === 'SUBSCRIBED';
        }
      });
    activeSocialChatChannel = channel;
    return channel;
  } catch {
    return null;
  }
}

/**
 * Persists a player's 3D Private House Interior placement & mood scores to `cerria_house_interiors`.
 */
export async function syncHouseInteriorToSupabase(params: {
  ownerWalletAddress?: string;
  ownerNearAccount?: string;
  activeThemeId: string;
  daylightHour: number;
  placedFurniture: unknown[];
  moodScores?: Record<string, number>;
}): Promise<boolean> {
  if (!supabase) return false;
  const cleanOwner = sanitizeAccountId(params.ownerWalletAddress || params.ownerNearAccount || '');
  if (cleanOwner.length < 2) return false;

  try {
    const { error } = await supabase.from('cerria_house_interiors').upsert(
      {
        owner_wallet_address: cleanOwner,
        active_theme_id: params.activeThemeId.slice(0, 64),
        daylight_hour: Math.max(0, Math.min(24, Number(params.daylightHour) || 14)),
        placed_furniture: params.placedFurniture.slice(0, 60),
        mood_scores: params.moodScores ?? {},
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_wallet_address' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches a player's saved 3D Private House Interior from `cerria_house_interiors`.
 */
export async function fetchHouseInteriorFromSupabase(
  ownerWalletAddress: string,
): Promise<DbHouseInteriorRow | null> {
  if (!supabase) return null;
  const cleanOwner = sanitizeAccountId(ownerWalletAddress);
  if (cleanOwner.length < 2) return null;

  try {
    const { data, error } = await supabase
      .from('cerria_house_interiors')
      .select('*')
      .eq('owner_wallet_address', cleanOwner)
      .maybeSingle();

    if (error || !data) return null;
    const raw = data as Record<string, unknown>;
    const owner = sanitizeAccountId(String(raw.owner_wallet_address ?? raw.owner_near_account ?? cleanOwner));
    return {
      ...(raw as unknown as DbHouseInteriorRow),
      owner_wallet_address: owner,
      owner_near_account: owner,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches the Solana Citizen Pass Ledger (`cerria_gamepass_nfts`) from Supabase.
 * Never fabricates fallback balances or fake keys.
 */
export async function fetchGamepassNftLedgerFromSupabase(
  tokenId = 'sol-citizen-pass-01',
): Promise<SolanaCitizenPassLedger | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('cerria_gamepass_nfts')
      .select('*')
      .eq('token_id', tokenId)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    const owner = sanitizeAccountId(String(row.owner_wallet_address ?? row.owner_near_account ?? ''));
    const embedded = sanitizeAccountId(String(row.embedded_wallet_address ?? row.sub_account_id ?? ''));
    const netRaw = String(row.network || SOLANA_CONFIG.cluster);
    const cluster: SolanaCluster = netRaw === 'mainnet-beta' ? 'mainnet-beta' : 'devnet';
    return {
      tokenId: String(row.token_id || tokenId),
      ownerWalletAddress: owner,
      embeddedWalletAddress: embedded,
      cluster,
      treasuryRespite: Number(row.treasury_respite ?? 0),
      totalEarnedRespite: Number(row.total_earned_respite ?? 0),
      totalPaidOutRespite: Number(row.total_paid_out_respite ?? 0),
      pendingPayoutRespite: Number(row.pending_payout_respite ?? 0),
      lastTransferTxSignature: String(row.tx_signature ?? row.tx_hash ?? ''),
      ownershipHistory: Array.isArray(row.ownership_history)
        ? (row.ownership_history as SolanaCollectibleOwnershipEntry[])
        : [],
    };
  } catch {
    return null;
  }
}

/**
 * Fetches all base plots (`cerria_base_plots`) from Supabase.
 */
export async function fetchBasePlotsFromSupabase(): Promise<DbBasePlotRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('cerria_base_plots')
      .select('*')
      .order('plot_key', { ascending: true });
    if (error || !data) return [];
    return (data as Array<Record<string, unknown>>).map((row) => {
      const claimer = row.claimed_by_wallet_address ?? row.claimed_by_near_account ?? null;
      return {
        ...(row as unknown as DbBasePlotRow),
        claimed_by_wallet_address: claimer ? sanitizeAccountId(String(claimer)) : null,
        claimed_by_near_account: claimer ? sanitizeAccountId(String(claimer)) : null,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Persists a Safezone / Warzone base plot claim, release, or access mode update to `cerria_base_plots`.
 * Strictly enforces that `blue_0` (Model Estate Showcase) cannot be overwritten.
 */
export async function syncBasePlotToSupabase(params: {
  plotKey?: string;
  team: 'blue' | 'red';
  plotIndex: number;
  isClaimed: boolean;
  claimedByWalletAddress?: string | null;
  claimedByNearAccount?: string | null;
  claimedByTokenId?: string | null;
  baseLevel?: number;
  skinThemeId?: string;
  gardenPresetId?: string;
  accessMode?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  allowedFriends?: string[];
  activeHarvesters?: string[];
}): Promise<boolean> {
  if (!supabase) return false;
  const plotKey = params.plotKey || `${params.team}_${params.plotIndex}`;
  if (plotKey === 'blue_0') return false;

  const claimer = params.claimedByWalletAddress ?? params.claimedByNearAccount ?? null;

  try {
    const { error } = await supabase.from('cerria_base_plots').upsert(
      {
        plot_key: plotKey.slice(0, 16),
        team: params.team,
        plot_index: params.plotIndex,
        is_model_estate: false,
        is_claimed: Boolean(params.isClaimed),
        claimed_by_wallet_address: claimer ? sanitizeAccountId(claimer) : null,
        claimed_by_token_id: params.claimedByTokenId ? params.claimedByTokenId.slice(0, 96) : null,
        base_level: Math.max(1, Math.min(3, params.baseLevel ?? 1)),
        skin_theme_id: (params.skinThemeId || 'default').slice(0, 64),
        garden_preset_id: (params.gardenPresetId || 'zen_garden').slice(0, 64),
        access_mode: params.accessMode || 'PUBLIC',
        allowed_friends: (params.allowedFriends ?? []).map((f) => sanitizeAccountId(f)).slice(0, 50),
        active_harvesters: params.activeHarvesters ?? [],
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'plot_key' },
    );
    return !error;
  } catch {
    return false;
  }
}

const FISH_MARKETPLACE_ROW_ID = 'kai_fish_marketplace_ledger';

/**
 * Fetches live P2P Fish NFT Marketplace listings from normalized `cerria_fish_listings`
 * (with automatic fallback to legacy `cerria_gamepass_nfts` row if table migration is pending).
 */
export async function fetchFishMarketplaceListingsFromSupabase(): Promise<
  FishNftMarketplaceListing[]
> {
  if (!supabase) return [];
  try {
    const { data: rows, error: rowsErr } = await supabase
      .from('cerria_fish_listings')
      .select('*')
      .order('listed_at', { ascending: false })
      .limit(60);

    if (!rowsErr && Array.isArray(rows)) {
      return rows.map((r: Record<string, unknown>) => {
        const speciesId = String(r.species_id || 'coral_sardine');
        const spec = FISH_SPECIES_CATALOG.find((s) => s.speciesId === speciesId);
        const waterZoneRaw = String(r.water_zone || '');
        const waterZoneLower = waterZoneRaw.toLowerCase();
        const waterZone: FishingWaterZoneId =
          waterZoneRaw === 'central_oasis' || waterZoneLower.includes('oasis')
            ? 'central_oasis'
            : waterZoneRaw === 'forest_river' || waterZoneLower.includes('forest river')
              ? 'forest_river'
              : waterZoneRaw === 'forest_lake' || waterZoneLower.includes('forest lake')
                ? 'forest_lake'
                : waterZoneRaw === 'east_harbor' || waterZoneLower.includes('harbor')
                  ? 'east_harbor'
                  : waterZoneRaw === 'east_beach' || waterZoneLower.includes('reef') || waterZoneLower.includes('beach')
                    ? 'east_beach'
                    : spec?.waterZone || 'east_harbor';
        const sellerWallet = String(r.seller_wallet_address ?? r.seller_near_account ?? '');
        const weightKg = Number(r.weight_kg ?? 1);
        const priceRespite = Number(r.price_respite ?? 1);
        return {
          listingId: String(r.listing_id || ''),
          nftTokenId: String(r.token_id || ''),
          speciesId,
          speciesName: String(r.species_name || spec?.speciesName || 'Coral Sardine'),
          waterZone,
          waterZoneLabel: formatFishingWaterZoneLabel(waterZone),
          rarity: String(r.rarity || spec?.rarity || 'Common') as FishNftMarketplaceListing['rarity'],
          weightKg,
          lengthCm: Number(r.length_cm ?? 30),
          isTrophy: spec ? weightKg >= spec.maxWeightKg * 0.7 : false,
          colorHex: spec?.colorHex || '#38bdf8',
          caughtByAccount: String(r.seller_display_name || sellerWallet || 'Citizen Angler'),
          sellerNearAccount: sellerWallet,
          priceRespite,
          priceCerbuck: priceRespite,
          nearTxHash: String(r.tx_signature ?? r.tx_hash ?? ''),
          listedAtIso: String(r.listed_at || new Date().toISOString()),
        };
      });
    }

    const { data, error } = await supabase
      .from('cerria_gamepass_nfts')
      .select('ownership_history')
      .eq('token_id', FISH_MARKETPLACE_ROW_ID)
      .maybeSingle();

    if (!error && data && Array.isArray(data.ownership_history)) {
      return data.ownership_history as unknown as FishNftMarketplaceListing[];
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Persists P2P Fish NFT Marketplace listings to normalized `cerria_fish_listings`
 * (reconciling removed/bought listings cleanly) and logs to `cerria_market_transactions`.
 */
export async function syncFishMarketplaceListingsToSupabase(params: {
  listings: FishNftMarketplaceListing[];
  removedListingId?: string;
  actorWalletAddress?: string;
  actorNearAccount?: string;
  actionSummary?: string;
  txSignature?: string;
  nearTxHash?: string;
  amountCerbuck?: number;
  transaction?: {
    merchant_id?: 'lobby_cafe' | 'beach_house' | null;
    actor_wallet_address?: string;
    actor_near_account?: string;
    action_type?: string;
    item_id?: string;
    collectible_token_id?: string;
    nep245_token_id?: string;
    currency?: 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL' | 'USDC' | 'NEAR';
    amount?: number;
    unit_price?: number;
    reasoning_summary?: string;
    tx_signature?: string;
    near_tx_hash?: string;
  };
}): Promise<boolean> {
  if (!supabase) return false;
  const cleanActor = sanitizeAccountId(
    params.actorWalletAddress ||
      params.actorNearAccount ||
      params.transaction?.actor_wallet_address ||
      params.transaction?.actor_near_account ||
      '',
  );
  const txSig =
    params.txSignature ||
    params.nearTxHash ||
    params.transaction?.tx_signature ||
    params.transaction?.near_tx_hash ||
    '';
  const defaultTreasuryLabel = SOLANA_CONFIG.treasuryWallet || 'CerriaSolanaCitizen';
  try {
    let persisted = false;

    // 1. Prefer server-side `/api/solana` (`service_role`) so strict Supabase RLS on
    //    `cerria_fish_listings` / `cerria_gamepass_nfts` never blocks cross-account visibility.
    try {
      const upsertTarget =
        !params.removedListingId && params.listings.length > 0 ? params.listings[0] : null;
      const apiResp = await fetch('/api/solana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fish_marketplace_sync',
          actorWalletAddress: cleanActor,
          upsertListing: upsertTarget,
          removedListingId: params.removedListingId || undefined,
          txSignature: txSig || undefined,
          network: SOLANA_CONFIG.cluster,
        }),
      });
      if (apiResp.ok) {
        const apiJson = (await apiResp.json().catch(() => null)) as {
          ok?: boolean;
          persisted?: boolean;
        } | null;
        if (apiJson?.ok && apiJson.persisted) {
          persisted = true;
        }
      }
    } catch {
      // Fallback to direct Supabase client write below
    }

    if (!persisted && params.removedListingId) {
      await supabase
        .from('cerria_fish_listings')
        .delete()
        .eq('listing_id', params.removedListingId.slice(0, 96));
    }

    const boundedListings = params.listings.slice(0, 60);
    if (!persisted && boundedListings.length > 0) {
      const upsertRows = boundedListings.map((item) => ({
        listing_id: item.listingId.slice(0, 96),
        token_id: item.nftTokenId.slice(0, 96),
        seller_wallet_address: sanitizeAccountId(
          item.sellerNearAccount || cleanActor || defaultTreasuryLabel,
        ),
        seller_display_name: sanitizeDisplayName(item.caughtByAccount || 'Citizen Angler'),
        species_id: String(item.speciesId).slice(0, 64),
        species_name: String(item.speciesName).slice(0, 64),
        water_zone: String(item.waterZoneLabel || 'East Beach Shoreline').slice(0, 64),
        rarity: item.rarity,
        weight_kg: Math.max(0.01, Math.min(500, Number(item.weightKg) || 1)),
        length_cm: Math.max(1, Math.min(1000, Number(item.lengthCm) || 30)),
        price_respite: Math.max(1, Math.min(100_000, Math.round(Number(item.priceRespite) || 1))),
        tx_signature: (item.nearTxHash || txSig).slice(0, 96),
        listed_at: item.listedAtIso || new Date().toISOString(),
      }));

      const { error: tableErr } = await supabase
        .from('cerria_fish_listings')
        .upsert(upsertRows, { onConflict: 'listing_id' });
      persisted = !tableErr;
    } else {
      persisted = true;
    }

    if (!persisted) {
      // Concurrency-safe read-merge-write fallback on `cerria_gamepass_nfts`
      const { data: existingFallback } = await supabase
        .from('cerria_gamepass_nfts')
        .select('ownership_history')
        .eq('token_id', FISH_MARKETPLACE_ROW_ID)
        .maybeSingle();
      const remoteFish: FishNftMarketplaceListing[] = Array.isArray(existingFallback?.ownership_history)
        ? (existingFallback.ownership_history as unknown as FishNftMarketplaceListing[])
        : [];
      const mergedById = new Map<string, FishNftMarketplaceListing>();
      for (const item of remoteFish) {
        if (item && typeof item.listingId === 'string') {
          mergedById.set(item.listingId, item);
        }
      }
      if (params.removedListingId) {
        mergedById.delete(params.removedListingId);
      }
      for (const item of boundedListings) {
        if (item && typeof item.listingId === 'string' && item.listingId !== params.removedListingId) {
          mergedById.set(item.listingId, item);
        }
      }
      const mergedFishListings = Array.from(mergedById.values())
        .sort((a, b) => (Date.parse(b.listedAtIso || '') || 0) - (Date.parse(a.listedAtIso || '') || 0))
        .slice(0, 60);

      const { error: fallbackErr } = await supabase.from('cerria_gamepass_nfts').upsert(
        {
          token_id: FISH_MARKETPLACE_ROW_ID,
          owner_wallet_address: cleanActor || defaultTreasuryLabel,
          embedded_wallet_address: defaultTreasuryLabel,
          treasury_respite: 0,
          total_earned_respite: 0,
          total_paid_out_respite: 0,
          pending_payout_respite: 0,
          active_access_key: 'kai_solana_fish_marketplace',
          ownership_history: mergedFishListings,
          network: SOLANA_CONFIG.cluster,
          tx_signature: (txSig || 'kai-fish-marketplace-sync').slice(0, 96),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'token_id' },
      );
      persisted = !fallbackErr;
    }

    if (params.transaction) {
      await logMarketTransactionToSupabase({
        merchant_id: params.transaction.merchant_id ?? 'beach_house',
        actor_wallet_address: cleanActor,
        action_type: params.transaction.action_type ?? 'BUY_ITEM',
        item_id: params.transaction.item_id ?? 'sol_fish_collectible',
        collectible_token_id:
          params.transaction.collectible_token_id ?? params.transaction.nep245_token_id,
        currency: params.transaction.currency ?? 'RESPITE',
        amount: params.transaction.amount ?? 0,
        unit_price: params.transaction.unit_price ?? 0,
        reasoning_summary: params.transaction.reasoning_summary ?? '',
        tx_signature: txSig,
      });
    } else if (cleanActor.length >= 2) {
      await logMarketTransactionToSupabase({
        merchantId: 'beach_house',
        actorWalletAddress: cleanActor,
        actionType: 'BUY_ITEM',
        itemId: 'sol_fish_collectible',
        currency: 'RESPITE',
        amount: params.amountCerbuck ?? 0,
        reasoningSummary: params.actionSummary || '',
        txSignature: txSig,
      });
    }
    return persisted;
  } catch {
    return false;
  }
}

const COLLECTION_PASS_MARKETPLACE_ROW_ID = 'cerria_collection_pass_marketplace_v1';

/**
 * Fetches active Collection Pass NFT Marketplace listings from Supabase `cerria_gamepass_nfts`.
 * Uses Supabase as the authoritative source of truth when reachable (including empty `[]`)
 * and only falls back to `localStorage` when offline or unconfigured.
 */
export async function fetchCollectionPassMarketplaceListingsFromSupabase(): Promise<
  CollectionPassMarketListing[]
> {
  const localListings = readCollectionPassMarketListings();
  if (!supabase) return localListings;
  try {
    const { data, error } = await supabase
      .from('cerria_gamepass_nfts')
      .select('ownership_history')
      .eq('token_id', COLLECTION_PASS_MARKETPLACE_ROW_ID)
      .maybeSingle();

    if (error) return localListings;

    const rawRemote = Array.isArray(data?.ownership_history)
      ? (data.ownership_history as unknown as CollectionPassMarketListing[])
      : [];
    const remoteListings = mergeCollectionPassMarketListings({
      remoteListings: rawRemote,
      maxItems: 60,
    });
    saveCollectionPassMarketListings(remoteListings);
    return remoteListings;
  } catch {
    return localListings;
  }
}

/**
 * Persists Collection Pass NFT Marketplace listings using concurrency-safe read-merge-write
 * against Supabase `cerria_gamepass_nfts` so concurrent listings/purchases do not clobber
 * each other. Callers should pass `upsertListing` (on list) or `removedListingId` (on buy/unlist).
 */
export async function syncCollectionPassMarketplaceListingsToSupabase(params: {
  listings: CollectionPassMarketListing[];
  upsertListing?: CollectionPassMarketListing | null;
  removedListingId?: string | null;
  actorWalletAddress?: string;
  txSignature?: string;
  transaction?: {
    actor_wallet_address?: string;
    action_type?: string;
    item_id?: string;
    collectible_token_id?: string;
    currency?: 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL' | 'USDC' | 'NEAR';
    amount?: number;
    unit_price?: number;
    reasoning_summary?: string;
    tx_signature?: string;
  };
}): Promise<boolean> {
  if (!supabase) {
    const offlineMerged = mergeCollectionPassMarketListings({
      remoteListings: readCollectionPassMarketListings(),
      localListings: params.listings,
      upsertListing: params.upsertListing,
      removedListingId: params.removedListingId,
      maxItems: 60,
    });
    saveCollectionPassMarketListings(offlineMerged);
    return false;
  }
  const cleanActor = sanitizeAccountId(
    params.actorWalletAddress || params.transaction?.actor_wallet_address || '',
  );
  const txSig = params.txSignature || params.transaction?.tx_signature || '';
  const defaultTreasuryLabel = SOLANA_CONFIG.treasuryWallet || 'CerriaSolanaCitizen';
  try {
    // 1. Prefer server-side `/api/solana` (`service_role`) so strict Supabase RLS on
    //    `cerria_gamepass_nfts` never silently drops cross-account Collection Pass listings.
    let persistedViaServer = false;
    try {
      const apiResp = await fetch('/api/solana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'collection_pass_marketplace_sync',
          actorWalletAddress: cleanActor,
          upsertListing: params.upsertListing ?? null,
          removedListingId: params.removedListingId ?? null,
          txSignature: txSig || undefined,
          network: SOLANA_CONFIG.cluster,
        }),
      });
      if (apiResp.ok) {
        const apiJson = (await apiResp.json().catch(() => null)) as {
          ok?: boolean;
          persisted?: boolean;
          listings?: CollectionPassMarketListing[];
        } | null;
        if (apiJson?.ok && apiJson.persisted) {
          persistedViaServer = true;
          if (Array.isArray(apiJson.listings)) {
            saveCollectionPassMarketListings(apiJson.listings);
          }
        }
      }
    } catch {
      // Fall back to direct Supabase client below
    }

    let upsertError: unknown = null;
    if (!persistedViaServer) {
      const { data: existingRow } = await supabase
        .from('cerria_gamepass_nfts')
        .select('ownership_history')
        .eq('token_id', COLLECTION_PASS_MARKETPLACE_ROW_ID)
        .maybeSingle();
      const remoteListings = Array.isArray(existingRow?.ownership_history)
        ? (existingRow.ownership_history as unknown as CollectionPassMarketListing[])
        : [];

      const mergedListings = mergeCollectionPassMarketListings({
        remoteListings,
        localListings: params.listings,
        upsertListing: params.upsertListing,
        removedListingId: params.removedListingId,
        maxItems: 60,
      });
      saveCollectionPassMarketListings(mergedListings);

      const { error } = await supabase.from('cerria_gamepass_nfts').upsert(
        {
          token_id: COLLECTION_PASS_MARKETPLACE_ROW_ID,
          owner_wallet_address: cleanActor || defaultTreasuryLabel,
          embedded_wallet_address: defaultTreasuryLabel,
          treasury_respite: 0,
          total_earned_respite: 0,
          total_paid_out_respite: 0,
          pending_payout_respite: 0,
          active_access_key: 'cerria_collection_pass_marketplace',
          ownership_history: mergedListings,
          network: SOLANA_CONFIG.cluster,
          tx_signature: (txSig || 'cerria-pass-marketplace-sync').slice(0, 96),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'token_id' },
      );
      upsertError = error;
    }
    if (params.transaction && cleanActor.length >= 2) {
      await logMarketTransactionToSupabase({
        merchant_id: 'beach_house',
        actor_wallet_address: cleanActor,
        action_type: params.transaction.action_type ?? 'COLLECTION_PASS_TRADE',
        item_id: params.transaction.item_id ?? 'solana_citizen_onchain_passport',
        collectible_token_id: params.transaction.collectible_token_id,
        currency: params.transaction.currency ?? 'RESPITE',
        amount: params.transaction.amount ?? 1,
        unit_price: params.transaction.unit_price ?? 0,
        reasoning_summary: params.transaction.reasoning_summary ?? '',
        tx_signature: txSig,
      });
    }
    return persistedViaServer || !upsertError;
  } catch {
    return false;
  }
}

/**
 * Verifies a Collection Pass listing is still active in Supabase before removing it,
 * preventing duplicate/stale purchases when two buyers race on the same listing.
 */
export async function claimAndRemoveCollectionPassListingFromSupabase(params: {
  listingId: string;
  expectedSellerWallet?: string;
  actorWalletAddress: string;
  txSignature?: string;
  transaction?: {
    actor_wallet_address?: string;
    action_type?: string;
    item_id?: string;
    collectible_token_id?: string;
    currency?: 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL' | 'USDC' | 'NEAR';
    amount?: number;
    unit_price?: number;
    reasoning_summary?: string;
    tx_signature?: string;
  };
}): Promise<{
  ok: boolean;
  alreadySold: boolean;
  remainingListings: CollectionPassMarketListing[];
}> {
  const currentRemote = await fetchCollectionPassMarketplaceListingsFromSupabase();
  const target = currentRemote.find((item) => item.listingId === params.listingId);
  if (!target) {
    return { ok: false, alreadySold: true, remainingListings: currentRemote };
  }
  if (
    params.expectedSellerWallet &&
    !isSameWalletAccount(target.sellerWallet, params.expectedSellerWallet)
  ) {
    return { ok: false, alreadySold: true, remainingListings: currentRemote };
  }
  const remainingListings = mergeCollectionPassMarketListings({
    remoteListings: currentRemote,
    removedListingId: params.listingId,
    maxItems: 60,
  });
  const ok = await syncCollectionPassMarketplaceListingsToSupabase({
    listings: remainingListings,
    removedListingId: params.listingId,
    actorWalletAddress: params.actorWalletAddress,
    txSignature: params.txSignature,
    transaction: params.transaction,
  });
  return { ok, alreadySold: false, remainingListings };
}

export interface WarzoneRealtimePeer {
  sessionId: string;
  nearAccountId: string | null;
  team: 'blue' | 'red';
  x: number;
  z: number;
  hasClaimedBase: boolean;
  inWarzone: boolean;
}

export interface WarzonePresenceController {
  updateLocalPresence: (state: Omit<WarzoneRealtimePeer, 'sessionId'>) => void;
  unsubscribe: () => void;
}

/**
 * Subscribes to live Supabase Realtime Presence for the Warzone (`cerria_warzone_presence`).
 * Reports only real connected multiplayer peers currently in the Warzone.
 */
export function subscribeToWarzoneRealtimePresence(
  onPeersChange: (peers: WarzoneRealtimePeer[]) => void,
): WarzonePresenceController {
  if (!supabase) {
    onPeersChange([]);
    return {
      updateLocalPresence: () => {},
      unsubscribe: () => {},
    };
  }

  const sessionId = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let isSubscribed = false;
  let latestLocalState: Omit<WarzoneRealtimePeer, 'sessionId'> | null = null;

  try {
    const channel = supabase.channel('cerria_warzone_presence', {
      config: {
        presence: {
          key: sessionId,
        },
      },
    });

    const syncPeers = () => {
      try {
        const state = channel.presenceState<WarzoneRealtimePeer>();
        const peers: WarzoneRealtimePeer[] = [];
        for (const [key, entries] of Object.entries(state)) {
          if (key === sessionId || !Array.isArray(entries) || entries.length === 0) continue;
          const latest = entries[entries.length - 1];
          if (latest && latest.inWarzone && (latest.team === 'blue' || latest.team === 'red')) {
            peers.push({
              sessionId: key,
              nearAccountId: latest.nearAccountId ?? null,
              team: latest.team,
              x: Number.isFinite(latest.x) ? Number(latest.x) : 0,
              z: Number.isFinite(latest.z) ? Number(latest.z) : 0,
              hasClaimedBase: Boolean(latest.hasClaimedBase),
              inWarzone: true,
            });
          }
        }
        onPeersChange(peers);
      } catch {
        onPeersChange([]);
      }
    };

    channel
      .on('presence', { event: 'sync' }, syncPeers)
      .on('presence', { event: 'join' }, syncPeers)
      .on('presence', { event: 'leave' }, syncPeers)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          isSubscribed = true;
          if (latestLocalState) {
            channel
              .track({
                sessionId,
                ...latestLocalState,
              })
              .catch(() => {});
          }
        }
      });

    return {
      updateLocalPresence: (nextState) => {
        latestLocalState = nextState;
        if (isSubscribed) {
          channel
            .track({
              sessionId,
              ...nextState,
            })
            .catch(() => {});
        }
      },
      unsubscribe: () => {
        isSubscribed = false;
        channel.untrack().catch(() => {});
        supabase.removeChannel(channel).catch(() => {});
      },
    };
  } catch {
    onPeersChange([]);
    return {
      updateLocalPresence: () => {},
      unsubscribe: () => {},
    };
  }
}

export type MultiplayerZoneKey = string; // 'city' | 'warzone' | 'house:sample' | 'house:<owner>'

export interface WorldMultiplayerPeerState {
  sessionId: string;
  nearAccountId: string | null;
  displayName: string;
  gender: 'male' | 'female';
  team: 'blue' | 'red';
  zoneKey: MultiplayerZoneKey;
  inWorld: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  jumpOffset: number;
  weaponId: string;
  carryingCrate: string;
  isSitting: boolean;
  isDriving: boolean;
  isHiddenInVehicle: boolean;
  scooterKind: 'electric_scooter_bike' | 'push_kick_scooter' | null;
  fishingPhase: 'idle' | 'charging' | 'casting' | 'nibble' | 'bite' | 'fighting';
  isReeling: boolean;
  rodBend: number;
  hasClaimedBase: boolean;
  isCafeWorker: boolean;
  cafePreparing: boolean;
  level: number;
  emoteClip: string;
  chatBubbleText: string | null;
  updatedAtMs: number;
  seq?: number;
  sentAtMs?: number;
  emoteSeq?: number;
  emoteStartedAtMs?: number;
  emoteDurationMs?: number;
  seatLiftY?: number;
  chatBubbleSeq?: number;
  chatBubbleBgColor?: string | null;
  chatBubbleTextColor?: string | null;
  roleBadge?: PlayerRoleBadgeId;
  buildingProject?: string;
  socialX?: string;
  socialGithub?: string;
  socialWebsite?: string;
  statusCaption?: string;
  appearOnline?: boolean;
  allowFriendRequests?: boolean;
  privateMessages?: PrivateMessagePermission;
  apartmentVisits?: ApartmentVisitPermission;
  showWalletAddressOnProfile?: boolean;
  showThingsOnProfile?: boolean;
  outfitJson?: string;
  ridingDriverSessionId?: string | null;
}

export interface WorldMultiplayerEmoteEvent {
  fromSessionId: string;
  zoneKey: MultiplayerZoneKey;
  emoteClip: string;
  emoteSeq: number;
  emoteDurationMs: number;
  sentAtMs: number;
}

export interface WorldMultiplayerChatEvent {
  fromSessionId: string;
  zoneKey: MultiplayerZoneKey;
  displayName: string;
  chatBubbleText: string;
  chatBubbleSeq: number;
  chatBubbleBgColor: string;
  chatBubbleTextColor: string;
  sentAtMs: number;
}

export interface WorldMultiplayerShotEvent {
  fromSessionId: string;
  fromTeam: 'blue' | 'red';
  zoneKey: MultiplayerZoneKey;
  weaponType: string;
  originX: number;
  originY: number;
  originZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  speed: number;
  damage: number;
}

export interface WorldMultiplayerPairedPoseEvent {
  fromSessionId: string;
  fromDisplayName: string;
  targetSessionId: string;
  zoneKey: MultiplayerZoneKey;
  kind: 'invite' | 'accept' | 'decline' | 'stop';
  animId: string;
  animLabel: string;
  initiateGlbUrl: string;
  receiveGlbUrl: string;
  anchorX: number;
  anchorZ: number;
  anchorYaw: number;
  sentAtMs: number;
}

export interface WorldMultiplayerRidePillionEvent {
  fromSessionId: string;
  fromDisplayName: string;
  targetSessionId: string;
  driverSessionId: string;
  passengerSessionId: string;
  zoneKey: MultiplayerZoneKey;
  kind: 'invite_passenger' | 'request_ride' | 'accept' | 'decline' | 'dismount';
  sentAtMs: number;
}

export interface WorldMultiplayerFriendSignalEvent {
  fromSessionId: string;
  fromAccount: string;
  fromDisplayName: string;
  targetAccount: string;
  kind: 'friend_request' | 'friend_accepted';
  sentAtMs: number;
}

export interface WorldMultiplayerController {
  readonly sessionId: string;
  publishLocalPose: (
    pose: Omit<WorldMultiplayerPeerState, 'sessionId' | 'updatedAtMs'>,
    forcePresenceTrack?: boolean,
  ) => void;
  broadcastShot: (shot: Omit<WorldMultiplayerShotEvent, 'fromSessionId'>) => void;
  broadcastEmote?: (emote: Omit<WorldMultiplayerEmoteEvent, 'fromSessionId'>) => void;
  broadcastChat?: (chat: Omit<WorldMultiplayerChatEvent, 'fromSessionId'>) => void;
  broadcastPairedPose?: (ev: Omit<WorldMultiplayerPairedPoseEvent, 'fromSessionId'>) => void;
  broadcastRidePillion?: (ev: Omit<WorldMultiplayerRidePillionEvent, 'fromSessionId'>) => void;
  broadcastFriendSignal?: (ev: Omit<WorldMultiplayerFriendSignalEvent, 'fromSessionId'>) => void;
  unsubscribe: () => void;
}

let cachedFallbackTabSessionId: string | null = null;

export function getOrCreateTabMultiplayerSessionId(): string {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const existing = window.sessionStorage.getItem('cerria_mp_tab_session_id_v1');
      if (existing && existing.startsWith('mp-')) {
        return existing;
      }
      const created = `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      window.sessionStorage.setItem('cerria_mp_tab_session_id_v1', created);
      return created;
    } catch {
      // fall through to memory fallback
    }
  }
  if (!cachedFallbackTabSessionId) {
    cachedFallbackTabSessionId = `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
  return cachedFallbackTabSessionId;
}

/**
 * Real-time cross-device multiplayer character & combat sync over Supabase Realtime
 * (`cerria_world_multiplayer_v1`), combining:
 *   - WebSocket Broadcast (`self: false, ack: false`) at ~12 Hz for low-latency 60 FPS avatar interpolation
 *   - Realtime Presence (`sync` / `join` / `leave`) for instant discovery of idle peers and immediate disconnect cleanup
 */
export function subscribeToWorldMultiplayer(handlers: {
  onPeersChange: (peers: WorldMultiplayerPeerState[]) => void;
  onRemoteShot?: (shot: WorldMultiplayerShotEvent) => void;
  onRemoteEmote?: (emote: WorldMultiplayerEmoteEvent) => void;
  onRemoteChat?: (chat: WorldMultiplayerChatEvent) => void;
  onRemotePairedPose?: (ev: WorldMultiplayerPairedPoseEvent) => void;
  onRemoteRidePillion?: (ev: WorldMultiplayerRidePillionEvent) => void;
  onRemoteFriendSignal?: (ev: WorldMultiplayerFriendSignalEvent) => void;
  onSessionSuperseded?: () => void;
}): WorldMultiplayerController {
  const sessionId = getOrCreateTabMultiplayerSessionId();

  if (!supabase) {
    handlers.onPeersChange([]);
    return {
      sessionId,
      publishLocalPose: () => {},
      broadcastShot: () => {},
      broadcastEmote: () => {},
      broadcastChat: () => {},
      broadcastPairedPose: () => {},
      broadcastRidePillion: () => {},
      broadcastFriendSignal: () => {},
      unsubscribe: () => {},
    };
  }

  let isSubscribed = false;
  let isSuperseded = false;
  let lastTakeoverAccountId = '';
  let lastPresenceTrackMs = 0;
  let lastBroadcastSentAtMs = 0;
  let outgoingSeq = 0;
  let lastTrackedZoneKey = '';
  let lastTrackedName = '';
  let lastTrackedGender = '';
  let lastTrackedInWorld = false;
  let latestLocalPose: WorldMultiplayerPeerState | null = null;
  let lastFullProfileBroadcastMs = 0;
  let lastProfileSignature = '';
  const peersById = new Map<string, WorldMultiplayerPeerState>();

  const sanitizePeer = (
    raw: Partial<WorldMultiplayerPeerState>,
    keyFallback?: string,
    existingFallback?: WorldMultiplayerPeerState,
  ): WorldMultiplayerPeerState | null => {
    const sid = typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : keyFallback || '';
    if (!sid || sid === sessionId) return null;
    const rawBg = typeof raw.chatBubbleBgColor === 'string' && raw.chatBubbleBgColor ? sanitizeHexColor(raw.chatBubbleBgColor, '#ffffff') : null;
    const rawTxt = typeof raw.chatBubbleTextColor === 'string' && raw.chatBubbleTextColor
      ? sanitizeHexColor(raw.chatBubbleTextColor, resolveContrastingTextColor(rawBg ?? '#ffffff'))
      : null;
    return {
      sessionId: sid,
      nearAccountId: typeof raw.nearAccountId === 'string' && raw.nearAccountId ? raw.nearAccountId : null,
      displayName: (typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : 'CITIZEN').slice(0, 28),
      gender: raw.gender === 'female' ? 'female' : 'male',
      team: raw.team === 'red' ? 'red' : 'blue',
      zoneKey: typeof raw.zoneKey === 'string' && raw.zoneKey ? raw.zoneKey : 'city',
      inWorld: Boolean(raw.inWorld),
      x: Number.isFinite(raw.x) ? Number(raw.x) : -85.5,
      z: Number.isFinite(raw.z) ? Number(raw.z) : 0,
      vx: Number.isFinite(raw.vx) ? Number(raw.vx) : 0,
      vz: Number.isFinite(raw.vz) ? Number(raw.vz) : 0,
      yaw: Number.isFinite(raw.yaw) ? Number(raw.yaw) : 0,
      jumpOffset: Number.isFinite(raw.jumpOffset) ? Number(raw.jumpOffset) : 0,
      weaponId: typeof raw.weaponId === 'string' && raw.weaponId ? raw.weaponId : 'unarmed',
      carryingCrate: typeof raw.carryingCrate === 'string' ? raw.carryingCrate : 'none',
      isSitting: Boolean(raw.isSitting),
      isDriving: Boolean(raw.isDriving),
      isHiddenInVehicle: Boolean(raw.isHiddenInVehicle),
      scooterKind:
        raw.scooterKind === 'electric_scooter_bike' || raw.scooterKind === 'push_kick_scooter'
          ? raw.scooterKind
          : null,
      fishingPhase:
        raw.fishingPhase === 'charging' ||
        raw.fishingPhase === 'casting' ||
        raw.fishingPhase === 'nibble' ||
        raw.fishingPhase === 'bite' ||
        raw.fishingPhase === 'fighting'
          ? raw.fishingPhase
          : 'idle',
      isReeling: Boolean(raw.isReeling),
      rodBend: Number.isFinite(raw.rodBend) ? Number(raw.rodBend) : 0,
      hasClaimedBase: Boolean(raw.hasClaimedBase),
      isCafeWorker: Boolean(raw.isCafeWorker),
      cafePreparing: Boolean(raw.cafePreparing),
      level: Math.max(1, Math.min(999, Math.floor(Number.isFinite(raw.level) ? Number(raw.level) : 1))),
      emoteClip: typeof raw.emoteClip === 'string' ? raw.emoteClip.slice(0, 48) : '',
      chatBubbleText: typeof raw.chatBubbleText === 'string' && raw.chatBubbleText ? raw.chatBubbleText.slice(0, 64) : null,
      updatedAtMs: Date.now(),
      seq: Number.isFinite(raw.seq) ? Math.max(0, Math.floor(Number(raw.seq))) : 0,
      sentAtMs: Number.isFinite(raw.sentAtMs)
        ? Number(raw.sentAtMs)
        : Number.isFinite(raw.updatedAtMs)
          ? Number(raw.updatedAtMs)
          : 0,
      emoteSeq: Number.isFinite(raw.emoteSeq) ? Math.max(0, Math.floor(Number(raw.emoteSeq))) : 0,
      emoteStartedAtMs: Number.isFinite(raw.emoteStartedAtMs) ? Number(raw.emoteStartedAtMs) : 0,
      emoteDurationMs: Number.isFinite(raw.emoteDurationMs) ? Math.max(0, Number(raw.emoteDurationMs)) : 0,
      seatLiftY: Number.isFinite(raw.seatLiftY) ? Number(raw.seatLiftY) : undefined,
      chatBubbleSeq: Number.isFinite(raw.chatBubbleSeq) ? Math.max(0, Math.floor(Number(raw.chatBubbleSeq))) : 0,
      chatBubbleBgColor: rawBg,
      chatBubbleTextColor: rawTxt,
      roleBadge: isPlayerRoleBadgeId(raw.roleBadge)
        ? raw.roleBadge
        : existingFallback?.roleBadge ?? DEFAULT_PLAYER_ROLE_BADGE,
      buildingProject:
        raw.buildingProject !== undefined
          ? sanitizeProjectName(raw.buildingProject)
          : existingFallback?.buildingProject ?? '',
      socialX:
        raw.socialX !== undefined
          ? sanitizeLinkInput(raw.socialX)
          : existingFallback?.socialX ?? '',
      socialGithub:
        raw.socialGithub !== undefined
          ? sanitizeLinkInput(raw.socialGithub)
          : existingFallback?.socialGithub ?? '',
      socialWebsite:
        raw.socialWebsite !== undefined
          ? sanitizeLinkInput(raw.socialWebsite)
          : existingFallback?.socialWebsite ?? '',
      statusCaption:
        typeof raw.statusCaption === 'string'
          ? raw.statusCaption.trim().slice(0, 80)
          : existingFallback?.statusCaption ?? '',
      appearOnline:
        typeof raw.appearOnline === 'boolean'
          ? raw.appearOnline
          : existingFallback?.appearOnline ?? true,
      allowFriendRequests:
        typeof raw.allowFriendRequests === 'boolean'
          ? raw.allowFriendRequests
          : existingFallback?.allowFriendRequests ?? true,
      privateMessages: isPrivateMessagePermission(raw.privateMessages)
        ? raw.privateMessages
        : existingFallback?.privateMessages ?? 'everyone',
      apartmentVisits: isApartmentVisitPermission(raw.apartmentVisits)
        ? raw.apartmentVisits
        : existingFallback?.apartmentVisits ?? 'everyone',
      showWalletAddressOnProfile:
        typeof raw.showWalletAddressOnProfile === 'boolean'
          ? raw.showWalletAddressOnProfile
          : existingFallback?.showWalletAddressOnProfile ?? true,
      showThingsOnProfile:
        typeof raw.showThingsOnProfile === 'boolean'
          ? raw.showThingsOnProfile
          : existingFallback?.showThingsOnProfile ?? true,
      outfitJson:
        typeof raw.outfitJson === 'string' && raw.outfitJson.length > 0 && raw.outfitJson.length <= 4096
          ? raw.outfitJson
          : existingFallback?.outfitJson,
      ridingDriverSessionId:
        typeof raw.ridingDriverSessionId === 'string' && raw.ridingDriverSessionId.length > 0
          ? raw.ridingDriverSessionId
          : raw.ridingDriverSessionId === null
            ? null
            : existingFallback?.ridingDriverSessionId ?? null,
    };
  };

  const emitActivePeers = () => {
    const now = Date.now();
    // Deduplicate peers sharing the same nearAccountId so only the newest session remains active.
    const bestByAccount = new Map<string, WorldMultiplayerPeerState>();
    for (const [sid, peer] of peersById.entries()) {
      if (now - peer.updatedAtMs > 45_000) {
        peersById.delete(sid);
        continue;
      }
      const acct = sanitizeAccountId(peer.nearAccountId ?? '');
      if (!acct) continue;
      const existingBest = bestByAccount.get(acct);
      if (!existingBest) {
        bestByAccount.set(acct, peer);
      } else {
        const peerStamp = peer.sentAtMs || peer.updatedAtMs;
        const bestStamp = existingBest.sentAtMs || existingBest.updatedAtMs;
        const peerIsNewer =
          peerStamp > bestStamp ||
          (peerStamp === bestStamp && peer.updatedAtMs > existingBest.updatedAtMs) ||
          (peerStamp === bestStamp && peer.updatedAtMs === existingBest.updatedAtMs && (peer.seq ?? 0) > (existingBest.seq ?? 0));
        if (peerIsNewer) {
          peersById.delete(existingBest.sessionId);
          bestByAccount.set(acct, peer);
        } else {
          peersById.delete(sid);
        }
      }
    }
    const active: WorldMultiplayerPeerState[] = [];
    for (const peer of peersById.values()) {
      active.push(peer);
    }
    handlers.onPeersChange(active);
  };

  try {
    const channel = supabase.channel('cerria_world_multiplayer_v1', {
      config: {
        presence: { key: sessionId },
        broadcast: { self: false, ack: false },
      },
    });

    const reconcilePresence = () => {
      try {
        const state = channel.presenceState<Partial<WorldMultiplayerPeerState>>();
        const presentKeys = new Set<string>();
        const now = Date.now();
        for (const [key, entries] of Object.entries(state)) {
          if (key === sessionId || !Array.isArray(entries) || entries.length === 0) continue;
          presentKeys.add(key);
          const latest = entries[entries.length - 1];
          const clean = sanitizePeer(latest, key);
          if (!clean) continue;
          const existing = peersById.get(clean.sessionId);
          const merged = reconcileWorldPeerPacket(existing, clean, 'presence', now);
          peersById.set(clean.sessionId, merged);
        }
        // Immediately prune disconnected peers no longer in Presence (unless they broadcast <2.5s ago while joining)
        for (const [sid, peer] of peersById.entries()) {
          if (!presentKeys.has(sid) && now - peer.updatedAtMs > 2500) {
            peersById.delete(sid);
          }
        }
        emitActivePeers();
      } catch {
        // ignore transient presence parse errors
      }
    };

    channel
      .on('presence', { event: 'sync' }, reconcilePresence)
      .on('presence', { event: 'join' }, reconcilePresence)
      .on('presence', { event: 'leave' }, (payload) => {
        const leftKey = typeof payload.key === 'string' ? payload.key : '';
        if (leftKey && peersById.has(leftKey)) {
          peersById.delete(leftKey);
          emitActivePeers();
        } else {
          reconcilePresence();
        }
      })
      .on('broadcast', { event: 'peer_pose' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const rawPayload = payload as Partial<WorldMultiplayerPeerState>;
        const rawSid = typeof rawPayload.sessionId === 'string' ? rawPayload.sessionId : '';
        const existing = rawSid ? peersById.get(rawSid) : undefined;
        const clean = sanitizePeer(rawPayload, undefined, existing);
        if (!clean) return;
        const merged = reconcileWorldPeerPacket(existing, clean, 'broadcast', Date.now());
        if (merged === existing) return;
        peersById.set(clean.sessionId, merged);
        emitActivePeers();
      })
      .on('broadcast', { event: 'peer_emote' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const raw = payload as Partial<WorldMultiplayerEmoteEvent>;
        const sid = typeof raw.fromSessionId === 'string' ? raw.fromSessionId : '';
        if (!sid || sid === sessionId) return;
        const evt: WorldMultiplayerEmoteEvent = {
          fromSessionId: sid,
          zoneKey: typeof raw.zoneKey === 'string' ? raw.zoneKey : 'city',
          emoteClip: typeof raw.emoteClip === 'string' ? raw.emoteClip.slice(0, 48) : '',
          emoteSeq: Number.isFinite(raw.emoteSeq) ? Math.max(0, Math.floor(Number(raw.emoteSeq))) : 0,
          emoteDurationMs: Number.isFinite(raw.emoteDurationMs) ? Math.max(0, Number(raw.emoteDurationMs)) : 0,
          sentAtMs: Number.isFinite(raw.sentAtMs) ? Number(raw.sentAtMs) : Date.now(),
        };
        const existing = peersById.get(sid);
        if (existing && evt.emoteSeq >= (existing.emoteSeq ?? 0)) {
          peersById.set(sid, {
            ...existing,
            emoteClip: evt.emoteClip,
            emoteSeq: evt.emoteSeq,
            emoteStartedAtMs: evt.sentAtMs,
            emoteDurationMs: evt.emoteDurationMs,
            updatedAtMs: Date.now(),
          });
          emitActivePeers();
        }
        handlers.onRemoteEmote?.(evt);
      })
      .on('broadcast', { event: 'peer_chat' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const raw = payload as Partial<WorldMultiplayerChatEvent>;
        const sid = typeof raw.fromSessionId === 'string' ? raw.fromSessionId : '';
        if (!sid || sid === sessionId) return;
        const bg = sanitizeHexColor(raw.chatBubbleBgColor, '#ffffff');
        const txt = sanitizeHexColor(raw.chatBubbleTextColor, resolveContrastingTextColor(bg));
        const cleanText =
          typeof raw.chatBubbleText === 'string' ? raw.chatBubbleText.trim().slice(0, 64) : '';
        if (!cleanText) return;
        const evt: WorldMultiplayerChatEvent = {
          fromSessionId: sid,
          zoneKey: typeof raw.zoneKey === 'string' ? raw.zoneKey : 'city',
          displayName: (typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : 'CITIZEN').slice(0, 28),
          chatBubbleText: cleanText,
          chatBubbleSeq: Number.isFinite(raw.chatBubbleSeq) ? Math.max(0, Math.floor(Number(raw.chatBubbleSeq))) : 1,
          chatBubbleBgColor: bg,
          chatBubbleTextColor: txt,
          sentAtMs: Number.isFinite(raw.sentAtMs) ? Number(raw.sentAtMs) : Date.now(),
        };
        const existing = peersById.get(sid);
        if (existing && evt.chatBubbleSeq >= (existing.chatBubbleSeq ?? 0)) {
          peersById.set(sid, {
            ...existing,
            chatBubbleText: evt.chatBubbleText,
            chatBubbleSeq: evt.chatBubbleSeq,
            chatBubbleBgColor: evt.chatBubbleBgColor,
            chatBubbleTextColor: evt.chatBubbleTextColor,
            updatedAtMs: Date.now(),
          });
          emitActivePeers();
        }
        handlers.onRemoteChat?.(evt);
      })
      .on('broadcast', { event: 'peer_shot' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !handlers.onRemoteShot) return;
        const raw = payload as Partial<WorldMultiplayerShotEvent>;
        if (!raw.fromSessionId || raw.fromSessionId === sessionId) return;
        handlers.onRemoteShot({
          fromSessionId: raw.fromSessionId,
          fromTeam: raw.fromTeam === 'red' ? 'red' : 'blue',
          zoneKey: typeof raw.zoneKey === 'string' ? raw.zoneKey : 'warzone',
          weaponType: typeof raw.weaponType === 'string' ? raw.weaponType : 'BlitzPistol',
          originX: Number(raw.originX) || 0,
          originY: Number(raw.originY) || 1.2,
          originZ: Number(raw.originZ) || 0,
          dirX: Number(raw.dirX) || 0,
          dirY: Number(raw.dirY) || 0,
          dirZ: Number(raw.dirZ) || 1,
          speed: Number(raw.speed) || 38,
          damage: Number(raw.damage) || 18,
        });
      })
      .on('broadcast', { event: 'peer_paired_pose' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !handlers.onRemotePairedPose) return;
        const raw = payload as Partial<WorldMultiplayerPairedPoseEvent>;
        if (!raw.fromSessionId || raw.fromSessionId === sessionId) return;
        if (raw.targetSessionId && raw.targetSessionId !== sessionId) return;
        const kind =
          raw.kind === 'accept' || raw.kind === 'decline' || raw.kind === 'stop'
            ? raw.kind
            : 'invite';
        handlers.onRemotePairedPose({
          fromSessionId: raw.fromSessionId,
          fromDisplayName:
            typeof raw.fromDisplayName === 'string' && raw.fromDisplayName.trim()
              ? raw.fromDisplayName.trim().slice(0, 28)
              : 'PLAYER',
          targetSessionId: typeof raw.targetSessionId === 'string' ? raw.targetSessionId : sessionId,
          zoneKey: typeof raw.zoneKey === 'string' ? raw.zoneKey : 'city',
          kind,
          animId: typeof raw.animId === 'string' ? raw.animId : '',
          animLabel: typeof raw.animLabel === 'string' ? raw.animLabel : 'Paired Pose',
          initiateGlbUrl: typeof raw.initiateGlbUrl === 'string' ? raw.initiateGlbUrl : '',
          receiveGlbUrl: typeof raw.receiveGlbUrl === 'string' ? raw.receiveGlbUrl : '',
          anchorX: Number(raw.anchorX) || 0,
          anchorZ: Number(raw.anchorZ) || 0,
          anchorYaw: Number(raw.anchorYaw) || 0,
          sentAtMs: Number(raw.sentAtMs) || Date.now(),
        });
      })
      .on('broadcast', { event: 'peer_ride_pillion' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !handlers.onRemoteRidePillion) return;
        const raw = payload as Partial<WorldMultiplayerRidePillionEvent>;
        if (!raw.fromSessionId || raw.fromSessionId === sessionId) return;
        if (raw.targetSessionId && raw.targetSessionId !== sessionId) return;
        const kind =
          raw.kind === 'request_ride' ||
          raw.kind === 'accept' ||
          raw.kind === 'decline' ||
          raw.kind === 'dismount'
            ? raw.kind
            : 'invite_passenger';
        handlers.onRemoteRidePillion({
          fromSessionId: raw.fromSessionId,
          fromDisplayName:
            typeof raw.fromDisplayName === 'string' && raw.fromDisplayName.trim()
              ? raw.fromDisplayName.trim().slice(0, 28)
              : 'PLAYER',
          targetSessionId: typeof raw.targetSessionId === 'string' ? raw.targetSessionId : sessionId,
          driverSessionId: typeof raw.driverSessionId === 'string' ? raw.driverSessionId : '',
          passengerSessionId:
            typeof raw.passengerSessionId === 'string' ? raw.passengerSessionId : '',
          zoneKey: typeof raw.zoneKey === 'string' ? raw.zoneKey : 'city',
          kind,
          sentAtMs: Number(raw.sentAtMs) || Date.now(),
        });
      })
      .on('broadcast', { event: 'peer_friend_signal' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !handlers.onRemoteFriendSignal) return;
        const raw = payload as Partial<WorldMultiplayerFriendSignalEvent>;
        if (!raw.fromSessionId || raw.fromSessionId === sessionId) return;
        const fromAccount = typeof raw.fromAccount === 'string' ? sanitizeAccountId(raw.fromAccount) : '';
        const targetAccount =
          typeof raw.targetAccount === 'string' ? sanitizeAccountId(raw.targetAccount) : '';
        if (fromAccount.length < 2 || targetAccount.length < 2) return;
        const kind = raw.kind === 'friend_accepted' ? 'friend_accepted' : 'friend_request';
        handlers.onRemoteFriendSignal({
          fromSessionId: raw.fromSessionId,
          fromAccount,
          fromDisplayName:
            typeof raw.fromDisplayName === 'string' && raw.fromDisplayName.trim()
              ? raw.fromDisplayName.trim().slice(0, 28)
              : fromAccount,
          targetAccount,
          kind,
          sentAtMs: Number(raw.sentAtMs) || Date.now(),
        });
      })
      .on('broadcast', { event: 'session_takeover' }, ({ payload }) => {
        if (isSuperseded || !payload || typeof payload !== 'object') return;
        const raw = payload as { nearAccountId?: unknown; newSessionId?: unknown };
        const incomingAcct =
          typeof raw.nearAccountId === 'string' ? sanitizeAccountId(raw.nearAccountId) : '';
        const newSid = typeof raw.newSessionId === 'string' ? raw.newSessionId : '';
        const localAcct = sanitizeAccountId(latestLocalPose?.nearAccountId ?? '');
        if (!incomingAcct || !newSid || newSid === sessionId || incomingAcct !== localAcct) return;
        isSuperseded = true;
        isSubscribed = false;
        clearInterval(heartbeatTimer);
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', handlePageUnload);
          window.removeEventListener('beforeunload', handlePageUnload);
        }
        peersById.clear();
        handlers.onPeersChange([]);
        channel.untrack().catch(() => {});
        supabase.removeChannel(channel).catch(() => {});
        handlers.onSessionSuperseded?.();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (isSuperseded) return;
          isSubscribed = true;
          if (latestLocalPose) {
            const now = Date.now();
            lastPresenceTrackMs = now;
            lastBroadcastSentAtMs = now;
            const acct = sanitizeAccountId(latestLocalPose.nearAccountId ?? '');
            if (acct && acct !== lastTakeoverAccountId) {
              lastTakeoverAccountId = acct;
              channel
                .send({
                  type: 'broadcast',
                  event: 'session_takeover',
                  payload: {
                    nearAccountId: latestLocalPose.nearAccountId,
                    newSessionId: sessionId,
                    issuedAtMs: now,
                  },
                })
                .catch(() => {});
            }
            channel.track(latestLocalPose).catch(() => {});
            channel
              .send({
                type: 'broadcast',
                event: 'peer_pose',
                payload: latestLocalPose,
              })
              .catch(() => {});
          }
        }
      });

    // Background-tab heartbeat so idle or unfocused tabs remain alive & visible to other devices
    const heartbeatTimer = setInterval(() => {
      if (isSuperseded || !isSubscribed || !latestLocalPose) return;
      const now = Date.now();
      if (now - lastBroadcastSentAtMs >= 2100) {
        outgoingSeq += 1;
        lastBroadcastSentAtMs = now;
        const refreshed: WorldMultiplayerPeerState = {
          ...latestLocalPose,
          vx: typeof document !== 'undefined' && document.hidden ? 0 : latestLocalPose.vx,
          vz: typeof document !== 'undefined' && document.hidden ? 0 : latestLocalPose.vz,
          seq: outgoingSeq,
          sentAtMs: now,
          updatedAtMs: now,
        };
        latestLocalPose = refreshed;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_pose',
            payload: refreshed,
          })
          .catch(() => {});
      }
      emitActivePeers();
    }, 2400);

    const handlePageUnload = () => {
      isSubscribed = false;
      clearInterval(heartbeatTimer);
      channel.untrack().catch(() => {});
      supabase.removeChannel(channel).catch(() => {});
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handlePageUnload);
      window.addEventListener('beforeunload', handlePageUnload);
    }

    return {
      sessionId,
      publishLocalPose: (pose, forcePresenceTrack = false) => {
        const now = Date.now();
        outgoingSeq += 1;
        const packet: WorldMultiplayerPeerState = {
          sessionId,
          ...pose,
          seq: pose.seq ?? outgoingSeq,
          sentAtMs: pose.sentAtMs ?? now,
          updatedAtMs: now,
        };
        latestLocalPose = packet;
        if (!isSubscribed) return;

        lastBroadcastSentAtMs = now;
        const profileSignature = [
          packet.roleBadge ?? '',
          packet.buildingProject ?? '',
          packet.socialX ?? '',
          packet.socialGithub ?? '',
          packet.socialWebsite ?? '',
          packet.statusCaption ?? '',
          packet.appearOnline ? '1' : '0',
          packet.allowFriendRequests ? '1' : '0',
          packet.privateMessages ?? '',
          packet.apartmentVisits ?? '',
          packet.showWalletAddressOnProfile ? '1' : '0',
          packet.showThingsOnProfile ? '1' : '0',
          packet.outfitJson ?? '',
        ].join('|');
        const profileDidChange = profileSignature !== lastProfileSignature;
        const sendFullProfileInBroadcast =
          forcePresenceTrack ||
          profileDidChange ||
          now - lastFullProfileBroadcastMs >= 2500;
        if (isSuperseded || !isSubscribed) return;
        const acct = sanitizeAccountId(packet.nearAccountId ?? '');
        if (acct && acct !== lastTakeoverAccountId) {
          lastTakeoverAccountId = acct;
          channel
            .send({
              type: 'broadcast',
              event: 'session_takeover',
              payload: {
                nearAccountId: packet.nearAccountId,
                newSessionId: sessionId,
                issuedAtMs: now,
              },
            })
            .catch(() => {});
        }
        let broadcastPayload: Partial<WorldMultiplayerPeerState> = packet;
        if (sendFullProfileInBroadcast) {
          lastProfileSignature = profileSignature;
          lastFullProfileBroadcastMs = now;
        } else {
          // Strip unchanged static profile/social/privacy fields on high-frequency 20Hz motion packets
          const {
            roleBadge: _roleBadge,
            buildingProject: _buildingProject,
            socialX: _socialX,
            socialGithub: _socialGithub,
            socialWebsite: _socialWebsite,
            statusCaption: _statusCaption,
            appearOnline: _appearOnline,
            allowFriendRequests: _allowFriendRequests,
            privateMessages: _privateMessages,
            apartmentVisits: _apartmentVisits,
            showWalletAddressOnProfile: _showWalletAddressOnProfile,
            showThingsOnProfile: _showThingsOnProfile,
            outfitJson: _outfitJson,
            ...compactPose
          } = packet;
          broadcastPayload = compactPose;
        }
        channel
          .send({
            type: 'broadcast',
            event: 'peer_pose',
            payload: broadcastPayload,
          })
          .catch(() => {});

        const metaChanged =
          packet.zoneKey !== lastTrackedZoneKey ||
          packet.displayName !== lastTrackedName ||
          packet.gender !== lastTrackedGender ||
          packet.inWorld !== lastTrackedInWorld ||
          profileDidChange;

        if (forcePresenceTrack || metaChanged || now - lastPresenceTrackMs >= 6000) {
          lastPresenceTrackMs = now;
          lastTrackedZoneKey = packet.zoneKey;
          lastTrackedName = packet.displayName;
          lastTrackedGender = packet.gender;
          lastTrackedInWorld = packet.inWorld;
          channel.track(packet).catch(() => {});
        }
      },
      broadcastShot: (shot) => {
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_shot',
            payload: {
              fromSessionId: sessionId,
              ...shot,
            } satisfies WorldMultiplayerShotEvent,
          })
          .catch(() => {});
      },
      broadcastEmote: (emote) => {
        if (latestLocalPose) {
          latestLocalPose = {
            ...latestLocalPose,
            emoteClip: emote.emoteClip,
            emoteSeq: emote.emoteSeq,
            emoteStartedAtMs: emote.sentAtMs,
            emoteDurationMs: emote.emoteDurationMs,
          };
        }
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_emote',
            payload: {
              fromSessionId: sessionId,
              ...emote,
            } satisfies WorldMultiplayerEmoteEvent,
          })
          .catch(() => {});
      },
      broadcastChat: (chat) => {
        if (latestLocalPose) {
          latestLocalPose = {
            ...latestLocalPose,
            chatBubbleText: chat.chatBubbleText,
            chatBubbleSeq: chat.chatBubbleSeq,
            chatBubbleBgColor: chat.chatBubbleBgColor,
            chatBubbleTextColor: chat.chatBubbleTextColor,
          };
        }
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_chat',
            payload: {
              fromSessionId: sessionId,
              ...chat,
            } satisfies WorldMultiplayerChatEvent,
          })
          .catch(() => {});
      },
      broadcastPairedPose: (ev) => {
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_paired_pose',
            payload: {
              fromSessionId: sessionId,
              ...ev,
            } satisfies WorldMultiplayerPairedPoseEvent,
          })
          .catch(() => {});
      },
      broadcastRidePillion: (ev) => {
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_ride_pillion',
            payload: {
              fromSessionId: sessionId,
              ...ev,
            } satisfies WorldMultiplayerRidePillionEvent,
          })
          .catch(() => {});
      },
      broadcastFriendSignal: (ev) => {
        if (!isSubscribed) return;
        channel
          .send({
            type: 'broadcast',
            event: 'peer_friend_signal',
            payload: {
              fromSessionId: sessionId,
              ...ev,
            } satisfies WorldMultiplayerFriendSignalEvent,
          })
          .catch(() => {});
      },
      unsubscribe: () => {
        isSubscribed = false;
        clearInterval(heartbeatTimer);
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', handlePageUnload);
          window.removeEventListener('beforeunload', handlePageUnload);
        }
        channel.untrack().catch(() => {});
        supabase.removeChannel(channel).catch(() => {});
      },
    };
  } catch {
    handlers.onPeersChange([]);
    return {
      sessionId,
      publishLocalPose: () => {},
      broadcastShot: () => {},
      broadcastEmote: () => {},
      broadcastChat: () => {},
      broadcastPairedPose: () => {},
      broadcastRidePillion: () => {},
      broadcastFriendSignal: () => {},
      unsubscribe: () => {},
    };
  }
}


/* ------------------------------------------------------------------ */
/* Property marketplace (Hana): player listings for house deeds and    */
/* NFT furniture. The board lives in Supabase; settlement is on-chain   */
/* (RESPITE ft_transfer, then nft_transfer / mt_transfer by seller).   */
/* ------------------------------------------------------------------ */

export interface DbPropertyListingRow {
  id: string;
  seller_account: string;
  seller_name: string | null;
  asset_kind: 'house' | 'furniture';
  asset_id: string;
  asset_label: string;
  price_respite: number;
  status: 'active' | 'paid' | 'sold' | 'cancelled';
  buyer_account: string | null;
  payment_tx: string | null;
  created_at: string;
  updated_at: string;
}

export async function fetchPropertyListingsFromSupabase(): Promise<DbPropertyListingRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('cerria_property_listings')
      .select('*')
      .in('status', ['active', 'paid', 'sold'])
      .order('created_at', { ascending: false })
      .limit(80);
    if (error || !data) return [];
    return data as DbPropertyListingRow[];
  } catch {
    return [];
  }
}

export async function upsertPropertyListingToSupabase(
  row: Omit<DbPropertyListingRow, 'created_at' | 'updated_at'>,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('cerria_property_listings')
      .upsert(
        { ...row, updated_at: new Date().toISOString() },
        { onConflict: 'id' },
      );
    return !error;
  } catch {
    return false;
  }
}

export type {
  CerriaLetter,
  CerriaLetterDecisionState,
  CerriaLetterInputKind,
  CerriaLetterKind,
  CerriaLetterPayload,
};

/* ------------------------------------------------------------------ */
/* In-world letters: official city inbox delivered to a player's       */
/* phone. Reuses the existing `cerria_letters` table without schema        */
/* changes — legacy purchase rows normalize to `certificate` letters,  */
/* and decision state lives in the JSON `payload`.                     */
/* ------------------------------------------------------------------ */

interface DbLetterRow {
  id: string;
  recipient_account: string;
  kind: string;
  title: string;
  payload: CerriaLetterPayload | null;
  tx_hash: string | null;
  is_read: boolean;
  created_at: string;
}

export async function createLetterForAccount(params: {
  recipientAccount: string;
  kind: CerriaLetterInputKind;
  title: string;
  payload: CerriaLetterPayload;
  txHash?: string | null;
}): Promise<boolean> {
  const cleanRecipient = sanitizeAccountId(params.recipientAccount);
  if (!supabase || cleanRecipient.length < 2) return false;
  const canonicalKind = normalizeLetterKind(params.kind, params.payload);
  const initialDecision = normalizeLetterDecisionState(canonicalKind, params.payload.decisionState);
  const enrichedPayload: CerriaLetterPayload = {
    ...params.payload,
    letterKind: canonicalKind,
    ...(initialDecision ? { decisionState: initialDecision } : {}),
  };
  const rowPayload = {
    recipient_account: cleanRecipient,
    kind: canonicalKind,
    title: params.title.slice(0, 160),
    payload: enrichedPayload,
    tx_hash: params.txHash ? params.txHash.slice(0, 96) : null,
  };
  try {
    const { error } = await supabase.from('cerria_letters').insert(rowPayload);
    if (!error) return true;
    // Fallback if a legacy DB check constraint only permits the original two kind strings.
    const fallbackKind =
      params.kind === 'property_purchase' || params.payload.assetKind === 'house'
        ? 'property_purchase'
        : 'item_purchase';
    const { error: retryError } = await supabase.from('cerria_letters').insert({
      ...rowPayload,
      kind: fallbackKind,
    });
    return !retryError;
  } catch {
    return false;
  }
}

const LOCAL_READ_LETTER_IDS_KEY = 'cerria_read_letter_ids_v1';

function readLocalReadLetterIdSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_READ_LETTER_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string' && v.length > 0));
  } catch {
    return new Set();
  }
}

function recordLocalReadLetterId(letterId: string): void {
  if (typeof window === 'undefined' || !letterId) return;
  try {
    const set = readLocalReadLetterIdSet();
    set.add(letterId);
    const bounded = Array.from(set).slice(-300);
    window.localStorage.setItem(LOCAL_READ_LETTER_IDS_KEY, JSON.stringify(bounded));
  } catch {
    // ignore storage errors
  }
}

export function isLetterLocallyRead(letterId: string): boolean {
  if (!letterId) return false;
  return readLocalReadLetterIdSet().has(letterId);
}

export async function fetchLettersForAccount(
  accountId: string,
  limit = 50,
): Promise<CerriaLetter[]> {
  const cleanAccount = sanitizeAccountId(accountId);
  if (!supabase || cleanAccount.length < 2) return [];
  const accountCandidates = Array.from(new Set([cleanAccount, cleanAccount.toLowerCase()]));
  const localReadIds = readLocalReadLetterIdSet();
  try {
    const { data, error } = await supabase
      .from('cerria_letters')
      .select('id, recipient_account, kind, title, payload, tx_hash, is_read, created_at')
      .in('recipient_account', accountCandidates)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return (data as DbLetterRow[]).map((row) => {
      const payload: CerriaLetterPayload = row.payload ?? {};
      const kind = normalizeLetterKind(row.kind, payload);
      const decisionState = normalizeLetterDecisionState(kind, payload.decisionState);
      return {
        id: row.id,
        recipientAccount: row.recipient_account,
        kind,
        title: row.title,
        payload,
        txHash: row.tx_hash,
        isRead: Boolean(row.is_read) || localReadIds.has(row.id),
        decisionState,
        createdAt: row.created_at,
      };
    });
  } catch {
    return [];
  }
}

export async function markLetterRead(letterId: string): Promise<boolean> {
  if (!letterId) return false;
  recordLocalReadLetterId(letterId);
  if (letterId.startsWith('local-receipt:')) return true;
  try {
    const apiResp = await fetch('/api/solana', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_letter_read', letterId }),
    });
    if (apiResp.ok) {
      const json = (await apiResp.json().catch(() => null)) as { ok?: boolean } | null;
      if (json?.ok) return true;
    }
  } catch {
    // Fallback to direct Supabase client below
  }
  if (!supabase) return true;
  try {
    const { error } = await supabase
      .from('cerria_letters')
      .update({ is_read: true })
      .eq('id', letterId);
    return !error;
  } catch {
    return false;
  }
}

export async function updateLetterDecision(
  letterId: string,
  decisionState: Exclude<CerriaLetterDecisionState, 'pending'>,
  existingPayload: CerriaLetterPayload,
): Promise<boolean> {
  if (!supabase || !letterId) return false;
  try {
    const nextPayload: CerriaLetterPayload = {
      ...existingPayload,
      decisionState,
      decisionUpdatedAt: new Date().toISOString(),
    };
    const { error } = await supabase
      .from('cerria_letters')
      .update({
        is_read: true,
        payload: nextPayload,
      })
      .eq('id', letterId);
    return !error;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Player directory search & profile tag lookup (`cerria_profiles`)        */
/* Reuses existing `cerria_profiles.unlocked_skins` tag storage.           */
/* ------------------------------------------------------------------ */

export interface SearchedPlayerProfile {
  walletAddress?: string;
  nearAccountId: string;
  displayName: string;
  roleBadge: PlayerRoleBadgeId;
  buildingProject: string;
  socialX: string;
  socialGithub: string;
  socialWebsite: string;
  allowFriendRequests: boolean;
  privateMessages: PrivateMessagePermission;
  apartmentVisits: ApartmentVisitPermission;
  showWalletAddressOnProfile: boolean;
  showThingsOnProfile: boolean;
  friendIds: string[];
}

function mapDbProfileToSearchedProfile(row: {
  wallet_address?: string;
  near_account_id?: string;
  display_name: string | null;
  unlocked_skins: string[] | null;
}): SearchedPlayerProfile {
  const skins = Array.isArray(row.unlocked_skins) ? row.unlocked_skins : [];
  const identity = parseProfileIdentityFromSkinsTags(skins);
  const privacy = parsePrivacySettingsFromSkinsTags(skins);
  const social = parseSocialGraphFromSkinsTags(skins);
  const wallet = sanitizeAccountId(row.wallet_address || row.near_account_id || '');
  return {
    walletAddress: wallet,
    nearAccountId: wallet,
    displayName: sanitizeDisplayName(row.display_name || wallet),
    roleBadge: identity.roleBadge ?? DEFAULT_PLAYER_ROLE_BADGE,
    buildingProject: identity.buildingProject ?? '',
    socialX: identity.links?.x ?? '',
    socialGithub: identity.links?.github ?? '',
    socialWebsite: identity.links?.website ?? '',
    allowFriendRequests: privacy.allowFriendRequests !== false,
    privateMessages: privacy.privateMessages ?? 'everyone',
    apartmentVisits: privacy.apartmentVisits ?? 'everyone',
    showWalletAddressOnProfile: privacy.showWalletAddressOnProfile !== false,
    showThingsOnProfile: privacy.showThingsOnProfile !== false,
    friendIds: (social.friends ?? []).map((f) => f.id),
  };
}

export async function searchPlayerProfiles(
  rawQuery: string,
  limit = 15,
): Promise<SearchedPlayerProfile[]> {
  if (!supabase) return [];
  const cleaned = rawQuery.replace(/[%_,()]/g, '').trim();
  if (cleaned.length < 1) return [];
  try {
    const pattern = `%${cleaned}%`;
    const { data, error } = await supabase
      .from('cerria_profiles')
      .select('wallet_address, display_name, unlocked_skins')
      .or(`display_name.ilike.${pattern},wallet_address.ilike.${pattern}`)
      .limit(Math.min(30, Math.max(1, limit)));
    if (error || !Array.isArray(data)) return [];
    return (data as Array<{
      wallet_address: string;
      display_name: string | null;
      unlocked_skins: string[] | null;
    }>)
      .filter((r) => Boolean(r.wallet_address))
      .map(mapDbProfileToSearchedProfile);
  } catch {
    return [];
  }
}

export async function fetchPlayerProfilesByAccounts(
  accountIds: ReadonlyArray<string>,
): Promise<SearchedPlayerProfile[]> {
  if (!supabase || !Array.isArray(accountIds) || accountIds.length === 0) return [];
  const cleanIds = Array.from(
    new Set(accountIds.map((id) => sanitizeAccountId(id)).filter((id) => id.length >= 2)),
  ).slice(0, 60);
  if (cleanIds.length === 0) return [];
  try {
    const { data, error } = await supabase
      .from('cerria_profiles')
      .select('wallet_address, display_name, unlocked_skins')
      .in('wallet_address', cleanIds);
    if (error || !Array.isArray(data)) return [];
    return (data as Array<{
      wallet_address: string;
      display_name: string | null;
      unlocked_skins: string[] | null;
    }>)
      .filter((r) => Boolean(r.wallet_address))
      .map(mapDbProfileToSearchedProfile);
  } catch {
    return [];
  }
}

/* ========================================================================= */
/* P0 + P1 Player Persistence Sync Helpers (Profile, Friends, Lots, Claims)  */
/* ========================================================================= */

export interface PlayerProfileExtrasPatch {
  displayName?: string;
  avatarUrl?: string | null;
  statusPhotoUrl?: string | null;
  statusCaption?: string;
  roleBadge?: string | null;
  buildingProject?: string | null;
  socialLinks?: Record<string, string>;
  privacySettings?: Record<string, unknown>;
  totalXp?: number;
  progressionJson?: Record<string, unknown>;
  loadoutPrefs?: Record<string, unknown>;
  cerbuckBalance?: number;
  cercoinBalance?: number;
  respiteBalance?: number;
  warzoneGold?: number;
  ownedTokenIds?: string[];
  unlockedSkins?: string[];
}

export interface BackendSocialGraphEdge {
  addressee_wallet: string;
  addressee_display_name: string;
  relation_type: 'friend' | 'follow' | 'block';
  status: 'pending' | 'accepted' | 'blocked';
  metadata_json?: { roleBadge?: string; buildingProject?: string } | null;
  updated_at?: string;
}

export interface BackendCommercialLotRentalRow {
  lot_id: string;
  tenant_wallet: string;
  tenant_display_name: string;
  shop_name: string;
  billboard_tagline: string;
  billboard_image_url: string | null;
  rented_at: string;
  expires_at: string;
  storefront_catalog: unknown[];
  sales_counts: Record<string, number>;
  tx_signature: string | null;
  updated_at?: string;
}

async function postSolanaBackendAction(
  walletAddress: string | null,
  action: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (typeof fetch !== 'function') return null;
  const session = walletAddress ? getStoredSolanaSession(walletAddress) : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session?.sessionToken) {
    headers.Authorization = `Bearer ${session.sessionToken}`;
  }
  try {
    const resp = await fetch('/api/solana', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action,
        ...(walletAddress ? { walletAddress } : {}),
        ...payload,
      }),
    });
    if (!resp.ok) return null;
    return (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

export async function syncPlayerProfileExtrasToBackend(
  walletAddress: string,
  extras: PlayerProfileExtrasPatch,
): Promise<boolean> {
  const cleanWallet = sanitizeAccountId(walletAddress);
  if (!cleanWallet || !getStoredSolanaSession(cleanWallet)?.sessionToken) return false;
  const out = await postSolanaBackendAction(cleanWallet, 'profile_sync', { profile: extras });
  return Boolean(out?.ok);
}

export async function fetchSocialGraphFromBackend(
  walletAddress: string,
): Promise<BackendSocialGraphEdge[] | null> {
  const cleanWallet = sanitizeAccountId(walletAddress);
  if (!cleanWallet || !getStoredSolanaSession(cleanWallet)?.sessionToken) return null;
  const out = await postSolanaBackendAction(cleanWallet, 'social_graph_sync', { mode: 'fetch' });
  if (!out?.ok || !Array.isArray(out.edges)) return null;
  return out.edges as BackendSocialGraphEdge[];
}

export async function syncSocialGraphToBackend(
  walletAddress: string,
  graph: {
    friends: ReadonlyArray<{ id: string; name: string; roleBadge?: string; buildingProject?: string }>;
    following: ReadonlyArray<{ id: string; name: string; roleBadge?: string; buildingProject?: string }>;
    pendingOutgoingFriendRequests: ReadonlyArray<{
      id: string;
      name: string;
      roleBadge?: string;
      buildingProject?: string;
    }>;
  },
  blockedPlayers?: ReadonlyArray<{ id: string; name?: string }>,
): Promise<boolean> {
  const cleanWallet = sanitizeAccountId(walletAddress);
  if (!cleanWallet || !getStoredSolanaSession(cleanWallet)?.sessionToken) return false;
  const out = await postSolanaBackendAction(cleanWallet, 'social_graph_sync', {
    mode: 'sync',
    graph,
    blockedPlayers: blockedPlayers ?? [],
  });
  return Boolean(out?.ok);
}

export async function fetchActiveLotRentalsFromBackend(): Promise<
  BackendCommercialLotRentalRow[] | null
> {
  const out = await postSolanaBackendAction(null, 'lot_rental_sync', { mode: 'list' });
  if (!out?.ok || !Array.isArray(out.rentals)) return null;
  return out.rentals as BackendCommercialLotRentalRow[];
}

export async function syncLotRentalToBackend(
  walletAddress: string,
  rental: {
    lotId: string;
    tenantDisplayName: string;
    shopName: string;
    billboardTagline?: string;
    billboardImageUrl?: string | null;
    rentedAtMs?: number;
    expiresAtMs: number;
    storefrontCatalog?: unknown[];
    salesCounts?: Record<string, number>;
    txSignature?: string | null;
  },
): Promise<boolean> {
  const cleanWallet = sanitizeAccountId(walletAddress);
  if (!cleanWallet || !getStoredSolanaSession(cleanWallet)?.sessionToken) return false;
  const out = await postSolanaBackendAction(cleanWallet, 'lot_rental_sync', {
    mode: 'upsert',
    ...rental,
  });
  return Boolean(out?.ok);
}

export async function checkAndRecordDailyEconomyClaim(
  walletAddress: string,
  claimType: 'apartment_cerbuck' | 'daily_earn_cap' | 'atelier_drop_mint' | string,
  amount: number,
  dryRun = false,
): Promise<{
  allowed: boolean;
  claimedToday: number;
  remainingCap: number;
  persisted: boolean;
} | null> {
  const cleanWallet = sanitizeAccountId(walletAddress);
  if (!cleanWallet || !getStoredSolanaSession(cleanWallet)?.sessionToken) return null;
  const out = await postSolanaBackendAction(cleanWallet, 'daily_claim_check', {
    claimType,
    amount,
    dryRun,
  });
  if (!out?.ok) return null;
  return {
    allowed: out.allowed !== false,
    claimedToday: Number(out.claimedToday ?? 0),
    remainingCap: Number(out.remainingCap ?? 0),
    persisted: out.persisted === true,
  };
}
