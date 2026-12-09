import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Award,
  Ban,
  Bike,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  Fish,
  Flame,
  Gift,
  Globe,
  Heart,
  Home,
  MessageCircle,
  RotateCcw,
  Shield,
  Shirt,
  Smile,
  Sparkles,
  Star,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { NearbyEntityUser } from './SocialChatModal';
import { RoleBadgeCircle } from './RoleBadgeCircle';
import {
  buildProfileAssetTiles,
  shouldShowProfileAssetTiles,
  type ProfileAssetTileId,
} from './myThingsRules';
import { soundEngine } from '../game/audio';
import { CERRIA_CITY_NAME } from '../lib/cerriaBrand';
import { checkUsernameAvailabilityInSupabase } from '../lib/supabaseClient';
import {
  MIN_USERNAME_LENGTH,
  MAX_USERNAME_LENGTH,
  sanitizeUsernameDraft,
  validateUsernameFormat,
} from '../lib/usernameRules';
import {
  DEFAULT_PLAYER_ROLE_BADGE,
  PLAYER_ROLE_BADGES,
  STATUS_PRESET_OPTIONS,
  formatProfileLinkDisplay,
  getAnyRoleBadgeSpec,
  normalizeProfileLinkHref,
  readStoredProfileIdentity,
  sanitizeLinkInput,
  sanitizeProjectName,
  writeStoredProfileIdentity,
  type PlayerProfileIdentity,
  type PlayerRoleBadgeId,
} from '../game/cerriaProfileIdentity';
import {
  canSendPrivateMessageTo,
  DEFAULT_PLAYER_PRIVACY_SETTINGS,
  isPlayerBlocked,
  PRIVACY_SETTINGS_UPDATED_EVENT,
  readStoredPrivacySettings,
  type PlayerPrivacySettings,
} from '../game/cerriaPrivacySettings';
import {
  canShowAddFriendAction,
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  hasPendingOutgoingFriendRequest,
  isFollowingPlayer,
  isFriendWith,
  readStoredSocialGraph,
  SOCIAL_GRAPH_UPDATED_EVENT,
  type PlayerSocialGraph,
} from '../game/cerriaSocialGraph';
import {
  isLegacyRemovedAvatarUrl,
  resolveDefaultPlayerPhotoUrl,
  resolveNpcCitizenIdFromEntity,
  resolveNpcPhotoUrl,
  useNpcPortraitVersion,
} from '../game/npcPortraitRegistry';
import { getCitizenProfile, type CitizenProfile } from '../game/cerriaCitizenRoles';
import { ensureAllNpcPersonasRegistered } from '../game/personas';
import { getNpcPersona, type NpcScheduleSlot } from '../game/npcPersonaRegistry';
import { getCityLifeAnchor } from '../game/npcTogetherness';
import { VerifiedCitizenBadge } from './CitizenPassportCardArtwork';

export interface StatusFeedPost {
  id: string;
  text: string;
  mood?: string;
  photoUrl?: string;
  createdAtMs: number;
  likes: number;
  likedBySelf?: boolean;
}

export type ProfileEmblemIconId =
  | 'smile'
  | 'sparkles'
  | 'crown'
  | 'flame'
  | 'heart'
  | 'zap'
  | 'star'
  | 'shield';

export const PROFILE_EMBLEM_ICONS: ReadonlyArray<{
  id: ProfileEmblemIconId;
  label: string;
}> = [
  { id: 'smile', label: 'Smile' },
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'crown', label: 'Crown' },
  { id: 'flame', label: 'Flame' },
  { id: 'heart', label: 'Heart' },
  { id: 'zap', label: 'Zap' },
  { id: 'star', label: 'Star' },
  { id: 'shield', label: 'Shield' },
];

export function renderProfileEmblemIcon(
  iconId: ProfileEmblemIconId | string | undefined,
  className = 'w-3 h-3 stroke-[2.4]',
): React.ReactNode {
  switch (iconId) {
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'crown':
      return <Crown className={className} aria-hidden="true" />;
    case 'flame':
      return <Flame className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'star':
      return <Star className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'award':
      return <Award className={className} aria-hidden="true" />;
    case 'smile':
    default:
      return <Smile className={className} aria-hidden="true" />;
  }
}

export const STATUS_PHOTO_STORAGE_KEY = 'bb_player_status_photo_v1';
export const AVATAR_PHOTO_STORAGE_KEY = 'bb_player_avatar_photo_v1';
export const STATUS_CAPTION_STORAGE_KEY = 'bb_player_status_caption_v1';
export const STATUS_FEED_STORAGE_KEY = 'bb_player_status_feed_v1';
export const PROFILE_IDENTITY_UPDATED_EVENT = 'bb-profile-identity-updated';

export function readStoredStatusCoverPhotoUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(STATUS_PHOTO_STORAGE_KEY) || '';
    if (isLegacyRemovedAvatarUrl(raw)) {
      window.localStorage.removeItem(STATUS_PHOTO_STORAGE_KEY);
      return '';
    }
    return raw;
  } catch {
    return '';
  }
}

export function readStoredAvatarPhotoUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(AVATAR_PHOTO_STORAGE_KEY) || '';
    if (isLegacyRemovedAvatarUrl(raw)) {
      window.localStorage.removeItem(AVATAR_PHOTO_STORAGE_KEY);
      return '';
    }
    return raw;
  } catch {
    return '';
  }
}

function renderProfileAssetTileIcon(tileId: ProfileAssetTileId): React.ReactNode {
  switch (tileId) {
    case 'homes':
      return <Home className="w-3.5 h-3.5 text-sky-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'clothes':
      return <Shirt className="w-3.5 h-3.5 text-violet-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'vehicles':
      return <Bike className="w-3.5 h-3.5 text-emerald-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'furniture':
      return <Armchair className="w-3.5 h-3.5 text-amber-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'fish':
      return <Fish className="w-3.5 h-3.5 text-teal-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'badges':
      return <Award className="w-3.5 h-3.5 text-indigo-400 stroke-[2.1] shrink-0" aria-hidden="true" />;
  }
}

export function resolveSharedEntityPortraitUrl(
  entity: NearbyEntityUser,
  isSelf = false,
  characterGender: 'male' | 'female' = 'male',
  customCoverUrl = '',
  kind: 'avatar' | 'cover' = 'avatar',
): string {
  if (isSelf) {
    const safeCustom =
      customCoverUrl && !isLegacyRemovedAvatarUrl(customCoverUrl) ? customCoverUrl : '';
    return safeCustom || resolveDefaultPlayerPhotoUrl(characterGender, kind);
  }
  const npcCitizenId = resolveNpcCitizenIdFromEntity(entity);
  if (npcCitizenId) {
    return resolveNpcPhotoUrl(npcCitizenId, kind);
  }
  const lower = entity.name.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim().toLowerCase();
  const isFemale =
    entity.gender === 'female' ||
    lower.includes('hana') ||
    lower.includes('nadia') ||
    lower.includes('mira') ||
    lower.includes('tari');
  return resolveDefaultPlayerPhotoUrl(isFemale ? 'female' : 'male', kind);
}

export function getPhotoCropClassName(_url: string): string {
  return 'object-cover object-center';
}

export interface NpcProfileDisplayInfo {
  displayName: string;
  headerRoleLabel: string;
  roleTitle: string;
  shortDistrict: string;
  districtLabel: string;
  aboutBio: string;
  scheduleSummary: string;
  workScheduleLine: string;
  breakScheduleLine: string;
  favoriteTags: readonly string[];
}

