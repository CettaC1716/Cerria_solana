import * as THREE from 'three';
import type { FishActor } from './fish-kit.js';
import type { SquidActor } from './squid-kit.js';
import {
  CERRIA_FISH_KIT_SPECIES_CATALOG,
  LEGACY_FISH_SPECIES_ALIASES,
} from './cerriaFishKitCatalog';
import type { FishRarityTier } from './cerriaFishingMarket';

type FishKitModule = typeof import('./fish-kit.js');
type SquidKitModule = typeof import('./squid-kit.js');

let fishKitModPromise: Promise<FishKitModule> | null = null;
let squidKitModPromise: Promise<SquidKitModule> | null = null;

function getFishKitModule(): Promise<FishKitModule> {
  if (!fishKitModPromise) fishKitModPromise = import('./fish-kit.js');
  return fishKitModPromise;
}

function getSquidKitModule(): Promise<SquidKitModule> {
  if (!squidKitModPromise) squidKitModPromise = import('./squid-kit.js');
  return squidKitModPromise;
}

export interface CerriaAquaticActor {
  id: string;
  kind: 'fish' | 'squid';
  object: THREE.Group;
  setMotion(motion: 'swim' | 'fight' | 'hover'): void;
  update(dt: number): void;
  dispose(): void;
}

const VALID_FISH_KIT_IDS = new Set<string>(
  CERRIA_FISH_KIT_SPECIES_CATALOG.filter((s) => s.modelKind !== 'squid').map((s) => s.speciesId),
);
const SQUID_IDS = new Set<string>(['aori', 'kouika']);

export const CERRIA_SPECIES_TO_FISH_KIT_ID: Record<string, string> = {
  ...LEGACY_FISH_SPECIES_ALIASES,
};

export const FISH_KIT_RARITY_CLASSIFICATION: Record<string, FishRarityTier> = Object.fromEntries(
  CERRIA_FISH_KIT_SPECIES_CATALOG.map((spec) => [spec.speciesId, spec.rarity]),
);

export function classifyFishKitRarity(kitId: string): FishRarityTier {
  const resolved = resolveFishKitId(kitId);
  return FISH_KIT_RARITY_CLASSIFICATION[resolved] ?? 'Common';
}

export type FishWaterZone = 'harbor' | 'lake';

export function classifyFishKitWaterZone(kitId: string): FishWaterZone {
  const resolved = resolveFishKitId(kitId);
  const spec = CERRIA_FISH_KIT_SPECIES_CATALOG.find((s) => s.speciesId === resolved);
  return spec?.waterZone === 'central_oasis' ||
    spec?.waterZone === 'forest_river' ||
    spec?.waterZone === 'forest_lake'
    ? 'lake'
    : 'harbor';
}

const FISH_KIT_BASE_URL = '/assets/fish-kit/fish/';
const SQUID_KIT_BASE_URL = '/assets/squid-shrimp-kit/';

const loadedFishIds = new Set<string>();
const inflightFishLoads = new Map<string, Promise<void>>();
const loadedSquidIds = new Set<string>();
const inflightSquidLoads = new Map<string, Promise<void>>();

export function resolveFishKitId(speciesId: string): string {
  const raw = (speciesId || '').trim();
  const aliased = LEGACY_FISH_SPECIES_ALIASES[raw] || raw;
  if (SQUID_IDS.has(aliased)) return aliased;
  if (VALID_FISH_KIT_IDS.has(aliased)) return aliased;
  // Common filename -> key fallback (e.g. suzuki -> seabass, masaba -> saba)
  if (aliased === 'suzuki') return 'seabass';
  if (aliased === 'masaba') return 'saba';
  return 'aji';
}

