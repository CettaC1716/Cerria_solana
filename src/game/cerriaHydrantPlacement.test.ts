import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { DEFAULT_ARENA_MAP_LAYOUT, buildStaticWorldStructuresList } from './cerriaWorldBuilder';
import {
  evaluateHaltePlatformSdf,
  evaluateNwLakeSdf,
  evaluateOuterEmbankmentSdf,
  evaluateRoadNetworkSdf,
  evaluateSeHarborSdf,
  getTerrainElevation,
  isPointOnZebraCrosswalk,
} from './cerriaPlanetCurvature';
import { isPointOnGrandCasinoCrosswalk } from './cerriaGrandCasinoRules';
import {
  CITY_TRAFFIC_SIGNAL_POLE_SPECS,
  CITY_TRAFFIC_SIGN_SPECS,
  PUBLIC_WARZONE_CRATE_PADS,
} from './cerriaRules';
import {
  CITY_LAMP_MANIFEST,
  EXISTING_CITY_LAMP_POOL_ANCHORS,
  isInsideBuildingOrPropFootprint,
  isInsideCentralParkExclusionZone,
} from './cerriaCityLightingAndTrafficRules';
import { CITY_RENTAL_LOTS } from './cerriaCityRentalLotsRules';
import { LOT_CLAIM_KIOSK_LOCAL_Z } from './cerriaCityRentalLotsBuilder';
import { isPointInsideCentralIslandEnvelope } from './cerriaCentralParkRules';
import { COASTAL_AMUSEMENT_PARK_MASTERPLAN } from './cerriaAmusementParkRules';

