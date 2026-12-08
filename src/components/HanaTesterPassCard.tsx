import React, { useId, useState } from 'react';
import { ArrowLeftRight, Check, ShoppingBag, Wallet } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { CerriaSakuraTreeMark } from './WalletCurrencyCardStack';

/**
 * Canonical Cerria Tester Welcome Gift Card SVG artwork.
 * Shared 1:1 between Hana's chat bubble and the Soulbound collectible pass
 * inside My Things -> Collectibles so the visual design is 100% identical.
 */
export const HanaTesterPassCardArtwork: React.FC<{ className?: string }> = ({
  className = 'w-full h-full block select-none',
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `cerriaSakuraGiftClip-${uid}`;
  const skyGradId = `cerriaSakuraSkyGrad-${uid}`;
  const petalGradId = `cerriaSakuraPetalGrad-${uid}`;
  const sheenId = `cerriaSakuraSheen-${uid}`;
  const petalShapeId = `cerriaSakuraPetalShape-${uid}`;

  return (
    <svg
      viewBox="0 0 360 222"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Cerria Tester Welcome Gift Card — Thank you for testing Cerria"
    >
      <defs>
        <clipPath id={clipId}>
          <rect width="360" height="222" rx="14" />
        </clipPath>
        <linearGradient
          id={skyGradId}
          x1="0"
          y1="0"
          x2="244"
          y2="222"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#3b2c66" />
          <stop offset="55%" stopColor="#6b4588" />
          <stop offset="100%" stopColor="#c86d9b" />
        </linearGradient>
        <linearGradient
          id={petalGradId}
          x1="0"
          y1="-22"
          x2="0"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fff1f5" />
          <stop offset="65%" stopColor="#fbcfe8" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
        <linearGradient
          id={sheenId}
          x1="0"
          y1="0"
          x2="360"
          y2="222"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#1e1338" stopOpacity="0.16" />
        </linearGradient>
        <path
          id={petalShapeId}
          d="M0 0 C-7.5 -6 -11 -16 -6.2 -22.5 C-3.2 -25.8 -1.2 -23.4 0 -19.6 C1.2 -23.4 3.2 -25.8 6.2 -22.5 C11 -16 7.5 -6 0 0 Z"
        />
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* LEFT EDITORIAL SAKURA CANVAS (0..242) */}
        <rect x="0" y="0" width="244" height="222" fill={`url(#${skyGradId})`} />

        {/* Soft Ivory Blossom Arch & Twilight Depth */}
        <circle cx="52" cy="184" r="96" fill="#fff5f7" fillOpacity="0.92" />
        <circle cx="216" cy="40" r="68" fill="#f9a8d4" fillOpacity="0.22" />
        <path
          d="M138 222 C156 174 198 150 244 148 L244 222 Z"
          fill="#271942"
          fillOpacity="0.45"
        />

        {/* Dark-Plum Sakura Branch */}
        <path
          d="M-8 112 Q64 134 122 138 Q182 140 246 76"
          stroke="#2c163d"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M98 136 Q108 164 118 206"
          stroke="#2c163d"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <path
          d="M158 130 Q176 116 196 112"
          stroke="#2c163d"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Subtle Dark-Teal Sakura Leaves */}
        <ellipse cx="144" cy="122" rx="9" ry="4" fill="#3f625a" transform="rotate(-24 144 122)" />
        <ellipse cx="182" cy="134" rx="8.5" ry="3.8" fill="#3f625a" transform="rotate(32 182 134)" />
        <ellipse cx="26" cy="120" rx="8" ry="3.5" fill="#3f625a" transform="rotate(18 26 120)" />

        {/* HERO 5-PETAL NOTCHED SAKURA BLOSSOM */}
        <g transform="translate(74, 146) scale(1.18)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <use
              key={deg}
              href={`#${petalShapeId}`}
              fill={`url(#${petalGradId})`}
              stroke="#f472b6"
              strokeWidth="0.6"
              transform={`rotate(${deg})`}
            />
          ))}
          <g stroke="#be185d" strokeWidth="0.9" strokeLinecap="round">
            <line x1="0" y1="0" x2="0" y2="-8.5" />
            <line x1="0" y1="0" x2="7.5" y2="-3.2" />
            <line x1="0" y1="0" x2="5" y2="6.8" />
            <line x1="0" y1="0" x2="-5.5" y2="6.4" />
            <line x1="0" y1="0" x2="-7.5" y2="-2.8" />
          </g>
          <circle cx="0" cy="-9" r="1.4" fill="#fbbf24" />
          <circle cx="8" cy="-3.4" r="1.4" fill="#fbbf24" />
          <circle cx="5.4" cy="7.2" r="1.4" fill="#fbbf24" />
          <circle cx="-5.8" cy="6.8" r="1.4" fill="#fbbf24" />
          <circle cx="-8" cy="-3" r="1.4" fill="#fbbf24" />
          <circle cx="0" cy="0" r="3" fill="#be185d" />
        </g>

        {/* SECOND MEDIUM SAKURA BLOSSOM */}
        <g transform="translate(182, 114) scale(0.84) rotate(22)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <use
              key={deg}
              href={`#${petalShapeId}`}
              fill={`url(#${petalGradId})`}
              stroke="#f472b6"
              strokeWidth="0.6"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="3.2" fill="#be185d" />
          <circle cx="0" cy="0" r="1.5" fill="#fde047" />
        </g>

        {/* THIRD SMALL SAKURA BLOSSOM */}
        <g transform="translate(126, 186) scale(0.58) rotate(-16)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <use
              key={deg}
              href={`#${petalShapeId}`}
              fill="#ffe4ef"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="3" fill="#db2777" />
        </g>

        {/* Drifting Loose Sakura Petals */}
        <use
          href={`#${petalShapeId}`}
          fill="#fbcfe8"
          fillOpacity="0.9"
          transform="translate(148, 86) scale(0.42) rotate(52)"
        />
        <use
          href={`#${petalShapeId}`}
          fill="#fff1f5"
          fillOpacity="0.85"
          transform="translate(216, 168) scale(0.38) rotate(-38)"
        />
        <use
          href={`#${petalShapeId}`}
          fill="#f9a8d4"
          fillOpacity="0.8"
          transform="translate(32, 92) scale(0.34) rotate(118)"
        />
        <use
          href={`#${petalShapeId}`}
          fill="#fff1f5"
          fillOpacity="0.75"
          transform="translate(212, 54) scale(0.32) rotate(28)"
        />

        {/* Clean Editorial Ribbon Title (Top-Left) */}
        <g transform="translate(14, 15)">
          <rect x="0" y="0" width="198" height="46" rx="10" fill="#fffafc" fillOpacity="0.94" />
          <text
            x="11"
            y="17"
            fill="#9d174d"
            fontSize="7.5"
            fontWeight="800"
            letterSpacing="1.2"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            WELCOME GIFT FROM HANA
          </text>
          <text
            x="11"
            y="35"
            fill="#1e1b4b"
            fontSize="12.5"
            fontWeight="900"
            letterSpacing="-0.2"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            Thank you for testing Cerria
          </text>
        </g>

        {/* RIGHT WARM GOLD BAND (242..360) */}
        <rect x="242" y="0" width="118" height="222" fill="#ffd23f" />
        <line x1="242" y1="0" x2="242" y2="222" stroke="#1e1b4b" strokeOpacity="0.14" strokeWidth="1" />

        {/* Monochrome Black-Ink Rubber Stamp of Hexagonal RESPITE Sakura-Tree Coin */}
        <g transform="translate(301, 66)">
          <circle cx="0" cy="0" r="39" stroke="#18181b" strokeWidth="2" fill="none" />
          <circle
            cx="0"
            cy="0"
            r="34.5"
            stroke="#18181b"
            strokeWidth="1"
            strokeDasharray="2.2 2"
            fill="none"
          />
          <g transform="translate(0, -10) scale(0.84)">
            <polygon
              points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12"
              fill="none"
              stroke="#18181b"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <polygon
              points="0,-18.5 16,-9.2 16,9.2 0,18.5 -16,9.2 -16,-9.2"
              fill="#18181b"
            />
            <line x1="0" y1="-24" x2="0" y2="-18.5" stroke="#18181b" strokeWidth="1.3" />
            <line x1="21" y1="-12" x2="16" y2="-9.2" stroke="#18181b" strokeWidth="1.3" />
            <line x1="21" y1="12" x2="16" y2="9.2" stroke="#18181b" strokeWidth="1.3" />
            <line x1="0" y1="24" x2="0" y2="18.5" stroke="#18181b" strokeWidth="1.3" />
            <line x1="-21" y1="12" x2="-16" y2="9.2" stroke="#18181b" strokeWidth="1.3" />
            <line x1="-21" y1="-12" x2="-16" y2="-9.2" stroke="#18181b" strokeWidth="1.3" />
            <g transform="translate(-26.4, -26.4) scale(0.55)">
              <CerriaSakuraTreeMark
                treeFill="#ffd23f"
                cutColor="#18181b"
                dotColor="#ffd23f"
                trunkStrokeWidth={2.2}
              />
            </g>
          </g>
          <text
            x="0"
            y="18.5"
            textAnchor="middle"
            fill="#18181b"
            fontSize="9.5"
            fontWeight="900"
            letterSpacing="1.2"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            CERRIA
          </text>
          <text
            x="0"
            y="26.5"
            textAnchor="middle"
            fill="#18181b"
            fontSize="5"
            fontWeight="800"
            letterSpacing="1"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            WELCOME GIFT
          </text>
        </g>

        {/* Bottom-Right Bold Ink Gift Value (100% real in-game rewards — 0 SOL subsidized) */}
        <g transform="translate(254, 134)">
          <text
            x="0"
            y="12"
            fill="#18181b"
            fillOpacity="0.72"
            fontSize="8"
            fontWeight="800"
            letterSpacing="1.1"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            STARTER GIFT
          </text>
          <text
            x="0"
            y="38"
            fill="#111113"
            fontSize="22"
            fontWeight="900"
            letterSpacing="-0.6"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            +500
            <tspan fontSize="9.5" fontWeight="800" dx="2">
              CB
            </tspan>
          </text>
          <text
            x="0"
            y="56"
            fill="#18181b"
            fontSize="10"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            +150 CerCoins
          </text>
          <text
            x="0"
            y="70"
            fill="#18181b"
            fillOpacity="0.82"
            fontSize="9"
            fontWeight="700"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            Free Citizen Pack
          </text>
        </g>

        <rect width="360" height="222" fill={`url(#${sheenId})`} />
      </g>
    </svg>
  );
};

