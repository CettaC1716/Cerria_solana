import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Shirt, X } from 'lucide-react';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  registerGltfDecoderRenderer,
  wireGltfDecoders,
} from '../game/cerriaGltfDecoders';
import {
  SHOP_BILLBOARD_MESH_SPEC,
  SHOP_BILLBOARD_RAW_QUAD_BY_FORM,
  type ShopBuildingFormId,
  type ShopBuildingFormSpec,
} from '../game/cerriaCityRentalLotsRules';
import type {
  CentralPlazaGiftPreviewKind,
  StoreProduct3DArchetype,
} from '../game/shopStorefrontCatalogEngine';
import {
  renderShopBillboardBannerCanvas,
  type ShopBillboardBannerTheme,
} from '../game/shopStorefrontBillboard';
import { buildPlazaCommercialArcade3D } from '../game/cerriaPlazaKioskArcadeBuilder';
import { buildKaiBeachfrontKioskDiorama3D } from '../game/cerriaCoastalBeachBuilder';
import { buildOriginalCerriaCatalogFurnitureMesh } from '../game/cerriaInteriorAssets';
import {
  createElectricScooterBike3D,
  createPushKickScooter3D,
} from '../game/cerriaUrbanScooterBuilder';
import { createCafeFoodPropMesh } from '../game/cerriaCafeFoodPropBuilder';
import {
  buildCafeFoodShowcase3D,
  buildSpecialGiftShowcase3D,
} from '../game/cerriaGiftShowcase3DBuilder';
import type { CafeMenuItemId } from '../game/cerriaCafeRules';
import { GLOW_STUDIO_SALON_GLB_PATH } from '../game/cerriaBeautySalonBuilder';
import { closeGlowStudioSalonEntryDoor } from '../game/cerriaCentralPlazaGlbOptimizer';
import {
  BITES_SIPS_PAVILION_GLB_PATH,
  VINTAGE_CAFE_GLB_PATH,
} from '../game/cerriaUrbanPlazaBuildingsBuilder';
import {
  applyBuddyRigBodyShape,
  getCachedLoadedBlitzAssets,
  loadAndAttachExternalStyleAnimationClip,
  loadModularApparelGltf,
  parseModularAssetSlotFragment,
  runWithStylizedCharShowcaseLighting,
  setBlitzStylizedCharViewportSize,
  setBuddyRigModularOutfitUrls,
  upgradeBuddyRigWithCharCerriaGlb,
  type BuddyCharacterRig,
} from '../game/cerriaShadersAndAssets';
import {
  cloneStylizedApparelMaterial,
  computeRobustOutfitsWorldBounds,
} from './wardrobe3dThumbnailRasterizer';
import {
  applyBuddyRigFaceCustomization,
  drawStylizedEyeOnCanvas,
  drawStylizedEyebrowOnCanvas,
  drawStylizedLipsOnCanvas,
  drawStylizedNoseOnCanvas,
} from '../game/cerriaFaceCompositor';
import {
  classifyDefaultAvatarSlotFromMeshName,
  resolveWardrobeDraftAnimStyle,
  resolveWardrobeDraftBodyShape,
  resolveWardrobeDraftFaceCustomization,
  resolveWardrobeDraftToModularOutfitUrls,
  type WardrobeCatalogItem,
  type WardrobeOutfitDraft,
} from '../game/cerriaWardrobeStudioRules';
import {
  createLiveMotionSilhouettePreview,
  type LiveMotionSilhouetteHandle,
} from '../game/shopMotionSilhouetteRenderer';

export interface ShopProduct3DTurntableProps {
  archetype: StoreProduct3DArchetype;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  stageBgHex: string;
  /** Optional real 3D GLB model path (Outfits & Shop Buildings). */
  previewGlbPath?: string;
  /** Optional real catalog furniture id (rendered via cerriaInteriorAssets). */
  previewFurnitureId?: string;
  /** Optional real 3D scooter kind (rendered via cerriaUrbanScooterBuilder). */
  previewScooterKind?: 'electric_scooter_bike' | 'push_kick_scooter';
  /** Optional real 3D cafe food/drink prop (rendered via cerriaCafeFoodPropBuilder). */
  previewCafeFoodId?: CafeMenuItemId;
  /** Optional 3D floral / confection gift prop kind for Cerria Bites & Sips. */
  previewGiftKind?: CentralPlazaGiftPreviewKind;
  /** Optional Red Studio Wardrobe motion item id rendered as a live animated 3D human silhouette. */
  previewMotionItemId?: string;
  /** Optional real photo or beauty thumbnail render. */
  previewImageUrl?: string;
  /** True when a UV-exported beauty thumbnail should be vertically flipped upright. */
  previewThumbFlipY?: boolean;
  previewImageAlt?: string;
  /** Optional Wardrobe beauty/face catalog item for native HD procedural or sharpened studio preview. */
  previewBeautyWardrobeItem?: WardrobeCatalogItem | null;
  /** True when this product can be tried on the 3D player avatar in the left storefront column. */
  canTryOnAvatar?: boolean;
  /** True when this specific product is currently equipped on the storefront try-on avatar. */
  isTryingOnAvatar?: boolean;
  /** Callback invoked when the user clicks the "Try on Avatar" button in the turntable footer. */
  onToggleTryOnAvatar?: () => void;
  /** Optional Tailwind height class override for tall editorial stages (defaults to "h-[290px] sm:h-[315px]"). */
  heightClassName?: string;
}

export type ShopBuildingDioramaViewPreset = 'home' | 'shop_corner' | 'hidden';

export interface ShopBuilding3DDioramaProps {
  formSpec: ShopBuildingFormSpec;
  customGlbPath?: string;
  /** Selects either a single lot GLB, West Plaza Commercial Arcade, Central Plaza 3-store trio, or Kai's Beachfront Harbor Bar. */
  customDioramaMode?:
    | 'lot_glb'
    | 'west_plaza_arcade'
    | 'central_plaza_trio'
    | 'beachfront_harbor_bar';
  brandName: string;
  brandCategory: string;
  footerTagline?: string;
  bannerTheme?: ShopBillboardBannerTheme;
  accentHex: string;
  billboardLogoUrl: string | null;
  compact?: boolean;
  fullBleed?: boolean;
  /** Target spatial pose for persistent full-bleed transitions across tabs. */
  viewPreset?: ShopBuildingDioramaViewPreset;
  /** Optional DOM anchor element under the "you are here" badge for pixel-exact corner landing. */
  cornerAnchorRef?: React.RefObject<HTMLDivElement | null>;
}

const _dioramaUnprojVec = new THREE.Vector3();
const _dioramaRayDir = new THREE.Vector3();

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

interface DynamicTurntableMaterials {
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  screenGlowMat: THREE.MeshStandardMaterial;
}

