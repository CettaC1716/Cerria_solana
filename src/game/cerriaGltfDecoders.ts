import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Shared GLB decoder wiring for every GLTFLoader outside the main Blitz
 * preload loader (which builds its own manager-bound Draco/KTX2 instances
 * in `cerriaShadersAndAssets.ts`).
 *
 * Satellite builders (shop buildings, house scene, plaza landmarks, salon),
 * the modular apparel loader, and the shop turntable all load through here
 * so Draco-, KTX2- and Meshopt-compressed GLBs decode identically no matter
 * which loader a file happens to travel through. Uncompressed GLBs are
 * unaffected: the decoders only engage when a file actually declares
 * `KHR_draco_mesh_compression`, `KHR_texture_basisu`, or
 * `EXT_meshopt_compression`.
 *
 * The shared KTX2Loader needs one `detectSupport(renderer)` call before it
 * can transcode; `loadAllRealBlitzAssets` registers the app renderer at
 * boot via {@link registerGltfDecoderRenderer} (the shop turntable also
 * registers its own renderer), which always precedes any satellite load.
 */

let sharedDracoLoader: DRACOLoader | null = null;
let sharedKtx2Loader: KTX2Loader | null = null;
let ktx2SupportDetected = false;

export function getSharedGltfDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
  }
  return sharedDracoLoader;
}

export function getSharedGltfKtx2Loader(): KTX2Loader {
  if (!sharedKtx2Loader) {
    sharedKtx2Loader = new KTX2Loader();
    sharedKtx2Loader.setTranscoderPath('/basis/');
  }
  return sharedKtx2Loader;
}

/** One-time KTX2 transcode-target detection against the live app renderer. */
export function registerGltfDecoderRenderer(renderer: THREE.WebGLRenderer): void {
  if (ktx2SupportDetected) return;
  getSharedGltfKtx2Loader().detectSupport(renderer);
  ktx2SupportDetected = true;
}

/** Attaches the shared Draco + KTX2 + Meshopt decoders to a GLTFLoader. */
export function wireGltfDecoders(loader: GLTFLoader): GLTFLoader {
  loader.setDRACOLoader(getSharedGltfDracoLoader());
  loader.setKTX2Loader(getSharedGltfKtx2Loader());
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

/** Creates a GLTFLoader with all shared decoders attached. */
export function createWiredGltfLoader(): GLTFLoader {
  return wireGltfDecoders(new GLTFLoader());
}
