import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BlitzWindUniforms } from './cerriaShadersAndAssets';
import { computeInstancedBoundingVolumes } from './cerriaHubRenderOptimizer';
import {
  evaluateCoastalHillRoadSample,
  evaluateHillVillaPlateauSdf,
  evaluateSwHillDirtTrailSample,
} from './cerriaCoastalHillsRules';
import {
  evaluateEmbankmentTierOffsets,
  getBaseProceduralGroundElevation,
} from './cerriaPlanetCurvature';
import {
  createProceduralTreePrototype,
  type ProceduralTreePrototype,
  type ProceduralTreeSpecies,
} from './cerriaProceduralTreeEngine';

/**
 * Sky-matching daylight horizon fog color (#bae2ff) for Linear `THREE.Fog`.
 * Matches `AnimeSkyDome`'s horizon band so distant terrain, hills, and treelines
 * dissolve seamlessly into the sky without `FogExp2` or post-processing passes.
 */
export const HORIZON_CLEAR_FOG_COLOR_HEX = 0xbae2ff;
export const HORIZON_CLEAR_FOG_COLOR_CSS = '#bae2ff';

export const HORIZON_BACKDROP_DRAW_CALL_LIMIT = 11;

export const HORIZON_FAR_CLIP_BUFFERS = {
  gameplay: 32,
  seated: 20,
  portrait: 20,
  city_overview: 45,
  city_district: 34,
  park_view: 36,
  landing_tour: 40,
  showcase: 40,
  full_map_overview: 200,
  indoor: 40,
} as const;

export type HorizonCameraViewMode = keyof typeof HORIZON_FAR_CLIP_BUFFERS;

export function isPortraitLikeHorizonMode(mode: HorizonCameraViewMode): boolean {
  return mode === 'seated' || mode === 'portrait';
}

export interface HorizonFogCalibrationInput {
  mode: HorizonCameraViewMode;
  cameraDistanceM?: number;
  cameraHeightM?: number;
  fovDeg?: number;
  isSoftwareGl?: boolean;
}

export interface HorizonFogCalibrationResult {
  fogEnabled: boolean;
  fogColorHex: number;
  fogNear: number;
  fogFar: number;
  farClipBuffer: number;
  cameraFar: number;
}

export interface HorizonOptimizerSceneState {
  mode: HorizonCameraViewMode;
  baseNear: number;
  baseFar: number;
  targetNear: number;
  targetFar: number;
  effectiveNear: number;
  effectiveFar: number;
  farClipBuffer: number;
  cameraFar: number;
  isPortraitLike: boolean;
}

export interface HorizonCliffBackdropOptions {
  isSoftwareGl?: boolean;
  leafMaskTexture?: THREE.Texture | null;
  windUniforms?: BlitzWindUniforms | null;
}

export interface HorizonCliffBackdropHandle {
  group: THREE.Group;
  hillMoundsMesh: THREE.InstancedMesh;
  treeCanopiesMesh: THREE.InstancedMesh;
  treeTrunksMesh: THREE.InstancedMesh;
  hiddenForestTreeMeshes: readonly THREE.InstancedMesh[];
  instancedMeshes: readonly THREE.InstancedMesh[];
  treeCoords: ReadonlyArray<{ x: number; z: number; scale: number }>;
  getDrawCallCount(): number;
  setLeafMaskTexture(tex: THREE.Texture | null | undefined): void;
  dispose(): void;
}

const HORIZON_FOG_SKIP_OBJECT_NAMES = new Set<string>([
  'AnimeSkyDome',
  'AnimeHorizonCloudRingInstanced',
  'AnimeSkySparkles',
  'HouseInteriorRoomGroup',
  'BotanicalGlasshouseCafeInterior',
  'GrandCasinoInterior',
]);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the exact Three.js Linear `THREE.Fog` blend factor (`smoothstep(near, far, depth)`).
 */
export function evaluateHorizonLinearFogFactor(
  viewDepthM: number,
  fogNear: number,
  fogFar: number,
): number {
  return smoothstep(fogNear, fogFar, viewDepthM);
}

/**
 * Pure Linear `THREE.Fog` + `camera.far` calibration across Gameplay, Seated,
 * `#kota` City Overview, District Views, Park Views, and Indoor/Overview modes.
 *
 * Design invariants:
 * - Keeps active city roads, Central Botanical Park, Plaza, Tennis, and Grand Casino crisp (`< near`).
 * - Places `far` across the outer West plateau behind Tennis/Plaza/Casino so the outer edge
 *   dissolves into `#bae2ff` horizon sky instead of showing a sharp flat cutoff.
 * - Aligns `camera.far === fog.far + farClipBuffer` when outdoor fog is active, eliminating
 *   900-1000m GPU overdraw without post-processing.
 */
