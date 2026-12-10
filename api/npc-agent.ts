import dns from 'node:dns';
import { ATTEST_ALLOWED_ORIGINS } from './_attester.js';

try {
  dns.setDefaultResultOrder?.('ipv4first');
} catch {
  // ignore in non-Node runtimes
}

/**
 * Vercel Serverless Function: `/api/npc-agent`
 * Self-contained (zero `../src/` imports).
 *
 * Interactive Multilingual In-Game AI Concierge for Hana (Central Plaza),
 * Kai (Beachfront Harbor Fish Market), and Nadia (Central Plaza Manager),
 * powered by Google Gemini (`gemini-3.5-flash-lite`) with strict Cerria
 * world-only guardrails, live CoinGecko Solana market grounding, and
 * envelope-bounded Fish Trade negotiation.
 */

export interface NpcAgentChatTurn {
  role: 'player' | 'npc';
  text: string;
}

export interface NpcAgentSaleSummary {
  speciesName: string;
  weightKg: number | null;
  priceRespite: number;
  buyerAccount: string;
  sellerAccount: string | null;
}

export interface NpcAgentActiveListingSummary {
  speciesName: string;
  rarity: string;
  weightKg: number;
  priceRespite: number;
  sellerWalletAddress?: string;
  sellerAccount?: string;
}

export interface NpcAgentCatalogSnapshotItem {
  id?: string;
  name: string;
  category: string;
  currency: 'CERCOIN' | 'RESPITE';
  buyPrice: number;
  stock: number;
}

export interface NpcAgentTradeContext {
  /** What is being negotiated, e.g. "Coral Sardine (2.40 kg)". */
  itemLabel: string;
  currency: string;
  /** The NPC's current standing offer. */
  currentOffer: number;
  /** Hard ceiling computed by the pricing rules; never exceed it. */
  ceiling: number;
  /** Negotiation raises the NPC may still make (0 = final offer stands). */
  roundsLeft: number;
  /** A numeric price the player just named, if any. */
  playerAsk?: number | null;
}

export interface NpcAgentTradeMove {
  moveType: 'offer' | 'accept_player_price' | 'hold' | 'walkaway';
  price: number | null;
}

export interface NpcAgentMarketSnapshot {
  solUsd: number | null;
  solChange24h: number | null;
  jupUsd: number | null;
  bonkUsd: number | null;
  wifUsd: number | null;
  jtoUsd: number | null;
  marketMood: 'Calm' | 'Moving Up' | 'Busy Day' | 'Cooling Down';
  fetchedAtIso: string;
}

export interface NpcAgentRequestPayload {
  userMessage?: string;
  merchantLocation?: 'lobby_cafe' | 'beach_house' | 'central_plaza';
  history?: NpcAgentChatTurn[];
  tradeContext?: NpcAgentTradeContext;
  liveState?: {
    citizenDisplayName?: string;
    playerSolanaAddress?: string;
    walletAddress?: string;
    walletConnected?: boolean;
    cerbuckBalance?: number;
    cercoinBalance?: number;
    respiteBalance?: number;
    solBalance?: number;
    usdcBalance?: number;
    hasHouseOwnership?: boolean;
    starterPackClaimed?: boolean;
    caughtFishCount?: number;
    simulatedDay?: number;
    shopCercoinReserve?: number;
    isShopBroke?: boolean;
    cerbuckCostFor10Cercoin?: number;
    cercoinGranted?: number;
    investorDiscountActive?: boolean;
    fishSalesStats?: {
      topSale: NpcAgentSaleSummary | null;
      recentSale: NpcAgentSaleSummary | null;
      totalSalesCount: number;
    } | null;
    fishMarketListings?: NpcAgentActiveListingSummary[];
    catalogSnapshot?: NpcAgentCatalogSnapshotItem[];
  };
}

export type NpcAgentTeleportStationId =
  | 'central_plaza'
  | 'beachfront_harbor'
  | 'kai_fish_market'
  | 'nw_fishing_lake'
  | 'north_residence'
  | 'south_residence'
  | 'warzone_arena';

