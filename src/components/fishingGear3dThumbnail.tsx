import React, { useEffect, useState } from 'react';
import * as THREE from 'three';

type FishingGearArchetype =
  | 'fishing_rod'
  | 'fishing_reel'
  | 'fishing_lure'
  | 'fishing_cooler'
  | 'fishing_sonar';

interface FishingGearVisualSpec {
  archetype: FishingGearArchetype;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  metallic?: boolean;
  cameraYaw: number;
  cameraPitch: number;
  fitPadding: number;
}

const GEAR_THUMB_CACHE = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let idleDisposeTimer: number | null = null;

function resolveGearVisualSpec(gearId: string, isEquippableRod?: boolean): FishingGearVisualSpec {
  if (gearId === 'nft_golden_poseidon_rod') {
    return {
      archetype: 'fishing_rod',
      primaryHex: '#E0A42B',
      secondaryHex: '#2B2118',
      accentHex: '#FDE68A',
      metallic: true,
      cameraYaw: 0.42,
      cameraPitch: 0.16,
      fitPadding: 1.04,
    };
  }
  if (gearId === 'starter_fishing_rod') {
    return {
      archetype: 'fishing_rod',
      primaryHex: '#0284C7',
      secondaryHex: '#1E293B',
      accentHex: '#EF4444',
      cameraYaw: 0.44,
      cameraPitch: 0.16,
      fitPadding: 1.04,
    };
  }
  if (isEquippableRod || gearId.includes('rod')) {
    return {
      archetype: 'fishing_rod',
      primaryHex: '#0E8A96',
      secondaryHex: '#0F3D4C',
      accentHex: '#EA6A47',
      cameraYaw: 0.44,
      cameraPitch: 0.16,
      fitPadding: 1.04,
    };
  }
  if (gearId.includes('reel')) {
    return {
      archetype: 'fishing_reel',
      primaryHex: '#0E8A96',
      secondaryHex: '#0F3D4C',
      accentHex: '#EA6A47',
      metallic: true,
      cameraYaw: 0.62,
      cameraPitch: 0.24,
      fitPadding: 1.08,
    };
  }
  if (gearId.includes('lure')) {
    return {
      archetype: 'fishing_lure',
      primaryHex: '#0EA5A4',
      secondaryHex: '#0F3D4C',
      accentHex: '#FACC15',
      cameraYaw: 0.42,
      cameraPitch: 0.2,
      fitPadding: 1.08,
    };
  }
  if (gearId.includes('cooler')) {
    return {
      archetype: 'fishing_cooler',
      primaryHex: '#0E8A96',
      secondaryHex: '#F8FAFC',
      accentHex: '#EA6A47',
      cameraYaw: 0.56,
      cameraPitch: 0.34,
      fitPadding: 1.08,
    };
  }
  if (gearId.includes('sonar')) {
    return {
      archetype: 'fishing_sonar',
      primaryHex: '#0E8A96',
      secondaryHex: '#183642',
      accentHex: '#EA6A47',
      cameraYaw: 0.36,
      cameraPitch: 0.18,
      fitPadding: 1.06,
    };
  }
  return {
    archetype: 'fishing_rod',
    primaryHex: '#0E8A96',
    secondaryHex: '#0F3D4C',
    accentHex: '#EA6A47',
    cameraYaw: 0.44,
    cameraPitch: 0.16,
    fitPadding: 1.04,
  };
}

function scheduleIdleDispose(): void {
  if (typeof window === 'undefined') return;
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
  }
  idleDisposeTimer = window.setTimeout(() => {
    idleDisposeTimer = null;
    if (sharedRenderer) {
      sharedRenderer.dispose();
      sharedRenderer.forceContextLoss();
      sharedRenderer = null;
    }
    sharedScene = null;
    sharedCamera = null;
  }, 6000);
}

