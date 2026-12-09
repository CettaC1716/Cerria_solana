import React, { useId, useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { SOLANA_GRADIENT_COLORS, SOLANA_MARK_PATHS } from '../assets/solanaBrandAssets';
import {
  MASKED_BALANCE_TEXT,
  type WalletCurrencyId,
} from '../lib/phoneHomeCityNews';

export interface WalletStackBalanceRow {
  id: WalletCurrencyId;
  label: string;
  formattedAmount: string;
  usdEstimateText?: string;
  subBalanceText?: string;
}

interface WalletCurrencyCardStackProps {
  balances: readonly WalletStackBalanceRow[];
  isBalanceVisible: boolean;
  roleSubtitles: Record<WalletCurrencyId, string>;
  frontId?: WalletCurrencyId;
  onSelectFrontId?: (id: WalletCurrencyId) => void;
}

export const WALLET_CARD_THEMES: Record<
  WalletCurrencyId,
  { background: string; subTone: string; amountTextTone: string }
> = {
  RESPITE: {
    background: 'linear-gradient(135deg, #8b5cf6 0%, #6436e0 54%, #3d1ba8 100%)',
    subTone: 'text-purple-100/85',
    amountTextTone: 'text-violet-300',
  },
  CERCOIN: {
    background: 'linear-gradient(135deg, #f5b922 0%, #e08e0b 55%, #b86204 100%)',
    subTone: 'text-amber-100/90',
    amountTextTone: 'text-amber-300',
  },
  CERBUCK: {
    background: 'linear-gradient(135deg, #2ed19b 0%, #15a678 55%, #0c7856 100%)',
    subTone: 'text-emerald-50/90',
    amountTextTone: 'text-emerald-300',
  },
  SOL: {
    background: 'linear-gradient(135deg, #2b1d52 0%, #16243d 52%, #0d2b2b 100%)',
    subTone: 'text-emerald-100/85',
    amountTextTone: 'text-[#14F195]',
  },
};

export const WALLET_EMBOSSED_ICON_FILTER =
  'drop-shadow(-1px -1.5px 1px rgba(255,255,255,0.28)) drop-shadow(0px 5px 7px rgba(0,0,0,0.34))';

export const WALLET_CARD_BEVEL_SHADOW =
  'inset 0 1.5px 0 rgba(255,255,255,0.36), inset 0 -2px 0 rgba(0,0,0,0.25), 0 9px 22px rgba(0,0,0,0.36)';

const SAKURA_ANGLES = [0, 72, 144, 216, 288] as const;

const SakuraCutoutBlossom: React.FC<{
  cx: number;
  cy: number;
  r: number;
  rotDeg: number;
  cutColor: string;
  dotColor: string;
}> = ({ cx, cy, r, rotDeg, cutColor, dotColor }) => (
  <g transform={`translate(${cx}, ${cy}) rotate(${rotDeg})`}>
    {SAKURA_ANGLES.map((a) => (
      <path
        key={a}
        d={`M0 0 C-${(r * 0.42).toFixed(2)} -${(r * 0.34).toFixed(2)} -${(r * 0.45).toFixed(2)} -${(r * 0.92).toFixed(2)} -${(r * 0.14).toFixed(2)} -${r} L0 -${(r * 0.8).toFixed(2)} L${(r * 0.14).toFixed(2)} -${r} C${(r * 0.45).toFixed(2)} -${(r * 0.92).toFixed(2)} ${(r * 0.42).toFixed(2)} -${(r * 0.34).toFixed(2)} 0 0 Z`}
        fill={cutColor}
        transform={`rotate(${a})`}
      />
    ))}
    <circle cx="0" cy="0" r={Number((r * 0.2).toFixed(2))} fill={dotColor} />
  </g>
);

/**
 * Canonical Cerria Sakura Tree graphic (96×96 coordinate space):
 * scalloped cloud canopy, 3 five-petal notched sakura blossom cutouts,
 * 2 small bud dots, and the gently curved 3-branch trunk.
 * Shared across RESPITE coins, PIN Lock badge, Deed Wax Seal, and Hana's Gift Card stamp.
 */
export const CerriaSakuraTreeMark: React.FC<{
  treeFill: string;
  cutColor: string;
  dotColor?: string;
  trunkStrokeWidth?: number;
}> = ({ treeFill, cutColor, dotColor = treeFill, trunkStrokeWidth = 1.8 }) => (
  <g>
    <path
      d="M27 52 C22.5 50.5 21 44 25 40 C23.5 34.5 27.5 29.5 33 30 C35 24.5 41.5 22 47.5 24.2 C53.5 21.5 61 24.5 63.5 30.5 C69.5 30.2 74 35.5 72.5 41.2 C75.8 45.2 74.2 51.5 69 52.8 C67 56.5 61.5 57.5 57 55.2 C54 57.2 49.5 57.2 46.5 55.5 C43.5 57.5 38.5 57.2 35.5 55.2 C31.5 57.2 27.5 55.5 27 52 Z"
      fill={treeFill}
    />
    <SakuraCutoutBlossom cx={48.2} cy={34.2} r={6.4} rotDeg={-4} cutColor={cutColor} dotColor={dotColor} />
    <SakuraCutoutBlossom cx={34.5} cy={47.2} r={5.8} rotDeg={-12} cutColor={cutColor} dotColor={dotColor} />
    <SakuraCutoutBlossom cx={63.4} cy={45.8} r={5.8} rotDeg={12} cutColor={cutColor} dotColor={dotColor} />
    <circle cx="36.2" cy="34.8" r="1.65" fill={cutColor} />
    <circle cx="59.4" cy="37.8" r="1.55" fill={cutColor} />
    <path
      d="M44.5 72 C45.8 68.5 48.8 64.5 49 59.5 C49.1 56.2 46.8 54.5 41.5 52.4 C39.8 51.7 39.8 49.2 41.8 49.1 C44.5 49 46.8 50.1 48.5 51.2 C48.2 48.8 47.2 46.8 46.4 45.4 C45.4 43.8 47.4 42.1 48.9 43.3 C50.6 44.8 51.8 47.2 52.6 49.6 C54.5 48.4 56.5 47 58.2 45.9 C59.8 44.9 61.5 46.9 60.1 48.4 C57.8 50.9 55.2 52.8 53.5 55.2 C54.4 61 55.4 66.2 55.2 71 C55.1 72.8 52.8 73.4 49.8 73.4 C46.8 73.4 43.6 73.8 44.5 72 Z"
      fill={treeFill}
      stroke={cutColor}
      strokeWidth={trunkStrokeWidth}
      strokeLinejoin="round"
    />
  </g>
);

/**
 * Front-facing true-color 3D embossed currency emblem matching Cerria's
 * official RESPITE, CerCoins, CerBucks, and Solana visual identities.
 */
export const CurrencyEmbossedEmblem: React.FC<{
  currency: WalletCurrencyId;
  className?: string;
}> = ({ currency, className = 'w-[76px] h-[76px]' }) => {
  const uid = useId().replace(/:/g, '');

  if (currency === 'RESPITE') {
    const rimId = `cw-rr-${uid}`;
    const innerId = `cw-ri-${uid}`;
    const treeId = `cw-rt-${uid}`;
    return (
      <svg
        viewBox="0 0 96 96"
        className={`${className} shrink-0`}
        style={{ filter: WALLET_EMBOSSED_ICON_FILTER }}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={rimId} x1="16" y1="8" x2="80" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e9a8ff" />
            <stop offset="45%" stopColor="#b55ee6" />
            <stop offset="100%" stopColor="#7c28b5" />
          </linearGradient>
          <linearGradient id={innerId} x1="22" y1="16" x2="74" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2c1699" />
            <stop offset="55%" stopColor="#230f82" />
            <stop offset="100%" stopColor="#150759" />
          </linearGradient>
          <linearGradient id={treeId} x1="28" y1="22" x2="68" y2="74" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fcebff" />
            <stop offset="60%" stopColor="#e3bef7" />
            <stop offset="100%" stopColor="#c392e6" />
          </linearGradient>
        </defs>
        <polygon
          points="48,6 84,27 84,69 48,90 12,69 12,27"
          fill={`url(#${rimId})`}
          stroke="#f6caff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <polygon
          points="48,6 84,27 74,33 48,18 22,33 12,27"
          fill="#ffffff"
          fillOpacity="0.22"
        />
        <polygon
          points="48,16 75,32 75,64 48,80 21,64 21,32"
          fill={`url(#${innerId})`}
          stroke="#5b34d6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <CerriaSakuraTreeMark
          treeFill={`url(#${treeId})`}
          cutColor="#1c0b70"
          dotColor="#f4d9ff"
        />
      </svg>
    );
  }

  if (currency === 'CERCOIN') {
    const outerId = `cw-co-${uid}`;
    const wellId = `cw-cw-${uid}`;
    const cId = `cw-cc-${uid}`;
    return (
      <svg
        viewBox="0 0 96 96"
        className={`${className} shrink-0`}
        style={{ filter: WALLET_EMBOSSED_ICON_FILTER }}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={outerId} x1="16" y1="12" x2="80" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff4b0" />
            <stop offset="38%" stopColor="#f7be2b" />
            <stop offset="78%" stopColor="#cf7b08" />
            <stop offset="100%" stopColor="#964d02" />
          </linearGradient>
          <linearGradient id={wellId} x1="22" y1="20" x2="74" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#b85d00" />
            <stop offset="55%" stopColor="#d97b04" />
            <stop offset="100%" stopColor="#f0a214" />
          </linearGradient>
          <linearGradient id={cId} x1="30" y1="26" x2="66" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff7c2" />
            <stop offset="45%" stopColor="#fcd144" />
            <stop offset="100%" stopColor="#d68108" />
          </linearGradient>
        </defs>
        <circle cx="48" cy="48" r="40" fill={`url(#${outerId})`} stroke="#fff3b0" strokeWidth="2" />
        <circle cx="48" cy="48" r="30.5" fill={`url(#${wellId})`} stroke="#8c4200" strokeWidth="2" />
        <circle cx="48" cy="48" r="29" stroke="#ffdf73" strokeOpacity="0.35" strokeWidth="1" />
        <path
          d="M61 36.5 C57.5 31.5 52.5 29 46.5 29 C36.5 29 29.5 36.8 29.5 48 C29.5 59.2 36.5 67 46.5 67 C52.5 67 57.5 64.5 61 59.5"
          transform="translate(1.5, 2.5)"
          stroke="#733400"
          strokeOpacity="0.65"
          strokeWidth="11.5"
          strokeLinecap="round"
        />
        <path
          d="M61 36.5 C57.5 31.5 52.5 29 46.5 29 C36.5 29 29.5 36.8 29.5 48 C29.5 59.2 36.5 67 46.5 67 C52.5 67 57.5 64.5 61 59.5"
          stroke={`url(#${cId})`}
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M58.5 34.5 C55.2 31.2 51 29.8 46.5 29.8 C38.5 29.8 32.5 35.8 31.2 44.5"
          stroke="#fffbe0"
          strokeOpacity="0.72"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (currency === 'CERBUCK') {
    const bodyId = `cw-bb-${uid}`;
    const strapId = `cw-bs-${uid}`;
    const medId = `cw-bm-${uid}`;
    return (
      <svg
        viewBox="0 0 96 96"
        className={`${className} shrink-0`}
        style={{ filter: WALLET_EMBOSSED_ICON_FILTER }}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bodyId} x1="10" y1="20" x2="86" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6ef2c4" />
            <stop offset="50%" stopColor="#32c994" />
            <stop offset="100%" stopColor="#17946a" />
          </linearGradient>
          <linearGradient id={strapId} x1="37" y1="18" x2="59" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f7f7f0" />
            <stop offset="50%" stopColor="#d7d9ce" />
            <stop offset="100%" stopColor="#9b9e93" />
          </linearGradient>
          <linearGradient id={medId} x1="34" y1="30" x2="62" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f5fffb" />
            <stop offset="55%" stopColor="#cfe8e0" />
            <stop offset="100%" stopColor="#9cbdb4" />
          </linearGradient>
        </defs>
        <rect x="8" y="31" width="80" height="46" rx="8" fill="#0d6e4e" />
        <rect x="8" y="27.5" width="80" height="46" rx="8" fill="#178f67" />
        <rect x="8" y="24" width="80" height="46" rx="8" fill="#23ad7e" />
        <rect
          x="8"
          y="20"
          width="80"
          height="46"
          rx="8"
          fill={`url(#${bodyId})`}
          stroke="#a3ffe0"
          strokeWidth="1.6"
        />
        <path
          d="M20 26 H76 C76 30 79 32 82 32 V54 C79 54 76 56 76 60 H20 C20 56 17 54 14 54 V32 C17 32 20 30 20 26 Z"
          fill="#1fb582"
          fillOpacity="0.45"
          stroke="#e3f7f0"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <rect x="36.5" y="19" width="23" height="58.5" rx="3" fill={`url(#${strapId})`} />
        <rect x="36.5" y="19" width="2.4" height="58.5" rx="1" fill="#d4af37" />
        <rect x="57.1" y="19" width="2.4" height="58.5" rx="1" fill="#d4af37" />
        <circle
          cx="48"
          cy="43.5"
          r="15.5"
          fill="#0f6b4d"
          fillOpacity="0.35"
          transform="translate(0.8, 1.8)"
        />
        <circle
          cx="48"
          cy="43.5"
          r="15"
          fill={`url(#${medId})`}
          stroke="#ffffff"
          strokeWidth="1.6"
        />
        <circle cx="48" cy="43.5" r="12" fill="none" stroke="#8fb3a9" strokeWidth="1" />
        <path
          d="M53.5 38.5 C51.8 36.4 49.4 35.5 46.8 35.8 C42.6 36.3 39.8 39.4 39.8 43.5 C39.8 47.6 42.6 50.7 46.8 51.2 C49.4 51.5 51.8 50.6 53.5 48.5"
          stroke="#6b8f86"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M44.5 33.2 V37.2 M48.8 33.2 V37.2 M44.5 49.8 V53.8 M48.8 49.8 V53.8"
          stroke="#6b8f86"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Solana gradient emblem on dark obsidian coin
  const rimId = `cw-sr-${uid}`;
  const wellId = `cw-sw-${uid}`;
  const markId = `cw-sm-${uid}`;
  return (
    <svg
      viewBox="0 0 96 96"
      className={`${className} shrink-0`}
      style={{ filter: WALLET_EMBOSSED_ICON_FILTER }}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rimId} x1="16" y1="12" x2="80" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={SOLANA_GRADIENT_COLORS.purple} />
          <stop offset="50%" stopColor="#263859" />
          <stop offset="100%" stopColor={SOLANA_GRADIENT_COLORS.mint} />
        </linearGradient>
        <linearGradient id={wellId} x1="22" y1="20" x2="74" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#141129" />
          <stop offset="100%" stopColor="#12242c" />
        </linearGradient>
        <linearGradient id={markId} x1="360" y1="340" x2="40" y2="-40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={SOLANA_GRADIENT_COLORS.start} />
          <stop offset="50%" stopColor={SOLANA_GRADIENT_COLORS.mid} />
          <stop offset="100%" stopColor={SOLANA_GRADIENT_COLORS.end} />
        </linearGradient>
      </defs>
      <circle
        cx="48"
        cy="48"
        r="40"
        fill={`url(#${rimId})`}
        stroke="#8dfce0"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      <circle cx="48" cy="48" r="30.5" fill={`url(#${wellId})`} stroke="#090c12" strokeWidth="2" />
      <circle cx="48" cy="48" r="29" stroke={SOLANA_GRADIENT_COLORS.mint} strokeOpacity="0.35" strokeWidth="1.2" />
      <g transform="translate(26.5, 31.5) scale(0.108)">
        <path
          d={SOLANA_MARK_PATHS.bottom}
          transform="translate(8, 12)"
          fill="#05070c"
          fillOpacity="0.65"
        />
        <path
          d={SOLANA_MARK_PATHS.top}
          transform="translate(8, 12)"
          fill="#05070c"
          fillOpacity="0.65"
        />
        <path
          d={SOLANA_MARK_PATHS.middle}
          transform="translate(8, 12)"
          fill="#05070c"
          fillOpacity="0.65"
        />
        <path d={SOLANA_MARK_PATHS.bottom} fill={`url(#${markId})`} />
        <path d={SOLANA_MARK_PATHS.top} fill={`url(#${markId})`} />
        <path d={SOLANA_MARK_PATHS.middle} fill={`url(#${markId})`} />
      </g>
    </svg>
  );
};

export const WalletCurrencyCardStack: React.FC<WalletCurrencyCardStackProps> = ({
  balances,
  isBalanceVisible,
  roleSubtitles,
  frontId: controlledFrontId,
  onSelectFrontId,
}) => {
  const [internalFrontId, setInternalFrontId] = useState<WalletCurrencyId>('RESPITE');
  const activeFrontId = controlledFrontId ?? internalFrontId;
  const selectFrontCard = (id: WalletCurrencyId) => {
    if (onSelectFrontId) {
      onSelectFrontId(id);
    } else {
      setInternalFrontId(id);
    }
  };

  const stackedOrder = useMemo(() => {
    const active = balances.find((row) => row.id === activeFrontId) ?? balances[0];
    if (!active) return [];
    const back = balances.filter((row) => row.id !== active.id);
    return [...back, active];
  }, [balances, activeFrontId]);

  const stepOffsetPx = 48;
  const cardHeightPx = 148;
  const stackHeightPx =
    stackedOrder.length > 0
      ? (stackedOrder.length - 1) * stepOffsetPx + cardHeightPx
      : cardHeightPx;

  return (
    <div className="space-y-3 select-none">
      <div
        data-wallet-card-stack="true"
        className="relative w-full"
        style={{ height: `${stackHeightPx}px` }}
      >
        {stackedOrder.map((row, pos) => {
          const isFront = pos === stackedOrder.length - 1;
          const theme = WALLET_CARD_THEMES[row.id];
          const topPx = pos * stepOffsetPx;
          const scale = 0.91 + pos * 0.03;
          const displayAmount = isBalanceVisible
            ? row.formattedAmount
            : MASKED_BALANCE_TEXT;

          return (
            <button
              key={row.id}
              type="button"
              data-wallet-balance-row={row.id}
              data-wallet-card-front={isFront ? 'true' : 'false'}
              onClick={() => {
                if (!isFront) {
                  soundEngine.playUiClick();
                  selectFrontCard(row.id);
                }
              }}
              aria-pressed={isFront}
              aria-label={`${row.label} card${isFront ? ' (selected)' : ' — tap to bring forward'}`}
              style={{
                top: `${topPx}px`,
                height: `${cardHeightPx}px`,
                transform: `scale(${scale})`,
                zIndex: pos + 1,
                background: theme.background,
                boxShadow: WALLET_CARD_BEVEL_SHADOW,
              }}
              className="absolute inset-x-0 w-full rounded-[20px] px-4 py-3.5 text-left overflow-hidden flex items-center justify-between transition-all duration-300 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/2 opacity-20"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 100%)',
                }}
              />

              <div className="relative z-10 flex-1 flex flex-col justify-between h-full min-w-0 pr-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/95 truncate">
                    {row.label}
                  </span>
                  {!isFront && (
                    <span
                      data-wallet-balance-amount={row.id}
                      className={`text-[11px] font-bold text-white/90 shrink-0 ${
                        isBalanceVisible
                          ? 'font-mono tabular-nums'
                          : 'tracking-[0.18em]'
                      }`}
                    >
                      {displayAmount}
                    </span>
                  )}
                </div>

                {isFront && (
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <div
                        data-wallet-balance-amount={row.id}
                        className={
                          isBalanceVisible
                            ? 'text-[28px] font-black font-mono tabular-nums tracking-tight text-white leading-none drop-shadow-sm truncate'
                            : 'text-[24px] font-bold tracking-[0.22em] text-white/95 leading-none drop-shadow-sm whitespace-nowrap'
                        }
                      >
                        {displayAmount}
                      </div>
                      {isBalanceVisible && row.usdEstimateText && (
                        <span className="text-[11px] font-semibold text-white/80 shrink-0">
                          {row.usdEstimateText}
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${theme.subTone} mt-2 truncate`}
                    >
                      {isBalanceVisible && row.subBalanceText
                        ? `${row.subBalanceText} · ${roleSubtitles[row.id]}`
                        : roleSubtitles[row.id]}
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`relative z-10 shrink-0 transition-all duration-300 ${
                  isFront
                    ? 'opacity-100 translate-x-0.5 scale-100'
                    : 'opacity-40 -translate-y-5 scale-[0.72]'
                }`}
              >
                <CurrencyEmbossedEmblem
                  currency={row.id}
                  className={row.id === 'CERBUCK' ? 'w-[80px] h-[80px]' : 'w-[76px] h-[76px]'}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="text-center text-[10.5px] font-medium text-[#8796a6]">
        Tap any card to bring it forward
      </div>
    </div>
  );
};
