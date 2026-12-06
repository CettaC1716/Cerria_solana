import React from 'react';
import { BatteryCharging, Wifi, X } from 'lucide-react';
import { soundEngine } from '../game/audio';

export interface TabletDeviceMockupShellProps {
  /** Brand app label shown in top OS status bar (e.g. "TRANSIT KIOSK", "ESTATE STUDIO") */
  appLabel: string;
  /** Main header title inside the tablet app toolbar */
  title: React.ReactNode;
  /** Subtitle / location line under title */
  subtitle?: React.ReactNode;
  /** Icon rendered inside rounded app badge next to title */
  headerIcon?: React.ReactNode;
  /** Optional left-side Back button inside toolbar */
  backButton?: React.ReactNode;
  /** Optional right-side balance / action chips inside toolbar */
  headerRight?: React.ReactNode;
  /** Optional sub-bar (e.g., category tabs) inside tablet screen */
  subHeader?: React.ReactNode;
  /** Optional fixed footer bar (e.g., search/filter bar or selector strip) above home indicator */
  footer?: React.ReactNode;
  /** Close handler */
  onClose: () => void;
  /** Close button aria-label */
  closeAriaLabel?: string;
  /** Data attributes forwarded to the close button so existing test selectors remain intact */
  closeButtonProps?: Record<string, string | boolean | undefined>;
  /** Max width utility (defaults to "max-w-5xl") */
  maxWidthClass?: string;
  /** Height utility (defaults to "max-h-[90vh]") */
  heightClass?: string;
  /** Optional visual surface theme ("slate" default or "cerria_frosted" matching the editorial green glass card) */
  surfaceVariant?: 'slate' | 'cerria_frosted';
  /** Main scrollable/flex viewport content */
  children: React.ReactNode;
}

export const TabletDeviceMockupShell: React.FC<TabletDeviceMockupShellProps> = ({
  appLabel,
  title,
  subtitle,
  headerIcon,
  backButton,
  headerRight,
  subHeader,
  footer,
  onClose,
  closeAriaLabel = 'Close',
  closeButtonProps,
  maxWidthClass = 'max-w-5xl',
  heightClass = 'max-h-[92dvh] sm:max-h-[90dvh]',
  surfaceVariant = 'slate',
  children,
}) => {
  const now = new Date();
  const clockLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isCerriaFrosted = surfaceVariant === 'cerria_frosted';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`cerria-modal-enter relative w-full ${maxWidthClass} ${heightClass} ${
        isCerriaFrosted
          ? 'rounded-[22px] sm:rounded-[28px]'
          : 'rounded-[20px] sm:rounded-[32px]'
      } bg-gradient-to-b from-[#171d2c]/86 via-[#111622]/84 to-[#0c101a]/88 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.58)] overflow-hidden flex flex-col text-white select-none`}
    >
      {/* Persistent Tablet OS Status Bar (only in default tablet mockup mode; Cerria frosted uses clean editorial header) */}
      {!isCerriaFrosted && (
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 pt-2 sm:pt-3 pb-1.5 sm:pb-2 border-b border-white/[0.12] text-[10px] sm:text-[10.5px] font-medium text-white/90">
          <div className="flex items-center gap-1.5 min-w-0">
            <Wifi className="w-3 h-3 text-white/85 shrink-0" aria-hidden="true" />
            <span className="tracking-wider font-semibold text-white">CERRIA PAD</span>
            <span className="text-white/40" aria-hidden="true">·</span>
            <span className="uppercase tracking-wider text-white/70 truncate">{appLabel}</span>
          </div>

          <span className="hidden sm:inline font-mono tabular-nums font-semibold text-white/90">
            {clockLabel}
          </span>

          <div className="flex items-center gap-2 shrink-0 text-white/85">
            <span className="hidden xs:inline font-mono text-[10px] text-sky-300/90">5G</span>
            <div className="flex items-center gap-1 font-mono tabular-nums">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>94%</span>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Toolbar / Header */}
      <header
        className={`shrink-0 flex flex-wrap items-center justify-between gap-2 sm:gap-3 ${
          isCerriaFrosted
            ? 'px-4 sm:px-6 py-3.5 border-b border-white/10'
            : 'px-3 sm:px-5 py-2 sm:py-3 bg-white/[0.03] border-b border-white/[0.12]'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          {backButton}
          {headerIcon && (
            <div
              className={
                isCerriaFrosted
                  ? 'w-10 h-10 rounded-full bg-[#f5efe6] text-[#1b221e] border border-white/30 flex items-center justify-center shrink-0 shadow-inner'
                  : 'w-9 h-9 rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-400/30 flex items-center justify-center shrink-0 shadow-xs'
              }
            >
              {headerIcon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {isCerriaFrosted ? (
              <>
                {subtitle && (
                  <p className="text-[11px] font-semibold tracking-wide text-[#dce7e1]/80 truncate">
                    {subtitle}
                  </p>
                )}
                <h2 className="text-base sm:text-[19px] font-semibold tracking-[-0.3px] text-white leading-tight truncate">
                  {title}
                </h2>
              </>
            ) : (
              <>
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-white leading-snug">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11px] text-white/60 truncate mt-0.5">{subtitle}</p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {headerRight}
          <button
            type="button"
            aria-label={closeAriaLabel}
            onClick={() => {
              soundEngine.playUiPanelClose();
              onClose();
            }}
            {...closeButtonProps}
            className={
              isCerriaFrosted
                ? 'w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#edf5ef] hover:text-white border border-white/20 flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0'
                : 'w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 text-white/85 hover:text-white border border-white/20 flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0'
            }
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Optional Category Tab Bar / Sub-Header */}
      {subHeader}

      {/* App Viewport Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>

      {/* Optional Fixed Footer Strip */}
      {footer}

      {/* Tablet Home Indicator Bar (hidden on Cerria frosted editorial shell) */}
      {!isCerriaFrosted && (
        <div
          aria-hidden="true"
          className="shrink-0 h-3.5 sm:h-5 flex items-center justify-center border-t border-white/10"
        >
          <span className="w-24 sm:w-36 h-1 rounded-full bg-white/30" />
        </div>
      )}
    </div>
  );
};
