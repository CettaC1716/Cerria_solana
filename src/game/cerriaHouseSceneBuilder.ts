import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wireGltfDecoders } from './cerriaGltfDecoders';

/** Public path of the owner-supplied Glass Modern house scene GLB. */
export const GLASS_MODERN_HOUSE_GLB_PATH = '/assets/houses/glass_modern_house.glb';
/** Public path of the 2-story Spring Courtyard Villa apartment scene GLB. */
export const SPRING_COURTYARD_VILLA_GLB_PATH = '/assets/houses/spring_courtyard_villa.glb';

export type ApartmentBuildingModelId = 'glass_modern' | 'spring_courtyard_villa';

export interface ApartmentBuildingModelSpec {
  id: ApartmentBuildingModelId;
  name: string;
  short: string;
  tag: string;
  glbPath: string;
}

export const APARTMENT_BUILDING_MODELS: Record<
  ApartmentBuildingModelId,
  ApartmentBuildingModelSpec
> = {
  glass_modern: {
    id: 'glass_modern',
    name: 'Glass Modern House',
    short: 'Glass Modern',
    tag: '1F · Zen Garden',
    glbPath: GLASS_MODERN_HOUSE_GLB_PATH,
  },
  spring_courtyard_villa: {
    id: 'spring_courtyard_villa',
    name: 'Spring Courtyard Villa',
    short: 'Spring Villa',
    tag: '2F · Courtyard',
    glbPath: SPRING_COURTYARD_VILLA_GLB_PATH,
  },
};

export const APARTMENT_BUILDING_MODEL_IDS: readonly ApartmentBuildingModelId[] = [
  'glass_modern',
  'spring_courtyard_villa',
];

/**
 * Vertical stretch factor applied around `y = 0` to the apartment's architectural
 * shell (walls, glass facades, mullions, beams, door casings, ceilings, roofs,
 * and their wall/partition colliders) so the ceiling height feels more open and
 * spacious (~3.53m..3.71m clear soffit instead of ~2.85m..2.99m) while keeping
 * floors, kitchen joinery, furniture, courtyard perimeter walls, and yard trees
 * at 100% natural scale.
 */
export const HOUSE_SHELL_HEIGHT_SCALE = 1.24;

/**
 * Mount offset (room-local metres) applied to the GLB scene so the model's
 * house floor block (`Col_Floor_House`, GLB centre (1.10, -3.70), size
 * 10.60 x 7.40) lands exactly on the shared cutaway room frame
 * (x -5.3..5.3, z -3.7..3.7, floor top at y 0). The entrance porch then sits
 * at room z ~ +3.7..4.4 and the courtyard garden surrounds the apartment
 * within x -8.67..8.67, z -6.87..7.47.
 */
export const GLASS_MODERN_HOUSE_MOUNT_OFFSET = { x: -1.1, y: 0, z: 3.7 } as const;

const HOUSE_SHELL_STRETCH_PREFIXES = [
  'Wall_',
  'Part_',
  'Glass_',
  'Mullion_',
  'Post_',
  'Beam_',
  'Brow_',
  'Ceiling_',
  'Roof_',
  'DoorCasing_',
  'MainDoor_',
  'MainSlide_',
  'BedSlide_',
  'BathWin_',
  'KitchenWin_',
  'East_Timber_Battens',
  'Col_Wall_',
  'Col_Part_',
  'Col_MainSlide_',
  'Col_BedSlide_',
] as const;

/**
 * Returns true if a GLB node belongs to the apartment's vertical architectural
 * shell and should be stretched by `HOUSE_SHELL_HEIGHT_SCALE` around `y = 0`.
 */
export function isHouseShellHeightScaledNodeName(name: string): boolean {
  if (!name) return false;
  for (let i = 0; i < HOUSE_SHELL_STRETCH_PREFIXES.length; i++) {
    if (name.startsWith(HOUSE_SHELL_STRETCH_PREFIXES[i])) return true;
  }
  return false;
}

const HOUSE_CAMERA_COLLIDER_PREFIXES = [
  'Col_Wall_',
  'Col_Part_',
  'Col_Courtyard_',
  'Col_MainSlide_',
  'Col_BedSlide_',
  'Col_Int_',
  'Col_Perim_',
  'Col_Portico_Col_',
  'Col_Floor_F2_',
] as const;

