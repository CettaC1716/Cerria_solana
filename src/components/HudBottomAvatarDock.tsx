import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Bike,
  ChevronRight,
  Compass,
  Disc,
  Gift,
  HeartHandshake,
  Lock,
  MessageCircle,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Square,
  User,
  X,
} from 'lucide-react';
import type {
  QuickHotbarItemDescriptor,
  QuickHotbarSlots,
} from '../lib/quickHotbarLoadout';
import { soundEngine } from '../game/audio';
import {
  URBAN_SCOOTER_CATALOG_ITEMS,
  type UrbanScooterKind,
} from '../game/cerriaUrbanScooterRules';
import {
  PROFILE_IDENTITY_UPDATED_EVENT,
  readStoredAvatarPhotoUrl,
  readStoredStatusCoverPhotoUrl,
} from './CharacterProfileModal';
import {
  resolveDefaultPlayerPhotoUrl,
  resolveNpcCitizenIdFromEntity,
  resolveNpcPhotoUrl,
  useNpcPortraitVersion,
} from '../game/npcPortraitRegistry';
import { RoleBadgeCircle } from './RoleBadgeCircle';
import {
  getAnyRoleBadgeSpec,
  readStoredRoleBadge,
  type AnyRoleBadgeId,
  type PlayerRoleBadgeId,
} from '../game/cerriaProfileIdentity';
import type { NearbyEntityUser } from './SocialChatModal';
import { useAdaptiveViewport } from '../lib/useAdaptiveViewport';
import { TogethernessDockIcon } from './TogethernessDockIcon';
import { resolveNpcId } from '../game/npcClosenessEngine';
import {
  TOGETHERNESS_ACTION_LABELS,
  type PendingDockChip,
} from '../game/npcTogethernessRegistry';
import { VerifiedCitizenBadge } from './CitizenPassportCardArtwork';

export interface HudBottomAvatarDockProps {
  playerDisplayName: string;
  characterGender: 'male' | 'female';
  statusLabel: string;
  statusTone?: 'emerald' | 'sky' | 'amber' | 'rose' | 'neutral';
  isFishingRodEquipped: boolean;
  equippedScooterKind: UrbanScooterKind | null;
  ownedScooterIds: readonly string[];
  isGuestMode?: boolean;
  canMountScooterOutdoors: boolean;
  targetEntity?: NearbyEntityUser | null;
  isTargetLocked?: boolean;
  isTargetInteractionOpen?: boolean;
  canCycleTargetEntity?: boolean;
  hasOwnedPairedAnimations?: boolean;
  isPairedModeActive?: boolean;
  isNpcChatSessionActive?: boolean;
  /** Highlight the dock softly when Hana's onboarding spotlight focuses on it. */
  isTourHighlighted?: boolean;
  /** Highlight the utility buttons (Smartphone portrait, Camera, Pose, Bag, Scooter) during onboarding tour. */
  isActionButtonsTourHighlighted?: boolean;
  /** Highlight specifically the lockscreen smartphone portrait button when introducing how to open the phone. */
  isSmartphonePortraitTourHighlighted?: boolean;
  /** Highlight the Bag and Scooter quick-access buttons on the dock when introducing My Things on the smartphone. */
  isMyThingsShortcutsTourHighlighted?: boolean;
  /** WS27: Live pending togetherness action chip negotiated in chat, rendered in this NPC's profile dock. */
  pendingTogethernessChip?: PendingDockChip | null;
  /** True on first appearance of this category so a one-time small label accompanies the icon. */
  showPendingChipLabel?: boolean;
  onTapPendingTogethernessChip?: () => void;
  onToggleTargetInteraction?: () => void;
  onClearTargetEntity?: () => void;
  onCycleTargetEntity?: () => void;
  onOpenTargetProfile?: (entity: NearbyEntityUser) => void;
  onWhisperTarget?: (entity: NearbyEntityUser) => void;
  onTalkMerchantTarget?: (entity: NearbyEntityUser) => void;
  onOpenMerchantCatalogTarget?: (entity: NearbyEntityUser) => void;
  onTalkCitizenTarget?: (entity: NearbyEntityUser) => void;
  onGiftTarget?: (entity: NearbyEntityUser) => void;
  onInteractTarget?: (entity: NearbyEntityUser) => void;
  isPlayerPillionActive?: boolean;
  onRideTogetherTarget?: (entity: NearbyEntityUser) => void;
  onOpenProfile: () => void;
  onOpenBag: () => void;
  onOpenScooterShowroom: () => void;
  onToggleFishingRod: () => void;
  onToggleScooterKind: (kind: UrbanScooterKind) => void;
  /** Independent vertical utility stack (Smartphone, Camera, Pose) on the left of the portrait */
  isQuickPoseOpen?: boolean;
  hasActiveQuickPose?: boolean;
  onToggleQuickPose?: () => void;
  isSelfieCameraOpen?: boolean;
  onOpenSelfieCamera?: () => void;
  isSmartphoneOpen?: boolean;
  isSocialChatModalOpen?: boolean;
  smartphoneBadgeCount?: number;
  hasUrgentSmartphoneBadge?: boolean;
  onToggleSmartphone?: () => void;
  /** 5-Slot Quick Hotbar Loadout synced with My Things */
  hotbarSlots?: QuickHotbarSlots;
  hotbarCatalog?: ReadonlyMap<string, QuickHotbarItemDescriptor>;
  onActivateHotbarItem?: (item: QuickHotbarItemDescriptor) => void;
  /** Verified badge unlocked when Solana Citizen Passport is minted */
  isSelfVerifiedCitizen?: boolean;
}

const ROLE_BADGE_NAME_PILL_CLASSES: Record<AnyRoleBadgeId, string> = {
  builder:
    'bg-[linear-gradient(120deg,#c86d19_0%,#d97b22_30%,#f2a94e_47%,#d4741c_72%,#b85d12_100%)] hover:brightness-105 border-amber-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(255,247,237,0.55)]',
  founder:
    'bg-[linear-gradient(120deg,#5b21b6_0%,#6d28d9_30%,#9f67ff_47%,#6925d1_72%,#4c1d95_100%)] hover:brightness-105 border-violet-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(245,243,255,0.55)]',
  artist:
    'bg-[linear-gradient(120deg,#be185d_0%,#db2777_30%,#f472b6_47%,#d1216f_72%,#9d174d_100%)] hover:brightness-105 border-pink-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(253,242,248,0.55)]',
  community:
    'bg-[linear-gradient(120deg,#047857_0%,#059669_30%,#34d399_47%,#058c62_72%,#065f46_100%)] hover:brightness-105 border-emerald-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(236,253,245,0.55)]',
  investor:
    'bg-[linear-gradient(120deg,#0a6db2_0%,#0e7ac4_30%,#369ee6_47%,#0c74bc_72%,#075996_100%)] hover:brightness-105 border-sky-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(224,242,254,0.55)]',
  merchant:
    'bg-[linear-gradient(120deg,#c5892b_0%,#d69936_30%,#ecc05b_47%,#cc8e2e_72%,#b27620_100%)] hover:brightness-105 border-amber-100/80 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(254,243,199,0.6)]',
  npc_citizen:
    'bg-[linear-gradient(120deg,#0277b5_0%,#0b87c7_30%,#38a8e6_47%,#087ebd_72%,#036299_100%)] hover:brightness-105 border-sky-200/75 shadow-[0_8px_20px_rgba(0,0,0,0.38),inset_0_1px_1px_rgba(224,242,254,0.55)]',
};

function cleanCharacterName(raw: string): string {
  return raw.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim();
}

function KickScooterIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M14.5 5h3" />
      <path d="M16 5l2 10.5" />
      <path d="M7.5 16.5h8.2l1.8-2.5" />
      <circle cx="5.5" cy="17.5" r="2.2" />
      <circle cx="18.5" cy="17.5" r="2.2" />
    </svg>
  );
}

function FishingRodIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Curved fishing rod shaft & grip */}
      <path d="M4 20Q10.5 9.5 18.5 4.5" />
      {/* Spinning reel */}
      <circle cx="8.8" cy="16.8" r="2" />
      {/* Hanging line & J-hook */}
      <path d="M18.5 4.5V15a2.5 2.5 0 0 1-5 0v-1" strokeWidth="1.8" />
    </svg>
  );
}