function populateArchetypeMesh(
  root: THREE.Group,
  archetype: StoreProduct3DArchetype,
  mats: DynamicTurntableMaterials,
  disposables: Array<{ dispose: () => void }>,
) {
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const addStand = () => {
    const baseDisc = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.46, 0.52, 0.09, 28)),
      mats.woodMat,
    );
    baseDisc.position.y = -0.82;
    root.add(baseDisc);

    const brassCollar = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 20)),
      mats.brassMat,
    );
    brassCollar.position.y = -0.74;
    root.add(brassCollar);

    const pole = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.72, 16)),
      mats.brassMat,
    );
    pole.position.y = -0.4;
    root.add(pole);
  };

  if (
    archetype === 'classic_blazer' ||
    archetype === 'tailored_coat' ||
    archetype === 'pleated_dress' ||
    archetype === 'knit_cardigan' ||
    archetype === 'linen_apron'
  ) {
    addStand();
    const isLong = archetype === 'tailored_coat' || archetype === 'pleated_dress';

    // Inner mannequin torso collar
    const neck = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 20)),
      mats.secondaryMat,
    );
    neck.position.y = 0.62;
    root.add(neck);

    const neckCap = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20)),
      mats.darkMetalMat,
    );
    neckCap.position.y = 0.74;
    root.add(neckCap);

    // Main tailored garment torso
    const torsoHeight = isLong ? 0.96 : 0.78;
    const torso = new THREE.Mesh(
      regGeo(
        new THREE.CylinderGeometry(
          0.32,
          archetype === 'pleated_dress' ? 0.44 : 0.28,
          torsoHeight,
          24,
        ),
      ),
      mats.primaryMat,
    );
    torso.scale.set(1.05, 1, 0.68);
    torso.position.y = isLong ? 0.12 : 0.18;
    root.add(torso);

    // Structured shoulders
    const shoulderBar = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.13, 0.52, 8, 16)),
      mats.primaryMat,
    );
    shoulderBar.rotation.z = Math.PI / 2;
    shoulderBar.scale.set(1, 1, 0.72);
    shoulderBar.position.y = 0.48;
    root.add(shoulderBar);

    // Left & right tailored sleeves
    for (const side of [-1, 1] as const) {
      const sleeve = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.105, 0.088, 0.62, 16)),
        mats.primaryMat,
      );
      sleeve.position.set(side * 0.38, 0.19, 0.02);
      sleeve.rotation.z = side * -0.11;
      sleeve.rotation.x = 0.06;
      root.add(sleeve);

      const cuff = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.06, 16)),
        mats.secondaryMat,
      );
      cuff.position.set(side * 0.41, -0.13, 0.04);
      root.add(cuff);
    }

    // Lapels / Front Belt / Pocket Flaps
    for (const side of [-1, 1] as const) {
      const lapel = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.11, 0.38, 0.04)),
        mats.primaryMat,
      );
      lapel.position.set(side * 0.1, 0.36, 0.21);
      lapel.rotation.z = side * 0.24;
      root.add(lapel);

      const pocketFlap = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.14, 0.045, 0.03)),
        mats.secondaryMat,
      );
      pocketFlap.position.set(side * 0.16, -0.02, 0.2);
      root.add(pocketFlap);
    }

    if (isLong || archetype === 'linen_apron') {
      const belt = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.305, 0.305, 0.065, 24)),
        mats.secondaryMat,
      );
      belt.scale.set(1.06, 1, 0.7);
      belt.position.y = 0.08;
      root.add(belt);

      const buckle = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.09, 0.085, 0.04)),
        mats.accentMat,
      );
      buckle.position.set(0, 0.08, 0.22);
      root.add(buckle);
    }
    return;
  }

  if (archetype === 'pro_gamepad') {
    // Center ergonomic controller chassis
    const body = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.92, 0.44, 0.22)),
      mats.primaryMat,
    );
    body.position.y = 0.05;
    root.add(body);

    const touchpad = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.36, 0.2, 0.235)),
      mats.secondaryMat,
    );
    touchpad.position.set(0, 0.14, 0.01);
    root.add(touchpad);

    // Dual sculpted grips
    for (const side of [-1, 1] as const) {
      const grip = new THREE.Mesh(
        regGeo(new THREE.CapsuleGeometry(0.155, 0.48, 10, 18)),
        mats.primaryMat,
      );
      grip.position.set(side * 0.44, -0.14, -0.02);
      grip.rotation.z = side * 0.28;
      grip.rotation.x = 0.15;
      root.add(grip);

      const gripInlay = new THREE.Mesh(
        regGeo(new THREE.CapsuleGeometry(0.14, 0.36, 8, 14)),
        mats.secondaryMat,
      );
      gripInlay.position.set(side * 0.46, -0.18, 0.01);
      gripInlay.rotation.z = side * 0.28;
      gripInlay.rotation.x = 0.15;
      root.add(gripInlay);
    }

    // LED Accent Ring + Thumbsticks
    const stickPositions: [number, number][] = [
      [-0.24, -0.06],
      [0.22, -0.08],
    ];
    for (const [sx, sy] of stickPositions) {
      const ledRing = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.105, 0.018, 12, 24)),
        mats.accentMat,
      );
      ledRing.position.set(sx, sy, 0.115);
      root.add(ledRing);

      const cap = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.085, 0.06, 0.08, 18)),
        mats.darkMetalMat,
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.set(sx, sy, 0.16);
      root.add(cap);
    }

    // D-pad & Action buttons
    const dpadH = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.16, 0.055, 0.04)),
      mats.darkMetalMat,
    );
    dpadH.position.set(-0.31, 0.11, 0.125);
    root.add(dpadH);
    const dpadV = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.055, 0.16, 0.04)),
      mats.darkMetalMat,
    );
    dpadV.position.set(-0.31, 0.11, 0.125);
    root.add(dpadV);

    const btnOffsets: [number, number][] = [
      [0.31, 0.18],
      [0.38, 0.11],
      [0.31, 0.04],
      [0.24, 0.11],
    ];
    for (const [bx, by] of btnOffsets) {
      const btn = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 14)),
        mats.accentMat,
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, by, 0.125);
      root.add(btn);
    }
    return;
  }

  if (archetype === 'anc_headset') {
    // Desk stand
    const standBase = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.38, 0.42, 0.07, 24)),
      mats.secondaryMat,
    );
    standBase.position.y = -0.82;
    root.add(standBase);

    const standStem = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.03, 0.035, 1.32, 14)),
      mats.secondaryMat,
    );
    standStem.position.set(0, -0.15, -0.06);
    root.add(standStem);

    // Padded headband arc
    const headband = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.46, 0.055, 14, 32, Math.PI)),
      mats.primaryMat,
    );
    headband.position.y = 0.15;
    root.add(headband);

    const innerBand = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.43, 0.035, 10, 28, Math.PI * 0.75)),
      mats.accentMat,
    );
    innerBand.rotation.z = Math.PI * 0.125;
    innerBand.position.y = 0.15;
    root.add(innerBand);

    // Left & right earcups + memory foam cushions
    for (const side of [-1, 1] as const) {
      const yoke = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 12)),
        mats.secondaryMat,
      );
      yoke.position.set(side * 0.46, 0.02, 0);
      root.add(yoke);

      const cup = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.22, 0.2, 0.14, 24)),
        mats.primaryMat,
      );
      cup.rotation.z = Math.PI / 2;
      cup.scale.set(1.2, 1, 0.92);
      cup.position.set(side * 0.45, -0.14, 0);
      root.add(cup);

      const accentRing = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.18, 0.015, 10, 24)),
        mats.accentMat,
      );
      accentRing.rotation.y = Math.PI / 2;
      accentRing.scale.set(1, 1.2, 1);
      accentRing.position.set(side * 0.52, -0.14, 0);
      root.add(accentRing);

      const cushion = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.16, 0.055, 12, 24)),
        mats.darkMetalMat,
      );
      cushion.rotation.y = Math.PI / 2;
      cushion.scale.set(1, 1.22, 1);
      cushion.position.set(side * 0.37, -0.14, 0);
      root.add(cushion);
    }
    return;
  }

  if (archetype === 'ultrabook_laptop') {
    // Unibody aluminum base deck
    const baseDeck = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.18, 0.05, 0.78)),
      mats.primaryMat,
    );
    baseDeck.position.set(0, -0.42, 0.12);
    root.add(baseDeck);

    // Recessed keyboard well
    const keyboard = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.98, 0.015, 0.38)),
      mats.secondaryMat,
    );
    keyboard.position.set(0, -0.39, 0.02);
    root.add(keyboard);

    // Trackpad
    const trackpad = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.34, 0.012, 0.21)),
      mats.primaryMat,
    );
    trackpad.position.set(0, -0.39, 0.34);
    root.add(trackpad);

    // Tilted display lid group
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, -0.4, -0.26);
    lidGroup.rotation.x = -0.24;
    root.add(lidGroup);

    const lidShell = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.18, 0.76, 0.036)),
      mats.primaryMat,
    );
    lidShell.position.set(0, 0.38, 0);
    lidGroup.add(lidShell);

    const bezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.12, 0.7, 0.02)),
      mats.secondaryMat,
    );
    bezel.position.set(0, 0.38, 0.015);
    lidGroup.add(bezel);

    const screen = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(1.05, 0.62)),
      mats.screenGlowMat,
    );
    screen.position.set(0, 0.39, 0.028);
    lidGroup.add(screen);

    const wallpaperBand = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(0.92, 0.24)),
      mats.accentMat,
    );
    wallpaperBand.rotation.z = 0.22;
    wallpaperBand.position.set(0, 0.39, 0.031);
    lidGroup.add(wallpaperBand);
    return;
  }

  if (archetype === 'leather_satchel') {
    const body = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.88, 0.62, 0.32)),
      mats.primaryMat,
    );
    body.position.y = -0.12;
    root.add(body);

    const flap = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.9, 0.36, 0.34)),
      mats.secondaryMat,
    );
    flap.position.set(0, 0.06, 0.01);
    root.add(flap);

    const handle = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.18, 0.032, 10, 24, Math.PI)),
      mats.secondaryMat,
    );
    handle.position.set(0, 0.24, 0);
    root.add(handle);

    for (const side of [-1, 1] as const) {
      const strap = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.075, 0.44, 0.035)),
        mats.secondaryMat,
      );
      strap.position.set(side * 0.24, -0.08, 0.17);
      root.add(strap);

      const buckle = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.1, 0.09, 0.05)),
        mats.accentMat,
      );
      buckle.position.set(side * 0.24, -0.14, 0.18);
      root.add(buckle);
    }
    return;
  }

  if (archetype === 'fedora_hat') {
    addStand();
    const brim = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.62, 0.66, 0.045, 32)),
      mats.primaryMat,
    );
    brim.scale.set(1, 1, 1.12);
    brim.position.y = 0.04;
    root.add(brim);

    const crown = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.42, 28)),
      mats.primaryMat,
    );
    crown.scale.set(0.92, 1, 1.08);
    crown.position.y = 0.26;
    root.add(crown);

    const ribbon = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.365, 0.382, 0.095, 28)),
      mats.secondaryMat,
    );
    ribbon.scale.set(0.93, 1, 1.09);
    ribbon.position.y = 0.11;
    root.add(ribbon);

    const pin = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.06, 0.09, 0.04)),
      mats.accentMat,
    );
    pin.position.set(0.35, 0.11, 0);
    root.add(pin);
    return;
  }

  if (
    archetype === 'pourover_carafe' ||
    archetype === 'espresso_tin' ||
    archetype === 'ceramic_mug_set' ||
    archetype === 'botanical_diffuser' ||
    archetype === 'matcha_whisk_kit'
  ) {
    // Wooden serving coaster
    const tray = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.56, 0.6, 0.07, 28)),
      mats.woodMat,
    );
    tray.position.y = -0.68;
    root.add(tray);

    // Primary vessel / carafe / tin
    const lowerVessel = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.28, 0.42, 0.56, 28)),
      mats.primaryMat,
    );
    lowerVessel.position.y = -0.36;
    root.add(lowerVessel);

    // Collar / Label band
    const collar = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.26, 24)),
      mats.secondaryMat,
    );
    collar.position.y = 0.02;
    root.add(collar);

    const upperFlare = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.38, 0.23, 0.34, 28)),
      mats.accentMat,
    );
    upperFlare.position.y = 0.3;
    root.add(upperFlare);
    return;
  }

  if (archetype === 'urban_scooter') {
    // Stylized urban electric scooter silhouette on turntable
    const wheelGeo = regGeo(new THREE.TorusGeometry(0.24, 0.068, 14, 26));
    const frontWheel = new THREE.Mesh(wheelGeo, mats.darkMetalMat);
    frontWheel.position.set(0.46, -0.42, 0);
    root.add(frontWheel);

    const rearWheel = new THREE.Mesh(wheelGeo, mats.darkMetalMat);
    rearWheel.position.set(-0.46, -0.42, 0);
    root.add(rearWheel);

    const deck = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.88, 0.1, 0.26)),
      mats.secondaryMat,
    );
    deck.position.set(-0.02, -0.34, 0);
    root.add(deck);

    const rearBody = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.56, 0.34, 0.3)),
      mats.primaryMat,
    );
    rearBody.position.set(-0.34, -0.06, 0);
    root.add(rearBody);

    const seat = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.46, 0.1, 0.24)),
      mats.secondaryMat,
    );
    seat.position.set(-0.28, 0.16, 0);
    root.add(seat);

    const frontShield = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.22, 0.64, 0.28)),
      mats.primaryMat,
    );
    frontShield.position.set(0.36, 0.06, 0);
    frontShield.rotation.z = 0.22;
    root.add(frontShield);

    const handlebar = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 12)),
      mats.darkMetalMat,
    );
    handlebar.rotation.x = Math.PI / 2;
    handlebar.position.set(0.28, 0.44, 0);
    root.add(handlebar);

    const headlamp = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 18)),
      mats.accentMat,
    );
    headlamp.rotation.z = Math.PI / 2;
    headlamp.position.set(0.46, 0.3, 0);
    root.add(headlamp);
    return;
  }

  if (archetype === 'apartment_deed' || archetype === 'shop_building') {
    // Clean architectural maquette on wooden plinth
    const plinth = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.18, 0.09, 0.96)),
      mats.woodMat,
    );
    plinth.position.y = -0.68;
    root.add(plinth);

    const mainBlock = new THREE.Mesh(
      regGeo(
        new THREE.BoxGeometry(
          archetype === 'shop_building' ? 0.88 : 0.96,
          archetype === 'shop_building' ? 0.96 : 0.78,
          0.72,
        ),
      ),
      mats.primaryMat,
    );
    mainBlock.position.y = archetype === 'shop_building' ? -0.15 : -0.24;
    root.add(mainBlock);

    const roofSlab = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.02, 0.08, 0.78)),
      mats.secondaryMat,
    );
    roofSlab.position.y = archetype === 'shop_building' ? 0.36 : 0.18;
    root.add(roofSlab);

    const glassBand = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.74, 0.24, 0.04)),
      mats.accentMat,
    );
    glassBand.position.set(0, -0.02, 0.37);
    root.add(glassBand);

    const entryDoor = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.22, 0.32, 0.05)),
      mats.secondaryMat,
    );
    entryDoor.position.set(0, -0.46, 0.37);
    root.add(entryDoor);
    return;
  }

  if (archetype === 'lounge_furniture') {
    // Low modern lounge sofa / credenza maquette
    const baseFrame = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.18, 0.16, 0.62)),
      mats.woodMat,
    );
    baseFrame.position.y = -0.36;
    root.add(baseFrame);

    const seatCushion = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.08, 0.22, 0.54)),
      mats.primaryMat,
    );
    seatCushion.position.y = -0.17;
    root.add(seatCushion);

    const backrest = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.08, 0.42, 0.18)),
      mats.primaryMat,
    );
    backrest.position.set(0, 0.12, -0.22);
    root.add(backrest);

    const pillow = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.26, 0.24, 0.12)),
      mats.accentMat,
    );
    pillow.position.set(-0.32, 0.08, -0.06);
    pillow.rotation.z = 0.16;
    root.add(pillow);

    const legGeo = regGeo(new THREE.CylinderGeometry(0.032, 0.025, 0.24, 12));
    for (const [lx, lz] of [
      [-0.48, -0.22],
      [0.48, -0.22],
      [-0.48, 0.22],
      [0.48, 0.22],
    ]) {
      const leg = new THREE.Mesh(legGeo, mats.secondaryMat);
      leg.position.set(lx, -0.54, lz);
      root.add(leg);
    }
    return;
  }

  if (archetype === 'beauty_palette') {
    // Cream vanity plinth + open studio compact palette + brass lipstick cylinder
    const tray = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.68, 0.72, 0.06, 32)),
      mats.woodMat,
    );
    tray.position.y = -0.66;
    root.add(tray);

    const caseBase = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.86, 0.1, 0.62)),
      mats.secondaryMat,
    );
    caseBase.position.set(-0.08, -0.56, 0.06);
    root.add(caseBase);

    const lidGroup = new THREE.Group();
    lidGroup.position.set(-0.08, -0.51, -0.25);
    lidGroup.rotation.x = -0.45;
    root.add(lidGroup);

    const lidBack = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.86, 0.58, 0.045)),
      mats.secondaryMat,
    );
    lidBack.position.set(0, 0.29, 0);
    lidGroup.add(lidBack);

    const mirrorFace = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(0.76, 0.48)),
      mats.screenGlowMat,
    );
    mirrorFace.position.set(0, 0.29, 0.026);
    lidGroup.add(mirrorFace);

    // 4 sculpted pigment pans
    const panOffsets: Array<[number, number, THREE.Material]> = [
      [-0.28, -0.06, mats.primaryMat],
      [-0.08, -0.06, mats.accentMat],
      [0.12, -0.06, mats.primaryMat],
      [-0.18, 0.16, mats.accentMat],
    ];
    for (const [px, pz, pMat] of panOffsets) {
      const pan = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 20)),
        pMat,
      );
      pan.position.set(px, -0.5, pz);
      root.add(pan);
    }

    // Standing brass lipstick tube beside compact
    const tubeBase = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 18)),
      mats.brassMat,
    );
    tubeBase.position.set(0.46, -0.46, 0.14);
    root.add(tubeBase);

    const lipstickTip = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.062, 0.068, 0.22, 16)),
      mats.primaryMat,
    );
    lipstickTip.position.set(0.46, -0.2, 0.14);
    lipstickTip.rotation.z = 0.12;
    root.add(lipstickTip);
    return;
  }

  if (archetype === 'flower_bouquet') {
    const built = buildSpecialGiftShowcase3D('rose_bouquet');
    for (const d of built.disposables) disposables.push(d);
    root.add(fitObjectIntoTurntableStage(built.group, 1.56));
    return;
  }

  if (archetype === 'gift_box') {
    const built = buildSpecialGiftShowcase3D('macaron_box');
    for (const d of built.disposables) disposables.push(d);
    root.add(fitObjectIntoTurntableStage(built.group, 1.56));
    return;
  }

  if (archetype === 'fishing_rod') {
    // Sleek angled coastal fishing rod with cork grip, spinning reel, eyelets & glowing bobber
    const rodGroup = new THREE.Group();
    rodGroup.rotation.z = -0.34;

    const corkMat = new THREE.MeshStandardMaterial({
      color: '#C79A63',
      roughness: 0.82,
      metalness: 0.04,
    });
    disposables.push(corkMat);

    const handle = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.42, 16)), corkMat);
    handle.position.set(0, -0.58, 0);
    rodGroup.add(handle);

    const shaft = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.014, 0.036, 1.48, 14)),
      mats.primaryMat,
    );
    shaft.position.set(0, 0.24, 0);
    rodGroup.add(shaft);

    const reelBody = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.11, 18)),
      mats.accentMat,
    );
    reelBody.rotation.z = Math.PI / 2;
    reelBody.position.set(0.11, -0.34, 0.04);
    rodGroup.add(reelBody);

    const reelSpool = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 16)),
      mats.secondaryMat,
    );
    reelSpool.position.set(0.16, -0.34, 0.08);
    rodGroup.add(reelSpool);

    for (const yOff of [-0.02, 0.28, 0.56, 0.82]) {
      const ring = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.032, 0.008, 8, 16)),
        mats.accentMat,
      );
      ring.position.set(0.035, yOff, 0);
      ring.rotation.y = Math.PI / 2;
      rodGroup.add(ring);
    }

    const line = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 8)),
      mats.brassMat,
    );
    line.position.set(0.24, 0.62, 0);
    line.rotation.z = 0.34;
    rodGroup.add(line);

    const bobber = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.065, 16, 14)),
      mats.accentMat,
    );
    bobber.position.set(0.35, 0.33, 0);
    rodGroup.add(bobber);

    root.add(rodGroup);
    return;
  }

  if (archetype === 'fishing_reel') {
    const reelGroup = new THREE.Group();
    const housing = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.34, 0.36, 0.28, 24)),
      mats.secondaryMat,
    );
    housing.rotation.x = Math.PI / 2;
    reelGroup.add(housing);

    const spool = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 24)),
      mats.primaryMat,
    );
    spool.position.set(0, 0.08, 0.28);
    spool.rotation.x = Math.PI / 2;
    reelGroup.add(spool);

    const rimFront = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.26, 0.03, 12, 24)),
      mats.accentMat,
    );
    rimFront.position.set(0, 0.08, 0.44);
    reelGroup.add(rimFront);

    const crankArm = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.42, 0.065, 0.05)),
      mats.accentMat,
    );
    crankArm.position.set(0.32, 0.04, -0.02);
    crankArm.rotation.z = 0.35;
    reelGroup.add(crankArm);

    const knob = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 14)),
      mats.darkMetalMat,
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.5, 0.12, 0.06);
    reelGroup.add(knob);

    const foot = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.14, 0.36, 0.1)),
      mats.darkMetalMat,
    );
    foot.position.set(0, 0.42, -0.02);
    reelGroup.add(foot);

    root.add(reelGroup);
    return;
  }

  if (archetype === 'fishing_lure') {
    const lureGroup = new THREE.Group();
    const body = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.16, 0.56, 12, 20)),
      mats.primaryMat,
    );
    body.rotation.z = Math.PI / 2;
    body.scale.set(0.85, 1.0, 0.62);
    lureGroup.add(body);

    const glowStripe = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.11, 0.46, 10, 16)),
      mats.accentMat,
    );
    glowStripe.rotation.z = Math.PI / 2;
    glowStripe.position.set(0, -0.06, 0.05);
    glowStripe.scale.set(0.7, 1, 0.55);
    lureGroup.add(glowStripe);

    const tailFin = new THREE.Mesh(
      regGeo(new THREE.ConeGeometry(0.16, 0.24, 4)),
      mats.accentMat,
    );
    tailFin.rotation.z = -Math.PI / 2;
    tailFin.position.set(-0.48, 0, 0);
    lureGroup.add(tailFin);

    const eyeL = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.042, 12, 10)), mats.brassMat);
    eyeL.position.set(0.28, 0.05, 0.1);
    lureGroup.add(eyeL);
    const eyeR = eyeL.clone();
    eyeR.position.z = -0.1;
    lureGroup.add(eyeR);

    const hook = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.09, 0.018, 8, 16, Math.PI * 1.35)),
      mats.darkMetalMat,
    );
    hook.position.set(-0.08, -0.22, 0);
    hook.rotation.z = Math.PI * 0.7;
    lureGroup.add(hook);

    root.add(lureGroup);
    return;
  }

  if (archetype === 'fishing_cooler') {
    const coolerGroup = new THREE.Group();
    const body = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.92, 0.58, 0.56)),
      mats.primaryMat,
    );
    body.position.y = -0.06;
    coolerGroup.add(body);

    const lid = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.96, 0.12, 0.6)),
      mats.secondaryMat,
    );
    lid.position.y = 0.27;
    coolerGroup.add(lid);

    for (const sx of [-0.26, 0.26]) {
      const latch = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.08, 0.14, 0.05)),
        mats.accentMat,
      );
      latch.position.set(sx, 0.2, 0.3);
      coolerGroup.add(latch);
    }

    const stripe = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.94, 0.07, 0.58)),
      mats.accentMat,
    );
    stripe.position.y = -0.02;
    coolerGroup.add(stripe);

    root.add(coolerGroup);
    return;
  }

  if (archetype === 'fishing_sonar') {
    const sonarGroup = new THREE.Group();
    const caseMesh = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.56, 0.76, 0.14)),
      mats.secondaryMat,
    );
    sonarGroup.add(caseMesh);

    const screenMat = new THREE.MeshStandardMaterial({
      color: '#0D4F5C',
      emissive: new THREE.Color('#14B8A6'),
      emissiveIntensity: 0.45,
      roughness: 0.18,
    });
    disposables.push(screenMat);
    const screen = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.44, 0.44)), screenMat);
    screen.position.set(0, 0.1, 0.074);
    sonarGroup.add(screen);

    for (const rad of [0.08, 0.15]) {
      const ring = new THREE.Mesh(
        regGeo(new THREE.RingGeometry(rad - 0.01, rad, 24)),
        mats.accentMat,
      );
      ring.position.set(0, 0.1, 0.078);
      sonarGroup.add(ring);
    }

    const antenna = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.32, 10)),
      mats.accentMat,
    );
    antenna.position.set(0.18, 0.52, 0);
    sonarGroup.add(antenna);

    root.add(sonarGroup);
    return;
  }

  if (archetype === 'tropical_drink') {
    // Festive Beach Bar tropical drink: frosted glass / coconut cup + colorful straw + umbrella + fruit slice
    const drinkGroup = new THREE.Group();
    const isCoconut =
      mats.primaryMat.color.getHexString().toLowerCase() === '7a5230';

    if (isCoconut) {
      const shell = new THREE.Mesh(
        regGeo(new THREE.SphereGeometry(0.36, 22, 18)),
        mats.primaryMat,
      );
      shell.position.y = -0.14;
      drinkGroup.add(shell);

      const creamRim = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20)),
        mats.secondaryMat,
      );
      creamRim.position.y = 0.16;
      drinkGroup.add(creamRim);
    } else {
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.38,
        roughness: 0.1,
        metalness: 0.05,
      });
      disposables.push(glassMat);

      const glass = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.29, 0.2, 0.72, 22)),
        glassMat,
      );
      glass.position.y = -0.06;
      drinkGroup.add(glass);

      const liquid = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.26, 0.18, 0.58, 22)),
        mats.primaryMat,
      );
      liquid.position.y = -0.09;
      drinkGroup.add(liquid);

      const foam = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.255, 0.255, 0.06, 20)),
        mats.secondaryMat,
      );
      foam.position.y = 0.21;
      drinkGroup.add(foam);
    }

    // Striped cocktail straw
    const straw = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10)),
      mats.accentMat,
    );
    straw.position.set(0.09, 0.38, 0);
    straw.rotation.z = -0.22;
    drinkGroup.add(straw);

    // Tropical paper cocktail umbrella
    const stick = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 8)),
      mats.secondaryMat,
    );
    stick.position.set(-0.12, 0.34, 0.04);
    stick.rotation.z = 0.28;
    drinkGroup.add(stick);

    const canopy = new THREE.Mesh(
      regGeo(new THREE.ConeGeometry(0.22, 0.11, 10)),
      mats.accentMat,
    );
    canopy.position.set(-0.18, 0.52, 0.04);
    canopy.rotation.z = 0.28;
    drinkGroup.add(canopy);

    // Citrus garnish wheel on rim
    const citrus = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16)),
      mats.secondaryMat,
    );
    citrus.position.set(0.24, 0.24, 0.06);
    citrus.rotation.x = Math.PI / 2;
    citrus.rotation.z = -0.35;
    drinkGroup.add(citrus);

    root.add(drinkGroup);
    return;
  }

  if (archetype === 'motion_pose') {
    // Minimal sleek black editorial silhouette stand-in if GLB avatar is unavailable
    const head = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.13, 18, 16)),
      mats.darkMetalMat,
    );
    head.position.set(0.02, 0.56, 0);
    root.add(head);

    const torso = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.115, 0.34, 8, 16)),
      mats.darkMetalMat,
    );
    torso.position.set(0, 0.16, 0);
    torso.rotation.z = -0.06;
    root.add(torso);

    const leftArm = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.042, 0.38, 6, 12)),
      mats.darkMetalMat,
    );
    leftArm.position.set(-0.2, 0.36, 0.03);
    leftArm.rotation.z = 0.72;
    root.add(leftArm);

    const rightArm = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.042, 0.4, 6, 12)),
      mats.darkMetalMat,
    );
    rightArm.position.set(0.19, 0.06, -0.02);
    rightArm.rotation.z = -0.14;
    root.add(rightArm);

    const leftLeg = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.052, 0.54, 6, 12)),
      mats.darkMetalMat,
    );
    leftLeg.position.set(-0.08, -0.42, 0.02);
    leftLeg.rotation.z = 0.06;
    root.add(leftLeg);

    const rightLeg = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.052, 0.54, 6, 12)),
      mats.darkMetalMat,
    );
    rightLeg.position.set(0.1, -0.42, -0.03);
    rightLeg.rotation.z = -0.1;
    root.add(rightLeg);
    return;
  }

  // Flagship phone / earbuds / Hi-Fi speaker fallback sculpture
  const monolith = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.64, 1.12, 0.24)),
    mats.primaryMat,
  );
  monolith.position.y = -0.04;
  root.add(monolith);

  const screenFace = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.56, 0.98, 0.03)),
    mats.secondaryMat,
  );
  screenFace.position.set(0, -0.04, 0.125);
  root.add(screenFace);

  const accentBadge = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 24)),
    mats.accentMat,
  );
  accentBadge.rotation.x = Math.PI / 2;
  accentBadge.position.set(0, 0.14, 0.14);
  root.add(accentBadge);
}

