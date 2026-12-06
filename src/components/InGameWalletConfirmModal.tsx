import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, Fingerprint, ShieldCheck, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { formatShortSolanaAddress, isValidSolanaAddress } from '../lib/solanaConfig';
import { hasWalletPasskey, verifyWalletPasskey } from '../lib/walletPinLock';
import {
  canConfirmPendingTx,
  formatPendingTxCountdown,
  formatPendingTxSummary,
  getPendingTxRemainingSeconds,
  type PendingWalletTxItem,
} from '../lib/pendingWalletTxQueue';

/**
 * In-phone glassmorphism Solana transaction confirmation modal.
 * Rendered inside the Wallet app container with live CoinGecko USD pricing,
 * Solana network fee transparency, Solscan links, and SPL safety badges.
 */

export interface InGameWalletConfirmModalProps {
  pendingTx: PendingWalletTxItem | null;
  nowMs: number;
  onConfirm: (txId: string) => void;
  onReject: (txId: string) => void;
  onClose?: () => void;
}

export const InGameWalletConfirmModal: React.FC<InGameWalletConfirmModalProps> = ({
  pendingTx,
  nowMs,
  onConfirm,
  onReject,
  onClose,
}) => {
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  if (!pendingTx) return null;

  const summary = formatPendingTxSummary(pendingTx.request);
  const remainingSeconds = getPendingTxRemainingSeconds(pendingTx, nowMs);
  const isExpired = !canConfirmPendingTx(pendingTx, nowMs);

  const signerDisplay = isValidSolanaAddress(pendingTx.request.signerAccountId)
    ? formatShortSolanaAddress(pendingTx.request.signerAccountId, 6, 6)
    : pendingTx.request.signerAccountId;

  const safetyTone =
    summary.safetyVerdict === 'healthy'
      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
      : summary.safetyVerdict === 'high_risk'
        ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
        : 'bg-amber-500/15 border-amber-400/35 text-amber-200';

  const safetyHeading =
    summary.safetyVerdict === 'healthy'
      ? 'Token Check: Looks Healthy'
      : summary.safetyVerdict === 'high_risk'
        ? 'Token Check: High Risk'
        : 'Token Check: Check Carefully';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Solana payment in Wallet"
      data-ingame-wallet-confirm="true"
      data-ingame-wallet-confirm-expired={isExpired ? 'true' : 'false'}
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#090d16]/72 backdrop-blur-md p-3.5 select-none"
    >
      <div className="relative w-full max-w-[336px] rounded-[24px] bg-gradient-to-b from-[#171d2c]/95 via-[#111622]/94 to-[#0c101a]/96 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_64px_rgba(0,0,0,0.65)] text-white overflow-hidden">
        <div className="px-4 pt-3.5 pb-3 border-b border-white/12 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-semibold text-[#14F195]">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{summary.networkLabel} · On-Chain Review</span>
            </div>
            <h2 className="mt-1.5 text-base font-semibold tracking-tight text-white leading-tight">
              {isExpired ? 'Request Expired' : 'Confirm Request'}
            </h2>
            <div className="mt-0.5 text-[11px] font-mono text-white/55 truncate">
              {signerDisplay}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close review"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-3">
          {/* Expiry pill */}
          <div
            className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-medium ${
              isExpired
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                : remainingSeconds <= 20
                  ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                  : 'bg-white/[0.06] border-white/12 text-white/75'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isExpired ? 'This request has expired' : 'Time left to confirm'}</span>
            </span>
            {!isExpired && (
              <span className="font-mono tabular-nums font-semibold">
                {formatPendingTxCountdown(remainingSeconds)}
              </span>
            )}
          </div>

          {/* Pre-swap SPL safety badge when present */}
          {summary.safetyVerdict && (
            <div className={`px-3 py-2 rounded-xl border text-[11px] space-y-0.5 ${safetyTone}`}>
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {summary.safetyVerdict === 'healthy' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{safetyHeading}</span>
                </span>
                {summary.tokenExplorerUrl && (
                  <a
                    href={summary.tokenExplorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10px] underline text-sky-300 shrink-0"
                  >
                    <span>Solscan</span>
                    <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                  </a>
                )}
              </div>
              {summary.safetyNote && (
                <div className="text-[10.5px] opacity-85 leading-snug">{summary.safetyNote}</div>
              )}
            </div>
          )}

          {/* Request details */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/12 divide-y divide-white/10 text-xs">
            <div className="px-3.5 py-2.5 flex items-start justify-between gap-3">
              <span className="text-white/55 shrink-0">Action</span>
              <span className="font-semibold text-white text-right">{summary.actionLabel}</span>
            </div>

            {summary.amountLabel && (
              <div className="px-3.5 py-2.5 bg-emerald-500/10 space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-emerald-200 font-medium shrink-0">Amount</span>
                  <span className="font-mono tabular-nums font-bold text-sm text-emerald-300 text-right">
                    {summary.amountLabel}
                  </span>
                </div>
                {summary.usdEstimateLabel && (
                  <div className="text-[10px] text-emerald-100/80 text-right">
                    {summary.usdEstimateLabel}
                  </div>
                )}
                {summary.solEstimateLabel && (
                  <div className="text-[10px] text-emerald-200/75 text-right font-mono tabular-nums">
                    {summary.solEstimateLabel}
                  </div>
                )}
              </div>
            )}

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-white/55 shrink-0">Recipient</span>
              <div className="flex items-center gap-1.5 min-w-0 justify-end">
                <span className="font-mono text-white/85 truncate max-w-[140px]">
                  {summary.recipientLabel}
                </span>
                {summary.recipientExplorerUrl && (
                  <a
                    href={summary.recipientExplorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Inspect recipient on Solscan"
                    className="text-sky-300 hover:text-sky-200 shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {summary.detailRows.map(([label, value]) => (
              <div key={label} className="px-3.5 py-2 flex items-start justify-between gap-3">
                <span className="text-white/55 shrink-0">{label}</span>
                <span className="font-mono text-white/80 text-right truncate max-w-[180px]">
                  {value}
                </span>
              </div>
            ))}

            <div className="px-3.5 py-2 flex items-start justify-between gap-3 text-[11px]">
              <span className="text-white/50 shrink-0">Fee</span>
              <span className="text-white/75 text-right">{summary.feeNote}</span>
            </div>
          </div>

          {summary.usdEstimateLabel && (
            <div className="flex justify-center">
              <CoinGeckoAttributionBadge variant="market" compact />
            </div>
          )}

          {/* Actions */}
          {passkeyError && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-[11px] text-rose-200 text-center">
              {passkeyError}
            </div>
          )}

          {isExpired ? (
            <button
              type="button"
              data-ingame-wallet-reject="true"
              onClick={() => {
                soundEngine.playUiClick();
                onReject(pendingTx.id);
              }}
              className="w-full py-2.5 px-4 rounded-full bg-white/14 hover:bg-white/22 text-white border border-white/20 font-semibold text-xs transition-colors cursor-pointer active:scale-[0.98]"
            >
              Dismiss Expired Request
            </button>
          ) : (
            <div className="flex gap-2.5">
              <button
                type="button"
                data-ingame-wallet-reject="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onReject(pendingTx.id);
                }}
                className="flex-1 py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/18 text-white/90 border border-white/18 font-semibold text-xs transition-colors cursor-pointer active:scale-[0.98]"
              >
                Reject
              </button>
              <button
                type="button"
                data-ingame-wallet-approve="true"
                disabled={passkeyBusy}
                onClick={async () => {
                  soundEngine.playUiClick();
                  setPasskeyError(null);
                  if (hasWalletPasskey(pendingTx.request.signerAccountId)) {
                    setPasskeyBusy(true);
                    try {
                      const res = await verifyWalletPasskey(pendingTx.request.signerAccountId);
                      if (!res.ok) {
                        setPasskeyError(res.error || 'Passkey verification failed.');
                        return;
                      }
                    } finally {
                      setPasskeyBusy(false);
                    }
                  }
                  onConfirm(pendingTx.id);
                }}
                className="flex-1 py-2.5 px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs shadow-sm transition-colors cursor-pointer active:scale-[0.98] inline-flex items-center justify-center gap-1.5"
              >
                {hasWalletPasskey(pendingTx.request.signerAccountId) && (
                  <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{passkeyBusy ? 'Verifying...' : 'Confirm'}</span>
              </button>
            </div>
          )}

          <p className="text-[10.5px] text-white/50 text-center leading-relaxed">
            Tapping Confirm signs and broadcasts a real on-chain {summary.networkLabel} transaction
            with a Solscan receipt.
          </p>
        </div>
      </div>
    </div>
  );
};
