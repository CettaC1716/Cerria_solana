import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ELECTRIC_SCOOTER_BIKE_SPEC,
  PUSH_KICK_SCOOTER_SPEC,
  SCOOTER_RIDE_MODEL_SCALE_BY_KIND,
  URBAN_SCOOTER_CATALOG_ITEMS,
  URBAN_SCOOTER_SHOP_LAYOUT,
  URBAN_SCOOTER_SHOP_TRIGGER,
  evaluateUrbanScooterShopProximity,
  kioskLocalToWorldPose,
  computeScooterWheelSpinDeltaRad,
  computeScooterShopWorldColliders,
  getNearBlocksNftTokenUrl,
} from './cerriaUrbanScooterRules';
import {
  createElectricScooterBike3D,
  createPushKickScooter3D,
  buildUrbanScooterShowroomKiosk3D,
} from './cerriaUrbanScooterBuilder';
import {
  prepareStudioFurnitureGroup,
  rasterizeTexturedGroupToBuffer,
} from '../components/furniture3dRasterizer';
import { computeRealEstateKioskWorldColliders } from './cerriaRealEstateKioskRules';
import {
  FASHION_APPAREL_KIOSK_LAYOUT,
  computeFashionKioskWorldColliders,
  computeWestPromenadeKioskSymmetryMetrics,
} from './cerriaFashionKioskRules';
import { buildFashionAndApparelKiosk3D } from './cerriaFashionKioskBuilder';

test('4-view industrial model sheet dimensions match Electric Scooter Bike & Push Kick Scooter specs', () => {
  // Electric Scooter Bike (`screen_8a1fbcde.png`)
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.currency, 'RESPITE');
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.isNft, true);
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.lengthM, 1.80);
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.wheelbaseM, 1.25);
  assert.equal(
    +(ELECTRIC_SCOOTER_BIKE_SPEC.frontWheelAxle.z - ELECTRIC_SCOOTER_BIKE_SPEC.rearWheelAxle.z).toFixed(2),
    1.25,
  );
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.seatHeightM, 0.78);
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.handlebarHeightM, 1.15);
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.mirrorSpanWidthM, 0.70);
  assert.equal(ELECTRIC_SCOOTER_BIKE_SPEC.groundClearanceM, 0.16);

  // Push / Kick Scooter (`screen_e2bde276.png`)
  assert.equal(PUSH_KICK_SCOOTER_SPEC.currency, 'RESPITE');
  assert.equal(PUSH_KICK_SCOOTER_SPEC.isNft, true);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.lengthM, 0.92);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.foldedLengthM, 0.85);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.foldedHeightM, 0.32);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.tBarWidthM, 0.48);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.deckClearanceM, 0.08);
  assert.equal(PUSH_KICK_SCOOTER_SPEC.wheelOuterRadiusM, 0.10);
});

test('2 front outdoor scooter displays are non-rideable static props and leave entrance door & plaza clear', () => {
  assert.equal(URBAN_SCOOTER_SHOP_LAYOUT.frontStaticDisplays.length, 2);
  const [bikeDisp, kickDisp] = URBAN_SCOOTER_SHOP_LAYOUT.frontStaticDisplays;

  assert.equal(bikeDisp.kind, 'electric_scooter_bike');
  assert.equal(bikeDisp.isStaticDisplay, true);
  assert.equal(bikeDisp.isRideable, false);
  assert.equal(bikeDisp.currency, 'RESPITE');
  assert.equal(bikeDisp.localScale, SCOOTER_RIDE_MODEL_SCALE_BY_KIND.electric_scooter_bike);

  assert.equal(kickDisp.kind, 'push_kick_scooter');
  assert.equal(kickDisp.isStaticDisplay, true);
  assert.equal(kickDisp.isRideable, false);
  assert.equal(kickDisp.currency, 'RESPITE');
  assert.equal(kickDisp.localScale, SCOOTER_RIDE_MODEL_SCALE_BY_KIND.push_kick_scooter);

  // Both displays sit strictly to the right of Bay 3's double doors (`localX > entranceDoorLocalXMax`)
  assert.ok(bikeDisp.localX - bikeDisp.plinthHalfWidthLocal > URBAN_SCOOTER_SHOP_LAYOUT.entranceDoorLocalXMax);
  assert.ok(kickDisp.localX - kickDisp.plinthHalfWidthLocal > URBAN_SCOOTER_SHOP_LAYOUT.entranceDoorLocalXMax);

  // Check world coordinates sit cleanly on the cobblestone apron (`y = 2.545m`) East of `x = -97.60` glass
  const bikeWorld = kioskLocalToWorldPose(bikeDisp.localX, bikeDisp.localY, bikeDisp.localZ, bikeDisp.localRotY);
  const kickWorld = kioskLocalToWorldPose(kickDisp.localX, kickDisp.localY, kickDisp.localZ, kickDisp.localRotY);

  assert.equal(bikeWorld.y, 2.545);
  assert.equal(kickWorld.y, 2.545);
  assert.ok(bikeWorld.x > -103.75 && bikeWorld.x < -101.25);
  assert.ok(kickWorld.x > -103.75 && kickWorld.x < -101.25);
  assert.ok(Math.hypot(bikeWorld.x - kickWorld.x, bikeWorld.z - kickWorld.z) > 1.35);

  const colliders = computeScooterShopWorldColliders();
  assert.equal(colliders.length, 4);
  for (const col of colliders) {
    assert.ok(col.heightY > 3.1, `Expected Central Plaza collider ${col.id} above y=2.50m deck`);
  }
});