const HOUSE_CAMERA_ROOF_NODE_NAMES = new Set([
  'Roof_Main_Slate',
  'Roof_East_Ceiling',
  'Roof_East_Cap',
  'Ceiling_Main_OakSoffit',
  'Villa_Roof',
  'Col_Fireplace',
]);

/** Returns true if a GLB node contributes a solid wall/roof obstruction box for the 3rd-person camera. */
export function isHouseCameraObstructionNodeName(name: string): boolean {
  if (!name) return false;
  if (HOUSE_CAMERA_ROOF_NODE_NAMES.has(name)) return true;
  for (let i = 0; i < HOUSE_CAMERA_COLLIDER_PREFIXES.length; i++) {
    if (name.startsWith(HOUSE_CAMERA_COLLIDER_PREFIXES[i])) return true;
  }
  return false;
}

const SPRING_VILLA_ALPHA_TEST_FOLIAGE_MATS = new Set([
  'Lavender_Foliage_Mat',
  'Spring_Forest_Cutout_Mat',
  'Spring_Oak_Foliage_Mat',
  'Sakura_Foliage_Mat',
]);

const SPRING_VILLA_TRANSPARENT_NO_DEPTHWRITE_MATS = new Set([
  'Villa_Glass_Mat',
  'Pool_Water_Mat',
]);

/** Room-local axis-aligned footprint of one hidden `Col_*` collider mesh. */
export interface HouseSceneColliderAabb {
  name: string;
  /** Centre X in room-local coordinates. */
  x: number;
  /** Centre Z in room-local coordinates. */
  z: number;
  /** Half extent along X. */
  hw: number;
  /** Half extent along Z. */
  hd: number;
  /** Bottom Y in room-local coordinates. */
  minY?: number;
  /** Top Y in room-local coordinates. */
  maxY?: number;
}

