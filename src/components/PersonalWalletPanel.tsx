import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Clock,
  Copy,
  Check,
  CreditCard,
  Delete,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Lock,
  QrCode,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { HanaSvgPortrait } from './HanaSvgPortrait';
import {
  CurrencyEmbossedEmblem,
  WALLET_CARD_BEVEL_SHADOW,
  WALLET_CARD_THEMES,
  WalletCurrencyCardStack,
} from './WalletCurrencyCardStack';
import { soundEngine } from '../game/audio';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { fetchSolanaSimplePrices } from '../lib/coingecko';
import { useSafePrivy } from '../lib/privyAuthBridge';
import { buildSolanaPayQrDataUri, buildSolanaPayTransferUrl } from '../lib/solanaPay';
import {
  DEFAULT_FALLBACK_SOL_USD,
  DEFAULT_RESPITE_USD_ANCHOR,
  SOLANA_CONFIG,
  computeRespitePerSol,
  formatShortSolanaAddress,
  getSolscanTxUrl,
  isValidSolanaAddress,
  respiteToUsd,
} from '../lib/solanaConfig';
import {
  BALANCE_PEEK_DURATION_MS,
  buildOrderedWalletBalances,
  type WalletCurrencyId,
} from '../lib/phoneHomeCityNews';
import {
  canConfirmPendingTx,
  formatPendingTxCountdown,
  formatPendingTxSummary,
  getPendingTxRemainingSeconds,
  type PendingWalletTxItem,
} from '../lib/pendingWalletTxQueue';
import {
  clearWalletPasskey,
  clearWalletPinUnlockSession,
  DEFAULT_WALLET_PIN_SESSION_DURATION,
  hasWalletPasskey,
  hasWalletPinConfigured,
  isValidWalletPinFormat,
  isWebAuthnPasskeySupported,
  registerWalletPasskey,
  saveWalletPin,
  saveWalletPinUnlockSession,
  verifyWalletPasskey,
  verifyWalletPin,
  WALLET_PIN_MAX_LENGTH,
  WALLET_PIN_MIN_LENGTH,
  WALLET_PIN_SESSION_DURATION_OPTIONS,
  type WalletPinSessionDurationId,
} from '../lib/walletPinLock';
import { InGameWalletConfirmModal } from './InGameWalletConfirmModal';

export interface WalletHistoryTxItem {
  id: string;
  action_type: string;
  item_id?: string | null;
  reasoning_summary?: string | null;
  created_at: string;
  tx_signature?: string | null;
  near_tx_hash?: string | null;
  amountText: string;
  badgeCurrency: 'RESPITE' | 'SOL' | 'CERBUCK' | 'CERCOIN';
  actionLabel: string;
}

export interface PersonalWalletPanelProps {
  embeddedInPhone: boolean;
  onClose?: () => void;
  isUnlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  activeTab: 'wallet' | 'exchange' | 'history';
  onSelectTab: (tab: 'wallet' | 'exchange' | 'history') => void;
  connectedGoogleEmail: string;
  walletId: string;
  playerUid: string;
  walletConnected: boolean;
  isReadOnlyWallet: boolean;
  hideBalancesDefault?: boolean;
  respiteBalance: number;
  solBalance: number;
  usdcBalance?: number;
  solUsdPrice?: number;
  cerbuckBalance: number;
  cercoinBalance: number;
  onLogOut: () => void;
  onOpenWalletSelector: () => void;
  respiteTransferRecipient: string;
  onChangeRespiteTransferRecipient: (value: string) => void;
  respiteTransferAmount: string;
  onChangeRespiteTransferAmount: (value: string) => void;
  respiteTransferNote?: string;
  onChangeRespiteTransferNote?: (value: string) => void;
  respiteTransferStatus: {
    type: 'success' | 'error';
    text: string;
    txHash?: string;
  } | null;
  onSendRespite: () => Promise<void>;
  historyFilter: 'ALL' | 'RESPITE' | 'SOL' | 'CERBUCK' | 'CERCOIN';
  onChangeHistoryFilter: (filter: 'ALL' | 'RESPITE' | 'SOL' | 'CERBUCK' | 'CERCOIN') => void;
  historyItems: readonly WalletHistoryTxItem[];
  isLoadingHistory: boolean;
  onRefreshHistory: () => void;
  pendingTxs: readonly PendingWalletTxItem[];
  nowMs: number;
  onConfirmPendingTx: (txId: string) => void;
  onRejectPendingTx: (txId: string) => void;
  /** Exchange & Swap integration inside Smartphone Wallet */
  cerbuckCostFor10Cercoin?: number;
  onExchangeCerbuckToCercoin?: (customCerbuckSpent?: number, customCercoinGranted?: number) => void;
  onSwapSolAndRespite?: (
    direction: 'sol_to_respite' | 'respite_to_sol' | 'usdc_to_respite',
    amountIn: number,
  ) => Promise<{
    ok: boolean;
    txHash?: string;
    error?: string;
    amountOut: number;
  }>;
  starterPassClaimed?: boolean;
  onClaimStarterPass?: () => Promise<{
    ok: boolean;
    txHash?: string;
    error?: string;
  }>;
  showSwapGuide?: boolean;
  onDismissSwapGuide?: () => void;
}

const CURRENCY_ROLE_SUBTITLE: Record<WalletCurrencyId, string> = {
  RESPITE: 'Scooters & Villas',
  SOL: 'Solana · Swap & Pay',
  CERBUCK: 'Exchange → Coins',
  CERCOIN: 'Apt & Outfits',
};

