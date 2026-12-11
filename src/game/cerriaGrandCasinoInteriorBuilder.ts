import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyMaxTextureFilteringToObject,
  getGlobalMaxTextureAnisotropy,
} from './textureFiltering';
import {
  buildBlackCityTransitKioskMesh,
  createBlitzStrokeMesh,
  makeDoubleSidedFrontGeometry,
  type BlitzWindUniforms,
} from './cerriaShadersAndAssets';
import { CAFE_GLOBAL_SCALE_SPEC } from './cerriaCafeRules';
import {
  type CompactInteractiveChevronMarker,
  buildGlowingDoorFloorArrowPad,
} from './cerriaIndoorMarkers';
import { type CafeAssetStyler } from './cerriaLShapedCafeAssets';
import {
  CASINO_BLACKJACK_TABLES,
  CASINO_CASHIER_BOOTH,
  CASINO_INTERIOR_SEAT_SPOTS,
  CASINO_LUXURY_BAR,
  CASINO_ORIGIN_Y,
  CASINO_ROULETTE_TABLE,
  CASINO_STATION_TARGETS,
  CASINO_TRANSIT_KIOSK,
  type CasinoStationInteractionKind,
} from './cerriaGrandCasinoRules';
import {
  CASINO_CHANDELIER_SPECS,
  CASINO_WALL_SCONCE_SPECS,
  type CasinoTextureAtlas,
  createCasinoTextureAtlas,
  createCasinoTexturePack,
  populateCasinoInteriorProps,
} from './cerriaGrandCasinoInteriorAssets';
import { computeInstancedBoundingVolumes } from './cerriaHubRenderOptimizer';

export interface CasinoInteriorSceneHandle {
  root: THREE.Group;
  transitKioskGroup: THREE.Group;
  floorSpotIndicators: Array<{
    coinRoot: THREE.Group;
    blueCoin: THREE.Object3D;
    greenCoin: THREE.Object3D;
  }>;
  interactiveMarkers: {
    cashierCage: CompactInteractiveChevronMarker;
    luxuryBar: CompactInteractiveChevronMarker;
    transitKiosk: CompactInteractiveChevronMarker;
    rouletteTable: CompactInteractiveChevronMarker;
    blackjackCenter: CompactInteractiveChevronMarker;
    blackjackMidRight: CompactInteractiveChevronMarker;
    blackjackEastSalon: CompactInteractiveChevronMarker;
    slotWestBank: CompactInteractiveChevronMarker;
    slotIslandBank: CompactInteractiveChevronMarker;
    slotNorthBank: CompactInteractiveChevronMarker;
    slotEastBank: CompactInteractiveChevronMarker;
  };
  updateVisuals: (
    timeSec: number,
    activeStationKind?: CasinoStationInteractionKind | null,
    playerX?: number,
    playerZ?: number,
  ) => void;
  dispose: () => void;
}

interface CasinoBakeSpec {
  r: number;
  g: number;
  b: number;
  emissiveLift: number;
  metal: number;
  gloss: number;
  u0: number;
  v0: number;
  uW: number;
  vH: number;
  repX: number;
  repY: number;
}

function flipNonIndexedWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const x2 = pos.getX(i + 2), y2 = pos.getY(i + 2), z2 = pos.getZ(i + 2);
    pos.setXYZ(i + 1, x2, y2, z2);
    pos.setXYZ(i + 2, x1, y1, z1);
    if (norm) {
      const nx1 = norm.getX(i + 1), ny1 = norm.getY(i + 1), nz1 = norm.getZ(i + 1);
      const nx2 = norm.getX(i + 2), ny2 = norm.getY(i + 2), nz2 = norm.getZ(i + 2);
      norm.setXYZ(i + 1, nx2, ny2, nz2);
      norm.setXYZ(i + 2, nx1, ny1, nz1);
    }
    if (uv) {
      const u1 = uv.getX(i + 1), v1 = uv.getY(i + 1);
      const u2 = uv.getX(i + 2), v2 = uv.getY(i + 2);
      uv.setXY(i + 1, u2, v2);
      uv.setXY(i + 2, u1, v1);
    }
  }
}

const CASINO_SCONCE_POINT_LIGHT_COUNT = CASINO_WALL_SCONCE_SPECS.length;
const CASINO_CARPET_POINT_LIGHT_COUNT = 8;
const CASINO_TABLE_SPOT_COUNT = 4;
const CASINO_SEAT_SHADOW_COUNT = CASINO_INTERIOR_SEAT_SPOTS.length;

function createCasinoCandleHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0.0, 'rgba(255, 248, 212, 0.95)');
    grad.addColorStop(0.24, 'rgba(255, 212, 118, 0.58)');
    grad.addColorStop(0.58, 'rgba(255, 168, 66, 0.16)');
    grad.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCasinoPlazaBakedMaterial(atlasTexture: THREE.Texture): THREE.ShaderMaterial {
  const wallSconcePositions = CASINO_WALL_SCONCE_SPECS.map(
    (s) => new THREE.Vector3(s.x + s.nx * 0.28, s.y + 0.16, s.z + s.nz * 0.28),
  );
  const carpetPointPositions = [
    // 4 main chandelier pools casting focused warm golden pools onto the crimson velvet carpet
    new THREE.Vector3(1.85, 3.35, 1.35),
    new THREE.Vector3(-5.65, 3.25, -0.5),
    new THREE.Vector3(5.65, 3.25, -0.5),
    new THREE.Vector3(0.0, 3.25, -4.35),
    // Promenade & aisle focal pools + North Cashier & Luxury Bar pools
    new THREE.Vector3(-3.35, 2.85, 3.65),
    new THREE.Vector3(4.25, 2.85, 4.25),
    new THREE.Vector3(-6.55, 2.55, -4.15),
    new THREE.Vector3(6.15, 2.55, -4.25),
  ];

  // 4 dedicated overhead table spotlights directly centered above each Blackjack & Roulette tabletop
  const tableSpotPositions = [
    ...CASINO_BLACKJACK_TABLES.map((t) => new THREE.Vector3(t.x, 2.38, t.z)),
    new THREE.Vector3(CASINO_ROULETTE_TABLE.x, 2.42, CASINO_ROULETTE_TABLE.z),
  ];

  // Analytical under-table shadow footprints: (centerX, centerZ, halfW, halfD)
  const tableShadowFootprints = [
    ...CASINO_BLACKJACK_TABLES.map((t) => new THREE.Vector4(t.x, t.z, 1.18, 0.72)),
    new THREE.Vector4(CASINO_ROULETTE_TABLE.x, CASINO_ROULETTE_TABLE.z, 1.38, 0.72),
  ];

  // Analytical chair/stool ground contact shadows (synced 1:1 with CASINO_INTERIOR_SEAT_SPOTS)
  const seatShadowCenters = CASINO_INTERIOR_SEAT_SPOTS.map((s) => new THREE.Vector2(s.x, s.z));

  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlasMap: { value: atlasTexture },
      uWallSconceLights: { value: wallSconcePositions },
      uCarpetPointLights: { value: carpetPointPositions },
      uTableSpotLights: { value: tableSpotPositions },
      uTableShadowFootprints: { value: tableShadowFootprints },
      uSeatShadowCenters: { value: seatShadowCenters },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aColorAndEmissive;
      attribute vec2 aSurfaceSpec;
      attribute vec4 aAtlasRect;
      attribute vec2 aTexRepeat;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec4 vColorAndEmissive;
      varying vec2 vSurfaceSpec;
      varying vec4 vAtlasRect;
      varying vec2 vTexRepeat;

      void main() {
        vUv = uv;
        vColorAndEmissive = aColorAndEmissive;
        vSurfaceSpec = aSurfaceSpec;
        vAtlasRect = aAtlasRect;
        vTexRepeat = aTexRepeat;
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlasMap;
      uniform vec3 uWallSconceLights[${CASINO_SCONCE_POINT_LIGHT_COUNT}];
      uniform vec3 uCarpetPointLights[${CASINO_CARPET_POINT_LIGHT_COUNT}];
      uniform vec3 uTableSpotLights[${CASINO_TABLE_SPOT_COUNT}];
      uniform vec4 uTableShadowFootprints[${CASINO_TABLE_SPOT_COUNT}];
      uniform vec2 uSeatShadowCenters[${CASINO_SEAT_SHADOW_COUNT}];

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec4 vColorAndEmissive;
      varying vec2 vSurfaceSpec;
      varying vec4 vAtlasRect;
      varying vec2 vTexRepeat;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float sdBox2D(vec2 p, vec2 c, vec2 b) {
        vec2 d = abs(p - c) - b;
        return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
      }

      void evalCasinoPointLight(
        vec3 p,
        vec3 N,
        vec3 V,
        vec3 lPos,
        vec3 lightCol,
        float intensity,
        float radiusSq,
        float invRadius,
        float falloffK,
        float coneStrength,
        float specMask,
        float specStrength,
        inout vec3 diffAccum,
        inout vec3 specAccum
      ) {
        vec3 toL = lPos - p;
        float distSq = dot(toL, toL);
        if (distSq >= radiusSq) return;
        float invDist = inversesqrt(max(distSq, 0.000001));
        float dist = distSq * invDist;
        float falloff = 1.0 - dist * invRadius;
        float atten = (falloff * falloff) / (1.0 + falloffK * distSq);
        vec3 Ldir = toL * invDist;
        if (coneStrength > 0.01) {
          float downDot = max(Ldir.y, 0.0);
          float cone = smoothstep(0.28, 0.90, downDot);
          atten *= mix(1.0, cone, coneStrength);
        }
        float rawNdl = dot(N, Ldir);
        float ndl = max(rawNdl, 0.0);
        float wrapNdl = clamp((rawNdl + 0.22) * 0.8196721, 0.0, 1.0);
        float diff = mix(wrapNdl, ndl, 0.62);
        diffAccum += lightCol * (intensity * atten * diff);
        if (specMask > 0.5 && atten > 0.01) {
          vec3 H = normalize(Ldir + V);
          float sp = smoothstep(0.78, 0.95, max(dot(N, H), 0.0));
          specAccum += lightCol * (sp * atten * intensity * specStrength * 0.54);
        }
      }

      void main() {
        vec3 albedo = vColorAndEmissive.rgb;
        if (vAtlasRect.z > 0.0001) {
          vec2 rawUv = vUv * abs(vTexRepeat);
          vec2 tileUv = vec2(
            vTexRepeat.x < 0.0 ? clamp(rawUv.x, 0.0, 1.0) : fract(rawUv.x),
            vTexRepeat.y < 0.0 ? clamp(rawUv.y, 0.0, 1.0) : fract(rawUv.y)
          );
          vec2 inset = vec2(0.5 / 2048.0);
          vec2 innerSize = max(vAtlasRect.zw - inset * 2.0, vec2(0.0001));
          vec2 sampleUv = vAtlasRect.xy + inset + tileUv * innerSize;
          // Compute derivatives from continuous rawUv BEFORE fract() so hardware trilinear mipmaps
          // & max anisotropy stay completely free of wrap seams and cross-tile bleeding (16px gutters)
          vec2 ddx = dFdx(rawUv) * innerSize;
          vec2 ddy = dFdy(rawUv) * innerSize;
          float maxGrad = 14.0 / 2048.0;
          float ddxLen = length(ddx);
          if (ddxLen > maxGrad) ddx *= maxGrad / ddxLen;
          float ddyLen = length(ddy);
          if (ddyLen > maxGrad) ddy *= maxGrad / ddyLen;
          albedo *= texture2DGradEXT(uAtlasMap, sampleUv, ddx, ddy).rgb;
        }

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(vec3(0.32, 0.86, 0.38));
        float localY = vWorldPos.y - ${CASINO_ORIGIN_Y.toFixed(1)};
        vec3 localPos = vec3(vWorldPos.x, localY, vWorldPos.z);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Tactile plush cut-pile carpet fiber texture & directional velvet nap (anti-aliased against camera shimmer)
        float isCarpetFloor =
          step(localY, 0.045) *
          step(0.92, N.y) *
          step(abs(localPos.x), 8.98) *
          step(abs(localPos.z), 6.08);
        float velvetSheen = 0.0;
        if (isCarpetFloor > 0.5) {
          vec2 cp = localPos.xz;
          float carpetPx = max(length(dFdx(cp)), length(dFdy(cp)));
          float fineFadeA = 1.0 - smoothstep(0.014, 0.052, carpetPx);
          float fineFadeB = 1.0 - smoothstep(0.007, 0.028, carpetPx);
          float fineTuftA = mix(0.5, valueNoise2D(cp * 44.0), fineFadeA);
          float fineTuftB = mix(0.5, valueNoise2D(cp * 88.0 + vec2(17.3, 9.1)), fineFadeB);
          float medNap = valueNoise2D(cp * vec2(2.6, 4.1));
          float tuftMicro = (fineTuftA * 0.62 + fineTuftB * 0.38) - 0.5;
          float napShift = (medNap - 0.5) * 0.16;
          albedo *= (1.0 + tuftMicro * 0.24 + napShift);
          // Micro-perturb surface normal along carpet tufts so point lights catch individual velvet fibers
          N = normalize(vec3(tuftMicro * 0.28, 1.0, (fineTuftB - 0.5) * 0.28));
          // Soft grazing velvet fiber sheen characteristic of plush casino carpets
          velvetSheen = pow(1.0 - max(dot(N, V), 0.0), 2.3) * (0.14 + 0.10 * medNap);
        }

        float ndl = dot(N, L);
        float litFactor = smoothstep(-0.10, 0.58, ndl);
        float shadowFactor = 1.0 - litFactor;

        float specStrength = vSurfaceSpec.x * 0.58 + vSurfaceSpec.y * 0.26;
        float specMask = step(0.005, vSurfaceSpec.x + vSurfaceSpec.y);

        // Analytical Under-Table, Under-Furniture & Under-Chair Soft Shadows
        // Keeps tabletops 100% bright under overhead spotlights while dimming undersides & carpet underneath!
        float overheadShadow = 1.0;
        float ambientShadow = 1.0;
        if (localY < 0.79) {
          float underTableVert = smoothstep(0.79, 0.56, localY);
          float underFloorVert = smoothstep(0.42, 0.02, localY);
          vec2 xz = localPos.xz;

          // 4 Gaming Tables (3 Blackjack + 1 Roulette): strong soft shadow directly underneath tabletop
          for (int ti = 0; ti < ${CASINO_TABLE_SPOT_COUNT}; ti++) {
            vec4 fp = uTableShadowFootprints[ti];
            float dTbl = sdBox2D(xz, fp.xy, fp.zw);
            float tblOcc = (1.0 - smoothstep(-0.18, 0.52, dTbl)) * underTableVert;
            overheadShadow *= (1.0 - tblOcc * 0.78);
            ambientShadow *= (1.0 - tblOcc * 0.54);
          }

          // Slot Island, Wall Slot Banks, Bar Counter & Cashier Booth grounded floor shadows
          if (underFloorVert > 0.01) {
            float dIsland = sdBox2D(xz, vec2(-5.55, 1.75), vec2(0.72, 1.78));
            float dWestBank = sdBox2D(xz, vec2(-9.18, 0.05), vec2(0.48, 1.75));
            float dNorthBank = sdBox2D(xz, vec2(0.95, -6.05), vec2(1.70, 0.48));
            float dEastBank = sdBox2D(xz, vec2(9.18, 1.45), vec2(0.48, 1.75));
            float dBar = sdBox2D(xz, vec2(${CASINO_LUXURY_BAR.x.toFixed(2)}, ${(CASINO_LUXURY_BAR.z + 0.25).toFixed(2)}), vec2(2.05, 1.15));
            float dCashier = sdBox2D(xz, vec2(${CASINO_CASHIER_BOOTH.x.toFixed(2)}, ${CASINO_CASHIER_BOOTH.z.toFixed(2)}), vec2(1.92, 1.45));
            float dMinFurn = min(min(min(dIsland, dWestBank), min(dNorthBank, dEastBank)), min(dBar, dCashier));
            float furnOcc = (1.0 - smoothstep(-0.12, 0.44, dMinFurn)) * underFloorVert;
            overheadShadow *= (1.0 - furnOcc * 0.68);
            ambientShadow *= (1.0 - furnOcc * 0.48);

            // 32 Chair & Stool soft circular contact shadows on the plush carpet
            if (localY < 0.28) {
              float chairVert = smoothstep(0.28, 0.01, localY);
              float chairOcc = 0.0;
              for (int si = 0; si < ${CASINO_SEAT_SHADOW_COUNT}; si++) {
                vec2 diffSeat = xz - uSeatShadowCenters[si];
                float d2 = dot(diffSeat, diffSeat);
                if (d2 < 0.2704) {
                  float occ = 1.0 - smoothstep(0.025, 0.2704, d2);
                  chairOcc = max(chairOcc, occ);
                }
              }
              chairOcc *= chairVert;
              overheadShadow *= (1.0 - chairOcc * 0.56);
              ambientShadow *= (1.0 - chairOcc * 0.40);
            }
          }
        }

        vec3 pointLightAccum = vec3(0.0);
        vec3 specAccum = vec3(0.0);

        // 1. Focused Overhead Table Point Lights (illuminates tabletops brightly; blocked underneath by overheadShadow!)
        for (int ti = 0; ti < ${CASINO_TABLE_SPOT_COUNT}; ti++) {
          evalCasinoPointLight(
            localPos,
            N,
            V,
            uTableSpotLights[ti],
            vec3(1.0, 0.91, 0.70),
            2.65,
            15.21,
            0.2564103,
            0.26,
            0.78,
            specMask,
            specStrength,
            pointLightAccum,
            specAccum
          );
        }

        // 2. Localized Chandelier & Walkway Carpet Point-Light Pools (visible bright pools + rich darker transitions)
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[0], vec3(1.0, 0.87, 0.60), 2.55, 51.84, 0.1388889, 0.18, 0.52, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[1], vec3(1.0, 0.86, 0.58), 2.25, 40.96, 0.1562500, 0.19, 0.48, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[2], vec3(1.0, 0.86, 0.58), 2.25, 40.96, 0.1562500, 0.19, 0.48, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[3], vec3(1.0, 0.87, 0.60), 2.15, 38.44, 0.1612903, 0.20, 0.46, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[4], vec3(1.0, 0.85, 0.56), 1.95, 33.64, 0.1724138, 0.21, 0.50, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[5], vec3(1.0, 0.85, 0.56), 1.95, 33.64, 0.1724138, 0.21, 0.50, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[6], vec3(1.0, 0.89, 0.66), 2.05, 29.16, 0.1851852, 0.20, 0.35, specMask, specStrength, pointLightAccum, specAccum);
        evalCasinoPointLight(localPos, N, V, uCarpetPointLights[7], vec3(1.0, 0.86, 0.58), 2.15, 31.36, 0.1785714, 0.20, 0.35, specMask, specStrength, pointLightAccum, specAccum);

        // Apply under-table & under-furniture occlusion specifically to overhead downlights!
        pointLightAccum *= overheadShadow;
        specAccum *= overheadShadow;

        // 3. 17 Warm Golden Wall Sconce PointLights (dramatic warm amber scallops along perimeter walls)
        if (abs(localPos.x) > 5.4 || abs(localPos.z) > 2.4) {
          for (int i = 0; i < ${CASINO_SCONCE_POINT_LIGHT_COUNT}; i++) {
            evalCasinoPointLight(
              localPos,
              N,
              V,
              uWallSconceLights[i],
              vec3(1.0, 0.82, 0.48),
              2.20,
              15.21,
              0.2564103,
              0.22,
              0.0,
              specMask,
              specStrength,
              pointLightAccum,
              specAccum
            );
          }
        }

        // Warm recessed golden cove glow strictly near the upper cornice (keeps middle walls sculpted, not flat)
        float clampedLocalY = max(localY, 0.0);
        float floorAo = mix(0.92, 1.0, smoothstep(0.0, 0.34, clampedLocalY));
        float coveWash = smoothstep(3.85, 4.92, clampedLocalY);
        vec3 coveLift = vec3(1.0, 0.86, 0.56) * (coveWash * 0.24);

        float downFacing = smoothstep(-0.15, 0.85, -N.y);
        float heightAtten = clamp(1.0 - clampedLocalY / 2.2, 0.0, 1.0);
        vec3 bounceCol = mix(albedo, vec3(0.46, 0.10, 0.12), downFacing * heightAtten * 0.18);

        // Rich, sculpted base ambient (low enough so overhead point-light pools & under-table shadows pop!)
        vec3 litColor = bounceCol * vec3(1.04, 0.94, 0.80) * (0.36 + 0.16 * litFactor);
        vec3 shadedColor = bounceCol * vec3(0.24, 0.17, 0.15);

        vec3 H = normalize(L + V);
        float specBand = smoothstep(0.80, 0.95, max(dot(N, H), 0.0)) * specStrength * specMask * overheadShadow;
        specAccum += vec3(1.0, 0.90, 0.66) * specBand;

        // Gentle highlight compression preserves crisp glowing point-light pools without washing out whites
        vec3 softPoints = pointLightAccum / (vec3(1.0) + pointLightAccum * 0.18);
        vec3 velvetHighlight = vec3(1.0, 0.42, 0.32) * velvetSheen * (0.35 + length(softPoints) * 0.55) * overheadShadow;
        vec3 baseShaded =
          (mix(litColor, shadedColor, shadowFactor * 0.58) * ambientShadow +
            bounceCol * (softPoints + coveLift)) *
            floorAo +
          specAccum +
          velvetHighlight;
        float emissiveAmt = clamp(vColorAndEmissive.a, 0.0, 1.0);
        vec3 finalRgb = mix(baseShaded, albedo * (1.02 + emissiveAmt * 0.34), emissiveAmt);

        gl_FragColor = vec4(finalRgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.FrontSide,
    fog: false,
  });
}