const CITIZEN_BADGE_LABELS: Readonly<Record<string, string>> = {
  SECURITY: 'Security',
  DANCER: 'Dancer',
  'CAFE STAFF': 'Cafe Staff',
  CITIZEN: 'Resident',
  'WEST PLAZA MANAGER': 'Merchant',
  'FISH MARKET': 'Merchant',
  'CENTRAL PLAZA MANAGER': 'Merchant',
};

function formatScheduleHour(hour: number): string {
  const norm = ((Math.round(hour) % 24) + 24) % 24;
  return `${String(norm).padStart(2, '0')}:00`;
}

function simplifyScheduleAnchorPlace(anchorId?: string): string {
  const id = (anchorId || '').trim().toLowerCase();
  if (!id) return '';
  if (
    id.startsWith('hana_cafe') ||
    id.startsWith('interior_studio') ||
    id.startsWith('fashion_boutique') ||
    id.startsWith('plaza_bench') ||
    id.startsWith('clock_tower')
  ) {
    return 'West Plaza';
  }
  if (id.startsWith('glasshouse_cafe')) return 'Glasshouse Cafe';
  if (id.startsWith('central_')) return 'Central Plaza';
  if (id.startsWith('kai_fish_market')) return 'Fish Market Pier';
  if (id.startsWith('beach_club')) return 'Beach Club';
  if (id.startsWith('nw_lake') || id.startsWith('oasis_bench')) return 'Oasis Lake';
  if (id.startsWith('north_shops')) return 'North Shops';
  if (id.startsWith('south_shops')) return 'South Shops';
  if (id.startsWith('scooter_')) return 'Scooter Hub';
  if (id.startsWith('grand_casino') || id.startsWith('casino_bench')) return 'Grand Casino';
  if (id.startsWith('tennis_')) return 'Tennis Club';
  return getCityLifeAnchor(id)?.label || '';
}

function summarizeShiftSlots(slots: readonly NpcScheduleSlot[]): string {
  if (slots.length === 0) return '';
  const ranges: Array<{ start: number; end: number }> = [];
  const placeHours = new Map<string, number>();

  for (const slot of slots) {
    if (typeof slot.startHour !== 'number' || typeof slot.endHour !== 'number') continue;
    const start = slot.startHour;
    const end = slot.endHour;
    const duration = end > start ? end - start : 24 - start + end;
    const place = simplifyScheduleAnchorPlace(slot.anchorId || slot.waypointId);
    if (place) {
      placeHours.set(place, (placeHours.get(place) ?? 0) + duration);
    }

    const last = ranges[ranges.length - 1];
    if (last && last.end === start && start < end) {
      last.end = end;
    } else {
      ranges.push({ start, end });
    }
  }

  const timeText = ranges
    .map((r) => `${formatScheduleHour(r.start)}–${formatScheduleHour(r.end)}`)
    .join(', ');
  const topPlaces = Array.from(placeHours.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([place]) => place)
    .join(', ');

  if (topPlaces && timeText) return `${topPlaces} · ${timeText}`;
  return timeText || topPlaces;
}

export function buildNpcCompactScheduleLines(
  citizenId?: string | null,
  fallbackDistrict = '',
): { workScheduleLine: string; breakScheduleLine: string } {
  if (citizenId) {
    ensureAllNpcPersonasRegistered();
    const persona = getNpcPersona(citizenId);
    const slots = persona?.schedule ?? [];
    if (slots.length > 0) {
      const workSlots = slots.filter((s) => (s.shiftKind ?? 'work') === 'work');
      const breakSlots = slots.filter((s) => s.shiftKind === 'off_duty');
      return {
        workScheduleLine: summarizeShiftSlots(workSlots) || fallbackDistrict || 'On duty daily',
        breakScheduleLine: summarizeShiftSlots(breakSlots) || 'Around the city',
      };
    }
  }
  return {
    workScheduleLine: fallbackDistrict || `${CERRIA_CITY_NAME}`,
    breakScheduleLine: '',
  };
}

export function buildNpcProfileDisplay(
  citizenProfile: CitizenProfile | null,
  targetUser: NearbyEntityUser | null,
  cleanTargetName: string,
  isMerchantNpc: boolean,
): NpcProfileDisplayInfo {
  const displayName = citizenProfile?.name || cleanTargetName || 'Resident';
  const rawBadge = citizenProfile?.roleBadge?.trim().toUpperCase() || '';
  const headerRoleLabel = isMerchantNpc
    ? 'Merchant'
    : CITIZEN_BADGE_LABELS[rawBadge] || 'Resident';
  const districtLabel = citizenProfile?.districtLabel?.trim() || '';
  const shortDistrict = districtLabel ? districtLabel.split(' · ')[0].trim() : '';
  const roleTitle =
    citizenProfile?.title ||
    targetUser?.status?.trim() ||
    (isMerchantNpc ? `${CERRIA_CITY_NAME} Merchant` : `${CERRIA_CITY_NAME} Resident`);
  const aboutBio =
    citizenProfile?.bio ||
    targetUser?.status?.trim() ||
    `Friendly resident living in ${CERRIA_CITY_NAME}.`;
  const scheduleSummary = citizenProfile?.scheduleSummary?.trim() || '';
  const { workScheduleLine, breakScheduleLine } = buildNpcCompactScheduleLines(
    citizenProfile?.id || (targetUser?.id ? String(targetUser.id) : null),
    shortDistrict,
  );
  const favoriteTags = citizenProfile?.favoriteTags ?? [];

  return {
    displayName,
    headerRoleLabel,
    roleTitle,
    shortDistrict,
    districtLabel,
    aboutBio,
    scheduleSummary,
    workScheduleLine,
    breakScheduleLine,
    favoriteTags,
  };
}

export interface CharacterProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: NearbyEntityUser | null;
  playerUid?: string | null;
  connectedAccountEmail?: string;
  characterGender?: 'male' | 'female';
  playerTeam?: 'blue' | 'red';
  currentDistrict?: string;
  hasHouseOwnership?: boolean;
  ownedMerchantItemIds?: readonly string[];
  ownedApparelIds?: readonly string[];
  ownedScooterIds?: readonly string[];
  caughtFishCount?: number;
  listedFishCount?: number;
  earnedBadgeIds?: readonly string[];
  playerLevel?: number;
  playerXpLabel?: string;
  cerbuckBalance?: number;
  onChangePlayerName?: (newName: string) => void;
  profileIdentity?: PlayerProfileIdentity;
  onChangeProfileIdentity?: (next: PlayerProfileIdentity) => void;
  privacySettings?: PlayerPrivacySettings;
  onBlockPlayer?: (target: { id?: string | number | null; name: string }) => void;
  onUnblockPlayer?: (targetIdOrName: string) => void;
  socialGraph?: PlayerSocialGraph;
  onSendFriendRequest?: (
    user: NearbyEntityUser,
  ) => Promise<{ ok: boolean; reason?: string }> | { ok: boolean; reason?: string };
  onRemoveFriend?: (targetIdOrName: string) => void;
  onToggleFollowPlayer?: (user: NearbyEntityUser) => void;
  onSendGift?: (user: NearbyEntityUser) => void;
  onStartWhisper?: (user: NearbyEntityUser) => void;
  onTalkNpc?: (user: NearbyEntityUser) => void;
  embeddedInPhone?: boolean;
  isSelfVerifiedCitizen?: boolean;
}

