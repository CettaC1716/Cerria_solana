import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  loadModularApparelGltf,
  parseModularAssetSlotFragment,
  runWithStylizedCharShowcaseLighting,
  setBlitzStylizedCharViewportSize,
} from '../game/cerriaShadersAndAssets';
import { registerGltfDecoderRenderer } from '../game/cerriaGltfDecoders';
import { classifyDefaultAvatarSlotFromMeshName } from '../game/cerriaWardrobeStudioRules';
import { lookupPrebakedWardrobeThumb } from '../game/wardrobePrebakedThumbs';

const THUMB_RENDER_SIZE = 224;
const thumbnailCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

// Serialize fallback WebGL thumbnail renders (1 per frame) so dynamically rasterized
// outfit items never cause a main-thread + GPU stall when a grid mounts.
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

/**
 * Clones an apparel material while preserving custom `onBeforeCompile` + `customProgramCacheKey`
 * shaders (e.g. `convertToStylizedPlayerCharacterMaterial`'s 2-band matte anime cel shader),
 * because `THREE.Material.prototype.clone()` drops `onBeforeCompile` hooks.
 */
export function cloneStylizedApparelMaterial(mat: THREE.Material): THREE.Material {
  const matClone = mat.clone();
  if (typeof mat.onBeforeCompile === 'function') {
    matClone.onBeforeCompile = mat.onBeforeCompile;
  }
  if (typeof mat.customProgramCacheKey === 'function') {
    matClone.customProgramCacheKey = mat.customProgramCacheKey;
  }
  matClone.userData = { ...(mat.userData ?? {}) };
  matClone.side = THREE.DoubleSide;
  if (matClone.userData?.isPbrGarmentMaterial) {
    const std = matClone as THREE.MeshStandardMaterial;
    std.roughness = Math.max(std.roughness ?? 0.86, 0.86);
    std.envMapIntensity = Math.min(std.envMapIntensity ?? 0.4, 0.4);
  }
  matClone.needsUpdate = true;
  return matClone;
}

function findCleanAxisMinMax(sorted: number[]): [number, number] {
  const n = sorted.length;
  if (n === 0) return [0, 0];
  if (n < 40) return [sorted[0], sorted[n - 1]];
  // Trim only tiny extreme tail anchor glitches (<= 1.5% and <= 24 vertices) separated by a clear empty gap,
  // preserving real bilateral components such as paired wrist cuffs on small sub-meshes.
  const maxTail = Math.min(24, Math.floor(0.015 * (n - 1)));
  if (maxTail < 1) return [sorted[0], sorted[n - 1]];
  const highStart = n - 1 - maxTail;
  const coreSpan = Math.max(0.001, sorted[highStart] - sorted[maxTail]);
  const gapThresh = Math.max(0.08, coreSpan * 0.30);

  let minVal = sorted[0];
  for (let i = maxTail; i >= 1; i--) {
    if (sorted[i] - sorted[i - 1] > gapThresh) {
      minVal = sorted[i];
      break;
    }
  }
  let maxVal = sorted[n - 1];
  for (let i = highStart; i <= n - 2; i++) {
    if (sorted[i + 1] - sorted[i] > gapThresh) {
      maxVal = sorted[i];
      break;
    }
  }
  return [minVal, maxVal];
}

/**
 * Computes a world-space Box3 across visible meshes while stripping isolated stray anchor vertices
 * (e.g. single leftover floor/ankle vertices that inflate shorts bounds from 0.26m to 0.88m).
 */
export function computeRobustOutfitsWorldBounds(visibleMeshes: THREE.Mesh[]): THREE.Box3 {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const meshBox = new THREE.Box3();

  for (const vm of visibleMeshes) {
    const skinned = vm as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      skinned.skeleton.update();
    }
    const pos = vm.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos || pos.count === 0) {
      box.expandByObject(vm);
      continue;
    }

    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    const useSkinTransform =
      Boolean(skinned.isSkinnedMesh) &&
      typeof skinned.applyBoneTransform === 'function' &&
      Boolean(vm.geometry.getAttribute('skinIndex')) &&
      Boolean(vm.geometry.getAttribute('skinWeight'));

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (useSkinTransform) {
        skinned.applyBoneTransform(i, v);
      }
      v.applyMatrix4(vm.matrixWorld);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        xs.push(v.x);
        ys.push(v.y);
        zs.push(v.z);
      }
    }

    if (xs.length === 0) continue;
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    zs.sort((a, b) => a - b);
    const [minX, maxX] = findCleanAxisMinMax(xs);
    const [minY, maxY] = findCleanAxisMinMax(ys);
    const [minZ, maxZ] = findCleanAxisMinMax(zs);
    meshBox.min.set(minX, minY, minZ);
    meshBox.max.set(maxX, maxY, maxZ);
    box.union(meshBox);
  }

  return box;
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
    registerGltfDecoderRenderer(renderer);
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_RENDER_SIZE, THUMB_RENDER_SIZE, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#fff8f0', '#3b3248', 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff4e6', 1.45);
    key.position.set(1.8, 2.6, 2.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#c4b5fd', 0.65);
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
  // Keep prebaked thumbnails for architectural house dioramas; rasterize outfits dynamically
  // so every garment shares the exact matte anime cel shader and tight outlier-trimmed framing.
  if (glbPath.includes('/assets/houses/')) {
    const prebaked = lookupPrebakedWardrobeThumb(glbPath);
    if (prebaked) return prebaked;
  }
  return thumbnailCache.get(glbPath) ?? null;
}

