export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type DistrictFlyoverPhase = 'lift_and_glide' | 'orbit_pavilions' | 'return_to_player';

export interface DistrictFlyoverFrame {
  done: boolean;
  progress01: number;
  phase: DistrictFlyoverPhase;
  caption: string;
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
}

/** Total cinematic flyover duration from West Plaza cubes -> Twin Flagship Pavilions (N-01 & N-02) -> return */
export const DISTRICT_FLYOVER_DURATION_SEC = 6.8;

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates a smooth 3-phase cinematic camera flyover that lifts from the player's
 * live camera in West Plaza, glides north-east to showcase CoinGecko RWA Pavilion (Lot N-01),
 * sweeps across the lively festive South Promenade & Courtyard Arch to Solana Flagship Store
 * (Lot N-02 on Central Avenue), and smoothly returns right back to the player before Hana approaches.
 */
export function evaluateDistrictFlyoverFrame(
  elapsedSec: number,
  startCamPos: Vec3Like,
  startLookAt: Vec3Like,
  startFov = 54,
): DistrictFlyoverFrame {
  const rawProgress = clamp01(elapsedSec / DISTRICT_FLYOVER_DURATION_SEC);
  const done = elapsedSec >= DISTRICT_FLYOVER_DURATION_SEC;

  // Showcase anchor centered on the South Promenade between N-01 (-40, -70.33) & N-02 (-20, -70.33)
  const midX = -30.0;
  const midZ = -69.5;

  // Orbit start point (south-west front-quarter approach showcasing CoinGecko N-01 Glass Corner 3-Story first)
  const orbitStartCam: Vec3Like = { x: -62.5, y: 14.2, z: -49.5 };
  const orbitStartLook: Vec3Like = { x: -39.5, y: 8.2, z: -69.5 };

  // Orbit end point (south-east sweeping vantage showcasing Solana N-02 Canopy Storefront & Central Ave entrance)
  const orbitEndCam: Vec3Like = { x: 4.5, y: 14.6, z: -50.0 };
  const orbitEndLook: Vec3Like = { x: -20.5, y: 8.0, z: -69.5 };

  if (rawProgress < 0.24) {
    // Phase 1: Lift smoothly from player camera over West Plaza toward Block-NW South-West corner
    const t = smootherstep(rawProgress / 0.24);
    const arcLiftY = Math.sin(t * Math.PI) * 5.8;
    return {
      done: false,
      progress01: rawProgress,
      phase: 'lift_and_glide',
      caption: 'Soaring to the CoinGecko × Solana District — Lots N-01 & N-02',
      camX: lerp(startCamPos.x, orbitStartCam.x, t),
      camY: lerp(startCamPos.y, orbitStartCam.y, t) + arcLiftY,
      camZ: lerp(startCamPos.z, orbitStartCam.z, t),
      lookX: lerp(startLookAt.x, orbitStartLook.x, t),
      lookY: lerp(startLookAt.y, orbitStartLook.y, t),
      lookZ: lerp(startLookAt.z, orbitStartLook.z, t),
      fov: lerp(startFov, 50, t),
    };
  }

  if (rawProgress < 0.76) {
    // Phase 2: Wide cinematic southern promenade arc sweeping from CoinGecko N-01 -> Gateway Arch -> Solana N-02
    const localT = (rawProgress - 0.24) / 0.52;
    const e = smootherstep(localT);

    // Sweeps along a smooth southern arc around (-30, -69.5) from West-South-West to East-South-East
    const angle = lerp(-0.98, 0.98, e);
    const radiusX = 35.5;
    const radiusZ = 27.5 + Math.sin(e * Math.PI) * 2.5;
    const camX = midX + Math.sin(angle) * radiusX;
    const camZ = midZ + Math.cos(angle) * radiusZ;
    const camY = 13.8 + Math.sin(e * Math.PI) * 2.2;

    const lookX = lerp(-39.5, -20.5, e);
    const lookY = 8.1 + Math.sin(e * Math.PI) * 0.9;
    const lookZ = -69.5;

    const caption =
      localT < 0.44
        ? 'Lot N-01 · CoinGecko RWA & Digital Market Pavilion (Live Market Feed)'
        : localT < 0.62
          ? 'CoinGecko × Solana Consumer Expo Courtyard & Promenade'
          : 'Lot N-02 · Solana Flagship Store (Pay with Any Token · Settle USDC)';

    return {
      done: false,
      progress01: rawProgress,
      phase: 'orbit_pavilions',
      caption,
      camX,
      camY,
      camZ,
      lookX,
      lookY,
      lookZ,
      fov: 50,
    };
  }

  // Phase 3: Smooth return glide back to the player's camera at West Plaza
  const t = smootherstep((rawProgress - 0.76) / 0.24);
  const returnArcY = Math.sin(t * Math.PI) * 5.2;
  return {
    done,
    progress01: rawProgress,
    phase: 'return_to_player',
    caption: 'Returning to West Plaza — Hana is coming over to guide you',
    camX: lerp(orbitEndCam.x, startCamPos.x, t),
    camY: lerp(orbitEndCam.y, startCamPos.y, t) + returnArcY,
    camZ: lerp(orbitEndCam.z, startCamPos.z, t),
    lookX: lerp(orbitEndLook.x, startLookAt.x, t),
    lookY: lerp(orbitEndLook.y, startLookAt.y, t),
    lookZ: lerp(orbitEndLook.z, startLookAt.z, t),
    fov: lerp(50, startFov, t),
  };
}

