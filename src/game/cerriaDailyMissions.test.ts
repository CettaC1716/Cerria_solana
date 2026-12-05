import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CITY_MILESTONE_MISSIONS,
  DAILY_ALL_CLEAR_BONUS,
  DAILY_MISSIONS_CATALOG,
  REPEATABLE_DAILY_MISSIONS,
  claimAllReadyMissions,
  claimDailyAllClearBonus,
  claimDailyMissionReward,
  createInitialDailyMissionsState,
  ensureDailyMissionsCurrentDay,
  getDailyMissionsStorageKey,
  getLocalDailyDateKey,
  recordDailyMissionProgress,
  sanitizeDailyMissionsState,
  summarizeDailyMissions,
} from './cerriaDailyMissions';

test('getLocalDailyDateKey formats padded YYYY-MM-DD calendar date', () => {
  const sample = new Date(2026, 2, 5, 14, 30, 0);
  assert.equal(getLocalDailyDateKey(sample), '2026-03-05');
});

test('getDailyMissionsStorageKey scopes state cleanly by account or guest', () => {
  assert.equal(getDailyMissionsStorageKey('Alice.Testnet '), 'bb_daily_missions_v1:alice.testnet');
  assert.equal(getDailyMissionsStorageKey(null), 'bb_daily_missions_v1:guest');
  assert.equal(getDailyMissionsStorageKey(''), 'bb_daily_missions_v1:guest');
});

test('initial daily missions state separates 4 zero-paywall daily goals and 4 permanent milestones', () => {
  const state = createInitialDailyMissionsState('2026-11-14');
  assert.equal(state.dateKey, '2026-11-14');
  assert.equal(DAILY_MISSIONS_CATALOG.length, 8);
  assert.equal(REPEATABLE_DAILY_MISSIONS.length, 4);
  assert.equal(CITY_MILESTONE_MISSIONS.length, 4);
  assert.equal(REPEATABLE_DAILY_MISSIONS[0].id, 'meet_hana');
  assert.deepEqual(
    REPEATABLE_DAILY_MISSIONS.map((m) => m.id),
    ['meet_hana', 'work_cafe', 'go_fishing', 'meet_kai'],
  );
  // Ensure obsolete legacy copy is gone from every mission
  for (const m of DAILY_MISSIONS_CATALOG) {
    const combined = `${m.title} ${m.description} ${m.hintText}`;
    assert.equal(/real estate kiosk|urban scooter showroom|already holds 400|kick scooter 15/i.test(combined), false);
  }
  const summary = summarizeDailyMissions(state);
  assert.equal(summary.completedCount, 0);
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.dailyTotalCount, 4);
  assert.equal(summary.milestoneTotalCount, 4);
  assert.equal(summary.claimableMissionCount, 0);
  assert.equal(summary.bonusReady, false);
  assert.equal(summary.actionableCount, 0);
});

test('recordDailyMissionProgress caps progress at targetCount and flags newlyCompleted once', () => {
  const day = '2026-11-14';
  let state = createInitialDailyMissionsState(day);

  const first = recordDailyMissionProgress(state, 'meet_kai', 1, day, '2026-11-14T10:00:00Z');
  assert.equal(first.changed, true);
  assert.equal(first.newlyCompleted, true);
  assert.equal(first.nextState.missions.meet_kai.progress, 1);
  assert.equal(first.nextState.missions.meet_kai.completedAtIso, '2026-11-14T10:00:00Z');
  state = first.nextState;

  const repeat = recordDailyMissionProgress(state, 'meet_kai', 1, day, '2026-11-14T10:05:00Z');
  assert.equal(repeat.changed, false);
  assert.equal(repeat.newlyCompleted, false);
  assert.equal(repeat.nextState.missions.meet_kai.progress, 1);
});

test('claimDailyMissionReward awards CerCoins/XP once and blocks double claim or incomplete claim', () => {
  const day = '2026-11-14';
  let state = createInitialDailyMissionsState(day);

  const incompleteClaim = claimDailyMissionReward(state, 'work_cafe', day);
  assert.equal(incompleteClaim.claimed, false);
  assert.equal(incompleteClaim.rewardCerbuck, 0);
  assert.equal(incompleteClaim.rewardXp, 0);

  state = recordDailyMissionProgress(state, 'work_cafe', 1, day).nextState;
  const firstClaim = claimDailyMissionReward(state, 'work_cafe', day, '2026-11-14T11:00:00Z');
  assert.equal(firstClaim.claimed, true);
  assert.equal(firstClaim.rewardCerbuck, 35);
  assert.equal(firstClaim.rewardXp, 40);
  assert.equal(firstClaim.nextState.missions.work_cafe.claimed, true);

  const doubleClaim = claimDailyMissionReward(firstClaim.nextState, 'work_cafe', day);
  assert.equal(doubleClaim.claimed, false);
  assert.equal(doubleClaim.rewardCerbuck, 0);
});

