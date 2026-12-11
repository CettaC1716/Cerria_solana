import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CERRIA_CONSTANTS,
  stepCriticalDampedSpring3D,
  computeTankSpeedStep,
  stepTurretYaw,
  isPowerCoreReady,
  evaluateStackingPadRecipe,
  chooseNextPadSlotIndex,
  getBuildOrderAllowedSlots,
  resolveCursorCommandTarget,
  BUDDY_CLASSES,
  getPropCollisionSpec,
  resolveSolidCollision2D,
  resolveSolidObbCollision2D,
  pointInObb2D,
  computePushableImpulse2D,
  shouldShatterBreakableProp,
  canTriggerCollisionCooldown,
  shouldPlayMoverCollisionSound,
  computeCollisionAudioParams,
  evaluateBlitzFireballState,
  evaluateBlitzSmokePuffState,
  computeMultiStageExplosionSchedule,
  DUMP_TRUCK_MAX_CRATES,
  classifyDumpTruckMeshIsland,
  canLoadCrateIntoDumpTruck,
  evaluateDumpTruckHydraulicCycle,
  stepDumpTruckWheeledPhysics,
  stepMilitaryBaseBoomBarrier,
  stepBuddyJumpPhysics,
  evaluateBuddyMeleeStrike,
  MAX_CHARACTERS_PER_COMMANDER,
  canCommanderBuildCharacter,
  getNextOwnedBuddyForSwap,
  canStartMatchmaking4v4,
  createMatchmaking4v4State,
  hotJoinReplaceAiCommander,
  evaluateBuiltBuddySmartAiDecision,
  AStarBinaryHeap,
  computeManhattanHeuristic,
  computeOctileHeuristic,
  createAStarNavGrid,
  rasterizeObbObstacleToNavGrid,
  rasterizeCircleObstacleToNavGrid,
  findPathAStar,
  evaluateBlitzHitReactionPose,
  evaluateBlitzStunEffectState,
  evaluateBlitzTankShotRecoilPose,
  evaluateBlitzEmissiveHitFlash,
  RAYCAST_MAX_DISTANCE,
  RAYCAST_LAYERS,
  RaycastCollider3D,
  castMuzzleRaycast3D,
  getWeaponProjectileVisualSpec,
  DEFAULT_BULLET_LANE_POOL_SIZE,
  POOL_PEAK_CAPACITIES,
  createFixedObjectPool,
  simulatePooledVsUnpooledBulletLane,
  resolveSolidCratePush2D,
  resolveCrateVsCrateCollision2D,
  CITY_TRAM_SPEC,
  sampleCityTramTrackAtDistance,
  evaluateCityTramConsistState,
  PLAZA_TRAFFIC_SIGNAL_SPEC,
  CITY_TRAFFIC_SIGNAL_POLE_SPECS,
  CITY_TRAFFIC_SIGN_SPECS,
  createInitialPlazaTrafficSignalState,
  evaluatePlazaCrosswalkWalkStates,
  evaluateEastHarborCrosswalkWalkState,
  stepPlazaTrafficSignalState,
  stepCityTramTrafficSpeedAndDistance,
  shouldPedestrianYieldForTramOrSignal,
  sampleNavPathCrosswalkProbe,
  stepNpcOutOfCurbGutterToSidewalk,
  CITY_VIEW_OVERVIEW_DEFAULTS,
  CITY_VIEW_DISTRICTS,
  getCityViewDistrictById,
  parseCityViewHash,
  getCityViewTargetHash,
  getAdjacentCityViewDistrictId,
  computeCityViewOrbitCameraPose,
  pickCityViewDistrictAtWorldPoint,
  computeCityViewFlyPose,
  INDIVIDUAL_BASE_LEVEL_SPECS,
  BASE_SKIN_THEMES,
  BASE_GARDEN_PRESETS,
  createIndividualCommanderBasesState,
  applyCommanderBaseUpgrade,
  isTeamAllBasesDestroyed,
  canUnitBoardCityTramAtAnyPoint,
  computeCityTramDisembarkPosition,
  canUnitEnterCommanderBaseGate,
  stepCommanderSlidingGate,
  BLITZ_WEAPON_DESPAWN_SEC,
  BLITZ_DESPAWN_BLINK_WINDOW_SEC,
  BLITZ_CRAFTED_WEAPON_DESPAWN_SEC,
  BLITZ_STACKING_PATTERNS,
  BLITZ_CRATE_SCHEMES,
  evaluateBlitzDeathDrops,
  evaluateDroppedItemDespawnState,
  evaluateCrateDestructionDrop,
  evaluateSplashDamageOnDroppedItem,
  computeStackingPadWeaponPopOutTrajectory,
  getBuddyWeaponTierRank,
  canUnitLootGroundWeapon,
  doesCraftedEntityDespawnByTimer,
  canBuddyUnitRespawnAtBase,
  canPadSlotsBirthNewBuddy,
  isTeamEliminatedInDeathmatch,
  evaluateBlitzDeathmatchWinCondition,
  KIOSK_BUILD_PRIORITY_RECIPES,
  getHologramSlotHexColor,
  chooseNextPadSlotIndexForHologram,
  evaluatePadHologramState,
  selectSmartCrateForAiHarvester,
  getCommanderBaseGoldUpgradeSpecs,
  applyCommanderBaseGoldUpgrade,
  KIOSK_CRATE_AIRDROP_SHOP,
  purchaseCrateAirdropWithGold,
  GRASS_CHUNK_STREAM_RADIUS,
  GRASS_CHUNK_FADE_START_RADIUS,
  LAND_MINE_GRASS_Y_OFFSET,
  evaluateGrassChunkVisibilityFactor,
  computeLandMineGrassYOffset,
  isUnitInPersonalCommandCenterArea,
  evaluatePersonalCommandCenterRadarOperator,
  evaluateCommandCenterRadarSpec,
  worldCoordToRadarPercent,
  isPointVisibleOnCommandCenterRadar,
  evaluateNuclearLauncherAccess,
  evaluateClusterBombAccess,
  createInitialNuclearStrikeState,
  beginNuclearStrikeTargeting,
  updateNuclearStrikeTargetCursor,
  confirmNuclearStrikeTargetAndLaunch,
  stepNuclearStrikeSequence,
  computeNuclearStrikeCameraPose,
  SUPPLY_DROP_LOCATIONS,
  computeNextSupplyDropIntervalSec,
  formatSupplyDropCountdownBanner,
  createInitialSupplyDropScheduleState,
  generateSupplyDropLandingPayload,
  stepSupplyDropSchedule,
  canDamageWorldCrate,
  evaluateSpecialMetallicCratePadBoost,
  formatBuddyRoleUiLabel,
  evaluateAutonomousFollowerEscortStep,
  MAX_KIOSK_BUILD_QUEUE,
  enqueueKioskBuildRecipe,
  removeKioskBuildQueueAtIndex,
  advanceKioskBuildQueueOnCraft,
  isCrateInsideOtherOrEnemyBase,
  evaluateKioskSideHologramDisplay,
  evaluatePadCancelKickShatterDrops,
  TANK_MAX_CLIMBABLE_OBSTACLE_HEIGHT,
  getTankClimbableObstacleVerticalHeight,
  isTankClimbableProp,
  evaluateTankClimbableObstacleElevation,
  UNIFIED_WORLD_CRATE_SIZE,
  BUILD_ORDER_SPECS,
  JUMP_BUFFER_DURATION_SEC,
  stepBuddyJumpPhysicsWithBuffer,
  PLAYER_INVINCIBILITY_DURATION_SEC,
  PLAYER_INVINCIBILITY_BLINK_HZ,
  stepPlayerInvincibilityState,
  applyPlayerDamageWithInvincibilityAndKnockback,
  evaluateAiRangedCombatStandoffBehavior,
  MAX_HANDHELD_WEAPON_SLOTS,
  MAX_TACTICAL_ITEM_SLOTS,
  createInitialBuddyTacticalLoadout,
  equipOrSwapDroppedWeaponInLoadout,
  selectHandheldWeaponInLoadout,
  consumeActiveWeaponAmmoOnShot,
  refillLoadoutAmmoFromSource,
  addTacticalSecondaryToLoadout,
  consumeTacticalSecondaryInLoadout,
  getVisibleHudWeaponAndTacticalBadges,
  WARZONE_EXPLOSIVE_BARREL_DROP_INTERVAL_SEC,
  MAX_ACTIVE_WARZONE_EXPLOSIVE_BARRELS,
  stepWarzoneExplosiveBarrelDropTimer,
  INFANTRY_SPEED_BOOST_FACTOR,
  PLAYER_BASE_FOOT_SPEED,
  AI_BASE_FOOT_SPEED,
  CRATE_CARRY_SPEED_MULTIPLIER,
  VEHICLE_SPEED_AND_ACCEL_BOOST_FACTOR,
  AI_TANK_BASE_DRIVE_SPEED,
  ROAD_SPEED_BOOST_MULTIPLIER,
  evaluateRoadSurfaceSpeedBoost,
  computeBuddyFootMoveSpeed,
  stepBlitzTankTrackedPhysics,
  computeSynchronizedWalkCycleStep,
  computeAiPathfindingMovementStep,
  shouldEmitRoadSpeedBoostParticles,
  LASER_BEAM_MAX_DISTANCE,
  LASER_CORE_RADIUS,
  LASER_OUTER_GLOW_RADIUS,
  computeContinuousLaserMuzzleTransform,
  evaluateContinuousLaserBeamStep,
  MODEL_ESTATE_BASE_PLOT_SPEC,
  isIntactModelEstateBasePlot,
  isCommanderBasePlotActive,
  LOBBY_SAFEZONE_BOUNDS,
  LOBBY_FACTION_PORTALS,
  LOBBY_NEAR_TERMINAL_SPEC,
  LOBBY_TRAM_SHELTER_SPEC,
  LOBBY_TRAM_RETURN_PADS,
  PUBLIC_WARZONE_CRATE_PADS,
  isPointInsideLobbySafezone,
  getUnitFootRingTeamColor,
  evaluateLobbyFactionPortalStep,
  evaluateLobbyTramReturnPadStep,
  isUnitNearLobbyTramReturnPad,
  canApplyCombatDamage,
  createInitialNearGamepassSessionState,
  connectNearWalletAndMintGamepass,
  claimEmptyBasePlotWithNearGamepass,
  syncNearWalletSessionOwnership,
  releaseClaimedOnlineSessionBase,
  PLAYER_WARZONE_MAX_HP,
  PLAYER_WARZONE_MAX_LIVES,
  MAX_HARVESTERS_PER_BASE,
  OPEN_WARZONE_TEAM_CAPACITY,
  formatWarzoneLivesHudLabel,
  evaluatePlayerWarzoneDeathStep,
  evaluateContractHarvesterLifecycle,
  computeHarvesterBaseStandbyPosition,
  LOBBY_GOLD_EXCHANGE_SPEC,
  LOBBY_GOLD_EXCHANGE_CATALOG,
  redeemLobbyGoldExchangeItem,
  evaluateOpenWarzonePopulationBar,
  PUBLIC_PAD_SHIELD_RADIUS,
  getPublicWarzoneCratePadsForTeam,
  evaluatePublicPadShieldZone,
  isUnitWeaponTriggerLockedInSafeShield,
  resolveEnemyPublicPadShieldBarrier2D,
  pickRandomTeamShieldedCratePadSpawn,
  computeTeamMirrorCameraPose,
  computeNpcDialoguePortraitPose,
  computeBoneTrackedPortraitMetrics,
  stabilizePortraitBoneAnchor,
  resolvePairedSessionPortraitDirection,
  computePosePortraitInspectTarget,
  clampNpcDialoguePortraitOrbit,
  NPC_DIALOGUE_ORBIT_BOUNDS,
  computeCameraRelativeMovementVector,
  SAFEZONE_CITY_HALTE_SPAWN,
  evaluateCitySafezoneModeRules,
  findCityTramLeadDistanceNearHalte,
  setSafezonePlotAccessMode,
  addSafezonePlotFriend,
  removeSafezonePlotFriend,
  canUnitEnterSafezonePlotGate,
  evaluateLobbyAndSafezonePeacefulState,
  evaluatePlayerGhostMovementGuard,
  DYNAMIC_CHUNK_CULLING_OUTER_RADIUS,
  DYNAMIC_CHUNK_CULLING_FADE_START_RADIUS,
  PLAYER_SPAWN_BLINK_DURATION_SEC,
  evaluateChunkSynced3DFogOfWar,
  resolveBottomChatSubmitTarget,
  parseOptionalHouseArchitectureStyle,
  resolveOwnedHouseStyle,
  evaluateBasePlotProximityTriggers,
  buildWarzoneRaiderSpawnPlan,
  pickWarzoneRaiderRespawnCoord,
  CITY_AMBIENT_NPC_PRESETS,
  CAFE_MIRA_INTERIOR_PRESET,
  stepCityAmbientNpcSchedule,
  isSeatSpotOccupiedByActors,
  findNearestUnoccupiedSeatForNpc,
  resolveUnifiedBottomDockProximity,
} from './cerriaRules';
import { applyGrassChunkSyncedFogOfWar3D } from './cerriaMinimap';
import {
  buildStaticWorldStructuresList,
  DEFAULT_ARENA_MAP_LAYOUT,
  getPropBaseHeight,
  HALTE_GOLDEN_SCALE_CONFIG,
  isInsideSouthPlazaGlasshouseFootprint,
} from './cerriaWorldBuilder';
import { buildArenaNavGrids, isPointOnPedestrianCrosswalkCorridor } from './cerriaSquadAi';
import { FASHION_BOUTIQUE_SHOP_TRIGGER } from './cerriaFashionKioskRules';
import { URBAN_SCOOTER_SHOP_TRIGGER } from './cerriaUrbanScooterRules';
import {
  evaluateRoadNetworkSdf,
  evaluateBlitzGrassMask,
  evaluateNwLakeSdf,
  evaluateSeHarborSdf,
  evaluateOuterEmbankmentSdf,
  isPointOnZebraCrosswalk,
  isPointOnAsphaltRoadOrZebraCross,
  isPointOnOuterTramSidewalk,
  evaluateOuterTramSidewalkSdf,
  isPointOnInnerTramSidewalk,
  getBaseProceduralGroundElevation,
} from './cerriaPlanetCurvature';
import { isPointOnGrandCasinoCrosswalk } from './cerriaGrandCasinoRules';
import {
  computeExplosionDucking,
  getTacticalAudioSpec,
  computeSpatialAudioGain,
  isListenerInsideBasePerimeter,
  computeBuildBoxAudioGain,
  computeElectricScooterAudioParams,
  computePushScooterAudioParams,
  computeCityTramAudioParams,
  soundEngine,
} from './audio';

test('Core camera and physics constants match low-angle horizon chase camera targets', () => {
  assert.equal(CERRIA_CONSTANTS.camera.fov, 42);
  assert.equal(CERRIA_CONSTANTS.camera.pseudoOrthoFov, 18);
  assert.deepEqual(CERRIA_CONSTANTS.camera.chaseOffset, { x: 0, y: 5.2, z: 12.5 });
  assert.equal(CERRIA_CONSTANTS.camera.chaseLookAtYOffset, 2.4);
  assert.deepEqual(CERRIA_CONSTANTS.camera.defaultAngleOffset, { x: 4, y: 14, z: 8 });
  assert.equal(CERRIA_CONSTANTS.physics.drive.speed, 10.8);
  assert.equal(CERRIA_CONSTANTS.physics.drive.boostMultiplier, 1.9);
  assert.equal(CERRIA_CONSTANTS.physics.drive.boostMaxSpeed, 20.52);
  assert.equal(CERRIA_CONSTANTS.physics.drive.rotationSpeed, 4.212);
  assert.equal(CERRIA_CONSTANTS.physics.cannon.projectileSpeed, 55.0);
  assert.equal(CERRIA_CONSTANTS.shadersAndLighting.outline.strokeWidth, 0.018);

  // Sunny Morning Bossa (city) & Chill Beat Bossa (warzone) mode switching
  assert.equal(soundEngine.getBgmMode(), 'city');
  soundEngine.setBgmMode('warzone');
  assert.equal(soundEngine.getBgmMode(), 'warzone');
  soundEngine.setBgmMode('city');
  assert.equal(soundEngine.getBgmMode(), 'city');
  soundEngine.stopBgm();
  assert.equal(CERRIA_CONSTANTS.shadersAndLighting.outline.strokeColor, '#17110f');
});

test('computeTankSpeedStep accelerates on boost and decays 10x faster on release', () => {
  const boosted = computeTankSpeedStep(10.8, true, 0.5);
  assert.ok(boosted > 10.8 && boosted <= 20.52);

  const maxed = computeTankSpeedStep(10.8, true, 2.0);
  assert.equal(maxed, 20.52);

  const decayed = computeTankSpeedStep(20.52, false, 0.05);
  assert.ok(decayed < 20.52 && decayed >= 10.8);
});

test('stepCriticalDampedSpring3D converges smoothly toward target and snaps beyond 6m', () => {
  const step1 = stepCriticalDampedSpring3D(
    { x: 0, y: 0, z: 0 },
    { x: 2, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    8.0,
    0.016,
  );
  assert.ok(step1.position.x > 0 && step1.position.x < 2);
  assert.ok(step1.velocity.x > 0);

  // Beyond 6m (distanceSq > 36), snaps directly to target
  const snapped = stepCriticalDampedSpring3D(
    { x: 0, y: 0, z: 0 },
    { x: 10, y: 0, z: 0 },
    { x: 5, y: 0, z: 0 },
    8.0,
    0.016,
  );
  assert.equal(snapped.position.x, 10);
  assert.equal(snapped.velocity.x, 0);
});

test('stepTurretYaw interpolates across shortest angle wrap', () => {
  const next = stepTurretYaw(0, Math.PI / 2, 0.016);
  assert.ok(next > 0 && next < Math.PI / 2);
});

test('isPowerCoreReady triggers when all 4 factory parts are collected', () => {
  assert.equal(isPowerCoreReady(3, 4), false);
  assert.equal(isPowerCoreReady(4, 4), true);
});

test('evaluateStackingPadRecipe evaluates 1..8 crate stacks, Merged Crates, and Super Crate upgrade', () => {
  const singleRed = evaluateStackingPadRecipe([
    'red',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(singleRed.totalCrates, 1);
  assert.equal(singleRed.isMerged, false);
  assert.equal(singleRed.isSuper, false);
  assert.equal(singleRed.shapeKey, '1x1x1');
  assert.equal(singleRed.category, 'lite_weapon');

  const verticalBuddySuper = evaluateStackingPadRecipe([
    'red',
    'empty',
    'empty',
    'empty',
    'super',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(verticalBuddySuper.totalCrates, 2);
  assert.equal(verticalBuddySuper.isMerged, true);
  assert.equal(verticalBuddySuper.isSuper, true);
  assert.equal(verticalBuddySuper.shapeKey, '1x1x2');
  assert.equal(verticalBuddySuper.category, 'buddy_t1');
  assert.equal(verticalBuddySuper.spawnType, 'buddy');

  const fullCubeSuperTank = evaluateStackingPadRecipe([
    'red',
    'red',
    'red',
    'red',
    'red',
    'red',
    'red',
    'super',
  ]);
  assert.equal(fullCubeSuperTank.totalCrates, 8);
  assert.equal(fullCubeSuperTank.isMerged, true);
  assert.equal(fullCubeSuperTank.isSuper, true);
  assert.equal(fullCubeSuperTank.shapeKey, '2x2x2');
  assert.equal(fullCubeSuperTank.outputName, 'Tyrant Tank');
});

test('BUDDY_CLASSES defines all 7 Cerria classes with Ninja Katana crate slicer', () => {
  assert.equal(Object.keys(BUDDY_CLASSES).length, 7);
  assert.equal(BUDDY_CLASSES.Ninja.canSliceMergedCrates, true);
  assert.equal(BUDDY_CLASSES.Cyborg.vehicleResistant, true);
  assert.equal(BUDDY_CLASSES.SuperBuddie.canFly, true);
});

test('chooseNextPadSlotIndex strictly enforces [Q] build order slots and stops when pattern is full', () => {
  const oneCrate = ['red', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'] as const;
  assert.equal(chooseNextPadSlotIndex(oneCrate, '1x1x1'), -1);
  assert.equal(chooseNextPadSlotIndex(oneCrate, '2x1x1'), 1);
  assert.equal(chooseNextPadSlotIndex(oneCrate, '1x1x2'), 4);
  assert.equal(chooseNextPadSlotIndex(oneCrate, '2x2x1'), 1);
  assert.deepEqual(getBuildOrderAllowedSlots('2x1x2'), [0, 1, 4, 5]);
});

test('resolveCursorCommandTarget maps cursor crosshair onto Crate, Enemy, Base, or Tank orders', () => {
  const baseInput = {
    crates: [{ x: 0, z: 0 }],
    enemies: [{ x: 2, z: -15 }],
    emptyTanks: [{ x: -4, z: 14 }],
    blueBase: { x: 0, z: 22, padX: -6.2, padZ: 16.5 },
    redBase: { x: 0, z: -22, padX: 6.2, padZ: -16.5 },
    currentCommand: 'HARVEST' as const,
  };

  assert.equal(
    resolveCursorCommandTarget({ ...baseInput, cursorX: 0.5, cursorZ: 0.5 }).command,
    'HARVEST',
  );
  assert.equal(
    resolveCursorCommandTarget({ ...baseInput, cursorX: 2.2, cursorZ: -14.8 }).command,
    'ATTACK',
  );
  assert.equal(
    resolveCursorCommandTarget({ ...baseInput, cursorX: 0, cursorZ: 21 }).command,
    'DEFEND',
  );
  assert.equal(
    resolveCursorCommandTarget({ ...baseInput, cursorX: -4, cursorZ: 14 }).command,
    'MOUNT',
  );
});

test('getPropCollisionSpec classifies solid, pushable, and breakable Blitz props accurately', () => {
  const giantTank = getPropCollisionSpec('giant_tank', 1.0);
  assert.equal(giantTank.category, 'solid');
  assert.equal(giantTank.materialTag, 'metal');

  const tree = getPropCollisionSpec('tree_purple', 1.0);
  assert.equal(tree.category, 'solid');
  assert.equal(tree.materialTag, 'tree');

  const wheelbarrow = getPropCollisionSpec('wheelbarrow', 1.0);
  assert.equal(wheelbarrow.category, 'pushable');
  assert.equal(wheelbarrow.materialTag, 'metal');

  const barricade = getPropCollisionSpec('barricade', 1.0);
  assert.equal(barricade.category, 'pushable');
  assert.equal(barricade.materialTag, 'wood');
  assert.equal(barricade.destructible, true);

  const barrel = getPropCollisionSpec('explosive_barrel', 1.0);
  assert.equal(barrel.category, 'breakable');
  assert.equal(barrel.destructible, true);
});

test('resolveSolidCollision2D prevents penetration, slides along tangent, and bounces velocity', () => {
  const res = resolveSolidCollision2D(
    1.2,
    0,
    -10,
    4,
    0.8,
    0,
    0,
    1.0,
    0.4,
  );
  assert.equal(res.collided, true);
  // Pushed outside minDist (0.8 + 1.0 = 1.8)
  assert.ok(Math.hypot(res.x, res.z) >= 1.8);
  // Normal velocity reflected positive, tangential velocity preserved with slight slide friction
  assert.ok(res.vx > 0);
  assert.ok(res.vz > 3.0);
  assert.ok(res.impactSpeed >= 10);
});

test('computePushableImpulse2D transfers momentum and angular impulse to pushable props', () => {
  const res = computePushableImpulse2D(
    0,
    0,
    12,
    0,
    1.4,
    12,
    1.8,
    0.2,
    0,
    0,
    0.9,
    2.0,
    0.5,
  );
  assert.equal(res.collided, true);
  assert.ok(res.propVx > 8);
  assert.ok(res.impactSpeed > 10);
  assert.notEqual(res.angularImpulse, 0);
});

test('shouldShatterBreakableProp and canTriggerCollisionCooldown enforce shatter & 100ms cooldown', () => {
  assert.equal(shouldShatterBreakableProp('barricade', 4.0, true, 25), false);
  assert.equal(shouldShatterBreakableProp('barricade', 11.5, true, 25), true);
  assert.equal(shouldShatterBreakableProp('explosive_barrel', 8.0, true, 18), true);

  assert.equal(canTriggerCollisionCooldown(undefined, 1.0, 0.1), true);
  assert.equal(canTriggerCollisionCooldown(1.0, 1.05, 0.1), false);
  assert.equal(canTriggerCollisionCooldown(1.0, 1.12, 0.1), true);

  const audioLow = computeCollisionAudioParams(1.5, 0.5);
  const audioHigh = computeCollisionAudioParams(14.0, 0.5);
  assert.ok(audioHigh.volume > audioLow.volume);
  assert.ok(audioLow.playbackRate >= 0.9 && audioHigh.playbackRate <= 1.15);

  // Character on foot (`isVehicle = false`) stays silent on large/hard static objects (`isSmallPushable = false`),
  // and ONLY plays collision audio when pushing/sliding small movable objects (`isSmallPushable = true`)
  assert.equal(shouldPlayMoverCollisionSound(false, false, true, 5.0, 0.8), false);
  assert.equal(shouldPlayMoverCollisionSound(false, true, true, 2.5, 0.65), true);
  assert.equal(shouldPlayMoverCollisionSound(true, false, true, 5.0, 0.8), true);
});

test('evaluateBlitzFireballState and evaluateBlitzSmokePuffState match Blitz toon color ramps and expansion', () => {
  const fbStart = evaluateBlitzFireballState(0.0, 0.42, 1.0);
  const fbMid = evaluateBlitzFireballState(0.15, 0.42, 1.0);
  const fbEnd = evaluateBlitzFireballState(0.42, 0.42, 1.0);
  assert.equal(fbStart.colorHex, '#fff7c2');
  assert.ok(fbMid.radiusScale > fbStart.radiusScale * 2.5);
  assert.equal(fbEnd.colorHex, '#d92b2b');
  assert.equal(fbEnd.opacity, 0);

  const smokeStart = evaluateBlitzSmokePuffState(0.0);
  const smokeEnd = evaluateBlitzSmokePuffState(1.0);
  assert.equal(smokeStart.colorHex, '#ff7b00');
  assert.equal(smokeEnd.colorHex, '#3a3f4d');
  assert.equal(smokeEnd.opacity, 0);

  const schedule = computeMultiStageExplosionSchedule(4, 2.5);
  assert.equal(schedule.length, 4);
  assert.equal(schedule[0].delaySec, 0);
  assert.ok(schedule[3].delaySec > schedule[0].delaySec);
  assert.ok(schedule[3].scale > schedule[0].scale);
});

test('classifyDumpTruckMeshIsland removes concrete pipes and separates hydraulic vessel, tailgate, and 4 wheels', () => {
  // 3 Concrete pipes inside the cargo bed (tris=280)
  assert.equal(
    classifyDumpTruckMeshIsland(280, -0.69, 0.7, 0.4, 1.56, 1.89, 3.06),
    'pipe_remove',
  );
  assert.equal(
    classifyDumpTruckMeshIsland(280, -0.68, 0.71, -0.74, 0.42, 2.13, 3.3),
    'pipe_remove',
  );
  assert.equal(
    classifyDumpTruckMeshIsland(280, -0.7, 0.69, -0.36, 0.8, 1.01, 2.18),
    'pipe_remove',
  );

  // Main black dump vessel (tris=490) & rear tailgate (tris=26)
  assert.equal(
    classifyDumpTruckMeshIsland(490, -1.2, 1.2, -1.01, 1.09, -0.02, 4.26),
    'vessel',
  );
  assert.equal(
    classifyDumpTruckMeshIsland(26, -1.11, 1.11, 0.03, 1.03, 0.0, 0.2),
    'tailgate',
  );

  // 4 Rotating Wheels & Truck Cab
  assert.equal(
    classifyDumpTruckMeshIsland(1004, 0.82, 1.35, -2.04, -0.82, 4.17, 5.39),
    'wheel_fl',
  );
  assert.equal(
    classifyDumpTruckMeshIsland(1004, -1.35, -0.83, -2.04, -0.82, 0.68, 1.9),
    'wheel_rr',
  );
  assert.equal(
    classifyDumpTruckMeshIsland(432, -1.17, 1.16, -1.47, 0.89, 3.9, 6.46),
    'chassis',
  );
});

test('canLoadCrateIntoDumpTruck enforces 4-crate limit, blocks loading during hydraulic dump, and requires manual character loading one-by-one', () => {
  assert.equal(DUMP_TRUCK_MAX_CRATES, 4);
  assert.equal(canLoadCrateIntoDumpTruck(0, false, true), true);
  assert.equal(canLoadCrateIntoDumpTruck(3, false, true), true);
  assert.equal(canLoadCrateIntoDumpTruck(4, false, true), false);
  assert.equal(canLoadCrateIntoDumpTruck(2, true, true), false);
  // Automatic truck drive-over scoop is disabled (character must load one-by-one):
  assert.equal(canLoadCrateIntoDumpTruck(0, false, false), false);
});

test('evaluateDumpTruckHydraulicCycle animates lifting, peak crate release, and lowering back to idle', () => {
  const idle = evaluateDumpTruckHydraulicCycle(0, 1.45);
  assert.equal(idle.phase, 'idle');
  assert.equal(idle.vesselTiltRad, 0);

  const lifting = evaluateDumpTruckHydraulicCycle(0.3, 1.45);
  assert.equal(lifting.phase, 'lifting');
  assert.ok(lifting.vesselTiltRad > 0.2 && lifting.vesselTiltRad < 0.76);
  assert.ok(lifting.pistonExtension > 0.3);
  assert.equal(lifting.shouldReleaseCrates, false);

  const dumping = evaluateDumpTruckHydraulicCycle(0.7, 1.45);
  assert.equal(dumping.phase, 'dumping');
  assert.ok(dumping.vesselTiltRad >= 0.72);
  assert.ok(dumping.tailgateOpenRad > 0.7);
  assert.equal(dumping.shouldReleaseCrates, true);

  const lowering = evaluateDumpTruckHydraulicCycle(1.15, 1.45);
  assert.equal(lowering.phase, 'lowering');
  assert.ok(lowering.vesselTiltRad > 0 && lowering.vesselTiltRad < 0.6);

  const done = evaluateDumpTruckHydraulicCycle(1.45, 1.45);
  assert.equal(done.phase, 'idle');
  assert.equal(done.vesselTiltRad, 0);
  assert.equal(done.finished, true);
});

test('stepDumpTruckWheeledPhysics uses Ackermann wheeled steering (no tank pivot spin when stationary, curves only when rolling)', () => {
  // 1. Stationary truck: pressing steer turns front wheels (steerAngle > 0), but hullYaw does NOT spin in place!
  const stationaryTurn = stepDumpTruckWheeledPhysics(
    { forwardSpeed: 0, steerAngle: 0, hullYaw: 0 },
    { throttle: 0, steer: 1, boost: false },
    0.05,
  );
  assert.ok(stationaryTurn.steerAngle > 0.1, 'Front wheels should turn left');
  assert.equal(stationaryTurn.yawRate, 0, 'Stationary truck must not pivot-spin in place like a tank');
  assert.equal(stationaryTurn.hullYaw, 0, 'Hull yaw must remain 0 when stationary');

  // 2. Rolling forward + steering left: curves smoothly with positive yawRate and squat pitch
  const rollingForward = stepDumpTruckWheeledPhysics(
    { forwardSpeed: 8.5, steerAngle: 0.4, hullYaw: 0 },
    { throttle: 1, steer: 1, boost: false },
    0.05,
  );
  assert.ok(rollingForward.forwardSpeed > 8.5, 'Should accelerate forward');
  assert.ok(rollingForward.yawRate > 0.5, 'Should turn left along Ackermann arc while moving forward');
  assert.ok(rollingForward.hullYaw > 0, 'Hull yaw should advance while rolling');
  assert.ok(rollingForward.bodyPitchRad < 0, 'Accelerating should squat rear suspension');

  // 3. Coasting when throttle = 0: smoothly decelerates by rolling resistance instead of instant stop
  const coasting = stepDumpTruckWheeledPhysics(
    { forwardSpeed: 10.0, steerAngle: 0.25, hullYaw: 0.2 },
    { throttle: 0, steer: 0, boost: false },
    0.05,
  );
  assert.ok(coasting.forwardSpeed > 9.5 && coasting.forwardSpeed < 10.0, 'Should coast smoothly on tires');
  assert.ok(coasting.steerAngle < 0.25, 'Front wheels should self-center when steer is released');

  // 4. Reversing + steering left: inverts yawRate naturally like a real wheeled truck backing up
  const reversing = stepDumpTruckWheeledPhysics(
    { forwardSpeed: -4.5, steerAngle: 0.4, hullYaw: 0 },
    { throttle: -1, steer: 1, boost: false },
    0.05,
  );
  assert.ok(reversing.yawRate < -0.3, 'Reversing with left steer should swing nose right (negative yawRate)');
});

test('stepMilitaryBaseBoomBarrier opens to 90 degrees when a unit is within 8m of the gate and closes when clear', () => {
  // 1. Unit far away (12m > 8m): barrier stays closed at 0 rad
  const closed = stepMilitaryBaseBoomBarrier(0, 12.0, 0.05);
  assert.equal(closed.isOpen, false);
  assert.equal(closed.angleRad, 0);

  // 2. Unit approaches within 5.5m (< 8m): barrier smoothly lifts upward toward 90 deg (Math.PI / 2)
  let angle = 0;
  for (let i = 0; i < 30; i++) {
    const step = stepMilitaryBaseBoomBarrier(angle, 5.5, 0.05);
    assert.equal(step.isOpen, true);
    angle = step.angleRad;
  }
  assert.ok(angle > 1.5, 'Boom barrier should reach near 90 degrees when unit stays within 8m');

  // 3. Unit leaves (14m > 8m): barrier smoothly lowers back toward 0 rad
  const lowering = stepMilitaryBaseBoomBarrier(angle, 14.0, 0.1);
  assert.equal(lowering.isOpen, false);
  assert.ok(lowering.angleRad < angle, 'Boom barrier should lower when no unit is within 8m');
});

test('stepBuddyJumpPhysics launches character upward on jump, scales with class/crate, and lands cleanly', () => {
  // 1. Trigger jump from ground
  const launch = stepBuddyJumpPhysics(0, 0, true, true, 1.0, false, 0.05);
  assert.equal(launch.justJumped, true);
  assert.equal(launch.isGrounded, false);
  assert.ok(launch.jumpOffset > 0.35, 'Character should lift off the ground immediately');
  assert.ok(launch.vy > 7.5, 'Vertical velocity should be positive on jump');

  // 2. Carrying a crate reduces initial jump impulse slightly (0.86x)
  const crateLaunch = stepBuddyJumpPhysics(0, 0, true, true, 1.0, true, 0.05);
  assert.ok(crateLaunch.jumpOffset < launch.jumpOffset, 'Carrying a crate should slightly lower jump height');

  // 3. Simulate full jump arc until touchdown
  let offset = launch.jumpOffset;
  let vy = launch.vy;
  let grounded: boolean = launch.isGrounded;
  let peakHeight = offset;
  let landed = false;
  for (let i = 0; i < 40; i++) {
    const step = stepBuddyJumpPhysics(offset, vy, grounded, false, 1.0, false, 0.03);
    offset = step.jumpOffset;
    vy = step.vy;
    grounded = step.isGrounded;
    if (offset > peakHeight) peakHeight = offset;
    if (step.justLanded) {
      landed = true;
      break;
    }
  }
  assert.ok(peakHeight > 1.5 && peakHeight < 2.2, `Expected peak jump height ~1.77m, got ${peakHeight}`);
  assert.equal(landed, true, 'Character should land back on the ground');
  assert.equal(offset, 0);
  assert.equal(grounded, true);
});

test('evaluateBuddyMeleeStrike resolves Cerria unarmed punches and front kicks with knockback', () => {
  // Character at (0, 0) facing East (yaw = 0 -> fwd = (+1, 0))
  // 1. Unarmed punch against enemy 1.8m in front
  const punchHit = evaluateBuddyMeleeStrike(0, 0, 0, 1.8, 0.2, 0.65, 'punch');
  assert.equal(punchHit.hit, true);
  assert.equal(punchHit.damage, 8);
  assert.ok(punchHit.knockbackVx > 6.5, 'Punch should knock target forward along facing direction');

  // 2. Unarmed punch misses target behind character (-1.6m)
  const punchBehind = evaluateBuddyMeleeStrike(0, 0, 0, -1.6, 0, 0.65, 'punch');
  assert.equal(punchBehind.hit, false);

  // 3. Cerria front kick punts crate 2.2m in front with strong forward velocity & upward hop
  const kickCrate = evaluateBuddyMeleeStrike(0, 0, 0, 2.2, 0, 0.65, 'kick');
  assert.equal(kickCrate.hit, true);
  assert.equal(kickCrate.damage, 14);
  assert.ok(kickCrate.knockbackVx > 15.0, 'Kick should launch crate at high speed');
  assert.ok(kickCrate.upwardHopVy > 4.5, 'Kick should impart upward hop impulse');
});

test('evaluateStackingPadRecipe supports Skyshield Turret (2x1x1 Rare), Dump Truck (2x2x1), and Legend Fighter Plane (2x2x2 Legend)', () => {
  // 2x1x1 with Rare ('super') crate -> Skyshield 35mm Turret
  const skyshieldRecipe = evaluateStackingPadRecipe([
    'red',
    'super',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(skyshieldRecipe.shapeKey, '2x1x1');
  assert.equal(skyshieldRecipe.spawnType, 'skyshield');
  assert.equal(skyshieldRecipe.outputName, 'Skyshield 35mm Turret');

  // 2x2x1 (4 flat crates) -> Blitz Dump Truck
  const dumpTruckRecipe = evaluateStackingPadRecipe([
    'red',
    'red',
    'red',
    'red',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(dumpTruckRecipe.shapeKey, '2x2x1');
  assert.equal(dumpTruckRecipe.spawnType, 'truck');
  assert.equal(dumpTruckRecipe.outputName, 'Blitz Dump Truck');

  // 2x2x2 with Legend ('legend') crate -> Blitz Fighter Plane
  const legendPlaneRecipe = evaluateStackingPadRecipe([
    'red',
    'red',
    'red',
    'red',
    'red',
    'red',
    'super',
    'legend',
  ]);
  assert.equal(legendPlaneRecipe.shapeKey, '2x2x2');
  assert.equal(legendPlaneRecipe.isLegend, true);
  assert.equal(legendPlaneRecipe.spawnType, 'plane');
  assert.equal(legendPlaneRecipe.outputName, 'Blitz Fighter Plane');
});

test('getNextOwnedBuddyForSwap strictly swaps ONLY among characters built/owned by the same player (max 4 per commander)', () => {
  assert.equal(MAX_CHARACTERS_PER_COMMANDER, 4);
  assert.equal(canCommanderBuildCharacter(3), true);
  assert.equal(canCommanderBuildCharacter(4), false);

  const squad = [
    { id: 'blue-p1-0', team: 'blue' as const, ownerCommanderId: 0, hp: 100 },
    { id: 'blue-p2-0', team: 'blue' as const, ownerCommanderId: 1, hp: 100 },
    { id: 'blue-p1-1', team: 'blue' as const, ownerCommanderId: 0, hp: 100 },
    { id: 'blue-p3-0', team: 'blue' as const, ownerCommanderId: 2, hp: 100 },
    { id: 'blue-p1-dead', team: 'blue' as const, ownerCommanderId: 0, hp: 0 },
  ];

  // Player 1 (commanderId = 0) pressing [Tab] must ONLY cycle between blue-p1-0 and blue-p1-1, never hijacking P2 or P3!
  const swap1 = getNextOwnedBuddyForSwap(squad, 'blue', 0, 'blue-p1-0');
  assert.equal(swap1?.id, 'blue-p1-1');

  const swap2 = getNextOwnedBuddyForSwap(squad, 'blue', 0, 'blue-p1-1');
  assert.equal(swap2?.id, 'blue-p1-0');
});

test('4v4 Online Matchmaking starts at min 2v2 (4 players) with AI bots and supports live Hot-Join AI replacement', () => {
  assert.equal(canStartMatchmaking4v4(1, 2), false);
  assert.equal(canStartMatchmaking4v4(2, 2), true);

  const lobby = createMatchmaking4v4State(2, 2);
  assert.equal(lobby.matchStarted, true);
  assert.equal(lobby.blueCommanders.filter((c) => c.controller === 'human').length, 2);
  assert.equal(lobby.blueCommanders.filter((c) => c.controller === 'ai').length, 2);
  assert.equal(lobby.redCommanders.filter((c) => c.controller === 'human').length, 2);
  assert.equal(lobby.redCommanders.filter((c) => c.controller === 'ai').length, 2);

  // Hot-join a new human player into Blue team -> immediately replaces P3 [AI Bot] (commanderId = 2)
  const hot1 = hotJoinReplaceAiCommander(lobby, 'blue', 42.5);
  assert.equal(hot1.replacedSlot?.team, 'blue');
  assert.equal(hot1.replacedSlot?.commanderId, 2);
  assert.equal(hot1.replacedSlot?.controller, 'human');
  assert.equal(
    hot1.updatedState.blueCommanders.filter((c) => c.controller === 'human').length,
    3,
  );
  assert.equal(
    hot1.updatedState.blueCommanders.filter((c) => c.controller === 'ai').length,
    1,
  );
});

test('evaluateBuiltBuddySmartAiDecision prioritizes delivering to owner pad, crafting, healing, and unarmed progression', () => {
  // 1. Carrying a crate -> deliver to owner's personal Stacking Pad
  const deliver = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Infuntry',
    weaponId: 'unarmed',
    carryingCrate: true,
    hp: 100,
    maxHp: 100,
    commandMode: 'HARVEST',
    ownerBuildOrder: 'AUTO',
    ownerPadHasSpace: true,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: true,
    ownerAliveBuddyCount: 1,
    ownerHasBuiltTurret: false,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: null,
    nearestEnemyDist: 30,
    nearestFreeCrateDist: 10,
    nearestGroundWeaponDist: null,
    nearestEmptyVehicleDist: null,
  });
  assert.equal(deliver.action, 'DELIVER_TO_OWNER_PAD');
  assert.equal(deliver.recommendedBuildOrder, '1x1x1');

  // 2. Medic near wounded ally -> heals ally
  const medicHeal = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Medic',
    weaponId: 'pistol',
    carryingCrate: false,
    hp: 110,
    maxHp: 110,
    commandMode: 'HARVEST',
    ownerBuildOrder: '1x1x2',
    ownerPadHasSpace: true,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: false,
    ownerAliveBuddyCount: 2,
    ownerHasBuiltTurret: false,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: 8.5,
    nearestEnemyDist: 35,
    nearestFreeCrateDist: 12,
    nearestGroundWeaponDist: null,
    nearestEmptyVehicleDist: null,
  });
  assert.equal(medicHeal.action, 'HEAL_WOUNDED_ALLY');
});

test('getPropCollisionSpec covers all newly integrated Harbor, Construction, Base, and Power Plant GLB props', () => {
  assert.equal(getPropCollisionSpec('forklift', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('tank_1b', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('pipe_cluster_1b', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('giant_pipe_1b', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('concrete_pipe', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('h_beam', 1.0).category, 'solid');
  assert.equal(getPropCollisionSpec('concrete_fence_1b', 1.0).destructible, true);
  assert.equal(getPropCollisionSpec('barrel_1c', 1.0).category, 'pushable');
  assert.equal(getPropCollisionSpec('fuel_cell', 1.0).category, 'pushable');
  assert.equal(getPropCollisionSpec('circuit_module', 1.0).category, 'pushable');
  assert.equal(getPropCollisionSpec('pallet_1a', 1.0).category, 'none');
  assert.equal(getPropCollisionSpec('pallet_1a', 1.0).materialTag, 'wood');
});

test('resolveSolidObbCollision2D and pointInObb2D accurately resolve rotated rectangular building, container, and vehicle hull collisions', () => {
  // 1. Exterior hit on +X face of an unrotated OBB (halfX = 5, halfZ = 3)
  const hitFace = resolveSolidObbCollision2D(5.8, 0.5, -6.0, 1.0, 1.5, 0, 0, 5.0, 3.0, 0, 0.25);
  assert.equal(hitFace.collided, true);
  assert.ok(Math.abs(hitFace.x - 6.5) < 0.005);
  assert.ok(Math.abs(hitFace.normalX - 1.0) < 1e-6);
  assert.ok(hitFace.vx > 0);

  // 2. Rotated OBB (rotY = Math.PI / 2 swaps world X/Z extents so local halfZ = 3.0 lies along world X)
  const hitRot = resolveSolidObbCollision2D(3.8, 0.0, -5.0, 0.0, 1.2, 0, 0, 5.0, 3.0, Math.PI / 2, 0.25);
  assert.equal(hitRot.collided, true);
  assert.ok(Math.abs(hitRot.x - 4.2) < 0.005);

  // 3. Point inside OBB check for projectile collisions
  assert.equal(pointInObb2D(2.5, 4.5, 0, 0, 5.0, 3.0, Math.PI / 2, 0.2), true);
  assert.equal(pointInObb2D(3.5, 0.0, 0, 0, 5.0, 3.0, Math.PI / 2, 0.2), false);
});

test('A* pathfinding uses binary heap with tie-breaking towards lower h, Manhattan (4-way) & Octile (8-way) heuristics, and expands >=40% fewer tiles than blind search', () => {
  // 1. Binary heap orders by lowest f = g + h, breaking ties on f towards lower h
  const heap = new AStarBinaryHeap();
  heap.push({ idx: 1, g: 4, h: 6, f: 10 });
  heap.push({ idx: 2, g: 7, h: 3, f: 10 }); // Same f = 10, lower h = 3 -> must pop first!
  heap.push({ idx: 3, g: 2, h: 5, f: 7 });  // Lowest f = 7 -> pops very first!

  assert.equal(heap.pop()?.idx, 3);
  assert.equal(heap.pop()?.idx, 2, 'Tie on f = 10 must be broken towards lower h (h = 3 before h = 6)');
  assert.equal(heap.pop()?.idx, 1);

  // 2. Manhattan (4-way) and Octile (8-way) heuristics never overestimate true grid distance
  assert.equal(computeManhattanHeuristic(2, 3, 7, 9), 11);
  const octile = computeOctileHeuristic(0, 0, 3, 4);
  assert.ok(Math.abs(octile - (4 + (Math.SQRT2 - 1) * 3)) < 1e-6);

  // 3. Maze with perimeter wall & gate: A* reconstructs optimal shortest path from parent links
  //    and expands >40% fewer tiles than a blind search!
  const grid = createAStarNavGrid(-30, 30, -30, 30, 1.5); // 40x40 = 1600 tiles
  // Build a wall from x = -30 to x = +10 across z = 0 so the only gate opening is at x > +10
  rasterizeObbObstacleToNavGrid(grid, -10.0, 0.0, 20.0, 0.75, 0, 0.45);
  rasterizeCircleObstacleToNavGrid(grid, 14.0, -7.5, 2.2, 0.35);

  const path4Way = findPathAStar(grid, -12, -15, -12, 15, { allowDiagonal: false });
  assert.equal(path4Way.reachedGoal, true, '4-way Manhattan A* must find path around wall through gate');
  assert.ok(path4Way.waypoints.length > 15);

  const path8Way = findPathAStar(grid, -12, -15, -12, 15, { allowDiagonal: true });
  assert.equal(path8Way.reachedGoal, true, '8-way Octile A* must find path around wall through gate');
  assert.ok(
    path8Way.totalCost < path4Way.totalCost,
    `8-way Octile path cost (${path8Way.totalCost.toFixed(2)}) should be shorter than 4-way Manhattan cost (${path4Way.totalCost.toFixed(2)})`,
  );
  // Verify intermediate waypoints pass around the wall through the gate at x > 10.0
  const gatePassWaypoint = path8Way.waypoints.find((p) => Math.abs(p.z) < 2.0);
  assert.ok(gatePassWaypoint && gatePassWaypoint.x > 10.0, 'Path must route through the open gate at x > 10.0');

  // Verify A* heuristic steering expands significantly fewer tiles than unguided search
  assert.ok(
    path8Way.expandedCount < 650,
    `Expected A* to expand far fewer tiles than blind search on 1600-tile grid, expanded ${path8Way.expandedCount}`,
  );
});

test('Large structures (turbine, crane, buildings, giant tanks/pipes) never wobble/jiggle on shot while small dynamic props use Cerria shootImpulse', () => {
  const unshakeableLargeTypes = [
    'turbine',
    'crane',
    'chimney',
    'giant_tank',
    'giant_pipe',
    'giant_pipe_1b',
    'pipe_cluster',
    'pipe_cluster_1b',
    'tank_1a',
    'tank_1b',
    'forklift',
    'h_beam',
    'concrete_pipe',
    'dump_truck',
    'power_core',
    'shipping_container',
    'concrete_fence',
    'concrete_fence_1b',
    'blue_hq',
    'red_hq',
    'blue_barracks',
    'blue_hangar',
  ] as const;

  for (const propType of unshakeableLargeTypes) {
    const spec = getPropCollisionSpec(propType);
    assert.equal(spec.canJiggleOnHit, false, `${propType} must NOT jiggle/wobble when shot or collided`);
    assert.equal(spec.shootImpulse, 0, `${propType} must have shootImpulse === 0`);
  }

  // Dynamic small/medium props match CERRIA bundled shootImpulse values (10, 6, 5, 4) and allow hit jiggle
  assert.equal(getPropCollisionSpec('wheelbarrow').shootImpulse, 10);
  assert.equal(getPropCollisionSpec('wheelbarrow').canJiggleOnHit, true);
  assert.equal(getPropCollisionSpec('pallet_1a').shootImpulse, 6);
  assert.equal(getPropCollisionSpec('barrel_1c').shootImpulse, 5);
  assert.equal(getPropCollisionSpec('barricade').shootImpulse, 5);
  assert.equal(getPropCollisionSpec('crate_wood').shootImpulse, 5);
  assert.equal(getPropCollisionSpec('traffic_cone').shootImpulse, 4);
  assert.equal(getPropCollisionSpec('traffic_cone').canJiggleOnHit, true);
  assert.equal(getPropCollisionSpec('recycle_bin').shootImpulse, 4);
  assert.equal(getPropCollisionSpec('explosive_barrel').canJiggleOnHit, true);
});

test('Hit-reaction pose, stun star spin, 4-part tank recoil, emissive flash, and explosion audio ducking formulas', () => {
  // 1. Directional hit reaction: peak at t = 0.10s (timer = 0.50s out of 0.60s)
  const playerPeak = evaluateBlitzHitReactionPose(0.50, 0.60, 0, 1, true);
  const enemyPeak = evaluateBlitzHitReactionPose(0.50, 0.60, 0, 1, false);
  assert.ok(Math.abs(playerPeak.hopY - 0.05) < 1e-4);
  assert.ok(Math.abs(enemyPeak.hopY - 0.10) < 1e-4);
  assert.ok(Math.abs(enemyPeak.rotX) > Math.abs(playerPeak.rotX));

  // 2. StunEffect: 1.5s duration, 2 full turns (4*PI rad), pop-in/shrink-out scale
  const stunMid = evaluateBlitzStunEffectState(0.75, 1.5);
  assert.equal(stunMid.active, true);
  assert.equal(stunMid.scale, 1.0);
  assert.ok(Math.abs(stunMid.rotationZ - Math.PI * 2) < 1e-4);
  assert.equal(evaluateBlitzStunEffectState(0, 1.5).active, false);

  // 3. 4-part tank recoil pose
  const recoilPeak = evaluateBlitzTankShotRecoilPose(0.20, 0.24);
  assert.ok(recoilPeak.turretSlideBack > 0.14);
  assert.ok(recoilPeak.barrelSlideBack > 0.14);
  assert.ok(recoilPeak.bodyLiftY > 0.04);
  assert.ok(recoilPeak.cameraKick > 0.10);

  // 4. Emissive yellow hit flash (quadratic decay over 0.15s)
  assert.equal(evaluateBlitzEmissiveHitFlash(0.15, 0.15), 1.0);
  assert.ok(Math.abs(evaluateBlitzEmissiveHitFlash(0.075, 0.15) - 0.25) < 1e-6);

  // 5. Multi-explosion audio ducking within 350ms window (1.0 -> 0.85 -> 0.72 -> 0.60)
  const d1 = computeExplosionDucking(1000, []);
  assert.equal(d1.duckingGain, 1.0);
  const d2 = computeExplosionDucking(1100, d1.updatedTimestampsMs);
  assert.equal(d2.duckingGain, 0.85);
  const d3 = computeExplosionDucking(1200, d2.updatedTimestampsMs);
  assert.equal(d3.duckingGain, 0.72);
  const d4 = computeExplosionDucking(1300, d3.updatedTimestampsMs);
  assert.equal(d4.duckingGain, 0.60);
});

test('castMuzzleRaycast3D casts up to 100 units, skips shooter via layer mask, picks closest hit with point & surface normal, and locks onto enemy character, vehicle, or Skyshield', () => {
  assert.equal(RAYCAST_MAX_DISTANCE, 100.0);
  assert.equal(RAYCAST_LAYERS.DEFAULT_MUZZLE_MASK & RAYCAST_LAYERS.SHOOTER, 0);

  const origin = { x: 0, y: 1.5, z: 0 };
  const dir = { x: 1, y: 0, z: 0 };

  const colliders: RaycastCollider3D[] = [
    // 1. Shooter at t = 0..1 (MUST be skipped by layerMask & shooterId!)
    {
      id: 'player_1',
      layer: RAYCAST_LAYERS.SHOOTER,
      targetKind: 'enemy_character',
      label: 'Shooter',
      shape: 'cylinder',
      center: { x: 0.5, y: 1.5, z: 0 },
      radius: 1.0,
      halfExtents: { x: 1, y: 1.2, z: 1 },
    },
    // 2. Enemy Character at x = 15 (radius 1 -> hit at x = 14, normal = (-1, 0, 0))
    {
      id: 'enemy_commando',
      layer: RAYCAST_LAYERS.ENEMY_CHARACTER,
      targetKind: 'enemy_character',
      label: 'Enemy Commando',
      shape: 'cylinder',
      center: { x: 15, y: 1.5, z: 0 },
      radius: 1.0,
      halfExtents: { x: 1.0, y: 1.2, z: 1.0 },
    },
    // 3. Vehicle OBB farther behind at x = 30 (should lose to closer Enemy Character at x = 15)
    {
      id: 'veh_tank_2',
      layer: RAYCAST_LAYERS.VEHICLE,
      targetKind: 'vehicle',
      label: 'Blitz Battle Tank',
      shape: 'obb',
      center: { x: 30, y: 1.5, z: 0 },
      halfExtents: { x: 2.5, y: 1.4, z: 1.7 },
      rotY: 0,
    },
    // 4. Skyshield Turret at x = 110 (> 100 maxDistance -> out of range!)
    {
      id: 'skyshield_far',
      layer: RAYCAST_LAYERS.SKYSHIELD,
      targetKind: 'skyshield',
      label: 'Far Skyshield',
      shape: 'cylinder',
      center: { x: 110, y: 2.5, z: 0 },
      radius: 2.0,
      halfExtents: { x: 2.0, y: 2.8, z: 2.0 },
    },
  ];

  // Case A: Closest hit is Enemy Character at x = 14 (shooter at x = 0.5 is skipped!)
  const hitEnemy = castMuzzleRaycast3D(origin, dir, colliders, {
    maxDistance: 100,
    layerMask: RAYCAST_LAYERS.DEFAULT_MUZZLE_MASK,
    shooterId: 'player_1',
  });
  assert.equal(hitEnemy.hit, true);
  assert.equal(hitEnemy.colliderId, 'enemy_commando');
  assert.equal(hitEnemy.targetKind, 'enemy_character');
  assert.equal(hitEnemy.isTargetLocked, true, 'Must lock onto enemy character');
  assert.ok(Math.abs(hitEnemy.distance - 14.0) < 1e-4);
  assert.ok(Math.abs(hitEnemy.point.x - 14.0) < 1e-4);
  assert.ok(Math.abs(hitEnemy.normal.x - -1.0) < 1e-4);

  // Case B: Remove enemy -> closest hit is Vehicle OBB at x = 27.5 (30 - 2.5) with normal (-1, 0, 0) & Target Lock
  const hitVehicle = castMuzzleRaycast3D(
    origin,
    dir,
    colliders.filter((c) => c.id !== 'enemy_commando'),
  );
  assert.equal(hitVehicle.hit, true);
  assert.equal(hitVehicle.colliderId, 'veh_tank_2');
  assert.equal(hitVehicle.targetKind, 'vehicle');
  assert.equal(hitVehicle.isTargetLocked, true, 'Must lock onto vehicle');
  assert.ok(Math.abs(hitVehicle.distance - 27.5) < 1e-4);
  assert.ok(Math.abs(hitVehicle.normal.x - -1.0) < 1e-4);

  // Case C: Skyshield Turret within 100 units locks on, while Skyshield at 110 units is beyond maxDistance = 100
  const missFar = castMuzzleRaycast3D(
    origin,
    dir,
    colliders.filter((c) => c.id === 'skyshield_far'),
  );
  assert.equal(missFar.hit, false);
  assert.equal(missFar.distance, 100);
  assert.equal(missFar.isTargetLocked, false);

  const hitSkyshield = castMuzzleRaycast3D(origin, dir, [
    {
      id: 'skyshield_red_0',
      layer: RAYCAST_LAYERS.SKYSHIELD,
      targetKind: 'skyshield',
      team: 'red',
      label: 'Skyshield 35mm Turret',
      shape: 'cylinder',
      center: { x: 42, y: 2.5, z: 0 },
      radius: 2.0,
      halfExtents: { x: 2.0, y: 2.8, z: 2.0 },
    },
  ]);
  assert.equal(hitSkyshield.hit, true);
  assert.equal(hitSkyshield.targetKind, 'skyshield');
  assert.equal(hitSkyshield.isTargetLocked, true, 'Must lock onto enemy Red Skyshield turret');
  assert.ok(Math.abs(hitSkyshield.distance - 40.0) < 1e-4);

  // Case D: Friendly ('blue') Skyshields, friendly vehicles, and friendly Buddy units are NEVER locked onto!
  const friendlyIgnored = castMuzzleRaycast3D(
    origin,
    dir,
    [
      {
        id: 'skyshield_blue_0',
        layer: RAYCAST_LAYERS.SKYSHIELD,
        targetKind: 'skyshield',
        team: 'blue',
        label: 'Friendly Blue Skyshield',
        shape: 'cylinder',
        center: { x: 10, y: 2.5, z: 0 },
        radius: 2.0,
        halfExtents: { x: 2.0, y: 2.8, z: 2.0 },
      },
      {
        id: 'ally_buddy_2',
        layer: RAYCAST_LAYERS.ENEMY_CHARACTER,
        targetKind: 'enemy_character',
        team: 'blue',
        label: 'Friendly Blue Buddy',
        shape: 'cylinder',
        center: { x: 18, y: 1.5, z: 0 },
        radius: 1.0,
        halfExtents: { x: 1.0, y: 1.2, z: 1.0 },
      },
      {
        id: 'ally_tank_1',
        layer: RAYCAST_LAYERS.VEHICLE,
        targetKind: 'vehicle',
        team: 'blue',
        label: 'Friendly Blue Tank',
        shape: 'obb',
        center: { x: 25, y: 1.5, z: 0 },
        halfExtents: { x: 2.5, y: 1.4, z: 1.7 },
        rotY: 0,
      },
    ],
    { shooterTeam: 'blue' },
  );
  assert.equal(friendlyIgnored.hit, false, 'Must skip friendly Skyshield, friendly Buddy, and friendly vehicle');
  assert.equal(friendlyIgnored.isTargetLocked, false, 'Must NEVER lock onto friendly team targets');
});

test('Modern Stylized 3D Tactical Arcade multi-layer Web Audio synthesis spec matches Skyshield, Fighter Jet BRRRT, Bazooka, Explosion, Firearm, and Master Bus requirements', () => {
  const spec = getTacticalAudioSpec();

  // 1. Skyshield Anti-Drone System (C-RAM / Rapid AA Turret)
  assert.equal(spec.skyshield.radarLockChirpStartHz, 1400);
  assert.equal(spec.skyshield.radarLockChirpEndHz, 1800);
  assert.equal(spec.skyshield.radarLockChirpDurationSec, 0.04);
  assert.equal(spec.skyshield.radarLockChirpRepeats, 2);
  assert.equal(spec.skyshield.servoStartHz, 120);
  assert.equal(spec.skyshield.servoEndHz, 220);
  assert.ok(spec.skyshield.burstIntervalMs >= 35 && spec.skyshield.burstIntervalMs <= 45);
  assert.equal(spec.skyshield.shotPunchStartHz, 260);
  assert.equal(spec.skyshield.shotPunchEndHz, 70);
  assert.equal(spec.skyshield.shotPunchDurationSec, 0.03);
  assert.equal(spec.skyshield.shotNoiseBandpassHz, 1400);
  assert.equal(spec.skyshield.shotNoiseQ, 3.0);
  assert.equal(spec.skyshield.shotNoiseDurationSec, 0.035);
  assert.equal(spec.skyshield.flakSubStartHz, 110);
  assert.equal(spec.skyshield.flakSubEndHz, 40);
  assert.equal(spec.skyshield.flakSubDurationSec, 0.12);
  assert.equal(spec.skyshield.flakSnapBandpassHz, 900);

  // 2. Fighter Jet Strafe & Rotary Cannon "BRRRT"
  assert.ok(spec.fighterJet.lfoRateHz >= 55 && spec.fighterJet.lfoRateHz <= 65);
  assert.equal(spec.fighterJet.coreOscHz, 130);
  assert.equal(spec.fighterJet.noiseBandpassHz, 650);
  assert.equal(spec.fighterJet.noiseQ, 2.0);
  assert.ok(spec.fighterJet.burstDurationSec >= 0.35 && spec.fighterJet.burstDurationSec <= 0.5);
  assert.equal(spec.fighterJet.dopplerStartHz, 250);
  assert.equal(spec.fighterJet.dopplerPeakHz, 900);
  assert.equal(spec.fighterJet.dopplerEndHz, 200);

  // 3. Bazooka Launcher
  assert.equal(spec.bazookaLaunch.subStartHz, 180);
  assert.equal(spec.bazookaLaunch.subEndHz, 45);
  assert.equal(spec.bazookaLaunch.subDurationSec, 0.15);
  assert.equal(spec.bazookaLaunch.whooshStartHz, 1200);
  assert.equal(spec.bazookaLaunch.whooshEndHz, 300);
  assert.equal(spec.bazookaLaunch.whooshQ, 2.5);

  // 4. Bazooka & Tank Projectile Explosions
  assert.equal(spec.tacticalExplosion.subStartHz, 90);
  assert.equal(spec.tacticalExplosion.subEndHz, 25);
  assert.equal(spec.tacticalExplosion.durationSec, 0.45);
  assert.equal(spec.tacticalExplosion.rumbleLowPassStartHz, 800);
  assert.equal(spec.tacticalExplosion.rumbleLowPassEndHz, 80);
  assert.equal(spec.tacticalExplosion.usesSoftClipWaveShaper, true);

  // 5. Pistol & Assault Rifle
  assert.equal(spec.firearm.punchStartHz, 300);
  assert.equal(spec.firearm.punchEndHz, 60);
  assert.equal(spec.firearm.punchDurationSec, 0.05);
  assert.equal(spec.firearm.noiseDurationSec, 0.06);
  assert.equal(spec.firearm.noiseLowPassHz, 1800);

  // 6. Master Audio Bus
  assert.equal(spec.masterBus.lowPassCutoffHz, 4500);
});

test('Build box / stacking pad SFX and distant world sounds are strictly muted (gain === 0) when player is outside the base', () => {
  const blueHqX = 0.0;
  const blueHqZ = 86.0;
  const bluePad0X = -16.5;
  const bluePad0Z = 75.5;
  const redHqX = 0.0;
  const redHqZ = -86.0;
  const redPad0X = 16.5;
  const redPad0Z = -75.5;

  // 1. Player outside both bases (e.g. center of map at (0, 0) or outside Blue base gate at (0, 52)):
  //    Build box sounds from Blue pads and Red pads MUST be 100% silent (gain === 0)!
  assert.equal(isListenerInsideBasePerimeter(0, 0, blueHqX, blueHqZ), false);
  assert.equal(isListenerInsideBasePerimeter(0, 52, blueHqX, blueHqZ), false);
  assert.equal(
    computeBuildBoxAudioGain(0, 0, bluePad0X, bluePad0Z, blueHqX, blueHqZ, false),
    0,
  );
  assert.equal(
    computeBuildBoxAudioGain(0, 52, bluePad0X, bluePad0Z, blueHqX, blueHqZ, true),
    0,
  );
  assert.equal(
    computeBuildBoxAudioGain(0, 75.5, redPad0X, redPad0Z, redHqX, redHqZ, false),
    0,
  );

  // 2. Player inside Blue base standing right next to their own pad (-16.5, 75.5): full gain = 1.0
  assert.equal(isListenerInsideBasePerimeter(-16.5, 75.5, blueHqX, blueHqZ), true);
  assert.equal(
    computeBuildBoxAudioGain(-16.5, 75.5, bluePad0X, bluePad0Z, blueHqX, blueHqZ, true),
    1.0,
  );

  // 3. Player inside Blue base at Pad 0 (-16.5, 75.5), while AI Commander 3 crafts at far Pad 3 (+16.5, 75.5 -> 33m away > 16m):
  //    Distant AI pad even inside the same base is muted (gain === 0), and nearby AI pad is attenuated (<= 0.45)
  assert.equal(
    computeBuildBoxAudioGain(-16.5, 75.5, 16.5, 75.5, blueHqX, blueHqZ, false),
    0,
  );
  const nearbyAiPadGain = computeBuildBoxAudioGain(-8.0, 75.5, -5.5, 75.5, blueHqX, blueHqZ, false);
  assert.ok(nearbyAiPadGain > 0 && nearbyAiPadGain <= 0.45);

  // 4. Generic 3D spatial audio distance attenuation (quadratic roll-off and strict cutoff beyond maxDistance)
  assert.equal(computeSpatialAudioGain(0, 0, 2, 0, 20, 4), 1.0);
  assert.equal(computeSpatialAudioGain(0, 0, 20, 0, 20, 4), 0.0);
  assert.equal(computeSpatialAudioGain(0, 0, 35, 0, 20, 4), 0.0);
  const midGain = computeSpatialAudioGain(0, 0, 12, 0, 20, 4); // halfway between 4 and 20 -> (1 - 0.5)^2 = 0.25
  assert.ok(Math.abs(midGain - 0.25) < 1e-6);
});

test('getWeaponProjectileVisualSpec sizes every projectile strictly smaller than its weapon barrel bore and scales monotonically from Pistol to Tank Cannon', () => {
  const pistol = getWeaponProjectileVisualSpec('BlitzPistol');
  const rifle = getWeaponProjectileVisualSpec('BlitzAssaultRifle');
  const planeGatling = getWeaponProjectileVisualSpec('PlaneGatling');
  const skyshield = getWeaponProjectileVisualSpec('Skyshield35mm');
  const bazooka = getWeaponProjectileVisualSpec('Bazooka');
  const tankCannon = getWeaponProjectileVisualSpec('TankCannon');

  // 1. Every projectile's cross-sectional diameter must fit inside its weapon's barrel outer diameter
  for (const spec of [pistol, rifle, planeGatling, skyshield, bazooka, tankCannon]) {
    assert.ok(spec.diameter > 0 && spec.diameter < spec.barrelOuterDiameter);
    assert.ok(spec.length > spec.diameter);
  }

  // 2. Monotonic caliber & length scaling from smallest handheld weapon to largest heavy cannon
  assert.ok(pistol.diameter < rifle.diameter);
  assert.ok(rifle.diameter < planeGatling.diameter);
  assert.ok(planeGatling.diameter < skyshield.diameter);
  assert.ok(skyshield.diameter < bazooka.diameter);
  assert.ok(bazooka.diameter < tankCannon.diameter);

  assert.ok(pistol.length < rifle.length);
  assert.ok(rifle.length < planeGatling.length);
  assert.ok(planeGatling.length < skyshield.length);
  assert.ok(skyshield.length < bazooka.length);
  assert.ok(bazooka.length < tankCannon.length);

  // 3. Correct 3D GLB shell template mapping
  assert.equal(pistol.shellKind, 'fodder');
  assert.equal(rifle.shellKind, 'fodder');
  assert.equal(planeGatling.shellKind, 'fodder');
  assert.equal(skyshield.shellKind, 'player');
  assert.equal(bazooka.shellKind, 'boss');
  assert.equal(tankCannon.shellKind, 'player');
});

test('createFixedObjectPool preallocates peak count up front, resets fields on spawn, marks inactive on death without destroying, recycles 14 slots, and logs a warning on exhaustion', () => {
  assert.equal(DEFAULT_BULLET_LANE_POOL_SIZE, 14);
  assert.equal(POOL_PEAK_CAPACITIES.bulletLane, 14);
  assert.ok(POOL_PEAK_CAPACITIES.bullets >= 14);

  // 1. Verify 14-slot pooled lane recycles the exact same 14 preallocated instances with 0 runtime allocations
  const sim = simulatePooledVsUnpooledBulletLane(140, DEFAULT_BULLET_LANE_POOL_SIZE);
  assert.equal(sim.poolCapacity, 14);
  assert.equal(sim.pooledPreallocatedSlots, 14);
  assert.equal(sim.pooledRuntimeAllocations, 0);
  assert.equal(sim.pooledGarbageDiscarded, 0);
  assert.equal(sim.pooledGcPauseStalls, 0);
  assert.equal(sim.pooledUniqueSlotsUsed, 14);
  assert.equal(sim.pooledRecycledSpawns, 126);
  assert.equal(sim.pooledExhaustionWarnings, 0);
  assert.equal(sim.unpooledAllocations, 140);
  assert.equal(sim.unpooledGarbageDiscarded, 140);
  assert.ok(sim.unpooledGcPauseStalls >= 10);

  // 2. Verify lifecycle: preallocate up front, reset on spawn, mark inactive on death, warn on exhaustion
  interface TestParticle {
    id: number;
    active: boolean;
    x: number;
    life: number;
    visible: boolean;
  }

  let createCalls = 0;
  const warnings: string[] = [];
  const particlePool = createFixedObjectPool<TestParticle>({
    name: 'TestParticles',
    peakCapacity: 3,
    createSlot: (index) => {
      createCalls++;
      return { id: index, active: false, x: 99, life: 99, visible: true };
    },
    resetSlot: (slot) => {
      slot.x = 0;
      slot.life = 1.0;
      slot.visible = true;
    },
    deactivateSlot: (slot) => {
      slot.life = 0;
      slot.visible = false;
    },
    onWarnExhausted: (msg) => {
      warnings.push(msg);
    },
  });

  // Preallocated all 3 slots up front and marked them inactive/hidden
  assert.equal(createCalls, 3);
  assert.equal(particlePool.capacity, 3);
  assert.equal(particlePool.activeCount, 0);
  assert.ok(particlePool.slots.every((s) => !s.active && !s.visible));

  const p0 = particlePool.acquire((s) => {
    s.x = 10;
  });
  const p1 = particlePool.acquire((s) => {
    s.x = 20;
  });
  const p2 = particlePool.acquire((s) => {
    s.x = 30;
  });
  assert.ok(p0 && p1 && p2);
  assert.equal(particlePool.activeCount, 3);
  assert.equal(createCalls, 3); // Zero new allocations on spawn!
  assert.equal(p0.x, 10);
  assert.equal(p0.life, 1.0);
  assert.equal(p0.visible, true);

  // Pool exhaustion: 4th acquire while all 3 are active must log a warning and return null
  const pOverflow = particlePool.acquire();
  assert.equal(pOverflow, null);
  assert.equal(particlePool.exhaustionWarnings, 1);
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes('[ObjectPool:TestParticles] Pool exhausted!'));

  // Death: release marks slot inactive and hides it without destroying the object reference
  particlePool.release(p1);
  assert.equal(p1.active, false);
  assert.equal(p1.visible, false);
  assert.equal(p1.life, 0);
  assert.equal(particlePool.activeCount, 2);

  // Next spawn reuses the exact same `p1` object instance and resets its fields!
  const pReused = particlePool.acquire();
  assert.equal(pReused, p1);
  assert.equal(pReused?.active, true);
  assert.equal(pReused?.x, 0); // Reset by resetSlot!
  assert.equal(pReused?.life, 1.0);
  assert.equal(pReused?.visible, true);
  assert.equal(createCalls, 3); // Still 3 total objects ever created!
});

test('resolveSolidCratePush2D and resolveCrateVsCrateCollision2D enforce rigid solid-box collision without jelly deformation', () => {
  // 1. Pushing the flat front face (-Z) of a grounded solid crate straight along +Z:
  //    must separate mover and crate rigidly, slide crate forward along +Z, keep 0 spin for center push, and keep scale (1, 1, 1)
  const centerPush = resolveSolidCratePush2D(
    0,
    -1.05,
    0,
    6.5,
    0.55,
    2.2,
    0,
    0,
    0,
    0,
    0,
    0.68,
    1.85,
    0.22,
  );
  assert.equal(centerPush.collided, true);
  assert.ok(centerPush.crateZ > 0, 'Crate is pushed forward along +Z');
  assert.ok(centerPush.moverZ < -1.05, 'Mover is separated outside the solid crate face');
  assert.ok(centerPush.crateVz > 3.5, 'Crate receives solid forward sliding velocity');
  assert.equal(centerPush.angularImpulse, 0, 'Center-of-face push slides crate straight without spinning');
  assert.equal(centerPush.scaleX, 1);
  assert.equal(centerPush.scaleY, 1);
  assert.equal(centerPush.scaleZ, 1);

  // 2. Pushing a corner of the solid crate imparts realistic rigid-body angular impulse while keeping scale (1, 1, 1)
  const cornerPush = resolveSolidCratePush2D(
    0.58,
    -1.05,
    0,
    6.5,
    0.55,
    2.2,
    0,
    0,
    0,
    0,
    0,
    0.68,
    1.85,
    0.22,
  );
  assert.equal(cornerPush.collided, true);
  assert.ok(Math.abs(cornerPush.angularImpulse) > 0.2, 'Off-center corner push rotates the rigid box');
  assert.equal(cornerPush.scaleX, 1);
  assert.equal(cornerPush.scaleY, 1);
  assert.equal(cornerPush.scaleZ, 1);

  // 3. Thrown or pushed crate striking another grounded crate separates both boxes and transfers momentum
  const crateHit = resolveCrateVsCrateCollision2D(0, 0, 9.5, 0, 1.1, 0, 0, 0, 1.34, 0.34);
  assert.equal(crateHit.collided, true);
  assert.ok(crateHit.bx - crateHit.ax >= 1.34, 'Crates are separated so they never overlap');
  assert.ok(crateHit.bvx > 5.0, 'Struck crate is knocked forward by the thrown/pushed crate');
});

test('evaluateCityTramConsistState keeps enlarged 2-car articulated tram (car1, joint, car2 & all 4 corners) inside the asphalt road around every turn', () => {
  assert.equal(CITY_TRAM_SPEC.carCount, 2);
  // Real-world calibrated 5.25m-tall, 4.10m-wide, 10.50m-long per-car articulated streetcar:
  assert.equal(CITY_TRAM_SPEC.carLength, 10.50);
  assert.equal(CITY_TRAM_SPEC.carWidth, 4.10);
  assert.equal(CITY_TRAM_SPEC.carHeight, 5.25);
  const initial = evaluateCityTramConsistState(0);
  const totalLen = initial.totalTrackLength;
  assert.ok(totalLen > 350 && totalLen < 500, `Closed tram loop length should be ~410m, got ${totalLen}`);

  const halfLen = CITY_TRAM_SPEC.carLength * 0.5;
  const halfWid = CITY_TRAM_SPEC.carWidth * 0.5;
  let maxArticulationRad = 0;
  let maxBogieSteerRad = 0;

  // Sample every 0.5m along the entire 360-degree closed road loop
  for (let d = 0; d < totalLen; d += 0.5) {
    const trk = sampleCityTramTrackAtDistance(d);
    assert.ok(
      evaluateRoadNetworkSdf(trk.x, trk.z) < -1.5,
      `Track centerline at d=${d} (${trk.x.toFixed(2)}, ${trk.z.toFixed(2)}) must stay deep inside road`,
    );

    const state = evaluateCityTramConsistState(d);
    maxArticulationRad = Math.max(maxArticulationRad, Math.abs(state.joint.articulationAngle));
    maxBogieSteerRad = Math.max(maxBogieSteerRad, Math.abs(state.car1.frontBogieYaw));

    // Verify curve-pinned couplers: car1.rearCoupler and car2.frontCoupler lie directly on the smooth curve
    // (0 lateral shear / never kinks or breaks when turning!)
    const trkFrontCoupler = sampleCityTramTrackAtDistance(d - halfLen);
    const trkRearCoupler = sampleCityTramTrackAtDistance(d - halfLen - CITY_TRAM_SPEC.jointLength);
    assert.ok(
      Math.hypot(state.car1.rearCouplerX - trkFrontCoupler.x, state.car1.rearCouplerZ - trkFrontCoupler.z) < 1e-4,
      `Car 1 rear coupler must be pinned directly to the road curve at d=${d}`,
    );
    assert.ok(
      Math.hypot(state.car2.frontCouplerX - trkRearCoupler.x, state.car2.frontCouplerZ - trkRearCoupler.z) < 1e-4,
      `Car 2 front coupler must be pinned directly to the road curve at d=${d}`,
    );

    // Joint must remain tightly coupled between Car 1 rear coupler and Car 2 front coupler
    assert.ok(
      state.joint.spanLength > 0.85 && state.joint.spanLength < 1.85,
      `Accordion joint span (${state.joint.spanLength.toFixed(2)}m) must stay coupled at d=${d}`,
    );
    assert.ok(
      evaluateRoadNetworkSdf(state.joint.x, state.joint.z) < -1.2,
      `Articulation joint at d=${d} must stay inside road`,
    );

    // Check both Car 1 and Car 2 centers, bogies, and all 4 physical body corners
    for (const car of [state.car1, state.car2]) {
      assert.ok(evaluateRoadNetworkSdf(car.x, car.z) < -1.0, `Car center must stay inside road at d=${d}`);
      assert.ok(
        evaluateRoadNetworkSdf(car.frontBogieX, car.frontBogieZ) < -1.4,
        `Front bogie must stay inside road at d=${d}`,
      );
      assert.ok(
        evaluateRoadNetworkSdf(car.rearBogieX, car.rearBogieZ) < -1.4,
        `Rear bogie must stay inside road at d=${d}`,
      );

      const rightX = -car.forwardZ;
      const rightZ = car.forwardX;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cornerX = car.x + car.forwardX * (sx * halfLen) + rightX * (sz * halfWid);
          const cornerZ = car.z + car.forwardZ * (sx * halfLen) + rightZ * (sz * halfWid);
          const sdf = evaluateRoadNetworkSdf(cornerX, cornerZ);
          assert.ok(
            sdf < 0.35,
            `Car corner (${cornerX.toFixed(2)}, ${cornerZ.toFixed(2)}) at d=${d} must remain inside road corridor (sdf=${sdf.toFixed(2)})`,
          );
        }
      }
    }
  }

  assert.ok(
    maxArticulationRad > 0.35,
    `2-car consist must articulate significantly around road bends (maxArticulationRad=${maxArticulationRad.toFixed(2)})`,
  );
  assert.ok(
    maxBogieSteerRad > 0.15,
    `Car bogies must pivot to follow curved rails (maxBogieSteerRad=${maxBogieSteerRad.toFixed(2)})`,
  );
});

test('4v4 Individual Commander Base Complex supports 4 lined-up base plots per team, Level 1->2->3 building & iron fence upgrades, Helipad & Parking build, and skin/garden customization', () => {
  const blueBases = createIndividualCommanderBasesState('blue');
  const redBases = createIndividualCommanderBasesState('red');
  assert.equal(blueBases.length, 4);
  assert.equal(redBases.length, 4);

  // 4 bases lined up along X = [-45, -15, +15, +45] for Blue (South) and [+45, +15, -15, -45] for Red (North)
  assert.deepEqual(
    blueBases.map((b) => b.plotCenterX),
    [-45, -15, 15, 45],
  );
  assert.deepEqual(
    redBases.map((b) => b.plotCenterX),
    [45, 15, -15, -45],
  );

  const b0 = blueBases[0];
  assert.equal(b0.buildingLevel, 1);
  assert.equal(b0.buildingHp, INDIVIDUAL_BASE_LEVEL_SPECS.buildingMaxHpByLevel[0]);
  assert.equal(b0.fenceLevel, 1);
  assert.equal(b0.fenceHp, INDIVIDUAL_BASE_LEVEL_SPECS.fenceTotalMaxHpByLevel[0]);
  assert.equal(b0.hasHelipad, false);
  assert.equal(b0.hasParkingBay, false);

  // 1. Upgrade Building Level 1 -> Level 2 (cost >= 2 crates) -> Level 3 Command Center
  const notEnough = applyCommanderBaseUpgrade(b0, 'upgrade_building', 1);
  assert.equal(notEnough.upgraded, false);

  const upBld2 = applyCommanderBaseUpgrade(b0, 'upgrade_building', 2);
  assert.equal(upBld2.upgraded, true);
  assert.equal(b0.buildingLevel, 2);
  assert.equal(b0.buildingMaxHp, 1000);
  assert.equal(b0.buildingHp, 1000);

  const upBld3 = applyCommanderBaseUpgrade(b0, 'upgrade_building', 4);
  assert.equal(upBld3.upgraded, true);
  assert.equal(b0.buildingLevel, 3);
  assert.equal(b0.buildingMaxHp, 1800);
  assert.equal(b0.buildingHp, 1800);

  // 2. Upgrade Iron Fence Level 1 -> Level 2 -> Level 3
  const upFence2 = applyCommanderBaseUpgrade(b0, 'upgrade_fence', 2);
  assert.equal(upFence2.upgraded, true);
  assert.equal(b0.fenceLevel, 2);
  assert.equal(b0.fenceMaxHp, 1400);

  const upFence3 = applyCommanderBaseUpgrade(b0, 'upgrade_fence', 4);
  assert.equal(upFence3.upgraded, true);
  assert.equal(b0.fenceLevel, 3);
  assert.equal(b0.fenceMaxHp, 2800);

  // 3. Build Vehicle Parking Bay & Helipad
  const builtParking = applyCommanderBaseUpgrade(b0, 'build_parking', 2);
  assert.equal(builtParking.upgraded, true);
  assert.equal(b0.hasParkingBay, true);

  const builtHelipad = applyCommanderBaseUpgrade(b0, 'build_helipad', 4);
  assert.equal(builtHelipad.upgraded, true);
  assert.equal(b0.hasHelipad, true);

  // 4. Verify Skin Themes & Garden Presets catalog and Team Elimination rule
  assert.equal(Object.keys(BASE_SKIN_THEMES).length, 4);
  assert.equal(BASE_GARDEN_PRESETS.length, 4);
  assert.equal(isTeamAllBasesDestroyed(blueBases), false);
  for (const base of blueBases) {
    assert.equal(base.hasSkyshield, true, 'All commander bases start with a pre-installed Skyshield');
    base.destroyed = true;
    base.buildingHp = 0;
  }
  assert.equal(isTeamAllBasesDestroyed(blueBases), true);
});

test('City Tram supports boarding anywhere along its route and disembarking anywhere beside the car', () => {
  const tramState = evaluateCityTramConsistState(120);
  // Standing next to Car 1
  const nearCar1 = canUnitBoardCityTramAtAnyPoint(
    tramState.car1.x + 1.5,
    tramState.car1.z + 1.2,
    tramState,
    2.8,
  );
  assert.equal(nearCar1.canBoard, true);
  assert.equal(nearCar1.carIndex, 0);

  // Standing next to Car 2
  const nearCar2 = canUnitBoardCityTramAtAnyPoint(
    tramState.car2.x - 1.2,
    tramState.car2.z + 1.0,
    tramState,
    2.8,
  );
  assert.equal(nearCar2.canBoard, true);
  assert.equal(nearCar2.carIndex, 1);

  // Far away cannot board
  const farAway = canUnitBoardCityTramAtAnyPoint(0, 0, tramState, 2.8);
  assert.equal(farAway.canBoard, false);

  // Disembark position places player safely outside the car width
  const disembark = computeCityTramDisembarkPosition(tramState.car1, 1);
  const distFromCarCenter = Math.hypot(
    disembark.x - tramState.car1.x,
    disembark.z - tramState.car1.z,
  );
  assert.ok(
    distFromCarCenter > CITY_TRAM_SPEC.carWidth * 0.5 + 0.8,
    'Disembarked player lands safely outside the tram car body',
  );
});

test('Commander Base Automatic Sliding Gate allows ONLY the plot owner and their built characters to enter', () => {
  // Owner of Blue Plot #0 (ownerCommanderId === 0, team === 'blue') can enter Blue Plot #0
  assert.equal(canUnitEnterCommanderBaseGate('blue', 0, 'blue', 0), true);
  // Allied Commander #1 or their characters CANNOT enter Blue Plot #0's sliding gate
  assert.equal(canUnitEnterCommanderBaseGate('blue', 1, 'blue', 0), false);
  assert.equal(canUnitEnterCommanderBaseGate('blue', 2, 'blue', 0), false);
  // Enemy Red Commander #0 CANNOT enter Blue Plot #0's sliding gate
  assert.equal(canUnitEnterCommanderBaseGate('red', 0, 'blue', 0), false);

  // Sliding gate animation opens smoothly when authorized unit is within trigger radius (7.5m)
  let slide = 0;
  for (let i = 0; i < 20; i++) {
    slide = stepCommanderSlidingGate(slide, 3.0, 0.05, 7.5).slideRatio;
  }
  assert.equal(slide, 1, 'Sliding gate opens completely when authorized unit approaches');

  // Sliding gate closes smoothly when no authorized unit is near
  for (let i = 0; i < 25; i++) {
    slide = stepCommanderSlidingGate(slide, 25.0, 0.05, 7.5).slideRatio;
  }
  assert.equal(slide, 0, 'Sliding gate closes completely when authorized unit leaves');
});

test('Cerria death drop mechanics: primary weapon with remaining ammo, coins, carried items, and NO corpse medkits', () => {
  // 1. Enemy killed while holding Bazooka ('rocket', 7 ammo left), carrying a blue ('super') crate overhead, a cluster bomb, and a time bomb
  const drops = evaluateBlitzDeathDrops({
    weaponId: 'rocket',
    ammo: 7,
    carryingCrate: 'super',
    secondaryItem: 'cluster_bomb',
    secondaryCount: 2,
    missionItem: 'time_bomb',
    isEnemyKill: true,
    classId: 'Commando',
    killedByChainExplosion: false,
  });

  // Never drops a medkit from a corpse
  assert.equal(
    drops.some((d) => d.kind === 'health'),
    false,
    'Dead characters NEVER drop a Health Pack / Medkit',
  );

  // Primary weapon drop retains exact remainingAmmo (7) and despawn timer
  const weaponDrop = drops.find((d) => d.kind === 'weapon');
  assert.ok(weaponDrop, 'Primary weapon drops on death');
  assert.equal(weaponDrop.weaponId, 'rocket');
  assert.equal(weaponDrop.remainingAmmo, 7);
  assert.equal(weaponDrop.despawnTimerSec, BLITZ_WEAPON_DESPAWN_SEC);
  assert.ok(weaponDrop.vy > 5, 'Primary weapon bounces upward into the air');

  // Enemy kill drops Gold and Silver Coins
  const goldCoin = drops.find((d) => d.kind === 'coin_gold');
  const silverCoin = drops.find((d) => d.kind === 'coin_silver');
  assert.ok(goldCoin && goldCoin.scoreValue === 250, 'Enemy kill drops Gold Coin');
  assert.ok(silverCoin && silverCoin.scoreValue === 100, 'Heavy enemy kill also drops Silver Coin');

  // Carried overhead crate drops intact when not killed by chain explosion
  const crateDrop = drops.find((d) => d.kind === 'crate');
  assert.ok(crateDrop, 'Carried crate is thrown to the ground intact');
  assert.equal(crateDrop.crateKind, 'super');

  // Carried secondary grenade & mission object drop intact
  const secDrop = drops.find((d) => d.kind === 'secondary');
  assert.ok(secDrop && secDrop.secondaryId === 'cluster_bomb');
  assert.equal(secDrop.secondaryCount, 2);
  const missionDrop = drops.find((d) => d.kind === 'mission_item');
  assert.ok(missionDrop && missionDrop.missionItemId === 'time_bomb');

  // 2. If killed by a chain explosion, carried crate is destroyed instead of dropping intact
  const chainDrops = evaluateBlitzDeathDrops({
    weaponId: 'rifle',
    ammo: 19,
    carryingCrate: 'red',
    secondaryItem: 'none',
    missionItem: 'none',
    isEnemyKill: false,
    killedByChainExplosion: true,
  });
  assert.equal(
    chainDrops.some((d) => d.kind === 'crate'),
    false,
    'Carried crate is destroyed when killed by chain explosion',
  );
  assert.equal(
    chainDrops.some((d) => d.kind === 'coin_gold' || d.kind === 'coin_silver'),
    false,
    'Friendly death does not award enemy kill coins',
  );
});

test('Cerria despawn timer blinks rapidly before disappearing, medical crates drop Medkits, and splash damage destroys drops', () => {
  // 1. Despawn timer & rapid blink window
  const freshState = evaluateDroppedItemDespawnState(
    10.0,
    BLITZ_WEAPON_DESPAWN_SEC,
    BLITZ_DESPAWN_BLINK_WINDOW_SEC,
  );
  assert.equal(freshState.expired, false);
  assert.equal(freshState.isBlinking, false);
  assert.equal(freshState.visible, true);

  const blinkingState = evaluateDroppedItemDespawnState(
    2.1,
    BLITZ_WEAPON_DESPAWN_SEC,
    BLITZ_DESPAWN_BLINK_WINDOW_SEC,
  );
  assert.equal(blinkingState.expired, false);
  assert.equal(blinkingState.isBlinking, true);

  const expiredState = evaluateDroppedItemDespawnState(
    0,
    BLITZ_WEAPON_DESPAWN_SEC,
    BLITZ_DESPAWN_BLINK_WINDOW_SEC,
  );
  assert.equal(expiredState.expired, true);
  assert.equal(expiredState.visible, false);

  // 2. Medkits ONLY come from white red-cross medical crates ('medical'), while Purple ('legend') crates drop Super Weapons
  assert.equal(evaluateCrateDestructionDrop('medical').dropKind, 'health');
  assert.equal(evaluateCrateDestructionDrop('medical').healAmount, 35);
  assert.equal(evaluateCrateDestructionDrop('red').dropKind, 'ammo');
  assert.equal(evaluateCrateDestructionDrop('super').dropKind, 'ammo');
  assert.equal(evaluateCrateDestructionDrop('legend').dropKind, 'weapon');
  assert.equal(evaluateCrateDestructionDrop('legend').isPurpleSuperWeapon, true);

  // 3. Dropped weapons & crates are vulnerable to follow-up splash damage (Bazooka / Tank / Barrel blast)
  const splashHit = evaluateSplashDamageOnDroppedItem(11.2, 10.5, 10, 10, 6.5, 55, 18);
  assert.equal(splashHit.hit, true);
  assert.equal(splashHit.destroyed, true, 'Close follow-up blast destroys dropped weapon/crate');
  assert.equal(splashHit.nextHp, 0);
  assert.ok(Math.hypot(splashHit.knockbackVx, splashHit.knockbackVz) > 6.0);
});

test('Cerria 2x2x2 Stacking Pad patterns, Crate Schemes, Color Upgrade Tiers, and Odd-Count Breakdown (3, 5, 7 crates)', () => {
  // 1. Verify all 6 canonical Stacking Pad pattern categories and 4 World Crate Schemes exist
  assert.equal(Object.keys(BLITZ_STACKING_PATTERNS).length, 6);
  assert.equal(Object.keys(BLITZ_CRATE_SCHEMES).length, 4);
  assert.equal(BLITZ_STACKING_PATTERNS['1x1x1'].categoryLabel, 'Light Weapons (Tier 1)');
  assert.equal(BLITZ_STACKING_PATTERNS['2x1x1'].categoryLabel, 'Medium Weapons (Tier 2)');
  assert.equal(BLITZ_STACKING_PATTERNS['1x1x2'].categoryLabel, 'Squad Units (Buddy)');
  assert.equal(BLITZ_STACKING_PATTERNS['2x2x1'].categoryLabel, 'Heavy Weapons / Turrets (Tier 3)');
  assert.equal(BLITZ_STACKING_PATTERNS['2x1x2'].categoryLabel, 'Light Vehicles');
  assert.equal(BLITZ_STACKING_PATTERNS['2x2x2'].categoryLabel, 'Heavy Vehicles & Aircraft');

  // 2. 1 Blue Crate ('super') -> Super Shotgun (Peluru Menyebar & Memantul) with hasBouncingSpread = true
  const oneBlue = evaluateStackingPadRecipe([
    'super',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(oneBlue.shapeKey, '1x1x1');
  assert.equal(oneBlue.hasBouncingSpread, true);
  assert.ok(oneBlue.crateSchemeVariantName.includes('Super Shotgun'));

  // 3. 2 Vertical Blue Crates ('1x1x2') -> Super Buddy (Commando / Robo-Buddy with 2x HP & 2x Speed)
  const twoBlueVertical = evaluateStackingPadRecipe([
    'super',
    'empty',
    'empty',
    'empty',
    'super',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(twoBlueVertical.shapeKey, '1x1x2');
  assert.equal(twoBlueVertical.buddyStatMultiplier?.hpMultiplier, 2.0);
  assert.equal(twoBlueVertical.buddyStatMultiplier?.speedMultiplier, 2.0);

  // 4. 8 Blue Crates ('2x2x2') -> Super Tank (Mammoth / Tyrant Tank with 2.2x armor)
  const eightBlue = evaluateStackingPadRecipe([
    'super',
    'super',
    'super',
    'super',
    'super',
    'super',
    'super',
    'super',
  ]);
  assert.equal(eightBlue.shapeKey, '2x2x2');
  assert.equal(eightBlue.vehicleStatMultiplier?.seats, 2);
  assert.equal(eightBlue.vehicleStatMultiplier?.armorMultiplier, 2.2);

  // 5. Odd-Count Breakdown (Jumlah Tanggung: 3, 5, and 7 crates) -> Nearest lower pattern + leftover small weapon drops!
  const oddThree = evaluateStackingPadRecipe([
    'red',
    'red',
    'super',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(oddThree.totalCrates, 3);
  assert.equal(oddThree.isOddStackCount, true);
  assert.equal(oddThree.basePatternCratesUsed, 2);
  assert.equal(oddThree.leftoverWeaponDropsCount, 1);
  assert.equal(oddThree.leftoverWeaponDrops[0].hasBouncingSpread, true);

  const oddFive = evaluateStackingPadRecipe([
    'red',
    'red',
    'red',
    'red',
    'legend',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(oddFive.totalCrates, 5);
  assert.equal(oddFive.isOddStackCount, true);
  assert.equal(oddFive.basePatternCratesUsed, 4);
  assert.equal(oddFive.leftoverWeaponDropsCount, 1);
  assert.equal(oddFive.leftoverWeaponDrops[0].isMassDestructionSuperWeapon, true);

  const oddSeven = evaluateStackingPadRecipe([
    'red',
    'red',
    'red',
    'red',
    'red',
    'super',
    'red',
    'empty',
  ]);
  assert.equal(oddSeven.totalCrates, 7);
  assert.equal(oddSeven.isOddStackCount, true);
  assert.equal(oddSeven.basePatternCratesUsed, 4);
  assert.equal(oddSeven.leftoverWeaponDropsCount, 3);
});

test('Cerria Crafted Ground Weapon Lifecycle: Physics Pop-out, AI Auto-Loot & Tier Upgrade, Enemy Stealing (No Team-Lock), 15-20s Despawn vs Permanent Vehicles/Units, and Splash Destruction', () => {
  // 1. Physics Pop-out (`Terpental ke Sekitar Pad`): Weapon pops out of the 2x2 pad center and lands around the pad perimeter border (2.4m..3.4m)
  const pop = computeStackingPadWeaponPopOutTrajectory(-18, 62, 0, 1, 1);
  assert.ok(pop.vy > 5.5, 'Crafted weapon pops upward out of the Stacking Pad');
  assert.ok(
    pop.landingDistFromPadCenter >= 2.4 && pop.landingDistFromPadCenter <= 3.4,
    `Expected landing distance around pad perimeter [2.4..3.4m], got ${pop.landingDistFromPadCenter}`,
  );

  // 2. AI Auto-Loot (`Diambil Otomatis oleh AI Tim`): AI holding Tier 1 Pistol upgrades automatically to Tier 3 Bazooka lying near the pad
  const upgradeCheck = canUnitLootGroundWeapon(
    'blue',
    'pistol',
    'Uzi / Shotgun',
    'rocket',
    'Bazooka / Assault Rifle',
    90,
  );
  assert.equal(upgradeCheck.canLoot, true);
  assert.equal(upgradeCheck.isUpgrade, true);
  assert.ok(upgradeCheck.groundTier > upgradeCheck.currentTier);

  const aiUpgradeDecision = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Infuntry',
    weaponId: 'pistol',
    carryingCrate: false,
    hp: 100,
    maxHp: 100,
    commandMode: 'HARVEST',
    ownerBuildOrder: '2x1x1',
    ownerPadHasSpace: true,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: false,
    ownerAliveBuddyCount: 2,
    ownerHasBuiltTurret: true,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: null,
    nearestEnemyDist: 35,
    nearestFreeCrateDist: 18,
    nearestGroundWeaponDist: 8.5,
    nearestEmptyVehicleDist: null,
    canUpgradeFromGroundWeapon: upgradeCheck.isUpgrade,
  });
  assert.equal(
    aiUpgradeDecision.action,
    'EQUIP_GROUND_WEAPON',
    'AI Buddy holding lower-tier weapon automatically runs to loot higher-tier crafted weapon',
  );

  // 3. Vulnerable to Enemy Stealing (`Rentan Dicuri Lawan` — No Team-Lock): Enemy Red unit can steal Blue-crafted weapon
  const enemyStealCheck = canUnitLootGroundWeapon(
    'red',
    'unarmed',
    'Unarmed',
    'rocket',
    'Nuclear Launcher',
    0,
  );
  assert.equal(enemyStealCheck.teamLocked, false, 'Ground weapons have NO team-lock');
  assert.equal(enemyStealCheck.canLoot, true, 'Infiltrating enemy can steal crafted weapon from pad border');
  assert.equal(getBuddyWeaponTierRank('rocket', 'Nuclear Launcher'), 4);

  // 4. Despawn Timer (15–20s for Weapons) vs Permanent Vehicles & Cerria
  assert.ok(
    BLITZ_CRAFTED_WEAPON_DESPAWN_SEC >= 15 && BLITZ_CRAFTED_WEAPON_DESPAWN_SEC <= 20,
    'Crafted weapon despawn timer is within 15–20 seconds (18.0s)',
  );
  assert.equal(doesCraftedEntityDespawnByTimer('weapon').despawnsByTime, true);
  assert.equal(doesCraftedEntityDespawnByTimer('weapon').despawnTimerSec, 18.0);
  assert.equal(doesCraftedEntityDespawnByTimer('buddy').despawnsByTime, false);
  assert.equal(doesCraftedEntityDespawnByTimer('tank').despawnsByTime, false);
  assert.equal(doesCraftedEntityDespawnByTimer('light_vehicle').despawnsByTime, false);
  assert.equal(doesCraftedEntityDespawnByTimer('plane').despawnsByTime, false);

  // 5. Splash Damage Destruction (`Hancur Terkena Serangan Area`): Enemy shell hitting near pad border blows up idle crafted weapon
  const padSplash = evaluateSplashDamageOnDroppedItem(
    pop.landingX,
    pop.landingZ,
    pop.landingX + 1.1,
    pop.landingZ - 0.8,
    6.5,
    60,
    18,
  );
  assert.equal(padSplash.hit, true);
  assert.equal(padSplash.destroyed, true, 'Idle crafted weapon beside pad explodes when hit by enemy splash damage');
});

test('Cerria Deathmatch Win Conditions: Base/HQ Destruction & Total Squad Wipeout with No Respawn or Crates', () => {
  // 1. Starter unit vs Crafted Buddy respawn rules
  assert.equal(canBuddyUnitRespawnAtBase(true, false, 400), true, 'Starter unit can respawn while its base stands');
  assert.equal(canBuddyUnitRespawnAtBase(true, true, 0), false, 'Starter unit cannot respawn once its base is destroyed');
  assert.equal(
    canBuddyUnitRespawnAtBase(false, false, 400),
    false,
    'Crafted extra Buddy does not auto-respawn when killed (must be crafted again from crates)',
  );

  // 2. Pad slots check for birthing a new Buddy (1x1x2 or 2x1x2)
  assert.equal(
    canPadSlotsBirthNewBuddy(['red', 'empty', 'empty', 'empty', 'red', 'empty', 'empty', 'empty']),
    true,
    '2 vertical crates (1x1x2) can birth a new Buddy',
  );
  assert.equal(
    canPadSlotsBirthNewBuddy(['red', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty']),
    false,
    '1 crate cannot birth a new Buddy',
  );

  // 3. Win Condition A (`base_destroyed`): Enemy Base HP reaches 0 or all 4 Commander Bases destroyed
  const healthyBlueBases = createIndividualCommanderBasesState('blue');
  const destroyedRedBases = createIndividualCommanderBasesState('red').map((b) => ({
    ...b,
    destroyed: true,
    buildingHp: 0,
  }));
  const emptyPads = [
    ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'] as const,
  ].map((arr) => [...arr]);

  const baseDestroyedWin = evaluateBlitzDeathmatchWinCondition(
    {
      team: 'blue',
      baseHp: 1800,
      commanderBases: healthyBlueBases,
      aliveUnitCount: 3,
      respawnableUnitCount: 1,
      padSlotsList: emptyPads,
      freeFieldCrateCount: 4,
    },
    {
      team: 'red',
      baseHp: 400,
      commanderBases: destroyedRedBases,
      aliveUnitCount: 2,
      respawnableUnitCount: 0,
      padSlotsList: emptyPads,
      freeFieldCrateCount: 4,
    },
  );
  assert.equal(baseDestroyedWin.isGameOver, true);
  assert.equal(baseDestroyedWin.outcome, 'victory');
  assert.equal(baseDestroyedWin.winningTeam, 'blue');
  assert.equal(baseDestroyedWin.reason, 'base_destroyed');

  // 4. Win Condition B (`squad_wiped_no_respawn_or_crates`): All enemy units wiped out, 0 respawnable units, and no crates to birth a new Buddy
  const intactRedBases = createIndividualCommanderBasesState('red');
  const squadWipedWin = evaluateBlitzDeathmatchWinCondition(
    {
      team: 'blue',
      baseHp: 1500,
      commanderBases: healthyBlueBases,
      aliveUnitCount: 2,
      respawnableUnitCount: 0,
      padSlotsList: emptyPads,
      freeFieldCrateCount: 0,
    },
    {
      team: 'red',
      baseHp: 900,
      commanderBases: intactRedBases,
      aliveUnitCount: 0,
      respawnableUnitCount: 0,
      padSlotsList: emptyPads,
      freeFieldCrateCount: 0,
    },
  );
  assert.equal(squadWipedWin.isGameOver, true);
  assert.equal(squadWipedWin.outcome, 'victory');
  assert.equal(squadWipedWin.winningTeam, 'blue');
  assert.equal(squadWipedWin.reason, 'squad_wiped_no_respawn_or_crates');

  // 5. Not eliminated if a starter unit is waiting to respawn at an intact base
  const stillRespawning = isTeamEliminatedInDeathmatch({
    team: 'red',
    baseHp: 900,
    commanderBases: intactRedBases,
    aliveUnitCount: 0,
    respawnableUnitCount: 1,
    padSlotsList: emptyPads,
    freeFieldCrateCount: 0,
  });
  assert.equal(stillRespawning.eliminated, false);
});

test('Self-Service Tactical Kiosk: Multi-Color Pad Hologram Slot Matching, Base Gold Upgrades & Crate Airdrop Shop', () => {
  // 1. Multi-color hologram slot hex mapping (Red #ff4d3d, Blue #00d2ff, Gold #ffd700)
  assert.equal(getHologramSlotHexColor('red'), 0xff4d3d);
  assert.equal(getHologramSlotHexColor('super'), 0x00d2ff);
  assert.equal(getHologramSlotHexColor('legend'), 0xffd700);

  // 2. When a mixed-color recipe like Laser Gun (1 Red + 1 Blue on 2x1x1) or Blitz Plane (7 Red/Blue + 1 Legend on 2x2x2) is selected,
  //    throwing a crate fills the slot whose hologram color matches the crate kind first!
  const planeHologram = KIOSK_BUILD_PRIORITY_RECIPES.blitz_plane.slotHologramColors;
  const slots: ('empty' | 'red' | 'super' | 'legend')[] = [
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ];
  // Throwing a Legend (Gold) crate first should immediately go into slot 6 (the first Gold hologram slot in blitz_plane)!
  const legendSlotIdx = chooseNextPadSlotIndexForHologram(slots, planeHologram, 'legend', '2x2x2');
  assert.equal(legendSlotIdx, 6, 'Legend crate jumps directly to the first Gold hologram slot (#6)');
  slots[legendSlotIdx] = 'legend';

  // Throwing a Rare (Blue) crate next should go into the first Blue hologram slot (#4)
  const superSlotIdx = chooseNextPadSlotIndexForHologram(slots, planeHologram, 'super', '2x2x2');
  assert.equal(superSlotIdx, 4, 'Super crate jumps to the first Blue hologram slot (#4)');
  slots[superSlotIdx] = 'super';

  // Throwing a Common (Red) crate goes into the first Red hologram slot (#0)
  const redSlotIdx = chooseNextPadSlotIndexForHologram(slots, planeHologram, 'red', '2x2x2');
  assert.equal(redSlotIdx, 0, 'Red crate fills the first Red hologram slot (#0)');

  // 3. Base Upgrade (Command Center + Fence) with expensive Warzone Gold
  const bases = createIndividualCommanderBasesState('blue');
  const myBase = bases[0];
  assert.equal(myBase.buildingLevel, 1);
  assert.equal(myBase.fenceLevel, 1);

  const specsLv1 = getCommanderBaseGoldUpgradeSpecs(myBase);
  assert.equal(specsLv1.upgrade_base_combo.costGold, 1200);

  // Insufficient gold fails cleanly
  const failUpgrade = applyCommanderBaseGoldUpgrade(myBase, 'upgrade_base_combo', 500);
  assert.equal(failUpgrade.upgraded, false);
  assert.equal(myBase.buildingLevel, 1);

  // Upgrading Command Center + Fence with 1500 Gold succeeds and deducts 1200 Gold
  const okUpgradeLv2 = applyCommanderBaseGoldUpgrade(myBase, 'upgrade_base_combo', 1500);
  assert.equal(okUpgradeLv2.upgraded, true);
  assert.equal(okUpgradeLv2.nextGold, 300);
  assert.equal(myBase.buildingLevel, 2);
  assert.equal(myBase.fenceLevel, 2);
  assert.equal(myBase.buildingMaxHp, 1000);
  assert.equal(myBase.fenceMaxHp, 1400);

  // 4. Purchasing Crates by Rarity with Gold triggers Airdrop
  assert.equal(KIOSK_CRATE_AIRDROP_SHOP.red.costGold, 150);
  assert.equal(KIOSK_CRATE_AIRDROP_SHOP.super.costGold, 350);
  assert.equal(KIOSK_CRATE_AIRDROP_SHOP.legend.costGold, 750);
  assert.equal(KIOSK_CRATE_AIRDROP_SHOP.medical.costGold, 200);

  const buyRare = purchaseCrateAirdropWithGold('super', 500);
  assert.equal(buyRare.purchased, true);
  assert.equal(buyRare.airdropCrateKind, 'super');
  assert.equal(buyRare.nextGold, 150);

  const buyLegendFail = purchaseCrateAirdropWithGold('legend', 150);
  assert.equal(buyLegendFail.purchased, false);
  assert.equal(buyLegendFail.airdropCrateKind, null);

  // 5. Smart AI Harvester Crate Selection: NEVER picks 'medical' crates or random wrong-colored crates!
  const infantryHolo = KIOSK_BUILD_PRIORITY_RECIPES.buddy_infantry.slotHologramColors; // Needs 2 'red' crates
  const emptySlots: ('empty' | 'red' | 'super' | 'legend')[] = [
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ];
  const fieldCrates = [
    { id: 1, x: 2, z: 0, kind: 'medical' as const, state: 'grounded' }, // Very close (2m), MUST be ignored!
    { id: 2, x: 4, z: 0, kind: 'legend' as const, state: 'grounded' },  // Close (4m), wrong color for Infantry!
    { id: 3, x: 5, z: 0, kind: 'super' as const, state: 'grounded' },   // Close (5m), wrong color for Infantry!
    { id: 4, x: 18, z: 0, kind: 'red' as const, state: 'grounded' },    // 18m away, exact match ('red')!
  ];

  const pickForInfantry = selectSmartCrateForAiHarvester(
    0,
    0,
    fieldCrates,
    emptySlots,
    infantryHolo,
    [],
    true,
  );
  assert.equal(
    pickForInfantry.selectedCrate?.id,
    4,
    'AI must skip closer medical/legend/super crates and pick the required red crate (#4)',
  );

  // 6. Teammate In-Flight Coordination: For Super Commando (1 'super' + 1 'red'), if Teammate #1 is already carrying 'super',
  //    Teammate #2 strictly picks 'red' instead of grabbing a duplicate 'super'!
  const commandoHolo = KIOSK_BUILD_PRIORITY_RECIPES.buddy_commando.slotHologramColors; // ['super', ..., 'red', ...]
  const pickForSecondBuddy = selectSmartCrateForAiHarvester(
    0,
    0,
    fieldCrates,
    emptySlots,
    commandoHolo,
    ['super'],
    true,
  );
  assert.deepEqual(pickForSecondBuddy.neededColors, ['red']);
  assert.equal(
    pickForSecondBuddy.selectedCrate?.id,
    4,
    'Second AI Buddy must fetch the remaining needed red crate (#4) when a teammate is already carrying super',
  );

  // 7. Hologram Disappears Once Build Target Is Fulfilled or Crafted (`evaluatePadHologramState`):
  //    a) Active 1-crate Super Shotgun target ('assault_plasma') at 0/1 crates shows slot 0 ('super') hologram and outer pattern box:
  const holoBeforeFill = evaluatePadHologramState(
    true,
    true,
    'assault_plasma',
    emptySlots,
  );
  assert.equal(holoBeforeFill.isActive, true);
  assert.equal(holoBeforeFill.isFulfilled, false);
  assert.equal(holoBeforeFill.showPatternOutlineBox, true);
  assert.equal(holoBeforeFill.slotGhostColors[0], 'super');

  //    b) Once slot 0 is filled with 'super' (1/1 crates fulfilled), the hologram disappears completely:
  const filledShotgunSlots: ('empty' | 'red' | 'super' | 'legend')[] = [
    'super',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ];
  const holoWhenFilled = evaluatePadHologramState(
    true,
    true,
    'assault_plasma',
    filledShotgunSlots,
  );
  assert.equal(holoWhenFilled.isFulfilled, true);
  assert.equal(holoWhenFilled.showPatternOutlineBox, false);
  assert.deepEqual(holoWhenFilled.slotGhostColors, emptySlots);

  //    c) After crafting resets `useCustomHologramRecipe = false` on the emptied pad (0/1 crates),
  //       the hologram stays hidden (`showPatternOutlineBox = false`, all `slotGhostColors = 'empty'`)!
  const holoAfterCraft = evaluatePadHologramState(
    true,
    false,
    'assault_plasma',
    emptySlots,
  );
  assert.equal(holoAfterCraft.isActive, false);
  assert.equal(holoAfterCraft.showPatternOutlineBox, false);
  assert.deepEqual(holoAfterCraft.slotGhostColors, emptySlots);

  // 8. Command Center Level Radar Coverage & Minimap Calibration:
  const radarLv1 = evaluateCommandCenterRadarSpec(1);
  const radarLv2 = evaluateCommandCenterRadarSpec(2);
  const radarLv3 = evaluateCommandCenterRadarSpec(3);
  assert.ok(radarLv1.baseRadarRadius < radarLv2.baseRadarRadius);
  assert.ok(radarLv2.baseRadarRadius < radarLv3.baseRadarRadius);
  assert.equal(radarLv1.fullMapUnlocked, false);
  assert.equal(radarLv3.fullMapUnlocked, true);

  const centerPct = worldCoordToRadarPercent(0, 0);
  assert.equal(centerPct.leftPct, 50);
  assert.equal(centerPct.topPct, 50);

  // At Lv.1, an enemy inside Red Base (0, -81.7) is hidden when player is at Blue Base (-45, 75),
  // but becomes visible once Command Center is upgraded to Lv.3:
  assert.equal(
    isPointVisibleOnCommandCenterRadar(0, -81.7, false, 1, 0, 81.7, -45, 75),
    false,
  );
  assert.equal(
    isPointVisibleOnCommandCenterRadar(0, -81.7, false, 3, 0, 81.7, -45, 75),
    true,
  );

  // 9. Nuclear Launcher Lv.3 Command Center Gate & Silhouette Reveal + LG-88 Laser Rifle Projectile Spec:
  const nukeLv1 = evaluateNuclearLauncherAccess(1);
  const nukeLv2 = evaluateNuclearLauncherAccess(2);
  const nukeLv3 = evaluateNuclearLauncherAccess(3);
  assert.equal(nukeLv1.allowed, false);
  assert.equal(nukeLv1.isRevealed, false);
  assert.equal(nukeLv2.allowed, false);
  assert.equal(nukeLv2.isRevealed, false);
  assert.equal(nukeLv3.allowed, true);
  assert.equal(nukeLv3.isRevealed, true);
  assert.equal(nukeLv3.maxLockRangeMeters, 280.0);
  assert.equal(KIOSK_BUILD_PRIORITY_RECIPES.nuclear_launcher.requiresCommandCenterLevel, 3);
  assert.equal(getWeaponProjectileVisualSpec('NuclearMissile').shellKind, 'boss');
  assert.equal(getWeaponProjectileVisualSpec('BlitzLaserGun').length, 0.72);
});

test('CB-24 Cluster Bomb requires Command Center Lv.3, is Plane-only, and upgrade_super_command_lv3 directly unlocks Lv.3', () => {
  const cbLv1 = evaluateClusterBombAccess(1, true);
  const cbLv2 = evaluateClusterBombAccess(2, true);
  const cbLv3OnFoot = evaluateClusterBombAccess(3, false);
  const cbLv3InPlane = evaluateClusterBombAccess(3, true);

  assert.equal(cbLv1.isRevealed, false);
  assert.equal(cbLv1.allowedToBuild, false);
  assert.equal(cbLv1.canDropNow, false);
  assert.equal(cbLv2.isRevealed, false);
  assert.equal(cbLv2.allowedToBuild, false);
  assert.equal(cbLv3OnFoot.isRevealed, true);
  assert.equal(cbLv3OnFoot.allowedToBuild, true);
  assert.equal(cbLv3OnFoot.canDropNow, false);
  assert.equal(cbLv3InPlane.isRevealed, true);
  assert.equal(cbLv3InPlane.allowedToBuild, true);
  assert.equal(cbLv3InPlane.canDropNow, true);
  assert.equal(KIOSK_BUILD_PRIORITY_RECIPES.cluster_bomb.requiresCommandCenterLevel, 3);
  assert.equal(KIOSK_BUILD_PRIORITY_RECIPES.cluster_bomb.onlyUsableByPlane, true);

  const bases = createIndividualCommanderBasesState('blue');
  const upgRes = applyCommanderBaseGoldUpgrade(bases[0], 'upgrade_super_command_lv3', 2500);
  assert.equal(upgRes.upgraded, true);
  assert.equal(bases[0].buildingLevel, 3);
  assert.equal(bases[0].fenceLevel, 3);
  assert.equal(evaluateNuclearLauncherAccess(bases[0].buildingLevel).isRevealed, true);
  assert.equal(evaluateClusterBombAccess(bases[0].buildingLevel, true).isRevealed, true);
});

test('Nuclear Launcher 4-phase sequence: map zoom-out targeting -> cinematic rocket chase -> pre-impact camera rise (not too far) -> return to origin', () => {
  const originPlayerPos = { x: -45, y: 1.0, z: 75 };
  const launchPos = { x: -48, y: 2.35, z: 70 };
  const initialTarget = { x: -10, y: 0, z: 20 };

  // 0. Starts idle
  let state = createInitialNuclearStrikeState();
  assert.equal(state.phase, 'idle');

  // 1. Activate Nuclear Launcher -> enters 'targeting' (Map Zoom-Out)
  state = beginNuclearStrikeTargeting(originPlayerPos, launchPos, initialTarget);
  assert.equal(state.phase, 'targeting');
  state = stepNuclearStrikeSequence(state, 0.5).state;
  const zoomOutCam = computeNuclearStrikeCameraPose(state);
  assert.ok(zoomOutCam.cameraPos.y > 95, 'Camera zooms out high above map during targeting');

  // Player moves cursor to select target at (12, 0, -45)
  state = updateNuclearStrikeTargetCursor(state, 12, 0, -45, 280);
  assert.equal(state.targetPos.x, 12);
  assert.equal(state.targetPos.z, -45);

  // 2. Confirm target -> transitions to 'tracking_rocket'
  state = confirmNuclearStrikeTargetAndLaunch(state);
  assert.equal(state.phase, 'tracking_rocket');

  // Early/mid flight (u ~ 0.35): camera follows closely behind the flying rocket
  state = stepNuclearStrikeSequence(state, state.flightDurationSec * 0.35).state;
  assert.equal(state.phase, 'tracking_rocket');
  const midFlightCam = computeNuclearStrikeCameraPose(state);
  assert.equal(midFlightCam.isPreImpactRising, false);
  const camToRocketDist = Math.hypot(
    midFlightCam.cameraPos.x - state.rocketPos.x,
    midFlightCam.cameraPos.y - state.rocketPos.y,
    midFlightCam.cameraPos.z - state.rocketPos.z,
  );
  assert.ok(camToRocketDist < 14.0, 'Cinematic camera follows closely behind the flying rocket');

  // 3. Approaching target (u ~ 0.85): camera rises upward and watches impact from close-medium distance (not too far!)
  state = stepNuclearStrikeSequence(state, state.flightDurationSec * 0.5).state;
  assert.equal(state.phase, 'tracking_rocket');
  const preImpactCam = computeNuclearStrikeCameraPose(state);
  assert.equal(preImpactCam.isPreImpactRising, true);
  assert.ok(preImpactCam.cameraPos.y > state.targetPos.y + 10.0, 'Camera rises above target before impact');
  assert.ok(
    preImpactCam.horizontalDistToTarget < 20.0,
    'Camera stays close enough to watch the explosion clearly (not too far)',
  );

  // 4. Rocket reaches target (u = 1.0) -> triggers detonation & transitions to 'watching_explosion'
  const impactStep = stepNuclearStrikeSequence(state, state.flightDurationSec * 0.25);
  state = impactStep.state;
  assert.equal(impactStep.justDetonated, true);
  assert.equal(state.phase, 'watching_explosion');
  const explosionCam = computeNuclearStrikeCameraPose(state);
  assert.ok(
    explosionCam.horizontalDistToTarget >= 12.0 && explosionCam.horizontalDistToTarget <= 18.0,
    'Explosion observation camera is at ideal close-medium distance (~14-16m, not too far)',
  );

  // 5. Finish watching explosion -> transitions to 'returning' -> returns smoothly to original player position
  state = stepNuclearStrikeSequence(state, state.explosionWatchDurationSec + 0.05).state;
  assert.equal(state.phase, 'returning');
  state = stepNuclearStrikeSequence(state, state.returnDurationSec * 0.99).state;
  const nearEndReturnCam = computeNuclearStrikeCameraPose(state, { x: 0, y: 16.5, z: 19.5 });
  assert.ok(Math.abs(nearEndReturnCam.cameraPos.x - originPlayerPos.x) < 1.0);
  assert.ok(Math.abs(nearEndReturnCam.cameraPos.z - (originPlayerPos.z + 19.5)) < 1.0);

  const finishStep = stepNuclearStrikeSequence(state, 0.1);
  assert.equal(finishStep.justCompletedReturn, true);
  assert.equal(finishStep.state.phase, 'idle');
});

test('Chunk-Synced 3D Fog of War & Personal Command Center Radar Operator (Lv.1=45%, Lv.2=75%, Lv.3=100%)', () => {
  // 1. 3D Grass Chunk Visibility & Smooth Inner Edge Scale Transition
  assert.equal(GRASS_CHUNK_STREAM_RADIUS, 21.0);
  assert.equal(GRASS_CHUNK_FADE_START_RADIUS, 18.9);
  const insideVis = evaluateGrassChunkVisibilityFactor(0, 0, 10, 0);
  assert.equal(insideVis.visible, true);
  assert.equal(insideVis.scaleFactor, 1);

  const edgeVis = evaluateGrassChunkVisibilityFactor(0, 0, 20.0, 0);
  assert.equal(edgeVis.visible, true);
  assert.ok(edgeVis.scaleFactor > 0.05 && edgeVis.scaleFactor < 0.95);

  const outsideVis = evaluateGrassChunkVisibilityFactor(0, 0, 22.5, 0);
  assert.equal(outsideVis.visible, false);
  assert.equal(outsideVis.scaleFactor, 0);

  // 2. Land Mine Grass Camouflage Y-Offset (-0.04m in grass, 0m on road/concrete)
  assert.equal(computeLandMineGrassYOffset(0.85), LAND_MINE_GRASS_Y_OFFSET);
  assert.equal(computeLandMineGrassYOffset(0.05), 0);

  // 3. Command Center Radar Levels (45% / 75% / 100%)
  const lv1 = evaluateCommandCenterRadarSpec(1);
  const lv2 = evaluateCommandCenterRadarSpec(2);
  const lv3 = evaluateCommandCenterRadarSpec(3);
  assert.equal(lv1.coveragePct, 45);
  assert.equal(lv2.coveragePct, 75);
  assert.equal(lv3.coveragePct, 100);
  assert.equal(lv1.playerVisionRadius, 21.0);

  // 4. Personal Command Center Radar Operator Responsibility:
  //    Plot 0 is at x = -45.0, buildingZ = 91.5, padZ = 77.8
  const bases = createIndividualCommanderBasesState('blue');
  const myPlot = bases[0];
  assert.equal(myPlot.commandCenterLevel, 1);
  assert.equal(isUnitInPersonalCommandCenterArea(-45.0, 88.0, myPlot), true);
  assert.equal(isUnitInPersonalCommandCenterArea(0.0, 0.0, myPlot), false);

  // Case A: Player is in the field (0, 0), Teammate AI (ownerCommanderId = 1) is standing in our plot -> Radar MUST STAY OFF!
  const withTeammateOnly = evaluatePersonalCommandCenterRadarOperator(
    myPlot,
    [
      {
        id: 101,
        alive: true,
        team: 'blue',
        ownerCommanderId: 1,
        command: 'DEFEND',
        x: -45.0,
        z: 88.0,
      },
    ],
    {
      team: 'blue',
      ownerCommanderId: 0,
      alive: true,
      x: 0,
      z: 0,
    },
  );
  assert.equal(withTeammateOnly.radarActive, false);

  // Case B: Player's own squad unit (ownerCommanderId = 0) is in our plot, but role is HARVEST -> Radar stays OFF
  const withOwnHarvesterAtBase = evaluatePersonalCommandCenterRadarOperator(
    myPlot,
    [
      {
        id: 102,
        alive: true,
        team: 'blue',
        ownerCommanderId: 0,
        command: 'HARVEST',
        x: -45.0,
        z: 88.0,
      },
    ],
    {
      team: 'blue',
      ownerCommanderId: 0,
      alive: true,
      x: 0,
      z: 0,
    },
  );
  assert.equal(withOwnHarvesterAtBase.radarActive, false);

  // Case C: Player's own squad unit (ownerCommanderId = 0) is set to DEFEND and stationed in our Command Center plot -> Radar ACTIVE!
  const withOwnDefenderAtBase = evaluatePersonalCommandCenterRadarOperator(
    myPlot,
    [
      {
        id: 103,
        alive: true,
        team: 'blue',
        ownerCommanderId: 0,
        command: 'DEFEND',
        x: -45.0,
        z: 88.0,
      },
    ],
    {
      team: 'blue',
      ownerCommanderId: 0,
      alive: true,
      x: 0,
      z: 0,
    },
  );
  assert.equal(withOwnDefenderAtBase.radarActive, true);
  assert.equal(withOwnDefenderAtBase.operatorSource, 'own_defend_unit');

  // Case D: Player's main character themselves is inside their own Command Center plot -> Radar ACTIVE!
  const withPlayerAtBase = evaluatePersonalCommandCenterRadarOperator(
    myPlot,
    [],
    {
      team: 'blue',
      ownerCommanderId: 0,
      alive: true,
      x: -45.0,
      z: 88.0,
    },
  );
  assert.equal(withPlayerAtBase.radarActive, true);
  assert.equal(withPlayerAtBase.operatorSource, 'player_in_command_center');

  // Case E: When radarActive = false, enemy outside 21m circle is completely invisible even at Lv.3!
  assert.equal(
    isPointVisibleOnCommandCenterRadar(0, -50, false, 3, -45, 91.5, 0, 0, false),
    false,
  );
  // Enemy within 21m grass chunk circle around player (0, 0) is visible even when radar is OFF:
  assert.equal(
    isPointVisibleOnCommandCenterRadar(10, 10, false, 1, -45, 91.5, 0, 0, false),
    true,
  );
});

test('Dynamic Supply Drop Event alternates between CENTRAL OASIS and HARBOR DOCK every 45-70s, shows 15s countdown banner, and drops 5-8 Gold Coins (@ +150G), 2-3 Medkits, and 1 Indestructible Metallic Box (65% Silver / 35% Gold)', () => {
  // 1. Interval bounds (45-70s)
  assert.equal(computeNextSupplyDropIntervalSec(() => 0), 45.0);
  assert.equal(computeNextSupplyDropIntervalSec(() => 1), 70.0);

  // 2. Countdown banner formatting
  assert.equal(
    formatSupplyDropCountdownBanner('CENTRAL OASIS', 14.2),
    'SUPPLY DROP AT CENTRAL OASIS IN 15 SECONDS!',
  );
  assert.equal(
    formatSupplyDropCountdownBanner('HARBOR DOCK', 5.0),
    'SUPPLY DROP AT HARBOR DOCK IN 5 SECONDS!',
  );

  // 3. Payload generation: 65% Silver Metallic Box vs 35% Shiny Gold Metallic Box
  const silverPayload = generateSupplyDropLandingPayload('CENTRAL_OASIS', () => 0.40);
  assert.equal(silverPayload.locationId, 'CENTRAL_OASIS');
  assert.equal(silverPayload.x, SUPPLY_DROP_LOCATIONS.CENTRAL_OASIS.x);
  assert.equal(silverPayload.z, SUPPLY_DROP_LOCATIONS.CENTRAL_OASIS.z);
  assert.equal(silverPayload.metallicCrateKind, 'silver_metallic');
  assert.equal(silverPayload.indestructible, true);
  assert.equal(silverPayload.goldCoinValue, 150);
  assert.ok(silverPayload.goldCoinCount >= 5 && silverPayload.goldCoinCount <= 8);
  assert.ok(silverPayload.medkitCount >= 2 && silverPayload.medkitCount <= 3);

  const goldPayload = generateSupplyDropLandingPayload('HARBOR_DOCK', () => 0.85);
  assert.equal(goldPayload.locationId, 'HARBOR_DOCK');
  assert.equal(goldPayload.metallicCrateKind, 'gold_metallic');
  assert.equal(goldPayload.indestructible, true);

  // 4. Schedule state stepping alternates CENTRAL_OASIS -> HARBOR_DOCK -> CENTRAL_OASIS
  let sched = createInitialSupplyDropScheduleState(() => 0.0); // 45s initial countdown
  assert.equal(sched.nextLocationId, 'CENTRAL_OASIS');
  assert.equal(sched.warningActive, false);

  for (let i = 0; i < 31; i++) {
    sched = stepSupplyDropSchedule(sched, 1.0, () => 0.2).state;
  }
  // 14s remaining -> warning active!
  assert.equal(sched.warningActive, true);
  assert.ok(sched.bannerText?.includes('CENTRAL OASIS IN 14 SECONDS'));

  for (let i = 0; i < 13; i++) {
    sched = stepSupplyDropSchedule(sched, 1.0, () => 0.2).state;
  }
  const landingStep = stepSupplyDropSchedule(sched, 1.0, () => 0.9); // Lands!
  assert.ok(landingStep.landedPayload !== null);
  assert.equal(landingStep.landedPayload?.locationId, 'CENTRAL_OASIS');
  assert.equal(landingStep.landedPayload?.metallicCrateKind, 'gold_metallic');
  assert.equal(landingStep.state.nextLocationId, 'HARBOR_DOCK');
});

test('Indestructible Metallic Crates cannot be damaged/destroyed and grant instant full Stacking Pad boosts (+300G Overpower Weapon for Silver, +600G 2x2x2 Overpower Vehicle for Gold)', () => {
  // 1. Indestructibility check
  assert.equal(canDamageWorldCrate({ kind: 'red' }), true);
  assert.equal(canDamageWorldCrate({ kind: 'super' }), true);
  assert.equal(canDamageWorldCrate({ kind: 'legend' }), true);
  assert.equal(canDamageWorldCrate({ kind: 'silver_metallic' }), false);
  assert.equal(canDamageWorldCrate({ kind: 'gold_metallic' }), false);
  assert.equal(canDamageWorldCrate({ kind: 'red', indestructible: true }), false);

  // 2. Silver Metallic Box Pad Boost -> Instant Overpower Weapon + 300 G
  const silverBoost = evaluateSpecialMetallicCratePadBoost('silver_metallic');
  assert.equal(silverBoost.kind, 'silver_metallic');
  assert.equal(silverBoost.bonusGold, 300);
  assert.equal(silverBoost.boostType, 'overpower_weapon');
  assert.equal(silverBoost.buildOrder, '2x2x1');

  // 3. Shiny Gold Metallic Box Pad Boost -> Instant 2x2x2 Overpower Vehicle (Heavy Tank) + 600 G
  const goldBoost = evaluateSpecialMetallicCratePadBoost('gold_metallic');
  assert.equal(goldBoost.kind, 'gold_metallic');
  assert.equal(goldBoost.bonusGold, 600);
  assert.equal(goldBoost.boostType, 'overpower_vehicle');
  assert.equal(goldBoost.buildOrder, '2x2x2');
  assert.equal(goldBoost.filledSlots.filter((s) => s !== 'empty').length, 8);
});

test('Role UI formatting uses "Role : <Noun>" and Autonomous Tactical Escort AI eliminates rigid mirroring on Follower role', () => {
  // 1. Role UI format
  assert.equal(formatBuddyRoleUiLabel('HARVEST'), 'Role : Harvester');
  assert.equal(formatBuddyRoleUiLabel('ATTACK'), 'Role : Attacker');
  assert.equal(formatBuddyRoleUiLabel('FOLLOW'), 'Role : Follower');
  assert.equal(formatBuddyRoleUiLabel('DEFEND'), 'Role : Defender');

  // 2. Comfort Zone (2.5m - 4.2m): Follower stays relaxed and does NOT mirror small player shifts
  const inComfortZone = evaluateAutonomousFollowerEscortStep({
    followerId: '2',
    followerX: 0,
    followerZ: 0,
    followerVx: 0,
    followerVz: 0,
    followerYaw: 0,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0.5,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 3.2,
    playerZ: 0,
    playerVx: 0,
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: null,
    nearbyItemsAndCrates: [],
    combatRangeMeters: 15.5,
    dt: 0.05,
  });
  assert.equal(inComfortZone.isInsideComfortZone, true);
  assert.ok(Math.hypot(inComfortZone.vx, inComfortZone.vz) < 0.01, 'Follower inside comfort zone must not mirror small player movements');

  // 3. Delayed Elastic Pursuit: When leader moves > 4.2m away, Follower waits 0.22s reaction delay before pursuing smoothly
  const preReaction = evaluateAutonomousFollowerEscortStep({
    followerId: '2',
    followerX: 0,
    followerZ: 0,
    followerVx: 0,
    followerVz: 0,
    followerYaw: 0,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 8.0,
    playerZ: 0,
    playerVx: 5.0,
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: null,
    nearbyItemsAndCrates: [],
    combatRangeMeters: 15.5,
    dt: 0.10, // < 0.22s reaction threshold
  });
  assert.equal(preReaction.isPursuingPlayer, false);
  assert.ok(preReaction.reactionTimerSec > 0.09);

  const postReaction = evaluateAutonomousFollowerEscortStep({
    followerId: '2',
    followerX: 0,
    followerZ: 0,
    followerVx: preReaction.vx,
    followerVz: preReaction.vz,
    followerYaw: preReaction.yaw,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0.16,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 8.0,
    playerZ: 0,
    playerVx: 5.0,
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: null,
    nearbyItemsAndCrates: [],
    combatRangeMeters: 15.5,
    dt: 0.08, // crosses 0.22s reaction threshold -> pursues!
  });
  assert.equal(postReaction.isPursuingPlayer, true);
  assert.ok(postReaction.vx > 0.2, 'Follower must smoothly accelerate toward leader after reaction delay');

  // 4. Independent Combat Engagement: When enemy enters weapon range, Follower independently aims and strafes
  const combatStep = evaluateAutonomousFollowerEscortStep({
    followerId: '2',
    followerX: 0,
    followerZ: 0,
    followerVx: 0,
    followerVz: 0,
    followerYaw: 0,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 3.0,
    playerZ: 0,
    playerVx: 0,
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: { x: 0, z: -10.0, dist: 10.0 },
    nearbyItemsAndCrates: [],
    combatRangeMeters: 15.5,
    dt: 0.08,
  });
  assert.equal(combatStep.isEngagingEnemy, true);
  assert.equal(combatStep.shouldFire, true);
  assert.ok(Math.hypot(combatStep.vx, combatStep.vz) > 0.2, 'Follower must strafe tactically while engaging enemy');
  assert.ok(combatStep.yaw > 0, 'Follower must smoothly rotate yaw toward enemy at (0, -10)');

  // 5. Proactive Nearby (< 3.0m) Pickup / Crate Collection when out of combat
  const pickupStep = evaluateAutonomousFollowerEscortStep({
    followerId: '2',
    followerX: 0,
    followerZ: 0,
    followerVx: 0,
    followerVz: 0,
    followerYaw: 0,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 3.0,
    playerZ: 0,
    playerVx: 0,
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: null,
    nearbyItemsAndCrates: [{ id: 'crate_99', kind: 'crate', x: 0, z: 2.2, dist: 2.2 }],
    combatRangeMeters: 15.5,
    dt: 0.08,
  });
  assert.equal(pickupStep.targetPickupOrCrateId, 'crate_99');
  assert.ok(pickupStep.vz > 0.2, 'Follower must move toward nearby < 3.0m item/crate');

  // 6. HARVEST role never falls back to FOLLOW_COMMANDER even when pad is temporarily full or no crates are nearby
  const harvestWhenNoCrate = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Infuntry',
    weaponId: 'pistol',
    carryingCrate: false,
    hp: 100,
    maxHp: 100,
    commandMode: 'HARVEST',
    ownerBuildOrder: '1x1x2',
    ownerPadHasSpace: false,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: false,
    ownerAliveBuddyCount: 2,
    ownerHasBuiltTurret: true,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: null,
    nearestEnemyDist: null,
    nearestFreeCrateDist: null,
    nearestGroundWeaponDist: null,
    nearestEmptyVehicleDist: null,
  });
  assert.equal(
    harvestWhenNoCrate.action,
    'HARVEST_CRATE',
    'Unit in HARVEST role must stay on HARVEST_CRATE duty and NEVER fall back to FOLLOW_COMMANDER',
  );

  // 7. Intelligent FOLLOW A* Pathfinder around obstacle wall:
  //    Build a solid fence wall at z = 0 from x = -20 to x = +8 (gate opening at x > +8).
  //    Follower is at (0, -8) and player is at (0, +8) on the other side of the fence.
  //    Instead of walking straight +Z into the wall, Follower uses its own A* pathfinder to steer +X toward the gate!
  const obstacleGrid = createAStarNavGrid(-24, 24, -24, 24, 1.5);
  rasterizeObbObstacleToNavGrid(obstacleGrid, -6.0, 0.0, 14.0, 0.75, 0, 0.45);
  const pathfoundFollow = evaluateAutonomousFollowerEscortStep({
    followerId: '3',
    followerX: 0,
    followerZ: -8,
    followerVx: 0,
    followerVz: 0,
    followerYaw: 0,
    followerMaxSpeed: 7.1,
    followerCarryingCrate: false,
    reactionTimerSec: 0.30,
    idleLookTimerSec: 1.0,
    idleLookYaw: 0,
    strafeTimerSec: 0.5,
    strafeSign: 1,
    playerX: 0,
    playerZ: 8,
    playerVx: -6.0, // Player moving -X, Follower must NOT mirror -X and must instead route +X to the gate!
    playerVz: 0,
    playerCarryingCrate: false,
    alliedFollowers: [],
    nearestEnemy: null,
    nearbyItemsAndCrates: [],
    combatRangeMeters: 15.5,
    navGrid: obstacleGrid,
    dt: 0.08,
  });
  assert.equal(pathfoundFollow.isPursuingPlayer, true);
  assert.equal(pathfoundFollow.usedAStarPathfinding, true);
  assert.ok(pathfoundFollow.pathWaypoints.length > 4);
  assert.ok(
    pathfoundFollow.vx > 0.25,
    'Follower must steer +X toward the open gate via its own A* pathfinder (even while player moves -X)',
  );
});

test('AI excludes crates inside teammate/enemy bases, Kiosk supports max-6 continuous auto-burst build queue, and unarmed Attacker returns to base weapon stock', () => {
  // 1. Base Crate Exclusion: AI belonging to Blue Plot 0 (centerX = -45, centerZ = 75)
  //    - Crate inside Blue Plot 0 (-46.8, 68.5) -> ALLOWED (false)
  //    - Crate inside Teammate Blue Plot 1 (-15.0, 68.5) -> EXCLUDED (true)
  //    - Crate inside Enemy Red Plot 0 (-45.0, -68.5) -> EXCLUDED (true)
  //    - Crate in Open Warzone (0.0, 12.0) -> ALLOWED (false)
  assert.equal(isCrateInsideOtherOrEnemyBase(-46.8, 68.5, 'blue', 0), false);
  assert.equal(isCrateInsideOtherOrEnemyBase(-15.0, 68.5, 'blue', 0), true);
  assert.equal(isCrateInsideOtherOrEnemyBase(15.0, 68.5, 'blue', 0), true);
  assert.equal(isCrateInsideOtherOrEnemyBase(-45.0, -68.5, 'blue', 0), true);
  assert.equal(isCrateInsideOtherOrEnemyBase(0.0, 12.0, 'blue', 0), false);

  const selectedCrate = selectSmartCrateForAiHarvester(
    -20.0,
    55.0,
    [
      // Closer crate, but inside teammate Blue Plot 1 -> MUST BE IGNORED
      { id: 1, kind: 'red' as const, x: -15.0, z: 68.5, state: 'grounded' },
      // Crate inside Enemy Red Base -> MUST BE IGNORED
      { id: 2, kind: 'red' as const, x: -15.0, z: -68.5, state: 'grounded' },
      // Crate in open warzone -> MUST BE SELECTED
      { id: 3, kind: 'red' as const, x: -20.0, z: 25.0, state: 'grounded' },
    ],
    ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    ['red', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    [],
    true,
    'blue',
    0,
  );
  assert.equal(
    selectedCrate.selectedCrate?.id,
    3,
    'AI Harvester must ignore crates inside teammate or enemy bases',
  );

  // 2. Continuous Build Queue (max 6 items) + Auto-Burst when Hologram Fulfilled
  assert.equal(MAX_KIOSK_BUILD_QUEUE, 6);
  let qRes = enqueueKioskBuildRecipe([], 'pistol_uzi');
  qRes = enqueueKioskBuildRecipe(qRes.queue, 'assault_plasma');
  qRes = enqueueKioskBuildRecipe(qRes.queue, 'bazooka');
  qRes = enqueueKioskBuildRecipe(qRes.queue, 'buddy_infantry');
  qRes = enqueueKioskBuildRecipe(qRes.queue, 'gatling_mortar');
  qRes = enqueueKioskBuildRecipe(qRes.queue, 'laser_gun');
  // 7th item should be rejected (capped at 6)
  const overflowQueue = enqueueKioskBuildRecipe(qRes.queue, 'supazooka');
  assert.equal(qRes.queue.length, 6);
  assert.equal(overflowQueue.enqueued, false);
  assert.equal(overflowQueue.queue.length, 6);

  // When 'pistol_uzi' (needs 1 'red' crate in slot 0) has its hologram target fulfilled,
  // evaluatePadHologramState reports isFulfilled = true so the box bursts automatically without kicking [F]
  const uziPadState = evaluatePadHologramState(true, true, 'pistol_uzi', [
    'red',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(uziPadState.isFulfilled, true);

  // Advancing the build queue after auto-bursting 'pistol_uzi' activates 'assault_plasma' next
  const afterFirstCraft = advanceKioskBuildQueueOnCraft(qRes.queue);
  assert.equal(afterFirstCraft.queue.length, 5);
  assert.equal(afterFirstCraft.nextActiveRecipe, 'assault_plasma');

  // Removing index 1 ('bazooka') leaves 4 items
  const afterRemove = removeKioskBuildQueueAtIndex(afterFirstCraft.queue, 1);
  assert.equal(afterRemove.queue.length, 4);
  assert.equal(afterRemove.queue[0], 'assault_plasma');
  assert.equal(afterRemove.queue[1], 'buddy_infantry');

  // 3. Unarmed Attacker AI Intelligence: returns to base weapon stock when unarmed
  const unarmedAttackerWithStockAtBase = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Infuntry',
    weaponId: 'unarmed',
    carryingCrate: false,
    hp: 100,
    maxHp: 100,
    commandMode: 'ATTACK',
    ownerBuildOrder: '1x1x1',
    ownerPadHasSpace: true,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: false,
    ownerAliveBuddyCount: 2,
    ownerHasBuiltTurret: false,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: null,
    nearestEnemyDist: 30,
    nearestFreeCrateDist: 10,
    nearestGroundWeaponDist: 95, // Far away back at base pad stock
    nearestEmptyVehicleDist: null,
  });
  assert.equal(
    unarmedAttackerWithStockAtBase.action,
    'EQUIP_GROUND_WEAPON',
    'Unarmed Attacker must travel back to base weapon stock even when far away (> 36m)',
  );

  const unarmedAttackerWaitingForStock = evaluateBuiltBuddySmartAiDecision({
    buddyClass: 'Infuntry',
    weaponId: 'unarmed',
    carryingCrate: false,
    hp: 100,
    maxHp: 100,
    commandMode: 'ATTACK',
    ownerBuildOrder: '1x1x1',
    ownerPadHasSpace: true,
    ownerPadReadyToCraft: false,
    ownerIsAiCommander: false,
    ownerAliveBuddyCount: 2,
    ownerHasBuiltTurret: false,
    ownerHasBuiltVehicle: false,
    woundedAllyDist: null,
    nearestEnemyDist: 30,
    nearestFreeCrateDist: 10,
    nearestGroundWeaponDist: null, // No weapon dropped yet -> return to base pad stock area
    nearestEmptyVehicleDist: null,
  });
  assert.equal(
    unarmedAttackerWaitingForStock.action,
    'EQUIP_GROUND_WEAPON',
    'Unarmed Attacker without any weapon must return to base weapon stock area instead of charging unarmed',
  );

  // 4. Kiosk Side Platform 3D Hologram Shape & Progress Counter (e.g. "1/4", "1/2")
  const gatlingHolo = evaluateKioskSideHologramDisplay(
    true,
    'gatling_mortar',
    '2x2x1',
    ['super', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    ['gatling_mortar', 'buddy_infantry'],
  );
  assert.equal(gatlingHolo.visible, true);
  assert.equal(gatlingHolo.modelKind, 'gatling_mortar');
  assert.equal(gatlingHolo.progressFractionText, '1/4');
  assert.equal(gatlingHolo.filledCrates, 1);
  assert.equal(gatlingHolo.targetCrates, 4);
  assert.ok(gatlingHolo.subtitleText.includes('1/4'));
  assert.ok(gatlingHolo.titleText.includes('TITAN-6 ROTARY GATLING'));

  const squadHolo = evaluateKioskSideHologramDisplay(
    true,
    'buddy_infantry',
    '1x1x2',
    ['red', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    ['buddy_infantry'],
  );
  assert.equal(squadHolo.modelKind, 'buddy_unit');
  assert.equal(squadHolo.progressFractionText, '1/2');

  // 5. Kicking ([F]) stacked boxes on Crate Pad cancels build and shatters into small items (Pistol, Grenade, Medkit, etc.)
  const emptyCancel = evaluatePadCancelKickShatterDrops([
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
    'empty',
  ]);
  assert.equal(emptyCancel.cancelled, false);
  assert.equal(emptyCancel.drops.length, 0);

  const shatterTwoCrates = evaluatePadCancelKickShatterDrops(
    ['red', 'super', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    () => 0.1,
  );
  assert.equal(shatterTwoCrates.cancelled, true);
  assert.equal(shatterTwoCrates.shatteredCrateCount, 2);
  assert.equal(shatterTwoCrates.drops.length, 4);
  assert.ok(
    shatterTwoCrates.drops.some((d) => d.kind === 'weapon' && d.weaponId === 'pistol'),
    'Shattered pad crates must include Pistol drop',
  );
  assert.ok(
    shatterTwoCrates.drops.some((d) => d.kind === 'secondary' && d.secondaryId === 'hand_grenade'),
    'Shattered pad crates must include Hand Grenade drop',
  );
  assert.ok(
    shatterTwoCrates.drops.some((d) => d.kind === 'health'),
    'Shattered pad crates must include Medkit drop',
  );
});

test('HT-88 Dump Truck 4-crate hydraulic vessel + Kiosk recipe & ST-01 Tank obstacle climbing + turret recoil', () => {
  // 1. HT-88 Dump Truck Kiosk recipe & 4-crate (2x2) vessel capacity + hydraulic cycle
  assert.equal(DUMP_TRUCK_MAX_CRATES, 4);
  const truckRecipe = KIOSK_BUILD_PRIORITY_RECIPES.dump_truck;
  assert.equal(truckRecipe.id, 'dump_truck');
  assert.equal(truckRecipe.buildOrder, '2x2x1');
  assert.equal(truckRecipe.targetCrates, 4);

  const truckHolo = evaluateKioskSideHologramDisplay(
    true,
    'dump_truck',
    '2x2x1',
    ['red', 'red', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
    ['dump_truck'],
  );
  assert.equal(truckHolo.visible, true);
  assert.equal(truckHolo.modelKind, 'truck');
  assert.equal(truckHolo.progressFractionText, '2/4');

  const hydPeak = evaluateDumpTruckHydraulicCycle(0.7);
  assert.equal(hydPeak.phase, 'dumping');
  assert.ok(hydPeak.vesselTiltRad > 0.72, 'Hydraulic dump vessel must tilt upward during unload');
  assert.ok(hydPeak.tailgateOpenRad > 0.6, 'Rear tailgate must swing open during hydraulic unload');
  assert.ok(hydPeak.pistonExtension > 0.8, 'Telescoping hydraulic rams must extend during dump');

  // 2. ST-01 Tank climbs over low rocks and stacked pipes (height <= 1.68m), blocked if too tall
  assert.equal(TANK_MAX_CLIMBABLE_OBSTACLE_HEIGHT, 1.68);
  assert.equal(isTankClimbableProp('river_rock', 1.0), true);
  assert.equal(isTankClimbableProp('pipe_cluster', 1.0), true);
  assert.equal(isTankClimbableProp('pipe_cluster_1b', 1.0), true);
  assert.equal(isTankClimbableProp('giant_pipe', 1.0), true);
  assert.equal(isTankClimbableProp('concrete_pipe', 1.0), true);
  assert.equal(isTankClimbableProp('river_rock', 2.5), false); // 0.92 * 2.5 = 2.30m > 1.68m -> too tall!
  assert.equal(isTankClimbableProp('pipe_cluster', 1.6), false); // 1.28 * 1.6 = 2.048m > 1.68m -> too tall!
  assert.equal(isTankClimbableProp('shipping_container', 1.0), false);
  assert.ok((getTankClimbableObstacleVerticalHeight('pipe_cluster', 1.0) ?? 0) > 1.0);

  const climbOverPipe = evaluateTankClimbableObstacleElevation(10, 20, 0, [
    {
      alive: true,
      kind: 'pipe_cluster',
      x: 10,
      z: 20,
      radius: 1.58,
      halfX: 1.25,
      halfZ: 2.35,
      rotY: 0,
      scale: 1.0,
    },
  ]);
  assert.equal(climbOverPipe.isClimbing, true);
  assert.ok(climbOverPipe.climbY > 0.8, 'Tank on top of stacked pipes must elevate smoothly');

  const approachRock = evaluateTankClimbableObstacleElevation(8.9, 20, 0, [
    {
      alive: true,
      kind: 'river_rock',
      x: 10,
      z: 20,
      radius: 1.08,
      rotY: 0,
      scale: 1.0,
    },
  ]);
  assert.equal(approachRock.isClimbing, true);
  assert.ok(approachRock.pitchRad !== 0, 'Tank approaching a rock must pitch its hull');

  // 3. ST-01 Tank 4-part turret + barrel + hull recoil
  const recoilPeak = evaluateBlitzTankShotRecoilPose(0.19, 0.24);
  assert.ok(recoilPeak.turretSlideBack > 0.14, 'Turret must slide backward on cannon shot');
  assert.ok(recoilPeak.turretLiftY > 0.04, 'Turret must lift slightly on cannon shot');
  assert.ok(recoilPeak.turretPitchRad > 0.08, 'Turret must pitch upward on cannon shot');
  assert.ok(recoilPeak.barrelSlideBack > 0.14, 'Barrel must slide backward on cannon shot');
  assert.ok(recoilPeak.bodyLiftY > 0.03, 'Tank hull must hop slightly on cannon shot');
});

test('Unified 1.32m crate size, 0.1s Jump Input Buffer, and Player Invincibility Frames (10 Hz blink + knockback)', () => {
  // 1. Unified 1:1 crate size across ground, carried overhead, and Crate Pad slots/holograms
  assert.equal(UNIFIED_WORLD_CRATE_SIZE, 1.32);
  assert.deepEqual(BUILD_ORDER_SPECS['1x1x1'].ghostBoxCenter, [-0.95, 0.93, -0.95]);
  assert.deepEqual(BUILD_ORDER_SPECS['1x1x1'].ghostBoxSize, [1.34, 1.34, 1.34]);
  assert.deepEqual(BUILD_ORDER_SPECS['1x1x2'].ghostBoxCenter, [-0.95, 1.59, -0.95]);
  assert.deepEqual(BUILD_ORDER_SPECS['1x1x2'].ghostBoxSize, [1.34, 2.66, 1.34]);

  // 2. Jump input buffer (0.1s):
  //    a) Pressing jump while airborne 0.06s before landing buffers the jump, counts down each frame,
  //       fires on the first grounded frame while timer > 0, and resets timer to 0 so one press gives one jump!
  assert.equal(JUMP_BUFFER_DURATION_SEC, 0.1);
  const pressInAir = stepBuddyJumpPhysicsWithBuffer(0.18, -3.5, false, 0, true, 1.0, false, 0.03);
  assert.equal(pressInAir.justJumped, false, 'Still airborne -> buffered, not fired yet');
  assert.equal(pressInAir.jumpBufferTimer, 0.1, 'Press sets buffer timer to 0.1s');

  // Next frame (dt = 0.04s): player touches down while timer is 0.06s (> 0) -> fires jump immediately and resets timer to 0!
  const touchdownFire = stepBuddyJumpPhysicsWithBuffer(
    pressInAir.jumpOffset,
    pressInAir.vy,
    pressInAir.isGrounded,
    pressInAir.jumpBufferTimer,
    false,
    1.0,
    false,
    0.04,
  );
  assert.equal(touchdownFire.justJumped, true, 'Buffered jump must fire on the first grounded frame');
  assert.equal(touchdownFire.isGrounded, false);
  assert.ok(touchdownFire.vy > 9.0);
  assert.equal(touchdownFire.jumpBufferTimer, 0, 'Buffer timer must reset to 0 when jump fires');

  //    b) Pressing jump too early (> 0.1s before landing) expires the buffer timer before touchdown
  let timer = 0.1;
  let offset = 1.2;
  let vy = -2.0;
  let grounded = false;
  for (let i = 0; i < 4; i++) {
    const step = stepBuddyJumpPhysicsWithBuffer(offset, vy, grounded, timer, false, 1.0, false, 0.03);
    offset = step.jumpOffset;
    vy = step.vy;
    grounded = step.isGrounded;
    timer = step.jumpBufferTimer;
    assert.equal(step.justJumped, false);
  }
  assert.equal(timer, 0, 'Buffer timer must count down to 0 after > 0.1s');

  // 3. Player Invincibility Frames (0.5 to 1.0s), 10 Hz blink, and knockback away from damage source
  assert.ok(PLAYER_INVINCIBILITY_DURATION_SEC >= 0.5 && PLAYER_INVINCIBILITY_DURATION_SEC <= 1.0);
  assert.equal(PLAYER_INVINCIBILITY_BLINK_HZ, 10);

  // First hit from source at (0, 0) while player is at (3, 4): applies damage, starts i-frames, knocks player away (+0.6, +0.8)
  const hit1 = applyPlayerDamageWithInvincibilityAndKnockback({
    hp: 30,
    invincibilityTimer: 0,
    x: 3,
    z: 4,
    vx: 0,
    vz: 0,
    vy: 0,
    damage: 10,
    sourceX: 0,
    sourceZ: 0,
  });
  assert.equal(hit1.damageApplied, true);
  assert.equal(hit1.hp, 20);
  assert.equal(hit1.invincibilityTimer, PLAYER_INVINCIBILITY_DURATION_SEC);
  assert.ok(hit1.knockbackDirX > 0.59 && hit1.knockbackDirX < 0.61);
  assert.ok(hit1.knockbackDirZ > 0.79 && hit1.knockbackDirZ < 0.81);
  assert.ok(hit1.vx > 5.0 && hit1.vz > 7.0, 'Must push player away from the damage source');

  // Second hit during the invincibility window is completely ignored!
  const hit2Ignored = applyPlayerDamageWithInvincibilityAndKnockback({
    hp: hit1.hp,
    invincibilityTimer: hit1.invincibilityTimer,
    x: 3.5,
    z: 4.5,
    vx: hit1.vx,
    vz: hit1.vz,
    vy: hit1.vy,
    damage: 15,
    sourceX: 0,
    sourceZ: 0,
  });
  assert.equal(hit2Ignored.damageApplied, false, 'Must ignore all further damage during invincibility window');
  assert.equal(hit2Ignored.hp, 20);

  // Verify 10 Hz blink toggles sprite visibility on and off during the window and restores visible=true when expired
  let blinkTimer = hit1.invincibilityTimer;
  let transitions = 0;
  let prevVis = stepPlayerInvincibilityState(blinkTimer, 0).spriteVisible;
  for (let i = 0; i < 30; i++) {
    const st = stepPlayerInvincibilityState(blinkTimer, 0.025);
    blinkTimer = st.invincibilityTimer;
    if (st.spriteVisible !== prevVis) {
      transitions++;
      prevVis = st.spriteVisible;
    }
  }
  assert.ok(transitions >= 12, `Expected ~15 visibility toggles at 10 Hz over 0.75s, got ${transitions}`);
  assert.equal(blinkTimer, 0);
  assert.equal(stepPlayerInvincibilityState(0, 0.016).spriteVisible, true);
});

test('AI Ranged Combat Standoff, 5-Slot Tactical Loadout (3 Handheld + 2 Tactical, Ammo Badge, Click-to-Swap, Refill), Base Center Pad Drop, and Warzone Explosive Barrel Drops', () => {
  // 1. AI Ranged Combat Intelligence: shoots directly from long range instead of chasing into melee contact
  const rangedHold = evaluateAiRangedCombatStandoffBehavior({
    aiX: 0,
    aiZ: 0,
    enemyX: 14.5,
    enemyZ: 0,
    weaponId: 'rifle',
    ammo: 90,
    strafeSign: 1,
  });
  assert.equal(rangedHold.canShootNow, true, 'Armed AI at 14.5m must fire directly from afar');
  assert.equal(rangedHold.movementMode, 'hold_and_strafe', 'Armed AI at optimal range holds & strafes instead of chasing');

  const rangedKite = evaluateAiRangedCombatStandoffBehavior({
    aiX: 0,
    aiZ: 0,
    enemyX: 4.8,
    enemyZ: 0,
    weaponId: 'rocket',
    ammo: 18,
    strafeSign: -1,
  });
  assert.equal(rangedKite.canShootNow, true, 'Armed AI at 4.8m still fires');
  assert.equal(rangedKite.movementMode, 'retreat_kite', 'Armed AI too close retreats/kites back to standoff distance');
  assert.ok(rangedKite.goalX < 0, 'Goal X must be behind the AI (away from the enemy at +4.8)');

  const unarmedMelee = evaluateAiRangedCombatStandoffBehavior({
    aiX: 0,
    aiZ: 0,
    enemyX: 12.0,
    enemyZ: 0,
    weaponId: 'unarmed',
    ammo: 0,
    strafeSign: 1,
  });
  assert.equal(unarmedMelee.canShootNow, false);
  assert.equal(unarmedMelee.movementMode, 'melee_chase');

  // 2. Dynamic 5-Slot Tactical Loadout (3 Handheld Weapons + 2 Tactical Secondary Items: Hand Grenade & Land Mine)
  assert.equal(MAX_HANDHELD_WEAPON_SLOTS, 3);
  assert.equal(MAX_TACTICAL_ITEM_SLOTS, 2);

  // Starting with only Pistol (60 ammo) -> ONLY Pistol appears in bottom HUD (Rifle/Bazooka hidden when not owned!)
  let loadout = createInitialBuddyTacticalLoadout('pistol', 60, 'none', 0);
  let badges = getVisibleHudWeaponAndTacticalBadges(loadout);
  assert.equal(badges.length, 1, 'Unowned weapons must NOT appear in bottom HUD');
  assert.equal(badges[0].label, 'PISTOL');
  assert.equal(badges[0].ammoCount, 60, 'Badge number must show ammo count, not static slot number');
  assert.equal(badges[0].isActive, true);

  // Attempting to select unowned Bazooka does nothing
  loadout = selectHandheldWeaponInLoadout(loadout, 'bazooka');
  assert.equal(loadout.activeWeaponSlotId, 'pistol');

  // Equip Rifle and Bazooka (up to 3 handheld weapons) + Hand Grenade and Land Mine (2 tactical items)
  loadout = equipOrSwapDroppedWeaponInLoadout(loadout, 'Assault Rifle', 75).updatedLoadout;
  loadout = equipOrSwapDroppedWeaponInLoadout(loadout, 'Bazooka', 16).updatedLoadout;
  loadout = addTacticalSecondaryToLoadout(loadout, 'hand_grenade', 3);
  loadout = addTacticalSecondaryToLoadout(loadout, 'land_mine', 2);

  badges = getVisibleHudWeaponAndTacticalBadges(loadout);
  assert.equal(badges.length, 5, 'Should display 3 carried handheld weapons + 2 tactical secondary items');
  assert.deepEqual(
    badges.map((b) => [b.label, b.ammoCount]),
    [
      ['PISTOL', 60],
      ['RIFLE', 75],
      ['BAZOOKA', 16],
      ['GRENADE', 3],
      ['LAND MINE', 2],
    ],
  );

  // Clicking/swapping a 4th weapon (Laser) when 3 handheld slots are full swaps out the active weapon (Bazooka) and returns it to drop on the ground
  const swapRes = equipOrSwapDroppedWeaponInLoadout(loadout, 'Laser Beam', 50);
  assert.equal(swapRes.action, 'swapped');
  assert.equal(swapRes.droppedPreviousWeapon?.slotId, 'bazooka');
  assert.equal(swapRes.droppedPreviousWeapon?.remainingAmmo, 16);
  loadout = swapRes.updatedLoadout;
  assert.equal(loadout.handheldWeapons.length, 3, 'Handheld weapon slots capped at 3');
  assert.equal(loadout.activeWeaponSlotId, 'laser');

  // Consuming ammo and refilling from enemy kill, crate destroy, and supply drop
  loadout = consumeActiveWeaponAmmoOnShot(loadout);
  assert.equal(loadout.handheldWeapons.find((w) => w.slotId === 'laser')?.ammo, 49);

  loadout = refillLoadoutAmmoFromSource(loadout, 'enemy_kill');
  assert.equal(loadout.handheldWeapons.find((w) => w.slotId === 'laser')?.ammo, 73);
  loadout = refillLoadoutAmmoFromSource(loadout, 'crate_destroy');
  assert.equal(loadout.handheldWeapons.find((w) => w.slotId === 'laser')?.ammo, 93);
  loadout = refillLoadoutAmmoFromSource(loadout, 'supply_drop');
  assert.equal(loadout.handheldWeapons.find((w) => w.slotId === 'laser')?.ammo, 153);

  // Consuming tactical secondary items (Granat & Land Mine)
  const useGrenade = consumeTacticalSecondaryInLoadout(loadout, 'hand_grenade');
  assert.equal(useGrenade.consumed, true);
  assert.equal(useGrenade.updatedLoadout.grenadeCount, 2);

  const useMine = consumeTacticalSecondaryInLoadout(useGrenade.updatedLoadout, 'land_mine');
  assert.equal(useMine.consumed, true);
  assert.equal(useMine.updatedLoadout.landMineCount, 1);

  // 3. Base Crate Pad Pop-Out Inward to Base Center (never flying over the right perimeter fence)
  // Blue base: plotCenterX = -42, padX = -37.2, right fence is at -32.4. Pop-out must go in -X toward plotCenterX!
  const bluePadPop = computeStackingPadWeaponPopOutTrajectory(-37.2, 83.8, 0, 1, 1);
  assert.ok(bluePadPop.vx < 0, 'Blue pad weapon pop-out must launch inward (-X) toward the center of the base');
  assert.ok(
    bluePadPop.landingX < -37.2 && bluePadPop.landingX > -42.0,
    `Blue pad weapon must land in the middle of the base courtyard, got landingX=${bluePadPop.landingX}`,
  );

  // Red base: plotCenterX = 42, padX = 37.2, left fence is at 32.4. Pop-out must go in +X toward plotCenterX!
  const redPadPop = computeStackingPadWeaponPopOutTrajectory(37.2, -83.8, 0, 1, -1);
  assert.ok(redPadPop.vx > 0, 'Red pad weapon pop-out must launch inward (+X) toward the center of the base');
  assert.ok(
    redPadPop.landingX > 37.2 && redPadPop.landingX < 42.0,
    `Red pad weapon must land in the middle of the base courtyard, got landingX=${redPadPop.landingX}`,
  );

  // 4. Random Warzone Explosive Barrel Drop Scheduler
  assert.equal(WARZONE_EXPLOSIVE_BARREL_DROP_INTERVAL_SEC, 8.0);
  assert.equal(MAX_ACTIVE_WARZONE_EXPLOSIVE_BARRELS, 16);
  const step1 = stepWarzoneExplosiveBarrelDropTimer(5.0, 6, 2.0);
  assert.equal(step1.shouldDropBarrel, false);
  assert.equal(step1.nextTimerSec, 7.0);
  const step2 = stepWarzoneExplosiveBarrelDropTimer(step1.nextTimerSec, 6, 1.5);
  assert.equal(step2.shouldDropBarrel, true);
  assert.equal(step2.nextTimerSec, 0);
});

test('Global Movement Speed & Road Speed Boost: +45% Infantry/Harvester speed, reduced crate carry penalty (0.94x), +35% Tank/Truck speed & turn rate, +20% Asphalt/Zebra boost with particles, and synchronized walk cycle & AI anti-overshoot', () => {
  // 1. Infantry & Harvester (Calibrated human speed: 4.6 m/s Player, 5.0 m/s AI & crate carry multiplier 0.94x)
  assert.equal(INFANTRY_SPEED_BOOST_FACTOR, 1.0);
  assert.ok(Math.abs(PLAYER_BASE_FOOT_SPEED - 4.6) < 1e-6);
  assert.ok(Math.abs(AI_BASE_FOOT_SPEED - 5.0) < 1e-6);
  assert.equal(CRATE_CARRY_SPEED_MULTIPLIER, 0.94);

  // Off-road (0, 0 is grass island) vs On-road (-13, 0 is asphalt highway) vs Zebra Crosswalk (-18, 42.0)
  const offRoadSurface = evaluateRoadSurfaceSpeedBoost(0, 0);
  assert.equal(offRoadSurface.onRoadOrZebra, false);
  assert.equal(offRoadSurface.speedMultiplier, 1.0);

  const playerOffRoadSpeed = computeBuddyFootMoveSpeed({
    isPlayer: true,
    classSpeedMultiplier: 1.0,
    carryingCrate: false,
    onRoadOrZebra: offRoadSurface.onRoadOrZebra,
  });
  assert.ok(Math.abs(playerOffRoadSpeed - 4.6) < 1e-4);

  const harvesterCarryingCrateOffRoad = computeBuddyFootMoveSpeed({
    isPlayer: false,
    classSpeedMultiplier: 1.05,
    carryingCrate: true,
    onRoadOrZebra: false,
  });
  assert.ok(
    Math.abs(harvesterCarryingCrateOffRoad - AI_BASE_FOOT_SPEED * 1.05 * 0.94) < 1e-4,
    'Harvester carrying crate retains 94% of its speed',
  );

  // 2. Road Speed Boost (+20% automatic bonus on asphalt road AND zebra crosswalk)
  assert.equal(ROAD_SPEED_BOOST_MULTIPLIER, 1.2);
  const roadSurface = evaluateRoadSurfaceSpeedBoost(-13, 0);
  assert.equal(roadSurface.onAsphaltRoad, true);
  assert.equal(roadSurface.onRoadOrZebra, true);
  assert.equal(roadSurface.speedMultiplier, 1.2);

  const zebraSurface = evaluateRoadSurfaceSpeedBoost(-18.0, 42.0);
  assert.equal(zebraSurface.onZebraCrosswalk, true);
  assert.equal(zebraSurface.onRoadOrZebra, true);
  assert.equal(zebraSurface.speedMultiplier, 1.2);

  const playerOnRoadSpeed = computeBuddyFootMoveSpeed({
    isPlayer: true,
    classSpeedMultiplier: 1.0,
    carryingCrate: false,
    onRoadOrZebra: roadSurface.onRoadOrZebra,
  });
  assert.ok(Math.abs(playerOnRoadSpeed - 4.6 * 1.2) < 1e-4);

  // 3. Vehicles (+35% top speed, +35% initial acceleration, faster steering turn rate, +20% on road)
  assert.equal(VEHICLE_SPEED_AND_ACCEL_BOOST_FACTOR, 1.35);
  assert.ok(Math.abs(AI_TANK_BASE_DRIVE_SPEED - 6.5 * 1.35) < 1e-6);

  const tankStepOffRoad = stepBlitzTankTrackedPhysics(
    { currentDriveSpeed: 10.8, hullYaw: 0, vx: 0, vz: 0 },
    { throttle: 1, turn: 1, boost: false, onRoad: false },
    0.1,
  );
  const tankStepOnRoad = stepBlitzTankTrackedPhysics(
    { currentDriveSpeed: 10.8, hullYaw: 0, vx: 0, vz: 0 },
    { throttle: 1, turn: 1, boost: false, onRoad: true },
    0.1,
  );
  assert.ok(
    tankStepOnRoad.currentDriveSpeed > tankStepOffRoad.currentDriveSpeed,
    'Tank receives +20% road top speed boost on asphalt road',
  );
  assert.ok(
    Math.hypot(tankStepOnRoad.vx, tankStepOnRoad.vz) > Math.hypot(tankStepOffRoad.vx, tankStepOffRoad.vz),
    'Tank accelerates faster on asphalt road',
  );
  assert.ok(
    Math.abs(tankStepOffRoad.turnRateRadPerSec - 4.212) < 1e-3,
    'Tank base turn rate is increased by +35% (4.212 rad/s)',
  );
  assert.ok(
    tankStepOnRoad.turnRateRadPerSec > tankStepOffRoad.turnRateRadPerSec,
    'Tank turns even more responsively on asphalt roads',
  );

  // Dump Truck top speed (+35% -> 19.17 m/s normal, 24.975 m/s boost, and x1.20 on road)
  let truckVelOffRoad = 0;
  let truckVelOnRoad = 0;
  let truckSteer = 0;
  for (let i = 0; i < 60; i++) {
    truckVelOffRoad = stepDumpTruckWheeledPhysics(
      { forwardSpeed: truckVelOffRoad, steerAngle: 0, hullYaw: 0 },
      { throttle: 1, steer: 0, boost: false, onRoad: false },
      0.05,
    ).forwardSpeed;
    const roadStep = stepDumpTruckWheeledPhysics(
      { forwardSpeed: truckVelOnRoad, steerAngle: truckSteer, hullYaw: 0 },
      { throttle: 1, steer: 1, boost: false, onRoad: true },
      0.05,
    );
    truckVelOnRoad = roadStep.forwardSpeed;
    truckSteer = roadStep.steerAngle;
  }
  assert.ok(Math.abs(truckVelOffRoad - 19.17) < 0.15, `Expected ~19.17 m/s off-road top speed, got ${truckVelOffRoad}`);
  assert.ok(
    Math.abs(truckVelOnRoad - 19.17 * 1.2) < 0.2,
    `Expected ~23.004 m/s on-road top speed, got ${truckVelOnRoad}`,
  );
  assert.ok(truckSteer > 0.50, 'Dump truck maintains wide steering authority even at high speed');
  let stationarySteer = 0;
  for (let i = 0; i < 2; i++) {
    stationarySteer = stepDumpTruckWheeledPhysics(
      { forwardSpeed: 0, steerAngle: stationarySteer, hullYaw: 0 },
      { throttle: 0, steer: 1, boost: false },
      0.06,
    ).steerAngle;
  }
  assert.ok(Math.abs(stationarySteer - 0.58) < 1e-3, 'Dump truck reaches widened 0.58 rad max steer angle in 0.12s');

  // 4. Road Speed Boost dust/wind particle emission cadence
  const emitCheck = shouldEmitRoadSpeedBoostParticles({
    onRoadOrZebra: true,
    isGrounded: true,
    groundSpeed: 14.0,
    accumTimerSec: 0.06,
    dt: 0.03,
    isVehicle: false,
  });
  assert.equal(emitCheck.shouldEmit, true);
  assert.ok(emitCheck.particleCount >= 1);
  const noEmitOffRoad = shouldEmitRoadSpeedBoostParticles({
    onRoadOrZebra: false,
    isGrounded: true,
    groundSpeed: 14.0,
    accumTimerSec: 0.06,
    dt: 0.03,
    isVehicle: false,
  });
  assert.equal(noEmitOffRoad.shouldEmit, false);

  // 5. Walk/Run cycle synchronization (prevents foot sliding at high speeds)
  const slowWalk = computeSynchronizedWalkCycleStep({
    currentWalkCycle: 0,
    actualGroundSpeed: 6.0,
    dt: 0.05,
    carryingCrate: false,
  });
  const fastRunRoad = computeSynchronizedWalkCycleStep({
    currentWalkCycle: 0,
    actualGroundSpeed: 16.0,
    dt: 0.05,
    carryingCrate: false,
  });
  assert.ok(
    fastRunRoad.nextWalkCycle > slowWalk.nextWalkCycle * 1.75,
    'Walk cycle phase advances proportionally to actual ground speed so feet never slide',
  );
  assert.ok(
    fastRunRoad.legSwingAmplitude > slowWalk.legSwingAmplitude,
    'Leg swing stride amplitude opens wider when sprinting on a road',
  );

  // 6. AI Pathfinding anti-overshoot synchronization (never overshoots target even at high speed + road boost)
  const nearTargetStep = computeAiPathfindingMovementStep({
    steerDirX: 1.0,
    steerDirZ: 0.0,
    distToGoal: 0.18,
    desiredSpeed: 16.0, // 0.32m step in 0.02s > 0.18m remaining distance!
    dt: 0.02,
    stopRadius: 0.05,
  });
  assert.equal(nearTargetStep.arrived, false);
  assert.ok(
    nearTargetStep.stepDx <= 0.18 + 1e-6,
    `AI single-frame step must never overshoot remaining distance to goal (got stepDx=${nearTargetStep.stepDx})`,
  );

  const arrivedStep = computeAiPathfindingMovementStep({
    steerDirX: 1.0,
    steerDirZ: 0.0,
    distToGoal: 0.04,
    desiredSpeed: 16.0,
    dt: 0.02,
    stopRadius: 0.05,
  });
  assert.equal(arrivedStep.arrived, true);
  assert.equal(arrivedStep.stepDx, 0);
});

test('Continuous Raycast Laser Beam tracks weapon barrel muzzle in real time while walking/rotating and intersects closest enemy, vehicle, crate, or max range with rapid dual-layer pulsation', () => {
  assert.equal(LASER_BEAM_MAX_DISTANCE, 36.0);
  assert.ok(LASER_CORE_RADIUS > 0 && LASER_CORE_RADIUS < LASER_OUTER_GLOW_RADIUS);

  // 1. Real-time muzzle origin & direction track character position, hand/weapon stance offset, walk bob, and body rotation (yaw)
  const facingEast = computeContinuousLaserMuzzleTransform({
    unitX: 10,
    unitY: 0,
    unitZ: 20,
    yaw: 0, // Facing +X
    walkCycle: 0,
    isMoving: false,
    weaponRecoil: 0,
    weaponScale: 1.08,
  });
  // With yaw = 0 (facing +X), forward offset (+Z in rig) projects along +X, and right-hand stance offset (rigX = -0.12) projects along +Z (-leftZ * -0.12 = +0.12)
  assert.ok(facingEast.muzzleOrigin.x > 11.2, `Muzzle must be in front of character along +X, got ${facingEast.muzzleOrigin.x}`);
  assert.ok(Math.abs(facingEast.muzzleOrigin.z - 20.12) < 1e-4, `Muzzle must include right-hand stance offset (+0.12 Z), got ${facingEast.muzzleOrigin.z}`);
  assert.ok(facingEast.muzzleOrigin.y > 1.3 && facingEast.muzzleOrigin.y < 1.4, `Muzzle height matches held rifle barrel tip, got ${facingEast.muzzleOrigin.y}`);
  assert.ok(Math.abs(facingEast.beamDir.x - 1.0) < 1e-5 && Math.abs(facingEast.beamDir.z) < 1e-5);

  // When character rotates 90 degrees counter-clockwise (yaw = Math.PI / 2 -> facing -Z) and walks forward:
  const facingNorthWalking = computeContinuousLaserMuzzleTransform({
    unitX: 12,
    unitY: 0,
    unitZ: 18,
    yaw: Math.PI / 2, // Facing -Z
    walkCycle: Math.PI / 2,
    isMoving: true,
    legSwingAmplitude: 0.65,
    carryingCrate: false,
    weaponRecoil: 0.3,
    weaponScale: 1.08,
  });
  assert.ok(facingNorthWalking.muzzleOrigin.z < 16.8, 'Muzzle sweeps to -Z in front of rotated character');
  assert.ok(facingNorthWalking.walkBobY > 0.015, 'Walking bob vertically translates muzzle with arm/body stride');
  assert.ok(facingNorthWalking.beamDir.z < -0.99, 'Beam direction sweeps in lockstep with character yaw');

  // 2. Raycast intersection picks closest hit among Crate (peti), Vehicle, and Enemy, or clamps to max distance when unobstructed
  const colliders: RaycastCollider3D[] = [
    {
      id: 'buddy_1',
      layer: RAYCAST_LAYERS.SHOOTER,
      targetKind: 'enemy_character',
      team: 'blue',
      label: 'Shooter',
      shape: 'cylinder',
      center: { x: 10, y: 1.05, z: 20 },
      radius: 0.85,
      halfExtents: { x: 0.85, y: 1.1, z: 0.85 },
    },
    {
      id: 'enemy_far',
      layer: RAYCAST_LAYERS.ENEMY_CHARACTER,
      targetKind: 'enemy_character',
      team: 'red',
      label: 'Enemy Commando',
      shape: 'cylinder',
      center: { x: 32, y: 1.05, z: 20.12 },
      radius: 1.0,
      halfExtents: { x: 1.0, y: 1.2, z: 1.0 },
    },
    {
      id: 'veh_mid',
      layer: RAYCAST_LAYERS.VEHICLE,
      targetKind: 'vehicle',
      team: 'red',
      label: 'Enemy Tank',
      shape: 'obb',
      center: { x: 24, y: 1.15, z: 20.12 },
      halfExtents: { x: 2.48, y: 1.38, z: 1.66 },
      rotY: 0,
    },
    {
      id: 'crate_near',
      layer: RAYCAST_LAYERS.PROP,
      targetKind: 'prop',
      label: 'Peti RED',
      shape: 'obb',
      center: { x: 17, y: 1.2, z: 20.12 },
      halfExtents: { x: 0.68, y: 0.72, z: 0.68 },
      rotY: 0,
    },
  ];

  // Hits the closest obstacle (crate_near at x = 17, front face at x = 16.32)
  const hitCrateStep = evaluateContinuousLaserBeamStep({
    muzzleOrigin: facingEast.muzzleOrigin,
    beamDir: facingEast.beamDir,
    colliders,
    shooterId: 'buddy_1',
    shooterTeam: 'blue',
    maxDistance: LASER_BEAM_MAX_DISTANCE,
    elapsedSec: 0.1,
  });
  assert.equal(hitCrateStep.hit, true);
  assert.equal(hitCrateStep.hitTargetId, 'crate_near', 'Laser beam stops at closest intersected crate (peti)');
  assert.ok(Math.abs(hitCrateStep.endPoint.x - (17 - 0.68)) < 0.05);
  assert.ok(Math.abs(hitCrateStep.beamLength - (hitCrateStep.endPoint.x - facingEast.muzzleOrigin.x)) < 0.02);

  // If crate is removed, beam hits the next closest target (Enemy Tank at x = 24, front face at 21.52)
  const withoutCrate = colliders.filter((c) => c.id !== 'crate_near');
  const hitVehicleStep = evaluateContinuousLaserBeamStep({
    muzzleOrigin: facingEast.muzzleOrigin,
    beamDir: facingEast.beamDir,
    colliders: withoutCrate,
    shooterId: 'buddy_1',
    shooterTeam: 'blue',
    maxDistance: LASER_BEAM_MAX_DISTANCE,
    elapsedSec: 0.18,
  });
  assert.equal(hitVehicleStep.hit, true);
  assert.equal(hitVehicleStep.hitTargetId, 'veh_mid', 'Laser beam stops at enemy vehicle when crate is gone');
  assert.ok(Math.abs(hitVehicleStep.endPoint.x - (24 - 2.48)) < 0.05);

  // When unobstructed, beam extends to exact maxDistance (36.0m) and outer glow pulsates rapidly over time
  const unobstructedStepA = evaluateContinuousLaserBeamStep({
    muzzleOrigin: facingEast.muzzleOrigin,
    beamDir: facingEast.beamDir,
    colliders: [],
    shooterId: 'buddy_1',
    shooterTeam: 'blue',
    maxDistance: LASER_BEAM_MAX_DISTANCE,
    elapsedSec: 0.0,
  });
  const unobstructedStepB = evaluateContinuousLaserBeamStep({
    muzzleOrigin: facingEast.muzzleOrigin,
    beamDir: facingEast.beamDir,
    colliders: [],
    shooterId: 'buddy_1',
    shooterTeam: 'blue',
    maxDistance: LASER_BEAM_MAX_DISTANCE,
    elapsedSec: 0.04,
  });
  assert.equal(unobstructedStepA.hit, false);
  assert.ok(Math.abs(unobstructedStepA.beamLength - LASER_BEAM_MAX_DISTANCE) < 1e-4);
  assert.notEqual(
    unobstructedStepA.outerGlowRadiusScale,
    unobstructedStepB.outerGlowRadiusScale,
    'Outer glow sheath radius pulsates rapidly across frames',
  );
});

test('Model Estate Base Layout retains Bottom-Left Base (blue plot 0), places standalone Kiosks on 7 empty grass plots, and dynamically activates/deactivates full base colliders via NEAR NFT Gamepass Session Base', () => {
  assert.equal(MODEL_ESTATE_BASE_PLOT_SPEC.team, 'blue');
  assert.equal(MODEL_ESTATE_BASE_PLOT_SPEC.commanderIdx, 0);
  assert.equal(isIntactModelEstateBasePlot('blue', 0), true);
  for (const idx of [1, 2, 3]) {
    assert.equal(isIntactModelEstateBasePlot('blue', idx), false);
  }
  for (const idx of [0, 1, 2, 3]) {
    assert.equal(isIntactModelEstateBasePlot('red', idx), false);
  }

  const bluePlots = createIndividualCommanderBasesState('blue');
  const redPlots = createIndividualCommanderBasesState('red');
  const structures = buildStaticWorldStructuresList({
    blueBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: 74 },
    redBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: -74 },
    blueCommanderBases: bluePlots,
    redCommanderBases: redPlots,
  });
  const ids = structures.map((s) => s.id);

  // 1. Intact Bottom-Left Base (blue_plot_0_* and bastion_b_0) colliders are preserved
  assert.ok(ids.includes('bastion_b_0'), 'Bottom-Left Skyshield bastion_b_0 collider must remain intact');
  assert.ok(ids.includes('blue_plot_0_building'), 'Bottom-Left Model Estate building collider must remain intact');
  assert.ok(ids.includes('blue_plot_0_kiosk'), 'Bottom-Left Model Estate kiosk collider must remain intact');
  assert.ok(ids.includes('blue_plot_0_fence_w'), 'Bottom-Left Model Estate perimeter fence colliders must remain intact');

  // 2. All 7 empty grass plots have ONLY their standalone Kiosk collider (blue_plot_1..3_kiosk, red_plot_0..3_kiosk) and ZERO ghost building/fence/bastion colliders
  for (const idx of [1, 2, 3]) {
    assert.ok(ids.includes(`blue_plot_${idx}_kiosk`), `Blue plot ${idx} must have its standalone Kiosk collider`);
  }
  for (const idx of [0, 1, 2, 3]) {
    assert.ok(ids.includes(`red_plot_${idx}_kiosk`), `Red plot ${idx} must have its standalone Kiosk collider`);
  }
  for (const id of ids) {
    assert.equal(
      /^red_plot_[0-3]_(building|fence|gate)/.test(id),
      false,
      `Unclaimed North Red base plot must have zero building/fence ghost colliders, found ${id}`,
    );
    assert.equal(
      id.startsWith('bastion_r_'),
      false,
      `Unclaimed North Red Skyshield bastion must have zero ghost colliders, found ${id}`,
    );
    assert.equal(
      /^blue_plot_[123]_(building|fence|gate)/.test(id),
      false,
      `Unclaimed South Blue base plots 1..3 must have zero building/fence ghost colliders, found ${id}`,
    );
    assert.equal(
      /^bastion_b_[123]$/.test(id),
      false,
      `Unclaimed South Blue Skyshield bastions 1..3 must have zero ghost colliders, found ${id}`,
    );
  }
});

test('Lobby Safezone 2 Portals (North Red & South Blue), Modern Urban Tram Stop Shelter Return Pad, Zero Friendly-Fire, Public Warzone Crate Pads, and Solana Citizen Pass Online Session Base + AI Harvester Swarm', () => {
  // 1. Lobby Safezone bounds & 2 Faction Portals (North = Red, South = Blue, Center closed)
  assert.equal(isPointInsideLobbySafezone(-85.0, 0.0), true);
  assert.equal(isPointInsideLobbySafezone(0.0, 0.0), false);
  assert.equal(LOBBY_FACTION_PORTALS.length, 2);

  const northPortal = evaluateLobbyFactionPortalStep(-84.0, -15.0);
  assert.ok(northPortal !== null);
  assert.equal(northPortal?.team, 'red');
  assert.ok(northPortal!.spawnZ < -30, 'North portal teleports player to North Red Shielded Pad');

  const southPortal = evaluateLobbyFactionPortalStep(-84.0, 15.0);
  assert.ok(southPortal !== null);
  assert.equal(southPortal?.team, 'blue');
  assert.ok(southPortal!.spawnZ > 30, 'South portal teleports player to South Blue Shielded Pad');

  // Center exit (-84.0, 0.0) has NO portal (sealed off)
  assert.equal(evaluateLobbyFactionPortalStep(-84.0, 0.0), null);

  // 2. Modern Urban Tram Stop Shelter Return Pad in front of Lobby next to lake
  assert.equal(
    isUnitNearLobbyTramReturnPad(
      LOBBY_TRAM_SHELTER_SPEC.returnPadX,
      LOBBY_TRAM_SHELTER_SPEC.returnPadZ,
    ),
    true,
  );
  assert.equal(isUnitNearLobbyTramReturnPad(0, 0), false);
  assert.ok(LOBBY_NEAR_TERMINAL_SPEC.x < LOBBY_SAFEZONE_BOUNDS.maxX);

  // 3. Zero Friendly-Fire & 100% Lobby Safezone Damage Immunity
  assert.equal(canApplyCombatDamage('blue', 'blue', 0, 10, 5, 10), false, 'Blue cannot damage Blue');
  assert.equal(canApplyCombatDamage('red', 'red', 0, -10, 5, -10), false, 'Red cannot damage Red');
  assert.equal(canApplyCombatDamage('blue', 'red', 0, 10, 5, -10), true, 'Blue can damage Red in Warzone');
  assert.equal(
    canApplyCombatDamage('blue', 'red', -85.0, 0.0, 5, -10),
    false,
    'Attacker inside Lobby Safezone cannot deal damage',
  );
  assert.equal(
    canApplyCombatDamage('blue', 'red', 0, 10, -85.0, 0.0),
    false,
    'Victim inside Lobby Safezone cannot take damage',
  );

  // 4. Solana Citizen Pass Minting, Claiming Online Session Base on Empty Grass Plot, AI Harvester Swarm, & Releasing Base on Offline
  const bluePlots = createIndividualCommanderBasesState('blue');
  assert.equal(isCommanderBasePlotActive(bluePlots[0]), true, 'Plot 0 Model Estate is always active');
  assert.equal(isCommanderBasePlotActive(bluePlots[1]), false, 'Plot 1 starts as empty grass plot');

  const commanderWallet = '7xKpR8mQz3vN2wB5cF9hJ4kL6pQ8rS1tU2vW3xY4zA5B';
  let session = createInitialNearGamepassSessionState();
  session = connectNearWalletAndMintGamepass(session, commanderWallet);
  assert.equal(session.walletConnected, true);
  assert.equal(session.hasGamepassNft, true);
  assert.ok(session.tokenId?.startsWith('sol-pass-'));

  // Claim Blue Plot 1 with Solana Citizen Pass
  const claimRes = claimEmptyBasePlotWithNearGamepass(session, bluePlots, 'blue', 'blue', 1);
  assert.equal(claimRes.claimed, true);
  session = claimRes.updatedSession;
  assert.equal(isCommanderBasePlotActive(bluePlots[1]), true, 'Claimed plot 1 becomes an active full base');
  assert.equal(bluePlots[1].claimedByNearWallet, commanderWallet);
  assert.equal(session.activeHarvesterSubAccounts.length, 2);
  assert.equal(session.activeHarvesterSubAccounts[0], `harvester-1.${commanderWallet.slice(0, 8)}`);

  // Verify dynamic colliders appear for claimed Blue Plot 1
  const structuresWhileOnline = buildStaticWorldStructuresList({
    blueBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: 74 },
    blueCommanderBases: bluePlots,
    redCommanderBases: createIndividualCommanderBasesState('red'),
  });
  const onlineIds = structuresWhileOnline.map((s) => s.id);
  assert.ok(onlineIds.includes('blue_plot_1_building'), 'Claimed plot 1 spawns building collider while online');
  assert.ok(onlineIds.includes('blue_plot_1_fence_w'), 'Claimed plot 1 spawns fence colliders while online');

  // Go Offline / Release Base -> Plot 1 reverts to empty grass plot (only Kiosk collider remains)
  releaseClaimedOnlineSessionBase(bluePlots, 1);
  assert.equal(isCommanderBasePlotActive(bluePlots[1]), false, 'Released plot 1 reverts to empty grass plot');
  const structuresAfterOffline = buildStaticWorldStructuresList({
    blueBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: 74 },
    blueCommanderBases: bluePlots,
    redCommanderBases: createIndividualCommanderBasesState('red'),
  });
  const offlineIds = structuresAfterOffline.map((s) => s.id);
  assert.equal(offlineIds.includes('blue_plot_1_building'), false, 'Building collider removed when offline');
  assert.ok(offlineIds.includes('blue_plot_1_kiosk'), 'Standalone Kiosk collider remains on empty grass plot');

  // 5. Public Warzone Crate Pads (8 Shielded Kiosk-free pads on grass island corners: 4 Blue South + 4 Red North)
  assert.equal(PUBLIC_WARZONE_CRATE_PADS.length, 8);
});

test('5-Lives Deployment System (150 HP), 3-Stage Pure Contract Harvester (Standby -> Active -> Despawn), Lobby Gold Exchange, and 10v10 Open Warzone Population Bar', () => {
  // 1. 150 HP & 5-Lives Deployment System
  assert.equal(PLAYER_WARZONE_MAX_HP, 150);
  assert.equal(BUDDY_CLASSES.Infuntry.maxHp, 150);
  assert.equal(PLAYER_WARZONE_MAX_LIVES, 5);
  assert.equal(formatWarzoneLivesHudLabel(5, 5), '5/5 LIVES');
  assert.equal(formatWarzoneLivesHudLabel(2, 5), '2/5 LIVES');

  // Deaths 1..4 (livesRemaining > 0): respawn in Team Sector Safezone & KEEP claimed Base
  const death1Blue = evaluatePlayerWarzoneDeathStep({
    currentLives: 5,
    playerTeam: 'blue',
    hasClaimedSessionBase: true,
  });
  assert.equal(death1Blue.livesRemaining, 4);
  assert.equal(death1Blue.respawnLocation, 'team_sector_safezone');
  assert.equal(death1Blue.shouldReleaseClaimedBase, false);
  assert.equal(death1Blue.respawnHp, 150);
  assert.ok(death1Blue.spawnZ > 30, 'Blue death 1..4 respawns at one of the 4 South Blue Shielded Pads');

  const death4Red = evaluatePlayerWarzoneDeathStep({
    currentLives: 2,
    playerTeam: 'red',
    hasClaimedSessionBase: true,
  });
  assert.equal(death4Red.livesRemaining, 1);
  assert.equal(death4Red.respawnLocation, 'team_sector_safezone');
  assert.equal(death4Red.shouldReleaseClaimedBase, false);
  assert.ok(death4Red.spawnZ < -30, 'Red death 1..4 respawns at one of the 4 North Red Shielded Pads');

  // 5th Death (livesRemaining === 0): return to Main Lobby Safezone & RELEASE claimed Base back to open grass plot
  const death5Blue = evaluatePlayerWarzoneDeathStep({
    currentLives: 1,
    playerTeam: 'blue',
    hasClaimedSessionBase: true,
  });
  assert.equal(death5Blue.livesRemaining, 0);
  assert.equal(death5Blue.respawnLocation, 'main_lobby_safezone');
  assert.equal(death5Blue.shouldReleaseClaimedBase, true);
  assert.equal(isPointInsideLobbySafezone(death5Blue.spawnX, death5Blue.spawnZ), true);

  // 2. 3-Stage Pure Contract Harvester Lifecycle (Max 2 per Base: STANDBY -> CONTRACT_ACTIVE -> CONTRACT_FULFILLED despawn)
  assert.equal(MAX_HARVESTERS_PER_BASE, 2);
  const stageStandby = evaluateContractHarvesterLifecycle({
    hasActiveBuildContract: false,
    currentPadCrates: 0,
    targetContractCrates: 4,
  });
  assert.equal(stageStandby.stage, 'STANDBY');
  assert.equal(stageStandby.statusLabel, 'STANDBY (WAIT CONTRACT)');
  assert.equal(stageStandby.shouldLeaveBaseForWarzone, false);
  assert.equal(stageStandby.shouldDespawnWithParticles, false);

  const standbyPos0 = computeHarvesterBaseStandbyPosition(-45.0, 77.8, 'blue', 0);
  const standbyPos1 = computeHarvesterBaseStandbyPosition(-45.0, 77.8, 'blue', 1);
  assert.notEqual(standbyPos0.x, standbyPos1.x, 'Two Harvesters have distinct standby positions near Kiosk/Pad');

  const stageActive = evaluateContractHarvesterLifecycle({
    hasActiveBuildContract: true,
    currentPadCrates: 2,
    targetContractCrates: 4,
  });
  assert.equal(stageActive.stage, 'CONTRACT_ACTIVE');
  assert.equal(stageActive.statusLabel, 'CONTRACT ACTIVE (2/4)');
  assert.equal(stageActive.shouldLeaveBaseForWarzone, true);
  assert.equal(stageActive.shouldDespawnWithParticles, false);

  const stageFulfilled = evaluateContractHarvesterLifecycle({
    hasActiveBuildContract: true,
    currentPadCrates: 4,
    targetContractCrates: 4,
  });
  assert.equal(stageFulfilled.stage, 'CONTRACT_FULFILLED');
  assert.equal(stageFulfilled.shouldDespawnWithParticles, true);

  // 3. Lobby Gold Exchange (Redeem Warzone Gold for Skins & VIP Gear)
  assert.equal(isPointInsideLobbySafezone(LOBBY_GOLD_EXCHANGE_SPEC.x, LOBBY_GOLD_EXCHANGE_SPEC.z), true);
  assert.ok(LOBBY_GOLD_EXCHANGE_CATALOG.length >= 6);

  const buySkin = redeemLobbyGoldExchangeItem(1000, [], 'vip_royal_gold_skin');
  assert.equal(buySkin.success, true);
  assert.equal(buySkin.remainingGold, 250);
  assert.ok(buySkin.updatedOwnedItems.includes('vip_royal_gold_skin'));

  // 4. Always-On Open Warzone Population Bar (Max 10 vs 10: 4 Base Owners + 6 Warzone Roamers, strictly real players)
  assert.equal(OPEN_WARZONE_TEAM_CAPACITY.maxTotalPerTeam, 10);
  assert.equal(OPEN_WARZONE_TEAM_CAPACITY.maxBaseOwnersPerTeam, 4);
  assert.equal(OPEN_WARZONE_TEAM_CAPACITY.maxWarzoneRoamersPerTeam, 6);
  const soloPopBar = evaluateOpenWarzonePopulationBar({
    blueClaimedBasesCount: 0,
    redClaimedBasesCount: 0,
    blueExtraRoamers: 0,
    redExtraRoamers: 0,
    playerTeam: 'blue',
    isPlayerInLobby: false,
  });
  assert.equal(soloPopBar.blueOnline, 1);
  assert.equal(soloPopBar.redOnline, 0);
  assert.equal(soloPopBar.blueLabel, 'BLUE 1/10 ONLINE');
  assert.equal(soloPopBar.redLabel, 'RED 0/10 ONLINE');

  const soloBaseOwnerPopBar = evaluateOpenWarzonePopulationBar({
    blueClaimedBasesCount: 1,
    redClaimedBasesCount: 0,
    blueExtraRoamers: 0,
    redExtraRoamers: 0,
    playerTeam: 'blue',
    isPlayerInLobby: false,
    localPlayerHasClaimedBase: true,
  });
  assert.equal(soloBaseOwnerPopBar.blueOnline, 1);
  assert.equal(soloBaseOwnerPopBar.redOnline, 0);
  assert.equal(soloBaseOwnerPopBar.blueLabel, 'BLUE 1/10 ONLINE');
  assert.equal(soloBaseOwnerPopBar.redLabel, 'RED 0/10 ONLINE');

  const popBar = evaluateOpenWarzonePopulationBar({
    blueClaimedBasesCount: 2,
    redClaimedBasesCount: 1,
    blueExtraRoamers: 4,
    redExtraRoamers: 5,
    playerTeam: 'blue',
    isPlayerInLobby: false,
  });
  assert.equal(popBar.blueLabel, 'BLUE 7/10 ONLINE');
  assert.equal(popBar.redLabel, 'RED 6/10 ONLINE');
});

test('8 Grass-Island Shielded Public Crate Pads, Safe Shield Weapon Lock & Enemy Barrier, and 180-Degree Red Team True Mirror Camera POV', () => {
  // 1. Exactly 4 Blue Pads (South) and 4 Red Pads (North) = 8 Pads total, 100% on grass (NOT on asphalt road or crosswalk)
  const bluePads = getPublicWarzoneCratePadsForTeam('blue');
  const redPads = getPublicWarzoneCratePadsForTeam('red');
  assert.equal(bluePads.length, 4);
  assert.equal(redPads.length, 4);
  assert.equal(PUBLIC_WARZONE_CRATE_PADS.length, 8);

  for (const pad of PUBLIC_WARZONE_CRATE_PADS) {
    assert.equal(pad.shieldRadius, PUBLIC_PAD_SHIELD_RADIUS);
    // Center of pad must be 100% on grass (> 0.75) and NOT on asphalt road or zebra cross
    assert.ok(
      evaluateBlitzGrassMask(pad.x, pad.z) > 0.75,
      `${pad.id} center (${pad.x}, ${pad.z}) must have grassMask > 0.75`,
    );
    assert.equal(
      isPointOnAsphaltRoadOrZebraCross(pad.x, pad.z),
      false,
      `${pad.id} center must not be on asphalt road or zebra cross`,
    );
    // Perimeter of 3.6m shield ring must also be 100% on grass and off asphalt
    for (let deg = 0; deg < 360; deg += 45) {
      const rad = (deg * Math.PI) / 180;
      const sx: number = pad.x + Math.cos(rad) * pad.shieldRadius;
      const sz: number = pad.z + Math.sin(rad) * pad.shieldRadius;
      assert.ok(
        evaluateBlitzGrassMask(sx, sz) > 0.75,
        `${pad.id} shield perimeter at ${deg} deg (${sx.toFixed(1)}, ${sz.toFixed(1)}) must be on grass (> 0.75)`,
      );
      assert.equal(
        isPointOnAsphaltRoadOrZebraCross(sx, sz),
        false,
        `${pad.id} shield perimeter at ${deg} deg must not touch asphalt road`,
      );
    }
  }

  // 2. Safe Shield Zone: Enemy Barrier, External Damage Immunity, and Weapon Trigger Lock
  const sampleBluePad = bluePads[0];
  const insideFriendly = evaluatePublicPadShieldZone(sampleBluePad.x, sampleBluePad.z, 'blue');
  assert.equal(insideFriendly.insideAnyShield, true);
  assert.equal(insideFriendly.isFriendlyShield, true);
  assert.equal(insideFriendly.isEnemyShield, false);

  // Weapon Trigger Lock inside Safe Shield (Zero Visual Pollution), unlocked immediately when stepping outside
  assert.equal(isUnitWeaponTriggerLockedInSafeShield(sampleBluePad.x, sampleBluePad.z, 'blue'), true);
  assert.equal(
    isUnitWeaponTriggerLockedInSafeShield(
      sampleBluePad.x,
      sampleBluePad.z - (sampleBluePad.shieldRadius + 0.5),
      'blue',
    ),
    false,
  );

  // Enemy unit attempting to step into Blue Pad shield is pushed outside
  const enemyBarrier = resolveEnemyPublicPadShieldBarrier2D(
    sampleBluePad.x + 1.0,
    sampleBluePad.z,
    'red',
    0.7,
  );
  assert.equal(enemyBarrier.blocked, true);
  const pushedDist = Math.hypot(enemyBarrier.x - sampleBluePad.x, enemyBarrier.z - sampleBluePad.z);
  assert.ok(pushedDist >= sampleBluePad.shieldRadius + 0.69, 'Enemy pushed outside shield perimeter');

  // Friendly unit inside own team's Shielded Pad is 100% immune to external enemy damage
  assert.equal(
    canApplyCombatDamage('red', 'blue', 0, 0, sampleBluePad.x, sampleBluePad.z),
    false,
    'Friendly unit inside Shielded Pad is immune to external enemy gunfire',
  );

  // 3. Random Spawn among the 4 Team Shielded Pads on Portal Entry & Deaths 1..4
  const spawnRed0 = pickRandomTeamShieldedCratePadSpawn('red', 0.1);
  const spawnRed3 = pickRandomTeamShieldedCratePadSpawn('red', 0.9);
  assert.notEqual(spawnRed0.padId, spawnRed3.padId, 'Random selector picks across the 4 team pads');
  assert.equal(evaluatePublicPadShieldZone(spawnRed0.x, spawnRed0.z, 'red').isFriendlyShield, true);

  // 4. 180-Degree Red Team True Mirror Camera POV & Camera-Relative WASD Movement
  const blueCam = computeTeamMirrorCameraPose({
    playerTeam: 'blue',
    focusX: 10,
    focusY: 1,
    focusZ: -40,
    baseOffset: { x: 0, y: 13.6, z: 16.2 },
    fovScale: 1.0,
    visualPlaneAlt: 0,
    isEditorOrTitle: false,
  });
  const redCam = computeTeamMirrorCameraPose({
    playerTeam: 'red',
    focusX: 10,
    focusY: 1,
    focusZ: -40,
    baseOffset: { x: 0, y: 13.6, z: 16.2 },
    fovScale: 1.0,
    visualPlaneAlt: 0,
    isEditorOrTitle: false,
  });
  // Blue camera sits at +Z looking -Z; Red camera sits at -Z looking +Z (180-degree mirror)
  assert.ok(blueCam.cameraPos.z > -40 && blueCam.lookAtPos.z < -40);
  assert.ok(redCam.cameraPos.z < -40 && redCam.lookAtPos.z > -40);
  assert.equal(blueCam.cameraPos.y, redCam.cameraPos.y, 'Identical camera elevation angle');

  // Camera-relative WASD: pressing W (inputForward = +1) advances Blue toward -Z and Red toward +Z (both move UP the screen toward Warzone!)
  const blueForward = computeCameraRelativeMovementVector({
    inputForward: 1,
    inputRight: 0,
    playerTeam: 'blue',
  });
  const redForward = computeCameraRelativeMovementVector({
    inputForward: 1,
    inputRight: 0,
    playerTeam: 'red',
  });
  assert.equal(blueForward.moveX, 0);
  assert.equal(blueForward.moveZ, -1);
  assert.equal(redForward.moveX, 0);
  assert.equal(redForward.moveZ, 1);

  // Pressing D (inputRight = +1) moves Blue toward +X and Red toward -X (both move RIGHT on their respective screen POV!)
  const blueRight = computeCameraRelativeMovementVector({
    inputForward: 0,
    inputRight: 1,
    playerTeam: 'blue',
  });
  const redRight = computeCameraRelativeMovementVector({
    inputForward: 0,
    inputRight: 1,
    playerTeam: 'red',
  });
  assert.equal(blueRight.moveX, 1);
  assert.equal(blueRight.moveZ, 0);
  assert.equal(redRight.moveX, -1);
  assert.equal(redRight.moveZ, 0);

  // View flip: a flipped Blue camera lands exactly on the Red mirror pose, and
  // flipped movement input inverts both axes (W now walks Blue toward +Z).
  const blueCamFlipped = computeTeamMirrorCameraPose({
    playerTeam: 'blue',
    focusX: 10,
    focusY: 1,
    focusZ: -40,
    baseOffset: { x: 0, y: 13.6, z: 16.2 },
    fovScale: 1.0,
    visualPlaneAlt: 0,
    isEditorOrTitle: false,
    flipView: true,
  });
  assert.equal(blueCamFlipped.cameraPos.z, redCam.cameraPos.z);
  assert.equal(blueCamFlipped.lookAtPos.z, redCam.lookAtPos.z);
  const blueForwardFlipped = computeCameraRelativeMovementVector({
    inputForward: 1,
    inputRight: 0,
    playerTeam: 'blue',
    flipView: true,
  });
  assert.equal(blueForwardFlipped.moveX, 0);
  assert.equal(blueForwardFlipped.moveZ, 1);
  const blueRightFlipped = computeCameraRelativeMovementVector({
    inputForward: 0,
    inputRight: 1,
    playerTeam: 'blue',
    flipView: true,
  });
  assert.equal(blueRightFlipped.moveX, -1);
  assert.equal(blueRightFlipped.moveZ, 0);
});

test('Claimed Base Plot Gate Authorization: sliding gate opens for plot owner, claimed NEAR Session player, and their AI Harvesters across plots 0..3', () => {
  // 1. Direct ownerCommanderId match opens the gate
  assert.equal(canUnitEnterCommanderBaseGate('blue', 2, 'blue', 2), true);
  assert.equal(canUnitEnterCommanderBaseGate('red', 1, 'red', 1), true);
  assert.equal(canUnitEnterCommanderBaseGate('blue', 0, 'blue', 2), false);

  // 2. Claimed NEAR Session plot authorizes the claiming player & their Harvesters even if unitOwnerCommanderId was 0
  const claimedBluePlot2 = { claimedTeam: 'blue' as const, claimedPlotIndex: 2 };
  assert.equal(canUnitEnterCommanderBaseGate('blue', 0, 'blue', 2, claimedBluePlot2), true);
  assert.equal(canUnitEnterCommanderBaseGate('red', 2, 'blue', 2, claimedBluePlot2), false);

  const claimedRedPlot1 = { claimedTeam: 'red' as const, claimedPlotIndex: 1 };
  assert.equal(canUnitEnterCommanderBaseGate('red', 0, 'red', 1, claimedRedPlot1), true);
  assert.equal(canUnitEnterCommanderBaseGate('blue', 1, 'red', 1, claimedRedPlot1), false);

  // 3. Single Active Recipe Contract (maxQueue = 1)
  const singleContract = enqueueKioskBuildRecipe([], 'nuclear_launcher', 1);
  assert.equal(singleContract.enqueued, true);
  assert.deepEqual(singleContract.queue, ['nuclear_launcher']);

  // 4. Floating CENTRAL PLAZA button at Halte Trem glowing circle strictly triggers inside the circle and disappears when stepping out
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.label, 'CENTRAL PLAZA');
  assert.equal(
    isUnitNearLobbyTramReturnPad(
      LOBBY_TRAM_SHELTER_SPEC.returnPadX,
      LOBBY_TRAM_SHELTER_SPEC.returnPadZ,
    ),
    true,
  );
  assert.equal(
    isUnitNearLobbyTramReturnPad(
      LOBBY_TRAM_SHELTER_SPEC.shelterCenterX,
      LOBBY_TRAM_SHELTER_SPEC.shelterCenterZ,
    ),
    false,
    'Outside the glowing circle on the platform returns false so the floating LOBBY button disappears',
  );

  // 5. Character foot/selection ring strictly reflects team color (Blue #00a8ff / Red #ff3b30, never green/yellow)
  const blueRing = getUnitFootRingTeamColor('blue');
  assert.equal(blueRing.hexString, '#00a8ff');
  assert.equal(blueRing.hexInt, 0x00a8ff);
  const redRing = getUnitFootRingTeamColor('red');
  assert.equal(redRing.hexString, '#ff3b30');
  assert.equal(redRing.hexInt, 0xff3b30);

  // 6. Two Lobby Portal Circles on flat plaza (-86.25, ±15.0) (Gapura 1 = WARZONE with ['RED TEAM', 'BLUE TEAM']; Gapura 2 = SAFEZONE with ['ENTER CITY'])
  const warzonePortalStep = evaluateLobbyFactionPortalStep(-86.25, -15.0);
  assert.ok(warzonePortalStep);
  assert.equal(warzonePortalStep.portalKind, 'warzone');
  assert.deepEqual(warzonePortalStep.floatingButtons, ['RED TEAM', 'BLUE TEAM']);
  assert.equal(warzonePortalStep.floatingButtonLabel, 'RED TEAM');
  assert.equal(warzonePortalStep.autoTeleportOnStep, false);
  assert.equal(warzonePortalStep.requiresFloatingButtonClick, true);
  assert.equal(warzonePortalStep.portalWorldX, -86.25);
  assert.equal(warzonePortalStep.portalWorldZ, -15.0);

  const safezonePortalStep = evaluateLobbyFactionPortalStep(-86.25, 15.0);
  assert.ok(safezonePortalStep);
  assert.equal(safezonePortalStep.portalKind, 'safezone');
  assert.deepEqual(safezonePortalStep.floatingButtons, ['ENTER CITY']);
  assert.equal(safezonePortalStep.floatingButtonLabel, 'ENTER CITY');
  assert.equal(safezonePortalStep.autoTeleportOnStep, false);
  assert.equal(safezonePortalStep.requiresFloatingButtonClick, true);
  assert.equal(safezonePortalStep.portalWorldX, -86.25);
  assert.equal(safezonePortalStep.portalWorldZ, 15.0);
  assert.equal(safezonePortalStep.safezoneSpawnX, SAFEZONE_CITY_HALTE_SPAWN.x);
  assert.equal(safezonePortalStep.safezoneSpawnZ, SAFEZONE_CITY_HALTE_SPAWN.z);

  assert.equal(
    evaluateLobbyFactionPortalStep(-87.75, 0.0),
    null,
    'Stepping outside the portal circle returns null so the floating portal button disappears',
  );

  // 7. Safezone Mode rules & Halte Trem City Tram alignment
  const szRules = evaluateCitySafezoneModeRules('safezone');
  assert.equal(szRules.isPeacefulSafezone, true);
  assert.equal(szRules.cratesEnabled, false);
  assert.equal(szRules.explosiveBarrelsEnabled, false);
  assert.equal(szRules.landMinesEnabled, false);
  assert.equal(szRules.combatAiEnabled, false);
  assert.equal(szRules.baseKiosksEnabled, true, 'Base Kiosks remain enabled in Safezone for non-military CLAIM PLOT & PLOT ACCESS SETTINGS');
  assert.equal(szRules.militaryStackingPadsEnabled, false);
  assert.equal(szRules.skyshieldTurretsEnabled, false);
  assert.equal(szRules.harvestersEnabled, false);
  assert.equal(szRules.supplyDropsEnabled, false);
  assert.equal(szRules.weaponsEnabled, false);
  assert.equal(szRules.combatHudVisible, false);
  assert.equal(szRules.socialTalkEnabled, true);
  assert.equal(szRules.rideTramEnabled, true);

  const halteLeadDist = findCityTramLeadDistanceNearHalte();
  const tramAtHalte = evaluateCityTramConsistState(halteLeadDist);
  const boardAtHalte = canUnitBoardCityTramAtAnyPoint(
    SAFEZONE_CITY_HALTE_SPAWN.x,
    SAFEZONE_CITY_HALTE_SPAWN.z,
    tramAtHalte,
    6.2,
  );
  assert.equal(boardAtHalte.canBoard, true, 'Player spawned at Halte Trem is immediately within Ride Tram range');
  assert.ok(
    Math.abs(tramAtHalte.car1.x - -65.0) < 0.5,
    `Tram at Central Halte runs along Halte-side inner track x=-65.0 (got ${tramAtHalte.car1.x.toFixed(2)})`,
  );
});

test('Safezone Non-Military Plot Claiming & Kiosk Gate Access Settings (PUBLIC, FRIENDS ONLY, PRIVATE)', () => {
  // 1. Non-military plot claiming in Safezone mode (zero AI Harvesters, zero Skyshield turrets, zero military building colliders)
  const bluePlots = createIndividualCommanderBasesState('blue');
  let session = createInitialNearGamepassSessionState();
  session = connectNearWalletAndMintGamepass(session, '2ttjWb4U5T1rUWe124oMFkfgZYiDSueVqJRkMFZ8FfRq');

  const claimRes = claimEmptyBasePlotWithNearGamepass(
    session,
    bluePlots,
    'blue',
    'blue',
    1,
    { isSafezoneMode: true },
  );
  assert.equal(claimRes.claimed, true);
  assert.equal(claimRes.updatedSession.activeHarvesterSubAccounts.length, 0, 'Zero AI Harvesters in Safezone mode');
  assert.equal(isCommanderBasePlotActive(bluePlots[1]), true);
  assert.equal(bluePlots[1].safezoneAccessMode, 'PUBLIC');
  assert.equal(claimRes.message.includes('CLAIMED'), true);

  // Verify WS20 Safezone static structures omit all legacy residential plot, building, fence, gate, planter, kiosk, and bastion colliders (zero ghost colliders)
  const szStructures = buildStaticWorldStructuresList({
    blueBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: 74 },
    redBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: -86 },
    blueCommanderBases: bluePlots,
    redCommanderBases: createIndividualCommanderBasesState('red'),
    isSafezoneMode: true,
  });
  const szIds = szStructures.map((s) => s.id);
  assert.equal(szIds.some((id) => /^(blue|red)_plot_/.test(id)), false, 'All legacy plot & kiosk colliders omitted in Safezone');
  assert.equal(szIds.includes('red_plot_0_kiosk'), false, 'Legacy red_plot_0 kiosk collider omitted in Safezone NE block');
  assert.equal(szIds.includes('blue_plot_0_building'), false, 'Legacy Model Estate building collider omitted in Safezone');
  assert.equal(szIds.includes('blue_plot_1_building'), false, 'Claimed plot building collider omitted in Safezone');
  assert.equal(szIds.includes('bastion_b_1'), false, 'Skyshield turret bastion collider omitted in Safezone');

  // 2. Gate Access Mode: PUBLIC -> opens for everyone
  setSafezonePlotAccessMode(bluePlots[1], 'PUBLIC');
  assert.equal(
    canUnitEnterCommanderBaseGate('red', 3, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '3H3ETR7hiRzmXWscSmrwhENheTu18Zg9quxneugGHQZC',
      isPlotOwnerOverride: false,
    }),
    true,
    'PUBLIC mode opens gate for any visitor',
  );

  // 3. Gate Access Mode: FRIENDS_ONLY -> opens only for owner and allowed friends list
  setSafezonePlotAccessMode(bluePlots[1], 'FRIENDS_ONLY');
  addSafezonePlotFriend(bluePlots[1], '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY');
  assert.deepEqual(bluePlots[1].safezoneAllowedFriends, [
    '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY'.toLowerCase(),
  ]);

  assert.equal(
    canUnitEnterCommanderBaseGate('blue', 1, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '2ttjWb4U5T1rUWe124oMFkfgZYiDSueVqJRkMFZ8FfRq',
      isPlotOwnerOverride: true,
    }),
    true,
    'FRIENDS_ONLY mode opens gate for plot owner',
  );
  assert.equal(
    canUnitEnterCommanderBaseGate('red', 2, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY',
      isPlotOwnerOverride: false,
    }),
    true,
    'FRIENDS_ONLY mode opens gate for whitelisted friend',
  );
  assert.equal(
    canUnitEnterCommanderBaseGate('red', 2, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '3H3ETR7hiRzmXWscSmrwhENheTu18Zg9quxneugGHQZC',
      isPlotOwnerOverride: false,
    }),
    false,
    'FRIENDS_ONLY mode blocks non-friend visitor',
  );

  // Removing friend revokes gate access
  removeSafezonePlotFriend(bluePlots[1], '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY');
  assert.equal(
    canUnitEnterSafezonePlotGate({
      plot: bluePlots[1],
      unitWalletOrId: '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY',
      isPlotOwner: false,
    }),
    false,
  );

  // 4. Gate Access Mode: PRIVATE -> opens strictly for plot owner only
  setSafezonePlotAccessMode(bluePlots[1], 'PRIVATE');
  addSafezonePlotFriend(bluePlots[1], '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY');
  assert.equal(
    canUnitEnterCommanderBaseGate('blue', 1, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '2ttjWb4U5T1rUWe124oMFkfgZYiDSueVqJRkMFZ8FfRq',
      isPlotOwnerOverride: true,
    }),
    true,
    'PRIVATE mode opens gate for plot owner',
  );
  assert.equal(
    canUnitEnterCommanderBaseGate('blue', 2, 'blue', 1, null, {
      isSafezoneMode: true,
      plot: bluePlots[1],
      unitWalletOrId: '4PzBAy95MzpX3xViB1pN9A6g59arcr3ZV4ZKXR4gjwuY',
      isPlotOwnerOverride: false,
    }),
    false,
    'PRIVATE mode locks gate even for friends',
  );
});

test('Lobby & Safezone Combat HUD Cleanup, Hand Weapon Visibility, and Live City Road/Tram View', () => {
  // 1. Inside Lobby (worldMode === 'lobby' or isInsideLobbySafezone === true)
  const lobbyState = evaluateLobbyAndSafezonePeacefulState({
    worldMode: 'lobby',
    isInsideLobbySafezone: true,
    cityArenaMode: 'safezone',
  });
  assert.equal(lobbyState.isInsideLobby, true);
  assert.equal(lobbyState.isLobbyOrSafezone, true);
  assert.equal(lobbyState.combatHudVisible, false);
  assert.equal(lobbyState.populationAndLivesBarVisible, false);
  assert.equal(lobbyState.harvesterContractBadgeVisible, false);
  assert.equal(lobbyState.bottomRightWeaponAndHpHudVisible, false);
  assert.equal(lobbyState.minimapRadarVisible, true, 'Minimap Radar visible at open Central Plaza so City View trigger is accessible');
  assert.equal(lobbyState.lobbyGoldExchangeButtonVisible, true, 'Gold Exchange button shown inside Lobby');
  assert.equal(lobbyState.handWeaponMeshVisible, false, 'Pistol/weapon in character hand hidden inside Lobby');
  assert.equal(lobbyState.externalCombatObjectsVisible, false, 'Crates, weapon pads, barrels, turrets & combat AI hidden');
  assert.equal(lobbyState.externalCombatCollidersEnabled, false, 'External combat colliders disabled');
  assert.equal(lobbyState.cityRoadsAndTramVisible, true, 'Asphalt roads, zebra crossings, park & moving City Tram remain visible outside Lobby');

  assert.equal(lobbyState.lobbyPortalsVisible, false, 'Legacy floor portal rings removed');
  assert.equal(lobbyState.halteReturnPadsVisible, false, 'Legacy Halte return rings removed');
  assert.equal(lobbyState.cityKiosksAndUnitsVisible, true, 'City Kiosks & units visible across open Central Plaza and The City');

  const lobbyWorldRules = evaluateCitySafezoneModeRules('lobby');
  assert.equal(lobbyWorldRules.isPeacefulSafezone, true);
  assert.equal(lobbyWorldRules.cratesEnabled, false);
  assert.equal(lobbyWorldRules.explosiveBarrelsEnabled, false);
  assert.equal(lobbyWorldRules.combatAiEnabled, false);
  assert.equal(lobbyWorldRules.skyshieldTurretsEnabled, false);
  assert.equal(lobbyWorldRules.weaponsEnabled, false);

  // 2. In The City Mode outside Lobby (worldMode === 'safezone', isInsideLobbySafezone === false)
  const safezoneState = evaluateLobbyAndSafezonePeacefulState({
    worldMode: 'safezone',
    isInsideLobbySafezone: false,
    cityArenaMode: 'safezone',
  });
  assert.equal(safezoneState.isInsideLobby, false);
  assert.equal(safezoneState.isLobbyOrSafezone, true);
  assert.equal(safezoneState.combatHudVisible, false);
  assert.equal(safezoneState.populationAndLivesBarVisible, false);
  assert.equal(safezoneState.harvesterContractBadgeVisible, false);
  assert.equal(safezoneState.bottomRightWeaponAndHpHudVisible, false);
  assert.equal(safezoneState.minimapRadarVisible, true);
  assert.equal(safezoneState.lobbyGoldExchangeButtonVisible, false);
  assert.equal(safezoneState.handWeaponMeshVisible, false, 'Pistol/weapon in character hand hidden in The City');
  assert.equal(safezoneState.externalCombatObjectsVisible, false);
  assert.equal(safezoneState.externalCombatCollidersEnabled, false);
  assert.equal(safezoneState.cityRoadsAndTramVisible, true);
  assert.equal(safezoneState.lobbyPortalsVisible, false);
  assert.equal(safezoneState.halteReturnPadsVisible, false);
  assert.equal(safezoneState.cityKiosksAndUnitsVisible, true);

  // 3. In Warzone Mode outside Lobby (worldMode === 'warzone', isInsideLobbySafezone === false)
  const warzoneState = evaluateLobbyAndSafezonePeacefulState({
    worldMode: 'warzone',
    isInsideLobbySafezone: false,
    cityArenaMode: 'warzone',
  });
  assert.equal(warzoneState.isInsideLobby, false);
  assert.equal(warzoneState.isLobbyOrSafezone, false);
  assert.equal(warzoneState.combatHudVisible, true);
  assert.equal(warzoneState.populationAndLivesBarVisible, true);
  assert.equal(warzoneState.harvesterContractBadgeVisible, true);
  assert.equal(warzoneState.bottomRightWeaponAndHpHudVisible, true);
  assert.equal(warzoneState.minimapRadarVisible, true);
  assert.equal(warzoneState.lobbyGoldExchangeButtonVisible, false);
  assert.equal(warzoneState.handWeaponMeshVisible, true, 'Hand weapon mesh visible when entering Warzone');
  assert.equal(warzoneState.externalCombatObjectsVisible, true);
  assert.equal(warzoneState.externalCombatCollidersEnabled, true);
  assert.equal(warzoneState.cityRoadsAndTramVisible, true);
  assert.equal(warzoneState.lobbyPortalsVisible, false);
  assert.equal(warzoneState.halteReturnPadsVisible, false);
  assert.equal(warzoneState.cityKiosksAndUnitsVisible, true);
});

test('Swapped Halte Canopy (East/Right x=-57.68) & 2 Crate-Pad LOBBY Rings (West/Left x=-60.52) on Concrete Platform, Lobby Wall Boundary (-76.2), and Ghost Movement Fix', () => {
  // 1. Halte Trem concrete platform sits at [-62.20, -55.60] (width 6.6m, centerX = -58.90, Z length = 15.4m),
  //    flush along the widened Tram+Car Ring Road inner curb (|x| = 62.20),
  //    Roof Canopy is on the Right/East side (canopyCenterX = -57.68, near grass),
  //    and the 2 LOBBY return rings sit on the Left/West side (x = -60.52, near street curb).
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.centralPlatformLength, 15.4);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.platformLength, 18.4);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.platformWidth, 6.6);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.platformCenterX, -58.9);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.westEdgeX, -62.2);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.eastEdgeX, -55.6);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.canopyCenterX, -57.68);
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.canopyLength, 15.4, 'Roof canopy length remains unchanged');
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.canopyWidth, 2.58, 'Roof canopy width remains unchanged');
  assert.equal(LOBBY_TRAM_SHELTER_SPEC.canopyHeight, 3.35, 'Roof canopy height remains unchanged');

  const canopyWestEdgeX =
    LOBBY_TRAM_SHELTER_SPEC.canopyCenterX - LOBBY_TRAM_SHELTER_SPEC.canopyWidth * 0.5;
  const canopyEastEdgeX =
    LOBBY_TRAM_SHELTER_SPEC.canopyCenterX + LOBBY_TRAM_SHELTER_SPEC.canopyWidth * 0.5;
  const platformWestEdgeX = LOBBY_TRAM_SHELTER_SPEC.westEdgeX;
  const platformEastEdgeX = LOBBY_TRAM_SHELTER_SPEC.eastEdgeX;
  const platformHalfZ = LOBBY_TRAM_SHELTER_SPEC.centralPlatformLength * 0.5;

  assert.ok(
    canopyWestEdgeX >= platformWestEdgeX && canopyEastEdgeX <= platformEastEdgeX,
    'Halte roof canopy sits 100% on the concrete platform (East/Right side near grass)',
  );

  // Verify the entire shifted Halte platform deck (centerZ = 4.6) never cuts into the East-West asphalt road or zebra cross
  for (const testZ of [-4.6, -3.1, 0, 4.6, 9.2, 12.3, 13.8]) {
    assert.equal(
      isPointOnAsphaltRoadOrZebraCross(LOBBY_TRAM_SHELTER_SPEC.platformCenterX, testZ),
      false,
      `Halte platform at z=${testZ} must not overlap East-West asphalt road or zebra cross`,
    );
  }

  // 2. Exactly 2 Crate-Pad-style LOBBY return circles on the West/Left side of the shifted Halte concrete deck (x = -60.52, z = 0.0 / 9.2, radius = 1.45), 100% on concrete deck and 0% on asphalt road
  assert.equal(LOBBY_TRAM_RETURN_PADS.length, 2);
  const [northPad, southPad] = LOBBY_TRAM_RETURN_PADS;
  assert.equal(northPad.id, 'north_lobby_pad');
  assert.equal(northPad.x, -60.52);
  assert.equal(northPad.z, 0.0);
  assert.equal(northPad.radius, 1.45);
  assert.equal(northPad.style, 'crate_pad_hologram');
  assert.equal(southPad.id, 'south_lobby_pad');
  assert.equal(southPad.x, -60.52);
  assert.equal(southPad.z, 9.2);
  assert.equal(southPad.radius, 1.45);
  assert.equal(southPad.style, 'crate_pad_hologram');

  for (const pad of LOBBY_TRAM_RETURN_PADS) {
    assert.ok(
      pad.x + pad.radius < canopyWestEdgeX,
      `${pad.id} sits on the open West/Left side of the concrete platform completely clear of the East roof canopy`,
    );
    assert.ok(
      pad.x - pad.radius >= platformWestEdgeX && pad.x + pad.radius <= platformEastEdgeX,
      `${pad.id} sits 100% within the concrete platform width [-62.20, -55.60]`,
    );
    assert.ok(
      Math.abs(pad.z - LOBBY_TRAM_SHELTER_SPEC.platformCenterZ) + pad.radius <= platformHalfZ,
      `${pad.id} sits 100% within the central 15.4m concrete platform length`,
    );
    assert.equal(
      isPointOnAsphaltRoadOrZebraCross(pad.x, pad.z),
      false,
      `${pad.id} center must not be on asphalt road`,
    );
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
      const px = pad.x + Math.cos(angle) * pad.radius;
      const pz = pad.z + Math.sin(angle) * pad.radius;
      assert.equal(
        isPointOnAsphaltRoadOrZebraCross(px, pz),
        false,
        `${pad.id} perimeter point (${px.toFixed(2)}, ${pz.toFixed(2)}) must not cut onto asphalt road`,
      );
    }

    const step = evaluateLobbyTramReturnPadStep(pad.x, pad.z);
    assert.ok(step);
    assert.equal(step.padId, pad.id);
    assert.equal(step.floatingButtonLabel, 'CENTRAL PLAZA');
    assert.equal(step.autoTeleportOnStep, false);
    assert.equal(step.requiresFloatingButtonClick, true);
    assert.equal(isUnitNearLobbyTramReturnPad(pad.x, pad.z), true);
  }

  // 3. Lobby Concrete Wall Boundary (maxX = -78.45) & Scene Isolation prevents ENTER CITY / Lobby Safezone leak on grass/road outside wall
  assert.equal(LOBBY_SAFEZONE_BOUNDS.maxX, -78.45);
  assert.equal(
    isPointInsideLobbySafezone(-74.0, 15.0, 'lobby'),
    false,
    'Walking on grass outside Lobby concrete wall (x = -74.0 > -78.45) is NEVER inside Lobby Safezone',
  );
  assert.equal(
    isPointInsideLobbySafezone(-80.0, 15.0, 'warzone'),
    false,
    'When activeScene is warzone, Lobby Safezone never leaks even at x = -80.0',
  );
  assert.equal(
    evaluateLobbyFactionPortalStep(-80.0, 15.0, () => 0.5, 'warzone'),
    null,
    'ENTER CITY / RED TEAM / BLUE TEAM portal prompt never triggers when activeScene is warzone/safezone',
  );

  // 4. Both Lobby Gapura Portals (WARZONE & SAFEZONE) sit 100% on the flat upper Lobby plaza (elevation === 2.50m across full radius) with Crate Pad visual style
  const [warzonePortal, safezonePortal] = LOBBY_FACTION_PORTALS;
  assert.equal(warzonePortal.x, -86.25);
  assert.equal(warzonePortal.z, -15.0);
  assert.equal(warzonePortal.style, 'crate_pad_hologram');
  assert.equal(safezonePortal.x, -86.25);
  assert.equal(safezonePortal.z, 15.0);
  assert.equal(safezonePortal.style, 'crate_pad_hologram');

  for (const portal of LOBBY_FACTION_PORTALS) {
    const centerElev = getBaseProceduralGroundElevation(portal.x, portal.z);
    assert.equal(centerElev, 2.5, `${portal.id} center sits on flat 2.5m Lobby plaza deck`);
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
      const px = portal.x + Math.cos(angle) * portal.radius;
      const pz = portal.z + Math.sin(angle) * portal.radius;
      const edgeElev = getBaseProceduralGroundElevation(px, pz);
      assert.equal(
        edgeElev,
        2.5,
        `${portal.id} perimeter (${px.toFixed(2)}, ${pz.toFixed(2)}) sits on 100% flat 2.5m plaza (not on a ramp)`,
      );
    }
  }

  // 5. Ghost Movement Guard: zeroes velocity when no keys are pressed, when TALK input is focused, or during modal/scene transitions
  const idleKeys: Record<string, boolean> = { KeyW: false, KeyS: false, KeyA: false, KeyD: false };
  const idleGuard = evaluatePlayerGhostMovementGuard({
    keysPressed: idleKeys,
    isWindowBlurred: false,
    isTalkInputFocused: false,
    isFloatingButtonOrModalOpen: false,
    moveSpeed: 9.0,
    playerTeam: 'blue',
  });
  assert.equal(idleGuard.vx, 0);
  assert.equal(idleGuard.vz, 0);
  assert.equal(idleGuard.hasActiveMovementInput, false);
  assert.equal(idleGuard.aiTargetPos, null);

  const stuckKeys: Record<string, boolean> = { KeyW: true, KeyD: true };
  const talkInputFocusedGuard = evaluatePlayerGhostMovementGuard({
    keysPressed: stuckKeys,
    isWindowBlurred: false,
    isTalkInputFocused: true,
    isFloatingButtonOrModalOpen: false,
    moveSpeed: 9.0,
    playerTeam: 'blue',
  });
  assert.equal(talkInputFocusedGuard.shouldClearKeys, true);
  assert.equal(stuckKeys.KeyW, false, 'Stuck KeyW is cleared when TALK input is focused');
  assert.equal(stuckKeys.KeyD, false, 'Stuck KeyD is cleared when TALK input is focused');
  assert.equal(talkInputFocusedGuard.inputForward, 0);
  assert.equal(talkInputFocusedGuard.inputRight, 0);
  assert.equal(talkInputFocusedGuard.vx, 0);
  assert.equal(talkInputFocusedGuard.vz, 0);
  assert.equal(talkInputFocusedGuard.aiTargetPos, null);
});

test('DYNAMIC CHUNK CULLING (20.8m): Dynamic entities and minimap dots culled outside 20.8m, allies always visible, and map preview bypasses culling', async () => {
  const {
    DYNAMIC_CHUNK_CULLING_RADIUS,
    isPositionInsideDynamicCullingRadius,
    evaluatePlayerCommandCenterRadarAndMinimapDots,
  } = await import('./cerriaMinimap');

  assert.equal(DYNAMIC_CHUNK_CULLING_RADIUS, 20.8);

  // 1. Distance checks
  assert.equal(isPositionInsideDynamicCullingRadius(10, 10, 0, 0), true); // dist ~14.14m <= 20.8m
  assert.equal(isPositionInsideDynamicCullingRadius(20.8, 0, 0, 0), true); // dist 20.8m <= 20.8m
  assert.equal(isPositionInsideDynamicCullingRadius(20.9, 0, 0, 0), false); // dist 20.9m > 20.8m
  assert.equal(isPositionInsideDynamicCullingRadius(50, 50, 0, 0), false); // dist ~70.7m > 20.8m

  // 2. Minimap evaluation test
  const playerUnit: any = {
    id: 1,
    team: 'blue',
    isPlayer: true,
    alive: true,
    x: 0,
    z: 0,
  };
  const allyUnitFar: any = {
    id: 2,
    team: 'blue',
    isPlayer: false,
    alive: true,
    x: 100,
    z: 100, // 141m away
  };
  const enemyUnitNear: any = {
    id: 3,
    team: 'red',
    isPlayer: false,
    alive: true,
    x: 12,
    z: 12, // ~16.9m away <= 20.8m
  };
  const enemyUnitFar: any = {
    id: 4,
    team: 'red',
    isPlayer: false,
    alive: true,
    x: 60,
    z: 60, // ~84.8m away > 20.8m
  };

  const crates: any[] = [
    { id: 1, x: 10, z: 10, state: 'ground', isSuper: false }, // near ~14.1m
    { id: 2, x: 80, z: 80, state: 'ground', isSuper: false }, // far ~113m
  ];
  const pickups: any[] = [
    { id: 1, x: 5, z: 5, collected: false, isFromDeathDrop: false }, // near ~7m
    { id: 2, x: 75, z: 75, collected: false, isFromDeathDrop: false }, // far ~106m
  ];
  const barrels: any[] = [
    { id: 1, kind: 'explosive_barrel', alive: true, x: 12, z: 0 }, // near 12m
    { id: 2, kind: 'explosive_barrel', alive: true, x: 90, z: 0 }, // far 90m
  ];

  // In standard play mode:
  const standardResult = evaluatePlayerCommandCenterRadarAndMinimapDots({
    myPlot: {} as any,
    buddyUnits: [playerUnit, allyUnitFar, enemyUnitNear, enemyUnitFar],
    tanks: [],
    playerUnit,
    mountedTank: null,
    teamCommand: 'ATTACK',
    actorX: 0,
    actorZ: 0,
    worldCrates: crates,
    worldPickups: pickups,
    activeMapProps: barrels,
    playMode: 'sandbox',
    bypassDistanceCulling: false,
  });

  const dotIds = standardResult.radarDots.map((d) => d.id);

  // Player and Ally far should ALWAYS be visible
  assert.ok(dotIds.includes('b-1'), 'Player should be on minimap');
  assert.ok(dotIds.includes('b-2'), 'Far ally should ALWAYS be on minimap (no culling for friendly)');

  // Near enemy is on minimap; Far enemy is CULLED
  assert.ok(dotIds.includes('b-3'), 'Near enemy within 26m should be on minimap');
  assert.ok(!dotIds.includes('b-4'), 'Far enemy outside 26m should be CULLED from minimap');

  // Near crate is on minimap; Far crate is CULLED
  assert.ok(dotIds.includes('crate-1'), 'Near crate within 26m should be on minimap');
  assert.ok(!dotIds.includes('crate-2'), 'Far crate outside 26m should be CULLED from minimap');

  // Near pickup is on minimap; Far pickup is CULLED
  assert.ok(dotIds.includes('pickup-1'), 'Near pickup within 26m should be on minimap');
  assert.ok(!dotIds.includes('pickup-2'), 'Far pickup outside 26m should be CULLED from minimap');

  // Near barrel is on minimap; Far barrel is CULLED
  assert.ok(dotIds.includes('barrel-1'), 'Near barrel within 26m should be on minimap');
  assert.ok(!dotIds.includes('barrel-2'), 'Far barrel outside 26m should be CULLED from minimap');

  // In MAP PREVIEW mode: all items and enemies bypass culling!
  const previewResult = evaluatePlayerCommandCenterRadarAndMinimapDots({
    myPlot: {} as any,
    buddyUnits: [playerUnit, allyUnitFar, enemyUnitNear, enemyUnitFar],
    tanks: [],
    playerUnit,
    mountedTank: null,
    teamCommand: 'ATTACK',
    actorX: 0,
    actorZ: 0,
    worldCrates: crates,
    worldPickups: pickups,
    activeMapProps: barrels,
    playMode: 'editor',
    bypassDistanceCulling: true,
  });

  const previewDotIds = previewResult.radarDots.map((d) => d.id);
  assert.ok(previewDotIds.includes('b-4'), 'Far enemy is visible in MAP PREVIEW');
  assert.ok(previewDotIds.includes('crate-2'), 'Far crate is visible in MAP PREVIEW');
  assert.ok(previewDotIds.includes('pickup-2'), 'Far pickup is visible in MAP PREVIEW');
  assert.ok(previewDotIds.includes('barrel-2'), 'Far barrel is visible in MAP PREVIEW');
});

test('Smooth Scale/Fade Chunk Culling (17.5m-20.8m) & 1.5s Spawn Blink without Camera Shake', () => {
  assert.equal(DYNAMIC_CHUNK_CULLING_OUTER_RADIUS, 20.8);
  assert.equal(DYNAMIC_CHUNK_CULLING_FADE_START_RADIUS, 17.5);
  assert.equal(PLAYER_SPAWN_BLINK_DURATION_SEC, 1.5);

  // 1. Inside inner fade radius (<= 17.5m): scaleFactor = 1.0, visible = true
  const inside = evaluateChunkSynced3DFogOfWar(15.0, 0, 0, 0);
  assert.equal(inside.scaleFactor, 1);
  assert.equal(inside.visible, true);

  // 2. Mid-way in transition zone (19.15m, halfway between 17.5m and 20.8m): scaleFactor = 0.5, visible = true
  const midFade = evaluateChunkSynced3DFogOfWar(19.15, 0, 0, 0);
  assert.ok(Math.abs(midFade.scaleFactor - 0.5) < 0.02, `Expected ~0.5 scale at midpoint, got ${midFade.scaleFactor}`);
  assert.equal(midFade.visible, true);

  // 3. Near outer edge (20.5m): small positive scale >= 0.01 still visible before disappearing
  const nearEdge = evaluateChunkSynced3DFogOfWar(20.5, 0, 0, 0);
  assert.ok(nearEdge.scaleFactor > 0.01 && nearEdge.scaleFactor < 0.25);
  assert.equal(nearEdge.visible, true);

  // 4. Outside outer radius (>= 20.8m): scaleFactor = 0, visible = false
  const outside = evaluateChunkSynced3DFogOfWar(21.0, 0, 0, 0);
  assert.equal(outside.scaleFactor, 0);
  assert.equal(outside.visible, false);

  // 5. Verify applyGrassChunkSyncedFogOfWar3D smoothly interpolates mesh.scale toward targetScale and hides only when scale < 0.01
  const crateMidMesh = new THREE.Group();
  const crateOutMesh = new THREE.Group();
  const crateInMesh = new THREE.Group();
  crateOutMesh.scale.setScalar(0.005);
  const testCrates: any[] = [
    { id: 1, x: 10, z: 0, state: 'grounded', mesh: crateInMesh },
    { id: 2, x: 19.15, z: 0, state: 'grounded', mesh: crateMidMesh },
    { id: 3, x: 40, z: 0, state: 'grounded', mesh: crateOutMesh },
  ];
  applyGrassChunkSyncedFogOfWar3D({
    viewerX: 0,
    viewerZ: 0,
    playMode: 'sandbox',
    bypassFogOfWar: false,
    worldCrates: testCrates,
    worldPickups: [],
    activeOrdnanceDevices: [],
    buddyUnits: [],
    tanks: [],
    activeMapProps: [],
    worldMode: 'warzone',
    playerTeam: 'blue',
  });
  assert.equal(crateInMesh.visible, true);
  assert.equal(crateInMesh.scale.x, 1);
  assert.equal(crateMidMesh.visible, true);
  assert.ok(crateMidMesh.scale.x > 0.4 && crateMidMesh.scale.x < 0.9, 'Mid-zone crate smoothly scales down');
  assert.equal(crateOutMesh.visible, false, 'Out-of-range crate with scale < 0.01 becomes invisible');

  // Verify player character root stays hidden when occupying a vehicle (Truck, Plane, or Tank)
  const mountedPlayerRoot = new THREE.Group();
  mountedPlayerRoot.visible = true;
  const mountedPlayerSaluteSprite = { visible: true };
  const testMountedPlayer: any = {
    id: 0,
    isPlayer: true,
    alive: true,
    team: 'blue',
    x: 0,
    z: 0,
    root: mountedPlayerRoot,
    bodyGroup: new THREE.Group(),
    saluteSign: { sprite: mountedPlayerSaluteSprite },
  };
  const testOccupiedVehicle: any = {
    id: 101,
    hp: 100,
    team: 'blue',
    x: 0,
    z: 0,
    occupiedByPlayer: true,
    occupiedByAiId: null,
    root: new THREE.Group(),
    bodyGroup: new THREE.Group(),
  };
  applyGrassChunkSyncedFogOfWar3D({
    viewerX: 0,
    viewerZ: 0,
    playMode: 'sandbox',
    bypassFogOfWar: false,
    worldCrates: [],
    worldPickups: [],
    activeOrdnanceDevices: [],
    buddyUnits: [testMountedPlayer],
    tanks: [testOccupiedVehicle],
    activeMapProps: [],
    worldMode: 'warzone',
    playerTeam: 'blue',
  });
  assert.equal(
    mountedPlayerRoot.visible,
    false,
    'Player unit root must remain hidden while driving a Truck, Plane, or Tank',
  );
  assert.equal(mountedPlayerSaluteSprite.visible, false);

  // 6. Verify 1.5s Spawn Blink toggles character visibility at 10Hz (~30 toggles over 1.5s) and ends with visible = true
  let timer = PLAYER_SPAWN_BLINK_DURATION_SEC;
  let toggles = 0;
  let prevVis = stepPlayerInvincibilityState(timer, 0).spriteVisible;
  for (let i = 0; i < 61; i++) {
    const step = stepPlayerInvincibilityState(timer, 0.025);
    timer = step.invincibilityTimer;
    if (step.spriteVisible !== prevVis) {
      toggles++;
      prevVis = step.spriteVisible;
    }
  }
  assert.ok(toggles >= 24, `Expected >= 24 visibility toggles over 1.5s at 10Hz, got ${toggles}`);
  assert.equal(timer, 0);
  assert.equal(stepPlayerInvincibilityState(0, 0.016).spriteVisible, true);
});

import {
  MERCHANT_CATALOG_ITEMS,
  CUTAWAY_ROOM_BOUNDS,
  createInitialMerchantMarketState,
  evaluateCerbuckToCercoinExchangeQuote,
  evaluateMerchantItemQuote,
  executeCerbuckToCercoinExchange,
  investInMerchantShop,
  stepFastForwardEconomyTick,
  generateNpcMerchantReply,
  checkObbCollision2D,
  snapFurnitureToGridAndWalls,
  solveFurnitureFreePlacement,
  createPlacedHouseFurnitureItem,
  stepFurnitureSpringWobblePhysics,
  formatDaylightHour,
  evaluateRoomDaylightState,
  evaluateRoomMoodScores,
} from './cerriaMerchantPricing';

test('3-Currency Economy (CERBUCK, CERCOIN, RESPITE), NPC Merchant Dynamic Pricing, Bankruptcy & Investment, and Fast-Forward Simulation', () => {
  let state = createInitialMerchantMarketState();
  assert.equal(state.isShopBroke, false);
  assert.ok(MERCHANT_CATALOG_ITEMS.some((i) => i.currency === 'CERCOIN' && !i.isNft));
  assert.ok(MERCHANT_CATALOG_ITEMS.some((i) => i.currency === 'RESPITE' && i.isNft));

  // 1. CERBUCK -> CERCOIN exchange quote and execution
  const initialQuote = evaluateCerbuckToCercoinExchangeQuote(state);
  assert.equal(initialQuote.cercoinGranted, 10);
  assert.ok(initialQuote.cerbuckCostFor10Cercoin >= 100);
  assert.ok(initialQuote.reasoningTooltip.length > 10);

  const exRes = executeCerbuckToCercoinExchange(state, 500, 60);
  assert.equal(exRes.ok, true);
  assert.equal(exRes.updatedCercoin, 70);
  assert.equal(exRes.updatedCerbuck, 500 - initialQuote.cerbuckCostFor10Cercoin);
  state = exRes.updatedState;

  // 2. Dynamic pricing quote with reasoning tooltip for Non-NFT (CERCOIN) and NFT (RESPITE)
  const carbonRod = MERCHANT_CATALOG_ITEMS.find((i) => i.id === 'fishing_rod_carbon_pro')!;
  const katanaRack = MERCHANT_CATALOG_ITEMS.find((i) => i.id === 'nft_golden_katana_rack')!;
  const q1 = evaluateMerchantItemQuote(state, carbonRod);
  const q2 = evaluateMerchantItemQuote(state, katanaRack);
  assert.ok(q1.buyPrice > 0 && q1.sellbackPrice > 0);
  assert.ok(q1.reasoningTooltip.includes('CERCOIN'));
  assert.ok(q2.reasoningTooltip.includes('RESPITE'));

  // 3. Bankruptcy when treasuryCercoin < 20 and player investment recapitalization (+45 CERCOIN dividend & -15% discount)
  const brokeState = { ...state, treasuryCercoin: 15 };
  const lastEx = executeCerbuckToCercoinExchange(brokeState, 500, 70);
  assert.equal(lastEx.ok, true);
  assert.equal(lastEx.updatedState.isShopBroke, true, 'Shop goes broke when treasuryCercoin drops below 20');

  const blockedEx = executeCerbuckToCercoinExchange(lastEx.updatedState, 500, 80);
  assert.equal(blockedEx.ok, false, 'Broke shop blocks further CERBUCK -> CERCOIN exchanges until invested');

  const invRes = investInMerchantShop(lastEx.updatedState, 500, 80);
  assert.equal(invRes.ok, true);
  assert.equal(invRes.updatedState.isShopBroke, false);
  assert.equal(invRes.updatedState.investorDiscountActive, true);
  assert.equal(invRes.updatedCercoin, 125);

  // 4. Fast-Forward Economy tick & AI dialogue response
  const nextTick = stepFastForwardEconomyTick(invRes.updatedState, 1);
  assert.equal(nextTick.dayCounter, invRes.updatedState.dayCounter + 1);
  const reply = generateNpcMerchantReply(
    'Berapa kurs tukar CERBUCK ke CERCOIN dan rekomendasi tema NFT?',
    'lobby_cafe',
    nextTick,
    { cerbuck: 500, cercoin: 125, respite: 45, walletConnected: true },
  );
  assert.ok(reply.length > 20);
});

test('Cutaway House Studio: 10cm Grid + 25cm Wall Snap, 2D SAT OBB Collision, Spiral Free-Spot Search, 120Hz Spring-Wobble, Daylight Arc, and Softmax Mood Meter', () => {
  // 1. Cutaway room bounds match 10.6m x 7.4m x 4.0m studio floorplan
  assert.equal(CUTAWAY_ROOM_BOUNDS.minX, -5.3);
  assert.equal(CUTAWAY_ROOM_BOUNDS.maxX, 5.3);
  assert.equal(CUTAWAY_ROOM_BOUNDS.minZ, -3.7);
  assert.equal(CUTAWAY_ROOM_BOUNDS.maxZ, 3.7);
  assert.equal(CUTAWAY_ROOM_BOUNDS.fullWallHeight, 4.0);

  // 2. 2D Separating Axis Theorem (SAT) OBB overlap check (Qs)
  const obbA = { x: 0, z: 0, hw: 0.8, hd: 0.5, a: 0 };
  const obbBOverlap = { x: 1.1, z: 0.2, hw: 0.6, hd: 0.4, a: Math.PI / 4 };
  const obbBSeparated = { x: 2.2, z: 0, hw: 0.6, hd: 0.4, a: Math.PI / 4 };
  assert.equal(checkObbCollision2D(obbA, obbBOverlap), true);
  assert.equal(checkObbCollision2D(obbA, obbBSeparated), false);

  // 3. 10cm Grid Snap & 25cm Magnetic Wall Snap (ti)
  const [tableSnapX, tableSnapZ] = snapFurnitureToGridAndWalls('tatami_tea_table', 0.14, -0.26, 0);
  assert.equal(tableSnapX, 0.1);
  assert.equal(tableSnapZ, -0.3);

  // Near left wall (minX = -5.3): tatami_tea_table has w = 1.35 (hw = 0.675) -> flush wall x = -5.3 + 0.675 + 0.004 = -4.621
  const [wallSnapX] = snapFurnitureToGridAndWalls('tatami_tea_table', -4.48, 2.0, 0);
  assert.ok(Math.abs(wallSnapX - -4.621) < 0.01, `Expected magnetic snap near left wall (-4.621), got ${wallSnapX}`);

  // 4. Spiral Free-Spot Search (Sr) resolves non-overlapping placement when two items are dropped at the same spot
  const placed1 = createPlacedHouseFurnitureItem('inst_table_1', 'tatami_tea_table', -1.1, 0.5, 0, true);
  const freeSpot2 = solveFurnitureFreePlacement('inst_arcade_1', 'arcade_blitz_cab', -1.1, 0.5, 0, [placed1]);
  assert.equal(freeSpot2.valid, true, 'Spiral search must find a valid non-overlapping floor coordinate');
  const distBetween = Math.hypot(freeSpot2.x - placed1.x, freeSpot2.z - placed1.z);
  assert.ok(distBetween > 0.8, `Second furniture item must be spiral-shifted clear of first item (dist=${distBetween.toFixed(2)}m)`);

  // 5. 120Hz Substepped Spring-Damper Bounce & Acceleration-Driven 2-Axis Harmonic Tilt Wobble (Hc)
  const dragItem = createPlacedHouseFurnitureItem('inst_lamp_1', 'shoji_floor_lamp', -1.5, 0.0, 0, true);
  dragItem.lift = 0.16; // Picked up by cursor
  dragItem.x = -0.5;
  dragItem.z = 0.4;
  const dragPose = stepFurnitureSpringWobblePhysics(dragItem, 0.05);
  assert.ok(dragItem.sy > 0.02, 'Lifted furniture rises smoothly on vertical spring');
  assert.ok(
    Math.abs(dragPose.tiltX) > 1e-4 || Math.abs(dragPose.tiltZ) > 1e-4,
    'Horizontal acceleration induces 2-axis harmonic tilt wobble',
  );

  // Drop item back onto floor (lift = 0) and settle
  dragItem.lift = 0;
  for (let i = 0; i < 60; i++) {
    stepFurnitureSpringWobblePhysics(dragItem, 1 / 60);
  }
  assert.ok(dragItem.sy >= 0 && dragItem.sy < 0.01, 'Dropped furniture settles back onto studio floor');

  // 6. Daylight Time Slider (05:30 - 23:30), 3D Sun/Moon Orbital Arc & Lamp Intensity (uo)
  assert.equal(formatDaylightHour(18.5), '18:30');
  const morningLight = evaluateRoomDaylightState(8.8);
  const noonLight = evaluateRoomDaylightState(12.8);
  const nightLight = evaluateRoomDaylightState(22.2);
  assert.ok(noonLight.sunDir.y > 0.65, 'Midday sun sits high on the orbital arc');
  assert.ok(
    morningLight.beamIntensityLeft + morningLight.beamIntensityBack >
      nightLight.beamIntensityLeft + nightLight.beamIntensityBack,
    'Daytime sun projects volumetric window god-rays whereas nighttime has 0 sun beams',
  );
  assert.ok(nightLight.lampIntensity > noonLight.lampIntensity, 'Nighttime automatically boosts interior warm lamps (uo)');

  // 7. Temperature-Scaled Softmax Mood Meter (Cozy % / Bright % / Moody %)
  const brightMood = evaluateRoomMoodScores({
    themeId: 'theme_japanese_ryokan',
    floorSwatchId: 'floor_whiteoak',
    wallSwatchId: 'wall_chalk',
    hour: 12.8,
  });
  assert.equal(brightMood.cozyPct + brightMood.brightPct + brightMood.moodyPct, 100);
  assert.equal(brightMood.dominantMood, 'bright');

  const moodyNight = evaluateRoomMoodScores({
    themeId: 'theme_cyber_neon',
    floorSwatchId: 'floor_smoked_slate',
    wallSwatchId: 'wall_ink_cyber',
    hour: 22.4,
  });
  assert.equal(moodyNight.cozyPct + moodyNight.brightPct + moodyNight.moodyPct, 100);
  assert.equal(moodyNight.dominantMood, 'moody');
  assert.ok(moodyNight.explanationText.length > 15);
});

test('Procedural interior 3D furniture builders and mixamo-locomotion-anim.glb / custom avatar assets', async () => {
  const fs = await import('node:fs');
  const {
    CERRIA_FURNITURE_BUILDERS,
    buildOriginalCerriaCatalogFurnitureMesh,
    buildCerriaInteriorBackgroundZones,
  } = await import('./cerriaInteriorAssets');

  // 1. All 21 procedural 3D furniture builders produce non-empty merged Three.js Groups
  const builderKeys = Object.keys(CERRIA_FURNITURE_BUILDERS);
  assert.equal(builderKeys.length, 21);
  for (const key of builderKeys) {
    const grp = CERRIA_FURNITURE_BUILDERS[key]();
    assert.ok(grp.children.length > 0, `Procedural interior builder '${key}' has 3D meshes`);
  }

  // 2. Background zones (Dining Wr, Bedroom Ur, Study Vr, Back Wall Shelves xc) build cleanly
  const bgZones = buildCerriaInteriorBackgroundZones();
  assert.ok(bgZones.children.length >= 20, 'Background zones contain all static room furniture');

  // 3. All 7 interactive catalog furniture items build from procedural interior builders
  for (const catId of [
    'tatami_tea_table',
    'sakura_bonsai_pot',
    'shoji_floor_lamp',
    'tactical_sofa_lounge',
    'arcade_blitz_cab',
    'nft_golden_katana_rack',
    'nft_holo_command_globe',
  ]) {
    const meshGrp = buildOriginalCerriaCatalogFurnitureMesh(catId);
    assert.ok(meshGrp.children.length > 0, `Catalog item '${catId}' builds non-empty 3D group`);
  }

  // 4. Verify animation-only Mixamo locomotion bank (public/assets/mixamo-locomotion-anim.glb)
  //    carries 65 Mixamo skeleton bind nodes, 0 dead meshes/textures, and all 72 clips.
  const mixamoStat = fs.statSync('public/assets/mixamo-locomotion-anim.glb');
  assert.ok(
    mixamoStat.size > 300_000 && mixamoStat.size < 2_500_000,
    'mixamo-locomotion-anim.glb exists with compact animation-only size (~1.2 MB)',
  );
  const mixamoBuf = fs.readFileSync('public/assets/mixamo-locomotion-anim.glb');
  assert.equal(mixamoBuf.toString('utf8', 0, 4), 'glTF');
  const mixamoJsonLen = mixamoBuf.readUInt32LE(12);
  const mixamoJson = JSON.parse(mixamoBuf.toString('utf8', 20, 20 + mixamoJsonLen));
  assert.equal(
    (mixamoJson.meshes ?? []).length,
    0,
    'mixamo-locomotion-anim.glb strips legacy meshes (0 meshes)',
  );
  assert.equal(
    (mixamoJson.textures ?? []).length,
    0,
    'mixamo-locomotion-anim.glb strips legacy textures (0 textures)',
  );
  const mixamoNodeNames = new Set<string>(
    (mixamoJson.nodes ?? []).map((n: { name?: string }) => n.name ?? ''),
  );
  const mixamoJointCount = [...mixamoNodeNames].filter((n) => n.startsWith('mixamorig')).length;
  assert.equal(mixamoJointCount, 65, 'mixamo-locomotion-anim.glb preserves all 65 Mixamo joints');
  assert.equal(
    mixamoJson.animations.length,
    72,
    'mixamo-locomotion-anim.glb contains all 72 Mixamo animations',
  );
  const mixamoAnimMap = new Map<
    string,
    { name: string; samplers: Array<{ input: number }>; channels: unknown[] }
  >(mixamoJson.animations.map((a: { name: string; samplers: Array<{ input: number }>; channels: unknown[] }) => [a.name, a]));

  assert.equal(
    mixamoAnimMap.has('wave_goodbye_01.001'),
    false,
    "old 'wave_goodbye_01.001' clip removed from mixamo-locomotion-anim.glb",
  );
  for (const requiredClip of [
    'idle.001',
    'walk.001',
    'run.001',
    'sitting.001',
    'driving.001',
    'jogging_with_box.001',
    'fishing_idle.001',
    'fishing_cast.001',
    'unarmed_jump.001',
    'unarmed_strafe_left.001',
    'unarmed_strafe_right.001',
    'unarmed_walk_strafe_left.001',
    'unarmed_walk_strafe_right.001',
    'unarmed_turn_left.001',
    'unarmed_turn_right.001',
    'rifle_idle.001',
    'rifle_aiming_idle.001',
    'rifle_idle_alt.001',
    'rifle_crouch_aiming_idle.001',
    'run_rifle.001',
    'run_forward_left.001',
    'run_forward_right.001',
    'strafe.001',
    'strafe_right.001',
    'stepping_backward.001',
    'run_backward_left.001',
    'run_backward_right.001',
    'sprint_forward.001',
    'sprint_forward_left.001',
    'sprint_forward_right.001',
    'sprint_left.001',
    'sprint_right.001',
    'sprint_backward.001',
    'sprint_backward_left.001',
    'sprint_backward_right.001',
    'stepping_forward.001',
    'walk_forward_left.001',
    'walk_forward_right.001',
    'walk_left.001',
    'strafing.001',
    'walk_backward.001',
    'walk_backward_left.001',
    'walk_backward_right.001',
    'crouch_walking.001',
    'crouch_walk_left.001',
    'crouch_walk_right.001',
    'crouch_walk_backward.001',
    'rifle_turn_left.001',
    'rifle_turn.001',
    'rifle_crouch_turn.001',
    'rifle_crouch_turn_right.001',
    'jump_up.001',
    'fall.001',
    'jumping_down.001',
    'dying.001',
    'death_from_right.001',
    'death_from_back_headshot.001',
    'pistol_idle.001',
    'pistol_kneeling_idle.001',
    'pistol_walk.001',
    'pistol_walk_backward.001',
    'pistol_walk_arc.001',
    'pistol_walk_backward_arc.001',
    'pistol_run.001',
    'pistol_run_backward.001',
    'pistol_run_arc.001',
    'pistol_run_backward_arc.001',
    'pistol_strafe_left.001',
    'pistol_strafe_right.001',
    'pistol_jump.001',
  ]) {
    const animObj = mixamoAnimMap.get(requiredClip);
    assert.ok(animObj, `mixamo-locomotion-anim.glb has '${requiredClip}'`);
    assert.ok(animObj.channels.length > 0, `mixamo-locomotion-anim.glb '${requiredClip}' has channels`);
    const timeAccessor = mixamoJson.accessors[animObj.samplers[0].input];
    assert.ok(timeAccessor.count >= 2, `mixamo-locomotion-anim.glb '${requiredClip}' has keyframes`);
  }

  const { setDefaultCharacterGender, getDefaultCharacterGender } = await import(
    './cerriaShadersAndAssets'
  );
  assert.equal(getDefaultCharacterGender(), 'female');
  setDefaultCharacterGender('male');
  assert.equal(getDefaultCharacterGender(), 'male');
  setDefaultCharacterGender('female');
  assert.equal(getDefaultCharacterGender(), 'female');

  // 5. Verify consolidated bufferViews in mixamo-locomotion-anim.glb and custom compressed player GLBs
  assert.ok(
    mixamoJson.bufferViews.length < 200,
    `mixamo-locomotion-anim.glb animation bufferViews consolidated (${mixamoJson.bufferViews.length} < 200)`,
  );

  // 6. Verify stepBuddyJumpPhysicsWithBuffer launches immediately even when dt = 0 (key press event)
  const zeroDtJump = stepBuddyJumpPhysicsWithBuffer(0, 0, true, 0, true, 1.0, false, 0);
  assert.equal(zeroDtJump.justJumped, true, 'Jump press with dt=0 must set justJumped=true');
  assert.equal(zeroDtJump.isGrounded, false, 'Jump press with dt=0 must set isGrounded=false');
  assert.ok(zeroDtJump.vy > 9.0, 'Jump press with dt=0 must preserve positive launch velocity vy');
});

test('Solscan Explorer URL builders resolve devnet and mainnet-beta URLs accurately', async () => {
  const { getSolscanAccountUrl, getSolscanTxUrl, getNearBlocksAccountUrl, getNearBlocksTxUrl } =
    await import('./cerriaRules');

  const sampleWallet = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  assert.equal(
    getSolscanAccountUrl(sampleWallet, 'devnet'),
    `https://solscan.io/account/${sampleWallet}?cluster=devnet`,
  );
  assert.equal(
    getSolscanAccountUrl(sampleWallet, 'mainnet-beta'),
    `https://solscan.io/account/${sampleWallet}`,
  );
  assert.equal(
    getSolscanTxUrl('5xSolanaTxSig123', 'devnet'),
    'https://solscan.io/tx/5xSolanaTxSig123?cluster=devnet',
  );
  // Backward-compatible aliases also route to Solscan
  assert.equal(
    getNearBlocksAccountUrl(sampleWallet, 'mainnet'),
    `https://solscan.io/account/${sampleWallet}`,
  );
  assert.equal(
    getNearBlocksTxUrl('5xSolanaTxSig123', 'testnet'),
    'https://solscan.io/tx/5xSolanaTxSig123?cluster=devnet',
  );
});

test('Halte-Ratio Batch Auto-Calibration synchronizes 3D scales and OBB colliders for Kiosks, Halte, Lobby, Beachfront, and Street Props', () => {
  const bluePlots = createIndividualCommanderBasesState('blue');
  const redPlots = createIndividualCommanderBasesState('red');
  const structures = buildStaticWorldStructuresList({
    blueBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: 74 },
    redBase: { baseGroup: new THREE.Group(), hqX: 0, hqZ: -74 },
    blueCommanderBases: bluePlots,
    redCommanderBases: redPlots,
  });
  const byId = new Map(structures.map((s) => [s.id, s]));

  // 1. All Kiosk colliders (5 Black Transit Kiosks and 8 White Base Plot Kiosks) match the compact Halte-calibrated Kiosk height (~2.55m)
  for (const kioskId of [
    'halte_teleport_kiosk',
    'central_park_transit_kiosk',
    'north_residence_transit_kiosk',
    'south_residence_transit_kiosk',
    'beachfront_harbor_transit_kiosk',
    'nw_fishing_lake_transit_kiosk',
    'blue_plot_0_kiosk',
  ]) {
    const k = byId.get(kioskId);
    assert.ok(k, `Missing calibrated collider for ${kioskId}`);
    assert.equal(k.heightY, HALTE_GOLDEN_SCALE_CONFIG.kioskColliderHeightY);
    assert.ok(k.halfX <= 0.66 && k.halfZ <= 0.90, `${kioskId} footprint must match compact 1.40x scale`);
  }
  assert.equal(byId.has('west_plaza_near_terminal'), false, 'Legacy white Plaza terminal removed');
  assert.equal(byId.has('west_plaza_gold_exchange'), false, 'Legacy white Plaza gold kiosk removed');
  assert.equal(byId.has('west_wall_east_mid'), false, 'Central Plaza East staircase wall removed so players walk freely into The City');

  // 2. Halte canopy windbreak, ticket machine, and passenger bench colliders are present and calibrated
  assert.equal(byId.get('lobby_tram_shelter_windbreak')?.heightY, HALTE_GOLDEN_SCALE_CONFIG.halteCanopyClearanceM);
  assert.ok(byId.get('halte_ticket_machine'), 'Halte ticket machine collider must be registered');
  assert.ok(byId.get('halte_passenger_bench'), 'Halte passenger bench collider must be registered');

  // 3. Street & industrial props are calibrated to avatar scale (~3.30m standing avatar)
  assert.equal(getPropBaseHeight('bench'), 1.096);
  assert.equal(getPropBaseHeight('recycle_bin'), 1.44);
  assert.equal(getPropBaseHeight('hydrant'), 1.39);
  assert.equal(getPropBaseHeight('barricade'), 1.68);
  assert.equal(getPropBaseHeight('traffic_cone'), 0.86);
  assert.ok((getPropCollisionSpec('bench', 1.0).halfX ?? 99) < 0.85);
});

test('Zero Ghost Command Plot & House Door Triggers Across Central Plaza and Unclaimed Empty Grass Plots', async () => {
  const {
    evaluateBasePlotProximityTriggers,
    COMMANDER_PLOT_OFFSETS_X,
  } = await import('./cerriaRules');

  const blueBases = createIndividualCommanderBasesState('blue');
  const redBases = createIndividualCommanderBasesState('red');

  // 1. Inside Central Plaza (isPointInsideLobbySafezone === true): ZERO House Plot triggers and ZERO House Door triggers anywhere in the Plaza
  for (const [px, pz] of [
    [-85.5, 0],
    [-81.8, -2.4],
    [-81.8, -8.2],
    [-81.8, 12.6],
    [-93.2, -13.0],
  ] as const) {
    const lobbyRes = evaluateBasePlotProximityTriggers({
      actorX: px,
      actorZ: pz,
      worldMode: 'lobby',
      blueCommanderBases: blueBases,
      redCommanderBases: redBases,
    });
    assert.equal(
      lobbyRes.canTriggerBaseKiosk,
      false,
      `Central Plaza (${px}, ${pz}) must never trigger House Plot Kiosk`,
    );
    assert.equal(
      lobbyRes.canTriggerEnterHouseDoor,
      false,
      `Central Plaza (${px}, ${pz}) must never trigger Enter House door`,
    );
  }

  // 2. On the 7 unclaimed empty grass plots (Blue plots 1..3 and Red plots 0..3):
  //    Enter House door trigger is strictly FALSE even when standing directly at the house door coordinates
  for (let plotIdx = 1; plotIdx < 4; plotIdx++) {
    const plotX = COMMANDER_PLOT_OFFSETS_X[plotIdx];
    const doorZ = 74.0 + 1.85; // Blue front door Z
    const emptyBluePlot = evaluateBasePlotProximityTriggers({
      actorX: plotX,
      actorZ: doorZ,
      worldMode: 'safezone',
      blueCommanderBases: blueBases,
      redCommanderBases: redBases,
    });
    assert.equal(
      emptyBluePlot.canTriggerEnterHouseDoor,
      false,
      `Unclaimed Blue Plot #${plotIdx + 1} at (${plotX}, ${doorZ}) must never trigger Enter House door`,
    );
  }
  for (let plotIdx = 0; plotIdx < 4; plotIdx++) {
    const plotX = -COMMANDER_PLOT_OFFSETS_X[plotIdx];
    const doorZ = -86.0 - 1.85; // Red front door Z
    const emptyRedPlot = evaluateBasePlotProximityTriggers({
      actorX: plotX,
      actorZ: doorZ,
      worldMode: 'safezone',
      blueCommanderBases: blueBases,
      redCommanderBases: redBases,
    });
    assert.equal(
      emptyRedPlot.canTriggerEnterHouseDoor,
      false,
      `Unclaimed Red Plot #${plotIdx + 1} at (${plotX}, ${doorZ}) must never trigger Enter House door`,
    );
  }

  // 3. Only Blue Plot #1 (index 0, where the 3D House is actually built and visible) triggers Enter House within <= 3.5m in Safezone
  const builtHouseDoor = evaluateBasePlotProximityTriggers({
    actorX: COMMANDER_PLOT_OFFSETS_X[0],
    actorZ: 74.0 + 1.85,
    worldMode: 'safezone',
    blueCommanderBases: blueBases,
    redCommanderBases: redBases,
    houseVisibilityByPlot: { blue: [true, false, false, false] },
  });
  assert.equal(builtHouseDoor.canTriggerEnterHouseDoor, true);
  assert.equal(builtHouseDoor.nearestHouseDoorPlotIndex, 0);

  // When houseVisibilityByPlot is false, Enter House never triggers even on Plot #1
  const hiddenHouseDoor = evaluateBasePlotProximityTriggers({
    actorX: COMMANDER_PLOT_OFFSETS_X[0],
    actorZ: 74.0 + 1.85,
    worldMode: 'safezone',
    blueCommanderBases: blueBases,
    redCommanderBases: redBases,
    houseVisibilityByPlot: { blue: [false, false, false, false] },
  });
  assert.equal(hiddenHouseDoor.canTriggerEnterHouseDoor, false);

  // 4. Guest / unverified session never fabricates DPJTZjnsQ7a91nbqDNQ1LMenZsV2Q78ZWaxMhwatWgd4 or auto-verifies gamepass
  const guestSession = connectNearWalletAndMintGamepass(createInitialNearGamepassSessionState());
  assert.equal(guestSession.walletConnected, false);
  assert.equal(guestSession.walletId, null);
  assert.equal(guestSession.hasGamepassNft, false);
});

test('City Transit Kiosks, Rail-Aligned Halte Shelter Rules, and 3D Tram Ride Cutscene Transition', async () => {
  const {
    CITY_TRANSIT_DESTINATIONS,
    getCityTransitDestinationById,
    getTravelDistrictDestinations,
    evaluateNearestCityTransitKioskProximity,
    evaluateTramRideTransitionStep,
  } = await import('./cerriaRules');

  // 1. Halte Shelters along the active tram rail loop (West Plaza, Beachfront Harbor, North Residence, South Residence);
  //    standalone Black Kiosks ONLY (no shelter roof) at Central Plaza, Kai Fish Market, NW Fishing Lake, and Warzone Arena
  const withShelter = CITY_TRANSIT_DESTINATIONS.filter((d) => d.hasHalteShelter).map((d) => d.id);
  const withoutShelter = CITY_TRANSIT_DESTINATIONS.filter((d) => !d.hasHalteShelter).map(
    (d) => d.id,
  );
  assert.deepEqual(withShelter, [
    'central_plaza',
    'beachfront_harbor',
    'north_residence',
    'south_residence',
  ]);
  assert.deepEqual(withoutShelter, [
    'central_park',
    'glasshouse_cafe',
    'grand_casino',
    'beach_club',
    'kai_fish_market',
    'nw_fishing_lake',
    'warzone_arena',
  ]);

  const westPlazaSpec = getCityTransitDestinationById('central_plaza');
  assert.equal(westPlazaSpec.name, 'West Plaza');
  assert.equal(westPlazaSpec.title, 'WEST PLAZA');

  const centralParkSpec = getCityTransitDestinationById('central_park');
  assert.equal(centralParkSpec.name, 'Central Plaza');
  assert.equal(centralParkSpec.title, 'CENTRAL PLAZA');
  assert.equal(centralParkSpec.category, 'district');
  assert.equal(centralParkSpec.hasHalteShelter, false);

  const visibleTravelIds = getTravelDistrictDestinations().map((d) => d.id);
  assert.deepEqual(visibleTravelIds, [
    'central_plaza',
    'central_park',
    'glasshouse_cafe',
    'grand_casino',
    'beach_club',
    'beachfront_harbor',
    'kai_fish_market',
    'north_residence',
    'south_residence',
  ]);

  const beachSpec = getCityTransitDestinationById('beachfront_harbor');
  assert.equal(beachSpec.shelterX, 61.03);
  assert.equal(beachSpec.shelterZ, 28.6);
  assert.equal(beachSpec.shelterRotY, Math.PI / 2);
  assert.equal(beachSpec.spawnX, 60.5);
  assert.equal(beachSpec.spawnZ, 28.6);

  const northSpec = getCityTransitDestinationById('north_residence');
  assert.equal(northSpec.shelterX, 3.5);
  assert.equal(northSpec.shelterZ, -43.0);
  assert.equal(northSpec.spawnX, 3.5);
  assert.equal(northSpec.spawnZ, -42.6);
  assert.equal(northSpec.kioskX, 3.5);
  assert.equal(northSpec.kioskZ, -41.15);

  // 2. Proximity evaluation detects each of the City Transit Kiosks within <= 3.5m
  for (const stationId of [
    'central_plaza',
    'central_park',
    'beachfront_harbor',
    'nw_fishing_lake',
    'north_residence',
    'south_residence',
  ] as const) {
    const spec = getCityTransitDestinationById(stationId);
    const prox = evaluateNearestCityTransitKioskProximity(
      spec.kioskX + 1.1,
      spec.kioskZ,
      'safezone',
      3.5,
    );
    assert.equal(prox.isNear, true, `Must detect ${stationId} kiosk within 3.5m`);
    assert.equal(prox.station?.id, stationId);
  }

  // Grand Casino's Black Transit Kiosk now lives inside the Grand Casino hall,
  // so outdoor proximity at the Porte-Cochere entrance doorway must remain false.
  const outdoorCasinoProx = evaluateNearestCityTransitKioskProximity(
    -75.8,
    -68.5,
    'safezone',
    3.5,
  );
  assert.equal(outdoorCasinoProx.isNear, false);

  // 3. In Warzone mode, only the standalone Warzone exit kiosk (-57.78, 2.8) triggers
  const warzoneExitProx = evaluateNearestCityTransitKioskProximity(-57.78, 1.5, 'warzone', 3.5);
  assert.equal(warzoneExitProx.isNear, true);
  assert.equal(warzoneExitProx.station?.id, 'warzone_arena');

  // 4. 3D Tram Ride cutscene holds stationary at the Halte during boarding dwell, then smoothly accelerates forward
  const startStep = evaluateTramRideTransitionStep({
    elapsedSec: 0,
    durationSec: 3.5,
    originStationId: 'central_plaza',
    destinationStationId: 'beachfront_harbor',
  });
  assert.equal(startStep.progress01, 0);
  assert.equal(startStep.phase, 'boarding');
  assert.equal(startStep.tramSpeedMps, 0);
  assert.equal(startStep.isComplete, false);

  const dwellStep = evaluateTramRideTransitionStep({
    elapsedSec: 0.9,
    durationSec: 3.5,
    originStationId: 'central_plaza',
    destinationStationId: 'beachfront_harbor',
  });
  assert.equal(dwellStep.phase, 'boarding');
  assert.equal(dwellStep.tramSpeedMps, 0);
  assert.equal(dwellStep.leadDistance, startStep.leadDistance);

  const midStep = evaluateTramRideTransitionStep({
    elapsedSec: 1.75,
    durationSec: 3.5,
    originStationId: 'central_plaza',
    destinationStationId: 'beachfront_harbor',
  });
  assert.ok(midStep.progress01 > 0.45 && midStep.progress01 < 0.55);
  assert.equal(midStep.phase, 'departing');
  assert.ok(midStep.tramSpeedMps > 0);
  assert.ok(midStep.leadDistance > startStep.leadDistance);
  assert.equal(midStep.isComplete, false);

  const endStep = evaluateTramRideTransitionStep({
    elapsedSec: 3.5,
    durationSec: 3.5,
    originStationId: 'central_plaza',
    destinationStationId: 'beachfront_harbor',
  });
  assert.equal(endStep.progress01, 1);
  assert.equal(endStep.isComplete, true);
  assert.ok(endStep.leadDistance > midStep.leadDistance);
  assert.equal(endStep.fadeOutAlpha, 1);
});

test('soundEngine browser AudioContext unlock + BGM scheduler executes with zero mutual recursion on UI clicks and mode switches', async () => {
  const g = globalThis as unknown as {
    window?: Record<string, unknown>;
    fetch?: typeof fetch;
  };
  const prevWindow = g.window;
  const prevFetch = g.fetch;

  const makeAudioParam = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });

  const makeMockNode = () => ({
    connect: () => {},
    disconnect: () => {},
    gain: makeAudioParam(),
    frequency: makeAudioParam(),
    Q: makeAudioParam(),
    threshold: makeAudioParam(),
    knee: makeAudioParam(),
    ratio: makeAudioParam(),
    attack: makeAudioParam(),
    release: makeAudioParam(),
    type: 'sine',
    buffer: null as unknown,
    loop: false,
    playbackRate: makeAudioParam(),
    onended: null as null | (() => void),
    start: () => {},
    stop: () => {},
  });

  class MockBrowserAudioContext {
    public state: 'running' | 'suspended' = 'running';
    public currentTime = 0.5;
    public sampleRate = 44100;
    public destination = makeMockNode();
    public resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    public createGain() {
      return makeMockNode();
    }
    public createBiquadFilter() {
      return makeMockNode();
    }
    public createDynamicsCompressor() {
      return makeMockNode();
    }
    public createOscillator() {
      return makeMockNode();
    }
    public createBufferSource() {
      return makeMockNode();
    }
    public createBuffer(_channels: number, length: number, sampleRate: number) {
      const ch = new Float32Array(length);
      return {
        duration: length / sampleRate,
        getChannelData: () => ch,
      };
    }
    public decodeAudioData() {
      return Promise.resolve({});
    }
  }

  try {
    g.fetch = (async () =>
      ({
        ok: false,
        arrayBuffer: async () => new ArrayBuffer(0),
      }) as Response) as typeof fetch;

    g.window = {
      AudioContext: MockBrowserAudioContext,
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    // Previously threw RangeError: Maximum call stack size exceeded when bgmStarted === true!
    soundEngine.startBgm('city');
    soundEngine.playUiClick();
    soundEngine.playUiHover();
    soundEngine.playUiTabSwitch(1);
    soundEngine.playUiTabSwitch(-1);
    soundEngine.playUiPanelOpen();
    soundEngine.playUiPanelClose();
    soundEngine.playUiChatPop();
    soundEngine.playUiConfirm();
    soundEngine.playUiSuccess();
    soundEngine.playUiCancel();
    // Anti-spam cooldown gate blocks rapid duplicate triggers within cooldownMs
    assert.equal(soundEngine.canPlayUiSound('test_hover_gate', 80, 1000), true);
    assert.equal(soundEngine.canPlayUiSound('test_hover_gate', 80, 1040), false);
    assert.equal(soundEngine.canPlayUiSound('test_hover_gate', 80, 1080), true);
    assert.equal(soundEngine.canPlayUiSound('test_chat_gate', 350, 2000), true);
    assert.equal(soundEngine.canPlayUiSound('test_chat_gate', 350, 2200), false);
    assert.equal(soundEngine.canPlayUiSound('test_chat_gate', 350, 2350), true);
    soundEngine.setBgmMode('warzone');
    assert.equal(soundEngine.getBgmMode(), 'warzone');
    soundEngine.playUiClick();
    soundEngine.setBgmMode('city');
    assert.equal(soundEngine.getBgmMode(), 'city');
  } finally {
    soundEngine.stopBgm();
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
    if (prevFetch === undefined) {
      delete g.fetch;
    } else {
      g.fetch = prevFetch;
    }
  }
});

test('Zero-WebGL-context fish perspective triangle rasterizer projects >800 lit, finite, depth-sorted triangles across all 10 species', async () => {
  const { FISH_SPECIES_CATALOG } = await import('./cerriaFishingMarket');
  const { buildShorelineProceduralFishGroup, projectFishGroupTriangles } = await import(
    '../components/ShorelineCatchShowcaseModal'
  );

  assert.ok(FISH_SPECIES_CATALOG.length >= 100);
  for (const spec of FISH_SPECIES_CATALOG.slice(0, 12)) {
    const model = buildShorelineProceduralFishGroup(spec.speciesId, spec.colorHex);
    model.updateSwimAnimation(0.45);
    model.group.rotation.y = 0.25;
    model.group.rotation.x = 0.04;

    const tris = projectFishGroupTriangles(model.group, 320, 180, 2.42, 23);
    assert.ok(
      tris.length > 800,
      `Expected >800 visible front/fin triangles for ${spec.speciesId}, got ${tris.length}`,
    );

    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      assert.ok(
        Number.isFinite(t.sx0) &&
          Number.isFinite(t.sy0) &&
          Number.isFinite(t.sx1) &&
          Number.isFinite(t.sy1) &&
          Number.isFinite(t.sx2) &&
          Number.isFinite(t.sy2),
        `Projected coordinates must be finite for ${spec.speciesId}`,
      );
      assert.ok(t.r >= 0 && t.r <= 255 && t.g >= 0 && t.g <= 255 && t.b >= 0 && t.b <= 255);
      if (i > 0) {
        assert.ok(
          tris[i - 1].sortDepth >= t.sortDepth,
          'Triangles must be sorted back-to-front by sortDepth descending',
        );
      }
    }

    model.dispose();
  }
});

test('World multiplayer session ID isolates separate tabs/devices while persisting across City <-> Warzone remounts', async () => {
  const { getOrCreateTabMultiplayerSessionId, subscribeToWorldMultiplayer } = await import(
    '../lib/supabaseClient'
  );

  const g = globalThis as unknown as {
    window?: { sessionStorage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } };
  };
  const prevWindow = g.window;

  const makeTabStorage = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
  };

  try {
    const tabAStorage = makeTabStorage();
    const tabBStorage = makeTabStorage();

    g.window = { sessionStorage: tabAStorage };
    const idA1 = getOrCreateTabMultiplayerSessionId();
    const idA2 = getOrCreateTabMultiplayerSessionId();
    assert.ok(idA1.startsWith('mp-'), 'Multiplayer session ID starts with mp-');
    assert.equal(idA1, idA2, 'Same tab keeps identical sessionId across remounts');

    g.window = { sessionStorage: tabBStorage };
    const idB1 = getOrCreateTabMultiplayerSessionId();
    assert.ok(idB1.startsWith('mp-'));
    assert.notEqual(idA1, idB1, 'Separate tab/device gets a distinct multiplayer sessionId');

    let receivedPeersCount = -1;
    const ctrl = subscribeToWorldMultiplayer({
      onPeersChange: (peers) => {
        receivedPeersCount = peers.length;
      },
    });
    assert.equal(ctrl.sessionId, idB1);
    assert.ok(receivedPeersCount === 0 || receivedPeersCount === -1);
    ctrl.publishLocalPose({
      nearAccountId: '7xKpR8mQz3vN2wB5cF9hJ4kL6pQ8rS1tU2vW3xY4zA5B',
      displayName: 'ALICE',
      gender: 'female',
      team: 'blue',
      zoneKey: 'city',
      inWorld: true,
      x: -85.5,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      jumpOffset: 0,
      weaponId: 'unarmed',
      carryingCrate: 'none',
      isSitting: false,
      isDriving: false,
      isHiddenInVehicle: false,
      scooterKind: null,
      fishingPhase: 'idle',
      isReeling: false,
      rodBend: 0,
      hasClaimedBase: false,
      isCafeWorker: false,
      cafePreparing: false,
      level: 1,
      emoteClip: '',
      chatBubbleText: 'Hello!',
    });
    ctrl.unsubscribe();
  } finally {
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
  }
});

test('Stacking pad geometry aligns flush under crates and tree base collar predicate isolates low floating rings', async () => {
  const {
    STACKING_PAD_SPEC,
    UNIFIED_WORLD_CRATE_SIZE,
    computeStackingPadSlotY,
    getStackingPadChevronOutlinePoints,
    shouldStripDetachedTreeBaseCollar,
  } = await import('./cerriaRules');

  // Layer 0 crate bottom must rest flush on bayTopY without floating or sinking
  const layer0CenterY = computeStackingPadSlotY(0);
  assert.equal(layer0CenterY, 0.93);
  assert.equal(
    Number((layer0CenterY - UNIFIED_WORLD_CRATE_SIZE * 0.5).toFixed(4)),
    STACKING_PAD_SPEC.bayTopY,
  );
  assert.equal(
    Number((computeStackingPadSlotY(1) - layer0CenterY).toFixed(4)),
    UNIFIED_WORLD_CRATE_SIZE,
  );

  // Sculpted chevron polygon has 8 mirrored points
  const chevronPts = getStackingPadChevronOutlinePoints();
  assert.equal(chevronPts.length, 8);
  assert.deepEqual(chevronPts[0], [0, 0.46]);

  // Tree collar predicate strips 60-vert 0..0.412m detached ring when trunk >=2.5m exists, keeps main trunk
  assert.equal(
    shouldStripDetachedTreeBaseCollar({ minY: 0, maxY: 0.412, vertexCount: 60 }, true),
    true,
  );
  assert.equal(
    shouldStripDetachedTreeBaseCollar({ minY: 0, maxY: 10.41, vertexCount: 683 }, true),
    false,
  );
  assert.equal(
    shouldStripDetachedTreeBaseCollar({ minY: 0, maxY: 0.412, vertexCount: 60 }, false),
    false,
  );
});

test('Live Landing Tour glides smoothly across city districts and Fly-To Plaza lands cleanly with New vs Returning user branching', async () => {
  const {
    LANDING_TOUR_WAYPOINTS,
    computeLandingCityTourPose,
    computePlazaFlyToPose,
    resolveOnboardingAccountEntry,
  } = await import('./cerriaRules');

  assert.ok(LANDING_TOUR_WAYPOINTS.length >= 4);
  const p0 = computeLandingCityTourPose(0);
  const p4 = computeLandingCityTourPose(4);
  const p12 = computeLandingCityTourPose(12);
  assert.ok(
    Number.isFinite(p0.cameraPos.x) &&
      Number.isFinite(p0.cameraPos.y) &&
      Number.isFinite(p0.cameraPos.z),
  );
  assert.notEqual(Math.round(p0.lookAtPos.x), Math.round(p12.lookAtPos.x));
  assert.ok(p4.cameraPos.y > p4.lookAtPos.y + 4, 'Tour camera stays elevated above terrain');

  const flyStart = computePlazaFlyToPose({
    startCamPos: p4.cameraPos,
    startLookAtPos: p4.lookAtPos,
    startFov: p4.fov,
    targetCamPos: { x: -79.15, y: 2.32, z: 0 },
    targetLookAtPos: { x: -85.5, y: 1.82, z: 0 },
    targetFov: 38,
    progress01: 0,
  });
  assert.equal(flyStart.isComplete, false);
  assert.equal(flyStart.cameraPos.x, p4.cameraPos.x);

  const flyMid = computePlazaFlyToPose({
    startCamPos: p4.cameraPos,
    startLookAtPos: p4.lookAtPos,
    startFov: p4.fov,
    targetCamPos: { x: -79.15, y: 2.32, z: 0 },
    targetLookAtPos: { x: -85.5, y: 1.82, z: 0 },
    targetFov: 38,
    progress01: 0.5,
  });
  const linearMidY = (p4.cameraPos.y + 2.32) * 0.5;
  assert.ok(flyMid.cameraPos.y > linearMidY + 2.0, 'Mid-flight camera lifts smoothly in an arc');

  const flyEnd = computePlazaFlyToPose({
    startCamPos: p4.cameraPos,
    startLookAtPos: p4.lookAtPos,
    startFov: p4.fov,
    targetCamPos: { x: -79.15, y: 2.32, z: 0 },
    targetLookAtPos: { x: -85.5, y: 1.82, z: 0 },
    targetFov: 38,
    progress01: 1,
  });
  assert.equal(flyEnd.isComplete, true);
  assert.equal(flyEnd.cameraPos.x, -79.15);
  assert.equal(flyEnd.fov, 38);

  // Guest ALWAYS picks a new avatar regardless of local saved state
  const guestRes = resolveOnboardingAccountEntry({
    authKind: 'guest',
    hasSavedAvatarProfile: true,
    savedGender: 'female',
    savedDisplayName: 'OLD_NAME',
  });
  assert.equal(guestRes.isReturningUser, false);
  assert.equal(guestRes.flyTargetMode, 'character_select');
  assert.equal(guestRes.nextStepAfterFly, 'guest_character_select');

  // New Google/Wallet user chooses avatar at Plaza after fly-to
  const newGoogleRes = resolveOnboardingAccountEntry({
    authKind: 'google',
    hasSavedAvatarProfile: false,
  });
  assert.equal(newGoogleRes.isReturningUser, false);
  assert.equal(newGoogleRes.flyTargetMode, 'character_select');

  // Returning Google/Wallet user skips avatar picker and keeps saved avatar
  const returningRes = resolveOnboardingAccountEntry({
    authKind: 'google',
    hasSavedAvatarProfile: true,
    savedGender: 'female',
    savedDisplayName: 'SAKURA',
  });
  assert.equal(returningRes.isReturningUser, true);
  assert.equal(returningRes.flyTargetMode, 'gameplay');
  assert.equal(returningRes.nextStepAfterFly, 'completed');
  assert.equal(returningRes.restoredGender, 'female');
  assert.equal(returningRes.restoredDisplayName, 'SAKURA');
});

test('resolveBottomChatSubmitTarget strictly isolates NPC dialogue from public and private chat', () => {
  assert.equal(
    resolveBottomChatSubmitTarget({
      activeSpecialModal: 'npc_merchant',
      isSocialChatModalOpen: false,
      hasSelectedPrivateUser: false,
    }),
    'npc_merchant',
  );

  // Even if social modal/private flags were stale, NPC mode wins unconditionally
  assert.equal(
    resolveBottomChatSubmitTarget({
      activeSpecialModal: 'npc_merchant',
      isSocialChatModalOpen: true,
      hasSelectedPrivateUser: true,
    }),
    'npc_merchant',
  );

  // DOM fallback guard protects the transition frame while NPC modal is still visible
  assert.equal(
    resolveBottomChatSubmitTarget({
      activeSpecialModal: 'none',
      isSocialChatModalOpen: true,
      hasSelectedPrivateUser: false,
      hasDomNpcDialogOpen: true,
    }),
    'npc_merchant',
  );

  assert.equal(
    resolveBottomChatSubmitTarget({
      activeSpecialModal: 'none',
      isSocialChatModalOpen: true,
      hasSelectedPrivateUser: true,
      hasDomNpcDialogOpen: false,
    }),
    'private_chat',
  );

  assert.equal(
    resolveBottomChatSubmitTarget({
      activeSpecialModal: 'none',
      isSocialChatModalOpen: false,
      hasSelectedPrivateUser: false,
      hasDomNpcDialogOpen: false,
    }),
    'public_chat',
  );
});

test('resolveOwnedHouseStyle, claimEmptyBasePlotWithNearGamepass, and syncMilitaryBasePlotsVisuals resolve every house style to the single Glass Modern style', async () => {
  // 0. Style parser: the current id and both retired ids (deeds, skin tags,
  // purchase records) all alias to 'glass_modern'; unknown ids stay null.
  assert.equal(parseOptionalHouseArchitectureStyle('glass_modern'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('plaza_manor'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('japanese_pavilion'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('house_style:japanese_pavilion'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('house_ownership:plaza_manor'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('Glass Modern House'), 'glass_modern');
  assert.equal(parseOptionalHouseArchitectureStyle('treehouse'), null);
  assert.equal(parseOptionalHouseArchitectureStyle(null), null);

  // 1. Authoritative on-chain NFT house_style overrides Supabase/localStorage and locks.
  // A legacy on-chain 'plaza_manor' value parses to Glass Modern and still locks.
  const onChainLegacy = resolveOwnedHouseStyle({
    onChainHouseStyle: parseOptionalHouseArchitectureStyle('plaza_manor'),
    unlockedSkins: ['default', 'house_style:japanese_pavilion'],
    marketTransactions: [{ item_id: 'house_ownership:japanese_pavilion', action_type: 'buy_item' }],
    localSavedStyle: 'glass_modern',
  });
  assert.deepEqual(onChainLegacy, { resolvedStyle: 'glass_modern', isOnChainLocked: true });

  const onChainGlass = resolveOwnedHouseStyle({
    onChainHouseStyle: 'glass_modern',
    localSavedStyle: 'glass_modern',
  });
  assert.deepEqual(onChainGlass, { resolvedStyle: 'glass_modern', isOnChainLocked: true });

  // 2. Legacy deeds without on-chain metadata fall back cleanly: unlockedSkins -> tx -> local -> default,
  // with every legacy source resolving to Glass Modern.
  const fromSkins = resolveOwnedHouseStyle({
    onChainHouseStyle: null,
    unlockedSkins: ['default', 'gender:female', 'house_style:japanese_pavilion'],
    localSavedStyle: 'glass_modern',
  });
  assert.deepEqual(fromSkins, { resolvedStyle: 'glass_modern', isOnChainLocked: false });

  const fromTx = resolveOwnedHouseStyle({
    onChainHouseStyle: null,
    unlockedSkins: ['default'],
    marketTransactions: [{ item_id: 'house_ownership:japanese_pavilion', action_type: 'buy_item' }],
    localSavedStyle: 'glass_modern',
  });
  assert.deepEqual(fromTx, { resolvedStyle: 'glass_modern', isOnChainLocked: false });

  // 3. Every plot (Model Estate included) defaults to Glass Modern; claimed plots inherit the owned style
  const bluePlots = createIndividualCommanderBasesState('blue');
  assert.equal(bluePlots[0].houseStyle, 'glass_modern');
  assert.equal(bluePlots[1].houseStyle, 'glass_modern');

  const legacySession = syncNearWalletSessionOwnership(
    createInitialNearGamepassSessionState(),
    '7xKpR8mQz3vN2wB5cF9hJ4kL6pQ8rS1tU2vW3xY4zA5B',
    true,
    'house-deed-0010',
    parseOptionalHouseArchitectureStyle('plaza_manor'),
  );
  const claimLegacyRes = claimEmptyBasePlotWithNearGamepass(legacySession, bluePlots, 'blue', 'blue', 1);
  assert.equal(claimLegacyRes.success, true);
  assert.equal(bluePlots[1].houseStyle, 'glass_modern');
  assert.equal(claimLegacyRes.updatedSession.houseStyle, 'glass_modern');

  const glassSession = syncNearWalletSessionOwnership(
    createInitialNearGamepassSessionState(),
    '9mQzA5B3xY4vW2tU1rS8pQ6kL4hJ9cF5wB2vN3mR8xKp7',
    true,
    'house-deed-0011',
    'glass_modern',
  );
  const claimGlassRes = claimEmptyBasePlotWithNearGamepass(
    glassSession,
    bluePlots,
    'blue',
    'blue',
    2,
  );
  assert.equal(claimGlassRes.success, true);
  assert.equal(bluePlots[2].houseStyle, 'glass_modern');
  assert.equal(claimGlassRes.updatedSession.houseStyle, 'glass_modern');

  // 4. Claimed plot portico steps (z = hqZ - sign * 0.55) trigger house door entry
  const claimedPlot = bluePlots[1];
  const doorTrigger = evaluateBasePlotProximityTriggers({
    actorX: claimedPlot.plotCenterX,
    actorZ: 74.0 - 0.55,
    worldMode: 'safezone',
    blueCommanderBases: bluePlots,
    redCommanderBases: createIndividualCommanderBasesState('red'),
  });
  assert.equal(doorTrigger.canTriggerEnterHouseDoor, true);
  assert.equal(doorTrigger.nearestHouseDoorPlotIndex, 1);
  assert.equal(doorTrigger.nearestHouseDoorTeam, 'blue');

  // 5. Visual sync shows/hides whole plot roots per mode (no per-style building swap remains)
  const { syncMilitaryBasePlotsVisuals } = await import('./cerriaShadersAndAssets');
  const mockGroup = new THREE.Group();
  const makePlotCtrl = () => ({
    plotRoot: new THREE.Group(),
    plazaFloorGroup: new THREE.Group(),
    bastionGroup: new THREE.Group(),
    skyTurret: { root: new THREE.Group(), isBuilt: false, hp: 100 },
    lv1Building: new THREE.Group(),
    lv2Building: new THREE.Group(),
    lv3Building: new THREE.Group(),
    rubbleGroup: new THREE.Group(),
    fenceLv1Group: new THREE.Group(),
    fenceLv2Group: new THREE.Group(),
    fenceLv3Group: new THREE.Group(),
    helipadBlueprintGroup: new THREE.Group(),
    helipadBuiltGroup: new THREE.Group(),
    parkingBlueprintGroup: new THREE.Group(),
    parkingBuiltGroup: new THREE.Group(),
    gardenGroups: { sakura_grove: new THREE.Group() },
    skinAccentMat: new THREE.MeshBasicMaterial(),
  });
  const ctrls = [makePlotCtrl(), makePlotCtrl(), makePlotCtrl(), makePlotCtrl()];
  (mockGroup as unknown as { __plotControllers: typeof ctrls }).__plotControllers = ctrls;

  syncMilitaryBasePlotsVisuals(mockGroup, bluePlots, 'blue', true);
  // WS20: In Safezone, all legacy on-map houses & walled plots (including Model Estate) are hidden
  assert.equal(ctrls[0].plotRoot.visible, false);
  assert.equal(ctrls[1].plotRoot.visible, false);
  assert.equal(ctrls[2].plotRoot.visible, false);
  // In Warzone mode, active commander base plots remain visible
  syncMilitaryBasePlotsVisuals(mockGroup, bluePlots, 'blue', false);
  assert.equal(ctrls[0].plotRoot.visible, true);
  assert.equal(ctrls[1].plotRoot.visible, true);
  assert.equal(ctrls[2].plotRoot.visible, true);
  // blue_3 unclaimed -> hidden
  assert.equal(ctrls[3].plotRoot.visible, false);
});

test('Warzone hostile Raider squad spawns on opposing team with mixed humanoid avatar genders outside Oasis Lake and base shields', () => {
  for (const playerTeam of ['blue', 'red'] as const) {
    const plan = buildWarzoneRaiderSpawnPlan(playerTeam);
    assert.ok(plan.length >= 6);
    const enemyTeam = playerTeam === 'blue' ? 'red' : 'blue';
    const genders = new Set(plan.map((p) => p.avatarGender));
    const weapons = new Set(plan.map((p) => p.weaponId));
    assert.ok(genders.has('male') && genders.has('female'), 'Should mix male & female humanoid GLB avatars');
    assert.ok(weapons.has('rifle') && weapons.has('pistol') && weapons.has('bazooka'), 'Should vary ranged weapons');

    for (const r of plan) {
      assert.equal(r.team, enemyTeam);
      assert.ok(r.ammo > 0 && r.maxHp >= 100);
      assert.ok(evaluateNwLakeSdf(r.x, r.z) >= 2.0, `Raider ${r.codename} too close to Oasis Lake (${r.x}, ${r.z})`);
      assert.ok(evaluateOuterEmbankmentSdf(r.x, r.z) < -2.0, `Raider ${r.codename} outside arena (${r.x}, ${r.z})`);
      const barrier = resolveEnemyPublicPadShieldBarrier2D(r.x, r.z, r.team, 0.7);
      assert.equal(barrier.blocked, false, `Raider ${r.codename} spawned inside enemy shield (${r.x}, ${r.z})`);
    }
  }

  const respawnFar = pickWarzoneRaiderRespawnCoord({
    playerX: -18,
    playerZ: -20,
    enemyTeam: 'red',
    seedIndex: 0,
    minDistFromPlayerM: 18,
  });
  assert.ok(Math.hypot(respawnFar.x - -18, respawnFar.z - -20) >= 18);
});

test('Island citizens roam the entire map with multi-district activities and valid A* pathfinding across every leg', () => {
  assert.equal(CITY_AMBIENT_NPC_PRESETS.length, 6);
  const presetIds = new Set(CITY_AMBIENT_NPC_PRESETS.map((p) => p.id));
  for (const requiredId of [
    'city_plaza_raka',
    'city_plaza_nadia',
    'citizen_mira',
    'citizen_bima',
    'citizen_tari',
    'citizen_kenji',
  ]) {
    assert.ok(presetIds.has(requiredId), `Missing district citizen preset ${requiredId}`);
  }
  const genders = new Set(CITY_AMBIENT_NPC_PRESETS.map((p) => p.gender));
  assert.ok(genders.has('male') && genders.has('female'));
  const tints = new Set(CITY_AMBIENT_NPC_PRESETS.map((p) => p.clothingTintHex));
  assert.equal(tints.size, CITY_AMBIENT_NPC_PRESETS.length, 'Every citizen should have a distinct tint');
  const raka = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'city_plaza_raka')!;
  const mira = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_mira')!;
  const bima = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_bima')!;
  assert.equal(raka.baseGlbVariant, 'player');
  assert.equal(raka.disableClothingTint, true);
  assert.equal(raka.idleOverrideClip, 'raka_idle.001');
  assert.equal(raka.walkOverrideClip, 'raka_walk.001');
  assert.equal(raka.runOverrideClip, 'raka_run.001');
  assert.equal(raka.sitOverrideClip, 'raka_sit.001');
  assert.ok(
    raka.equippedHairUrl && raka.equippedTorsoUrl && raka.equippedLegsUrl && raka.equippedFeetUrl,
    'Raka uses full 4-piece modular outfit GLBs',
  );
  assert.equal(mira.baseGlbVariant, 'player');
  assert.equal(mira.disableClothingTint, true);
  assert.equal(mira.idleOverrideClip, 'mira_idle.001');
  assert.equal(mira.walkOverrideClip, 'mira_walk.001');
  assert.equal(mira.runOverrideClip, 'mira_run.001');
  assert.equal(mira.sitOverrideClip, 'mira_sit.001');
  assert.ok(
    !mira.equippedHairUrl && !mira.equippedTorsoUrl && !mira.equippedLegsUrl && !mira.equippedFeetUrl,
    'Mira wears her baked outfit from mira.glb (no modular pieces)',
  );
  assert.equal(bima.disableClothingTint, true);
  assert.equal(bima.idleOverrideClip, 'bima_idle.001');
  assert.equal(bima.walkOverrideClip, 'bima_walk.001');
  assert.equal(bima.runOverrideClip, 'bima_run.001');
  assert.equal(bima.sitOverrideClip, 'bima_sit.001');
  assert.ok(
    bima.equippedHairUrl && bima.equippedTorsoUrl && bima.equippedLegsUrl && bima.equippedFeetUrl,
    'Bima uses full 4-piece modular outfit GLBs',
  );
  const nadia = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'city_plaza_nadia')!;
  const tari = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_tari')!;
  const kenji = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_kenji')!;
  assert.equal(nadia.idleOverrideClip, 'nadia_idle.001');
  assert.equal(nadia.walkOverrideClip, 'nadia_walk.001');
  assert.equal(nadia.runOverrideClip, 'nadia_run.001');
  assert.equal(nadia.sitOverrideClip, 'nadia_sit.001');
  assert.ok(
    nadia.waypoints.every((w) => w.moveMode === 'walk' && (w.speedMps ?? nadia.speedMps) <= 2.2),
    'Nadia walks calmly on the West side instead of running around',
  );
  assert.equal(
    nadia.waypoints.some((w) => w.activity === 'fishing'),
    false,
    'Nadia never fishes in her chic trousers and heels outfit',
  );
  assert.equal(tari.idleOverrideClip, 'tari_idle.001');
  assert.equal(tari.walkOverrideClip, 'tari_walk.001');
  assert.equal(tari.runOverrideClip, 'tari_run.001');
  assert.equal(tari.baseGlbVariant, 'player');
  assert.equal(tari.disableClothingTint, true);
  assert.equal(tari.equippedCostumeUrl, undefined);
  assert.equal(tari.sitOverrideClip, 'tari_sit.001');
  assert.equal(
    tari.waypoints.some((w) => w.activity === 'fishing'),
    false,
    'Tari never fishes in her formal boutique costume & heels',
  );
  assert.ok(
    tari.waypoints.some((w) => w.activity === 'sit_relax'),
    'Tari visits a sit_relax waypoint where her custom sit pose plays',
  );
  assert.equal(kenji.idleOverrideClip, 'kenji_idle.001');
  assert.equal(kenji.walkOverrideClip, 'kenji_walk.001');
  assert.equal(kenji.runOverrideClip, 'kenji_run.001');
  assert.equal(kenji.sitOverrideClip, 'kenji_sit.001');
  assert.ok(
    kenji.waypoints.every((w) => w.moveMode === 'walk' && (w.speedMps ?? kenji.speedMps) <= 2.2),
    'Kenji walks calmly between Tennis Club, Cafe, and NW Lake without running',
  );
  for (const preset of CITY_AMBIENT_NPC_PRESETS) {
    assert.notEqual(preset.activity, 'jog_exercise', `${preset.id} must not jog around`);
    assert.ok(preset.speedMps <= 2.2, `${preset.id} walking speed must stay <= 2.2 m/s`);
    for (const wp of preset.waypoints) {
      assert.notEqual(wp.moveMode, 'jog', `${preset.id} stop ${wp.label ?? ''} must walk only`);
      assert.ok(
        (wp.speedMps ?? preset.speedMps) <= 2.2,
        `${preset.id} leg speed must stay <= 2.2 m/s`,
      );
      assert.ok(
        wp.x >= -115 && wp.x <= 125 && wp.z >= -95 && wp.z <= 95,
        `${preset.id} must stay inside Cerria island bounds (got ${wp.x}, ${wp.z})`,
      );
    }
  }

  const staticStructures = buildStaticWorldStructuresList({
    blueBase: { hqX: 0, hqZ: 86, baseGroup: new THREE.Group() },
    redBase: { hqX: 0, hqZ: -86, baseGroup: new THREE.Group() },
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });

  const trees = DEFAULT_ARENA_MAP_LAYOUT.props
    .filter((p) => p.kind === 'tree_gold' || p.kind === 'tree_purple')
    .map((p) => ({
      id: p.id,
      propId: p.id,
      isPurple: p.kind === 'tree_purple',
      x: p.x,
      z: p.z,
      scale: p.scale,
      hp: 100,
      maxHp: 100,
      alive: true,
      hitFlashTimer: 0,
      jiggleTimer: 0,
      jiggleIntensity: 0,
      jiggleDirX: 0,
      jiggleDirZ: 0,
      mesh: new THREE.Group(),
    }));
  const activeMapProps = DEFAULT_ARENA_MAP_LAYOUT.props
    .filter((p) => p.kind !== 'tree_gold' && p.kind !== 'tree_purple')
    .map((p) => {
      const spec = getPropCollisionSpec(p.kind, p.scale);
      return {
        id: p.id,
        kind: p.kind,
        wrapper: new THREE.Group(),
        x: p.x,
        z: p.z,
        vx: 0,
        vz: 0,
        rotY: p.rotY,
        rotVelY: 0,
        scale: p.scale,
        category: spec.category,
        materialTag: spec.materialTag,
        radius: spec.radius,
        halfX: spec.halfX,
        halfZ: spec.halfZ,
        heightY: 2.0,
        mass: spec.mass,
        restitution: spec.restitution,
        destructible: spec.destructible,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        shootImpulse: spec.shootImpulse,
        canJiggleOnHit: spec.canJiggleOnHit,
        alive: true,
        jiggleTimer: 0,
        jiggleDirX: 0,
        jiggleDirZ: 0,
      };
    });

  const { footGrid } = buildArenaNavGrids({
    staticStructures,
    trees,
    activeMapProps,
  });

  for (const preset of CITY_AMBIENT_NPC_PRESETS) {
    assert.ok(preset.waypoints.length >= 4, `${preset.id} must have multi-stop district itinerary`);
    const minX = Math.min(...preset.waypoints.map((wp) => wp.x));
    const maxX = Math.max(...preset.waypoints.map((wp) => wp.x));
    const minZ = Math.min(...preset.waypoints.map((wp) => wp.z));
    const maxZ = Math.max(...preset.waypoints.map((wp) => wp.z));
    assert.ok(
      minX >= -115 && maxX <= 125 && minZ >= -95 && maxZ <= 95,
      `${preset.id} must stay within Cerria city bounds (x=[${minX},${maxX}], z=[${minZ},${maxZ}])`,
    );
    if (preset.id === 'citizen_mira' || preset.id === 'city_plaza_raka') {
      // The crossing post is the district's gate: each Beach Club citizen keeps one
      // stop at the East Harbor zebra's west landing (labelled CROSSING) so their
      // route legitimately uses the crosswalk — that gate stop is exempt here, and
      // the bound below constrains all their in-district Beach Club stops.
      const districtMinX = Math.min(
        ...preset.waypoints
          .filter((wp) => !(wp.label ?? '').includes('CROSSING'))
          .map((wp) => wp.x),
      );
      assert.ok(districtMinX >= 75, `${preset.id} Beach Club stops must stay on East Beach Club district (minX=${districtMinX})`);
    } else if (preset.id === 'citizen_bima' || preset.id === 'citizen_kenji') {
      assert.ok(
        maxX - minX >= 40 || maxZ - minZ >= 70,
        `${preset.id} citywide citizen must span North/South shopping & city districts (x=[${minX},${maxX}], z=[${minZ},${maxZ}])`,
      );
    }
    for (const wp of preset.waypoints) {
      const wpAct = wp.activity ?? preset.activity;
      const dur = wp.durationSec ?? preset.pauseSecAtWaypoint;
      if (wpAct === 'sit_relax') {
        assert.ok(dur >= 20, `${preset.id} sit stop "${wp.label ?? ''}" must linger >= 20s (got ${dur}s)`);
      } else if (wpAct === 'sightseeing') {
        assert.ok(dur >= 14, `${preset.id} sightseeing stop "${wp.label ?? ''}" must linger >= 14s (got ${dur}s)`);
      } else if (wpAct === 'fishing') {
        assert.ok(dur >= 20, `${preset.id} fishing stop "${wp.label ?? ''}" must linger >= 20s (got ${dur}s)`);
      } else {
        assert.ok(dur >= 10, `${preset.id} cafe stop "${wp.label ?? ''}" must linger >= 10s (got ${dur}s)`);
      }
    }

    for (const wp of preset.waypoints) {
      const distFashion = Math.hypot(wp.x - FASHION_BOUTIQUE_SHOP_TRIGGER.x, wp.z - FASHION_BOUTIQUE_SHOP_TRIGGER.z);
      assert.ok(
        distFashion > FASHION_BOUTIQUE_SHOP_TRIGGER.triggerRadius + 1.0,
        `${preset.id} overlaps Fashion Boutique trigger (${wp.x}, ${wp.z}) dist=${distFashion.toFixed(2)}`,
      );
      const distScooter = Math.hypot(wp.x - URBAN_SCOOTER_SHOP_TRIGGER.x, wp.z - URBAN_SCOOTER_SHOP_TRIGGER.z);
      assert.ok(
        distScooter > URBAN_SCOOTER_SHOP_TRIGGER.triggerRadius + 1.0,
        `${preset.id} overlaps Scooter Showroom trigger (${wp.x}, ${wp.z}) dist=${distScooter.toFixed(2)}`,
      );

      assert.ok(evaluateOuterEmbankmentSdf(wp.x, wp.z) < -1.0, `${preset.id} outside playable embankment (${wp.x}, ${wp.z})`);
      assert.ok(evaluateNwLakeSdf(wp.x, wp.z) >= 0.85, `${preset.id} inside NW Lake slope (${wp.x}, ${wp.z}) sdf=${evaluateNwLakeSdf(wp.x, wp.z).toFixed(2)}`);
      assert.ok(evaluateSeHarborSdf(wp.x, wp.z).waterSdf >= 0.5, `${preset.id} inside East Ocean (${wp.x}, ${wp.z})`);
      assert.equal(isInsideSouthPlazaGlasshouseFootprint(wp.x, wp.z), false, `${preset.id} inside Glasshouse footprint (${wp.x}, ${wp.z})`);
      assert.ok(evaluateRoadNetworkSdf(wp.x, wp.z) > 0.25, `${preset.id} on Tram/Asphalt road (${wp.x}, ${wp.z}) sdf=${evaluateRoadNetworkSdf(wp.x, wp.z).toFixed(2)}`);

      const wpActivity = wp.activity ?? preset.activity;
      if (wpActivity !== 'sit_relax') {
        for (const st of staticStructures) {
          if (pointInObb2D(wp.x, wp.z, st.x, st.z, st.halfX + 0.35, st.halfZ + 0.35, st.rotY)) {
            assert.fail(`${preset.id} waypoint (${wp.x}, ${wp.z}) overlaps static structure ${st.id}`);
          }
        }
      }
    }

    // Verify A* pathfinding solves cleanly between EVERY consecutive stop in multi-stop itineraries
    if (preset.waypoints.length >= 2) {
      for (let i = 0; i < preset.waypoints.length; i++) {
        const a = preset.waypoints[i];
        const b = preset.waypoints[(i + 1) % preset.waypoints.length];
        const pathRes = findPathAStar(footGrid, a.x, a.z, b.x, b.z, {
          allowDiagonal: true,
          maxIterations: 9000,
        });
        assert.equal(
          pathRes.reachedGoal,
          true,
          `${preset.id} A* path failed from (${a.x},${a.z}) -> (${b.x},${b.z}) (expanded=${pathRes.expandedCount})`,
        );
        assert.ok(pathRes.waypoints.length >= 2, `${preset.id} leg ${i} expected multi-node A* route`);
        for (const node of pathRes.waypoints) {
          assert.ok(
            evaluateNwLakeSdf(node.x, node.z) >= 0.1,
            `${preset.id} A* node (${node.x.toFixed(1)}, ${node.z.toFixed(1)}) enters NW Lake`,
          );
          assert.ok(
            evaluateSeHarborSdf(node.x, node.z).waterSdf >= 0.1,
            `${preset.id} A* node (${node.x.toFixed(1)}, ${node.z.toFixed(1)}) enters East Ocean`,
          );
          assert.equal(
            isInsideSouthPlazaGlasshouseFootprint(node.x, node.z),
            false,
            `${preset.id} A* node (${node.x.toFixed(1)}, ${node.z.toFixed(1)}) enters Glasshouse`,
          );
        }
      }
    }
  }

  // Verify A* schedule stepping with obstacle navigation, tram yielding, and sitting transition
  const walker = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'citizen_bima')!;
  const oasisStopIdx = 1;
  assert.ok(walker.waypoints.length >= 2, 'Expected Bima citywide loop to have >= 2 stops');
  const startStopIdx = 0;
  const stepAStar = stepCityAmbientNpcSchedule({
    preset: walker,
    x: walker.waypoints[startStopIdx].x,
    z: walker.waypoints[startStopIdx].z,
    yaw: 0,
    waypointIdx: oasisStopIdx,
    pauseTimer: 0,
    elapsedSec: 1.0,
    dt: 0.25,
    navGrid: footGrid,
  });
  assert.equal(stepAStar.isMoving, true);
  assert.ok(stepAStar.navPath.length >= 2);
  assert.ok(stepAStar.speedMps > 0);
  assert.ok(Number.isFinite(stepAStar.x) && Number.isFinite(stepAStar.z) && Number.isFinite(stepAStar.yaw));

  const yieldStep = stepCityAmbientNpcSchedule({
    preset: walker,
    x: walker.waypoints[startStopIdx].x,
    z: walker.waypoints[startStopIdx].z,
    yaw: 0,
    waypointIdx: oasisStopIdx,
    pauseTimer: 0,
    elapsedSec: 1.5,
    dt: 0.25,
    navGrid: footGrid,
    navPath: stepAStar.navPath,
    yieldForHazard: true,
  });
  assert.equal(yieldStep.isMoving, false);
  assert.equal(yieldStep.speedMps, 0);
  assert.equal(yieldStep.x, walker.waypoints[startStopIdx].x);

  const sitStep = stepCityAmbientNpcSchedule({
    preset: {
      id: 'test_sitter',
      displayName: 'Test',
      activityLabel: 'BENCH',
      gender: 'male',
      teamTint: 'blue',
      activity: 'sit_relax',
      speedMps: 0,
      pauseSecAtWaypoint: 0,
      waypoints: [{ x: 2.0, z: -29.5, yaw: -Math.PI / 2, activity: 'sit_relax', label: 'BENCH' }],
    },
    x: 2.0,
    z: -29.5,
    yaw: 0,
    waypointIdx: 0,
    pauseTimer: 0,
    elapsedSec: 2.0,
    dt: 0.016,
  });
  assert.equal(sitStep.isSitting, true);
  assert.equal(sitStep.isMoving, false);

  // Verify Cafe order -> walk -> seated drink-holding transition on Tari's West-side itinerary
  const cafeBuyStopIdx = tari.waypoints.findIndex((w) => w.holdingCafeItemId === 'iced_latte');
  assert.ok(cafeBuyStopIdx >= 0, 'Tari itinerary should include buying an Iced Latte at Cafe');
  const afterBuyStep = stepCityAmbientNpcSchedule({
    preset: tari,
    x: tari.waypoints[cafeBuyStopIdx].x,
    z: tari.waypoints[cafeBuyStopIdx].z,
    yaw: 0,
    waypointIdx: cafeBuyStopIdx,
    pauseTimer: 0,
    elapsedSec: 3.0,
    dt: 0.1,
  });
  assert.equal(afterBuyStep.activeHoldingCafeItemId, 'iced_latte');
  assert.equal(afterBuyStep.isMoving, false);

  const carryWalkStep = stepCityAmbientNpcSchedule({
    preset: tari,
    x: tari.waypoints[cafeBuyStopIdx].x,
    z: tari.waypoints[cafeBuyStopIdx].z,
    yaw: 0,
    waypointIdx: cafeBuyStopIdx + 1,
    pauseTimer: 0,
    elapsedSec: 9.0,
    dt: 0.1,
    navGrid: footGrid,
  });
  assert.equal(carryWalkStep.isMoving, true);
  assert.equal(
    carryWalkStep.activeHoldingCafeItemId,
    'iced_latte',
    'Tari carries her Iced Latte from Cafe to her bench seat',
  );

  const noItemStopIdx = tari.waypoints.findIndex((wp, idx) => idx > cafeBuyStopIdx && !wp.holdingCafeItemId);
  assert.ok(noItemStopIdx > cafeBuyStopIdx, 'Expected a West Plaza walk stop where Tari puts finished food/cup away');
  const prevStop = tari.waypoints[noItemStopIdx - 1];
  const afterStandWalkStep = stepCityAmbientNpcSchedule({
    preset: tari,
    x: prevStop.x,
    z: prevStop.z,
    yaw: 0,
    waypointIdx: noItemStopIdx,
    pauseTimer: 0,
    elapsedSec: 25.0,
    dt: 0.1,
    navGrid: footGrid,
  });
  assert.equal(afterStandWalkStep.isMoving, true);
  assert.equal(
    afterStandWalkStep.activeHoldingCafeItemId,
    null,
    'Tari puts finished cup/snack away when strolling empty-handed around West Plaza',
  );

  // Verify Glasshouse Cafe interior Mira walks smoothly (never stays static or snaps 1.8m early)
  assert.ok(CAFE_MIRA_INTERIOR_PRESET.speedMps > 0, 'Interior Mira walks naturally between cafe spots');
  assert.ok(CAFE_MIRA_INTERIOR_PRESET.waypoints.length >= 4);
  const interiorChairIdx = CAFE_MIRA_INTERIOR_PRESET.waypoints.findIndex((w) => w.activity === 'sit_relax');
  assert.ok(interiorChairIdx > 0, 'Interior Mira includes bistro sitting stops');
  const approachingChair = stepCityAmbientNpcSchedule({
    preset: CAFE_MIRA_INTERIOR_PRESET,
    x: CAFE_MIRA_INTERIOR_PRESET.waypoints[interiorChairIdx].x + 1.2,
    z: CAFE_MIRA_INTERIOR_PRESET.waypoints[interiorChairIdx].z,
    yaw: Math.PI,
    waypointIdx: interiorChairIdx,
    pauseTimer: 0,
    elapsedSec: 4.0,
    dt: 0.1,
  });
  assert.equal(
    approachingChair.isMoving,
    true,
    'Interior Mira keeps walking calmly toward her cafe chair instead of snapping from 1.2m away',
  );
  assert.equal(approachingChair.isSitting, false);
});

test('Unified bottom dock arbitrates nearby merchants, ambient NPCs, players, hysteresis, and benches', () => {
  // 1. Approaching ambient NPC Nadia surfaces Nadia in the bottom dock
  const r1 = resolveUnifiedBottomDockProximity({
    candidates: [
      {
        id: 'city_plaza_nadia',
        name: 'Nadia',
        distance: 2.1,
        isNpc: true,
        isMerchant: false,
        gender: 'female',
        team: 'red',
        status: 'PLAZA STROLL',
      },
      {
        id: 'npc_hana',
        name: 'HANA',
        distance: 6.4,
        isNpc: true,
        isMerchant: true,
        merchantLocation: 'lobby_cafe',
        gender: 'female',
        team: 'blue',
        status: 'Real Estate & Exchange Merchant',
      },
    ],
    previousEntityId: null,
    nearestSeatDistance: null,
  });
  assert.equal(r1.winner, 'entity');
  if (r1.winner === 'entity') {
    assert.equal(r1.entity.name, 'Nadia');
  }

  // 2. Hysteresis keeps previous target active up to exitRadiusMeters (4.45m)
  const r2 = resolveUnifiedBottomDockProximity({
    candidates: [
      {
        id: 'city_plaza_nadia',
        name: 'Nadia',
        distance: 4.15,
        isNpc: true,
        isMerchant: false,
        team: 'red',
        status: 'PLAZA STROLL',
      },
    ],
    previousEntityId: 'city_plaza_nadia',
    nearestSeatDistance: null,
  });
  assert.equal(r2.winner, 'entity');

  // 3. Bench wins when player is clearly closer to the bench than to any NPC/player
  const r3 = resolveUnifiedBottomDockProximity({
    candidates: [
      {
        id: 'peer_1',
        name: 'AlexRunner',
        distance: 3.4,
        isNpc: false,
        isMerchant: false,
        team: 'blue',
        status: 'Online in City',
      },
    ],
    previousEntityId: null,
    nearestSeatDistance: 1.1,
  });
  assert.equal(r3.winner, 'sit');

  // 4. Merchant wins when player walks up right beside Hana even if a bench is also nearby
  const r4 = resolveUnifiedBottomDockProximity({
    candidates: [
      {
        id: 'npc_hana',
        name: 'HANA',
        distance: 1.4,
        isNpc: true,
        isMerchant: true,
        merchantLocation: 'lobby_cafe',
        team: 'blue',
        status: 'Official Merchant',
      },
    ],
    previousEntityId: null,
    nearestSeatDistance: 2.2,
  });
  assert.equal(r4.winner, 'entity');
  if (r4.winner === 'entity') {
    assert.equal(r4.entity.id, 'npc_hana');
  }
});

test('Weighted pedestrian A* & smoothNavWaypoints follow painted crosswalks and sidewalks without getting stuck at bench colliders', () => {
  const dummyGroup = new THREE.Group();
  const staticStructures = buildStaticWorldStructuresList({
    blueBase: { baseGroup: dummyGroup, hqX: 0, hqZ: 81.7 },
    redBase: { baseGroup: dummyGroup, hqX: 0, hqZ: -81.7 },
    blueCommanderBases: createIndividualCommanderBasesState('blue'),
    redCommanderBases: createIndividualCommanderBasesState('red'),
    isSafezoneMode: true,
  });
  const trees = DEFAULT_ARENA_MAP_LAYOUT.props
    .filter((p) => p.kind.startsWith('tree_'))
    .map((p) => ({
      x: p.x,
      z: p.z,
      scale: p.scale,
      alive: true,
    }));
  const activeMapProps = DEFAULT_ARENA_MAP_LAYOUT.props
    .filter((p) => !p.kind.startsWith('tree_'))
    .map((p) => {
      const colSpec = getPropCollisionSpec(p.kind, p.scale);
      return {
        kind: p.kind,
        x: p.x,
        z: p.z,
        rotY: p.rotY,
        scale: p.scale,
        alive: true,
        category: colSpec.category,
        radius: colSpec.radius,
        halfX: colSpec.halfX,
        halfZ: colSpec.halfZ,
      };
    });

  const { pedestrianGrid } = buildArenaNavGrids({
    staticStructures,
    trees,
    activeMapProps,
  });
  assert.ok(pedestrianGrid.cellCosts);
  assert.equal(pedestrianGrid.minCellCost, 0.55);

  // Check crosswalk vs asphalt road vs grass cost invariant (cellCosts uses Float32Array)
  // Plaza crosswalk sits beside the Halte North & South ramps at (-68.05, ±8.60)
  const crosswalkIdx =
    Math.floor((-8.6 - pedestrianGrid.minZ) / pedestrianGrid.cellSize) * pedestrianGrid.cols +
    Math.floor((-68.0 - pedestrianGrid.minX) / pedestrianGrid.cellSize);
  const jaywalkIdx =
    Math.floor((22 - pedestrianGrid.minZ) / pedestrianGrid.cellSize) * pedestrianGrid.cols +
    Math.floor((-68.0 - pedestrianGrid.minX) / pedestrianGrid.cellSize);
  assert.ok(Math.abs(pedestrianGrid.cellCosts[crosswalkIdx] - 0.55) < 1e-6);
  assert.ok(Math.abs(pedestrianGrid.cellCosts[jaywalkIdx] - 48.0) < 1e-6);

  // Check smoothed weighted A* walks straight across the relocated North Plaza Zebra Crosswalk (-68.05, -8.60)
  const rawCross = findPathAStar(pedestrianGrid, -75.25, -8.0, -46.6, -2.0, {
    allowDiagonal: true,
    maxIterations: 22500,
    smoothPath: false,
  });
  assert.equal(rawCross.reachedGoal, true);
  assert.ok(
    rawCross.waypoints.some((w) => Math.abs(w.x + 68.05) <= 5.5 && Math.abs(w.z + 8.6) <= 2.6),
    'Raw Plaza-to-Oasis route must traverse the relocated (-68.05, -8.60) Zebra Crosswalk',
  );
  const smoothedCross = findPathAStar(pedestrianGrid, -75.25, -8.0, -46.6, -2.0, {
    allowDiagonal: true,
    maxIterations: 22500,
    smoothPath: true,
  });
  assert.equal(smoothedCross.reachedGoal, true);
  assert.ok(smoothedCross.waypoints.length >= 2 && smoothedCross.waypoints.length < 18);
  // First straight leg from (-75.25, -8.0) -> smoothedCross.waypoints[0] must cross x = -68.05 on Zebra stripes
  const p0x = -75.25;
  const p0z = -8.0;
  const p1 = smoothedCross.waypoints[0];
  const tCross = (-68.05 - p0x) / Math.max(1e-4, p1.x - p0x);
  const crossZ = p0z + tCross * (p1.z - p0z);
  assert.equal(
    isPointOnZebraCrosswalk(-68.05, crossZ),
    true,
    `Smoothed Plaza-to-Oasis route must cross on relocated North Zebra at (-68.05, ${crossZ.toFixed(2)})`,
  );

  // Full 600s multi-citizen simulation verifying 0 stuck replans and law-abiding traffic flow
  const dt = 0.05;
  const steps = 12000;
  for (const preset of CITY_AMBIENT_NPC_PRESETS) {
    let x = preset.waypoints[0].x;
    let z = preset.waypoints[0].z;
    let yaw = preset.waypoints[0].yaw ?? 0;
    let wpIdx = 1 % preset.waypoints.length;
    let pauseTimer = 0.5;
    let navPath: Array<{ x: number; z: number }> = [];
    let navWpIdx = 0;
    let goalKey = '';
    let stuckTimer = 0;
    let lastPX = x;
    let lastPZ = z;
    let movingSteps = 0;
    let nonCrosswalkRoadSteps = 0;
    let crosswalkSteps = 0;
    let stuckReplanCount = 0;
    const visited = new Set<number>([0]);

    for (let s = 0; s < steps; s++) {
      const prevWpIdx = wpIdx;
      const prevGoalKey = goalKey;
      const prevStuckTimer = stuckTimer;
      let replanned = false;
      const res = stepCityAmbientNpcSchedule({
        preset,
        x,
        z,
        yaw,
        waypointIdx: wpIdx,
        pauseTimer,
        elapsedSec: s * dt,
        dt,
        navGrid: pedestrianGrid,
        navPath,
        navWaypointIndex: navWpIdx,
        navPathGoalKey: goalKey,
        stuckTimer,
        lastProgressX: lastPX,
        lastProgressZ: lastPZ,
        canReplan: true,
        onReplan: () => {
          replanned = true;
        },
      });
      if (replanned && prevGoalKey === res.navPathGoalKey && prevStuckTimer > 1.0) {
        stuckReplanCount++;
      }
      x = res.x;
      z = res.z;
      yaw = res.yaw;
      wpIdx = res.waypointIdx;
      pauseTimer = res.pauseTimer;
      navPath = res.navPath;
      navWpIdx = res.navWaypointIndex;
      goalKey = res.navPathGoalKey;
      stuckTimer = res.stuckTimer;
      lastPX = res.lastProgressX;
      lastPZ = res.lastProgressZ;
      if (res.waypointIdx !== prevWpIdx) {
        visited.add((res.waypointIdx - 1 + preset.waypoints.length) % preset.waypoints.length);
      }
      if (res.isMoving) {
        movingSteps++;
        const roadSdf = evaluateRoadNetworkSdf(x, z);
        const onZebra =
          isPointOnZebraCrosswalk(x, z) ||
          isPointOnGrandCasinoCrosswalk(x, z) ||
          isPointOnPedestrianCrosswalkCorridor(x, z);
        if (onZebra) {
          crosswalkSteps++;
        } else if (roadSdf <= -0.1) {
          nonCrosswalkRoadSteps++;
        }
      }
    }

    const nonCrosswalkPct = movingSteps > 0 ? (nonCrosswalkRoadSteps * 100) / movingSteps : 0;
    assert.equal(stuckReplanCount, 0, `${preset.id} must have zero stuck replans`);
    if (preset.speedMps <= 0.01 || preset.waypoints.length <= 1) {
      assert.equal(movingSteps, 0, `${preset.id} is stationary and must not walk`);
      assert.equal(x, preset.waypoints[0].x, `${preset.id} remains at stationary anchor x`);
      assert.equal(z, preset.waypoints[0].z, `${preset.id} remains at stationary anchor z`);
    } else {
      assert.equal(
        visited.size,
        preset.waypoints.length,
        `${preset.id} must complete all itinerary stops (visited ${visited.size}/${preset.waypoints.length})`,
      );
      if (preset.id !== 'citizen_mira') {
        assert.ok(crosswalkSteps > 200, `${preset.id} must use Zebra Crosswalks (${crosswalkSteps})`);
      }
      assert.ok(
        nonCrosswalkPct < 0.5,
        `${preset.id} non-crosswalk asphalt ratio must stay <0.5% (got ${nonCrosswalkPct.toFixed(2)}%)`,
      );
    }
  }
});

test('computeNpcDialoguePortraitPose frames roaming citizens like Hana (right-side screen portrait, eye-level waist-up, facing camera)', () => {
  const aspect = 16 / 9;
  const cam = new THREE.PerspectiveCamera(CERRIA_CONSTANTS.camera.fov, aspect, 0.1, 500);

  // 1. Exact parity with Hana (+X facing)
  const hanaLike = computeNpcDialoguePortraitPose({
    npcX: -92.0,
    npcY: 0.4,
    npcZ: -3.5,
    frontDirX: 1,
    frontDirZ: 0,
    aspect,
  });
  assert.ok(Math.abs(hanaLike.cameraPos.x - (-92.0 + 2.42)) < 1e-6);
  assert.ok(Math.abs(hanaLike.cameraPos.y - 3.14) < 1e-6);
  assert.ok(Math.abs(hanaLike.lookAtPos.y - 3.10) < 1e-6);

  // 2. Arbitrary horizontal directions keep NPC centered on the right half (ndc.x ~ +0.44)
  for (const [fx, fz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, -1],
  ]) {
    const pose = computeNpcDialoguePortraitPose({
      npcX: 12.5,
      npcY: 0.8,
      npcZ: -24.0,
      frontDirX: fx,
      frontDirZ: fz,
      aspect,
    });
    const dist = Math.hypot(
      pose.cameraPos.x - pose.lookAtPos.x,
      pose.cameraPos.z - pose.lookAtPos.z,
    );
    assert.ok(Math.abs(dist - 2.42) < 1e-5, `Expected 2.42m optical distance, got ${dist}`);

    cam.fov = pose.fovDeg;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    cam.position.set(pose.cameraPos.x, pose.cameraPos.y, pose.cameraPos.z);
    cam.lookAt(pose.lookAtPos.x, pose.lookAtPos.y, pose.lookAtPos.z);
    cam.updateMatrixWorld();

    const projectedNpc = new THREE.Vector3(12.5, 0.8 + 2.7, -24.0).project(cam);
    assert.ok(
      projectedNpc.x > 0.35 && projectedNpc.x < 0.52,
      `Expected right-half NDC framing (~+0.44), got ${projectedNpc.x}`,
    );

    // Avatar +Z rotated by faceCamYaw must point directly toward cameraPos
    const npcFwdX = Math.sin(pose.faceCamYaw);
    const npcFwdZ = Math.cos(pose.faceCamYaw);
    const toCamX = pose.cameraPos.x - 12.5;
    const toCamZ = pose.cameraPos.z - -24.0;
    const toCamLen = Math.hypot(toCamX, toCamZ);
    const dot = (npcFwdX * toCamX + npcFwdZ * toCamZ) / toCamLen;
    assert.ok(dot > 0.9999, `NPC facing yaw should look straight at camera, dot=${dot}`);
  }

  // 3. Sitting citizen lowers camera framing smoothly while preserving sitLiftY
  const seated = computeNpcDialoguePortraitPose({
    npcX: -78.98,
    npcY: 0.5,
    npcZ: -17.65,
    frontDirX: -1,
    frontDirZ: 0,
    aspect,
    isSitting: true,
    sitLiftY: 0.02,
  });
  assert.ok(Math.abs(seated.lookAtPos.y - (0.5 + 2.70 - 0.38)) < 1e-5);

  // 4. Scaled indoor citizen portrait (e.g. Mira at 0.55x scale inside Glasshouse Cafe) scales offsets proportionately
  const scaledCafe = computeNpcDialoguePortraitPose({
    npcX: -3.15,
    npcY: 215.0,
    npcZ: 0.55,
    frontDirX: 0.8,
    frontDirZ: 0.6,
    aspect,
    npcScale: 0.55,
  });
  assert.ok(Math.abs(scaledCafe.lookAtPos.y - (215.0 + 2.70 * 0.55)) < 1e-5);
  assert.ok(Math.abs(scaledCafe.cameraPos.y - (215.0 + 2.74 * 0.55)) < 1e-5);
  const scaledDist = Math.hypot(scaledCafe.cameraPos.x - -3.15, scaledCafe.cameraPos.z - 0.55);
  assert.ok(scaledDist < 2.0 && scaledDist > 1.2, `Expected 0.55x scaled portrait dist ~1.45m, got ${scaledDist}`);
});

test('Mapped Traffic Signal Poles & Road Signage clear roadways, crosswalks, stairs, and pedestrian walkways cleanly', () => {
  assert.equal(CITY_TRAFFIC_SIGNAL_POLE_SPECS.length, 6);
  // Upper bound raised 24 -> 47 on 29 Nov 2026 for the City Planner traffic-law
  // signage expansion: +27 signs (8 one-way ring, 8 do-not-enter at avenue/harbor
  // approaches, 5 pedestrian-crosswalk on the avenue zebra row, 6 speed-limit-30
  // mid-avenue), each still machine-checked below for curb-strip placement,
  // >= 6.0m sign spacing, and signal-pole clearance.
  assert.ok(
    CITY_TRAFFIC_SIGN_SPECS.length >= 14 && CITY_TRAFFIC_SIGN_SPECS.length <= 47,
    `Expected curated clutter-free signage count in [14..47], got ${CITY_TRAFFIC_SIGN_SPECS.length}`,
  );
  assert.equal(
    CITY_TRAFFIC_SIGN_SPECS.some((s) => s.kind === 'no_parking'),
    false,
    'No-parking clutter should be removed when traffic cars are absent',
  );
  assert.equal(
    CITY_TRAFFIC_SIGN_SPECS.some((s) => s.kind === 'one_way'),
    false,
    'Upright one_way signs should be removed since road one-way markings already exist',
  );
  assert.equal(
    CITY_TRAFFIC_SIGN_SPECS.filter((s) => s.kind === 'halte_stop').length,
    4,
    'Expected exactly 1 halte_stop sign per Halte station',
  );

  for (const pole of CITY_TRAFFIC_SIGNAL_POLE_SPECS) {
    assert.ok(
      evaluateRoadNetworkSdf(pole.x, pole.z) > 0.15,
      `Signal pole ${pole.id} at (${pole.x}, ${pole.z}) must stand off asphalt`,
    );
    assert.equal(
      isPointOnZebraCrosswalk(pole.x, pole.z),
      false,
      `Signal pole ${pole.id} at (${pole.x}, ${pole.z}) must not block zebra crosswalk`,
    );
    // Poles on the Halte side cantilevering over the tram track must clear the 5.59m pantograph envelope
    if (Math.abs(pole.x) < 62.2) {
      assert.ok(
        pole.boomHeightY >= 6.4,
        `Inner tram signal ${pole.id} boomHeightY (${pole.boomHeightY}) must clear tram pantograph`,
      );
    }
  }

  for (let i = 0; i < CITY_TRAFFIC_SIGN_SPECS.length; i++) {
    const sign = CITY_TRAFFIC_SIGN_SPECS[i];
    const roadSdf = evaluateRoadNetworkSdf(sign.x, sign.z);
    assert.ok(
      roadSdf >= 0.35,
      `Traffic sign ${sign.id} at (${sign.x}, ${sign.z}) must clear asphalt curb >= 0.35m (got ${roadSdf.toFixed(2)})`,
    );
    assert.equal(
      isPointOnZebraCrosswalk(sign.x, sign.z) || isPointOnGrandCasinoCrosswalk(sign.x, sign.z),
      false,
      `Traffic sign ${sign.id} at (${sign.x}, ${sign.z}) must not block any zebra crosswalk`,
    );
    // Zero signs blocking Central Plaza lower staircase landing & crosswalk entrance
    const blocksPlazaStairLanding =
      sign.x >= -78.83 && sign.x <= -73.85 && Math.abs(sign.z) < 12.5;
    assert.equal(
      blocksPlazaStairLanding,
      false,
      `Traffic sign ${sign.id} must not obstruct Central Plaza stair landing`,
    );
    const onPlazaSidewalk = sign.x >= -78.83 && sign.x <= -73.85 && Math.abs(sign.z) <= 38.2;
    if (sign.kind === 'street_wayfinding') {
      // Twin-blade directional wayfinding posts stand cleanly on the inner sidewalk edge
      if (onPlazaSidewalk) {
        assert.ok(
          sign.x >= -78.30 && sign.x <= -77.45,
          `Plaza wayfinding sign ${sign.id} (${sign.x}, ${sign.z}) must sit along inner Plaza sidewalk edge`,
        );
      } else {
        const outerSw = evaluateOuterTramSidewalkSdf(sign.x, sign.z);
        assert.ok(
          outerSw >= -0.75 && outerSw <= -0.25,
          `Wayfinding sign ${sign.id} (${sign.x}, ${sign.z}) must sit on inner sidewalk edge (outerSw=${outerSw.toFixed(2)}m)`,
        );
      }
      // Twin-blade wayfinding posts must run parallel to their sidewalk edge so blades never protrude across pedestrians
      if (Math.abs(sign.x) > 70.0) {
        assert.ok(
          Math.abs(Math.cos(sign.rotY)) < 0.05,
          `N-S wayfinding sign ${sign.id} blade must align along Z curb (rotY=${sign.rotY})`,
        );
      } else {
        assert.ok(
          Math.abs(Math.sin(sign.rotY)) < 0.05,
          `E-W wayfinding sign ${sign.id} blade must align along X curb (rotY=${sign.rotY})`,
        );
      }
    } else if (
      onPlazaSidewalk ||
      isPointOnOuterTramSidewalk(sign.x, sign.z) ||
      isPointOnInnerTramSidewalk(sign.x, sign.z)
    ) {
      // Regulatory sidewalk signs stay inside the outer curb/furnishing strip (<= 0.65m off asphalt)
      assert.ok(
        roadSdf <= 0.65,
        `Sidewalk sign ${sign.id} (${sign.x}, ${sign.z}) must sit on curb strip <= 0.65m off road (got ${roadSdf.toFixed(2)}m)`,
      );
    }
    for (const pole of CITY_TRAFFIC_SIGNAL_POLE_SPECS) {
      const dPole = Math.hypot(sign.x - pole.x, sign.z - pole.z);
      assert.ok(
        dPole >= 3.5,
        `Traffic sign ${sign.id} too close (${dPole.toFixed(2)}m) to signal pole ${pole.id}`,
      );
    }
    for (let j = i + 1; j < CITY_TRAFFIC_SIGN_SPECS.length; j++) {
      const other = CITY_TRAFFIC_SIGN_SPECS[j];
      const dSign = Math.hypot(sign.x - other.x, sign.z - other.z);
      assert.ok(
        dSign >= 6.0,
        `Traffic signs ${sign.id} & ${other.id} too close (${dSign.toFixed(2)}m < 6.0m)`,
      );
    }
  }
});

test('Active Plaza & East Harbor Traffic Signal Cycles + Stop Bars + Pedestrian Safety Interlock', () => {
  const sample0 = evaluateCityTramConsistState(0);
  const clearTramState = sample0; // Car 1 far away on North straight or test-selected distance

  // 1. Pedestrian demand triggers Green -> Amber -> Red after minGreenSec
  let sig = createInitialPlazaTrafficSignalState();
  for (let i = 0; i < 30; i++) {
    sig = stepPlazaTrafficSignalState(sig, 0.2, {
      hasWaitingPedestrian: true,
      hasPedestrianInsideCrosswalk: false,
      tramState: clearTramState,
    });
  }
  assert.equal(sig.phase, 'tram_amber');
  for (let i = 0; i < 10; i++) {
    sig = stepPlazaTrafficSignalState(sig, 0.2, {
      hasWaitingPedestrian: true,
      hasPedestrianInsideCrosswalk: false,
      tramState: clearTramState,
    });
  }
  assert.equal(sig.phase, 'tram_red');
  assert.equal(sig.redLightStopCount, 1);

  // 2. Walk light is LOCKED OFF if tram is physically occupying North Plaza Crosswalk (-11.4 .. -5.8)
  let northOccDist = 0;
  for (let d = 0; d < sample0.totalTrackLength; d += 1.0) {
    const st = evaluateCityTramConsistState(d);
    if (Math.abs(st.car1.x - -65.0) < 1.0 && Math.abs(st.car1.z - -8.6) < 1.2) {
      northOccDist = d;
      break;
    }
  }
  const occupyingNorthState = evaluateCityTramConsistState(northOccDist);
  const interlocked = evaluatePlazaCrosswalkWalkStates(sig, occupyingNorthState);
  assert.equal(interlocked.tramInNorthCrosswalk, true);
  assert.equal(interlocked.northWalkAllowed, false);

  // When tram is held safely behind North Stop Bar (departing Halte z = +4.6 -> nose <= -5.4), North Walk is allowed
  const halteDist = findCityTramLeadDistanceNearHalte();
  const halteState = evaluateCityTramConsistState(halteDist);
  const clearWalk = evaluatePlazaCrosswalkWalkStates(sig, halteState);
  assert.equal(clearWalk.tramInNorthCrosswalk, false);
  assert.equal(clearWalk.northWalkAllowed, true);

  // 3. Departing Halte under tram_red stops the tram smoothly behind northStopBarZ (-5.40) without entering z = -8.60
  let curDist = halteDist;
  let curSpeed: number = CITY_TRAM_SPEC.cruiseSpeed;
  for (let step = 0; step < 30; step++) {
    const st = evaluateCityTramConsistState(curDist);
    const res = stepCityTramTrafficSpeedAndDistance({
      distanceMeters: curDist,
      currentSpeedMps: curSpeed,
      dt: 0.1,
      tramState: st,
      signalState: sig,
      holdAtSafezoneHalte: false,
      pedestrians: [],
    });
    curDist = res.distanceMeters;
    curSpeed = res.speedMps;
  }
  const stoppedNorthSt = evaluateCityTramConsistState(curDist);
  const stoppedNoseZ = stoppedNorthSt.car1.z + stoppedNorthSt.car1.forwardZ * (CITY_TRAM_SPEC.carLength * 0.5);
  assert.ok(curSpeed < 0.25, `Expected tram halted at North Stop Bar, got speed=${curSpeed}`);
  assert.ok(
    stoppedNoseZ >= PLAZA_TRAFFIC_SIGNAL_SPEC.northStopBarZ - 0.7 && stoppedNoseZ <= PLAZA_TRAFFIC_SIGNAL_SPEC.northStopBarZ + 1.0,
    `Expected tram nose stopped behind North Stop Bar (-5.40), got noseZ=${stoppedNoseZ}`,
  );

  // 4. East Harbor southbound tram stops behind eastStopBarZ (-3.20) when eastSignalState is tram_red
  let eastApproachDist = 0;
  for (let d = 0; d < sample0.totalTrackLength; d += 0.5) {
    const st = evaluateCityTramConsistState(d);
    if (Math.abs(st.car1.x - 65.0) < 1.0 && st.car1.forwardZ > 0.8 && st.car1.z >= -16.5 && st.car1.z <= -15.0) {
      eastApproachDist = d;
      break;
    }
  }
  let eDist = eastApproachDist;
  let eSpeed: number = CITY_TRAM_SPEC.cruiseSpeed;
  const eastRed = createInitialPlazaTrafficSignalState('tram_red', 1.0);
  for (let step = 0; step < 35; step++) {
    const st = evaluateCityTramConsistState(eDist);
    const res = stepCityTramTrafficSpeedAndDistance({
      distanceMeters: eDist,
      currentSpeedMps: eSpeed,
      dt: 0.1,
      tramState: st,
      signalState: createInitialPlazaTrafficSignalState('tram_green', 0),
      eastSignalState: eastRed,
      holdAtSafezoneHalte: false,
      pedestrians: [],
    });
    eDist = res.distanceMeters;
    eSpeed = res.speedMps;
  }
  const stoppedEastSt = evaluateCityTramConsistState(eDist);
  const stoppedEastNoseZ = stoppedEastSt.car1.z + stoppedEastSt.car1.forwardZ * (CITY_TRAM_SPEC.carLength * 0.5);
  assert.ok(eSpeed < 0.25, `Expected southbound tram halted at East Stop Bar, got speed=${eSpeed}`);
  assert.ok(
    stoppedEastNoseZ <= PLAZA_TRAFFIC_SIGNAL_SPEC.eastStopBarZ + 0.7 &&
      stoppedEastNoseZ >= PLAZA_TRAFFIC_SIGNAL_SPEC.eastStopBarZ - 1.2,
    `Expected East tram nose stopped behind -3.20 stop bar, got noseZ=${stoppedEastNoseZ}`,
  );
  const eastWalkWhenStopped = evaluateEastHarborCrosswalkWalkState(eastRed, stoppedEastSt);
  assert.equal(eastWalkWhenStopped.tramInCrosswalk, false);
  assert.equal(eastWalkWhenStopped.walkAllowed, true);

  // 5. Emergency pedestrian nose braking prevents hitting any NPC stepping ahead anywhere on the track
  const emergencyCheck = stepCityTramTrafficSpeedAndDistance({
    distanceMeters: halteDist,
    currentSpeedMps: CITY_TRAM_SPEC.cruiseSpeed,
    dt: 0.1,
    tramState: halteState,
    signalState: createInitialPlazaTrafficSignalState('tram_green', 0),
    holdAtSafezoneHalte: false,
    pedestrians: [{ x: -65.0, z: halteState.car1.z - CITY_TRAM_SPEC.carLength * 0.5 - 3.5 }],
  });
  assert.equal(emergencyCheck.emergencyBraking, true);
  assert.ok(emergencyCheck.speedMps < CITY_TRAM_SPEC.cruiseSpeed);

  // 6. Pedestrian yields both on Plaza sidewalk during tram_green AND inside car lane before tram track,
  //    but is allowed to cross freely under tram_red when crosswalk is clear
  const westGreen = createInitialPlazaTrafficSignalState('tram_green', 1.0);
  assert.equal(
    shouldPedestrianYieldForTramOrSignal({
      x: -74.6,
      z: -8.6,
      probeX: -72.5,
      probeZ: -8.6,
      tramState: clearTramState,
      signalState: westGreen,
    }),
    true,
  );
  // Stepping from parallel outer car lane (-68.5) across the inner tram track (-65.0) while tram approaches
  assert.equal(
    shouldPedestrianYieldForTramOrSignal({
      x: -68.5,
      z: -8.6,
      probeX: -65.5,
      probeZ: -8.6,
      tramState: halteState,
      signalState: westGreen,
    }),
    true,
  );
  // Crossing allowed cleanly during tram_red with Halte-parked tram
  assert.equal(
    shouldPedestrianYieldForTramOrSignal({
      x: -74.6,
      z: -8.6,
      probeX: -72.5,
      probeZ: -8.6,
      tramState: halteState,
      signalState: sig,
    }),
    false,
  );
});

test('NPC Crosswalk Sidewalk Waiting: multi-node lookahead, curb-gutter step-back & zero car-lane waiting', () => {
  const sample0 = evaluateCityTramConsistState(0);
  const clearTramState = sample0;
  const westGreen = createInitialPlazaTrafficSignalState('tram_green', 1.0);

  // 1. Mid-car-lane pedestrian under tram_green with distant tram MUST finish clearing the roadway
  assert.equal(
    shouldPedestrianYieldForTramOrSignal({
      x: -70.0,
      z: -8.6,
      probeX: -67.5,
      probeZ: -8.6,
      tramState: clearTramState,
      signalState: westGreen,
    }),
    false,
  );

  // 2. Multi-waypoint A* lookahead catches sidewalk corner -> crosswalk turn BEFORE stepping off the curb
  const curbTurnProbe = sampleNavPathCrosswalkProbe({
    x: -75.25,
    z: -9.8,
    yaw: -Math.PI / 2,
    navPath: [
      { x: -75.25, z: -8.25 },
      { x: -61.75, z: -8.25 },
    ],
    navWaypointIndex: 0,
    maxLookaheadM: 2.6,
  });
  assert.ok(
    evaluateRoadNetworkSdf(curbTurnProbe.probeX, curbTurnProbe.probeZ) <= 0.75,
    'Lookahead around sidewalk corner should detect upcoming crosswalk',
  );
  assert.equal(
    shouldPedestrianYieldForTramOrSignal({
      x: -75.25,
      z: -9.8,
      probeX: curbTurnProbe.probeX,
      probeZ: curbTurnProbe.probeZ,
      tramState: clearTramState,
      signalState: westGreen,
    }),
    true,
  );

  // 3. Edge-caught pedestrian on asphalt curb gutter steps smoothly back onto the sidewalk (roadSdf >= 0.57)
  let gx = -73.7;
  let gz = -8.6;
  let gyaw = 0;
  for (let i = 0; i < 20; i++) {
    const back = stepNpcOutOfCurbGutterToSidewalk({ x: gx, z: gz, yaw: gyaw, dt: 0.05 });
    gx = back.x;
    gz = back.z;
    gyaw = back.yaw;
    if (!back.steppedBack) break;
  }
  assert.ok(
    evaluateRoadNetworkSdf(gx, gz) >= 0.55,
    `Expected edge-caught waiter stepped back onto sidewalk, got roadSdf=${evaluateRoadNetworkSdf(gx, gz)}`,
  );

  // 4. End-to-end Plaza North crossing simulation: Nadia crossing West Plaza -> Oasis under live red/green signal
  const { pedestrianGrid } = buildArenaNavGrids({
    staticStructures: [],
    trees: [],
    activeMapProps: [],
  });
  const nadiaPreset = CITY_AMBIENT_NPC_PRESETS.find((p) => p.id === 'city_plaza_nadia')!;
  const crossPreset = {
    ...nadiaPreset,
    waypoints: [
      { x: -81.23, z: -24.85, yaw: 0, label: 'START' },
      { x: -46.6, z: -2.0, yaw: 0, label: 'OASIS' },
    ],
  };
  let nx = -78.0;
  let nz = -16.0;
  let nyaw = 0;
  let wpIdx = 1;
  let pauseTimer = 0;
  let navPath: Array<{ x: number; z: number }> = [];
  let navWpIdx = 0;
  let goalKey = '';
  let stuckTimer = 0;
  let lastPX = nx;
  let lastPZ = nz;
  let liveSignal = createInitialPlazaTrafficSignalState('tram_green', 2.0);
  let yieldCount = 0;
  let reachedOasis = false;

  for (let step = 0; step < 500; step++) {
    const dt = 0.05;
    const inWaiterBox =
      nx >= -76.5 && nx <= -59.5 && Math.abs(nz - PLAZA_TRAFFIC_SIGNAL_SPEC.northCrosswalkZ) <= 3.8;
    const inCrosswalk =
      inWaiterBox &&
      nx >= PLAZA_TRAFFIC_SIGNAL_SPEC.crosswalkMinX &&
      nx <= PLAZA_TRAFFIC_SIGNAL_SPEC.crosswalkMaxX;
    liveSignal = stepPlazaTrafficSignalState(liveSignal, dt, {
      hasWaitingPedestrian: inWaiterBox,
      hasPedestrianInsideCrosswalk: inCrosswalk,
      tramState: clearTramState,
    });
    const probe = sampleNavPathCrosswalkProbe({
      x: nx,
      z: nz,
      yaw: nyaw,
      navPath,
      navWaypointIndex: navWpIdx,
      maxLookaheadM: 2.6,
    });
    const yieldNow = shouldPedestrianYieldForTramOrSignal({
      x: nx,
      z: nz,
      probeX: probe.probeX,
      probeZ: probe.probeZ,
      tramState: clearTramState,
      signalState: liveSignal,
    });
    if (yieldNow) {
      yieldCount++;
      assert.ok(
        evaluateRoadNetworkSdf(nx, nz) >= 0.40,
        `Yielding pedestrian must wait on sidewalk, got roadSdf=${evaluateRoadNetworkSdf(nx, nz)} at (${nx.toFixed(2)}, ${nz.toFixed(2)})`,
      );
    }
    const res = stepCityAmbientNpcSchedule({
      preset: crossPreset,
      x: nx,
      z: nz,
      yaw: nyaw,
      waypointIdx: wpIdx,
      pauseTimer,
      elapsedSec: step * dt,
      dt,
      navGrid: pedestrianGrid,
      navPath,
      navWaypointIndex: navWpIdx,
      navPathGoalKey: goalKey,
      stuckTimer,
      lastProgressX: lastPX,
      lastProgressZ: lastPZ,
      yieldForHazard: yieldNow,
      canReplan: true,
    });
    if (yieldNow) {
      const back = stepNpcOutOfCurbGutterToSidewalk({ x: res.x, z: res.z, yaw: res.yaw, dt });
      nx = back.x;
      nz = back.z;
      nyaw = back.yaw;
    } else {
      nx = res.x;
      nz = res.z;
      nyaw = res.yaw;
    }
    wpIdx = res.waypointIdx;
    pauseTimer = res.pauseTimer;
    navPath = res.navPath;
    navWpIdx = res.navWaypointIndex;
    goalKey = res.navPathGoalKey;
    stuckTimer = res.stuckTimer;
    lastPX = res.lastProgressX;
    lastPZ = res.lastProgressZ;
    if (Math.hypot(nx - -46.6, nz - -2.0) < 2.0) {
      reachedOasis = true;
      break;
    }
  }
  assert.ok(yieldCount > 5, 'Expected pedestrian to wait briefly at red crosswalk before green');
  assert.equal(reachedOasis, true, 'Expected pedestrian to cross safely to Oasis once light turns walk');
});

test('City View Overview & 8 District Group Spotlights: hash routing, orbital clamps, 3D picking & fly interpolation', () => {
  const expectedIds = [
    'plaza',
    'central_plaza',
    'casino',
    'tennis',
    'kai_pantai',
    'beach_club',
    'north_residence',
    'south_residence',
  ] as const;
  assert.equal(CITY_VIEW_DISTRICTS.length, expectedIds.length);
  assert.equal(getCityViewDistrictById('plaza').label, 'West Plaza');
  assert.equal(getCityViewDistrictById('central_plaza').label, 'Central Plaza');

  const seenSlugs = new Set<string>();
  for (let i = 0; i < expectedIds.length; i++) {
    const d = CITY_VIEW_DISTRICTS[i];
    assert.equal(d.id, expectedIds[i]);
    assert.equal(seenSlugs.has(d.hashSlug), false, `Duplicate slug ${d.hashSlug}`);
    seenSlugs.add(d.hashSlug);
    assert.ok(d.pickRadiusM >= 14);
    assert.equal(d.neighborIds.length, 2);
    for (const nid of d.neighborIds) {
      assert.equal(getCityViewDistrictById(nid).id, nid);
    }

    // Picking at the district's lookAt point selects that district cleanly
    const picked = pickCityViewDistrictAtWorldPoint(d.lookAtPos.x, d.lookAtPos.z);
    assert.ok(picked, `Expected 3D click pick for ${d.id}`);
    assert.equal(picked.id, d.id);

    // Default orbital focus pose stays elevated cleanly above terrain
    const pose = computeCityViewOrbitCameraPose({ target: d.id });
    assert.ok(pose.cameraPos.y > d.lookAtPos.y + 8.0, `Elevated 3/4 view expected for ${d.id}`);
    assert.equal(pose.fov, CITY_VIEW_OVERVIEW_DEFAULTS.fov);
  }

  // Open empty corner beyond pick radii returns null
  assert.equal(pickCityViewDistrictAtWorldPoint(0, 0), null);

  // Hash parser handles Kota, all district slugs, and Plaza store aliases
  assert.equal(parseCityViewHash('#kota'), 'kota');
  assert.equal(parseCityViewHash('#plaza'), 'plaza');
  assert.equal(parseCityViewHash('#west-plaza'), 'plaza');
  assert.equal(parseCityViewHash('#central-plaza'), 'central_plaza');
  assert.equal(parseCityViewHash('#toko1'), 'plaza');
  assert.equal(parseCityViewHash('#kai-pantai'), 'kai_pantai');
  assert.equal(parseCityViewHash('#beach-club'), 'beach_club');
  assert.equal(parseCityViewHash('#north-residence'), 'north_residence');
  assert.equal(parseCityViewHash('#south-residence'), 'south_residence');
  assert.equal(parseCityViewHash('#unknown-xyz'), null);
  assert.equal(getCityViewTargetHash('kota'), '#kota');
  assert.equal(getCityViewTargetHash('central_plaza'), '#central-plaza');
  assert.equal(getCityViewTargetHash('kai_pantai'), '#kai-pantai');

  // Prev / Next wrap around cleanly across all 8 groups
  assert.equal(getAdjacentCityViewDistrictId('kota', 1), 'plaza');
  assert.equal(getAdjacentCityViewDistrictId('plaza', 1), 'central_plaza');
  assert.equal(getAdjacentCityViewDistrictId('kota', -1), 'south_residence');
  assert.equal(getAdjacentCityViewDistrictId('south_residence', 1), 'plaza');
  assert.equal(getAdjacentCityViewDistrictId('plaza', -1), 'south_residence');

  // Overview pan/pitch/zoom clamping respects safe arena boundaries
  const overviewClamped = computeCityViewOrbitCameraPose({
    target: 'kota',
    pitch: 9.0,
    dist: 999,
    panX: 500,
    panZ: -500,
  });
  assert.equal(overviewClamped.lookAtPos.x, CITY_VIEW_OVERVIEW_DEFAULTS.panLimit);
  assert.equal(overviewClamped.lookAtPos.z, -CITY_VIEW_OVERVIEW_DEFAULTS.panLimit);
  assert.ok(overviewClamped.cameraPos.y > 140);

  // Smooth cubic fly transition arrives cleanly at destination at progress = 1
  const startOverview = computeCityViewOrbitCameraPose({ target: 'kota' });
  const endCasino = computeCityViewOrbitCameraPose({ target: 'casino' });
  const mid = computeCityViewFlyPose({
    startCamPos: startOverview.cameraPos,
    startLookAtPos: startOverview.lookAtPos,
    startFov: startOverview.fov,
    targetCamPos: endCasino.cameraPos,
    targetLookAtPos: endCasino.lookAtPos,
    targetFov: endCasino.fov,
    progress01: 0.5,
  });
  const end = computeCityViewFlyPose({
    startCamPos: startOverview.cameraPos,
    startLookAtPos: startOverview.lookAtPos,
    startFov: startOverview.fov,
    targetCamPos: endCasino.cameraPos,
    targetLookAtPos: endCasino.lookAtPos,
    targetFov: endCasino.fov,
    progress01: 1.0,
  });
  assert.equal(mid.isComplete, false);
  assert.ok(mid.cameraPos.y > (startOverview.cameraPos.y + endCasino.cameraPos.y) * 0.5);
  assert.equal(end.isComplete, true);
  assert.ok(Math.abs(end.cameraPos.x - endCasino.cameraPos.x) < 1e-6);
  assert.ok(Math.abs(end.lookAtPos.z - endCasino.lookAtPos.z) < 1e-6);
});

test('computeNpcDialoguePortraitPose supports bounded orbit rotation and zoom-out full-body observation', () => {
  const aspect = 16 / 9;
  const cam = new THREE.PerspectiveCamera(CERRIA_CONSTANTS.camera.fov, aspect, 0.1, 500);

  // 1. Extreme orbit/zoom inputs are safely clamped to NPC_DIALOGUE_ORBIT_BOUNDS
  const clampedHigh = clampNpcDialoguePortraitOrbit({
    orbitYawOffsetRad: 9.0,
    orbitPitchOffsetRad: 4.0,
    portraitDistanceScale: 10.0,
  });
  assert.equal(clampedHigh.orbitYawOffsetRad, NPC_DIALOGUE_ORBIT_BOUNDS.maxYawOffsetRad);
  assert.equal(clampedHigh.orbitPitchOffsetRad, NPC_DIALOGUE_ORBIT_BOUNDS.maxPitchOffsetRad);
  assert.equal(clampedHigh.portraitDistanceScale, NPC_DIALOGUE_ORBIT_BOUNDS.maxDistanceScale);

  const clampedLow = clampNpcDialoguePortraitOrbit({
    orbitYawOffsetRad: -9.0,
    orbitPitchOffsetRad: -4.0,
    portraitDistanceScale: 0.1,
  });
  assert.equal(clampedLow.orbitYawOffsetRad, NPC_DIALOGUE_ORBIT_BOUNDS.minYawOffsetRad);
  assert.equal(clampedLow.orbitPitchOffsetRad, NPC_DIALOGUE_ORBIT_BOUNDS.minPitchOffsetRad);
  assert.equal(clampedLow.portraitDistanceScale, NPC_DIALOGUE_ORBIT_BOUNDS.minDistanceScale);

  // 2. Orbiting keeps faceCamYaw anchored (so player can inspect sides) & keeps NPC on right half
  const basePose = computeNpcDialoguePortraitPose({
    npcX: -100.9,
    npcY: 2.5,
    npcZ: -3.15,
    frontDirX: 1,
    frontDirZ: 0,
    aspect,
  });
  const orbitedPose = computeNpcDialoguePortraitPose({
    npcX: -100.9,
    npcY: 2.5,
    npcZ: -3.15,
    frontDirX: 1,
    frontDirZ: 0,
    aspect,
    orbitYawOffsetRad: 0.85,
    orbitPitchOffsetRad: 0.22,
    portraitDistanceScale: 1.5,
  });
  assert.equal(
    orbitedPose.faceCamYaw,
    basePose.faceCamYaw,
    'NPC facing yaw must remain anchored while user orbits camera',
  );
  assert.ok(
    Math.abs(orbitedPose.cameraPos.z - basePose.cameraPos.z) > 1.0,
    'Camera must horizontally orbit around NPC when yaw offset changes',
  );

  cam.fov = orbitedPose.fovDeg;
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
  cam.position.set(orbitedPose.cameraPos.x, orbitedPose.cameraPos.y, orbitedPose.cameraPos.z);
  cam.lookAt(orbitedPose.lookAtPos.x, orbitedPose.lookAtPos.y, orbitedPose.lookAtPos.z);
  cam.updateMatrixWorld();
  const orbitedNdc = new THREE.Vector3(-100.9, orbitedPose.lookAtPos.y, -3.15).project(cam);
  assert.ok(
    orbitedNdc.x > 0.34 && orbitedNdc.x < 0.54,
    `Expected orbited NPC to stay framed on right half (~+0.44), got ${orbitedNdc.x}`,
  );

  // 3. Full zoom-out lowers lookAt toward mid-body so feet & head both fit inside vertical FOV
  const zoomedOutPose = computeNpcDialoguePortraitPose({
    npcX: -100.9,
    npcY: 2.5,
    npcZ: -3.15,
    frontDirX: 1,
    frontDirZ: 0,
    aspect,
    portraitDistanceScale: NPC_DIALOGUE_ORBIT_BOUNDS.maxDistanceScale,
  });
  assert.ok(
    zoomedOutPose.lookAtPos.y < basePose.lookAtPos.y - 0.8,
    'Zooming out shifts target Y down for full-body framing',
  );
  cam.position.set(zoomedOutPose.cameraPos.x, zoomedOutPose.cameraPos.y, zoomedOutPose.cameraPos.z);
  cam.lookAt(zoomedOutPose.lookAtPos.x, zoomedOutPose.lookAtPos.y, zoomedOutPose.lookAtPos.z);
  cam.updateMatrixWorld();
  const feetNdc = new THREE.Vector3(-100.9, 2.5, -3.15).project(cam);
  const headNdc = new THREE.Vector3(-100.9, 2.5 + 3.2, -3.15).project(cam);
  assert.ok(feetNdc.y > -1.0 && feetNdc.y < -0.5, `Feet should fit inside bottom frame, got ${feetNdc.y}`);
  assert.ok(headNdc.y > 0.45 && headNdc.y < 1.0, `Head should fit inside top frame, got ${headNdc.y}`);
});

test('Seat occupancy hides occupied spots while preserving adjacent twin-bench seats and reroutes NPCs to free seats or resumes roaming', () => {
  // 1. Twin-bench adjacency: occupying slot 1 (-24.85) marks slot 1 occupied but leaves slot 2 (-23.25) free
  const slot1 = { id: 'lobby_bench_en_1', x: -81.23, z: -24.85 };
  const slot2 = { id: 'lobby_bench_en_2', x: -81.23, z: -23.25 };
  const occupants = [
    { id: 'citizen_tari', x: -81.23, z: -24.85, isSitting: true },
    { id: 'passerby', x: -81.23, z: -23.25, isSitting: false },
  ];
  assert.equal(isSeatSpotOccupiedByActors(slot1, occupants), true);
  assert.equal(isSeatSpotOccupiedByActors(slot2, occupants), false);
  assert.equal(isSeatSpotOccupiedByActors(slot1, occupants, 0.92, 'citizen_tari'), false);

  // 2. Alternate seat finder selects closest unoccupied upright seat and ignores custom loungers
  const candidates = [
    { id: 'slot1', x: -81.23, z: -24.85, yaw: Math.PI, seatLiftY: 0.02 },
    { id: 'slot2', x: -81.23, z: -23.25, yaw: Math.PI, seatLiftY: 0.02 },
    { id: 'lounger', x: -81.23, z: -22.0, yaw: 0, seatLiftY: 0.74, sitVariant: 'sun_lounger' },
    { id: 'vintage1', x: -81.23, z: -17.65, yaw: Math.PI, seatLiftY: 0.02 },
  ];
  const alt1 = findNearestUnoccupiedSeatForNpc({
    targetX: slot1.x,
    targetZ: slot1.z,
    npcX: -83.0,
    npcZ: -24.0,
    npcId: 'city_plaza_nadia',
    candidateSeats: candidates,
    occupants: [{ id: 'citizen_tari', x: slot1.x, z: slot1.z, isSitting: true }],
    maxSearchRadiusM: 16.0,
  });
  assert.equal(alt1?.id, 'slot2', 'Should pick unoccupied adjacent bench slot2');

  const altAllFull = findNearestUnoccupiedSeatForNpc({
    targetX: slot1.x,
    targetZ: slot1.z,
    npcX: -83.0,
    npcZ: -24.0,
    npcId: 'city_plaza_nadia',
    candidateSeats: candidates,
    occupants: [
      { id: 'citizen_tari', x: slot1.x, z: slot1.z, isSitting: true },
      { id: 'player', x: slot2.x, z: slot2.z, isSitting: true },
      { id: 'raka', x: -81.23, z: -17.65, isSitting: true },
    ],
    maxSearchRadiusM: 16.0,
  });
  assert.equal(altAllFull, null, 'Returns null when all nearby standard seats are occupied');

  // 3. NPC approaching an occupied sit_relax stop diverts cleanly to alternateSeat and sits with its yaw
  const testPreset = {
    id: 'test_seat_npc',
    displayName: 'Tari',
    activityLabel: 'REST',
    gender: 'female' as const,
    teamTint: 'blue' as const,
    activity: 'walk_patrol' as const,
    speedMps: 1.5,
    pauseSecAtWaypoint: 10.0,
    waypoints: [
      { x: -84.0, z: -24.0, yaw: 0, activity: 'sightseeing' as const, label: 'WALK', durationSec: 5.0 },
      { x: -81.23, z: -24.85, yaw: Math.PI, activity: 'sit_relax' as const, label: 'BENCH 1', durationSec: 20.0, seatLiftY: 0.02 },
      { x: -86.0, z: -20.0, yaw: 0, activity: 'sightseeing' as const, label: 'NEXT STOP', durationSec: 12.0 },
    ],
  };

  const divertedWalk = stepCityAmbientNpcSchedule({
    preset: testPreset,
    x: -82.0,
    z: -23.3,
    yaw: 0,
    waypointIdx: 1,
    pauseTimer: 0,
    elapsedSec: 1.0,
    dt: 0.1,
    isTargetSeatOccupied: true,
    alternateSeat: { id: 'slot2', x: -81.23, z: -23.25, yaw: -Math.PI / 2, seatLiftY: 0.05 },
  });
  assert.equal(divertedWalk.isSitting, true, 'Within arrivalRadius of alternate seat should sit on alternate seat');
  assert.equal(divertedWalk.x, -81.23);
  assert.equal(divertedWalk.z, -23.25);
  assert.equal(divertedWalk.seatOverride?.wpIdx, 1);
  assert.equal(divertedWalk.waypointIdx, 2);

  // Dwell step uses alternateSeat's yaw & liftY and clears seatOverride when pauseTimer expires
  const dwellStep = stepCityAmbientNpcSchedule({
    preset: testPreset,
    x: divertedWalk.x,
    z: divertedWalk.z,
    yaw: divertedWalk.yaw,
    waypointIdx: divertedWalk.waypointIdx,
    pauseTimer: 0.05,
    elapsedSec: 2.0,
    dt: 0.1,
    seatOverride: divertedWalk.seatOverride,
  });
  assert.equal(dwellStep.isSitting, true);
  assert.equal(dwellStep.activeSeatLiftY, 0.05);
  assert.equal(dwellStep.pauseTimer, 0);
  assert.equal(dwellStep.seatOverride, null, 'Clears override once sit dwell completes');

  // 4. When no alternate seat is available, NPC skips sit_relax stop and resumes roaming to NEXT STOP
  const skippedToRoam = stepCityAmbientNpcSchedule({
    preset: testPreset,
    x: -84.0,
    z: -24.0,
    yaw: 0,
    waypointIdx: 1,
    pauseTimer: 0,
    elapsedSec: 3.0,
    dt: 0.1,
    isTargetSeatOccupied: true,
    alternateSeat: null,
  });
  assert.equal(skippedToRoam.isSitting, false);
  assert.equal(skippedToRoam.waypointIdx, 2, 'Advances past occupied sit_relax stop');
  assert.equal(skippedToRoam.pauseTimer, 0);
  assert.equal(skippedToRoam.seatOverride, null);
});

test('computePosePortraitInspectTarget frames Solo Pose/Dance and Paired Duo with NPC dialogue camera + same orbit/zoom bounds', () => {
  // 1. Solo Pose / Dance faces player front direction and uses exact NPC dialogue default scale (1.0)
  const soloTarget = computePosePortraitInspectTarget({
    mode: 'solo',
    playerX: -72.0,
    playerZ: -18.0,
    playerYaw: -Math.PI / 2, // facing +Z
  });
  assert.equal(soloTarget.centerX, -72.0);
  assert.equal(soloTarget.centerZ, -18.0);
  assert.ok(Math.abs(soloTarget.frontDirX) < 1e-6);
  assert.ok(Math.abs(soloTarget.frontDirZ - 1) < 1e-6);
  assert.equal(soloTarget.defaultDistanceScale, NPC_DIALOGUE_ORBIT_BOUNDS.defaultDistanceScale);

  const soloPose = computeNpcDialoguePortraitPose({
    npcX: soloTarget.centerX,
    npcY: 0,
    npcZ: soloTarget.centerZ,
    frontDirX: soloTarget.frontDirX,
    frontDirZ: soloTarget.frontDirZ,
    aspect: 1.6,
    portraitDistanceScale: soloTarget.defaultDistanceScale,
  });
  // Right-side portrait check: lookAt shifts left (-X when looking from +Z toward -Z), placing player on right half (+0.44 NDC)
  assert.ok(soloPose.lookAtPos.x < soloTarget.centerX);
  assert.ok(soloPose.cameraPos.z > soloTarget.centerZ);

  // 2. Paired Duo frames midpoint perpendicular to face-to-face line, picking the side closest to current camera
  const pairedNorthSide = computePosePortraitInspectTarget({
    mode: 'paired',
    playerX: -80.0,
    playerZ: -20.0,
    playerYaw: 0,
    partnerX: -78.0,
    partnerZ: -20.0, // facing along +X (axis = (1, 0))
    cameraPosX: -79.0,
    cameraPosZ: -10.0, // camera is south (+Z) of midpoint (-79, -20)
  });
  assert.equal(pairedNorthSide.centerX, -79.0);
  assert.equal(pairedNorthSide.centerZ, -20.0);
  assert.ok(Math.abs(pairedNorthSide.frontDirX) < 1e-6);
  assert.ok(Math.abs(pairedNorthSide.frontDirZ - 1) < 1e-6, 'Should pick +Z side facing current camera');
  assert.ok(
    pairedNorthSide.defaultDistanceScale >= NPC_DIALOGUE_ORBIT_BOUNDS.minDistanceScale &&
      pairedNorthSide.defaultDistanceScale <= NPC_DIALOGUE_ORBIT_BOUNDS.maxDistanceScale,
    'Paired default zoom stays inside shared NPC dialogue orbit bounds',
  );

  // Opposite camera location selects opposite perpendicular side without changing midpoint
  const pairedOtherSide = computePosePortraitInspectTarget({
    mode: 'paired',
    playerX: -80.0,
    playerZ: -20.0,
    playerYaw: 0,
    partnerX: -78.0,
    partnerZ: -20.0,
    cameraPosX: -79.0,
    cameraPosZ: -30.0, // camera is north (-Z)
  });
  assert.ok(Math.abs(pairedOtherSide.frontDirZ + 1) < 1e-6, 'Should pick -Z side when camera is north');

  // 3. Paired synchronized anchor using lineYaw frames side-by-side and supports full zoom-out & orbit
  const syncedPaired = computePosePortraitInspectTarget({
    mode: 'paired',
    playerX: -81.0,
    playerZ: -24.0,
    playerYaw: Math.PI / 2, // facing -Z (axis = (0, -1))
    lineYaw: Math.PI / 2,
    cameraPosX: -70.0, // camera on +X side
    cameraPosZ: -24.0,
  });
  assert.ok(Math.abs(syncedPaired.frontDirX - 1) < 1e-6);
  assert.ok(Math.abs(syncedPaired.frontDirZ) < 1e-6);

  const syncedZoomOut = computeNpcDialoguePortraitPose({
    npcX: syncedPaired.centerX,
    npcY: 0,
    npcZ: syncedPaired.centerZ,
    frontDirX: syncedPaired.frontDirX,
    frontDirZ: syncedPaired.frontDirZ,
    aspect: 1.6,
    orbitYawOffsetRad: NPC_DIALOGUE_ORBIT_BOUNDS.maxYawOffsetRad,
    orbitPitchOffsetRad: NPC_DIALOGUE_ORBIT_BOUNDS.maxPitchOffsetRad,
    portraitDistanceScale: NPC_DIALOGUE_ORBIT_BOUNDS.maxDistanceScale,
  });
  assert.ok(
    syncedZoomOut.lookAtPos.y < soloPose.lookAtPos.y,
    'Zooming out lowers lookAt Y toward full-body observation just like NPC dialogue',
  );
});

test('Bone-tracked portrait metrics & boneDropY keep seated/paired animations (e.g. Inseparable Sit) centered when talking or posing', () => {
  // 1. Standing vs Inseparable Sit bone metrics:
  // Suppose root anchor is at (-81.23, 0, -24.85) but paired sit animation translates Head onto the bench
  // at (-80.85, 1.84, -24.60) (a 0.98m drop from standing head height 2.82m) with torso facing -X (West).
  // When facing -X (fx = -1, fz = 0), RightArm is at -Z (-24.80) and LeftArm is at +Z (-24.40).
  const seatedMetrics = computeBoneTrackedPortraitMetrics({
    anchorX: -81.23,
    anchorZ: -24.85,
    groundY: 0,
    scale: 1.0,
    headWorldX: -80.85,
    headWorldY: 1.84,
    headWorldZ: -24.60,
    standingHeadHeightWorld: 2.82,
    leftShoulderX: -80.85,
    leftShoulderZ: -24.40,
    rightShoulderX: -80.85,
    rightShoulderZ: -24.80,
  });
  assert.ok(Math.abs(seatedMetrics.centerX - -80.85) < 1e-6);
  assert.ok(Math.abs(seatedMetrics.centerZ - -24.60) < 1e-6);
  assert.ok(Math.abs(seatedMetrics.boneDropY - 0.98) < 1e-6, `Expected 0.98m bone drop, got ${seatedMetrics.boneDropY}`);
  assert.ok(seatedMetrics.torsoForwardX !== null && Math.abs(seatedMetrics.torsoForwardX - -1) < 1e-6);
  assert.ok(seatedMetrics.torsoForwardZ !== null && Math.abs(seatedMetrics.torsoForwardZ) < 1e-6);

  // 2. Talking to NPC during Inseparable Sit lowers lookAtY and cameraPos.y to actual seated head level
  // instead of aiming at standing height (2.70m) above empty root air.
  const standingTalkPose = computeNpcDialoguePortraitPose({
    npcX: -81.23,
    npcY: 0,
    npcZ: -24.85,
    frontDirX: -1,
    frontDirZ: 0,
    aspect: 1.6,
    isSitting: false,
  });
  const pairedSeatedTalkPose = computeNpcDialoguePortraitPose({
    npcX: seatedMetrics.centerX,
    npcY: 0,
    npcZ: seatedMetrics.centerZ,
    frontDirX: seatedMetrics.torsoForwardX!,
    frontDirZ: seatedMetrics.torsoForwardZ!,
    aspect: 1.6,
    isSitting: false,
    boneDropY: seatedMetrics.boneDropY,
  });
  assert.ok(
    Math.abs(standingTalkPose.lookAtPos.y - 2.70) < 1e-6,
    'Standing pose aims at 2.70m',
  );
  assert.ok(
    Math.abs(pairedSeatedTalkPose.lookAtPos.y - (2.70 - 0.98)) < 1e-6,
    `Paired seated talk pose must lower lookAtY by boneDropY to 1.72m (near seated head 1.84m), got ${pairedSeatedTalkPose.lookAtPos.y}`,
  );
  assert.ok(
    pairedSeatedTalkPose.cameraPos.y < standingTalkPose.cameraPos.y - 0.9,
    'Camera Y must drop down with the seated character',
  );

  // Project seated head (1.84m) into pairedSeatedTalkPose camera: must sit right in upper-middle right portrait frame
  const cam = new THREE.PerspectiveCamera(pairedSeatedTalkPose.fovDeg, 1.6, 0.1, 500);
  cam.position.set(
    pairedSeatedTalkPose.cameraPos.x,
    pairedSeatedTalkPose.cameraPos.y,
    pairedSeatedTalkPose.cameraPos.z,
  );
  cam.lookAt(
    pairedSeatedTalkPose.lookAtPos.x,
    pairedSeatedTalkPose.lookAtPos.y,
    pairedSeatedTalkPose.lookAtPos.z,
  );
  cam.updateMatrixWorld();
  const seatedHeadNdc = new THREE.Vector3(seatedMetrics.centerX, 1.84, seatedMetrics.centerZ).project(cam);
  assert.ok(
    seatedHeadNdc.x > 0.35 && seatedHeadNdc.x < 0.53,
    `Seated head must stay framed in right half (~+0.44 NDC), got x=${seatedHeadNdc.x}`,
  );
  assert.ok(
    seatedHeadNdc.y > -0.15 && seatedHeadNdc.y < 0.35,
    `Seated head must be vertically centered in frame (not cut off below), got y=${seatedHeadNdc.y}`,
  );

  // 3. resolvePairedSessionPortraitDirection aligns with shared front for side-by-side poses (dot > 0.35)
  // and keeps perpendicular side framing for face-to-face poses (dot < 0)
  const sideBySideDir = resolvePairedSessionPortraitDirection({
    fallbackFrontDirX: 0,
    fallbackFrontDirZ: 1,
    playerTorsoForwardX: -1,
    playerTorsoForwardZ: 0,
    partnerTorsoForwardX: -0.98,
    partnerTorsoForwardZ: -0.2,
  });
  assert.ok(sideBySideDir.frontDirX < -0.95, 'Side-by-side bench sit should face from shared front (-X)');

  const faceToFaceDir = resolvePairedSessionPortraitDirection({
    fallbackFrontDirX: 0,
    fallbackFrontDirZ: 1,
    playerTorsoForwardX: 1,
    playerTorsoForwardZ: 0,
    partnerTorsoForwardX: -1,
    partnerTorsoForwardZ: 0,
  });
  assert.equal(faceToFaceDir.frontDirX, 0);
  assert.equal(faceToFaceDir.frontDirZ, 1, 'Face-to-face hug/dance preserves perpendicular side view');
});

test('Vehicle synthesis audio curves & SoundEngine lifecycle for electric scooter bike, push scooter, and city tram', () => {
  // 1. Electric Scooter Bike (Matic EV): smooth hub motor + inverter pitch ramp + regen brake presence
  const eIdle = computeElectricScooterAudioParams(0, false, false);
  const eCruise = computeElectricScooterAudioParams(9.5, true, false);
  const eBoost = computeElectricScooterAudioParams(12.5, true, false);
  const eBrake = computeElectricScooterAudioParams(6.0, false, true);
  assert.equal(eIdle.motorGain, 0);
  assert.ok(eCruise.motorFreqHz > eIdle.motorFreqHz);
  assert.ok(eBoost.motorFreqHz > eCruise.motorFreqHz);
  assert.ok(eBoost.inverterFreqHz > eCruise.inverterFreqHz);
  assert.ok(eBrake.inverterGain > 0.01);

  // 2. Push Kick Scooter: polyurethane wheel pavement rumble scales with speed without motor tones
  const pStopped = computePushScooterAudioParams(0);
  const pSlow = computePushScooterAudioParams(2.2);
  const pFast = computePushScooterAudioParams(8.5);
  assert.equal(pStopped.rumbleGain, 0);
  assert.ok(pFast.rumbleCutoffHz > pSlow.rumbleCutoffHz);
  assert.ok(pFast.wheelWhirHz > pSlow.wheelWhirHz);
  assert.ok(pFast.rumbleGain > pSlow.rumbleGain);

  // 3. City Tram: traction motor, rail rumble, idle cabin hum, brake hiss, and spatial attenuation
  const tramStationAboard = computeCityTramAudioParams(0, true, false, 1.0);
  const tramCruiseAboard = computeCityTramAudioParams(8.2, true, false, 1.0);
  const tramBrakeAboard = computeCityTramAudioParams(4.5, true, true, 1.0);
  const tramDistant = computeCityTramAudioParams(8.2, false, false, 0.0);
  assert.ok(tramStationAboard.tractionGain > 0, 'Energized stationary tram maintains soft cabin hum');
  assert.ok(tramCruiseAboard.tractionFreqHz > tramStationAboard.tractionFreqHz);
  assert.ok(tramCruiseAboard.railRumbleGain > 0.08);
  assert.ok(tramBrakeAboard.brakeGain > 0.02);
  assert.equal(tramDistant.tractionGain, 0);
  assert.equal(tramDistant.railRumbleGain, 0);

  // 4. SoundEngine calls execute cleanly in Node/Browser context without throwing
  const g = globalThis as unknown as {
    window?: Record<string, unknown>;
  };
  const prevWindow = g.window;
  const makeAudioParam = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });
  const makeMockNode = () => ({
    connect: () => {},
    disconnect: () => {},
    gain: makeAudioParam(),
    frequency: makeAudioParam(),
    Q: makeAudioParam(),
    threshold: makeAudioParam(),
    knee: makeAudioParam(),
    ratio: makeAudioParam(),
    attack: makeAudioParam(),
    release: makeAudioParam(),
    type: 'sine',
    buffer: null as unknown,
    loop: false,
    playbackRate: makeAudioParam(),
    onended: null as null | (() => void),
    start: () => {},
    stop: () => {},
  });
  class MockVehicleAudioContext {
    public state: 'running' | 'suspended' = 'running';
    public currentTime = 1.25;
    public sampleRate = 48000;
    public destination = makeMockNode();
    public resume() {
      return Promise.resolve();
    }
    public createGain() {
      return makeMockNode();
    }
    public createBiquadFilter() {
      return makeMockNode();
    }
    public createDynamicsCompressor() {
      return makeMockNode();
    }
    public createOscillator() {
      return makeMockNode();
    }
    public createBufferSource() {
      return makeMockNode();
    }
    public createBuffer(_channels: number, length: number, sampleRate: number) {
      const ch = new Float32Array(length);
      return {
        duration: length / sampleRate,
        getChannelData: () => ch,
      };
    }
  }
  try {
    g.window = {
      AudioContext: MockVehicleAudioContext,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    soundEngine.playElectricScooterMountChime();
    soundEngine.updateElectricScooterLoop(9.5, true, false, true);
    soundEngine.updateElectricScooterLoop(0, false, false, false);

    soundEngine.playPushScooterMountBell();
    soundEngine.playPushScooterKickStroke(0.6);
    soundEngine.playPushScooterDeckStep();
    soundEngine.playPushScooterSeamTick(0.5);
    soundEngine.updatePushScooterLoop(5.4, true);
    soundEngine.updatePushScooterLoop(0, false);

    soundEngine.playTramBell(2, 1.0);
    soundEngine.playTramRailClack(0.8, 0.9);
    soundEngine.updateTramMovementLoop(8.2, true, false, 1.0, true);
    soundEngine.updateTramMovementLoop(0, false, false, 0, false);
    soundEngine.stopAllLoops();
    soundEngine.disposeVehicleLoops();
  } finally {
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
  }
});

test('public/assets/city-tram-lrv.glb is drawcall-safe (<= 6 primitives), pantograph-free, and exposes TramCar_Front & TramCar_Rear', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const glbPath = path.resolve(process.cwd(), 'public/assets/city-tram-lrv.glb');
  assert.ok(fs.existsSync(glbPath), 'city-tram-lrv.glb must exist in public/assets');

  const buf = fs.readFileSync(glbPath);
  assert.ok(buf.length > 20_000 && buf.length < 300_000, `city-tram-lrv.glb should stay compact (<300 KB), got ${(buf.length / 1024).toFixed(1)} KB`);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'Must be valid binary GLB');

  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
    nodes?: Array<{ name?: string }>;
    meshes?: Array<{ name?: string; primitives?: unknown[] }>;
    images?: Array<{ mimeType?: string }>;
  };

  const nodeNames = (gltf.nodes ?? []).map((n) => n.name ?? '');
  assert.ok(nodeNames.includes('TramCar_Front'), 'Must contain TramCar_Front root node');
  assert.ok(nodeNames.includes('TramCar_Rear'), 'Must contain TramCar_Rear root node');
  assert.equal(
    nodeNames.some((n) => /panto/i.test(n)),
    false,
    'Pantograph must be omitted per user specification',
  );

  const totalPrimitives = (gltf.meshes ?? []).reduce((sum, m) => sum + (m.primitives?.length ?? 0), 0);
  assert.ok(totalPrimitives >= 2 && totalPrimitives <= 6, `Expected <= 6 drawcalls total for 2-car LRV tram, got ${totalPrimitives}`);
  assert.ok((gltf.images ?? []).length >= 2, 'Should pack PBR BaseColor + ORM/Emissive atlas textures');
});

test('City Tram disables throttled shadow-map casts and renders 60fps sun-projected capsule ground contact shadows', async () => {
  const THREE = await import('three');
  const { createProceduralCityTramConsist } = await import('./cerriaShadersAndAssets');

  const scene = new THREE.Scene();
  const windUniforms = {
    uTime: { value: 0 },
    uWindPhase: { value: 0 },
    uWindDirection: { value: new THREE.Vector2(1, 0) },
    uWindStrength: { value: 0 },
    uWindGust: { value: 0 },
    uLightDirection: { value: new THREE.Vector3(0.55, 0.78, 0.28).normalize() },
    uLightColor: { value: new THREE.Color('#fff2c8') },
    uShadowColor: { value: new THREE.Color('#4e6752') },
  };

  const tram = createProceduralCityTramConsist(scene, windUniforms, false);
  try {
    const bellows = tram.jointGroup.getObjectByName('CityTramContinuousRubberBellows') as THREE.Mesh;
    assert.ok(bellows, 'Expected continuous bellows mesh');
    assert.equal(bellows.castShadow, false, 'Dynamic 45-ring bellows must not cast real-time shadow-map shadows');

    const c1Shadow = tram.car1Group.getObjectByName('CityTramCar1_GroundShadow') as THREE.Mesh;
    const c2Shadow = tram.car2Group.getObjectByName('CityTramCar2_GroundShadow') as THREE.Mesh;
    const jShadow = tram.jointGroup.getObjectByName('CityTramJoint_GroundShadow') as THREE.Mesh;
    const c1Ao = tram.car1Group.getObjectByName('CityTramCar1_GroundShadowAO') as THREE.Mesh;
    const c2Ao = tram.car2Group.getObjectByName('CityTramCar2_GroundShadowAO') as THREE.Mesh;
    const jAo = tram.jointGroup.getObjectByName('CityTramJoint_GroundShadowAO') as THREE.Mesh;
    assert.ok(c1Shadow && c2Shadow && jShadow, 'Expected sun-projected ground shadows under both cars & joint');
    assert.ok(c1Ao && c2Ao && jAo, 'Expected anchored underbody AO contact shadows under both cars & joint');
    for (const s of [c1Shadow, c2Shadow, jShadow, c1Ao, c2Ao, jAo]) {
      assert.equal(s.castShadow, false);
      assert.equal(s.receiveShadow, false);
    }

    scene.userData.weatherEnvState = { nightFactor01: 0 };
    const turnState = tram.update(85, 0.016, 0, 0, 0);
    const dayOffsetMag = Math.hypot(c1Shadow.position.x, c1Shadow.position.z);
    assert.ok(dayOffsetMag > 1.0, `Daytime tram cast shadow (${dayOffsetMag.toFixed(2)}m) should project visibly past roof edge`);
    const dayMatOpacity = (c1Shadow.material as THREE.MeshBasicMaterial).opacity;

    // Elastic bellows endpoints must remain flush & aligned with Car 2 front portal & Car 1 rear portal on sharp turns
    const posAttr = bellows.geometry.getAttribute('position') as THREE.BufferAttribute;
    const rings = 73;
    const profVerts = posAttr.count / rings;
    assert.equal(rings, 73);
    assert.ok(Number.isInteger(profVerts) && profVerts >= 30);

    tram.rootGroup.updateMatrixWorld(true);
    const invCar2 = tram.car2Group.matrixWorld.clone().invert();
    const invCar1 = tram.car1Group.matrixWorld.clone().invert();
    const toWorld = new THREE.Vector3();

    let minSpanSq = Infinity;
    let maxSpanSq = 0;
    for (let p = 0; p < profVerts; p++) {
      const i0 = p;
      const iEnd = (rings - 1) * profVerts + p;
      const w0 = toWorld.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)).applyMatrix4(tram.jointGroup.matrixWorld).clone();
      const w1 = toWorld.set(posAttr.getX(iEnd), posAttr.getY(iEnd), posAttr.getZ(iEnd)).applyMatrix4(tram.jointGroup.matrixWorld).clone();
      const distSq = w0.distanceToSquared(w1);
      minSpanSq = Math.min(minSpanSq, distSq);
      maxSpanSq = Math.max(maxSpanSq, distSq);

      const c2Local = w0.clone().applyMatrix4(invCar2);
      const c1Local = w1.clone().applyMatrix4(invCar1);
      assert.ok(
        c2Local.x >= 4.70 && c2Local.x <= 5.24 && Math.abs(c2Local.z) <= 2.0,
        `Car 2 bellows collar must lock flush inside rear shell during turn (${turnState.joint.articulationAngle.toFixed(2)} rad), got x=${c2Local.x.toFixed(2)}, z=${c2Local.z.toFixed(2)}`,
      );
      assert.ok(
        c1Local.x <= -4.70 && c1Local.x >= -5.24 && Math.abs(c1Local.z) <= 2.0,
        `Car 1 bellows collar must lock flush inside front shell during turn (${turnState.joint.articulationAngle.toFixed(2)} rad), got x=${c1Local.x.toFixed(2)}, z=${c1Local.z.toFixed(2)}`,
      );
    }
    assert.ok(Math.sqrt(maxSpanSq) > 3.0, 'Outer corner of elastic bellows should stretch around turn');
    assert.ok(Math.sqrt(minSpanSq) < 1.2, 'Inner corner of elastic bellows should compress cleanly around turn');

    scene.userData.weatherEnvState = { nightFactor01: 1 };
    tram.update(45, 0.016, 0, 0, 0);
    const nightOffsetMag = Math.hypot(c1Shadow.position.x, c1Shadow.position.z);
    const nightMatOpacity = (c1Shadow.material as THREE.MeshBasicMaterial).opacity;
    assert.ok(nightOffsetMag < dayOffsetMag * 0.25, 'Nighttime tram shadow shift should settle directly beneath underbody');
    assert.ok(nightMatOpacity < dayMatOpacity, 'Nighttime tram cast shadow should soften gracefully');
  } finally {
    tram.dispose();
  }
});

test('stabilizePortraitBoneAnchor keeps NPC/avatar dialogue camera steady during idle/talk animations while tracking low seated poses', () => {
  // 1. Standard NPC or avatar chat (allowLargePoseTracking: false) ignores live Head-bone sway/bob completely
  const steadyChat = stabilizePortraitBoneAnchor({
    anchorX: 10.0,
    anchorZ: -5.0,
    boneCenterX: 10.28,
    boneCenterZ: -4.74,
    boneDropY: 0.24,
    scale: 1.0,
    allowLargePoseTracking: false,
  });
  assert.equal(steadyChat.centerX, 10.0);
  assert.equal(steadyChat.centerZ, -5.0);
  assert.equal(steadyChat.boneDropY, 0);

  // 2. Active standing pose/dance sway stays inside deadzone -> zero camera wobble
  const standingAnimSway = stabilizePortraitBoneAnchor({
    anchorX: 10.0,
    anchorZ: -5.0,
    boneCenterX: 10.25,
    boneCenterZ: -5.20,
    boneDropY: 0.22,
    scale: 1.0,
    allowLargePoseTracking: true,
  });
  assert.equal(standingAnimSway.centerX, 10.0);
  assert.equal(standingAnimSway.centerZ, -5.0);
  assert.equal(standingAnimSway.boneDropY, 0);

  // 3. Large seated/ground pose (e.g. Inseparable Sit with 0.98m head drop) still lowers camera cleanly
  const seatedPose = stabilizePortraitBoneAnchor({
    anchorX: -81.23,
    anchorZ: -24.85,
    boneCenterX: -80.40,
    boneCenterZ: -24.55,
    boneDropY: 0.98,
    scale: 1.0,
    allowLargePoseTracking: true,
  });
  assert.ok(Math.abs(seatedPose.boneDropY - 0.98) < 1e-6);
  assert.ok(seatedPose.centerX > -81.23, 'Large horizontal bench shift beyond deadzone tracks smoothly');
});