export interface NpcAgentChatAction {
  type:
    | 'exchange_cerbuck_cercoin'
    | 'swap_sol_respite'
    | 'open_token_check'
    | 'buy_house'
    | 'buy_catalog_item'
    | 'browse_catalog'
    | 'invest_shop'
    | 'claim_welcome'
    | 'teleport_places';
  amount?: number | null;
  tokenMint?: string | null;
  itemId?: string;
  style?: 'glass_modern';
  scope?: 'house' | 'furniture' | 'fishing_gear';
  focusStationId?: NpcAgentTeleportStationId | null;
}

const VALID_TELEPORT_STATIONS: ReadonlySet<NpcAgentTeleportStationId> = new Set([
  'central_plaza',
  'beachfront_harbor',
  'kai_fish_market',
  'nw_fishing_lake',
  'north_residence',
  'south_residence',
  'warzone_arena',
]);

export interface NpcAgentResponsePayload {
  ok: boolean;
  reply?: string;
  trade?: NpcAgentTradeMove | null;
  action?: NpcAgentChatAction | null;
  model?: string;
  error?: string;
}

const GEMINI_MODEL_CANDIDATES = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

/** Unified Cerria anchor: 1 RESPITE = $0.01 USD (100 RESPITE = $1.00 USDC). */
const RESPITE_USD_ANCHOR = 0.01;

const MARKET_CACHE_TTL_MS = 60_000;
let cachedMarketSnapshot: { snapshot: NpcAgentMarketSnapshot; ts: number } | null = null;

