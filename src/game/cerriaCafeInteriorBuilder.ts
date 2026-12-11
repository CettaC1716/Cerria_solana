import * as THREE from 'three';
import {
  CAFE_APPLIANCE_TARGETS,
  CAFE_GLOBAL_SCALE_SPEC,
  CAFE_INTERIOR_BOUNDS,
  CAFE_INTERIOR_SEAT_SPOTS,
  CAFE_ORIGIN_Y,
  type CafeStationInteractionKind,
} from './cerriaCafeRules';
import { bakeStaticGroupMeshes, createBlitzStrokeMesh } from './cerriaShadersAndAssets';
import { computeInstancedBoundingVolumes } from './cerriaHubRenderOptimizer';
import {
  type CafeAssetStyler,
  buildBentwoodRattanChair,
  buildCompleteEspressoBarAssembly,
  buildHangingMacrameFern,
  buildJoinedShiftBoardCounterWing,
  buildLShapedGlasshouseArchitecture,
  buildPottedMonsteraOnStand,
  buildRoundOakBistroTable,
  buildStandaloneArcadeCabinet,
  buildStandardBankCashAtm,
  buildTuftedLeatherBanquette,
  buildWisteriaCluster,
  createCarraraMarbleTexture,
  createChalkboardMenuTexture,
  createFlutedOakTexture,
  createFrostedConservatoryGlassMaterial,
  createHerringboneParquetTexture,
  createRattanCaneTexture,
  createSandstoneFlagstoneTexture,
  createWarmOakWoodTexture,
  makeRoundedBoxGeo,
} from './cerriaLShapedCafeAssets';

import {
  CAFE_INTERIOR_COLLIDERS,
  type CafeInteriorObbCollider,
  type CompactInteractiveChevronMarker,
  type CompactSeatCoinResourceCache,
  type CompactSeatIndicatorPair,
  buildCompactInteractiveChevronMarker,
  buildCompactSeatIndicatorPair,
  buildGlowingDoorFloorArrowPad,
} from './cerriaIndoorMarkers';

export {
  CAFE_INTERIOR_COLLIDERS,
  type CafeInteriorObbCollider,
  type CompactInteractiveChevronMarker,
  type CompactSeatCoinResourceCache,
  type CompactSeatIndicatorPair,
  buildCompactInteractiveChevronMarker,
  buildCompactSeatIndicatorPair,
  buildGlowingDoorFloorArrowPad,
};

export interface CafeInteriorSceneHandle {
  root: THREE.Group;
  floorSpotIndicators: Array<{
    coinRoot: THREE.Group;
    blueCoin: THREE.Object3D;
    greenCoin: THREE.Object3D;
  }>;
  baristaReadyGlow: THREE.Mesh;
  customerBubbleGroup: THREE.Group;
  customerBubbleQuad: THREE.Mesh;
  interactiveMarkers: {
    atm: CompactInteractiveChevronMarker;
    workShiftBoard: CompactInteractiveChevronMarker;
    orderPosRegister: CompactInteractiveChevronMarker;
    drinkEspressoMachine: CompactInteractiveChevronMarker;
    pastryDisplayCase: CompactInteractiveChevronMarker;
    arcadeSlot: CompactInteractiveChevronMarker;
  };
  updateVisuals: (
    timeSec: number,
    isWorking: boolean,
    activeOrderCategory?: 'drink' | 'pastry' | null,
    activeStationKind?: CafeStationInteractionKind | null,
  ) => void;
  setCustomerOrderSign: (visible: boolean, label: string, accentHex: string) => void;
  dispose: () => void;
}

const CAFE_BLACK_COLOR = new THREE.Color(0x000000);
const CAFE_WHITE_COLOR = new THREE.Color(0xffffff);

function createBakedVertexColorGeometry(
  srcGeo: THREE.BufferGeometry,
  tintColor: THREE.Color,
): THREE.BufferGeometry {
  const cloned = srcGeo.clone();
  const pos = cloned.getAttribute('position');
  if (!pos || pos.count === 0) return cloned;
  const existing = cloned.getAttribute('color');
  const colArr = new Float32Array(pos.count * 3);
  const tr = tintColor.r;
  const tg = tintColor.g;
  const tb = tintColor.b;
  if (existing && existing.itemSize >= 3) {
    for (let i = 0; i < pos.count; i++) {
      const idx = i * 3;
      colArr[idx] = existing.getX(i) * tr;
      colArr[idx + 1] = existing.getY(i) * tg;
      colArr[idx + 2] = existing.getZ(i) * tb;
    }
  } else {
    for (let i = 0; i < pos.count; i++) {
      const idx = i * 3;
      colArr[idx] = tr;
      colArr[idx + 1] = tg;
      colArr[idx + 2] = tb;
    }
  }
  cloned.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return cloned;
}

/**
 * Consolidates opaque PBR materials inside a cafe static group before geometry baking:
 * bakes per-mesh albedo tint into vertex colors (`vertexColors: true`) and quantizes
 * roughness/metalness tiers so differently colored props share one draw call per PBR tier.
 */
export function consolidateCafeStaticGroupMaterials(
  group: THREE.Object3D,
  options?: { disableCastShadow?: boolean; foldLightClearcoat?: boolean },
): void {
  const consolidatedMatCache = new Map<string, THREE.Material>();
  const bakedGeoCache = new Map<string, THREE.BufferGeometry>();
  const disableCastShadow = options?.disableCastShadow ?? true;
  const foldLightClearcoat = options?.foldLightClearcoat ?? true;

  group.traverse((obj) => {
    if (
      !(obj instanceof THREE.Mesh) ||
      obj instanceof THREE.InstancedMesh ||
      obj.userData?.isModelStroke ||
      obj.userData?.isBlurShell ||
      !obj.geometry ||
      Array.isArray(obj.material)
    ) {
      return;
    }
    if (disableCastShadow) {
      obj.castShadow = false;
    }
    const m = obj.material;
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent) {
      return;
    }

    const hasEmissive = Boolean(
      m.emissive && !m.emissive.equals(CAFE_BLACK_COLOR) && (m.emissiveIntensity ?? 1) > 0.001,
    );
    // Merge solid untextured self-illuminated strips/LEDs/bulbs into a single unlit vertex-colored batch
    if (!m.map && !m.bumpMap && hasEmissive) {
      const ei = Math.max(0.1, m.emissiveIntensity ?? 1);
      const baseCol = m.color ?? CAFE_WHITE_COLOR;
      const neonColor = new THREE.Color(
        Math.min(1.35, baseCol.r * 0.45 + m.emissive.r * ei),
        Math.min(1.35, baseCol.g * 0.45 + m.emissive.g * ei),
        Math.min(1.35, baseCol.b * 0.45 + m.emissive.b * ei),
      );
      const geoKey = `${obj.geometry.uuid}_neon_${neonColor.getHexString()}`;
      let neonGeo = bakedGeoCache.get(geoKey);
      if (!neonGeo) {
        neonGeo = createBakedVertexColorGeometry(obj.geometry, neonColor);
        bakedGeoCache.set(geoKey, neonGeo);
      }
      obj.geometry = neonGeo;
      const neonKey = `B|neon|${String(m.side)}`;
      let sharedNeonMat = consolidatedMatCache.get(neonKey);
      if (!sharedNeonMat) {
        sharedNeonMat = new THREE.MeshBasicMaterial({
          color: '#ffffff',
          vertexColors: true,
          side: m.side,
          fog: false,
        });
        consolidatedMatCache.set(neonKey, sharedNeonMat);
      }
      obj.material = sharedNeonMat;
      return;
    }

    const rRaw = Math.min(1, Math.max(0.05, m.roughness ?? 0.58));
    const qRough = rRaw <= 0.35 ? 0.25 : rRaw <= 0.72 ? 0.55 : 0.85;
    const mRaw = Math.min(1, Math.max(0, m.metalness ?? 0.05));
    const qMetal = mRaw < 0.18 ? 0 : mRaw < 0.6 ? 0.45 : 0.8;
    const rawClearcoat = m instanceof THREE.MeshPhysicalMaterial ? (m.clearcoat ?? 0) : 0;
    const rawSheen = m instanceof THREE.MeshPhysicalMaterial ? (m.sheen ?? 0) : 0;
    const qClearcoat = foldLightClearcoat
      ? rawClearcoat >= 0.45
        ? 0.6
        : 0
      : Math.round(rawClearcoat * 4) / 4;
    const qSheen = rawSheen >= 0.3 ? 0.5 : 0;
    const usePhysical = qMetal >= 0.45 || qClearcoat > 0 || qSheen > 0;
    const emissiveHex = hasEmissive ? m.emissive.getHexString() : '000000';
    const qEmissiveInt = hasEmissive
      ? (Math.round((m.emissiveIntensity ?? 1) * 5) / 5).toFixed(2)
      : '0.00';
    const bumpUuid = m.bumpMap?.uuid ?? '';
    const bumpScaleStr = m.bumpMap ? (m.bumpScale ?? 0.008).toFixed(2) : '0.00';
    const sheenColHex =
      usePhysical && qSheen > 0 && m instanceof THREE.MeshPhysicalMaterial
        ? m.sheenColor?.getHexString?.() ?? 'fff7eb'
        : 'none';

    const tint = m.color ?? CAFE_WHITE_COLOR;
    const tintHex = tint.getHexString();
    const srcGeo = obj.geometry;
    const geoKey = `${srcGeo.uuid}_${tintHex}`;
    let coloredGeo = bakedGeoCache.get(geoKey);
    if (!coloredGeo) {
      coloredGeo = createBakedVertexColorGeometry(srcGeo, tint);
      bakedGeoCache.set(geoKey, coloredGeo);
    }
    obj.geometry = coloredGeo;

    const windRole = (m.userData?.botanicalWindRole as 'leaf' | 'stem' | undefined) ?? '';
    const bucketKey = [
      usePhysical ? 'P' : 'S',
      m.map?.uuid ?? '',
      bumpUuid,
      bumpScaleStr,
      qRough.toFixed(2),
      qMetal.toFixed(2),
      qClearcoat.toFixed(2),
      qSheen.toFixed(2),
      sheenColHex,
      m.flatShading ? '1' : '0',
      String(m.side),
      emissiveHex,
      qEmissiveInt,
      windRole,
    ].join('|');

    let sharedMat = consolidatedMatCache.get(bucketKey);
    if (!sharedMat) {
      const commonParams: THREE.MeshPhysicalMaterialParameters = {
        color: '#ffffff',
        vertexColors: true,
        map: m.map ?? null,
        bumpMap: m.bumpMap ?? null,
        bumpScale: m.bumpMap ? Number(bumpScaleStr) : 0,
        roughness: qRough,
        metalness: qMetal,
        flatShading: m.flatShading ?? false,
        side: m.side,
        emissive: hasEmissive ? new THREE.Color(`#${emissiveHex}`) : new THREE.Color(0x000000),
        emissiveIntensity: hasEmissive ? Number(qEmissiveInt) : 0,
        fog: false,
      };
      if (usePhysical) {
        commonParams.clearcoat = qClearcoat;
        commonParams.clearcoatRoughness = qClearcoat > 0 ? 0.22 : 0.24;
        commonParams.envMapIntensity = 0.85;
        if (qSheen > 0) {
          commonParams.sheen = qSheen;
          commonParams.sheenRoughness = 0.48;
          commonParams.sheenColor = new THREE.Color(`#${sheenColHex}`);
        }
        sharedMat = new THREE.MeshPhysicalMaterial(commonParams);
      } else {
        sharedMat = new THREE.MeshStandardMaterial(commonParams);
      }
      if (windRole) {
        sharedMat.userData.botanicalWindRole = windRole;
      }
      consolidatedMatCache.set(bucketKey, sharedMat);
    }
    obj.material = sharedMat;
  });
}