function getOrCreateStudioRenderer(): {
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
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.55);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fffaf0', 2.05);
    key.position.set(2.4, 3.2, 2.8);
    scene.add(key);

    const fill = new THREE.DirectionalLight('#bae6fd', 0.95);
    fill.position.set(-2.2, 1.4, 1.6);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#fef3c7', 0.85);
    rim.position.set(-1.4, 2.2, -2.5);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    scheduleIdleDispose();
    return { renderer, scene, camera };
  } catch {
    return null;
  }
}

function buildFishingGearMesh(
  spec: FishingGearVisualSpec,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const primaryMat = regMat(
    new THREE.MeshStandardMaterial({
      color: spec.primaryHex,
      roughness: spec.metallic ? 0.24 : 0.36,
      metalness: spec.metallic ? 0.72 : 0.22,
    }),
  );
  const secondaryMat = regMat(
    new THREE.MeshStandardMaterial({
      color: spec.secondaryHex,
      roughness: 0.42,
      metalness: 0.25,
    }),
  );
  const accentMat = regMat(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      roughness: 0.28,
      metalness: spec.metallic ? 0.65 : 0.24,
    }),
  );
  const darkMetalMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.3,
      metalness: 0.78,
    }),
  );
  const brassMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#e5c158',
      roughness: 0.25,
      metalness: 0.82,
    }),
  );

  const root = new THREE.Group();

  if (spec.archetype === 'fishing_rod') {
    const rodGroup = new THREE.Group();
    rodGroup.rotation.z = -0.58;

    const corkMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#C79A63',
        roughness: 0.78,
        metalness: 0.04,
      }),
    );

    const handle = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.068, 0.075, 0.46, 18)),
      corkMat,
    );
    handle.position.set(0, -0.56, 0);
    rodGroup.add(handle);

    const buttCap = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.076, 0.07, 0.07, 18)),
      secondaryMat,
    );
    buttCap.position.set(0, -0.81, 0);
    rodGroup.add(buttCap);

    const shaft = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.02, 0.046, 1.52, 16)),
      primaryMat,
    );
    shaft.position.set(0, 0.24, 0);
    rodGroup.add(shaft);

    const reelBody = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.13, 20)),
      accentMat,
    );
    reelBody.rotation.z = Math.PI / 2;
    reelBody.position.set(0.13, -0.32, 0.04);
    rodGroup.add(reelBody);

    const reelSpool = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.16, 18)),
      secondaryMat,
    );
    reelSpool.position.set(0.19, -0.32, 0.09);
    rodGroup.add(reelSpool);

    for (const yOff of [-0.02, 0.28, 0.56, 0.84]) {
      const ring = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.042, 0.011, 10, 18)),
        accentMat,
      );
      ring.position.set(0.045, yOff, 0);
      ring.rotation.y = Math.PI / 2;
      rodGroup.add(ring);
    }

    const line = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.62, 8)),
      brassMat,
    );
    line.position.set(0.27, 0.62, 0);
    line.rotation.z = 0.58;
    rodGroup.add(line);

    const bobberTop = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.088, 18, 16)),
      accentMat,
    );
    bobberTop.position.set(0.42, 0.34, 0);
    rodGroup.add(bobberTop);

    const bobberStripe = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.089, 0.089, 0.036, 18)),
      regMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 })),
    );
    bobberStripe.position.set(0.42, 0.32, 0);
    rodGroup.add(bobberStripe);

    root.add(rodGroup);
    return root;
  }

  if (spec.archetype === 'fishing_reel') {
    const reelGroup = new THREE.Group();
    const housing = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.36, 0.38, 0.3, 28)),
      secondaryMat,
    );
    housing.rotation.x = Math.PI / 2;
    reelGroup.add(housing);

    const spool = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.38, 28)),
      primaryMat,
    );
    spool.position.set(0, 0.08, 0.29);
    spool.rotation.x = Math.PI / 2;
    reelGroup.add(spool);

    const rimFront = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.28, 0.035, 14, 28)),
      accentMat,
    );
    rimFront.position.set(0, 0.08, 0.47);
    reelGroup.add(rimFront);

    const crankArm = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.44, 0.072, 0.055)),
      accentMat,
    );
    crankArm.position.set(0.34, 0.04, -0.02);
    crankArm.rotation.z = 0.35;
    reelGroup.add(crankArm);

    const knob = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.18, 16)),
      darkMetalMat,
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.53, 0.13, 0.06);
    reelGroup.add(knob);

    const foot = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.15, 0.38, 0.11)),
      darkMetalMat,
    );
    foot.position.set(0, 0.44, -0.02);
    reelGroup.add(foot);

    root.add(reelGroup);
    return root;
  }

  if (spec.archetype === 'fishing_lure') {
    const lureGroup = new THREE.Group();
    lureGroup.rotation.z = 0.22;

    const body = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.19, 0.6, 14, 24)),
      primaryMat,
    );
    body.rotation.z = Math.PI / 2;
    body.scale.set(0.88, 1.0, 0.66);
    lureGroup.add(body);

    const glowStripe = new THREE.Mesh(
      regGeo(new THREE.CapsuleGeometry(0.13, 0.5, 12, 18)),
      accentMat,
    );
    glowStripe.rotation.z = Math.PI / 2;
    glowStripe.position.set(0, -0.06, 0.06);
    glowStripe.scale.set(0.74, 1, 0.58);
    lureGroup.add(glowStripe);

    const tailFin = new THREE.Mesh(
      regGeo(new THREE.ConeGeometry(0.19, 0.28, 4)),
      accentMat,
    );
    tailFin.rotation.z = -Math.PI / 2;
    tailFin.position.set(-0.52, 0, 0);
    lureGroup.add(tailFin);

    const eyeL = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.052, 14, 12)), brassMat);
    eyeL.position.set(0.31, 0.06, 0.12);
    lureGroup.add(eyeL);
    const eyeR = eyeL.clone();
    eyeR.position.z = -0.12;
    lureGroup.add(eyeR);

    const hook = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.11, 0.022, 10, 18, Math.PI * 1.38)),
      darkMetalMat,
    );
    hook.position.set(-0.08, -0.25, 0);
    hook.rotation.z = Math.PI * 0.7;
    lureGroup.add(hook);

    root.add(lureGroup);
    return root;
  }

  if (spec.archetype === 'fishing_cooler') {
    const coolerGroup = new THREE.Group();
    const body = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.96, 0.62, 0.58)),
      primaryMat,
    );
    body.position.y = -0.06;
    coolerGroup.add(body);

    const lid = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.01, 0.14, 0.63)),
      secondaryMat,
    );
    lid.position.y = 0.29;
    coolerGroup.add(lid);

    for (const sx of [-0.27, 0.27]) {
      const latch = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.09, 0.16, 0.06)),
        accentMat,
      );
      latch.position.set(sx, 0.21, 0.31);
      coolerGroup.add(latch);
    }

    const stripe = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.98, 0.08, 0.6)),
      accentMat,
    );
    stripe.position.y = -0.02;
    coolerGroup.add(stripe);

    const handleL = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.06, 0.18, 0.28)),
      secondaryMat,
    );
    handleL.position.set(-0.5, 0.1, 0);
    coolerGroup.add(handleL);
    const handleR = handleL.clone();
    handleR.position.x = 0.5;
    coolerGroup.add(handleR);

    root.add(coolerGroup);
    return root;
  }

  // fishing_sonar
  const sonarGroup = new THREE.Group();
  const caseMesh = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.6, 0.8, 0.16)),
    secondaryMat,
  );
  sonarGroup.add(caseMesh);

  const screenMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#0D4F5C',
      emissive: new THREE.Color('#14B8A6'),
      emissiveIntensity: 0.55,
      roughness: 0.16,
    }),
  );
  const screen = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.48, 0.46)), screenMat);
  screen.position.set(0, 0.1, 0.084);
  sonarGroup.add(screen);

  for (const rad of [0.085, 0.16]) {
    const ring = new THREE.Mesh(
      regGeo(new THREE.RingGeometry(rad - 0.012, rad, 28)),
      accentMat,
    );
    ring.position.set(0, 0.1, 0.088);
    sonarGroup.add(ring);
  }

  const blip = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.032, 16)), brassMat);
  blip.position.set(0.08, 0.16, 0.09);
  sonarGroup.add(blip);

  for (const bx of [-0.12, 0.12]) {
    const btn = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16)),
      accentMat,
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(bx, -0.25, 0.082);
    sonarGroup.add(btn);
  }

  const antenna = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.34, 12)),
    accentMat,
  );
  antenna.position.set(0.19, 0.54, 0);
  sonarGroup.add(antenna);

  root.add(sonarGroup);
  return root;
}

