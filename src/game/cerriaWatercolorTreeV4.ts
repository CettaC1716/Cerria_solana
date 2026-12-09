import * as THREE from 'three';
import {
  createWatercolorTree,
  defaultWatercolorTreeOptions,
} from './vendor/watercolorTreeV4Core.js';

export interface WatercolorTreeV4Options {
  leafLightColor?: string;
  leafMidColor?: string;
  leafShadowColor?: string;
  barkColor?: string;
  barkWhiteColor?: string;
  mossColor?: string;
  glowColor?: string;
  windStrength?: number;
  leafDensity?: number;
  swayLag?: number;
  grainStrength?: number;
  glowIntensity?: number;
  ribbonOpacity?: number;
  bgLightness?: number;
  cycleDuration?: number;
  fallingLeafScale?: number;
}

export interface WatercolorTreeV4Handle {
  group: THREE.Group;
  modelBounds: THREE.Box3;
  cycleDuration: number;
  setTime: (seconds: number) => void;
  setOptions: (partial: WatercolorTreeV4Options) => void;
  setBgLightness: (bgLightness: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Hand-tuned Sakura Blossom preset for 00GameDevs Watercolor Tree v4:
 * - Soft pastel-to-rose sakura canopy with deep plum-rose watercolor shadow depth
 * - Warm dark cherrywood bark with pale sunlit highlights & spring moss roots
 * - Full falling sakura petals, swirling watercolor wind brush trails, and luminous pink glints
 */
export const SAKURA_WATERCOLOR_TREE_PRESET: Readonly<Required<WatercolorTreeV4Options>> = {
  leafLightColor: '#ffd4e5',
  leafMidColor: '#f48fb1',
  leafShadowColor: '#a6456c',
  barkColor: '#4a373b',
  barkWhiteColor: '#e8dcd8',
  mossColor: '#88ba6c',
  glowColor: '#ffe6f0',
  windStrength: 1.15,
  leafDensity: 1.0,
  swayLag: 1.0,
  grainStrength: 0.78,
  glowIntensity: 0.58,
  ribbonOpacity: 0.92,
  bgLightness: 0.72,
  cycleDuration: 10,
  fallingLeafScale: 0.34,
};

/**
 * Experimental preview placement on the lush West Plaza North wildflower lawn
 * (between the West Plaza North glass balustrade at z = -38.05 and the Grand Casino
 * South promenade at z = -50.20, directly visible from beside Municipal Hall & Hydrant #613).
 */
export const WEST_PLAZA_SAKURA_EXPERIMENT_SPOT = {
  x: -90.5,
  z: -44.8,
  scale: 1.45,
  rotY: 0.55,
  ySinkOffset: -0.08,
  cullRadiusM: 125,
} as const;

const DEFAULT_START_TIME_SEC = 3.1;

export function createCerriaWatercolorTreeV4(
  options: WatercolorTreeV4Options = {},
): WatercolorTreeV4Handle {
  const merged: Required<WatercolorTreeV4Options> = {
    ...(defaultWatercolorTreeOptions as Required<WatercolorTreeV4Options>),
    ...options,
  };

  const asset = createWatercolorTree(THREE, merged);

  const group = new THREE.Group();
  group.name = 'CerriaWatercolorTreeV4';
  group.userData = {
    units: 'meters',
    origin: 'base-center',
  };
  group.add(asset.group);

  // Mark atmospheric VFX layers (wind trails, wisps, falling petals, glints) so
  // base grounding measures strictly the trunk/canopy root base.
  for (let i = 5; i < asset.group.children.length; i++) {
    asset.group.children[i].userData.objectEffect = true;
  }

  group.updateMatrixWorld(true);
  const modelBounds = new THREE.Box3();
  for (let i = 0; i < asset.group.children.length; i++) {
    const child = asset.group.children[i];
    if (!child.userData.objectEffect) {
      modelBounds.expandByObject(child);
    }
  }
  if (!modelBounds.isEmpty()) {
    const groundOffset = -modelBounds.min.y;
    asset.group.position.y = groundOffset;
    modelBounds.translate(new THREE.Vector3(0, groundOffset, 0));
    group.updateMatrixWorld(true);
  }

  let timeSec = DEFAULT_START_TIME_SEC;
  let lastBgLightness = merged.bgLightness;
  let disposed = false;

  asset.setTime(timeSec);

  const setTime = (seconds: number): void => {
    if (disposed || !Number.isFinite(seconds)) return;
    const cycle = asset.cycleDuration || merged.cycleDuration;
    timeSec = ((seconds % cycle) + cycle) % cycle;
    asset.setTime(timeSec);
  };

  const setOptions = (partial: WatercolorTreeV4Options): void => {
    if (disposed) return;
    if (partial.bgLightness !== undefined) {
      lastBgLightness = partial.bgLightness;
    }
    asset.setOptions(partial);
  };

  const setBgLightness = (bgLightness: number): void => {
    if (disposed || !Number.isFinite(bgLightness)) return;
    const clamped = THREE.MathUtils.clamp(bgLightness, 0, 1);
    if (Math.abs(clamped - lastBgLightness) < 0.015) return;
    lastBgLightness = clamped;
    asset.setOptions({ bgLightness: clamped });
  };

  const update = (dt: number): void => {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return;
    setTime(timeSec + Math.min(dt, 0.1));
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    asset.dispose();
    group.clear();
  };

  return {
    group,
    modelBounds,
    cycleDuration: asset.cycleDuration || merged.cycleDuration,
    setTime,
    setOptions,
    setBgLightness,
    update,
    dispose,
  };
}
