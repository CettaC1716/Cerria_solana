import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyNpcClosenessStore,
  recordNpcConversation,
  type NpcClosenessStore,
} from './npcClosenessEngine';
import {
  CITY_LIFE_ANCHOR_IDS,
  CITY_LIFE_ANCHORS,
  CURATED_NPC_PAIR_POSES,
  ELECTRIC_SCOOTER_PASSENGER_SPEC,
  NPC_SURPRISE_DETOUR_POOLS,
  RIDE_PASSENGER_HUG_POSE_SPEC,
  applyScooterPillionHugPose,
  computeScooterPassengerTransform,
  getCityLifeAnchor,
  getTimeSlotWindowForHour,
  isHourInScheduleSlot,
  resolveNpcDailySurpriseDetour,
  resolveNpcLiveRoutineStatus,
  resolveNpcScheduledPatrolWaypoints,
  resolveNpcScheduledWaypoint,
  resolveScooterBrakeOverride,
  shouldAllowFramedDialogueCamera,
  startNpcPairPose,
  startNpcRideTogether,
  startNpcWalkTogether,
  stepNpcWalkTogether,
} from './npcTogetherness';
import { getNpcPersona, type NpcScheduleSlot } from './npcPersonaRegistry';

function buildStoreWithScore(
  npcId: 'hana' | 'kai' | 'mira' | 'nadia' | 'tari' | 'bima' | 'kenji' | 'raka',
  targetScore: number,
): NpcClosenessStore {
  let store = createEmptyNpcClosenessStore();
  const nowMs = Date.now();
  const dateKey = new Date(nowMs).toISOString().slice(0, 10);
  let guard = 0;
  while (store.records[npcId].score < targetScore && guard < 40) {
    const gap = targetScore - store.records[npcId].score;
    const step = Math.min(12, Math.max(2, gap));
    const res = recordNpcConversation(store, npcId, {
      closenessDelta: step,
      nowMs,
      dateKey,
    });
    store = res.store;
    guard += 1;
  }
  return store;
}