export function renderFishingGearThumbnailSync(
  gearId: string,
  isEquippableRod?: boolean,
): string | null {
  const cacheKey = `${gearId}:${isEquippableRod ? '1' : '0'}`;
  const cached = GEAR_THUMB_CACHE.get(cacheKey);
  if (cached) return cached;

  const ctx = getOrCreateStudioRenderer();
  if (!ctx) return null;

  const spec = resolveGearVisualSpec(gearId, isEquippableRod);
  const disposables: Array<{ dispose: () => void }> = [];
  const root = buildFishingGearMesh(spec, disposables);

  try {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    root.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.25);
    const halfFovRad = THREE.MathUtils.degToRad(ctx.camera.fov * 0.5);
    const dist = (maxDim * 0.5 * spec.fitPadding) / Math.tan(halfFovRad);

    const cp = Math.cos(spec.cameraPitch);
    const sp = Math.sin(spec.cameraPitch);
    const cy = Math.cos(spec.cameraYaw);
    const sy = Math.sin(spec.cameraYaw);

    ctx.camera.position.set(dist * cp * sy, dist * sp, dist * cp * cy);
    ctx.camera.lookAt(0, 0, 0);
    ctx.camera.updateProjectionMatrix();

    ctx.scene.add(root);
    ctx.renderer.clear();
    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    ctx.scene.remove(root);

    if (dataUrl && dataUrl.startsWith('data:image/png')) {
      GEAR_THUMB_CACHE.set(cacheKey, dataUrl);
      return dataUrl;
    }
    return null;
  } catch {
    ctx.scene.remove(root);
    return null;
  } finally {
    for (const d of disposables) {
      d.dispose();
    }
  }
}

