import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Play, X } from 'lucide-react';

export type EntryInfoPanelId = 'roadmap' | 'trailer' | 'whats_inside' | 'community';

const ENTRY_INFO_BUTTONS: ReadonlyArray<{ id: EntryInfoPanelId; label: string }> = [
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'trailer', label: 'Trailer' },
  { id: 'whats_inside', label: "What's Inside" },
  { id: 'community', label: 'Community' },
];

const ROADMAP_LIVE_NOW: readonly string[] = [
  'Explore the city together',
  'Solana wallets & live CoinGecko prices',
  'Homes you can decorate',
  'Shops on rented lots with Solana Blinks',
  'Fishing at the harbour',
  'Daily missions & citizen jobs',
  'Cafe shifts & Token Check phone app',
  'Warzone mini-game & city tram rides',
];

const ROADMAP_COMING_NEXT: readonly string[] = [
  'First Atelier Drop editions on Solana',
  'Expanded CoinGecko market telemetry',
  'Community gatherings',
  'More missions & errands',
  'New outfits & furniture',
];

const WHATS_INSIDE_ITEMS: ReadonlyArray<{ title: string; description: string }> = [
  {
    title: 'A living city',
    description: 'Walk, ride, and hang out with real players.',
  },
  {
    title: 'Solana & CoinGecko economy',
    description: 'Connect a Solana wallet, inspect tokens with live CoinGecko data, and share Solana Blinks.',
  },
  {
    title: 'Your own home',
    description: 'Decorate your apartment and invite friends over.',
  },
  {
    title: 'Open a shop',
    description: 'Rent a lot, place a building, make it yours.',
  },
  {
    title: 'Fishing at the harbour',
    description: 'Cast a line with Kai and sell your catch.',
  },
  {
    title: 'Daily missions',
    description: 'Small quests, citizen jobs, and cafe shifts pay your way.',
  },
  {
    title: 'Warzone',
    description: 'A mini-game for when you want some action.',
  },
];

const COMMUNITY_LINKS: ReadonlyArray<{
  name: string;
  handle: string;
  description: string;
  href: string;
}> = [
  {
    name: 'X (Twitter)',
    handle: '@CerriaLife',
    description: 'News, updates, and event announcements.',
    href: 'https://x.com/CerriaLife',
  },
  {
    name: 'GitHub',
    handle: 'github.com/CettaC1716/cerria',
    description: 'Cerria is open source — read the code.',
    href: 'https://github.com/CettaC1716/cerria',
  },
  {
    name: 'Solana Ecosystem',
    handle: 'solana.com',
    description: 'Powered by Solana wallets, Solscan verification, and shareable Blinks.',
    href: 'https://solana.com',
  },
  {
    name: 'CoinGecko',
    handle: 'coingecko.com',
    description: 'Live SOL/USDC market pulse and Token Check insights in Cerria.',
    href: 'https://www.coingecko.com',
  },
];

const PANEL_TITLES: Record<EntryInfoPanelId, string> = {
  roadmap: 'Roadmap',
  trailer: 'Trailer',
  whats_inside: "What's Inside",
  community: 'Community',
};

const DEFAULT_TRAILER_VIDEO_PATH = '/assets/cerria-announcement-trailer.mp4';
const TRAILER_POSTER_PATH = '/assets/kiosk/glass_modern_exterior.jpg';

function resolveTrailerVideoSrc(): string {
  const configured = (import.meta.env.VITE_TRAILER_VIDEO_URL ?? '').trim();
  return configured || DEFAULT_TRAILER_VIDEO_PATH;
}

export interface EntryScreenInfoButtonsProps {
  activePanel: EntryInfoPanelId | null;
  onSelectPanel: (panel: EntryInfoPanelId) => void;
  compact?: boolean;
}