function fitObjectIntoTurntableStage(obj: THREE.Object3D, maxExtent = 1.62): THREE.Group {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const scale = maxExtent / maxDim;

  const wrapper = new THREE.Group();
  obj.position.set(
    -center.x * scale,
    -box.min.y * scale - 0.8,
    -center.z * scale,
  );
  obj.scale.multiplyScalar(scale);
  wrapper.add(obj);
  return wrapper;
}

function buildNormalizedOutfitTurntableGroup(
  gltfScene: THREE.Group,
  glbPath: string,
): {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  shadowY: number;
  shadowScale: number;
  cameraY: number;
} | null {
  const slotFilter = parseModularAssetSlotFragment(glbPath);
  const cloned = SkeletonUtils.clone(gltfScene) as THREE.Group;
  const visibleMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  cloned.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const m = node as THREE.Mesh;
      const lower = (m.name || '').toLowerCase();
      if (
        lower.includes('outline') ||
        lower.includes('_skin') ||
        lower.includes('basedoll') ||
        lower.startsWith('head_') ||
        lower.startsWith('ears_')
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
      if (Array.isArray(m.material)) {
        m.material = m.material.map((mat) => {
          const matClone = cloneStylizedApparelMaterial(mat);
          disposables.push(matClone);
          return matClone;
        });
      } else if (m.material) {
        const matClone = cloneStylizedApparelMaterial(m.material);
        disposables.push(matClone);
        m.material = matClone;
      }
      m.visible = true;
      m.frustumCulled = false;
      visibleMeshes.push(m);
    }
  });

  if (visibleMeshes.length === 0) {
    return null;
  }

  cloned.updateMatrixWorld(true);
  const box = computeRobustOutfitsWorldBounds(visibleMeshes);

  if (box.isEmpty()) {
    for (const d of disposables) d.dispose();
    return null;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const horizSpan = Math.hypot(size.x, size.z);
  const scale = 1 / Math.max(size.y / 1.54, horizSpan / 1.82, 0.08 / 1.54);
  const scaledHeight = size.y * scale;
  const offsetY =
    scaledHeight >= 1.18
      ? -box.min.y * scale - 0.78
      : -center.y * scale + 0.02;
  const shadowY =
    scaledHeight >= 1.18
      ? -0.87
      : Math.max(-0.87, Math.min(-0.34, offsetY + box.min.y * scale - 0.16));
  const shadowScale = Math.max(0.48, Math.min(1.05, (horizSpan * scale) / 1.48));
  const cameraY = size.y < 0.16 && size.x < 0.8 ? 0.72 : 0.38;

  const wrapper = new THREE.Group();
  cloned.scale.multiplyScalar(scale);
  cloned.position.set(-center.x * scale, offsetY, -center.z * scale);
  wrapper.add(cloned);
  return { group: wrapper, disposables, shadowY, shadowScale, cameraY };
}

/**
 * Progressive multi-pass upscaler + alpha-aware luminance unsharp mask
 * so compact UV beauty textures (lips, eyes, brows, eyeshadow, blush) render crisp & HD
 * inside the storefront showcase card without bilinear blur or edge haloing.
 */
function renderCrispBeautyOverlayToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  flipY: boolean,
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const outW = canvas.width;
  const outH = canvas.height;

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return false;

  // 1. Draw source upright onto an inspection canvas to find tight alpha bounds
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = natW;
  srcCanvas.height = natH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return false;
  srcCtx.save();
  if (flipY) {
    srcCtx.translate(0, natH);
    srcCtx.scale(1, -1);
  }
  srcCtx.drawImage(img, 0, 0, natW, natH);
  srcCtx.restore();

  let minX = natW;
  let minY = natH;
  let maxX = 0;
  let maxY = 0;
  try {
    const srcData = srcCtx.getImageData(0, 0, natW, natH).data;
    for (let y = 0; y < natH; y++) {
      for (let x = 0; x < natW; x++) {
        const a = srcData[(y * natW + x) * 4 + 3];
        if (a > 10) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  } catch {
    return false;
  }

  const hasContent = maxX >= minX && maxY >= minY;
  const pad = 2;
  const cropX = hasContent ? Math.max(0, minX - pad) : 0;
  const cropY = hasContent ? Math.max(0, minY - pad) : 0;
  const cropW = hasContent ? Math.min(natW - cropX, maxX - minX + 1 + pad * 2) : natW;
  const cropH = hasContent ? Math.min(natH - cropY, maxY - minY + 1 + pad * 2) : natH;

  // Extract tightly cropped source
  let curCanvas = document.createElement('canvas');
  curCanvas.width = Math.max(1, cropW);
  curCanvas.height = Math.max(1, cropH);
  const curCtx = curCanvas.getContext('2d');
  if (!curCtx) return false;
  curCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  // Target display box with editorial framing (avoid over-stretching tiny patches edge-to-edge)
  const maxBoxW = Math.round(outW * (cropW < 110 ? 0.68 : 0.78));
  const maxBoxH = Math.round(outH * (cropH < 70 ? 0.56 : 0.72));
  const aspect = cropW / Math.max(1, cropH);
  let targetW = maxBoxW;
  let targetH = Math.round(targetW / aspect);
  if (targetH > maxBoxH) {
    targetH = maxBoxH;
    targetW = Math.round(targetH * aspect);
  }
  targetW = Math.max(16, targetW);
  targetH = Math.max(16, targetH);

  // 2. Progressive multi-pass upscaling (<= 1.5x per pass) for cleaner contours than 1-shot bilinear stretch
  while (curCanvas.width * 1.5 < targetW || curCanvas.height * 1.5 < targetH) {
    const nextW = Math.min(targetW, Math.max(curCanvas.width + 1, Math.round(curCanvas.width * 1.45)));
    const nextH = Math.min(targetH, Math.max(curCanvas.height + 1, Math.round(curCanvas.height * 1.45)));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = stepCanvas;
  }

  const finalPatch = document.createElement('canvas');
  finalPatch.width = targetW;
  finalPatch.height = targetH;
  const patchCtx = finalPatch.getContext('2d', { willReadFrequently: true });
  if (!patchCtx) return false;
  patchCtx.imageSmoothingEnabled = true;
  patchCtx.imageSmoothingQuality = 'high';
  patchCtx.drawImage(curCanvas, 0, 0, targetW, targetH);

  // 3. Alpha-aware unsharp mask & edge clarity enhancement
  try {
    const imgData = patchCtx.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;
    const copy = new Uint8ClampedArray(d);
    const sharpAmount = cropW < 120 ? 0.78 : 0.58;
    const contrastBoost = 1.07;

    for (let y = 1; y < targetH - 1; y++) {
      for (let x = 1; x < targetW - 1; x++) {
        const idx = (y * targetW + x) * 4;
        const aC = copy[idx + 3];
        if (aC < 4) continue;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let aSum = 0;
        let wSum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const weight = kx === 0 && ky === 0 ? 4 : kx === 0 || ky === 0 ? 2 : 1;
            const nIdx = ((y + ky) * targetW + (x + kx)) * 4;
            const nA = copy[nIdx + 3];
            if (nA > 0) {
              const effW = weight * (nA / 255);
              rSum += copy[nIdx] * effW;
              gSum += copy[nIdx + 1] * effW;
              bSum += copy[nIdx + 2] * effW;
              wSum += effW;
            }
            aSum += nA * weight;
          }
        }

        if (wSum > 0.001) {
          const blurR = rSum / wSum;
          const blurG = gSum / wSum;
          const blurB = bSum / wSum;

          const rSharp = copy[idx] + (copy[idx] - blurR) * sharpAmount;
          const gSharp = copy[idx + 1] + (copy[idx + 1] - blurG) * sharpAmount;
          const bSharp = copy[idx + 2] + (copy[idx + 2] - blurB) * sharpAmount;

          d[idx] = Math.max(0, Math.min(255, (rSharp - 128) * contrastBoost + 128));
          d[idx + 1] = Math.max(0, Math.min(255, (gSharp - 128) * contrastBoost + 128));
          d[idx + 2] = Math.max(0, Math.min(255, (bSharp - 128) * contrastBoost + 128));
        }

        // Gentle alpha edge crisping to remove soft bilinear fringe
        const blurA = aSum / 16;
        const sharpA = aC + (aC - blurA) * 0.42;
        d[idx + 3] = Math.max(0, Math.min(255, sharpA));
      }
    }
    patchCtx.putImageData(imgData, 0, 0);
  } catch {
    // Keep smoothly upscaled patch if pixel access fails
  }

  // 4. Composite onto warm porcelain beauty studio backdrop
  ctx.clearRect(0, 0, outW, outH);
  const bgGrad = ctx.createRadialGradient(
    outW * 0.48,
    outH * 0.42,
    outW * 0.06,
    outW * 0.5,
    outH * 0.5,
    outW * 0.68,
  );
  bgGrad.addColorStop(0, '#FCF8F2');
  bgGrad.addColorStop(0.62, '#F4EAE0');
  bgGrad.addColorStop(1, '#E9DBCC');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, outW, outH);

  // Soft vanity studio spotlight ring behind the cosmetic swatch
  const haloGrad = ctx.createRadialGradient(
    outW * 0.5,
    outH * 0.5,
    outW * 0.04,
    outW * 0.5,
    outH * 0.5,
    outW * 0.4,
  );
  haloGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  haloGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(0, 0, outW, outH);

  const drawX = Math.round((outW - targetW) * 0.5);
  const drawY = Math.round((outH - targetH) * 0.5);
  ctx.save();
  ctx.shadowColor = 'rgba(42, 26, 18, 0.16)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(finalPatch, drawX, drawY, targetW, targetH);
  ctx.restore();

  return true;
}