test('3D scooter & showroom builders assemble articulated hierarchies without NaN vertices', () => {
  const bike = createElectricScooterBike3D({ parked: true, steerAngleRad: -0.14 });
  bike.root.updateMatrixWorld(true);
  const bikeBox = new THREE.Box3().setFromObject(bike.root);
  const bikeSize = bikeBox.getSize(new THREE.Vector3());
  assert.ok(bikeSize.z > 1.65 && bikeSize.z < 2.15, `Unexpected bike length: ${bikeSize.z}`);
  assert.ok(bikeSize.y > 1.15 && bikeSize.y < 1.55, `Unexpected bike height: ${bikeSize.y}`);
  assert.ok(bikeSize.x > 0.60 && bikeSize.x < 0.95, `Unexpected bike width: ${bikeSize.x}`);

  // Verify every mesh has finite position, normal, and UV attributes
  let bikeMeshCount = 0;
  bike.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    bikeMeshCount++;
    const pos = m.geometry.getAttribute('position');
    const norm = m.geometry.getAttribute('normal');
    const uv = m.geometry.getAttribute('uv');
    assert.ok(pos && pos.count > 0);
    assert.ok(norm && norm.count === pos.count);
    assert.ok(uv && uv.count === pos.count);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
    }
  });
  assert.ok(bikeMeshCount >= 20, `Expected rich composite 3D scooter bike mesh count, got ${bikeMeshCount}`);

  // Test articulated kickstand, steering, night headlight forward projection, and wheel spin helpers
  bike.setParked(false);
  assert.ok(bike.kickstandGroup.rotation.x > 1.0);
  bike.spinWheels(Math.PI * ELECTRIC_SCOOTER_BIKE_SPEC.wheelOuterRadiusM);
  assert.ok(Math.abs(bike.frontWheelGroup.rotation.x - Math.PI) < 1e-4);

  bike.setNightIllumination(1.0);
  const frontPool = bike.nightLightGroup.getObjectByName('ElectricScooterFrontHeadlightPool') as THREE.Mesh;
  assert.ok(frontPool, 'Expected ElectricScooterFrontHeadlightPool mesh');
  const frontTireLeadingZ =
    ELECTRIC_SCOOTER_BIKE_SPEC.frontWheelAxle.z + ELECTRIC_SCOOTER_BIKE_SPEC.wheelOuterRadiusM;
  assert.ok(
    frontPool.position.z > frontTireLeadingZ + 0.5,
    `Expected headlight ground pool center (${frontPool.position.z}) well ahead of front tire leading edge (${frontTireLeadingZ})`,
  );
  bike.setNightIllumination(0);

  const kick = createPushKickScooter3D({ parked: true, folded: false });
  kick.root.updateMatrixWorld(true);
  const kickUprightBox = new THREE.Box3().setFromObject(kick.root);
  const kickUprightSize = kickUprightBox.getSize(new THREE.Vector3());

  kick.setFolded(true);
  kick.root.updateMatrixWorld(true);
  const kickFoldedBox = new THREE.Box3().setFromObject(kick.root);
  const kickFoldedSize = kickFoldedBox.getSize(new THREE.Vector3());
  assert.ok(
    kickFoldedSize.y < kickUprightSize.y * 0.55,
    `Expected folded kick scooter height (${kickFoldedSize.y}) << upright height (${kickUprightSize.y})`,
  );
  assert.equal(kick.carryingStrapGroup.visible, true);

  // Verify studio rasterizer renders both models cleanly and skips hidden subgroups (`carryingStrapGroup.visible = false`)
  const studioBike = prepareStudioFurnitureGroup(
    createElectricScooterBike3D({ parked: true, steerAngleRad: -0.14, includeContactShadow: false }).root,
    1.24,
  );
  studioBike.rotation.set(0.22, 0.64, 0);
  const pixels = new Uint8ClampedArray(320 * 240 * 4);
  const triCount = rasterizeTexturedGroupToBuffer(studioBike, pixels, 320, 240, 2.86, 24);
  assert.ok(triCount > 800, `Expected >800 rasterized triangles for scooter bike, got ${triCount}`);
  let nonEmptyPixels = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] > 0) nonEmptyPixels++;
  }
  assert.ok(nonEmptyPixels > 2200, `Expected substantial scooter silhouette coverage, got ${nonEmptyPixels} px`);

  const kickUprightStudio = createPushKickScooter3D({ parked: true, folded: false, includeContactShadow: false });
  assert.equal(kickUprightStudio.carryingStrapGroup.visible, false);
  const uprightKickTris = rasterizeTexturedGroupToBuffer(
    prepareStudioFurnitureGroup(kickUprightStudio.root, 0.90),
    pixels,
    320,
    240,
    2.86,
    24,
  );
  kickUprightStudio.setFolded(true);
  assert.equal(kickUprightStudio.carryingStrapGroup.visible, true);
  const foldedKickTris = rasterizeTexturedGroupToBuffer(
    prepareStudioFurnitureGroup(kickUprightStudio.root, 1.12),
    pixels,
    320,
    240,
    2.86,
    24,
  );
  assert.ok(
    foldedKickTris > uprightKickTris,
    `Expected folded kick scooter (${foldedKickTris} tris, strap visible) > upright (${uprightKickTris} tris, strap hidden)`,
  );

  // Verify full showroom kiosk builds both static displays flagged non-rideable
  const westPlantGroup = new THREE.Group();
  const showroom = buildUrbanScooterShowroomKiosk3D({
    westPlantGroup,
    isSoftwareGl: true,
    sharedClearGlassMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 }),
    createMitredPolylineStripGeometry: () => new THREE.BoxGeometry(1, 0.2, 1),
    addLobbyPart: (parent, geo, colorHex, pos, rot = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex }));
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(m);
      return m;
    },
    createBlitzStrokeMesh: () => null,
    textures: {},
  });

  const bikeSlot = showroom.getObjectByName('StaticDisplayElectricScooterBike');
  const kickSlot = showroom.getObjectByName('StaticDisplayPushKickScooter');
  assert.ok(bikeSlot);
  assert.ok(kickSlot);
  assert.equal(bikeSlot!.userData.isRideable, false);
  assert.equal(kickSlot!.userData.isRideable, false);
  assert.equal(computeScooterWheelSpinDeltaRad('push_kick_scooter', 0.20, 1.0), 2.0);
});