export type DistrictNarrationStepId = 'showcase_lots' | 'rent_and_buy_system';

export type DistrictFlyoverInteractivePhase =
  | 'lift_and_glide'
  | 'narrating'
  | 'swoop_to_catalog'
  | 'catalog_preview'
  | 'return_to_player';

export interface DistrictNarrationStep {
  id: DistrictNarrationStepId;
  lotTag: string;
  title: string;
  body: string;
  ctaLabel: string;
  baseCam: Vec3Like;
  baseLook: Vec3Like;
  fov: number;
  driftX: number;
  driftY: number;
  driftZ: number;
  driftSpeed: number;
}

export interface CameraPose {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
}

/** Smooth lift-in duration from West Plaza player camera to Beat 0 overview */
export const DISTRICT_NARRATION_LIFT_SEC = 1.5;
/** Smooth glide duration between consecutive Hana narration beats */
export const DISTRICT_NARRATION_STEP_TRANSITION_SEC = 1.45;
/** Smooth downward camera swoop toward the sidewalk lot rental kiosk / radial interaction */
export const DISTRICT_NARRATION_CATALOG_SWOOP_SEC = 1.15;
/** Auto-preview duration for Stage 1 (West Plaza Shop Buildings Catalog) before advancing */
export const DISTRICT_NARRATION_SHOP_CATALOG_PREVIEW_SEC = 3.8;
/** Auto-preview duration for Stage 2 (Building's own Storefront & Catalog modal) before closing */
export const DISTRICT_NARRATION_STOREFRONT_PREVIEW_SEC = 4.4;
/** Fallback ceiling in the 3D loop covering both auto-preview stages before returning */
export const DISTRICT_NARRATION_CATALOG_PREVIEW_SEC = 10.5;
/** Smooth return glide duration from the district back to West Plaza */
export const DISTRICT_NARRATION_RETURN_SEC = 1.55;

/** Ground-level camera pose diving toward Lot N-06's glowing sidewalk rental kiosk & radial interaction */
export const DISTRICT_CATALOG_SWOOP_TARGET_POSE: CameraPose = {
  camX: -3.8,
  camY: 3.6,
  camZ: -83.8,
  lookX: -8.95,
  lookY: 1.85,
  lookZ: -90.33,
  fov: 46,
};

/** Smooth glide timings for West Plaza Hero Cubes -> nearby West Plaza DEX/Transit Kiosk showcase */
export const WEST_PLAZA_KIOSK_GLIDE_SEC = 1.05;
export const WEST_PLAZA_KIOSK_HOLD_SEC = 0.32;
export const WEST_PLAZA_KIOSK_RETURN_SEC = 0.8;