function makeHanaToonMesh(
  geo: THREE.BufferGeometry,
  colorHex: string,
  roughness = 0.56,
  metalness = 0.08,
  strokeW = 0.005,
  extraMatProps?: Partial<THREE.MeshPhysicalMaterialParameters>,
): THREE.Mesh {
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness,
    metalness,
    clearcoat: 0.22,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.78,
    fog: false,
    ...extraMatProps,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  if (strokeW > 0) {
    const stroke = createBlitzStrokeMesh(geo, strokeW, '#12121e');
    if (stroke) {
      stroke.raycast = () => {};
      mesh.add(stroke);
    }
  }
  return mesh;
}

export function createInteriorCafeStyler(withCrispInkOutlines = true): CafeAssetStyler {
  const clearGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#dce8f0',
    transparent: true,
    opacity: 0.23,
    roughness: 0.07,
    metalness: 0.04,
    clearcoat: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });

  const frostedGlassMat = createFrostedConservatoryGlassMaterial();
  const matCache = new Map<string, THREE.Material>();

  return {
    clearGlassMat,
    frostedGlassMat,
    preserveTextures: true,
    styleOpaque: (mesh, geo, colorHex, strokeW = 0.005, opts) => {
      const usePhysical =
        (opts?.clearcoat ?? 0) > 0 || (opts?.sheen ?? 0) > 0 || (opts?.metalness ?? 0) > 0.14;
      const effectiveColor = opts?.tex && !opts?.tintTex ? '#ffffff' : colorHex;
      const cacheKey = [
        usePhysical ? 'P' : 'S',
        effectiveColor.toLowerCase(),
        opts?.tex?.uuid ?? '',
        opts?.bumpMap?.uuid ?? '',
        (opts?.bumpScale ?? 0.008).toFixed(3),
        (opts?.roughness ?? 0.58).toFixed(2),
        (opts?.metalness ?? 0.05).toFixed(2),
        (opts?.clearcoat ?? 0.30).toFixed(2),
        (opts?.clearcoatRoughness ?? 0.24).toFixed(2),
        (opts?.sheen ?? 0).toFixed(2),
        opts?.flatShading ? '1' : '0',
        opts?.doubleSided ? '1' : '0',
        (opts?.emissiveHex ?? '').toLowerCase(),
        (opts?.emissiveIntensity ?? 0).toFixed(2),
        opts?.botanicalWindRole ?? '',
      ].join('|');

      let sharedMat = matCache.get(cacheKey);
      if (!sharedMat) {
        const matParams: THREE.MeshPhysicalMaterialParameters = {
          color: effectiveColor,
          map: opts?.tex ?? null,
          bumpMap: opts?.bumpMap ?? null,
          bumpScale: opts?.bumpScale ?? 0.008,
          roughness: opts?.roughness ?? 0.58,
          metalness: opts?.metalness ?? 0.05,
          flatShading: opts?.flatShading ?? false,
          side: opts?.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
          emissive: opts?.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
          emissiveIntensity: opts?.emissiveIntensity ?? 0,
          fog: false,
        };
        if (usePhysical) {
          matParams.clearcoat = opts?.clearcoat ?? 0.30;
          matParams.clearcoatRoughness = opts?.clearcoatRoughness ?? 0.24;
          matParams.envMapIntensity = 0.85;
          if (opts?.sheen) {
            matParams.sheen = opts.sheen;
            matParams.sheenRoughness = opts.sheenRoughness ?? 0.48;
            matParams.sheenColor = new THREE.Color('#fff7eb');
          }
          sharedMat = new THREE.MeshPhysicalMaterial(matParams);
        } else {
          sharedMat = new THREE.MeshStandardMaterial(matParams);
        }
        if (opts?.botanicalWindRole) {
          sharedMat.userData.botanicalWindRole = opts.botanicalWindRole;
        }
        matCache.set(cacheKey, sharedMat);
      }

      mesh.material = sharedMat;
      mesh.castShadow = opts?.castShadow ?? false;
      mesh.receiveShadow = opts?.receiveShadow ?? true;
      mesh.raycast = () => {};
      if (withCrispInkOutlines && strokeW > 0 && !opts?.doubleSided && !opts?.botanicalWindRole) {
        const stroke = createBlitzStrokeMesh(geo, Math.min(strokeW, 0.008), '#12121e');
        if (stroke) {
          stroke.raycast = () => {};
          mesh.add(stroke);
        }
      }
      return mesh;
    },
  };
}

function createMistyConservatorySkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#c8d7e0');
    grad.addColorStop(0.30, '#dce7ec');
    grad.addColorStop(0.48, '#e8f0f2');
    grad.addColorStop(0.64, '#ecf2f3');
    grad.addColorStop(1.0, '#d8e3e6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftCafeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    g.addColorStop(0.0, 'rgba(26, 14, 6, 0.56)');
    g.addColorStop(0.38, 'rgba(30, 17, 7, 0.36)');
    g.addColorStop(0.70, 'rgba(34, 19, 8, 0.14)');
    g.addColorStop(1.0, 'rgba(34, 19, 8, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCeilingTrackSpotlight(
  styler: CafeAssetStyler,
  tiltX: number,
  tiltZ: number,
): THREE.Group {
  const grp = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.024, 10);
  const base = styler.styleOpaque(new THREE.Mesh(baseGeo), baseGeo, '#1b1e23', 0, {
    roughness: 0.45,
    metalness: 0.45,
  });
  grp.add(base);

  const stemGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.068, 8);
  const stem = styler.styleOpaque(new THREE.Mesh(stemGeo), stemGeo, '#1b1e23', 0, {
    roughness: 0.45,
    metalness: 0.45,
  });
  stem.position.y = -0.04;
  grp.add(stem);

  const headPivot = new THREE.Group();
  headPivot.position.y = -0.075;
  headPivot.rotation.set(tiltX, 0, tiltZ);

  const bodyGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.125, 12);
  const body = styler.styleOpaque(new THREE.Mesh(bodyGeo), bodyGeo, '#1e2126', 0, {
    roughness: 0.42,
    metalness: 0.48,
  });
  body.position.y = -0.04;
  headPivot.add(body);

  const lensGeo = new THREE.CircleGeometry(0.038, 12);
  lensGeo.rotateX(Math.PI / 2);
  const lens = styler.styleOpaque(new THREE.Mesh(lensGeo), lensGeo, '#ffd98a', 0, {
    emissiveHex: '#ffbe4f',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  lens.position.y = -0.104;
  headPivot.add(lens);

  grp.add(headPivot);
  return grp;
}

function buildYellowDomePendantLamp(
  styler: CafeAssetStyler,
  cordLen: number,
): THREE.Group {
  const grp = new THREE.Group();

  const canopyGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.025, 10);
  const canopy = styler.styleOpaque(new THREE.Mesh(canopyGeo), canopyGeo, '#1e2126', 0, {
    roughness: 0.45,
    metalness: 0.45,
  });
  canopy.position.y = cordLen;
  grp.add(canopy);

  const cordGeo = new THREE.CylinderGeometry(0.006, 0.006, cordLen, 6);
  const cord = styler.styleOpaque(new THREE.Mesh(cordGeo), cordGeo, '#1c1f24', 0, {
    roughness: 0.65,
    metalness: 0.2,
  });
  cord.position.y = cordLen * 0.5;
  grp.add(cord);

  const domeGeo = new THREE.SphereGeometry(0.165, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const dome = styler.styleOpaque(new THREE.Mesh(domeGeo), domeGeo, '#ffc636', 0.003, {
    roughness: 0.34,
    metalness: 0.05,
    emissiveHex: '#ffad1c',
    emissiveIntensity: 0.68,
    doubleSided: true,
  });
  dome.position.y = -0.06;
  grp.add(dome);

  const bulbGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const bulb = styler.styleOpaque(new THREE.Mesh(bulbGeo), bulbGeo, '#fff6cf', 0, {
    emissiveHex: '#ffd978',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  bulb.position.y = -0.055;
  grp.add(bulb);

  return grp;
}

function createFeatheredMistVeilTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    // Soft horizontal + vertical feathered mist band (zero hard border edges)
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, 'rgba(236, 246, 252, 0.0)');
    vGrad.addColorStop(0.24, 'rgba(236, 246, 252, 0.55)');
    vGrad.addColorStop(0.62, 'rgba(238, 247, 252, 0.85)');
    vGrad.addColorStop(0.88, 'rgba(236, 246, 252, 0.45)');
    vGrad.addColorStop(1.0, 'rgba(236, 246, 252, 0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 256);

    // Multiply soft horizontal edge feathering so mist panels blend seamlessly
    ctx.globalCompositeOperation = 'destination-in';
    const hGrad = ctx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    hGrad.addColorStop(0.16, 'rgba(255, 255, 255, 0.92)');
    hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    hGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.92)');
    hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Applies distance-graded conservatory mist + contrast softening exclusively to
 * outdoor background meshes in `cafe_interior` while leaving every indoor object at 0% mist.
 */
function applyExteriorBackdropSoftMist(backdropGroup: THREE.Object3D): void {
  const patchedMaterials = new Map<THREE.Material, THREE.Material>();

  backdropGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.skipExteriorMistShader) return;
    const srcMat = obj.material;
    if (Array.isArray(srcMat) || !(srcMat instanceof THREE.MeshStandardMaterial) || srcMat.transparent) return;

    let mistMat = patchedMaterials.get(srcMat);
    if (!mistMat) {
      const cloned = srcMat.clone();
      cloned.fog = false;
      cloned.customProgramCacheKey = () => 'cafe-exterior-soft-mist-v2';
      cloned.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vExtMistWorldPos;`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vExtMistWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`,
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vExtMistWorldPos;`,
          )
          .replace(
            '#include <opaque_fragment>',
            `{
  vec3 cafeLoc = vExtMistWorldPos - vec3( 0.0, ${CAFE_ORIGIN_Y.toFixed(1)}, 0.0 );
  vec2 dMain = max( abs( cafeLoc.xz - vec2( 0.0, -0.95 ) ) - vec2( 6.05, 4.30 ), 0.0 );
  float distMain = length( dMain );
  vec2 dWing = max( abs( cafeLoc.xz - vec2( 3.75, 5.55 ) ) - vec2( 2.30, 2.20 ), 0.0 );
  float distWing = length( dWing );
  float distOutside = min( distMain, distWing );
  float mistNear = smoothstep( 0.05, 0.90, distOutside );
  float mistFar = smoothstep( 1.20, 13.0, distOutside );
  float heightSoft = 1.0 - smoothstep( 0.20, 3.8, cafeLoc.y ) * 0.16;
  float mistAmt = clamp( ( 0.24 * mistNear + 0.34 * mistFar ) * heightSoft, 0.0, 0.58 );
  float lum = dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) );
  vec3 softDesat = mix( outgoingLight, vec3( lum ), mistAmt * 0.36 );
  vec3 dreamyMistTint = vec3( 0.84, 0.895, 0.905 );
  outgoingLight = mix( softDesat, dreamyMistTint, mistAmt );
}
#include <opaque_fragment>`,
          );
      };
      patchedMaterials.set(srcMat, cloned);
      mistMat = cloned;
    }
    obj.material = mistMat;
  });
}

