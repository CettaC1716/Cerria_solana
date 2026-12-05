/**
 * Warzone-Only Pistol Handgun & Rifle 8-Way Locomotion Resolver
 *
 * Strictly scoped to `worldMode === 'warzone'`. Outside Warzone (City, Lobby,
 * Safezone, Houses, Cafe, Casino, Wardrobe), this resolver returns `null` so
 * peaceful / custom social Animation Sets remain untouched.
 */

export const WARZONE_WEAPON_LOCOMOTION_GLB_URL = '/assets/warzone-weapon-locomotion-anim.glb';

export type WarzoneLocomotionWeaponId =
  | 'unarmed'
  | 'pistol'
  | 'rifle'
  | 'bazooka'
  | 'laser'
  | 'gatling'
  | 'fishing_rod';

export type WarzoneEightWayDirection =
  | 'forward'
  | 'forward_left'
  | 'forward_right'
  | 'left'
  | 'right'
  | 'backward'
  | 'backward_left'
  | 'backward_right';

export interface WarzoneWeaponClipSelection {
  clipName: string;
  timeScale: number;
}

export interface WarzoneWeaponLocomotionInput {
  /** Must be true ONLY when the active world mode is `'warzone'`. */
  isWarzoneMode: boolean;
  weaponId: WarzoneLocomotionWeaponId;
  hasClip: (clipName: string) => boolean;
  isAlive: boolean;
  deathVariant: 'front' | 'right' | 'back_headshot';
  carryingCrate: boolean;
  isMoving: boolean;
  moveSpeed: number;
  forceLocomotionGait?: 'walk' | 'run' | null;
  forwardDir: number;
  strafeDir: number;
  deltaYaw: number;
  jumpOffset: number;
  isAscending: boolean;
  landRecoveryTimer: number;
  turnInPlaceTimer: number;
  firingAnimTimer: number;
  combatAimTimer: number;
  isAirborneMovingTakeoff?: boolean;
}

export const WARZONE_PISTOL_CLIPS = {
  idle: 'wz_pistol_idle.001',
  kneelingIdle: 'wz_pistol_kneeling_idle.001',
  walk: 'wz_pistol_walk.001',
  run: 'wz_pistol_run.001',
  walkBackward: 'wz_pistol_walk_backward.001',
  runBackward: 'wz_pistol_run_backward.001',
  strafeLeft: 'wz_pistol_strafe_left.001',
  strafeRight: 'wz_pistol_strafe_right.001',
  walkArcLeft: 'wz_pistol_walk_arc_left.001',
  walkArcRight: 'wz_pistol_walk_arc_right.001',
  runArcLeft: 'wz_pistol_run_arc_left.001',
  runArcRight: 'wz_pistol_run_arc_right.001',
  walkBackwardArcLeft: 'wz_pistol_walk_backward_arc_left.001',
  walkBackwardArcRight: 'wz_pistol_walk_backward_arc_right.001',
  runBackwardArcLeft: 'wz_pistol_run_backward_arc_left.001',
  runBackwardArcRight: 'wz_pistol_run_backward_arc_right.001',
  jumpIdle: 'wz_pistol_jump_idle.001',
  jumpRun: 'wz_pistol_jump_run.001',
} as const;

export const WARZONE_RIFLE_CLIPS = {
  idle: 'wz_rifle_idle.001',
  idleAiming: 'wz_rifle_idle_aiming.001',
  walkForward: 'wz_rifle_walk_forward.001',
  walkForwardLeft: 'wz_rifle_walk_forward_left.001',
  walkForwardRight: 'wz_rifle_walk_forward_right.001',
  walkLeft: 'wz_rifle_walk_left.001',
  walkRight: 'wz_rifle_walk_right.001',
  walkBackward: 'wz_rifle_walk_backward.001',
  walkBackwardLeft: 'wz_rifle_walk_backward_left.001',
  walkBackwardRight: 'wz_rifle_walk_backward_right.001',
  runForward: 'wz_rifle_run_forward.001',
  runForwardLeft: 'wz_rifle_run_forward_left.001',
  runForwardRight: 'wz_rifle_run_forward_right.001',
  runLeft: 'wz_rifle_run_left.001',
  runRight: 'wz_rifle_run_right.001',
  runBackward: 'wz_rifle_run_backward.001',
  runBackwardLeft: 'wz_rifle_run_backward_left.001',
  runBackwardRight: 'wz_rifle_run_backward_right.001',
  sprintForward: 'wz_rifle_sprint_forward.001',
  sprintForwardLeft: 'wz_rifle_sprint_forward_left.001',
  sprintForwardRight: 'wz_rifle_sprint_forward_right.001',
  sprintLeft: 'wz_rifle_sprint_left.001',
  sprintRight: 'wz_rifle_sprint_right.001',
  sprintBackward: 'wz_rifle_sprint_backward.001',
  sprintBackwardLeft: 'wz_rifle_sprint_backward_left.001',
  sprintBackwardRight: 'wz_rifle_sprint_backward_right.001',
  turnLeft: 'wz_rifle_turn_left.001',
  turnRight: 'wz_rifle_turn_right.001',
  jumpUp: 'wz_rifle_jump_up.001',
  jumpLoop: 'wz_rifle_jump_loop.001',
  jumpDown: 'wz_rifle_jump_down.001',
  deathFront: 'wz_rifle_death_front.001',
  deathRight: 'wz_rifle_death_right.001',
  deathBackHeadshot: 'wz_rifle_death_back_headshot.001',
} as const;

