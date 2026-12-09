import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  SOLANA_CONFIG,
  isValidSolanaAddress,
} from '../lib/solanaConfig';
import {
  formatFriendlyPaymentMethod,
  generateCerriaOrderNumber,
  saveOrderReceiptForAccount,
  type CerriaOrderReceipt,
  type OrderReceiptLineItem,
} from '../lib/orderReceipt';
import { BoutiqueReceiptModal } from './BoutiqueReceiptModal';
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
  itemCategory?: string;
  storeLocation?: string;
  serviceFeeRespite?: number;
  receiptItems?: OrderReceiptLineItem[];
  deliveryLabel: string;
  badgeNote?: string;
  onEquipNow?: () => void;
  equipLabel?: string;
  onReceiptCreated?: (receipt: CerriaOrderReceipt) => void;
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
  itemCategory,
  storeLocation = 'West Plaza',
  serviceFeeRespite = 0,
  receiptItems,
  deliveryLabel,
  badgeNote,
  onEquipNow,
  equipLabel = 'Equip Now',
  onReceiptCreated,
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
    orderReceipt: CerriaOrderReceipt;
  } | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);

  const finalizeConfirmedReceipt = (params: {
    txHash: string;
    explorerUrl?: string;
    paidWith: CheckoutCurrency;
    viaQr: boolean;
  }) => {
    const friendly = formatFriendlyPaymentMethod({
      settlementCurrency: 'RESPITE',
      paidWith: params.paidWith,
      viaQr: params.viaQr,
    });
    const normalizedItems: OrderReceiptLineItem[] =
      receiptItems && receiptItems.length > 0
        ? receiptItems
        : [
            {
              name: actionLabel,
              category: itemCategory || 'Boutique Item',
              quantity: 1,
              unitPrice: Math.max(0, priceRespite - serviceFeeRespite),
              subtotal: Math.max(0, priceRespite - serviceFeeRespite),
            },
          ];
    const subtotalAmount = Math.max(0, priceRespite - serviceFeeRespite);
    const orderReceipt: CerriaOrderReceipt = {
      orderNumber: generateCerriaOrderNumber(),
      accountKey: accountWalletAddress || accountDisplayName || 'guest',
      customerName: accountDisplayName || 'Cerria Resident',
      storeName: recipientLabel || title.replace(/\s*·.*$/, '').trim() || 'Cerria Boutique',
      storeLocation,
      status: 'PAID',
      createdAtIso: new Date().toISOString(),
      items: normalizedItems,
      currency: 'RESPITE',
      subtotalAmount,
      serviceFeeAmount: serviceFeeRespite,
      totalAmount: priceRespite,
      paymentMethodLabel: friendly.label,
      conversionNote: friendly.conversionNote,
      technicalRef: params.txHash !== 'confirmed' ? params.txHash : undefined,
      explorerUrl: params.explorerUrl,
    };
    saveOrderReceiptForAccount(orderReceipt);
    onReceiptCreated?.(orderReceipt);
    setConfirmedReceipt({
      ...params,
      orderReceipt,
    });
  };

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
    setIsReceiptModalOpen(false);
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

  // Keep latest callback in a ref so parent 4Hz HUD re-renders do not reset QR polling.
  const onQrPaymentConfirmedRef = useRef(onQrPaymentConfirmed);
  onQrPaymentConfirmedRef.current = onQrPaymentConfirmed;
  const qrInFlightRef = useRef<boolean>(false);
  const qrConfirmedRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      qrInFlightRef.current = false;
      qrConfirmedRef.current = false;
    }
  }, [isOpen, referenceKey]);

  // Automatic sequential on-chain reference polling when QR tab is active.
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
    let timerId: number | null = null;
    let consecutiveRpcErrors = 0;

    const scheduleNext = () => {
      if (cancelled || qrConfirmedRef.current) return;
      timerId = window.setTimeout(() => {
        void pollOnce();
      }, 3500);
    };

    const pollOnce = async () => {
      if (cancelled || qrConfirmedRef.current) return;
      if (qrInFlightRef.current) {
        scheduleNext();
        return;
      }
      qrInFlightRef.current = true;
      try {
        const res = await checkSolanaPayReferenceOnChain({
          reference: referenceKey,
          recipient: resolvedRecipient,
          currency,
          quote,
          sessionStartedAtSec,
        });
        if (cancelled || qrConfirmedRef.current) return;
        consecutiveRpcErrors = 0;
        if (res.confirmed && res.txHash && res.explorerUrl) {
          qrConfirmedRef.current = true;
          setBusy(true);
          try {
            const deliveryRes = await onQrPaymentConfirmedRef.current({
              currency,
              txHash: res.txHash,
              explorerUrl: res.explorerUrl,
              payer: res.payer,
              reference: referenceKey,
            });
            if (deliveryRes && deliveryRes.ok === false) {
              qrConfirmedRef.current = false;
              setErrorMsg(deliveryRes.error || 'Payment confirmed but item delivery failed.');
              return;
            }
            soundEngine.playUiClick();
            finalizeConfirmedReceipt({
              txHash: res.txHash,
              explorerUrl: res.explorerUrl,
              paidWith: currency,
              viaQr: true,
            });
          } catch (err) {
            qrConfirmedRef.current = false;
            setErrorMsg(err instanceof Error ? err.message : 'Delivery error after QR payment.');
          } finally {
            setBusy(false);
          }
        } else if (res.error) {
          setErrorMsg(res.error);
        }
      } catch (err) {
        consecutiveRpcErrors += 1;
        if (!cancelled && consecutiveRpcErrors >= 3) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Network busy while verifying QR payment. Retrying automatically...',
          );
        }
      } finally {
        qrInFlightRef.current = false;
        scheduleNext();
      }
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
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
  ]);

  if (!isOpen) return null;

  const activeBalance =
    currency === 'RESPITE' ? respiteBalance : currency === 'SOL' ? solBalance : usdcBalance;
  const requiredAmount =
    currency === 'RESPITE' ? quote.respite : currency === 'SOL' ? quote.sol : quote.usdc;
  const SOL_FEE_RESERVE = 0.00001;
  const hasEnoughBalance =
    currency === 'SOL'
      ? activeBalance >= requiredAmount + SOL_FEE_RESERVE
      : currency === 'USDC'
        ? activeBalance >= requiredAmount && solBalance >= SOL_FEE_RESERVE
        : activeBalance >= requiredAmount;

  const amountLabel =
    currency === 'RESPITE'
      ? `${quote.respite.toLocaleString()} RESPITE`
      : currency === 'SOL'
        ? `${quote.sol.toFixed(4)} SOL`
        : `${quote.usdc.toFixed(2)} USDC`;

  const handleManualQrCheck = async () => {
    if (
      currency === 'RESPITE' ||
      checkingQr ||
      qrInFlightRef.current ||
      qrConfirmedRef.current ||
      !isValidSolanaAddress(resolvedRecipient)
    ) {
      return;
    }
    soundEngine.playUiClick();
    qrInFlightRef.current = true;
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
        qrConfirmedRef.current = true;
        const deliveryRes = await onQrPaymentConfirmedRef.current({
          currency,
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
          payer: res.payer,
          reference: referenceKey,
        });
        if (deliveryRes && deliveryRes.ok === false) {
          qrConfirmedRef.current = false;
          setErrorMsg(deliveryRes.error || 'Delivery failed after payment verification.');
          return;
        }
        finalizeConfirmedReceipt({
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
          paidWith: currency,
          viaQr: true,
        });
      } else {
        setErrorMsg(
          res.error || 'No confirmed payment detected yet. Please wait a few seconds after scanning.',
        );
      }
    } catch (err) {
      qrConfirmedRef.current = false;
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify payment right now. Please try again.',
      );
    } finally {
      qrInFlightRef.current = false;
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
      finalizeConfirmedReceipt({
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
      <div
        className={`relative w-full ${
          mode === 'qr' && currency !== 'RESPITE' && !confirmedReceipt
            ? 'max-w-[496px]'
            : 'max-w-[396px]'
        } max-h-[92vh] flex flex-col rounded-2xl bg-[#13191f] border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-[#dfe5ec] overflow-hidden`}
      >
        {/* 2.5px Solana × CoinGecko top hairline */}
        <div
          className="h-[2.5px] w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, #4bcc00 0%, #14F195 50%, #9945FF 100%)' }}
        />

        {/* Header */}
        <div className="shrink-0 px-4 py-2.5 border-b border-white/[0.09] bg-[#0a0e12]/70 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#5cce14]">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{confirmedReceipt ? 'Status: Paid' : 'Payment Confirmation · Cerria'}</span>
            </div>
            <h2 className="mt-0.5 text-sm font-bold tracking-tight text-[#dfe5ec] leading-snug truncate">
              {confirmedReceipt ? 'Payment Confirmed' : isExpired ? 'Quote Expired' : title}
            </h2>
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
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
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
                <span>Direct Balance</span>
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
                <span>Scan QR Code</span>
              </button>
            </div>
          )}

          {/* Calm Verifying Indicator */}
          {!confirmedReceipt && (busy || checkingQr) && (
            <div className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0a0e12] border border-[#5cce14]/35 text-xs font-medium text-[#a9e87e]">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>Verifying payment...</span>
            </div>
          )}

          {/* Main Content: Confirmed Receipt / QR View / Direct Summary */}
          {confirmedReceipt ? (
            <div className="rounded-xl bg-[#0a0e12] border border-[#5cce14]/40 p-4 space-y-3">
              <div className="text-center space-y-1.5">
                <div className="w-11 h-11 mx-auto rounded-full bg-[#4bcc00]/20 text-[#5cce14] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="text-sm font-bold text-[#5cce14]">Payment Confirmed</div>
                <div className="text-xs text-[#dfe5ec] font-semibold">
                  {actionLabel}
                  {itemCategory ? ` · ${itemCategory}` : ''}
                </div>
              </div>

              <div className="rounded-lg bg-[#13191f] border border-white/[0.08] divide-y divide-white/[0.06] text-[11.5px]">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#8796a6]">Order Number</span>
                  <span className="font-mono font-bold text-[#dfe5ec]">
                    {confirmedReceipt.orderReceipt.orderNumber}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#8796a6]">Total Paid</span>
                  <span className="font-bold text-[#5cce14] tabular-nums">
                    {confirmedReceipt.orderReceipt.totalAmount.toLocaleString()}{' '}
                    {confirmedReceipt.orderReceipt.currency}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#8796a6]">Payment Method</span>
                  <span className="font-medium text-[#dfe5ec] text-right">
                    {confirmedReceipt.orderReceipt.paymentMethodLabel}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#8796a6]">Status</span>
                  <span className="font-semibold text-[#5cce14]">Paid</span>
                </div>
              </div>

              {confirmedReceipt.orderReceipt.conversionNote && (
                <p className="text-[11px] text-[#8796a6] text-center leading-snug">
                  {confirmedReceipt.orderReceipt.conversionNote}
                </p>
              )}
              <p className="text-[10.5px] text-[#8796a6] text-center">
                Receipt saved to your account Order History &amp; Inbox.
              </p>
            </div>
          ) : mode === 'qr' && currency !== 'RESPITE' ? (
            <div className="rounded-xl bg-[#0a0e12] border border-white/[0.09] p-3">
              <div className="flex flex-col sm:flex-row items-center gap-3.5">
                {/* Left: Crisp QR Card */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  {qrDataUri ? (
                    <div className="relative rounded-xl bg-white p-1.5 shadow-md">
                      <img
                        src={qrDataUri}
                        alt="Solana Pay QR Code"
                        className="w-32 h-32 block"
                      />
                    </div>
                  ) : (
                    <div className="w-32 h-32 rounded-xl bg-[#13191f] border border-white/[0.09] flex items-center justify-center text-[11px] text-[#8796a6] p-2 text-center">
                      {!isValidSolanaAddress(resolvedRecipient)
                        ? 'Treasury address not configured.'
                        : 'Unable to encode QR payload.'}
                    </div>
                  )}
                  <SolanaPayWordmark className="text-[10.5px] text-[#dfe5ec]" />
                </div>

                {/* Right: Amount + Scan Status + Order Info */}
                <div className="flex-1 min-w-0 w-full space-y-2 text-left">
                  <div>
                    <div className="font-mono font-bold text-base text-[#5cce14] leading-tight">
                      {amountLabel}
                    </div>
                    <div className="text-[11px] text-[#becbda] mt-0.5">
                      ≈ ${quote.usd.toFixed(2)} USD · 1 SOL = ${lockedSolUsdPrice.toFixed(2)}
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#4bcc00]/10 border border-[#5cce14]/30 text-[10px] text-[#a9e87e]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5cce14] animate-pulse shrink-0" />
                    <span>Scan with your mobile payment app</span>
                  </div>

                  <div className="pt-2 border-t border-white/[0.07] space-y-1 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#8796a6] shrink-0">Item</span>
                      <span className="text-[#dfe5ec] font-semibold text-right truncate">
                        {actionLabel}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#8796a6] shrink-0">Account</span>
                      <span className="text-[#5cce14] font-medium text-right truncate">
                        {accountDisplayName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#8796a6] shrink-0">Settlement</span>
                      <span className="text-[#becbda] text-right truncate">
                        Auto-converted to RESPITE
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0a0e12] border border-white/[0.09] divide-y divide-white/[0.07] text-xs overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <span className="text-[#8796a6] shrink-0">Item</span>
                <span className="font-semibold text-[#dfe5ec] text-right">
                  {actionLabel}
                  {itemCategory ? ` · ${itemCategory}` : ''}
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-[#4bcc00]/[0.08] space-y-0.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#a9e87e] font-medium">Total</span>
                  <span className="font-mono tabular-nums font-bold text-sm text-[#5cce14]">
                    {amountLabel}
                  </span>
                </div>
                <div className="text-[10.5px] text-[#becbda] text-right">
                  ≈ ${quote.usd.toFixed(2)} USD · Automatically settled in RESPITE
                </div>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                <span className="text-[#8796a6] shrink-0">Delivered to</span>
                <span className="text-[#dfe5ec] font-medium text-right">{deliveryLabel}</span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-3 text-[11px]">
                <span className="text-[#8796a6] shrink-0">Store</span>
                <span className="text-[#becbda] font-medium text-right">
                  {recipientLabel || 'Cerria Boutique'}
                </span>
              </div>
              {badgeNote && (
                <div className="px-3.5 py-2 flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-[#8796a6] shrink-0">Note</span>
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
            <div className="space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setIsReceiptModalOpen(true);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#dfe5ec] border border-white/[0.14] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View Receipt</span>
                </button>
                {onEquipNow ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onEquipNow();
                      onClose();
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{equipLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClose();
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                )}
              </div>
              {onEquipNow && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onClose();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-transparent hover:bg-white/5 text-[#8796a6] hover:text-[#dfe5ec] font-medium text-xs transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              )}
            </div>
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
                <span>{checkingQr ? 'Verifying payment...' : 'Verify Payment'}</span>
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
                Sign In to Pay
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
                  {onOpenWalletTopUp && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenWalletTopUp();
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#19212a] hover:bg-white/10 text-[#becbda] border border-white/[0.12] font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Top Up RESPITE
                    </button>
                  )}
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
                    Pay via QR Code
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
                {busy ? 'Verifying payment...' : `Pay ${amountLabel}`}
              </button>
            </div>
          )}

          <p className="text-[10.5px] text-[#8796a6] text-center leading-relaxed">
            Payments are verified automatically and delivered directly to{' '}
            <span className="text-[#becbda]">{accountDisplayName}</span>&apos;s Cerria account.
          </p>
        </div>
      </div>

      <BoutiqueReceiptModal
        isOpen={isReceiptModalOpen && Boolean(confirmedReceipt?.orderReceipt)}
        receipt={confirmedReceipt?.orderReceipt ?? null}
        onClose={() => setIsReceiptModalOpen(false)}
        onEquipNow={
          onEquipNow
            ? () => {
                setIsReceiptModalOpen(false);
                onEquipNow();
                onClose();
              }
            : undefined
        }
        equipLabel={equipLabel}
      />
    </div>
  );
};
