import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNpcChatSystemInstruction,
  clampNpcChatClosenessDelta,
  handleNpcChatRequest,
  NPC_CHAT_CLOSENESS_DELTA_MAX,
  NPC_CHAT_CLOSENESS_DELTA_MIN,
  parseNpcChatModelJson,
} from '../../api/npc-chat';
import { NAMED_NPC_IDS } from './npcClosenessEngine';
import {
  getNpcPersona,
  isNpcEmotionTag,
  normalizeNpcEmotionTag,
  NPC_EMOTION_TAGS,
} from './npcPersonaRegistry';
import { ensureAllNpcPersonasRegistered } from './personas/index';
import {
  buildNaturalApproachedGreeting,
  computeNpcLiveMood,
  requestNpcSensoryReaction,
  sendNpcChatMessage,
} from './npcTextChat';

test('all 7 named NPC stub personas register cleanly and export valid emotion tags', () => {
  ensureAllNpcPersonasRegistered();
  assert.equal(NPC_EMOTION_TAGS.length, 9);
  for (const tag of NPC_EMOTION_TAGS) {
    assert.equal(isNpcEmotionTag(tag), true);
  }
  assert.equal(normalizeNpcEmotionTag('HAPPY'), 'happy');
  assert.equal(normalizeNpcEmotionTag('nonexistent_mood'), 'neutral');

  for (const npcId of NAMED_NPC_IDS) {
    const pack = getNpcPersona(npcId);
    assert.ok(pack, `Expected persona pack for ${npcId}`);
    assert.equal(pack.npcId, npcId);
    assert.ok(pack.personaPrompt && pack.personaPrompt.length > 0);
    assert.ok(pack.flirtProfile, `Expected flirtProfile for ${npcId}`);
    assert.ok(pack.giftPreferences, `Expected giftPreferences for ${npcId}`);
  }
});

test('api/npc-chat accepts Raka as a named NPC and rejects unknown ambient NPC ids with HTTP 400', async () => {
  const rakaRes = await handleNpcChatRequest(
    { npcId: 'city_plaza_raka', message: 'Halo Raka, aman di Beach Club?' },
    { apiKeyOverride: '' },
  );
  assert.equal(rakaRes.status, 200);
  assert.equal(rakaRes.payload.ok, true);
  assert.equal(rakaRes.payload.npcId, 'raka');

  const ambientRes = await handleNpcChatRequest(
    { npcId: 'ambient_visitor_01', message: 'Hello stranger!' },
    { apiKeyOverride: '' },
  );
  assert.equal(ambientRes.status, 400);
  assert.equal(ambientRes.payload.ok, false);

  const unknownRes = await handleNpcChatRequest(
    { npcId: 'random_passerby', message: 'Hi!' },
    { apiKeyOverride: '' },
  );
  assert.equal(unknownRes.status, 400);
  assert.equal(unknownRes.payload.ok, false);

  const emptyMsgRes = await handleNpcChatRequest(
    { npcId: 'hana', message: '   ' },
    { apiKeyOverride: '' },
  );
  assert.equal(emptyMsgRes.status, 400);
  assert.equal(emptyMsgRes.payload.ok, false);
});

test('api/npc-chat returns graceful fallback when GEMINI_API_KEY is absent for all 7 named NPCs', async () => {
  for (const npcId of NAMED_NPC_IDS) {
    const res = await handleNpcChatRequest(
      {
        npcId,
        message: 'Hey, how is your day going?',
        closenessBand: 'friendly',
        canLongConversation: false,
      },
      { apiKeyOverride: '' },
    );
    assert.equal(res.status, 200);
    assert.equal(res.payload.ok, true);
    assert.equal(res.payload.npcId, npcId);
    assert.equal(res.payload.fallback, true);
    assert.ok(res.payload.reply && res.payload.reply.length > 0);
    assert.equal(isNpcEmotionTag(res.payload.emotion), true);
    assert.ok(
      typeof res.payload.closenessDelta === 'number' &&
        res.payload.closenessDelta >= NPC_CHAT_CLOSENESS_DELTA_MIN &&
        res.payload.closenessDelta <= NPC_CHAT_CLOSENESS_DELTA_MAX,
    );
  }
});

