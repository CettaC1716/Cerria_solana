import * as THREE from 'three';
import type { CitizenId } from './cerriaCitizenRoles';
import { resolveNpcId, type NpcId } from './npcClosenessEngine';
import {
  buildBotanistTaskMesh,
  buildBoutiqueInventoryMesh,
  buildHarborSupplyMesh,
  buildJobDropoffBeaconMesh,
  buildPhotoLandmarkZoneMesh,
  buildResidenceInspectMesh,
  buildStrayScooterMesh,
  type BotanistTaskKind,
  type BoutiqueTaskKind,
  type HarborSupplyVisualKind,
  type ResidenceTaskKind,
} from './cerriaCitizenJobProps';

export {
  buildBotanistTaskMesh,
  buildBoutiqueInventoryMesh,
  buildHarborSupplyMesh,
  buildJobDropoffBeaconMesh,
  buildPhotoLandmarkZoneMesh,
  buildResidenceInspectMesh,
  buildStrayScooterMesh,
  type BotanistTaskKind,
  type BoutiqueTaskKind,
  type HarborSupplyVisualKind,
  type ResidenceTaskKind,
};

export type CitizenJobCategory = 'all' | 'culinary' | 'courier' | 'city_care' | 'creative';

export type CitizenJobKind =
  | 'eco_cleanup'
  | 'express_delivery'
  | 'harbor_seafood_supply'
  | 'city_photojournalist'
  | 'park_botanist'
  | 'scooter_redistribution'
  | 'boutique_inventory_runner'
  | 'residence_inspector';

export type KioskJobId = 'cafe_glasshouse' | CitizenJobKind;

export type CitizenJobAccentColor = 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'cyan';

export interface CitizenJobCatalogEntry {
  id: KioskJobId;
  category: Exclude<CitizenJobCategory, 'all'>;
  categoryLabel: string;
  title: string;
  shortTitle: string;
  badgeLabel: string;
  employerCitizenId: CitizenId;
  employerName: string;
  employerRole: string;
  districtLabel: string;
  payRangeLabel: string;
  minCerbuck: number;
  maxCerbuck: number;
  xpReward: number;
  bonusSummary: string;
  description: string;
  stepsSummary: readonly string[];
  thumbnailKeys: readonly string[];
  fallbackImageUrl?: string;
  accentColor: CitizenJobAccentColor;
}

export const CITIZEN_JOB_CATEGORIES: readonly { id: CitizenJobCategory; label: string }[] = [
  { id: 'all', label: 'All Jobs' },
  { id: 'culinary', label: 'Culinary' },
  { id: 'courier', label: 'Courier' },
  { id: 'city_care', label: 'City Care' },
  { id: 'creative', label: 'Creative' },
];

export type EcoTrashVisualKind = 'coffee_cup' | 'soda_can' | 'trash_bag' | 'cardboard_box';

export interface EcoCleanupTrashSpot {
  id: string;
  x: number;
  z: number;
  label: string;
  trashKind: EcoTrashVisualKind;
  districtLabel: string;
}

export interface CityRecycleBinSpot {
  id: number;
  x: number;
  z: number;
  districtLabel: string;
}

export interface ExpressDeliveryOrderSpec {
  orderId: string;
  senderCitizenId: CitizenId;
  senderNpcId: NpcId;
  senderName: string;
  recipientCitizenId: CitizenId;
  recipientNpcId: NpcId;
  recipientName: string;
  itemLabel: string;
  originLabel: string;
  districtHint: string;
  senderPickupReply: string;
  thankYouReply: string;
}

export interface HarborSeafoodSpot {
  id: string;
  x: number;
  z: number;
  label: string;
  supplyKind: HarborSupplyVisualKind;
  districtLabel: string;
}

export interface HarborDropoffTarget {
  id: 'bites_sips' | 'glasshouse_cafe';
  label: string;
  districtLabel: string;
  x: number;
  z: number;
}

export type PhotoTimeWindowKey = 'day' | 'sunset' | 'night';

export interface PhotoLandmarkSpot {
  id: string;
  x: number;
  z: number;
  label: string;
  districtLabel: string;
  cameraHint: string;
}

export interface ParkBotanistSpot {
  id: string;
  x: number;
  z: number;
  label: string;
  actionVerb: string;
  taskKind: BotanistTaskKind;
  districtLabel: string;
}

export interface StrayScooterSpot {
  id: string;
  x: number;
  z: number;
  label: string;
  scooterCode: string;
  districtLabel: string;
}

export interface BoutiqueInventorySpot {
  id: string;
  x: number;
  z: number;
  label: string;
  actionVerb: string;
  taskKind: BoutiqueTaskKind;
  districtLabel: string;
}

export type ResidenceInspectorDistrictZone =
  | 'west_plaza'
  | 'central_plaza'
  | 'beach_club'
  | 'north_residence'
  | 'south_residence';

export interface ResidenceInspectorDistrictZoneMeta {
  zoneId: ResidenceInspectorDistrictZone;
  districtLabel: string;
  shortTag: string;
  employerCitizenId: CitizenId;
  employerNpcId: NpcId;
  employerName: string;
  employerRoleLabel: string;
  targetSummaryLabel: string;
}

export interface ResidenceInspectorSpot {
  id: string;
  x: number;
  z: number;
  rotY: number;
  wallOffsetM: number;
  label: string;
  actionVerb: string;
  taskKind: ResidenceTaskKind;
  districtZone: ResidenceInspectorDistrictZone;
  districtLabel: string;
}

export interface EcoCleanupJobState {
  kind: 'eco_cleanup';
  shiftId: string;
  startedAtMs: number;
  spots: readonly EcoCleanupTrashSpot[];
  collectedSpotIds: readonly string[];
  stage: 'collecting' | 'ready_to_recycle';
}

export interface ExpressDeliveryJobState {
  kind: 'express_delivery';
  orderId: string;
  stage: 'pickup_from_sender' | 'deliver_to_recipient';
  senderCitizenId: CitizenId;
  senderNpcId: NpcId;
  senderName: string;
  recipientCitizenId: CitizenId;
  recipientNpcId: NpcId;
  recipientName: string;
  itemLabel: string;
  originLabel: string;
  districtHint: string;
  startedAtMs: number;
  bonusDeadlineMs: number;
  senderPickupReply: string;
  thankYouReply: string;
}

export interface HarborSeafoodSupplyJobState {
  kind: 'harbor_seafood_supply';
  shiftId: string;
  startedAtMs: number;
  spots: readonly HarborSeafoodSpot[];
  collectedSpotIds: readonly string[];
  freshCatchCount: number;
  dropoffTarget: HarborDropoffTarget;
  stage: 'gathering' | 'delivering';
}

export interface CityPhotojournalistJobState {
  kind: 'city_photojournalist';
  shiftId: string;
  startedAtMs: number;
  landmarks: readonly PhotoLandmarkSpot[];
  capturedLandmarkIds: readonly string[];
  requestedTimeWindow: PhotoTimeWindowKey;
  timeBonusLandmarkIds: readonly string[];
}

export interface ParkBotanistJobState {
  kind: 'park_botanist';
  shiftId: string;
  startedAtMs: number;
  spots: readonly ParkBotanistSpot[];
  completedSpotIds: readonly string[];
}

export interface ScooterRedistributionJobState {
  kind: 'scooter_redistribution';
  shiftId: string;
  startedAtMs: number;
  bonusDeadlineMs: number;
  spots: readonly StrayScooterSpot[];
  retrievedSpotIds: readonly string[];
  stage: 'retrieving' | 'returning_to_hub';
}

export interface BoutiqueInventoryRunnerJobState {
  kind: 'boutique_inventory_runner';
  shiftId: string;
  startedAtMs: number;
  bonusDeadlineMs: number;
  spots: readonly BoutiqueInventorySpot[];
  completedSpotIds: readonly string[];
  stage: 'collecting_and_auditing' | 'report_to_boutique';
}

export interface ResidenceInspectorJobState {
  kind: 'residence_inspector';
  shiftId: string;
  startedAtMs: number;
  districtZone: ResidenceInspectorDistrictZone;
  districtLabel: string;
  employerCitizenId: CitizenId;
  employerNpcId: NpcId;
  employerName: string;
  employerRoleLabel: string;
  spots: readonly ResidenceInspectorSpot[];
  inspectedSpotIds: readonly string[];
}

export type ActiveCitizenJobState =
  | { kind: 'none' }
  | EcoCleanupJobState
  | ExpressDeliveryJobState
  | HarborSeafoodSupplyJobState
  | CityPhotojournalistJobState
  | ParkBotanistJobState
  | ScooterRedistributionJobState
  | BoutiqueInventoryRunnerJobState
  | ResidenceInspectorJobState;

export const ECO_CLEANUP_TOTAL_TRASH_COUNT = 5;
export const ECO_CLEANUP_REWARD_CERBUCK = 120;
export const ECO_CLEANUP_REWARD_XP = 90;
export const ECO_CLEANUP_PICKUP_RADIUS_M = 2.75;
export const ECO_CLEANUP_RECYCLE_RADIUS_M = 3.15;

export const EXPRESS_DELIVERY_BASE_CERBUCK = 110;
export const EXPRESS_DELIVERY_BONUS_TIP_CERBUCK = 40;
export const EXPRESS_DELIVERY_REWARD_XP = 110;
export const EXPRESS_DELIVERY_CLOSENESS_BONUS = 8;
export const EXPRESS_DELIVERY_BONUS_WINDOW_SEC = 120;
export const EXPRESS_DELIVERY_HANDOFF_RADIUS_M = 3.25;

export const HARBOR_SEAFOOD_TOTAL_COUNT = 3;
export const HARBOR_SEAFOOD_BASE_CERBUCK = 130;
export const HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK = 20;
export const HARBOR_SEAFOOD_REWARD_XP = 115;
export const HARBOR_SEAFOOD_CLOSENESS_BONUS = 8;
export const HARBOR_SEAFOOD_INTERACT_RADIUS_M = 3.1;

export const PHOTOJOURNALIST_TOTAL_COUNT = 3;
export const PHOTOJOURNALIST_BASE_CERBUCK = 120;
export const PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK = 20;
export const PHOTOJOURNALIST_REWARD_XP = 120;
export const PHOTOJOURNALIST_CLOSENESS_BONUS = 8;
export const PHOTOJOURNALIST_CAPTURE_RADIUS_M = 14.5;

export const PARK_BOTANIST_TOTAL_COUNT = 4;
export const PARK_BOTANIST_REWARD_CERBUCK = 125;
export const PARK_BOTANIST_REWARD_XP = 100;
export const PARK_BOTANIST_CLOSENESS_BONUS = 7;
export const PARK_BOTANIST_INTERACT_RADIUS_M = 3.0;

export const SCOOTER_REDISTRIBUTION_TOTAL_COUNT = 3;
export const SCOOTER_REDISTRIBUTION_BASE_CERBUCK = 125;
export const SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK = 35;
export const SCOOTER_REDISTRIBUTION_BONUS_WINDOW_SEC = 180;
export const SCOOTER_REDISTRIBUTION_REWARD_XP = 115;
export const SCOOTER_REDISTRIBUTION_CLOSENESS_BONUS = 8;
export const SCOOTER_REDISTRIBUTION_INTERACT_RADIUS_M = 3.2;

export const BOUTIQUE_INVENTORY_TOTAL_COUNT = 4;
export const BOUTIQUE_INVENTORY_BASE_CERBUCK = 120;
export const BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK = 35;
export const BOUTIQUE_INVENTORY_BONUS_WINDOW_SEC = 150;
export const BOUTIQUE_INVENTORY_REWARD_XP = 110;
export const BOUTIQUE_INVENTORY_CLOSENESS_BONUS = 8;
export const BOUTIQUE_INVENTORY_INTERACT_RADIUS_M = 3.1;

export const RESIDENCE_INSPECTOR_TOTAL_COUNT = 4;
export const RESIDENCE_INSPECTOR_REWARD_CERBUCK = 135;
export const RESIDENCE_INSPECTOR_REWARD_XP = 110;
export const RESIDENCE_INSPECTOR_CLOSENESS_BONUS = 8;
export const RESIDENCE_INSPECTOR_INTERACT_RADIUS_M = 3.2;

export const SCOOTER_HUB_RETURN_DOCK = {
  x: -100.4,
  z: -12.8,
  label: 'West Plaza Scooter Hub Dock',
  districtLabel: 'West Plaza · Scooter Hub',
} as const;

export const BOUTIQUE_REPORT_POINT = {
  x: 15.2,
  z: 2.2,
  label: "Nadia's Boutique Counter",
  districtLabel: 'Central Plaza Boutique',
} as const;

export const CITIZEN_JOB_ACTION_EVENT = 'cerria-citizen-job-action';
export const CITIZEN_JOB_STATE_SYNC_EVENT = 'cerria-citizen-job-state-sync';

export type CitizenJobActionDetail =
  | { type: 'start_eco_cleanup' }
  | { type: 'start_express_delivery'; preferredRecipientId?: CitizenId }
  | { type: 'start_citizen_job'; kind: CitizenJobKind }
  | { type: 'pickup_trash_spot'; spotId: string }
  | { type: 'deposit_recycle_bin' }
  | { type: 'pickup_express_delivery'; senderCitizenId?: CitizenId }
  | { type: 'complete_express_delivery'; recipientCitizenId?: CitizenId }
  | { type: 'collect_harbor_supply'; spotId: string }
  | { type: 'deliver_harbor_supply' }
  | { type: 'open_photo_camera_for_landmark'; landmarkId: string }
  | { type: 'tend_botanist_spot'; spotId: string }
  | { type: 'retrieve_stray_scooter'; spotId: string }
  | { type: 'return_scooters_to_hub' }
  | { type: 'complete_boutique_spot'; spotId: string }
  | { type: 'report_boutique_inventory' }
  | { type: 'inspect_residence_spot'; spotId: string }
  | { type: 'cancel_active_job' };