const HdBeautyStudioPreviewCanvas: React.FC<{
  imageUrl?: string;
  flipY?: boolean;
  alt: string;
  wardrobeItem?: WardrobeCatalogItem | null;
}> = ({ imageUrl, flipY = false, alt, wardrobeItem }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackToImg, setFallbackToImg] = useState<boolean>(false);

  const isProceduralBeauty = Boolean(
    !imageUrl &&
      wardrobeItem &&
      ((wardrobeItem.slot === 'face_eyes' && wardrobeItem.eyeStyle) ||
        (wardrobeItem.slot === 'face_brows' && wardrobeItem.browStyle) ||
        (wardrobeItem.slot === 'face_lips' && wardrobeItem.lipStyle) ||
        wardrobeItem.slot === 'face_nose'),
  );

  useEffect(() => {
    setFallbackToImg(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    if (isProceduralBeauty && wardrobeItem) {
      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createRadialGradient(w * 0.45, h * 0.36, 20, w * 0.5, h * 0.5, w * 0.64);
      bg.addColorStop(0, '#F6DEC9');
      bg.addColorStop(0.7, '#E8C5AA');
      bg.addColorStop(1, '#D7AC8E');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.shadowColor = 'rgba(42, 26, 18, 0.14)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      if (wardrobeItem.slot === 'face_eyes' && wardrobeItem.eyeStyle) {
        ctx.translate(w * 0.5, h * 0.51);
        drawStylizedEyeOnCanvas(ctx, w * 0.36, h * 0.175, wardrobeItem.eyeStyle);
      } else if (wardrobeItem.slot === 'face_brows' && wardrobeItem.browStyle) {
        ctx.translate(w * 0.5, h * 0.55);
        drawStylizedEyebrowOnCanvas(ctx, w * 0.37, h * 0.115, wardrobeItem.browStyle);
      } else if (wardrobeItem.slot === 'face_lips' && wardrobeItem.lipStyle) {
        ctx.translate(w * 0.5, h * 0.52);
        drawStylizedLipsOnCanvas(ctx, w * 0.33, h * 0.165, wardrobeItem.lipStyle);
      } else if (wardrobeItem.slot === 'face_nose') {
        ctx.translate(w * 0.5, h * 0.5);
        drawStylizedNoseOnCanvas(ctx, w * 0.34, h * 0.38, wardrobeItem.id, [233, 197, 171], true);
      }
      ctx.restore();
      return;
    }

    if (!imageUrl) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const ok = renderCrispBeautyOverlayToCanvas(canvasRef.current, img, flipY);
      if (!ok) setFallbackToImg(true);
    };
    img.onerror = () => {
      if (!cancelled) setFallbackToImg(true);
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, flipY, isProceduralBeauty, wardrobeItem]);

  if (fallbackToImg && imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        className={`absolute inset-0 w-full h-full object-contain p-5 ${flipY ? 'scale-y-[-1]' : ''}`}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={512}
      height={512}
      aria-label={alt}
      className="absolute inset-0 w-full h-full object-contain"
    />
  );
};

export const ShopProduct3DTurntable: React.FC<ShopProduct3DTurntableProps> = ({
  archetype,
  primaryHex,
  secondaryHex,
  accentHex,
  stageBgHex,
  previewGlbPath,
  previewFurnitureId,
  previewScooterKind,
  previewCafeFoodId,
  previewGiftKind,
  previewMotionItemId,
  previewImageUrl,
  previewThumbFlipY,
  previewImageAlt,
  previewBeautyWardrobeItem,
  canTryOnAvatar = false,
  isTryingOnAvatar = false,
  onToggleTryOnAvatar,
  heightClassName = 'h-[290px] sm:h-[315px]',
}) => {
  const isProceduralBeautyPreview = Boolean(
    !previewImageUrl &&
      previewBeautyWardrobeItem &&
      ((previewBeautyWardrobeItem.slot === 'face_eyes' && previewBeautyWardrobeItem.eyeStyle) ||
        (previewBeautyWardrobeItem.slot === 'face_brows' && previewBeautyWardrobeItem.browStyle) ||
        (previewBeautyWardrobeItem.slot === 'face_lips' && previewBeautyWardrobeItem.lipStyle) ||
        previewBeautyWardrobeItem.slot === 'face_nose'),
  );
  const isImageOnlyMode = Boolean(
    (previewImageUrl || isProceduralBeautyPreview) &&
      !previewGlbPath &&
      !previewFurnitureId &&
      !previewScooterKind &&
      !previewCafeFoodId &&
      !previewGiftKind &&
      !previewMotionItemId,
  );
  const mountRef = useRef<HTMLDivElement | null>(null);
  const matsRef = useRef<DynamicTurntableMaterials | null>(null);
  const rebuildModelRef = useRef<
    | ((opts: {
        archetype: StoreProduct3DArchetype;
        glbPath?: string;
        furnitureId?: string;
        scooterKind?: 'electric_scooter_bike' | 'push_kick_scooter';
        cafeFoodId?: CafeMenuItemId;
        giftKind?: CentralPlazaGiftPreviewKind;
        motionItemId?: string;
      }) => void)
    | null
  >(null);

  useEffect(() => {
    if (isImageOnlyMode) return;
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0.38, 3.35);
    camera.lookAt(0, -0.06, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    registerGltfDecoderRenderer(renderer);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const updateSize = () => {
      const w = Math.max(200, container.clientWidth || 320);
      const h = Math.max(200, container.clientHeight || 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateSize();
    container.innerHTML = '';
    renderer.domElement.className = 'w-full h-full block cursor-grab active:cursor-grabbing';
    container.appendChild(renderer.domElement);

    // Studio PMREM environment map for glossy glazes, porcelain, glass & brushed brass
    const pmremGen = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGen.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGen.dispose();

    // Warm / cool studio 3-point lighting rig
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

    // Soft radial contact shadow plane beneath turntable
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(38, 26, 16, 0.34)');
      grad.addColorStop(0.55, 'rgba(38, 26, 16, 0.14)');
      grad.addColorStop(1, 'rgba(38, 26, 16, 0.0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(1.65, 1.65);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.87;
    scene.add(shadowMesh);

    const mats: DynamicTurntableMaterials = {
      primaryMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color(primaryHex),
        roughness: 0.42,
        metalness: 0.14,
      }),
      secondaryMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color(secondaryHex),
        roughness: 0.35,
        metalness: 0.25,
      }),
      accentMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentHex),
        roughness: 0.26,
        metalness: 0.45,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 0.12,
      }),
      woodMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8A562E'),
        roughness: 0.52,
        metalness: 0.08,
      }),
      brassMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#D5AA4E'),
        roughness: 0.24,
        metalness: 0.78,
      }),
      darkMetalMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1E2128'),
        roughness: 0.38,
        metalness: 0.42,
      }),
      screenGlowMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#E8F5FF'),
        emissive: new THREE.Color('#BCE3FF'),
        emissiveIntensity: 0.45,
        roughness: 0.18,
      }),
    };
    matsRef.current = mats;

    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    const meshDisposables: Array<{ dispose: () => void }> = [];
    let activeMotionHandle: LiveMotionSilhouetteHandle | null = null;
    let isShowingOutfitGlb = false;
    let loadSeq = 0;
    const clearMeshes = () => {
      if (activeMotionHandle) {
        activeMotionHandle.dispose();
        activeMotionHandle = null;
      }
      isShowingOutfitGlb = false;
      shadowMesh.position.y = -0.87;
      shadowMesh.scale.setScalar(1);
      camera.position.set(0, 0.38, 3.35);
      camera.lookAt(0, -0.06, 0);
      turntableGroup.clear();
      for (const d of meshDisposables) d.dispose();
      meshDisposables.length = 0;
    };

    const buildModel = (opts: {
      archetype: StoreProduct3DArchetype;
      glbPath?: string;
      furnitureId?: string;
      scooterKind?: 'electric_scooter_bike' | 'push_kick_scooter';
      cafeFoodId?: CafeMenuItemId;
      giftKind?: CentralPlazaGiftPreviewKind;
      motionItemId?: string;
    }) => {
      const seq = ++loadSeq;
      if (opts.motionItemId) {
        void createLiveMotionSilhouettePreview(opts.motionItemId, isSoftwareGl).then((handle) => {
          if (seq !== loadSeq) {
            handle?.dispose();
            return;
          }
          clearMeshes();
          if (!handle) {
            populateArchetypeMesh(turntableGroup, opts.archetype, mats, meshDisposables);
            return;
          }
          activeMotionHandle = handle;
          turntableGroup.add(handle.group);
          if (!isDragging) {
            targetYaw = -0.22;
            currentYaw = -0.22;
          }
        });
        return;
      }

      clearMeshes();

      if (opts.giftKind) {
        try {
          const built = buildSpecialGiftShowcase3D(opts.giftKind);
          for (const d of built.disposables) meshDisposables.push(d);
          turntableGroup.add(fitObjectIntoTurntableStage(built.group, 1.58));
          return;
        } catch {
          // fall back to procedural archetype below
        }
      }

      if (opts.cafeFoodId) {
        try {
          const built = buildCafeFoodShowcase3D(opts.cafeFoodId);
          for (const d of built.disposables) meshDisposables.push(d);
          turntableGroup.add(fitObjectIntoTurntableStage(built.group, 1.56));
          return;
        } catch {
          try {
            const foodRoot = createCafeFoodPropMesh(opts.cafeFoodId);
            foodRoot.traverse((node) => {
              const mesh = node as THREE.Mesh;
              if (mesh.isMesh && mesh.geometry) meshDisposables.push(mesh.geometry);
            });
            turntableGroup.add(fitObjectIntoTurntableStage(foodRoot, 1.48));
            return;
          } catch {
            // fall back to procedural archetype below
          }
        }
      }

      if (opts.scooterKind) {
        const scooterRoot =
          opts.scooterKind === 'electric_scooter_bike'
            ? createElectricScooterBike3D({
                parked: true,
                steerAngleRad: -0.14,
                includeContactShadow: false,
              }).root
            : createPushKickScooter3D({
                parked: true,
                folded: false,
                steerAngleRad: -0.16,
                includeContactShadow: false,
              }).root;
        scooterRoot.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh && mesh.geometry) meshDisposables.push(mesh.geometry);
        });
        turntableGroup.add(fitObjectIntoTurntableStage(scooterRoot, 1.72));
        return;
      }

      if (opts.furnitureId) {
        try {
          const furnRoot = buildOriginalCerriaCatalogFurnitureMesh(opts.furnitureId);
          furnRoot.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (mesh.isMesh && mesh.geometry) meshDisposables.push(mesh.geometry);
          });
          turntableGroup.add(fitObjectIntoTurntableStage(furnRoot, 1.56));
          return;
        } catch {
          // fall back to procedural archetype below
        }
      }

      if (opts.glbPath) {
        const isOutfitGlb = opts.glbPath.includes('/assets/outfit/');
        if (isOutfitGlb) {
          void loadModularApparelGltf(opts.glbPath).then((gltf) => {
            if (seq !== loadSeq) return;
            const built = gltf?.scene
              ? buildNormalizedOutfitTurntableGroup(gltf.scene, opts.glbPath!)
              : null;
            clearMeshes();
            if (!built) {
              populateArchetypeMesh(turntableGroup, opts.archetype, mats, meshDisposables);
              return;
            }
            isShowingOutfitGlb = true;
            shadowMesh.position.y = built.shadowY;
            shadowMesh.scale.setScalar(built.shadowScale);
            camera.position.set(0, built.cameraY, 3.35);
            camera.lookAt(0, -0.04, 0);
            if (!isDragging) {
              targetYaw = -0.24;
              currentYaw = -0.24;
              lastInteractMs = performance.now();
            }
            for (const d of built.disposables) meshDisposables.push(d);
            turntableGroup.add(built.group);
          });
          return;
        }

        void loadCachedDioramaBuildingGlb(opts.glbPath).then((template) => {
          if (seq !== loadSeq) return;
          if (!template) {
            clearMeshes();
            populateArchetypeMesh(turntableGroup, opts.archetype, mats, meshDisposables);
            return;
          }
          clearMeshes();
          const clone = SkeletonUtils.clone(template) as THREE.Group;
          const nodesToStrip: THREE.Object3D[] = [];
          clone.traverse((node) => {
            const n = node.name || '';
            if (
              /^Col_/i.test(n) ||
              /^Backdrop_/i.test(n) ||
              /SkyDome/i.test(n) ||
              /^Spring_Terrain/i.test(n) ||
              /^Spring_Tree_Cutouts/i.test(n)
            ) {
              nodesToStrip.push(node);
            }
          });
          for (const node of nodesToStrip) {
            node.parent?.remove(node);
          }
          turntableGroup.add(fitObjectIntoTurntableStage(clone, 1.7));
        });
        return;
      }

      const resolvedArchetype: StoreProduct3DArchetype = opts.giftKind
        ? opts.giftKind.includes('bouquet')
          ? 'flower_bouquet'
          : 'gift_box'
        : opts.archetype;
      populateArchetypeMesh(turntableGroup, resolvedArchetype, mats, meshDisposables);
    };

    let isDragging = false;
    let lastClientX = 0;
    let targetYaw = previewMotionItemId ? -0.22 : -0.32;
    let currentYaw = previewMotionItemId ? -0.22 : -0.32;
    let lastInteractMs = 0;

    buildModel({
      archetype,
      glbPath: previewGlbPath,
      furnitureId: previewFurnitureId,
      scooterKind: previewScooterKind,
      cafeFoodId: previewCafeFoodId,
      giftKind: previewGiftKind,
      motionItemId: previewMotionItemId,
    });
    rebuildModelRef.current = buildModel;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastClientX = e.clientX;
      lastInteractMs = performance.now();
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastClientX;
      lastClientX = e.clientX;
      targetYaw += dx * 0.014;
      lastInteractMs = performance.now();
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);

    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updateSize()) : null;
    resizeObs?.observe(container);

    let frameId = 0;
    let prevTime = performance.now();

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - prevTime) * 0.001));
      prevTime = now;

      if (activeMotionHandle) {
        activeMotionHandle.update(dt);
        if (!isDragging && now - lastInteractMs > 1600) {
          targetYaw += dt * 0.24;
        }
        currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 10, dt);
        turntableGroup.rotation.y = currentYaw;
        turntableGroup.position.y = 0;
      } else {
        if (!isDragging && now - lastInteractMs > 1200) {
          targetYaw += dt * 0.42;
        }
        currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 10, dt);
        turntableGroup.rotation.y = currentYaw;
        turntableGroup.position.y = Math.sin(now * 0.0022) * 0.025;
      }

      if (isShowingOutfitGlb || activeMotionHandle) {
        const vw = Math.max(200, container.clientWidth || 320);
        const vh = Math.max(200, container.clientHeight || 300);
        runWithStylizedCharShowcaseLighting(() => {
          setBlitzStylizedCharViewportSize(vw, vh);
          renderer.render(scene, camera);
        });
      } else {
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 75);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      loadSeq++;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObs?.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      clearMeshes();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      renderer.forceContextLoss();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      matsRef.current = null;
      rebuildModelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isImageOnlyMode]);

  // Rebuild geometry cleanly when product model or archetype switches
  useEffect(() => {
    if (isImageOnlyMode) return;
    rebuildModelRef.current?.({
      archetype,
      glbPath: previewGlbPath,
      furnitureId: previewFurnitureId,
      scooterKind: previewScooterKind,
      cafeFoodId: previewCafeFoodId,
      giftKind: previewGiftKind,
      motionItemId: previewMotionItemId,
    });
  }, [
    isImageOnlyMode,
    archetype,
    previewGlbPath,
    previewFurnitureId,
    previewScooterKind,
    previewCafeFoodId,
    previewGiftKind,
    previewMotionItemId,
  ]);

  // Real-time material swap when color variant pill changes
  useEffect(() => {
    const mats = matsRef.current;
    if (!mats) return;
    mats.primaryMat.color.set(primaryHex);
    mats.secondaryMat.color.set(secondaryHex);
    mats.accentMat.color.set(accentHex);
    mats.accentMat.emissive.set(accentHex);
  }, [primaryHex, secondaryHex, accentHex]);

  const renderFooterControl = (fallbackLabel: string) => {
    if (canTryOnAvatar && onToggleTryOnAvatar) {
      return (
        <button
          type="button"
          data-try-on-avatar-btn="true"
          onClick={(e) => {
            e.stopPropagation();
            onToggleTryOnAvatar();
          }}
          className={`mt-1.5 shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-extrabold tracking-wide uppercase flex items-center gap-1.5 border shadow-xs transition-all cursor-pointer active:scale-95 ${
            isTryingOnAvatar
              ? 'bg-[#16A34A] text-white border-[#16A34A] hover:opacity-95'
              : 'bg-white/95 text-[#231812] border-[#7E6D5E]/35 hover:bg-[#231812] hover:text-[#FAF6F0] hover:border-[#231812]'
          }`}
          title={
            isTryingOnAvatar
              ? 'Currently equipped on the 3D Avatar preview — click to remove'
              : 'Try this item on the 3D Avatar in the left preview column'
          }
        >
          {isTryingOnAvatar ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
              <span>Trying On · Remove</span>
            </>
          ) : (
            <>
              <Shirt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Try on Avatar</span>
            </>
          )}
        </button>
      );
    }
    return (
      <p className="mt-1 shrink-0 text-[11.5px] font-medium tracking-wide text-[#7E6D5E] pointer-events-none">
        {fallbackLabel}
      </p>
    );
  };

  if (isImageOnlyMode && (previewImageUrl || isProceduralBeautyPreview)) {
    const isBeautyPreview =
      isProceduralBeautyPreview ||
      Boolean(previewThumbFlipY) ||
      Boolean(previewImageUrl && previewImageUrl.includes('/assets/beauty/'));
    return (
      <div
        key="image-preview-stage"
        className={`relative w-full ${heightClassName} rounded-[24px] flex flex-col items-center justify-between p-4 overflow-hidden select-none`}
        style={{ backgroundColor: stageBgHex }}
      >
        <div
          className={`relative w-full flex-1 min-h-0 rounded-[18px] overflow-hidden border border-black/10 ${
            isBeautyPreview ? 'bg-[#F4EAE0]' : 'bg-black/5'
          }`}
        >
          {isBeautyPreview ? (
            <HdBeautyStudioPreviewCanvas
              imageUrl={previewImageUrl}
              flipY={Boolean(previewThumbFlipY)}
              alt={previewImageAlt || 'Beauty studio preview'}
              wardrobeItem={previewBeautyWardrobeItem}
            />
          ) : (
            <img
              src={previewImageUrl}
              alt={previewImageAlt || 'Product preview'}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
        </div>
        {renderFooterControl(isBeautyPreview ? 'Studio Beauty Preview' : 'Architectural Preview')}
      </div>
    );
  }

  return (
    <div
      key="webgl-turntable-stage"
      className={`relative w-full ${heightClassName} rounded-[24px] flex flex-col items-center justify-between p-4 overflow-hidden select-none`}
      style={{ backgroundColor: stageBgHex }}
    >
      <div ref={mountRef} className="w-full flex-1 min-h-0" />
      {renderFooterControl('‹ drag to rotate ›')}
    </div>
  );
};

// Module-level GLB template cache so switching between Home and Shop tabs is instant (0 re-downloads)
const dioramaGltfLoader = wireGltfDecoders(new GLTFLoader());
const dioramaGlbTemplateCache = new Map<string, Promise<THREE.Group | null>>();
const dioramaGlbResolvedCache = new Map<string, THREE.Group>();

function loadCachedDioramaBuildingGlb(glbPath: string): Promise<THREE.Group | null> {
  const resolved = dioramaGlbResolvedCache.get(glbPath);
  if (resolved) return Promise.resolve(resolved);
  const existing = dioramaGlbTemplateCache.get(glbPath);
  if (existing) return existing;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null);
      return;
    }
    dioramaGltfLoader.load(
      glbPath,
      (gltf) => {
        const root = gltf.scene;
        closeGlowStudioSalonEntryDoor(root);
        root.updateMatrixWorld(true);
        // Normalize & center building footprint at origin (y = 0 at base)
        const box = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 1);
        const normScale = 2.05 / maxDim;

        const wrapper = new THREE.Group();
        root.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        root.scale.setScalar(normScale);
        wrapper.add(root);
        dioramaGlbResolvedCache.set(glbPath, wrapper);
        resolve(wrapper);
      },
      undefined,
      () => {
        dioramaGlbTemplateCache.delete(glbPath);
        resolve(null);
      },
    );
  });

  dioramaGlbTemplateCache.set(glbPath, promise);
  return promise;
}