export const ALL_WARZONE_WEAPON_LOCOMOTION_CLIPS: readonly string[] = [
  ...Object.values(WARZONE_PISTOL_CLIPS),
  ...Object.values(WARZONE_RIFLE_CLIPS),
];

export const WARZONE_LOOP_ONCE_CLIPS = new Set<string>([
  WARZONE_PISTOL_CLIPS.jumpIdle,
  WARZONE_PISTOL_CLIPS.jumpRun,
  WARZONE_RIFLE_CLIPS.turnLeft,
  WARZONE_RIFLE_CLIPS.turnRight,
  WARZONE_RIFLE_CLIPS.jumpUp,
  WARZONE_RIFLE_CLIPS.jumpDown,
  WARZONE_RIFLE_CLIPS.deathFront,
  WARZONE_RIFLE_CLIPS.deathRight,
  WARZONE_RIFLE_CLIPS.deathBackHeadshot,
]);

export function isWarzoneRifleClassWeapon(weaponId: WarzoneLocomotionWeaponId): boolean {
  return (
    weaponId === 'rifle' ||
    weaponId === 'laser' ||
    weaponId === 'gatling' ||
    weaponId === 'bazooka'
  );
}

/**
 * Quantizes local movement vector `(forwardDir, strafeDir)` into one of 8 compass
 * directions (45° sectors) for smooth 8-way Rifle locomotion.
 * `strafeDir < 0` is character-left, `strafeDir > 0` is character-right.
 */
export function quantizeWarzoneEightWayDirection(
  forwardDir: number,
  strafeDir: number,
): WarzoneEightWayDirection {
  const len = Math.hypot(forwardDir, strafeDir);
  if (len < 1e-4) return 'forward';
  const angle = Math.atan2(strafeDir, forwardDir); // 0 = forward, +pi/2 = right, -pi/2 = left, +/-pi = backward
  const sector = Math.round(angle / (Math.PI / 4));
  switch (sector) {
    case 0:
      return 'forward';
    case 1:
      return 'forward_right';
    case 2:
      return 'right';
    case 3:
      return 'backward_right';
    case -1:
      return 'forward_left';
    case -2:
      return 'left';
    case -3:
      return 'backward_left';
    default:
      return 'backward';
  }
}

function pickFirstAvailable(
  hasClip: (clipName: string) => boolean,
  candidates: readonly string[],
): string | null {
  for (const name of candidates) {
    if (hasClip(name)) return name;
  }
  return null;
}

/**
 * Resolves the exact Warzone Pistol or Rifle locomotion clip.
 * Returns `null` whenever `isWarzoneMode` is `false`, carrying a crate, unarmed/fishing,
 * or when no matching Warzone clip is present on the controller yet.
 */