/** Close-up hero pose framing the nearby West Plaza black DEX/Transit Kiosk (-88.80, 2.5, -9.4, facing -X) */
export const WEST_PLAZA_KIOSK_DEX_POSE: CameraPose = {
  camX: -94.2,
  camY: 4.55,
  camZ: -6.4,
  lookX: -88.8,
  lookY: 3.95,
  lookZ: -9.4,
  fov: 44,
};

export const DISTRICT_CINEMATIC_NARRATION_STEPS: readonly DistrictNarrationStep[] = [
  {
    id: 'showcase_lots',
    lotTag: 'Showcase Lots · N-01 & N-02',
    title: "What's New · Commercial Shop Lots",
    body: "Welcome to Cerria's new Commercial District! Lots N-01 (CoinGecko) and N-02 (Solana) are live showcase examples of how players and brands can open custom 3D shops with their own billboards.",
    ctaLabel: 'Next',
    // Exact elevated 36-deg architectural diorama angle (fov 42, matching computeCityRentalLotFrontCameraPose on Lot N-01)
    // Shows CoinGecko's live rooftop ticker, corner glass front, solar roof, entrance mat, kiosk, North mural, and Solana behind
    baseCam: { x: -67.4, y: 25.4, z: -83.4 },
    baseLook: { x: -40.0, y: 3.4, z: -70.33 },
    fov: 42,
    driftX: 1.6,
    driftY: 0.35,
    driftZ: 1.4,
    driftSpeed: 0.3,
  },
  {
    id: 'rent_and_buy_system',
    lotTag: 'Rent Lot & Buy Building',
    title: 'Rent a Lot & Buy Your Shop Building',
    body: 'Rent any open 20×20m lot right at its sidewalk kiosk, then buy your 3D Shop Building—Glass Corner, Canopy Storefront, or Brick Block—at my West Plaza Commercial Hub, priced live in SOL via CoinGecko.',
    ctaLabel: 'Preview Catalog',
    // Mirrored elevated 36-deg architectural diorama angle (fov 42) on Central Avenue framing Solana Lot N-02 front canopy + open Lot N-06 & kiosk
    baseCam: { x: 7.4, y: 25.4, z: -57.3 },
    baseLook: { x: -20.0, y: 3.4, z: -74.0 },
    fov: 42,
    driftX: 1.6,
    driftY: 0.35,
    driftZ: 1.4,
    driftSpeed: 0.3,
  },
];

/**
 * Computes the gentle live-orbiting camera pose for a given Hana narration beat.
 * Keeps the buildings heroically framed in the upper-middle viewport above Hana's speech bubble.
 */
export function evaluateDistrictNarrationBeatPose(
  stepIndex: number,
  beatElapsedSec: number,
): CameraPose {
  const clampedIdx = Math.max(
    0,
    Math.min(DISTRICT_CINEMATIC_NARRATION_STEPS.length - 1, Math.floor(stepIndex)),
  );
  const step = DISTRICT_CINEMATIC_NARRATION_STEPS[clampedIdx];
  const t = Math.max(0, beatElapsedSec);
  const phase = t * step.driftSpeed;
  return {
    camX: step.baseCam.x + Math.sin(phase) * step.driftX,
    camY: step.baseCam.y + Math.sin(phase * 1.35) * step.driftY,
    camZ: step.baseCam.z + (Math.cos(phase) - 1) * step.driftZ,
    lookX: step.baseLook.x,
    lookY: step.baseLook.y,
    lookZ: step.baseLook.z,
    fov: step.fov,
  };
}

/**
 * Smoothly interpolates between two camera poses with an optional upward cinematic arc.
 */
export function interpolateDistrictCameraPose(
  from: CameraPose,
  to: CameraPose,
  progress01: number,
  arcLiftY = 0,
): CameraPose {
  const e = smootherstep(progress01);
  const lift = Math.sin(e * Math.PI) * arcLiftY;
  return {
    camX: lerp(from.camX, to.camX, e),
    camY: lerp(from.camY, to.camY, e) + lift,
    camZ: lerp(from.camZ, to.camZ, e),
    lookX: lerp(from.lookX, to.lookX, e),
    lookY: lerp(from.lookY, to.lookY, e),
    lookZ: lerp(from.lookZ, to.lookZ, e),
    fov: lerp(from.fov, to.fov, e),
  };
}

