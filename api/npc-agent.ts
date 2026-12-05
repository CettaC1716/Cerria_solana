import dns from 'node:dns';

try {
  dns.setDefaultResultOrder?.('ipv4first');
} catch {
  // ignore in non-Node runtimes
}

/**
 * Vercel Serverless Function: `/api/npc-agent`
 * Interactive Multilingual In-Game AI Concierge for Hana (property & housing
 * agent and city guide, Central Plaza) and Kai (fisherman, beach keeper, and
 * Fish Market trader, Beachfront Harbor), powered by Google Gemini
 * (`gemini-3.5-flash-lite`) with strict Cerria world-only guardrails,
 * real-time economy/market grounding, and an envelope-bounded trade mode in
 * which the model proposes negotiation moves that the server clamps to the
 * merchant's pricing rules before anything reaches the player.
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
  sellerNearAccount: string;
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

export interface NpcAgentRequestPayload {
  userMessage?: string;
  merchantLocation?: 'lobby_cafe' | 'beach_house' | 'central_plaza';
  history?: NpcAgentChatTurn[];
  tradeContext?: NpcAgentTradeContext;
  liveState?: {
    citizenDisplayName?: string;
    playerNearAccount?: string;
    walletConnected?: boolean;
    cerbuckBalance?: number;
    cercoinBalance?: number;
    respiteBalance?: number;
    nearBalance?: number;
    hasHouseOwnership?: boolean;
    hanaWelcomeNearClaimed?: boolean;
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
    | 'swap_near_respite'
    | 'buy_house'
    | 'buy_catalog_item'
    | 'browse_catalog'
    | 'invest_shop'
    | 'claim_welcome'
    | 'teleport_places';
  amount?: number | null;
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
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
] as const;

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
  } else if (kind === 'swap_near_respite') {
    const num = Number(arg);
    action = {
      type: 'swap_near_respite',
      amount: Number.isFinite(num) && num > 0 ? num : null,
    };
  } else if (kind === 'buy_house') {
    // Single house style: any buy_house tag (including the retired
    // plaza_manor / japanese_pavilion args) resolves to Glass Modern.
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
    // Strip any stray action tags
    .replace(/\[\[ACTION:[^\]]*\]\]/gi, '')
    // Strip markdown bold/italic/code/header markers
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s+/gm, '')
    // Strip emoji characters so game UI stays crisp and human
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    // Replace developer protocol codes if ever mentioned
    .replace(/\bNEP-(?:141|171|245)\b/gi, '')
    .replace(/\bsub-wallet\b/gi, 'wallet')
    .replace(/\bsmart contract\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildNpcSystemInstruction(
  merchantLocation: 'lobby_cafe' | 'beach_house' | 'central_plaza',
  liveState: NpcAgentRequestPayload['liveState'],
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
  const playerStatus = s.walletConnected
    ? `Signed-in player (${cleanDisplayName ? `${cleanDisplayName}, ` : ''}Wallet: ${s.playerNearAccount || 'connected'})`
    : 'Guest player (walking freely on City Tour, not signed in yet; signing in unlocks Wallet, Exchange, Catalog purchases, Cafe shifts, Casino, Apartments, and Fish Market)';

  const topSaleLine =
    s.fishSalesStats?.topSale && s.fishSalesStats.totalSalesCount > 0
      ? `Most expensive Fish NFT sold so far: ${s.fishSalesStats.topSale.speciesName}${
          s.fishSalesStats.topSale.weightKg ? ` (${s.fishSalesStats.topSale.weightKg.toFixed(2)} kg)` : ''
        } for ${s.fishSalesStats.topSale.priceRespite} RESPITE (bought by ${s.fishSalesStats.topSale.buyerAccount}${
          s.fishSalesStats.topSale.sellerAccount ? ` from ${s.fishSalesStats.topSale.sellerAccount}` : ''
        }; total completed Fish NFT sales: ${s.fishSalesStats.totalSalesCount}).`
      : 'Completed Fish NFT sales so far: 0 (no Fish NFT has been sold yet; the all-time price record is still open).';

  const recentSaleLine =
    s.fishSalesStats?.recentSale && s.fishSalesStats.totalSalesCount > 0
      ? `Latest Fish NFT sold: ${s.fishSalesStats.recentSale.speciesName} for ${s.fishSalesStats.recentSale.priceRespite} RESPITE.`
      : '';

  const listings = Array.isArray(s.fishMarketListings) ? s.fishMarketListings.slice(0, 8) : [];
  const listingsLine =
    listings.length > 0
      ? `Active player Fish Market listings right now (${listings.length} listed): ` +
        listings
          .map(
            (l) =>
              `${l.speciesName} (${Number(l.weightKg).toFixed(2)} kg, ${l.rarity}) at ${l.priceRespite} RESPITE by ${l.sellerNearAccount}`,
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

  return [
    npcIdentity,
    '',
    'CONVERSATION GUIDELINES & CHARACTER RULES:',
    '1. OPEN CONVERSATION ON ANY TOPIC: Players can ask you anything at all—both about Cerria (world, locations, gameplay, currencies, fishing, Fish Market, houses, commercial shop lots, companions, items, Warzone) AND any real-world topic, general knowledge, everyday advice, math, science, stories, jokes, or casual conversation. Answer every question thoughtfully and warmly!',
    '2. ACCURATE WORLD FACTS & SAFE TRADING: Whenever the player asks about Cerria, base your facts and live balances/records ONLY on the World Guide and live snapshot below so nothing is invented. Always stay warm and in-character as Hana or Kai, and if a Fish Trade negotiation context is active, never invent or change trade prices outside those server bounds.',
    '3. MATCH PLAYER LANGUAGE STRICTLY: ALWAYS reply in the EXACT SAME LANGUAGE the player used in their latest message (e.g. Bahasa Indonesia -> natural casual Bahasa Indonesia, including short greetings like "hai"/"halo"/"yuk", English -> English, Japanese -> Japanese, Spanish -> Spanish, etc.). NEVER reply in English when the player writes in Bahasa Indonesia.',
    '4. CLEAN SIMPLE STYLE: Keep replies natural, friendly, and concise (1 to 2 short sentences, maximum 45 words). Plain text ONLY: NO emojis, NO markdown asterisks/bold/lists, and NO developer jargon (never say sub-wallet, master wallet, smart contract, NEP-141, NEP-171, NEP-245, Ed25519, RPC, or AI model/Gemini). Simply say wallet, catch, House, Shop, or Fish Market.',
    '5. IN-CHAT TRANSACTION & TELEPORT CARDS (ONLY WHEN NOT IN FISH TRADE NEGOTIATION):',
    '   - If the player asks to exchange CERBUCK/CERCOIN, swap NEAR/RESPITE, buy a House, buy or inspect a specific catalog item, browse shop items directly, support a low shop reserve, or buy the Starter Pack, append ONE tag at the very end of your reply on its own line using an exact format: [[ACTION:exchange_cerbuck_cercoin|100]], [[ACTION:swap_near_respite|0.25]], [[ACTION:buy_house|glass_modern]], [[ACTION:buy_item|CATALOG_ID]], [[ACTION:browse_catalog|furniture]], [[ACTION:invest_shop]], or [[ACTION:claim_welcome]]. Use ONLY exact bracket IDs from the catalog list below.',
    '   - If the player asks WHERE any city location, NPC, fishing spot, residential plot, or the Warzone is, asks for directions/map, or wants to go/teleport somewhere, ALWAYS append ONE tag at the end on its own line so interactive teleport cards appear in chat: [[ACTION:teleport_places|STATION_ID]] where STATION_ID is central_plaza, beachfront_harbor, kai_fish_market, nw_fishing_lake, north_residence, south_residence, warzone_arena, or all. Omit action tags only when chatting casually about unrelated general topics.',
    '',
    'CERRIA WORLD GUIDE:',
    '- Central Plaza (City Center): Where Hana works as the city\'s property & housing agent and guide. New signed-in players automatically start with 100 CERBUCK, 20 CERCOIN, a Push Scooter, and a standard Fishing Rod, and can optionally buy a one-time Starter Pack (1 NEAR -> 100 RESPITE + 100 CERBUCK + 20 CERCOIN) in Smartphone -> Wallet -> Exchange. Outside by the tram shelter stands the black Transit Kiosk.',
    '- Transit Kiosks & Tram: Black terminals located at Central Plaza, Beachfront Harbor, and NW Fishing Lake. Players use them to ride the 3D tram between stations, jump to their Private House, visit public player apartments, or enter the 4v4 Warzone Arena.',
    '- Beachfront Harbor (South-East Coast): Walk south-east from Central Plaza or ride the tram to Beachfront Harbor. Where Kai works. Saltwater fishing spot, raw fish buyer (pays CERBUCK), collectible fish listing, fishing gear shop, and the player-to-player Fish Market (traded in RESPITE).',
    '- NW Fishing Lake (North-West Oasis): Walk north-west from Central Plaza or ride the tram to NW Fishing Lake. Calm freshwater lake home to rare and mythic freshwater fish.',
    '- Fishing Mechanics: Open Bag -> equip Fishing Rod in the GEAR tab -> walk to the water edge at Beachfront Harbor or NW Fishing Lake -> hold to cast, wait for a bite, and keep the bar aligned during the reel minigame. Bag holds up to 20 fish. Players can sell raw fish to Kai for CERBUCK, or save special catches and list them on Kai\'s Fish Market for RESPITE. Top Mythic species: Ancient Coelacanth (up to 32 kg at Beachfront Harbor) and Astral Dragon Arowana (up to 18 kg at NW Fishing Lake).',
    '- Four Currencies:',
    '  * CERBUCK: Earned from Glasshouse Cafe barista shifts, selling raw fish to Kai, or fighting in the Warzone Arena.',
    '  * CERCOIN: Shop currency exchanged from CERBUCK in the EXCHANGE tab (used for outfits, fishing tackle, and basic furniture). If shop CERCOIN reserve runs low, players can support the shop with 300 CERBUCK to get a 45 CERCOIN bonus and 15% catalog discount.',
    '  * NEAR: Wallet balance. Swaps into RESPITE at 1 NEAR = 400 RESPITE (0.25 NEAR = 100 RESPITE, minimum 0.0025 NEAR = 1 RESPITE) in Smartphone -> Wallet -> Exchange, or used for the optional one-time 1 NEAR Starter Pack.',
    '  * RESPITE: City currency used to buy a Private House (100 RESPITE), rent a Commercial Shop Lot and place a shop building, buy or list houses and furniture on the Property Market, trade on Kai\'s Fish Market, or send directly to friends from the Wallet menu.',
    '- Private House & Residential Plots: 8 plots surround the city. Bottom-left Blue Plot #0 is an open Model House anyone can enter to preview 3D interior decorating. Buying a Private House (Glass Modern House, 100 RESPITE in Catalog) lets a player claim an empty plot at its kiosk and customize furniture, themes, floor/wall finishes, lighting, and room mood in the 3D Studio.',
    '- Commercial Shop Lots: Players can rent an open shop lot in the city, place their own shop building (Brick Rooftop Deck, Glass Corner 3-Story, or Canopy Storefront), and set a custom logo on the rooftop sign.',
    '- Glasshouse Cafe Job: Players can visit the Glasshouse Cafe in Central Plaza to start a 3-order Barista shift and earn +12 CERBUCK per served order.',
    '- Warzone Arena: 4v4 Blue vs Red tactical mode entered via any Transit Kiosk.',
    '- Controls: WASD or Arrow keys to walk, Shift to sprint, Space to jump, click NPCs or kiosks to interact, and open Bag or Wallet from the HUD.',
    '',
    'LIVE GAME STATE RIGHT NOW (USE THESE EXACT NUMBERS WHEN RELEVANT):',
    `- Talking with: ${playerStatus}`,
    `- Player balances: ${Number(s.cerbuckBalance ?? 0)} CERBUCK, ${Number(s.cercoinBalance ?? 0)} CERCOIN, ${Number(s.respiteBalance ?? 0)} RESPITE, ${Number(s.nearBalance ?? 0).toFixed(2)} NEAR.`,
    `- Player owns Private House: ${s.hasHouseOwnership ? 'Yes' : 'No'}. 1 NEAR Starter Pack purchased: ${s.hanaWelcomeNearClaimed ? 'Yes' : 'Not yet'}. Fish in player bag: ${Number(s.caughtFishCount ?? 0)}/20.`,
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

  // Trade mode: an envelope-bounded negotiation is active. The model may
  // only propose a move; the server clamps it to the pricing rules, so no
  // prompt or player message can push a price outside the envelope.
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

  const systemText =
    buildNpcSystemInstruction(merchantLocation, body?.liveState) +
    (tradeContext ? buildTradeInstruction(tradeContext) : '');

  const rawHistory = Array.isArray(body?.history) ? body.history.slice(-10) : [];
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const turn of rawHistory) {
    const cleanText = String(turn?.text ?? '').trim().slice(0, 500);
    if (!cleanText) continue;
    const mappedRole: 'user' | 'model' = turn.role === 'player' ? 'user' : 'model';
    if (contents.length === 0 && mappedRole === 'model') {
      // Gemini multi-turn contents performs best starting with 'user', so wrap initial NPC greeting as context only if needed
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
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8500),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemText }],
          },
          contents,
          generationConfig: tradeContext
            ? {
                temperature: 0.4,
                maxOutputTokens: 320,
                responseMimeType: 'application/json',
              }
            : {
                temperature: 0.65,
                maxOutputTokens: 320,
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
        validCatalogIds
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

const NPC_AGENT_ALLOWED_ORIGINS = [
  'https://cettac1716.github.io',
  'https://buddies-rouge.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

export default async function handler(req: any, res: any): Promise<void> {
  const requestOrigin = String(req.headers?.origin || '');
  if (NPC_AGENT_ALLOWED_ORIGINS.includes(requestOrigin)) {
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