export const CITIZEN_JOB_CATALOG: readonly CitizenJobCatalogEntry[] = [
  {
    id: 'cafe_glasshouse',
    category: 'culinary',
    categoryLabel: 'Culinary',
    title: 'Cafe Glasshouse · Barista Shift',
    shortTitle: 'Cafe Glasshouse',
    badgeLabel: 'BARISTA SHIFT',
    employerCitizenId: 'citizen_tari',
    employerName: 'Tari',
    employerRole: 'Head Barista · Glasshouse Cafe',
    districtLabel: 'West Plaza · Glasshouse Cafe',
    payRangeLabel: 'Per Order',
    minCerbuck: 45,
    maxCerbuck: 240,
    xpReward: 85,
    bonusSummary: 'Tips per drink & pastry served',
    description:
      'Check in on the Work Rota inside Glasshouse Cafe and serve drinks and pastries.',
    stepsSummary: [
      'Check in at Work Rota',
      'Make guest drinks & pastries',
      'Serve at counter for CB',
    ],
    thumbnailKeys: ['jobs_cafe', 'glasshouse_cafe', 'cafe_glasshouse'],
    accentColor: 'emerald',
  },
  {
    id: 'harbor_seafood_supply',
    category: 'culinary',
    categoryLabel: 'Culinary',
    title: 'Harbor Seafood Supply',
    shortTitle: 'Harbor Seafood Supply',
    badgeLabel: 'SEAFOOD SUPPLY',
    employerCitizenId: 'npc_kai',
    employerName: 'Kai',
    employerRole: 'Harbor Fisherman · Kai Fish Market',
    districtLabel: 'Fish Market → Bites & Sips / Cafe',
    payRangeLabel: '130–190 CB',
    minCerbuck: HARBOR_SEAFOOD_BASE_CERBUCK,
    maxCerbuck:
      HARBOR_SEAFOOD_BASE_CERBUCK +
      HARBOR_SEAFOOD_TOTAL_COUNT * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK,
    xpReward: HARBOR_SEAFOOD_REWARD_XP,
    bonusSummary: '+20 CB Fresh Catch bonus per fish caught',
    description:
      'Pick up the 3 packed cargo crates lined up beside Kai Fish Market (or catch fresh fish), then deliver to the restaurant entrance.',
    stepsSummary: [
      'Pick up 3 side-by-side cargo packs',
      'Deliver to restaurant entrance door',
      'Sort supply for payout',
    ],
    thumbnailKeys: ['kai_fish_market', 'beachfront_harbor', 'beach_club'],
    accentColor: 'cyan',
  },
  {
    id: 'express_delivery',
    category: 'courier',
    categoryLabel: 'Courier',
    title: 'Cerria Express Delivery',
    shortTitle: 'Express Delivery',
    badgeLabel: 'COURIER SHIFT',
    employerCitizenId: 'citizen_tari',
    employerName: 'Tari & Citizens',
    employerRole: 'City Dispatch · Cross-District',
    districtLabel: 'Central Plaza · Beach · Oasis',
    payRangeLabel: '110–150 CB',
    minCerbuck: EXPRESS_DELIVERY_BASE_CERBUCK,
    maxCerbuck: EXPRESS_DELIVERY_BASE_CERBUCK + EXPRESS_DELIVERY_BONUS_TIP_CERBUCK,
    xpReward: EXPRESS_DELIVERY_REWARD_XP,
    bonusSummary: '+40 CB Speed Tip within 2 min',
    description:
      'Pick up café or harbor orders from NPCs and deliver them across Cerria.',
    stepsSummary: [
      'Pick up order from sender',
      'Follow path to recipient',
      'Deliver fast for Speed Tip',
    ],
    thumbnailKeys: ['beach_club', 'central_plaza', 'glasshouse_cafe'],
    accentColor: 'sky',
  },
  {
    id: 'scooter_redistribution',
    category: 'courier',
    categoryLabel: 'Courier',
    title: 'Scooter Fleet Redistribution',
    shortTitle: 'Scooter Redistribution',
    badgeLabel: 'FLEET PATROL',
    employerCitizenId: 'citizen_bima',
    employerName: 'Bima',
    employerRole: 'Scooter Mechanic · West Plaza Scooter Hub',
    districtLabel: 'Harbor & Residence → West Plaza Scooter Hub',
    payRangeLabel: '125–160 CB',
    minCerbuck: SCOOTER_REDISTRIBUTION_BASE_CERBUCK,
    maxCerbuck:
      SCOOTER_REDISTRIBUTION_BASE_CERBUCK + SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK,
    xpReward: SCOOTER_REDISTRIBUTION_REWARD_XP,
    bonusSummary: '+35 CB Swift Return · up to +20 CB Mechanic Bonus',
    description:
      'Collect 3 stray scooters and pass Bima’s pit-stop tune-up at West Plaza Hub.',
    stepsSummary: [
      'Tag 3 stray scooters',
      'Return to Scooter Hub',
      'Pass tire & battery tune-up',
    ],
    thumbnailKeys: ['central_plaza', 'beachfront_harbor', 'south_residence'],
    accentColor: 'sky',
  },
  {
    id: 'boutique_inventory_runner',
    category: 'courier',
    categoryLabel: 'Courier',
    title: 'Boutique Packaging & Display Assistant',
    shortTitle: 'Boutique Packaging',
    badgeLabel: 'BOUTIQUE STYLE',
    employerCitizenId: 'city_plaza_nadia',
    employerName: 'Nadia',
    employerRole: 'Style Director · Central Boutique',
    districtLabel: 'Central Plaza · Boutique · Salon · Pavilion',
    payRangeLabel: '120–175 CB',
    minCerbuck: BOUTIQUE_INVENTORY_BASE_CERBUCK,
    maxCerbuck: BOUTIQUE_INVENTORY_BASE_CERBUCK + BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK + 20,
    xpReward: BOUTIQUE_INVENTORY_REWARD_XP,
    bonusSummary: '+35 CB Merchandising · up to +20 CB Stylist Bonus',
    description:
      'Help pack gift boxes at the storefront tables and style Nadia’s Central Plaza displays.',
    stepsSummary: [
      'Help pack 2 gift tables',
      'Style 2 front displays',
      'Match 3 showcase looks',
    ],
    thumbnailKeys: ['central_plaza', 'central_park', 'glasshouse_cafe'],
    accentColor: 'violet',
  },
  {
    id: 'eco_cleanup',
    category: 'city_care',
    categoryLabel: 'City Care',
    title: 'Promenade & Civic Cleanup Patrol',
    shortTitle: 'Civic Cleanup Patrol',
    badgeLabel: 'PATROL CLEANUP',
    employerCitizenId: 'city_plaza_raka',
    employerName: 'Raka',
    employerRole: 'Beach Club & Promenade Security',
    districtLabel: 'Central Park · Halte · Promenade',
    payRangeLabel: '120–140 CB',
    minCerbuck: ECO_CLEANUP_REWARD_CERBUCK,
    maxCerbuck: ECO_CLEANUP_REWARD_CERBUCK + 20,
    xpReward: ECO_CLEANUP_REWARD_XP,
    bonusSummary: 'Up to +20 CB Recycling Sort Bonus',
    description:
      'Pick up 5 litter spots around the park and plaza, then sort them at a Recycle Bin.',
    stepsSummary: [
      'Gather 5 litter clusters',
      'Visit any Recycle Bin',
      'Sort items into 3 bins',
    ],
    thumbnailKeys: ['central_park', 'central_plaza'],
    accentColor: 'emerald',
  },
  {
    id: 'park_botanist',
    category: 'city_care',
    categoryLabel: 'City Care',
    title: 'Park Botanist & Garden Care',
    shortTitle: 'Park Botanist',
    badgeLabel: 'GARDEN CARE',
    employerCitizenId: 'citizen_kenji',
    employerName: 'Kenji',
    employerRole: 'Park Steward · Central Park & Oasis',
    districtLabel: 'Central Park · Halte Sakura · Oasis',
    payRangeLabel: '125–165 CB',
    minCerbuck: PARK_BOTANIST_REWARD_CERBUCK,
    maxCerbuck: PARK_BOTANIST_REWARD_CERBUCK + 40,
    xpReward: PARK_BOTANIST_REWARD_XP,
    bonusSummary: 'Up to +10 CB Precision Bonus per stop',
    description:
      'Water planters, trim leaves, and wire park lamps across 4 garden stops.',
    stepsSummary: [
      'Visit 4 park stations',
      'Water plants or fix lamp fuses',
      'Finish all 4 stops for pay',
    ],
    thumbnailKeys: ['central_park', 'nw_fishing_lake', 'central_plaza'],
    accentColor: 'emerald',
  },
  {
    id: 'residence_inspector',
    category: 'city_care',
    categoryLabel: 'City Care',
    title: 'City Building & Plot Kiosk Inspector',
    shortTitle: 'City Inspector',
    badgeLabel: 'CITY INSPECT',
    employerCitizenId: 'npc_hana',
    employerName: 'Hana / Nadia / Raka',
    employerRole: 'District Building & Plot Kiosk Care',
    districtLabel: 'Single District · West / Central / Beach / Kiosks',
    payRangeLabel: '135–175 CB',
    minCerbuck: RESIDENCE_INSPECTOR_REWARD_CERBUCK,
    maxCerbuck: RESIDENCE_INSPECTOR_REWARD_CERBUCK + 40,
    xpReward: RESIDENCE_INSPECTOR_REWARD_XP,
    bonusSummary: 'Up to +10 CB Calibration Bonus per stop',
    description:
      'Calibrate 4 wall-mounted building utility meters in one permanent plaza (West Plaza, Central Plaza, or Beach Club) or repair 4 plot kavling kiosks in a single residence block.',
    stepsSummary: [
      'Check 4 meters/kiosks in 1 district',
      'Calibrate 3 utility dials',
      'Finish all 4 checks for pay',
    ],
    thumbnailKeys: ['central_plaza', 'beach_club', 'north_residence'],
    fallbackImageUrl: '/assets/kiosk/district_north_residence.webp',
    accentColor: 'amber',
  },
  {
    id: 'city_photojournalist',
    category: 'creative',
    categoryLabel: 'Creative',
    title: 'City Photojournalist · Landmark Snap',
    shortTitle: 'City Photojournalist',
    badgeLabel: 'LANDMARK SNAP',
    employerCitizenId: 'citizen_mira',
    employerName: 'Mira',
    employerRole: 'Visual Storyteller · Beach Club',
    districtLabel: 'Central Park · Salon · Beach · Casino',
    payRangeLabel: '120–180 CB',
    minCerbuck: PHOTOJOURNALIST_BASE_CERBUCK,
    maxCerbuck:
      PHOTOJOURNALIST_BASE_CERBUCK +
      PHOTOJOURNALIST_TOTAL_COUNT * PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK,
    xpReward: PHOTOJOURNALIST_REWARD_XP,
    bonusSummary: '+20 CB Golden Shot per matched lighting shot',
    description:
      'Snap 3 Cerria landmarks with your camera for Mira’s city feature.',
    stepsSummary: [
      'Visit 3 assigned landmarks',
      'Snap each landmark photo',
      'Match lighting for +20 CB',
    ],
    thumbnailKeys: ['beach_club', 'grand_casino', 'central_park'],
    accentColor: 'rose',
  },
];

export function getCitizenJobCatalogEntry(id: KioskJobId): CitizenJobCatalogEntry {
  return CITIZEN_JOB_CATALOG.find((entry) => entry.id === id) ?? CITIZEN_JOB_CATALOG[0];
}

/**
 * Curated pedestrian-accessible litter spawn points around Central Park, Halte Park,
 * Glasshouse Cafe patio, and West/East Oasis walkways.
 */
export const ECO_CLEANUP_SPAWN_POOL: readonly EcoCleanupTrashSpot[] = [
  {
    id: 'trash_plaza_fountain_w',
    x: 19.5,
    z: -4.2,
    label: 'Used Coffee Cup',
    trashKind: 'coffee_cup',
    districtLabel: 'Central Plaza Promenade',
  },
  {
    id: 'trash_plaza_fountain_e',
    x: 37.8,
    z: 5.4,
    label: 'Crushed Soda Can',
    trashKind: 'soda_can',
    districtLabel: 'Central Plaza East',
  },
  {
    id: 'trash_halte_park_lily',
    x: 3.5,
    z: -24.0,
    label: 'Picnic Trash Bag',
    trashKind: 'trash_bag',
    districtLabel: 'Halte Sakura Garden',
  },
  {
    id: 'trash_cafe_terrace_s',
    x: 13.8,
    z: 8.6,
    label: 'Pastry Takeout Box',
    trashKind: 'cardboard_box',
    districtLabel: 'Glasshouse Cafe Patio',
  },
  {
    id: 'trash_west_oasis_walk',
    x: -50.0,
    z: -4.0,
    label: 'Plastic Drink Cup',
    trashKind: 'coffee_cup',
    districtLabel: 'West Oasis Walkway',
  },
  {
    id: 'trash_south_crosswalk',
    x: -4.5,
    z: 28.5,
    label: 'Empty Beverage Can',
    trashKind: 'soda_can',
    districtLabel: 'South Avenue Sidewalk',
  },
  {
    id: 'trash_north_halte_bench',
    x: -9.5,
    z: -33.5,
    label: 'Tied Litter Bag',
    trashKind: 'trash_bag',
    districtLabel: 'Central Tram Stop',
  },
  {
    id: 'trash_boutique_corner',
    x: 26.8,
    z: 6.8,
    label: 'Discarded Parcel Box',
    trashKind: 'cardboard_box',
    districtLabel: 'Boutique Terrace',
  },
];

/**
 * Exact coordinates of the 8 `recycle-bin.glb` props placed in DEFAULT_ARENA_MAP_LAYOUT.
 */
export const CITY_RECYCLE_BIN_SPOTS: readonly CityRecycleBinSpot[] = [
  { id: 580, x: -6.8, z: -34.5, districtLabel: 'North Tram Halte' },
  { id: 581, x: -1.0, z: 37.3, districtLabel: 'South Park Entrance' },
  { id: 582, x: -47.5, z: -13.3, districtLabel: 'NW Oasis Bench' },
  { id: 583, x: -47.5, z: 13.3, districtLabel: 'SW Oasis Bench' },
  { id: 584, x: -44.2, z: -5.1, districtLabel: 'West Oasis North' },
  { id: 585, x: -44.2, z: 5.1, districtLabel: 'West Oasis South' },
  { id: 586, x: -12.6, z: -41.8, districtLabel: 'North Avenue Corner' },
  { id: 587, x: -12.6, z: 41.8, districtLabel: 'South Avenue Corner' },
];

export const HARBOR_SEAFOOD_SPOT_POOL: readonly HarborSeafoodSpot[] = [
  {
    id: 'harbor_snapper_crate',
    x: 80.1,
    z: 54.85,
    label: 'Fresh Snapper Crate',
    supplyKind: 'seafood_crate',
    districtLabel: 'Kai Fish Market Side Bay',
  },
  {
    id: 'harbor_prawn_cooler',
    x: 81.3,
    z: 54.85,
    label: 'Chilled Prawn Cooler',
    supplyKind: 'ice_cooler',
    districtLabel: 'Kai Fish Market Side Bay',
  },
  {
    id: 'harbor_coconut_basket',
    x: 82.5,
    z: 54.85,
    label: 'Young Coconut Basket',
    supplyKind: 'coconut_basket',
    districtLabel: 'Kai Fish Market Side Bay',
  },
];

export const HARBOR_SEAFOOD_DROPOFF_TARGETS: readonly HarborDropoffTarget[] = [
  {
    id: 'bites_sips',
    label: 'Bites & Sips Pavilion',
    districtLabel: 'Central Plaza · Bites & Sips Entrance',
    x: 39.2,
    z: 0.6,
  },
  {
    id: 'glasshouse_cafe',
    label: 'Glasshouse Cafe',
    districtLabel: 'West Plaza · Glasshouse Cafe Entrance',
    x: -90.55,
    z: 21.1,
  },
];

export const PHOTOJOURNALIST_LANDMARK_POOL: readonly PhotoLandmarkSpot[] = [
  {
    id: 'photo_central_fountain',
    x: 19.6,
    z: -2.4,
    label: 'Central Park Fountain',
    districtLabel: 'Central Plaza',
    cameraHint: 'Frame the Civic Cascade Fountain in the center of the plaza',
  },
  {
    id: 'photo_glow_studio',
    x: 25.74,
    z: 6.1,
    label: 'Glow Studio Salon',
    districtLabel: 'Central Plaza South',
    cameraHint: 'Capture the boutique awning and storefront of Glow Studio Salon',
  },
  {
    id: 'photo_beach_club',
    x: 84.0,
    z: -4.0,
    label: 'Beach Club Pool Deck',
    districtLabel: 'Beach Club Promenade',
    cameraHint: 'Frame the palm-lined Beach Club deck and ocean horizon',
  },
  {
    id: 'photo_grand_casino',
    x: -74.0,
    z: -58.0,
    label: 'Grand Casino Foyer',
    districtLabel: 'Grand Casino Plaza',
    cameraHint: 'Capture the Grand Casino illuminated entrance promenade',
  },
  {
    id: 'photo_kai_harbor',
    x: 87.8,
    z: 62.5,
    label: 'Kai Harbor Pier',
    districtLabel: 'Kai Fish Market',
    cameraHint: 'Frame the wooden coastal pier and fish market stalls',
  },
  {
    id: 'photo_sakura_pond',
    x: 4.0,
    z: -24.2,
    label: 'Halte Sakura Garden',
    districtLabel: 'Central Park North',
    cameraHint: 'Capture the Wisteria Pergola Pond and blooming sakura trees',
  },
];

