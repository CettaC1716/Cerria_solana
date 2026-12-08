import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Award,
  Ban,
  Bike,
  Camera,
  Check,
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
  Image as ImageIcon,
  MessageCircle,
  Send,
  Shield,
  Shirt,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Upload,
  User,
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
  CITY_FEED_UPDATED_EVENT,
  deleteCityFeedPost,
  fetchCityFeedPosts,
  publishCityFeedPost,
  readCachedCityFeedPosts,
  toggleLikeCityFeedPost,
  type CityFeedPost,
} from '../lib/cityFeedService';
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

const STATUS_MOOD_OPTIONS = [
  'Exploring',
  'Chill',
  'Fishing',
  'Racing',
  'Trading',
  'Cafe',
] as const;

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
      return <Home className="w-3.5 h-3.5 text-sky-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'clothes':
      return <Shirt className="w-3.5 h-3.5 text-violet-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'vehicles':
      return <Bike className="w-3.5 h-3.5 text-emerald-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'furniture':
      return <Armchair className="w-3.5 h-3.5 text-amber-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'fish':
      return <Fish className="w-3.5 h-3.5 text-teal-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
    case 'badges':
      return <Award className="w-3.5 h-3.5 text-indigo-600 stroke-[2.1] shrink-0" aria-hidden="true" />;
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

function formatRelativeFeedTime(createdAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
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
  const shortDistrict = districtLabel
    ? districtLabel.split(' · ')[0].trim()
    : '';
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
}

