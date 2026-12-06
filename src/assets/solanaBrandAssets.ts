import React from 'react';

/**
 * Self-hosted Solana brand assets (zero external network dependency).
 * Provides SVG path primitives, inline SVG strings, data URIs (drop-in for Hero badge),
 * and React components usable in `.ts` and `.tsx` modules.
 */

export const SOLANA_GRADIENT_COLORS = {
  start: '#00FFA3',
  mid: '#03E1FF',
  end: '#DC1FFF',
  purple: '#9945FF',
  mint: '#14F195',
} as const;

export const SOLANA_MARK_VIEWBOX = '0 0 397.7 311.7';

/**
 * Official 3-bar Solana parallelogram geometry on a 397.7 x 311.7 viewBox.
 */
export const SOLANA_MARK_PATHS = {
  bottom:
    'M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z',
  top:
    'M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z',
  middle:
    'M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z',
} as const;

function encodeSvgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(compact)}`;
}

export const SOLANA_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SOLANA_MARK_VIEWBOX}" fill="none">
  <defs>
    <linearGradient id="sol-mark-grad" x1="360.879" y1="351.455" x2="141.213" y2="-69.294" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${SOLANA_GRADIENT_COLORS.start}" />
      <stop offset="0.5" stop-color="${SOLANA_GRADIENT_COLORS.mid}" />
      <stop offset="1" stop-color="${SOLANA_GRADIENT_COLORS.end}" />
    </linearGradient>
  </defs>
  <path d="${SOLANA_MARK_PATHS.bottom}" fill="url(#sol-mark-grad)" />
  <path d="${SOLANA_MARK_PATHS.top}" fill="url(#sol-mark-grad)" />
  <path d="${SOLANA_MARK_PATHS.middle}" fill="url(#sol-mark-grad)" />
</svg>`;

export const SOLANA_WORDMARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 64" fill="none">
  <defs>
    <linearGradient id="sol-wm-grad" x1="68" y1="58" x2="8" y2="6" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${SOLANA_GRADIENT_COLORS.start}" />
      <stop offset="0.5" stop-color="${SOLANA_GRADIENT_COLORS.mid}" />
      <stop offset="1" stop-color="${SOLANA_GRADIENT_COLORS.end}" />
    </linearGradient>
  </defs>
  <g transform="translate(8 10) scale(0.145)">
    <path d="${SOLANA_MARK_PATHS.bottom}" fill="url(#sol-wm-grad)" />
    <path d="${SOLANA_MARK_PATHS.top}" fill="url(#sol-wm-grad)" />
    <path d="${SOLANA_MARK_PATHS.middle}" fill="url(#sol-wm-grad)" />
  </g>
  <text x="80" y="42" fill="#FFFFFF" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="31" font-weight="800" letter-spacing="5.5">SOLANA</text>
</svg>`;

export const SOLANA_MARK_DATA_URI = encodeSvgDataUri(SOLANA_MARK_SVG);
export const SOLANA_WORDMARK_DATA_URI = encodeSvgDataUri(SOLANA_WORDMARK_SVG);

export interface SolanaBrandMarkProps {
  className?: string;
  size?: number;
  monochrome?: boolean;
  title?: string;
}

/**
 * Crisp inline SVG Solana mark component for Hero badges, wallet cards, and modals.
 */
export function SolanaBrandMark({
  className,
  size = 20,
  monochrome = false,
  title = 'Solana',
}: SolanaBrandMarkProps): React.ReactElement {
  const gradId = React.useId();
  const fill = monochrome ? 'currentColor' : `url(#${gradId})`;

  return React.createElement(
    'svg',
    {
      viewBox: SOLANA_MARK_VIEWBOX,
      width: size,
      height: Math.round(size * (311.7 / 397.7)),
      fill: 'none',
      className,
      role: 'img',
      'aria-label': title,
    },
    !monochrome
      ? React.createElement(
          'defs',
          null,
          React.createElement(
            'linearGradient',
            {
              id: gradId,
              x1: '360.879',
              y1: '351.455',
              x2: '141.213',
              y2: '-69.294',
              gradientUnits: 'userSpaceOnUse',
            },
            React.createElement('stop', { offset: '0', stopColor: SOLANA_GRADIENT_COLORS.start }),
            React.createElement('stop', { offset: '0.5', stopColor: SOLANA_GRADIENT_COLORS.mid }),
            React.createElement('stop', { offset: '1', stopColor: SOLANA_GRADIENT_COLORS.end }),
          ),
        )
      : null,
    React.createElement('path', { d: SOLANA_MARK_PATHS.bottom, fill }),
    React.createElement('path', { d: SOLANA_MARK_PATHS.top, fill }),
    React.createElement('path', { d: SOLANA_MARK_PATHS.middle, fill }),
  );
}

export interface SolanaWordmarkBadgeProps {
  className?: string;
  markSize?: number;
  subtitle?: string;
}

/**
 * Compact Solana wordmark badge suitable for the Hero screen or modal headers.
 */
export function SolanaWordmarkBadge({
  className,
  markSize = 18,
  subtitle,
}: SolanaWordmarkBadgeProps): React.ReactElement {
  return React.createElement(
    'span',
    {
      className:
        className ??
        'inline-flex items-center gap-2 select-none',
    },
    React.createElement(SolanaBrandMark, { size: markSize }),
    React.createElement(
      'span',
      { className: 'inline-flex flex-col leading-none' },
      React.createElement(
        'span',
        { className: 'text-xs font-extrabold tracking-[0.22em] text-white' },
        'SOLANA',
      ),
      subtitle
        ? React.createElement(
            'span',
            { className: 'mt-0.5 text-[9px] font-medium tracking-wide text-white/65' },
            subtitle,
          )
        : null,
    ),
  );
}