function createEditorialBillboardTexture(
  brandName: string,
  brandCategory: string,
  accentHex: string,
  formId: ShopBuildingFormId,
  footerTagline?: string,
  bannerTheme?: ShopBillboardBannerTheme,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  renderShopBillboardBannerCanvas(canvas, {
    brandName,
    brandCategory,
    footerTagline,
    accentHex,
    bannerTheme,
    formId,
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedWestPlazaArcadeTemplate: THREE.Group | null = null;
let cachedBeachfrontHarborBarTemplate: THREE.Group | null = null;

/**
 * Miniature 3D Diorama using Kai's EXACT real in-game `BeachsideJuiceAndCoconutKiosk`
 * + neighboring `SurfboardRentalRackDisplay` from `cerriaCoastalBeachBuilder.ts`
 * (same pattern as Hana's `buildPlazaCommercialArcade3D`).
 */
function getCachedBeachfrontHarborBarTemplate(): THREE.Group {
  if (cachedBeachfrontHarborBarTemplate) return cachedBeachfrontHarborBarTemplate;

  const kioskDiorama = buildKaiBeachfrontKioskDiorama3D();
  kioskDiorama.position.set(0, 0, 0);
  kioskDiorama.rotation.set(0, 0, 0);

  const normalizedWrapper = new THREE.Group();
  normalizedWrapper.add(kioskDiorama);
  normalizedWrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(kioskDiorama);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Fit Kai's real Beach Bar + Surfboard Rack cleanly onto the 3.35m editorial stage
  const maxSpan = Math.max(size.x, size.z, 1);
  const scale = 3.35 / maxSpan;
  kioskDiorama.scale.setScalar(scale);
  kioskDiorama.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );
  normalizedWrapper.updateMatrixWorld(true);

  cachedBeachfrontHarborBarTemplate = normalizedWrapper;
  return normalizedWrapper;
}

function createSimpleMitredStripGeo(
  pts: [number, number][],
  width: number,
  height: number,
): THREE.BufferGeometry {
  if (pts.length < 2) return new THREE.BoxGeometry(width, height, width);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const spanX = Math.max(width, maxX - minX + width);
  const spanZ = Math.max(width, maxZ - minZ + width);
  const geo = new THREE.BoxGeometry(spanX, height, spanZ);
  geo.translate((minX + maxX) * 0.5, height * 0.5, (minZ + maxZ) * 0.5);
  return geo;
}

function getCachedWestPlazaArcadeTemplate(): THREE.Group {
  if (cachedWestPlazaArcadeTemplate) return cachedWestPlazaArcadeTemplate;

  const tempParent = new THREE.Group();
  const sharedClearGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    metalness: 0.08,
  });

  const arcadeGrp = buildPlazaCommercialArcade3D({
    westPlantGroup: tempParent,
    isSoftwareGl: true,
    sharedClearGlassMat,
    createMitredPolylineStripGeometry: createSimpleMitredStripGeo,
    addLobbyPart: (parent, geo, colorHex, pos, rot = [0, 0, 0], _stroke, tex, bumpScale) => {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tex ?? null,
        bumpMap: tex && bumpScale ? tex : null,
        bumpScale: bumpScale ? Math.min(0.06, bumpScale * 0.02) : 0,
        roughness: 0.62,
        metalness: 0.06,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(mesh);
      return mesh;
    },
    createBlitzStrokeMesh: () => null,
    textures: {},
  });

  // Reset world offset and orient the 3-bay storefront facade toward +Z camera
  arcadeGrp.position.set(0, 0, 0);
  arcadeGrp.rotation.set(0, 0, 0);

  const normalizedWrapper = new THREE.Group();
  normalizedWrapper.add(arcadeGrp);
  normalizedWrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(arcadeGrp);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Fit wide 3-bay arcade boldly across the editorial diorama stage
  const maxSpan = Math.max(size.x, size.z, 1);
  const targetSpan = 3.25;
  const scale = targetSpan / maxSpan;

  arcadeGrp.scale.setScalar(scale);
  arcadeGrp.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );
  normalizedWrapper.updateMatrixWorld(true);

  cachedWestPlazaArcadeTemplate = normalizedWrapper;
  return normalizedWrapper;
}

let cachedCentralPlazaTrioPromise: Promise<THREE.Group | null> | null = null;
let cachedCentralPlazaTrioResolved: THREE.Group | null = null;

function loadCachedCentralPlazaTrioTemplate(): Promise<THREE.Group | null> {
  if (cachedCentralPlazaTrioResolved) return Promise.resolve(cachedCentralPlazaTrioResolved);
  if (cachedCentralPlazaTrioPromise) return cachedCentralPlazaTrioPromise;

  cachedCentralPlazaTrioPromise = Promise.all([
    loadCachedDioramaBuildingGlb(GLOW_STUDIO_SALON_GLB_PATH),
    loadCachedDioramaBuildingGlb(BITES_SIPS_PAVILION_GLB_PATH),
    loadCachedDioramaBuildingGlb(VINTAGE_CAFE_GLB_PATH),
  ]).then(([glowTpl, bitesTpl, redTpl]) => {
    if (!glowTpl && !bitesTpl && !redTpl) {
      cachedCentralPlazaTrioPromise = null;
      return null;
    }

    const trio = new THREE.Group();
    const fitSubBuilding = (
      tpl: THREE.Group | null,
      targetWidth: number,
      posX: number,
      posZ: number,
    ) => {
      if (!tpl) return;
      const clone = tpl.clone(true);
      clone.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(clone);
      const s = new THREE.Vector3();
      const c = new THREE.Vector3();
      b.getSize(s);
      b.getCenter(c);
      const widthScale = targetWidth / Math.max(s.x, 0.25);
      clone.scale.multiplyScalar(widthScale);
      clone.position.set(
        posX - c.x * widthScale,
        -b.min.y * widthScale + 0.04,
        posZ - c.z * widthScale,
      );
      trio.add(clone);
    };

    // Place the 3 iconic Central Plaza facades side-by-side facing +Z:
    // Left: Glow Studio | Center: Cerria Bites & Sips | Right: Red Studio Building
    fitSubBuilding(glowTpl, 1.04, -1.16, 0.04);
    fitSubBuilding(bitesTpl, 1.08, 0.0, 0.06);
    fitSubBuilding(redTpl, 1.02, 1.14, -0.02);

    // Subtle terrazzo promenade strip linking all three buildings cleanly
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#EAE2D6',
      roughness: 0.78,
      metalness: 0.04,
    });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.05, 1.45), plinthMat);
    plinth.position.set(0, 0.025, 0.02);
    trio.add(plinth);

    const normalizedWrapper = new THREE.Group();
    normalizedWrapper.add(trio);
    normalizedWrapper.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(trio);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxSpan = Math.max(size.x, size.z, 1);
    const targetSpan = 3.25;
    const scale = targetSpan / maxSpan;
    trio.scale.setScalar(scale);
    trio.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    normalizedWrapper.updateMatrixWorld(true);

    cachedCentralPlazaTrioResolved = normalizedWrapper;
    return normalizedWrapper;
  });

  return cachedCentralPlazaTrioPromise;
}