export const CharacterProfileModal: React.FC<CharacterProfileModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  playerUid,
  connectedAccountEmail,
  characterGender = 'male',
  playerTeam = 'blue',
  currentDistrict: _currentDistrict,
  hasHouseOwnership = false,
  ownedMerchantItemIds = [],
  ownedApparelIds = [],
  ownedScooterIds = [],
  caughtFishCount = 0,
  listedFishCount = 0,
  earnedBadgeIds,
  playerLevel = 1,
  playerXpLabel: _playerXpLabel,
  cerbuckBalance: _cerbuckBalance = 0,
  onChangePlayerName,
  profileIdentity: controlledProfileIdentity,
  onChangeProfileIdentity,
  privacySettings: controlledPrivacySettings,
  onBlockPlayer,
  onUnblockPlayer,
  socialGraph: controlledSocialGraph,
  onSendFriendRequest,
  onRemoveFriend,
  onToggleFollowPlayer,
  onSendGift,
  onStartWhisper,
  onTalkNpc,
  embeddedInPhone = false,
  isSelfVerifiedCitizen = false,
}) => {
  useNpcPortraitVersion();

  const defaultAvatarPhotoUrl = resolveDefaultPlayerPhotoUrl(characterGender, 'avatar');
  const defaultStatusCoverUrl = resolveDefaultPlayerPhotoUrl(characterGender, 'cover');

  const [customStatusPhotoUrl, setCustomStatusPhotoUrl] = useState<string>(() =>
    readStoredStatusCoverPhotoUrl(),
  );
  const [customAvatarPhotoUrl, setCustomAvatarPhotoUrl] = useState<string>(() =>
    readStoredAvatarPhotoUrl(),
  );

  const [localProfileIdentity, setLocalProfileIdentity] = useState<PlayerProfileIdentity>(() =>
    controlledProfileIdentity ?? readStoredProfileIdentity(),
  );
  const activeProfileIdentity = controlledProfileIdentity ?? localProfileIdentity;

  const [localPrivacySettings, setLocalPrivacySettings] = useState<PlayerPrivacySettings>(() =>
    controlledPrivacySettings ?? readStoredPrivacySettings(),
  );
  const activePrivacySettings =
    controlledPrivacySettings ?? localPrivacySettings ?? DEFAULT_PLAYER_PRIVACY_SETTINGS;

  const [localSocialGraph, setLocalSocialGraph] = useState<PlayerSocialGraph>(() =>
    controlledSocialGraph ?? readStoredSocialGraph(),
  );
  const activeSocialGraph =
    controlledSocialGraph ?? localSocialGraph ?? DEFAULT_PLAYER_SOCIAL_GRAPH;

  const [friendRequestBusy, setFriendRequestBusy] = useState<boolean>(false);
  const [friendRequestNotice, setFriendRequestNotice] = useState<string | null>(null);

  const [statusCaption, setStatusCaption] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(STATUS_CAPTION_STORAGE_KEY);
        if (saved !== null) return saved;
      } catch {
        // ignore
      }
    }
    return 'Just visiting';
  });

  // Unified Edit Profile view & Top-bar Quick Role Picker
  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  const [isRolePickerOpen, setIsRolePickerOpen] = useState<boolean>(false);
  const [draftPlayerName, setDraftPlayerName] = useState<string>('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [draftCaption, setDraftCaption] = useState<string>(statusCaption);
  const [draftRoleBadge, setDraftRoleBadge] = useState<PlayerRoleBadgeId>(
    activeProfileIdentity.roleBadge,
  );
  const [draftBuildingProject, setDraftBuildingProject] = useState<string>(
    activeProfileIdentity.buildingProject,
  );
  const [draftLinkX, setDraftLinkX] = useState<string>(activeProfileIdentity.links.x);
  const [draftLinkGithub, setDraftLinkGithub] = useState<string>(
    activeProfileIdentity.links.github,
  );
  const [draftLinkWebsite, setDraftLinkWebsite] = useState<string>(
    activeProfileIdentity.links.website,
  );
  const [copiedHandle, setCopiedHandle] = useState<boolean>(false);

  const statusFileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const rolePickerRef = useRef<HTMLDivElement | null>(null);

  const cleanTargetName = (targetUser?.name || 'CITIZEN')
    .replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '')
    .trim();

  useEffect(() => {
    if (targetUser) {
      setDraftPlayerName(
        targetUser.name
          .replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '')
          .trim()
          .slice(0, MAX_USERNAME_LENGTH),
      );
      setIsEditingProfile(false);
      setIsRolePickerOpen(false);
      setRenameError(null);
      setIsSavingProfile(false);
      setFriendRequestNotice(null);
    }
  }, [targetUser, isOpen]);

  useEffect(() => {
    if (!isRolePickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rolePickerRef.current && !rolePickerRef.current.contains(e.target as Node)) {
        setIsRolePickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [isRolePickerOpen]);

  useEffect(() => {
    if (controlledProfileIdentity) {
      setLocalProfileIdentity(controlledProfileIdentity);
    }
  }, [controlledProfileIdentity]);

  useEffect(() => {
    const syncIdentity = () => {
      setCustomStatusPhotoUrl(readStoredStatusCoverPhotoUrl());
      setCustomAvatarPhotoUrl(readStoredAvatarPhotoUrl());
      setLocalProfileIdentity(readStoredProfileIdentity());
    };
    const syncPrivacy = () => {
      setLocalPrivacySettings(readStoredPrivacySettings());
    };
    const syncSocial = () => {
      setLocalSocialGraph(readStoredSocialGraph());
    };
    window.addEventListener(PROFILE_IDENTITY_UPDATED_EVENT, syncIdentity);
    window.addEventListener(PRIVACY_SETTINGS_UPDATED_EVENT, syncPrivacy);
    window.addEventListener(SOCIAL_GRAPH_UPDATED_EVENT, syncSocial);
    return () => {
      window.removeEventListener(PROFILE_IDENTITY_UPDATED_EVENT, syncIdentity);
      window.removeEventListener(PRIVACY_SETTINGS_UPDATED_EVENT, syncPrivacy);
      window.removeEventListener(SOCIAL_GRAPH_UPDATED_EVENT, syncSocial);
    };
  }, []);

  const commitProfileIdentity = (next: PlayerProfileIdentity) => {
    const clean: PlayerProfileIdentity = {
      roleBadge: next.roleBadge,
      buildingProject: sanitizeProjectName(next.buildingProject),
      links: {
        x: sanitizeLinkInput(next.links.x),
        github: sanitizeLinkInput(next.links.github),
        website: sanitizeLinkInput(next.links.website),
      },
    };
    setLocalProfileIdentity(clean);
    if (onChangeProfileIdentity) {
      onChangeProfileIdentity(clean);
    } else {
      writeStoredProfileIdentity(clean);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
    }
  };

  const persistStatusCaption = (nextCaption: string) => {
    setStatusCaption(nextCaption);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STATUS_CAPTION_STORAGE_KEY, nextCaption);
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
    }
  };

  const isSelfProfile = Boolean(
    targetUser &&
      (targetUser.isSelf ||
        String(targetUser.id) === '0' ||
        targetUser.name.toUpperCase().includes('(YOU)') ||
        targetUser.name.toUpperCase().includes('(ANDA)')),
  );

  const npcCitizenId = useMemo(
    () => (targetUser && !isSelfProfile ? resolveNpcCitizenIdFromEntity(targetUser) : null),
    [targetUser, isSelfProfile],
  );

  const npcCitizenProfile = useMemo(
    () => (npcCitizenId ? getCitizenProfile(npcCitizenId) : null),
    [npcCitizenId],
  );

  const isNpcProfile = Boolean(
    targetUser &&
      !isSelfProfile &&
      (targetUser.isNpc ||
        targetUser.isMerchant ||
        npcCitizenId ||
        String(targetUser.id).toLowerCase().startsWith('npc_')),
  );

  const isMerchantNpc = Boolean(
    targetUser &&
      (targetUser.isMerchant ||
        npcCitizenId === 'npc_hana' ||
        npcCitizenId === 'npc_kai' ||
        npcCitizenId === 'city_plaza_nadia' ||
        targetUser.id === 'npc_hana' ||
        targetUser.id === 'npc_cafe' ||
        targetUser.id === 'npc_kai' ||
        targetUser.id === 'npc_beach' ||
        targetUser.id === 'city_plaza_nadia'),
  );

  const npcDisplay = useMemo(
    () => buildNpcProfileDisplay(npcCitizenProfile, targetUser, cleanTargetName, isMerchantNpc),
    [npcCitizenProfile, targetUser, cleanTargetName, isMerchantNpc],
  );

  const profileDisplayName = isNpcProfile ? npcDisplay.displayName : cleanTargetName;

  const effectiveTeam: 'blue' | 'red' = isSelfProfile
    ? playerTeam
    : targetUser?.team === 'red'
      ? 'red'
      : 'blue';

  const effectiveGenderLabel = isSelfProfile
    ? characterGender === 'female'
      ? 'Female'
      : 'Male'
    : targetUser?.gender === 'female' ||
        cleanTargetName.toLowerCase().includes('hana') ||
        cleanTargetName.toLowerCase().includes('nadia') ||
        cleanTargetName.toLowerCase().includes('mira') ||
        cleanTargetName.toLowerCase().includes('tari')
      ? 'Female'
      : 'Male';

  const effectiveRoleBadgeId = isNpcProfile
    ? isMerchantNpc
      ? 'merchant'
      : DEFAULT_PLAYER_ROLE_BADGE
    : isSelfProfile
      ? activeProfileIdentity.roleBadge
      : targetUser?.roleBadge ?? DEFAULT_PLAYER_ROLE_BADGE;

  const effectiveRoleSpec = getAnyRoleBadgeSpec(effectiveRoleBadgeId, isMerchantNpc);

  const effectiveBuildingProject = isSelfProfile
    ? activeProfileIdentity.buildingProject
    : isNpcProfile
      ? ''
      : sanitizeProjectName(targetUser?.buildingProject);

  const effectiveShowWalletAddress = isSelfProfile
    ? activePrivacySettings.showWalletAddressOnProfile
    : isNpcProfile
      ? false
      : targetUser?.showWalletAddressOnProfile !== false;

  const effectiveShowThingsOnProfile = isSelfProfile
    ? activePrivacySettings.showThingsOnProfile
    : isNpcProfile
      ? false
      : targetUser?.showThingsOnProfile !== false;

  const isTargetBlocked = Boolean(
    !isSelfProfile &&
      !isNpcProfile &&
      targetUser &&
      isPlayerBlocked(
        activePrivacySettings.blockedPlayers,
        targetUser.nearAccountId || targetUser.id,
        cleanTargetName,
      ),
  );

  const targetLookupId = targetUser?.nearAccountId || targetUser?.id;

  const isTargetFriend = Boolean(
    !isSelfProfile &&
      !isNpcProfile &&
      targetUser &&
      isFriendWith(activeSocialGraph, targetLookupId, cleanTargetName),
  );

  const isTargetFollowing = Boolean(
    !isSelfProfile &&
      !isNpcProfile &&
      targetUser &&
      isFollowingPlayer(activeSocialGraph, targetLookupId, cleanTargetName),
  );

  const isTargetFriendRequestPending = Boolean(
    !isSelfProfile &&
      !isNpcProfile &&
      targetUser &&
      hasPendingOutgoingFriendRequest(activeSocialGraph, targetLookupId, cleanTargetName),
  );

  const showAddFriendButton = canShowAddFriendAction({
    isSelf: isSelfProfile,
    isNpc: isNpcProfile,
    isBlocked: isTargetBlocked,
    isFriend: isTargetFriend,
    allowFriendRequests: targetUser?.allowFriendRequests,
  });

  const pmPermissionCheck = targetUser
    ? canSendPrivateMessageTo({
        localSettings: activePrivacySettings,
        recipientId: targetLookupId,
        recipientName: cleanTargetName,
        recipientPrivateMessages: targetUser.privateMessages,
        isFriend: isTargetFriend,
      })
    : { allowed: false as const, reason: 'recipient_disabled' as const };

  const isTargetAcceptingPrivateMessages = Boolean(
    !isSelfProfile && !isNpcProfile && targetUser && pmPermissionCheck.allowed,
  );

  const effectiveNearHandle = !effectiveShowWalletAddress
    ? ''
    : isSelfProfile
      ? (playerUid || '').trim()
      : isNpcProfile
        ? ''
        : (targetUser?.nearAccountId || '').trim();

  const effectiveSocialLinks = isSelfProfile
    ? activeProfileIdentity.links
    : isNpcProfile
      ? { x: '', github: '', website: '' }
      : {
          x: sanitizeLinkInput(targetUser?.socialX),
          github: sanitizeLinkInput(targetUser?.socialGithub),
          website: sanitizeLinkInput(targetUser?.socialWebsite),
        };

  const resolvedProfileLinks = (
    [
      {
        kind: 'x' as const,
        label: 'X',
        raw: effectiveSocialLinks.x,
        href: normalizeProfileLinkHref('x', effectiveSocialLinks.x),
        display: formatProfileLinkDisplay('x', effectiveSocialLinks.x),
      },
      {
        kind: 'github' as const,
        label: 'GitHub',
        raw: effectiveSocialLinks.github,
        href: normalizeProfileLinkHref('github', effectiveSocialLinks.github),
        display: formatProfileLinkDisplay('github', effectiveSocialLinks.github),
      },
      {
        kind: 'website' as const,
        label: 'Web',
        raw: effectiveSocialLinks.website,
        href: normalizeProfileLinkHref('website', effectiveSocialLinks.website),
        display: formatProfileLinkDisplay('website', effectiveSocialLinks.website),
      },
    ] as const
  ).filter((item) => Boolean(item.raw));

  const resolvedStatusPhotoUrl = targetUser
    ? resolveSharedEntityPortraitUrl(
        targetUser,
        isSelfProfile,
        characterGender,
        customStatusPhotoUrl,
        'cover',
      )
    : customStatusPhotoUrl || defaultStatusCoverUrl;

  const resolvedAvatarPhotoUrl = isSelfProfile
    ? customAvatarPhotoUrl || defaultAvatarPhotoUrl
    : targetUser
      ? resolveSharedEntityPortraitUrl(targetUser, false, characterGender, '', 'avatar')
      : defaultAvatarPhotoUrl;

  const handleSelectPhotoUrl = (target: 'status' | 'avatar', url: string) => {
    soundEngine.playUiClick();
    if (target === 'status') {
      setCustomStatusPhotoUrl(url);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STATUS_PHOTO_STORAGE_KEY, url);
        } catch {
          // ignore
        }
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
    } else {
      setCustomAvatarPhotoUrl(url);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(AVATAR_PHOTO_STORAGE_KEY, url);
        } catch {
          // ignore
        }
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
    }
  };

  const handleResetPhotoToDefault = (target: 'status' | 'avatar') => {
    soundEngine.playUiClick();
    if (target === 'status') {
      setCustomStatusPhotoUrl('');
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(STATUS_PHOTO_STORAGE_KEY);
        } catch {
          // ignore
        }
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
    } else {
      setCustomAvatarPhotoUrl('');
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(AVATAR_PHOTO_STORAGE_KEY);
        } catch {
          // ignore
        }
        window.dispatchEvent(new CustomEvent(PROFILE_IDENTITY_UPDATED_EVENT));
      }
    }
  };

  const handleUploadPhotoFile = (
    target: 'status' | 'avatar',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleSelectPhotoUrl(target, reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleQuickSelectRole = (nextRole: PlayerRoleBadgeId) => {
    soundEngine.playUiClick();
    setDraftRoleBadge(nextRole);
    commitProfileIdentity({
      ...activeProfileIdentity,
      roleBadge: nextRole,
    });
    setIsRolePickerOpen(false);
  };

  const openUnifiedProfileEditor = () => {
    soundEngine.playUiClick();
    setIsRolePickerOpen(false);
    setRenameError(null);
    setDraftPlayerName(cleanTargetName.slice(0, MAX_USERNAME_LENGTH));
    setDraftCaption(statusCaption);
    setDraftRoleBadge(activeProfileIdentity.roleBadge);
    setDraftBuildingProject(activeProfileIdentity.buildingProject);
    setDraftLinkX(activeProfileIdentity.links.x);
    setDraftLinkGithub(activeProfileIdentity.links.github);
    setDraftLinkWebsite(activeProfileIdentity.links.website);
    setIsEditingProfile(true);
  };

  const handleSaveUnifiedProfile = async () => {
    if (isSavingProfile) return;
    soundEngine.playUiClick();
    setRenameError(null);

    const trimmedDraftName = draftPlayerName.trim();
    const shouldUpdateName =
      Boolean(onChangePlayerName) &&
      trimmedDraftName.length > 0 &&
      trimmedDraftName !== cleanTargetName;

    if (shouldUpdateName) {
      const formatCheck = validateUsernameFormat(trimmedDraftName);
      if (!formatCheck.valid) {
        soundEngine.playHit();
        setRenameError(
          formatCheck.reason ||
            `Username must be ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} characters.`,
        );
        return;
      }

      setIsSavingProfile(true);
      try {
        const availability = await checkUsernameAvailabilityInSupabase(
          formatCheck.cleaned,
          playerUid,
        );
        if (!availability.available) {
          soundEngine.playHit();
          setRenameError(
            availability.reason || 'This username is already taken. Please choose another.',
          );
          return;
        }
        if (availability.cleaned && onChangePlayerName) {
          onChangePlayerName(availability.cleaned);
        }
      } finally {
        setIsSavingProfile(false);
      }
    }

    const cleanedCaption = draftCaption.trim().slice(0, 80);
    persistStatusCaption(cleanedCaption || 'Just visiting');
    commitProfileIdentity({
      roleBadge: draftRoleBadge,
      buildingProject: draftBuildingProject,
      links: {
        x: draftLinkX,
        github: draftLinkGithub,
        website: draftLinkWebsite,
      },
    });
    setIsEditingProfile(false);
  };

  const handleCopyNearHandle = () => {
    if (!effectiveNearHandle) return;
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(effectiveNearHandle);
    }
    setCopiedHandle(true);
    window.setTimeout(() => setCopiedHandle(false), 1800);
  };

  const profileAssetTiles = useMemo(
    () =>
      buildProfileAssetTiles({
        ownedMerchantItemIds,
        ownedApparelIds,
        ownedScooterIds,
        hasHouseOwnership,
        caughtFishCount,
        listedFishCount,
        characterGender,
        earnedBadgeIds,
      }),
    [
      ownedMerchantItemIds,
      ownedApparelIds,
      ownedScooterIds,
      hasHouseOwnership,
      caughtFishCount,
      listedFishCount,
      characterGender,
      earnedBadgeIds,
    ],
  );

  const showProfileAssetTiles = shouldShowProfileAssetTiles({
    isSelfProfile,
    showThingsOnProfile: effectiveShowThingsOnProfile,
  });

  if (embeddedInPhone && (!isOpen || !targetUser)) {
    return null;
  }

  const innerContent = (
    <div
      className={
        embeddedInPhone
          ? 'relative w-full h-full flex-1 flex flex-col bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] overflow-hidden min-h-0'
          : 'relative rounded-[28px] bg-[#0d1217] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-[#dfe5ec] flex flex-col max-h-full overflow-hidden'
      }
    >
      {/* Hidden File Inputs for Custom Photo Uploads */}
      <input
        ref={statusFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleUploadPhotoFile('status', e)}
      />
      <input
        ref={avatarFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleUploadPhotoFile('avatar', e)}
      />

      {/* PINNED TOP BAR: Clean Title + Interactive Role Badge Switcher */}
      <div
        ref={rolePickerRef}
        className={`relative shrink-0 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#13191f] ${
          embeddedInPhone ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[12.5px] font-semibold tracking-tight text-white whitespace-nowrap">
            {isEditingProfile
              ? 'Edit Profile'
              : isSelfProfile
                ? embeddedInPhone
                  ? 'Profile'
                  : 'Citizen Profile'
                : isNpcProfile
                  ? 'NPC Profile'
                  : 'Player Profile'}
          </span>
          {!isNpcProfile && !isEditingProfile && (
            <>
              <span className="text-[#5b6876] text-[11px]" aria-hidden="true">
                ·
              </span>
              <span
                data-profile-level-badge="true"
                className="font-mono tabular-nums text-[11px] font-semibold text-[#5cce14] shrink-0"
              >
                {`Lv ${playerLevel}`}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Role Badge — Clickable on Self Profile to Switch Badge Directly */}
          {isSelfProfile ? (
            <button
              type="button"
              data-profile-emblem-badge="true"
              onClick={() => {
                soundEngine.playUiClick();
                setIsRolePickerOpen((prev) => !prev);
              }}
              title="Tap to change your role badge"
              aria-expanded={isRolePickerOpen}
              className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                isRolePickerOpen
                  ? 'bg-[#19212a] border-[#5cce14]/70 text-white'
                  : 'bg-[#0a0e12] hover:bg-[#19212a] border-white/[0.12] text-[#dfe5ec]'
              }`}
            >
              <RoleBadgeCircle roleId={effectiveRoleBadgeId} size="xs" />
              <span className="truncate max-w-[92px]">{effectiveRoleSpec.label}</span>
              <ChevronDown
                className={`w-3 h-3 text-[#8796a6] transition-transform duration-150 ${
                  isRolePickerOpen ? 'rotate-180 text-[#5cce14]' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          ) : (
            <div
              data-profile-emblem-badge="true"
              className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl bg-[#0a0e12] border border-white/[0.10] text-[11px] font-semibold text-[#dfe5ec]"
            >
              <RoleBadgeCircle
                roleId={effectiveRoleBadgeId}
                isNpcMerchant={isMerchantNpc}
                isNpcCitizen={isNpcProfile && !isMerchantNpc}
                size="xs"
              />
              <span className="truncate max-w-[100px]">
                {isNpcProfile ? npcDisplay.headerRoleLabel : effectiveRoleSpec.label}
              </span>
            </div>
          )}

          {!embeddedInPhone && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close Profile"
              data-profile-close-btn="true"
              className="w-7 h-7 rounded-xl bg-[#0a0e12] hover:bg-rose-500/20 text-[#8796a6] hover:text-rose-300 border border-white/[0.10] flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
            >
              <X className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Quick Role Badge Selector Popover */}
        {isSelfProfile && isRolePickerOpen && (
          <div
            data-profile-role-picker="true"
            className="absolute right-3 top-[calc(100%+6px)] z-30 w-[205px] rounded-2xl bg-[#13191f] border border-white/[0.14] shadow-[0_18px_40px_rgba(0,0,0,0.72)] p-1.5 space-y-0.5 cerria-popover-enter"
          >
            <div className="px-2 pt-1 pb-1.5 text-[10px] font-medium text-[#8796a6]">
              Choose role badge
            </div>
            {PLAYER_ROLE_BADGES.map((roleOpt) => {
              const isSelected = activeProfileIdentity.roleBadge === roleOpt.id;
              return (
                <button
                  key={roleOpt.id}
                  type="button"
                  data-profile-role-option={roleOpt.id}
                  onClick={() => handleQuickSelectRole(roleOpt.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-[11.5px] font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#19212a] text-white border border-[#5cce14]/45'
                      : 'text-[#cfd9e4] hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <RoleBadgeCircle roleId={roleOpt.id} size="xs" />
                    <span className="truncate">{roleOpt.label}</span>
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-[#5cce14] stroke-[2.5] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* MAIN BODY: UNIFIED EDIT VIEW OR SINGLE-PAGE PROFILE VIEW */}
      {isSelfProfile && isEditingProfile ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden cerria-tab-enter">
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {/* Photos Row: Cover + Avatar */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#13191f] border border-white/[0.09] p-2 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-semibold text-[#cfd9e4]">Cover</span>
                  {customStatusPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => handleResetPhotoToDefault('status')}
                      title="Reset to 3D default"
                      className="inline-flex items-center gap-0.5 text-[10px] text-[#8796a6] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>3D</span>
                    </button>
                  )}
                </div>
                <div className="h-12 rounded-lg overflow-hidden bg-[#0a0e12] border border-white/[0.08]">
                  <img
                    src={resolvedStatusPhotoUrl}
                    alt="Cover preview"
                    className={`w-full h-full ${getPhotoCropClassName(resolvedStatusPhotoUrl)}`}
                  />
                </div>
                <button
                  type="button"
                  data-edit-status-photo-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    statusFileInputRef.current?.click();
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.12] text-[10.5px] font-semibold text-[#dfe5ec] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-3 h-3 text-[#5cce14]" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>

              <div className="rounded-xl bg-[#13191f] border border-white/[0.09] p-2 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-semibold text-[#cfd9e4]">Avatar</span>
                  {customAvatarPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => handleResetPhotoToDefault('avatar')}
                      title="Reset to 3D default"
                      className="inline-flex items-center gap-0.5 text-[10px] text-[#8796a6] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>3D</span>
                    </button>
                  )}
                </div>
                <div className="h-12 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#0a0e12] border border-white/[0.14]">
                    <img
                      src={resolvedAvatarPhotoUrl}
                      alt="Avatar preview"
                      className={`w-full h-full ${getPhotoCropClassName(resolvedAvatarPhotoUrl)}`}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  data-edit-avatar-photo-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    avatarFileInputRef.current?.click();
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.12] text-[10.5px] font-semibold text-[#dfe5ec] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-3 h-3 text-[#5cce14]" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>
            </div>

            {/* Username */}
            {onChangePlayerName && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <label className="font-semibold text-[#cfd9e4]">Username</label>
                  <span className="font-mono tabular-nums text-[#8796a6]">
                    {draftPlayerName.trim().length}/{MAX_USERNAME_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  value={draftPlayerName}
                  maxLength={MAX_USERNAME_LENGTH}
                  placeholder="4–8 chars"
                  onChange={(e) => {
                    setRenameError(null);
                    setDraftPlayerName(sanitizeUsernameDraft(e.target.value));
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-2 text-[12px] font-semibold text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
                />
                {renameError && (
                  <div
                    data-profile-rename-error="true"
                    className="text-[10.5px] font-medium text-rose-400"
                  >
                    {renameError}
                  </div>
                )}
              </div>
            )}

            {/* Status Headline + Quick Presets */}
            <div className="space-y-1.5">
              <label className="block text-[10.5px] font-semibold text-[#cfd9e4]">Status</label>
              <input
                type="text"
                data-profile-status-input="true"
                value={draftCaption}
                maxLength={80}
                onChange={(e) => setDraftCaption(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Write a short status..."
                className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-2 text-[12px] text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
              />
              <div data-profile-status-presets="true" className="flex items-center gap-1 flex-wrap">
                {STATUS_PRESET_OPTIONS.map((preset) => {
                  const isPresetActive = draftCaption.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-profile-status-preset={preset}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setDraftCaption(preset);
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                        isPresetActive
                          ? 'bg-[#4bcc00]/18 text-[#7be33b] border-[#5cce14]/60'
                          : 'bg-[#13191f] text-[#8796a6] border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Building Project */}
            <div className="space-y-1">
              <label className="block text-[10.5px] font-semibold text-[#cfd9e4]">Building</label>
              <input
                type="text"
                data-profile-building-input="true"
                value={draftBuildingProject}
                maxLength={60}
                onChange={(e) => setDraftBuildingProject(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="What are you building?"
                className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-2 text-[12px] text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
              />
            </div>

            {/* Optional Social Links */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#cfd9e4]">Links (optional)</div>
              <div className="grid grid-cols-1 gap-1.5">
                <input
                  type="text"
                  data-profile-link-input="x"
                  value={draftLinkX}
                  maxLength={120}
                  onChange={(e) => setDraftLinkX(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder="X (@handle or URL)"
                  className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-1.5 text-[11px] text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
                />
                <input
                  type="text"
                  data-profile-link-input="github"
                  value={draftLinkGithub}
                  maxLength={120}
                  onChange={(e) => setDraftLinkGithub(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder="GitHub (user or URL)"
                  className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-1.5 text-[11px] text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
                />
                <input
                  type="text"
                  data-profile-link-input="website"
                  value={draftLinkWebsite}
                  maxLength={120}
                  onChange={(e) => setDraftLinkWebsite(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder="Website URL"
                  className="w-full rounded-xl bg-[#0a0e12] border border-white/[0.12] focus:border-[#5cce14] px-3 py-1.5 text-[11px] text-white placeholder:text-[#5b6876] focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Sticky Bottom Save / Cancel Bar */}
          <div className="shrink-0 flex items-center gap-2 px-3.5 py-2.5 border-t border-white/[0.08] bg-[#13191f]">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setRenameError(null);
                setIsEditingProfile(false);
              }}
              className="flex-1 py-2 rounded-xl bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.12] text-[#cfd9e4] text-[11.5px] font-semibold cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              data-profile-save-identity-btn="true"
              disabled={isSavingProfile}
              onClick={() => void handleSaveUnifiedProfile()}
              className="flex-1 py-2 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-50 text-[#081004] text-[11.5px] font-bold cursor-pointer transition-colors"
            >
              {isSavingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      ) : (
        /* SINGLE-PAGE NO-SCROLL CITIZEN PROFILE VIEW */
        <div
          className={`flex-1 min-h-0 flex flex-col justify-between overflow-y-auto overflow-x-hidden ${
            embeddedInPhone ? 'p-3 gap-2.5' : 'p-4 gap-3'
          }`}
        >
          <div className="space-y-2.5">
            {/* 1. OBSIDIAN HERO IDENTITY CARD */}
            <div className="rounded-2xl bg-[#13191f] border border-white/[0.09] overflow-hidden">
              {/* Spacious Cover Banner with Avatar Anchored at Bottom-Left */}
              <div
                data-profile-status-photo-frame="true"
                className={`relative w-full bg-[#0a0e12] border-b border-white/[0.14] overflow-hidden ${
                  embeddedInPhone ? (isNpcProfile ? 'h-[116px]' : 'h-[126px]') : 'h-[152px]'
                }`}
              >
                <img
                  src={resolvedStatusPhotoUrl}
                  alt={`${profileDisplayName} Cover`}
                  draggable={false}
                  className="w-full h-full select-none object-cover object-[50%_18%]"
                />

                {/* Circular Avatar sitting cleanly at the bottom-left edge of the cover */}
                <div className="absolute bottom-2.5 left-3.5 z-10">
                  <div className="relative shrink-0">
                    <div
                      data-profile-circular-avatar="true"
                      className={`rounded-full p-[2px] shadow-[0_8px_20px_rgba(0,0,0,0.5)] ${
                        embeddedInPhone ? 'w-[58px] h-[58px]' : 'w-[66px] h-[66px]'
                      } ${
                        isNpcProfile
                          ? 'bg-gradient-to-tr from-amber-400 to-yellow-300'
                          : effectiveTeam === 'red'
                            ? 'bg-gradient-to-tr from-rose-500 to-pink-400'
                            : 'bg-gradient-to-tr from-sky-400 to-emerald-400'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#0a0e12] ring-2 ring-[#13191f]">
                        <img
                          src={resolvedAvatarPhotoUrl}
                          alt={`${cleanTargetName} Avatar`}
                          draggable={false}
                          className={`w-full h-full select-none ${getPhotoCropClassName(resolvedAvatarPhotoUrl)}`}
                        />
                      </div>
                    </div>
                    <div
                      data-profile-avatar-role-badge={
                        isNpcProfile && !isMerchantNpc ? 'npc_citizen' : effectiveRoleSpec.id
                      }
                      className="absolute -top-1 -left-1 z-10"
                    >
                      <RoleBadgeCircle
                        roleId={effectiveRoleBadgeId}
                        isNpcMerchant={isMerchantNpc}
                        isNpcCitizen={isNpcProfile && !isMerchantNpc}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Identity Details + Right-Aligned Icon-Only Edit Button */}
              <div className="px-3.5 pt-2.5 pb-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <h2
                        data-profile-display-name="true"
                        className={`font-bold tracking-tight text-white leading-tight break-words min-w-0 ${
                          embeddedInPhone ? 'text-[17px]' : 'text-lg'
                        }`}
                      >
                        {profileDisplayName}
                      </h2>
                      {isSelfProfile && isSelfVerifiedCitizen && (
                        <VerifiedCitizenBadge size="sm" />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8796a6] flex-wrap">
                      <span
                        className={
                          isNpcProfile ? 'text-amber-300 font-semibold' : 'text-[#5cce14] font-semibold'
                        }
                      >
                        {isSelfProfile ? 'Active' : isNpcProfile ? 'NPC' : 'Online'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{effectiveGenderLabel}</span>
                      {isNpcProfile && npcDisplay.shortDistrict && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{npcDisplay.shortDistrict}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Single Icon-Only Edit Button (Self Only) */}
                  {isSelfProfile && (
                    <button
                      type="button"
                      data-profile-edit-btn="true"
                      onClick={openUnifiedProfileEditor}
                      aria-label="Edit Profile"
                      title="Edit Profile"
                      className="w-8 h-8 rounded-xl bg-[#19212a] hover:bg-[#232e3b] border border-white/[0.12] text-[#5cce14] hover:text-[#7be33b] flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Status Caption & Building Project */}
                <div className="space-y-1">
                  <p
                    data-profile-status-caption="true"
                    className="text-[12px] text-[#cfd9e4] leading-snug line-clamp-2"
                  >
                    {isSelfProfile
                      ? statusCaption || 'Just visiting'
                      : isNpcProfile
                        ? npcDisplay.roleTitle
                        : targetUser?.status || 'Just visiting'}
                  </p>

                  {effectiveBuildingProject && (
                    <div
                      data-profile-building-project="true"
                      className="text-[11px] text-[#8796a6] leading-snug truncate"
                    >
                      Building —{' '}
                      <span className="font-semibold text-white">{effectiveBuildingProject}</span>
                    </div>
                  )}
                </div>

                {/* Single Copyable Solana Wallet Address */}
                {effectiveNearHandle && (
                  <div
                    data-profile-near-handle="true"
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Wallet
                        className="w-3 h-3 text-[#5cce14] stroke-[2.2] shrink-0"
                        aria-hidden="true"
                      />
                      <span
                        data-profile-wallet-id="true"
                        className="font-mono text-[10.5px] font-medium text-[#9fb0c2] truncate"
                        title={effectiveNearHandle}
                      >
                        {effectiveNearHandle}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-profile-copy-handle-btn="true"
                      onClick={handleCopyNearHandle}
                      aria-label="Copy wallet address"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#19212a] hover:bg-[#232e3b] border border-white/[0.08] text-[10px] font-semibold text-[#dfe5ec] cursor-pointer transition-colors shrink-0"
                    >
                      {copiedHandle ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-[#5cce14] stroke-[2.5]" aria-hidden="true" />
                          <span className="text-[#5cce14]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-2.5 h-2.5 stroke-[2.2]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Optional Links Row (X, GitHub, Website) */}
                {resolvedProfileLinks.length > 0 && (
                  <div
                    data-profile-links-row="true"
                    className="flex items-center gap-1.5 flex-wrap"
                  >
                    {resolvedProfileLinks.map((link) => {
                      let safeHref: string | null = null;
                      if (link.href) {
                        try {
                          const parsed = new URL(link.href, window.location.origin);
                          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                            safeHref = parsed.href;
                          }
                        } catch {
                          safeHref = null;
                        }
                      }
                      return safeHref ? (
                        <a
                          key={link.kind}
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-profile-link={link.kind}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] text-[#cfd9e4] hover:text-white border border-white/[0.09] text-[10px] font-medium transition-colors max-w-[148px]"
                        >
                          <Globe className="w-2.5 h-2.5 text-[#8796a6] shrink-0" aria-hidden="true" />
                          <span className="text-[#8796a6] shrink-0">{link.label}</span>
                          <span className="truncate">{link.display}</span>
                          <ExternalLink className="w-2.5 h-2.5 text-[#5b6876] shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span
                          key={link.kind}
                          data-profile-link={link.kind}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0a0e12] text-[#cfd9e4] border border-white/[0.09] text-[10px] font-medium max-w-[148px]"
                        >
                          <span className="text-[#8796a6] shrink-0">{link.label}</span>
                          <span className="truncate">{link.display}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 2. OWNED ASSETS TILES (SELF PROFILE — NO "My things" TITLE TEXT) */}
            {showProfileAssetTiles && (
              <div
                data-profile-asset-strip="true"
                data-profile-asset-tiles="true"
                className={`grid gap-1.5 ${
                  embeddedInPhone ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'
                }`}
              >
                {profileAssetTiles.map((tile) => (
                  <div
                    key={tile.id}
                    data-profile-asset-tile={tile.id}
                    className="min-w-0 px-1.5 py-2 rounded-xl bg-[#13191f] border border-white/[0.08] flex flex-col items-center justify-center gap-0.5 text-center"
                  >
                    {renderProfileAssetTileIcon(tile.id)}
                    <div className="text-[13px] font-bold text-white leading-tight tabular-nums">
                      {tile.count}
                    </div>
                    <div className="text-[9.5px] font-medium text-[#8796a6] leading-none truncate max-w-full">
                      {tile.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 3. COMPACT NPC SCHEDULE (FOR NPC PROFILES) */}
            {isNpcProfile && (
              <div
                data-profile-npc-schedule="true"
                className="rounded-2xl bg-[#13191f] border border-white/[0.09] p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-sky-400 stroke-[2.2]" aria-hidden="true" />
                  <span>Schedule</span>
                </div>
                <div className="space-y-1.5 text-[11px]">
                  {npcDisplay.workScheduleLine && (
                    <div className="flex items-baseline gap-2">
                      <span className="text-[10px] font-semibold text-[#5cce14] shrink-0 w-10">
                        Work
                      </span>
                      <span className="text-[#cfd9e4] leading-snug">
                        {npcDisplay.workScheduleLine}
                      </span>
                    </div>
                  )}
                  {npcDisplay.breakScheduleLine && (
                    <div className="flex items-baseline gap-2">
                      <span className="text-[10px] font-semibold text-amber-300 shrink-0 w-10">
                        Break
                      </span>
                      <span className="text-[#8796a6] leading-snug">
                        {npcDisplay.breakScheduleLine}
                      </span>
                    </div>
                  )}
                </div>
                {npcDisplay.favoriteTags.length > 0 && (
                  <div className="text-[10.5px] text-[#8796a6] pt-1 border-t border-white/[0.07] truncate">
                    {npcDisplay.favoriteTags.join(' · ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* BOTTOM ZONE: COMPACT ACCOUNT STRIP (SELF) OR DIRECT ACTIONS (PEER / NPC) */}
          {isSelfProfile && (
            <div className="rounded-xl bg-[#13191f] border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-medium text-[#cfd9e4] truncate">
                {connectedAccountEmail || (playerUid ? 'Connected Citizen Account' : 'Guest Session')}
              </span>
              <span
                className={`text-[10.5px] font-semibold shrink-0 ${
                  playerUid ? 'text-[#5cce14]' : 'text-[#8796a6]'
                }`}
              >
                {playerUid ? 'Registered' : 'Guest'}
              </span>
            </div>
          )}

          {/* REMOTE REAL PLAYER ACTIONS */}
          {!isSelfProfile && !isNpcProfile && targetUser && (
            <div className="space-y-1.5 shrink-0">
              {!isTargetBlocked && (
                <div className="grid grid-cols-2 gap-1.5">
                  {isTargetFriend ? (
                    <div
                      data-profile-friends-badge="true"
                      className="py-2 px-2.5 rounded-xl bg-[#4bcc00]/15 border border-[#5cce14]/35 text-[#7be33b] font-semibold text-[11px] flex items-center justify-between gap-1"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Friends</span>
                      </span>
                      {onRemoveFriend && (
                        <button
                          type="button"
                          data-profile-remove-friend-btn="true"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onRemoveFriend(String(targetLookupId || cleanTargetName));
                          }}
                          className="p-1 rounded-lg hover:bg-rose-500/25 text-[#cfd9e4] hover:text-rose-300 cursor-pointer transition-colors shrink-0"
                          title="Remove friend"
                          aria-label="Remove friend"
                        >
                          <UserMinus className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ) : showAddFriendButton && onSendFriendRequest ? (
                    <button
                      type="button"
                      data-profile-add-friend-btn="true"
                      disabled={isTargetFriendRequestPending || friendRequestBusy}
                      onClick={async () => {
                        if (isTargetFriendRequestPending || friendRequestBusy) return;
                        soundEngine.playUiClick();
                        setFriendRequestBusy(true);
                        setFriendRequestNotice(null);
                        try {
                          const res = await onSendFriendRequest(targetUser);
                          if (!res.ok && res.reason) {
                            setFriendRequestNotice(res.reason);
                          }
                        } finally {
                          setFriendRequestBusy(false);
                        }
                      }}
                      className="py-2 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:bg-[#19212a] disabled:text-[#8796a6] text-[#081004] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default active:scale-[0.98] transition-all"
                    >
                      {isTargetFriendRequestPending ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
                          <span>Sent</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                          <span>{friendRequestBusy ? '...' : 'Add Friend'}</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {onToggleFollowPlayer && (
                    <button
                      type="button"
                      data-profile-follow-btn="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onToggleFollowPlayer(targetUser);
                      }}
                      className={`py-2 px-3 rounded-xl border font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all ${
                        isTargetFollowing
                          ? 'bg-[#19212a] hover:bg-[#232e3b] text-white border-white/[0.16]'
                          : 'bg-[#13191f] hover:bg-[#19212a] text-[#dfe5ec] border-white/[0.12]'
                      }`}
                    >
                      {isTargetFollowing ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#5cce14] stroke-[2.3]" aria-hidden="true" />
                          <span>Following</span>
                        </>
                      ) : (
                        <span>Follow</span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {friendRequestNotice && (
                <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10.5px] font-medium text-center">
                  {friendRequestNotice}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {onStartWhisper && (
                  <button
                    type="button"
                    data-profile-whisper-btn="true"
                    disabled={!isTargetAcceptingPrivateMessages}
                    onClick={() => {
                      if (!isTargetAcceptingPrivateMessages) return;
                      soundEngine.playUiClick();
                      onStartWhisper(targetUser);
                    }}
                    className={`${
                      onSendGift && effectiveShowWalletAddress && !isTargetBlocked
                        ? ''
                        : 'col-span-2'
                    } py-2 px-3 rounded-xl bg-[#13191f] hover:bg-[#19212a] disabled:opacity-45 text-white border border-white/[0.12] font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed active:scale-[0.98] transition-all`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-sky-400 stroke-[2.2]" aria-hidden="true" />
                    <span className="truncate">
                      {pmPermissionCheck.reason === 'blocked'
                        ? 'Blocked'
                        : pmPermissionCheck.reason === 'recipient_disabled'
                          ? 'PM Off'
                          : pmPermissionCheck.reason === 'recipient_friends_only'
                            ? 'Friends Only'
                            : 'Message'}
                    </span>
                  </button>
                )}

                {onSendGift && effectiveShowWalletAddress && !isTargetBlocked && (
                  <button
                    type="button"
                    data-profile-gift-btn="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSendGift(targetUser);
                    }}
                    className="py-2 px-3 rounded-xl bg-[#13191f] hover:bg-[#19212a] text-[#7be33b] border border-[#5cce14]/35 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <Gift className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                    <span>Send Gift</span>
                  </button>
                )}
              </div>

              {(onBlockPlayer || onUnblockPlayer) && (
                <button
                  type="button"
                  data-profile-block-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (isTargetBlocked) {
                      onUnblockPlayer?.(
                        String(targetUser.nearAccountId || targetUser.id || cleanTargetName),
                      );
                    } else {
                      onBlockPlayer?.({
                        id: targetUser.nearAccountId || targetUser.id,
                        name: cleanTargetName,
                      });
                    }
                  }}
                  className={`w-full py-1.5 px-3 rounded-xl border font-semibold text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all ${
                    isTargetBlocked
                      ? 'bg-[#19212a] hover:bg-[#232e3b] text-white border-white/[0.15]'
                      : 'bg-transparent hover:bg-rose-500/12 text-rose-300/85 hover:text-rose-200 border-rose-400/20'
                  }`}
                >
                  <Ban className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                  <span>{isTargetBlocked ? 'Unblock player' : 'Block player'}</span>
                </button>
              )}
            </div>
          )}

          {/* NPC DIRECT ACTION */}
          {isNpcProfile && targetUser && onTalkNpc && (
            <button
              type="button"
              data-profile-talk-npc-btn="true"
              onClick={() => {
                soundEngine.playUiClick();
                onTalkNpc(targetUser);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] font-bold text-[12px] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all shrink-0"
            >
              <MessageCircle className="w-4 h-4 stroke-[2.3]" aria-hidden="true" />
              <span>Talk to {profileDisplayName}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (embeddedInPhone) {
    return (
      <div
        role="region"
        aria-label="Character Profile"
        data-character-profile-modal="true"
        className="w-full h-full flex flex-col overflow-hidden select-none"
      >
        {innerContent}
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-hidden={!isOpen || !targetUser}
      inert={(!isOpen || !targetUser) || undefined}
      aria-label="Character Profile"
      data-character-profile-modal="true"
      className={`fixed inset-x-2.5 sm:inset-x-auto sm:left-4 top-[max(0.5rem,var(--safe-top))] sm:top-16 bottom-[max(0.5rem,var(--safe-bottom))] sm:bottom-20 z-40 sm:w-[min(26rem,calc(100vw-2rem))] max-w-md mx-auto sm:mx-0 flex flex-col select-none transition-all duration-300 ease-out transform ${
        isOpen && targetUser
          ? 'translate-x-0 opacity-100 visible pointer-events-auto'
          : '-translate-x-[120%] opacity-0 invisible pointer-events-none'
      }`}
    >
      {innerContent}
    </aside>
  );
};