function createPlazaCasinoStyler(
  atlas: CasinoTextureAtlas,
  bakedMaterial: THREE.Material,
): CafeAssetStyler {
  const dummyGlassMat = new THREE.MeshBasicMaterial({
    color: '#dff6ff',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const tmpColor = new THREE.Color();
  const tmpEmissive = new THREE.Color();

  return {
    clearGlassMat: dummyGlassMat,
    frostedGlassMat: dummyGlassMat,
    preserveTextures: true,
    styleOpaque: (mesh, geo, colorHex, strokeW = 0.005, opts) => {
      const targetGeo = opts?.doubleSided ? makeDoubleSidedFrontGeometry(geo) : geo;
      if (targetGeo !== geo) {
        mesh.geometry = targetGeo;
      }

      const atlasEntry = opts?.tex ? atlas.entries.get(opts.tex) : undefined;
      const effectiveColorHex = opts?.tex && !opts?.tintTex ? '#ffffff' : colorHex;
      tmpColor.set(effectiveColorHex);

      const emissiveIntensity = opts?.emissiveIntensity ?? 0;
      const hasEmissive = Boolean(opts?.emissiveHex && emissiveIntensity > 0.001);
      let emissiveLift = 0;
      if (hasEmissive) {
        tmpEmissive.set(opts!.emissiveHex!);
        if (!atlasEntry) {
          tmpColor.setRGB(
            Math.min(1.4, tmpColor.r * 0.45 + tmpEmissive.r * emissiveIntensity),
            Math.min(1.4, tmpColor.g * 0.45 + tmpEmissive.g * emissiveIntensity),
            Math.min(1.4, tmpColor.b * 0.45 + tmpEmissive.b * emissiveIntensity),
          );
          emissiveLift = Math.min(1.0, Math.max(0.45, emissiveIntensity * 0.55));
        } else {
          emissiveLift = Math.min(0.85, Math.max(0.30, emissiveIntensity * 0.45));
        }
      }

      const metal = Math.min(1, Math.max(0, opts?.metalness ?? 0));
      const rough = Math.min(1, Math.max(0.05, opts?.roughness ?? 0.65));
      const clearcoat = Math.min(1, Math.max(0, opts?.clearcoat ?? 0));
      const gloss = Math.min(0.65, Math.max(0, clearcoat * 0.45 + Math.max(0, 0.56 - rough) * 0.35));

      const spec: CasinoBakeSpec = {
        r: tmpColor.r,
        g: tmpColor.g,
        b: tmpColor.b,
        emissiveLift,
        metal,
        gloss,
        u0: atlasEntry ? atlasEntry.u0 : 0,
        v0: atlasEntry ? atlasEntry.v0 : 0,
        uW: atlasEntry ? atlasEntry.uW : 0,
        vH: atlasEntry ? atlasEntry.vH : 0,
        repX: atlasEntry ? (atlasEntry.wrapRepeatX ? atlasEntry.repeatX : -atlasEntry.repeatX) : -1,
        repY: atlasEntry ? (atlasEntry.wrapRepeatY ? atlasEntry.repeatY : -atlasEntry.repeatY) : -1,
      };
      mesh.userData.__casinoBakeSpec = spec;
      mesh.material = bakedMaterial;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.raycast = () => {};

      if (strokeW > 0 && !opts?.doubleSided) {
        const stroke = createBlitzStrokeMesh(geo, Math.min(strokeW, 0.0038), '#2a1c16');
        if (stroke) {
          stroke.raycast = () => {};
          mesh.add(stroke);
        }
      }
      return mesh;
    },
  };
}

function bakeCasinoGroup(
  group: THREE.Group,
  bakedMaterial: THREE.Material,
  strokeMaterial: THREE.Material,
): void {
  group.updateMatrixWorld(true);
  const invRoot = group.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const opaqueGeos: THREE.BufferGeometry[] = [];
  const strokeGeos: THREE.BufferGeometry[] = [];
  const meshesToRemove: THREE.Mesh[] = [];

  const defaultSpec: CasinoBakeSpec = {
    r: 1,
    g: 1,
    b: 1,
    emissiveLift: 0,
    metal: 0.05,
    gloss: 0.2,
    u0: 0,
    v0: 0,
    uW: 0,
    vH: 0,
    repX: -1,
    repY: -1,
  };

  const walk = (node: THREE.Object3D) => {
    if (node instanceof THREE.Mesh && !(node instanceof THREE.InstancedMesh)) {
      if (!node.geometry) return;
      relMatrix.multiplyMatrices(invRoot, node.matrixWorld);
      const isNegativeDet = relMatrix.determinant() < 0;

      if (node.userData?.isModelStroke) {
        const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        const pos = g.getAttribute('position');
        if (pos && pos.count > 0) {
          if (!g.getAttribute('normal')) {
            g.computeVertexNormals();
          }
          const norm = g.getAttribute('normal');
          const strokeWidth =
            (node.material as THREE.ShaderMaterial)?.uniforms?.uStrokeWidth?.value ?? 0.006;
          if (norm) {
            for (let i = 0; i < pos.count; i++) {
              const nx = norm.getX(i);
              const ny = norm.getY(i);
              const nz = norm.getZ(i);
              const len = Math.hypot(nx, ny, nz) || 1;
              pos.setXYZ(
                i,
                pos.getX(i) + (nx / len) * strokeWidth,
                pos.getY(i) + (ny / len) * strokeWidth,
                pos.getZ(i) + (nz / len) * strokeWidth,
              );
            }
          }
          for (const attrName of Object.keys(g.attributes)) {
            if (attrName !== 'position') {
              g.deleteAttribute(attrName);
            }
          }
          if (isNegativeDet) {
            flipNonIndexedWinding(g);
          }
          g.applyMatrix4(relMatrix);
          strokeGeos.push(g);
          meshesToRemove.push(node);
        } else {
          g.dispose();
        }
      } else {
        const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        const pos = g.getAttribute('position');
        if (pos && pos.count > 0) {
          if (!g.getAttribute('normal')) {
            g.computeVertexNormals();
          }
          if (!g.getAttribute('uv')) {
            g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
          }
          for (const attrName of Object.keys(g.attributes)) {
            if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
              g.deleteAttribute(attrName);
            }
          }
          for (const [attrKey, itemSize] of [
            ['position', 3],
            ['normal', 3],
            ['uv', 2],
          ] as const) {
            const attr = g.getAttribute(attrKey);
            if (!attr) continue;
            const isInterleaved = Boolean(
              (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute,
            );
            if (
              !isInterleaved &&
              attr.array instanceof Float32Array &&
              !attr.normalized &&
              attr.itemSize === itemSize
            ) {
              continue;
            }
            const f32 = new Float32Array(attr.count * itemSize);
            const srcSize = attr.itemSize;
            for (let i = 0; i < attr.count; i++) {
              const base = i * itemSize;
              f32[base] = attr.getX(i);
              if (itemSize >= 2 && srcSize >= 2) f32[base + 1] = attr.getY(i);
              if (itemSize >= 3 && srcSize >= 3) f32[base + 2] = attr.getZ(i);
            }
            g.setAttribute(attrKey, new THREE.BufferAttribute(f32, itemSize));
          }

          const spec: CasinoBakeSpec = node.userData?.__casinoBakeSpec ?? defaultSpec;
          const vCount = pos.count;
          const colArr = new Float32Array(vCount * 4);
          const specArr = new Float32Array(vCount * 2);
          const rectArr = new Float32Array(vCount * 4);
          const repArr = new Float32Array(vCount * 2);

          for (let i = 0; i < vCount; i++) {
            const i4 = i * 4;
            const i2 = i * 2;
            colArr[i4] = spec.r;
            colArr[i4 + 1] = spec.g;
            colArr[i4 + 2] = spec.b;
            colArr[i4 + 3] = spec.emissiveLift;

            specArr[i2] = spec.metal;
            specArr[i2 + 1] = spec.gloss;

            rectArr[i4] = spec.u0;
            rectArr[i4 + 1] = spec.v0;
            rectArr[i4 + 2] = spec.uW;
            rectArr[i4 + 3] = spec.vH;

            repArr[i2] = spec.repX;
            repArr[i2 + 1] = spec.repY;
          }

          g.setAttribute('aColorAndEmissive', new THREE.BufferAttribute(colArr, 4));
          g.setAttribute('aSurfaceSpec', new THREE.BufferAttribute(specArr, 2));
          g.setAttribute('aAtlasRect', new THREE.BufferAttribute(rectArr, 4));
          g.setAttribute('aTexRepeat', new THREE.BufferAttribute(repArr, 2));

          if (isNegativeDet) {
            flipNonIndexedWinding(g);
          }
          g.applyMatrix4(relMatrix);
          opaqueGeos.push(g);
          meshesToRemove.push(node);
        } else {
          g.dispose();
        }
      }
    }

    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i]);
    }
  };

  walk(group);

  if (opaqueGeos.length > 0) {
    const mergedOpaque = opaqueGeos.length === 1 ? opaqueGeos[0] : mergeGeometries(opaqueGeos, false);
    if (opaqueGeos.length > 1) {
      for (const g of opaqueGeos) g.dispose();
    }
    if (mergedOpaque) {
      mergedOpaque.computeBoundingBox();
      mergedOpaque.computeBoundingSphere();
      const bakedMesh = new THREE.Mesh(mergedOpaque, bakedMaterial);
      bakedMesh.name = `${group.name || 'CasinoGroup'}_BakedOpaque`;
      bakedMesh.castShadow = false;
      bakedMesh.receiveShadow = false;
      bakedMesh.frustumCulled = true;
      group.add(bakedMesh);
    }
  }

  if (strokeGeos.length > 0) {
    const mergedStroke = strokeGeos.length === 1 ? strokeGeos[0] : mergeGeometries(strokeGeos, false);
    if (strokeGeos.length > 1) {
      for (const g of strokeGeos) g.dispose();
    }
    if (mergedStroke) {
      mergedStroke.computeBoundingBox();
      mergedStroke.computeBoundingSphere();
      const bakedStroke = new THREE.Mesh(mergedStroke, strokeMaterial);
      bakedStroke.name = `${group.name || 'CasinoGroup'}_BakedStroke`;
      bakedStroke.castShadow = false;
      bakedStroke.receiveShadow = false;
      bakedStroke.frustumCulled = true;
      bakedStroke.raycast = () => {};
      bakedStroke.userData.isModelStroke = true;
      group.add(bakedStroke);
    }
  }

  const candidateParents = new Set<THREE.Object3D>();
  for (const m of meshesToRemove) {
    if (m.parent && m.parent !== group) {
      candidateParents.add(m.parent);
    }
    m.parent?.remove(m);
  }
  for (const p of candidateParents) {
    let cur: THREE.Object3D | null = p;
    while (cur && cur !== group && !cur.name && cur.children.length === 0) {
      const parentObj: THREE.Object3D | null = cur.parent;
      parentObj?.remove(cur);
      cur = parentObj;
    }
  }
}

