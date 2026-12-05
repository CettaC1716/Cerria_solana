import * as THREE from 'three';

export interface SquidActor {
  id: string;
  object: THREE.Group;
  squid: { root: THREE.Group };
  setMotion(motion: string): void;
  update(dt: number): void;
  dispose(): void;
}

export const SQUID_LIST: Array<{ id: string; ja: string; en: string }>;
export const SQUID_MOTIONS: Array<{ id: string; ja: string; en: string }>;

export function loadSquids(folder: string, ids?: string[]): Promise<void>;
export function createSquid(
  id: string,
  opt?: { detail?: 'full' | 'low'; floorY?: number; home?: THREE.Vector3 },
): SquidActor;
