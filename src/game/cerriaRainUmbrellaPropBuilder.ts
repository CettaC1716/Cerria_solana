import * as THREE from 'three';

export type RainUmbrellaAddPartFn = (
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  colorHex: string,
  pos: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
  strokeWidth?: number,
) => THREE.Mesh;

export interface RainUmbrellaRigHandle {
  root: THREE.Group;
  gripAnchor: THREE.Group;
  shaftGroup: THREE.Group;
  shaftRodMesh: THREE.Mesh;
  canopyGroup: THREE.Group;
  canopyMesh: THREE.Mesh;
  setVisible: (visible: boolean) => void;
  setCanopyColor: (hex: string) => void;
  setShaftSpanM: (gripToCanopyRimM: number) => void;
}

const DEFAULT_CANOPY_HEX = '#2563eb';
const DEFAULT_SHAFT_SPAN_M = 0.68;

function defaultAddUmbrellaPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  colorHex: string,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.38,
    metalness: 0.14,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.raycast = () => {};
  parent.add(mesh);
  return mesh;
}

/**
 * Builds an anime-stylized 3D folding/commuter umbrella anchored at `[0, 0, 0]` inside
 * the character's Right Hand hollow palm, extending along +Y of `shaftGroup`.
 */
export function createRainUmbrellaGroup(
  addPart: RainUmbrellaAddPartFn = defaultAddUmbrellaPart,
  canopyHex = DEFAULT_CANOPY_HEX,
): RainUmbrellaRigHandle {
  const root = new THREE.Group();
  root.name = 'RainUmbrellaRootGroup';
  root.visible = false;

  const gripAnchor = new THREE.Group();
  gripAnchor.name = 'RainUmbrellaGripAnchor';
  root.add(gripAnchor);

  const shaftGroup = new THREE.Group();
  shaftGroup.name = 'RainUmbrellaShaftGroup';
  gripAnchor.add(shaftGroup);

  // Matte dark wood/polymer grip centered in Right Palm [0, 0, 0] + curved J-hook tail
  addPart(
    shaftGroup,
    new THREE.CylinderGeometry(0.0155, 0.0165, 0.125, 10),
    '#1e293b',
    [0, -0.008, 0],
    [0, 0, 0],
    [1, 1, 1],
    0.007,
  );
  // Chrome collar above fist grip
  addPart(
    shaftGroup,
    new THREE.CylinderGeometry(0.014, 0.0155, 0.022, 10),
    '#cbd5e1',
    [0, 0.062, 0],
    [0, 0, 0],
    [1, 1, 1],
    0.005,
  );
  // Curved J-hook bottom handle below hand
  addPart(
    shaftGroup,
    new THREE.TorusGeometry(0.032, 0.0115, 8, 14, Math.PI * 1.15),
    '#1e293b',
    [0, -0.072, -0.030],
    [0, Math.PI / 2, Math.PI * 0.92],
    [1, 1, 1],
    0.006,
  );

  // Telescoping gunmetal center shaft (scaled cleanly to target `gripToCanopyRimM`)
  const shaftRodMesh = addPart(
    shaftGroup,
    new THREE.CylinderGeometry(0.0085, 0.0095, 1.0, 10),
    '#94a3b8',
    [0, DEFAULT_SHAFT_SPAN_M * 0.5, 0],
    [0, 0, 0],
    [1, DEFAULT_SHAFT_SPAN_M, 1],
    0.005,
  );

  // Canopy Assembly placed at `canopyGroup.position.y = gripToCanopyRimM`
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'RainUmbrellaCanopyGroup';
  canopyGroup.position.set(0, DEFAULT_SHAFT_SPAN_M, 0);
  shaftGroup.add(canopyGroup);

  // Main faceted 8-panel dome canopy
  const canopyMesh = addPart(
    canopyGroup,
    new THREE.CylinderGeometry(0.075, 0.59, 0.215, 8, 1, false),
    canopyHex,
    [0, 0.105, 0],
    [0, Math.PI / 8, 0],
    [1, 1, 1],
    0.014,
  );

  // Contrasting crisp ivory rim border ring around canopy edge
  addPart(
    canopyGroup,
    new THREE.TorusGeometry(0.585, 0.011, 6, 8),
    '#f8fafc',
    [0, 0.0, 0],
    [Math.PI / 2, 0, Math.PI / 8],
    [1, 1, 1],
    0.006,
  );

  // Top weather-cap hub + stainless finial needle
  addPart(
    canopyGroup,
    new THREE.CylinderGeometry(0.022, 0.078, 0.032, 8),
    '#0f172a',
    [0, 0.222, 0],
    [0, Math.PI / 8, 0],
    [1, 1, 1],
    0.006,
  );
  addPart(
    canopyGroup,
    new THREE.CylinderGeometry(0.004, 0.011, 0.088, 8),
    '#cbd5e1',
    [0, 0.278, 0],
    [0, 0, 0],
    [1, 1, 1],
    0.004,
  );

  // Center runner collar + 8 structural steel rib struts underneath the canopy
  addPart(
    canopyGroup,
    new THREE.CylinderGeometry(0.020, 0.020, 0.042, 10),
    '#334155',
    [0, -0.055, 0],
    [0, 0, 0],
    [1, 1, 1],
    0.005,
  );
  for (let i = 0; i < 8; i++) {
    const theta = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const ribRadius = 0.27;
    addPart(
      canopyGroup,
      new THREE.CylinderGeometry(0.004, 0.004, 0.56, 6),
      '#475569',
      [Math.sin(theta) * ribRadius, -0.015, Math.cos(theta) * ribRadius],
      [Math.PI / 2 - 0.14, 0, -theta],
      [1, 1, 1],
      0,
    );
  }

  let currentSpanM = DEFAULT_SHAFT_SPAN_M;

  const setShaftSpanM = (gripToCanopyRimM: number) => {
    const clamped = Math.max(0.46, Math.min(0.94, gripToCanopyRimM));
    if (Math.abs(clamped - currentSpanM) < 0.004) return;
    currentSpanM = clamped;
    shaftRodMesh.scale.y = clamped;
    shaftRodMesh.position.y = clamped * 0.5 + 0.04;
    canopyGroup.position.y = clamped;
  };
  setShaftSpanM(DEFAULT_SHAFT_SPAN_M);

  const setCanopyColor = (hex: string) => {
    const mat = Array.isArray(canopyMesh.material)
      ? canopyMesh.material[0]
      : canopyMesh.material;
    if (!mat) return;
    if ((mat as THREE.MeshStandardMaterial).color) {
      (mat as THREE.MeshStandardMaterial).color.set(hex);
    }
  };

  return {
    root,
    gripAnchor,
    shaftGroup,
    shaftRodMesh,
    canopyGroup,
    canopyMesh,
    setVisible(visible: boolean) {
      root.visible = visible;
    },
    setCanopyColor,
    setShaftSpanM,
  };
}