/** Room-local 3D AABB used by the anti-wall-clipping camera solver. */
export interface HouseCameraObstructionBox {
  name: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface GlassModernHouseSceneHandle {
  /** Group to add under `houseInteriorRoomGrp`; carries the mount offset. */
  root: THREE.Group;
  /**
   * Live list of room-local collider footprints collected from the GLB's
   * `Col_*` meshes. Empty until the async load completes; mutated in place
   * so frame loops can read it every frame without re-querying.
   */
  colliders: HouseSceneColliderAabb[];
  /**
   * Live list of room-local walkable `Col_Floor_*` slabs collected from the GLB.
   */
  floorColliders: HouseSceneColliderAabb[];
  /**
   * Live list of room-local 3D wall/partition/courtyard/roof boxes used by the
   * `house_visit` camera obstruction solver. Populated in place on GLB load.
   */
  cameraColliders: HouseCameraObstructionBox[];
  /** Shows/hides the tagged `Roof_*` / `Ceiling_*` / `Villa_Roof` nodes (visit vs studio). */
  setRoofCeilingVisible: (visible: boolean) => void;
  isRoofCeilingVisible: () => boolean;
  /** Sets the active studio cutaway floor view (`'1f'` | `'2f'` | `'full'`). */
  setStudioFloorView: (view: HouseStudioFloorView) => void;
  getStudioFloorView: () => HouseStudioFloorView;
  /** Hot-swaps the loaded apartment GLB inside the private-house interior room. */
  loadApartmentModel: (modelId: ApartmentBuildingModelId) => void;
  getActiveModelId: () => ApartmentBuildingModelId;
  dispose: () => void;
}

export type HouseStudioFloorView = '1f' | '2f' | 'full';

export const SPRING_VILLA_FLOOR1_SURFACE_Y = 0.2;
export const SPRING_VILLA_FLOOR2_SURFACE_Y = 4.0;
export const SPRING_VILLA_STUDIO_1F_CUTAWAY_HEIGHT = 3.58;
export const SPRING_VILLA_STUDIO_2F_CUTAWAY_HEIGHT = 7.38;
export const SPRING_VILLA_STUDIO_CUTAWAY_HEIGHT = SPRING_VILLA_STUDIO_1F_CUTAWAY_HEIGHT;

export function sanitizeHouseStudioFloorView(
  raw: unknown,
  modelId: ApartmentBuildingModelId,
): HouseStudioFloorView {
  if (raw === 'full') return 'full';
  if (raw === '2f' && modelId === 'spring_courtyard_villa') return '2f';
  return '1f';
}

export function resolveStudioFloorCutawayHeight(
  modelId: ApartmentBuildingModelId,
  view: HouseStudioFloorView,
): number | null {
  if (modelId !== 'spring_courtyard_villa') return null;
  if (view === '1f') return SPRING_VILLA_STUDIO_1F_CUTAWAY_HEIGHT;
  if (view === '2f') return SPRING_VILLA_STUDIO_2F_CUTAWAY_HEIGHT;
  return null;
}

export function resolveHouseFloorSurfaceY(
  modelId: ApartmentBuildingModelId,
  floorLevel: 1 | 2,
): number {
  if (modelId === 'spring_courtyard_villa') {
    return floorLevel === 2 ? SPRING_VILLA_FLOOR2_SURFACE_Y : SPRING_VILLA_FLOOR1_SURFACE_Y;
  }
  return 0;
}

export function resolveHouseStudioCameraTargetY(
  modelId: ApartmentBuildingModelId,
  view: HouseStudioFloorView,
): number {
  if (modelId === 'spring_courtyard_villa') {
    if (view === '2f') return 5.2;
    if (view === 'full') return 3.2;
    return 1.6;
  }
  return view === 'full' ? 1.65 : 1.05;
}

export interface HouseSceneBuilderOptions {
  /** World-space Y origin of the house room group (`HOUSE_ORIGIN_Y`), used to align clipping planes. */
  cutawayWorldOriginY?: number;
}

/**
 * Mounts the Glass Modern house GLB as the private-house interior scene:
 * the model is loaded as-is behind a `window` guard (skipped under
 * node/tests), and every rule that depends on the room (spawn, exit,
 * furniture placement) keeps working from the shared room frame even if the
 * model fails to load.
 *
 * On load:
 * - the model's own `Backdrop_GoldenHour_SkyDome` is removed (the room
 *   already carries a radius-52 studio dome);
 * - apartment shell nodes (walls, glass, mullions, beams, doors, ceiling, roof)
 *   are vertically stretched around `y = 0` by `HOUSE_SHELL_HEIGHT_SCALE` so
 *   the apartment roof is taller and more open without distorting furniture or
 *   the outdoor garden;
 * - every `Col_*` mesh is hidden and its room-local AABB is reported as
 *   collision data (and solid walls/courtyard/roofs populate `cameraColliders`
 *   for strict anti-wall-clipping camera containment);
 * - `Roof_*` / `Ceiling_*` / `Villa_Roof` / `Ceiling_White_Mat` ceiling nodes
 *   are tagged so the Arena can hide them in the top-down studio and show them
 *   in walk-in visit mode, and `spring_courtyard_villa` applies a clean 1F
 *   horizontal cutaway slice in studio mode so 2F floor/walls never block 1F decor.
 */
export function buildGlassModernHouseScene(
  onCollidersReady?: (colliders: HouseSceneColliderAabb[]) => void,
  options?: HouseSceneBuilderOptions,
): GlassModernHouseSceneHandle {
  const root = new THREE.Group();
  root.name = 'GlassModernHouseScene3D';
  root.position.set(
    GLASS_MODERN_HOUSE_MOUNT_OFFSET.x,
    GLASS_MODERN_HOUSE_MOUNT_OFFSET.y,
    GLASS_MODERN_HOUSE_MOUNT_OFFSET.z,
  );

  const colliders: HouseSceneColliderAabb[] = [];
  const floorColliders: HouseSceneColliderAabb[] = [];
  const cameraColliders: HouseCameraObstructionBox[] = [];
  const roofCeilingNodes: THREE.Object3D[] = [];
  const villaCutawayMaterials = new Set<THREE.Material>();
  const cutawayPlaneOriginY = options?.cutawayWorldOriginY ?? 0;
  const villaCutawayPlane = new THREE.Plane(
    new THREE.Vector3(0, -1, 0),
    cutawayPlaneOriginY + SPRING_VILLA_STUDIO_CUTAWAY_HEIGHT,
  );
  let roofCeilingVisible = false;
  let studioFloorView: HouseStudioFloorView = '1f';
  let activeModelId: ApartmentBuildingModelId = 'glass_modern';
  let loadSeq = 0;

  const syncVillaCutawayClipState = () => {
    const planeOriginY =
      options?.cutawayWorldOriginY ?? (root.parent ? root.parent.position.y : 0);
    const cutawayHeight = resolveStudioFloorCutawayHeight(activeModelId, studioFloorView);
    const enableCutaway =
      activeModelId === 'spring_courtyard_villa' &&
      !roofCeilingVisible &&
      cutawayHeight !== null;
    if (cutawayHeight !== null) {
      villaCutawayPlane.constant = planeOriginY + cutawayHeight;
    }
    for (const mat of villaCutawayMaterials) {
      mat.clippingPlanes = enableCutaway ? [villaCutawayPlane] : [];
      mat.clipShadows = enableCutaway;
      mat.needsUpdate = true;
    }
  };

  const setRoofCeilingVisible = (visible: boolean) => {
    roofCeilingVisible = visible;
    for (const node of roofCeilingNodes) {
      node.visible = visible;
    }
    syncVillaCutawayClipState();
  };

  const setStudioFloorView = (view: HouseStudioFloorView) => {
    studioFloorView = sanitizeHouseStudioFloorView(view, activeModelId);
    syncVillaCutawayClipState();
  };

  const disposeRootChildren = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    for (const child of [...root.children]) {
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (!disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose();
            }
          }
        }
      });
      root.remove(child);
    }
    colliders.length = 0;
    floorColliders.length = 0;
    cameraColliders.length = 0;
    roofCeilingNodes.length = 0;
    villaCutawayMaterials.clear();
  };

  const isUnderVillaStructureSubtree = (
    obj: THREE.Object3D,
    sceneRoot: THREE.Object3D,
  ): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== sceneRoot) {
      if (cur.name.startsWith('Villa_') && cur.name !== 'Villa_Roof') {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  };

  const loadApartmentModel = (modelId: ApartmentBuildingModelId) => {
    activeModelId = modelId;
    studioFloorView = sanitizeHouseStudioFloorView(studioFloorView, modelId);
    const mySeq = ++loadSeq;
    const spec = APARTMENT_BUILDING_MODELS[modelId] ?? APARTMENT_BUILDING_MODELS.glass_modern;
    if (modelId === 'glass_modern') {
      root.position.set(
        GLASS_MODERN_HOUSE_MOUNT_OFFSET.x,
        GLASS_MODERN_HOUSE_MOUNT_OFFSET.y,
        GLASS_MODERN_HOUSE_MOUNT_OFFSET.z,
      );
    } else {
      root.position.set(0, 0, 0);
    }

    if (typeof window === 'undefined') return;
    wireGltfDecoders(new GLTFLoader()).load(
      spec.glbPath,
      (gltf) => {
        if (mySeq !== loadSeq || !root.parent) return; // stale load or room torn down
        disposeRootChildren();
        root.add(gltf.scene);

        const backdropNodes: THREE.Object3D[] = [];
        gltf.scene.traverse((obj) => {
          if (
            obj.name === 'Backdrop_GoldenHour_SkyDome' ||
            /SkyDome/i.test(obj.name)
          ) {
            backdropNodes.push(obj);
          }
        });
        for (const bNode of backdropNodes) {
          bNode.parent?.remove(bNode);
        }

        // First pass: raise the Glass Modern apartment architectural shell around y = 0.
        if (modelId === 'glass_modern') {
          gltf.scene.traverse((obj) => {
            if (isHouseShellHeightScaledNodeName(obj.name)) {
              obj.position.y *= HOUSE_SHELL_HEIGHT_SCALE;
              obj.scale.y *= HOUSE_SHELL_HEIGHT_SCALE;
            }
          });
        }
        root.updateWorldMatrix(true, true);

        const parentOffsetY = root.parent ? root.parent.position.y : 0;
        const box = new THREE.Box3();
        const villaCutawayMatClones = new Map<THREE.Material, THREE.Material>();
        const taggedRoofCeilingSet = new Set<THREE.Object3D>();
        const markRoofCeilingNode = (node: THREE.Object3D) => {
          if (!taggedRoofCeilingSet.has(node)) {
            taggedRoofCeilingSet.add(node);
            roofCeilingNodes.push(node);
          }
          node.visible = roofCeilingVisible;
        };

        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            // The shell is decorative: pointer picking in the room works on
            // mathematical planes and the furniture container, never on it.
            mesh.raycast = () => {};
            if (modelId === 'spring_courtyard_villa' && mesh.material) {
              const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              let hasCeilingMat = false;
              for (const mat of rawMats) {
                if (SPRING_VILLA_ALPHA_TEST_FOLIAGE_MATS.has(mat.name)) {
                  mat.alphaTest = 0.42;
                  mat.transparent = false;
                  mat.depthWrite = true;
                  mat.needsUpdate = true;
                } else if (SPRING_VILLA_TRANSPARENT_NO_DEPTHWRITE_MATS.has(mat.name)) {
                  mat.transparent = true;
                  mat.depthWrite = false;
                  mat.needsUpdate = true;
                }
                if (mat.name === 'Ceiling_White_Mat') {
                  hasCeilingMat = true;
                }
              }
              if (hasCeilingMat) {
                markRoofCeilingNode(mesh);
              } else if (
                !obj.name.startsWith('Col_') &&
                isUnderVillaStructureSubtree(mesh, gltf.scene)
              ) {
                const clonedMats = rawMats.map((mat) => {
                  let clone = villaCutawayMatClones.get(mat);
                  if (!clone) {
                    clone = mat.clone();
                    villaCutawayMatClones.set(mat, clone);
                    villaCutawayMaterials.add(clone);
                  }
                  return clone;
                });
                mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
              }
            }
            if (obj.name.startsWith('Col_')) {
              obj.visible = false;
              box.setFromObject(obj);
              if (!box.isEmpty()) {
                const minY = box.min.y - parentOffsetY;
                const maxY = box.max.y - parentOffsetY;
                const entry: HouseSceneColliderAabb = {
                  name: obj.name,
                  x: (box.min.x + box.max.x) / 2,
                  z: (box.min.z + box.max.z) / 2,
                  hw: Math.max(0.01, (box.max.x - box.min.x) / 2),
                  hd: Math.max(0.01, (box.max.z - box.min.z) / 2),
                  minY,
                  maxY,
                };
                colliders.push(entry);
                if (obj.name.startsWith('Col_Floor_')) {
                  floorColliders.push(entry);
                }
                if (isHouseCameraObstructionNodeName(obj.name)) {
                  cameraColliders.push({
                    name: obj.name,
                    minX: box.min.x,
                    maxX: box.max.x,
                    minY,
                    maxY,
                    minZ: box.min.z,
                    maxZ: box.max.z,
                  });
                }
              }
            } else if (isHouseCameraObstructionNodeName(obj.name)) {
              box.setFromObject(obj);
              if (!box.isEmpty()) {
                cameraColliders.push({
                  name: obj.name,
                  minX: box.min.x,
                  maxX: box.max.x,
                  minY: box.min.y - parentOffsetY,
                  maxY: box.max.y - parentOffsetY,
                  minZ: box.min.z,
                  maxZ: box.max.z,
                });
              }
            }
          }
          if (
            obj.name.startsWith('Roof_') ||
            obj.name.startsWith('Ceiling_') ||
            obj.name === 'Villa_Roof'
          ) {
            markRoofCeilingNode(obj);
          }
        });
        syncVillaCutawayClipState();
        onCollidersReady?.(colliders);
      },
      undefined,
      () => {
        // Model failed to load: the room keeps its plinth, dome, furniture
        // and every interaction rule; only the shell visual is missing.
      },
    );
  };

  loadApartmentModel('glass_modern');

  const dispose = () => {
    loadSeq++;
    disposeRootChildren();
  };

  return {
    root,
    colliders,
    floorColliders,
    cameraColliders,
    setRoofCeilingVisible,
    isRoofCeilingVisible: () => roofCeilingVisible,
    setStudioFloorView,
    getStudioFloorView: () => studioFloorView,
    loadApartmentModel,
    getActiveModelId: () => activeModelId,
    dispose,
  };
}

