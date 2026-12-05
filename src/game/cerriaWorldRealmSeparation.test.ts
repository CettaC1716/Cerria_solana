import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isNorthOrSouthResidenceEmptyOnMainMap,
  isWarzoneRealmActive,
  resolveMapPropRealm,
  resolveWorldRealmVisibility,
  shouldAllowCombatVehicleSpawnOrMount,
  shouldSpawnWarzoneEntity,
} from './cerriaWorldRealmSeparation';

test('resolveMapPropRealm routes Warzone vehicles and combat obstacles to warzone realm', () => {
  assert.equal(resolveMapPropRealm('dump_truck'), 'warzone');
  assert.equal(resolveMapPropRealm('explosive_barrel'), 'warzone');
  assert.equal(resolveMapPropRealm('barricade'), 'warzone');
  assert.equal(resolveMapPropRealm('concrete_fence'), 'warzone');
  assert.equal(resolveMapPropRealm('tank_1a'), 'warzone');
  assert.equal(resolveMapPropRealm('power_core'), 'warzone');
  assert.equal(resolveMapPropRealm('bench'), 'main_city');
  assert.equal(resolveMapPropRealm('recycle_bin'), 'main_city');
  assert.equal(resolveMapPropRealm('tree_purple'), 'shared');
  assert.equal(resolveMapPropRealm('river_rock'), 'shared');
  assert.equal(resolveMapPropRealm('hydrant'), 'shared');
});

test('shouldSpawnWarzoneEntity and vehicle mount gates strictly require active warzone mode', () => {
  assert.equal(shouldSpawnWarzoneEntity('lobby', 'safezone', 'sandbox'), false);
  assert.equal(shouldSpawnWarzoneEntity('safezone', 'safezone', 'sandbox'), false);
  assert.equal(shouldSpawnWarzoneEntity('lobby', 'warzone', 'sandbox'), false);
  assert.equal(shouldSpawnWarzoneEntity('warzone', 'safezone', 'sandbox'), false);
  assert.equal(shouldSpawnWarzoneEntity('warzone', 'warzone', 'editor'), false);
  assert.equal(shouldSpawnWarzoneEntity('warzone', 'warzone', 'sandbox'), true);
  assert.equal(shouldSpawnWarzoneEntity('warzone', 'warzone', 'match'), true);

  assert.equal(shouldAllowCombatVehicleSpawnOrMount('lobby', 'safezone'), false);
  assert.equal(shouldAllowCombatVehicleSpawnOrMount('safezone', 'safezone'), false);
  assert.equal(shouldAllowCombatVehicleSpawnOrMount('warzone', 'warzone'), true);
});

test('isWarzoneRealmActive requires matching warzone worldMode and cityArenaMode', () => {
  assert.equal(isWarzoneRealmActive('warzone', 'warzone'), true);
  assert.equal(isWarzoneRealmActive('warzone', 'safezone'), false);
  assert.equal(isWarzoneRealmActive('lobby', 'safezone'), false);
  assert.equal(isWarzoneRealmActive('safezone', 'safezone'), false);
});

test('Main Map keeps rental lots/kiosks active while isolating Warzone bases and indoor rooms', () => {
  assert.equal(isNorthOrSouthResidenceEmptyOnMainMap('lobby', 'safezone'), true);
  assert.equal(isNorthOrSouthResidenceEmptyOnMainMap('safezone', 'safezone'), true);
  assert.equal(isNorthOrSouthResidenceEmptyOnMainMap('warzone', 'warzone'), false);

  const mainLobbyVis = resolveWorldRealmVisibility({
    worldMode: 'lobby',
    cityArenaMode: 'safezone',
    playMode: 'sandbox',
    isFlatIndoorRoomMode: false,
  });
  assert.equal(mainLobbyVis.isWarzoneActive, false);
  assert.equal(mainLobbyVis.showOutdoorWorld, true);
  assert.equal(mainLobbyVis.showWarzoneGroup, false);
  assert.equal(mainLobbyVis.showMainCityGroup, true);
  assert.equal(mainLobbyVis.showWarzoneBases, false);
  assert.equal(mainLobbyVis.showResidenceRentalLots, true);
  assert.equal(mainLobbyVis.allowWarzoneSimulation, false);

  const warzoneVis = resolveWorldRealmVisibility({
    worldMode: 'warzone',
    cityArenaMode: 'warzone',
    playMode: 'match',
    isFlatIndoorRoomMode: false,
  });
  assert.equal(warzoneVis.isWarzoneActive, true);
  assert.equal(warzoneVis.showWarzoneGroup, true);
  assert.equal(warzoneVis.showMainCityGroup, false);
  assert.equal(warzoneVis.showWarzoneBases, true);
  assert.equal(warzoneVis.showResidenceRentalLots, false);
  assert.equal(warzoneVis.allowWarzoneSimulation, true);

  const indoorVis = resolveWorldRealmVisibility({
    worldMode: 'lobby',
    cityArenaMode: 'safezone',
    playMode: 'sandbox',
    isFlatIndoorRoomMode: true,
  });
  assert.equal(indoorVis.showOutdoorWorld, false);
  assert.equal(indoorVis.showWarzoneGroup, false);
  assert.equal(indoorVis.showMainCityGroup, false);
  assert.equal(indoorVis.showResidenceRentalLots, false);
});