function createSoftFocusBlurShellMaterial(inflateMeters: number, opacity: number): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.FrontSide,
    fog: false,
  });
  const cacheKey = `cafe-soft-blur-shell-${inflateMeters.toFixed(3)}`;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vec3 blurSafeN = length( normal ) > 0.001 ? normalize( normal ) : vec3( 0.0 );
transformed += blurSafeN * ${inflateMeters.toFixed(4)};`,
    );
  };
  return mat;
}

/**
 * Adds soft normal-inflated translucent halo shells around outdoor 3D props
 * so their silhouettes appear optically out-of-focus (`efek kabut/blur lembut`)
 * when viewed from inside the tack-sharp conservatory room.
 */
function addSoftFocusBlurShells(targetRoot: THREE.Object3D, shellConfigs: ReadonlyArray<[number, number]>): void {
  const sourceMeshes: THREE.Mesh[] = [];
  targetRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isBlurShell && obj.geometry.attributes.normal) {
      sourceMeshes.push(obj);
    }
  });

  const matCache = new Map<string, THREE.MeshBasicMaterial>();
  const haloGeoCache = new Map<string, THREE.BufferGeometry>();
  const mistBlendColor = new THREE.Color('#eaf5fb');
  const fallbackColor = new THREE.Color('#dbeaf2');

  for (const src of sourceMeshes) {
    const baseCol =
      src.material instanceof THREE.MeshStandardMaterial || src.material instanceof THREE.MeshBasicMaterial
        ? src.material.color
        : fallbackColor;
    const haloColor = baseCol.clone().lerp(mistBlendColor, 0.44);
    const geoKey = `${src.geometry.uuid}_${haloColor.getHexString()}`;
    let haloGeo = haloGeoCache.get(geoKey);
    if (!haloGeo) {
      haloGeo = createBakedVertexColorGeometry(src.geometry, haloColor);
      haloGeoCache.set(geoKey, haloGeo);
    }

    for (const [inflate, opacity] of shellConfigs) {
      const key = `${inflate.toFixed(3)}_${opacity.toFixed(2)}`;
      let haloMat = matCache.get(key);
      if (!haloMat) {
        haloMat = createSoftFocusBlurShellMaterial(inflate, opacity);
        matCache.set(key, haloMat);
      }
      const shell = new THREE.Mesh(haloGeo, haloMat);
      shell.userData.isBlurShell = true;
      shell.userData.skipExteriorMistShader = true;
      shell.renderOrder = 1;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.raycast = () => {};
      src.add(shell);
    }
  }
}



export function buildBotanicalGlasshouseCafeInterior(): CafeInteriorSceneHandle {
  const root = new THREE.Group();
  root.name = 'BotanicalGlasshouseCafeInterior3D';
  root.position.set(0, CAFE_ORIGIN_Y, 0);
  root.visible = false;

  const styler = createInteriorCafeStyler(true);
  // Dedicated outline-free styler for outdoor background props so they look softly defocused rather than comic-outlined
  const outdoorBackdropStyler = createInteriorCafeStyler(false);
  const herringboneTex = createHerringboneParquetTexture(0.90, 0.90);
  const flutedTex = createFlutedOakTexture(1.5, 1);
  const marbleTex = createCarraraMarbleTexture();
  const rattanTex = createRattanCaneTexture();
  const menuTex = createChalkboardMenuTexture();
  const oakTex = createWarmOakWoodTexture(1, 1);
  const plazaTileTex = createSandstoneFlagstoneTexture(1.6, 1.6);

  // 1. Soft Misty Outdoor Backdrop Group (100% isolated from sharp indoor meshes!)
  const outdoorBackdropGroup = new THREE.Group();
  outdoorBackdropGroup.name = 'CafeOutdoorSoftMistBackdrop';
  root.add(outdoorBackdropGroup);

  const skyDomeTex = createMistyConservatorySkyTexture();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(62, 24, 16),
    new THREE.MeshBasicMaterial({
      map: skyDomeTex,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  skyDome.userData.skipExteriorMistShader = true;
  skyDome.raycast = () => {};
  outdoorBackdropGroup.add(skyDome);

  const gardenLawn = new THREE.Mesh(
    new THREE.PlaneGeometry(88, 88),
    new THREE.MeshStandardMaterial({ color: '#70a83b', roughness: 0.9, metalness: 0, fog: false }),
  );
  gardenLawn.rotation.x = -Math.PI / 2;
  gardenLawn.position.y = -0.22;
  gardenLawn.raycast = () => {};
  outdoorBackdropGroup.add(gardenLawn);

  // Warm Central Plaza Cream Limestone Deck surrounding the Glasshouse (softly misted outside windows)
  const plazaTerrace = new THREE.Mesh(
    makeRoundedBoxGeo(26.0, 0.14, 28.0, 0.03, 2),
    new THREE.MeshStandardMaterial({
      color: '#ede3ce',
      map: plazaTileTex,
      roughness: 0.82,
      metalness: 0.02,
      fog: false,
    }),
  );
  plazaTerrace.position.set(0, -0.12, 2.2);
  plazaTerrace.receiveShadow = true;
  plazaTerrace.raycast = () => {};
  outdoorBackdropGroup.add(plazaTerrace);

  // Plaza Perimeter Balustrade Fence + Timber Top Rail outside Conservatory Windows (outline-free + softly blurred)
  const fenceGroup = new THREE.Group();
  for (const [bx, bz, bw, bd] of [
    [0, -8.4, 22.0, 0.18],
    [-10.8, 2.2, 0.18, 21.2],
    [10.8, 2.2, 0.18, 21.2],
    [0, 12.8, 22.0, 0.18],
  ] as [number, number, number, number][]) {
    const rail = makeHanaToonMesh(makeRoundedBoxGeo(bw, 0.10, bd, 0.02, 2), '#c88d52', 0.65, 0.04, 0);
    rail.castShadow = false;
    rail.position.set(bx, 0.88, bz);
    fenceGroup.add(rail);
    const glassBalustrade = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.06, bw - 0.04), 0.72, Math.max(0.06, bd - 0.04)),
      outdoorBackdropStyler.frostedGlassMat ?? outdoorBackdropStyler.clearGlassMat,
    );
    glassBalustrade.userData.skipExteriorMistShader = true;
    glassBalustrade.position.set(bx, 0.45, bz);
    glassBalustrade.raycast = () => {};
    fenceGroup.add(glassBalustrade);
  }
  addSoftFocusBlurShells(fenceGroup, [
    [0.032, 0.28],
    [0.068, 0.16],
  ]);
  outdoorBackdropGroup.add(fenceGroup);

  // Outdoor Parasol Bistro Table visible across the Right (-X) Courtyard Patio (outline-free + optical blur shells)
  const outdoorParasolGrp = new THREE.Group();
  outdoorParasolGrp.position.set(-3.1, -0.02, 5.85);
  const pTbl = buildRoundOakBistroTable(outdoorBackdropStyler, 0.98, false);
  outdoorParasolGrp.add(pTbl);
  const pole = makeHanaToonMesh(new THREE.CylinderGeometry(0.038, 0.038, 2.48, 10), '#2b3036', 0.55, 0.25, 0);
  pole.castShadow = false;
  pole.position.y = 1.24;
  outdoorParasolGrp.add(pole);
  const canopy = makeHanaToonMesh(new THREE.ConeGeometry(1.74, 0.52, 8), '#f5efe2', 0.82, 0.02, 0);
  canopy.castShadow = false;
  canopy.position.y = 2.50;
  outdoorParasolGrp.add(canopy);
  addSoftFocusBlurShells(outdoorParasolGrp, [
    [0.030, 0.30],
    [0.064, 0.20],
    [0.105, 0.11],
  ]);
  outdoorBackdropGroup.add(outdoorParasolGrp);

  const exteriorPlantsGroup = new THREE.Group();
  const exteriorGardenPlants: Array<[number, number, number, 'monstera' | 'fiddle']> = [
    // Flanking outside Courtyard Entrance Doors (visible right through glass & open doorway!)
    [-1.25, 3.98, 0.96, 'monstera'],
    [1.10, 3.98, 0.94, 'fiddle'],
    [-5.35, 5.65, 1.00, 'fiddle'],
    // Surrounding conservatory greenery outside windows
    [-7.55, -4.3, 1.06, 'monstera'],
    [-7.55, 1.1, 1.10, 'fiddle'],
    [7.55, 5.6, 1.06, 'monstera'],
    [7.55, -4.3, 1.06, 'fiddle'],
    [7.55, 1.1, 1.10, 'monstera'],
    [-3.9, -6.7, 1.08, 'fiddle'],
    [3.9, -6.7, 1.08, 'monstera'],
  ];
  for (const [hx, hz, hs, variant] of exteriorGardenPlants) {
    const bush = buildPottedMonsteraOnStand(outdoorBackdropStyler, hs, variant);
    bush.position.set(hx, -0.02, hz);
    exteriorPlantsGroup.add(bush);
  }
  addSoftFocusBlurShells(exteriorPlantsGroup, [
    [0.028, 0.28],
    [0.062, 0.16],
  ]);
  outdoorBackdropGroup.add(exteriorPlantsGroup);

  // Feathered Atmospheric Mist Veils outside the conservatory perimeter & across the Right (-X) Courtyard patio
  const mistVeilTex = createFeatheredMistVeilTexture();
  const mistVeilPlacements: Array<{ x: number; y: number; z: number; w: number; h: number; ry: number; opacity: number }> = [
    // Courtyard patio mist layers (softly veiling outdoor patio & parasol even through the open exit doorway!)
    { x: -2.4, y: 1.65, z: 4.85, w: 8.4, h: 3.8, ry: 0, opacity: 0.12 },
    { x: -2.4, y: 1.85, z: 7.45, w: 10.6, h: 4.3, ry: 0, opacity: 0.16 },
    // North behind barista back windows
    { x: 0.0, y: 1.85, z: -6.35, w: 16.5, h: 4.3, ry: 0, opacity: 0.14 },
    // West (-X) outside side windows
    { x: -7.15, y: 1.85, z: 0.8, w: 15.5, h: 4.3, ry: Math.PI / 2, opacity: 0.14 },
    // East (+X) outside Main Hall + Left L-Wing windows
    { x: 7.15, y: 1.85, z: 1.4, w: 16.5, h: 4.3, ry: -Math.PI / 2, opacity: 0.14 },
    // South beyond Left (+X) L-Wing gable end
    { x: 3.75, y: 1.85, z: 8.75, w: 8.6, h: 4.3, ry: Math.PI, opacity: 0.14 },
  ];
  const sharedMistVeilMat = new THREE.MeshBasicMaterial({
    map: mistVeilTex,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  for (const mv of mistVeilPlacements) {
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(mv.w, mv.h), sharedMistVeilMat);
    veil.position.set(mv.x, mv.y, mv.z);
    veil.rotation.y = mv.ry;
    veil.renderOrder = 1;
    veil.userData.skipExteriorMistShader = true;
    veil.raycast = () => {};
    outdoorBackdropGroup.add(veil);
  }

  // Misty Overcast Conservatory Skylight + Warm Amber Interior Accent Lighting (Reference-Matched)
  // Cool sky top bounce (#dceaf4) vs deep espresso-oak under-table bounce (#462c1a) keeps shadows rich & grounded
  const cafeHemi = new THREE.HemisphereLight('#dceaf4', '#462c1a', 0.64);
  cafeHemi.position.set(0, 9, 0);
  root.add(cafeHemi);

  // Soft overcast skylight streaming steeply through the glass roof with real soft furniture & avatar shadows
  const cafeSun = new THREE.DirectionalLight('#eef5fa', 0.98);
  cafeSun.position.set(4.2, 13.5, 5.2);
  cafeSun.target.position.set(0.5, 0, 0.8);
  cafeSun.castShadow = true;
  cafeSun.shadow.mapSize.set(2048, 2048);
  cafeSun.shadow.camera.near = 2.0;
  cafeSun.shadow.camera.far = 26.0;
  cafeSun.shadow.camera.left = -8.5;
  cafeSun.shadow.camera.right = 8.5;
  cafeSun.shadow.camera.top = 9.5;
  cafeSun.shadow.camera.bottom = -8.5;
  cafeSun.shadow.bias = -0.00035;
  cafeSun.shadow.normalBias = 0.028;
  cafeSun.shadow.radius = 3.2;
  cafeSun.shadow.intensity = 0.56;
  root.add(cafeSun);
  root.add(cafeSun.target);

  // Gentle cool overcast rim light from the rear/west glass windows so chairs & greenery have soft daylight separation
  const cafeWindowFill = new THREE.DirectionalLight('#d4e4f0', 0.24);
  cafeWindowFill.position.set(-6.5, 7.5, -4.5);
  cafeWindowFill.target.position.set(0, 0.6, 0.5);
  cafeWindowFill.castShadow = false;
  root.add(cafeWindowFill);
  root.add(cafeWindowFill.target);

  // 5 Localized Warm Amber-Gold Interior Point Light Pools (pendants & ceiling track spots)
  // Steeper decay keeps warm golden glow focused on tables, chairs & walkways while preserving dark under-table depth
  const counterWarmPt = new THREE.PointLight('#ffca72', 1.72, 7.4, 1.8);
  counterWarmPt.position.set(-0.45, 2.08, -2.05);
  counterWarmPt.castShadow = false;
  root.add(counterWarmPt);

  const westBistroWarmPt = new THREE.PointLight('#ffc362', 1.48, 6.4, 1.85);
  westBistroWarmPt.position.set(-4.45, 2.20, 0.40);
  westBistroWarmPt.castShadow = false;
  root.add(westBistroWarmPt);

  const eastBistroWarmPt = new THREE.PointLight('#ffc362', 1.48, 6.4, 1.85);
  eastBistroWarmPt.position.set(4.35, 2.20, 0.05);
  eastBistroWarmPt.castShadow = false;
  root.add(eastBistroWarmPt);

  const centerTrackWarmPt = new THREE.PointLight('#ffd284', 1.08, 5.8, 1.9);
  centerTrackWarmPt.position.set(0.0, 2.52, 0.85);
  centerTrackWarmPt.castShadow = false;
  root.add(centerTrackWarmPt);

  const wingWarmPt = new THREE.PointLight('#ffc25e', 1.52, 6.6, 1.85);
  wingWarmPt.position.set(3.95, 2.20, 5.55);
  wingWarmPt.castShadow = false;
  root.add(wingWarmPt);

  // 2. 1:1 EXTERIOR-PROPORTIONAL L-SHAPED GLASSHOUSE ARCHITECTURE SHELL (scaled to 1.822m indoor avatar = 0.55x plaza)
  //    Main Hall: x in [-6.05 .. +6.05] (12.10m), z in [-5.25 .. +3.35] (8.60m), eaves 2.78m / ridge 4.15m
  //    Left (+X) Wing: x in [+1.45 .. +6.05] (4.60m), z in [+3.35 .. +7.75] (4.40m)
  const staticIndoorGroup = new THREE.Group();
  staticIndoorGroup.name = 'CafeStaticIndoorBakedGroup';
  root.add(staticIndoorGroup);

  const archShellGroup = new THREE.Group();
  archShellGroup.name = 'CafeArchitectureShellGroup';
  staticIndoorGroup.add(archShellGroup);

  const interiorPropsGroup = new THREE.Group();
  interiorPropsGroup.name = 'CafeInteriorShadowCastingPropsGroup';
  staticIndoorGroup.add(interiorPropsGroup);

  buildLShapedGlasshouseArchitecture(archShellGroup, styler, {
    xWest: CAFE_INTERIOR_BOUNDS.minX,
    xWingEast: CAFE_INTERIOR_BOUNDS.wingMinX,
    xEast: CAFE_INTERIOR_BOUNDS.maxX,
    zBack: CAFE_INTERIOR_BOUNDS.minZ,
    zRecessed: CAFE_INTERIOR_BOUNDS.courtyardMinZ,
    zWingTip: CAFE_INTERIOR_BOUNDS.maxZ,
    wingDir: 1,
    wingSide: 1,
    doorX: CAFE_INTERIOR_BOUNDS.exitDoorX,
    doorHalfW: 0.88,
    eavesY: 2.78,
    ridgeY: 4.15,
    kneeH: 0.56,
    baysBack: 6,
    baysEast: 4,
    baysWest: 6,
    baysWingTip: 3,
    baysWingInner: 2,
    baysCourtyardLeft: 3,
    baysCourtyardRight: 1,
    floorY: -0.04,
    openDoorsOutward: true,
    includeCourtyardNotchPatio: true,
    courtyardPatioParent: outdoorBackdropGroup,
    parquetTex: herringboneTex,
  });

  // Consolidate backdrop PBR materials, apply soft mist shader, then bake ~720 backdrop meshes into ~15 draw calls
  consolidateCafeStaticGroupMaterials(outdoorBackdropGroup, {
    disableCastShadow: true,
    foldLightClearcoat: true,
  });
  applyExteriorBackdropSoftMist(outdoorBackdropGroup);
  bakeStaticGroupMeshes(outdoorBackdropGroup, { minShadowCasterSpan: 999 });

  // Dark walnut barista deck spanning under both the bartender bar and the joined Work Shift Board cabinet
  const baristaDeck = makeHanaToonMesh(
    makeRoundedBoxGeo(7.16, 0.032, 2.72, 0.015, 2),
    '#9a6838',
    0.46,
    0.04,
    0.004,
    { map: oakTex, clearcoat: 0.28 },
  );
  baristaDeck.castShadow = false;
  baristaDeck.position.set(0.55, 0.022, -3.83);
  archShellGroup.add(baristaDeck);

  // 3. 1:1 Rounded Espresso Bar, Pastry Counter, Grinders, Brass Lamps & Hanging Menu (0.96x human posture scale, front counter center z = -2.05 / back face -2.47)
  const espressoBarGroup = buildCompleteEspressoBarAssembly(
    styler,
    flutedTex,
    marbleTex,
    menuTex,
    CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale,
  );
  espressoBarGroup.position.set(-0.45, 0.036, -3.72);
  interiorPropsGroup.add(espressoBarGroup);

  // 4. SEAMLESS JOINED WOODEN BASE CABINET + 1:1 WALL-MOUNTED WORK SHIFT BOARD
  //    Connected flush to the right side of the bartender back credenza (`x = +2.046`) and flush to the rear glasshouse wall (`z = -5.18`) with zero side or rear gap!
  const shiftBoardWing = buildJoinedShiftBoardCounterWing(
    styler,
    marbleTex,
    CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale,
  );
  shiftBoardWing.position.set(
    -0.45 + 2.60 * CAFE_GLOBAL_SCALE_SPEC.interiorEspressoBarScale,
    0.036,
    -4.70,
  );
  interiorPropsGroup.add(shiftBoardWing);

  const baristaReadyGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.62, 24),
    new THREE.MeshBasicMaterial({
      color: '#b8ff3c',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  baristaReadyGlow.rotation.x = -Math.PI / 2;
  baristaReadyGlow.position.set(
    CAFE_INTERIOR_BOUNDS.baristaCounterStandX,
    0.058,
    CAFE_INTERIOR_BOUNDS.baristaCounterStandZ,
  );
  baristaReadyGlow.visible = false;
  baristaReadyGlow.raycast = () => {};
  root.add(baristaReadyGlow);

  // 5. STANDARD BANK CASH ATM TERMINAL (flush against the rear wall with zero gap behind it)
  const atmStand = buildStandardBankCashAtm(styler, CAFE_GLOBAL_SCALE_SPEC.interiorAtmScale);
  atmStand.position.set(-4.25, 0.02, -4.95);
  atmStand.rotation.y = 0;
  interiorPropsGroup.add(atmStand);

  // 5b. 1:1 STANDALONE ARCADE CABINET MACHINE ("NEO-STRIKE SLOTS" - seated cleanly in front of East conservatory plinth)
  const arcadeCabinet = buildStandaloneArcadeCabinet(styler, CAFE_GLOBAL_SCALE_SPEC.interiorAtmScale);
  arcadeCabinet.position.set(5.57, 0.02, 2.85);
  arcadeCabinet.rotation.y = -Math.PI / 2;
  interiorPropsGroup.add(arcadeCabinet);

  // 6. Round Oak Bistro Tables (0.96x = 0.77m waist height), Bentwood Rattan Armchairs (0.96x = 0.475m knee seat / 0.90m back) & Tufted Leather Banquettes (0.98x)
  const bistroLocations: Array<{
    tableX: number;
    tableZ: number;
    chairX: number;
    chairZ: number;
    chairYaw: number;
    windowChairX?: number;
    windowChairYaw?: number;
  }> = [
    { tableX: 4.53, tableZ: -1.05, chairX: 3.61, chairZ: -1.05, chairYaw: Math.PI / 2 },
    { tableX: 4.53, tableZ: 1.15, chairX: 3.61, chairZ: 1.15, chairYaw: Math.PI / 2 },
    {
      tableX: -4.65,
      tableZ: -0.65,
      chairX: -3.72,
      chairZ: -0.65,
      chairYaw: -Math.PI / 2,
      windowChairX: -5.56,
      windowChairYaw: Math.PI / 2,
    },
    {
      tableX: -4.65,
      tableZ: 1.45,
      chairX: -3.72,
      chairZ: 1.45,
      chairYaw: -Math.PI / 2,
      windowChairX: -5.56,
      windowChairYaw: Math.PI / 2,
    },
    // Projecting Left (+X) Wing L-Section Bistro Table & Armchair!
    { tableX: 4.53, tableZ: 5.55, chairX: 3.61, chairZ: 5.55, chairYaw: Math.PI / 2 },
  ];
  for (const b of bistroLocations) {
    const tbl = buildRoundOakBistroTable(styler, CAFE_GLOBAL_SCALE_SPEC.interiorTableScale, true);
    tbl.position.set(b.tableX, 0.02, b.tableZ);
    interiorPropsGroup.add(tbl);

    const chair = buildBentwoodRattanChair(styler, rattanTex, CAFE_GLOBAL_SCALE_SPEC.interiorChairScale);
    chair.position.set(b.chairX, 0.02, b.chairZ);
    chair.rotation.y = b.chairYaw;
    interiorPropsGroup.add(chair);

    if (b.windowChairX !== undefined && b.windowChairYaw !== undefined) {
      const wChair = buildBentwoodRattanChair(styler, rattanTex, CAFE_GLOBAL_SCALE_SPEC.interiorChairScale);
      wChair.position.set(b.windowChairX, 0.02, b.chairZ);
      wChair.rotation.y = b.windowChairYaw;
      interiorPropsGroup.add(wChair);
    }
  }

  // Tufted Caramel Leather Banquette along Main Hall +X Conservatory Wall
  const eastBanquette = buildTuftedLeatherBanquette(styler, 2.32, CAFE_GLOBAL_SCALE_SPEC.interiorBanquetteScale);
  eastBanquette.position.set(5.47, 0.02, 0.05);
  eastBanquette.rotation.y = -Math.PI / 2;
  interiorPropsGroup.add(eastBanquette);

  // Tufted Caramel Leather Banquette inside Projecting Left (+X) Wing (`x = 5.47, z = 5.55`)
  const leftWingBanquette = buildTuftedLeatherBanquette(styler, 2.12, CAFE_GLOBAL_SCALE_SPEC.interiorBanquetteScale);
  leftWingBanquette.position.set(5.47, 0.02, 5.55);
  leftWingBanquette.rotation.y = -Math.PI / 2;
  interiorPropsGroup.add(leftWingBanquette);

  // 7. Potted Monstera Stands (1.02x-1.08x natural human-height plants), Hanging Macrame Ferns & Cascading Wisteria
  const cornerPlants: Array<{ x: number; z: number; scale: number; variant: 'monstera' | 'fiddle' }> = [
    { x: -5.32, z: -4.60, scale: CAFE_GLOBAL_SCALE_SPEC.interiorPlantScale, variant: 'monstera' },
    { x: 5.32, z: -4.60, scale: 1.06, variant: 'fiddle' },
    { x: -5.32, z: 2.68, scale: 1.02, variant: 'fiddle' },
    // Far corners of the Projecting Left (+X) Wing
    { x: 5.32, z: 7.12, scale: CAFE_GLOBAL_SCALE_SPEC.interiorPlantScale, variant: 'monstera' },
    { x: 2.12, z: 7.12, scale: 1.02, variant: 'fiddle' },
  ];
  for (const pp of cornerPlants) {
    const pot = buildPottedMonsteraOnStand(styler, pp.scale, pp.variant);
    pot.position.set(pp.x, 0.02, pp.z);
    interiorPropsGroup.add(pot);
  }

  // Compute exact curved barrel-vault ceiling height so hanging ferns, wisteria, track spots & pendant canopies mount flush to the iron ribs/purlins
  const getCafeVaultRoofY = (px: number, pz: number): number => {
    const eavesWorldY = -0.04 + 2.78;
    const archRise = 4.15 - 2.78;
    const mainRidgeZ = (CAFE_INTERIOR_BOUNDS.minZ + CAFE_INTERIOR_BOUNDS.courtyardMinZ) * 0.5;
    const mainHalfD = (CAFE_INTERIOR_BOUNDS.courtyardMinZ - CAFE_INTERIOR_BOUNDS.minZ) * 0.5;
    const wingRidgeX = (CAFE_INTERIOR_BOUNDS.wingMinX + CAFE_INTERIOR_BOUNDS.maxX) * 0.5;
    const wingHalfW = (CAFE_INTERIOR_BOUNDS.maxX - CAFE_INTERIOR_BOUNDS.wingMinX) * 0.5;
    if (pz > CAFE_INTERIOR_BOUNDS.courtyardMinZ - 0.15 && px > CAFE_INTERIOR_BOUNDS.wingMinX + 0.15) {
      const uW = Math.min(0.98, Math.abs(px - wingRidgeX) / wingHalfW);
      return eavesWorldY + archRise * Math.sqrt(Math.max(0, 1 - uW * uW));
    }
    const uM = Math.min(0.98, Math.abs(pz - mainRidgeZ) / mainHalfD);
    return eavesWorldY + archRise * Math.sqrt(Math.max(0, 1 - uM * uM));
  };

  // Hanging ferns clamped directly onto exact iron vault arch rib × horizontal purlin intersections
  const fernScale = 0.86;
  for (const [fx, fy, fz] of [
    [-3.55, 2.66, -3.315], // Main Hall west rib × north purlin
    [-3.55, 2.66, 1.415],  // Main Hall west rib × south purlin
    [1.45, 2.66, -3.315],  // Main Hall junction rib × north purlin
    [1.45, 2.66, 1.415],   // Main Hall junction rib × south purlin
    [5.015, 2.66, 5.55],   // Left (+X) Wing rib × east purlin
    [2.485, 2.66, 5.55],   // Left (+X) Wing rib × west purlin
  ] as [number, number, number][]) {
    const roofY = getCafeVaultRoofY(fx, fz) - 0.02;
    const dropLen = Math.max(0.48, (roofY - fy) / fernScale);
    const fern = buildHangingMacrameFern(styler, dropLen, fernScale);
    fern.position.set(fx, fy, fz);
    archShellGroup.add(fern);
  }

  // Cascading purple wisteria anchored directly to iron ridge & purlin beams (well separated from every hanging fern)
  for (const [wx, wz, drop] of [
    [-3.55, -0.95, 0.56],  // Main Hall ridge × west rib
    [-1.05, -0.95, 0.62],  // Main Hall ridge × center rib
    [1.45, -0.95, 0.60],   // Main Hall ridge × junction rib
    [-1.05, 1.415, 0.56],  // Main Hall south purlin × center rib
    [4.85, -3.315, 0.54],  // Main Hall east north purlin
    [4.85, 1.415, 0.54],   // Main Hall east south purlin
    [3.75, 4.35, 0.60],    // Left (+X) Wing ridge north
    [3.75, 6.75, 0.60],    // Left (+X) Wing ridge south
  ] as [number, number, number][]) {
    const wisteria = buildWisteriaCluster(styler, drop, 0.90);
    wisteria.position.set(wx, getCafeVaultRoofY(wx, wz) - 0.04, wz);
    archShellGroup.add(wisteria);
  }

  // 7B. Signature Reference Lighting Fixtures: Ceiling Track Spotlights & Warm Yellow Dome Pendants

  const trackSpotPlacements: Array<[number, number, number, number]> = [
    [-3.85, -0.65, 0.16, -0.22],
    [-3.85, 1.45, -0.14, -0.22],
    [3.85, -1.05, 0.16, 0.22],
    [3.85, 1.15, -0.14, 0.22],
    [-1.45, 0.65, 0.12, -0.14],
    [1.45, 0.65, 0.12, 0.14],
    [3.75, 4.75, 0.16, 0.08],
    [3.75, 6.35, -0.16, 0.08],
  ];
  for (const [sx, sz, tx, tz] of trackSpotPlacements) {
    const spotFixture = buildCeilingTrackSpotlight(styler, tx, tz);
    spotFixture.position.set(sx, getCafeVaultRoofY(sx, sz) - 0.04, sz);
    archShellGroup.add(spotFixture);
  }

  const yellowPendantPlacements: Array<[number, number, number]> = [
    [-4.65, 2.26, 0.40],
    [4.53, 2.26, 0.05],
    [4.53, 2.26, 5.55],
    [-4.95, 2.28, -4.15],
    [4.95, 2.28, -4.15],
  ];
  for (const [px, py, pz] of yellowPendantPlacements) {
    const roofY = getCafeVaultRoofY(px, pz) - 0.03;
    const cordLen = Math.max(0.35, roofY - py);
    const pendant = buildYellowDomePendantLamp(styler, cordLen);
    pendant.position.set(px, py, pz);
    archShellGroup.add(pendant);
  }

  // Enable soft directional shadows strictly on indoor furniture/props (glasshouse shell & glass panes stay castShadow=false)
  archShellGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
    }
  });
  interiorPropsGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData?.isModelStroke) {
      const m = obj.material;
      const isTransparent = !Array.isArray(m) && Boolean(m?.transparent);
      obj.castShadow = !isTransparent;
      obj.receiveShadow = true;
    }
  });

  // Consolidate PBR materials via vertex colors + quantized tiers (preserving clearcoat sheen & furniture shadow casters)
  consolidateCafeStaticGroupMaterials(staticIndoorGroup, {
    disableCastShadow: false,
    foldLightClearcoat: false,
  });
  const cafeBotanicalPhaseUniform = { value: 0 };
  bakeStaticGroupMeshes(staticIndoorGroup, { minShadowCasterSpan: 0.16 });
  for (const child of staticIndoorGroup.children) {
    if (child instanceof THREE.Mesh) {
      if (child.material === styler.frostedGlassMat) {
        child.renderOrder = 2;
      }
      // Enhance the baked interior herringbone parquet floor with reference-matched satin sky-sheen reflection
      if (
        child.material instanceof THREE.MeshStandardMaterial &&
        child.material.map === herringboneTex
      ) {
        const floorPhys = new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          vertexColors: Boolean(child.geometry.getAttribute('color')),
          map: herringboneTex,
          roughness: 0.34,
          metalness: 0.02,
          clearcoat: 0.48,
          clearcoatRoughness: 0.24,
          envMapIntensity: 0.95,
          fog: false,
        });
        floorPhys.customProgramCacheKey = () => 'cafe-interior-satin-skylight-floor-v2';
        floorPhys.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
varying vec3 vCafeFloorWorldPos;`,
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
vCafeFloorWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
varying vec3 vCafeFloorWorldPos;`,
            )
            .replace(
              '#include <opaque_fragment>',
              `{
  vec3 floorV = normalize( cameraPosition - vCafeFloorWorldPos );
  float fresnelSky = pow( 1.0 - clamp( floorV.y, 0.0, 1.0 ), 2.8 );
  // Cool overcast glass-roof skylight sheen across varnished floorboards at grazing angles
  vec3 skySheen = vec3( 0.62, 0.72, 0.78 ) * ( 0.02 + 0.16 * fresnelSky );
  vec3 locF = vCafeFloorWorldPos - vec3( 0.0, ${CAFE_ORIGIN_Y.toFixed(1)}, 0.0 );
  // Subtle warm amber floor glow directly under the pendant & track spotlight seating zones
  float pBar = exp( -dot( locF.xz - vec2( -0.45, -1.65 ), locF.xz - vec2( -0.45, -1.65 ) ) * 0.26 );
  float pWest = exp( -dot( locF.xz - vec2( -4.45, 0.40 ), locF.xz - vec2( -4.45, 0.40 ) ) * 0.28 );
  float pEast = exp( -dot( locF.xz - vec2( 4.35, 0.05 ), locF.xz - vec2( 4.35, 0.05 ) ) * 0.28 );
  float pWing = exp( -dot( locF.xz - vec2( 3.95, 5.55 ), locF.xz - vec2( 3.95, 5.55 ) ) * 0.26 );
  float warmPool = clamp( pBar + pWest + pEast + pWing, 0.0, 1.15 );
  // Gentle edge grounding near dark conservatory knee walls
  float wallEdge = smoothstep( 4.6, 6.05, abs( locF.x ) ) * 0.14;
  outgoingLight = outgoingLight * ( 1.0 - wallEdge ) + skySheen + vec3( 0.13, 0.072, 0.015 ) * warmPool * ( 0.38 + 0.62 * fresnelSky );
}
#include <opaque_fragment>`,
            );
        };
        child.material = floorPhys;
        child.receiveShadow = true;
      }
      const role = child.material?.userData?.botanicalWindRole as 'leaf' | 'stem' | undefined;
      if (role && child.material instanceof THREE.MeshStandardMaterial) {
        const isLeafFlag = role === 'leaf' ? '1.0' : '0.0';
        const windMat = child.material;
        windMat.customProgramCacheKey = () => `cafe-indoor-botanical-wind-${role}-v1`;
        windMat.onBeforeCompile = (shader) => {
          shader.uniforms.uCafeBotanicalPhase = cafeBotanicalPhaseUniform;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
uniform float uCafeBotanicalPhase;`,
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
{
  vec3 wPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
  float arcFactor = smoothstep( 0.03, 1.0, uv.y );
  float edgeFlutter = abs( uv.x - 0.5 ) * 2.0 * smoothstep( 0.30, 0.96, uv.y ) * ${isLeafFlag};
  float seedPhase = wPos.x * 1.45 + wPos.z * 1.25 + uv.y * 2.15;
  float phase = uCafeBotanicalPhase + seedPhase;
  float sway = sin( phase ) * 0.032 * arcFactor;
  float crossSway = cos( phase * 0.76 + seedPhase * 0.45 ) * 0.014 * arcFactor;
  float flutter = sin( phase * 2.25 + uv.x * 6.2 ) * 0.011 * edgeFlutter;
  transformed.x += 0.78 * sway - 0.62 * crossSway;
  transformed.z += 0.62 * sway + 0.78 * crossSway;
  transformed.y += sin( phase * 0.85 ) * 0.012 * arcFactor + flutter;
}`,
            );
        };
      }
    }
  }

  // 7C. 1-Draw-Call Grounded Soft Contact Shadow Layer under Tables, Chairs, Banquettes, Bar & Plants
  const contactShadowTex = createSoftCafeContactShadowTexture();
  const contactShadowSpecs: Array<[number, number, number, number]> = [
    // Round bistro tables & their rattan armchairs
    ...bistroLocations.flatMap((b): Array<[number, number, number, number]> => [
      [b.tableX, b.tableZ, 1.62, 1.62],
      [b.chairX, b.chairZ, 0.88, 0.88],
      ...(b.windowChairX !== undefined
        ? ([[b.windowChairX, b.chairZ, 0.88, 0.88]] as Array<[number, number, number, number]>)
        : []),
    ]),
    // Tufted leather banquettes
    [5.44, 0.05, 1.18, 2.75],
    [5.44, 5.55, 1.18, 2.50],
    // Espresso bar counter front, ATM & arcade cabinet
    [-0.45, -2.05, 4.95, 1.45],
    [-4.25, -4.85, 1.25, 1.15],
    [5.52, 2.85, 1.15, 1.25],
    // Corner potted monstera & fiddle stands
    ...cornerPlants.map((pp): [number, number, number, number] => [pp.x, pp.z, 1.05, 1.05]),
  ];
  const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    fog: false,
  });
  const contactShadowInst = new THREE.InstancedMesh(
    contactShadowGeo,
    contactShadowMat,
    contactShadowSpecs.length,
  );
  contactShadowInst.name = 'CafeInteriorContactShadows';
  contactShadowInst.raycast = () => {};
  const csMatTmp = new THREE.Matrix4();
  const csPosTmp = new THREE.Vector3();
  const csQuatTmp = new THREE.Quaternion();
  const csScaleTmp = new THREE.Vector3();
  for (let i = 0; i < contactShadowSpecs.length; i++) {
    const [cx, cz, sx, sz] = contactShadowSpecs[i];
    csPosTmp.set(cx, 0.024, cz);
    csScaleTmp.set(sx, 1, sz);
    csMatTmp.compose(csPosTmp, csQuatTmp, csScaleTmp);
    contactShadowInst.setMatrixAt(i, csMatTmp);
  }
  contactShadowInst.instanceMatrix.needsUpdate = true;
  computeInstancedBoundingVolumes(contactShadowInst, { padding: 0.5, frustumCulled: true });
  root.add(contactShadowInst);

  // 7D. 1-Draw-Call Warm Golden Conservatory Fairy String Lights along Perimeter Glass Eaves
  const fairyBulbPositions: Array<[number, number, number]> = [];
  const addFairySwag = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    yTop: number,
    sag: number,
    bulbs: number,
  ) => {
    for (let i = 1; i < bulbs; i++) {
      const t = i / bulbs;
      const arc = 4 * t * (1 - t);
      fairyBulbPositions.push([
        x0 + (x1 - x0) * t,
        yTop - sag * arc,
        z0 + (z1 - z0) * t,
      ]);
    }
  };
  // East (+X) Main Hall & Left Wing glass perimeter swags
  addFairySwag(5.90, -4.85, 5.90, -0.75, 2.68, 0.24, 9);
  addFairySwag(5.90, -0.75, 5.90, 3.35, 2.68, 0.24, 9);
  addFairySwag(5.90, 3.35, 5.90, 7.55, 2.68, 0.24, 9);
  // West (-X) Main Hall glass perimeter swags
  addFairySwag(-5.90, -4.85, -5.90, -0.75, 2.68, 0.24, 9);
  addFairySwag(-5.90, -0.75, -5.90, 3.20, 2.68, 0.24, 9);
  // Left Wing courtyard-facing & south gable swags
  addFairySwag(1.60, 3.55, 1.60, 7.55, 2.68, 0.22, 8);
  addFairySwag(1.65, 7.58, 5.88, 7.58, 2.68, 0.24, 9);
  // Courtyard front glass transom swags flanking entrance doors
  addFairySwag(-5.85, 3.22, -1.10, 3.22, 2.68, 0.20, 9);

  const fairyBulbGeo = new THREE.SphereGeometry(0.024, 7, 6);
  const fairyBulbMat = new THREE.MeshBasicMaterial({
    color: '#ffe08a',
    transparent: true,
    opacity: 0.94,
    fog: false,
  });
  const fairyBulbInst = new THREE.InstancedMesh(
    fairyBulbGeo,
    fairyBulbMat,
    fairyBulbPositions.length,
  );
  fairyBulbInst.name = 'CafeInteriorFairyStringLights';
  fairyBulbInst.raycast = () => {};
  const fbCol = new THREE.Color();
  for (let i = 0; i < fairyBulbPositions.length; i++) {
    const [fx, fy, fz] = fairyBulbPositions[i];
    csPosTmp.set(fx, fy, fz);
    csScaleTmp.setScalar(1.0);
    csMatTmp.compose(csPosTmp, csQuatTmp, csScaleTmp);
    fairyBulbInst.setMatrixAt(i, csMatTmp);
    fbCol.setHex(i % 3 === 0 ? 0xffe8a6 : i % 3 === 1 ? 0xffcf6e : 0xffdf8c);
    fairyBulbInst.setColorAt(i, fbCol);
  }
  fairyBulbInst.instanceMatrix.needsUpdate = true;
  if (fairyBulbInst.instanceColor) fairyBulbInst.instanceColor.needsUpdate = true;
  computeInstancedBoundingVolumes(fairyBulbInst, { padding: 0.3, frustumCulled: true });
  root.add(fairyBulbInst);

  // 8. Glowing Exit Floor Arrow Pad at South Courtyard Entrance Door & Work-Shift Boundary Pad
  const exitPad = buildGlowingDoorFloorArrowPad();
  exitPad.group.position.set(CAFE_INTERIOR_BOUNDS.exitDoorX, 0.03, CAFE_INTERIOR_BOUNDS.exitDoorZ);
  root.add(exitPad.group);

  const workShiftExitPad = buildGlowingDoorFloorArrowPad();
  workShiftExitPad.group.position.set(
    CAFE_INTERIOR_BOUNDS.workShiftExitPadX,
    0.045,
    CAFE_INTERIOR_BOUNDS.workShiftExitPadZ,
  );
  workShiftExitPad.group.scale.setScalar(0.68);
  workShiftExitPad.group.visible = false;
  root.add(workShiftExitPad.group);

  // 8B. Compact Ring-less Floating 3D Triangles above Interactive Trigger Appliances
  const interactiveMarkers = {
    atm: buildCompactInteractiveChevronMarker(0.095, 0.19, '#38bdf8'),
    workShiftBoard: buildCompactInteractiveChevronMarker(0.095, 0.19, '#38bdf8'),
    orderPosRegister: buildCompactInteractiveChevronMarker(0.090, 0.18, '#38bdf8'),
    drinkEspressoMachine: buildCompactInteractiveChevronMarker(0.090, 0.18, '#38bdf8'),
    pastryDisplayCase: buildCompactInteractiveChevronMarker(0.090, 0.18, '#38bdf8'),
    arcadeSlot: buildCompactInteractiveChevronMarker(0.095, 0.19, '#22d3ee'),
  };
  interactiveMarkers.atm.group.position.set(
    CAFE_APPLIANCE_TARGETS.atmMachine.x,
    CAFE_APPLIANCE_TARGETS.atmMachine.markerY,
    CAFE_APPLIANCE_TARGETS.atmMachine.z,
  );
  interactiveMarkers.workShiftBoard.group.position.set(
    CAFE_APPLIANCE_TARGETS.workShiftBoard.x,
    CAFE_APPLIANCE_TARGETS.workShiftBoard.markerY,
    CAFE_APPLIANCE_TARGETS.workShiftBoard.z,
  );
  interactiveMarkers.orderPosRegister.group.position.set(
    CAFE_APPLIANCE_TARGETS.orderPosRegister.x,
    CAFE_APPLIANCE_TARGETS.orderPosRegister.markerY,
    CAFE_APPLIANCE_TARGETS.orderPosRegister.z,
  );
  interactiveMarkers.drinkEspressoMachine.group.position.set(
    CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.x,
    CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.markerY,
    CAFE_APPLIANCE_TARGETS.drinkEspressoMachine.z,
  );
  interactiveMarkers.drinkEspressoMachine.group.visible = false;
  interactiveMarkers.pastryDisplayCase.group.position.set(
    CAFE_APPLIANCE_TARGETS.pastryDisplayCase.x,
    CAFE_APPLIANCE_TARGETS.pastryDisplayCase.markerY,
    CAFE_APPLIANCE_TARGETS.pastryDisplayCase.z,
  );
  interactiveMarkers.pastryDisplayCase.group.visible = false;
  interactiveMarkers.arcadeSlot.group.position.set(
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.x,
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.markerY,
    CAFE_APPLIANCE_TARGETS.arcadeSlotMachine.z,
  );

  root.add(
    interactiveMarkers.atm.group,
    interactiveMarkers.workShiftBoard.group,
    interactiveMarkers.orderPosRegister.group,
    interactiveMarkers.drinkEspressoMachine.group,
    interactiveMarkers.pastryDisplayCase.group,
    interactiveMarkers.arcadeSlot.group,
  );

  // 9. GPU-Instanced Compact Floating Seat Discs for Main Hall + Left Wing Bistro Chairs (all seats -> 2 draw calls!)
  const cafeSeatCount = CAFE_INTERIOR_SEAT_SPOTS.length;
  const cafeOuterCoinGeo = new THREE.CylinderGeometry(1, 1, 1, 24);
  cafeOuterCoinGeo.rotateX(Math.PI / 2);
  const cafeOuterCoinMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    fog: false,
  });
  const cafeOuterCoinInst = new THREE.InstancedMesh(cafeOuterCoinGeo, cafeOuterCoinMat, Math.max(1, cafeSeatCount));
  cafeOuterCoinInst.count = cafeSeatCount;
  cafeOuterCoinInst.name = 'CafeSeatOuterCoinInstanced';
  cafeOuterCoinInst.raycast = () => {};
  root.add(cafeOuterCoinInst);

  const cafeInnerCoinGeo = new THREE.CylinderGeometry(0.68, 0.68, 1, 20);
  cafeInnerCoinGeo.rotateX(Math.PI / 2);
  const cafeInnerCoinMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    fog: false,
  });
  const cafeInnerCoinInst = new THREE.InstancedMesh(cafeInnerCoinGeo, cafeInnerCoinMat, Math.max(1, cafeSeatCount));
  cafeInnerCoinInst.count = cafeSeatCount;
  cafeInnerCoinInst.name = 'CafeSeatInnerCoinInstanced';
  cafeInnerCoinInst.raycast = () => {};
  root.add(cafeInnerCoinInst);

  const floorSpotIndicators = CAFE_INTERIOR_SEAT_SPOTS.map((spot) => {
    const coinRoot = new THREE.Group();
    coinRoot.position.set(spot.x, spot.indicatorHeightY, spot.z);
    const blueCoin = new THREE.Group();
    const greenCoin = new THREE.Group();
    greenCoin.visible = false;
    coinRoot.add(blueCoin, greenCoin);
    return { coinRoot, blueCoin, greenCoin };
  });

  const coinPosTmp = new THREE.Vector3();
  const coinQuatTmp = new THREE.Quaternion();
  const coinScaleTmp = new THREE.Vector3();
  const coinMatTmp = new THREE.Matrix4();
  const coinYAxis = new THREE.Vector3(0, 1, 0);
  const cafeBlueOuterCol = new THREE.Color('#38bdf8');
  const cafeBlueInnerCol = new THREE.Color('#7dd3fc');
  const cafeGreenOuterCol = new THREE.Color('#b8ff3c');
  const cafeGreenInnerCol = new THREE.Color('#d9f99d');

  const syncCafeSeatCoinInstances = (timeSec: number) => {
    for (let idx = 0; idx < cafeSeatCount; idx++) {
      const spot = CAFE_INTERIOR_SEAT_SPOTS[idx];
      const entry = floorSpotIndicators[idx];
      if (!entry.coinRoot.visible) {
        coinPosTmp.set(spot.x, spot.indicatorHeightY, spot.z);
        coinQuatTmp.identity();
        coinScaleTmp.set(0, 0, 0);
        coinMatTmp.compose(coinPosTmp, coinQuatTmp, coinScaleTmp);
        cafeOuterCoinInst.setMatrixAt(idx, coinMatTmp);
        cafeInnerCoinInst.setMatrixAt(idx, coinMatTmp);
        cafeOuterCoinInst.setColorAt(idx, cafeBlueOuterCol);
        cafeInnerCoinInst.setColorAt(idx, cafeBlueInnerCol);
        continue;
      }
      const isGreen = entry.greenCoin.visible;
      const baseY = spot.indicatorHeightY ?? 0.73;
      const posY = baseY + Math.sin(timeSec * 3.4 + idx * 0.9) * 0.024;
      const rotY = timeSec * 2.1 + idx * 0.6;
      entry.coinRoot.position.y = posY;
      entry.coinRoot.rotation.y = rotY;

      const r = isGreen
        ? CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorGreenRadiusM
        : CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorBlueRadiusM;
      const thick = isGreen ? 0.020 : 0.018;
      const innerThick = thick + 0.003;

      coinPosTmp.set(spot.x, posY, spot.z);
      coinQuatTmp.setFromAxisAngle(coinYAxis, rotY);

      coinScaleTmp.set(r, r, thick);
      coinMatTmp.compose(coinPosTmp, coinQuatTmp, coinScaleTmp);
      cafeOuterCoinInst.setMatrixAt(idx, coinMatTmp);
      cafeOuterCoinInst.setColorAt(idx, isGreen ? cafeGreenOuterCol : cafeBlueOuterCol);

      coinScaleTmp.set(r, r, innerThick);
      coinMatTmp.compose(coinPosTmp, coinQuatTmp, coinScaleTmp);
      cafeInnerCoinInst.setMatrixAt(idx, coinMatTmp);
      cafeInnerCoinInst.setColorAt(idx, isGreen ? cafeGreenInnerCol : cafeBlueInnerCol);
    }
    cafeOuterCoinInst.instanceMatrix.needsUpdate = true;
    cafeInnerCoinInst.instanceMatrix.needsUpdate = true;
    if (cafeOuterCoinInst.instanceColor) cafeOuterCoinInst.instanceColor.needsUpdate = true;
    if (cafeInnerCoinInst.instanceColor) cafeInnerCoinInst.instanceColor.needsUpdate = true;
  };
  syncCafeSeatCoinInstances(0);
  computeInstancedBoundingVolumes(cafeOuterCoinInst, { padding: 0.25, frustumCulled: true });
  computeInstancedBoundingVolumes(cafeInnerCoinInst, { padding: 0.25, frustumCulled: true });

  // 10. AI Customer Order Sign Quad Overhead (camera-aligned constant-screen-size billboard)
  const customerBubbleCanvas = document.createElement('canvas');
  customerBubbleCanvas.width = 320;
  customerBubbleCanvas.height = 128;
  const customerBubbleTex = new THREE.CanvasTexture(customerBubbleCanvas);
  customerBubbleTex.colorSpace = THREE.SRGBColorSpace;
  customerBubbleTex.generateMipmaps = false;
  customerBubbleTex.minFilter = THREE.LinearFilter;
  customerBubbleTex.magFilter = THREE.LinearFilter;
  const customerBubbleMat = new THREE.MeshBasicMaterial({
    map: customerBubbleTex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  const customerBubbleQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), customerBubbleMat);
  customerBubbleQuad.scale.set(0.85, 0.34, 1);
  customerBubbleQuad.position.set(0, 2.02, 0);
  customerBubbleQuad.renderOrder = 10;
  customerBubbleQuad.castShadow = false;
  customerBubbleQuad.receiveShadow = false;
  customerBubbleQuad.raycast = () => {};
  const customerBubbleGroup = new THREE.Group();
  customerBubbleGroup.position.set(
    CAFE_INTERIOR_BOUNDS.baristaCounterFrontX,
    0,
    CAFE_INTERIOR_BOUNDS.baristaCounterFrontZ,
  );
  customerBubbleGroup.visible = false;
  customerBubbleGroup.add(customerBubbleQuad);
  root.add(customerBubbleGroup);

  const setCustomerOrderSign = (visible: boolean, label: string, accentHex: string) => {
    customerBubbleGroup.visible = visible;
    customerBubbleQuad.visible = visible;
    if (!visible) return;
    const ctx = customerBubbleCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 320, 128);
      ctx.fillStyle = '#14161d';
      ctx.fillRect(8, 12, 304, 96);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 16, 296, 88);
      ctx.fillStyle = accentHex;
      ctx.font = '900 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CUSTOMER ORDER', 160, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 28px sans-serif';
      ctx.fillText(label.toUpperCase().slice(0, 20), 160, 82);
    }
    customerBubbleTex.needsUpdate = true;
  };

  const applyChevronProximityFeedback = (
    marker: CompactInteractiveChevronMarker,
    isActive: boolean,
  ) => {
    marker.chevronMat.color.set(isActive ? '#b8ff3c' : '#38bdf8');
    marker.chevronArrow.scale.setScalar(isActive ? 1.16 : 1.0);
  };

  const updateVisuals = (
    timeSec: number,
    isWorking: boolean,
    activeOrderCategory: 'drink' | 'pastry' | null = null,
    activeStationKind: CafeStationInteractionKind | null = null,
  ) => {
    cafeBotanicalPhaseUniform.value = timeSec * 1.55;
    const isNearExit = activeStationKind === 'exit_door';
    exitPad.pulseMat.color.set(isNearExit ? '#b8ff3c' : '#38bdf8');
    exitPad.innerDiscMat.color.set(isNearExit ? '#84cc16' : '#0ea5e9');
    exitPad.arrowMat.color.set(isNearExit ? '#b8ff3c' : '#38bdf8');
    exitPad.chevronArrow.scale.setScalar(isNearExit ? 1.14 : 1.0);
    exitPad.pulseMat.opacity = 0.55 + Math.sin(timeSec * 3.8) * 0.25;
    exitPad.chevronArrow.position.y = 0.65 + Math.sin(timeSec * 3.5) * 0.12;
    exitPad.chevronArrow.rotation.y = timeSec * 1.4;

    // Replaced floor ring + diamond pad with the radial End Shift pin at the counter exit.
    workShiftExitPad.group.visible = false;

    baristaReadyGlow.visible = false;

    // Static appliance triggers vs contextual Barista Work Shift appliance triggers
    interactiveMarkers.atm.group.visible = true;
    interactiveMarkers.workShiftBoard.group.visible = !isWorking;
    interactiveMarkers.orderPosRegister.group.visible = !isWorking;
    interactiveMarkers.arcadeSlot.group.visible = !isWorking;
    interactiveMarkers.drinkEspressoMachine.group.visible =
      isWorking && activeOrderCategory === 'drink';
    interactiveMarkers.pastryDisplayCase.group.visible =
      isWorking && activeOrderCategory === 'pastry';

    applyChevronProximityFeedback(interactiveMarkers.atm, activeStationKind === 'atm_machine');
    applyChevronProximityFeedback(
      interactiveMarkers.workShiftBoard,
      !isWorking && activeStationKind === 'rota_board',
    );
    applyChevronProximityFeedback(
      interactiveMarkers.orderPosRegister,
      activeStationKind === 'order_counter',
    );
    applyChevronProximityFeedback(
      interactiveMarkers.arcadeSlot,
      !isWorking && activeStationKind === 'arcade_slot',
    );
    applyChevronProximityFeedback(
      interactiveMarkers.drinkEspressoMachine,
      activeStationKind === 'serve_customer' && activeOrderCategory === 'drink',
    );
    applyChevronProximityFeedback(
      interactiveMarkers.pastryDisplayCase,
      activeStationKind === 'serve_customer' && activeOrderCategory === 'pastry',
    );

    const bob = Math.sin(timeSec * 3.6) * 0.038;
    const spin = timeSec * 1.65;
    interactiveMarkers.atm.chevronArrow.position.y = bob;
    interactiveMarkers.atm.chevronArrow.rotation.y = spin;
    interactiveMarkers.workShiftBoard.chevronArrow.position.y =
      Math.sin(timeSec * 3.6 + 0.8) * 0.038;
    interactiveMarkers.workShiftBoard.chevronArrow.rotation.y = spin + 0.5;
    interactiveMarkers.orderPosRegister.chevronArrow.position.y =
      Math.sin(timeSec * 3.6 + 1.6) * 0.035;
    interactiveMarkers.orderPosRegister.chevronArrow.rotation.y = spin + 1.0;
    interactiveMarkers.arcadeSlot.chevronArrow.position.y =
      Math.sin(timeSec * 3.6 + 2.2) * 0.038;
    interactiveMarkers.arcadeSlot.chevronArrow.rotation.y = spin + 1.5;
    interactiveMarkers.drinkEspressoMachine.chevronArrow.position.y =
      Math.sin(timeSec * 4.2) * 0.036;
    interactiveMarkers.drinkEspressoMachine.chevronArrow.rotation.y = timeSec * 2.0;
    interactiveMarkers.pastryDisplayCase.chevronArrow.position.y =
      Math.sin(timeSec * 4.2) * 0.036;
    interactiveMarkers.pastryDisplayCase.chevronArrow.rotation.y = timeSec * 2.0;

    fairyBulbMat.opacity = 0.88 + Math.sin(timeSec * 2.2) * 0.08;
    syncCafeSeatCoinInstances(timeSec);
  };

  const ownedTextures: THREE.Texture[] = [
    skyDomeTex,
    mistVeilTex,
    contactShadowTex,
    herringboneTex,
    flutedTex,
    marbleTex,
    rattanTex,
    menuTex,
    oakTex,
    plazaTileTex,
    customerBubbleTex,
  ];

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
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
    for (const tex of ownedTextures) {
      tex.dispose();
    }
  };

  return {
    root,
    floorSpotIndicators,
    baristaReadyGlow,
    customerBubbleGroup,
    customerBubbleQuad,
    interactiveMarkers,
    updateVisuals,
    setCustomerOrderSign,
    dispose,
  };
}
