import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Bike,
  ChevronRight,
  Gift,
  HeartHandshake,
  Lock,
  MessageCircle,
  ShoppingBag,
  Square,
  User,
  X,
} from 'lucide-react';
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
}

const PORTRAIT_FRAME_GRADIENTS: Record<
  NonNullable<HudBottomAvatarDockProps['statusTone']>,
  string
> = {
  emerald: 'from-emerald-400/35 via-transparent to-emerald-500/85 border-emerald-300/45',
  sky: 'from-sky-400/35 via-transparent to-sky-500/85 border-sky-300/45',
  amber: 'from-amber-400/35 via-transparent to-amber-500/85 border-amber-300/45',
  rose: 'from-rose-400/35 via-transparent to-rose-500/85 border-rose-300/45',
  neutral: 'from-white/15 via-transparent to-slate-900/85 border-white/25',
};

const CORNER_BADGE_BG: Record<
  NonNullable<HudBottomAvatarDockProps['statusTone']>,
  string
> = {
  emerald: 'bg-emerald-400 text-slate-950',
  sky: 'bg-sky-400 text-slate-950',
  amber: 'bg-amber-300 text-slate-950',
  rose: 'bg-rose-400 text-slate-950',
  neutral: 'bg-white/90 text-slate-950',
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
  statusLabel,
  statusTone = 'emerald',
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

  const displayStatusLabel = targetEntity
    ? targetIsMerchant
      ? 'Merchant'
      : targetIsCitizen
        ? 'NPC'
        : targetEntity.distance > 0
          ? `${Math.max(1, Math.round(targetEntity.distance))}m`
          : 'Player'
    : statusLabel;

  const displayTone: NonNullable<HudBottomAvatarDockProps['statusTone']> = targetEntity
    ? targetIsMerchant
      ? 'amber'
      : 'sky'
    : statusTone;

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
        {/* Compact Avatar Portrait */}
        <div className="relative shrink-0">
          <button
            type="button"
            data-dock-portrait-btn="true"
            onClick={() => {
              soundEngine.playUiClick();
              if (targetEntity) {
                if (showTargetInteractionBar) {
                  onOpenTargetProfile?.(targetEntity);
                } else {
                  onToggleTargetInteraction?.();
                }
              } else {
                onOpenProfile();
              }
            }}
            title={
              targetEntity
                ? `${displayName} · Interactions`
                : `${displayName} · Open Profile`
            }
            className={`relative w-10 h-10 rounded-xl bg-[#111622]/86 border shadow-[0_8px_22px_rgba(0,0,0,0.45)] overflow-hidden cursor-pointer transition-transform active:scale-95 ${PORTRAIT_FRAME_GRADIENTS[displayTone]} ${
              showTargetInteractionBar ? 'ring-2 ring-white/60' : ''
            }`}
          >
            <img
              src={displayPortraitUrl}
              alt={displayName}
              draggable={false}
              className={`w-full h-full ${getDockPhotoCropClassName(displayPortraitUrl)}`}
            />
          </button>
          <span
            aria-hidden="true"
            data-dock-emblem-badge={hasTarget ? (targetIsMerchant ? 'merchant' : targetEntity?.roleBadge ?? 'target') : roleBadgeId}
            className="absolute -top-1 -left-1 pointer-events-none"
          >
            {hasTarget && targetIsCitizen ? (
              <span className={`w-4 h-4 rounded-full border border-[#0d1118] flex items-center justify-center shadow ${CORNER_BADGE_BG[displayTone]}`}>
                <User className="w-2.5 h-2.5 stroke-[2.4]" />
              </span>
            ) : (
              <RoleBadgeCircle
                roleId={hasTarget ? targetEntity?.roleBadge : roleBadgeId}
                isNpcMerchant={hasTarget && targetIsMerchant}
                size="xs"
              />
            )}
          </span>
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
            {!isNpcChatSessionActive && (
              <button
                type="button"
                data-target-action="close"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClearTargetEntity?.();
                }}
                aria-label="Back to own dock"
                className="w-6 h-6 rounded-full bg-white/10 text-white/80 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ) : (
          <div className="h-10 px-2 rounded-2xl bg-[#111622]/86 border border-white/22 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center gap-1.5 min-w-0">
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
              className="min-w-0 max-w-[78px] text-left cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-white truncate leading-tight">
                {displayName}
              </div>
              <div className="text-[9px] text-white/60 truncate leading-tight">
                {displayStatusLabel}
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
              title={equippedScooterKind ? 'Cannot open My Things while riding a scooter' : 'Open My Things'}
              aria-label="Open My Things"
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
          ? 'fixed z-[45] flex flex-col items-end gap-2 pointer-events-none select-none'
          : 'fixed bottom-3.5 left-1/2 -translate-x-1/2 z-[45] flex flex-col items-center gap-2 pointer-events-none select-none'
      }
    >
      {/* Main Constant-Width 2-Tier Hero Dock (Scaled slightly on Tablet) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`pointer-events-auto flex items-end gap-2 transition-all ${
          isTourHighlighted
            ? 'p-1.5 rounded-3xl ring-[3px] ring-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.65)]'
            : ''
        }`}
      >
        {/* Left: Portrait Card with top-left overlapping status badge */}
        <div className="relative shrink-0">
          <button
            type="button"
            data-dock-portrait-btn="true"
            onClick={() => {
              soundEngine.playUiClick();
              if (targetEntity) {
                if (showTargetInteractionBar) {
                  onOpenTargetProfile?.(targetEntity);
                } else {
                  onToggleTargetInteraction?.();
                }
              } else {
                onOpenProfile();
              }
            }}
            title={
              targetEntity
                ? showTargetInteractionBar
                  ? `${displayName} · View Profile`
                  : `${displayName} · Open Interactions`
                : `${displayName} · ${getAnyRoleBadgeSpec(roleBadgeId).label} · Click to open Profile`
            }
            className={`group relative ${
              isTabletDock ? 'w-[58px] h-[78px]' : 'w-[72px] h-[94px]'
            } rounded-2xl bg-[#111622]/86 border shadow-[0_12px_34px_rgba(0,0,0,0.48)] overflow-hidden cursor-pointer transition-all active:scale-95 ${PORTRAIT_FRAME_GRADIENTS[displayTone]} ${
              showTargetInteractionBar ? 'ring-2 ring-white/60' : ''
            }`}
          >
            <img
              src={displayPortraitUrl}
              alt={displayName}
              draggable={false}
              className={`w-full h-full ${getDockPhotoCropClassName(displayPortraitUrl)} transition-transform duration-300 group-hover:scale-105`}
            />
            <div
              aria-hidden="true"
              className={`absolute inset-0 bg-gradient-to-b ${PORTRAIT_FRAME_GRADIENTS[displayTone]} pointer-events-none`}
            />
            <span className="absolute bottom-1.5 inset-x-1 text-[10px] sm:text-[10.5px] font-semibold tracking-tight text-white text-center truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
              {displayStatusLabel}
            </span>
          </button>
          {/* Top-left overlapping circular role badge */}
          <span
            aria-hidden="true"
            data-dock-emblem-badge={hasTarget ? (targetIsMerchant ? 'merchant' : targetEntity?.roleBadge ?? 'target') : roleBadgeId}
            title={
              hasTarget
                ? targetIsMerchant
                  ? 'Merchant'
                  : getAnyRoleBadgeSpec(targetEntity?.roleBadge).label
                : getAnyRoleBadgeSpec(roleBadgeId).label
            }
            className="absolute -top-1.5 -left-1.5 pointer-events-none"
          >
            {hasTarget && targetIsCitizen ? (
              <span className={`w-5 h-5 rounded-full border-2 border-[#0d1118] flex items-center justify-center shadow-md ${CORNER_BADGE_BG[displayTone]}`}>
                <User className="w-3 h-3 stroke-[2.4]" />
              </span>
            ) : (
              <RoleBadgeCircle
                roleId={hasTarget ? targetEntity?.roleBadge : roleBadgeId}
                isNpcMerchant={hasTarget && targetIsMerchant}
                size="sm"
              />
            )}
          </span>
        </div>

        {/* Right: Constant-Width 2-Tier Frosted Glass Stack */}
        <div
          className={`flex flex-col gap-1.5 shrink-0 ${
            isTabletDock ? 'w-[228px]' : 'w-[252px]'
          }`}
        >
          {/* TOP TIER: Clean Character/Target Name Pill (flex-1) + Color-Coded Bag & Motor Switcher */}
          <div className="w-full h-[38px] flex items-center gap-1.5">
            {/* Pill 1: Clean Name Only (full room so name never truncates) */}
            <div
              data-dock-character-pill={hasTarget ? 'target' : 'self'}
              className={`flex-1 min-w-0 h-full px-3 rounded-2xl border shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex items-center justify-between gap-1.5 transition-all ${
                hasTarget
                  ? showTargetInteractionBar
                    ? 'bg-sky-500/25 border-sky-300/65 ring-1 ring-sky-300/40'
                    : 'bg-[#111622]/86 border-sky-300/45 hover:border-sky-300/75'
                  : 'bg-[#111622]/86 border-white/22 hover:border-white/32'
              }`}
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
                    className="flex-1 min-w-0 w-full h-full flex items-center text-left cursor-pointer"
                  >
                    <span className="block w-full text-[12px] font-semibold tracking-tight text-white truncate">
                      {displayName}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {canCycleTargetEntity && onCycleTargetEntity && !isNpcChatSessionActive && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          onCycleTargetEntity();
                        }}
                        title="Switch nearby character"
                        aria-label="Switch nearby character"
                        className="w-5 h-5 rounded-full bg-white/[0.1] hover:bg-white/[0.22] text-white/85 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(isTargetLocked || showTargetInteractionBar) && onClearTargetEntity && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          onClearTargetEntity();
                        }}
                        title="Back to own dock"
                        aria-label="Back to own dock"
                        className="w-5 h-5 rounded-full hover:bg-white/15 text-white/60 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenProfile();
                  }}
                  title={`${displayName} · Open Profile`}
                  className="flex-1 min-w-0 w-full h-full flex items-center text-left cursor-pointer"
                >
                  <span className="block w-full text-[12px] font-semibold tracking-tight text-white/95 truncate">
                    {displayName}
                  </span>
                </button>
              )}
            </div>

            {/* Pill 2: Vibrant Color-Coded Bag & Motor Mode Switcher (hidden in Guest City Tour mode) */}
            {!isGuestMode && (() => {
              const isModeSwitcherDisabled = isPairedModeActive || isNpcChatSessionActive;
              const disabledLabel = isNpcChatSessionActive
                ? 'Disabled during NPC chat'
                : 'Disabled during Paired Mode';
              return (
            <div
              data-dock-mode-switcher="true"
              data-dock-mode-switcher-disabled={isModeSwitcherDisabled ? 'true' : 'false'}
              className="shrink-0 h-full px-1.5 rounded-2xl bg-[#111622]/86 border border-white/22 shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex items-center gap-1.5"
            >
              <button
                type="button"
                data-dock-tab-bag="true"
                disabled={isModeSwitcherDisabled}
                aria-disabled={isModeSwitcherDisabled}
                onClick={() => handleSelectCategory('bag')}
                title={isModeSwitcherDisabled ? disabledLabel : 'Bag Quick Items'}
                aria-label="Bag Quick Items"
                aria-pressed={!isModeSwitcherDisabled && !showTargetInteractionBar && dockCategory === 'bag'}
                className={`relative w-7 h-7 rounded-xl flex items-center justify-center transition-all ${
                  isModeSwitcherDisabled
                    ? 'bg-white/[0.06] border border-white/10 text-white/30 opacity-45 saturate-0 cursor-not-allowed'
                    : !showTargetInteractionBar && dockCategory === 'bag'
                      ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white ring-1 ring-white/70 shadow-[0_3px_10px_rgba(16,185,129,0.48)] cursor-pointer active:scale-95'
                      : 'bg-emerald-500/22 hover:bg-emerald-500/38 border border-emerald-400/40 text-emerald-300 hover:text-emerald-100 cursor-pointer active:scale-95'
                }`}
              >
                <Backpack className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                {isFishingRodEquipped && !isModeSwitcherDisabled && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-lime-300 border border-[#0d1118]" />
                )}
              </button>

              <button
                type="button"
                data-dock-tab-scooter="true"
                disabled={isModeSwitcherDisabled}
                aria-disabled={isModeSwitcherDisabled}
                onClick={() => handleSelectCategory('scooter')}
                title={isModeSwitcherDisabled ? disabledLabel : 'Scooters & Rides'}
                aria-label="Scooters & Rides"
                aria-pressed={!isModeSwitcherDisabled && !showTargetInteractionBar && dockCategory === 'scooter'}
                className={`relative w-7 h-7 rounded-xl flex items-center justify-center transition-all ${
                  isModeSwitcherDisabled
                    ? 'bg-white/[0.06] border border-white/10 text-white/30 opacity-45 saturate-0 cursor-not-allowed'
                    : !showTargetInteractionBar && dockCategory === 'scooter'
                      ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white ring-1 ring-white/70 shadow-[0_3px_10px_rgba(245,158,11,0.48)] cursor-pointer active:scale-95'
                      : 'bg-amber-500/22 hover:bg-amber-500/38 border border-amber-400/40 text-amber-300 hover:text-amber-100 cursor-pointer active:scale-95'
                }`}
              >
                <Bike className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                {equippedScooterKind && !isModeSwitcherDisabled && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-lime-300 border border-[#0d1118]" />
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

              {/* Return to Quick Items (hidden during NPC chat since chat modal already has Close) */}
              {!isNpcChatSessionActive && (
                <div className="pl-2 border-l border-white/12 flex items-center">
                  <button
                    type="button"
                    data-target-action="close"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onToggleTargetInteraction?.();
                    }}
                    title="Back to Quick Items"
                    aria-label="Back to Quick Items"
                    className={`w-8 h-8 rounded-full bg-rose-500/25 hover:bg-rose-500/45 border border-rose-300/45 text-rose-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      tabSelectedActionId === 'close'
                        ? 'ring-[3px] ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)] scale-110 -translate-y-0.5'
                        : ''
                    }`}
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
                  </button>
                </div>
              )}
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
                          ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white ring-2 ring-white shadow-[0_4px_14px_rgba(16,185,129,0.55)]'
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

                {equippedScooterKind && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onToggleScooterKind(equippedScooterKind);
                    }}
                    title="Dismount Scooter"
                    aria-label="Dismount Scooter"
                    className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-500 to-red-600 hover:brightness-110 border border-rose-200/50 text-white shadow-[0_4px_12px_rgba(244,63,94,0.45)] flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              data-dock-bag-bar="true"
              className="w-full h-[52px] px-2.5 rounded-2xl bg-[#111622]/86 border border-white/22 shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                {/* 1. Quick Bag Item: Fishing Rod (Cyan-Sky Glossy Button) */}
                <button
                  type="button"
                  data-dock-quick-fishing-rod="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onToggleFishingRod();
                  }}
                  title={isFishingRodEquipped ? 'Unequip Fishing Rod' : 'Equip Fishing Rod'}
                  aria-label={isFishingRodEquipped ? 'Unequip Fishing Rod' : 'Equip Fishing Rod'}
                  aria-pressed={isFishingRodEquipped}
                  className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                    isFishingRodEquipped
                      ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white ring-2 ring-white shadow-[0_4px_14px_rgba(16,185,129,0.55)]'
                      : 'bg-gradient-to-br from-sky-400 to-blue-600 hover:brightness-110 border border-sky-200/50 text-white shadow-[0_4px_12px_rgba(56,189,248,0.42)]'
                  }`}
                >
                  <FishingRodIcon className="w-4 h-4" />
                  {isFishingRodEquipped && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 border-2 border-[#0d1118]" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
