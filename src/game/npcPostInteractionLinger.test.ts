import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NPC_ATTENTION_PAUSE_DURATION_SEC,
  NPC_ATTENTION_PAUSE_MAX_DIST_M,
  NPC_POST_INTERACTION_LINGER_DURATION_SEC,
  NPC_POST_INTERACTION_LINGER_MAX_DIST_M,
  createIdleNpcLingerState,
  findNearestWaypointIndex,
  resetNpcLingerTimer,
  startNpcAttentionState,
  startNpcLingerState,
  stepNpcPostInteractionLinger,
  triggerNpcAttentionPauseState,
} from './npcPostInteractionLinger';

const SAMPLE_WAYPOINTS = [
  { x: 0, z: 0 },
  { x: 20, z: 0 },
  { x: 40, z: 10 },
  { x: 10, z: 25 },
] as const;

test('WS10 linger sets 25s timer on dialogue close, faces player, and ignores non-named ambient citizens', () => {
  assert.equal(NPC_POST_INTERACTION_LINGER_DURATION_SEC, 25);
  assert.equal(NPC_POST_INTERACTION_LINGER_MAX_DIST_M, 15);

  // Named NPC dialogue closes -> enters linger
  const closed = stepNpcPostInteractionLinger({
    state: createIdleNpcLingerState(),
    npcId: 'city_plaza_nadia',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 21,
    playerZ: 4,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(closed.isLingering, true);
  assert.equal(closed.endedThisFrame, false);
  assert.ok(Math.abs(closed.state.remainingSec - 24.9) < 0.01);
  assert.notEqual(closed.yaw, 0, 'NPC should smoothly turn toward player while lingering');

  // Raka is now a full named NPC -> enters linger cleanly
  const rakaLinger = stepNpcPostInteractionLinger({
    state: createIdleNpcLingerState(),
    npcId: 'city_plaza_raka',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 21,
    playerZ: 4,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(rakaLinger.isLingering, true);
  assert.equal(rakaLinger.state.active, true);

  // Non-named ambient passerby does NOT enter named-NPC linger
  const ambient = stepNpcPostInteractionLinger({
    state: createIdleNpcLingerState(),
    npcId: 'ambient_passerby_01',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 21,
    playerZ: 4,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(ambient.isLingering, false);
  assert.equal(ambient.state.active, false);
});

test('WS10 linger resets timer on new interaction (gift / emotion / reopen)', () => {
  let state = createIdleNpcLingerState();
  // Start linger on close
  let res = stepNpcPostInteractionLinger({
    state,
    npcId: 'citizen_mira',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 23,
    playerZ: 1,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  state = res.state;
  // Advance 10 seconds
  for (let i = 0; i < 40; i++) {
    res = stepNpcPostInteractionLinger({
      state,
      npcId: 'citizen_mira',
      wasTalking: false,
      isTalking: false,
      npcX: 21,
      npcZ: 1,
      npcYaw: res.yaw,
      playerX: 23,
      playerZ: 1,
      waypoints: SAMPLE_WAYPOINTS,
      dt: 0.25,
    });
    state = res.state;
  }
  assert.ok(state.remainingSec < 16);

  // Gift / emotion reaction resets timer back to full 25s
  state = resetNpcLingerTimer(state, 'citizen_mira');
  assert.equal(state.active, true);
  assert.equal(state.remainingSec, 25);
});

test('WS10 linger ends early when player moves > 15m away and resumes at nearest waypoint', () => {
  const started = stepNpcPostInteractionLinger({
    state: createIdleNpcLingerState(),
    npcId: 'citizen_tari',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 23,
    playerZ: 1,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(started.isLingering, true);

  // Player walks 16m away (> 15m threshold) -> ends early, resumes at nearest waypoint (index 1: (20, 0))
  const far = stepNpcPostInteractionLinger({
    state: started.state,
    npcId: 'citizen_tari',
    wasTalking: false,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: started.yaw,
    playerX: 37.5,
    playerZ: 1,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(far.isLingering, false);
  assert.equal(far.endedThisFrame, true);
  assert.equal(far.endReason, 'player_far');
  assert.equal(far.resumeWaypointIdx, 1);
  assert.equal(findNearestWaypointIndex(SAMPLE_WAYPOINTS, 38, 9), 2);
});

test('WS10 linger expires after 25s and resumes patrol at nearest waypoint without teleporting', () => {
  let res = stepNpcPostInteractionLinger({
    state: createIdleNpcLingerState(),
    npcId: 'citizen_kenji',
    wasTalking: true,
    isTalking: false,
    npcX: 9,
    npcZ: 24,
    npcYaw: 0,
    playerX: 11,
    playerZ: 24,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.25,
  });
  let state = res.state;
  for (let i = 0; i < 99; i++) {
    res = stepNpcPostInteractionLinger({
      state,
      npcId: 'citizen_kenji',
      wasTalking: false,
      isTalking: false,
      npcX: 9,
      npcZ: 24,
      npcYaw: res.yaw,
      playerX: 11,
      playerZ: 24,
      waypoints: SAMPLE_WAYPOINTS,
      dt: 0.25,
    });
    state = res.state;
  }
  assert.equal(res.isLingering, false);
  assert.equal(res.endedThisFrame, true);
  assert.equal(res.endReason, 'expired');
  assert.equal(res.resumeWaypointIdx, 3); // nearest to (9, 24) is (10, 25)
});

test('Attention pause (>5s) stops and turns both named and ambient NPCs toward player, then resumes walking after 5.5s', () => {
  assert.ok(NPC_ATTENTION_PAUSE_DURATION_SEC > 5);
  assert.equal(NPC_ATTENTION_PAUSE_DURATION_SEC, 5.5);
  assert.equal(NPC_ATTENTION_PAUSE_MAX_DIST_M, 8);

  for (const npcId of ['city_plaza_nadia', 'npc_hana', 'ambient_passerby_01']) {
    let state = triggerNpcAttentionPauseState(createIdleNpcLingerState());
    assert.equal(state.active, true);
    assert.equal(state.mode, 'attention');
    assert.equal(state.remainingSec, 5.5);

    let res = stepNpcPostInteractionLinger({
      state,
      npcId,
      wasTalking: false,
      isTalking: false,
      npcX: 21,
      npcZ: 1,
      npcYaw: 0,
      playerX: 21,
      playerZ: 4,
      waypoints: SAMPLE_WAYPOINTS,
      dt: 0.25,
    });
    assert.equal(res.isLingering, true);
    assert.equal(res.endedThisFrame, false);
    assert.notEqual(res.yaw, 0, `${npcId} should turn toward the player`);
    state = res.state;

    // 5.25s total (21 steps of 0.25s) should STILL be holding attention (>5s requirement)
    for (let i = 0; i < 20; i++) {
      res = stepNpcPostInteractionLinger({
        state,
        npcId,
        wasTalking: false,
        isTalking: false,
        npcX: 21,
        npcZ: 1,
        npcYaw: res.yaw,
        playerX: 21,
        playerZ: 4,
        waypoints: SAMPLE_WAYPOINTS,
        dt: 0.25,
      });
      state = res.state;
    }
    assert.equal(res.isLingering, true);

    // Final step crosses 5.5s -> expires and resumes walking from nearest waypoint
    res = stepNpcPostInteractionLinger({
      state,
      npcId,
      wasTalking: false,
      isTalking: false,
      npcX: 21,
      npcZ: 1,
      npcYaw: res.yaw,
      playerX: 21,
      playerZ: 4,
      waypoints: SAMPLE_WAYPOINTS,
      dt: 0.25,
    });
    assert.equal(res.isLingering, false);
    assert.equal(res.endedThisFrame, true);
    assert.equal(res.endReason, 'expired');
    assert.equal(res.resumeWaypointIdx, 1);
  }
});

test('Attention pause ends early when player walks >8m away, preserves longer post_chat linger, and transitions into 25s post_chat when dialogue completes', () => {
  // 1. Ends early beyond 8m
  const started = startNpcAttentionState();
  const far = stepNpcPostInteractionLinger({
    state: started,
    npcId: 'ambient_passerby_02',
    wasTalking: false,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 30,
    playerZ: 1,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(far.isLingering, false);
  assert.equal(far.endedThisFrame, true);
  assert.equal(far.endReason, 'player_far');
  assert.equal(far.resumeWaypointIdx, 1);

  // 2. Does not shorten a longer active 25s post_chat linger
  const longLinger = startNpcLingerState(20);
  const preserved = triggerNpcAttentionPauseState(longLinger);
  assert.equal(preserved.mode, 'post_chat');
  assert.equal(preserved.remainingSec, 20);

  // 3. Dialogue opening/closing transitions named NPC from attention into full 25s post_chat linger
  const duringTalk = stepNpcPostInteractionLinger({
    state: startNpcAttentionState(),
    npcId: 'city_plaza_nadia',
    wasTalking: false,
    isTalking: true,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 21,
    playerZ: 3,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(duringTalk.isLingering, false);

  const afterTalk = stepNpcPostInteractionLinger({
    state: duringTalk.state,
    npcId: 'city_plaza_nadia',
    wasTalking: true,
    isTalking: false,
    npcX: 21,
    npcZ: 1,
    npcYaw: 0,
    playerX: 21,
    playerZ: 3,
    waypoints: SAMPLE_WAYPOINTS,
    dt: 0.1,
  });
  assert.equal(afterTalk.isLingering, true);
  assert.equal(afterTalk.state.mode, 'post_chat');
  assert.ok(afterTalk.state.remainingSec > 24.5);
});
