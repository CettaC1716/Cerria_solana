import React from 'react';

interface HanaSvgPortraitProps {
  className?: string;
}

/**
 * Clean stylized SVG bust of Hana (West Plaza Host) used in onboarding coach
 * bubbles, the Wallet Swap guide, and the Cerria Tester Welcome Pass.
 */
export const HanaSvgPortrait: React.FC<HanaSvgPortraitProps> = ({ className = 'w-12 h-12' }) => (
  <svg
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="hanaBgGrad" x1="8" y1="6" x2="88" y2="90" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="52%" stopColor="#fda4af" />
        <stop offset="100%" stopColor="#c084fc" />
      </linearGradient>
      <linearGradient id="hanaHairGrad" x1="22" y1="14" x2="74" y2="76" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4c1d24" />
        <stop offset="100%" stopColor="#271019" />
      </linearGradient>
      <linearGradient id="hanaJacketGrad" x1="20" y1="66" x2="76" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f8fafc" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </linearGradient>
    </defs>

    {/* Backdrop badge */}
    <circle cx="48" cy="48" r="46" fill="url(#hanaBgGrad)" />
    <circle cx="48" cy="48" r="44.5" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="2" />

    {/* Back hair / ponytail */}
    <path
      d="M23 44C21 26 32 14 48 14C64 14 75 26 73 44C72 56 68 67 64 72H32C28 67 24 56 23 44Z"
      fill="url(#hanaHairGrad)"
    />
    <path
      d="M68 38C76 41 80 50 77 61C75 66 70 69 66 67C68 58 68 48 68 38Z"
      fill="#381520"
    />

    {/* Shoulders & stylish plaza jacket */}
    <path
      d="M17 88C20 72 31 66 48 66C65 66 76 72 79 88C71 93 60 95 48 95C36 95 25 93 17 88Z"
      fill="url(#hanaJacketGrad)"
    />
    {/* Coral scarf / collar accent */}
    <path
      d="M37 66L48 77L59 66C55 68 41 68 37 66Z"
      fill="#fb7185"
    />
    {/* Gold lapel pin */}
    <circle cx="57" cy="76" r="2.6" fill="#fbbf24" stroke="#ffffff" strokeWidth="1" />

    {/* Neck */}
    <rect x="42.5" y="57" width="11" height="12" rx="5.5" fill="#fbd3b6" />

    {/* Face */}
    <path
      d="M31 41C31 29.5 38.5 23 48 23C57.5 23 65 29.5 65 41C65 53 57.5 61 48 61C38.5 61 31 53 31 41Z"
      fill="#ffe0c8"
    />

    {/* Soft cheek blush */}
    <ellipse cx="37.5" cy="48.5" rx="4.2" ry="2.2" fill="#fb7185" fillOpacity="0.32" />
    <ellipse cx="58.5" cy="48.5" rx="4.2" ry="2.2" fill="#fb7185" fillOpacity="0.32" />

    {/* Eyes */}
    <ellipse cx="40.5" cy="43" rx="2.6" ry="3.1" fill="#1e1b2e" />
    <ellipse cx="55.5" cy="43" rx="2.6" ry="3.1" fill="#1e1b2e" />
    <circle cx="41.4" cy="41.8" r="1" fill="#ffffff" />
    <circle cx="56.4" cy="41.8" r="1" fill="#ffffff" />

    {/* Gentle brows */}
    <path d="M36.5 37.5C38.5 36.2 41.8 36.2 43.8 37.3" stroke="#3b1822" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M52.2 37.3C54.2 36.2 57.5 36.2 59.5 37.5" stroke="#3b1822" strokeWidth="1.6" strokeLinecap="round" />

    {/* Warm smile */}
    <path
      d="M43.5 52C45.3 54.4 50.7 54.4 52.5 52"
      stroke="#c2415c"
      strokeWidth="2"
      strokeLinecap="round"
    />

    {/* Front bangs & side framing locks */}
    <path
      d="M28 38C29 22 37 15 48 15C59 15 67 22 68 38C64 31 59 27 53 26C50 31 44 33 38 33C34 33 30.5 35 28 38Z"
      fill="url(#hanaHairGrad)"
    />
    {/* Hairpin sparkle */}
    <rect
      x="56"
      y="23"
      width="8"
      height="3"
      rx="1.5"
      transform="rotate(24 56 23)"
      fill="#fde047"
    />
  </svg>
);