export const CharacterProfileModal: React.FC<CharacterProfileModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  playerUid,
  connectedAccountEmail,
  characterGender = 'male',
  playerTeam = 'blue',
  currentDistrict,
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
}) => {
  // Re-render automatically when an NPC's 3D selfie & full-body cover finish capturing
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

  const [statusFeed, setStatusFeed] = useState<StatusFeedPost[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STATUS_FEED_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [cityFeedSnapshot, setCityFeedSnapshot] = useState<CityFeedPost[]>(() =>
    readCachedCityFeedPosts(),
  );

  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [draftPlayerName, setDraftPlayerName] = useState<string>('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isCheckingRename, setIsCheckingRename] = useState<boolean>(false);
  const [isEditingCaption, setIsEditingCaption] = useState<boolean>(false);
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
  const [feedComposerText, setFeedComposerText] = useState<string>('');
  const [selectedMood, setSelectedMood] = useState<string>(STATUS_MOOD_OPTIONS[0]);
  const [feedPhotoUrl, setFeedPhotoUrl] = useState<string>('');
  const [isSubmittingFeedPost, setIsSubmittingFeedPost] = useState<boolean>(false);
  const [activePhotoPicker, setActivePhotoPicker] = useState<'none' | 'status' | 'avatar'>('none');
  const [copiedUid, setCopiedUid] = useState<boolean>(false);
  const [copiedHandle, setCopiedHandle] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const statusFileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const feedUploadInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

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
      setIsEditingName(false);
      setRenameError(null);
      setIsCheckingRename(false);
      setIsEditingCaption(false);
      setActivePhotoPicker('none');
      setFriendRequestNotice(null);
      setNowMs(Date.now());
      if (scrollBodyRef.current) {
        scrollBodyRef.current.scrollTop = 0;
      }
    }
  }, [targetUser, isOpen]);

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

  useEffect(() => {
    if (!isOpen) return;
    void fetchCityFeedPosts().then((posts) => setCityFeedSnapshot(posts));
    const onFeedUpdated = () => {
      setCityFeedSnapshot(readCachedCityFeedPosts());
      if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(STATUS_FEED_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              setStatusFeed(parsed);
            }
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener(CITY_FEED_UPDATED_EVENT, onFeedUpdated);
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      window.removeEventListener(CITY_FEED_UPDATED_EVENT, onFeedUpdated);
      window.clearInterval(timer);
    };
  }, [isOpen]);

  const persistStatusFeed = (nextFeed: StatusFeedPost[]) => {
    setStatusFeed(nextFeed);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STATUS_FEED_STORAGE_KEY, JSON.stringify(nextFeed));
      } catch {
        // ignore
      }
    }
  };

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
      ? 'FEMALE'
      : 'MALE'
    : targetUser?.gender === 'female' ||
        cleanTargetName.toLowerCase().includes('hana') ||
        cleanTargetName.toLowerCase().includes('nadia') ||
        cleanTargetName.toLowerCase().includes('mira') ||
        cleanTargetName.toLowerCase().includes('tari')
      ? 'FEMALE'
      : 'MALE';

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
        label: 'Website',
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
    setActivePhotoPicker('none');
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
    setActivePhotoPicker('none');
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

  const handleSaveUsername = async () => {
    soundEngine.playUiClick();
    setRenameError(null);
    const formatCheck = validateUsernameFormat(draftPlayerName);
    if (!formatCheck.valid) {
      soundEngine.playHit();
      setRenameError(
        formatCheck.reason ||
          `Username must be ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} characters.`,
      );
      return;
    }

    setIsCheckingRename(true);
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
      setRenameError(null);
      setIsEditingName(false);
    } finally {
      setIsCheckingRename(false);
    }
  };

  const selfCityActorId =
    (playerUid && playerUid.trim()) || `local-${cleanTargetName.toLowerCase()}`;

  const handleSaveCaption = () => {
    soundEngine.playUiClick();
    const cleaned = draftCaption.trim().slice(0, 80);
    const prevCaption = statusCaption;
    persistStatusCaption(cleaned);
    commitProfileIdentity({
      roleBadge: draftRoleBadge,
      buildingProject: draftBuildingProject,
      links: {
        x: draftLinkX,
        github: draftLinkGithub,
        website: draftLinkWebsite,
      },
    });
    if (cleaned && cleaned !== prevCaption) {
      const now = Date.now();
      const postId = `status-${now}`;
      const nextPost: StatusFeedPost = {
        id: postId,
        text: cleaned,
        mood: selectedMood || undefined,
        createdAtMs: now,
        likes: 0,
        likedBySelf: false,
      };
      persistStatusFeed([nextPost, ...statusFeed].slice(0, 20));
      void publishCityFeedPost({
        id: postId,
        authorId: selfCityActorId,
        authorNearAccount: playerUid || null,
        authorName: cleanTargetName || 'Buddy',
        authorAvatarUrl: resolvedAvatarPhotoUrl,
        authorTeam: playerTeam,
        authorGender: characterGender,
        text: cleaned,
        mood: selectedMood || undefined,
        location: currentDistrict || CERRIA_CITY_NAME,
        createdAtMs: now,
        likedByIds: [],
        comments: [],
      });
    }
    setIsEditingCaption(false);
  };

  const handleUploadFeedPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFeedPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePublishFeedPost = async () => {
    const cleaned = feedComposerText.trim().slice(0, 220);
    if (!cleaned || isSubmittingFeedPost) return;
    soundEngine.playUiClick();
    setIsSubmittingFeedPost(true);
    const now = Date.now();
    const postId = `cf-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const photoUrl = feedPhotoUrl || undefined;
    const post: StatusFeedPost = {
      id: postId,
      text: cleaned,
      mood: selectedMood || undefined,
      photoUrl,
      createdAtMs: now,
      likes: 0,
      likedBySelf: false,
    };
    const nextFeed = [post, ...statusFeed].slice(0, 20);
    persistStatusFeed(nextFeed);
    persistStatusCaption(cleaned.slice(0, 80));
    setDraftCaption(cleaned.slice(0, 80));
    setFeedComposerText('');
    setFeedPhotoUrl('');
    try {
      await publishCityFeedPost({
        id: postId,
        authorId: selfCityActorId,
        authorNearAccount: playerUid || null,
        authorName: cleanTargetName || 'Buddy',
        authorAvatarUrl: resolvedAvatarPhotoUrl,
        authorTeam: playerTeam,
        authorGender: characterGender,
        text: cleaned,
        mood: selectedMood || undefined,
        location: currentDistrict || 'Central Plaza',
        photoUrl,
        createdAtMs: now,
        likedByIds: [],
        comments: [],
      });
    } finally {
      setIsSubmittingFeedPost(false);
    }
  };

  const handleToggleLikePost = (postId: string) => {
    soundEngine.playUiClick();
    const nextFeed = statusFeed.map((item) => {
      if (item.id !== postId) return item;
      const nextLiked = !item.likedBySelf;
      return {
        ...item,
        likedBySelf: nextLiked,
        likes: Math.max(0, item.likes + (nextLiked ? 1 : -1)),
      };
    });
    persistStatusFeed(nextFeed);
    void toggleLikeCityFeedPost(postId, selfCityActorId);
  };

  const handleDeleteFeedPost = (postId: string) => {
    soundEngine.playUiClick();
    const nextFeed = statusFeed.filter((item) => item.id !== postId);
    persistStatusFeed(nextFeed);
    void deleteCityFeedPost(postId, selfCityActorId);
  };

  const handleCopyAccountId = () => {
    if (!playerUid) return;
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(playerUid);
    }
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1800);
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

  const openProfileEditor = () => {
    soundEngine.playUiClick();
    setDraftCaption(statusCaption);
    setDraftRoleBadge(activeProfileIdentity.roleBadge);
    setDraftBuildingProject(activeProfileIdentity.buildingProject);
    setDraftLinkX(activeProfileIdentity.links.x);
    setDraftLinkGithub(activeProfileIdentity.links.github);
    setDraftLinkWebsite(activeProfileIdentity.links.website);
    setIsEditingCaption(true);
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
          ? 'relative w-full h-full bg-transparent p-3 text-white flex flex-col overflow-hidden'
          : 'relative rounded-[32px] bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] p-4 sm:p-5 text-white flex flex-col max-h-full overflow-hidden'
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
      <input
        ref={feedUploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadFeedPhoto}
      />

      {/* TOP HEADER BAR */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/15 shrink-0 ${
          embeddedInPhone ? 'pb-2.5' : 'pb-3'
        }`}
      >
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-semibold text-white/95">
            <User className="w-3.5 h-3.5 text-sky-400 stroke-[2.2]" aria-hidden="true" />
            <span>
              {isSelfProfile ? 'Citizen Profile' : isNpcProfile ? 'NPC Profile' : 'Player Profile'}
            </span>
          </div>

          {/* Role Badge Pill in header */}
          <div
            data-profile-emblem-badge="true"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-semibold bg-white/10 text-white/95 border-white/20"
          >
            <RoleBadgeCircle
              roleId={effectiveRoleBadgeId}
              isNpcMerchant={isMerchantNpc}
              isNpcCitizen={isNpcProfile && !isMerchantNpc}
              size="xs"
            />
            <span className="truncate max-w-[110px]">
              {isNpcProfile ? npcDisplay.headerRoleLabel : effectiveRoleSpec.label}
            </span>
          </div>

          {/* Level Badge (Shown for Players only; NPCs already show NPC Profile & role) */}
          {!isNpcProfile && (
            <div
              data-profile-level-badge="true"
              className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 text-[10.5px] font-semibold"
            >
              <span>{`Lv ${playerLevel}`}</span>
            </div>
          )}
        </div>

        {!embeddedInPhone && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close Profile"
            data-profile-close-btn="true"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/25 text-white/80 hover:text-rose-200 border border-white/20 flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
          >
            <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* SCROLLABLE BODY */}
      <div
        ref={scrollBodyRef}
        className={`flex-1 overflow-y-auto overflow-x-hidden pr-0.5 min-h-0 ${
          embeddedInPhone ? 'mt-2.5 space-y-2.5' : 'mt-3 space-y-3'
        }`}
      >
        {/* 1. FROSTED PEARL HERO COVER + OVERLAPPING AVATAR + IDENTITY */}
        <div className="rounded-2xl bg-[#eef0f4]/92 border border-white/80 overflow-hidden shadow-[0_8px_22px_rgba(15,23,42,0.16)] text-slate-900">
          {/* Cover Photo Banner */}
          <div
            data-profile-status-photo-frame="true"
            className={`relative w-full bg-slate-200 overflow-hidden ${
              embeddedInPhone ? (isNpcProfile ? 'h-[92px]' : 'h-[108px]') : 'h-[132px]'
            }`}
          >
            <img
              src={resolvedStatusPhotoUrl}
              alt={`${profileDisplayName} Status Showcase`}
              draggable={false}
              className={`w-full h-full select-none ${getPhotoCropClassName(resolvedStatusPhotoUrl)}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/45 via-transparent to-black/20 pointer-events-none" />

            {/* Top-left Status Cover Label (Players only) */}
            {!isNpcProfile && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/85 backdrop-blur-md text-slate-800 border border-white text-[10px] font-semibold tracking-wide shadow-xs">
                <span>Status cover</span>
              </div>
            )}

            {/* Top-right Customize Cover Photo Button (Self Only) */}
            {isSelfProfile && (
              <button
                type="button"
                data-edit-status-photo-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActivePhotoPicker((prev) => (prev === 'status' ? 'none' : 'status'));
                }}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-white/90 hover:bg-white text-slate-800 backdrop-blur-md border border-white text-[10px] font-semibold cursor-pointer transition-colors shadow-xs"
              >
                <span className="flex items-center gap-1">
                  <Camera className="w-3 h-3 text-sky-600 stroke-[2.2]" aria-hidden="true" />
                  <span>Change cover</span>
                </span>
              </button>
            )}
          </div>

          {/* Overlapping Avatar + Display Name + Live Status Caption */}
          <div className="px-3.5 pb-3.5 -mt-8 relative z-10 space-y-2.5">
            <div className="flex items-start justify-between gap-2.5">
              {/* Overlapping Circular Avatar + Top-Left Role Badge + Role Name Under Avatar */}
              <div className="flex flex-col items-center shrink-0">
                <div className="relative">
                  <div
                    data-profile-circular-avatar="true"
                    className={`rounded-full p-[2.5px] shadow-[0_8px_18px_rgba(15,23,42,0.22)] ${
                      embeddedInPhone ? 'w-16 h-16' : 'w-[70px] h-[70px]'
                    } ${
                      isNpcProfile
                        ? 'bg-gradient-to-tr from-amber-400 to-yellow-400'
                        : effectiveTeam === 'red'
                          ? 'bg-gradient-to-tr from-rose-500 to-pink-400'
                          : 'bg-gradient-to-tr from-sky-500 to-teal-400'
                    }`}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-200 ring-2 ring-[#eef0f4]">
                      <img
                        src={resolvedAvatarPhotoUrl}
                        alt={`${cleanTargetName} Avatar`}
                        draggable={false}
                        className={`w-full h-full select-none ${getPhotoCropClassName(resolvedAvatarPhotoUrl)}`}
                      />
                    </div>
                  </div>
                  {/* Top-left Role Badge Circle */}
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
                      size="md"
                    />
                  </div>
                  {isSelfProfile && (
                    <button
                      type="button"
                      data-edit-avatar-photo-btn="true"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActivePhotoPicker((prev) => (prev === 'avatar' ? 'none' : 'avatar'));
                      }}
                      title="Change Circular Profile Avatar"
                      className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-slate-900 hover:bg-slate-800 text-white border-2 border-[#eef0f4] shadow-sm flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Camera className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* Role Name Under Avatar (Players only; NPC header + title already display role cleanly) */}
                {!isNpcProfile && (
                  <span
                    data-profile-avatar-role-label="true"
                    className="mt-1 text-[10.5px] font-semibold text-slate-700 leading-none"
                  >
                    {effectiveRoleSpec.label}
                  </span>
                )}
              </div>

              {/* Right Header Quick Actions (Rename & Edit Profile) */}
              <div className="flex items-center gap-1.5 pt-9 pb-0.5 flex-wrap justify-end">
                {isSelfProfile && onChangePlayerName && !isEditingName && (
                  <button
                    type="button"
                    data-profile-edit-username-btn="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setRenameError(null);
                      setDraftPlayerName(cleanTargetName.slice(0, MAX_USERNAME_LENGTH));
                      setIsEditingName(true);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 shadow-xs text-[10.5px] font-semibold cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-1">
                      <Edit3 className="w-3 h-3 text-sky-600 stroke-[2.2]" aria-hidden="true" />
                      <span>Rename</span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Name + Online Indicator + Project Line + Handle + Links */}
            <div className="space-y-1.5">
              {isSelfProfile && onChangePlayerName && isEditingName ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftPlayerName}
                      maxLength={MAX_USERNAME_LENGTH}
                      placeholder="4–8 chars"
                      onChange={(e) => {
                        setRenameError(null);
                        setDraftPlayerName(sanitizeUsernameDraft(e.target.value));
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveUsername();
                        }
                      }}
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white text-slate-900 font-semibold text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    />
                    <span className="font-mono text-[10.5px] font-semibold tabular-nums text-slate-500 shrink-0">
                      {draftPlayerName.trim().length}/{MAX_USERNAME_LENGTH}
                    </span>
                    <button
                      type="button"
                      disabled={isCheckingRename}
                      onClick={() => void handleSaveUsername()}
                      className="px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-[11px] cursor-pointer shrink-0 transition-colors"
                    >
                      <span>{isCheckingRename ? '...' : 'Save'}</span>
                    </button>
                  </div>
                  {renameError && (
                    <div
                      data-profile-rename-error="true"
                      className="text-[11px] font-semibold text-rose-600"
                    >
                      {renameError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <h2
                    data-profile-display-name="true"
                    className={`font-bold tracking-normal text-slate-900 leading-tight break-words min-w-0 ${
                      embeddedInPhone ? 'text-[17px]' : 'text-lg'
                    }`}
                  >
                    {profileDisplayName}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-[10px] font-semibold text-emerald-800 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>
                      {isSelfProfile ? 'Active' : isNpcProfile ? 'NPC' : 'Online'}
                    </span>
                  </span>
                </div>
              )}

              {/* Project Line: "Building — [project name]" */}
              {effectiveBuildingProject && (
                <div
                  data-profile-building-project="true"
                  className="text-[12px] font-medium text-slate-700 leading-snug"
                >
                  Building — <span className="font-semibold text-slate-900">{effectiveBuildingProject}</span>
                </div>
              )}

              {/* Solana Wallet Address (Copyable) */}
              {effectiveNearHandle && (
                <div
                  data-profile-near-handle="true"
                  className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-lg bg-white/80 border border-slate-200/90 text-[11px] text-slate-700"
                >
                  <span className="font-mono font-medium truncate">
                    {effectiveNearHandle}
                  </span>
                  <button
                    type="button"
                    data-profile-copy-handle-btn="true"
                    onClick={handleCopyNearHandle}
                    aria-label="Copy handle"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer transition-colors shrink-0"
                  >
                    {copiedHandle ? (
                      <>
                        <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[2.4]" aria-hidden="true" />
                        <span>Copied</span>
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

              {/* Optional Links Row (X, GitHub, Website — shown only when filled) */}
              {resolvedProfileLinks.length > 0 && (
                <div
                  data-profile-links-row="true"
                  className="flex items-center gap-1.5 flex-wrap pt-0.5"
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-950 border border-slate-200/90 text-[10.5px] font-medium transition-colors max-w-[165px]"
                      >
                        <Globe className="w-2.5 h-2.5 text-slate-500 shrink-0" aria-hidden="true" />
                        <span className="font-semibold text-slate-500 shrink-0">{link.label}</span>
                        <span className="truncate">{link.display}</span>
                        <ExternalLink className="w-2.5 h-2.5 text-slate-400 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <span
                        key={link.kind}
                        data-profile-link={link.kind}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/80 text-slate-700 border border-slate-200/90 text-[10.5px] font-medium max-w-[165px]"
                      >
                        <span className="font-semibold text-slate-500 shrink-0">{link.label}</span>
                        <span className="truncate">{link.display}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Live Status Headline & Profile Identity Editor Row */}
              <div className="rounded-xl bg-[#dfe4ec]/85 border border-slate-300/60 px-2.5 py-2">
                {isSelfProfile && isEditingCaption ? (
                  <div className="space-y-2.5 py-0.5">
                    {/* Role Badge Picker (5 Player Roles Only — No Merchant) */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-slate-600">Role</div>
                      <div
                        data-profile-role-picker="true"
                        className="flex items-center gap-1.5 flex-wrap"
                      >
                        {PLAYER_ROLE_BADGES.map((roleOpt) => {
                          const isSelected = draftRoleBadge === roleOpt.id;
                          return (
                            <button
                              key={roleOpt.id}
                              type="button"
                              data-profile-role-option={roleOpt.id}
                              onClick={() => {
                                soundEngine.playUiClick();
                                setDraftRoleBadge(roleOpt.id);
                              }}
                              className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                  : 'bg-white/90 text-slate-700 border-slate-300/80 hover:bg-white'
                              }`}
                            >
                              <RoleBadgeCircle roleId={roleOpt.id} size="xs" />
                              <span>{roleOpt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Project Line Input */}
                    <div className="space-y-1">
                      <label className="block text-[10px] font-semibold text-slate-600">
                        Building
                      </label>
                      <input
                        type="text"
                        data-profile-building-input="true"
                        value={draftBuildingProject}
                        maxLength={60}
                        onChange={(e) => setDraftBuildingProject(e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveCaption();
                          }
                        }}
                        placeholder="What are you building?"
                        className="w-full rounded-lg bg-white text-slate-900 px-2.5 py-1 text-[11px] font-medium border border-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>

                    {/* Optional Links Inputs: X, GitHub, Website */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-slate-600">
                        Links (optional)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          data-profile-link-input="x"
                          value={draftLinkX}
                          maxLength={120}
                          onChange={(e) => setDraftLinkX(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="X (@handle or URL)"
                          className="min-w-0 rounded-lg bg-white text-slate-900 px-2 py-1 text-[10.5px] font-medium border border-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                        <input
                          type="text"
                          data-profile-link-input="github"
                          value={draftLinkGithub}
                          maxLength={120}
                          onChange={(e) => setDraftLinkGithub(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="GitHub (user or URL)"
                          className="min-w-0 rounded-lg bg-white text-slate-900 px-2 py-1 text-[10.5px] font-medium border border-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                        <input
                          type="text"
                          data-profile-link-input="website"
                          value={draftLinkWebsite}
                          maxLength={120}
                          onChange={(e) => setDraftLinkWebsite(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="Website URL"
                          className="min-w-0 rounded-lg bg-white text-slate-900 px-2 py-1 text-[10.5px] font-medium border border-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>

                    {/* Status Presets + Free-Text Status Input */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-slate-600">Status</div>
                      <div
                        data-profile-status-presets="true"
                        className="flex items-center gap-1 flex-wrap"
                      >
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
                                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                  : 'bg-white/85 text-slate-700 border-slate-300/80 hover:bg-white'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-1.5 w-full">
                        <input
                          type="text"
                          data-profile-status-input="true"
                          value={draftCaption}
                          maxLength={80}
                          onChange={(e) => setDraftCaption(e.target.value)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveCaption();
                            }
                          }}
                          placeholder="Write your own status..."
                          className="flex-1 min-w-0 rounded-lg bg-white text-slate-900 px-2.5 py-1 text-[11px] font-medium border border-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>

                    {/* Save / Cancel Row */}
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setIsEditingCaption(false);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-semibold cursor-pointer transition-colors"
                      >
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        data-profile-save-identity-btn="true"
                        onClick={handleSaveCaption}
                        className="px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-semibold cursor-pointer transition-colors"
                      >
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div
                      data-profile-status-caption="true"
                      className={`text-[11.5px] font-medium text-slate-700 ${
                        isNpcProfile ? 'leading-snug' : 'truncate'
                      }`}
                    >
                      {isSelfProfile
                        ? statusCaption || 'Just visiting'
                        : isNpcProfile
                          ? npcDisplay.roleTitle
                          : targetUser?.status || 'Just visiting'}
                    </div>
                    {isSelfProfile && (
                      <button
                        type="button"
                        data-edit-status-caption-btn="true"
                        onClick={openProfileEditor}
                        className="px-2 py-0.5 rounded-full bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-950 border border-slate-200/90 shadow-xs text-[10px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-2.5 h-2.5 stroke-[2.2]" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-500 pt-0.5 flex-wrap">
                <span>{effectiveGenderLabel === 'FEMALE' ? 'Female' : 'Male'}</span>
                {isNpcProfile && npcDisplay.shortDistrict && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{npcDisplay.shortDistrict}</span>
                  </>
                )}
                {isSelfProfile && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {statusFeed.length} {statusFeed.length === 1 ? 'post' : 'posts'}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* INLINE PHOTO PICKER DRAWER */}
            {isSelfProfile && activePhotoPicker !== 'none' && (
              <div
                data-profile-photo-picker={activePhotoPicker}
                className="p-2.5 rounded-2xl bg-[#dfe4ec]/90 border border-slate-300/70 space-y-2 text-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-800 truncate">
                    {activePhotoPicker === 'status'
                      ? 'Cover photo'
                      : 'Profile avatar'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePhotoPicker('none');
                    }}
                    aria-label="Close photo picker"
                    className="w-5 h-5 rounded-full bg-white/75 hover:bg-white text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(() => {
                    const isDefaultActive =
                      activePhotoPicker === 'status'
                        ? !customStatusPhotoUrl
                        : !customAvatarPhotoUrl;
                    const livePreviewUrl =
                      activePhotoPicker === 'status'
                        ? defaultStatusCoverUrl
                        : defaultAvatarPhotoUrl;
                    return (
                      <button
                        type="button"
                        onClick={() => handleResetPhotoToDefault(activePhotoPicker)}
                        className={`p-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2 min-w-0 text-left ${
                          isDefaultActive
                            ? 'bg-white text-slate-900 border-slate-900 ring-1 ring-slate-900/20 shadow-xs'
                            : 'bg-white/70 text-slate-700 border-slate-200/80 hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                          <img
                            src={livePreviewUrl}
                            alt="Character 3D"
                            className="w-full h-full object-cover object-center"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-semibold truncate">Character 3D</div>
                          <div className="text-[9px] text-slate-500 truncate">
                            {isDefaultActive ? 'Active default' : 'Use default'}
                          </div>
                        </div>
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      if (activePhotoPicker === 'status') {
                        statusFileInputRef.current?.click();
                      } else {
                        avatarFileInputRef.current?.click();
                      }
                    }}
                    className="p-1.5 rounded-xl border border-slate-200/80 bg-white/70 hover:border-slate-300 hover:bg-white text-slate-800 transition-all cursor-pointer flex items-center gap-2 min-w-0 text-left"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold truncate">Upload photo</div>
                      <div className="text-[9px] text-slate-500 truncate">From device</div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. COMPACT SCHEDULE (FOR NPC) OR STATUS FEED COMPOSER & TIMELINE (FOR PLAYERS) */}
        {isNpcProfile ? (
          <div
            data-profile-npc-schedule="true"
            className={`rounded-2xl bg-[#eef0f4]/92 border border-white/80 shadow-[0_8px_22px_rgba(15,23,42,0.16)] text-slate-900 space-y-2 ${
              embeddedInPhone ? 'p-3' : 'p-3.5'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600 stroke-[2.2]" aria-hidden="true" />
              <span className="text-[11.5px] font-semibold text-slate-900">Schedule</span>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {npcDisplay.workScheduleLine && (
                <div className="flex items-start gap-2">
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9.5px] font-bold shrink-0">
                    Work
                  </span>
                  <span className="text-slate-700 font-medium leading-snug">
                    {npcDisplay.workScheduleLine}
                  </span>
                </div>
              )}
              {npcDisplay.breakScheduleLine && (
                <div className="flex items-start gap-2">
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 text-[9.5px] font-bold shrink-0">
                    Break
                  </span>
                  <span className="text-slate-600 font-medium leading-snug">
                    {npcDisplay.breakScheduleLine}
                  </span>
                </div>
              )}
            </div>
            {npcDisplay.favoriteTags.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                {npcDisplay.favoriteTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-lg bg-[#dfe4ec]/85 border border-slate-300/60 text-[10px] font-medium text-slate-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
        <div
          data-profile-status-feed="true"
          className={`rounded-2xl bg-[#eef0f4]/92 border border-white/80 shadow-[0_8px_22px_rgba(15,23,42,0.16)] text-slate-900 space-y-2.5 ${
            embeddedInPhone ? 'p-3' : 'p-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-600 stroke-[2.2]" aria-hidden="true" />
              <span className="text-[11.5px] font-semibold text-slate-900">Status Feed</span>
            </div>
            {isSelfProfile && (
              <span className="text-[10px] font-medium text-slate-500">
                Syncs with City Feed
              </span>
            )}
          </div>

          {isSelfProfile ? (
            <>
              {/* Composer Box */}
              <div className="rounded-xl bg-[#dfe4ec]/85 border border-slate-300/60 p-2.5 space-y-2">
                <textarea
                  rows={2}
                  maxLength={220}
                  value={feedComposerText}
                  onChange={(e) => setFeedComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void handlePublishFeedPost();
                    }
                  }}
                  placeholder={`Share a moment with players in ${CERRIA_CITY_NAME}...`}
                  data-profile-status-feed-input="true"
                  className="w-full resize-none bg-transparent text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none leading-snug"
                />

                {feedPhotoUrl && (
                  <div className="relative w-full h-24 rounded-xl overflow-hidden border border-slate-300/70 bg-slate-200">
                    <img
                      src={feedPhotoUrl}
                      alt="Attached preview"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full ${getPhotoCropClassName(feedPhotoUrl)}`}
                    />
                    <button
                      type="button"
                      onClick={() => setFeedPhotoUrl('')}
                      aria-label="Remove attached photo"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Mood Chips */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {STATUS_MOOD_OPTIONS.map((mood) => {
                    const active = selectedMood === mood;
                    return (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedMood(active ? '' : mood);
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white/80 text-slate-600 border-slate-200/90 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        {mood}
                      </button>
                    );
                  })}
                </div>

                {/* Action Row */}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-300/60">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setFeedPhotoUrl((prev) => (prev ? '' : resolvedStatusPhotoUrl));
                      }}
                      title="Attach your profile cover snapshot"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-semibold border cursor-pointer transition-colors shadow-xs whitespace-nowrap shrink-0 ${
                        feedPhotoUrl === resolvedStatusPhotoUrl
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <ImageIcon className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                      <span>{feedPhotoUrl ? 'Clear photo' : 'Snapshot'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        feedUploadInputRef.current?.click();
                      }}
                      title="Upload image"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 shadow-xs text-[10px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                      <span>Upload</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-profile-post-status-btn="true"
                    disabled={!feedComposerText.trim() || isSubmittingFeedPost}
                    onClick={() => void handlePublishFeedPost()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300/80 disabled:text-slate-500 text-white text-[10.5px] font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                    <span>Post</span>
                  </button>
                </div>
              </div>

              {/* Feed Timeline */}
              {statusFeed.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300/80 bg-[#dfe4ec]/55 py-4 px-3 text-center text-[11px] text-slate-500">
                  No status posts yet. Write your first update above.
                </div>
              ) : (
                <div className="space-y-2">
                  {statusFeed.map((post) => (
                    <article
                      key={post.id}
                      data-profile-feed-item="true"
                      className="rounded-xl bg-white/85 border border-slate-200/90 p-2.5 space-y-2 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-6 h-6 rounded-full overflow-hidden bg-slate-200 border border-white shadow-xs shrink-0">
                            <img
                              src={resolvedAvatarPhotoUrl}
                              alt={cleanTargetName}
                              className={`w-full h-full ${getPhotoCropClassName(resolvedAvatarPhotoUrl)}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-900 truncate">
                              {cleanTargetName}
                            </div>
                            <div className="flex items-center gap-1 text-[9.5px] text-slate-500">
                              {post.mood && <span>{post.mood}</span>}
                              {post.mood && <span aria-hidden="true">·</span>}
                              <span>{formatRelativeFeedTime(post.createdAtMs, nowMs)}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteFeedPost(post.id)}
                          aria-label="Delete status post"
                          className="w-6 h-6 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <Trash2 className="w-3 h-3 stroke-[2]" aria-hidden="true" />
                        </button>
                      </div>

                      <p className="text-[11.5px] text-slate-800 leading-relaxed break-words">
                        {post.text}
                      </p>

                      {post.photoUrl && (
                        <div className="w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900/5">
                          <img
                            src={post.photoUrl}
                            alt="Status snapshot"
                            className="w-full h-auto max-h-72 object-contain mx-auto block"
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleToggleLikePost(post.id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors tabular-nums ${
                            post.likedBySelf
                              ? 'bg-rose-50 text-rose-600 border-rose-200'
                              : 'bg-slate-100/90 text-slate-600 border-slate-200 hover:bg-slate-200/70'
                          }`}
                        >
                          <Heart
                            className={`w-3 h-3 stroke-[2.2] ${
                              post.likedBySelf ? 'fill-rose-500 text-rose-500' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>{post.likes}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            (() => {
              const targetIdLower = String(targetUser?.id ?? '').trim().toLowerCase();
              const targetNearLower = String(targetUser?.nearAccountId ?? '').trim().toLowerCase();
              const targetNameLower = cleanTargetName.toLowerCase();
              const peerPosts = isNpcProfile
                ? []
                : cityFeedSnapshot.filter(
                    (p) =>
                      (targetIdLower && p.authorId.toLowerCase() === targetIdLower) ||
                      (targetNearLower &&
                        p.authorNearAccount?.toLowerCase() === targetNearLower) ||
                      (targetNameLower && p.authorName.toLowerCase() === targetNameLower),
                  );

              if (peerPosts.length === 0) {
                return (
                  <div className="rounded-xl bg-[#dfe4ec]/85 border border-slate-300/60 p-2.5 space-y-1.5">
                    <div className="text-[10px] font-medium text-slate-500">Latest broadcast</div>
                    <p className="text-[12px] text-slate-800 leading-relaxed">
                      {isNpcProfile
                        ? 'Official Exchange & Supply Merchant in Central Plaza.'
                        : targetUser?.status || `Exploring ${CERRIA_CITY_NAME}`}
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-2">
                  {peerPosts.slice(0, 6).map((post) => (
                    <article
                      key={post.id}
                      className="rounded-xl bg-white/85 border border-slate-200/90 p-2.5 space-y-1.5 shadow-xs"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                        {post.location && <span>{post.location}</span>}
                        {post.location && post.mood && <span aria-hidden="true">·</span>}
                        {post.mood && <span>{post.mood}</span>}
                        {(post.location || post.mood) && <span aria-hidden="true">·</span>}
                        <span>{formatRelativeFeedTime(post.createdAtMs, nowMs)}</span>
                      </div>
                      <p className="text-[11.5px] text-slate-800 leading-relaxed break-words">
                        {post.text}
                      </p>
                      {post.photoUrl && (
                        <div className="w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900/5">
                          <img
                            src={post.photoUrl}
                            alt="Status snapshot"
                            className="w-full h-auto max-h-72 object-contain mx-auto block"
                          />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              );
            })()
          )}
        </div>
        )}

        {/* 3. OWNED THINGS SUMMARY TILES (FOR SELF PROFILE, RESPECTING PRIVACY) */}
        {showProfileAssetTiles && (
          <div
            data-profile-asset-strip="true"
            className={`rounded-2xl bg-[#eef0f4]/92 border border-white/80 shadow-[0_8px_22px_rgba(15,23,42,0.16)] text-slate-900 space-y-2 ${
              embeddedInPhone ? 'p-3' : 'p-3.5'
            }`}
          >
            <div className="text-[11px] font-semibold text-slate-700">
              My things
            </div>

            <div
              data-profile-asset-tiles="true"
              className={`grid gap-1.5 ${
                embeddedInPhone ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'
              }`}
            >
              {profileAssetTiles.map((tile) => (
                <div
                  key={tile.id}
                  data-profile-asset-tile={tile.id}
                  className="min-w-0 px-1.5 py-2 rounded-xl bg-[#dfe4ec]/85 border border-slate-300/60 flex flex-col items-center justify-center gap-0.5 text-center"
                >
                  {renderProfileAssetTileIcon(tile.id)}
                  <div className="text-[13px] font-bold text-slate-900 leading-tight tabular-nums">
                    {tile.count}
                  </div>
                  <div className="text-[9.5px] font-medium text-slate-600 leading-none truncate max-w-full">
                    {tile.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. ACCOUNT & SOLANA WALLET IDENTITY (FOR PLAYERS ONLY — NPC ALREADY SHOWS COMPACT SCHEDULE ABOVE) */}
        {!isNpcProfile && (
        <div
          className={`rounded-2xl bg-[#eef0f4]/92 border border-white/80 shadow-[0_8px_22px_rgba(15,23,42,0.16)] text-slate-900 space-y-2.5 ${
            embeddedInPhone ? 'p-3' : 'p-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">
                {isSelfProfile ? 'Account session' : 'Citizen identity'}
              </div>
              <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                {isSelfProfile
                  ? connectedAccountEmail || (playerUid ? 'Connected Citizen Account' : 'Guest Session')
                  : cleanTargetName}
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200/90 text-[10px] font-semibold text-slate-700 shrink-0 shadow-xs">
              {isSelfProfile
                ? playerUid
                  ? 'Registered'
                  : 'Guest mode'
                : 'Live peer'}
            </span>
          </div>

          {isSelfProfile && effectiveShowWalletAddress && (
            <div className="p-2.5 rounded-xl bg-[#dfe4ec]/85 border border-slate-300/60 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <Wallet className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                  <span>Wallet address</span>
                </div>
                <div
                  data-profile-wallet-id="true"
                  className="text-[11px] font-mono font-medium text-slate-700 break-all mt-0.5"
                >
                  {playerUid || 'Not connected yet (Guest Session)'}
                </div>
              </div>
              {playerUid && (
                <button
                  type="button"
                  onClick={handleCopyAccountId}
                  className="px-3 py-1 rounded-full bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 shadow-xs font-semibold text-[10.5px] cursor-pointer shrink-0 transition-colors"
                >
                  <span className="flex items-center gap-1">
                    {copiedUid ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600 stroke-[2.2]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {/* 5. REMOTE REAL PLAYER ACTIONS: FRIEND, FOLLOW, PRIVATE MESSAGE, GIFT, BLOCK/UNBLOCK */}
        {!isSelfProfile && !isNpcProfile && targetUser && (
          <div className="space-y-2">
            {/* Friends & Follow row */}
            {!isTargetBlocked && (
              <div className="flex items-center gap-2">
                {isTargetFriend ? (
                  <div
                    data-profile-friends-badge="true"
                    className="flex-1 py-2 px-3 rounded-full bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 font-semibold text-xs flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-rose-500/70 text-white text-[10px] font-semibold cursor-pointer transition-colors shrink-0"
                        title="Remove friend"
                      >
                        <UserMinus className="w-3 h-3" aria-hidden="true" />
                        <span>Remove</span>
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
                    className="flex-1 py-2.5 px-3.5 rounded-full bg-indigo-500 hover:bg-indigo-400 disabled:bg-white/20 disabled:text-white/80 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default active:scale-[0.99] transition-all shadow-sm"
                  >
                    {isTargetFriendRequestPending ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
                        <span>Request sent</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                        <span>{friendRequestBusy ? 'Sending...' : 'Add Friend'}</span>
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
                    className={`flex-1 py-2.5 px-3.5 rounded-full border font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99] transition-all ${
                      isTargetFollowing
                        ? 'bg-white/18 hover:bg-white/26 text-white border-white/30'
                        : 'bg-white hover:bg-slate-50 text-slate-900 border-white/90 shadow-xs'
                    }`}
                  >
                    {isTargetFollowing ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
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
              <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-[11px] font-medium text-center">
                {friendRequestNotice}
              </div>
            )}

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
                className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-50 disabled:bg-white/40 disabled:text-slate-500 text-slate-900 border border-white/90 shadow-[0_6px_18px_rgba(15,23,42,0.18)] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.99] transition-all"
              >
                <MessageCircle className="w-4 h-4 text-sky-600 stroke-[2.2]" aria-hidden="true" />
                <span>
                  {pmPermissionCheck.reason === 'blocked'
                    ? 'Player blocked'
                    : pmPermissionCheck.reason === 'recipient_disabled'
                      ? 'Private messages off'
                      : pmPermissionCheck.reason === 'recipient_friends_only'
                        ? 'Friends only'
                        : 'Send private message'}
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
                className="w-full py-2.5 px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-all"
              >
                <Gift className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                <span>Send gift</span>
              </button>
            )}

            {(onBlockPlayer || onUnblockPlayer) && (
              <button
                type="button"
                data-profile-block-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  if (isTargetBlocked) {
                    onUnblockPlayer?.(String(targetUser.nearAccountId || targetUser.id || cleanTargetName));
                  } else {
                    onBlockPlayer?.({
                      id: targetUser.nearAccountId || targetUser.id,
                      name: cleanTargetName,
                    });
                  }
                }}
                className={`w-full py-2 px-4 rounded-full border font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-all ${
                  isTargetBlocked
                    ? 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                    : 'bg-rose-500/18 hover:bg-rose-500/30 text-rose-100 border-rose-300/35'
                }`}
              >
                <Ban className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                <span>{isTargetBlocked ? 'Unblock player' : 'Block player'}</span>
              </button>
            )}
          </div>
        )}

        {/* 6. NPC DIRECT ACTION (When inspecting an NPC) */}
        {isNpcProfile && targetUser && onTalkNpc && (
          <button
            type="button"
            data-profile-talk-npc-btn="true"
            onClick={() => {
              soundEngine.playUiClick();
              onTalkNpc(targetUser);
            }}
            className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-50 text-slate-900 border border-white/90 shadow-[0_6px_18px_rgba(15,23,42,0.18)] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-all"
          >
            <MessageCircle className="w-4 h-4 text-sky-600 stroke-[2.2]" aria-hidden="true" />
            <span>Talk to {profileDisplayName}</span>
          </button>
        )}
      </div>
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
      className={`fixed inset-x-2.5 sm:inset-x-auto sm:left-4 top-[max(0.5rem,var(--safe-top))] sm:top-16 bottom-[max(0.5rem,var(--safe-bottom))] sm:bottom-20 z-40 sm:w-[min(32rem,calc(100vw-2rem))] max-w-lg mx-auto sm:mx-0 flex flex-col select-none transition-all duration-300 ease-out transform ${
        isOpen && targetUser
          ? 'translate-x-0 opacity-100 visible pointer-events-auto'
          : '-translate-x-[120%] opacity-0 invisible pointer-events-none'
      }`}
    >
      {innerContent}
    </aside>
  );
};