// Persistent shared WebGLRenderer for the storefront building diorama so closing & reopening
// the catalog never recreates a WebGL2 context or recompiles building shaders.
let sharedDioramaRenderer: THREE.WebGLRenderer | null = null;

function acquireSharedDioramaRenderer(): THREE.WebGLRenderer {
  if (sharedDioramaRenderer) {
    const gl = sharedDioramaRenderer.getContext?.();
    if (gl && !gl.isContextLost?.()) {
      return sharedDioramaRenderer;
    }
    try {
      sharedDioramaRenderer.dispose();
    } catch {
      // ignore disposal error on lost context
    }
    sharedDioramaRenderer = null;
  }
  const r = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: true,
    powerPreference: 'high-performance',
  });
  registerGltfDecoderRenderer(r);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.18;
  r.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  sharedDioramaRenderer = r;
  return r;
}

let dioramaIdlePrewarmScheduled = false;

/**
 * Pre-builds the 3D district diorama templates & pre-compiles their shaders on the shared
 * diorama WebGLRenderer during browser idle slices so opening Hana/Nadia/Kai's catalog is instant.
 */
export function prewarmStorefrontDioramasInIdle(): void {
  if (dioramaIdlePrewarmScheduled || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  dioramaIdlePrewarmScheduled = true;

  const runIdle = (fn: () => void, delayMs: number) => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
    window.setTimeout(() => {
      if (typeof ric === 'function') {
        ric(fn, { timeout: 2500 });
      } else {
        fn();
      }
    }, delayMs);
  };

  // Slice 1: Pre-build Hana's West Plaza 3-bay arcade & pre-compile shaders on sharedDioramaRenderer
  runIdle(() => {
    try {
      const tpl = getCachedWestPlazaArcadeTemplate();
      const r = acquireSharedDioramaRenderer();
      const s = new THREE.Scene();
      s.add(new THREE.HemisphereLight(0xfffaf0, 0xd8cbb8, 1.45));
      const d = new THREE.DirectionalLight(0xfff4e0, 2.25);
      d.position.set(3.5, 5.2, 4.0);
      s.add(d);
      s.add(tpl);
      const cam = new THREE.PerspectiveCamera(28, 1.5, 0.1, 40);
      cam.position.set(0, 1.48, 6.45);
      cam.lookAt(0, 0.44, 0);
      r.compile(s, cam);
      s.remove(tpl);
    } catch {
      // Ignore pre-warm errors in headless environments
    }
  }, 1200);

  // Slice 2: Pre-build Kai's Beachfront Harbor Bar & start loading Central Plaza Trio GLBs
  runIdle(() => {
    try {
      getCachedBeachfrontHarborBarTemplate();
      void loadCachedCentralPlazaTrioTemplate();
    } catch {
      // Ignore pre-warm errors
    }
  }, 2600);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  prewarmStorefrontDioramasInIdle();
}

/**
 * Real 3D Building Diorama (`alpha: true` transparent background) using On-Demand Rendering.
 * Consumes 0% idle GPU/CPU once rendered, and smoothly orbits on pointer drag.
 */
export const ShopBuilding3DDiorama: React.FC<ShopBuilding3DDioramaProps> = ({
  formSpec,
  customGlbPath,
  customDioramaMode = 'lot_glb',
  brandName,
  brandCategory,
  footerTagline,
  bannerTheme,
  accentHex,
  billboardLogoUrl,
  compact = false,
  fullBleed = false,
  viewPreset = 'home',
  cornerAnchorRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const syncPoseTargetRef = useRef<((resetDrag: boolean) => void) | null>(null);
  const viewPresetRef = useRef<ShopBuildingDioramaViewPreset>(viewPreset);
  const cornerAnchorRefHolder = useRef<React.RefObject<HTMLDivElement | null> | undefined>(
    cornerAnchorRef,
  );
  cornerAnchorRefHolder.current = cornerAnchorRef;
  const billboardMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const billboardLogoUrlRef = useRef<string | null>(billboardLogoUrl);
  billboardLogoUrlRef.current = billboardLogoUrl;

  useLayoutEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const scene = new THREE.Scene();
    const isWestPlazaArcade = customDioramaMode === 'west_plaza_arcade';
    const isCentralPlazaTrio = customDioramaMode === 'central_plaza_trio';
    const isBeachfrontHarborBar = customDioramaMode === 'beachfront_harbor_bar';
    const isWideDistrictDiorama =
      isWestPlazaArcade || isCentralPlazaTrio || isBeachfrontHarborBar;
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
    if (fullBleed) {
      camera.position.set(0, 1.48, 6.45);
      camera.lookAt(0, 0.44, 0);
    } else if (isWideDistrictDiorama) {
      if (compact) {
        camera.position.set(0.48, 1.05, 4.35);
        camera.lookAt(0, 0.36, 0);
      } else {
        camera.position.set(0.42, 0.92, 3.65);
        camera.lookAt(0, 0.34, 0);
      }
    } else {
      camera.position.set(0.55, 1.32, 4.35);
      camera.lookAt(0, 0.88, 0);
    }

    const renderer = acquireSharedDioramaRenderer();

    const updateSize = () => {
      const w = Math.max(180, container.clientWidth || (fullBleed ? 1200 : compact ? 280 : 380));
      const h = Math.max(150, container.clientHeight || (fullBleed ? 760 : compact ? 205 : 300));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      renderer.setSize(w, h, false);
    };
    updateSize();
    container.innerHTML = '';
    renderer.domElement.className = 'w-full h-full block cursor-grab active:cursor-grabbing';
    container.appendChild(renderer.domElement);

    // Warm editorial studio lighting rig
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0xd8cbb8, 1.45);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 2.25);
    sun.position.set(3.5, 5.2, 4.0);
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xe4f1ff, 0.95);
    fill.position.set(-3.4, 2.4, 2.6);
    scene.add(fill);

    const dioramaRoot = new THREE.Group();
    scene.add(dioramaRoot);

    // Soft radial contact shadow + miniature sidewalk plinth & vintage streetlamp
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 10, 64, 64, 62);
      grad.addColorStop(0, 'rgba(35, 24, 16, 0.30)');
      grad.addColorStop(0.65, 'rgba(35, 24, 16, 0.12)');
      grad.addColorStop(1, 'rgba(35, 24, 16, 0.0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(
      isWideDistrictDiorama ? 3.55 : 3.1,
      isWideDistrictDiorama ? 1.85 : 2.6,
    );
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.01;
    dioramaRoot.add(shadowMesh);

    // Miniature vintage streetlamp next to building (matches video diorama charm)
    const lampPoleGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.72, 10);
    const lampPoleMat = new THREE.MeshStandardMaterial({
      color: '#1F1B18',
      roughness: 0.4,
      metalness: 0.6,
    });
    const lampPole = new THREE.Mesh(lampPoleGeo, lampPoleMat);
    lampPole.position.set(1.28, 0.36, 0.78);
    lampPole.visible = !isWideDistrictDiorama;
    dioramaRoot.add(lampPole);

    const lampCapGeo = new THREE.ConeGeometry(0.085, 0.06, 12);
    const lampCap = new THREE.Mesh(lampCapGeo, lampPoleMat);
    lampCap.position.set(1.28, 0.74, 0.78);
    lampCap.visible = !isWideDistrictDiorama;
    dioramaRoot.add(lampCap);

    const lampBulbGeo = new THREE.SphereGeometry(0.042, 10, 10);
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#FFF3C4' });
    const lampBulb = new THREE.Mesh(lampBulbGeo, lampBulbMat);
    lampBulb.position.set(1.28, 0.7, 0.78);
    lampBulb.visible = !isWideDistrictDiorama;
    dioramaRoot.add(lampBulb);

    const projectNdcToPlaneZ0 = (ndcX: number, ndcY: number) => {
      _dioramaUnprojVec.set(ndcX, ndcY, 0.5).unproject(camera);
      _dioramaRayDir.copy(_dioramaUnprojVec).sub(camera.position);
      const t = Math.abs(_dioramaRayDir.z) > 1e-5 ? -camera.position.z / _dioramaRayDir.z : 1;
      return {
        x: camera.position.x + _dioramaRayDir.x * t,
        y: camera.position.y + _dioramaRayDir.y * t,
      };
    };

    const resolveTargetPose = (preset: ShopBuildingDioramaViewPreset) => {
      if (!fullBleed) {
        return {
          x: 0,
          y: 0,
          scale: 1,
          baseYaw: isWideDistrictDiorama ? -0.22 : -0.14,
        };
      }

      const centerOffsetY = isCentralPlazaTrio
        ? 0.62
        : isBeachfrontHarborBar
          ? 0.56
          : isWestPlazaArcade
            ? 0.5
            : 1.04;
      const rightEdge = projectNdcToPlaneZ0(1, 0);
      const leftEdge = projectNdcToPlaneZ0(-1, 0);
      const topEdge = projectNdcToPlaneZ0(0, 1);
      const bottomEdge = projectNdcToPlaneZ0(0, -1);
      const visibleWorldW = Math.max(0.5, rightEdge.x - leftEdge.x);
      const visibleWorldH = Math.max(0.5, topEdge.y - bottomEdge.y);

      if (preset === 'shop_corner') {
        let ndcX = -0.64;
        let ndcY = -0.5;
        let scale = isWideDistrictDiorama ? 0.44 : 0.4;

        const anchorEl = cornerAnchorRefHolder.current?.current;
        if (anchorEl) {
          const contRect = container.getBoundingClientRect();
          const anchorRect = anchorEl.getBoundingClientRect();
          if (
            contRect.width > 120 &&
            contRect.height > 120 &&
            anchorRect.width > 40 &&
            anchorRect.height > 40
          ) {
            const cx = anchorRect.left + anchorRect.width * 0.5;
            const cy = anchorRect.top + anchorRect.height * 0.5;
            ndcX = ((cx - contRect.left) / contRect.width) * 2 - 1;
            ndcY = 1 - ((cy - contRect.top) / contRect.height) * 2;
            const anchorWorldW = (anchorRect.width / contRect.width) * visibleWorldW;
            const anchorWorldH = (anchorRect.height / contRect.height) * visibleWorldH;
            if (isWideDistrictDiorama) {
              const fit = Math.min((anchorWorldW * 0.96) / 3.25, (anchorWorldH * 0.92) / 1.15);
              scale = Math.max(0.32, Math.min(0.56, fit));
            } else {
              const fit = Math.min((anchorWorldW * 0.88) / 1.85, (anchorWorldH * 0.94) / 2.15);
              scale = Math.max(0.28, Math.min(0.54, fit));
            }
          }
        }

        const worldPt = projectNdcToPlaneZ0(ndcX, ndcY);
        return {
          x: worldPt.x,
          y: worldPt.y - centerOffsetY * scale,
          scale,
          baseYaw: isWideDistrictDiorama ? 0.16 : 0.14,
        };
      }

      if (preset === 'hidden') {
        const scale = isWideDistrictDiorama ? 0.62 : 0.52;
        const worldPt = projectNdcToPlaneZ0(-0.14, -0.2);
        return {
          x: worldPt.x,
          y: worldPt.y - centerOffsetY * scale,
          scale,
          baseYaw: isWideDistrictDiorama ? -0.22 : -0.18,
        };
      }

      // Default: 'home' hero center-left stage (unclipped, borderless behind side menus & cards)
      const scale = isCentralPlazaTrio
        ? 1.04
        : isBeachfrontHarborBar
          ? 1.06
          : isWestPlazaArcade
            ? 1.12
            : 0.88;
      const worldPt = projectNdcToPlaneZ0(-0.14, -0.04);
      return {
        x: worldPt.x,
        y: worldPt.y - centerOffsetY * scale,
        scale,
        baseYaw: isWideDistrictDiorama ? -0.22 : -0.18,
      };
    };

    const initialPose = resolveTargetPose(viewPresetRef.current);
    const clonedDisposables: Array<{ dispose: () => void }> = [];
    let attachedBuildingNode: THREE.Object3D | null = null;
    let currentX = initialPose.x;
    let targetX = initialPose.x;
    let currentY = initialPose.y;
    let targetY = initialPose.y;
    let currentScale = initialPose.scale;
    let targetScale = initialPose.scale;
    let currentBaseYaw = initialPose.baseYaw;
    let targetBaseYaw = initialPose.baseYaw;
    let currentDragYaw = 0;
    let targetDragYaw = 0;

    let isDragging = false;
    let lastX = 0;
    let frameId = 0;
    let timerId = 0;
    let lastTickMs = performance.now();

    const applyTransformAndRender = () => {
      if (disposed) return;
      dioramaRoot.position.set(currentX, currentY, 0);
      dioramaRoot.scale.setScalar(currentScale);
      dioramaRoot.rotation.y = currentBaseYaw + currentDragYaw;
      renderer.render(scene, camera);
    };

    const afterSoftwareDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    };

    const scheduleNextFrame = (cb: () => void) => {
      if (disposed) return;
      if (isSoftwareGl) {
        afterSoftwareDraw(cb);
      } else {
        frameId = window.requestAnimationFrame(cb);
      }
    };

    const stepMotion = () => {
      frameId = 0;
      timerId = 0;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTickMs) / 1000));
      lastTickMs = now;

      const posLambda = isSoftwareGl ? 10.5 : 7.5;
      const yawLambda = isSoftwareGl ? 11.5 : 8.5;

      currentX = THREE.MathUtils.damp(currentX, targetX, posLambda, dt);
      currentY = THREE.MathUtils.damp(currentY, targetY, posLambda, dt);
      currentScale = THREE.MathUtils.damp(currentScale, targetScale, posLambda, dt);
      currentBaseYaw = THREE.MathUtils.damp(currentBaseYaw, targetBaseYaw, yawLambda, dt);
      currentDragYaw = THREE.MathUtils.damp(currentDragYaw, targetDragYaw, yawLambda, dt);

      const remaining =
        Math.abs(targetX - currentX) +
        Math.abs(targetY - currentY) +
        Math.abs(targetScale - currentScale) +
        Math.abs(targetBaseYaw - currentBaseYaw) +
        Math.abs(targetDragYaw - currentDragYaw);

      if (remaining > 0.0018 || isDragging) {
        applyTransformAndRender();
        scheduleNextFrame(stepMotion);
      } else {
        currentX = targetX;
        currentY = targetY;
        currentScale = targetScale;
        currentBaseYaw = targetBaseYaw;
        currentDragYaw = targetDragYaw;
        applyTransformAndRender();
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (!frameId && !timerId) {
        lastTickMs = performance.now();
        frameId = window.requestAnimationFrame(stepMotion);
      }
    };
    requestRenderRef.current = requestRender;

    const syncPoseTarget = (resetDrag: boolean) => {
      if (disposed) return;
      const next = resolveTargetPose(viewPresetRef.current);
      targetX = next.x;
      targetY = next.y;
      targetScale = next.scale;
      targetBaseYaw = next.baseYaw;
      if (resetDrag) {
        targetDragYaw = 0;
      }
      requestRender();
    };
    syncPoseTargetRef.current = syncPoseTarget;

    const attachLotGlbTemplate = (template: THREE.Group) => {
      if (disposed) return;
      const instance = template.clone(true);
      const bMats: THREE.MeshStandardMaterial[] = [];

      const defaultBoardTex = createEditorialBillboardTexture(
        brandName,
        brandCategory,
        accentHex,
        formSpec.id,
        footerTagline,
        bannerTheme,
      );
      clonedDisposables.push(defaultBoardTex);

      instance.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
          | THREE.MeshStandardMaterial
          | undefined;
        if (!rawMat) return;

        const meshName = mesh.name || '';
        const matName = rawMat.name || '';
        const combined = `${meshName} ${matName}`;

        if (
          meshName === SHOP_BILLBOARD_MESH_SPEC.meshName ||
          matName === SHOP_BILLBOARD_MESH_SPEC.materialName
        ) {
          if (!customGlbPath) {
            const rawQuad = SHOP_BILLBOARD_RAW_QUAD_BY_FORM[formSpec.id];
            const fittedGeo = new THREE.PlaneGeometry(rawQuad.width, rawQuad.height);
            clonedDisposables.push(fittedGeo);
            mesh.geometry = fittedGeo;
            mesh.position.set(rawQuad.centerX, rawQuad.centerY, rawQuad.frontZ);
          }
          const boardMat = new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            map: defaultBoardTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: defaultBoardTex,
            emissiveIntensity: 0.62,
            roughness: 0.35,
            metalness: 0.02,
          });
          clonedDisposables.push(boardMat);
          mesh.material = boardMat;
          bMats.push(boardMat);
          return;
        }

        // Warm golden window interior glow just like the video diorama
        if (/upper_window_interior|glass_upper_window|glass_window_upper|glass_storefront_clear|clear_glass/i.test(combined)) {
          const glowMat = rawMat.clone();
          glowMat.color.set('#FFF3D1');
          if ('emissive' in glowMat) {
            glowMat.emissive.set('#FFE4A3');
            glowMat.emissiveIntensity = 0.55;
          }
          glowMat.roughness = 0.2;
          clonedDisposables.push(glowMat);
          mesh.material = glowMat;
        }
      });

      billboardMatsRef.current = bMats;
      attachedBuildingNode = instance;
      dioramaRoot.add(instance);
      applyTransformAndRender();

      // If a custom billboard image/banner was already active before GLB finished loading, apply it immediately
      const activeLogoUrl = billboardLogoUrlRef.current;
      if (activeLogoUrl && bMats.length > 0) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(
          activeLogoUrl,
          (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            clonedDisposables.push(tex);
            for (const m of bMats) {
              m.map = tex;
              m.emissiveMap = tex;
              m.needsUpdate = true;
            }
            requestRender();
          },
          undefined,
          () => {
            // Keep editorial canvas billboard on failure
          },
        );
      }
    };

    if (isWestPlazaArcade) {
      // Attach cached template directly without deep-cloning 500+ meshes so compiled WebGL buffers/shaders are reused immediately
      const template = getCachedWestPlazaArcadeTemplate();
      billboardMatsRef.current = [];
      attachedBuildingNode = template;
      dioramaRoot.add(template);
      applyTransformAndRender();
    } else if (isBeachfrontHarborBar) {
      const template = getCachedBeachfrontHarborBarTemplate();
      billboardMatsRef.current = [];
      attachedBuildingNode = template;
      dioramaRoot.add(template);
      applyTransformAndRender();
    } else if (isCentralPlazaTrio) {
      if (cachedCentralPlazaTrioResolved) {
        billboardMatsRef.current = [];
        attachedBuildingNode = cachedCentralPlazaTrioResolved;
        dioramaRoot.add(cachedCentralPlazaTrioResolved);
        applyTransformAndRender();
      } else {
        void loadCachedCentralPlazaTrioTemplate().then((template) => {
          if (disposed || !template) return;
          billboardMatsRef.current = [];
          attachedBuildingNode = template;
          dioramaRoot.add(template);
          applyTransformAndRender();
        });
      }
    } else {
      // Load cached 3D Shop Building GLB (synchronously if already resolved, else async)
      const resolvedGlbPath = customGlbPath || formSpec.glbPath;
      const syncGlbTemplate = dioramaGlbResolvedCache.get(resolvedGlbPath);
      if (syncGlbTemplate) {
        attachLotGlbTemplate(syncGlbTemplate);
      } else {
        void loadCachedDioramaBuildingGlb(resolvedGlbPath).then((template) => {
          if (disposed || !template) return;
          attachLotGlbTemplate(template);
        });
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture?.(e.pointerId);
      requestRender();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetDragYaw = Math.max(-0.95, Math.min(0.95, targetDragYaw + dx * 0.012));
      requestRender();
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      requestRender();
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);

    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updateSize();
            syncPoseTarget(false);
          })
        : null;
    resizeObs?.observe(container);

    return () => {
      disposed = true;
      if (frameId) window.cancelAnimationFrame(frameId);
      if (timerId) window.clearTimeout(timerId);
      resizeObs?.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      if (attachedBuildingNode) {
        dioramaRoot.remove(attachedBuildingNode);
        attachedBuildingNode = null;
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      lampPoleGeo.dispose();
      lampPoleMat.dispose();
      lampCapGeo.dispose();
      lampBulbGeo.dispose();
      lampBulbMat.dispose();
      for (const d of clonedDisposables) d.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      requestRenderRef.current = null;
      syncPoseTargetRef.current = null;
      billboardMatsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formSpec.id, customGlbPath, customDioramaMode, compact, fullBleed]);

  // Smoothly glide 3D building pose when switching between Home <-> Shop <-> Hidden tabs
  useEffect(() => {
    viewPresetRef.current = viewPreset;
    syncPoseTargetRef.current?.(true);
    const rafId = window.requestAnimationFrame(() => {
      syncPoseTargetRef.current?.(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [viewPreset]);

  // Re-paint rooftop billboard texture on demand when brandName or custom logo URL changes
  useEffect(() => {
    const mats = billboardMatsRef.current;
    if (!mats || mats.length === 0) return;

    if (billboardLogoUrl) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        billboardLogoUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          for (const m of mats) {
            m.map = tex;
            m.emissiveMap = tex;
            m.needsUpdate = true;
          }
          requestRenderRef.current?.();
        },
        undefined,
        () => {
          // Ignore invalid URL and keep editorial canvas billboard
        },
      );
      return;
    }

    const editorialTex = createEditorialBillboardTexture(
      brandName,
      brandCategory,
      accentHex,
      formSpec.id,
      footerTagline,
      bannerTheme,
    );
    for (const m of mats) {
      m.map = editorialTex;
      m.emissiveMap = editorialTex;
      m.needsUpdate = true;
    }
    requestRenderRef.current?.();
  }, [brandName, brandCategory, footerTagline, bannerTheme, accentHex, billboardLogoUrl, formSpec.id]);

  return (
    <div
      className={
        fullBleed
          ? 'relative w-full h-full select-none'
          : `relative w-full flex flex-col items-center justify-center select-none ${
              compact
                ? 'h-[210px] max-w-[330px]'
                : customDioramaMode === 'west_plaza_arcade' ||
                    customDioramaMode === 'central_plaza_trio' ||
                    customDioramaMode === 'beachfront_harbor_bar'
                  ? 'h-[340px] max-w-[440px]'
                  : 'h-[325px] max-w-[420px]'
            }`
      }
      title="Drag to rotate 3D building diorama"
    >
      <div ref={mountRef} className="w-full h-full" />
    </div>
  );
};

