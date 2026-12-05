import * as THREE from 'three';

export interface FishActor {
  id: string;
  object: THREE.Group;
  setMotion(motion: string): void;
  update(dt: number): void;
  dispose(): void;
}

export const MOTIONS: string[];
export const FISH: Array<{
  id: string;
  file: string;
  ja: string;
  en: string;
  lengthCm: [number, number];
  typicalCm: number;
}>;

export function loadFish(baseUrl: string, ids?: string[]): Promise<void>;
export function createFish(id: string, lengthCm?: number): FishActor;