export const PARK_BOTANIST_SPOT_POOL: readonly ParkBotanistSpot[] = [
  {
    id: 'botanist_plaza_hydrangea_nw',
    x: 16.4,
    z: -8.2,
    label: 'Northwest Hydrangea Planter',
    actionVerb: 'Water',
    taskKind: 'water_hydrangea',
    districtLabel: 'Central Park',
  },
  {
    id: 'botanist_plaza_hydrangea_ne',
    x: 33.2,
    z: -11.8,
    label: 'Northeast Hydrangea Bed',
    actionVerb: 'Water',
    taskKind: 'water_hydrangea',
    districtLabel: 'Central Park',
  },
  {
    id: 'botanist_sakura_leaves',
    x: 3.2,
    z: -23.4,
    label: 'Halte Sakura Dry Leaves',
    actionVerb: 'Sweep',
    taskKind: 'clear_dry_leaves',
    districtLabel: 'Halte Sakura Garden',
  },
  {
    id: 'botanist_west_oasis_leaves',
    x: -46.0,
    z: -8.0,
    label: 'West Oasis Fallen Leaves',
    actionVerb: 'Sweep',
    taskKind: 'clear_dry_leaves',
    districtLabel: 'West Oasis Walkway',
  },
  {
    id: 'botanist_north_lamp',
    x: 18.2,
    z: -17.4,
    label: 'North Lawn Garden Lantern',
    actionVerb: 'Check',
    taskKind: 'check_park_lamp',
    districtLabel: 'Central Park North',
  },
  {
    id: 'botanist_east_lamp',
    x: 54.0,
    z: 6.0,
    label: 'East Promenade Lantern',
    actionVerb: 'Check',
    taskKind: 'check_park_lamp',
    districtLabel: 'East Oasis Edge',
  },
  {
    id: 'botanist_sw_oasis_hydrangea',
    x: -46.0,
    z: 8.0,
    label: 'Southwest Oasis Hydrangea',
    actionVerb: 'Water',
    taskKind: 'water_hydrangea',
    districtLabel: 'West Oasis South',
  },
];

export const STRAY_SCOOTER_SPOT_POOL: readonly StrayScooterSpot[] = [
  {
    id: 'stray_scooter_harbor',
    x: 78.5,
    z: 26.5,
    label: 'Stray Scooter #04',
    scooterCode: 'CR-04',
    districtLabel: 'Beachfront Harbor',
  },
  {
    id: 'stray_scooter_south_res',
    x: -24.0,
    z: 60.2,
    label: 'Stray Scooter #11',
    scooterCode: 'CR-11',
    districtLabel: 'South Residence',
  },
  {
    id: 'stray_scooter_west_oasis',
    x: -46.0,
    z: -4.0,
    label: 'Stray Scooter #07',
    scooterCode: 'CR-07',
    districtLabel: 'West Oasis Shore',
  },
  {
    id: 'stray_scooter_north_res',
    x: 28.0,
    z: -60.2,
    label: 'Stray Scooter #15',
    scooterCode: 'CR-15',
    districtLabel: 'North Residence',
  },
  {
    id: 'stray_scooter_beach_club',
    x: 84.0,
    z: -10.0,
    label: 'Stray Scooter #09',
    scooterCode: 'CR-09',
    districtLabel: 'Beach Club Walk',
  },
];

export const BOUTIQUE_INVENTORY_SPOT_POOL: readonly BoutiqueInventorySpot[] = [
  {
    id: 'boutique_pack_boutique_north',
    x: 14.3,
    z: -2.2,
    label: 'Boutique Ribbon Gift Table',
    actionVerb: 'Pack',
    taskKind: 'collect_stock',
    districtLabel: 'Central Plaza Boutique',
  },
  {
    id: 'boutique_pack_boutique_south',
    x: 14.3,
    z: 1.4,
    label: 'Apparel & Box Wrapping Table',
    actionVerb: 'Pack',
    taskKind: 'collect_stock',
    districtLabel: 'Central Plaza Boutique',
  },
  {
    id: 'boutique_pack_glow_salon_west',
    x: 26.8,
    z: 7.1,
    label: 'Salon Beauty Gift Table',
    actionVerb: 'Pack',
    taskKind: 'collect_stock',
    districtLabel: 'Glow Studio Salon',
  },
  {
    id: 'boutique_display_tower',
    x: 14.6,
    z: -0.4,
    label: 'Boutique Front Showcase',
    actionVerb: 'Style',
    taskKind: 'inspect_display',
    districtLabel: 'Central Plaza Boutique',
  },
  {
    id: 'boutique_display_glow_studio',
    x: 32.8,
    z: 7.1,
    label: 'Glow Studio Lookbook Stand',
    actionVerb: 'Style',
    taskKind: 'inspect_display',
    districtLabel: 'Glow Studio Salon',
  },
  {
    id: 'boutique_display_bites_sips',
    x: 37.8,
    z: -4.2,
    label: 'Bites & Sips Patio Stand',
    actionVerb: 'Style',
    taskKind: 'inspect_display',
    districtLabel: 'Bites & Sips Pavilion',
  },
];

export const RESIDENCE_INSPECTOR_DISTRICT_ZONES: readonly ResidenceInspectorDistrictZoneMeta[] = [
  {
    zoneId: 'west_plaza',
    districtLabel: 'West Plaza',
    shortTag: 'West Plaza · Hana',
    employerCitizenId: 'npc_hana',
    employerNpcId: 'hana',
    employerName: 'Hana',
    employerRoleLabel: 'City Host & Estate Director · West Plaza',
    targetSummaryLabel: '4 building wall utility meters around West Plaza',
  },
  {
    zoneId: 'central_plaza',
    districtLabel: 'Central Plaza',
    shortTag: 'Central Plaza · Nadia',
    employerCitizenId: 'city_plaza_nadia',
    employerNpcId: 'nadia',
    employerName: 'Nadia',
    employerRoleLabel: 'Style Director · Central Plaza Boutique',
    targetSummaryLabel: '4 building wall utility meters around Central Plaza',
  },
  {
    zoneId: 'beach_club',
    districtLabel: 'Beach Club',
    shortTag: 'Beach Club · Raka',
    employerCitizenId: 'city_plaza_raka',
    employerNpcId: 'raka',
    employerName: 'Raka',
    employerRoleLabel: 'Beach Club & Promenade Security',
    targetSummaryLabel: '4 building wall utility meters around Beach Club & Harbor',
  },
  {
    zoneId: 'north_residence',
    districtLabel: 'North Residence',
    shortTag: 'North Plot Kiosks · Hana',
    employerCitizenId: 'npc_hana',
    employerNpcId: 'hana',
    employerName: 'Hana',
    employerRoleLabel: 'City Host & Estate Director · North Residence',
    targetSummaryLabel: '4 plot kavling kiosks along North Residence',
  },
  {
    zoneId: 'south_residence',
    districtLabel: 'South Residence',
    shortTag: 'South Plot Kiosks · Hana',
    employerCitizenId: 'npc_hana',
    employerNpcId: 'hana',
    employerName: 'Hana',
    employerRoleLabel: 'City Host & Estate Director · South Residence',
    targetSummaryLabel: '4 plot kavling kiosks along South Residence',
  },
];

export const RESIDENCE_INSPECTOR_SPOT_POOL: readonly ResidenceInspectorSpot[] = [
  // 1. West Plaza Permanent Buildings (Hana · mounted flush against arcade, cafe & model estate walls)
  {
    id: 'wp_real_estate_meter',
    x: -102.85,
    z: -1.15,
    rotY: Math.PI / 2,
    wallOffsetM: 0.82,
    label: 'Real Estate Studio Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'west_plaza',
    districtLabel: 'West Plaza',
  },
  {
    id: 'wp_scooter_hub_meter',
    x: -102.85,
    z: -7.9,
    rotY: Math.PI / 2,
    wallOffsetM: 0.82,
    label: 'Scooter Hub Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'west_plaza',
    districtLabel: 'West Plaza',
  },
  {
    id: 'wp_glasshouse_meter',
    x: -98.5,
    z: 12.95,
    rotY: Math.PI,
    wallOffsetM: 0.87,
    label: 'Glasshouse Cafe Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'west_plaza',
    districtLabel: 'West Plaza',
  },
  {
    id: 'wp_civic_hall_meter',
    x: -87.95,
    z: -22.6,
    rotY: 0,
    wallOffsetM: 0.85,
    label: 'Model Estate Facade Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'west_plaza',
    districtLabel: 'West Plaza',
  },

  // 2. Central Plaza Permanent Buildings (Nadia · mounted flush against Central Boutique, Glow Salon & Bites & Sips walls)
  {
    id: 'cp_boutique_north_meter',
    x: 8.4,
    z: -7.25,
    rotY: Math.PI,
    wallOffsetM: 0.86,
    label: 'Central Boutique North Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'central_plaza',
    districtLabel: 'Central Plaza',
  },
  {
    id: 'cp_boutique_south_meter',
    x: 6.6,
    z: 6.45,
    rotY: 0,
    wallOffsetM: 0.86,
    label: 'Central Boutique South Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'central_plaza',
    districtLabel: 'Central Plaza',
  },
  {
    id: 'cp_glow_salon_meter',
    x: 37.22,
    z: 13.8,
    rotY: Math.PI / 2,
    wallOffsetM: 0.86,
    label: 'Glow Studio Salon Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'central_plaza',
    districtLabel: 'Central Plaza',
  },
  {
    id: 'cp_bites_sips_meter',
    x: 45.94,
    z: -6.44,
    rotY: Math.PI,
    wallOffsetM: 0.86,
    label: 'Bites & Sips Pavilion Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'central_plaza',
    districtLabel: 'Central Plaza',
  },

  // 3. Beach Club & Harbor Permanent Buildings (Raka · mounted flush against DJ Pavilion, Beach Bar, Fish Market & Pergola walls)
  {
    id: 'bc_dj_lounge_meter',
    x: 100.6,
    z: -3.2,
    rotY: -Math.PI / 2,
    wallOffsetM: 0.87,
    label: 'Beach Club DJ Pavilion Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'beach_club',
    districtLabel: 'Beach Club',
  },
  {
    id: 'bc_bar_pavilion_meter',
    x: 94.25,
    z: 38.2,
    rotY: -Math.PI / 2,
    wallOffsetM: 0.85,
    label: 'Beach Club Bar Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'beach_club',
    districtLabel: 'Beach Club',
  },
  {
    id: 'bc_fish_market_meter',
    x: 78.18,
    z: 60.0,
    rotY: -Math.PI / 2,
    wallOffsetM: 0.86,
    label: 'Kai Fish Market Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'beach_club',
    districtLabel: 'Beach Club',
  },
  {
    id: 'bc_pergola_meter',
    x: 78.8,
    z: 88.5,
    rotY: -Math.PI / 2,
    wallOffsetM: 0.85,
    label: 'Coastal Pergola Wall Meter',
    actionVerb: 'Read',
    taskKind: 'read_utility_meter',
    districtZone: 'beach_club',
    districtLabel: 'Beach Club',
  },

  // 4. North Residence Plot Kavling Kiosks (Hana · mounted beside the 4 North Residence Plot Claim Kiosks)
  {
    id: 'nr_kiosk_n03',
    x: 8.95,
    z: -69.1,
    rotY: 0,
    wallOffsetM: 0.65,
    label: 'North Residence Plot N-03 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'north_residence',
    districtLabel: 'North Residence',
  },
  {
    id: 'nr_kiosk_n04',
    x: 51.05,
    z: -69.1,
    rotY: 0,
    wallOffsetM: 0.65,
    label: 'North Residence Plot N-04 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'north_residence',
    districtLabel: 'North Residence',
  },
  {
    id: 'nr_kiosk_n06',
    x: -8.95,
    z: -89.1,
    rotY: 0,
    wallOffsetM: 0.65,
    label: 'North Residence Plot N-06 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'north_residence',
    districtLabel: 'North Residence',
  },
  {
    id: 'nr_kiosk_n07',
    x: 8.95,
    z: -89.1,
    rotY: 0,
    wallOffsetM: 0.65,
    label: 'North Residence Plot N-07 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'north_residence',
    districtLabel: 'North Residence',
  },

  // 5. South Residence Plot Kavling Kiosks (Hana · mounted beside the 4 South Residence Plot Claim Kiosks)
  {
    id: 'sr_kiosk_s01',
    x: -51.05,
    z: 69.1,
    rotY: Math.PI,
    wallOffsetM: 0.65,
    label: 'South Residence Plot S-01 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'south_residence',
    districtLabel: 'South Residence',
  },
  {
    id: 'sr_kiosk_s02',
    x: -8.95,
    z: 69.1,
    rotY: Math.PI,
    wallOffsetM: 0.65,
    label: 'South Residence Plot S-02 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'south_residence',
    districtLabel: 'South Residence',
  },
  {
    id: 'sr_kiosk_s03',
    x: 8.95,
    z: 69.1,
    rotY: Math.PI,
    wallOffsetM: 0.65,
    label: 'South Residence Plot S-03 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'south_residence',
    districtLabel: 'South Residence',
  },
  {
    id: 'sr_kiosk_s04',
    x: 51.05,
    z: 69.1,
    rotY: Math.PI,
    wallOffsetM: 0.65,
    label: 'South Residence Plot S-04 Kiosk',
    actionVerb: 'Repair',
    taskKind: 'read_utility_meter',
    districtZone: 'south_residence',
    districtLabel: 'South Residence',
  },
];