// ============================================================================
// 3D STOREFRONT AVATAR TRY-ON STAGE (Replaces 3D Building in Left Column)
// ============================================================================

function createStorefrontDummyBuddyRig(
  rootGroup: THREE.Group,
  isSoftGl: boolean,
): BuddyCharacterRig {
  const emptyGeo = new THREE.BufferGeometry();
  const emptyMat = new THREE.MeshBasicMaterial({ visible: false });
  const headMesh = new THREE.Mesh(emptyGeo, emptyMat);
  const weaponMesh = new THREE.Mesh(emptyGeo, emptyMat);
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const weaponRigGroup = new THREE.Group();
  const pistolGroup = new THREE.Group();
  const rifleGroup = new THREE.Group();
  const bazookaGroup = new THREE.Group();
  const laserGroup = new THREE.Group();
  const gatlingGroup = new THREE.Group();
  const fishingRodGroup = new THREE.Group();
  const bazookaFrontFlash = new THREE.Group();
  const bazookaBackblastGroup = new THREE.Group();
  weaponRigGroup.visible = false;

  return {
    headMesh,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    weaponMesh,
    weaponRigGroup,
    pistolGroup,
    rifleGroup,
    bazookaGroup,
    laserGroup,
    gatlingGroup,
    fishingRodGroup,
    bazookaFrontFlash,
    bazookaBackblastGroup,
    bodyGroupRef: rootGroup,
    teamRef: 'blue',
    isSoftwareGlRef: isSoftGl,
  };
}

function createStorefrontAvatarFloorShadowTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(35, 24, 18, 0.34)');
    grad.addColorStop(0.55, 'rgba(35, 24, 18, 0.14)');
    grad.addColorStop(1, 'rgba(35, 24, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface StorefrontTriedOnPieceSummary {
  storeItemId: string;
  wardrobeItemId: string;
  title: string;
  slotLabel: string;
}

export interface StorefrontAvatarTryOnStageProps {
  gender: 'male' | 'female';
  draft: WardrobeOutfitDraft;
  /** 'face' zooms smoothly onto the avatar's head and keeps the face completely still for makeup/face try-on. */
  cameraFocus?: 'full' | 'face';
  /** True when trying on unisex items so the user can toggle between female/male preview faces with a compact icon control. */
  canToggleGender?: boolean;
  onToggleGender?: (nextGender: 'male' | 'female') => void;
  stageBgHex: string;
  cardBgHex: string;
  borderHex: string;
  accentHex: string;
  primaryTextHex: string;
  mutedTextHex: string;
  triedOnItems: readonly StorefrontTriedOnPieceSummary[];
  onRemoveTriedOnItem: (wardrobeItemId: string) => void;
  onReturnToBuilding: () => void;
  onSelectStoreItem?: (storeItemId: string) => void;
  /** Hides the top-right return-to-building close button when embedded as a dedicated showcase stage (e.g. Atelier Drop). */
  hideCloseButton?: boolean;
}

const _storefrontHeadPos = new THREE.Vector3();