test('claimDailyAllClearBonus unlocks after completing all 4 daily missions without requiring milestones', () => {
  const day = '2026-11-14';
  let state = createInitialDailyMissionsState(day);
  state = recordDailyMissionProgress(state, 'meet_hana', 1, day).nextState;
  state = recordDailyMissionProgress(state, 'work_cafe', 1, day).nextState;
  state = recordDailyMissionProgress(state, 'go_fishing', 1, day).nextState;

  const beforeLast = claimDailyAllClearBonus(state, day);
  assert.equal(beforeLast.claimed, false);

  state = recordDailyMissionProgress(state, 'meet_kai', 1, day).nextState;
  const summary = summarizeDailyMissions(state);
  assert.equal(summary.completedCount, 4);
  assert.equal(summary.dailyCompletedCount, 4);
  assert.equal(summary.bonusReady, true);
  assert.equal(summary.claimableMissionCount, 4);
  assert.equal(summary.actionableCount, 5);

  const bonusClaim = claimDailyAllClearBonus(state, day, '2026-11-14T12:00:00Z');
  assert.equal(bonusClaim.claimed, true);
  assert.equal(bonusClaim.rewardCerbuck, DAILY_ALL_CLEAR_BONUS.rewardCerbuck);
  assert.equal(bonusClaim.rewardXp, DAILY_ALL_CLEAR_BONUS.rewardXp);
  assert.equal(bonusClaim.nextState.bonusClaimed, true);

  const secondBonusClaim = claimDailyAllClearBonus(bonusClaim.nextState, day);
  assert.equal(secondBonusClaim.claimed, false);
});

test('claimAllReadyMissions claims scoped rewards and daily bonus cleanly in one batch', () => {
  const day = '2026-11-14';
  let state = createInitialDailyMissionsState(day);
  state = recordDailyMissionProgress(state, 'meet_kai', 1, day).nextState;
  state = recordDailyMissionProgress(state, 'work_cafe', 1, day).nextState;
  state = recordDailyMissionProgress(state, 'buy_scooter', 1, day).nextState;

  const dailyBatch = claimAllReadyMissions(state, 'daily', day);
  assert.equal(dailyBatch.claimedCount, 2);
  assert.equal(dailyBatch.totalRewardCerbuck, 60);
  assert.equal(dailyBatch.totalRewardXp, 70);
  assert.equal(dailyBatch.nextState.missions.buy_scooter.claimed, false);

  const milestoneBatch = claimAllReadyMissions(dailyBatch.nextState, 'milestone', day);
  assert.equal(milestoneBatch.claimedCount, 1);
  assert.equal(milestoneBatch.totalRewardCerbuck, 30);
  assert.equal(milestoneBatch.nextState.missions.buy_scooter.claimed, true);
});

test('daily rollover resets repeatable daily missions while preserving permanent one-time milestones', () => {
  const yesterday = '2026-11-14';
  const today = '2026-11-15';
  let state = createInitialDailyMissionsState(yesterday);
  state = recordDailyMissionProgress(state, 'go_fishing', 1, yesterday).nextState;
  state = claimDailyMissionReward(state, 'go_fishing', yesterday).nextState;
  state = recordDailyMissionProgress(state, 'buy_house', 1, yesterday).nextState;
  state = claimDailyMissionReward(state, 'buy_house', yesterday).nextState;

  const sameDay = ensureDailyMissionsCurrentDay(state, yesterday);
  assert.equal(sameDay, state);

  const rolled = ensureDailyMissionsCurrentDay(state, today);
  assert.equal(rolled.dateKey, today);
  assert.equal(rolled.missions.go_fishing.progress, 0);
  assert.equal(rolled.missions.go_fishing.claimed, false);
  assert.equal(rolled.missions.buy_house.progress, 1);
  assert.equal(rolled.missions.buy_house.claimed, true);

  const parsedYesterday = sanitizeDailyMissionsState(state, today);
  assert.equal(parsedYesterday.dateKey, today);
  assert.equal(parsedYesterday.missions.go_fishing.progress, 0);
  assert.equal(parsedYesterday.missions.buy_house.progress, 1);
  assert.equal(parsedYesterday.missions.buy_house.claimed, true);

  const parsedCorrupt = sanitizeDailyMissionsState('bad-json', today);
  assert.equal(parsedCorrupt.dateKey, today);
  assert.equal(summarizeDailyMissions(parsedCorrupt).completedCount, 0);

  const validToday = sanitizeDailyMissionsState(
    {
      dateKey: today,
      missions: {
        meet_kai: { progress: 99, claimed: false },
        work_cafe: { progress: 0, claimed: true },
      },
      bonusClaimed: true,
    },
    today,
  );
  assert.equal(validToday.missions.meet_kai.progress, 1);
  assert.equal(validToday.missions.work_cafe.claimed, false);
  assert.equal(validToday.bonusClaimed, false);
});
