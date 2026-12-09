import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  SOLANA_CONFIG,
  formatShortSolanaAddress,
  isValidSolanaAddress,
} from '../lib/solanaConfig';
import { buildSolanaPayQrDataUri } from '../lib/solanaPay';
import {
  buildCheckoutSolanaPayUri,
  checkSolanaPayReferenceOnChain,
  computeCheckoutAmounts,
  generateSolanaPayReferenceKey,
  type CheckoutCurrency,
  type CheckoutPaymentMode,
} from '../lib/solanaPayCheckout';

export interface SolanaPayCheckoutResult {
  ok: boolean;
  txHash?: string;
  explorerUrl?: string;
  error?: string;
}

export interface SolanaPayQrConfirmedPayload {
  currency: 'SOL' | 'USDC';
  txHash: string;
  explorerUrl: string;
  payer?: string;
  reference: string;
}

export interface SolanaPayCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  actionLabel: string;
  deliveryLabel: string;
  badgeNote?: string;
  priceRespite: number;
  usdOverride?: number | null;
  allowRespite?: boolean;
  defaultCurrency?: CheckoutCurrency;
  defaultMode?: CheckoutPaymentMode;
  recipientAddress?: string;
  recipientLabel?: string;
  accountDisplayName: string;
  accountWalletAddress: string;
  walletConnected: boolean;
  onConnectWallet?: () => void;
  onOpenWalletTopUp?: () => void;
  respiteBalance: number;
  solBalance: number;
  usdcBalance: number;
  solUsdPrice: number;
  memoPayload: string;
  onConfirmDirect: (currency: CheckoutCurrency) => Promise<SolanaPayCheckoutResult>;
  onQrPaymentConfirmed: (
    payload: SolanaPayQrConfirmedPayload,
  ) => Promise<SolanaPayCheckoutResult | void> | SolanaPayCheckoutResult | void;
}

const QUOTE_TTL_SECONDS = 300; // 5-minute quote lock

/** Official Solana 3-bar gradient mark used in Solana Pay buttons & badges. */
export const SolanaPayMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 397.7 311.7"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="solanaPayGradA" x1="360.88" y1="351.46" x2="141.21" y2="-69.29" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#00FFA3" />
        <stop offset="1" stopColor="#DC1FFF" />
      </linearGradient>
    </defs>
    <path
      d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
      fill="url(#solanaPayGradA)"
    />
    <path
      d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
      fill="url(#solanaPayGradA)"
    />
    <path
      d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
      fill="url(#solanaPayGradA)"
    />
  </svg>
);