test('api/npc-chat parses Gemini JSON, clamps closenessDelta, and validates emotion tag', async () => {
  assert.equal(clampNpcChatClosenessDelta(99), NPC_CHAT_CLOSENESS_DELTA_MAX);
  assert.equal(clampNpcChatClosenessDelta(-50), NPC_CHAT_CLOSENESS_DELTA_MIN);
  assert.equal(clampNpcChatClosenessDelta('not-a-number'), 0);

  const parsedFenced = parseNpcChatModelJson(
    '```json\n{"reply": "That sounds great! [[ACTION:buy_house]]", "emotion": "laugh", "closenessDelta": 15}\n```',
  );
  assert.ok(parsedFenced);
  assert.equal(parsedFenced.reply, 'That sounds great!');
  assert.equal(parsedFenced.emotion, 'laugh');
  assert.equal(parsedFenced.closenessDelta, 6);

  const parsedBadEmotion = parseNpcChatModelJson(
    '{"reply": "Hmm, interesting.", "emotion": "flying_laser", "closenessDelta": -99}',
  );
  assert.ok(parsedBadEmotion);
  assert.equal(parsedBadEmotion.emotion, 'neutral');
  assert.equal(parsedBadEmotion.closenessDelta, -3);

  const mockFetch: typeof fetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: 'Nice seeing you by the plaza today!',
                    emotion: 'shy',
                    closenessDelta: 4,
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as Response) as typeof fetch;

  const res = await handleNpcChatRequest(
    {
      npcId: 'citizen_mira',
      message: 'Love your latest sketches!',
      closenessBand: 'close',
      canLongConversation: true,
      playerName: 'Alex',
    },
    { apiKeyOverride: 'test-key-only', fetchImpl: mockFetch },
  );

  assert.equal(res.status, 200);
  assert.equal(res.payload.ok, true);
  assert.equal(res.payload.npcId, 'mira');
  assert.equal(res.payload.reply, 'Nice seeing you by the plaza today!');
  assert.equal(res.payload.emotion, 'shy');
  assert.equal(res.payload.closenessDelta, 4);
  assert.equal(res.payload.fallback, undefined);
});

test('server system instruction enforces persona rules, flirt profile, and anti-trade/anti-movement guardrails', () => {
  ensureAllNpcPersonasRegistered();
  const hana = getNpcPersona('hana');
  assert.ok(hana);

  const prompt = buildNpcChatSystemInstruction(hana, {
    closenessBand: 'acquaintance',
    canLongConversation: true,
    playerName: 'Sam',
  });

  assert.match(prompt, /Hana/);
  assert.match(prompt, /NEVER execute, confirm, or negotiate trades/i);
  assert.match(prompt, /NEVER invent or issue NPC movement commands/i);
  assert.match(prompt, /NEVER mention closeness scores/i);
  assert.match(prompt, /Sam/);
});

test('client sendNpcChatMessage rejects unknown ambient NPC cleanly', async () => {
  const ambient = await sendNpcChatMessage({
    npcId: 'ambient_visitor_01',
    message: 'Hello!',
    closenessBand: 'stranger',
    canLongConversation: false,
  });
  assert.equal(ambient.ok, false);
  assert.equal(ambient.npcId, null);
});

