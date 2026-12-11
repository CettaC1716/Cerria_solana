import * as THREE from 'three';

let globalMaxTextureAnisotropy = 16;

const STANDARD_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'lightMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'displacementMap',
  'matcap',
] as const;

const upgradedMaterials = new WeakSet<THREE.Material>();

export function setGlobalMaxTextureAnisotropy(maxAnisotropy: number): void {
  if (Number.isFinite(maxAnisotropy) && maxAnisotropy >= 1) {
    globalMaxTextureAnisotropy = Math.max(1, Math.floor(maxAnisotropy));
  }
}

export function getGlobalMaxTextureAnisotropy(): number {
  return globalMaxTextureAnisotropy;
}

function isEligibleSurfaceTexture(tex: THREE.Texture): boolean {
  if (!tex || !(tex instanceof THREE.Texture)) return false;
  if (tex.userData?.preserveTextureFiltering === true) return false;
  if (
    tex instanceof THREE.DataTexture ||
    tex instanceof THREE.DepthTexture ||
    tex instanceof THREE.CubeTexture ||
    tex instanceof THREE.VideoTexture ||
    tex instanceof THREE.CompressedArrayTexture ||
    tex instanceof THREE.DataArrayTexture ||
    tex instanceof THREE.Data3DTexture ||
    (tex as { isFramebufferTexture?: boolean }).isFramebufferTexture ||
    (tex as { isRenderTargetTexture?: boolean }).isRenderTargetTexture
  ) {
    return false;
  }
  // Preserve explicit nearest-neighbor lookup ramps / pixel LUTs
  if (tex.minFilter === THREE.NearestFilter || tex.magFilter === THREE.NearestFilter) {
    return false;
  }
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (img && typeof img.width === 'number' && typeof img.height === 'number') {
    if (img.width <= 2 || img.height <= 2) {
      return false;
    }
  }
  return true;
}

/**
 * Enables trilinear mipmapping (generateMipmaps = true, LinearMipmapLinearFilter)
 * and maximum hardware anisotropic filtering on regular 2D surface textures to eliminate
 * texture shimmering during camera movement.
 */
export function upgradeTextureFiltering(
  tex: THREE.Texture | null | undefined,
  maxAnisotropy = globalMaxTextureAnisotropy,
): void {
  if (!tex || !isEligibleSurfaceTexture(tex)) return;
  const targetAnisotropy = Math.max(1, Math.floor(maxAnisotropy));
  let changed = false;

  if (!tex.generateMipmaps) {
    tex.generateMipmaps = true;
    changed = true;
  }
  if (tex.minFilter !== THREE.LinearMipmapLinearFilter) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    changed = true;
  }
  if (tex.magFilter !== THREE.LinearFilter) {
    tex.magFilter = THREE.LinearFilter;
    changed = true;
  }
  if (tex.anisotropy !== targetAnisotropy) {
    tex.anisotropy = targetAnisotropy;
    changed = true;
  }
  if (changed) {
    tex.needsUpdate = true;
  }
}

export function applyMaxTextureFilteringToMaterial(
  mat: THREE.Material | null | undefined,
  maxAnisotropy = globalMaxTextureAnisotropy,
  force = false,
): void {
  if (!mat) return;
  if (!force && upgradedMaterials.has(mat)) return;

  const rec = mat as unknown as Record<string, unknown>;
  for (const slot of STANDARD_TEXTURE_SLOTS) {
    const val = rec[slot];
    if (val instanceof THREE.Texture) {
      upgradeTextureFiltering(val, maxAnisotropy);
    }
  }

  if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
    for (const uniform of Object.values(mat.uniforms)) {
      const val = uniform?.value;
      if (val instanceof THREE.Texture) {
        upgradeTextureFiltering(val, maxAnisotropy);
      } else if (Array.isArray(val)) {
        for (const item of val) {
          if (item instanceof THREE.Texture) {
            upgradeTextureFiltering(item, maxAnisotropy);
          }
        }
      }
    }
  }

  upgradedMaterials.add(mat);
}

export function applyMaxTextureFilteringToObject(
  root: THREE.Object3D | null | undefined,
  maxAnisotropy = globalMaxTextureAnisotropy,
  force = false,
): void {
  if (!root) return;
  root.traverse((obj) => {
    const matProp = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!matProp) return;
    if (Array.isArray(matProp)) {
      for (const m of matProp) {
        applyMaxTextureFilteringToMaterial(m, maxAnisotropy, force);
      }
    } else {
      applyMaxTextureFilteringToMaterial(matProp, maxAnisotropy, force);
    }
  });
}
