import React from 'react';

interface WalletAssetPortraitCardProps {
  brandLabel?: string;
  badgeLabel?: string;
  badgeTone?: 'neutral' | 'emerald' | 'amber' | 'sky';
  title: string;
  statusLabel?: string;
  statusTone?: 'emerald' | 'amber' | 'neutral';
  priceLabel?: string;
  visual: React.ReactNode;
  visualAspectClass?: string;
  headerAction?: React.ReactNode;
  extraFooter?: React.ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
  compact?: boolean;
  dataAttrs?: Record<string, string | undefined>;
}

/**
 * Editorial vertical hang-tag portrait card inspired by boutique 3D object cards:
 * matte porcelain surface, top-center punch-hole + hanging clasp, light-grey studio
 * visual stage, crisp dark title, and optional compact status/action footer.
 */
export const WalletAssetPortraitCard: React.FC<WalletAssetPortraitCardProps> = ({
  brandLabel,
  badgeLabel,
  badgeTone = 'neutral',
  title,
  statusLabel,
  statusTone = 'emerald',
  priceLabel,
  visual,
  visualAspectClass = 'aspect-[4/4.25]',
  headerAction,
  extraFooter,
  onClick,
  ariaLabel,
  className = '',
  compact = false,
  dataAttrs,
}) => {
  const badgeClass =
    badgeTone === 'emerald'
      ? 'bg-emerald-500/10 text-emerald-700'
      : badgeTone === 'amber'
        ? 'bg-amber-500/15 text-amber-800'
        : badgeTone === 'sky'
          ? 'bg-sky-500/12 text-sky-800'
          : 'bg-neutral-900/[0.06] text-neutral-700';

  const statusClass =
    statusTone === 'amber'
      ? 'text-amber-600'
      : statusTone === 'neutral'
        ? 'text-neutral-500'
        : 'text-emerald-600';

  const interactiveProps = onClick
    ? {
        role: 'button' as const,
        tabIndex: 0,
        'aria-label': ariaLabel ?? title,
        onClick,
        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div
      {...dataAttrs}
      {...interactiveProps}
      className={`group/card relative flex flex-col bg-[#fafafa] text-neutral-900 border border-white/60 overflow-visible transition-all duration-200 hover:-translate-y-0.5 ${
        compact
          ? 'rounded-[15px] shadow-[0_8px_20px_rgba(0,0,0,0.26),0_1px_2px_rgba(0,0,0,0.14)] hover:shadow-[0_12px_24px_rgba(0,0,0,0.34)] pt-3.5 px-1.5 pb-2'
          : 'rounded-[20px] shadow-[0_10px_26px_rgba(0,0,0,0.28),0_1px_2px_rgba(0,0,0,0.14)] hover:shadow-[0_16px_32px_rgba(0,0,0,0.34)] pt-5 px-3 pb-3'
      } ${
        onClick ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/80' : ''
      } ${className}`}
    >
      {/* Signature Hang-Tag Lanyard Clasp + Recessed Punch Hole */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center z-20"
      >
        <span className={compact ? 'w-[1.5px] h-1.5 -mt-1.5 bg-white/65' : 'w-[1.5px] h-2 -mt-2 bg-white/65'} />
        <span
          className={`${
            compact ? 'w-[4px] h-2.5' : 'w-[5px] h-3'
          } -mt-0.5 rounded-b-full rounded-t-[2px] bg-gradient-to-b from-neutral-900 via-neutral-700 to-neutral-950 ring-1 ring-white/25 shadow-[0_1px_3px_rgba(0,0,0,0.45)] relative z-10`}
        />
        <span
          className={`${
            compact ? 'w-3 h-3 -mt-1.5' : 'w-3.5 h-3.5 -mt-2'
          } rounded-full bg-[#e3e5ea] border border-black/[0.09] shadow-[inset_0_1.5px_2.5px_rgba(0,0,0,0.22)]`}
        />
      </div>

      {/* Minimal Top Brand / Badge Header */}
      {compact ? (
        (badgeLabel || headerAction) && (
          <div className="flex items-center justify-between gap-1 min-h-[18px]">
            {badgeLabel ? (
              <span
                className={`px-1 py-0.5 rounded font-semibold text-[8px] leading-none tracking-tight shrink-0 ${badgeClass}`}
              >
                {badgeLabel}
              </span>
            ) : (
              <span />
            )}
            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>
        )
      ) : (
        <div className="flex items-center justify-between gap-1.5 min-h-[16px]">
          <span className="text-[10px] font-bold tracking-[-0.015em] text-neutral-900 truncate">
            {brandLabel}
          </span>
          {badgeLabel && (
            <span
              className={`px-1.5 py-0.5 rounded-md font-semibold text-[9px] leading-none tracking-tight shrink-0 ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          )}
        </div>
      )}

      {/* Light Studio Portrait Showcase Frame */}
      <div
        className={`relative w-full ${visualAspectClass} bg-[#f0f1f4] overflow-hidden flex items-center justify-center ${
          compact ? 'mt-1.5 rounded-[10px]' : 'mt-2 rounded-[13px]'
        }`}
      >
        {visual}
      </div>

      {/* Editorial Title Row */}
      <div
        className={`flex items-start justify-between gap-1 flex-1 ${
          compact ? 'mt-1.5' : 'mt-2.5 gap-1.5'
        }`}
      >
        <div
          className={`font-bold tracking-[-0.02em] text-neutral-950 line-clamp-2 min-w-0 ${
            compact ? 'text-[10px] leading-[1.15]' : 'text-[12.5px] leading-[1.2]'
          }`}
        >
          {title}
        </div>
        {!compact && headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {/* Status Footer (no price on owned cards) */}
      {(statusLabel || priceLabel) && (
        <div
          className={`border-t border-black/[0.06] flex items-center justify-between gap-1 font-medium tabular-nums ${
            compact ? 'mt-1.5 pt-1 text-[8.5px]' : 'mt-2.5 pt-2 text-[10px]'
          }`}
        >
          {statusLabel ? (
            <span className={`${statusClass} font-semibold truncate`}>
              {statusLabel}
            </span>
          ) : (
            <span />
          )}
          {priceLabel && (
            <span className="text-neutral-600 font-medium shrink-0">
              {priceLabel}
            </span>
          )}
        </div>
      )}

      {extraFooter && <div className={compact ? 'mt-1.5' : 'mt-2'}>{extraFooter}</div>}
    </div>
  );
};