test('low 3D interaction triangle sits clear beside A-Frame sign and Collectible Explorer URL points to Solscan', () => {
  const signWorld = kioskLocalToWorldPose(
    URBAN_SCOOTER_SHOP_LAYOUT.aFrameSignLocal.x,
    URBAN_SCOOTER_SHOP_LAYOUT.aFrameSignLocal.y,
    URBAN_SCOOTER_SHOP_LAYOUT.aFrameSignLocal.z,
    URBAN_SCOOTER_SHOP_LAYOUT.aFrameSignLocal.rotY,
  );

  // Marker sits right beside the bottom-right of the A-Frame sidewalk sign at low floor elevation (+0.38m)
  assert.equal(URBAN_SCOOTER_SHOP_TRIGGER.deckY, 2.5);
  assert.equal(URBAN_SCOOTER_SHOP_TRIGGER.markerOffsetY, 0.38);
  assert.ok(URBAN_SCOOTER_SHOP_TRIGGER.x > signWorld.x, 'Marker should sit slightly East (in front) of A-Frame sign');
  assert.ok(URBAN_SCOOTER_SHOP_TRIGGER.z < signWorld.z - 0.5, 'Marker should sit clearly North (right side) of A-Frame sign over plaza tiles');

  // Ensure the player can stand directly on the interaction triangle without colliding with any OBB
  const colliders = computeScooterShopWorldColliders();
  for (const col of colliders) {
    const cosR = Math.cos(-col.rotY);
    const sinR = Math.sin(-col.rotY);
    const dx = URBAN_SCOOTER_SHOP_TRIGGER.x - col.x;
    const dz = URBAN_SCOOTER_SHOP_TRIGGER.z - col.z;
    const localX = dx * cosR - dz * sinR;
    const localZ = dx * sinR + dz * cosR;
    const isInsideObb = Math.abs(localX) < col.halfX && Math.abs(localZ) < col.halfZ;
    assert.equal(isInsideObb, false, `Interaction triangle must not sit inside OBB collider ${col.id}`);
  }

  // Proximity trigger check
  const atMarker = evaluateUrbanScooterShopProximity(
    URBAN_SCOOTER_SHOP_TRIGGER.x,
    URBAN_SCOOTER_SHOP_TRIGGER.z,
  );
  assert.equal(atMarker.isNear, true);
  assert.equal(atMarker.distanceM, 0);

  const nearbyPlaza = evaluateUrbanScooterShopProximity(
    URBAN_SCOOTER_SHOP_TRIGGER.x + 1.6,
    URBAN_SCOOTER_SHOP_TRIGGER.z + 0.9,
  );
  assert.equal(nearbyPlaza.isNear, true);

  const farPlaza = evaluateUrbanScooterShopProximity(-85.0, 0.0);
  assert.equal(farPlaza.isNear, false);

  // Exclusive showroom collectible catalog priced in RESPITE + Solscan Explorer URLs
  assert.equal(URBAN_SCOOTER_CATALOG_ITEMS.length, 2);
  const [bikeItem, kickItem] = URBAN_SCOOTER_CATALOG_ITEMS;
  const sampleMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  assert.equal(bikeItem.currency, 'RESPITE');
  assert.equal(bikeItem.priceRespite, 30);
  assert.equal(bikeItem.isNft, true);
  assert.equal(
    getNearBlocksNftTokenUrl(sampleMint, bikeItem.tokenId, 'testnet'),
    `https://solscan.io/token/${sampleMint}?cluster=devnet`,
  );
  assert.equal(
    getNearBlocksNftTokenUrl(sampleMint, bikeItem.tokenId, 'mainnet'),
    `https://solscan.io/token/${sampleMint}`,
  );

  assert.equal(kickItem.currency, 'RESPITE');
  assert.equal(kickItem.priceRespite, 15);
  assert.equal(kickItem.isNft, true);
  assert.equal(
    getNearBlocksNftTokenUrl(sampleMint, kickItem.tokenId, 'testnet'),
    `https://solscan.io/token/${sampleMint}?cluster=devnet`,
  );
});

