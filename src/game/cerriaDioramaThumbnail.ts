import * as THREE from 'three';
import { sampleCityTramTrackAtDistance } from './cerriaRules';

export const CERRIA_DIORAMA_CAM_POS: readonly [number, number, number] = [-62, 130, 128];
export const CERRIA_DIORAMA_LOOK_AT: readonly [number, number, number] = [2, -1, -4];
export const CERRIA_DIORAMA_FOV = 38;
export const CERRIA_DIORAMA_FAR = 680;
export const CERRIA_DIORAMA_SUN_DIR: readonly [number, number, number] = [0.64, 0.70, 0.32];

type PinKind = 'home' | 'venue' | 'citizen' | 'traveler';

interface DioramaMapPinSpec {
  x: number;
  y: number;
  z: number;
  kind: PinKind;
  hasActivityBar?: boolean;
  activityFill01?: number;
}

const DIORAMA_MAP_PINS: readonly DioramaMapPinSpec[] = [
  // Orange / Amber District & Residence Pins (matching inZOI circular white+orange teardrop style)
  { x: -15, y: 7.5, z: -64, kind: 'home', hasActivityBar: true, activityFill01: 0.72 },
  { x: 15, y: 7.5, z: -64, kind: 'home' },
  { x: -45, y: 7.5, z: 64, kind: 'home', hasActivityBar: true, activityFill01: 0.64 },
  { x: -15, y: 7.5, z: 64, kind: 'home' },
  { x: -91, y: 9.5, z: -4, kind: 'home' },
  { x: 27, y: 8.0, z: 1.5, kind: 'home' },

  // Purple Commercial / Entertainment Venue Pins
  { x: -84, y: 15.0, z: -70, kind: 'venue', hasActivityBar: true, activityFill01: 0.85 },
  { x: -92, y: 8.5, z: 26, kind: 'venue' },
  { x: 106, y: 7.5, z: -3, kind: 'venue' },
  { x: 84, y: 7.5, z: 62, kind: 'venue' },

  // Sky-Blue Citizen & Transit Halte Pins
  { x: -61, y: 6.0, z: 5, kind: 'citizen' },
  { x: 3.5, y: 6.0, z: -43, kind: 'citizen' },
  { x: -36.5, y: 6.0, z: 43, kind: 'citizen' },
  { x: 61, y: 6.0, z: 28.6, kind: 'citizen' },
  { x: -36, y: 4.5, z: -6, kind: 'citizen' },
  { x: 14, y: 5.5, z: -24, kind: 'citizen' },
  { x: 92, y: 5.5, z: -36, kind: 'citizen' },
  { x: -8, y: 5.5, z: 26, kind: 'citizen' },
  { x: 40, y: 5.5, z: -30, kind: 'citizen' },
  { x: 75, y: 5.5, z: 16, kind: 'citizen' },
  { x: 45, y: 6.5, z: -68, kind: 'citizen' },

  // Featured Active Traveler Medallion Pin
  { x: -58, y: 8.0, z: 32, kind: 'traveler' },
];

const SECONDARY_ROAD_POLYLINES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // North 4-block avenues & rear promenade
  [
    [-60, -52],
    [-60, -108],
    [96, -108],
  ],
  [
    [0, -52],
    [0, -108],
  ],
  [
    [60, -52],
    [60, -108],
  ],
  // South 4-block avenues & rear promenade
  [
    [-60, 52],
    [-60, 108],
    [96, 108],
  ],
  [
    [0, 52],
    [0, 108],
  ],
  [
    [60, 52],
    [60, 108],
  ],
  // East Harbor dock spurs
  [
    [65, -15],
    [82, -15],
  ],
  [
    [65, 15],
    [82, 15],
  ],
  // North S-curve collector through park & plaza
  [
    [-65, -15],
    [-52, -15],
    [-41, -26],
    [-25, -26],
    [-14.2, -15.6],
    [8, -15.6],
    [18.5, -26.5],
    [43.5, -26.5],
    [54.5, -15],
    [65, -15],
  ],
  // South S-curve & cross-plaza connector
  [
    [-14.2, -15.6],
    [-14.2, 15.6],
    [8, 15.6],
    [18.5, 26.5],
    [43.5, 26.5],
    [54.5, 15],
    [65, 15],
  ],
  // Grand Casino valet arc
  [
    [-65, -52],
    [-77, -54],
    [-81, -64],
    [-77, -73],
    [-65, -75],
  ],
];

/**
 * Builds a temporary 3D architectural white bevelled diorama plinth & studio tabletop
 * surrounding Cerria's map borders (`[-122..+150, -118..+118]`) so the diorama thumbnail
 * has true 3D perspective occlusion behind towers and perimeter landmarks.
 */