test('computeNpcLiveMood & buildNaturalApproachedGreeting react naturally to mood without off-topic scenery monologues', () => {
  const situation = {
    placeLabel: 'West Plaza',
    activity: 'standing_in_territory' as const,
    timePhase: 'day' as const,
    weather: 'clear',
    lastSharedEvent: null,
  };

  const guardedMood = computeNpcLiveMood({
    npcId: 'mira',
    closenessBand: 'acquaintance',
    situation,
    lastEmotion: 'annoyed',
  });
  assert.equal(guardedMood.moodTag, 'guarded');
  assert.equal(guardedMood.emotion, 'annoyed');

  const cozyRainMood = computeNpcLiveMood({
    npcId: 'mira',
    closenessBand: 'friendly',
    situation: { ...situation, weather: 'rainy' },
  });
  assert.equal(cozyRainMood.moodTag, 'cozy');

  const greeting = buildNaturalApproachedGreeting({
    npcId: 'mira',
    closenessBand: 'friendly',
    situation,
    nowMs: 1_700_000_000_000,
  });
  assert.ok(greeting.reply.length > 0 && greeting.reply.length < 90);
  assert.doesNotMatch(greeting.reply, /evening lights|Beach Club deck/i);
  assert.match(greeting.reply, /hey|hi|what's|how's|how've|up/i);

  const idGreeting = buildNaturalApproachedGreeting({
    npcId: 'mira',
    closenessBand: 'friendly',
    situation,
    preferIndonesian: true,
    nowMs: 1_700_000_000_000,
  });
  assert.match(idGreeting.reply, /hai|halo|apa|kabar|gimana/i);
});

test('server handleNpcChatRequest handles greeting_opener, gift_reaction, and pair_pose_reaction with live mood injection and closenessDelta = 0', async () => {
  let capturedSystemPrompt = '';
  const mockFetch = (async (_url: unknown, init?: RequestInit) => {
    const parsedBody = JSON.parse(String(init?.body || '{}')) as {
      systemInstruction?: { parts?: Array<{ text?: string }> };
    };
    capturedSystemPrompt = parsedBody.systemInstruction?.parts?.[0]?.text ?? '';
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: 'Wah, Iced Latte! Pas banget lagi butuh penyegar hari ini, makasih ya!',
                    emotion: 'happy',
                    closenessDelta: 5,
                    worldAction: 'start_walk',
                  }),
                },
              ],
            },
          },
        ],
      }),
    } as Response;
  }) as unknown as typeof fetch;

  const giftRes = await handleNpcChatRequest(
    {
      npcId: 'mira',
      mode: 'gift_reaction',
      closenessBand: 'friendly',
      canLongConversation: true,
      history: [{ role: 'player', text: 'hai mira, lagi santai ya?' }],
      situation: {
        placeLabel: 'West Plaza',
        activity: 'standing_in_territory',
        timePhase: 'day',
        weather: 'clear',
        moodTag: 'playful',
        moodLabel: 'cheerful and playfully upbeat',
        moodCue: 'in a bright, teasing mood',
      },
      eventContext: {
        kind: 'gift',
        itemName: 'Botanical Iced Latte',
        accepted: true,
      },
    },
    { apiKeyOverride: 'test-key-only', fetchImpl: mockFetch },
  );

  assert.equal(giftRes.status, 200);
  assert.equal(giftRes.payload.ok, true);
  assert.equal(giftRes.payload.closenessDelta, 0);
  assert.equal(giftRes.payload.worldAction, 'none');
  assert.equal(giftRes.payload.emotion, 'happy');
  assert.match(capturedSystemPrompt, /Current mood right now: cheerful and playfully upbeat/i);
  assert.match(capturedSystemPrompt, /LIVE MOOD GIFT REACTION MODE/i);
  assert.match(capturedSystemPrompt, /Botanical Iced Latte/);

  // Pair pose offline fallback (no API key) stays mood-aware and never leaks scores/tiers
  const poseFallback = await handleNpcChatRequest(
    {
      npcId: 'mira',
      mode: 'pair_pose_reaction',
      closenessBand: 'stranger',
      canLongConversation: false,
      situation: {
        placeLabel: 'West Plaza',
        activity: 'standing_in_territory',
        timePhase: 'day',
        weather: 'clear',
        moodTag: 'shy',
        moodLabel: 'warmly bashful',
      },
      eventContext: {
        kind: 'pair_pose',
        accepted: false,
        category: 'pair pose',
      },
    },
    { apiKeyOverride: '' },
  );
  assert.equal(poseFallback.status, 200);
  assert.equal(poseFallback.payload.ok, true);
  assert.equal(poseFallback.payload.closenessDelta, 0);
  assert.equal(poseFallback.payload.emotion, 'shy');
  assert.doesNotMatch(poseFallback.payload.reply ?? '', /closeness|score|point|tier|level/i);

  // Client helper requestNpcSensoryReaction gracefully uses mood-aware local fallback on network failure
  const offlineClient = await requestNpcSensoryReaction({
    npcId: 'mira',
    mode: 'gift_reaction',
    eventContext: { kind: 'gift', itemName: 'Matcha Cake', accepted: true },
    closenessBand: 'friendly',
    canLongConversation: true,
    preferIndonesian: true,
    situation: {
      placeLabel: 'West Plaza',
      activity: 'standing_in_territory',
      timePhase: 'day',
      weather: 'clear',
      lastSharedEvent: null,
      lastEmotion: 'shy',
    },
    fetchImpl: (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch,
  });
  assert.equal(offlineClient.ok, true);
  assert.equal(offlineClient.fallback, true);
  assert.equal(offlineClient.emotion, 'shy');
  assert.match(offlineClient.reply, /Matcha Cake/);
});