export const SolanaPayWordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-1.5 font-extrabold tracking-tight ${className}`}>
    <SolanaPayMark className="w-3.5 h-3.5 shrink-0" />
    <span>Pay</span>
  </span>
);

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Unified Cerria Pay / Solana Pay checkout modal styled 1:1 with InGameWalletConfirmModal
 * (#13191f / #0a0e12 / #4bcc00 / #5cce14). Supports RESPITE, SOL, and USDC plus
 * cross-wallet Solana Pay QR scanning where items always deliver to the logged-in account.
 */
export const SolanaPayCheckoutModal: React.FC<SolanaPayCheckoutModalProps> = ({
  isOpen,
  onClose,
  title,
  actionLabel,
  deliveryLabel,
  badgeNote,
  priceRespite,
  usdOverride = null,
  allowRespite = true,
  defaultCurrency,
  defaultMode = 'direct',
  recipientAddress,
  recipientLabel,
  accountDisplayName,
  accountWalletAddress,
  walletConnected,
  onConnectWallet,
  onOpenWalletTopUp,
  respiteBalance,
  solBalance,
  usdcBalance,
  solUsdPrice,
  memoPayload,
  onConfirmDirect,
  onQrPaymentConfirmed,
}) => {
  const effectiveDefaultCurrency: CheckoutCurrency = useMemo(() => {
    if (defaultCurrency && (defaultCurrency !== 'RESPITE' || allowRespite)) {
      return defaultCurrency;
    }
    if (allowRespite && respiteBalance >= priceRespite && priceRespite > 0) {
      return 'RESPITE';
    }
    return 'SOL';
  }, [defaultCurrency, allowRespite, respiteBalance, priceRespite]);

  const [currency, setCurrency] = useState<CheckoutCurrency>(effectiveDefaultCurrency);
  const [mode, setMode] = useState<CheckoutPaymentMode>(
    effectiveDefaultCurrency === 'RESPITE' ? 'direct' : defaultMode,
  );
  const [referenceKey, setReferenceKey] = useState<string>(() => generateSolanaPayReferenceKey());
  const [sessionStartedAtSec, setSessionStartedAtSec] = useState<number>(() =>
    Math.floor(Date.now() / 1000),
  );
  const [lockedSolUsdPrice, setLockedSolUsdPrice] = useState<number>(solUsdPrice);
  const [secondsLeft, setSecondsLeft] = useState<number>(QUOTE_TTL_SECONDS);
  const [busy, setBusy] = useState(false);
  const [checkingQr, setCheckingQr] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedReceipt, setConfirmedReceipt] = useState<{
    txHash: string;
    explorerUrl?: string;
    paidWith: CheckoutCurrency;
    viaQr: boolean;
  } | null>(null);

  const wasOpenRef = useRef<boolean>(false);

  // Reset session state & lock live FX quote ONLY on modal open transition (false -> true),
  // so background balance or price ticks never wipe an in-flight checkout or QR reference.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setCurrency(effectiveDefaultCurrency);
    setMode(effectiveDefaultCurrency === 'RESPITE' ? 'direct' : defaultMode);
    setReferenceKey(generateSolanaPayReferenceKey());
    setSessionStartedAtSec(Math.floor(Date.now() / 1000));
    setLockedSolUsdPrice(solUsdPrice);
    setSecondsLeft(QUOTE_TTL_SECONDS);
    setBusy(false);
    setCheckingQr(false);
    setCopiedUri(false);
    setErrorMsg(null);
    setConfirmedReceipt(null);
  }, [isOpen, effectiveDefaultCurrency, defaultMode, solUsdPrice]);

  // Countdown timer
  useEffect(() => {
    if (!isOpen || confirmedReceipt) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, confirmedReceipt]);

  const isExpired = secondsLeft <= 0 && !confirmedReceipt;

  const quote = useMemo(
    () =>
      computeCheckoutAmounts({
        priceRespite,
        solUsdPrice: lockedSolUsdPrice,
        usdOverride,
      }),
    [priceRespite, lockedSolUsdPrice, usdOverride],
  );

  const resolvedRecipient = useMemo(() => {
    const candidate = (recipientAddress || SOLANA_CONFIG.treasuryWallet || '').trim();
    return candidate;
  }, [recipientAddress]);

  const solanaPayUri = useMemo(() => {
    if (currency === 'RESPITE' || !isValidSolanaAddress(resolvedRecipient)) return '';
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      return buildCheckoutSolanaPayUri({
        currency,
        recipient: resolvedRecipient,
        quote,
        reference: referenceKey,
        label: 'Cerria City',
        message: actionLabel,
        memo: memoPayload,
        origin,
        preferTransactionRequest: true,
      });
    } catch {
      return '';
    }
  }, [currency, resolvedRecipient, quote, referenceKey, actionLabel, memoPayload]);

  const qrDataUri = useMemo(() => {
    if (!solanaPayUri) return '';
    try {
      return buildSolanaPayQrDataUri(solanaPayUri, {
        sizePx: 180,
        quietZone: 4,
        darkColor: '#0a0e12',
        lightColor: '#ffffff',
      });
    } catch {
      return '';
    }
  }, [solanaPayUri]);

  // Automatic on-chain reference polling when QR tab is active.
  // NOTE: Depends on boolean `isExpired` (NOT per-second `secondsLeft`) so the 3.5s
  // polling interval actually fires instead of being cleared every 1000ms.
  useEffect(() => {
    if (
      !isOpen ||
      confirmedReceipt ||
      mode !== 'qr' ||
      currency === 'RESPITE' ||
      isExpired ||
      !isValidSolanaAddress(resolvedRecipient)
    ) {
      return;
    }

    let cancelled = false;
    const pollOnce = async () => {
      if (cancelled) return;
      const res = await checkSolanaPayReferenceOnChain({
        reference: referenceKey,
        recipient: resolvedRecipient,
        currency,
        quote,
        sessionStartedAtSec,
      });
      if (cancelled) return;
      if (res.confirmed && res.txHash && res.explorerUrl) {
        setBusy(true);
        try {
          const deliveryRes = await onQrPaymentConfirmed({
            currency,
            txHash: res.txHash,
            explorerUrl: res.explorerUrl,
            payer: res.payer,
            reference: referenceKey,
          });
          if (deliveryRes && deliveryRes.ok === false) {
            setErrorMsg(deliveryRes.error || 'Payment confirmed but item delivery failed.');
            return;
          }
          soundEngine.playUiClick();
          setConfirmedReceipt({
            txHash: res.txHash,
            explorerUrl: res.explorerUrl,
            paidWith: currency,
            viaQr: true,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Delivery error after QR payment.');
        } finally {
          setBusy(false);
        }
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    };

    const interval = window.setInterval(() => {
      void pollOnce();
    }, 3500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    isOpen,
    confirmedReceipt,
    mode,
    currency,
    isExpired,
    referenceKey,
    sessionStartedAtSec,
    resolvedRecipient,
    quote,
    onQrPaymentConfirmed,
  ]);

  if (!isOpen) return null;

  const networkLabel = SOLANA_CONFIG.cluster === 'mainnet-beta' ? 'Solana Mainnet' : 'Solana Devnet';
  const shortAccountWallet = isValidSolanaAddress(accountWalletAddress)
    ? formatShortSolanaAddress(accountWalletAddress, 4, 4)
    : accountWalletAddress || 'Guest';
  const shortRecipient = isValidSolanaAddress(resolvedRecipient)
    ? formatShortSolanaAddress(resolvedRecipient, 4, 4)
    : resolvedRecipient || 'Not configured';

  const activeBalance =
    currency === 'RESPITE' ? respiteBalance : currency === 'SOL' ? solBalance : usdcBalance;
  const requiredAmount =
    currency === 'RESPITE' ? quote.respite : currency === 'SOL' ? quote.sol : quote.usdc;
  const hasEnoughBalance = activeBalance >= requiredAmount;

  const amountLabel =
    currency === 'RESPITE'
      ? `${quote.respite.toLocaleString()} RESPITE`
      : currency === 'SOL'
        ? `${quote.sol.toFixed(4)} SOL`
        : `${quote.usdc.toFixed(2)} USDC`;

  const handleManualQrCheck = async () => {
    if (currency === 'RESPITE' || checkingQr || !isValidSolanaAddress(resolvedRecipient)) return;
    soundEngine.playUiClick();
    setCheckingQr(true);
    setErrorMsg(null);
    try {
      const res = await checkSolanaPayReferenceOnChain({
        reference: referenceKey,
        recipient: resolvedRecipient,
        currency,
        quote,
        sessionStartedAtSec,
      });
      if (res.confirmed && res.txHash && res.explorerUrl) {
        const deliveryRes = await onQrPaymentConfirmed({
          currency,
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
          payer: res.payer,
          reference: referenceKey,
        });
        if (deliveryRes && deliveryRes.ok === false) {
          setErrorMsg(deliveryRes.error || 'Delivery failed after payment verification.');
          return;
        }
        setConfirmedReceipt({
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
          paidWith: currency,
          viaQr: true,
        });
      } else {
        setErrorMsg(
          res.error || 'No confirmed payment detected yet for this QR reference. Please wait a few seconds after scanning.',
        );
      }
    } finally {
      setCheckingQr(false);
    }
  };

  const handleDirectPay = async () => {
    soundEngine.playUiClick();
    setErrorMsg(null);
    if (!walletConnected) {
      onConnectWallet?.();
      return;
    }
    setBusy(true);
    try {
      const res = await onConfirmDirect(currency);
      if (!res.ok) {
        setErrorMsg(res.error || 'Payment transaction was cancelled or failed.');
        return;
      }
      setConfirmedReceipt({
        txHash: res.txHash || 'confirmed',
        explorerUrl: res.explorerUrl,
        paidWith: currency,
        viaQr: false,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected payment error.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshQuote = () => {
    soundEngine.playUiClick();
    setReferenceKey(generateSolanaPayReferenceKey());
    setSessionStartedAtSec(Math.floor(Date.now() / 1000));
    setLockedSolUsdPrice(solUsdPrice);
    setSecondsLeft(QUOTE_TTL_SECONDS);
    setErrorMsg(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-solana-pay-checkout="true"
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3.5 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-[392px] rounded-2xl bg-[#13191f] border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-[#dfe5ec] overflow-hidden">
        {/* 2.5px Solana × CoinGecko top hairline */}
        <div
          className="h-[2.5px] w-full"
          style={{ background: 'linear-gradient(90deg, #4bcc00 0%, #14F195 50%, #9945FF 100%)' }}
        />

        {/* Header (1:1 with InGameWalletConfirmModal) */}
        <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.09] bg-[#0a0e12]/70 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#5cce14]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{networkLabel} · Cerria Pay</span>
            </div>
            <h2 className="mt-1 text-base font-bold tracking-tight text-[#dfe5ec] leading-tight">
              {isExpired ? 'Quote Expired' : title}
            </h2>
            <div className="mt-0.5 text-[11px] text-[#8796a6] truncate">
              Delivered to:{' '}
              <span className="text-[#dfe5ec] font-semibold">{accountDisplayName}</span>{' '}
              <span className="font-mono">({shortAccountWallet})</span>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close checkout"
            className="w-7 h-7 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#8796a6] hover:text-[#dfe5ec] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Countdown & CoinGecko Pro Live FX strip */}
          {!confirmedReceipt && (
            <div
              className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-medium ${
                isExpired
                  ? 'bg-[#2a1419] border-[#f0616d]/35 text-[#f7a8b0]'
                  : secondsLeft <= 30
                    ? 'bg-[#261f12] border-[#f5b13d]/35 text-[#f7d08a]'
                    : 'bg-[#0a0e12] border-white/[0.09] text-[#becbda]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isExpired ? 'Quote lock expired' : 'Live CoinGecko rate lock'}</span>
              </span>
              {!isExpired ? (
                <span className="font-mono tabular-nums font-semibold text-[#5cce14]">
                  {formatCountdown(secondsLeft)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleRefreshQuote}
                  className="text-[11px] font-bold underline text-[#dfe5ec] cursor-pointer"
                >
                  Refresh
                </button>
              )}
            </div>
          )}

          {/* Currency Selector (RESPITE | SOL | USDC) */}
          {!confirmedReceipt && (
            <div>
              <div className="flex items-center justify-between text-[11px] text-[#8796a6] mb-1.5">
                <span>Pay with</span>
                <span
                  className={`font-mono ${
                    hasEnoughBalance ? 'text-[#5cce14]' : 'text-[#f7d08a]'
                  }`}
                >
                  Bal: {activeBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })}{' '}
                  {currency}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['RESPITE', 'SOL', 'USDC'] as const).map((cur) => {
                  const disabled = cur === 'RESPITE' && !allowRespite;
                  const active = cur === currency;
                  const subPrice =
                    cur === 'RESPITE'
                      ? allowRespite
                        ? `${quote.respite}`
                        : 'N/A'
                      : cur === 'SOL'
                        ? quote.sol.toFixed(4)
                        : quote.usdc.toFixed(2);
                  return (
                    <button
                      key={cur}
                      type="button"
                      disabled={disabled || busy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setCurrency(cur);
                        setErrorMsg(null);
                        if (cur === 'RESPITE') setMode('direct');
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition text-center ${
                        disabled
                          ? 'opacity-35 cursor-not-allowed bg-[#0a0e12] border-white/[0.06] text-[#8796a6]'
                          : active
                            ? 'cursor-pointer bg-[#4bcc00]/15 border-[#5cce14] text-[#5cce14]'
                            : 'cursor-pointer bg-[#0a0e12] border-white/[0.09] text-[#becbda] hover:border-white/25'
                      }`}
                    >
                      <div>{cur}</div>
                      <div className="text-[10px] font-mono font-normal opacity-80 mt-0.5">
                        {subPrice}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Payment Mode Switcher (Connected Wallet vs Solana Pay QR) */}
          {!confirmedReceipt && currency !== 'RESPITE' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0a0e12] border border-white/[0.09]">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  soundEngine.playUiClick();
                  setMode('direct');
                  setErrorMsg(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  mode === 'direct'
                    ? 'bg-[#19212a] text-[#dfe5ec] border border-white/[0.12]'
                    : 'text-[#8796a6] hover:text-[#dfe5ec]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Connected Wallet</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  soundEngine.playUiClick();
                  setMode('qr');
                  setErrorMsg(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  mode === 'qr'
                    ? 'bg-[#19212a] text-[#5cce14] border border-[#5cce14]/40'
                    : 'text-[#8796a6] hover:text-[#dfe5ec]'
                }`}
              >
                <SolanaPayMark className="w-3.5 h-3.5 shrink-0" />
                <span>Solana Pay QR</span>
              </button>
            </div>
          )}

          {/* Main Content: Confirmed Receipt / QR View / Direct Summary */}
          {confirmedReceipt ? (
            <div className="rounded-xl bg-[#0a0e12] border border-[#5cce14]/40 p-4 text-center space-y-2.5">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#4bcc00]/20 text-[#5cce14] flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="text-sm font-bold text-[#5cce14]">
                On-Chain Payment Confirmed
              </div>
              <div className="text-xs text-[#dfe5ec] font-semibold">{actionLabel}</div>
              <div className="text-[11px] text-[#8796a6]">
                Delivered to <span className="text-[#dfe5ec] font-medium">{deliveryLabel}</span>
                {confirmedReceipt.viaQr ? ' via Solana Pay QR' : ''}
              </div>
              {confirmedReceipt.explorerUrl && (
                <a
                  href={confirmedReceipt.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#13191f] border border-white/[0.09] text-[#5cce14] hover:text-[#7ee03e]"
                >
                  <span>
                    Solscan Tx: {formatShortSolanaAddress(confirmedReceipt.txHash, 5, 5)}
                  </span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          ) : mode === 'qr' && currency !== 'RESPITE' ? (
            <div className="rounded-xl bg-[#0a0e12] border border-white/[0.09] p-3.5 space-y-3">
              <div className="flex flex-col items-center text-center gap-2.5">
                {qrDataUri ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="relative rounded-xl bg-white p-2 shadow-md">
                      <img
                        src={qrDataUri}
                        alt="Solana Pay QR Code"
                        className="w-40 h-40 block"
                      />
                    </div>
                    <SolanaPayWordmark className="text-[11px] text-[#dfe5ec]" />
                  </div>
                ) : (
                  <div className="w-40 h-40 rounded-xl bg-[#13191f] border border-white/[0.09] flex items-center justify-center text-xs text-[#8796a6] p-3 text-center">
                    {!isValidSolanaAddress(resolvedRecipient)
                      ? 'Treasury address not configured.'
                      : 'Unable to encode QR payload.'}
                  </div>
                )}
                <div className="space-y-0.5">
                  <div className="font-mono font-bold text-sm text-[#5cce14]">{amountLabel}</div>
                  <div className="text-[11px] text-[#becbda]">
                    ≈ ${quote.usd.toFixed(2)} USD · 1 SOL = ${lockedSolUsdPrice.toFixed(2)}
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4bcc00]/10 border border-[#5cce14]/30 text-[10.5px] text-[#a9e87e]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#5cce14] animate-pulse" />
                  <span>Scan with any mobile wallet (Phantom / Solflare)</span>
                </div>
              </div>
              <div className="pt-2.5 border-t border-white/[0.07] space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8796a6]">Item</span>
                  <span className="text-[#dfe5ec] font-semibold text-right">{actionLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8796a6]">Delivered to</span>
                  <span className="text-[#5cce14] font-medium text-right">{deliveryLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8796a6]">Pay from</span>
                  <span className="text-[#becbda] text-right">Any Solana Wallet</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0a0e12] border border-white/[0.09] divide-y divide-white/[0.07] text-xs overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <span className="text-[#8796a6] shrink-0">Action</span>
                <span className="font-semibold text-[#dfe5ec] text-right">{actionLabel}</span>
              </div>
              <div className="px-3.5 py-2.5 bg-[#4bcc00]/[0.08] space-y-0.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#a9e87e] font-medium">Amount</span>
                  <span className="font-mono tabular-nums font-bold text-sm text-[#5cce14]">
                    {amountLabel}
                  </span>
                </div>
                <div className="text-[10.5px] text-[#becbda] text-right">
                  ≈ ${quote.usd.toFixed(2)} USD (CoinGecko live)
                </div>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                <span className="text-[#8796a6] shrink-0">Delivered to</span>
                <span className="text-[#dfe5ec] font-medium text-right">{deliveryLabel}</span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-3 text-[11px]">
                <span className="text-[#8796a6] shrink-0">Recipient</span>
                <span className="font-mono text-[#becbda] text-right">
                  {recipientLabel ? `${recipientLabel} (${shortRecipient})` : shortRecipient}
                </span>
              </div>
              {badgeNote && (
                <div className="px-3.5 py-2 flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-[#8796a6] shrink-0">Details</span>
                  <span className="text-[#a9e87e] text-right">{badgeNote}</span>
                </div>
              )}
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-[#2a1419] border border-[#f0616d]/35 text-[11px] text-[#f7a8b0] text-center">
              {errorMsg}
            </div>
          )}

          {/* Footer Buttons */}
          {confirmedReceipt ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
            >
              Done
            </button>
          ) : isExpired ? (
            <button
              type="button"
              onClick={handleRefreshQuote}
              className="w-full py-2.5 px-4 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#dfe5ec] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer"
            >
              Generate New Quote &amp; QR
            </button>
          ) : mode === 'qr' && currency !== 'RESPITE' ? (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!solanaPayUri}
                onClick={() => {
                  if (!solanaPayUri) return;
                  soundEngine.playUiClick();
                  void navigator.clipboard?.writeText(solanaPayUri);
                  setCopiedUri(true);
                  window.setTimeout(() => setCopiedUri(false), 1500);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#becbda] hover:text-[#dfe5ec] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                {copiedUri ? (
                  <Check className="w-3.5 h-3.5 text-[#5cce14]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copiedUri ? 'URI Copied' : 'Copy URI'}</span>
              </button>
              <button
                type="button"
                disabled={checkingQr || busy || !solanaPayUri}
                onClick={() => void handleManualQrCheck()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-50 text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkingQr ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checkingQr ? 'Checking…' : 'Check Payment'}</span>
              </button>
            </div>
          ) : !walletConnected ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onConnectWallet?.();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
              >
                Connect Solana Wallet
              </button>
              {currency !== 'RESPITE' && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setMode('qr');
                  }}
                  className="py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#5cce14] border border-[#5cce14]/35 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Scan QR
                </button>
              )}
            </div>
          ) : !hasEnoughBalance ? (
            <div className="flex gap-2">
              {currency === 'RESPITE' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenWalletTopUp?.();
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#becbda] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Top Up RESPITE
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setCurrency('SOL');
                      setMode('qr');
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#f5b13d] hover:bg-[#f7c05e] text-[#1a1204] font-bold text-xs transition-colors cursor-pointer"
                  >
                    Pay with SOL / QR →
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClose();
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#becbda] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setMode('qr');
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
                  >
                    Pay via Another Wallet QR
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#becbda] hover:text-[#dfe5ec] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDirectPay()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-50 text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
              >
                {busy ? 'Confirming…' : `Confirm · ${amountLabel}`}
              </button>
            </div>
          )}

          <p className="text-[10.5px] text-[#8796a6] text-center leading-relaxed">
            Real on-chain {networkLabel} settlement · Cross-wallet QR payments deliver directly to{' '}
            <span className="text-[#becbda]">{accountDisplayName}</span>.
          </p>
        </div>
      </div>
    </div>
  );
};