/**
 * 3D Tactile App Icon: Camera Lens with Red/Green Indicator LEDs & Specular Flare
 * Transparent 3D asset floating inside the MacBook translucent glassmorphism grid tile.
 */
function Dock3DCameraIcon({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/camera-3d-lens-transparent.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain p-[1.5px] select-none pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.42)]`}
    />
  );
}

/**
 * 3D Clay-Shaded App Icon: Unisex Pose Figurine (Gender-neutral 3D clay character
 * in seated lotus Namaste pose on a 3D mat, inside the MacBook glassmorphism grid tile).
 */
function Dock3DPoseIcon({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/pose-3d-unisex-transparent.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain p-[1.5px] select-none pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.42)]`}
    />
  );
}

/**
 * 3D Clay-Shaded App Icon: Backpack / Bag Quick Items (Warm Amber-Orange 3D Clay Backpack
 * with transparent background inside the MacBook glassmorphism grid tile).
 */
function Dock3DBagIcon({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/bag-3d-transparent.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain p-[1.5px] select-none pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.42)]`}
    />
  );
}

/**
 * 3D Clay-Shaded App Icon: Electric Scooter (Isometric Pearl-White & Deep-Navy 3D Scooter
 * with transparent background inside the MacBook glassmorphism grid tile).
 */
function Dock3DVehicleIcon({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/electric-scooter-3d-icon-png-download-12174467_270ac143.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain p-[1.5px] select-none pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.42)]`}
    />
  );
}

function getDockPhotoCropClassName(url: string): string {
  if (url.includes('#crop=top')) {
    return 'object-cover object-top scale-110';
  }
  if (url.includes('#crop=upper')) {
    return 'object-cover object-[center_22%] scale-125';
  }
  if (url.includes('#crop=center')) {
    return 'object-cover object-center scale-110';
  }
  if (url.startsWith('data:image/')) {
    return 'object-cover object-center';
  }
  return 'object-cover object-top';
}

function resolveEntityPortraitUrl(entity: NearbyEntityUser): string {
  const npcCitizenId = resolveNpcCitizenIdFromEntity(entity);
  if (npcCitizenId) {
    return resolveNpcPhotoUrl(npcCitizenId, 'avatar');
  }
  const lower = cleanCharacterName(entity.name).toLowerCase();
  const isFemale =
    entity.gender === 'female' ||
    lower.includes('hana') ||
    lower.includes('nadia') ||
    lower.includes('mira') ||
    lower.includes('tari');
  return resolveDefaultPlayerPhotoUrl(isFemale ? 'female' : 'male', 'avatar');
}

function isEntityMerchant(entity: NearbyEntityUser): boolean {
  return Boolean(
    entity.isMerchant ||
      entity.id === 'npc_hana' ||
      entity.id === 'npc_cafe' ||
      entity.id === 'npc_kai' ||
      entity.id === 'npc_beach' ||
      entity.id === 'city_plaza_nadia' ||
      entity.id === 'npc_nadia',
  );
}

function getMerchantCatalogMeta(entity: NearbyEntityUser): {
  kind: 'west_plaza' | 'central_plaza' | 'harbor_market';
  label: string;
  gradientClassName: string;
  desktopBorderShadowClassName: string;
} | null {
  if (!isEntityMerchant(entity)) return null;
  if (
    entity.id === 'city_plaza_nadia' ||
    entity.id === 'npc_nadia' ||
    entity.merchantLocation === 'central_plaza'
  ) {
    return {
      kind: 'central_plaza',
      label: 'Open Central Plaza Catalog',
      gradientClassName: 'from-amber-400 to-orange-500',
      desktopBorderShadowClassName:
        'border-amber-200/55 shadow-[0_4px_12px_rgba(245,158,11,0.42)]',
    };
  }
  if (
    entity.id === 'npc_kai' ||
    entity.id === 'npc_beach' ||
    entity.merchantLocation === 'beach_house'
  ) {
    return {
      kind: 'harbor_market',
      label: 'Open Harbor Catalog',
      gradientClassName: 'from-amber-400 to-orange-500',
      desktopBorderShadowClassName:
        'border-amber-200/55 shadow-[0_4px_12px_rgba(245,158,11,0.42)]',
    };
  }
  return {
    kind: 'west_plaza',
    label: 'Open West Plaza Catalog',
    gradientClassName: 'from-rose-400 to-pink-600',
    desktopBorderShadowClassName:
      'border-rose-200/55 shadow-[0_4px_12px_rgba(244,63,94,0.42)]',
  };
}

/**
 * Constant-proportion 2-Tier Modular Bottom-Center Hero Dock:
 * - Left: Portrait card (switches dynamically to nearby/selected Player or NPC) with top-left corner emblem/status badge
 * - Right (fixed w-[252px] constant geometry across all modes):
 *   - Top Tier: Clean Character/Target Name Pill (flex-1) + Color-Coded Bag & Motor Switcher Pill
 *   - Bottom Tier: Color-Coded Icon-Only Quick Action Buttons (Bag / Scooters / Target Interactions)
 */