test('Kai 3-scenario first-meeting greetings stay accurate to night time and never mention sun at night', async () => {
  // Scenario A: first meet with empty bucket at night
  const scenarioALocal = buildNaturalApproachedGreeting({
    npcId: 'kai',
    closenessBand: 'stranger',
    kaiMeetingStage: 'first_meet_no_fish',
    situation: {
      placeLabel: 'Beachfront Harbor',
      activity: 'standing_in_territory',
      timePhase: 'night',
      weather: 'clear',
      lastSharedEvent: null,
      moodTag: 'relaxed',
      moodLabel: 'easygoing and relaxed',
    },
  });
  assert.match(scenarioALocal.reply, /Kai/i);
  assert.match(scenarioALocal.reply, /Harbor|Fish Market/i);
  assert.match(scenarioALocal.reply, /evening|tonight/i);
  assert.doesNotMatch(scenarioALocal.reply, /\bsun\b|sunshine|sunny/i);

  // Scenario B: first meet with fish already caught at night
  const scenarioBLocal = buildNaturalApproachedGreeting({
    npcId: 'kai',
    closenessBand: 'stranger',
    kaiMeetingStage: 'first_meet_with_fish',
    situation: {
      placeLabel: 'Beachfront Harbor',
      activity: 'standing_in_territory',
      timePhase: 'night',
      weather: 'clear',
      lastSharedEvent: null,
      moodTag: 'relaxed',
      moodLabel: 'easygoing and relaxed',
    },
  });
  assert.match(scenarioBLocal.reply, /Kai/i);
  assert.match(scenarioBLocal.reply, /catch|haggle|gear|catalog/i);
  assert.doesNotMatch(scenarioBLocal.reply, /\bsun\b|sunshine|sunny/i);

  // Server offline fallback also honors first_meet_no_fish at night
  const serverFallbackA = await handleNpcChatRequest(
    {
      npcId: 'kai',
      mode: 'greeting_opener',
      closenessBand: 'stranger',
      canLongConversation: false,
      situation: {
        placeLabel: 'Beachfront Harbor',
        activity: 'standing_in_territory',
        timePhase: 'night',
        weather: 'clear',
      },
      eventContext: {
        kind: 'greeting',
        kaiMeetingStage: 'first_meet_no_fish',
        sellableFishCount: 0,
      },
    },
    { apiKeyOverride: '' },
  );
  assert.equal(serverFallbackA.status, 200);
  assert.equal(serverFallbackA.payload.ok, true);
  assert.match(serverFallbackA.payload.reply ?? '', /Kai/i);
  assert.match(serverFallbackA.payload.reply ?? '', /tonight/i);
  assert.doesNotMatch(serverFallbackA.payload.reply ?? '', /\bsun\b|sunshine|sunny/i);
});

test('Kai open_kai_catalog and open_kai_haggle worldActions are enforced cleanly by capabilities and npcId', async () => {
  const makeMockFetch = (worldAction: string, reply: string) =>
    (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply,
                      emotion: 'happy',
                      closenessDelta: 1,
                      worldAction,
                      worldDestination: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }) as unknown as Response) as typeof fetch;

  // Kai can open fishing gear catalog anytime
  const catalogRes = await handleNpcChatRequest(
    {
      npcId: 'kai',
      message: 'Boleh lihat katalog pancingannya?',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true, kaiSellableFishCount: 0 },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_kai_catalog', 'Siap, nih aku bukain katalog gear mancing di Harbor ya!'),
    },
  );
  assert.equal(catalogRes.status, 200);
  assert.equal(catalogRes.payload.worldAction, 'open_kai_catalog');

  // Kai open_kai_haggle is BLOCKED when bucket has 0 sellable fish
  const haggleEmptyRes = await handleNpcChatRequest(
    {
      npcId: 'kai',
      message: 'Mau jual ikan nih',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true, kaiSellableFishCount: 0 },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_kai_haggle', 'Yuk kita tawar tangkapanmu!'),
    },
  );
  assert.equal(haggleEmptyRes.status, 200);
  assert.equal(haggleEmptyRes.payload.worldAction, 'none');

  // Kai open_kai_haggle is ALLOWED when bucket has >= 1 sellable fish
  const haggleReadyRes = await handleNpcChatRequest(
    {
      npcId: 'kai',
      message: 'Aku punya ikan segar, mau jual dong',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true, kaiSellableFishCount: 2 },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_kai_haggle', 'Mantap, tunjukin tangkapanmu biar kita tawar harganya!'),
    },
  );
  assert.equal(haggleReadyRes.status, 200);
  assert.equal(haggleReadyRes.payload.worldAction, 'open_kai_haggle');

  // Non-Kai NPCs (e.g. Mira) can NEVER emit open_kai_catalog
  const miraBlocked = await handleNpcChatRequest(
    {
      npcId: 'mira',
      message: 'Show fishing gear',
      closenessBand: 'friendly',
      canLongConversation: true,
      capabilities: { inPerson: true, kaiSellableFishCount: 3 },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_kai_catalog', 'Try asking Kai at the Harbor!'),
    },
  );
  assert.equal(miraBlocked.status, 200);
  assert.equal(miraBlocked.payload.worldAction, 'none');
});