/**
 * Rasterizes outfit GLBs dynamically using the same stylized matte anime cel shader seen on avatars
 * (1 render per animation frame via `scheduleSerialFallback`, cached in-session), while keeping
 * pre-baked static thumbnails for heavy house architectural GLBs.
 */
export async function renderWardrobeItemThumbnail(
  glbPath: string | null,
): Promise<string | null> {
  if (!glbPath) return null;
  if (glbPath.includes('/assets/houses/')) {
    const prebaked = lookupPrebakedWardrobeThumb(glbPath);
    if (prebaked) return prebaked;
  }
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
      const clonedMats: THREE.Material[] = [];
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
          if (Array.isArray(m.material)) {
            m.material = m.material.map((mat) => {
              const mc = cloneStylizedApparelMaterial(mat);
              clonedMats.push(mc);
              return mc;
            });
          } else if (m.material) {
            const mc = cloneStylizedApparelMaterial(m.material);
            clonedMats.push(mc);
            m.material = mc;
          }
          m.visible = true;
          m.frustumCulled = false;
          visibleMeshes.push(m);
        }
      });

      if (visibleMeshes.length === 0) {
        for (const g of clonedGeos) g.dispose();
        for (const mat of clonedMats) mat.dispose();
        return null;
      }

      holder.add(cloned);
      cloned.updateMatrixWorld(true);

      const isHouseGlb = glbPath.includes('/assets/houses/');
      const box = isHouseGlb
        ? (() => {
            const b = new THREE.Box3();
            for (const vm of visibleMeshes) b.expandByObject(vm);
            return b;
          })()
        : computeRobustOutfitsWorldBounds(visibleMeshes);

      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getSize(size);
        box.getCenter(center);
      }

      const isLowProfileAccessory = !isHouseGlb && size.y < 0.16;
      const rotY = isHouseGlb
        ? -0.58
        : isLowProfileAccessory && size.x < 0.8
          ? 0.46
          : 0.24;
      const camY = isHouseGlb ? 0.92 : isLowProfileAccessory ? 0.68 : 0.22;
      const camZ = isHouseGlb ? 2.15 : 2.35;

      holder.rotation.y = rotY;
      ctx.camera.position.set(0, camY, camZ);
      ctx.camera.lookAt(0, 0, 0);
      ctx.camera.updateMatrixWorld(true);

      if (!box.isEmpty()) {
        if (isHouseGlb) {
          const maxDim = Math.max(size.x, size.y, size.z, 0.08);
          const scale = 1.05 / maxDim;
          cloned.scale.setScalar(scale);
          cloned.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        } else {
          // Exact perspective-projected corner fitting after holder rotation so wide crop tops,
          // shorts, caps, shoes, and full outfits fill ~82% of the card cleanly without clipping.
          const camDist = ctx.camera.position.length();
          const halfFovRad = THREE.MathUtils.degToRad(ctx.camera.fov * 0.5);
          const frustumHalf = camDist * Math.tan(halfFovRad);
          const targetHalf = frustumHalf * 0.82;

          const holderMat = new THREE.Matrix4().makeRotationY(rotY);
          const camView = ctx.camera.matrixWorldInverse;
          const combined = new THREE.Matrix4().multiplyMatrices(camView, holderMat);

          const corners = [
            new THREE.Vector3(box.min.x - center.x, box.min.y - center.y, box.min.z - center.z),
            new THREE.Vector3(box.max.x - center.x, box.min.y - center.y, box.min.z - center.z),
            new THREE.Vector3(box.min.x - center.x, box.max.y - center.y, box.min.z - center.z),
            new THREE.Vector3(box.max.x - center.x, box.max.y - center.y, box.min.z - center.z),
            new THREE.Vector3(box.min.x - center.x, box.min.y - center.y, box.max.z - center.z),
            new THREE.Vector3(box.max.x - center.x, box.min.y - center.y, box.max.z - center.z),
            new THREE.Vector3(box.min.x - center.x, box.max.y - center.y, box.max.z - center.z),
            new THREE.Vector3(box.max.x - center.x, box.max.y - center.y, box.max.z - center.z),
          ];

          let scale = 12;
          for (const c of corners) {
            c.applyMatrix4(combined);
            // In camera space: camera is at (0,0,0) looking down -Z; origin is at z = -camDist.
            const deltaZTowardCam = c.z + camDist;
            const denomX = Math.abs(c.x) + (targetHalf / camDist) * deltaZTowardCam;
            const denomY = Math.abs(c.y) + (targetHalf / camDist) * deltaZTowardCam;
            if (denomX > 1e-4) scale = Math.min(scale, targetHalf / denomX);
            if (denomY > 1e-4) scale = Math.min(scale, targetHalf / denomY);
          }
          scale = Math.max(0.25, Math.min(12, scale));
          cloned.scale.setScalar(scale);
          cloned.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        }
      }

      ctx.scene.add(holder);
      ctx.renderer.setClearColor(0x000000, 0);
      ctx.renderer.clear();
      runWithStylizedCharShowcaseLighting(() => {
        setBlitzStylizedCharViewportSize(THUMB_RENDER_SIZE, THUMB_RENDER_SIZE);
        ctx.renderer.render(ctx.scene, ctx.camera);
      });

      const dataUrl = ctx.renderer.domElement.toDataURL('image/webp', 0.9);
      ctx.scene.remove(holder);
      for (const g of clonedGeos) {
        g.dispose();
      }
      for (const mat of clonedMats) {
        mat.dispose();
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