export const EntryScreenInfoButtons: React.FC<EntryScreenInfoButtonsProps> = ({
  activePanel,
  onSelectPanel,
  compact = false,
}) => {
  return (
    <nav
      aria-label="About Cerria"
      data-entry-info-buttons="true"
      className={`flex flex-wrap items-center justify-center gap-2 ${compact ? 'mt-0.5' : 'mt-1'}`}
    >
      {ENTRY_INFO_BUTTONS.map((item) => {
        const isActive = activePanel === item.id;
        return (
          <button
            key={item.id}
            type="button"
            data-entry-info-btn={item.id}
            aria-haspopup="dialog"
            aria-expanded={isActive}
            onClick={() => onSelectPanel(item.id)}
            className={`rounded-full bg-[#0F1320]/95 hover:bg-[#182036] text-white font-semibold tracking-wide whitespace-nowrap shrink-0 cursor-pointer border transition-all duration-150 shadow-[0_6px_18px_rgba(0,0,0,0.42)] hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b8ff3c] ${
              compact
                ? 'px-3 py-1 text-[11px]'
                : 'px-3.5 sm:px-4 py-1.5 text-[12px] sm:text-[13px]'
            } ${
              isActive
                ? 'border-[#b8ff3c]/70 ring-1 ring-[#b8ff3c]/35'
                : 'border-white/14 hover:border-white/28'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
};

export interface EntryScreenInfoModalProps {
  activePanel: EntryInfoPanelId | null;
  onClose: () => void;
}

export const EntryScreenInfoModal: React.FC<EntryScreenInfoModalProps> = ({
  activePanel,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isTrailerPlaying, setIsTrailerPlaying] = useState(false);
  const [trailerUnavailable, setTrailerUnavailable] = useState(false);
  const trailerVideoSrc = resolveTrailerVideoSrc();

  useEffect(() => {
    if (!activePanel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activePanel, onClose]);

  useEffect(() => {
    if (activePanel !== 'trailer') {
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
      setIsTrailerPlaying(false);
      setTrailerUnavailable(false);
    }
  }, [activePanel]);

  if (!activePanel) return null;

  const handlePlayTrailer = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    setTrailerUnavailable(false);
    setIsTrailerPlaying(true);
    void videoEl.play().catch(() => {
      setIsTrailerPlaying(false);
      setTrailerUnavailable(true);
    });
  };

  const title = PANEL_TITLES[activePanel];
  const modalWidthClass =
    activePanel === 'trailer'
      ? 'max-w-[700px]'
      : activePanel === 'roadmap'
        ? 'max-w-[600px]'
        : 'max-w-[560px]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-info-modal-title"
      data-entry-info-modal={activePanel}
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-black/68 pointer-events-auto select-text cerria-backdrop-fade"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`relative w-full ${modalWidthClass} max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-[28px] bg-[#0D101A] border border-white/12 shadow-[0_28px_72px_rgba(0,0,0,0.78)] text-white overflow-hidden cerria-modal-enter font-['Plus_Jakarta_Sans','Barlow',sans-serif]`}
      >
        {/* Modal Header: Top-left title + lime-green underline accent, top-right circular X close button */}
        <div className="flex items-start justify-between gap-4 px-6 sm:px-7 pt-6 sm:pt-7 pb-4 shrink-0">
          <div>
            <h2
              id="entry-info-modal-title"
              className="text-[22px] sm:text-[26px] font-bold tracking-tight text-white leading-tight"
            >
              {title}
            </h2>
            <div
              aria-hidden="true"
              className="mt-2.5 h-[3px] w-11 rounded-full bg-[#b8ff3c]"
            />
          </div>

          <button
            type="button"
            data-entry-info-close="true"
            onClick={onClose}
            aria-label="Close panel"
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/12 text-white/90 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b8ff3c]"
          >
            <X className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Panel Body */}
        <div className="px-6 sm:px-7 pb-6 sm:pb-7 pt-1 overflow-y-auto">
          {activePanel === 'roadmap' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
              <div>
                <h3 className="text-[13px] font-semibold tracking-wide text-white/60 mb-3.5">
                  Live now
                </h3>
                <ul className="space-y-2.5">
                  {ROADMAP_LIVE_NOW.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-[14.5px] leading-snug text-white/92"
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#b8ff3c] shrink-0 mt-[7px]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="sm:border-l sm:border-white/8 sm:pl-8">
                <h3 className="text-[13px] font-semibold tracking-wide text-white/60 mb-3.5">
                  Coming next
                </h3>
                <ul className="space-y-2.5">
                  {ROADMAP_COMING_NEXT.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-[14.5px] leading-snug text-white/92"
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#b8ff3c] shrink-0 mt-[7px]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activePanel === 'trailer' && (
            <div>
              <div className="relative aspect-video w-full rounded-[18px] overflow-hidden bg-[#070910] border border-white/10">
                <video
                  ref={videoRef}
                  src={trailerVideoSrc}
                  poster={TRAILER_POSTER_PATH}
                  playsInline
                  preload="metadata"
                  controls={isTrailerPlaying && !trailerUnavailable}
                  onEnded={() => setIsTrailerPlaying(false)}
                  onError={() => {
                    if (isTrailerPlaying) {
                      setIsTrailerPlaying(false);
                      setTrailerUnavailable(true);
                    }
                  }}
                  className="w-full h-full object-cover"
                />

                {!isTrailerPlaying && !trailerUnavailable && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-[#070910]/70 via-[#070910]/25 to-[#070910]/35">
                    <button
                      type="button"
                      data-entry-trailer-play="true"
                      onClick={handlePlayTrailer}
                      aria-label="Play Cerria Official Announcement Trailer"
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#b8ff3c] hover:bg-[#ccff66] text-[#0D101A] shadow-[0_14px_34px_rgba(0,0,0,0.62)] ring-4 ring-white/20 flex items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
                    >
                      <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-[#0D101A] ml-1" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {trailerUnavailable && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#070910]/90">
                    <p className="text-[14px] text-white/85 max-w-sm leading-relaxed">
                      The trailer video isn&apos;t loaded here yet. You can watch the announcement
                      over on our X page.
                    </p>
                    <a
                      href="https://x.com/CerriaLife"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#b8ff3c] hover:bg-[#ccff66] text-[#0D101A] px-4 py-2 text-[13px] font-semibold transition-colors"
                    >
                      <span>Watch on @CerriaLife</span>
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>

              <p className="mt-3.5 text-center text-[14px] font-medium text-white/75">
                Cerria — Official Announcement Trailer
              </p>
            </div>
          )}

          {activePanel === 'whats_inside' && (
            <ul className="divide-y divide-white/8">
              {WHATS_INSIDE_ITEMS.map((item) => (
                <li key={item.title} className="py-3 first:pt-0.5 last:pb-0.5">
                  <p className="text-[14.5px] leading-relaxed text-white/82">
                    <strong className="font-semibold text-white">{item.title}</strong>
                    <span className="text-white/45 mx-1.5">—</span>
                    <span>{item.description}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}

          {activePanel === 'community' && (
            <div>
              <ul className="divide-y divide-white/8">
                {COMMUNITY_LINKS.map((link) => (
                  <li key={link.name} className="first:pt-0">
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-4 py-3.5 -mx-2 px-2 rounded-xl hover:bg-white/[0.045] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b8ff3c]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[15px] font-semibold text-white group-hover:text-[#b8ff3c] transition-colors">
                            {link.name}
                          </span>
                          <span className="text-[13px] font-medium text-white/55">
                            {link.handle}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[13.5px] text-white/75 leading-snug">
                          {link.description}
                        </p>
                      </div>
                      <ArrowUpRight
                        className="w-4 h-4 text-white/40 group-hover:text-[#b8ff3c] shrink-0 mt-1 transition-colors"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                ))}
              </ul>

              <p className="mt-5 pt-4 border-t border-white/8 text-[13.5px] text-white/65 leading-relaxed">
                Say hi on X — every new face makes the city warmer.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
