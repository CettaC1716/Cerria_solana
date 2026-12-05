import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  loadModularApparelGltf,
  parseModularAssetSlotFragment,
} from '../game/cerriaShadersAndAssets';
import { classifyDefaultAvatarSlotFromMeshName } from '../game/cerriaWardrobeStudioRules';
import { lookupPrebakedWardrobeThumb } from '../game/wardrobePrebakedThumbs';

const thumbnailCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

// Serialize fallback WebGL thumbnail renders (1 per frame) so unbaked `#slot=` items
// never cause a main-thread + GPU stall when a grid mounts.
let fallbackRenderQueueTail: Promise<void> = Promise.resolve();

function scheduleSerialFallback<T>(work: () => Promise<T>): Promise<T> {
  const run = fallbackRenderQueueTail.then(async () => {
    await new Promise<void>((resolve) => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
    return work();
  });
  fallbackRenderQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let idleDisposeTimer: number | null = null;

function scheduleIdleDispose(): void {
  if (typeof window === 'undefined') return;
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
  }
  idleDisposeTimer = window.setTimeout(() => {
    idleDisposeTimer = null;
    if (sharedRenderer) {
      sharedRenderer.dispose();
      sharedRenderer.forceContextLoss();
      sharedRenderer = null;
    }
    sharedScene = null;
    sharedCamera = null;
  }, 15000);
}

function getOrCreateThumbRenderer(): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null {
  if (typeof document === 'undefined') return null;
  if (sharedRenderer && sharedScene && sharedCamera) {
    scheduleIdleDispose();
    return { renderer: sharedRenderer, scene: sharedScene, camera: sharedCamera };
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(160, 160, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#fff8f0', '#3b3248', 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff4e6', 1.8);
    key.position.set(1.8, 2.6, 2.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#c4b5fd', 0.9);
    rim.position.set(-2.0, 1.5, -1.8);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 25);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    scheduleIdleDispose();
    return { renderer, scene, camera };
  } catch {
    return null;
  }
}

export function getCachedWardrobeItemThumbnail(glbPath: string | null): string | null {
  if (!glbPath) return null;
  const prebaked = lookupPrebakedWardrobeThumb(glbPath);
  if (prebaked) return prebaked;
  return thumbnailCache.get(glbPath) ?? null;
}

/**
 * Returns a pre-baked static 192x192 WebP thumbnail immediately when available (zero GLB download,
 * zero WebGL context), or falls back to a serialized 1-per-frame offscreen WebGL render for
 * `#slot=...` dynamic extracts.
 */
export async function renderWardrobeItemThumbnail(
  glbPath: string | null,
): Promise<string | null> {
  if (!glbPath) return null;
  const prebaked = lookupPrebakedWardrobeThumb(glbPath);
  if (prebaked) return prebaked;
  const cached = thumbnailCache.get(glbPath);
  if (cached) return cached;

  const existing = inFlightRequests.get(glbPath);
  if (existing) return existing;

  const task = scheduleSerialFallback(async (): Promise<string | null> => {
    try {
      const gltf = await loadModularApparelGltf(glbPath);
      if (!gltf?.scene) return null;
      const ctx = getOrCreateThumbRenderer();
      if (!ctx) return null;

      const slotFilter = parseModularAssetSlotFragment(glbPath);
      const holder = new THREE.Group();
      const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;
      const clonedGeos: THREE.BufferGeometry[] = [];
      const visibleMeshes: THREE.Mesh[] = [];

      cloned.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const m = node as THREE.Mesh;
          const lower = (m.name || '').toLowerCase();
          const parentLower = (m.parent?.name || '').toLowerCase();
          if (
            lower.includes('outline') ||
            lower.includes('_skin') ||
            lower.includes('basedoll') ||
            lower.includes('icosphere') ||
            lower.startsWith('head_') ||
            lower.startsWith('ears_') ||
            lower.startsWith('col_') ||
            parentLower.startsWith('col_') ||
            lower.startsWith('backdrop_') ||
            parentLower.startsWith('backdrop_') ||
            lower.includes('skydome') ||
            parentLower.includes('skydome') ||
            lower.startsWith('spring_terrain') ||
            parentLower.startsWith('spring_terrain') ||
            lower.startsWith('spring_tree_cutouts') ||
            parentLower.startsWith('spring_tree_cutouts')
          ) {
            m.visible = false;
            return;
          }
          if (slotFilter) {
            const meshSlot = classifyDefaultAvatarSlotFromMeshName(m.name);
            const keep =
              slotFilter === 'costume'
                ? meshSlot === 'torso' ||
                  meshSlot === 'legs' ||
                  meshSlot === 'feet' ||
                  meshSlot === 'hands' ||
                  meshSlot === 'neck'
                : meshSlot === slotFilter;
            if (!keep) {
              m.visible = false;
              return;
            }
          }
          if (m.geometry) {
            m.geometry = m.geometry.clone();
            clonedGeos.push(m.geometry);
          }
          m.visible = true;
          m.frustumCulled = false;
          visibleMeshes.push(m);
        }
      });

      if (visibleMeshes.length === 0) {
        return null;
      }

      holder.add(cloned);
      cloned.updateMatrixWorld(true);
      const box = new THREE.Box3();
      for (const vm of visibleMeshes) {
        box.expandByObject(vm);
      }
      if (!box.isEmpty()) {
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.08);
        const scale = 1.05 / maxDim;
        cloned.scale.setScalar(scale);
        cloned.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
      }
      const isHouseGlb = glbPath.includes('/assets/houses/');
      holder.rotation.y = isHouseGlb ? -0.58 : 0.28;

      ctx.scene.add(holder);
      ctx.camera.position.set(0, isHouseGlb ? 0.92 : 0.08, isHouseGlb ? 2.15 : 2.35);
      ctx.camera.lookAt(0, 0, 0);
      ctx.renderer.setClearColor(0x000000, 0);
      ctx.renderer.clear();
      ctx.renderer.render(ctx.scene, ctx.camera);

      const dataUrl = ctx.renderer.domElement.toDataURL('image/webp', 0.88);
      ctx.scene.remove(holder);
      for (const g of clonedGeos) {
        g.dispose();
      }
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        thumbnailCache.set(glbPath, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(glbPath);
    }
  });

  inFlightRequests.set(glbPath, task);
  return task;
}
