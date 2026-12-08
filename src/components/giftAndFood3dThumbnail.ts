import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CafeMenuItemId } from '../game/cerriaCafeRules';
import type { CentralPlazaGiftPreviewKind } from '../game/shopStorefrontCatalogEngine';
import { createCafeFoodPropMesh } from '../game/cerriaCafeFoodPropBuilder';
import {
  buildCafeFoodShowcase3D,
  buildSpecialGiftShowcase3D,
} from '../game/cerriaGiftShowcase3DBuilder';

interface ThumbnailCameraPreset {
  yaw: number;
  pitch: number;
  fitPadding: number;
}

const GIFT_CAMERA_PRESETS: Record<CentralPlazaGiftPreviewKind, ThumbnailCameraPreset> = {
  rose_bouquet: { yaw: -0.22, pitch: 0.26, fitPadding: 1.08 },
  sunflower_bouquet: { yaw: -0.22, pitch: 0.26, fitPadding: 1.08 },
  lavender_bouquet: { yaw: -0.22, pitch: 0.26, fitPadding: 1.08 },
  macaron_box: { yaw: -0.34, pitch: 0.44, fitPadding: 1.08 },
  truffle_box: { yaw: -0.34, pitch: 0.44, fitPadding: 1.08 },
  tea_set: { yaw: -0.38, pitch: 0.34, fitPadding: 1.08 },
};

const CAFE_FOOD_CAMERA_PRESETS: Record<CafeMenuItemId, ThumbnailCameraPreset> = {
  latte: { yaw: -0.32, pitch: 0.42, fitPadding: 1.08 },
  espresso: { yaw: -0.32, pitch: 0.42, fitPadding: 1.08 },
  iced_latte: { yaw: -0.28, pitch: 0.24, fitPadding: 1.08 },
  hot_mocha: { yaw: -0.28, pitch: 0.24, fitPadding: 1.08 },
  croissant: { yaw: -0.34, pitch: 0.42, fitPadding: 1.08 },
  sandwich: { yaw: -0.34, pitch: 0.3, fitPadding: 1.08 },
  cinnamon_roll: { yaw: -0.34, pitch: 0.42, fitPadding: 1.08 },
  donut: { yaw: -0.34, pitch: 0.42, fitPadding: 1.08 },
  muffin: { yaw: -0.3, pitch: 0.3, fitPadding: 1.08 },
};

const THUMB_CACHE = new Map<string, string>();
const IN_FLIGHT_PROMISES = new Map<string, Promise<string | null>>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let sharedEnvTarget: THREE.WebGLRenderTarget | null = null;
let idleDisposeTimer: number | null = null;

// Serialized micro-queue so bursts of uncached thumbnails yield between frames
let queueTail: Promise<void> = Promise.resolve();

function scheduleIdleDispose(): void {
  if (typeof window === 'undefined') return;
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
  }
  idleDisposeTimer = window.setTimeout(() => {
    idleDisposeTimer = null;
    if (sharedEnvTarget) {
      sharedEnvTarget.dispose();
      sharedEnvTarget = null;
    }
    if (sharedRenderer) {
      sharedRenderer.dispose();
      sharedRenderer.forceContextLoss();
      sharedRenderer = null;
    }
    sharedScene = null;
    sharedCamera = null;
  }, 6000);
}

function getOrCreateStudioContext(): {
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
    renderer.setSize(256, 256, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();

    // Match ShopProduct3DTurntable studio PMREM + 3-point warm/cool lighting
    try {
      const pmremGen = new THREE.PMREMGenerator(renderer);
      const envTarget = pmremGen.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      sharedEnvTarget = envTarget;
      pmremGen.dispose();
    } catch {
      sharedEnvTarget = null;
    }

    const hemiLight = new THREE.HemisphereLight(0xfff9ee, 0xd8cab8, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.1);
    keyLight.position.set(2.8, 4.2, 3.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2eefc, 0.95);
    fillLight.position.set(-3.0, 2.0, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe7c4, 0.85);
    rimLight.position.set(0.5, 2.6, -3.2);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    scheduleIdleDispose();
    return { renderer, scene, camera };
  } catch {
    return null;
  }
}