export function resolveWarzoneWeaponLocomotionClip(
  input: WarzoneWeaponLocomotionInput,
): WarzoneWeaponClipSelection | null {
  // Hard Warzone-only guard: never apply combat pistol/rifle locomotion in City / Safezone / Indoors.
  if (!input.isWarzoneMode) return null;

  const { weaponId, hasClip } = input;
  const isPistol = weaponId === 'pistol';
  const isRifleClass = isWarzoneRifleClassWeapon(weaponId);

  // Warzone death clips from the Rifle 8-Way pack (usable for any Warzone armed/unarmed fatality)
  if (!input.isAlive) {
    const deathClip =
      input.deathVariant === 'back_headshot'
        ? pickFirstAvailable(hasClip, [
            WARZONE_RIFLE_CLIPS.deathBackHeadshot,
            'death_from_back_headshot.001',
          ])
        : input.deathVariant === 'right'
          ? pickFirstAvailable(hasClip, [WARZONE_RIFLE_CLIPS.deathRight, 'death_from_right.001'])
          : pickFirstAvailable(hasClip, [WARZONE_RIFLE_CLIPS.deathFront, 'dying.001']);
    return deathClip ? { clipName: deathClip, timeScale: 1.0 } : null;
  }

  if (input.carryingCrate || (!isPistol && !isRifleClass)) {
    return null;
  }

  // ===========================================================================
  // 1. PISTOL HANDGUN LOCOMOTION PACK (Warzone + Pistol equipped)
  // ===========================================================================
  if (isPistol) {
    if (input.jumpOffset > 0.05) {
      const jumpClip = input.isAirborneMovingTakeoff ?? input.isMoving
        ? pickFirstAvailable(hasClip, [
            WARZONE_PISTOL_CLIPS.jumpRun,
            WARZONE_PISTOL_CLIPS.jumpIdle,
            'pistol_jump.001',
          ])
        : pickFirstAvailable(hasClip, [
            WARZONE_PISTOL_CLIPS.jumpIdle,
            WARZONE_PISTOL_CLIPS.jumpRun,
            'pistol_jump.001',
          ]);
      return jumpClip ? { clipName: jumpClip, timeScale: 1.05 } : null;
    }

    if (input.isMoving) {
      const isWalkGait =
        input.forceLocomotionGait === 'walk'
          ? true
          : input.forceLocomotionGait === 'run'
            ? false
            : input.moveSpeed > 0 && input.moveSpeed < 4.4;

      const dir = quantizeWarzoneEightWayDirection(input.forwardDir, input.strafeDir);
      let candidates: string[];
      if (dir === 'left') {
        candidates = [
          WARZONE_PISTOL_CLIPS.strafeLeft,
          'pistol_strafe_left.001',
          isWalkGait ? WARZONE_PISTOL_CLIPS.walk : WARZONE_PISTOL_CLIPS.run,
        ];
      } else if (dir === 'right') {
        candidates = [
          WARZONE_PISTOL_CLIPS.strafeRight,
          'pistol_strafe_right.001',
          isWalkGait ? WARZONE_PISTOL_CLIPS.walk : WARZONE_PISTOL_CLIPS.run,
        ];
      } else if (dir === 'backward') {
        candidates = isWalkGait
          ? [
              WARZONE_PISTOL_CLIPS.walkBackward,
              'pistol_walk_backward.001',
              WARZONE_PISTOL_CLIPS.runBackward,
              'pistol_run_backward.001',
            ]
          : [
              WARZONE_PISTOL_CLIPS.runBackward,
              'pistol_run_backward.001',
              WARZONE_PISTOL_CLIPS.walkBackward,
            ];
      } else if (dir === 'backward_left') {
        candidates = isWalkGait
          ? [
              WARZONE_PISTOL_CLIPS.walkBackwardArcLeft,
              'pistol_walk_backward_arc.001',
              WARZONE_PISTOL_CLIPS.walkBackward,
            ]
          : [
              WARZONE_PISTOL_CLIPS.runBackwardArcLeft,
              'pistol_run_backward_arc.001',
              WARZONE_PISTOL_CLIPS.runBackward,
            ];
      } else if (dir === 'backward_right') {
        candidates = isWalkGait
          ? [
              WARZONE_PISTOL_CLIPS.walkBackwardArcRight,
              'pistol_walk_backward_arc.001',
              WARZONE_PISTOL_CLIPS.walkBackward,
            ]
          : [
              WARZONE_PISTOL_CLIPS.runBackwardArcRight,
              'pistol_run_backward_arc.001',
              WARZONE_PISTOL_CLIPS.runBackward,
            ];
      } else if (dir === 'forward_left') {
        candidates = isWalkGait
          ? [WARZONE_PISTOL_CLIPS.walkArcLeft, 'pistol_walk_arc.001', WARZONE_PISTOL_CLIPS.walk]
          : [WARZONE_PISTOL_CLIPS.runArcLeft, 'pistol_run_arc.001', WARZONE_PISTOL_CLIPS.run];
      } else if (dir === 'forward_right') {
        candidates = isWalkGait
          ? [WARZONE_PISTOL_CLIPS.walkArcRight, 'pistol_walk_arc.001', WARZONE_PISTOL_CLIPS.walk]
          : [WARZONE_PISTOL_CLIPS.runArcRight, 'pistol_run_arc.001', WARZONE_PISTOL_CLIPS.run];
      } else {
        candidates = isWalkGait
          ? [
              WARZONE_PISTOL_CLIPS.walk,
              'pistol_walk.001',
              WARZONE_PISTOL_CLIPS.run,
              'pistol_run.001',
            ]
          : [
              WARZONE_PISTOL_CLIPS.run,
              'pistol_run.001',
              WARZONE_PISTOL_CLIPS.walk,
              'pistol_walk.001',
            ];
      }
      const chosen = pickFirstAvailable(hasClip, candidates);
      if (chosen) {
        const speedBoostScale = !isWalkGait && input.moveSpeed >= 6.8 ? 1.12 : 1.0;
        return { clipName: chosen, timeScale: speedBoostScale };
      }
      return null;
    }

    const idleClip = pickFirstAvailable(hasClip, [
      WARZONE_PISTOL_CLIPS.idle,
      'pistol_idle.001',
      WARZONE_PISTOL_CLIPS.kneelingIdle,
      'pistol_kneeling_idle.001',
    ]);
    return idleClip ? { clipName: idleClip, timeScale: 1.0 } : null;
  }

  // ===========================================================================
  // 2. RIFLE 8-WAY LOCOMOTION PACK (Warzone + Rifle / Heavy Firearm equipped)
  // ===========================================================================
  if (input.jumpOffset > 0.05) {
    if (input.isAscending) {
      const upClip = pickFirstAvailable(hasClip, [WARZONE_RIFLE_CLIPS.jumpUp, 'jump_up.001']);
      if (upClip) return { clipName: upClip, timeScale: 1.0 };
    }
    if (input.jumpOffset > 0.45 && hasClip(WARZONE_RIFLE_CLIPS.jumpLoop)) {
      return { clipName: WARZONE_RIFLE_CLIPS.jumpLoop, timeScale: 1.0 };
    }
    const downClip = pickFirstAvailable(hasClip, [
      WARZONE_RIFLE_CLIPS.jumpDown,
      'jumping_down.001',
      WARZONE_RIFLE_CLIPS.jumpUp,
      'jump_up.001',
    ]);
    return downClip ? { clipName: downClip, timeScale: 1.0 } : null;
  }

  if (input.landRecoveryTimer > 0 && !input.isMoving) {
    const landClip = pickFirstAvailable(hasClip, [
      WARZONE_RIFLE_CLIPS.jumpDown,
      'jumping_down.001',
    ]);
    if (landClip) return { clipName: landClip, timeScale: 1.15 };
  }

  if (input.isMoving) {
    const gait: 'walk' | 'run' | 'sprint' =
      input.forceLocomotionGait === 'walk'
        ? 'walk'
        : input.forceLocomotionGait === 'run'
          ? input.moveSpeed >= 6.4
            ? 'sprint'
            : 'run'
          : input.moveSpeed >= 6.4
            ? 'sprint'
            : input.moveSpeed > 0 && input.moveSpeed < 4.3
              ? 'walk'
              : 'run';

    const dir = quantizeWarzoneEightWayDirection(input.forwardDir, input.strafeDir);
    const wzPrimary = `wz_rifle_${gait}_${dir}.001`;
    const wzRunFallback = `wz_rifle_run_${dir}.001`;
    const wzForwardFallback = `wz_rifle_${gait}_forward.001`;
    const legacyFallbacks: string[] =
      gait === 'sprint'
        ? [`sprint_${dir}.001`, 'sprint_forward.001', 'run_rifle.001']
        : gait === 'walk'
          ? [`walk_${dir}.001`, 'run_rifle.001']
          : [`run_${dir}.001`, 'run_rifle.001'];

    const chosen = pickFirstAvailable(hasClip, [
      wzPrimary,
      wzRunFallback,
      wzForwardFallback,
      WARZONE_RIFLE_CLIPS.runForward,
      ...legacyFallbacks,
    ]);
    return chosen ? { clipName: chosen, timeScale: 1.0 } : null;
  }

  if (input.turnInPlaceTimer > 0) {
    const turnClip =
      input.deltaYaw >= 0
        ? pickFirstAvailable(hasClip, [
            WARZONE_RIFLE_CLIPS.turnLeft,
            'rifle_turn_left.001',
            WARZONE_RIFLE_CLIPS.turnRight,
            'rifle_turn.001',
          ])
        : pickFirstAvailable(hasClip, [
            WARZONE_RIFLE_CLIPS.turnRight,
            'rifle_turn.001',
            WARZONE_RIFLE_CLIPS.turnLeft,
            'rifle_turn_left.001',
          ]);
    if (turnClip) return { clipName: turnClip, timeScale: 1.2 };
  }

  if (input.firingAnimTimer > 0 || input.combatAimTimer > 0) {
    const aimIdle = pickFirstAvailable(hasClip, [
      WARZONE_RIFLE_CLIPS.idleAiming,
      'rifle_aiming_idle.001',
      WARZONE_RIFLE_CLIPS.idle,
      'rifle_idle.001',
    ]);
    if (aimIdle) return { clipName: aimIdle, timeScale: 1.0 };
  }

  const idleClip = pickFirstAvailable(hasClip, [
    WARZONE_RIFLE_CLIPS.idle,
    'rifle_idle.001',
    WARZONE_RIFLE_CLIPS.idleAiming,
    'rifle_aiming_idle.001',
  ]);
  return idleClip ? { clipName: idleClip, timeScale: 1.0 } : null;
}