export const EXPRESS_DELIVERY_ORDER_CATALOG: readonly ExpressDeliveryOrderSpec[] = [
  {
    orderId: 'order_mira_matcha_set',
    senderCitizenId: 'citizen_tari',
    senderNpcId: 'tari',
    senderName: 'Tari',
    recipientCitizenId: 'citizen_mira',
    recipientNpcId: 'mira',
    recipientName: 'Mira',
    itemLabel: 'Iced Matcha Latte & Berry Croissant',
    originLabel: 'Glasshouse Cafe',
    districtHint: 'Beach Club & Palm Promenade',
    senderPickupReply:
      "Oh, you're the one delivering Mira's order! I just packed up her Iced Matcha Latte and Berry Croissant so it stays nice and fresh. Here you go—thank you so much for taking it over to her!",
    thankYouReply:
      "Oh, my Matcha Latte and croissant are here! Thank you so much—this is perfect while I'm taking photos near the beach. I just sent your CerBucks straight to your wallet!",
  },
  {
    orderId: 'order_nadia_caramel_box',
    senderCitizenId: 'citizen_tari',
    senderNpcId: 'tari',
    senderName: 'Tari',
    recipientCitizenId: 'city_plaza_nadia',
    recipientNpcId: 'nadia',
    recipientName: 'Nadia',
    itemLabel: 'Artisan Caramel Macchiato & Macaron Box',
    originLabel: 'Glasshouse Cafe',
    districtHint: 'Central Plaza Boutique',
    senderPickupReply:
      "Hey! You're here to pick up Nadia's Caramel Macchiato and macaron box, right? Here's the package, all ready to go—thanks a ton for running it over to her boutique!",
    thankYouReply:
      'Thank you for bringing over my Caramel Macchiato! The coffee aroma is just what I needed while organizing the boutique catalog today. I just sent your CerBucks to your wallet!',
  },
  {
    orderId: 'order_tari_yuzu_supply',
    senderCitizenId: 'npc_kai',
    senderNpcId: 'kai',
    senderName: 'Kai',
    recipientCitizenId: 'citizen_tari',
    recipientNpcId: 'tari',
    recipientName: 'Tari',
    itemLabel: 'Honey Yuzu Tea & Fresh Pastry Supply',
    originLabel: "Kai's Beach Shop",
    districtHint: 'Glasshouse Cafe & Central Plaza',
    senderPickupReply:
      "Oh, you're the one delivering Tari's order! I've got her Honey Yuzu Tea and pastry supply packed up right here. Here you go—thanks a bunch for running this over to her!",
    thankYouReply:
      "Thank you so much for bringing the Honey Yuzu supply from Kai's shop! You really saved our cafe shift today—I just sent your CerBucks straight to your wallet!",
  },
  {
    orderId: 'order_bima_espresso_tart',
    senderCitizenId: 'citizen_tari',
    senderNpcId: 'tari',
    senderName: 'Tari',
    recipientCitizenId: 'citizen_bima',
    recipientNpcId: 'bima',
    recipientName: 'Bima',
    itemLabel: 'Double Espresso & Roasted Almond Tart',
    originLabel: 'Glasshouse Cafe',
    districtHint: 'Central Plaza & Scooter Hub',
    senderPickupReply:
      "Oh nice, you're picking up Bima's Double Espresso and almond tart! It's still piping hot—here you go, and thank you for bringing it over to him!",
    thankYouReply:
      'Awesome, the Double Espresso is still warm! Thanks a ton—this will keep me going while checking the plaza scooters. I just sent your CerBucks to your wallet!',
  },
  {
    orderId: 'order_kenji_snapper_bento',
    senderCitizenId: 'npc_kai',
    senderNpcId: 'kai',
    senderName: 'Kai',
    recipientCitizenId: 'citizen_kenji',
    recipientNpcId: 'kenji',
    recipientName: 'Kenji',
    itemLabel: 'Grilled Snapper Bento & Cold Ocha',
    originLabel: "Kai's Beach Shop",
    districtHint: 'NW Oasis & Fishing Lake',
    senderPickupReply:
      "Ah, you're the one delivering Kenji's Grilled Snapper Bento! Just finished packing it fresh off the grill. Here it is—appreciate you taking it out to the lake for him!",
    thankYouReply:
      'Oh nice, the grilled snapper bento from Kai! Thank you for bringing it all the way out here—I just sent your CerBucks over to you!',
  },
  {
    orderId: 'order_raka_coldbrew_waffle',
    senderCitizenId: 'citizen_tari',
    senderNpcId: 'tari',
    senderName: 'Tari',
    recipientCitizenId: 'city_plaza_raka',
    recipientNpcId: 'raka',
    recipientName: 'Raka',
    itemLabel: 'Cold Brew Citrus & Waffle Sandwich',
    originLabel: 'Glasshouse Cafe',
    districtHint: 'Central Plaza & Promenade',
    senderPickupReply:
      "Ah, you're here for Raka's Cold Brew and waffle sandwich! Everything's sealed up in this carrier—here you go, thanks so much for taking it to him!",
    thankYouReply:
      "Sweet, my Cold Brew and waffle arrived right on time! Thanks so much—you're the quickest courier in Cerria. I just sent your CerBucks to your wallet!",
  },
];

function pickDistinctFromPool<T>(pool: readonly T[], seed: number, count: number): T[] {
  const copy = [...pool];
  const targetCount = Math.max(1, Math.min(count, copy.length));
  const selected: T[] = [];
  let cursor = Math.abs(Math.floor(seed)) % copy.length;
  while (selected.length < targetCount && copy.length > 0) {
    const idx = cursor % copy.length;
    selected.push(copy[idx]);
    copy.splice(idx, 1);
    cursor += 2;
  }
  return selected;
}

export function pickEcoCleanupShiftSpots(
  seed = 0,
  count = ECO_CLEANUP_TOTAL_TRASH_COUNT,
): EcoCleanupTrashSpot[] {
  return pickDistinctFromPool(ECO_CLEANUP_SPAWN_POOL, seed, count);
}

export function startEcoCleanupJob(nowMs: number, seed = nowMs): EcoCleanupJobState {
  const spots = pickEcoCleanupShiftSpots(seed, ECO_CLEANUP_TOTAL_TRASH_COUNT);
  return {
    kind: 'eco_cleanup',
    shiftId: `eco_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    spots,
    collectedSpotIds: [],
    stage: 'collecting',
  };
}

export function collectEcoCleanupTrashSpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justCollected: boolean;
  allCollected: boolean;
  collectedCount: number;
  totalCount: number;
} {
  if (state.kind !== 'eco_cleanup') {
    return {
      nextState: state,
      justCollected: false,
      allCollected: false,
      collectedCount: 0,
      totalCount: ECO_CLEANUP_TOTAL_TRASH_COUNT,
    };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.collectedSpotIds.includes(spotId)) {
    const allDone = state.collectedSpotIds.length >= state.spots.length;
    return {
      nextState: state,
      justCollected: false,
      allCollected: allDone,
      collectedCount: state.collectedSpotIds.length,
      totalCount: state.spots.length,
    };
  }
  const nextCollected = [...state.collectedSpotIds, spotId];
  const allCollected = nextCollected.length >= state.spots.length;
  const nextState: EcoCleanupJobState = {
    ...state,
    collectedSpotIds: nextCollected,
    stage: allCollected ? 'ready_to_recycle' : 'collecting',
  };
  return {
    nextState,
    justCollected: true,
    allCollected,
    collectedCount: nextCollected.length,
    totalCount: state.spots.length,
  };
}

export function evaluateEcoCleanupCompletion(state: ActiveCitizenJobState): {
  canComplete: boolean;
  cerbuckReward: number;
  xpReward: number;
  collectedCount: number;
} {
  if (state.kind !== 'eco_cleanup' || state.collectedSpotIds.length === 0) {
    return {
      canComplete: false,
      cerbuckReward: 0,
      xpReward: 0,
      collectedCount: 0,
    };
  }
  const total = Math.max(1, state.spots.length);
  const count = state.collectedSpotIds.length;
  const isFullBatch = count >= total;
  const ratio = Math.min(1, count / total);
  const cerbuckReward = isFullBatch
    ? ECO_CLEANUP_REWARD_CERBUCK
    : Math.max(20, Math.round(ECO_CLEANUP_REWARD_CERBUCK * ratio));
  const xpReward = isFullBatch
    ? ECO_CLEANUP_REWARD_XP
    : Math.max(15, Math.round(ECO_CLEANUP_REWARD_XP * ratio));
  return {
    canComplete: true,
    cerbuckReward,
    xpReward,
    collectedCount: count,
  };
}

export function findNearestRecycleBinSpot(x: number, z: number): {
  bin: CityRecycleBinSpot;
  distanceM: number;
} {
  let bestBin = CITY_RECYCLE_BIN_SPOTS[0];
  let bestDist = Infinity;
  for (let i = 0; i < CITY_RECYCLE_BIN_SPOTS.length; i++) {
    const bin = CITY_RECYCLE_BIN_SPOTS[i];
    const d = Math.hypot(x - bin.x, z - bin.z);
    if (d < bestDist) {
      bestDist = d;
      bestBin = bin;
    }
  }
  return { bin: bestBin, distanceM: bestDist };
}

export function startExpressDeliveryJob(
  nowMs: number,
  seedOrRecipient?: number | CitizenId,
): ExpressDeliveryJobState {
  let spec: ExpressDeliveryOrderSpec | undefined;
  if (typeof seedOrRecipient === 'string') {
    spec = EXPRESS_DELIVERY_ORDER_CATALOG.find((o) => o.recipientCitizenId === seedOrRecipient);
  }
  if (!spec) {
    const numericSeed =
      typeof seedOrRecipient === 'number' && Number.isFinite(seedOrRecipient)
        ? Math.abs(Math.floor(seedOrRecipient))
        : Math.abs(Math.floor(nowMs / 1000));
    spec = EXPRESS_DELIVERY_ORDER_CATALOG[numericSeed % EXPRESS_DELIVERY_ORDER_CATALOG.length];
  }
  return {
    kind: 'express_delivery',
    orderId: spec.orderId,
    stage: 'pickup_from_sender',
    senderCitizenId: spec.senderCitizenId,
    senderNpcId: spec.senderNpcId,
    senderName: spec.senderName,
    recipientCitizenId: spec.recipientCitizenId,
    recipientNpcId: spec.recipientNpcId,
    recipientName: spec.recipientName,
    itemLabel: spec.itemLabel,
    originLabel: spec.originLabel,
    districtHint: spec.districtHint,
    startedAtMs: nowMs,
    bonusDeadlineMs: nowMs + EXPRESS_DELIVERY_BONUS_WINDOW_SEC * 1000,
    senderPickupReply: spec.senderPickupReply,
    thankYouReply: spec.thankYouReply,
  };
}

export function doesCitizenMatchActiveDeliverySender(
  state: ActiveCitizenJobState,
  entityIdOrCitizenId: string | number | null | undefined,
): boolean {
  if (
    state.kind !== 'express_delivery' ||
    state.stage !== 'pickup_from_sender' ||
    entityIdOrCitizenId === null ||
    entityIdOrCitizenId === undefined
  ) {
    return false;
  }
  const raw = String(entityIdOrCitizenId).trim();
  if (!raw) return false;
  if (raw === state.senderCitizenId) return true;
  if (state.senderNpcId === 'kai' && (raw === 'npc_kai' || raw === 'npc_beach' || raw === 'beach_house')) {
    return true;
  }
  const resolvedNpc = resolveNpcId(raw);
  return resolvedNpc !== null && resolvedNpc === state.senderNpcId;
}

export function pickupExpressDeliveryOrderFromSender(
  state: ActiveCitizenJobState,
  nowMs: number,
): {
  pickedUp: boolean;
  nextState: ActiveCitizenJobState;
  senderCitizenId: CitizenId | null;
  senderNpcId: NpcId | null;
  senderName: string;
  recipientName: string;
  itemLabel: string;
  originLabel: string;
  senderPickupReply: string;
} {
  if (state.kind !== 'express_delivery' || state.stage !== 'pickup_from_sender') {
    return {
      pickedUp: false,
      nextState: state,
      senderCitizenId: null,
      senderNpcId: null,
      senderName: '',
      recipientName: '',
      itemLabel: '',
      originLabel: '',
      senderPickupReply: '',
    };
  }
  const nextState: ExpressDeliveryJobState = {
    ...state,
    stage: 'deliver_to_recipient',
    bonusDeadlineMs: nowMs + EXPRESS_DELIVERY_BONUS_WINDOW_SEC * 1000,
  };
  return {
    pickedUp: true,
    nextState,
    senderCitizenId: state.senderCitizenId,
    senderNpcId: state.senderNpcId,
    senderName: state.senderName,
    recipientName: state.recipientName,
    itemLabel: state.itemLabel,
    originLabel: state.originLabel,
    senderPickupReply: state.senderPickupReply,
  };
}

export function doesCitizenMatchActiveDelivery(
  state: ActiveCitizenJobState,
  entityIdOrCitizenId: string | number | null | undefined,
): boolean {
  if (
    state.kind !== 'express_delivery' ||
    state.stage !== 'deliver_to_recipient' ||
    entityIdOrCitizenId === null ||
    entityIdOrCitizenId === undefined
  ) {
    return false;
  }
  const raw = String(entityIdOrCitizenId).trim();
  if (!raw) return false;
  if (raw === state.recipientCitizenId) return true;
  const resolvedNpc = resolveNpcId(raw);
  return resolvedNpc !== null && resolvedNpc === state.recipientNpcId;
}

export function evaluateExpressDeliveryCompletion(
  state: ActiveCitizenJobState,
  nowMs: number,
): {
  canComplete: boolean;
  baseCerbuck: number;
  bonusTipCerbuck: number;
  totalCerbuck: number;
  xpReward: number;
  closenessBonus: number;
  isWithinBonusWindow: boolean;
  recipientCitizenId: CitizenId | null;
  recipientNpcId: NpcId | null;
  recipientName: string;
  itemLabel: string;
  originLabel: string;
  thankYouReply: string;
} {
  if (state.kind !== 'express_delivery' || state.stage !== 'deliver_to_recipient') {
    return {
      canComplete: false,
      baseCerbuck: 0,
      bonusTipCerbuck: 0,
      totalCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
      isWithinBonusWindow: false,
      recipientCitizenId: null,
      recipientNpcId: null,
      recipientName: '',
      itemLabel: '',
      originLabel: '',
      thankYouReply: '',
    };
  }
  const isWithinBonusWindow = nowMs <= state.bonusDeadlineMs;
  const bonusTipCerbuck = isWithinBonusWindow ? EXPRESS_DELIVERY_BONUS_TIP_CERBUCK : 0;
  const totalCerbuck = EXPRESS_DELIVERY_BASE_CERBUCK + bonusTipCerbuck;
  return {
    canComplete: true,
    baseCerbuck: EXPRESS_DELIVERY_BASE_CERBUCK,
    bonusTipCerbuck,
    totalCerbuck,
    xpReward: EXPRESS_DELIVERY_REWARD_XP,
    closenessBonus: EXPRESS_DELIVERY_CLOSENESS_BONUS,
    isWithinBonusWindow,
    recipientCitizenId: state.recipientCitizenId,
    recipientNpcId: state.recipientNpcId,
    recipientName: state.recipientName,
    itemLabel: state.itemLabel,
    originLabel: state.originLabel,
    thankYouReply: state.thankYouReply,
  };
}

// ============================================================================
// 1. HARBOR SEAFOOD SUPPLY (KAI · CULINARY)
// ============================================================================
export function startHarborSeafoodSupplyJob(
  nowMs: number,
  seed = nowMs,
): HarborSeafoodSupplyJobState {
  const spots = HARBOR_SEAFOOD_SPOT_POOL.slice(0, HARBOR_SEAFOOD_TOTAL_COUNT);
  const dropoffTarget =
    HARBOR_SEAFOOD_DROPOFF_TARGETS[
      Math.abs(Math.floor(seed)) % HARBOR_SEAFOOD_DROPOFF_TARGETS.length
    ];
  return {
    kind: 'harbor_seafood_supply',
    shiftId: `harbor_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    spots,
    collectedSpotIds: [],
    freshCatchCount: 0,
    dropoffTarget,
    stage: 'gathering',
  };
}

export function collectHarborSupplySpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justCollected: boolean;
  allCollected: boolean;
} {
  if (state.kind !== 'harbor_seafood_supply' || state.stage !== 'gathering') {
    return { nextState: state, justCollected: false, allCollected: false };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.collectedSpotIds.includes(spotId)) {
    return {
      nextState: state,
      justCollected: false,
      allCollected: state.collectedSpotIds.length >= state.spots.length,
    };
  }
  const nextCollected = [...state.collectedSpotIds, spotId];
  const allCollected = nextCollected.length >= state.spots.length;
  return {
    nextState: {
      ...state,
      collectedSpotIds: nextCollected,
      stage: allCollected ? 'delivering' : 'gathering',
    },
    justCollected: true,
    allCollected,
  };
}

/**
 * Flexible fishing integration: landing a fresh fish while Harbor Seafood Supply is active
 * fulfills the next open supply slot AND increments freshCatchCount (+20 CB Fresh Catch Bonus).
 */
export function recordHarborFreshFishCatch(state: ActiveCitizenJobState): {
  nextState: ActiveCitizenJobState;
  counted: boolean;
  allCollected: boolean;
} {
  if (state.kind !== 'harbor_seafood_supply' || state.stage !== 'gathering') {
    return { nextState: state, counted: false, allCollected: false };
  }
  const nextRemaining = state.spots.find((s) => !state.collectedSpotIds.includes(s.id));
  if (!nextRemaining) {
    return { nextState: state, counted: false, allCollected: true };
  }
  const nextCollected = [...state.collectedSpotIds, nextRemaining.id];
  const allCollected = nextCollected.length >= state.spots.length;
  return {
    nextState: {
      ...state,
      collectedSpotIds: nextCollected,
      freshCatchCount: state.freshCatchCount + 1,
      stage: allCollected ? 'delivering' : 'gathering',
    },
    counted: true,
    allCollected,
  };
}