export const PersonalWalletPanel: React.FC<PersonalWalletPanelProps> = ({
  embeddedInPhone,
  onClose,
  isUnlocked,
  onUnlock,
  onLock: _onLock,
  activeTab,
  onSelectTab,
  connectedGoogleEmail,
  walletId,
  playerUid,
  walletConnected,
  isReadOnlyWallet,
  hideBalancesDefault = true,
  respiteBalance,
  solBalance,
  usdcBalance = 0,
  solUsdPrice: solUsdPriceProp,
  cerbuckBalance,
  cercoinBalance,
  onLogOut: _onLogOut,
  onOpenWalletSelector,
  respiteTransferRecipient,
  onChangeRespiteTransferRecipient,
  respiteTransferAmount,
  onChangeRespiteTransferAmount,
  respiteTransferNote = '',
  onChangeRespiteTransferNote,
  respiteTransferStatus,
  onSendRespite,
  historyFilter,
  onChangeHistoryFilter,
  historyItems,
  isLoadingHistory,
  onRefreshHistory,
  pendingTxs,
  nowMs,
  onConfirmPendingTx,
  onRejectPendingTx,
  cerbuckCostFor10Cercoin = 100,
  onExchangeCerbuckToCercoin,
  onSwapSolAndRespite,
  starterPassClaimed: _starterPassClaimed = false,
  onClaimStarterPass: _onClaimStarterPass,
  showSwapGuide = false,
  onDismissSwapGuide,
}) => {
  const [hasPin, setHasPin] = useState<boolean>(() => hasWalletPinConfigured(walletId));
  const [pinStep, setPinStep] = useState<'enter' | 'create' | 'confirm'>(() =>
    hasWalletPinConfigured(walletId) ? 'enter' : 'create',
  );
  const [pinDraft, setPinDraft] = useState<string>('');
  const [firstPinDraft, setFirstPinDraft] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);
  const [passkeyConfigured, setPasskeyConfigured] = useState<boolean>(() =>
    hasWalletPasskey(walletId),
  );
  const [passkeyBusy, setPasskeyBusy] = useState<boolean>(false);
  const [keepSessionUnlocked, setKeepSessionUnlocked] = useState<boolean>(true);
  const [sessionDurationId, setSessionDurationId] = useState<WalletPinSessionDurationId>(
    DEFAULT_WALLET_PIN_SESSION_DURATION,
  );

  const [isBalanceVisible, setIsBalanceVisible] = useState<boolean>(() => !hideBalancesDefault);
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);
  const [activeReviewTxId, setActiveReviewTxId] = useState<string | null>(null);
  const [isSendDrawerOpen, setIsSendDrawerOpen] = useState<boolean>(false);
  const [isDepositDrawerOpen, setIsDepositDrawerOpen] = useState<boolean>(false);
  const [isSecuritySheetOpen, setIsSecuritySheetOpen] = useState<boolean>(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [fundingBusy, setFundingBusy] = useState<boolean>(false);
  const [fundingNotice, setFundingNotice] = useState<string | null>(null);
  const privyBridge = useSafePrivy();

  const isDevnetCluster = SOLANA_CONFIG.cluster === 'devnet';
  const depositQrDataUri = useMemo(() => {
    if (!walletConnected || !walletId || !isValidSolanaAddress(walletId)) return '';
    try {
      const uri = buildSolanaPayTransferUrl({
        recipient: walletId,
        label: 'Cerria Solana Wallet',
      });
      return buildSolanaPayQrDataUri(uri, { sizePx: 148, quietZone: 2 });
    } catch {
      return '';
    }
  }, [walletConnected, walletId]);

  // Live CoinGecko SOL/USD spot rate for transparent USD conversions & SOL <-> RESPITE quoting
  const [liveSolUsdPrice, setLiveSolUsdPrice] = useState<number>(
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : DEFAULT_FALLBACK_SOL_USD,
  );

  useEffect(() => {
    if (solUsdPriceProp && solUsdPriceProp > 0) {
      setLiveSolUsdPrice(solUsdPriceProp);
      return;
    }
    let cancelled = false;
    void fetchSolanaSimplePrices(['solana'])
      .then((map) => {
        const usd = map.solana?.usd;
        if (!cancelled && typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
          setLiveSolUsdPrice(usd);
        }
      })
      .catch(() => {
        // Keep fallback spot price cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [solUsdPriceProp]);

  const effectiveSolUsdPrice =
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : liveSolUsdPrice;
  const solToRespiteRate = computeRespitePerSol(effectiveSolUsdPrice);
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

  // Smartphone Wallet Exchange & Swap state (default 0.01 SOL ≈ 150 RESPITE / $1.50)
  const [exchangeMode, setExchangeMode] = useState<'sol_respite' | 'cerbuck_cercoin'>(
    'sol_respite',
  );
  const [swapDirection, setSwapDirection] = useState<
    'sol_to_respite' | 'respite_to_sol' | 'usdc_to_respite'
  >('sol_to_respite');
  const [swapAmountStr, setSwapAmountStr] = useState<string>('0.01');
  const [isSwappingSol, setIsSwappingSol] = useState<boolean>(false);
  const [cerbuckExchangePct, setCerbuckExchangePct] = useState<25 | 50 | 75 | 100>(50);
  const [swapGuideDismissed, setSwapGuideDismissed] = useState<boolean>(false);
  const [exchangeFeedback, setExchangeFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    txHash?: string;
  } | null>(null);

  useEffect(() => {
    if (showSwapGuide) {
      setExchangeMode('sol_respite');
      setSwapDirection('sol_to_respite');
      setSwapGuideDismissed(false);
    }
  }, [showSwapGuide]);

  const shouldShowHanaSwapGuide =
    !swapGuideDismissed &&
    (showSwapGuide || (activeTab === 'exchange' && solBalance >= 0.03 && respiteBalance === 0));

  const peekTimerRef = useRef<number | null>(null);
  const prevPendingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setIsBalanceVisible(!hideBalancesDefault);
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  }, [hideBalancesDefault]);

  // Wallet opens directly without a mandatory Create PIN screen; transaction security is
  // handled by Privy Passkey MFA (and external wallet confirmation), while balance privacy
  // is controlled by the Eye toggle.
  useEffect(() => {
    setHasPin(hasWalletPinConfigured(walletId));
    setPasskeyConfigured(hasWalletPasskey(walletId));
    if (!isUnlocked) {
      onUnlock();
    }
  }, [walletId, isUnlocked, onUnlock]);

  // Re-sync PIN status whenever Wallet locks
  useEffect(() => {
    if (!isUnlocked) {
      const configured = hasWalletPinConfigured(walletId);
      setHasPin(configured);
    setPasskeyConfigured(hasWalletPasskey(walletId));
      setPinStep(configured ? 'enter' : 'create');
      setPinDraft('');
      setFirstPinDraft('');
      setPinError(null);
      setIsBalanceVisible(!hideBalancesDefault);
      setActiveReviewTxId(null);
      if (peekTimerRef.current !== null) {
        window.clearTimeout(peekTimerRef.current);
        peekTimerRef.current = null;
      }
    }
  }, [isUnlocked, hideBalancesDefault, walletId]);

  // Cleanup peek timer on unmount
  useEffect(() => {
    return () => {
      if (peekTimerRef.current !== null) {
        window.clearTimeout(peekTimerRef.current);
      }
    };
  }, []);

  // Auto-open in-phone confirmation modal if a new pending tx arrives while Wallet is unlocked
  useEffect(() => {
    const currentIds = new Set(pendingTxs.map((tx) => tx.id));
    if (isUnlocked && pendingTxs.length > 0) {
      const newlyArrived = pendingTxs.find((tx) => !prevPendingIdsRef.current.has(tx.id));
      if (newlyArrived && !activeReviewTxId) {
        setActiveReviewTxId(newlyArrived.id);
      }
    }
    if (activeReviewTxId && !currentIds.has(activeReviewTxId)) {
      setActiveReviewTxId(null);
    }
    prevPendingIdsRef.current = currentIds;
  }, [isUnlocked, pendingTxs, activeReviewTxId]);

  const activePendingCount = useMemo(
    () => pendingTxs.filter((tx) => canConfirmPendingTx(tx, nowMs)).length,
    [pendingTxs, nowMs],
  );

  const reviewedTx = useMemo(
    () => pendingTxs.find((tx) => tx.id === activeReviewTxId) ?? null,
    [pendingTxs, activeReviewTxId],
  );

  const orderedBalances = useMemo(
    () =>
      buildOrderedWalletBalances({
        respiteBalance,
        solBalance,
        usdcBalance,
        solUsdPrice: effectiveSolUsdPrice,
        cerbuckBalance,
        cercoinBalance,
        includeCercoin: true,
      }),
    [respiteBalance, solBalance, usdcBalance, effectiveSolUsdPrice, cerbuckBalance, cercoinBalance],
  );

  const toggleBalancePeek = () => {
    soundEngine.playUiClick();
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    if (isBalanceVisible) {
      setIsBalanceVisible(false);
      return;
    }
    setIsBalanceVisible(true);
    if (hideBalancesDefault) {
      peekTimerRef.current = window.setTimeout(() => {
        setIsBalanceVisible(false);
        peekTimerRef.current = null;
      }, BALANCE_PEEK_DURATION_MS);
    }
  };

  const appendPinDigit = (digit: string) => {
    if (isVerifyingPin) return;
    setPinError(null);
    setPinDraft((prev) => (prev.length < WALLET_PIN_MAX_LENGTH ? `${prev}${digit}` : prev));
  };

  const backspacePin = () => {
    if (isVerifyingPin) return;
    setPinError(null);
    setPinDraft((prev) => prev.slice(0, -1));
  };

  const submitPinStep = async () => {
    if (isVerifyingPin) return;
    if (!isValidWalletPinFormat(pinDraft)) {
      setPinError(`Enter ${WALLET_PIN_MIN_LENGTH} to ${WALLET_PIN_MAX_LENGTH} digits.`);
      return;
    }

    if (pinStep === 'create') {
      setFirstPinDraft(pinDraft);
      setPinDraft('');
      setPinError(null);
      setPinStep('confirm');
      return;
    }

    if (pinStep === 'confirm') {
      if (pinDraft !== firstPinDraft) {
        setPinError("PINs didn't match. Try again.");
        setPinDraft('');
        setFirstPinDraft('');
        setPinStep('create');
        return;
      }
      setIsVerifyingPin(true);
      try {
        await saveWalletPin(pinDraft, walletId);
        if (keepSessionUnlocked) {
          saveWalletPinUnlockSession(walletId, sessionDurationId);
        } else {
          clearWalletPinUnlockSession(walletId);
        }
        setHasPin(true);
        setPinDraft('');
        setFirstPinDraft('');
        setPinError(null);
        soundEngine.playUiConfirm();
        onUnlock();
      } catch {
        setPinError('Could not save PIN on this device.');
      } finally {
        setIsVerifyingPin(false);
      }
      return;
    }

    setIsVerifyingPin(true);
    try {
      const ok = await verifyWalletPin(pinDraft, walletId);
      if (ok) {
        if (keepSessionUnlocked) {
          saveWalletPinUnlockSession(walletId, sessionDurationId);
        } else {
          clearWalletPinUnlockSession(walletId);
        }
        setPinDraft('');
        setPinError(null);
        soundEngine.playUiConfirm();
        onUnlock();
      } else {
        setPinError('Wrong PIN. Try again.');
        setPinDraft('');
      }
    } finally {
      setIsVerifyingPin(false);
    }
  };

  // Support physical keyboard entry on the PIN screen
  useEffect(() => {
    if (isUnlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        appendPinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        backspacePin();
      } else if (e.key === 'Enter' && pinDraft.length >= WALLET_PIN_MIN_LENGTH) {
        e.preventDefault();
        e.stopPropagation();
        void submitPinStep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const filteredHistory = useMemo(
    () =>
      historyItems.filter((tx) =>
        historyFilter === 'ALL' ? true : tx.badgeCurrency === historyFilter,
      ),
    [historyItems, historyFilter],
  );

  const shellClass = embeddedInPhone
    ? 'relative w-full h-full flex-1 flex flex-col bg-transparent text-white overflow-hidden min-h-0'
    : 'relative flex-1 flex flex-col rounded-[28px] bg-gradient-to-b from-[#171d2c]/88 via-[#111622]/86 to-[#0c101a]/90 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_64px_rgba(0,0,0,0.58)] text-white overflow-hidden min-h-0';

  if (!isUnlocked) {
    const title =
      pinStep === 'create'
        ? 'Create Wallet PIN'
        : pinStep === 'confirm'
          ? 'Confirm Your PIN'
          : 'Enter Wallet PIN';
    const subtitle =
      pinStep === 'create'
        ? 'Choose 4 to 6 digits to keep your balances private on this device.'
        : pinStep === 'confirm'
          ? 'Enter the same PIN one more time.'
          : 'Unlock to view balances and review requests.';

    return (
      <div data-personal-wallet-modal={embeddedInPhone ? 'true' : undefined} className={shellClass}>
        {!embeddedInPhone && onClose && (
          <div className="flex items-center justify-between gap-2 border-b border-white/12 shrink-0 px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/90">
              <Lock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              <span>Wallet</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiCancel();
                onClose();
              }}
              aria-label="Close Wallet"
              className="w-7 h-7 rounded-full bg-[#22293b] hover:bg-[#2c354c] border border-white/15 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div
          data-wallet-pin-screen="true"
          data-wallet-pin-mode={pinStep}
          className="flex-1 min-h-0 overflow-hidden px-4 py-3.5 flex flex-col items-center justify-between select-none"
        >
          {/* Top Identity + Lock Header */}
          <div className="text-center space-y-1.5 pt-0.5 max-w-[260px]">
            <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
              <CurrencyEmbossedEmblem currency="RESPITE" className="w-11 h-11" />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#1a2234] border border-white/25 flex items-center justify-center shadow">
                <Lock className="w-2.5 h-2.5 text-amber-300" aria-hidden="true" />
              </span>
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-white">{title}</h2>
              <p className="text-[10.5px] text-white/60 leading-snug mt-0.5">{subtitle}</p>
            </div>
            {activePendingCount > 0 && hasPin && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2b2418] border border-amber-300/45 text-[10px] font-semibold text-amber-200">
                <span>
                  {activePendingCount}{' '}
                  {activePendingCount === 1 ? 'request waiting' : 'requests waiting'}
                </span>
              </div>
            )}
          </div>

          {/* Glowing PIN dot indicators (4-6 digits) */}
          <div className="space-y-1.5 flex flex-col items-center">
            <div
              aria-label={`${pinDraft.length} digits entered`}
              className="flex items-center justify-center gap-3 h-6"
            >
              {Array.from({ length: WALLET_PIN_MAX_LENGTH }).map((_, idx) => {
                const filled = idx < pinDraft.length;
                const isOptionalSlot = idx >= WALLET_PIN_MIN_LENGTH;
                return (
                  <span
                    key={idx}
                    className={`w-3 h-3 rounded-full transition-all duration-150 border ${
                      filled
                        ? 'bg-violet-400 border-purple-200 scale-115 shadow-[0_0_12px_rgba(167,139,250,0.75)]'
                        : isOptionalSlot
                          ? 'bg-[#1a2030] border-white/18'
                          : 'bg-[#232b3e] border-white/32'
                    }`}
                  />
                );
              })}
            </div>

            {pinError && (
              <div
                role="alert"
                className="px-3 py-1 rounded-full bg-[#361c24] border border-rose-400/45 text-[10.5px] font-medium text-rose-200 text-center"
              >
                {pinError}
              </div>
            )}
          </div>

          {/* Solid Matte Circular Keypad (100% opaque — high contrast over translucent phone) */}
          <div className="grid grid-cols-3 gap-x-5 gap-y-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                data-wallet-pin-digit={digit}
                disabled={isVerifyingPin}
                onClick={() => {
                  soundEngine.playSoftTap();
                  appendPinDigit(digit);
                }}
                style={{
                  background: 'linear-gradient(180deg, #2b344a 0%, #1f2638 100%)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -2px 0 rgba(0,0,0,0.45), 0 4px 10px rgba(0,0,0,0.38)',
                }}
                className="w-[50px] h-[50px] rounded-full hover:brightness-115 active:scale-92 border border-white/18 text-lg font-bold font-mono text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              disabled={isVerifyingPin || pinDraft.length === 0}
              onClick={() => {
                soundEngine.playSoftTap();
                setPinDraft('');
                setPinError(null);
              }}
              style={{
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 8px rgba(0,0,0,0.32)',
              }}
              className="w-[50px] h-[50px] rounded-full bg-[#1a2030] hover:bg-[#252d42] active:scale-92 border border-white/15 text-[11px] font-semibold text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              data-wallet-pin-digit="0"
              disabled={isVerifyingPin}
              onClick={() => {
                soundEngine.playSoftTap();
                appendPinDigit('0');
              }}
              style={{
                background: 'linear-gradient(180deg, #2b344a 0%, #1f2638 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -2px 0 rgba(0,0,0,0.45), 0 4px 10px rgba(0,0,0,0.38)',
              }}
              className="w-[50px] h-[50px] rounded-full hover:brightness-115 active:scale-92 border border-white/18 text-lg font-bold font-mono text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              disabled={isVerifyingPin || pinDraft.length === 0}
              onClick={() => {
                soundEngine.playSoftTap();
                backspacePin();
              }}
              aria-label="Delete digit"
              style={{
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 8px rgba(0,0,0,0.32)',
              }}
              className="w-[50px] h-[50px] rounded-full bg-[#1a2030] hover:bg-[#252d42] active:scale-92 border border-white/15 text-white/85 hover:text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-40"
            >
              <Delete className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Compact Solid Matte Session Pill + Unlock CTA */}
          <div className="w-full max-w-[244px] space-y-2">
            {pinStep !== 'create' && (
              <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-white/80 select-none">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSessionUnlocked}
                    onChange={(e) => {
                      soundEngine.playSoftTap();
                      setKeepSessionUnlocked(e.target.checked);
                    }}
                    className="w-3.5 h-3.5 rounded accent-violet-400 cursor-pointer"
                  />
                  <span>Stay unlocked</span>
                </label>
                <select
                  value={sessionDurationId}
                  disabled={!keepSessionUnlocked}
                  onChange={(e) => {
                    soundEngine.playSoftTap();
                    setSessionDurationId(e.target.value as WalletPinSessionDurationId);
                  }}
                  aria-label="PIN unlock session duration"
                  className="px-2.5 py-0.5 rounded-full bg-[#22293b] border border-white/15 text-[10.5px] font-semibold text-white outline-none cursor-pointer disabled:opacity-45"
                >
                  {WALLET_PIN_SESSION_DURATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#141925] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              data-wallet-pin-submit="true"
              disabled={isVerifyingPin || pinDraft.length < WALLET_PIN_MIN_LENGTH}
              onClick={() => {
                soundEngine.playUiClick();
                void submitPinStep();
              }}
              className={`w-full py-2.5 px-4 rounded-full text-xs transition-all ${
                !isVerifyingPin && pinDraft.length >= WALLET_PIN_MIN_LENGTH
                  ? 'bg-white hover:bg-purple-50 text-slate-950 font-extrabold shadow-md cursor-pointer'
                  : 'bg-[#1f2638] text-white/40 border border-white/12 font-semibold cursor-not-allowed'
              }`}
            >
              {isVerifyingPin
                ? 'Checking...'
                : pinStep === 'create'
                  ? 'Continue'
                  : pinStep === 'confirm'
                    ? 'Save PIN'
                    : 'Unlock Wallet'}
            </button>

            {isWebAuthnPasskeySupported() && (
              <div className="pt-1 flex flex-col gap-1.5">
                {pinStep === 'enter' && passkeyConfigured && (
                  <button
                    type="button"
                    disabled={passkeyBusy}
                    onClick={async () => {
                      soundEngine.playUiClick();
                      setPinError(null);
                      setPasskeyBusy(true);
                      try {
                        const res = await verifyWalletPasskey(walletId);
                        if (!res.ok) {
                          setPinError(res.error || 'Passkey unlock failed.');
                          return;
                        }
                        if (keepSessionUnlocked) {
                          saveWalletPinUnlockSession(walletId, sessionDurationId);
                        }
                        onUnlock();
                      } finally {
                        setPasskeyBusy(false);
                      }
                    }}
                    className="w-full py-2 px-4 rounded-full bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    {passkeyBusy ? 'Verifying Passkey...' : 'Unlock with Passkey (Face ID / Touch ID)'}
                  </button>
                )}

                {!passkeyConfigured ? (
                  <button
                    type="button"
                    disabled={passkeyBusy}
                    onClick={async () => {
                      soundEngine.playUiClick();
                      setPinError(null);
                      setPasskeyBusy(true);
                      try {
                        // 1. If signed in via Privy, enroll server-side Passkey Transaction MFA on Privy profile (cross-device!).
                        if (privyBridge.authenticated && privyBridge.ready) {
                          try {
                            privyBridge.openPrivyMfaEnrollment();
                          } catch {
                            await privyBridge.linkPrivyPasskey().catch(() => {});
                          }
                        }
                        // 2. Also register local WebAuthn Passkey for instant Cerria OS unlock.
                        const res = await registerWalletPasskey(walletId);
                        if (!res.ok) {
                          setPinError(res.error || 'Could not enable Passkey.');
                          return;
                        }
                        setPasskeyConfigured(true);
                      } finally {
                        setPasskeyBusy(false);
                      }
                    }}
                    className="w-full py-1.5 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-white/80 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {passkeyBusy ? 'Setting up Passkey...' : '+ Enable Passkey (Face ID / Touch ID)'}
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-2 text-[10.5px] text-emerald-300/85">
                    <span>✓ Passkey active for Unlock &amp; Confirm</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearWalletPasskey(walletId);
                        setPasskeyConfigured(false);
                      }}
                      className="text-white/45 hover:text-rose-300 underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const activeBottomTab: 'wallet' | 'deposit' | 'exchange' | 'send' | 'history' =
    activeTab === 'wallet' && isDepositDrawerOpen
      ? 'deposit'
      : activeTab === 'wallet' && isSendDrawerOpen
        ? 'send'
        : activeTab;

  const handleRequestDevnetAirdrop = async () => {
    soundEngine.playUiClick();
    setFundingNotice(null);
    if (!walletId || !isValidSolanaAddress(walletId)) {
      onOpenWalletSelector();
      return;
    }
    setFundingBusy(true);
    try {
      const apiResp = await fetch('/api/solana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'devnet_airdrop',
          walletAddress: walletId,
        }),
      });
      const apiJson = (await apiResp.json().catch(() => null)) as {
        ok?: boolean;
        amountSol?: number;
        txSignature?: string;
        error?: string;
      } | null;
      if (apiResp.ok && apiJson?.ok) {
        const amt = apiJson.amountSol ?? 0.25;
        const sigShort = apiJson.txSignature ? ` (tx: ${apiJson.txSignature.slice(0, 8)}…)` : '';
        setFundingNotice(`✓ ${amt} Devnet SOL sent! Balance updates in ~5s${sigShort}.`);
        return;
      }
      if (apiJson?.error && apiResp.status === 429) {
        setFundingNotice(apiJson.error);
        return;
      }
      setFundingNotice(
        apiJson?.error ||
          'Devnet RPC faucet is busy right now — tap Solana Official Devnet Faucet below to claim free test SOL.',
      );
    } catch {
      setFundingNotice(
        'Devnet RPC faucet is busy right now — tap Solana Official Devnet Faucet below to claim free test SOL.',
      );
    } finally {
      setFundingBusy(false);
    }
  };

  const handleOpenPrivyFunding = async () => {
    soundEngine.playUiClick();
    setFundingNotice(null);
    if (!walletId || !isValidSolanaAddress(walletId)) {
      onOpenWalletSelector();
      return;
    }
    if (privyBridge.authenticated && privyBridge.ready) {
      setFundingBusy(true);
      try {
        await privyBridge.fundSolanaWallet(walletId);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setFundingNotice(
          msg && !msg.toLowerCase().includes('closed')
            ? 'Privy Funding is not enabled yet — use Jupiter On-Ramp or MoonPay below.'
            : null,
        );
      } finally {
        setFundingBusy(false);
      }
      return;
    }
    window.open('https://jup.ag/onboard/onramp', '_blank', 'noopener,noreferrer');
  };

  const isSolToRespite = swapDirection === 'sol_to_respite';
  const isUsdcToRespite = swapDirection === 'usdc_to_respite';
  const swapFromCurrency: WalletCurrencyId = isSolToRespite || isUsdcToRespite ? 'SOL' : 'RESPITE';
  const swapToCurrency: WalletCurrencyId = isSolToRespite || isUsdcToRespite ? 'RESPITE' : 'SOL';
  const swapFromLabel = isUsdcToRespite ? 'USDC' : swapFromCurrency;
  const swapToLabel = swapToCurrency;
  const swapNumericIn = Math.max(0, Number(swapAmountStr) || 0);
  const swapOutText = isUsdcToRespite
    ? `+${Math.round(swapNumericIn / DEFAULT_RESPITE_USD_ANCHOR).toLocaleString()}`
    : isSolToRespite
      ? `+${Math.round(swapNumericIn * solToRespiteRate).toLocaleString()}`
      : `+${(swapNumericIn / solToRespiteRate).toFixed(4)}`;
  const swapUsdEstimate = isUsdcToRespite
    ? swapNumericIn
    : isSolToRespite
      ? swapNumericIn * effectiveSolUsdPrice
      : respiteToUsd(swapNumericIn);
  const displayWalletLabel =
    walletConnected && walletId
      ? isValidSolanaAddress(walletId)
        ? formatShortSolanaAddress(walletId, 5, 5)
        : walletId
      : 'Not connected';
  const cerbuckUnitCost = Math.max(1, cerbuckCostFor10Cercoin);
  const maxAffordableCercoinPackets = Math.floor(Math.max(0, cerbuckBalance) / cerbuckUnitCost);
  const cercoinPackets =
    maxAffordableCercoinPackets <= 0
      ? 1
      : cerbuckExchangePct === 100
        ? maxAffordableCercoinPackets
        : Math.max(
            1,
            Math.min(
              maxAffordableCercoinPackets,
              Math.floor((Math.max(0, cerbuckBalance) * (cerbuckExchangePct / 100)) / cerbuckUnitCost),
            ),
          );
  const cerbuckTotalCost = cercoinPackets * cerbuckUnitCost;
  const cercoinTotalOut = cercoinPackets * 10;

  return (
    <div data-personal-wallet-modal={embeddedInPhone ? 'true' : undefined} className={shellClass}>
      {/* PINNED TOP HEADER: Solid Matte Address Pill + Show/Hide + Lock (NO Duplicate Tabs!) */}
      <div
        className={`flex items-center gap-1.5 shrink-0 ${
          embeddedInPhone ? 'px-3 pt-2.5 pb-2' : 'px-4 pt-3.5 pb-2.5'
        }`}
      >
        <div
          data-wallet-uid-and-username-card="true"
          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-full bg-[#1c2231] border border-white/14"
        >
          <div className="min-w-0 flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                walletConnected && walletId
                  ? isReadOnlyWallet
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                  : 'bg-slate-400'
              }`}
            />
            <span
              data-wallet-active-uid="true"
              className="text-[11px] font-mono font-semibold text-white/95 truncate"
              title={walletConnected && walletId ? walletId : connectedGoogleEmail || 'Not connected'}
            >
              {displayWalletLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {walletConnected && walletId ? (
              <>
                <button
                  type="button"
                  data-copy-wallet-address-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    const addr = walletId || playerUid;
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(addr);
                    }
                    setCopiedAddress(true);
                    window.setTimeout(() => setCopiedAddress(false), 1800);
                  }}
                  title="Copy wallet address"
                  aria-label="Copy wallet address"
                  className="w-6 h-6 rounded-full bg-[#273046] hover:bg-[#323d59] text-white/90 border border-white/12 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {copiedAddress ? (
                    <Check className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  data-personal-wallet-switch-signer-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenWalletSelector();
                  }}
                  className="px-2 py-0.5 rounded-full bg-[#273046] hover:bg-[#323d59] text-white/90 border border-white/12 font-semibold text-[9.5px] transition-colors cursor-pointer"
                >
                  {isReadOnlyWallet ? 'Connect' : 'Manage'}
                </button>
              </>
            ) : (
              <button
                type="button"
                data-personal-wallet-open-selector-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenWalletSelector();
                }}
                className="px-2.5 py-0.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] transition-colors cursor-pointer"
              >
                Connect
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          data-wallet-balance-visibility-toggle="true"
          onClick={toggleBalancePeek}
          aria-label={isBalanceVisible ? 'Hide balances' : 'Show balances briefly'}
          title={isBalanceVisible ? 'Hide balances' : 'Show balances'}
          className="w-8 h-8 rounded-full bg-[#1c2231] hover:bg-[#273046] border border-white/14 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {isBalanceVisible ? (
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-wallet-passkey-mfa-btn="true"
          onClick={() => {
            soundEngine.playUiClick();
            setSecurityNotice(null);
            setIsSecuritySheetOpen((prev) => !prev);
          }}
          aria-label="Wallet Security (Passkey & 2FA)"
          title={
            privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
              ? 'Wallet Security Active'
              : 'Wallet Security (Face ID / Touch ID / 2FA)'
          }
          className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            isSecuritySheetOpen
              ? 'bg-white text-slate-950 border-white'
              : privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-[#1c2231] hover:bg-[#273046] border-white/14 text-white/85 hover:text-white'
          }`}
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        </button>

        {!embeddedInPhone && onClose && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiCancel();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[#1c2231] hover:bg-[#273046] border border-white/14 text-white/85 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close Wallet"
          >
            <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* FRIENDLY WALLET SECURITY MINI-CARD (Shield button popover) */}
      {isSecuritySheetOpen && (
        <div
          data-wallet-security-sheet="true"
          className={`${embeddedInPhone ? 'mx-3 mb-1.5' : 'mx-4 mb-2'} rounded-2xl bg-[#161c2c] border border-white/15 p-3 space-y-2 shadow-lg shrink-0`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck
                className={`w-4 h-4 ${
                  privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
                    ? 'text-emerald-300'
                    : 'text-sky-300'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-extrabold text-white">Wallet Security</span>
              <span
                className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                  privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                    : 'bg-white/10 text-white/70 border border-white/15'
                }`}
              >
                {privyBridge.hasPrivyPasskeyLinked || passkeyConfigured ? 'Active ✓' : 'Optional'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsSecuritySheetOpen(false)}
              className="text-white/50 hover:text-white text-xs cursor-pointer"
              aria-label="Close security panel"
            >
              ✕
            </button>
          </div>
          <p className="text-[11px] text-white/70 leading-snug">
            Protect your transactions with Face ID, Touch ID, or an Authenticator App so only you
            can approve transfers.
          </p>
          {securityNotice && (
            <div className="text-[10.5px] text-amber-200 bg-amber-500/12 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
              {securityNotice}
            </div>
          )}
          <div className="flex items-center gap-2">
            {!walletConnected || !walletId ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setIsSecuritySheetOpen(false);
                  onOpenWalletSelector();
                }}
                className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] cursor-pointer transition-colors"
              >
                Connect Wallet First
              </button>
            ) : (
              <button
                type="button"
                disabled={passkeyBusy}
                onClick={async () => {
                  soundEngine.playUiClick();
                  setSecurityNotice(null);
                  setPasskeyBusy(true);
                  try {
                    if (privyBridge.authenticated && privyBridge.ready) {
                      try {
                        privyBridge.openPrivyMfaEnrollment();
                        setIsSecuritySheetOpen(false);
                        return;
                      } catch {
                        await privyBridge.linkPrivyPasskey();
                        setIsSecuritySheetOpen(false);
                        return;
                      }
                    }
                    const res = await registerWalletPasskey(walletId);
                    if (res.ok) {
                      setPasskeyConfigured(true);
                      setSecurityNotice(null);
                      setIsSecuritySheetOpen(false);
                    } else {
                      setSecurityNotice(
                        res.error || 'Cancelled — you can enable Passkey anytime.',
                      );
                    }
                  } catch {
                    setSecurityNotice('Cancelled — you can set up security anytime.');
                  } finally {
                    setPasskeyBusy(false);
                  }
                }}
                className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#3B82F6] to-[#14F195] hover:brightness-110 disabled:opacity-60 text-slate-950 font-extrabold text-[11px] cursor-pointer transition-all"
              >
                {passkeyBusy
                  ? 'Opening...'
                  : privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
                    ? 'Manage Passkey / 2FA'
                    : 'Set Up Passkey / 2FA'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* FIXED-HEIGHT MIDDLE VIEWPORT (never shifts header or bottom dock!) */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          activeBottomTab === 'history' || pendingTxs.length > 0
            ? 'overflow-y-auto no-scrollbar'
            : 'overflow-hidden'
        } ${embeddedInPhone ? 'px-3 py-1' : 'px-4 py-2'}`}
      >
        {activeBottomTab === 'wallet' ? (
          <div className="flex-1 min-h-0 flex flex-col justify-center space-y-2.5">
            {/* PENDING REQUESTS */}
            {pendingTxs.length > 0 && (
              <div data-wallet-pending-section="true" className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-200">
                    Waiting for Confirmation
                  </span>
                  <span className="text-[10px] font-semibold text-white/60">
                    {activePendingCount} active
                  </span>
                </div>

                {pendingTxs.map((tx) => {
                  const summary = formatPendingTxSummary(tx.request);
                  const expired = !canConfirmPendingTx(tx, nowMs);
                  const remainingSec = getPendingTxRemainingSeconds(tx, nowMs);
                  return (
                    <div
                      key={tx.id}
                      data-wallet-pending-tx-card={tx.id}
                      className={`rounded-2xl p-2.5 border space-y-1.5 ${
                        expired
                          ? 'bg-[#2c1922] border-rose-400/35'
                          : 'bg-[#2a2417] border-amber-300/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {summary.actionLabel}
                          </div>
                          <div className="text-[10px] text-white/65 truncate mt-0.5">
                            To: <span className="font-mono">{summary.recipientLabel}</span>
                          </div>
                        </div>
                        {summary.amountLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-[#1a2030] border border-white/15 text-[10px] font-mono font-semibold text-emerald-300 shrink-0">
                            {summary.amountLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                            expired ? 'text-rose-200' : 'text-amber-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {expired
                            ? 'Expired'
                            : `Expires in ${formatPendingTxCountdown(remainingSec)}`}
                        </span>

                        {expired ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onRejectPendingTx(tx.id);
                            }}
                            className="px-3 py-1 rounded-full bg-[#273046] hover:bg-[#323d59] text-white text-[10.5px] font-semibold cursor-pointer transition-colors"
                          >
                            Dismiss
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-wallet-review-tx-btn={tx.id}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setActiveReviewTxId(tx.id);
                            }}
                            className="px-3 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10.5px] font-bold cursor-pointer transition-colors"
                          >
                            Review
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* INTERACTIVE 4-CARD EMBOSSED STACK */}
            <div data-wallet-balances-section="true" className="space-y-1.5">
              <WalletCurrencyCardStack
                balances={orderedBalances}
                isBalanceVisible={isBalanceVisible}
                roleSubtitles={CURRENCY_ROLE_SUBTITLE}
              />
              <div className="grid grid-cols-2 gap-2 px-1 pt-1">
                <button
                  type="button"
                  data-wallet-quick-deposit="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setIsSendDrawerOpen(false);
                    setIsDepositDrawerOpen(true);
                    if (activeTab !== 'wallet') onSelectTab('wallet');
                  }}
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#3B82F6] to-[#14F195] hover:brightness-110 text-slate-950 font-extrabold text-[11px] shadow-sm transition-all cursor-pointer inline-flex items-center justify-center gap-1"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                  <span>Deposit / Buy SOL</span>
                </button>
                <button
                  type="button"
                  data-wallet-quick-topup="true"
                  onClick={() => {
                    soundEngine.playUiTabSwitch(1);
                    setIsSendDrawerOpen(false);
                    setIsDepositDrawerOpen(false);
                    setSwapDirection('sol_to_respite');
                    onSelectTab('exchange');
                  }}
                  className="py-2 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                  <span>Top-Up RESPITE</span>
                </button>
              </div>
              {isBalanceVisible && (
                <div className="flex justify-center">
                  <CoinGeckoAttributionBadge variant="market" compact />
                </div>
              )}
            </div>
          </div>
        ) : activeBottomTab === 'deposit' ? (
          <div
            data-wallet-deposit-panel="true"
            className="flex-1 min-h-0 flex flex-col justify-between gap-2.5 py-0.5 overflow-y-auto"
          >
            <div className="space-y-2.5">
              {/* RECEIVE SOL VIA QR CODE */}
              <div className="rounded-[18px] bg-black/35 border border-white/12 p-3 flex items-center gap-3">
                <div className="w-[88px] h-[88px] rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-md">
                  {depositQrDataUri ? (
                    <img
                      src={depositQrDataUri}
                      alt="Solana wallet receive QR"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-8 h-8 text-slate-400" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold text-white">Receive SOL</span>
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded ${
                        isDevnetCluster
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      }`}
                    >
                      {isDevnetCluster ? 'Devnet' : 'Mainnet'}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-white/65 leading-snug">
                    Scan QR or copy your address to receive SOL from any Solana wallet or exchange.
                  </p>
                  {walletConnected && walletId ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          void navigator.clipboard.writeText(walletId);
                        }
                        setCopiedAddress(true);
                        window.setTimeout(() => setCopiedAddress(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-semibold text-white cursor-pointer transition-colors"
                    >
                      <span>{displayWalletLabel}</span>
                      {copiedAddress ? (
                        <Check className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3 text-white/75" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenWalletSelector();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                    >
                      Connect Wallet
                    </button>
                  )}
                </div>
              </div>

              {/* OFFICIAL BUY SOL / FAUCET PROVIDERS */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[10.5px]">
                  <span className="font-bold text-white/80">
                    {isDevnetCluster ? 'Get Free Test SOL' : 'Buy SOL via Official Providers'}
                  </span>
                  <span className="font-mono text-emerald-300">
                    1 SOL ≈ ${effectiveSolUsdPrice.toFixed(2)}
                  </span>
                </div>

                {isDevnetCluster ? (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={fundingBusy}
                      data-wallet-devnet-airdrop-btn="true"
                      onClick={() => void handleRequestDevnetAirdrop()}
                      className="w-full p-2.5 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#3B82F6] to-[#14F195] hover:brightness-110 disabled:opacity-60 text-slate-950 flex items-center justify-between gap-2 text-left cursor-pointer shadow-md transition-all"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold">
                          {fundingBusy ? 'Sending Devnet SOL...' : 'Get Free Devnet SOL'}
                        </div>
                        <div className="text-[10px] font-semibold opacity-85 truncate">
                          1-click Solana Devnet airdrop directly to your wallet
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold bg-black/15 px-2 py-0.5 rounded-lg shrink-0">
                        Free
                      </span>
                    </button>
                    {fundingNotice && (
                      <div
                        className={`px-2.5 py-1.5 rounded-lg border text-[10px] ${
                          fundingNotice.startsWith('✓')
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                        }`}
                      >
                        {fundingNotice}
                      </div>
                    )}
                    <a
                      href="https://faucet.solana.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full p-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-amber-200">
                          Solana Official Devnet Faucet
                        </div>
                        <div className="text-[9.5px] text-amber-200/70 truncate">
                          Backup faucet if RPC is rate-limited · faucet.solana.com
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={fundingBusy}
                      onClick={() => void handleOpenPrivyFunding()}
                      className="w-full p-2.5 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#3B82F6] to-[#14F195] hover:brightness-110 disabled:opacity-60 text-slate-950 flex items-center justify-between gap-2 text-left cursor-pointer shadow-md transition-all"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold">
                          {fundingBusy ? 'Opening Funding...' : 'Buy SOL with Card / Apple Pay'}
                        </div>
                        <div className="text-[10px] font-semibold opacity-85 truncate">
                          Privy Official Funding · MoonPay &amp; Coinbase Pay
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold bg-black/15 px-2 py-0.5 rounded-lg shrink-0">
                        Instant
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <a
                        href="https://jup.ag/onboard/onramp"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 transition-colors"
                      >
                        <div className="text-[11px] font-bold text-white flex items-center justify-between">
                          <span>Jupiter On-Ramp</span>
                          <ExternalLink className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                        </div>
                        <div className="text-[9.5px] text-white/55 mt-0.5">Official Solana DEX</div>
                      </a>
                      <a
                        href={
                          walletId && isValidSolanaAddress(walletId)
                            ? `https://buy.moonpay.com/?currencyCode=sol&walletAddress=${encodeURIComponent(walletId)}`
                            : 'https://buy.moonpay.com/?currencyCode=sol'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 transition-colors"
                      >
                        <div className="text-[11px] font-bold text-white flex items-center justify-between">
                          <span>MoonPay Direct</span>
                          <ExternalLink className="w-3 h-3 text-purple-300" aria-hidden="true" />
                        </div>
                        <div className="text-[9.5px] text-white/55 mt-0.5">Address pre-filled</div>
                      </a>
                    </div>
                  </>
                )}

                {!isDevnetCluster && fundingNotice && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[10px] text-amber-200">
                    {fundingNotice}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1 px-1 pt-1.5 border-t border-white/10">
              <span className="text-[9.5px] text-white/55 truncate">
                Only send SOL / SPL on Solana
              </span>
              <CoinGeckoAttributionBadge variant="market" compact />
            </div>
          </div>
        ) : activeBottomTab === 'send' ? (
          <div
            data-wallet-send-respite-card="true"
            className="flex-1 min-h-0 flex flex-col justify-between py-0.5"
          >
            <div
              style={{
                background: WALLET_CARD_THEMES.RESPITE.background,
                boxShadow: WALLET_CARD_BEVEL_SHADOW,
              }}
              className="rounded-[20px] p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-extrabold uppercase tracking-[0.12em] text-white/85">
                  Send · RESPITE
                </span>
                <span className="font-mono text-white/85">
                  Bal: {respiteBalance.toLocaleString()} RESPITE
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <input
                  type="number"
                  min={1}
                  value={respiteTransferAmount}
                  onChange={(e) => onChangeRespiteTransferAmount(e.target.value)}
                  placeholder="0"
                  className="w-full bg-transparent text-[30px] font-black font-mono tabular-nums text-white placeholder:text-white/40 leading-none focus:outline-none"
                />
                <CurrencyEmbossedEmblem currency="RESPITE" className="w-12 h-12" />
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/25 border border-white/15">
                <span className="text-[10px] font-bold text-white/65 shrink-0 w-7">To</span>
                <input
                  type="text"
                  value={respiteTransferRecipient}
                  onChange={(e) => onChangeRespiteTransferRecipient(e.target.value)}
                  placeholder="Solana wallet address (e.g. 7xKp...9mQz)"
                  className="w-full bg-transparent text-xs font-mono text-white placeholder:text-white/45 focus:outline-none"
                />
              </div>

              {onChangeRespiteTransferNote && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/25 border border-white/15">
                  <span className="text-[10px] font-bold text-white/65 shrink-0 w-7">Note</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={respiteTransferNote}
                    onChange={(e) => onChangeRespiteTransferNote(e.target.value)}
                    placeholder="Optional note for recipient..."
                    className="w-full bg-transparent text-[11.5px] text-white placeholder:text-white/45 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center gap-1.5">
                {[10, 25, 50].map((preset) => {
                  const presetStr = String(preset);
                  const active = respiteTransferAmount === presetStr;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeRespiteTransferAmount(presetStr);
                      }}
                      className={`flex-1 py-1.5 rounded-full text-[10.5px] font-mono font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-violet-950'
                          : 'bg-black/25 hover:bg-black/35 text-white/90 border border-white/15'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onChangeRespiteTransferAmount(String(Math.max(1, Math.floor(respiteBalance))));
                  }}
                  className={`flex-1 py-1.5 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                    respiteTransferAmount === String(Math.max(1, Math.floor(respiteBalance))) &&
                    respiteBalance > 0
                      ? 'bg-white text-violet-950'
                      : 'bg-black/25 hover:bg-black/35 text-white/90 border border-white/15'
                  }`}
                >
                  Max
                </button>
              </div>
            </div>

            {respiteTransferStatus && (
              <div
                className={`px-3 py-2 rounded-xl border text-[11px] font-medium ${
                  respiteTransferStatus.type === 'success'
                    ? 'bg-[#162d26] border-emerald-400/40 text-emerald-200'
                    : 'bg-[#331a23] border-rose-400/40 text-rose-200'
                }`}
              >
                <div>{respiteTransferStatus.text}</div>
                {respiteTransferStatus.txHash && (
                  <a
                    href={getSolscanTxUrl(respiteTransferStatus.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-sky-300 break-all"
                  >
                    View on Solscan ↗
                  </a>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-[10px] text-white/60">
                <span>Solana transfer</span>
                <span>Network fee: &lt; $0.001</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  void onSendRespite();
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-purple-50 text-violet-950 font-black text-xs shadow-sm transition-colors cursor-pointer"
              >
                Send {Number(respiteTransferAmount) > 0 ? respiteTransferAmount : ''} RESPITE ↗
              </button>
            </div>
          </div>
        ) : activeBottomTab === 'exchange' ? (
          <div
            data-wallet-exchange-panel="true"
            className="flex-1 min-h-0 flex flex-col justify-between py-0.5"
          >
            <div className="space-y-1.5">
              {/* HANA COMPACT SWAP GUIDE (optional dismissible banner) */}
              {shouldShowHanaSwapGuide && (
                <div
                  data-wallet-hana-swap-guide="true"
                  className="rounded-xl bg-[#1a2830] border border-emerald-400/35 px-2.5 py-2 flex items-center gap-2"
                >
                  <HanaSvgPortrait className="w-7 h-7 shrink-0" />
                  <p className="text-[10px] text-white/90 leading-snug flex-1 min-w-0">
                    Pick <strong>SOL</strong> or <strong>USDC</strong> below (keep ~0.01 SOL for
                    fees), then tap <strong>Swap Now</strong>!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSwapGuideDismissed(true);
                      onDismissSwapGuide?.();
                    }}
                    className="px-2 py-0.5 rounded-full bg-[#273945] text-[9.5px] font-semibold text-white/85 hover:text-white cursor-pointer shrink-0"
                  >
                    Got it
                  </button>
                </div>
              )}

              {/* NEUTRAL SOLID PAIR SWITCHER (white crisp text, zero loud gradient) */}
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#1c2231] border border-white/12">
                <button
                  type="button"
                  data-wallet-exchange-mode="sol_respite"
                  onClick={() => {
                    soundEngine.playUiTabSwitch(1);
                    setExchangeMode('sol_respite');
                    setExchangeFeedback(null);
                  }}
                  className={`py-1.5 px-2 rounded-[10px] text-[10.5px] font-bold transition-colors cursor-pointer ${
                    exchangeMode === 'sol_respite'
                      ? 'bg-[#313b54] text-white border border-white/15 shadow-xs'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  SOL / USDC ↔ RESPITE
                </button>
                <button
                  type="button"
                  data-wallet-exchange-mode="cerbuck_cercoin"
                  onClick={() => {
                    soundEngine.playUiTabSwitch(1);
                    setExchangeMode('cerbuck_cercoin');
                    setExchangeFeedback(null);
                  }}
                  className={`py-1.5 px-2 rounded-[10px] text-[10.5px] font-bold transition-colors cursor-pointer ${
                    exchangeMode === 'cerbuck_cercoin'
                      ? 'bg-[#313b54] text-white border border-white/15 shadow-xs'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  CerBucks → CerCoins
                </button>
              </div>

              {exchangeFeedback && (
                <div
                  className={`px-2.5 py-1.5 rounded-xl border text-[10.5px] font-medium flex items-center justify-between gap-2 ${
                    exchangeFeedback.type === 'success'
                      ? 'bg-[#162d26] border-emerald-400/40 text-emerald-200'
                      : 'bg-[#331a23] border-rose-400/40 text-rose-200'
                  }`}
                >
                  <span className="truncate">{exchangeFeedback.text}</span>
                  {exchangeFeedback.txHash && (
                    <a
                      href={getSolscanTxUrl(exchangeFeedback.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline text-sky-300 text-[10px] shrink-0"
                    >
                      Solscan ↗
                    </a>
                  )}
                </div>
              )}

              {exchangeMode === 'sol_respite' ? (
                <div data-wallet-sol-respite-swap-card="true" className="space-y-1.5">
                  {/* TOP CARD: YOU PAY (IDENTICAL 76px HEIGHT) */}
                  <div
                    style={{
                      background: WALLET_CARD_THEMES[swapFromCurrency].background,
                      boxShadow: WALLET_CARD_BEVEL_SHADOW,
                    }}
                    className="h-[76px] rounded-[18px] px-3.5 py-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold uppercase tracking-[0.12em] text-white/80">
                        You Pay · {swapFromLabel}
                      </span>
                      <span className="font-mono text-white/80">
                        Bal:{' '}
                        {isUsdcToRespite
                          ? usdcBalance.toFixed(2)
                          : isSolToRespite
                            ? solBalance.toFixed(3)
                            : respiteBalance.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="number"
                        step={isUsdcToRespite ? '1' : isSolToRespite ? '0.005' : '10'}
                        min={isUsdcToRespite ? 1 : isSolToRespite ? 0.001 : 10}
                        value={swapAmountStr}
                        onChange={(e) => setSwapAmountStr(e.target.value)}
                        className="w-full bg-transparent text-[24px] font-black font-mono tabular-nums text-white leading-none focus:outline-none"
                      />
                      <CurrencyEmbossedEmblem currency={swapFromCurrency} className="w-10 h-10" />
                    </div>
                  </div>

                  {/* MIDDLE CONTROL ROW: 1-WAY TOP-UP LABEL + PRESETS */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1c2231] border border-emerald-400/30 text-[9.5px] font-extrabold text-emerald-300 shrink-0">
                      SOL → RESPITE
                    </span>

                    <div className="flex items-center gap-1 justify-end flex-1">
                      {['0.005', '0.01', '0.05', '0.1'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSwapDirection('sol_to_respite');
                            setSwapAmountStr(preset);
                          }}
                          className={`px-2 py-1 rounded-full text-[9.5px] font-mono font-bold transition-colors cursor-pointer ${
                            swapAmountStr === preset
                              ? 'bg-white text-slate-950'
                              : 'bg-[#1c2231] hover:bg-[#273046] text-white/85 border border-white/14'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSwapDirection('sol_to_respite');
                          const safeMax = Math.max(
                            0.005,
                            Math.floor((solBalance - 0.01) * 1000) / 1000,
                          );
                          setSwapAmountStr(safeMax.toFixed(3));
                        }}
                        className="px-2 py-1 rounded-full text-[9.5px] font-extrabold bg-[#19352c] hover:bg-[#214539] border border-emerald-400/40 text-emerald-200 cursor-pointer transition-colors"
                      >
                        Max
                      </button>
                    </div>
                  </div>

                  {/* BOTTOM CARD: YOU RECEIVE (IDENTICAL 76px HEIGHT) */}
                  <div
                    style={{
                      background: WALLET_CARD_THEMES[swapToCurrency].background,
                      boxShadow: WALLET_CARD_BEVEL_SHADOW,
                    }}
                    className="h-[76px] rounded-[18px] px-3.5 py-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold uppercase tracking-[0.12em] text-white/85">
                        You Receive · {swapToLabel}
                      </span>
                      <span className="font-mono text-white/85">
                        Bal:{' '}
                        {isSolToRespite || isUsdcToRespite
                          ? respiteBalance.toLocaleString()
                          : solBalance.toFixed(3)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[24px] font-black font-mono tabular-nums text-white leading-none truncate">
                        {swapOutText}
                      </div>
                      <CurrencyEmbossedEmblem currency={swapToCurrency} className="w-10 h-10" />
                    </div>
                  </div>

                  {/* COMPACT FOOTER: LIVE COINGECKO RATE + SOLANA FEE */}
                  <div className="flex items-center justify-between gap-1 px-1 text-[9.5px] text-white/75">
                    <span className="font-mono truncate">
                      {isUsdcToRespite
                        ? `1 RESPITE = $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 100 RESPITE = $1 USDC`
                        : `1 RESPITE = $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 1 SOL ≈ ${solToRespiteRate.toLocaleString()} RESPITE (Live CoinGecko)`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1 gap-1">
                    <span className="text-[9.5px] text-white/55 truncate">
                      {swapUsdEstimate > 0
                        ? `≈ $${swapUsdEstimate.toFixed(2)} USD · Real ${networkLabel} tx`
                        : `Real ${networkLabel} tx · Fee < $0.001`}
                    </span>
                    <CoinGeckoAttributionBadge variant="market" compact />
                  </div>
                </div>
              ) : (
                <div data-wallet-cerbuck-cercoin-exchange-card="true" className="space-y-1.5">
                  {/* TOP CARD: CERBUCKS (IDENTICAL 76px HEIGHT) */}
                  <div
                    style={{
                      background: WALLET_CARD_THEMES.CERBUCK.background,
                      boxShadow: WALLET_CARD_BEVEL_SHADOW,
                    }}
                    className="h-[76px] rounded-[18px] px-3.5 py-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold uppercase tracking-[0.12em] text-white/85">
                        You Exchange · CerBucks
                      </span>
                      <span className="font-mono text-white/90">
                        Have: {cerbuckBalance.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[24px] font-black font-mono tabular-nums text-white leading-none">
                        {cerbuckTotalCost.toLocaleString()}
                      </div>
                      <CurrencyEmbossedEmblem currency="CERBUCK" className="w-10 h-10" />
                    </div>
                  </div>

                  {/* MIDDLE CONTROL ROW: INSTANT + PERCENTAGE PRESETS */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-[#1c2231] border border-white/15 text-[10px] font-extrabold text-amber-300 shrink-0">
                      ↓ Instant
                    </span>
                    <div className="flex items-center gap-1 justify-end flex-1">
                      {([25, 50, 75, 100] as const).map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          data-cerbuck-exchange-pct={pct}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setCerbuckExchangePct(pct);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                            cerbuckExchangePct === pct
                              ? 'bg-white text-emerald-950'
                              : 'bg-[#1c2231] hover:bg-[#273046] text-white/85 border border-white/14'
                          }`}
                        >
                          {pct === 100 ? 'MAX' : `${pct}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* BOTTOM CARD: CERCOINS (IDENTICAL 76px HEIGHT) */}
                  <div
                    style={{
                      background: WALLET_CARD_THEMES.CERCOIN.background,
                      boxShadow: WALLET_CARD_BEVEL_SHADOW,
                    }}
                    className="h-[76px] rounded-[18px] px-3.5 py-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold uppercase tracking-[0.12em] text-white/90">
                        You Receive · CerCoins
                      </span>
                      <span className="font-mono text-white/90">
                        Now: {cercoinBalance.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[24px] font-black font-mono tabular-nums text-white leading-none">
                        +{cercoinTotalOut.toLocaleString()}
                      </div>
                      <CurrencyEmbossedEmblem currency="CERCOIN" className="w-10 h-10" />
                    </div>
                  </div>

                  {/* COMPACT FOOTER: RATE + NO FEE */}
                  <div className="flex items-center justify-between px-1 text-[10px] text-white/65">
                    <span className="font-mono">
                      {cerbuckCostFor10Cercoin} CerBucks = 10 CerCoins
                    </span>
                    <span className="text-emerald-300">No fee</span>
                  </div>
                </div>
              )}
            </div>

            {/* PRIMARY SWAP / EXCHANGE CTA */}
            {exchangeMode === 'sol_respite' ? (
              <button
                type="button"
                data-wallet-swap-submit-btn="true"
                disabled={isSwappingSol || !onSwapSolAndRespite}
                onClick={async () => {
                  if (!onSwapSolAndRespite) return;
                  soundEngine.playUiClick();
                  const amt = Number(swapAmountStr);
                  if (!Number.isFinite(amt) || amt <= 0) {
                    setExchangeFeedback({
                      type: 'error',
                      text: 'Enter a valid swap amount.',
                    });
                    return;
                  }
                  if (isSolToRespite && amt + 0.01 > solBalance) {
                    setExchangeFeedback({
                      type: 'error',
                      text: `Need ${(amt + 0.01).toFixed(3)} SOL (leaving 0.01 SOL for fees). Lower amount or top up SOL.`,
                    });
                    return;
                  }
                  if (isUsdcToRespite && amt > usdcBalance) {
                    setExchangeFeedback({
                      type: 'error',
                      text: `Not enough USDC (have ${usdcBalance.toFixed(2)} USDC).`,
                    });
                    return;
                  }
                  if (!isSolToRespite && !isUsdcToRespite && amt > respiteBalance) {
                    setExchangeFeedback({
                      type: 'error',
                      text: `Not enough RESPITE (have ${respiteBalance.toLocaleString()}).`,
                    });
                    return;
                  }
                  setIsSwappingSol(true);
                  setExchangeFeedback(null);
                  try {
                    const res = await onSwapSolAndRespite(swapDirection, amt);
                    if (res.ok) {
                      setSwapGuideDismissed(true);
                      onDismissSwapGuide?.();
                      setExchangeFeedback({
                        type: 'success',
                        text: isUsdcToRespite
                          ? `Swapped ${amt} USDC for +${res.amountOut} RESPITE!`
                          : isSolToRespite
                            ? `Swapped ${amt} SOL for +${res.amountOut} RESPITE!`
                            : `Swapped ${amt} RESPITE for +${res.amountOut.toFixed(4)} SOL.`,
                        txHash: res.txHash,
                      });
                    } else {
                      setExchangeFeedback({
                        type: 'error',
                        text: res.error || 'Swap could not be completed.',
                      });
                    }
                  } finally {
                    setIsSwappingSol(false);
                  }
                }}
                className={`w-full py-2.5 px-4 rounded-2xl disabled:opacity-45 text-slate-950 font-black text-xs shadow-sm transition-colors cursor-pointer ${
                  isSolToRespite || isUsdcToRespite
                    ? 'bg-gradient-to-r from-[#9945FF] via-[#03E1FF] to-[#14F195] hover:brightness-105'
                    : 'bg-gradient-to-r from-[#14F195] to-teal-300 hover:brightness-105'
                }`}
              >
                {isSwappingSol
                  ? 'Swapping on Solana...'
                  : `Swap Now · Get ${swapOutText} ${swapToLabel}`}
              </button>
            ) : (
              <button
                type="button"
                disabled={!onExchangeCerbuckToCercoin || cerbuckBalance < cerbuckTotalCost}
                onClick={() => {
                  if (!onExchangeCerbuckToCercoin) return;
                  soundEngine.playUiClick();
                  onExchangeCerbuckToCercoin(cerbuckTotalCost, cercoinTotalOut);
                  setExchangeFeedback({
                    type: 'success',
                    text: `Exchanged ${cerbuckTotalCost.toLocaleString()} CerBucks for +${cercoinTotalOut} CerCoins!`,
                  });
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-300 to-amber-400 hover:brightness-105 disabled:opacity-40 text-slate-950 font-black text-xs shadow-sm transition-colors cursor-pointer"
              >
                {cerbuckBalance < cerbuckTotalCost
                  ? `Need ${cerbuckTotalCost.toLocaleString()} CerBucks`
                  : `Exchange ${cerbuckTotalCost.toLocaleString()} CerBucks → +${cercoinTotalOut} CerCoins`}
              </button>
            )}
          </div>
        ) : (
          <div data-wallet-history-panel="true" className="space-y-2.5 py-0.5">
            {/* COMPACT HISTORY HEADER + REFRESH */}
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Recent Activity
              </span>
              <button
                type="button"
                data-wallet-refresh-history-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRefreshHistory();
                }}
                className="px-2.5 py-1 rounded-full bg-[#1c2231] hover:bg-[#273046] text-white/90 border border-white/14 font-semibold text-[10px] transition-colors cursor-pointer shrink-0"
              >
                {isLoadingHistory ? 'Loading...' : '↻ Refresh'}
              </button>
            </div>

            {/* SOLID NEUTRAL FILTER PILLS (canonical order: ALL, RESPITE, SOL, CERBUCK, CERCOIN) */}
            <div className="flex items-center gap-1 flex-wrap">
              {(['ALL', 'RESPITE', 'SOL', 'CERBUCK', 'CERCOIN'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  data-wallet-history-filter={filterKey.toLowerCase()}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onChangeHistoryFilter(filterKey);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                    historyFilter === filterKey
                      ? 'bg-[#313b54] text-white border border-white/20 shadow-xs'
                      : 'bg-[#1c2231] hover:bg-[#252d40] text-white/60 border border-white/12'
                  }`}
                >
                  {filterKey === 'ALL'
                    ? 'All'
                    : filterKey === 'CERBUCK'
                      ? 'CerBucks'
                      : filterKey === 'CERCOIN'
                        ? 'CerCoins'
                        : filterKey}
                </button>
              ))}
            </div>

            {isLoadingHistory && filteredHistory.length === 0 ? (
              <div className="p-5 rounded-2xl bg-[#1a2030] border border-white/12 text-center text-xs font-medium text-white/65">
                Loading history...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div
                data-wallet-history-empty="true"
                className="p-6 rounded-2xl bg-[#1a2030] border border-white/12 text-center space-y-1"
              >
                <div className="text-xs font-semibold text-white">No activity yet</div>
                <div className="text-[11px] text-white/55">
                  Exchanges, shop purchases, and transfers will appear here.
                </div>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.08] rounded-[18px] bg-[#1a2030] border border-white/12 overflow-hidden">
                {filteredHistory.map((tx) => {
                  const isPositive = tx.amountText.trim().startsWith('+');
                  const amountTone = isPositive
                    ? WALLET_CARD_THEMES[tx.badgeCurrency].amountTextTone
                    : 'text-white/90';
                  const formattedDate = (() => {
                    try {
                      const d = new Date(tx.created_at);
                      return Number.isNaN(d.getTime())
                        ? tx.created_at
                        : d.toLocaleString([], {
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                    } catch {
                      return tx.created_at;
                    }
                  })();
                  return (
                    <div
                      key={tx.id}
                      data-wallet-tx-item="true"
                      className="px-3 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.03] transition-colors"
                    >
                      <CurrencyEmbossedEmblem currency={tx.badgeCurrency} className="w-8 h-8" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">
                          {tx.reasoning_summary || tx.item_id || tx.actionLabel}
                        </div>
                        <div className="text-[10px] text-white/50 flex items-center gap-1.5 flex-wrap">
                          <span>{formattedDate}</span>
                          {(tx.tx_signature || tx.near_tx_hash) && (
                            <>
                              <span>·</span>
                              <a
                                href={getSolscanTxUrl(tx.tx_signature || tx.near_tx_hash || '')}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-300 hover:text-sky-200 hover:underline font-medium"
                              >
                                Solscan ↗
                              </a>
                            </>
                          )}
                        </div>
                      </div>
                      <div
                        className={`text-xs font-mono font-extrabold tabular-nums shrink-0 ${amountTone}`}
                      >
                        {tx.amountText}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SINGLE PERSISTENT BOTTOM NAVIGATION DOCK (solid matte — zero duplicate tabs!) */}
      <div className={`shrink-0 ${embeddedInPhone ? 'px-3 pt-2 pb-2.5' : 'px-4 pt-2 pb-3.5'}`}>
        <div
          role="tablist"
          aria-label="Wallet Sections"
          className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-[#1c2231] border border-white/14"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeBottomTab === 'wallet'}
            data-wallet-tab="wallet"
            onClick={() => {
              soundEngine.playUiClick();
              setIsSendDrawerOpen(false);
              setIsDepositDrawerOpen(false);
              onSelectTab('wallet');
            }}
            className={`relative py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'wallet'
                ? 'bg-[#313b54] text-white border border-white/18 shadow-sm'
                : 'text-white/55 hover:text-white/90 border border-transparent'
            }`}
          >
            <CreditCard className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Cards</span>
            {activePendingCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[8.5px] font-bold flex items-center justify-center">
                {activePendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBottomTab === 'deposit'}
            data-wallet-tab="deposit"
            onClick={() => {
              soundEngine.playUiClick();
              setIsSendDrawerOpen(false);
              setIsDepositDrawerOpen(true);
              if (activeTab !== 'wallet') onSelectTab('wallet');
            }}
            className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'deposit'
                ? 'bg-[#313b54] text-white border border-white/18 shadow-sm'
                : 'text-white/55 hover:text-white/90 border border-transparent'
            }`}
          >
            <ArrowDownToLine className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Deposit</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBottomTab === 'exchange'}
            data-wallet-tab="exchange"
            onClick={() => {
              soundEngine.playUiTabSwitch(1);
              setIsSendDrawerOpen(false);
              setIsDepositDrawerOpen(false);
              setSwapDirection('sol_to_respite');
              setExchangeFeedback(null);
              onSelectTab('exchange');
            }}
            className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'exchange'
                ? 'bg-[#313b54] text-white border border-white/18 shadow-sm'
                : 'text-white/55 hover:text-white/90 border border-transparent'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Top-Up</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBottomTab === 'send'}
            data-wallet-tab="send"
            onClick={() => {
              soundEngine.playUiClick();
              setIsDepositDrawerOpen(false);
              setIsSendDrawerOpen(true);
              if (activeTab !== 'wallet') onSelectTab('wallet');
            }}
            className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'send'
                ? 'bg-[#313b54] text-white border border-white/18 shadow-sm'
                : 'text-white/55 hover:text-white/90 border border-transparent'
            }`}
          >
            <Send className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Send</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBottomTab === 'history'}
            data-wallet-tab="history"
            onClick={() => {
              soundEngine.playUiTabSwitch(1);
              setIsSendDrawerOpen(false);
              setIsDepositDrawerOpen(false);
              onSelectTab('history');
            }}
            className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'history'
                ? 'bg-[#313b54] text-white border border-white/18 shadow-sm'
                : 'text-white/55 hover:text-white/90 border border-transparent'
            }`}
          >
            <History className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">History</span>
          </button>
        </div>
      </div>

      {/* IN-PHONE CONFIRM / REJECT MODAL */}
      <InGameWalletConfirmModal
        pendingTx={reviewedTx}
        nowMs={nowMs}
        onConfirm={(txId) => {
          onConfirmPendingTx(txId);
          setActiveReviewTxId(null);
        }}
        onReject={(txId) => {
          onRejectPendingTx(txId);
          setActiveReviewTxId(null);
        }}
        onClose={() => setActiveReviewTxId(null)}
      />
    </div>
  );
};