function renderObjectToDataUrl(
  object: THREE.Object3D,
  preset: ThumbnailCameraPreset,
): string | null {
  const ctx = getOrCreateStudioContext();
  if (!ctx) return null;

  const pivot = new THREE.Group();
  pivot.add(object);
  pivot.rotation.y = preset.yaw;
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  if (box.isEmpty()) return null;

  const center = box.getCenter(new THREE.Vector3());
  // Re-center the rotated mesh strictly around world origin
  pivot.position.sub(center);
  pivot.updateMatrixWorld(true);

  const centeredBox = new THREE.Box3().setFromObject(pivot);
  const { min, max } = centeredBox;

  const cp = Math.cos(preset.pitch);
  const sp = Math.sin(preset.pitch);
  const forward = new THREE.Vector3(0, sp, cp);
  const up = new THREE.Vector3(0, cp, -sp);
  const right = new THREE.Vector3(1, 0, 0);

  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov * 0.5));
  const corners = [
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, min.z),
    new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(max.x, max.y, max.z),
  ];

  let requiredDist = 0.6;
  for (const c of corners) {
    const xAbs = Math.abs(c.dot(right));
    const yAbs = Math.abs(c.dot(up));
    const zNear = c.dot(forward);
    const needed = zNear + (Math.max(xAbs, yAbs) * preset.fitPadding) / halfFovTan;
    if (needed > requiredDist) requiredDist = needed;
  }

  ctx.camera.position.copy(forward).multiplyScalar(requiredDist);
  ctx.camera.lookAt(0, 0, 0);
  ctx.camera.updateProjectionMatrix();

  try {
    ctx.scene.add(pivot);
    ctx.renderer.clear();
    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    ctx.scene.remove(pivot);
    return dataUrl && dataUrl.startsWith('data:image/png') ? dataUrl : null;
  } catch {
    ctx.scene.remove(pivot);
    return null;
  }
}

function enqueueRender(cacheKey: string, task: () => string | null): Promise<string | null> {
  const cached = THUMB_CACHE.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = IN_FLIGHT_PROMISES.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<string | null>((resolve) => {
    queueTail = queueTail.then(
      () =>
        new Promise<void>((done) => {
          const run = () => {
            try {
              const again = THUMB_CACHE.get(cacheKey);
              if (again) {
                resolve(again);
                done();
                return;
              }
              const url = task();
              if (url) {
                THUMB_CACHE.set(cacheKey, url);
              }
              resolve(url);
            } catch {
              resolve(null);
            } finally {
              IN_FLIGHT_PROMISES.delete(cacheKey);
              done();
            }
          };

          if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(run);
          } else {
            run();
          }
        }),
    );
  });

  IN_FLIGHT_PROMISES.set(cacheKey, promise);
  return promise;
}

export function getCachedSpecialGiftThumbnail(
  giftKind: CentralPlazaGiftPreviewKind,
): string | null {
  return THUMB_CACHE.get(`gift:${giftKind}`) ?? null;
}

export function renderSpecialGiftThumbnailAsync(
  giftKind: CentralPlazaGiftPreviewKind,
): Promise<string | null> {
  const cacheKey = `gift:${giftKind}`;
  return enqueueRender(cacheKey, () => {
    const built = buildSpecialGiftShowcase3D(giftKind);
    try {
      const preset = GIFT_CAMERA_PRESETS[giftKind] ?? {
        yaw: -0.28,
        pitch: 0.34,
        fitPadding: 1.08,
      };
      return renderObjectToDataUrl(built.group, preset);
    } finally {
      for (const d of built.disposables) {
        d.dispose();
      }
    }
  });
}

export function getCachedCafeFoodThumbnail(cafeFoodId: CafeMenuItemId): string | null {
  return THUMB_CACHE.get(`cafe:${cafeFoodId}`) ?? null;
}

export function renderCafeFoodThumbnailAsync(
  cafeFoodId: CafeMenuItemId,
): Promise<string | null> {
  const cacheKey = `cafe:${cafeFoodId}`;
  return enqueueRender(cacheKey, () => {
    const preset = CAFE_FOOD_CAMERA_PRESETS[cafeFoodId] ?? {
      yaw: -0.32,
      pitch: 0.36,
      fitPadding: 1.08,
    };
    try {
      const built = buildCafeFoodShowcase3D(cafeFoodId);
      try {
        return renderObjectToDataUrl(built.group, preset);
      } finally {
        for (const d of built.disposables) {
          d.dispose();
        }
      }
    } catch {
      const disposables: Array<{ dispose: () => void }> = [];
      const fallbackRoot = createCafeFoodPropMesh(cafeFoodId);
      fallbackRoot.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) {
          if (mesh.geometry) disposables.push(mesh.geometry);
          if (Array.isArray(mesh.material)) {
            for (const m of mesh.material) disposables.push(m);
          } else if (mesh.material) {
            disposables.push(mesh.material);
          }
        }
      });
      try {
        return renderObjectToDataUrl(fallbackRoot, preset);
      } finally {
        for (const d of disposables) {
          d.dispose();
        }
      }
    }
  });
}