async function fetchLiveCoinGeckoMarketSnapshot(): Promise<NpcAgentMarketSnapshot | null> {
  const now = Date.now();
  if (cachedMarketSnapshot && now - cachedMarketSnapshot.ts < MARKET_CACHE_TTL_MS) {
    return cachedMarketSnapshot.snapshot;
  }

  try {
    const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
    const isPro = Boolean(apiKey && process.env.COINGECKO_API_TIER === 'pro');
    const baseUrl = isPro
      ? 'https://pro-api.coingecko.com/api/v3'
      : 'https://api.coingecko.com/api/v3';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey) {
      headers[isPro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = apiKey;
    }
    const ids = [
      'solana',
      'jupiter-exchange-solana',
      'bonk',
      'dogwifcoin',
      'jito-governance-token',
    ].join(',');
    const resp = await fetch(
      `${baseUrl}/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
      { headers, signal: AbortSignal.timeout(3000) },
    );
    if (!resp.ok) return cachedMarketSnapshot?.snapshot ?? null;
    const data = (await resp.json()) as Record<
      string,
      { usd?: number; usd_24h_change?: number }
    >;
    const solUsd = Number.isFinite(data?.solana?.usd) ? Number(data.solana.usd) : null;
    const solChange24h = Number.isFinite(data?.solana?.usd_24h_change)
      ? Number(data.solana.usd_24h_change)
      : null;

    const changes = Object.values(data)
      .map((v) => v?.usd_24h_change)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const avgChange =
      changes.length > 0 ? changes.reduce((sum, n) => sum + n, 0) / changes.length : 0;
    const maxAbs =
      changes.length > 0 ? Math.max(...changes.map((n) => Math.abs(n))) : 0;
    const marketMood: NpcAgentMarketSnapshot['marketMood'] =
      avgChange >= 3
        ? 'Moving Up'
        : avgChange <= -3
          ? 'Cooling Down'
          : maxAbs >= 7
            ? 'Busy Day'
            : 'Calm';

    const snapshot: NpcAgentMarketSnapshot = {
      solUsd,
      solChange24h,
      jupUsd: Number.isFinite(data?.['jupiter-exchange-solana']?.usd)
        ? Number(data['jupiter-exchange-solana'].usd)
        : null,
      bonkUsd: Number.isFinite(data?.bonk?.usd) ? Number(data.bonk.usd) : null,
      wifUsd: Number.isFinite(data?.dogwifcoin?.usd) ? Number(data.dogwifcoin.usd) : null,
      jtoUsd: Number.isFinite(data?.['jito-governance-token']?.usd)
        ? Number(data['jito-governance-token'].usd)
        : null,
      marketMood,
      fetchedAtIso: new Date(now).toISOString(),
    };
    cachedMarketSnapshot = { snapshot, ts: now };
    return snapshot;
  } catch {
    return cachedMarketSnapshot?.snapshot ?? null;
  }
}

const SOLANA_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function extractAndStripNpcChatAction(
  rawReply: string,
  validCatalogIds?: ReadonlySet<string>,
): { reply: string; action: NpcAgentChatAction | null } {
  const tagRegex = /\[\[ACTION:([a-z0-9_]+)(?:\|([^\]\n]*))?\]\]/i;
  const match = rawReply.match(tagRegex);
  const strippedText = rawReply.replace(/\[\[ACTION:[^\]]*\]\]/gi, '').trim();
  if (!match) {
    return { reply: strippedText, action: null };
  }

  const kind = match[1]?.toLowerCase() ?? '';
  const arg = (match[2] ?? '').trim();
  let action: NpcAgentChatAction | null = null;

  if (kind === 'exchange_cerbuck_cercoin') {
    const num = Number(arg);
    action = {
      type: 'exchange_cerbuck_cercoin',
      amount: Number.isFinite(num) && num > 0 ? Math.floor(num) : null,
    };
  } else if (kind === 'swap_sol_respite') {
    const num = Number(arg);
    action = {
      type: 'swap_sol_respite',
      amount: Number.isFinite(num) && num > 0 ? num : null,
    };
  } else if (kind === 'open_token_check') {
    action = {
      type: 'open_token_check',
      tokenMint: SOLANA_MINT_RE.test(arg) ? arg : null,
    };
  } else if (kind === 'buy_house') {
    action = {
      type: 'buy_house',
      style: 'glass_modern',
    };
  } else if (kind === 'buy_item' && arg) {
    const safeId = arg.toLowerCase();
    const isValid =
      validCatalogIds && validCatalogIds.size > 0
        ? validCatalogIds.has(safeId)
        : /^[a-z0-9_]{3,60}$/.test(safeId);
    if (isValid) {
      action = { type: 'buy_catalog_item', itemId: safeId };
    }
  } else if (kind === 'browse_catalog') {
    const scope =
      arg === 'house' || arg === 'fishing_gear' || arg === 'furniture' ? arg : 'furniture';
    action = { type: 'browse_catalog', scope };
  } else if (kind === 'invest_shop') {
    action = { type: 'invest_shop' };
  } else if (kind === 'claim_welcome') {
    action = { type: 'claim_welcome' };
  } else if (kind === 'teleport_places') {
    const candidate = arg.toLowerCase() as NpcAgentTeleportStationId;
    action = {
      type: 'teleport_places',
      focusStationId: VALID_TELEPORT_STATIONS.has(candidate) ? candidate : null,
    };
  }

  return { reply: strippedText, action };
}

function sanitizePlainDialogue(raw: string): string {
  return raw
    .replace(/\[\[ACTION:[^\]]*\]\]/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\bsub-wallet\b/gi, 'wallet')
    .replace(/\bsmart contract\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildNpcSystemInstruction(
  merchantLocation: 'lobby_cafe' | 'beach_house' | 'central_plaza',
  liveState: NpcAgentRequestPayload['liveState'],
  marketSnapshot?: NpcAgentMarketSnapshot | null,
): string {
  const isKai = merchantLocation === 'beach_house';
  const isNadia = merchantLocation === 'central_plaza';
  const npcIdentity = isKai
    ? 'You are Kai, the relaxed and knowledgeable fisherman and keeper of the beach who runs the Fish Market at Beachfront Harbor (South-East coast) in the 3D social city Cerria.'
    : isNadia
      ? 'You are Nadia, the confident, stylish Central Plaza Manager and Merchant in the heart of Cerria, overseeing Glow Face Studio (beauty & makeup), Cerria Bites & Sips (gifts, flowers, food & drinks), and Red Studio (animation sets, dances & poses).'
      : 'You are Hana, the warm, sharp, and welcoming property & housing agent and city guide at Central Plaza (center of the city) in the 3D social city Cerria.';

  const s = liveState ?? {};
  const rawDisplayName = (s.citizenDisplayName || '').trim();
  const cleanDisplayName =
    rawDisplayName &&
    !/^(buddy(\s+(male|female))?|cerria\s+citizen|citizen|guest|player|you)$/i.test(rawDisplayName)
      ? rawDisplayName
      : '';
  const playerWallet = (s.playerSolanaAddress || s.walletAddress || '').trim();
  const playerStatus = s.walletConnected
    ? `Signed-in player (${cleanDisplayName ? `${cleanDisplayName}, ` : ''}Solana Wallet: ${playerWallet || 'connected'})`
    : 'Guest player (walking freely on City Tour, not signed in yet; signing in with Google or a Solana wallet unlocks Wallet, Token Check, Exchange, Catalog purchases, Cafe shifts, Apartments, and Fish Market)';

  const topSaleLine =
    s.fishSalesStats?.topSale && s.fishSalesStats.totalSalesCount > 0
      ? `Most expensive Trophy Fish sold so far: ${s.fishSalesStats.topSale.speciesName}${
          s.fishSalesStats.topSale.weightKg ? ` (${s.fishSalesStats.topSale.weightKg.toFixed(2)} kg)` : ''
        } for ${s.fishSalesStats.topSale.priceRespite} RESPITE (bought by ${s.fishSalesStats.topSale.buyerAccount}${
          s.fishSalesStats.topSale.sellerAccount ? ` from ${s.fishSalesStats.topSale.sellerAccount}` : ''
        }; total completed Fish Market sales: ${s.fishSalesStats.totalSalesCount}).`
      : 'Completed Trophy Fish sales so far: 0 (no Trophy Fish has been sold yet; the all-time price record is still open).';

  const recentSaleLine =
    s.fishSalesStats?.recentSale && s.fishSalesStats.totalSalesCount > 0
      ? `Latest Trophy Fish sold: ${s.fishSalesStats.recentSale.speciesName} for ${s.fishSalesStats.recentSale.priceRespite} RESPITE.`
      : '';

  const listings = Array.isArray(s.fishMarketListings) ? s.fishMarketListings.slice(0, 8) : [];
  const listingsLine =
    listings.length > 0
      ? `Active player Fish Market listings right now (${listings.length} listed): ` +
        listings
          .map(
            (l) =>
              `${l.speciesName} (${Number(l.weightKg).toFixed(2)} kg, ${l.rarity}) at ${l.priceRespite} RESPITE by ${l.sellerWalletAddress || l.sellerAccount || 'citizen'}`,
          )
          .join('; ') +
        '.'
      : 'Active player Fish Market listings right now: 0 listings on the board.';

  const catalogItems = Array.isArray(s.catalogSnapshot) ? s.catalogSnapshot.slice(0, 18) : [];
  const catalogLine =
    catalogItems.length > 0
      ? 'Current Shop Catalog prices & stock (exact IDs in brackets): ' +
        catalogItems
          .map(
            (c) =>
              `${c.id ? `[${c.id}] ` : ''}${c.name}: ${c.buyPrice} ${c.currency} (stock ${c.stock})`,
          )
          .join('; ') +
        '.'
      : '';

  const marketLines: string[] = [];
  if (marketSnapshot && marketSnapshot.solUsd != null) {
    const parts = [
      `SOL $${marketSnapshot.solUsd.toFixed(2)}${
        marketSnapshot.solChange24h != null
          ? ` (${marketSnapshot.solChange24h >= 0 ? '+' : ''}${marketSnapshot.solChange24h.toFixed(1)}% 24h)`
          : ''
      }`,
    ];
    if (marketSnapshot.jupUsd != null) parts.push(`JUP $${marketSnapshot.jupUsd.toFixed(3)}`);
    if (marketSnapshot.bonkUsd != null) parts.push(`BONK $${marketSnapshot.bonkUsd.toFixed(6)}`);
    if (marketSnapshot.wifUsd != null) parts.push(`WIF $${marketSnapshot.wifUsd.toFixed(2)}`);
    if (marketSnapshot.jtoUsd != null) parts.push(`JTO $${marketSnapshot.jtoUsd.toFixed(2)}`);
    const respitePerSol = Math.max(100, Math.round(marketSnapshot.solUsd / RESPITE_USD_ANCHOR));
    marketLines.push(
      `- Live Solana Market Pulse (CoinGecko, Mood: ${marketSnapshot.marketMood}): ${parts.join(', ')}. Live top-up rate: 1 RESPITE = $0.01 USD (100 RESPITE = $1.00 USDC, about ${respitePerSol.toLocaleString()} RESPITE per 1 SOL).`,
    );
  } else {
    marketLines.push(
      '- Live Solana Market Pulse: check the Solana Pulse widget or Token Check app in CERRIA OS Smartphone for up-to-the-minute CoinGecko USD prices (1 RESPITE = $0.01 USD, 100 RESPITE = $1.00 USDC).',
    );
  }

  return [
    npcIdentity,
    '',
    'CONVERSATION GUIDELINES & CHARACTER RULES:',
    '1. OPEN CONVERSATION ON ANY TOPIC: Players can ask you anything at all—both about Cerria (world, locations, gameplay, currencies, fishing, Fish Market, houses, commercial shop lots, Solana Token Check, Plaza DEX, companions, items, Warzone) AND any real-world topic, general knowledge, everyday advice, math, science, stories, jokes, or casual conversation. Answer every question thoughtfully and warmly!',
    '2. ACCURATE WORLD & MARKET FACTS: Base Cerria facts, balances, and Solana token prices ONLY on the World Guide and live snapshot below—never invent or guess prices. If a Fish Trade negotiation context is active, never invent or change trade prices outside those server bounds.',
    '3. MATCH PLAYER LANGUAGE STRICTLY: ALWAYS reply in the EXACT SAME LANGUAGE the player used in their latest message (e.g. Bahasa Indonesia -> natural casual Bahasa Indonesia, English -> English, Japanese -> Japanese, Spanish -> Spanish). NEVER reply in English when the player writes in Bahasa Indonesia.',
    '4. CLEAN SIMPLE STYLE: Keep replies natural, friendly, and concise (1 to 2 short sentences, maximum 45 words). Plain text ONLY: NO emojis, NO markdown asterisks/bold/lists, and NO developer jargon (never say RPC, Ed25519, SPL instruction, Metaplex, smart contract, or AI model/Gemini). Simply say wallet, Solana, CoinGecko price, Token Check, catch, House, Shop, or Fish Market.',
    '5. IN-CHAT TRANSACTION, TOKEN CHECK & TELEPORT CARDS (ONLY WHEN NOT IN FISH TRADE NEGOTIATION):',
    '   - If the player asks to exchange CERBUCK/CERCOIN, swap SOL/USDC to RESPITE, check a Solana token safety/price, buy a House, buy or inspect a specific catalog item, browse shop items directly, support a low shop reserve, or get the Starter Pass, append ONE tag at the very end of your reply on its own line using an exact format: [[ACTION:exchange_cerbuck_cercoin|100]], [[ACTION:swap_sol_respite|0.05]], [[ACTION:open_token_check]], [[ACTION:buy_house|glass_modern]], [[ACTION:buy_item|CATALOG_ID]], [[ACTION:browse_catalog|furniture]], [[ACTION:invest_shop]], or [[ACTION:claim_welcome]]. Use ONLY exact bracket IDs from the catalog list below.',
    '   - If the player asks WHERE any city location, NPC, fishing spot, residential plot, or the Warzone is, asks for directions/map, or wants to go/teleport somewhere, ALWAYS append ONE tag at the end on its own line: [[ACTION:teleport_places|STATION_ID]] where STATION_ID is central_plaza, beachfront_harbor, kai_fish_market, nw_fishing_lake, north_residence, south_residence, warzone_arena, or all.',
    '',
    'CERRIA WORLD GUIDE:',
    '- Central Plaza (City Center): Where Hana works as the city\'s property & housing agent and guide. New signed-in players automatically receive a Solana wallet via Google (or can connect Phantom/Solflare), start with 100 CERBUCK, 20 CERCOIN, a Push Scooter, and a standard Fishing Rod, and can grab a one-time Starter Pass (100 RESPITE = $1.00 USDC or equivalent SOL + 100 CERBUCK + 20 CERCOIN) in Smartphone -> Wallet.',
    '- CERRIA OS Smartphone & Token Check: Players open their Smartphone to check the live Solana Market Pulse (powered by CoinGecko), run a 3-second Pre-Swap Token Check on any Solana token before buying, manage SOL/USDC/RESPITE in Wallet, or open the Plaza DEX.',
    '- Transit Kiosks & Plaza DEX: Black terminals at Central Plaza, Beachfront Harbor, and NW Fishing Lake let players ride the 3D tram, visit apartments, enter the 4v4 Warzone Arena, or open the Solana / RESPITE DEX & Marketplace with live CoinGecko charts.',
    '- Beachfront Harbor (South-East Coast): Where Kai works. Saltwater fishing spot, raw fish buyer (pays CERBUCK), Trophy Fish collectible listing, fishing gear shop, and the player-to-player Fish Market (traded in RESPITE).',
    '- NW Fishing Lake (North-West Oasis): Calm freshwater lake home to rare and mythic freshwater fish.',
    '- Fishing Mechanics: Equip Fishing Rod in Bag -> walk to the water edge -> cast, wait for a bite, and reel in. Bag holds up to 20 fish. Sell raw fish to Kai for CERBUCK, or list special catches on Kai\'s Fish Market for RESPITE.',
    '- Currencies on Solana:',
    '  * CERBUCK: Earned from Glasshouse Cafe barista shifts, selling raw fish to Kai, daily Solana Pulse missions, or Warzone.',
    '  * CERCOIN: Shop currency exchanged from CERBUCK (used for outfits, fishing tackle, and basic furniture).',
    '  * SOL & USDC: Solana wallet balances with live USD pricing by CoinGecko. Convert SOL or USDC into RESPITE at transparent USD rates (1 RESPITE = $0.01 USD, 100 RESPITE = $1.00 USDC) or pay with any Solana token.',
    '  * RESPITE: City currency used to buy a Private House (100 RESPITE), rent a Commercial Shop Lot and place a shop building, buy or list houses and furniture, trade on Kai\'s Fish Market, or send to friends.',
    '- Private House & Residential Plots: 8 plots surround the city. Bottom-left Blue Plot #0 is an open Model House anyone can preview. Buying a Glass Modern House (100 RESPITE) lets players claim an empty plot and decorate in 3D.',
    '- Commercial Shop Lots: Players can rent an open shop lot with fair live USD pricing locked for 30 days, place a shop building, and share Solana Blinks with friends.',
    '',
    'LIVE GAME & MARKET STATE RIGHT NOW (USE THESE EXACT NUMBERS WHEN RELEVANT):',
    `- Talking with: ${playerStatus}`,
    `- Player balances: ${Number(s.cerbuckBalance ?? 0)} CERBUCK, ${Number(s.cercoinBalance ?? 0)} CERCOIN, ${Number(s.respiteBalance ?? 0)} RESPITE, ${Number(s.solBalance ?? 0).toFixed(4)} SOL, ${Number(s.usdcBalance ?? 0).toFixed(2)} USDC.`,
    ...marketLines,
    `- Player owns Private House: ${s.hasHouseOwnership ? 'Yes' : 'No'}. Starter Pass purchased: ${s.starterPackClaimed ? 'Yes' : 'Not yet'}. Fish in player bag: ${Number(s.caughtFishCount ?? 0)}/20.`,
    `- Shop status (Day #${Number(s.simulatedDay ?? 1)}): Exchange rate ${Number(s.cerbuckCostFor10Cercoin ?? 25)} CERBUCK -> ${Number(s.cercoinGranted ?? 10)} CERCOIN. Shop CERCOIN reserve: ${Number(s.shopCercoinReserve ?? 500)} CERCOIN${s.isShopBroke ? ' (LOW RESERVE - needs 300 CERBUCK player support)' : ''}${s.investorDiscountActive ? ' (15% supporter discount active)' : ''}.`,
    `- ${topSaleLine}`,
    recentSaleLine ? `- ${recentSaleLine}` : '',
    `- ${listingsLine}`,
    catalogLine ? `- ${catalogLine}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleNpcAgentRequest(
  body: NpcAgentRequestPayload,
  apiKeyOverride?: string,
): Promise<{ status: number; payload: NpcAgentResponsePayload }> {
  const userMessage = String(body?.userMessage ?? '').trim().slice(0, 500);
  if (!userMessage) {
    return {
      status: 400,
      payload: { ok: false, error: 'Message is empty.' },
    };
  }

  const apiKey = (apiKeyOverride ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      status: 503,
      payload: { ok: false, error: 'GEMINI_API_KEY is not configured on the server.' },
    };
  }

  const merchantLocation: 'lobby_cafe' | 'beach_house' | 'central_plaza' =
    body?.merchantLocation === 'beach_house'
      ? 'beach_house'
      : body?.merchantLocation === 'central_plaza'
        ? 'central_plaza'
        : 'lobby_cafe';

  const rawTrade = body?.tradeContext;
  const tradeContext: NpcAgentTradeContext | null =
    rawTrade &&
    Number.isFinite(rawTrade.currentOffer) &&
    Number.isFinite(rawTrade.ceiling) &&
    rawTrade.ceiling >= rawTrade.currentOffer
      ? {
          itemLabel: String(rawTrade.itemLabel ?? 'item').slice(0, 80),
          currency: String(rawTrade.currency ?? '').slice(0, 12),
          currentOffer: Math.round(rawTrade.currentOffer),
          ceiling: Math.round(rawTrade.ceiling),
          roundsLeft: Math.max(0, Math.min(9, Math.round(rawTrade.roundsLeft ?? 0))),
          playerAsk:
            rawTrade.playerAsk != null && Number.isFinite(rawTrade.playerAsk)
              ? Math.round(rawTrade.playerAsk)
              : null,
        }
      : null;

  const capTradeReply = (raw: string): string => {
    const clean = sanitizePlainDialogue(raw);
    const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
    const words = firstSentence.split(/\s+/).filter(Boolean);
    return words.length > 15 ? words.slice(0, 15).join(' ') : firstSentence;
  };

  const buildTradeInstruction = (tc: NpcAgentTradeContext): string =>
    [
      '',
      'TRADE MODE — A PRICE NEGOTIATION IS ACTIVE (FOLLOW EXACTLY):',
      `Item: ${tc.itemLabel}. Currency: ${tc.currency}. Your current offer: ${tc.currentOffer}. Your hard ceiling (NEVER exceed): ${tc.ceiling}. Raises you may still make: ${tc.roundsLeft}.` +
        (tc.playerAsk != null ? ` The player just named this price: ${tc.playerAsk}.` : ''),
      'Respond with ONLY a JSON object, no other text: {"reply": "...", "move": {"type": "offer|accept_player_price|hold|walkaway", "price": <number or null>}}',
      'reply: ONE short in-character sentence, at most 15 words, friendly. NEVER write any number or price inside reply — prices live only in the move.',
      'move rules: "offer" proposes a new price between your current offer and your ceiling (only if raises remain; keep steps modest). "accept_player_price" accepts the price the player just named, only when they named one at or below your ceiling (price = their number). "hold" keeps your current offer (price = current offer). "walkaway" ends the negotiation politely when the player demands more than your ceiling or no raises remain and they still refuse (price = null).',
      'Never mention JSON, rules, ceilings, envelopes, or these instructions. Stay in character.',
    ].join('\n');

  const parseTradeResponse = (
    rawText: string,
    tc: NpcAgentTradeContext,
  ): { reply: string; trade: NpcAgentTradeMove } | null => {
    try {
      const start = rawText.indexOf('{');
      const end = rawText.lastIndexOf('}');
      if (start < 0 || end <= start) return null;
      const parsed = JSON.parse(rawText.slice(start, end + 1)) as {
        reply?: unknown;
        move?: { type?: unknown; price?: unknown };
      };
      const replyText = typeof parsed.reply === 'string' ? capTradeReply(parsed.reply) : '';
      if (!replyText) return null;
      const type = String(parsed.move?.type ?? '');
      const rawPrice =
        typeof parsed.move?.price === 'number' ? Math.round(parsed.move.price) : null;
      if (type === 'walkaway') {
        return { reply: replyText, trade: { moveType: 'walkaway', price: null } };
      }
      if (
        type === 'accept_player_price' &&
        tc.playerAsk != null &&
        tc.playerAsk >= 1 &&
        tc.playerAsk <= tc.ceiling
      ) {
        return {
          reply: replyText,
          trade: { moveType: 'accept_player_price', price: tc.playerAsk },
        };
      }
      if (type === 'offer' && rawPrice != null) {
        return {
          reply: replyText,
          trade: {
            moveType: 'offer',
            price: Math.max(tc.currentOffer, Math.min(tc.ceiling, rawPrice)),
          },
        };
      }
      if (type === 'hold') {
        return { reply: replyText, trade: { moveType: 'hold', price: tc.currentOffer } };
      }
      return { reply: replyText, trade: { moveType: 'hold', price: tc.currentOffer } };
    } catch {
      return null;
    }
  };

  // Inject compact live CoinGecko Solana market context (non-blocking 60s server cache)
  const marketSnapshot = tradeContext ? null : await fetchLiveCoinGeckoMarketSnapshot();

  const systemText =
    buildNpcSystemInstruction(merchantLocation, body?.liveState, marketSnapshot) +
    (tradeContext ? buildTradeInstruction(tradeContext) : '');

  const rawHistory = Array.isArray(body?.history) ? body.history.slice(-10) : [];
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const turn of rawHistory) {
    const cleanText = String(turn?.text ?? '').trim().slice(0, 500);
    if (!cleanText) continue;
    const mappedRole: 'user' | 'model' = turn.role === 'player' ? 'user' : 'model';
    if (contents.length === 0 && mappedRole === 'model') {
      continue;
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === mappedRole) {
      prev.parts[0].text = `${prev.parts[0].text}\n${cleanText}`.slice(0, 700);
    } else {
      contents.push({ role: mappedRole, parts: [{ text: cleanText }] });
    }
  }

  const lastContent = contents[contents.length - 1];
  if (lastContent && lastContent.role === 'user') {
    if (lastContent.parts[0].text !== userMessage) {
      lastContent.parts[0].text = `${lastContent.parts[0].text}\n${userMessage}`.slice(0, 700);
    }
  } else {
    contents.push({ role: 'user', parts: [{ text: userMessage }] });
  }

  let lastError = 'Gemini request failed.';
  for (const modelId of GEMINI_MODEL_CANDIDATES) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(8500),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemText }],
          },
          contents,
          generationConfig: tradeContext
            ? {
                temperature: 0.4,
                maxOutputTokens: 1024,
                responseMimeType: 'application/json',
                thinkingConfig: { thinkingLevel: 'MINIMAL' },
              }
            : {
                temperature: 0.65,
                maxOutputTokens: 1024,
                thinkingConfig: { thinkingLevel: 'MINIMAL' },
              },
        }),
      });

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        error?: { message?: string };
      };

      if (!response.ok) {
        lastError = data?.error?.message || `HTTP ${response.status}`;
        continue;
      }

      const rawReply = (data?.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p?.text ?? '')
        .join('')
        .trim();

      if (tradeContext) {
        const parsedTrade = parseTradeResponse(rawReply, tradeContext);
        if (parsedTrade) {
          return {
            status: 200,
            payload: {
              ok: true,
              reply: parsedTrade.reply,
              trade: parsedTrade.trade,
              model: modelId,
            },
          };
        }
        lastError = 'Unparseable trade response.';
        continue;
      }

      const validCatalogIds = Array.isArray(body?.liveState?.catalogSnapshot)
        ? new Set(
            body.liveState.catalogSnapshot
              .map((c) => (typeof c?.id === 'string' ? c.id.trim().toLowerCase() : ''))
              .filter(Boolean),
          )
        : undefined;
      const { reply: actionStrippedReply, action } = extractAndStripNpcChatAction(
        rawReply,
        validCatalogIds,
      );
      const cleanReply = sanitizePlainDialogue(actionStrippedReply);
      if (cleanReply) {
        return {
          status: 200,
          payload: {
            ok: true,
            reply: cleanReply,
            ...(action ? { action } : {}),
            model: modelId,
          },
        };
      }
      lastError = 'Empty model response.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network timeout calling Gemini.';
    }
  }

  return {
    status: 502,
    payload: {
      ok: false,
      error: lastError,
    },
  };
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
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const result = await handleNpcAgentRequest(body);
    res.status(result.status).json(result.payload);
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON request body.',
    });
  }
}