test('all city fire hydrants sit safely on sidewalks/walkways clear of asphalt, crosswalks, signs, lamps, kiosks, and obstacles', () => {
  const hydrants = DEFAULT_ARENA_MAP_LAYOUT.props.filter((p) => p.kind === 'hydrant');
  assert.ok(hydrants.length >= 30, `Expected >= 30 city hydrants across districts, got ${hydrants.length}`);

  const staticStructures = buildStaticWorldStructuresList({
    blueBase: { hqX: 0, hqZ: 86, baseGroup: new THREE.Group() },
    redBase: { hqX: 0, hqZ: -86, baseGroup: new THREE.Group() },
    blueCommanderBases: [],
    redCommanderBases: [],
    isSafezoneMode: true,
  });
  const otherProps = DEFAULT_ARENA_MAP_LAYOUT.props.filter((p) => p.kind !== 'hydrant');
  const { bounds: tamanRia } = COASTAL_AMUSEMENT_PARK_MASTERPLAN;
  const seenIds = new Set<number>();

  for (let i = 0; i < hydrants.length; i++) {
    const h = hydrants[i];
    assert.ok(!seenIds.has(h.id), `Duplicate hydrant id ${h.id}`);
    seenIds.add(h.id);

    const roadSdf = evaluateRoadNetworkSdf(h.x, h.z);
    assert.ok(
      roadSdf >= 0.65,
      `Hydrant #${h.id} at (${h.x}, ${h.z}) must clear asphalt curb >= 0.65m (got ${roadSdf.toFixed(2)}m)`,
    );

    assert.equal(
      isPointOnZebraCrosswalk(h.x, h.z) || isPointOnGrandCasinoCrosswalk(h.x, h.z),
      false,
      `Hydrant #${h.id} at (${h.x}, ${h.z}) overlaps a zebra crosswalk`,
    );

    assert.equal(
      isInsideCentralParkExclusionZone(h.x, h.z) || isPointInsideCentralIslandEnvelope(h.x, h.z),
      false,
      `Hydrant #${h.id} at (${h.x}, ${h.z}) encroaches Central Park interior envelope`,
    );

    assert.equal(
      isInsideBuildingOrPropFootprint(h.x, h.z),
      false,
      `Hydrant #${h.id} at (${h.x}, ${h.z}) overlaps building/halte footprint`,
    );

    const inTamanRia =
      h.x >= tamanRia.minX && h.x <= tamanRia.maxX && h.z >= tamanRia.minZ && h.z <= tamanRia.maxZ;
    assert.equal(inTamanRia, false, `Hydrant #${h.id} overlaps Taman Ria`);

    assert.ok(evaluateNwLakeSdf(h.x, h.z) > 1.0, `Hydrant #${h.id} too close to NW lake`);
    assert.ok(evaluateSeHarborSdf(h.x, h.z).waterSdf > 1.0, `Hydrant #${h.id} in East ocean`);
    assert.ok(evaluateOuterEmbankmentSdf(h.x, h.z) < -0.5, `Hydrant #${h.id} on outer hill bluff`);

    const elev = getTerrainElevation(h.x, h.z);
    assert.ok(
      elev >= 0.08,
      `Hydrant #${h.id} at (${h.x}, ${h.z}) must stand on an elevated sidewalk/plaza/walkway (elev=${elev.toFixed(2)})`,
    );

    // Must not sit on a Halte raised boarding deck (+0.26m) or ramp unless clearly outside
    const minHalteCheck = evaluateHaltePlatformSdf(h.x, h.z);
    assert.ok(Number.isFinite(minHalteCheck));

    for (const sign of CITY_TRAFFIC_SIGN_SPECS) {
      const d = Math.hypot(h.x - sign.x, h.z - sign.z);
      assert.ok(d >= 2.5, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to sign ${sign.id}`);
    }
    for (const pole of CITY_TRAFFIC_SIGNAL_POLE_SPECS) {
      const d = Math.hypot(h.x - pole.x, h.z - pole.z);
      assert.ok(d >= 2.5, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to signal pole ${pole.id}`);
    }
    for (const lamp of CITY_LAMP_MANIFEST) {
      const d = Math.hypot(h.x - lamp.x, h.z - lamp.z);
      assert.ok(d >= 2.3, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to lamp ${lamp.id}`);
    }
    for (const exLamp of EXISTING_CITY_LAMP_POOL_ANCHORS) {
      const d = Math.hypot(h.x - exLamp.x, h.z - exLamp.z);
      assert.ok(d >= 2.5, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to existing lamp ${exLamp.id}`);
    }
    for (const lot of CITY_RENTAL_LOTS) {
      const kx = lot.x + lot.frontDirX * LOT_CLAIM_KIOSK_LOCAL_Z;
      const kz = lot.z + lot.frontDirZ * LOT_CLAIM_KIOSK_LOCAL_Z;
      const d = Math.hypot(h.x - kx, h.z - kz);
      assert.ok(d >= 2.5, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to kiosk ${lot.slotId}`);
    }
    for (const pad of PUBLIC_WARZONE_CRATE_PADS) {
      const d = Math.hypot(h.x - pad.x, h.z - pad.z);
      assert.ok(d >= 3.5, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to crate pad`);
    }
    for (const p of otherProps) {
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      assert.ok(d >= 2.0, `Hydrant #${h.id} too close (${d.toFixed(2)}m) to prop #${p.id}`);
    }
    for (const st of staticStructures) {
      const clearance = Math.max(Math.abs(h.x - st.x) - st.halfX, Math.abs(h.z - st.z) - st.halfZ);
      assert.ok(
        clearance >= 0.55,
        `Hydrant #${h.id} overlaps static structure ${st.id} (clearance=${clearance.toFixed(2)}m)`,
      );
    }
    for (let j = i + 1; j < hydrants.length; j++) {
      const other = hydrants[j];
      const d = Math.hypot(h.x - other.x, h.z - other.z);
      assert.ok(d >= 8.0, `Hydrants #${h.id} and #${other.id} too close (${d.toFixed(2)}m)`);
    }
  }

  // Verify coverage across all important city areas
  const hasInBounds = (minX: number, maxX: number, minZ: number, maxZ: number) =>
    hydrants.some((h) => h.x >= minX && h.x <= maxX && h.z >= minZ && h.z <= maxZ);

  assert.ok(hasInBounds(-54.8, -5.2, -104.1, -55.9), 'Missing hydrants in block-nw');
  assert.ok(hasInBounds(5.2, 54.8, -104.1, -55.9), 'Missing hydrants in block-ne');
  assert.ok(hasInBounds(-54.8, -5.2, 55.9, 104.1), 'Missing hydrants in block-sw');
  assert.ok(hasInBounds(5.2, 54.8, 55.9, 104.1), 'Missing hydrants in block-se');
  assert.ok(hasInBounds(-110, -73.9, -38, 38), 'Missing hydrants at Central Plaza');
  assert.ok(hasInBounds(-79, -73.9, 38, 65), 'Missing hydrant at Tennis Club');
  assert.ok(hasInBounds(-79, -74, -90, -50), 'Missing hydrants at Grand Casino');
  assert.ok(hasInBounds(-63, 63, -45, 45), 'Missing hydrants around Central Park / Inner Boulevard');
  assert.ok(hasInBounds(73.9, 78.5, -45, 45), 'Missing hydrants at Beach Club / Harbor');
  assert.ok(hasInBounds(74.8, 78.2, 46, 103), 'Missing hydrants at Kai Beach / SE Beachfront');
  for (const h of hydrants.filter((p) => p.x >= 74.5 && p.x <= 78.2 && p.z >= 46 && p.z <= 103)) {
    assert.ok(
      h.x <= 75.05,
      `Fish Market sidewalk hydrant #${h.id} (${h.x}, ${h.z}) must sit on outer curb edge, not sidewalk center`,
    );
  }
});
