import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense, type ComponentProps, type ComponentType } from 'react';
import { useSafePrivy, useSafePrivyLogin } from './lib/privyAuthBridge';
import { CERRIA_CITY_NAME, CERRIA_OFFICIAL_TICKER } from './lib/cerriaBrand';
import { SOLANA_MARK_PATHS } from './assets/solanaBrandAssets';
import { isWalletPinSessionUnlocked } from './lib/walletPinLock';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Wallet,
  ArrowLeft,
  Play,
  LogIn,
  X,
  Navigation,
  MapPin,
  Send,
  ClipboardList,
  Gift,
  HeartHandshake,
  MessageCircle,
  MessageSquare,
  User,
  UserCheck,
  UserPlus,
  Users,
  Zap,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  type ClickToWalkHudSummary,
} from './game/cerriaClickToWalkRules';
import {
  CITIZEN_JOB_ACTION_EVENT,
  CITIZEN_JOB_STATE_SYNC_EVENT,
  EXPRESS_DELIVERY_ORDER_CATALOG,
  buildBimaEcoCleanupCompletionCallProposal,
  buildCitizenJobCompletionCallProposal,
  collectEcoCleanupTrashSpot,
  collectHarborSupplySpot,
  completeBoutiqueInventorySpot,
  completeParkBotanistSpot,
  completeResidenceInspectorSpot,
  doesCitizenMatchActiveDelivery,
  doesCitizenMatchActiveDeliverySender,
  doesLightingMatchPhotoWindow,
  evaluateBoutiqueInventoryCompletion,
  evaluateEcoCleanupCompletion,
  evaluateExpressDeliveryCompletion,
  evaluateHarborSeafoodCompletion,
  evaluateScooterRedistributionCompletion,
  findNearestUncapturedPhotoLandmark,
  formatJobTrackerHudSummary,
  formatPhotoTimeWindowLabel,
  getCitizenJobCatalogEntry,
  pickupExpressDeliveryOrderFromSender,
  recordHarborFreshFishCatch,
  recordPhotojournalistSnap,
  retrieveStrayScooterSpot,
  startBoutiqueInventoryRunnerJob,
  startCityPhotojournalistJob,
  startEcoCleanupJob,
  startExpressDeliveryJob,
  startHarborSeafoodSupplyJob,
  startParkBotanistJob,
  startResidenceInspectorJob,
  startScooterRedistributionJob,
  type ActiveCitizenJobState,
  type CitizenJobActionDetail,
  type CitizenJobIncomingCallProposal,
  type CitizenJobKind,
  type KioskJobId,
  type ResidenceInspectorDistrictZone,
} from './game/cerriaCitizenJobs';
import {
  applySocialJobPayoutScaling,
  buildProgressiveCitizenJobIncomingCallProposal,
  buildSocialJobNetworkSummary,
  hasMetNpcForWork,
  pickOrganicNpcJobOfferCall,
} from './game/cerriaSocialJobNetwork';
import { NpcJobSmartphoneCallOverlay } from './components/NpcJobSmartphoneCallOverlay';
import type { TariShiftStage } from './game/npcTextChat';
import type { CitySelfiePhotoJobStatus } from './components/CitySelfieCameraOverlay';
import {
  APARTMENT_CERBUCK_COLLECTED_EVENT,
  APARTMENT_CERBUCK_DAILY_COUNT,
  MAX_DAILY_CERBUCK_EARN_CAP,
  MAX_DAILY_XP_EARN_CAP,
  loadApartmentCerbuckDailyLedger,
  loadDailyEarnCapLedger,
  recordDailyCerbuckEarned,
  recordDailyXpEarned,
  resolveApartmentCerbuckScopeKey,
  type ApartmentCerbuckCollectedEventDetail,
  type ApartmentCerbuckDailyLedger,
  type DailyEarnCapLedger,
} from './game/cerriaApartmentCerbuckRules';
import {
  CerriaArena,
  GameState,
  PlayMode,
  HudSnapshot,
} from './game/CerriaArena';
import {
  CITY_LIGHTS_SCALE_BOUNDS,
  LightingPresetKey,
  type RainIntensityTier,
  type WeatherConditionKey,
  resolveCityDistrictLabelAtPosition,
  PLAYER_WARZONE_MAX_HP,
  PLAYER_WARZONE_MAX_LIVES,
  WorldMode,
  evaluateLobbyAndSafezonePeacefulState,
  type CityTransitStationId,
  type CityTransitDestinationSpec,
  getCityTransitDestinationById,
  isIntactModelEstateBasePlot,
  resolveOnboardingAccountEntry,
  type HouseArchitectureStyle,
  parseOptionalHouseArchitectureStyle,
  resolveOwnedHouseStyle,
  CITY_VIEW_DISTRICTS,
  getAdjacentCityViewDistrictId,
  getCityViewTargetHash,
  parseCityViewHash,
  type CityViewDistrictId,
  type CityViewTargetId,
} from './game/cerriaRules';
import { resolveBottomChatInputTarget } from './game/chatInputTargetResolver';
import { resolveCharacterSelectedDockState } from './game/cerriaRadialInteractPinSystem';
import { soundEngine } from './game/audio';
import { subscribeBlitz3dAssetProgress } from './game/cerriaShadersAndAssets';
import {
  CRITICAL_3D_ASSET_COUNT,
  CRITICAL_AUDIO_ASSET_COUNT,
  CRITICAL_UI_IMAGE_URLS,
  computeUnifiedPreloadProgress,
  preloadAllUiAndKioskImages,
  preloadAndDecodeSingleImage,
  type PreloadProgressInput,
} from './game/cerriaAssetPreloader';
// Same dressing-room backdrop asset the Wardrobe Studio modal renders; importing it
// here yields the identical content-hashed URL so the idle preload below warms the
// exact file the modal's <img> will request.
import wardrobeStudioBackdropUrl from './assets/images/wardrobe_dressing_room_studio_1795152181264.webp';
// ============================================================================
// ON-DEMAND LAZY MODAL CODE-SPLITTING HELPERS
// Splits ~1.35 MB of heavy UI/3D-preview/minigame modals out of the initial
// synchronous boot bundle and isolates each modal in its own Suspense boundary
// so the 3D arena canvas and HUD never suspend while a modal chunk loads.
// ============================================================================
function lazyNamedModal<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TModule extends Record<string, any>,
  TKey extends keyof TModule,
>(loader: () => Promise<TModule>, exportName: TKey) {
  const LazyComp = lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] as ComponentType<ComponentProps<TModule[TKey]>> };
  });
  return function SuspendedLazyModal(props: ComponentProps<TModule[TKey]>) {
    return (
      <Suspense fallback={null}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}

function lazyDeferredModal<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TModule extends Record<string, any>,
  TKey extends keyof TModule,
>(
  loader: () => Promise<TModule>,
  exportName: TKey,
  isActive: (props: ComponentProps<TModule[TKey]>) => boolean,
) {
  const LazyComp = lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] as ComponentType<ComponentProps<TModule[TKey]>> };
  });
  return function DeferredLazyModal(props: ComponentProps<TModule[TKey]>) {
    if (!isActive(props)) return null;
    return (
      <Suspense fallback={null}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}

const TacticalKioskModal = lazyDeferredModal(
  () => import('./components/TacticalKioskModal'),
  'TacticalKioskModal',
  (p) => Boolean(p.isOpen),
);
import type { PublicApartmentEntry } from './components/CityTransitKioskModal';
const CityTransitKioskModal = lazyDeferredModal(
  () => import('./components/CityTransitKioskModal'),
  'CityTransitKioskModal',
  (p) => Boolean(p.isOpen),
);
const CitizenJobMinigameModal = lazyDeferredModal(
  () => import('./components/CitizenJobMinigameModal'),
  'CitizenJobMinigameModal',
  (p) => Boolean(p.session),
);
import {
  buildBoutiqueStyleMatchMinigameSession,
  buildEcoWasteSortingMinigameSession,
  buildParkBotanistMinigameSession,
  buildResidenceCalibrationMinigameSession,
  buildScooterTuneupMinigameSession,
  type ActiveJobMinigameSession,
  type JobMinigameKind,
  type JobMinigameOutcome,
} from './game/cerriaJobMinigames';
const CitizenDialogueModal = lazyNamedModal(
  () => import('./components/CitizenDialogueModal'),
  'CitizenDialogueModal',
);
import {
  type CitizenFriendshipStore,
  type CitizenId,
  type CitizenProfile,
  getCitizenProfile,
  loadCitizenFriendshipStore,
  recordCitizenDailyGift,
  recordCitizenDailyTalk,
  resolveCanonicalCitizenId,
  saveCitizenFriendshipStore,
} from './game/cerriaCitizenRoles';
import {
  BUBBLE_COLOR_SWATCHES,
  SocialChatModal,
  NearbyEntityUser,
  ChatMessage,
  filterRealHumanOnlinePlayers,
  isOwnChatMessage,
  shouldTriggerIncomingPrivateChatNotification,
  simplifyDisplayName,
} from './components/SocialChatModal';
import {
  mergeRealtimeSocialChatMessage,
  parseSocialEmoteCommand,
  resolveBubbleStyle,
  sanitizeHexColor,
} from './game/cerriaRemotePresenceSync';
import {
  CharacterProfileModal,
  PROFILE_IDENTITY_UPDATED_EVENT,
  readStoredAvatarPhotoUrl,
} from './components/CharacterProfileModal';
import {
  encodeProfileIdentityToSkinsTags,
  getAnyRoleBadgeSpec,
  parseProfileIdentityFromSkinsTags,
  readStoredProfileIdentity,
  writeStoredProfileIdentity,
  type PlayerProfileIdentity,
} from './game/cerriaProfileIdentity';
import { resolveDefaultPlayerPhotoUrl } from './game/npcPortraitRegistry';
import {
  CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
  CITIZEN_PASSPORT_UPDATED_EVENT,
  buildCitizenPassportSerial,
  buildPassportRecordFromMarketListing,
  canBuyCollectionPassListing,
  canMintNewCollectionPass,
  clearCitizenPassportRecord,
  computeCitizenPortfolioNetWorthUsd,
  normalizePassportAccountKey,
  readCitizenPassportRecord,
  readCollectionPassMarketListings,
  saveCitizenPassportRecord,
  walletHasOwnedOrListedCollectionPass,
  type CitizenPassportRecord,
  type CollectionPassMarketListing,
} from './lib/citizenPassport';
import {
  GRAPHICS_QUALITY_CHANGED_EVENT,
  readStoredGraphicsQuality,
  writeStoredGraphicsQuality,
  type GraphicsQualityPreset,
} from './game/cerriaGraphicsSettings';
import {
  addBlockedPlayer,
  APARTMENT_VISIT_PERMISSION_OPTIONS,
  canReceivePrivateMessageFrom,
  canSendPrivateMessageTo,
  encodePrivacySettingsToSkinsTags,
  getApartmentVisitPermissionForApartment,
  isPlayerBlocked,
  mapApartmentVisitPermissionToSafezoneMode,
  parsePrivacySettingsFromSkinsTags,
  PRIVACY_SETTINGS_UPDATED_EVENT,
  readStoredPrivacySettings,
  removeBlockedPlayer,
  sanitizePlayerPrivacySettings,
  writeStoredPrivacySettings,
  type PlayerPrivacySettings,
  type PrivateMessagePermission,
} from './game/cerriaPrivacySettings';
import {
  addFollowingEntry,
  addFriendEntry,
  addPendingOutgoingFriendRequest,
  canShowAddFriendAction,
  encodeSocialGraphToSkinsTags,
  extractPendingIncomingFriendRequests,
  hasPendingOutgoingFriendRequest,
  isFollowingPlayer,
  isFriendWith,
  parseSocialGraphFromSkinsTags,
  readStoredSocialGraph,
  reconcileAcceptedFriendLetters,
  removeFollowingEntry,
  removeFriendEntry,
  removePendingOutgoingFriendRequest,
  sanitizePlayerSocialGraph,
  SOCIAL_GRAPH_UPDATED_EVENT,
  writeStoredSocialGraph,
  type IncomingFriendRequestItem,
  type LiveIncomingFriendSignal,
  type PlayerSocialGraph,
} from './game/cerriaSocialGraph';
import { MobileResponsiveControls } from './components/MobileResponsiveControls';
const QuickPoseStyleModal = lazyDeferredModal(
  () => import('./components/QuickPoseStyleModal'),
  'QuickPoseStyleModal',
  (p) => Boolean(p.isOpen),
);
import {
  PairedInteractionOverlay,
  type PairedInteractionStatusState,
} from './components/PairedInteractionOverlay';
const SolanaWalletModal = lazyDeferredModal(
  () => import('./components/SolanaWalletModal'),
  'SolanaWalletModal',
  (p) => Boolean(p.isOpen),
);
const PersonalWalletPanel = lazyNamedModal(
  () => import('./components/PersonalWalletPanel'),
  'PersonalWalletPanel',
);
import type { HouseInteriorPlacementState } from './components/NpcMerchantAndHouseModal';
const NpcMerchantAndHouseModal = lazyNamedModal(
  () => import('./components/NpcMerchantAndHouseModal'),
  'NpcMerchantAndHouseModal',
);
import type { DexTopTab } from './components/DexMarketplaceModal';
import type { CerriaMarketplaceSectionId } from './components/CerriaMarketplaceView';
const DexMarketplaceModal = lazyDeferredModal(
  () => import('./components/DexMarketplaceModal'),
  'DexMarketplaceModal',
  (p) => Boolean(p.isOpen),
);
import { ShorelineFishingHudAndShowcase } from './components/ShorelineCatchShowcaseModal';
import type { Fish3dPreviewSpec } from './components/Fish3dPreviewModal';
const Fish3dPreviewModal = lazyDeferredModal(
  () => import('./components/Fish3dPreviewModal'),
  'Fish3dPreviewModal',
  (p) => Boolean(p.fish),
);
const MyThingsPanel = lazyNamedModal(
  () => import('./components/MyThingsPanel'),
  'MyThingsPanel',
);
import {
  CERRIA_TESTER_WELCOME_PASS_ITEM_ID,
  SOLANA_CITIZEN_PASSPORT_ITEM_ID,
  sanitizeOwnedItemLabel,
  type MyThingsSectionId,
  type PersonalWalletTabId,
} from './components/myThingsRules';
import {
  STARTER_FISHING_ROD_HOTBAR_ID,
  createDefaultHotbarSlots,
  makeGearHotbarId,
  makeGiftHotbarId,
  makeScooterHotbarId,
  moveHotbarSlot,
  pinItemToHotbar,
  readStoredHotbarSlots,
  sanitizeHotbarSlots,
  unpinHotbarSlot,
  writeStoredHotbarSlots,
  type QuickHotbarItemDescriptor,
  type QuickHotbarSlots,
} from './lib/quickHotbarLoadout';
import type { CommercialSystemConfig, ShopBuildingFormId } from './game/cerriaCityRentalLotsRules';
import {
  CITY_RENTAL_LOTS,
  DEFAULT_COMMERCIAL_CONFIG,
  FLAGSHIP_RESERVED_LOT_IDS,
  SHOP_BUILDING_FORMS,
  buildCityRentalLotMapCardInfo,
  getAdjacentCityRentalLotId,
} from './game/cerriaCityRentalLotsRules';
import {
  createEmptyLotRentalStore,
  sweepExpiredLotRentals,
  type LotRentalStore,
} from './game/shopRentalEngine';
import {
  applyPaidLotRentalExtension,
  applyPaidLotRentalRecord,
  fetchLiveCommercialConfig,
  requestLotRentQuote,
  type LotRentActionResult,
} from './game/shopRentalClient';
import {
  SHOP_LOT_PLACEMENT_SYNC_EVENT,
  buildShopLotPlacementSyncPayload,
  placeBuildingFromMyThingsOnLot,
  removeBuildingFromLotToInventory,
  setPlacedBuildingBillboardLogo,
} from './game/shopPlacementController';
import {
  endSimulatedLotRental,
  extendSimulatedLotRental,
  placeSimulatedBuildingOnLot,
  removeSimulatedBuildingFromLot,
  startSimulatedLotRental,
} from './game/shopRentalSimulation';
const LotRentalModal = lazyDeferredModal(
  () => import('./components/LotRentalModal'),
  'LotRentalModal',
  (p) => Boolean(p.open),
);
const ShopStorefrontTabletModal = lazyNamedModal(
  () => import('./components/ShopStorefrontTabletModal'),
  'ShopStorefrontTabletModal',
);
const MyApartmentPhoneApp = lazyNamedModal(
  () => import('./components/MyApartmentPhoneApp'),
  'MyApartmentPhoneApp',
);
import {
  buildCentralPlazaDepartments,
  buildWestPlazaDepartments,
  loadPersistedStorefrontCatalogMap,
  resolveLotStorefrontConfig,
  savePersistedStorefrontCatalogMap,
  type BeachfrontHarborDepartmentId,
  type DistrictPlazaStoreId,
  type LotStorefrontConfig,
  type StorefrontCatalogMap,
  type WestPlazaDepartmentId,
} from './game/shopStorefrontCatalogEngine';
import {
  createInitialMerchantMarketState,
  executeCerbuckToCercoinExchange,
  executeCerbuckToCercoinExchangePackets,
  evaluateCerbuckToCercoinExchangeQuote,
  formatWalletHistoryActionLabel,
  formatWalletHistoryAmountDisplay,
  getHouseStyleDisplaySpec,
  evaluateNegotiationEnvelope,
  createNpcTreasuryLedger,
  rollNpcTreasuryDay,
  evaluateNpcPurchase,
  recordNpcPurchase,
  getNpcMemoryFinalOffer,
  quickDealBonusCerbuck,
  NPC_TREASURY_RULES,
  type NpcTreasuryLedger,
  type NpcPurchaseRefusal,
  countOwnedMerchantItems,
  investInMerchantShop,
  MerchantLocationId,
  MerchantCatalogItem,
  HouseInteriorSlotId,
  MERCHANT_CATALOG_ITEMS,
} from './game/cerriaMerchantPricing';
import {
  CAFE_ITEM_CONSUME_DURATION_MS,
  CAFE_MENU_ITEMS,
  CAFE_SHIFT_MAX_ORDERS,
  advanceCafeConsumerState,
  applyPlayerXpGain,
  computeLevelProgress,
  createInitialCafeConsumerState,
  createInitialCafeWorkShiftState,
  getCafeConsumerRemainingSummary,
  joinCafeWorkShiftQueue,
  leaveCafeWorkShiftQueue,
  purchaseCafeMenuItem,
  purchaseCafeOrderBatch,
  serveActiveCafeOrder,
  stepOtherActiveCafeWorkerServe,
  toggleSimulatedOtherCafeWorker,
  type CafeBatchOrderEntry,
  type CafeConsumerQueueState,
  type CafeMenuItemSpec,
  type CafeWorkShiftState,
} from './game/cerriaCafeRules';
import { CafeMenuItemArtwork } from './components/GlasshouseCafeMenuArtwork';
import {
  CafeOrderNotificationBellButton,
  CafeOrderSlideBanner,
  CafeWorkShiftBottomDock,
  GlasshouseCafeAtmModal,
  GlasshouseCafeOrderModal,
  GlasshouseCafeOrderNotificationModal,
  GlasshouseCafePrepModal,
  GlasshouseCafeRotaModal,
  XpGainCelebrationBanner,
  type UnifiedBottomDockActionMode,
} from './components/GlasshouseCafeModal';
import {
  PinAnchoredInteractionMenu,
  type PinAnchoredMenuItem,
} from './components/PinAnchoredInteractionMenu';
const GlasshouseCafeSlotModal = lazyDeferredModal(
  () => import('./components/GlasshouseCafeSlotModal'),
  'GlasshouseCafeSlotModal',
  (p) => Boolean(p.isOpen),
);
const CoinGeckoRwaPavilionModal = lazyDeferredModal(
  () => import('./components/CoinGeckoRwaPavilionModal'),
  'CoinGeckoRwaPavilionModal',
  (p) => Boolean(p.isOpen),
);
const SolanaFlagshipStoreModal = lazyDeferredModal(
  () => import('./components/SolanaFlagshipStoreModal'),
  'SolanaFlagshipStoreModal',
  (p) => Boolean(p.isOpen),
);
const WhatsNewReadMeModal = lazyDeferredModal(
  () => import('./components/WhatsNewReadMeModal'),
  'WhatsNewReadMeModal',
  (p) => Boolean(p.isOpen),
);
import type { ArcadeSlotEvaluation } from './game/cerriaArcadeSlots';
const DailyMissionsModal = lazyDeferredModal(
  () => import('./components/DailyMissionsModal'),
  'DailyMissionsModal',
  (p) => Boolean(p.isOpen),
);
import {
  claimAllReadyMissions,
  claimDailyAllClearBonus,
  claimDailyMissionReward,
  createInitialDailyMissionsState,
  DAILY_MISSIONS_CATALOG,
  getDailyMissionsStorageKey,
  getLocalDailyDateKey,
  recordDailyMissionProgress,
  sanitizeDailyMissionsState,
  summarizeDailyMissions,
  type DailyMissionCategory,
  type DailyMissionId,
  type DailyMissionsState,
} from './game/cerriaDailyMissions';
import {
  getNpcClosenessBand,
  loadNpcClosenessStore,
  npcIdToCitizenId,
  recordNpcConversation,
  recordNpcMerchantPurchase,
  resolveNpcId,
  saveNpcClosenessStore,
  type MerchantPurchaseCurrency,
  type NpcClosenessStore,
  type NpcId,
} from './game/npcClosenessEngine';
import {
  CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS,
  filterGiftPickerItems,
  getGiftCatalogItem,
  isGiftPickerEligibleItem,
  loadNpcTreasuryStore,
  recordNpcTreasuryGift,
  saveNpcTreasuryStore,
  type GiftItemInput,
  type NpcTreasuryStore,
} from './game/npcGiftEngine';
import { NpcDockGiftModal } from './components/NpcDockGiftModal';
import {
  getNpcPersona,
  type NpcEmotionTag,
} from './game/npcPersonaRegistry';
import { ensureAllNpcPersonasRegistered } from './game/personas/index';
import {
  DOCK_SEEN_LABELS_STORAGE_KEY,
  TOGETHERNESS_ACTION_LABELS,
  advancePendingChipOtherTurn,
  createEmptyNpcPacingStore,
  createPendingDockChip,
  isLikelyIndonesianChatInput,
  isPairedTargetStillInProximity,
  isPendingDockChipExpired,
  recordCompletedCategorySession,
  resolveLiveNpcTargetEntity,
  type NpcPacingStore,
  type PairedPoseCategory,
  type PendingDockChip,
  type TogethernessActionCategory,
} from './game/npcTogethernessRegistry';
import { appendNpcChatTurns, loadNpcChatTranscript } from './game/npcChatHistoryStore';
import {
  EMPTY_NPC_TOGETHERNESS_STATE,
  NPC_TOGETHERNESS_STATE_EVENT,
  dispatchNpcTogethernessCommand,
  startNpcPairPose,
  startNpcRideTogether,
  startNpcWalkTogether,
  type NpcTogethernessStateSnapshot,
} from './game/npcTogetherness';
import {
  canStartDirectPairedPoseForTarget,
  evaluateNpcGiftSubmission,
  evaluatePairedPoseRequest,
  evaluateTogethernessInvitation,
} from './game/npcTogethernessSession';
const QaDirectorDrawer: ComponentType<
  ComponentProps<typeof import('./components/QaDirectorDrawer').QaDirectorDrawer>
> = import.meta.env.DEV
  ? lazyNamedModal(
      () => import('./components/QaDirectorDrawer'),
      'QaDirectorDrawer',
    )
  : () => null;
import {
  NPC_PROACTIVE_TOPIC_EVENT,
  QA_DIRECTOR_TELEMETRY_EVENT,
  advanceQaCitizenJobOneStep,
  applyQaClosenessPreset,
  applyQaDailyMissionMutation,
  applyQaShopBillboardPreset,
  applyQaShopLotStateMutation,
  applyQaShopPlaceBuilding,
  buildQaPreviewMinigameSession,
  cloneDailyMissionsState,
  cloneLotRentalStore,
  cloneNpcClosenessStore,
  createInitialQaDirectorState,
  dispatchNpcEmotionReaction,
  dispatchQaArenaCommand,
  isQaDirectorAvailable,
  resolveQaEffectiveIds,
  resolveQaNextJobObjectiveTarget,
  simulateQaAbsenceDecay,
  type QaArenaTelemetrySnapshot,
  type QaBillboardTestPreset,
  type QaDailyMissionAction,
  type QaDirectorState,
  type QaShopLeaseStatePreset,
} from './game/qaDirectorMode';
import { resolveApiUrl } from './lib/apiUrl';
import {
  computeSolanaMarketMood,
  fetchSolanaEcosystemMarkets,
  fetchSolanaSimplePrices,
  type SolanaMarketMood,
} from './lib/coingecko';
import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  LAMPORTS_PER_SOL,
  SOLANA_CONFIG,
  base64ToBytes,
  buildJupiterSwap,
  buildSolanaTransferAndMemoTx,
  computeRespitePerSol,
  connectExternalSolanaWallet,
  detectInstalledSolanaWallets,
  disconnectExternalSolanaWallet,
  fetchSolanaBalances,
  formatShortSolanaAddress,
  getActiveSolanaWalletRecord,
  getSolscanTxUrl,
  isValidSolanaAddress,
  normalizeSolanaAddress,
  respiteToLamports,
  respiteToUsd,
  sameSolanaAddress,
  saveActiveSolanaWalletRecord,
  signAndSendTransactionWithExternalSolanaWallet,
  solToLamports,
  verifySolanaTxOnServer,
} from './lib/solanaClient';
import type {
  SolanaCluster,
  SolanaPrivyChainId,
  SolanaWalletSource,
} from './lib/solanaTypes';
import {
  claimAndRemoveCollectionPassListingFromSupabase,
  creditSellerRespiteInSupabase,
  fetchAuthoritativePlayerRespiteFromSupabase,
  fetchBasePlotsFromSupabase,
  fetchCollectionPassMarketplaceListingsFromSupabase,
  fetchFishMarketplaceListingsFromSupabase,
  fetchFishNftMarketSalesStats,
  fetchGamepassNftLedgerFromSupabase,
  fetchHouseInteriorFromSupabase,
  fetchMarketTransactionsFromSupabase,
  fetchNpcMerchantsFromSupabase,
  fetchNpcTreasuryLedgerFromSupabase,
  saveNpcTreasuryLedgerToSupabase,
  fetchOrCreatePlayerProfile,
  fetchPlayerProfileByEmail,
  broadcastSocialChatMessage,
  fetchRecentSocialMessages,
  insertSocialMessageToSupabase,
  createLetterForAccount,
  fetchLettersForAccount,
  updateLetterDecision,
  logMarketTransactionToSupabase,
  signInWithSupabaseGoogle,
  signOutSupabaseAuth,
  subscribeToMarketTransactions,
  subscribeToSocialMessagesRealtime,
  unsubscribeSocialMessagesRealtime,
  subscribeToSupabaseAuthUser,
  syncBasePlotToSupabase,
  syncCollectionPassMarketplaceListingsToSupabase,
  syncFishMarketplaceListingsToSupabase,
  syncHouseInteriorToSupabase,
  syncNpcMerchantToSupabase,
  syncPlayerBalancesToSupabase,
  checkUsernameAvailabilityInSupabase,
  type DbMarketTransactionRow,
  type DbPropertyListingRow,
  type FishNftMarketSalesStats,
  type WorldMultiplayerPairedPoseEvent,
  type WorldMultiplayerRidePillionEvent,
  type WorldMultiplayerFriendSignalEvent,
  type CerriaLetter,
  supabase,
} from './lib/supabaseClient';
import {
  attachPlayerPersistenceSyncListeners,
  CAUGHT_FISH_HYDRATED_EVENT,
  clearAccountScopedLocalCaches,
  hydratePlayerPersistenceFromSupabase,
  PROFILE_PERSISTENCE_DIRTY_EVENT,
} from './lib/playerPersistenceBridge';
import {
  MIN_USERNAME_LENGTH,
  MAX_USERNAME_LENGTH,
  clampUsernameDisplay,
  deriveDefaultShortUsername,
  sanitizeUsernameDraft,
  validateUsernameFormat,
} from './lib/usernameRules';
import {
  CITY_FEED_UPDATED_EVENT,
  fetchCityFeedPosts,
  readCachedCityFeedPosts,
  type CityFeedPost,
} from './lib/cityFeedService';
import {
  canConfirmPendingTx,
  createPendingWalletTxItem,
  formatPendingTxSummary,
  isPendingTxExpired,
  type LocalTxConfirmRequest,
  type PendingWalletTxItem,
} from './lib/pendingWalletTxQueue';
import {
  buildPhoneHomeBannerAlert,
  pickLatestFollowedCityFeedPost,
} from './lib/phoneHomeCityNews';
import {
  FISHING_MANUAL_RECAST_COOLDOWN_MS,
  canStartManualFishingCast,
  detectNearbyFishingWaterZone,
  isFishingControlKeyCode,
  isFishingManualCastKeyCode,
  rollRandomCaughtFish,
  createShorelineBiteSchedule,
  createShorelineMinigameState,
  stepShorelineMinigame,
  type CaughtFishItem,
  type FishNftMarketplaceListing,
  type FishingPhaseState,
  type ShorelineBiteSchedule,
  type ShorelineMinigameState,
} from './game/cerriaFishingMarket';
import { detectHiddenForestFishingWater } from './game/cerriaHiddenForestRules';
import {
  UrbanScooterShowroomModal,
  getOrRenderScooterPortraitUrl,
} from './components/UrbanScooterShowroomModal';
const FashionBoutiqueModal = lazyDeferredModal(
  () => import('./components/FashionBoutiqueModal'),
  'FashionBoutiqueModal',
  (p) => Boolean(p.isOpen),
);
const WardrobeStudioModal = lazyDeferredModal(
  () => import('./components/WardrobeStudioModal'),
  'WardrobeStudioModal',
  (p) => Boolean(p.isOpen),
);
import {
  FASHION_APPAREL_CATALOG_ITEMS,
  type FashionApparelCatalogItem,
  getEquippedTorsoStorageKey,
  getOwnedApparelStorageKey,
} from './game/cerriaFashionKioskRules';
import {
  DEFAULT_WARDROBE_ANIM_SET_ID,
  EMPTY_WARDROBE_DRAFT,
  WARDROBE_STUDIO_ITEMS,
  convertWardrobeCerbuckPriceToCercoin,
  enforcePublicModestyOnDraft,
  getWardrobeCatalogItemById,
  getWardrobeDraftStorageKey,
  getOwnedPairedAnimationItems,
  getOwnedQuickPoseActionItems,
  isWardrobeItemCompatibleWithGender,
  loadExternalWardrobeCatalogs,
  purchaseWardrobeCatalogItem,
  resolveWardrobeDraftAnimStyle,
  resolveWardrobeDraftBodyShape,
  resolveWardrobeDraftFaceCustomization,
  resolveWardrobeDraftToModularOutfitUrls,
  sanitizeDraftToOwnedOnly,
  type WardrobeCatalogItem,
  type WardrobeOutfitDraft,
} from './game/cerriaWardrobeStudioRules';
import type { CasinoTab } from './components/GrandCasinoModal';
const GrandCasinoModal = lazyDeferredModal(
  () => import('./components/GrandCasinoModal'),
  'GrandCasinoModal',
  (p) => Boolean(p.isOpen),
);
import type { CasinoSlotGameVariant } from './game/cerriaGrandCasinoRules';
import type { RealEstateCatalogTabId } from './components/RealEstateCatalogModal';
const RealEstateCatalogModal = lazyDeferredModal(
  () => import('./components/RealEstateCatalogModal'),
  'RealEstateCatalogModal',
  (p) => Boolean(p.isOpen),
);
import {
  URBAN_SCOOTER_CATALOG_ITEMS,
  type UrbanScooterCatalogItem,
  type UrbanScooterKind,
} from './game/cerriaUrbanScooterRules';
import { HudAudioVolumeControl } from './components/HudAudioVolumeControl';
import { HudBottomAvatarDock } from './components/HudBottomAvatarDock';
import {
  HANA_BOTTOM_DOCK_TOUR_STEPS,
  HANA_SMARTPHONE_TOUR_STEPS,
  HANA_WELCOME_TOUR_STEPS,
  HanaOnboardingTourOverlay,
  hasCompletedHanaOnboardingTour,
  markHanaOnboardingTourCompleted,
  resetHanaOnboardingTourCompleted,
  type HanaOnboardingTourPhase,
} from './components/HanaOnboardingTourOverlay';
import { HanaDistrictFlyoverOverlay } from './components/HanaDistrictFlyoverOverlay';
import {
  DISTRICT_NARRATION_SHOP_CATALOG_PREVIEW_SEC,
  DISTRICT_NARRATION_STOREFRONT_PREVIEW_SEC,
  type DistrictFlyoverInteractivePhase,
} from './game/cerriaDistrictFlyover';
import { KaiSmartphoneCallOverlay } from './components/KaiSmartphoneCallOverlay';
import {
  CerriaAnnouncementBanner,
  CerriaMaintenanceOverlay,
  LiveOpsAdminModal,
} from './components/LiveOpsAdminModal';
import {
  EntryScreenInfoButtons,
  EntryScreenInfoModal,
  type EntryInfoPanelId,
} from './components/EntryScreenInfoModals';
import {
  DEFAULT_LIVE_OPS_CONFIG,
  fetchLiveOpsConfig,
  filterStoreItemsByLiveOps,
  type CerriaLiveOpsConfig,
} from './lib/liveOpsConfig';
import { HudWeatherAndTimeControl } from './components/HudWeatherAndTimeControl';
const CitySelfieCameraOverlay = lazyDeferredModal(
  () => import('./components/CitySelfieCameraOverlay'),
  'CitySelfieCameraOverlay',
  (p) => Boolean(p.isOpen),
);
import { useAdaptiveViewport } from './lib/useAdaptiveViewport';
import {
  SmartphoneOsModal,
  type SmartphoneAppId,
} from './components/SmartphoneOsModal';
const CityFeedModal = lazyDeferredModal(
  () => import('./components/CityFeedModal'),
  'CityFeedModal',
  (p) => Boolean(p.isOpen),
);
import { WorldChatTopFeed } from './components/WorldChatTopFeed';
import {
  WORLD_CHAT_HUD_TTL_MS,
  buildWorldChatTopFeedItems,
  isPublicChatMessageActive,
  shouldShowWorldChatTopFeed,
} from './lib/worldChatFeedHelper';
import {
  evaluateWeatherAndTimeState,
  formatClock24h,
  getWeatherControlConfig,
  hasExplicitWeatherQueryOverrides,
  lockWeatherForSoloTutorial,
  normalizeHours24,
  resolvePhaseFromHours,
  setVisualLightingOverride,
  setWeatherControlConfig,
  subscribeWeatherDisplaySync,
  syncWeatherToLiveWorldClock,
  type VisualLightingOverride,
} from './game/cerriaWeatherSystem';

const CERRIA_LIVE_WORLD_JOINED_PREFIX = 'cerria_live_world_joined_v1:';
function hasJoinedLiveWorld(accountKey: string): boolean {
  if (typeof window === 'undefined' || !accountKey) return false;
  try {
    return window.localStorage.getItem(`${CERRIA_LIVE_WORLD_JOINED_PREFIX}${accountKey}`) === '1';
  } catch {
    return false;
  }
}
function markJoinedLiveWorld(accountKey: string): void {
  if (typeof window === 'undefined' || !accountKey) return;
  try {
    window.localStorage.setItem(`${CERRIA_LIVE_WORLD_JOINED_PREFIX}${accountKey}`, '1');
  } catch {
    // ignore storage errors
  }
}
import {
  clampAudioVolumePct,
  computeChannelStateAfterSliderChange,
  computeChannelStateAfterToggleMute,
} from './game/cerriaRealEstateKioskRules';

const INITIAL_HUD: HudSnapshot = {
  hp: PLAYER_WARZONE_MAX_HP,
  maxHp: PLAYER_WARZONE_MAX_HP,
  score: 0,
  gold: 0,
  bestScore: 0,
  speedKmh: 0,
  isBoosting: false,
  isGrabMode: false,
  grabbedPropName: null,
  collectedItems: [],
  powerCoreActivated: false,
  enemiesDefeated: 0,
  totalEnemies: 4,
  lightingPreset: 'day',
  cameraFovMode: 'webgl35',
  outcome: null,
  clearTimeSec: 0,
  controlMode: 'buddy',
  activeClass: 'Infuntry',
  equippedWeapon: 'Unarmed (Fists)',
  ammo: 0,
  carryingCrate: 'none',
  tankStoredCrates: 0,
  padSlots: ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
  padHologramColors: ['red', 'empty', 'empty', 'empty', 'red', 'empty', 'empty', 'empty'],
  activePriorityRecipe: 'buddy_infantry',
  buildQueue: ['buddy_infantry'],
  padShape: 'Empty',
  padOutputName: 'Empty Pad',
  padIsMerged: false,
  padIsSuper: false,
  buildOrder: '1x1x2',
  buildOrderLabel: 'Infantry Buddy',
  buildOrderTargetCrates: 2,
  baseBuildingLevel: 1,
  commandCenterLevel: 1,
  commandCenterRadarActive: false,
  commandCenterRadarCoveragePct: 45,
  baseBuildingHp: 400,
  baseBuildingMaxHp: 400,
  baseFenceLevel: 1,
  baseFenceHp: 260,
  baseFenceMaxHp: 260,
  baseHasParkingBay: true,
  baseHasHelipad: true,
  isNearKiosk: false,
  kioskStatusMessage: null,
  teamCommand: 'HARVEST',
  alliedCerriaCount: 1,
  personalSquadCount: 1,
  personalSquadMax: 4,
  personalSquadClasses: ['Infuntry'],
  activePersonalBuddyIndex: 0,
  blueHumanCount: 1,
  blueAiCommanderCount: 0,
  redHumanCount: 0,
  redAiCommanderCount: 0,
  skyshieldBuiltCount: 0,
  blueBaseHp: 2000,
  redBaseHp: 2000,
  contextHint: 'WASD Run · [E] Grab Crate · [Q] Pattern 1x1x2 · [F] Craft',
  radarDots: [],
  floatingPrompts: [],
  editorObjectCount: 19,
  editorCursorX: 0,
  editorCursorZ: 0,
  editorRotDeg: 0,
  editorScale: 1.0,
  nuclearStrikePhase: 'idle',
  nuclearTargetCoords: { x: 0, z: 18 },
  hasDeployedNuclearLauncher: false,
  hudWeaponBadges: [],
  particlePoolActive: 0,
  particlePoolCapacity: 128,
  particleTotalSpawns: 0,
  playerTeam: 'blue',
  isInsideLobbySafezone: true,
  isNearLobbyTramReturnPad: false,
  nearWalletConnected: false,
  nearWalletId: null,
  nearHasGamepassNft: false,
  nearGamepassTokenId: null,
  nearClaimedTeam: null,
  nearClaimedPlotIndex: null,
  nearActiveHarvesterSubAccounts: [],
  nearSessionStatusBanner: '',
  nearKioskPlotTeam: null,
  nearKioskPlotIndex: null,
  nearKioskIsEmptyPlot: false,
  activeBluePlotIndices: [0],
  activeRedPlotIndices: [],
  playerWarzoneLives: PLAYER_WARZONE_MAX_LIVES,
  playerWarzoneMaxLives: PLAYER_WARZONE_MAX_LIVES,
  harvesterContractStage: 'STANDBY',
  harvesterContractLabel: 'STANDBY (WAIT CONTRACT)',
  hasActiveBuildContract: false,
  isNearLobbyGoldExchange: false,
  lobbyGoldExchangeOwnedItems: [],
  blueOnlinePopulation: 1,
  redOnlinePopulation: 0,
  maxOnlinePerTeam: 10,
  blueOnlineLabel: 'BLUE 1/10 ONLINE',
  redOnlineLabel: 'RED 0/10 ONLINE',
  worldMode: 'lobby',
  cityArenaMode: 'safezone',
  safezonePlotAccessMode: 'PUBLIC',
  safezoneAllowedFriends: [],
  safezonePlotOwnerId: null,
};

const HOUSE_OWNERSHIP_PRICE_RESPITE = 100;
const FALLBACK_SOL_USD_PRICE = DEFAULT_FALLBACK_SOL_USD;

interface LocalCitizenPassLedger {
  tokenId: string;
  ownerNearAccount: string;
  subAccountId: string;
  network: SolanaCluster;
  treasuryRespite: number;
  totalEarnedRespite: number;
  totalPaidOutRespite: number;
  pendingPayoutRespite: number;
  activeAccessKey: string;
  revokedAccessKeys: string[];
  lastTransferTxHash: string;
  ownershipHistory: Array<{
    fromAccount: string;
    toAccount: string;
    txHash: string;
    timestampIso: string;
    settledPayoutRespite: number;
    transferredTreasuryRespite: number;
  }>;
}

interface LocalDeedLedgerView {
  token_id: string;
  sub_account_id: string;
  pending_payout_respite: string;
  total_earned_respite: string;
  total_paid_out_respite: string;
  key_epoch: number;
  ownership_history: Array<{
    from_account: string;
    to_account: string;
    tx_hash: string;
    timestamp_ms: number;
    settled_payout_respite: string;
    transferred_treasury_respite: string;
    new_key_epoch: number;
  }>;
}

const EMPTY_CITIZEN_PASS_LEDGER: LocalCitizenPassLedger = {
  tokenId: '',
  ownerNearAccount: '',
  subAccountId: '',
  network: SOLANA_CONFIG.cluster,
  treasuryRespite: 0,
  totalEarnedRespite: 0,
  totalPaidOutRespite: 0,
  pendingPayoutRespite: 0,
  activeAccessKey: '',
  revokedAccessKeys: [],
  lastTransferTxHash: '',
  ownershipHistory: [],
};

// Legacy hardcoded unlock flag stays false so real persisted player saves are never polluted.
// Dev QA preview unlocking is handled non-destructively in memory by QaDirectorMode.
const QA_UNLOCK_ALL_PURCHASABLE_ITEMS = false;
const QA_ALL_UNLOCKED_APPAREL_IDS: readonly string[] = Array.from(
  new Set([
    ...WARDROBE_STUDIO_ITEMS.map((item) => item.id),
    ...FASHION_APPAREL_CATALOG_ITEMS.map((item) => item.id),
  ]),
);
const QA_ALL_UNLOCKED_SCOOTER_IDS: readonly string[] = URBAN_SCOOTER_CATALOG_ITEMS.map(
  (item) => item.id,
);
const QA_ALL_UNLOCKED_MERCHANT_IDS: readonly string[] = MERCHANT_CATALOG_ITEMS.map(
  (item) => item.id,
);
const QA_ALL_UNLOCKED_CAFE_FOOD_IDS: readonly string[] = [
  ...CENTRAL_PLAZA_SPECIAL_GIFT_ITEMS.map((item) => item.id),
  ...CAFE_MENU_ITEMS.map((item) => item.id),
];

/** localStorage key for the simulated shop-lot rental store (QC build). */
const LOT_RENTALS_STORAGE_KEY = 'bb_lot_rentals_v1';

/**
 * Loads the persisted simulated lot rental store. Falls back to an empty
 * store on any corruption (bad JSON, wrong version, rentals not an object),
 * and sweeps leases that expired past their grace period while away.
 */
function loadPersistedLotRentalStore(): LotRentalStore {
  if (typeof window === 'undefined') return createEmptyLotRentalStore();
  try {
    const raw = window.localStorage.getItem(LOT_RENTALS_STORAGE_KEY);
    if (!raw) return createEmptyLotRentalStore();
    const parsed = JSON.parse(raw) as Partial<LotRentalStore> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.rentalsByLotId ||
      typeof parsed.rentalsByLotId !== 'object' ||
      Array.isArray(parsed.rentalsByLotId)
    ) {
      return createEmptyLotRentalStore();
    }
    const store: LotRentalStore = {
      version: 1,
      rentalsByLotId: parsed.rentalsByLotId,
      returnedToMyThings: Array.isArray(parsed.returnedToMyThings)
        ? parsed.returnedToMyThings
        : [],
    };
    return sweepExpiredLotRentals(store, Date.now()).store;
  } catch {
    return createEmptyLotRentalStore();
  }
}

export default function App() {
  const adaptiveViewport = useAdaptiveViewport();
  const isCompactHudLayout =
    !adaptiveViewport.isDesktop || adaptiveViewport.isCompactHeight;

  const [gameState, setGameState] = useState<GameState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const isOAuthReturn =
        Boolean(params.get('account_id')) ||
        window.location.search.includes('privy_oauth_') ||
        window.sessionStorage.getItem('bb_pending_privy_google_login') === '1';
      if (
        params.get('skipOnboarding') === '1' ||
        params.get('fullmap') === '1' ||
        params.get('planeview') ||
        params.get('skyshieldview') ||
        params.get('buildingview') ||
        params.get('parkview') ||
        (params.get('world') && params.get('world') !== 'lobby') ||
        isOAuthReturn
      ) {
        return 'playing';
      }
    }
    return 'title';
  });

  const [playMode, setPlayMode] = useState<PlayMode>('sandbox');
  const [characterGender, setCharacterGender] = useState<'female' | 'male'>('male');
  const [onboardingStep, setOnboardingStep] = useState<
    | 'auth_choice'
    | 'fly_to_plaza'
    | 'guest_character_select'
    | 'subwallet_naming'
    | 'provisioning_subwallet'
    | 'entering_lobby'
    | 'completed'
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        if (window.localStorage.getItem('bb_storage_reset_nov2026_v2') !== '1') {
          window.localStorage.removeItem('bb_last_connected_wallet_id');
          window.localStorage.removeItem('bb_saved_wallet_profiles_v1');
          window.localStorage.removeItem('bb_wallet_by_google_email_v1');
          window.localStorage.removeItem('bb_connected_google_email');
          window.localStorage.setItem('bb_storage_reset_nov2026_v2', '1');
        }
      } catch {
        // ignore storage errors
      }
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('skipOnboarding') === '1' ||
        params.get('fullmap') === '1' ||
        params.get('planeview') ||
        params.get('skyshieldview') ||
        params.get('buildingview') ||
        params.get('parkview') ||
        (params.get('world') && params.get('world') !== 'lobby')
      ) {
        return 'completed';
      }
    }
    return 'auth_choice';
  });
  const [connectedExternalWalletId, setConnectedExternalWalletId] = useState<string>('');
  const [plazaFlyTargetMode, setPlazaFlyTargetMode] = useState<'character_select' | 'gameplay'>(
    'character_select',
  );
  const plazaFlySessionIdRef = useRef<number>(0);
  const pendingPlazaFlightRef = useRef<{
    sessionId: number;
    nextStep: 'guest_character_select' | 'completed';
  } | null>(null);
  const [playerDisplayName, setPlayerDisplayName] = useState<string>('');
  const [playerUid, setPlayerUid] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const activeRec = getActiveSolanaWalletRecord();
      if (activeRec && isValidSolanaAddress(activeRec.walletAddress)) {
        return activeRec.walletAddress;
      }
      const savedWallet = window.localStorage.getItem('bb_last_connected_wallet_id_v2');
      if (savedWallet && isValidSolanaAddress(savedWallet)) {
        return normalizeSolanaAddress(savedWallet);
      }
      if (savedWallet) {
        window.localStorage.removeItem('bb_last_connected_wallet_id_v2');
      }
    }
    return '';
  });
  const [isCustomGuestNameEdited, setIsCustomGuestNameEdited] = useState<boolean>(false);
  const [onboardingAuthMode, setOnboardingAuthMode] = useState<'guest' | 'wallet'>('guest');
  const [onboardingLoadingProgress, setOnboardingLoadingProgress] = useState<number>(0);
  const [subWalletHandleDraft, setSubWalletHandleDraft] = useState<string>('');
  const [subWalletAvailability, setSubWalletAvailability] = useState<{
    checking: boolean;
    validFormat: boolean;
    available: boolean;
    ownedByCurrentDevice: boolean;
    subAccountId: string;
    reason?: string;
  }>({
    checking: false,
    validFormat: false,
    available: false,
    ownedByCurrentDevice: false,
    subAccountId: '',
  });
  const [guestUsernameAvailability, setGuestUsernameAvailability] = useState<{
    checking: boolean;
    validFormat: boolean;
    available: boolean;
    reason?: string;
  }>({
    checking: false,
    validFormat: false,
    available: false,
  });
  const [subWalletProvisionStageLabel, setSubWalletProvisionStageLabel] = useState<string>(
    'Creating your player account...',
  );
  const [tutorialStage, setTutorialStage] = useState<'none' | 'go_to_hana'>('none');
  const [hanaWelcomeNearClaimed, setHanaWelcomeNearClaimed] = useState<boolean>(false);
  const [showWalletSwapGuide, setShowWalletSwapGuide] = useState<boolean>(false);
  const [hanaTourPhase, setHanaTourPhase] = useState<HanaOnboardingTourPhase>('none');
  const [hanaTourStepIdx, setHanaTourStepIdx] = useState<number>(0);
  const [isSoloTutorialSession, setIsSoloTutorialSession] = useState<boolean>(false);
  const isSoloTutorialSessionRef = useRef<boolean>(false);
  useEffect(() => {
    isSoloTutorialSessionRef.current = isSoloTutorialSession;
  }, [isSoloTutorialSession]);
  const onboardingAuthModeRef = useRef(onboardingAuthMode);
  useEffect(() => {
    onboardingAuthModeRef.current = onboardingAuthMode;
  }, [onboardingAuthMode]);
  const hanaWelcomeNearClaimedRef = useRef(hanaWelcomeNearClaimed);
  useEffect(() => {
    hanaWelcomeNearClaimedRef.current = hanaWelcomeNearClaimed;
  }, [hanaWelcomeNearClaimed]);
  const pendingSoloTutorialRef = useRef<boolean>(false);
  const visitedHanaInSoloTutorialRef = useRef<boolean>(false);
  const [liveWorldTransitionPhase, setLiveWorldTransitionPhase] = useState<'idle' | 'connecting'>(
    'idle',
  );
  const [liveWorldTransitionProgress, setLiveWorldTransitionProgress] = useState<number>(0);
  const liveWorldTransitionTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (liveWorldTransitionTimerRef.current !== null) {
        window.clearTimeout(liveWorldTransitionTimerRef.current);
      }
    };
  }, []);

  // Live-Ops Remote Config (Maintenance Mode, Announcement Banner, Catalog Visibility)
  const [liveOpsConfig, setLiveOpsConfig] = useState<CerriaLiveOpsConfig>(DEFAULT_LIVE_OPS_CONFIG);
  const [activeEntryInfoPanel, setActiveEntryInfoPanel] = useState<EntryInfoPanelId | null>(null);
  useEffect(() => {
    if (gameState !== 'title') {
      setActiveEntryInfoPanel(null);
    }
  }, [gameState]);
  const [isRetryingMaintenance, setIsRetryingMaintenance] = useState(false);
  const [dismissedAnnouncementText, setDismissedAnnouncementText] = useState('');
  const [isLiveOpsAdminOpen, setIsLiveOpsAdminOpen] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let wantsAdmin = false;
    try {
      wantsAdmin = new URLSearchParams(window.location.search).get('admin') === '1';
    } catch {
      wantsAdmin = false;
    }
    const sb = supabase;
    if (!wantsAdmin || !sb) return;

    let cancelled = false;
    const verifyAdminAccess = async (accessToken?: string) => {
      if (!accessToken) {
        if (!cancelled) setIsLiveOpsAdminOpen(false);
        return;
      }
      try {
        const resp = await fetch('/api/live-ops?checkAdmin=1', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) return;
        const data = (await resp.json().catch(() => null)) as { isAdmin?: boolean } | null;
        if (!cancelled) {
          setIsLiveOpsAdminOpen(Boolean(data?.isAdmin));
        }
      } catch {
        if (!cancelled) setIsLiveOpsAdminOpen(false);
      }
    };

    void sb.auth.getSession().then(({ data }) => {
      void verifyAdminAccess(data.session?.access_token);
    });

    const { data: authSub } = sb.auth.onAuthStateChange((_event, session) => {
      void verifyAdminAccess(session?.access_token);
    });

    return () => {
      cancelled = true;
      authSub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadLiveOps = async () => {
      const cfg = await fetchLiveOpsConfig();
      if (active) setLiveOpsConfig(cfg);
    };
    void loadLiveOps();
    const pollId = window.setInterval(() => {
      void loadLiveOps();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, []);
  // Onboarding spotlight: after the starter claim AND the first SOL -> RESPITE
  // swap, the MISSIONS button pulses until the player opens Daily Missions
  // once — Hana covers claim + exchange, the missions carry the rest.
  const [onboardingSwapDone, setOnboardingSwapDone] = useState<boolean>(false);
  const [onboardingMissionsSeen, setOnboardingMissionsSeen] = useState<boolean>(false);
  const [hanaPitchOrigin, setHanaPitchOrigin] = useState<'kiosk' | 'browse' | null>(null);
  const [pendingPitchKioskStation, setPendingPitchKioskStation] =
    useState<CityTransitStationId>('central_plaza');
  const [preloadProgress, setPreloadProgress] = useState<number>(0);
  const [isPreloadComplete, setIsPreloadComplete] = useState<boolean>(false);
  const preloadTrackerRef = useRef<PreloadProgressInput>({
    modelsLoaded: 0,
    modelsTotal: CRITICAL_3D_ASSET_COUNT,
    imagesLoaded: 0,
    imagesTotal: CRITICAL_UI_IMAGE_URLS.length,
    audioLoaded: 0,
    audioTotal: CRITICAL_AUDIO_ASSET_COUNT,
    sceneWarmupComplete: false,
  });

  const syncPreloadProgressState = useCallback(() => {
    const { percent, isComplete } = computeUnifiedPreloadProgress(preloadTrackerRef.current);
    setPreloadProgress((prev) => Math.max(prev, percent));
    if (isComplete) {
      setIsPreloadComplete(true);
      if (typeof document !== 'undefined') {
        document.body.dataset.preloadComplete = 'true';
      }
    }
  }, []);

  const handlePreloadSceneReady = useCallback(() => {
    preloadTrackerRef.current.sceneWarmupComplete = true;
    syncPreloadProgressState();
  }, [syncPreloadProgressState]);

  useEffect(() => {
    let mounted = true;
    if (typeof document !== 'undefined') {
      document.body.dataset.preloadComplete = 'false';
    }

    const unsubscribe3d = subscribeBlitz3dAssetProgress((loaded, total) => {
      if (!mounted) return;
      preloadTrackerRef.current.modelsLoaded = loaded;
      preloadTrackerRef.current.modelsTotal = total;
      syncPreloadProgressState();
    });

    void preloadAllUiAndKioskImages((loaded, total) => {
      if (!mounted) return;
      preloadTrackerRef.current.imagesLoaded = loaded;
      preloadTrackerRef.current.imagesTotal = total;
      syncPreloadProgressState();
    });

    void soundEngine.preloadAllAudioAssets((loaded, total) => {
      if (!mounted) return;
      preloadTrackerRef.current.audioLoaded = loaded;
      preloadTrackerRef.current.audioTotal = total;
      syncPreloadProgressState();
    });

    return () => {
      mounted = false;
      unsubscribe3d();
    };
  }, [syncPreloadProgressState]);

  useEffect(() => {
    if (!isPreloadComplete) return;
    void import('./components/CityTransitKioskModal');
  }, [isPreloadComplete]);

  // Idle-warm the Wardrobe Studio once the boot preload gate has passed (never
  // during boot, so it cannot delay gameplay): fetch its lazy chunk, decode its
  // backdrop photo, and start the external catalog fetch so opening the studio
  // no longer pays all three costs serially at click time. Every leg dedupes
  // with the open-time path — import() resolves the same chunk the lazy modal
  // will request, the image preloader caches per URL, and
  // loadExternalWardrobeCatalogs() returns one shared in-flight promise — so
  // opening the studio mid-preload reuses this work instead of refetching.
  // Preload & decode the lightweight WebP Wardrobe backdrop immediately on mount so it is
  // already in GPU/memory cache before the player even enters the city or opens Wardrobe.
  useEffect(() => {
    void preloadAndDecodeSingleImage(wardrobeStudioBackdropUrl);
  }, []);

  useEffect(() => {
    if (!isPreloadComplete) return;
    void import('./components/WardrobeStudioModal');
    void preloadAndDecodeSingleImage(wardrobeStudioBackdropUrl);
    void loadExternalWardrobeCatalogs();
    // Prefetch the Shop Catalog modal chunk during idle time so opening any store has zero chunk stall.
    const idleTimer = window.setTimeout(() => {
      void import('./components/ShopStorefrontTabletModal');
    }, 900);
    return () => window.clearTimeout(idleTimer);
  }, [isPreloadComplete]);
  const [walletConnectInput, setWalletConnectInput] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('bb_connected_google_email_v2') || '';
    }
    return '';
  });
  const [connectedGoogleEmail, setConnectedGoogleEmail] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('bb_connected_google_email_v2') || '';
    }
    return '';
  });
  const [walletClusterChoice] = useState<SolanaCluster>(SOLANA_CONFIG.cluster);
  const [activeWalletSource, setActiveWalletSource] = useState<SolanaWalletSource | null>(() => {
    const rec = getActiveSolanaWalletRecord();
    if (!rec) return null;
    if (rec.providerKind === 'privy_embedded') return 'privy_embedded';
    if (rec.providerKind === 'read_only') return 'read_only';
    return 'external_wallet_standard';
  });
  const [usdcBalance, setUsdcBalance] = useState<number>(0);
  const [liveSolUsdPrice, setLiveSolUsdPrice] = useState<number>(FALLBACK_SOL_USD_PRICE);
  const [solanaMarketMood, setSolanaMarketMood] = useState<SolanaMarketMood>({
    label: 'Calm',
    avgChange24h: 0,
    tone: 'sky',
  });
  const solanaMarketMoodRef = useRef<SolanaMarketMood>(solanaMarketMood);
  solanaMarketMoodRef.current = solanaMarketMood;
  const lastSwapRewardAtRef = useRef<number>(0);
  const [dexInitialToken, setDexInitialToken] = useState<{
    mint: string;
    pool?: string | null;
  } | null>(null);
  const [dexInitialTabState, setDexInitialTabState] = useState<{
    topTab?: DexTopTab | null;
    section?: CerriaMarketplaceSectionId | null;
  } | null>(null);
  const [collectionPassListings, setCollectionPassListings] = useState<
    CollectionPassMarketListing[]
  >(() => readCollectionPassMarketListings());
  const [isVerifyingSolanaWallet, setIsVerifyingSolanaWallet] = useState<boolean>(false);
  const [isOpeningExternalSolanaWallet, setIsOpeningExternalSolanaWallet] = useState<boolean>(false);
  const [walletConnectError, setWalletConnectError] = useState<string | null>(null);
  const [, setWalletUsernameDraft] = useState<string>('Cerria Citizen');
  const [respiteTransferRecipient, setRespiteTransferRecipient] = useState<string>('');
  const [respiteTransferAmount, setRespiteTransferAmount] = useState<string>('0.01');
  const [respiteTransferNote, setRespiteTransferNote] = useState<string>('');
  const [respiteTransferStatus, setRespiteTransferStatus] = useState<{
    type: 'success' | 'error';
    text: string;
    txHash?: string;
  } | null>(null);
  const [savedWalletSummary, setSavedWalletSummary] = useState<{
    walletId: string;
    displayName: string;
    gender: 'male' | 'female';
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const lastId = normalizeSolanaAddress(
        window.localStorage.getItem('bb_last_connected_wallet_id_v2'),
      );
      const rawMap = window.localStorage.getItem('bb_saved_wallet_profiles_v2');
      if (!lastId || !rawMap || !isValidSolanaAddress(lastId)) {
        return null;
      }
      const parsed = JSON.parse(rawMap) as Record<
        string,
        { displayName: string; gender: 'male' | 'female' }
      >;
      const entry = parsed[lastId] ?? parsed[lastId.toLowerCase()];
      if (!entry) return null;
      return {
        walletId: lastId,
        displayName: entry.displayName,
        gender: entry.gender,
      };
    } catch {
      return null;
    }
  });
  const guestNameInputRef = useRef<HTMLInputElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const hudRef = useRef<HudSnapshot>(INITIAL_HUD);
  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);
  const onboardingStepRef = useRef(onboardingStep);
  useEffect(() => {
    onboardingStepRef.current = onboardingStep;
  }, [onboardingStep]);
  const initialWeatherCfg = getWeatherControlConfig();
  const [lightingPreset, setLightingPreset] = useState<LightingPresetKey>(initialWeatherCfg.phase);
  const [visualLightingOverride, setVisualLightingOverrideState] = useState<VisualLightingOverride>(
    initialWeatherCfg.visualLightingOverride ?? 'auto',
  );
  const [timeOfDayHours, setTimeOfDayHours] = useState<number>(initialWeatherCfg.timeOfDayHours);
  const [weatherCondition, setWeatherCondition] = useState<WeatherConditionKey>(
    initialWeatherCfg.weatherCondition,
  );
  const [rainIntensityTier, setRainIntensityTier] = useState<RainIntensityTier>(
    initialWeatherCfg.rainIntensityTier,
  );
  const [autoTimeCycle, setAutoTimeCycle] = useState<boolean>(initialWeatherCfg.autoCycleEnabled);
  const [cityLightsScale, setCityLightsScale] = useState<number>(initialWeatherCfg.cityLightsScale);
  const [cameraFovMode, setCameraFovMode] = useState<'webgl35' | 'ortho18'>('webgl35');
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bb_sfx_muted_v1') === '1';
    } catch {
      return false;
    }
  });
  const [isMusicMuted, setIsMusicMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bb_music_muted_v1') === '1';
    } catch {
      return false;
    }
  });
  const [audioVolumePct, setAudioVolumePct] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('bb_sfx_vol_pct_v1');
      return saved !== null ? clampAudioVolumePct(Number(saved)) : 100;
    } catch {
      return 100;
    }
  });
  const [musicVolumePct, setMusicVolumePct] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('bb_music_vol_pct_v1');
      return saved !== null ? clampAudioVolumePct(Number(saved)) : 100;
    } catch {
      return 100;
    }
  });
  const lastNonZeroSfxPctRef = useRef<number>(audioVolumePct > 0 ? audioVolumePct : 80);
  const lastNonZeroMusicPctRef = useRef<number>(musicVolumePct > 0 ? musicVolumePct : 80);
  const [isKioskModalOpen, setIsKioskModalOpen] = useState<boolean>(false);
  const [activeSpecialModal, setActiveSpecialModal] = useState<
    'none' | 'npc_merchant' | 'house_interior'
  >('none');
  const activeSpecialModalRef = useRef(activeSpecialModal);
  activeSpecialModalRef.current = activeSpecialModal;
  const [isInsidePrivateHouse, setIsInsidePrivateHouse] = useState<boolean>(false);
  const [isInsideGlasshouseCafe, setIsInsideGlasshouseCafe] = useState<boolean>(false);
  const [isInsideGrandCasino, setIsInsideGrandCasino] = useState<boolean>(false);
  const [isInsideHiddenForest, setIsInsideHiddenForest] = useState<boolean>(false);
  const isInsideHiddenForestRef = useRef<boolean>(false);
  isInsideHiddenForestRef.current = isInsideHiddenForest;
  const [activeCafeModal, setActiveCafeModal] = useState<
    | 'none'
    | 'order'
    | 'atm'
    | 'arcade_slot'
    | 'rota'
    | 'order_notification'
    | 'prep_pastry'
    | 'prep_drink'
  >('none');
  const [unifiedBottomDockMode, setUnifiedBottomDockMode] =
    useState<UnifiedBottomDockActionMode>('none');
  const [isCafeRotaMenuExpanded, setIsCafeRotaMenuExpanded] = useState<boolean>(false);
  const [isCafeOrderSlideBannerVisible, setIsCafeOrderSlideBannerVisible] =
    useState<boolean>(false);
  const [hasUnreadCafeOrderNotif, setHasUnreadCafeOrderNotif] = useState<boolean>(false);
  const [cafeShiftRemainingSec, setCafeShiftRemainingSec] = useState<number>(120);
  const [playerTotalXp, setPlayerTotalXp] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('bb_player_total_xp_v1') || '0');
      return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
    } catch {
      return 0;
    }
  });
  const [cafeShiftState, setCafeShiftState] = useState<CafeWorkShiftState>(() =>
    createInitialCafeWorkShiftState(),
  );
  const isInsideGlasshouseCafeRef = useRef<boolean>(isInsideGlasshouseCafe);
  isInsideGlasshouseCafeRef.current = isInsideGlasshouseCafe;
  const [tariCafeOnboarding, setTariCafeOnboarding] = useState<{
    metInCafe: boolean;
    shiftCompleted: boolean;
    thankedAfterShift?: boolean;
  }>({ metInCafe: false, shiftCompleted: false, thankedAfterShift: false });
  const tariCafeOnboardingRef = useRef(tariCafeOnboarding);
  tariCafeOnboardingRef.current = tariCafeOnboarding;
  const persistTariCafeOnboarding = useCallback(
    (
      updater:
        | { metInCafe: boolean; shiftCompleted: boolean; thankedAfterShift?: boolean }
        | ((prev: {
            metInCafe: boolean;
            shiftCompleted: boolean;
            thankedAfterShift?: boolean;
          }) => {
            metInCafe: boolean;
            shiftCompleted: boolean;
            thankedAfterShift?: boolean;
          }),
    ) => {
      setTariCafeOnboarding((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        tariCafeOnboardingRef.current = next;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `bb_tari_cafe_onboarding_v1:${dailyMissionsAccountRef.current}`,
              JSON.stringify(next),
            );
          } catch {
            // ignore storage errors
          }
        }
        return next;
      });
    },
    [],
  );
  const [cafePrepStatus, setCafePrepStatus] = useState<{
    stage: 'preparing' | 'moving' | 'serving';
    itemName: string;
    category: 'drink' | 'pastry';
  } | null>(null);
  const cafePrepStatusRef = useRef<{
    stage: 'preparing' | 'moving' | 'serving';
    itemName: string;
    category: 'drink' | 'pastry';
  } | null>(null);
  cafePrepStatusRef.current = cafePrepStatus;
  const [cafeConsumerState, setCafeConsumerState] = useState<CafeConsumerQueueState>(() =>
    createInitialCafeConsumerState(),
  );
  const cafeConsumerStateRef = useRef<CafeConsumerQueueState>(cafeConsumerState);
  cafeConsumerStateRef.current = cafeConsumerState;
  const [cafeConsumerTickMs, setCafeConsumerTickMs] = useState<number>(() => Date.now());
  const [xpCelebrationBanner, setXpCelebrationBanner] = useState<{
    id: number;
    xpGained: number;
    leveledUpTo: number | null;
    label: string;
  } | null>(null);
  const xpBannerTimerRef = useRef<number | null>(null);
  const levelProgress = computeLevelProgress(playerTotalXp);
  const [merchantLocation, setMerchantLocation] = useState<MerchantLocationId>('lobby_cafe');
  const [npcOpenSeq, setNpcOpenSeq] = useState<number>(0);
  const [merchantSessionFirstMeet, setMerchantSessionFirstMeet] = useState<boolean>(false);
  const [citizenSessionFirstMeet, setCitizenSessionFirstMeet] = useState<boolean>(false);
  const [tariSessionShiftStage, setTariSessionShiftStage] = useState<TariShiftStage>('returning');
  const [rakaEcoCleanedBefore, setRakaEcoCleanedBefore] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('bb_eco_cleaned_v1') === '1';
    } catch {
      return false;
    }
  });
  const onNpcModalOpeningExpressDeliveryCheckRef = useRef<((citizenId: CitizenId) => void) | null>(
    null,
  );
  const openMerchantInChatSession = useCallback((loc: MerchantLocationId) => {
    const merchantCitizenId: CitizenId =
      loc === 'beach_house'
        ? 'npc_kai'
        : loc === 'central_plaza'
          ? 'city_plaza_nadia'
          : 'npc_hana';
    const merchantNpcId: NpcId =
      loc === 'beach_house' ? 'kai' : loc === 'central_plaza' ? 'nadia' : 'hana';
    setMerchantSessionFirstMeet(!hasMetNpcForWork(npcClosenessStoreRef.current, merchantNpcId));
    onNpcModalOpeningExpressDeliveryCheckRef.current?.(merchantCitizenId);
    activeSpecialModalRef.current = 'npc_merchant';
    setMerchantLocation(loc);
    setNpcOpenSeq((prev) => prev + 1);
    setIsCitizenDialogueOpen(false);
    setIsSocialChatModalOpen(false);
    setIsDailyMissionsModalOpen(false);
    setSocialChatText('');
    setActiveSpecialModal('npc_merchant');
    const talkSync = recordCitizenDailyTalk(citizenFriendshipStoreRef.current, merchantCitizenId);
    citizenFriendshipStoreRef.current = talkSync.store;
    setCitizenFriendshipStore(talkSync.store);
    saveCitizenFriendshipStore(talkSync.store);
  }, []);
  const [citizenFriendshipStore, setCitizenFriendshipStore] = useState<CitizenFriendshipStore>(() =>
    loadCitizenFriendshipStore(),
  );
  const citizenFriendshipStoreRef = useRef<CitizenFriendshipStore>(citizenFriendshipStore);
  useEffect(() => {
    citizenFriendshipStoreRef.current = citizenFriendshipStore;
  }, [citizenFriendshipStore]);
  const [isCitizenDialogueOpen, setIsCitizenDialogueOpen] = useState<boolean>(false);
  const [activeCitizenId, setActiveCitizenId] = useState<CitizenId | null>(null);
  const [citizenOpenSeq, setCitizenOpenSeq] = useState<number>(0);
  const [citizenInitialTab, setCitizenInitialTab] = useState<'sesi_chat' | 'gift' | 'directory'>('sesi_chat');
  const [citizenTalkedBonusJustAwarded, setCitizenTalkedBonusJustAwarded] =
    useState<boolean>(false);

  const activeCitizenProfile = getCitizenProfile(activeCitizenId);
  const isCitizenChatBarMode =
    isCitizenDialogueOpen &&
    hud.worldMode !== 'warzone' &&
    activeSpecialModal !== 'npc_merchant';
  const isAnyNpcChatBarMode =
    activeSpecialModal === 'npc_merchant' || isCitizenChatBarMode;
  const activeNpcChatBarLabel =
    activeSpecialModal === 'npc_merchant'
      ? merchantLocation === 'lobby_cafe'
        ? 'HANA'
        : merchantLocation === 'central_plaza'
          ? 'NADIA'
          : 'KAI'
      : (activeCitizenProfile?.name.toUpperCase() ?? 'CITIZEN');
  const activeNpcChatBarName =
    activeSpecialModal === 'npc_merchant'
      ? merchantLocation === 'lobby_cafe'
        ? 'Hana'
        : merchantLocation === 'central_plaza'
          ? 'Nadia'
          : 'Kai'
      : (activeCitizenProfile?.name ?? 'Citizen');

  // Auto-focus bottom chat input immediately whenever an NPC chat modal opens
  useEffect(() => {
    if (!isAnyNpcChatBarMode) return;
    const focusInput = () => {
      const inputEl = document.querySelector<HTMLInputElement>('[data-social-chat-input="true"]');
      inputEl?.focus();
    };
    const rafId = window.requestAnimationFrame(focusInput);
    const timerId = window.setTimeout(focusInput, 45);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isAnyNpcChatBarMode, activeCitizenId, citizenOpenSeq, merchantLocation]);

  const openCitizenDialogueForId = useCallback(
    (
      rawCitizenId: string | null | undefined,
      initialTab: 'sesi_chat' | 'gift' | 'directory' = 'sesi_chat',
    ) => {
      if (hudRef.current.worldMode === 'warzone') return;
      const canonical = resolveCanonicalCitizenId(rawCitizenId);
      if (!canonical) return;
      setIsKioskModalOpen(false);
      setIsTargetMenuExpanded(false);
      setIsProfileModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsFashionBoutiqueModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));

      if (canonical === 'city_plaza_nadia') {
        openMerchantInChatSession('central_plaza');
        return;
      }
      if (canonical === 'npc_kai') {
        openMerchantInChatSession('beach_house');
        return;
      }
      if (canonical === 'npc_hana') {
        openMerchantInChatSession('lobby_cafe');
        return;
      }

      onNpcModalOpeningExpressDeliveryCheckRef.current?.(canonical);

      const resolvedNamedCitizen = resolveNpcId(canonical);
      setCitizenSessionFirstMeet(
        Boolean(
          resolvedNamedCitizen &&
            !hasMetNpcForWork(npcClosenessStoreRef.current, resolvedNamedCitizen),
        ),
      );
      if (resolvedNamedCitizen === 'tari') {
        const shiftDone = tariCafeOnboardingRef.current.shiftCompleted;
        if (!shiftDone) {
          setTariSessionShiftStage(
            isInsideGlasshouseCafeRef.current ? 'before_shift_in_cafe' : 'before_shift_outside',
          );
        } else if (!tariCafeOnboardingRef.current.thankedAfterShift) {
          setTariSessionShiftStage('just_finished_shift');
          persistTariCafeOnboarding((prev) => ({ ...prev, thankedAfterShift: true }));
        } else {
          setTariSessionShiftStage('returning');
        }
      } else {
        setTariSessionShiftStage('returning');
      }

      if (canonical === 'citizen_tari' && isInsideGlasshouseCafeRef.current) {
        if (!tariCafeOnboardingRef.current.metInCafe) {
          persistTariCafeOnboarding((prev) => ({ ...prev, metInCafe: true }));
        }
      }

      const isTariClosenessLocked =
        canonical === 'citizen_tari' && !tariCafeOnboardingRef.current.shiftCompleted;
      if (!isTariClosenessLocked) {
        const talkRes = recordCitizenDailyTalk(citizenFriendshipStoreRef.current, canonical);
        citizenFriendshipStoreRef.current = talkRes.store;
        setCitizenFriendshipStore(talkRes.store);
        saveCitizenFriendshipStore(talkRes.store);
        setCitizenTalkedBonusJustAwarded(talkRes.awardedTodayBonus);
      } else {
        setCitizenTalkedBonusJustAwarded(false);
      }
      setActiveCitizenId(canonical);
      setCitizenInitialTab(initialTab);
      setCitizenOpenSeq((prev) => prev + 1);
      setIsCitizenDialogueOpen(true);
    },
    [openMerchantInChatSession, persistTariCafeOnboarding],
  );
  const dailyMissionsAccountKey =
    (hud.nearWalletId || playerUid || 'guest').trim().toLowerCase() || 'guest';
  const dailyMissionsAccountRef = useRef<string>(dailyMissionsAccountKey);
  dailyMissionsAccountRef.current = dailyMissionsAccountKey;

  const qaDirectorAvailable = isQaDirectorAvailable();
  const [qaDirectorState, setQaDirectorState] = useState<QaDirectorState>(() =>
    createInitialQaDirectorState(qaDirectorAvailable),
  );
  const qaDirectorStateRef = useRef<QaDirectorState>(qaDirectorState);
  qaDirectorStateRef.current = qaDirectorState;
  const qaFreeBuyActive =
    qaDirectorAvailable && qaDirectorState.enabled && qaDirectorState.freeBuyAndLotSim;
  const [qaTelemetry, setQaTelemetry] = useState<QaArenaTelemetrySnapshot | null>(null);

  const [npcClosenessStore, setNpcClosenessStore] = useState<NpcClosenessStore>(() => {
    ensureAllNpcPersonasRegistered();
    return loadNpcClosenessStore(dailyMissionsAccountKey);
  });
  const npcClosenessStoreRef = useRef<NpcClosenessStore>(npcClosenessStore);
  npcClosenessStoreRef.current = npcClosenessStore;
  const realNpcClosenessSnapshotRef = useRef<NpcClosenessStore>(
    cloneNpcClosenessStore(npcClosenessStore),
  );
  const qaClosenessDirtyRef = useRef<boolean>(false);

  const [npcTreasuryStore, setNpcTreasuryStore] = useState<NpcTreasuryStore>(() =>
    loadNpcTreasuryStore(dailyMissionsAccountKey),
  );
  const npcTreasuryStoreRef = useRef<NpcTreasuryStore>(npcTreasuryStore);
  npcTreasuryStoreRef.current = npcTreasuryStore;

  const [dockGiftPickerTarget, setDockGiftPickerTarget] = useState<{
    npcId: NpcId;
    displayName: string;
    entity: NearbyEntityUser;
  } | null>(null);

  useEffect(() => {
    ensureAllNpcPersonasRegistered();
    const loaded = loadNpcClosenessStore(dailyMissionsAccountKey);
    npcClosenessStoreRef.current = loaded;
    realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(loaded);
    qaClosenessDirtyRef.current = false;
    setNpcClosenessStore(loaded);
    // Hydrate Tari Glasshouse Cafe onboarding gate (accounts already past stranger with Tari stay unlocked).
    let savedTariOnboarding: {
      metInCafe: boolean;
      shiftCompleted: boolean;
      thankedAfterShift?: boolean;
    } = { metInCafe: false, shiftCompleted: false, thankedAfterShift: false };
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(
          `bb_tari_cafe_onboarding_v1:${dailyMissionsAccountKey}`,
        );
        if (raw) {
          const parsed = JSON.parse(raw) as {
            metInCafe?: boolean;
            shiftCompleted?: boolean;
            thankedAfterShift?: boolean;
          };
          savedTariOnboarding = {
            metInCafe: Boolean(parsed.metInCafe),
            shiftCompleted: Boolean(parsed.shiftCompleted),
            thankedAfterShift: Boolean(parsed.thankedAfterShift),
          };
        }
      } catch {
        // ignore
      }
    }
    if (getNpcClosenessBand(loaded, 'tari') !== 'stranger') {
      savedTariOnboarding = {
        metInCafe: true,
        shiftCompleted: true,
        thankedAfterShift: savedTariOnboarding.thankedAfterShift ?? true,
      };
    }
    tariCafeOnboardingRef.current = savedTariOnboarding;
    setTariCafeOnboarding(savedTariOnboarding);
    const loadedTreasury = loadNpcTreasuryStore(dailyMissionsAccountKey);
    npcTreasuryStoreRef.current = loadedTreasury;
    setNpcTreasuryStore(loadedTreasury);
  }, [dailyMissionsAccountKey]);

  useEffect(() => {
    const onOpenPairPoseCatalog = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ npcId?: NpcId; targetEntity?: NearbyEntityUser | null }>
      ).detail;
      if (!detail?.targetEntity) return;
      const entity = detail.targetEntity;
      closeSmartphone();
      setIsQuickPoseModalOpen(false);
      setDockGiftPickerTarget(null);
      setSelectedTargetUser(entity);
      setIsTargetMenuExpanded(true);
      setIsKioskModalOpen(false);
      setIsProfileModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setPairedInteractTarget(entity);
    };
    window.addEventListener('npc-chat-open-pair-pose-catalog', onOpenPairPoseCatalog);
    return () =>
      window.removeEventListener('npc-chat-open-pair-pose-catalog', onOpenPairPoseCatalog);
  }, []);

  const handleNpcConversationTurn = useCallback(
    (npcId: NpcId, closenessDelta: number, emotion: NpcEmotionTag) => {
      dispatchNpcEmotionReaction(npcId, emotion);
      const isQaOverride = qaDirectorAvailable && qaDirectorStateRef.current.enabled;
      const effectiveDelta =
        npcId === 'tari' && !tariCafeOnboardingRef.current.shiftCompleted && !isQaOverride
          ? 0
          : closenessDelta;
      const result = recordNpcConversation(npcClosenessStoreRef.current, npcId, {
        closenessDelta: effectiveDelta,
      });
      npcClosenessStoreRef.current = result.store;
      setNpcClosenessStore(result.store);
      if (isQaOverride) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(result.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, result.store);
      }
    },
    [qaDirectorAvailable],
  );

  const handleRecordMerchantPurchaseCloseness = useCallback(
    (merchantNpcId: NpcId, amountPaid: number, currency: MerchantPurchaseCurrency) => {
      if (!Number.isFinite(amountPaid) || amountPaid <= 0) return;
      const result = recordNpcMerchantPurchase(npcClosenessStoreRef.current, merchantNpcId, {
        amountPaid,
        currency,
      });
      if (result.appliedDelta <= 0) return;
      npcClosenessStoreRef.current = result.store;
      setNpcClosenessStore(result.store);
      if (qaDirectorAvailable && qaDirectorStateRef.current.enabled) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(result.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, result.store);
      }
      dispatchNpcEmotionReaction(merchantNpcId, 'happy');
    },
    [qaDirectorAvailable],
  );

  const loadOwnedGiftBagFromStorage = useCallback((accountKey: string): string[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(`bb_owned_gift_bag_v1:${accountKey}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  }, []);

  const [ownedGiftBagItemIds, setOwnedGiftBagItemIds] = useState<string[]>(() =>
    loadOwnedGiftBagFromStorage(dailyMissionsAccountKey),
  );

  useEffect(() => {
    setOwnedGiftBagItemIds(loadOwnedGiftBagFromStorage(dailyMissionsAccountKey));
  }, [dailyMissionsAccountKey, loadOwnedGiftBagFromStorage]);

  const handleGiveNpcOwnedGift = useCallback(
    (npcId: NpcId, itemInput: GiftItemInput, fishInstanceId?: string) => {
      const isQaOverride = qaDirectorAvailable && qaDirectorStateRef.current.enabled;
      if (npcId === 'tari' && !tariCafeOnboardingRef.current.shiftCompleted && !isQaOverride) {
        dispatchNpcEmotionReaction('tari', 'shy');
        return {
          accepted: false,
          reactionLine:
            "That's really sweet of you, though we just met! Work a shift with me at Glasshouse Cafe first so we can get to know each other.",
          itemName: typeof itemInput === 'string' ? itemInput : itemInput.speciesId,
          emotion: 'shy' as const,
        };
      }
      const outcome = evaluateNpcGiftSubmission({
        store: npcClosenessStoreRef.current,
        npcId,
        itemInput,
      });

      dispatchNpcEmotionReaction(npcId, outcome.emotion);

      if (!outcome.accepted) {
        return {
          accepted: false,
          reactionLine: outcome.reactionLine,
          itemName: outcome.itemName,
          emotion: outcome.emotion,
        };
      }

      npcClosenessStoreRef.current = outcome.store;
      setNpcClosenessStore(outcome.store);
      if (qaDirectorAvailable && qaDirectorStateRef.current.enabled) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(outcome.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, outcome.store);
      }
      if (outcome.category) {
        const nextTreasury = recordNpcTreasuryGift(npcTreasuryStoreRef.current, npcId, {
          itemId: outcome.itemId,
          itemName: outcome.itemName,
          category: outcome.category,
          giftedBy: dailyMissionsAccountRef.current,
        });
        npcTreasuryStoreRef.current = nextTreasury;
        setNpcTreasuryStore(nextTreasury);
        if (!(qaDirectorAvailable && qaDirectorStateRef.current.enabled)) {
          saveNpcTreasuryStore(dailyMissionsAccountRef.current, nextTreasury);
        }
      }
      if (fishInstanceId) {
        setCaughtFishBucket((prev) => prev.filter((item) => item.id !== fishInstanceId));
      } else if (outcome.itemId) {
        setOwnedGiftBagItemIds((prev) => {
          const removeIdx = prev.indexOf(outcome.itemId);
          if (removeIdx < 0) return prev;
          const next = [...prev.slice(0, removeIdx), ...prev.slice(removeIdx + 1)];
          try {
            window.localStorage.setItem(
              `bb_owned_gift_bag_v1:${dailyMissionsAccountRef.current}`,
              JSON.stringify(next),
            );
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
      return {
        accepted: true,
        reactionLine: outcome.reactionLine,
        itemName: outcome.itemName,
        emotion: outcome.emotion,
      };
    },
    [qaDirectorAvailable],
  );

  const ownedCafeFoodIds = useMemo(() => {
    const ids: string[] = [...ownedGiftBagItemIds];
    if (cafeConsumerState.activeItem) ids.push(cafeConsumerState.activeItem.id);
    for (const item of cafeConsumerState.queuedItems) {
      ids.push(item.id);
    }
    return ids;
  }, [ownedGiftBagItemIds, cafeConsumerState.activeItem, cafeConsumerState.queuedItems]);

  const [npcTogethernessState, setNpcTogethernessState] =
    useState<NpcTogethernessStateSnapshot>(EMPTY_NPC_TOGETHERNESS_STATE);
  const [npcPacingStore, setNpcPacingStore] = useState<NpcPacingStore>(() =>
    createEmptyNpcPacingStore(),
  );
  const [lockedPairedCategory, setLockedPairedCategory] = useState<PairedPoseCategory | null>(null);
  const npcTogethernessStateRef = useRef<NpcTogethernessStateSnapshot>(npcTogethernessState);
  npcTogethernessStateRef.current = npcTogethernessState;
  const equippedScooterKindRef = useRef<UrbanScooterKind | null>(null);

  useEffect(() => {
    const onTogethernessState = (ev: Event) => {
      const detail = (ev as CustomEvent<NpcTogethernessStateSnapshot>).detail;
      if (!detail) return;
      npcTogethernessStateRef.current = detail;
      setNpcTogethernessState(detail);
    };
    window.addEventListener(NPC_TOGETHERNESS_STATE_EVENT, onTogethernessState);
    return () => window.removeEventListener(NPC_TOGETHERNESS_STATE_EVENT, onTogethernessState);
  }, []);

  const handleNpcWalkTogetherToggle = useCallback(
    (
      npcId: NpcId,
      mode: 'toggle' | 'start_only' = 'toggle',
    ): { accepted: boolean; replyLine?: string; ended?: boolean } => {
      if (npcTogethernessStateRef.current.walkingNpcId === npcId) {
        // WS30: Starting a walk from a verdict/chip is idempotent (start-only) — NEVER a toggle-off.
        if (mode === 'start_only') {
          setIsCitizenDialogueOpen(false);
          return { accepted: true, ended: false };
        }
        dispatchNpcTogethernessCommand({ type: 'end_walk' });
        setIsCitizenDialogueOpen(false);
        if (activeSpecialModal === 'npc_merchant') {
          setActiveSpecialModal('none');
          window.dispatchEvent(new CustomEvent('close-npc-ui'));
        }
        return { accepted: true, ended: true };
      }
      const decision = evaluateTogethernessInvitation({
        store: npcClosenessStoreRef.current,
        npcId,
        kind: 'walk',
        playerScooterKind: equippedScooterKindRef.current,
      });
      if (!decision.accepted) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      const res = startNpcWalkTogether(npcClosenessStoreRef.current, npcId);
      if (!res.allowed || !res.closenessResult) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      npcClosenessStoreRef.current = res.closenessResult.store;
      setNpcClosenessStore(res.closenessResult.store);
      if (qaDirectorAvailable && qaDirectorStateRef.current.enabled) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(res.closenessResult.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, res.closenessResult.store);
      }
      setIsCitizenDialogueOpen(false);
      if (activeSpecialModal === 'npc_merchant') {
        setActiveSpecialModal('none');
      }
      window.dispatchEvent(new CustomEvent('close-npc-ui'));
      dispatchNpcTogethernessCommand({ type: 'start_walk', npcId });
      return { accepted: true, replyLine: decision.replyLine };
    },
    [activeSpecialModal, qaDirectorAvailable],
  );

  const handleNpcPairPoseTrigger = useCallback(
    (
      npcId: NpcId,
      poseId?: string,
    ): { accepted: boolean; replyLine?: string; ended?: boolean } => {
      if (npcTogethernessStateRef.current.pairPoseNpcId === npcId && !poseId) {
        dispatchNpcTogethernessCommand({ type: 'stop_pair_pose' });
        return { accepted: true, ended: true };
      }
      const decision = evaluatePairedPoseRequest({
        store: npcClosenessStoreRef.current,
        npcId,
      });
      if (!decision.accepted) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      const res = startNpcPairPose(npcClosenessStoreRef.current, npcId, { poseId });
      if (!res.allowed || !res.closenessResult) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      npcClosenessStoreRef.current = res.closenessResult.store;
      setNpcClosenessStore(res.closenessResult.store);
      if (qaDirectorAvailable && qaDirectorStateRef.current.enabled) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(res.closenessResult.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, res.closenessResult.store);
      }
      dispatchNpcTogethernessCommand({
        type: 'start_pair_pose',
        npcId,
        poseId: res.session?.pose.id,
      });
      setIsCitizenDialogueOpen(false);
      if (activeSpecialModal === 'npc_merchant') {
        setActiveSpecialModal('none');
        window.dispatchEvent(new CustomEvent('close-npc-ui'));
      }
      return { accepted: true, replyLine: decision.replyLine };
    },
    [activeSpecialModal, qaDirectorAvailable],
  );

  const handleNpcRideTogetherToggle = useCallback(
    (npcId: NpcId): { accepted: boolean; replyLine?: string; ended?: boolean } => {
      if (npcTogethernessStateRef.current.ridingNpcId === npcId) {
        dispatchNpcTogethernessCommand({ type: 'end_ride' });
        setIsCitizenDialogueOpen(false);
        if (activeSpecialModal === 'npc_merchant') {
          setActiveSpecialModal('none');
          window.dispatchEvent(new CustomEvent('close-npc-ui'));
        }
        return { accepted: true, ended: true };
      }
      const decision = evaluateTogethernessInvitation({
        store: npcClosenessStoreRef.current,
        npcId,
        kind: 'ride',
        playerScooterKind: equippedScooterKindRef.current,
      });
      if (!decision.accepted) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      const res = startNpcRideTogether(npcClosenessStoreRef.current, npcId, {
        scooterKind: equippedScooterKindRef.current,
      });
      if (!res.allowed || !res.closenessResult) {
        return { accepted: false, replyLine: decision.replyLine };
      }
      npcClosenessStoreRef.current = res.closenessResult.store;
      setNpcClosenessStore(res.closenessResult.store);
      if (qaDirectorAvailable && qaDirectorStateRef.current.enabled) {
        qaClosenessDirtyRef.current = true;
      } else {
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(res.closenessResult.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, res.closenessResult.store);
      }
      setIsCitizenDialogueOpen(false);
      if (activeSpecialModal === 'npc_merchant') {
        setActiveSpecialModal('none');
      }
      window.dispatchEvent(new CustomEvent('close-npc-ui'));
      dispatchNpcTogethernessCommand({ type: 'start_ride', npcId });
      return { accepted: true, replyLine: decision.replyLine };
    },
    [activeSpecialModal, qaDirectorAvailable],
  );

  const loadDailyMissionsFromStorage = useCallback((acctKey: string): DailyMissionsState => {
    const todayKey = getLocalDailyDateKey();
    if (typeof window === 'undefined') {
      return createInitialDailyMissionsState(todayKey);
    }
    try {
      const raw = window.localStorage.getItem(getDailyMissionsStorageKey(acctKey));
      if (!raw) return createInitialDailyMissionsState(todayKey);
      return sanitizeDailyMissionsState(JSON.parse(raw), todayKey);
    } catch {
      return createInitialDailyMissionsState(todayKey);
    }
  }, []);

  const [dailyMissionsState, setDailyMissionsState] = useState<DailyMissionsState>(() =>
    loadDailyMissionsFromStorage('guest'),
  );
  const dailyMissionsStateRef = useRef<DailyMissionsState>(dailyMissionsState);
  useEffect(() => {
    dailyMissionsStateRef.current = dailyMissionsState;
  }, [dailyMissionsState]);
  const realDailyMissionsSnapshotRef = useRef<DailyMissionsState>(
    cloneDailyMissionsState(dailyMissionsState),
  );
  const qaDailyMissionsDirtyRef = useRef<boolean>(false);
  const [isDailyMissionsModalOpen, setIsDailyMissionsModalOpen] = useState<boolean>(false);
  const [isScooterShowroomModalOpen, setIsScooterShowroomModalOpen] = useState<boolean>(false);
  const [isFashionBoutiqueModalOpen, setIsFashionBoutiqueModalOpen] = useState<boolean>(false);
  const [isWardrobeStudioOpen, setIsWardrobeStudioOpen] = useState<boolean>(false);
  const [isGrandCasinoModalOpen, setIsGrandCasinoModalOpen] = useState<boolean>(false);
  const [grandCasinoInitialTab, setGrandCasinoInitialTab] = useState<CasinoTab>('slots');
  const [grandCasinoSlotVariant, setGrandCasinoSlotVariant] =
    useState<CasinoSlotGameVariant>('lucky_draw');
  const [isRealEstateCatalogModalOpen, setIsRealEstateCatalogModalOpen] =
    useState<boolean>(false);
  const [realEstateCatalogTab] =
    useState<RealEstateCatalogTabId>('house');
  const [lotRentalStore, setLotRentalStore] = useState<LotRentalStore>(() =>
    loadPersistedLotRentalStore(),
  );
  const realLotRentalSnapshotRef = useRef<LotRentalStore>(cloneLotRentalStore(lotRentalStore));
  const qaShopDirtyRef = useRef<boolean>(false);
  const [liveCommercialConfig, setLiveCommercialConfig] = useState<CommercialSystemConfig>(
    DEFAULT_COMMERCIAL_CONFIG,
  );
  useEffect(() => {
    let active = true;
    void fetchLiveCommercialConfig().then((cfg) => {
      if (active) setLiveCommercialConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);
  const [selectedRentalLotId, setSelectedRentalLotId] = useState<string | null>(null);
  const [isLotRentalModalOpen, setIsLotRentalModalOpen] = useState<boolean>(false);
  const [activeDistrictPlazaCatalog, setActiveDistrictPlazaCatalog] =
    useState<DistrictPlazaStoreId | null>(null);
  const [westPlazaInitialDept, setWestPlazaInitialDept] =
    useState<WestPlazaDepartmentId | null>(null);
  const [harborInitialDept, setHarborInitialDept] =
    useState<BeachfrontHarborDepartmentId | null>(null);
  const openWestPlazaCatalog = useCallback((dept: WestPlazaDepartmentId | null = null) => {
    // Pause background 3D city immediately on click before React mounts the storefront modal
    window.dispatchEvent(new CustomEvent('wardrobe-studio-pause', { detail: { paused: true } }));
    setIsRealEstateCatalogModalOpen(false);
    setWestPlazaInitialDept(dept);
    setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
    setActiveDistrictPlazaCatalog('WEST-PLAZA');
  }, []);
  const openHarborCatalog = useCallback((dept: BeachfrontHarborDepartmentId | null = null) => {
    window.dispatchEvent(new CustomEvent('wardrobe-studio-pause', { detail: { paused: true } }));
    setIsRealEstateCatalogModalOpen(false);
    setActiveSpecialModal('none');
    setHarborInitialDept(dept);
    setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
    setActiveDistrictPlazaCatalog('BEACHFRONT-HARBOR');
  }, []);
  const [districtStorefrontMap, setDistrictStorefrontMap] = useState<StorefrontCatalogMap>(() =>
    loadPersistedStorefrontCatalogMap(),
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorefrontUpdated = () => {
      setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
    };
    window.addEventListener('cerria-storefront-updated', onStorefrontUpdated);
    return () => window.removeEventListener('cerria-storefront-updated', onStorefrontUpdated);
  }, []);
  const [previewBuildingFormByLotId, setPreviewBuildingFormByLotId] = useState<
    Record<string, ShopBuildingFormId | null>
  >({});
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent(SHOP_LOT_PLACEMENT_SYNC_EVENT, {
        detail: buildShopLotPlacementSyncPayload(
          lotRentalStore,
          Date.now(),
          selectedRentalLotId,
          previewBuildingFormByLotId,
        ),
      }),
    );
    if (!qaShopDirtyRef.current) {
      realLotRentalSnapshotRef.current = cloneLotRentalStore(lotRentalStore);
      try {
        window.localStorage.setItem(LOT_RENTALS_STORAGE_KEY, JSON.stringify(lotRentalStore));
      } catch {
        // Storage unavailable (private mode / quota): simulation state stays in memory.
      }
    }
  }, [lotRentalStore, selectedRentalLotId, previewBuildingFormByLotId]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenLotRental = (ev: Event) => {
      const detail = (ev as CustomEvent<{ lotId?: string }>).detail;
      if (!detail?.lotId) return;
      setSelectedRentalLotId(detail.lotId);
      setIsLotRentalModalOpen(true);
    };
    window.addEventListener('open-lot-rental', onOpenLotRental);
    return () => window.removeEventListener('open-lot-rental', onOpenLotRental);
  }, []);
  const [isDexModalOpen, setIsDexModalOpen] = useState<boolean>(false);
  const loadOwnedScootersFromStorage = useCallback((acctKey: string): string[] => {
    let stored: string[] = [];
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`bb_owned_scooters_v1:${acctKey}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          stored = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
        }
      } catch {
        stored = [];
      }
    }
    // Every logged-in new citizen starts with the standard Push Kick Scooter by default.
    if (acctKey && acctKey !== 'guest' && !stored.includes('nft_urban_push_kick_scooter')) {
      stored = ['nft_urban_push_kick_scooter', ...stored];
    }
    return stored;
  }, []);
  const [ownedScooterIds, setOwnedScooterIds] = useState<string[]>(() =>
    loadOwnedScootersFromStorage('guest'),
  );
  useEffect(() => {
    setOwnedScooterIds(loadOwnedScootersFromStorage(dailyMissionsAccountKey));
  }, [dailyMissionsAccountKey, loadOwnedScootersFromStorage]);


  const loadOwnedApparelFromStorage = useCallback((acctKey: string): string[] => {
    let stored: string[] = [];
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(getOwnedApparelStorageKey(acctKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          stored = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
        }
      } catch {
        stored = [];
      }
    }
    return QA_UNLOCK_ALL_PURCHASABLE_ITEMS
      ? Array.from(new Set([...QA_ALL_UNLOCKED_APPAREL_IDS, ...stored]))
      : stored;
  }, []);

  const loadEquippedTorsoFromStorage = useCallback((acctKey: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(getEquippedTorsoStorageKey(acctKey));
      return raw && raw.trim().length > 0 ? raw.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const loadWardrobeDraftFromStorage = useCallback(
    (
      acctKey: string,
      fallbackTorsoId: string | null,
      gender: 'male' | 'female',
    ): WardrobeOutfitDraft => {
      const torsoItem = fallbackTorsoId ? getWardrobeCatalogItemById(fallbackTorsoId) : null;
      const genderSafeTorsoId =
        torsoItem && isWardrobeItemCompatibleWithGender(torsoItem, gender)
          ? fallbackTorsoId
          : null;
      if (typeof window === 'undefined') {
        return { ...EMPTY_WARDROBE_DRAFT, topId: genderSafeTorsoId };
      }
      try {
        const raw = window.localStorage.getItem(getWardrobeDraftStorageKey(acctKey, gender));
        if (!raw) return { ...EMPTY_WARDROBE_DRAFT, topId: genderSafeTorsoId };
        const parsed = JSON.parse(raw) as Partial<WardrobeOutfitDraft> | null;
        if (!parsed || typeof parsed !== 'object') {
          return { ...EMPTY_WARDROBE_DRAFT, topId: genderSafeTorsoId };
        }
        return enforcePublicModestyOnDraft(
          {
            topId: typeof parsed.topId === 'string' ? parsed.topId : null,
            bottomsId: typeof parsed.bottomsId === 'string' ? parsed.bottomsId : null,
            shoesId: typeof parsed.shoesId === 'string' ? parsed.shoesId : null,
            hairId: typeof parsed.hairId === 'string' ? parsed.hairId : null,
            hatId: typeof parsed.hatId === 'string' ? parsed.hatId : null,
            setId: typeof parsed.setId === 'string' ? parsed.setId : null,
            underwearId: typeof parsed.underwearId === 'string' ? parsed.underwearId : null,
            corewearId: typeof parsed.corewearId === 'string' ? parsed.corewearId : null,
            hideOuterForUnderwear: Boolean(parsed.hideOuterForUnderwear),
            hideBaseUnderwear: Boolean(parsed.hideBaseUnderwear),
            hideBaseBra:
              parsed.hideBaseBra === undefined
                ? Boolean(parsed.hideBaseUnderwear)
                : Boolean(parsed.hideBaseBra),
            bodyShapeId: typeof parsed.bodyShapeId === 'string' ? parsed.bodyShapeId : null,
            eyeStyleId: typeof parsed.eyeStyleId === 'string' ? parsed.eyeStyleId : null,
            browStyleId: typeof parsed.browStyleId === 'string' ? parsed.browStyleId : null,
            lipStyleId: typeof parsed.lipStyleId === 'string' ? parsed.lipStyleId : null,
            eyeshadowId: typeof parsed.eyeshadowId === 'string' ? parsed.eyeshadowId : null,
            blushId: typeof parsed.blushId === 'string' ? parsed.blushId : null,
            facepaintId: typeof parsed.facepaintId === 'string' ? parsed.facepaintId : null,
            beardId: typeof parsed.beardId === 'string' ? parsed.beardId : null,
            animSetId:
              typeof parsed.animSetId === 'string' && parsed.animSetId.trim().length > 0
                ? parsed.animSetId
                : DEFAULT_WARDROBE_ANIM_SET_ID,
            dancePoseId: typeof parsed.dancePoseId === 'string' ? parsed.dancePoseId : null,
            stylePoseId: typeof parsed.stylePoseId === 'string' ? parsed.stylePoseId : null,
            styleActionId: typeof parsed.styleActionId === 'string' ? parsed.styleActionId : null,
            stylePairedId: typeof parsed.stylePairedId === 'string' ? parsed.stylePairedId : null,
            clothingTintHex:
              typeof parsed.clothingTintHex === 'string' ? parsed.clothingTintHex : null,
            noseStyleId:
              typeof parsed.noseStyleId === 'string' ? parsed.noseStyleId : 'face_nose_default',
            lipScale: typeof parsed.lipScale === 'number' && Number.isFinite(parsed.lipScale) ? parsed.lipScale : 1.0,
            lipOffsetY: typeof parsed.lipOffsetY === 'number' && Number.isFinite(parsed.lipOffsetY) ? parsed.lipOffsetY : 0,
            eyeSpacing: typeof parsed.eyeSpacing === 'number' && Number.isFinite(parsed.eyeSpacing) ? parsed.eyeSpacing : 0,
            eyeTiltDeg: typeof parsed.eyeTiltDeg === 'number' && Number.isFinite(parsed.eyeTiltDeg) ? parsed.eyeTiltDeg : 0,
            eyeScale: typeof parsed.eyeScale === 'number' && Number.isFinite(parsed.eyeScale) ? parsed.eyeScale : 1.0,
            browOffsetY: typeof parsed.browOffsetY === 'number' && Number.isFinite(parsed.browOffsetY) ? parsed.browOffsetY : 0,
            browTiltDeg: typeof parsed.browTiltDeg === 'number' && Number.isFinite(parsed.browTiltDeg) ? parsed.browTiltDeg : 0,
            headScale: typeof parsed.headScale === 'number' && Number.isFinite(parsed.headScale) ? parsed.headScale : 1.0,
          },
          gender,
        );
      } catch {
        return { ...EMPTY_WARDROBE_DRAFT, topId: genderSafeTorsoId };
      }
    },
    [],
  );

  const [externalWardrobeCatalogsReady, setExternalWardrobeCatalogsReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadExternalWardrobeCatalogs().then(() => {
      if (active) setExternalWardrobeCatalogsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const [ownedApparelIds, setOwnedApparelIds] = useState<string[]>(() =>
    loadOwnedApparelFromStorage('guest'),
  );
  const [equippedTorsoItemId, setEquippedTorsoItemId] = useState<string | null>(() =>
    loadEquippedTorsoFromStorage('guest'),
  );
  const [equippedWardrobeDraftByGender, setEquippedWardrobeDraftByGender] = useState<
    Record<'male' | 'female', WardrobeOutfitDraft>
  >(() => {
    const initialOwned = loadOwnedApparelFromStorage('guest');
    const initialTorso = loadEquippedTorsoFromStorage('guest');
    const validTorso = initialTorso && initialOwned.includes(initialTorso) ? initialTorso : null;
    // Keep raw stored drafts on initial mount until external catalogs finish loading so saved
    // Anim Sets, Makeup, and Fitted Outfits are never wiped before catalog.json resolves.
    return {
      male: loadWardrobeDraftFromStorage('guest', validTorso, 'male'),
      female: loadWardrobeDraftFromStorage('guest', validTorso, 'female'),
    };
  });
  const equippedWardrobeDraft = equippedWardrobeDraftByGender[characterGender];

  useEffect(() => {
    const loadedOwned = loadOwnedApparelFromStorage(dailyMissionsAccountKey);
    const loadedEquipped = loadEquippedTorsoFromStorage(dailyMissionsAccountKey);
    const validTorso =
      loadedEquipped && loadedOwned.includes(loadedEquipped) ? loadedEquipped : null;
    const rawMale = loadWardrobeDraftFromStorage(dailyMissionsAccountKey, validTorso, 'male');
    const rawFemale = loadWardrobeDraftFromStorage(dailyMissionsAccountKey, validTorso, 'female');
    const loadedMale = externalWardrobeCatalogsReady
      ? sanitizeDraftToOwnedOnly(rawMale, loadedOwned, 'male')
      : rawMale;
    const loadedFemale = externalWardrobeCatalogsReady
      ? sanitizeDraftToOwnedOnly(rawFemale, loadedOwned, 'female')
      : rawFemale;
    setOwnedApparelIds(loadedOwned);
    setEquippedWardrobeDraftByGender({
      male: loadedMale,
      female: loadedFemale,
    });
  }, [
    dailyMissionsAccountKey,
    externalWardrobeCatalogsReady,
    loadOwnedApparelFromStorage,
    loadEquippedTorsoFromStorage,
    loadWardrobeDraftFromStorage,
  ]);

  useEffect(() => {
    setEquippedTorsoItemId(equippedWardrobeDraft.setId ? null : equippedWardrobeDraft.topId);
  }, [equippedWardrobeDraft.setId, equippedWardrobeDraft.topId]);
  const lastEnteredHousePlotRef = useRef<{
    team: 'blue' | 'red' | null;
    plotIndex: number | null;
    viaStudio?: boolean;
  } | null>(null);

  useEffect(() => {
    const loaded = loadDailyMissionsFromStorage(dailyMissionsAccountKey);
    qaDailyMissionsDirtyRef.current = false;
    realDailyMissionsSnapshotRef.current = cloneDailyMissionsState(loaded);
    dailyMissionsStateRef.current = loaded;
    setDailyMissionsState(loaded);
  }, [dailyMissionsAccountKey, loadDailyMissionsFromStorage]);

  const dailyMissionsSummary = summarizeDailyMissions(dailyMissionsState);
  const [marketState, setMarketState] = useState(() => createInitialMerchantMarketState());
  const marketStateRef = useRef(marketState);
  useEffect(() => {
    marketStateRef.current = marketState;
  }, [marketState]);
  // Kai's treasury discipline ledger (plan Bagian 13, Fase 1): persisted in
  // bb_npc_treasury; the CERBUCK pool itself stays in the merchant market state.
  const kaiLedgerRef = useRef<NpcTreasuryLedger | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchNpcTreasuryLedgerFromSupabase('beach_house').then((ledger) => {
      if (!cancelled && ledger) kaiLedgerRef.current = ledger;
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const cafeExchangeQuote = evaluateCerbuckToCercoinExchangeQuote(marketState);
  const [cercoinBalance, setCercoinBalance] = useState<number>(0);
  const cercoinBalanceRef = useRef<number>(0);
  useEffect(() => {
    cercoinBalanceRef.current = cercoinBalance;
  }, [cercoinBalance]);
  const [respiteBalance, setRespiteBalance] = useState<number>(0);
  const respiteBalanceRef = useRef<number>(0);
  const respiteHydratedForWalletRef = useRef<string>('');
  const lastBalanceWalletRef = useRef<string>('');
  useEffect(() => {
    respiteBalanceRef.current = respiteBalance;
  }, [respiteBalance]);
  const readCasinoRespiteDelta = useCallback((accountId: string): number => {
    if (typeof window === 'undefined') return 0;
    const key = `bb_casino_respite_delta_v1:${accountId.trim().toLowerCase() || 'guest'}`;
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw !== null ? Number(raw) : 0;
      return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
    } catch {
      return 0;
    }
  }, []);
  const [nearTestnetBalance, setNearTestnetBalance] = useState<number>(0);
  const nearTestnetBalanceRef = useRef<number>(0);
  useEffect(() => {
    nearTestnetBalanceRef.current = nearTestnetBalance;
  }, [nearTestnetBalance]);
  const pendingPostClaimFloorRef = useRef<{
    accountId: string;
    expectedMinNear: number;
    expiresAtMs: number;
  } | null>(null);
  const [personalWalletTab, setPersonalWalletTab] = useState<PersonalWalletTabId>('wallet');
  const [isSampleHouseView, setIsSampleHouseView] = useState<boolean>(false);
  const persistHouseStyleLocally = useCallback(
    (accountId: string, style: HouseArchitectureStyle) => {
      if (typeof window === 'undefined') return;
      const cleanAcct = accountId.trim().toLowerCase();
      if (!cleanAcct) return;
      try {
        window.localStorage.setItem(`bb_house_arch_style_v1:${cleanAcct}`, style);
      } catch {
        // ignore storage failures
      }
    },
    [],
  );

  const readHouseStyleLocally = useCallback((accountId: string): HouseArchitectureStyle | null => {
    if (typeof window === 'undefined') return null;
    const cleanAcct = accountId.trim().toLowerCase();
    if (!cleanAcct) return null;
    try {
      return parseOptionalHouseArchitectureStyle(
        window.localStorage.getItem(`bb_house_arch_style_v1:${cleanAcct}`),
      );
    } catch {
      return null;
    }
  }, []);

  const [playerProfileIdentity, setPlayerProfileIdentity] = useState<PlayerProfileIdentity>(() =>
    readStoredProfileIdentity(),
  );
  const playerProfileIdentityRef = useRef<PlayerProfileIdentity>(playerProfileIdentity);
  playerProfileIdentityRef.current = playerProfileIdentity;

  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityPreset>(() =>
    readStoredGraphicsQuality(),
  );

  const [playerPrivacySettings, setPlayerPrivacySettings] = useState<PlayerPrivacySettings>(() =>
    readStoredPrivacySettings(),
  );
  const playerPrivacySettingsRef = useRef<PlayerPrivacySettings>(playerPrivacySettings);
  playerPrivacySettingsRef.current = playerPrivacySettings;

  const [playerSocialGraph, setPlayerSocialGraph] = useState<PlayerSocialGraph>(() =>
    readStoredSocialGraph(),
  );
  const playerSocialGraphRef = useRef<PlayerSocialGraph>(playerSocialGraph);
  playerSocialGraphRef.current = playerSocialGraph;

  const buildProfileUnlockedSkins = useCallback(
    (
      gender: 'male' | 'female',
      ownedStyle: HouseArchitectureStyle | null,
      existingSkins?: ReadonlyArray<string> | null,
      identityOverride?: PlayerProfileIdentity,
      privacyOverride?: PlayerPrivacySettings,
      socialGraphOverride?: PlayerSocialGraph,
    ): string[] => {
      const skins = ['default', `gender:${gender}`];
      const existingTag = existingSkins?.find(
        (s) =>
          s === 'house_style:glass_modern' ||
          s === 'house_style:plaza_manor' ||
          s === 'house_style:japanese_pavilion',
      );
      const resolvedStyle =
        ownedStyle ??
        (existingTag
          ? parseOptionalHouseArchitectureStyle(existingTag.replace('house_style:', ''))
          : null);
      if (resolvedStyle) {
        skins.push(`house_style:${resolvedStyle}`);
      }
      const existingIdentity = parseProfileIdentityFromSkinsTags(existingSkins);
      const activeIdentity = identityOverride ?? playerProfileIdentityRef.current;
      const mergedIdentity: PlayerProfileIdentity = {
        roleBadge: activeIdentity.roleBadge || existingIdentity.roleBadge || 'builder',
        buildingProject:
          activeIdentity.buildingProject !== undefined
            ? activeIdentity.buildingProject
            : existingIdentity.buildingProject || '',
        links: {
          x: activeIdentity.links?.x ?? existingIdentity.links?.x ?? '',
          github: activeIdentity.links?.github ?? existingIdentity.links?.github ?? '',
          website: activeIdentity.links?.website ?? existingIdentity.links?.website ?? '',
        },
      };
      skins.push(...encodeProfileIdentityToSkinsTags(mergedIdentity));
      const existingPrivacy = parsePrivacySettingsFromSkinsTags(existingSkins);
      const activePrivacy = privacyOverride ?? playerPrivacySettingsRef.current;
      const mergedPrivacy = sanitizePlayerPrivacySettings({
        ...existingPrivacy,
        ...activePrivacy,
      });
      skins.push(...encodePrivacySettingsToSkinsTags(mergedPrivacy));
      const existingSocial = parseSocialGraphFromSkinsTags(existingSkins);
      const activeSocial = socialGraphOverride ?? playerSocialGraphRef.current;
      const mergedSocial = sanitizePlayerSocialGraph({
        ...existingSocial,
        ...activeSocial,
      });
      skins.push(...encodeSocialGraphToSkinsTags(mergedSocial));
      return skins;
    },
    [],
  );

  const [houseArchitectureStyle, setHouseArchitectureStyle] =
    useState<HouseArchitectureStyle>('glass_modern');
  const [ownedHouseStyle, setOwnedHouseStyle] = useState<HouseArchitectureStyle | null>(null);
  const [isOnChainHouseStyleLocked, setIsOnChainHouseStyleLocked] = useState<boolean>(false);
  const houseArchitectureStyleRef = useRef<HouseArchitectureStyle>(houseArchitectureStyle);
  houseArchitectureStyleRef.current = houseArchitectureStyle;
  const ownedHouseStyleRef = useRef<HouseArchitectureStyle | null>(ownedHouseStyle);
  ownedHouseStyleRef.current = ownedHouseStyle;
  const isOnChainHouseStyleLockedRef = useRef<boolean>(isOnChainHouseStyleLocked);
  isOnChainHouseStyleLockedRef.current = isOnChainHouseStyleLocked;
  const hasHouseOwnershipRef = useRef<boolean>(false);
  const [isHouseFriendInviteOpen, setIsHouseFriendInviteOpen] = useState<boolean>(false);
  const [isHouseAccessOpen, setIsHouseAccessOpen] = useState<boolean>(false);
  const [houseInviteFriendInput, setHouseInviteFriendInput] = useState<string>('');
  const [houseInviteFeedback, setHouseInviteFeedback] = useState<string | null>(null);
  const [walletHistoryFilter, setWalletHistoryFilter] = useState<
    'ALL' | 'CERBUCK' | 'CERCOIN' | 'RESPITE' | 'SOL'
  >('ALL');
  const [walletTransactions, setWalletTransactions] = useState<DbMarketTransactionRow[]>([]);
  const [isLoadingWalletTransactions, setIsLoadingWalletTransactions] = useState<boolean>(false);
  const [onChainDeedLedger, setOnChainDeedLedger] = useState<LocalDeedLedgerView | null>(null);
  const [isLoadingDeedLedger, setIsLoadingDeedLedger] = useState<boolean>(false);
  const [isDeedLedgerTxBusy, setIsDeedLedgerTxBusy] = useState<boolean>(false);
  const [deedLedgerActionFeedback, setDeedLedgerActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    txHash?: string;
  } | null>(null);
  const [isNearWalletSelectorOpen, setIsNearWalletSelectorOpen] = useState<boolean>(false);
  const [isWalletPinUnlocked, setIsWalletPinUnlocked] = useState<boolean>(false);
  const [pendingWalletTxs, setPendingWalletTxs] = useState<PendingWalletTxItem[]>([]);
  const pendingWalletTxsRef = useRef<PendingWalletTxItem[]>([]);
  pendingWalletTxsRef.current = pendingWalletTxs;
  const [pendingTxNowMs, setPendingTxNowMs] = useState<number>(() => Date.now());
  const pendingTxSeqRef = useRef<number>(0);
  const lastWalletActionErrorRef = useRef<string | null>(null);
  const signAndSendPrivySolanaTxRef = useRef<
    | ((
        txBytes: Uint8Array,
        opts?: { address?: string; chain?: SolanaPrivyChainId; sponsor?: boolean },
      ) => Promise<{ signatureBase58: string }>)
    | null
  >(null);
  const refreshOnChainBalancesRef = useRef<((accountOverride?: string) => Promise<void>) | null>(
    null,
  );

  const requestWalletActionConfirmation = useCallback(
    (request: LocalTxConfirmRequest): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        pendingTxSeqRef.current += 1;
        const now = Date.now();
        const item = createPendingWalletTxItem({
          id: `wtx-${now}-${pendingTxSeqRef.current}`,
          request: {
            ...request,
            solUsdPrice: request.solUsdPrice ?? liveSolUsdPrice,
            cluster: request.cluster ?? walletClusterChoice,
          },
          resolve,
          nowMs: now,
        });
        setPendingTxNowMs(now);
        setPendingWalletTxs((prev) => [...prev, item]);
        // Auto-open Smartphone Wallet so the in-game Confirm modal is always immediately visible
        setIsPersonalWalletModalOpen(true);
        setIsSmartphoneOsOpen(true);
      }),
    [liveSolUsdPrice, walletClusterChoice],
  );

  const executeSolanaMarketAction = useCallback(
    async (params: {
      signerAccountId?: string;
      methodName: string;
      args?: Record<string, unknown>;
      skipConfirm?: boolean;
      tokenAmountUi?: number;
      tokenSymbol?: string;
      amountUsd?: number;
      lamports?: number | string | bigint;
      recipientWallet?: string;
    }): Promise<{
      ok: boolean;
      txHash: string;
      explorerUrl: string;
      signerAccountId: string;
      error?: string;
    }> => {
      const signer = normalizeSolanaAddress(
        params.signerAccountId || hudRef.current.nearWalletId || playerUid || '',
      );
      if (!signer || !isValidSolanaAddress(signer)) {
        const err = 'Connect a Solana wallet or sign in with Google first.';
        lastWalletActionErrorRef.current = err;
        return { ok: false, txHash: '', explorerUrl: '', signerAccountId: '', error: err };
      }
      if (activeWalletSource === 'read_only') {
        const err = 'View-only wallet cannot confirm transactions. Switch to Google or Phantom/Solflare.';
        lastWalletActionErrorRef.current = err;
        return { ok: false, txHash: '', explorerUrl: '', signerAccountId: signer, error: err };
      }

      const configuredTreasury = normalizeSolanaAddress(SOLANA_CONFIG.treasuryWallet);
      const explicitRecipient = params.recipientWallet
        ? normalizeSolanaAddress(params.recipientWallet)
        : '';
      const recipientAddress =
        explicitRecipient && isValidSolanaAddress(explicitRecipient)
          ? explicitRecipient
          : configuredTreasury && isValidSolanaAddress(configuredTreasury)
            ? configuredTreasury
            : signer;

      let resolvedLamports = 0n;
      if (params.lamports !== undefined && params.lamports !== null && params.lamports !== '') {
        resolvedLamports =
          typeof params.lamports === 'bigint'
            ? params.lamports > 0n
              ? params.lamports
              : 0n
            : BigInt(Math.max(0, Math.round(Number(params.lamports) || 0)));
      } else if (
        params.tokenSymbol === 'SOL' &&
        typeof params.tokenAmountUi === 'number' &&
        Number.isFinite(params.tokenAmountUi) &&
        params.tokenAmountUi > 0
      ) {
        resolvedLamports = solToLamports(params.tokenAmountUi);
      }

      const resolvedAmountUsd =
        typeof params.amountUsd === 'number' && Number.isFinite(params.amountUsd) && params.amountUsd > 0
          ? params.amountUsd
          : params.tokenSymbol === 'RESPITE' &&
              typeof params.tokenAmountUi === 'number' &&
              params.tokenAmountUi > 0
            ? respiteToUsd(params.tokenAmountUi)
            : params.tokenSymbol === 'SOL' &&
                typeof params.tokenAmountUi === 'number' &&
                params.tokenAmountUi > 0
              ? params.tokenAmountUi * liveSolUsdPrice
              : params.tokenSymbol === 'USDC' &&
                  typeof params.tokenAmountUi === 'number' &&
                  params.tokenAmountUi > 0
                ? params.tokenAmountUi
                : resolvedLamports > 0n
                  ? (Number(resolvedLamports) / LAMPORTS_PER_SOL) * liveSolUsdPrice
                  : undefined;

      if (!params.skipConfirm) {
        const approved = await requestWalletActionConfirmation({
          signerAccountId: signer,
          receiverId: recipientAddress,
          methodName: params.methodName,
          args: params.args,
          tokenAmountUi: params.tokenAmountUi,
          tokenSymbol: params.tokenSymbol,
          amountUsd: resolvedAmountUsd,
          lamports: resolvedLamports > 0n ? resolvedLamports.toString() : undefined,
          solUsdPrice: liveSolUsdPrice,
          cluster: walletClusterChoice,
        });
        if (!approved) {
          const err = 'Transaction was cancelled.';
          lastWalletActionErrorRef.current = err;
          return { ok: false, txHash: '', explorerUrl: '', signerAccountId: signer, error: err };
        }
      }

      try {
        const memoItemId = String(
          params.args?.item_id ??
            params.args?.lot_id ??
            params.args?.asset_id ??
            params.args?.token_id ??
            params.args?.listing_id ??
            params.args?.receiver_id ??
            params.tokenSymbol ??
            'cerria',
        );
        const memoAmount =
          typeof params.tokenAmountUi === 'number' && Number.isFinite(params.tokenAmountUi)
            ? `${params.tokenAmountUi}${params.tokenSymbol ? `_${params.tokenSymbol}` : ''}`
            : params.args?.amount !== undefined
              ? String(params.args.amount)
              : params.args?.price !== undefined
                ? String(params.args.price)
                : resolvedLamports.toString();

        // A Solana blockhash stays valid for only ~150 blocks (60-90 seconds),
        // and a slow wallet approval popup (Phantom simulating on Devnet) can
        // outlive it. Always build on a fresh, uncached blockhash, and if the
        // wallet still returns a blockhash-expiry error, rebuild once on a new
        // blockhash and ask for one more signature instead of failing the send.
        let builtTx: Awaited<ReturnType<typeof buildSolanaTransferAndMemoTx>> | null = null;
        let signature = '';
        const MAX_SEND_ATTEMPTS = 2;
        for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
          builtTx = await buildSolanaTransferAndMemoTx({
            payerAddress: signer,
            recipientAddress,
            lamports: resolvedLamports,
            action: params.methodName,
            itemId: memoItemId,
            amount: memoAmount,
            cluster: walletClusterChoice,
            bypassCache: true,
          });

          try {
            if (activeWalletSource === 'privy_embedded') {
              const privySender = signAndSendPrivySolanaTxRef.current;
              if (!privySender) {
                throw new Error(
                  'Embedded Google Solana wallet is still initializing. Please try again in a moment.',
                );
              }
              const sent = await privySender(builtTx.transactionBytes, {
                address: signer,
                chain: SOLANA_CONFIG.privyChainId,
              });
              signature = sent.signatureBase58;
            } else {
              const sent = await signAndSendTransactionWithExternalSolanaWallet(
                builtTx.transactionBytes,
                {
                  cluster: walletClusterChoice,
                  walletAddress: signer,
                },
              );
              signature = sent.txSignature;
            }
          } catch (sendErr) {
            const sendMsg = (
              sendErr instanceof Error ? sendErr.message : String(sendErr ?? '')
            ).toLowerCase();
            const blockhashExpired =
              sendMsg.includes('block height exceeded') ||
              (sendMsg.includes('blockhash') &&
                (sendMsg.includes('not found') ||
                  sendMsg.includes('expired') ||
                  sendMsg.includes('exceeded')));
            if (!blockhashExpired || attempt === MAX_SEND_ATTEMPTS) {
              throw sendErr;
            }
            continue;
          }
          break;
        }

        if (!builtTx) {
          throw new Error('Solana transaction could not be built.');
        }

        if (!signature) {
          throw new Error('Wallet did not return a Solana transaction signature.');
        }

        const explorerUrl = getSolscanTxUrl(signature, walletClusterChoice);
        const verifyRes = await verifySolanaTxOnServer({
          signature,
          expectedSender: signer,
          expectedRecipient: recipientAddress,
          minLamports: Number(resolvedLamports),
          expectedMemo: builtTx.memo,
          cluster: walletClusterChoice,
        });
        if (!verifyRes.ok) {
          const verifyErr =
            verifyRes.error ||
            'Transaction was broadcast, but server on-chain confirmation failed.';
          lastWalletActionErrorRef.current = verifyErr;
          return {
            ok: false,
            txHash: signature,
            explorerUrl,
            signerAccountId: signer,
            error: verifyErr,
          };
        }

        lastWalletActionErrorRef.current = null;
        if (refreshOnChainBalancesRef.current) {
          void refreshOnChainBalancesRef.current(signer);
        }
        return {
          ok: true,
          txHash: signature,
          explorerUrl,
          signerAccountId: signer,
        };
      } catch (err) {
        const errMsg =
          err instanceof Error && err.message
            ? err.message
            : 'Solana transaction failed or was cancelled.';
        lastWalletActionErrorRef.current = errMsg;
        return {
          ok: false,
          txHash: '',
          explorerUrl: '',
          signerAccountId: signer,
          error: errMsg,
        };
      }
    },
    [
      activeWalletSource,
      liveSolUsdPrice,
      playerUid,
      requestWalletActionConfirmation,
      walletClusterChoice,
    ],
  );

  useEffect(() => {
    return () => {
      for (const tx of pendingWalletTxsRef.current) {
        if (!tx.resolved) {
          tx.resolved = true;
          tx.resolve(false);
        }
      }
    };
  }, []);

  const handleConfirmPendingWalletTx = useCallback((txId: string) => {
    const now = Date.now();
    setPendingTxNowMs(now);
    setPendingWalletTxs((prev) => {
      const target = prev.find((item) => item.id === txId);
      if (!target) return prev;
      if (!canConfirmPendingTx(target, now)) {
        if (!target.resolved) {
          target.resolved = true;
          target.resolve(false);
        }
        return prev;
      }
      target.resolved = true;
      target.resolve(true);
      return prev.filter((item) => item.id !== txId);
    });
  }, []);

  const handleRejectPendingWalletTx = useCallback((txId: string) => {
    setPendingWalletTxs((prev) => {
      const target = prev.find((item) => item.id === txId);
      if (target && !target.resolved) {
        target.resolved = true;
        target.resolve(false);
      }
      return prev.filter((item) => item.id !== txId);
    });
  }, []);

  const activePendingWalletTxCount = useMemo(
    () => pendingWalletTxs.filter((tx) => canConfirmPendingTx(tx, pendingTxNowMs)).length,
    [pendingWalletTxs, pendingTxNowMs],
  );
  const [hasHouseOwnership, setHasHouseOwnership] = useState<boolean>(false);
  hasHouseOwnershipRef.current = hasHouseOwnership;
  const [qaHasHouseOwnership, setQaHasHouseOwnership] = useState<boolean>(false);
  const [houseEntryScanState, setHouseEntryScanState] = useState<'idle' | 'scanning' | 'verified'>(
    'idle',
  );
  const [ownedMerchantItemIds, setOwnedMerchantItemIds] = useState<string[]>(() =>
    QA_UNLOCK_ALL_PURCHASABLE_ITEMS ? [...QA_ALL_UNLOCKED_MERCHANT_IDS] : [],
  );
  const ownedMerchantItemIdsRef = useRef<string[]>(ownedMerchantItemIds);
  ownedMerchantItemIdsRef.current = ownedMerchantItemIds;
  const [qaPurchasedMerchantIds, setQaPurchasedMerchantIds] = useState<string[]>([]);

  // Soulbound Cerria Tester Welcome Pass detector: whenever the player owns
  // `cerria_tester_welcome_pass` in My Things (hydrated from Supabase profile
  // or local marker), Hana detects ownership immediately and never re-shows
  // the Welcome Gift Card across reloads or devices.
  useEffect(() => {
    const activeAcct = (hud.nearWalletId || playerUid || '').trim().toLowerCase();
    let localClaimed = false;
    if (activeAcct) {
      try {
        localClaimed =
          window.localStorage.getItem(`bb_hana_tester_pass_claimed_v2:${activeAcct}`) === '1';
      } catch {
        localClaimed = false;
      }
    }
    const ownsSoulboundPass = ownedMerchantItemIds.includes(CERRIA_TESTER_WELCOME_PASS_ITEM_ID);
    if (ownsSoulboundPass || localClaimed) {
      if (!hanaWelcomeNearClaimed) {
        setHanaWelcomeNearClaimed(true);
      }
      if (ownsSoulboundPass && activeAcct && !localClaimed) {
        try {
          window.localStorage.setItem(`bb_hana_tester_pass_claimed_v2:${activeAcct}`, '1');
        } catch {
          // ignore storage failures
        }
      }
      if (localClaimed && !ownsSoulboundPass) {
        setOwnedMerchantItemIds((prev) =>
          prev.includes(CERRIA_TESTER_WELCOME_PASS_ITEM_ID)
            ? prev
            : [...prev, CERRIA_TESTER_WELCOME_PASS_ITEM_ID],
        );
      }
    }
  }, [ownedMerchantItemIds, hud.nearWalletId, playerUid, hanaWelcomeNearClaimed]);

  const passportAccountKey = (hud.nearWalletId || playerUid || 'guest_citizen').trim();
  const [citizenPassportRecord, setCitizenPassportRecord] =
    useState<CitizenPassportRecord | null>(() =>
      readCitizenPassportRecord(passportAccountKey),
    );

  useEffect(() => {
    const syncPassport = () => {
      const rec = readCitizenPassportRecord(passportAccountKey);
      setCitizenPassportRecord(rec);
      if (rec) {
        setOwnedMerchantItemIds((prev) =>
          prev.includes(SOLANA_CITIZEN_PASSPORT_ITEM_ID)
            ? prev
            : [...prev, SOLANA_CITIZEN_PASSPORT_ITEM_ID],
        );
      }
    };
    syncPassport();
    window.addEventListener(CITIZEN_PASSPORT_UPDATED_EVENT, syncPassport);
    return () => {
      window.removeEventListener(CITIZEN_PASSPORT_UPDATED_EVENT, syncPassport);
    };
  }, [passportAccountKey]);

  const collectionPassOwnership = useMemo(
    () =>
      walletHasOwnedOrListedCollectionPass({
        accountKey: passportAccountKey,
        passportRecord: citizenPassportRecord,
        ownedItemIds: ownedMerchantItemIds,
        activeListings: collectionPassListings,
      }),
    [passportAccountKey, citizenPassportRecord, ownedMerchantItemIds, collectionPassListings],
  );
  const hasVerifiedCitizenPassport = collectionPassOwnership.holdsPass;
  const hasActiveCollectionPassListing = collectionPassOwnership.hasActiveListing;

  // Heal: storefront purchases record every bought item in
  // ownedMerchantItemIds, and the tablet's owned check reads that list — but
  // My Things / ride systems read ownedScooterIds. Scooter ids that landed
  // only in the merchant list (the purchase handler used to filter on two
  // ids that do not exist in the scooter catalog) are merged here so an
  // already-bought scooter becomes rideable without buying it again.
  useEffect(() => {
    const scooterIds = ownedMerchantItemIds.filter((id) =>
      URBAN_SCOOTER_CATALOG_ITEMS.some((s) => s.id === id),
    );
    if (scooterIds.length === 0) return;
    setOwnedScooterIds((prev) => {
      const next = Array.from(new Set([...prev, ...scooterIds]));
      if (next.length === prev.length) return prev;
      try {
        window.localStorage.setItem(
          `bb_owned_scooters_v1:${dailyMissionsAccountKey}`,
          JSON.stringify(next),
        );
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, [ownedMerchantItemIds, dailyMissionsAccountKey]);

  // Non-destructive QA Director effective ownership & virtual wallet overrides.
  const effectiveOwnedApparelIds = useMemo(
    () =>
      resolveQaEffectiveIds(
        ownedApparelIds,
        QA_ALL_UNLOCKED_APPAREL_IDS,
        qaDirectorAvailable && qaDirectorState.enabled && qaDirectorState.previewApparelAndPoses,
      ),
    [
      ownedApparelIds,
      qaDirectorAvailable,
      qaDirectorState.enabled,
      qaDirectorState.previewApparelAndPoses,
    ],
  );
  const effectiveOwnedScooterIds = useMemo(
    () =>
      resolveQaEffectiveIds(
        ownedScooterIds,
        QA_ALL_UNLOCKED_SCOOTER_IDS,
        qaDirectorAvailable && qaDirectorState.enabled && qaDirectorState.previewVehicles,
      ),
    [
      ownedScooterIds,
      qaDirectorAvailable,
      qaDirectorState.enabled,
      qaDirectorState.previewVehicles,
    ],
  );
  const effectiveOwnedMerchantItemIds = useMemo(() => {
    const qaMerged = resolveQaEffectiveIds(
      ownedMerchantItemIds,
      QA_ALL_UNLOCKED_MERCHANT_IDS,
      qaDirectorAvailable && qaDirectorState.enabled && qaDirectorState.previewMerchantAndShops,
    );
    if (!qaFreeBuyActive || qaPurchasedMerchantIds.length === 0) {
      return qaMerged;
    }
    return Array.from(new Set([...qaMerged, ...qaPurchasedMerchantIds]));
  }, [
    ownedMerchantItemIds,
    qaDirectorAvailable,
    qaDirectorState.enabled,
    qaDirectorState.previewMerchantAndShops,
    qaFreeBuyActive,
    qaPurchasedMerchantIds,
  ]);
  const effectiveOwnedCafeFoodIds = useMemo(
    () =>
      resolveQaEffectiveIds(
        ownedCafeFoodIds,
        QA_ALL_UNLOCKED_CAFE_FOOD_IDS,
        qaDirectorAvailable && qaDirectorState.enabled && qaDirectorState.previewCafeGifts,
      ),
    [
      ownedCafeFoodIds,
      qaDirectorAvailable,
      qaDirectorState.enabled,
      qaDirectorState.previewCafeGifts,
    ],
  );

  // 5-Slot Quick Hotbar Loadout connecting My Things (Pocket Bag) <-> Bottom HUD Quick Bar
  const quickHotbarCatalog = useMemo(() => {
    const map = new Map<string, QuickHotbarItemDescriptor>();
    map.set(STARTER_FISHING_ROD_HOTBAR_ID, {
      id: STARTER_FISHING_ROD_HOTBAR_ID,
      kind: 'fishing_rod',
      label: 'Fishing Rod',
      shortLabel: 'Rod',
    });

    const merchantCounts = countOwnedMerchantItems([...effectiveOwnedMerchantItemIds]);
    for (const item of MERCHANT_CATALOG_ITEMS) {
      if (item.category !== 'fishing_gear') continue;
      const qty = merchantCounts[item.id] ?? 0;
      if (qty <= 0) continue;
      const cleanName = sanitizeOwnedItemLabel(item.name);
      const shortLabel = cleanName.split(/\s+/).slice(-2).join(' ').slice(0, 10);
      const id = makeGearHotbarId(item.id);
      map.set(id, {
        id,
        kind: 'fishing_gear',
        label: cleanName,
        shortLabel,
        gearId: item.id,
        qty,
      });
    }

    for (const scooter of URBAN_SCOOTER_CATALOG_ITEMS) {
      if (!effectiveOwnedScooterIds.includes(scooter.id)) continue;
      const cleanName = sanitizeOwnedItemLabel(scooter.name);
      const id = makeScooterHotbarId(scooter.kind);
      map.set(id, {
        id,
        kind: 'scooter',
        label: cleanName,
        shortLabel: scooter.kind === 'electric_scooter_bike' ? 'E-Bike' : 'Scooter',
        scooterKind: scooter.kind,
      });
    }

    const giftItems = filterGiftPickerItems(effectiveOwnedCafeFoodIds);
    const giftCounts = new Map<string, { name: string; qty: number }>();
    for (const g of giftItems) {
      const prev = giftCounts.get(g.itemId);
      giftCounts.set(g.itemId, { name: g.name, qty: (prev?.qty ?? 0) + 1 });
    }
    for (const [giftItemId, info] of giftCounts.entries()) {
      const id = makeGiftHotbarId(giftItemId);
      map.set(id, {
        id,
        kind: 'gift',
        label: info.name,
        shortLabel: info.name.split(/\s+/)[0].slice(0, 9),
        giftItemId,
        qty: info.qty,
      });
    }
    return map;
  }, [effectiveOwnedMerchantItemIds, effectiveOwnedScooterIds, effectiveOwnedCafeFoodIds]);

  const [storedHotbarSlots, setStoredHotbarSlots] = useState<QuickHotbarSlots | null>(() =>
    readStoredHotbarSlots(),
  );

  const effectiveHotbarSlots = useMemo<QuickHotbarSlots>(() => {
    const availableIds = new Set(quickHotbarCatalog.keys());
    if (!storedHotbarSlots) {
      return createDefaultHotbarSlots(Array.from(quickHotbarCatalog.values()));
    }
    return sanitizeHotbarSlots(storedHotbarSlots, availableIds);
  }, [storedHotbarSlots, quickHotbarCatalog]);

  const handlePinHotbarItem = useCallback(
    (itemId: string, preferredSlotIndex?: number) => {
      const next = pinItemToHotbar(effectiveHotbarSlots, itemId, preferredSlotIndex);
      setStoredHotbarSlots(next);
      writeStoredHotbarSlots(next);
    },
    [effectiveHotbarSlots],
  );

  const handleUnpinHotbarSlot = useCallback(
    (slotIndex: number) => {
      const next = unpinHotbarSlot(effectiveHotbarSlots, slotIndex);
      setStoredHotbarSlots(next);
      writeStoredHotbarSlots(next);
    },
    [effectiveHotbarSlots],
  );

  const handleMoveHotbarSlot = useCallback(
    (slotIndex: number, direction: -1 | 1) => {
      const next = moveHotbarSlot(effectiveHotbarSlots, slotIndex, direction);
      setStoredHotbarSlots(next);
      writeStoredHotbarSlots(next);
    },
    [effectiveHotbarSlots],
  );
  const effectiveGold =
    hud.gold + (qaDirectorAvailable && qaDirectorState.enabled ? qaDirectorState.qaBonusCerbuck : 0);
  const effectiveHasHouseOwnership = Boolean(
    hasHouseOwnership ||
      hud.nearHasGamepassNft ||
      (qaDirectorAvailable && qaDirectorState.enabled && qaHasHouseOwnership),
  );

  // Commercial Lot Rental Actions: Production (Server Quote + On-Chain RESPITE) vs QA Free Simulation
  const handleRentLotAction = useCallback(async (): Promise<LotRentActionResult> => {
    if (!selectedRentalLotId) {
      return { ok: false, error: 'No commercial lot selected.' };
    }
    if (FLAGSHIP_RESERVED_LOT_IDS.has(selectedRentalLotId)) {
      return {
        ok: false,
        error: 'This lot already has a permanent flagship building and cannot be rented.',
      };
    }
    if (qaFreeBuyActive) {
      qaShopDirtyRef.current = true;
      const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
      const res = startSimulatedLotRental({
        store: lotRentalStore,
        lotId: selectedRentalLotId,
        accountId: acct,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setLotRentalStore(res.store);
      return { ok: true };
    }

    const acct = (hud.nearWalletId || playerUid || '').trim();
    if (!acct) {
      return { ok: false, error: 'Wallet sign-in is required to rent this commercial lot.' };
    }
    const quoteRes = await requestLotRentQuote({
      lotId: selectedRentalLotId,
      playerAccount: acct,
    });
    if (!quoteRes.ok) {
      return { ok: false, error: quoteRes.error };
    }
    const { quote, config } = quoteRes;
    if (respiteBalance < quote.amountRespite) {
      return {
        ok: false,
        error: `Insufficient RESPITE balance (${respiteBalance.toLocaleString()} / ${quote.amountRespite} RESPITE).`,
      };
    }

    const quotedRentSol = (quote as { amountSol?: unknown }).amountSol;
    const rentLamports =
      typeof quotedRentSol === 'number' && Number.isFinite(quotedRentSol) && quotedRentSol > 0
        ? solToLamports(quotedRentSol)
        : respiteToLamports(quote.amountRespite, liveSolUsdPrice);
    const quotedRentUsd = (quote as { amountUsd?: unknown }).amountUsd;
    const rentAmountUsd =
      typeof quotedRentUsd === 'number' && Number.isFinite(quotedRentUsd) && quotedRentUsd > 0
        ? quotedRentUsd
        : respiteToUsd(quote.amountRespite);

    const txRes = await executeSolanaMarketAction({
      signerAccountId: acct,
      methodName: 'rent_commercial_lot',
      args: {
        lot_id: quote.lotId,
        amount: String(Math.floor(quote.amountRespite)),
        term_days: Math.floor(quote.termDays),
        grace_period_days: Math.floor(config.gracePeriodDays),
        expires_at_ms: Math.floor(quote.expiresAtMs),
        signature_hex: quote.signatureHex,
      },
      lamports: rentLamports,
      tokenAmountUi: quote.amountRespite,
      tokenSymbol: 'RESPITE',
      amountUsd: rentAmountUsd,
    });
    if (!txRes.ok || !txRes.txHash) {
      return {
        ok: false,
        error: txRes.error || lastWalletActionErrorRef.current || 'Wallet transaction was cancelled or failed.',
      };
    }

    qaShopDirtyRef.current = false;
    const resolvedActor = txRes.signerAccountId || hudRef.current.nearWalletId || acct;
    const nextRespite = Math.max(0, respiteBalance - quote.amountRespite);
    setRespiteBalance(nextRespite);

    setLotRentalStore((prev) => {
      const applied = applyPaidLotRentalRecord({
        store: prev,
        lotId: selectedRentalLotId,
        accountId: resolvedActor,
        amountRespite: quote.amountRespite,
        termDays: quote.termDays,
        gracePeriodDays: config.gracePeriodDays,
      });
      return applied.ok ? applied.store : prev;
    });
    return { ok: true, txHash: txRes.txHash, explorerUrl: txRes.explorerUrl };
  }, [
    executeSolanaMarketAction,
    hud.nearWalletId,
    liveSolUsdPrice,
    lotRentalStore,
    playerUid,
    qaFreeBuyActive,
    respiteBalance,
    selectedRentalLotId,
  ]);

  const handleExtendLotAction = useCallback(async (): Promise<LotRentActionResult> => {
    if (!selectedRentalLotId) {
      return { ok: false, error: 'No commercial lot selected.' };
    }
    if (qaFreeBuyActive) {
      qaShopDirtyRef.current = true;
      const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
      const res = extendSimulatedLotRental({
        store: lotRentalStore,
        lotId: selectedRentalLotId,
        accountId: acct,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setLotRentalStore(res.store);
      return { ok: true };
    }

    const acct = (hud.nearWalletId || playerUid || '').trim();
    if (!acct) {
      return { ok: false, error: 'Wallet sign-in is required to extend this commercial lot.' };
    }
    const quoteRes = await requestLotRentQuote({
      lotId: selectedRentalLotId,
      playerAccount: acct,
    });
    if (!quoteRes.ok) {
      return { ok: false, error: quoteRes.error };
    }
    const { quote } = quoteRes;
    if (respiteBalance < quote.amountRespite) {
      return {
        ok: false,
        error: `Insufficient RESPITE balance (${respiteBalance.toLocaleString()} / ${quote.amountRespite} RESPITE).`,
      };
    }

    const quotedExtendSol = (quote as { amountSol?: unknown }).amountSol;
    const extendLamports =
      typeof quotedExtendSol === 'number' &&
      Number.isFinite(quotedExtendSol) &&
      quotedExtendSol > 0
        ? solToLamports(quotedExtendSol)
        : respiteToLamports(quote.amountRespite, liveSolUsdPrice);
    const quotedExtendUsd = (quote as { amountUsd?: unknown }).amountUsd;
    const extendAmountUsd =
      typeof quotedExtendUsd === 'number' &&
      Number.isFinite(quotedExtendUsd) &&
      quotedExtendUsd > 0
        ? quotedExtendUsd
        : respiteToUsd(quote.amountRespite);

    const txRes = await executeSolanaMarketAction({
      signerAccountId: acct,
      methodName: 'rent_commercial_lot',
      args: {
        lot_id: quote.lotId,
        amount: String(Math.floor(quote.amountRespite)),
        term_days: Math.floor(quote.termDays),
        expires_at_ms: Math.floor(quote.expiresAtMs),
        signature_hex: quote.signatureHex,
      },
      lamports: extendLamports,
      tokenAmountUi: quote.amountRespite,
      tokenSymbol: 'RESPITE',
      amountUsd: extendAmountUsd,
    });
    if (!txRes.ok || !txRes.txHash) {
      return {
        ok: false,
        error: txRes.error || lastWalletActionErrorRef.current || 'Wallet transaction was cancelled or failed.',
      };
    }

    qaShopDirtyRef.current = false;
    const resolvedActor = txRes.signerAccountId || hudRef.current.nearWalletId || acct;
    const nextRespite = Math.max(0, respiteBalance - quote.amountRespite);
    setRespiteBalance(nextRespite);

    setLotRentalStore((prev) => {
      const applied = applyPaidLotRentalExtension({
        store: prev,
        lotId: selectedRentalLotId,
        accountId: resolvedActor,
        termDays: quote.termDays,
      });
      return applied.ok ? applied.store : prev;
    });
    return { ok: true, txHash: txRes.txHash, explorerUrl: txRes.explorerUrl };
  }, [
    executeSolanaMarketAction,
    hud.nearWalletId,
    liveSolUsdPrice,
    lotRentalStore,
    playerUid,
    qaFreeBuyActive,
    respiteBalance,
    selectedRentalLotId,
  ]);

  const handleEndLotAction = useCallback(() => {
    if (!selectedRentalLotId) return;
    if (qaFreeBuyActive) qaShopDirtyRef.current = true;
    const acct = (
      hud.nearWalletId ||
      playerUid ||
      (qaFreeBuyActive ? 'qa_tester' : '')
    ).trim();
    const res = endSimulatedLotRental({
      store: lotRentalStore,
      lotId: selectedRentalLotId,
      accountId: acct,
    });
    if (res.ok) {
      setLotRentalStore(res.store);
      setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
    }
  }, [hud.nearWalletId, lotRentalStore, playerUid, qaFreeBuyActive, selectedRentalLotId]);

  const handlePlaceLotBuildingAction = useCallback(
    (formId: string) => {
      if (!selectedRentalLotId) return;
      if (qaFreeBuyActive) {
        qaShopDirtyRef.current = true;
        const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
        const res = placeSimulatedBuildingOnLot({
          store: lotRentalStore,
          lotId: selectedRentalLotId,
          accountId: acct,
          buildingFormId: formId as ShopBuildingFormId,
        });
        if (res.ok) {
          setLotRentalStore(res.store);
          setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
        }
        return;
      }

      const acct = (hud.nearWalletId || playerUid || '').trim();
      const res = placeBuildingFromMyThingsOnLot({
        store: lotRentalStore,
        lotId: selectedRentalLotId,
        accountId: acct,
        buildingFormId: formId as ShopBuildingFormId,
        ownedCatalogItemIds: effectiveOwnedMerchantItemIds,
      });
      if (res.ok) {
        setLotRentalStore(res.store);
        setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
      }
    },
    [
      effectiveOwnedMerchantItemIds,
      hud.nearWalletId,
      lotRentalStore,
      playerUid,
      qaFreeBuyActive,
      selectedRentalLotId,
    ],
  );

  const handleRemoveLotBuildingAction = useCallback(() => {
    if (!selectedRentalLotId) return;
    if (qaFreeBuyActive) qaShopDirtyRef.current = true;
    const acct = (
      hud.nearWalletId ||
      playerUid ||
      (qaFreeBuyActive ? 'qa_tester' : '')
    ).trim();
    const res = removeSimulatedBuildingFromLot({
      store: lotRentalStore,
      lotId: selectedRentalLotId,
      accountId: acct,
    });
    if (res.ok) {
      setLotRentalStore(res.store);
      setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
    }
  }, [hud.nearWalletId, lotRentalStore, playerUid, qaFreeBuyActive, selectedRentalLotId]);

  // Dev-only QA Director keyboard shortcut (Ctrl+Shift+Q) & live arena telemetry listener
  useEffect(() => {
    if (!qaDirectorAvailable) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setQaDirectorState((prev) => ({ ...prev, drawerOpen: !prev.drawerOpen }));
      }
    };
    const onTelemetry = (ev: Event) => {
      const detail = (ev as CustomEvent<QaArenaTelemetrySnapshot>).detail;
      if (detail) setQaTelemetry(detail);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(QA_DIRECTOR_TELEMETRY_EVENT, onTelemetry);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(QA_DIRECTOR_TELEMETRY_EVENT, onTelemetry);
    };
  }, [qaDirectorAvailable]);

  useEffect(() => {
    if (!qaDirectorAvailable) return;
    dispatchQaArenaCommand({
      type: 'set_telemetry_active',
      active: qaDirectorState.drawerOpen,
    });
  }, [qaDirectorAvailable, qaDirectorState.drawerOpen]);

  useEffect(() => {
    if (!qaDirectorAvailable) return;
    dispatchQaArenaCommand({
      type: 'set_debug_pathfinder',
      enabled: qaDirectorState.enabled && qaDirectorState.debugPathfinder3D,
    });
  }, [qaDirectorAvailable, qaDirectorState.enabled, qaDirectorState.debugPathfinder3D]);

  useEffect(() => {
    if (!qaDirectorAvailable) return;
    dispatchQaArenaCommand({
      type: 'set_world_hour_override',
      hour: qaDirectorState.enabled ? qaDirectorState.worldHourOverride : null,
    });
  }, [qaDirectorAvailable, qaDirectorState.enabled, qaDirectorState.worldHourOverride]);

  useEffect(() => {
    if (!qaDirectorAvailable) return;
    dispatchQaArenaCommand({
      type: 'set_shop_qa_visuals',
      previewAllBuildings: qaDirectorState.enabled && qaDirectorState.previewAllShopBuildings,
      debugBounds3D: qaDirectorState.enabled && qaDirectorState.debugShopBounds3D,
    });
  }, [
    qaDirectorAvailable,
    qaDirectorState.enabled,
    qaDirectorState.previewAllShopBuildings,
    qaDirectorState.debugShopBounds3D,
  ]);

  const handleQaUpdateState = useCallback((patch: Partial<QaDirectorState>) => {
    setQaDirectorState((prev) => {
      const next = { ...prev, ...patch };
      if (prev.enabled && !next.enabled) {
        if (qaClosenessDirtyRef.current) {
          const restored = cloneNpcClosenessStore(realNpcClosenessSnapshotRef.current);
          npcClosenessStoreRef.current = restored;
          setNpcClosenessStore(restored);
          qaClosenessDirtyRef.current = false;
        }
        if (qaShopDirtyRef.current) {
          qaShopDirtyRef.current = false;
          setLotRentalStore(cloneLotRentalStore(realLotRentalSnapshotRef.current));
        }
        if (qaDailyMissionsDirtyRef.current) {
          qaDailyMissionsDirtyRef.current = false;
          const restoredMissions = cloneDailyMissionsState(realDailyMissionsSnapshotRef.current);
          dailyMissionsStateRef.current = restoredMissions;
          setDailyMissionsState(restoredMissions);
        }
        setQaPurchasedMerchantIds([]);
        setQaHasHouseOwnership(false);
      }
      return next;
    });
  }, []);

  const handleQaRestoreOriginalSnapshot = useCallback(() => {
    const restored = cloneNpcClosenessStore(realNpcClosenessSnapshotRef.current);
    npcClosenessStoreRef.current = restored;
    setNpcClosenessStore(restored);
    qaClosenessDirtyRef.current = false;
    if (qaShopDirtyRef.current) {
      qaShopDirtyRef.current = false;
      setLotRentalStore(cloneLotRentalStore(realLotRentalSnapshotRef.current));
    }
    if (qaDailyMissionsDirtyRef.current) {
      qaDailyMissionsDirtyRef.current = false;
      const restoredMissions = cloneDailyMissionsState(realDailyMissionsSnapshotRef.current);
      dailyMissionsStateRef.current = restoredMissions;
      setDailyMissionsState(restoredMissions);
    }
    setQaPurchasedMerchantIds([]);
    setQaHasHouseOwnership(false);
    setQaDirectorState((prev) => ({
      ...prev,
      enabled: false,
      previewApparelAndPoses: false,
      previewVehicles: false,
      previewMerchantAndShops: false,
      previewCafeGifts: false,
      qaBonusCerbuck: 0,
      freeBuyAndLotSim: false,
      debugPathfinder3D: false,
      previewAllShopBuildings: false,
      debugShopBounds3D: false,
      worldHourOverride: null,
    }));
  }, []);

  const handleQaPlaceShopBuilding = useCallback(
    (lotId: string, formId: ShopBuildingFormId | null) => {
      const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
      setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
      qaShopDirtyRef.current = true;
      setSelectedRentalLotId(lotId);
      setLotRentalStore((prev) =>
        applyQaShopPlaceBuilding({
          store: prev,
          lotId,
          accountId: acct,
          formId,
        }),
      );
    },
    [hud.nearWalletId, playerUid],
  );

  const handleQaSetShopLeasePreset = useCallback(
    (lotId: string, preset: QaShopLeaseStatePreset) => {
      const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
      setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
      qaShopDirtyRef.current = true;
      setSelectedRentalLotId(lotId);
      setLotRentalStore((prev) =>
        applyQaShopLotStateMutation({
          store: prev,
          lotId,
          accountId: acct,
          preset,
        }),
      );
    },
    [hud.nearWalletId, playerUid],
  );

  const handleQaSetShopBillboardPreset = useCallback(
    (lotId: string, preset: QaBillboardTestPreset) => {
      const acct = (hud.nearWalletId || playerUid || 'qa_tester').trim();
      setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
      qaShopDirtyRef.current = true;
      setSelectedRentalLotId(lotId);
      setLotRentalStore((prev) =>
        applyQaShopBillboardPreset({
          store: prev,
          lotId,
          accountId: acct,
          preset,
        }),
      );
    },
    [hud.nearWalletId, playerUid],
  );

  const handleQaTeleportToLot = useCallback((lotId: string) => {
    setSelectedRentalLotId(lotId);
    dispatchQaArenaCommand({ type: 'teleport_to_lot', lotId });
  }, []);

  const handleQaOpenLotRentalModal = useCallback((lotId: string) => {
    setSelectedRentalLotId(lotId);
    setIsLotRentalModalOpen(true);
  }, []);

  const handleQaResetShopsOverride = useCallback(() => {
    qaShopDirtyRef.current = false;
    setLotRentalStore(cloneLotRentalStore(realLotRentalSnapshotRef.current));
    setQaDirectorState((prev) => ({
      ...prev,
      previewAllShopBuildings: false,
      debugShopBounds3D: false,
    }));
  }, []);

  const handleQaSetNpcClosenessPreset = useCallback((target: NpcId | 'all', score: number) => {
    setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
    qaClosenessDirtyRef.current = true;
    const nextStore = applyQaClosenessPreset(npcClosenessStoreRef.current, target, score, {
      clearDailyLocks: true,
    });
    npcClosenessStoreRef.current = nextStore;
    setNpcClosenessStore(nextStore);
  }, []);

  const handleQaSimulateNpcDecay = useCallback((target: NpcId | 'all', days: number) => {
    setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
    qaClosenessDirtyRef.current = true;
    const nextStore = simulateQaAbsenceDecay(npcClosenessStoreRef.current, target, days);
    npcClosenessStoreRef.current = nextStore;
    setNpcClosenessStore(nextStore);
  }, []);

  const handleQaTriggerProactiveTopic = useCallback(
    (npcId: NpcId) => {
      if (npcId === 'hana' || npcId === 'kai' || npcId === 'nadia') {
        openMerchantInChatSession(
          npcId === 'hana'
            ? 'lobby_cafe'
            : npcId === 'kai'
              ? 'beach_house'
              : 'central_plaza',
        );
      } else {
        openCitizenDialogueForId(npcIdToCitizenId(npcId), 'sesi_chat');
      }
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent<{ npcId: NpcId }>(NPC_PROACTIVE_TOPIC_EVENT, { detail: { npcId } }),
        );
      }, 150);
    },
    [openCitizenDialogueForId, openMerchantInChatSession],
  );

  const handleQaTriggerGiftTest = useCallback(
    (npcId: NpcId) => {
      const sampleId = CAFE_MENU_ITEMS[0]?.id ?? 'cafe_iced_latte';
      const sampleName = CAFE_MENU_ITEMS[0]?.name ?? 'Iced Latte';
      const outcome = handleGiveNpcOwnedGift(npcId, sampleId);
      window.dispatchEvent(
        new CustomEvent('npc-chat-gift-sent', {
          detail: {
            npcId,
            itemName: outcome.itemName || sampleName,
            accepted: outcome.accepted,
            reactionLine: outcome.reactionLine,
          },
        }),
      );
    },
    [handleGiveNpcOwnedGift],
  );

  // 3D house placements persist in bb_house_interiors.placed_furniture as
  // [legacySlotObject, ...placed3dEntries]; these refs track the latest
  // known pieces so every writer (slot assign, theme select, studio edits)
  // writes the combined array instead of wiping the other half.
  type SavedPlaced3dEntry = {
    kind: 'placed3d';
    instanceId: string;
    catalogId: string;
    x: number;
    z: number;
    ry: number;
    floorLevel?: 1 | 2;
  };
  const housePersistRef = useRef<{
    slot: HouseInteriorPlacementState | null;
    theme: string;
    placed3d: SavedPlaced3dEntry[];
  }>({ slot: null, theme: 'theme_japanese_zen', placed3d: [] });
  const savedHousePlacementsRef = useRef<SavedPlaced3dEntry[]>([]);
  const houseLoadAppliedRef = useRef(false);
  const houseUserEditedRef = useRef(false);
  const houseFlushTimerRef = useRef<number | null>(null);
  const [placedFurnitureCounts, setPlacedFurnitureCounts] = useState<Record<string, number>>({});

  const loadSavedHouseInterior = useCallback(
    async (account: string, ownedIds: readonly string[]) => {
      const interior = await fetchHouseInteriorFromSupabase(account);
      if (!interior) return;
      if (interior.active_theme_id) {
        setActiveHouseThemeId(interior.active_theme_id);
        housePersistRef.current.theme = interior.active_theme_id;
      }
      const rows = Array.isArray(interior.placed_furniture)
        ? interior.placed_furniture
        : [];
      const firstPlacement = rows[0] as HouseInteriorPlacementState | undefined;
      if (
        firstPlacement &&
        typeof firstPlacement === 'object' &&
        !('kind' in firstPlacement)
      ) {
        setInteriorPlacement((prev) => {
          const merged = { ...prev, ...firstPlacement };
          housePersistRef.current.slot = merged;
          return merged;
        });
      }
      // Saved 3D placements: never resurrect more copies of an item than
      // the player actually owns.
      const ownedCounts = countOwnedMerchantItems(ownedIds);
      const placedCounts: Record<string, number> = {};
      const entries: SavedPlaced3dEntry[] = [];
      for (const row of rows) {
        const e = row as Partial<SavedPlaced3dEntry>;
        if (!e || e.kind !== 'placed3d' || typeof e.catalogId !== 'string') continue;
        if ((placedCounts[e.catalogId] ?? 0) >= (ownedCounts[e.catalogId] ?? 0)) continue;
        placedCounts[e.catalogId] = (placedCounts[e.catalogId] ?? 0) + 1;
        entries.push({
          kind: 'placed3d',
          instanceId:
            typeof e.instanceId === 'string' && e.instanceId
              ? e.instanceId
              : `inst_${e.catalogId}_${entries.length}`,
          catalogId: e.catalogId,
          x: Math.round((Number(e.x) || 0) * 1000) / 1000,
          z: Math.round((Number(e.z) || 0) * 1000) / 1000,
          ry: Math.round((Number(e.ry) || 0) * 1000) / 1000,
          ...(e.floorLevel === 2 ? { floorLevel: 2 as const } : {}),
        });
        if (entries.length >= 60) break;
      }
      savedHousePlacementsRef.current = entries;
      housePersistRef.current.placed3d = entries;
    },
    [],
  );

  const flushHouseInteriorPersist = useCallback(() => {
    const actorAccount = hudRef.current.nearWalletId || '';
    if (!actorAccount) return;
    const pieces: unknown[] = [];
    if (housePersistRef.current.slot) pieces.push(housePersistRef.current.slot);
    pieces.push(...housePersistRef.current.placed3d);
    void syncHouseInteriorToSupabase({
      ownerNearAccount: actorAccount,
      activeThemeId: housePersistRef.current.theme,
      daylightHour: 14.5,
      placedFurniture: pieces,
    }).then((ok) => {
      if (!ok) console.warn('[cerria] house interior persist failed (sync returned false)');
    });
  }, []);

  // Studio edits stream in from the Arena: persist them (debounced) as the
  // placed3d half of the interior row and mirror per-item placed counts for
  // the Bag. Replays of the saved list emit the identical entries back and
  // are recognized by signature, so loading never triggers a save loop.
  useEffect(() => {
    const onHouseState = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          placedItems?: Array<{
            instanceId: string;
            catalogId: string;
            x: number;
            z: number;
            ry: number;
            floorLevel?: 1 | 2;
          }>;
        }>
      ).detail;
      if (!detail?.placedItems) return;
      const entries: SavedPlaced3dEntry[] = detail.placedItems.slice(0, 60).map((it) => ({
        kind: 'placed3d' as const,
        instanceId: it.instanceId,
        catalogId: it.catalogId,
        x: Math.round((it.x || 0) * 1000) / 1000,
        z: Math.round((it.z || 0) * 1000) / 1000,
        ry: Math.round((it.ry || 0) * 1000) / 1000,
        ...(it.floorLevel === 2 ? { floorLevel: 2 as const } : {}),
      }));
      if (JSON.stringify(entries) === JSON.stringify(housePersistRef.current.placed3d)) return;
      houseUserEditedRef.current = true;
      housePersistRef.current.placed3d = entries;
      const counts: Record<string, number> = {};
      for (const e of entries) counts[e.catalogId] = (counts[e.catalogId] ?? 0) + 1;
      setPlacedFurnitureCounts(counts);
      if (houseFlushTimerRef.current) window.clearTimeout(houseFlushTimerRef.current);
      houseFlushTimerRef.current = window.setTimeout(() => flushHouseInteriorPersist(), 900);
    };
    window.addEventListener('house-interior-state-updated', onHouseState);
    return () => window.removeEventListener('house-interior-state-updated', onHouseState);
  }, [flushHouseInteriorPersist]);

  // Once the Arena is alive (first HUD ticks in 'playing'), hand it the
  // saved placements exactly once — unless the player already edited the
  // room this session, in which case their edits are the truth.
  useEffect(() => {
    if (gameState !== 'playing') return;
    if (houseLoadAppliedRef.current || houseUserEditedRef.current) return;
    const entries = savedHousePlacementsRef.current;
    if (entries.length === 0) return;
    houseLoadAppliedRef.current = true;
    window.dispatchEvent(
      new CustomEvent('sync-npc-camera-mode', { detail: { loadPlacedItems: entries } }),
    );
  }, [gameState, hud]);
  const [propertyListings, setPropertyListings] = useState<DbPropertyListingRow[]>([]);
  const [busyPropertyListingId, setBusyPropertyListingId] = useState<string | null>(null);

  // Property marketplace board (Hana): hydrated from active Solana property listings
  const refreshPropertyListings = useCallback(async () => {
    setPropertyListings((prev) => prev);
  }, []);

  useEffect(() => {
    void refreshPropertyListings();
  }, [refreshPropertyListings]);
  const [activeHouseThemeId, setActiveHouseThemeId] = useState<string>('theme_japanese_zen');
  const [interiorPlacement, setInteriorPlacement] = useState<HouseInteriorPlacementState>({
    center_table: null,
    left_wall: null,
    right_wall: null,
    corner_plant: null,
    trophy_pedestal: null,
    rotationStepBySlot: {
      center_table: 0,
      left_wall: 0,
      right_wall: 0,
      corner_plant: 0,
      trophy_pedestal: 0,
    },
  });
  const [resetTrigger, setResetTrigger] = useState<number>(0);
  const [socialChatText, setSocialChatText] = useState<string>('');
  const prevNpcChatActiveRef = useRef<boolean>(false);
  useEffect(() => {
    const isNpcNow = activeSpecialModal === 'npc_merchant';
    if (prevNpcChatActiveRef.current !== isNpcNow) {
      prevNpcChatActiveRef.current = isNpcNow;
      setSocialChatText('');
    }
  }, [activeSpecialModal]);
  const [chatBubbleBgColor, setChatBubbleBgColor] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('bb_chat_bubble_style_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { bgColor?: string };
        return sanitizeHexColor(parsed.bgColor, '#ffffff');
      }
    } catch {
      // ignore storage errors
    }
    return '#ffffff';
  });
  const [chatBubbleTextColor, setChatBubbleTextColor] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('bb_chat_bubble_style_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { bgColor?: string; textColor?: string };
        return resolveBubbleStyle(parsed.bgColor, parsed.textColor).textColor;
      }
    } catch {
      // ignore storage errors
    }
    return '#0f172a';
  });
  const [isBubbleColorPickerOpen, setIsBubbleColorPickerOpen] = useState<boolean>(false);
  const bubbleColorPickerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isBubbleColorPickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (bubbleColorPickerRef.current && !bubbleColorPickerRef.current.contains(e.target as Node)) {
        setIsBubbleColorPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [isBubbleColorPickerOpen]);
  const [isSocialChatModalOpen, setIsSocialChatModalOpen] = useState<boolean>(false);
  const [isSmartphoneOsOpen, setIsSmartphoneOsOpen] = useState<boolean>(false);
  const [smartphoneNavStack, setSmartphoneNavStack] = useState<SmartphoneAppId[]>(['home']);
  const activeSmartphoneApp: SmartphoneAppId =
    smartphoneNavStack[smartphoneNavStack.length - 1] ?? 'home';
  const isPhoneAppActive = (app: SmartphoneAppId): boolean =>
    isSmartphoneOsOpen && activeSmartphoneApp === app;
  const [isQuickPoseModalOpen, setIsQuickPoseModalOpen] = useState<boolean>(false);
  const [isSelfieCameraOpen, setIsSelfieCameraOpen] = useState<boolean>(false);
  const [isPersonalWalletModalOpen, setIsPersonalWalletModalOpen] = useState<boolean>(false);
  const [isPersonalBagModalOpen, setIsPersonalBagModalOpen] = useState<boolean>(false);
  const [isGearModalOpen, setIsGearModalOpen] = useState<boolean>(false);
  const isGuestTourMode = onboardingAuthMode !== 'wallet' && !hud.nearWalletId;
  const [guestLockedPrompt, setGuestLockedPrompt] = useState<string | null>(null);
  const [controlHintIdx, setControlHintIdx] = useState<number>(0);
  useEffect(() => {
    if (gameState !== 'playing' || onboardingStep !== 'completed') return;
    const timer = window.setInterval(() => {
      setControlHintIdx((prev) => (prev + 1) % 4);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [gameState, onboardingStep]);
  const isWalletModalVisible =
    !isGuestTourMode && (isPersonalWalletModalOpen || isPhoneAppActive('wallet'));
  const isBagModalVisible =
    isPersonalBagModalOpen || isGearModalOpen || isPhoneAppActive('my_things');
  const isMissionsModalVisible = isDailyMissionsModalOpen || isPhoneAppActive('missions');
  const isSocialChatVisible =
    isSocialChatModalOpen || isPhoneAppActive('messages') || isPhoneAppActive('contacts');
  const [equippedScooterKind, setEquippedScooterKind] = useState<UrbanScooterKind | null>(null);
  equippedScooterKindRef.current = equippedScooterKind;
  const [myThingsTab, setMyThingsTab] = useState<MyThingsSectionId>('items');
  const [selectedPrivateUser, setSelectedPrivateUser] = useState<NearbyEntityUser | null>(null);
  const [unreadPrivateCount, setUnreadPrivateCount] = useState<number>(0);
  const [unreadLetterCount, setUnreadLetterCount] = useState<number>(0);
  const [inboxLetters, setInboxLetters] = useState<CerriaLetter[]>([]);
  const inboxLettersRef = useRef<CerriaLetter[]>([]);
  inboxLettersRef.current = inboxLetters;
  const [liveIncomingFriendSignals, setLiveIncomingFriendSignals] = useState<
    LiveIncomingFriendSignal[]
  >([]);
  const [floatingFriendRequestToast, setFloatingFriendRequestToast] =
    useState<IncomingFriendRequestItem | null>(null);
  const [floatingFriendAcceptedToast, setFloatingFriendAcceptedToast] = useState<string | null>(
    null,
  );
  const [localSystemToast, setLocalSystemToast] = useState<{
    text: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);
  const localSystemToastTimerRef = useRef<number | null>(null);
  const showLocalSystemToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const clean = String(text || '').trim();
      if (!clean) return;
      setLocalSystemToast({ text: clean, tone });
      if (localSystemToastTimerRef.current !== null) {
        window.clearTimeout(localSystemToastTimerRef.current);
      }
      localSystemToastTimerRef.current = window.setTimeout(() => {
        setLocalSystemToast(null);
        localSystemToastTimerRef.current = null;
      }, 4000);
    },
    [],
  );
  const [respondingFriendRequestAccount, setRespondingFriendRequestAccount] = useState<
    string | null
  >(null);
  const [latestUnreadLetter, setLatestUnreadLetter] = useState<CerriaLetter | null>(null);
  const [cityFeedPosts, setCityFeedPosts] = useState<CityFeedPost[]>(() =>
    readCachedCityFeedPosts(),
  );
  const [lastSeenCityFeedAtMs, setLastSeenCityFeedAtMs] = useState<number>(0);

  // Wallet locks again whenever the phone (or standalone wallet) closes, unless a timed unlock session is active.
  useEffect(() => {
    if (!isSmartphoneOsOpen && !isPersonalWalletModalOpen) {
      setIsWalletPinUnlocked(isWalletPinSessionUnlocked(hud.nearWalletId || ''));
    }
  }, [isSmartphoneOsOpen, isPersonalWalletModalOpen, hud.nearWalletId]);

  // Tick pending transaction expiry countdown and auto-reject expired requests.
  useEffect(() => {
    if (pendingWalletTxs.length === 0) return;
    const tick = () => {
      const now = Date.now();
      setPendingTxNowMs(now);
      setPendingWalletTxs((prev) => {
        let changed = false;
        const next: PendingWalletTxItem[] = [];
        for (const tx of prev) {
          if (isPendingTxExpired(tx, now)) {
            if (!tx.resolved) {
              tx.resolved = true;
              tx.resolve(false);
              changed = true;
            }
            // Keep expired card visible only if player is currently viewing Wallet
            if (isWalletModalVisible) {
              next.push(tx);
            } else {
              changed = true;
            }
          } else {
            next.push(tx);
          }
        }
        return changed ? next : prev;
      });
    };
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [pendingWalletTxs.length, isWalletModalVisible]);

  // Keep Home dynamic banner fresh with City Feed updates from followed accounts.
  useEffect(() => {
    const onFeedUpdated = () => {
      setCityFeedPosts(readCachedCityFeedPosts());
    };
    window.addEventListener(CITY_FEED_UPDATED_EVENT, onFeedUpdated);
    return () => window.removeEventListener(CITY_FEED_UPDATED_EVENT, onFeedUpdated);
  }, []);

  useEffect(() => {
    if (!isSmartphoneOsOpen) return;
    let cancelled = false;
    void fetchCityFeedPosts().then((posts) => {
      if (!cancelled) {
        setCityFeedPosts(posts);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isSmartphoneOsOpen]);
  // New-asset notification: counts owned items (merchant NFT copies, scooters,
  // the house deed) that arrived since the player last opened their wallet.
  const [newAssetCount, setNewAssetCount] = useState<number>(0);
  useEffect(() => {
    const account = dailyMissionsAccountKey;
    if (!account || account === 'guest') {
      setOnboardingSwapDone(false);
      setOnboardingMissionsSeen(false);
      return;
    }
    try {
      setOnboardingSwapDone(
        window.localStorage.getItem(`bb_onboarding_swap_v1:${account}`) === '1',
      );
      setOnboardingMissionsSeen(
        window.localStorage.getItem(`bb_onboarding_missions_seen_v1:${account}`) === '1',
      );
    } catch {
      // ignore storage failures
    }
  }, [dailyMissionsAccountKey]);
  useEffect(() => {
    if (!isMissionsModalVisible || onboardingMissionsSeen) return;
    setOnboardingMissionsSeen(true);
    const account = dailyMissionsAccountKey;
    if (account && account !== 'guest') {
      try {
        window.localStorage.setItem(`bb_onboarding_missions_seen_v1:${account}`, '1');
      } catch {
        // ignore storage failures
      }
    }
  }, [isMissionsModalVisible, onboardingMissionsSeen, dailyMissionsAccountKey]);
  const assetSeenRef = useRef<{
    account: string;
    seen: Record<string, number> | null;
    armedAt: number;
  }>({ account: '', seen: null, armedAt: 0 });
  useEffect(() => {
    const account = dailyMissionsAccountKey;
    if (!account || account === 'guest') {
      setNewAssetCount(0);
      return;
    }
    const current: Record<string, number> = {};
    for (const id of ownedMerchantItemIds) {
      current[`item:${id}`] = (current[`item:${id}`] ?? 0) + 1;
    }
    for (const id of ownedScooterIds) {
      current[`vehicle:${id}`] = 1;
    }
    if (hasHouseOwnership) {
      current['house_deed'] = 1;
    }
    const snap = assetSeenRef.current;
    if (snap.account !== account) {
      snap.account = account;
      snap.armedAt = Date.now() + 4000;
      try {
        const raw = window.localStorage.getItem(`bb_seen_assets_v1:${account}`);
        snap.seen = raw ? (JSON.parse(raw) as Record<string, number>) : null;
      } catch {
        snap.seen = null;
      }
    }
    if (isWalletModalVisible || isBagModalVisible) {
      // Opening the wallet or the bag acknowledges everything currently owned.
      try {
        window.localStorage.setItem(
          `bb_seen_assets_v1:${account}`,
          JSON.stringify(current),
        );
      } catch {
        // ignore storage failures
      }
      snap.seen = current;
      setNewAssetCount(0);
      return;
    }
    if (!snap.seen) {
      // First run for this account: seed the snapshot once the initial
      // chain hydration has had a moment to land, so long-owned items do
      // not badge as "new".
      if (Date.now() >= snap.armedAt) {
        try {
          window.localStorage.setItem(
            `bb_seen_assets_v1:${account}`,
            JSON.stringify(current),
          );
        } catch {
          // ignore storage failures
        }
        snap.seen = current;
      }
      return;
    }
    let delta = 0;
    for (const [key, qty] of Object.entries(current)) {
      delta += Math.max(0, qty - (snap.seen[key] ?? 0));
    }
    setNewAssetCount(delta);
  }, [
    ownedMerchantItemIds,
    ownedScooterIds,
    hasHouseOwnership,
    dailyMissionsAccountKey,
    isWalletModalVisible,
    isBagModalVisible,
  ]);
  const [missionGuide, setMissionGuide] = useState<{
    missionId: DailyMissionId;
    title: string;
    stage: 'to_kiosk' | 'direct';
    finalX: number;
    finalZ: number;
    stationId: CityTransitStationId | null;
    acceptStationIds?: CityTransitStationId[];
    stationLabel?: string;
    roadRoute?: boolean;
    waypointTarget?: 'hana' | 'kai' | 'tari' | 'coord';
  } | null>(null);
  const missionGuideRef = useRef<typeof missionGuide>(null);
  const [missionGuideDistanceM, setMissionGuideDistanceM] = useState<number | null>(null);
  const clearMissionGuide = () => {
    missionGuideRef.current = null;
    setMissionGuide(null);
    setMissionGuideDistanceM(null);
  };
  const [clickToWalkSync, setClickToWalkSync] = useState<ClickToWalkHudSummary | null>(null);
  const [lastUnreadPrivateSender, setLastUnreadPrivateSender] = useState<NearbyEntityUser | null>(
    null,
  );
  const [activePrivateNotificationToast, setActivePrivateNotificationToast] = useState<{
    id: string;
    senderName: string;
    senderId?: string;
    text: string;
    user: NearbyEntityUser;
  } | null>(null);
  const [isTargetMenuExpanded, setIsTargetMenuExpanded] = useState<boolean>(false);
  const [selectedTargetPinId, setSelectedTargetPinId] = useState<string | null>(null);
  const [isPinTargetPopupOpen, setIsPinTargetPopupOpen] = useState<boolean>(false);
  const [isHeroCubesRadialMenuOpen, setIsHeroCubesRadialMenuOpen] = useState<boolean>(false);
  const [activeFlagshipPavilionModal, setActiveFlagshipPavilionModal] = useState<
    'none' | 'coingecko_rwa' | 'solana_store' | 'whats_new_readme'
  >('none');
  const [initialTokenCheckMint, setInitialTokenCheckMint] = useState<string | null>(null);
  const [districtFlyoverUi, setDistrictFlyoverUi] = useState<{
    active: boolean;
    phase: DistrictFlyoverInteractivePhase;
    stepIndex: number;
    caption: string;
    progress01: number;
  } | null>(null);
  const [flyoverPreviewStage, setFlyoverPreviewStage] = useState<
    'none' | 'shop_catalog' | 'building_storefront'
  >('none');
  const wasAutoOpenedCatalogForFlyoverRef = useRef<boolean>(false);
  const [hanaDistrictTourMode, setHanaDistrictTourMode] = useState<'intro' | 'arrived' | null>(null);
  const [npcLeadProgressUi, setNpcLeadProgressUi] = useState<{
    active: boolean;
    npcName: string;
    label: string;
    distanceM: number;
  } | null>(null);
  const [activeTeleportKioskModal, setActiveTeleportKioskModal] = useState<
    'none' | CityTransitStationId
  >('none');
  const [activeJobMinigame, setActiveJobMinigame] = useState<ActiveJobMinigameSession | null>(null);
  const [tramRideCutsceneUi, setTramRideCutsceneUi] = useState<{
    active: boolean;
    originStationId: CityTransitStationId;
    destinationStationId: CityTransitStationId;
    progress01: number;
    phase?: 'boarding' | 'departing';
    fadeOutAlpha?: number;
  } | null>(null);
  const [, setSupabaseConnected] = useState<boolean>(false);
  const [nep171Ledger, setNep171Ledger] =
    useState<LocalCitizenPassLedger>(EMPTY_CITIZEN_PASS_LEDGER);
  const [caughtFishBucket, setCaughtFishBucket] = useState<CaughtFishItem[]>([]);
  const [fishMarketListings, setFishMarketListings] = useState<FishNftMarketplaceListing[]>([]);
  const [fishSalesStats, setFishSalesStats] = useState<FishNftMarketSalesStats | null>(null);
  const [preview3dFish, setPreview3dFish] = useState<Fish3dPreviewSpec | null>(null);
  const hydratedFishBucketKeyRef = useRef<string>('');
  const [fishingPhase, setFishingPhase] = useState<FishingPhaseState>('idle');
  const [fishingCastPower, setFishingCastPower] = useState<number>(0.72);
  const [isChargingCast, setIsChargingCast] = useState<boolean>(false);
  const [fishingBiteSchedule, setFishingBiteSchedule] = useState<ShorelineBiteSchedule | null>(
    null,
  );
  const [fishingHintMessage, setFishingHintMessage] = useState<string | null>(null);
  const [fishingMinigame, setFishingMinigame] = useState<ShorelineMinigameState | null>(null);
  const [isHoldingReel, setIsHoldingReel] = useState<boolean>(false);
  const [lastCaughtFishToast, setLastCaughtFishToast] = useState<CaughtFishItem | null>(null);

  const activeFishBucketStorageKey = `bb_caught_fish_bucket_v2:${(
    hud.nearWalletId || 'guest'
  )
    .trim()
    .toLowerCase()}`;
  const prevFishBucketStorageKeyRef = useRef<string>('');

  // Restore locally caught fish when active wallet / guest key changes.
  // Strictly carry over unminted fish ONLY when upgrading from 'guest' -> a real wallet,
  // NEVER across two different wallets or on logout (prevents cross-account fish leakage!).
  useEffect(() => {
    const prevKey = prevFishBucketStorageKeyRef.current;
    const isGuestToWalletUpgrade =
      prevKey === 'bb_caught_fish_bucket_v2:guest' &&
      activeFishBucketStorageKey !== 'bb_caught_fish_bucket_v2:guest';
    try {
      const raw = window.localStorage.getItem(activeFishBucketStorageKey);
      const parsed: CaughtFishItem[] = raw ? (JSON.parse(raw) as CaughtFishItem[]) : [];
      const validStored = Array.isArray(parsed)
        ? parsed.filter((f) => f && typeof f.speciesId === 'string' && typeof f.weightKg === 'number')
        : [];
      setCaughtFishBucket((prev) => {
        if (!isGuestToWalletUpgrade) {
          return validStored.slice(0, 30);
        }
        const guestCarryOver = prev.filter(
          (f) => !f.isMintedNft && !validStored.some((s) => s.id === f.id),
        );
        return [...guestCarryOver, ...validStored].slice(0, 30);
      });
    } catch {
      setCaughtFishBucket([]);
    } finally {
      prevFishBucketStorageKeyRef.current = activeFishBucketStorageKey;
      hydratedFishBucketKeyRef.current = activeFishBucketStorageKey;
    }
  }, [activeFishBucketStorageKey]);

  // Apply remote Supabase-hydrated caught fish bucket when login finishes
  useEffect(() => {
    const onFishHydrated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ walletKey?: string; items?: CaughtFishItem[] }>).detail;
      if (!detail || detail.walletKey !== activeFishBucketStorageKey || !Array.isArray(detail.items)) {
        return;
      }
      setCaughtFishBucket(detail.items.slice(0, 30));
    };
    window.addEventListener(CAUGHT_FISH_HYDRATED_EVENT, onFishHydrated);
    return () => window.removeEventListener(CAUGHT_FISH_HYDRATED_EVENT, onFishHydrated);
  }, [activeFishBucketStorageKey]);

  // Persist caught fish bucket per wallet / guest key & trigger Supabase background sync
  useEffect(() => {
    if (hydratedFishBucketKeyRef.current !== activeFishBucketStorageKey) return;
    try {
      window.localStorage.setItem(
        activeFishBucketStorageKey,
        JSON.stringify(caughtFishBucket.slice(0, 30)),
      );
      if (activeFishBucketStorageKey !== 'bb_caught_fish_bucket_v2:guest') {
        window.dispatchEvent(new CustomEvent(PROFILE_PERSISTENCE_DIRTY_EVENT));
      }
    } catch {
      // ignore localStorage quota errors
    }
  }, [caughtFishBucket, activeFishBucketStorageKey]);

  const refreshFishMarketplaceFromChainAndDb = useCallback(async () => {
    const [dbListings, latestSalesStats, passListings] = await Promise.all([
      fetchFishMarketplaceListingsFromSupabase(),
      fetchFishNftMarketSalesStats(),
      fetchCollectionPassMarketplaceListingsFromSupabase(),
    ]);
    setFishSalesStats(latestSalesStats);
    setFishMarketListings(dbListings);
    setCollectionPassListings(passListings);
  }, []);

  useEffect(() => {
    if (
      activeSpecialModal === 'npc_merchant' ||
      isDexModalOpen ||
      isWalletModalVisible ||
      isBagModalVisible ||
      hud.nearWalletConnected
    ) {
      void refreshFishMarketplaceFromChainAndDb();
    }
  }, [
    activeSpecialModal,
    isDexModalOpen,
    isWalletModalVisible,
    isBagModalVisible,
    hud.nearWalletConnected,
    hud.nearWalletId,
    refreshFishMarketplaceFromChainAndDb,
  ]);

  // Hydrate initial state from CoinGecko live SOL spot price & Supabase PostgreSQL + Realtime
  useEffect(() => {
    let mounted = true;
    void fetchCityFeedPosts().then((posts) => {
      if (mounted) setCityFeedPosts(posts);
    });
    void fetchSolanaSimplePrices(['solana'])
      .then((prices) => {
        const usd = prices.solana?.usd;
        if (mounted && typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
          setLiveSolUsdPrice(usd);
        }
      })
      .catch(() => {
        // Keep fallback spot price
      });
    void fetchSolanaEcosystemMarkets()
      .then((rows) => {
        if (!mounted || rows.length === 0) return;
        setSolanaMarketMood(computeSolanaMarketMood(rows));
        const solRow = rows.find((r) => r.id === 'solana');
        if (solRow && Number.isFinite(solRow.current_price) && solRow.current_price > 0) {
          setLiveSolUsdPrice(solRow.current_price);
        }
        window.dispatchEvent(
          new CustomEvent('flagship-billboard-live-prices', {
            detail: rows.slice(0, 4).map((r) => ({
              symbol: r.symbol.toUpperCase(),
              priceUsd: r.current_price,
              change24h: r.price_change_percentage_24h,
            })),
          }),
        );
      })
      .catch(() => {
        // Keep default mood
      });
    void refreshFishMarketplaceFromChainAndDb();
    void fetchBasePlotsFromSupabase().then((plots) => {
      if (!mounted || plots.length === 0) return;
      const activeWallet = normalizeSolanaAddress(hudRef.current.nearWalletId || '');
      if (!activeWallet) return;
      const ownedPlot = plots.find(
        (p) => p.is_claimed && sameSolanaAddress(p.claimed_by_near_account || '', activeWallet),
      );
      if (ownedPlot) {
        setHud((prev) => ({
          ...prev,
          nearClaimedTeam: ownedPlot.team,
          nearClaimedPlotIndex: ownedPlot.plot_index,
          safezonePlotAccessMode: ownedPlot.access_mode,
          safezoneAllowedFriends: Array.isArray(ownedPlot.allowed_friends)
            ? ownedPlot.allowed_friends
            : prev.safezoneAllowedFriends,
        }));
      }
    });
    void fetchRecentSocialMessages(30).then((rows) => {
      if (!mounted || rows.length === 0) return;
      const st = socialChatStateRef.current;
      const nowHydrateMs = Date.now();
      const fetched: ChatMessage[] = rows
        .map((msg) => {
          const style = resolveBubbleStyle(msg.bubble_color);
          return {
            id: msg.id,
            senderId: msg.sender_near_account || undefined,
            senderName: msg.sender_name,
            recipientName: msg.recipient_name || undefined,
            text: msg.message,
            timestamp: new Date(msg.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            createdAtMs: Date.parse(msg.created_at) || undefined,
            bubbleBgColor: style.bgColor,
            bubbleTextColor: style.textColor,
            type: (msg.recipient_name ? 'private' : 'public') as 'public' | 'private',
          };
        })
        .filter((msg) => isPublicChatMessageActive(msg, nowHydrateMs));
      setChatMessages((prev) => {
        let merged = [...fetched];
        for (const existing of prev) {
          merged = mergeRealtimeSocialChatMessage(merged, existing, {
            localPlayerName: st.playerDisplayName,
            localPlayerUid: st.playerUid,
            isOwnFn: (m) => isOwnChatMessage(m, st.playerDisplayName, st.playerUid),
            simplifyNameFn: simplifyDisplayName,
          }).nextMessages;
        }
        chatMessagesRef.current = merged;
        return merged;
      });
    });
    void fetchNpcMerchantsFromSupabase().then((rows) => {
      if (!mounted || rows.length === 0) return;
      setSupabaseConnected(true);
      const dbMerchantLoc = merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe';
      const activeRow = rows.find((r) => r.merchant_id === dbMerchantLoc) || rows[0];
      if (activeRow) {
        setMarketState((prev) => ({
          ...prev,
          treasuryCercoin: activeRow.cercoin_treasury,
          isShopBroke: activeRow.is_bankrupt,
          dayCounter: activeRow.simulated_day,
          lastMarketHeadline: activeRow.last_headline || prev.lastMarketHeadline,
          stockByItemId: {
            ...prev.stockByItemId,
            ...activeRow.stock_by_item,
          },
          demandByItemId: {
            ...prev.demandByItemId,
            ...activeRow.recent_demand_by_item,
          },
        }));
      }
    });

    const handleIncomingSocialRow = (incomingMsg: ChatMessage) => {
      const st = socialChatStateRef.current;
      if (
        incomingMsg.type === 'private' &&
        !isOwnChatMessage(incomingMsg, st.playerDisplayName, st.playerUid)
      ) {
        const permission = canReceivePrivateMessageFrom({
          localSettings: playerPrivacySettingsRef.current,
          senderId: incomingMsg.senderId,
          senderName: incomingMsg.senderName,
          isFriend: isFriendWith(
            playerSocialGraphRef.current,
            incomingMsg.senderId,
            incomingMsg.senderName,
          ),
        });
        if (!permission.allowed) {
          return;
        }
      }
      const preview = mergeRealtimeSocialChatMessage(chatMessagesRef.current, incomingMsg, {
        localPlayerName: st.playerDisplayName,
        localPlayerUid: st.playerUid,
        isOwnFn: (m) => isOwnChatMessage(m, st.playerDisplayName, st.playerUid),
        simplifyNameFn: simplifyDisplayName,
      });

      setChatMessages((prev) => {
        const res = mergeRealtimeSocialChatMessage(prev, incomingMsg, {
          localPlayerName: st.playerDisplayName,
          localPlayerUid: st.playerUid,
          isOwnFn: (m) => isOwnChatMessage(m, st.playerDisplayName, st.playerUid),
          simplifyNameFn: simplifyDisplayName,
        });
        chatMessagesRef.current = res.nextMessages;
        return res.nextMessages;
      });

      if (
        !preview.isDuplicate &&
        !preview.upgradedExisting &&
        shouldTriggerIncomingPrivateChatNotification({
          message: incomingMsg,
          localPlayerName: st.playerDisplayName,
          localPlayerUid: st.playerUid,
          isSocialChatModalOpen: st.isSocialChatModalOpen,
          activeTab: st.selectedPrivateUser ? 'private' : 'public',
          selectedPrivateUser: st.selectedPrivateUser,
        })
      ) {
        const notifKey =
          incomingMsg.clientMsgId ||
          `${simplifyDisplayName(incomingMsg.senderName).toLowerCase()}::${incomingMsg.text.trim()}`;
        if (notifiedPrivateIdsRef.current.has(notifKey)) {
          return;
        }
        notifiedPrivateIdsRef.current.add(notifKey);
        if (notifiedPrivateIdsRef.current.size > 200) {
          const oldest = notifiedPrivateIdsRef.current.values().next().value;
          if (oldest) notifiedPrivateIdsRef.current.delete(oldest);
        }
        const senderUser: NearbyEntityUser = {
          id: incomingMsg.senderId || `peer-${incomingMsg.senderName}`,
          nearAccountId: incomingMsg.senderId,
          name: simplifyDisplayName(incomingMsg.senderName),
          isNpc: false,
          distance: 0,
        };
        soundEngine.playUiChatPop();
        setUnreadPrivateCount((c) => c + 1);
        setLastUnreadPrivateSender(senderUser);
        setActivePrivateNotificationToast({
          id: incomingMsg.id,
          senderName: simplifyDisplayName(incomingMsg.senderName),
          senderId: incomingMsg.senderId,
          text: incomingMsg.text,
          user: senderUser,
        });
      }
    };

    const realtimeChannel = subscribeToSocialMessagesRealtime((msg) => {
      if (!mounted) return;
      const msgType: 'public' | 'private' = msg.recipient_name ? 'private' : 'public';
      const style = resolveBubbleStyle(msg.bubble_color, msg.bubble_text_color);
      const parsedTime = Date.parse(msg.created_at);
      const incomingMsg: ChatMessage = {
        id: msg.id,
        clientMsgId: msg.client_msg_id,
        senderId: msg.sender_near_account || undefined,
        senderName: msg.sender_name,
        recipientName: msg.recipient_name || undefined,
        text: msg.message,
        timestamp: new Date(Number.isFinite(parsedTime) ? parsedTime : Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: Number.isFinite(parsedTime) ? parsedTime : Date.now(),
        bubbleBgColor: style.bgColor,
        bubbleTextColor: style.textColor,
        type: msgType,
      };
      handleIncomingSocialRow(incomingMsg);
    });

    const onCustomIncomingSocialMessage = (ev: Event) => {
      if (!mounted) return;
      const detail = (ev as CustomEvent<ChatMessage>).detail;
      if (!detail || !detail.id || !detail.text) return;
      handleIncomingSocialRow(detail);
    };
    window.addEventListener('incoming-social-chat-message', onCustomIncomingSocialMessage);

    return () => {
      mounted = false;
      window.removeEventListener('incoming-social-chat-message', onCustomIncomingSocialMessage);
      unsubscribeSocialMessagesRealtime(realtimeChannel);
    };
  }, [merchantLocation]);

  const [selectedTargetUser, setSelectedTargetUser] = useState<NearbyEntityUser | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileTargetUser, setProfileTargetUser] = useState<NearbyEntityUser | null>(null);
  const [activeQuickPoseId, setActiveQuickPoseId] = useState<string | null>(null);
  const [pairedInteractTarget, setPairedInteractTarget] = useState<NearbyEntityUser | null>(null);
  const [pairedStatus, setPairedStatus] = useState<PairedInteractionStatusState | null>(null);
  const [incomingPairedInvite, setIncomingPairedInvite] =
    useState<WorldMultiplayerPairedPoseEvent | null>(null);
  const [playerPillionStatus, setPlayerPillionStatus] = useState<{
    active: boolean;
    status: 'pending' | 'active' | 'declined' | 'stopped';
    role?: 'driver' | 'passenger';
    partnerName?: string;
    driverSessionId?: string;
    passengerSessionId?: string;
  } | null>(null);
  const [incomingPlayerPillionInvite, setIncomingPlayerPillionInvite] =
    useState<WorldMultiplayerRidePillionEvent | null>(null);

  const ownedQuickPoseItems = useMemo(
    () => getOwnedQuickPoseActionItems(effectiveOwnedApparelIds, characterGender),
    [effectiveOwnedApparelIds, characterGender, externalWardrobeCatalogsReady],
  );
  const ownedPairedItems = useMemo(
    () => getOwnedPairedAnimationItems(effectiveOwnedApparelIds, characterGender),
    [effectiveOwnedApparelIds, characterGender, externalWardrobeCatalogsReady],
  );

  useEffect(() => {
    const onQuickPoseStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean; id?: string }>).detail;
      setActiveQuickPoseId(detail?.active && detail.id ? detail.id : null);
    };
    const onPairedStatus = (e: Event) => {
      const detail = (e as CustomEvent<PairedInteractionStatusState>).detail;
      if (!detail || detail.status === 'stopped') {
        setPairedStatus(null);
        return;
      }
      setPairedStatus(detail);
      if (detail.status === 'declined') {
        window.setTimeout(() => {
          setPairedStatus((prev) => (prev?.status === 'declined' ? null : prev));
        }, 3200);
      }
    };
    const onPairedInvite = (e: Event) => {
      const detail = (e as CustomEvent<WorldMultiplayerPairedPoseEvent>).detail;
      if (detail?.fromSessionId) {
        setIncomingPairedInvite(detail);
      }
    };
    const onPlayerPillionStatus = (e: Event) => {
      const detail = (e as CustomEvent<{
        active?: boolean;
        status?: 'pending' | 'active' | 'declined' | 'stopped';
        role?: 'driver' | 'passenger';
        partnerName?: string;
        driverSessionId?: string;
        passengerSessionId?: string;
      }>).detail;
      if (!detail || detail.status === 'stopped') {
        setPlayerPillionStatus(null);
        return;
      }
      setPlayerPillionStatus({
        active: Boolean(detail.active),
        status: detail.status ?? 'active',
        role: detail.role,
        partnerName: detail.partnerName,
        driverSessionId: detail.driverSessionId,
        passengerSessionId: detail.passengerSessionId,
      });
      if (detail.status === 'declined') {
        window.setTimeout(() => {
          setPlayerPillionStatus((prev) => (prev?.status === 'declined' ? null : prev));
        }, 3200);
      } else if (detail.status === 'pending') {
        window.setTimeout(() => {
          setPlayerPillionStatus((prev) => (prev?.status === 'pending' ? null : prev));
        }, 12000);
      }
    };
    const onPlayerPillionInvite = (e: Event) => {
      const detail = (e as CustomEvent<WorldMultiplayerRidePillionEvent>).detail;
      if (detail?.fromSessionId) {
        setIncomingPlayerPillionInvite(detail);
      }
    };
    window.addEventListener('quick-pose-status', onQuickPoseStatus);
    window.addEventListener('paired-interaction-status', onPairedStatus);
    window.addEventListener('paired-interaction-invite', onPairedInvite);
    window.addEventListener('player-pillion-status', onPlayerPillionStatus);
    window.addEventListener('player-pillion-invite', onPlayerPillionInvite);
    return () => {
      window.removeEventListener('quick-pose-status', onQuickPoseStatus);
      window.removeEventListener('paired-interaction-status', onPairedStatus);
      window.removeEventListener('paired-interaction-invite', onPairedInvite);
      window.removeEventListener('player-pillion-status', onPlayerPillionStatus);
      window.removeEventListener('player-pillion-invite', onPlayerPillionInvite);
    };
  }, []);

  // Automatically close the left-side Paired Interaction list if the target leaves interaction range
  // WS26: Match by canonical NPC id as well as exact id so chat-opened NPC pickers survive identically to dock-opened ones.
  useEffect(() => {
    if (!pairedInteractTarget) return;
    if (pairedStatus?.active) return;
    const stillNear = isPairedTargetStillInProximity({
      target: pairedInteractTarget,
      nearbyUsers: hud.nearbyRadiusUsers ?? [],
      maxDistance: 10.5,
    });
    if (!stillNear) {
      setPairedInteractTarget(null);
      setLockedPairedCategory(null);
    }
  }, [pairedInteractTarget, pairedStatus?.active, hud.nearbyRadiusUsers]);

  // WS27: Pending togetherness chip state lifted from CitizenDialogueModal to App level so it renders
  // in the world NPC profile dock and survives closing the chat modal (governed by 3 other-topic turns / 90s idle / context break).
  const [pendingDockChip, setPendingDockChip] = useState<PendingDockChip | null>(null);
  const [seenDockChipLabels, setSeenDockChipLabels] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(DOCK_SEEN_LABELS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const markDockChipLabelSeen = useCallback((cat: string) => {
    setSeenDockChipLabels((prev) => {
      if (prev.includes(cat)) return prev;
      const next = [...prev, cat];
      try {
        window.localStorage.setItem(DOCK_SEEN_LABELS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const recordNpcTogethernessSession = useCallback(
    (npcId: NpcId, category: TogethernessActionCategory) => {
      setNpcPacingStore((prev) =>
        recordCompletedCategorySession({
          pacingStore: prev,
          npcId,
          category,
          baseClosenessDelta: category === 'ride' ? 8 : category === 'walk' ? 6 : 5,
        }).pacingStore,
      );
      appendNpcChatTurns(dailyMissionsAccountKey, npcId, [
        {
          role: 'npc',
          text: `Shared a ${TOGETHERNESS_ACTION_LABELS[category].toLowerCase()} moment together.`,
          visual: {
            kind: 'interaction',
            label: TOGETHERNESS_ACTION_LABELS[category],
          },
        },
      ]);
    },
    [dailyMissionsAccountKey],
  );

  // WS26: Resolve real target entity from live nearbyRadiusUsers (or world citizen profile) — never fabricated.
  const openCategoryPosePickerForNpc = useCallback(
    (npcId: NpcId, category: PairedPoseCategory) => {
      const canonicalId = npcIdToCitizenId(npcId);
      const citizenProfile = getCitizenProfile(canonicalId);
      const persona = getNpcPersona(npcId);
      const resolvedEntity = resolveLiveNpcTargetEntity<NearbyEntityUser>({
        npcId,
        nearbyUsers: hud.nearbyRadiusUsers ?? [],
        selectedTarget: selectedTargetUser,
        fallbackName: citizenProfile?.name ?? persona?.displayName,
      });
      setLockedPairedCategory(category);
      setSelectedTargetUser(resolvedEntity);
      setPairedInteractTarget(resolvedEntity);
    },
    [hud.nearbyRadiusUsers, selectedTargetUser],
  );

  // WS27: Lifecycle expiry for pending dock chip (90s idle, proximity loss, NPC switch, dismount, active session).
  // Closing the chat modal does NOT kill the chip.
  useEffect(() => {
    if (!pendingDockChip) return;
    const checkExpiry = () => {
      const isAlreadyInSession =
        npcTogethernessState.ridingNpcId === pendingDockChip.npcId ||
        npcTogethernessState.walkingNpcId === pendingDockChip.npcId;
      if (isAlreadyInSession) {
        setPendingDockChip(null);
        return;
      }
      const chattingNpcId =
        isCitizenDialogueOpen && activeCitizenId
          ? resolveNpcId(String(activeCitizenId))
          : null;
      const selectedNpcId =
        selectedTargetUser?.isNpc ? resolveNpcId(String(selectedTargetUser.id)) : null;
      const activeNpcId = chattingNpcId ?? selectedNpcId;
      const isNearInWorld = (hud.nearbyRadiusUsers ?? []).some(
        (u) => resolveNpcId(String(u.id)) === pendingDockChip.npcId && u.distance <= 10.5,
      );
      const isInProximity =
        isNearInWorld || chattingNpcId === pendingDockChip.npcId;
      if (
        isPendingDockChipExpired(pendingDockChip, {
          isInPerson: true,
          isInProximity,
          activeNpcId,
          playerScooterKind: equippedScooterKind,
        })
      ) {
        setPendingDockChip(null);
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 1000);
    return () => window.clearInterval(timer);
  }, [
    pendingDockChip,
    hud.nearbyRadiusUsers,
    isCitizenDialogueOpen,
    activeCitizenId,
    selectedTargetUser,
    equippedScooterKind,
    npcTogethernessState.ridingNpcId,
    npcTogethernessState.walkingNpcId,
  ]);

  const handleTapPendingDockChip = useCallback(() => {
    if (!pendingDockChip) return;
    const chattingNpcId =
      isCitizenDialogueOpen && activeCitizenId
        ? resolveNpcId(String(activeCitizenId))
        : null;
    const isNearInWorld = (hud.nearbyRadiusUsers ?? []).some(
      (u) => resolveNpcId(String(u.id)) === pendingDockChip.npcId && u.distance <= 10.5,
    );
    const isInProximity = isNearInWorld || chattingNpcId === pendingDockChip.npcId;
    if (
      isPendingDockChipExpired(pendingDockChip, {
        isInPerson: true,
        isInProximity,
        activeNpcId: chattingNpcId,
        playerScooterKind: equippedScooterKind,
      })
    ) {
      setPendingDockChip(null);
      return;
    }
    const { npcId, category } = pendingDockChip;
    markDockChipLabelSeen(category);
    setPendingDockChip(null);

    if (category === 'ride') {
      recordNpcTogethernessSession(npcId, 'ride');
      handleNpcRideTogetherToggle(npcId);
    } else if (category === 'walk') {
      recordNpcTogethernessSession(npcId, 'walk');
      // WS30: Chip tap is start-only (idempotent); never toggles off an active walk session.
      handleNpcWalkTogetherToggle(npcId, 'start_only');
    } else {
      // Paired poses record session & cooldown only once the player actually picks and launches an animation.
      setIsCitizenDialogueOpen(false);
      openCategoryPosePickerForNpc(npcId, category);
    }
  }, [
    pendingDockChip,
    isCitizenDialogueOpen,
    activeCitizenId,
    hud.nearbyRadiusUsers,
    equippedScooterKind,
    markDockChipLabelSeen,
    recordNpcTogethernessSession,
    handleNpcRideTogetherToggle,
    handleNpcWalkTogetherToggle,
    openCategoryPosePickerForNpc,
  ]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatMessagesRef = useRef<ChatMessage[]>([]);
  const notifiedPrivateIdsRef = useRef<Set<string>>(new Set());

  const socialChatStateRef = useRef({
    playerDisplayName,
    playerUid: hud.nearWalletId || playerUid,
    isSocialChatModalOpen: isSocialChatVisible,
    selectedPrivateUser,
  });
  useEffect(() => {
    socialChatStateRef.current = {
      playerDisplayName,
      playerUid: hud.nearWalletId || playerUid,
      isSocialChatModalOpen: isSocialChatVisible,
      selectedPrivateUser,
    };
  }, [playerDisplayName, hud.nearWalletId, playerUid, isSocialChatVisible, selectedPrivateUser]);

  useEffect(() => {
    if (!activePrivateNotificationToast) return;
    const timer = window.setTimeout(() => {
      setActivePrivateNotificationToast((prev) =>
        prev?.id === activePrivateNotificationToast.id ? null : prev,
      );
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activePrivateNotificationToast]);

  useEffect(() => {
    if (isKioskModalOpen && hud.worldMode === 'warzone') {
      setIsKioskModalOpen(false);
    }
  }, [isKioskModalOpen, hud.worldMode]);

  useEffect(() => {
    if (
      activeSpecialModal !== 'none' ||
      isDexModalOpen ||
      isKioskModalOpen ||
      isSocialChatModalOpen ||
      isProfileModalOpen ||
      isCitizenDialogueOpen ||
      activeTeleportKioskModal !== 'none' ||
      activeJobMinigame !== null
    ) {
      setIsPersonalWalletModalOpen(false);
    }
  }, [
    activeSpecialModal,
    isDexModalOpen,
    isKioskModalOpen,
    isSocialChatModalOpen,
    isProfileModalOpen,
    isCitizenDialogueOpen,
    activeTeleportKioskModal,
    activeJobMinigame,
  ]);

  useEffect(() => {
    if (isCitizenDialogueOpen && hud.worldMode === 'warzone') {
      setIsCitizenDialogueOpen(false);
    }
  }, [isCitizenDialogueOpen, hud.worldMode]);

  type CityViewAnchorNode = {
    id: CityViewDistrictId;
    label: string;
    subtitle: string;
    leftPct: number;
    topPct: number;
  };
  type CityViewLotButtonNode = {
    slotId: string;
    side: 'north' | 'south';
    leftPct: number;
    topPct: number;
  };
  type CityViewLotNeighborPillNode = {
    slotId: string;
    side: 'north' | 'south';
    align: 'left' | 'right';
    leftPct: number;
    topPct: number;
  };
  const [cityViewActive, setCityViewActive] = useState<boolean>(false);
  const [cityViewTarget, setCityViewTarget] = useState<CityViewTargetId>('kota');
  const [cityViewAnchors, setCityViewAnchors] = useState<{
    active: CityViewAnchorNode | null;
    neighbors: CityViewAnchorNode[];
    lotButtons: CityViewLotButtonNode[];
    lotNeighborPills: CityViewLotNeighborPillNode[];
  }>({ active: null, neighbors: [], lotButtons: [], lotNeighborPills: [] });
  const [cityViewSelectedLotId, setCityViewSelectedLotId] = useState<string | null>(null);
  const [cityViewLotCardCollapsed, setCityViewLotCardCollapsed] = useState<boolean>(false);
  const cityViewInitialHashCheckedRef = useRef<boolean>(false);

  const focusCityViewRentalLot = useCallback((lotId: string) => {
    soundEngine.playUiTabSwitch(1);
    setCityViewSelectedLotId(lotId);
    setCityViewLotCardCollapsed(false);
    window.dispatchEvent(
      new CustomEvent('city-view-focus-lot', {
        detail: { lotId },
      }),
    );
  }, []);

  const selectCityViewTarget = useCallback(
    (nextTarget: CityViewTargetId, isInitialEnter = false) => {
      if (isInitialEnter) {
        soundEngine.playUiPanelOpen();
      } else {
        soundEngine.playUiTabSwitch(1);
      }
      setCityViewActive(true);
      setCityViewTarget(nextTarget);
      setCityViewSelectedLotId(null);
      setCityViewLotCardCollapsed(false);
      window.dispatchEvent(
        new CustomEvent('sync-city-view-mode', {
          detail: {
            action: isInitialEnter ? 'enter' : 'select',
            target: nextTarget,
          },
        }),
      );
      if (typeof window !== 'undefined') {
        const nextHash = getCityViewTargetHash(nextTarget);
        if (window.location.hash.toLowerCase() !== nextHash) {
          try {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}${nextHash}`,
            );
          } catch {
            // ignore history restriction
          }
        }
      }
    },
    [],
  );

  const exitCityViewMode = useCallback(() => {
    if (!cityViewActive) return;
    soundEngine.playUiPanelClose();
    setCityViewActive(false);
    setCityViewSelectedLotId(null);
    setCityViewLotCardCollapsed(false);
    setCityViewAnchors({ active: null, neighbors: [], lotButtons: [], lotNeighborPills: [] });
    window.dispatchEvent(
      new CustomEvent('sync-city-view-mode', {
        detail: { action: 'exit' },
      }),
    );
    if (typeof window !== 'undefined' && window.location.hash) {
      try {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`,
        );
      } catch {
        // ignore history restriction
      }
    }
  }, [cityViewActive]);

  useEffect(() => {
    const isOpenNow = isCitizenDialogueOpen && hud.worldMode !== 'warzone';
    window.dispatchEvent(
      new CustomEvent('citizen-dialogue-open-state', {
        detail: {
          isOpen: isOpenNow,
          citizenId: isOpenNow ? activeCitizenId : null,
        },
      }),
    );
  }, [isCitizenDialogueOpen, activeCitizenId, hud.worldMode]);

  useEffect(() => {
    const isQuickPoseVisible = Boolean(
      isQuickPoseModalOpen &&
        !isSmartphoneOsOpen &&
        !isSocialChatModalOpen &&
        !isCitizenDialogueOpen &&
        !isWardrobeStudioOpen &&
        !cityViewActive &&
        activeSpecialModal === 'none' &&
        hud.worldMode !== 'warzone',
    );
    const isBlockedByModal =
      gameState !== 'playing' ||
      playMode === 'editor' ||
      cityViewActive ||
      onboardingStep !== 'completed' ||
      isKioskModalOpen ||
      isProfileModalOpen ||
      isSocialChatModalOpen ||
      isSmartphoneOsOpen ||
      isPersonalWalletModalOpen ||
      isPersonalBagModalOpen ||
      isNearWalletSelectorOpen ||
      isDailyMissionsModalOpen ||
      isScooterShowroomModalOpen ||
      isFashionBoutiqueModalOpen ||
      isWardrobeStudioOpen ||
      isRealEstateCatalogModalOpen ||
      isDexModalOpen ||
      isGrandCasinoModalOpen ||
      isCitizenDialogueOpen ||
      activeSpecialModal !== 'none' ||
      activeTeleportKioskModal !== 'none' ||
      activeJobMinigame !== null ||
      activeCafeModal !== 'none' ||
      Boolean(cafePrepStatus) ||
      Boolean(tramRideCutsceneUi?.active);
    const isPairedVisible = Boolean(
      !isBlockedByModal && pairedInteractTarget && hud.worldMode !== 'warzone',
    );
    const isLeftPanelOpen = Boolean(
      isQuickPoseVisible ||
        isPairedVisible ||
        isSocialChatModalOpen ||
        isSmartphoneOsOpen ||
        isCitizenDialogueOpen ||
        activeSpecialModal === 'npc_merchant',
    );
    window.dispatchEvent(
      new CustomEvent('pose-inspect-open-state', {
        detail: {
          isQuickPoseOpen: isQuickPoseVisible,
          pairedTargetId:
            isPairedVisible && pairedInteractTarget ? String(pairedInteractTarget.id) : null,
          isLeftPanelOpen,
        },
      }),
    );
  }, [
    gameState,
    playMode,
    onboardingStep,
    isQuickPoseModalOpen,
    isSmartphoneOsOpen,
    isSocialChatModalOpen,
    isCitizenDialogueOpen,
    isWardrobeStudioOpen,
    cityViewActive,
    activeSpecialModal,
    isKioskModalOpen,
    isProfileModalOpen,
    isPersonalWalletModalOpen,
    isPersonalBagModalOpen,
    isNearWalletSelectorOpen,
    isDailyMissionsModalOpen,
    isScooterShowroomModalOpen,
    isFashionBoutiqueModalOpen,
    isRealEstateCatalogModalOpen,
    isDexModalOpen,
    isGrandCasinoModalOpen,
    activeTeleportKioskModal,
    activeJobMinigame,
    activeCafeModal,
    cafePrepStatus,
    tramRideCutsceneUi,
    pairedInteractTarget,
    hud.worldMode,
  ]);

  useEffect(() => {
    const onClosePoseStyleModals = () => {
      setIsQuickPoseModalOpen(false);
      setPairedInteractTarget(null);
    };
    window.addEventListener('close-pose-style-modals', onClosePoseStyleModals);
    return () => {
      window.removeEventListener('close-pose-style-modals', onClosePoseStyleModals);
    };
  }, []);
  const [worldMode, setWorldMode] = useState<WorldMode>(() => {
    if (typeof window !== 'undefined') {
      const w = new URLSearchParams(window.location.search).get('world');
      if (w === 'safezone' || w === 'lobby') {
        return w;
      }
    }
    return 'lobby';
  });

  // Enforce Guest Mode = City Tour + Talk to NPCs ONLY (no Tutorial, Cafe shift/order, Casino, Catalog, Wardrobe, or Warzone)
  useEffect(() => {
    if (!isGuestTourMode) {
      if (guestLockedPrompt) setGuestLockedPrompt(null);
      return;
    }
    if (tutorialStage !== 'none') {
      setTutorialStage('none');
    }
    if (isGrandCasinoModalOpen) {
      setIsGrandCasinoModalOpen(false);
      setGuestLockedPrompt('Sign in with Google or a Solana Wallet to play at Grand Casino.');
    }
    if (activeCafeModal !== 'none') {
      setActiveCafeModal('none');
      setGuestLockedPrompt('Sign in with Google or a Solana Wallet to work a shift or order at Glasshouse Cafe.');
    }
    if (activeDistrictPlazaCatalog !== null && !wasAutoOpenedCatalogForFlyoverRef.current) {
      setActiveDistrictPlazaCatalog(null);
      setGuestLockedPrompt('Sign in with Google or a Solana Wallet to shop and own items in the City Catalog.');
    }
    if (isWardrobeStudioOpen) {
      setIsWardrobeStudioOpen(false);
      setGuestLockedPrompt('Sign in with Google or a Solana Wallet to customize and save your Wardrobe.');
    }
    if (worldMode === 'warzone') {
      setWorldMode('safezone');
      setGuestLockedPrompt('Sign in with Google or a Solana Wallet to enter the Warzone arena.');
    }
  }, [
    isGuestTourMode,
    tutorialStage,
    isGrandCasinoModalOpen,
    activeCafeModal,
    activeDistrictPlazaCatalog,
    isWardrobeStudioOpen,
    worldMode,
    guestLockedPrompt,
  ]);

  const handleCancelClickToWalk = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    soundEngine.playUiClick();
    window.dispatchEvent(new CustomEvent('click-to-walk-cancel'));
  }, []);

  useEffect(() => {
    const onPicked = (ev: Event) => {
      const target = (ev as CustomEvent<{ target?: CityViewTargetId }>).detail?.target;
      if (target) {
        selectCityViewTarget(target);
      }
    };
    const onAnchors = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          active: CityViewAnchorNode | null;
          neighbors: CityViewAnchorNode[];
          lotButtons?: CityViewLotButtonNode[];
          lotNeighborPills?: CityViewLotNeighborPillNode[];
        }>
      ).detail;
      if (detail) {
        setCityViewAnchors({
          active: detail.active ?? null,
          neighbors: Array.isArray(detail.neighbors) ? detail.neighbors : [],
          lotButtons: Array.isArray(detail.lotButtons) ? detail.lotButtons : [],
          lotNeighborPills: Array.isArray(detail.lotNeighborPills) ? detail.lotNeighborPills : [],
        });
      }
    };
    const onRequestExit = () => {
      exitCityViewMode();
    };
    const onHashChange = () => {
      const parsed = parseCityViewHash(window.location.hash);
      if (
        parsed &&
        gameState === 'playing' &&
        onboardingStep === 'completed' &&
        worldMode !== 'warzone'
      ) {
        selectCityViewTarget(parsed, !cityViewActive);
      }
    };
    window.addEventListener('city-view-district-picked', onPicked);
    window.addEventListener('city-view-anchors-updated', onAnchors);
    window.addEventListener('request-exit-city-view', onRequestExit);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('city-view-district-picked', onPicked);
      window.removeEventListener('city-view-anchors-updated', onAnchors);
      window.removeEventListener('request-exit-city-view', onRequestExit);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [
    cityViewActive,
    exitCityViewMode,
    gameState,
    onboardingStep,
    selectCityViewTarget,
    worldMode,
  ]);

  useEffect(() => {
    if (cityViewActive && (worldMode === 'warzone' || gameState !== 'playing')) {
      exitCityViewMode();
    }
  }, [cityViewActive, exitCityViewMode, gameState, worldMode]);

  useEffect(() => {
    if (isSelfieCameraOpen && (worldMode === 'warzone' || gameState !== 'playing')) {
      setIsSelfieCameraOpen(false);
    }
  }, [isSelfieCameraOpen, gameState, worldMode]);

  useEffect(() => {
    const onCloseSelfieCamera = () => {
      setIsSelfieCameraOpen(false);
    };
    window.addEventListener('close-city-selfie-camera', onCloseSelfieCamera);
    return () => {
      window.removeEventListener('close-city-selfie-camera', onCloseSelfieCamera);
    };
  }, []);

  useEffect(() => {
    if (
      cityViewInitialHashCheckedRef.current ||
      !isPreloadComplete ||
      gameState !== 'playing' ||
      onboardingStep !== 'completed' ||
      worldMode === 'warzone' ||
      typeof window === 'undefined'
    ) {
      return;
    }
    cityViewInitialHashCheckedRef.current = true;
    const parsed = parseCityViewHash(window.location.hash);
    if (parsed) {
      selectCityViewTarget(parsed, true);
    }
  }, [gameState, isPreloadComplete, onboardingStep, selectCityViewTarget, worldMode]);
  const [worldInitialTeam, setWorldInitialTeam] = useState<'blue' | 'red'>('blue');
  const [worldTransitionCount, setWorldTransitionCount] = useState<number>(0);
  const [isWorldLoading, setIsWorldLoading] = useState<boolean>(false);
  const [isCafeInteriorLoading, setIsCafeInteriorLoading] = useState<boolean>(false);
  const cafeLoadingTimeoutRef = useRef<number | null>(null);
  const [isCasinoInteriorLoading, setIsCasinoInteriorLoading] = useState<boolean>(false);
  const casinoLoadingTimeoutRef = useRef<number | null>(null);
  const [isHiddenForestLoading, setIsHiddenForestLoading] = useState<boolean>(false);
  const hiddenForestLoadingTimeoutRef = useRef<number | null>(null);
  const [loadingTargetMode, setLoadingTargetMode] = useState<WorldMode | null>(null);
  const loadingTimeoutRef = useRef<number | null>(null);
  const loadingCommitTimeoutRef = useRef<number | null>(null);

  const handleRequestWorldModeChange = useCallback(
    (nextMode: WorldMode, team?: 'blue' | 'red') => {
      const safeNextMode: WorldMode = nextMode === 'warzone' ? 'safezone' : nextMode;
      if (loadingTimeoutRef.current !== null) {
        window.clearTimeout(loadingTimeoutRef.current);
      }
      if (loadingCommitTimeoutRef.current !== null) {
        window.clearTimeout(loadingCommitTimeoutRef.current);
      }
      if (cafeLoadingTimeoutRef.current !== null) {
        window.clearTimeout(cafeLoadingTimeoutRef.current);
        cafeLoadingTimeoutRef.current = null;
      }
      if (casinoLoadingTimeoutRef.current !== null) {
        window.clearTimeout(casinoLoadingTimeoutRef.current);
        casinoLoadingTimeoutRef.current = null;
      }
      if (hiddenForestLoadingTimeoutRef.current !== null) {
        window.clearTimeout(hiddenForestLoadingTimeoutRef.current);
        hiddenForestLoadingTimeoutRef.current = null;
      }
      setIsKioskModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setActiveSpecialModal('none');
      setIsInsidePrivateHouse(false);
      setIsInsideGlasshouseCafe(false);
      setIsInsideGrandCasino(false);
      setIsInsideHiddenForest(false);
      setIsCafeInteriorLoading(false);
      setIsCasinoInteriorLoading(false);
      setIsHiddenForestLoading(false);
      setIsSocialChatModalOpen(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setLoadingTargetMode(safeNextMode);
      setIsWorldLoading(true);
      if (team) {
        setWorldInitialTeam(team);
      }
      // Allow the browser to paint the solid LOADING... overlay first before remounting the heavy 3D WebGL scene
      loadingCommitTimeoutRef.current = window.setTimeout(() => {
        loadingCommitTimeoutRef.current = null;
        setWorldMode(safeNextMode);
        setWorldTransitionCount((prev) => prev + 1);
        setHud((prev) => ({
          ...prev,
          worldMode: safeNextMode,
          isInsideLobbySafezone: safeNextMode === 'lobby',
          cityArenaMode: 'safezone',
          playerTeam: team ?? prev.playerTeam,
          equippedWeapon: 'Unarmed',
          ammo: 0,
          hudWeaponBadges: [],
        }));
        loadingTimeoutRef.current = window.setTimeout(() => {
          setIsWorldLoading(false);
          setLoadingTargetMode(null);
          loadingTimeoutRef.current = null;
        }, 700);
      }, 50);
    },
    [],
  );

  useEffect(() => {
    const onGlobalBuddyAction = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (
        detail === 'enterLobbyPortal:safezone' ||
        detail === 'confirmLobbyEnterSafezoneCity' ||
        detail === 'enterLobbyPortal:red' ||
        detail === 'confirmLobbyPortalRed' ||
        detail === 'enterLobbyPortal:blue' ||
        detail === 'confirmLobbyPortalBlue'
      ) {
        handleRequestWorldModeChange('safezone');
      } else if (detail === 'returnToLobbySafezone' || detail === 'teleportToLobby') {
        handleRequestWorldModeChange('lobby');
      } else if (typeof detail === 'string' && detail.startsWith('setSafezoneAccessMode:')) {
        const rawMode = detail.slice('setSafezoneAccessMode:'.length).trim().toUpperCase();
        if (rawMode === 'PUBLIC' || rawMode === 'FRIENDS_ONLY' || rawMode === 'PRIVATE') {
          setHud((prev) => ({
            ...prev,
            safezonePlotAccessMode: rawMode,
            kioskStatusMessage: `PLOT ACCESS: ${rawMode === 'FRIENDS_ONLY' ? 'FRIENDS ONLY' : rawMode}`,
          }));
        }
      } else if (typeof detail === 'string' && detail.startsWith('addSafezoneFriend:')) {
        const friendId = detail.slice('addSafezoneFriend:'.length).trim().toLowerCase();
        if (friendId.length > 0) {
          setHud((prev) => {
            const list = prev.safezoneAllowedFriends ?? [];
            return {
              ...prev,
              safezoneAllowedFriends: list.includes(friendId) ? list : [...list, friendId],
              kioskStatusMessage: `FRIEND ADDED: ${friendId}`,
            };
          });
        }
      } else if (typeof detail === 'string' && detail.startsWith('removeSafezoneFriend:')) {
        const friendId = detail.slice('removeSafezoneFriend:'.length).trim().toLowerCase();
        if (friendId.length > 0) {
          setHud((prev) => ({
            ...prev,
            safezoneAllowedFriends: (prev.safezoneAllowedFriends ?? []).filter((f) => f !== friendId),
            kioskStatusMessage: `FRIEND REMOVED: ${friendId}`,
          }));
        }
      }
    };
    window.addEventListener('buddy-action', onGlobalBuddyAction);
    return () => {
      window.removeEventListener('buddy-action', onGlobalBuddyAction);
      if (loadingTimeoutRef.current !== null) {
        window.clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, [handleRequestWorldModeChange]);

  useEffect(() => {
    document.body.dataset.state = gameState;
    document.body.dataset.mode = playMode;
  }, [gameState, playMode]);

  const dispatchBuddyAction = useCallback((actionName: string) => {
    window.dispatchEvent(new CustomEvent('buddy-action', { detail: actionName }));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'bb_chat_bubble_style_v1',
        JSON.stringify({ bgColor: chatBubbleBgColor, textColor: chatBubbleTextColor }),
      );
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(
      new CustomEvent('update-social-bubble-style', {
        detail: { bgColor: chatBubbleBgColor, textColor: chatBubbleTextColor },
      }),
    );
  }, [chatBubbleBgColor, chatBubbleTextColor, worldTransitionCount]);

  const publishPlayerSocialMessage = useCallback(
    (params: {
      text: string;
      recipient?: {
        id?: string | number;
        name: string;
        privateMessages?: PrivateMessagePermission;
      } | null;
      roomId?: string;
    }) => {
      const cleanText = params.text.trim();
      if (!cleanText) return;
      const isPrivate = Boolean(params.recipient && params.recipient.name);
      if (isPrivate && params.recipient) {
        const sendCheck = canSendPrivateMessageTo({
          localSettings: playerPrivacySettingsRef.current,
          recipientId: params.recipient.id,
          recipientName: params.recipient.name,
          recipientPrivateMessages: params.recipient.privateMessages,
          isFriend: isFriendWith(
            playerSocialGraphRef.current,
            params.recipient.id,
            params.recipient.name,
          ),
        });
        if (!sendCheck.allowed) {
          return;
        }
      }
      const nowMs = Date.now();
      const nowStr = new Date(nowMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const senderLabel = playerDisplayName || 'YOU';
      const senderAccount = hudRef.current.nearWalletId || playerUid || undefined;
      const clientMsgId = `${isPrivate ? 'priv' : 'pub'}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;

      const newMsg: ChatMessage = {
        id: clientMsgId,
        clientMsgId,
        senderId: senderAccount,
        senderName: senderLabel,
        recipientId: isPrivate && params.recipient?.id != null ? String(params.recipient.id) : undefined,
        recipientName: isPrivate ? params.recipient?.name : undefined,
        isSelf: true,
        text: cleanText,
        timestamp: nowStr,
        createdAtMs: nowMs,
        bubbleBgColor: chatBubbleBgColor,
        bubbleTextColor: chatBubbleTextColor,
        type: isPrivate ? 'private' : 'public',
      };

      setChatMessages((prev) => {
        const merged = mergeRealtimeSocialChatMessage(prev, newMsg, {
          localPlayerName: senderLabel,
          localPlayerUid: senderAccount,
          isOwnFn: (m) => isOwnChatMessage(m, senderLabel, senderAccount),
          simplifyNameFn: simplifyDisplayName,
        });
        chatMessagesRef.current = merged.nextMessages;
        return merged.nextMessages;
      });

      if (!isPrivate) {
        dispatchBuddyAction(`socialTalk:${cleanText}`);
      }

      const createdIso = new Date(nowMs).toISOString();
      const targetRoom = params.roomId || worldMode;
      broadcastSocialChatMessage({
        clientMsgId,
        senderName: senderLabel,
        senderNearAccount: senderAccount,
        recipientName: isPrivate ? params.recipient?.name : null,
        message: cleanText,
        bubbleColor: chatBubbleBgColor,
        bubbleTextColor: chatBubbleTextColor,
        createdAt: createdIso,
        roomId: targetRoom,
      });
      void insertSocialMessageToSupabase({
        sender_name: senderLabel,
        sender_near_account: senderAccount,
        recipient_name: isPrivate ? params.recipient?.name : undefined,
        message: cleanText,
        bubble_color: chatBubbleBgColor,
        room_id: targetRoom,
      });
    },
    [
      playerDisplayName,
      playerUid,
      chatBubbleBgColor,
      chatBubbleTextColor,
      worldMode,
      dispatchBuddyAction,
    ],
  );

  useEffect(() => {
    const ownedDraft = sanitizeDraftToOwnedOnly(
      equippedWardrobeDraft,
      effectiveOwnedApparelIds,
      characterGender,
    );
    const modularUrls = resolveWardrobeDraftToModularOutfitUrls(ownedDraft, characterGender);
    const payload = {
      ...modularUrls,
      clothingTintHex: ownedDraft.clothingTintHex,
      bodyShape: resolveWardrobeDraftBodyShape(ownedDraft),
      faceCustomization: resolveWardrobeDraftFaceCustomization(ownedDraft, characterGender, {
        enforcePublicModesty: true,
      }),
      animStyle: resolveWardrobeDraftAnimStyle(ownedDraft),
    };
    dispatchBuddyAction(`setEquippedModularOutfit:${JSON.stringify(payload)}`);
  }, [
    equippedWardrobeDraft,
    effectiveOwnedApparelIds,
    characterGender,
    gameState,
    onboardingStep,
    isPreloadComplete,
    worldMode,
    worldTransitionCount,
    externalWardrobeCatalogsReady,
    dispatchBuddyAction,
  ]);

  const handlePurchaseFashionApparelToBag = useCallback(
    (item: FashionApparelCatalogItem): { ok: boolean; errorMessage?: string } => {
      // Boutique apparel settles in CERCOIN (converted shop currency), never in
      // $CERBUCK wages: CERCOIN price = clamp(round(priceCerbuck / 5), 20, 300), mirroring
      // the Wardrobe Studio conversion in cerriaWardrobeStudioRules.
      if (ownedApparelIds.includes(item.id)) {
        return { ok: true };
      }
      const priceCercoin = convertWardrobeCerbuckPriceToCercoin(item.priceCerbuck);
      const currentCercoin = cercoinBalanceRef.current;
      if (currentCercoin < priceCercoin) {
        return {
          ok: false,
          errorMessage: `Insufficient CerCoins (${Math.floor(currentCercoin).toLocaleString()} / ${priceCercoin} CerCoins). Exchange CerBucks for CerCoins in your Wallet, or claim Hana's starter pack.`,
        };
      }
      const nextCercoinBalance = currentCercoin - priceCercoin;
      if (priceCercoin > 0) {
        handleRecordMerchantPurchaseCloseness('nadia', priceCercoin, 'CERCOIN');
        setCercoinBalance(nextCercoinBalance);
        const buyerAcct = hudRef.current.nearWalletId || '';
        if (buyerAcct) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: buyerAcct,
            cerbuckBalance: hudRef.current.gold,
            cercoinBalance: nextCercoinBalance,
            respiteBalance: respiteBalanceRef.current,
          });
        }
      }
      const nextOwnedIds = [...ownedApparelIds, item.id];
      setOwnedApparelIds(nextOwnedIds);
      try {
        window.localStorage.setItem(
          getOwnedApparelStorageKey(dailyMissionsAccountKey),
          JSON.stringify(nextOwnedIds),
        );
      } catch {
        // ignore storage errors
      }
      return { ok: true };
    },
    [
      ownedApparelIds,
      dailyMissionsAccountKey,
      dispatchBuddyAction,
      handleRecordMerchantPurchaseCloseness,
    ],
  );

  const handlePurchaseWardrobeStudioItem = useCallback(
    (item: WardrobeCatalogItem): { ok: boolean; errorMessage?: string } => {
      const res = purchaseWardrobeCatalogItem(ownedApparelIds, cercoinBalanceRef.current, item.id);
      if (!res.ok) {
        return { ok: false, errorMessage: res.errorMessage };
      }
      if (!res.alreadyOwned) {
        if (res.priceChargedCercoin > 0) {
          handleRecordMerchantPurchaseCloseness('nadia', res.priceChargedCercoin, 'CERCOIN');
          setCercoinBalance(res.nextCercoinBalance);
          const buyerAcct = hudRef.current.nearWalletId || '';
          if (buyerAcct) {
            void syncPlayerBalancesToSupabase({
              nearAccountId: buyerAcct,
              cerbuckBalance: hudRef.current.gold,
              cercoinBalance: res.nextCercoinBalance,
              respiteBalance: respiteBalanceRef.current,
            });
          }
        }
        setOwnedApparelIds(res.nextOwnedIds);
        try {
          window.localStorage.setItem(
            getOwnedApparelStorageKey(dailyMissionsAccountKey),
            JSON.stringify(res.nextOwnedIds),
          );
        } catch {
          // ignore storage errors
        }
      }
      return { ok: true };
    },
    [ownedApparelIds, dailyMissionsAccountKey, dispatchBuddyAction],
  );

  const handleSyncWardrobeAnimSet = useCallback(
    (nextAnimSetId: string) => {
      setEquippedWardrobeDraftByGender((prevByGender) => {
        const prev = prevByGender[characterGender];
        const candidate: WardrobeOutfitDraft = {
          ...prev,
          animSetId: nextAnimSetId || DEFAULT_WARDROBE_ANIM_SET_ID,
        };
        const safeDraft = sanitizeDraftToOwnedOnly(
          candidate,
          effectiveOwnedApparelIds,
          characterGender,
        );
        if (prev.animSetId === safeDraft.animSetId) {
          return prevByGender;
        }
        const isVirtualPreview =
          qaDirectorAvailable &&
          qaDirectorStateRef.current.enabled &&
          qaDirectorStateRef.current.previewApparelAndPoses;
        if (!isVirtualPreview) {
          try {
            window.localStorage.setItem(
              getWardrobeDraftStorageKey(dailyMissionsAccountKey, characterGender),
              JSON.stringify(safeDraft),
            );
          } catch {
            // ignore storage errors
          }
        }
        return {
          ...prevByGender,
          [characterGender]: safeDraft,
        };
      });
    },
    [effectiveOwnedApparelIds, characterGender, dailyMissionsAccountKey, qaDirectorAvailable],
  );

  const handleCompleteWardrobeStudio = useCallback(
    (
      committedOwnedDraft: WardrobeOutfitDraft,
      committedByGender?: Record<'male' | 'female', WardrobeOutfitDraft>,
    ) => {
      const safeActive = sanitizeDraftToOwnedOnly(
        committedOwnedDraft,
        effectiveOwnedApparelIds,
        characterGender,
      );
      setEquippedWardrobeDraftByGender((prevByGender) => {
        const safeMale = committedByGender?.male
          ? sanitizeDraftToOwnedOnly(committedByGender.male, effectiveOwnedApparelIds, 'male')
          : characterGender === 'male'
            ? safeActive
            : prevByGender.male;
        const safeFemale = committedByGender?.female
          ? sanitizeDraftToOwnedOnly(committedByGender.female, effectiveOwnedApparelIds, 'female')
          : characterGender === 'female'
            ? safeActive
            : prevByGender.female;
        const isVirtualPreview =
          qaDirectorAvailable &&
          qaDirectorStateRef.current.enabled &&
          qaDirectorStateRef.current.previewApparelAndPoses;
        if (!isVirtualPreview) {
          try {
            window.localStorage.setItem(
              getWardrobeDraftStorageKey(dailyMissionsAccountKey, 'male'),
              JSON.stringify(safeMale),
            );
            window.localStorage.setItem(
              getWardrobeDraftStorageKey(dailyMissionsAccountKey, 'female'),
              JSON.stringify(safeFemale),
            );
          } catch {
            // ignore storage errors
          }
        }
        return {
          male: safeMale,
          female: safeFemale,
        };
      });
      const nextTopId = safeActive.setId ? null : safeActive.topId;
      setEquippedTorsoItemId(nextTopId);
      const isVirtualPreview =
        qaDirectorAvailable &&
        qaDirectorStateRef.current.enabled &&
        qaDirectorStateRef.current.previewApparelAndPoses;
      if (!isVirtualPreview) {
        try {
          if (nextTopId) {
            window.localStorage.setItem(
              getEquippedTorsoStorageKey(dailyMissionsAccountKey),
              nextTopId,
            );
          } else {
            window.localStorage.removeItem(getEquippedTorsoStorageKey(dailyMissionsAccountKey));
          }
        } catch {
          // ignore storage errors
        }
      }
      setIsWardrobeStudioOpen(false);
    },
    [effectiveOwnedApparelIds, characterGender, dailyMissionsAccountKey, qaDirectorAvailable],
  );

  const setAndPersistHouseArchitectureStyle = useCallback(
    (style: HouseArchitectureStyle, accountOverride?: string) => {
      setHouseArchitectureStyle(style);
      const acct = (accountOverride || hudRef.current.nearWalletId || playerUid || '')
        .trim()
        .toLowerCase();
      const ownsHouseNow = Boolean(hasHouseOwnershipRef.current || hudRef.current.nearHasGamepassNft);
      if (!ownsHouseNow || !isOnChainHouseStyleLockedRef.current) {
        if (ownsHouseNow) {
          setOwnedHouseStyle(style);
          if (acct) {
            dispatchBuddyAction(
              `nearSyncWalletSession:${acct}:1:${hudRef.current.nearGamepassTokenId || ''}:${style}`,
            );
            void syncPlayerBalancesToSupabase({
              nearAccountId: acct,
              cerbuckBalance: hudRef.current.gold,
              cercoinBalance,
              respiteBalance,
              unlockedSkins: buildProfileUnlockedSkins(characterGender, style),
            });
          }
        }
        if (acct) {
          persistHouseStyleLocally(acct, style);
        }
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      cercoinBalance,
      dispatchBuddyAction,
      persistHouseStyleLocally,
      playerUid,
      respiteBalance,
    ],
  );

  // CERBUCK lives in CerriaArena as `gold` (persisted via `winCerbuckStore.__bb_earned_warzone_cerbuck`
  // across remounts), so restoring a profile sets both the shared store and dispatches `setPlayerCerbuck`.
  const restoreCerbuckFromProfile = useCallback(
    (storedCerbuck: number) => {
      const target = Math.max(0, Math.min(1_000_000, Math.floor(storedCerbuck || 0)));
      if (typeof window !== 'undefined') {
        (window as unknown as { __bb_earned_warzone_cerbuck?: number }).__bb_earned_warzone_cerbuck =
          target;
      }
      hudRef.current = { ...hudRef.current, gold: target };
      setHud((prev) => ({ ...prev, gold: target }));
      dispatchBuddyAction(`setPlayerCerbuck:${target}`);
    },
    [dispatchBuddyAction],
  );

  const handleStartGame = useCallback((shouldReset = false) => {
    soundEngine.playUiConfirm();
    soundEngine.preloadIngameBgmAsync();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (shouldReset) {
      setResetTrigger((prev) => prev + 1);
    }
    setOnboardingStep((prev) => (prev === 'completed' ? 'completed' : 'auth_choice'));
    document.body.dataset.state = 'playing';
    setGameState('playing');
  }, []);

  const preparePlazaReturnForAuth = useCallback(() => {
    setIsSmartphoneOsOpen(false);
    setSmartphoneNavStack(['home']);
    setIsWalletPinUnlocked(false);
    setIsCitizenDialogueOpen(false);
    setActiveSpecialModal('none');
    setActiveTeleportKioskModal('none');
    setIsKioskModalOpen(false);
    setIsDailyMissionsModalOpen(false);
    setIsSocialChatModalOpen(false);
    setActiveCafeModal('none');
    setIsCafeRotaMenuExpanded(false);
    if (isInsideGlasshouseCafeRef.current) {
      setIsInsideGlasshouseCafe(false);
      dispatchBuddyAction('exitGlasshouseCafe');
    }
    if (isInsideGrandCasino) {
      setIsInsideGrandCasino(false);
      dispatchBuddyAction('exitGrandCasino');
    }
    if (isInsideHiddenForestRef.current) {
      setIsInsideHiddenForest(false);
      setIsHiddenForestLoading(false);
      dispatchBuddyAction('exitHiddenForestHollow');
    }
    if (isInsidePrivateHouse) {
      setIsInsidePrivateHouse(false);
      dispatchBuddyAction('exitPrivateHouseInterior');
    }
    if (missionGuideRef.current) {
      clearMissionGuide();
      window.dispatchEvent(
        new CustomEvent('set-tutorial-waypoint', { detail: { target: 'none' } }),
      );
    }
  }, [dispatchBuddyAction, isInsideGrandCasino, isInsidePrivateHouse]);

  const beginPlazaFlyToOnboarding = useCallback(
    (targetMode: 'character_select' | 'gameplay', nextStep: 'guest_character_select' | 'completed') => {
      // A second fly request while one is already pending (duplicate login /
      // session-restore paths) must not replace the pending flight: the
      // arena completion event would carry a session id the fallback timer
      // no longer matches, deadlooking the player on the FLYING banner.
      if (pendingPlazaFlightRef.current) return;
      preparePlazaReturnForAuth();
      const nextSid = plazaFlySessionIdRef.current + 1;
      plazaFlySessionIdRef.current = nextSid;
      pendingPlazaFlightRef.current = {
        sessionId: nextSid,
        nextStep,
      };
      setPlazaFlyTargetMode(targetMode);
      setOnboardingStep('fly_to_plaza');
      document.body.dataset.state = 'playing';
      setGameState('playing');
    },
    [preparePlazaReturnForAuth],
  );

  useEffect(() => {
    const completePlazaFlight = (sid?: number) => {
      const pending = pendingPlazaFlightRef.current;
      if (!pending) return;
      if (typeof sid === 'number' && sid !== pending.sessionId) return;
      pendingPlazaFlightRef.current = null;
      setOnboardingStep(pending.nextStep);
      if (
        pending.nextStep === 'completed' &&
        isSoloTutorialSessionRef.current &&
        !hasExplicitWeatherQueryOverrides() &&
        dailyMissionsStateRef.current.missions.meet_hana.progress < 1
      ) {
        setTutorialStage('go_to_hana');
      }
    };
    const onFlyComplete = (ev: Event) => {
      const detail = (ev as CustomEvent<{ flySessionId?: number }>).detail;
      completePlazaFlight(detail?.flySessionId);
    };
    window.addEventListener('plaza-fly-to-complete', onFlyComplete);
    let fallbackTimer: number | undefined;
    if (onboardingStep === 'fly_to_plaza' && pendingPlazaFlightRef.current) {
      // No session id on purpose: force-complete whatever flight is pending
      // when the timer fires, so a session-id desync can never strand the
      // player in fly_to_plaza with locked controls.
      fallbackTimer = window.setTimeout(() => completePlazaFlight(), 3000);
    }
    return () => {
      window.removeEventListener('plaza-fly-to-complete', onFlyComplete);
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [onboardingStep]);

  const handleSwitchPlayMode = useCallback((nextMode: PlayMode) => {
    soundEngine.playUiClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPlayMode(nextMode);
    if (gameState !== 'playing') {
      setGameState('playing');
    }
  }, [gameState]);

  const activeBgmMode =
    worldMode === 'warzone' || hud.worldMode === 'warzone' ? 'warzone' : 'city';

  const activeSessionMusicTrack: 'none' | 'landing' | 'ingame' = !isPreloadComplete
    ? 'none'
    : gameState === 'title'
      ? 'landing'
      : gameState === 'playing' && onboardingStep === 'completed'
        ? 'ingame'
        : 'none';

  useEffect(() => {
    soundEngine.muted = isMuted;
    soundEngine.musicMuted = isMusicMuted;
    soundEngine.setSfxVolume(audioVolumePct / 100);
    soundEngine.setMusicVolume(musicVolumePct / 100);
  }, [isMuted, isMusicMuted, audioVolumePct, musicVolumePct]);

  useEffect(() => {
    soundEngine.setBgmMode(activeBgmMode);
    soundEngine.setSessionMusicTrack(activeSessionMusicTrack);
  }, [activeBgmMode, activeSessionMusicTrack]);

  const handleToggleAudio = useCallback(() => {
    const next = computeChannelStateAfterToggleMute({
      volumePct: audioVolumePct,
      muted: soundEngine.muted,
      lastNonZeroPct: lastNonZeroSfxPctRef.current,
    });
    lastNonZeroSfxPctRef.current = next.lastNonZeroPct;
    soundEngine.setSfxVolume(next.volumePct / 100);
    soundEngine.muted = next.muted;
    setAudioVolumePct(next.volumePct);
    setIsMuted(next.muted);
    try {
      window.localStorage.setItem('bb_sfx_muted_v1', next.muted ? '1' : '0');
      window.localStorage.setItem('bb_sfx_vol_pct_v1', String(next.volumePct));
    } catch {
      // ignore storage quota errors
    }
    if (!next.muted) {
      soundEngine.playUiClick();
    }
  }, [audioVolumePct]);

  const handleToggleMusic = useCallback(() => {
    const next = computeChannelStateAfterToggleMute({
      volumePct: musicVolumePct,
      muted: soundEngine.musicMuted,
      lastNonZeroPct: lastNonZeroMusicPctRef.current,
    });
    lastNonZeroMusicPctRef.current = next.lastNonZeroPct;
    soundEngine.setMusicVolume(next.volumePct / 100);
    soundEngine.musicMuted = next.muted;
    setMusicVolumePct(next.volumePct);
    setIsMusicMuted(next.muted);
    try {
      window.localStorage.setItem('bb_music_muted_v1', next.muted ? '1' : '0');
      window.localStorage.setItem('bb_music_vol_pct_v1', String(next.volumePct));
    } catch {
      // ignore storage quota errors
    }
    if (!next.muted) {
      soundEngine.startBgm(
        hudRef.current.worldMode === 'warzone' ? 'warzone' : 'city',
      );
    }
    soundEngine.playUiClick();
  }, [musicVolumePct]);

  const handleChangeVolumePct = useCallback((nextPct: number) => {
    const next = computeChannelStateAfterSliderChange(
      {
        volumePct: audioVolumePct,
        muted: soundEngine.muted,
        lastNonZeroPct: lastNonZeroSfxPctRef.current,
      },
      nextPct,
    );
    lastNonZeroSfxPctRef.current = next.lastNonZeroPct;
    setAudioVolumePct(next.volumePct);
    setIsMuted(next.muted);
    soundEngine.setSfxVolume(next.volumePct / 100);
    soundEngine.muted = next.muted;
    try {
      window.localStorage.setItem('bb_sfx_vol_pct_v1', String(next.volumePct));
      window.localStorage.setItem('bb_sfx_muted_v1', next.muted ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, [audioVolumePct]);

  const handleChangeMusicVolumePct = useCallback((nextPct: number) => {
    const next = computeChannelStateAfterSliderChange(
      {
        volumePct: musicVolumePct,
        muted: soundEngine.musicMuted,
        lastNonZeroPct: lastNonZeroMusicPctRef.current,
      },
      nextPct,
    );
    lastNonZeroMusicPctRef.current = next.lastNonZeroPct;
    setMusicVolumePct(next.volumePct);
    setIsMusicMuted(next.muted);
    soundEngine.setMusicVolume(next.volumePct / 100);
    soundEngine.musicMuted = next.muted;
    if (!next.muted) {
      soundEngine.startBgm(
        hudRef.current.worldMode === 'warzone' ? 'warzone' : 'city',
      );
    }
    try {
      window.localStorage.setItem('bb_music_vol_pct_v1', String(next.volumePct));
      window.localStorage.setItem('bb_music_muted_v1', next.muted ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, [musicVolumePct]);

  useEffect(() => {
    return subscribeWeatherDisplaySync((env) => {
      setTimeOfDayHours(env.timeOfDayHours);
      setLightingPreset((prev) => (prev === env.phase ? prev : env.phase));
      setAutoTimeCycle((prev) => (prev === env.autoCycleEnabled ? prev : env.autoCycleEnabled));
      if (env.visualLightingOverride) {
        setVisualLightingOverrideState((prev) =>
          prev === env.visualLightingOverride ? prev : env.visualLightingOverride!,
        );
      }
    });
  }, []);

  const handleSelectVisualLighting = useCallback((mode: VisualLightingOverride) => {
    soundEngine.playUiClick();
    setVisualLightingOverride(mode);
    setVisualLightingOverrideState(mode);
  }, []);

  const handleSelectTimePhase = useCallback(
    (phase: LightingPresetKey) => {
      handleSelectVisualLighting(phase);
    },
    [handleSelectVisualLighting],
  );

  const handleCycleLighting = useCallback(() => {
    const viewOrder: VisualLightingOverride[] = ['auto', 'dusk', 'night', 'dawn', 'day'];
    const idx = viewOrder.indexOf(visualLightingOverride);
    const next = viewOrder[(idx + 1) % viewOrder.length];
    handleSelectVisualLighting(next);
  }, [handleSelectVisualLighting, visualLightingOverride]);

  const handleChangeTimeOfDayHours = useCallback((hours: number) => {
    const norm = normalizeHours24(hours);
    const nextPhase = resolvePhaseFromHours(norm);
    setTimeOfDayHours(norm);
    setLightingPreset(nextPhase);
    setWeatherControlConfig({ timeOfDayHours: norm, phase: nextPhase });
  }, []);

  const handleSelectWeatherCondition = useCallback((condition: WeatherConditionKey) => {
    soundEngine.playUiClick();
    setWeatherCondition(condition);
    setWeatherControlConfig({ weatherCondition: condition });
  }, []);

  const handleSelectRainIntensityTier = useCallback((tier: RainIntensityTier) => {
    soundEngine.playUiClick();
    setRainIntensityTier(tier);
    setWeatherControlConfig({ rainIntensityTier: tier });
  }, []);

  const handleToggleAutoTimeCycle = useCallback((enabled: boolean) => {
    soundEngine.playUiClick();
    setAutoTimeCycle(enabled);
    setWeatherControlConfig({ autoCycleEnabled: enabled });
  }, []);

  const handleChangeCityLightsScale = useCallback((scale: number) => {
    const clamped = Math.max(
      CITY_LIGHTS_SCALE_BOUNDS.min,
      Math.min(CITY_LIGHTS_SCALE_BOUNDS.max, scale),
    );
    setCityLightsScale(clamped);
    setWeatherControlConfig({ cityLightsScale: clamped });
  }, []);

  const handleToggleFovMode = useCallback(() => {
    soundEngine.playUiClick();
    setCameraFovMode((prev) => (prev === 'webgl35' ? 'ortho18' : 'webgl35'));
  }, []);

  useEffect(() => {
    const onToggleKiosk = () => {
      setIsKioskModalOpen((prev) => {
        const next = !prev;
        if (next) {
          setActiveSpecialModal('none');
          setIsSocialChatModalOpen(false);
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
        }
        return next;
      });
    };
    const onCloseKiosk = () => {
      setIsKioskModalOpen(false);
    };
    const onOpenNpcMerchant = (ev: Event) => {
      if (hudRef.current.worldMode === 'warzone') return;
      const detail = (
        ev as CustomEvent<{ location?: MerchantLocationId; locationId?: MerchantLocationId }>
      ).detail;
      const rawLoc = detail?.location ?? detail?.locationId;
      const loc: MerchantLocationId =
        rawLoc === 'beach_house'
          ? 'beach_house'
          : rawLoc === 'central_plaza'
            ? 'central_plaza'
            : 'lobby_cafe';
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsSocialChatModalOpen(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      openMerchantInChatSession(loc);
    };
    const onOpenCitizenDialogue = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          citizenId?: string;
          arrivalPlaceLabel?: string;
          districtTourIntro?: boolean;
          districtArrivalReady?: boolean;
        }>
      ).detail;
      const rawCid = detail?.citizenId;
      const arrivalLabel = detail?.arrivalPlaceLabel?.trim();
      const isDistrictIntro = Boolean(detail?.districtTourIntro);
      const isDistrictArrival =
        Boolean(detail?.districtArrivalReady) ||
        (Boolean(arrivalLabel) && arrivalLabel?.toLowerCase().includes('coingecko'));

      if (rawCid && isDistrictIntro) {
        const canonical = resolveCanonicalCitizenId(rawCid);
        if (canonical) {
          const solSnapshot =
            liveSolUsdPrice > 0 ? ` (SOL is trading around $${liveSolUsdPrice.toFixed(2)} live on CoinGecko)` : '';
          appendNpcChatTurns(dailyMissionsAccountRef.current, canonical, [
            {
              role: 'npc',
              text:
                `Hey! Those two glowing pavilions up on North West Avenue are our new CoinGecko RWA Pavilion and Solana Flagship Store${solSnapshot}. ` +
                `You can explore tokenized gold & US treasuries with live CoinGecko data, or buy digital collectibles paying with any Solana token! Want me to lead the way there?`,
            },
          ]);
        }
        setHanaDistrictTourMode('intro');
      } else if (rawCid && arrivalLabel) {
        const canonical = resolveCanonicalCitizenId(rawCid);
        if (canonical) {
          const prevTranscript = loadNpcChatTranscript(dailyMissionsAccountRef.current, canonical);
          const recentPlayerTexts = prevTranscript
            .filter((t) => t.role === 'player')
            .slice(-3)
            .map((t) => t.text);
          const useIndo = isLikelyIndonesianChatInput('', recentPlayerTexts);
          const arrivalLine = isDistrictArrival
            ? `Here we are at the CoinGecko & Solana District! Lot N-01 on the left is the CoinGecko RWA Pavilion, and Lot N-02 right next to it is the Solana Pay-With-Any-Token Store. Tap either one to step inside!`
            : useIndo
              ? `Nah, kita udah sampai di ${arrivalLabel}! Mau lanjut ngapain nih?`
              : `Here we are at ${arrivalLabel}! What do you feel like doing next?`;
          appendNpcChatTurns(dailyMissionsAccountRef.current, canonical, [
            { role: 'npc', text: arrivalLine },
          ]);
        }
        setHanaDistrictTourMode(isDistrictArrival ? 'arrived' : null);
      } else {
        setHanaDistrictTourMode(null);
      }
      openCitizenDialogueForId(rawCid);
    };
    const onCloseCitizenDialogue = () => {
      setIsCitizenDialogueOpen(false);
      setHanaDistrictTourMode(null);
    };
    const onOpenHouseInterior = (ev: Event) => {
      // The permanent Model Estate showcase plot is registered as claimed by a
      // system account, so claim status cannot decide this: the Arena reports
      // which plot's door/action triggered entry, and the model estate always
      // opens as the sample house.
      const entryDetail = (
        ev as CustomEvent<{
          team?: 'blue' | 'red' | null;
          commanderIdx?: number | null;
          houseStyle?: HouseArchitectureStyle | null;
          isSampleEntry?: boolean;
          openStudio?: boolean;
        }>
      ).detail;
      const shouldOpenStudio = Boolean(entryDetail?.openStudio);
      const isModelHousePlaqueEntry = Boolean(entryDetail?.isSampleEntry);
      const isSampleEntry =
        isModelHousePlaqueEntry ||
        Boolean(
          entryDetail?.team &&
            typeof entryDetail?.commanderIdx === 'number' &&
            isIntactModelEstateBasePlot(entryDetail.team, entryDetail.commanderIdx),
        );
      const requestedInteriorStyle = parseOptionalHouseArchitectureStyle(entryDetail?.houseStyle);
      const targetInteriorStyle: HouseArchitectureStyle = isModelHousePlaqueEntry
        ? requestedInteriorStyle ?? 'glass_modern'
        : isSampleEntry
          ? 'glass_modern'
          : requestedInteriorStyle ??
            ownedHouseStyleRef.current ??
            houseArchitectureStyleRef.current;
      lastEnteredHousePlotRef.current = {
        team: entryDetail?.team ?? null,
        plotIndex: typeof entryDetail?.commanderIdx === 'number' ? entryDetail.commanderIdx : null,
        viaStudio: shouldOpenStudio,
      };
      setIsKioskModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsInsideGlasshouseCafe(false);
      setIsCafeInteriorLoading(false);
      setIsInsideGrandCasino(false);
      setIsCasinoInteriorLoading(false);
      setIsInsideHiddenForest(false);
      setIsHiddenForestLoading(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setHouseEntryScanState('scanning');
      window.setTimeout(() => {
        soundEngine.playPickup();
        setHouseEntryScanState('verified');
        window.setTimeout(() => {
          setHouseEntryScanState('idle');
          setHouseArchitectureStyle(targetInteriorStyle);
          setIsInsidePrivateHouse(true);
          setIsSampleHouseView(isSampleEntry);
          setIsHouseAccessOpen(false);
          setIsHouseFriendInviteOpen(false);
          setActiveSpecialModal(shouldOpenStudio ? 'house_interior' : 'none');
          if (!isSampleEntry) {
            const aptKey = onChainDeedLedger?.token_id || targetInteriorStyle;
            const aptAccess = getApartmentVisitPermissionForApartment(
              playerPrivacySettingsRef.current,
              aptKey,
            );
            dispatchBuddyAction(
              `setSafezoneAccessMode:${mapApartmentVisitPermissionToSafezoneMode(aptAccess)}`,
            );
          }
        }, 600);
      }, 700);
    };
    const onExitHouseInterior = () => {
      lastEnteredHousePlotRef.current = null;
      setIsInsidePrivateHouse(false);
      setIsHouseFriendInviteOpen(false);
      setIsHouseAccessOpen(false);
      setActiveSpecialModal('none');
      if (ownedHouseStyleRef.current) {
        setHouseArchitectureStyle(ownedHouseStyleRef.current);
      }
    };
    const onEnterGlasshouseCafe = () => {
      setIsKioskModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsProfileModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setIsInsideGrandCasino(false);
      setIsCasinoInteriorLoading(false);
      setIsInsideHiddenForest(false);
      setIsHiddenForestLoading(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setActiveSpecialModal('none');
      setIsInsidePrivateHouse(false);
      setActiveCafeModal('none');
      if (cafeLoadingTimeoutRef.current !== null) {
        window.clearTimeout(cafeLoadingTimeoutRef.current);
      }
      setIsCafeInteriorLoading(true);
      cafeLoadingTimeoutRef.current = window.setTimeout(() => {
        cafeLoadingTimeoutRef.current = null;
        setIsCafeInteriorLoading(false);
      }, 4000);
      setIsInsideGlasshouseCafe(true);
    };
    const onExitGlasshouseCafe = () => {
      if (cafeLoadingTimeoutRef.current !== null) {
        window.clearTimeout(cafeLoadingTimeoutRef.current);
        cafeLoadingTimeoutRef.current = null;
      }
      setIsCafeInteriorLoading(false);
      setIsInsideGlasshouseCafe(false);
      setActiveCafeModal('none');
      setUnifiedBottomDockMode((prev) => (prev === 'work_shift' ? 'none' : prev));
      setIsCafeRotaMenuExpanded(false);
      setCafeShiftState((prev) => ({ ...prev, isWorking: false, activeOrder: null }));
    };
    const onEnterGrandCasinoInterior = () => {
      if (hudRef.current.worldMode === 'warzone') return;
      setIsKioskModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsProfileModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setActiveSpecialModal('none');
      setIsInsidePrivateHouse(false);
      setIsInsideGlasshouseCafe(false);
      setIsCafeInteriorLoading(false);
      setIsInsideHiddenForest(false);
      setIsHiddenForestLoading(false);
      setActiveCafeModal('none');
      if (casinoLoadingTimeoutRef.current !== null) {
        window.clearTimeout(casinoLoadingTimeoutRef.current);
      }
      setIsCasinoInteriorLoading(true);
      casinoLoadingTimeoutRef.current = window.setTimeout(() => {
        casinoLoadingTimeoutRef.current = null;
        setIsCasinoInteriorLoading(false);
      }, 4000);
      setIsInsideGrandCasino(true);
    };
    const onExitGrandCasinoInterior = () => {
      if (casinoLoadingTimeoutRef.current !== null) {
        window.clearTimeout(casinoLoadingTimeoutRef.current);
        casinoLoadingTimeoutRef.current = null;
      }
      setIsCasinoInteriorLoading(false);
      setIsInsideGrandCasino(false);
      setIsGrandCasinoModalOpen(false);
    };
    const onEnterHiddenForestHollow = () => {
      if (hudRef.current.worldMode === 'warzone') return;
      setIsKioskModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsProfileModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      setActiveSpecialModal('none');
      setIsInsidePrivateHouse(false);
      setIsInsideGlasshouseCafe(false);
      setIsCafeInteriorLoading(false);
      setIsInsideGrandCasino(false);
      setIsCasinoInteriorLoading(false);
      setActiveCafeModal('none');
      if (hiddenForestLoadingTimeoutRef.current !== null) {
        window.clearTimeout(hiddenForestLoadingTimeoutRef.current);
      }
      setIsHiddenForestLoading(true);
      hiddenForestLoadingTimeoutRef.current = window.setTimeout(() => {
        hiddenForestLoadingTimeoutRef.current = null;
        setIsHiddenForestLoading(false);
      }, 4000);
      setIsInsideHiddenForest(true);
    };
    const onExitHiddenForestHollow = () => {
      if (hiddenForestLoadingTimeoutRef.current !== null) {
        window.clearTimeout(hiddenForestLoadingTimeoutRef.current);
        hiddenForestLoadingTimeoutRef.current = null;
      }
      setIsHiddenForestLoading(false);
      setIsInsideHiddenForest(false);
    };
    const onStartCafeWorkShiftEvent = () => {
      window.dispatchEvent(new CustomEvent('app-cafe-action', { detail: 'start_shift' }));
    };
    const onOpenCafeOrderModal = () => {
      setIsCafeRotaMenuExpanded(false);
      setActiveCafeModal('order');
    };
    const onOpenCafeAtmModal = () => {
      setIsCafeRotaMenuExpanded(false);
      setActiveCafeModal('atm');
    };
    const onOpenCafeArcadeSlotModal = () => {
      setIsCafeRotaMenuExpanded(false);
      setActiveCafeModal('arcade_slot');
    };
    const onOpenCafePrepModal = (e: Event) => {
      const cat = (e as CustomEvent<{ category?: 'pastry' | 'drink' }>).detail?.category;
      setIsCafeRotaMenuExpanded(false);
      setIsCafeOrderSlideBannerVisible(false);
      setActiveCafeModal(cat === 'pastry' ? 'prep_pastry' : 'prep_drink');
    };
    const onUnifiedBottomDockChange = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          mode?: UnifiedBottomDockActionMode;
          entity?: NearbyEntityUser | null;
        }>
      ).detail;
      const mode = detail?.mode ?? 'none';
      setUnifiedBottomDockMode(mode);
      if (mode !== 'work_shift') {
        setIsCafeRotaMenuExpanded(false);
      }
    };
    const onCafeRotaProximityChange = (e: Event) => {
      const near = Boolean((e as CustomEvent<{ near?: boolean }>).detail?.near);
      setUnifiedBottomDockMode((prev) => {
        if (near) return 'work_shift';
        return prev === 'work_shift' ? 'none' : prev;
      });
      if (!near) {
        setIsCafeRotaMenuExpanded(false);
      }
    };
    const onToggleCafeRotaDockMenu = () => {
      setUnifiedBottomDockMode('work_shift');
      setIsCafeRotaMenuExpanded((prev) => !prev);
    };
    const onStopCafeWorkShiftEvent = () => {
      window.dispatchEvent(new CustomEvent('app-cafe-action', { detail: 'stop_shift' }));
    };
    const onServeCafeActiveOrderEvent = () => {
      window.dispatchEvent(new CustomEvent('app-cafe-action', { detail: 'serve_order' }));
    };
    const onOpenCharacterProfile = (e: Event) => {
      const customEv = e as CustomEvent<{ user: NearbyEntityUser }>;
      if (customEv.detail?.user) {
        setIsKioskModalOpen(false);
        setIsCitizenDialogueOpen(false);
        setIsSocialChatModalOpen(false);
        setIsPersonalWalletModalOpen(false);
        setActiveSpecialModal('none');
        setActiveTeleportKioskModal('none');
        window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
        setProfileTargetUser(customEv.detail.user);
        setIsProfileModalOpen(true);
      }
    };
    const onCloseCharacterProfile = () => {
      setIsProfileModalOpen(false);
      setProfileTargetUser(null);
    };
    const onOpenSocialChatWhisper = (e: Event) => {
      const customEv = e as CustomEvent<{ user: NearbyEntityUser }>;
      if (customEv.detail?.user && !customEv.detail.user.isNpc) {
        setIsKioskModalOpen(false);
        setIsCitizenDialogueOpen(false);
        setIsProfileModalOpen(false);
        setIsPersonalWalletModalOpen(false);
        setActiveSpecialModal('none');
        setActiveTeleportKioskModal('none');
        window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
        setSelectedPrivateUser(customEv.detail.user);
        setIsSocialChatModalOpen(true);
      }
    };
    const onCharacterSelected = (e: Event) => {
      const customEv = e as CustomEvent<{
        user: NearbyEntityUser;
        expandMenu?: boolean;
        pinId?: string;
      }>;
      if (customEv.detail?.user) {
        const nextDockState = resolveCharacterSelectedDockState(customEv.detail);
        setSelectedTargetUser(customEv.detail.user);
        setSelectedTargetPinId(nextDockState.selectedTargetPinId);
        setIsPinTargetPopupOpen(nextDockState.isPinTargetPopupOpen);
        setIsTargetMenuExpanded(nextDockState.isTargetMenuExpanded);
      }
    };
    const onCharacterDeselected = () => {
      setSelectedTargetUser(null);
      setSelectedTargetPinId(null);
      setIsPinTargetPopupOpen(false);
      setIsTargetMenuExpanded(false);
    };
    const onOpenTeleportKioskModal = (e: Event) => {
      if (hudRef.current.worldMode === 'warzone') return;
      const customEv = e as CustomEvent<{
        kind:
          | CityTransitStationId
          | 'lobby_warzone'
          | 'lobby_safezone'
          | 'halte_to_lobby';
      }>;
      const k = customEv.detail?.kind;
      if (k) {
        const resolvedStationId: CityTransitStationId =
          k === 'lobby_warzone' || k === 'lobby_safezone' || k === 'halte_to_lobby'
            ? 'central_plaza'
            : k;
        setIsKioskModalOpen(false);
        setIsCitizenDialogueOpen(false);
        setActiveSpecialModal('none');
        setIsSocialChatModalOpen(false);
        setActiveTeleportKioskModal(resolvedStationId);
      }
    };
    const onCloseTeleportKioskModal = () => {
      setActiveTeleportKioskModal('none');
    };
    const onOpenScooterShowroomModal = () => {
      if (hudRef.current.worldMode === 'warzone') return;
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsProfileModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsFashionBoutiqueModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      setIsScooterShowroomModalOpen(true);
    };
    const onCloseScooterShowroomModal = () => {
      setIsScooterShowroomModalOpen(false);
    };
    const onOpenFashionBoutiqueModal = () => {
      if (hudRef.current.worldMode === 'warzone') return;
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsProfileModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      setIsFashionBoutiqueModalOpen(true);
    };
    const onCloseFashionBoutiqueModal = () => {
      setIsFashionBoutiqueModalOpen(false);
    };
    const onOpenRealEstateCatalogModal = (e: Event) => {
      if (hudRef.current.worldMode === 'warzone') return;
      const tab = (e as CustomEvent<{ tab?: RealEstateCatalogTabId }>).detail?.tab;
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsProfileModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsFashionBoutiqueModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      const targetDept: WestPlazaDepartmentId =
        tab === 'furniture'
          ? 'furniture'
          : tab === 'shops'
            ? 'shop_buildings'
            : 'apartments';
      openWestPlazaCatalog(targetDept);
    };
    const onCloseRealEstateCatalogModal = () => {
      setIsRealEstateCatalogModalOpen(false);
    };
    const onOpenGrandCasinoModal = (e: Event) => {
      if (hudRef.current.worldMode === 'warzone') return;
      const evDetail = (
        e as CustomEvent<{ tab?: CasinoTab; slotVariant?: CasinoSlotGameVariant }>
      ).detail;
      const requestedTab = evDetail?.tab;
      if (
        requestedTab === 'slots' ||
        requestedTab === 'roulette' ||
        requestedTab === 'blackjack' ||
        requestedTab === 'cashier' ||
        requestedTab === 'bar'
      ) {
        setGrandCasinoInitialTab(requestedTab);
      }
      const reqVariant = evDetail?.slotVariant;
      if (
        reqVariant === 'lucky_draw' ||
        reqVariant === 'classic_reels' ||
        reqVariant === 'multi_line_3x3' ||
        reqVariant === 'fortune_wheel'
      ) {
        setGrandCasinoSlotVariant(reqVariant);
      }
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsProfileModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsScooterShowroomModalOpen(false);
      setIsFashionBoutiqueModalOpen(false);
      setIsRealEstateCatalogModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      setIsGrandCasinoModalOpen(true);
    };
    const onCloseGrandCasinoModal = () => {
      setIsGrandCasinoModalOpen(false);
    };
    const onCityTramRideProgress = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          originStationId: CityTransitStationId;
          destinationStationId: CityTransitStationId;
          progress01: number;
          phase?: 'boarding' | 'departing';
          fadeOutAlpha?: number;
        }>
      ).detail;
      if (detail) {
        setTramRideCutsceneUi({
          active: true,
          originStationId: detail.originStationId,
          destinationStationId: detail.destinationStationId,
          progress01: detail.progress01,
          phase: detail.phase,
          fadeOutAlpha: detail.fadeOutAlpha,
        });
      }
    };
    const onCityTramRideComplete = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          destinationStationId: CityTransitStationId;
          worldMode: WorldMode;
          team?: 'blue' | 'red';
        }>
      ).detail;
      setTramRideCutsceneUi(null);
      if (detail) {
        setWorldMode(detail.worldMode);
        if (detail.team) {
          setWorldInitialTeam(detail.team);
        }
        setHud((prev) => ({
          ...prev,
          worldMode: detail.worldMode,
          isInsideLobbySafezone: detail.destinationStationId === 'central_plaza',
          cityArenaMode: detail.worldMode === 'warzone' ? 'warzone' : 'safezone',
          playerTeam: detail.team ?? prev.playerTeam,
        }));
        // Mission guide leg 2: the tram reached any matching station for this mission,
        // so the waypoint switches from the transit kiosk to the live NPC or exact final target.
        const guide = missionGuideRef.current;
        const acceptedStations =
          guide?.acceptStationIds && guide.acceptStationIds.length > 0
            ? guide.acceptStationIds
            : guide?.stationId
              ? [guide.stationId]
              : [];
        if (
          guide &&
          (guide.stage === 'to_kiosk' || guide.waypointTarget === 'kai' || guide.waypointTarget === 'tari') &&
          acceptedStations.includes(detail.destinationStationId)
        ) {
          let nextFinalX = guide.finalX;
          let nextFinalZ = guide.finalZ;
          if (guide.missionId === 'go_fishing') {
            if (detail.destinationStationId === 'nw_fishing_lake') {
              nextFinalX = -42.2;
              nextFinalZ = -6.5;
            } else if (
              detail.destinationStationId === 'kai_fish_market' ||
              detail.destinationStationId === 'beachfront_harbor'
            ) {
              nextFinalX = 86.85;
              nextFinalZ = 65.65;
            }
          }
          const resolvedNpcTarget = guide.waypointTarget ?? 'coord';
          const nextGuide = {
            ...guide,
            stage: 'direct' as const,
            finalX: nextFinalX,
            finalZ: nextFinalZ,
          };
          missionGuideRef.current = nextGuide;
          setMissionGuide(nextGuide);
          setMissionGuideDistanceM(null);
          window.dispatchEvent(
            new CustomEvent('set-tutorial-waypoint', {
              detail:
                resolvedNpcTarget === 'kai' ||
                resolvedNpcTarget === 'tari' ||
                resolvedNpcTarget === 'hana'
                  ? {
                      target: resolvedNpcTarget,
                      color: '#22ff5e',
                      trackMissionGuide: true,
                    }
                  : {
                      target: 'coord',
                      x: nextFinalX,
                      z: nextFinalZ,
                      color: '#22ff5e',
                    },
            }),
          );
        }
      }
    };
    window.addEventListener('toggle-kiosk-ui', onToggleKiosk);
    window.addEventListener('close-kiosk-ui', onCloseKiosk);
    window.addEventListener('open-npc-merchant-ui', onOpenNpcMerchant);
    window.addEventListener('open-citizen-dialogue-ui', onOpenCitizenDialogue);
    window.addEventListener('close-citizen-dialogue-ui', onCloseCitizenDialogue);
    window.addEventListener('open-house-interior-ui', onOpenHouseInterior);
    window.addEventListener('exit-house-interior-ui', onExitHouseInterior);
    const onCafeInteriorReady = () => {
      if (cafeLoadingTimeoutRef.current !== null) {
        window.clearTimeout(cafeLoadingTimeoutRef.current);
        cafeLoadingTimeoutRef.current = null;
      }
      setIsCafeInteriorLoading(false);
    };
    const onCasinoInteriorReady = () => {
      if (casinoLoadingTimeoutRef.current !== null) {
        window.clearTimeout(casinoLoadingTimeoutRef.current);
        casinoLoadingTimeoutRef.current = null;
      }
      setIsCasinoInteriorLoading(false);
    };
    const onHiddenForestHollowReady = () => {
      if (hiddenForestLoadingTimeoutRef.current !== null) {
        window.clearTimeout(hiddenForestLoadingTimeoutRef.current);
        hiddenForestLoadingTimeoutRef.current = null;
      }
      setIsHiddenForestLoading(false);
    };
    window.addEventListener('enter-glasshouse-cafe', onEnterGlasshouseCafe);
    window.addEventListener('exit-glasshouse-cafe', onExitGlasshouseCafe);
    window.addEventListener('cafe-interior-ready', onCafeInteriorReady);
    window.addEventListener('enter-grand-casino-interior', onEnterGrandCasinoInterior);
    window.addEventListener('exit-grand-casino-interior', onExitGrandCasinoInterior);
    window.addEventListener('casino-interior-ready', onCasinoInteriorReady);
    window.addEventListener('enter-hidden-forest-hollow', onEnterHiddenForestHollow);
    window.addEventListener('exit-hidden-forest-hollow', onExitHiddenForestHollow);
    window.addEventListener('hidden-forest-hollow-ready', onHiddenForestHollowReady);
    window.addEventListener('open-cafe-order-modal', onOpenCafeOrderModal);
    window.addEventListener('open-cafe-atm-modal', onOpenCafeAtmModal);
    window.addEventListener('open-cafe-arcade-slot-modal', onOpenCafeArcadeSlotModal);
    window.addEventListener('open-cafe-prep-modal', onOpenCafePrepModal);
    window.addEventListener('unified-bottom-dock-change', onUnifiedBottomDockChange);
    window.addEventListener('cafe-rota-proximity-change', onCafeRotaProximityChange);
    window.addEventListener('toggle-cafe-rota-dock-menu', onToggleCafeRotaDockMenu);
    window.addEventListener('start-cafe-work-shift', onStartCafeWorkShiftEvent);
    window.addEventListener('stop-cafe-work-shift', onStopCafeWorkShiftEvent);
    window.addEventListener('serve-cafe-active-order', onServeCafeActiveOrderEvent);
    window.addEventListener('open-character-profile-modal', onOpenCharacterProfile);
    window.addEventListener('close-character-profile-modal', onCloseCharacterProfile);
    window.addEventListener('open-social-chat-whisper', onOpenSocialChatWhisper);
    window.addEventListener('character-selected', onCharacterSelected);
    window.addEventListener('character-deselected', onCharacterDeselected);
    window.addEventListener('open-teleport-kiosk-modal', onOpenTeleportKioskModal);
    window.addEventListener('close-teleport-kiosk-modal', onCloseTeleportKioskModal);
    window.addEventListener('open-scooter-showroom-modal', onOpenScooterShowroomModal);
    window.addEventListener('close-scooter-showroom-modal', onCloseScooterShowroomModal);
    window.addEventListener('open-fashion-boutique-modal', onOpenFashionBoutiqueModal);
    window.addEventListener('close-fashion-boutique-modal', onCloseFashionBoutiqueModal);
    window.addEventListener('open-realestate-catalog-modal', onOpenRealEstateCatalogModal);
    window.addEventListener('close-realestate-catalog-modal', onCloseRealEstateCatalogModal);
    window.addEventListener('open-grand-casino-modal', onOpenGrandCasinoModal);
    window.addEventListener('close-grand-casino-modal', onCloseGrandCasinoModal);
    window.addEventListener('city-tram-ride-progress', onCityTramRideProgress);
    window.addEventListener('city-tram-ride-complete', onCityTramRideComplete);
    const onScooterDismounted = () => setEquippedScooterKind(null);
    const onScooterMounted = (e: Event) => {
      const kind = (e as CustomEvent<{ kind?: UrbanScooterKind }>).detail?.kind;
      if (kind === 'electric_scooter_bike' || kind === 'push_kick_scooter') {
        setEquippedScooterKind(kind);
        try {
          window.localStorage.setItem('bb_preferred_scooter_kind_v1', kind);
        } catch {
          // ignore storage errors
        }
      }
    };
    const onOpenHeroCubesRadialMenu = () => {
      setIsPinTargetPopupOpen(false);
      setIsCafeRotaMenuExpanded(false);
      setIsHeroCubesRadialMenuOpen(true);
    };
    const onOpenFlagshipPavilionModal = (ev: Event) => {
      const pav = (
        ev as CustomEvent<{ pavilion?: 'coingecko_rwa' | 'solana_store' }>
      ).detail?.pavilion;
      if (pav === 'coingecko_rwa' || pav === 'solana_store') {
        setIsHeroCubesRadialMenuOpen(false);
        setIsCitizenDialogueOpen(false);
        setActiveFlagshipPavilionModal(pav);
      }
    };
    const onDistrictFlyoverState = (ev: Event) => {
      const d = (
        ev as CustomEvent<{
          active?: boolean;
          phase?: DistrictFlyoverInteractivePhase | 'done';
          stepIndex?: number;
          caption?: string;
          progress01?: number;
        }>
      ).detail;
      if (d?.active) {
        setIsHeroCubesRadialMenuOpen(false);
        const phase: DistrictFlyoverInteractivePhase =
          d.phase === 'narrating' ||
          d.phase === 'swoop_to_catalog' ||
          d.phase === 'catalog_preview' ||
          d.phase === 'return_to_player'
            ? d.phase
            : 'lift_and_glide';
        if (phase === 'return_to_player') {
          setFlyoverPreviewStage('none');
          if (wasAutoOpenedCatalogForFlyoverRef.current) {
            wasAutoOpenedCatalogForFlyoverRef.current = false;
            setActiveDistrictPlazaCatalog(null);
          }
        }
        setDistrictFlyoverUi({
          active: true,
          phase,
          stepIndex: typeof d.stepIndex === 'number' ? d.stepIndex : 0,
          caption: d.caption ?? 'Commercial Shop Lots',
          progress01: typeof d.progress01 === 'number' ? d.progress01 : 0,
        });
      } else {
        setFlyoverPreviewStage('none');
        if (wasAutoOpenedCatalogForFlyoverRef.current) {
          wasAutoOpenedCatalogForFlyoverRef.current = false;
          setActiveDistrictPlazaCatalog(null);
        }
        setDistrictFlyoverUi(null);
      }
    };
    const onNpcLeadProgress = (ev: Event) => {
      const d = (
        ev as CustomEvent<{
          active?: boolean;
          npcName?: string;
          label?: string;
          distanceM?: number;
        }>
      ).detail;
      if (d?.active) {
        setNpcLeadProgressUi({
          active: true,
          npcName: d.npcName ?? 'Hana',
          label: d.label ?? 'CoinGecko & Solana District',
          distanceM: typeof d.distanceM === 'number' ? d.distanceM : 0,
        });
      } else {
        setNpcLeadProgressUi(null);
      }
    };
    const onWestPlazaKioskDexArrived = () => {
      setIsDexModalOpen(true);
    };
    window.addEventListener('open-hero-cubes-radial-menu', onOpenHeroCubesRadialMenu);
    window.addEventListener('open-flagship-pavilion-modal', onOpenFlagshipPavilionModal);
    window.addEventListener('district-flyover-state', onDistrictFlyoverState);
    window.addEventListener('west-plaza-kiosk-dex-arrived', onWestPlazaKioskDexArrived);
    window.addEventListener('npc-lead-progress', onNpcLeadProgress);
    window.addEventListener('scooter-dismounted', onScooterDismounted);
    window.addEventListener('scooter-mounted', onScooterMounted);
    return () => {
      window.removeEventListener('open-hero-cubes-radial-menu', onOpenHeroCubesRadialMenu);
      window.removeEventListener('open-flagship-pavilion-modal', onOpenFlagshipPavilionModal);
      window.removeEventListener('district-flyover-state', onDistrictFlyoverState);
      window.removeEventListener('west-plaza-kiosk-dex-arrived', onWestPlazaKioskDexArrived);
      window.removeEventListener('npc-lead-progress', onNpcLeadProgress);
      window.removeEventListener('toggle-kiosk-ui', onToggleKiosk);
      window.removeEventListener('close-kiosk-ui', onCloseKiosk);
      window.removeEventListener('open-npc-merchant-ui', onOpenNpcMerchant);
      window.removeEventListener('open-citizen-dialogue-ui', onOpenCitizenDialogue);
      window.removeEventListener('close-citizen-dialogue-ui', onCloseCitizenDialogue);
      window.removeEventListener('open-house-interior-ui', onOpenHouseInterior);
      window.removeEventListener('exit-house-interior-ui', onExitHouseInterior);
      if (cafeLoadingTimeoutRef.current !== null) {
        window.clearTimeout(cafeLoadingTimeoutRef.current);
        cafeLoadingTimeoutRef.current = null;
      }
      if (casinoLoadingTimeoutRef.current !== null) {
        window.clearTimeout(casinoLoadingTimeoutRef.current);
        casinoLoadingTimeoutRef.current = null;
      }
      if (hiddenForestLoadingTimeoutRef.current !== null) {
        window.clearTimeout(hiddenForestLoadingTimeoutRef.current);
        hiddenForestLoadingTimeoutRef.current = null;
      }
      window.removeEventListener('enter-glasshouse-cafe', onEnterGlasshouseCafe);
      window.removeEventListener('exit-glasshouse-cafe', onExitGlasshouseCafe);
      window.removeEventListener('cafe-interior-ready', onCafeInteriorReady);
      window.removeEventListener('enter-grand-casino-interior', onEnterGrandCasinoInterior);
      window.removeEventListener('exit-grand-casino-interior', onExitGrandCasinoInterior);
      window.removeEventListener('casino-interior-ready', onCasinoInteriorReady);
      window.removeEventListener('enter-hidden-forest-hollow', onEnterHiddenForestHollow);
      window.removeEventListener('exit-hidden-forest-hollow', onExitHiddenForestHollow);
      window.removeEventListener('hidden-forest-hollow-ready', onHiddenForestHollowReady);
      window.removeEventListener('open-cafe-order-modal', onOpenCafeOrderModal);
      window.removeEventListener('open-cafe-atm-modal', onOpenCafeAtmModal);
      window.removeEventListener('open-cafe-arcade-slot-modal', onOpenCafeArcadeSlotModal);
      window.removeEventListener('open-cafe-prep-modal', onOpenCafePrepModal);
      window.removeEventListener('unified-bottom-dock-change', onUnifiedBottomDockChange);
      window.removeEventListener('cafe-rota-proximity-change', onCafeRotaProximityChange);
      window.removeEventListener('toggle-cafe-rota-dock-menu', onToggleCafeRotaDockMenu);
      window.removeEventListener('start-cafe-work-shift', onStartCafeWorkShiftEvent);
      window.removeEventListener('stop-cafe-work-shift', onStopCafeWorkShiftEvent);
      window.removeEventListener('serve-cafe-active-order', onServeCafeActiveOrderEvent);
      window.removeEventListener('open-character-profile-modal', onOpenCharacterProfile);
      window.removeEventListener('close-character-profile-modal', onCloseCharacterProfile);
      window.removeEventListener('open-social-chat-whisper', onOpenSocialChatWhisper);
      window.removeEventListener('character-selected', onCharacterSelected);
      window.removeEventListener('character-deselected', onCharacterDeselected);
      window.removeEventListener('open-teleport-kiosk-modal', onOpenTeleportKioskModal);
      window.removeEventListener('close-teleport-kiosk-modal', onCloseTeleportKioskModal);
      window.removeEventListener('open-scooter-showroom-modal', onOpenScooterShowroomModal);
      window.removeEventListener('close-scooter-showroom-modal', onCloseScooterShowroomModal);
      window.removeEventListener('open-fashion-boutique-modal', onOpenFashionBoutiqueModal);
      window.removeEventListener('close-fashion-boutique-modal', onCloseFashionBoutiqueModal);
      window.removeEventListener('open-realestate-catalog-modal', onOpenRealEstateCatalogModal);
      window.removeEventListener('close-realestate-catalog-modal', onCloseRealEstateCatalogModal);
      window.removeEventListener('open-grand-casino-modal', onOpenGrandCasinoModal);
      window.removeEventListener('close-grand-casino-modal', onCloseGrandCasinoModal);
      window.removeEventListener('city-tram-ride-progress', onCityTramRideProgress);
      window.removeEventListener('city-tram-ride-complete', onCityTramRideComplete);
      window.removeEventListener('scooter-dismounted', onScooterDismounted);
      window.removeEventListener('scooter-mounted', onScooterMounted);
    };
  }, [openMerchantInChatSession, openCitizenDialogueForId]);

  // Kick off the two-stage auto-preview (Shop Buildings Catalog -> Building's Own Storefront Modal)
  useEffect(() => {
    if (!districtFlyoverUi?.active || districtFlyoverUi.phase !== 'catalog_preview') {
      setFlyoverPreviewStage('none');
      return;
    }
    setFlyoverPreviewStage('shop_catalog');
  }, [districtFlyoverUi?.active, districtFlyoverUi?.phase]);

  // Drive Stage 1 (West Plaza Shop Buildings Catalog) -> Stage 2 (Lot N-06 Building Storefront Modal) -> Return
  useEffect(() => {
    if (flyoverPreviewStage === 'shop_catalog') {
      wasAutoOpenedCatalogForFlyoverRef.current = true;
      openWestPlazaCatalog('shop_buildings');
      const timer = window.setTimeout(() => {
        if (wasAutoOpenedCatalogForFlyoverRef.current) {
          wasAutoOpenedCatalogForFlyoverRef.current = false;
          setActiveDistrictPlazaCatalog(null);
        }
        setFlyoverPreviewStage('building_storefront');
      }, Math.round(DISTRICT_NARRATION_SHOP_CATALOG_PREVIEW_SEC * 1000));
      return () => {
        window.clearTimeout(timer);
      };
    }
    if (flyoverPreviewStage === 'building_storefront') {
      window.dispatchEvent(new CustomEvent('wardrobe-studio-pause', { detail: { paused: true } }));
      const timer = window.setTimeout(() => {
        setFlyoverPreviewStage('none');
        window.dispatchEvent(
          new CustomEvent('wardrobe-studio-pause', { detail: { paused: false } }),
        );
        window.dispatchEvent(new CustomEvent('district-flyover-catalog-closed'));
      }, Math.round(DISTRICT_NARRATION_STOREFRONT_PREVIEW_SEC * 1000));
      return () => {
        window.clearTimeout(timer);
      };
    }
    return undefined;
  }, [flyoverPreviewStage, openWestPlazaCatalog]);

  useEffect(() => {
    if (missionGuideRef.current) return;
    window.dispatchEvent(
      new CustomEvent('set-tutorial-waypoint', {
        detail: {
          target: tutorialStage === 'go_to_hana' && hanaTourPhase === 'none' ? 'hana' : 'none',
        },
      }),
    );
  }, [tutorialStage, hanaTourPhase]);

  // Mission guide: the 3D chevron waypoint (tutorial waypoint `coord` mode)
  // reports distance and arrival from the world renderer.
  useEffect(() => {
    const onGuideProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<{ distanceM?: number }>).detail;
      if (typeof detail?.distanceM === 'number') {
        setMissionGuideDistanceM(detail.distanceM);
      }
    };
    const onGuideArrived = () => {
      clearMissionGuide();
      soundEngine.playUiClick();
    };
    window.addEventListener('mission-guide-progress', onGuideProgress);
    window.addEventListener('mission-guide-arrived', onGuideArrived);
    const onClickToWalkSync = (ev: Event) => {
      const detail = (ev as CustomEvent<ClickToWalkHudSummary>).detail;
      if (detail) setClickToWalkSync(detail);
    };
    window.addEventListener('click-to-walk-sync', onClickToWalkSync);
    return () => {
      window.removeEventListener('mission-guide-progress', onGuideProgress);
      window.removeEventListener('mission-guide-arrived', onGuideArrived);
      window.removeEventListener('click-to-walk-sync', onClickToWalkSync);
    };
  }, []);

  // Clear the mission guide as soon as its mission is completed.
  useEffect(() => {
    if (!missionGuide) return;
    const def = DAILY_MISSIONS_CATALOG.find((m) => m.id === missionGuide.missionId);
    const entry = dailyMissionsState.missions[missionGuide.missionId];
    if (def && entry && entry.progress >= def.targetCount) {
      window.dispatchEvent(
        new CustomEvent('set-tutorial-waypoint', { detail: { target: 'none' } }),
      );
      clearMissionGuide();
    }
  }, [dailyMissionsState, missionGuide]);

  // Unread letters feed the WORLD chat button badge alongside unread private
  // messages. Refreshed on account change, when the chat modal closes
  // (letters may have been read), and once a minute.
  const letterAccount = hud.nearWalletId || playerUid || null;
  useEffect(() => {
    if (!letterAccount) {
      setUnreadLetterCount(0);
      setLatestUnreadLetter(null);
      setInboxLetters([]);
      setLiveIncomingFriendSignals([]);
      return;
    }
    let cancelled = false;
    const loadUnreadLetters = async () => {
      const rows = await fetchLettersForAccount(letterAccount, 50);
      if (!cancelled) {
        setInboxLetters(rows);
        const unread = rows.filter((row) => !row.isRead && row.kind !== 'friend_request');
        setUnreadLetterCount(unread.length);
        setLatestUnreadLetter(unread[0] ?? null);
        const { nextGraph, newlyAddedFriends } = reconcileAcceptedFriendLetters(
          playerSocialGraphRef.current,
          rows,
        );
        if (newlyAddedFriends.length > 0) {
          const persisted = writeStoredSocialGraph(nextGraph);
          playerSocialGraphRef.current = persisted;
          setPlayerSocialGraph(persisted);
          for (const f of newlyAddedFriends) {
            dispatchBuddyAction(`addSafezoneFriend:${f.id}`);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT));
          }
        }
      }
    };
    void loadUnreadLetters();
    const intervalId = window.setInterval(loadUnreadLetters, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [letterAccount, isSocialChatVisible, isSmartphoneOsOpen]);

  // Real-time friend request & acceptance signals over Supabase Broadcast:
  // pops a temporary auto-dismissing floating HUD pill (9s) while keeping the
  // persisted request inside Online -> Requests (and Letters) if unanswered.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFriendSignal = (event: Event) => {
      const ev = (event as CustomEvent<WorldMultiplayerFriendSignalEvent>).detail;
      if (!ev || !ev.fromAccount || !ev.targetAccount) return;
      const localAccount = (
        hudRef.current.nearWalletId ||
        playerUid ||
        nep171Ledger.ownerNearAccount ||
        ''
      )
        .trim()
        .toLowerCase();
      if (localAccount.length < 2 || ev.targetAccount.toLowerCase() !== localAccount) return;
      const fromAccount = ev.fromAccount.trim().toLowerCase();
      const fromName = simplifyDisplayName(ev.fromDisplayName || fromAccount) || fromAccount;
      if (fromAccount === localAccount) return;

      if (ev.kind === 'friend_request') {
        if (
          isFriendWith(playerSocialGraphRef.current, fromAccount, fromName) ||
          isPlayerBlocked(playerPrivacySettingsRef.current.blockedPlayers, fromAccount, fromName)
        ) {
          return;
        }
        const nowMs = ev.sentAtMs || Date.now();
        setLiveIncomingFriendSignals((prev) => {
          const filtered = prev.filter((item) => item.senderAccount !== fromAccount);
          return [{ senderAccount: fromAccount, senderName: fromName, receivedAtMs: nowMs }, ...filtered];
        });
        setFloatingFriendRequestToast({
          senderAccount: fromAccount,
          senderName: fromName,
          receivedAtMs: nowMs,
        });
        soundEngine.playUiTabSwitch(1);
        void fetchLettersForAccount(localAccount, 50).then((rows) => {
          setInboxLetters(rows);
          const unread = rows.filter((row) => !row.isRead && row.kind !== 'friend_request');
          setUnreadLetterCount(unread.length);
          setLatestUnreadLetter(unread[0] ?? null);
        });
      } else if (ev.kind === 'friend_accepted') {
        const nextGraph = addFriendEntry(playerSocialGraphRef.current, {
          id: fromAccount,
          name: fromName,
        });
        const persisted = writeStoredSocialGraph(nextGraph);
        playerSocialGraphRef.current = persisted;
        setPlayerSocialGraph(persisted);
        dispatchBuddyAction(`addSafezoneFriend:${fromAccount}`);
        window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT));
        soundEngine.playUiConfirm();
        setFloatingFriendAcceptedToast(`${fromName} accepted your friend request!`);
      }
    };
    window.addEventListener('world-friend-signal', handleFriendSignal);
    return () => {
      window.removeEventListener('world-friend-signal', handleFriendSignal);
    };
  }, [dispatchBuddyAction, nep171Ledger.ownerNearAccount, playerUid]);

  // Auto-hide floating HUD friend-request pill after 9 seconds if unanswered;
  // the request itself stays safely inside Online -> Requests (and Letters).
  useEffect(() => {
    if (!floatingFriendRequestToast) return;
    const timer = window.setTimeout(() => {
      setFloatingFriendRequestToast((prev) =>
        prev && prev.receivedAtMs === floatingFriendRequestToast.receivedAtMs ? null : prev,
      );
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [floatingFriendRequestToast]);

  useEffect(() => {
    if (!floatingFriendAcceptedToast) return;
    const timer = window.setTimeout(() => {
      setFloatingFriendAcceptedToast(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [floatingFriendAcceptedToast]);

  const beginLiveWorldTransition = useCallback(() => {
    if (liveWorldTransitionTimerRef.current !== null) return;
    const acct = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
    if (acct) {
      markJoinedLiveWorld(acct);
      markHanaOnboardingTourCompleted(acct);
    }
    pendingSoloTutorialRef.current = false;
    visitedHanaInSoloTutorialRef.current = false;
    setTutorialStage('none');
    setHanaTourPhase('none');
    setLiveWorldTransitionPhase('connecting');
    setLiveWorldTransitionProgress(16);

    if (!hasExplicitWeatherQueryOverrides()) {
      syncWeatherToLiveWorldClock();
    }
    dispatchBuddyAction('enterLiveWestPlazaSpawn');

    const stepTimer = window.setInterval(() => {
      setLiveWorldTransitionProgress((prev) => (prev >= 92 ? prev : Math.min(92, prev + 16)));
    }, 170);

    liveWorldTransitionTimerRef.current = window.setTimeout(() => {
      window.clearInterval(stepTimer);
      liveWorldTransitionTimerRef.current = null;
      setLiveWorldTransitionProgress(100);
      setIsSoloTutorialSession(false);
      setLiveWorldTransitionPhase('idle');
      soundEngine.playPickup();
    }, 1350);
  }, [dispatchBuddyAction, playerUid]);

  useEffect(() => {
    if (
      tutorialStage === 'go_to_hana' &&
      activeSpecialModal === 'npc_merchant' &&
      merchantLocation === 'lobby_cafe'
    ) {
      setTutorialStage('none');
    }
  }, [tutorialStage, activeSpecialModal, merchantLocation]);

  useEffect(() => {
    if (!isSoloTutorialSession) {
      visitedHanaInSoloTutorialRef.current = false;
      return;
    }
    if (activeSpecialModal === 'npc_merchant' && merchantLocation === 'lobby_cafe') {
      visitedHanaInSoloTutorialRef.current = true;
    } else if (
      activeSpecialModal === 'none' &&
      !isSmartphoneOsOpen &&
      !activeDistrictPlazaCatalog &&
      visitedHanaInSoloTutorialRef.current &&
      liveWorldTransitionPhase === 'idle'
    ) {
      beginLiveWorldTransition();
    }
  }, [
    activeDistrictPlazaCatalog,
    activeSpecialModal,
    beginLiveWorldTransition,
    isSmartphoneOsOpen,
    isSoloTutorialSession,
    liveWorldTransitionPhase,
    merchantLocation,
  ]);

  // Kai phone contact: Kai is reachable through the player's phone (social
  // modal), so the chat-haggling feature can be discovered without walking to
  // East Beach first. He also calls the player once — the first time they
  // have a fish to sell. Both flags persist per device.
  const [kaiPhoneState, setKaiPhoneState] = useState<{ called: boolean; met: boolean }>(() => {
    try {
      const raw = window.localStorage.getItem('bb_kai_phone_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { called?: boolean; met?: boolean };
        return { called: Boolean(parsed.called), met: Boolean(parsed.met) };
      }
    } catch {
      // ignore
    }
    return { called: false, met: false };
  });
  const [kaiIncomingCall, setKaiIncomingCall] = useState<'idle' | 'ringing' | 'answered'>('idle');
  const [kaiSessionIsFirstMeet, setKaiSessionIsFirstMeet] = useState<boolean>(false);
  const persistKaiPhoneState = (next: { called: boolean; met: boolean }) => {
    setKaiPhoneState(next);
    try {
      window.localStorage.setItem('bb_kai_phone_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };
  const openKaiChatFromPhone = useCallback(() => {
    soundEngine.stopPhoneRing();
    setKaiIncomingCall('idle');
    setIsKioskModalOpen(false);
    setIsSocialChatModalOpen(false);
    setIsDailyMissionsModalOpen(false);
    setActiveTeleportKioskModal('none');
    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
    openMerchantInChatSession('beach_house');
  }, [openMerchantInChatSession]);

  useEffect(() => {
    if (onboardingStep !== 'subwallet_naming') return;
    const clean = subWalletHandleDraft
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, MAX_USERNAME_LENGTH);
    const fullSubId = clean ? `${clean}.cerria.sol` : '';
    const formatCheck = validateUsernameFormat(clean);
    if (!formatCheck.valid) {
      setSubWalletAvailability({
        checking: false,
        validFormat: false,
        available: false,
        ownedByCurrentDevice: false,
        subAccountId: fullSubId,
        reason:
          formatCheck.reason ||
          `Gunakan ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} huruf atau angka (contoh: sakura).`,
      });
      return;
    }

    let cancelled = false;
    setSubWalletAvailability({
      checking: true,
      validFormat: true,
      available: false,
      ownedByCurrentDevice: false,
      subAccountId: fullSubId,
      reason: undefined,
    });

    const activeAccount =
      connectedExternalWalletId || hudRef.current.nearWalletId || playerUid || '';
    const timer = window.setTimeout(() => {
      void checkUsernameAvailabilityInSupabase(clean, activeAccount).then((res) => {
        if (cancelled) return;
        setSubWalletAvailability({
          checking: false,
          validFormat: res.validFormat,
          available: res.available,
          ownedByCurrentDevice: res.ownedByCurrentAccount,
          subAccountId: fullSubId,
          reason: res.reason,
        });
      });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    onboardingStep,
    subWalletHandleDraft,
    connectedExternalWalletId,
    playerUid,
  ]);

  useEffect(() => {
    if (onboardingStep !== 'guest_character_select') return;
    const focusInput = () => {
      const el = guestNameInputRef.current;
      if (el && document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
    };
    focusInput();
    const rafId = window.requestAnimationFrame(focusInput);
    const t1 = window.setTimeout(focusInput, 60);
    const t2 = window.setTimeout(focusInput, 180);

    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const el = guestNameInputRef.current;
      if (!el) return;
      if (document.activeElement === el) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        el.focus({ preventScroll: true });
        setIsCustomGuestNameEdited(true);
        setWalletConnectError(null);
        setPlayerDisplayName((prev) => prev.slice(0, -1));
        return;
      }
      if (e.key.length === 1 && /^[a-zA-Z0-9_-]$/.test(e.key)) {
        e.preventDefault();
        el.focus({ preventScroll: true });
        setIsCustomGuestNameEdited(true);
        setWalletConnectError(null);
        setPlayerDisplayName((prev) => sanitizeUsernameDraft(prev + e.key));
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('keydown', onGlobalKeyDown);
    };
  }, [onboardingStep]);

  useEffect(() => {
    if (onboardingStep !== 'guest_character_select') return;
    const candidate = playerDisplayName.trim();
    const formatCheck = validateUsernameFormat(candidate);
    if (!formatCheck.valid) {
      setGuestUsernameAvailability({
        checking: false,
        validFormat: false,
        available: false,
        reason: formatCheck.reason,
      });
      return;
    }

    let cancelled = false;
    setGuestUsernameAvailability({
      checking: true,
      validFormat: true,
      available: false,
      reason: undefined,
    });

    const activeAccount =
      connectedExternalWalletId || hudRef.current.nearWalletId || playerUid || '';
    const timer = window.setTimeout(() => {
      void checkUsernameAvailabilityInSupabase(candidate, activeAccount).then((res) => {
        if (cancelled) return;
        setGuestUsernameAvailability({
          checking: false,
          validFormat: res.validFormat,
          available: res.available,
          reason: res.reason,
        });
      });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    onboardingStep,
    playerDisplayName,
    connectedExternalWalletId,
    playerUid,
  ]);

  const [dailyEarnCapLedger, setDailyEarnCapLedger] = useState<DailyEarnCapLedger>(() =>
    loadDailyEarnCapLedger(),
  );

  const grantPlayerCerbucks = useCallback(
    (requestedCerbucks: number) => {
      const moodLabel = solanaMarketMoodRef.current.label;
      const isMarketBoom = moodLabel === 'Moving Up' || moodLabel === 'Busy Day';
      const boostedCerbucks =
        isMarketBoom && requestedCerbucks > 0
          ? Math.max(requestedCerbucks + 1, Math.round(requestedCerbucks * 1.1))
          : requestedCerbucks;
      const capEval = recordDailyCerbuckEarned(boostedCerbucks);
      setDailyEarnCapLedger(capEval.nextLedger);
      if (capEval.grantedCerbucks > 0) {
        dispatchBuddyAction(`adjustPlayerCerbuck:${capEval.grantedCerbucks}`);
      }
      return capEval;
    },
    [dispatchBuddyAction],
  );

  const grantPlayerXp = useCallback((xpDelta: number, label: string) => {
    const capEval = recordDailyXpEarned(xpDelta);
    setDailyEarnCapLedger(capEval.nextLedger);
    setPlayerTotalXp((prevXp) => {
      const res = applyPlayerXpGain(prevXp, capEval.grantedXp);
      try {
        window.localStorage.setItem('bb_player_total_xp_v1', String(res.progress.totalXp));
      } catch {
        // ignore
      }
      if (xpBannerTimerRef.current !== null) {
        window.clearTimeout(xpBannerTimerRef.current);
      }
      const effectiveLabel = capEval.cappedOut
        ? `${label} · DAILY XP CAP (${MAX_DAILY_XP_EARN_CAP}/${MAX_DAILY_XP_EARN_CAP})`
        : capEval.wasPartiallyCapped
          ? `${label} (DAILY XP CAP REACHED)`
          : label;
      setXpCelebrationBanner({
        id: Date.now(),
        xpGained: res.xpAdded,
        leveledUpTo: res.leveledUp ? res.newLevel : null,
        label: effectiveLabel,
      });
      xpBannerTimerRef.current = window.setTimeout(() => {
        setXpCelebrationBanner(null);
      }, 3200);
      return res.progress.totalXp;
    });
  }, []);

  const awardSwapSuccessBonus = useCallback(
    (label: string) => {
      const now = Date.now();
      if (now - lastSwapRewardAtRef.current < 5 * 60_000) return;
      lastSwapRewardAtRef.current = now;
      grantPlayerCerbucks(30);
      grantPlayerXp(25, `${label} · +30 CB`);
    },
    [grantPlayerCerbucks, grantPlayerXp],
  );

  // ============================================================================
  // CITIZEN JOBS ENGINE (City Eco Cleanup & Cerria Express Delivery)
  // ============================================================================
  const [activeCitizenJob, setActiveCitizenJob] = useState<ActiveCitizenJobState>({
    kind: 'none',
  });
  const activeCitizenJobRef = useRef<ActiveCitizenJobState>(activeCitizenJob);
  activeCitizenJobRef.current = activeCitizenJob;

  const [npcJobIncomingCallState, setNpcJobIncomingCallState] = useState<
    'idle' | 'ringing' | 'answered'
  >('idle');
  const [npcJobIncomingCallProposal, setNpcJobIncomingCallProposal] =
    useState<CitizenJobIncomingCallProposal | null>(null);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent<ActiveCitizenJobState>(CITIZEN_JOB_STATE_SYNC_EVENT, {
        detail: activeCitizenJob,
      }),
    );
  }, [activeCitizenJob, hud.worldMode]);

  const grantPlayerXpSilently = useCallback((xpDelta: number) => {
    const capEval = recordDailyXpEarned(xpDelta);
    setDailyEarnCapLedger(capEval.nextLedger);
    setPlayerTotalXp((prevXp) => {
      const res = applyPlayerXpGain(prevXp, capEval.grantedXp);
      try {
        window.localStorage.setItem('bb_player_total_xp_v1', String(res.progress.totalXp));
      } catch {
        // ignore
      }
      return res.progress.totalXp;
    });
  }, []);

  // Automatically save an NPC's contact on first face-to-face meeting (citizen or merchant)
  useEffect(() => {
    let metNpcId: NpcId | null = null;
    if (isCitizenDialogueOpen && activeCitizenId) {
      metNpcId = resolveNpcId(activeCitizenId);
    } else if (activeSpecialModal === 'npc_merchant') {
      metNpcId =
        merchantLocation === 'beach_house'
          ? 'kai'
          : merchantLocation === 'central_plaza'
            ? 'nadia'
            : 'hana';
    }
    if (metNpcId && !hasMetNpcForWork(npcClosenessStoreRef.current, metNpcId)) {
      handleNpcConversationTurn(metNpcId, 2, 'neutral');
    }
  }, [
    activeCitizenId,
    activeSpecialModal,
    handleNpcConversationTurn,
    isCitizenDialogueOpen,
    merchantLocation,
  ]);

  const handleStartCitizenJob = useCallback((kind: CitizenJobKind) => {
    if (
      kind === 'eco_cleanup' &&
      !hasMetNpcForWork(npcClosenessStoreRef.current, 'raka')
    ) {
      soundEngine.playPickup();
      const publicEcoJob = startEcoCleanupJob(Date.now());
      activeCitizenJobRef.current = publicEcoJob;
      setActiveCitizenJob(publicEcoJob);
      return;
    }
    const proposal = buildProgressiveCitizenJobIncomingCallProposal(
      npcClosenessStoreRef.current,
      kind,
      Date.now(),
    );
    setNpcJobIncomingCallProposal(proposal);
    setNpcJobIncomingCallState('ringing');
  }, []);

  // Organic incoming NPC job call scheduler: ONLY met NPCs can call you,
  // and expanding your social circle makes lucrative job calls arrive more frequently.
  const lastOrganicJobCallAtRef = useRef<number>(Date.now());
  const recentOrganicNpcCallIdsRef = useRef<NpcId[]>([]);
  useEffect(() => {
    if (playMode === 'editor') return;
    const timer = window.setInterval(() => {
      if (hudRef.current.worldMode !== 'safezone') return;
      if (activeCitizenJobRef.current.kind !== 'none') return;
      if (npcJobIncomingCallState !== 'idle') return;
      if (activeJobMinigame !== null) return;
      if (hanaTourPhase !== 'none' || isGuestTourMode) return;
      if (activeTeleportKioskModal !== 'none') return;
      if (isSmartphoneOsOpen || isCitizenDialogueOpen || activeSpecialModal !== 'none') return;

      const summary = buildSocialJobNetworkSummary(npcClosenessStoreRef.current);
      if (summary.unlockedJobCount <= 0) return;

      const now = Date.now();
      if (now - lastOrganicJobCallAtRef.current < summary.organicCallCooldownMs) return;

      const picked = pickOrganicNpcJobOfferCall(
        npcClosenessStoreRef.current,
        now,
        recentOrganicNpcCallIdsRef.current,
      );
      if (!picked) return;

      lastOrganicJobCallAtRef.current = now;
      recentOrganicNpcCallIdsRef.current = [
        ...recentOrganicNpcCallIdsRef.current.slice(-3),
        picked.callerNpcId,
      ];
      setNpcJobIncomingCallProposal(picked.proposal);
      setNpcJobIncomingCallState('ringing');
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [
    activeJobMinigame,
    activeSpecialModal,
    activeTeleportKioskModal,
    hanaTourPhase,
    isCitizenDialogueOpen,
    isGuestTourMode,
    isSmartphoneOsOpen,
    npcJobIncomingCallState,
    playMode,
  ]);

  const handleStartEcoCleanupJob = useCallback(() => {
    handleStartCitizenJob('eco_cleanup');
  }, [handleStartCitizenJob]);

  const handleStartExpressDeliveryJob = useCallback(() => {
    handleStartCitizenJob('express_delivery');
  }, [handleStartCitizenJob]);

  const handleAnswerNpcJobIncomingCall = useCallback(() => {
    setNpcJobIncomingCallState('answered');
  }, []);

  const handleAcceptNpcJobOfferInBubble = useCallback(() => {
    if (npcJobIncomingCallProposal?.pendingJobState) {
      activeCitizenJobRef.current = npcJobIncomingCallProposal.pendingJobState;
      setActiveCitizenJob(npcJobIncomingCallProposal.pendingJobState);
    }
  }, [npcJobIncomingCallProposal]);

  const handleDeclineNpcJobIncomingCall = useCallback(() => {
    soundEngine.stopPhoneRing();
    setNpcJobIncomingCallState('idle');
    setNpcJobIncomingCallProposal(null);
  }, []);

  const handleEndNpcJobIncomingCall = useCallback(() => {
    soundEngine.stopPhoneRing();
    setNpcJobIncomingCallState('idle');
    setNpcJobIncomingCallProposal(null);
  }, []);

  const handleCancelCitizenJob = useCallback(() => {
    soundEngine.stopPhoneRing();
    setNpcJobIncomingCallState('idle');
    setNpcJobIncomingCallProposal(null);
    const cleared: ActiveCitizenJobState = { kind: 'none' };
    activeCitizenJobRef.current = cleared;
    setActiveCitizenJob(cleared);
  }, []);

  const applyActiveExpressDeliveryConversationIfMatching = useCallback(
    (targetCitizenId: CitizenId) => {
      const currentJob = activeCitizenJobRef.current;
      if (currentJob.kind !== 'express_delivery') return;

      if (doesCitizenMatchActiveDeliverySender(currentJob, targetCitizenId)) {
        const pickupRes = pickupExpressDeliveryOrderFromSender(currentJob, Date.now());
        if (!pickupRes.pickedUp || !pickupRes.senderCitizenId) return;
        soundEngine.playPickup();
        activeCitizenJobRef.current = pickupRes.nextState;
        setActiveCitizenJob(pickupRes.nextState);
        appendNpcChatTurns(dailyMissionsAccountRef.current, pickupRes.senderCitizenId, [
          {
            role: 'player',
            text: `Hi ${pickupRes.senderName}, I'm here to pick up ${pickupRes.recipientName}'s ${pickupRes.itemLabel}!`,
          },
          {
            role: 'npc',
            text: pickupRes.senderPickupReply,
          },
        ]);
        return;
      }

      if (doesCitizenMatchActiveDelivery(currentJob, targetCitizenId)) {
        const evalRes = evaluateExpressDeliveryCompletion(currentJob, Date.now());
        if (!evalRes.canComplete || !evalRes.recipientCitizenId) return;
        soundEngine.playPickup();
        const cleared: ActiveCitizenJobState = { kind: 'none' };
        activeCitizenJobRef.current = cleared;
        setActiveCitizenJob(cleared);
        const scaledDelivery = applySocialJobPayoutScaling(
          npcClosenessStoreRef.current,
          'express_delivery',
          evalRes.totalCerbuck,
        );
        grantPlayerCerbucks(scaledDelivery.totalCerbucks);
        grantPlayerXpSilently(evalRes.xpReward);
        if (evalRes.recipientNpcId) {
          handleNpcConversationTurn(evalRes.recipientNpcId, evalRes.closenessBonus, 'happy');
        }
        appendNpcChatTurns(dailyMissionsAccountRef.current, evalRes.recipientCitizenId, [
          {
            role: 'player',
            text: `Hi ${evalRes.recipientName}, here's your ${evalRes.itemLabel} from ${evalRes.originLabel}!`,
          },
          {
            role: 'npc',
            text: evalRes.thankYouReply,
          },
        ]);
      }
    },
    [grantPlayerCerbucks, grantPlayerXpSilently, handleNpcConversationTurn, showLocalSystemToast],
  );
  onNpcModalOpeningExpressDeliveryCheckRef.current =
    applyActiveExpressDeliveryConversationIfMatching;

  const handlePickupExpressDelivery = useCallback(() => {
    const currentJob = activeCitizenJobRef.current;
    if (currentJob.kind !== 'express_delivery' || currentJob.stage !== 'pickup_from_sender') return;
    openCitizenDialogueForId(currentJob.senderCitizenId, 'sesi_chat');
  }, [openCitizenDialogueForId]);

  const handleCompleteExpressDelivery = useCallback(
    (fromChatModal = false) => {
      const currentJob = activeCitizenJobRef.current;
      if (currentJob.kind !== 'express_delivery') return;
      if (!fromChatModal) {
        openCitizenDialogueForId(currentJob.recipientCitizenId, 'sesi_chat');
        return;
      }
      const evalRes = evaluateExpressDeliveryCompletion(currentJob, Date.now());
      if (!evalRes.canComplete) return;

      soundEngine.playPickup();
      const cleared: ActiveCitizenJobState = { kind: 'none' };
      activeCitizenJobRef.current = cleared;
      setActiveCitizenJob(cleared);

      const scaledDelivery = applySocialJobPayoutScaling(
        npcClosenessStoreRef.current,
        'express_delivery',
        evalRes.totalCerbuck,
      );
      grantPlayerCerbucks(scaledDelivery.totalCerbucks);
      grantPlayerXpSilently(evalRes.xpReward);

      if (evalRes.recipientNpcId) {
        handleNpcConversationTurn(evalRes.recipientNpcId, evalRes.closenessBonus, 'happy');
      }
    },
    [grantPlayerCerbucks, grantPlayerXpSilently, handleNpcConversationTurn, openCitizenDialogueForId],
  );

  const handleJobMinigamePass = useCallback(
    (session: ActiveJobMinigameSession, outcome: JobMinigameOutcome) => {
      setActiveJobMinigame(null);
      if (session.sessionId.startsWith('qa_preview_')) {
        soundEngine.playPickup();
        showLocalSystemToast(
          `QA Minigame Passed: ${session.title} (${outcome.isPerfect ? 'PERFECT' : `${outcome.mistakes} mistakes`})`,
          'success',
        );
        return;
      }
      const current = activeCitizenJobRef.current;

      if (session.kind === 'eco_waste_sorting') {
        const evalRes = evaluateEcoCleanupCompletion(current);
        if (!evalRes.canComplete) return;
        soundEngine.playPickup();
        const cleared: ActiveCitizenJobState = { kind: 'none' };
        activeCitizenJobRef.current = cleared;
        setActiveCitizenJob(cleared);
        const rawEco = evalRes.cerbuckReward + outcome.skillBonusCerbuck;
        const scaledEco = applySocialJobPayoutScaling(
          npcClosenessStoreRef.current,
          'eco_cleanup',
          rawEco,
        );
        grantPlayerCerbucks(scaledEco.totalCerbucks);
        grantPlayerXpSilently(evalRes.xpReward);
        setRakaEcoCleanedBefore(true);
        try {
          window.localStorage.setItem('bb_eco_cleaned_v1', '1');
        } catch {
          // ignore storage errors
        }
        if (hasMetNpcForWork(npcClosenessStoreRef.current, 'raka')) {
          handleNpcConversationTurn('raka', 6, 'happy');
          const completionCall = buildBimaEcoCleanupCompletionCallProposal(scaledEco.totalCerbucks);
          setNpcJobIncomingCallProposal(completionCall);
          setNpcJobIncomingCallState('ringing');
        }
      } else if (
        (session.kind === 'botanist_watering' || session.kind === 'botanist_lamp_fuse') &&
        session.spotId
      ) {
        const res = completeParkBotanistSpot(current, session.spotId);
        if (!res.justCompleted) return;
        soundEngine.playPickup();
        if (res.allCompleted) {
          const cleared: ActiveCitizenJobState = { kind: 'none' };
          activeCitizenJobRef.current = cleared;
          setActiveCitizenJob(cleared);
          const rawBotanist = res.cerbuckReward + outcome.skillBonusCerbuck;
          const scaledBotanist = applySocialJobPayoutScaling(
            npcClosenessStoreRef.current,
            'park_botanist',
            rawBotanist,
          );
          grantPlayerCerbucks(scaledBotanist.totalCerbucks);
          grantPlayerXpSilently(res.xpReward);
          handleNpcConversationTurn('kenji', res.closenessBonus, 'happy');
          const bonusParts: string[] = [];
          if (outcome.skillBonusCerbuck > 0) {
            bonusParts.push(`+${outcome.skillBonusCerbuck} CB Precision Care`);
          }
          if (scaledBotanist.tierBonusCerbucks > 0) {
            bonusParts.push(`+${scaledBotanist.tierBonusCerbucks} CB ${scaledBotanist.contractBadgeLabel}`);
          }
          const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
          setNpcJobIncomingCallProposal(
            buildCitizenJobCompletionCallProposal(
              'park_botanist',
              scaledBotanist.totalCerbucks,
              bonusNote,
            ),
          );
          setNpcJobIncomingCallState('ringing');
        } else {
          if (outcome.skillBonusCerbuck > 0) {
            grantPlayerCerbucks(outcome.skillBonusCerbuck);
          }
          activeCitizenJobRef.current = res.nextState;
          setActiveCitizenJob(res.nextState);
        }
      } else if (session.kind === 'scooter_tuneup') {
        const evalRes = evaluateScooterRedistributionCompletion(current, Date.now());
        if (!evalRes.canComplete) return;
        soundEngine.playPickup();
        const cleared: ActiveCitizenJobState = { kind: 'none' };
        activeCitizenJobRef.current = cleared;
        setActiveCitizenJob(cleared);
        const rawScooter = evalRes.totalCerbuck + outcome.skillBonusCerbuck;
        const scaledScooter = applySocialJobPayoutScaling(
          npcClosenessStoreRef.current,
          'scooter_redistribution',
          rawScooter,
        );
        grantPlayerCerbucks(scaledScooter.totalCerbucks);
        grantPlayerXpSilently(evalRes.xpReward);
        handleNpcConversationTurn('bima', evalRes.closenessBonus, 'happy');
        const bonusParts: string[] = [];
        if (evalRes.swiftBonusCerbuck > 0) {
          bonusParts.push(`+${evalRes.swiftBonusCerbuck} CB Swift Return`);
        }
        if (outcome.skillBonusCerbuck > 0) {
          bonusParts.push(`+${outcome.skillBonusCerbuck} CB Mechanic Bonus`);
        }
        if (scaledScooter.tierBonusCerbucks > 0) {
          bonusParts.push(`+${scaledScooter.tierBonusCerbucks} CB ${scaledScooter.contractBadgeLabel}`);
        }
        const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
        setNpcJobIncomingCallProposal(
          buildCitizenJobCompletionCallProposal(
            'scooter_redistribution',
            scaledScooter.totalCerbucks,
            bonusNote,
          ),
        );
        setNpcJobIncomingCallState('ringing');
      } else if (session.kind === 'boutique_style_match') {
        const evalRes = evaluateBoutiqueInventoryCompletion(current, Date.now());
        if (!evalRes.canComplete) return;
        soundEngine.playPickup();
        const cleared: ActiveCitizenJobState = { kind: 'none' };
        activeCitizenJobRef.current = cleared;
        setActiveCitizenJob(cleared);
        const rawBoutique = evalRes.totalCerbuck + outcome.skillBonusCerbuck;
        const scaledBoutique = applySocialJobPayoutScaling(
          npcClosenessStoreRef.current,
          'boutique_inventory_runner',
          rawBoutique,
        );
        grantPlayerCerbucks(scaledBoutique.totalCerbucks);
        grantPlayerXpSilently(evalRes.xpReward);
        handleNpcConversationTurn('nadia', evalRes.closenessBonus, 'happy');
        const bonusParts: string[] = [];
        if (evalRes.auditBonusCerbuck > 0) {
          bonusParts.push(`+${evalRes.auditBonusCerbuck} CB Merchandising`);
        }
        if (outcome.skillBonusCerbuck > 0) {
          bonusParts.push(`+${outcome.skillBonusCerbuck} CB Stylist Bonus`);
        }
        if (scaledBoutique.tierBonusCerbucks > 0) {
          bonusParts.push(`+${scaledBoutique.tierBonusCerbucks} CB ${scaledBoutique.contractBadgeLabel}`);
        }
        const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
        setNpcJobIncomingCallProposal(
          buildCitizenJobCompletionCallProposal(
            'boutique_inventory_runner',
            scaledBoutique.totalCerbucks,
            bonusNote,
          ),
        );
        setNpcJobIncomingCallState('ringing');
      } else if (session.kind === 'residence_calibration' && session.spotId) {
        const res = completeResidenceInspectorSpot(current, session.spotId);
        if (!res.justCompleted) return;
        soundEngine.playPickup();
        if (res.allCompleted) {
          const completedJob = current.kind === 'residence_inspector' ? current : undefined;
          const cleared: ActiveCitizenJobState = { kind: 'none' };
          activeCitizenJobRef.current = cleared;
          setActiveCitizenJob(cleared);
          const rawRes = res.cerbuckReward + outcome.skillBonusCerbuck;
          const scaledRes = applySocialJobPayoutScaling(
            npcClosenessStoreRef.current,
            'residence_inspector',
            rawRes,
          );
          grantPlayerCerbucks(scaledRes.totalCerbucks);
          grantPlayerXpSilently(res.xpReward);
          handleNpcConversationTurn(
            completedJob ? completedJob.employerNpcId : 'hana',
            res.closenessBonus,
            'happy',
          );
          const bonusParts: string[] = [];
          if (outcome.skillBonusCerbuck > 0) {
            bonusParts.push(`+${outcome.skillBonusCerbuck} CB Calibration Bonus`);
          }
          if (scaledRes.tierBonusCerbucks > 0) {
            bonusParts.push(`+${scaledRes.tierBonusCerbucks} CB ${scaledRes.contractBadgeLabel}`);
          }
          const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
          setNpcJobIncomingCallProposal(
            buildCitizenJobCompletionCallProposal(
              'residence_inspector',
              scaledRes.totalCerbucks,
              bonusNote,
              completedJob,
            ),
          );
          setNpcJobIncomingCallState('ringing');
        } else {
          if (outcome.skillBonusCerbuck > 0) {
            grantPlayerCerbucks(outcome.skillBonusCerbuck);
          }
          activeCitizenJobRef.current = res.nextState;
          setActiveCitizenJob(res.nextState);
        }
      }
    },
    [grantPlayerCerbucks, grantPlayerXpSilently, handleNpcConversationTurn],
  );

  const handleJobMinigameFail = useCallback(
    (_session: ActiveJobMinigameSession, _outcome: JobMinigameOutcome) => {
      // Failed after 3 attempts: close cleanly without marking task done or awarding payout
      setActiveJobMinigame(null);
    },
    [],
  );

  useEffect(() => {
    const onCitizenJobAction = (ev: Event) => {
      const detail = (ev as CustomEvent<CitizenJobActionDetail>).detail;
      if (!detail?.type) return;
      if (detail.type === 'pickup_trash_spot') {
        const current = activeCitizenJobRef.current;
        const collectRes = collectEcoCleanupTrashSpot(current, detail.spotId);
        if (collectRes.justCollected) {
          soundEngine.playPickup();
          activeCitizenJobRef.current = collectRes.nextState;
          setActiveCitizenJob(collectRes.nextState);
        }
      } else if (detail.type === 'deposit_recycle_bin') {
        const current = activeCitizenJobRef.current;
        const evalRes = evaluateEcoCleanupCompletion(current);
        if (!evalRes.canComplete || current.kind !== 'eco_cleanup') return;
        soundEngine.playUiClick();
        const collectedSpots = current.spots.filter((s) =>
          current.collectedSpotIds.includes(s.id),
        );
        setActiveJobMinigame(buildEcoWasteSortingMinigameSession({ collectedSpots }));
      } else if (detail.type === 'collect_harbor_supply') {
        const current = activeCitizenJobRef.current;
        const collectRes = collectHarborSupplySpot(current, detail.spotId);
        if (collectRes.justCollected) {
          soundEngine.playPickup();
          activeCitizenJobRef.current = collectRes.nextState;
          setActiveCitizenJob(collectRes.nextState);
        }
      } else if (detail.type === 'deliver_harbor_supply') {
        const current = activeCitizenJobRef.current;
        const evalRes = evaluateHarborSeafoodCompletion(current);
        if (!evalRes.canComplete) return;
        soundEngine.playPickup();
        const cleared: ActiveCitizenJobState = { kind: 'none' };
        activeCitizenJobRef.current = cleared;
        setActiveCitizenJob(cleared);
        const scaledHarbor = applySocialJobPayoutScaling(
          npcClosenessStoreRef.current,
          'harbor_seafood_supply',
          evalRes.totalCerbuck,
        );
        grantPlayerCerbucks(scaledHarbor.totalCerbucks);
        grantPlayerXpSilently(evalRes.xpReward);
        handleNpcConversationTurn('kai', evalRes.closenessBonus, 'happy');
        const bonusParts: string[] = [];
        if (evalRes.freshCatchBonusCerbuck > 0) {
          bonusParts.push(`+${evalRes.freshCatchBonusCerbuck} CB Fresh Catch Bonus`);
        }
        if (scaledHarbor.tierBonusCerbucks > 0) {
          bonusParts.push(`+${scaledHarbor.tierBonusCerbucks} CB ${scaledHarbor.contractBadgeLabel}`);
        }
        const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
        setNpcJobIncomingCallProposal(
          buildCitizenJobCompletionCallProposal(
            'harbor_seafood_supply',
            scaledHarbor.totalCerbucks,
            bonusNote,
          ),
        );
        setNpcJobIncomingCallState('ringing');
      } else if (detail.type === 'open_photo_camera_for_landmark') {
        setIsSelfieCameraOpen(true);
      } else if (detail.type === 'tend_botanist_spot') {
        const current = activeCitizenJobRef.current;
        if (current.kind !== 'park_botanist') return;
        if (current.completedSpotIds.includes(detail.spotId)) return;
        const spot = current.spots.find((s) => s.id === detail.spotId);
        if (!spot) return;
        soundEngine.playUiClick();
        setActiveJobMinigame(
          buildParkBotanistMinigameSession({
            spotId: spot.id,
            spotLabel: spot.label,
            districtLabel: spot.districtLabel,
            taskKind: spot.taskKind,
          }),
        );
      } else if (detail.type === 'retrieve_stray_scooter') {
        const current = activeCitizenJobRef.current;
        const res = retrieveStrayScooterSpot(current, detail.spotId);
        if (res.justRetrieved) {
          soundEngine.playPickup();
          activeCitizenJobRef.current = res.nextState;
          setActiveCitizenJob(res.nextState);
        }
      } else if (detail.type === 'return_scooters_to_hub') {
        const current = activeCitizenJobRef.current;
        const evalRes = evaluateScooterRedistributionCompletion(current, Date.now());
        if (!evalRes.canComplete || current.kind !== 'scooter_redistribution') return;
        soundEngine.playUiClick();
        setActiveJobMinigame(
          buildScooterTuneupMinigameSession({
            scooterCount: current.retrievedSpotIds.length,
          }),
        );
      } else if (detail.type === 'complete_boutique_spot') {
        const current = activeCitizenJobRef.current;
        const res = completeBoutiqueInventorySpot(current, detail.spotId);
        if (res.justCompleted) {
          soundEngine.playPickup();
          activeCitizenJobRef.current = res.nextState;
          setActiveCitizenJob(res.nextState);
        }
      } else if (detail.type === 'report_boutique_inventory') {
        const current = activeCitizenJobRef.current;
        const evalRes = evaluateBoutiqueInventoryCompletion(current, Date.now());
        if (!evalRes.canComplete || current.kind !== 'boutique_inventory_runner') return;
        soundEngine.playUiClick();
        setActiveJobMinigame(buildBoutiqueStyleMatchMinigameSession());
      } else if (detail.type === 'inspect_residence_spot') {
        const current = activeCitizenJobRef.current;
        if (current.kind !== 'residence_inspector') return;
        if (current.inspectedSpotIds.includes(detail.spotId)) return;
        const spot = current.spots.find((s) => s.id === detail.spotId);
        if (!spot) return;
        soundEngine.playUiClick();
        setActiveJobMinigame(
          buildResidenceCalibrationMinigameSession({
            spotId: spot.id,
            spotLabel: spot.label,
            districtLabel: spot.districtLabel,
            taskKind: spot.taskKind,
            employerName: current.employerName,
          }),
        );
      } else if (detail.type === 'pickup_express_delivery') {
        handlePickupExpressDelivery();
      } else if (detail.type === 'complete_express_delivery') {
        handleCompleteExpressDelivery(false);
      } else if (detail.type === 'start_citizen_job') {
        handleStartCitizenJob(detail.kind);
      } else if (detail.type === 'start_eco_cleanup') {
        handleStartEcoCleanupJob();
      } else if (detail.type === 'start_express_delivery') {
        handleStartExpressDeliveryJob();
      } else if (detail.type === 'cancel_active_job') {
        setActiveJobMinigame(null);
        handleCancelCitizenJob();
      }
    };
    window.addEventListener(CITIZEN_JOB_ACTION_EVENT, onCitizenJobAction as EventListener);
    return () => {
      window.removeEventListener(CITIZEN_JOB_ACTION_EVENT, onCitizenJobAction as EventListener);
    };
  }, [
    grantPlayerCerbucks,
    grantPlayerXpSilently,
    handleCancelCitizenJob,
    handleCompleteExpressDelivery,
    handleNpcConversationTurn,
    handlePickupExpressDelivery,
    handleStartCitizenJob,
    handleStartEcoCleanupJob,
    handleStartExpressDeliveryJob,
  ]);

  const [citizenJobTimerTick, setCitizenJobTimerTick] = useState(0);
  useEffect(() => {
    const isTimedJob =
      activeCitizenJob.kind === 'express_delivery' ||
      activeCitizenJob.kind === 'scooter_redistribution' ||
      activeCitizenJob.kind === 'boutique_inventory_runner';
    if (!isTimedJob) return;
    const timer = window.setInterval(() => {
      setCitizenJobTimerTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCitizenJob.kind]);

  const activeCitizenJobHudSummary = useMemo(
    () => formatJobTrackerHudSummary(activeCitizenJob, Date.now()),
    // citizenJobTimerTick intentionally refreshes timed bonus countdowns
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCitizenJob, citizenJobTimerTick],
  );

  const activePhotoJobStatus: CitySelfiePhotoJobStatus | null = useMemo(() => {
    if (activeCitizenJob.kind !== 'city_photojournalist') return null;
    const px = hud.playerWorldX ?? 0;
    const pz = hud.playerWorldZ ?? 0;
    const nearest = findNearestUncapturedPhotoLandmark(activeCitizenJob, px, pz);
    if (!nearest) return null;
    return {
      landmarkLabel: nearest.landmark.label,
      districtLabel: nearest.landmark.districtLabel,
      distanceM: nearest.distanceM,
      inRange: nearest.inRange,
      capturedCount: activeCitizenJob.capturedLandmarkIds.length,
      totalCount: activeCitizenJob.landmarks.length,
      requestedTimeLabel: formatPhotoTimeWindowLabel(activeCitizenJob.requestedTimeWindow),
      isBonusLightingNow: doesLightingMatchPhotoWindow(
        lightingPreset,
        activeCitizenJob.requestedTimeWindow,
      ),
    };
  }, [activeCitizenJob, hud.playerWorldX, hud.playerWorldZ, lightingPreset]);

  const handlePhotoJobCaptured = useCallback(() => {
    const current = activeCitizenJobRef.current;
    if (current.kind !== 'city_photojournalist') return;
    const px = hudRef.current.playerWorldX ?? 0;
    const pz = hudRef.current.playerWorldZ ?? 0;
    const res = recordPhotojournalistSnap(current, px, pz, lightingPreset);
    if (!res.capturedLandmark) return { captured: false };
    soundEngine.playPickup();
    if (res.allCaptured) {
      const cleared: ActiveCitizenJobState = { kind: 'none' };
      activeCitizenJobRef.current = cleared;
      setActiveCitizenJob(cleared);
      setIsSelfieCameraOpen(false);
      const scaledPhoto = applySocialJobPayoutScaling(
        npcClosenessStoreRef.current,
        'city_photojournalist',
        res.totalCerbuck,
      );
      grantPlayerCerbucks(scaledPhoto.totalCerbucks);
      grantPlayerXpSilently(res.xpReward);
      handleNpcConversationTurn('mira', res.closenessBonus, 'happy');
      const bonusParts: string[] = [];
      if (res.timeBonusCerbuck > 0) {
        bonusParts.push(`+${res.timeBonusCerbuck} CB Golden Shot Bonus`);
      }
      if (scaledPhoto.tierBonusCerbucks > 0) {
        bonusParts.push(`+${scaledPhoto.tierBonusCerbucks} CB ${scaledPhoto.contractBadgeLabel}`);
      }
      const bonusNote = bonusParts.length > 0 ? `including ${bonusParts.join(' & ')}` : undefined;
      setNpcJobIncomingCallProposal(
        buildCitizenJobCompletionCallProposal(
          'city_photojournalist',
          scaledPhoto.totalCerbucks,
          bonusNote,
        ),
      );
      setNpcJobIncomingCallState('ringing');
      return {
        captured: true,
        completed: true,
        message: `All landmarks captured! Mira is calling with ${scaledPhoto.totalCerbucks} CB.`,
      };
    }
    activeCitizenJobRef.current = res.nextState;
    setActiveCitizenJob(res.nextState);
    const bonusText = res.earnedTimeBonus ? ' (+20 CB Golden Shot!)' : '';
    return {
      captured: true,
      completed: false,
      message: `Captured ${res.capturedLandmark.label}${bonusText}`,
    };
  }, [grantPlayerCerbucks, grantPlayerXpSilently, handleNpcConversationTurn, lightingPreset]);

  const saveDailyMissions = useCallback((nextState: DailyMissionsState) => {
    dailyMissionsStateRef.current = nextState;
    setDailyMissionsState(nextState);
    if (qaDailyMissionsDirtyRef.current) return;
    realDailyMissionsSnapshotRef.current = cloneDailyMissionsState(nextState);
    try {
      window.localStorage.setItem(
        getDailyMissionsStorageKey(dailyMissionsAccountRef.current),
        JSON.stringify(nextState),
      );
    } catch {
      // ignore storage unavailability
    }
  }, []);

  const completeDailyMission = useCallback(
    (missionId: DailyMissionId) => {
      const todayKey = getLocalDailyDateKey();
      const res = recordDailyMissionProgress(
        dailyMissionsStateRef.current,
        missionId,
        1,
        todayKey,
      );
      if (!res.changed) return;
      saveDailyMissions(res.nextState);
      if (res.newlyCompleted) {
        soundEngine.playPickup();
        showLocalSystemToast(`Daily Mission Ready: ${res.definition.title}!`, 'success');
      }
    },
    [showLocalSystemToast, saveDailyMissions],
  );

  const [apartmentCerbuckLedger, setApartmentCerbuckLedger] =
    useState<ApartmentCerbuckDailyLedger>(() => loadApartmentCerbuckDailyLedger());
  const [apartmentCerbuckToast, setApartmentCerbuckToast] = useState<string | null>(null);
  const apartmentCerbuckToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isInsidePrivateHouse) {
      setApartmentCerbuckLedger(loadApartmentCerbuckDailyLedger());
    }
  }, [isInsidePrivateHouse, isSampleHouseView, houseArchitectureStyle, ownedHouseStyle]);

  useEffect(() => {
    const handleApartmentCerbuckCollected = (evt: Event) => {
      const customEvt = evt as CustomEvent<ApartmentCerbuckCollectedEventDetail>;
      const detail = customEvt.detail;
      if (!detail || !detail.result) return;
      setApartmentCerbuckLedger(detail.result.nextLedger);
      if (!detail.result.newlyCollected) return;

      if (detail.result.justCompletedAllClear) {
        soundEngine.playPowerCore();
      } else {
        soundEngine.playPickup();
      }
      const coinCapEval = grantPlayerCerbucks(detail.result.cerbuckGranted);
      const earnedCoins = coinCapEval.grantedCerbucks;
      grantPlayerXp(
        detail.result.xpGranted,
        detail.result.justCompletedAllClear
          ? `Spotless Home Bonus 10/10! (+${earnedCoins} CerBucks)`
          : `Tidied ${detail.spot.zoneLabel} (${detail.result.collectedCount}/${detail.result.totalCount}) (+${earnedCoins} CerBucks)`,
      );
      completeDailyMission('visit_claimed_house');

      const toastMsg = coinCapEval.cappedOut
        ? `Daily CerBucks Cap Reached (${MAX_DAILY_CERBUCK_EARN_CAP}/${MAX_DAILY_CERBUCK_EARN_CAP}) · Tidied ${detail.spot.zoneLabel}`
        : detail.result.justCompletedAllClear
          ? `✨ Spotless Home Bonus! +${earnedCoins} CerBucks & +${detail.result.xpGranted} XP`
          : `${isSampleHouseView ? '✨ Helped tidy' : '✨ Tidied'} ${detail.spot.zoneLabel}! +${earnedCoins} CerBucks (${detail.result.collectedCount}/${detail.result.totalCount})`;
      setApartmentCerbuckToast(toastMsg);
      if (apartmentCerbuckToastTimerRef.current !== null) {
        window.clearTimeout(apartmentCerbuckToastTimerRef.current);
      }
      apartmentCerbuckToastTimerRef.current = window.setTimeout(() => {
        setApartmentCerbuckToast(null);
        apartmentCerbuckToastTimerRef.current = null;
      }, 3400);
    };
    window.addEventListener(
      APARTMENT_CERBUCK_COLLECTED_EVENT,
      handleApartmentCerbuckCollected as EventListener,
    );
    return () => {
      window.removeEventListener(
        APARTMENT_CERBUCK_COLLECTED_EVENT,
        handleApartmentCerbuckCollected as EventListener,
      );
    };
  }, [completeDailyMission, grantPlayerCerbucks, grantPlayerXp]);

  const handleClaimDailyMission = useCallback(
    (missionId: DailyMissionId) => {
      const todayKey = getLocalDailyDateKey();
      const res = claimDailyMissionReward(dailyMissionsStateRef.current, missionId, todayKey);
      if (!res.claimed) return;
      soundEngine.playPowerCore();
      saveDailyMissions(res.nextState);
      const coinCap = grantPlayerCerbucks(res.rewardCerbuck);
      grantPlayerXp(res.rewardXp, `${res.definition.title} (+${coinCap.grantedCerbucks} CerBucks)`);
      showLocalSystemToast(
        `Claimed ${res.definition.title}! +${coinCap.grantedCerbucks} CerBucks & +${res.rewardXp} XP`,
        'success',
      );
    },
    [showLocalSystemToast, grantPlayerCerbucks, grantPlayerXp, saveDailyMissions],
  );

  const handleQaStartCitizenJobInstant = useCallback(
    (jobId: KioskJobId, expressOrderId?: string) => {
      soundEngine.stopPhoneRing();
      setNpcJobIncomingCallState('idle');
      setNpcJobIncomingCallProposal(null);
      setActiveJobMinigame(null);

      if (jobId === 'cafe_glasshouse') {
        if (isInsidePrivateHouse) {
          dispatchBuddyAction('exitPrivateHouseInterior');
        }
        if (isInsideGrandCasino) {
          dispatchBuddyAction('exitGrandCasino');
        }
        dispatchBuddyAction('enterGlasshouseCafe');
        return;
      }

      const now = Date.now();
      let started: ActiveCitizenJobState;
      if (jobId === 'express_delivery') {
        const ord = EXPRESS_DELIVERY_ORDER_CATALOG.find((o) => o.orderId === expressOrderId);
        started = startExpressDeliveryJob(now, ord ? ord.recipientCitizenId : now);
      } else if (jobId === 'eco_cleanup') {
        started = startEcoCleanupJob(now);
      } else if (jobId === 'harbor_seafood_supply') {
        started = startHarborSeafoodSupplyJob(now);
      } else if (jobId === 'city_photojournalist') {
        started = startCityPhotojournalistJob(now);
      } else if (jobId === 'park_botanist') {
        started = startParkBotanistJob(now);
      } else if (jobId === 'scooter_redistribution') {
        started = startScooterRedistributionJob(now);
      } else if (jobId === 'boutique_inventory_runner') {
        started = startBoutiqueInventoryRunnerJob(now);
      } else {
        started = startResidenceInspectorJob(
          now,
          (expressOrderId as ResidenceInspectorDistrictZone | undefined) ?? now,
        );
      }
      soundEngine.playPickup();
      activeCitizenJobRef.current = started;
      setActiveCitizenJob(started);
    },
    [isInsideGrandCasino, isInsidePrivateHouse],
  );

  const handleQaTriggerCitizenJobCall = useCallback(
    (kind: CitizenJobKind, expressOrderId?: string) => {
      soundEngine.stopPhoneRing();
      setActiveJobMinigame(null);
      const ord =
        kind === 'express_delivery' && expressOrderId
          ? EXPRESS_DELIVERY_ORDER_CATALOG.find((o) => o.orderId === expressOrderId)
          : undefined;
      const seedOrRecipient =
        kind === 'express_delivery'
          ? ord?.recipientCitizenId
          : kind === 'residence_inspector' && expressOrderId
            ? (expressOrderId as ResidenceInspectorDistrictZone)
            : undefined;
      const proposal = buildProgressiveCitizenJobIncomingCallProposal(
        npcClosenessStoreRef.current,
        kind,
        Date.now(),
        seedOrRecipient ? { seedOrRecipient } : undefined,
      );
      setNpcJobIncomingCallProposal(proposal);
      setNpcJobIncomingCallState('ringing');
    },
    [],
  );

  const handleQaTeleportToJobObjective = useCallback((jobId?: KioskJobId) => {
    if (jobId) {
      if (jobId === 'cafe_glasshouse') {
        dispatchQaArenaCommand({
          type: 'teleport_to_coord',
          x: -90.55,
          z: 22.35,
          standOffsetM: 2.2,
        });
        return;
      }
      const entry = getCitizenJobCatalogEntry(jobId);
      const npcId = resolveNpcId(entry.employerCitizenId);
      if (npcId) {
        dispatchQaArenaCommand({ type: 'teleport_to_npc', npcId });
      }
      return;
    }

    const px = hudRef.current.playerWorldX ?? 0;
    const pz = hudRef.current.playerWorldZ ?? 0;
    const target = resolveQaNextJobObjectiveTarget(activeCitizenJobRef.current, px, pz);
    if (!target) return;
    if (target.kind === 'npc') {
      dispatchQaArenaCommand({ type: 'teleport_to_npc', npcId: target.npcId });
    } else {
      dispatchQaArenaCommand({
        type: 'teleport_to_coord',
        x: target.x,
        z: target.z,
        standOffsetM: 2.0,
      });
    }
  }, []);

  const handleQaAdvanceActiveJobStep = useCallback((): string => {
    const res = advanceQaCitizenJobOneStep(activeCitizenJobRef.current, Date.now());
    activeCitizenJobRef.current = res.nextState;
    setActiveCitizenJob(res.nextState);

    if (res.openMinigameKind === 'eco_waste_sorting') {
      window.dispatchEvent(
        new CustomEvent<CitizenJobActionDetail>(CITIZEN_JOB_ACTION_EVENT, {
          detail: { type: 'deposit_recycle_bin' },
        }),
      );
      return res.note;
    }
    if (res.openMinigameKind === 'scooter_tuneup') {
      window.dispatchEvent(
        new CustomEvent<CitizenJobActionDetail>(CITIZEN_JOB_ACTION_EVENT, {
          detail: { type: 'return_scooters_to_hub' },
        }),
      );
      return res.note;
    }
    if (res.openMinigameKind === 'boutique_style_match') {
      window.dispatchEvent(
        new CustomEvent<CitizenJobActionDetail>(CITIZEN_JOB_ACTION_EVENT, {
          detail: { type: 'report_boutique_inventory' },
        }),
      );
      return res.note;
    }

    if (res.completedJobKind === 'express_delivery') {
      handleCompleteExpressDelivery(true);
    } else if (res.completedJobKind === 'harbor_seafood_supply') {
      window.dispatchEvent(
        new CustomEvent<CitizenJobActionDetail>(CITIZEN_JOB_ACTION_EVENT, {
          detail: { type: 'deliver_harbor_supply' },
        }),
      );
    } else if (res.completedJobKind === 'city_photojournalist') {
      soundEngine.playPickup();
      const cleared: ActiveCitizenJobState = { kind: 'none' };
      activeCitizenJobRef.current = cleared;
      setActiveCitizenJob(cleared);
      const scaled = applySocialJobPayoutScaling(
        npcClosenessStoreRef.current,
        'city_photojournalist',
        120,
      );
      grantPlayerCerbucks(scaled.totalCerbucks);
      grantPlayerXpSilently(120);
      handleNpcConversationTurn('mira', 8, 'happy');
      setNpcJobIncomingCallProposal(
        buildCitizenJobCompletionCallProposal('city_photojournalist', scaled.totalCerbucks),
      );
      setNpcJobIncomingCallState('ringing');
    } else if (res.completedJobKind === 'park_botanist') {
      soundEngine.playPickup();
      const cleared: ActiveCitizenJobState = { kind: 'none' };
      activeCitizenJobRef.current = cleared;
      setActiveCitizenJob(cleared);
      const scaled = applySocialJobPayoutScaling(
        npcClosenessStoreRef.current,
        'park_botanist',
        125,
      );
      grantPlayerCerbucks(scaled.totalCerbucks);
      grantPlayerXpSilently(100);
      handleNpcConversationTurn('kenji', 7, 'happy');
      setNpcJobIncomingCallProposal(
        buildCitizenJobCompletionCallProposal('park_botanist', scaled.totalCerbucks),
      );
      setNpcJobIncomingCallState('ringing');
    } else if (res.completedJobKind === 'residence_inspector') {
      const prevInspector =
        activeCitizenJobRef.current.kind === 'residence_inspector'
          ? activeCitizenJobRef.current
          : undefined;
      soundEngine.playPickup();
      const cleared: ActiveCitizenJobState = { kind: 'none' };
      activeCitizenJobRef.current = cleared;
      setActiveCitizenJob(cleared);
      const scaled = applySocialJobPayoutScaling(
        npcClosenessStoreRef.current,
        'residence_inspector',
        135,
      );
      grantPlayerCerbucks(scaled.totalCerbucks);
      grantPlayerXpSilently(110);
      handleNpcConversationTurn(
        prevInspector ? prevInspector.employerNpcId : 'hana',
        8,
        'happy',
      );
      setNpcJobIncomingCallProposal(
        buildCitizenJobCompletionCallProposal(
          'residence_inspector',
          scaled.totalCerbucks,
          undefined,
          prevInspector,
        ),
      );
      setNpcJobIncomingCallState('ringing');
    } else {
      soundEngine.playPickup();
    }

    return res.note;
  }, [
    grantPlayerCerbucks,
    grantPlayerXpSilently,
    handleCompleteExpressDelivery,
    handleNpcConversationTurn,
  ]);

  const handleQaPreviewJobMinigame = useCallback((kind: JobMinigameKind) => {
    soundEngine.playUiClick();
    setActiveJobMinigame(buildQaPreviewMinigameSession(kind));
  }, []);

  const handleQaMutateDailyMission = useCallback((action: QaDailyMissionAction) => {
    setQaDirectorState((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
    qaDailyMissionsDirtyRef.current = true;
    const next = applyQaDailyMissionMutation(
      dailyMissionsStateRef.current,
      action,
      getLocalDailyDateKey(),
    );
    dailyMissionsStateRef.current = next;
    setDailyMissionsState(next);
  }, []);

  const handleClaimDailyAllClearBonus = useCallback(() => {
    const todayKey = getLocalDailyDateKey();
    const res = claimDailyAllClearBonus(dailyMissionsStateRef.current, todayKey);
    if (!res.claimed) return;
    soundEngine.playPowerCore();
    saveDailyMissions(res.nextState);
    const coinCap = grantPlayerCerbucks(res.rewardCerbuck);
    grantPlayerXp(res.rewardXp, `ALL-CLEAR DAILY BONUS (+${coinCap.grantedCerbucks} CerBucks)`);
    showLocalSystemToast(
      `Claimed Daily All-Clear Bonus! +${coinCap.grantedCerbucks} CerBucks & +${res.rewardXp} XP`,
      'success',
    );
  }, [showLocalSystemToast, grantPlayerCerbucks, grantPlayerXp, saveDailyMissions]);

  const handleClaimAllDailyMissions = useCallback(
    (scope: DailyMissionCategory) => {
      const todayKey = getLocalDailyDateKey();
      const res = claimAllReadyMissions(dailyMissionsStateRef.current, scope, todayKey);
      if (res.claimedCount <= 0) return;
      soundEngine.playPowerCore();
      saveDailyMissions(res.nextState);
      const coinCap = grantPlayerCerbucks(res.totalRewardCerbuck);
      const label =
        scope === 'daily' ? 'Daily Missions' : 'City Milestones';
      grantPlayerXp(res.totalRewardXp, `${label} (+${coinCap.grantedCerbucks} CerBucks)`);
      showLocalSystemToast(
        `Claimed ${res.claimedCount} rewards! +${coinCap.grantedCerbucks} CerBucks & +${res.totalRewardXp} XP`,
        'success',
      );
    },
    [showLocalSystemToast, grantPlayerCerbucks, grantPlayerXp, saveDailyMissions],
  );

  const prevCafeOrdersServedRef = useRef<number>(cafeShiftState.totalOrdersServedEver);
  useEffect(() => {
    if (cafeShiftState.totalOrdersServedEver > prevCafeOrdersServedRef.current) {
      completeDailyMission('work_cafe');
      if (!tariCafeOnboardingRef.current.shiftCompleted) {
        persistTariCafeOnboarding({
          metInCafe: true,
          shiftCompleted: true,
          thankedAfterShift: false,
        });
        // Unlock progressive closeness with Tari permanently + award shift-buddy opening warmth.
        const boostRes = recordNpcConversation(npcClosenessStoreRef.current, 'tari', {
          closenessDelta: 12,
        });
        npcClosenessStoreRef.current = boostRes.store;
        setNpcClosenessStore(boostRes.store);
        realNpcClosenessSnapshotRef.current = cloneNpcClosenessStore(boostRes.store);
        saveNpcClosenessStore(dailyMissionsAccountRef.current, boostRes.store);
        const talkRes = recordCitizenDailyTalk(citizenFriendshipStoreRef.current, 'citizen_tari');
        citizenFriendshipStoreRef.current = talkRes.store;
        setCitizenFriendshipStore(talkRes.store);
        saveCitizenFriendshipStore(talkRes.store);
        dispatchNpcEmotionReaction('tari', 'happy');
        showLocalSystemToast(
          "Tari: Great job on your first shift! Now that we're shift buddies, come chat with me anytime!",
          'success',
        );
      }
    }
    prevCafeOrdersServedRef.current = cafeShiftState.totalOrdersServedEver;
  }, [
    cafeShiftState.totalOrdersServedEver,
    completeDailyMission,
    showLocalSystemToast,
    persistTariCafeOnboarding,
  ]);

  // claim_plot_house: snapshot whether the account already owned a plot when
  // the session started, then complete the mission when a NEW claim appears
  // in the HUD state (plot owners from earlier sessions do not re-complete).
  const plotMissionBaselineRef = useRef<{
    account: string;
    checked: boolean;
    hadPlot: boolean;
  }>({ account: '', checked: false, hadPlot: false });
  const plotMissionAccount = hud.nearWalletId || playerUid || '';
  useEffect(() => {
    const account = plotMissionAccount.trim().toLowerCase();
    if (!account) return;
    if (plotMissionBaselineRef.current.account === account) return;
    plotMissionBaselineRef.current = { account, checked: false, hadPlot: false };
    let cancelled = false;
    void fetchBasePlotsFromSupabase().then((plots) => {
      if (cancelled) return;
      const hadPlot = plots.some(
        (p) =>
          p.is_claimed &&
          (p.claimed_by_near_account || '').toLowerCase() === account,
      );
      plotMissionBaselineRef.current = { account, checked: true, hadPlot };
      // The claim may have landed while this snapshot was loading.
      if (!hadPlot && hudRef.current.nearClaimedPlotIndex != null) {
        plotMissionBaselineRef.current = { account, checked: true, hadPlot: true };
        completeDailyMission('claim_plot_house');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [plotMissionAccount, completeDailyMission]);

  useEffect(() => {
    const baseline = plotMissionBaselineRef.current;
    if (!baseline.checked || baseline.hadPlot) return;
    if (!hud.nearClaimedTeam || hud.nearClaimedPlotIndex == null) return;
    plotMissionBaselineRef.current = { ...baseline, hadPlot: true };
    completeDailyMission('claim_plot_house');
  }, [hud.nearClaimedTeam, hud.nearClaimedPlotIndex, completeDailyMission]);

  // buy_house completes as soon as deed ownership is verified on-chain
  // (covers both a fresh purchase and long-time deed holders).
  useEffect(() => {
    if (hasHouseOwnership) {
      completeDailyMission('buy_house');
    }
  }, [hasHouseOwnership, completeDailyMission]);

  // buy_scooter completes when the account owns the upgraded 2-seat Electric Scooter Bike
  // (every new player already starts with the free Push Scooter).
  useEffect(() => {
    if (ownedScooterIds.includes('nft_urban_electric_scooter_bike')) {
      completeDailyMission('buy_scooter');
    }
  }, [ownedScooterIds, completeDailyMission]);

  useEffect(() => {
    if (!isInsidePrivateHouse || isSampleHouseView) return;
    // WS20: Houses/apartments are now entered directly via My Things or Real Estate Catalog (no on-map plot required).
    completeDailyMission('claim_plot_house');
    completeDailyMission('visit_claimed_house');
  }, [isInsidePrivateHouse, isSampleHouseView, completeDailyMission]);

  useEffect(() => {
    if (hud.worldMode === 'warzone') {
      setIsDailyMissionsModalOpen(false);
      setIsGrandCasinoModalOpen(false);
      setIsInsideGrandCasino(false);
      setIsCasinoInteriorLoading(false);
    }
  }, [hud.worldMode]);

  const handleStartCafeWorkShift = useCallback(() => {
    // First time trying to work at Glasshouse Cafe: introduce Tari first so she explains
    // barista shifts, CerBucks earnings, ATM/Wallet exchange, and what to spend them on!
    if (
      !tariCafeOnboardingRef.current.metInCafe &&
      !tariCafeOnboardingRef.current.shiftCompleted
    ) {
      soundEngine.playUiClick();
      setActiveCafeModal('none');
      setIsCafeRotaMenuExpanded(false);
      persistTariCafeOnboarding((prev) => ({ ...prev, metInCafe: true }));
      openCitizenDialogueForId('citizen_tari', 'sesi_chat');
      return;
    }
    soundEngine.playUiConfirm();
    soundEngine.playPickup();
    setActiveCafeModal('none');
    setIsCafeRotaMenuExpanded(false);
    setCafeShiftState((prev) => {
      const res = joinCafeWorkShiftQueue(prev, playerDisplayName || 'YOU', Date.now());
      if (res.startedImmediately && res.nextState.activeOrder) {
        showLocalSystemToast(
          `Started barista shift (3 serves)! Order: ${res.nextState.activeOrder.item.name}`,
          'info',
        );
      } else if (!res.startedImmediately && res.queuePosition > 0) {
        showLocalSystemToast(`Joined work shift queue #${res.queuePosition}!`, 'info');
      }
      return res.nextState;
    });
  }, [
    showLocalSystemToast,
    openCitizenDialogueForId,
    persistTariCafeOnboarding,
    playerDisplayName,
  ]);

  const handleLeaveCafeWorkShiftQueue = useCallback(() => {
    soundEngine.playUiClick();
    setCafeShiftState((prev) => leaveCafeWorkShiftQueue(prev));
    showLocalSystemToast('Left the work shift queue.', 'info');
  }, [showLocalSystemToast]);

  const handleToggleSimulatedCafeWorker = useCallback(() => {
    soundEngine.playUiClick();
    setCafeShiftState((prev) => toggleSimulatedOtherCafeWorker(prev, Date.now()));
  }, []);

  const handleStopCafeWorkShift = useCallback(() => {
    soundEngine.playUiClick();
    setIsCafeRotaMenuExpanded(false);
    setCafeShiftState((prev) => {
      const currentQueue = (prev.shiftQueue ?? []).filter((entry) => !entry.isSelf);
      const nextQueueWorker = currentQueue.length > 0 ? currentQueue[0] : null;
      const remainingQueue = currentQueue.length > 0 ? currentQueue.slice(1) : [];
      return {
        ...prev,
        isWorking: false,
        activeOrder: null,
        otherActiveWorker: nextQueueWorker
          ? {
              id: nextQueueWorker.id,
              name: nextQueueWorker.name,
              ordersServed: 0,
              maxOrders: prev.maxOrdersInShift,
            }
          : prev.otherActiveWorker ?? null,
        shiftQueue: remainingQueue,
      };
    });
    showLocalSystemToast('Barista shift ended. Register again at the rota board!', 'info');
  }, [showLocalSystemToast]);

  // While another worker holds the shift, their serves tick on a timer; when
  // they finish, a queued player is promoted into the apron automatically.
  useEffect(() => {
    if (!isInsideGlasshouseCafe || cafeShiftState.isWorking || !cafeShiftState.otherActiveWorker) {
      return;
    }
    const timer = window.setInterval(() => {
      setCafeShiftState((prev) => {
        const stepped = stepOtherActiveCafeWorkerServe(prev, Date.now());
        if (stepped.promotedSelfToWorking && stepped.nextState.activeOrder) {
          soundEngine.playPickup();
          setActiveCafeModal('none');
          setIsCafeRotaMenuExpanded(false);
          showLocalSystemToast(
            `Work shift started! Order: ${stepped.nextState.activeOrder.item.name}`,
            'success',
          );
        }
        return stepped.nextState;
      });
    }, 3800);
    return () => window.clearInterval(timer);
  }, [
    isInsideGlasshouseCafe,
    cafeShiftState.isWorking,
    cafeShiftState.otherActiveWorker,
    showLocalSystemToast,
  ]);

  // A fresh order rings the bell, raises the slide banner + unread dot, and
  // restarts the 2-minute serve countdown.
  useEffect(() => {
    const activeOrderId = cafeShiftState.isWorking
      ? cafeShiftState.activeOrder?.orderId ?? null
      : null;
    if (!isInsideGlasshouseCafe || !activeOrderId) {
      setIsCafeOrderSlideBannerVisible(false);
      setHasUnreadCafeOrderNotif(false);
      setCafeShiftRemainingSec(120);
      setActiveCafeModal((prev) =>
        prev === 'order_notification' || prev === 'prep_pastry' || prev === 'prep_drink'
          ? 'none'
          : prev,
      );
      return;
    }
    setCafeShiftRemainingSec(120);
    setIsCafeOrderSlideBannerVisible(true);
    setHasUnreadCafeOrderNotif(true);
    soundEngine.playOrderBell();
    const hideTimer = window.setTimeout(() => {
      setIsCafeOrderSlideBannerVisible(false);
    }, 3600);
    return () => window.clearTimeout(hideTimer);
  }, [isInsideGlasshouseCafe, cafeShiftState.isWorking, cafeShiftState.activeOrder?.orderId]);

  // The 2-minute order countdown: expiry forfeits the shift.
  useEffect(() => {
    if (!isInsideGlasshouseCafe || !cafeShiftState.isWorking) {
      return;
    }
    const countdownTimer = window.setInterval(() => {
      setCafeShiftRemainingSec((prevSec) => {
        if (cafePrepStatusRef.current) {
          return prevSec;
        }
        if (prevSec <= 1) {
          soundEngine.playHit();
          setActiveCafeModal('none');
          handleStopCafeWorkShift();
          showLocalSystemToast('2-minute timer expired! Shift forfeited.', 'error');
          return 120;
        }
        return prevSec - 1;
      });
    }, 1000);
    return () => window.clearInterval(countdownTimer);
  }, [isInsideGlasshouseCafe, cafeShiftState.isWorking, handleStopCafeWorkShift, showLocalSystemToast]);

  const handleOpenCafeOrderNotificationModal = useCallback(() => {
    soundEngine.playUiClick();
    setIsCafeOrderSlideBannerVisible(false);
    setHasUnreadCafeOrderNotif(false);
    setIsCafeRotaMenuExpanded(false);
    setActiveCafeModal('order_notification');
  }, []);

  const handleServeActiveCafeOrder = useCallback(() => {
    setCafeShiftState((prev) => {
      const res = serveActiveCafeOrder(prev, Date.now());
      if (!res.served || !res.servedItem) return prev;
      soundEngine.playPowerCore();
      const shiftCerbuckReward = res.shiftCompleted ? 15 : 5;
      const coinCap = grantPlayerCerbucks(shiftCerbuckReward);
      grantPlayerXp(
        res.xpGained,
        res.shiftCompleted
          ? `SHIFT COMPLETE! (+${coinCap.grantedCerbucks} CerCoins)`
          : `${res.servedItem.name} SERVED (+${coinCap.grantedCerbucks} CerCoins)`,
      );
      dispatchBuddyAction(
        res.shiftCompleted
          ? `Shift complete! +${coinCap.grantedCerbucks} CerCoins & +${res.xpGained} XP!`
          : `Served ${res.servedItem.name}! +${coinCap.grantedCerbucks} CerCoins`,
      );
      return res.nextShiftState;
    });
  }, [dispatchBuddyAction, grantPlayerCerbucks, grantPlayerXp]);

  const handlePrepareCafeOrder = useCallback(
    (selectedItem: CafeMenuItemSpec): { ok: boolean; message: string } => {
      if (cafePrepStatusRef.current) {
        return { ok: false, message: 'Order is being prepared...' };
      }
      const currentOrder = cafeShiftState.activeOrder;
      if (!cafeShiftState.isWorking || !currentOrder) {
        soundEngine.playHit();
        return { ok: false, message: 'No active customer order' };
      }
      if (selectedItem.id !== currentOrder.item.id) {
        soundEngine.playHit();
        return { ok: false, message: `Customer ordered ${currentOrder.item.name}` };
      }
      soundEngine.playUiConfirm();
      setActiveCafeModal('none');
      setCafePrepStatus({
        stage: 'preparing',
        itemName: selectedItem.name,
        category: selectedItem.category,
      });
      window.dispatchEvent(
        new CustomEvent('start-cafe-work-anim', {
          detail: {
            category: selectedItem.category,
            itemName: selectedItem.name,
          },
        }),
      );
      return { ok: true, message: 'Preparing order...' };
    },
    [cafeShiftState.isWorking, cafeShiftState.activeOrder],
  );

  useEffect(() => {
    const onCafeAnimStage = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          stage?: 'preparing' | 'moving' | 'serving' | 'idle';
          itemName?: string;
          category?: 'drink' | 'pastry';
        }>
      ).detail;
      if (!detail || detail.stage === 'idle') {
        setCafePrepStatus(null);
        return;
      }
      if (detail.stage === 'preparing' || detail.stage === 'moving' || detail.stage === 'serving') {
        const nextStage = detail.stage;
        setCafePrepStatus((prev) => ({
          stage: nextStage,
          itemName: detail.itemName || prev?.itemName || 'Order',
          category: detail.category ?? prev?.category ?? 'drink',
        }));
      }
    };
    const onCompleteCafeWorkOrder = () => {
      setCafePrepStatus(null);
      handleServeActiveCafeOrder();
    };
    const onCancelCafeWork = () => {
      setCafePrepStatus(null);
      window.dispatchEvent(new CustomEvent('cancel-cafe-work-anim'));
    };
    window.addEventListener('cafe-work-anim-stage', onCafeAnimStage);
    window.addEventListener('complete-cafe-work-order', onCompleteCafeWorkOrder);
    window.addEventListener('stop-cafe-work-shift', onCancelCafeWork);
    window.addEventListener('exit-glasshouse-cafe', onCancelCafeWork);
    return () => {
      window.removeEventListener('cafe-work-anim-stage', onCafeAnimStage);
      window.removeEventListener('complete-cafe-work-order', onCompleteCafeWorkOrder);
      window.removeEventListener('stop-cafe-work-shift', onCancelCafeWork);
      window.removeEventListener('exit-glasshouse-cafe', onCancelCafeWork);
    };
  }, [handleServeActiveCafeOrder]);

  useEffect(() => {
    if (
      cafePrepStatus &&
      (activeCafeModal === 'prep_drink' || activeCafeModal === 'prep_pastry')
    ) {
      setActiveCafeModal('none');
    }
  }, [cafePrepStatus, activeCafeModal]);

  useEffect(() => {
    if (!isInsideGlasshouseCafe || !cafeShiftState.isWorking) {
      setCafePrepStatus(null);
      window.dispatchEvent(new CustomEvent('cancel-cafe-work-anim'));
    }
  }, [isInsideGlasshouseCafe, cafeShiftState.isWorking]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('cafe-consume-state', {
        detail: { itemId: cafeConsumerState.activeItem?.id ?? null },
      }),
    );
  }, [cafeConsumerState.activeItem]);

  useEffect(() => {
    if (!cafeConsumerState.activeItem) return;
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      setCafeConsumerTickMs(now);
      setCafeConsumerState((prev) => advanceCafeConsumerState(prev, now).nextState);
    }, 200);
    return () => window.clearInterval(intervalId);
  }, [cafeConsumerState.activeItem]);

  useEffect(() => {
    if (cafeShiftState.isWorking || hud.worldMode === 'warzone') {
      setCafeConsumerState((prev) => (prev.activeItem ? createInitialCafeConsumerState() : prev));
    }
  }, [cafeShiftState.isWorking, hud.worldMode]);

  const cafeConsumerSummary = getCafeConsumerRemainingSummary(
    cafeConsumerState,
    cafeConsumerTickMs,
  );

  const handlePurchaseCafeBatch = useCallback(
    (entries: ReadonlyArray<CafeBatchOrderEntry>): { ok: boolean; message: string } => {
      const now = Date.now();
      const res = purchaseCafeOrderBatch(
        entries,
        cercoinBalanceRef.current,
        cafeConsumerStateRef.current,
        now,
      );
      if (!res.purchased) {
        soundEngine.playHit();
        if (res.reason === 'still_consuming') {
          const activeName = res.nextConsumerState.activeItem?.name ?? 'your order';
          return {
            ok: false,
            message: `Finish ${activeName} in your hand before ordering again!`,
          };
        }
        if (res.reason === 'insufficient_cercoin') {
          return {
            ok: false,
            message: `Not enough CerCoins! Need ${res.totalPriceCercoin} CerCoins (convert CerBucks at the cafe ATM).`,
          };
        }
        return { ok: false, message: 'Select at least 1 item to order.' };
      }

      soundEngine.playUiConfirm();
      soundEngine.playPickup();
      setCafeConsumerTickMs(now);
      setCafeConsumerState(res.nextConsumerState);
      setCercoinBalance(res.nextCercoin);
      const cercoinBuyerAccount = hudRef.current.nearWalletId || '';
      if (cercoinBuyerAccount) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: cercoinBuyerAccount,
          cerbuckBalance: hudRef.current.gold,
          cercoinBalance: res.nextCercoin,
          respiteBalance,
        });
      }
      const orderTitle =
        res.items.length > 1
          ? `BATCH (${res.items.length} ITEMS)`
          : `ORDER ${res.items[0].name.toUpperCase()}`;
      grantPlayerXp(res.xpGained, orderTitle);
      const talkLabel =
        res.items.length > 1
          ? `Enjoying a ${res.items.length}-item order (${res.items[0].name}...) +${res.xpGained} XP!`
          : `Enjoying ${res.items[0].name} (+${res.xpGained} XP!)`;
      showLocalSystemToast(talkLabel, 'success');
      window.dispatchEvent(
        new CustomEvent('cafe-tari-serve-purchase', {
          detail: {
            itemId: res.items[0].id,
            itemName: res.items[0].name,
            category: res.items[0].category,
            totalItems: res.items.length,
          },
        }),
      );
      return {
        ok: true,
        message:
          res.items.length > 1
            ? `${res.items.length}-item order received! +${res.xpGained} XP`
            : `Ordered ${res.items[0].name}! +${res.xpGained} XP`,
      };
    },
    [showLocalSystemToast, grantPlayerXp, respiteBalance],
  );

  const handlePurchaseCafeItem = useCallback(
    (item: CafeMenuItemSpec): { ok: boolean; message: string } => {
      const checkLegacy = purchaseCafeMenuItem(item.id, cercoinBalanceRef.current);
      if (!checkLegacy.item) return { ok: false, message: 'Item not found' };
      return handlePurchaseCafeBatch([{ itemId: item.id, quantity: 1 }]);
    },
    [handlePurchaseCafeBatch],
  );

  const handleCafeExchangeCerbuckToCercoinPackets = useCallback(
    (packets: number): { ok: boolean; message: string } => {
      const res = executeCerbuckToCercoinExchangePackets(marketState, hudRef.current.gold, cercoinBalance, packets);
      if (!res.ok) {
        soundEngine.playHit();
        return { ok: false, message: res.message };
      }
      const cerbuckSpent = Math.max(0, hudRef.current.gold - res.updatedCerbuck);
      soundEngine.playPickup();
      dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
      setCercoinBalance(res.updatedCercoin);
      setMarketState(res.updatedState);
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      // The merchant treasury is shared: its row is debited for every
      // exchange, including guests, or the same CERCOIN could be farmed again
      // next session from a restored treasury.
      void syncNpcMerchantToSupabase({
        merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
        cercoin_treasury: res.updatedState.treasuryCercoin,
        is_bankrupt: res.updatedState.isShopBroke,
        last_headline: res.updatedState.lastMarketHeadline,
      });
      if (actorAccount) {
        void logMarketTransactionToSupabase({
          merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
          actor_near_account: actorAccount,
          action_type: 'exchange',
          currency: 'CERCOIN',
          amount: res.updatedCercoin - cercoinBalance,
          unit_price: cerbuckSpent,
          reasoning_summary: `Cafe ATM exchange: ${res.updatedState.lastMarketHeadline}`,
        });
        void syncPlayerBalancesToSupabase({
          nearAccountId: actorAccount,
          cerbuckBalance: res.updatedCerbuck,
          cercoinBalance: res.updatedCercoin,
          respiteBalance,
        });
      }
      return { ok: true, message: res.message };
    },
    [marketState, cercoinBalance, merchantLocation, playerUid, respiteBalance, dispatchBuddyAction],
  );

  const handleArcadeSlotDebitStake = useCallback(
    (betCerbuck: number): { ok: boolean; message: string } => {
      const safeBet = Math.max(0, Math.floor(betCerbuck));
      if (safeBet < 1) {
        return { ok: false, message: 'Minimum bet is 1 CerBuck.' };
      }
      const realCerbuck = Math.max(0, Math.floor(hudRef.current.gold));
      const qaBonus =
        qaDirectorAvailable && qaDirectorState.enabled
          ? Math.max(0, Math.floor(qaDirectorState.qaBonusCerbuck))
          : 0;
      const availableCerbuck = realCerbuck + qaBonus;
      if (availableCerbuck < safeBet) {
        return {
          ok: false,
          message: `Need ${safeBet} CerBucks (Balance: ${availableCerbuck} CB).`,
        };
      }
      const fromReal = Math.min(realCerbuck, safeBet);
      const fromQaBonus = safeBet - fromReal;
      if (fromReal > 0) {
        const nextCerbuck = Math.max(0, realCerbuck - fromReal);
        hudRef.current = { ...hudRef.current, gold: nextCerbuck };
        dispatchBuddyAction(`adjustPlayerCerbuck:${-fromReal}`);
        setHud((prev) => ({ ...prev, gold: nextCerbuck }));
        const account = hudRef.current.nearWalletId || '';
        if (account) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: account,
            cerbuckBalance: nextCerbuck,
            cercoinBalance,
            respiteBalance,
          });
        }
      }
      if (fromQaBonus > 0) {
        setQaDirectorState((prev) => ({
          ...prev,
          qaBonusCerbuck: Math.max(0, prev.qaBonusCerbuck - fromQaBonus),
        }));
      }
      return { ok: true, message: `Staked ${safeBet} CerBucks` };
    },
    [
      dispatchBuddyAction,
      cercoinBalance,
      respiteBalance,
      qaDirectorAvailable,
      qaDirectorState.enabled,
      qaDirectorState.qaBonusCerbuck,
    ],
  );

  const handleArcadeSlotSettleSpin = useCallback(
    (evaluation: ArcadeSlotEvaluation) => {
      if (evaluation.payoutCerbuck > 0) {
        const nextCerbuck = Math.max(0, Math.floor(hudRef.current.gold)) + evaluation.payoutCerbuck;
        hudRef.current = { ...hudRef.current, gold: nextCerbuck };
        dispatchBuddyAction(`adjustPlayerCerbuck:${evaluation.payoutCerbuck}`);
        setHud((prev) => ({ ...prev, gold: nextCerbuck }));
        const account = hudRef.current.nearWalletId || '';
        if (account) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: account,
            cerbuckBalance: nextCerbuck,
            cercoinBalance,
            respiteBalance,
          });
        }
        if (evaluation.outcomeKind === 'jackpot' || evaluation.outcomeKind === 'triple') {
          showLocalSystemToast(`${evaluation.headline}!`, 'success');
        }
      }
      if (evaluation.xpGained > 0) {
        grantPlayerXp(evaluation.xpGained, 'ARCADE SLOTS');
      }
    },
    [dispatchBuddyAction, showLocalSystemToast, grantPlayerXp, cercoinBalance, respiteBalance],
  );

  const handleOrderCasinoLoungeDrink = useCallback(
    (drinkName: string, costCerbuck: number, xpReward: number): { ok: boolean; message: string } => {
      const safeCost = Math.max(0, Math.floor(costCerbuck));
      const realCerbuck = Math.max(0, Math.floor(hudRef.current.gold));
      const qaBonus =
        qaDirectorAvailable && qaDirectorState.enabled
          ? Math.max(0, Math.floor(qaDirectorState.qaBonusCerbuck))
          : 0;
      const availableCerbuck = realCerbuck + qaBonus;
      if (availableCerbuck < safeCost) {
        soundEngine.playHit();
        return {
          ok: false,
          message: `Need ${safeCost} CerBucks to order ${drinkName}.`,
        };
      }
      const fromReal = Math.min(realCerbuck, safeCost);
      const fromQaBonus = safeCost - fromReal;
      soundEngine.playUiConfirm();
      soundEngine.playPickup();
      if (fromReal > 0) {
        const nextCerbuck = Math.max(0, realCerbuck - fromReal);
        hudRef.current = { ...hudRef.current, gold: nextCerbuck };
        dispatchBuddyAction(`adjustPlayerCerbuck:${-fromReal}`);
        setHud((prev) => ({ ...prev, gold: nextCerbuck }));
        const account = hudRef.current.nearWalletId || '';
        if (account) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: account,
            cerbuckBalance: nextCerbuck,
            cercoinBalance,
            respiteBalance,
          });
        }
      }
      if (fromQaBonus > 0) {
        setQaDirectorState((prev) => ({
          ...prev,
          qaBonusCerbuck: Math.max(0, prev.qaBonusCerbuck - fromQaBonus),
        }));
      }
      if (xpReward > 0) {
        grantPlayerXp(xpReward, `LOUNGE BAR: ${drinkName.toUpperCase()}`);
      }
      showLocalSystemToast(`Ordered ${drinkName} (+${xpReward} XP)!`, 'success');
      return { ok: true, message: `Served ${drinkName}! +${xpReward} XP` };
    },
    [
      dispatchBuddyAction,
      showLocalSystemToast,
      grantPlayerXp,
      cercoinBalance,
      respiteBalance,
      qaDirectorAvailable,
      qaDirectorState.enabled,
      qaDirectorState.qaBonusCerbuck,
    ],
  );

  const handleCasinoSettleTableGame = useCallback(
    (payoutCerbuck: number, xpGained: number, announceHeadline?: string) => {
      if (payoutCerbuck > 0) {
        const nextCerbuck = Math.max(0, Math.floor(hudRef.current.gold)) + payoutCerbuck;
        hudRef.current = { ...hudRef.current, gold: nextCerbuck };
        dispatchBuddyAction(`adjustPlayerCerbuck:${payoutCerbuck}`);
        setHud((prev) => ({ ...prev, gold: nextCerbuck }));
        const account = hudRef.current.nearWalletId || '';
        if (account) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: account,
            cerbuckBalance: nextCerbuck,
            cercoinBalance,
            respiteBalance: respiteBalanceRef.current,
          });
        }
        if (announceHeadline) {
          showLocalSystemToast(announceHeadline, 'success');
        }
      }
      if (xpGained > 0) {
        grantPlayerXp(xpGained, 'GRAND CASINO');
      }
    },
    [dispatchBuddyAction, showLocalSystemToast, grantPlayerXp, cercoinBalance],
  );

  useEffect(() => {
    const onAppCafeAction = (ev: Event) => {
      const act = (ev as CustomEvent<string>).detail;
      if (act === 'start_shift') handleStartCafeWorkShift();
      else if (act === 'stop_shift') handleStopCafeWorkShift();
      else if (act === 'serve_order') handleServeActiveCafeOrder();
    };
    window.addEventListener('app-cafe-action', onAppCafeAction);
    return () => window.removeEventListener('app-cafe-action', onAppCafeAction);
  }, [handleStartCafeWorkShift, handleStopCafeWorkShift, handleServeActiveCafeOrder]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.dataset.playerLevel = String(levelProgress.level);
      document.body.dataset.playerXp = String(levelProgress.totalXp);
      document.body.dataset.cafeInterior = String(isInsideGlasshouseCafe);
      document.body.dataset.casinoInterior = String(isInsideGrandCasino);
      document.body.dataset.hiddenForestHollow = String(isInsideHiddenForest);
      document.body.dataset.cafeShiftWorking = String(cafeShiftState.isWorking);
    }
  }, [
    levelProgress.level,
    levelProgress.totalXp,
    isInsideGlasshouseCafe,
    isInsideGrandCasino,
    isInsideHiddenForest,
    cafeShiftState.isWorking,
  ]);

  useEffect(() => {
    const effectiveMode =
      gameState === 'title' || onboardingStep === 'auth_choice'
        ? 'landing_tour'
        : onboardingStep === 'fly_to_plaza'
          ? 'fly_to_plaza'
          : onboardingStep === 'guest_character_select' ||
              onboardingStep === 'subwallet_naming' ||
              onboardingStep === 'provisioning_subwallet'
            ? 'character_select'
            : activeSpecialModal === 'none' && isInsideHiddenForest
              ? 'hidden_forest_hollow'
              : activeSpecialModal === 'none' && isInsideGrandCasino
                ? 'casino_interior'
                : activeSpecialModal === 'none' && isInsideGlasshouseCafe
                  ? 'cafe_interior'
                  : activeSpecialModal === 'none' && isInsidePrivateHouse
                    ? 'house_visit'
                    : activeSpecialModal;
    const effectiveTariCafeShiftCompleted =
      tariCafeOnboarding.shiftCompleted || cafeShiftState.totalOrdersServedEver >= 1;
    const syncDetail = {
      mode: effectiveMode,
      flyTargetMode: plazaFlyTargetMode,
      flySessionId: plazaFlySessionIdRef.current,
      location: merchantLocation,
      themeId: activeHouseThemeId,
      isSampleHouse: isSampleHouseView,
      isWorkingCafeShift: cafeShiftState.isWorking,
      tariCafeShiftCompleted: effectiveTariCafeShiftCompleted,
      activeCafeOrderLabel: cafeShiftState.activeOrder?.item.name ?? '',
      activeCafeOrderAccent: cafeShiftState.activeOrder?.item.accentHex ?? '#b8ff3c',
      activeCafeOrderCategory: cafeShiftState.activeOrder?.item.category ?? null,
      houseArchitectureStyle,
      ownedHouseStyle,
      placement: interiorPlacement,
      onboardingCompleted: onboardingStep === 'completed',
      isSoloTutorial: isSoloTutorialSession,
      characterGender,
      playerDisplayName: playerDisplayName.trim() || 'CITIZEN',
      characterSelectPreviewName:
        playerDisplayName.trim() || (characterGender === 'male' ? 'Cerria Citizen' : 'Cerria Citizen'),
      nearWalletId: hud.nearWalletConnected ? hud.nearWalletId : null,
      houseOwnerKey: isSampleHouseView
        ? 'sample'
        : (hud.nearWalletId || playerUid || 'private').toLowerCase(),
    };
    (
      window as unknown as {
        __bb_multiplayer_app_sync?: typeof syncDetail;
      }
    ).__bb_multiplayer_app_sync = syncDetail;
    window.dispatchEvent(
      new CustomEvent('sync-npc-camera-mode', {
        detail: syncDetail,
      }),
    );
  }, [
    gameState,
    onboardingStep,
    plazaFlyTargetMode,
    activeSpecialModal,
    isInsideHiddenForest,
    isInsideGrandCasino,
    isInsideGlasshouseCafe,
    isInsidePrivateHouse,
    isSampleHouseView,
    cafeShiftState.isWorking,
    cafeShiftState.activeOrder,
    cafeShiftState.totalOrdersServedEver,
    tariCafeOnboarding.shiftCompleted,
    houseArchitectureStyle,
    ownedHouseStyle,
    merchantLocation,
    activeHouseThemeId,
    interiorPlacement,
    characterGender,
    playerDisplayName,
    hud.nearWalletConnected,
    hud.nearWalletId,
    playerUid,
    worldTransitionCount,
    isSoloTutorialSession,
  ]);

  useEffect(() => {
    const cleanName = playerDisplayName.trim() || 'YOU';
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('bb_active_display_name', cleanName);
    }
    dispatchBuddyAction(`setCharacterGender:${characterGender}`);
    dispatchBuddyAction(`setPlayerDisplayName:${cleanName}`);
    dispatchBuddyAction(`setPlayerRoleBadge:${playerProfileIdentity.roleBadge}`);
    const t1 = window.setTimeout(() => {
      dispatchBuddyAction(`setCharacterGender:${characterGender}`);
      dispatchBuddyAction(`setPlayerDisplayName:${cleanName}`);
      dispatchBuddyAction(`setPlayerRoleBadge:${playerProfileIdentity.roleBadge}`);
    }, 320);
    return () => window.clearTimeout(t1);
  }, [
    characterGender,
    playerDisplayName,
    playerProfileIdentity.roleBadge,
    worldMode,
    worldTransitionCount,
    dispatchBuddyAction,
  ]);

  const persistWalletProfileLocally = useCallback(
    (
      walletId: string,
      displayName: string,
      gender: 'male' | 'female',
      googleEmailOverride?: string,
    ) => {
      if (typeof window === 'undefined') return;
      const cleanWallet = walletId.trim().toLowerCase();
      if (!cleanWallet) return;
      try {
        window.localStorage.setItem('bb_last_connected_wallet_id_v2', cleanWallet);
        window.localStorage.setItem('bb_explicit_logged_out_v1', '0');
        const rawMap = window.localStorage.getItem('bb_saved_wallet_profiles_v2');
        const map: Record<string, { displayName: string; gender: 'male' | 'female' }> = rawMap
          ? JSON.parse(rawMap)
          : {};
        map[cleanWallet] = { displayName, gender };
        window.localStorage.setItem('bb_saved_wallet_profiles_v2', JSON.stringify(map));

        const activeEmail = (
          googleEmailOverride ||
          window.localStorage.getItem('bb_connected_google_email_v2') ||
          ''
        )
          .trim()
          .toLowerCase();
        if (activeEmail && activeEmail.includes('@')) {
          const rawEmailMap = window.localStorage.getItem('bb_wallet_by_google_email_v2');
          const emailMap: Record<string, string> = rawEmailMap ? JSON.parse(rawEmailMap) : {};
          emailMap[activeEmail] = cleanWallet;
          window.localStorage.setItem('bb_wallet_by_google_email_v2', JSON.stringify(emailMap));
        }
        setSavedWalletSummary({ walletId: cleanWallet, displayName, gender });
      } catch {
        // ignore storage errors
      }
    },
    [],
  );

  const refreshWalletTransactions = useCallback(async () => {
    setIsLoadingWalletTransactions(true);
    try {
      const activeAccount = hudRef.current.nearWalletId || playerUid || null;
      const rows = await fetchMarketTransactionsFromSupabase(activeAccount, 50);
      setWalletTransactions(rows);
    } finally {
      setIsLoadingWalletTransactions(false);
    }
  }, [playerUid]);

  const refreshOnChainDeedLedger = useCallback(async (tokenIdOverride?: string) => {
    const cleanToken = (tokenIdOverride || hudRef.current.nearGamepassTokenId || '').trim();
    if (!cleanToken) {
      setOnChainDeedLedger(null);
      return;
    }
    setIsLoadingDeedLedger(true);
    try {
      const ledger = await fetchGamepassNftLedgerFromSupabase(cleanToken);
      if (ledger) {
        setOnChainDeedLedger({
          token_id: ledger.tokenId || cleanToken,
          sub_account_id: ledger.embeddedWalletAddress || hudRef.current.nearWalletId || '',
          pending_payout_respite: String(ledger.pendingPayoutRespite ?? 0),
          total_earned_respite: String(ledger.totalEarnedRespite ?? 0),
          total_paid_out_respite: String(ledger.totalPaidOutRespite ?? 0),
          key_epoch: 1,
          ownership_history: (ledger.ownershipHistory ?? []).map((entry, idx) => ({
            from_account: entry.fromWallet,
            to_account: entry.toWallet,
            tx_hash: entry.txSignature,
            timestamp_ms: Date.parse(entry.timestampIso) || Date.now(),
            settled_payout_respite: String(entry.settledPayoutRespite ?? 0),
            transferred_treasury_respite: String(entry.transferredTreasuryRespite ?? 0),
            new_key_epoch: idx + 1,
          })),
        });
      }
    } finally {
      setIsLoadingDeedLedger(false);
    }
  }, []);

  const refreshOnChainBalances = useCallback(
    async (accountOverride?: string) => {
      const targetAccount = normalizeSolanaAddress(
        accountOverride || hudRef.current.nearWalletId || playerUid || '',
      );
      if (!targetAccount || !isValidSolanaAddress(targetAccount)) return;

      let balances = await fetchSolanaBalances(targetAccount, {
        cluster: walletClusterChoice,
      }).catch(() => null);

      // Retry once after 1.2s in case public Devnet RPC momentarily rate-limited (429)
      if (!balances) {
        await new Promise((r) => window.setTimeout(r, 1200));
        balances = await fetchSolanaBalances(targetAccount, {
          cluster: walletClusterChoice,
        }).catch(() => null);
      }

      if (balances) {
        const roundedSol = Number(balances.sol.toFixed(4));
        lastBalanceWalletRef.current = targetAccount;
        nearTestnetBalanceRef.current = roundedSol;
        setNearTestnetBalance(roundedSol);
        setUsdcBalance(Number(balances.usdc.toFixed(2)));
      }
    },
    [playerUid, walletClusterChoice],
  );

  // Auto-sync live SOL & USDC balances on reload, wallet switch, Smartphone open, and every 20s while connected
  useEffect(() => {
    const activeAddr = (hud.nearWalletId || playerUid || '').trim();
    if (!activeAddr || !isValidSolanaAddress(activeAddr)) return;
    void refreshOnChainBalances(activeAddr);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshOnChainBalances(activeAddr);
      }
    }, 20_000);
    return () => window.clearInterval(intervalId);
  }, [isSmartphoneOsOpen, isPersonalWalletModalOpen, hud.nearWalletId, playerUid, refreshOnChainBalances]);

  // Listen to Phantom/Solflare browser extension `accountChanged` so switching accounts in Phantom auto-syncs immediately
  useEffect(() => {
    if (typeof window === 'undefined' || activeWalletSource === 'privy_embedded') return;
    const phantomProvider = (
      window as unknown as {
        phantom?: { solana?: { on?: (ev: string, cb: (pk: { toBase58?: () => string } | null) => void) => void; off?: (ev: string, cb: (pk: { toBase58?: () => string } | null) => void) => void } };
      }
    ).phantom?.solana;
    if (!phantomProvider?.on) return;
    const onAccountChanged = (newPubkey: { toBase58?: () => string } | null) => {
      const nextAddr = newPubkey?.toBase58?.();
      if (!nextAddr || !isValidSolanaAddress(nextAddr)) return;
      const normalized = normalizeSolanaAddress(nextAddr);
      if (sameSolanaAddress(normalized, hudRef.current.nearWalletId || '')) return;
      // Isolate balances immediately so previous wallet's RESPITE never leaks into new wallet's cache
      respiteHydratedForWalletRef.current = '';
      lastBalanceWalletRef.current = normalized;
      respiteBalanceRef.current = 0;
      setRespiteBalance(0);
      nearTestnetBalanceRef.current = 0;
      setNearTestnetBalance(0);
      setUsdcBalance(0);
      setCitizenPassportRecord(readCitizenPassportRecord(normalized));
      setPlayerUid(normalized);
      setHud((prev) => ({
        ...prev,
        nearWalletConnected: true,
        nearWalletId: normalized,
      }));
      void refreshOnChainBalances(normalized);
      void fetchAuthoritativePlayerRespiteFromSupabase(normalized).then((remoteRespite) => {
        if (!sameSolanaAddress(normalized, hudRef.current.nearWalletId || '')) return;
        let fallbackCached = 0;
        try {
          const rawCached = window.localStorage.getItem(`cerria_wallet_respite_v1:${normalized}`);
          const parsedCached = Number(rawCached);
          if (Number.isFinite(parsedCached) && parsedCached > 0) {
            fallbackCached = parsedCached;
          }
        } catch {
          // ignore storage failures
        }
        const baseRespite = remoteRespite !== null ? remoteRespite : fallbackCached;
        const hydratedRespite = Math.max(
          0,
          Math.round((baseRespite + readCasinoRespiteDelta(normalized)) * 100) / 100,
        );
        respiteHydratedForWalletRef.current = normalized;
        respiteBalanceRef.current = hydratedRespite;
        setRespiteBalance(hydratedRespite);
      });
    };
    phantomProvider.on('accountChanged', onAccountChanged);
    return () => {
      phantomProvider.off?.('accountChanged', onAccountChanged);
    };
  }, [activeWalletSource, readCasinoRespiteDelta, refreshOnChainBalances]);

  // Persist per-wallet RESPITE cache locally ONLY after that wallet has been hydrated
  // so initial state (0) or wallet switches never clobber a stored non-zero RESPITE balance.
  useEffect(() => {
    const activeAddr = normalizeSolanaAddress(hud.nearWalletId || playerUid || '');
    if (!activeAddr || !isValidSolanaAddress(activeAddr)) return;
    if (respiteHydratedForWalletRef.current !== activeAddr) return;
    try {
      window.localStorage.setItem(
        `cerria_wallet_respite_v1:${activeAddr}`,
        String(Math.max(0, Math.round(respiteBalance * 100) / 100)),
      );
    } catch {
      // ignore storage failures
    }
  }, [respiteBalance, hud.nearWalletId, playerUid]);
  refreshOnChainBalancesRef.current = refreshOnChainBalances;

  useEffect(() => {
    const unsub = subscribeToMarketTransactions(() => {
      void refreshWalletTransactions();
    });
    return () => {
      unsub();
    };
  }, [refreshWalletTransactions]);

  useEffect(() => {
    if (isWalletModalVisible) {
      void refreshWalletTransactions();
      void refreshOnChainBalances();
      void refreshOnChainDeedLedger();
    }
  }, [
    isWalletModalVisible,
    personalWalletTab,
    refreshWalletTransactions,
    refreshOnChainBalances,
    refreshOnChainDeedLedger,
  ]);

  useEffect(() => {
    if (isBagModalVisible && hasHouseOwnership) {
      void refreshOnChainDeedLedger();
    }
  }, [isBagModalVisible, hasHouseOwnership, refreshOnChainDeedLedger]);

  const closeSmartphone = useCallback(() => {
    setIsSmartphoneOsOpen(false);
    setSmartphoneNavStack(['home']);
    setIsWalletPinUnlocked(false);
  }, []);

  const handleSmartphoneHome = useCallback(() => {
    setSmartphoneNavStack(['home']);
  }, []);

  const handleSmartphoneBack = useCallback(() => {
    if (smartphoneNavStack.length > 1) {
      setSmartphoneNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : ['home']));
    } else {
      closeSmartphone();
    }
  }, [smartphoneNavStack.length, closeSmartphone]);

  const openSmartphoneApp = useCallback(
    (
      app: SmartphoneAppId,
      options?: {
        toggleIfActive?: boolean;
        profileTarget?: NearbyEntityUser | null;
        privateUser?: NearbyEntityUser | null;
      },
    ) => {
      if (options?.toggleIfActive && isSmartphoneOsOpen && activeSmartphoneApp === app) {
        closeSmartphone();
        return;
      }

      // Guest Mode = City Tour + Talk to NPCs + Token Check; lock Wallet, My Things, Missions, Social Chat, etc.
      if (isGuestTourMode && app !== 'home' && app !== 'settings' && app !== 'token_check') {
        soundEngine.playUiClick();
        closeSmartphone();
        setOnboardingStep('auth_choice');
        return;
      }

      setIsQuickPoseModalOpen(false);
      setPairedInteractTarget(null);
      setIsTargetMenuExpanded(false);
      setSelectedTargetUser(null);
      setIsKioskModalOpen(false);
      setIsCitizenDialogueOpen(false);
      setIsProfileModalOpen(false);
      setIsSocialChatModalOpen(false);
      setIsPersonalWalletModalOpen(false);
      setIsPersonalBagModalOpen(false);
      setIsGearModalOpen(false);
      setIsDailyMissionsModalOpen(false);
      setIsWardrobeStudioOpen(false);
      setIsDexModalOpen(false);
      setActiveSpecialModal('none');
      setActiveTeleportKioskModal('none');
      window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
      window.dispatchEvent(new CustomEvent('close-kiosk-ui'));

      if (app === 'token_check') {
        closeSmartphone();
        setDexInitialToken(null);
        setIsDexModalOpen(true);
        completeDailyMission('check_market_pulse' as DailyMissionId);
        return;
      }

      if (app === 'profile') {
        setProfileTargetUser(
          options?.profileTarget ?? {
            id: 0,
            name: playerDisplayName || 'BUDDY',
            isNpc: false,
            isSelf: true,
            distance: 0,
            team: hud.playerTeam ?? 'blue',
            status: 'Online',
          },
        );
      } else if (app === 'messages') {
        if (options?.privateUser !== undefined) {
          setSelectedPrivateUser(options.privateUser);
        } else if (unreadPrivateCount > 0 && lastUnreadPrivateSender) {
          setSelectedPrivateUser(lastUnreadPrivateSender);
        }
        setUnreadPrivateCount(0);
        setActivePrivateNotificationToast(null);
      } else if (app === 'contacts') {
        setSelectedPrivateUser(null);
      } else if (app === 'city_feed') {
        setLastSeenCityFeedAtMs(Date.now());
      }

      if (!isSmartphoneOsOpen) {
        setSmartphoneNavStack(app === 'home' ? ['home'] : ['home', app]);
        setIsSmartphoneOsOpen(true);
      } else {
        setSmartphoneNavStack((prev) => {
          if (app === 'home') return ['home'];
          if (prev[prev.length - 1] === app) return prev;
          return [...prev, app];
        });
      }
    },
    [
      isGuestTourMode,
      isSmartphoneOsOpen,
      activeSmartphoneApp,
      closeSmartphone,
      playerDisplayName,
      hud.playerTeam,
      unreadPrivateCount,
      lastUnreadPrivateSender,
    ],
  );

  // Keep Pose & Style modal strictly mutually exclusive with Smartphone OS, Paired Duo, and other overlays
  useEffect(() => {
    if (
      isQuickPoseModalOpen &&
      (isSmartphoneOsOpen ||
        Boolean(pairedInteractTarget) ||
        isSocialChatModalOpen ||
        isCitizenDialogueOpen ||
        isWardrobeStudioOpen ||
        cityViewActive ||
        activeSpecialModal !== 'none')
    ) {
      setIsQuickPoseModalOpen(false);
    }
  }, [
    isQuickPoseModalOpen,
    isSmartphoneOsOpen,
    pairedInteractTarget,
    isSocialChatModalOpen,
    isCitizenDialogueOpen,
    isWardrobeStudioOpen,
    cityViewActive,
    activeSpecialModal,
  ]);

  // Chain-truth refresh: after any in-game wallet transaction settles, and
  // whenever an NPC merchant modal opens, re-read balances and claim status
  // from chain so the numbers on screen never lag the ledger.
  useEffect(() => {
    const timers: number[] = [];
    const onSettled = (evt: Event) => {
      const detail = (evt as CustomEvent<{ signerAccountId?: string; methodName?: string }>).detail;
      if (
        detail?.methodName &&
        detail.methodName !== 'claim_hana_welcome_near' &&
        detail.methodName !== 'claim_hana_welcome_near_attested'
      ) {
        pendingPostClaimFloorRef.current = null;
      }
      const actor = detail?.signerAccountId;
      void refreshWalletTransactions();
      void refreshOnChainBalances(actor);
      void refreshOnChainDeedLedger();
      for (const delayMs of [1200, 2800, 5000]) {
        timers.push(
          window.setTimeout(() => {
            void refreshOnChainBalances(actor);
          }, delayMs),
        );
      }
      timers.push(
        window.setTimeout(() => {
          void refreshWalletTransactions();
          void refreshOnChainDeedLedger();
        }, 2500),
      );
    };
    window.addEventListener('cerria:citizen-tx-settled', onSettled);
    return () => {
      window.removeEventListener('cerria:citizen-tx-settled', onSettled);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [refreshWalletTransactions, refreshOnChainBalances, refreshOnChainDeedLedger]);

  useEffect(() => {
    if (activeSpecialModal === 'npc_merchant' || isDexModalOpen) {
      void refreshWalletTransactions();
      void refreshOnChainBalances();
    }
  }, [activeSpecialModal, isDexModalOpen, refreshWalletTransactions, refreshOnChainBalances]);

  const handleConnectWalletAndEnterLobby = useCallback(
    async (
      rawWalletInput: string,
      options?: {
        silentRestore?: boolean;
        googleEmail?: string;
        onboardingMode?: 'social_invisible' | 'wallet_selector';
        walletSource?: SolanaWalletSource;
      },
    ) => {
      if (!options?.silentRestore) {
        soundEngine.playUiClick();
      }
      const wasGuestBeforeLogin = !hudRef.current.nearWalletId;
      setWalletConnectError(null);
      // Strictly preserve Solana Base58 character casing!
      const cleanInput = normalizeSolanaAddress(rawWalletInput);
      if (!cleanInput) {
        setIsNearWalletSelectorOpen(true);
        return;
      }

      const explicitGoogleEmail = (options?.googleEmail ?? '').trim().toLowerCase();
      const resolvedEmail =
        explicitGoogleEmail && explicitGoogleEmail.includes('@')
          ? explicitGoogleEmail
          : cleanInput.includes('@')
            ? cleanInput.toLowerCase()
            : typeof window !== 'undefined'
              ? window.localStorage.getItem('bb_connected_google_email_v2') || ''
              : '';
      if (resolvedEmail && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('bb_connected_google_email_v2', resolvedEmail);
        } catch {
          // ignore
        }
        setConnectedGoogleEmail(resolvedEmail);
      }

      const normalizedWallet = cleanInput;
      const isCitizenInvisible = options?.onboardingMode === 'social_invisible';
      const resolvedSource: SolanaWalletSource =
        options?.walletSource ??
        (isCitizenInvisible ? 'privy_embedded' : 'external_wallet_standard');

      if (!isValidSolanaAddress(normalizedWallet) && !isCitizenInvisible) {
        if (!options?.silentRestore) {
          setWalletConnectError(
            'Enter or connect a valid Solana wallet address (32–44 Base58 characters).',
          );
        }
        return;
      }

      pendingPostClaimFloorRef.current = null;
      setIsVerifyingSolanaWallet(true);
      setActiveWalletSource(resolvedSource);
      if (isValidSolanaAddress(normalizedWallet)) {
        saveActiveSolanaWalletRecord({
          walletAddress: normalizedWallet,
          providerKind:
            resolvedSource === 'privy_embedded'
              ? 'privy_embedded'
              : resolvedSource === 'read_only'
                ? 'read_only'
                : 'solana',
          providerName:
            resolvedSource === 'privy_embedded'
              ? 'Google Wallet'
              : resolvedSource === 'read_only'
                ? 'View Only'
                : 'Solana Wallet',
        });
      }

      const solBalances = isValidSolanaAddress(normalizedWallet)
        ? await fetchSolanaBalances(normalizedWallet, { cluster: walletClusterChoice }).catch(
            () => null,
          )
        : null;

      // Preserve last-known SOL/USDC on transient RPC failure for the same wallet
      if (solBalances) {
        const resolvedConnectSol = Number(solBalances.sol.toFixed(4));
        const resolvedConnectUsdc = Number(solBalances.usdc.toFixed(2));
        lastBalanceWalletRef.current = normalizedWallet;
        nearTestnetBalanceRef.current = resolvedConnectSol;
        setNearTestnetBalance(resolvedConnectSol);
        setUsdcBalance(resolvedConnectUsdc);
      } else if (lastBalanceWalletRef.current !== normalizedWallet) {
        lastBalanceWalletRef.current = normalizedWallet;
        nearTestnetBalanceRef.current = 0;
        setNearTestnetBalance(0);
        setUsdcBalance(0);
      }

      const normalizedDefaultName = isValidSolanaAddress(normalizedWallet)
        ? deriveDefaultShortUsername(normalizedWallet.slice(0, MAX_USERNAME_LENGTH))
        : deriveDefaultShortUsername(normalizedWallet.split('.')[0].toUpperCase());
      let savedLocalProfile: { displayName: string; gender: 'male' | 'female' } | null = null;
      if (typeof window !== 'undefined') {
        try {
          const rawMap = window.localStorage.getItem('bb_saved_wallet_profiles_v2');
          if (rawMap) {
            const parsed = JSON.parse(rawMap) as Record<
              string,
              { displayName: string; gender: 'male' | 'female' }
            >;
            const entry = parsed[normalizedWallet] ?? parsed[normalizedWallet.toLowerCase()];
            if (entry) {
              savedLocalProfile = entry;
            }
          }
        } catch {
          // ignore
        }
      }

      const [remoteProfile, loginMarketTxs] = await Promise.all([
        fetchOrCreatePlayerProfile({
          nearAccountId: normalizedWallet,
          displayName: savedLocalProfile?.displayName || normalizedDefaultName,
          authMode: isCitizenInvisible ? 'social_invisible' : 'wallet_selector',
          email: resolvedEmail || undefined,
        }),
        fetchMarketTransactionsFromSupabase(normalizedWallet, 30).catch(() => []),
      ]);
      void hydratePlayerPersistenceFromSupabase(normalizedWallet, remoteProfile);

      const hasOffChainTesterClaim = loginMarketTxs.some(
        (tx) =>
          (tx.action_type === 'claim_tester_welcome_pass' && Number(tx.amount || 0) > 0) ||
          tx.action_type === 'claim_starter_pack' ||
          tx.action_type === 'claim_starter_near',
      );
      if (hasOffChainTesterClaim) {
        setHanaWelcomeNearClaimed(true);
        try {
          window.localStorage.setItem(`bb_hana_tester_pass_claimed_v2:${normalizedWallet}`, '1');
        } catch {
          // ignore storage failures
        }
      }

      const remoteRespite = Number(remoteProfile?.respite_balance ?? 0) || 0;
      let cachedWalletRespite = 0;
      try {
        const rawCached = window.localStorage.getItem(
          `cerria_wallet_respite_v1:${normalizedWallet}`,
        );
        const parsedCached = Number(rawCached);
        if (Number.isFinite(parsedCached) && parsedCached > 0) {
          cachedWalletRespite = parsedCached;
        }
      } catch {
        // ignore storage failures
      }
      const baseRespite = Math.max(remoteRespite, cachedWalletRespite);
      const adjustedRespite = Math.max(
        0,
        Math.round((baseRespite + readCasinoRespiteDelta(normalizedWallet)) * 100) / 100,
      );
      respiteHydratedForWalletRef.current = normalizedWallet;
      respiteBalanceRef.current = adjustedRespite;
      setRespiteBalance(adjustedRespite);

      const ownsCercoinGlassHouse = Boolean(
        remoteProfile?.owned_token_ids?.includes('private_house_deed') ||
          remoteProfile?.unlocked_skins?.includes('house_style:glass_modern') ||
          loginMarketTxs.some((tx) => tx.item_id === 'private_house_deed'),
      );
      const ownsHouseVerified = ownsCercoinGlassHouse;
      const verifiedTokenId: string | null = ownsHouseVerified ? 'sol:deed:ownership' : null;
      setIsVerifyingSolanaWallet(false);

      const dbGenderTag = remoteProfile?.unlocked_skins?.find(
        (s) => s === 'gender:male' || s === 'gender:female',
      );
      const hasSavedAvatar = Boolean(savedLocalProfile || dbGenderTag);
      const savedGender: 'male' | 'female' =
        dbGenderTag === 'gender:female'
          ? 'female'
          : dbGenderTag === 'gender:male'
            ? 'male'
            : savedLocalProfile?.gender === 'female'
              ? 'female'
              : 'male';
      const savedName =
        remoteProfile?.display_name || savedLocalProfile?.displayName || normalizedDefaultName;

      const entryDecision = resolveOnboardingAccountEntry({
        authKind: isCitizenInvisible ? 'google' : 'external_wallet',
        hasSavedAvatarProfile: hasSavedAvatar,
        savedGender,
        savedDisplayName: savedName,
      });

      const finalGender = entryDecision.restoredGender;
      const finalName = entryDecision.restoredDisplayName || savedName;

      const initialDisplayName = entryDecision.isReturningUser ? finalName : '';
      setPlayerUid(normalizedWallet);
      setConnectedExternalWalletId(normalizedWallet);
      setWalletConnectInput(normalizedWallet);
      setCharacterGender(finalGender);
      setIsCustomGuestNameEdited(entryDecision.isReturningUser);
      setPlayerDisplayName(initialDisplayName);
      setWalletUsernameDraft(initialDisplayName);
      setOnboardingAuthMode('wallet');
      setHasHouseOwnership(ownsHouseVerified);

      const { resolvedStyle: restoredHouseStyle, isOnChainLocked: isHouseStyleOnChainLocked } =
        resolveOwnedHouseStyle({
          onChainHouseStyle: null,
          unlockedSkins: remoteProfile?.unlocked_skins,
          marketTransactions: loginMarketTxs,
          localSavedStyle: readHouseStyleLocally(normalizedWallet),
        });
      persistHouseStyleLocally(normalizedWallet, restoredHouseStyle);
      setHouseArchitectureStyle(restoredHouseStyle);
      setOwnedHouseStyle(ownsHouseVerified ? restoredHouseStyle : null);
      setIsOnChainHouseStyleLocked(Boolean(ownsHouseVerified && isHouseStyleOnChainLocked));

      dispatchBuddyAction(
        `nearSyncWalletSession:${normalizedWallet}:${ownsHouseVerified ? '1' : '0'}:${verifiedTokenId || ''}:${ownsHouseVerified ? restoredHouseStyle : ''}`,
      );
      dispatchBuddyAction(`setCharacterGender:${finalGender}`);
      dispatchBuddyAction(
        `setPlayerDisplayName:${entryDecision.isReturningUser ? finalName : 'Cerria Citizen'}`,
      );
      setHud((prev) => ({
        ...prev,
        nearWalletConnected: true,
        nearWalletId: normalizedWallet,
        nearHasGamepassNft: ownsHouseVerified,
        nearGamepassTokenId: verifiedTokenId,
      }));

      const reconciledOwnedIds = Array.isArray(remoteProfile?.owned_token_ids)
        ? remoteProfile.owned_token_ids
        : [];
      if (remoteProfile) {
        setSupabaseConnected(true);
        const restoredIdentity = parseProfileIdentityFromSkinsTags(remoteProfile.unlocked_skins);
        if (
          restoredIdentity.roleBadge ||
          restoredIdentity.buildingProject !== undefined ||
          restoredIdentity.links
        ) {
          const nextIdentity = writeStoredProfileIdentity({
            roleBadge: restoredIdentity.roleBadge ?? playerProfileIdentityRef.current.roleBadge,
            buildingProject:
              restoredIdentity.buildingProject ?? playerProfileIdentityRef.current.buildingProject,
            links: restoredIdentity.links ?? playerProfileIdentityRef.current.links,
          });
          playerProfileIdentityRef.current = nextIdentity;
          setPlayerProfileIdentity(nextIdentity);
          dispatchBuddyAction(`setPlayerRoleBadge:${nextIdentity.roleBadge}`);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
          }
        }
        const restoredPrivacy = parsePrivacySettingsFromSkinsTags(remoteProfile.unlocked_skins);
        if (Object.keys(restoredPrivacy).length > 0) {
          const nextPrivacy = writeStoredPrivacySettings({
            ...playerPrivacySettingsRef.current,
            ...restoredPrivacy,
          });
          playerPrivacySettingsRef.current = nextPrivacy;
          setPlayerPrivacySettings(nextPrivacy);
          dispatchBuddyAction(
            `setSafezoneAccessMode:${mapApartmentVisitPermissionToSafezoneMode(nextPrivacy.apartmentVisits)}`,
          );
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(PRIVACY_SETTINGS_UPDATED_EVENT));
          }
        }
        const restoredSocial = parseSocialGraphFromSkinsTags(remoteProfile.unlocked_skins);
        if (Object.keys(restoredSocial).length > 0) {
          const mergedSocial = writeStoredSocialGraph({
            friends: [
              ...(restoredSocial.friends ?? []),
              ...playerSocialGraphRef.current.friends,
            ],
            following: [
              ...(restoredSocial.following ?? []),
              ...playerSocialGraphRef.current.following,
            ],
            pendingOutgoingFriendRequests: [
              ...(restoredSocial.pendingOutgoingFriendRequests ?? []),
              ...playerSocialGraphRef.current.pendingOutgoingFriendRequests,
            ],
          });
          playerSocialGraphRef.current = mergedSocial;
          setPlayerSocialGraph(mergedSocial);
          for (const friend of mergedSocial.friends) {
            dispatchBuddyAction(`addSafezoneFriend:${friend.id}`);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT));
          }
        }
        void fetchLettersForAccount(normalizedWallet).then((inboxLetters) => {
          if (!inboxLetters || inboxLetters.length === 0) return;
          const { nextGraph, newlyAddedFriends } = reconcileAcceptedFriendLetters(
            playerSocialGraphRef.current,
            inboxLetters,
          );
          if (newlyAddedFriends.length > 0) {
            const persisted = writeStoredSocialGraph(nextGraph);
            playerSocialGraphRef.current = persisted;
            setPlayerSocialGraph(persisted);
            for (const f of newlyAddedFriends) {
              dispatchBuddyAction(`addSafezoneFriend:${f.id}`);
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT));
            }
            void syncPlayerBalancesToSupabase({
              nearAccountId: normalizedWallet,
              cerbuckBalance: remoteProfile.cerbuck_balance,
              cercoinBalance: remoteProfile.cercoin_balance,
              respiteBalance: remoteProfile.respite_balance,
              unlockedSkins: buildProfileUnlockedSkins(
                finalGender,
                restoredHouseStyle,
                remoteProfile.unlocked_skins,
                undefined,
                undefined,
                persisted,
              ),
            });
          }
        });
        setCercoinBalance(remoteProfile.cercoin_balance);
        restoreCerbuckFromProfile(remoteProfile.cerbuck_balance);
        const expectedHouseSkinTag = ownsHouseVerified ? `house_style:${restoredHouseStyle}` : null;
        const needsHouseSkinSync = Boolean(
          expectedHouseSkinTag &&
            (!Array.isArray(remoteProfile.unlocked_skins) ||
              !remoteProfile.unlocked_skins.includes(expectedHouseSkinTag)),
        );
        if (needsHouseSkinSync) {
          void syncPlayerBalancesToSupabase({
            nearAccountId: normalizedWallet,
            cerbuckBalance: remoteProfile.cerbuck_balance,
            cercoinBalance: remoteProfile.cercoin_balance,
            respiteBalance: remoteProfile.respite_balance,
            unlockedSkins: buildProfileUnlockedSkins(
              finalGender,
              restoredHouseStyle,
              remoteProfile.unlocked_skins,
            ),
          });
        }
        const hasServerSoulboundPass = reconciledOwnedIds.includes(
          CERRIA_TESTER_WELCOME_PASS_ITEM_ID,
        );
        if (hasServerSoulboundPass) {
          setHanaWelcomeNearClaimed(true);
          try {
            window.localStorage.setItem(`bb_hana_tester_pass_claimed_v2:${normalizedWallet}`, '1');
          } catch {
            // ignore storage failures
          }
        }
        setOwnedMerchantItemIds(
          QA_UNLOCK_ALL_PURCHASABLE_ITEMS
            ? Array.from(new Set([...QA_ALL_UNLOCKED_MERCHANT_IDS, ...reconciledOwnedIds]))
            : reconciledOwnedIds,
        );
      }

      if (entryDecision.isReturningUser) {
        persistWalletProfileLocally(normalizedWallet, finalName, finalGender, resolvedEmail);
      }

      const skipOnboardingUrl =
        hasExplicitWeatherQueryOverrides() ||
        (typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('skipOnboarding') === '1');
      const verifiedWelcomeClaimedForTutorial = Boolean(
        hasOffChainTesterClaim ||
          reconciledOwnedIds.includes(CERRIA_TESTER_WELCOME_PASS_ITEM_ID),
      );
      const hasVeteranProgress = Boolean(
        hasJoinedLiveWorld(normalizedWallet.toLowerCase()) ||
          hasCompletedHanaOnboardingTour(normalizedWallet.toLowerCase()) ||
          verifiedWelcomeClaimedForTutorial ||
          ownsHouseVerified ||
          (remoteProfile?.cercoin_balance ?? 0) > 0 ||
          reconciledOwnedIds.length > 0,
      );
      const shouldEnterSoloTutorial = !skipOnboardingUrl && !hasVeteranProgress;
      pendingSoloTutorialRef.current = shouldEnterSoloTutorial;

      setIsNearWalletSelectorOpen(false);
      if (onboardingStepRef.current !== 'completed' || wasGuestBeforeLogin) {
        if (shouldEnterSoloTutorial) {
          setIsSoloTutorialSession(true);
          visitedHanaInSoloTutorialRef.current = false;
          if (!hasExplicitWeatherQueryOverrides()) {
            lockWeatherForSoloTutorial();
          }
        } else {
          markJoinedLiveWorld(normalizedWallet.toLowerCase());
          setIsSoloTutorialSession(false);
          setTutorialStage('none');
          if (!hasExplicitWeatherQueryOverrides()) {
            syncWeatherToLiveWorldClock();
          }
        }
        beginPlazaFlyToOnboarding(entryDecision.flyTargetMode, entryDecision.nextStepAfterFly);
      } else {
        setOnboardingStep('completed');
        setGameState('playing');
      }

      void fetchGamepassNftLedgerFromSupabase(verifiedTokenId || undefined).then(
        (remoteLedger) => {
          if (remoteLedger) {
            setNep171Ledger({
              ...EMPTY_CITIZEN_PASS_LEDGER,
              tokenId: remoteLedger.tokenId,
              ownerNearAccount: remoteLedger.ownerWalletAddress || normalizedWallet,
              subAccountId: remoteLedger.embeddedWalletAddress || normalizedWallet,
              network: remoteLedger.cluster ?? walletClusterChoice,
              treasuryRespite: remoteLedger.treasuryRespite,
              totalEarnedRespite: remoteLedger.totalEarnedRespite,
              totalPaidOutRespite: remoteLedger.totalPaidOutRespite,
              pendingPayoutRespite: remoteLedger.pendingPayoutRespite,
              lastTransferTxHash: remoteLedger.lastTransferTxSignature,
              ownershipHistory: (remoteLedger.ownershipHistory ?? []).map((entry) => ({
                fromAccount: entry.fromWallet,
                toAccount: entry.toWallet,
                txHash: entry.txSignature,
                timestampIso: entry.timestampIso,
                settledPayoutRespite: entry.settledPayoutRespite,
                transferredTreasuryRespite: entry.transferredTreasuryRespite,
              })),
            });
          } else {
            setNep171Ledger((prev) => ({
              ...prev,
              tokenId: verifiedTokenId || prev.tokenId,
              ownerNearAccount: normalizedWallet,
            }));
          }
        },
      );

      void loadSavedHouseInterior(normalizedWallet, reconciledOwnedIds);
    },
    [
      beginPlazaFlyToOnboarding,
      buildProfileUnlockedSkins,
      dispatchBuddyAction,
      persistHouseStyleLocally,
      persistWalletProfileLocally,
      readHouseStyleLocally,
      walletClusterChoice,
    ],
  );

  const {
    ready: privyReady,
    authenticated: privyAuthenticated,
    user: privyUser,
    logout: privyLogout,
    solanaWalletAddress: privySolanaWalletAddress,
    createSolanaWallet: createPrivySolanaWallet,
    signAndSendSolanaTransaction: signAndSendPrivySolanaTransaction,
  } = useSafePrivy();
  signAndSendPrivySolanaTxRef.current = signAndSendPrivySolanaTransaction;
  const pendingPrivyGoogleFlowRef = useRef<boolean>(false);

  const resolveAndRestoreExistingGoogleWallet = useCallback(
    async (rawEmail?: string): Promise<boolean> => {
      const cleanEmail = (rawEmail ?? '').trim().toLowerCase();
      if (cleanEmail && cleanEmail.includes('@') && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('bb_connected_google_email_v2', cleanEmail);
          window.sessionStorage.removeItem('bb_pending_privy_google_login');
        } catch {
          // ignore
        }
        setConnectedGoogleEmail(cleanEmail);
      }

      // 1. Prefer Privy's live Embedded Solana Wallet (auto-created on Google login, zero seed phrase!)
      if (privySolanaWalletAddress && isValidSolanaAddress(privySolanaWalletAddress)) {
        await handleConnectWalletAndEnterLobby(privySolanaWalletAddress, {
          silentRestore: true,
          googleEmail: cleanEmail || undefined,
          onboardingMode: 'social_invisible',
          walletSource: 'privy_embedded',
        });
        return true;
      }

      if (cleanEmail && cleanEmail.includes('@') && typeof window !== 'undefined') {
        const remoteProfile = await fetchPlayerProfileByEmail(cleanEmail);
        if (remoteProfile?.near_account_id && isValidSolanaAddress(remoteProfile.near_account_id)) {
          await handleConnectWalletAndEnterLobby(remoteProfile.near_account_id, {
            silentRestore: true,
            googleEmail: cleanEmail,
            onboardingMode: 'social_invisible',
            walletSource: 'privy_embedded',
          });
          return true;
        }

        try {
          const rawEmailMap = window.localStorage.getItem('bb_wallet_by_google_email_v2');
          const emailMap: Record<string, string> = rawEmailMap ? JSON.parse(rawEmailMap) : {};
          const localMappedWallet = emailMap[cleanEmail];
          if (localMappedWallet && isValidSolanaAddress(localMappedWallet)) {
            await handleConnectWalletAndEnterLobby(localMappedWallet, {
              silentRestore: true,
              googleEmail: cleanEmail,
              onboardingMode: 'social_invisible',
              walletSource: 'privy_embedded',
            });
            return true;
          }
        } catch {
          // ignore
        }

        const suggestedCitizenName = deriveDefaultShortUsername(cleanEmail.split('@')[0]);
        if (!isCustomGuestNameEdited) {
          setPlayerDisplayName('');
          setWalletUsernameDraft('');
        }
        if (suggestedCitizenName) {
          setSubWalletHandleDraft(
            suggestedCitizenName
              .toLowerCase()
              .replace(/[^a-z0-9_-]/g, '')
              .slice(0, MAX_USERNAME_LENGTH),
          );
        }
      } else if (!isCustomGuestNameEdited) {
        setPlayerDisplayName('');
        setWalletUsernameDraft('');
      }

      // New Google user: fly camera to Central Plaza and choose avatar!
      setConnectedExternalWalletId('');
      setOnboardingAuthMode('wallet');
      beginPlazaFlyToOnboarding('character_select', 'guest_character_select');
      return false;
    },
    [
      beginPlazaFlyToOnboarding,
      handleConnectWalletAndEnterLobby,
      isCustomGuestNameEdited,
      privySolanaWalletAddress,
    ],
  );

  // When Privy finishes creating the embedded Solana wallet after Google OAuth, bind it immediately
  useEffect(() => {
    if (
      privyAuthenticated &&
      privySolanaWalletAddress &&
      isValidSolanaAddress(privySolanaWalletAddress) &&
      !hudRef.current.nearWalletId &&
      onboardingStepRef.current === 'auth_choice'
    ) {
      const email = privyUser?.google?.email || privyUser?.email?.address || connectedGoogleEmail;
      void handleConnectWalletAndEnterLobby(privySolanaWalletAddress, {
        silentRestore: true,
        googleEmail: email || undefined,
        onboardingMode: 'social_invisible',
        walletSource: 'privy_embedded',
      });
    }
  }, [
    connectedGoogleEmail,
    handleConnectWalletAndEnterLobby,
    privyAuthenticated,
    privySolanaWalletAddress,
    privyUser,
  ]);

  const {
    initGoogleOAuth,
    loading: privyOAuthLoading,
  } = useSafePrivyLogin({
    onComplete: ({ user, wasAlreadyAuthenticated }) => {
      const googleEmail = user?.google?.email || user?.email?.address || '';
      const hasPendingRedirect =
        typeof window !== 'undefined' &&
        (window.sessionStorage.getItem('bb_pending_privy_google_login') === '1' ||
          window.location.search.includes('privy_oauth_'));

      if (pendingPrivyGoogleFlowRef.current || hasPendingRedirect || !wasAlreadyAuthenticated) {
        pendingPrivyGoogleFlowRef.current = false;
        setIsVerifyingSolanaWallet(false);
        void resolveAndRestoreExistingGoogleWallet(googleEmail);
      } else if (googleEmail) {
        setConnectedGoogleEmail(googleEmail);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem('bb_connected_google_email_v2', googleEmail);
          } catch {
            // ignore
          }
        }
      }
    },
    onError: (err) => {
      pendingPrivyGoogleFlowRef.current = false;
      setIsVerifyingSolanaWallet(false);
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('bb_pending_privy_google_login');
        } catch {
          // ignore
        }
      }
      const errMsg =
        err instanceof Error
          ? err.message
          : typeof err === 'string' && err.trim()
            ? err
            : 'Google OAuth could not be completed. Please try again or continue with Character Selection below.';
      setWalletConnectError(errMsg);
    },
  });

  const handleStartGoogleLoginAndOpenWalletNaming = useCallback(
    async (rawEmailInput?: string) => {
      soundEngine.playUiClick();
      setWalletConnectError(null);
      const cleanEmail = (rawEmailInput ?? '').trim().toLowerCase();

      if (cleanEmail && cleanEmail.includes('@')) {
        await resolveAndRestoreExistingGoogleWallet(cleanEmail);
        return;
      }

      if (privyReady && privyAuthenticated) {
        const activePrivyEmail =
          privyUser?.google?.email || privyUser?.email?.address || connectedGoogleEmail;
        await resolveAndRestoreExistingGoogleWallet(activePrivyEmail);
        return;
      }

      if (privyReady && !privyAuthenticated) {
        pendingPrivyGoogleFlowRef.current = true;
        setIsVerifyingSolanaWallet(true);
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem('bb_pending_privy_google_login', '1');
          } catch {
            // ignore
          }
        }
        try {
          await initGoogleOAuth();
          return;
        } catch (err) {
          pendingPrivyGoogleFlowRef.current = false;
          setIsVerifyingSolanaWallet(false);
          const oauthRes = await signInWithSupabaseGoogle();
          if (oauthRes.started) {
            return;
          }
          setWalletConnectError(
            err instanceof Error
              ? err.message
              : oauthRes.error || 'Unable to start Google OAuth right now.',
          );
          return;
        }
      }

      setIsVerifyingSolanaWallet(true);
      const oauthRes = await signInWithSupabaseGoogle();
      setIsVerifyingSolanaWallet(false);
      if (oauthRes.started) {
        return;
      }
      setWalletConnectError(
        oauthRes.error ||
          'Google OAuth is not available in this session. Connect Phantom or Solflare, or continue as Guest.',
      );
    },
    [
      connectedGoogleEmail,
      initGoogleOAuth,
      privyAuthenticated,
      privyReady,
      privyUser,
      resolveAndRestoreExistingGoogleWallet,
    ],
  );

  const handleDirectConnectExternalSolanaWallet = useCallback(async () => {
    soundEngine.playUiClick();
    setWalletConnectError(null);
    const installed = detectInstalledSolanaWallets().filter((w) => w.installed);
    if (installed.length === 1) {
      setIsOpeningExternalSolanaWallet(true);
      try {
        const res = await connectExternalSolanaWallet(installed[0].kind);
        await handleConnectWalletAndEnterLobby(res.walletAddress, {
          onboardingMode: 'wallet_selector',
          walletSource: 'external_wallet_standard',
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        const lower = msg.toLowerCase();
        if (
          msg &&
          !lower.includes('cancel') &&
          !lower.includes('closed') &&
          !lower.includes('reject')
        ) {
          setWalletConnectError(msg);
        }
      } finally {
        setIsOpeningExternalSolanaWallet(false);
      }
      return;
    }
    setIsNearWalletSelectorOpen(true);
  }, [handleConnectWalletAndEnterLobby]);

  useEffect(() => {
    let cancelled = false;
    if (typeof window !== 'undefined') {
      void (async () => {
        try {
          const explicitlyLoggedOut =
            window.localStorage.getItem('bb_explicit_logged_out_v1') === '1';
          if (explicitlyLoggedOut) return;

          const activeRec = getActiveSolanaWalletRecord();
          if (!cancelled && activeRec && isValidSolanaAddress(activeRec.walletAddress)) {
            const acc = activeRec.walletAddress;
            setSavedWalletSummary((prev) =>
              prev && sameSolanaAddress(prev.walletId, acc)
                ? prev
                : {
                    walletId: acc,
                    displayName: formatShortSolanaAddress(acc, 4, 4),
                    gender: 'male',
                  },
            );
          }
        } catch {
          // ignore
        }
      })();
    }
    const unsubGoogle = subscribeToSupabaseAuthUser((user) => {
      if (user?.email) {
        const hasPendingRedirect =
          typeof window !== 'undefined' &&
          (window.sessionStorage.getItem('bb_pending_privy_google_login') === '1' ||
            window.location.search.includes('privy_oauth_'));
        if (hasPendingRedirect) {
          void resolveAndRestoreExistingGoogleWallet(user.email);
        } else {
          setConnectedGoogleEmail(user.email);
        }
      }
    });
    return () => {
      cancelled = true;
      unsubGoogle();
    };
  }, [handleConnectWalletAndEnterLobby, resolveAndRestoreExistingGoogleWallet]);

  useEffect(() => {
    if (!privyReady || !privyAuthenticated) return;
    const hasPendingRedirect =
      typeof window !== 'undefined' &&
      (window.sessionStorage.getItem('bb_pending_privy_google_login') === '1' ||
        window.location.search.includes('privy_oauth_'));
    if (hasPendingRedirect) {
      const googleEmail = privyUser?.google?.email || privyUser?.email?.address || '';
      void resolveAndRestoreExistingGoogleWallet(googleEmail);
    }
  }, [privyAuthenticated, privyReady, privyUser, resolveAndRestoreExistingGoogleWallet]);

  const handleUpdatePlayerUsername = useCallback(
    (rawNewName: string) => {
      const formatCheck = validateUsernameFormat(rawNewName);
      if (!formatCheck.valid) return;
      const cleanName = clampUsernameDisplay(formatCheck.cleaned);
      if (!cleanName) return;
      setPlayerDisplayName(cleanName);
      setWalletUsernameDraft(cleanName);
      setIsCustomGuestNameEdited(true);
      dispatchBuddyAction(`setPlayerDisplayName:${cleanName}`);

      setSelectedTargetUser((prev) => {
        if (!prev) return prev;
        const isSelf =
          Boolean(prev.isSelf) ||
          String(prev.id) === '0' ||
          (!prev.isNpc &&
            Boolean(playerDisplayName.trim()) &&
            prev.name.trim().toUpperCase() === playerDisplayName.trim().toUpperCase()) ||
          prev.name.toUpperCase().includes('KAMU') ||
          prev.name.toUpperCase().includes('YOU');
        return isSelf ? { ...prev, id: 0, isSelf: true, name: cleanName } : prev;
      });
      setProfileTargetUser((prev) => {
        if (!prev) return prev;
        const isSelf =
          Boolean(prev.isSelf) ||
          String(prev.id) === '0' ||
          (!prev.isNpc &&
            Boolean(playerDisplayName.trim()) &&
            prev.name.trim().toUpperCase() === playerDisplayName.trim().toUpperCase()) ||
          prev.name.toUpperCase().includes('KAMU') ||
          prev.name.toUpperCase().includes('YOU');
        return isSelf ? { ...prev, id: 0, isSelf: true, name: cleanName } : prev;
      });

      const activeUid =
        hudRef.current.nearWalletId || playerUid || nep171Ledger.ownerNearAccount;
      if (activeUid) {
        persistWalletProfileLocally(activeUid, cleanName, characterGender);
        void syncPlayerBalancesToSupabase({
          nearAccountId: activeUid,
          displayName: cleanName,
          cerbuckBalance: hudRef.current.gold,
          cercoinBalance,
          respiteBalance,
          unlockedSkins: buildProfileUnlockedSkins(characterGender, ownedHouseStyleRef.current),
        });
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      cercoinBalance,
      dispatchBuddyAction,
      nep171Ledger.ownerNearAccount,
      persistWalletProfileLocally,
      playerDisplayName,
      playerUid,
      respiteBalance,
    ],
  );

  const handleUpdatePlayerProfileIdentity = useCallback(
    (nextIdentity: PlayerProfileIdentity) => {
      const cleaned = writeStoredProfileIdentity(nextIdentity);
      playerProfileIdentityRef.current = cleaned;
      setPlayerProfileIdentity(cleaned);
      dispatchBuddyAction(`setPlayerRoleBadge:${cleaned.roleBadge}`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
      const activeUid =
        hudRef.current.nearWalletId || playerUid || nep171Ledger.ownerNearAccount;
      if (activeUid) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: activeUid,
          displayName: playerDisplayName || 'CITIZEN',
          cerbuckBalance: hudRef.current.gold,
          cercoinBalance,
          respiteBalance,
          unlockedSkins: buildProfileUnlockedSkins(
            characterGender,
            ownedHouseStyleRef.current,
            null,
            cleaned,
          ),
        });
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      cercoinBalance,
      dispatchBuddyAction,
      nep171Ledger.ownerNearAccount,
      playerDisplayName,
      playerUid,
      respiteBalance,
    ],
  );

  const handleChangeGraphicsQuality = useCallback((nextPreset: GraphicsQualityPreset) => {
    const clean = writeStoredGraphicsQuality(nextPreset);
    setGraphicsQuality(clean);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(GRAPHICS_QUALITY_CHANGED_EVENT, { detail: { preset: clean } }),
      );
    }
  }, []);

  const handleUpdatePlayerPrivacySettings = useCallback(
    (patch: Partial<PlayerPrivacySettings>) => {
      const prev = playerPrivacySettingsRef.current;
      const cleaned = writeStoredPrivacySettings({
        ...prev,
        ...patch,
      });
      playerPrivacySettingsRef.current = cleaned;
      setPlayerPrivacySettings(cleaned);
      if (cleaned.apartmentVisits !== prev.apartmentVisits) {
        dispatchBuddyAction(
          `setSafezoneAccessMode:${mapApartmentVisitPermissionToSafezoneMode(cleaned.apartmentVisits)}`,
        );
        if (cleaned.apartmentVisits === 'friends') {
          for (const friend of playerSocialGraphRef.current.friends) {
            dispatchBuddyAction(`addSafezoneFriend:${friend.id}`);
          }
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PRIVACY_SETTINGS_UPDATED_EVENT));
      }
      const activeUid =
        hudRef.current.nearWalletId || playerUid || nep171Ledger.ownerNearAccount;
      if (activeUid) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: activeUid,
          displayName: playerDisplayName || 'CITIZEN',
          cerbuckBalance: hudRef.current.gold,
          cercoinBalance,
          respiteBalance,
          unlockedSkins: buildProfileUnlockedSkins(
            characterGender,
            ownedHouseStyleRef.current,
            null,
            undefined,
            cleaned,
          ),
        });
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      cercoinBalance,
      dispatchBuddyAction,
      nep171Ledger.ownerNearAccount,
      playerDisplayName,
      playerUid,
      respiteBalance,
    ],
  );

  const commitPlayerSocialGraph = useCallback(
    (nextGraph: PlayerSocialGraph) => {
      const cleaned = writeStoredSocialGraph(nextGraph);
      playerSocialGraphRef.current = cleaned;
      setPlayerSocialGraph(cleaned);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SOCIAL_GRAPH_UPDATED_EVENT));
      }
      const activeUid =
        hudRef.current.nearWalletId || playerUid || nep171Ledger.ownerNearAccount;
      if (activeUid) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: activeUid,
          displayName: playerDisplayName || 'CITIZEN',
          cerbuckBalance: hudRef.current.gold,
          cercoinBalance,
          respiteBalance,
          unlockedSkins: buildProfileUnlockedSkins(
            characterGender,
            ownedHouseStyleRef.current,
            null,
            undefined,
            undefined,
            cleaned,
          ),
        });
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      cercoinBalance,
      nep171Ledger.ownerNearAccount,
      playerDisplayName,
      playerUid,
      respiteBalance,
    ],
  );

  const handleSendFriendRequest = useCallback(
    async (target: {
      id?: string | number | null;
      nearAccountId?: string | null;
      name: string;
      allowFriendRequests?: boolean;
      roleBadge?: PlayerProfileIdentity['roleBadge'];
      buildingProject?: string;
    }): Promise<{ ok: boolean; reason?: string }> => {
      if (target.allowFriendRequests === false) {
        return { ok: false, reason: 'This player is not accepting friend requests.' };
      }
      const targetAccount = String(target.nearAccountId || target.id || '')
        .trim()
        .toLowerCase();
      if (targetAccount.length < 2) {
        return { ok: false, reason: 'This player needs a connected account to receive a friend request.' };
      }
      if (isPlayerBlocked(playerPrivacySettingsRef.current.blockedPlayers, targetAccount, target.name)) {
        return { ok: false, reason: 'Unblock this player before sending a friend request.' };
      }
      if (isFriendWith(playerSocialGraphRef.current, targetAccount, target.name)) {
        return { ok: true };
      }
      if (hasPendingOutgoingFriendRequest(playerSocialGraphRef.current, targetAccount, target.name)) {
        return { ok: true };
      }
      const senderAccount = (
        hudRef.current.nearWalletId ||
        playerUid ||
        nep171Ledger.ownerNearAccount ||
        ''
      )
        .trim()
        .toLowerCase();
      if (senderAccount.length < 2) {
        return { ok: false, reason: 'Sign in first so your friend request can be delivered.' };
      }
      if (senderAccount === targetAccount) {
        return { ok: false, reason: 'You cannot send a friend request to yourself.' };
      }
      const senderName = simplifyDisplayName(playerDisplayName || 'Buddy') || 'Buddy';
      const delivered = await createLetterForAccount({
        recipientAccount: targetAccount,
        kind: 'friend_request',
        title: `${senderName} wants to be friends`,
        payload: {
          senderName,
          senderAccount,
          body: `${senderName} would like to add you as a friend in ${CERRIA_CITY_NAME}. Accept to become friends and unlock private messages and apartment visits.`,
        },
      });
      if (!delivered) {
        return { ok: false, reason: 'Could not send the friend request right now. Please try again.' };
      }
      commitPlayerSocialGraph(
        addPendingOutgoingFriendRequest(playerSocialGraphRef.current, {
          id: targetAccount,
          name: target.name,
          roleBadge: target.roleBadge,
          buildingProject: target.buildingProject,
        }),
      );
      dispatchBuddyAction(
        `broadcastFriendSignal:${JSON.stringify({
          fromAccount: senderAccount,
          fromDisplayName: senderName,
          targetAccount,
          kind: 'friend_request',
          sentAtMs: Date.now(),
        })}`,
      );
      return { ok: true };
    },
    [commitPlayerSocialGraph, dispatchBuddyAction, nep171Ledger.ownerNearAccount, playerDisplayName, playerUid],
  );

  const handleAcceptFriendRequestLetter = useCallback(
    async (letter: CerriaLetter): Promise<boolean> => {
      const senderAccount = (letter.payload.senderAccount || '').trim().toLowerCase();
      if (senderAccount.length < 2) return false;
      const senderName = (letter.payload.senderName || senderAccount).trim();
      const nextGraph = addFriendEntry(playerSocialGraphRef.current, {
        id: senderAccount,
        name: senderName,
      });
      commitPlayerSocialGraph(nextGraph);
      dispatchBuddyAction(`addSafezoneFriend:${senderAccount}`);
      setLiveIncomingFriendSignals((prev) =>
        prev.filter((sig) => sig.senderAccount !== senderAccount),
      );
      setFloatingFriendRequestToast((prev) =>
        prev && prev.senderAccount === senderAccount ? null : prev,
      );

      const localAccount = (
        hudRef.current.nearWalletId ||
        playerUid ||
        nep171Ledger.ownerNearAccount ||
        ''
      )
        .trim()
        .toLowerCase();
      const localName = simplifyDisplayName(playerDisplayName || 'Buddy') || 'Buddy';
      if (localAccount.length >= 2 && localAccount !== senderAccount) {
        dispatchBuddyAction(
          `broadcastFriendSignal:${JSON.stringify({
            fromAccount: localAccount,
            fromDisplayName: localName,
            targetAccount: senderAccount,
            kind: 'friend_accepted',
            sentAtMs: Date.now(),
          })}`,
        );
        await createLetterForAccount({
          recipientAccount: senderAccount,
          kind: 'message',
          title: `${localName} accepted your friend request`,
          payload: {
            senderName: localName,
            senderAccount: localAccount,
            friendAcceptedByAccount: localAccount,
            friendAcceptedByName: localName,
            body: `${localName} accepted your friend request. You are now friends!`,
          },
        });
      }
      return true;
    },
    [
      commitPlayerSocialGraph,
      dispatchBuddyAction,
      nep171Ledger.ownerNearAccount,
      playerDisplayName,
      playerUid,
    ],
  );

  const handleRespondIncomingFriendRequest = useCallback(
    async (
      req: IncomingFriendRequestItem,
      decision: 'accepted' | 'declined',
    ): Promise<boolean> => {
      const senderAccount = req.senderAccount.trim().toLowerCase();
      if (senderAccount.length < 2) return false;
      setRespondingFriendRequestAccount(senderAccount);
      try {
        const localAccount = (
          hudRef.current.nearWalletId ||
          playerUid ||
          nep171Ledger.ownerNearAccount ||
          ''
        )
          .trim()
          .toLowerCase();

        let matchedLetter =
          req.letter ??
          inboxLettersRef.current.find(
            (l) =>
              l.kind === 'friend_request' &&
              (!l.decisionState || l.decisionState === 'pending') &&
              (l.payload.senderAccount || '').trim().toLowerCase() === senderAccount,
          ) ??
          null;

        if (!matchedLetter && localAccount.length >= 2) {
          const freshRows = await fetchLettersForAccount(localAccount, 50);
          setInboxLetters(freshRows);
          matchedLetter =
            freshRows.find(
              (l) =>
                l.kind === 'friend_request' &&
                (!l.decisionState || l.decisionState === 'pending') &&
                (l.payload.senderAccount || '').trim().toLowerCase() === senderAccount,
            ) ?? null;
        }

        if (decision === 'accepted') {
          const synthLetter: CerriaLetter = matchedLetter ?? {
            id: `live-${senderAccount}`,
            recipientAccount: localAccount,
            kind: 'friend_request',
            title: `${req.senderName} wants to be friends`,
            payload: {
              senderAccount,
              senderName: req.senderName,
              decisionState: 'pending',
            },
            isRead: false,
            txHash: null,
            decisionState: 'pending',
            createdAt: new Date(req.receivedAtMs || Date.now()).toISOString(),
          };
          const accepted = await handleAcceptFriendRequestLetter(synthLetter);
          if (!accepted) return false;
        }

        if (matchedLetter) {
          await updateLetterDecision(matchedLetter.id, decision, matchedLetter.payload);
          const updatedPayload = {
            ...matchedLetter.payload,
            decisionState: decision,
            decisionUpdatedAt: new Date().toISOString(),
          };
          setInboxLetters((prev) => {
            const next = prev.map((l) =>
              l.id === matchedLetter!.id
                ? { ...l, isRead: true, decisionState: decision, payload: updatedPayload }
                : l,
            );
            setUnreadLetterCount(
              next.filter((l) => !l.isRead && l.kind !== 'friend_request').length,
            );
            return next;
          });
        }

        setLiveIncomingFriendSignals((prev) =>
          prev.filter((sig) => sig.senderAccount !== senderAccount),
        );
        setFloatingFriendRequestToast((prev) =>
          prev && prev.senderAccount === senderAccount ? null : prev,
        );
        return true;
      } finally {
        setRespondingFriendRequestAccount(null);
      }
    },
    [
      handleAcceptFriendRequestLetter,
      nep171Ledger.ownerNearAccount,
      playerUid,
    ],
  );

  const handleRemoveFriend = useCallback(
    (targetIdOrName: string) => {
      const cleanKey = String(targetIdOrName || '').trim().toLowerCase();
      if (!cleanKey) return;
      commitPlayerSocialGraph(removeFriendEntry(playerSocialGraphRef.current, cleanKey));
      dispatchBuddyAction(`removeSafezoneFriend:${cleanKey}`);
    },
    [commitPlayerSocialGraph, dispatchBuddyAction],
  );

  const handleToggleFollowPlayer = useCallback(
    (target: {
      id?: string | number | null;
      nearAccountId?: string | null;
      name: string;
      roleBadge?: PlayerProfileIdentity['roleBadge'];
      buildingProject?: string;
    }) => {
      const targetId = String(target.nearAccountId || target.id || target.name || '')
        .trim()
        .toLowerCase();
      if (!targetId) return;
      if (isFollowingPlayer(playerSocialGraphRef.current, targetId, target.name)) {
        commitPlayerSocialGraph(removeFollowingEntry(playerSocialGraphRef.current, targetId));
      } else {
        commitPlayerSocialGraph(
          addFollowingEntry(playerSocialGraphRef.current, {
            id: targetId,
            name: target.name,
            roleBadge: target.roleBadge,
            buildingProject: target.buildingProject,
          }),
        );
      }
    },
    [commitPlayerSocialGraph],
  );

  const handleReconcileLettersForFriends = useCallback(
    (loadedLetters: ReadonlyArray<CerriaLetter>) => {
      if (!Array.isArray(loadedLetters)) return;
      setInboxLetters([...loadedLetters]);
      if (loadedLetters.length === 0) return;
      const { nextGraph, newlyAddedFriends } = reconcileAcceptedFriendLetters(
        playerSocialGraphRef.current,
        loadedLetters,
      );
      if (newlyAddedFriends.length > 0) {
        commitPlayerSocialGraph(nextGraph);
        for (const f of newlyAddedFriends) {
          dispatchBuddyAction(`addSafezoneFriend:${f.id}`);
        }
      }
    },
    [commitPlayerSocialGraph, dispatchBuddyAction],
  );

  const handleBlockPlayer = useCallback(
    (target: { id?: string | number | null; name: string }) => {
      const next = addBlockedPlayer(playerPrivacySettingsRef.current, target);
      if (next === playerPrivacySettingsRef.current) return;
      handleUpdatePlayerPrivacySettings({ blockedPlayers: next.blockedPlayers });
      const cleanId = String(target.id || target.name || '').trim().toLowerCase();
      if (cleanId) {
        dispatchBuddyAction(`removeSafezoneFriend:${cleanId}`);
        const cleanedSocial = removePendingOutgoingFriendRequest(
          removeFollowingEntry(removeFriendEntry(playerSocialGraphRef.current, cleanId), cleanId),
          cleanId,
        );
        commitPlayerSocialGraph(cleanedSocial);
      }
      setSelectedPrivateUser((prevSelected) => {
        if (!prevSelected) return prevSelected;
        return isPlayerBlocked(next.blockedPlayers, prevSelected.id, prevSelected.name)
          ? null
          : prevSelected;
      });
    },
    [commitPlayerSocialGraph, dispatchBuddyAction, handleUpdatePlayerPrivacySettings],
  );

  const handleUnblockPlayer = useCallback(
    (targetIdOrName: string) => {
      const next = removeBlockedPlayer(playerPrivacySettingsRef.current, targetIdOrName);
      handleUpdatePlayerPrivacySettings({ blockedPlayers: next.blockedPlayers });
    },
    [handleUpdatePlayerPrivacySettings],
  );

  const handleProvisionSubWalletAndShowWelcome = useCallback(
    async (options?: { autoFromDisplayName?: boolean; displayNameOverride?: string }) => {
      soundEngine.playUiClick();
      setWalletConnectError(null);
      const isAutoProvision = Boolean(options?.autoFromDisplayName);
      const rawCandidateName = (options?.displayNameOverride ?? playerDisplayName).trim();
      const formatEval = validateUsernameFormat(rawCandidateName);
      if (!formatEval.valid) {
        setWalletConnectError(
          formatEval.reason ||
            `Username must be ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} characters.`,
        );
        return;
      }
      const cleanCitizenName = formatEval.cleaned;
      const activeEmail = connectedGoogleEmail.trim().toLowerCase();

      let cleanHandle = subWalletHandleDraft
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, MAX_USERNAME_LENGTH);

      if (!isAutoProvision) {
        const handleEval = validateUsernameFormat(cleanHandle);
        if (!handleEval.valid) {
          setWalletConnectError(
            handleEval.reason ||
              `Wallet username must be ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} characters.`,
          );
          return;
        }
        const activeAccount =
          connectedExternalWalletId || privySolanaWalletAddress || playerUid || '';
        const uniquenessCheck = await checkUsernameAvailabilityInSupabase(
          cleanHandle,
          activeAccount,
        );
        if (!uniquenessCheck.available) {
          setWalletConnectError(
            uniquenessCheck.reason || 'This username is already registered. Please choose another.',
          );
          return;
        }
      }

      if (isAutoProvision) {
        setSubWalletHandleDraft('');
      }
      setOnboardingStep('provisioning_subwallet');
      setOnboardingLoadingProgress(25);
      setSubWalletProvisionStageLabel('Setting up your Solana citizen wallet...');

      let resolvedSolanaWallet =
        privySolanaWalletAddress && isValidSolanaAddress(privySolanaWalletAddress)
          ? privySolanaWalletAddress
          : '';

      if (!resolvedSolanaWallet && privyAuthenticated) {
        try {
          setOnboardingLoadingProgress(55);
          resolvedSolanaWallet = await createPrivySolanaWallet();
        } catch {
          // Fallback to opening SolanaWalletModal if Privy embedded wallet is not configured in local dev
        }
      }

      if (!resolvedSolanaWallet) {
        soundEngine.playHit();
        setOnboardingStep('auth_choice');
        setIsNearWalletSelectorOpen(true);
        setWalletConnectError(
          'Connect Phantom or Solflare, or configure Privy Google Embedded Wallet to continue.',
        );
        return;
      }

      const walletId = normalizeSolanaAddress(resolvedSolanaWallet);
      pendingPostClaimFloorRef.current = null;
      setOnboardingLoadingProgress(85);
      setSubWalletProvisionStageLabel('Loading Central Plaza...');

      const solBalances = await fetchSolanaBalances(walletId, {
        cluster: walletClusterChoice,
      }).catch(() => null);
      // Preserve last-known SOL/USDC on transient RPC error for the same wallet
      if (solBalances) {
        const resolvedInitialSol = Number(solBalances.sol.toFixed(4));
        const resolvedInitialUsdc = Number(solBalances.usdc.toFixed(2));
        lastBalanceWalletRef.current = walletId;
        nearTestnetBalanceRef.current = resolvedInitialSol;
        setNearTestnetBalance(resolvedInitialSol);
        setUsdcBalance(resolvedInitialUsdc);
      } else if (lastBalanceWalletRef.current !== walletId) {
        lastBalanceWalletRef.current = walletId;
        nearTestnetBalanceRef.current = 0;
        setNearTestnetBalance(0);
        setUsdcBalance(0);
      }
      setActiveWalletSource('privy_embedded');
      // Mark unhydrated until authoritative Supabase RESPITE resolves so localStorage is never clobbered to 0
      respiteHydratedForWalletRef.current = '';
      setCercoinBalance(0);
      setHasHouseOwnership(false);
      setOwnedHouseStyle(null);
      setIsOnChainHouseStyleLocked(false);

      setPlayerUid(walletId);
      setWalletConnectInput(walletId);
      persistWalletProfileLocally(walletId, cleanCitizenName, characterGender, activeEmail);
      dispatchBuddyAction(`nearSyncWalletSession:${walletId}:0:`);
      dispatchBuddyAction(`setCharacterGender:${characterGender}`);
      dispatchBuddyAction(`setPlayerDisplayName:${cleanCitizenName}`);
      setHud((prev) => ({
        ...prev,
        nearWalletConnected: true,
        nearWalletId: walletId,
        nearHasGamepassNft: false,
        nearGamepassTokenId: null,
      }));

      void Promise.all([
        fetchOrCreatePlayerProfile({
          nearAccountId: walletId,
          displayName: cleanCitizenName,
          authMode: 'social_invisible',
          email: activeEmail || undefined,
        }),
        fetchAuthoritativePlayerRespiteFromSupabase(walletId),
      ]).then(([profile, authoritativeRespite]) => {
        let cachedWalletRespite = 0;
        try {
          const rawCached = window.localStorage.getItem(`cerria_wallet_respite_v1:${walletId}`);
          const parsedCached = Number(rawCached);
          if (Number.isFinite(parsedCached) && parsedCached > 0) {
            cachedWalletRespite = parsedCached;
          }
        } catch {
          // ignore storage failures
        }
        const remoteRespite =
          authoritativeRespite !== null
            ? authoritativeRespite
            : profile
              ? Number(profile.respite_balance ?? 0) || 0
              : null;
        const baseRespite =
          remoteRespite !== null ? Math.max(remoteRespite, cachedWalletRespite) : cachedWalletRespite;
        const hydratedRespite = Math.max(
          0,
          Math.round((baseRespite + readCasinoRespiteDelta(walletId)) * 100) / 100,
        );
        respiteHydratedForWalletRef.current = walletId;
        respiteBalanceRef.current = hydratedRespite;
        setRespiteBalance(hydratedRespite);

        if (profile) {
          setSupabaseConnected(true);
          setCercoinBalance(profile.cercoin_balance);
          restoreCerbuckFromProfile(profile.cerbuck_balance);
          void loadSavedHouseInterior(walletId, profile.owned_token_ids ?? []);
          void syncPlayerBalancesToSupabase({
            nearAccountId: walletId,
            displayName: cleanCitizenName,
            cerbuckBalance: profile.cerbuck_balance,
            cercoinBalance: profile.cercoin_balance,
            respiteBalance: hydratedRespite,
            unlockedSkins: buildProfileUnlockedSkins(
              characterGender,
              ownedHouseStyleRef.current,
              profile.unlocked_skins,
            ),
          });
        }
      });

      setOnboardingLoadingProgress(100);
      soundEngine.playPickup();
      const skipOnboardingUrl =
        hasExplicitWeatherQueryOverrides() ||
        (typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('skipOnboarding') === '1');
      if (skipOnboardingUrl) {
        pendingSoloTutorialRef.current = false;
        setIsSoloTutorialSession(false);
        setTutorialStage('none');
        markJoinedLiveWorld(walletId.toLowerCase());
        if (!hasExplicitWeatherQueryOverrides()) {
          syncWeatherToLiveWorldClock();
        }
      } else {
        pendingSoloTutorialRef.current = true;
        setIsSoloTutorialSession(true);
        visitedHanaInSoloTutorialRef.current = false;
        if (!hasExplicitWeatherQueryOverrides()) {
          lockWeatherForSoloTutorial();
        }
      }
      setOnboardingStep('completed');
      setGameState('playing');
      if (!skipOnboardingUrl) {
        if (!hasCompletedHanaOnboardingTour(walletId.toLowerCase())) {
          setHanaTourPhase('welcome');
          setHanaTourStepIdx(0);
        } else {
          setTutorialStage('go_to_hana');
        }
      }
    },
    [
      buildProfileUnlockedSkins,
      characterGender,
      connectedExternalWalletId,
      connectedGoogleEmail,
      createPrivySolanaWallet,
      dispatchBuddyAction,
      persistWalletProfileLocally,
      playerDisplayName,
      playerUid,
      privyAuthenticated,
      privySolanaWalletAddress,
      subWalletHandleDraft,
      walletClusterChoice,
    ],
  );

  const handleConfirmGuestCharacterAndEnterLobby = useCallback(async () => {
    soundEngine.playUiClick();
    setWalletConnectError(null);
    const candidateName = playerDisplayName.trim();
    const formatCheck = validateUsernameFormat(candidateName);
    if (!formatCheck.valid) {
      soundEngine.playHit();
      setWalletConnectError(
        formatCheck.reason ||
          `Username harus terdiri dari ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} huruf.`,
      );
      return;
    }

    const activeAccount =
      connectedExternalWalletId || privySolanaWalletAddress || playerUid || '';
    const availability = await checkUsernameAvailabilityInSupabase(
      formatCheck.cleaned,
      activeAccount,
    );
    if (!availability.available) {
      soundEngine.playHit();
      setWalletConnectError(
        availability.reason || 'This username is already taken. Please choose another.',
      );
      return;
    }

    const cleanGuestName = availability.cleaned;
    setPlayerDisplayName(cleanGuestName);
    setWalletUsernameDraft(cleanGuestName);

    // New External Wallet User: already connected wallet, save chosen avatar & enter plaza!
    if (onboardingAuthMode === 'wallet' && connectedExternalWalletId) {
      persistWalletProfileLocally(
        connectedExternalWalletId,
        cleanGuestName,
        characterGender,
        connectedGoogleEmail,
      );
      dispatchBuddyAction(`setCharacterGender:${characterGender}`);
      dispatchBuddyAction(`setPlayerDisplayName:${cleanGuestName}`);
      void syncPlayerBalancesToSupabase({
        nearAccountId: connectedExternalWalletId,
        displayName: cleanGuestName,
        cerbuckBalance: hudRef.current.gold,
        cercoinBalance,
        respiteBalance,
        unlockedSkins: buildProfileUnlockedSkins(characterGender, ownedHouseStyleRef.current),
      });
      setOnboardingLoadingProgress(10);
      setOnboardingStep('entering_lobby');
      return;
    }

    // Google Login Flow: automatically activate Privy Embedded Solana Wallet behind the scenes
    if (onboardingAuthMode === 'wallet') {
      void handleProvisionSubWalletAndShowWelcome({
        autoFromDisplayName: true,
        displayNameOverride: cleanGuestName,
      });
      return;
    }

    // Play as Guest Flow: Enter Central Plaza without registration (Exchange / Purchases / Mint gated)
    setPlayerUid('');
    const guestRespite = Math.max(0, readCasinoRespiteDelta('guest'));
    respiteBalanceRef.current = guestRespite;
    setRespiteBalance(guestRespite);
    setCercoinBalance(0);
    setNearTestnetBalance(0);
    setHasHouseOwnership(false);
    setOwnedHouseStyle(null);
    setIsOnChainHouseStyleLocked(false);
    setHanaWelcomeNearClaimed(false);
    setTutorialStage('none');
    pendingSoloTutorialRef.current = false;
    setIsSoloTutorialSession(false);
    visitedHanaInSoloTutorialRef.current = false;
    if (!hasExplicitWeatherQueryOverrides()) {
      syncWeatherToLiveWorldClock();
    }
    setOnboardingAuthMode('guest');
    setOnboardingLoadingProgress(10);
    setOnboardingStep('entering_lobby');
    dispatchBuddyAction('nearDisconnectSession');
    dispatchBuddyAction(`adjustPlayerCerbuck:${-Math.max(0, hudRef.current.gold)}`);
    dispatchBuddyAction(`setCharacterGender:${characterGender}`);
    dispatchBuddyAction(`setPlayerDisplayName:${cleanGuestName}`);
    setHud((prev) => ({
      ...prev,
      gold: 0,
      nearWalletConnected: false,
      nearWalletId: null,
      nearHasGamepassNft: false,
      nearGamepassTokenId: null,
    }));
  }, [
    buildProfileUnlockedSkins,
    characterGender,
    connectedExternalWalletId,
    connectedGoogleEmail,
    cercoinBalance,
    dispatchBuddyAction,
    handleProvisionSubWalletAndShowWelcome,
    onboardingAuthMode,
    persistWalletProfileLocally,
    playerDisplayName,
    playerUid,
    privySolanaWalletAddress,
    respiteBalance,
  ]);

  const handleClaimHanaWelcomeNear = useCallback(async () => {
    const actorAccount = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
    if (!actorAccount) {
      return {
        ok: false,
        txHash: '',
        explorerUrl: '',
        amountNear: 0,
        error: 'Please sign in first to claim your starter pack.',
      };
    }

    // Free In-Game Welcome Gift (0 SOL required, 0 SOL subsidized — prevents Mainnet Google-login failures & botfarm SOL drain).
    const claimMarkerKey = `bb_hana_tester_pass_claimed_v2:${actorAccount}`;
    try {
      if (window.localStorage.getItem(claimMarkerKey) === '1') {
        setHanaWelcomeNearClaimed(true);
        return {
          ok: true,
          txHash: '',
          explorerUrl: '',
          amountNear: 0,
          amountCerbuck: 0,
          amountCercoin: 0,
        };
      }
      window.localStorage.setItem(claimMarkerKey, '1');
    } catch {
      // ignore storage failures
    }
    setHanaWelcomeNearClaimed(true);

    const nextOwnedTokensWithPass = ownedMerchantItemIdsRef.current.includes(
      CERRIA_TESTER_WELCOME_PASS_ITEM_ID,
    )
      ? ownedMerchantItemIdsRef.current
      : [...ownedMerchantItemIdsRef.current, CERRIA_TESTER_WELCOME_PASS_ITEM_ID];
    ownedMerchantItemIdsRef.current = nextOwnedTokensWithPass;
    setOwnedMerchantItemIds(nextOwnedTokensWithPass);

    // Free Cerria Citizen Welcome Gift: +500 CerBucks + 150 CerCoins (in-game only, 1x per wallet).
    const starterCerbuck = 500;
    const starterCercoin = 150;
    const prevCerbuck = Math.max(0, Math.floor(hudRef.current.gold || 0));
    const nextCerbuck = prevCerbuck + starterCerbuck;
    restoreCerbuckFromProfile(nextCerbuck);

    const nextCercoin = cercoinBalanceRef.current + starterCercoin;
    cercoinBalanceRef.current = nextCercoin;
    setCercoinBalance(nextCercoin);

    void syncPlayerBalancesToSupabase({
      nearAccountId: actorAccount,
      cerbuckBalance: nextCerbuck,
      cercoinBalance: nextCercoin,
      respiteBalance: respiteBalanceRef.current,
      ownedTokenIds: nextOwnedTokensWithPass,
    });

    return {
      ok: true,
      txHash: '',
      explorerUrl: '',
      amountNear: 0,
      amountCerbuck: starterCerbuck,
      amountCercoin: starterCercoin,
    };
  }, [playerUid, restoreCerbuckFromProfile]);

  // Starter-seed repair (30 Nov 2026): the on-chain Hana claim is
  // permanent, but its off-chain seed (+100 CerBucks, +20 CerCoins) is
  // credited in the browser at claim time and could be lost (session
  // closed mid-claim, balances later overwritten by an empty sync).
  // When the chain VERIFIES an account as already claimed yet neither
  // the original claim log nor a repair log exists for it, credit the
  // seed exactly once and record the repair in the market log.
  const starterSeedRepairAccountRef = useRef<string>('');
  useEffect(() => {
    if (!hanaWelcomeNearClaimed) return;
    const account = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
    if (!account) return;
    if (starterSeedRepairAccountRef.current === account) return;
    const markerKey = `bb_starter_seed_repair_v1:${account}`;
    try {
      if (window.localStorage.getItem(markerKey)) {
        starterSeedRepairAccountRef.current = account;
        return;
      }
    } catch {
      /* storage unavailable — the market log check below still gates */
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        const rows = await fetchMarketTransactionsFromSupabase(account, 50).catch(
          () => null,
        );
        if (cancelled || rows === null) return;
        if ((hudRef.current.nearWalletId || '').trim().toLowerCase() !== account) return;
        starterSeedRepairAccountRef.current = account;
        const alreadySeeded = rows.some(
          (tx) =>
            (tx.action_type === 'claim_tester_welcome_pass' &&
              Number(tx.amount || 0) > 0 &&
              Boolean(tx.near_tx_hash)) ||
            tx.action_type === 'claim_starter_pack' ||
            tx.action_type === 'starter_seed_repair' ||
            tx.action_type === 'claim_starter_near',
        );
        try {
          window.localStorage.setItem(markerKey, '1');
        } catch {
          /* ignore — the repair log in the market table is the durable gate */
        }
        if (alreadySeeded) return;
        const starterCerbuck = 100;
        const starterCercoin = 20;
        dispatchBuddyAction(`adjustPlayerCerbuck:${starterCerbuck}`);
        setHud((prev) => ({ ...prev, gold: prev.gold + starterCerbuck }));
        setCercoinBalance((prev) => prev + starterCercoin);
        void syncPlayerBalancesToSupabase({
          nearAccountId: account,
          cerbuckBalance: hudRef.current.gold + starterCerbuck,
          cercoinBalance: cercoinBalanceRef.current + starterCercoin,
          respiteBalance: respiteBalanceRef.current,
        });
        void logMarketTransactionToSupabase({
          merchant_id: 'lobby_cafe',
          actor_near_account: account,
          action_type: 'starter_seed_repair',
          item_id: 'hana_welcome_seed_repair',
          currency: 'CERCOIN',
          amount: starterCercoin,
          unit_price: 1,
          reasoning_summary:
            'Starter seed repair: on-chain claim verified but the +100 CerBucks + 20 CerCoins seed was never recorded; credited once.',
        });
      })();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hanaWelcomeNearClaimed, playerUid]);

  useEffect(() => {
    if (onboardingStep !== 'entering_lobby') return;
    const interval = window.setInterval(() => {
      setOnboardingLoadingProgress((prev) => {
        const next = Math.min(100, prev + 18);
        return next;
      });
    }, 180);
    const doneTimer = window.setTimeout(() => {
      setOnboardingLoadingProgress(100);
      setOnboardingStep('completed');
      const tourAcct = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
      if (
        onboardingAuthModeRef.current === 'wallet' &&
        tourAcct &&
        pendingSoloTutorialRef.current
      ) {
        setIsSoloTutorialSession(true);
        visitedHanaInSoloTutorialRef.current = false;
        if (!hasExplicitWeatherQueryOverrides()) {
          lockWeatherForSoloTutorial();
        }
        if (!hasCompletedHanaOnboardingTour(tourAcct) && !hanaWelcomeNearClaimedRef.current) {
          setHanaTourPhase('welcome');
          setHanaTourStepIdx(0);
        } else {
          setTutorialStage('go_to_hana');
        }
      } else {
        if (tourAcct) {
          markJoinedLiveWorld(tourAcct);
        }
        setIsSoloTutorialSession(false);
        setTutorialStage('none');
        if (!hasExplicitWeatherQueryOverrides()) {
          syncWeatherToLiveWorldClock();
        }
      }
    }, 1150);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(doneTimer);
    };
  }, [onboardingStep]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('sync-kiosk-ui', { detail: { isOpen: isKioskModalOpen } }),
    );
    if (!isKioskModalOpen && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [isKioskModalOpen]);

  const wasNearKioskRef = useRef<boolean>(false);
  useEffect(() => {
    if (wasNearKioskRef.current && !hud.isNearKiosk && isKioskModalOpen) {
      setIsKioskModalOpen(false);
      window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
    }
    wasNearKioskRef.current = hud.isNearKiosk;
  }, [isKioskModalOpen, hud.isNearKiosk]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPreloadComplete) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      if (cityViewActive) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          exitCityViewMode();
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectCityViewTarget(getAdjacentCityViewDistrictId(cityViewTarget, -1));
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectCityViewTarget(getAdjacentCityViewDistrictId(cityViewTarget, 1));
        }
        return;
      }
      if (activeTeleportKioskModal !== 'none') {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
        }
        return;
      }
      if (isDexModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setIsDexModalOpen(false);
        }
        return;
      }
      if (activeSpecialModal !== 'none') {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setActiveSpecialModal('none');
        }
        return;
      }
      if (isCitizenDialogueOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setIsCitizenDialogueOpen(false);
        }
        return;
      }
      if (isSmartphoneOsOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (activeSmartphoneApp !== 'home') {
            handleSmartphoneHome();
          } else {
            closeSmartphone();
          }
        }
        return;
      }
      if (isProfileModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setIsProfileModalOpen(false);
          setProfileTargetUser(null);
          window.dispatchEvent(new CustomEvent('clear-character-selection'));
        }
        return;
      }
      if (isSocialChatModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setIsSocialChatModalOpen(false);
        }
        return;
      }
      if (isKioskModalOpen) {
        if (e.code === 'Escape' || e.code === 'KeyB') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setIsKioskModalOpen(false);
          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
        }
        return;
      }

      if (selectedTargetUser && !isProfileModalOpen && !isSocialChatModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setSelectedTargetUser(null);
          setIsTargetMenuExpanded(false);
          window.dispatchEvent(new CustomEvent('clear-character-selection'));
          return;
        }
      }

      if (gameState === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartGame(false);
        return;
      }

      if (e.code === 'KeyT') {
        e.preventDefault();
        soundEngine.playUiClick();
        openSmartphoneApp('messages', { toggleIfActive: true });
        return;
      }

      if (e.code === 'KeyM') {
        handleToggleAudio();
      } else if (e.code === 'KeyL') {
        handleCycleLighting();
      } else if (e.code === 'KeyC') {
        handleToggleFovMode();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    isPreloadComplete,
    gameState,
    activeSpecialModal,
    isDexModalOpen,
    isCitizenDialogueOpen,
    isSmartphoneOsOpen,
    activeSmartphoneApp,
    handleSmartphoneHome,
    closeSmartphone,
    openSmartphoneApp,
    isProfileModalOpen,
    isSocialChatModalOpen,
    isKioskModalOpen,
    dispatchBuddyAction,
    handleStartGame,
    handleToggleAudio,
    handleCycleLighting,
    handleToggleFovMode,
    cityViewActive,
    cityViewTarget,
    exitCityViewMode,
    selectCityViewTarget,
  ]);

  const playerRadarDot = hud.radarDots.find((d) => d.kind === 'player');
  const rawWaterZone = isInsideHiddenForest
    ? detectHiddenForestFishingWater(
        playerRadarDot?.x ?? -999,
        playerRadarDot?.z ?? -999,
      )
    : detectNearbyFishingWaterZone(
        playerRadarDot?.x ?? -999,
        playerRadarDot?.z ?? -999,
      );
  const isJoranEquipped = hud.equippedWeapon === 'Joran Fishing';
  const nearbyWaterZone =
    hud.worldMode === 'warzone' || !playerRadarDot
      ? { ...rawWaterZone, canFish: false, zoneId: null, zoneLabel: null }
      : rawWaterZone;
  const canCastWithEquippedRod = nearbyWaterZone.canFish && isJoranEquipped;

  // Hana & Kai chat completion: opening Hana or Kai merchant chat counts as
  // having met them today and completes the corresponding daily mission.
  useEffect(() => {
    if (activeSpecialModal === 'npc_merchant' && merchantLocation === 'lobby_cafe') {
      completeDailyMission('meet_hana');
    }
    if (activeSpecialModal === 'npc_merchant' && merchantLocation === 'beach_house') {
      completeDailyMission('meet_kai');
      if (!kaiPhoneState.met) {
        setKaiSessionIsFirstMeet(true);
        persistKaiPhoneState({ ...kaiPhoneState, met: true });
        setKaiIncomingCall('idle');
        soundEngine.stopPhoneRing();
      }
    } else if (activeSpecialModal !== 'npc_merchant') {
      setKaiSessionIsFirstMeet(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpecialModal, merchantLocation, kaiPhoneState.met, completeDailyMission]);

  // Kai phone: once the player first catches a fish, Kai calls — with a first-time
  // Hana-referral intro if they haven't met yet, or a friendly "looks like you're
  // fishing, bring your catch to me" call if they already met Kai at Harbor.
  useEffect(() => {
    if (kaiPhoneState.called || kaiIncomingCall !== 'idle') return;
    if (gameState !== 'playing' || onboardingStep !== 'completed') return;
    if (hud.worldMode === 'warzone') return;
    if (caughtFishBucket.length === 0) return;
    if (
      activeSpecialModal !== 'none' ||
      isCitizenDialogueOpen ||
      isSocialChatModalOpen ||
      isKioskModalOpen ||
      isGrandCasinoModalOpen
    ) {
      return;
    }
    if (lastCaughtFishToast) return;
    persistKaiPhoneState({ ...kaiPhoneState, called: true });
    setKaiIncomingCall('ringing');
    soundEngine.playPhoneRing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    kaiPhoneState,
    kaiIncomingCall,
    gameState,
    onboardingStep,
    hud.worldMode,
    caughtFishBucket.length,
    activeSpecialModal,
    isSocialChatModalOpen,
    isKioskModalOpen,
    isGrandCasinoModalOpen,
    lastCaughtFishToast,
  ]);

  const fishingCastTimersRef = useRef<number[]>([]);
  const lastCastLaunchAtRef = useRef<number>(0);
  const requireManualRecastReleaseRef = useRef<boolean>(false);
  const recastLockedUntilMsRef = useRef<number>(0);
  const clearFishingCastTimers = useCallback(() => {
    for (const tid of fishingCastTimersRef.current) {
      window.clearTimeout(tid);
    }
    fishingCastTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearFishingCastTimers();
    };
  }, [clearFishingCastTimers]);

  // Auto-reset fishing minigame if entering warzone or explicitly unequipping fishing rod mid-cast
  useEffect(() => {
    if ((hud.worldMode === 'warzone' || !isJoranEquipped) && fishingPhase !== 'idle') {
      clearFishingCastTimers();
      setIsChargingCast(false);
      setIsHoldingReel(false);
      setFishingMinigame(null);
      setFishingHintMessage(null);
      setFishingPhase('idle');
    } else if (!canCastWithEquippedRod && fishingPhase === 'idle' && fishingHintMessage) {
      setFishingHintMessage(null);
    }
  }, [
    hud.worldMode,
    isJoranEquipped,
    canCastWithEquippedRod,
    fishingPhase,
    fishingHintMessage,
    clearFishingCastTimers,
  ]);

  // Reset active fishing cast cleanly whenever entering/leaving Hidden Forest Hollow
  useEffect(() => {
    clearFishingCastTimers();
    setIsChargingCast(false);
    setIsHoldingReel(false);
    setFishingMinigame(null);
    setFishingHintMessage(null);
    setFishingPhase('idle');
  }, [isInsideHiddenForest, clearFishingCastTimers]);

  // P0 + P1 Supabase persistence sync listeners (profile photo, bio, privacy, friends, XP, loadout)
  useEffect(() => {
    const activeWallet = hud.nearWalletId;
    if (!activeWallet || !hud.nearWalletConnected) return;
    return attachPlayerPersistenceSyncListeners(activeWallet);
  }, [hud.nearWalletId, hud.nearWalletConnected]);

  // Sync Shoreline 3D Bobber, 48-Seg Catenary Line, Progressive Rod Bend & Spinning Reel with CerriaArena
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('shoreline-fishing-sync', {
        detail: {
          phase: fishingPhase,
          castPower: fishingCastPower,
          tension: fishingMinigame?.tension ?? (fishingPhase === 'bite' ? 0.82 : 0.2),
          isSurging: fishingMinigame?.isSurging ?? false,
          isReeling: isHoldingReel && fishingPhase === 'fighting',
          rodBend: fishingMinigame?.rodBend ?? (fishingPhase === 'bite' ? 0.62 : 0),
          reelAngle: fishingMinigame?.reelAngle ?? 0,
          zoneId: nearbyWaterZone.zoneId ?? 'east_beach',
          distanceM:
            fishingMinigame?.distanceM ??
            fishingBiteSchedule?.castDistanceM ??
            9.5 + fishingCastPower * 16.5,
          speciesId:
            fishingMinigame?.species.speciesId ??
            fishingBiteSchedule?.species.speciesId ??
            'golden_harbor_tuna',
          speciesColorHex:
            fishingMinigame?.species.colorHex ??
            fishingBiteSchedule?.species.colorHex ??
            '#38bdf8',
        },
      }),
    );
  }, [
    fishingPhase,
    fishingCastPower,
    fishingMinigame,
    fishingBiteSchedule,
    isHoldingReel,
    nearbyWaterZone.zoneId,
  ]);

  // Shoreline Hold-to-Charge Cast Power Loop (0..100% over 1.1s)
  useEffect(() => {
    if (!isChargingCast || fishingPhase !== 'charging') return;
    let power = 0.18;
    setFishingCastPower(power);
    const id = window.setInterval(() => {
      power = Math.min(1.0, Number((power + 0.045).toFixed(2)));
      setFishingCastPower(power);
    }, 50);
    return () => window.clearInterval(id);
  }, [isChargingCast, fishingPhase]);

  // Shoreline Line-Tension + Stamina + Periodic Surge 60FPS Minigame Loop
  useEffect(() => {
    if (fishingPhase !== 'fighting') return;
    const id = window.setInterval(() => {
      setFishingMinigame((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        return stepShorelineMinigame(prev, 0.05, isHoldingReel);
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [fishingPhase, isHoldingReel]);

  // Resolve Shoreline Minigame Outcome ('caught' | 'snapped' | 'escaped')
  useEffect(() => {
    if (fishingPhase !== 'fighting' || !fishingMinigame || fishingMinigame.status === 'active') {
      return;
    }
    const pDot = hudRef.current.radarDots.find((d) => d.kind === 'player');
    const waterCheck = isInsideHiddenForestRef.current
      ? detectHiddenForestFishingWater(pDot?.x ?? 0, pDot?.z ?? 0)
      : detectNearbyFishingWaterZone(pDot?.x ?? 0, pDot?.z ?? 0);
    const activeZone = waterCheck.zoneId ?? (isInsideHiddenForestRef.current ? 'forest_lake' : 'east_beach');
    const actorAccount =
      hudRef.current.nearWalletId || nep171Ledger.ownerNearAccount || playerDisplayName || 'guest';

    if (fishingMinigame.status === 'caught') {
      soundEngine.playPowerCore();
      const caught = rollRandomCaughtFish({
        waterZone: activeZone,
        caughtByAccount: actorAccount,
        lightingPreset,
        castPower: fishingMinigame.castPower,
        specificSpecies: fishingMinigame.species,
      });
      setCaughtFishBucket((prev) => [caught, ...prev].slice(0, 20));
      completeDailyMission('go_fishing');
      // Flexible Harbor Seafood Supply integration: catching a fish counts as a supply pack + Fresh Catch Bonus!
      const harborFishRes = recordHarborFreshFishCatch(activeCitizenJobRef.current);
      if (harborFishRes.counted) {
        activeCitizenJobRef.current = harborFishRes.nextState;
        setActiveCitizenJob(harborFishRes.nextState);
      }
      setFishingHintMessage(null);
      window.dispatchEvent(
        new CustomEvent('shoreline-fishing-landed', {
          detail: {
            speciesId: caught.speciesId,
            colorHex: caught.colorHex,
            weightKg: caught.weightKg,
          },
        }),
      );
      window.setTimeout(() => {
        setLastCaughtFishToast(caught);
      }, 540);
    } else {
      soundEngine.playHit();
      setFishingHintMessage(
        fishingMinigame.statusReason ||
          'The fish broke free! Keep tension inside the Green Band (30%-85%).',
      );
    }
    // Require a fresh manual [E] press to cast again — never auto-recast after landing or losing a fish
    requireManualRecastReleaseRef.current = true;
    recastLockedUntilMsRef.current = performance.now() + FISHING_MANUAL_RECAST_COOLDOWN_MS;
    setIsChargingCast(false);
    setIsHoldingReel(false);
    setFishingMinigame(null);
    setFishingPhase('idle');
  }, [
    fishingPhase,
    fishingMinigame,
    lightingPreset,
    nep171Ledger.ownerNearAccount,
    completeDailyMission,
  ]);

  const ensureFishingRodEquipped = useCallback(() => {
    if (hudRef.current.equippedWeapon !== 'Joran Fishing') {
      dispatchBuddyAction('qcEquipWeapon:fishing_rod');
      hudRef.current = { ...hudRef.current, equippedWeapon: 'Joran Fishing' };
      setHud((prev) => ({ ...prev, equippedWeapon: 'Joran Fishing' }));
    }
  }, [dispatchBuddyAction]);

  const launchShorelineCast = useCallback(
    (powerToUse: number) => {
      if (hudRef.current.worldMode === 'warzone') return;
      if (caughtFishBucket.length >= 20) return;
      // One physical press fires pointerup (release) AND click (trigger) for the
      // same gesture; the click closure still sees phase 'charging' and would
      // launch a second time, doubling the cast sound. Ignore re-entry <600ms.
      const launchNow = performance.now();
      if (launchNow - lastCastLaunchAtRef.current < 600) return;
      lastCastLaunchAtRef.current = launchNow;
      ensureFishingRodEquipped();
      clearFishingCastTimers();

      const pDot = hudRef.current.radarDots.find((d) => d.kind === 'player');
      const waterCheck = isInsideHiddenForestRef.current
        ? detectHiddenForestFishingWater(pDot?.x ?? 0, pDot?.z ?? 0)
        : detectNearbyFishingWaterZone(pDot?.x ?? 0, pDot?.z ?? 0);
      const activeZone =
        waterCheck.zoneId ?? (isInsideHiddenForestRef.current ? 'forest_lake' : 'east_beach');

      soundEngine.playPickup();
      const clampedPower = Math.max(0.2, Math.min(1.0, powerToUse));
      setFishingCastPower(clampedPower);
      const schedule = createShorelineBiteSchedule({
        waterZone: activeZone,
        lightingPreset,
        castPower: clampedPower,
      });
      setFishingBiteSchedule(schedule);
      setFishingHintMessage(null);
      setLastCaughtFishToast(null);
      setIsChargingCast(false);
      setFishingPhase('casting');

      const castFlightMs = Math.round((0.82 + clampedPower * 0.24) * 1000);
      const firstNibbleDelayMs = castFlightMs + Math.round(schedule.initialWaitSec * 1000);
      const nibbleStepMs = Math.round(schedule.nibbleIntervalSec * 1000);
      const plungeDelayMs = firstNibbleDelayMs + schedule.nibblesTotal * nibbleStepMs;
      const expireDelayMs = plungeDelayMs + Math.round(schedule.strikeWindowSec * 1000);

      const scheduledTimers: number[] = [];

      // Stage 1: 2..4 Preliminary Nibbles spaced naturally after calm floating wait
      for (let ni = 0; ni < schedule.nibblesTotal; ni++) {
        const nibbleAtMs = firstNibbleDelayMs + ni * nibbleStepMs;
        const tn = window.setTimeout(() => {
          setFishingPhase((curr) => {
            if (curr !== 'casting' && curr !== 'nibble') return curr;
            soundEngine.playUiClick();
            window.dispatchEvent(
              new CustomEvent('shoreline-fishing-sync', {
                detail: { nibblePulse: 1.0 },
              }),
            );
            return 'nibble';
          });
        }, nibbleAtMs);
        scheduledTimers.push(tn);
      }

      // Stage 2: Deep Bobber Plunge ('bite' / Take) after scheduled nibbles
      const tPlunge = window.setTimeout(() => {
        setFishingPhase((curr) => {
          if (curr !== 'casting' && curr !== 'nibble') return curr;
          soundEngine.playPickup();
          setFishingHintMessage(null);
          return 'bite';
        });
      }, plungeDelayMs);
      scheduledTimers.push(tPlunge);

      // Stage 3: Missed strike window auto-reset
      const tExpire = window.setTimeout(() => {
        setFishingPhase((curr) => {
          if (curr !== 'bite') return curr;
          setFishingHintMessage('Missed the bite. Press [E] to cast again.');
          return 'idle';
        });
      }, expireDelayMs);
      scheduledTimers.push(tExpire);

      fishingCastTimersRef.current = scheduledTimers;
    },
    [caughtFishBucket.length, clearFishingCastTimers, ensureFishingRodEquipped, lightingPreset],
  );

  const handleTriggerFishingAction = useCallback(() => {
    if (hudRef.current.worldMode === 'warzone') return;
    ensureFishingRodEquipped();
    const pDot = hudRef.current.radarDots.find((d) => d.kind === 'player');
    const waterCheck = isInsideHiddenForestRef.current
      ? detectHiddenForestFishingWater(pDot?.x ?? 0, pDot?.z ?? 0)
      : detectNearbyFishingWaterZone(pDot?.x ?? 0, pDot?.z ?? 0);
    const activeZone =
      waterCheck.zoneId ?? (isInsideHiddenForestRef.current ? 'forest_lake' : 'east_beach');

    soundEngine.playSoftTap();

    // Non-punishing Shoreline Nibble Cue: clicking early warns the player without losing the cast!
    if (fishingPhase === 'nibble') {
      setFishingHintMessage('Not yet. Wait for the float to plunge under.');
      return;
    }

    // Active Fight Minigame: holding Reel drives the fight; single taps only give a gentle crank nudge (never an instant catch!)
    if (fishingPhase === 'fighting' && fishingMinigame) {
      setFishingMinigame((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const nudgeDist = prev.isSurging ? prev.distanceM : Math.max(1.65, prev.distanceM - 0.18);
        const nextTension = prev.isSurging
          ? Math.min(1.06, prev.tension + 0.06)
          : Math.max(0.36, Math.min(0.78, prev.tension + 0.03));
        return {
          ...prev,
          distanceM: Number(nudgeDist.toFixed(2)),
          tension: Number(nextTension.toFixed(3)),
          reelAngle: prev.reelAngle + 0.85,
        };
      });
      return;
    }

    // Hook Set on 'bite' ('take' window) -> Every catch enters the Shoreline Line-Tension + Stamina + Surge Fight Minigame!
    if (fishingPhase === 'bite') {
      clearFishingCastTimers();
      const targetSpecies =
        fishingBiteSchedule?.species ??
        createShorelineBiteSchedule({
          waterZone: activeZone,
          lightingPreset,
          castPower: fishingCastPower,
        }).species;

      setFishingMinigame(createShorelineMinigameState(targetSpecies, fishingCastPower));
      setFishingPhase('fighting');
      setIsHoldingReel(false);
      setFishingHintMessage(null);
      return;
    }

    if (fishingPhase === 'idle' || fishingPhase === 'charging') {
      launchShorelineCast(fishingCastPower);
    }
  }, [
    clearFishingCastTimers,
    ensureFishingRodEquipped,
    fishingBiteSchedule,
    fishingCastPower,
    fishingMinigame,
    fishingPhase,
    launchShorelineCast,
    lightingPreset,
  ]);

  const handleSellRawFishForCerbuck = useCallback(
    (fish: CaughtFishItem) => {
      soundEngine.playPickup();
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      const earnedCerbuck = Math.max(5, fish.sellValueCerbuck || fish.sellValueCercoin || 25);
      setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
      setLastCaughtFishToast((prev) => (prev?.id === fish.id ? null : prev));
      const nextCerbuck = Math.max(0, (hudRef.current.gold ?? 0) + earnedCerbuck);
      dispatchBuddyAction(`adjustPlayerCerbuck:${earnedCerbuck}`);
      if (actorAccount) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: actorAccount,
          cerbuckBalance: nextCerbuck,
          cercoinBalance,
          respiteBalance,
        });
        void logMarketTransactionToSupabase({
          merchant_id: 'beach_house',
          actor_near_account: actorAccount,
          action_type: 'sell_fish',
          item_id: fish.speciesId,
          currency: 'CERBUCK',
          amount: earnedCerbuck,
          unit_price: earnedCerbuck,
          reasoning_summary: `Sold ${fish.speciesName} (${fish.weightKg} kg, ${fish.rarity}) to Kai · +${earnedCerbuck} CerBucks.`,
        });
      }
    },
    [cercoinBalance, dispatchBuddyAction, playerUid, respiteBalance],
  );

  // Chat-negotiated variant (F1 pilot): Kai pays the price agreed in the
  // chat negotiation instead of the standard formula price. The price was
  // produced by the negotiation envelope, so it is only clamped for sanity.
  /**
   * Kai's haggling context for a fish (plan Bagian 13.4 + patience design):
   * the remembered final price for this player+species (24h), and how much
   * patience Kai has today — repeat haggling shortens it, a stressed
   * treasury shortens it further, so grinding to the ceiling stops early.
   */
  /** Fase 2 (plan Bagian 5): ask the trade server for a bounded RESPITE
   * session for a minted fish. The server verifies ownership on-chain,
   * computes the envelope and checks Kai's treasury before any number
   * reaches the negotiation card. */
  const handleRequestKaiNftTradeSession = useCallback(
    async (fish: CaughtFishItem) => {
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      if (!actorAccount || !fish.nftTokenId) {
        return { ok: false as const, reason: 'not_configured' };
      }
      try {
        const resp = await fetch(resolveApiUrl('/api/npc-trade'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_session',
            playerAccount: actorAccount,
            tokenId: fish.nftTokenId,
          }),
        });
        const data = (await resp.json().catch(() => null)) as any;
        if (data?.ok && data.sessionId) {
          return {
            ok: true as const,
            sessionId: String(data.sessionId),
            baseValueRespite: Number(data.baseValueRespite) || 0,
            ceilingRespite: Number(data.ceilingRespite) || 0,
            openingOffer: Number(data.openingOffer) || 0,
            patience: Number(data.patience) || 3,
            memoryFinalPrice:
              data.memoryFinalPrice == null ? null : Number(data.memoryFinalPrice),
          };
        }
        return {
          ok: false as const,
          reason: typeof data?.reason === 'string' ? data.reason : 'failed',
        };
      } catch {
        return { ok: false as const, reason: 'failed' };
      }
    },
    [playerUid],
  );

  /** Fase 2 settlement (Route A): the player lists the fish at the
   * agreed price with their own signature, then the trade server has
   * Kai buy it atomically. A refused or failed execution pulls the
   * listing back so the fish is never stranded on the board. */
  const handleSellNftFishToKai = useCallback(
    async (
      fish: CaughtFishItem,
      serverSessionId: string,
      agreedPriceRespite: number,
    ) => {
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      if (!actorAccount || !fish.nftTokenId) {
        return { ok: false as const, reason: 'failed' };
      }
      const listingId = `kai-${serverSessionId}`;
      const cleanPrice = Math.max(1, Math.round(agreedPriceRespite));
      const listRes = await executeSolanaMarketAction({
        signerAccountId: actorAccount || undefined,
        methodName: 'list_fish_nft',
        args: {
          listing_id: listingId,
          token_id: fish.nftTokenId,
          price: String(cleanPrice),
        },
        tokenAmountUi: cleanPrice,
        tokenSymbol: 'RESPITE',
        amountUsd: respiteToUsd(cleanPrice),
      });
      if (!listRes.ok) return { ok: false as const, reason: 'failed' };
      const pullListingBack = async () => {
        await executeSolanaMarketAction({
          signerAccountId: actorAccount || undefined,
          methodName: 'unlist_fish_nft',
          args: { listing_id: listingId },
          skipConfirm: true,
        }).catch(() => null);
      };
      try {
        const resp = await fetch(resolveApiUrl('/api/npc-trade'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'execute',
            sessionId: serverSessionId,
            listingId,
            playerAccount: actorAccount,
          }),
        });
        const data = (await resp.json().catch(() => null)) as any;
        if (!data?.ok) {
          await pullListingBack();
          return {
            ok: false as const,
            reason: typeof data?.reason === 'string' ? data.reason : 'failed',
          };
        }
      } catch {
        await pullListingBack();
        return { ok: false as const, reason: 'failed' };
      }
      setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
      setRespiteBalance((prev) => Math.max(0, prev + cleanPrice));
      return { ok: true as const };
    },
    [executeSolanaMarketAction, playerUid],
  );

  const getKaiTradeContext = useCallback(
    (fish: CaughtFishItem): { memoryFinalPrice: number | null; patience: number } => {
      const playerKey = hudRef.current.nearWalletId || playerUid || 'guest';
      const ledger = kaiLedgerRef.current;
      if (!ledger) return { memoryFinalPrice: null, patience: 3 };
      const memoryFinalPrice = getNpcMemoryFinalOffer(
        ledger,
        playerKey,
        fish.speciesId,
        Date.now(),
      );
      let patience = memoryFinalPrice != null ? 2 : 3;
      const poolNow = Math.max(0, Math.round(marketStateRef.current.treasuryCerbuckPool));
      const dayKey = new Date().toISOString().slice(0, 10);
      const rolled = rollNpcTreasuryDay(ledger, dayKey, poolNow);
      const dailyBudget = Math.floor(
        rolled.poolStartOfDay * NPC_TREASURY_RULES.dailyVelocityPct,
      );
      if (
        rolled.breakerTripped ||
        (dailyBudget > 0 && dailyBudget - rolled.spentToday <= dailyBudget * 0.25)
      ) {
        patience = 1;
      }
      return { memoryFinalPrice, patience };
    },
    [playerUid],
  );

  const handleSellRawFishNegotiated = useCallback(
    (
      fish: CaughtFishItem,
      agreedPriceCerbuck: number,
      roundsUsed: number = 99,
    ): { ok: true } | { ok: false; reason: NpcPurchaseRefusal } => {
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      const standardCerbuck = Math.max(5, fish.sellValueCerbuck || fish.sellValueCercoin || 25);
      // Defense in depth: whatever reached this handler, a negotiated price
      // never settles above the negotiation ceiling for this fish. Accepting
      // the first offer untouched earns the quick-deal bonus inside it.
      const envelope = evaluateNegotiationEnvelope(standardCerbuck);
      const earnedCerbuck = Math.min(
        envelope.ceiling,
        Math.max(1, Math.round(agreedPriceCerbuck)) +
          quickDealBonusCerbuck(standardCerbuck, roundsUsed),
      );
      // Treasury discipline (plan Bagian 13): Kai pays out of his CERBUCK pool,
      // inside the daily velocity budget, per-player cap, locked reserve,
      // and circuit breaker. A refusal changes nothing — the player keeps
      // the fish and Kai says why, in character.
      const poolNow = Math.max(0, Math.round(marketStateRef.current.treasuryCerbuckPool));
      const dayKey = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const playerKey = actorAccount || 'guest';
      const rolled = rollNpcTreasuryDay(
        kaiLedgerRef.current ?? createNpcTreasuryLedger(dayKey, poolNow),
        dayKey,
        poolNow,
      );
      const verdict = evaluateNpcPurchase(rolled, poolNow, {
        playerKey,
        price: earnedCerbuck,
        dayKey,
        nowIso,
      });
      kaiLedgerRef.current = rolled;
      if (!verdict.allowed) {
        void saveNpcTreasuryLedgerToSupabase('beach_house', rolled);
        return { ok: false, reason: verdict.reason ?? 'pool' };
      }
      soundEngine.playPickup();
      const poolAfter = Math.max(0, poolNow - earnedCerbuck);
      const recorded = recordNpcPurchase(rolled, poolAfter, {
        playerKey,
        price: earnedCerbuck,
        dayKey,
        nowIso,
        speciesId: fish.speciesId,
        baseValue: standardCerbuck,
      });
      kaiLedgerRef.current = recorded;
      void saveNpcTreasuryLedgerToSupabase('beach_house', recorded);
      setMarketState((prev) => ({ ...prev, treasuryCerbuckPool: poolAfter }));
      setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
      setLastCaughtFishToast((prev) => (prev?.id === fish.id ? null : prev));
      const nextCerbuck = Math.max(0, (hudRef.current.gold ?? 0) + earnedCerbuck);
      dispatchBuddyAction(`adjustPlayerCerbuck:${earnedCerbuck}`);
      if (actorAccount) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: actorAccount,
          cerbuckBalance: nextCerbuck,
          cercoinBalance,
          respiteBalance,
        });
        void logMarketTransactionToSupabase({
          merchant_id: 'beach_house',
          actor_near_account: actorAccount,
          action_type: 'sell_fish',
          item_id: fish.speciesId,
          currency: 'CERBUCK',
          amount: earnedCerbuck,
          unit_price: earnedCerbuck,
          reasoning_summary: `Sold ${fish.speciesName} (${fish.weightKg} kg, ${fish.rarity}) to Kai · +${earnedCerbuck} CerBucks.`,
        });
      }
      return { ok: true };
    },
    [cercoinBalance, dispatchBuddyAction, playerUid, respiteBalance],
  );

  const handleMintCaughtFishNft = useCallback(
    async (fish: CaughtFishItem): Promise<boolean> => {
      soundEngine.playPickup();
      const actorAccount = hudRef.current.nearWalletId || playerUid;
      const tokenSuffix = Math.floor(1000 + Math.random() * 9000);
      const nftTokenId = `nep171-fish-${fish.speciesId}-${tokenSuffix}`;
      const weightKgX100 = Math.max(1, Math.round(fish.weightKg * 100));
      // Contract v1.4.0: a fish NFT can only be minted with a server
      // attestation over the catch (see api/fish-attest). Without one the
      // mint is not attempted at all.
      let attestation: { signatureHex: string; issuedAtMs: number } | null = null;
      if (actorAccount) {
        try {
          const attestResp = await fetch(resolveApiUrl('/api/fish-attest'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              playerAccount: actorAccount,
              tokenId: nftTokenId,
              speciesId: fish.speciesId,
              waterZone: fish.waterZone,
              rarity: fish.rarity,
              weightKgX100,
            }),
          });
          const attestData = (await attestResp.json().catch(() => null)) as
            | { ok?: boolean; signatureHex?: string; issuedAtMs?: number }
            | null;
          if (
            attestData?.ok &&
            attestData.signatureHex &&
            typeof attestData.issuedAtMs === 'number'
          ) {
            attestation = {
              signatureHex: attestData.signatureHex,
              issuedAtMs: attestData.issuedAtMs,
            };
          }
        } catch {
          attestation = null;
        }
      }
      if (!attestation) return false;
      const res = await executeSolanaMarketAction({
        signerAccountId: actorAccount || undefined,
        methodName: 'certify_fish_collectible',
        args: {
          token_id: nftTokenId,
          species_id: fish.speciesId,
          species_name: fish.speciesName,
          water_zone: fish.waterZone,
          rarity: fish.rarity,
          weight_kg_x100: weightKgX100,
          signature_hex: attestation.signatureHex,
          issued_at_ms: attestation.issuedAtMs,
        },
      });
      if (!res.ok || !res.txHash) return false;
      const resolvedActor = res.signerAccountId || hudRef.current.nearWalletId || actorAccount;
      setCaughtFishBucket((prev) =>
        prev.map((f) =>
          f.id === fish.id
            ? {
                ...f,
                isMintedNft: true,
                nftTokenId,
                nearTxHash: res.txHash,
              }
            : f,
        ),
      );
      setLastCaughtFishToast((prev) =>
        prev && prev.id === fish.id
          ? { ...prev, isMintedNft: true, nftTokenId, nearTxHash: res.txHash }
          : prev,
      );
      const nextOwned = [...ownedMerchantItemIds, nftTokenId];
      setOwnedMerchantItemIds(nextOwned);
      if (resolvedActor) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: resolvedActor,
          cerbuckBalance: hudRef.current.gold ?? 0,
          cercoinBalance,
          respiteBalance,
          ownedTokenIds: nextOwned,
        });
        void logMarketTransactionToSupabase({
          merchant_id: 'beach_house',
          actor_near_account: resolvedActor,
          action_type: 'mint_fish_nft',
          item_id: fish.speciesId,
          nep245_token_id: nftTokenId,
          currency: 'RESPITE',
          amount: 0,
          unit_price: 0,
          reasoning_summary: `Saved ${fish.speciesName} (${fish.weightKg} kg, ${fish.rarity}) as an NFT collectible.`,
          near_tx_hash: res.txHash,
        });
      }
      return true;
    },
    [cercoinBalance, ownedMerchantItemIds, playerUid, respiteBalance],
  );

  // Keyboard support (KeyE primary, KeyF fallback, or Space during active fishing)
  // for Shoreline Hold-to-Charge, Strike & Hold-to-Reel with strict manual re-cast after catch
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPreloadComplete) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        lastCaughtFishToast &&
        (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Space' || e.code === 'Enter')
      ) {
        if (e.repeat) return;
        e.preventDefault();
        soundEngine.playUiClick();
        requireManualRecastReleaseRef.current = true;
        recastLockedUntilMsRef.current = performance.now() + 260;
        setLastCaughtFishToast(null);
        return;
      }
      if (
        fishingPhase === 'idle'
          ? !canCastWithEquippedRod
          : hud.worldMode === 'warzone' || !isJoranEquipped
      ) {
        return;
      }
      if (isFishingControlKeyCode(e.code, fishingPhase)) {
        if (e.repeat) return;
        if (fishingPhase === 'fighting') {
          e.preventDefault();
          setIsHoldingReel(true);
        } else if (fishingPhase === 'bite' || fishingPhase === 'nibble') {
          e.preventDefault();
          handleTriggerFishingAction();
        } else if (
          fishingPhase === 'idle' &&
          isFishingManualCastKeyCode(e.code) &&
          canStartManualFishingCast({
            fishingPhase,
            canCastWithEquippedRod,
            bucketCount: caughtFishBucket.length,
            hasCatchModalOpen: Boolean(lastCaughtFishToast),
            requireManualRecastRelease: requireManualRecastReleaseRef.current,
            nowMs: performance.now(),
            recastLockedUntilMs: recastLockedUntilMsRef.current,
          })
        ) {
          e.preventDefault();
          ensureFishingRodEquipped();
          setIsChargingCast(true);
          setFishingPhase('charging');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Space') {
        if (requireManualRecastReleaseRef.current) {
          requireManualRecastReleaseRef.current = false;
          setIsHoldingReel(false);
          return;
        }
        if (fishingPhase === 'fighting') {
          setIsHoldingReel(false);
        } else if (fishingPhase === 'charging' && isFishingManualCastKeyCode(e.code)) {
          launchShorelineCast(fishingCastPower);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    isPreloadComplete,
    caughtFishBucket.length,
    canCastWithEquippedRod,
    ensureFishingRodEquipped,
    fishingCastPower,
    fishingPhase,
    handleTriggerFishingAction,
    hud.worldMode,
    isJoranEquipped,
    lastCaughtFishToast,
    launchShorelineCast,
  ]);

  const currentAtmosphereViewportTint = evaluateWeatherAndTimeState({
    timeOfDayHours,
    visualLightingOverride,
    weatherCondition,
    rainIntensityTier,
    cityLightsScale,
  }).viewportTint;
  const isFullMapOverview =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('fullmap') === '1' ||
      Boolean(new URLSearchParams(window.location.search).get('planeview')) ||
      Boolean(new URLSearchParams(window.location.search).get('skyshieldview')) ||
      Boolean(new URLSearchParams(window.location.search).get('buildingview')) ||
      Boolean(new URLSearchParams(window.location.search).get('parkview')));
  const peacefulUiState = evaluateLobbyAndSafezonePeacefulState({
    worldMode,
    isInsideLobbySafezone: Boolean(hud.isInsideLobbySafezone),
    cityArenaMode: hud.cityArenaMode,
  });

  const handleStartCityTransitTravel = (
    destination: CityTransitDestinationSpec,
    originStationId: CityTransitStationId,
    team?: 'blue' | 'red',
  ) => {
    soundEngine.playUiClick();
    setActiveTeleportKioskModal('none');
    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
    setActiveSpecialModal('none');
    setHanaPitchOrigin(null);
    setIsKioskModalOpen(false);
    setIsSocialChatModalOpen(false);
    setIsDailyMissionsModalOpen(false);
    setIsGrandCasinoModalOpen(false);
    setIsInsideGrandCasino(false);
    setIsCasinoInteriorLoading(false);
    setIsInsideGlasshouseCafe(false);
    setIsCafeInteriorLoading(false);
    setActiveCafeModal('none');
    setIsInsidePrivateHouse(false);
    if (tutorialStage === 'go_to_hana') {
      setTutorialStage('none');
    }
    const safeDestinationId: CityTransitStationId =
      destination.id === 'warzone_arena' || destination.targetWorldMode === 'warzone'
        ? 'central_plaza'
        : destination.id;
    const safeOriginId: CityTransitStationId =
      originStationId === 'warzone_arena' ? 'central_plaza' : originStationId;
    setTramRideCutsceneUi({
      active: true,
      originStationId: safeOriginId,
      destinationStationId: safeDestinationId,
      progress01: 0,
    });
    window.dispatchEvent(
      new CustomEvent('start-city-tram-ride-transition', {
        detail: {
          originStationId: safeOriginId,
          destinationStationId: safeDestinationId,
          team,
        },
      }),
    );
  };

  const handleViewModelHouse = (requestedStyle?: HouseArchitectureStyle) => {
    soundEngine.playUiClick();
    const targetStyle = requestedStyle ?? 'glass_modern';
    setHouseArchitectureStyle(targetStyle);
    setActiveSpecialModal('none');
    setIsRealEstateCatalogModalOpen(false);
    setHanaPitchOrigin(null);
    setIsKioskModalOpen(false);
    setIsSocialChatModalOpen(false);
    setHouseEntryScanState('scanning');
    window.setTimeout(() => {
      soundEngine.playPickup();
      setHouseEntryScanState('verified');
      window.setTimeout(() => {
        setHouseEntryScanState('idle');
        setIsInsideGrandCasino(false);
        setIsCasinoInteriorLoading(false);
        setIsGrandCasinoModalOpen(false);
        setIsInsideGlasshouseCafe(false);
        setIsCafeInteriorLoading(false);
        setIsSampleHouseView(true);
        setIsInsidePrivateHouse(true);
      }, 600);
    }, 700);
  };

  const handleEnterOwnHouse = (requestedStyle?: HouseArchitectureStyle) => {
    soundEngine.playUiClick();
    const targetStyle =
      isOnChainHouseStyleLockedRef.current && ownedHouseStyleRef.current
        ? ownedHouseStyleRef.current
        : requestedStyle ?? ownedHouseStyleRef.current ?? houseArchitectureStyleRef.current;
    if (!isOnChainHouseStyleLockedRef.current) {
      setAndPersistHouseArchitectureStyle(targetStyle);
    } else {
      setHouseArchitectureStyle(targetStyle);
    }
    setActiveSpecialModal('none');
    setIsRealEstateCatalogModalOpen(false);
    setHanaPitchOrigin(null);
    setIsKioskModalOpen(false);
    setIsSocialChatModalOpen(false);
    setHouseEntryScanState('scanning');
    window.setTimeout(() => {
      soundEngine.playPickup();
      setHouseEntryScanState('verified');
      window.setTimeout(() => {
        setHouseEntryScanState('idle');
        setIsInsideGrandCasino(false);
        setIsCasinoInteriorLoading(false);
        setIsGrandCasinoModalOpen(false);
        setIsInsideGlasshouseCafe(false);
        setIsCafeInteriorLoading(false);
        setIsSampleHouseView(false);
        setIsInsidePrivateHouse(true);
      }, 600);
    }, 700);
  };

  const claimBasePlotNow = (style?: HouseArchitectureStyle) => {
    const account = hud.nearWalletId || playerUid;
    if (!account) return;
    if (style) {
      // Pin the Arena session to the deed style the player picked in the
      // build menu, so the claimed plot is built with that NFT's exterior.
      dispatchBuddyAction(
        `nearSyncWalletSession:${account}:1:${nep171Ledger.tokenId || hud.nearGamepassTokenId || ''}:${style}`,
      );
    }
    dispatchBuddyAction('nearClaimBasePlot');
    const team = hud.nearKioskPlotTeam || hud.playerTeam || 'blue';
    const plotIdx = hud.nearKioskPlotIndex ?? 1;
    void syncBasePlotToSupabase({
      team,
      plotIndex: plotIdx,
      isClaimed: true,
      claimedByNearAccount: account,
      claimedByTokenId: nep171Ledger.tokenId || null,
      activeHarvesters: [`harvester-1.${account}`, `harvester-2.${account}`],
      accessMode: hud.safezonePlotAccessMode || 'PUBLIC',
    });
  };

  const ownedHouseStyles: HouseArchitectureStyle[] = hasHouseOwnership
    ? Array.from(
        new Set(
          [ownedHouseStyle, houseArchitectureStyle].filter(
            (s): s is HouseArchitectureStyle => Boolean(s),
          ),
        ),
      )
    : [];

  const handleBuyHouseWithRespite = async (
    _priceRespite: number,
    requestedStyle?: HouseArchitectureStyle,
  ): Promise<boolean> => {
    const chosenStyle: HouseArchitectureStyle =
      requestedStyle ?? houseArchitectureStyleRef.current;
    if (qaFreeBuyActive) {
      setQaHasHouseOwnership(true);
      setHouseArchitectureStyle(chosenStyle);
      return true;
    }
    const priceRespite = HOUSE_OWNERSHIP_PRICE_RESPITE;
    if (respiteBalance < priceRespite) return false;
    const actorAccount = hud.nearWalletId || playerUid;
    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount || undefined,
      methodName: 'purchase_citizen_asset',
      args: {
        asset_id: 'house_ownership',
        plan_id: chosenStyle,
        price: priceRespite,
      },
      tokenAmountUi: priceRespite,
      tokenSymbol: 'RESPITE',
      amountUsd: respiteToUsd(priceRespite),
    });
    if (!res.ok || !res.txHash) return false;
    handleRecordMerchantPurchaseCloseness('hana', priceRespite, 'RESPITE');
    const resolvedActor = res.signerAccountId || hudRef.current.nearWalletId || actorAccount;
    const nextRespite = Math.max(0, respiteBalance - priceRespite);
    const deedTokenId = `sol:deed:${chosenStyle}`;
    setRespiteBalance(nextRespite);
    setHasHouseOwnership(true);
    setOwnedHouseStyle(chosenStyle);
    setIsOnChainHouseStyleLocked(true);
    setHouseArchitectureStyle(chosenStyle);
    if (resolvedActor) {
      persistHouseStyleLocally(resolvedActor, chosenStyle);
      void createLetterForAccount({
        recipientAccount: resolvedActor,
        kind: 'property_purchase',
        title: 'Real Estate Sales Contract — House Deed',
        payload: {
          buyerAccount: resolvedActor,
          sellerName: 'Cerria',
          sellerAccount: SOLANA_CONFIG.treasuryWallet || 'Cerria Treasury',
          itemName: 'House Ownership Certificate',
          assetKind: 'house',
          houseStyle: chosenStyle,
          deedTokenId,
          priceAmount: priceRespite,
          priceCurrency: 'RESPITE',
          settlementContract: SOLANA_CONFIG.treasuryWallet || 'Solana',
        },
        txHash: res.txHash,
      });
    }
    if (resolvedActor) {
      dispatchBuddyAction(
        `nearSyncWalletSession:${resolvedActor}:1:${deedTokenId}:${chosenStyle}`,
      );
    }
    setHud((prev) => ({
      ...prev,
      nearHasGamepassNft: true,
      nearGamepassTokenId: deedTokenId,
    }));
    if (resolvedActor) {
      void syncPlayerBalancesToSupabase({
        nearAccountId: resolvedActor,
        cerbuckBalance: hud.gold,
        cercoinBalance,
        respiteBalance: nextRespite,
        ownedTokenIds: [...ownedMerchantItemIds, deedTokenId],
        unlockedSkins: buildProfileUnlockedSkins(characterGender, chosenStyle),
      });
      void logMarketTransactionToSupabase({
        merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
        actor_near_account: resolvedActor,
        action_type: 'buy_item',
        item_id: `house_ownership:${chosenStyle}`,
        nep245_token_id: deedTokenId,
        currency: 'RESPITE',
        amount: 1,
        unit_price: priceRespite,
        reasoning_summary: `Bought your house · ${chosenStyle} · ${priceRespite} RESPITE.`,
        near_tx_hash: res.txHash,
      });
    }
    return true;
  };

  const handleCreatePropertyListing = async ({
    assetKind,
    assetId,
    priceRespite,
  }: {
    assetKind: 'house' | 'furniture';
    assetId: string;
    assetLabel: string;
    priceRespite: number;
  }): Promise<boolean> => {
    const seller = hud.nearWalletId || '';
    if (!seller) return false;
    const price = Math.floor(Number(priceRespite) || 0);
    if (price < 1 || price > 100000) return false;
    if (assetKind === 'house') {
      const deedId = hud.nearGamepassTokenId || `sol:deed:${ownedHouseStyle || 'glass_modern'}`;
      const res = await executeSolanaMarketAction({
        signerAccountId: seller,
        methodName: 'list_property_deed',
        args: { token_id: deedId, price: String(price) },
        tokenAmountUi: price,
        tokenSymbol: 'RESPITE',
        amountUsd: respiteToUsd(price),
      });
      if (!res.ok) return false;
      setHasHouseOwnership(false);
      setOwnedHouseStyle(null);
      setIsOnChainHouseStyleLocked(false);
    } else {
      const item = MERCHANT_CATALOG_ITEMS.find((i) => i.id === assetId);
      if (!item?.tokenId) return false;
      const res = await executeSolanaMarketAction({
        signerAccountId: seller,
        methodName: 'list_property_furniture',
        args: { token_id: item.tokenId, amount: '1', price: String(price) },
        tokenAmountUi: price,
        tokenSymbol: 'RESPITE',
        amountUsd: respiteToUsd(price),
      });
      if (!res.ok) return false;
      setOwnedMerchantItemIds((prev) => {
        const idx = prev.indexOf(assetId);
        return idx < 0 ? prev : prev.filter((_, i) => i !== idx);
      });
    }
    await refreshPropertyListings();
    return true;
  };

  const handleCancelPropertyListing = async (listingId: string): Promise<void> => {
    const listing = propertyListings.find((l) => l.id === listingId);
    if (!listing || listing.status !== 'active') return;
    const seller = hud.nearWalletId || '';
    if (!seller || !sameSolanaAddress(listing.seller_account, seller)) return;
    setBusyPropertyListingId(listing.id);
    try {
      const res = await executeSolanaMarketAction({
        signerAccountId: seller,
        methodName: 'cancel_property_listing',
        args: { listing_id: listing.id },
      });
      if (!res.ok) return;
      if (listing.asset_kind === 'house') {
        setHasHouseOwnership(true);
        void refreshOnChainBalances(seller);
      } else {
        setOwnedMerchantItemIds((prev) => [...prev, listing.asset_id]);
      }
      await refreshPropertyListings();
    } finally {
      setBusyPropertyListingId(null);
    }
  };

  const handleBuyPropertyListing = async (listing: DbPropertyListingRow): Promise<boolean> => {
    const buyer = hud.nearWalletId || '';
    if (!buyer || listing.status !== 'active') return false;
    if (sameSolanaAddress(listing.seller_account, buyer)) return false;
    setBusyPropertyListingId(listing.id);
    try {
      const res = await executeSolanaMarketAction({
        signerAccountId: buyer,
        methodName: 'buy_property',
        args: { listing_id: listing.id, price: listing.price_respite },
        tokenAmountUi: listing.price_respite,
        tokenSymbol: 'RESPITE',
        amountUsd: respiteToUsd(listing.price_respite),
      });
      if (!res.ok || !res.txHash) return false;
      setRespiteBalance((prev) => Math.max(0, prev - listing.price_respite));
      if (listing.asset_kind === 'house') {
        setHasHouseOwnership(true);
        void refreshOnChainBalances(buyer);
      } else {
        setOwnedMerchantItemIds((prev) => [...prev, listing.asset_id]);
      }
      void createLetterForAccount({
        recipientAccount: buyer,
        kind: listing.asset_kind === 'house' ? 'property_purchase' : 'item_purchase',
        title:
          listing.asset_kind === 'house'
            ? 'Real Estate Sales Contract — House Deed'
            : 'Certificate of Ownership — Furniture',
        payload: {
          buyerAccount: buyer,
          sellerAccount: listing.seller_account,
          itemName:
            listing.asset_kind === 'house'
              ? 'House Ownership Certificate'
              : (MERCHANT_CATALOG_ITEMS.find((i) => i.id === listing.asset_id)?.name ??
                listing.asset_id),
          itemId: listing.asset_id,
          tokenId:
            listing.asset_kind === 'house'
              ? listing.asset_id
              : MERCHANT_CATALOG_ITEMS.find((i) => i.id === listing.asset_id)?.tokenId,
          assetKind: listing.asset_kind,
          deedTokenId: listing.asset_kind === 'house' ? listing.asset_id : undefined,
          priceAmount: listing.price_respite,
          priceCurrency: 'RESPITE',
          settlementContract: SOLANA_CONFIG.treasuryWallet || 'Solana',
          paymentTx: res.txHash,
        },
        txHash: res.txHash,
      });
      await refreshPropertyListings();
      return true;
    } finally {
      setBusyPropertyListingId(null);
    }
  };

  const handleCompletePropertyTransfer = async (): Promise<boolean> => false;

  const handleBuyCatalogMerchantItem = async (
    item: MerchantCatalogItem,
    finalPrice: number,
  ): Promise<{ ok: boolean; txHash?: string; explorerUrl?: string }> => {
    soundEngine.playUiClick();
    if (qaFreeBuyActive) {
      if (!item.interiorSlot && effectiveOwnedMerchantItemIds.includes(item.id)) {
        return { ok: false };
      }
      setQaPurchasedMerchantIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      if (item.category === 'nft_house_theme') {
        setActiveHouseThemeId(item.id);
        dispatchBuddyAction(
          `applyHouseTheme:${item.skinThemeId ?? 'military_standard'}:${item.gardenPresetId ?? 'sakura_grove'}`,
        );
      } else if (item.interiorSlot) {
        const slotId = item.interiorSlot;
        setInteriorPlacement((prev) => {
          if (prev[slotId] !== null) return prev;
          const next = { ...prev, [slotId]: item.id };
          housePersistRef.current.slot = next;
          return next;
        });
      }
      return { ok: true };
    }
    if (
      item.category === 'nft_collector_furniture' &&
      !hasHouseOwnership &&
      !hud.nearHasGamepassNft
    ) {
      return { ok: false };
    }
    if (!item.interiorSlot && ownedMerchantItemIds.includes(item.id)) return { ok: false };
    const actorAccount = hud.nearWalletId || playerUid;
    if (item.currency === 'RESPITE' && !actorAccount) {
      setIsNearWalletSelectorOpen(true);
      return { ok: false };
    }
    let nextCercoin = cercoinBalance;
    let nextRespite = respiteBalance;
    let onChainBuyReceipt: { txHash?: string; explorerUrl?: string } = {};
    if (item.currency === 'CERCOIN') {
      if (cercoinBalance < finalPrice) return { ok: false };
      nextCercoin = Math.max(0, cercoinBalance - finalPrice);
      setCercoinBalance(nextCercoin);
    } else {
      if (respiteBalance < finalPrice) return { ok: false };
      const buyRes = await executeSolanaMarketAction({
        signerAccountId: actorAccount || undefined,
        methodName: 'buy_merchant_item',
        args: {
          token_id: item.tokenId,
          item_id: item.id,
          amount: '1',
          price: String(finalPrice),
        },
        tokenAmountUi: finalPrice,
        tokenSymbol: 'RESPITE',
        amountUsd: respiteToUsd(finalPrice),
      });
      if (!buyRes.ok || !buyRes.txHash) return { ok: false };
      onChainBuyReceipt = { txHash: buyRes.txHash, explorerUrl: buyRes.explorerUrl };
      void createLetterForAccount({
        recipientAccount: actorAccount,
        kind: 'item_purchase',
        title: `Certificate of Ownership — ${item.name}`,
        payload: {
          buyerAccount: actorAccount,
          sellerName:
            merchantLocation === 'beach_house'
              ? 'Kai Fish Market'
              : merchantLocation === 'central_plaza'
                ? 'Nadia Central Plaza Hub'
                : 'Hana Property & Housing',
          sellerAccount: SOLANA_CONFIG.treasuryWallet || 'Cerria Treasury',
          itemName: item.name,
          itemId: item.id,
          tokenId: item.tokenId,
          assetKind: item.category,
          priceAmount: finalPrice,
          priceCurrency: 'RESPITE',
          settlementContract: SOLANA_CONFIG.treasuryWallet || 'Solana',
        },
        txHash: buyRes.txHash,
      });
      nextRespite = Math.max(0, respiteBalance - finalPrice);
      setRespiteBalance(nextRespite);
    }
    const nextOwned = [...ownedMerchantItemIds, item.id];
    setOwnedMerchantItemIds(nextOwned);
    const merchantNpcForPurchase: NpcId | null =
      merchantLocation === 'central_plaza'
        ? 'nadia'
        : merchantLocation === 'lobby_cafe'
          ? 'hana'
          : null;
    if (merchantNpcForPurchase) {
      handleRecordMerchantPurchaseCloseness(
        merchantNpcForPurchase,
        finalPrice,
        item.currency === 'CERCOIN' ? 'CERCOIN' : 'RESPITE',
      );
    }
    if (item.category === 'nft_house_theme') {
      setActiveHouseThemeId(item.id);
      dispatchBuddyAction(
        `applyHouseTheme:${item.skinThemeId ?? 'military_standard'}:${item.gardenPresetId ?? 'sakura_grove'}`,
      );
    } else if (item.interiorSlot) {
      const slotId = item.interiorSlot;
      setInteriorPlacement((prev) => {
        if (prev[slotId] !== null) return prev;
        const next = { ...prev, [slotId]: item.id };
        housePersistRef.current.slot = next;
        return next;
      });
    }
    setMarketState((prev) => {
      const nextStock = {
        ...prev.stockByItemId,
        [item.id]: Math.max(0, (prev.stockByItemId[item.id] ?? item.initialStock) - 1),
      };
      const nextDemand = {
        ...prev.demandByItemId,
        [item.id]: Math.min(5, (prev.demandByItemId[item.id] ?? 0) + 1),
      };
      const nextTreasury =
        prev.treasuryCercoin + (item.currency === 'CERCOIN' ? finalPrice : finalPrice * 12);
      const headline = `You purchased ${item.name} (${finalPrice} ${item.currency}). Stock decreased, demand trend rising!`;

      if (actorAccount) {
        void syncNpcMerchantToSupabase({
          merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
          cercoin_treasury: nextTreasury,
          stock_by_item: nextStock,
          recent_demand_by_item: nextDemand,
          last_headline: headline,
        });
        void logMarketTransactionToSupabase({
          merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
          actor_near_account: actorAccount,
          action_type: 'buy_item',
          item_id: item.id,
          nep245_token_id: item.tokenId,
          currency: item.currency,
          amount: 1,
          unit_price: finalPrice,
          reasoning_summary: headline,
          near_tx_hash: onChainBuyReceipt.txHash,
        });
      }

      return {
        ...prev,
        stockByItemId: nextStock,
        demandByItemId: nextDemand,
        treasuryCercoin: nextTreasury,
        lastMarketHeadline: headline,
      };
    });
    if (actorAccount) {
      void syncPlayerBalancesToSupabase({
        nearAccountId: actorAccount,
        cerbuckBalance: hud.gold,
        cercoinBalance: nextCercoin,
        respiteBalance: nextRespite,
        ownedTokenIds: nextOwned,
      });
    }
    return { ok: true, ...onChainBuyReceipt };
  };

  const handleSwapSolAndRespite = async (
    direction: 'sol_to_respite' | 'respite_to_sol' | 'usdc_to_respite',
    inputAmount: number,
  ) => {
    const actorAccount = normalizeSolanaAddress(hud.nearWalletId || playerUid || '');
    const safeIn = Math.max(0, Number(inputAmount) || 0);
    if (!actorAccount || safeIn <= 0) return null;

    const dir: string = direction;
    if (dir !== 'sol_to_respite') {
      return null;
    }

    const solToRespiteRate = computeRespitePerSol(liveSolUsdPrice);
    const isUsdc = direction === 'usdc_to_respite';
    const isSolToRespite = direction === 'sol_to_respite';
    const respiteAmount = isUsdc
      ? Math.max(1, Math.round(safeIn / DEFAULT_RESPITE_USD_ANCHOR))
      : isSolToRespite
        ? Math.max(1, Math.round(safeIn * solToRespiteRate))
        : Math.max(1, Math.round(safeIn));
    const solAmount = isUsdc
      ? Number((safeIn / Math.max(1, liveSolUsdPrice)).toFixed(4))
      : isSolToRespite
        ? Number(safeIn.toFixed(4))
        : Number((safeIn / solToRespiteRate).toFixed(4));

    const methodName = isUsdc
      ? 'swap_usdc_for_respite'
      : isSolToRespite
        ? 'swap_sol_for_respite'
        : 'swap_respite_for_sol';

    const actionRes = await executeSolanaMarketAction({
      signerAccountId: actorAccount,
      methodName,
      skipConfirm: true,
      args: { amount: String(safeIn), respite_out: String(respiteAmount) },
      tokenAmountUi: safeIn,
      tokenSymbol: isUsdc ? 'USDC' : isSolToRespite ? 'SOL' : 'RESPITE',
      lamports: isSolToRespite ? solToLamports(safeIn) : undefined,
      amountUsd: isUsdc
        ? safeIn
        : isSolToRespite
          ? safeIn * liveSolUsdPrice
          : respiteToUsd(safeIn),
    });
    if (!actionRes.ok || !actionRes.txHash) {
      if (actionRes.error) showLocalSystemToast(actionRes.error);
      return null;
    }

    const resolvedActor = actionRes.signerAccountId || actorAccount;
    pendingPostClaimFloorRef.current = null;
    if ((isSolToRespite || isUsdc) && !onboardingSwapDone) {
      setOnboardingSwapDone(true);
      try {
        window.localStorage.setItem(`bb_onboarding_swap_v1:${resolvedActor}`, '1');
      } catch {
        // ignore storage failures
      }
    }

    const nextSol = isUsdc
      ? nearTestnetBalance
      : isSolToRespite
        ? Math.max(0, Number((nearTestnetBalance - solAmount).toFixed(4)))
        : Number((nearTestnetBalance + solAmount).toFixed(4));
    const nextUsdc = isUsdc
      ? Math.max(0, Number((usdcBalance - safeIn).toFixed(2)))
      : usdcBalance;
    const nextRespite =
      isSolToRespite || isUsdc
        ? respiteBalance + respiteAmount
        : Math.max(0, respiteBalance - respiteAmount);

    nearTestnetBalanceRef.current = nextSol;
    setNearTestnetBalance(nextSol);
    setUsdcBalance(nextUsdc);
    setRespiteBalance(nextRespite);
    awardSwapSuccessBonus('Solana Swap Bonus');

    void syncPlayerBalancesToSupabase({
      nearAccountId: resolvedActor,
      cerbuckBalance: hud.gold,
      cercoinBalance,
      respiteBalance: nextRespite,
    });
    void logMarketTransactionToSupabase({
      merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
      actor_near_account: resolvedActor,
      action_type: 'exchange',
      nep245_token_id: SOLANA_CONFIG.usdcMint,
      currency: 'RESPITE',
      amount: respiteAmount,
      unit_price: isUsdc ? safeIn : solAmount,
      reasoning_summary: isUsdc
        ? `Swapped ${safeIn} USDC -> +${respiteAmount} RESPITE on Solana`
        : isSolToRespite
          ? `Swapped ${solAmount} SOL -> +${respiteAmount} RESPITE on Solana`
          : `Swapped ${respiteAmount} RESPITE -> +${solAmount} SOL on Solana`,
      near_tx_hash: actionRes.txHash,
    });

    return {
      ok: true as const,
      txHash: actionRes.txHash,
      explorerUrl: actionRes.explorerUrl,
      accountId: resolvedActor,
      tokenContractId: SOLANA_CONFIG.usdcMint,
      nearAmount: solAmount,
      solAmount,
      respiteAmount,
      direction:
        direction === 'respite_to_sol'
          ? ('respite_to_near' as const)
          : ('near_to_respite' as const),
    };
  };

  const handleSwapNearAndRespite = async (
    direction: 'near_to_respite' | 'respite_to_near',
    inputAmount: number,
  ) => {
    return handleSwapSolAndRespite(
      direction === 'near_to_respite' ? 'sol_to_respite' : 'respite_to_sol',
      inputAmount,
    );
  };

  const handleExecuteSolanaJupiterSwap = useCallback(
    async (params: {
      inputMint: string;
      outputMint: string;
      inputAmount: number;
      side: 'buy' | 'sell';
      symbol: string;
      quote: { rawQuote?: unknown };
    }): Promise<{ ok: boolean; txSignature?: string; error?: string }> => {
      const walletAddress = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
      if (!walletAddress || !isValidSolanaAddress(walletAddress)) {
        setIsNearWalletSelectorOpen(true);
        return { ok: false, error: 'Connect a Solana wallet to swap tokens via Jupiter.' };
      }
      if (activeWalletSource === 'read_only') {
        return {
          ok: false,
          error: 'View-only mode cannot sign swaps. Connect Google Wallet or Phantom/Solflare.',
        };
      }
      const rawQuoteObj =
        params.quote?.rawQuote && typeof params.quote.rawQuote === 'object'
          ? (params.quote.rawQuote as Record<string, unknown>)
          : null;
      if (!rawQuoteObj) {
        return { ok: false, error: 'Missing Jupiter quote payload. Refresh quote and try again.' };
      }

      const approved = await requestWalletActionConfirmation({
        signerAccountId: walletAddress,
        receiverId: SOLANA_CONFIG.treasuryWallet || walletAddress,
        methodName: 'swap_jupiter',
        args: { item_id: `${params.side.toUpperCase()} ${params.symbol}` },
        tokenAmountUi: params.inputAmount,
        tokenSymbol: params.side === 'buy' ? 'USDC' : params.symbol,
        tokenMint: params.side === 'buy' ? params.outputMint : params.inputMint,
      });
      if (!approved) {
        return { ok: false, error: 'Swap cancelled.' };
      }

      try {
        const { swapTransaction } = await buildJupiterSwap({
          quoteResponse: rawQuoteObj,
          userPublicKey: walletAddress,
        });
        const txBytes = base64ToBytes(swapTransaction);

        let txSignature = '';
        if (activeWalletSource === 'privy_embedded') {
          const sent = await signAndSendPrivySolanaTransaction(txBytes, {
            address: walletAddress,
            chain: SOLANA_CONFIG.privyChainId,
          });
          txSignature = sent.signatureBase58;
        } else {
          const sent = await signAndSendTransactionWithExternalSolanaWallet(txBytes, {
            cluster: walletClusterChoice,
          });
          txSignature = sent.txSignature;
        }

        void refreshOnChainBalances(walletAddress);
        awardSwapSuccessBonus(`Jupiter ${params.symbol} Trader Bonus`);
        void logMarketTransactionToSupabase({
          merchant_id: 'lobby_cafe',
          actor_near_account: walletAddress,
          action_type: 'exchange',
          item_id: params.symbol,
          nep245_token_id: params.outputMint,
          currency: 'RESPITE',
          amount: params.inputAmount,
          unit_price: 1,
          reasoning_summary: `Jupiter ${params.side.toUpperCase()} ${params.symbol} on Solana`,
          near_tx_hash: txSignature,
        });
        return { ok: true, txSignature };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Jupiter swap could not be broadcast.',
        };
      }
    },
    [
      activeWalletSource,
      playerUid,
      refreshOnChainBalances,
      requestWalletActionConfirmation,
      signAndSendPrivySolanaTransaction,
      walletClusterChoice,
    ],
  );

  const handleListFishNftOnMarket = async (
    fish: CaughtFishItem,
    priceRespiteInput: number,
  ): Promise<boolean> => {
    if (!fish.isMintedNft || !fish.nftTokenId) return false;
    const actorAccount = hud.nearWalletId || playerUid;
    const cleanRespitePrice = Math.max(1, Math.round(priceRespiteInput));
    const listingId = `listing-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount || undefined,
      methodName: 'list_fish_nft',
      args: {
        listing_id: listingId,
        token_id: fish.nftTokenId,
        price: String(cleanRespitePrice),
      },
      tokenAmountUi: cleanRespitePrice,
      tokenSymbol: 'RESPITE',
      amountUsd: respiteToUsd(cleanRespitePrice),
    });
    if (!res.ok || !res.txHash) return false;
    const resolvedActor = res.signerAccountId || hudRef.current.nearWalletId || actorAccount;
    const newListing: FishNftMarketplaceListing = {
      listingId,
      nftTokenId: fish.nftTokenId,
      speciesId: fish.speciesId,
      speciesName: fish.speciesName,
      waterZone: fish.waterZone,
      waterZoneLabel: fish.waterZoneLabel,
      rarity: fish.rarity,
      weightKg: fish.weightKg,
      lengthCm: fish.lengthCm,
      isTrophy: fish.isTrophy,
      colorHex: fish.colorHex,
      caughtByAccount: fish.caughtByAccount,
      sellerNearAccount: resolvedActor || fish.caughtByAccount,
      priceRespite: cleanRespitePrice,
      priceCerbuck: cleanRespitePrice,
      nearTxHash: res.txHash,
      listedAtIso: new Date().toISOString(),
    };
    setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
    setFishMarketListings((prev) => {
      const next = [newListing, ...prev];
      if (resolvedActor) {
        void syncFishMarketplaceListingsToSupabase({
          listings: next,
          transaction: {
            merchant_id: 'beach_house',
            actor_near_account: resolvedActor,
            action_type: 'list_fish_nft',
            item_id: fish.speciesId,
            nep245_token_id: newListing.nftTokenId,
            currency: 'RESPITE',
            amount: newListing.priceRespite,
            unit_price: newListing.priceRespite,
            reasoning_summary: `Listed ${fish.speciesName} (${fish.weightKg} kg, ${fish.rarity}) for ${newListing.priceRespite} RESPITE.`,
            near_tx_hash: newListing.nearTxHash,
          },
        });
      }
      return next;
    });
    void refreshFishMarketplaceFromChainAndDb();
    return true;
  };

  const handleBuyFishNftFromMarket = async (
    listing: FishNftMarketplaceListing,
  ): Promise<boolean> => {
    const actorAccount = hud.nearWalletId || playerUid;
    const isOwnListing =
      Boolean(actorAccount) && sameSolanaAddress(listing.sellerNearAccount, actorAccount);
    const listingPriceRespite = Math.max(
      1,
      listing.priceRespite ||
        (listing.priceCerbuck > 200
          ? Math.round(listing.priceCerbuck / 50)
          : listing.priceCerbuck),
    );
    if (
      !isOwnListing &&
      actorAccount &&
      activeWalletSource !== 'read_only' &&
      respiteBalance < listingPriceRespite
    ) {
      return false;
    }

    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount || undefined,
      methodName: isOwnListing ? 'unlist_fish_nft' : 'buy_fish_nft',
      args: {
        listing_id: listing.listingId,
        price: isOwnListing ? '0' : String(listingPriceRespite),
      },
      tokenAmountUi: isOwnListing ? undefined : listingPriceRespite,
      tokenSymbol: 'RESPITE',
      amountUsd: isOwnListing ? undefined : respiteToUsd(listingPriceRespite),
    });
    if (!res.ok || !res.txHash) return false;
    const resolvedActor = res.signerAccountId || hudRef.current.nearWalletId || actorAccount;

    if (!isOwnListing) {
      const nextRespite = Math.max(
        0,
        Math.round((respiteBalanceRef.current - listingPriceRespite) * 100) / 100,
      );
      respiteBalanceRef.current = nextRespite;
      setRespiteBalance(nextRespite);
      if (resolvedActor) {
        void syncPlayerBalancesToSupabase({
          nearAccountId: resolvedActor,
          cerbuckBalance: hud.gold,
          cercoinBalance,
          respiteBalance: nextRespite,
          ownedTokenIds: [...ownedMerchantItemIds, listing.nftTokenId],
        });
      }
      if (listing.sellerNearAccount) {
        void creditSellerRespiteInSupabase(listing.sellerNearAccount, listingPriceRespite);
      }
    }

    const sellCercoinFallback = Math.max(15, Math.round(listingPriceRespite * 2));
    const reclaimedFish: CaughtFishItem = {
      id: `fish-nft-${Date.now()}`,
      speciesId: listing.speciesId,
      speciesName: listing.speciesName,
      waterZone: listing.waterZone,
      waterZoneLabel: listing.waterZoneLabel,
      rarity: listing.rarity,
      weightKg: listing.weightKg,
      sellValueCercoin: sellCercoinFallback,
      sellValueCerbuck: sellCercoinFallback,
      mintFeeCerbuck: 0,
      suggestedRespitePrice: listingPriceRespite,
      colorHex: listing.colorHex,
      loreTag: `Acquired on P2P Fish NFT Marketplace (Original Angler: ${listing.caughtByAccount}).`,
      caughtByAccount: listing.caughtByAccount,
      caughtAtIso: listing.listedAtIso,
      isMintedNft: true,
      nftTokenId: listing.nftTokenId,
      nearTxHash: res.txHash,
    };

    setCaughtFishBucket((prev) => [reclaimedFish, ...prev]);
    setFishMarketListings((prev) => {
      const next = prev.filter((l) => l.listingId !== listing.listingId);
      if (resolvedActor) {
        void syncFishMarketplaceListingsToSupabase({
          listings: next,
          removedListingId: listing.listingId,
          transaction: {
            merchant_id: 'beach_house',
            actor_near_account: resolvedActor,
            action_type: isOwnListing ? 'unlist_fish_nft' : 'buy_fish_nft',
            item_id: listing.speciesId,
            nep245_token_id: listing.nftTokenId,
            currency: 'RESPITE',
            amount: isOwnListing ? 0 : listingPriceRespite,
            unit_price: listingPriceRespite,
            reasoning_summary: isOwnListing
              ? `${resolvedActor} unlisted ${listing.speciesName} (${listing.weightKg} kg) from Marketplace.`
              : `${resolvedActor} bought ${listing.speciesName} NFT (${listing.weightKg} kg) from ${listing.sellerNearAccount} for ${listingPriceRespite} RESPITE.`,
            near_tx_hash: res.txHash,
          },
        });
      }
      return next;
    });
    void refreshFishMarketplaceFromChainAndDb();
    return true;
  };

  const handleListCollectionPassOnMarket = async (
    priceRespiteInput: number,
  ): Promise<{ ok: boolean; error?: string }> => {
    const actorAccount = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
    if (!actorAccount || !isValidSolanaAddress(actorAccount)) {
      const err = 'Connect a Solana wallet first to list your Collection Pass.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }
    const storedRecord =
      citizenPassportRecord ?? readCitizenPassportRecord(actorAccount);
    const ownsPass =
      Boolean(storedRecord) ||
      ownedMerchantItemIdsRef.current.includes(SOLANA_CITIZEN_PASSPORT_ITEM_ID);
    const alreadyListed = collectionPassListings.some(
      (l) =>
        normalizePassportAccountKey(l.sellerWallet) ===
        normalizePassportAccountKey(actorAccount),
    );
    if (!ownsPass || alreadyListed) {
      const err = alreadyListed
        ? 'Your wallet already has an active Collection Pass listing.'
        : 'You need an immutable Collection Pass in this wallet to list.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }

    // Recover deterministic passport metadata if owned in Supabase profile but missing from local cache
    const existingRecord: CitizenPassportRecord = storedRecord ?? {
      serialId: buildCitizenPassportSerial(actorAccount),
      mintedAtIso: new Date().toISOString(),
      accountKey: actorAccount,
      displayName: playerDisplayName || 'Collector',
      theme: 'solana_iridescent',
      displayCurrency: 'usd',
      showAchievementBadge: true,
      achievementTitle: 'City Pioneer',
      blinkUrl: '',
      solanaPayUrl: '',
      mintPriceRespite: CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
    };

    const cleanPrice = Math.max(1, Math.round(priceRespiteInput));
    const listingId = `pass-listing-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount,
      methodName: 'list_collection_pass',
      skipConfirm: true,
      lamports: 0n,
      args: {
        listing_id: listingId,
        token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        serial_id: existingRecord.serialId,
        price: String(cleanPrice),
      },
      tokenAmountUi: cleanPrice,
      tokenSymbol: 'RESPITE',
      amountUsd: respiteToUsd(cleanPrice),
    });
    if (!res.ok || !res.txHash) {
      const err = res.error || lastWalletActionErrorRef.current || 'Listing transaction failed or was cancelled.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }

    const resolvedActor = normalizeSolanaAddress(res.signerAccountId || actorAccount);
    const newListing: CollectionPassMarketListing = {
      listingId,
      serialId: existingRecord.serialId,
      mintedAtIso: existingRecord.mintedAtIso,
      sellerWallet: resolvedActor,
      sellerDisplayName: existingRecord.displayName || playerDisplayName || 'Collector',
      avatarUrl:
        readStoredAvatarPhotoUrl() ||
        resolveDefaultPlayerPhotoUrl(characterGender, 'avatar'),
      roleLabel: getAnyRoleBadgeSpec(playerProfileIdentity.roleBadge).label,
      theme: existingRecord.theme,
      displayCurrency: existingRecord.displayCurrency,
      showAchievementBadge: existingRecord.showAchievementBadge,
      achievementTitle: existingRecord.achievementTitle,
      priceRespite: cleanPrice,
      listedAtIso: new Date().toISOString(),
      txSignature: res.txHash,
      mintTxHash: existingRecord.mintTxHash,
      mintExplorerUrl: existingRecord.mintExplorerUrl,
      assetMintAddress: existingRecord.assetMintAddress,
    };

    clearCitizenPassportRecord(resolvedActor);
    clearCitizenPassportRecord(passportAccountKey);
    setCitizenPassportRecord(null);
    const nextOwned = ownedMerchantItemIdsRef.current.filter(
      (id) => id !== SOLANA_CITIZEN_PASSPORT_ITEM_ID,
    );
    ownedMerchantItemIdsRef.current = nextOwned;
    setOwnedMerchantItemIds(nextOwned);

    void syncPlayerBalancesToSupabase({
      nearAccountId: resolvedActor,
      cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
      cercoinBalance,
      respiteBalance: respiteBalanceRef.current,
      ownedTokenIds: nextOwned,
    });

    const nextListings = [
      newListing,
      ...collectionPassListings.filter((item) => item.listingId !== newListing.listingId),
    ];
    setCollectionPassListings(nextListings);
    void syncCollectionPassMarketplaceListingsToSupabase({
      listings: nextListings,
      upsertListing: newListing,
      actorWalletAddress: resolvedActor,
      txSignature: res.txHash,
      transaction: {
        actor_wallet_address: resolvedActor,
        action_type: 'list_collection_pass',
        item_id: existingRecord.serialId,
        collectible_token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        currency: 'RESPITE',
        amount: cleanPrice,
        unit_price: cleanPrice,
        reasoning_summary: `Listed immutable Collection Pass (${existingRecord.serialId}) on Cerria Marketplace for ${cleanPrice} RESPITE.`,
        tx_signature: res.txHash,
      },
    });
    return { ok: true };
  };

  const handleBuyCollectionPassFromMarket = async (
    listing: CollectionPassMarketListing,
  ): Promise<{ ok: boolean; error?: string }> => {
    const actorAccount = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
    const ownership = walletHasOwnedOrListedCollectionPass({
      accountKey: actorAccount,
      passportRecord: citizenPassportRecord,
      ownedItemIds: ownedMerchantItemIdsRef.current,
      activeListings: collectionPassListings,
    });
    const check = canBuyCollectionPassListing({
      listing,
      buyerWallet: actorAccount,
      buyerHoldsOrListsPass: ownership.hasAnyPass,
      buyerRespiteBalance: respiteBalanceRef.current,
    });
    if (!check.allowed || check.isOwnListing) {
      const err = check.reason || 'Cannot buy this Collection Pass listing.';
      if (check.reason) showLocalSystemToast(check.reason);
      return { ok: false, error: err };
    }

    // Settled in RESPITE: send memo attestation (lamports: 0n) so buyer is NOT double-charged SOL + RESPITE.
    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount,
      methodName: 'buy_collection_pass',
      args: {
        listing_id: listing.listingId,
        token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        serial_id: listing.serialId,
        seller: listing.sellerWallet,
        price: String(listing.priceRespite),
      },
      lamports: 0n,
      tokenAmountUi: listing.priceRespite,
      tokenSymbol: 'RESPITE',
      amountUsd: respiteToUsd(listing.priceRespite),
    });
    if (!res.ok || !res.txHash) {
      const err = res.error || lastWalletActionErrorRef.current || 'Purchase transaction failed or was cancelled.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }

    const resolvedActor = normalizeSolanaAddress(res.signerAccountId || actorAccount);

    // Atomically verify & remove the listing in Supabase before debiting buyer / granting pass
    const claimRes = await claimAndRemoveCollectionPassListingFromSupabase({
      listingId: listing.listingId,
      expectedSellerWallet: listing.sellerWallet,
      actorWalletAddress: resolvedActor,
      txSignature: res.txHash,
      transaction: {
        actor_wallet_address: resolvedActor,
        action_type: 'buy_collection_pass',
        item_id: listing.serialId,
        collectible_token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        currency: 'RESPITE',
        amount: listing.priceRespite,
        unit_price: listing.priceRespite,
        reasoning_summary: `Bought Collection Pass (${listing.serialId}) from ${listing.sellerDisplayName} for ${listing.priceRespite} RESPITE.`,
        tx_signature: res.txHash,
      },
    });
    if (claimRes.alreadySold) {
      setCollectionPassListings(claimRes.remainingListings);
      const err = 'This Collection Pass was already sold or unlisted.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }

    const nextRespite = Math.max(
      0,
      Math.round((respiteBalanceRef.current - listing.priceRespite) * 100) / 100,
    );
    respiteBalanceRef.current = nextRespite;
    setRespiteBalance(nextRespite);

    const transferredRecord = buildPassportRecordFromMarketListing({
      listing,
      newOwnerWallet: resolvedActor,
      newOwnerDisplayName: playerDisplayName || 'Collector',
      txHash: res.txHash,
      explorerUrl: res.explorerUrl,
    });
    saveCitizenPassportRecord(transferredRecord);
    setCitizenPassportRecord(transferredRecord);

    const nextOwned = ownedMerchantItemIdsRef.current.includes(
      SOLANA_CITIZEN_PASSPORT_ITEM_ID,
    )
      ? ownedMerchantItemIdsRef.current
      : [...ownedMerchantItemIdsRef.current, SOLANA_CITIZEN_PASSPORT_ITEM_ID];
    ownedMerchantItemIdsRef.current = nextOwned;
    setOwnedMerchantItemIds(nextOwned);

    // Persist buyer debit + credit seller payout in RESPITE
    void syncPlayerBalancesToSupabase({
      nearAccountId: resolvedActor,
      cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
      cercoinBalance,
      respiteBalance: nextRespite,
      ownedTokenIds: nextOwned,
    });
    void creditSellerRespiteInSupabase(listing.sellerWallet, listing.priceRespite);

    setCollectionPassListings(claimRes.remainingListings);
    grantPlayerXp(25, `Collection Pass Acquired (${listing.serialId})`);
    return { ok: true };
  };

  const handleUnlistCollectionPassFromMarket = async (
    listing: CollectionPassMarketListing,
  ): Promise<{ ok: boolean; error?: string }> => {
    const actorAccount = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
    if (
      !actorAccount ||
      normalizePassportAccountKey(listing.sellerWallet) !==
        normalizePassportAccountKey(actorAccount)
    ) {
      return { ok: false, error: 'Only the seller wallet can cancel this listing.' };
    }

    const res = await executeSolanaMarketAction({
      signerAccountId: actorAccount,
      methodName: 'unlist_collection_pass',
      skipConfirm: true,
      lamports: 0n,
      args: {
        listing_id: listing.listingId,
        token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        serial_id: listing.serialId,
      },
      tokenSymbol: 'RESPITE',
    });
    if (!res.ok || !res.txHash) {
      const err = res.error || lastWalletActionErrorRef.current || 'Unlist transaction failed or was cancelled.';
      showLocalSystemToast(err);
      return { ok: false, error: err };
    }

    const resolvedActor = normalizeSolanaAddress(res.signerAccountId || actorAccount);
    const restoredRecord = buildPassportRecordFromMarketListing({
      listing,
      newOwnerWallet: resolvedActor,
      newOwnerDisplayName: listing.sellerDisplayName || playerDisplayName || 'Collector',
      txHash: listing.mintTxHash || res.txHash,
      explorerUrl: listing.mintExplorerUrl || res.explorerUrl,
    });
    saveCitizenPassportRecord(restoredRecord);
    setCitizenPassportRecord(restoredRecord);

    const nextOwned = ownedMerchantItemIdsRef.current.includes(
      SOLANA_CITIZEN_PASSPORT_ITEM_ID,
    )
      ? ownedMerchantItemIdsRef.current
      : [...ownedMerchantItemIdsRef.current, SOLANA_CITIZEN_PASSPORT_ITEM_ID];
    ownedMerchantItemIdsRef.current = nextOwned;
    setOwnedMerchantItemIds(nextOwned);

    void syncPlayerBalancesToSupabase({
      nearAccountId: resolvedActor,
      cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
      cercoinBalance,
      respiteBalance: respiteBalanceRef.current,
      ownedTokenIds: nextOwned,
    });

    const nextListings = collectionPassListings.filter((item) => item.listingId !== listing.listingId);
    setCollectionPassListings(nextListings);
    void syncCollectionPassMarketplaceListingsToSupabase({
      listings: nextListings,
      removedListingId: listing.listingId,
      actorWalletAddress: resolvedActor,
      txSignature: res.txHash,
      transaction: {
        actor_wallet_address: resolvedActor,
        action_type: 'unlist_collection_pass',
        item_id: listing.serialId,
        collectible_token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
        currency: 'RESPITE',
        amount: 0,
        unit_price: listing.priceRespite,
        reasoning_summary: `Cancelled Collection Pass (${listing.serialId}) listing and returned pass to wallet.`,
        tx_signature: res.txHash,
      },
    });
    return { ok: true };
  };

  const handleLogOutAccount = (shouldCloseSmartphone: boolean) => {
    void disconnectExternalSolanaWallet();
    void signOutSupabaseAuth();
    if (privyAuthenticated) {
      void privyLogout();
    }
    respiteHydratedForWalletRef.current = "";
    lastBalanceWalletRef.current = "";
    setActiveWalletSource(null);
    setUsdcBalance(0);
    setConnectedGoogleEmail("");
    setNearTestnetBalance(0);
    respiteBalanceRef.current = 0;
    setRespiteBalance(0);
    setCercoinBalance(0);
    restoreCerbuckFromProfile(0);
    setHasHouseOwnership(false);
    setOwnedHouseStyle(null);
    setIsOnChainHouseStyleLocked(false);
    setHud((prev) => ({
      ...prev,
      nearWalletConnected: false,
      nearWalletId: "",
      nearHasGamepassNft: false,
      nearGamepassTokenId: null,
    }));
    setPlayerUid("");
    setCaughtFishBucket([]);
    clearAccountScopedLocalCaches();
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("bb_explicit_logged_out_v1", "1");
        window.localStorage.removeItem("bb_connected_google_email_v2");
        window.localStorage.removeItem("bb_last_connected_wallet_id_v2");
      } catch {
        // ignore
      }
    }
    dispatchBuddyAction("nearDisconnectSession");
    setTutorialStage("none");
    setIsWalletPinUnlocked(false);
    setIsPersonalWalletModalOpen(false);
    if (shouldCloseSmartphone) closeSmartphone();
    setOnboardingStep("auth_choice");
  };

  const renderPersonalWalletApp = (embeddedInPhone: boolean) => (
    <PersonalWalletPanel
      embeddedInPhone={embeddedInPhone}
      onClose={() => {
        setIsPersonalWalletModalOpen(false);
        setIsWalletPinUnlocked(isWalletPinSessionUnlocked(hud.nearWalletId || ""));
      }}
      isUnlocked={isWalletPinUnlocked}
      onUnlock={() => setIsWalletPinUnlocked(true)}
      onLock={() => setIsWalletPinUnlocked(false)}
      activeTab={personalWalletTab}
      onSelectTab={(tab) => setPersonalWalletTab(tab)}
      connectedGoogleEmail={connectedGoogleEmail}
      walletId={hud.nearWalletId || ""}
      playerUid={playerUid}
      walletConnected={Boolean(hud.nearWalletConnected)}
      isReadOnlyWallet={activeWalletSource === 'read_only'}
      hideBalancesDefault={playerPrivacySettings.hideBalances}
      respiteBalance={respiteBalance}
      solBalance={nearTestnetBalance}
      usdcBalance={usdcBalance}
      solUsdPrice={liveSolUsdPrice}
      cerbuckBalance={effectiveGold}
      cercoinBalance={cercoinBalance}
      onLogOut={() => handleLogOutAccount(embeddedInPhone)}
      onOpenWalletSelector={() => {
        setIsPersonalWalletModalOpen(false);
        if (embeddedInPhone) closeSmartphone();
        setIsNearWalletSelectorOpen(true);
      }}
      respiteTransferRecipient={respiteTransferRecipient}
      onChangeRespiteTransferRecipient={(val) => {
        setRespiteTransferRecipient(val);
        setRespiteTransferStatus(null);
      }}
      respiteTransferAmount={respiteTransferAmount}
      onChangeRespiteTransferAmount={(val) => {
        setRespiteTransferAmount(val);
        setRespiteTransferStatus(null);
      }}
      respiteTransferNote={respiteTransferNote}
      onChangeRespiteTransferNote={(val) => {
        setRespiteTransferNote(val.slice(0, 140));
        setRespiteTransferStatus(null);
      }}
      respiteTransferStatus={respiteTransferStatus}
      onSendRespite={async () => {
        const senderId = normalizeSolanaAddress(hud.nearWalletId || playerUid || "");
        if (!senderId) {
          setRespiteTransferStatus({
            type: "error",
            text: "Connect a Solana wallet before sending RESPITE.",
          });
          return;
        }
        const targetWallet = normalizeSolanaAddress(respiteTransferRecipient);
        if (!targetWallet || !isValidSolanaAddress(targetWallet)) {
          setRespiteTransferStatus({
            type: "error",
            text: "Enter a valid Solana wallet address (32–44 Base58 characters).",
          });
          return;
        }
        const amt = Number(respiteTransferAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
          setRespiteTransferStatus({
            type: "error",
            text: "Enter a positive SOL amount (e.g. 0.01).",
          });
          return;
        }
        const liveSolBal = Number(nearTestnetBalance) || 0;
        if (liveSolBal > 0 && liveSolBal < amt) {
          setRespiteTransferStatus({
            type: "error",
            text: "Not enough SOL available in your wallet.",
          });
          return;
        }
        const cleanNote = respiteTransferNote.trim().slice(0, 140);
        const res = await executeSolanaMarketAction({
          signerAccountId: senderId,
          recipientWallet: targetWallet,
          methodName: "transfer_sol",
          args: {
            receiver_id: targetWallet,
            amount: String(amt),
            memo: cleanNote || "Cerria P2P SOL Transfer",
          },
          lamports: solToLamports(amt),
          tokenAmountUi: amt,
          tokenSymbol: "SOL",
          amountUsd: amt * liveSolUsdPrice,
        });
        if (!res.ok || !res.txHash) {
          setRespiteTransferStatus({
            type: "error",
            text: res.error || "Connect your wallet to send SOL.",
          });
          return;
        }
        const senderDisplay = simplifyDisplayName(playerDisplayName || formatShortSolanaAddress(senderId) || "Citizen") || "Citizen";
        void logMarketTransactionToSupabase({
          actorNearAccount: senderId,
          actionType: "SEND_SOL",
          itemId: targetWallet,
          currency: "SOL",
          amount: amt,
          unitPrice: liveSolUsdPrice,
          reasoningSummary: cleanNote
            ? `Sent ${amt} SOL to ${formatShortSolanaAddress(targetWallet)} · "${cleanNote}"`
            : `Sent ${amt} SOL to ${formatShortSolanaAddress(targetWallet)}`,
          nearTxHash: res.txHash,
        });
        if (!sameSolanaAddress(targetWallet, senderId)) {
          void logMarketTransactionToSupabase({
            actorNearAccount: targetWallet,
            actionType: "RECEIVE_SOL",
            itemId: senderId,
            currency: "SOL",
            amount: amt,
            unitPrice: liveSolUsdPrice,
            reasoningSummary: cleanNote
              ? `Received +${amt} SOL from ${senderDisplay} (${formatShortSolanaAddress(senderId)}) · "${cleanNote}"`
              : `Received +${amt} SOL from ${senderDisplay} (${formatShortSolanaAddress(senderId)})`,
            nearTxHash: res.txHash,
          });
          void createLetterForAccount({
            recipientAccount: targetWallet,
            kind: "certificate",
            title: `Received +${amt} SOL`,
            txHash: res.txHash,
            payload: {
              documentType: "respite_transfer_invoice",
              senderName: senderDisplay,
              senderAccount: senderId,
              sellerName: senderDisplay,
              sellerAccount: senderId,
              buyerAccount: targetWallet,
              itemName: `+${amt.toLocaleString()} RESPITE Transfer`,
              priceAmount: amt,
              priceCurrency: "RESPITE",
              transferNote: cleanNote || undefined,
              body: cleanNote
                ? `${senderDisplay} sent you +${amt.toLocaleString()} RESPITE on-chain with note: "${cleanNote}"`
                : `${senderDisplay} sent you +${amt.toLocaleString()} RESPITE on-chain.`,
            },
          });
        }
        setRespiteTransferStatus({
          type: "success",
          text: `Sent ${amt} RESPITE to ${targetWallet}`,
          txHash: res.txHash,
        });
        setRespiteTransferRecipient("");
        setRespiteTransferNote("");
      }}
      historyFilter={walletHistoryFilter}
      onChangeHistoryFilter={(f) => setWalletHistoryFilter(f)}
      historyItems={walletTransactions.map((tx) => {
        const displayAmount = formatWalletHistoryAmountDisplay(tx);
        const normalizedBadge =
          (displayAmount.badgeCurrency as string) === 'NEAR' ||
          (displayAmount.badgeCurrency as string) === 'USDC'
            ? 'SOL'
            : (displayAmount.badgeCurrency as 'RESPITE' | 'SOL' | 'CERBUCK' | 'CERCOIN');
        return {
          id: tx.id,
          action_type: tx.action_type,
          item_id: tx.item_id,
          reasoning_summary: tx.reasoning_summary,
          created_at: tx.created_at,
          tx_signature: tx.near_tx_hash,
          near_tx_hash: tx.near_tx_hash,
          amountText: displayAmount.amountText,
          badgeCurrency: normalizedBadge,
          actionLabel: formatWalletHistoryActionLabel(tx.action_type),
        };
      })}
      isLoadingHistory={isLoadingWalletTransactions}
      onRefreshHistory={() => {
        void refreshWalletTransactions();
      }}
      pendingTxs={pendingWalletTxs}
      nowMs={pendingTxNowMs}
      onConfirmPendingTx={handleConfirmPendingWalletTx}
      onRejectPendingTx={handleRejectPendingWalletTx}
      cerbuckCostFor10Cercoin={evaluateCerbuckToCercoinExchangeQuote(marketState).cerbuckCostFor10Cercoin}
      onExchangeCerbuckToCercoin={(customCerbuckSpent, customCercoinGranted) => {
        soundEngine.playUiClick();
        const actorAccount = hud.nearWalletId || playerUid;
        if (
          typeof customCerbuckSpent === 'number' &&
          typeof customCercoinGranted === 'number' &&
          customCerbuckSpent > 0 &&
          customCercoinGranted > 0
        ) {
          const quoteNow = evaluateCerbuckToCercoinExchangeQuote(marketState);
          const packets = Math.floor(customCerbuckSpent / Math.max(1, quoteNow.cerbuckCostFor10Cercoin));
          if (packets >= 1) {
            const res = executeCerbuckToCercoinExchangePackets(
              marketState,
              hud.gold,
              cercoinBalance,
              packets,
            );
            if (res.ok) {
              const cerbuckSpent = Math.max(0, hud.gold - res.updatedCerbuck);
              const cercoinGranted = res.updatedCercoin - cercoinBalance;
              dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
              setCercoinBalance(res.updatedCercoin);
              setMarketState(res.updatedState);
              if (actorAccount) {
                void logMarketTransactionToSupabase({
                  merchant_id: 'lobby_cafe',
                  actor_near_account: actorAccount,
                  action_type: 'exchange',
                  currency: 'CERCOIN',
                  amount: cercoinGranted,
                  unit_price: Number((cerbuckSpent / Math.max(1, cercoinGranted)).toFixed(2)),
                  reasoning_summary: `Exchanged ${cerbuckSpent} CerBucks for ${cercoinGranted} CerCoins via Smartphone Wallet`,
                });
                void syncPlayerBalancesToSupabase({
                  nearAccountId: actorAccount,
                  cerbuckBalance: res.updatedCerbuck,
                  cercoinBalance: res.updatedCercoin,
                  respiteBalance,
                });
              }
            }
          }
          return;
        }
        const res = executeCerbuckToCercoinExchange(marketState, hud.gold, cercoinBalance);
        if (res.ok) {
          const cerbuckSpent = Math.max(0, hud.gold - res.updatedCerbuck);
          dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
          setCercoinBalance(res.updatedCercoin);
          setMarketState(res.updatedState);
          if (actorAccount) {
            void logMarketTransactionToSupabase({
              merchant_id: 'lobby_cafe',
              actor_near_account: actorAccount,
              action_type: 'exchange',
              currency: 'CERCOIN',
              amount: res.updatedCercoin - cercoinBalance,
              unit_price: cerbuckSpent,
              reasoning_summary: res.updatedState.lastMarketHeadline,
            });
          }
        }
      }}
      onSwapSolAndRespite={async (direction, amountIn) => {
        const receipt = await handleSwapSolAndRespite(direction, amountIn);
        if (!receipt) {
          return {
            ok: false,
            error:
              lastWalletActionErrorRef.current ||
              'Swap could not be completed. Check your wallet connection and balance.',
            amountOut: 0,
          };
        }
        return {
          ok: true,
          txHash: receipt.txHash,
          amountOut: direction === 'respite_to_sol' ? receipt.solAmount : receipt.respiteAmount,
        };
      }}
      starterPassClaimed={hanaWelcomeNearClaimed}
      onClaimStarterPass={handleClaimHanaWelcomeNear}
      showSwapGuide={showWalletSwapGuide}
      onDismissSwapGuide={() => setShowWalletSwapGuide(false)}
    />
  );

  const renderMyThingsApp = (embeddedInPhone: boolean) => {
    const ownedWalletHouseStyle = ownedHouseStyle ?? houseArchitectureStyle;
    const houseDisplay = getHouseStyleDisplaySpec(ownedWalletHouseStyle);
    const houseAccountBadgeLabel = (() => {
      const raw = onChainDeedLedger?.sub_account_id || nep171Ledger.subAccountId || "";
      const m = raw.match(/estate-0*(\d+)/i);
      return m ? `#${parseInt(m[1], 10)}` : "Active";
    })();
    const playerListedFish = fishMarketListings.filter(
      (l) =>
        Boolean(hud.nearWalletId) &&
        l.sellerNearAccount.toLowerCase() === (hud.nearWalletId || "").toLowerCase(),
    );
    const isJoranEquipped = hud.equippedWeapon === "Joran Fishing";

    return (
      <MyThingsPanel
        embeddedInPhone={embeddedInPhone}
        onClose={() => {
          setIsPersonalBagModalOpen(false);
          setIsGearModalOpen(false);
        }}
        activeSection={myThingsTab}
        onSelectSection={setMyThingsTab}
        characterGender={characterGender}
        isWarzone={hud.worldMode === "warzone"}
        isFishingRodEquipped={isJoranEquipped}
        onToggleFishingRod={() => {
          if (isJoranEquipped) {
            setIsChargingCast(false);
            setIsHoldingReel(false);
            setFishingMinigame(null);
            setFishingHintMessage(null);
            setFishingPhase("idle");
            dispatchBuddyAction("qcEquipWeapon:unarmed");
          } else {
            dispatchBuddyAction("qcEquipWeapon:fishing_rod");
          }
        }}
        ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
        ownedGiftItemIds={effectiveOwnedCafeFoodIds}
        placedFurnitureCounts={placedFurnitureCounts}
        ownedApparelIds={effectiveOwnedApparelIds}
        onOpenWardrobe={() => {
          setIsPersonalBagModalOpen(false);
          setIsGearModalOpen(false);
          if (embeddedInPhone) closeSmartphone();
          setIsWardrobeStudioOpen(true);
        }}
        ownedScooterIds={effectiveOwnedScooterIds}
        equippedScooterKind={equippedScooterKind}
        onToggleScooter={(kind) => {
          if (equippedScooterKind === kind) {
            dispatchBuddyAction("unequipScooter");
          } else {
            dispatchBuddyAction(`equipScooter:${kind}`);
          }
          setIsGearModalOpen(false);
          setIsPersonalBagModalOpen(false);
          if (embeddedInPhone) closeSmartphone();
        }}
        getScooterPortraitUrl={getOrRenderScooterPortraitUrl}
        hasHouseOwnership={hasHouseOwnership}
        houseTitle={houseDisplay.title}
        houseImageSrc={houseDisplay.imageSrc}
        houseStyleKey={ownedWalletHouseStyle}
        houseAccountBadgeLabel={houseAccountBadgeLabel}
        houseAccountSummary={
          onChainDeedLedger
            ? {
                ready: `${onChainDeedLedger.pending_payout_respite}R`,
                earned: `${onChainDeedLedger.total_earned_respite}R`,
                paid: `${onChainDeedLedger.total_paid_out_respite}R`,
                history: onChainDeedLedger.ownership_history.slice(-2).map((rec) => ({
                  epoch: rec.new_key_epoch,
                  amount: `${rec.transferred_treasury_respite}R`,
                })),
              }
            : null
        }
        isLoadingHouseAccount={isLoadingDeedLedger}
        isHouseAccountBusy={isDeedLedgerTxBusy}
        canAddToHouseAccount={respiteBalance >= 5}
        canCollectHouseAccount={
          Number(onChainDeedLedger?.pending_payout_respite || "0") > 0
        }
        houseAccountFeedback={
          deedLedgerActionFeedback
            ? {
                type: deedLedgerActionFeedback.type,
                text: deedLedgerActionFeedback.text,
                receiptUrl: deedLedgerActionFeedback.txHash
                  ? getSolscanTxUrl(deedLedgerActionFeedback.txHash, walletClusterChoice)
                  : undefined,
              }
            : null
        }
        onAddHouseAccountFunds={() => {
          void (async () => {
            if (!onChainDeedLedger) return;
            const signer = hud.nearWalletId || playerUid || "";
            const deedTokenId = hud.nearGamepassTokenId || onChainDeedLedger.token_id;
            if (!signer || !deedTokenId) return;
            setIsDeedLedgerTxBusy(true);
            setDeedLedgerActionFeedback(null);
            try {
              const tx = await executeSolanaMarketAction({
                signerAccountId: signer,
                methodName: "fund_deed_royalty",
                args: { token_id: deedTokenId, amount: "5" },
                tokenAmountUi: 5,
                tokenSymbol: "RESPITE",
                amountUsd: respiteToUsd(5),
              });
              if (!tx.ok) {
                setDeedLedgerActionFeedback({
                  type: "error",
                  text: tx.error || "Could not add funds to your house account.",
                });
                return;
              }
              void logMarketTransactionToSupabase({
                merchant_id: "lobby_cafe",
                actor_near_account: signer,
                action_type: "FUND_DEED_ROYALTY",
                item_id: deedTokenId,
                currency: "RESPITE",
                amount: 5,
                unit_price: 1,
                reasoning_summary: "Added 5 RESPITE to your house account",
                near_tx_hash: tx.txHash,
              });
              setDeedLedgerActionFeedback({
                type: "success",
                text: "Added 5 R to your house account",
                txHash: tx.txHash,
              });
              await Promise.all([
                refreshOnChainBalances(signer),
                refreshOnChainDeedLedger(deedTokenId),
              ]);
            } finally {
              setIsDeedLedgerTxBusy(false);
            }
          })();
        }}
        onCollectHouseAccount={() => {
          void (async () => {
            if (!onChainDeedLedger) return;
            const signer = hud.nearWalletId || playerUid || "";
            const deedTokenId = hud.nearGamepassTokenId || onChainDeedLedger.token_id;
            if (!signer || !deedTokenId) return;
            setIsDeedLedgerTxBusy(true);
            setDeedLedgerActionFeedback(null);
            try {
              const tx = await executeSolanaMarketAction({
                signerAccountId: signer,
                methodName: "claim_deed_payout",
                args: {
                  token_id: deedTokenId,
                  expected_key_epoch: onChainDeedLedger.key_epoch,
                },
              });
              if (!tx.ok) {
                setDeedLedgerActionFeedback({
                  type: "error",
                  text: tx.error || "Could not collect from your house account.",
                });
                return;
              }
              const payoutAmt = Number(onChainDeedLedger.pending_payout_respite || "0");
              void logMarketTransactionToSupabase({
                merchant_id: "lobby_cafe",
                actor_near_account: signer,
                action_type: "CLAIM_DEED_PAYOUT",
                item_id: deedTokenId,
                currency: "RESPITE",
                amount: payoutAmt,
                unit_price: 1,
                reasoning_summary: `Collected ${payoutAmt} RESPITE from your house`,
                near_tx_hash: tx.txHash,
              });
              setDeedLedgerActionFeedback({
                type: "success",
                text: `Collected +${payoutAmt} R`,
                txHash: tx.txHash,
              });
              await Promise.all([
                refreshOnChainBalances(signer),
                refreshOnChainDeedLedger(deedTokenId),
              ]);
            } finally {
              setIsDeedLedgerTxBusy(false);
            }
          })();
        }}
        onEnterOwnHouse={() => {
          setIsPersonalBagModalOpen(false);
          setIsGearModalOpen(false);
          closeSmartphone();
          handleEnterOwnHouse();
        }}
        onSyncHouseAccount={() => {
          void refreshOnChainDeedLedger();
        }}
        caughtFishBucket={caughtFishBucket}
        playerListedFish={playerListedFish}
        onPreviewFish={setPreview3dFish}
        onReleaseFish={(fishId) => {
          setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fishId));
          setLastCaughtFishToast((prev) => (prev?.id === fishId ? null : prev));
        }}
        placedLotIdByBuildingForm={Object.entries(lotRentalStore.rentalsByLotId).reduce<
          Partial<Record<string, string>>
        >((acc, [lotId, rec]) => {
          const acct = (hud.nearWalletId || playerUid || '').trim().toLowerCase();
          if (
            rec.placedBuildingFormId &&
            acct &&
            rec.renterAccountId.trim().toLowerCase() === acct
          ) {
            acc[rec.placedBuildingFormId] = lotId;
          }
          return acc;
        }, {})}
        hasActiveRentedLot={Object.values(lotRentalStore.rentalsByLotId).some((rec) => {
          const acct = (hud.nearWalletId || playerUid || '').trim().toLowerCase();
          return Boolean(acct) && rec.renterAccountId.trim().toLowerCase() === acct;
        })}
        onPlaceShopBuilding={(formId) => {
          const acct = (hud.nearWalletId || playerUid || '').trim();
          const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
            ([, rec]) =>
              rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
              !rec.placedBuildingFormId,
          )?.[0];
          if (!targetLot || !acct) return;
          const res = placeBuildingFromMyThingsOnLot({
            store: lotRentalStore,
            lotId: targetLot,
            accountId: acct,
            buildingFormId: formId as ShopBuildingFormId,
            ownedCatalogItemIds: ownedMerchantItemIds,
          });
          if (res.ok) {
            setLotRentalStore(res.store);
          }
        }}
        onRemoveShopBuilding={(formId) => {
          const acct = (hud.nearWalletId || playerUid || '').trim();
          const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
            ([, rec]) =>
              rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
              rec.placedBuildingFormId === formId,
          )?.[0];
          if (!targetLot || !acct) return;
          const res = removeBuildingFromLotToInventory({
            store: lotRentalStore,
            lotId: targetLot,
            accountId: acct,
          });
          if (res.ok) {
            setLotRentalStore(res.store);
          }
        }}
        onUploadShopBillboardLogo={(formId, logoUrl) => {
          const acct = (hud.nearWalletId || playerUid || '').trim();
          const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
            ([, rec]) =>
              rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
              rec.placedBuildingFormId === formId,
          )?.[0];
          if (!targetLot || !acct) return;
          const res = setPlacedBuildingBillboardLogo({
            store: lotRentalStore,
            lotId: targetLot,
            actorAccountId: acct,
            logoUrl,
          });
          if (res.ok) {
            setLotRentalStore(res.store);
          }
        }}
        hotbarSlots={effectiveHotbarSlots}
        hotbarCatalog={quickHotbarCatalog}
        onPinHotbarItem={handlePinHotbarItem}
        onUnpinHotbarSlot={handleUnpinHotbarSlot}
        onMoveHotbarSlot={handleMoveHotbarSlot}
        citizenPassportRecord={citizenPassportRecord}
        citizenAvatarUrl={
          readStoredAvatarPhotoUrl() || resolveDefaultPlayerPhotoUrl(characterGender, 'avatar')
        }
        citizenNetWorthUsd={computeCitizenPortfolioNetWorthUsd({
          solBalance: nearTestnetBalance,
          solUsdPrice: liveSolUsdPrice,
          usdcBalance,
          respiteBalance,
          cercoinBalance,
          cerbuckBalance: effectiveGold,
        })}
        onOpenCitizenPassportStudio={() => {
          setIsPersonalBagModalOpen(false);
          setIsGearModalOpen(false);
          if (embeddedInPhone) closeSmartphone();
          setActiveFlagshipPavilionModal('solana_store');
        }}
      />
    );
  };

  const handleDailyMissionShortcutTravel = (
    missionId: DailyMissionId,
    stationId: CityTransitStationId,
  ) => {
    soundEngine.playUiClick();
    setIsDailyMissionsModalOpen(false);
    closeSmartphone();
    if (missionId === 'work_cafe' && isInsideGlasshouseCafe) {
      // Already inside the cafe: the shift can start right here.
      return;
    }
    if (missionId === 'go_fishing' && isInsideHiddenForest) {
      // Already inside Hidden Forest Hollow: fish directly along the river or forest lake.
      return;
    }
    if (isInsidePrivateHouse) {
      dispatchBuddyAction('exitPrivateHouseInterior');
    }
    if (isInsideGlasshouseCafe) {
      dispatchBuddyAction('exitGlasshouseCafe');
    }
    if (isInsideGrandCasino) {
      dispatchBuddyAction('exitGrandCasino');
    }
    if (isInsideHiddenForest) {
      dispatchBuddyAction('exitHiddenForestHollow');
    }
    if (missionId === 'claim_plot_house' || missionId === 'visit_claimed_house') {
      // Reroute apartment missions directly to the player's apartment (or Hana's West Plaza Catalog → Apartments if no deed yet).
      if (hasHouseOwnership || Boolean(hud.nearHasGamepassNft)) {
        handleEnterOwnHouse();
      } else {
        openWestPlazaCatalog('apartments');
      }
      return;
    }
    if (hud.worldMode === 'warzone') return;
    const def = DAILY_MISSIONS_CATALOG.find((m) => m.id === missionId);
    const isHanaMission =
      missionId === 'meet_hana' || missionId === 'buy_house' || missionId === 'buy_scooter';
    if (isHanaMission) {
      const nextGuide = {
        missionId,
        title: def?.title ?? 'Meet Hana at West Plaza',
        stage: 'direct' as const,
        finalX: 0,
        finalZ: 0,
        stationId: null as CityTransitStationId | null,
        roadRoute: false,
      };
      missionGuideRef.current = nextGuide;
      setMissionGuide(nextGuide);
      setMissionGuideDistanceM(null);
      window.dispatchEvent(
        new CustomEvent('set-tutorial-waypoint', {
          detail: {
            target: 'hana',
            color: '#22ff5e',
            trackMissionGuide: true,
          },
        }),
      );
      return;
    }
    let finalX = 0;
    let finalZ = 0;
    let guideStationId: CityTransitStationId | null = null;
    let acceptStationIds: CityTransitStationId[] | undefined;
    let stationLabel: string | undefined;
    let waypointTarget: 'hana' | 'kai' | 'tari' | 'coord' = 'coord';
    if (missionId === 'meet_kai') {
      finalX = 85.8;
      finalZ = 60.0;
      guideStationId = 'kai_fish_market';
      acceptStationIds = ['kai_fish_market', 'beachfront_harbor'];
      stationLabel = 'Kai Fish Market';
      waypointTarget = 'kai';
    } else if (missionId === 'go_fishing') {
      // Primary beginner fishing spot: NW Fishing Lake (walkable directly from West Plaza / Central Park).
      finalX = -42.2;
      finalZ = -6.5;
      guideStationId = 'nw_fishing_lake';
      acceptStationIds = ['nw_fishing_lake', 'kai_fish_market', 'beachfront_harbor'];
      stationLabel = 'NW Fishing Lake';
    } else if (missionId === 'work_cafe') {
      // Glasshouse Cafe entrance door -> continues directly to Tari inside the cafe!
      finalX = -90.55;
      finalZ = 22.35;
      guideStationId = 'glasshouse_cafe';
      acceptStationIds = ['glasshouse_cafe', 'central_plaza'];
      stationLabel = 'Glasshouse Cafe';
      waypointTarget = 'tari';
    } else {
      const dest = getCityTransitDestinationById(stationId);
      finalX = dest.spawnX;
      finalZ = dest.spawnZ;
      guideStationId = stationId;
      acceptStationIds = [stationId];
      stationLabel = dest.shortTitle;
    }
    // If the player is already close to the destination (e.g. West Plaza / Central Park for Glasshouse Cafe or NW Lake,
    // or already at Beachfront Harbor), guide straight to the NPC/spot without routing through a Transit Kiosk.
    const livePlayerDot = hudRef.current.radarDots.find((d) => d.kind === 'player');
    if (livePlayerDot && guideStationId !== null) {
      if (missionId === 'go_fishing') {
        const distToNwLake = Math.hypot(livePlayerDot.x - -42.2, livePlayerDot.z - -6.5);
        const distToHarborPier = Math.hypot(livePlayerDot.x - 86.85, livePlayerDot.z - 65.65);
        if (distToHarborPier <= 85 && distToHarborPier < distToNwLake) {
          finalX = 86.85;
          finalZ = 65.65;
          guideStationId = null;
        } else if (distToNwLake <= 105) {
          guideStationId = null;
        }
      } else if (Math.hypot(livePlayerDot.x - finalX, livePlayerDot.z - finalZ) <= 85) {
        guideStationId = null;
      }
    }
    // Electric Scooter Bike owners ride instead of teleporting via kiosk;
    // players with only the starter Push Scooter are guided to the nearest City Transit Kiosk.
    const hasElectricScooterBike = ownedScooterIds.includes('nft_urban_electric_scooter_bike');
    let roadRoute = false;
    if (
      guideStationId !== null &&
      hasElectricScooterBike &&
      (missionId === 'meet_kai' || missionId === 'go_fishing')
    ) {
      guideStationId = null;
      roadRoute = true;
    }
    // Far missions guide to the nearest transit kiosk first (leg 1); when the
    // tram arrives at a matching mission station, leg 2 guides directly to the live NPC/target.
    const farGuide = guideStationId !== null;
    const nextGuide = {
      missionId,
      title: def?.title ?? 'Daily Mission',
      stage: farGuide ? ('to_kiosk' as const) : ('direct' as const),
      finalX,
      finalZ,
      stationId: guideStationId,
      acceptStationIds,
      stationLabel,
      roadRoute,
      waypointTarget,
    };
    missionGuideRef.current = nextGuide;
    setMissionGuide(nextGuide);
    setMissionGuideDistanceM(null);
    window.dispatchEvent(
      new CustomEvent('set-tutorial-waypoint', {
        detail: farGuide
          ? { target: 'kiosk', color: '#22ff5e' }
          : !roadRoute && (waypointTarget === 'kai' || waypointTarget === 'tari')
            ? {
                target: waypointTarget,
                color: '#22ff5e',
                trackMissionGuide: true,
              }
            : {
                target: 'coord',
                x: finalX,
                z: finalZ,
                color: '#22ff5e',
                roadRoute,
              },
      }),
    );
  };

  const pendingIncomingFriendRequests = useMemo(
    () =>
      extractPendingIncomingFriendRequests({
        letters: inboxLetters,
        liveSignals: liveIncomingFriendSignals,
        socialGraph: playerSocialGraph,
        blockedPlayers: playerPrivacySettings.blockedPlayers,
      }),
    [
      inboxLetters,
      liveIncomingFriendSignals,
      playerSocialGraph,
      playerPrivacySettings.blockedPlayers,
    ],
  );

  const socialChatCommonProps = {
    playerName: playerDisplayName || 'YOU',
    playerUid: hud.nearWalletId || playerUid,
    onChangePlayerName: handleUpdatePlayerUsername,
    nearbyUsers: hud.nearbyRadiusUsers ?? [],
    selectedPrivateUser,
    onSelectPrivateUser: setSelectedPrivateUser,
    chatMessages,
    unreadPrivateCount,
    onClearUnreadPrivate: () => {
      setUnreadPrivateCount(0);
      setActivePrivateNotificationToast(null);
    },
    kaiRawFishCount: caughtFishBucket.filter((f) => !f.isMintedNft).length,
    kaiHasMet: kaiPhoneState.met,
    onCallKai: () => {
      closeSmartphone();
      openKaiChatFromPhone();
    },
    onMeetKai: () => {
      soundEngine.playUiClick();
      setIsSocialChatModalOpen(false);
      closeSmartphone();
    },
    playerBubbleBgColor: chatBubbleBgColor,
    playerBubbleTextColor: chatBubbleTextColor,
    isMuted,
    audioVolumePct,
    onToggleAudio: handleToggleAudio,
    onChangeVolumePct: handleChangeVolumePct,
    graphicsQuality,
    onChangeGraphicsQuality: handleChangeGraphicsQuality,
    privacySettings: playerPrivacySettings,
    onUpdatePrivacySettings: handleUpdatePlayerPrivacySettings,
    onUnblockPlayer: handleUnblockPlayer,
    connectedAccountEmail: connectedGoogleEmail,
    onLogOut: () => handleLogOutAccount(true),
    onChangeBubbleBgColor: (hex: string) => {
      soundEngine.playUiClick();
      setChatBubbleBgColor(hex);
      window.dispatchEvent(
        new CustomEvent('update-social-bubble-style', {
          detail: { bgColor: hex, textColor: chatBubbleTextColor },
        }),
      );
    },
    onChangeBubbleTextColor: (hex: string) => {
      soundEngine.playUiClick();
      setChatBubbleTextColor(hex);
      window.dispatchEvent(
        new CustomEvent('update-social-bubble-style', {
          detail: { bgColor: chatBubbleBgColor, textColor: hex },
        }),
      );
    },
    onSendPublicChat: (text: string) => {
      publishPlayerSocialMessage({ text });
    },
    onSendPrivateChat: (recipient: NearbyEntityUser, text: string) => {
      if (recipient.isNpc) return;
      publishPlayerSocialMessage({ text, recipient });
    },
    onUnreadLettersCountChange: (count: number) => {
      setUnreadLetterCount(count);
    },
    onAcceptTradeOfferLetter: async (letter: CerriaLetter): Promise<boolean> => {
      const listingId = letter.payload.tradeListingId?.trim();
      if (!listingId) return false;
      const listing = propertyListings.find(
        (item) => item.id === listingId && item.status === 'active',
      );
      if (!listing) return false;
      return handleBuyPropertyListing(listing);
    },
    onAcceptFriendRequestLetter: handleAcceptFriendRequestLetter,
    onLettersLoaded: handleReconcileLettersForFriends,
    socialGraph: playerSocialGraph,
    pendingIncomingFriendRequests,
    respondingFriendRequestAccount,
    onRespondIncomingFriendRequest: handleRespondIncomingFriendRequest,
    onSendFriendRequest: handleSendFriendRequest,
    onRemoveFriend: handleRemoveFriend,
    onToggleFollowPlayer: handleToggleFollowPlayer,
    onOpenPlayerProfile: (user: NearbyEntityUser) => {
      openSmartphoneApp('profile', { profileTarget: user });
    },
    npcClosenessStore,
    onCallNpcForJob: (kind: CitizenJobKind) => {
      closeSmartphone();
      handleStartCitizenJob(kind);
    },
  };

  const playerListedFishCount = fishMarketListings.filter(
    (l) =>
      Boolean(hud.nearWalletId) &&
      l.sellerNearAccount.toLowerCase() === (hud.nearWalletId || '').toLowerCase(),
  ).length;

  const currentLocationLabel =
    worldMode === 'warzone'
      ? 'Warzone Arena'
      : isInsidePrivateHouse
        ? isSampleHouseView
          ? 'Model House'
          : 'Private House'
        : isInsideGlasshouseCafe
          ? 'Glasshouse Cafe'
          : isInsideGrandCasino
            ? 'Grand Casino'
            : isInsideHiddenForest
              ? 'Hidden Forest Hollow'
              : resolveCityDistrictLabelAtPosition(
                  hud.playerWorldX ?? -85,
                  hud.playerWorldZ ?? 0,
                );

  const characterProfileCommonProps = {
    targetUser: profileTargetUser,
    playerUid: hud.nearWalletId || playerUid,
    connectedAccountEmail: connectedGoogleEmail,
    characterGender,
    playerTeam: hud.playerTeam ?? ('blue' as const),
    currentDistrict: currentLocationLabel,
    hasHouseOwnership,
    ownedMerchantItemIds,
    ownedApparelIds,
    ownedScooterIds,
    caughtFishCount: caughtFishBucket.length,
    listedFishCount: playerListedFishCount,
    playerLevel: levelProgress.level,
    playerXpLabel: `${levelProgress.currentLevelXp}/${levelProgress.xpForNextLevel} XP`,
    cerbuckBalance: hud.gold,
    onChangePlayerName: handleUpdatePlayerUsername,
    profileIdentity: playerProfileIdentity,
    onChangeProfileIdentity: handleUpdatePlayerProfileIdentity,
    privacySettings: playerPrivacySettings,
    onBlockPlayer: handleBlockPlayer,
    onUnblockPlayer: handleUnblockPlayer,
    socialGraph: playerSocialGraph,
    onSendFriendRequest: handleSendFriendRequest,
    onRemoveFriend: handleRemoveFriend,
    onToggleFollowPlayer: handleToggleFollowPlayer,
    onTalkNpc: (user: NearbyEntityUser) => {
      soundEngine.playUiClick();
      window.dispatchEvent(
        new CustomEvent('npc-attention-pause', { detail: { id: user.id } }),
      );
      closeSmartphone();
      setIsProfileModalOpen(false);
      setProfileTargetUser(null);
      openCitizenDialogueForId(String(user.id), 'sesi_chat');
    },
    isSelfVerifiedCitizen: hasVerifiedCitizenPassport,
  };

  const ownHouseAvailable = Boolean(hasHouseOwnership || hud.nearHasGamepassNft);
  const effectiveOwnHouseStyle = ownedHouseStyle ?? houseArchitectureStyle;
  const activeOwnApartmentAccessKey =
    onChainDeedLedger?.token_id || effectiveOwnHouseStyle || 'glass_modern';
  const activeOwnApartmentVisitPermission = getApartmentVisitPermissionForApartment(
    playerPrivacySettings,
    activeOwnApartmentAccessKey,
  );
  const publicApartmentsList = useMemo<PublicApartmentEntry[]>(() => {
    const list: PublicApartmentEntry[] = [];
    // Only show real player-owned apartments whose Visitor Access privacy is set to Public ('everyone').
    if (!isGuestTourMode && ownHouseAvailable && activeOwnApartmentVisitPermission === 'everyone') {
      list.push({
        id: 'public_own_apartment',
        title: `${playerDisplayName || 'My'}'s Residence`,
        shortTitle: `${playerDisplayName || 'My'}'s Apartment`,
        ownerName: `${playerDisplayName || 'You'} (You)`,
        styleLabel: 'Glass Modern',
        tag: 'YOUR OPEN HOUSE',
        description:
          'Your apartment is currently set to Public (Open House) in its inside Visitor Access controls.',
        imageUrl: '/assets/kiosk/glass_modern_exterior.jpg',
        architectureStyle: effectiveOwnHouseStyle,
        isOwnApartment: true,
      });
    }
    return list;
  }, [
    isGuestTourMode,
    ownHouseAvailable,
    activeOwnApartmentVisitPermission,
    playerDisplayName,
    effectiveOwnHouseStyle,
  ]);

  const showWorldChatTopFeed = shouldShowWorldChatTopFeed({
    isPreloadComplete,
    onboardingStep,
    westPlazaIntroLoading: liveWorldTransitionPhase !== 'idle' || hanaTourPhase !== 'none',
    playMode,
    worldMode,
    isInsidePrivateHouse,
    isInsideGlasshouseCafe,
    isInsideGrandCasino,
    activeSpecialModal,
    activeTeleportKioskModal,
    hasDistrictCatalogOpen: activeDistrictPlazaCatalog !== null,
    isCitizenDialogueOpen,
    isSmartphoneOsOpen,
    isSocialChatModalOpen,
    isWardrobeStudioOpen,
    isTramRideCutsceneActive: Boolean(tramRideCutsceneUi?.active),
    cameraMode: onboardingStep === 'fly_to_plaza' ? 'fly_to_plaza' : 'none',
  });

  const [worldChatFeedNowMs, setWorldChatFeedNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setWorldChatFeedNowMs(Date.now());
  }, [chatMessages]);

  const worldChatTopFeedItems = useMemo(
    () =>
      buildWorldChatTopFeedItems({
        chatMessages,
        blockedPlayers: playerPrivacySettings.blockedPlayers,
        localPlayerName: playerDisplayName || 'Cerria Citizen',
        localPlayerUid: hud.nearWalletId || playerUid,
        maxItems: 3,
        nowMs: worldChatFeedNowMs,
        maxAgeMs: WORLD_CHAT_HUD_TTL_MS,
      }),
    [
      chatMessages,
      playerPrivacySettings.blockedPlayers,
      playerDisplayName,
      hud.nearWalletId,
      playerUid,
      worldChatFeedNowMs,
    ],
  );

  useEffect(() => {
    if (worldChatTopFeedItems.length === 0) return;
    const oldestVisibleMs = worldChatTopFeedItems.reduce(
      (min, item) => Math.min(min, item.orderMs),
      worldChatTopFeedItems[0].orderMs,
    );
    const msUntilExpiry = Math.max(80, oldestVisibleMs + WORLD_CHAT_HUD_TTL_MS - Date.now() + 40);
    const timer = window.setTimeout(() => {
      setWorldChatFeedNowMs(Date.now());
    }, msUntilExpiry);
    return () => window.clearTimeout(timer);
  }, [worldChatTopFeedItems]);

  return (
    <main
      data-adaptive-device={adaptiveViewport.device}
      data-adaptive-orientation={adaptiveViewport.orientation}
      className="relative w-full h-[100dvh] overflow-hidden select-none"
    >
      {/* 1. 60FPS 3D Cerria Grassland Arena (Persistent Scene Across Transit & World Modes) */}
      <CerriaArena
        key={`arena-${worldTransitionCount}`}
        gameState={gameState}
        playMode={playMode}
        lightingPreset={lightingPreset}
        cameraFovMode={cameraFovMode}
        resetTrigger={resetTrigger}
        worldMode={worldMode}
        initialTeam={worldInitialTeam}
        deployedFromLobby={worldTransitionCount > 0}
        onRequestWorldModeChange={handleRequestWorldModeChange}
        onHudUpdate={setHud}
        onPreloadSceneReady={handlePreloadSceneReady}
        playerSocialGraph={playerSocialGraph}
      />

      {/* Unified Blocking Preload Gate (0% to 100%) */}
      {!isPreloadComplete && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading Game Assets"
          data-preload-gate="true"
          data-preload-progress={preloadProgress}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[100000] flex flex-col items-center justify-center bg-[#0b0e16] text-white pointer-events-auto select-none px-6"
        >
          <div className="w-full max-w-sm flex flex-col items-center gap-4">
            <div className="text-xs font-black uppercase tracking-[0.24em] text-white/80">
              CERRIA
            </div>
            <div className="w-full h-2 bg-[#181b26] border border-white/20 overflow-hidden">
              <div
                className="h-full bg-[#b8ff3c] transition-[width] duration-150 ease-out"
                style={{ width: `${preloadProgress}%` }}
              />
            </div>
            <div className="w-full flex items-center justify-between text-[11px] font-bold tracking-wider uppercase text-white/60 font-mono">
              <span>LOADING ASSETS</span>
              <span data-preload-percent="true" className="text-white">
                {preloadProgress}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Glasshouse Cafe Lazy-Loading Overlay */}
      {isPreloadComplete && !isWorldLoading && isCafeInteriorLoading && (
        <div
          data-cafe-loading="true"
          className="fixed inset-0 z-[140] bg-[#0b0d12] flex flex-col items-center justify-center gap-4 select-none pointer-events-auto"
        >
          <div className="-skew-x-12 px-8 py-4 bg-[#b8ff3c] text-[#0d0f12] border-4 border-[#0d0f12] ring-4 ring-white shadow-[6px_6px_0_#0d0f12] font-black text-2xl sm:text-3xl tracking-widest uppercase">
            <span className="skew-x-12 inline-block">ENTERING CAFE...</span>
          </div>
          <p className="text-xs sm:text-sm font-black tracking-widest uppercase text-white/85">
            Preparing Glasshouse Cafe Interior
          </p>
        </div>
      )}

      {/* Grand Casino Lazy-Loading Overlay */}
      {isPreloadComplete && !isWorldLoading && isCasinoInteriorLoading && (
        <div
          data-casino-loading="true"
          className="fixed inset-0 z-[140] bg-[#160b0d] flex flex-col items-center justify-center gap-4 select-none pointer-events-auto"
        >
          <div className="-skew-x-12 px-8 py-4 bg-[#facc15] text-[#0d0f12] border-4 border-[#0d0f12] ring-4 ring-white shadow-[6px_6px_0_#0d0f12] font-black text-2xl sm:text-3xl tracking-widest uppercase">
            <span className="skew-x-12 inline-block">ENTERING CASINO...</span>
          </div>
          <p className="text-xs sm:text-sm font-black tracking-widest uppercase text-amber-200/90">
            Preparing Luxury Grand Casino Interior
          </p>
        </div>
      )}

      {/* Hidden Forest Hollow Isolated Scene Lazy-Loading Overlay */}
      {isPreloadComplete && !isWorldLoading && isHiddenForestLoading && (
        <div
          data-hidden-forest-loading="true"
          className="fixed inset-0 z-[140] bg-[#071510] flex flex-col items-center justify-center gap-4 select-none pointer-events-auto"
        >
          <div className="-skew-x-12 px-8 py-4 bg-[#34d399] text-[#05140e] border-4 border-[#05140e] ring-4 ring-white shadow-[6px_6px_0_#05140e] font-black text-2xl sm:text-3xl tracking-widest uppercase">
            <span className="skew-x-12 inline-block">ENTERING HIDDEN FOREST HOLLOW...</span>
          </div>
          <p className="text-xs sm:text-sm font-black tracking-widest uppercase text-emerald-200/90">
            Stepping Beyond the Fishing Club Into the Forest Sanctuary
          </p>
        </div>
      )}

      {/* Solo Tutorial -> Live West Plaza Synchronization Loading Overlay */}
      {isPreloadComplete && liveWorldTransitionPhase === 'connecting' && (
        <div
          data-live-world-transition="true"
          className="fixed inset-0 z-[99990] flex flex-col items-center justify-center bg-[#090d16]/94 backdrop-blur-md text-white pointer-events-auto select-none px-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#0e1525]/95 border border-white/16 shadow-[0_24px_64px_rgba(0,0,0,0.65)] p-6 flex flex-col items-center text-center gap-3.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Syncing Live World</span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              Entering Live West Plaza
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Syncing the shared 24h city clock ({formatClock24h(timeOfDayHours)} ·{' '}
              {lightingPreset === 'dawn'
                ? 'Dawn'
                : lightingPreset === 'dusk'
                  ? 'Dusk'
                  : lightingPreset === 'night'
                    ? 'Night'
                    : 'Day'}
              ) and joining online citizens...
            </p>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden mt-1">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] to-[#b8ff3c] transition-all duration-200"
                style={{ width: `${liveWorldTransitionProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Solid Full Scene Transition Loading Overlay */}
      {isPreloadComplete && isWorldLoading && (
        <div
          data-world-loading="true"
          data-target-world-mode={loadingTargetMode ?? worldMode}
          style={{ backgroundColor: '#0b0e16', opacity: 1 }}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#0b0e16] text-white pointer-events-auto select-none"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="-skew-x-12 px-8 py-4 bg-[#b8ff3c] text-[#0d0f12] border-4 border-[#0d0f12] ring-4 ring-white shadow-[6px_6px_0_#0d0f12] font-black text-2xl sm:text-3xl tracking-widest uppercase">
              <span className="skew-x-12 inline-block">LOADING...</span>
            </div>
            <div className="text-xs sm:text-sm font-black tracking-widest uppercase text-[#00d2ff]">
              {(loadingTargetMode ?? worldMode) === 'safezone'
                ? 'ENTERING THE CITY'
                : (loadingTargetMode ?? worldMode) === 'lobby'
                ? 'ENTERING CENTRAL PLAZA'
                : `ENTERING WARZONE (${worldInitialTeam.toUpperCase()} TEAM)`}
            </div>
            {/* Loading Bar */}
            <div className="w-56 sm:w-64 h-2.5 bg-[#14161d] border-2 border-white/70 rounded-full overflow-hidden mt-1 shadow-[2px_2px_0_#000]">
              <div className="h-full bg-[#b8ff3c] w-full" />
            </div>
            <div className="text-[10px] font-bold text-white/60 tracking-wider">
              Preparing area &amp; syncing map...
            </div>
          </div>
        </div>
      )}

      {/* Atmospheric Viewport Color Tint Overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-10 transition-colors duration-700"
        style={{
          backgroundColor: currentAtmosphereViewportTint.colorHex,
          opacity: currentAtmosphereViewportTint.opacity,
        }}
      />

      {/* =====================================================================
          2. LIVE 3D LANDING PAGE (NO-AVATAR CITY TOUR + NEW NEO-COMIC LOGO)
         ===================================================================== */}
      {isPreloadComplete && gameState === 'title' && (
        <section
          aria-label="Cerria Live Landing Page"
          data-live-landing="true"
          className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none"
        >
          {/* Subtle atmospheric edge vignette keeping the live 3D City Tour crystal-clear */}
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/70 pointer-events-none"
          />

          {/* Compact Neo-Comic Top Navigation Bar */}
          <header
            className="relative z-10 flex items-center justify-between px-3 sm:px-8 pb-1"
            style={{ paddingTop: 'max(0.75rem, var(--safe-top))' }}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 pointer-events-auto">
              <div className="-skew-x-6 px-3 sm:px-3.5 py-1.5 bg-[#b8ff3c] text-black border-3 border-black shadow-[4px_4px_0_#000] font-black text-[11px] sm:text-xs uppercase tracking-widest">
                <span className="skew-x-6 inline-block">CERRIA</span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-[#14161d]/90 text-white border-2 border-black shadow-[3px_3px_0_#000] text-[10px] font-black uppercase tracking-widest">
                <span className="w-2 h-2 rounded-full bg-[#b8ff3c] animate-pulse" />
                <span>{SOLANA_CONFIG.cluster === 'devnet' ? 'LIVE DEVNET' : 'LIVE MAINNET'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 pointer-events-auto">
              <HudAudioVolumeControl
                contextId="landing"
                popoverPlacement="bottom"
                hideMusicButton
                isMusicMuted={isMusicMuted}
                isSfxMuted={isMuted}
                musicVolumePct={musicVolumePct}
                sfxVolumePct={audioVolumePct}
                onToggleMusicMute={handleToggleMusic}
                onToggleSfxMute={handleToggleAudio}
                onChangeMusicVolumePct={handleChangeMusicVolumePct}
                onChangeSfxVolumePct={handleChangeVolumePct}
              />

              <button
                type="button"
                data-landing-login-btn="true"
                onClick={() => handleStartGame(false)}
                className="-skew-x-6 px-3 sm:px-4 py-1.5 sm:py-2 bg-white hover:bg-slate-100 text-black border-3 border-black shadow-[4px_4px_0_#000] font-black text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all"
              >
                <span className="skew-x-6 inline-flex items-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                  <span>LOG IN</span>
                </span>
              </button>
            </div>
          </header>

          {/* Center Hero: Brand-New Geometric Neo-Comic Logo + PLAY NOW CTA */}
          <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-4 text-center">
            <div
              className={`pointer-events-auto flex flex-col items-center max-w-xl w-full ${
                adaptiveViewport.isCompactHeight ? 'gap-3' : 'gap-5 sm:gap-6'
              }`}
            >
              {/* Brand-New Custom CERRIA Comic Vector Emblem */}
              <svg
                viewBox="0 0 640 250"
                className={`w-full drop-shadow-[0_14px_24px_rgba(0,0,0,0.6)] ${
                  adaptiveViewport.isCompactHeight
                    ? 'max-w-[340px] max-h-[42dvh]'
                    : 'max-w-[340px] sm:max-w-[460px] lg:max-w-[540px]'
                }`}
                role="img"
                aria-label="CERRIA — Solana × CoinGecko"
              >
                <defs>
                  <linearGradient id="bb-lime-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#d9ff66" />
                    <stop offset="100%" stopColor="#a3ff1e" />
                  </linearGradient>
                  <linearGradient id="bb-cyan-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                  <linearGradient id="sol-cg-ambient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#9945ff" stopOpacity="0.24" />
                    <stop offset="28%" stopColor="#ec4899" stopOpacity="0.14" />
                    <stop offset="50%" stopColor="#111626" stopOpacity="0" />
                    <stop offset="72%" stopColor="#84cc16" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#fde047" stopOpacity="0.22" />
                  </linearGradient>
                  <linearGradient id="sol-cg-border-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22d3ee" />
                    <stop offset="28%" stopColor="#9945ff" />
                    <stop offset="48%" stopColor="#ec4899" />
                    <stop offset="68%" stopColor="#84cc16" />
                    <stop offset="100%" stopColor="#fde047" />
                  </linearGradient>
                  <linearGradient id="sol-mark-cube-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#22d3ee" />
                    <stop offset="52%" stopColor="#9945ff" />
                    <stop offset="100%" stopColor="#ec4899" />
                  </linearGradient>
                  <linearGradient id="cg-gecko-fill" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#25a800" />
                    <stop offset="100%" stopColor="#65e600" />
                  </linearGradient>
                  <clipPath id="cg-hero-coin-clip">
                    <circle cx="0" cy="0" r="16" />
                  </clipPath>
                </defs>

                {/* Top Skewed Eyebrow Ribbon */}
                <g transform="translate(185, 8) skewX(-10)">
                  <rect x="4" y="4" width="268" height="30" fill="#000000" />
                  <rect
                    x="0"
                    y="0"
                    width="268"
                    height="30"
                    fill="#14161d"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                  <text
                    x="134"
                    y="20"
                    textAnchor="middle"
                    fontFamily="'Barlow', sans-serif"
                    fontWeight="900"
                    fontSize="13"
                    letterSpacing="3.5"
                    fill="#38bdf8"
                  >
                    3D SOCIAL CITY
                  </text>
                </g>

                {/* Upper Plate: CERRIA (Crisp White + Heavy Comic Drop Block) */}
                <g transform="translate(52, 46) skewX(-8)">
                  <rect x="10" y="10" width="530" height="88" fill="#000000" />
                  <rect
                    x="0"
                    y="0"
                    width="530"
                    height="88"
                    fill="#14161d"
                    stroke="#ffffff"
                    strokeWidth="5"
                  />
                  <rect x="8" y="8" width="12" height="72" fill="url(#bb-cyan-grad)" />
                  <text
                    x="276"
                    y="67"
                    textAnchor="middle"
                    fontFamily="'Barlow', sans-serif"
                    fontWeight="900"
                    fontStyle="italic"
                    fontSize="74"
                    letterSpacing="6"
                    fill="#ffffff"
                    stroke="#000000"
                    strokeWidth="12"
                    paintOrder="stroke fill"
                  >
                    CERRIA
                  </text>
                </g>

                {/* Lower Plate: Sleek Dark SOLANA × COINGECKO Badge (Dual-Cube Color Theme) */}
                <g transform="translate(99, 134) skewX(-10)">
                  <rect x="10" y="10" width="442" height="68" fill="#000000" />
                  <rect
                    x="0"
                    y="0"
                    width="442"
                    height="68"
                    fill="#111626"
                    stroke="#000000"
                    strokeWidth="6"
                  />
                  {/* Subtle Ambient Dual-Cube Glow (Solana Purple/Pink -> CoinGecko Lime/Yellow) */}
                  <rect x="5" y="5" width="432" height="58" fill="url(#sol-cg-ambient)" />
                  {/* Sleek Dual-Tone Luminous Inner Border */}
                  <rect
                    x="5"
                    y="5"
                    width="432"
                    height="58"
                    fill="none"
                    stroke="url(#sol-cg-border-grad)"
                    strokeWidth="2.5"
                    strokeOpacity="0.88"
                  />

                  {/* Left: Solana 3-Bar Mark (Cyan-Violet-Magenta Gradient) */}
                  <g transform="translate(28, 20.5) scale(0.088)" aria-hidden="true">
                    <path d={SOLANA_MARK_PATHS.bottom} fill="url(#sol-mark-cube-grad)" />
                    <path d={SOLANA_MARK_PATHS.top} fill="url(#sol-mark-cube-grad)" />
                    <path d={SOLANA_MARK_PATHS.middle} fill="url(#sol-mark-cube-grad)" />
                  </g>

                  {/* SOLANA Wordmark (Sleek Clean White Sans) */}
                  <text
                    x="76"
                    y="41.5"
                    textAnchor="start"
                    fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
                    fontWeight="800"
                    fontSize="20.5"
                    letterSpacing="3.4"
                    fill="#ffffff"
                  >
                    SOLANA
                  </text>

                  {/* Minimal × Separator */}
                  <text
                    x="194"
                    y="41"
                    textAnchor="middle"
                    fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
                    fontWeight="700"
                    fontSize="18"
                    fill="#cbd5e1"
                    fillOpacity="0.85"
                  >
                    ×
                  </text>

                  {/* COINGECKO Wordmark (Sleek Clean White Sans) */}
                  <text
                    x="212"
                    y="41.5"
                    textAnchor="start"
                    fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
                    fontWeight="800"
                    fontSize="20.5"
                    letterSpacing="3"
                    fill="#ffffff"
                  >
                    COINGECKO
                  </text>

                  {/* Right: CoinGecko Yellow-Disc Green Gecko Logo */}
                  <g transform="translate(396, 34) skewX(10)" aria-hidden="true">
                    <circle cx="0" cy="0" r="17" fill="#ffe566" stroke="#a3e635" strokeWidth="1.6" />
                    <g clipPath="url(#cg-hero-coin-clip)">
                      <path
                        d="M -10.5 17 C -13 5 -11.5 -8.5 -2.5 -10 C 2.5 -10.8 10 -5 10.8 0 C 10.8 4 6.5 6.5 4.2 9 C 3.3 12 4.2 15.5 5 17 Z"
                        fill="url(#cg-gecko-fill)"
                      />
                      <ellipse
                        cx="-0.8"
                        cy="-2.2"
                        rx="3.4"
                        ry="4.3"
                        transform="rotate(-12 -0.8 -2.2)"
                        fill="#ffffff"
                      />
                      <ellipse
                        cx="0.5"
                        cy="-1.8"
                        rx="1.9"
                        ry="2.6"
                        transform="rotate(-12 0.5 -1.8)"
                        fill="#0b1316"
                      />
                      <circle cx="-0.3" cy="-3.2" r="0.75" fill="#ffffff" />
                    </g>
                  </g>
                </g>
              </svg>

              {/* Single Bold Primary CTA */}
              <button
                type="button"
                data-start="true"
                onClick={() => handleStartGame(false)}
                aria-label="PLAY NOW"
                className={`-skew-x-6 ${
                  adaptiveViewport.isCompactHeight
                    ? 'px-8 py-2.5 text-lg'
                    : 'px-8 sm:px-12 py-3 sm:py-4 text-lg sm:text-2xl'
                } bg-[#b8ff3c] hover:bg-[#d9f99d] text-black border-4 border-black ring-4 ring-white shadow-[8px_8px_0_#000] font-black uppercase tracking-widest cursor-pointer hover:-translate-y-0.5 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none transition-all`}
              >
                <span className="skew-x-6 inline-flex items-center gap-2.5 sm:gap-3">
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-black stroke-[2.5]" aria-hidden="true" />
                  <span>PLAY NOW</span>
                </span>
              </button>

              <EntryScreenInfoButtons
                activePanel={activeEntryInfoPanel}
                compact={adaptiveViewport.isCompactHeight}
                onSelectPanel={(panel) => {
                  soundEngine.playUiClick();
                  setActiveEntryInfoPanel(panel);
                }}
              />
            </div>
          </div>

          {/* Ultra-Clean Minimal Footer */}
          <footer
            className="relative z-10 px-3 sm:px-4 flex justify-center"
            style={{ paddingBottom: 'max(0.75rem, var(--safe-bottom))' }}
          >
            <div className="px-3 sm:px-4 py-1 bg-[#14161d]/85 text-slate-300 border-2 border-black shadow-[3px_3px_0_#000] text-[9px] sm:text-[11px] font-black uppercase tracking-[0.12em] sm:tracking-[0.2em] text-center max-w-full">
              {CERRIA_OFFICIAL_TICKER}
            </div>
          </footer>

          <EntryScreenInfoModal
            activePanel={activeEntryInfoPanel}
            onClose={() => {
              soundEngine.playUiClick();
              setActiveEntryInfoPanel(null);
            }}
          />
        </section>
      )}

      {/* =====================================================================
          2B. UNIFIED SINGLE 'START GAME' MODAL CARD:
              All onboarding states stay inside this single START GAME card
              without ever stacking a second modal overlay. Hidden cleanly during
              'fly_to_plaza' so the camera swoop to Central Plaza is unobstructed.
         ===================================================================== */}
      {isPreloadComplete &&
        gameState === 'playing' &&
        !isFullMapOverview &&
        onboardingStep === 'fly_to_plaza' && (
          <div
            aria-label="Flying to Central Plaza"
            data-onboarding-step="fly_to_plaza"
            className="fixed inset-x-0 bottom-7 z-40 flex justify-center pointer-events-none select-none px-3"
          >
            <div className="-skew-x-6 px-5 py-2 bg-[#14161d]/95 text-white border-3 border-black ring-2 ring-white shadow-[5px_5px_0_#000] text-xs font-black uppercase tracking-widest">
              <span className="skew-x-6 inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#b8ff3c] animate-ping" />
                <span>FLYING TO CENTRAL PLAZA...</span>
              </span>
            </div>
          </div>
        )}

      {isPreloadComplete &&
        gameState === 'playing' &&
        !isFullMapOverview &&
        onboardingStep !== 'completed' &&
        onboardingStep !== 'fly_to_plaza' && (
          <section
            aria-label="Cerria Login & Onboarding"
            data-onboarding-step={onboardingStep}
            className={`fixed inset-0 z-50 select-none transition-colors duration-200 ${
              onboardingStep === 'guest_character_select'
                ? 'bg-transparent pointer-events-none'
                : 'bg-black/45 pointer-events-auto'
            }`}
          >
            {/* Outer Centered Modal Wrapper:
                - On >= sm: centered standalone modal card
                - On < sm during guest_character_select: bottom sheet so character stays visible above */}
            <div
              className={`fixed pointer-events-auto ${
                onboardingStep === 'guest_character_select'
                  ? 'inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full sm:w-[372px] max-h-[56dvh] sm:h-auto sm:max-h-[min(560px,calc(100dvh-2.5rem))]'
                  : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(372px,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)]'
              }`}
            >
              {/* Clean Standalone Dark Obsidian Login & Onboarding Card */}
              <div
                data-start-game-card="true"
                className={`relative w-full overflow-hidden flex flex-col bg-[#0c1015] border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.78)] text-[#dfe5ec] cerria-modal-enter ${
                  onboardingStep === 'guest_character_select'
                    ? 'max-h-[56dvh] sm:max-h-[min(560px,calc(100dvh-2.5rem))] rounded-t-3xl sm:rounded-2xl border-b-0 sm:border-b'
                    : 'max-h-[calc(100dvh-2rem)] rounded-2xl'
                }`}
              >
                {/* Header */}
                {onboardingStep === 'auth_choice' ? (
                  <div className="relative px-6 pt-6 pb-4 flex flex-col items-center text-center shrink-0">
                    <button
                      type="button"
                      aria-label="Close login modal"
                      onClick={() => {
                        soundEngine.playUiClick();
                        document.body.dataset.state = 'title';
                        setGameState('title');
                      }}
                      className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-white/75 hover:text-white cursor-pointer active:scale-90 transition-all"
                    >
                      <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    </button>

                    <div className="w-12 h-12 rounded-2xl p-[1px] bg-gradient-to-br from-white/25 via-white/10 to-transparent shadow-[0_10px_28px_rgba(0,0,0,0.5)]">
                      <img
                        src="/assets/aistudio/cerria_logo.webp"
                        alt="Cerria"
                        className="w-full h-full rounded-[15px] object-cover"
                      />
                    </div>

                    <h1 className="mt-3 text-[19px] font-bold tracking-tight text-white leading-tight">
                      Start Game
                    </h1>
                    <p className="mt-1 text-[12px] text-white/55">
                      {connectedGoogleEmail || 'Sign in or explore Cerria City'}
                    </p>
                  </div>
                ) : (
                  <div className="px-5 py-3.5 bg-[#121820] border-b border-white/[0.08] flex items-center justify-between gap-2.5 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {onboardingStep === 'guest_character_select' ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOnboardingStep('auth_choice');
                          }}
                          title="Back"
                          aria-label="Back"
                          className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#19212a] hover:bg-[#232d39] border border-white/[0.10] text-white/85 hover:text-white cursor-pointer active:scale-95 transition-all shrink-0"
                        >
                          <ArrowLeft className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                        </button>
                      ) : (
                        <img
                          src="/assets/aistudio/cerria_logo.webp"
                          alt="Cerria"
                          className="w-8 h-8 rounded-xl object-cover border border-white/[0.12] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <h1 className="text-[15px] font-bold tracking-tight text-white leading-tight truncate">
                          {onboardingStep === 'guest_character_select'
                            ? 'Create Citizen'
                            : onboardingStep === 'subwallet_naming'
                              ? 'Create Wallet'
                              : onboardingStep === 'provisioning_subwallet'
                                ? 'Setting Up Account'
                                : 'Entering Cerria'}
                        </h1>
                        <p className="text-[11px] text-white/50 truncate mt-0.5">
                          {connectedGoogleEmail
                            ? connectedGoogleEmail
                            : onboardingStep === 'guest_character_select'
                              ? 'Choose your avatar & citizen name'
                              : onboardingStep === 'subwallet_naming'
                                ? 'Pick your unique Cerria handle'
                                : 'Preparing your session'}
                        </p>
                      </div>
                    </div>

                    {onboardingStep === 'guest_character_select' && (
                      <img
                        src="/assets/aistudio/cerria_logo.webp"
                        alt="Cerria"
                        className="w-7 h-7 rounded-lg object-cover border border-white/[0.12] shrink-0"
                      />
                    )}
                  </div>
                )}

                {/* Scrollable Dark Card Body */}
                <div
                  className={`flex-1 min-h-0 flex flex-col overflow-y-auto ${
                    onboardingStep === 'auth_choice' ? 'px-6 pt-1 pb-6' : 'px-5 py-4'
                  }`}
                >
                  {onboardingStep === 'auth_choice' && (
                    <div className="flex-1 flex flex-col justify-center space-y-3.5">
                      {/* Saved Wallet Quick Reconnect */}
                      {savedWalletSummary && isValidSolanaAddress(savedWalletSummary.walletId) && (
                        <div className="p-3 rounded-xl bg-[#131920] border border-white/[0.10] flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-white/45 uppercase tracking-wider">
                              Saved Citizen
                            </div>
                            <div className="truncate text-[13px] font-bold text-white mt-0.5">
                              {savedWalletSummary.displayName}
                            </div>
                            <div className="truncate font-mono text-[10.5px] text-[#5cce14]">
                              {formatShortSolanaAddress(savedWalletSummary.walletId, 6, 6)}
                            </div>
                          </div>
                          <button
                            type="button"
                            data-reconnect-saved-wallet-btn="true"
                            onClick={() =>
                              void handleConnectWalletAndEnterLobby(
                                savedWalletSummary.walletId,
                                {
                                  silentRestore: true,
                                },
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#19212a] hover:bg-[#232f3d] border border-[#5cce14]/40 text-[#5cce14] font-bold text-[11px] cursor-pointer active:scale-95 transition-all shrink-0"
                          >
                            Continue
                          </button>
                        </div>
                      )}

                      {/* Primary Sign-in & Guest Actions */}
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          data-connect-wallet-enter-btn="true"
                          disabled={isVerifyingSolanaWallet || privyOAuthLoading}
                          onClick={() => void handleStartGoogleLoginAndOpenWalletNaming()}
                          className="w-full h-11 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-[#0c1015] font-semibold text-[13px] tracking-tight flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.985] transition-all"
                        >
                          <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] shrink-0" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                            />
                          </svg>
                          <span>
                            {isVerifyingSolanaWallet || privyOAuthLoading
                              ? 'Signing in...'
                              : 'Continue with Google'}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-login-guest-btn="true"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setWalletConnectError(null);
                            setConnectedExternalWalletId('');
                            setOnboardingAuthMode('guest');
                            setConnectedGoogleEmail('');
                            setCharacterGender('male');
                            setIsCustomGuestNameEdited(false);
                            setPlayerDisplayName('');
                            dispatchBuddyAction('setCharacterGender:male');
                            beginPlazaFlyToOnboarding('character_select', 'guest_character_select');
                          }}
                          className="w-full h-11 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] font-bold text-[13px] tracking-tight shadow-[0_6px_18px_rgba(75,204,0,0.22)] cursor-pointer active:scale-[0.985] transition-all"
                        >
                          Play as Guest
                        </button>
                      </div>

                      {walletConnectError && (
                        <div
                          data-wallet-connect-error="true"
                          className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-[11.5px] font-medium space-y-2"
                        >
                          <div>{walletConnectError}</div>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setWalletConnectError(null);
                              setConnectedExternalWalletId('');
                              setOnboardingAuthMode('wallet');
                              setIsCustomGuestNameEdited(false);
                              setPlayerDisplayName('');
                              beginPlazaFlyToOnboarding(
                                'character_select',
                                'guest_character_select',
                              );
                            }}
                            className="w-full h-9 px-3 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] font-bold text-[11.5px] cursor-pointer transition-colors"
                          >
                            Choose Character &amp; Play
                          </button>
                        </div>
                      )}

                      {/* Subtle Divider */}
                      <div className="flex items-center gap-3 py-0.5">
                        <div className="flex-1 h-px bg-white/[0.08]" />
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">
                          or
                        </span>
                        <div className="flex-1 h-px bg-white/[0.08]" />
                      </div>

                      {/* External Solana Wallet Button */}
                      <button
                        type="button"
                        data-open-solana-wallet-selector-start-btn="true"
                        disabled={
                          isVerifyingSolanaWallet ||
                          privyOAuthLoading ||
                          isOpeningExternalSolanaWallet
                        }
                        onClick={() => void handleDirectConnectExternalSolanaWallet()}
                        className="w-full h-11 px-4 rounded-xl bg-[#141b22] hover:bg-[#1b242e] border border-white/[0.10] hover:border-white/[0.18] flex items-center justify-center gap-2 text-[12.5px] font-semibold text-white/90 hover:text-white disabled:opacity-60 cursor-pointer active:scale-[0.985] transition-all"
                      >
                        <Wallet className="w-4 h-4 text-[#5cce14] shrink-0" aria-hidden="true" />
                        <span>
                          {isOpeningExternalSolanaWallet
                            ? 'Opening Solana wallet...'
                            : 'Connect Solana Wallet'}
                        </span>
                      </button>
                    </div>
                  )}

                    {onboardingStep === 'guest_character_select' && (
                      <div className="flex-1 flex flex-col gap-3.5">
                        {/* Character Selector Card */}
                        <div className="rounded-xl bg-[#13191f] border border-white/[0.08] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/50">
                              Character
                            </span>

                            {/* Compact Pager Controls */}
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                data-char-select-prev="true"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  const nextGender: 'male' | 'female' =
                                    characterGender === 'male' ? 'female' : 'male';
                                  setCharacterGender(nextGender);
                                  dispatchBuddyAction(`setCharacterGender:${nextGender}`);
                                  guestNameInputRef.current?.focus({ preventScroll: true });
                                }}
                                aria-label="Previous Character"
                                className="w-7 h-7 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.09] flex items-center justify-center text-white/80 hover:text-[#5cce14] cursor-pointer active:scale-90 transition-all"
                              >
                                <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
                              </button>

                              <span className="min-w-[36px] text-center text-[11px] font-bold font-mono tabular-nums text-white/85 select-none">
                                {characterGender === 'male' ? '1 / 2' : '2 / 2'}
                              </span>

                              <button
                                type="button"
                                data-char-select-next="true"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  const nextGender: 'male' | 'female' =
                                    characterGender === 'male' ? 'female' : 'male';
                                  setCharacterGender(nextGender);
                                  dispatchBuddyAction(`setCharacterGender:${nextGender}`);
                                  guestNameInputRef.current?.focus({ preventScroll: true });
                                }}
                                aria-label="Next Character"
                                className="w-7 h-7 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.09] flex items-center justify-center text-white/80 hover:text-[#5cce14] cursor-pointer active:scale-90 transition-all"
                              >
                                <ChevronRight className="w-4 h-4 stroke-[2.4]" />
                              </button>
                            </div>
                          </div>

                          {/* Settings-style Segmented Control: Male | Female */}
                          <div
                            role="group"
                            aria-label="Character gender"
                            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
                          >
                            <button
                              type="button"
                              aria-pressed={characterGender === 'male'}
                              onClick={() => {
                                if (characterGender !== 'male') {
                                  soundEngine.playUiClick();
                                  setCharacterGender('male');
                                  dispatchBuddyAction('setCharacterGender:male');
                                }
                                guestNameInputRef.current?.focus({ preventScroll: true });
                              }}
                              className={`py-2 rounded-lg text-[12px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                characterGender === 'male'
                                  ? 'bg-[#19212a] text-white border border-white/[0.12] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                                  : 'text-white/55 hover:text-white/85 border border-transparent'
                              }`}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                  characterGender === 'male' ? 'text-sky-400' : 'text-white/45'
                                }`}
                              >
                                <circle cx="10" cy="14" r="5.5" />
                                <path d="M14 10l6-6" />
                                <path d="M15 4h5v5" />
                              </svg>
                              <span>Male</span>
                            </button>
                            <button
                              type="button"
                              aria-pressed={characterGender === 'female'}
                              onClick={() => {
                                if (characterGender !== 'female') {
                                  soundEngine.playUiClick();
                                  setCharacterGender('female');
                                  dispatchBuddyAction('setCharacterGender:female');
                                }
                                guestNameInputRef.current?.focus({ preventScroll: true });
                              }}
                              className={`py-2 rounded-lg text-[12px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                characterGender === 'female'
                                  ? 'bg-[#19212a] text-white border border-white/[0.12] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                                  : 'text-white/55 hover:text-white/85 border border-transparent'
                              }`}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                  characterGender === 'female' ? 'text-rose-400' : 'text-white/45'
                                }`}
                              >
                                <circle cx="12" cy="9" r="5.5" />
                                <path d="M12 14.5V21" />
                                <path d="M9 18h6" />
                              </svg>
                              <span>Female</span>
                            </button>
                          </div>
                        </div>

                        {/* Display Name Card */}
                        <div className="rounded-xl bg-[#13191f] border border-white/[0.08] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="guest-display-name-input"
                              className="block text-[10.5px] font-semibold uppercase tracking-wider text-white/50"
                            >
                              Display Name
                            </label>
                            <span className="font-mono text-[10px] font-semibold tabular-nums text-white/50">
                              {playerDisplayName.trim().length}/{MAX_USERNAME_LENGTH}
                            </span>
                          </div>
                          <input
                            ref={guestNameInputRef}
                            id="guest-display-name-input"
                            type="text"
                            autoFocus
                            maxLength={MAX_USERNAME_LENGTH}
                            data-guest-username-input="true"
                            value={playerDisplayName}
                            onChange={(e) => {
                              setIsCustomGuestNameEdited(true);
                              setWalletConnectError(null);
                              setPlayerDisplayName(sanitizeUsernameDraft(e.target.value));
                            }}
                            onKeyDown={(e) => {
                              if (
                                e.key === 'Enter' &&
                                !guestUsernameAvailability.checking &&
                                guestUsernameAvailability.validFormat &&
                                guestUsernameAvailability.available
                              ) {
                                e.preventDefault();
                                void handleConfirmGuestCharacterAndEnterLobby();
                              }
                            }}
                            placeholder="Enter 4–8 characters"
                            className="w-full h-10 rounded-xl bg-[#0a0e12] border border-white/[0.10] px-3 text-[13px] leading-normal font-semibold text-white placeholder:text-white/35 focus:outline-none focus:border-[#5cce14]/70 focus:ring-2 focus:ring-[#5cce14]/20 transition-all"
                          />
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <span className="text-white/45 shrink-0">Shown above your avatar</span>
                            {playerDisplayName.trim().length === 0 ? (
                              <span className="text-white/40 text-right">4–8 chars</span>
                            ) : guestUsernameAvailability.checking ? (
                              <span className="text-amber-300 font-semibold text-right">
                                Checking...
                              </span>
                            ) : guestUsernameAvailability.validFormat &&
                              guestUsernameAvailability.available ? (
                              <span className="text-[#5cce14] font-semibold text-right">
                                Available
                              </span>
                            ) : (
                              <span className="text-rose-300 font-semibold text-right">
                                {guestUsernameAvailability.reason || 'Min 4–Max 8 chars'}
                              </span>
                            )}
                          </div>
                        </div>

                        {walletConnectError && (
                          <div
                            data-character-select-error="true"
                            className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-[11px] font-medium"
                          >
                            {walletConnectError}
                          </div>
                        )}

                        {/* Primary PLAY CTA pinned cleanly at bottom */}
                        <div className="mt-auto pt-2 space-y-2">
                          <button
                            type="button"
                            data-confirm-guest-character-btn="true"
                            disabled={
                              guestUsernameAvailability.checking ||
                              !guestUsernameAvailability.validFormat ||
                              !guestUsernameAvailability.available
                            }
                            onClick={() => void handleConfirmGuestCharacterAndEnterLobby()}
                            className="w-full py-2.5 sm:py-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.985] text-[#081004] font-bold text-[13px] tracking-wide shadow-[0_6px_18px_rgba(75,204,0,0.22)] cursor-pointer transition-all"
                          >
                            Play
                          </button>
                          <p className="text-[10.5px] text-white/45 text-center leading-snug">
                            No wallet needed · Sign in later to unlock trading.
                          </p>
                        </div>
                      </div>
                    )}

                    {onboardingStep === 'subwallet_naming' && (
                      <div className="flex-1 flex flex-col justify-center space-y-3.5">
                        <div className="rounded-xl bg-[#13191f] border border-white/[0.08] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-white/50">
                              Wallet Username
                            </label>
                            <span className="font-mono text-[10px] font-semibold tabular-nums text-white/50">
                              {subWalletHandleDraft.trim().length}/{MAX_USERNAME_LENGTH}
                            </span>
                          </div>

                          <div className="flex items-stretch rounded-xl border border-white/[0.10] bg-[#0a0e12] overflow-hidden focus-within:border-[#5cce14]/70 focus-within:ring-2 focus-within:ring-[#5cce14]/20 transition-all">
                            <input
                              type="text"
                              maxLength={MAX_USERNAME_LENGTH}
                              data-subwallet-prefix-input="true"
                              value={subWalletHandleDraft}
                              onChange={(e) => {
                                const sanitized = e.target.value
                                  .toLowerCase()
                                  .replace(/[^a-z0-9_-]/g, '')
                                  .slice(0, MAX_USERNAME_LENGTH);
                                setSubWalletHandleDraft(sanitized);
                                setWalletConnectError(null);
                              }}
                              onKeyDown={(e) => {
                                if (
                                  e.key === 'Enter' &&
                                  subWalletAvailability.validFormat &&
                                  subWalletAvailability.available &&
                                  !subWalletAvailability.checking
                                ) {
                                  void handleProvisionSubWalletAndShowWelcome();
                                }
                              }}
                              placeholder="username"
                              className="w-full min-w-0 px-3 py-2.5 bg-transparent text-white placeholder:text-white/30 font-mono font-bold text-[13px] focus:outline-none"
                            />
                            <div className="px-2.5 py-2 bg-[#13191f] text-white/60 border-l border-white/[0.08] font-mono font-semibold text-[10.5px] flex items-center shrink-0">
                              .cerria.sol
                            </div>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[#0a0e12] border border-white/[0.06] space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[9.5px] font-semibold uppercase tracking-wider text-white/45">
                                Preview
                              </span>
                              <span className="text-[10px] font-semibold">
                                {subWalletAvailability.checking ? (
                                  <span className="text-amber-300">Checking...</span>
                                ) : subWalletAvailability.validFormat &&
                                  subWalletAvailability.available ? (
                                  <span className="text-[#5cce14]">
                                    {subWalletAvailability.ownedByCurrentDevice
                                      ? 'Restoring your wallet'
                                      : 'Available'}
                                  </span>
                                ) : (
                                  <span className="text-rose-300">
                                    {subWalletAvailability.reason || 'Min 4–Max 8 characters'}
                                  </span>
                                )}
                              </span>
                            </div>
                            <div
                              data-subwallet-full-preview="true"
                              className="font-mono text-[12px] font-bold text-white break-all"
                            >
                              {(subWalletHandleDraft.trim() || 'username') + '.cerria.sol'}
                            </div>
                          </div>

                          {walletConnectError && (
                            <div className="p-2 rounded-lg bg-rose-500/12 border border-rose-400/35 text-rose-200 text-[10.5px] font-medium">
                              {walletConnectError}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setWalletConnectError(null);
                              setOnboardingStep('guest_character_select');
                            }}
                            className="px-3.5 py-2.5 rounded-xl bg-[#13191f] hover:bg-[#19212a] text-white/85 border border-white/[0.10] text-[11.5px] font-semibold cursor-pointer transition-colors"
                          >
                            Back
                          </button>

                          <button
                            type="button"
                            data-create-subwallet-btn="true"
                            disabled={
                              subWalletAvailability.checking ||
                              !subWalletAvailability.validFormat ||
                              !subWalletAvailability.available
                            }
                            onClick={() => void handleProvisionSubWalletAndShowWelcome()}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-45 disabled:cursor-not-allowed text-[#081004] font-bold text-[12px] tracking-wide cursor-pointer transition-all"
                          >
                            Create Wallet
                          </button>
                        </div>
                      </div>
                    )}

                    {onboardingStep === 'provisioning_subwallet' && (
                      <div
                        data-provisioning-subwallet-state="true"
                        className="flex-1 flex flex-col items-center justify-center gap-3 text-center py-4"
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5cce14]">
                          Setting up account...
                        </div>

                        <div className="w-full p-2.5 rounded-xl bg-[#13191f] border border-white/[0.08] font-mono text-xs font-bold text-white break-all">
                          {privySolanaWalletAddress
                            ? formatShortSolanaAddress(privySolanaWalletAddress, 6, 6)
                            : playerDisplayName.trim() || 'Setting up your Solana wallet...'}
                        </div>

                        <div className="text-[11px] font-medium text-white/65">
                          {subWalletProvisionStageLabel}
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#0a0e12] border border-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4bcc00] transition-all duration-200"
                            style={{ width: `${onboardingLoadingProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {onboardingStep === 'entering_lobby' && (
                      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center py-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5cce14]">
                          Loading Cerria City...
                        </div>

                        <div className="text-[12px] font-mono font-bold text-white/90 truncate max-w-full">
                          {onboardingAuthMode === 'wallet'
                            ? hud.nearWalletId || walletConnectInput || connectedGoogleEmail
                            : playerDisplayName}
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#0a0e12] border border-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4bcc00] transition-all duration-150"
                            style={{ width: `${onboardingLoadingProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                </div>
              </div>
            </div>
          </section>
        )}

      {/* =====================================================================
          2B. HANA WAYPOINT OBJECTIVE HUD BANNER
         ===================================================================== */}
      {isPreloadComplete &&
        onboardingStep === 'completed' &&
        tutorialStage === 'go_to_hana' &&
        hanaTourPhase === 'none' &&
        !cityViewActive &&
        !isSelfieCameraOpen &&
        !isInsideGrandCasino &&
        !isInsideGlasshouseCafe &&
        !isInsideHiddenForest &&
        !isInsidePrivateHouse &&
        activeSpecialModal === 'none' &&
        activeTeleportKioskModal === 'none' &&
        !activeCitizenJobHudSummary.active &&
        !tramRideCutsceneUi?.active && (
          <div
            data-tutorial-objective-hud="true"
            className="fixed top-3.5 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md pointer-events-auto select-none"
          >
            <div className="rounded-full bg-[#111622]/86 text-white border border-white/22 shadow-[0_12px_32px_rgba(0,0,0,0.48)] px-3.5 py-1.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase tracking-wide shrink-0 bg-emerald-400/90 text-slate-950">
                  Hana
                </span>
                <span className="text-[11px] font-medium text-white/90 truncate">
                  Follow the blue path to Hana at West Plaza — opens straight in Chat Session.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  if (isSoloTutorialSession) {
                    beginLiveWorldTransition();
                  } else {
                    setTutorialStage('none');
                  }
                }}
                className="px-2.5 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.18] border border-white/12 text-[10px] font-medium text-white/80 cursor-pointer shrink-0 transition-colors"
              >
                Skip
              </button>
            </div>
          </div>
        )}

      {isPreloadComplete && tramRideCutsceneUi?.active && (
        <>
          {/* Subtle Cinema Letterbox Bars + Smooth End-of-Ride Arrival Fade */}
          <div
            aria-hidden="true"
            className="fixed inset-x-0 top-0 h-7 sm:h-9 bg-black z-[88] pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="fixed inset-x-0 bottom-0 h-7 sm:h-9 bg-black z-[88] pointer-events-none"
          />
          {(tramRideCutsceneUi.fadeOutAlpha ?? 0) > 0.005 && (
            <div
              aria-hidden="true"
              className="fixed inset-0 bg-black z-[89] pointer-events-none"
              style={{ opacity: tramRideCutsceneUi.fadeOutAlpha ?? 0 }}
            />
          )}
          <div
            data-tram-ride-cutscene-banner="true"
            className="fixed inset-x-0 top-10 sm:top-12 z-[90] flex flex-col items-center pointer-events-none select-none px-4"
          >
            <div className="w-full max-w-xl bg-white text-black border-[3.5px] border-black shadow-[6px_6px_0_#000] p-4">
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`-skew-x-6 px-2.5 py-0.5 text-black border-2 border-black shadow-[2px_2px_0_#000] text-[10px] font-black uppercase tracking-widest ${
                    tramRideCutsceneUi.phase === 'boarding' ? 'bg-[#fde047]' : 'bg-[#00d2ff]'
                  }`}
                >
                  <span className="skew-x-6 inline-block">
                    {tramRideCutsceneUi.phase === 'boarding'
                      ? 'BOARDING AT HALTE'
                      : 'CITY TRAM TRANSIT'}
                  </span>
                </span>
                <span className="font-mono text-xs font-black uppercase tracking-wider text-black/70">
                  {Math.round(tramRideCutsceneUi.progress01 * 100)}%
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black uppercase tracking-wider">
                <span>
                  DEPARTING:{' '}
                  <span className="text-[#0284c7]">
                    {getCityTransitDestinationById(tramRideCutsceneUi.originStationId).title}
                  </span>
                </span>
                <span className="text-black/50">-&gt;</span>
                <span>
                  ARRIVING:{' '}
                  <span className="text-[#16a34a]">
                    {getCityTransitDestinationById(tramRideCutsceneUi.destinationStationId).title}
                  </span>
                </span>
              </div>
              <div className="mt-3 w-full h-3 bg-[#e2e8f0] border-2 border-black overflow-hidden">
                <div
                  className="h-full bg-[#b8ff3c] transition-[width] duration-75 ease-out"
                  style={{
                    width: `${Math.max(4, Math.round(tramRideCutsceneUi.progress01 * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {isPreloadComplete &&
        gameState === 'playing' &&
        !isFullMapOverview &&
        !cityViewActive &&
        !isSelfieCameraOpen &&
        activeTeleportKioskModal === 'none' &&
        onboardingStep === 'completed' &&
        !tramRideCutsceneUi?.active && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* =================================================================
              3A. MINIMALIST CONTEXTUAL 3D-TO-2D FLOATING ICONS
                  - Item / Crate Pickup & Deposit: Hand Emoji ONLY (✋)
                  - Machine / Kiosk / Pad / Vehicle: Tilted White-Black Polygon Dot Icon
             ================================================================= */}
          <div
            aria-label="Contextual 3D Floating Prompts"
            className="fixed inset-0 pointer-events-none z-20 overflow-hidden"
          >
            {!isKioskModalOpen &&
              hud.floatingPrompts.map((fp) => (
                <button
                  key={fp.id}
                  type="button"
                  tabIndex={-1}
                  data-floating-prompt={fp.id}
                  aria-label={`${fp.actionLabel} [${fp.keyLabel}]`}
                  title={`${fp.actionLabel} [${fp.keyLabel}]`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    soundEngine.playUiConfirm();
                    dispatchBuddyAction(fp.actionEvent);
                  }}
                  style={{
                    left: `${fp.xPct}%`,
                    top: `${fp.yPct}%`,
                  }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer select-none"
                >
                  {fp.iconType === 'hand' ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111622]/86 hover:bg-[#192133]/92 text-white border border-white/22 hover:border-white/55 shadow-[0_6px_18px_rgba(0,0,0,0.45)] text-[10px] font-semibold tracking-wide leading-none transition-all"
                    >
                      <span>Grab</span>
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="group/fp inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111622]/86 hover:bg-[#192133]/92 border border-white/22 hover:border-white/60 shadow-[0_6px_18px_rgba(0,0,0,0.45)] text-white transition-all hover:scale-105 active:scale-95"
                    >
                      <span className="w-4 h-4 rounded-full bg-white/15 border border-white/35 flex items-center justify-center text-[9px] font-semibold text-white leading-none">
                        {fp.keyLabel}
                      </span>
                      <span className="text-[10.5px] font-medium text-white/95 whitespace-nowrap leading-none max-w-[140px] truncate">
                        {fp.actionLabel}
                      </span>
                    </span>
                  )}
                </button>
              ))}
          </div>

          {/* =================================================================
              3B. TOP-LEFT: FRAMELESS LOCATION TAG + FROSTED MINIMAP (inZOI Style)
             ================================================================= */}
          <div
            style={{
              top: 'max(0.65rem, var(--safe-top))',
              left: 'max(0.75rem, var(--safe-left))',
            }}
            className="fixed z-30 flex flex-col items-start gap-2 pointer-events-none select-none"
          >
            {/* Frameless Location Readout + Inline QA Director Toggle */}
            {!isInsidePrivateHouse && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-white/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)]">
                  <MapPin className="w-3.5 h-3.5 stroke-[2] text-white/85 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-medium tracking-tight">
                    {worldMode === 'warzone'
                      ? 'Warzone Arena'
                      : isInsideGlasshouseCafe
                        ? 'Glasshouse Cafe'
                        : isInsideGrandCasino
                          ? 'Grand Casino'
                          : isInsideHiddenForest
                            ? 'Hidden Forest Hollow'
                            : resolveCityDistrictLabelAtPosition(
                                hud.playerWorldX ?? -85,
                                hud.playerWorldZ ?? 0,
                              )}
                  </span>
                </div>
                {isInsideHiddenForest && (
                  <button
                    type="button"
                    data-leave-hidden-forest-btn="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      dispatchBuddyAction('exitHiddenForestHollow');
                    }}
                    className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#092118]/90 hover:bg-[#0f3426] text-emerald-100 border border-emerald-400/50 shadow-md text-[10.5px] font-semibold tracking-tight cursor-pointer transition-colors"
                  >
                    <span>Leave Hollow</span>
                  </button>
                )}
                {qaDirectorAvailable && !qaDirectorState.drawerOpen && (
                  <button
                    type="button"
                    data-qa-director-toggle="true"
                    onClick={() => handleQaUpdateState({ drawerOpen: true })}
                    title="Open Dev QA Director (Ctrl+Shift+Q)"
                    className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0d121d]/88 hover:bg-[#161f33] text-slate-100 border border-emerald-400/40 shadow-md text-[10.5px] font-semibold tracking-tight cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>QA Director</span>
                    <span className="text-[9.5px] font-mono text-slate-400">
                      {qaDirectorState.enabled ? 'ON' : 'OFF'}
                      <span className="hidden sm:inline"> · Ctrl+Shift+Q</span>
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Compact Live World Chat & Story Ticker (1-tap opens Smartphone Public Chat) */}
            {showWorldChatTopFeed && (
              <WorldChatTopFeed
                items={worldChatTopFeedItems}
                onOpenPublicChat={() =>
                  openSmartphoneApp(isGuestTourMode ? 'home' : 'public')
                }
              />
            )}

            {/* LIVE MAP PREVIEW FREE-CAMERA BANNER & EXIT PREVIEW BUTTON (No Editor Sidebar/Modal) */}
            {playMode === 'editor' && (
              <div
                aria-label="Live Map Preview Controls"
                data-map-preview-banner="true"
                className="pointer-events-auto flex flex-col gap-1.5 bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 text-white border border-sky-300/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_14px_38px_rgba(0,0,0,0.52)] px-3.5 py-2.5 rounded-2xl"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  Map Preview (Live Free Camera)
                </div>
                <div className="text-[10.5px] font-normal text-white/80">
                  WASD / Middle / Right / Alt+Left Drag: Orbit · Left Drag / Arrows: Pan · Scroll: Zoom
                </div>
                <button
                  type="button"
                  data-exit-map-preview="true"
                  onClick={() => handleSwitchPlayMode('sandbox')}
                  className="mt-1 px-3 py-1.5 rounded-full bg-rose-500/90 hover:bg-rose-500 text-white font-semibold text-xs border border-rose-300/40 cursor-pointer active:scale-95 transition-colors"
                >
                  Exit Preview
                </button>
              </div>
            )}
          </div>

          {/* =================================================================
              3C-1B. TOP-CENTER: LIVE AUTO-WALK / MOVING INDICATOR PILL
             ================================================================= */}
          {playMode !== 'editor' &&
            worldMode !== 'warzone' &&
            !isInsidePrivateHouse &&
            !isInsideGlasshouseCafe &&
            !isInsideGrandCasino &&
            activeSpecialModal === 'none' &&
            !tramRideCutsceneUi?.active &&
            (() => {
              const activeWalkTop = clickToWalkSync ?? hud.clickToWalk ?? null;
              if (!activeWalkTop?.active) return null;
              const hasTopObjectiveBanner = Boolean(
                (isPreloadComplete &&
                  onboardingStep === 'completed' &&
                  tutorialStage === 'go_to_hana' &&
                  activeTeleportKioskModal === 'none') ||
                  activeCitizenJobHudSummary.active,
              );
              return (
                <div
                  data-click-to-walk-container="true"
                  className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none select-none transition-all duration-200 ${
                    hasTopObjectiveBanner ? 'top-14' : 'top-3.5'
                  }`}
                >
                  <div
                    data-click-to-walk-pill="true"
                    className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111622]/86 text-white border border-white/22 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-[11px] font-medium max-w-[320px]"
                  >
                    <Navigation className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="font-mono-tabular truncate text-white/95">
                      {activeWalkTop.isOnScooter ? 'Scooter' : 'Walking'}{' '}
                      {activeWalkTop.remainingDistanceM}m
                      {activeWalkTop.targetLabel ? ` · ${activeWalkTop.targetLabel}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelClickToWalk}
                      className="px-2.5 py-0.5 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white font-semibold text-[10px] cursor-pointer shrink-0 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })()}

          {/* =================================================================
              3C-2. PRIVATE HOUSE WALK-IN TOP HUD BAR (DECORATE, INVITE FRIEND, EXIT ROOM)
             ================================================================= */}
          {isInsidePrivateHouse && activeSpecialModal === 'none' && (
            <div
              data-private-house-walkin-hud="true"
              style={{ top: 'max(0.65rem, var(--safe-top))' }}
              className="fixed inset-x-3 z-40 pointer-events-none flex flex-col items-center gap-2 select-none"
            >
              {/* inZOI-Style Floating Top Header Nav: Left Back/House Pill + Center White Frosted Toolbar */}
              <div className="w-full flex flex-wrap items-center justify-between gap-2">
                {/* Top-Left: Frosted Dark Pill (‹ Exit | House Name) */}
                <div className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/68 backdrop-blur-md border border-white/18 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
                  <button
                    type="button"
                    data-house-walkin-exit-btn="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      dispatchBuddyAction('exitPrivateHouseInterior');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white/90 hover:text-rose-300 cursor-pointer pr-2 border-r border-white/20 transition-colors"
                  >
                    <span aria-hidden="true">‹</span>
                    <span>Exit</span>
                  </button>
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSampleHouseView ? 'bg-sky-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-white/95 tracking-tight whitespace-nowrap">
                    {isSampleHouseView ? 'Public Apartment' : 'My Private House'}
                  </span>
                </div>

                {/* Top-Center: inZOI Crisp White Frosted Pill Toolbar */}
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 px-1.5 py-1 rounded-2xl sm:rounded-full bg-white/92 backdrop-blur-md text-slate-800 border border-white shadow-[0_10px_28px_rgba(15,23,42,0.22)]">
                  {(() => {
                    const activeHouseStyle: HouseArchitectureStyle = isSampleHouseView
                      ? houseArchitectureStyle
                      : (ownedHouseStyle ?? houseArchitectureStyle);
                    const activeScopeKey = resolveApartmentCerbuckScopeKey({
                      modelId: activeHouseStyle,
                      isSampleHouse: isSampleHouseView,
                    });
                    const collectedCount =
                      apartmentCerbuckLedger.scopes[activeScopeKey]?.collectedIndices.length ?? 0;
                    const allCollected = collectedCount >= APARTMENT_CERBUCK_DAILY_COUNT;
                    return (
                      <>
                        <span
                          data-apartment-cerbuck-hud-pill="true"
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold tracking-tight inline-flex items-center gap-1 ${
                            allCollected
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <span aria-hidden="true">✨</span>
                          <span>
                            {allCollected
                              ? `Spotless ${collectedCount}/${APARTMENT_CERBUCK_DAILY_COUNT}`
                              : `Tidy ${collectedCount}/${APARTMENT_CERBUCK_DAILY_COUNT}`}
                          </span>
                        </span>
                        {!allCollected && (
                          <button
                            type="button"
                            data-apartment-find-cerbuck-btn="true"
                            onClick={() => {
                              soundEngine.playUiClick();
                              dispatchBuddyAction('walkToNextApartmentCerbuck');
                            }}
                            className="px-3 py-1 rounded-full bg-sky-500 hover:bg-sky-600 text-white text-[10.5px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1 transition-colors"
                          >
                            <span aria-hidden="true">🧹</span>
                            <span>{isSampleHouseView ? 'Help Tidy' : 'Clean Spot'}</span>
                          </button>
                        )}
                      </>
                    );
                  })()}

                  {!isSampleHouseView && (
                    <>
                      <span className="hidden sm:inline-block w-px h-4 bg-slate-200 mx-0.5" />
                      <button
                        type="button"
                        data-house-open-studio-btn="true"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setIsHouseFriendInviteOpen(false);
                          setIsHouseAccessOpen(false);
                          setActiveSpecialModal('house_interior');
                        }}
                        className="px-2.5 py-1 rounded-full hover:bg-slate-100 text-slate-800 text-[10.5px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
                      >
                        <span aria-hidden="true">🛋️</span>
                        <span>Build</span>
                      </button>

                      <button
                        type="button"
                        data-house-access-toggle-btn="true"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setIsHouseFriendInviteOpen(false);
                          setIsHouseAccessOpen((prev) => !prev);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors ${
                          isHouseAccessOpen
                            ? 'bg-emerald-500 text-white shadow-xs'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span aria-hidden="true">🌐</span>
                        <span>
                          {activeOwnApartmentVisitPermission === 'everyone'
                            ? 'Public'
                            : activeOwnApartmentVisitPermission === 'friends'
                              ? 'Friends'
                              : 'Private'}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-house-invite-friend-toggle-btn="true"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setHouseInviteFeedback(null);
                          setIsHouseAccessOpen(false);
                          setIsHouseFriendInviteOpen((prev) => !prev);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors ${
                          isHouseFriendInviteOpen
                            ? 'bg-sky-500 text-white shadow-xs'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span aria-hidden="true">👥</span>
                        <span>Invite ({(hud.safezoneAllowedFriends ?? []).length})</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Right Spacer so the center toolbar stays balanced on wide desktop */}
                <div className="hidden lg:block w-[168px] shrink-0" aria-hidden="true" />
              </div>

              {apartmentCerbuckToast && (
                <div
                  data-apartment-cerbuck-toast="true"
                  className="pointer-events-auto px-3.5 py-1.5 rounded-full bg-slate-900/88 backdrop-blur-md text-emerald-200 border border-emerald-300/40 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-[11px] font-bold tracking-tight flex items-center gap-1.5"
                >
                  <span>{apartmentCerbuckToast}</span>
                </div>
              )}

              {isHouseAccessOpen && !isSampleHouseView && (
                <div
                  data-house-visitor-access-popover="true"
                  className="pointer-events-auto w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-[#111622]/96 backdrop-blur-xl text-white border border-white/20 shadow-[0_18px_45px_rgba(0,0,0,0.55)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white leading-tight">
                        Visitor Access · This Apartment
                      </div>
                      <div className="text-[10.5px] text-white/65 mt-0.5 leading-snug">
                        {getHouseStyleDisplaySpec(houseArchitectureStyle).title} · Saved separately per owned apartment.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHouseAccessOpen(false)}
                      aria-label="Close visitor access settings"
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white text-[10px] font-bold flex items-center justify-center cursor-pointer shrink-0"
                    >
                      X
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {APARTMENT_VISIT_PERMISSION_OPTIONS.map((opt) => {
                      const active = activeOwnApartmentVisitPermission === opt.id;
                      const subtitle =
                        opt.id === 'everyone'
                          ? 'Open house · Listed in Public Apartment kiosks'
                          : opt.id === 'friends'
                            ? 'Only friends can enter this apartment'
                            : 'Locked to everyone except you';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-house-access-option={opt.id}
                          onClick={() => {
                            soundEngine.playUiClick();
                            handleUpdatePlayerPrivacySettings({
                              apartmentVisits: opt.id,
                              apartmentVisitsByApartment: {
                                ...(playerPrivacySettings.apartmentVisitsByApartment ?? {}),
                                [activeOwnApartmentAccessKey]: opt.id,
                              },
                            });
                          }}
                          className={`w-full px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                              : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-white/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">{opt.label}</span>
                            {active && (
                              <span className="text-[10px] font-semibold text-emerald-300">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-white/60 mt-0.5 leading-snug">
                            {subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isHouseFriendInviteOpen && !isSampleHouseView && (
                <div
                  data-house-friend-invite-popover="true"
                  className="pointer-events-auto w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl bg-[#111622]/96 backdrop-blur-xl text-white border border-white/20 shadow-[0_18px_45px_rgba(0,0,0,0.55)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-xs font-bold text-white">
                      Invite Friend to Private House
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsHouseFriendInviteOpen(false)}
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white text-[10px] font-bold flex items-center justify-center cursor-pointer shrink-0"
                    >
                      X
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={houseInviteFriendInput}
                      onChange={(e) => setHouseInviteFriendInput(e.target.value)}
                      placeholder="Friend username or account..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/45 outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      data-house-send-invite-btn="true"
                      onClick={() => {
                        const rawFriend = houseInviteFriendInput.trim().toLowerCase();
                        if (!rawFriend) return;
                        if (isPlayerBlocked(playerPrivacySettingsRef.current.blockedPlayers, rawFriend, rawFriend)) {
                          setHouseInviteFeedback('This player is blocked. Unblock them in Privacy settings first.');
                          return;
                        }
                        const currentAptAccess = getApartmentVisitPermissionForApartment(
                          playerPrivacySettingsRef.current,
                          activeOwnApartmentAccessKey,
                        );
                        if (currentAptAccess === 'only_me') {
                          setHouseInviteFeedback('Visitor access for this apartment is set to Only me.');
                          return;
                        }
                        if (
                          currentAptAccess === 'friends' &&
                          !isFriendWith(playerSocialGraphRef.current, rawFriend, rawFriend)
                        ) {
                          setHouseInviteFeedback(
                            'Visitor access for this apartment is Friends Only. Add them as a friend first.',
                          );
                          return;
                        }
                        soundEngine.playPickup();
                        dispatchBuddyAction(`addSafezoneFriend:${rawFriend}`);
                        publishPlayerSocialMessage({
                          text: 'Invited you to visit my Private House!',
                          recipient: { id: rawFriend, name: rawFriend },
                          roomId: 'house_interior',
                        });
                        setHouseInviteFriendInput('');
                        setHouseInviteFeedback(`Invitation sent to ${rawFriend}!`);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      Invite
                    </button>
                  </div>

                  {(hud.safezoneAllowedFriends ?? []).length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                        Friends ({(hud.safezoneAllowedFriends ?? []).length})
                      </div>
                      {(hud.safezoneAllowedFriends ?? []).map((friendId) => (
                        <div
                          key={friendId}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] font-medium text-white/90"
                        >
                          <span className="truncate">{friendId}</span>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playPickup();
                              publishPlayerSocialMessage({
                                text: 'Come hang out inside my Private House!',
                                recipient: { id: friendId, name: friendId },
                                roomId: 'house_interior',
                              });
                              setHouseInviteFeedback(`Invited ${friendId}!`);
                            }}
                            className="px-2.5 py-0.5 rounded-full bg-sky-500/25 hover:bg-sky-500/40 text-sky-200 border border-sky-400/35 text-[10px] font-semibold cursor-pointer transition-colors"
                          >
                            Ping
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {houseInviteFeedback && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-[10.5px] font-semibold text-emerald-200">
                      {houseInviteFeedback}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Dynamic Supply Drop Countdown Warning Banner */}
          {hud.supplyDropBanner && peacefulUiState.combatHudVisible && (
            <div
              data-supply-drop-banner="true"
              className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none"
            >
              <div className="px-4 py-1.5 rounded-full bg-[#0d1118]/82 backdrop-blur-sm text-amber-200 border border-amber-300/40 shadow-[0_10px_28px_rgba(0,0,0,0.48)] font-semibold text-xs tracking-wide uppercase">
                <span>{hud.supplyDropBanner}</span>
              </div>
            </div>
          )}

          {/* Active Citizen Job Guide Pill (matches HANA tutorial pill 1:1 with "Cancel Job" button) */}
          {activeCitizenJobHudSummary.active &&
            hud.worldMode !== 'warzone' &&
            worldMode !== 'warzone' && (
            <div
              data-citizen-job-hud-pill="true"
              className="fixed top-3.5 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-lg pointer-events-auto select-none"
            >
              <div className="rounded-full bg-[#111622]/86 text-white border border-white/22 shadow-[0_12px_32px_rgba(0,0,0,0.48)] px-3.5 py-1.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase tracking-wide shrink-0 text-slate-950 ${
                      activeCitizenJobHudSummary.accentColor === 'cyan'
                        ? 'bg-cyan-400/90'
                        : activeCitizenJobHudSummary.accentColor === 'rose'
                          ? 'bg-rose-400/90'
                          : activeCitizenJobHudSummary.accentColor === 'violet'
                            ? 'bg-violet-400/90'
                            : activeCitizenJobHudSummary.accentColor === 'amber'
                              ? 'bg-amber-400/90'
                              : activeCitizenJobHudSummary.accentColor === 'sky'
                                ? 'bg-sky-400/90'
                                : 'bg-emerald-400/90'
                    }`}
                  >
                    {activeCitizenJobHudSummary.callerBadgeName}
                  </span>
                  <span className="text-[11px] font-medium text-white/90 truncate">
                    {activeCitizenJobHudSummary.guideText}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    handleCancelCitizenJob();
                  }}
                  data-cancel-citizen-job-hud-btn="true"
                  className="px-2.5 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.18] border border-white/12 text-[10px] font-medium text-white/80 cursor-pointer shrink-0 transition-colors"
                >
                  Cancel Job
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
              3D. TOP-RIGHT: FRAMELESS CONTROL HINT (LOGGED-IN) + WARZONE HP/LIVES OR COMPACT WEATHER PILL
             ================================================================= */}
          <div
            style={{
              top: 'max(0.65rem, var(--safe-top))',
              right: 'max(0.75rem, var(--safe-right))',
            }}
            className="fixed z-30 flex flex-col items-end gap-2 pointer-events-none select-none"
          >
            {!isGuestTourMode &&
              playMode !== 'editor' &&
              activeSpecialModal !== 'house_interior' &&
              (() => {
                const isWarzoneActive =
                  worldMode === 'warzone' || hud.worldMode === 'warzone';
                const isFloatingPinMenuActive =
                  !isWarzoneActive && (isPinTargetPopupOpen || isCafeRotaMenuExpanded);
                const isNpcChatSessionActive = !isWarzoneActive && isAnyNpcChatBarMode;
                const hints = isWarzoneActive
                  ? [
                      'WASD Move · Shift Sprint',
                      'LMB Shoot · RMB Grab Crate',
                      'Space Jump · R Reload',
                      'E Interact · F Craft',
                    ]
                  : [
                      'WASD / Click Ground · Move',
                      'Press E · Interact · Tab · Choose',
                      'Shift Sprint · Space Jump',
                      'Drag · Rotate Camera',
                    ];
                const activeHint = isFloatingPinMenuActive
                  ? 'Tab · Choose Option · Press E · Select'
                  : isNpcChatSessionActive
                    ? 'Enter · Send Chat · Tab · Dock Menu · Esc · Close'
                    : hints[controlHintIdx % hints.length];
                return (
                  <div
                    data-control-hint-frameless="true"
                    className="flex items-center justify-end text-white/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)]"
                  >
                    <span
                      key={
                        isFloatingPinMenuActive
                          ? 'pin-menu-active'
                          : isNpcChatSessionActive
                            ? 'npc-chat-active'
                            : `${isWarzoneActive ? 'wz' : 'city'}-${controlHintIdx}`
                      }
                      className="text-xs font-medium tracking-tight whitespace-nowrap control-hint-fade"
                    >
                      {activeHint}
                    </span>
                  </div>
                );
              })()}
            <div className="flex items-center gap-2 pointer-events-auto">
              {/* Compact Weather/Time/Audio Pill pinned Top-Right on Phone & Tablet so bottom-right stays 100% clear for Jump/Cast/Dock */}
              {isCompactHudLayout &&
                playMode !== 'editor' &&
                !peacefulUiState.bottomRightWeaponAndHpHudVisible && (
                  <HudWeatherAndTimeControl
                    contextId="city"
                    popoverPlacement="bottom"
                    popoverAlign="right"
                    compactPill={adaptiveViewport.isPhone}
                    lightingPreset={lightingPreset}
                    visualLightingOverride={visualLightingOverride}
                    isSoloTutorial={isSoloTutorialSession}
                    timeOfDayHours={timeOfDayHours}
                    weatherCondition={weatherCondition}
                    rainIntensityTier={rainIntensityTier}
                    autoCycleEnabled={autoTimeCycle}
                    cityLightsScale={cityLightsScale}
                    onSelectVisualLighting={handleSelectVisualLighting}
                    onSelectTimePhase={handleSelectTimePhase}
                    onCycleTimePhase={handleCycleLighting}
                    onChangeTimeOfDayHours={handleChangeTimeOfDayHours}
                    onSelectWeatherCondition={handleSelectWeatherCondition}
                    onSelectRainIntensityTier={handleSelectRainIntensityTier}
                    onToggleAutoCycle={handleToggleAutoTimeCycle}
                    onChangeCityLightsScale={handleChangeCityLightsScale}
                    audioControls={{
                      isMusicMuted,
                      isSfxMuted: isMuted,
                      musicVolumePct,
                      sfxVolumePct: audioVolumePct,
                      onToggleMusicMute: handleToggleMusic,
                      onToggleSfxMute: handleToggleAudio,
                      onChangeMusicVolumePct: handleChangeMusicVolumePct,
                      onChangeSfxVolumePct: handleChangeVolumePct,
                    }}
                  />
                )}
              {/* Warzone Compact Unified Health & Lives Frosted Capsule */}
              {peacefulUiState.populationAndLivesBarVisible && (() => {
                const currentHp = Math.max(0, Math.round(hud.hp));
                const maxHp = Math.max(1, Math.round(hud.maxHp || 150));
                const hpPercent = Math.min(100, Math.max(0, (currentHp / maxHp) * 100));
                const currentLives = Math.max(0, hud.playerWarzoneLives ?? PLAYER_WARZONE_MAX_LIVES);
                const maxLives = Math.max(1, hud.playerWarzoneMaxLives ?? PLAYER_WARZONE_MAX_LIVES);
                return (
                  <div
                    data-warzone-hp-badge="true"
                    data-warzone-lives-badge="true"
                    title={`Health: ${currentHp}/${maxHp} HP | Lives: ${currentLives}/${maxLives}`}
                    className="relative px-3.5 py-1.5 min-w-[128px] sm:min-w-[140px] h-9 rounded-full bg-[#111622]/86 border border-white/22 shadow-[0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden flex items-center justify-center"
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-emerald-400/75 transition-all duration-200 ease-out"
                      style={{ width: `${hpPercent}%` }}
                    />
                    <div className="relative z-10 flex items-center gap-1.5">
                      {Array.from({ length: maxLives }).map((_, idx) => {
                        const isFilled = idx < currentLives;
                        return (
                          <svg
                            key={`warzone-heart-${idx}`}
                            viewBox="0 0 24 24"
                            className={`w-3.5 h-3.5 transition-all duration-200 ${
                              isFilled
                                ? 'text-rose-500 fill-rose-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] scale-100'
                                : 'text-white/25 fill-black/30 opacity-45 scale-90'
                            }`}
                            aria-hidden="true"
                          >
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                          </svg>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* =================================================================
              3E. BOTTOM-RIGHT: COMPACT 3 WEAPON SLOTS ([1] Pistol, [2] Rifle, [3] Bazooka)
                  + COMPACT SQUAD / VEHICLE STATUS (Hidden in Lobby & Safezone Mode)
             ================================================================= */}
          {playMode !== 'editor' && peacefulUiState.bottomRightWeaponAndHpHudVisible && (
            <div
              aria-label="Tactical Weapon & Character HUD"
              className="fixed bottom-3 right-3 z-30 pointer-events-auto flex flex-col items-end gap-2"
            >
              <div className="flex items-center gap-2">
                <HudWeatherAndTimeControl
                  contextId="warzone"
                  popoverPlacement="top"
                  lightingPreset={lightingPreset}
                  visualLightingOverride={visualLightingOverride}
                  isSoloTutorial={isSoloTutorialSession}
                  timeOfDayHours={timeOfDayHours}
                  weatherCondition={weatherCondition}
                  rainIntensityTier={rainIntensityTier}
                  autoCycleEnabled={autoTimeCycle}
                  cityLightsScale={cityLightsScale}
                  onSelectVisualLighting={handleSelectVisualLighting}
                  onSelectTimePhase={handleSelectTimePhase}
                  onCycleTimePhase={handleCycleLighting}
                  onChangeTimeOfDayHours={handleChangeTimeOfDayHours}
                  onSelectWeatherCondition={handleSelectWeatherCondition}
                  onSelectRainIntensityTier={handleSelectRainIntensityTier}
                  onToggleAutoCycle={handleToggleAutoTimeCycle}
                  onChangeCityLightsScale={handleChangeCityLightsScale}
                />
                <HudAudioVolumeControl
                  contextId="warzone"
                  popoverPlacement="top"
                  hideMusicButton
                  isMusicMuted={isMusicMuted}
                  isSfxMuted={isMuted}
                  musicVolumePct={musicVolumePct}
                  sfxVolumePct={audioVolumePct}
                  onToggleMusicMute={handleToggleMusic}
                  onToggleSfxMute={handleToggleAudio}
                  onChangeMusicVolumePct={handleChangeMusicVolumePct}
                  onChangeSfxVolumePct={handleChangeVolumePct}
                />
              </div>
              {/* Optional Nuclear Launcher targeting button */}
              {hud.hasDeployedNuclearLauncher && hud.nuclearStrikePhase === 'idle' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-nuke-btn="open-targeting"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      dispatchBuddyAction('startNuclearStrikeTargeting');
                    }}
                    title="Press [N] to open Nuclear Targeting Satellite (Map Zoom-Out)"
                    className="-skew-x-12 px-2.5 py-1 bg-[#ff3b30] hover:bg-[#ff554a] text-white border-2 border-[#1a1a1a] shadow-[3px_3px_0_#1a1a1a] font-black text-[10px] uppercase cursor-pointer"
                  >
                    <span className="skew-x-12 inline-block">[N] NUCLEAR TARGET</span>
                  </button>
                </div>
              )}

              {/* NUCLEAR LAUNCHER TACTICAL MAP ZOOM-OUT & CINEMATIC ROCKET OVERLAY */}
              {hud.nuclearStrikePhase !== 'idle' && (
                <div
                  data-testid="nuclear-strike-hud-banner"
                  className="fixed top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex flex-col items-center gap-2"
                >
                  {hud.nuclearStrikePhase === 'targeting' ? (
                    <div className="bg-[#0d0f12] text-white border-[3px] border-[#ff3b30] shadow-[0_5px_0_#0d0f12] px-4 py-2.5 flex flex-col sm:flex-row items-center gap-3">
                      <div className="flex flex-col">
                        <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#fec83e]">
                          NUCLEAR TARGETING SATELLITE (MAP ZOOM-OUT)
                        </span>
                        <span className="text-[11px] font-bold text-white/90">
                          Move Cursor / WASD &amp; Left-Click Map to Launch Rocket (Target X:{hud.nuclearTargetCoords.x} · Z:{hud.nuclearTargetCoords.z})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="nuke-confirm-launch-btn"
                          onClick={() => dispatchBuddyAction('confirmNuclearStrikeTarget')}
                          className="-skew-x-6 px-3.5 py-1.5 bg-[#ff3b30] hover:bg-[#ff554a] text-white border-2 border-white shadow-[2px_2px_0_#000] font-black text-xs uppercase cursor-pointer"
                        >
                          <span className="skew-x-6 inline-block">LAUNCH [ENTER]</span>
                        </button>
                        <button
                          type="button"
                          data-testid="nuke-cancel-targeting-btn"
                          onClick={() => dispatchBuddyAction('cancelNuclearStrikeTarget')}
                          className="-skew-x-6 px-2.5 py-1.5 bg-[#262b30] hover:bg-[#3a4149] text-white border-2 border-white/60 font-black text-xs uppercase cursor-pointer"
                        >
                          <span className="skew-x-6 inline-block">CANCEL</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#0d0f12]/95 text-white border-[3px] border-[#fec83e] shadow-[0_4px_0_#0d0f12] px-4 py-1.5 flex items-center gap-2.5">
                      <span className="text-xs font-black uppercase tracking-wider text-[#fec83e]">
                        {hud.nuclearStrikePhase === 'tracking_rocket'
                          ? "CINEMATIC CAMERA TRACKING MLRS-MK5 'ATLAS' NUCLEAR ROCKET..."
                          : hud.nuclearStrikePhase === 'watching_explosion'
                          ? 'NUCLEAR DETONATION — CAMERA RISING TO OBSERVE TARGET BLAST!'
                          : 'BLAST COMPLETE — RETURNING CAMERA TO ORIGIN...'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Frosted Glass Tactical Weapon Slots ([1] Pistol, [2] Rifle, [3] Bazooka) */}
              {hud.controlMode === 'tank' ? (
                <div className="flex items-center gap-2">
                  {hud.grabbedPropName === 'Blitz Plane' && (
                    <>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-plane-btn="climb"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          dispatchBuddyAction('planeClimbStep');
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#0d1118]/78 hover:bg-sky-400/25 backdrop-blur-sm text-sky-200 font-semibold text-xs border border-sky-300/45 shadow-[0_6px_20px_rgba(0,0,0,0.4)] cursor-pointer transition-colors"
                      >
                        [Space] Climb
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-plane-btn="descend"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          dispatchBuddyAction('planeDescendStep');
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#0d1118]/78 hover:bg-rose-500/25 backdrop-blur-sm text-rose-200 font-semibold text-xs border border-rose-400/45 shadow-[0_6px_20px_rgba(0,0,0,0.4)] cursor-pointer transition-colors"
                      >
                        [C] Descend
                      </button>
                    </>
                  )}
                  <div className="px-3.5 py-1.5 rounded-full bg-emerald-400/20 backdrop-blur-sm text-emerald-100 font-semibold text-xs border border-emerald-300/50 shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
                    <span className="uppercase">
                      {hud.grabbedPropName || 'Tank'} ({hud.tankStoredCrates}/4 Crates)
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {(hud.hudWeaponBadges ?? []).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      tabIndex={-1}
                      data-weapon-btn={w.slotId}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        dispatchBuddyAction(w.actionEvent);
                      }}
                      className={`px-3 py-1.5 rounded-full backdrop-blur-sm font-semibold text-xs tracking-wide border transition-all cursor-pointer ${
                        w.isActive
                          ? 'bg-emerald-400/25 text-white border-emerald-300/75 -translate-y-0.5 shadow-[0_8px_24px_rgba(16,185,129,0.28)]'
                          : w.kind === 'tactical'
                            ? 'bg-[#111622]/86 hover:bg-amber-300/18 text-amber-100 border-amber-300/35 shadow-[0_6px_18px_rgba(0,0,0,0.4)]'
                            : 'bg-[#111622]/86 hover:bg-[#192133]/92 text-white/90 border-white/22 hover:border-white/35 shadow-[0_6px_18px_rgba(0,0,0,0.4)]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded-full bg-white/12 text-white/95 text-[10px] font-mono-tabular font-semibold">
                          {w.ammoCount}
                        </span>
                        <span>{w.label}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              3E-2. BOTTOM-CENTER: SHORELINE FISHING HUD, NEEDLE GAUGE & 3D CATCH SHOWCASE MODAL
             ================================================================= */}
          {playMode !== 'editor' &&
            (canCastWithEquippedRod || fishingPhase !== 'idle' || Boolean(lastCaughtFishToast)) && (
            <ShorelineFishingHudAndShowcase
              nearbyWaterZone={nearbyWaterZone}
              fishingPhase={fishingPhase}
              fishingCastPower={fishingCastPower}
              fishingHintMessage={fishingHintMessage}
              fishingMinigame={fishingMinigame}
              isHoldingReel={isHoldingReel}
              caughtFishBucketCount={caughtFishBucket.length}
              lastCaughtFishToast={lastCaughtFishToast}
              onStartChargeCast={() => {
                requireManualRecastReleaseRef.current = false;
                if (
                  canStartManualFishingCast({
                    fishingPhase,
                    canCastWithEquippedRod,
                    bucketCount: caughtFishBucket.length,
                    hasCatchModalOpen: Boolean(lastCaughtFishToast),
                    requireManualRecastRelease: false,
                    nowMs: performance.now(),
                    recastLockedUntilMs: recastLockedUntilMsRef.current,
                  })
                ) {
                  ensureFishingRodEquipped();
                  setIsChargingCast(true);
                  setFishingPhase('charging');
                }
              }}
              onReleaseChargeCast={() => {
                if (fishingPhase === 'charging') {
                  launchShorelineCast(fishingCastPower);
                }
              }}
              onSetHoldingReel={(holding) => {
                setIsHoldingReel(holding);
              }}
              onCancelCast={() => {
                soundEngine.playUiClick();
                clearFishingCastTimers();
                setIsChargingCast(false);
                setIsHoldingReel(false);
                setFishingMinigame(null);
                setFishingHintMessage(null);
                setFishingPhase('idle');
              }}
              onTriggerFishingAction={handleTriggerFishingAction}
              onKeepCaughtFish={() => {
                soundEngine.playUiClick();
                requireManualRecastReleaseRef.current = false;
                recastLockedUntilMsRef.current = performance.now() + 260;
                setLastCaughtFishToast(null);
              }}
              onReleaseCaughtFish={(fish) => {
                soundEngine.playUiClick();
                requireManualRecastReleaseRef.current = false;
                recastLockedUntilMsRef.current = performance.now() + 260;
                setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
                setLastCaughtFishToast(null);
              }}
            />
          )}

          {/* =================================================================
              3E2. KAI INCOMING PHONE CALL (inside Cerria OS Smartphone frame)
             ================================================================= */}
          {playMode !== 'editor' && kaiIncomingCall !== 'idle' && (
            <KaiSmartphoneCallOverlay
              callState={kaiIncomingCall}
              hasMetKai={Boolean(kaiPhoneState.met)}
              clockLabel={(() => {
                const wrapped = ((timeOfDayHours % 24) + 24) % 24;
                const hh = Math.floor(wrapped);
                const mm = Math.floor((wrapped - hh) * 60);
                return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
              })()}
              onAccept={() => setKaiIncomingCall('answered')}
              onDecline={() => setKaiIncomingCall('idle')}
              onEndCall={() => setKaiIncomingCall('idle')}
            />
          )}

          {playMode !== 'editor' && npcJobIncomingCallState !== 'idle' && (
            <NpcJobSmartphoneCallOverlay
              callState={npcJobIncomingCallState}
              proposal={npcJobIncomingCallProposal}
              clockLabel={(() => {
                const wrapped = ((timeOfDayHours % 24) + 24) % 24;
                const hh = Math.floor(wrapped);
                const mm = Math.floor((wrapped - hh) * 60);
                return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
              })()}
              onAnswerCall={handleAnswerNpcJobIncomingCall}
              onAcceptJobOffer={handleAcceptNpcJobOfferInBubble}
              onDecline={handleDeclineNpcJobIncomingCall}
              onEndCall={handleEndNpcJobIncomingCall}
            />
          )}

          {/* =================================================================
              3F. BOTTOM-LEFT: FROSTED SOCIAL CHAT BAR (Adaptive Desktop / Tablet / Phone)
             ================================================================= */}
          {playMode !== 'editor' &&
            activeSpecialModal !== 'house_interior' &&
            !districtFlyoverUi?.active &&
            hanaTourPhase !== 'welcome' &&
            hanaTourPhase !== 'smartphone' &&
            (hanaTourPhase !== 'bottom_dock' ||
              HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'chat_bar') && (
            <div
              data-cerria-chat-bar="true"
              style={{
                bottom: adaptiveViewport.isCompactHeight
                  ? 'max(0.45rem, var(--safe-bottom))'
                  : 'max(0.65rem, var(--safe-bottom))',
                left: 'max(0.75rem, var(--safe-left))',
                right: adaptiveViewport.isPhonePortrait
                  ? 'max(0.75rem, var(--safe-right))'
                  : undefined,
              }}
              className={`fixed z-30 pointer-events-auto flex flex-col items-start gap-2 ${
                hanaTourPhase === 'bottom_dock' &&
                HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'chat_bar'
                  ? 'rounded-full ring-[3px] ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.65)]'
                  : ''
              } ${
                adaptiveViewport.isPhonePortrait
                  ? 'w-auto'
                  : adaptiveViewport.isCompactHeight
                    ? 'w-[min(256px,42vw)]'
                    : adaptiveViewport.isTablet
                      ? 'w-[min(264px,38vw)]'
                      : 'w-[calc(100vw-2rem)] max-w-[288px]'
              }`}
            >
              {/* Incoming Private Chat Notification Popup (Hidden during active NPC Dialogue) */}
              {!isAnyNpcChatBarMode && activePrivateNotificationToast && (
                <button
                  type="button"
                  data-private-chat-toast="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    const senderUser = activePrivateNotificationToast.user;
                    openSmartphoneApp('messages', { privateUser: senderUser });
                  }}
                  className="max-w-[280px] rounded-2xl bg-[#0d1118]/84 hover:bg-[#151c28]/92 backdrop-blur-sm text-white border border-amber-300/35 shadow-[0_12px_32px_rgba(0,0,0,0.48)] px-3.5 py-2 text-left cursor-pointer transition-all active:scale-[0.99] select-none"
                >
                  <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-white/10">
                    <span className="px-2 py-0.5 rounded-full bg-amber-300/20 text-amber-200 border border-amber-300/35 text-[9px] font-semibold uppercase tracking-wide">
                      Private
                    </span>
                    <span className="text-[10.5px] font-semibold text-white/90 truncate max-w-[140px]">
                      {activePrivateNotificationToast.senderName}
                    </span>
                  </div>
                  <div className="text-[11px] font-normal text-white/80 truncate">
                    {activePrivateNotificationToast.text}
                  </div>
                </button>
              )}

              {(() => {
                const bottomChatTarget = resolveBottomChatInputTarget({
                  isMerchantNpcChatOpen: activeSpecialModal === 'npc_merchant',
                  isCitizenNpcChatOpen: isCitizenChatBarMode,
                  activeNpcName: activeNpcChatBarName,
                  activeNpcBadgeLabel: activeNpcChatBarLabel,
                  isPrivateChatSurfaceOpen: isSocialChatVisible,
                  selectedPrivateUser,
                });
                const isNpcTarget = bottomChatTarget.kind === 'npc';
                return (
              <form
                aria-label={bottomChatTarget.ariaLabel}
                data-social-talk-bar="true"
                data-chat-route={bottomChatTarget.routeAttr}
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = socialChatText.trim();
                  if (!trimmed) return;
                  const isNpcDomOpen =
                    typeof document !== 'undefined' &&
                    (document.querySelector(
                      '[data-npc-merchant-modal="true"][aria-hidden="false"]',
                    ) !== null ||
                      document.querySelector(
                        '[data-citizen-chat-modal="true"][aria-hidden="false"]',
                      ) !== null);
                  const submitTarget = resolveBottomChatInputTarget({
                    isMerchantNpcChatOpen:
                      activeSpecialModal === 'npc_merchant' ||
                      activeSpecialModalRef.current === 'npc_merchant',
                    isCitizenNpcChatOpen: isCitizenChatBarMode,
                    hasDomNpcDialogOpen: isNpcDomOpen,
                    activeNpcName: activeNpcChatBarName,
                    activeNpcBadgeLabel: activeNpcChatBarLabel,
                    isPrivateChatSurfaceOpen: isSocialChatVisible,
                    selectedPrivateUser,
                  });

                  if (submitTarget.kind === 'npc') {
                    // Strictly route ONLY to active NPC dialogue; never publish to world chat or speech bubbles.
                    window.dispatchEvent(
                      new CustomEvent(
                        submitTarget.channel === 'citizen_dialogue'
                          ? 'citizen-dialogue-user-chat'
                          : 'npc-merchant-user-chat',
                        { detail: { text: trimmed } },
                      ),
                    );
                    setSocialChatText('');
                    window.requestAnimationFrame(() => {
                      document
                        .querySelector<HTMLInputElement>('[data-social-chat-input="true"]')
                        ?.focus();
                    });
                    return;
                  }

                  if (submitTarget.kind === 'private') {
                    // Strictly deliver to the selected private thread; never broadcast to world chat.
                    publishPlayerSocialMessage({
                      text: trimmed,
                      recipient: submitTarget.recipient,
                    });
                    setSocialChatText('');
                    return;
                  }

                  const slashEmote = parseSocialEmoteCommand(trimmed);
                  if (slashEmote) {
                    soundEngine.playUiClick();
                    dispatchBuddyAction(`playEmote:${slashEmote}`);
                    setSocialChatText('');
                    setIsQuickPoseModalOpen(false);
                    return;
                  }

                  publishPlayerSocialMessage({ text: trimmed });
                  setSocialChatText('');
                }}
                className="relative w-full flex items-center gap-1.5 bg-[#111622]/86 border border-white/22 focus-within:border-white/35 shadow-[0_8px_28px_rgba(0,0,0,0.45)] px-2 py-1.5 rounded-full transition-colors"
              >
                {bottomChatTarget.kind === 'npc' ? (
                  <span
                    data-social-chat-mode="npc"
                    className="px-2 py-0.5 rounded-full bg-amber-300/90 text-slate-950 text-[10px] font-semibold shrink-0"
                  >
                    {bottomChatTarget.npcBadgeLabel}
                  </span>
                ) : (
                  <div ref={bubbleColorPickerRef} className="relative shrink-0">
                    <button
                      type="button"
                      data-chat-bubble-color-btn="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setIsBubbleColorPickerOpen((prev) => !prev);
                      }}
                      aria-label="Speech bubble color"
                      aria-expanded={isBubbleColorPickerOpen}
                      title="Change speech bubble color"
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        isBubbleColorPickerOpen
                          ? 'bg-white/18 ring-1 ring-white/35'
                          : 'hover:bg-white/12'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: chatBubbleBgColor }}
                        className="w-4 h-4 rounded-full border border-white/65 shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
                      />
                    </button>

                    {isBubbleColorPickerOpen && (
                      <div
                        data-chat-bubble-color-popover="true"
                        className="absolute bottom-[calc(100%+10px)] left-0 z-50 px-2.5 py-2 rounded-2xl bg-[#13191f]/96 border border-white/[0.15] shadow-[0_14px_34px_rgba(0,0,0,0.68)] flex items-center gap-2 cerria-popover-enter"
                      >
                        {BUBBLE_COLOR_SWATCHES.map((swatch) => {
                          const isSelected =
                            chatBubbleBgColor.toLowerCase() === swatch.bg.toLowerCase();
                          return (
                            <button
                              key={swatch.bg}
                              type="button"
                              data-chat-bubble-swatch={swatch.bg}
                              title={swatch.label}
                              aria-label={swatch.label}
                              onClick={() => {
                                soundEngine.playUiClick();
                                setChatBubbleBgColor(swatch.bg);
                                setChatBubbleTextColor(swatch.text);
                                window.dispatchEvent(
                                  new CustomEvent('update-social-bubble-style', {
                                    detail: { bgColor: swatch.bg, textColor: swatch.text },
                                  }),
                                );
                                setIsBubbleColorPickerOpen(false);
                              }}
                              style={{ backgroundColor: swatch.bg, color: swatch.text }}
                              className={`w-6 h-6 rounded-full flex items-center justify-center border transition-transform cursor-pointer hover:scale-110 active:scale-95 ${
                                isSelected
                                  ? 'border-[#5cce14] ring-2 ring-[#5cce14]/55 scale-105'
                                  : 'border-white/30'
                              }`}
                            >
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 stroke-[2.8]" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <input
                  type="text"
                  data-social-chat-input="true"
                  maxLength={bottomChatTarget.maxLength}
                  value={socialChatText}
                  onChange={(e) => setSocialChatText(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      setIsBubbleColorPickerOpen(false);
                      e.currentTarget.blur();
                      if (isNpcTarget) {
                        setDockGiftPickerTarget(null);
                        setIsCitizenDialogueOpen(false);
                        if (activeSpecialModal === 'npc_merchant') {
                          setActiveSpecialModal('none');
                        }
                      }
                    }
                  }}
                  placeholder={bottomChatTarget.placeholder}
                  className="flex-1 min-w-0 px-2.5 py-0.5 bg-transparent text-white placeholder:text-white/45 font-normal text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  data-social-chat-send="true"
                  title={isNpcTarget ? 'Ask' : 'Send message'}
                  aria-label={isNpcTarget ? 'Ask' : 'Send'}
                  className={`${
                    isNpcTarget ? 'h-8 px-3' : 'w-8 h-8'
                  } rounded-full font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0 ${
                    isNpcTarget
                      ? 'bg-gradient-to-br from-amber-300 to-amber-500 hover:brightness-110 text-slate-950 shadow-[0_3px_10px_rgba(245,158,11,0.4)]'
                      : 'bg-gradient-to-br from-sky-400 to-blue-600 hover:brightness-110 border border-sky-200/45 text-white shadow-[0_3px_10px_rgba(56,189,248,0.42)]'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                  {isNpcTarget && <span>Ask</span>}
                </button>
              </form>
                );
              })()}
            </div>
          )}

          {/* Mission guide chip: active waypoint guidance from Daily Missions */}
          {missionGuide && playMode !== 'editor' && (
            <div
              data-mission-guide-chip="true"
              className="fixed left-1/2 top-[60px] z-40 -translate-x-1/2 pointer-events-none select-none"
            >
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#111622]/86 text-white border border-white/22 shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
                <span className="w-2 h-2 rounded-full shrink-0 bg-emerald-400 animate-pulse" />
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap text-white/92">
                  {missionGuide.stage === 'to_kiosk'
                    ? missionGuide.stationLabel
                      ? `Transit Kiosk → ${missionGuide.stationLabel}`
                      : 'Go to Nearest Transit Kiosk'
                    : missionGuide.title}
                </span>
                {missionGuide.stage === 'direct' && missionGuideDistanceM != null && (
                  <span className="text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
                    {missionGuideDistanceM} m
                  </span>
                )}
                <button
                  type="button"
                  data-mission-guide-cancel="true"
                  aria-label="Cancel mission guide"
                  onClick={() => {
                    soundEngine.playUiClick();
                    window.dispatchEvent(
                      new CustomEvent('set-tutorial-waypoint', {
                        detail: { target: 'none' },
                      }),
                    );
                    clearMissionGuide();
                  }}
                  className="pointer-events-auto w-5 h-5 rounded-full shrink-0 bg-white/[0.1] hover:bg-rose-500/80 text-white/85 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
              3F-2. BOTTOM-CENTER: inZOI MINI AVATAR CARD + QUICK SLOTS HERO DOCK
             ================================================================= */}
          {playMode !== 'editor' &&
            activeSpecialModal !== 'house_interior' &&
            !districtFlyoverUi?.active &&
            (hanaTourPhase === 'none' ||
              (hanaTourPhase === 'welcome' &&
                HANA_WELCOME_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'game_overview') ||
              hanaTourPhase === 'smartphone' ||
              (hanaTourPhase === 'bottom_dock' &&
                (HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'avatar_dock' ||
                  HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'action_buttons'))) &&
            hud.worldMode !== 'warzone' &&
            (!isAnyNpcChatBarMode || isCitizenDialogueOpen || activeSpecialModal === 'npc_merchant') &&
            fishingPhase === 'idle' &&
            !lastCaughtFishToast && (() => {
              const activeSelectedTarget =
                selectedTargetUser &&
                !selectedTargetUser.isSelf &&
                String(selectedTargetUser.id) !== '0'
                  ? selectedTargetUser
                  : null;
              const isPairedModeActive = Boolean(
                pairedInteractTarget || pairedStatus?.active,
              );
              const chattingNpcFallbackTarget: NearbyEntityUser | null = (() => {
                if (isCitizenDialogueOpen && activeCitizenId) {
                  const foundNearby = (hud.nearbyRadiusUsers ?? []).find(
                    (u) => String(u.id) === String(activeCitizenId),
                  );
                  if (foundNearby) return foundNearby;
                  const citizenProfile = getCitizenProfile(activeCitizenId);
                  return {
                    id: activeCitizenId,
                    name: citizenProfile?.name ?? String(activeCitizenId),
                    distance: 1.5,
                    team: 'blue',
                    status: 'Online',
                    isSelf: false,
                    isNpc: true,
                    gender:
                      activeCitizenId === 'citizen_bima' ||
                      activeCitizenId === 'citizen_kenji' ||
                      activeCitizenId === 'city_plaza_raka'
                        ? 'male'
                        : 'female',
                  };
                }
                if (activeSpecialModal === 'npc_merchant') {
                  const isKai = merchantLocation === 'beach_house';
                  const isNadia = merchantLocation === 'central_plaza';
                  const merchantId = isKai
                    ? 'npc_kai'
                    : isNadia
                      ? 'city_plaza_nadia'
                      : 'npc_hana';
                  const foundNearby = (hud.nearbyRadiusUsers ?? []).find(
                    (u) => String(u.id) === merchantId,
                  );
                  if (foundNearby) return foundNearby;
                  return {
                    id: merchantId,
                    name: isKai ? 'Kai' : isNadia ? 'Nadia' : 'Hana',
                    distance: 1.5,
                    team: isNadia ? 'red' : 'blue',
                    status: isNadia ? 'Central Plaza Merchant' : 'Online',
                    isSelf: false,
                    isNpc: true,
                    isMerchant: true,
                    merchantLocation: isKai
                      ? 'beach_house'
                      : isNadia
                        ? 'central_plaza'
                        : 'lobby_cafe',
                    gender: isKai ? 'male' : 'female',
                  };
                }
                return null;
              })();
              // WS27: Keep the NPC profile dock anchored when a live pending togetherness chip exists
              // (even after the player closes the chat modal).
              const pendingChipNpcFallbackTarget: NearbyEntityUser | null = (() => {
                if (!pendingDockChip) return null;
                const canonicalId = npcIdToCitizenId(pendingDockChip.npcId);
                const citizenProfile = getCitizenProfile(canonicalId);
                const persona = getNpcPersona(pendingDockChip.npcId);
                return resolveLiveNpcTargetEntity<NearbyEntityUser>({
                  npcId: pendingDockChip.npcId,
                  nearbyUsers: hud.nearbyRadiusUsers ?? [],
                  selectedTarget: activeSelectedTarget,
                  fallbackName: citizenProfile?.name ?? persona?.displayName,
                });
              })();
              // Never auto-switch the bottom dock on proximity; only switch after explicit press-and-hold interaction, active pair mode, active NPC chat, or live pending togetherness chip
              const dockTargetEntity =
                activeSelectedTarget ??
                pairedInteractTarget ??
                chattingNpcFallbackTarget ??
                pendingChipNpcFallbackTarget;
              const nearbyCycleList = (hud.nearbyRadiusUsers ?? []).filter(
                (u) => String(u.id) !== '0' && u.distance <= 8.5,
              );
              const canCycleNearby =
                Boolean(dockTargetEntity) && nearbyCycleList.length > 1;

              return (
                <HudBottomAvatarDock
                  playerDisplayName={
                    isGuestTourMode ? 'Guest' : playerDisplayName || 'Cerria Citizen'
                  }
                  characterGender={characterGender}
                  isGuestMode={isGuestTourMode}
                  statusLabel={
                    equippedScooterKind
                      ? 'Riding'
                      : activeQuickPoseId
                        ? 'Posing'
                        : hud.equippedWeapon === 'Joran Fishing'
                          ? 'Fishing'
                          : isInsideGlasshouseCafe
                            ? 'In Cafe'
                            : isInsideGrandCasino
                              ? 'Casino'
                              : isInsideHiddenForest
                                ? 'In Hollow'
                                : isInsidePrivateHouse
                                  ? 'Home'
                                  : 'Online'
                  }
                  statusTone={
                    equippedScooterKind || hud.equippedWeapon === 'Joran Fishing'
                      ? 'emerald'
                      : activeQuickPoseId
                        ? 'sky'
                        : isInsideGlasshouseCafe || isInsideGrandCasino
                          ? 'amber'
                          : 'emerald'
                  }
                  isFishingRodEquipped={hud.equippedWeapon === 'Joran Fishing'}
                  isSelfVerifiedCitizen={hasVerifiedCitizenPassport}
                  equippedScooterKind={isGuestTourMode ? null : equippedScooterKind}
                  ownedScooterIds={isGuestTourMode ? [] : effectiveOwnedScooterIds}
                  canMountScooterOutdoors={
                    worldMode !== 'warzone' &&
                    !isInsidePrivateHouse &&
                    !isInsideGlasshouseCafe &&
                    !isInsideGrandCasino &&
                    !isInsideHiddenForest &&
                    activeSpecialModal === 'none' &&
                    !hud.isRidingCityTram &&
                    hud.controlMode !== 'tank'
                  }
                  targetEntity={dockTargetEntity}
                  isTargetLocked={Boolean(dockTargetEntity)}
                  isTargetInteractionOpen={
                    isTargetMenuExpanded ||
                    isPairedModeActive ||
                    isCitizenDialogueOpen ||
                    activeSpecialModal === 'npc_merchant'
                  }
                  isPairedModeActive={isPairedModeActive}
                  isNpcChatSessionActive={
                    isCitizenDialogueOpen || activeSpecialModal === 'npc_merchant'
                  }
                  isTourHighlighted={
                    hanaTourPhase === 'bottom_dock' &&
                    HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'avatar_dock'
                  }
                  isActionButtonsTourHighlighted={
                    hanaTourPhase === 'bottom_dock' &&
                    HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'action_buttons'
                  }
                  isSmartphonePortraitTourHighlighted={
                    hanaTourPhase === 'welcome' &&
                    HANA_WELCOME_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'game_overview'
                  }
                  isMyThingsShortcutsTourHighlighted={
                    hanaTourPhase === 'smartphone' &&
                    HANA_SMARTPHONE_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'my_things'
                  }
                  pendingTogethernessChip={pendingDockChip}
                  showPendingChipLabel={Boolean(
                    pendingDockChip && !seenDockChipLabels.includes(pendingDockChip.category),
                  )}
                  onTapPendingTogethernessChip={handleTapPendingDockChip}
                  canCycleTargetEntity={canCycleNearby}
                  hasOwnedPairedAnimations={ownedPairedItems.length > 0}
                  onToggleTargetInteraction={() => {
                    setIsPinTargetPopupOpen(false);
                    setIsTargetMenuExpanded((prev) => !prev);
                  }}
                  onClearTargetEntity={() => {
                    setIsPinTargetPopupOpen(false);
                    setSelectedTargetPinId(null);
                    setIsTargetMenuExpanded(false);
                    setSelectedTargetUser(null);
                    window.dispatchEvent(new CustomEvent('clear-character-selection'));
                  }}
                  onCycleTargetEntity={() => {
                    if (!dockTargetEntity || nearbyCycleList.length <= 1) return;
                    const currentIdx = nearbyCycleList.findIndex(
                      (u) => String(u.id) === String(dockTargetEntity.id),
                    );
                    const nextIdx =
                      currentIdx >= 0 ? (currentIdx + 1) % nearbyCycleList.length : 0;
                    const nextUser = nearbyCycleList[nextIdx];
                    if (nextUser) {
                      setIsPinTargetPopupOpen(false);
                      setSelectedTargetUser(nextUser);
                      setIsTargetMenuExpanded(true);
                      if (nextUser.isNpc) {
                        window.dispatchEvent(
                          new CustomEvent('npc-attention-pause', { detail: { id: nextUser.id } }),
                        );
                      }
                      window.dispatchEvent(
                        new CustomEvent('select-character-by-id', {
                          detail: { id: nextUser.id },
                        }),
                      );
                    }
                  }}
                  onOpenTargetProfile={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    setIsTargetMenuExpanded(false);
                    setPairedInteractTarget(null);
                    openSmartphoneApp('profile', { profileTarget: entity });
                  }}
                  onWhisperTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    setIsTargetMenuExpanded(false);
                    setPairedInteractTarget(null);
                    setIsKioskModalOpen(false);
                    setIsProfileModalOpen(false);
                    setIsPersonalWalletModalOpen(false);
                    setActiveSpecialModal('none');
                    setActiveTeleportKioskModal('none');
                    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                    setSelectedPrivateUser(entity);
                    setIsSocialChatModalOpen(true);
                  }}
                  onTalkMerchantTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    setIsTargetMenuExpanded(false);
                    setIsKioskModalOpen(false);
                    setIsSocialChatModalOpen(false);
                    setIsPersonalWalletModalOpen(false);
                    setActiveTeleportKioskModal('none');
                    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                    const location =
                      entity.merchantLocation ??
                      (entity.id === 'npc_beach' || entity.id === 'npc_kai'
                        ? 'beach_house'
                        : entity.id === 'city_plaza_nadia' || entity.id === 'npc_nadia'
                          ? 'central_plaza'
                          : 'lobby_cafe');
                    window.dispatchEvent(
                      new CustomEvent('open-npc-merchant-ui', {
                        detail: { location },
                      }),
                    );
                  }}
                  onOpenMerchantCatalogTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    setIsTargetMenuExpanded(false);
                    setIsKioskModalOpen(false);
                    setIsSocialChatModalOpen(false);
                    setIsPersonalWalletModalOpen(false);
                    setIsCitizenDialogueOpen(false);
                    setActiveSpecialModal('none');
                    setActiveTeleportKioskModal('none');
                    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                    if (
                      entity.id === 'city_plaza_nadia' ||
                      entity.id === 'npc_nadia' ||
                      entity.merchantLocation === 'central_plaza'
                    ) {
                      setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
                      setActiveDistrictPlazaCatalog('CENTRAL-PLAZA');
                      return;
                    }
                    if (
                      entity.id === 'npc_kai' ||
                      entity.id === 'npc_beach' ||
                      entity.merchantLocation === 'beach_house'
                    ) {
                      openHarborCatalog(null);
                      return;
                    }
                    setWestPlazaInitialDept(null);
                    setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
                    setActiveDistrictPlazaCatalog('WEST-PLAZA');
                  }}
                  onTalkCitizenTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    openCitizenDialogueForId(String(entity.id), 'sesi_chat');
                  }}
                  onGiftTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    setIsTargetMenuExpanded(false);
                    setPairedInteractTarget(null);
                    const namedGiftNpc = resolveNpcId(String(entity.id));
                    if (namedGiftNpc) {
                      const isChattingWithThisNpc =
                        (isCitizenDialogueOpen &&
                          resolveNpcId(String(activeCitizenId)) === namedGiftNpc) ||
                        (activeSpecialModal === 'npc_merchant' &&
                          ((merchantLocation === 'beach_house' && namedGiftNpc === 'kai') ||
                            (merchantLocation === 'central_plaza' && namedGiftNpc === 'nadia') ||
                            (merchantLocation === 'lobby_cafe' && namedGiftNpc === 'hana')));
                      // WS13: Never give silently outside chat; open chat session first if not open.
                      if (!isChattingWithThisNpc) {
                        closeSmartphone();
                        if (
                          namedGiftNpc === 'hana' ||
                          namedGiftNpc === 'kai' ||
                          namedGiftNpc === 'nadia'
                        ) {
                          setMerchantLocation(
                            namedGiftNpc === 'kai'
                              ? 'beach_house'
                              : namedGiftNpc === 'nadia'
                                ? 'central_plaza'
                                : 'lobby_cafe',
                          );
                          setActiveSpecialModal('npc_merchant');
                        } else {
                          openCitizenDialogueForId(npcIdToCitizenId(namedGiftNpc), 'sesi_chat');
                        }
                      }
                      const cleanName =
                        getNpcPersona(namedGiftNpc)?.displayName ??
                        entity.name.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim();
                      setDockGiftPickerTarget((prev) =>
                        prev && prev.npcId === namedGiftNpc && isChattingWithThisNpc
                          ? null
                          : { npcId: namedGiftNpc, displayName: cleanName, entity },
                      );
                      return;
                    }
                    const canonicalCitizen = resolveCanonicalCitizenId(String(entity.id));
                    if (canonicalCitizen) {
                      closeSmartphone();
                      openCitizenDialogueForId(canonicalCitizen, 'sesi_chat');
                      return;
                    }
                    const recipientHandle =
                      entity.nearAccountId?.trim() ||
                      entity.name.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim();
                    if (recipientHandle) {
                      setRespiteTransferRecipient(recipientHandle);
                    }
                    setPersonalWalletTab('wallet');
                    openSmartphoneApp('wallet');
                  }}
                  isPlayerPillionActive={Boolean(playerPillionStatus?.active)}
                  onRideTogetherTarget={(entity) => {
                    setIsPinTargetPopupOpen(false);
                    if (playerPillionStatus?.active) {
                      dispatchBuddyAction('dismountPlayerPillion');
                      return;
                    }
                    dispatchBuddyAction(
                      `requestPlayerPillion:${JSON.stringify({
                        targetId: entity.id,
                        targetName: entity.name.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim(),
                      })}`,
                    );
                  }}
                  onInteractTarget={(entity) => {
                    const namedNpc = resolveNpcId(String(entity.id));
                    if (namedNpc) {
                      const isChattingWithThisNpc =
                        (isCitizenDialogueOpen &&
                          resolveNpcId(String(activeCitizenId)) === namedNpc) ||
                        (activeSpecialModal === 'npc_merchant' &&
                          ((merchantLocation === 'beach_house' && namedNpc === 'kai') ||
                            (merchantLocation === 'central_plaza' && namedNpc === 'nadia') ||
                            (merchantLocation === 'lobby_cafe' && namedNpc === 'hana')));
                      // WS13: Relational paired pose with named NPCs ONLY runs through the chat session & closeness check.
                      if (!isChattingWithThisNpc) {
                        closeSmartphone();
                        if (namedNpc === 'hana' || namedNpc === 'kai' || namedNpc === 'nadia') {
                          setMerchantLocation(
                            namedNpc === 'kai'
                              ? 'beach_house'
                              : namedNpc === 'nadia'
                                ? 'central_plaza'
                                : 'lobby_cafe',
                          );
                          setActiveSpecialModal('npc_merchant');
                        } else {
                          openCitizenDialogueForId(npcIdToCitizenId(namedNpc), 'sesi_chat');
                        }
                        return;
                      }
                      setDockGiftPickerTarget(null);
                      window.dispatchEvent(
                        new CustomEvent('npc-chat-interaction-request', {
                          detail: { npcId: namedNpc, kind: 'pair_pose', targetEntity: entity },
                        }),
                      );
                      return;
                    }
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    setIsQuickPoseModalOpen(false);
                    setSelectedTargetUser(entity);
                    setIsTargetMenuExpanded(true);
                    setIsKioskModalOpen(false);
                    setIsProfileModalOpen(false);
                    setIsSocialChatModalOpen(false);
                    setIsPersonalWalletModalOpen(false);
                    setActiveSpecialModal('none');
                    setActiveTeleportKioskModal('none');
                    window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                    setPairedInteractTarget(entity);
                  }}
                  onOpenProfile={() => {
                    openSmartphoneApp('profile', { toggleIfActive: true });
                  }}
                  onOpenBag={() => {
                    setMyThingsTab('items');
                    openSmartphoneApp('my_things', { toggleIfActive: true });
                  }}
                  onOpenScooterShowroom={() => {
                    setMyThingsTab('vehicles');
                    openSmartphoneApp('my_things', { toggleIfActive: true });
                  }}
                  onToggleFishingRod={() => {
                    if (hud.equippedWeapon === 'Joran Fishing') {
                      setIsChargingCast(false);
                      setIsHoldingReel(false);
                      setFishingMinigame(null);
                      setFishingHintMessage(null);
                      setFishingPhase('idle');
                      dispatchBuddyAction('qcEquipWeapon:unarmed');
                    } else {
                      dispatchBuddyAction('qcEquipWeapon:fishing_rod');
                    }
                  }}
                  onToggleScooterKind={(kind) => {
                    if (equippedScooterKind === kind) {
                      dispatchBuddyAction('unequipScooter');
                    } else {
                      dispatchBuddyAction(`equipScooter:${kind}`);
                    }
                  }}
                  isQuickPoseOpen={isQuickPoseModalOpen}
                  hasActiveQuickPose={Boolean(activeQuickPoseId)}
                  onToggleQuickPose={() => {
                    setIsQuickPoseModalOpen((prev) => {
                      const next = !prev;
                      if (next) {
                        closeSmartphone();
                        setPairedInteractTarget(null);
                        setIsSocialChatModalOpen(false);
                        setIsKioskModalOpen(false);
                        setIsCitizenDialogueOpen(false);
                        setActiveSpecialModal('none');
                        setActiveTeleportKioskModal('none');
                        window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                        window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
                      }
                      return next;
                    });
                  }}
                  isSelfieCameraOpen={isSelfieCameraOpen}
                  onOpenSelfieCamera={
                    worldMode !== 'warzone'
                      ? () => {
                          closeSmartphone();
                          setIsQuickPoseModalOpen(false);
                          setIsKioskModalOpen(false);
                          setIsProfileModalOpen(false);
                          setIsSocialChatModalOpen(false);
                          setIsPersonalWalletModalOpen(false);
                          setIsPersonalBagModalOpen(false);
                          setIsPinTargetPopupOpen(false);
                          setIsTargetMenuExpanded(false);
                          setPairedInteractTarget(null);
                          setActiveSpecialModal('none');
                          setActiveTeleportKioskModal('none');
                          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
                          setIsSelfieCameraOpen(true);
                        }
                      : undefined
                  }
                  isSmartphoneOpen={isSmartphoneOsOpen}
                  isSocialChatModalOpen={isSocialChatModalOpen}
                  smartphoneBadgeCount={
                    unreadPrivateCount + unreadLetterCount + activePendingWalletTxCount
                  }
                  hasUrgentSmartphoneBadge={activePendingWalletTxCount > 0}
                  onToggleSmartphone={() => {
                    if (
                      hanaTourPhase === 'welcome' &&
                      HANA_WELCOME_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'game_overview'
                    ) {
                      setHanaTourPhase('smartphone');
                      setHanaTourStepIdx(0);
                      openSmartphoneApp('home');
                      return;
                    }
                    setIsQuickPoseModalOpen(false);
                    setPairedInteractTarget(null);
                    if (isSocialChatModalOpen) {
                      setIsSocialChatModalOpen(false);
                      return;
                    }
                    setIsSmartphoneOsOpen((prev) => {
                      const next = !prev;
                      if (next) {
                        setIsKioskModalOpen(false);
                        setIsCitizenDialogueOpen(false);
                        setActiveSpecialModal('none');
                        setActiveTeleportKioskModal('none');
                        window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                        window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
                      }
                      return next;
                    });
                  }}
                  hotbarSlots={effectiveHotbarSlots}
                  hotbarCatalog={quickHotbarCatalog}
                  onActivateHotbarItem={(item) => {
                    if (
                      item.kind === 'fishing_rod' ||
                      item.kind === 'fishing_gear'
                    ) {
                      if (hud.equippedWeapon === 'Joran Fishing') {
                        setIsChargingCast(false);
                        setIsHoldingReel(false);
                        setFishingMinigame(null);
                        setFishingHintMessage(null);
                        setFishingPhase('idle');
                        dispatchBuddyAction('qcEquipWeapon:unarmed');
                      } else {
                        dispatchBuddyAction('qcEquipWeapon:fishing_rod');
                      }
                      return;
                    }
                    if (item.kind === 'scooter' && item.scooterKind) {
                      const canRideNow =
                        equippedScooterKind === item.scooterKind ||
                        (worldMode !== 'warzone' &&
                          !isInsidePrivateHouse &&
                          !isInsideGlasshouseCafe &&
                          !isInsideGrandCasino &&
                          activeSpecialModal === 'none' &&
                          !hud.isRidingCityTram &&
                          hud.controlMode !== 'tank');
                      if (canRideNow) {
                        if (equippedScooterKind === item.scooterKind) {
                          dispatchBuddyAction('unequipScooter');
                        } else {
                          dispatchBuddyAction(`equipScooter:${item.scooterKind}`);
                        }
                      } else {
                        setMyThingsTab('vehicles');
                        openSmartphoneApp('my_things');
                      }
                      return;
                    }
                    if (item.kind === 'gift') {
                      setMyThingsTab('properties');
                      openSmartphoneApp('my_things');
                    }
                  }}
                />
              );
            })()}

          {/* =================================================================
              3G. BOTTOM-RIGHT: UNIFIED TIME, WEATHER & AUDIO CONTROL PILL (Desktop only; Phone/Tablet mounts in Top-Right)
             ================================================================= */}
          {playMode !== 'editor' &&
            activeSpecialModal !== 'house_interior' &&
            !districtFlyoverUi?.active &&
            hanaTourPhase !== 'welcome' &&
            hanaTourPhase !== 'smartphone' &&
            (hanaTourPhase !== 'bottom_dock' ||
              HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'clock_weather') &&
            !isCompactHudLayout &&
            !peacefulUiState.bottomRightWeaponAndHpHudVisible && (
              <div
                className={`fixed bottom-3.5 right-4 z-30 pointer-events-auto select-none flex flex-col items-end gap-2 ${
                  hanaTourPhase === 'bottom_dock' &&
                  HANA_BOTTOM_DOCK_TOUR_STEPS[hanaTourStepIdx]?.targetId === 'clock_weather'
                    ? 'rounded-full ring-[3px] ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.65)]'
                    : ''
                }`}
              >
              <HudWeatherAndTimeControl
                contextId="city"
                popoverPlacement="top"
                popoverAlign="right"
                lightingPreset={lightingPreset}
                visualLightingOverride={visualLightingOverride}
                isSoloTutorial={isSoloTutorialSession}
                timeOfDayHours={timeOfDayHours}
                weatherCondition={weatherCondition}
                rainIntensityTier={rainIntensityTier}
                autoCycleEnabled={autoTimeCycle}
                cityLightsScale={cityLightsScale}
                onSelectVisualLighting={handleSelectVisualLighting}
                onSelectTimePhase={handleSelectTimePhase}
                onCycleTimePhase={handleCycleLighting}
                onChangeTimeOfDayHours={handleChangeTimeOfDayHours}
                onSelectWeatherCondition={handleSelectWeatherCondition}
                onSelectRainIntensityTier={handleSelectRainIntensityTier}
                onToggleAutoCycle={handleToggleAutoTimeCycle}
                onChangeCityLightsScale={handleChangeCityLightsScale}
                audioControls={{
                  isMusicMuted,
                  isSfxMuted: isMuted,
                  musicVolumePct,
                  sfxVolumePct: audioVolumePct,
                  onToggleMusicMute: handleToggleMusic,
                  onToggleSfxMute: handleToggleAudio,
                  onChangeMusicVolumePct: handleChangeMusicVolumePct,
                  onChangeSfxVolumePct: handleChangeVolumePct,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          4. MMORPG AI NPC MERCHANT & 3-CURRENCY ATM + PRIVATE HOUSE INTERIOR
         ===================================================================== */}
      <NpcMerchantAndHouseModal
        activeModalMode={activeSpecialModal}
        merchantLocation={merchantLocation}
        npcOpenSeq={npcOpenSeq}
        daytimePhase={
          lightingPreset === 'night'
            ? 'night'
            : lightingPreset === 'dusk' || lightingPreset === 'dawn'
              ? 'evening'
              : 'day'
        }
        isRaining={weatherCondition === 'hujan'}
        weatherLabel={weatherCondition === 'hujan' ? 'rainy' : 'clear'}
        kaiFirstTimeMeet={kaiSessionIsFirstMeet}
        merchantFirstTimeMeet={merchantSessionFirstMeet}
        isSampleHouseView={isSampleHouseView}
        marketState={marketState}
        cerbuckBalance={effectiveGold}
        cercoinBalance={cercoinBalance}
        respiteBalance={respiteBalance}
        nearTestnetBalance={nearTestnetBalance}
        solUsdPrice={liveSolUsdPrice}
        walletConnected={Boolean(hud.nearWalletConnected)}
        hasHouseOwnership={hasHouseOwnership || Boolean(hud.nearHasGamepassNft)}
        citizenDisplayName={playerDisplayName}
        hanaPitchOrigin={hanaPitchOrigin}
        houseArchitectureStyle={houseArchitectureStyle}
        ownedHouseStyle={ownedHouseStyle}
        onChainHouseStyleLocked={isOnChainHouseStyleLocked}
        onSelectHouseArchitectureStyle={(style) => {
          setAndPersistHouseArchitectureStyle(style);
        }}
        onViewModelHouse={handleViewModelHouse}
        onEnterOwnHouse={handleEnterOwnHouse}
        onOpenExternalCatalog={(tab) => {
          soundEngine.playUiClick();
          setActiveSpecialModal('none');
          openWestPlazaCatalog(tab === 'furniture' ? 'furniture' : 'apartments');
        }}
        onOpenWestPlazaCatalog={() => {
          soundEngine.playUiClick();
          setActiveSpecialModal('none');
          setWestPlazaInitialDept(null);
          setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
          setActiveDistrictPlazaCatalog('WEST-PLAZA');
        }}
        onOpenCentralPlazaCatalog={() => {
          soundEngine.playUiClick();
          setActiveSpecialModal('none');
          setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
          setActiveDistrictPlazaCatalog('CENTRAL-PLAZA');
        }}
        onOpenHarborCatalog={(dept) => {
          soundEngine.playUiClick();
          openHarborCatalog(dept ?? null);
        }}
        onOpenSmartphoneWalletExchange={() => {
          soundEngine.playUiClick();
          setActiveSpecialModal('none');
          setShowWalletSwapGuide(true);
          setPersonalWalletTab('exchange');
          openSmartphoneApp('wallet');
        }}
        onOpenTeleportKioskFromPitch={
          hanaPitchOrigin === 'kiosk'
            ? () => {
                soundEngine.playUiClick();
                setActiveSpecialModal('none');
                setHanaPitchOrigin(null);
                setActiveTeleportKioskModal(pendingPitchKioskStation);
              }
            : undefined
        }
        hanaWelcomeNearClaimed={hanaWelcomeNearClaimed}
        onClaimHanaWelcomeNear={handleClaimHanaWelcomeNear}
        onBuyHouseWithRespite={handleBuyHouseWithRespite}
        propertyListings={propertyListings}
        busyPropertyListingId={busyPropertyListingId}
        onCreatePropertyListing={handleCreatePropertyListing}
        onCancelPropertyListing={handleCancelPropertyListing}
        onBuyPropertyListing={handleBuyPropertyListing}
        onCompletePropertyTransfer={handleCompletePropertyTransfer}
        ownedItemIds={effectiveOwnedMerchantItemIds}
        activeHouseThemeId={activeHouseThemeId}
        interiorPlacement={interiorPlacement}
        playerBubbleBgColor={chatBubbleBgColor}
        playerBubbleTextColor={chatBubbleTextColor}
        onClose={() => {
          soundEngine.playUiClick();
          setActiveSpecialModal('none');
          setHanaPitchOrigin(null);
          if (tutorialStage === 'go_to_hana') {
            setTutorialStage('none');
          }
        }}
        onTeleportToDestination={(destination, originStationId) => {
          handleStartCityTransitTravel(destination, originStationId);
        }}
        onEarnSafezoneCerbuck={(amount: number) => {
          soundEngine.playUiClick();
          dispatchBuddyAction(`adjustPlayerCerbuck:${amount}`);
        }}
        onExchangeCerbuckToCercoin={(customCerbuckSpent?: number, customCercoinGranted?: number) => {
          soundEngine.playUiClick();
          const actorAccount = hud.nearWalletId || playerUid;
          if (
            typeof customCerbuckSpent === 'number' &&
            typeof customCercoinGranted === 'number' &&
            customCerbuckSpent > 0 &&
            customCercoinGranted > 0
          ) {
            // Custom-amount exchange runs through the SAME packet engine as
            // the cafe ATM: whole packets at the current quote, treasury and
            // shop-broke state enforced, local market state always updated.
            // The amounts the modal computed are a preview only.
            const quoteNow = evaluateCerbuckToCercoinExchangeQuote(marketState);
            const packets = Math.floor(customCerbuckSpent / Math.max(1, quoteNow.cerbuckCostFor10Cercoin));
            if (packets >= 1) {
              const res = executeCerbuckToCercoinExchangePackets(marketState, hud.gold, cercoinBalance, packets);
              if (res.ok) {
                const cerbuckSpent = Math.max(0, hud.gold - res.updatedCerbuck);
                const cercoinGranted = res.updatedCercoin - cercoinBalance;
                dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
                setCercoinBalance(res.updatedCercoin);
                setMarketState(res.updatedState);
                void syncNpcMerchantToSupabase({
                  merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                  cercoin_treasury: res.updatedState.treasuryCercoin,
                  is_bankrupt: res.updatedState.isShopBroke,
                  last_headline: res.updatedState.lastMarketHeadline,
                });
                if (actorAccount) {
                  void logMarketTransactionToSupabase({
                    merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                    actor_near_account: actorAccount,
                    action_type: 'exchange',
                    currency: 'CERCOIN',
                    amount: cercoinGranted,
                    unit_price: Number((cerbuckSpent / Math.max(1, cercoinGranted)).toFixed(2)),
                    reasoning_summary: `Exchanged ${cerbuckSpent} CerBucks for ${cercoinGranted} CerCoins at ${merchantLocation}`,
                  });
                  void syncPlayerBalancesToSupabase({
                    nearAccountId: actorAccount,
                    cerbuckBalance: res.updatedCerbuck,
                    cercoinBalance: res.updatedCercoin,
                    respiteBalance,
                  });
                }
              }
            }
            return;
          }
          const res = executeCerbuckToCercoinExchange(marketState, hud.gold, cercoinBalance);
          if (res.ok) {
            const cerbuckSpent = Math.max(0, hud.gold - res.updatedCerbuck);
            dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
            setCercoinBalance(res.updatedCercoin);
            setMarketState(res.updatedState);
            if (actorAccount) {
              void syncNpcMerchantToSupabase({
                merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                cercoin_treasury: res.updatedState.treasuryCercoin,
                is_bankrupt: res.updatedState.isShopBroke,
                last_headline: res.updatedState.lastMarketHeadline,
              });
              void logMarketTransactionToSupabase({
                merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                actor_near_account: actorAccount,
                action_type: 'exchange',
                currency: 'CERCOIN',
                amount: res.updatedCercoin - cercoinBalance,
                unit_price: cerbuckSpent,
                reasoning_summary: res.updatedState.lastMarketHeadline,
              });
            }
          }
        }}
        onInvestInMerchant={() => {
          soundEngine.playUiClick();
          const actorAccount = hud.nearWalletId || playerUid;
          const res = investInMerchantShop(marketState, hud.gold, cercoinBalance);
          if (res.ok) {
            const cerbuckSpent = Math.max(0, hud.gold - res.updatedCerbuck);
            dispatchBuddyAction(`adjustPlayerCerbuck:${-cerbuckSpent}`);
            setCercoinBalance(res.updatedCercoin);
            setMarketState(res.updatedState);
            if (actorAccount) {
              void syncNpcMerchantToSupabase({
                merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                cercoin_treasury: res.updatedState.treasuryCercoin,
                is_bankrupt: res.updatedState.isShopBroke,
                last_headline: res.updatedState.lastMarketHeadline,
              });
              void logMarketTransactionToSupabase({
                merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
                actor_near_account: actorAccount,
                action_type: 'invest_shop',
                currency: 'CERBUCK',
                amount: cerbuckSpent,
                unit_price: 1,
                reasoning_summary: res.updatedState.lastMarketHeadline,
              });
            }
          }
        }}
        onBuyMerchantItem={handleBuyCatalogMerchantItem}
        onSellMerchantItem={async (item: MerchantCatalogItem, refund: number) => {
          soundEngine.playUiClick();
          if (!ownedMerchantItemIds.includes(item.id)) return false;
          const actorAccount = hud.nearWalletId || playerUid;
          if (!actorAccount) return false;
          const ownedCount = ownedMerchantItemIds.filter((id) => id === item.id).length;
          const placedCount = placedFurnitureCounts[item.id] ?? 0;
          if (ownedCount - placedCount < 1) return false;
          let nextCercoin = cercoinBalance;
          let nextRespite = respiteBalance;
          let sellTxHash: string | undefined;
          if (item.currency === 'CERCOIN') {
            nextCercoin = cercoinBalance + refund;
            setCercoinBalance(nextCercoin);
          } else {
            // RESPITE buybacks settle on-chain first (the merchant pays the
            // seller and restocks the item in one transaction); local state
            // changes only after the transaction confirms.
            if (!item.tokenId) return false;
            const res = await executeSolanaMarketAction({
              signerAccountId: actorAccount,
              methodName: 'sell_merchant_item',
              args: {
                token_id: item.tokenId,
                amount: '1',
                price: String(refund),
              },
              tokenAmountUi: refund,
              tokenSymbol: 'RESPITE',
              amountUsd: respiteToUsd(refund),
            });
            if (!res.ok) return false;
            sellTxHash = res.txHash || undefined;
            nextRespite = respiteBalance + refund;
            setRespiteBalance(nextRespite);
          }
          const removeIdx = ownedMerchantItemIds.indexOf(item.id);
          const nextOwned = ownedMerchantItemIds.filter((_, i) => i !== removeIdx);
          setOwnedMerchantItemIds(nextOwned);
          if (ownedCount <= 1) {
            setInteriorPlacement((prev) => {
              const next = {
                ...prev,
                center_table: prev.center_table === item.id ? null : prev.center_table,
                left_wall: prev.left_wall === item.id ? null : prev.left_wall,
                right_wall: prev.right_wall === item.id ? null : prev.right_wall,
                corner_plant: prev.corner_plant === item.id ? null : prev.corner_plant,
                trophy_pedestal: prev.trophy_pedestal === item.id ? null : prev.trophy_pedestal,
              };
              housePersistRef.current.slot = next;
              return next;
            });
          }
          setMarketState((prev) => {
            const nextStock = {
              ...prev.stockByItemId,
              [item.id]: (prev.stockByItemId[item.id] ?? item.initialStock) + 1,
            };
            const nextDemand = {
              ...prev.demandByItemId,
              [item.id]: Math.max(-4, (prev.demandByItemId[item.id] ?? 0) - 1),
            };
            const nextTreasury = Math.max(
              0,
              prev.treasuryCercoin - (item.currency === 'CERCOIN' ? refund : refund * 8),
            );
            const headline = `You sold back ${item.name} (+${refund} ${item.currency}). Shop stock increased!`;

            void syncNpcMerchantToSupabase({
              merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
              cercoin_treasury: nextTreasury,
              stock_by_item: nextStock,
              recent_demand_by_item: nextDemand,
              last_headline: headline,
            });
            void logMarketTransactionToSupabase({
              merchant_id: merchantLocation === 'beach_house' ? 'beach_house' : 'lobby_cafe',
              actor_near_account: actorAccount,
              action_type: 'sell_item',
              item_id: item.id,
              nep245_token_id: item.tokenId,
              currency: item.currency,
              amount: 1,
              unit_price: refund,
              reasoning_summary: headline,
              near_tx_hash: sellTxHash,
            });

            return {
              ...prev,
              stockByItemId: nextStock,
              demandByItemId: nextDemand,
              treasuryCercoin: nextTreasury,
              lastMarketHeadline: headline,
            };
          });
          void syncPlayerBalancesToSupabase({
            nearAccountId: actorAccount,
            cerbuckBalance: hud.gold,
            cercoinBalance: nextCercoin,
            respiteBalance: nextRespite,
            ownedTokenIds: nextOwned,
          });
          return true;
        }}
        onSelectHouseTheme={(themeItem: MerchantCatalogItem) => {
          soundEngine.playUiClick();
          if (!ownedMerchantItemIds.includes(themeItem.id)) return;
          const actorAccount = hud.nearWalletId || playerUid;
          if (!actorAccount) return;
          setActiveHouseThemeId(themeItem.id);
          housePersistRef.current.theme = themeItem.id;
          if (!housePersistRef.current.slot) housePersistRef.current.slot = interiorPlacement;
          dispatchBuddyAction(
            `applyHouseTheme:${themeItem.skinThemeId ?? 'military_standard'}:${themeItem.gardenPresetId ?? 'sakura_grove'}`,
          );
          void syncHouseInteriorToSupabase({
            ownerNearAccount: actorAccount,
            activeThemeId: themeItem.id,
            daylightHour: 14.5,
            placedFurniture: [
              housePersistRef.current.slot,
              ...housePersistRef.current.placed3d,
            ],
          });
        }}
        onAssignInteriorSlot={(slotId: HouseInteriorSlotId, itemId: string | null) => {
          soundEngine.playUiClick();
          const actorAccount = hud.nearWalletId || playerUid;
          setInteriorPlacement((prev) => {
            const next = {
              ...prev,
              [slotId]: itemId,
            };
            housePersistRef.current.slot = next;
            if (actorAccount) {
              void syncHouseInteriorToSupabase({
                ownerNearAccount: actorAccount,
                activeThemeId: housePersistRef.current.theme || activeHouseThemeId,
                daylightHour: 14.5,
                placedFurniture: [next, ...housePersistRef.current.placed3d],
              });
            }
            return next;
          });
        }}
        onRotateInteriorSlot={(slotId: HouseInteriorSlotId) => {
          soundEngine.playUiClick();
          setInteriorPlacement((prev) => {
            const next = {
              ...prev,
              rotationStepBySlot: {
                ...prev.rotationStepBySlot,
                [slotId]: ((prev.rotationStepBySlot[slotId] ?? 0) + 1) % 4,
              },
            };
            housePersistRef.current.slot = next;
            return next;
          });
        }}
        onConnectWallet={() => {
          soundEngine.playUiClick();
          if (!hud.nearWalletConnected) {
            setActiveSpecialModal('none');
            setOnboardingStep('auth_choice');
          } else {
            setIsNearWalletSelectorOpen(true);
          }
        }}
        onSwapNearAndRespite={handleSwapNearAndRespite}
        caughtFishBucket={caughtFishBucket}
        fishMarketListings={fishMarketListings}
        fishSalesStats={fishSalesStats}
        playerNearAccount={hud.nearWalletId || playerUid || ''}
        onSellCaughtFish={handleSellRawFishForCerbuck}
        onSellCaughtFishNegotiated={handleSellRawFishNegotiated}
        getKaiTradeContext={getKaiTradeContext}
        onRequestKaiNftTradeSession={handleRequestKaiNftTradeSession}
        onSellNftFishToKai={handleSellNftFishToKai}
        onReleaseCaughtFish={(fish: CaughtFishItem) => {
          setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
          if (lastCaughtFishToast?.id === fish.id) setLastCaughtFishToast(null);
        }}
        onReleaseAllCommonFish={() => {
          setCaughtFishBucket((prev) =>
            prev.filter((f) => f.isMintedNft || f.rarity !== 'Common'),
          );
          if (lastCaughtFishToast?.rarity === 'Common') {
            setLastCaughtFishToast(null);
          }
        }}
        onMintFishAsNft={handleMintCaughtFishNft}
        onListFishNftOnMarket={handleListFishNftOnMarket}
        onBuyFishNftFromMarket={handleBuyFishNftFromMarket}
        accountKey={dailyMissionsAccountKey}
        npcClosenessStore={npcClosenessStore}
        ownedApparelIds={effectiveOwnedApparelIds}
        ownedCafeFoodIds={effectiveOwnedCafeFoodIds}
        onNpcConversationTurn={handleNpcConversationTurn}
        onGiveNpcOwnedGift={handleGiveNpcOwnedGift}
        npcTogethernessState={npcTogethernessState}
        playerScooterKind={equippedScooterKind}
        onToggleNpcWalkTogether={handleNpcWalkTogetherToggle}
        onTriggerNpcPairPose={handleNpcPairPoseTrigger}
        onToggleNpcRideTogether={handleNpcRideTogetherToggle}
        onStartNpcSit={(npcId: NpcId, preferNearPlayer: boolean) => {
          dispatchNpcTogethernessCommand({ type: 'start_sit', npcId, preferNearPlayer });
        }}
        onEndNpcSit={() => {
          dispatchNpcTogethernessCommand({ type: 'end_sit' });
        }}
        onWalkAwayNpc={(npcId: NpcId) => {
          dispatchNpcTogethernessCommand({ type: 'walk_away', npcId });
        }}
        onLeadToPlaceNpc={(npcId, destination) => {
          dispatchNpcTogethernessCommand({ type: 'lead_to_place', npcId, destination });
        }}
      />

      {/* =====================================================================
          7. SELF-SERVICE TACTICAL KIOSK MODAL (PRIORITY HOLOGRAM, BASE UPGRADE & CRATE AIRDROP)
         ===================================================================== */}
      <TacticalKioskModal
        isOpen={isKioskModalOpen}
        onClose={() => {
          setIsKioskModalOpen(false);
          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
        }}
        hud={{
          ...hud,
          worldMode,
          cityArenaMode: worldMode === 'safezone' ? 'safezone' : hud.cityArenaMode,
        }}
        onSelectRecipe={(recipeId) => {
          dispatchBuddyAction(`kioskSelectRecipe:${recipeId}`);
        }}
        onRemoveQueueIndex={(index) => {
          dispatchBuddyAction(`kioskRemoveQueueIndex:${index}`);
        }}
        onClearQueue={() => {
          dispatchBuddyAction('kioskClearQueue');
        }}
        onUpgradeBase={(upgradeId) => {
          dispatchBuddyAction(`kioskUpgradeBase:${upgradeId}`);
        }}
        onBuyCrateAirdrop={(crateKind) => {
          dispatchBuddyAction(`kioskBuyCrate:${crateKind}`);
        }}
        onNearConnectAndMint={() => {
          soundEngine.playUiClick();
          setIsNearWalletSelectorOpen(true);
        }}
        onNearClaimBasePlot={() => claimBasePlotNow()}
        ownedHouseStyles={ownedHouseStyles}
        onNearClaimBasePlotWithStyle={(style) => claimBasePlotNow(style)}
        onNearReleaseBasePlot={() => {
          dispatchBuddyAction('nearReleaseBasePlot');
          const team = hud.nearClaimedTeam || hud.playerTeam || 'blue';
          const plotIdx = hud.nearClaimedPlotIndex ?? 1;
          void syncBasePlotToSupabase({
            team,
            plotIndex: plotIdx,
            isClaimed: false,
            claimedByNearAccount: null,
            claimedByTokenId: null,
            activeHarvesters: [],
          });
        }}
        onSetSafezoneAccessMode={(mode) => {
          dispatchBuddyAction(`setSafezoneAccessMode:${mode}`);
        }}
        onAddSafezoneFriend={(friendId) => {
          dispatchBuddyAction(`addSafezoneFriend:${friendId}`);
        }}
        onRemoveSafezoneFriend={(friendId) => {
          dispatchBuddyAction(`removeSafezoneFriend:${friendId}`);
        }}
        onEnterPrivateHouseInterior={() => {
          soundEngine.playUiClick();
          setIsKioskModalOpen(false);
          setIsDailyMissionsModalOpen(false);
          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
          const isSample =
            hud.nearKioskPlotTeam === 'blue' &&
            (hud.nearKioskPlotIndex === 0 || hud.nearKioskPlotIndex === null);
          setHouseArchitectureStyle(
            isSample
              ? 'glass_modern'
              : ownedHouseStyleRef.current ?? houseArchitectureStyleRef.current,
          );
          lastEnteredHousePlotRef.current = {
            team: hud.nearKioskPlotTeam ?? null,
            plotIndex: hud.nearKioskPlotIndex ?? null,
            viaStudio: false,
          };
          setIsSampleHouseView(isSample);
          setIsInsidePrivateHouse(true);
          setActiveSpecialModal('none');
        }}
        onOpenHouseCatalog={() => {
          soundEngine.playUiClick();
          setIsKioskModalOpen(false);
          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
          openWestPlazaCatalog('apartments');
        }}
        onOpenPersonalWallet={() => {
          soundEngine.playUiClick();
          setIsKioskModalOpen(false);
          window.dispatchEvent(new CustomEvent('close-kiosk-ui'));
          setIsPersonalWalletModalOpen(true);
        }}
      />

      {/* =====================================================================
          9. MMORPG SOCIAL CHAT MODAL (Standalone fallback when not in Smartphone)
         ===================================================================== */}
      <SocialChatModal
        {...socialChatCommonProps}
        isOpen={
          isSocialChatModalOpen && !isPhoneAppActive('messages') && !isPhoneAppActive('contacts')
        }
        onClose={() => setIsSocialChatModalOpen(false)}
      />

      {/* =====================================================================
          9B. UNIFIED CITY TRANSIT KIOSK MODAL (Black Self-Service Monolith Series)
         ===================================================================== */}
      <CityTransitKioskModal
        isOpen={activeTeleportKioskModal !== 'none'}
        originStationId={
          activeTeleportKioskModal !== 'none'
            ? activeTeleportKioskModal
            : 'central_plaza'
        }
        worldMode={hud.worldMode ?? 'lobby'}
        hasOwnedHouse={Boolean(hasHouseOwnership || hud.nearHasGamepassNft)}
        publicApartments={publicApartmentsList}
        onVisitPublicApartment={(apt: PublicApartmentEntry) => {
          soundEngine.playUiConfirm();
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
          setIsKioskModalOpen(false);
          setIsSocialChatModalOpen(false);
          setIsDailyMissionsModalOpen(false);
          if (apt.isOwnApartment) {
            handleEnterOwnHouse(apt.architectureStyle);
          } else {
            handleViewModelHouse(apt.architectureStyle);
          }
        }}
        onClose={() => {
          soundEngine.playUiClick();
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
        }}
        onConfirmEnterDestination={(
          destination: CityTransitDestinationSpec,
          team?: 'blue' | 'red',
        ) => {
          const originStationId: CityTransitStationId =
            activeTeleportKioskModal !== 'none'
              ? activeTeleportKioskModal
              : 'central_plaza';
          handleStartCityTransitTravel(destination, originStationId, team);
        }}
        onEnterMyHouseStudio={() => {
          soundEngine.playUiClick();
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
          setIsKioskModalOpen(false);
          setIsSocialChatModalOpen(false);
          setIsDailyMissionsModalOpen(false);
          lastEnteredHousePlotRef.current = {
            team: hud.nearClaimedTeam ?? null,
            plotIndex: hud.nearClaimedPlotIndex ?? null,
            viaStudio: true,
          };
          setHouseEntryScanState('scanning');
          window.setTimeout(() => {
            soundEngine.playPickup();
            setHouseEntryScanState('verified');
            window.setTimeout(() => {
              setHouseEntryScanState('idle');
              setIsInsideGrandCasino(false);
              setIsCasinoInteriorLoading(false);
              setIsGrandCasinoModalOpen(false);
              setIsInsideGlasshouseCafe(false);
              setIsCafeInteriorLoading(false);
              setIsInsidePrivateHouse(true);
              setIsSampleHouseView(false);
              setActiveSpecialModal('none');
            }, 600);
          }, 700);
        }}
        onOpenHouseCatalog={() => {
          soundEngine.playUiClick();
          setPendingPitchKioskStation(
            activeTeleportKioskModal !== 'none' ? activeTeleportKioskModal : 'central_plaza',
          );
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
          setIsKioskModalOpen(false);
          setIsSocialChatModalOpen(false);
          openWestPlazaCatalog('apartments');
        }}
        onOpenShopAndExchange={() => {
          soundEngine.playUiClick();
          setActiveTeleportKioskModal('none');
          window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
          setIsKioskModalOpen(false);
          setIsSocialChatModalOpen(false);
          setIsDexModalOpen(true);
        }}
        onEnterGlasshouseCafe={() => {
          soundEngine.playUiConfirm();
          window.dispatchEvent(new CustomEvent('enter-glasshouse-cafe'));
        }}
        activeCitizenJob={activeCitizenJob}
        npcClosenessStore={npcClosenessStore}
        onStartCitizenJob={handleStartCitizenJob}
        onStartEcoCleanupJob={handleStartEcoCleanupJob}
        onStartExpressDeliveryJob={handleStartExpressDeliveryJob}
        onCancelCitizenJob={handleCancelCitizenJob}
        missionTargetStationId={missionGuide?.stage === 'to_kiosk' ? missionGuide.stationId : null}
        missionAcceptedStationIds={
          missionGuide?.stage === 'to_kiosk' ? missionGuide.acceptStationIds : undefined
        }
        missionTitle={missionGuide?.stage === 'to_kiosk' ? missionGuide.title : null}
      />

      {/* =====================================================================
          9B-1. CITIZEN JOB MECHANICAL MINI-GAME MODAL (3-Attempt Rule + Skill Bonus)
         ===================================================================== */}
      <CitizenJobMinigameModal
        session={activeJobMinigame}
        onPass={handleJobMinigamePass}
        onFail={handleJobMinigameFail}
        onCancel={() => {
          soundEngine.playUiClick();
          setActiveJobMinigame(null);
        }}
      />

      {/* =====================================================================
          9B-2. LEFT-SLIDE PERSONAL WALLET MODAL (Standalone fallback when not in Smartphone)
         ===================================================================== */}
      {!isGuestTourMode && isPersonalWalletModalOpen && !isPhoneAppActive('wallet') && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label="Personal Wallet"
          data-personal-wallet-modal="true"
          className="fixed left-4 top-16 bottom-20 z-40 w-full max-w-lg flex flex-col select-none pointer-events-auto"
        >
          {renderPersonalWalletApp(false)}
        </aside>
      )}

      {/* =====================================================================
          9B-3. LEFT-SLIDE MY THINGS MODAL (Standalone fallback when not in Smartphone)
         ===================================================================== */}
      {!isGuestTourMode && (isPersonalBagModalOpen || isGearModalOpen) && !isPhoneAppActive('my_things') && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label="Backpack"
          data-my-things-modal="true"
          className="fixed left-4 top-16 bottom-20 z-40 w-full max-w-md flex flex-col select-none pointer-events-auto"
        >
          {renderMyThingsApp(false)}
        </aside>
      )}

      {/* 9C. Target / Nearby Merchant, NPC & Player Bar is unified inside CafeWorkShiftBottomDock */}

      {/* =====================================================================
          10. MMORPG CHARACTER PROFILE MODAL (Standalone fallback when not in Smartphone)
         ===================================================================== */}
      <CharacterProfileModal
        {...characterProfileCommonProps}
        isOpen={isProfileModalOpen && !isPhoneAppActive('profile')}
        onClose={() => {
          soundEngine.playUiCancel();
          setIsProfileModalOpen(false);
          setProfileTargetUser(null);
          window.dispatchEvent(new CustomEvent('clear-character-selection'));
        }}
        onStartWhisper={(user) => {
          if (user.isNpc) return;
          setIsProfileModalOpen(false);
          openSmartphoneApp('messages', { privateUser: user });
        }}
      />

      {/* =====================================================================
          11. DESKTOP, MOBILE & TABLET ADAPTIVE CONTROLS:
              - Portrait Mode "Please Rotate Your Screen" English Overlay
              - Bottom-Left 360° Virtual Touch Movement Joystick for Mobile/Tablet
              - Bottom-Right Touch Action Buttons (Jump & Contextual Interact)
         ===================================================================== */}
      {/* Unified inZOI-style Smartphone OS Shell (Apps open in-place with Back / Home / Close nav bar) */}
      <SmartphoneOsModal
        isOpen={isSmartphoneOsOpen}
        onClose={closeSmartphone}
        isGuestMode={isGuestTourMode}
        onGuestSignIn={() => {
          closeSmartphone();
          setOnboardingStep('auth_choice');
        }}
        activeApp={activeSmartphoneApp}
        canGoBack={smartphoneNavStack.length > 1}
        onNavigateApp={(app) => openSmartphoneApp(app)}
        onGoBack={handleSmartphoneBack}
        onGoHome={handleSmartphoneHome}
        initialTokenCheckMint={initialTokenCheckMint}
        renderAppContent={(app) => {
          if (app === 'wallet') return renderPersonalWalletApp(true);
          if (app === 'my_things') return renderMyThingsApp(true);
          if (app === 'my_apartment') {
            const ownHasHouse = Boolean(hasHouseOwnership || hud.nearHasGamepassNft);
            const displaySpec = getHouseStyleDisplaySpec(
              ownedHouseStyle ?? houseArchitectureStyle,
            );
            return (
              <MyApartmentPhoneApp
                hasOwnedHouse={ownHasHouse}
                ownerDisplayName={playerDisplayName || 'Citizen'}
                architectureTitle={displaySpec.title}
                architectureImageSrc={displaySpec.imageSrc}
                deedBadgeLabel={
                  ownHasHouse
                    ? onChainDeedLedger?.token_id || hud.nearGamepassTokenId || 'OWNED DEED'
                    : 'NO DEED'
                }
                onEnterMyApartment={() => {
                  closeSmartphone();
                  handleEnterOwnHouse();
                }}
                ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
                placedLotIdByBuildingForm={Object.entries(lotRentalStore.rentalsByLotId).reduce<
                  Partial<Record<string, string>>
                >((acc, [lotId, rec]) => {
                  const acct = (hud.nearWalletId || playerUid || '').trim().toLowerCase();
                  if (
                    rec.placedBuildingFormId &&
                    acct &&
                    rec.renterAccountId.trim().toLowerCase() === acct
                  ) {
                    acc[rec.placedBuildingFormId] = lotId;
                  }
                  return acc;
                }, {})}
                hasActiveRentedLot={Object.values(lotRentalStore.rentalsByLotId).some((rec) => {
                  const acct = (hud.nearWalletId || playerUid || '').trim().toLowerCase();
                  return Boolean(acct) && rec.renterAccountId.trim().toLowerCase() === acct;
                })}
                onPlaceShopBuilding={(formId) => {
                  const acct = (hud.nearWalletId || playerUid || '').trim();
                  const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
                    ([, rec]) =>
                      rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
                      !rec.placedBuildingFormId,
                  )?.[0];
                  if (!targetLot || !acct) return;
                  const res = placeBuildingFromMyThingsOnLot({
                    store: lotRentalStore,
                    lotId: targetLot,
                    accountId: acct,
                    buildingFormId: formId as ShopBuildingFormId,
                    ownedCatalogItemIds: ownedMerchantItemIds,
                  });
                  if (res.ok) {
                    setLotRentalStore(res.store);
                  }
                }}
                onRemoveShopBuilding={(formId) => {
                  const acct = (hud.nearWalletId || playerUid || '').trim();
                  const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
                    ([, rec]) =>
                      rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
                      rec.placedBuildingFormId === formId,
                  )?.[0];
                  if (!targetLot || !acct) return;
                  const res = removeBuildingFromLotToInventory({
                    store: lotRentalStore,
                    lotId: targetLot,
                    accountId: acct,
                  });
                  if (res.ok) {
                    setLotRentalStore(res.store);
                  }
                }}
                onUploadShopBillboardLogo={(formId, logoUrl) => {
                  const acct = (hud.nearWalletId || playerUid || '').trim();
                  const targetLot = Object.entries(lotRentalStore.rentalsByLotId).find(
                    ([, rec]) =>
                      rec.renterAccountId.trim().toLowerCase() === acct.toLowerCase() &&
                      rec.placedBuildingFormId === formId,
                  )?.[0];
                  if (!targetLot || !acct) return;
                  const res = setPlacedBuildingBillboardLogo({
                    store: lotRentalStore,
                    lotId: targetLot,
                    actorAccountId: acct,
                    logoUrl,
                  });
                  if (res.ok) {
                    setLotRentalStore(res.store);
                  }
                }}
              />
            );
          }
          if (app === 'missions') {
            return (
              <DailyMissionsModal
                embeddedInPhone
                isOpen={hud.worldMode !== 'warzone'}
                onClose={closeSmartphone}
                missionsState={dailyMissionsState}
                activeMissionId={missionGuide?.missionId ?? null}
                claimedPlotSummary={{
                  hasClaimedPlot: Boolean(hud.nearClaimedTeam && hud.nearClaimedPlotIndex != null),
                  team: hud.nearClaimedTeam ?? null,
                  plotIndex: hud.nearClaimedPlotIndex ?? null,
                }}
                onClaimMission={handleClaimDailyMission}
                onClaimAllClearBonus={handleClaimDailyAllClearBonus}
                onClaimAllMissions={handleClaimAllDailyMissions}
                onShortcutTravel={handleDailyMissionShortcutTravel}
                dailyXpEarned={dailyEarnCapLedger.xpEarnedToday}
                dailyXpMax={MAX_DAILY_XP_EARN_CAP}
                dailyCerbucksEarned={dailyEarnCapLedger.cerbucksEarnedToday}
                dailyCerbucksMax={MAX_DAILY_CERBUCK_EARN_CAP}
              />
            );
          }
          if (app === 'profile') {
            return (
              <CharacterProfileModal
                {...characterProfileCommonProps}
                embeddedInPhone
                isOpen
                onClose={closeSmartphone}
                onStartWhisper={(user) => {
                  if (user.isNpc) return;
                  openSmartphoneApp('messages', { privateUser: user });
                }}
              />
            );
          }
          if (app === 'city_feed') {
            return (
              <CityFeedModal
                embeddedInPhone
                isOpen
                onClose={closeSmartphone}
                playerName={playerDisplayName || 'Buddy'}
                playerUid={hud.nearWalletId || playerUid}
                characterGender={characterGender}
                playerTeam={hud.playerTeam ?? 'blue'}
                currentDistrict={currentLocationLabel}
                nearbyUsers={hud.nearbyRadiusUsers ?? []}
                socialGraph={playerSocialGraph}
                onToggleFollowPlayer={handleToggleFollowPlayer}
                onOpenPlayerProfile={(user) => {
                  openSmartphoneApp('profile', { profileTarget: user });
                }}
                onStartWhisper={(user) => {
                  if (user.isNpc) return;
                  openSmartphoneApp('messages', { privateUser: user });
                }}
              />
            );
          }
          const socialLockedTab =
            app === 'contacts'
              ? 'online'
              : app === 'public'
                ? 'public'
                : app === 'letters'
                  ? 'letters'
                  : app === 'settings'
                    ? 'settings'
                    : 'private';
          return (
            <SocialChatModal
              {...socialChatCommonProps}
              embeddedInPhone
              lockedTab={socialLockedTab}
              initialTab={socialLockedTab}
              isOpen
              onClose={closeSmartphone}
              onSwitchPhoneApp={(targetApp) => openSmartphoneApp(targetApp)}
            />
          );
        }}
        timeOfDayHours={timeOfDayHours}
        lightingPreset={lightingPreset}
        weatherCondition={weatherCondition}
        bannerAlert={buildPhoneHomeBannerAlert({
          latestUnreadLetter,
          unreadLettersCount: unreadLetterCount,
          activeMissionTitle: missionGuide
            ? missionGuide.stage === 'to_kiosk'
              ? missionGuide.stationLabel
                ? `Transit Kiosk → ${missionGuide.stationLabel}`
                : 'Go to Nearest Transit Kiosk'
              : missionGuide.title
            : null,
          actionableMissionsCount: dailyMissionsSummary.actionableCount,
          completedMissionsCount: dailyMissionsSummary.completedCount,
          totalMissionsCount: dailyMissionsSummary.totalCount,
          latestFollowedPost: pickLatestFollowedCityFeedPost({
            posts: cityFeedPosts,
            socialGraph: playerSocialGraph,
            selfAccountId: hud.nearWalletId || playerUid,
            selfDisplayName: playerDisplayName,
            lastSeenAtMs: lastSeenCityFeedAtMs,
          }),
        })}
        pendingWalletTxCount={activePendingWalletTxCount}
        completedMissionsCount={dailyMissionsSummary.completedCount}
        totalMissionsCount={dailyMissionsSummary.totalCount}
        actionableMissionsCount={dailyMissionsSummary.actionableCount}
        activeMissionTitle={
          missionGuide
            ? missionGuide.stage === 'to_kiosk'
              ? missionGuide.stationLabel
                ? `Transit Kiosk → ${missionGuide.stationLabel}`
                : 'Go to Nearest Transit Kiosk'
              : missionGuide.title
            : null
        }
        unreadMessagesCount={unreadPrivateCount}
        unreadLettersCount={unreadLetterCount}
        pendingFriendRequestsCount={pendingIncomingFriendRequests.length}
        onlinePeersCount={
          filterRealHumanOnlinePlayers(
            hud.nearbyRadiusUsers ?? [],
            playerDisplayName,
            hud.nearWalletId || playerUid,
          ).length
        }
        newAssetCount={newAssetCount}
        isFishingRodEquipped={hud.equippedWeapon === 'Joran Fishing'}
        isRidingScooter={Boolean(equippedScooterKind)}
        onOpenCityMap={() => {
          closeSmartphone();
          selectCityViewTarget('kota', true);
        }}
        onOpenWardrobe={() => {
          closeSmartphone();
          setIsWardrobeStudioOpen(true);
        }}
        onOpenDex={() => {
          closeSmartphone();
          setDexInitialToken(null);
          setIsDexModalOpen(true);
          completeDailyMission('check_market_pulse');
        }}
        onOpenDexForToken={(mintAddress, poolAddress) => {
          closeSmartphone();
          setDexInitialToken({ mint: mintAddress, pool: poolAddress ?? null });
          setIsDexModalOpen(true);
          completeDailyMission('check_market_pulse');
        }}
        highlightedTourAppId={
          hanaTourPhase === 'smartphone'
            ? (HANA_SMARTPHONE_TOUR_STEPS[hanaTourStepIdx]?.targetId ?? null)
            : null
        }
      />

      {/* Hana Onboarding Tour Overlay: Welcome & Game Overview -> Smartphone Tour -> Bottom Dock Spotlight -> Waypoint to Hana */}
      <HanaOnboardingTourOverlay
        phase={hanaTourPhase}
        stepIndex={hanaTourStepIdx}
        playerName={playerDisplayName}
        onNext={() => {
          if (hanaTourPhase === 'welcome') {
            if (hanaTourStepIdx + 1 < HANA_WELCOME_TOUR_STEPS.length) {
              setHanaTourStepIdx((prev) => prev + 1);
            } else {
              setHanaTourPhase('smartphone');
              setHanaTourStepIdx(0);
              openSmartphoneApp('home');
            }
          } else if (hanaTourPhase === 'smartphone') {
            if (hanaTourStepIdx + 1 < HANA_SMARTPHONE_TOUR_STEPS.length) {
              setHanaTourStepIdx((prev) => prev + 1);
            } else {
              closeSmartphone();
              setHanaTourPhase('bottom_dock');
              setHanaTourStepIdx(0);
            }
          } else if (hanaTourPhase === 'bottom_dock') {
            if (hanaTourStepIdx + 1 < HANA_BOTTOM_DOCK_TOUR_STEPS.length) {
              setHanaTourStepIdx((prev) => prev + 1);
            } else {
              const acct = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
              if (acct) markHanaOnboardingTourCompleted(acct);
              setHanaTourPhase('none');
              setHanaTourStepIdx(0);
              setTutorialStage('go_to_hana');
            }
          }
        }}
        onSkip={() => {
          const acct = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
          if (acct) markHanaOnboardingTourCompleted(acct);
          closeSmartphone();
          setHanaTourPhase('none');
          setHanaTourStepIdx(0);
          setTutorialStage('go_to_hana');
        }}
      />

      {/* Style · Pose / Dance / Action / Emotes Left-Docked Glass Modal (mutually exclusive with Smartphone OS) */}
      <QuickPoseStyleModal
        isOpen={
          isQuickPoseModalOpen &&
          !isSmartphoneOsOpen &&
          !isSocialChatModalOpen &&
          !isCitizenDialogueOpen &&
          !isWardrobeStudioOpen &&
          !cityViewActive &&
          activeSpecialModal === 'none'
        }
        elevatedForCamera={isSelfieCameraOpen}
        onClose={() => setIsQuickPoseModalOpen(false)}
        quickPoseItems={ownedQuickPoseItems}
        activeQuickPoseId={activeQuickPoseId}
        onTriggerQuickPose={(item) => {
          const glbUrl = item.dancePose?.animGlbUrl ?? null;
          if (!glbUrl) return;
          dispatchBuddyAction(
            `playQuickPose:${JSON.stringify({ id: item.id, name: item.name, glbUrl })}`,
          );
        }}
        onStopQuickPose={() => {
          dispatchBuddyAction('stopQuickPose');
        }}
        onTriggerEmote={(emoteId) => {
          dispatchBuddyAction(`playEmote:${emoteId}`);
        }}
        onStopEmote={() => {
          dispatchBuddyAction('clearEmote');
        }}
      />

      <CitySelfieCameraOverlay
        isOpen={
          isSelfieCameraOpen &&
          isPreloadComplete &&
          gameState === 'playing' &&
          worldMode !== 'warzone' &&
          !cityViewActive &&
          !isWardrobeStudioOpen &&
          activeSpecialModal === 'none'
        }
        locationLabel={
          isInsidePrivateHouse
            ? isSampleHouseView
              ? 'Model House'
              : 'Private House'
            : isInsideGlasshouseCafe
              ? 'Glasshouse Cafe'
              : isInsideGrandCasino
                ? 'Grand Casino'
                : isInsideHiddenForest
                  ? 'Hidden Forest Hollow'
                  : resolveCityDistrictLabelAtPosition(
                      hud.playerWorldX ?? -85,
                      hud.playerWorldZ ?? 0,
                    )
        }
        playerDisplayName={playerDisplayName || 'Buddy'}
        characterGender={characterGender}
        nearAccountId={hud.nearWalletId ?? null}
        activeQuickPoseId={activeQuickPoseId}
        isPoseModalOpen={isQuickPoseModalOpen}
        onTogglePoseModal={() => setIsQuickPoseModalOpen((prev) => !prev)}
        onClosePoseModal={() => setIsQuickPoseModalOpen(false)}
        photoJobStatus={activePhotoJobStatus}
        onPhotoJobCaptured={handlePhotoJobCaptured}
        onClose={() => {
          setIsQuickPoseModalOpen(false);
          setIsSelfieCameraOpen(false);
        }}
      />

      <MobileResponsiveControls
        isGameplayActive={
          isPreloadComplete &&
          gameState === 'playing' &&
          !isFullMapOverview &&
          !cityViewActive &&
          !isSelfieCameraOpen &&
          onboardingStep === 'completed' &&
          playMode !== 'editor'
        }
        isModalBlocking={
          isKioskModalOpen ||
          isProfileModalOpen ||
          isPersonalWalletModalOpen ||
          isPersonalBagModalOpen ||
          isNearWalletSelectorOpen ||
          isScooterShowroomModalOpen ||
          isFashionBoutiqueModalOpen ||
          isWardrobeStudioOpen ||
          isRealEstateCatalogModalOpen ||
          isDexModalOpen ||
          isGrandCasinoModalOpen ||
          isCitizenDialogueOpen ||
          isSocialChatModalOpen ||
          isDailyMissionsModalOpen ||
          isGearModalOpen ||
          isHouseFriendInviteOpen ||
          isHouseAccessOpen ||
          isPinTargetPopupOpen ||
          isSmartphoneOsOpen ||
          isQuickPoseModalOpen ||
          isSelfieCameraOpen ||
          Boolean(pairedInteractTarget) ||
          Boolean(activeDistrictPlazaCatalog) ||
          activeSpecialModal !== 'none' ||
          activeTeleportKioskModal !== 'none' ||
          activeJobMinigame !== null
        }
        onTriggerBuddyAction={dispatchBuddyAction}
        forceShowJoystick={false}
        isWarzoneActive={worldMode === 'warzone' || hud.worldMode === 'warzone'}
        canFish={canCastWithEquippedRod}
        fishingPhase={fishingPhase}
        fishingCastPower={fishingCastPower}
        fishingBucketFull={caughtFishBucket.length >= 20}
        isHoldingReel={isHoldingReel}
        onFishingStartCharge={() => {
          requireManualRecastReleaseRef.current = false;
          if (
            canStartManualFishingCast({
              fishingPhase,
              canCastWithEquippedRod,
              bucketCount: caughtFishBucket.length,
              hasCatchModalOpen: Boolean(lastCaughtFishToast),
              requireManualRecastRelease: false,
              nowMs: performance.now(),
              recastLockedUntilMs: recastLockedUntilMsRef.current,
            })
          ) {
            ensureFishingRodEquipped();
            setIsChargingCast(true);
            setFishingPhase('charging');
          }
        }}
        onFishingReleaseCharge={() => {
          if (fishingPhase === 'charging') {
            launchShorelineCast(fishingCastPower);
          }
        }}
        onFishingSetHoldingReel={(holding) => setIsHoldingReel(holding)}
        onFishingTriggerAction={handleTriggerFishingAction}
        onFishingCancel={() => {
          soundEngine.playSoftTap();
          clearFishingCastTimers();
          setIsChargingCast(false);
          setIsHoldingReel(false);
          setFishingMinigame(null);
          setFishingHintMessage(null);
          setFishingPhase('idle');
        }}
        primaryContextualAction={
          hud.floatingPrompts.length > 0
            ? {
                label: hud.floatingPrompts[0].actionLabel,
                actionEvent: hud.floatingPrompts[0].actionEvent,
              }
            : null
        }
      />

      {/* =====================================================================
          12. SOLANA WALLET MODAL (Privy Google Embedded + Phantom / Solflare)
         ===================================================================== */}
      <SolanaWalletModal
        isOpen={isNearWalletSelectorOpen}
        onClose={() => setIsNearWalletSelectorOpen(false)}
        currentWalletAddress={hud.nearWalletId || playerUid || null}
        currentWalletSource={activeWalletSource}
        cluster={walletClusterChoice}
        onConnectWallet={(walletAddress, authMode, source) => {
          void handleConnectWalletAndEnterLobby(walletAddress, {
            onboardingMode: authMode === 'privy_google_solana' ? 'social_invisible' : 'wallet_selector',
            walletSource: source,
          });
        }}
        onDisconnectWallet={() => {
          setActiveWalletSource(null);
          setNearTestnetBalance(0);
          setUsdcBalance(0);
          setRespiteBalance(0);
          setHasHouseOwnership(false);
          setOwnedHouseStyle(null);
          setIsOnChainHouseStyleLocked(false);
          setPlayerUid('');
          setHud((prev) => ({
            ...prev,
            nearWalletConnected: false,
            nearWalletId: '',
            nearHasGamepassNft: false,
            nearGamepassTokenId: null,
          }));
          dispatchBuddyAction('nearDisconnectSession');
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.removeItem('bb_last_connected_wallet_id_v2');
            } catch {
              // ignore
            }
          }
        }}
        onContinueWithGoogle={() => {
          setIsNearWalletSelectorOpen(false);
          void handleStartGoogleLoginAndOpenWalletNaming();
        }}
        googleLoading={isVerifyingSolanaWallet || privyOAuthLoading}
      />

      {/* =====================================================================
          13. PRIVATE HOUSE ENTRY MODAL
         ===================================================================== */}
      {houseEntryScanState !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Private House Entry"
          data-house-entry-scan-modal="true"
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 pointer-events-auto select-none"
        >
          <div className="relative w-full max-w-sm bg-[#0f172a] border-[3.5px] border-black shadow-[8px_8px_0px_#000] p-5 text-white space-y-3">
            <div className="flex items-center justify-between border-b border-white/20 pb-2.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                PRIVATE HOUSE
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-black uppercase border border-black ${
                  houseEntryScanState === 'verified'
                    ? 'bg-[#b8ff3c] text-black'
                    : 'bg-[#facc15] text-black'
                }`}
              >
                {houseEntryScanState === 'verified' ? 'UNLOCKED' : 'CHECKING...'}
              </span>
            </div>

            {houseEntryScanState === 'scanning' ? (
              <div className="p-3 bg-[#1e293b] border border-[#00f0ff]/50 text-center space-y-2">
                <div className="text-xs font-black uppercase text-[#00f0ff] tracking-wider">
                  Checking house access...
                </div>
                <div className="w-full h-1.5 bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-[#00f0ff]"
                    style={{ width: '85%' }}
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#14532d]/50 border border-[#b8ff3c] text-center space-y-1">
                <div className="text-xs font-black uppercase text-[#b8ff3c] tracking-wider">
                  Welcome Home
                </div>
                <div className="text-[10.5px] font-bold text-slate-200">
                  Opening Interior...
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 14. 3D FISH PREVIEW MODAL (WALLET + BAG) */}
      <Fish3dPreviewModal fish={preview3dFish} onClose={() => setPreview3dFish(null)} />

      {/* 15. BOTANICAL GLASSHOUSE CAFE ("RUMAH KACA CAFE") DOCK, ORDER, ROTA & ATM MODALS + XP BANNER */}
      <CafeOrderSlideBanner
        isVisible={
          isInsideGlasshouseCafe && cafeShiftState.isWorking && isCafeOrderSlideBannerVisible
        }
        activeOrder={cafeShiftState.activeOrder}
        onOpenOrderDetails={handleOpenCafeOrderNotificationModal}
      />
      <CafeOrderNotificationBellButton
        isVisible={isInsideGlasshouseCafe && cafeShiftState.isWorking}
        hasUnread={hasUnreadCafeOrderNotif}
        shiftState={cafeShiftState}
        shiftRemainingSeconds={cafeShiftRemainingSec}
        onOpenOrderDetails={handleOpenCafeOrderNotificationModal}
      />
      <GlasshouseCafeOrderNotificationModal
        isOpen={isInsideGlasshouseCafe && activeCafeModal === 'order_notification'}
        activeOrder={cafeShiftState.activeOrder}
        onClose={() => setActiveCafeModal('none')}
      />
      {cafeConsumerSummary.isConsuming &&
        cafeConsumerSummary.activeItem &&
        activeCafeModal === 'none' &&
        !cafePrepStatus && (
          <div
            className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2.5 rounded-full border-[2.5px] border-black bg-[#14161d]/95 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-white shadow-[4px_4px_0_#000]"
            data-testid="cafe-consuming-status"
          >
            <div className="w-7 h-7 rounded-full bg-[#f7efe0] border border-black flex items-center justify-center shrink-0">
              <CafeMenuItemArtwork itemId={cafeConsumerSummary.activeItem.id} className="w-5 h-5" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] font-black text-[#b8ff3c]">
                Menikmati {cafeConsumerSummary.activeItem.name}
                {cafeConsumerState.totalBatchSize > 1
                  ? ` (${cafeConsumerState.consumedCount + 1}/${cafeConsumerState.totalBatchSize})`
                  : ''}
              </span>
              <div className="mt-0.5 flex items-center gap-2">
                <div className="w-24 h-1.5 bg-slate-700 rounded-full overflow-hidden border border-black/60">
                  <div
                    className="h-full bg-[#fec83e] transition-all duration-200"
                    style={{
                      width: `${Math.max(
                        4,
                        Math.min(
                          100,
                          100 -
                            (cafeConsumerSummary.remainingActiveMs /
                              CAFE_ITEM_CONSUME_DURATION_MS) *
                              100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-tabular text-amber-200">
                  {Math.max(1, Math.ceil(cafeConsumerSummary.remainingActiveMs / 1000))}s
                </span>
              </div>
            </div>
          </div>
        )}
      {isInsideGlasshouseCafe && cafeShiftState.isWorking && cafePrepStatus && (
        <div
          className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-amber-300/70 bg-slate-950/95 px-4 py-2 text-xs font-extrabold tracking-wide text-amber-100 shadow-[0_12px_30px_rgba(0,0,0,0.45)]"
          data-testid="cafe-work-prep-status"
        >
          <span className="inline-block h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
          <span>
            {cafePrepStatus.stage === 'serving'
              ? `Serving ${cafePrepStatus.itemName} at the counter...`
              : cafePrepStatus.stage === 'moving'
                ? `Bringing ${cafePrepStatus.itemName} to the counter...`
                : cafePrepStatus.category === 'pastry'
                  ? `Plating ${cafePrepStatus.itemName}...`
                  : `Preparing ${cafePrepStatus.itemName}...`}
          </span>
        </div>
      )}
      {(() => {
        const isDockBlockedByModal =
          gameState !== 'playing' ||
          playMode === 'editor' ||
          cityViewActive ||
          isSelfieCameraOpen ||
          onboardingStep !== 'completed' ||
          isKioskModalOpen ||
          isProfileModalOpen ||
          isSocialChatModalOpen ||
          isSmartphoneOsOpen ||
          isPersonalWalletModalOpen ||
          isPersonalBagModalOpen ||
          isNearWalletSelectorOpen ||
          isDailyMissionsModalOpen ||
          isScooterShowroomModalOpen ||
          isFashionBoutiqueModalOpen ||
          isWardrobeStudioOpen ||
          isRealEstateCatalogModalOpen ||
          isDexModalOpen ||
          isGrandCasinoModalOpen ||
          isCitizenDialogueOpen ||
          Boolean(activeDistrictPlazaCatalog) ||
          activeSpecialModal !== 'none' ||
          activeTeleportKioskModal !== 'none' ||
          activeCafeModal !== 'none' ||
          activeFlagshipPavilionModal !== 'none' ||
          Boolean(cafePrepStatus) ||
          Boolean(tramRideCutsceneUi?.active) ||
          Boolean(districtFlyoverUi?.active);

        const activeSelectedTarget =
          selectedTargetUser &&
          !selectedTargetUser.isSelf &&
          String(selectedTargetUser.id) !== '0'
            ? selectedTargetUser
            : null;
        const dockEntity = activeSelectedTarget;

        // World sit/stand/NPC & Cafe Rota popups are anchored directly beside their 3D radial pins.
        const effectiveDockMode: UnifiedBottomDockActionMode = 'none';

        const nearbyCycleList = (hud.nearbyRadiusUsers ?? []).filter(
          (u) => String(u.id) !== '0' && u.distance <= 8.5,
        );
        const canCycleNearby =
          Boolean(dockEntity) && nearbyCycleList.length > 1;

        const isWorkShiftPinPopupOpen =
          !isDockBlockedByModal &&
          unifiedBottomDockMode === 'work_shift' &&
          isCafeRotaMenuExpanded &&
          isInsideGlasshouseCafe &&
          !cafeShiftState.isWorking;

        const hasOtherActiveWorker = Boolean(cafeShiftState.otherActiveWorker);
        const rotaQueueList = cafeShiftState.shiftQueue ?? [];
        const selfRotaQueueIdx = rotaQueueList.findIndex((entry) => entry.isSelf);
        const isSelfInRotaQueue = selfRotaQueueIdx >= 0;
        const selfRotaQueueNumber = selfRotaQueueIdx + 1;

        const workShiftMenuItems: PinAnchoredMenuItem[] = [
          {
            id: 'view_rota',
            label: 'View Rota',
            icon: <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />,
            iconWrapClassName: 'bg-stone-200/90 text-slate-800',
            dataAttr: { 'data-cafe-rota-lihat-giliran-btn': 'true' },
            onSelect: () => {
              setIsCafeRotaMenuExpanded(false);
              setActiveCafeModal('rota');
            },
          },
          !hasOtherActiveWorker
            ? {
                id: 'start_work',
                label: 'Start Work',
                icon: <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />,
                iconWrapClassName: 'bg-emerald-100 text-emerald-700',
                pillAccentClassName: 'border-emerald-300/90 text-emerald-950',
                badgeText:
                  !tariCafeOnboarding.metInCafe && !tariCafeOnboarding.shiftCompleted
                    ? 'Meet Tari'
                    : `0/${CAFE_SHIFT_MAX_ORDERS}`,
                badgeClassName: 'bg-emerald-100 text-emerald-800',
                dataAttr: { 'data-cafe-rota-mulai-kerja-btn': 'true' },
                onSelect: () => {
                  setIsCafeRotaMenuExpanded(false);
                  handleStartCafeWorkShift();
                },
              }
            : !isSelfInRotaQueue
              ? {
                  id: 'join_queue',
                  label: 'Join Queue',
                  icon: <Users className="w-3.5 h-3.5" aria-hidden="true" />,
                  iconWrapClassName: 'bg-sky-100 text-sky-700',
                  pillAccentClassName: 'border-sky-300/90 text-sky-950',
                  badgeText: `#${rotaQueueList.length + 1}`,
                  badgeClassName: 'bg-sky-100 text-sky-800',
                  dataAttr: { 'data-cafe-rota-ikut-antrian-btn': 'true' },
                  onSelect: () => {
                    setIsCafeRotaMenuExpanded(false);
                    handleStartCafeWorkShift();
                  },
                }
              : {
                  id: 'leave_queue',
                  label: `Queue #${selfRotaQueueNumber} · Leave`,
                  icon: <Users className="w-3.5 h-3.5" aria-hidden="true" />,
                  iconWrapClassName: 'bg-amber-100 text-amber-700',
                  pillAccentClassName: 'border-amber-300/90 text-amber-950',
                  dataAttr: { 'data-cafe-rota-keluar-antrian-btn': 'true' },
                  onSelect: () => {
                    setIsCafeRotaMenuExpanded(false);
                    handleLeaveCafeWorkShiftQueue();
                  },
                },
          {
            id: 'cafe_atm',
            label: 'ATM · Exchange',
            icon: <Zap className="w-3.5 h-3.5" aria-hidden="true" />,
            iconWrapClassName: 'bg-amber-100 text-amber-700',
            dataAttr: { 'data-cafe-rota-atm-btn': 'true' },
            onSelect: () => {
              setIsCafeRotaMenuExpanded(false);
              setActiveCafeModal('atm');
            },
          },
        ];

        const workShiftHeaderStrip = cafeShiftState.otherActiveWorker ? (
          <div className="rounded-full px-3 py-1 bg-[#141926]/82 backdrop-blur-xl border border-white/25 shadow-lg text-white flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
            <span className="text-sky-300 truncate">
              WORKING: {cafeShiftState.otherActiveWorker.name}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-400/20 text-sky-200 border border-sky-300/30 font-mono-tabular">
              {cafeShiftState.otherActiveWorker.ordersServed}/
              {cafeShiftState.otherActiveWorker.maxOrders}
            </span>
          </div>
        ) : undefined;

        const targetPopupItems: PinAnchoredMenuItem[] = (() => {
          if (!dockEntity) return [];
          const cleanEntityName = dockEntity.name
            .replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '')
            .trim();
          const isMerchantEntity = Boolean(
            dockEntity.isMerchant ||
              dockEntity.id === 'npc_hana' ||
              dockEntity.id === 'npc_cafe' ||
              dockEntity.id === 'npc_kai' ||
              dockEntity.id === 'npc_beach' ||
              dockEntity.id === 'city_plaza_nadia' ||
              dockEntity.id === 'npc_nadia',
          );
          const isCitizenNpcEntity = Boolean(dockEntity.isNpc && !isMerchantEntity);
          const isWhisperablePlayer = Boolean(
            !dockEntity.isNpc &&
              !dockEntity.isSelf &&
              !cleanEntityName.toUpperCase().startsWith('BUDDY #'),
          );

          const items: PinAnchoredMenuItem[] = [
            {
              id: 'profile',
              label: `View ${cleanEntityName} Profile`,
              icon: <User className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-sky-100 text-sky-700',
              dataAttr: { 'data-nearby-entity-profile-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                setIsTargetMenuExpanded(false);
                setPairedInteractTarget(null);
                openSmartphoneApp('profile', { profileTarget: dockEntity });
              },
            },
          ];

          if (
            activeCitizenJob.kind === 'express_delivery' &&
            doesCitizenMatchActiveDeliverySender(activeCitizenJob, String(dockEntity.id))
          ) {
            items.push({
              id: 'pickup_order',
              label: `Pick Up 📦 ${activeCitizenJob.itemLabel}`,
              icon: <Gift className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-sky-100 text-sky-700',
              pillAccentClassName: 'border-sky-400/90 text-sky-950',
              dataAttr: { 'data-nearby-citizen-pickup-order-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                closeSmartphone();
                handlePickupExpressDelivery();
              },
            });
          }

          if (
            activeCitizenJob.kind === 'express_delivery' &&
            doesCitizenMatchActiveDelivery(activeCitizenJob, String(dockEntity.id))
          ) {
            items.push({
              id: 'deliver_order',
              label: `Deliver 📦 ${activeCitizenJob.itemLabel}`,
              icon: <Gift className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-sky-100 text-sky-700',
              pillAccentClassName: 'border-sky-400/90 text-sky-950',
              dataAttr: { 'data-nearby-citizen-deliver-order-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                closeSmartphone();
                handleCompleteExpressDelivery(false);
              },
            });
          }

          if (isMerchantEntity) {
            items.push({
              id: 'talk_merchant',
              label: `Talk to ${cleanEntityName}`,
              icon: <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-amber-100 text-amber-700',
              dataAttr: { 'data-nearby-entity-talk-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                closeSmartphone();
                setIsTargetMenuExpanded(false);
                setIsKioskModalOpen(false);
                setIsSocialChatModalOpen(false);
                setIsPersonalWalletModalOpen(false);
                setActiveTeleportKioskModal('none');
                window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                const location =
                  dockEntity.merchantLocation ??
                  (dockEntity.id === 'npc_beach' || dockEntity.id === 'npc_kai'
                    ? 'beach_house'
                    : dockEntity.id === 'city_plaza_nadia' || dockEntity.id === 'npc_nadia'
                      ? 'central_plaza'
                      : 'lobby_cafe');
                window.dispatchEvent(
                  new CustomEvent('open-npc-merchant-ui', {
                    detail: { location },
                  }),
                );
              },
            });
            if (
              dockEntity.id === 'npc_hana' ||
              dockEntity.id === 'npc_cafe' ||
              dockEntity.merchantLocation === 'lobby_cafe'
            ) {
              items.push({
                id: 'open_west_plaza_catalog',
                label: 'Open West Plaza Catalog',
                icon: <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />,
                iconWrapClassName: 'bg-rose-100 text-rose-700',
                pillAccentClassName: 'border-rose-300/90 text-rose-950',
                dataAttr: { 'data-nearby-hana-west-plaza-catalog-btn': 'true' },
                onSelect: () => {
                  soundEngine.playUiClick();
                  setIsPinTargetPopupOpen(false);
                  closeSmartphone();
                  setIsTargetMenuExpanded(false);
                  setIsKioskModalOpen(false);
                  setIsSocialChatModalOpen(false);
                  setIsPersonalWalletModalOpen(false);
                  setActiveSpecialModal('none');
                  setActiveTeleportKioskModal('none');
                  window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                  setWestPlazaInitialDept(null);
                  setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
                  setActiveDistrictPlazaCatalog('WEST-PLAZA');
                },
              });
            } else if (
              dockEntity.id === 'city_plaza_nadia' ||
              dockEntity.id === 'npc_nadia' ||
              dockEntity.merchantLocation === 'central_plaza'
            ) {
              items.push({
                id: 'open_central_plaza_catalog',
                label: 'Open Central Plaza Catalog',
                icon: <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />,
                iconWrapClassName: 'bg-amber-100 text-amber-800',
                pillAccentClassName: 'border-amber-300/90 text-amber-950',
                dataAttr: { 'data-nearby-nadia-central-plaza-catalog-btn': 'true' },
                onSelect: () => {
                  soundEngine.playUiClick();
                  setIsPinTargetPopupOpen(false);
                  closeSmartphone();
                  setIsTargetMenuExpanded(false);
                  setIsKioskModalOpen(false);
                  setIsSocialChatModalOpen(false);
                  setIsPersonalWalletModalOpen(false);
                  setIsCitizenDialogueOpen(false);
                  setActiveSpecialModal('none');
                  setActiveTeleportKioskModal('none');
                  window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                  setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
                  setActiveDistrictPlazaCatalog('CENTRAL-PLAZA');
                },
              });
            } else if (
              dockEntity.id === 'npc_kai' ||
              dockEntity.id === 'npc_beach' ||
              dockEntity.merchantLocation === 'beach_house'
            ) {
              items.push({
                id: 'open_harbor_catalog',
                label: 'Open Harbor Catalog',
                icon: <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />,
                iconWrapClassName: 'bg-teal-100 text-teal-800',
                pillAccentClassName: 'border-teal-300/90 text-teal-950',
                dataAttr: { 'data-nearby-kai-harbor-catalog-btn': 'true' },
                onSelect: () => {
                  soundEngine.playUiClick();
                  setIsPinTargetPopupOpen(false);
                  closeSmartphone();
                  setIsTargetMenuExpanded(false);
                  setIsKioskModalOpen(false);
                  setIsSocialChatModalOpen(false);
                  setIsPersonalWalletModalOpen(false);
                  setIsCitizenDialogueOpen(false);
                  setActiveSpecialModal('none');
                  setActiveTeleportKioskModal('none');
                  window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                  openHarborCatalog(null);
                },
              });
            }
          } else if (isCitizenNpcEntity) {
            items.push({
              id: 'talk_citizen',
              label: `Talk to ${cleanEntityName}`,
              icon: <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-emerald-100 text-emerald-700',
              dataAttr: { 'data-nearby-citizen-talk-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                closeSmartphone();
                openCitizenDialogueForId(String(dockEntity.id), 'sesi_chat');
              },
            });
          } else if (isWhisperablePlayer) {
            items.push({
              id: 'whisper_player',
              label: `Whisper ${cleanEntityName}`,
              icon: <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-emerald-100 text-emerald-700',
              dataAttr: { 'data-nearby-entity-whisper-btn': 'true' },
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                closeSmartphone();
                setIsTargetMenuExpanded(false);
                setPairedInteractTarget(null);
                setIsKioskModalOpen(false);
                setIsProfileModalOpen(false);
                setIsPersonalWalletModalOpen(false);
                setActiveSpecialModal('none');
                setActiveTeleportKioskModal('none');
                window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                setSelectedPrivateUser(dockEntity);
                setIsSocialChatModalOpen(true);
              },
            });

            const entityTargetId = dockEntity.nearAccountId || dockEntity.id;
            const isEntityBlocked = isPlayerBlocked(
              playerPrivacySettingsRef.current.blockedPlayers,
              entityTargetId,
              cleanEntityName,
            );
            const isEntityFriend = isFriendWith(
              playerSocialGraphRef.current,
              entityTargetId,
              cleanEntityName,
            );
            const isEntityRequestPending = hasPendingOutgoingFriendRequest(
              playerSocialGraphRef.current,
              entityTargetId,
              cleanEntityName,
            );
            if (
              canShowAddFriendAction({
                isSelf: dockEntity.isSelf,
                isNpc: dockEntity.isNpc,
                isBlocked: isEntityBlocked,
                isFriend: isEntityFriend,
                allowFriendRequests: dockEntity.allowFriendRequests,
              })
            ) {
              items.push({
                id: 'add_friend_player',
                label: isEntityRequestPending ? 'Friend Request Sent' : 'Add Friend',
                icon: isEntityRequestPending ? (
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                ),
                iconWrapClassName: isEntityRequestPending
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-indigo-100 text-indigo-700',
                dataAttr: { 'data-nearby-entity-add-friend-btn': 'true' },
                onSelect: () => {
                  setIsPinTargetPopupOpen(false);
                  if (!isEntityRequestPending) {
                    void handleSendFriendRequest(dockEntity).then((res) => {
                      if (res.ok) {
                        soundEngine.playUiConfirm();
                        setFloatingFriendAcceptedToast(
                          `Friend request sent to ${simplifyDisplayName(dockEntity.name)}!`,
                        );
                      } else if (res.reason) {
                        setFloatingFriendAcceptedToast(res.reason);
                      }
                    });
                  }
                },
              });
            }
          }

          // WS13: Floating NPC tap menu contains entry points only (View Profile + Talk).
          // Send Gift & Paired Interact live inside the NPC chat session, while human players keep them here.
          if (!dockEntity.isNpc) {
            items.push({
              id: 'gift',
              label: 'Send Gift',
              icon: <Gift className="w-3.5 h-3.5" aria-hidden="true" />,
              iconWrapClassName: 'bg-rose-100 text-rose-600',
              onSelect: () => {
                setIsPinTargetPopupOpen(false);
                setIsTargetMenuExpanded(false);
                setPairedInteractTarget(null);
                const recipientHandle =
                  dockEntity.nearAccountId?.trim() || cleanEntityName;
                if (recipientHandle) {
                  setRespiteTransferRecipient(recipientHandle);
                }
                setPersonalWalletTab('wallet');
                openSmartphoneApp('wallet');
              },
            });

            if (ownedPairedItems.length > 0) {
              items.push({
                id: 'paired_interact',
                label: 'Paired Interact',
                icon: <HeartHandshake className="w-3.5 h-3.5" aria-hidden="true" />,
                iconWrapClassName: 'bg-fuchsia-100 text-fuchsia-700',
                pillAccentClassName: 'border-fuchsia-200/95',
                dataAttr: { 'data-nearby-entity-interact-btn': 'true' },
                onSelect: () => {
                  const namedNpc = resolveNpcId(String(dockEntity.id));
                  const isQaBypass = qaDirectorAvailable && qaDirectorStateRef.current.enabled;
                  if (
                    namedNpc &&
                    !isQaBypass &&
                    !canStartDirectPairedPoseForTarget({
                      store: npcClosenessStoreRef.current,
                      targetId: String(dockEntity.id),
                    })
                  ) {
                    setIsPinTargetPopupOpen(false);
                    closeSmartphone();
                    if (namedNpc === 'hana' || namedNpc === 'kai' || namedNpc === 'nadia') {
                      setMerchantLocation(
                        namedNpc === 'kai'
                          ? 'beach_house'
                          : namedNpc === 'nadia'
                            ? 'central_plaza'
                            : 'lobby_cafe',
                      );
                      setActiveSpecialModal('npc_merchant');
                    } else {
                      openCitizenDialogueForId(npcIdToCitizenId(namedNpc), 'sesi_chat');
                    }
                    return;
                  }
                  setIsPinTargetPopupOpen(false);
                  closeSmartphone();
                  setIsQuickPoseModalOpen(false);
                  setSelectedTargetUser(dockEntity);
                  setIsTargetMenuExpanded(true);
                  setIsKioskModalOpen(false);
                  setIsProfileModalOpen(false);
                  setIsSocialChatModalOpen(false);
                  setIsPersonalWalletModalOpen(false);
                  setActiveSpecialModal('none');
                  setActiveTeleportKioskModal('none');
                  window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
                  setPairedInteractTarget(dockEntity);
                },
              });
            }
          }

          return items;
        })();

        return (
          <>
            <PinAnchoredInteractionMenu
              isOpen={isWorkShiftPinPopupOpen}
              anchorPinId="cafe_rota_board"
              menuDataAttrs={{ 'data-cafe-giliran-kerja-menu': 'true' }}
              headerStrip={workShiftHeaderStrip}
              items={workShiftMenuItems}
              onClose={() => setIsCafeRotaMenuExpanded(false)}
            />
            <PinAnchoredInteractionMenu
              isOpen={
                !isDockBlockedByModal &&
                isPinTargetPopupOpen &&
                Boolean(selectedTargetPinId) &&
                Boolean(dockEntity)
              }
              anchorPinId={selectedTargetPinId}
              menuDataAttrs={{ 'data-nearby-entity-action-menu': 'true' }}
              items={targetPopupItems}
              onClose={() => setIsPinTargetPopupOpen(false)}
            />
            <PinAnchoredInteractionMenu
              isOpen={!isDockBlockedByModal && isHeroCubesRadialMenuOpen && !districtFlyoverUi?.active}
              anchorPinId="west_plaza_hero_cubes"
              menuDataAttrs={{ 'data-hero-cubes-radial-menu': 'true' }}
              headerStrip={
                <div className="px-3 py-1 text-[14px] font-extrabold text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                  What&apos;s New
                </div>
              }
              items={[
                {
                  id: 'tour_coingecko_solana_district',
                  label: 'Shop Lots',
                  selectedPillClassName:
                    'bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-200 text-amber-950 font-extrabold border-amber-200 ring-2 ring-yellow-300 shadow-[0_0_24px_rgba(250,204,21,0.8),0_8px_22px_rgba(217,119,6,0.38)]',
                  badgeText: 'Tour',
                  badgeClassName: 'bg-slate-200/90 text-slate-700',
                  selectedBadgeClassName: 'bg-amber-950/15 text-amber-950 ring-1 ring-amber-900/20',
                  dataAttr: { 'data-hero-cubes-tour-btn': 'true' },
                  onSelect: () => {
                    setIsHeroCubesRadialMenuOpen(false);
                    window.dispatchEvent(new CustomEvent('start-district-flyover-tour'));
                  },
                },
                {
                  id: 'open_pre_swap_token_check',
                  label: 'Token Check',
                  selectedPillClassName:
                    'bg-gradient-to-r from-lime-300 via-emerald-300 to-lime-200 text-emerald-950 font-extrabold border-lime-200 ring-2 ring-lime-300 shadow-[0_0_24px_rgba(132,204,22,0.8),0_8px_22px_rgba(16,185,129,0.38)]',
                  badgeText: '3s',
                  badgeClassName: 'bg-slate-200/90 text-slate-700',
                  selectedBadgeClassName: 'bg-emerald-950/15 text-emerald-950 ring-1 ring-emerald-900/20',
                  onSelect: () => {
                    setIsHeroCubesRadialMenuOpen(false);
                    openSmartphoneApp('token_check');
                  },
                },
                {
                  id: 'open_live_solana_dex',
                  label: 'DEX & Charts',
                  selectedPillClassName:
                    'bg-gradient-to-r from-sky-300 via-cyan-300 to-sky-200 text-sky-950 font-extrabold border-cyan-200 ring-2 ring-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.8),0_8px_22px_rgba(2,132,199,0.38)]',
                  onSelect: () => {
                    setIsHeroCubesRadialMenuOpen(false);
                    window.dispatchEvent(new CustomEvent('start-west-plaza-kiosk-dex-tour'));
                  },
                },
                {
                  id: 'open_whats_new_readme',
                  label: 'Read Me',
                  selectedPillClassName:
                    'bg-gradient-to-r from-violet-300 via-fuchsia-200 to-violet-200 text-violet-950 font-extrabold border-violet-200 ring-2 ring-violet-300 shadow-[0_0_24px_rgba(167,139,250,0.8),0_8px_22px_rgba(124,58,237,0.38)]',
                  onSelect: () => {
                    setIsHeroCubesRadialMenuOpen(false);
                    setActiveFlagshipPavilionModal('whats_new_readme');
                  },
                },
              ]}
              onClose={() => setIsHeroCubesRadialMenuOpen(false)}
            />
            <CafeWorkShiftBottomDock
            isVisible={effectiveDockMode !== 'none'}
            actionMode={effectiveDockMode}
            isExpanded={isCafeRotaMenuExpanded}
            shiftState={cafeShiftState}
            nearbyEntity={dockEntity}
            isEntityMenuExpanded={isTargetMenuExpanded}
            canCycleNearbyEntity={canCycleNearby}
            onToggleExpand={() => {
              soundEngine.playUiClick();
              setIsCafeRotaMenuExpanded((prev) => !prev);
            }}
            onToggleEntityMenu={() => {
              if (!isTargetMenuExpanded && dockEntity?.isNpc) {
                window.dispatchEvent(
                  new CustomEvent('npc-attention-pause', { detail: { id: dockEntity.id } }),
                );
              }
              setIsTargetMenuExpanded((prev) => !prev);
            }}
            onTriggerSitOrStand={() => {
              window.dispatchEvent(new CustomEvent('trigger-sit-or-stand-action'));
            }}
            onOpenEntityProfile={(entity) => {
              soundEngine.playUiClick();
              if (entity.isNpc) {
                window.dispatchEvent(
                  new CustomEvent('npc-attention-pause', { detail: { id: entity.id } }),
                );
              }
              setIsTargetMenuExpanded(false);
              setPairedInteractTarget(null);
              setIsKioskModalOpen(false);
              setIsSocialChatModalOpen(false);
              setIsPersonalWalletModalOpen(false);
              setActiveSpecialModal('none');
              setActiveTeleportKioskModal('none');
              window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
              setProfileTargetUser(entity);
              setIsProfileModalOpen(true);
            }}
            hasOwnedPairedAnimations={ownedPairedItems.length > 0}
            onInteractEntity={(entity) => {
              soundEngine.playUiClick();
              if (entity.isNpc) {
                window.dispatchEvent(
                  new CustomEvent('npc-attention-pause', { detail: { id: entity.id } }),
                );
              }
              setSelectedTargetUser(entity);
              setIsTargetMenuExpanded(true);
              setIsKioskModalOpen(false);
              setIsProfileModalOpen(false);
              setIsSocialChatModalOpen(false);
              setIsPersonalWalletModalOpen(false);
              setActiveSpecialModal('none');
              setActiveTeleportKioskModal('none');
              window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
              setPairedInteractTarget(entity);
            }}
            onTalkMerchant={(entity) => {
              soundEngine.playUiClick();
              setIsTargetMenuExpanded(false);
              setIsKioskModalOpen(false);
              setIsSocialChatModalOpen(false);
              setIsPersonalWalletModalOpen(false);
              setActiveTeleportKioskModal('none');
              window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
              const location =
                entity.merchantLocation ??
                (entity.id === 'npc_beach' || entity.id === 'npc_kai'
                  ? 'beach_house'
                  : entity.id === 'city_plaza_nadia' || entity.id === 'npc_nadia'
                    ? 'central_plaza'
                    : 'lobby_cafe');
              window.dispatchEvent(
                new CustomEvent('open-npc-merchant-ui', {
                  detail: { location },
                }),
              );
            }}
            onTalkCitizen={(entity) => {
              soundEngine.playUiClick();
              openCitizenDialogueForId(String(entity.id));
            }}
            onWhisperEntity={(entity) => {
              soundEngine.playUiClick();
              setIsTargetMenuExpanded(false);
              setIsKioskModalOpen(false);
              setIsProfileModalOpen(false);
              setIsPersonalWalletModalOpen(false);
              setActiveSpecialModal('none');
              setActiveTeleportKioskModal('none');
              window.dispatchEvent(new CustomEvent('close-teleport-kiosk-ui'));
              setSelectedPrivateUser(entity);
              setIsSocialChatModalOpen(true);
            }}
            onCycleNearbyEntity={() => {
              if (!dockEntity || nearbyCycleList.length <= 1) return;
              const currentIdx = nearbyCycleList.findIndex(
                (u) => String(u.id) === String(dockEntity.id),
              );
              const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % nearbyCycleList.length : 0;
              const nextUser = nearbyCycleList[nextIdx];
              if (nextUser) {
                setSelectedTargetUser(nextUser);
                setIsTargetMenuExpanded(false);
                if (nextUser.isNpc) {
                  window.dispatchEvent(
                    new CustomEvent('npc-attention-pause', { detail: { id: nextUser.id } }),
                  );
                }
                window.dispatchEvent(
                  new CustomEvent('select-character-by-id', {
                    detail: { id: nextUser.id },
                  }),
                );
              }
            }}
            onOpenRotaModal={() => {
              soundEngine.playUiClick();
              setIsCafeRotaMenuExpanded(false);
              setActiveCafeModal('rota');
            }}
            onStartOrQueueShift={handleStartCafeWorkShift}
            onLeaveShiftQueue={handleLeaveCafeWorkShiftQueue}
            onOpenAtmModal={() => {
              soundEngine.playUiClick();
              setIsCafeRotaMenuExpanded(false);
              setActiveCafeModal('atm');
            }}
          />
            <PairedInteractionOverlay
              targetEntity={!isDockBlockedByModal ? pairedInteractTarget : null}
              lockedCategory={lockedPairedCategory}
              npcClosenessBand={
                pairedInteractTarget?.isNpc
                  ? getNpcClosenessBand(
                      npcClosenessStore,
                      resolveNpcId(String(pairedInteractTarget.id)) ?? 'hana',
                    )
                  : null
              }
              ownedPairedItems={ownedPairedItems}
              pairedStatus={!isDockBlockedByModal ? pairedStatus : null}
              incomingInvite={!isDockBlockedByModal ? incomingPairedInvite : null}
              onSelectPairedAnimation={(entity, item) => {
                if (!item.pairedAnim) return;
                const isApprovedByChatOrQa =
                  Boolean(lockedPairedCategory) ||
                  (qaDirectorAvailable && qaDirectorStateRef.current.enabled);
                // WS13: Enforce closeness check for any named NPC target (unless already approved via chat negotiation or QA Director).
                if (
                  !isApprovedByChatOrQa &&
                  !canStartDirectPairedPoseForTarget({
                    store: npcClosenessStoreRef.current,
                    targetId: String(entity.id),
                  })
                ) {
                  setPairedInteractTarget(null);
                  return;
                }
                if (entity.isNpc && lockedPairedCategory) {
                  const targetNpcId = resolveNpcId(String(entity.id));
                  if (targetNpcId) {
                    recordNpcTogethernessSession(targetNpcId, lockedPairedCategory);
                  }
                }
                dispatchBuddyAction(
                  `requestPairedPose:${JSON.stringify({
                    targetId: entity.id,
                    targetName: entity.name.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim(),
                    isNpc: entity.isNpc,
                    animId: item.id,
                    animLabel: item.name,
                    initiateGlbUrl: item.pairedAnim.initiateGlbUrl,
                    receiveGlbUrl: item.pairedAnim.receiveGlbUrl,
                    closenessApproved: true,
                  })}`,
                );
              }}
              onClosePopup={() => {
                setPairedInteractTarget(null);
                setLockedPairedCategory(null);
              }}
              onStopPairedPose={() => {
                dispatchBuddyAction('stopPairedPose');
              }}
              onAcceptInvite={(ev) => {
                setIncomingPairedInvite(null);
                dispatchBuddyAction(`acceptPairedPose:${JSON.stringify(ev)}`);
              }}
              onDeclineInvite={(ev) => {
                setIncomingPairedInvite(null);
                dispatchBuddyAction(`declinePairedPose:${JSON.stringify(ev)}`);
              }}
            />
            {floatingFriendRequestToast && (
              <div
                data-floating-friend-request-toast="true"
                className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-full bg-[#111622]/92 backdrop-blur-xl text-white border border-indigo-300/40 shadow-[0_14px_38px_rgba(0,0,0,0.55)] max-w-[92vw]"
              >
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setFloatingFriendRequestToast(null);
                    openSmartphoneApp('contacts');
                  }}
                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  title="Open Online -> Requests"
                >
                  <span className="w-7 h-7 rounded-full bg-indigo-500/25 border border-indigo-300/40 flex items-center justify-center shrink-0">
                    <UserPlus className="w-3.5 h-3.5 text-indigo-200" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-white/95 truncate">
                    <span className="font-bold text-white">
                      {simplifyDisplayName(floatingFriendRequestToast.senderName)}
                    </span>{' '}
                    wants to be friends
                  </span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-floating-friend-accept="true"
                    disabled={
                      respondingFriendRequestAccount === floatingFriendRequestToast.senderAccount
                    }
                    onClick={() => {
                      soundEngine.playUiConfirm();
                      void handleRespondIncomingFriendRequest(
                        floatingFriendRequestToast,
                        'accepted',
                      );
                    }}
                    className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-[11px] cursor-pointer transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    data-floating-friend-decline="true"
                    disabled={
                      respondingFriendRequestAccount === floatingFriendRequestToast.senderAccount
                    }
                    onClick={() => {
                      soundEngine.playUiClick();
                      void handleRespondIncomingFriendRequest(
                        floatingFriendRequestToast,
                        'declined',
                      );
                    }}
                    className="px-3 py-1 rounded-full bg-white/12 hover:bg-white/20 disabled:opacity-60 text-white/85 font-semibold text-[11px] cursor-pointer transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}
            {floatingFriendAcceptedToast && !floatingFriendRequestToast && (
              <div
                data-floating-friend-accepted-toast="true"
                className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] pointer-events-none flex items-center gap-2 px-4 py-2 rounded-full bg-[#111622]/90 backdrop-blur-xl text-white border border-emerald-400/40 shadow-[0_12px_32px_rgba(0,0,0,0.48)] max-w-[92vw]"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-xs font-semibold text-white/95 truncate">
                  {floatingFriendAcceptedToast}
                </span>
              </div>
            )}
            {localSystemToast && !floatingFriendRequestToast && !floatingFriendAcceptedToast && (
              <div
                data-local-system-toast="true"
                className={`fixed top-20 left-1/2 -translate-x-1/2 z-[1400] pointer-events-none flex items-center gap-2 px-4 py-2 rounded-full bg-[#111622]/92 backdrop-blur-xl text-white shadow-[0_12px_32px_rgba(0,0,0,0.48)] max-w-[92vw] border ${
                  localSystemToast.tone === 'error'
                    ? 'border-rose-400/45'
                    : localSystemToast.tone === 'success'
                      ? 'border-emerald-400/45'
                      : 'border-sky-400/40'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    localSystemToast.tone === 'error'
                      ? 'bg-rose-400'
                      : localSystemToast.tone === 'success'
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                  }`}
                />
                <span className="text-xs font-semibold text-white/95 truncate">
                  {localSystemToast.text}
                </span>
              </div>
            )}
            {!isDockBlockedByModal && incomingPlayerPillionInvite && (
              <div
                data-player-pillion-invite="true"
                className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-full bg-[#111622]/92 backdrop-blur-xl text-white border border-amber-300/35 shadow-[0_14px_38px_rgba(0,0,0,0.55)] max-w-[92vw]"
              >
                <span className="text-xs font-medium text-white/92 truncate">
                  {incomingPlayerPillionInvite.kind === 'request_ride'
                    ? `${incomingPlayerPillionInvite.fromDisplayName} wants to hop on your Electric Scooter Bike`
                    : `${incomingPlayerPillionInvite.fromDisplayName} invites you to ride together`}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-player-pillion-accept="true"
                    onClick={() => {
                      soundEngine.playUiConfirm();
                      const ev = incomingPlayerPillionInvite;
                      setIncomingPlayerPillionInvite(null);
                      dispatchBuddyAction(`acceptPlayerPillion:${JSON.stringify(ev)}`);
                    }}
                    className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] cursor-pointer transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    data-player-pillion-decline="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      const ev = incomingPlayerPillionInvite;
                      setIncomingPlayerPillionInvite(null);
                      dispatchBuddyAction(`declinePlayerPillion:${JSON.stringify(ev)}`);
                    }}
                    className="px-3 py-1 rounded-full bg-white/12 hover:bg-white/20 text-white/85 font-semibold text-[11px] cursor-pointer transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}
            {!isDockBlockedByModal && playerPillionStatus && !incomingPlayerPillionInvite && (
              <div
                data-player-pillion-status={playerPillionStatus.status}
                className="fixed bottom-28 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#111622]/88 backdrop-blur-xl text-white border border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.48)]"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    playerPillionStatus.active
                      ? 'bg-emerald-400 animate-pulse'
                      : playerPillionStatus.status === 'pending'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-rose-400'
                  }`}
                />
                <span className="text-[11.5px] font-medium text-white/92 whitespace-nowrap">
                  {playerPillionStatus.active
                    ? playerPillionStatus.role === 'driver'
                      ? `Riding with ${playerPillionStatus.partnerName || 'Player'} (Passenger)`
                      : `Riding on ${playerPillionStatus.partnerName || 'Player'}'s Electric Scooter Bike`
                    : playerPillionStatus.status === 'pending'
                      ? `Waiting for ${playerPillionStatus.partnerName || 'Player'} to accept ride…`
                      : `${playerPillionStatus.partnerName || 'Player'} declined the ride`}
                </span>
                {playerPillionStatus.active && (
                  <button
                    type="button"
                    data-player-pillion-stop="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      dispatchBuddyAction('dismountPlayerPillion');
                    }}
                    className="px-3 py-0.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-bold text-[10.5px] uppercase tracking-wide cursor-pointer transition-colors"
                  >
                    {playerPillionStatus.role === 'driver' ? 'Drop Off' : 'Get Off'}
                  </button>
                )}
              </div>
            )}
          </>
        );
      })()}
      <GlasshouseCafeRotaModal
        isOpen={isInsideGlasshouseCafe && activeCafeModal === 'rota'}
        onClose={() => setActiveCafeModal('none')}
        shiftState={cafeShiftState}
        playerName={playerDisplayName || 'YOU'}
        onStartOrQueueShift={handleStartCafeWorkShift}
        onLeaveShiftQueue={handleLeaveCafeWorkShiftQueue}
        onToggleSimulatedWorker={handleToggleSimulatedCafeWorker}
      />
      <GlasshouseCafePrepModal
        isOpen={
          isInsideGlasshouseCafe &&
          (activeCafeModal === 'prep_pastry' || activeCafeModal === 'prep_drink')
        }
        category={activeCafeModal === 'prep_pastry' ? 'pastry' : 'drink'}
        onClose={() => setActiveCafeModal('none')}
        onPrepareItem={handlePrepareCafeOrder}
      />
      <GlasshouseCafeOrderModal
        isOpen={isInsideGlasshouseCafe && activeCafeModal === 'order'}
        onClose={() => setActiveCafeModal('none')}
        cercoinBalance={cercoinBalance}
        levelProgress={levelProgress}
        consumerSummary={cafeConsumerSummary}
        onPurchaseItem={handlePurchaseCafeItem}
        onPurchaseBatch={handlePurchaseCafeBatch}
      />
      <GlasshouseCafeAtmModal
        isOpen={isInsideGlasshouseCafe && activeCafeModal === 'atm'}
        onClose={() => setActiveCafeModal('none')}
        cerbuckBalance={effectiveGold}
        cercoinBalance={cercoinBalance}
        cerbuckCostFor10Cercoin={cafeExchangeQuote.cerbuckCostFor10Cercoin}
        treasuryCercoin={marketState.treasuryCercoin}
        onExchangePackets={handleCafeExchangeCerbuckToCercoinPackets}
      />
      <GlasshouseCafeSlotModal
        isOpen={isInsideGlasshouseCafe && activeCafeModal === 'arcade_slot'}
        onClose={() => setActiveCafeModal('none')}
        cerbuckBalance={effectiveGold}
        levelProgress={levelProgress}
        onDebitStake={handleArcadeSlotDebitStake}
        onSettleSpin={handleArcadeSlotSettleSpin}
      />
      <GrandCasinoModal
        isOpen={isGrandCasinoModalOpen && hud.worldMode !== 'warzone'}
        onClose={() => setIsGrandCasinoModalOpen(false)}
        initialTab={grandCasinoInitialTab}
        slotVariant={grandCasinoSlotVariant}
        cerbuckBalance={effectiveGold}
        levelProgress={levelProgress}
        onDebitStake={handleArcadeSlotDebitStake}
        onSettleSlots={handleArcadeSlotSettleSpin}
        onSettleTableGame={handleCasinoSettleTableGame}
        onOrderLoungeDrink={handleOrderCasinoLoungeDrink}
      />
      <DailyMissionsModal
        isOpen={
          isDailyMissionsModalOpen && !isPhoneAppActive('missions') && hud.worldMode !== 'warzone'
        }
        onClose={() => {
          soundEngine.playUiClick();
          setIsDailyMissionsModalOpen(false);
        }}
        missionsState={dailyMissionsState}
        activeMissionId={missionGuide?.missionId ?? null}
        claimedPlotSummary={{
          hasClaimedPlot: Boolean(hud.nearClaimedTeam && hud.nearClaimedPlotIndex != null),
          team: hud.nearClaimedTeam ?? null,
          plotIndex: hud.nearClaimedPlotIndex ?? null,
        }}
        onClaimMission={handleClaimDailyMission}
        onClaimAllClearBonus={handleClaimDailyAllClearBonus}
        onClaimAllMissions={handleClaimAllDailyMissions}
        onShortcutTravel={handleDailyMissionShortcutTravel}
        dailyXpEarned={dailyEarnCapLedger.xpEarnedToday}
        dailyXpMax={MAX_DAILY_XP_EARN_CAP}
        dailyCerbucksEarned={dailyEarnCapLedger.cerbucksEarnedToday}
        dailyCerbucksMax={MAX_DAILY_CERBUCK_EARN_CAP}
      />
      <UrbanScooterShowroomModal
        isOpen={isScooterShowroomModalOpen && hud.worldMode !== 'warzone'}
        onClose={() => setIsScooterShowroomModalOpen(false)}
        respiteBalance={respiteBalance}
        solUsdPrice={liveSolUsdPrice}
        walletConnected={Boolean(hud.nearWalletConnected || hud.nearWalletId || playerUid)}
        walletAccountId={hud.nearWalletId || playerUid || null}
        ownedScooterIds={effectiveOwnedScooterIds}
        onConnectWallet={() => {
          setIsScooterShowroomModalOpen(false);
          setIsNearWalletSelectorOpen(true);
        }}
        onOpenWalletTopUp={() => {
          setIsScooterShowroomModalOpen(false);
          setPersonalWalletTab('wallet');
          setIsPersonalWalletModalOpen(true);
        }}
        onPurchaseScooter={async (item: UrbanScooterCatalogItem) => {
          if (ownedScooterIds.includes(item.id)) {
            return { ok: true };
          }
          if (respiteBalance < item.priceRespite) {
            return {
              ok: false,
              errorMessage: `Insufficient RESPITE balance (${respiteBalance.toLocaleString()} / ${item.priceRespite} RESPITE).`,
            };
          }
          const actorAccount = hud.nearWalletId || playerUid;
          if (!actorAccount) {
            return {
              ok: false,
              errorMessage: 'Connect your wallet to buy this scooter.',
            };
          }
          const buyRes = await executeSolanaMarketAction({
            signerAccountId: actorAccount,
            methodName: 'buy_merchant_item',
            args: {
              token_id: item.tokenId,
              item_id: item.id,
              amount: '1',
              price: String(item.priceRespite),
            },
            tokenAmountUi: item.priceRespite,
            tokenSymbol: 'RESPITE',
            amountUsd: respiteToUsd(item.priceRespite),
          });
          if (!buyRes.ok || !buyRes.txHash) {
            return {
              ok: false,
              errorMessage:
                buyRes.error ||
                'Purchase did not complete. Your RESPITE was not charged — please try again.',
            };
          }
          const resolvedActor = buyRes.signerAccountId || actorAccount;
          const nextRespite = Math.max(0, respiteBalance - item.priceRespite);
          setRespiteBalance(nextRespite);
          const nextOwned = [...ownedScooterIds, item.id];
          setOwnedScooterIds(nextOwned);
          handleRecordMerchantPurchaseCloseness('hana', item.priceRespite, 'RESPITE');
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(
                `bb_owned_scooters_v1:${dailyMissionsAccountKey}`,
                JSON.stringify(nextOwned),
              );
            } catch {
              // ignore storage failures
            }
            window.dispatchEvent(
              new CustomEvent('urban-scooter-purchased', {
                detail: {
                  item,
                  accountId: resolvedActor,
                  priceRespite: item.priceRespite,
                  remainingRespite: nextRespite,
                  txHash: buyRes.txHash,
                },
              }),
            );
          }
          void logMarketTransactionToSupabase({
            actor_near_account: resolvedActor,
            action_type: 'buy_item',
            item_id: item.id,
            nep245_token_id: item.tokenId,
            currency: 'RESPITE',
            amount: 1,
            unit_price: item.priceRespite,
            reasoning_summary: `You purchased ${item.name} (${item.priceRespite} RESPITE).`,
            near_tx_hash: buyRes.txHash,
          });
          void createLetterForAccount({
            recipientAccount: resolvedActor,
            kind: 'item_purchase',
            title: `Certificate of Ownership — ${item.name}`,
            payload: {
              buyerAccount: resolvedActor,
              sellerName: 'Urban Scooter Showroom',
              sellerAccount: SOLANA_CONFIG.treasuryWallet || 'Cerria Treasury',
              itemName: item.name,
              itemId: item.id,
              tokenId: item.tokenId,
              assetKind: item.kind,
              priceAmount: item.priceRespite,
              priceCurrency: 'RESPITE',
              settlementContract: SOLANA_CONFIG.treasuryWallet || 'Solana',
            },
            txHash: buyRes.txHash,
          });
          return { ok: true };
        }}
      />
      <FashionBoutiqueModal
        isOpen={isFashionBoutiqueModalOpen && hud.worldMode !== 'warzone'}
        onClose={() => setIsFashionBoutiqueModalOpen(false)}
        cercoinBalance={cercoinBalance}
        characterGender={characterGender}
        ownedApparelIds={effectiveOwnedApparelIds}
        equippedTorsoItemId={equippedTorsoItemId}
        onPurchaseApparelToBag={handlePurchaseFashionApparelToBag}
        onOpenPersonalBag={() => {
          setIsWardrobeStudioOpen(true);
        }}
      />
      <WardrobeStudioModal
        isOpen={isWardrobeStudioOpen && hud.worldMode !== 'warzone'}
        accountKey={dailyMissionsAccountKey}
        characterGender={characterGender}
        cerbuckBalance={effectiveGold}
        ownedApparelIds={effectiveOwnedApparelIds}
        initialDraft={equippedWardrobeDraft}
        initialDraftByGender={equippedWardrobeDraftByGender}
        onChangeGender={(nextGender) => {
          setCharacterGender(nextGender);
          dispatchBuddyAction(`setCharacterGender:${nextGender}`);
        }}
        onPurchaseItem={handlePurchaseWardrobeStudioItem}
        onSyncAnimSet={handleSyncWardrobeAnimSet}
        onComplete={handleCompleteWardrobeStudio}
        onClose={() => setIsWardrobeStudioOpen(false)}
      />
      <RealEstateCatalogModal
        isOpen={isRealEstateCatalogModalOpen && hud.worldMode !== 'warzone'}
        initialTab={realEstateCatalogTab}
        onClose={() => setIsRealEstateCatalogModalOpen(false)}
        marketState={marketState}
        respiteBalance={respiteBalance}
        cercoinBalance={cercoinBalance}
        nearTestnetBalance={nearTestnetBalance}
        solUsdPrice={liveSolUsdPrice}
        walletConnected={Boolean(hud.nearWalletConnected)}
        playerNearAccount={hud.nearWalletId || playerUid || ''}
        hasHouseOwnership={effectiveHasHouseOwnership}
        ownedItemIds={effectiveOwnedMerchantItemIds}
        houseArchitectureStyle={houseArchitectureStyle}
        ownedHouseStyle={ownedHouseStyle}
        onChainHouseStyleLocked={isOnChainHouseStyleLocked}
        propertyListings={propertyListings}
        busyPropertyListingId={busyPropertyListingId}
        qaFreeBuyActive={qaFreeBuyActive}
        onConnectWallet={() => {
          setIsRealEstateCatalogModalOpen(false);
          setIsNearWalletSelectorOpen(true);
        }}
        onOpenWalletTopUp={() => {
          setIsRealEstateCatalogModalOpen(false);
          setPersonalWalletTab('wallet');
          setIsPersonalWalletModalOpen(true);
        }}
        onSelectHouseArchitectureStyle={(style) => {
          setAndPersistHouseArchitectureStyle(style);
        }}
        onViewModelHouse={handleViewModelHouse}
        onEnterOwnHouse={handleEnterOwnHouse}
        onBuyHouseWithRespite={handleBuyHouseWithRespite}
        onBuyMerchantItem={handleBuyCatalogMerchantItem}
        onCreatePropertyListing={handleCreatePropertyListing}
        onCancelPropertyListing={handleCancelPropertyListing}
        onBuyPropertyListing={handleBuyPropertyListing}
        onCompletePropertyTransfer={handleCompletePropertyTransfer}
      />
      <LotRentalModal
        open={isLotRentalModalOpen && hud.worldMode !== 'warzone'}
        lotId={selectedRentalLotId}
        store={lotRentalStore}
        accountId={(hud.nearWalletId || playerUid || '').trim()}
        ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
        respiteBalance={respiteBalance}
        solUsdPrice={liveSolUsdPrice}
        previewBuildingFormId={
          selectedRentalLotId ? previewBuildingFormByLotId[selectedRentalLotId] ?? null : null
        }
        onPreviewBuildingForm={(formId) => {
          if (!selectedRentalLotId) return;
          setPreviewBuildingFormByLotId((prev) => ({
            ...prev,
            [selectedRentalLotId]: formId,
          }));
        }}
        onOpenShopCatalog={() => {
          if (selectedRentalLotId) {
            setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
          }
          setIsLotRentalModalOpen(false);
          openWestPlazaCatalog('shop_buildings');
        }}
        onConnectWallet={() => {
          setIsLotRentalModalOpen(false);
          setIsNearWalletSelectorOpen(true);
        }}
        onClose={() => {
          if (selectedRentalLotId) {
            setPreviewBuildingFormByLotId((prev) => ({ ...prev, [selectedRentalLotId]: null }));
          }
          setIsLotRentalModalOpen(false);
        }}
        onRent={handleRentLotAction}
        onExtend={handleExtendLotAction}
        onEnd={handleEndLotAction}
        onPlaceBuilding={handlePlaceLotBuildingAction}
        onRemoveBuilding={handleRemoveLotBuildingAction}
        onUpdateBillboardLogo={(logoUrl) => {
          if (!selectedRentalLotId) return;
          setLotRentalStore((prev) => {
            const rec = prev.rentalsByLotId[selectedRentalLotId];
            if (!rec) return prev;
            return {
              ...prev,
              rentalsByLotId: {
                ...prev.rentalsByLotId,
                [selectedRentalLotId]: {
                  ...rec,
                  billboardLogoUrl: logoUrl,
                },
              },
            };
          });
        }}
        onSettleAtomicPurchase={({
          grossRespite,
          cityFeeRespite,
          isSelfOwnerPurchase,
          purchasedInventoryItemIds,
        }) => {
          setRespiteBalance((prev) => {
            const delta = isSelfOwnerPurchase ? cityFeeRespite : grossRespite;
            return Math.max(0, prev - delta);
          });
          if (purchasedInventoryItemIds.length > 0) {
            setOwnedMerchantItemIds((prev) =>
              Array.from(new Set([...prev, ...purchasedInventoryItemIds])),
            );
          }
        }}
        placedBuildingOwned={(() => {
          const rec = selectedRentalLotId
            ? lotRentalStore.rentalsByLotId[selectedRentalLotId]
            : undefined;
          const formId = rec?.placedBuildingFormId;
          if (!formId) return false;
          const spec = SHOP_BUILDING_FORMS[formId];
          return spec ? effectiveOwnedMerchantItemIds.includes(spec.catalogItemId) : false;
        })()}
        qaAllowLocalTesterOwnership={qaDirectorAvailable && qaDirectorState.enabled}
        qaFreeSimActive={qaFreeBuyActive}
        commercialConfig={liveCommercialConfig}
      />
      {activeDistrictPlazaCatalog && hud.worldMode !== 'warzone' && (() => {
        const plazaId = activeDistrictPlazaCatalog;
        const formId: ShopBuildingFormId =
          plazaId === 'BEACHFRONT-HARBOR' ? 'canopy_storefront_2story' : 'brick_rooftop_deck';
        const ownerAccount =
          plazaId === 'WEST-PLAZA'
            ? 'hana.westplaza.cerria'
            : plazaId === 'BEACHFRONT-HARBOR'
              ? 'kai.harbor.cerria'
              : 'nadia.centralplaza.cerria';
        const config = resolveLotStorefrontConfig(
          districtStorefrontMap,
          plazaId,
          formId,
        );
        const persistDistrictConfig = (nextConfig: LotStorefrontConfig) => {
          setDistrictStorefrontMap((prev) => {
            const updated = {
              ...prev,
              [plazaId]: nextConfig,
            };
            savePersistedStorefrontCatalogMap(updated);
            return updated;
          });
        };
        const districtStudioActions = undefined;
        const liveFilteredConfig: LotStorefrontConfig = {
          ...config,
          items: filterStoreItemsByLiveOps(config.items, liveOpsConfig),
        };
        return (
          <ShopStorefrontTabletModal
            lotId={plazaId}
            buildingFormId={formId}
            config={liveFilteredConfig}
            isOwner={false}
            ownerAccountId={ownerAccount}
            visitorAccountId={(hud.nearWalletId || playerUid || 'guest').trim()}
            respiteBalance={respiteBalance}
            cercoinBalance={cercoinBalance}
            solUsdPrice={liveSolUsdPrice}
            ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
            ownedApparelIds={effectiveOwnedApparelIds}
            playerAvatarGender={characterGender}
            playerEquippedDraftByGender={equippedWardrobeDraftByGender}
            billboardLogoUrl={null}
            leaseExpiresText="Permanent District Flagship"
            isGracePeriod={false}
            termDays={365}
            initialWestPlazaDepartment={
              plazaId === 'WEST-PLAZA' ? westPlazaInitialDept : undefined
            }
            initialHarborDepartment={
              plazaId === 'BEACHFRONT-HARBOR' ? harborInitialDept : undefined
            }
            harborFishMarketProps={
              plazaId === 'BEACHFRONT-HARBOR'
                ? {
                    walletConnected: Boolean(hud.nearWalletId),
                    playerAccountId: hud.nearWalletId || playerUid || '',
                    cerbuckBalance: hud.gold,
                    respiteBalance,
                    solUsdPrice: liveSolUsdPrice,
                    caughtFishBucket,
                    fishMarketListings,
                    onConnectWallet: () => {
                      setActiveDistrictPlazaCatalog(null);
                      setIsNearWalletSelectorOpen(true);
                    },
                    onSellCaughtFish: handleSellRawFishForCerbuck,
                    onReleaseCaughtFish: (fish: CaughtFishItem) => {
                      setCaughtFishBucket((prev) => prev.filter((f) => f.id !== fish.id));
                      if (lastCaughtFishToast?.id === fish.id) setLastCaughtFishToast(null);
                    },
                    onReleaseAllCommonFish: () => {
                      setCaughtFishBucket((prev) =>
                        prev.filter((f) => f.isMintedNft || f.rarity !== 'Common'),
                      );
                      if (lastCaughtFishToast?.rarity === 'Common') {
                        setLastCaughtFishToast(null);
                      }
                    },
                    onMintFishAsNft: handleMintCaughtFishNft,
                    onListFishNftOnMarket: handleListFishNftOnMarket,
                    onBuyFishNftFromMarket: handleBuyFishNftFromMarket,
                  }
                : undefined
            }
            districtStudioActions={districtStudioActions}
            onClose={() => {
              setActiveDistrictPlazaCatalog(null);
              if (wasAutoOpenedCatalogForFlyoverRef.current) {
                wasAutoOpenedCatalogForFlyoverRef.current = false;
                setFlyoverPreviewStage('building_storefront');
              }
            }}
            onUpdateConfig={persistDistrictConfig}
            onUpdateBillboardLogo={() => {}}
            onExtendLease={() => {}}
            onEndLease={() => {}}
            onRemoveBuilding={() => {}}
            onAtomicPurchase={async (purchase) => {
              const buyerAccount = hud.nearWalletId || '';
              let confirmedTxHash = '';
              let confirmedExplorerUrl = '';
              let serverVerifiedLiveRespite: number | undefined;
              const lineTxHashesByItemId: Record<string, string> = {};
              if (purchase.grossRespite > 0) {
                if (!buyerAccount) {
                  return {
                    ok: false,
                    error: 'Please sign in first to pay with RESPITE.',
                  };
                }
                for (const line of purchase.items) {
                  const lineRespite = line.unitPriceRespite * line.quantity;
                  if (lineRespite <= 0) continue;
                  const resolvedSkuId = line.item.linkedInventoryItemId || line.item.id;
                  const txRes = await executeSolanaMarketAction({
                    signerAccountId: buyerAccount,
                    methodName: 'buy_merchant_item',
                    args: {
                      item_id: resolvedSkuId,
                      amount: String(line.quantity),
                      price: String(lineRespite),
                    },
                    tokenAmountUi: lineRespite,
                    tokenSymbol: 'RESPITE',
                    amountUsd: respiteToUsd(lineRespite),
                    skipConfirm: true,
                  });
                  if (!txRes.ok || !txRes.txHash) {
                    return {
                      ok: false,
                      error:
                        txRes.error ||
                        'Something went wrong while confirming your order. Your RESPITE was not charged.',
                    };
                  }
                  confirmedTxHash = txRes.txHash;
                  confirmedExplorerUrl = txRes.explorerUrl;
                  lineTxHashesByItemId[line.item.id] = txRes.txHash;
                }
              }
              handleRecordMerchantPurchaseCloseness(
                plazaId === 'WEST-PLAZA'
                  ? 'hana'
                  : plazaId === 'BEACHFRONT-HARBOR'
                    ? 'kai'
                    : 'nadia',
                purchase.grossRespite,
                'RESPITE',
              );
              const qtyByItemId: Record<string, number> = {};
              const purchasedUniqueIds: string[] = [];
              const purchasedStackableUnits: string[] = [];
              const purchasedGiftBagUnits: string[] = [];
              let unitsBought = 0;

              for (const line of purchase.items) {
                qtyByItemId[line.item.id] = (qtyByItemId[line.item.id] || 0) + line.quantity;
                unitsBought += line.quantity;
                if (line.item.linkedInventoryItemId) {
                  const invId = line.item.linkedInventoryItemId;
                  const catalogMatch = MERCHANT_CATALOG_ITEMS.find((m) => m.id === invId);
                  if (catalogMatch?.interiorSlot) {
                    for (let q = 0; q < line.quantity; q += 1) {
                      purchasedStackableUnits.push(invId);
                    }
                  } else {
                    purchasedUniqueIds.push(invId);
                  }
                  const giftEntry = getGiftCatalogItem(invId);
                  if (giftEntry && isGiftPickerEligibleItem(giftEntry)) {
                    for (let q = 0; q < line.quantity; q += 1) {
                      purchasedGiftBagUnits.push(invId);
                    }
                  }
                }
              }

              const purchasedInventoryItemIds = [
                ...purchasedUniqueIds,
                ...purchasedStackableUnits,
              ];
              const mergeOwnedMerchantLists = (prev: readonly string[]): string[] => {
                const next = [...prev];
                for (const uid of purchasedUniqueIds) {
                  if (!next.includes(uid)) next.push(uid);
                }
                for (const sid of purchasedStackableUnits) {
                  next.push(sid);
                }
                return next;
              };

              const updatedItems = config.items.map((it) => {
                const bought = qtyByItemId[it.id] || 0;
                if (!bought) return it;
                return {
                  ...it,
                  escrowStockCount: Math.max(0, it.escrowStockCount - bought),
                };
              });

              persistDistrictConfig({
                ...config,
                items: updatedItems,
                totalSettledOwnerRespite:
                  config.totalSettledOwnerRespite + purchase.ownerSettledRespite,
                totalCityFeeRespite:
                  config.totalCityFeeRespite + purchase.cityFeeRespite,
                totalUnitsSold: config.totalUnitsSold + unitsBought,
              });

              const nextRespite =
                typeof serverVerifiedLiveRespite === 'number'
                  ? serverVerifiedLiveRespite
                  : Math.max(0, respiteBalance - purchase.grossRespite);
              setRespiteBalance(nextRespite);
              const respiteBuyerAccount = hud.nearWalletId || '';
              if (respiteBuyerAccount) {
                const mergedForSync =
                  purchasedInventoryItemIds.length > 0
                    ? mergeOwnedMerchantLists(ownedMerchantItemIdsRef.current)
                    : undefined;
                // Note: for grossRespite > 0, `verifyCatalogPurchaseOnBackend` has already
                // recorded the authoritative `VERIFIED_BUY_ITEM` receipt & updated `owned_token_ids` server-side.
                void syncPlayerBalancesToSupabase({
                  nearAccountId: respiteBuyerAccount,
                  cerbuckBalance: hudRef.current.gold,
                  cercoinBalance: cercoinBalanceRef.current,
                  respiteBalance: nextRespite,
                  ownedTokenIds: mergedForSync,
                });
                const sellerDisplayName =
                  plazaId === 'WEST-PLAZA'
                    ? 'Hana West Plaza Hub'
                    : plazaId === 'BEACHFRONT-HARBOR'
                      ? 'Kai Beachfront Harbor'
                      : 'Nadia Central Plaza Hub';
                for (const line of purchase.items) {
                  const invId = line.item.linkedInventoryItemId || line.item.id;
                  const isHouseDeed =
                    invId === 'private_house_deed' || invId === 'spring_courtyard_villa_deed';
                  const lineTotal = line.unitPriceRespite * line.quantity;
                  void createLetterForAccount({
                    recipientAccount: respiteBuyerAccount,
                    kind: isHouseDeed ? 'property_purchase' : 'item_purchase',
                    title: isHouseDeed
                      ? `Real Estate Sales Contract — ${line.item.title}`
                      : `Certificate of Ownership — ${line.item.title}`,
                    payload: {
                      buyerAccount: respiteBuyerAccount,
                      sellerName: sellerDisplayName,
                      sellerAccount: SOLANA_CONFIG.treasuryWallet || 'Cerria Treasury',
                      itemName: line.quantity > 1 ? `${line.item.title} ×${line.quantity}` : line.item.title,
                      itemId: invId,
                      assetKind: line.item.categoryLabel,
                      priceAmount: lineTotal,
                      priceCurrency: 'RESPITE',
                      settlementContract: SOLANA_CONFIG.treasuryWallet || 'Solana',
                    },
                    txHash: lineTxHashesByItemId[line.item.id] || confirmedTxHash || undefined,
                  }).then((delivered) => {
                    if (delivered) {
                      void fetchLettersForAccount(respiteBuyerAccount).then((rows) => {
                        setInboxLetters(rows);
                        setUnreadLetterCount(rows.filter((r) => !r.isRead).length);
                      });
                    }
                  });
                }
              }
              if (purchasedGiftBagUnits.length > 0) {
                setOwnedGiftBagItemIds((prev) => {
                  const next = [...prev, ...purchasedGiftBagUnits];
                  try {
                    window.localStorage.setItem(
                      `bb_owned_gift_bag_v1:${dailyMissionsAccountKey}`,
                      JSON.stringify(next),
                    );
                  } catch {
                    // ignore storage errors
                  }
                  return next;
                });
              }
              if (purchasedInventoryItemIds.length > 0) {
                setOwnedMerchantItemIds((prev) => mergeOwnedMerchantLists(prev));
                if (
                  purchasedInventoryItemIds.includes('private_house_deed') ||
                  purchasedInventoryItemIds.includes('spring_courtyard_villa_deed')
                ) {
                  setHasHouseOwnership(true);
                  completeDailyMission('buy_house');
                }
                const purchasedScooters = purchasedInventoryItemIds.filter((id) =>
                  URBAN_SCOOTER_CATALOG_ITEMS.some((s) => s.id === id),
                );
                if (purchasedScooters.length > 0) {
                  setOwnedScooterIds((prev) => {
                    const next = Array.from(new Set([...prev, ...purchasedScooters]));
                    try {
                      window.localStorage.setItem(
                        `bb_owned_scooters_v1:${dailyMissionsAccountKey}`,
                        JSON.stringify(next),
                      );
                    } catch {
                      // ignore storage failures
                    }
                    return next;
                  });
                }
                const purchasedWardrobeItems = purchasedInventoryItemIds.filter(
                  (id) =>
                    id.startsWith('apparel_') ||
                    id.startsWith('bl_set_') ||
                    Boolean(getWardrobeCatalogItemById(id)),
                );
                if (purchasedWardrobeItems.length > 0) {
                  setOwnedApparelIds((prev) => {
                    const next = Array.from(new Set([...prev, ...purchasedWardrobeItems]));
                    try {
                      window.localStorage.setItem(
                        getOwnedApparelStorageKey(dailyMissionsAccountKey),
                        JSON.stringify(next),
                      );
                    } catch {
                      // ignore storage errors
                    }
                    return next;
                  });
                }
              }
              return {
                ok: true,
                txHash: confirmedTxHash || undefined,
                explorerUrl: confirmedExplorerUrl || undefined,
              };
            }}
            onCercoinPurchase={(purchase) => {
              handleRecordMerchantPurchaseCloseness(
                plazaId === 'WEST-PLAZA'
                  ? 'hana'
                  : plazaId === 'BEACHFRONT-HARBOR'
                    ? 'kai'
                    : 'nadia',
                purchase.grossCercoin,
                'CERCOIN',
              );
              const qtyByItemId: Record<string, number> = {};
              const purchasedInventoryItemIds: string[] = [];
              const purchasedGiftBagUnits: string[] = [];
              let unitsBought = 0;

              for (const line of purchase.items) {
                qtyByItemId[line.item.id] = (qtyByItemId[line.item.id] || 0) + line.quantity;
                unitsBought += line.quantity;
                if (line.item.linkedInventoryItemId) {
                  purchasedInventoryItemIds.push(line.item.linkedInventoryItemId);
                  const giftEntry = getGiftCatalogItem(line.item.linkedInventoryItemId);
                  if (giftEntry && isGiftPickerEligibleItem(giftEntry)) {
                    for (let q = 0; q < line.quantity; q += 1) {
                      purchasedGiftBagUnits.push(line.item.linkedInventoryItemId);
                    }
                  }
                }
              }

              const updatedItems = config.items.map((it) => {
                const bought = qtyByItemId[it.id] || 0;
                if (!bought) return it;
                return {
                  ...it,
                  escrowStockCount: Math.max(0, it.escrowStockCount - bought),
                };
              });

              persistDistrictConfig({
                ...config,
                items: updatedItems,
                totalUnitsSold: config.totalUnitsSold + unitsBought,
              });

              if (purchase.grossCercoin > 0) {
                const nextCercoin = Math.max(0, cercoinBalanceRef.current - purchase.grossCercoin);
                setCercoinBalance(nextCercoin);
                const cercoinBuyerAccount = hud.nearWalletId || '';
                if (cercoinBuyerAccount) {
                  void syncPlayerBalancesToSupabase({
                    nearAccountId: cercoinBuyerAccount,
                    cerbuckBalance: hudRef.current.gold,
                    cercoinBalance: nextCercoin,
                    respiteBalance,
                    ownedTokenIds:
                      purchasedInventoryItemIds.length > 0
                        ? Array.from(
                            new Set([
                              ...ownedMerchantItemIdsRef.current,
                              ...purchasedInventoryItemIds,
                            ]),
                          )
                        : undefined,
                  });
                  const sellerDisplayName =
                    plazaId === 'WEST-PLAZA'
                      ? 'Hana West Plaza Hub'
                      : plazaId === 'BEACHFRONT-HARBOR'
                        ? 'Kai Beachfront Harbor'
                        : 'Nadia Central Plaza Hub';
                  for (const line of purchase.items) {
                    const invId = line.item.linkedInventoryItemId || line.item.id;
                    const isHouseDeed =
                      invId === 'private_house_deed' || invId === 'spring_courtyard_villa_deed';
                    const lineTotal = line.unitPriceCercoin * line.quantity;
                    void createLetterForAccount({
                      recipientAccount: cercoinBuyerAccount,
                      kind: isHouseDeed ? 'property_purchase' : 'item_purchase',
                      title: isHouseDeed
                        ? `Real Estate Sales Contract — ${line.item.title}`
                        : `Purchase Receipt — ${line.item.title}`,
                      payload: {
                        buyerAccount: cercoinBuyerAccount,
                        sellerName: sellerDisplayName,
                        itemName:
                          line.quantity > 1
                            ? `${line.item.title} ×${line.quantity}`
                            : line.item.title,
                        itemId: invId,
                        assetKind: line.item.categoryLabel,
                        priceAmount: lineTotal,
                        priceCurrency: 'CERCOIN',
                      },
                    }).then((delivered) => {
                      if (delivered) {
                        void fetchLettersForAccount(cercoinBuyerAccount).then((rows) => {
                          setInboxLetters(rows);
                          setUnreadLetterCount(rows.filter((r) => !r.isRead).length);
                        });
                      }
                    });
                  }
                }
              }
              if (purchasedGiftBagUnits.length > 0) {
                setOwnedGiftBagItemIds((prev) => {
                  const next = [...prev, ...purchasedGiftBagUnits];
                  try {
                    window.localStorage.setItem(
                      `bb_owned_gift_bag_v1:${dailyMissionsAccountKey}`,
                      JSON.stringify(next),
                    );
                  } catch {
                    // ignore storage errors
                  }
                  return next;
                });
              }
              if (purchasedInventoryItemIds.length > 0) {
                setOwnedMerchantItemIds((prev) =>
                  Array.from(new Set([...prev, ...purchasedInventoryItemIds])),
                );
                if (purchasedInventoryItemIds.includes('private_house_deed')) {
                  setHasHouseOwnership(true);
                  setOwnedHouseStyle('glass_modern');
                  setHouseArchitectureStyle('glass_modern');
                  completeDailyMission('buy_house');
                  const aptBuyerAccount = hud.nearWalletId || playerUid || '';
                  if (aptBuyerAccount) {
                    persistHouseStyleLocally(aptBuyerAccount, 'glass_modern');
                    void syncPlayerBalancesToSupabase({
                      nearAccountId: aptBuyerAccount,
                      cerbuckBalance: hudRef.current.gold,
                      cercoinBalance: Math.max(0, cercoinBalanceRef.current - purchase.grossCercoin),
                      respiteBalance,
                      ownedTokenIds: Array.from(
                        new Set([...ownedMerchantItemIds, ...purchasedInventoryItemIds]),
                      ),
                      unlockedSkins: buildProfileUnlockedSkins(
                        characterGender,
                        'glass_modern',
                        undefined,
                      ),
                    });
                    void logMarketTransactionToSupabase({
                      merchant_id: 'lobby_cafe',
                      actor_near_account: aptBuyerAccount,
                      action_type: 'buy_glass_modern_apartment',
                      item_id: 'private_house_deed',
                      currency: 'CERCOIN',
                      amount: purchase.grossCercoin,
                      unit_price: purchase.grossCercoin,
                      reasoning_summary: `Purchased Glass Modern House for ${purchase.grossCercoin} CerCoins at Hana's West Plaza Catalog.`,
                    });
                  }
                }
                const purchasedScooters = purchasedInventoryItemIds.filter((id) =>
                  URBAN_SCOOTER_CATALOG_ITEMS.some((s) => s.id === id),
                );
                if (purchasedScooters.length > 0) {
                  setOwnedScooterIds((prev) => {
                    const next = Array.from(new Set([...prev, ...purchasedScooters]));
                    try {
                      window.localStorage.setItem(
                        `bb_owned_scooters_v1:${dailyMissionsAccountKey}`,
                        JSON.stringify(next),
                      );
                    } catch {
                      // ignore storage failures
                    }
                    return next;
                  });
                }
                const purchasedWardrobeItems = purchasedInventoryItemIds.filter(
                  (id) =>
                    id.startsWith('apparel_') ||
                    id.startsWith('bl_set_') ||
                    Boolean(getWardrobeCatalogItemById(id)),
                );
                if (purchasedWardrobeItems.length > 0) {
                  setOwnedApparelIds((prev) => {
                    const next = Array.from(new Set([...prev, ...purchasedWardrobeItems]));
                    try {
                      window.localStorage.setItem(
                        getOwnedApparelStorageKey(dailyMissionsAccountKey),
                        JSON.stringify(next),
                      );
                    } catch {
                      // ignore storage errors
                    }
                    return next;
                  });
                }
              }
              return {
                ok: true,
              };
            }}
            onOpenSwapRespiteGuide={
              plazaId === 'WEST-PLAZA'
                ? () => {
                    setActiveDistrictPlazaCatalog(null);
                    setShowWalletSwapGuide(true);
                    setPersonalWalletTab('exchange');
                    openSmartphoneApp('wallet');
                  }
                : undefined
            }
          />
        );
      })()}
      {flyoverPreviewStage === 'building_storefront' && hud.worldMode !== 'warzone' && (() => {
        const previewLotId = 'lot-n-06';
        const previewFormId: ShopBuildingFormId = 'brick_rooftop_deck';
        const previewConfig = resolveLotStorefrontConfig({}, previewLotId, previewFormId);
        const ownerAcc = (hud.nearWalletId || playerUid || 'cerria.citizen.sol').trim();
        return (
          <ShopStorefrontTabletModal
            lotId={previewLotId}
            buildingFormId={previewFormId}
            config={previewConfig}
            isOwner={true}
            ownerAccountId={ownerAcc}
            visitorAccountId={ownerAcc}
            respiteBalance={respiteBalance > 0 ? respiteBalance : 1250}
            cercoinBalance={cercoinBalance}
            solUsdPrice={liveSolUsdPrice}
            ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
            billboardLogoUrl={null}
            leaseExpiresText="30d Showcase Lease"
            isGracePeriod={false}
            termDays={30}
            onClose={() => {
              setFlyoverPreviewStage('none');
              window.dispatchEvent(
                new CustomEvent('wardrobe-studio-pause', { detail: { paused: false } }),
              );
              window.dispatchEvent(new CustomEvent('district-flyover-catalog-closed'));
            }}
            onUpdateConfig={() => {}}
            onUpdateBillboardLogo={() => {}}
            onExtendLease={() => {}}
            onEndLease={() => {}}
            onRemoveBuilding={() => {}}
            onAtomicPurchase={async () => ({ ok: false })}
          />
        );
      })()}
      <DexMarketplaceModal
        isOpen={isDexModalOpen && hud.worldMode !== 'warzone'}
        onClose={() => {
          setIsDexModalOpen(false);
          setDexInitialToken(null);
          setDexInitialTabState(null);
          window.dispatchEvent(new CustomEvent('west-plaza-kiosk-dex-closed'));
        }}
        walletConnected={Boolean(hud.nearWalletConnected)}
        playerNearAccount={hud.nearWalletId || playerUid || ''}
        nearTestnetBalance={nearTestnetBalance}
        respiteBalance={respiteBalance}
        marketState={marketState}
        ownedItemIds={effectiveOwnedMerchantItemIds}
        caughtFishBucket={caughtFishBucket}
        fishMarketListings={fishMarketListings}
        fishSalesStats={fishSalesStats}
        hasVerifiedPassport={hasVerifiedCitizenPassport}
        passportRecord={citizenPassportRecord}
        passportAvatarUrl={
          readStoredAvatarPhotoUrl() || resolveDefaultPlayerPhotoUrl(characterGender, 'avatar')
        }
        passportNetWorthUsd={computeCitizenPortfolioNetWorthUsd({
          solBalance: nearTestnetBalance,
          solUsdPrice: liveSolUsdPrice,
          usdcBalance,
          respiteBalance,
          cercoinBalance,
          cerbuckBalance: effectiveGold,
        })}
        collectionPassListings={collectionPassListings}
        onListCollectionPass={handleListCollectionPassOnMarket}
        onBuyCollectionPass={handleBuyCollectionPassFromMarket}
        onUnlistCollectionPass={handleUnlistCollectionPassFromMarket}
        onOpenCollectionPassMintModal={() => {
          setIsDexModalOpen(false);
          setDexInitialTabState(null);
          window.dispatchEvent(new CustomEvent('west-plaza-kiosk-dex-closed'));
          setActiveFlagshipPavilionModal('solana_store');
        }}
        onConnectWallet={() => {
          setIsDexModalOpen(false);
          setDexInitialTabState(null);
          window.dispatchEvent(new CustomEvent('west-plaza-kiosk-dex-closed'));
          if (!hud.nearWalletConnected) {
            setOnboardingStep('auth_choice');
          } else {
            setIsNearWalletSelectorOpen(true);
          }
        }}
        onSwapNearAndRespite={handleSwapNearAndRespite}
        onBuyMerchantItem={handleBuyCatalogMerchantItem}
        onMintFishAsNft={handleMintCaughtFishNft}
        onListFishNftOnMarket={handleListFishNftOnMarket}
        onBuyFishNftFromMarket={handleBuyFishNftFromMarket}
        onRefreshMarket={() => {
          void refreshWalletTransactions();
          void refreshOnChainBalances();
          void refreshFishMarketplaceFromChainAndDb();
        }}
        initialTokenMint={dexInitialToken?.mint ?? null}
        initialPoolAddress={dexInitialToken?.pool ?? null}
        initialTopTab={dexInitialTabState?.topTab ?? null}
        initialMarketplaceSection={dexInitialTabState?.section ?? null}
        solBalance={nearTestnetBalance}
        usdcBalance={usdcBalance}
        walletSource={activeWalletSource}
        onExecuteSolanaSwap={handleExecuteSolanaJupiterSwap}
        onJupiterPluginSuccess={(_txid, symbol) => {
          awardSwapSuccessBonus(`Jupiter ${symbol} Trader Bonus`);
          const w = normalizeSolanaAddress(hudRef.current.nearWalletId || playerUid || '');
          if (w && isValidSolanaAddress(w) && refreshOnChainBalancesRef.current) {
            void refreshOnChainBalancesRef.current(w);
          }
        }}
      />
      {dockGiftPickerTarget && hud.worldMode !== 'warzone' && (
        <NpcDockGiftModal
          npcId={dockGiftPickerTarget.npcId}
          displayName={dockGiftPickerTarget.displayName}
          ownedBagItemIds={effectiveOwnedCafeFoodIds}
          npcClosenessStore={npcClosenessStore}
          onClose={() => setDockGiftPickerTarget(null)}
          onSendGift={(itemInput: GiftItemInput, label: string) => {
            soundEngine.playUiClick();
            const targetNpcId = dockGiftPickerTarget.npcId;
            const outcome = handleGiveNpcOwnedGift(targetNpcId, itemInput);
            setDockGiftPickerTarget(null);
            window.dispatchEvent(
              new CustomEvent('npc-chat-gift-sent', {
                detail: {
                  npcId: targetNpcId,
                  itemName: outcome.itemName || label,
                  accepted: outcome.accepted,
                  reactionLine: outcome.reactionLine,
                },
              }),
            );
          }}
        />
      )}
      {(npcTogethernessState.walkingNpcId || npcTogethernessState.ridingNpcId) &&
        hud.worldMode !== 'warzone' && (
          <div
            data-npc-togetherness-pill="true"
            className="fixed bottom-[calc(58px+var(--safe-bottom))] right-3 sm:right-5 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/85 border border-white/20 text-white shadow-lg backdrop-blur-md pointer-events-auto"
          >
            <span className="text-xs font-medium text-white/90">
              {npcTogethernessState.ridingNpcId
                ? `Riding with ${getNpcPersona(npcTogethernessState.ridingNpcId)?.displayName ?? npcTogethernessState.ridingNpcId}`
                : `Walking with ${getNpcPersona(npcTogethernessState.walkingNpcId ?? '')?.displayName ?? npcTogethernessState.walkingNpcId}`}
            </span>
            <button
              type="button"
              data-npc-togetherness-talk-btn="true"
              onClick={() => {
                soundEngine.playUiClick();
                const companionNpcId =
                  npcTogethernessState.ridingNpcId ?? npcTogethernessState.walkingNpcId;
                if (!companionNpcId) return;
                if (companionNpcId === 'hana' || companionNpcId === 'kai') {
                  setMerchantLocation(companionNpcId === 'kai' ? 'beach_house' : 'lobby_cafe');
                  setActiveSpecialModal('npc_merchant');
                } else {
                  setActiveCitizenId(npcIdToCitizenId(companionNpcId));
                  setCitizenInitialTab('sesi_chat');
                  setCitizenOpenSeq((prev) => prev + 1);
                  setIsCitizenDialogueOpen(true);
                }
              }}
              className="px-2.5 py-0.5 rounded-full bg-sky-500/30 hover:bg-sky-500/45 border border-sky-300/45 text-sky-100 text-[11px] font-semibold cursor-pointer transition-colors"
            >
              Talk
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                if (npcTogethernessState.ridingNpcId) {
                  dispatchNpcTogethernessCommand({ type: 'end_ride' });
                } else {
                  dispatchNpcTogethernessCommand({ type: 'end_walk' });
                }
              }}
              className="px-2.5 py-0.5 rounded-full bg-amber-500/30 hover:bg-amber-500/45 border border-amber-300/45 text-amber-100 text-[11px] font-semibold cursor-pointer transition-colors"
            >
              {npcTogethernessState.ridingNpcId ? 'Get off' : 'End walk'}
            </button>
          </div>
        )}
      <CitizenDialogueModal
        isOpen={isCitizenDialogueOpen && hud.worldMode !== 'warzone'}
        citizenId={activeCitizenId}
        accountKey={dailyMissionsAccountKey}
        openSeq={citizenOpenSeq}
        initialTab={citizenInitialTab}
        friendshipStore={citizenFriendshipStore}
        npcClosenessStore={npcClosenessStore}
        caughtFishBucket={caughtFishBucket}
        ownedApparelIds={effectiveOwnedApparelIds}
        ownedMerchantItemIds={effectiveOwnedMerchantItemIds}
        ownedCafeFoodIds={effectiveOwnedCafeFoodIds}
        ownedPairedIds={ownedPairedItems.map((it) => it.id)}
        playerName={playerDisplayName}
        onNpcConversationTurn={handleNpcConversationTurn}
        onGiveNpcOwnedGift={handleGiveNpcOwnedGift}
        npcTogethernessState={npcTogethernessState}
        playerScooterKind={equippedScooterKind}
        npcPacingStore={npcPacingStore}
        onToggleNpcWalkTogether={handleNpcWalkTogetherToggle}
        onTriggerNpcPairPose={handleNpcPairPoseTrigger}
        onToggleNpcRideTogether={handleNpcRideTogetherToggle}
        onRecordTogethernessSession={recordNpcTogethernessSession}
        onOpenCategoryPosePicker={openCategoryPosePickerForNpc}
        onAcceptTogethernessCategory={(npcId: NpcId, category: TogethernessActionCategory) => {
          setPendingDockChip(createPendingDockChip(npcId, category));
        }}
        onDeclineTogethernessCategory={(npcId: NpcId, category: TogethernessActionCategory) => {
          setPendingDockChip((prev) =>
            prev && prev.npcId === npcId && prev.category === category ? null : prev,
          );
        }}
        onOtherTopicChatTurn={(npcId: NpcId) => {
          setPendingDockChip((prev) =>
            prev && prev.npcId === npcId ? advancePendingChipOtherTurn(prev) : prev,
          );
        }}
        onClearPendingDockChip={(npcId: NpcId) => {
          setPendingDockChip((prev) => (prev && prev.npcId === npcId ? null : prev));
        }}
        onStartNpcSit={(npcId: NpcId, preferNearPlayer: boolean) => {
          dispatchNpcTogethernessCommand({ type: 'start_sit', npcId, preferNearPlayer });
        }}
        onEndNpcSit={() => {
          dispatchNpcTogethernessCommand({ type: 'end_sit' });
        }}
        onWalkAwayNpc={(npcId: NpcId) => {
          dispatchNpcTogethernessCommand({ type: 'walk_away', npcId });
        }}
        onLeadToPlaceNpc={(npcId, destination) => {
          dispatchNpcTogethernessCommand({ type: 'lead_to_place', npcId, destination });
        }}
        isInsideGlasshouseCafe={isInsideGlasshouseCafe}
        tariCafeShiftCompleted={
          tariCafeOnboarding.shiftCompleted || cafeShiftState.totalOrdersServedEver >= 1
        }
        npcFirstTimeMeet={citizenSessionFirstMeet}
        tariShiftStage={tariSessionShiftStage}
        rakaEcoCleanedBefore={rakaEcoCleanedBefore}
        onOpenCafeOrderMenu={() => {
          window.dispatchEvent(new CustomEvent('open-cafe-order-modal'));
        }}
        isRaining={weatherCondition === 'hujan'}
        currentPlaceLabel={
          isInsideGlasshouseCafe
            ? 'Glasshouse Cafe'
            : isInsideGrandCasino
              ? 'Grand Casino'
              : isInsideHiddenForest
                ? 'Hidden Forest Hollow'
                : resolveCityDistrictLabelAtPosition(
                    hud.playerWorldX ?? -85,
                    hud.playerWorldZ ?? 0,
                  )
        }
        weatherLabel={weatherCondition === 'hujan' ? 'rainy' : 'clear'}
        daytimePhase={
          lightingPreset === 'night'
            ? 'night'
            : lightingPreset === 'dusk' || lightingPreset === 'dawn'
              ? 'evening'
              : 'day'
        }
        talkedBonusJustAwarded={citizenTalkedBonusJustAwarded}
        playerBubbleBgColor={chatBubbleBgColor}
        playerBubbleTextColor={chatBubbleTextColor}
        districtTourMode={hanaDistrictTourMode}
        onLeadToCoinGeckoSolanaDistrict={() => {
          setIsCitizenDialogueOpen(false);
          setHanaDistrictTourMode(null);
          dispatchNpcTogethernessCommand({
            type: 'lead_to_place',
            npcId: 'hana',
            destination: 'coingecko_solana_district',
          });
        }}
        onOpenTokenCheckFromDialogue={() => {
          setIsCitizenDialogueOpen(false);
          setHanaDistrictTourMode(null);
          openSmartphoneApp('token_check');
        }}
        onOpenCoinGeckoRwaFromDialogue={() => {
          setIsCitizenDialogueOpen(false);
          setHanaDistrictTourMode(null);
          setActiveFlagshipPavilionModal('coingecko_rwa');
        }}
        onOpenSolanaStoreFromDialogue={() => {
          setIsCitizenDialogueOpen(false);
          setHanaDistrictTourMode(null);
          setActiveFlagshipPavilionModal('solana_store');
        }}
        activeDeliveryOrder={
          activeCitizenJob.kind === 'express_delivery' &&
          doesCitizenMatchActiveDelivery(activeCitizenJob, activeCitizenId)
            ? (() => {
                const evalPreview = evaluateExpressDeliveryCompletion(
                  activeCitizenJob,
                  Date.now(),
                );
                return {
                  itemLabel: activeCitizenJob.itemLabel,
                  originLabel: activeCitizenJob.originLabel,
                  totalCerbuck: evalPreview.totalCerbuck,
                  closenessBonus: evalPreview.closenessBonus,
                  thankYouReply: activeCitizenJob.thankYouReply,
                };
              })()
            : null
        }
        onDeliverOrderInChat={() => handleCompleteExpressDelivery(true)}
        onClose={() => setIsCitizenDialogueOpen(false)}
        onGiveCatalogGift={(citizenId, giftId) => {
          const giftRes = recordCitizenDailyGift(citizenFriendshipStoreRef.current, citizenId, {
            kind: 'catalog',
            giftId,
          });
          if (giftRes.accepted) {
            soundEngine.playUiClick();
            citizenFriendshipStoreRef.current = giftRes.store;
            setCitizenFriendshipStore(giftRes.store);
            saveCitizenFriendshipStore(giftRes.store);
          }
          return {
            accepted: giftRes.accepted,
            reactionLine: giftRes.reactionLine,
            tier: giftRes.tier,
            pointsAwarded: giftRes.pointsAwarded,
          };
        }}
        onGiveFishGift={(citizenId, fish) => {
          const giftRes = recordCitizenDailyGift(citizenFriendshipStoreRef.current, citizenId, {
            kind: 'fish',
            fish,
          });
          if (giftRes.accepted) {
            soundEngine.playUiClick();
            citizenFriendshipStoreRef.current = giftRes.store;
            setCitizenFriendshipStore(giftRes.store);
            saveCitizenFriendshipStore(giftRes.store);
            setCaughtFishBucket((prev) => prev.filter((item) => item.id !== fish.id));
          }
          return {
            accepted: giftRes.accepted,
            reactionLine: giftRes.reactionLine,
            tier: giftRes.tier,
            pointsAwarded: giftRes.pointsAwarded,
          };
        }}
        onVisitDirectoryCitizen={(profile: CitizenProfile) => {
          soundEngine.playUiClick();
          setIsCitizenDialogueOpen(false);
          setActiveTeleportKioskModal(profile.stationId);
        }}
      />

      {/* Hana-Narrated Cinematic Flyover Overlay (West Plaza Hero Cubes -> CoinGecko Lot N-01 & Solana Lot N-02 -> Return) */}
      <HanaDistrictFlyoverOverlay
        active={Boolean(districtFlyoverUi?.active)}
        phase={districtFlyoverUi?.phase ?? 'lift_and_glide'}
        stepIndex={districtFlyoverUi?.stepIndex ?? 0}
        onSelectStep={(idx) => {
          window.dispatchEvent(
            new CustomEvent('district-flyover-select-step', { detail: { stepIndex: idx } }),
          );
        }}
        onNext={() => {
          window.dispatchEvent(new CustomEvent('district-flyover-next-step'));
        }}
        onSkip={() => {
          window.dispatchEvent(new CustomEvent('skip-district-flyover-tour'));
        }}
      />

      {/* Active Lead the Way Guidance Bar (Follow Hana or Arrive Now) */}
      {npcLeadProgressUi?.active &&
        !districtFlyoverUi?.active &&
        !isCitizenDialogueOpen &&
        activeFlagshipPavilionModal === 'none' && (
          <div
            data-npc-lead-progress-bar="true"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-[140] px-4 py-2.5 rounded-xl bg-slate-950/88 text-white border border-white/15 shadow-2xl backdrop-blur-md flex items-center gap-4 max-w-[92vw]"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                Following {npcLeadProgressUi.npcName} to {npcLeadProgressUi.label}
              </div>
              <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                {npcLeadProgressUi.distanceM}m ahead · Walk with {npcLeadProgressUi.npcName} or jump straight there
              </div>
            </div>
            <button
              type="button"
              data-npc-lead-arrive-now-btn="true"
              onClick={() => {
                soundEngine.playUiClick();
                window.dispatchEvent(new CustomEvent('npc-lead-arrive-now'));
              }}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              Arrive Now
            </button>
          </div>
        )}

      {/* Lot N-01: CoinGecko Market Pulse Guild Modal (Bull vs Bear Live Game + RWA Hub) */}
      <CoinGeckoRwaPavilionModal
        isOpen={activeFlagshipPavilionModal === 'coingecko_rwa'}
        onClose={() => setActiveFlagshipPavilionModal('none')}
        onOpenTokenCheck={(mint) => {
          setInitialTokenCheckMint(mint || null);
          setActiveFlagshipPavilionModal('none');
          openSmartphoneApp('token_check');
        }}
        onOpenDexSwap={() => {
          setActiveFlagshipPavilionModal('none');
          setIsDexModalOpen(true);
        }}
        onSwitchToSolanaStore={() => setActiveFlagshipPavilionModal('solana_store')}
        respiteBalance={respiteBalance}
        walletConnected={Boolean(hud.nearWalletConnected && (hud.nearWalletId || playerUid))}
        onConnectWallet={() => {
          setActiveFlagshipPavilionModal('none');
          setIsNearWalletSelectorOpen(true);
        }}
        onOpenWalletTopUp={() => {
          setActiveFlagshipPavilionModal('none');
          setPersonalWalletTab('wallet');
          setIsPersonalWalletModalOpen(true);
        }}
        playerDisplayName={playerDisplayName || 'Citizen'}
        avatarUrl={
          readStoredAvatarPhotoUrl() || resolveDefaultPlayerPhotoUrl(characterGender, 'avatar')
        }
        isVerifiedCitizen={hasVerifiedCitizenPassport}
        onPlaceMarketPulseBet={async ({
          direction,
          stakeRespite,
          tokenSymbol,
          tokenMint,
          entryPriceUsd,
        }) => {
          const actorAccount = (hudRef.current.nearWalletId || playerUid || '').trim();
          if (!actorAccount || !isValidSolanaAddress(actorAccount)) {
            return { ok: false, error: 'Connect a Solana wallet first to wager RESPITE.' };
          }
          if (respiteBalanceRef.current < stakeRespite) {
            return {
              ok: false,
              error: `Insufficient RESPITE (${respiteBalanceRef.current.toLocaleString()} / ${stakeRespite} RESPITE required).`,
            };
          }
          const betRes = await executeSolanaMarketAction({
            signerAccountId: actorAccount,
            methodName: 'bull_bear_bet',
            args: {
              item_id: `${tokenSymbol}_${direction}`,
              token_id: tokenMint,
              amount: String(stakeRespite),
              direction,
              entry_price_usd: entryPriceUsd.toFixed(6),
            },
            lamports: respiteToLamports(stakeRespite, liveSolUsdPrice),
            tokenAmountUi: stakeRespite,
            tokenSymbol: 'RESPITE',
            amountUsd: respiteToUsd(stakeRespite),
          });
          if (!betRes.ok || !betRes.txHash) {
            return {
              ok: false,
              error:
                betRes.error ||
                'Wallet transaction was cancelled. Your RESPITE was not charged.',
            };
          }
          const resolvedActor = betRes.signerAccountId || actorAccount;
          const nextRespite = Math.max(
            0,
            Math.round((respiteBalanceRef.current - stakeRespite) * 100) / 100,
          );
          respiteBalanceRef.current = nextRespite;
          setRespiteBalance(nextRespite);
          void syncPlayerBalancesToSupabase({
            nearAccountId: resolvedActor,
            cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
            cercoinBalance,
            respiteBalance: nextRespite,
          });
          void logMarketTransactionToSupabase({
            actor_near_account: resolvedActor,
            action_type: 'bull_bear_bet',
            item_id: `${tokenSymbol}_${direction}`,
            nep245_token_id: tokenMint,
            currency: 'RESPITE',
            amount: 1,
            unit_price: stakeRespite,
            reasoning_summary: `Bull vs Bear wager: ${stakeRespite} RESPITE on ${tokenSymbol} ${direction.toUpperCase()} @ $${entryPriceUsd.toFixed(4)}`,
            near_tx_hash: betRes.txHash,
          });
          return {
            ok: true,
            txHash: betRes.txHash,
            explorerUrl: betRes.explorerUrl,
          };
        }}
        onSettleMarketPulseBet={async ({
          outcome,
          tokenSymbol,
          tokenMint,
          entryPriceUsd,
          settledPriceUsd,
          betTxHash,
        }) => {
          const actorAccount = (hudRef.current.nearWalletId || playerUid || '').trim();
          if (outcome.payoutRespite > 0) {
            const nextRespite = Math.max(
              0,
              Math.round((respiteBalanceRef.current + outcome.payoutRespite) * 100) / 100,
            );
            respiteBalanceRef.current = nextRespite;
            setRespiteBalance(nextRespite);
            if (actorAccount) {
              void syncPlayerBalancesToSupabase({
                nearAccountId: actorAccount,
                cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
                cercoinBalance,
                respiteBalance: nextRespite,
              });
              void logMarketTransactionToSupabase({
                actor_near_account: actorAccount,
                action_type:
                  outcome.outcomeStatus === 'push' ? 'bull_bear_refund' : 'bull_bear_payout',
                item_id: tokenSymbol,
                nep245_token_id: tokenMint,
                currency: 'RESPITE',
                amount: 1,
                unit_price: outcome.payoutRespite,
                reasoning_summary: `${outcome.summaryText} (Entry $${entryPriceUsd.toFixed(4)} -> Close $${settledPriceUsd.toFixed(4)})`,
                near_tx_hash: betTxHash,
              });
            }
          }
          grantPlayerXp(
            outcome.xpReward,
            outcome.isWin
              ? `Bull vs Bear (${tokenSymbol}) · +${outcome.payoutRespite} RESPITE`
              : outcome.outcomeStatus === 'push'
                ? `Bull vs Bear (${tokenSymbol}) · ${outcome.payoutRespite} RESPITE refunded`
                : `Bull vs Bear Analyst (${tokenSymbol})`,
          );
        }}
      />

      {/* Lot N-02: Solana × CoinGecko Collection Pass Event Modal */}
      <SolanaFlagshipStoreModal
        isOpen={activeFlagshipPavilionModal === 'solana_store'}
        onClose={() => setActiveFlagshipPavilionModal('none')}
        onOpenDexSwap={() => {
          setActiveFlagshipPavilionModal('none');
          setDexInitialTabState(null);
          setIsDexModalOpen(true);
        }}
        onOpenCerriaMarketplace={() => {
          setActiveFlagshipPavilionModal('none');
          setDexInitialTabState({
            topTab: 'marketplace',
            section: 'collection_pass',
          });
          setIsDexModalOpen(true);
        }}
        onSwitchToCoinGeckoPavilion={() => setActiveFlagshipPavilionModal('coingecko_rwa')}
        playerDisplayName={playerDisplayName || 'Citizen'}
        avatarUrl={
          readStoredAvatarPhotoUrl() || resolveDefaultPlayerPhotoUrl(characterGender, 'avatar')
        }
        roleLabel={getAnyRoleBadgeSpec(playerProfileIdentity.roleBadge).label}
        accountKey={passportAccountKey}
        walletConnected={Boolean(hud.nearWalletConnected && (hud.nearWalletId || playerUid))}
        onConnectWallet={() => {
          setActiveFlagshipPavilionModal('none');
          setIsNearWalletSelectorOpen(true);
        }}
        onOpenWalletTopUp={() => {
          setActiveFlagshipPavilionModal('none');
          setPersonalWalletTab('wallet');
          setIsPersonalWalletModalOpen(true);
        }}
        mintFeeRespite={CITIZEN_PASSPORT_MINT_PRICE_RESPITE}
        solBalance={nearTestnetBalance}
        usdcBalance={usdcBalance}
        respiteBalance={respiteBalance}
        cercoinBalance={cercoinBalance}
        cerbuckBalance={effectiveGold}
        solUsdPrice={liveSolUsdPrice}
        hasVerifiedPassport={hasVerifiedCitizenPassport}
        hasActivePassListing={hasActiveCollectionPassListing}
        passportRecord={citizenPassportRecord}
        onMintOrUpdatePassport={async (record, isFirstMint, paymentOptions) => {
          if (!isFirstMint) {
            return {
              ok: false,
              error: 'Collection Pass is immutable after minting and cannot be edited.',
            };
          }
          const mintCheck = canMintNewCollectionPass({
            accountKey: passportAccountKey,
            passportRecord: citizenPassportRecord,
            ownedItemIds: ownedMerchantItemIdsRef.current,
            activeListings: collectionPassListings,
          });
          if (!mintCheck.allowed) {
            return {
              ok: false,
              error: mintCheck.reason || '1 Pass per Wallet limit reached.',
            };
          }
          const payCurrency = paymentOptions?.currency ?? 'RESPITE';
          const qrReceipt = paymentOptions?.qrReceipt;

          let resolvedTxHash = qrReceipt?.txHash || '';
          let resolvedExplorerUrl = qrReceipt?.explorerUrl || '';
          let resolvedActor = (hudRef.current.nearWalletId || playerUid || passportAccountKey || '').trim();

          if (!qrReceipt) {
            if (!resolvedActor || !isValidSolanaAddress(resolvedActor)) {
              return {
                ok: false,
                error: 'Connect a Solana wallet first to mint your Collection Pass.',
              };
            }
            if (payCurrency === 'RESPITE' && respiteBalanceRef.current < CITIZEN_PASSPORT_MINT_PRICE_RESPITE) {
              return {
                ok: false,
                error: `Insufficient RESPITE (${respiteBalanceRef.current.toLocaleString()} / ${CITIZEN_PASSPORT_MINT_PRICE_RESPITE} RESPITE required).`,
              };
            }
            const amountUsd = respiteToUsd(CITIZEN_PASSPORT_MINT_PRICE_RESPITE);
            const lamports = respiteToLamports(CITIZEN_PASSPORT_MINT_PRICE_RESPITE, liveSolUsdPrice);
            const mintRes = await executeSolanaMarketAction({
              signerAccountId: resolvedActor,
              methodName: 'mint_citizen_passport',
              args: {
                token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
                item_id: record.serialId,
                amount: '1',
                price:
                  payCurrency === 'RESPITE'
                    ? String(CITIZEN_PASSPORT_MINT_PRICE_RESPITE)
                    : payCurrency === 'USDC'
                      ? amountUsd.toFixed(2)
                      : (Number(lamports) / 1e9).toFixed(6),
                payment_currency: payCurrency,
              },
              lamports: payCurrency === 'SOL' ? lamports : 0n,
              tokenAmountUi:
                payCurrency === 'RESPITE'
                  ? CITIZEN_PASSPORT_MINT_PRICE_RESPITE
                  : payCurrency === 'USDC'
                    ? amountUsd
                    : Number(lamports) / 1e9,
              tokenSymbol: payCurrency,
              amountUsd,
            });
            if (!mintRes.ok || !mintRes.txHash) {
              return {
                ok: false,
                error:
                  mintRes.error ||
                  `Collection Pass mint transaction was cancelled. Your ${payCurrency} was not charged.`,
              };
            }
            resolvedTxHash = mintRes.txHash;
            resolvedExplorerUrl = mintRes.explorerUrl || '';
            resolvedActor = mintRes.signerAccountId || resolvedActor;

            if (payCurrency === 'RESPITE') {
              const nextRespite = Math.max(
                0,
                Math.round((respiteBalanceRef.current - CITIZEN_PASSPORT_MINT_PRICE_RESPITE) * 100) /
                  100,
              );
              respiteBalanceRef.current = nextRespite;
              setRespiteBalance(nextRespite);
            }
          }

          const verifiedRecord: CitizenPassportRecord = {
            ...record,
            mintTxHash: resolvedTxHash,
            mintExplorerUrl: resolvedExplorerUrl || undefined,
            mintPriceRespite: CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
          };
          saveCitizenPassportRecord(verifiedRecord);
          setCitizenPassportRecord(verifiedRecord);

          const nextOwned = ownedMerchantItemIdsRef.current.includes(
            SOLANA_CITIZEN_PASSPORT_ITEM_ID,
          )
            ? ownedMerchantItemIdsRef.current
            : [...ownedMerchantItemIdsRef.current, SOLANA_CITIZEN_PASSPORT_ITEM_ID];
          ownedMerchantItemIdsRef.current = nextOwned;
          setOwnedMerchantItemIds(nextOwned);

          void syncPlayerBalancesToSupabase({
            nearAccountId: resolvedActor,
            cerbuckBalance: Math.max(0, Math.floor(hudRef.current.gold)),
            cercoinBalance,
            respiteBalance: respiteBalanceRef.current,
            ownedTokenIds: nextOwned,
          });
          void logMarketTransactionToSupabase({
            actor_near_account: resolvedActor,
            action_type: 'mint_citizen_passport',
            item_id: verifiedRecord.serialId,
            nep245_token_id: SOLANA_CITIZEN_PASSPORT_ITEM_ID,
            currency: payCurrency,
            amount: 1,
            unit_price: CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
            reasoning_summary: `Minted Collection Pass (${verifiedRecord.serialId}) via ${payCurrency}${qrReceipt ? ' (Solana Pay QR)' : ''}.`,
            near_tx_hash: resolvedTxHash,
          });
          grantPlayerXp(35, `Collection Pass Minted (${verifiedRecord.serialId})`);
          return {
            ok: true,
            txHash: resolvedTxHash,
            explorerUrl: resolvedExplorerUrl || undefined,
          };
        }}
        onOpenPassportInMyThings={() => {
          setActiveFlagshipPavilionModal('none');
          setMyThingsTab('collectibles');
          openSmartphoneApp('my_things');
        }}
      />

      {/* West Plaza Hero Cubes: What's New Read Me Modal */}
      <WhatsNewReadMeModal
        isOpen={activeFlagshipPavilionModal === 'whats_new_readme'}
        onClose={() => setActiveFlagshipPavilionModal('none')}
        onStartCommercialTour={() => {
          setActiveFlagshipPavilionModal('none');
          window.dispatchEvent(new CustomEvent('start-district-flyover-tour'));
        }}
        onOpenTokenCheck={() => {
          setActiveFlagshipPavilionModal('none');
          openSmartphoneApp('token_check');
        }}
        onOpenDexKiosk={() => {
          setActiveFlagshipPavilionModal('none');
          window.dispatchEvent(new CustomEvent('start-west-plaza-kiosk-dex-tour'));
        }}
      />

      <XpGainCelebrationBanner banner={xpCelebrationBanner} />

      {/* =====================================================================
          14. CITY VIEW SIGHTSEEING OVERLAY (Minimap-Triggered Aerial & District Focus)
         ===================================================================== */}
      {isPreloadComplete &&
        gameState === 'playing' &&
        onboardingStep === 'completed' &&
        cityViewActive && (
          <div
            data-city-view-hud="true"
            className="fixed inset-0 z-[60] pointer-events-none select-none overflow-hidden"
          >
            {/* Floating 3D-Projected Active Place Label (hidden for West Plaza & Central Plaza which use the bottom-left hub card) */}
            {cityViewAnchors.active &&
              cityViewTarget !== 'plaza' &&
              cityViewTarget !== 'central_plaza' && (
              <div
                style={{
                  left: `${cityViewAnchors.active.leftPct}%`,
                  top: `${cityViewAnchors.active.topPct}%`,
                }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-full -mt-2 px-3.5 py-2 rounded-2xl bg-white/95 text-[#0f131c] shadow-[0_10px_28px_rgba(0,0,0,0.35)] border border-black/10 text-center flex flex-col items-center gap-1"
              >
                <div className="text-xs font-black tracking-wide leading-tight">
                  {cityViewAnchors.active.label}
                </div>
                <div className="text-[10px] font-semibold text-slate-600 leading-tight">
                  {cityViewAnchors.active.subtitle}
                </div>
                <button
                  type="button"
                  data-city-view-walk-here="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.blur();
                    const dSpec = CITY_VIEW_DISTRICTS.find(
                      (d) => d.id === cityViewAnchors.active?.id,
                    );
                    if (!dSpec) return;
                    soundEngine.playUiConfirm();
                    window.dispatchEvent(
                      new CustomEvent('click-to-walk-navigate', {
                        detail: {
                          x: dSpec.lookAtPos.x,
                          z: dSpec.lookAtPos.z,
                          rawX: dSpec.lookAtPos.x,
                          rawZ: dSpec.lookAtPos.z,
                          label: dSpec.label,
                          source: 'minimap',
                        },
                      }),
                    );
                    exitCityViewMode();
                  }}
                  className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#b8ff3c] hover:bg-[#a3e635] text-[#0f131c] border border-[#14161d] text-[10px] font-black tracking-wide shadow-xs cursor-pointer transition-transform active:scale-95"
                >
                  <Navigation className="w-2.5 h-2.5" />
                  <span>{equippedScooterKind ? 'Ride here' : 'Walk here'}</span>
                </button>
              </div>
            )}

            {cityViewAnchors.neighbors.map((nb) => (
              <button
                key={`city-view-nb-${nb.id}`}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  selectCityViewTarget(nb.id);
                }}
                style={{
                  left: `${nb.leftPct}%`,
                  top: `${nb.topPct}%`,
                }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-[#0f131c]/88 hover:bg-[#0f131c]/95 text-white border border-white/25 shadow-[0_8px_22px_rgba(0,0,0,0.32)] text-left cursor-pointer transition-all hover:scale-105 active:scale-95"
              >
                <div className="text-[11px] font-bold leading-tight">{nb.label}</div>
                <div className="text-[9.5px] text-white/75 leading-tight">{nb.subtitle}</div>
              </button>
            ))}

            {/* Floating 3D-Projected Neon Lot Buttons (shown in district overview; hidden once focused on a building so only left/right neighbor pills appear) */}
            {(cityViewTarget === 'north_residence' || cityViewTarget === 'south_residence') &&
              !cityViewSelectedLotId &&
              cityViewAnchors.lotButtons.map((lotBtn) => {
                const lotSpec = CITY_RENTAL_LOTS.find((l) => l.slotId === lotBtn.slotId);
                if (!lotSpec) return null;
                const rec = lotRentalStore.rentalsByLotId[lotBtn.slotId] ?? null;
                const storeCfg = resolveLotStorefrontConfig(
                  districtStorefrontMap,
                  lotBtn.slotId,
                  rec?.placedBuildingFormId ?? lotSpec.buildingVariantId,
                );
                const info = buildCityRentalLotMapCardInfo({
                  lot: lotSpec,
                  rentalRecord: rec,
                  storefrontConfig: storeCfg,
                });
                const isFocused = cityViewSelectedLotId === lotBtn.slotId;

                return (
                  <button
                    key={`city-view-lot-btn-${lotBtn.slotId}`}
                    type="button"
                    data-city-view-lot-btn={lotBtn.slotId}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      focusCityViewRentalLot(lotBtn.slotId);
                    }}
                    style={{
                      left: `${lotBtn.leftPct}%`,
                      top: `${lotBtn.topPct}%`,
                    }}
                    className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-full -mt-1 px-3 py-1.5 rounded-[11px] backdrop-blur-md text-left cursor-pointer transition-all duration-200 ${
                      isFocused
                        ? 'bg-[#08101c]/95 text-[#38bdf8] border-2 border-[#38bdf8] shadow-[0_0_26px_rgba(56,189,248,0.9),0_0_12px_rgba(56,189,248,0.65),0_12px_32px_rgba(0,0,0,0.75)] scale-105 z-10'
                        : 'bg-[#0b121e]/90 hover:bg-[#101929]/95 text-[#7dd3fc] hover:text-[#e0f2fe] border border-[#38bdf8]/60 hover:border-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.38),0_8px_22px_rgba(0,0,0,0.55)] hover:scale-105 active:scale-95'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 leading-tight">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isFocused
                            ? 'bg-[#7dd3fc] shadow-[0_0_8px_#38bdf8]'
                            : 'bg-[#38bdf8] shadow-[0_0_6px_#38bdf8]'
                        }`}
                      />
                      <span className="text-[11.5px] font-bold tracking-wide drop-shadow-[0_0_8px_rgba(56,189,248,0.65)] truncate max-w-[160px]">
                        {info.shopName}
                      </span>
                    </div>
                    <div className="text-[10px] font-medium text-[#bae6fd]/85 drop-shadow-[0_0_4px_rgba(56,189,248,0.35)] leading-tight pl-3 mt-0.5 truncate max-w-[160px]">
                      {info.itemCountLine}
                    </div>
                  </button>
                );
              })}

            {/* Cerria-Style Floating Left & Right Neighbor Lot Pills (always visible when focused on a lot) */}
            {(cityViewTarget === 'north_residence' || cityViewTarget === 'south_residence') &&
              cityViewSelectedLotId &&
              cityViewAnchors.lotNeighborPills.map((pill) => {
                const lotSpec = CITY_RENTAL_LOTS.find((l) => l.slotId === pill.slotId);
                if (!lotSpec) return null;
                const rec = lotRentalStore.rentalsByLotId[pill.slotId] ?? null;
                const storeCfg = resolveLotStorefrontConfig(
                  districtStorefrontMap,
                  pill.slotId,
                  rec?.placedBuildingFormId ?? lotSpec.buildingVariantId,
                );
                const info = buildCityRentalLotMapCardInfo({
                  lot: lotSpec,
                  rentalRecord: rec,
                  storefrontConfig: storeCfg,
                });

                return (
                  <button
                    key={`city-view-lot-neighbor-${pill.align}-${pill.slotId}`}
                    type="button"
                    data-city-view-lot-neighbor={pill.slotId}
                    data-city-view-lot-neighbor-side={pill.align}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      focusCityViewRentalLot(pill.slotId);
                    }}
                    style={{
                      left: `${pill.leftPct}%`,
                      top: `${pill.topPct}%`,
                    }}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 rounded-[11px] bg-[#0b121e]/90 hover:bg-[#101929]/95 text-[#7dd3fc] hover:text-[#e0f2fe] border border-[#38bdf8]/55 hover:border-[#38bdf8] backdrop-blur-md shadow-[0_0_16px_rgba(56,189,248,0.38),0_10px_26px_rgba(0,0,0,0.58)] text-left cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 z-10"
                  >
                    <div className="flex items-center gap-1.5 leading-tight">
                      {pill.align === 'left' && (
                        <span className="text-[11px] font-bold text-[#38bdf8]" aria-hidden="true">
                          &larr;
                        </span>
                      )}
                      <span className="text-[11.5px] font-bold tracking-wide drop-shadow-[0_0_8px_rgba(56,189,248,0.55)] truncate max-w-[165px]">
                        {info.shopName}
                      </span>
                      {pill.align === 'right' && (
                        <span className="text-[11px] font-bold text-[#38bdf8]" aria-hidden="true">
                          &rarr;
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-medium text-[#bae6fd]/85 leading-tight mt-0.5 truncate max-w-[175px]">
                      {info.itemCountLine}
                    </div>
                  </button>
                );
              })}

            {/* Selected Shop / Empty Lot Info Card (Cerria Town Editorial Glass Layout, bottom-left) */}
            {cityViewSelectedLotId &&
              (() => {
                const lotSpec = CITY_RENTAL_LOTS.find((l) => l.slotId === cityViewSelectedLotId);
                if (!lotSpec) return null;
                const rec = lotRentalStore.rentalsByLotId[lotSpec.slotId] ?? null;
                const storeCfg = resolveLotStorefrontConfig(
                  districtStorefrontMap,
                  lotSpec.slotId,
                  rec?.placedBuildingFormId ?? lotSpec.buildingVariantId,
                );
                const info = buildCityRentalLotMapCardInfo({
                  lot: lotSpec,
                  rentalRecord: rec,
                  storefrontConfig: storeCfg,
                });
                const districtLots = CITY_RENTAL_LOTS.filter((l) => l.side === lotSpec.side);
                const lotIndexInDistrict = districtLots.findIndex((l) => l.slotId === lotSpec.slotId);
                const prevLotId = getAdjacentCityRentalLotId(lotSpec.side, lotSpec.slotId, -1);
                const nextLotId = getAdjacentCityRentalLotId(lotSpec.side, lotSpec.slotId, 1);

                if (cityViewLotCardCollapsed) {
                  return (
                    <button
                      type="button"
                      data-city-view-lot-reopen={lotSpec.slotId}
                      style={{
                        bottom: 'max(3.2rem, calc(var(--safe-bottom) + 2.4rem))',
                        left: 'max(1.25rem, var(--safe-left))',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        soundEngine.playUiClick();
                        setCityViewLotCardCollapsed(false);
                      }}
                      className="pointer-events-auto fixed z-20 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 hover:border-[#38bdf8] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_32px_rgba(0,0,0,0.52)] cursor-pointer transition-all active:scale-95"
                    >
                      <span className="font-bold text-[#7dd3fc]">{info.shopName}</span>
                      <span className="text-white/40">&middot;</span>
                      <span>Show Info &uarr;</span>
                    </button>
                  );
                }

                return (
                  <section
                    data-city-view-lot-card={lotSpec.slotId}
                    style={{
                      bottom: 'max(3.2rem, calc(var(--safe-bottom) + 2.4rem))',
                      left: 'max(1.25rem, var(--safe-left))',
                    }}
                    className="pointer-events-auto fixed z-20 w-[min(450px,calc(100vw-2.5rem))] min-w-[300px] rounded-[24px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] text-white overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-200"
                  >
                    {/* Header Row: Monogram Mark + Category Label + Large Shop Name + Close × */}
                    <div className="px-[18px] pt-[15px] pb-2 flex items-center gap-2.5">
                      <span
                        className="flex-none w-9 h-9 rounded-xl border border-white/20 flex items-center justify-center text-xs font-black tracking-wider shadow-inner"
                        style={{
                          background:
                            info.hasShop || info.flagshipPavilionId
                              ? 'linear-gradient(135deg, rgba(56,189,248,0.28), rgba(14,165,233,0.12))'
                              : 'linear-gradient(135deg, rgba(163,230,53,0.28), rgba(101,163,13,0.12))',
                          color: info.hasShop || info.flagshipPavilionId ? '#7dd3fc' : '#bef264',
                        }}
                      >
                        {info.shortCode}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-[#a5f3fc]/85 truncate">
                          {info.categoryLabel}
                        </div>
                        <h2 className="text-[18px] font-semibold tracking-[-0.3px] leading-tight text-white truncate">
                          {info.shopName}
                        </h2>
                      </div>
                      <button
                        type="button"
                        aria-label="Hide lot info card"
                        title="Hide card"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          soundEngine.playUiClick();
                          setCityViewLotCardCollapsed(true);
                        }}
                        className="flex-none w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-[#edf5ef] flex items-center justify-center text-base leading-none cursor-pointer transition-transform active:scale-95"
                      >
                        &times;
                      </button>
                    </div>

                    {/* Big Metric + Plain Description Line + Lot Badge */}
                    <div className="px-[18px] pt-1 pb-3 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <strong className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.8px] leading-none tabular-nums text-white">
                          {info.metricHeadline}
                        </strong>
                        <span className="text-[12.5px] text-[#dce7e1] leading-snug line-clamp-2">
                          {info.metricSubline}
                        </span>
                      </div>
                      <span className="flex-none px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-semibold text-[#e6efe9] whitespace-nowrap">
                        {info.badgeText}
                      </span>
                    </div>

                    {/* 2x2 Spec Grid (Cerria .features pattern) */}
                    {info.specTiles.length > 0 && (
                      <div className="px-[18px] py-2.5 border-t border-white/10 grid grid-cols-2 gap-x-3.5 gap-y-2.5">
                        {info.specTiles.slice(0, 4).map((tile, idx) => (
                          <div
                            key={`spec-tile-${idx}`}
                            className="flex items-center gap-2 min-w-0"
                            title={`${tile.title} · ${tile.subtitle}`}
                          >
                            <span className="flex-none w-7 h-7 rounded-full border border-white/20 bg-white/5 flex items-center justify-center text-[10px] font-bold text-[#7dd3fc]">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1 leading-tight">
                              <b className="block text-[12px] font-semibold text-[#eef5f0] truncate">
                                {tile.title}
                              </b>
                              <small className="block text-[10.5px] text-[#c2d0c6] truncate">
                                {tile.subtitle}
                              </small>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Card Footer Actions: Lot Stepper + Primary CTA Pill */}
                    <div className="px-[18px] py-2.5 border-t border-white/10 flex items-center justify-between gap-2.5 bg-black/15">
                      <div className="flex items-center gap-1 text-[11px] text-[#c2d0c6]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            focusCityViewRentalLot(prevLotId);
                          }}
                          className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer transition-colors"
                          title="Previous lot"
                        >
                          &larr;
                        </button>
                        <span className="px-1.5 font-mono font-semibold text-white/85 whitespace-nowrap">
                          {lotIndexInDistrict + 1} / {districtLots.length}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            focusCityViewRentalLot(nextLotId);
                          }}
                          className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer transition-colors"
                          title="Next lot"
                        >
                          &rarr;
                        </button>
                      </div>

                      {info.flagshipPavilionId ? (
                        <button
                          type="button"
                          data-city-view-open-flagship={info.flagshipPavilionId}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            soundEngine.playUiConfirm();
                            const pavilion = info.flagshipPavilionId;
                            setCityViewSelectedLotId(null);
                            setCityViewLotCardCollapsed(false);
                            window.dispatchEvent(
                              new CustomEvent('open-flagship-pavilion-modal', {
                                detail: { pavilion },
                              }),
                            );
                          }}
                          className="ml-auto px-4 py-1.5 rounded-full bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#08101c] font-bold text-[12.5px] shadow-[0_6px_18px_rgba(0,0,0,0.28)] cursor-pointer transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Open Pavilion</span>
                          <span aria-hidden="true">&rarr;</span>
                        </button>
                      ) : info.hasShop ? (
                        <button
                          type="button"
                          data-city-view-enter-shop="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            soundEngine.playUiConfirm();
                            setCityViewSelectedLotId(null);
                            setCityViewLotCardCollapsed(false);
                            setSelectedRentalLotId(lotSpec.slotId);
                            setIsLotRentalModalOpen(true);
                          }}
                          className="ml-auto px-4 py-1.5 rounded-full bg-[#f5efe6] hover:bg-white text-[#1b221e] font-semibold text-[12.5px] shadow-[0_6px_18px_rgba(0,0,0,0.28)] cursor-pointer transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Enter Shop</span>
                          <span aria-hidden="true">&rarr;</span>
                        </button>
                      ) : info.isAvailableForRent ? (
                        <button
                          type="button"
                          data-city-view-rent-lot="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            soundEngine.playUiConfirm();
                            setCityViewSelectedLotId(null);
                            setCityViewLotCardCollapsed(false);
                            setSelectedRentalLotId(lotSpec.slotId);
                            setIsLotRentalModalOpen(true);
                          }}
                          className="ml-auto px-4 py-1.5 rounded-full bg-[#b8ff3c] hover:bg-[#ccf970] text-[#0f131c] font-bold text-[12.5px] shadow-[0_6px_18px_rgba(0,0,0,0.28)] cursor-pointer transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Rent Lot</span>
                          <span aria-hidden="true">&rarr;</span>
                        </button>
                      ) : (
                        <span className="ml-auto px-3.5 py-1.5 rounded-full bg-white/10 text-white/70 font-semibold text-[12px] whitespace-nowrap">
                          Occupied
                        </span>
                      )}
                    </div>
                  </section>
                );
              })()}

            {/* West Plaza (Hana) & Central Plaza (Nadia) District Flagship Info Card (Cerria-style) */}
            {!cityViewSelectedLotId &&
              (cityViewTarget === 'plaza' || cityViewTarget === 'central_plaza') &&
              (() => {
                const isWest = cityViewTarget === 'plaza';
                const plazaId: DistrictPlazaStoreId = isWest ? 'WEST-PLAZA' : 'CENTRAL-PLAZA';
                const westDepts = isWest ? buildWestPlazaDepartments() : null;
                const centralDepts = !isWest ? buildCentralPlazaDepartments() : null;

                const deptList = isWest
                  ? [
                      westDepts!.outfits,
                      westDepts!.vehicles,
                      westDepts!.apartments,
                      westDepts!.furniture,
                      westDepts!.shop_buildings,
                    ]
                  : [centralDepts!.glow, centralDepts!.bites_sips, centralDepts!.red_studio];

                const totalItems = deptList.reduce((sum, d) => sum + d.items.length, 0);
                const hubName = isWest
                  ? 'West Plaza Commercial Hub'
                  : 'Central Plaza Lifestyle Hub';
                const categoryLine = isWest
                  ? 'Hana · Commercial & Retail'
                  : 'Nadia · Lifestyle & Hospitality';
                const badgeText = isWest ? 'Managed by Hana' : 'Managed by Nadia';
                const metricSubline = isWest
                  ? 'items across outfits, vehicles, apartments, furniture & shop buildings'
                  : 'items across beauty studio, artisan bites & sips, and motion studio';

                const specTiles = isWest
                  ? [
                      {
                        title: 'Fashion Boutique',
                        subtitle: `${westDepts!.outfits.items.length} wardrobe items`,
                      },
                      {
                        title: 'Urban Vehicles',
                        subtitle: `${westDepts!.vehicles.items.length} city rides`,
                      },
                      {
                        title: 'Apartments & Homes',
                        subtitle: `${westDepts!.apartments.items.length + westDepts!.furniture.items.length} home items`,
                      },
                      {
                        title: 'Shop Buildings',
                        subtitle: `${westDepts!.shop_buildings.items.length} commercial forms`,
                      },
                    ]
                  : [
                      {
                        title: 'Glow Studio',
                        subtitle: `${centralDepts!.glow.items.length} beauty & care items`,
                      },
                      {
                        title: 'Cerria Bites & Sips',
                        subtitle: `${centralDepts!.bites_sips.items.length} bakery & coffee items`,
                      },
                      {
                        title: 'Red Studio',
                        subtitle: `${centralDepts!.red_studio.items.length} poses & dances`,
                      },
                      {
                        title: 'Managed by Nadia',
                        subtitle: 'Central Plaza flagship',
                      },
                    ];

                if (cityViewLotCardCollapsed) {
                  return (
                    <button
                      type="button"
                      data-city-view-plaza-reopen={plazaId}
                      style={{
                        bottom: 'max(3.2rem, calc(var(--safe-bottom) + 2.4rem))',
                        left: 'max(1.25rem, var(--safe-left))',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        soundEngine.playUiClick();
                        setCityViewLotCardCollapsed(false);
                      }}
                      className="pointer-events-auto fixed z-20 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 hover:border-white/45 text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_32px_rgba(0,0,0,0.52)] cursor-pointer transition-all active:scale-95"
                    >
                      <span className="font-bold text-white">{hubName}</span>
                      <span className="text-white/40">&middot;</span>
                      <span>Show Info &uarr;</span>
                    </button>
                  );
                }

                return (
                  <section
                    data-city-view-plaza-card={plazaId}
                    style={{
                      bottom: 'max(3.2rem, calc(var(--safe-bottom) + 2.4rem))',
                      left: 'max(1.25rem, var(--safe-left))',
                    }}
                    className="pointer-events-auto fixed z-20 w-[min(450px,calc(100vw-2.5rem))] min-w-[300px] rounded-[24px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] text-white overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-200"
                  >
                    {/* Header Row */}
                    <div className="px-[18px] pt-[15px] pb-2 flex items-center gap-2.5">
                      <span className="flex-none w-9 h-9 rounded-full bg-[#f5efe6] text-[#1b221e] border border-white/30 flex items-center justify-center text-xs font-black tracking-wide shadow-inner">
                        {isWest ? 'WP' : 'CP'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-semibold tracking-wide text-[#dce7e1]/85 truncate">
                          {categoryLine}
                        </div>
                        <h2 className="text-[18px] font-semibold tracking-[-0.3px] leading-tight text-white truncate">
                          {hubName}
                        </h2>
                      </div>
                      <button
                        type="button"
                        aria-label="Hide hub info card"
                        title="Hide card"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          soundEngine.playUiClick();
                          setCityViewLotCardCollapsed(true);
                        }}
                        className="flex-none w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-[#edf5ef] flex items-center justify-center text-base leading-none cursor-pointer transition-transform active:scale-95"
                      >
                        &times;
                      </button>
                    </div>

                    {/* Big Metric + Plain Description Line + Manager Badge */}
                    <div className="px-[18px] pt-1 pb-3 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <strong className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.8px] leading-none tabular-nums text-white">
                          {totalItems}
                        </strong>
                        <span className="text-[12.5px] text-[#dce7e1] leading-snug line-clamp-2">
                          {metricSubline}
                        </span>
                      </div>
                      <span className="flex-none px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[10.5px] font-semibold text-[#e6efe9] whitespace-nowrap">
                        {badgeText}
                      </span>
                    </div>

                    {/* 2x2 Spec Grid */}
                    <div className="px-[18px] py-2.5 border-t border-white/10 grid grid-cols-2 gap-x-3.5 gap-y-2.5">
                      {specTiles.map((tile, idx) => (
                        <div
                          key={`plaza-spec-${idx}`}
                          className="flex items-center gap-2 min-w-0"
                          title={`${tile.title} · ${tile.subtitle}`}
                        >
                          <span className="flex-none w-7 h-7 rounded-full border border-white/25 bg-white/5 flex items-center justify-center text-[10px] font-bold text-[#e6efe9]">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1 leading-tight">
                            <b className="block text-[12px] font-semibold text-[#eef5f0] truncate">
                              {tile.title}
                            </b>
                            <small className="block text-[10.5px] text-[#c2d0c6] truncate">
                              {tile.subtitle}
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Footer Actions */}
                    <div className="px-[18px] py-2.5 border-t border-white/10 flex items-center justify-end gap-2 bg-black/15">
                      <button
                        type="button"
                        data-city-view-walk-here="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          const dSpec = CITY_VIEW_DISTRICTS.find((d) => d.id === cityViewTarget);
                          if (!dSpec) return;
                          soundEngine.playUiConfirm();
                          window.dispatchEvent(
                            new CustomEvent('click-to-walk-navigate', {
                              detail: {
                                x: dSpec.lookAtPos.x,
                                z: dSpec.lookAtPos.z,
                                rawX: dSpec.lookAtPos.x,
                                rawZ: dSpec.lookAtPos.z,
                                label: dSpec.label,
                                source: 'minimap',
                              },
                            }),
                          );
                          exitCityViewMode();
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#b8ff3c] hover:bg-[#a3e635] text-[#0f131c] border border-[#14161d] font-bold text-[12px] shadow-[0_6px_18px_rgba(0,0,0,0.22)] cursor-pointer transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>{equippedScooterKind ? 'Ride here' : 'Walk here'}</span>
                      </button>
                      <button
                        type="button"
                        data-city-view-enter-plaza-shop={plazaId}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          soundEngine.playUiConfirm();
                          setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
                          setWestPlazaInitialDept(null);
                          setActiveDistrictPlazaCatalog(plazaId);
                        }}
                        className="px-4 py-1.5 rounded-full bg-[#f5efe6] hover:bg-white text-[#1b221e] font-semibold text-[12.5px] shadow-[0_6px_18px_rgba(0,0,0,0.28)] cursor-pointer transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>Enter Shop</span>
                        <span aria-hidden="true">&rarr;</span>
                      </button>
                    </div>
                  </section>
                );
              })()}

            {/* Adaptive Top Header Bar inside City View (Never collides on Phone / Tablet / Desktop) */}
            <div
              style={{ top: 'max(0.65rem, var(--safe-top))' }}
              className="pointer-events-none fixed inset-x-2.5 sm:inset-x-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
            >
              {/* District & Kota Overview Pills (Cerria-style frameless floating pills — no outer dark card box) */}
              <div className="pointer-events-auto order-2 sm:order-1 max-w-full sm:max-w-[540px]">
                <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 [text-shadow:0_1px_10px_rgba(10,18,13,0.75)]">
                  <button
                    type="button"
                    data-city-view-pill="kota"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      selectCityViewTarget('kota');
                    }}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer border transition-all backdrop-blur-sm ${
                      cityViewTarget === 'kota'
                        ? 'bg-white/25 border-white/35 text-white font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.22)]'
                        : 'bg-black/20 border-transparent text-white/80 hover:text-white hover:bg-white/15'
                    }`}
                  >
                    City
                  </button>
                  {CITY_VIEW_DISTRICTS.map((dist) => {
                    const isActive = cityViewTarget === dist.id;
                    return (
                      <button
                        key={dist.id}
                        type="button"
                        data-city-view-pill={dist.id}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          selectCityViewTarget(dist.id);
                        }}
                        className={`px-3 py-1 rounded-full text-[12px] font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer border transition-all backdrop-blur-sm ${
                          isActive
                            ? 'bg-white/25 border-white/35 text-white font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.22)]'
                            : 'bg-black/20 border-transparent text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                      >
                        {dist.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prev / Index / Next + Exit Button */}
              <div className="pointer-events-auto order-1 sm:order-2 flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#0f131c]/90 border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-white">
                  <button
                    type="button"
                    data-city-view-prev="true"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      selectCityViewTarget(getAdjacentCityViewDistrictId(cityViewTarget, -1));
                    }}
                    className="px-2 py-0.5 rounded-full text-[11px] font-bold hover:bg-white/15 cursor-pointer"
                  >
                    &larr; Prev
                  </button>
                  <span className="px-1.5 text-[11px] font-mono font-bold text-white/80 whitespace-nowrap">
                    {cityViewTarget === 'kota'
                      ? 'City'
                      : `${
                          CITY_VIEW_DISTRICTS.findIndex((d) => d.id === cityViewTarget) + 1
                        } / ${CITY_VIEW_DISTRICTS.length}`}
                  </span>
                  <button
                    type="button"
                    data-city-view-next="true"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      selectCityViewTarget(getAdjacentCityViewDistrictId(cityViewTarget, 1));
                    }}
                    className="px-2 py-0.5 rounded-full text-[11px] font-bold hover:bg-white/15 cursor-pointer"
                  >
                    Next &rarr;
                  </button>
                </div>
                <button
                  type="button"
                  data-city-view-exit="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    exitCityViewMode();
                  }}
                  className="px-3.5 py-2 rounded-full bg-white text-[#0f131c] hover:bg-slate-100 text-[11px] font-black tracking-wide shadow-[0_10px_28px_rgba(0,0,0,0.35)] cursor-pointer transition-transform active:scale-95 shrink-0"
                >
                  &times; Back
                </button>
              </div>
            </div>

            {/* Bottom-Center Click-to-Walk Hint inside 3D Aerial City View */}
            <div
              style={{ bottom: 'max(0.75rem, var(--safe-bottom))' }}
              className="pointer-events-none fixed left-3 sm:left-1/2 sm:-translate-x-1/2 max-w-[calc(100vw-11rem)] sm:max-w-[90vw] px-3 py-1.5 rounded-full bg-[#0f131c]/90 text-white/90 border border-white/20 shadow-[0_8px_22px_rgba(0,0,0,0.35)] text-[10.5px] sm:text-[11px] font-semibold tracking-wide truncate"
            >
              <span className="hidden sm:inline">
                {equippedScooterKind
                  ? 'Click anywhere on the 3D map to ride there · Drag to pan the camera'
                  : 'Click anywhere on the 3D map to walk there · Drag to pan the camera'}
              </span>
              <span className="sm:hidden">
                {equippedScooterKind ? 'Tap map to ride · Drag to pan' : 'Tap map to walk · Drag to pan'}
              </span>
            </div>

            {/* Bottom-Right Weather & Time Pill inside City View */}
            <div
              style={{
                bottom: 'max(0.75rem, var(--safe-bottom))',
                right: 'max(0.75rem, var(--safe-right))',
              }}
              className="pointer-events-auto fixed"
            >
              <HudWeatherAndTimeControl
                contextId="city_view"
                popoverPlacement="top"
                compactPill={adaptiveViewport.isPhone}
                lightingPreset={lightingPreset}
                visualLightingOverride={visualLightingOverride}
                isSoloTutorial={isSoloTutorialSession}
                timeOfDayHours={timeOfDayHours}
                weatherCondition={weatherCondition}
                rainIntensityTier={rainIntensityTier}
                autoCycleEnabled={autoTimeCycle}
                cityLightsScale={cityLightsScale}
                onSelectVisualLighting={handleSelectVisualLighting}
                onSelectTimePhase={handleSelectTimePhase}
                onCycleTimePhase={handleCycleLighting}
                onChangeTimeOfDayHours={handleChangeTimeOfDayHours}
                onSelectWeatherCondition={handleSelectWeatherCondition}
                onSelectRainIntensityTier={handleSelectRainIntensityTier}
                onToggleAutoCycle={handleToggleAutoTimeCycle}
                onChangeCityLightsScale={handleChangeCityLightsScale}
              />
            </div>
          </div>
        )}
        {qaDirectorAvailable && (
          <QaDirectorDrawer
            qaState={qaDirectorState}
            realGold={hud.gold}
            effectiveGold={effectiveGold}
            closenessStore={npcClosenessStore}
            lotRentalStore={lotRentalStore}
            telemetry={qaTelemetry}
            onUpdateQaState={handleQaUpdateState}
            onAddQaWalletCerbuck={(amount) =>
              setQaDirectorState((prev) => ({
                ...prev,
                enabled: true,
                qaBonusCerbuck: Math.max(0, prev.qaBonusCerbuck + amount),
              }))
            }
            onResetQaWalletBonus={() =>
              setQaDirectorState((prev) => ({ ...prev, qaBonusCerbuck: 0 }))
            }
            onRestoreOriginalSnapshot={handleQaRestoreOriginalSnapshot}
            onSetNpcClosenessPreset={handleQaSetNpcClosenessPreset}
            onSimulateNpcDecay={handleQaSimulateNpcDecay}
            onTeleportToNpc={(npcId) =>
              dispatchQaArenaCommand({ type: 'teleport_to_npc', npcId })
            }
            onSummonNpc={(npcId) =>
              dispatchQaArenaCommand({ type: 'summon_npc', npcId })
            }
            onTriggerNpcEmotion={(npcId, emotion) =>
              dispatchQaArenaCommand({ type: 'trigger_emotion', npcId, emotion })
            }
            onTriggerProactiveTopic={handleQaTriggerProactiveTopic}
            onTriggerGiftTest={handleQaTriggerGiftTest}
            onTriggerWalkTogether={(npcId) => {
              handleNpcWalkTogetherToggle(npcId, 'start_only');
            }}
            onTriggerPairPose={(npcId) => {
              handleNpcPairPoseTrigger(npcId);
            }}
            onTriggerRideTogether={(npcId) => {
              handleNpcRideTogetherToggle(npcId);
            }}
            onQaPlaceShopBuilding={handleQaPlaceShopBuilding}
            onQaSetShopLeasePreset={handleQaSetShopLeasePreset}
            onQaSetShopBillboardPreset={handleQaSetShopBillboardPreset}
            onQaTeleportToLot={handleQaTeleportToLot}
            onQaOpenLotRentalModal={handleQaOpenLotRentalModal}
            onQaResetShopsOverride={handleQaResetShopsOverride}
            onQaEnterApartment={(modelId, mode) =>
              dispatchQaArenaCommand({ type: 'enter_apartment', modelId, mode })
            }
            onQaExitApartment={() =>
              dispatchQaArenaCommand({ type: 'exit_apartment' })
            }
            onQaOpenApartmentsCatalog={() => {
              setWestPlazaInitialDept('apartments');
              setDistrictStorefrontMap(loadPersistedStorefrontCatalogMap());
              setActiveDistrictPlazaCatalog('WEST-PLAZA');
            }}
            activeCitizenJob={activeCitizenJob}
            dailyMissionsState={dailyMissionsState}
            onQaStartCitizenJobInstant={handleQaStartCitizenJobInstant}
            onQaTriggerCitizenJobCall={handleQaTriggerCitizenJobCall}
            onQaTeleportToJobObjective={handleQaTeleportToJobObjective}
            onQaAdvanceActiveJobStep={handleQaAdvanceActiveJobStep}
            onQaCancelActiveJob={() => {
              setActiveJobMinigame(null);
              handleCancelCitizenJob();
            }}
            onQaPreviewJobMinigame={handleQaPreviewJobMinigame}
            onQaMutateDailyMission={handleQaMutateDailyMission}
            onQaFocusMission={handleDailyMissionShortcutTravel}
            onQaOpenMissionsModal={() => setIsDailyMissionsModalOpen(true)}
            hanaTourPhase={hanaTourPhase}
            hanaTourStepIdx={hanaTourStepIdx}
            hideFloatingToggle={Boolean(
              isPreloadComplete &&
                gameState === 'playing' &&
                !isFullMapOverview &&
                !cityViewActive &&
                !isSelfieCameraOpen &&
                activeTeleportKioskModal === 'none' &&
                onboardingStep === 'completed' &&
                !tramRideCutsceneUi?.active &&
                !isInsidePrivateHouse,
            )}
            onQaSimulateNewPlayerTour={(phase) => {
              const acct = (hudRef.current.nearWalletId || playerUid || '').trim().toLowerCase();
              resetHanaOnboardingTourCompleted(acct);
              setQaDirectorState((prev) => ({ ...prev, drawerOpen: false }));
              if (phase === 'character_creator') {
                closeSmartphone();
                setHanaTourPhase('none');
                setHanaTourStepIdx(0);
                setTutorialStage('none');
                preparePlazaReturnForAuth();
                setIsCustomGuestNameEdited(false);
                setPlayerDisplayName('');
                setOnboardingStep('guest_character_select');
                return;
              }
              setOnboardingStep('completed');
              setGameState('playing');
              setHanaTourStepIdx(0);
              if (phase === 'smartphone') {
                setHanaTourPhase('smartphone');
                openSmartphoneApp('home');
              } else if (phase === 'bottom_dock') {
                closeSmartphone();
                setHanaTourPhase('bottom_dock');
              } else {
                closeSmartphone();
                setHanaTourPhase('welcome');
              }
            }}
            onQaStopOnboardingTour={() => {
              closeSmartphone();
              setHanaTourPhase('none');
              setHanaTourStepIdx(0);
            }}
            isFreeCameraPreviewActive={playMode === 'editor'}
            onToggleFreeCameraPreview={(active) => {
              if (active) {
                if (cityViewActive) {
                  setCityViewActive(false);
                  setCityViewSelectedLotId(null);
                }
                setQaDirectorState((prev) => ({ ...prev, drawerOpen: false }));
                handleSwitchPlayMode('editor');
              } else {
                handleSwitchPlayMode('sandbox');
              }
            }}
          />
        )}

      {/* Guest Tour Top-Center Pill (Auto-Rotating Control Hint + Sign In CTA; Logged-in players use frameless top-right hint) */}
      {isGuestTourMode &&
        gameState === 'playing' &&
        onboardingStep === 'completed' &&
        !isSelfieCameraOpen &&
        (() => {
          const isFloatingPinMenuActive = isPinTargetPopupOpen || isCafeRotaMenuExpanded;
          const hints = [
            'WASD / Click Ground · Move',
            'Press E · Interact · Tab · Choose',
            'Shift Sprint · Space Jump',
            'Drag · Rotate Camera',
          ];
          const activeHint = isFloatingPinMenuActive
            ? 'Tab · Choose Option · Press E · Select'
            : hints[controlHintIdx % hints.length];
          return (
            <div
              data-guest-city-tour-pill="true"
              data-control-hint-pill="true"
              className="fixed top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 shadow-lg text-white"
            >
              <span
                key={isFloatingPinMenuActive ? 'guest-pin-menu' : `guest-${controlHintIdx}`}
                className="text-[11px] font-medium text-white/85 tracking-wide whitespace-nowrap control-hint-fade"
              >
                {activeHint}
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  preparePlazaReturnForAuth();
                  setOnboardingStep('auth_choice');
                }}
                className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold tracking-wide cursor-pointer transition-colors"
              >
                Sign In
              </button>
            </div>
          );
        })()}

      {/* Guest Feature Lock Prompt Modal */}
      {isGuestTourMode && guestLockedPrompt && (
        <div
          data-guest-locked-prompt="true"
          className="fixed inset-0 z-[135] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 pointer-events-auto"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#121622] text-white border border-white/15 shadow-2xl p-6 space-y-4">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                City Tour · Guest Mode
              </span>
              <h3 className="text-base font-extrabold text-white">Sign In Required</h3>
              <p className="text-xs text-white/75 leading-relaxed">{guestLockedPrompt}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setGuestLockedPrompt(null);
                }}
                className="flex-1 py-2.5 px-4 rounded-full text-xs font-bold border border-white/20 text-white/85 hover:bg-white/10 cursor-pointer transition-colors"
              >
                Continue Tour
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setGuestLockedPrompt(null);
                  preparePlazaReturnForAuth();
                  setOnboardingStep('auth_choice');
                }}
                className="flex-1 py-2.5 px-4 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm cursor-pointer transition-colors"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Top-Layer Wallet Transaction Confirmation Modal (pops directly above Chat/Shop/Any Modal) */}
      {!isWalletModalVisible &&
        (() => {
          const activeTx = pendingWalletTxs.find((tx) => canConfirmPendingTx(tx, pendingTxNowMs));
          if (!activeTx) return null;
          const summary = formatPendingTxSummary(activeTx.request);
          return (
            <div
              className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
              data-global-wallet-tx-confirm="true"
            >
              <div className="w-full max-w-sm rounded-3xl bg-[#121622] text-white border border-white/15 shadow-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#14F195]">
                    Confirm Wallet Transaction
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-[#14F195]">
                    {summary.networkLabel}
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-white">{summary.actionLabel}</h3>
                  {summary.itemLabel && (
                    <p className="text-xs text-white/70">{summary.itemLabel}</p>
                  )}
                </div>
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3 space-y-1.5 text-xs">
                  {summary.amountLabel && (
                    <div className="flex items-center justify-between">
                      <span className="text-white/60">Amount</span>
                      <span className="font-bold text-emerald-300">{summary.amountLabel}</span>
                    </div>
                  )}
                  {summary.usdEstimateLabel && (
                    <div className="text-[10.5px] text-emerald-200/80 text-right">
                      {summary.usdEstimateLabel}
                    </div>
                  )}
                  {summary.solEstimateLabel && (
                    <div className="text-[10.5px] text-sky-200/85 text-right">
                      {summary.solEstimateLabel}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/60">To</span>
                    <span className="font-mono text-[11px] text-white/85 truncate">
                      {summary.recipientLabel}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-white/50 pt-1">{summary.feeNote}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleRejectPendingWalletTx(activeTx.id)}
                    className="flex-1 py-2.5 px-4 rounded-full text-xs font-bold border border-white/20 text-white/85 hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmPendingWalletTx(activeTx.id)}
                    className="flex-1 py-2.5 px-4 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm cursor-pointer transition-colors"
                  >
                    Confirm & Sign
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      {/* Live-Ops Announcement Banner, Maintenance Mode Overlay, and ?admin=1 Control Modal */}
      <CerriaAnnouncementBanner
        config={liveOpsConfig}
        dismissedText={dismissedAnnouncementText}
        onDismiss={(txt) => setDismissedAnnouncementText(txt)}
      />
      {!isLiveOpsAdminOpen && (
        <CerriaMaintenanceOverlay
          config={liveOpsConfig}
          isRetrying={isRetryingMaintenance}
          onRetry={() => {
            setIsRetryingMaintenance(true);
            void fetchLiveOpsConfig()
              .then((cfg) => setLiveOpsConfig(cfg))
              .finally(() => setIsRetryingMaintenance(false));
          }}
        />
      )}
      {isLiveOpsAdminOpen && (
        <LiveOpsAdminModal
          isOpen={isLiveOpsAdminOpen}
          config={liveOpsConfig}
          onConfigSaved={(next) => setLiveOpsConfig(next)}
          onClose={() => setIsLiveOpsAdminOpen(false)}
        />
      )}
    </main>
  );
}