export function createCerriaDioramaPlinthGroup(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const innerMinX = -122;
  const innerMaxX = 150;
  const innerMinZ = -118;
  const innerMaxZ = 118;
  const rimWidth = 11;
  const rimTopY = 10.6;
  const rimThickness = 13.0;
  const centerY = rimTopY - rimThickness * 0.5;

  const whiteBezelMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.42,
    metalness: 0.04,
  });
  const bevelEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xd7e0ec,
    roughness: 0.52,
    metalness: 0.06,
  });
  const studioDeskMat = new THREE.MeshStandardMaterial({
    color: 0x3b4859,
    roughness: 0.78,
    metalness: 0.05,
  });
  materials.push(whiteBezelMat, bevelEdgeMat, studioDeskMat);

  const spanX = innerMaxX - innerMinX;
  const spanZ = innerMaxZ - innerMinZ;
  const centerX = (innerMinX + innerMaxX) * 0.5;
  const centerZ = (innerMinZ + innerMaxZ) * 0.5;

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ) => {
    const geom = new THREE.BoxGeometry(w, h, d);
    geometries.push(geom);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // 4 outer architectural alabaster plinth rails framing the entire Cerria map
  addBox(
    spanX + rimWidth * 2,
    rimThickness,
    rimWidth,
    centerX,
    centerY,
    innerMinZ - rimWidth * 0.5,
    whiteBezelMat,
  );
  addBox(
    spanX + rimWidth * 2,
    rimThickness,
    rimWidth,
    centerX,
    centerY,
    innerMaxZ + rimWidth * 0.5,
    whiteBezelMat,
  );
  addBox(
    rimWidth,
    rimThickness,
    spanZ,
    innerMinX - rimWidth * 0.5,
    centerY,
    centerZ,
    whiteBezelMat,
  );
  addBox(
    rimWidth,
    rimThickness,
    spanZ,
    innerMaxX + rimWidth * 0.5,
    centerY,
    centerZ,
    whiteBezelMat,
  );

  // Subtle stepped architectural inner trim lip
  const lipH = 1.6;
  const lipY = rimTopY - lipH * 0.5 - 0.12;
  addBox(spanX + 2, lipH, 1.8, centerX, lipY, innerMinZ - 0.9, bevelEdgeMat);
  addBox(spanX + 2, lipH, 1.8, centerX, lipY, innerMaxZ + 0.9, bevelEdgeMat);
  addBox(1.8, lipH, spanZ, innerMinX - 0.9, lipY, centerZ, bevelEdgeMat);
  addBox(1.8, lipH, spanZ, innerMaxX + 0.9, lipY, centerZ, bevelEdgeMat);

  // Outer studio tabletop surface around the architectural maquette
  const deskY = rimTopY - 2.4;
  const deskSpan = 260;
  addBox(
    spanX + rimWidth * 2 + deskSpan * 2,
    1.2,
    deskSpan,
    centerX,
    deskY,
    innerMinZ - rimWidth - deskSpan * 0.5,
    studioDeskMat,
  );
  addBox(
    spanX + rimWidth * 2 + deskSpan * 2,
    1.2,
    deskSpan,
    centerX,
    deskY,
    innerMaxZ + rimWidth + deskSpan * 0.5,
    studioDeskMat,
  );
  addBox(
    deskSpan,
    1.2,
    spanZ + rimWidth * 2,
    innerMinX - rimWidth - deskSpan * 0.5,
    deskY,
    centerZ,
    studioDeskMat,
  );
  addBox(
    deskSpan,
    1.2,
    spanZ + rimWidth * 2,
    innerMaxX + rimWidth + deskSpan * 0.5,
    deskY,
    centerZ,
    studioDeskMat,
  );

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

function projectWorldPointToCanvas(
  worldX: number,
  worldY: number,
  worldZ: number,
  cam: THREE.PerspectiveCamera,
  width: number,
  height: number,
  scratch: THREE.Vector3,
): { x: number; y: number; visible: boolean } {
  scratch.set(worldX, worldY, worldZ).project(cam);
  const visible = scratch.z > -1 && scratch.z < 1;
  return {
    x: (scratch.x * 0.5 + 0.5) * width,
    y: (-scratch.y * 0.5 + 0.5) * height,
    visible,
  };
}

function drawFlowChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  size = 5.5,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.72, -size * 0.65);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.72, size * 0.65);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function drawActivityBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fill01: number,
) {
  const w = 44;
  const h = 7;
  const left = x - w * 0.5;
  const top = y - h * 0.5;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;

  // Gradient pill bar matching the inZOI diorama mood/activity indicator
  const grad = ctx.createLinearGradient(left, top, left + w, top);
  grad.addColorStop(0, '#ef4444');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#22c55e');

  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 3.5);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(15,23,42,0.55)';
  ctx.stroke();

  // Crisp indicator tick triangle
  const tickX = left + Math.max(4, Math.min(w - 4, w * fill01));
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(tickX, top + h + 1);
  ctx.lineTo(tickX - 3, top - 3);
  ctx.lineTo(tickX + 3, top - 3);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function drawDioramaPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pin: DioramaMapPinSpec,
) {
  ctx.save();

  if (pin.kind === 'home') {
    if (pin.hasActivityBar) {
      drawActivityBar(ctx, x, y - 24, pin.activityFill01 ?? 0.7);
    }

    // Teardrop white badge with warm orange house crest
    ctx.shadowColor = 'rgba(15,23,42,0.48)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 12.5, 0, Math.PI * 2);
    ctx.moveTo(x - 5.5, y + 9.5);
    ctx.lineTo(x, y + 17.5);
    ctx.lineTo(x + 5.5, y + 9.5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(x, y, 9.2, 0, Math.PI * 2);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp miniature house icon
    ctx.beginPath();
    ctx.moveTo(x, y - 4.8);
    ctx.lineTo(x + 5, y - 0.5);
    ctx.lineTo(x + 3.4, y - 0.5);
    ctx.lineTo(x + 3.4, y + 4.4);
    ctx.lineTo(x - 3.4, y + 4.4);
    ctx.lineTo(x - 3.4, y - 0.5);
    ctx.lineTo(x - 5, y - 0.5);
    ctx.closePath();
    ctx.fillStyle = '#ea580c';
    ctx.fill();
  } else if (pin.kind === 'venue') {
    if (pin.hasActivityBar) {
      drawActivityBar(ctx, x, y - 22, pin.activityFill01 ?? 0.85);
    }

    ctx.shadowColor = 'rgba(15,23,42,0.48)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.roundRect(x - 10.5, y - 10.5, 21, 21, 5.5);
    ctx.fillStyle = '#7c3aed';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Minimalist canopy / venue icon
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 5, y - 4.5, 10, 2.6);
    ctx.fillRect(x - 4, y - 1, 8, 5.5);
  } else if (pin.kind === 'traveler') {
    ctx.shadowColor = 'rgba(14,165,233,0.65)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, 13.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();

    // Sleek stylized tram / traveler emblem inside medallion
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 2.6, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y + 6.2, 5.5, Math.PI, 0);
    ctx.fill();
  } else {
    // Crisp sky-blue citizen / transit stop circular pin
    ctx.shadowColor = 'rgba(15,23,42,0.42)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.arc(x, y, 8.8, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();

    // Citizen silhouette dot + shoulders
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 2.1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y + 4.4, 3.8, Math.PI, 0);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Post-processes the raw 3D elevated diorama render of the Cerria map into an HD
 * inZOI-style miniature city overview with tilt-shift depth blur, glowing white
 * transit & road circuit lines, directional arrows, and projected district pins.
 */
