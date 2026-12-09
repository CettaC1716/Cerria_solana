import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  isLegacyRemovedAvatarUrl,
  resolveDefaultPlayerPhotoUrl,
  resolveNpcCitizenIdFromEntity,
  resolveNpcPhotoUrl,
  useNpcPortraitVersion,
} from '../game/npcPortraitRegistry';
import {
  commentCityFeedPost,
  deleteCityFeedPost,
  fetchCityFeedPosts,
  publishCityFeedPost,
  readCachedCityFeedPosts,
  subscribeToCityFeedRealtime,
  toggleLikeCityFeedPost,
  CITY_FEED_UPDATED_EVENT,
  type CityFeedPost,
} from '../lib/cityFeedService';
import {
  getPhotoCropClassName,
  readStoredStatusCoverPhotoUrl,
} from './CharacterProfileModal';
import {
  filterRealHumanOnlinePlayers,
  simplifyDisplayName,
  type NearbyEntityUser,
} from './SocialChatModal';
import { RoleBadgeCircle } from './RoleBadgeCircle';
import {
  DEFAULT_PLAYER_SOCIAL_GRAPH,
  isFollowingPlayer,
  isFriendWith,
  type PlayerSocialGraph,
} from '../game/cerriaSocialGraph';
import { normalizePlayerPrivacyKey } from '../game/cerriaPrivacySettings';
import {
  fetchPlayerProfilesByAccounts,
  type SearchedPlayerProfile,
} from '../lib/supabaseClient';

export interface CityFeedModalProps {
  isOpen: boolean;
  onClose: () => void;
  embeddedInPhone?: boolean;
  playerName: string;
  playerUid?: string | null;
  characterGender: 'male' | 'female';
  playerTeam: 'blue' | 'red';
  currentDistrict: string;
  nearbyUsers: NearbyEntityUser[];
  socialGraph?: PlayerSocialGraph;
  onToggleFollowPlayer?: (user: NearbyEntityUser) => void;
  onOpenPlayerProfile?: (user: NearbyEntityUser) => void;
  onStartWhisper?: (user: NearbyEntityUser) => void;
}

type FeedFilterTab = 'all' | 'following' | 'nearby' | 'friend';

const AVATAR_PHOTO_STORAGE_KEY = 'bb_player_avatar_photo_v1';
const FEED_MOOD_OPTIONS = [
  'Exploring',
  'Chill',
  'Fishing',
  'Racing',
  'Trading',
  'Cafe',
] as const;