test('Nadia & Hana catalog worldActions are gated to their respective NPCs', async () => {
  const makeMockFetch = (worldAction: string, reply: string) =>
    (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply,
                      emotion: 'happy',
                      closenessDelta: 1,
                      worldAction,
                      worldDestination: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }) as unknown as Response) as typeof fetch;

  const nadiaOk = await handleNpcChatRequest(
    {
      npcId: 'nadia',
      message: 'Boleh lihat katalog Central Plaza?',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_central_plaza_catalog', 'Boleh banget, aku bukain katalog Central Plaza ya!'),
    },
  );
  assert.equal(nadiaOk.status, 200);
  assert.equal(nadiaOk.payload.worldAction, 'open_central_plaza_catalog');

  const hanaOk = await handleNpcChatRequest(
    {
      npcId: 'hana',
      message: 'Lihat katalog West Plaza dong',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_west_plaza_catalog', 'Siap, ini katalog West Plaza buat kamu!'),
    },
  );
  assert.equal(hanaOk.status, 200);
  assert.equal(hanaOk.payload.worldAction, 'open_west_plaza_catalog');

  const kaiCrossBlocked = await handleNpcChatRequest(
    {
      npcId: 'kai',
      message: 'Open central plaza catalog',
      closenessBand: 'stranger',
      canLongConversation: false,
      capabilities: { inPerson: true, isMerchantOnDuty: true },
    },
    {
      apiKeyOverride: 'test-key',
      fetchImpl: makeMockFetch('open_central_plaza_catalog', 'Check with Nadia at Central Plaza!'),
    },
  );
  assert.equal(kaiCrossBlocked.status, 200);
  assert.equal(kaiCrossBlocked.payload.worldAction, 'none');
});

test('Tari 3-stage shift scenarios and first-meet introductions for Nadia, Raka, Bima, Kenji, and Mira stay accurate at night', async () => {
  const baseNight = {
    placeLabel: 'Central Plaza',
    activity: 'standing_in_territory' as const,
    timePhase: 'night' as const,
    weather: 'clear',
    lastSharedEvent: null,
    moodTag: 'relaxed' as const,
    moodLabel: 'calm and welcoming',
  };

  const tariBeforeInCafe = buildNaturalApproachedGreeting({
    npcId: 'tari',
    closenessBand: 'stranger',
    tariShiftStage: 'before_shift_in_cafe',
    situation: { ...baseNight, placeLabel: 'Glasshouse Cafe' },
  });
  assert.match(tariBeforeInCafe.reply, /Tari/i);
  assert.match(tariBeforeInCafe.reply, /shift|coffee/i);
  assert.doesNotMatch(tariBeforeInCafe.reply, /\bsun\b|sunshine|sunny/i);

  const tariJustFinished = buildNaturalApproachedGreeting({
    npcId: 'tari',
    closenessBand: 'acquaintance',
    tariShiftStage: 'just_finished_shift',
    situation: { ...baseNight, placeLabel: 'Glasshouse Cafe' },
  });
  assert.match(tariJustFinished.reply, /shift/i);
  assert.match(tariJustFinished.reply, /thank|buddy|buddies/i);

  const nadiaFirst = buildNaturalApproachedGreeting({
    npcId: 'nadia',
    closenessBand: 'stranger',
    npcFirstMeet: true,
    situation: baseNight,
  });
  assert.match(nadiaFirst.reply, /Nadia/i);
  assert.match(nadiaFirst.reply, /Central Plaza|Red Studio/i);

  const rakaEcoBefore = buildNaturalApproachedGreeting({
    npcId: 'raka',
    closenessBand: 'stranger',
    npcFirstMeet: true,
    rakaEcoCleanedBefore: true,
    situation: { ...baseNight, placeLabel: 'Beach Club' },
  });
  assert.match(rakaEcoBefore.reply, /Raka/i);
  assert.match(rakaEcoBefore.reply, /clean|shoreline/i);

  for (const [npcId, expectedPattern] of [
    ['bima', /Bima.*scooter/i],
    ['kenji', /Kenji.*park|garden/i],
    ['mira', /Mira.*Beach Club|dance/i],
  ] as const) {
    const first = buildNaturalApproachedGreeting({
      npcId,
      closenessBand: 'stranger',
      npcFirstMeet: true,
      situation: baseNight,
    });
    assert.match(first.reply, expectedPattern);
    assert.doesNotMatch(first.reply, /\bsun\b|sunshine|sunny/i);
  }
});



