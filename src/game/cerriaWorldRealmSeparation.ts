import type { CityArenaMode, WorldMode } from './cerriaRules';
import type { PlacedMapProp, PlayMode } from './cerriaTypes';

export type WorldRealm = 'shared' | 'main_city' | 'warzone';

const WARZONE_PROP_KINDS: ReadonlySet<PlacedMapProp['kind']> = new Set<PlacedMapProp['kind']>([
  'dump_truck',
  'explosive_barrel',
  'barricade',
  'concrete_fence',
  'concrete_fence_1b',
  'giant_tank',
  'tank_1a',
  'tank_1b',
  'power_core',
  'fuel_cell',
  'circuit_module',
  'crane',
  'forklift',
  'h_beam',
  'pallet_1a',
  'barrel_1c',
]);

const MAIN_CITY_PROP_KINDS: ReadonlySet<PlacedMapProp['kind']> = new Set<PlacedMapProp['kind']>([
  'bench',
  'recycle_bin',
]);

/**
 * Classifies map props into architectural realms so Warzone combat vehicles/props
 * can be strictly isolated from Main Map (Central Plaza / Safezone City).
 */
export function resolveMapPropRealm(kind: PlacedMapProp['kind']): WorldRealm {
  if (WARZONE_PROP_KINDS.has(kind)) {
    return 'warzone';
  }
  if (MAIN_CITY_PROP_KINDS.has(kind)) {
    return 'main_city';
  }
  return 'shared';
}

export function isWarzoneRealmActive(
  worldMode: WorldMode,
  cityArenaMode: CityArenaMode = worldMode === 'warzone' ? 'warzone' : 'safezone',
): boolean {
  return worldMode === 'warzone' && cityArenaMode === 'warzone';
}

export function shouldSpawnWarzoneEntity(
  worldMode: WorldMode,
  cityArenaMode: CityArenaMode,
  playMode: PlayMode,
): boolean {
  if (playMode === 'editor') return false;
  return isWarzoneRealmActive(worldMode, cityArenaMode);
}

export function shouldAllowCombatVehicleSpawnOrMount(
  worldMode: WorldMode,
  cityArenaMode: CityArenaMode,
): boolean {
  return isWarzoneRealmActive(worldMode, cityArenaMode);
}

/**
 * North Residence and South Residence are reserved for Warzone base complexes
 * when playing the Warzone mini-game, and intentionally kept clear of buildings
 * on the Main Map ('lobby' / 'safezone') because both maps are cleanly separated.
 */
export function isNorthOrSouthResidenceEmptyOnMainMap(
  worldMode: WorldMode,
  cityArenaMode: CityArenaMode,
): boolean {
  return worldMode !== 'warzone' && cityArenaMode !== 'warzone';
}

export interface WorldRealmVisibilityState {
  isWarzoneActive: boolean;
  showOutdoorWorld: boolean;
  showWarzoneGroup: boolean;
  showMainCityGroup: boolean;
  showWarzoneBases: boolean;
  showResidenceRentalLots: boolean;
  allowWarzoneSimulation: boolean;
}

export function resolveWorldRealmVisibility(params: {
  worldMode: WorldMode;
  cityArenaMode: CityArenaMode;
  playMode: PlayMode;
  isFlatIndoorRoomMode: boolean;
}): WorldRealmVisibilityState {
  const isWarzoneActive = params.worldMode === 'warzone';
  const showOutdoorWorld = !params.isFlatIndoorRoomMode;
  const showWarzoneBases = showOutdoorWorld && isWarzoneActive;
  const showWarzoneGroup =
    showOutdoorWorld && (isWarzoneActive || params.playMode === 'editor');
  const showMainCityGroup = showOutdoorWorld && !isWarzoneActive;
  const showResidenceRentalLots = showOutdoorWorld && !isWarzoneActive;
  const allowWarzoneSimulation =
    params.playMode !== 'editor' &&
    isWarzoneRealmActive(params.worldMode, params.cityArenaMode);

  return {
    isWarzoneActive,
    showOutdoorWorld,
    showWarzoneGroup,
    showMainCityGroup,
    showWarzoneBases,
    showResidenceRentalLots,
    allowWarzoneSimulation,
  };
}
