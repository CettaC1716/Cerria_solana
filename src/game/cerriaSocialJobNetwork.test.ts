import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyNpcClosenessStore,
  recordNpcConversation,
} from './npcClosenessEngine';
import {
  applySocialJobPayoutScaling,
  buildSocialJobNetworkSummary,
  evaluateJobSocialAccess,
  pickOrganicNpcJobOfferCall,
} from './cerriaSocialJobNetwork';

test('fresh player has 2 public Kiosk jobs open (Cafe Glasshouse & Eco Cleanup) and receives zero organic NPC calls', () => {
  const empty = createEmptyNpcClosenessStore();

  const cafe = evaluateJobSocialAccess(empty, 'cafe_glasshouse');
  assert.equal(cafe.isPublicJob, true);
  assert.equal(cafe.isUnlocked, true);

  const eco = evaluateJobSocialAccess(empty, 'eco_cleanup');
  assert.equal(eco.isPublicJob, true);
  assert.equal(eco.isUnlocked, true);
  assert.equal(eco.contractTier, 'public');

  const kaiHarbor = evaluateJobSocialAccess(empty, 'harbor_seafood_supply');
  assert.equal(kaiHarbor.isUnlocked, false);
  assert.equal(kaiHarbor.hasMetEmployer, false);
  assert.ok(kaiHarbor.lockHintText && kaiHarbor.lockHintText.includes('Kai'));

  const nadiaBoutique = evaluateJobSocialAccess(empty, 'boutique_inventory_runner');
  assert.equal(nadiaBoutique.isUnlocked, false);

  const organic = pickOrganicNpcJobOfferCall(empty, 1_700_000_000_000);
  assert.equal(organic, null);

  const summary = buildSocialJobNetworkSummary(empty);
  assert.equal(summary.unlockedJobCount, 0);
  assert.equal(summary.metNpcIds.length, 0);
  assert.equal(summary.contacts.length, 8);
});

test('meeting an NPC unlocks their signature field job and enables organic calls exclusively from met NPCs', () => {
  let store = createEmptyNpcClosenessStore();
  store = recordNpcConversation(store, 'bima', { closenessDelta: 6, nowMs: 1_700_000_000_000 }).store;

  const scooter = evaluateJobSocialAccess(store, 'scooter_redistribution');
  assert.equal(scooter.isUnlocked, true);
  assert.equal(scooter.contractTier, 'starter');
  assert.equal(scooter.payoutMultiplier, 1.0);

  // Unmet private NPC jobs remain strictly locked (Kai owns harbor_seafood_supply, Kenji owns park_botanist)
  const kaiHarbor = evaluateJobSocialAccess(store, 'harbor_seafood_supply');
  assert.equal(kaiHarbor.isUnlocked, false);
  assert.equal(kaiHarbor.hasMetEmployer, false);

  const kenjiBotanistLocked = evaluateJobSocialAccess(store, 'park_botanist');
  assert.equal(kenjiBotanistLocked.isUnlocked, false);

  // Organic call can ONLY come from Bima (scooter_redistribution) — unmet Raka does NOT call
  const call = pickOrganicNpcJobOfferCall(store, 1_700_000_010_000, [], 42);
  assert.ok(call !== null);
  assert.equal(call.callerNpcId, 'bima');
  assert.equal(call.jobKind, 'scooter_redistribution');

  // Meeting Kenji unlocks Park Botanist
  store = recordNpcConversation(store, 'kenji', { closenessDelta: 6, nowMs: 1_700_000_020_000 }).store;
  const kenjiBotanist = evaluateJobSocialAccess(store, 'park_botanist');
  assert.equal(kenjiBotanist.isUnlocked, true);
  assert.equal(kenjiBotanist.contractTier, 'starter');
});

test('deepening closeness scales payouts up to VIP contracts (2x for high-tier merchants) and speeds up organic calls', () => {
  let store = createEmptyNpcClosenessStore();
  // Raise Kenji to regular tier (score >= 22)
  store.records.kenji = {
    ...store.records.kenji,
    score: 28,
    peakScore: 28,
    totalConversations: 4,
    lastInteractionAtMs: 1_700_000_000_000,
  };
  // Raise Nadia (high-tier merchant) to VIP tier (score >= 55)
  store.records.nadia = {
    ...store.records.nadia,
    score: 64,
    peakScore: 64,
    totalConversations: 10,
    lastInteractionAtMs: 1_700_000_000_000,
  };

  const botanist = evaluateJobSocialAccess(store, 'park_botanist');
  assert.equal(botanist.isUnlocked, true);
  assert.equal(botanist.contractTier, 'regular');
  assert.equal(botanist.payoutMultiplier, 1.3);

  const nadiaStatus = evaluateJobSocialAccess(store, 'boutique_inventory_runner');
  assert.equal(nadiaStatus.isUnlocked, true);
  assert.equal(nadiaStatus.contractTier, 'vip');
  assert.equal(nadiaStatus.payoutMultiplier, 2.0);

  const scaledPayout = applySocialJobPayoutScaling(store, 'boutique_inventory_runner', 150);
  assert.equal(scaledPayout.totalCerbucks, 300);
  assert.equal(scaledPayout.tierBonusCerbucks, 150);

  // More met NPCs shortens the organic call cooldown
  const smallNet = buildSocialJobNetworkSummary(store);
  store.records.kai = { ...store.records.kai, score: 15, lastInteractionAtMs: 1_700_000_000_000 };
  store.records.raka = { ...store.records.raka, score: 15, lastInteractionAtMs: 1_700_000_000_000 };
  store.records.mira = { ...store.records.mira, score: 15, lastInteractionAtMs: 1_700_000_000_000 };
  const largerNet = buildSocialJobNetworkSummary(store);
  assert.ok(largerNet.organicCallCooldownMs < smallNet.organicCallCooldownMs);
});
