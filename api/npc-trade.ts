import crypto from 'node:crypto';
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  ATTEST_ALLOWED_ORIGINS,
  base58Encode,
  isValidSolanaAddress,
  loadEd25519SignerKey,
  type Ed25519SignerKey,
} from './_attester.js';

/**
 * Vercel Serverless Function: `/api/npc-trade`
 * Self-contained (zero `../src/` imports).
 *
 * Autonomous Server-Side AI Treasury Agent (Kai) on Solana:
 * - `create_session`: verifies player fish listing/ownership in Supabase
 *   (`cerria_fish_listings`), computes the value envelope from the species
 *   formula, checks Kai's Solana treasury balance + inventory discipline +
 *   circuit breaker, and stores a 10-minute session in `cerria_trade_sessions`.
 * - `execute`: re-verifies the session, listing (seller, token, price <= ceiling),
 *   and every treasury cap (`perTx`, `daily`, `reserveFloor`, `playerDailyShare`,
 *   `breakerDropPct`, `profitLockPct`), then signs & broadcasts a Solana settlement
 *   transaction from Kai's treasury wallet (`KAI_SOLANA_PRIVATE_KEY`) via Solana
 *   JSON-RPC `sendTransaction` with an on-chain audit memo.
 */

const LAMPORTS_PER_SOL = 1_000_000_000;
/** Unified Cerria anchor: 1 RESPITE = $0.01 USD (100 RESPITE = $1.00 USDC). */
const RESPITE_USD_ANCHOR = 0.01;
const FALLBACK_SOL_USD = 150;

/** Treasury risk caps (preserved 1:1). */
const CAPS = {
  perTx: 250,
  daily: 1000,
  reserveFloor: 500,
  playerDailyShare: 0.4,
  breakerDropPct: 0.1,
  profitLockPct: 0.5,
  sessionTtlMs: 10 * 60 * 1000,
  maxSessionsPerHour: 20,
  stockPerSpeciesRarity: 3,
  stockValueCapPct: 0.4,
} as const;

function getSolanaRpcUrl(): string {
  const cluster = (
    process.env.SOLANA_CLUSTER ||
    process.env.VITE_SOLANA_CLUSTER ||
    'mainnet-beta'
  )
    .trim()
    .toLowerCase();
  if (cluster === 'devnet' || cluster === 'solana:devnet') {
    return (
      process.env.SOLANA_DEVNET_RPC_URL?.trim() ||
      (process.env.SOLANA_RPC_URL?.includes('devnet') ? process.env.SOLANA_RPC_URL.trim() : '') ||
      'https://api.devnet.solana.com'
    );
  }
  return (
    process.env.SOLANA_RPC_URL?.trim() ||
    process.env.VITE_SOLANA_RPC_URL?.trim() ||
    'https://api.mainnet-beta.solana.com'
  );
}

function getKaiPrivateKeySecret(): string {
  return (process.env.KAI_SOLANA_PRIVATE_KEY || process.env.KAI_TRADE_PRIVATE_KEY || '').trim();
}

function getKaiPublicKey(signer?: Ed25519SignerKey): string {
  const envPub = (process.env.KAI_SOLANA_PUBLIC_KEY || '').trim();
  if (isValidSolanaAddress(envPub)) return envPub;
  if (signer) return signer.pubKeyBase58;
  const secret = getKaiPrivateKeySecret();
  if (secret) {
    try {
      return loadEd25519SignerKey(secret, 'KAI_SOLANA_PRIVATE_KEY').pubKeyBase58;
    } catch {
      return '';
    }
  }
  return '';
}

async function solanaRpcCall<T = any>(method: string, params: unknown[]): Promise<T> {
  const resp = await fetch(getSolanaRpcUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'npc-trade', method, params }),
    signal: AbortSignal.timeout(8000),
  });
  const data = (await resp.json()) as { result?: T; error?: unknown };
  if (!resp.ok || data.error) {
    throw new Error(`Solana RPC ${method} failed: ${JSON.stringify(data.error || resp.status)}`);
  }
  return data.result as T;
}