function formatRelativeTime(createdAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function resolveAuthorPhoto(
  avatarUrl: string | undefined,
  gender: 'male' | 'female',
  authorName: string,
): string {
  if (avatarUrl && !isLegacyRemovedAvatarUrl(avatarUrl)) return avatarUrl;
  const npcCid = resolveNpcCitizenIdFromEntity({ name: authorName, isNpc: true });
  if (npcCid) {
    return resolveNpcPhotoUrl(npcCid, 'avatar');
  }
  const lower = authorName.toLowerCase();
  const isFemale = gender === 'female' || lower.includes('nadia') || lower.includes('hana');
  return resolveDefaultPlayerPhotoUrl(isFemale ? 'female' : 'male', 'avatar');
}

export const CityFeedModal: React.FC<CityFeedModalProps> = ({
  isOpen,
  onClose,
  embeddedInPhone = false,
  playerName,
  playerUid,
  characterGender,
  playerTeam: _playerTeam,
  currentDistrict,
  nearbyUsers,
  socialGraph = DEFAULT_PLAYER_SOCIAL_GRAPH,
  onToggleFollowPlayer: _onToggleFollowPlayer,
  onOpenPlayerProfile,
  onStartWhisper,
}) => {
  const portraitVersion = useNpcPortraitVersion();
  const cleanSelfName = simplifyDisplayName(playerName) || 'Buddy';
  const selfActorId = useMemo(
    () => (playerUid && playerUid.trim()) || `local-${cleanSelfName.toLowerCase()}`,
    [playerUid, cleanSelfName],
  );

  const selfAvatarUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(AVATAR_PHOTO_STORAGE_KEY);
        if (saved && !isLegacyRemovedAvatarUrl(saved)) return saved;
      } catch {
        // ignore
      }
    }
    return resolveDefaultPlayerPhotoUrl(characterGender, 'avatar');
  }, [characterGender, portraitVersion]);

  const [posts, setPosts] = useState<CityFeedPost[]>(() => readCachedCityFeedPosts());
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<FeedFilterTab>('all');
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});
  const [followedRemoteProfiles, setFollowedRemoteProfiles] = useState<SearchedPlayerProfile[]>([]);
  const [isComposerOpen, setIsComposerOpen] = useState<boolean>(false);
  const [composerText, setComposerText] = useState<string>('');
  const [composerMood, setComposerMood] = useState<string>(FEED_MOOD_OPTIONS[0]);
  const [composerPhotoUrl, setComposerPhotoUrl] = useState<string>('');
  const [isPublishingPost, setIsPublishingPost] = useState<boolean>(false);
  const feedUploadInputRef = useRef<HTMLInputElement | null>(null);

  const selfCoverSnapshotUrl = useMemo(
    () => readStoredStatusCoverPhotoUrl() || resolveDefaultPlayerPhotoUrl(characterGender, 'cover'),
    [characterGender, portraitVersion],
  );

  const onlineHumanPeers = useMemo(
    () => filterRealHumanOnlinePlayers(nearbyUsers, cleanSelfName, playerUid),
    [nearbyUsers, cleanSelfName, playerUid],
  );

  useEffect(() => {
    if (!isOpen || socialGraph.following.length === 0) {
      setFollowedRemoteProfiles([]);
      return;
    }
    let cancelled = false;
    const ids = socialGraph.following.map((f) => f.id);
    void fetchPlayerProfilesByAccounts(ids).then((profiles) => {
      if (!cancelled) {
        setFollowedRemoteProfiles(profiles);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, socialGraph.following]);

  const followedBuilders = useMemo(() => {
    const remoteById = new Map<string, SearchedPlayerProfile>();
    for (const p of followedRemoteProfiles) {
      remoteById.set(normalizePlayerPrivacyKey(p.nearAccountId), p);
    }
    return socialGraph.following.map((entry) => {
      const key = normalizePlayerPrivacyKey(entry.id);
      const onlinePeer = onlineHumanPeers.find(
        (u) =>
          normalizePlayerPrivacyKey(u.nearAccountId || u.id) === key ||
          normalizePlayerPrivacyKey(u.name) === normalizePlayerPrivacyKey(entry.name),
      );
      const remote = remoteById.get(key);
      const buildingProject =
        onlinePeer?.buildingProject || remote?.buildingProject || entry.buildingProject || '';
      const roleBadge = onlinePeer?.roleBadge || remote?.roleBadge || entry.roleBadge;
      const targetUser: NearbyEntityUser = onlinePeer ?? {
        id: remote?.nearAccountId || entry.id,
        nearAccountId: remote?.nearAccountId || entry.id,
        name: remote?.displayName || entry.name,
        distance: 999,
        isNpc: false,
        roleBadge,
        buildingProject,
        socialX: remote?.socialX,
        socialGithub: remote?.socialGithub,
        socialWebsite: remote?.socialWebsite,
        allowFriendRequests: remote?.allowFriendRequests,
        privateMessages: remote?.privateMessages,
        apartmentVisits: remote?.apartmentVisits,
        showWalletAddressOnProfile: remote?.showWalletAddressOnProfile,
        showThingsOnProfile: remote?.showThingsOnProfile,
      };
      return {
        id: entry.id,
        name: remote?.displayName || onlinePeer?.name || entry.name,
        roleBadge,
        buildingProject,
        isOnline: Boolean(onlinePeer),
        targetUser,
      };
    });
  }, [socialGraph.following, followedRemoteProfiles, onlineHumanPeers]);

  const loadFeed = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsLoading(true);
    const fetched = await fetchCityFeedPosts();
    setPosts(fetched);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadFeed(posts.length === 0);
    const unsubRealtime = subscribeToCityFeedRealtime(() => {
      setPosts(readCachedCityFeedPosts());
    });
    const onLocalFeedUpdated = () => {
      setPosts(readCachedCityFeedPosts());
    };
    window.addEventListener(CITY_FEED_UPDATED_EVENT, onLocalFeedUpdated);
    const clockTimer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      unsubRealtime();
      window.removeEventListener(CITY_FEED_UPDATED_EVENT, onLocalFeedUpdated);
      window.clearInterval(clockTimer);
    };
  }, [isOpen, loadFeed]);

  const isOwnPost = useCallback(
    (post: CityFeedPost): boolean => {
      const aId = post.authorId.trim().toLowerCase();
      const sId = selfActorId.trim().toLowerCase();
      if (aId === sId) return true;
      if (
        playerUid &&
        post.authorNearAccount &&
        post.authorNearAccount.trim().toLowerCase() === playerUid.trim().toLowerCase()
      ) {
        return true;
      }
      return (
        simplifyDisplayName(post.authorName).toLowerCase() === cleanSelfName.toLowerCase() &&
        aId.startsWith('local-')
      );
    },
    [selfActorId, playerUid, cleanSelfName],
  );

  const filteredPosts = useMemo(() => {
    if (filterTab === 'friend') {
      return posts.filter(
        (p) =>
          !isOwnPost(p) &&
          isFriendWith(socialGraph, p.authorNearAccount || p.authorId, p.authorName),
      );
    }
    if (filterTab === 'following') {
      return posts.filter(
        (p) =>
          !isOwnPost(p) &&
          isFollowingPlayer(socialGraph, p.authorNearAccount || p.authorId, p.authorName),
      );
    }
    if (filterTab === 'nearby') {
      const peerNames = new Set(
        onlineHumanPeers.map((u) => simplifyDisplayName(u.name).toLowerCase()),
      );
      const peerIds = new Set(onlineHumanPeers.map((u) => String(u.id).toLowerCase()));
      return posts.filter((p) => {
        if (isOwnPost(p)) return false;
        const pName = simplifyDisplayName(p.authorName).toLowerCase();
        const pId = p.authorId.toLowerCase();
        return peerIds.has(pId) || peerNames.has(pName);
      });
    }
    return posts;
  }, [posts, filterTab, isOwnPost, onlineHumanPeers, socialGraph]);

  const handleToggleLike = async (postId: string) => {
    soundEngine.playUiClick();
    const nextPosts = await toggleLikeCityFeedPost(postId, selfActorId);
    setPosts(nextPosts);
  };

  const handleDelete = async (postId: string) => {
    soundEngine.playUiClick();
    const nextPosts = await deleteCityFeedPost(postId, selfActorId);
    setPosts(nextPosts);
  };

  const handleUploadComposerPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setComposerPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePublishPost = async () => {
    const cleaned = composerText.trim().slice(0, 220);
    if (!cleaned || isPublishingPost) return;
    soundEngine.playUiClick();
    setIsPublishingPost(true);
    const now = Date.now();
    const postId = `cf-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const photoUrl = composerPhotoUrl || undefined;
    try {
      const nextPosts = await publishCityFeedPost({
        id: postId,
        authorId: selfActorId,
        authorNearAccount: playerUid || null,
        authorName: cleanSelfName || 'Buddy',
        authorAvatarUrl: selfAvatarUrl,
        authorTeam: _playerTeam,
        authorGender: characterGender,
        text: cleaned,
        mood: composerMood || undefined,
        location: currentDistrict || 'Central Plaza',
        photoUrl,
        createdAtMs: now,
        likedByIds: [],
        comments: [],
      });
      setPosts(nextPosts);
      setComposerText('');
      setComposerPhotoUrl('');
      setIsComposerOpen(false);
    } finally {
      setIsPublishingPost(false);
    }
  };

  const handleSubmitComment = async (postId: string) => {
    const draft = (commentDrafts[postId] || '').trim().slice(0, 160);
    if (!draft) return;
    soundEngine.playUiClick();
    const nextPosts = await commentCityFeedPost(postId, {
      id: `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: selfActorId,
      authorName: cleanSelfName,
      authorAvatarUrl: selfAvatarUrl,
      text: draft,
      createdAtMs: Date.now(),
    });
    setPosts(nextPosts);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const buildTargetUserForPost = (post: CityFeedPost): NearbyEntityUser => {
    const matchedPeer = onlineHumanPeers.find(
      (u) =>
        String(u.id).toLowerCase() === post.authorId.toLowerCase() ||
        simplifyDisplayName(u.name).toLowerCase() === simplifyDisplayName(post.authorName).toLowerCase(),
    );
    if (matchedPeer) return matchedPeer;
    return {
      id: post.authorNearAccount || post.authorId,
      nearAccountId: post.authorNearAccount || undefined,
      name: post.authorName,
      distance: 0,
      isNpc: false,
      isSelf: isOwnPost(post),
      gender: post.authorGender,
      team: post.authorTeam,
      status: post.text,
    };
  };

  if (!isOpen) return null;

  return (
    <div
      data-city-feed-modal="true"
      className={
        embeddedInPhone
          ? 'relative w-full h-full bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] flex flex-col overflow-hidden'
          : 'relative rounded-[28px] bg-[#0d1217] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-[#dfe5ec] flex flex-col max-h-full overflow-hidden'
      }
    >
      <input
        ref={feedUploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadComposerPhoto}
      />

      {/* Obsidian Header (matches Settings & Backpack) */}
      <div className="px-3.5 py-2.5 bg-[#13191f] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[13px] font-semibold tracking-tight text-white truncate">
              City Feed
            </h2>
            <span className="text-[10.5px] font-mono tabular-nums text-white/45 shrink-0">
              {posts.length}
            </span>
          </div>
          <p className="text-[10.5px] text-white/50 truncate mt-0.5">
            {currentDistrict || 'Central Plaza'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-city-feed-compose-toggle="true"
            onClick={() => {
              soundEngine.playUiClick();
              setIsComposerOpen((prev) => !prev);
            }}
            className={`h-7 px-2.5 rounded-lg border inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              isComposerOpen
                ? 'bg-[#1a222b] text-white border-white/[0.16]'
                : 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#081004] border-[#5cce14]'
            }`}
          >
            {isComposerOpen ? (
              <X className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
            ) : (
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
            )}
            <span>{isComposerOpen ? 'Close' : 'Post'}</span>
          </button>

          <button
            type="button"
            data-city-feed-refresh="true"
            onClick={() => {
              soundEngine.playUiClick();
              void loadFeed(true);
            }}
            aria-label="Refresh City Feed"
            title="Refresh feed"
            className="w-7 h-7 rounded-lg bg-[#1a222b] hover:bg-[#232d39] border border-white/[0.10] text-white/75 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 stroke-[2.1] ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>

          {!embeddedInPhone && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close City Feed"
              className="w-7 h-7 rounded-lg bg-[#1a222b] hover:bg-rose-500/20 border border-white/[0.10] text-white/75 hover:text-rose-300 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Settings-Style Obsidian Segmented Filter Bar */}
      <div className="px-3 pt-2.5 pb-2 bg-[#13191f]/55 border-b border-white/[0.06] shrink-0">
        <div
          role="tablist"
          aria-label="Feed Filter"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.08]"
        >
          {(
            [
              { id: 'all', label: 'All', count: null },
              { id: 'following', label: 'Follow', count: socialGraph.following.length },
              { id: 'nearby', label: 'Nearby', count: onlineHumanPeers.length },
              { id: 'friend', label: 'Friends', count: socialGraph.friends.length },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-city-feed-tab={tab.id}
                onClick={() => {
                  soundEngine.playUiClick();
                  setFilterTab(tab.id);
                }}
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap truncate transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#19212a] text-white border border-white/[0.10] shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                    : 'text-white/55 hover:text-white/85 border border-transparent'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`text-[9.5px] font-mono tabular-nums font-bold ${
                      active ? 'text-[#5cce14]' : 'text-white/35'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Feed Area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-2.5 space-y-2.5">
        {/* City Feed Status Composer */}
        {isComposerOpen && (
          <div
            data-city-feed-composer="true"
            className="rounded-2xl bg-[#13191f] border border-white/[0.10] p-3 space-y-2.5 text-[#dfe5ec] cerria-tab-enter"
          >
            <div className="flex items-start gap-2">
              <div className="w-7 h-7 rounded-full overflow-hidden bg-[#0a0e12] border border-white/[0.14] shrink-0 mt-0.5">
                <img
                  src={selfAvatarUrl}
                  alt={cleanSelfName}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${getPhotoCropClassName(selfAvatarUrl)}`}
                />
              </div>
              <textarea
                rows={2}
                maxLength={220}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    void handlePublishPost();
                  }
                }}
                placeholder={`Share what you're up to in ${currentDistrict || 'Central Plaza'}...`}
                data-city-feed-composer-input="true"
                className="flex-1 min-w-0 resize-none rounded-xl bg-[#0a0e12] border border-white/[0.09] px-2.5 py-2 text-[12px] text-white placeholder:text-white/35 focus:outline-none focus:border-[#5cce14]/55 leading-snug"
              />
            </div>

            {composerPhotoUrl && (
              <div className="relative w-full h-24 rounded-xl overflow-hidden border border-white/[0.10] bg-[#0a0e12]">
                <img
                  src={composerPhotoUrl}
                  alt="Attached preview"
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${getPhotoCropClassName(composerPhotoUrl)}`}
                />
                <button
                  type="button"
                  onClick={() => setComposerPhotoUrl('')}
                  aria-label="Remove attached photo"
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 hover:bg-black text-white border border-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {FEED_MOOD_OPTIONS.map((mood) => {
                const active = composerMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setComposerMood(active ? '' : mood);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#19212a] text-[#5cce14] border-[#5cce14]/50'
                        : 'bg-[#0a0e12] text-white/55 border-white/[0.08] hover:text-white/85'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setComposerPhotoUrl((prev) => (prev ? '' : selfCoverSnapshotUrl));
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    composerPhotoUrl === selfCoverSnapshotUrl
                      ? 'bg-[#4bcc00]/15 text-[#6ee028] border-[#5cce14]/40'
                      : 'bg-[#1a222b] text-white/80 border-white/[0.10] hover:bg-[#232d39]'
                  }`}
                >
                  <ImageIcon className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                  <span>{composerPhotoUrl ? 'Clear photo' : 'Snapshot'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    feedUploadInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a222b] hover:bg-[#232d39] text-white/80 border border-white/[0.10] text-[10px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>

              <button
                type="button"
                data-city-feed-submit-post="true"
                disabled={!composerText.trim() || isPublishingPost}
                onClick={() => void handlePublishPost()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] disabled:bg-white/[0.08] disabled:text-white/30 text-[#081004] text-[10.5px] font-bold cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3 h-3 stroke-[2.2]" aria-hidden="true" />
                <span>{isPublishingPost ? 'Posting...' : 'Post'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Followed Builders' "Building —" Project Status Strip */}
        {(filterTab === 'all' || filterTab === 'following') && followedBuilders.length > 0 && (
          <div
            data-city-feed-following-builders="true"
            className="rounded-2xl bg-[#13191f] border border-white/[0.08] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[10.5px] font-semibold text-white/80">
                Builders you follow
              </span>
              <span className="text-[10px] font-mono tabular-nums text-white/45">
                {followedBuilders.length} following
              </span>
            </div>
            <div className="space-y-1.5">
              {followedBuilders.map((builder) => (
                <button
                  key={builder.id}
                  type="button"
                  data-city-feed-followed-builder={builder.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenPlayerProfile?.(builder.targetUser);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.07] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RoleBadgeCircle roleId={builder.roleBadge} size="xs" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{simplifyDisplayName(builder.name)}</span>
                        {builder.isOnline && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#5cce14] shrink-0" />
                        )}
                      </div>
                      <div className="text-[10.5px] text-white/55 truncate">
                        {builder.buildingProject ? (
                          <>
                            Building —{' '}
                            <span className="font-semibold text-white/90">
                              {builder.buildingProject}
                            </span>
                          </>
                        ) : (
                          <span className="text-white/40">Following their City Feed updates</span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Live Online Citizens Quick Strip */}
        {onlineHumanPeers.length > 0 && (
          <div className="rounded-2xl bg-[#13191f] border border-white/[0.08] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-white/50">
              <span className="flex items-center gap-1.5 text-white/80 font-semibold">
                <Users className="w-3.5 h-3.5 text-[#5cce14]" aria-hidden="true" />
                <span>Players nearby</span>
              </span>
              <span className="font-mono tabular-nums text-white/55">
                {onlineHumanPeers.length} online
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {onlineHumanPeers.map((peer) => {
                const peerLabel = simplifyDisplayName(peer.name);
                const peerAvatar = resolveAuthorPhoto(
                  undefined,
                  peer.gender === 'female' ? 'female' : 'male',
                  peerLabel,
                );
                return (
                  <button
                    key={String(peer.id)}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenPlayerProfile?.(peer);
                    }}
                    className="flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-full bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.09] transition-colors cursor-pointer shrink-0"
                  >
                    <span className="w-6 h-6 rounded-full overflow-hidden bg-[#1a222b] shrink-0">
                      <img
                        src={peerAvatar}
                        alt={peerLabel}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full ${getPhotoCropClassName(peerAvatar)}`}
                      />
                    </span>
                    <span className="text-[11px] font-semibold text-white/90 whitespace-nowrap max-w-[90px] truncate">
                      {peerLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Feed Timeline */}
        {isLoading && filteredPosts.length === 0 ? (
          <div className="rounded-2xl bg-[#13191f] border border-white/[0.08] py-8 px-4 text-center text-[11.5px] font-medium text-white/55">
            Loading player feed...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-2xl bg-[#13191f] border border-white/[0.08] py-8 px-4 text-center space-y-1.5">
            <div className="text-[12.5px] font-semibold text-white">
              {filterTab === 'following'
                ? socialGraph.following.length === 0
                  ? 'You are not following anyone yet'
                  : 'No City Feed announcements from followed builders yet'
                : filterTab === 'nearby'
                  ? 'No posts from nearby players yet'
                  : filterTab === 'friend'
                    ? socialGraph.friends.length === 0
                      ? 'You do not have any friends yet'
                      : 'No posts from friends yet'
                    : 'No posts in City Feed yet'}
            </div>
            <p className="text-[11px] text-white/50 leading-relaxed">
              {filterTab === 'following'
                ? 'Follow builders from their profile card or search results to see what they are building and their announcements here.'
                : filterTab === 'friend'
                  ? 'Add friends from player profiles or contacts to see their City Feed updates here.'
                  : `Tap Post above to share what you are doing in ${currentDistrict || 'Central Plaza'} so other players can see and reply.`}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 pb-1">
            {filteredPosts.map((post) => {
              const own = isOwnPost(post);
              const liked = post.likedByIds.includes(selfActorId);
              const likeCount = post.likedByIds.length;
              const commentCount = post.comments.length;
              const authorLabel = simplifyDisplayName(post.authorName);
              const avatarSrc = resolveAuthorPhoto(
                post.authorAvatarUrl,
                post.authorGender,
                authorLabel,
              );
              const isCommentsOpen = openCommentsPostId === post.id;

              return (
                <article
                  key={post.id}
                  data-city-feed-post={post.id}
                  className="rounded-2xl bg-[#13191f] border border-white/[0.08] p-3 space-y-2.5 text-[#dfe5ec]"
                >
                  {/* Author Header Row */}
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenPlayerProfile?.(buildTargetUserForPost(post));
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-[#0a0e12] border border-white/[0.14] shrink-0">
                        <img
                          src={avatarSrc}
                          alt={authorLabel}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full ${getPhotoCropClassName(avatarSrc)}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-white group-hover:text-[#5cce14] transition-colors truncate">
                          {authorLabel}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10.5px] text-white/50 truncate">
                          <span>{post.authorTeam === 'red' ? 'Red Squad' : 'Blue Squad'}</span>
                          {post.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{post.location}</span>
                              </span>
                            </>
                          )}
                          {post.mood && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{post.mood}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums shrink-0">
                            {formatRelativeTime(post.createdAtMs, nowMs)}
                          </span>
                        </div>
                      </div>
                    </button>

                    {own && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(post.id)}
                        aria-label="Delete post"
                        title="Delete post"
                        className="w-7 h-7 rounded-lg bg-[#0a0e12] hover:bg-rose-500/20 border border-white/[0.08] text-white/45 hover:text-rose-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5 stroke-[2]" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Body Text */}
                  <p className="text-[12.5px] text-white/85 leading-relaxed break-words">
                    {post.text}
                  </p>

                  {/* Optional Attached Image */}
                  {post.photoUrl && !brokenPhotoIds[post.id] && (
                    <div className="w-full rounded-xl overflow-hidden border border-white/[0.09] bg-[#0a0e12]">
                      <img
                        src={post.photoUrl}
                        alt={`${authorLabel} snapshot`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenPhotoIds((prev) => ({ ...prev, [post.id]: true }))
                        }
                        className="w-full h-auto max-h-[380px] object-contain mx-auto block"
                      />
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-city-feed-like={post.id}
                        onClick={() => void handleToggleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer transition-colors border ${
                          liked
                            ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                            : 'bg-[#0a0e12] text-white/70 border-white/[0.08] hover:bg-[#19212a] hover:text-white'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 stroke-[2.1] ${
                            liked ? 'fill-rose-400 text-rose-400' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{likeCount}</span>
                      </button>

                      <button
                        type="button"
                        data-city-feed-comment-toggle={post.id}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setOpenCommentsPostId((prev) => (prev === post.id ? null : post.id));
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer transition-colors border ${
                          isCommentsOpen
                            ? 'bg-[#19212a] text-white border-white/[0.18]'
                            : 'bg-[#0a0e12] text-white/70 border-white/[0.08] hover:bg-[#19212a] hover:text-white'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5 stroke-[2.1]" aria-hidden="true" />
                        <span>{commentCount}</span>
                      </button>
                    </div>

                    {!own && onStartWhisper && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onStartWhisper(buildTargetUserForPost(post));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a222b] hover:bg-[#232d39] border border-white/[0.10] text-[10.5px] font-semibold text-white/85 hover:text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3 h-3 stroke-[2]" aria-hidden="true" />
                        <span>Whisper</span>
                      </button>
                    )}
                  </div>

                  {/* Expandable Comments Section */}
                  {isCommentsOpen && (
                    <div className="pt-2 border-t border-white/[0.07] space-y-2">
                      {post.comments.length > 0 ? (
                        <div className="space-y-1.5">
                          {post.comments.map((c) => {
                            const cAvatar = resolveAuthorPhoto(
                              c.authorAvatarUrl,
                              'male',
                              c.authorName,
                            );
                            return (
                              <div
                                key={c.id}
                                className="flex items-start gap-2 rounded-xl bg-[#0a0e12] border border-white/[0.07] px-2.5 py-1.5"
                              >
                                <div className="w-5 h-5 rounded-full overflow-hidden bg-[#1a222b] shrink-0 mt-0.5">
                                  <img
                                    src={cAvatar}
                                    alt={c.authorName}
                                    referrerPolicy="no-referrer"
                                    className={`w-full h-full ${getPhotoCropClassName(cAvatar)}`}
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[10.5px]">
                                    <span className="font-semibold text-white truncate">
                                      {simplifyDisplayName(c.authorName)}
                                    </span>
                                    <span className="text-white/40 tabular-nums shrink-0">
                                      {formatRelativeTime(c.createdAtMs, nowMs)}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-white/75 break-words leading-snug">
                                    {c.text}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-white/45 px-1">
                          No replies yet.
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={160}
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSubmitComment(post.id);
                            }
                          }}
                          placeholder="Write a reply..."
                          className="flex-1 min-w-0 rounded-lg bg-[#0a0e12] border border-white/[0.09] px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:outline-none focus:border-[#5cce14]/55"
                        />
                        <button
                          type="button"
                          disabled={!(commentDrafts[post.id] || '').trim()}
                          onClick={() => void handleSubmitComment(post.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] disabled:bg-white/[0.08] disabled:text-white/30 text-[#081004] font-bold text-[10.5px] cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