export function evaluateHarborSeafoodCompletion(state: ActiveCitizenJobState): {
  canComplete: boolean;
  baseCerbuck: number;
  freshCatchBonusCerbuck: number;
  totalCerbuck: number;
  xpReward: number;
  closenessBonus: number;
  freshCatchCount: number;
  dropoffLabel: string;
} {
  if (state.kind !== 'harbor_seafood_supply' || state.stage !== 'delivering') {
    return {
      canComplete: false,
      baseCerbuck: 0,
      freshCatchBonusCerbuck: 0,
      totalCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
      freshCatchCount: 0,
      dropoffLabel: '',
    };
  }
  const freshCatchBonusCerbuck =
    state.freshCatchCount * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK;
  return {
    canComplete: true,
    baseCerbuck: HARBOR_SEAFOOD_BASE_CERBUCK,
    freshCatchBonusCerbuck,
    totalCerbuck: HARBOR_SEAFOOD_BASE_CERBUCK + freshCatchBonusCerbuck,
    xpReward: HARBOR_SEAFOOD_REWARD_XP,
    closenessBonus: HARBOR_SEAFOOD_CLOSENESS_BONUS,
    freshCatchCount: state.freshCatchCount,
    dropoffLabel: state.dropoffTarget.label,
  };
}

// ============================================================================
// 2. CITY PHOTOJOURNALIST / LANDMARK SNAP (MIRA · CREATIVE)
// ============================================================================
const PHOTO_TIME_WINDOWS: readonly PhotoTimeWindowKey[] = ['day', 'sunset', 'night'];

export function formatPhotoTimeWindowLabel(win: PhotoTimeWindowKey): string {
  if (win === 'sunset') return 'Sunset';
  if (win === 'night') return 'Night';
  return 'Daytime';
}

export function doesLightingMatchPhotoWindow(
  lightingPreset: string | undefined,
  requested: PhotoTimeWindowKey,
): boolean {
  const norm = (lightingPreset || 'day').toLowerCase();
  if (requested === 'day') return norm === 'day';
  if (requested === 'sunset') return norm === 'dusk' || norm === 'dawn' || norm === 'sunset';
  return norm === 'night';
}

export function startCityPhotojournalistJob(
  nowMs: number,
  seed = nowMs,
): CityPhotojournalistJobState {
  const landmarks = pickDistinctFromPool(
    PHOTOJOURNALIST_LANDMARK_POOL,
    seed,
    PHOTOJOURNALIST_TOTAL_COUNT,
  );
  const requestedTimeWindow =
    PHOTO_TIME_WINDOWS[Math.abs(Math.floor(seed / 3)) % PHOTO_TIME_WINDOWS.length];
  return {
    kind: 'city_photojournalist',
    shiftId: `photo_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    landmarks,
    capturedLandmarkIds: [],
    requestedTimeWindow,
    timeBonusLandmarkIds: [],
  };
}

export function findNearestUncapturedPhotoLandmark(
  state: ActiveCitizenJobState,
  playerX: number,
  playerZ: number,
): { landmark: PhotoLandmarkSpot; distanceM: number; inRange: boolean } | null {
  if (state.kind !== 'city_photojournalist') return null;
  const remaining = state.landmarks.filter((l) => !state.capturedLandmarkIds.includes(l.id));
  if (remaining.length === 0) return null;
  let best = remaining[0];
  let bestDist = Infinity;
  for (const spot of remaining) {
    const d = Math.hypot(playerX - spot.x, playerZ - spot.z);
    if (d < bestDist) {
      bestDist = d;
      best = spot;
    }
  }
  return {
    landmark: best,
    distanceM: bestDist,
    inRange: bestDist <= PHOTOJOURNALIST_CAPTURE_RADIUS_M,
  };
}

export function recordPhotojournalistSnap(
  state: ActiveCitizenJobState,
  playerX: number,
  playerZ: number,
  currentLightingPreset: string,
): {
  nextState: ActiveCitizenJobState;
  capturedLandmark: PhotoLandmarkSpot | null;
  earnedTimeBonus: boolean;
  allCaptured: boolean;
  totalCerbuck: number;
  timeBonusCerbuck: number;
  xpReward: number;
  closenessBonus: number;
} {
  if (state.kind !== 'city_photojournalist') {
    return {
      nextState: state,
      capturedLandmark: null,
      earnedTimeBonus: false,
      allCaptured: false,
      totalCerbuck: 0,
      timeBonusCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const nearest = findNearestUncapturedPhotoLandmark(state, playerX, playerZ);
  if (!nearest || !nearest.inRange) {
    return {
      nextState: state,
      capturedLandmark: null,
      earnedTimeBonus: false,
      allCaptured: false,
      totalCerbuck: 0,
      timeBonusCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const earnedTimeBonus = doesLightingMatchPhotoWindow(
    currentLightingPreset,
    state.requestedTimeWindow,
  );
  const nextCaptured = [...state.capturedLandmarkIds, nearest.landmark.id];
  const nextBonusIds = earnedTimeBonus
    ? [...state.timeBonusLandmarkIds, nearest.landmark.id]
    : [...state.timeBonusLandmarkIds];
  const allCaptured = nextCaptured.length >= state.landmarks.length;
  const timeBonusCerbuck = nextBonusIds.length * PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK;
  const totalCerbuck = PHOTOJOURNALIST_BASE_CERBUCK + timeBonusCerbuck;
  return {
    nextState: {
      ...state,
      capturedLandmarkIds: nextCaptured,
      timeBonusLandmarkIds: nextBonusIds,
    },
    capturedLandmark: nearest.landmark,
    earnedTimeBonus,
    allCaptured,
    totalCerbuck,
    timeBonusCerbuck,
    xpReward: PHOTOJOURNALIST_REWARD_XP,
    closenessBonus: PHOTOJOURNALIST_CLOSENESS_BONUS,
  };
}

// ============================================================================
// 3. PARK BOTANIST / GARDEN CARE (BIMA · CITY CARE)
// ============================================================================
export function startParkBotanistJob(nowMs: number, seed = nowMs): ParkBotanistJobState {
  const spots = pickDistinctFromPool(PARK_BOTANIST_SPOT_POOL, seed, PARK_BOTANIST_TOTAL_COUNT);
  return {
    kind: 'park_botanist',
    shiftId: `botanist_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    spots,
    completedSpotIds: [],
  };
}

