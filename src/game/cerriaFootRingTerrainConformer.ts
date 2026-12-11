import * as THREE from 'three';

export interface ConformingFootRingSampleContext {
  scene: THREE.Scene;
  getTerrainElevation: (worldX: number, worldZ: number) => number;
  getCurvatureYOffset?: (worldX: number, worldZ: number) => number;
  isIgnoredObject?: (obj: THREE.Object3D) => boolean;
}

interface IndexedMeshEntry {
  mesh: THREE.Mesh;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const SKIP_STATIC_NAME_RE =
  /Sky|Cloud|Horizon|Water|Ocean|River|Pond|Glass|Window|Neon|Glow|Halo|Beam|Sign|AFrame|Bench|Chair|Stool|Umbrella|Planter|Shrub|Flower|Tree|Leaf|Leaves|Foliage|Grass|Lamp|Post|Pole|Scooter|Bike|Car|Truck|Tank|Tram|Npc|Buddy|Avatar|Shadow|Ring|Beacon|Marker|Arrow|Triangle|Sparkle|Flame|Bubble|Smoke/i;

// 2m XZ spatial grid cells for O(1) triangle lookup without brute-force Raycaster traversal
const TRI_CELL_SIZE_M = 2.0;
const INV_TRI_CELL_SIZE = 1 / TRI_CELL_SIZE_M;
// 15 floats per world-baked upward-facing triangle:
// [ax, ay, az, bx, by, bz, cx, cy, cz, minX, maxX, minY, maxY, minZ, maxZ]
const TRI_STRIDE = 15;
const MAX_CELLS_PER_TRI = 24;

// Height-delta thresholds (meters) separating smooth terrain slopes / low urban curbs
// from steep vertical drop-offs (pier/dock/balcony/terrace edges) or abrupt walls.
// Within the blend band, overhanging vertices smoothly return to the character's standing
// plane so the foot ring never stretches vertically into a "curtain" over ledges.
export const FOOT_RING_CONFORM_DROP_BLEND_START = 0.16;
export const FOOT_RING_CONFORM_DROP_BLEND_END = 0.24;
export const FOOT_RING_CONFORM_RISE_BLEND_START = 0.18;
export const FOOT_RING_CONFORM_RISE_BLEND_END = 0.26;

export function resolveConformingSampleY(
  sampledY: number,
  referenceSurfY: number,
): number {
  const delta = sampledY - referenceSurfY;
  if (delta < -FOOT_RING_CONFORM_DROP_BLEND_START) {
    const drop = -delta;
    if (drop >= FOOT_RING_CONFORM_DROP_BLEND_END) {
      return referenceSurfY;
    }
    const t =
      (drop - FOOT_RING_CONFORM_DROP_BLEND_START) /
      (FOOT_RING_CONFORM_DROP_BLEND_END - FOOT_RING_CONFORM_DROP_BLEND_START);
    const s = t * t * (3 - 2 * t);
    return sampledY + (referenceSurfY - sampledY) * s;
  }
  if (delta > FOOT_RING_CONFORM_RISE_BLEND_START) {
    if (delta >= FOOT_RING_CONFORM_RISE_BLEND_END) {
      return referenceSurfY;
    }
    const t =
      (delta - FOOT_RING_CONFORM_RISE_BLEND_START) /
      (FOOT_RING_CONFORM_RISE_BLEND_END - FOOT_RING_CONFORM_RISE_BLEND_START);
    const s = t * t * (3 - 2 * t);
    return sampledY + (referenceSurfY - sampledY) * s;
  }
  return sampledY;
}

function cellKey(cx: number, cz: number): number {
  // Deterministic 2D integer hash for grid coords in [-1024..+1024]
  return ((cx + 1024) << 12) | (cz + 1024);
}

/**
 * Builds an indexed circular band lying in local XY (mapped to world XZ via rotation.x = -PI/2),
 * storing base (lx, ly) pairs so per-frame conformation only updates vertex Z (= world Y offset).
 */
export function createConformingRingGeometry(
  innerRadius: number,
  outerRadius: number,
  segments = 36,
): THREE.BufferGeometry {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const baseXY = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const innerIdx = i * 2;
    const ix = cos * innerRadius;
    const iy = sin * innerRadius;
    positions[innerIdx * 3] = ix;
    positions[innerIdx * 3 + 1] = iy;
    positions[innerIdx * 3 + 2] = 0;
    normals[innerIdx * 3 + 2] = 1;
    uvs[innerIdx * 2] = t;
    uvs[innerIdx * 2 + 1] = 0;
    baseXY[innerIdx * 2] = ix;
    baseXY[innerIdx * 2 + 1] = iy;

    const outerIdx = i * 2 + 1;
    const ox = cos * outerRadius;
    const oy = sin * outerRadius;
    positions[outerIdx * 3] = ox;
    positions[outerIdx * 3 + 1] = oy;
    positions[outerIdx * 3 + 2] = 0;
    normals[outerIdx * 3 + 2] = 1;
    uvs[outerIdx * 2] = t;
    uvs[outerIdx * 2 + 1] = 1;
    baseXY[outerIdx * 2] = ox;
    baseXY[outerIdx * 2 + 1] = oy;

    if (i < segments) {
      const a = innerIdx;
      const b = outerIdx;
      const c = outerIdx + 2;
      const d = innerIdx + 2;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.userData.conformingBaseXY = baseXY;
  geo.userData.conformingKind = 'ring';
  geo.userData.conformingSegments = segments;
  geo.userData.conformingInnerRatio = outerRadius > 1e-4 ? innerRadius / outerRadius : 0.85;
  geo.userData.conformingCache = {
    x: NaN,
    z: NaN,
    rootY: NaN,
    yaw: NaN,
    scale: NaN,
    indoor: false,
    rev: -1,
  };
  return geo;
}

/**
 * Builds a 2-ring radial glow disc (center + mid-ring + outer-ring) so inner glow discs
 * also bend smoothly over steps, curbs, and terrain slopes alongside the outer ring.
 */
export function createConformingDiscGeometry(
  outerRadius: number,
  segments = 36,
): THREE.BufferGeometry {
  const midRadius = outerRadius * 0.54;
  // 1 center + (segments+1) mid + (segments+1) outer
  const ringStride = segments + 1;
  const vertCount = 1 + ringStride * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const baseXY = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  normals[2] = 1;
  uvs[0] = 0.5;
  uvs[1] = 0.5;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const midIdx = 1 + i;
    const mx = cos * midRadius;
    const my = sin * midRadius;
    positions[midIdx * 3] = mx;
    positions[midIdx * 3 + 1] = my;
    positions[midIdx * 3 + 2] = 0;
    normals[midIdx * 3 + 2] = 1;
    uvs[midIdx * 2] = 0.5 + cos * 0.27;
    uvs[midIdx * 2 + 1] = 0.5 + sin * 0.27;
    baseXY[midIdx * 2] = mx;
    baseXY[midIdx * 2 + 1] = my;

    const outerIdx = 1 + ringStride + i;
    const ox = cos * outerRadius;
    const oy = sin * outerRadius;
    positions[outerIdx * 3] = ox;
    positions[outerIdx * 3 + 1] = oy;
    positions[outerIdx * 3 + 2] = 0;
    normals[outerIdx * 3 + 2] = 1;
    uvs[outerIdx * 2] = 0.5 + cos * 0.5;
    uvs[outerIdx * 2 + 1] = 0.5 + sin * 0.5;
    baseXY[outerIdx * 2] = ox;
    baseXY[outerIdx * 2 + 1] = oy;

    if (i < segments) {
      // Center fan
      indices.push(0, midIdx, midIdx + 1);
      // Outer annulus between mid-ring and outer-ring
      indices.push(midIdx, outerIdx, outerIdx + 1, midIdx, outerIdx + 1, midIdx + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.userData.conformingBaseXY = baseXY;
  geo.userData.conformingKind = 'disc';
  geo.userData.conformingSegments = segments;
  geo.userData.conformingMidRatio = 0.54;
  geo.userData.conformingCache = {
    x: NaN,
    z: NaN,
    rootY: NaN,
    yaw: NaN,
    scale: NaN,
    indoor: false,
    rev: -1,
  };
  return geo;
}

export class FootRingTerrainConformer {
  private readonly ctx: ConformingFootRingSampleContext;
  private indexedMeshes: IndexedMeshEntry[] = [];
  private meshVisStamp = new Int32Array(0);
  private meshVisValue = new Uint8Array(0);
  private visStamp = 1;
  private lastVisFrameMs = -1;

  private triData = new Float32Array(0);
  private triMeshIdx = new Uint16Array(0);
  private triCount = 0;
  private triCells = new Map<number, number[]>();
  private largeTriIndices: number[] = [];

  private cacheBuilt = false;
  private cacheRevision = 0;
  private lastStaticChildCount = -1;
  private lastBuildMs = 0;

  private readonly scratchBox = new THREE.Box3();
  private readonly standingGroundCache = new Map<number, number>();
  private standingGroundCacheRev = -1;
  private standingGroundCacheClearMs = 0;

  // Reusable sample buffers (avoid per-frame allocations)
  private outerSampleBuf = new Float32Array(64);
  private midSampleBuf = new Float32Array(64);
  private fullOuterBuf = new Float32Array(128);
  private fullInnerBuf = new Float32Array(128);
  private fullMidBuf = new Float32Array(128);

  constructor(ctx: ConformingFootRingSampleContext) {
    this.ctx = ctx;
  }

  public invalidateCache(): void {
    this.cacheBuilt = false;
    this.standingGroundCache.clear();
  }

  private isSubtreeWalkableVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      if (cur.userData?.disableNpcOutline || cur.userData?.isDynamicActor) return false;
      if (this.ctx.isIgnoredObject?.(cur)) return false;
      if (cur.name && SKIP_STATIC_NAME_RE.test(cur.name)) return false;
      cur = cur.parent;
    }
    return true;
  }

  private countTopLevelStaticChildren(): number {
    const children = this.ctx.scene.children;
    let count = 0;
    for (let i = 0; i < children.length; i++) {
      const obj = children[i];
      if (obj.userData?.disableNpcOutline || obj.userData?.isDynamicActor) continue;
      if (this.ctx.isIgnoredObject?.(obj)) continue;
      if (obj.name && SKIP_STATIC_NAME_RE.test(obj.name)) continue;
      count++;
    }
    return count;
  }

  private advanceVisFrame(nowMs: number): void {
    if (nowMs !== this.lastVisFrameMs) {
      this.visStamp++;
      this.lastVisFrameMs = nowMs;
      if (nowMs - this.standingGroundCacheClearMs > 220) {
        this.standingGroundCache.clear();
        this.standingGroundCacheClearMs = nowMs;
      }
    }
  }

  private isIndexedMeshVisible(meshIdx: number): boolean {
    if (this.meshVisStamp[meshIdx] === this.visStamp) {
      return this.meshVisValue[meshIdx] === 1;
    }
    const visible = this.isSubtreeWalkableVisible(this.indexedMeshes[meshIdx].mesh);
    this.meshVisStamp[meshIdx] = this.visStamp;
    this.meshVisValue[meshIdx] = visible ? 1 : 0;
    return visible;
  }

  private ensureCache(nowMs: number): void {
    const staticChildCount = this.countTopLevelStaticChildren();
    if (this.cacheBuilt && staticChildCount === this.lastStaticChildCount) {
      return;
    }
    if (this.cacheBuilt && nowMs - this.lastBuildMs < 600) {
      return;
    }

    this.indexedMeshes = [];
    this.triCells.clear();
    this.largeTriIndices = [];
    this.ctx.scene.updateMatrixWorld(true);

    const rawTris: number[] = [];
    const rawTriMeshes: number[] = [];
    const stack: THREE.Object3D[] = [...this.ctx.scene.children];

    while (stack.length > 0) {
      const obj = stack.pop()!;
      if (!obj.visible) continue;
      if (obj.userData?.disableNpcOutline || obj.userData?.isDynamicActor) continue;
      if (this.ctx.isIgnoredObject?.(obj)) continue;
      if (obj.name && SKIP_STATIC_NAME_RE.test(obj.name)) continue;

      if (
        obj instanceof THREE.InstancedMesh ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.Sprite
      ) {
        continue;
      }

      if (obj instanceof THREE.Mesh && obj.geometry) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isGhostTransparent =
          Boolean(mat && mat.transparent && typeof mat.opacity === 'number' && mat.opacity < 0.35);
        if (!isGhostTransparent) {
          this.scratchBox.setFromObject(obj);
          if (!this.scratchBox.isEmpty()) {
            const sizeX = this.scratchBox.max.x - this.scratchBox.min.x;
            const sizeY = this.scratchBox.max.y - this.scratchBox.min.y;
            const sizeZ = this.scratchBox.max.z - this.scratchBox.min.z;
            if (sizeX >= 0.32 && sizeZ >= 0.32 && sizeY <= 2.9) {
              const spanCellX = Math.floor(this.scratchBox.max.x / 8) - Math.floor(this.scratchBox.min.x / 8);
              const spanCellZ = Math.floor(this.scratchBox.max.z / 8) - Math.floor(this.scratchBox.min.z / 8);
              if (spanCellX <= 24 && spanCellZ <= 24) {
                const meshIdx = this.indexedMeshes.length;
                if (meshIdx < 65535) {
                  this.indexedMeshes.push({
                    mesh: obj,
                    minX: this.scratchBox.min.x,
                    maxX: this.scratchBox.max.x,
                    minY: this.scratchBox.min.y,
                    maxY: this.scratchBox.max.y,
                    minZ: this.scratchBox.min.z,
                    maxZ: this.scratchBox.max.z,
                  });

                  const geo = obj.geometry;
                  const pos = geo.getAttribute('position');
                  if (pos && pos.count >= 3) {
                    const index = geo.index;
                    const triTotal = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
                    const e = obj.matrixWorld.elements;
                    const m00 = e[0], m01 = e[4], m02 = e[8], m03 = e[12];
                    const m10 = e[1], m11 = e[5], m12 = e[9], m13 = e[13];
                    const m20 = e[2], m21 = e[6], m22 = e[10], m23 = e[14];
                    const det = obj.matrixWorld.determinant();
                    const detSign = det < 0 ? -1 : 1;
                    const side = mat?.side ?? THREE.FrontSide;
                    const isDoubleSide = side === THREE.DoubleSide;
                    const isBackSide = side === THREE.BackSide;

                    for (let t = 0; t < triTotal; t++) {
                      const i0 = index ? index.getX(t * 3) : t * 3;
                      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
                      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

                      const lx0 = pos.getX(i0), ly0 = pos.getY(i0), lz0 = pos.getZ(i0);
                      const lx1 = pos.getX(i1), ly1 = pos.getY(i1), lz1 = pos.getZ(i1);
                      const lx2 = pos.getX(i2), ly2 = pos.getY(i2), lz2 = pos.getZ(i2);

                      const ax = m00 * lx0 + m01 * ly0 + m02 * lz0 + m03;
                      const ay = m10 * lx0 + m11 * ly0 + m12 * lz0 + m13;
                      const az = m20 * lx0 + m21 * ly0 + m22 * lz0 + m23;

                      const bx = m00 * lx1 + m01 * ly1 + m02 * lz1 + m03;
                      const by = m10 * lx1 + m11 * ly1 + m12 * lz1 + m13;
                      const bz = m20 * lx1 + m21 * ly1 + m22 * lz1 + m23;

                      const cx = m00 * lx2 + m01 * ly2 + m02 * lz2 + m03;
                      const cy = m10 * lx2 + m11 * ly2 + m12 * lz2 + m13;
                      const cz = m20 * lx2 + m21 * ly2 + m22 * lz2 + m23;

                      // Cross product (B - A) x (C - A) in world space
                      const abx = bx - ax, aby = by - ay, abz = bz - az;
                      const acx = cx - ax, acy = cy - ay, acz = cz - az;
                      const nx = aby * acz - abz * acy;
                      const ny = abz * acx - abx * acz;
                      const nz = abx * acy - aby * acx;
                      const nLenSq = nx * nx + ny * ny + nz * nz;
                      if (nLenSq < 1e-12) continue;
                      const nyNorm = (ny / Math.sqrt(nLenSq)) * detSign;

                      if (isDoubleSide) {
                        if (Math.abs(nyNorm) < 0.72) continue;
                      } else if (isBackSide) {
                        if (-nyNorm < 0.72) continue;
                      } else {
                        if (nyNorm < 0.72) continue;
                      }

                      const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
                      const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
                      const minY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
                      const maxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
                      const minZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
                      const maxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);

                      const triIdx = rawTriMeshes.length;
                      rawTriMeshes.push(meshIdx);
                      rawTris.push(
                        ax, ay, az,
                        bx, by, bz,
                        cx, cy, cz,
                        minX, maxX,
                        minY, maxY,
                        minZ, maxZ,
                      );

                      const cMinX = Math.floor(minX * INV_TRI_CELL_SIZE);
                      const cMaxX = Math.floor(maxX * INV_TRI_CELL_SIZE);
                      const cMinZ = Math.floor(minZ * INV_TRI_CELL_SIZE);
                      const cMaxZ = Math.floor(maxZ * INV_TRI_CELL_SIZE);
                      const cellCount = (cMaxX - cMinX + 1) * (cMaxZ - cMinZ + 1);
                      if (cellCount > MAX_CELLS_PER_TRI) {
                        this.largeTriIndices.push(triIdx);
                      } else {
                        for (let gcx = cMinX; gcx <= cMaxX; gcx++) {
                          for (let gcz = cMinZ; gcz <= cMaxZ; gcz++) {
                            const key = cellKey(gcx, gcz);
                            let bucket = this.triCells.get(key);
                            if (!bucket) {
                              bucket = [];
                              this.triCells.set(key, bucket);
                            }
                            bucket.push(triIdx);
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      for (let i = 0; i < obj.children.length; i++) {
        stack.push(obj.children[i]);
      }
    }

    this.triCount = rawTriMeshes.length;
    this.triData = new Float32Array(rawTris);
    this.triMeshIdx = new Uint16Array(rawTriMeshes);
    this.meshVisStamp = new Int32Array(this.indexedMeshes.length);
    this.meshVisValue = new Uint8Array(this.indexedMeshes.length);

    this.cacheBuilt = true;
    this.cacheRevision += 1;
    this.lastStaticChildCount = staticChildCount;
    this.lastBuildMs = nowMs;
    this.standingGroundCache.clear();
    this.standingGroundCacheRev = this.cacheRevision;
  }

  private sampleSurfaceYFast(
    worldX: number,
    worldZ: number,
    refBaseY: number,
    maxStepUp = 0.24,
  ): number {
    const curveY = this.ctx.getCurvatureYOffset ? this.ctx.getCurvatureYOffset(worldX, worldZ) : 0;
    const analyticY = this.ctx.getTerrainElevation(worldX, worldZ) + curveY;
    if (this.triCount === 0) {
      return analyticY;
    }

    const maxAllowedHitY = Math.max(analyticY, refBaseY) + maxStepUp;
    const minAllowedHitY = analyticY - 0.14;
    let bestY = analyticY;

    const td = this.triData;
    const tm = this.triMeshIdx;

    const testTriList = (list: number[] | undefined) => {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const triIdx = list[i];
        const o = triIdx * TRI_STRIDE;
        if (
          worldX < td[o + 9] ||
          worldX > td[o + 10] ||
          worldZ < td[o + 13] ||
          worldZ > td[o + 14] ||
          td[o + 12] < minAllowedHitY ||
          td[o + 11] > maxAllowedHitY
        ) {
          continue;
        }
        if (td[o + 12] <= bestY) {
          continue;
        }
        if (!this.isIndexedMeshVisible(tm[triIdx])) {
          continue;
        }

        const ax = td[o], ay = td[o + 1], az = td[o + 2];
        const bx = td[o + 3], by = td[o + 4], bz = td[o + 5];
        const cx = td[o + 6], cy = td[o + 7], cz = td[o + 8];

        const v0x = cx - ax;
        const v0z = cz - az;
        const v1x = bx - ax;
        const v1z = bz - az;
        const v2x = worldX - ax;
        const v2z = worldZ - az;

        const dot00 = v0x * v0x + v0z * v0z;
        const dot01 = v0x * v1x + v0z * v1z;
        const dot02 = v0x * v2x + v0z * v2z;
        const dot11 = v1x * v1x + v1z * v1z;
        const dot12 = v1x * v2x + v1z * v2z;

        const denom = dot00 * dot11 - dot01 * dot01;
        if (denom > -1e-10 && denom < 1e-10) continue;
        const invDenom = 1 / denom;
        const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
        const v = (dot00 * dot12 - dot01 * dot02) * invDenom;

        if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) {
          const hy = ay + u * (cy - ay) + v * (by - ay);
          if (hy <= maxAllowedHitY && hy >= minAllowedHitY && hy > bestY) {
            bestY = hy;
          }
        }
      }
    };

    const gcx = Math.floor(worldX * INV_TRI_CELL_SIZE);
    const gcz = Math.floor(worldZ * INV_TRI_CELL_SIZE);
    testTriList(this.triCells.get(cellKey(gcx, gcz)));
    if (this.largeTriIndices.length > 0) {
      testTriList(this.largeTriIndices);
    }

    return bestY;
  }

  /**
   * Computes exact standing Y at (worldX, worldZ) including low raised cobblestone aprons,
   * border curbs, and steps up to +0.24m above analytic terrain elevation.
   */
  public sampleStandingGroundY(
    worldX: number,
    worldZ: number,
    nowMs = performance.now(),
  ): number {
    this.ensureCache(nowMs);
    this.advanceVisFrame(nowMs);
    const curveY = this.ctx.getCurvatureYOffset ? this.ctx.getCurvatureYOffset(worldX, worldZ) : 0;
    const analyticY = this.ctx.getTerrainElevation(worldX, worldZ) + curveY;
    if (this.triCount === 0) return analyticY;

    const qx = Math.round(worldX * 50) + 32768;
    const qz = Math.round(worldZ * 50) + 32768;
    const cacheKey = (qx << 16) | (qz & 0xffff);
    if (this.standingGroundCacheRev === this.cacheRevision) {
      const cached = this.standingGroundCache.get(cacheKey);
      if (cached !== undefined) {
        return cached;
      }
    } else {
      this.standingGroundCache.clear();
      this.standingGroundCacheRev = this.cacheRevision;
    }

    const sampled = this.sampleSurfaceYFast(worldX, worldZ, analyticY, 0.24);
    if (this.standingGroundCache.size > 320) {
      this.standingGroundCache.clear();
    }
    this.standingGroundCache.set(cacheKey, sampled);
    return sampled;
  }

  private applyFlatIndoorGeometry(geo: THREE.BufferGeometry, localZ: number): void {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, localZ);
    }
    pos.needsUpdate = true;
  }

  /**
   * Adapts a foot ring mesh (plus optional child glow disc) vertex-by-vertex to terrain slopes
   * and raised architectural slabs/aprons/curbs so the ring never clips into the ground.
   */
  public conformRingMesh(opts: {
    ringMesh: THREE.Mesh;
    centerX: number;
    centerZ: number;
    rootWorldY: number;
    ringScale?: number;
    parentYawY?: number;
    spinLocalZ?: number;
    clearanceY?: number;
    discMesh?: THREE.Mesh | null;
    discClearanceY?: number;
    isFlatIndoorMode?: boolean;
    nowMs?: number;
  }): void {
    const {
      ringMesh,
      centerX,
      centerZ,
      rootWorldY,
      ringScale = 1.0,
      parentYawY = 0,
      spinLocalZ = 0,
      clearanceY = 0.032,
      discMesh = null,
      discClearanceY = 0.022,
      isFlatIndoorMode = false,
      nowMs = performance.now(),
    } = opts;

    if (!ringMesh.visible) return;
    const ringGeo = ringMesh.geometry as THREE.BufferGeometry | undefined;
    if (!ringGeo) return;
    const ringBaseXY = ringGeo.userData?.conformingBaseXY as Float32Array | undefined;
    if (!ringBaseXY) return;

    const cache = ringGeo.userData.conformingCache as {
      x: number;
      z: number;
      rootY: number;
      yaw: number;
      scale: number;
      indoor: boolean;
      rev: number;
    };

    const effectiveYaw = parentYawY - spinLocalZ;
    if (!isFlatIndoorMode) {
      this.ensureCache(nowMs);
      this.advanceVisFrame(nowMs);
    }

    const sameSpot =
      cache &&
      cache.indoor === isFlatIndoorMode &&
      cache.rev === (isFlatIndoorMode ? 0 : this.cacheRevision) &&
      Math.abs(cache.x - centerX) < 0.016 &&
      Math.abs(cache.z - centerZ) < 0.016 &&
      Math.abs(cache.rootY - rootWorldY) < 0.006 &&
      Math.abs(cache.yaw - effectiveYaw) < 0.035 &&
      Math.abs(cache.scale - ringScale) < 0.005;

    if (sameSpot) return;

    if (isFlatIndoorMode) {
      this.applyFlatIndoorGeometry(ringGeo, clearanceY / Math.max(0.05, ringScale));
      if (discMesh?.geometry) {
        this.applyFlatIndoorGeometry(
          discMesh.geometry as THREE.BufferGeometry,
          discClearanceY / Math.max(0.05, ringScale),
        );
      }
      if (cache) {
        cache.x = centerX;
        cache.z = centerZ;
        cache.rootY = rootWorldY;
        cache.yaw = effectiveYaw;
        cache.scale = ringScale;
        cache.indoor = true;
        cache.rev = 0;
      }
      return;
    }

    const safeScale = Math.max(0.05, ringScale);
    const invScale = 1 / safeScale;
    const cosSpin = Math.cos(spinLocalZ);
    const sinSpin = Math.sin(spinLocalZ);
    const cosParent = Math.cos(parentYawY);
    const sinParent = Math.sin(parentYawY);

    const rawCenterSurfY = this.sampleSurfaceYFast(centerX, centerZ, rootWorldY, 0.24);
    const centerSurfY =
      rootWorldY - rawCenterSurfY > FOOT_RING_CONFORM_DROP_BLEND_END
        ? rootWorldY
        : rawCenterSurfY;

    const sampleLocalXY = (lx: number, ly: number): number => {
      const rx = lx * cosSpin - ly * sinSpin;
      const ry = lx * sinSpin + ly * cosSpin;
      const ox = rx * safeScale;
      const oz = -ry * safeScale;
      const wx = centerX + ox * cosParent + oz * sinParent;
      const wz = centerZ - ox * sinParent + oz * cosParent;
      const rawY = this.sampleSurfaceYFast(wx, wz, rootWorldY, 0.24);
      return resolveConformingSampleY(rawY, centerSurfY);
    };

    const ringKind = ringGeo.userData?.conformingKind as 'ring' | 'disc' | undefined;
    const ringSegs = ringGeo.userData?.conformingSegments as number | undefined;
    const ringPos = ringGeo.getAttribute('position') as THREE.BufferAttribute | undefined;

    if (ringPos && ringKind === 'ring' && typeof ringSegs === 'number' && ringSegs >= 8 && ringSegs <= 64) {
      const stride = ringSegs >= 24 ? 2 : 1;
      const sampleCount = Math.ceil(ringSegs / stride);
      if (this.outerSampleBuf.length < sampleCount) {
        this.outerSampleBuf = new Float32Array(sampleCount);
      }
      if (this.fullOuterBuf.length < ringSegs) {
        this.fullOuterBuf = new Float32Array(ringSegs);
        this.fullInnerBuf = new Float32Array(ringSegs);
      }

      let minOuterY = Infinity;
      let maxOuterY = -Infinity;
      let maxDeltaCenter = 0;

      for (let k = 0; k < sampleCount; k++) {
        const seg = k * stride;
        const outerIdx = seg * 2 + 1;
        const hy = sampleLocalXY(ringBaseXY[outerIdx * 2], ringBaseXY[outerIdx * 2 + 1]);
        this.outerSampleBuf[k] = hy;
        if (hy < minOuterY) minOuterY = hy;
        if (hy > maxOuterY) maxOuterY = hy;
        const dc = Math.abs(hy - centerSurfY);
        if (dc > maxDeltaCenter) maxDeltaCenter = dc;
      }

      const hasStepVariation = maxOuterY - minOuterY > 0.012 || maxDeltaCenter > 0.012;
      const innerRatio = (ringGeo.userData?.conformingInnerRatio as number | undefined) ?? 0.88;

      for (let k = 0; k < sampleCount; k++) {
        const seg = k * stride;
        const outerY = this.outerSampleBuf[k];
        this.fullOuterBuf[seg] = outerY;
        if (hasStepVariation) {
          const innerIdx = seg * 2;
          this.fullInnerBuf[seg] = sampleLocalXY(
            ringBaseXY[innerIdx * 2],
            ringBaseXY[innerIdx * 2 + 1],
          );
        } else {
          this.fullInnerBuf[seg] = centerSurfY + (outerY - centerSurfY) * innerRatio;
        }
      }

      if (stride === 2) {
        for (let seg = 1; seg < ringSegs; seg += 2) {
          const prev = seg - 1;
          const next = seg + 1 < ringSegs ? seg + 1 : 0;
          this.fullOuterBuf[seg] = 0.5 * (this.fullOuterBuf[prev] + this.fullOuterBuf[next]);
          this.fullInnerBuf[seg] = 0.5 * (this.fullInnerBuf[prev] + this.fullInnerBuf[next]);
        }
      }

      for (let seg = 0; seg <= ringSegs; seg++) {
        const srcSeg = seg === ringSegs ? 0 : seg;
        const innerIdx = seg * 2;
        const outerIdx = seg * 2 + 1;
        ringPos.setZ(innerIdx, (this.fullInnerBuf[srcSeg] + clearanceY - rootWorldY) * invScale);
        ringPos.setZ(outerIdx, (this.fullOuterBuf[srcSeg] + clearanceY - rootWorldY) * invScale);
      }
      ringPos.needsUpdate = true;

      if (discMesh && discMesh.visible && discMesh.geometry) {
        const discGeo = discMesh.geometry as THREE.BufferGeometry;
        const discBaseXY = discGeo.userData?.conformingBaseXY as Float32Array | undefined;
        const discPos = discGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
        const discSegs = discGeo.userData?.conformingSegments as number | undefined;

        if (
          discPos &&
          discBaseXY &&
          discGeo.userData?.conformingKind === 'disc' &&
          discSegs === ringSegs
        ) {
          const ringStride = discSegs + 1;
          const midRatio = (discGeo.userData?.conformingMidRatio as number | undefined) ?? 0.54;
          discPos.setZ(0, (centerSurfY + discClearanceY - rootWorldY) * invScale);

          if (!hasStepVariation) {
            for (let seg = 0; seg <= discSegs; seg++) {
              const srcSeg = seg === discSegs ? 0 : seg;
              const edgeY = this.fullInnerBuf[srcSeg];
              const midY = centerSurfY + (edgeY - centerSurfY) * midRatio;
              discPos.setZ(1 + seg, (midY + discClearanceY - rootWorldY) * invScale);
              discPos.setZ(1 + ringStride + seg, (edgeY + discClearanceY - rootWorldY) * invScale);
            }
          } else {
            if (this.midSampleBuf.length < sampleCount) {
              this.midSampleBuf = new Float32Array(sampleCount);
            }
            if (this.fullMidBuf.length < discSegs) {
              this.fullMidBuf = new Float32Array(discSegs);
            }
            for (let k = 0; k < sampleCount; k++) {
              const seg = k * stride;
              const midIdx = 1 + seg;
              const outerIdx = 1 + ringStride + seg;
              this.fullMidBuf[seg] = sampleLocalXY(
                discBaseXY[midIdx * 2],
                discBaseXY[midIdx * 2 + 1],
              );
              this.midSampleBuf[k] = sampleLocalXY(
                discBaseXY[outerIdx * 2],
                discBaseXY[outerIdx * 2 + 1],
              );
            }
            for (let seg = 0; seg < discSegs; seg++) {
              if (stride === 2 && (seg & 1) === 1) {
                const prev = seg - 1;
                const next = seg + 1 < discSegs ? seg + 1 : 0;
                const midY = 0.5 * (this.fullMidBuf[prev] + this.fullMidBuf[next]);
                const outY = 0.5 * (this.midSampleBuf[prev >> 1] + this.midSampleBuf[next >> 1]);
                discPos.setZ(1 + seg, (midY + discClearanceY - rootWorldY) * invScale);
                discPos.setZ(1 + ringStride + seg, (outY + discClearanceY - rootWorldY) * invScale);
              } else {
                const k = stride === 2 ? seg >> 1 : seg;
                discPos.setZ(1 + seg, (this.fullMidBuf[seg] + discClearanceY - rootWorldY) * invScale);
                discPos.setZ(1 + ringStride + seg, (this.midSampleBuf[k] + discClearanceY - rootWorldY) * invScale);
              }
            }
            discPos.setZ(1 + discSegs, discPos.getZ(1));
            discPos.setZ(1 + ringStride + discSegs, discPos.getZ(1 + ringStride));
          }
          discPos.needsUpdate = true;
        }
      }
    } else {
      const updateFallbackGeometry = (
        geo: THREE.BufferGeometry,
        baseXY: Float32Array,
        vertClearanceY: number,
      ) => {
        const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!pos) return;
        const count = pos.count;
        for (let i = 0; i < count; i++) {
          const surfY = sampleLocalXY(baseXY[i * 2], baseXY[i * 2 + 1]);
          pos.setZ(i, (surfY + vertClearanceY - rootWorldY) * invScale);
        }
        pos.needsUpdate = true;
      };

      updateFallbackGeometry(ringGeo, ringBaseXY, clearanceY);
      if (discMesh && discMesh.visible && discMesh.geometry) {
        const discGeo = discMesh.geometry as THREE.BufferGeometry;
        const discBaseXY = discGeo.userData?.conformingBaseXY as Float32Array | undefined;
        if (discBaseXY) {
          updateFallbackGeometry(discGeo, discBaseXY, discClearanceY);
        }
      }
    }

    if (cache) {
      cache.x = centerX;
      cache.z = centerZ;
      cache.rootY = rootWorldY;
      cache.yaw = effectiveYaw;
      cache.scale = ringScale;
      cache.indoor = false;
      cache.rev = this.cacheRevision;
    }
  }
}