describe('npcTogetherness — deterministic anchors & persona schedules', () => {
  it('exposes verified city anchors with valid coordinates', () => {
    assert.ok(CITY_LIFE_ANCHOR_IDS.length >= 20);
    for (const id of CITY_LIFE_ANCHOR_IDS) {
      const anchor = getCityLifeAnchor(id);
      assert.ok(anchor, `Expected anchor ${id}`);
      assert.equal(anchor.id, id);
      assert.ok(Number.isFinite(anchor.x) && Number.isFinite(anchor.z));
      assert.ok(Number.isFinite(anchor.yaw));
    }
    assert.ok(CITY_LIFE_ANCHORS.glasshouse_cafe_counter);
    assert.ok(CITY_LIFE_ANCHORS.kai_fish_market_pier);
    assert.ok(CITY_LIFE_ANCHORS.nw_lake_shore);
    assert.ok(CITY_LIFE_ANCHORS.north_shops_center_walk);
    assert.ok(CITY_LIFE_ANCHORS.south_shops_center_walk);
  });

  it('maps 24h world clock hours deterministically to time-slot windows and midnight-wrapping ranges', () => {
    assert.equal(getTimeSlotWindowForHour(8), 'morning');
    assert.equal(getTimeSlotWindowForHour(14), 'afternoon');
    assert.equal(getTimeSlotWindowForHour(19), 'evening');
    assert.equal(getTimeSlotWindowForHour(23), 'night');
    assert.equal(getTimeSlotWindowForHour(2), 'night');

    const nightWrapSlot: NpcScheduleSlot = {
      window: 'night',
      waypointId: 'grand_casino_foyer',
      startHour: 21,
      endHour: 6,
      activityLabel: 'Evening stroll',
    };
    assert.equal(isHourInScheduleSlot(22.5, nightWrapSlot), true);
    assert.equal(isHourInScheduleSlot(3.0, nightWrapSlot), true);
    assert.equal(isHourInScheduleSlot(12.0, nightWrapSlot), false);
  });

  it('resolves persona schedule slots to city anchors and falls back to null when empty', () => {
    assert.equal(resolveNpcScheduledWaypoint('mira', 10, []), null);

    const schedule: NpcScheduleSlot[] = [
      {
        window: 'morning',
        waypointId: 'glasshouse_cafe_terrace',
        startHour: 6,
        endHour: 12,
        activityLabel: 'Morning sketch at Glasshouse',
      },
      {
        window: 'evening',
        waypointId: 'oasis_bench_south',
        startHour: 17,
        endHour: 21,
        activityLabel: 'Sunset sketching by the Oasis',
      },
    ];

    const morningTarget = resolveNpcScheduledWaypoint('mira', 9.5, schedule);
    assert.ok(morningTarget);
    assert.equal(morningTarget.anchor.id, 'glasshouse_cafe_terrace');
    assert.equal(morningTarget.waypoint.x, CITY_LIFE_ANCHORS.glasshouse_cafe_terrace.x);
    assert.equal(morningTarget.waypoint.label, 'Morning sketch at Glasshouse');

    // No afternoon slot -> null (falls back to existing default behavior)
    assert.equal(resolveNpcScheduledWaypoint('mira', 14.0, schedule), null);

    const eveningTarget = resolveNpcScheduledWaypoint('mira', 19.0, schedule);
    assert.ok(eveningTarget);
    assert.equal(eveningTarget.anchor.id, 'oasis_bench_south');
  });

  it('keeps post-locked district managers (Hana & Nadia) strictly at their posts 24/7 while roaming citizens take off-duty breaks & surprise detours', () => {
    const daySeed = '2026-12-05';

    // 1. Post-locked district managers (Hana & Nadia) must NEVER leave their storefront posts at any hour
    const postLockedExpectations: Array<{
      npcId: 'hana' | 'nadia';
      anchorId: string;
      x: number;
      z: number;
    }> = [
      { npcId: 'hana', anchorId: 'hana_real_estate_post', x: -100.90, z: -3.15 },
      { npcId: 'nadia', anchorId: 'central_boutique_front', x: 20.8, z: 0.0 },
    ];
    for (const merchant of postLockedExpectations) {
      for (let hour = 0; hour < 24; hour++) {
        assert.equal(
          resolveNpcDailySurpriseDetour(merchant.npcId, daySeed, hour),
          null,
          `Expected ${merchant.npcId} never to trigger a surprise detour at ${hour}:00`,
        );
        const live = resolveNpcLiveRoutineStatus(merchant.npcId, hour, daySeed);
        assert.ok(live);
        assert.equal(live.shiftKind, 'work', `Expected ${merchant.npcId} on duty at ${hour}:00`);
        assert.equal(live.isSurpriseDetour, false);
        assert.equal(live.anchorId, merchant.anchorId);

        const patrol = resolveNpcScheduledPatrolWaypoints(merchant.npcId, hour, daySeed);
        assert.ok(patrol && patrol.length === 2);
        assert.equal(patrol[0].x, merchant.x);
        assert.equal(patrol[0].z, merchant.z);
        assert.equal(patrol[1].x, merchant.x);
        assert.equal(patrol[1].z, merchant.z);
      }
    }

    // 2. Remaining 6 roaming citizens stay at work posts on shift and head out during off-duty hours & surprise detours
    const npcWorkSampleHour: Record<
      'kai' | 'mira' | 'tari' | 'bima' | 'kenji' | 'raka',
      number
    > = {
      kai: 12,
      mira: 19,
      tari: 11,
      bima: 10,
      kenji: 8,
      raka: 11,
    };
    const npcOffDutyCandidateHours: Record<
      'kai' | 'mira' | 'tari' | 'bima' | 'kenji' | 'raka',
      readonly number[]
    > = {
      kai: [16, 19],
      mira: [11, 14],
      tari: [14, 20],
      bima: [7, 19],
      kenji: [14, 19],
      raka: [7, 14],
    };

    for (const npcId of Object.keys(npcWorkSampleHour) as Array<keyof typeof npcWorkSampleHour>) {
      const pool = NPC_SURPRISE_DETOUR_POOLS[npcId];
      assert.ok(pool && pool.options.length >= 2, `Expected >=2 surprise detours for ${npcId}`);
      for (const option of pool.options) {
        assert.ok(getCityLifeAnchor(option.anchorId), `Invalid anchor ${option.anchorId} for ${npcId}`);
      }

      const workHour = npcWorkSampleHour[npcId];
      const workStatus = resolveNpcLiveRoutineStatus(npcId, workHour, daySeed);
      assert.ok(workStatus);
      assert.equal(workStatus.shiftKind, 'work', `Expected ${npcId} at ${workHour}h to be on work shift`);
      assert.equal(workStatus.isSurpriseDetour, false, `Expected ${npcId} not to detour during work shift`);

      const workPatrol = resolveNpcScheduledPatrolWaypoints(npcId, workHour, daySeed);
      if (npcId === 'raka') {
        assert.ok(
          workPatrol && workPatrol.length >= 12,
          `Expected full multi-stop Beach Club + Kai Pier security circuit for ${npcId} (got ${workPatrol?.length ?? 0})`,
        );
      } else if (npcId === 'bima' || npcId === 'kenji') {
        assert.ok(
          workPatrol && workPatrol.length >= 3,
          `Expected multi-stop district duty patrol for ${npcId} (got ${workPatrol?.length ?? 0})`,
        );
      } else {
        assert.ok(workPatrol && workPatrol.length === 2, `Expected 2-stop anchored post pair for ${npcId}`);
        assert.equal(workPatrol[0].x, workPatrol[1].x);
        assert.equal(workPatrol[0].z, workPatrol[1].z);
      }

      let activeDetour = null;
      let activeHour = 14;
      for (const h of npcOffDutyCandidateHours[npcId]) {
        const candidate = resolveNpcDailySurpriseDetour(npcId, daySeed, h);
        if (candidate) {
          activeDetour = candidate;
          activeHour = h;
          break;
        }
      }
      assert.ok(activeDetour, `Expected an off-duty daily surprise detour for ${npcId}`);
      assert.ok(getCityLifeAnchor(activeDetour.anchor.id));

      const liveSurprise = resolveNpcLiveRoutineStatus(npcId, activeHour, daySeed);
      assert.ok(liveSurprise);
      assert.equal(liveSurprise.shiftKind, 'off_duty');
      assert.equal(liveSurprise.isSurpriseDetour, true);
      assert.equal(liveSurprise.anchorId, activeDetour.anchor.id);

      const offDutyPatrol = resolveNpcScheduledPatrolWaypoints(npcId, activeHour, daySeed);
      assert.ok(offDutyPatrol && offDutyPatrol.length === 2);
      assert.equal(offDutyPatrol[0].x, activeDetour.anchor.x);
      assert.equal(offDutyPatrol[0].z, activeDetour.anchor.z);
    }

    // Raka actively patrols every zone of the Beach Club (North Courtyard, Marble Plaza, Oceanfront, DJ Floor, Cocktail Bar)
    // AND continues south into Kai's Fish Market Boardwalk, East Fishing Pier Deck, and South Pergola across all 4 work shifts
    for (const shiftHour of [11.0, 16.0, 19.0, 23.0]) {
      const shiftStatus = resolveNpcLiveRoutineStatus('raka', shiftHour, daySeed);
      assert.ok(shiftStatus);
      assert.equal(shiftStatus.shiftKind, 'work');

      const circuit = resolveNpcScheduledPatrolWaypoints('raka', shiftHour, daySeed);
      assert.ok(circuit && circuit.length === 14, `Expected 14-stop patrol circuit at ${shiftHour}h`);
      assert.ok(
        circuit.some((wp) => wp.z <= -90),
        `Expected Raka patrol at ${shiftHour}h to inspect North Courtyard (z <= -90)`,
      );
      assert.ok(
        circuit.some((wp) => wp.x >= 110 && wp.z >= -16 && wp.z <= 0),
        `Expected Raka patrol at ${shiftHour}h to sweep DJ Stage & Ocean Beachfront`,
      );
      assert.ok(
        circuit.some((wp) => wp.z >= 35 && wp.z <= 42),
        `Expected Raka patrol at ${shiftHour}h to inspect Cocktail Bar terrace`,
      );
      assert.ok(
        circuit.some((wp) => wp.z >= 58 && wp.z <= 70),
        `Expected Raka patrol at ${shiftHour}h to enter Kai Fish Market boardwalk`,
      );
      assert.ok(
        circuit.some((wp) => wp.x >= 105 && wp.z >= 60),
        `Expected Raka patrol at ${shiftHour}h to check Kai East Pier deck`,
      );
      assert.ok(
        circuit.some((wp) => wp.z >= 84),
        `Expected Raka patrol at ${shiftHour}h to check South Pergola & Kai harbor lookout`,
      );
    }

    // Mira tends the Beach Club Cocktail Bar during morning (incl. 08:40), afternoon, and early-night bar shifts
    for (const barHour of [8.67, 16.0, 22.0]) {
      const barStatus = resolveNpcLiveRoutineStatus('mira', barHour, daySeed);
      assert.ok(barStatus);
      assert.equal(barStatus.shiftKind, 'work');
      assert.equal(barStatus.anchorId, 'beach_club_cocktail_bar');

      const barPatrol = resolveNpcScheduledPatrolWaypoints('mira', barHour, daySeed);
      assert.ok(barPatrol && barPatrol.length === 2);
      assert.equal(barPatrol[0].x, 99.3);
      assert.equal(barPatrol[0].z, 38.2);
      assert.equal(barPatrol[0].yaw, 0.0);
    }

    // Mira performs her long sultry dance set on the Beach Club Skylight Dance Floor during sunset (19:00) and late-night (23:23)
    for (const danceHour of [19.0, 23.38]) {
      const danceStatus = resolveNpcLiveRoutineStatus('mira', danceHour, daySeed);
      assert.ok(danceStatus);
      assert.equal(danceStatus.shiftKind, 'work');
      assert.equal(danceStatus.anchorId, 'beach_club_skylight_dance_floor');

      const dancePatrol = resolveNpcScheduledPatrolWaypoints('mira', danceHour, daySeed);
      assert.ok(dancePatrol && dancePatrol.length === 2);
      assert.equal(dancePatrol[0].x, 115.6);
      assert.equal(dancePatrol[0].z, -3.2);
      assert.equal(dancePatrol[0].yaw, 0.0);
      assert.equal(dancePatrol[0].activity, 'dance_perform');
    }

    const miraPersona = getNpcPersona('mira');
    assert.ok(miraPersona);
    assert.equal(
      miraPersona.emotionAnimations?.proud,
      '/assets/animations/dance/7C6DE2DA__dance_workthatbooty02.glb',
    );

    // Bima tends the West Plaza Scooter Hub & Dock (09:00-12:00) and patrols citywide mobility routes (12:00-18:00)
    const bimaMorningShift = resolveNpcScheduledPatrolWaypoints('bima', 10.0, daySeed);
    assert.ok(bimaMorningShift && bimaMorningShift.length === 3);
    assert.ok(
      bimaMorningShift.some((wp) => Math.hypot(wp.x - (-100.4), wp.z - (-12.8)) < 0.2),
      'Expected Bima morning shift to include West Plaza Scooter Hub Dock',
    );
    const bimaNorthShift = resolveNpcScheduledPatrolWaypoints('bima', 13.0, daySeed);
    assert.ok(bimaNorthShift && bimaNorthShift.length === 3);
    const bimaSouthShift = resolveNpcScheduledPatrolWaypoints('bima', 16.5, daySeed);
    assert.ok(bimaSouthShift && bimaSouthShift.length === 3);

    // Kenji tends Oasis Lake, Halte Sakura, and Central Park hydrangeas/lanterns during daytime shifts (06:00-10:00, 15:30-18:00)
    // and rests off-duty at night (21:00-06:00)
    const kenjiMorningShift = resolveNpcScheduledPatrolWaypoints('kenji', 8.0, daySeed);
    assert.ok(kenjiMorningShift && kenjiMorningShift.length === 5);
    assert.ok(
      kenjiMorningShift.some((wp) => Math.hypot(wp.x - 3.2, wp.z - (-23.4)) < 0.2),
      'Expected Kenji morning shift to tend Halte Sakura Garden',
    );
    assert.ok(
      kenjiMorningShift.some((wp) => Math.hypot(wp.x - 16.4, wp.z - (-8.2)) < 0.2),
      'Expected Kenji morning shift to water Central Park hydrangeas',
    );
    const kenjiAfternoonShift = resolveNpcScheduledPatrolWaypoints('kenji', 16.0, daySeed);
    assert.ok(kenjiAfternoonShift && kenjiAfternoonShift.length === 3);
    const kenjiAfternoonStatus = resolveNpcLiveRoutineStatus('kenji', 16.0, daySeed);
    assert.equal(kenjiAfternoonStatus?.shiftKind, 'work');
    const kenjiNightStatus = resolveNpcLiveRoutineStatus('kenji', 23.0, daySeed);
    assert.equal(kenjiNightStatus?.shiftKind, 'off_duty');
  });
});