export function completeParkBotanistSpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justCompleted: boolean;
  allCompleted: boolean;
  cerbuckReward: number;
  xpReward: number;
  closenessBonus: number;
} {
  if (state.kind !== 'park_botanist') {
    return {
      nextState: state,
      justCompleted: false,
      allCompleted: false,
      cerbuckReward: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.completedSpotIds.includes(spotId)) {
    return {
      nextState: state,
      justCompleted: false,
      allCompleted: state.completedSpotIds.length >= state.spots.length,
      cerbuckReward: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const nextCompleted = [...state.completedSpotIds, spotId];
  const allCompleted = nextCompleted.length >= state.spots.length;
  return {
    nextState: { ...state, completedSpotIds: nextCompleted },
    justCompleted: true,
    allCompleted,
    cerbuckReward: allCompleted ? PARK_BOTANIST_REWARD_CERBUCK : 0,
    xpReward: allCompleted ? PARK_BOTANIST_REWARD_XP : 0,
    closenessBonus: allCompleted ? PARK_BOTANIST_CLOSENESS_BONUS : 0,
  };
}

// ============================================================================
// 4. SCOOTER FLEET REDISTRIBUTION (RAKA · COURIER)
// ============================================================================
export function startScooterRedistributionJob(
  nowMs: number,
  seed = nowMs,
): ScooterRedistributionJobState {
  const spots = pickDistinctFromPool(
    STRAY_SCOOTER_SPOT_POOL,
    seed,
    SCOOTER_REDISTRIBUTION_TOTAL_COUNT,
  );
  return {
    kind: 'scooter_redistribution',
    shiftId: `scooter_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    bonusDeadlineMs: nowMs + SCOOTER_REDISTRIBUTION_BONUS_WINDOW_SEC * 1000,
    spots,
    retrievedSpotIds: [],
    stage: 'retrieving',
  };
}

export function retrieveStrayScooterSpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justRetrieved: boolean;
  allRetrieved: boolean;
} {
  if (state.kind !== 'scooter_redistribution' || state.stage !== 'retrieving') {
    return { nextState: state, justRetrieved: false, allRetrieved: false };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.retrievedSpotIds.includes(spotId)) {
    return {
      nextState: state,
      justRetrieved: false,
      allRetrieved: state.retrievedSpotIds.length >= state.spots.length,
    };
  }
  const nextRetrieved = [...state.retrievedSpotIds, spotId];
  const allRetrieved = nextRetrieved.length >= state.spots.length;
  return {
    nextState: {
      ...state,
      retrievedSpotIds: nextRetrieved,
      stage: allRetrieved ? 'returning_to_hub' : 'retrieving',
    },
    justRetrieved: true,
    allRetrieved,
  };
}

export function evaluateScooterRedistributionCompletion(
  state: ActiveCitizenJobState,
  nowMs: number,
): {
  canComplete: boolean;
  baseCerbuck: number;
  swiftBonusCerbuck: number;
  totalCerbuck: number;
  xpReward: number;
  closenessBonus: number;
  isWithinBonusWindow: boolean;
} {
  if (state.kind !== 'scooter_redistribution' || state.stage !== 'returning_to_hub') {
    return {
      canComplete: false,
      baseCerbuck: 0,
      swiftBonusCerbuck: 0,
      totalCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
      isWithinBonusWindow: false,
    };
  }
  const isWithinBonusWindow = nowMs <= state.bonusDeadlineMs;
  const swiftBonusCerbuck = isWithinBonusWindow ? SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK : 0;
  return {
    canComplete: true,
    baseCerbuck: SCOOTER_REDISTRIBUTION_BASE_CERBUCK,
    swiftBonusCerbuck,
    totalCerbuck: SCOOTER_REDISTRIBUTION_BASE_CERBUCK + swiftBonusCerbuck,
    xpReward: SCOOTER_REDISTRIBUTION_REWARD_XP,
    closenessBonus: SCOOTER_REDISTRIBUTION_CLOSENESS_BONUS,
    isWithinBonusWindow,
  };
}

// ============================================================================
// 5. BOUTIQUE & CAFE INVENTORY RUNNER (NADIA · COURIER)
// ============================================================================
export function startBoutiqueInventoryRunnerJob(
  nowMs: number,
  seed = nowMs,
): BoutiqueInventoryRunnerJobState {
  const stockPool = BOUTIQUE_INVENTORY_SPOT_POOL.filter((s) => s.taskKind === 'collect_stock');
  const displayPool = BOUTIQUE_INVENTORY_SPOT_POOL.filter((s) => s.taskKind === 'inspect_display');
  const pickedStock = pickDistinctFromPool(stockPool, seed, 2);
  const pickedDisplays = pickDistinctFromPool(displayPool, seed + 1, 2);
  return {
    kind: 'boutique_inventory_runner',
    shiftId: `boutique_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    bonusDeadlineMs: nowMs + BOUTIQUE_INVENTORY_BONUS_WINDOW_SEC * 1000,
    spots: [...pickedStock, ...pickedDisplays],
    completedSpotIds: [],
    stage: 'collecting_and_auditing',
  };
}

export function completeBoutiqueInventorySpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justCompleted: boolean;
  allCompleted: boolean;
} {
  if (state.kind !== 'boutique_inventory_runner' || state.stage !== 'collecting_and_auditing') {
    return { nextState: state, justCompleted: false, allCompleted: false };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.completedSpotIds.includes(spotId)) {
    return {
      nextState: state,
      justCompleted: false,
      allCompleted: state.completedSpotIds.length >= state.spots.length,
    };
  }
  const nextCompleted = [...state.completedSpotIds, spotId];
  const allCompleted = nextCompleted.length >= state.spots.length;
  return {
    nextState: {
      ...state,
      completedSpotIds: nextCompleted,
      stage: allCompleted ? 'report_to_boutique' : 'collecting_and_auditing',
    },
    justCompleted: true,
    allCompleted,
  };
}

export function evaluateBoutiqueInventoryCompletion(
  state: ActiveCitizenJobState,
  nowMs: number,
): {
  canComplete: boolean;
  baseCerbuck: number;
  auditBonusCerbuck: number;
  totalCerbuck: number;
  xpReward: number;
  closenessBonus: number;
  isWithinBonusWindow: boolean;
} {
  if (state.kind !== 'boutique_inventory_runner' || state.stage !== 'report_to_boutique') {
    return {
      canComplete: false,
      baseCerbuck: 0,
      auditBonusCerbuck: 0,
      totalCerbuck: 0,
      xpReward: 0,
      closenessBonus: 0,
      isWithinBonusWindow: false,
    };
  }
  const isWithinBonusWindow = nowMs <= state.bonusDeadlineMs;
  const auditBonusCerbuck = isWithinBonusWindow ? BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK : 0;
  return {
    canComplete: true,
    baseCerbuck: BOUTIQUE_INVENTORY_BASE_CERBUCK,
    auditBonusCerbuck,
    totalCerbuck: BOUTIQUE_INVENTORY_BASE_CERBUCK + auditBonusCerbuck,
    xpReward: BOUTIQUE_INVENTORY_REWARD_XP,
    closenessBonus: BOUTIQUE_INVENTORY_CLOSENESS_BONUS,
    isWithinBonusWindow,
  };
}

// ============================================================================
// 6. CITY BUILDING & PLOT KIOSK INSPECTOR (SINGLE-DISTRICT · HANA / NADIA / RAKA)
// ============================================================================
export function startResidenceInspectorJob(
  nowMs: number,
  seedOrZone: number | ResidenceInspectorDistrictZone = nowMs,
): ResidenceInspectorJobState {
  const zoneMeta =
    typeof seedOrZone === 'string'
      ? (RESIDENCE_INSPECTOR_DISTRICT_ZONES.find((z) => z.zoneId === seedOrZone) ??
        RESIDENCE_INSPECTOR_DISTRICT_ZONES[0])
      : RESIDENCE_INSPECTOR_DISTRICT_ZONES[
          Math.abs(Math.floor(seedOrZone)) % RESIDENCE_INSPECTOR_DISTRICT_ZONES.length
        ];
  const zoneSpots = RESIDENCE_INSPECTOR_SPOT_POOL.filter(
    (s) => s.districtZone === zoneMeta.zoneId,
  );
  return {
    kind: 'residence_inspector',
    shiftId: `residence_${zoneMeta.zoneId}_${Math.floor(nowMs)}`,
    startedAtMs: nowMs,
    districtZone: zoneMeta.zoneId,
    districtLabel: zoneMeta.districtLabel,
    employerCitizenId: zoneMeta.employerCitizenId,
    employerNpcId: zoneMeta.employerNpcId,
    employerName: zoneMeta.employerName,
    employerRoleLabel: zoneMeta.employerRoleLabel,
    spots: zoneSpots.slice(0, RESIDENCE_INSPECTOR_TOTAL_COUNT),
    inspectedSpotIds: [],
  };
}

export function completeResidenceInspectorSpot(
  state: ActiveCitizenJobState,
  spotId: string,
): {
  nextState: ActiveCitizenJobState;
  justCompleted: boolean;
  allCompleted: boolean;
  cerbuckReward: number;
  xpReward: number;
  closenessBonus: number;
} {
  if (state.kind !== 'residence_inspector') {
    return {
      nextState: state,
      justCompleted: false,
      allCompleted: false,
      cerbuckReward: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const exists = state.spots.some((s) => s.id === spotId);
  if (!exists || state.inspectedSpotIds.includes(spotId)) {
    return {
      nextState: state,
      justCompleted: false,
      allCompleted: state.inspectedSpotIds.length >= state.spots.length,
      cerbuckReward: 0,
      xpReward: 0,
      closenessBonus: 0,
    };
  }
  const nextInspected = [...state.inspectedSpotIds, spotId];
  const allCompleted = nextInspected.length >= state.spots.length;
  return {
    nextState: { ...state, inspectedSpotIds: nextInspected },
    justCompleted: true,
    allCompleted,
    cerbuckReward: allCompleted ? RESIDENCE_INSPECTOR_REWARD_CERBUCK : 0,
    xpReward: allCompleted ? RESIDENCE_INSPECTOR_REWARD_XP : 0,
    closenessBonus: allCompleted ? RESIDENCE_INSPECTOR_CLOSENESS_BONUS : 0,
  };
}

// ============================================================================
// NPC SMARTPHONE CALL PROPOSALS (OFFER & COMPLETION FOR ALL 8 FIELD JOBS)
// ============================================================================
export interface CitizenJobIncomingCallProposal {
  mode: 'offer' | 'completion';
  kind: CitizenJobKind;
  jobShortLabel: string;
  callerCitizenId: CitizenId;
  callerNpcId: NpcId;
  callerName: string;
  callerRoleLabel: string;
  districtBadge: string;
  callMessage: string;
  playerAcceptReply: string;
  acceptedReplyMessage: string;
  pendingJobState: Exclude<ActiveCitizenJobState, { kind: 'none' }> | null;
}

export function buildCitizenJobIncomingCallProposal(
  kind: CitizenJobKind,
  nowMs: number,
  seedOrRecipient?: number | CitizenId | ResidenceInspectorDistrictZone,
): CitizenJobIncomingCallProposal {
  const numSeed = typeof seedOrRecipient === 'number' ? seedOrRecipient : nowMs;

  if (kind === 'eco_cleanup') {
    const jobState = startEcoCleanupJob(nowMs, numSeed);
    return {
      mode: 'offer',
      kind: 'eco_cleanup',
      jobShortLabel: 'Civic Patrol',
      callerCitizenId: 'city_plaza_raka',
      callerNpcId: 'raka',
      callerName: 'Raka',
      callerRoleLabel: 'Beach Club & Promenade Security',
      districtBadge: 'Incoming Call · Civic Patrol',
      callMessage:
        "Hey there! It's Raka on patrol duty. A bunch of loose litter got left across the park and walkway routes today—could you sweep them up and sort them cleanly at a green recycle bin so our paths stay safe? I've got 120 CerBucks set aside for you if you're up for it.",
      playerAcceptReply: "Sure, Raka! I'm on it—I'll clear the walkways and sort everything.",
      acceptedReplyMessage:
        "Awesome, thank you so much! Really appreciate the backup—I'll give you a quick call back as soon as you've sorted everything at a recycle bin.",
      pendingJobState: jobState,
    };
  }

  if (kind === 'harbor_seafood_supply') {
    const jobState = startHarborSeafoodSupplyJob(nowMs, numSeed);
    return {
      mode: 'offer',
      kind: 'harbor_seafood_supply',
      jobShortLabel: 'Harbor Supply',
      callerCitizenId: 'npc_kai',
      callerNpcId: 'kai',
      callerName: 'Kai',
      callerRoleLabel: 'Harbor Fisherman · Kai Fish Market',
      districtBadge: 'Incoming Call · Fish Market',
      callMessage: `Hey! It's Kai down by the harbor. ${jobState.dropoffTarget.label} needs 3 fresh seafood and coconut packs today. I've lined up the 3 packed cargo crates neatly right beside my Fish Market building—grab all 3 or reel in fresh fish yourself for a +20 CerBucks Fresh Catch Bonus per fish, then deliver them to the ${jobState.dropoffTarget.label} entrance! Base pay is ${HARBOR_SEAFOOD_BASE_CERBUCK} CerBucks.`,
      playerAcceptReply: `Got it, Kai! I'll pick up the 3 cargo packs beside your building and bring them to the ${jobState.dropoffTarget.label} entrance.`,
      acceptedReplyMessage:
        "Legend! Pick up the 3 side-by-side cargo packs right beside my Fish Market wall (or cast your rod off the shore), then head to the restaurant entrance door—I'll call you back with your CerBucks as soon as delivery is confirmed!",
      pendingJobState: jobState,
    };
  }

  if (kind === 'city_photojournalist') {
    const jobState = startCityPhotojournalistJob(nowMs, numSeed);
    const landmarkNames = jobState.landmarks.map((l) => l.label).join(', ');
    const timeLabel = formatPhotoTimeWindowLabel(jobState.requestedTimeWindow);
    return {
      mode: 'offer',
      kind: 'city_photojournalist',
      jobShortLabel: 'Landmark Snap',
      callerCitizenId: 'citizen_mira',
      callerNpcId: 'mira',
      callerName: 'Mira',
      callerRoleLabel: 'Visual Storyteller · Beach Club',
      districtBadge: 'Incoming Call · Beach Club',
      callMessage: `Hey! It's Mira—I'm putting together a Cerria City feature and need 3 crisp photos at ${landmarkNames}. Shoot anytime for ${PHOTOJOURNALIST_BASE_CERBUCK} CerBucks, or snap during ${timeLabel} lighting for a +${PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK} CerBucks Golden Shot Bonus per landmark!`,
      playerAcceptReply: `Count me in, Mira! I'll bring my camera and shoot all 3 landmarks.`,
      acceptedReplyMessage: `Amazing! Follow the blue path to each vantage ring and open your City Camera to snap the shot. I'll call right back as soon as all 3 frames are in!`,
      pendingJobState: jobState,
    };
  }

  if (kind === 'park_botanist') {
    const jobState = startParkBotanistJob(nowMs, numSeed);
    return {
      mode: 'offer',
      kind: 'park_botanist',
      jobShortLabel: 'Garden Care',
      callerCitizenId: 'citizen_kenji',
      callerNpcId: 'kenji',
      callerName: 'Kenji',
      callerRoleLabel: 'Park Steward · Central Park & Oasis',
      districtBadge: 'Incoming Call · Central Park',
      callMessage: `Hello! It's Kenji out by Central Park and Oasis Lake. Could you help me with a calm 4-stop botanical round around Central Park, Halte Sakura, and West Oasis? Just water the hydrangea planters, clear dry leaves, and tune our garden lanterns—${PARK_BOTANIST_REWARD_CERBUCK} CerBucks ready for you!`,
      playerAcceptReply: "Sounds peaceful, Kenji—I'll tend all 4 garden stations right away.",
      acceptedReplyMessage:
        "Thank you kindly! Look for the glowing green garden rings along the blue path, and I'll ring you with your CerBucks as soon as the round is complete.",
      pendingJobState: jobState,
    };
  }

  if (kind === 'scooter_redistribution') {
    const jobState = startScooterRedistributionJob(nowMs, numSeed);
    const maxPay =
      SCOOTER_REDISTRIBUTION_BASE_CERBUCK + SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK;
    return {
      mode: 'offer',
      kind: 'scooter_redistribution',
      jobShortLabel: 'Scooter Fleet',
      callerCitizenId: 'citizen_bima',
      callerNpcId: 'bima',
      callerName: 'Bima',
      callerRoleLabel: 'Scooter Mechanic · West Plaza Scooter Hub',
      districtBadge: 'Incoming Call · Scooter Hub',
      callMessage: `Hey, it's Bima from the West Plaza Scooter Hub. Three rental scooters were left way out by Harbor and the Residence avenues—could you tag all 3, bring them back to my workshop dock, and run a quick PSI & battery tune-up? Up to ${maxPay} CerBucks if you dock them swiftly!`,
      playerAcceptReply: "On it, Bima! I'll round up all 3 stray scooters and tune them at West Plaza.",
      acceptedReplyMessage:
        "Solid. Follow the blue beacon to each parked scooter, then bring the fleet to the West Plaza Scooter Hub. I'll ring you with your payout once they're tuned and docked!",
      pendingJobState: jobState,
    };
  }

  if (kind === 'boutique_inventory_runner') {
    const jobState = startBoutiqueInventoryRunnerJob(nowMs, numSeed);
    const maxPay = BOUTIQUE_INVENTORY_BASE_CERBUCK + BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK;
    return {
      mode: 'offer',
      kind: 'boutique_inventory_runner',
      jobShortLabel: 'Boutique Pack',
      callerCitizenId: 'city_plaza_nadia',
      callerNpcId: 'nadia',
      callerName: 'Nadia',
      callerRoleLabel: 'Style Director · Central Boutique',
      districtBadge: 'Incoming Call · Central Plaza',
      callMessage: `Hi! It's Nadia at Central Plaza Boutique. We're preparing gift packages and refreshing our storefront displays right here in front of the Central Plaza buildings—could you help pack 2 gift wrapping tables, style 2 front displays, and check in at my boutique counter? Up to ${maxPay} CerBucks with the quick merchandising bonus!`,
      playerAcceptReply:
        "Happy to help, Nadia! I'll help pack the gift tables, style the front displays, and check in with you.",
      acceptedReplyMessage:
        "Thank you darling! All the packaging tables and display stands are right here in front of our Central Plaza storefronts—swing by my boutique counter once all 4 stations are ready so I can wire your CerBucks!",
      pendingJobState: jobState,
    };
  }

  if (kind === 'residence_inspector') {
    const zoneOrSeed =
      typeof seedOrRecipient === 'string' &&
      RESIDENCE_INSPECTOR_DISTRICT_ZONES.some((z) => z.zoneId === seedOrRecipient)
        ? (seedOrRecipient as ResidenceInspectorDistrictZone)
        : numSeed;
    const jobState = startResidenceInspectorJob(nowMs, zoneOrSeed);
    const isKioskZone =
      jobState.districtZone === 'north_residence' || jobState.districtZone === 'south_residence';
    const callMessage = isKioskZone
      ? `Hello! It's ${jobState.employerName} from the Estate Office. Could you help me repair and calibrate the 4 plot kavling kiosks right along ${jobState.districtLabel}? Everything is in ${jobState.districtLabel}—I have ${RESIDENCE_INSPECTOR_REWARD_CERBUCK} CerBucks ready for you!`
      : `Hi! It's ${jobState.employerName} over at ${jobState.districtLabel}. Could you check and calibrate the 4 utility meters mounted on our permanent buildings right here around ${jobState.districtLabel}? I have ${RESIDENCE_INSPECTOR_REWARD_CERBUCK} CerBucks ready for you!`;
    return {
      mode: 'offer',
      kind: 'residence_inspector',
      jobShortLabel: 'City Inspect',
      callerCitizenId: jobState.employerCitizenId,
      callerNpcId: jobState.employerNpcId,
      callerName: jobState.employerName,
      callerRoleLabel: jobState.employerRoleLabel,
      districtBadge: `Incoming Call · ${jobState.districtLabel}`,
      callMessage,
      playerAcceptReply: isKioskZone
        ? `Of course, ${jobState.employerName}! I'll calibrate the 4 plot kiosks in ${jobState.districtLabel} right now.`
        : `On it, ${jobState.employerName}! I'll check the 4 building wall meters around ${jobState.districtLabel}.`,
      acceptedReplyMessage: isKioskZone
        ? `Thank you so much! All 4 plot kiosks are right along ${jobState.districtLabel}—I'll call you back with your CerBucks the moment all 4 terminals are calibrated!`
        : `Awesome! All 4 utility meters are mounted right on the building walls around ${jobState.districtLabel}—I'll call you back with your CerBucks as soon as all 4 are calibrated!`,
      pendingJobState: jobState,
    };
  }

  // express_delivery
  const jobState = startExpressDeliveryJob(
    nowMs,
    typeof seedOrRecipient === 'number' || typeof seedOrRecipient === 'string'
      ? (seedOrRecipient as number | CitizenId)
      : undefined,
  );
  const maxReward = EXPRESS_DELIVERY_BASE_CERBUCK + EXPRESS_DELIVERY_BONUS_TIP_CERBUCK;
  return {
    mode: 'offer',
    kind: 'express_delivery',
    jobShortLabel: 'Express Delivery',
    callerCitizenId: jobState.recipientCitizenId,
    callerNpcId: jobState.recipientNpcId,
    callerName: jobState.recipientName,
    callerRoleLabel: `Order from ${jobState.senderName} (${jobState.originLabel}) · ${jobState.districtHint}`,
    districtBadge: `Incoming Call · ${jobState.districtHint}`,
    callMessage: `Hey! It's ${jobState.recipientName} over by ${jobState.districtHint}. I just ordered ${jobState.itemLabel} from ${jobState.senderName} at ${jobState.originLabel}—could you swing by and pick it up from ${jobState.senderName}, then bring it over to me? I have ${maxReward} CerBucks ready for you!`,
    playerAcceptReply: `Sure, I'll pick it up from ${jobState.senderName} and bring it right over!`,
    acceptedReplyMessage: `Thank you so much! Just talk to ${jobState.senderName} at ${jobState.originLabel} to pick up the order first, then bring it over to me around ${jobState.districtHint}!`,
    pendingJobState: jobState,
  };
}

export function buildCitizenJobCompletionCallProposal(
  kind: CitizenJobKind,
  cerbuckReward: number,
  bonusSummaryText?: string,
  completedJobState?: ActiveCitizenJobState,
): CitizenJobIncomingCallProposal {
  const bonusClause = bonusSummaryText ? ` (${bonusSummaryText})` : '';

  if (kind === 'harbor_seafood_supply') {
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'Harbor Supply',
      callerCitizenId: 'npc_kai',
      callerNpcId: 'kai',
      callerName: 'Kai',
      callerRoleLabel: 'Harbor Fisherman · Kai Fish Market',
      districtBadge: 'Incoming Call · Fish Market',
      callMessage: `Just got word the fresh coastal supply arrived in great shape! Appreciate your hustle today—I just sent ${cerbuckReward} CerBucks${bonusClause} straight to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  if (kind === 'city_photojournalist') {
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'Landmark Snap',
      callerCitizenId: 'citizen_mira',
      callerNpcId: 'mira',
      callerName: 'Mira',
      callerRoleLabel: 'Visual Storyteller · Beach Club',
      districtBadge: 'Incoming Call · Beach Club',
      callMessage: `Oh wow, those 3 landmark shots look editorial-grade! Thank you so much for shooting the Cerria feature—I just transferred ${cerbuckReward} CerBucks${bonusClause} straight to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  if (kind === 'park_botanist') {
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'Garden Care',
      callerCitizenId: 'citizen_kenji',
      callerNpcId: 'kenji',
      callerName: 'Kenji',
      callerRoleLabel: 'Park Steward · Central Park & Oasis',
      districtBadge: 'Incoming Call · Central Park',
      callMessage: `The hydrangeas are thriving, the walkways are leaf-free, and every park lantern is glowing serenely! Thank you kindly—I just sent ${cerbuckReward} CerBucks${bonusClause} to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  if (kind === 'scooter_redistribution') {
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'Scooter Fleet',
      callerCitizenId: 'citizen_bima',
      callerNpcId: 'bima',
      callerName: 'Bima',
      callerRoleLabel: 'Scooter Mechanic · West Plaza Scooter Hub',
      districtBadge: 'Incoming Call · Scooter Hub',
      callMessage: `All 3 scooters are tuned, charged, and docked back at West Plaza! Clean pit-stop work—I just wired ${cerbuckReward} CerBucks${bonusClause} straight to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  if (kind === 'boutique_inventory_runner') {
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'Inventory Run',
      callerCitizenId: 'city_plaza_nadia',
      callerNpcId: 'nadia',
      callerName: 'Nadia',
      callerRoleLabel: 'Style Director · Central Boutique',
      districtBadge: 'Incoming Call · Boutique',
      callMessage: `Everything matches our boutique manifest and the storefront displays look immaculate! Thank you so much—I just sent ${cerbuckReward} CerBucks${bonusClause} to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  if (kind === 'residence_inspector') {
    const resState =
      completedJobState && completedJobState.kind === 'residence_inspector'
        ? completedJobState
        : null;
    const callerCitizenId = resState?.employerCitizenId ?? 'npc_hana';
    const callerNpcId = resState?.employerNpcId ?? 'hana';
    const callerName = resState?.employerName ?? 'Hana';
    const callerRoleLabel =
      resState?.employerRoleLabel ?? 'City Host & Estate Director · West Plaza';
    const districtLabel = resState?.districtLabel ?? 'West Plaza';
    const isKioskZone =
      resState?.districtZone === 'north_residence' || resState?.districtZone === 'south_residence';
    return {
      mode: 'completion',
      kind,
      jobShortLabel: 'City Inspect',
      callerCitizenId,
      callerNpcId,
      callerName,
      callerRoleLabel,
      districtBadge: `Incoming Call · ${districtLabel}`,
      callMessage: isKioskZone
        ? `All 4 plot kavling kiosks in ${districtLabel} are calibrated and back online! Thank you for taking care of ${districtLabel}—I just sent ${cerbuckReward} CerBucks${bonusClause} to your wallet!`
        : `All 4 building utility meters around ${districtLabel} are calibrated and running smoothly! Thank you for the quick inspection—I just sent ${cerbuckReward} CerBucks${bonusClause} to your wallet!`,
      playerAcceptReply: '',
      acceptedReplyMessage: '',
      pendingJobState: null,
    };
  }

  return buildBimaEcoCleanupCompletionCallProposal(cerbuckReward);
}

export function buildBimaEcoCleanupCompletionCallProposal(
  cerbuckReward = ECO_CLEANUP_REWARD_CERBUCK,
): CitizenJobIncomingCallProposal {
  return {
    mode: 'completion',
    kind: 'eco_cleanup',
    jobShortLabel: 'Civic Patrol',
    callerCitizenId: 'city_plaza_raka',
    callerNpcId: 'raka',
    callerName: 'Raka',
    callerRoleLabel: 'Beach Club & Promenade Security',
    districtBadge: 'Incoming Call · Civic Patrol',
    callMessage: `Hey, thank you so much! The park and walkways look spotless again thanks to you. Here's your ${cerbuckReward} CerBucks—I just sent it straight over to your wallet!`,
    playerAcceptReply: '',
    acceptedReplyMessage: '',
    pendingJobState: null,
  };
}

function findNearestSpotCoord<T extends { x: number; z: number }>(
  spots: readonly T[],
  playerX: number,
  playerZ: number,
): { x: number; z: number } | null {
  if (spots.length === 0) return null;
  let best = spots[0];
  let bestDist = Infinity;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const d = Math.hypot(playerX - s.x, playerZ - s.z);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return { x: best.x, z: best.z };
}

export function resolveCitizenJobWaypointTarget(
  state: ActiveCitizenJobState,
  playerX: number,
  playerZ: number,
  resolveNpcPosition?: (citizenId: CitizenId) => { x: number; z: number } | null,
): { x: number; z: number } | null {
  if (state.kind === 'eco_cleanup') {
    const uncollected = state.spots.filter((s) => !state.collectedSpotIds.includes(s.id));
    if (uncollected.length > 0) {
      return findNearestSpotCoord(uncollected, playerX, playerZ);
    }
    const nearestBin = findNearestRecycleBinSpot(playerX, playerZ);
    return { x: nearestBin.bin.x, z: nearestBin.bin.z };
  }
  if (state.kind === 'express_delivery') {
    if (resolveNpcPosition) {
      const targetCid =
        state.stage === 'pickup_from_sender' ? state.senderCitizenId : state.recipientCitizenId;
      const pos = resolveNpcPosition(targetCid);
      if (pos) return pos;
    }
    return null;
  }
  if (state.kind === 'harbor_seafood_supply') {
    if (state.stage === 'gathering') {
      const remaining = state.spots.filter((s) => !state.collectedSpotIds.includes(s.id));
      if (remaining.length > 0) return findNearestSpotCoord(remaining, playerX, playerZ);
    }
    return { x: state.dropoffTarget.x, z: state.dropoffTarget.z };
  }
  if (state.kind === 'city_photojournalist') {
    const remaining = state.landmarks.filter((l) => !state.capturedLandmarkIds.includes(l.id));
    return findNearestSpotCoord(remaining, playerX, playerZ);
  }
  if (state.kind === 'park_botanist') {
    const remaining = state.spots.filter((s) => !state.completedSpotIds.includes(s.id));
    return findNearestSpotCoord(remaining, playerX, playerZ);
  }
  if (state.kind === 'scooter_redistribution') {
    if (state.stage === 'retrieving') {
      const remaining = state.spots.filter((s) => !state.retrievedSpotIds.includes(s.id));
      if (remaining.length > 0) return findNearestSpotCoord(remaining, playerX, playerZ);
    }
    return { x: SCOOTER_HUB_RETURN_DOCK.x, z: SCOOTER_HUB_RETURN_DOCK.z };
  }
  if (state.kind === 'boutique_inventory_runner') {
    if (state.stage === 'collecting_and_auditing') {
      const remaining = state.spots.filter((s) => !state.completedSpotIds.includes(s.id));
      if (remaining.length > 0) return findNearestSpotCoord(remaining, playerX, playerZ);
    }
    return { x: BOUTIQUE_REPORT_POINT.x, z: BOUTIQUE_REPORT_POINT.z };
  }
  if (state.kind === 'residence_inspector') {
    const remaining = state.spots.filter((s) => !state.inspectedSpotIds.includes(s.id));
    return findNearestSpotCoord(remaining, playerX, playerZ);
  }
  return null;
}

export interface CitizenJobHudSummary {
  active: boolean;
  kind: CitizenJobKind | 'none';
  callerBadgeName: string;
  guideText: string;
  badgeLabel: string;
  headline: string;
  subline: string;
  rewardLabel: string;
  accentColor: CitizenJobAccentColor;
}

function formatCountdownTimer(deadlineMs: number, nowMs: number): { remainSec: number; label: string } {
  const remainSec = Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
  const mins = Math.floor(remainSec / 60);
  const secs = remainSec % 60;
  return {
    remainSec,
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

export function formatJobTrackerHudSummary(
  state: ActiveCitizenJobState,
  nowMs: number,
): CitizenJobHudSummary {
  if (state.kind === 'eco_cleanup') {
    const collected = state.collectedSpotIds.length;
    const total = state.spots.length;
    const ready = collected >= total;
    const uncollected = state.spots.filter((s) => !state.collectedSpotIds.includes(s.id));
    const nextHint = uncollected[0]?.districtLabel ?? 'Central Park & Halte';
    return {
      active: true,
      kind: 'eco_cleanup',
      callerBadgeName: 'RAKA',
      guideText: ready
        ? `Follow the blue path to the nearest green Recycle Bin to deposit trash (${collected}/${total})!`
        : `Follow the blue path to collect city litter (${collected}/${total}) around ${nextHint}.`,
      badgeLabel: 'ECO CLEANUP',
      headline: ready
        ? `All Trash Collected (${collected}/${total}) · Drop at Recycle Bin!`
        : `Collect City Litter: ${collected}/${total} Picked Up`,
      subline: ready
        ? 'Approach any green Recycle Bin and press [E] to finish up'
        : 'Look for glowing green litter markers around Central Park & Halte',
      rewardLabel: `${ECO_CLEANUP_REWARD_CERBUCK} CerBucks`,
      accentColor: 'emerald',
    };
  }
  if (state.kind === 'express_delivery') {
    const timer = formatCountdownTimer(state.bonusDeadlineMs, nowMs);
    const totalWithTip =
      EXPRESS_DELIVERY_BASE_CERBUCK +
      (timer.remainSec > 0 ? EXPRESS_DELIVERY_BONUS_TIP_CERBUCK : 0);
    if (state.stage === 'pickup_from_sender') {
      return {
        active: true,
        kind: 'express_delivery',
        callerBadgeName: state.recipientName.toUpperCase(),
        guideText: `Follow the blue path to ${state.senderName} at ${state.originLabel} — talk to ${state.senderName} to pick up ${state.recipientName}'s order.`,
        badgeLabel: 'EXPRESS DELIVERY',
        headline: `Pick Up ${state.itemLabel} from ${state.senderName}`,
        subline: `Location: ${state.originLabel} · Talk to ${state.senderName} to collect the order`,
        rewardLabel: `${EXPRESS_DELIVERY_BASE_CERBUCK + EXPRESS_DELIVERY_BONUS_TIP_CERBUCK} CerBucks`,
        accentColor: 'sky',
      };
    }
    return {
      active: true,
      kind: 'express_delivery',
      callerBadgeName: state.recipientName.toUpperCase(),
      guideText: `Follow the blue path to ${state.recipientName} at ${state.districtHint} — deliver ${state.itemLabel}.`,
      badgeLabel: 'EXPRESS DELIVERY',
      headline: `Deliver ${state.itemLabel} to ${state.recipientName}`,
      subline:
        timer.remainSec > 0
          ? `Area: ${state.districtHint} · Speed Tip Timer: ${timer.label}`
          : `Area: ${state.districtHint} · Standard Delivery Rate`,
      rewardLabel: `${totalWithTip} CerBucks`,
      accentColor: 'sky',
    };
  }
  if (state.kind === 'harbor_seafood_supply') {
    const count = state.collectedSpotIds.length;
    const total = state.spots.length;
    const bonusNow = state.freshCatchCount * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK;
    const totalPay = HARBOR_SEAFOOD_BASE_CERBUCK + bonusNow;
    if (state.stage === 'delivering') {
      return {
        active: true,
        kind: 'harbor_seafood_supply',
        callerBadgeName: 'KAI',
        guideText: `Cargo loaded (${count}/${total})! Follow the blue path to the ${state.dropoffTarget.label} entrance to drop off.`,
        badgeLabel: 'HARBOR SUPPLY',
        headline: `Deliver Coastal Cargo to ${state.dropoffTarget.label} Entrance`,
        subline:
          state.freshCatchCount > 0
            ? `Includes +${bonusNow} CB Fresh Catch Bonus (${state.freshCatchCount} fish caught)`
            : `Drop off at ${state.dropoffTarget.districtLabel}`,
        rewardLabel: `${totalPay} CerBucks`,
        accentColor: 'cyan',
      };
    }
    return {
      active: true,
      kind: 'harbor_seafood_supply',
      callerBadgeName: 'KAI',
      guideText: `Pick up the 3 lined-up cargo packs (${count}/${total}) beside Kai Fish Market—or catch fish for +20 CB bonus each!`,
      badgeLabel: 'HARBOR SUPPLY',
      headline: `Harbor Cargo: ${count}/${total} Picked Up`,
      subline: 'Pick up the 3 side-by-side cargo packs beside Kai Fish Market OR catch fresh fish',
      rewardLabel: `${totalPay}–${HARBOR_SEAFOOD_BASE_CERBUCK + total * HARBOR_SEAFOOD_FRESH_CATCH_BONUS_CERBUCK} CB`,
      accentColor: 'cyan',
    };
  }
  if (state.kind === 'city_photojournalist') {
    const count = state.capturedLandmarkIds.length;
    const total = state.landmarks.length;
    const nextSpot = state.landmarks.find((l) => !state.capturedLandmarkIds.includes(l.id));
    const timeLabel = formatPhotoTimeWindowLabel(state.requestedTimeWindow);
    const bonusSoFar =
      state.timeBonusLandmarkIds.length * PHOTOJOURNALIST_TIME_BONUS_PER_SHOT_CERBUCK;
    return {
      active: true,
      kind: 'city_photojournalist',
      callerBadgeName: 'MIRA',
      guideText: nextSpot
        ? `Snap ${nextSpot.label} (${count}/${total}) with City Camera · ${timeLabel} lighting = +20 CB bonus!`
        : `All ${total} landmarks photographed!`,
      badgeLabel: 'LANDMARK SNAP',
      headline: `Landmark Photos: ${count}/${total} Captured`,
      subline: nextSpot
        ? `Next: ${nextSpot.label} · Bonus Lighting: ${timeLabel}`
        : 'Wrapping up shoot with Mira',
      rewardLabel: `${PHOTOJOURNALIST_BASE_CERBUCK + bonusSoFar} CB`,
      accentColor: 'rose',
    };
  }
  if (state.kind === 'park_botanist') {
    const count = state.completedSpotIds.length;
    const total = state.spots.length;
    const nextSpot = state.spots.find((s) => !state.completedSpotIds.includes(s.id));
    return {
      active: true,
      kind: 'park_botanist',
      callerBadgeName: 'KENJI',
      guideText: nextSpot
        ? `Garden Care (${count}/${total}): ${nextSpot.actionVerb} ${nextSpot.label} at ${nextSpot.districtLabel}.`
        : `All ${total} garden stations tended!`,
      badgeLabel: 'GARDEN CARE',
      headline: `Park Botanist: ${count}/${total} Tended`,
      subline: nextSpot
        ? `Follow the blue path to ${nextSpot.districtLabel}`
        : 'All garden stations complete',
      rewardLabel: `${PARK_BOTANIST_REWARD_CERBUCK} CerBucks`,
      accentColor: 'emerald',
    };
  }
  if (state.kind === 'scooter_redistribution') {
    const count = state.retrievedSpotIds.length;
    const total = state.spots.length;
    const timer = formatCountdownTimer(state.bonusDeadlineMs, nowMs);
    const payNow =
      SCOOTER_REDISTRIBUTION_BASE_CERBUCK +
      (timer.remainSec > 0 ? SCOOTER_REDISTRIBUTION_SWIFT_BONUS_CERBUCK : 0);
    if (state.stage === 'returning_to_hub') {
      return {
        active: true,
        kind: 'scooter_redistribution',
        callerBadgeName: 'BIMA',
        guideText: `All ${total} stray scooters tagged! Return to Bima's West Plaza Scooter Hub Dock (${timer.remainSec > 0 ? `Bonus ${timer.label}` : 'Standard'}).`,
        badgeLabel: 'SCOOTER FLEET',
        headline: `Return ${total} Scooters to West Plaza Hub`,
        subline:
          timer.remainSec > 0
            ? `Swift Return Bonus Timer: ${timer.label}`
            : 'Dock at West Plaza Scooter Hub to finish',
        rewardLabel: `${payNow} CerBucks`,
        accentColor: 'sky',
      };
    }
    const nextSpot = state.spots.find((s) => !state.retrievedSpotIds.includes(s.id));
    return {
      active: true,
      kind: 'scooter_redistribution',
      callerBadgeName: 'BIMA',
      guideText: `Retrieve stray scooters (${count}/${total}) · Next: ${nextSpot?.districtLabel ?? 'City'} (${timer.remainSec > 0 ? `Bonus ${timer.label}` : 'Standard'}).`,
      badgeLabel: 'SCOOTER FLEET',
      headline: `Retrieve Stray Scooters: ${count}/${total}`,
      subline: `Next: ${nextSpot?.label ?? ''} · ${nextSpot?.districtLabel ?? ''}`,
      rewardLabel: `${payNow} CerBucks`,
      accentColor: 'sky',
    };
  }
  if (state.kind === 'boutique_inventory_runner') {
    const count = state.completedSpotIds.length;
    const total = state.spots.length;
    const timer = formatCountdownTimer(state.bonusDeadlineMs, nowMs);
    const payNow =
      BOUTIQUE_INVENTORY_BASE_CERBUCK +
      (timer.remainSec > 0 ? BOUTIQUE_INVENTORY_AUDIT_BONUS_CERBUCK : 0);
    if (state.stage === 'report_to_boutique') {
      return {
        active: true,
        kind: 'boutique_inventory_runner',
        callerBadgeName: 'NADIA',
        guideText: `Gift packaging & displays ready (${count}/${total})! Check in at Nadia's Central Plaza Boutique.`,
        badgeLabel: 'BOUTIQUE PACK',
        headline: `Check In Packaging at Nadia's Boutique`,
        subline:
          timer.remainSec > 0
            ? `Merchandising Bonus Timer: ${timer.label}`
            : 'Central Plaza Boutique Counter',
        rewardLabel: `${payNow} CerBucks`,
        accentColor: 'violet',
      };
    }
    const nextSpot = state.spots.find((s) => !state.completedSpotIds.includes(s.id));
    return {
      active: true,
      kind: 'boutique_inventory_runner',
      callerBadgeName: 'NADIA',
      guideText: `Boutique Packaging (${count}/${total}): ${nextSpot?.actionVerb ?? 'Pack'} ${nextSpot?.label ?? ''} in front of ${nextSpot?.districtLabel ?? 'Central Plaza'}.`,
      badgeLabel: 'BOUTIQUE PACK',
      headline: `Packaging & Displays: ${count}/${total}`,
      subline:
        timer.remainSec > 0
          ? `Next: ${nextSpot?.districtLabel ?? ''} · Bonus ${timer.label}`
          : `Next: ${nextSpot?.districtLabel ?? ''}`,
      rewardLabel: `${payNow} CerBucks`,
      accentColor: 'violet',
    };
  }
  if (state.kind === 'residence_inspector') {
    const count = state.inspectedSpotIds.length;
    const total = state.spots.length;
    const nextSpot = state.spots.find((s) => !state.inspectedSpotIds.includes(s.id));
    const isKioskZone =
      state.districtZone === 'north_residence' || state.districtZone === 'south_residence';
    return {
      active: true,
      kind: 'residence_inspector',
      callerBadgeName: state.employerName.toUpperCase(),
      guideText: nextSpot
        ? `${state.districtLabel} Inspection (${count}/${total}): ${nextSpot.actionVerb} ${nextSpot.label}.`
        : `All ${total} ${state.districtLabel} ${isKioskZone ? 'plot kiosks' : 'building meters'} calibrated!`,
      badgeLabel: 'CITY INSPECT',
      headline: isKioskZone
        ? `${state.districtLabel} Kiosks: ${count}/${total} Repaired`
        : `${state.districtLabel} Meters: ${count}/${total} Calibrated`,
      subline: nextSpot
        ? `Next: ${nextSpot.label} · ${state.districtLabel}`
        : `Sending report to ${state.employerName}`,
      rewardLabel: `${RESIDENCE_INSPECTOR_REWARD_CERBUCK} CerBucks`,
      accentColor: 'amber',
    };
  }
  return {
    active: false,
    kind: 'none',
    callerBadgeName: '',
    guideText: '',
    badgeLabel: '',
    headline: '',
    subline: '',
    rewardLabel: '',
    accentColor: 'emerald',
  };
}

/**
 * Builds a recognizable, multi-part 3D litter cluster with a contact shadow,
 * glowing emerald ground ring, and floating beacon for the City Eco Cleanup job.
 */
export function buildEcoTrashItemMesh(trashKind: EcoTrashVisualKind): THREE.Group {
  const root = new THREE.Group();
  root.name = `EcoCleanupTrash_${trashKind}`;

  // Soft contact shadow disc on the ground
  const shadowGeo = new THREE.CircleGeometry(0.62, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  // Glowing emerald target ground rings (inner & outer) raised cleanly above pavement slabs
  const outerRingGeo = new THREE.RingGeometry(0.62, 0.78, 32);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRingMesh.position.y = 0.04;
  root.add(outerRingMesh);

  const innerRingGeo = new THREE.RingGeometry(0.44, 0.5, 28);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0xa7f3d0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const innerRingMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRingMesh.position.y = 0.042;
  root.add(innerRingMesh);

  // Shared materials with varied roughness & metalness
  const paperCreamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65, metalness: 0.05 });
  const paperWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 });
  const kraftBrownMat = new THREE.MeshStandardMaterial({ color: 0xc27838, roughness: 0.85, metalness: 0.04 });
  const kraftDarkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a1e, roughness: 0.92, metalness: 0.02 });
  const greenAccentMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.1 });
  const aluminumSilverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.82 });
  const sodaCyanMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.28, metalness: 0.65 });
  const sodaCoralMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.28, metalness: 0.65 });

  const propGroup = new THREE.Group();
  propGroup.position.y = 0.03;

  if (trashKind === 'coffee_cup') {
    // 1. Standing Takeout Coffee Cup with Kraft Sleeve, Dome Lid & Green Straw
    const standingCup = new THREE.Group();
    standingCup.position.set(-0.14, 0, -0.06);
    standingCup.rotation.z = 0.12;

    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.12, 0.42, 20), paperCreamMat);
    cupBody.position.y = 0.21;
    standingCup.add(cupBody);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.142, 0.18, 20), kraftBrownMat);
    sleeve.position.y = 0.21;
    standingCup.add(sleeve);

    const lidRim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 20), paperWhiteMat);
    lidRim.position.y = 0.43;
    standingCup.add(lidRim);

    const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.045, 20), paperWhiteMat);
    lidTop.position.y = 0.465;
    standingCup.add(lidTop);

    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 12), greenAccentMat);
    straw.position.set(0.04, 0.56, 0.02);
    straw.rotation.z = -0.28;
    standingCup.add(straw);
    propGroup.add(standingCup);

    // 2. Tipped-Over Spilled Coffee Cup & Dark Espresso Puddle
    const puddleGeo = new THREE.CircleGeometry(0.22, 18);
    puddleGeo.rotateX(-Math.PI / 2);
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.2, metalness: 0.1 });
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.set(0.24, 0.008, 0.12);
    propGroup.add(puddle);

    const fallenCup = new THREE.Group();
    fallenCup.position.set(0.16, 0.14, 0.14);
    fallenCup.rotation.set(0.25, 0.6, Math.PI * 0.47);
    const fallenBody = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.11, 0.36, 18), paperCreamMat);
    const fallenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.14, 18), greenAccentMat);
    fallenCup.add(fallenBody, fallenBand);
    propGroup.add(fallenCup);

    // 3. Crumpled Paper Napkin Wads
    const napkin1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 0), paperWhiteMat);
    napkin1.position.set(-0.26, 0.09, 0.22);
    napkin1.rotation.set(0.4, 0.8, 0.2);
    const napkin2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), paperCreamMat);
    napkin2.position.set(0.05, 0.075, -0.26);
    napkin2.rotation.set(0.7, 0.2, 0.5);
    propGroup.add(napkin1, napkin2);
  } else if (trashKind === 'soda_can') {
    // 1. Standing Cyan Aluminum Soda Can with Silver Rims, Label Stripe & Pull-Tab
    const standingCan = new THREE.Group();
    standingCan.position.set(-0.16, 0, -0.08);
    standingCan.rotation.z = -0.14;

    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.34, 20), sodaCyanMat);
    canBody.position.y = 0.19;
    const canLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.12, 20), paperWhiteMat);
    canLabel.position.y = 0.19;
    const canTopRim = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.04, 20), aluminumSilverMat);
    canTopRim.position.y = 0.37;
    const canBotRim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.03, 20), aluminumSilverMat);
    canBotRim.position.y = 0.015;
    const pullTab = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 14), aluminumSilverMat);
    pullTab.rotation.x = Math.PI / 2;
    pullTab.position.set(0.02, 0.395, 0);
    standingCan.add(canBody, canLabel, canTopRim, canBotRim, pullTab);
    propGroup.add(standingCan);

    // 2. Crushed Coral-Red Soda Can Lying Sideways
    const crushedCan = new THREE.Group();
    crushedCan.position.set(0.18, 0.11, 0.16);
    crushedCan.rotation.set(0.3, -0.5, Math.PI * 0.48);
    crushedCan.scale.set(1.18, 0.96, 0.72);
    const cBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 18), sodaCoralMat);
    const cTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.035, 18), aluminumSilverMat);
    cTop.position.y = 0.175;
    const cBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.035, 18), aluminumSilverMat);
    cBot.position.y = -0.175;
    crushedCan.add(cBody, cTop, cBot);
    propGroup.add(crushedCan);

    // 3. Discarded Green Plastic Bottle with Red Cap
    const bottle = new THREE.Group();
    bottle.position.set(0.08, 0.11, -0.22);
    bottle.rotation.set(Math.PI * 0.48, 0.3, -0.65);
    const bottleMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
    });
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 16), bottleMat);
    const bLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.11, 16), paperWhiteMat);
    const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.108, 0.1, 16), bottleMat);
    bNeck.position.y = 0.21;
    const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.045, 14), sodaCoralMat);
    bCap.position.y = 0.275;
    bottle.add(bBody, bLabel, bNeck, bCap);
    propGroup.add(bottle);

    // 4. Crumpled Paper Wrapper
    const wrapper = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), paperCreamMat);
    wrapper.position.set(-0.24, 0.085, 0.22);
    propGroup.add(wrapper);
  } else if (trashKind === 'cardboard_box') {
    // 1. Open Corrugated Cardboard Carton with 4 Angled Open Flaps & Shipping Sticker
    const cartonGroup = new THREE.Group();
    cartonGroup.position.set(-0.04, 0, -0.02);
    cartonGroup.rotation.y = 0.38;

    const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.44), kraftBrownMat);
    baseBox.position.y = 0.16;
    cartonGroup.add(baseBox);

    const innerCavity = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.38), kraftDarkMat);
    innerCavity.position.y = 0.305;
    cartonGroup.add(innerCavity);

    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.015), paperWhiteMat);
    sticker.position.set(0.08, 0.17, 0.225);
    cartonGroup.add(sticker);

    // 4 open flaps around top edge
    const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.025, 0.18), kraftBrownMat);
    frontFlap.position.set(0, 0.34, 0.28);
    frontFlap.rotation.x = 0.65;
    const backFlap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.025, 0.18), kraftBrownMat);
    backFlap.position.set(0, 0.35, -0.28);
    backFlap.rotation.x = -0.55;
    const leftFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.42), kraftBrownMat);
    leftFlap.position.set(-0.33, 0.34, 0);
    leftFlap.rotation.z = 0.6;
    const rightFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.42), kraftBrownMat);
    rightFlap.position.set(0.33, 0.34, 0);
    rightFlap.rotation.z = -0.52;
    cartonGroup.add(frontFlap, backFlap, leftFlap, rightFlap);

    // Overflowing white takeout container & crumpled paper sticking out of box
    const clamshell = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.22), paperWhiteMat);
    clamshell.position.set(-0.06, 0.36, 0.04);
    clamshell.rotation.set(0.28, 0.4, -0.22);
    const boxTrashWad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), paperCreamMat);
    boxTrashWad.position.set(0.12, 0.37, -0.05);
    cartonGroup.add(clamshell, boxTrashWad);
    propGroup.add(cartonGroup);

    // 2. Discarded Cup & Crumpled Paper Next to the Box
    const sideCup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.26, 16), sodaCoralMat);
    sideCup.position.set(0.34, 0.1, 0.22);
    sideCup.rotation.set(0.2, 0.4, Math.PI * 0.46);
    const groundWad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), paperWhiteMat);
    groundWad.position.set(-0.34, 0.09, 0.24);
    propGroup.add(sideCup, groundWad);
  } else {
    // trash_bag: Multi-Lobed Glossy Tied Garbage Bag + Secondary Bag + Loose Litter
    const bagBlackMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.24,
      metalness: 0.14,
    });
    const bagTealMat = new THREE.MeshStandardMaterial({
      color: 0x0d9488,
      roughness: 0.3,
      metalness: 0.1,
    });
    const tieRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.1,
    });

    // 1. Primary Bulging Black Garbage Bag
    const mainBag = new THREE.Group();
    mainBag.position.set(-0.08, 0, -0.04);

    const coreSack = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), bagBlackMat);
    coreSack.scale.set(1.18, 0.88, 1.08);
    coreSack.position.y = 0.27;
    mainBag.add(coreSack);

    // Organic trash lumps inside the bag so the silhouette reads immediately as a filled garbage sack
    const lobe1 = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), bagBlackMat);
    lobe1.position.set(0.18, 0.2, 0.14);
    const lobe2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), bagBlackMat);
    lobe2.position.set(-0.19, 0.21, 0.11);
    const lobe3 = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), bagBlackMat);
    lobe3.position.set(0.04, 0.23, -0.19);
    mainBag.add(lobe1, lobe2, lobe3);

    // Cinched neck, orange tie loop & flared plastic bag ears
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.14, 0.1, 14), bagBlackMat);
    neck.position.y = 0.54;
    const tieRing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.026, 10, 18), tieRibbonMat);
    tieRing.rotation.x = Math.PI / 2;
    tieRing.position.y = 0.55;
    const topRuffle1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 10), bagBlackMat);
    topRuffle1.rotation.x = Math.PI;
    topRuffle1.rotation.z = 0.22;
    topRuffle1.position.set(0.03, 0.64, 0);
    const topRuffle2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.15, 10), bagBlackMat);
    topRuffle2.rotation.x = Math.PI;
    topRuffle2.rotation.z = -0.35;
    topRuffle2.position.set(-0.04, 0.63, 0.03);
    mainBag.add(neck, tieRing, topRuffle1, topRuffle2);
    propGroup.add(mainBag);

    // 2. Smaller Teal Tied Recycling Bag Leaning Beside It
    const sideBag = new THREE.Group();
    sideBag.position.set(0.26, 0, 0.18);
    sideBag.rotation.z = -0.18;
    const sideCore = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), bagTealMat);
    sideCore.scale.set(1.12, 0.86, 1.04);
    sideCore.position.y = 0.18;
    const sideTie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 14), paperWhiteMat);
    sideTie.rotation.x = Math.PI / 2;
    sideTie.position.y = 0.36;
    const sideRuffle = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.12, 9), bagTealMat);
    sideRuffle.rotation.x = Math.PI;
    sideRuffle.position.y = 0.42;
    sideBag.add(sideCore, sideTie, sideRuffle);
    propGroup.add(sideBag);

    // 3. Loose Crushed Can & Paper Ball Beside the Bags
    const looseCan = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 14), sodaCyanMat);
    looseCan.position.set(-0.34, 0.09, 0.24);
    looseCan.rotation.set(0.4, 0.3, Math.PI * 0.47);
    const loosePaper = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), paperCreamMat);
    loosePaper.position.set(0.06, 0.08, 0.34);
    propGroup.add(looseCan, loosePaper);
  }
  root.add(propGroup);

  // Floating emerald pointer diamond + ring beacon above the litter cluster
  const beaconGroup = new THREE.Group();
  beaconGroup.position.y = 1.15;
  beaconGroup.name = 'EcoCleanupBeacon';

  const beaconDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  beaconDiamond.scale.set(1.0, 1.35, 1.0);
  const beaconHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.022, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }),
  );
  beaconHalo.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconDiamond, beaconHalo);
  root.add(beaconGroup);

  return root;
}

/**
 * Builds a glowing emerald drop-off beacon ring placed at the nearest City Recycle Bin
 * when the player has collected litter to deposit.
 */
export function buildRecycleBinBeaconMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'EcoCleanupRecycleBinBeacon';

  const outerRingGeo = new THREE.RingGeometry(0.75, 0.95, 28);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 0.05;
  group.add(outerRing);

  const diamondGeo = new THREE.OctahedronGeometry(0.2, 0);
  const diamondMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const diamond = new THREE.Mesh(diamondGeo, diamondMat);
  diamond.position.y = 1.95;
  diamond.name = 'RecycleBinDiamond';
  group.add(diamond);

  return group;
}

/**
 * Legacy delivery marker group kept empty because Express Delivery now renders a 2D pinpoint with parcel icon directly above the NPC's head.
 */
export function buildDeliveryTargetMarkerMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ExpressDeliveryTargetMarker';
  group.visible = false;
  return group;
}