export const StorefrontAvatarTryOnStage: React.FC<StorefrontAvatarTryOnStageProps> = ({
  gender,
  draft,
  cameraFocus = 'full',
  canToggleGender = false,
  onToggleGender,
  stageBgHex,
  borderHex,
  accentHex,
  primaryTextHex,
  mutedTextHex,
  triedOnItems,
  onRemoveTriedOnItem,
  onReturnToBuilding,
  onSelectStoreItem,
  hideCloseButton = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<BuddyCharacterRig | null>(null);
  const draftRef = useRef<WardrobeOutfitDraft>(draft);
  draftRef.current = draft;
  const cameraFocusRef = useRef<'full' | 'face'>(cameraFocus);
  cameraFocusRef.current = cameraFocus;
  const restBoneQuatsRef = useRef<{
    head?: THREE.Quaternion;
    neck?: THREE.Quaternion;
  }>({});
  const faceTargetYRef = useRef<number>(gender === 'male' ? 3.12 : 3.02);
  const applyPoseForFocusRef = useRef<((focus: 'full' | 'face') => Promise<void>) | null>(null);
  const [isAvatarLoading, setIsAvatarLoading] = useState<boolean>(true);
  const dragRef = useRef<{
    dragging: boolean;
    lastX: number;
    targetYaw: number;
    currentYaw: number;
    zoomDelta: number;
    currentZoomDelta: number;
  }>({
    dragging: false,
    lastX: 0,
    targetYaw: cameraFocus === 'face' ? 0 : 0.16,
    currentYaw: cameraFocus === 'face' ? 0 : 0.16,
    zoomDelta: 0,
    currentZoomDelta: 0,
  });

  // Smoothly switch pose stillness & recenter orientation when toggling between full-body & face close-up
  useEffect(() => {
    dragRef.current.zoomDelta = 0;
    dragRef.current.targetYaw = cameraFocus === 'face' ? 0 : 0.16;
    void applyPoseForFocusRef.current?.(cameraFocus);
  }, [cameraFocus]);

  // Build / rebuild the 3D character rig when gender changes
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    setIsAvatarLoading(true);
    restBoneQuatsRef.current = {};
    faceTargetYRef.current = gender === 'male' ? 3.12 : 3.02;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setIsAvatarLoading(false);
      return;
    }

    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(240, host.clientWidth || 320);
    const height = Math.max(260, host.clientHeight || 360);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const canvas = renderer.domElement;
    canvas.className = 'block w-full h-full touch-none select-none cursor-grab active:cursor-grabbing';
    host.innerHTML = '';
    host.appendChild(canvas);

    setBlitzStylizedCharViewportSize(width, height);

    const scene = new THREE.Scene();
    const initialFace = cameraFocusRef.current === 'face';
    const camera = new THREE.PerspectiveCamera(initialFace ? 26 : 34, width / height, 0.1, 40);

    const hemiLight = new THREE.HemisphereLight('#fff7ee', '#45323c', 1.42);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff4e6', 1.85);
    keyLight.position.set(-3.0, 3.8, 4.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#fbd0a8', 1.15);
    rimLight.position.set(3.2, 3.0, -2.4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#c4b5fd', 0.42);
    fillLight.position.set(2.2, 1.8, 3.2);
    scene.add(fillLight);

    const turntable = new THREE.Group();
    scene.add(turntable);

    const floorShadowTex = createStorefrontAvatarFloorShadowTex();
    const floorShadowGeo = new THREE.PlaneGeometry(1.85, 1.85);
    const floorShadowMat = new THREE.MeshBasicMaterial({
      map: floorShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    const floorShadowMesh = new THREE.Mesh(floorShadowGeo, floorShadowMat);
    floorShadowMesh.rotation.x = -Math.PI / 2;
    floorShadowMesh.position.y = 0.01;
    turntable.add(floorShadowMesh);

    const avatarMountGroup = new THREE.Group();
    turntable.add(avatarMountGroup);

    const studioRig = createStorefrontDummyBuddyRig(avatarMountGroup, isSoftwareGl);
    rigRef.current = studioRig;

    const lockHeadUprightAndMeasure = () => {
      const ctrl = studioRig.customGlbController;
      if (!ctrl) return;
      const neckBone = ctrl.bones.get('Neck');
      const headBone = ctrl.bones.get('Head');
      if (neckBone && restBoneQuatsRef.current.neck) {
        neckBone.quaternion.copy(restBoneQuatsRef.current.neck);
      }
      if (headBone && restBoneQuatsRef.current.head) {
        headBone.quaternion.copy(restBoneQuatsRef.current.head);
      }
      ctrl.glbRoot.updateMatrixWorld(true);
      if (headBone) {
        headBone.getWorldPosition(_storefrontHeadPos);
        const measuredY = _storefrontHeadPos.y + 0.045;
        if (Number.isFinite(measuredY) && measuredY > 2.2 && measuredY < 3.8) {
          faceTargetYRef.current = measuredY;
        }
      }
    };

    let poseRequestSeq = 0;
    let activeAppliedFocus: 'full' | 'face' | null = null;
    let activeFullClipName: string | null = null;

    const playResolvedClip = (
      controller: NonNullable<BuddyCharacterRig['customGlbController']>,
      targetClip: THREE.AnimationClip,
      focus: 'full' | 'face',
    ) => {
      if (
        focus === 'full' &&
        activeAppliedFocus === 'full' &&
        activeFullClipName === targetClip.name
      ) {
        return;
      }

      controller.mixer.stopAllAction();
      const act = controller.mixer.clipAction(targetClip);
      act.reset();
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.enabled = true;
      act.setEffectiveWeight(1);
      act.play();
      controller.mixer.setTime(0);
      controller.mixer.update(0.001);
      controller.glbRoot.position.y = controller.baseRootY;
      activeAppliedFocus = focus;

      if (focus === 'face') {
        // Freeze animation at neutral frame 0 and lock head/neck upright so the face stays 100% still
        activeFullClipName = null;
        act.paused = true;
        lockHeadUprightAndMeasure();
      } else {
        activeFullClipName = targetClip.name;
        act.paused = false;
      }
    };

    const applyPoseForFocus = async (focus: 'full' | 'face'): Promise<void> => {
      const reqId = ++poseRequestSeq;
      const controller = studioRig.customGlbController;
      if (!controller || !controller.mixer) return;

      if (focus === 'face') {
        const faceCandidates = ['idle.001', 'hana_idle.001', 'mira_idle.001', 'nadia_idle.001'];
        let targetClip: THREE.AnimationClip | null = null;
        for (const name of faceCandidates) {
          const found = controller.clips.get(name);
          if (found) {
            targetClip = found;
            break;
          }
        }
        if (!targetClip) {
          targetClip = controller.clips.values().next().value ?? null;
        }
        if (targetClip) {
          playResolvedClip(controller, targetClip, 'face');
        }
        return;
      }

      // Full-body try-on plays the player's currently equipped idle/style animation
      const animStyle = resolveWardrobeDraftAnimStyle(draftRef.current);
      if (animStyle.externalAnimGlbUrl && animStyle.externalClipKey) {
        const cachedExtClip = controller.clips.get(animStyle.externalClipKey);
        if (cachedExtClip) {
          playResolvedClip(controller, cachedExtClip, 'full');
          return;
        }
        const extClip = await loadAndAttachExternalStyleAnimationClip(
          studioRig,
          animStyle.externalAnimGlbUrl,
          animStyle.externalClipKey,
        );
        if (disposed || reqId !== poseRequestSeq || cameraFocusRef.current !== 'full') {
          return;
        }
        if (extClip) {
          playResolvedClip(controller, extClip, 'full');
          return;
        }
      }

      const fallbackCandidates = [
        ...animStyle.clipCandidates,
        'idle.001',
        'hana_idle.001',
        'mira_idle.001',
      ];
      let targetClip: THREE.AnimationClip | null = null;
      for (const name of fallbackCandidates) {
        const found = controller.clips.get(name);
        if (found) {
          targetClip = found;
          break;
        }
      }
      if (!targetClip) {
        targetClip = controller.clips.values().next().value ?? null;
      }
      if (targetClip) {
        playResolvedClip(controller, targetClip, 'full');
      }
    };
    applyPoseForFocusRef.current = applyPoseForFocus;

    (async () => {
      const cached = getCachedLoadedBlitzAssets();
      const baseGlbUrl =
        gender === 'female'
          ? '/assets/avatars/cerria-female-03.glb'
          : '/assets/avatars/cerria-male-player.glb';
      const baseGltf =
        (gender === 'female' ? cached?.playerFemaleGlb : cached?.playerMaleGlb) ??
        (await loadModularApparelGltf(baseGlbUrl));
      if (disposed || !baseGltf) {
        if (!disposed) setIsAvatarLoading(false);
        return;
      }

      upgradeBuddyRigWithCharCerriaGlb(studioRig, baseGltf, null, null);
      if (disposed) return;

      // Capture upright neutral bind-pose quaternions for Neck & Head before idle playback
      const ctrlInit = studioRig.customGlbController;
      if (ctrlInit) {
        const headBone = ctrlInit.bones.get('Head');
        const neckBone = ctrlInit.bones.get('Neck');
        if (headBone) restBoneQuatsRef.current.head = headBone.quaternion.clone();
        if (neckBone) restBoneQuatsRef.current.neck = neckBone.quaternion.clone();
      }

      const curDraft = draftRef.current;
      const urls = resolveWardrobeDraftToModularOutfitUrls(curDraft, gender);
      await setBuddyRigModularOutfitUrls(studioRig, urls);
      if (disposed) return;

      applyBuddyRigBodyShape(studioRig, resolveWardrobeDraftBodyShape(curDraft));
      applyBuddyRigFaceCustomization(
        studioRig,
        resolveWardrobeDraftFaceCustomization(curDraft, gender),
        gender,
      );

      await applyPoseForFocus(cameraFocusRef.current);

      if (!disposed) setIsAvatarLoading(false);
    })();

    const onPointerDown = (e: PointerEvent) => {
      dragRef.current.dragging = true;
      dragRef.current.lastX = e.clientX;
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.targetYaw += dx * 0.012;
    };
    const onPointerUp = (e: PointerEvent) => {
      dragRef.current.dragging = false;
      try {
        canvas.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const maxRange = cameraFocusRef.current === 'face' ? 0.85 : 1.2;
      dragRef.current.zoomDelta = THREE.MathUtils.clamp(
        dragRef.current.zoomDelta + e.deltaY * 0.0018,
        -maxRange,
        maxRange,
      );
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!hostRef.current || disposed) return;
      const rw = Math.max(220, hostRef.current.clientWidth || 300);
      const rh = Math.max(220, hostRef.current.clientHeight || 320);
      renderer.setSize(rw, rh, false);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      setBlitzStylizedCharViewportSize(rw, rh);
    });
    resizeObserver.observe(host);

    let smoothDist = initialFace ? 1.72 : 6.05;
    let smoothCamY = initialFace ? faceTargetYRef.current + 0.02 : 1.78;
    let smoothTargetY = initialFace ? faceTargetYRef.current : 1.62;
    let smoothFov = initialFace ? 26 : 34;

    let rafId = 0;
    let prevNow = performance.now();
    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      const rawDt = (now - prevNow) / 1000;
      prevNow = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const st = dragRef.current;
      st.currentYaw = THREE.MathUtils.damp(st.currentYaw, st.targetYaw, 9.0, dt);
      st.currentZoomDelta = THREE.MathUtils.damp(st.currentZoomDelta, st.zoomDelta, 7.5, dt);
      turntable.rotation.y = st.currentYaw;

      const isFaceFocus = cameraFocusRef.current === 'face';
      const targetDist = isFaceFocus
        ? THREE.MathUtils.clamp(1.72 + st.currentZoomDelta, 1.15, 2.75)
        : THREE.MathUtils.clamp(6.05 + st.currentZoomDelta, 2.6, 7.4);
      const targetLookY = isFaceFocus ? faceTargetYRef.current : 1.62;
      const targetCamY = isFaceFocus ? faceTargetYRef.current + 0.02 : 1.78;
      const targetFov = isFaceFocus ? 26 : 34;

      smoothDist = THREE.MathUtils.damp(smoothDist, targetDist, 7.2, dt);
      smoothCamY = THREE.MathUtils.damp(smoothCamY, targetCamY, 7.2, dt);
      smoothTargetY = THREE.MathUtils.damp(smoothTargetY, targetLookY, 7.2, dt);
      smoothFov = THREE.MathUtils.damp(smoothFov, targetFov, 7.2, dt);

      if (Math.abs(camera.fov - smoothFov) > 0.05) {
        camera.fov = smoothFov;
        camera.updateProjectionMatrix();
      }
      camera.position.set(0, smoothCamY, smoothDist);
      camera.lookAt(0, smoothTargetY, 0);

      const ctrl = studioRig.customGlbController;
      if (ctrl) {
        if (isFaceFocus) {
          // Keep head & neck locked upright and still — zero sway or head bobbing during face try-on
          const neckBone = ctrl.bones.get('Neck');
          const headBone = ctrl.bones.get('Head');
          if (neckBone && restBoneQuatsRef.current.neck) {
            neckBone.quaternion.copy(restBoneQuatsRef.current.neck);
          }
          if (headBone && restBoneQuatsRef.current.head) {
            headBone.quaternion.copy(restBoneQuatsRef.current.head);
          }
        } else {
          ctrl.mixer.update(dt);
          ctrl.secondaryPhysics?.update(dt);
        }
      }

      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      applyPoseForFocusRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);

      studioRig.customGlbController?.secondaryPhysics?.dispose();
      studioRig.customGlbController?.mixer.stopAllAction();
      rigRef.current = null;
      floorShadowGeo.dispose();
      floorShadowMat.dispose();
      floorShadowTex.dispose();
      renderer.forceContextLoss();
      renderer.dispose();
      if (typeof window !== 'undefined') {
        setBlitzStylizedCharViewportSize(window.innerWidth, window.innerHeight);
      }
    };
  }, [gender]);

  // Swap modular garments & makeup live when the player mixes & matches multiple items
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig || !rig.customGlbController) return;
    let cancelled = false;
    (async () => {
      const urls = resolveWardrobeDraftToModularOutfitUrls(draft, gender);
      await setBuddyRigModularOutfitUrls(rig, urls);
      if (cancelled) return;
      applyBuddyRigBodyShape(rig, resolveWardrobeDraftBodyShape(draft));
      applyBuddyRigFaceCustomization(
        rig,
        resolveWardrobeDraftFaceCustomization(draft, gender),
        gender,
      );
      void applyPoseForFocusRef.current?.(cameraFocusRef.current);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    gender,
    draft,
    draft.setId,
    draft.topId,
    draft.bottomsId,
    draft.shoesId,
    draft.hairId,
    draft.hatId,
    draft.eyeStyleId,
    draft.browStyleId,
    draft.lipStyleId,
    draft.eyeshadowId,
    draft.blushId,
    draft.facepaintId,
    draft.beardId,
    draft.animSetId,
    draft.dancePoseId,
    draft.stylePoseId,
    draft.styleActionId,
  ]);

  return (
    <div
      data-storefront-avatar-try-on-stage="true"
      className="relative w-full flex-1 min-h-0 rounded-[24px] flex flex-col justify-between pointer-events-auto select-none overflow-hidden"
      style={{
        backgroundColor: stageBgHex,
        color: primaryTextHex,
      }}
    >
      {/* Minimal icon-only ♀ / ♂ toggle for unisex makeup/face try-on */}
      {canToggleGender && onToggleGender && (
        <div
          data-try-on-gender-toggle="true"
          className="absolute top-2.5 left-2.5 z-10 h-7 rounded-full border p-0.5 flex items-center gap-0.5 bg-white/85 shadow-2xs"
          style={{ borderColor: borderHex }}
          role="group"
          aria-label="Preview avatar gender"
        >
          <button
            type="button"
            onClick={() => onToggleGender('female')}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold leading-none transition-colors cursor-pointer"
            style={{
              backgroundColor: gender === 'female' ? accentHex : 'transparent',
              color: gender === 'female' ? '#FFFFFF' : mutedTextHex,
            }}
            title="Preview on Female Avatar"
            aria-label="Preview on Female Avatar"
            aria-pressed={gender === 'female'}
          >
            ♀
          </button>
          <button
            type="button"
            onClick={() => onToggleGender('male')}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold leading-none transition-colors cursor-pointer"
            style={{
              backgroundColor: gender === 'male' ? accentHex : 'transparent',
              color: gender === 'male' ? '#FFFFFF' : mutedTextHex,
            }}
            title="Preview on Male Avatar"
            aria-label="Preview on Male Avatar"
            aria-pressed={gender === 'male'}
          >
            ♂
          </button>
        </div>
      )}

      {/* Minimal icon-only close button to return to 3D building without pill text clutter */}
      {!hideCloseButton && (
        <button
          type="button"
          data-return-building-diorama="true"
          onClick={onReturnToBuilding}
          className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full border flex items-center justify-center bg-white/80 hover:bg-white transition-colors cursor-pointer shadow-2xs"
          style={{
            borderColor: borderHex,
            color: mutedTextHex,
          }}
          title="Return to 3D Building"
          aria-label="Return to 3D Building"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}

      {/* Clean Full-Height 3D Avatar Viewport */}
      <div className="relative w-full flex-1 min-h-0 flex items-center justify-center">
        <div ref={hostRef} className="w-full h-full" />
        {isAvatarLoading && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            aria-label="Loading 3D avatar"
          >
            <span
              className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: borderHex, borderTopColor: 'transparent' }}
            />
          </div>
        )}
      </div>

      {/* Minimal Bottom Chips Strip for Active Mix & Match Pieces */}
      {triedOnItems.length > 0 && (
        <div className="shrink-0 px-2.5 pb-2.5 pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {triedOnItems.map((piece) => (
            <div
              key={piece.wardrobeItemId}
              className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full border text-[10.5px] font-semibold bg-white/90 shrink-0"
              style={{ borderColor: borderHex }}
            >
              <button
                type="button"
                onClick={() => onSelectStoreItem?.(piece.storeItemId)}
                className="cursor-pointer hover:underline max-w-[115px] truncate"
                title={piece.title}
              >
                {piece.title}
              </button>
              <button
                type="button"
                onClick={() => onRemoveTriedOnItem(piece.wardrobeItemId)}
                className="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer shrink-0"
                style={{ color: mutedTextHex }}
                title={`Remove ${piece.title}`}
                aria-label={`Remove ${piece.title}`}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