export interface HanaTesterPassCardProps {
  walletConnected: boolean;
  claimed: boolean;
  onConnectWallet?: () => void;
  onClaim?: () => Promise<{
    ok: boolean;
    txHash: string;
    explorerUrl: string;
    amountNear: number;
    amountSol?: number;
    error?: string;
  }>;
  onAfterClaimSuccess?: (result: {
    txHash: string;
    explorerUrl: string;
    amountNear: number;
    amountSol?: number;
  }) => void;
  onOpenCatalog?: () => void;
  onOpenSwapGuide?: () => void;
  onOpenWallet?: () => void;
}

/**
 * Original Cerria Sakura Blossom physical Gift Card (`Thank you for testing Cerria`)
 * featuring 5-petal notched Sakura blossoms and a monochrome black-ink rubber stamp
 * of the hexagonal Respite Sakura-Tree coin. Designed to sit cleanly inside Hana's
 * chat bubble.
 */
export const HanaTesterPassCard: React.FC<HanaTesterPassCardProps> = ({
  walletConnected,
  claimed,
  onConnectWallet,
  onClaim,
  onAfterClaimSuccess,
  onOpenCatalog,
  onOpenSwapGuide,
  onOpenWallet,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string>('');

  const handleClaimClick = async () => {
    if (!onClaim || busy || claimed) return;
    soundEngine.playUiClick();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await onClaim();
      if (res.ok) {
        soundEngine.playUiConfirm();
        if (res.explorerUrl) setReceiptUrl(res.explorerUrl);
        onAfterClaimSuccess?.({
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
          amountNear: res.amountNear,
        });
      } else {
        setErrorMsg(res.error || 'Could not claim your Welcome Pass right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-hana-tester-pass-card="true" className="w-full space-y-2 pt-2">
      {/* Original Cerria Sakura Physical Gift Card (1.62:1 proportion) */}
      <div
        role={!claimed && walletConnected && onClaim ? 'button' : undefined}
        tabIndex={!claimed && walletConnected && onClaim ? 0 : undefined}
        onClick={() => {
          if (!claimed && walletConnected && onClaim && !busy) {
            void handleClaimClick();
          }
        }}
        onKeyDown={(e) => {
          if (
            (e.key === 'Enter' || e.key === ' ') &&
            !claimed &&
            walletConnected &&
            onClaim &&
            !busy
          ) {
            e.preventDefault();
            void handleClaimClick();
          }
        }}
        className={`group relative w-full aspect-[1.62/1] rounded-[14px] overflow-hidden shadow-[0_8px_20px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/10 transition-transform duration-200 ${
          !claimed && walletConnected && onClaim && !busy
            ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.99]'
            : ''
        }`}
      >
        <HanaTesterPassCardArtwork />

        {claimed && (
          <div className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#3b2c66]/92 text-pink-100 border border-pink-200/50 text-[10px] font-extrabold tracking-wide shadow-md">
            <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
            <span>CLAIMED</span>
          </div>
        )}
      </div>

      {/* Compact CTA Inside Hana's Bubble */}
      {!walletConnected ? (
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onConnectWallet?.();
          }}
          className="w-full py-2 px-4 rounded-full bg-[#3b2c66] hover:bg-[#4c3882] text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
        >
          Sign in to Claim Gift Card
        </button>
      ) : claimed ? (
        <div className="space-y-1.5">
          {receiptUrl && (
            <div className="flex items-center justify-between px-1 text-[10.5px] text-slate-600">
              <span>Gasless transfer confirmed</span>
              <a
                href={receiptUrl}
                target="_blank"
                rel="noreferrer"
                className="underline text-[#3b2c66] font-semibold"
              >
                View Receipt ↗
              </a>
            </div>
          )}
          {(onOpenCatalog || onOpenSwapGuide || onOpenWallet) && (
            <div className="flex flex-wrap gap-1.5">
              {onOpenCatalog && (
                <button
                  type="button"
                  data-hana-pass-open-catalog="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenCatalog();
                  }}
                  className="flex-1 min-w-[110px] py-1.5 px-3 rounded-full bg-[#ffd23f] hover:bg-amber-300 text-slate-950 font-extrabold text-[11px] inline-flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Catalog</span>
                </button>
              )}
              {onOpenSwapGuide && (
                <button
                  type="button"
                  data-hana-pass-open-swap-guide="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenSwapGuide();
                  }}
                  className="flex-1 min-w-[125px] py-1.5 px-3 rounded-full bg-[#3b2c66] hover:bg-[#4c3882] text-white font-bold text-[11px] inline-flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Swap → RESPITE</span>
                </button>
              )}
              {onOpenWallet && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenWallet();
                  }}
                  className="py-1.5 px-2.5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-[10.5px] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <Wallet className="w-3 h-3" aria-hidden="true" />
                  <span>Wallet</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          data-hana-claim-tester-pass-btn="true"
          disabled={busy}
          onClick={() => {
            void handleClaimClick();
          }}
          className="w-full py-2 px-4 rounded-full bg-[#3b2c66] hover:bg-[#4c3882] disabled:opacity-60 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
        >
          {busy ? 'Sending to Your Wallet...' : 'Claim Gift Card (Gasless)'}
        </button>
      )}

      {errorMsg && (
        <div className="text-[10.5px] font-medium text-rose-700 bg-rose-100 border border-rose-200 rounded-xl px-2.5 py-1.5">
          {errorMsg}
        </div>
      )}
    </div>
  );
};