export const FishingGear3dThumbnail: React.FC<{
  gearId: string;
  name: string;
  isEquippableRod?: boolean;
}> = ({ gearId, name, isEquippableRod }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
    renderFishingGearThumbnailSync(gearId, isEquippableRod),
  );

  useEffect(() => {
    if (thumbUrl) return;
    const rendered = renderFishingGearThumbnailSync(gearId, isEquippableRod);
    if (rendered) setThumbUrl(rendered);
  }, [gearId, isEquippableRod, thumbUrl]);

  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt={name}
        draggable={false}
        className="w-full h-full object-contain scale-[1.08] drop-shadow-[0_4px_8px_rgba(15,23,42,0.18)]"
      />
    );
  }

  // Crisp full-bleed SVG fallback if WebGL is unavailable
  const isGolden = gearId === 'nft_golden_poseidon_rod';
  return (
    <svg viewBox="0 0 64 64" className="w-[88%] h-[88%]" fill="none" aria-hidden="true">
      <path
        d="M52 10 Q56 26 51 42"
        stroke={isGolden ? '#b45309' : '#64748b'}
        strokeWidth="1.8"
        strokeDasharray="2.5 2"
      />
      <circle cx="51" cy="45" r="5" fill={isGolden ? '#f59e0b' : '#ef4444'} stroke="#ffffff" strokeWidth="1.4" />
      <path
        d="M10 54 C24 41 38 25 52 10"
        stroke={isGolden ? '#d97706' : '#0284c7'}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M8 56 L18 46"
        stroke={isGolden ? '#92400e' : '#b45309'}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle
        cx="24"
        cy="48"
        r="5.2"
        fill={isGolden ? '#fef3c7' : '#e2e8f0'}
        stroke={isGolden ? '#b45309' : '#334155'}
        strokeWidth="1.6"
      />
    </svg>
  );
};
