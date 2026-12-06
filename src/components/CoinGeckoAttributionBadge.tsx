import React from 'react';

export type CoinGeckoAttributionVariant = 'coingecko' | 'geckoterminal' | 'market' | 'onchain';

export interface CoinGeckoAttributionBadgeProps {
  /**
   * 'coingecko' (or alias 'market'): CoinGecko API attribution with local CoinGecko mark.
   * 'geckoterminal' (or alias 'onchain'): GeckoTerminal / CoinGecko Onchain attribution.
   */
  variant?: CoinGeckoAttributionVariant;
  /** Compact mode for tight widgets & pill footers. */
  compact?: boolean;
  /** Visual surface theme. Defaults to 'dark'. */
  theme?: 'dark' | 'light';
  /**
   * Renders as a non-interactive <span> instead of an <a> tag when placed inside
   * a container that cannot hold a nested anchor. Defaults to false (compliant link).
   */
  asSpan?: boolean;
  /** Optional custom label override. */
  label?: string;
  /** Additional Tailwind / CSS classes. */
  className?: string;
}

const ATTRIBUTION_CONFIG = {
  coingecko: {
    href: 'https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral',
    logoSrc: '/assets/branding/coingecko-logo.svg',
    logoAlt: 'CoinGecko',
    fullLabel: 'Data provided by CoinGecko',
    compactLabel: 'CoinGecko',
  },
  geckoterminal: {
    href: 'https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral',
    logoSrc: '/assets/branding/geckoterminal-logo.svg',
    logoAlt: 'GeckoTerminal',
    fullLabel: 'On-chain data by GeckoTerminal · CoinGecko API',
    compactLabel: 'GeckoTerminal · CoinGecko',
  },
} as const;

export function resolveAttributionVariantKey(
  variant: CoinGeckoAttributionVariant = 'coingecko',
): 'coingecko' | 'geckoterminal' {
  if (variant === 'geckoterminal' || variant === 'onchain') {
    return 'geckoterminal';
  }
  return 'coingecko';
}

export const CoinGeckoAttributionBadge: React.FC<CoinGeckoAttributionBadgeProps> = ({
  variant = 'coingecko',
  compact = false,
  theme = 'dark',
  asSpan = false,
  label,
  className = '',
}) => {
  const key = resolveAttributionVariantKey(variant);
  const cfg = ATTRIBUTION_CONFIG[key];
  const text = label ?? (compact ? cfg.compactLabel : cfg.fullLabel);

  const surfaceClasses =
    theme === 'light'
      ? 'text-slate-600 hover:text-emerald-700 bg-slate-100/90 border-slate-200/90'
      : 'text-slate-300/90 hover:text-emerald-300 bg-slate-900/60 border-white/10';

  const sizeClasses = compact
    ? 'px-1.5 py-0.5 text-[9.5px] gap-1 rounded-full'
    : 'px-2 py-1 text-[10.5px] gap-1.5 rounded-full';

  const baseClasses =
    `inline-flex items-center font-medium leading-none border transition-colors whitespace-nowrap select-none ` +
    `${surfaceClasses} ${sizeClasses} ${className}`.trim();

  const iconSizeClass = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const content = (
    <>
      <img
        src={cfg.logoSrc}
        alt={cfg.logoAlt}
        width={compact ? 14 : 16}
        height={compact ? 14 : 16}
        loading="lazy"
        decoding="async"
        className={`${iconSizeClass} shrink-0 rounded-full`}
      />
      <span>{text}</span>
    </>
  );

  if (asSpan) {
    return (
      <span className={baseClasses} data-coingecko-attribution={key}>
        {content}
      </span>
    );
  }

  return (
    <a
      href={cfg.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`${baseClasses} cursor-pointer no-underline`}
      data-coingecko-attribution={key}
    >
      {content}
    </a>
  );
};

export default CoinGeckoAttributionBadge;