export function postProcessCerriaDioramaCanvas(
  targetCanvas: HTMLCanvasElement,
  targetCtx: CanvasRenderingContext2D,
  snapCam: THREE.PerspectiveCamera,
): string {
  const width = targetCanvas.width;
  const height = targetCanvas.height;

  // 1. Copy raw 3D WebGL render
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const rawCtx = rawCanvas.getContext('2d');

  if (rawCtx) {
    rawCtx.drawImage(targetCanvas, 0, 0);

    // Rich crisp miniature color grading
    targetCtx.save();
    targetCtx.clearRect(0, 0, width, height);
    targetCtx.filter = 'contrast(1.07) saturate(1.16) brightness(1.02)';
    targetCtx.drawImage(rawCanvas, 0, 0);
    targetCtx.filter = 'none';
    targetCtx.restore();

    // Subtle top & bottom tilt-shift diorama depth-of-field blur
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = width;
    blurCanvas.height = height;
    const blurCtx = blurCanvas.getContext('2d');
    if (blurCtx) {
      blurCtx.filter = 'blur(3.6px)';
      blurCtx.drawImage(targetCanvas, 0, 0);
      blurCtx.filter = 'none';
      blurCtx.globalCompositeOperation = 'destination-in';
      const dofGrad = blurCtx.createLinearGradient(0, 0, 0, height);
      dofGrad.addColorStop(0.0, 'rgba(0,0,0,0.85)');
      dofGrad.addColorStop(0.16, 'rgba(0,0,0,0.0)');
      dofGrad.addColorStop(0.84, 'rgba(0,0,0,0.0)');
      dofGrad.addColorStop(1.0, 'rgba(0,0,0,0.72)');
      blurCtx.fillStyle = dofGrad;
      blurCtx.fillRect(0, 0, width, height);

      targetCtx.drawImage(blurCanvas, 0, 0);
    }
  }

  // 2. Project and draw glowing white collector avenues & S-curve roads
  const scratch = new THREE.Vector3();
  targetCtx.save();
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';
  targetCtx.shadowColor = 'rgba(224, 242, 254, 0.85)';
  targetCtx.shadowBlur = 7;
  targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  targetCtx.lineWidth = 1.75;

  for (const poly of SECONDARY_ROAD_POLYLINES) {
    targetCtx.beginPath();
    let started = false;
    for (let i = 0; i < poly.length; i++) {
      const [wx, wz] = poly[i];
      const p = projectWorldPointToCanvas(wx, 0.7, wz, snapCam, width, height, scratch);
      if (!p.visible) continue;
      if (!started) {
        targetCtx.moveTo(p.x, p.y);
        started = true;
      } else {
        targetCtx.lineTo(p.x, p.y);
      }
    }
    if (started) targetCtx.stroke();
  }

  // 3. Project and draw the complete closed-loop City Tram circuit + directional chevrons
  const loopInfo = sampleCityTramTrackAtDistance(0);
  const totalLen = loopInfo.totalTrackLength;
  const stepM = 2.6;
  const projectedLoop: Array<{ x: number; y: number; visible: boolean; dist: number }> = [];
  for (let d = 0; d <= totalLen; d += stepM) {
    const sample = sampleCityTramTrackAtDistance(d);
    const p = projectWorldPointToCanvas(sample.x, 0.9, sample.z, snapCam, width, height, scratch);
    projectedLoop.push({ ...p, dist: d });
  }

  targetCtx.shadowColor = 'rgba(186, 230, 253, 0.95)';
  targetCtx.shadowBlur = 11;
  targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  targetCtx.lineWidth = 2.65;
  targetCtx.beginPath();
  let loopStarted = false;
  for (const pt of projectedLoop) {
    if (!pt.visible) continue;
    if (!loopStarted) {
      targetCtx.moveTo(pt.x, pt.y);
      loopStarted = true;
    } else {
      targetCtx.lineTo(pt.x, pt.y);
    }
  }
  if (loopStarted) {
    targetCtx.closePath();
    targetCtx.stroke();
  }

  // Crisp white flow arrows along the City Tram loop
  targetCtx.shadowBlur = 5;
  const arrowSpacingIdx = Math.max(1, Math.floor(projectedLoop.length / 10));
  for (let i = 2; i < projectedLoop.length - 2; i += arrowSpacingIdx) {
    const prev = projectedLoop[i - 1];
    const curr = projectedLoop[i];
    const next = projectedLoop[i + 1];
    if (!prev.visible || !curr.visible || !next.visible) continue;
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    drawFlowChevron(targetCtx, curr.x, curr.y, angle, 5.4);
  }
  targetCtx.restore();

  // 4. Project and draw floating circular district & citizen map pins (depth-sorted far-to-near)
  const projectedPins = DIORAMA_MAP_PINS.map((pin) => {
    const pos = projectWorldPointToCanvas(pin.x, pin.y, pin.z, snapCam, width, height, scratch);
    return {
      pin,
      screenX: pos.x,
      screenY: pos.y,
      depthZ: scratch.z,
      visible:
        pos.visible &&
        pos.x > 24 &&
        pos.x < width - 24 &&
        pos.y > 46 &&
        pos.y < height - 56,
    };
  })
    .filter((entry) => entry.visible)
    .sort((a, b) => b.depthZ - a.depthZ);

  for (const entry of projectedPins) {
    drawDioramaPin(targetCtx, entry.screenX, entry.screenY, entry.pin);
  }

  // 5. Subtle top-center compass tick bar matching reference inZOI map header micro-detail
  targetCtx.save();
  const cx = width * 0.5;
  targetCtx.strokeStyle = 'rgba(255,255,255,0.42)';
  targetCtx.fillStyle = 'rgba(255,255,255,0.82)';
  targetCtx.lineWidth = 1;
  targetCtx.font = '700 10px system-ui, -apple-system, sans-serif';
  targetCtx.textAlign = 'center';
  targetCtx.textBaseline = 'middle';
  const compassLabels: Array<[number, string]> = [
    [-54, 'W'],
    [0, 'N'],
    [54, 'E'],
  ];
  for (let dx = -72; dx <= 72; dx += 12) {
    targetCtx.beginPath();
    targetCtx.moveTo(cx + dx, 14);
    targetCtx.lineTo(cx + dx, dx % 36 === 0 ? 22 : 18);
    targetCtx.stroke();
  }
  for (const [dx, label] of compassLabels) {
    targetCtx.fillText(label, cx + dx, 29);
  }
  targetCtx.restore();

  return targetCanvas.toDataURL('image/jpeg', 0.95);
}
