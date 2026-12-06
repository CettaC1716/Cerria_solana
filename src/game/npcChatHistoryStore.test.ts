import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_NPC_CHAT_HISTORY_TURNS,
  NPC_CHAT_HISTORY_STORAGE_PREFIX,
  NPC_CHAT_IN_GAME_DAY_CYCLE_MS,
  appendNpcChatTurns,
  clearNpcChatTranscript,
  getNpcChatHistoryStorageKey,
  isNpcChatTranscriptExpired,
  loadFreshNpcChatTranscript,
  loadNpcChatHistoryStore,
  loadNpcChatTranscript,
  splitTranscriptForDialogueUi,
} from './npcChatHistoryStore';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('npcChatHistoryStore round-trips per-NPC transcripts, normalizes aliases, and uses bb_npc_chat_ prefix', () => {
  const storage = createMemoryStorage();
  const key = getNpcChatHistoryStorageKey('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru');
  assert.ok(key.startsWith(NPC_CHAT_HISTORY_STORAGE_PREFIX));

  appendNpcChatTurns(
    'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    'npc_hana',
    [
      { id: 'p1', role: 'player', text: 'Hi Hana, how is West Plaza today?', timestampMs: 1000 },
      { id: 'n1', role: 'npc', text: 'Lovely and sunny! Coffee is fresh.', timestampMs: 2000 },
    ],
    storage,
  );
  appendNpcChatTurns(
    'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    'city_plaza_nadia',
    [
      {
        id: 'p2',
        role: 'player',
        text: 'Sent a gift: Espresso',
        timestampMs: 3000,
        visual: { kind: 'gift_box', itemName: 'Espresso' },
      },
      { id: 'n2', role: 'npc', text: 'Now that is taste.', timestampMs: 4000 },
    ],
    storage,
  );

  // Alias lookup ('hana' === 'npc_hana', 'nadia' === 'city_plaza_nadia')
  const hanaTurns = loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'hana', storage);
  assert.equal(hanaTurns.length, 2);
  assert.equal(hanaTurns[0].text, 'Hi Hana, how is West Plaza today?');
  assert.equal(hanaTurns[1].text, 'Lovely and sunny! Coffee is fresh.');

  const nadiaTurns = loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'nadia', storage);
  assert.equal(nadiaTurns.length, 2);
  assert.deepEqual(nadiaTurns[0].visual, { kind: 'gift_box', itemName: 'Espresso' });

  // Isolated per account
  assert.equal(loadNpcChatTranscript('DUGqKqDb51pcUaP93tBGtdRybsWpu1sWDhzrp5gr6gwz', 'hana', storage).length, 0);

  // Clearing one NPC leaves other NPCs intact
  clearNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'hana', storage);
  assert.equal(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'hana', storage).length, 0);
  assert.equal(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'nadia', storage).length, 2);

  // Split helper separates prior history from final NPC message cleanly
  const split = splitTranscriptForDialogueUi(nadiaTurns);
  assert.equal(split.history.length, 1);
  assert.equal(split.latestNpcText, 'Now that is taste.');
});

test('npcChatHistoryStore enforces strict 40-turn cap per NPC keeping newest turns', () => {
  const storage = createMemoryStorage();
  assert.equal(MAX_NPC_CHAT_HISTORY_TURNS, 40);

  for (let i = 1; i <= 55; i++) {
    appendNpcChatTurns(
      'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
      'mira',
      [{ id: `t_${i}`, role: i % 2 === 1 ? 'player' : 'npc', text: `Turn #${i}`, timestampMs: i * 100 }],
      storage,
    );
  }

  const saved = loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'citizen_mira', storage);
  assert.equal(saved.length, 40);
  assert.equal(saved[0].text, 'Turn #16');
  assert.equal(saved[39].text, 'Turn #55');
});

test('npcChatHistoryStore recovers cleanly from missing, corrupt, or throwing storage without crashing', () => {
  const storage = createMemoryStorage();
  const key = getNpcChatHistoryStorageKey('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru');

  // Invalid JSON
  storage.setItem(key, '{not valid json');
  assert.deepEqual(loadNpcChatHistoryStore('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', storage), {});
  assert.deepEqual(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'hana', storage), []);

  // Non-object JSON
  storage.setItem(key, '["unexpected"]');
  assert.deepEqual(loadNpcChatHistoryStore('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', storage), {});

  // Partially malformed entries inside an NPC array
  storage.setItem(
    key,
    JSON.stringify({
      kai: [
        null,
        { role: 'invalid', text: 'bad role' },
        { role: 'player', text: '   ' },
        { id: 'ok1', role: 'player', text: 'Catch anything today?', timestampMs: 1234 },
      ],
      broken_npc: 'not-an-array',
    }),
  );
  const recovered = loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'kai', storage);
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].text, 'Catch anything today?');

  // Throwing Storage implementation
  const brokenStorage = {
    getItem() {
      throw new Error('SecurityError: storage blocked');
    },
  };
  assert.deepEqual(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'hana', brokenStorage), []);
});

test('npcChatHistoryStore auto-clears transcript after 1 full in-game day cycle (480s) of inactivity while preserving fresh chats and other NPCs', () => {
  const storage = createMemoryStorage();
  assert.equal(NPC_CHAT_IN_GAME_DAY_CYCLE_MS, 480_000);

  const baseNow = 1_700_000_000_000;
  appendNpcChatTurns(
    'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    'mira',
    [
      { id: 'p1', role: 'player', text: 'hai mira', timestampMs: baseNow - 600_000 },
      { id: 'n1', role: 'npc', text: 'Hai! Lagi santai nih.', timestampMs: baseNow - 500_000 },
    ],
    storage,
  );
  appendNpcChatTurns(
    'FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru',
    'tari',
    [
      { id: 'p2', role: 'player', text: 'pesen latte dong', timestampMs: baseNow - 120_000 },
      { id: 'n2', role: 'npc', text: 'Siap, sebentar ya!', timestampMs: baseNow - 100_000 },
    ],
    storage,
  );

  // Mira's last turn is 500s old (>= 480s = 1 full in-game day cycle) -> expired & auto-cleared
  assert.equal(
    isNpcChatTranscriptExpired(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'mira', storage), baseNow),
    true,
  );
  const miraFresh = loadFreshNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'mira', {
    nowMs: baseNow,
    storage,
  });
  assert.equal(miraFresh.wasAutoCleared, true);
  assert.equal(miraFresh.turns.length, 0);
  // Confirm persisted storage for Mira was also cleared
  assert.equal(loadNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'mira', storage).length, 0);

  // Tari's last turn is 100s old (< 480s) -> preserved intact
  const tariFresh = loadFreshNpcChatTranscript('FjTwb92GSFnikFHogRtU22tnbvHoJo1XdrrT9gX1Auru', 'tari', {
    nowMs: baseNow,
    storage,
  });
  assert.equal(tariFresh.wasAutoCleared, false);
  assert.equal(tariFresh.turns.length, 2);
  assert.equal(tariFresh.turns[1].text, 'Siap, sebentar ya!');
});