/**
 * Loads `spring_courtyard_villa.glb` offscreen into a sunlit architectural scene
 * and captures a clean 1280x720 front-3/4 exterior view of the 2-story villa,
 * portico, sakura courtyard garden, and water pool for City Kiosk thumbnails.
 */
export async function captureSpringVillaExteriorSnapshot(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl = false,
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const gltf = await wireGltfDecoders(new GLTFLoader()).loadAsync(SPRING_COURTYARD_VILLA_GLB_PATH);
  const SNAP_W = 1280;
  const SNAP_H = 720;

  const snapScene = new THREE.Scene();
  snapScene.background = new THREE.Color('#74d4ff');
  snapScene.fog = new THREE.Fog('#c2e7ff', 95, 240);

  const sunDir = new THREE.Vector3(0.56, 0.68, 0.47).normalize();
  const sunLight = new THREE.DirectionalLight('#fff1cf', 2.45);
  sunLight.position.copy(sunDir).multiplyScalar(80);
  snapScene.add(sunLight);

  const fillLight = new THREE.DirectionalLight('#dbeafe', 0.65);
  fillLight.position.set(-45, 32, -30);
  snapScene.add(fillLight);

  const hemiLight = new THREE.HemisphereLight('#f5f9ff', '#9c8266', 1.25);
  snapScene.add(hemiLight);

  const ambLight = new THREE.AmbientLight('#ffffff', 0.25);
  snapScene.add(ambLight);

  const skyDomesToRemove: THREE.Object3D[] = [];
  gltf.scene.traverse((obj) => {
    if (obj.name === 'Backdrop_GoldenHour_SkyDome' || /SkyDome/i.test(obj.name)) {
      skyDomesToRemove.push(obj);
      return;
    }
    if (obj.name.startsWith('Col_')) {
      obj.visible = false;
      return;
    }
    if (
      obj.name.startsWith('Roof_') ||
      obj.name.startsWith('Ceiling_') ||
      obj.name === 'Villa_Roof'
    ) {
      obj.visible = true;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (SPRING_VILLA_ALPHA_TEST_FOLIAGE_MATS.has(mat.name)) {
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.needsUpdate = true;
        } else if (SPRING_VILLA_TRANSPARENT_NO_DEPTHWRITE_MATS.has(mat.name)) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.needsUpdate = true;
        }
      }
    }
  });
  for (const dome of skyDomesToRemove) {
    dome.parent?.remove(dome);
  }
  snapScene.add(gltf.scene);

  const snapCam = new THREE.PerspectiveCamera(48, SNAP_W / SNAP_H, 0.2, 300);
  snapCam.up.set(0, 1, 0);
  snapCam.position.set(5.6, 4.6, 25.4);
  snapCam.lookAt(-0.8, 4.6, 5.0);
  snapCam.updateProjectionMatrix();
  snapCam.updateMatrixWorld();

  const snapRt = new THREE.WebGLRenderTarget(SNAP_W, SNAP_H, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    samples: isSoftwareGl ? 0 : 4,
  });
  snapRt.texture.colorSpace = THREE.SRGBColorSpace;

  const offCanvas = document.createElement('canvas');
  offCanvas.width = SNAP_W;
  offCanvas.height = SNAP_H;
  const offCtx = offCanvas.getContext('2d');

  const prevRenderTarget = renderer.getRenderTarget();
  const prevExposure = renderer.toneMappingExposure;

  try {
    if (!offCtx) return null;
    renderer.toneMappingExposure = Math.max(prevExposure, 1.04);
    renderer.setRenderTarget(snapRt);
    renderer.clear();
    renderer.render(snapScene, snapCam);

    const pixelBuf = new Uint8Array(SNAP_W * SNAP_H * 4);
    renderer.readRenderTargetPixels(snapRt, 0, 0, SNAP_W, SNAP_H, pixelBuf);
    const imgData = offCtx.createImageData(SNAP_W, SNAP_H);
    const dst = imgData.data;
    const rowBytes = SNAP_W * 4;
    for (let y = 0; y < SNAP_H; y++) {
      const srcRow = (SNAP_H - 1 - y) * rowBytes;
      const dstRow = y * rowBytes;
      for (let x = 0; x < rowBytes; x++) {
        dst[dstRow + x] = pixelBuf[srcRow + x];
      }
    }
    offCtx.putImageData(imgData, 0, 0);
    return offCanvas.toDataURL('image/jpeg', 0.94);
  } finally {
    renderer.toneMappingExposure = prevExposure;
    renderer.setRenderTarget(prevRenderTarget);
    snapRt.dispose();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    gltf.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && !disposedGeos.has(m.geometry)) {
        disposedGeos.add(m.geometry);
        m.geometry.dispose();
      }
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      }
    });
  }
}