test('West Promenade 3 arcade bays (Fashion, Real Estate, Scooter) have exact symmetrical spacing and disjoint OBB colliders', () => {
  const sym = computeWestPromenadeKioskSymmetryMetrics();
  assert.equal(sym.northScooterZ, -11.15);
  assert.equal(sym.centerRealEstateZ, -4.4);
  assert.equal(sym.southFashionZ, 2.35);
  assert.equal(sym.northToCenterSpanM, 6.75);
  assert.equal(sym.centerToSouthSpanM, 6.75);
  assert.equal(sym.isSymmetrical, true);

  // Build Fashion & Apparel Boutique helper check
  const westPlantGroup = new THREE.Group();
  const fashionKiosk = buildFashionAndApparelKiosk3D({
    westPlantGroup,
    isSoftwareGl: true,
    sharedClearGlassMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 }),
    createMitredPolylineStripGeometry: () => new THREE.BoxGeometry(1, 0.2, 1),
    addLobbyPart: (parent, geo, colorHex, pos, rot = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex }));
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(m);
      return m;
    },
    createBlitzStrokeMesh: () => null,
    textures: {},
  });

  assert.equal(fashionKiosk.position.z, FASHION_APPAREL_KIOSK_LAYOUT.kioskLocalZ);
  assert.ok(fashionKiosk.getObjectByName('FashionMannequinTrenchCoat'));
  assert.ok(fashionKiosk.getObjectByName('FashionMannequinALineDress'));
  assert.ok(fashionKiosk.getObjectByName('FashionMannequinTailoredMidi'));
  assert.ok(fashionKiosk.getObjectByName('FashionBoutiqueMainGarmentRack'));
  assert.ok(fashionKiosk.getObjectByName('FashionBoutiqueSideGarmentRack'));
  assert.ok(fashionKiosk.getObjectByName('FashionApparelAccessoriesDisplay'));
  assert.ok(fashionKiosk.getObjectByName('FashionBoutiqueAFrameSidewalkSign'));

  // Verify the unified arcade body and bay props clear South lamppost w4 (z = 11.6) and each other cleanly
  const arcadeBody = computeRealEstateKioskWorldColliders().find((c) => c.id === 'lobby_kiosk_arcade_body')!;
  const dock = computeScooterShopWorldColliders().find((c) => c.id === 'lobby_scooter_charging_dock')!;
  const scSign = computeScooterShopWorldColliders().find((c) => c.id === 'lobby_scooter_kiosk_sign')!;
  const reSign = computeRealEstateKioskWorldColliders().find((c) => c.id === 'lobby_realestate_kiosk_sign')!;
  const faSign = computeFashionKioskWorldColliders().find((c) => c.id === 'lobby_fashion_kiosk_sign')!;

  assert.ok(arcadeBody.z + arcadeBody.halfZ < 11.6 - 0.28, 'Arcade body must sit cleanly North of lamppost w4');
  assert.ok(arcadeBody.z - arcadeBody.halfZ > -19.2 + 0.28, 'Arcade body must sit cleanly South of lamppost w2');
  assert.ok(arcadeBody.x + arcadeBody.halfX < dock.x - dock.halfX, 'Charging dock must sit East of arcade wall');
  assert.ok(scSign.z + scSign.halfZ < reSign.z - reSign.halfZ, 'Scooter and Real Estate signs must not overlap');
  assert.ok(reSign.z + reSign.halfZ < faSign.z - faSign.halfZ, 'Real Estate and Fashion signs must not overlap');
});