export function buildGrandCasinoInterior(options?: {
  windUniforms?: BlitzWindUniforms;
  isSoftwareGl?: boolean;
  maxAnisotropy?: number;
}): CasinoInteriorSceneHandle {
  const root = new THREE.Group();
  root.name = 'GrandCasinoLuxuryInterior3D';
  root.position.set(0, CASINO_ORIGIN_Y, 0);
  root.visible = false;

  const fallbackWindUniforms: BlitzWindUniforms = {
    uTime: { value: 0 },
    uWindPhase: { value: 0 },
    uWindDirection: { value: new THREE.Vector2(0.7071, 0.7071) },
    uWindStrength: { value: 0 },
    uWindGust: { value: 0 },
    uLightDirection: { value: new THREE.Vector3(0.36, 0.85, 0.42).normalize() },
    uLightColor: { value: new THREE.Color('#fff5db') },
    uShadowColor: { value: new THREE.Color('#5a322d') },
  };
  const resolvedWindUniforms = options?.windUniforms ?? fallbackWindUniforms;
  const resolvedIsSoftwareGl = Boolean(options?.isSoftwareGl);
  const resolvedMaxAnisotropy = Math.max(
    1,
    Math.floor(options?.maxAnisotropy ?? getGlobalMaxTextureAnisotropy()),
  );

  // 1. Single 2048x2048 Texture Atlas + Single Plaza-Style Cel Shader Material
  const tex = createCasinoTexturePack();
  const atlas = createCasinoTextureAtlas(tex, resolvedMaxAnisotropy);
  const casinoBakedMaterial = createCasinoPlazaBakedMaterial(atlas.atlasTexture);
  const casinoStrokeMaterial = new THREE.MeshBasicMaterial({
    color: 0x452b1d,
    side: THREE.BackSide,
    fog: false,
  });
  const styler = createPlazaCasinoStyler(atlas, casinoBakedMaterial);

  // 2. Deep Evening Monte Carlo Cutaway Backdrop so warm champagne walls & mansard silhouette pop cleanly
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(68, 20, 14),
    new THREE.MeshBasicMaterial({
      color: '#181b26',
      side: THREE.BackSide,
      fog: false,
    }),
  );
  skyDome.raycast = () => {};
  root.add(skyDome);

  // 3. Sculpted Warm Luxury Casino Lights for Player Avatar, Dealers & Dynamic Props (rich contrast, no washout)
  const hemiLight = new THREE.HemisphereLight('#ffe7be', '#5c1a16', 0.78);
  hemiLight.position.set(0, 10, 0);
  root.add(hemiLight);

  const keyDirLight = new THREE.DirectionalLight('#ffdaa0', 0.68);
  keyDirLight.position.set(4, 10, 7);
  root.add(keyDirLight);

  const fillDirLight = new THREE.DirectionalLight('#ffd08a', 0.28);
  fillDirLight.position.set(-6, 7, -5);
  root.add(fillDirLight);

  const centerCarpetPointLight = new THREE.PointLight('#ffdc9a', 2.45, 17.5, 1.35);
  centerCarpetPointLight.name = 'CasinoCenterCarpetPointLight';
  centerCarpetPointLight.position.set(1.9, 3.45, 1.35);
  centerCarpetPointLight.castShadow = false;
  root.add(centerCarpetPointLight);

  const gamingFloorPointLight = new THREE.PointLight('#ffd488', 2.05, 15.5, 1.4);
  gamingFloorPointLight.name = 'CasinoGamingFloorPointLight';
  gamingFloorPointLight.position.set(-2.8, 3.45, -2.4);
  gamingFloorPointLight.castShadow = false;
  root.add(gamingFloorPointLight);

  // 4. Static Architecture + 1:1 Reference Assets + Dynamic Roulette Wheel Rotor
  const staticIndoorGroup = new THREE.Group();
  staticIndoorGroup.name = 'GrandCasinoStaticBakedGroup';
  root.add(staticIndoorGroup);

  const dynamicIndoorGroup = new THREE.Group();
  dynamicIndoorGroup.name = 'GrandCasinoDynamicGroup';
  root.add(dynamicIndoorGroup);

  const { rouletteRotor } = populateCasinoInteriorProps(
    staticIndoorGroup,
    dynamicIndoorGroup,
    styler,
    tex,
  );

  // Bake entire room shell + 1:1 furniture into 2 draw calls (1 opaque atlas+cel + 1 stroke),
  // and bake the rotating roulette rotor into 1 draw call!
  bakeCasinoGroup(staticIndoorGroup, casinoBakedMaterial, casinoStrokeMaterial);
  bakeCasinoGroup(rouletteRotor, casinoBakedMaterial, casinoStrokeMaterial);

  // 4B. Soft Warm Incandescent Candle Halos on all 17 Wall Sconces & 4 Chandeliers (1 GPU Points call)
  const haloCoords: number[] = [];
  const sconceCandleOffsets: ReadonlyArray<readonly [number, number, number]> = [
    [-0.12, 0.165, 0.11],
    [0.0, 0.155, 0.13],
    [0.12, 0.165, 0.11],
  ];
  for (const s of CASINO_WALL_SCONCE_SPECS) {
    const c = Math.cos(s.rotY);
    const sn = Math.sin(s.rotY);
    for (const [lx, ly, lz] of sconceCandleOffsets) {
      haloCoords.push(s.x + lx * c + lz * sn, s.y + ly, s.z - lx * sn + lz * c);
    }
  }
  for (const ch of CASINO_CHANDELIER_SPECS) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      haloCoords.push(
        ch.x + Math.sin(a) * 0.74 * ch.scale,
        ch.y - 0.92 * ch.scale,
        ch.z + Math.cos(a) * 0.74 * ch.scale,
      );
    }
  }
  const candleHaloTex = createCasinoCandleHaloTexture();
  const candleHaloGeo = new THREE.BufferGeometry();
  candleHaloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloCoords, 3));
  const candleHaloMat = new THREE.PointsMaterial({
    map: candleHaloTex,
    color: '#ffe29c',
    size: 0.36,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const candleHaloPoints = new THREE.Points(candleHaloGeo, candleHaloMat);
  candleHaloPoints.name = 'CasinoCandleHaloPoints';
  candleHaloPoints.raycast = () => {};
  root.add(candleHaloPoints);

  // 5. Exit Door Glowing Floor Pad at North Mahogany Double Doors
  const exitPad = buildGlowingDoorFloorArrowPad();
  exitPad.group.position.set(
    CASINO_STATION_TARGETS.exitDoor.x,
    0.035,
    CASINO_STATION_TARGETS.exitDoor.z,
  );
  root.add(exitPad.group);

  // 5B. Indoor Black City Transit Kiosk (North Wall promenade beside Sapphire Slot Bank)
  const casinoTransitKiosk = buildBlackCityTransitKioskMesh(
    resolvedWindUniforms,
    resolvedIsSoftwareGl,
  );
  casinoTransitKiosk.name = 'CityTransitKiosk3D_grand_casino_interior';
  casinoTransitKiosk.position.set(CASINO_TRANSIT_KIOSK.x, 0.015, CASINO_TRANSIT_KIOSK.z);
  casinoTransitKiosk.rotation.y = CASINO_TRANSIT_KIOSK.rotY;
  casinoTransitKiosk.scale.setScalar(CASINO_TRANSIT_KIOSK.scale);
  casinoTransitKiosk.userData.isTeleportKiosk = true;
  casinoTransitKiosk.userData.isCityTransitKiosk = true;
  casinoTransitKiosk.userData.stationId = 'grand_casino';
  casinoTransitKiosk.userData.teleportKind = 'city_transit_grand_casino';
  casinoTransitKiosk.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  root.add(casinoTransitKiosk);

  // 6. GPU-Instanced Interactive Station Chevrons (11 Chevrons -> 2 Draw Calls!)
  const markerSpecs: Array<{
    key: keyof CasinoInteriorSceneHandle['interactiveMarkers'];
    target: { x: number; z: number; markerY: number };
    scaleMult: number;
    idleColor: string;
  }> = [
    { key: 'cashierCage', target: CASINO_STATION_TARGETS.cashierCage, scaleMult: 1.1, idleColor: '#38bdf8' },
    { key: 'luxuryBar', target: CASINO_STATION_TARGETS.luxuryBar, scaleMult: 1.1, idleColor: '#38bdf8' },
    { key: 'transitKiosk', target: CASINO_STATION_TARGETS.transitKiosk, scaleMult: 1.05, idleColor: '#38bdf8' },
    { key: 'rouletteTable', target: CASINO_STATION_TARGETS.rouletteTable, scaleMult: 1.1, idleColor: '#38bdf8' },
    { key: 'blackjackCenter', target: CASINO_STATION_TARGETS.blackjackCenter, scaleMult: 1.0, idleColor: '#38bdf8' },
    { key: 'blackjackMidRight', target: CASINO_STATION_TARGETS.blackjackMidRight, scaleMult: 1.0, idleColor: '#38bdf8' },
    { key: 'blackjackEastSalon', target: CASINO_STATION_TARGETS.blackjackEastSalon, scaleMult: 1.0, idleColor: '#38bdf8' },
    { key: 'slotWestBank', target: CASINO_STATION_TARGETS.slotWestBank, scaleMult: 1.0, idleColor: '#22d3ee' },
    { key: 'slotIslandBank', target: CASINO_STATION_TARGETS.slotIslandBank, scaleMult: 1.0, idleColor: '#22d3ee' },
    { key: 'slotNorthBank', target: CASINO_STATION_TARGETS.slotNorthBank, scaleMult: 1.0, idleColor: '#22d3ee' },
    { key: 'slotEastBank', target: CASINO_STATION_TARGETS.slotEastBank, scaleMult: 1.0, idleColor: '#22d3ee' },
  ];

  const baseChevronGeo = new THREE.ConeGeometry(0.10, 0.20, 4);
  baseChevronGeo.rotateX(Math.PI);
  const baseChevronMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
  const chevronInst = new THREE.InstancedMesh(baseChevronGeo, baseChevronMat, markerSpecs.length);
  chevronInst.name = 'CasinoStationChevronInstanced';
  chevronInst.raycast = () => {};
  root.add(chevronInst);

  const strokeRef = createBlitzStrokeMesh(baseChevronGeo, 0.010, '#ffffff');
  let chevronStrokeInst: THREE.InstancedMesh | null = null;
  if (strokeRef) {
    chevronStrokeInst = new THREE.InstancedMesh(
      strokeRef.geometry,
      strokeRef.material,
      markerSpecs.length,
    );
    chevronStrokeInst.name = 'CasinoStationChevronStrokeInstanced';
    chevronStrokeInst.raycast = () => {};
    root.add(chevronStrokeInst);
  }

  // Lightweight state-holder proxies preserving the exact CompactInteractiveChevronMarker contract
  const makeProxyMarker = (
    target: { x: number; z: number; markerY: number },
    idleColor: string,
  ): CompactInteractiveChevronMarker => {
    const group = new THREE.Group();
    group.position.set(target.x, target.markerY, target.z);
    const chevronMat = new THREE.MeshBasicMaterial({ color: idleColor, fog: false });
    const chevronArrow = new THREE.Mesh(baseChevronGeo, chevronMat);
    group.add(chevronArrow);
    return { group, chevronArrow, chevronMat };
  };

  const interactiveMarkers = {
    cashierCage: makeProxyMarker(CASINO_STATION_TARGETS.cashierCage, '#38bdf8'),
    luxuryBar: makeProxyMarker(CASINO_STATION_TARGETS.luxuryBar, '#38bdf8'),
    transitKiosk: makeProxyMarker(CASINO_STATION_TARGETS.transitKiosk, '#38bdf8'),
    rouletteTable: makeProxyMarker(CASINO_STATION_TARGETS.rouletteTable, '#38bdf8'),
    blackjackCenter: makeProxyMarker(CASINO_STATION_TARGETS.blackjackCenter, '#38bdf8'),
    blackjackMidRight: makeProxyMarker(CASINO_STATION_TARGETS.blackjackMidRight, '#38bdf8'),
    blackjackEastSalon: makeProxyMarker(CASINO_STATION_TARGETS.blackjackEastSalon, '#38bdf8'),
    slotWestBank: makeProxyMarker(CASINO_STATION_TARGETS.slotWestBank, '#22d3ee'),
    slotIslandBank: makeProxyMarker(CASINO_STATION_TARGETS.slotIslandBank, '#22d3ee'),
    slotNorthBank: makeProxyMarker(CASINO_STATION_TARGETS.slotNorthBank, '#22d3ee'),
    slotEastBank: makeProxyMarker(CASINO_STATION_TARGETS.slotEastBank, '#22d3ee'),
  };

  // 7. GPU-Instanced Seat Disc Indicators (29 Dual-Disc Pairs -> 2 Draw Calls!)
  const seatCount = CASINO_INTERIOR_SEAT_SPOTS.length;
  const outerCoinGeo = new THREE.CylinderGeometry(1, 1, 1, 24);
  outerCoinGeo.rotateX(Math.PI / 2);
  const outerCoinMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    fog: false,
  });
  const outerCoinInst = new THREE.InstancedMesh(outerCoinGeo, outerCoinMat, seatCount);
  outerCoinInst.name = 'CasinoSeatOuterCoinInstanced';
  outerCoinInst.raycast = () => {};
  root.add(outerCoinInst);

  const innerCoinGeo = new THREE.CylinderGeometry(0.68, 0.68, 1, 20);
  innerCoinGeo.rotateX(Math.PI / 2);
  const innerCoinMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false,
  });
  const innerCoinInst = new THREE.InstancedMesh(innerCoinGeo, innerCoinMat, seatCount);
  innerCoinInst.name = 'CasinoSeatInnerCoinInstanced';
  innerCoinInst.raycast = () => {};
  root.add(innerCoinInst);

  const floorSpotIndicators = CASINO_INTERIOR_SEAT_SPOTS.map((spot) => {
    const coinRoot = new THREE.Group();
    coinRoot.position.set(spot.x, spot.indicatorHeightY, spot.z);
    const blueCoin = new THREE.Group();
    const greenCoin = new THREE.Group();
    greenCoin.visible = false;
    coinRoot.add(blueCoin, greenCoin);
    return { coinRoot, blueCoin, greenCoin };
  });

  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const dummyMatrix = new THREE.Matrix4();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const activeColor = new THREE.Color('#b8ff3c');
  const blueOuterCol = new THREE.Color('#38bdf8');
  const blueInnerCol = new THREE.Color('#7dd3fc');
  const greenOuterCol = new THREE.Color('#b8ff3c');
  const greenInnerCol = new THREE.Color('#d9f99d');
  const markerIdleColors = markerSpecs.map((s) => new THREE.Color(s.idleColor));

  const syncInstances = (
    timeSec: number,
    activeStationKind: CasinoStationInteractionKind | null,
    playerX: number,
    playerZ: number,
  ) => {
    // Nearest blackjack / slot bank proximity highlight
    const bjTargets = [
      CASINO_STATION_TARGETS.blackjackCenter,
      CASINO_STATION_TARGETS.blackjackMidRight,
      CASINO_STATION_TARGETS.blackjackEastSalon,
    ];
    let nearestBjIdx = -1;
    if (activeStationKind === 'blackjack_table') {
      let bestD = Infinity;
      bjTargets.forEach((bt, idx) => {
        const d = Math.hypot(playerX - bt.x, playerZ - bt.z);
        if (d < bestD) {
          bestD = d;
          nearestBjIdx = idx;
        }
      });
    }

    const slotTargets = [
      CASINO_STATION_TARGETS.slotWestBank,
      CASINO_STATION_TARGETS.slotIslandBank,
      CASINO_STATION_TARGETS.slotNorthBank,
      CASINO_STATION_TARGETS.slotEastBank,
    ];
    let nearestSlotIdx = -1;
    if (activeStationKind === 'slot_machine') {
      let bestD = Infinity;
      slotTargets.forEach((st, idx) => {
        const d = Math.hypot(playerX - st.x, playerZ - st.z);
        if (d < bestD) {
          bestD = d;
          nearestSlotIdx = idx;
        }
      });
    }

    const activeFlags = [
      activeStationKind === 'cashier_cage',
      activeStationKind === 'luxury_bar',
      activeStationKind === 'transit_kiosk',
      activeStationKind === 'roulette_table',
      nearestBjIdx === 0,
      nearestBjIdx === 1,
      nearestBjIdx === 2,
      nearestSlotIdx === 0,
      nearestSlotIdx === 1,
      nearestSlotIdx === 2,
      nearestSlotIdx === 3,
    ];

    for (let idx = 0; idx < markerSpecs.length; idx++) {
      const spec = markerSpecs[idx];
      const isActive = activeFlags[idx];
      const proxy = interactiveMarkers[spec.key];
      const s = spec.scaleMult * (isActive ? 1.18 : 1.0);
      const bobY = spec.target.markerY + Math.sin(timeSec * 3.6 + idx * 0.5) * 0.04;
      const rotY = timeSec * 1.6 + idx * 0.4;

      proxy.chevronArrow.position.y = bobY - spec.target.markerY;
      proxy.chevronArrow.rotation.y = rotY;
      proxy.chevronArrow.scale.setScalar(s);
      proxy.chevronMat.color.copy(isActive ? activeColor : markerIdleColors[idx]);

      dummyPos.set(spec.target.x, bobY, spec.target.z);
      dummyQuat.setFromAxisAngle(yAxis, rotY);
      dummyScale.setScalar(s);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      chevronInst.setMatrixAt(idx, dummyMatrix);
      chevronInst.setColorAt(idx, isActive ? activeColor : markerIdleColors[idx]);
      if (chevronStrokeInst) {
        chevronStrokeInst.setMatrixAt(idx, dummyMatrix);
      }
    }
    chevronInst.instanceMatrix.needsUpdate = true;
    if (chevronInst.instanceColor) chevronInst.instanceColor.needsUpdate = true;
    if (chevronStrokeInst) chevronStrokeInst.instanceMatrix.needsUpdate = true;

    for (let idx = 0; idx < seatCount; idx++) {
      const spot = CASINO_INTERIOR_SEAT_SPOTS[idx];
      const entry = floorSpotIndicators[idx];
      if (!entry.coinRoot.visible) {
        dummyPos.set(spot.x, spot.indicatorHeightY, spot.z);
        dummyQuat.identity();
        dummyScale.set(0, 0, 0);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        outerCoinInst.setMatrixAt(idx, dummyMatrix);
        innerCoinInst.setMatrixAt(idx, dummyMatrix);
        outerCoinInst.setColorAt(idx, blueOuterCol);
        innerCoinInst.setColorAt(idx, blueInnerCol);
        continue;
      }

      const isGreen = entry.greenCoin.visible;
      const baseY = spot.indicatorHeightY;
      const posY = baseY + Math.sin(timeSec * 3.4 + idx * 0.7) * 0.022;
      const rotY = timeSec * 2.0 + idx * 0.5;
      entry.coinRoot.position.y = posY;
      entry.coinRoot.rotation.y = rotY;

      const r =
        (isGreen
          ? CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorGreenRadiusM
          : CAFE_GLOBAL_SCALE_SPEC.interiorSeatIndicatorBlueRadiusM) * 0.95;
      const thick = (isGreen ? 0.020 : 0.018) * 0.95;
      const innerThick = thick + 0.003 * 0.95;

      dummyPos.set(spot.x, posY, spot.z);
      dummyQuat.setFromAxisAngle(yAxis, rotY);

      dummyScale.set(r, r, thick);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      outerCoinInst.setMatrixAt(idx, dummyMatrix);
      outerCoinInst.setColorAt(idx, isGreen ? greenOuterCol : blueOuterCol);

      dummyScale.set(r, r, innerThick);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      innerCoinInst.setMatrixAt(idx, dummyMatrix);
      innerCoinInst.setColorAt(idx, isGreen ? greenInnerCol : blueInnerCol);
    }
    outerCoinInst.instanceMatrix.needsUpdate = true;
    innerCoinInst.instanceMatrix.needsUpdate = true;
    if (outerCoinInst.instanceColor) outerCoinInst.instanceColor.needsUpdate = true;
    if (innerCoinInst.instanceColor) innerCoinInst.instanceColor.needsUpdate = true;
  };

  // Initialize instance matrices and colors cleanly prior to first render, then compute tight frustum bounds
  syncInstances(0, null, 0, 0);
  computeInstancedBoundingVolumes(chevronInst, { padding: 0.35, frustumCulled: true });
  if (chevronStrokeInst) {
    computeInstancedBoundingVolumes(chevronStrokeInst, { padding: 0.35, frustumCulled: true });
  }
  computeInstancedBoundingVolumes(outerCoinInst, { padding: 0.25, frustumCulled: true });
  computeInstancedBoundingVolumes(innerCoinInst, { padding: 0.25, frustumCulled: true });

  const updateVisuals = (
    timeSec: number,
    activeStationKind: CasinoStationInteractionKind | null = null,
    playerX = 0,
    playerZ = 0,
  ) => {
    // 1. Smoothly spin the baked European Roulette rotor
    rouletteRotor.rotation.y = timeSec * 1.45;

    // 2. Exit door floor pad pulse
    const nearExit = activeStationKind === 'exit_door';
    exitPad.pulseMat.color.set(nearExit ? '#b8ff3c' : '#38bdf8');
    exitPad.innerDiscMat.color.set(nearExit ? '#84cc16' : '#0ea5e9');
    exitPad.arrowMat.color.set(nearExit ? '#b8ff3c' : '#38bdf8');
    exitPad.chevronArrow.scale.setScalar(nearExit ? 1.14 : 1.0);
    exitPad.pulseMat.opacity = 0.55 + Math.sin(timeSec * 3.8) * 0.25;
    exitPad.chevronArrow.position.y = 0.65 + Math.sin(timeSec * 3.5) * 0.12;
    exitPad.chevronArrow.rotation.y = timeSec * 1.4;

    // 3. GPU-instanced station chevrons + 29 seat discs
    syncInstances(timeSec, activeStationKind, playerX, playerZ);
  };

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
    for (const marker of Object.values(interactiveMarkers)) {
      marker.chevronMat.dispose();
    }
    atlas.atlasTexture.dispose();
    candleHaloTex.dispose();
    candleHaloGeo.dispose();
    candleHaloMat.dispose();
    for (const t of tex.allTextures) {
      t.dispose();
    }
  };

  applyMaxTextureFilteringToObject(root, resolvedMaxAnisotropy, true);

  return {
    root,
    transitKioskGroup: casinoTransitKiosk,
    floorSpotIndicators,
    interactiveMarkers,
    updateVisuals,
    dispose,
  };
}