async function fetchLiveSolUsdPrice(): Promise<number> {
  try {
    const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
    const isPro = Boolean(apiKey && process.env.COINGECKO_API_TIER === 'pro');
    const baseUrl = isPro
      ? 'https://pro-api.coingecko.com/api/v3'
      : 'https://api.coingecko.com/api/v3';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey) headers[isPro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = apiKey;
    const resp = await fetch(`${baseUrl}/simple/price?ids=solana&vs_currencies=usd`, {
      headers,
      signal: AbortSignal.timeout(3000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { solana?: { usd?: number } };
      const usd = Number(json?.solana?.usd);
      if (Number.isFinite(usd) && usd > 0) return usd;
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_SOL_USD;
}

/* ------------------------------------------------------------------ */
/* Supabase REST (sessions + treasury ledger + fish listings)          */
/* ------------------------------------------------------------------ */

function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

async function sbFetch(path: string, init?: RequestInit): Promise<any> {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error('Supabase is not configured on the server.');
  const resp = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init?.headers || {}),
    },
  });
  if (!resp.ok) {
    throw new Error(`Supabase request failed (${resp.status}): ${await resp.text()}`);
  }
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

interface TradeSessionRow {
  id: string;
  player_account: string;
  token_id: string;
  species_id: string;
  rarity: string;
  weight_kg_x100: number;
  base_value_respite: number;
  ceiling_respite: number;
  status: string;
  expires_at: string;
  agreed_price_respite?: number | null;
  settled_at?: string | null;
}

interface RespiteLedger {
  dayKey: string;
  poolStartOfDay: number | null;
  breakerTripped: boolean;
  lockedReserve: number;
}

function utcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

async function loadLedger(): Promise<RespiteLedger> {
  const rows = await sbFetch(
    `cerria_npc_treasury?merchant_location=eq.kai_respite&select=ledger&limit=1`,
  );
  const today = utcDayKey();
  const raw = Array.isArray(rows) && rows.length > 0 ? rows[0].ledger : null;
  if (!raw || typeof raw !== 'object') {
    return { dayKey: today, poolStartOfDay: null, breakerTripped: false, lockedReserve: 0 };
  }
  if (raw.dayKey !== today) {
    return {
      dayKey: today,
      poolStartOfDay: null,
      breakerTripped: false,
      lockedReserve: Number(raw.lockedReserve) || 0,
    };
  }
  return {
    dayKey: today,
    poolStartOfDay:
      raw.poolStartOfDay == null ? null : Number(raw.poolStartOfDay),
    breakerTripped: raw.breakerTripped === true,
    lockedReserve: Number(raw.lockedReserve) || 0,
  };
}

async function saveLedger(ledger: RespiteLedger): Promise<void> {
  const existing = await sbFetch(
    `cerria_npc_treasury?merchant_location=eq.kai_respite&select=merchant_location&limit=1`,
  );
  const body = {
    merchant_location: 'kai_respite',
    ledger,
    updated_at: new Date().toISOString(),
  };
  if (Array.isArray(existing) && existing.length > 0) {
    await sbFetch(`cerria_npc_treasury?merchant_location=eq.kai_respite`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  } else {
    await sbFetch(`cerria_npc_treasury`, { method: 'POST', body: JSON.stringify(body) });
  }
}

/* ------------------------------------------------------------------ */
/* Fish valuation                                                      */
/* ------------------------------------------------------------------ */

const SPECIES: Record<string, { suggestedRespitePrice: number; maxWeightKg: number }> = {
  coral_sardine: { suggestedRespitePrice: 5, maxWeightKg: 1.8 },
  striped_mackerel: { suggestedRespitePrice: 8, maxWeightKg: 3.4 },
  azure_reef_snapper: { suggestedRespitePrice: 15, maxWeightKg: 6.2 },
  golden_harbor_tuna: { suggestedRespitePrice: 28, maxWeightKg: 16.0 },
  nebula_coelacanth: { suggestedRespitePrice: 60, maxWeightKg: 34.0 },
  oasis_silver_carp: { suggestedRespitePrice: 6, maxWeightKg: 2.4 },
  emerald_oasis_perch: { suggestedRespitePrice: 8, maxWeightKg: 3.1 },
  sakura_nishikigoi: { suggestedRespitePrice: 16, maxWeightKg: 6.8 },
  volt_fin_arapaima: { suggestedRespitePrice: 32, maxWeightKg: 19.5 },
  astral_dragon_arowana: { suggestedRespitePrice: 65, maxWeightKg: 29.0 },
  aji: { suggestedRespitePrice: 6, maxWeightKg: 1.43 },
  seabass: { suggestedRespitePrice: 15, maxWeightKg: 11.27 },
  mebaru: { suggestedRespitePrice: 15, maxWeightKg: 0.46 },
  kasago: { suggestedRespitePrice: 15, maxWeightKg: 0.46 },
  saba: { suggestedRespitePrice: 6, maxWeightKg: 0.83 },
  tachiuo: { suggestedRespitePrice: 60, maxWeightKg: 40.41 },
  kamasu: { suggestedRespitePrice: 15, maxWeightKg: 1.26 },
  sawara: { suggestedRespitePrice: 28, maxWeightKg: 13.16 },
  buri: { suggestedRespitePrice: 28, maxWeightKg: 13.16 },
  hiramasa: { suggestedRespitePrice: 28, maxWeightKg: 17.55 },
  magochi: { suggestedRespitePrice: 28, maxWeightKg: 3.58 },
  kihada: { suggestedRespitePrice: 60, maxWeightKg: 44.77 },
  kurodai: { suggestedRespitePrice: 15, maxWeightKg: 3.58 },
  madai: { suggestedRespitePrice: 15, maxWeightKg: 9.57 },
  isaki: { suggestedRespitePrice: 15, maxWeightKg: 1.18 },
  katakuchi: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  onagagure: { suggestedRespitePrice: 28, maxWeightKg: 3.11 },
  isaki_young: { suggestedRespitePrice: 6, maxWeightKg: 0.28 },
  kuchibuto: { suggestedRespitePrice: 15, maxWeightKg: 1.83 },
  shibudai: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  shiira: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  bora: { suggestedRespitePrice: 6, maxWeightKg: 1.62 },
  tatsunootoshigo: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  hirame: { suggestedRespitePrice: 28, maxWeightKg: 4.48 },
  kinmedai: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  sanma: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  shimaaji: { suggestedRespitePrice: 28, maxWeightKg: 1.62 },
  nodoguro: { suggestedRespitePrice: 60, maxWeightKg: 0.55 },
  mahaze: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  kijihata: { suggestedRespitePrice: 28, maxWeightKg: 0.55 },
  itoyori: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  ikanago: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  shirozake: { suggestedRespitePrice: 28, maxWeightKg: 4.48 },
  sayori: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  nenbutsu: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  kyusen: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  maiwashi: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  amago: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  koi_showa: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  kamatsuka: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  shimadojou: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  oyanirami: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  koi_kohaku: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  nijimasu: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  oikawa_male: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  oikawa_female: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  ayu: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  medaka: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  motsugo: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  ginbuna: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  yamame: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  blackbass: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  urumeiwashi: { suggestedRespitePrice: 6, maxWeightKg: 0.25 },
  kibinago: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  gonzui: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  kagokakidai: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  umazurahagi: { suggestedRespitePrice: 15, maxWeightKg: 0.35 },
  kuromutsu: { suggestedRespitePrice: 28, maxWeightKg: 1.18 },
  ishigakidai: { suggestedRespitePrice: 28, maxWeightKg: 1.18 },
  ishidai: { suggestedRespitePrice: 28, maxWeightKg: 0.55 },
  torafugu: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  suzumedai: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  nishin: { suggestedRespitePrice: 6, maxWeightKg: 0.35 },
  kusafugu: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  amadai: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  suketoudara: { suggestedRespitePrice: 15, maxWeightKg: 1.62 },
  houbou: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  kobudai: { suggestedRespitePrice: 28, maxWeightKg: 6.71 },
  kuromaguro: { suggestedRespitePrice: 60, maxWeightKg: 9.57 },
  shirogisu: { suggestedRespitePrice: 15, maxWeightKg: 0.22 },
  kawahagi: { suggestedRespitePrice: 15, maxWeightKg: 0.25 },
  kanpachi: { suggestedRespitePrice: 28, maxWeightKg: 4.48 },
  katsuo: { suggestedRespitePrice: 28, maxWeightKg: 2.16 },
  mahata: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  shishamo: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  hatahata: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  konoshiro: { suggestedRespitePrice: 6, maxWeightKg: 0.25 },
  makogarei: { suggestedRespitePrice: 15, maxWeightKg: 0.83 },
  hokke: { suggestedRespitePrice: 15, maxWeightKg: 0.83 },
  azumanishiki: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  shubunkin: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  herabuna: { suggestedRespitePrice: 15, maxWeightKg: 0.83 },
  oranda: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  bluegill: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  magoi: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  kamuruchi: { suggestedRespitePrice: 60, maxWeightKg: 4.48 },
  kawamutsu: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  youkihi: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  koi_ogon: { suggestedRespitePrice: 60, maxWeightKg: 2.81 },
  maanago: { suggestedRespitePrice: 28, maxWeightKg: 2.81 },
  ainame: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  madara: { suggestedRespitePrice: 28, maxWeightKg: 6.71 },
  managatsuo: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  budai: { suggestedRespitePrice: 28, maxWeightKg: 1.18 },
  akahata: { suggestedRespitePrice: 28, maxWeightKg: 0.83 },
  kue: { suggestedRespitePrice: 60, maxWeightKg: 4.48 },
  aigo: { suggestedRespitePrice: 15, maxWeightKg: 0.55 },
  shiroguchi: { suggestedRespitePrice: 15, maxWeightKg: 0.83 },
  matoudai: { suggestedRespitePrice: 60, maxWeightKg: 0.83 },
  gar: { suggestedRespitePrice: 60, maxWeightKg: 2.81 },
  miyuki: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  ranchu: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  ryukin: { suggestedRespitePrice: 28, maxWeightKg: 0.2 },
  nishikigoi: { suggestedRespitePrice: 60, maxWeightKg: 2.81 },
  dojou: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  comet: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  garra: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  donko: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  wakasagi: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  iwana: { suggestedRespitePrice: 28, maxWeightKg: 0.55 },
  yoshinobori: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  wakin: { suggestedRespitePrice: 15, maxWeightKg: 0.2 },
  ugui: { suggestedRespitePrice: 15, maxWeightKg: 0.35 },
  baratanago: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  yaritanago: { suggestedRespitePrice: 6, maxWeightKg: 0.2 },
  unagi: { suggestedRespitePrice: 28, maxWeightKg: 4.48 },
  aori: { suggestedRespitePrice: 28, maxWeightKg: 3.2 },
  kouika: { suggestedRespitePrice: 28, maxWeightKg: 2.6 },
};

interface FishRecordData {
  owner: string;
  listingId?: string;
  speciesId: string;
  rarity: string;
  weightKgX100: number;
  priceRespite?: number;
}

async function fetchFishListingData(tokenId: string): Promise<FishRecordData | null> {
  try {
    const rows = await sbFetch(
      `cerria_fish_listings?token_id=eq.${encodeURIComponent(tokenId)}&select=listing_id,seller_wallet_address,species_id,rarity,weight_kg,price_respite&limit=1`,
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    const owner = String(row.seller_wallet_address || '').trim();
    const speciesId = String(row.species_id || '').trim();
    const rarity = String(row.rarity || '').trim();
    const weightKgX100 = Math.round((Number(row.weight_kg) || 0) * 100);
    if (!owner || !speciesId || !rarity || weightKgX100 <= 0) return null;
    return {
      owner,
      listingId: String(row.listing_id || ''),
      speciesId,
      rarity,
      weightKgX100,
      priceRespite: Number(row.price_respite) || undefined,
    };
  } catch {
    return null;
  }
}

function valueFish(fish: FishRecordData): { v: number; e: number; ceiling: number; opening: number } | null {
  const spec = SPECIES[fish.speciesId];
  if (!spec) return null;
  const weightKg = fish.weightKgX100 / 100;
  const isTrophy = weightKg >= spec.maxWeightKg * 0.7;
  const v = Math.max(4, Math.round(spec.suggestedRespitePrice * (isTrophy ? 1.25 : 1)));
  const e = Math.round(v * 1.25);
  const ceiling = Math.min(Math.round(v * 1.15), Math.floor(e * 0.8));
  const opening = Math.max(1, Math.floor(v * 0.8));
  return { v, e, ceiling, opening };
}

/**
 * Computes Kai's live available treasury in RESPITE units from Kai's Solana
 * wallet balance (converted via live CoinGecko SOL/USD spot rate) plus any
 * merchant RESPITE reserve recorded in `cerria_npc_merchants`.
 */
async function kaiRespiteBalance(kaiWallet: string): Promise<number> {
  let solRespite = 0;
  if (isValidSolanaAddress(kaiWallet)) {
    try {
      const [balResult, solUsd] = await Promise.all([
        solanaRpcCall<{ value?: number }>('getBalance', [kaiWallet, { commitment: 'confirmed' }]),
        fetchLiveSolUsdPrice(),
      ]);
      const solUi = (Number(balResult?.value) || 0) / LAMPORTS_PER_SOL;
      solRespite = Math.floor((solUi * solUsd) / RESPITE_USD_ANCHOR);
    } catch {
      solRespite = 0;
    }
  }
  try {
    const rows = await sbFetch(
      `cerria_npc_merchants?merchant_id=eq.beach_house&select=respite_treasury&limit=1`,
    );
    const dbRespite =
      Array.isArray(rows) && rows.length > 0 ? Number(rows[0].respite_treasury) || 0 : 0;
    return Math.max(solRespite, dbRespite);
  } catch {
    return solRespite;
  }
}

async function settledSessionsSince(isoSince: string): Promise<TradeSessionRow[]> {
  const rows = await sbFetch(
    `cerria_trade_sessions?status=eq.settled&settled_at=gte.${encodeURIComponent(isoSince)}&select=*&order=settled_at.desc&limit=500`,
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * Signs and broadcasts a real Solana settlement transfer from Kai's treasury
 * wallet (`KAI_SOLANA_PRIVATE_KEY`) to the player's Solana wallet with an
 * on-chain memo binding listingId and tokenId.
 */
async function broadcastKaiSolanaSettlement(params: {
  recipientWallet: string;
  priceRespite: number;
  listingId: string;
  tokenId: string;
  signer: Ed25519SignerKey;
}): Promise<string> {
  const solUsd = await fetchLiveSolUsdPrice();
  const usdValue = params.priceRespite * RESPITE_USD_ANCHOR;
  const lamports = BigInt(Math.max(5_000, Math.round((usdValue / solUsd) * LAMPORTS_PER_SOL)));

  const bhResult = await solanaRpcCall<{
    value?: { blockhash?: string; lastValidBlockHeight?: number };
  }>('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const latestBlockhash = bhResult?.value?.blockhash;
  if (!latestBlockhash) {
    throw new Error('Failed to fetch recent Solana blockhash for Kai settlement.');
  }

  const kaiAddress = address(params.signer.pubKeyBase58);
  const kaiNoopSigner = createNoopSigner(kaiAddress);
  const memoText = `cerria:kai-buy:${params.listingId}:${params.tokenId}`.slice(0, 120);

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(kaiNoopSigner, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: blockhash(latestBlockhash),
          lastValidBlockHeight: BigInt(bhResult?.value?.lastValidBlockHeight ?? 0),
        },
        m,
      ),
    (m) =>
      appendTransactionMessageInstructions(
        [
          getTransferSolInstruction({
            source: kaiNoopSigner,
            destination: address(params.recipientWallet),
            amount: lamports,
          }),
          getAddMemoInstruction({ memo: memoText }),
        ],
        m,
      ),
  );

  const compiled = compileTransaction(txMessage);
  const signatureBytes = new Uint8Array(
    crypto.sign(null, Buffer.from(compiled.messageBytes), params.signer.keyObject),
  );
  const signedTx = {
    ...compiled,
    signatures: {
      ...compiled.signatures,
      [kaiAddress]: signatureBytes as unknown as (typeof compiled.signatures)[typeof kaiAddress],
    },
  };

  const wireBase64 = getBase64EncodedWireTransaction(signedTx as Parameters<typeof getBase64EncodedWireTransaction>[0]);
  const txSignature = await solanaRpcCall<string>('sendTransaction', [
    wireBase64,
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 },
  ]);
  return txSignature || base58Encode(signatureBytes);
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

async function createSession(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const playerWallet =
    typeof body.playerWallet === 'string'
      ? body.playerWallet.trim()
      : typeof body.playerAccount === 'string'
        ? body.playerAccount.trim()
        : '';
  const tokenId = typeof body.tokenId === 'string' ? body.tokenId.trim() : '';
  if (!isValidSolanaAddress(playerWallet)) {
    return {
      status: 400,
      payload: { ok: false, reason: 'bad_request', error: 'Invalid Solana player wallet address.' },
    };
  }
  if (!tokenId || tokenId.length > 96) {
    return { status: 400, payload: { ok: false, reason: 'bad_request', error: 'Invalid token id.' } };
  }

  if (!getKaiPrivateKeySecret()) {
    return {
      status: 503,
      payload: { ok: false, reason: 'not_configured', error: 'Kai’s Solana trading desk is not open yet.' },
    };
  }

  const fish = await fetchFishListingData(tokenId);
  if (!fish) {
    return {
      status: 404,
      payload: { ok: false, reason: 'unknown_fish', error: 'Fish collectible listing not found.' },
    };
  }
  if (fish.owner !== playerWallet) {
    return {
      status: 403,
      payload: { ok: false, reason: 'not_owner', error: 'This wallet does not own the listed fish.' },
    };
  }
  const valuation = valueFish(fish);
  if (!valuation) {
    return {
      status: 422,
      payload: { ok: false, reason: 'no_market', error: 'Kai has no market for this species yet.' },
    };
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = await sbFetch(
    `cerria_trade_sessions?player_account=eq.${encodeURIComponent(playerWallet)}&created_at=gte.${encodeURIComponent(hourAgo)}&select=id`,
  );
  if (Array.isArray(recent) && recent.length >= CAPS.maxSessionsPerHour) {
    return {
      status: 429,
      payload: { ok: false, reason: 'rate_limited', error: 'Too many trade sessions this hour.' },
    };
  }

  const openRows = await sbFetch(
    `cerria_trade_sessions?player_account=eq.${encodeURIComponent(playerWallet)}&token_id=eq.${encodeURIComponent(tokenId)}&status=eq.open&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=*&order=created_at.desc&limit=1`,
  );
  if (Array.isArray(openRows) && openRows.length > 0) {
    const s = openRows[0] as TradeSessionRow;
    return {
      status: 200,
      payload: {
        ok: true,
        sessionId: s.id,
        baseValueRespite: s.base_value_respite,
        ceilingRespite: s.ceiling_respite,
        openingOffer: Math.max(1, Math.floor(s.base_value_respite * 0.8)),
        patience: 3,
        memoryFinalPrice: null,
        reused: true,
      },
    };
  }

  const balance = await kaiRespiteBalance(getKaiPublicKey());
  const ledger = await loadLedger();
  if (ledger.breakerTripped) {
    return {
      status: 200,
      payload: { ok: false, reason: 'breaker', error: 'Kai’s treasury is paused for today.' },
    };
  }
  if (balance - CAPS.reserveFloor < valuation.opening) {
    return {
      status: 200,
      payload: { ok: false, reason: 'treasury_low', error: 'Kai’s treasury is too low for this fish today.' },
    };
  }
  const dayStart = new Date(`${utcDayKey()}T00:00:00.000Z`).toISOString();
  const settledToday = await settledSessionsSince(dayStart);
  const stock = await settledSessionsSince(new Date(0).toISOString());
  const sameKindStock = stock.filter(
    (s) => s.species_id === fish.speciesId && s.rarity === fish.rarity,
  ).length;
  if (sameKindStock >= CAPS.stockPerSpeciesRarity) {
    return {
      status: 200,
      payload: { ok: false, reason: 'stock_full', error: 'Kai already holds enough of this kind.' },
    };
  }
  const stockValue = stock.reduce((sum, s) => sum + (Number(s.agreed_price_respite) || 0), 0);
  if (stockValue + valuation.opening > CAPS.stockValueCapPct * (balance + stockValue)) {
    return {
      status: 200,
      payload: { ok: false, reason: 'stock_cap', error: 'Kai’s inventory share is at its limit.' },
    };
  }

  const memoryRows = await sbFetch(
    `cerria_trade_sessions?status=eq.settled&player_account=eq.${encodeURIComponent(playerWallet)}&species_id=eq.${encodeURIComponent(fish.speciesId)}&settled_at=gte.${encodeURIComponent(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())}&select=*&order=settled_at.desc&limit=1`,
  );
  const memoryFinalPrice =
    Array.isArray(memoryRows) && memoryRows.length > 0
      ? Number(memoryRows[0].agreed_price_respite) || null
      : null;
  const spentToday = settledToday.reduce((sum, s) => sum + (Number(s.agreed_price_respite) || 0), 0);
  const remainingBudget = CAPS.daily - spentToday;
  let patience = memoryFinalPrice != null ? 2 : 3;
  if (remainingBudget <= CAPS.daily * 0.25) patience = 1;

  const expiresAt = new Date(Date.now() + CAPS.sessionTtlMs).toISOString();
  const inserted = await sbFetch(`cerria_trade_sessions`, {
    method: 'POST',
    body: JSON.stringify({
      npc: 'kai',
      player_account: playerWallet,
      token_id: tokenId,
      species_id: fish.speciesId,
      rarity: fish.rarity,
      weight_kg_x100: fish.weightKgX100,
      base_value_respite: valuation.v,
      ceiling_respite: valuation.ceiling,
      status: 'open',
      expires_at: expiresAt,
    }),
  });
  const row = Array.isArray(inserted) ? inserted[0] : inserted;
  return {
    status: 200,
    payload: {
      ok: true,
      sessionId: row.id,
      baseValueRespite: valuation.v,
      ceilingRespite: valuation.ceiling,
      openingOffer: valuation.opening,
      patience,
      memoryFinalPrice,
    },
  };
}

async function executeSession(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const playerWallet =
    typeof body.playerWallet === 'string'
      ? body.playerWallet.trim()
      : typeof body.playerAccount === 'string'
        ? body.playerAccount.trim()
        : '';
  if (!sessionId || !listingId || !isValidSolanaAddress(playerWallet)) {
    return {
      status: 400,
      payload: { ok: false, reason: 'bad_request', error: 'Missing session, listing, or valid Solana wallet.' },
    };
  }

  const rows = await sbFetch(`cerria_trade_sessions?id=eq.${encodeURIComponent(sessionId)}&select=*&limit=1`);
  const session = (Array.isArray(rows) ? rows[0] : null) as TradeSessionRow | null;
  if (!session) {
    return { status: 404, payload: { ok: false, reason: 'no_session', error: 'Trade session not found.' } };
  }
  if (session.player_account !== playerWallet) {
    return { status: 403, payload: { ok: false, reason: 'wrong_player', error: 'Session belongs to another player.' } };
  }
  if (session.status !== 'open') {
    return { status: 409, payload: { ok: false, reason: 'session_closed', error: 'Trade session is no longer open.' } };
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await sbFetch(`cerria_trade_sessions?id=eq.${encodeURIComponent(sessionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'expired' }),
    });
    return { status: 410, payload: { ok: false, reason: 'expired', error: 'Trade session expired.' } };
  }

  const fish = await fetchFishListingData(session.token_id);
  if (!fish || fish.owner !== playerWallet) {
    return { status: 409, payload: { ok: false, reason: 'not_owner', error: 'The player no longer owns this fish.' } };
  }
  if (fish.listingId && fish.listingId !== listingId) {
    return { status: 409, payload: { ok: false, reason: 'listing_mismatch', error: 'Listing does not match the session.' } };
  }
  const valuation = valueFish(fish);
  if (!valuation) {
    return { status: 422, payload: { ok: false, reason: 'no_market', error: 'Kai has no market for this species.' } };
  }

  const price = Number(fish.priceRespite ?? body.priceRespite);
  if (!Number.isFinite(price) || price < 1) {
    return { status: 400, payload: { ok: false, reason: 'bad_price', error: 'Invalid listing price.' } };
  }
  if (price > valuation.ceiling) {
    return { status: 422, payload: { ok: false, reason: 'above_ceiling', error: 'Price exceeds Kai’s ceiling for this fish.' } };
  }
  if (price > CAPS.perTx) {
    return { status: 422, payload: { ok: false, reason: 'above_tx_cap', error: 'Price exceeds the per-trade treasury cap.' } };
  }

  const dayStart = new Date(`${utcDayKey()}T00:00:00.000Z`).toISOString();
  const settledToday = await settledSessionsSince(dayStart);
  const spentToday = settledToday.reduce((sum, s) => sum + (Number(s.agreed_price_respite) || 0), 0);
  const playerSpentToday = settledToday
    .filter((s) => s.player_account === playerWallet)
    .reduce((sum, s) => sum + (Number(s.agreed_price_respite) || 0), 0);
  if (spentToday + price > CAPS.daily) {
    return { status: 200, payload: { ok: false, reason: 'budget', error: 'Kai’s daily budget is spent.' } };
  }
  if (playerSpentToday + price > CAPS.daily * CAPS.playerDailyShare) {
    return { status: 200, payload: { ok: false, reason: 'player_cap', error: 'This player reached Kai’s daily share limit.' } };
  }

  const secret = getKaiPrivateKeySecret();
  if (!secret) {
    return { status: 503, payload: { ok: false, reason: 'not_configured', error: 'Kai Solana treasury signer is not configured.' } };
  }
  let signer: Ed25519SignerKey;
  try {
    signer = loadEd25519SignerKey(secret, 'KAI_SOLANA_PRIVATE_KEY');
  } catch {
    return { status: 503, payload: { ok: false, reason: 'not_configured', error: 'Kai Solana signer key is misconfigured.' } };
  }

  const balance = await kaiRespiteBalance(getKaiPublicKey(signer));
  const ledger = await loadLedger();
  if (ledger.poolStartOfDay == null) {
    ledger.poolStartOfDay = balance;
  }
  if (ledger.breakerTripped || balance < ledger.poolStartOfDay * (1 - CAPS.breakerDropPct)) {
    ledger.breakerTripped = true;
    await saveLedger(ledger);
    return { status: 200, payload: { ok: false, reason: 'breaker', error: 'Kai’s treasury breaker is tripped for today.' } };
  }
  if (balance < price || balance - price < CAPS.reserveFloor) {
    return { status: 200, payload: { ok: false, reason: 'pool', error: 'Kai’s treasury cannot cover this without breaking its reserve.' } };
  }

  // Atomic claim BEFORE broadcasting real SOL to prevent concurrent TOCTOU double-payouts.
  const claimRes = await sbFetch(
    `cerria_trade_sessions?id=eq.${encodeURIComponent(sessionId)}&status=eq.open`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status: 'settling', listing_id: listingId }),
    },
  );
  const claimedRows = claimRes.ok ? ((await claimRes.json().catch(() => [])) as unknown[]) : [];
  if (!Array.isArray(claimedRows) || claimedRows.length === 0) {
    return {
      status: 409,
      payload: {
        ok: false,
        reason: 'already_settled',
        error: 'This trade session is already being settled or has already completed.',
      },
    };
  }

  let txSignature: string;
  try {
    txSignature = await broadcastKaiSolanaSettlement({
      recipientWallet: playerWallet,
      priceRespite: price,
      listingId,
      tokenId: session.token_id,
      signer,
    });
  } catch (err) {
    await sbFetch(`cerria_trade_sessions?id=eq.${encodeURIComponent(sessionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'failed' }),
    });
    return {
      status: 502,
      payload: {
        ok: false,
        reason: 'chain_failed',
        error: `Kai’s Solana settlement transaction failed: ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }

  ledger.lockedReserve += Math.floor(Math.max(0, valuation.v - price) * CAPS.profitLockPct);
  await saveLedger(ledger);
  await sbFetch(`cerria_trade_sessions?id=eq.${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      status: 'settled',
      listing_id: listingId,
      agreed_price_respite: price,
      tx_hash: txSignature,
      settled_at: new Date().toISOString(),
    }),
  });

  // Remove purchased listing from the Harbor Board
  try {
    await sbFetch(`cerria_fish_listings?listing_id=eq.${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Non-blocking cleanup
  }

  return {
    status: 200,
    payload: {
      ok: true,
      txSignature,
      txHash: txSignature,
      priceRespite: price,
      tokenId: session.token_id,
    },
  };
}

export async function handleNpcTradeRequest(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const action = typeof body.action === 'string' ? body.action : '';
  try {
    if (action === 'create_session') return await createSession(body);
    if (action === 'execute') return await executeSession(body);
    return {
      status: 400,
      payload: { ok: false, reason: 'bad_action', error: `Unsupported npc-trade action: ${action}` },
    };
  } catch (err) {
    return {
      status: 500,
      payload: {
        ok: false,
        reason: 'server_error',
        error: err instanceof Error ? err.message : 'Unknown server error',
      },
    };
  }
}

export default async function handler(req: any, res: any): Promise<void> {
  const requestOrigin = String(req.headers?.origin || '');
  if (ATTEST_ALLOWED_ORIGINS.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }
  try {
    let body: Record<string, unknown>;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON body' });
      return;
    }
    const result = await handleNpcTradeRequest(body);
    res.status(result.status).json(result.payload);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