export function evaluateHorizonFogAndFarClip(
  input: HorizonFogCalibrationInput,
): HorizonFogCalibrationResult {
  const buffer = HORIZON_FAR_CLIP_BUFFERS[input.mode];
  const fovDeg = input.fovDeg ?? 42;
  const heightM = Math.max(0, input.cameraHeightM ?? 12);

  if (input.mode === 'full_map_overview') {
    return {
      fogEnabled: false,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear: 5000,
      fogFar: 6000,
      farClipBuffer: buffer,
      cameraFar: 800,
    };
  }

  if (input.mode === 'showcase') {
    return {
      fogEnabled: false,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear: 5000,
      fogFar: 6000,
      farClipBuffer: buffer,
      cameraFar: 260,
    };
  }

  if (input.mode === 'indoor') {
    // Push linear fog far beyond indoor room bounds instead of nulling `scene.fog`,
    // avoiding WebGL shader recompilation stalls when entering/exiting buildings.
    return {
      fogEnabled: false,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear: 5000,
      fogFar: 6000,
      farClipBuffer: buffer,
      cameraFar: 180,
    };
  }

  if (input.mode === 'city_overview') {
    const dist = clamp(input.cameraDistanceM ?? 138, 42, 215);
    const fogNear = Math.round(clamp(dist * 1.38, 84, 278));
    const fogFar = Math.round(Math.max(fogNear + 48, clamp(dist * 1.98, 138, 395)));
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  if (input.mode === 'city_district') {
    const dist = clamp(input.cameraDistanceM ?? 52, 20, 110);
    const fogNear = Math.round(clamp(dist * 1.25, 58, 118));
    const fogFar = Math.round(Math.max(fogNear + 34, clamp(dist * 1.95 + 16, 102, 195)));
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  if (input.mode === 'park_view') {
    const fogNear = 76;
    const fogFar = 132;
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  if (input.mode === 'landing_tour') {
    const fogNear = 140;
    const fogFar = 240;
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  if (input.mode === 'seated') {
    const fogNear = 30;
    const fogFar = 82;
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  if (input.mode === 'portrait') {
    const fogNear = 28;
    const fogFar = 78;
    return {
      fogEnabled: true,
      fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
      fogNear,
      fogFar,
      farClipBuffer: buffer,
      cameraFar: fogFar + buffer,
    };
  }

  // Gameplay outdoor view (eye-level / follow / drive / plane / ortho18)
  const altLift = Math.max(0, (heightM - 26) * 2.2);
  const orthoBoost = fovDeg <= 22 ? 40 : 0;
  const fogNear = Math.round(74 + altLift * 0.65 + orthoBoost);
  const fogFar = Math.round(Math.max(fogNear + 44, 132 + altLift + orthoBoost * 1.4));
  return {
    fogEnabled: true,
    fogColorHex: HORIZON_CLEAR_FOG_COLOR_HEX,
    fogNear,
    fogFar,
    farClipBuffer: buffer,
    cameraFar: fogFar + buffer,
  };
}

/**
 * Applies Linear `THREE.Fog` and synchronized `camera.far` to a live Three.js Scene/Camera.
 * Composes cleanly with `@dynamiccuaca`'s `scene.userData.weatherEnvState`:
 * - Never overwrites dynamic weather fog colors (`malam`/`senja`/`fajar`/`hujan`/`kabut`).
 * - Preserves weather fog compression during `kabut`/`hujan` while keeping `camera.far === fog.far + buffer`.
 * - Calls `camera.updateProjectionMatrix()` strictly when `camera.fov` or `camera.far` changes.
 */
export function syncSceneHorizonFogAndFarClip(params: {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  mode: HorizonCameraViewMode;
  cameraDistanceM?: number;
  cameraHeightM?: number;
  targetFovDeg?: number;
  isSoftwareGl?: boolean;
  dtSec?: number;
}): HorizonFogCalibrationResult {
  const { scene, camera, mode } = params;
  const cal = evaluateHorizonFogAndFarClip({
    mode,
    cameraDistanceM: params.cameraDistanceM,
    cameraHeightM: params.cameraHeightM,
    fovDeg: params.targetFovDeg ?? camera.fov,
    isSoftwareGl: params.isSoftwareGl,
  });

  const prevState = scene.userData?.horizonOptimizerState as
    | HorizonOptimizerSceneState
    | undefined;
  let smoothedBaseNear = cal.fogNear;
  let smoothedBaseFar = cal.fogFar;
  const canSmoothOutdoor =
    cal.fogEnabled &&
    params.dtSec !== undefined &&
    params.dtSec > 0 &&
    prevState !== undefined &&
    prevState.baseFar > 1 &&
    prevState.baseFar < 2000 &&
    prevState.baseNear < prevState.baseFar &&
    prevState.mode !== 'indoor' &&
    prevState.mode !== 'showcase' &&
    prevState.mode !== 'full_map_overview';

  if (canSmoothOutdoor && prevState) {
    const alpha = 1 - Math.exp(-clamp(params.dtSec!, 0, 0.05) * 6.5);
    smoothedBaseNear =
      Math.abs(cal.fogNear - prevState.baseNear) < 0.2
        ? cal.fogNear
        : prevState.baseNear + (cal.fogNear - prevState.baseNear) * alpha;
    smoothedBaseFar =
      Math.abs(cal.fogFar - prevState.baseFar) < 0.2
        ? cal.fogFar
        : prevState.baseFar + (cal.fogFar - prevState.baseFar) * alpha;
  }

  const weatherState = scene.userData?.weatherEnvState as
    | { fogFactor01?: number; rainFactor01?: number }
    | undefined;
  const isWeatherCompressing = Boolean(
    weatherState &&
      ((weatherState.fogFactor01 ?? 0) > 0.01 || (weatherState.rainFactor01 ?? 0) > 0.01),
  );

  let effectiveNear = smoothedBaseNear;
  let effectiveFar = smoothedBaseFar;

  if (mode === 'full_map_overview' || mode === 'showcase') {
    if (scene.fog !== null) {
      scene.fog = null;
    }
  } else if (mode === 'indoor') {
    if (!(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog(cal.fogColorHex, cal.fogNear, cal.fogFar);
    } else {
      scene.fog.near = cal.fogNear;
      scene.fog.far = cal.fogFar;
    }
  } else {
    if (!(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog(cal.fogColorHex, smoothedBaseNear, smoothedBaseFar);
    } else if (!isWeatherCompressing) {
      scene.fog.near = smoothedBaseNear;
      scene.fog.far = smoothedBaseFar;
      if (!weatherState) {
        scene.fog.color.setHex(cal.fogColorHex);
      }
    }
    if (isWeatherCompressing && scene.fog instanceof THREE.Fog) {
      effectiveNear = Math.min(smoothedBaseNear, scene.fog.near);
      effectiveFar =
        scene.fog.far > 20 && scene.fog.far < 2000
          ? Math.min(smoothedBaseFar, scene.fog.far)
          : smoothedBaseFar;
    }
  }

  const targetCameraFar = cal.fogEnabled ? effectiveFar + cal.farClipBuffer : cal.cameraFar;
  let projChanged = false;
  if (params.targetFovDeg !== undefined && Math.abs(camera.fov - params.targetFovDeg) > 0.02) {
    camera.fov = params.targetFovDeg;
    projChanged = true;
  }
  const isSettled = smoothedBaseFar === cal.fogFar && smoothedBaseNear === cal.fogNear;
  const farThreshold =
    params.dtSec !== undefined && params.dtSec > 0 ? (isSettled ? 0.05 : 0.5) : 0.25;
  if (Math.abs(camera.far - targetCameraFar) > farThreshold) {
    camera.far = targetCameraFar;
    projChanged = true;
  }
  if (projChanged) {
    camera.updateProjectionMatrix();
  }

  const optimizerState: HorizonOptimizerSceneState = {
    mode,
    baseNear: smoothedBaseNear,
    baseFar: smoothedBaseFar,
    targetNear: cal.fogNear,
    targetFar: cal.fogFar,
    effectiveNear,
    effectiveFar,
    farClipBuffer: cal.farClipBuffer,
    cameraFar: targetCameraFar,
    isPortraitLike: isPortraitLikeHorizonMode(mode),
  };
  scene.userData.horizonOptimizerState = optimizerState;

  return {
    ...cal,
    fogNear: effectiveNear,
    fogFar: effectiveFar,
    cameraFar: targetCameraFar,
  };
}

/**
 * Sweeps outdoor map meshes and outlines to ensure `material.fog = true` while preserving
 * `fog = false` on sky domes, horizon cloud/sparkle effects, additive glow overlays, billboards,
 * and indoor room subtrees.
 */
export function enableSceneLinearFog(
  root: THREE.Object3D,
  options?: {
    skipObjectNames?: ReadonlySet<string>;
  },
): { updatedCount: number; totalVisited: number; skippedCount: number } {
  const extraSkips = options?.skipObjectNames;
  let updatedCount = 0;
  let totalVisited = 0;
  let skippedCount = 0;

  const visit = (node: THREE.Object3D) => {
    if (
      HORIZON_FOG_SKIP_OBJECT_NAMES.has(node.name) ||
      (extraSkips && extraSkips.has(node.name)) ||
      node.userData?.preserveFogFalse === true
    ) {
      skippedCount++;
      return;
    }

    const meshLike = node as THREE.Mesh;
    if (meshLike.material) {
      const mats = Array.isArray(meshLike.material) ? meshLike.material : [meshLike.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat) continue;
        totalVisited++;

        // Preserve fog: false on 2D UI billboards, additive light cones/halos, and explicit opt-outs.
        if (
          mat.depthTest === false ||
          mat.blending === THREE.AdditiveBlending ||
          mat.userData?.preserveFogFalse === true
        ) {
          skippedCount++;
          continue;
        }

        const shaderMat = mat as THREE.ShaderMaterial;
        if (shaderMat.isShaderMaterial) {
          const hasFogUniforms = Boolean(
            shaderMat.uniforms &&
              'fogNear' in shaderMat.uniforms &&
              'fogFar' in shaderMat.uniforms &&
              'fogColor' in shaderMat.uniforms,
          );
          if (!hasFogUniforms) {
            skippedCount++;
            continue;
          }
          if (!shaderMat.fog) {
            shaderMat.fog = true;
            shaderMat.needsUpdate = true;
            updatedCount++;
          }
          continue;
        }

        if ('fog' in mat && mat.fog !== true) {
          mat.fog = true;
          mat.needsUpdate = true;
          updatedCount++;
        }
      }
    }

    for (let c = 0; c < node.children.length; c++) {
      visit(node.children[c]);
    }
  };

  visit(root);
  return { updatedCount, totalVisited, skippedCount };
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridgeHash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function ridgeValueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);
  const a = ridgeHash2D(ix, iz);
  const b = ridgeHash2D(ix + 1, iz);
  const c = ridgeHash2D(ix, iz + 1);
  const d = ridgeHash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgeFbm2D(x: number, z: number): number {
  let sum = 0.0;
  let amp = 0.54;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    sum += ridgeValueNoise2D(x * freq, z * freq) * amp;
    // Rotate octave slightly to prevent axis-aligned terrain ridges
    const nx = x * 0.8 - z * 0.6 + 17.3;
    const nz = x * 0.6 + z * 0.8 - 11.7;
    x = nx;
    z = nz;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum;
}

interface HorizonRidgeSample {
  envelope: number;
  baseGroundY: number;
  ridgeOffsetY: number;
  surfaceY: number;
  valleyAO: number;
  farDepth01: number;
}

/**
 * Evaluates a continuous, domain-warped multi-octave sculpted terrain ridge wrapping
 * cleanly around the outer perimeter behind the upper ring road (West, NW, North, SW, South).
 * Zero overlapping sphere/dome blobs — rises organically from CurvedPlanetGround while staying
 * 100% clear of the upper asphalt road, Villa Plateaus, switchbacks, and East ocean.
 */
export function evaluateHorizonRidgeSample(x: number, z: number): HorizonRidgeSample {
  const az = Math.abs(z);
  const baseGroundY = getBaseProceduralGroundElevation(x, z);

  // Fast reject interior playable city & open east sea
  if (x > 92.0 || (x > -126.0 && az < 138.0)) {
    return {
      envelope: 0.0,
      baseGroundY,
      ridgeOffsetY: 0.0,
      surfaceY: baseGroundY,
      valleyAO: 1.0,
      farDepth01: 0.0,
    };
  }

  // Smooth exterior mask strictly OUTSIDE the upper ring road cut-bank & West Villa Plateau
  // (where CurvedPlanetGround is already flat at y = 11.6m -> zero sawtooth mesh-intersection seams!)
  const behindWestVilla = 1.0 - smoothstep(52.0, 62.0, az);
  const westOuterStart = -140.5 - behindWestVilla * 14.0; // -154.5 behind West Villa, -140.5 elsewhere
  const westExterior = smoothstep(westOuterStart, westOuterStart - 13.5, x);

  const eastSwitchbackShift = smoothstep(22.0, 38.0, x) * 3.5;
  const nsOuterStart = 156.0 + eastSwitchbackShift;
  const nsExterior = smoothstep(nsOuterStart, nsOuterStart + 12.5, az);

  // Sweeping NW/SW corner exterior strictly beyond curved highway cut-bank
  const nwCornerX = (x + 68.0) / 65.0;
  const nwCornerZ = (az - 82.0) / 68.5;
  const cornerRadial =
    x < -66.0 && az > 80.0 ? Math.hypot(Math.min(0.0, nwCornerX), Math.max(0.0, nwCornerZ)) : 0.0;
  const cornerExterior = smoothstep(1.06, 1.24, cornerRadial);

  const outsideLoop = Math.max(westExterior, Math.max(nsExterior, cornerExterior));
  if (outsideLoop <= 1e-4) {
    return {
      envelope: 0.0,
      baseGroundY,
      ridgeOffsetY: 0.0,
      surfaceY: baseGroundY,
      valleyAO: 1.0,
      farDepth01: 0.0,
    };
  }

  const roadDist = evaluateCoastalHillRoadSample(x, z).distToCenterM;
  const plateauSdf = evaluateHillVillaPlateauSdf(x, z);
  const roadClear = smoothstep(11.5, 23.0, roadDist);
  const plateauClear = smoothstep(4.0, 14.0, plateauSdf);
  const eastCoastFade = 1.0 - smoothstep(64.0, 88.0, x);
  const farOuterFade = 1.0 - smoothstep(206.0, 228.0, Math.max(-x, az));

  const envelope = outsideLoop * roadClear * plateauClear * eastCoastFade * farOuterFade;
  if (envelope <= 1e-4) {
    return {
      envelope: 0.0,
      baseGroundY,
      ridgeOffsetY: 0.0,
      surfaceY: baseGroundY,
      valleyAO: 1.0,
      farDepth01: 0.0,
    };
  }

  // Domain-warped organic ridge & valley topography (zero spherical domes or grid symmetry)
  const warpX = (ridgeFbm2D(x * 0.016 + 4.1, z * 0.016 - 2.7) - 0.5) * 18.0;
  const warpZ = (ridgeFbm2D(x * 0.016 - 9.3, z * 0.016 + 6.4) - 0.5) * 18.0;
  const wx = x + warpX;
  const wz = z + warpZ;

  // 1) Broad rolling mountain massif
  const broadSwell = ridgeFbm2D(wx * 0.015, wz * 0.015);
  // 2) Ridged multifractal crests & natural spurs/gullies
  const nRidge1 = ridgeValueNoise2D(wx * 0.026 + 13.7, wz * 0.026 - 8.2);
  const r1 = 1.0 - Math.abs(nRidge1 * 2.0 - 1.0);
  const nRidge2 = ridgeValueNoise2D(wx * 0.056 - 21.4, wz * 0.056 + 15.9);
  const r2 = 1.0 - Math.abs(nRidge2 * 2.0 - 1.0);
  const ridgeCrest = r1 * r1 * 0.68 + r2 * r2 * 0.32;
  // 3) Fine natural soil/rock micro-undulation
  const microRelief =
    (ridgeValueNoise2D(x * 0.12 + 3.2, z * 0.12 - 5.1) - 0.5) * 1.15 +
    (ridgeValueNoise2D(x * 0.25 - 7.8, z * 0.25 + 4.4) - 0.5) * 0.45;

  // Foothills emerge tangentially (C1-smooth) from the flat 11.6m plateau, climbing into fuller ridges deeper out
  const depthFromRoad = smoothstep(13.0, 58.0, roadDist);
  const westBoost = smoothstep(-148.0, -184.0, x) * 5.0;
  const heightScale = 4.6 + depthFromRoad * 15.8 + westBoost;
  const rawRidgeH = Math.max(
    0.0,
    (broadSwell * 0.56 + ridgeCrest * 0.58 - 0.06) * heightScale + microRelief * (0.42 + 0.58 * depthFromRoad),
  );

  // Flush tangential foot (smoothRise = envelope * envelope) with tiny 4cm edge tuck strictly at envelope -> 0
  // eliminates all oblique mesh-piercing sawtooth triangles against CurvedPlanetGround!
  const smoothRise = envelope * (0.35 + 0.65 * envelope);
  const edgeTuck = -0.04 * (1.0 - smoothstep(0.0, 0.12, envelope));
  const ridgeOffsetY = edgeTuck + rawRidgeH * smoothRise;
  const surfaceY = baseGroundY + Math.max(0.0, ridgeOffsetY);
  const valleyAO = clamp(0.72 + 0.28 * smoothstep(0.18, 0.78, ridgeCrest * 0.65 + broadSwell * 0.35), 0.66, 1.0);
  const farDepth01 = smoothstep(168.0, 216.0, Math.max(-x, az));

  return {
    envelope,
    baseGroundY,
    ridgeOffsetY,
    surfaceY,
    valleyAO,
    farDepth01,
  };
}

/**
 * Generates ONE continuous, sculpted outer mountain/ridge terrain mesh wrapping around
 * the West, NW, North, SW, and South outer perimeter behind the upper ring road (1 draw call total).
 * Uses smooth finite-difference terrain normals and skips interior city/ocean quads.
 */
function createSculptedHorizonRidgeGeometry(isCompact: boolean): THREE.BufferGeometry {
  const step = isCompact ? 4.5 : 3.25;
  const minX = -226.0;
  const maxX = 90.0;
  const minZ = -222.0;
  const maxZ = 222.0;
  const nx = Math.ceil((maxX - minX) / step);
  const nz = Math.ceil((maxZ - minZ) / step);
  const cols = nx + 1;
  const rows = nz + 1;

  // Sample continuous ridge elevation on grid
  const sampleY = new Float32Array(cols * rows);
  const sampleEnv = new Float32Array(cols * rows);
  const sampleBaseY = new Float32Array(cols * rows);
  const sampleAO = new Float32Array(cols * rows);
  const sampleFar = new Float32Array(cols * rows);

  for (let iz = 0; iz < rows; iz++) {
    const z = minZ + iz * step;
    for (let ix = 0; ix < cols; ix++) {
      const x = minX + ix * step;
      const idx = iz * cols + ix;
      const s = evaluateHorizonRidgeSample(x, z);
      sampleEnv[idx] = s.envelope;
      sampleBaseY[idx] = s.baseGroundY;
      sampleY[idx] = s.baseGroundY + (s.envelope <= 1e-4 ? -0.05 : s.ridgeOffsetY);
      sampleAO[idx] = s.valleyAO;
      sampleFar[idx] = s.farDepth01;
    }
  }

  // Emit only active outer-ridge vertices & triangles (zero wasted triangles over city or ocean)
  const vertexRemap = new Int32Array(cols * rows).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const ridgeMeta: number[] = [];
  const indices: number[] = [];

  const getOrAddVertex = (ix: number, iz: number): number => {
    const gridIdx = iz * cols + ix;
    const existing = vertexRemap[gridIdx];
    if (existing >= 0) return existing;

    const x = minX + ix * step;
    const z = minZ + iz * step;
    const y = sampleY[gridIdx];

    // Smooth central-difference terrain normal from neighboring heightfield samples
    const ixL = Math.max(0, ix - 1);
    const ixR = Math.min(cols - 1, ix + 1);
    const izD = Math.max(0, iz - 1);
    const izU = Math.min(rows - 1, iz + 1);
    const dYdx = (sampleY[iz * cols + ixR] - sampleY[iz * cols + ixL]) / Math.max(1e-4, (ixR - ixL) * step);
    const dYdz = (sampleY[izU * cols + ix] - sampleY[izD * cols + ix]) / Math.max(1e-4, (izU - izD) * step);
    const invLen = 1.0 / Math.hypot(-dYdx, 1.0, -dYdz);

    const outIdx = positions.length / 3;
    vertexRemap[gridIdx] = outIdx;
    positions.push(x, y, z);
    normals.push(-dYdx * invLen, invLen, -dYdz * invLen);
    ridgeMeta.push(Math.max(0.0, y - sampleBaseY[gridIdx]), sampleAO[gridIdx], sampleFar[gridIdx]);
    return outIdx;
  };

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i00 = iz * cols + ix;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;
      if (
        sampleEnv[i00] <= 0.002 &&
        sampleEnv[i10] <= 0.002 &&
        sampleEnv[i01] <= 0.002 &&
        sampleEnv[i11] <= 0.002
      ) {
        continue;
      }
      const v00 = getOrAddVertex(ix, iz);
      const v10 = getOrAddVertex(ix + 1, iz);
      const v01 = getOrAddVertex(ix, iz + 1);
      const v11 = getOrAddVertex(ix + 1, iz + 1);
      // Alternate diagonal split to avoid directional triangulation bias on ridges
      if (((ix + iz) & 1) === 0) {
        indices.push(v00, v01, v10, v10, v01, v11);
      } else {
        indices.push(v00, v01, v11, v00, v11, v10);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aRidgeMeta', new THREE.Float32BufferAttribute(ridgeMeta, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Pure-JS RGBA leaf cluster alpha mask DataTexture used when no `treeFoliageTex`
 * is provided (e.g. headless Node.js unit tests or before KTX2 transcoding finishes).
 */
function createFallbackHorizonLeafMaskTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const blobs: ReadonlyArray<readonly [number, number, number]> = [
    [0.5, 0.5, 0.28],
    [0.32, 0.42, 0.20],
    [0.68, 0.42, 0.20],
    [0.37, 0.63, 0.19],
    [0.64, 0.63, 0.19],
    [0.5, 0.30, 0.21],
    [0.26, 0.54, 0.16],
    [0.74, 0.54, 0.16],
  ];
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      let val = 0;
      for (let b = 0; b < blobs.length; b++) {
        const [bx, by, br] = blobs[b];
        const dist = Math.hypot(u - bx, v - by) / br;
        if (dist < 1.0) {
          const lobe = 1.0 - smoothstep(0.35, 1.0, dist);
          if (lobe > val) val = lobe;
        }
      }
      const byteVal = Math.round(clamp(val, 0, 1) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = byteVal;
      data[idx + 1] = byteVal;
      data[idx + 2] = byteVal;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a sakura-style multi-lobe camera-facing billboard leaf-cluster canopy geometry
 * (matching `getSharedTreeClusterGeometry` in `cerriaShadersAndAssets.ts`,
 * zero icosahedron polygons) with per-card `aLeafCenter`, `aLeafLocalPos`, `aLeafPlaneSeed`,
 * and `aLobeNormal` attributes for smooth spherical volume shading + wind sway.
 */
function createHorizonSakuraCanopyGeometry(isCompact: boolean): THREE.BufferGeometry {
  const lobes: ReadonlyArray<{ cx: number; cy: number; cz: number; radius: number }> = [
    { cx: 0.0, cy: 0.58, cz: 0.0, radius: 0.94 },
    { cx: -0.56, cy: 0.34, cz: 0.22, radius: 0.72 },
    { cx: 0.54, cy: 0.36, cz: -0.20, radius: 0.70 },
    { cx: -0.10, cy: 0.42, cz: 0.48, radius: 0.66 },
    { cx: 0.10, cy: 0.44, cz: -0.46, radius: 0.66 },
    { cx: 0.04, cy: 1.00, cz: 0.04, radius: 0.68 },
  ];
  const planesPerLobe = isCompact ? 6 : 9;
  const totalPlanes = lobes.length * planesPerLobe;
  const planeSize = 0.80;

  const rng = createSeededRng(1431691);
  const clusterGeos: THREE.BufferGeometry[] = [];
  const leafCenters = new Float32Array(totalPlanes * 4 * 3);
  const leafLocalPos = new Float32Array(totalPlanes * 4 * 3);
  const leafPlaneSeed = new Float32Array(totalPlanes * 4);
  const lobeNormals = new Float32Array(totalPlanes * 4 * 3);

  const tmpCenter = new THREE.Vector3();
  const tmpLobeNorm = new THREE.Vector3();
  const tmpCrownNorm = new THREE.Vector3();
  const tmpBlendedNorm = new THREE.Vector3();
  const tmpSph = new THREE.Spherical();

  let planeIdx = 0;
  for (let l = 0; l < lobes.length; l++) {
    const lobe = lobes[l];
    for (let p = 0; p < planesPerLobe; p++) {
      const plane = new THREE.PlaneGeometry(planeSize, planeSize);
      const seed = rng();
      const rNorm = 1.0 - Math.pow(rng(), 2.6);
      const phi = Math.PI * 2 * rng();
      const theta = Math.acos(1 - 2 * rng());
      tmpSph.set(rNorm * lobe.radius, theta, phi);
      tmpCenter.setFromSpherical(tmpSph);

      tmpLobeNorm.copy(tmpCenter);
      if (tmpLobeNorm.lengthSq() < 1e-6) tmpLobeNorm.set(0, 1, 0);
      else tmpLobeNorm.normalize();

      tmpCenter.x += lobe.cx;
      tmpCenter.y += lobe.cy;
      tmpCenter.z += lobe.cz;

      tmpCrownNorm.set(tmpCenter.x, tmpCenter.y - 0.35, tmpCenter.z);
      if (tmpCrownNorm.lengthSq() < 1e-6) tmpCrownNorm.set(0, 1, 0);
      else tmpCrownNorm.normalize();

      tmpBlendedNorm.copy(tmpLobeNorm).lerp(tmpCrownNorm, 0.55).normalize();

      const posAttr = plane.attributes.position as THREE.BufferAttribute;
      const normAttr = plane.attributes.normal as THREE.BufferAttribute;
      for (let v = 0; v < 4; v++) {
        const vertIdx = planeIdx * 4 + v;
        const f3 = vertIdx * 3;
        const lx = posAttr.getX(v);
        const ly = posAttr.getY(v);
        const lz = posAttr.getZ(v);

        leafCenters[f3] = tmpCenter.x;
        leafCenters[f3 + 1] = tmpCenter.y;
        leafCenters[f3 + 2] = tmpCenter.z;

        leafLocalPos[f3] = lx;
        leafLocalPos[f3 + 1] = ly;
        leafLocalPos[f3 + 2] = lz;

        leafPlaneSeed[vertIdx] = seed;

        lobeNormals[f3] = tmpBlendedNorm.x;
        lobeNormals[f3 + 1] = tmpBlendedNorm.y;
        lobeNormals[f3 + 2] = tmpBlendedNorm.z;

        posAttr.setXYZ(v, tmpCenter.x + lx * 1.25, tmpCenter.y + ly * 1.25, tmpCenter.z + lz * 1.25);
        normAttr.setXYZ(v, tmpBlendedNorm.x, tmpBlendedNorm.y, tmpBlendedNorm.z);
      }
      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
      clusterGeos.push(plane);
      planeIdx++;
    }
  }

  const merged = mergeGeometries(clusterGeos, false);
  for (let i = 0; i < clusterGeos.length; i++) clusterGeos[i].dispose();
  merged.setAttribute('aLeafCenter', new THREE.BufferAttribute(leafCenters, 3));
  merged.setAttribute('aLeafLocalPos', new THREE.BufferAttribute(leafLocalPos, 3));
  merged.setAttribute('aLeafPlaneSeed', new THREE.BufferAttribute(leafPlaneSeed, 1));
  merged.setAttribute('aLobeNormal', new THREE.BufferAttribute(lobeNormals, 3));
  merged.computeBoundingBox();
  if (merged.boundingBox) {
    merged.boundingBox.expandByScalar(0.35);
  }
  merged.computeBoundingSphere();
  return merged;
}

function evaluateHorizonRidgeSurfaceY(x: number, z: number): number {
  return evaluateHorizonRidgeSample(x, z).surfaceY;
}

function evaluateHorizonRidgeSlopeSteep(x: number, z: number): number {
  const eps = 2.0;
  const dYdx = (evaluateHorizonRidgeSurfaceY(x + eps, z) - evaluateHorizonRidgeSurfaceY(x - eps, z)) / (2.0 * eps);
  const dYdz = (evaluateHorizonRidgeSurfaceY(x, z + eps) - evaluateHorizonRidgeSurfaceY(x, z - eps)) / (2.0 * eps);
  const ny = 1.0 / Math.hypot(dYdx, 1.0, dYdz);
  return 1.0 - ny;
}

function createHorizonHillsShaderMaterial(
  lightDirUniform: { value: THREE.Vector3 },
  lightColorUniform: { value: THREE.Color },
  shadowColorUniform: { value: THREE.Color },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uLightDirection: lightDirUniform,
      uLightColor: lightColorUniform,
      uShadowColor: shadowColorUniform,
      // Matched 1:1 with CurvedPlanetGround realistic coastal meadow grass & weathered rock strata palette
      uHillGrassMid: { value: new THREE.Color('#3f852c') },
      uHillGrassBright: { value: new THREE.Color('#63a338') },
      uGrassDeepMoss: { value: new THREE.Color('#255926') },
      uSoilWarm: { value: new THREE.Color('#634b33') },
      uCliffOchre: { value: new THREE.Color('#8c6d4b') },
      uCliffBuff: { value: new THREE.Color('#a68d6c') },
      uCliffCream: { value: new THREE.Color('#c2b093') },
    },
    fog: true,
    vertexShader: /* glsl */ `
      attribute vec3 aRidgeMeta;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vRidgeMeta;
      #include <fog_pars_vertex>

      void main() {
        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
        #else
          mat4 worldMat = modelMatrix;
        #endif

        vec4 worldPosition = worldMat * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(worldMat) * normal);
        vRidgeMeta = aRidgeMeta;

        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;
      uniform vec3 uShadowColor;
      uniform vec3 uHillGrassMid;
      uniform vec3 uHillGrassBright;
      uniform vec3 uGrassDeepMoss;
      uniform vec3 uSoilWarm;
      uniform vec3 uCliffOchre;
      uniform vec3 uCliffBuff;
      uniform vec3 uCliffCream;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vRidgeMeta;
      #include <fog_pars_fragment>

      float hHash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float hNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hHash2(i);
        float b = hHash2(i + vec2(1.0, 0.0));
        float c = hHash2(i + vec2(0.0, 1.0));
        float d = hHash2(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float pxScale = length(fwidth(p));
        float fineFade = 1.0 - smoothstep(0.20, 0.90, pxScale);
        float microFade = 1.0 - smoothstep(0.07, 0.40, pxScale);

        float m1 = hNoise2(p * 0.085);
        float m2 = hNoise2(p * 0.25 + vec2(13.4, -7.8));
        float t1 = hNoise2(p * 1.25 + vec2(-5.2, 19.3));
        float t2 = hNoise2(p * 3.20 + vec2(8.7, 3.1));
        float blade1 = hNoise2(p * vec2(8.4, 10.8) + vec2(t1 * 1.4, -t2 * 1.2));
        float blade2 = hNoise2(p * vec2(16.5, 14.0) - vec2(t2 * 1.6, t1 * 1.4));
        float meadowNoise = m1 * 0.44 + m2 * 0.30 + t1 * 0.18 + t2 * 0.08;

        // Subtle procedural turf/rock micro-normal perturbation so ridges read as natural living earth
        float grainDx = (t2 - 0.5) * 0.14 + (blade1 - 0.5) * 0.12 * fineFade;
        float grainDz = (t1 - 0.5) * 0.14 + (blade2 - 0.5) * 0.12 * fineFade;
        vec3 N = normalize(vWorldNormal + vec3(grainDx, 0.0, grainDz));
        vec3 L = normalize(uLightDirection);
        float ndotl = clamp(dot(N, L), 0.0, 1.0);
        float halfLambert = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float softLit = smoothstep(0.08, 0.94, halfLambert);
        float slopeSteep = 1.0 - clamp(vWorldNormal.y, 0.0, 1.0);

        float ridgeElev = vRidgeMeta.x;
        float valleyAO = vRidgeMeta.y;
        float farDepth01 = vRidgeMeta.z;

        // 1. Realistic multi-layer coastal meadow grass matching CurvedPlanetGround seamlessly at the base
        float crestWarmth = smoothstep(1.8, 16.0, ridgeElev);
        vec3 grassCol = mix(uGrassDeepMoss, uHillGrassMid, smoothstep(0.14, 0.76, meadowNoise * 0.78 + valleyAO * 0.28));
        grassCol = mix(grassCol, uHillGrassBright, smoothstep(0.34, 0.88, m1 * 0.45 + m2 * 0.35 + t1 * 0.20 + crestWarmth * 0.22) * 0.58);
        // Natural turf clump dappling & subtle golden-olive wild meadow patches on high sunlit crests
        float tuftAO = smoothstep(0.15, 0.78, t1 * 0.55 + t2 * 0.45);
        grassCol *= mix(0.84, 1.08, tuftAO);
        float warmPatch = smoothstep(0.58, 0.90, m1 * 0.62 + m2 * 0.38) * crestWarmth;
        grassCol = mix(grassCol, vec3(0.49, 0.58, 0.24), warmPatch * 0.26);
        // Fine anti-aliased grass blade fibrous texture + faint rooted soil peek-through
        float bladeMicro = (blade1 * 0.62 + blade2 * 0.38 - 0.5) * (0.20 * fineFade + 0.10 * microFade);
        grassCol *= (1.0 + bladeMicro);
        float soilPeek = (1.0 - smoothstep(0.18, 0.52, t1 * 0.65 + t2 * 0.35)) * 0.10;
        grassCol = mix(grassCol, uSoilWarm * 0.82, soilPeek);

        // 2. Organic loamy topsoil transition -> weathered stratified coastal rock on steeper ridge faces
        float slopeWarp = (m2 - 0.5) * 0.075 + (t1 - 0.5) * 0.035;
        float soilBank = smoothstep(0.11, 0.23, slopeSteep + slopeWarp) * smoothstep(0.35, 1.8, ridgeElev);
        float rockMask = smoothstep(0.20, 0.35, slopeSteep + slopeWarp * 0.85) * smoothstep(0.8, 2.8, ridgeElev);
        vec3 surfaceAlbedo = grassCol;
        if (soilBank > 0.001) {
          vec3 loamCol = mix(uSoilWarm * 0.76, uCliffOchre * 0.88, smoothstep(0.20, 0.82, t1 * 0.6 + t2 * 0.4));
          loamCol *= (1.0 + (blade1 - 0.5) * 0.18 * fineFade);
          surfaceAlbedo = mix(surfaceAlbedo, loamCol, soilBank * 0.62);
        }
        if (rockMask > 0.001) {
          float strataWarp = m1 * 1.4 + m2 * 0.6 + t1 * 0.22;
          float bedMain = hNoise2(vec2(vWorldPos.y * 1.15 + strataWarp, (p.x + p.y) * 0.045));
          float bedFine = hNoise2(vec2(vWorldPos.y * 3.6 + strataWarp * 1.5, (p.x - p.y) * 0.11));
          float crackRaw = abs(hNoise2(vec2((p.x + p.y) * 0.48, vWorldPos.y * 0.42 + m2 * 0.85)) * 2.0 - 1.0);
          float rockCrack = 1.0 - smoothstep(0.03, 0.15, crackRaw);
          vec3 rockCol = mix(uSoilWarm * 0.84, uCliffOchre, smoothstep(0.18, 0.62, bedMain));
          rockCol = mix(rockCol, uCliffBuff, smoothstep(0.45, 0.85, bedMain * 0.68 + bedFine * 0.32));
          rockCol = mix(rockCol, uCliffCream, smoothstep(0.74, 0.96, bedFine * 0.6 + bedMain * 0.4) * 0.45);
          rockCol *= mix(1.0, 0.66, rockCrack * 0.72);
          rockCol *= (1.0 + (blade1 * 0.55 + blade2 * 0.45 - 0.5) * 0.22 * fineFade);
          // Mossy crevice flecks on sheltered rock ledges
          float rockMoss = smoothstep(0.62, 0.90, t1 * 0.55 + m2 * 0.45) * (1.0 - rockMask * 0.45);
          rockCol = mix(rockCol, uGrassDeepMoss * 0.90, rockMoss * 0.38);
          surfaceAlbedo = mix(surfaceAlbedo, rockCol, rockMask);
        }

        // 3. Natural day/sunset/night lighting harmonized with CurvedPlanetGround (zero neon-cyan night glow)
        float lightLuma = clamp(dot(uLightColor, vec3(0.299, 0.587, 0.114)), 0.16, 1.15);
        vec3 litTint = mix(vec3(lightLuma), uLightColor, 0.72);
        vec3 shadeTint = mix(vec3(0.36, 0.46, 0.52), uShadowColor * 1.18, 0.52) * lightLuma;

        vec3 litCol = surfaceAlbedo * litTint * (0.86 + 0.22 * ndotl);
        vec3 shadeCol = surfaceAlbedo * shadeTint * mix(0.84, 1.0, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
        vec3 hillCol = mix(shadeCol, litCol, softLit) * mix(0.78, 1.0, valleyAO);

        // Gentle atmospheric distance blend only on far outer skyline crests
        vec3 farHorizonTint = mix(uGrassDeepMoss * 0.85, vec3(0.32, 0.52, 0.60), 0.55) * lightLuma;
        hillCol = mix(hillCol, farHorizonTint, farDepth01 * 0.30);

        gl_FragColor = vec4(hillCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 preRidgeFogRgb = gl_FragColor.rgb;
        #include <fog_fragment>
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          float horizonBlend = smoothstep(fogNear, fogFar, vFogDepth);
          float ridgeFogScale = mix(0.34, 1.0, horizonBlend * horizonBlend);
          gl_FragColor.rgb = mix(preRidgeFogRgb, gl_FragColor.rgb, ridgeFogScale);
        #endif
      }
    `,
  });
}

function createHorizonCanopyShaderMaterial(
  initialLeafTex: THREE.Texture,
  uniforms: {
    uLightDirection: { value: THREE.Vector3 };
    uLightColor: { value: THREE.Color };
    uShadowColor: { value: THREE.Color };
    uWindPhase: { value: number };
    uWindDirection: { value: THREE.Vector2 };
    uWindStrength: { value: number };
    uWindGust: { value: number };
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uLeafTex: { value: initialLeafTex },
      uLeafScale: { value: 1.28 },
      uAlphaThreshold: { value: 0.35 },
      uLightDirection: uniforms.uLightDirection,
      uLightColor: uniforms.uLightColor,
      uShadowColor: uniforms.uShadowColor,
      uWindPhase: uniforms.uWindPhase,
      uWindDirection: uniforms.uWindDirection,
      uWindStrength: uniforms.uWindStrength,
      uWindGust: uniforms.uWindGust,
    },
    fog: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aLeafCenter;
      attribute vec3 aLeafLocalPos;
      attribute float aLeafPlaneSeed;
      attribute vec3 aLobeNormal;

      uniform float uLeafScale;
      uniform float uWindPhase;
      uniform vec2 uWindDirection;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying float vCrownHeight;
      varying float vWestDepth01;
      varying vec3 vInstanceColor;
      #include <fog_pars_vertex>

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
        #else
          mat4 worldMat = modelMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vInstanceColor = instanceColor;
        #else
          vInstanceColor = vec3(0.32, 0.72, 0.34);
        #endif

        float instScaleXZ = (length(worldMat[0].xyz) + length(worldMat[2].xyz)) * 0.5;
        float instScaleY = length(worldMat[1].xyz);
        float cardWorldScale = (instScaleXZ * 0.68 + instScaleY * 0.32) * uLeafScale;

        vec3 treeWorldOrigin = worldMat[3].xyz;
        float windAmp = max(0.62, uWindStrength);
        float spatialPhase =
          dot(treeWorldOrigin.xz, vec2(0.14, 0.11)) + dot(aLeafCenter.xz, vec2(0.28, 0.22));
        float swayFactor = smoothstep(-0.35, 1.15, aLeafCenter.y);
        float macroWave =
          sin(uWindPhase * 0.38 - spatialPhase) * 0.65 +
          sin(uWindPhase * 0.21 + spatialPhase * 0.55) * 0.35;
        float crownSway = (macroWave * 0.38 + uWindGust * 0.24) * windAmp * swayFactor;
        float leafFlutter =
          sin(uWindPhase * 1.18 + aLeafPlaneSeed * 6.2831853 + aLeafCenter.x * 0.85) *
          0.14 *
          windAmp *
          swayFactor;
        float sway = crownSway + leafFlutter;
        float vertBob =
          (cos(uWindPhase * 0.52 - spatialPhase) * 0.08 +
            sin(uWindPhase * 1.18 + aLeafPlaneSeed * 6.2831853) * 0.05) *
          windAmp *
          swayFactor;
        vec3 windDisp = vec3(
          uWindDirection.x * sway - uWindDirection.y * leafFlutter * 0.45,
          vertBob,
          uWindDirection.y * sway + uWindDirection.x * leafFlutter * 0.45
        );

        vec4 worldCenter = worldMat * vec4(aLeafCenter, 1.0);
        worldCenter.xyz += windDisp;
        vec4 mvCenter = viewMatrix * worldCenter;

        float angle =
          aLeafPlaneSeed * 6.2831853 +
          sin(uWindPhase * 0.95 + aLeafPlaneSeed * 19.3 + spatialPhase) * 0.22 * windAmp * swayFactor;
        float s = sin(angle);
        float c = cos(angle);
        vec2 scaledLocal = aLeafLocalPos.xy * cardWorldScale;
        float rotX = scaledLocal.x * c - scaledLocal.y * s;
        float rotY = scaledLocal.x * s + scaledLocal.y * c;

        vec4 mvPosition = mvCenter + vec4(rotX, rotY, (aLeafPlaneSeed - 0.5) * 0.04 * cardWorldScale, 0.0);

        vec3 col0 = worldMat[0].xyz;
        vec3 col1 = worldMat[1].xyz;
        vec3 col2 = worldMat[2].xyz;
        vec3 invScaleSq = vec3(
          1.0 / max(1e-4, dot(col0, col0)),
          1.0 / max(1e-4, dot(col1, col1)),
          1.0 / max(1e-4, dot(col2, col2))
        );
        vSphereNormal = normalize(mat3(worldMat) * (aLobeNormal * invScaleSq));
        vCrownHeight = smoothstep(-0.25, 1.35, aLeafCenter.y);
        vWestDepth01 = smoothstep(-120.0, -172.0, worldCenter.x);

        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLeafTex;
      uniform float uAlphaThreshold;
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;
      uniform vec3 uShadowColor;

      varying vec2 vUv;
      varying vec3 vSphereNormal;
      varying float vCrownHeight;
      varying float vWestDepth01;
      varying vec3 vInstanceColor;
      #include <fog_pars_fragment>

      void main() {
        float mask = texture2D(uLeafTex, vUv).r;
        if (mask < uAlphaThreshold) discard;

        vec3 N = normalize(vSphereNormal);
        vec3 L = normalize(uLightDirection);
        float rawDot = dot(N, L);
        float shadowMask = smoothstep(-0.54, 0.30, rawDot);
        float sunKiss = smoothstep(0.38, 0.98, rawDot) * 0.24;

        vec3 lightTint = mix(vec3(0.88), uLightColor, 0.24);
        float lightLuma = max(0.24, dot(uLightColor, vec3(0.299, 0.587, 0.114)));
        vec3 shadowTint = mix(vec3(0.54, 0.58, 0.56), uShadowColor * 1.18, 0.34);

        vec3 shadeCol = vInstanceColor * shadowTint * lightLuma * mix(0.76, 0.92, vCrownHeight);
        vec3 midCol = vInstanceColor * lightTint * 0.88;
        vec3 sunCol = vInstanceColor * lightTint * 0.98;

        vec3 leafCol = mix(shadeCol, midCol, shadowMask);
        leafCol = mix(leafCol, sunCol, sunKiss);

        gl_FragColor = vec4(leafCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

function createHorizonProceduralBarkShaderMaterial(
  lightDirUniform: { value: THREE.Vector3 },
  lightColorUniform: { value: THREE.Color },
  shadowColorUniform: { value: THREE.Color },
  windTimeUniform: { value: number },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uLightDirection: lightDirUniform,
      uLightColor: lightColorUniform,
      uShadowColor: shadowColorUniform,
      uTreeWindTime: windTimeUniform,
    },
    fog: true,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aWindWeight;
      uniform float uTreeWindTime;

      varying vec3 vWorldNormal;
      varying vec3 vBarkColor;
      varying vec2 vBarkUv;
      #include <fog_pars_vertex>

      void main() {
        vBarkColor = color;
        vBarkUv = uv;
        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
          float treePhase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
        #else
          mat4 worldMat = modelMatrix;
          float treePhase = 0.0;
        #endif

        vec3 p = position;
        float windBase = sin(uTreeWindTime * 1.15 + treePhase + p.y * 0.22);
        float windGust = cos(uTreeWindTime * 1.85 + treePhase * 1.4 + p.x * 0.55);
        float swayAmp = 0.065 * aWindWeight;
        p.x += (windBase * 0.72 + windGust * 0.28) * swayAmp;
        p.z += cos(uTreeWindTime * 0.92 + treePhase + p.z * 0.3) * swayAmp * 0.65;

        vec4 worldPosition = worldMat * vec4(p, 1.0);
        vec3 col0 = worldMat[0].xyz;
        vec3 col1 = worldMat[1].xyz;
        vec3 col2 = worldMat[2].xyz;
        vec3 invScaleSq = vec3(
          1.0 / max(1e-4, dot(col0, col0)),
          1.0 / max(1e-4, dot(col1, col1)),
          1.0 / max(1e-4, dot(col2, col2))
        );
        vWorldNormal = normalize(mat3(worldMat) * (normal * invScaleSq));

        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;
      uniform vec3 uShadowColor;
      varying vec3 vWorldNormal;
      varying vec3 vBarkColor;
      varying vec2 vBarkUv;
      #include <fog_pars_fragment>

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDirection);
        float halfLambert = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float softLit = smoothstep(0.06, 0.94, halfLambert);

        float lightLuma = max(0.24, dot(uLightColor, vec3(0.299, 0.587, 0.114)));
        vec3 lightTint = mix(vec3(0.88), uLightColor, 0.28);
        vec3 shadowTint = mix(vec3(0.54, 0.58, 0.64), uShadowColor * 1.20, 0.36);

        // Distinguish white silver-birch bark vs brown conifer/oak bark and add subtle bark grain
        float isBirch = step(0.76, dot(vBarkColor, vec3(0.3333)));
        float birchLenticel = smoothstep(0.68, 0.92, sin(vBarkUv.y * 38.0 + sin(vBarkUv.x * 12.0) * 1.6));
        float brownFurrow = 0.92 + 0.08 * sin(vBarkUv.x * 26.0 + sin(vBarkUv.y * 5.0));
        vec3 grainedBark = mix(
          vBarkColor * brownFurrow,
          mix(vBarkColor, vec3(0.32, 0.28, 0.25), birchLenticel * 0.52),
          isBirch
        );

        vec3 trunkCol = mix(grainedBark * shadowTint * lightLuma, grainedBark * lightTint, softLit);

        gl_FragColor = vec4(trunkCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

function createHorizonTrunkShaderMaterial(
  lightDirUniform: { value: THREE.Vector3 },
  lightColorUniform: { value: THREE.Color },
  shadowColorUniform: { value: THREE.Color },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uBarkColor: { value: new THREE.Color('#6e4c36') },
      uLightDirection: lightDirUniform,
      uLightColor: lightColorUniform,
      uShadowColor: shadowColorUniform,
    },
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying float vHeight01;
      #include <fog_pars_vertex>

      void main() {
        #ifdef USE_INSTANCING
          mat4 worldMat = modelMatrix * instanceMatrix;
        #else
          mat4 worldMat = modelMatrix;
        #endif
        vec4 worldPosition = worldMat * vec4(position, 1.0);
        vec3 col0 = worldMat[0].xyz;
        vec3 col1 = worldMat[1].xyz;
        vec3 col2 = worldMat[2].xyz;
        vec3 invScaleSq = vec3(
          1.0 / max(1e-4, dot(col0, col0)),
          1.0 / max(1e-4, dot(col1, col1)),
          1.0 / max(1e-4, dot(col2, col2))
        );
        vWorldNormal = normalize(mat3(worldMat) * (normal * invScaleSq));
        vHeight01 = clamp(position.y, 0.0, 1.0);

        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBarkColor;
      uniform vec3 uLightDirection;
      uniform vec3 uLightColor;
      uniform vec3 uShadowColor;
      varying vec3 vWorldNormal;
      varying float vHeight01;
      #include <fog_pars_fragment>

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDirection);
        float halfLambert = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float softLit = smoothstep(0.05, 0.95, halfLambert);

        float lightLuma = max(0.24, dot(uLightColor, vec3(0.299, 0.587, 0.114)));
        vec3 lightTint = mix(vec3(0.92), uLightColor, 0.62);
        vec3 shadowTint = mix(vec3(0.52, 0.56, 0.66), uShadowColor * 1.25, 0.40);

        vec3 baseBark = uBarkColor * mix(0.76, 1.04, vHeight01);
        vec3 trunkCol = mix(baseBark * shadowTint * lightLuma, baseBark * lightTint, softLit);

        gl_FragColor = vec4(trunkCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

/**
 * Builds the 60 FPS West cliff horizon backdrop (`<= 3` `InstancedMesh` draw calls total)
 * with high-segment smooth bell-dome hills (`>= 36` radial segments) and sakura-style
 * camera-facing billboard leaf-cluster trees along the West upper cliff crest behind
 * Tennis (`z ~ +90`), Central Plaza (`z ~ 0`), and Grand Casino (`z ~ -110`).
 */
export function buildHorizonCliffBackdrop3D(
  scene: THREE.Scene,
  options?: HorizonCliffBackdropOptions,
): HorizonCliffBackdropHandle {
  const rng = createSeededRng(20261118);
  const isCompact = Boolean(options?.isSoftwareGl);

  const group = new THREE.Group();
  group.name = 'HorizonWestCliffBackdrop';
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  const windUniforms = options?.windUniforms;
  const lightDirUniform = windUniforms?.uLightDirection ?? {
    value: new THREE.Vector3(0.388, 0.808, 0.443).normalize(),
  };
  const lightColorUniform = windUniforms?.uLightColor ?? { value: new THREE.Color('#fff4c8') };
  const shadowColorUniform = windUniforms?.uShadowColor ?? { value: new THREE.Color('#3b6e52') };
  const windPhaseUniform = windUniforms?.uWindPhase ?? { value: 0 };
  const windDirUniform = windUniforms?.uWindDirection ?? { value: new THREE.Vector2(0.7071, 0.7071) };
  const windStrengthUniform = windUniforms?.uWindStrength ?? { value: 0.32 };
  const windGustUniform = windUniforms?.uWindGust ?? { value: 0.0 };

  let ownedFallbackLeafTex: THREE.DataTexture | null = null;
  const initialLeafTex =
    options?.leafMaskTexture ?? (ownedFallbackLeafTex = createFallbackHorizonLeafMaskTexture());

  const hillGeo = createSculptedHorizonRidgeGeometry(isCompact);
  const canopyGeo = createHorizonSakuraCanopyGeometry(isCompact);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.0, 10);
  trunkGeo.translate(0, 0.5, 0);
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();

  const hillMat = createHorizonHillsShaderMaterial(
    lightDirUniform,
    lightColorUniform,
    shadowColorUniform,
  );
  const canopyMat = createHorizonCanopyShaderMaterial(initialLeafTex, {
    uLightDirection: lightDirUniform,
    uLightColor: lightColorUniform,
    uShadowColor: shadowColorUniform,
    uWindPhase: windPhaseUniform,
    uWindDirection: windDirUniform,
    uWindStrength: windStrengthUniform,
    uWindGust: windGustUniform,
  });
  const trunkMat = createHorizonTrunkShaderMaterial(
    lightDirUniform,
    lightColorUniform,
    shadowColorUniform,
  );

  // Single continuous sculpted terrain ridge mesh (1 draw call, zero poly domes)
  const dummy = new THREE.Object3D();
  const hillMoundsMesh = new THREE.InstancedMesh(hillGeo, hillMat, 1);
  hillMoundsMesh.name = 'HorizonWestHillMoundsInstanced';
  hillMoundsMesh.count = 1;
  hillMoundsMesh.castShadow = false;
  hillMoundsMesh.receiveShadow = false;
  dummy.position.set(0, 0, 0);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  hillMoundsMesh.setMatrixAt(0, dummy.matrix);
  hillMoundsMesh.instanceMatrix.needsUpdate = true;
  hillMoundsMesh.boundingBox = hillGeo.boundingBox
    ? hillGeo.boundingBox.clone()
    : new THREE.Box3(new THREE.Vector3(-226, 0, -222), new THREE.Vector3(90, 42, 222));
  hillMoundsMesh.boundingSphere = hillGeo.boundingSphere
    ? hillGeo.boundingSphere.clone()
    : new THREE.Sphere(new THREE.Vector3(-70, 16, 0), 260);
  hillMoundsMesh.frustumCulled = true;
  hillMoundsMesh.updateMatrix();
  hillMoundsMesh.matrixAutoUpdate = false;
  group.add(hillMoundsMesh);

  // Treeline palette: rich matte woodland greens balanced with soft non-glaring sakura pink & lilac accents
  const treePalette = [
    '#266e2c',
    '#2e7c32',
    '#358638',
    '#3e8f3c',
    '#297434',
    '#489436',
    '#22662b',
    '#3b843b',
    '#c86492',
    '#d4729e',
    '#9658c2',
  ];
  // Low-lying hillside shrub/fern/wildflower bush palette (reuses treeCanopiesMesh = 0 extra draw calls!)
  const shrubPalette = [
    '#276b2c',
    '#317c32',
    '#3b8a36',
    '#48983b',
    '#225c26',
    '#529c3f',
    '#3d7f38',
    '#7c5ea6',
    '#b8648e',
  ];

  const canopyMatrices: THREE.Matrix4[] = [];
  const canopyColors: THREE.Color[] = [];
  const trunkMatrices: THREE.Matrix4[] = [];

  const hiddenForestSpeciesOrder: readonly ProceduralTreeSpecies[] = [
    'alpine_pine',
    'tall_spruce',
    'forest_oak',
    'riverside_birch',
  ];
  const hiddenForestSpeciesSeeds: Record<ProceduralTreeSpecies, number> = {
    alpine_pine: 104729,
    tall_spruce: 209311,
    forest_oak: 318247,
    riverside_birch: 427913,
  };
  const hiddenForestMatrices: Record<ProceduralTreeSpecies, THREE.Matrix4[]> = {
    alpine_pine: [],
    tall_spruce: [],
    forest_oak: [],
    riverside_birch: [],
  };
  const hiddenForestTints: Record<ProceduralTreeSpecies, THREE.Color[]> = {
    alpine_pine: [],
    tall_spruce: [],
    forest_oak: [],
    riverside_birch: [],
  };
  let backdropTreeIdx = 0;
  const backdropTreeCoords: Array<{ x: number; z: number; scale: number }> = [];

  const addBackdropTree = (x: number, z: number, scaleXZ: number, scaleY: number, trunkH: number) => {
    const tiers = evaluateEmbankmentTierOffsets(x, z);
    if (tiers.t2 < 0.35) return;
    // Keep strictly behind Tennis/Plaza/Casino edge
    if (Math.abs(z) < 92 && x > -112.5) return;
    // Never place backdrop trees onto coastal roads, switchback cuts, dirt footpaths, or overhanging road curbs
    if (evaluateHillVillaPlateauSdf(x, z) < Math.max(2.6, scaleXZ * 1.15)) return;
    if (evaluateCoastalHillRoadSample(x, z).distToCenterM < Math.max(6.85, 4.15 + scaleXZ * 1.35)) {
      return;
    }
    if (evaluateSwHillDirtTrailSample(x, z).distToCenterM < Math.max(4.4, 2.5 + scaleXZ * 1.15)) {
      return;
    }
    if (evaluateHorizonRidgeSlopeSteep(x, z) > 0.36) return;

    backdropTreeCoords.push({
      x,
      z,
      scale: clamp(0.65 + scaleXZ * 0.25, 0.75, 1.5),
    });

    const surfY = evaluateHorizonRidgeSurfaceY(x, z);
    const yaw = rng() * Math.PI * 2;
    const slot = backdropTreeIdx % 7;
    const cycleGroup = Math.floor(backdropTreeIdx / 7);
    backdropTreeIdx++;

    // Mix Hidden Forest tree species (~71%: alpine_pine, tall_spruce, forest_oak, riverside_birch)
    // with toned-down Sakura & Broadleaf horizon trees (~29%) across all bluff and hillside belts
    if (slot !== 2 && slot !== 5) {
      const species: ProceduralTreeSpecies =
        slot === 0
          ? 'alpine_pine'
          : slot === 1
            ? 'tall_spruce'
            : slot === 3
              ? 'forest_oak'
              : slot === 4
                ? 'riverside_birch'
                : hiddenForestSpeciesOrder[cycleGroup % 4];

      const procScale = clamp(0.48 + scaleXZ * 0.24 + scaleY * 0.12, 0.88, 1.62);
      const procBaseY = surfY - 0.35;
      const leanX = (rng() - 0.5) * 0.05;
      const leanZ = (rng() - 0.5) * 0.05;

      dummy.position.set(x, procBaseY, z);
      dummy.rotation.set(leanX, yaw, leanZ);
      dummy.scale.setScalar(procScale);
      dummy.updateMatrix();
      hiddenForestMatrices[species].push(dummy.matrix.clone());

      const tintVal = 0.86 + rng() * 0.14;
      hiddenForestTints[species].push(
        new THREE.Color(tintVal * 0.98, tintVal * 1.0, tintVal * 0.96),
      );
      return;
    }

    const trunkBaseY = surfY - 0.45;
    dummy.position.set(x, trunkBaseY, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(scaleXZ * 0.56, trunkH + 0.65, scaleXZ * 0.56);
    dummy.updateMatrix();
    trunkMatrices.push(dummy.matrix.clone());

    dummy.position.set(x, trunkBaseY + trunkH * 0.78, z);
    dummy.rotation.set((rng() - 0.5) * 0.08, yaw, (rng() - 0.5) * 0.08);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ * (0.9 + rng() * 0.22));
    dummy.updateMatrix();
    canopyMatrices.push(dummy.matrix.clone());

    const col = treePalette[Math.floor(rng() * treePalette.length)];
    canopyColors.push(new THREE.Color(col));
  };

  /**
   * Adds ground-hugging hillside shrubs, ferns, and wildflower bushes directly into the
   * shared `treeCanopiesMesh` batch (ZERO extra draw calls!) along the outer upper ring road
   * shoulders and sculpted foothills.
   */
  const addHillsideShrub = (x: number, z: number, scaleXZ: number, scaleY: number) => {
    const tiers = evaluateEmbankmentTierOffsets(x, z);
    if (tiers.t2 < 0.35) return;
    if (Math.abs(z) < 92 && x > -112.5) return;
    if (x > 76.0) return;
    if (evaluateHillVillaPlateauSdf(x, z) < 2.2) return;
    if (evaluateCoastalHillRoadSample(x, z).distToCenterM < 5.65) return;
    if (evaluateSwHillDirtTrailSample(x, z).distToCenterM < 4.2) return;
    if (evaluateHorizonRidgeSlopeSteep(x, z) > 0.38) return;

    const surfY = evaluateHorizonRidgeSurfaceY(x, z);
    const yaw = rng() * Math.PI * 2;
    dummy.position.set(x, surfY - 0.18, z);
    dummy.rotation.set((rng() - 0.5) * 0.10, yaw, (rng() - 0.5) * 0.10);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ * (0.85 + rng() * 0.30));
    dummy.updateMatrix();
    canopyMatrices.push(dummy.matrix.clone());

    const col = shrubPalette[Math.floor(rng() * shrubPalette.length)];
    canopyColors.push(new THREE.Color(col));
  };

  // Front bluff treeline nestled between Casino/Plaza/Tennis and West Ridge Highway inner cut
  const treeStepFront = isCompact ? 5.6 : 4.2;
  for (let z = -126; z <= 126; z += treeStepFront) {
    const tz = z + (rng() - 0.5) * 3.0;
    const tx = -112.4 - rng() * 3.8;
    const sXZ = 1.65 + rng() * 0.7;
    const sY = 2.1 + rng() * 1.2;
    const trunkH = 2.0 + rng() * 1.4;
    addBackdropTree(tx, tz, sXZ, sY, trunkH);
  }

  // Second elevated treeline west of West Ridge Highway & West Villa Plateau (Fishing Club Lodge hillside)
  const treeStepBack = isCompact ? 6.0 : 4.5;
  for (let z = -142; z <= 142; z += treeStepBack) {
    const tz = z + (rng() - 0.5) * 3.6;
    const behindVilla = Math.abs(tz) < 58;
    const tx = (behindVilla ? -153.5 : -136.0) - rng() * 22.0;
    const sXZ = 2.6 + rng() * 1.6;
    const sY = 2.8 + rng() * 1.8;
    const trunkH = 2.4 + rng() * 1.8;
    addBackdropTree(tx, tz, sXZ, sY, trunkH);
  }

  // Upper western sculpted ridge woodland layer mixing deep pines, spruces, oaks & birches across the slopes
  const treeStepUpperSlope = isCompact ? 8.2 : 5.8;
  for (let z = -152; z <= 152; z += treeStepUpperSlope) {
    const tz = z + (rng() - 0.5) * 4.2;
    const behindVilla = Math.abs(tz) < 58;
    const tx = (behindVilla ? -162.0 : -148.0) - rng() * 28.0;
    const sXZ = 2.7 + rng() * 1.6;
    const sY = 2.9 + rng() * 1.8;
    const trunkH = 2.4 + rng() * 1.6;
    addBackdropTree(tx, tz, sXZ, sY, trunkH);
  }

  // Extra dense treeline clusters behind Tennis (z in [35..88]), Plaza (z in [-35..+35]), and Casino (z in [-108..-42])
  const denseZones: Array<[number, number, number]> = [
    [34, 88, isCompact ? 14 : 22],
    [-34, 34, isCompact ? 12 : 20],
    [-108, -42, isCompact ? 14 : 22],
  ];
  for (const [zMin, zMax, count] of denseZones) {
    for (let k = 0; k < count; k++) {
      const tz = zMin + ((k + rng() * 0.8) / count) * (zMax - zMin);
      const isInner = k % 2 === 0;
      const behindVilla = Math.abs(tz) < 58;
      const tx = isInner
        ? -112.5 - rng() * 3.8
        : (behindVilla ? -153.5 : -136.5) - rng() * 20.0;
      const sXZ = isInner ? 1.65 + rng() * 0.7 : 2.6 + rng() * 1.6;
      const sY = isInner ? 2.1 + rng() * 1.1 : 2.8 + rng() * 1.8;
      const trunkH = 2.1 + rng() * 1.5;
      addBackdropTree(tx, tz, sXZ, sY, trunkH);
    }
  }

  // North & South outer sculpted ridge woodland groves behind North/South Ridge Highways & NW/SW curves
  for (const zSign of [-1, 1] as const) {
    const ridgeTreeCount = isCompact ? 26 : 44;
    for (let k = 0; k < ridgeTreeCount; k++) {
      const tx = -158 + (k / ridgeTreeCount) * 224 + (rng() - 0.5) * 7.5;
      const depthBand = k % 3;
      const tzBase = depthBand === 0 ? 154.5 : depthBand === 1 ? 163.5 : 174.0;
      const tz = zSign * (tzBase + rng() * 9.5);
      const sXZ = 2.3 + rng() * 1.6;
      const sY = 2.5 + rng() * 1.8;
      addBackdropTree(tx, tz, sXZ, sY, 2.1 + rng() * 1.5);
    }

    // Lush ground-level hillside shrubs & undergrowth tucked along outer North/South ridge shoulders & foothills
    const nsShrubCount = isCompact ? 24 : 42;
    for (let k = 0; k < nsShrubCount; k++) {
      const sx = -152 + (k / nsShrubCount) * 218 + (rng() - 0.5) * 6.0;
      const sz = zSign * (152.5 + rng() * 24.0);
      addHillsideShrub(sx, sz, 1.15 + rng() * 0.85, 0.62 + rng() * 0.42);
    }
  }

  // Lush hillside shrubs & flowering bushes along the West outer ridge foothills & NW/SW curved highway shoulders
  const westShrubCount = isCompact ? 34 : 58;
  for (let k = 0; k < westShrubCount; k++) {
    const sz = -148 + (k / westShrubCount) * 296 + (rng() - 0.5) * 6.5;
    const behindVilla = Math.abs(sz) < 58;
    const sx = (behindVilla ? -153.0 : -134.5) - rng() * 34.0;
    addHillsideShrub(sx, sz, 1.1 + rng() * 0.9, 0.58 + rng() * 0.45);
  }

  const treeCanopiesMesh = new THREE.InstancedMesh(
    canopyGeo,
    canopyMat,
    Math.max(1, canopyMatrices.length),
  );
  treeCanopiesMesh.name = 'HorizonWestTreelineCanopiesInstanced';
  treeCanopiesMesh.count = canopyMatrices.length;
  treeCanopiesMesh.castShadow = false;
  treeCanopiesMesh.receiveShadow = false;
  for (let i = 0; i < canopyMatrices.length; i++) {
    treeCanopiesMesh.setMatrixAt(i, canopyMatrices[i]);
    treeCanopiesMesh.setColorAt(i, canopyColors[i]);
  }
  treeCanopiesMesh.instanceMatrix.needsUpdate = true;
  if (treeCanopiesMesh.instanceColor) treeCanopiesMesh.instanceColor.needsUpdate = true;
  computeInstancedBoundingVolumes(treeCanopiesMesh, { padding: 1.5, frustumCulled: true });
  treeCanopiesMesh.updateMatrix();
  treeCanopiesMesh.matrixAutoUpdate = false;
  group.add(treeCanopiesMesh);

  const treeTrunksMesh = new THREE.InstancedMesh(
    trunkGeo,
    trunkMat,
    Math.max(1, trunkMatrices.length),
  );
  treeTrunksMesh.name = 'HorizonWestTreelineTrunksInstanced';
  treeTrunksMesh.count = trunkMatrices.length;
  treeTrunksMesh.castShadow = false;
  treeTrunksMesh.receiveShadow = false;
  for (let i = 0; i < trunkMatrices.length; i++) {
    treeTrunksMesh.setMatrixAt(i, trunkMatrices[i]);
  }
  treeTrunksMesh.instanceMatrix.needsUpdate = true;
  computeInstancedBoundingVolumes(treeTrunksMesh, { padding: 1.0, frustumCulled: true });
  treeTrunksMesh.updateMatrix();
  treeTrunksMesh.matrixAutoUpdate = false;
  group.add(treeTrunksMesh);

  // Build InstancedMeshes for the 4 Hidden Forest procedural tree species (alpine_pine, tall_spruce, forest_oak, riverside_birch)
  const windTimeUniform = windUniforms?.uTime ?? windPhaseUniform;
  const proceduralBarkMat = createHorizonProceduralBarkShaderMaterial(
    lightDirUniform,
    lightColorUniform,
    shadowColorUniform,
    windTimeUniform,
  );
  const hiddenForestPrototypes: ProceduralTreePrototype[] = [];
  const hiddenForestTreeMeshes: THREE.InstancedMesh[] = [];

  for (const species of hiddenForestSpeciesOrder) {
    const mats = hiddenForestMatrices[species];
    const tints = hiddenForestTints[species];
    if (mats.length === 0) continue;

    const proto = createProceduralTreePrototype(species, hiddenForestSpeciesSeeds[species]);
    hiddenForestPrototypes.push(proto);

    proto.leafMaterial.uniforms.uWindTime = windTimeUniform;
    if (!proto.leafMaterial.uniforms.uLeafTex.value) {
      proto.leafMaterial.uniforms.uLeafTex.value = initialLeafTex;
    }

    const barkInst = new THREE.InstancedMesh(
      proto.barkGeometry,
      proceduralBarkMat,
      mats.length,
    );
    barkInst.name = `HorizonHiddenForestBark_${species}`;
    barkInst.count = mats.length;
    barkInst.castShadow = false;
    barkInst.receiveShadow = false;

    const leafInst = new THREE.InstancedMesh(
      proto.leafGeometry,
      proto.leafMaterial,
      mats.length,
    );
    leafInst.name = `HorizonHiddenForestLeaf_${species}`;
    leafInst.count = mats.length;
    leafInst.castShadow = false;
    leafInst.receiveShadow = false;

    for (let i = 0; i < mats.length; i++) {
      barkInst.setMatrixAt(i, mats[i]);
      leafInst.setMatrixAt(i, mats[i]);
      leafInst.setColorAt(i, tints[i]);
    }
    barkInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;

    computeInstancedBoundingVolumes(barkInst, { padding: 2.0, frustumCulled: true });
    barkInst.updateMatrix();
    barkInst.matrixAutoUpdate = false;

    computeInstancedBoundingVolumes(leafInst, { padding: 2.5, frustumCulled: true });
    leafInst.updateMatrix();
    leafInst.matrixAutoUpdate = false;

    group.add(barkInst, leafInst);
    hiddenForestTreeMeshes.push(barkInst, leafInst);
  }

  scene.add(group);

  const instancedMeshes: readonly THREE.InstancedMesh[] = [
    hillMoundsMesh,
    treeCanopiesMesh,
    treeTrunksMesh,
    ...hiddenForestTreeMeshes,
  ];

  return {
    group,
    hillMoundsMesh,
    treeCanopiesMesh,
    treeTrunksMesh,
    hiddenForestTreeMeshes,
    instancedMeshes,
    treeCoords: backdropTreeCoords as ReadonlyArray<{ x: number; z: number; scale: number }>,
    getDrawCallCount: () => instancedMeshes.length,
    setLeafMaskTexture: (tex: THREE.Texture | null | undefined) => {
      if (!tex) return;
      canopyMat.uniforms.uLeafTex.value = tex;
      canopyMat.uniformsNeedUpdate = true;
    },
    dispose: () => {
      scene.remove(group);
      hillGeo.dispose();
      canopyGeo.dispose();
      trunkGeo.dispose();
      hillMat.dispose();
      canopyMat.dispose();
      trunkMat.dispose();
      proceduralBarkMat.dispose();
      for (const proto of hiddenForestPrototypes) {
        proto.dispose();
      }
      if (ownedFallbackLeafTex) {
        ownedFallbackLeafTex.dispose();
        ownedFallbackLeafTex = null;
      }
    },
  };
}