describe('npcTogetherness — walk-together, pair poses, and ride-together gating & physics', () => {
  it('gates pair pose at F1 threshold (45) for regular NPCs and high closeness (70) for high-tier merchants while blocking merchant walk/ride', () => {
    const lowStore = buildStoreWithScore('tari', 40);
    const denied = startNpcPairPose(lowStore, 'tari');
    assert.equal(denied.allowed, false);
    assert.equal(denied.reason, 'not_unlocked');

    const unlockedStore = buildStoreWithScore('tari', 50);
    const started = startNpcPairPose(unlockedStore, 'tari', {
      poseId: CURATED_NPC_PAIR_POSES[1].id,
      dateKey: '2026-11-26',
    });
    assert.equal(started.allowed, true);
    assert.ok(started.session);
    assert.equal(started.session.pose.isTruePairedClip, true);
    assert.equal(started.session.pose.id, CURATED_NPC_PAIR_POSES[1].id);
    assert.ok(started.closenessResult);
    assert.equal(started.closenessResult.appliedDelta, 5);

    // High-tier merchants (Hana & Nadia) require high closeness (>= 70) for pair pose and cannot walk/ride together
    const merchantMid = buildStoreWithScore('nadia', 54);
    assert.equal(startNpcPairPose(merchantMid, 'nadia').allowed, false);

    const merchantHigh = buildStoreWithScore('nadia', 76);
    const merchantPose = startNpcPairPose(merchantHigh, 'nadia', {
      poseId: CURATED_NPC_PAIR_POSES[1].id,
      dateKey: '2026-11-26',
    });
    assert.equal(merchantPose.allowed, true);

    const merchantWalk = startNpcWalkTogether(merchantHigh, 'nadia');
    assert.equal(merchantWalk.allowed, false);
    assert.equal(merchantWalk.reason, 'merchant_role_restricted');

    const merchantRide = startNpcRideTogether(merchantHigh, 'hana', {
      scooterKind: 'electric_scooter_bike',
    });
    assert.equal(merchantRide.allowed, false);
    assert.equal(merchantRide.reason, 'merchant_role_restricted');
  });

  it('gates walk-together at F1 threshold (68) and steps smoothly behind player', () => {
    const locked = startNpcWalkTogether(buildStoreWithScore('mira', 60), 'mira');
    assert.equal(locked.allowed, false);
    assert.equal(locked.reason, 'not_unlocked');

    const unlocked = startNpcWalkTogether(buildStoreWithScore('mira', 70), 'mira', {
      dateKey: '2026-11-26',
    });
    assert.equal(unlocked.allowed, true);
    assert.ok(unlocked.closenessResult);
    assert.equal(unlocked.closenessResult.appliedDelta, 6);

    // NPC 6m away should walk toward player
    const walking = stepNpcWalkTogether({
      npcX: 0,
      npcZ: 0,
      npcYaw: 0,
      wasMoving: false,
      playerX: 6,
      playerZ: 0,
      playerYaw: 0,
      playerSpeedMps: 2.0,
      dt: 0.1,
    });
    assert.equal(walking.isMoving, true);
    assert.equal(walking.shouldEndWalk, false);
    assert.ok(walking.x > 0.1);

    // NPC within stop radius pauses smoothly
    const paused = stepNpcWalkTogether({
      npcX: 4.5,
      npcZ: 0,
      npcYaw: 0,
      wasMoving: true,
      playerX: 6,
      playerZ: 0,
      playerYaw: 0,
      playerSpeedMps: 0,
      dt: 0.1,
    });
    assert.equal(paused.isMoving, false);
    assert.equal(paused.speedMps, 0);
    assert.equal(paused.shouldEndWalk, false);

    // Beyond tether auto-ends walk
    const tooFar = stepNpcWalkTogether({
      npcX: 0,
      npcZ: 0,
      npcYaw: 0,
      wasMoving: true,
      playerX: 80,
      playerZ: 0,
      playerYaw: 0,
      playerSpeedMps: 0,
      dt: 0.1,
    });
    assert.equal(tooFar.shouldEndWalk, true);
  });

  it('gates ride-together at F1 threshold (85), requires electric_scooter_bike, and computes pillion transform', () => {
    const locked = startNpcRideTogether(buildStoreWithScore('bima', 80), 'bima', {
      scooterKind: 'electric_scooter_bike',
    });
    assert.equal(locked.allowed, false);
    assert.equal(locked.reason, 'not_unlocked');

    const unlockedStore = buildStoreWithScore('bima', 88);
    const wrongScooter = startNpcRideTogether(unlockedStore, 'bima', {
      scooterKind: 'push_kick_scooter',
    });
    assert.equal(wrongScooter.allowed, false);
    assert.equal(wrongScooter.reason, 'requires_electric_scooter_bike');

    const started = startNpcRideTogether(unlockedStore, 'bima', {
      scooterKind: 'electric_scooter_bike',
      dateKey: '2026-11-26',
    });
    assert.equal(started.allowed, true);
    assert.ok(started.closenessResult);
    assert.equal(started.closenessResult.appliedDelta, 8);

    const flatTf = computeScooterPassengerTransform({
      driverX: 10,
      driverZ: 20,
      driverYaw: 0, // facing +X
      groundY: 0.5,
      slopePitchX: 0,
      leanRollZ: 0,
    });
    assert.ok(
      Math.abs(flatTf.worldX - (10 + ELECTRIC_SCOOTER_PASSENGER_SPEC.pillionBackOffsetM)) < 1e-6,
    );
    assert.ok(
      Math.abs(flatTf.worldZ - (20 - ELECTRIC_SCOOTER_PASSENGER_SPEC.pillionLeftOffsetM)) < 1e-6,
    );
    assert.ok(Math.abs(flatTf.bodyLiftY - ELECTRIC_SCOOTER_PASSENGER_SPEC.pillionLiftY) < 1e-6);

    // On a steep downhill slope (slopePitchX > 0), the rear pillion lifts rigidly with the pitched tail!
    const downhillTf = computeScooterPassengerTransform({
      driverX: 10,
      driverZ: 20,
      driverYaw: 0,
      groundY: 0.5,
      slopePitchX: 0.32,
      leanRollZ: -0.08,
    });
    assert.ok(downhillTf.bodyLiftY > flatTf.bodyLiftY + 0.25);
    assert.equal(downhillTf.rollZ, -0.08);
    assert.equal(downhillTf.driverX, 10);
    assert.equal(downhillTf.driverZ, 20);
  });

  it('WS24 acceptance (a/b/c): brake overrides throttle to full stop, riding camera stays in chase view, pillion hard-anchored with seated hug pose', () => {
    // (a) Brake always overrides throttle and decelerates to full stop (0 m/s)
    const braked = resolveScooterBrakeOverride({
      rawRideTargetMps: 9.5,
      currentSpeedMps: 8.2,
      isBrakeHeld: true,
      isBikeRide: true,
    });
    assert.equal(braked.rideTargetMps, 0);
    assert.equal(braked.isThrottleActive, false);
    assert.equal(braked.isBraking, true);
    assert.ok((braked.decelRateOverrideMps2 ?? 0) >= 24);

    // (b) Opening Talk during active ride keeps chase camera (never framed dialogue camera)
    assert.equal(shouldAllowFramedDialogueCamera({ isRidingTogether: true, scooterSpeedMps: 0 }), false);
    assert.equal(shouldAllowFramedDialogueCamera({ isRidingTogether: true, scooterSpeedMps: 8.5 }), false);
    assert.equal(shouldAllowFramedDialogueCamera({ isRidingTogether: false, scooterSpeedMps: 0 }), true);

    // (c) Corner lean & slope pitch anchor + dedicated seated hugging pose in local bone space
    assert.equal(RIDE_PASSENGER_HUG_POSE_SPEC.rideSessionOnly, true);
    const cornerTf = computeScooterPassengerTransform({
      driverX: 5,
      driverZ: -12,
      driverYaw: Math.PI / 3,
      groundY: 1.2,
      slopePitchX: 0.09,
      leanRollZ: 0.24,
    });
    assert.equal(cornerTf.yaw, Math.PI / 3);
    assert.equal(cornerTf.pitchX, 0.09);
    assert.equal(cornerTf.rollZ, 0.24);

    const makeBone = () => ({ rotation: { x: 0, y: 0.9, z: 0 } });
    const bones = new Map<string, { rotation: { x: number; y: number; z: number } }>([
      ['Hips', makeBone()],
      ['Spine', makeBone()],
      ['LeftArm', makeBone()],
      ['RightArm', makeBone()],
      ['LeftForeArm', makeBone()],
      ['RightForeArm', makeBone()],
      ['LeftUpLeg', makeBone()],
      ['RightUpLeg', makeBone()],
    ]);
    applyScooterPillionHugPose({ customGlbController: { bones } }, 1.0);
    // Hips locked forward (no independent root rotation); arms reaching forward around driver's waist
    assert.equal(bones.get('Hips')!.rotation.y, 0);
    assert.ok(bones.get('LeftArm')!.rotation.x < -0.5);
    assert.ok(bones.get('RightArm')!.rotation.x < -0.5);
    assert.ok(bones.get('LeftForeArm')!.rotation.y > 0.3);
    assert.ok(bones.get('RightForeArm')!.rotation.y < -0.3);
  });
});