export async function ensureFishKitLoaded(speciesOrKitId: string): Promise<string> {
  const kitId = resolveFishKitId(speciesOrKitId);
  if (SQUID_IDS.has(kitId)) {
    if (loadedSquidIds.has(kitId)) return kitId;
    let pending = inflightSquidLoads.get(kitId);
    if (!pending) {
      pending = getSquidKitModule()
        .then((mod) => mod.loadSquids(SQUID_KIT_BASE_URL, [kitId]))
        .then(() => {
          loadedSquidIds.add(kitId);
        })
        .finally(() => {
          inflightSquidLoads.delete(kitId);
        });
      inflightSquidLoads.set(kitId, pending);
    }
    await pending;
    return kitId;
  }

  if (loadedFishIds.has(kitId)) return kitId;
  let pending = inflightFishLoads.get(kitId);
  if (!pending) {
    pending = getFishKitModule()
      .then((mod) => mod.loadFish(FISH_KIT_BASE_URL, [kitId]))
      .then(() => {
        loadedFishIds.add(kitId);
      })
      .finally(() => {
        inflightFishLoads.delete(kitId);
      });
    inflightFishLoads.set(kitId, pending);
  }
  await pending;
  return kitId;
}

/**
 * Fits any fish or squid model (from 3cm Medaka to 150cm Yellowfin Tuna) into a
 * uniform showcase bounding extent so it is always centered and crisp in modals.
 */
export function fitAquaticObjectToExtent(
  container: THREE.Group,
  inner: THREE.Object3D,
  targetExtent = 0.96,
): void {
  container.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  if (box.isEmpty()) return;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const scale = targetExtent / maxDim;
  inner.scale.multiplyScalar(scale);
  container.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(inner);
  scaledBox.getCenter(center);
  inner.position.sub(center);
}

export async function createCerriaAquaticActorAsync(
  speciesOrKitId: string,
  lengthCm?: number,
  options?: { motion?: 'swim' | 'fight' | 'hover'; fitExtent?: number; profileLeft?: boolean },
): Promise<CerriaAquaticActor> {
  const kitId = await ensureFishKitLoaded(speciesOrKitId);
  const wrapper = new THREE.Group();
  const motion = options?.motion ?? 'swim';

  if (SQUID_IDS.has(kitId)) {
    const { createSquid } = await getSquidKitModule();
    const squidActor: SquidActor = createSquid(kitId, {
      detail: 'full',
      floorY: -1.2,
      home: new THREE.Vector3(0, 0, 0),
    });
    squidActor.setMotion(motion === 'fight' ? 'hooked' : 'hover');
    squidActor.update(0.016);
    if (options?.profileLeft !== false) {
      squidActor.object.rotation.y = -Math.PI / 2;
    }
    wrapper.add(squidActor.object);
    if (options?.fitExtent) {
      fitAquaticObjectToExtent(wrapper, squidActor.object, options.fitExtent);
    }
    return {
      id: kitId,
      kind: 'squid',
      object: wrapper,
      setMotion(next) {
        squidActor.setMotion(next === 'fight' ? 'hooked' : 'hover');
      },
      update(dt) {
        squidActor.update(dt);
      },
      dispose() {
        squidActor.dispose();
        wrapper.removeFromParent();
      },
    };
  }

  const { createFish } = await getFishKitModule();
  const fishActor: FishActor = createFish(kitId, lengthCm);
  fishActor.setMotion(motion === 'fight' ? 'fight' : 'swim');
  fishActor.update(0.016);
  // fish-kit faces +Z by default; -PI/2 rotates to face left cleanly in studio profile
  if (options?.profileLeft !== false) {
    fishActor.object.rotation.y = -Math.PI / 2;
  }
  wrapper.add(fishActor.object);
  if (options?.fitExtent) {
    fitAquaticObjectToExtent(wrapper, fishActor.object, options.fitExtent);
  }
  return {
    id: kitId,
    kind: 'fish',
    object: wrapper,
    setMotion(next) {
      fishActor.setMotion(next === 'fight' ? 'fight' : 'swim');
    },
    update(dt) {
      fishActor.update(dt);
    },
    dispose() {
      fishActor.dispose();
      wrapper.removeFromParent();
    },
  };
}

export async function createCerriaFishKitActorAsync(
  speciesOrKitId: string,
  lengthCm?: number,
  options?: { motion?: 'swim' | 'fight' | 'hover'; fitExtent?: number; profileLeft?: boolean },
): Promise<CerriaAquaticActor> {
  return createCerriaAquaticActorAsync(speciesOrKitId, lengthCm, options);
}
