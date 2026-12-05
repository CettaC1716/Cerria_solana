import React, { useId } from 'react';
import type { DailyMissionId } from '../game/cerriaDailyMissions';

export const DailyMissionArtwork: React.FC<{
  missionId: DailyMissionId;
  className?: string;
}> = ({ missionId, className = 'w-11 h-11' }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  switch (missionId) {
    case 'meet_hana':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_bag`} x1="16" y1="22" x2="48" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="55%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
            <linearGradient id={`${uid}_star`} x1="38" y1="10" x2="54" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          {/* Boutique Shopping Bag */}
          <path
            d="M23 24v-4.5c0-5 4-9 9-9s9 4 9 9V24"
            stroke="#0f172a"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M15 24h34l3 27a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4l3-27Z"
            fill={`url(#${uid}_bag)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="30" r="2" fill="#ffe4e6" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="40" cy="30" r="2" fill="#ffe4e6" stroke="#0f172a" strokeWidth="1.5" />
          {/* Greeting Sparkle Badge */}
          <path
            d="M47 10l2.2 5.2L54.5 17l-5.3 1.8L47 24l-2.2-5.2L39.5 17l5.3-1.8L47 10Z"
            fill={`url(#${uid}_star)`}
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Subtle Emblem */}
          <path
            d="M25.5 41.5c2.2 2.4 10.8 2.4 13 0"
            stroke="#fff1f2"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'meet_kai':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_hat`} x1="16" y1="16" x2="46" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={`${uid}_brim`} x1="10" y1="36" x2="54" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <ellipse cx="30" cy="41" rx="22" ry="7" fill={`url(#${uid}_brim)`} stroke="#0f172a" strokeWidth="2.2" />
          <path
            d="M17.5 38C18.5 24 23 17 30 17s11.5 7 12.5 21H17.5Z"
            fill={`url(#${uid}_hat)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M18 33.5h24v4.5H18v-4.5Z" fill="#0ea5e9" stroke="#0f172a" strokeWidth="1.9" />
          <path d="M23 22.5c2.2-2.2 5.2-3 8.2-2.4" stroke="#fef9c3" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          {/* Lifebuoy */}
          <circle cx="47" cy="46" r="9.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="47" cy="46" r="4.2" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.8" />
          <path d="M47 36.8v4.8M47 50.4v4.8M37.8 46h4.8M51.4 46h4.8" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'work_cafe':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_cup`} x1="16" y1="22" x2="46" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <linearGradient id={`${uid}_coffee`} x1="18" y1="20" x2="44" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <ellipse cx="31" cy="52" rx="21" ry="5.2" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2.2" />
          <path
            d="M44 27.5h4.8c3.2 0 5.4 2.4 5.4 5.4s-2.2 5.4-5.4 5.4H44"
            stroke="#0f172a"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M17 24h28v14.5c0 8.5-6 13-14 13s-14-4.5-14-13V24Z"
            fill={`url(#${uid}_cup)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <ellipse cx="31" cy="24" rx="14" ry="4.8" fill={`url(#${uid}_coffee)`} stroke="#0f172a" strokeWidth="2" />
          <path
            d="M31 26.8c-3-1.6-4.7-3-4.7-4.4 0-1.2 1-2.1 2.2-2.1 1 0 1.8.5 2.5 1.2.7-.7 1.5-1.2 2.5-1.2 1.2 0 2.2.9 2.2 2.1 0 1.4-1.7 2.8-4.7 4.4Z"
            fill="#fef3c7"
          />
          <path
            d="M24 14.5c0-2.8 2.8-3 2.8-5.8M32 13.2c0-2.8 2.8-3 2.8-5.8M39 14.8c0-2.4 2.4-2.6 2.4-5"
            stroke="#fde68a"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.9"
          />
        </svg>
      );

    case 'go_fishing':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_fish`} x1="15" y1="22" x2="50" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <path
            d="M10 50c5-3.8 10-3.8 15 0s10 3.8 15 0 10-3.8 14 0"
            stroke="#38bdf8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M15 33c5-10 18-14 27-7l9-6-3 12 4 11-10-5c-8 6-22 3-27-5Z"
            fill={`url(#${uid}_fish)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M27.5 21.5c5-5 10-5 12 0"
            fill="#a3e635"
            stroke="#0f172a"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M29 29c2.5 2.5 2.5 6.5 0 9" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <circle cx="22.5" cy="31" r="2.7" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="22.2" cy="31" r="1.15" fill="#0f172a" />
          {/* Bobber */}
          <circle cx="49" cy="14" r="5.5" fill="#ef4444" stroke="#0f172a" strokeWidth="2" />
          <path d="M43.5 14a5.5 5.5 0 0 0 11 0h-11Z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
        </svg>
      );

    case 'buy_house':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_deed`} x1="12" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
            <linearGradient id={`${uid}_key`} x1="36" y1="30" x2="56" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {/* House Deed Document */}
          <rect
            x="12"
            y="10"
            width="34"
            height="42"
            rx="6"
            fill={`url(#${uid}_deed)`}
            stroke="#0f172a"
            strokeWidth="2.2"
          />
          {/* Tiny House Crest on Deed */}
          <path
            d="M21 25l8-6.5 8 6.5v8.5H21V25Z"
            fill="#fb923c"
            stroke="#0f172a"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <rect x="27" y="27.5" width="4" height="6" rx="0.8" fill="#fef3c7" stroke="#0f172a" strokeWidth="1.4" />
          <path d="M19 39.5h15M19 44.5h11" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          {/* Golden Key Overlay */}
          <circle cx="46" cy="40" r="8.5" fill={`url(#${uid}_key)`} stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="46" cy="40" r="3" fill="#1e293b" />
          <path
            d="M46 48.5v7.5m0-3h4.5m-4.5 2.8h3.5"
            stroke="#f59e0b"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M46 48.5v7.5m0-3h4.5m-4.5 2.8h3.5"
            stroke="#0f172a"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'claim_plot_house':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_card`} x1="10" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
          </defs>
          {/* Apartment Smart Keycard */}
          <rect
            x="9"
            y="16"
            width="42"
            height="30"
            rx="6"
            fill={`url(#${uid}_card)`}
            stroke="#0f172a"
            strokeWidth="2.2"
          />
          <rect x="14" y="23" width="10" height="8" rx="2" fill="#fde68a" stroke="#0f172a" strokeWidth="1.6" />
          <path d="M14 37.5h16M29 25h15M29 30.5h11" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
          {/* Emerald Activated Seal */}
          <circle cx="47" cy="44" r="10.5" fill="#10b981" stroke="#0f172a" strokeWidth="2.2" />
          <path
            d="M42.5 44.2l3 3.1 6.2-6.4"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'buy_scooter':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_body`} x1="16" y1="22" x2="48" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5eead4" />
              <stop offset="100%" stopColor="#0d9488" />
            </linearGradient>
          </defs>
          {/* Ground line */}
          <path d="M10 52h44" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
          {/* Rear & Front Wheels */}
          <circle cx="19" cy="45" r="7" fill="#1e293b" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="19" cy="45" r="2.8" fill="#cbd5e1" />
          <circle cx="46" cy="45" r="7" fill="#1e293b" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="46" cy="45" r="2.8" fill="#cbd5e1" />
          {/* Scooter Chassis & Deck */}
          <path
            d="M15 39c0-5.5 4.2-9 10-9h6l3 10h8l-3-18h5"
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 39.5c0-5.2 4.3-9 10-9h5.8l3.5 11.5H14.5v-2.5Z"
            fill={`url(#${uid}_body)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Saddle */}
          <path d="M17.5 29.5h11.5" stroke="#78350f" strokeWidth="4.2" strokeLinecap="round" />
          {/* Handlebar Stem & Lamp */}
          <path d="M45 41l-4.5-21h5.5" stroke="#e2e8f0" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M45 41l-4.5-21h5.5" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="47.5" cy="21" r="3.4" fill="#fef08a" stroke="#0f172a" strokeWidth="1.8" />
        </svg>
      );

    case 'visit_claimed_house':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}_roof`} x1="10" y1="12" x2="54" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fdba74" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
            <linearGradient id={`${uid}_wall`} x1="15" y1="30" x2="49" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
          </defs>
          <rect x="40" y="14" width="6" height="10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
          <polygon
            points="10,30 32,12 54,30"
            fill={`url(#${uid}_roof)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x="15"
            y="30"
            width="34"
            height="22"
            fill={`url(#${uid}_wall)`}
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="27" y="37" width="10" height="15" fill="#92400e" stroke="#0f172a" strokeWidth="2" />
          <circle cx="34.5" cy="45" r="1.25" fill="#fde047" />
          <rect x="19" y="35" width="5.5" height="6" fill="#7dd3fc" stroke="#0f172a" strokeWidth="1.8" />
          <rect x="39.5" y="35" width="5.5" height="6" fill="#7dd3fc" stroke="#0f172a" strokeWidth="1.8" />
          <rect x="9" y="51" width="46" height="4.2" rx="2" fill="#34d399" stroke="#0f172a" strokeWidth="2" />
        </svg>
      );
  }
};