test('live mounted scooters spend 0 directional shadow-map casts and sync 60fps sun-projected ground contact shadows', () => {
  for (const kind of ['electric_scooter_bike', 'push_kick_scooter'] as const) {
    const handle =
      kind === 'electric_scooter_bike'
        ? createElectricScooterBike3D({ parked: false })
        : createPushKickScooter3D({ parked: false, folded: false });

    handle.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        assert.equal(m.castShadow, false, `${kind} mesh "${m.name}" must have castShadow=false`);
      }
    });

    const shadowPlane = handle.root.getObjectByName('ScooterGroundContactShadow') as THREE.Mesh | undefined;
    assert.ok(shadowPlane, `${kind} must include ScooterGroundContactShadow mesh`);
    assert.equal(shadowPlane.castShadow, false);
    assert.equal(shadowPlane.receiveShadow, false);

    const shadMat = shadowPlane.material as THREE.MeshBasicMaterial;
    const baseOpacity = shadMat.opacity;
    handle.syncGroundShadow?.(Math.PI / 2, { x: 0.6, y: 0.8, z: 0.2 }, 0);
    const dayX = shadowPlane.position.x;
    const dayZ = shadowPlane.position.z;
    assert.ok(Math.hypot(dayX, dayZ) > 0.01, `${kind} daytime sun offset should project away from light`);

    handle.syncGroundShadow?.(Math.PI / 2, { x: 0.6, y: 0.8, z: 0.2 }, 1);
    assert.ok(shadMat.opacity < baseOpacity, `${kind} contact shadow should soften at night`);
  }
});


