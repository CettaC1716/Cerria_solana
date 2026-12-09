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
      ? 'bg-[#4bcc00]/16 text-[#7be33b] border border-[#5cce14]/30'
      : badgeTone === 'amber'
        ? 'bg-amber-400/16 text-amber-300 border border-amber-400/30'
        : badgeTone === 'sky'
          ? 'bg-sky-400/16 text-sky-300 border border-sky-400/30'
          : 'bg-white/[0.08] text-[#cfd9e4] border border-white/[0.08]';

  const statusClass =
    statusTone === 'amber'
      ? 'text-amber-300'
      : statusTone === 'neutral'
        ? 'text-[#8796a6]'
        : 'text-[#5cce14]';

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
      className={`group/card relative flex flex-col bg-[#151c24] text-[#dfe5ec] border border-white/[0.11] hover:border-white/[0.20] overflow-visible transition-all duration-200 hover:-translate-y-0.5 ${
        compact
          ? 'rounded-[15px] shadow-[0_8px_20px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_12px_24px_rgba(0,0,0,0.55)] pt-3.5 px-1.5 pb-2'
          : 'rounded-[20px] shadow-[0_10px_26px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_16px_32px_rgba(0,0,0,0.58)] pt-5 px-3 pb-3'
      } ${
        onClick ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5cce14]/70' : ''
      } ${className}`}
    >
      {/* Signature Hang-Tag Lanyard Clasp + Recessed Punch Hole (Brushed Metallic on Obsidian) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center z-20"
      >
        <span className={compact ? 'w-[1.5px] h-1.5 -mt-1.5 bg-slate-300/55' : 'w-[1.5px] h-2 -mt-2 bg-slate-300/55'} />
        <span
          className={`${
            compact ? 'w-[4px] h-2.5' : 'w-[5px] h-3'
          } -mt-0.5 rounded-b-full rounded-t-[2px] bg-gradient-to-b from-slate-200 via-slate-400 to-slate-600 ring-1 ring-white/40 shadow-[0_1px_4px_rgba(0,0,0,0.65)] relative z-10`}
        />
        <span
          className={`${
            compact ? 'w-3 h-3 -mt-1.5' : 'w-3.5 h-3.5 -mt-2'
          } rounded-full bg-[#090d11] border border-white/[0.14] shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.85)]`}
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
          <span className="text-[10px] font-bold tracking-[-0.015em] text-white truncate">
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

      {/* Dark Studio Portrait Showcase Frame */}
      <div
        className={`relative w-full ${visualAspectClass} bg-[radial-gradient(circle_at_50%_45%,#24303e_0%,#121922_100%)] border border-white/[0.06] overflow-hidden flex items-center justify-center ${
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
          className={`font-semibold tracking-[-0.015em] text-white line-clamp-2 min-w-0 ${
            compact ? 'text-[10px] leading-[1.2]' : 'text-[12.5px] leading-[1.2]'
          }`}
        >
          {title}
        </div>
        {!compact && headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {/* Status Footer (no price on owned cards) */}
      {(statusLabel || priceLabel) && (
        <div
          className={`border-t border-white/[0.08] flex items-center justify-between gap-1 font-medium tabular-nums ${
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
            <span className="text-[#9fb0c2] font-medium shrink-0">
              {priceLabel}
            </span>
          )}
        </div>
      )}

      {extraFooter && <div className={compact ? 'mt-1.5' : 'mt-2'}>{extraFooter}</div>}
    </div>
  );
};