export const HudBottomAvatarDock: React.FC<HudBottomAvatarDockProps> = ({
  playerDisplayName,
  characterGender,
  statusLabel: _statusLabel,
  statusTone: _statusTone = 'emerald',
  isFishingRodEquipped,
  equippedScooterKind,
  ownedScooterIds,
  isGuestMode = false,
  canMountScooterOutdoors,
  targetEntity = null,
  isTargetLocked = false,
  isTargetInteractionOpen = false,
  canCycleTargetEntity = false,
  hasOwnedPairedAnimations = false,
  isPairedModeActive = false,
  isNpcChatSessionActive = false,
  isTourHighlighted = false,
  isActionButtonsTourHighlighted = false,
  isSmartphonePortraitTourHighlighted = false,
  isMyThingsShortcutsTourHighlighted = false,
  pendingTogethernessChip = null,
  showPendingChipLabel = false,
  onTapPendingTogethernessChip,
  onToggleTargetInteraction,
  onClearTargetEntity,
  onCycleTargetEntity,
  onOpenTargetProfile,
  onWhisperTarget,
  onTalkMerchantTarget,
  onOpenMerchantCatalogTarget,
  onTalkCitizenTarget,
  onGiftTarget,
  onInteractTarget,
  isPlayerPillionActive = false,
  onRideTogetherTarget,
  onOpenProfile,
  onOpenBag,
  onOpenScooterShowroom,
  onToggleFishingRod,
  onToggleScooterKind,
  isQuickPoseOpen = false,
  hasActiveQuickPose = false,
  onToggleQuickPose,
  isSelfieCameraOpen = false,
  onOpenSelfieCamera,
  isSmartphoneOpen = false,
  isSocialChatModalOpen = false,
  smartphoneBadgeCount = 0,
  hasUrgentSmartphoneBadge = false,
  onToggleSmartphone,
  hotbarSlots,
  hotbarCatalog,
  onActivateHotbarItem,
  isSelfVerifiedCitizen = false,
}) => {
  useNpcPortraitVersion();
  const [dockCategory, setDockCategory] = useState<'bag' | 'scooter'>('bag');
  const [customCoverUrl, setCustomCoverUrl] = useState<string>(
    () => readStoredAvatarPhotoUrl() || readStoredStatusCoverPhotoUrl(),
  );
  const [roleBadgeId, setRoleBadgeId] = useState<PlayerRoleBadgeId>(() =>
    readStoredRoleBadge(),
  );

  useEffect(() => {
    const syncProfileIdentity = () => {
      setCustomCoverUrl(readStoredAvatarPhotoUrl() || readStoredStatusCoverPhotoUrl());
      setRoleBadgeId(readStoredRoleBadge());
    };
    window.addEventListener(PROFILE_IDENTITY_UPDATED_EVENT, syncProfileIdentity);
    window.addEventListener('storage', syncProfileIdentity);
    return () => {
      window.removeEventListener(PROFILE_IDENTITY_UPDATED_EVENT, syncProfileIdentity);
      window.removeEventListener('storage', syncProfileIdentity);
    };
  }, []);

  const hasTarget = Boolean(targetEntity);
  const matchingPendingChip: PendingDockChip | null =
    targetEntity &&
    targetEntity.isNpc &&
    pendingTogethernessChip &&
    resolveNpcId(String(targetEntity.id)) === pendingTogethernessChip.npcId
      ? pendingTogethernessChip
      : null;
  const showTargetInteractionBar = Boolean(
    targetEntity &&
      (isTargetInteractionOpen || isPairedModeActive || Boolean(matchingPendingChip)),
  );
  const targetBarRef = useRef<HTMLDivElement | null>(null);
  const [tabSelectedActionId, setTabSelectedActionId] = useState<string | null>(null);
  const [tabSelectedActionTitle, setTabSelectedActionTitle] = useState<string | null>(null);
  const tabSelectedActionIdRef = useRef<string | null>(null);
  tabSelectedActionIdRef.current = tabSelectedActionId;

  useEffect(() => {
    setTabSelectedActionId(null);
    setTabSelectedActionTitle(null);
    tabSelectedActionIdRef.current = null;
  }, [showTargetInteractionBar, isNpcChatSessionActive, targetEntity?.id]);

  useEffect(() => {
    if (!showTargetInteractionBar || !targetEntity) return;

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.getAttribute('data-social-chat-input') === 'true') {
        tabSelectedActionIdRef.current = null;
        setTabSelectedActionId(null);
        setTabSelectedActionTitle(null);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Do not intercept if floating 3D pin menu is open
      if (document.querySelector('[data-pin-anchored-menu="true"]')) return;

      const barEl = targetBarRef.current;
      if (!barEl) return;
      const buttons = Array.from(
        barEl.querySelectorAll<HTMLButtonElement>('button[data-target-action]'),
      );
      if (buttons.length === 0) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const isChatInputFocused = activeEl?.getAttribute('data-social-chat-input') === 'true';
      const isOtherInputFocused =
        !isChatInputFocused &&
        Boolean(
          activeEl &&
            (activeEl.tagName === 'INPUT' ||
              activeEl.tagName === 'TEXTAREA' ||
              activeEl.isContentEditable),
        );
      if (isOtherInputFocused) return;

      if (e.code === 'Tab' && (isNpcChatSessionActive || tabSelectedActionIdRef.current !== null)) {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playUiClick();

        const currIdx = tabSelectedActionIdRef.current
          ? buttons.findIndex(
              (b) => b.getAttribute('data-target-action') === tabSelectedActionIdRef.current,
            )
          : -1;

        if (!e.shiftKey) {
          if (currIdx === -1) {
            if (isChatInputFocused) activeEl?.blur();
            const firstBtn = buttons[0];
            const nextId = firstBtn.getAttribute('data-target-action');
            tabSelectedActionIdRef.current = nextId;
            setTabSelectedActionId(nextId);
            setTabSelectedActionTitle(firstBtn.getAttribute('title') || firstBtn.getAttribute('aria-label'));
          } else if (currIdx + 1 < buttons.length) {
            const nextBtn = buttons[currIdx + 1];
            const nextId = nextBtn.getAttribute('data-target-action');
            tabSelectedActionIdRef.current = nextId;
            setTabSelectedActionId(nextId);
            setTabSelectedActionTitle(nextBtn.getAttribute('title') || nextBtn.getAttribute('aria-label'));
          } else {
            // Reached end of dock buttons -> loop back to chat input during NPC chat
            tabSelectedActionIdRef.current = null;
            setTabSelectedActionId(null);
            setTabSelectedActionTitle(null);
            const chatInput = document.querySelector<HTMLInputElement>(
              '[data-social-chat-input="true"]',
            );
            chatInput?.focus();
          }
        } else {
          if (currIdx === -1) {
            if (isChatInputFocused) activeEl?.blur();
            const lastBtn = buttons[buttons.length - 1];
            const nextId = lastBtn.getAttribute('data-target-action');
            tabSelectedActionIdRef.current = nextId;
            setTabSelectedActionId(nextId);
            setTabSelectedActionTitle(lastBtn.getAttribute('title') || lastBtn.getAttribute('aria-label'));
          } else if (currIdx - 1 >= 0) {
            const prevBtn = buttons[currIdx - 1];
            const nextId = prevBtn.getAttribute('data-target-action');
            tabSelectedActionIdRef.current = nextId;
            setTabSelectedActionId(nextId);
            setTabSelectedActionTitle(prevBtn.getAttribute('title') || prevBtn.getAttribute('aria-label'));
          } else {
            tabSelectedActionIdRef.current = null;
            setTabSelectedActionId(null);
            setTabSelectedActionTitle(null);
            const chatInput = document.querySelector<HTMLInputElement>(
              '[data-social-chat-input="true"]',
            );
            chatInput?.focus();
          }
        }
        return;
      }

      if (
        tabSelectedActionIdRef.current !== null &&
        !isChatInputFocused &&
        (e.code === 'Enter' || (e.code === 'KeyE' && !e.repeat))
      ) {
        e.preventDefault();
        e.stopPropagation();
        const activeBtn = buttons.find(
          (b) => b.getAttribute('data-target-action') === tabSelectedActionIdRef.current,
        );
        if (activeBtn) {
          activeBtn.click();
        }
      }
    };

    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showTargetInteractionBar, targetEntity, isNpcChatSessionActive]);

  const defaultSelfPortraitUrl = resolveDefaultPlayerPhotoUrl(characterGender, 'avatar');
  const selfPortraitUrl = customCoverUrl || defaultSelfPortraitUrl;

  const targetCleanName = targetEntity ? cleanCharacterName(targetEntity.name) : '';
  const targetIsMerchant = targetEntity ? isEntityMerchant(targetEntity) : false;
  const targetMerchantCatalogMeta = targetEntity ? getMerchantCatalogMeta(targetEntity) : null;
  const targetIsCitizen = Boolean(targetEntity && targetEntity.isNpc && !targetIsMerchant);
  const targetIsRealPlayer = Boolean(
    targetEntity &&
      !targetEntity.isNpc &&
      !targetEntity.isSelf &&
      !targetCleanName.toUpperCase().startsWith('BUDDY #'),
  );

  const displayPortraitUrl = targetEntity
    ? resolveEntityPortraitUrl(targetEntity)
    : selfPortraitUrl;

  const displayName = targetEntity
    ? targetCleanName || 'Citizen'
    : playerDisplayName || 'Buddy';

  const activeBadgeSpec = hasTarget
    ? getAnyRoleBadgeSpec(targetEntity?.roleBadge, targetIsMerchant, targetIsCitizen)
    : getAnyRoleBadgeSpec(roleBadgeId);

  const handleSelectCategory = (cat: 'bag' | 'scooter') => {
    if (isPairedModeActive) return;
    soundEngine.playUiClick();
    if (showTargetInteractionBar) {
      onToggleTargetInteraction?.();
    }
    setDockCategory(cat);
  };

  const handleWhisperOrTalk = () => {
    if (!targetEntity) return;
    soundEngine.playUiClick();
    if (targetIsMerchant) {
      onTalkMerchantTarget?.(targetEntity);
    } else if (targetIsCitizen) {
      onTalkCitizenTarget?.(targetEntity);
    } else if (targetIsRealPlayer) {
      onWhisperTarget?.(targetEntity);
    } else {
      onOpenTargetProfile?.(targetEntity);
    }
  };

  const adaptive = useAdaptiveViewport();
  const isPhoneDock = adaptive.isPhone || adaptive.isCompactHeight;
  const isTabletDock = !isPhoneDock && (adaptive.isTablet || adaptive.width < 1024);

  if (isPhoneDock) {
    const ownedFirstScooter = URBAN_SCOOTER_CATALOG_ITEMS.find((s) =>
      ownedScooterIds.includes(s.id),
    );
    return (
      <div
        data-hud-avatar-dock="true"
        data-hud-avatar-dock-variant="phone"
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          top: 'calc(2.1rem + var(--safe-top))',
          left: 'max(0.75rem, var(--safe-left))',
          maxWidth: 'calc(100vw - 148px)',
        }}
        className="fixed z-[45] flex items-center gap-1.5 pointer-events-auto select-none"
      >
        {/* Compact Avatar Portrait (Smartphone Lockscreen Frame) */}
        <div className="relative shrink-0">
          <button
            type="button"
            data-dock-portrait-btn="true"
            data-open-social-chat-btn={!targetEntity ? 'true' : undefined}
            data-open-smartphone-btn={!targetEntity ? 'true' : undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.playUiClick();
              if (targetEntity) {
                if (showTargetInteractionBar) {
                  onOpenTargetProfile?.(targetEntity);
                } else {
                  onToggleTargetInteraction?.();
                }
              } else if (onToggleSmartphone) {
                onToggleSmartphone();
              } else {
                onOpenProfile();
              }
            }}
            title={
              targetEntity
                ? `${displayName} · Interactions`
                : isSocialChatModalOpen
                  ? 'Close Messages'
                  : isSmartphoneOpen
                    ? 'Close Smartphone'
                    : 'Open Cerria Smartphone (Messages, Map, Missions & Apps)'
            }
            className={`relative w-10 h-11 rounded-[8px] p-[1.5px] bg-[#0c1018] border-[1.5px] border-white/35 shadow-[0_8px_22px_rgba(0,0,0,0.5)] overflow-hidden cursor-pointer outline-none focus:outline-none focus-visible:outline-none transition-transform active:scale-95 ${
              isSmartphonePortraitTourHighlighted || isActionButtonsTourHighlighted
                ? 'ring-[3px] ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.85)]'
                : ''
            }`}
          >
            <div className="relative w-full h-full rounded-[6.5px] overflow-hidden">
              <img
                src={displayPortraitUrl}
                alt={displayName}
                draggable={false}
                className={`w-full h-full ${getDockPhotoCropClassName(displayPortraitUrl)}`}
              />
              {/* Mini Dynamic Island Notch (self smartphone only) */}
              {!targetEntity && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 left-1/2 -translate-x-1/2 w-3.5 h-1 rounded-full bg-black/85 pointer-events-none"
                />
              )}
            </div>
          </button>
          <span
            aria-hidden="true"
            data-dock-emblem-badge={
              hasTarget
                ? targetIsMerchant
                  ? 'merchant'
                  : targetIsCitizen
                    ? 'npc_citizen'
                    : (targetEntity?.roleBadge ?? 'target')
                : roleBadgeId
            }
            className="absolute -top-1 -left-1 pointer-events-none"
          >
            <RoleBadgeCircle
              roleId={hasTarget ? targetEntity?.roleBadge : roleBadgeId}
              isNpcMerchant={hasTarget && targetIsMerchant}
              isNpcCitizen={hasTarget && targetIsCitizen}
              size="xs"
            />
          </span>
          {!targetEntity && smartphoneBadgeCount > 0 && (
            <span
              data-chat-unread-private-badge="true"
              className={`absolute -top-1 -right-1 min-w-[14px] h-[14px] px-1 rounded-full text-[8.5px] font-bold flex items-center justify-center border border-[#0d1118] pointer-events-none ${
                hasUrgentSmartphoneBadge
                  ? 'bg-rose-500 text-white'
                  : 'bg-sky-400 text-slate-950'
              }`}
            >
              {smartphoneBadgeCount}
            </span>
          )}
        </div>

        {/* Compact Single-Row Quick Actions Pill */}
        {showTargetInteractionBar && targetEntity ? (
          <div
            data-dock-target-interaction-bar="true"
            className="h-10 px-2 rounded-2xl bg-[#111622]/86 border border-sky-300/40 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              data-target-action="profile"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenTargetProfile?.(targetEntity);
              }}
              aria-label={`View ${displayName} Profile`}
              className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <User className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
            <button
              type="button"
              data-target-action="whisper"
              onClick={handleWhisperOrTalk}
              aria-label={targetIsRealPlayer ? `Whisper ${displayName}` : `Talk to ${displayName}`}
              className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-green-600 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <MessageCircle className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
            {targetMerchantCatalogMeta && onOpenMerchantCatalogTarget && (
              <button
                type="button"
                data-target-action="merchant_catalog"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenMerchantCatalogTarget(targetEntity);
                }}
                title={targetMerchantCatalogMeta.label}
                aria-label={targetMerchantCatalogMeta.label}
                className={`w-7 h-7 rounded-full bg-gradient-to-br ${targetMerchantCatalogMeta.gradientClassName} text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95`}
              >
                <ShoppingBag className="w-3.5 h-3.5 stroke-[2.2]" />
              </button>
            )}
            {(targetIsRealPlayer || isNpcChatSessionActive) && (
              <button
                type="button"
                data-target-action="gift"
                onClick={() => {
                  soundEngine.playUiClick();
                  onGiftTarget?.(targetEntity);
                }}
                aria-label={`Send Gift to ${displayName}`}
                className="w-7 h-7 rounded-full bg-gradient-to-br from-pink-400 to-rose-600 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                <Gift className="w-3.5 h-3.5 stroke-[2.2]" />
              </button>
            )}
            {(targetIsRealPlayer || isNpcChatSessionActive) &&
              hasOwnedPairedAnimations &&
              onInteractTarget && (
                <button
                  type="button"
                  data-target-action="paired"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onInteractTarget(targetEntity);
                  }}
                  aria-label={`Paired Interact with ${displayName}`}
                  className="w-7 h-7 rounded-full bg-gradient-to-br from-fuchsia-400 to-purple-600 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
                >
                  <HeartHandshake className="w-3.5 h-3.5 stroke-[2.2]" />
                </button>
              )}
            {targetIsRealPlayer &&
              !isGuestMode &&
              canMountScooterOutdoors &&
              onRideTogetherTarget &&
              (isPlayerPillionActive ||
                (equippedScooterKind === 'electric_scooter_bike' && !targetEntity.scooterKind) ||
                (!equippedScooterKind && targetEntity.scooterKind === 'electric_scooter_bike')) && (
                <button
                  type="button"
                  data-target-action="ride_pillion"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onRideTogetherTarget(targetEntity);
                  }}
                  aria-label={
                    isPlayerPillionActive
                      ? 'Dismount ride'
                      : equippedScooterKind === 'electric_scooter_bike'
                        ? `Invite ${displayName} to ride`
                        : `Hop on ${displayName}'s bike`
                  }
                  className={`w-7 h-7 rounded-full text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95 ${
                    isPlayerPillionActive
                      ? 'bg-gradient-to-br from-rose-400 to-red-600'
                      : 'bg-gradient-to-br from-amber-400 to-orange-600'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5 stroke-[2.2]" />
                </button>
              )}
            {matchingPendingChip && onTapPendingTogethernessChip && (
              <button
                type="button"
                data-target-action="togetherness_chip"
                data-npc-dock-chip={matchingPendingChip.category}
                onClick={() => {
                  soundEngine.playUiClick();
                  onTapPendingTogethernessChip();
                }}
                aria-label={TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                title={TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                className={`h-7 ${
                  showPendingChipLabel ? 'px-2 gap-1' : 'w-7'
                } rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white border border-emerald-200/70 shadow-[0_0_12px_rgba(16,185,129,0.55)] ring-1 ring-emerald-200/60 flex items-center justify-center shrink-0 cursor-pointer active:scale-95`}
              >
                <TogethernessDockIcon kind={matchingPendingChip.category} className="w-3.5 h-3.5 shrink-0" />
                {showPendingChipLabel && (
                  <span className="text-[9.5px] font-semibold whitespace-nowrap">
                    {TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                  </span>
                )}
              </button>
            )}
          </div>
        ) : (
          <div
            data-dock-character-pill={hasTarget ? 'target' : 'self'}
            className={`h-10 px-2 rounded-2xl border flex items-center gap-1.5 min-w-0 transition-all ${ROLE_BADGE_NAME_PILL_CLASSES[activeBadgeSpec.id]}`}
          >
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                if (targetEntity) {
                  onToggleTargetInteraction?.();
                } else {
                  onOpenProfile();
                }
              }}
              className="min-w-0 max-w-[84px] text-center cursor-pointer"
            >
              <div className="flex items-center justify-center gap-1 min-w-0">
                <span className="text-[11.5px] font-bold text-white text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] truncate leading-tight">
                  {displayName}
                </span>
                {!hasTarget && isSelfVerifiedCitizen && <VerifiedCitizenBadge size="xs" />}
              </div>
            </button>

            <span className="w-px h-5 bg-white/15 shrink-0" aria-hidden="true" />

            <button
              type="button"
              data-dock-quick-fishing-rod="true"
              onClick={() => {
                soundEngine.playUiClick();
                onToggleFishingRod();
              }}
              aria-label={isFishingRodEquipped ? 'Unequip Fishing Rod' : 'Equip Fishing Rod'}
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all ${
                isFishingRodEquipped
                  ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white ring-1 ring-white'
                  : 'bg-sky-500/35 border border-sky-300/40 text-sky-100'
              }`}
            >
              <FishingRodIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-dock-tab-scooter="true"
              onClick={() => {
                soundEngine.playUiClick();
                if (equippedScooterKind) {
                  onToggleScooterKind(equippedScooterKind);
                } else if (ownedFirstScooter && canMountScooterOutdoors) {
                  onToggleScooterKind(ownedFirstScooter.kind);
                } else {
                  onOpenScooterShowroom();
                }
              }}
              aria-label="Scooters & Rides"
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all ${
                equippedScooterKind
                  ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white ring-1 ring-white'
                  : 'bg-amber-500/30 border border-amber-300/40 text-amber-100'
              }`}
            >
              <Bike className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>

            <button
              type="button"
              disabled={Boolean(equippedScooterKind)}
              onClick={() => {
                if (equippedScooterKind) return;
                soundEngine.playUiClick();
                onOpenBag();
              }}
              title={equippedScooterKind ? 'Cannot open Backpack while riding a scooter' : 'Open Backpack'}
              aria-label="Open Backpack"
              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                equippedScooterKind
                  ? 'bg-slate-700/40 border-slate-600/40 text-slate-500 opacity-40 cursor-not-allowed pointer-events-none'
                  : 'bg-emerald-500/30 border-emerald-300/40 text-emerald-100 cursor-pointer active:scale-95'
              }`}
            >
              <Backpack className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
          </div>
        )}
      </div>
    );
  }

  const isAnyTourSpotlight =
    isTourHighlighted ||
    isActionButtonsTourHighlighted ||
    isSmartphonePortraitTourHighlighted ||
    isMyThingsShortcutsTourHighlighted;

  return (
    <div
      data-hud-avatar-dock="true"
      data-hud-avatar-dock-variant={isTabletDock ? 'tablet' : 'desktop'}
      style={
        isTabletDock
          ? {
              bottom: 'max(0.75rem, var(--safe-bottom))',
              right: 'max(1rem, var(--safe-right))',
            }
          : undefined
      }
      className={
        isTabletDock
          ? `fixed ${isAnyTourSpotlight ? 'z-[80]' : 'z-[45]'} flex flex-col items-end gap-2 pointer-events-none select-none`
          : `fixed bottom-3.5 left-1/2 -translate-x-1/2 ${isAnyTourSpotlight ? 'z-[80]' : 'z-[45]'} flex flex-col items-center gap-2 pointer-events-none select-none`
      }
    >
      {/* Main Constant-Width 2-Tier Hero Dock (Scaled slightly on Tablet) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`pointer-events-auto flex items-end gap-2 transition-all duration-300 ${
          isTourHighlighted
            ? 'p-1.5 rounded-3xl ring-[3px] ring-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.65)]'
            : ''
        }`}
      >
        {/* Left: Locked-Smartphone Portrait Card (Opens Smartphone OS when self, or Target Interactions when targeting) */}
        <div
          className={`relative shrink-0 transition-all duration-300 ${
            isSmartphonePortraitTourHighlighted
              ? '-translate-y-3.5 scale-[1.16] z-30'
              : isActionButtonsTourHighlighted
                ? '-translate-y-1.5 scale-[1.06] z-20'
                : ''
          }`}
        >
          <button
            type="button"
            data-dock-portrait-btn="true"
            data-open-social-chat-btn={!targetEntity ? 'true' : undefined}
            data-open-smartphone-btn={!targetEntity ? 'true' : undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.playUiClick();
              if (targetEntity) {
                if (showTargetInteractionBar) {
                  onOpenTargetProfile?.(targetEntity);
                } else {
                  onToggleTargetInteraction?.();
                }
              } else if (onToggleSmartphone) {
                onToggleSmartphone();
              } else {
                onOpenProfile();
              }
            }}
            title={
              targetEntity
                ? showTargetInteractionBar
                  ? `${displayName} · View Profile`
                  : `${displayName} · Open Interactions`
                : isSocialChatModalOpen
                  ? 'Close Messages'
                  : isSmartphoneOpen
                    ? 'Close Smartphone'
                    : 'Open Cerria Smartphone (Messages, Map, Missions & Apps)'
            }
            aria-label={
              targetEntity
                ? `${displayName} Interactions`
                : 'Open Cerria Smartphone'
            }
            className={`group relative ${
              isTabletDock ? 'w-[58px] h-[78px] rounded-[8.5px]' : 'w-[72px] h-[94px] rounded-[10px]'
            } p-[2px] bg-[#0b0e16] border-[1.5px] border-white/38 hover:border-white/65 shadow-[0_12px_34px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.28)] overflow-hidden cursor-pointer outline-none focus:outline-none focus-visible:outline-none transition-all active:scale-95 ${
              isSmartphonePortraitTourHighlighted
                ? 'ring-[3.5px] ring-amber-300 border-amber-200 shadow-[0_20px_48px_rgba(251,191,36,0.75),0_0_24px_rgba(251,191,36,0.92)]'
                : isActionButtonsTourHighlighted
                  ? 'ring-[3px] ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.88)]'
                  : ''
            }`}
          >
            {/* Inner Smartphone Screen Viewport */}
            <div
              className={`relative w-full h-full ${
                isTabletDock ? 'rounded-[6.5px]' : 'rounded-[8px]'
              } overflow-hidden bg-[#111622]`}
            >
              <img
                src={displayPortraitUrl}
                alt={displayName}
                draggable={false}
                className={`w-full h-full ${getDockPhotoCropClassName(displayPortraitUrl)} transition-transform duration-300 group-hover:scale-105`}
              />

              {/* Top Locked-Phone Bezel Bar: Dynamic Island Notch + Tiny Signal/Battery Accent (Self Smartphone Only; NPC/Other Player is pure photo) */}
              {!targetEntity && (
                <div
                  aria-hidden="true"
                  className="absolute top-1 inset-x-1.5 flex items-center justify-between pointer-events-none"
                >
                  <span className="w-2.5" />
                  <span
                    className={`${
                      isTabletDock ? 'w-4 h-[3.5px]' : 'w-5 h-[4px]'
                    } rounded-full bg-black/90 border border-white/15 shadow-sm`}
                  />
                  <span className="flex items-center gap-[1.5px] opacity-85">
                    <span className="w-[2px] h-[3.5px] rounded-[0.5px] bg-white/90" />
                    <span className="w-[4.5px] h-[3.5px] rounded-[1px] border border-white/90 bg-white/75" />
                  </span>
                </div>
              )}

              {/* Bottom Locked-Screen Glass Pill (Self only when smartphone is closed; pure photo with no pill/text for NPC or other players) */}
              {!targetEntity && !isSmartphoneOpen && (
                <div
                  aria-hidden="true"
                  className="absolute bottom-2 inset-x-1 flex items-center justify-center pointer-events-none"
                >
                  <span className="relative macos-glass-tile max-w-full px-2.5 py-[2.5px] rounded-full flex items-center justify-center">
                    <Lock className="w-2.5 h-2.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] shrink-0 stroke-[2.4]" />
                  </span>
                </div>
              )}

              {/* Thin iOS Home Bar Indicator (Self Smartphone Only) */}
              {!targetEntity && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-[2.5px] left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-white/75 pointer-events-none"
                />
              )}
            </div>
          </button>

          {/* Top-left overlapping circular role badge */}
          <span
            aria-hidden="true"
            data-dock-emblem-badge={
              hasTarget
                ? targetIsMerchant
                  ? 'merchant'
                  : targetIsCitizen
                    ? 'npc_citizen'
                    : (targetEntity?.roleBadge ?? 'target')
                : roleBadgeId
            }
            title={
              hasTarget
                ? getAnyRoleBadgeSpec(
                    targetEntity?.roleBadge,
                    targetIsMerchant,
                    targetIsCitizen,
                  ).label
                : getAnyRoleBadgeSpec(roleBadgeId).label
            }
            className="absolute -top-1.5 -left-1.5 pointer-events-none z-10"
          >
            <RoleBadgeCircle
              roleId={hasTarget ? targetEntity?.roleBadge : roleBadgeId}
              isNpcMerchant={hasTarget && targetIsMerchant}
              isNpcCitizen={hasTarget && targetIsCitizen}
              size="sm"
            />
          </span>

          {/* Top-right unread notification badge on Smartphone Portrait Card */}
          {!targetEntity && smartphoneBadgeCount > 0 && (
            <span
              data-chat-unread-private-badge="true"
              className={`absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9.5px] font-bold flex items-center justify-center border-2 border-[#0d1118] shadow-md pointer-events-none z-10 ${
                hasUrgentSmartphoneBadge
                  ? 'bg-rose-500 text-white'
                  : 'bg-sky-400 text-slate-950'
              }`}
            >
              {smartphoneBadgeCount}
            </span>
          )}

          {/* Onboarding spotlight callout pointing directly to the Smartphone Lockscreen Portrait button */}
          {!targetEntity && (isSmartphonePortraitTourHighlighted || isActionButtonsTourHighlighted) && (
            <span
              aria-hidden="true"
              data-dock-smartphone-tour-callout="true"
              className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-[0_6px_16px_rgba(251,191,36,0.65)] border border-white/80 pointer-events-none z-30 flex items-center gap-1"
            >
              <span>{isSmartphonePortraitTourHighlighted ? 'Tap Phone' : 'Phone'}</span>
            </span>
          )}
        </div>

        {/* Right: Constant-Width 2-Tier Frosted Glass Stack (dimmed during dedicated Smartphone Portrait spotlight so the phone card dominates) */}
        <div
          className={`flex flex-col gap-1.5 shrink-0 transition-all duration-300 ${
            isTabletDock ? 'w-[228px]' : 'w-[252px]'
          } ${
            isSmartphonePortraitTourHighlighted
              ? 'opacity-30 saturate-50 scale-[0.96] pointer-events-none'
              : ''
          }`}
        >
          {/* TOP TIER: Name Capsule (flex-1, opens Profile) + 4 Independent 3D Tactile App Icons (No outer capsules!) */}
          <div className="w-full h-[38px] flex items-center gap-1">
            {/* Capsule 1: Character/Target Name Pill (flex-1, clicks open Profile; solid metallic sheen matches active role badge) */}
            <div
              data-dock-character-pill={hasTarget ? 'target' : 'self'}
              data-dock-badge-color={activeBadgeSpec.id}
              className={`flex-1 min-w-0 h-full px-3 rounded-2xl border flex items-center justify-between gap-1 transition-all ${ROLE_BADGE_NAME_PILL_CLASSES[activeBadgeSpec.id]}`}
            >
              {targetEntity ? (
                <>
                  <button
                    type="button"
                    data-dock-target-toggle="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onToggleTargetInteraction?.();
                    }}
                    title={
                      showTargetInteractionBar
                        ? `Close ${displayName} interactions`
                        : `Interact with ${displayName}`
                    }
                    aria-expanded={showTargetInteractionBar}
                    className="flex-1 min-w-0 w-full h-full flex items-center justify-center text-center cursor-pointer"
                  >
                    <span className="block w-full text-[11.5px] font-bold tracking-tight text-white text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] truncate">
                      {displayName}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {canCycleTargetEntity && onCycleTargetEntity && !isNpcChatSessionActive ? (
                      <button
                        type="button"
                        data-dock-cycle-target-btn="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          onCycleTargetEntity();
                        }}
                        title="Switch nearby character"
                        aria-label="Switch nearby character"
                        className="w-5 h-5 rounded-full bg-white/[0.16] hover:bg-white/[0.28] text-white/95 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5 stroke-[2.4]" />
                      </button>
                    ) : (
                      (isTargetLocked || showTargetInteractionBar) &&
                      onClearTargetEntity && (
                        <button
                          type="button"
                          data-dock-clear-target-btn="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playUiClick();
                            onClearTargetEntity();
                          }}
                          title="Back to own dock"
                          aria-label="Back to own dock"
                          className="w-5 h-5 rounded-full hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  data-dock-open-profile-pill="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenProfile();
                  }}
                  title={`${displayName} · Click to open Character Profile`}
                  className="flex-1 min-w-0 w-full h-full flex items-center justify-center gap-1 text-center cursor-pointer group"
                >
                  <span className="min-w-0 truncate text-[11.5px] font-bold tracking-tight text-white group-hover:text-white text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                    {displayName}
                  </span>
                  {isSelfVerifiedCitizen && <VerifiedCitizenBadge size="xs" />}
                </button>
              )}
            </div>

            {/* Independent 3D Clay Icons in MacBook Translucent Glassmorphism Grid Tiles */}
            {!isNpcChatSessionActive && onOpenSelfieCamera && (
              <button
                type="button"
                data-dock-quick-selfie-camera="true"
                data-active={isSelfieCameraOpen ? 'true' : 'false'}
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenSelfieCamera();
                }}
                title={isPairedModeActive ? 'Take Photo Together' : 'City Selfie Camera'}
                aria-label="City Selfie Camera"
                aria-pressed={isSelfieCameraOpen}
                className={`macos-glass-tile relative ${
                  isTabletDock ? 'w-7 h-7' : 'w-8 h-8'
                } rounded-[10px] shrink-0 flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                  isActionButtonsTourHighlighted
                    ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                    : ''
                }`}
              >
                <Dock3DCameraIcon />
                {isSelfieCameraOpen && (
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff]" />
                )}
              </button>
            )}

            {!isNpcChatSessionActive && onToggleQuickPose && (
              <button
                type="button"
                data-quick-pose-btn="true"
                data-social-emote-toggle="true"
                data-active={isQuickPoseOpen || hasActiveQuickPose ? 'true' : 'false'}
                onClick={() => {
                  soundEngine.playUiClick();
                  onToggleQuickPose();
                }}
                title="Pose, Dance & Emotes"
                aria-label="Pose, Dance & Emotes"
                aria-expanded={isQuickPoseOpen}
                className={`macos-glass-tile relative ${
                  isTabletDock ? 'w-7 h-7' : 'w-8 h-8'
                } rounded-[10px] shrink-0 flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                  isActionButtonsTourHighlighted
                    ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                    : ''
                }`}
              >
                <Dock3DPoseIcon />
                {(isQuickPoseOpen || hasActiveQuickPose) && (
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff]" />
                )}
              </button>
            )}

            {/* Independent 3D Clay Icons in MacBook Translucent Glassmorphism Grid Tiles (Bag & Vehicle) */}
            {!isGuestMode && (() => {
              const isModeSwitcherDisabled = isPairedModeActive || isNpcChatSessionActive;
              const disabledLabel = isNpcChatSessionActive
                ? 'Disabled during NPC chat'
                : 'Disabled during Paired Mode';
              const isBagActive = !isModeSwitcherDisabled && !showTargetInteractionBar && dockCategory === 'bag';
              const isScooterActive = !isModeSwitcherDisabled && !showTargetInteractionBar && dockCategory === 'scooter';
              return (
                <div
                  data-dock-mode-switcher="true"
                  data-dock-mode-switcher-disabled={isModeSwitcherDisabled ? 'true' : 'false'}
                  className="relative shrink-0 flex items-center gap-1"
                >
                  {isMyThingsShortcutsTourHighlighted && (
                    <span
                      aria-hidden="true"
                      data-dock-my-things-shortcuts-callout="true"
                      className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[9px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-[0_6px_16px_rgba(251,191,36,0.65)] border border-white/80 pointer-events-none z-30"
                    >
                      Quick Access
                    </span>
                  )}
                  <button
                    type="button"
                    data-dock-tab-bag="true"
                    data-active={isBagActive ? 'true' : 'false'}
                    disabled={isModeSwitcherDisabled}
                    aria-disabled={isModeSwitcherDisabled}
                    onClick={() => handleSelectCategory('bag')}
                    title={isModeSwitcherDisabled ? disabledLabel : 'Bag Quick Items'}
                    aria-label="Bag Quick Items"
                    aria-pressed={isBagActive}
                    className={`macos-glass-tile relative ${
                      isTabletDock ? 'w-7 h-7' : 'w-8 h-8'
                    } rounded-[10px] shrink-0 flex items-center justify-center transition-all ${
                      isModeSwitcherDisabled
                        ? 'opacity-40 saturate-0 cursor-not-allowed'
                        : 'cursor-pointer active:scale-95'
                    } ${
                      isMyThingsShortcutsTourHighlighted
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.88)] -translate-y-1 scale-110 z-20'
                        : isActionButtonsTourHighlighted
                          ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                          : ''
                    }`}
                  >
                    <Dock3DBagIcon />
                    {isBagActive && (
                      <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff]" />
                    )}
                    {isFishingRodEquipped && !isModeSwitcherDisabled && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 border-2 border-[#0d1118]" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-dock-tab-scooter="true"
                    data-active={isScooterActive ? 'true' : 'false'}
                    disabled={isModeSwitcherDisabled}
                    aria-disabled={isModeSwitcherDisabled}
                    onClick={() => handleSelectCategory('scooter')}
                    title={isModeSwitcherDisabled ? disabledLabel : 'Scooters & Rides'}
                    aria-label="Scooters & Rides"
                    aria-pressed={isScooterActive}
                    className={`macos-glass-tile relative ${
                      isTabletDock ? 'w-7 h-7' : 'w-8 h-8'
                    } rounded-[10px] shrink-0 flex items-center justify-center transition-all ${
                      isModeSwitcherDisabled
                        ? 'opacity-40 saturate-0 cursor-not-allowed'
                        : 'cursor-pointer active:scale-95'
                    } ${
                      isMyThingsShortcutsTourHighlighted
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.88)] -translate-y-1 scale-110 z-20'
                        : isActionButtonsTourHighlighted
                          ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                          : ''
                    }`}
                  >
                    <Dock3DVehicleIcon />
                    {isScooterActive && (
                      <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff]" />
                    )}
                    {equippedScooterKind && !isModeSwitcherDisabled && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 border-2 border-[#0d1118]" />
                    )}
                  </button>
                </div>
              );
            })()}
          </div>

          {/* BOTTOM TIER: Constant-Width (w-full = 252px) Color-Coded Icon-Only Quick Bar */}
          {showTargetInteractionBar && targetEntity ? (
            <div
              ref={targetBarRef}
              data-dock-target-interaction-bar="true"
              className="relative w-full h-[52px] px-2.5 rounded-2xl bg-[#111622]/86 border border-sky-300/35 shadow-[0_10px_30px_rgba(0,0,0,0.48)] flex items-center justify-between gap-1.5"
            >
              {tabSelectedActionTitle && (
                <div
                  data-dock-tab-tooltip="true"
                  className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-slate-950/92 border border-amber-300/75 text-amber-200 text-[10.5px] font-semibold whitespace-nowrap shadow-lg pointer-events-none"
                >
                  {tabSelectedActionTitle} · Enter / E
                </div>
              )}
              <div className="flex items-center gap-2">
                {/* 1. View Profile (Sky-Blue Glossy Button) */}
                <button
                  type="button"
                  data-target-action="profile"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenTargetProfile?.(targetEntity);
                  }}
                  title={`View ${displayName} Profile`}
                  aria-label={`View ${displayName} Profile`}
                  className={`w-9 h-9 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 hover:brightness-110 border border-sky-200/50 text-white shadow-[0_4px_12px_rgba(56,189,248,0.4)] flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                    tabSelectedActionId === 'profile'
                      ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                      : ''
                  }`}
                >
                  <User className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                </button>

                {/* 2. Whisper / Talk (Emerald Glossy Button — hidden while already in NPC chat session) */}
                {!isNpcChatSessionActive && (
                  <button
                    type="button"
                    data-target-action="whisper"
                    onClick={handleWhisperOrTalk}
                    title={
                      targetIsRealPlayer
                        ? `Whisper ${displayName}`
                        : `Talk to ${displayName}`
                    }
                    aria-label={
                      targetIsRealPlayer
                        ? `Whisper ${displayName}`
                        : `Talk to ${displayName}`
                    }
                    className={`w-9 h-9 rounded-full bg-gradient-to-br from-emerald-400 to-green-600 hover:brightness-110 border border-emerald-200/50 text-white shadow-[0_4px_12px_rgba(16,185,129,0.4)] flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      tabSelectedActionId === 'whisper'
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                        : ''
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                  </button>
                )}

                {/* 2b. Open Merchant Catalog (Rose/Amber Glossy Button — shown whenever targeting a Merchant) */}
                {targetMerchantCatalogMeta && onOpenMerchantCatalogTarget && (
                  <button
                    type="button"
                    data-target-action="merchant_catalog"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenMerchantCatalogTarget(targetEntity);
                    }}
                    title={targetMerchantCatalogMeta.label}
                    aria-label={targetMerchantCatalogMeta.label}
                    className={`w-9 h-9 rounded-full bg-gradient-to-br ${targetMerchantCatalogMeta.gradientClassName} hover:brightness-110 border ${targetMerchantCatalogMeta.desktopBorderShadowClassName} text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      tabSelectedActionId === 'merchant_catalog'
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                        : ''
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                  </button>
                )}

                {/* 3. Send Gift (Pink-Rose Glossy Button — human players or inside NPC chat session only) */}
                {(targetIsRealPlayer || isNpcChatSessionActive) && (
                  <button
                    type="button"
                    data-target-action="gift"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onGiftTarget?.(targetEntity);
                    }}
                    title={`Send Gift to ${displayName}`}
                    aria-label={`Send Gift to ${displayName}`}
                    className={`w-9 h-9 rounded-full bg-gradient-to-br from-pink-400 to-rose-600 hover:brightness-110 border border-pink-200/50 text-white shadow-[0_4px_12px_rgba(244,63,94,0.4)] flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      tabSelectedActionId === 'gift'
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                        : ''
                    }`}
                  >
                    <Gift className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                  </button>
                )}

                {/* 4. Paired Pose / Interact (Violet Glossy Button — human players or inside NPC chat session only) */}
                {(targetIsRealPlayer || isNpcChatSessionActive) &&
                  hasOwnedPairedAnimations &&
                  onInteractTarget && (
                    <button
                      type="button"
                      data-target-action="paired"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onInteractTarget(targetEntity);
                      }}
                      title={`Paired Interact with ${displayName}`}
                      aria-label={`Paired Interact with ${displayName}`}
                      className={`w-9 h-9 rounded-full bg-gradient-to-br from-fuchsia-400 to-purple-600 hover:brightness-110 border border-fuchsia-200/50 text-white shadow-[0_4px_12px_rgba(192,38,211,0.4)] flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                        tabSelectedActionId === 'paired'
                          ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                          : ''
                      }`}
                    >
                      <HeartHandshake className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    </button>
                  )}

                {/* 4b. Multiplayer Electric Scooter Bike Pillion Ride (Invite Passenger / Hop On / Dismount) */}
                {targetIsRealPlayer &&
                  !isGuestMode &&
                  canMountScooterOutdoors &&
                  onRideTogetherTarget &&
                  (isPlayerPillionActive ||
                    (equippedScooterKind === 'electric_scooter_bike' &&
                      !targetEntity.scooterKind) ||
                    (!equippedScooterKind &&
                      targetEntity.scooterKind === 'electric_scooter_bike')) && (
                    <button
                      type="button"
                      data-target-action="ride_pillion"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onRideTogetherTarget(targetEntity);
                      }}
                      title={
                        isPlayerPillionActive
                          ? 'Dismount Ride'
                          : equippedScooterKind === 'electric_scooter_bike'
                            ? `Invite ${displayName} to Ride Together`
                            : `Hop on ${displayName}'s Electric Scooter Bike`
                      }
                      aria-label={
                        isPlayerPillionActive
                          ? 'Dismount Ride'
                          : equippedScooterKind === 'electric_scooter_bike'
                            ? `Invite ${displayName} to Ride Together`
                            : `Hop on ${displayName}'s Electric Scooter Bike`
                      }
                      className={`w-9 h-9 rounded-full hover:brightness-110 border text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                        isPlayerPillionActive
                          ? 'bg-gradient-to-br from-rose-400 to-red-600 border-rose-200/50 shadow-[0_4px_12px_rgba(244,63,94,0.45)]'
                          : 'bg-gradient-to-br from-amber-400 to-orange-600 border-amber-200/55 shadow-[0_4px_12px_rgba(245,158,11,0.45)]'
                      } ${
                        tabSelectedActionId === 'ride_pillion'
                          ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                          : ''
                      }`}
                    >
                      <Bike className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    </button>
                  )}

                {/* 5. WS27: Pending Togetherness Action Chip (negotiated in chat, lives in NPC profile dock) */}
                {matchingPendingChip && onTapPendingTogethernessChip && (
                  <button
                    type="button"
                    data-target-action="togetherness_chip"
                    data-npc-dock-chip={matchingPendingChip.category}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onTapPendingTogethernessChip();
                    }}
                    title={TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                    aria-label={TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                    className={`h-9 ${
                      showPendingChipLabel ? 'px-2.5 gap-1.5' : 'w-9'
                    } rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 hover:brightness-110 border border-emerald-200/75 text-white shadow-[0_0_16px_rgba(16,185,129,0.55)] ring-1 ring-emerald-200/60 flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer ${
                      tabSelectedActionId === 'togetherness_chip'
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                        : ''
                    }`}
                  >
                    <TogethernessDockIcon kind={matchingPendingChip.category} className="w-4 h-4 shrink-0" />
                    {showPendingChipLabel && (
                      <span className="text-[10px] font-semibold whitespace-nowrap">
                        {TOGETHERNESS_ACTION_LABELS[matchingPendingChip.category]}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          ) : isGuestMode ? null : dockCategory === 'scooter' ? (
            <div
              data-dock-scooter-bar="true"
              className="w-full h-[52px] px-2.5 rounded-2xl bg-[#111622]/86 border border-white/22 shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                {URBAN_SCOOTER_CATALOG_ITEMS.filter((scooter) =>
                  ownedScooterIds.includes(scooter.id),
                ).map((scooter) => {
                  const isOwned = true;
                  const isRiding = equippedScooterKind === scooter.kind;
                  const isElectric = scooter.kind === 'electric_scooter_bike';
                  return (
                    <button
                      key={scooter.id}
                      type="button"
                      data-dock-quick-scooter={scooter.kind}
                      onClick={() => {
                        soundEngine.playUiClick();
                        if (isOwned) {
                          if (isRiding || canMountScooterOutdoors) {
                            onToggleScooterKind(scooter.kind);
                          } else {
                            onOpenScooterShowroom();
                          }
                        } else {
                          onOpenScooterShowroom();
                        }
                      }}
                      title={
                        isRiding
                          ? `Dismount ${scooter.name}`
                          : isOwned
                            ? canMountScooterOutdoors
                              ? `Ride ${scooter.name}`
                              : `${scooter.name} (Step outside to ride)`
                            : `${scooter.name} (View in Showroom)`
                      }
                      aria-label={scooter.name}
                      className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                        isRiding
                          ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white ring-2 ring-white/90 shadow-[0_4px_14px_rgba(16,185,129,0.55)]'
                          : isOwned
                            ? isElectric
                              ? 'bg-gradient-to-br from-amber-400 to-orange-600 hover:brightness-110 border border-amber-200/50 text-white shadow-[0_4px_12px_rgba(245,158,11,0.4)]'
                              : 'bg-gradient-to-br from-violet-400 to-indigo-600 hover:brightness-110 border border-violet-200/50 text-white shadow-[0_4px_12px_rgba(139,92,246,0.4)]'
                            : isElectric
                              ? 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/35 text-amber-200/75 hover:text-amber-100'
                              : 'bg-violet-500/20 hover:bg-violet-500/35 border border-violet-300/35 text-violet-200/75 hover:text-violet-100'
                      }`}
                    >
                      {isElectric ? (
                        <Bike className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                      ) : (
                        <KickScooterIcon className="w-4 h-4" />
                      )}
                      {!isOwned && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#0d1118] border border-white/30 flex items-center justify-center">
                          <Lock className="w-2 h-2 text-amber-200" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {equippedScooterKind && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onToggleScooterKind(equippedScooterKind);
                  }}
                  title="Dismount Scooter"
                  aria-label="Dismount Scooter"
                  className="ml-auto shrink-0 w-9 h-9 rounded-full bg-gradient-to-br from-rose-500 to-red-600 hover:brightness-110 border border-rose-200/50 text-white shadow-[0_4px_12px_rgba(244,63,94,0.45)] flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <div
              data-dock-bag-bar="true"
              className={`w-full h-[52px] rounded-2xl bg-[#111622]/86 border border-white/22 shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center ${
                isTabletDock ? 'px-2 gap-1.5' : 'px-2.5 gap-2'
              }`}
            >
              {(hotbarSlots ?? ['tool:fishing_rod', null, null, null, null]).map((slotId, idx) => {
                const descriptor =
                  slotId && hotbarCatalog
                    ? hotbarCatalog.get(slotId) ?? null
                    : slotId === 'tool:fishing_rod'
                      ? {
                          id: 'tool:fishing_rod',
                          kind: 'fishing_rod' as const,
                          label: 'Fishing Rod',
                          shortLabel: 'Rod',
                        }
                      : null;

                if (!descriptor) return null;

                const isRodKind =
                  descriptor.kind === 'fishing_rod' ||
                  (descriptor.kind === 'fishing_gear' &&
                    Boolean(descriptor.gearId?.includes('rod')));
                const isScooterKind = descriptor.kind === 'scooter';
                const isActive = isRodKind
                  ? isFishingRodEquipped
                  : isScooterKind
                    ? equippedScooterKind === descriptor.scooterKind
                    : false;

                const toneClasses = isActive
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white ring-2 ring-white/90 shadow-[0_4px_14px_rgba(16,185,129,0.55)]'
                  : descriptor.kind === 'fishing_rod'
                    ? 'bg-gradient-to-br from-sky-400 to-blue-600 hover:brightness-110 border border-sky-200/45 text-white shadow-[0_4px_12px_rgba(56,189,248,0.38)]'
                    : descriptor.kind === 'scooter'
                      ? descriptor.scooterKind === 'electric_scooter_bike'
                        ? 'bg-gradient-to-br from-amber-400 to-orange-600 hover:brightness-110 border border-amber-200/45 text-white shadow-[0_4px_12px_rgba(245,158,11,0.38)]'
                        : 'bg-gradient-to-br from-violet-400 to-indigo-600 hover:brightness-110 border border-violet-200/45 text-white shadow-[0_4px_12px_rgba(139,92,246,0.38)]'
                      : descriptor.kind === 'gift'
                        ? 'bg-gradient-to-br from-pink-400 to-rose-600 hover:brightness-110 border border-pink-200/45 text-white shadow-[0_4px_12px_rgba(244,63,94,0.38)]'
                        : 'bg-gradient-to-br from-cyan-400 to-teal-600 hover:brightness-110 border border-cyan-200/45 text-white shadow-[0_4px_12px_rgba(6,182,212,0.35)]';

                return (
                  <button
                    key={`slot-${idx}-${descriptor.id}`}
                    type="button"
                    data-dock-hotbar-slot={idx + 1}
                    data-dock-quick-fishing-rod={
                      descriptor.id === 'tool:fishing_rod' ? 'true' : undefined
                    }
                    onClick={() => {
                      soundEngine.playUiClick();
                      if (onActivateHotbarItem) {
                        onActivateHotbarItem(descriptor);
                      } else if (isRodKind) {
                        onToggleFishingRod();
                      } else if (descriptor.scooterKind) {
                        onToggleScooterKind(descriptor.scooterKind);
                      } else {
                        onOpenBag();
                      }
                    }}
                    title={`${descriptor.label}${isActive ? ' (Active)' : ''}`}
                    aria-label={descriptor.label}
                    aria-pressed={isActive}
                    className={`relative w-9 h-9 rounded-full shrink-0 flex items-center justify-center transition-all active:scale-95 cursor-pointer ${toneClasses}`}
                  >
                    {isRodKind ? (
                      <FishingRodIcon className="w-4 h-4" />
                    ) : descriptor.kind === 'scooter' ? (
                      descriptor.scooterKind === 'electric_scooter_bike' ? (
                        <Bike className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                      ) : (
                        <KickScooterIcon className="w-4 h-4" />
                      )
                    ) : descriptor.kind === 'gift' ? (
                      <Gift className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    ) : descriptor.gearId?.includes('cooler') ? (
                      <Snowflake className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    ) : descriptor.gearId?.includes('sonar') ? (
                      <Compass className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    ) : descriptor.gearId?.includes('reel') ? (
                      <Disc className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    )}

                    {isActive && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 border-2 border-[#0d1118]" />
                    )}
                    {!isActive && (descriptor.qty ?? 1) > 1 && (
                      <span className="absolute -bottom-0.5 -right-0.5 px-1 rounded-full bg-slate-950/90 border border-white/25 text-[8px] font-mono font-bold text-white leading-tight">
                        {descriptor.qty}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
